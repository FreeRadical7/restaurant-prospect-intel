// Chrome for the local app: one window with the app in the first tab, and a research tab the lookup reads pages in.
// browserTool() answers the same three calls the Claude desktop app's browser does (navigate, get_page_text, read_page),
// in the same text shapes, so js/browser.js and the parsers in js/scrape/ work unchanged.
import path from "node:path";
import { chromium } from "playwright-core";
import { dataDir } from "./paths.mjs";

let context = null, appPage = null, researchPage = null;

// Chrome on macOS and Windows; Edge if Chrome isn't installed (every Windows PC has Edge).
const CHANNELS = ["chrome", "msedge"];

export async function openChrome(url, onClose){
  let lastErr = null;
  for (const channel of CHANNELS) {
    try {
      context = await chromium.launchPersistentContext(path.join(dataDir(), "browser-profile"), {
        channel,
        headless: false,
        viewport: null,
        // Look like a normal browser to Google: no "controlled by automated software" flag.
        ignoreDefaultArgs: ["--enable-automation"],
        args: ["--disable-blink-features=AutomationControlled", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"],
      });
      break;
    } catch (err) { lastErr = err; }
  }
  if (!context) throw new Error(`Couldn't start Google Chrome. Install it from https://www.google.com/chrome/ and try again. (${String(lastErr?.message || lastErr).split("\n")[0]})`);
  context.on("close", onClose);
  appPage = context.pages()[0] || await context.newPage();
  await appPage.goto(url);
}

export async function focusApp(){
  await appPage?.bringToFront();
}

// The research tab, opened next to the app on first use (and again if it was closed). The app tab stays in front.
async function tab(){
  if (researchPage && !researchPage.isClosed()) return researchPage;
  researchPage = await context.newPage();
  await appPage.bringToFront();
  return researchPage;
}

const quote = s => String(s || "").replace(/\s+/g, " ").replace(/"/g, "'").trim().slice(0, 120);
const tabContext = page => `\nTab Context:\n- Research tab ("${page.url()}")`;

// Every link on the page as `link "label" href="url"`, each followed by an indented text line,
// the shape the Claude browser's read_page returns (orderLinks() reads a link's label from the next line).
async function links(page){
  const list = await page.evaluate(() => [...document.querySelectorAll("a[href]")]
    .filter(a => /^https?:/i.test(a.href))
    .map(a => ({href: a.href, label: a.getAttribute("aria-label") || "", text: a.innerText || a.textContent || ""})));
  return list.map(l => ` link "${quote(l.label || l.text)}" href="${l.href.replace(/"/g, "%22")}"\n  text "${quote(l.text || l.label)}"`).join("\n");
}

async function pageText(page, max){
  const [title, text] = await Promise.all([page.title(), page.evaluate(() => document.body?.innerText || "")]);
  return `Title: ${title}\nURL: ${page.url()}\n---\n${text}`.slice(0, max);
}

const tools = {
  async navigate({url}){
    const page = await tab();
    await page.goto(url, {waitUntil: "load", timeout: 25000});
    // Pages like Google Maps keep filling in after load.
    await page.waitForLoadState("networkidle", {timeout: 5000}).catch(() => {});
    return `Navigated to ${page.url()}\n${await links(page)}`;
  },
  async get_page_text({max_chars = 20000}){
    const page = await tab();
    return await pageText(page, max_chars) + tabContext(page);
  },
  async read_page({max_chars = 100000}){
    const page = await tab();
    return (await links(page)).slice(0, max_chars) + tabContext(page);
  },
};

// One tab, so calls run one at a time.
let queue = Promise.resolve();

export function browserTool(name, args){
  const run = queue.then(async () => {
    if (!context) throw new Error("server_not_connected: the browser isn't open");
    if (!tools[name]) throw new Error(`Unknown browser tool ${name}`);
    return tools[name](args || {});
  });
  queue = run.catch(() => {});
  return run;
}
