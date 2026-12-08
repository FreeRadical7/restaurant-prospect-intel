// Delivery apps and Google's "Order online" button.
import { brandMatch } from "../util.js";

export const DELIVERY_APPS = [
  {name: "DoorDash", site: "doordash.com", search: q => `https://www.doordash.com/search/store/${encodeURIComponent(q)}/`},
  {name: "Uber Eats", site: "ubereats.com"},
  {name: "Grubhub", site: "grubhub.com"},
];
// The "Order online" link on a Google Maps listing (Google's provider page for this exact location).
export const viewerLink = t => ((String(t || "").match(/href="(https:\/\/www\.google\.com\/searchviewer\/[^"]+)"/) || [])[1] || "").replace(/&amp;/g, "&");
// Provider name from a store link, for links that come without a label.
const PROVIDER_HOSTS = [[/doordash\.com/, "DoorDash"], [/ubereats\.com/, "Uber Eats"], [/grubhub\.com/, "Grubhub"], [/order\.toasttab\.com|toasttab\.com\/online/, "Toast Online Ordering"], [/toasttab\.com\/local/, "Toast Local"],
  [/square\.site|squareup\.com/, "Square Online"], [/clover\.com/, "Clover"], [/chownow\.com/, "ChowNow"], [/slicelife\.com/, "Slice"], [/postmates\.com/, "Postmates"], [/seamless\.com/, "Seamless"], [/olo\.com/, "Olo"]];
// Each provider on Google's Order online page with its link to this location's store (tracking tokens removed).
export function orderLinks(t){
  const out = [], lines = String(t || "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const url = (/href="(https:\/\/[^"]+)"/.exec(lines[i]) || [])[1];
    if (!url || /google\.com|gstatic\.com|support\.google/.test(url)) continue;
    const label = ((/"([^"]{2,40})"/.exec(lines[i + 1] || "") || [])[1] || "").trim();
    const byHost = (PROVIDER_HOSTS.find(([re]) => re.test(url)) || [])[1] || "";
    const clean = url.replace(/&amp;/g, "&").replace(/([?&])(rwg_token|utm_[a-z]+|ei|gei)=[^&]*/g, "$1").replace(/[?&]+$/, "").replace(/\?&+/, "?").replace(/&&+/g, "&");
    const name = label && !/fee|min|ready|\$/i.test(label) ? label : byHost;
    if (name && !out.some(o => o.url === clean)) out.push({name, url: clean});
  }
  return out;
}
// In one Google search across several apps' sites: is there a result from this app that names the restaurant?
export function appResult(t, app, name){
  if (/did not match any documents|no results found for/i.test(t)) return false;
  const lines = String(t || "").split("\n").map(s => s.trim());
  const host = app.site.split(".")[0];
  return lines.some((l, i) => (l.toLowerCase().includes(app.site) || l.toLowerCase() === app.name.toLowerCase() || l.toLowerCase() === host)
    && lines.slice(Math.max(0, i - 2), i + 4).some(x => x.length > 2 && x.length < 140 && !/site:/i.test(x) && brandMatch(x, name)));
}
// Google's "Order online" page: the providers listed under "Place order with:" (DoorDash, Toast Online Ordering...).
export function orderProviders(t){
  const i = String(t || "").indexOf("Place order with:"); if (i < 0) return [];
  return [...new Set(t.slice(i + 17).split("\n").map(s => s.trim())
    .filter(s => s && s.length < 40 && !/^(no fee|free|ready in|\$|min|pickup|delivery|order online|.*\bfee\b|\d+\s*(–|-)?\s*\d*\s*min)/i.test(s)))].slice(0, 10);
}
// A delivery app's own search page lists this restaurant (store-name lines, not menu items or prices).
export function appListsBrand(t, name){
  return String(t || "").split("\n").map(s => s.trim())
    .some(l => l.length > 2 && l.length < 80 && !/\$|results? for|^no results/i.test(l) && brandMatch(l, name));
}
