// The dossier: a summary up top (who, key tags, four quick facts), then tabs so nothing needs a long scroll.
import { $, esc, has, fitColor, copyBtn } from "../util.js";
import { state } from "../state.js";
import { allPeople, contactLists } from "../model.js";
import { callPlan, callPlanHtml, cleanPoint } from "../callplan.js";
import { businessPanel } from "./business.js";
import { peoplePanel } from "./people.js";
import { groupPanel, modelBadge } from "./group.js";
import { dmIntel } from "../intel.js";
import { downloadCsv, summaryText } from "../export.js";

export function render(d){
  const r = d.restaurant||{}, rv = d.reviews||{}, pos = d.pos||{}, dl = d.delivery||{}, own = d.ownership||{}, fit = d.shipday_fit||{};
  const allDms = allPeople(d).filter(p => p.status !== "Possibly former").length;
  const score = Math.max(0, Math.min(5, Number(fit.score)||0));
  const {phones, emails} = contactLists(d);
  const c = callPlan(d);
  const apps = (Array.isArray(dl.third_party) ? dl.third_party : []).filter(has);
  const isGroup = !!(d.group_scan || d.group_pending);
  const groupCount = d.group_scan ? (d.group_scan.total_locations || (d.group_scan.locations || []).length) : "";

  // Tags: the handful of facts a rep scans first.
  const prio = {top: ["yes", "Top priority"], good: ["yes", c.icp ? `ICP · ${c.icp}` : "ICP"], other: ["", "Outside core ICP"], skip: ["no", "Skip for now"]}[c.priority];
  const tags = [
    score ? `<span class="pill fitpill" style="--fitc:${fitColor(score)}">Fit ${score}/5</span>` : "",
    `<span class="pill ${prio[0]}">${esc(prio[1])}</span>`,
    has(pos.system) && pos.system !== "Unknown" ? `<span class="pill">POS · ${esc(pos.system)}</span>` : "",
    apps.length ? `<span class="pill">${esc(apps.join(" · "))}</span>` : `<span class="pill">No delivery apps found</span>`,
    /^(yes|likely)/i.test(String(dl.in_house || "")) ? `<span class="pill yes">Own drivers</span>` : "",
    d.group_scan ? modelBadge(d.group_scan) : has(own.type) && own.type !== "Unknown" ? `<span class="pill">${esc(own.type)}</span>` : "",
    has(rv.rating) ? `<span class="pill">${esc(rv.rating)}★${has(rv.count) ? ` · ${esc(Number(rv.count).toLocaleString())}` : ""}</span>` : "",
  ].filter(Boolean).join("");

  // Four quick facts: who to ask for, how to reach them, and whether to call now.
  const t = c.timing;
  const facts = `
    <div class="fact"><div class="k">Ask for</div>${c.dm ? `<div class="v">${esc(c.dm.name)}</div><div class="s">${esc(c.dm.title || c.dm.role || "")}</div>` : `<div class="v unk">Owner not found</div><div class="s">Get the name before you call</div>`}</div>
    <div class="fact"><div class="k">Phone</div>${phones.length ? `<div class="v num">${esc(phones[0].number)}</div><div class="s">${esc([phones[0].label, phones.length > 1 ? `+${phones.length - 1} more` : ""].filter(has).join(" · "))}</div>${copyBtn(d, phones[0].number)}` : `<div class="v unk">Not found</div>`}</div>
    <div class="fact"><div class="k">Email</div>${emails.length ? `<div class="v">${esc(emails[0].email)}</div><div class="s">${esc([emails[0].source || emails[0].label, emails.length > 1 ? `+${emails.length - 1} more` : ""].filter(has).join(" · "))}</div>${copyBtn(d, emails[0].email)}` : `<div class="v unk">Not found</div>`}</div>
    <div class="fact"><div class="k">Call now?</div><div class="v ${t.ok === true ? "ok" : t.ok === false ? "wait" : ""}">${t.ok === true ? "Good time" : t.ok === false ? "Not now" : "Check local time"}</div><div class="s">${esc(t.now ? t.now.replace(/^Right now it's /, "").replace(/: .*$/, "") + (t.ok === false ? " · " + t.now.replace(/^.*?there: /, "").replace(/[:.].*$/, "") : "") : "8:30–11:30 a.m. or 1–5:30 p.m. local")}</div></div>`;

  // ---- Tab: Pitch (hypothesis, angle, call plan) ----
  // One hypothesis line, then the call script (the angle and talking points live inside it).
  const lead = c.hypothesis || (cleanPoint(fit.angle) && has(fit.angle) ? fit.angle : "");
  const pitch = `${lead ? `<section class="card"><blockquote class="hyp">${esc(lead)}</blockquote></section>` : ""}${callPlanHtml(d, c)}`;

  const tabs = [
    ["pitch", "Pitch", pitch],
    ["business", "Business", businessPanel(d)],
    ["people", `People${allDms ? ` · ${allDms}` : ""}`, peoplePanel(d)],
    ...(isGroup ? [["group", `Group${groupCount ? ` · ${groupCount}` : ""}`, groupPanel(d)]] : []),
  ];
  if (!tabs.some(([id]) => id === state.currentTab)) state.currentTab = "pitch";

  $("#dossier").innerHTML = `
    <section class="summary card">
      <div class="sumhead">
        <div class="who">
          ${d.example ? `<span class="tag-example">Example · fictional restaurant</span>` : d.mode === "knowledge" ? `<span class="tag-example">Not checked live</span>` : `<span class="eyebrow">Researched ${esc(new Date(d.at).toLocaleDateString(undefined, {month: "short", day: "numeric"}))}</span>`}
          <h2>${esc(r.name || d.query)}</h2>
          <div class="evidence">${esc([r.cuisine, r.address].filter(has).join(" · "))}</div>
        </div>
        ${!d.example ? `<div class="actions"><button class="btn" type="button" data-intel>${d.dm_intel ? "DM intel ✓" : "Deeper DM intel"}</button><button class="btn" id="copyall" type="button">Copy summary</button><button class="btn" id="csv" type="button">CSV</button></div>` : ""}
      </div>
      <div class="pills">${tags}</div>
      <div class="facts">${facts}</div>
      <div id="actmsg" class="eyebrow" aria-live="polite"></div>
    </section>
    <nav class="tabs" role="tablist" aria-label="Dossier sections">${tabs.map(([id, label]) => `<button type="button" role="tab" id="tab-${id}" aria-controls="panel-${id}" aria-selected="${id === state.currentTab}" data-tab="${id}">${esc(label)}</button>`).join("")}</nav>
    ${tabs.map(([id, , html]) => `<div class="panel" role="tabpanel" id="panel-${id}" aria-labelledby="tab-${id}" ${id === state.currentTab ? "" : "hidden"}>${html}</div>`).join("")}`;

  shown = d;
}

