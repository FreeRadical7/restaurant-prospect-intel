// Every prompt the page sends to Claude, and the page tools' descriptions, in one place for review.
// Each prompt ends with the JSON shape it expects; code that reads a field must keep it in the shape.

// ---------- shared wording ----------
const SHIPDAY = "Shipday sells delivery management software to restaurants: driver dispatch, live tracking, a driver app, online ordering, and integrations with POS systems and delivery apps.";
// The same limits are enforced on Claude's output by cleanPoint() in callplan.js.
const NEVER_CLAIM = `never say "from Toast" or mention a Toast partnership (Shipday integrates with Toast; it isn't from Toast), never claim Shipday extends or increases a delivery radius, and never mention offers or discounts`;
const FACTS_ONLY = "Real, evidenced facts only: never invent names, phone numbers or emails. Business contacts only: no personal cell phones, personal emails, home addresses or family details.";
const pages = found => found.map(f => `=== ${f.label} ===\n${f.text}`).join("\n\n");

// What Claude may open in each step: the page budget, and a sentence per tool on what it's for there (see pageTools()).
export const PAGE_TOOLS = {
  dossier: {budget: 8, linksMax: 6000,
    readHint: "Use for the restaurant's homepage, About, Contact, Locations or Careers pages, or a news article.",
    linksHint: "Use on the restaurant's website to see where Order Online / Delivery buttons point, which reveals the POS and ordering platform."},
  concepts: {budget: 6, linksHint: "Use on a group website to find its restaurants, concepts, team or leadership pages."},
  intel: {budget: 5},
};

// ---------- search: Google Maps found nothing ----------
export const suggestPrompt = (name, city, results) => `A sales rep searched for a restaurant but may have misspelled the name or got the city wrong.
Typed name: ${JSON.stringify(name)}
Typed location: ${JSON.stringify(city || "(none)")}
${results ? "Web search results:\n" + results : "(No search results available; use your own knowledge.)"}

List up to 5 real restaurants they most likely meant, best guess first, correcting spelling and location.
Reply with only JSON: {"candidates":[{"name": str, "city": str ("City, ST"), "note": str (what you corrected)}]}`;

// ---------- main lookup: the dossier ----------
export function dossierPrompt({name, city, found}, {ownOrder, fbUrl, fbNote, delivery, catering}){
  const apps = Object.entries(delivery.apps).map(([a, e]) => `${a}: ${e ? "yes, " + e : "not found"}`).join("; ");
  let cateringSeen = "no catering page or ezCater listing was found";
  if (catering.channels.length) cateringSeen = `catering is offered via ${catering.channels.join(", ")}`;
  else if (catering.page) cateringSeen = "the website has a catering page (read above)";
  return `You research restaurants for a sales rep at Shipday. ${SHIPDAY}

Build a prospect dossier for "${name}"${city ? ` in ${city}` : ""}. The Google Maps listing below identifies the restaurant: trust its phone, hours, rating and address. If there are several locations, focus on this one and record the others under group.

Research so far (Google search results are the most recent; prefer them when sources disagree):
${pages(found)}

Already checked (trust these):
- Ordering: ${ownOrder ? `confirmed from Google's Order online links (${ownOrder.name}: ${ownOrder.url}) and read above; don't spend pages on the POS.` : "not confirmed. Use page_links on the website, and on its Order Online page if separate, to find the POS and ordering platform."}
- Facebook page: ${fbUrl || "not found"}. ${fbNote} Its text is above.
- Delivery: Google's Order online button lists ${delivery.google_order.length ? delivery.google_order.join(", ") : "nothing"}; ${apps}. Put every app found in delivery.third_party with its evidence.
- Catering: ${cateringSeen}.

What to do:
- Read the website's About, Contact, Locations and Careers pages for the email, owners, locations and driver jobs.
- Email: prefer one the website publishes (contact page, footer, catering or events page); else the Facebook page's (email_source "Facebook page"); else the restaurant's Instagram bio (read_page on instagram.com/<handle> works without login); else search snippets. If the website's and Facebook's differ, use the website's and mention Facebook's in email_source. Record the Facebook and Instagram URLs you saw.
- Prices: if the restaurant's own ordering page and its DoorDash store are both above, compare 2 or 3 items for shipday_fit.app_markup (e.g. "about 15% higher on DoorDash: large cheese $18.99 vs $16.49").
- Toast: on a Toast ordering page (order.toasttab.com), read whether delivery is on and what the guest pays for it (toast_delivery, guest_delivery_fee). Delivery on Toast without own drivers suggests Toast Delivery Services (likely_tds).
- Catering: fill the catering fields from the catering page and search above. "We cater", a catering menu, party trays or an events form all count.
- Groups: if this is one of several locations, read the website's Locations page and record EVERY location with its address and phone (a later step scans each), who owns the group, and whether locations have different owners or franchisees. If a hospitality group or chef's company runs other concepts too, record its name, website and concepts (a later step researches the group).
You can open ${PAGE_TOOLS.dossier.budget} pages in total; call several at once.

How to detect things:
- POS: where the website's Order Online links point: toasttab.com = Toast; square.site / squareup.com = Square; clover.com = Clover; spoton.com = SpotOn; lightspeed = Lightspeed; revelup = Revel; touchbistro = TouchBistro; hungerrush = HungerRush. In Google's Order online list, "Toast Local" or "Toast Online Ordering" means Toast (high confidence), Square Online means Square, Clover means Clover. Storefronts (order.online = DoorDash Storefront, chownow, menufy, slicelife, owner.com, beyondmenu, popmenu, bentobox) are online ordering, not POS: note them and keep looking. Job posts and reviews ("Toast receipt", "Clover tablet") count. Say "Unknown" rather than guess.
- Delivery apps: a doordash.com/store, ubereats.com/store or grubhub.com/restaurant result whose name and city match means it's on that app (high confidence; cite the listing). Ignore other cities and differently named restaurants. If a check found nothing, say "not found", not "not on".
- Own drivers: the site says "we deliver", its own ordering page delivers with its own fee and radius, or it hires delivery drivers. Delivery only through app links = "No".
- Ownership: several locations on the site, franchise pages, a parent hospitality group, or franchise disclosures. A franchised location is owned by its franchisee, who is its owner decision-maker; the brand's executives are "Corporate".
- Decision-makers: owner, co-owner, franchisee or GM named on the About page, in local news, LinkedIn snippets or state business filings.
- Fit: score high for own drivers, several locations, heavy use of high-commission apps, or delivery complaints. Best fit: independents on Toast with direct online ordering and delivery; pizza, BBQ, Asian and Greek win most, catering-heavy restaurants second, then sandwiches/deli. Real direct volume shows as a Toast ordering page with delivery on, many Google reviews, and delivery complaints in 1-star reviews. Score fine dining, and counter service where delivery isn't real revenue, low and fill skip_reason.
- Opening pages: only URLs you've seen in the results or on the restaurant's own site; don't guess paths like /about. Don't open LinkedIn, Yelp, TripAdvisor, Facebook, Glassdoor, people-search sites or PDFs (they block automated browsers; use their snippets). Don't retry a page that fails.
Talking points and the hypothesis must ${NEVER_CLAIM}.
${FACTS_ONLY} Only emails the restaurant itself publishes for the business.

Reply with only JSON:
${DOSSIER_SCHEMA}`;
}

