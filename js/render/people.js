// Tab: People: one list, each person once, with the deeper intel inside their row.
import { esc, has, safeUrl, initials, srcFold, domainOf } from "../util.js";
import { LEVELS, allPeople } from "../model.js";

export const peoplePanel = d => dmIntelCard(d) + peopleCard(d);

// An outside link, labelled with its domain unless a label is given.
const link = (u, label) => { const s = safeUrl(u); return s ? `<a href="${esc(s)}" target="_blank" rel="noopener">${esc(label || domainOf(s))}</a>` : ""; };

function peopleCard(d){
  const ps = allPeople(d), r = d.restaurant || {}, gs = d.group_scan || {};
  const current = ps.filter(p => p.status !== "Possibly former").length;
  const row = p => { const i = p.intel || {}; const srcs = [link(p.source, "Source"), ...(Array.isArray(i.sources) ? i.sources : []).map(u => link(u))].filter(Boolean);
    return `<div class="dm ${p.status === "Possibly former" ? "dim" : ""}"><div class="avatar">${esc(initials(p.name))}</div>
      <div><div class="n">${esc(p.name)}</div><div class="t">${esc([p.title, p.scope].filter(has).join(" · "))}</div></div>
      <span>${p.status === "Possibly former" ? `<span class="pill maybe">Possibly former</span>` : p.confidence === "low" || !p.confidence ? `<span class="conf">low confidence</span>` : ""}</span>
      <div class="x intelx">
        ${has(p.notes) ? `<div>${esc(p.notes)}</div>` : ""}
        ${has(i.where_to_find) ? `<div><b>Where:</b> ${esc(i.where_to_find)}</div>` : ""}
        ${has(i.seen_in_reviews) ? `<div><b>In reviews:</b> ${esc(i.seen_in_reviews)}</div>` : ""}
        ${has(i.recent_news) ? `<div><b>Lately:</b> ${esc(i.recent_news)}</div>` : ""}
        ${has(i.best_approach) ? `<div><b>Approach:</b> ${esc(i.best_approach)}</div>` : ""}
        <div class="srcs">${[...srcs, d.example ? "" : `<a href="https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(p.name + " " + (gs.group_name || r.name || ""))}" target="_blank" rel="noopener">LinkedIn</a>`].filter(Boolean).join(" · ")}</div>
      </div></div>`; };
  return `<section class="card">
    <div class="cardhead"><h3>Decision-makers</h3><span class="pill ${current > 1 ? "yes" : ""}">${current ? `${current} current` : "None found"}</span></div>
    ${ps.length ? LEVELS.map(L => { const g = ps.filter(p => p.level === L); return g.length ? `<div class="dmgroup"><div class="eyebrow">${esc(L)}</div><div class="dms">${g.map(row).join("")}</div></div>` : ""; }).join("")
      : `<p class="evidence">No owner or manager named in public sources. Ask for the owner or general manager when you call.</p>`}
  </section>`;
}

// ---------- Deeper DM intel: where to catch the decision-makers ----------
const STATUS_CLS = s => /open/i.test(s) && !/coming/i.test(s) ? "yes" : /coming|rumou?red|announced/i.test(s) ? "maybe" : "";
function dmIntelCard(d){
  if (d.example) return "";
  const x = d.dm_intel;
  if (d.dm_intel_pending) return `<section class="card intel"><div class="cardhead"><h3>Where to catch them</h3><span class="running" aria-hidden="true"><span class="spin"></span></span></div>
    <p class="evidence">Reading Google reviews and owner replies, recent news, new openings and events. The steps show above; this fills in when it's done.</p></section>`;
  if (!x) return `<section class="card intel cta"><div><h3>Dig deeper on the decision-makers</h3>
    <p class="evidence">Where they're likely to be (new openings, the location reviews place them at, events), whether they reply to Google reviews, and fresh hooks for the call. Takes a minute or two.</p></div>
    <button class="btn primary" type="button" data-intel>Find deeper intel</button></section>`;
  const list =v => Array.isArray(v) ? v.filter(Boolean) : [];
  const exp = list(x.expansion).filter(e => has(e?.what));
  const ev = list(x.events).filter(e => has(e?.what));
  const staff = list(x.managers_in_reviews).filter(s => has(s?.name));
  const or = x.owner_replies || {};
  const srcs = [...new Set(list(x.sources).filter(safeUrl))];
  return `<section class="card intel">
    <div class="cardhead"><h3>Where to catch them</h3><div class="actions"><span class="eyebrow">Checked ${esc(new Date(x.at).toLocaleDateString(undefined, {month: "short", day: "numeric"}))}</span><button class="btn" type="button" data-intel>Run again</button></div></div>
    ${has(x.summary) ? `<blockquote class="hyp">${esc(x.summary)}</blockquote>` : ""}
    <div class="grid2">
      ${exp.length ? `<div><div class="eyebrow">New and upcoming locations</div><ul class="intellist">${exp.map(e => `<li><span class="pill ${STATUS_CLS(e.status)}">${esc(e.status || "Unclear")}</span> <b>${esc(e.what)}</b>${has(e.where) ? ` · ${esc(e.where)}` : ""}${has(e.when) ? ` · ${esc(e.when)}` : ""} ${link(e.source)}</li>`).join("")}</ul></div>` : ""}
      ${/^(yes|no)/i.test(or.active || "") ? `<div><div class="eyebrow">Owner replies on Google reviews</div>
        <p class="evidence"><span class="pill ${/^yes/i.test(or.active) ? "yes" : "no"}">${/^yes/i.test(or.active) ? "Replies" : "No replies seen"}</span>${has(or.signed_by) ? ` Signed by <b>${esc(or.signed_by)}</b>.` : ""} ${esc([or.recent, or.tone].filter(has).join(" "))}</p></div>` : ""}
      ${ev.length ? `<div><div class="eyebrow">Events and press</div><ul class="intellist">${ev.map(e => `<li><b>${esc(e.what)}</b>${has(e.when) ? ` · ${esc(e.when)}` : ""} ${link(e.source)}</li>`).join("")}</ul></div>` : ""}
      ${staff.length ? `<div><div class="eyebrow">Managers named in reviews</div><ul class="intellist">${staff.map(s => `<li><b>${esc(s.name)}</b>${has(s.role) ? ` · ${esc(s.role)}` : ""}${has(s.note) ? `<span class="evidence"> ${esc(s.note)}</span>` : ""}</li>`).join("")}</ul></div>` : ""}
    </div>
    ${!exp.length ? `<p class="evidence">No new or upcoming locations found.</p>` : ""}
    ${srcFold(srcs)}
  </section>`;
}
