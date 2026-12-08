// End-to-end test of a full lookup with window.claude stubbed: a fake browser serves canned pages and a fake Claude
// returns canned JSON. Covers the search form, every lookup step, the group scan, deeper DM intel and the history list.
import { chromium } from "playwright-core";
import { serve } from "../scripts/serve.mjs";
import { pages, answers } from "./fixtures.mjs";

// Runs in the page before its scripts, with pages() and answers() from fixtures.mjs defined alongside it.
function fakeClaude(){
  let current = "";
  window.__prompts = [];
  window.claude = {use: async kind => {
    if (kind === "mcp") return {callTool: async (server, tool, args) => {
      if (tool === "navigate") current = args.url;
      return {content: [{type: "text", text: pages(current, tool)}]};
    }};
    if (kind === "sample") return {json: async prompt => { window.__prompts.push(prompt); return answers(prompt); }};
    return null;
  }};
}

const server = await serve(8767);
const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || "msedge", headless: true});
const problems = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) problems.push(what); };
const idle = page => page.waitForFunction(() => document.querySelector("#go").textContent === "Look up" && !document.querySelector(".running"), null, {timeout: 60000});
try {
  const page = await browser.newPage();
  page.on("pageerror", e => problems.push(`page error: ${e.message}`));
  await page.addInitScript({content: `${pages}
${answers}
(${fakeClaude})();`});
  await page.goto("http://127.0.0.1:8767/", {waitUntil: "networkidle"});

  await page.fill("#name", "testa piza");
  await page.fill("#city", "Springfield, IL");
  await page.click("#go");
  await page.waitForFunction(() => document.querySelector(".who h2")?.textContent === "Testa Pizza" && document.querySelector("#tab-group"), null, {timeout: 60000});
  await idle(page);

  const text = async sel => (await page.locator(sel).first().textContent()) || "";
  check((await text("#status")).includes("Done"), "progress line finishes");
  check((await text(".summary .pills")).includes("DoorDash"), "DoorDash from Google's Order online button is added to the dossier");
  check((await text(".summary .facts")).includes("Ana Testa"), "Ask for: the owner");
  check((await text("#recent")).includes("Testa Pizza"), "lookup is saved to Recent");
  const prompt = (await page.evaluate(() => window.__prompts[0])) || "";
  check(prompt.includes("Facebook page: https://www.facebook.com/testapizza") && prompt.includes("hello@testapizza.com"), "Facebook page and its email reach the dossier prompt");
  check(prompt.includes("catering is offered via Own website"), "catering page reaches the dossier prompt");
  check(prompt.includes("Toast Online Ordering: https://order.toasttab.com/online/testa"), "own ordering page is recognised");

  await page.click("#tab-business");
  check((await text("#panel-business")).includes("Offers catering"), "Business tab: catering");
  check(await page.locator('#panel-business a[href="https://www.facebook.com/testapizza"]').count() === 1, "Business tab: Facebook link");

  await page.click("#tab-group");
  const group = await text("#panel-group");
  check((await text("#tab-group")).includes("Group · 2"), "Group tab counts 2 locations");
  check(group.includes("Testa Tacos") && await page.locator("#panel-group [data-dive]").count() === 1, "Group tab lists the other concept with a Deep dive button");
  check(group.includes("Franchisee, name not found"), "a franchised store never shows the group as its owner");

  await page.click("#csv");
  check((await text("#actmsg")).includes("Download isn't available here"), "CSV button responds (delegated click)");

  await page.click(".summary [data-intel]");
  await idle(page);
  check((await text("#panel-people")).includes("Testa Pizza North"), "deeper DM intel shows new locations");
  check(await page.isVisible("#panel-people"), "deeper DM intel opens the People tab");
  check((await text("#panel-pitch")).includes("Congrats on the new location."), "intel hook becomes the timely opener");
} finally {
  await browser.close();
  server.close();
}
if (problems.length) { console.error("\n" + problems.join("\n")); process.exit(1); }
console.log("\nLookup test passed");
