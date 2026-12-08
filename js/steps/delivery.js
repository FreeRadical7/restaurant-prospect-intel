// Lookup step: delivery. Google's "Order online" button links straight to this location's store on each app and
// ordering system, so it's read first; apps it doesn't list are searched for directly.
import { normName } from "../util.js";
import { state } from "../state.js";
import { step, addStep } from "../status.js";
import { browse, readAgain, webSearch, gmaps } from "../browser.js";
import { DELIVERY_APPS, viewerLink, orderLinks, appResult, orderProviders, appListsBrand } from "../scrape/delivery.js";

// The restaurant's own ordering system (as opposed to a marketplace app).
const OWN_ORDERING = /toasttab\.com\/online|order\.toasttab|square\.site|squareup|clover\.com|chownow|order\.online|olo\.com|bentobox|menufy|slicelife/i;

// Returns {delivery: {google_order, links, apps}, ownOrder}. Everything read is pushed onto ctx.found for Claude.
export async function checkDelivery(ctx, mapsNav, address){
  const delivery = {google_order: [], links: [], apps: {}};
  await readOrderButton(ctx, delivery, mapsNav, address);
  const linkFor = re => delivery.links.find(l => l.url && re.test(l.url));

  // The restaurant's own ordering page (Toast, Square, Clover...): shows whether delivery is on and what the guest pays.
  const ownOrder = linkFor(OWN_ORDERING) || linkFor(/toasttab\.com/);
  if (ownOrder && !state.ctl.signal.aborted)
    await openForClaude(ctx, `Opening the ${ownOrder.name}${/order/i.test(ownOrder.name) ? "" : " ordering"} page`, `The ${ownOrder.name} page didn't load`,
      `${ownOrder.name} ordering page for this location (${ownOrder.url}): is delivery offered, the guest delivery fee, menu prices`, ownOrder.url, 6000);

  // Each delivery app: listed on Google's button = confirmed for this location. Open DoorDash's store page for menu prices.
  for (const app of DELIVERY_APPS) {
    const l = delivery.links.find(x => normName(x.name).replace(/ /g, "") === normName(app.name).replace(/ /g, "") || (x.url && x.url.includes(app.site)));
    if (l) delivery.apps[app.name] = "listed on Google's Order online button for this location";
  }
  const dd = linkFor(/doordash\.com\/store\//);
  if (dd && !state.ctl.signal.aborted)
    await openForClaude(ctx, "Opening this location's DoorDash store page", "The DoorDash page didn't load",
      `DoorDash store page for this location (${dd.url}): compare menu prices with the restaurant's own ordering page to find the app markup`, dd.url, 7000);

  // Apps Google didn't list may still carry the restaurant (Google's button shows its pickup partners first).
  await searchAppDirectly(ctx, delivery);
  await searchAppSites(ctx, delivery);
  for (const a of DELIVERY_APPS) delivery.apps[a.name] ||= "";
  return {delivery, ownOrder};
}

// Google's Order online page for this listing. The first Google Maps visit usually already shows its link.
async function readOrderButton(ctx, delivery, mapsNav, address){
  const k = addStep("Reading the Order online button on Google");
  try {
    let viewer = viewerLink(mapsNav);
    if (!viewer) viewer = viewerLink(await browse(gmaps(`${ctx.name} ${address || ctx.city}`.trim()), "links", 100000));
    if (viewer) {
      delivery.links = orderLinks(await browse(viewer, "links", 20000));
      if (!delivery.links.length) delivery.links = orderProviders(await readAgain(3000)).map(n => ({name: n, url: ""}));
      delivery.google_order = [...new Set(delivery.links.map(l => l.name))];
    }
  } catch {}
  step(k, "done", delivery.google_order.length ? `Google's Order online button lists: ${delivery.google_order.join(", ")}` : "No Order online button on Google for this listing");
  if (delivery.links.length) ctx.found.push({label: "Google's Order online button (providers Google links for this exact location)", text: delivery.links.map(l => `${l.name}: ${l.url || "(no link)"}`).join("\n")});
}

// Open a page so Claude can read it with the rest of the research; the step line says whether it loaded.
async function openForClaude(ctx, stepText, failText, label, url, max){
  const k = addStep(stepText);
  try { ctx.found.push({label, text: await browse(url, "text", max)}); step(k, "done"); }
  catch { step(k, "done", failText); }
}

// The first missing app with its own search page (DoorDash).
async function searchAppDirectly(ctx, delivery){
  const app = DELIVERY_APPS.find(a => !delivery.apps[a.name] && a.search);
  if (!app || state.ctl.signal.aborted) return;
  const k = addStep(`Searching ${app.name} for ${ctx.brandName}`);
  try {
    const t = await browse(app.search(ctx.brandName), "text", 9000);
    if (appListsBrand(t, ctx.name)) delivery.apps[app.name] = `listed in ${app.name}'s own search`;
    ctx.found.push({label: `${app.name}'s own search for "${ctx.brandName}"`, text: t.slice(0, 2500)});
  } catch {}
  step(k, "done", delivery.apps[app.name] ? `${app.name}: yes, ${delivery.apps[app.name]}` : `${app.name}: not found`);
}

// One Google search across the sites of every app still missing.
async function searchAppSites(ctx, delivery){
  const still = DELIVERY_APPS.filter(a => !delivery.apps[a.name]);
  if (!still.length || state.ctl.signal.aborted) return;
  const k = addStep(`Searching for ${ctx.brandName} on ${still.map(a => a.name).join(", ")}`);
  const g = await webSearch(`"${ctx.brandName}"${ctx.where} ${still.map(a => `site:${a.site}`).join(" OR ")}`, 5000);
  if (g) {
    ctx.found.push({label: `Google search of ${still.map(a => a.site).join(", ")}`, text: g});
    for (const a of still) if (appResult(g, a, ctx.name)) delivery.apps[a.name] = `a matching ${a.name} listing in search results`;
  }
  const yes = still.filter(a => delivery.apps[a.name]);
  step(k, "done", yes.length ? `Found on ${yes.map(a => a.name).join(", ")}` : `Not found on ${still.map(a => a.name).join(", ")}`);
}
