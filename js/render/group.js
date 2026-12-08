// Tab: Group (ownership, other concepts, every location) and the group-vs-franchise badge.
import { esc, has, show, safeUrl, normName, domainOf } from "../util.js";
import { relName, groupLocs, isGroupName, modelOf, isFranchise } from "../model.js";

export function groupPanel(d){
  const own = d.ownership || {};
  return d.group_pending
    ? `<section class="card"><p class="evidence">Researching the group: its concepts, its locations and its decision-makers. This fills in when the scan finishes.</p></section>`
    : (has(own.notes) && !has(d.group_scan?.ownership_summary) ? `<section class="card"><h3>Ownership</h3><p class="evidence">${esc(own.notes)}</p></section>` : "") + conceptsCard(d) + locationsCard(d);
}

// The group-vs-franchise distinction, shown wherever ownership comes up.
export function modelBadge(gs){
  if (!gs) return "";
  const m = modelOf(gs), locs = Array.isArray(gs.locations) ? gs.locations : [];
  const owned = gs.owned_count ?? locs.filter(l => relName(l.relation) === "Group-owned").length;
  const fr = gs.franchised_count ?? locs.filter(l => relName(l.relation) === "Franchised").length;
  if (m === "Mixed") return `<span class="pill maybe">Mixed · ${esc(owned)} group-owned, ${esc(fr)} franchised (different owner${Number(fr) === 1 ? "" : "s"})</span>`;
  if (m === "Franchise") return `<span class="pill maybe">Franchise · each location has its own owner (the franchisee)</span>`;
  return `<span class="pill yes">Group-owned · same owner at every location</span>`;
}

function locationsCard(d){
  const gs = d.group_scan, locs = groupLocs(d);
  if (!gs || !locs.length) return "";
  const relPill = v => { v = relName(v); return `<span class="pill ${v === "Group-owned" ? "yes" : v === "Franchised" ? "maybe" : v === "Unrelated" ? "no" : ""}">${esc(v)}</span>`; };
  const count = has(gs.total_locations) ? gs.total_locations : locs.filter(l => l.relation !== "Unrelated").length;
  return `<div class="card">
    <div class="cardhead baseline">
      <h3>${esc(gs.concept || "")} locations</h3>
      <div class="pills"><span class="pill">${esc(count)} location${Number(count) === 1 ? "" : "s"}</span>${modelBadge(gs)}${has(gs.all_found) ? `<span class="pill">All found: ${esc(gs.all_found)}</span>` : ""}</div>
    </div>
    ${modelOf(gs) === "Mixed" ? `<div class="notice">Mixed ownership: the group owns some of these locations and franchisees own the others. Pitch the group once for all of its own stores; each franchised store is usually a separate sale to its franchisee.</div>` : ""}
    ${modelOf(gs) === "Franchise" ? `<div class="notice">This is a franchise. Each location can have its own owner (the franchisee), who usually decides on local tools like delivery. Pitch the franchisee for one store; pitch the franchisor's corporate team for brand-wide rollouts.${has(gs.franchise_evidence) ? " " + esc(gs.franchise_evidence) : ""}</div>` : ""}
    ${has(gs.ownership_summary) ? `<p class="plain">${esc(gs.ownership_summary)}</p>` : ""}
    ${has(gs.coverage_note) ? `<p class="evidence">${esc(gs.coverage_note)}${gs.found > gs.scanned ? ` Only the first ${esc(gs.scanned)} of ${esc(gs.found)} are listed.` : ""}</p>` : ""}
    <div class="tablewrap"><table class="loctable">
      <thead><tr><th>Location</th><th>Phone</th><th>Email</th><th>Owner</th><th>Ownership</th></tr></thead>
      <tbody>${locs.map(l => { const w = safeUrl(l.website); return `<tr class="${l.relation === "Unrelated" ? "dim" : ""}">
        <td><div class="n">${esc(l.name)}</div><div class="evidence sm">${esc(l.address)}${has(l.rating) ? ` · ${esc(l.rating)}★ (${esc(Number(l.reviews || 0).toLocaleString())})` : ""}${w ? ` · <a href="${esc(w)}" target="_blank" rel="noopener">${esc(domainOf(w))}</a>` : ""}</div></td>
        <td class="num">${show(l.phone)}</td>
        <td>${show(l.email)}</td>
        <td>${relName(l.relation) === "Franchised"
          ? `${esc(has(l.owner) && !/^franchisee \(name not found\)$/i.test(l.owner) && !isGroupName(l.owner, gs) ? l.owner : "Franchisee, name not found")}<div class="evidence xs mt2">Different owner from ${esc(gs.group_name || gs.brand || "the group")}</div>`
          : show(l.owner)}</td>
        <td>${relPill(l.relation)}${has(l.evidence) && (isFranchise(gs) || relName(l.relation) !== "Group-owned") ? `<div class="evidence xs mt4">${esc(l.evidence)}</div>` : ""}</td>
      </tr>`; }).join("")}</tbody>
    </table></div>
  </div>`;
}

// Every concept the group runs, as links. Deep dive runs a full lookup on that concept.
function conceptsCard(d){
  const gs = d.group_scan, cs = Array.isArray(gs?.concepts) ? gs.concepts.filter(c => has(c?.name)) : [];
  if (cs.length < 2) return "";
  const gw = safeUrl(gs.group_website);
  const cities = c => (Array.isArray(c.cities) ? c.cities : [c.cities]).filter(has);
  return `<div class="card">
    <div class="cardhead baseline">
      <h3>Other concepts${has(gs.group_name) ? ` from ${esc(gs.group_name)}` : ""}</h3>
      <div class="pills"><span class="pill yes">${cs.length} concepts</span>${modelBadge(gs)}${gw ? `<a class="pill" href="${esc(gw)}" target="_blank" rel="noopener">${esc(domainOf(gw))}</a>` : ""}</div>
    </div>
    <ul class="conceptlist">${cs.map(c => { const w = safeUrl(c.website); const here = c.current || normName(c.name) === normName(gs.concept); return `<li>
      <div><span class="n">${w ? `<a href="${esc(w)}" target="_blank" rel="noopener">${esc(c.name)}</a>` : esc(c.name)}</span>${here ? `<span class="best">This restaurant</span>` : ""}
        <div class="evidence sm">${esc([c.cuisine, cities(c).join(" · ")].filter(has).join(" — "))}</div></div>
      ${here || d.example ? "<span></span>" : `<button class="btn dive" type="button" data-dive="${esc(c.name)}" data-city="${esc(cities(c)[0] || "")}">Deep dive →</button>`}
    </li>`; }).join("")}</ul>
  </div>`;
}
