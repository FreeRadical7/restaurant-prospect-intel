// ---------- Deeper DM intel, run from a finished dossier ----------
// Business context only: which of their restaurants they're at, openings, events, press and public review replies.
import { has, safeUrl, brandCore, cityFrom, fail, isUsageLimit } from "./util.js";
import { state, loadFailures, throwIfCancelled } from "./state.js";
import { setSteps, step, addStep, showError, setBusy, showLoadReport } from "./status.js";
import { browse, webSearch, pageTools, gmaps } from "./browser.js";
import { mapsBody } from "./scrape/maps.js";
import { render } from "./render/summary.js";
import { remember } from "./store.js";
import { intelPrompt, PAGE_TOOLS } from "./prompts.js";

const LEVEL_RANK = {Ownership: 0, Executive: 1, Operations: 2, Location: 3};
function intelPeople(d){
  const seen = new Set(), out = [];
  const add = (p, scope) => { const k = String(p?.name || "").toLowerCase().trim(); if (!k || seen.has(k)) return; seen.add(k); out.push({name: p.name, title: p.title || p.role || "", scope}); };
  (Array.isArray(d.decision_makers) ? d.decision_makers : []).forEach(p => add(p, "this restaurant"));
  (Array.isArray(d.group_scan?.decision_makers) ? d.group_scan.decision_makers : [])
    .filter(p => has(p?.name) && p.status !== "Possibly former")
    .sort((a, b) => (LEVEL_RANK[a.level] ?? 9) - (LEVEL_RANK[b.level] ?? 9))
    .forEach(p => add(p, p.scope || "the group"));
  return out.slice(0, 4);
}
export async function dmIntel(d){
  if (state.busy || d.example) return;
  setBusy(true); state.ctl = new AbortController();
  loadFailures.length = 0; setSteps([]);
  const r = d.restaurant || {}, name = r.name || d.query, city = d.city || cityFrom(r.address) || "";
  const where = city ? ` ${city}` : "", brand = brandCore(name) || name, year = new Date().getFullYear();
  const people = intelPeople(d);
  state.currentTab = "people"; render({...d, dm_intel_pending: true});
  try {
    const sample = await window.claude?.use?.("sample").catch(() => null);
    if (!sample) { showError("Claude isn't available in this view. Open the page in the Claude desktop app."); return; }
    const found = [];
    const search = async (label, q, max = 4000) => {
      throwIfCancelled();
      const k = addStep(label);
      const t = await webSearch(q, max);
      if (t) { found.push({label, text: t}); step(k, "done"); } else step(k, "done", `${label}: nothing could be read`);
    };

    // 1. Google reviews: the listing shows the newest reviews and any "Response from the owner", often signed.
    const k = addStep("Reading Google reviews and owner replies");
    try {
      // The main lookup kept the Maps listing; reuse it if it's from today, instead of opening Maps again.
      const fresh = has(d.maps_text) && Date.now() - (d.at || 0) < 86400000;
      const t = fresh ? d.maps_text : await browse(gmaps(`${name} ${r.address || city}`.trim()), "text", 30000);
      found.push({label: "Google Maps listing: newest reviews and owner replies", text: mapsBody(t).slice(0, 12000)});
      step(k, "done");
    } catch { step(k, "done", "Google reviews couldn't be read"); }
    await search("Owner replies to reviews", `"${brand}"${where} "response from the owner"`, 5000);
    await search("Reviews that mention the owner or manager", `"${brand}"${where} review "the owner" OR "owner came" OR "owner stopped" OR "manager" OR "chef came"`, 5000);

    // 2. Each decision-maker: review mentions, news, interviews, new projects.
    for (const p of people) {
      const first = String(p.name).split(/\s+/)[0];
      await search(`News and mentions for ${p.name}`, `"${p.name}" "${brand}" OR restaurant OR opening OR interview`, 4500);
      if (first.length > 2) await search(`Reviews mentioning ${first}`, `"${brand}"${where} review "${first}"`, 3500);
    }
    if (!people.length) await search("Who runs it day to day", `"${brand}"${where} owner OR "general manager" OR chef interview`, 4500);

    // 3. Where they'll be: new locations, events, pop-ups.
    await search("New and upcoming locations", `"${brand}" "new location" OR "coming soon" OR "now open" OR "second location" OR "opening" ${year}`, 4500);
    await search("Events and press", `"${brand}"${where} event OR festival OR "pop-up" OR podcast OR award ${year}`, 4000);

    throwIfCancelled();
    const last = addStep("Putting together where to catch them");
    const reads = [];
    const out = await sample.json(intelPrompt({name, city, people, groupName: d.group_scan?.group_name, found}),
      {signal: state.ctl.signal, modelTier: "default", tools: pageTools(reads, PAGE_TOOLS.intel)});
    if (!out || typeof out !== "object") throw fail("invalid_json");
    step(last, "done", "Deeper intel ready");
    d.dm_intel = {...out, at: Date.now(), sources: reads.filter(safeUrl)};
  } catch (err) {
    if (err?.code === "cancelled" || state.ctl.signal.aborted) showError("Deeper intel stopped.");
    else showError(isUsageLimit(err)
      ? "Your Claude usage limit has been reached. Try again once it resets."
      : `Couldn't finish the deeper intel. Try again in a moment.${err?.code || err?.message ? ` (${String(err?.code || err?.message).slice(0, 80)})` : ""}`);
  } finally {
    render(d); if (d.dm_intel) remember(d);
    setBusy(false); showLoadReport();
  }
}
