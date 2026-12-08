// Test of the local app (app/server.mjs + js/host.js) with Anthropic and Chrome faked on the server side:
// the API key prompt, a full lookup through the page's tool loop, CSV download, an expired key, and the server's request guards.
import http from "node:http";
import { chromium } from "playwright-core";
import { createServer, listen } from "../app/server.mjs";
import { pages, answers } from "./fixtures.mjs";

const PORT = 8768;
const calls = [];
let ready = false, keyWorks = true, current = "";

const firstPrompt = messages => String(messages[0]?.content || "");
const text = obj => [{type: "text", text: JSON.stringify(obj)}];
const claude = {
  status: async () => ({ready}),
  saveKey: async apiKey => apiKey === "sk-ant-good" ? (ready = true, {ok: true}) : {ok: false, message: "Anthropic didn't accept that key."},
  async call({messages, tools}){
    calls.push({messages, tools});
    if (!keyWorks) return {error: {code: "auth", message: "invalid x-api-key"}};
    const prompt = firstPrompt(messages);
    // The dossier opens one page through its read_page tool before answering, to exercise the tool loop.
    if (prompt.startsWith("You research restaurants") && messages.length === 1)
      return {content: [{type: "thinking", thinking: "", signature: "sig"}, {type: "tool_use", id: "tu1", name: "read_page", input: {url: "https://testapizza.com/about"}}], stop_reason: "tool_use"};
    return {content: text(answers(prompt)), stop_reason: "end_turn"};
  },
};
const browserTool = async (tool, args) => {
  if (tool === "navigate") current = args.url;
  return pages(current, tool);
};

const server = await listen(createServer({claude, browserTool}), PORT);
const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || "msedge", headless: true});
const problems = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) problems.push(what); };
const base = `http://127.0.0.1:${PORT}`;
try {
  // Server guards.
  const res = (path, init) => fetch(base + path, init).then(r => r.status);
  // fetch() can't set Host, so this one goes through http.request.
  const otherHost = await new Promise(resolve => http.get({port: PORT, path: "/api/status", headers: {host: "evil.example"}}, r => { r.resume(); resolve(r.statusCode); }));
  check(otherHost === 403, "requests for another host name are refused");
  check(await res("/api/claude", {method: "POST", body: "{}"}) === 403, "a POST without a JSON content type is refused");
  check(await res("/api/claude", {method: "POST", headers: {"content-type": "application/json", origin: "https://evil.example"}, body: "{}"}) === 403, "a POST from another website is refused");
  check(await res("/app/claude.mjs") === 404 && await res("/node_modules/@anthropic-ai/sdk/package.json") === 404, "only the page's own files are served");

  const page = await browser.newPage({acceptDownloads: true});
  page.on("pageerror", e => problems.push(`page error: ${e.message}`));
  await page.goto(base + "/", {waitUntil: "networkidle"});

  // No key yet: the setup dialog asks for one.
  check(await page.isVisible("#setup"), "asks for an API key when there's none");
  await page.fill("#setupkey", "sk-ant-bad");
  await page.click("#setupsave");
  await page.waitForFunction(() => document.querySelector("#setupmsg").textContent.includes("didn't accept"));
  check(await page.isVisible("#setup"), "a rejected key keeps the dialog open with the reason");
  await page.fill("#setupkey", "sk-ant-good");
  await page.click("#setupsave");
  await page.waitForFunction(() => !document.querySelector("#setup").open);
  check(ready, "a good key is saved");
  check(await page.isVisible("#apikey"), "the API key button shows in the local app");

  // A full lookup through js/host.js.
  await page.fill("#name", "testa piza");
  await page.fill("#city", "Springfield, IL");
  await page.click("#go");
  await page.waitForFunction(() => document.querySelector(".who h2")?.textContent === "Testa Pizza" && document.querySelector("#tab-group"), null, {timeout: 60000});
  await page.waitForFunction(() => document.querySelector("#go").textContent === "Look up", null, {timeout: 60000});
  const dossier = calls.filter(c => firstPrompt(c.messages).startsWith("You research restaurants"));
  const second = dossier[1]?.messages || [];
  check(dossier[0]?.tools?.some(t => t.name === "read_page" && t.input_schema?.properties?.url), "the page's tools reach Claude in API form");
  check(second[1]?.content?.[0]?.type === "thinking", "Claude's turn is sent back unchanged, thinking block included");
  check(second[2]?.content?.[0]?.type === "tool_result" && second[2].content[0].tool_use_id === "tu1" && second[2].content[0].content.includes("testapizza.com/catering"),
    "read_page ran in the browser and its text went back as the tool result");
  check((await page.textContent(".summary .facts")).includes("Ana Testa"), "the dossier renders from Claude's final answer");

  const [download] = await Promise.all([page.waitForEvent("download", {timeout: 10000}), page.click("#csv")]);
  check(download.suggestedFilename() === "testa-pizza-prospect.csv", "CSV downloads as a file");

  // The key stops working: the dialog comes back.
  keyWorks = false;
  await page.click(".summary [data-intel]");
  await page.waitForFunction(() => document.querySelector("#setup").open, null, {timeout: 60000});
  check(true, "an expired key brings the setup dialog back");
} finally {
  await browser.close();
  server.close();
}
if (problems.length) { console.error("\n" + problems.join("\n")); process.exit(1); }
console.log("\nLocal app test passed");
