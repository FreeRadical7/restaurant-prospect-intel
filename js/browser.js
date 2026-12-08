// The Claude desktop app's browser: opening pages, reading them, searching, and explaining failures.
import { fail } from "./util.js";
import { state, loadFailures } from "./state.js";
import { addStep, step } from "./status.js";
import { mapsBody } from "./scrape/maps.js";

const BROWSER = "host:claude_browser";
let mcpP = null;
const getMcp = () => (mcpP ||= (window.claude?.use?.("mcp") ?? Promise.resolve(null)).catch(()=>null));
// One browser tab, so page loads run one at a time.
let queue = Promise.resolve();
const serial = fn => { const run = queue.then(fn, fn); queue = run.catch(()=>{}); return run; };
const textOf = r => {
  if (!r) return "";
  const t = (r.content||[]).filter(b=>b.type==="text").map(b=>b.text).join("\n");
  return t || (typeof r.payload==="string" ? r.payload : JSON.stringify(r.payload ?? ""));
};
const stripTabCtx = t => t.split(/\n\s*Tab Context:/)[0];
// Keep only lines with a link target, plus the label line right under each one.
function linkLines(t){
  const out = []; let depth = -1;
  for (const line of t.split("\n")) {
    const d = line.search(/\S/);
    if (/href="/.test(line)) { out.push(line); depth = d; }
    else if (depth > -1 && d > depth && /^\s*(generic|img|image|text|StaticText) /.test(line)) { out.push(line); depth = -1; }
    else depth = -1;
  }
  return out.join("\n");
}
// Read the page that is already open again, without reloading it (for pages that fill in slowly).
export function readAgain(max){
  return serial(async () => {
    const mcp = await getMcp(); if (!mcp) throw fail("no_browser");
    return stripTabCtx(textOf(await mcp.callTool(BROWSER, "get_page_text", {max_chars:max}))).slice(0, max);
  });
}
// ---------- page-load failures: why, and a log the rep can see ----------
const hostOf = u => String(u || "").replace(/^https?:\/\//, "").split(/[/?#]/)[0].replace(/^www\./, "");
function whyFailed(err){
  const m = `${err?.code || ""} ${err?.message || ""} ${typeof err === "string" ? err : ""}`.toLowerCase();
  if (/permission|permitted|not allowed|not_granted|unauthori[sz]ed|not authori[sz]ed|approv|denied|declined|refused|policy|blocked by/.test(m)) return {kind: "permission", text: "the Claude browser wasn't allowed to open this site"};
  if (/timeout|timed out|took too long/.test(m)) return {kind: "timeout", text: "it took too long to load"};
  if (/name_not_resolved|dns|enotfound|could not resolve|err_name/.test(m)) return {kind: "missing", text: "that web address doesn't exist"};
  if (/download|pdf|application\//.test(m)) return {kind: "file", text: "it's a file download, not a web page"};
  if (/no_browser|server_not_connected|unavailable/.test(m)) return {kind: "browser", text: "the Claude browser isn't connected"};
  return {kind: "other", text: (String(err?.message || err?.code || "unknown error").replace(/\s+/g, " ").slice(0, 90))};
}
// Sites that block automated browsers or need a login, and files the browser downloads instead of showing.
const NO_BOT_SITES = /(^|\.)(linkedin\.com|yelp\.com|tripadvisor\.com|zoominfo\.com|rocketreach\.co|leadiq\.com|apollo\.io|glassdoor\.com|indeed\.com|ziprecruiter\.com|opentable\.com|resy\.com|facebook\.com|x\.com|twitter\.com|tiktok\.com|nextdoor\.com|bizjournals\.com)$/i;
function skipReason(url){
  const h = hostOf(url);
  if (NO_BOT_SITES.test(h)) return `Not opened: ${h} blocks automated browsers or needs a login. Use what the search results already show about it.`;
  if (/\.pdf(\?|#|$)/i.test(String(url))) return "Not opened: that's a PDF file, which the browser downloads instead of showing. Use the restaurant's web pages instead.";
  return "";
}
// A page read that Claude asks for. A failed page comes back as a plain message, so Claude moves on instead of retrying it.
export async function toolRead(rawUrl, kind, max, guard){
  const skip = skipReason(rawUrl);
  if (skip) return skip;
  const url = guard(rawUrl);
  const short = url.replace(/^https:\/\//, "").slice(0, 64);
  const k = addStep(kind === "links" ? `Checking links on ${short}` : `Reading ${short}`);
  try { const t = await browse(url, kind, max); step(k, "done"); return t || (kind === "links" ? "(no links)" : "(no readable text)"); }
  catch (err) {
    step(k, "done", `Couldn't open ${short}: ${err?.message || "unknown reason"}`);
    return `Could not load this page (${err?.message || "unknown reason"}). Don't try it again; use other sources.`;
  }
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(fail("timeout", "timed out")), ms))]);
// Load a page, trying a second time if the first attempt fails (except when the browser refused the site).
export function browse(url, kind, max){
  return serial(async () => {
    const mcp = await getMcp(); if (!mcp) throw fail("no_browser");
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try { state.lastNav = textOf(await withTimeout(mcp.callTool(BROWSER, "navigate", {url}), 30000)); lastErr = null; break; }
      catch (err) {
        lastErr = err;
        if (["permission", "browser", "missing", "file"].includes(whyFailed(err).kind)) break;
        await new Promise(res => setTimeout(res, 1500));
      }
    }
    if (lastErr) {
      const why = whyFailed(lastErr);
      loadFailures.push({host: hostOf(url), url, ...why});
      throw fail(lastErr?.code || "load_failed", why.text, {kind: why.kind});
    }
    // "all" lists every link on the page, footer included; "interactive" only lists what is on screen.
    const read = () => withTimeout(kind === "links"
      ? mcp.callTool(BROWSER, "read_page", {filter:"all", max_chars:100000})
      : mcp.callTool(BROWSER, "get_page_text", {max_chars:max}), 30000);
    let raw = "";
    try { raw = textOf(await read()); }
    catch (err) {
      await new Promise(res => setTimeout(res, 1500));
      try { raw = textOf(await read()); }
      catch (err2) { const why = whyFailed(err2); loadFailures.push({host: hostOf(url), url, ...why}); throw fail(err2?.code || "read_failed", why.text, {kind: why.kind}); }
    }
    // Pages like Google Maps can still be blank right after loading: wait and read again.
    for (let tries = 0; tries < 3 && stripTabCtx(mapsBody(raw)).trim().length < 60; tries++) {
      await new Promise(res => setTimeout(res, 1500));
      try { raw = textOf(await read()); } catch {}
    }
    state.lastUrl = ((/\("(https?:\/\/[^"]+)"\)\s*$/m.exec(raw.split(/\n\s*Tab Context:/)[1] || "")) || [])[1] || url;
    let t = stripTabCtx(raw);
    if (kind === "links") t = linkLines(t);
    if (/duckduckgo\.com/.test(url)) { const i = t.indexOf("Past Year"); if (i > -1) t = t.slice(i + 9); }
    return t.slice(0, max);
  });
}
// Why the browser could not be used, in plain words.
export function browserHelp(err){
  const code = String(err?.code || "");
  if (code === "no_browser" || code === "server_not_connected" || code === "unavailable")
    return window.claude?.local ? "The local app isn't running, so nothing could be looked up. Start it again from its launcher." : "Live search needs the Claude desktop app. This page can't reach the app's browser from here (it doesn't work on claude.ai in Chrome or Safari). Open this page in the Claude desktop app and search again.";
  if (/not_granted|denied|declined|consent/.test(code))
    return "Browser access was declined for this page, so nothing could be looked up. Open the page's Permissions menu, allow the Claude browser, then search again.";
  if (window.claude?.local) return "Chrome couldn't open Google Maps" + (err?.message ? " (" + String(err.message).slice(0, 120) + ")" : "") + ". If Google shows a robot check in the research tab, complete it, then search again.";
  return "The Claude app's browser couldn't open Google Maps" + (code ? " (" + code + (err?.message ? ": " + String(err.message).slice(0, 120) : "") + ")" : "") + ". Make sure the desktop app's browser is working, then search again.";
}
const gsearch = q => "https://www.google.com/search?hl=en&q=" + encodeURIComponent(q);
const googleBlocked = t => /unusual traffic|not a robot|google\.com\/sorry|captcha/i.test(t) || t.trim().length < 200;
export const ddg = q => "https://html.duckduckgo.com/html/?q=" + encodeURIComponent(q);
export const gmaps = q => "https://www.google.com/maps/search/" + encodeURIComponent(q);

// Google first (best for LinkedIn and news snippets); DuckDuckGo if Google asks for a robot check.
export async function webSearch(q, max){
  try { const t = await browse(gsearch(q), "text", max); if (!googleBlocked(t)) return t; } catch {}
  try { return await browse(ddg(q), "text", max); } catch { return ""; }
}
// read_page / page_links tools for a Claude step, with their own page budget. Every page opened is pushed onto reads.
// opts is one of PAGE_TOOLS in prompts.js: the budget, and readHint / linksHint saying what each tool is for in that step.
export function pageTools(reads, {budget, readHint = "", linksHint = "", linksMax = 8000}){
  const guard = u => {
    const url = String(u || "");
    if (!/^https:\/\//i.test(url)) throw new Error("Only https URLs are allowed");
    if (reads.length >= budget) throw new Error("Page budget used up. Answer with what you have.");
    reads.push(url); return url;
  };
  const urlInput = {type: "object", properties: {url: {type: "string"}}, required: ["url"]};
  return [
    {name: "read_page", description: `Open an https URL in the browser and return its visible text (up to 7,000 chars).${readHint ? " " + readHint : ""}`,
      inputSchema: urlInput, execute: i => toolRead(i?.url, "text", 7000, guard)},
    {name: "page_links", description: `Open an https URL and list every link on it with its target (up to ${linksMax.toLocaleString("en-US")} chars).${linksHint ? " " + linksHint : ""}`,
      inputSchema: urlInput, execute: i => toolRead(i?.url, "links", linksMax, guard)},
  ];
}
