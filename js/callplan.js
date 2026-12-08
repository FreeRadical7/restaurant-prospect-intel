// SDR call plan: "Before You Dial" research + "Book the Held Demo" call flow.
import { esc, has, cityFrom, copyBtn } from "./util.js";

const BRANCHES = {
  A: {name: "In-house drivers",
    ask: "What happens on a Friday night when you get slammed and run short on drivers, or customers call asking where their food is?",
    hook: "Shipday automates your driver dispatch with live tracking texts, and lets you tap DoorDash/Uber drivers for overflow on busy nights without paying marketplace commissions.",
    pain: "running short on drivers on busy nights and fielding \"where's my food\" calls"},
  B: {name: "3P only (DoorDash / Uber Eats / Grubhub)",
    ask: "Roughly how much of that 25–30% commission is going to repeat local customers who already know your name?",
    hook: "We help you move those repeat DoorDash/Uber diners to direct, commission-free ordering, still using on-demand drivers, so you keep the margin and the customer data.",
    pain: "paying 25–30% commission on repeat local customers"},
  C: {name: "Catering / mixed",
    ask: "Who's physically driving your catering trays today: managers, your own drivers, or a marketplace?",
    hook: "Shipday lets you schedule and dispatch catering drop-offs with reliable drivers and send the office manager a live tracking link, so your managers stay in the store.",
    pain: "managers leaving the store to drive catering drop-offs"},
  D: {name: "Heavy phone orders",
    ask: "How many phone-in takeout orders are slipping through the cracks or pulling staff off the counter during dinner rush?",
    hook: "Our AI Receptionist answers every call during the rush, takes the takeout order, and pushes it straight into your POS and dispatch automatically.",
    pain: "phone orders ringing out or pulling staff off the counter during the rush"},
};
const OBJECTIONS = {
  busy: {q: "I'm busy / bad timing", a: "Totally fair, I caught you mid-shift. Quick 5-second question so I don't bug you: are you using your own drivers or DoorDash? Great, let me call you [slow window, e.g., Tue 2:30 PM]."},
  have: {q: "Already have a solution", a: "Makes sense. Who are you running dispatch and delivery through right now? Most [type] owners we talk to keep that setup and only look at us for [overflow drivers / live tracking / commission-free direct orders]. Worth a 15-minute side-by-side?"},
  info: {q: "Send me info", a: "Happy to. So I don't spam you with generic stuff, which part would actually matter to you: cutting 3P commissions, overflow drivers, catering, or handling rush-hour phone orders?"},
  notint: {q: "Not interested", a: "Fair enough. Before I let you go, is it because delivery isn't a focus for you right now, or you're already happy with your delivery margins?"},
  small: {q: "No delivery / too small", a: "Got it, delivery's not the main thing. How heavy are your phone-in takeout orders during lunch and dinner rush? Do calls ever ring out or pull your staff off the counter when it gets slammed?"},
};
// Lines that must never be said on the call.
const NEVER_SAY = /\bfrom toast\b|toast partner(ship)?s?|\b(extend|increase|expand|grow|bigger|wider)\w*\b[^.]{0,40}\bradius\b|\bradius\b[^.]{0,40}\b(extend|increase|expand|grow|bigger|wider)/i;
const OFFER_TALK = /\b(discount|% off|free month|free trial|promo|special offer|deal)\b/i;
export const cleanPoint = s => !NEVER_SAY.test(String(s)) && !OFFER_TALK.test(String(s));

