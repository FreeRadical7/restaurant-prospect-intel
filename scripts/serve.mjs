// Static file server: `npm run serve` (port 8765, or PORT) serves the page alone, without the local app's browser or Claude.
// ES modules don't load from file://. The local app (app/server.mjs) uses serveFile() for its pages too.
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml"};
// Only the page's own files are served, never the app's code, node_modules or tests.
const SERVED = /^\/(index\.html|css\/[\w./-]+\.css|js\/[\w./-]+\.js)$/;

export async function serveFile(req, res){
  const urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  const rel = urlPath === "/" ? "/index.html" : urlPath;
  if (!SERVED.test(rel) || rel.includes("..")) { res.writeHead(404).end(); return; }
  try {
    const file = path.join(ROOT, rel);
    const body = await fs.readFile(file);
    res.writeHead(200, {"content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store"}).end(body);
  } catch { res.writeHead(404).end(); }
}

export function serve(port = 8765){
  const server = http.createServer(serveFile);
  return new Promise(resolve => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8765;
  await serve(port);
  console.log(`Serving on http://127.0.0.1:${port}/`);
}
