// Small helpers shared by every module: DOM, escaping, value checks, and name/address matching.
export const $ = s => document.querySelector(s);
export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const safeUrl = u => (typeof u === "string" && /^https:\/\/[^\s"'<>]+$/i.test(u.trim())) ? u.trim() : null;
export const has = v => v !== undefined && v !== null && String(v).trim() !== "" && !/^unknown$/i.test(String(v).trim());
export const show = v => has(v) ? esc(v) : `<span class="unk">Not found</span>`;

export const initials = n => String(n||"?").split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase();
export const stars = r => { const n = Math.round(Number(r)||0); return "★★★★★".slice(0,n) + "☆☆☆☆☆".slice(0,5-n); };
export const fitColor = s => s>=4 ? "var(--good)" : s>=3 ? "var(--mid)" : "var(--bad)";
// A copy-to-clipboard button (clicks are handled in render/summary.js). None on the fictional example.
export const copyBtn = (d, v, label = "Copy") => has(v) && !d.example ? `<button class="copy" type="button" data-copy="${esc(v)}">${esc(label)}</button>` : "";
// An Error carrying a code ("cancelled", "no_browser", "invalid_json"...) that catch blocks branch on.
export const fail = (code, message, extra) => Object.assign(new Error(message), {code}, extra);
// Errors that mean the user's Claude plan hit a limit.
export const isUsageLimit = err => /limit|quota|rate|usage|exceeded|overloaded|capacity/i.test(`${err?.code} ${err?.message}`);

// A tab's source links, folded away at the bottom.
export const srcFold = urls => { const u = (urls || []).filter(safeUrl); return u.length ? `<details class="srcfold"><summary>Sources (${u.length})</summary><ul class="sources">${u.map(s => `<li><a href="${esc(s)}" target="_blank" rel="noopener">${esc(s.replace(/^https:\/\//, "").slice(0, 90))}</a></li>`).join("")}</ul></details>` : ""; };

export const normName = s => String(s || "").toLowerCase().replace(/[’'‘`]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
// Words that describe the kind of place, not the brand: "Spiller Park Coffee" is the brand "Spiller Park".
const GENERIC = new Set(["the","and","restaurant","restaurants","pizza","pizzeria","grill","cafe","kitchen","bar","tavern","pub","eatery","bistro","co","company","of","llc","inc",
  "coffee","roasters","roastery","roasting","tea","espresso","bakery","bagels","bagel","donuts","doughnuts","tacos","taqueria","burgers","burger","bbq","barbecue","brewing","brewery",
  "taproom","cantina","deli","diner","shop","house","market","trattoria","sushi","ramen","wings","chicken","steakhouse","oyster","seafood","bar-b-q","by","at","on"]);
// The brand as a family name: drop store nicknames in quotes ("SP2"), anything in brackets, and " - Midtown" style suffixes.
export function brandCore(name){
  return String(name || "").replace(/["“”][^"“”]*["“”]/g, " ").replace(/\([^)]*\)/g, " ").split(/\s+[-–—|@]\s+|\s+at\s+/i)[0].replace(/\s+/g, " ").trim();
}
// Store names vary: "Spiller Park Coffee "SP2"", "Spiller Park Midtown" and "SP4" are all the brand "Spiller Park".
// A name matches when its first brand word is there and at least half of the brand words are,
// or when it's the brand's initials plus a store number ("SP2").
export function brandMatch(candidate, brand){
  const c = normName(candidate), b = normName(brandCore(brand) || brand);
  if (!b || !c) return false;
  if (c.includes(b)) return true;
  const words = b.split(" ").filter(w => w.length > 1 && !GENERIC.has(w));
  if (!words.length) return false;
  const cw = c.split(" ");
  const hits = words.filter(w => cw.includes(w)).length;
  if (cw.includes(words[0]) && hits >= Math.ceil(words.length / 2)) return true;
  const initials = words.map(w => w[0]).join("");
  return initials.length >= 2 && cw.some(w => new RegExp(`^${initials}\\d{0,3}$`).test(w));
}
// Shares something with the brand but isn't a clear match: worth opening to compare websites.
export function brandMaybe(candidate, brand){
  const words = normName(brandCore(brand) || brand).split(" ").filter(w => w.length > 2 && !GENERIC.has(w));
  const cw = normName(candidate).split(" ");
  return words.length > 0 && cw.includes(words[0]);
}
const DIRS = new Set(["e","w","n","s","east","west","north","south","ne","nw","se","sw"]);
// "150 East 14th Street, New York" and "150 E 14th St" both become "150 14th".
// The street can come after a building name: "Toco Hill Shopping Center, 2929 N Druid Hills Rd".
export function addrKey(a){
  for (const part of String(a || "").split(",")) {
    const w = normName(part).split(" ");
    const i = w.findIndex(x => /^\d+[a-z]?$/.test(x)); if (i < 0) continue;
    const next = w.slice(i + 1).find(x => !DIRS.has(x));
    if (next) return `${w[i]} ${next}`;
  }
  return "";
}
export const domainOf = s => String(s || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
export function cityFrom(address){
  const parts = String(address || "").split(",").map(s => s.trim()).filter(Boolean);
  if (parts.length < 3) return "";
  return parts.slice(-2).join(", ").replace(/\s+\d{5}(-\d{4})?$/, "").replace(/,\s*USA$/i, "");
}
export const emailsIn = t => [...new Set((String(t).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []).map(e => e.toLowerCase()).filter(e => !/(facebook|fb|fbcdn|meta)\.com$/.test(e)))].slice(0, 3);