const DOSSIER_SCHEMA = `{
 "restaurant": {"name": str, "cuisine": str, "address": str, "phone": str (store phone), "email": str (business email, else ""), "email_source": str (e.g. "Website contact page", "Instagram bio", "Facebook page (search snippet)", else ""), "website": str (https URL), "facebook": str (https URL, else ""), "instagram": str (https URL, else ""), "hours": [str] (one line per day or day range), "phones": [{"number": str, "label": str (e.g. "This location", "Catering", "Corporate office", "Other location"), "source": str}] (EVERY business phone you saw, this store's first), "emails": [{"email": str, "label": str (e.g. "General", "Catering", "Events", "Careers"), "source": str}] (EVERY business email you saw)},
 "reviews": {"rating": number, "count": number, "summary": str (2 sentences: what customers praise and complain about), "delivery_mentions": str (what reviews say about delivery or takeout, else "")},
 "pos": {"system": str (e.g. Toast, Square, Clover, SpotOn, Lightspeed, Revel, TouchBistro, NCR Aloha, HungerRush, PAR Brink, Heartland, or "Unknown"), "evidence": str, "confidence": "high"|"medium"|"low"},
 "online_ordering": {"platform": str (e.g. Toast Online Ordering, Square Online, ChowNow, Owner.com, Slice, Menufy, DoorDash Storefront, BentoBox, Popmenu, Olo, own app), "url": str},
 "delivery": {"third_party": [str] (DoorDash, Uber Eats, Grubhub, Postmates, Slice, ezCater, Caviar...), "in_house": "Yes"|"No"|"Likely"|"Unknown" (own delivery drivers), "evidence": str, "confidence": "high"|"medium"|"low"},
 "ownership": {"type": "Independent"|"Multi-location group"|"Franchise"|"Corporate chain"|"Unknown", "locations": number or "", "brand": str (parent group or franchise brand, else ""), "notes": str},
 "group": {"brand_name": str (the name the locations trade under; "" if independent), "group_name": str (owning company or hospitality group, else ""), "group_website": str (https URL, else ""), "other_concepts": [str] (other restaurants the group runs), "locations": [{"name": str, "address": str (full street address with city), "phone": str, "email": str, "source": str}] (EVERY location, this one included; [] if single location)},
 "decision_makers": [{"name": str, "title": str, "role": "Owner"|"Co-owner"|"Franchisee"|"Operator"|"General Manager"|"Corporate", "notes": str, "source": str (https URL), "confidence": "high"|"medium"|"low"}],
 "shipday_fit": {"score": 1-5, "angle": str (2 sentences), "talking_points": [str] (3 short points),
   "hypothesis": str (ONE sentence from the evidence: what is probably costing this owner money or customers, e.g. "They're on TDS, charge guests $7.99 for delivery, and three recent 1-star reviews mention late drivers; the pain is no control after the food leaves."),
   "branch": "A"|"B"|"C"|"D" (A in-house drivers, B delivery apps only, C catering or mixed, D little delivery but heavy phone orders),
   "toast_delivery": "On"|"Off"|"Not on Toast"|"Unknown", "guest_delivery_fee": str (e.g. "$7.99", else ""), "likely_tds": "Yes"|"No"|"Unknown",
   "one_star_delivery": str (what low reviews say about delivery: cold, late, never arrived; else ""),
   "app_markup": str (price comparison, else "Not checked"),
   "catering": "Yes"|"No"|"Unknown", "catering_delivered": "Yes"|"No"|"Unknown", "catering_channels": [str] ("Own website", "ezCater", "Toast catering ordering", "Phone or email"), "catering_details": str (minimum order, lead time, delivery fee or radius, who delivers; only what sources say), "catering_contact": str (catering phone or email if separate),
   "uses_shipday": str (any sign they use or tried Shipday, else ""),
   "skip_reason": str (only for fine dining, or counter service where delivery isn't real revenue; else "")},
 "sources": [str] (https URLs you relied on)
}`;

