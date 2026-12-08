// Smoke test: load the page in headless Edge, check the example dossier renders, click through the tabs and buttons,
// and fail on any script error or failed request. Live lookups aren't covered: they need the Claude desktop app.
import { chromium } from "playwright-core";
import { serve } from "../scripts/serve.mjs";

const server = await serve(8766);
const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || "msedge", headless: true});
const problems = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) problems.push(what); };
try {
  const page = await browser.newPage();
  page.on("pageerror", e => problems.push(`page error: ${e.message}`));
  // Failed requests show up as console errors too; the response check below reports them with their URL.
  page.on("console", m => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) problems.push(`console error: ${m.text()}`); });
  // js/host.js asks for /api/status to detect the local app; the plain static server answers 404, as expected.
  page.on("response", r => { if (r.status() >= 400 && !/\/(favicon\.ico|api\/status)$/.test(r.url())) problems.push(`HTTP ${r.status()}: ${r.url()}`); });
  await page.goto("http://127.0.0.1:8766/", {waitUntil: "networkidle"});

  const html = await page.content();
  for (const text of ["Bella Forno Pizzeria", "Fit 5/5", "Mixed · 2 group-owned", "Call script", "Before you dial"])
    check(html.includes(text), `example shows "${text}"`);
  check(await page.isHidden("#recent"), "recent searches hidden when there's no history");
  check(await page.isHidden("#status"), "status hidden before a lookup");

  const counts = {people: ["#panel-people .dm", 6], group: ["#panel-group .loctable tbody tr", 4], business: ["#panel-business .card", 6]};
  for (const [tab, [selector, n]] of Object.entries(counts)) {
    await page.click(`#tab-${tab}`);
    check(await page.isVisible(`#panel-${tab}`) && await page.isHidden("#panel-pitch"), `${tab} tab opens`);
    check(await page.locator(selector).count() === n, `${tab} tab has ${n} ${selector.split(" ").pop()}`);
  }
  check(await page.getAttribute("#tab-business", "aria-selected") === "true" && await page.getAttribute("#tab-pitch", "aria-selected") === "false", "selected tab is marked");
} finally {
  await browser.close();
  server.close();
}
if (problems.length) { console.error("\n" + problems.join("\n")); process.exit(1); }
console.log("\nSmoke test passed");
