// Claude for the local app: the API key (saved in config.json, or the SDK's own credentials) and one Messages call per request.
// The page runs the tool loop itself (its read_page / page_links tools drive the browser), so each call here is a single turn.
import fs from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { dataDir } from "./paths.mjs";

// The page asks for a tier; each maps to a model. Opus and Sonnet re-run a declined request on a fallback model.
const MODELS = {
  complex: {model: "claude-opus-5-5", fallback: true},
  default: {model: "claude-sonnet-5-5", fallback: true},
  quick: {model: "claude-haiku-5-5", fallback: false},
};

const configFile = () => path.join(dataDir(), "config.json");

async function readConfig(){
  try { return JSON.parse(await fs.readFile(configFile(), "utf8")); } catch { return {}; }
}

let client = null;

// A key saved through the page wins; otherwise the SDK's own credentials (ANTHROPIC_API_KEY, or an `ant auth login` profile).
async function makeClient(){
  const {apiKey} = await readConfig();
  return apiKey ? new Anthropic({apiKey}) : new Anthropic();
}

// Checks credentials with a free call (listing one model).
async function works(c){
  try { await c.models.list({limit: 1}); return true; } catch { return false; }
}

export async function status(){
  if (client) return {ready: true};
  try {
    const c = await makeClient();
    if (await works(c)) { client = c; return {ready: true}; }
  } catch {}
  return {ready: false};
}

// Saves the key only if Anthropic accepts it. The file is readable by the current user only (on macOS and Linux).
export async function saveKey(apiKey){
  const key = String(apiKey || "").trim();
  if (!/^sk-ant-/.test(key)) return {ok: false, message: "That doesn't look like an Anthropic API key. It starts with sk-ant-."};
  const c = new Anthropic({apiKey: key});
  if (!(await works(c))) return {ok: false, message: "Anthropic didn't accept that key. Check it was copied in full and is active."};
  await fs.mkdir(dataDir(), {recursive: true});
  await fs.writeFile(configFile(), JSON.stringify({...(await readConfig()), apiKey: key}, null, 2), {mode: 0o600});
  client = c;
  return {ok: true};
}

// One Messages request. Errors come back as {code, message} the page can branch on.
export async function call({tier, messages, tools}, signal){
  if (!client && !(await status()).ready) return {error: {code: "auth", message: "No working Anthropic API key."}};
  const {model, fallback} = MODELS[tier] || MODELS.default;
  try {
    const response = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      messages,
      ...(tools?.length ? {tools} : {}),
      ...(fallback ? {betas: ["server-side-fallback-2026-07-01"], fallbacks: "default"} : {}),
    }, {signal});

    return {content: response.content, stop_reason: response.stop_reason};
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) { client = null; return {error: {code: "auth", message: err.message}}; }
    if (err instanceof Anthropic.RateLimitError) return {error: {code: "rate_limit", message: err.message}};
    if (err instanceof Anthropic.APIUserAbortError) return {error: {code: "cancelled", message: "Stopped."}};
    if (err instanceof Anthropic.APIError) return {error: {code: `api_${err.status ?? "error"}`, message: err.message}};
    return {error: {code: "network", message: String(err?.message || err)}};
  }
}
