// The search form, the "which restaurant did you mean?" picker, and the main research run for one restaurant.
import { $, esc, has, safeUrl, normName, brandCore, cityFrom, fail, isUsageLimit } from "./util.js";
import { state, loadFailures, throwIfCancelled } from "./state.js";
import { setSteps, step, addStep, showError, setBusy, showLoadReport } from "./status.js";
import { browse, pageTools, browserHelp, webSearch, gmaps } from "./browser.js";
import { parseMaps } from "./scrape/maps.js";
import { checkDelivery } from "./steps/delivery.js";
import { findFacebook } from "./steps/facebook.js";
import { checkCatering } from "./steps/catering.js";
import { dossierPrompt, suggestPrompt, PAGE_TOOLS } from "./prompts.js";
import { render } from "./render/summary.js";
import { remember } from "./store.js";
import { scanGroup, looksLikeGroup } from "./groupscan.js";


const pickerEl = $("#picker");
function showPicker(title, note, list, onPick){
  pickerEl.hidden = false;
  pickerEl.innerHTML = `<div class="card"><div><h3>${esc(title)}</h3>${note ? `<p class="evidence mt4">${esc(note)}</p>` : ""}</div>
    <div class="picks">${list.map((c, k) => {
      const extra = [c.type, c.rating ? `${c.rating}★ (${c.count})` : "", c.note].filter(has).join(" · ");
      return `<button type="button" class="pick" data-k="${k}"><span class="n">${esc(c.name)}${k === 0 ? `<span class="best">Best match</span>` : ""}</span><span class="go">Research →</span><span class="a">${esc([c.address || c.city, extra].filter(has).join(" · "))}</span></button>`;
    }).join("")}</div></div>`;
  pickerEl.querySelectorAll(".pick").forEach(b => b.onclick = () => { pickerEl.hidden = true; onPick(list[Number(b.dataset.k)]); });
}

export function initSearch(){
  $("#form").addEventListener("submit", async e => {
    e.preventDefault();
    if (state.busy) { state.ctl?.abort(); return; }
    const name = $("#name").value.trim(), city = $("#city").value.trim();
    if (!name) return;
    pickerEl.hidden = true;
    setBusy(true); state.ctl = new AbortController();
    setSteps([`Looking up “${name}${city ? ", " + city : ""}” on Google Maps`]); step(0, "live");
    let res = null, bErr = null;
    try { const text = await browse(gmaps(`${name} ${city}`), "text", 12000); res = {...parseMaps(text), text, nav: state.lastNav}; } catch (err) { bErr = err; }
    setBusy(false);
    if (state.ctl.signal.aborted) { step(0, "done", "Stopped"); return; }

    if (!res) {
      step(0, "done", "Couldn't open Google Maps");
      showError(browserHelp(bErr));
      return;
    }
    if (res.kind === "place") {
      const fixed = res.name.toLowerCase().replace(/[^a-z0-9]/g, "") !== name.toLowerCase().replace(/[^a-z0-9]/g, "");
      step(0, "done", `Found ${res.name}${res.address ? " · " + res.address : ""}${fixed ? ` (you typed “${name}”)` : ""}`);
      return research(res.name, cityFrom(res.address) || city, res.text, null, res.nav);
    }
    if (res.kind === "list" && res.candidates.length) {
      step(0, "done", `${res.candidates.length} matches on Google Maps`);
      const note = res.corrected ? `Google corrected your search to “${res.corrected}”.` : "";
      return showPicker("Which restaurant did you mean?", note, res.candidates,
        c => research(c.name, city, null, `${c.name} ${c.address} ${res.corrected || city}`));
    }
    step(0, "done", "No match on Google Maps");
    return suggest(name, city);
  });
}

// Maps found nothing: ask Claude to correct the name/location from a web search.
async function suggest(name, city){
  setBusy(true); state.ctl = new AbortController();
  const i = addStep("Searching the web for what you might mean");
  try {
    const sample = await window.claude?.use?.("sample").catch(() => null);
    if (!sample) throw fail("not_granted");
    const text = await webSearch(`${name} ${city} restaurant`, 5000);
    const out = await sample.json(suggestPrompt(name, city, text), {modelTier: "quick", signal: state.ctl.signal});
    const list = (Array.isArray(out?.candidates) ? out.candidates : []).filter(c => has(c?.name)).slice(0, 5);
    step(i, "done", list.length ? `Found ${list.length} possible matches` : "Nothing similar found");
    if (!list.length) { showError("No restaurant matched. Check the name, or try a nearby city."); return; }
    setBusy(false);
    showPicker("Did you mean one of these?", "Google Maps had no exact match, so these are suggestions from a web search.", list,
      c => research(String(c.name), String(c.city || city)));
  } catch (err) {
    step(i, "done", "Stopped");
    if (err?.code !== "cancelled") showError(err?.code === "not_granted" ? "Claude access was declined for this page. Allow it from the page's Permissions menu." : "Couldn't search for suggestions. Check the spelling and try again.");
  } finally { setBusy(false); }
}

