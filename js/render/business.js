// Tab: Business (contacts, POS, delivery, ownership, reviews, hours).
import { esc, has, show, safeUrl, stars, srcFold, domainOf, copyBtn } from "../util.js";
import { contactLists } from "../model.js";

export function businessPanel(d){
  const r = d.restaurant||{}, rv = d.reviews||{}, pos = d.pos||{}, oo = d.online_ordering||{}, dl = d.delivery||{}, own = d.ownership||{}, fit = d.shipday_fit||{};
  const hours = Array.isArray(r.hours) ? r.hours : (has(r.hours) ? [r.hours] : []);
  const site = safeUrl(r.website), ooUrl = safeUrl(oo.url);
  const {phones, emails} = contactLists(d);
  const isGroup = !!(d.group_scan || d.group_pending);

  const fb = safeUrl(r.facebook), ig = safeUrl(r.instagram);
  // The summary already shows the first phone and email; this card lists the rest.
  const morePhones = phones.slice(1), moreEmails = emails.slice(1);
  const fbProblem = has(d.facebook_check) && !emails.length && /log in|wouldn't load|couldn't|no email|not found|no facebook/i.test(d.facebook_check);
  const goo = Array.isArray(dl.google_order_online) && dl.google_order_online.length ? dl.google_order_online : [];
  const dlWhy = String(dl.evidence || "").split(/(?<=\.)\s+/).filter(s => !(goo.length && /listed on Google's Order online button/i.test(s))).join(" ");
  return `
    <div class="grid2">
      <section class="card">
        <h3>More contacts</h3>
        ${morePhones.length + moreEmails.length ? `<ul class="kv">
          ${morePhones.map(p => `<li><span class="num">${esc(p.number)}</span>${has(p.label) ? `<span class="s">${esc(p.label)}</span>` : ""}</li>`).join("")}
          ${moreEmails.map(e => `<li><span>${esc(e.email)}</span>${has(e.source) || has(e.label) ? `<span class="s">${esc([e.label, e.source].filter(has).join(" · "))}</span>` : ""}</li>`).join("")}
        </ul>
        <div>${copyBtn(d, [...phones.map(p => p.number), ...emails.map(e => e.email)].join("\n"), "Copy all")}</div>` : `<p class="evidence">No other numbers or emails beyond the ones above.</p>`}
        ${emails[0] && has(emails[0].source) ? `<p class="evidence">Main email from: ${esc(emails[0].source)}</p>` : ""}
        <div class="links">${[site ? `<a href="${esc(site)}" target="_blank" rel="noopener">${esc(domainOf(site))}</a>` : "", fb ? `<a href="${esc(fb)}" target="_blank" rel="noopener">Facebook</a>` : "", ig ? `<a href="${esc(ig)}" target="_blank" rel="noopener">Instagram</a>` : ""].filter(Boolean).join(" · ")}</div>
        ${fbProblem ? `<p class="evidence">${esc(d.facebook_check)}</p>` : ""}
      </section>
      <section class="card">
        <h3>Delivery</h3>
        <div class="pills"><span class="pill ${/^yes/i.test(dl.in_house) ? "yes" : /^likely/i.test(dl.in_house) ? "maybe" : ""}">Own drivers: ${esc(dl.in_house || "Unknown")}</span></div>
        ${goo.length ? `<p class="evidence">Google's Order online button: ${esc(goo.join(" · "))}</p>` : ""}
        ${has(dlWhy) ? `<p class="evidence">${esc(dlWhy)}</p>` : ""}
      </section>
      <section class="card">
        <h3>Catering</h3>
        <div class="pills"><span class="pill ${fit.catering === "Yes" ? "yes" : fit.catering === "No" ? "no" : ""}">${fit.catering === "Yes" ? "Offers catering" : fit.catering === "No" ? "No catering found" : "Not confirmed"}</span>${fit.catering === "Yes" && /^(yes|no)$/i.test(fit.catering_delivered || "") ? `<span class="pill ${/^yes/i.test(fit.catering_delivered) ? "yes" : ""}">${/^yes/i.test(fit.catering_delivered) ? "Delivers it" : "Pickup only"}</span>` : ""}${(Array.isArray(fit.catering_channels) ? fit.catering_channels : []).filter(has).map(c => `<span class="pill">${esc(c)}</span>`).join("")}</div>
        ${has(fit.catering_details) ? `<p class="evidence">${esc(fit.catering_details)}</p>` : ""}
        ${has(fit.catering_contact) ? `<p class="evidence">Catering contact: ${esc(fit.catering_contact)}</p>` : ""}
        ${fit.catering !== "Yes" && fit.catering !== "No" ? `<p class="evidence">Ask on the call: "Do you do catering or large party orders?" Catering drop-offs are Branch C.</p>` : ""}
      </section>
      <section class="card">
        <h3>POS and online ordering</h3>
        <div class="big">${show(pos.system)} <span class="conf">${esc(pos.confidence || "low")} confidence</span></div>
        ${has(oo.platform) ? `<p class="evidence">Ordering: ${ooUrl ? `<a href="${esc(ooUrl)}" target="_blank" rel="noopener">${esc(oo.platform)}</a>` : esc(oo.platform)}</p>` : ""}
        ${has(pos.evidence) ? `<p class="evidence">${esc(pos.evidence)}</p>` : ""}
      </section>
      ${!isGroup && has(own.notes) ? `<section class="card"><h3>Ownership</h3><p class="evidence">${esc(own.notes)}</p></section>` : ""}
      <section class="card">
        <h3>Google reviews</h3>
        ${has(rv.rating) ? `<div class="rating"><b>${esc(rv.rating)}</b><span class="stars" aria-hidden="true">${stars(rv.rating)}</span><span class="evidence">${has(rv.count) ? esc(Number(rv.count).toLocaleString()) + " reviews" : ""}</span></div>` : show("")}
        ${has(rv.summary) ? `<p class="evidence">${esc(rv.summary)}</p>` : ""}
        ${has(rv.delivery_mentions) ? `<p class="evidence"><b>Delivery:</b> ${esc(rv.delivery_mentions)}</p>` : ""}
      </section>
      <section class="card">
        <h3>Hours</h3>
        ${hours.length ? `<ul class="hours">${hours.map(h => `<li>${esc(h)}</li>`).join("")}</ul>` : show("")}
      </section>
    </div>
    ${srcFold(Array.isArray(d.sources) ? d.sources : [])}`;
}
