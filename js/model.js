// Derived views over a saved dossier: contacts, group ownership and the people list.
import { has, normName } from "./util.js";

// Every phone number and email, deduplicated: this store's first, then the rest of the group's.
export function contactLists(d){
  const r = d.restaurant || {}, gs = d.group_scan || {};
  const phones = [], emails = [];
  const addP = (number, label, source) => { const k = String(number || "").replace(/\D/g, "").slice(-10); if (k.length < 10 || phones.some(p => p.k === k)) return; phones.push({k, number: String(number).trim(), label: label || "", source: source || ""}); };
  const addE = (email, label, source) => { const e = String(email || "").trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(e) || emails.some(x => x.email === e)) return; emails.push({email: e, label: label || "", source: source || ""}); };
  addP(r.phone, "This location");
  (Array.isArray(r.phones) ? r.phones : []).forEach(p => addP(p?.number, p?.label, p?.source));
  (Array.isArray(gs.phones) ? gs.phones : []).forEach(p => addP(p?.number, p?.label, p?.source));
  addE(r.email, "", r.email_source);
  (Array.isArray(r.emails) ? r.emails : []).forEach(e => addE(e?.email, e?.label, e?.source));
  (Array.isArray(gs.emails) ? gs.emails : []).forEach(e => addE(e?.email, e?.label, e?.source));
  return {phones, emails};
}

const REL_ORDER = {"Group-owned": 0, "Same owner": 0, "Corporate-owned": 0, "Franchised": 1, "Franchisee": 1, "Different owner": 1, "Unknown": 2, "Unrelated": 3};
// Results saved by earlier versions used other words for the same thing.
export const relName = v => ({"Same owner": "Group-owned", "Corporate-owned": "Group-owned", "Franchisee": "Franchised", "Different owner": "Franchised"}[v] || v || "Unknown");
export const groupLocs = d => (Array.isArray(d.group_scan?.locations) ? [...d.group_scan.locations] : []).sort((a, b) => (REL_ORDER[a?.relation] ?? 2) - (REL_ORDER[b?.relation] ?? 2) || String(a?.name).localeCompare(String(b?.name)));
// Is this owner just the group (or its owners)? A franchised store can't have the group as its owner.
export const isGroupName = (owner, gs) => { const o = normName(owner); return !!o && [gs?.group_name, gs?.brand, gs?.owner_name].map(normName).filter(Boolean).some(g => o === g || o.includes(g) || g.includes(o)); };
export function modelOf(gs){
  if (["Mixed", "Franchise", "Group-owned"].includes(gs?.business_model)) return gs.business_model;
  // No label saved: count the locations themselves.
  const locs = Array.isArray(gs?.locations) ? gs.locations : [];
  const owned = locs.filter(l => relName(l.relation) === "Group-owned").length, fr = locs.filter(l => relName(l.relation) === "Franchised").length;
  return owned && fr ? "Mixed" : fr || gs?.franchise === true ? "Franchise" : "Group-owned";
}
export const isFranchise = gs => modelOf(gs) !== "Group-owned";

export const LEVELS = ["Ownership", "Executive", "Operations", "Location", "Culinary & other"];
// Everyone who decides, each person once: this restaurant's owner/GM, the group's leadership, and anyone the deeper intel found.
const CONF_RANK = {high: 0, medium: 1, low: 2};
const levelOf = s => /owner|franchisee|founder|partner|proprietor/i.test(s) ? "Ownership"
  : /\b(ceo|coo|cfo|president|vp|vice president|chief|corporate|executive)\b/i.test(s) ? "Executive"
  : /operations|district|regional|area manager|director/i.test(s) ? "Operations"
  : /general manager|\bgm\b|manager|operator/i.test(s) ? "Location" : "Culinary & other";
export function allPeople(d){
  const map = new Map(), x = d.dm_intel;
  const add = p => {
    const k = normName(p.name); if (!k) return;
    const cur = map.get(k);
    if (!cur) { map.set(k, p); return; }
    for (const f of ["title", "scope", "notes", "source"]) if (!has(cur[f]) && has(p[f])) cur[f] = p[f];
    if (p.status !== "Possibly former") cur.status = "Current";
    if ((CONF_RANK[p.confidence] ?? 2) < (CONF_RANK[cur.confidence] ?? 2)) cur.confidence = p.confidence;
    if ((LEVELS.indexOf(p.level)) < LEVELS.indexOf(cur.level)) cur.level = p.level;
  };
  (Array.isArray(d.decision_makers) ? d.decision_makers : []).filter(p => has(p?.name)).forEach(p =>
    add({name: p.name, title: [p.title, p.role && p.role !== p.title ? p.role : ""].filter(has).join(" · "), level: levelOf(`${p.role} ${p.title}`), scope: "This restaurant", notes: p.notes, source: p.source, confidence: p.confidence, status: "Current"}));
  (Array.isArray(d.group_scan?.decision_makers) ? d.group_scan.decision_makers : []).filter(p => has(p?.name)).forEach(p =>
    add({name: p.name, title: p.title, level: LEVELS.includes(p.level) ? p.level : levelOf(p.title), scope: p.scope, source: p.source, confidence: p.confidence, status: p.status === "Possibly former" ? "Possibly former" : "Current"}));
  // Deeper intel: attach to the matching person, or add someone new it found.
  for (const ip of (Array.isArray(x?.people) ? x.people : []).filter(p => has(p?.name))) {
    const k = normName(ip.name), last = k.split(" ").pop();
    let cur = map.get(k) || [...map.values()].find(p => { const n = normName(p.name).split(" "); return n.length > 1 && n.pop() === last && n[0][0] === k[0]; });
    if (!cur) { add({name: ip.name, title: ip.title, level: levelOf(ip.title || ""), scope: "", confidence: ip.confidence, status: "Current"}); cur = map.get(k); }
    cur.intel = ip;
  }
  return [...map.values()].sort((a, b) => (a.status === "Possibly former") - (b.status === "Possibly former"));
}