// ---------- research one restaurant ----------
// 1. Google Maps, Google search, delivery, Facebook, catering and background searches gather pages into ctx.found.
// 2. Claude reads them (opening a few more pages itself) and writes the dossier.
// 3. Groups and chains then get every location scanned.
async function research(name, city, mapsText, mapsQuery, mapsNav){
  setBusy(true); state.ctl = new AbortController();
  loadFailures.length = 0;
  try {
    const sample = await window.claude?.use?.("sample").catch(() => null);
    if (!sample) { setSteps([]); showError("Claude isn't available in this view. Open the page in the Claude desktop app."); return; }

    // Google Maps listing (already fetched when the search matched one place).
    if (!mapsText && !mapsQuery) setSteps([]);
    let maps = mapsText || "";
    if (!maps) {
      const k = addStep(`Google Maps listing for ${name}`);
      try { maps = await browse(gmaps(mapsQuery || `${name} ${city}`), "text", 12000); mapsNav = state.lastNav; step(k, "done"); }
      catch (err) { step(k, "done", "Couldn't open Google Maps"); showError(browserHelp(err)); return; }
    }
    // Use Google's spelling and city for everything after this.
    const p = maps ? parseMaps(maps) : {kind: "none"};
    if (p.kind === "place") { name = p.name || name; city = cityFrom(p.address) || city; }
    // Shared by every step: who we're researching, and the pages gathered for Claude so far.
    const ctx = {name, city, where: city ? ` ${city}` : "", brandName: brandCore(name) || name,
      found: maps ? [{label: "Google Maps listing (phone, hours, reviews)", text: maps}] : []};

    const gText = await googleSearch(ctx);
    const {delivery, ownOrder} = await checkDelivery(ctx, mapsNav, p.address);
    throwIfCancelled();
    const fb = await findFacebook(ctx, maps, gText);
    throwIfCancelled();
    const catering = await checkCatering(ctx, delivery.links, fb.siteLinks);
    await backgroundSearches(ctx, !!ownOrder);

    // Claude reads the website and ordering pages, then builds the dossier.
    const last = addStep("Reading the website and ordering pages, then building the dossier");
    const reads = [];
    const prompt = dossierPrompt(ctx, {ownOrder, fbUrl: fb.fbUrl, fbNote: fb.fbNote, delivery, catering});
    const out = await sample.json(prompt, {signal: state.ctl.signal, modelTier: "complex", tools: pageTools(reads, PAGE_TOOLS.dossier)});
    if (!out || typeof out !== "object" || !out.restaurant) throw fail("invalid_json");
    step(last, "done", "Dossier ready");
    addObserved(out, {delivery, catering, ...fb});
    const result = {...out, query: city ? `${name}, ${city}` : name, city, facebook_check: fb.fbNote, maps_text: String(maps || "").slice(0, 12000), mode: "live", at: Date.now(),
      sources: [...new Set([...(Array.isArray(out.sources) ? out.sources : []), ...reads])].filter(safeUrl).slice(0, 10)};

    // Part of a group? Show the dossier now, then find and scan every location.
    if (looksLikeGroup(out)) {
      render({...result, group_pending: true});
      try { result.group_scan = await scanGroup(out, {name, city, site: fb.site, sample, ownerSearch: ctx.found.find(f => f.label === "Owner and manager search")?.text || ""}); }
      catch (e) { if (e?.code === "cancelled") { render(result); remember(result); throw e; } step(addStep("The location scan didn't finish, so only this restaurant is shown"), "done"); }
    }
    render(result); remember(result);
  } catch (err) {
    showError(errorText(err));
  } finally { setBusy(false); showLoadReport(); }
}

