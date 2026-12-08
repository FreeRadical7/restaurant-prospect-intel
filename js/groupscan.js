// ---------- restaurant groups: find every location, open each one, compare owners ----------
import { has, safeUrl, normName, brandCore, brandMatch, brandMaybe, addrKey, domainOf, cityFrom, emailsIn } from "./util.js";
import { state, throwIfCancelled } from "./state.js";
import { step, addStep } from "./status.js";
import { browse, webSearch, pageTools, gmaps } from "./browser.js";
import { PHONE_RE, parseMaps, parseMapsList, mapsFacts } from "./scrape/maps.js";
import { relName } from "./model.js";
import { conceptsPrompt, groupPrompt, PAGE_TOOLS } from "./prompts.js";

const MAX_LOCATIONS = 40, MAX_MAPS_SEARCHES = 24, MAX_DETAIL_OPENS = 10, MAX_OWNER_CHECKS = 10;

const listedLocations = g => (Array.isArray(g.locations) ? g.locations : []).filter(l => l && (has(l.address) || has(l.name)));
// The first research pass points to a group, franchise or chain: worth scanning every location.
export function looksLikeGroup(out){
  const own = out.ownership || {}, g = out.group || {};
  return /group|franchise|chain/i.test(String(own.type || "")) || Number(own.locations) > 1 || listedLocations(g).length > 1 || has(g.group_name) || (Array.isArray(g.other_concepts) && g.other_concepts.length > 0);
}