// One click handler for every button in the dossier, so nothing is re-bound on each render.
let shown = null;  // the dossier on screen
const ACTIONS = {
  tab(b){
    state.currentTab = b.dataset.tab;
    try { localStorage.setItem("rpi-tab", state.currentTab); } catch {}
    document.querySelectorAll("[data-tab]").forEach(x => x.setAttribute("aria-selected", String(x === b)));
    document.querySelectorAll(".panel").forEach(p => p.hidden = p.id !== "panel-" + state.currentTab);
  },
  copy(b){
    const label = b.textContent;
    navigator.clipboard.writeText(b.dataset.copy).then(() => { b.textContent = "Copied"; setTimeout(() => b.textContent = label, 1500); }, () => b.textContent = "Select and copy");
  },
  dive(b){
    if (state.busy) return;
    $("#name").value = b.dataset.dive; $("#city").value = b.dataset.city || "";
    window.scrollTo?.({top: 0, behavior: "smooth"});
    $("#form").requestSubmit();
  },
  intel(b){
    if (state.busy) return;
    if (shown.dm_intel && b.closest(".summary")) { $("#tab-people")?.click(); $("#panel-people")?.scrollIntoView?.({behavior: "smooth", block: "start"}); return; }
    void dmIntel(shown);  // handles its own errors
  },
  csv(){ void downloadCsv(shown); },
  copyall(){
    const m = $("#actmsg");
    navigator.clipboard.writeText(summaryText(shown)).then(() => m.textContent = "Summary copied", () => m.textContent = "Copy was blocked in this view");
  },
};
$("#dossier").addEventListener("click", e => {
  const b = e.target.closest("button");
  const action = b && Object.keys(ACTIONS).find(a => a in b.dataset || b.id === a);
  if (action) ACTIONS[action](b);
});
