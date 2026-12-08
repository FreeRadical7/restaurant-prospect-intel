// The local app's server: the page's files, plus a small API the page's stand-in for the desktop app (js/host.js) calls.
//   GET  /api/status   is Claude ready (a working API key)?
//   POST /api/key      save an API key after checking it with Anthropic
//   POST /api/claude   one Messages request
//   POST /api/browser  one browser call (navigate, get_page_text, read_page)
//   POST /api/focus    bring the app's tab to the front (a second launch calls this, then exits)
// It listens on 127.0.0.1 only, and refuses requests that come from other websites.
import http from "node:http";
import { serveFile } from "../scripts/serve.mjs";

export const APP_ID = "restaurant-prospect-intel";
const MAX_BODY = 20 * 1024 * 1024;

function readJson(req){
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", c => { size += c.length; if (size > MAX_BODY) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (e) { reject(e); } });
    req.on("error", reject);
  });
}

const send = (res, status, body) => res.writeHead(status, {"content-type": "application/json", "cache-control": "no-store"}).end(JSON.stringify(body));

// deps: {claude: {status, saveKey, call}, browserTool(name, args), focus()}. Tests pass fakes.
export function createServer(deps){
  return http.createServer(async (req, res) => {
    const port = req.socket.localPort;
    // Only this machine's own address: a DNS-rebinding page can't reach the API under another host name.
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) { send(res, 403, {error: {code: "forbidden"}}); return; }
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (!url.pathname.startsWith("/api/")) { await serveFile(req, res); return; }

    if (req.method === "GET" && url.pathname === "/api/status") { send(res, 200, {app: APP_ID, ...(await deps.claude.status())}); return; }
    // Other websites can't post JSON here without a CORS preflight, which this server never answers; the origin check is a second lock.
    const origin = req.headers.origin;
    if (req.method !== "POST" || !/^application\/json/.test(req.headers["content-type"] || "") || (origin && origin !== `http://${req.headers.host}`)) {
      send(res, 403, {error: {code: "forbidden"}}); return;
    }
    let body;
    try { body = await readJson(req); } catch { send(res, 400, {error: {code: "bad_request"}}); return; }
    // The page stopped the lookup (or closed): stop the request too.
    const ctl = new AbortController();
    res.on("close", () => { if (!res.writableEnded) ctl.abort(); });

    switch (url.pathname) {
      case "/api/key": send(res, 200, await deps.claude.saveKey(body.apiKey)); return;
      case "/api/claude": send(res, 200, await deps.claude.call(body, ctl.signal)); return;
      case "/api/browser":
        try { send(res, 200, {content: [{type: "text", text: await deps.browserTool(body.tool, body.args)}]}); }
        catch (err) { send(res, 200, {error: {code: "browser", message: String(err?.message || err).split("\n")[0]}}); }
        return;
      case "/api/focus": await deps.focus?.(); send(res, 200, {ok: true}); return;
      default: send(res, 404, {error: {code: "not_found"}});
    }
  });
}

export const listen = (server, port) => new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(port, "127.0.0.1", () => { server.off("error", reject); resolve(server); });
});
