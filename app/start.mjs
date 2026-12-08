// Starts the local app: what the Start launchers run. Installs what's missing on first run, reuses an app that's
// already open, then starts the server and opens Chrome on the page. Closing the Chrome window quits.
// Imports only Node built-ins at the top, so it can run before `npm install` has.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "./paths.mjs";

const PORTS = [8765, 8775, 8785, 8795];
const NEEDED = ["@anthropic-ai/sdk", "playwright-core"];

function stop(message){
  console.error(`\n${message}\n`);
  process.exit(1);
}

if (Number(process.versions.node.split(".")[0]) < 20) stop(`Node.js 20 or newer is needed (this is ${process.version}). Install the LTS version from https://nodejs.org/ and try again.`);

if (NEEDED.some(p => !fs.existsSync(path.join(ROOT, "node_modules", p, "package.json")))) {
  console.log("First run: installing what the app needs (a minute or two)...");
  const r = spawnSync("npm", ["install", "--omit=dev", "--no-audit", "--no-fund"], {cwd: ROOT, stdio: "inherit", shell: true});
  if (r.status !== 0) stop("Installing failed. Check your internet connection and try again.");
}

const {createServer, listen, APP_ID} = await import("./server.mjs");
const claude = await import("./claude.mjs");
const {openChrome, browserTool, focusApp} = await import("./chrome.mjs");

async function existingApp(port){
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/status`, {signal: AbortSignal.timeout(1500)});
    return (await r.json())?.app === APP_ID;
  } catch { return false; }
}

const server = createServer({claude, browserTool, focus: focusApp});
let port = 0;
for (const p of PORTS) {
  if (await existingApp(p)) {
    await fetch(`http://127.0.0.1:${p}/api/focus`, {method: "POST", headers: {"content-type": "application/json"}, body: "{}"}).catch(() => {});
    console.log("The app is already open; switched to it.");
    process.exit(0);
  }
  try { await listen(server, p); port = p; break; } catch {}
}
if (!port) stop(`Ports ${PORTS.join(", ")} are all in use by other programs.`);

const url = `http://127.0.0.1:${port}/`;
try { await openChrome(url, () => { console.log("Chrome was closed. Goodbye."); process.exit(0); }); }
catch (err) { stop(err.message); }
console.log(`Restaurant Prospect Intel is open in Chrome (${url}).\nKeep this window open while you use it; close the Chrome window to quit.`);
