// Lookup step: the restaurant's Facebook page and the business email on it.
// Same path a person takes: the website's social icons first, then Google's results (which often preview the email),
// then DuckDuckGo. Facebook itself is opened last, Intro first, then the About pages until an email turns up.
import { emailsIn } from "../util.js";
import { state } from "../state.js";
import { step, addStep } from "../status.js";
import { browse, readAgain, webSearch, ddg } from "../browser.js";
import { siteFromMaps, siteFromGoogle } from "../scrape/maps.js";
import { fbNormalize, facebookCandidates, pickFacebook, fbBusinessDetails, facebookFromGoogle, facebookSnippetEmails, fbAboutPages, pickSiteFacebook, fbWall } from "../scrape/facebook.js";

// Returns {fbUrl, fbNote, fbSnippetEmails, site, siteLinks}; site and siteLinks are reused by the catering step.
export async function findFacebook(ctx, maps, gText){
  const k = addStep("Finding the Facebook page");
  const fb = {url: "", note: "", snippetEmails: [], googleDone: false};
  const site = siteFromMaps(maps) || siteFromGoogle(gText);
  const siteLinks = await facebookFromSite(ctx, fb, site);
  if (!fb.url) await facebookFromGoogleSearch(ctx, fb);
  if (!fb.url) {
    try { fb.url = pickFacebook(facebookCandidates(await browse(ddg(`"${ctx.brandName}"${ctx.where} site:facebook.com`), "links", 100000)), ctx.name, ctx.city); } catch {}
  }
  if (fb.url) {
    step(k, "done", `Facebook page: ${fb.url.replace(/^https:\/\/www\./, "")}`);
    await readFacebookPage(ctx, fb);
  } else {
    fb.note = fb.snippetEmails.length ? `Google's preview of the Facebook page shows: ${fb.snippetEmails.join(", ")}` : "No Facebook page for this location was found on its website or in search results.";
    step(k, "done", fb.snippetEmails.length ? `Facebook email from Google's preview: ${fb.snippetEmails.join(", ")}` : "No Facebook page found for this location");
  }
  return {fbUrl: fb.url, fbNote: fb.note, fbSnippetEmails: fb.snippetEmails, site, siteLinks};
}

// The website's home and contact pages: the social icons in the footer link the Facebook page. Returns their links.
async function facebookFromSite(ctx, fb, site){
  let siteLinks = "";
  for (const u of [site ? `https://${site}` : "", site ? `https://${site}/contact` : ""].filter(Boolean)) {
    if (fb.url || state.ctl.signal.aborted) break;
    try { const lt = await browse(u, "links", 100000); siteLinks += lt + "\n"; fb.url = pickSiteFacebook(facebookCandidates(lt), ctx.city); } catch {}
  }
  return siteLinks;
}

// Google's results name the page and often preview its email. Only needed when the website didn't link Facebook,
// or the page itself shows no email.
async function facebookFromGoogleSearch(ctx, fb){
  fb.googleDone = true;
  const g = await webSearch(`${ctx.brandName}${ctx.where} facebook`, 6000);
  if (!g) return;
  fb.snippetEmails = facebookSnippetEmails(g, ctx.name);
  if (!fb.url) fb.url = facebookFromGoogle(g, ctx.name);
  ctx.found.push({label: "Google search for the Facebook page", text: g});
}

const hasEmail = t => !fbWall(t) && emailsIn(fbBusinessDetails(t)).length > 0;

async function readFacebookPage(ctx, fb){
  const k = addStep("Opening the Facebook page for the email");
  const texts = [];
  // Facebook fills in the Intro and Contact info a moment after the page loads, and a signed-in
  // page has a lot of menus before them: read the whole page, and look again if no email shows yet.
  const read = async u => {
    let t = "";
    try { t = await browse(u, "text", 30000); } catch { return; }
    for (let i = 0; i < 2 && !emailsIn(fbBusinessDetails(t)).length && !fbWall(t); i++) {
      await new Promise(res => setTimeout(res, 2000));
      try { t = await readAgain(30000); } catch {}
    }
    texts.push(t);
  };
  await read(fb.url);
  // Share links (facebook.com/share/...) redirect to the real page; use where the browser landed.
  if (fb.url.includes("/share/")) { const real = fbNormalize(state.lastUrl); if (real && !real.includes("/share/")) fb.url = real; }
  // Then the About page and its Contact info section, until an email turns up.
  if (!fb.url.includes("/share/")) for (const u of fbAboutPages(fb.url)) {
    if (texts.some(hasEmail) || state.ctl.signal.aborted) break;
    await read(u);
  }
  const readable = texts.filter(t => !fbWall(t));
  if (!fb.googleDone && !readable.some(hasEmail) && !state.ctl.signal.aborted) await facebookFromGoogleSearch(ctx, fb);
  let emails = [];
  if (readable.length) {
    // The Intro and Contact info sections are the business's own details; the feed below can hold strangers' comments.
    let focus = readable.map(fbBusinessDetails).filter(Boolean);
    if (!focus.length) focus = readable.map(t => t.slice(0, 2500));  // a layout without Intro / Contact info headings
    emails = emailsIn(focus.join("\n"));
    ctx.found.push({label: `Facebook page ${fb.url} (Intro and About)`, text: focus.join("\n\n")});
  }
  const [note, stepText] = outcome(fb, emails, texts.length, readable.length);
  fb.note = note;
  step(k, "done", stepText);
}

// What the Facebook check found: [note for Claude and the Business tab, progress step text].
function outcome(fb, emails, loaded, readable){
  const u = fb.url;
  if (emails.length) return [`Email on the Facebook page (${u}): ${emails.join(", ")}`, `Facebook email: ${emails.join(", ")}`];
  if (fb.snippetEmails.length) return [`Email on the Facebook page, from Google's preview of ${u}: ${fb.snippetEmails.join(", ")}`, `Facebook email (from Google's preview): ${fb.snippetEmails.join(", ")}`];
  if (!loaded) return [`The Facebook page (${u}) wouldn't load. Check it yourself.`, "Facebook page wouldn't load"];
  if (!readable) return [`Facebook asked to log in, so ${u} couldn't be read. Sign in to Facebook yourself in the Claude browser, then search again, or check the page yourself.`, "Facebook needs you to be signed in, so the page couldn't be read"];
  return [`The tool opened ${u} and its About section but couldn't see an email in what it read. Facebook sometimes loads this part slowly or hides it from automated reads, so the email may still be there: check the page yourself.`, "Facebook page opened, but no email was visible to the tool"];
}
