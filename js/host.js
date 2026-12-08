// Stand-in for the Claude desktop app when the page runs in the local app (app/start.mjs).
// It defines window.claude.use() with the same three services the desktop app provides, backed by the local server:
//   "mcp":       the browser (navigate, get_page_text, read_page), run in the app's Chrome research tab
//   "sample":    Claude, with the page's tools: this file runs the tool loop, the server makes each Messages call
//   "downloads": an ordinary browser download
// In the desktop app (window.claude already exists) and with a plain static server (no /api), it does nothing.
import { $, fail } from "./util.js";

const APP_ID = "restaurant-prospect-intel";
// Enough turns for the largest page budget (8 pages) when Claude opens one page per turn.
const MAX_TURNS = 20;
const CODES = {rate_limit: "rate_limited", cancelled: "cancelled"};

async function post(path, body, signal){
  let r;
  try {
    r = await fetch(path, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify(body), signal});
  } catch {
    if (signal?.aborted) throw fail("cancelled");
    throw fail("server_not_connected", "The local app isn't running. Start it again from its launcher.");
  }
  if (!r.ok) throw fail("server_not_connected", `The local app answered ${r.status}.`);
  return r.json();
}

// The JSON object in Claude's reply, without a code fence or any text around it.
function parseJson(text){
  const i = text.indexOf("{"), j = text.lastIndexOf("}");
  if (i < 0 || j < i) return null;
  try { return JSON.parse(text.slice(i, j + 1)); } catch { return null; }
}

// Runs the page's tools on Claude's tool calls until Claude answers, then returns the JSON in its answer.
async function sampleJson(prompt, {modelTier = "default", signal, tools = []} = {}){
  const defs = tools.map(t => ({name: t.name, description: t.description, input_schema: t.inputSchema}));
  const messages = [{role: "user", content: prompt}];
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const r = await post("/api/claude", {tier: modelTier, messages, tools: defs}, signal);
    if (r.error) {
      if (r.error.code === "auth") showSetup("Anthropic didn't accept the saved API key. Enter a new one.");
      throw fail(r.error.code === "auth" ? "no_key" : CODES[r.error.code] || r.error.code, r.error.message);
    }
    // Sent back unchanged: thinking and fallback blocks must stay where they were.
    messages.push({role: "assistant", content: r.content});
    if (r.stop_reason === "refusal") throw fail("refused");
    if (r.stop_reason !== "tool_use") {
      if (r.stop_reason === "max_tokens") throw fail("invalid_json", "The answer was cut off.");
      return parseJson(r.content.filter(b => b.type === "text").map(b => b.text).join("\n"));
    }
    const results = await Promise.all(r.content.filter(b => b.type === "tool_use").map(async b => {
      const tool = tools.find(t => t.name === b.name);
      try {
        if (!tool) throw new Error(`No tool named ${b.name}`);
        return {type: "tool_result", tool_use_id: b.id, content: String(await tool.execute(b.input))};
      } catch (err) {
        if (signal?.aborted) throw fail("cancelled");
        return {type: "tool_result", tool_use_id: b.id, content: String(err?.message || err), is_error: true};
      }
    }));
    messages.push({role: "user", content: results});
  }
  throw fail("invalid_json", "Claude didn't finish within the allowed number of steps.");
}

const services = {
  mcp: {
    async callTool(server, tool, args){
      const r = await post("/api/browser", {tool, args});
      if (r.error) throw fail(r.error.code, r.error.message);
      return r;
    },
  },
  sample: {json: sampleJson},
  downloads: {
    async save({filename, data}){
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([data], {type: "text/csv"}));
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    },
  },
};

// ---------- API key setup ----------
function showSetup(message = ""){
  const dlg = $("#setup");
  $("#setupmsg").textContent = message;
  $("#setupkey").value = "";
  if (!dlg.open) dlg.showModal();
}

async function saveKey(e){
  e.preventDefault();
  const btn = $("#setupsave");
  btn.disabled = true;
  $("#setupmsg").textContent = "Checking the key with Anthropic...";
  try {
    const r = await post("/api/key", {apiKey: $("#setupkey").value});
    if (r.ok) { $("#setupkey").value = ""; $("#setup").close(); }
    else $("#setupmsg").textContent = r.message || "That key didn't work.";
  } catch (err) {
    $("#setupmsg").textContent = err.message;
  } finally { btn.disabled = false; }
}

async function init(){
  if (window.claude || !location.protocol.startsWith("http")) return;
  let st = null;
  try { st = await (await fetch("/api/status")).json(); } catch {}
  if (st?.app !== APP_ID) return;
  window.claude = {local: true, use: async kind => services[kind] || null};
  $("#setupform").addEventListener("submit", saveKey);
  $("#setupcancel").addEventListener("click", () => $("#setup").close());
  $("#apikey").addEventListener("click", () => showSetup());
  $("#apikey").hidden = false;
  if (!st.ready) showSetup();
}

void init();