// Which ICP bucket the restaurant falls in. Pizza, BBQ, Asian and Greek win most often; catering is a strong second.
function icpOf(d){
  const r = d.restaurant || {}, fit = d.shipday_fit || {};
  const t = [r.cuisine, r.name].join(" ").toLowerCase();
  if (/pizz/.test(t)) return {icp: "Pizza", type: "pizza", top: true};
  if (/bbq|barbecue|bar-b-q|smokehouse|brisket/.test(t)) return {icp: "BBQ", type: "BBQ", top: true};
  if (/greek|gyro|mediterranean|souvlaki/.test(t)) return {icp: "Greek", type: "Greek", top: true};
  if (/chinese|szechuan|sichuan|dim sum|wok|thai|japanese|sushi|ramen|vietnam|pho\b|korean|asian|indian|hibachi|poke/.test(t)) return {icp: "Asian", type: /chinese|szechuan|sichuan|dim sum|wok/.test(t) ? "Chinese" : "Asian", top: true};
  if (/sandwich|deli\b|\bsubs?\b|hoagie|bagel/.test(t)) return {icp: "Sandwiches/Deli", type: "deli", top: false};
  if (fit.catering === "Yes" || /catering/.test(t)) return {icp: "Catering", type: "catering", top: false};
  return {icp: "", type: has(r.cuisine) ? String(r.cuisine).toLowerCase().split(/[,&/]| and /)[0].trim() : "restaurant", top: false};
}

// When to call: 8:30–11:30 a.m. and 1:00–5:30 p.m. in the restaurant's own time zone, never in the rush.
const TZ_BY_STATE = (() => {
  const m = {};
  "CT DE DC FL GA IN KY ME MD MA MI NH NJ NY NC OH PA RI SC VT VA WV".split(" ").forEach(s => m[s] = "America/New_York");
  "AL AR IL IA KS LA MN MS MO NE ND OK SD TN TX WI".split(" ").forEach(s => m[s] = "America/Chicago");
  "CO ID MT NM UT WY".split(" ").forEach(s => m[s] = "America/Denver");
  m.AZ = "America/Phoenix";
  "CA NV OR WA".split(" ").forEach(s => m[s] = "America/Los_Angeles");
  m.AK = "America/Anchorage"; m.HI = "Pacific/Honolulu";
  return m;
})();
function callTiming(d){
  const r = d.restaurant || {};
  const st = (String(r.address || d.city || "").match(/,\s*([A-Z]{2})\b(?:\s+\d{5})?/g) || []).map(x => x.replace(/[^A-Z]/g, "").slice(0, 2)).pop();
  const tz = TZ_BY_STATE[st];
  if (!tz) return {now: "", ok: null};
  let h = 0, m = 0, shown = "";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {timeZone: tz, hour: "numeric", minute: "2-digit", hour12: false}).formatToParts(new Date());
    h = Number(parts.find(p => p.type === "hour")?.value) % 24; m = Number(parts.find(p => p.type === "minute")?.value);
    shown = new Date().toLocaleTimeString("en-US", {timeZone: tz, hour: "numeric", minute: "2-digit"});
  } catch { return {now: "", ok: null}; }
  const mins = h * 60 + m;
  const ok = (mins >= 510 && mins < 690) || (mins >= 780 && mins < 1050);
  const why = ok ? "a good time to call" : mins >= 690 && mins < 780 ? "lunch rush: don't call now, or book a time and get off the phone"
    : mins >= 1050 && mins < 1260 ? "dinner rush: don't call now" : "outside calling hours";
  return {now: `Right now it's ${shown} there: ${why}.`, ok};
}

