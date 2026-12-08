// Finding the restaurant's Facebook page and the business email on it.
import { normName, brandMatch, emailsIn } from "../util.js";

// Facebook business pages linked in search results (DuckDuckGo shows the real address), with their titles.
const FB_SKIP = /^(login|sharer|sharer\.php|dialog|help|policies|privacy|groups|events|watch|marketplace|plugins|tr|l\.php|people|hashtag|photo|photos|story\.php|permalink\.php|reel|reels|search|pages|business|ads|legal|terms|about|home\.php|recover|r\.php)$/i;
export function fbNormalize(raw){
  let u = raw; try { u = decodeURIComponent(raw); } catch {}
  const m = /^(?:https?:)?\/\/(?:www\.|m\.|web\.|business\.)?facebook\.com\/(.+)$/i.exec(u.trim()); if (!m) return "";
  const path = m[1];
  const sh = /^share\/(?:[a-z]\/)?([A-Za-z0-9_-]{5,})/.exec(path); if (sh) return "https://www.facebook.com/share/" + sh[1] + "/";
  let id = /^profile\.php\/?\?id=(\d+)/i.exec(path); if (id) return "https://www.facebook.com/profile.php?id=" + id[1];
  id = /^p\/[^/?]*?-(\d{6,})\/?/i.exec(path) || /^people\/[^/?]+\/(\d{6,})/i.exec(path); if (id) return "https://www.facebook.com/profile.php?id=" + id[1];
  const slug = path.split(/[/?#&]/)[0];
  return slug && !FB_SKIP.test(slug) && /^[A-Za-z0-9.\-]{2,}$/.test(slug) ? "https://www.facebook.com/" + slug : "";
}
export function facebookCandidates(text){
  const out = new Map();
  for (const line of String(text || "").split("\n")) {
    const h = /href="([^"]+)"/.exec(line); if (!h) continue;
    let target = h[1]; const ud = /[?&]uddg=([^&]+)/.exec(target); if (ud) target = ud[1];
    const url = fbNormalize(target); if (!url) continue;
    const title = (/^\s*(?:link|heading)\s+"([^"]*)"/.exec(line) || [])[1] || "";
    const prev = out.get(url); if (!prev) out.set(url, {url, title: title}); else if (title && !/facebook\.com/i.test(title)) prev.title += " " + title;
  }
  return [...out.values()];
}
// Best match: title names the city (and the restaurant). Returns "" if nothing fits.
export function pickFacebook(cands, name, city){
  const norm = s => String(s || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const town = norm(String(city || "").split(",")[0]);
  const words = norm(name).split(" ").filter(w => w.length > 2 && !["the", "and", "restaurant", "pizza", "grill", "cafe", "kitchen", "bar"].includes(w));
  let best = null, bestScore = 0;
  for (const c of cands) {
    const t = norm(c.title);
    let s = 0;
    if (town && t.includes(town)) s += 3;
    const hits = words.filter(w => t.includes(w)).length;
    if (t.includes(norm(name)) || (words.length && hits === words.length)) s += 2; else if (hits) s += 1;
    if (!town && s) s += 1;
    if (s > bestScore) { best = c; bestScore = s; }
  }
  return best && (bestScore >= 4 || (!town && bestScore >= 2)) ? best.url : "";
}
// Just the page's own Intro / Contact info block: it ends where Photos, Reels, Privacy or the post feed begin.
export function fbBusinessDetails(t){
  t = String(t || "");
  // "Contact info" is the About page's real section; "Contact and basic info" there is only a tab label.
  let s = t.search(/\nContact info\n/);
  if (s < 0) s = t.search(/\nIntro\n/);
  if (s < 0) return "";
  const rest = t.slice(s + 1);
  const e = rest.slice(5).search(/\n(Photos|See all photos|Reels|Privacy|Featured|Posts|Page transparency|.+ created an event\.|.+ updated (their|its) .+)\n/);
  return (e > -1 ? rest.slice(0, e + 5) : rest).slice(0, 2500);
}
// Google's results name the Facebook page as "Name (@handle)" just above a "Facebook" source line.
export function facebookFromGoogle(t, name){
  const lines = String(t || "").split("\n").map(s => s.trim());
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/\(@([A-Za-z0-9.]{3,})\)/);
    if (m && brandMatch(lines[i], name) && lines.slice(i + 1, i + 5).some(l => /^Facebook\b/.test(l))) return "https://www.facebook.com/" + m[1];
    const crumb = lines[i].match(/facebook\.com › ([A-Za-z0-9.]{3,})$/);
    if (crumb && !FB_SKIP.test(crumb[1]) && brandMatch(lines[i - 2] || "", name)) return "https://www.facebook.com/" + crumb[1];
  }
  return "";
}
// Emails Google shows in its preview of the restaurant's own Facebook page ("Facebook · Spiller Park Coffee").
export function facebookSnippetEmails(t, name){
  const lines = String(t || "").split("\n").map(s => s.trim()), out = [];
  lines.forEach((l, i) => {
    const owner = (l.match(/^Facebook\s*·\s*(.+)$/) || [])[1];
    const isBrand = owner ? brandMatch(owner, name) : (/^Facebook$/.test(l) && brandMatch(lines[i - 2] || "", name));
    if (isBrand) out.push(...emailsIn(lines.slice(i, i + 4).join("\n")));
  });
  return [...new Set(out)].slice(0, 3);
}
// The About page, then its Contact info section (where Facebook lists the business email).
export const fbAboutPages = u => u.includes("profile.php")
  ? [u + "&sk=about", u + "&sk=about_contact_and_basic_info"]
  : [u + "/about", u + "/about_contact_and_basic_info"];
// A website that links several Facebook pages (one per city): take the one for this city.
export function pickSiteFacebook(cands, city){
  if (cands.length < 2) return cands[0]?.url || "";
  const town = normName(String(city || "").split(",")[0]).replace(/ /g, "");
  if (!town) return cands[0].url;
  const score = c => { const s = normName(c.url + " " + c.title).replace(/ /g, ""); return s.includes(town) ? 2 : s.includes(town.slice(0, 3)) ? 1 : 0; };
  return [...cands].sort((a, b) => score(b) - score(a))[0].url;
}
export const fbWall = t => /content isn.t available right now|log in to continue|you must log in/i.test(t) || (/Email or phone/.test(t) && /Forgot (Account|password)/i.test(t) && t.length < 2500);
