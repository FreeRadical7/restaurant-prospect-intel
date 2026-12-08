// Google Maps (and Google results) parsing: finding the right restaurant, typo- and location-tolerant.
export function mapsBody(text){ const i = text.indexOf("\n---\n"); return i > -1 ? text.slice(i + 5) : text; }
export const PHONE_RE = /(?:\+1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/;
// Every entry in a Google Maps results list: name, rating, review count, street address and phone.
export function parseMapsList(text){
  const lines = mapsBody(text).split("\n").map(s => s.trim()).filter(Boolean);
  const c = [];
  for (let i = 0; i < lines.length - 2; i++) {
    const m = lines[i + 2].match(/^(\d(?:\.\d)?)\s*\(([\d,]+)\)$/);
    if (lines[i] !== lines[i + 1] || !(m || lines[i + 2] === "No reviews")) continue;
    const parts = (lines[i + 3] || "").split("·").map(s => s.trim()).filter(Boolean);
    let phone = "";
    for (let j = i + 4; j < Math.min(lines.length, i + 8); j++) {
      if (lines[j] === lines[j + 1] && j > i + 4) break;   // next listing starts
      const p = lines[j].match(PHONE_RE); if (p) { phone = p[0]; break; }
    }
    c.push({name: lines[i], rating: m ? m[1] : "", count: m ? m[2] : "", type: parts[0] || "", address: parts.length > 1 ? parts[parts.length - 1] : "", phone});
    i += 2;
  }
  return c;
}
// Phone, rating, review count, website and address from a single Google Maps place page.
export function mapsFacts(text){
  const body = mapsBody(text).split(/\nReview summary|\nReviews\n\nSort/)[0];
  const p = parseMaps(text);
  return {
    name: p.name || "", address: p.address || "",
    phone: (body.match(PHONE_RE) || [""])[0],
    rating: (body.match(/^\s*(\d\.\d)\s*$/m) || [])[1] || "",
    count: ((body.match(/^\s*\(([\d,]+)\)\s*$/m) || [])[1] || "").replace(/,/g, ""),
    website: siteFromMaps(body),
  };
}
export function parseMaps(text){
  const body = mapsBody(text);
  const lines = body.split("\n").map(s => s.trim()).filter(Boolean);
  const corrected = (body.match(/Showing results for (.+?)\. Search instead/) || [])[1] || "";
  if (lines[0] === "Results" || /^Results$/m.test(body)) {
    return {kind: "list", candidates: parseMapsList(text).slice(0, 8), corrected};
  }
  const title = (text.match(/Title:\s*(.+?) - Google Maps/) || [])[1] || "";
  if (title && /\bDirections\b/.test(body)) {
    const address = lines.find(l => /\d.*,\s*[A-Z]{2}\s+\d{5}/.test(l)) || "";
    return {kind: "place", name: title, address, corrected};
  }
  return {kind: "none", corrected};
}

// The restaurant's own website from the Google Maps listing (a bare domain on its own line), skipping booking and delivery sites.
const NOT_OWN_SITE = /(google|fooddiscoveryapp|opentable|resy|yelp|tripadvisor|doordash|ubereats|grubhub|seamless|postmates|toasttab|square\.site|clover|chownow|menufy|slicelife|beyondmenu|order\.online|facebook|instagram|tock|sevenrooms|ezcater)\./i;
export function siteFromMaps(text){
  for (const m of String(text || "").matchAll(/^\s*(?:https?:\/\/)?((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,12})\/?\s*$/gim))
    if (!NOT_OWN_SITE.test(m[1] + ".")) return m[1];
  return "";
}
// Fallback: the first result address in Google's results that isn't a directory or delivery site.
export function siteFromGoogle(text){
  for (const m of String(text || "").matchAll(/^\s*https?:\/\/((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,12})(?:\s|$|\/| ›)/gim))
    if (!NOT_OWN_SITE.test(m[1] + ".") && !/(wikipedia|reddit|youtube|tiktok|linkedin|nytimes|eater|timeout|infatuation|seamless|allmenus|menupages|zmenu|restaurantji|mapquest|apple)\./i.test(m[1] + ".")) return m[1];
  return "";
}