export function callPlan(d){
  const r = d.restaurant || {}, dl = d.delivery || {}, fit = d.shipday_fit || {}, pos = d.pos || {}, own = d.ownership || {}, rv = d.reviews || {};
  const {icp, type, top} = icpOf(d);
  const apps = (Array.isArray(dl.third_party) ? dl.third_party : []).filter(has);
  const inHouse = /^(yes|likely)/i.test(String(dl.in_house || ""));
  const catering = fit.catering === "Yes";
  const branch = BRANCHES[fit.branch] ? fit.branch : catering ? "C" : inHouse ? "A" : apps.length ? "B" : "D";
  const toast = /toast/i.test(String(pos.system || ""));
  const independent = /independent/i.test(String(own.type || ""));
  const corporate = /franchise|corporate|chain/i.test(String(own.type || "")) || ["Franchise", "Mixed"].includes(d.group_scan?.business_model);
  // Who to ask for: the restaurant's own owner or GM first, then the group's operations lead.
  const people = [...(Array.isArray(d.decision_makers) ? d.decision_makers : []),
    ...(Array.isArray(d.group_scan?.decision_makers) ? d.group_scan.decision_makers.filter(p => p.status !== "Possibly former") : [])].filter(p => has(p?.name));
  const owner = people.find(p => /owner|franchisee|founder/i.test(`${p.role} ${p.title}`));
  const dm = owner || people.find(p => /general manager|operations/i.test(`${p.role} ${p.title}`)) || people[0];
  const first = dm ? String(dm.name).split(/\s+/)[0] : "";
  const town = (cityFrom(r.address) || d.city || "").split(",")[0].trim() || "[City]";
  const setup = [inHouse ? "Own drivers" : "", apps.length ? apps.join(" + ") : "", catering ? "Catering" : ""].filter(Boolean).join(" + ") || "No delivery found";
  const obj = !apps.length && !inHouse ? OBJECTIONS.small : OBJECTIONS.have;
  const priority = fit.skip_reason && has(fit.skip_reason) ? "skip" : independent && toast && top ? "top" : (independent && toast) || top || icp === "Catering" ? "good" : "other";

  // The five-minute research checklist, filled from the dossier. It only keeps what the summary doesn't already show,
  // or what still needs doing: the owner's name only when it's missing, review complaints and app markup only when found.
  const check = [
    owner ? null : {k: "Owner name", ok: false, v: dm ? `No owner named. Best contact: ${dm.name}${has(dm.title) ? ", " + dm.title : ""}. Get the owner's name before you call (71% vs. 38% past the gatekeeper).` : "Not found. Get the owner's name before you call (71% vs. 38% past the gatekeeper)."},
    {k: "Toast ordering page", ok: toast && fit.toast_delivery === "On", v: !toast ? (has(pos.system) && pos.system !== "Unknown" ? `Not on Toast (POS: ${pos.system}).` : "POS not confirmed.")
      : [`Delivery ${({"On": "is on", "Off": "is off"})[fit.toast_delivery] || "not confirmed"}`, has(fit.guest_delivery_fee) ? `guest pays ${fit.guest_delivery_fee}` : "", fit.likely_tds === "Yes" ? "likely on TDS (Toast Delivery Services)" : fit.likely_tds === "No" ? "probably not on TDS" : ""].filter(Boolean).join(" · ") + "."},
    has(fit.one_star_delivery) || has(rv.delivery_mentions) ? {k: "Delivery complaints", ok: true, v: has(fit.one_star_delivery) ? fit.one_star_delivery : rv.delivery_mentions} : null,
    has(fit.app_markup) ? {k: "App markup", ok: true, v: fit.app_markup} : null,
    {k: "Catering", ok: catering, v: catering ? [`Offers catering${fit.catering_delivered === "Yes" ? " and delivers it" : fit.catering_delivered === "No" ? ", pickup only" : ""}`, Array.isArray(fit.catering_channels) && fit.catering_channels.length ? `ordered via ${fit.catering_channels.join(", ")}` : "", has(fit.catering_details) ? fit.catering_details : ""].filter(Boolean).join(" · ") + "." : fit.catering === "No" ? "No catering found." : "Not confirmed. Ask: do you do catering or large party orders?"},
  ].filter(Boolean);
  const flags = [
    has(fit.uses_shipday) ? `Shipday history: ${fit.uses_shipday}` : "",
    corporate ? "Decisions may be made at corporate or by a franchisee: confirm who signs before you pitch." : "",
  ].filter(Boolean);

  return {
    icp, priority, branch, branchInfo: BRANCHES[branch], dm, check, flags,
    hypothesis: has(fit.hypothesis) && cleanPoint(fit.hypothesis) ? fit.hypothesis : "",
    timing: callTiming(d),
    opener: `Hey ${first || "[Name]"}, it's [Rep] with Shipday. We work with ${type} spots around ${town}${toast ? " and integrate directly with Toast" : ""}. Quick question before I take your time: how are you handling delivery right now? Your own drivers, DoorDash/Uber, or a mix?`,
    gatekeeper: `No problem. I'm calling from Shipday about how ${r.name || "[Restaurant]"} handles delivery dispatch. Who's the best person to speak with on that, and when are they usually off the line?`,
    qualify: ["Are you the one who handles delivery and phone orders, or do you run that with a partner?", "Roughly how many delivery or catering orders are you doing a week right now?"],
    close: `Since ${BRANCHES[branch].pain} is what you're dealing with, let's do a quick 15-minute screen share with [AE] to show you how we solve just that. Are you free [Day] at [Time] or [Alt Time]?`,
    handoff: `${setup} | Est. Volume: [ask] | Stated Pain: [their words]`,
    objection: {q: obj.q, a: obj.a.replace("[type]", type)},
    skip: has(fit.skip_reason) ? fit.skip_reason : "",
  };
}
// The call script and the "Before you dial" checklist. Pass c when the caller already has the plan.
export function callPlanHtml(d, c = callPlan(d)){
  const line = (label, text, withCopy) => `<div class="cp"><div class="eyebrow">${label}</div><p>${esc(text)}</p>${withCopy ? copyBtn(d, text) : ""}</div>`;
  const fit = d.shipday_fit || {};
  const checks = c.check;
  const done = checks.filter(x => x.ok).length;
  const angle = cleanPoint(fit.angle) && has(fit.angle) && fit.angle !== c.hypothesis ? fit.angle : "";
  const points = (Array.isArray(fit.talking_points) ? fit.talking_points : []).filter(p => has(p) && cleanPoint(p));
  const timely = (Array.isArray(d.dm_intel?.hooks) ? d.dm_intel.hooks : []).find(h => has(h) && cleanPoint(h));
  return `
    ${c.skip ? `<div class="notice">Skip for now: ${esc(c.skip)}</div>` : ""}
    ${c.flags.map(f => `<div class="notice">${esc(f)}</div>`).join("")}
    <section class="card">
      <div class="cardhead"><h3>Call script</h3><span class="pill">Branch ${esc(c.branch)} · ${esc(c.branchInfo.name)}</span></div>
      ${line("Opener", c.opener, true)}
      ${timely ? line("Timely opener (from the deeper intel)", timely, true) : ""}
      <div class="cp"><div class="eyebrow">Then ask</div><p>${esc(c.branchInfo.ask)}</p></div>
      <div class="cp"><div class="eyebrow">Hook</div><p>${esc(c.branchInfo.hook)}</p>${angle ? `<p class="evidence">For them: ${esc(angle)}</p>` : ""}</div>
      ${line("Close", c.close, true)}
      <details class="more">
        <summary>Talking points, gatekeeper, qualifying questions, objection and handoff</summary>
        ${points.length ? `<div class="cp"><div class="eyebrow">Talking points</div><p>${points.map(esc).join("<br>")}</p></div>` : ""}
        ${line(`Gatekeeper${c.dm ? ` · ask for ${esc(c.dm.name)}` : ""}`, c.gatekeeper, true)}
        <div class="cp"><div class="eyebrow">Qualify</div><p>${c.qualify.map(esc).join("<br>")}</p><p class="evidence">50+ direct orders a month or active catering: go to the branch. Low delivery: ask about rush-hour phone orders (Branch D) before you disqualify.</p></div>
        <div class="cp"><div class="eyebrow">If they say "${esc(c.objection.q)}"</div><p>${esc(c.objection.a)}</p></div>
        <div class="cp"><div class="eyebrow">After they accept</div><p class="evidence">Send the invite live and get a live accept. Log in the invite and Salesforce: ${esc(c.handoff)}. Log every call the same day, including if they use Shipday, tried it, or decide at corporate.</p></div>
      </details>
      <p class="nosay">Never say "from Toast" or "Toast partnerships", never claim we extend their delivery radius, and never offer an unofficial discount.</p>
    </section>
    ${checks.length ? `<section class="card">
      <div class="cardhead"><h3>Before you dial</h3><span class="pill ${done === checks.length ? "yes" : ""}">${done === checks.length ? "All set" : `${checks.length - done} to check`}</span></div>
      <ul class="checklist">${checks.map(x => `<li class="${x.ok ? "ok" : ""}"><b>${esc(x.k)}</b><span>${esc(String(x.v).replace(/\.\.+$/, "."))}</span></li>`).join("")}</ul>
    </section>` : ""}`;
}