export async function scanGroup(out, ctx){
  const own = out.ownership || {}, g = out.group || {}, r = out.restaurant || {};
  const listed = listedLocations(g);
  // The brand family name, not one store's full name ("Spiller Park Coffee", not "Spiller Park Coffee "SP5"").
  const brand = brandCore(String([g.brand_name, ctx.name].find(has))) || String([g.brand_name, ctx.name].find(has));
  const groupName = String([g.group_name, own.brand].find(has) || brand);
  let franchise = /franchise/i.test(String(own.type || ""));

  // 1. Every concept (restaurant brand) the group runs, from its own website and recent coverage.
  const kA = addStep(`Finding every restaurant and concept ${groupName} runs`);
  const gText = await webSearch(`"${groupName}" restaurants`, 5000);
  const cReads = [];
  let cs = null;
  try {
    cs = await ctx.sample.json(conceptsPrompt({r, city: ctx.city, groupName, brand, known: {group: g, ownership: own, website: r.website}, results: gText}),
      {signal: state.ctl.signal, modelTier: "complex", tools: pageTools(cReads, PAGE_TOOLS.concepts)});
  } catch (e) { if (e?.code === "cancelled") throw e; }
  let concepts = (Array.isArray(cs?.concepts) ? cs.concepts : []).filter(c => has(c?.name) && c.status !== "Closed");
  if (!concepts.some(c => brandMatch(c.name, brand) || brandMatch(brand, c.name))) concepts.unshift({name: brand, cuisine: r.cuisine || "", website: r.website || "", cities: [ctx.city].filter(Boolean), status: "Open"});
  concepts = concepts.slice(0, 20);
  const realGroup = String(cs?.group_name || groupName);
  if (cs?.franchise === true) franchise = true;
  step(kA, "done", `${realGroup}: ${concepts.length} concept${concepts.length === 1 ? "" : "s"} (${concepts.map(c => c.name).join(", ").slice(0, 140)})`);

  // 2. Every location of every concept: the group's listing, then Google Maps in each city the concept is in.
  const locs = [];
  const add = (l, src, concept) => {
    const key = addrKey(l.address), town = cityFrom(l.address);
    const same = key && locs.find(x => x.key === key && (!x.town || !town || x.town === town));
    if (same) {
      for (const f of ["phone", "email", "rating", "count"]) if (!has(same[f]) && has(l[f])) same[f] = l[f];
      if (town && !same.town) { same.town = town; same.address = l.address; }
      if (!has(same.concept) && has(concept)) same.concept = concept;
      same.sources.add(src); return;
    }
    if (!key && !has(l.name)) return;
    if (!key && locs.some(x => normName(x.name) === normName(l.name) && !x.key)) return;
    locs.push({key, town, concept: concept || "", name: String(l.name || concept || brand), address: String(l.address || ""), phone: String(l.phone || ""), email: String(l.email || ""),
      rating: String(l.rating || ""), count: String(l.count || "").replace(/,/g, ""), website: "", sources: new Set([src])});
  };
  add({name: r.name, address: r.address, phone: r.phone, email: r.email}, "This restaurant", brand);
  listed.forEach(l => add(l, "Website locations list", concepts.find(c => brandMatch(l.name, c.name))?.name || brand));

  // Only this restaurant's own concept is scanned location by location; the others are listed, with a Deep dive button each.
  const mine = concepts.find(c => brandMatch(c.name, brand) || brandMatch(brand, c.name)) || {name: brand, cities: [ctx.city]};
  const searches = (Array.isArray(mine.cities) && mine.cities.length ? mine.cities : [ctx.city]).filter(has).slice(0, 6)
    .map(city => ({concept: mine.name, q: `${brandCore(mine.name) || mine.name} ${city}`}));
  const brandDomains = new Set([domainOf(r.website), domainOf(ctx.site), domainOf(mine.website), domainOf(g.group_website), domainOf(cs?.group_website)].filter(Boolean));
  const maybes = [];
  const kB = addStep(`Finding locations on Google Maps (0 of ${Math.min(searches.length, MAX_MAPS_SEARCHES)} searches)`);
  for (const [i, s] of searches.slice(0, MAX_MAPS_SEARCHES).entries()) {
    throwIfCancelled();
    try {
      const t = await browse(gmaps(s.q), "text", 14000);
      const p = parseMaps(t);
      if (p.kind === "place") { const f = mapsFacts(t); if (brandMatch(f.name, s.concept) || brandDomains.has(domainOf(f.website))) add(f, "Google Maps", s.concept); }
      else for (const c of parseMapsList(t)) {
        if (brandMatch(c.name, s.concept)) add(c, "Google Maps", s.concept);
        else if (brandMaybe(c.name, s.concept) && !maybes.some(m => addrKey(m.c.address) === addrKey(c.address))) maybes.push({c, s});
      }
    } catch {}
    step(kB, "live", `Finding locations on Google Maps (${i + 1} of ${Math.min(searches.length, MAX_MAPS_SEARCHES)} searches, ${locs.length} locations so far)`);
  }
  // Names that only partly match: the same website as the brand means it's the same brand.
  const toCheck = maybes.filter(m => !locs.some(l => l.key && l.key === addrKey(m.c.address))).slice(0, 6);
  if (toCheck.length && brandDomains.size) {
    const kM = addStep(`Checking ${toCheck.length} similarly named place${toCheck.length === 1 ? "" : "s"} against ${[...brandDomains][0]}`);
    let kept = 0;
    for (const {c, s} of toCheck) {
      throwIfCancelled();
      try {
        const t = await browse(gmaps(`${c.name} ${c.address} ${s.q.split(" ").slice(-2).join(" ")}`), "text", 6000);
        const f = parseMaps(t).kind === "place" ? mapsFacts(t) : null;
        if (f && brandDomains.has(domainOf(f.website))) { add({...c, ...f, name: c.name}, "Google Maps (same website as the brand)", s.concept); kept++; }
      } catch {}
    }
    step(kM, "done", kept ? `${kept} more location${kept === 1 ? "" : "s"} share the brand's website` : "None of them share the brand's website");
  }
  const list = locs.slice(0, MAX_LOCATIONS);
  step(kB, "done", `Found ${locs.length} ${mine.name} location${locs.length === 1 ? "" : "s"}${locs.length > MAX_LOCATIONS ? `; keeping the first ${MAX_LOCATIONS}` : ""}`);

  // 3. Open each location on Google Maps: its full address, phone, and the website it links to
  //    (a franchised store often links its own site or its franchisee's, not the group's).
  const needDetail = list.slice(0, MAX_DETAIL_OPENS);
  for (const [i, l] of needDetail.entries()) {
    throwIfCancelled();
    const k = addStep(`Opening ${l.name}${l.address ? " · " + l.address : ""} (${i + 1} of ${needDetail.length})`);
    try {
      const t = await browse(gmaps(`${l.name} ${l.address}${l.town ? "" : " " + (l.concept && concepts.find(c => c.name === l.concept)?.cities?.[0] || ctx.city)}`.trim()), "text", 6000);
      const p = parseMaps(t);
      let f = p.kind === "place" ? mapsFacts(t) : null;
      if (!f && p.kind === "list") { const c = parseMapsList(t).find(c => addrKey(c.address) === l.key); if (c) f = {...c, website: ""}; }
      if (f) {
        if (!has(l.phone) && has(f.phone)) l.phone = f.phone;
        if (has(f.rating)) { l.rating = f.rating; l.count = String(f.count || "").replace(/,/g, ""); }
        if (has(f.website)) l.website = f.website;
        if (f.address && f.address.includes(",")) { l.address = f.address; l.town = cityFrom(f.address); }
      }
      step(k, "done", `${l.name} · ${l.address || "address unknown"}${l.phone ? " · " + l.phone : ""}`);
    } catch { step(k, "done", `${l.name}: couldn't open on Google Maps`); }
  }

  // 4. Ownership is decided location by location: a group can own some stores and franchise others.
  //    First, does the brand franchise at all? Then, for each store, is there a franchisee or a different operator?
  const kF = addStep(`Checking whether ${mine.name} sells franchises`);
  const franchiseText = await webSearch(`"${mine.name}" franchise OR franchisee OR "franchise opportunities"`, 3500);
  const sellsFranchises = franchise || /franchis/i.test(franchiseText);
  step(kF, "done", sellsFranchises ? `${mine.name} shows signs of franchising, so each location's owner is checked` : `No sign that ${mine.name} franchises`);
  const checks = list.slice(0, MAX_OWNER_CHECKS);
  const kO = addStep(`Checking who owns each location (0 of ${checks.length})`);
  for (const [i, l] of checks.entries()) {
    throwIfCancelled();
    const street = String(l.address).split(",")[0];
    l.ownerText = await webSearch(sellsFranchises
      ? `"${mine.name}" "${street}" franchisee OR franchise OR "owned by" OR owner OR LLC`
      : `"${mine.name}" "${street}" owner OR "owned by"`, 2200);
    step(kO, "live", `Checking who owns each location (${i + 1} of ${checks.length})`);
  }
  step(kO, "done", `Checked who owns ${checks.length} location${checks.length === 1 ? "" : "s"}`);

  // 5. Decision-makers across the group: leadership, operations, and each concept's managers.
  const dmQueries = [
    `"${realGroup}" "director of operations"`,
    `"${realGroup}" "operations manager"`,
    `"${realGroup}" COO OR "chief operating officer" OR "vice president of operations" OR "VP of operations"`,
    `"${realGroup}" "district manager" OR "area manager" OR "regional manager" OR "area director"`,
    `"${realGroup}" CEO OR founder OR owner OR partner`,
    `"${realGroup}" "director of technology" OR "director of IT" OR "off-premise" OR "director of marketing"`,
    // This restaurant's owner and GM search already ran in the main lookup; its results are reused below.
    ...(ctx.ownerSearch ? [] : [`"${mine.name}" ${ctx.city || ""} "general manager"`.trim()]),
    ...(sellsFranchises ? [`"${mine.name}" franchisee ${ctx.city || ""}`.trim()] : []),
  ];
  const kD = addStep(`Searching for decision-makers (0 of ${dmQueries.length} searches)`);
  const dmFound = [];
  if (ctx.ownerSearch) dmFound.push({search: `"${ctx.name}" owner OR "general manager" OR founder (from the main lookup)`, results: ctx.ownerSearch});
  for (const [i, q] of dmQueries.entries()) {
    throwIfCancelled();
    const t = await webSearch(q, 3500);
    if (t) dmFound.push({search: q, results: t});
    step(kD, "live", `Searching for decision-makers (${i + 1} of ${dmQueries.length} searches)`);
  }
  for (const u of (Array.isArray(cs?.leadership_pages) ? cs.leadership_pages : []).filter(safeUrl).slice(0, 2)) {
    try { dmFound.push({search: "Group leadership page " + u, results: await browse(u, "text", 6000)}); } catch {}
  }
  step(kD, "done", `Ran ${dmQueries.length} decision-maker searches`);

  // 6. Concept and group websites: contact pages for business emails and phone numbers.
  const mainDomain = domainOf(r.website) || domainOf(ctx.site);
  const sites = [...new Set([cs?.group_website, ...list.map(l => l.website && "https://" + domainOf(l.website))]
    .map(domainOf).filter(d => d && d !== mainDomain))].slice(0, 3);
  const siteContacts = [];
  if (sites.length) {
    const kW = addStep(`Reading ${sites.length} group and concept website${sites.length === 1 ? "" : "s"} for emails and phones (0 of ${sites.length})`);
    for (const [i, dmn] of sites.entries()) {
      throwIfCancelled();
      let txt = "";
      for (const path of ["", "/contact"]) { try { txt += "\n" + await browse(`https://${dmn}${path}`, "text", 5000); } catch {} }
      const phones = [...new Set((txt.match(new RegExp(PHONE_RE.source, "g")) || []))].slice(0, 6);
      siteContacts.push({website: dmn, emails: emailsIn(txt), phones});
      step(kW, "live", `Reading group and concept websites for emails and phones (${i + 1} of ${sites.length})`);
    }
    step(kW, "done", `Read ${sites.length} group and concept website${sites.length === 1 ? "" : "s"}`);
  }

  // 7. Claude puts it together: concepts, locations, owners, decision-makers, every email and phone.
  const kC = addStep("Comparing concepts, locations, owners and decision-makers");
  const groupDomains = new Set([mainDomain, domainOf(cs?.group_website), ...brandDomains].filter(Boolean));
  const data = list.map((l, i) => ({n: i + 1, concept: l.concept, name: l.name, address: l.address, phone: l.phone, email: l.email,
    website: l.website || "", website_matches_group: l.website ? groupDomains.has(domainOf(l.website)) : "unknown",
    found_in: [...l.sources].join("; "), owner_search_results: l.ownerText || "(not checked)"}));
  const first = {restaurant: {name: r.name, address: r.address, phone: r.phone, email: r.email, website: r.website, phones: r.phones, emails: r.emails},
    ownership: own, decision_makers_found_earlier: out.decision_makers};
  const g2 = await ctx.sample.json(groupPrompt({r, city: ctx.city, group: realGroup, concept: mine.name, brand: brandCore(mine.name) || mine.name, franchise,
    first, concepts, total: locs.length, locations: data, siteContacts, searches: dmFound, franchiseResults: franchiseText, franchiseEvidence: cs?.franchise_evidence}),
    {signal: state.ctl.signal, modelTier: "complex"});
  step(kC, "done", "Group scan finished");
  if (!g2 || typeof g2 !== "object") return null;
  // Ratings, reviews and links come from the pages themselves, not from Claude's retelling.
  const locsOut = (Array.isArray(g2.locations) ? g2.locations : []).map(x => {
    const src = list[Number(x?.n) - 1] || {};
    const loc = {...x, concept: mine.name, name: x?.name || src.name, address: x?.address || src.address, phone: x?.phone || src.phone,
      rating: src.rating || "", reviews: src.count || "", website: src.website ? "https://" + domainOf(src.website) : ""};
    // Older labels map onto the two that matter; a group-owned store's owner is the group.
    const rel = relName(loc.relation);
    loc.relation = ["Group-owned", "Franchised", "Unrelated", "Unknown"].includes(rel) ? rel : "Unknown";
    // Same website as the brand, or listed on the brand's own site: never an unrelated business.
    const sameSite = src.website && groupDomains.has(domainOf(src.website));
    if (loc.relation === "Unrelated" && (sameSite || (src.sources && src.sources.has("Website locations list")))) {
      loc.relation = franchise ? "Franchised" : "Group-owned";
      loc.evidence = (sameSite ? "Same website as the brand. " : "Listed on the brand's website. ") + (loc.evidence || "");
    }
    // A franchised store always has a different owner: the franchisee, never the group.
    if (loc.relation === "Franchised") {
      const o = normName(loc.owner), grp = [realGroup, g2.owner_name, g2.group_name].map(normName).filter(Boolean);
      if (!o || grp.some(gn => o === gn || o.includes(gn) || gn.includes(o))) loc.owner = "Franchisee (name not found)";
    }
    if (loc.relation === "Group-owned" && !has(loc.owner)) loc.owner = has(g2.owner_name) && normName(g2.owner_name) !== normName(realGroup) ? `${realGroup} (${g2.owner_name})` : realGroup;
    return loc;
  });
  // The brand-level label follows from the locations: all group-owned, all franchised, or a mix.
  const nOwned = locsOut.filter(l => l.relation === "Group-owned").length, nFranchised = locsOut.filter(l => l.relation === "Franchised").length;
  const model = nFranchised && nOwned ? "Mixed" : nFranchised ? "Franchise" : "Group-owned";
  const conceptList = concepts.map(c => ({name: c.name, cuisine: c.cuisine || "", website: safeUrl(c.website) || "",
    cities: (Array.isArray(c.cities) ? c.cities : [c.cities]).filter(has), current: normName(c.name) === normName(mine.name)}));
  return {...g2, franchise: model !== "Group-owned", business_model: model, owned_count: nOwned, franchised_count: nFranchised, sells_franchises: sellsFranchises,
    franchise_evidence: model !== "Group-owned" ? (cs?.franchise_evidence || "") : "",
    ownership_pattern: model, brand: realGroup, group_name: g2.group_name || realGroup, concept: mine.name,
    concepts: conceptList, locations: locsOut, scanned: list.length, found: locs.length,
    sources: [...new Set([...cReads, cs?.group_website].filter(safeUrl))]};
}