// ---------- group scan, step 1: every concept the group runs ----------
export const conceptsPrompt = ({r, city, groupName, brand, known, results}) => `A Shipday sales rep is researching "${r.name}" (${r.address || city}), which belongs to "${groupName}". List every restaurant concept this group operates today, and the cities each one is in.

Known so far: ${JSON.stringify(known)}

Google results for the group:
${results}

Find the group's own website (often linked from ${r.website || "the restaurant's website"}, or in the results). Use page_links on it to find its Restaurants, Concepts or Locations page, then read_page that page. Restaurants named only in footers or old press have often closed: mark them "Closed" unless a current page shows them open. Note any Team or Leadership page. You can open ${PAGE_TOOLS.concepts.budget} pages; call several at once.
Include "${brand}" itself. Never invent concepts.

Reply with only JSON:
{"group_name": str, "group_website": str (https URL), "leadership_pages": [str] (https URLs of team or leadership pages), "franchise": bool (true only if "${brand}" locations are owned by franchisees; a group running its own restaurants is false), "franchise_evidence": str, "concepts": [{"name": str (as on storefronts), "cuisine": str, "website": str (https URL or ""), "cities": [str] ("City, ST"; a neighbourhood becomes its city), "status": "Open"|"Closed"|"Unsure"}]}`;

