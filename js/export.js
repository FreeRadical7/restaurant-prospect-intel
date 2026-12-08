// Copy summary and CSV download.
import { $, has } from "./util.js";
import { contactLists, relName, groupLocs, modelOf } from "./model.js";
import { callPlan, cleanPoint } from "./callplan.js";

function flat(d){
  const r=d.restaurant||{}, dm=d.decision_makers||[], gs=d.group_scan||{};
  const {phones, emails} = contactLists(d);
  return {
    restaurant:r.name, address:r.address, phone:r.phone,
    all_phones:phones.map(p=>p.number+(p.label?` (${p.label})`:"")).join("; "), multiple_phones:phones.length>1?"Yes":"No",
    email:r.email, email_source:r.email_source,
    all_emails:emails.map(e=>e.email+(e.label?` (${e.label})`:"")).join("; "), multiple_emails:emails.length>1?"Yes":"No",
    website:r.website, facebook:r.facebook, instagram:r.instagram,
    restaurant_group:gs.group_name, business_model:gs.business_model, franchise:gs.business_model ? ({"Mixed":"Some locations","Franchise":"Yes"}[modelOf(gs)] || "No") : "",
    group_owned_locations:gs.owned_count, franchised_locations:gs.franchised_count, group_concepts:(Array.isArray(gs.concepts)?gs.concepts:[]).map(c=>c.name).join("; "),
    group_decision_makers:(Array.isArray(gs.decision_makers)?gs.decision_makers:[]).filter(p=>p.status!=="Possibly former").map(p=>`${p.name} (${p.title||""}${p.scope?", "+p.scope:""})`).join("; "),
    group_locations:gs.total_locations, group_ownership:gs.ownership_pattern, group_ownership_summary:gs.ownership_summary, all_locations_found:gs.all_found,
    hours:(Array.isArray(r.hours)?r.hours.join("; "):r.hours),
    pos:d.pos?.system, pos_evidence:d.pos?.evidence, online_ordering:d.online_ordering?.platform,
    third_party_delivery:(d.delivery?.third_party||[]).join("; "), own_drivers:d.delivery?.in_house,
    ownership:d.ownership?.type, locations:d.ownership?.locations, brand:d.ownership?.brand,
    google_rating:d.reviews?.rating, google_reviews:d.reviews?.count, review_summary:d.reviews?.summary,
    decision_makers:dm.map(p=>`${p.name} (${p.title||p.role||""})`).join("; "), multiple_dms:dm.length>1?"Yes":"No",
    shipday_fit:d.shipday_fit?.score, shipday_angle:cleanPoint(d.shipday_fit?.angle) ? d.shipday_fit?.angle : "",
    ...(() => { const c = callPlan(d); return {
      icp:c.icp, call_priority:{top:"Top priority",good:"ICP",other:"Outside core ICP",skip:"Skip for now"}[c.priority],
      hypothesis:c.hypothesis, call_branch:`${c.branch} (${c.branchInfo.name})`, opener:c.opener, branch_question:c.branchInfo.ask, value_hook:c.branchInfo.hook,
      toast_delivery:d.shipday_fit?.toast_delivery, guest_delivery_fee:d.shipday_fit?.guest_delivery_fee, likely_tds:d.shipday_fit?.likely_tds,
      one_star_delivery:d.shipday_fit?.one_star_delivery, app_markup:d.shipday_fit?.app_markup, catering:d.shipday_fit?.catering, catering_via:(Array.isArray(d.shipday_fit?.catering_channels)?d.shipday_fit.catering_channels:[]).join(", "), catering_details:d.shipday_fit?.catering_details, uses_shipday:d.shipday_fit?.uses_shipday,
      ae_handoff:c.handoff }; })()
  };
}
const LOC_COLS = ["concept", "name", "address", "phone", "email", "owner", "relation", "rating", "reviews", "website", "evidence"];
export function summaryText(d){
  const main = Object.entries(flat(d)).filter(([,v])=>has(v)).map(([k,v])=>`${k.replace(/_/g," ")}: ${v}`).join("\n");
  const gs = d.group_scan || {}, locs = groupLocs(d);
  const cs = Array.isArray(gs.concepts) ? gs.concepts : [], gd = Array.isArray(gs.decision_makers) ? gs.decision_makers : [];
  let s = main;
  if (cs.length) s += `\n\nConcepts (${gs.group_name || ""}):\n` + cs.map(c => "- " + [c.name, c.cuisine, (Array.isArray(c.cities) ? c.cities : [c.cities]).filter(has).join(", "), c.website].filter(has).join(" | ")).join("\n");
  if (gd.length) s += "\n\nGroup decision-makers:\n" + gd.map(p => "- " + [p.name, p.title, p.scope, p.status, p.source].filter(has).join(" | ")).join("\n");
  const xi = d.dm_intel;
  if (xi) {
    s += "\n\nWhere to catch the decision-makers:" + (has(xi.summary) ? "\n" + xi.summary : "");
    for (const p of (Array.isArray(xi.people) ? xi.people : [])) s += "\n- " + [p.name, p.where_to_find, p.recent_news, p.best_approach].filter(has).join(" | ");
    for (const e of (Array.isArray(xi.expansion) ? xi.expansion : [])) s += "\n- New location: " + [e.what, e.where, e.when, e.status].filter(has).join(" | ");
  }
  if (locs.length) s +="\n\nLocations:\n" + locs.map(l => "- " + [l.concept, l.name, l.address, l.phone, l.email, l.owner && "owner: " + l.owner, relName(l.relation)].filter(has).join(" | ")).join("\n");
  return s;
}
const DM_COLS = ["name", "title", "level", "scope", "status", "source", "confidence"];
export async function downloadCsv(d){
  const m = $("#actmsg");
  const dl = await window.claude?.use?.("downloads").catch(()=>null);
  if (!dl) { m.textContent = "Download isn't available here. Use Copy summary instead."; return; }
  const f = flat(d), q = v => `"${String(v ?? "").replace(/"/g,'""')}"`;
  let csv = Object.keys(f).join(",") + "\n" + Object.values(f).map(q).join(",");
  const locs = groupLocs(d);
  if (locs.length) csv += "\n\n" + ["location_" + LOC_COLS[0], ...LOC_COLS.slice(1)].join(",") + "\n" + locs.map(l => LOC_COLS.map(c => q(l[c])).join(",")).join("\n");
  const gd = Array.isArray(d.group_scan?.decision_makers) ? d.group_scan.decision_makers : [];
  if (gd.length) csv += "\n\n" + ["decision_maker", ...DM_COLS.slice(1)].join(",") + "\n" + gd.map(p => DM_COLS.map(c => q(p[c])).join(",")).join("\n");
  try { await dl.save({filename:`${String(f.restaurant||"restaurant").replace(/[^\w-]+/g,"-").toLowerCase()}-prospect.csv`, data:csv}); m.textContent = "Saved."; }
  catch { m.textContent = "Download was cancelled."; }
}
