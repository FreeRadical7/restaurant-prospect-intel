# Restaurant Prospect Intel

A static page (no build step) that researches a restaurant for a Shipday sales rep: owner, contacts, POS, delivery, catering, group ownership and a call script. It runs two ways:

- **Claude artifact** in the Claude desktop app, which provides `window.claude.use("mcp")` (the app's browser), `use("sample")` (Claude) and `use("downloads")`.
- **Local app** (`app/`) on Windows or macOS: the Start launcher runs `app/start.mjs`, which serves the page, opens it in Chrome (Edge if Chrome is missing), and answers those same three services. `js/host.js` defines `window.claude` in the page, backed by the server's `/api/*` endpoints. Claude calls use the Anthropic API with a key the page asks for (saved in `config.json` in the app data folder: `%APPDATA%\Restaurant Prospect Intel` or `~/Library/Application Support/Restaurant Prospect Intel`), or the SDK's own credentials (`ANTHROPIC_API_KEY`, `ant auth login`). Tiers map to models in `app/claude.mjs`.

Served by a plain static server, only the fictional example renders.

Published as the artifact "Restaurant Prospect Intel (Copy)", slug `dec312ec-c5af-452b-ba31-e5e231a86008`.

## Commands

- `npm run check`: lint, then the tests. Run it after every change.
- `npm test`: `tests/smoke.mjs` (example renders, tabs work), `tests/lookup.mjs` (a full lookup with `window.claude` stubbed) and `tests/local.mjs` (the local app's server and `js/host.js`, with Anthropic and Chrome faked: key prompt, tool loop, CSV, request guards). The fake restaurant is in `tests/fixtures.mjs`. Tests use the installed Edge through playwright-core; set `BROWSER_CHANNEL=chrome` to use Chrome. No test calls the real Anthropic API.
- `npm start`: the local app (same as the launchers, minus the launchers' Node.js download). Needs Node 20+.
- `npm run package`: builds `dist/Restaurant Prospect Intel.zip` to send to others (the page, `app/`, `scripts/serve.mjs`, package files, README and launchers; Unix permissions recorded so the Mac launcher unzips executable). A new file the app needs at runtime outside those folders must be added to `INCLUDE` in `scripts/package.mjs`.
- Publishing the artifact: publish only `index.html`, `css/` and `js/` (the artifact doesn't use `app/`). If the server says it wrapped the page in a base style, remove that wrapper with `edit_version`.
- `npm run serve`: serves the page alone on http://127.0.0.1:8765/. ES modules don't load from `file://`.

## Where things are

| Change | File |
| --- | --- |
| Markup | `index.html` |
| Styles (sections follow the tabs) | `css/site.css` |
| Search form, picker, the lookup's order of steps, merging what the tool saw into Claude's answer | `js/research.js` |
| One lookup step each | `js/steps/delivery.js`, `facebook.js`, `catering.js` |
| Parsing Google Maps, Facebook and delivery-app pages (pure, no browser) | `js/scrape/*.js` |
| Opening pages, web search, Claude's read_page/page_links tools | `js/browser.js` |
| Every prompt sent to Claude (suggest, dossier, group concepts, group scan, DM intel), their JSON shapes, and each step's page budget and tool hints (`PAGE_TOOLS`) | `js/prompts.js` |
| Group and location scan | `js/groupscan.js` |
| Deeper DM intel | `js/intel.js` |
| Call script, branches, objections, ICP, call timing | `js/callplan.js` |
| Summary card, tabs, all dossier click handling | `js/render/summary.js` |
| Tab contents | `js/render/business.js`, `people.js`, `group.js` |
| Contacts, ownership model, people list derived from a dossier | `js/model.js` |
| Copy summary and CSV | `js/export.js` |
| Progress steps, errors, busy state, failed-page report | `js/status.js` |
| Shared mutable state, cancellation | `js/state.js` |
| Escaping, value checks, name and address matching | `js/util.js` |
| Fictional example and search history | `js/example.js`, `js/store.js` |
| Local app: stand-in for the desktop app's services, API key dialog | `js/host.js` |
| Local app: start-up (install, single instance, ports) | `app/start.mjs`, `Start Restaurant Prospect Intel.cmd` / `.command` |
| Local app: the launchers' own Node.js download, when the computer has no Node 20+ (checksum-verified, into the app data folder) | `app/install-node.ps1` (Windows), `app/install-node.sh` (macOS) |
| Local app: HTTP server, `/api/*` and request guards | `app/server.mjs` (static files: `scripts/serve.mjs`) |
| Local app: Anthropic calls, model per tier, API key storage | `app/claude.mjs` |
| Local app: Chrome window and research tab, the browser tools' text formats | `app/chrome.mjs` |

## Conventions

- Shared mutable state lives on `state` in `js/state.js` (imported bindings can't be reassigned). Abort checks use `throwIfCancelled()`.
- Throw `fail(code, message)` from `js/util.js`, never plain objects; catch blocks branch on `err.code` (`cancelled`, `not_granted`, `invalid_json`...).
- Escape every value put into HTML with `esc()`; only `safeUrl()` URLs go in `href`.
- Dossier buttons use `data-*` attributes (`data-tab`, `data-copy`, `data-dive`, `data-intel`) or the ids `csv` and `copyall`; `js/render/summary.js` handles them all with one delegated listener. Don't bind handlers in render code.
- The browser has one tab, so `browse()` calls run one at a time; `await` inside loops is intentional.
- The local app's browser tools must return the same text shapes as the desktop app's (`Title:` / `---` page text, `link "label" href="..."` lines each followed by a text line); the parsers in `js/scrape/` depend on them.
- The local server only answers `127.0.0.1` / `localhost` hosts and JSON POSTs from its own origin; keep that for any new endpoint. The API key never goes to the page.
- Prompt text lives only in `js/prompts.js`; a field the code reads must stay in its prompt's JSON shape. Shared wording (`SHIPDAY`, `NEVER_CLAIM`, `FACTS_ONLY`) is defined once there.
- Prompt text says what Shipday never claims (no "from Toast", no bigger delivery radius, no discounts). `cleanPoint()` in `js/callplan.js` filters Claude's output for the same.