// Google search, always opened, for the most recent public information. Every search goes to Google first;
// DuckDuckGo is only the fallback when Google asks for a robot check.
async function googleSearch(ctx){
  const k = addStep(`Google search for ${ctx.name}`);
  const text = await webSearch(`${ctx.name}${ctx.where}`, 6000);
  if (text) { ctx.found.push({label: "Google search results (most recent public info)", text}); step(k, "done"); }
  else step(k, "done", "Google search couldn't be read");
  return text;
}

// Owners, the POS and other locations. posKnown: Google's Order online links already name the ordering system.
async function backgroundSearches(ctx, posKnown){
  const {name, where, brandName} = ctx;
  const searches = [
    {label: "Owner and manager search", q: `"${name}"${where} owner OR "general manager" OR founder`, max: 4500},
    ...(posKnown ? [] : [{label: "Online ordering and POS search", q: `"${brandName}"${where} order online toast OR square OR clover OR chownow`, max: 3500}]),
    {label: "Locations, franchise and driver jobs", q: `"${brandName}" locations franchise OR "delivery driver" jobs`, max: 4000},
  ];
  for (const s of searches) {
    throwIfCancelled();
    const k = addStep(s.label);
    const t = await webSearch(s.q, s.max);
    if (t) { ctx.found.push({label: s.label, text: t}); step(k, "done"); }
    else step(k, "done", `${s.label}: no results could be read`);
  }
}

// What the tool saw for itself (apps, catering, the Facebook page and its emails) always shows, even if Claude's write-up missed it.
function addObserved(out, {delivery, catering, fbUrl, fbSnippetEmails}){
  const compact = s => normName(s).replace(/ /g, "");
  if (fbUrl && !safeUrl(out.restaurant.facebook)) out.restaurant.facebook = fbUrl;

  out.delivery = out.delivery || {};
  const tp = Array.isArray(out.delivery.third_party) ? out.delivery.third_party : [];
  const seen = Object.entries(delivery.apps).filter(([, e]) => e);
  for (const [a] of seen) if (!tp.some(x => compact(x) === compact(a))) tp.push(a);
  out.delivery.third_party = tp;
  if (seen.length && !/doordash|uber|grubhub/i.test(String(out.delivery.evidence || "")))
    out.delivery.evidence = [out.delivery.evidence, seen.map(([a, e]) => `${a}: ${e}.`).join(" ")].filter(has).join(" ");
  if (delivery.google_order.length) out.delivery.google_order_online = delivery.google_order;

  out.shipday_fit = out.shipday_fit || {};
  if (catering.channels.length) {
    out.shipday_fit.catering = "Yes";
    const ch = Array.isArray(out.shipday_fit.catering_channels) ? out.shipday_fit.catering_channels : [];
    for (const c of catering.channels) if (!ch.includes(c)) ch.push(c);
    out.shipday_fit.catering_channels = ch;
    if (catering.ezcater && !/^(yes|no)/i.test(out.shipday_fit.catering_delivered || "")) out.shipday_fit.catering_delivered = "Yes";
  }

  // Emails from Google's preview of the Facebook page count as published business emails.
  if (fbSnippetEmails.length) {
    const r = out.restaurant;
    r.emails = Array.isArray(r.emails) ? r.emails : [];
    for (const e of fbSnippetEmails) if (!r.emails.some(x => String(x?.email).toLowerCase() === e)) r.emails.push({email: e, label: "Facebook page", source: "Google's preview of the Facebook page"});
    if (!has(r.email)) { r.email = fbSnippetEmails[0]; r.email_source = "Facebook page (Google's preview)"; }
  }
}

const ERROR_TEXT = {
  cancelled: "Research stopped.",
  not_granted: "Claude access was declined for this page. Allow it from the page's Permissions menu, then try again.",
  rate_limited: "You've hit a usage limit. Wait a bit, then try again.",
  refused: "Claude declined this request. Check the restaurant name and city.",
  invalid_json: "The results came back in an unexpected format. Try again.",
  empty_completion: "No answer came back. Add the street address to the city field and try again.",
  session_expired: "Your Claude session expired. Sign in again, then retry.",
  no_key: "Lookups need an Anthropic API key. Add one with the API key button at the bottom of the page.",
};
function errorText(err){
  if (ERROR_TEXT[err?.code]) return ERROR_TEXT[err.code];
  if (isUsageLimit(err)) return "Your Claude usage limit has been reached, so Claude couldn't write the dossier. Lookups use your Claude plan; try again once your limit resets.";
  const detail = err?.code || err?.message;
  return `Couldn't reach Claude. Try again in a moment.${detail ? ` (${String(detail).slice(0, 80)})` : ""}`;
}
