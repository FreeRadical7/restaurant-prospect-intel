// Lookup step: catering. The website's own catering page, a catering link on Google's Order online page, and ezCater.
import { step, addStep } from "../status.js";
import { browse, webSearch } from "../browser.js";
import { appResult } from "../scrape/delivery.js";

const cateringHref = t => (String(t || "").match(/href="(https:\/\/[^"]*(?:cater|ezcater)[^"]*)"/i) || [])[1] || "";

// Returns {page, ezcater, channels}. orderLinks are Google's Order online links; siteLinks the website's links.
export async function checkCatering(ctx, orderLinks, siteLinks){
  const catering = {page: "", ezcater: "", channels: []};
  const k = addStep("Checking for catering");
  catering.page = (orderLinks.find(l => /cater/i.test(`${l.name} ${l.url}`)) || {}).url || cateringHref(siteLinks);
  if (catering.page && /ezcater\.com/i.test(catering.page)) { catering.ezcater = catering.page; catering.page = ""; }
  if (catering.page) {
    try { ctx.found.push({label: `Catering page (${catering.page}): menu, minimums, lead time, delivery or pickup, catering contact`, text: await browse(catering.page.replace(/&amp;/g, "&"), "text", 6000)}); catering.channels.push("Own website"); } catch {}
  }
  const g = await webSearch(`"${ctx.brandName}"${ctx.where} catering`, 5000);
  if (g) {
    ctx.found.push({label: "Google search for catering (ezCater, catering menus, catering reviews)", text: g});
    if (!catering.ezcater && appResult(g, {name: "ezCater", site: "ezcater.com"}, ctx.name)) catering.ezcater = "found in search results";
  }
  if (catering.ezcater) catering.channels.push("ezCater");
  if (orderLinks.some(l => /toasttab\.com.*cater/i.test(l.url))) catering.channels.push("Toast catering ordering");
  let summary = "No catering page or ezCater listing found";
  if (catering.channels.length) summary = `Catering: yes, via ${catering.channels.join(" and ")}`;
  else if (catering.page) summary = "Catering page found";
  step(k, "done", summary);
  return catering;
}