// ---------- group scan, step 2: locations, owners, decision-makers, contacts ----------
export function groupPrompt({r, city, group, concept, brand, franchise, first, concepts, total, locations, siteContacts, searches, franchiseResults, franchiseEvidence}){
  return `A sales rep at Shipday (delivery management software for restaurants) is researching "${r.name}" at ${r.address || city}, part of "${group}". Shipday sells to whoever runs delivery and operations, so the rep needs the group's decision-makers, its contacts, and every location of ${concept}.

First research pass: ${JSON.stringify(first)}

Concepts found: ${JSON.stringify(concepts)}

Locations of ${concept} found (${total} in total${total > locations.length ? `, the first ${locations.length} listed` : ""}): ${JSON.stringify(locations)}

Contacts on the group's websites: ${JSON.stringify(siteContacts)}

Decision-maker searches:
${searches.map(d => `=== ${d.search} ===\n${d.results}`).join("\n\n")}

Does ${concept} franchise? Search results: ${franchiseResults || "(none)"}
${franchiseEvidence ? `Group research said: ${franchiseEvidence}` : ""}

Instructions:
- The brand is "${brand}". Its stores may add a neighbourhood ("Midtown"), a store number or nickname ("SP2"), or drop a word like "Coffee": still the same brand. A location with website_matches_group true is always the brand. "Unrelated" is only for a different business with a similar name and no link to the brand.
- Decide ownership per location: one brand can have stores the group owns and stores it franchises. relation:
  "Group-owned": owned and run by ${group}.
  "Franchised": owned by a franchisee, never ${group} or its owners. Name the franchisee in owner if the evidence does; don't assume two locations share one. Evidence about THAT location: a franchisee, LLC or other operator named for it; "independently owned and operated" or "franchise location"; the brand's site listing it as a franchise; or a website that isn't the group's plus signs the brand franchises.
  "Unrelated": a separate business that only shares the name.
  "Unknown": evidence conflicts.
  ${franchise
    ? `${concept} is a franchise system: default to "Franchised", and use "Group-owned" only with evidence the brand itself runs that store.`
    : `Default to "Group-owned". A brand having a franchise program doesn't by itself make a location franchised.`}
  Say which signal you used in evidence.
- ownership_summary: how many locations the group owns and how many are franchised, naming the franchisees.
- Decision-makers: everyone named in a business role at the group or its concepts: owners, founders, partners, CEO, COO, VP or director of operations, operations, district, area or regional managers, general managers, executive chefs, and culinary, beverage, marketing and technology directors. scope: "Group" or the concept (and city) they cover. status: "Current", or "Possibly former" if the snippet shows the role ended (a past date range, "former", a newer job elsewhere). Name the source site.
- Business contacts only (the group's or restaurant's own emails and phones): no personal cell phones or emails, home addresses, or data from people-search or lead-generation sites such as RocketReach, LeadIQ, ZoomInfo or Apollo. Never invent people, concepts, phones or emails.

Reply with only JSON:
{"group_name": str, "group_website": str, "total_locations": number (locations that belong to the group), "all_found": "Yes"|"Probably"|"Unsure", "coverage_note": str (how the list was built and what might be missing), "owner_name": str (who owns the group or, for a franchise, the franchisor), "ownership_summary": str (2 sentences naming the owners), "locations": [{"n": number (from the input), "name": str, "address": str, "phone": str, "email": str, "owner": str, "relation": "Group-owned"|"Franchised"|"Unrelated"|"Unknown", "evidence": str}], "decision_makers": [{"name": str, "title": str, "level": "Ownership"|"Executive"|"Operations"|"Location"|"Culinary & other", "scope": str, "status": "Current"|"Possibly former", "source": str, "confidence": "high"|"medium"|"low"}], "emails": [{"email": str, "label": str, "source": str}], "phones": [{"number": str, "label": str, "source": str}]}`;
}

// ---------- deeper DM intel: where to catch the decision-makers ----------
export function intelPrompt({name, city, people, groupName, found}){
  const known = people.map(p => `${p.name} (${p.title || "title unknown"}, ${p.scope})`).join("; ");
  return `You help a sales rep at Shipday (delivery management software for restaurants) reach the decision-makers of "${name}"${city ? ` in ${city}` : ""}. Today is ${new Date().toDateString()}.
Decision-makers already found: ${known || "none: identify the owner or GM from the results if you can"}.${groupName ? ` They are part of ${groupName}.` : ""}

Research so far:
${pages(found)}

Work out where and how to catch each decision-maker in a business setting:
- Google reviews: does the owner reply ("Response from the owner")? Who signs, how recently, in what tone? Reviews saying the owner, chef or manager was in, at which location and when. Managers or GMs that reviewers name (not servers or hosts).
- New or upcoming locations, remodels and other projects, and where (an owner opening a new spot is often there).
- Events, festivals, pop-ups, awards, interviews and podcasts where they'll be or that make good openers.
You can open ${PAGE_TOOLS.intel.budget} pages: news articles, the restaurant's press page, or restaurantguru.com/<Name>-<City> (mirrors Google reviews with owner replies). Don't open Google Maps, Facebook, LinkedIn or Yelp.
Business context only: never record a home address or where someone lives, family, health, vacations, personal social accounts, phones or emails, or where someone is outside their businesses. Ignore results like "where does X live". Say "likely" or "per a review from <month>" rather than stating whereabouts as fact. Only what the sources support; leave a field empty if nothing is found.
Openers must ${NEVER_CLAIM}.

Reply with only JSON:
{"summary": str (2 sentences: the best place and way to reach the decision-maker), "people": [{"name": str, "title": str, "where_to_find": str (which location or project they're most associated with now, and why), "seen_in_reviews": str (reviews placing them in the restaurant, with dates), "recent_news": str, "best_approach": str (when and how, e.g. call the new location, ask for them at lunch), "sources": [https URL], "confidence": "high"|"medium"|"low"}], "owner_replies": {"active": "Yes"|"No"|"Unknown", "signed_by": str, "recent": str (how recent and how often), "tone": str}, "managers_in_reviews": [{"name": str, "role": str, "note": str}], "expansion": [{"what": str, "where": str, "when": str, "status": "Open"|"Coming soon"|"Announced"|"Rumored"|"Closed", "source": https URL}], "events": [{"what": str, "when": str, "source": https URL}], "hooks": [str (1-sentence openers built on this intel, max 3)]}`;
}
