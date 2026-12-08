// A fake restaurant for the lookup tests: the pages the browser "opens" and Claude's canned answers.
// Each function is self-contained, because tests/lookup.mjs also runs them inside the page (as source text).

// What each browser call returns for a URL: tool is "navigate", "get_page_text" or "read_page".
export function pages(url, tool){
  const pad = "Lorem ipsum filler text so the page counts as loaded. ".repeat(6);
  if (tool === "navigate") return "Navigated.";
  if (url.includes("google.com/maps"))
    return tool === "read_page"
      ? ` link "Order online" href="https://www.google.com/searchviewer/testa"\n${pad}`
      : `Title: Testa Pizza - Google Maps\n---\nTesta Pizza\n4.5\n(1,234)\nPizza restaurant\nDirections\n12 Main St, Springfield, IL 62701\n(217) 555-0100\ntestapizza.com\n${pad}`;
  if (url.includes("searchviewer"))
    return ` link href="https://www.doordash.com/store/testa-pizza-123/?rwg_token=x"\n  text "DoorDash"\n link href="https://order.toasttab.com/online/testa"\n  text "Toast Online Ordering"\n${pad}`;
  if (url.startsWith("https://testapizza.com"))
    return ` link "Facebook" href="https://www.facebook.com/testapizza"\n link "Catering" href="https://testapizza.com/catering"\n${pad}`;
  if (url.includes("facebook.com"))
    return `Testa Pizza\nIntro\nPizza in Springfield\nhello@testapizza.com\nPhotos\n${pad}`;
  return `Testa Pizza Springfield results. ${pad}`;
}

// Claude's JSON answer for each of the page's prompts.
export function answers(prompt){
  if (prompt.startsWith("You research restaurants")) return {
    restaurant: {name: "Testa Pizza", cuisine: "Pizza", address: "12 Main St, Springfield, IL 62701", phone: "(217) 555-0100", website: "https://testapizza.com"},
    reviews: {rating: 4.5, count: 1234}, pos: {system: "Toast", confidence: "high"}, delivery: {third_party: [], in_house: "Yes"},
    ownership: {type: "Multi-location group", locations: 2},
    group: {brand_name: "Testa Pizza", group_name: "Testa Group", locations: [{name: "Testa Pizza", address: "12 Main St, Springfield, IL 62701"}, {name: "Testa Pizza East", address: "99 Oak Ave, Chatham, IL 62629"}]},
    decision_makers: [{name: "Ana Testa", title: "Owner", role: "Owner", confidence: "high"}], shipday_fit: {score: 4, branch: "A"}, sources: []};
  if (prompt.includes("List every restaurant concept")) return {group_name: "Testa Group",
    concepts: [{name: "Testa Pizza", cities: ["Springfield, IL"], status: "Open"}, {name: "Testa Tacos", cuisine: "Tacos", cities: ["Springfield, IL"], status: "Open"}]};
  if (prompt.includes("Shipday sells to whoever runs delivery")) return {group_name: "Testa Group", total_locations: 2,
    locations: [{n: 1, relation: "Group-owned"}, {n: 2, relation: "Franchised", owner: "Testa Group"}],
    decision_makers: [{name: "Ben Ops", title: "Director of Operations", level: "Operations", scope: "Group", status: "Current", confidence: "high"}]};
  if (prompt.includes("reach the decision-makers")) return {summary: "Catch Ana at the new spot.",
    people: [{name: "Ana Testa", where_to_find: "The new North location"}], expansion: [{what: "Testa Pizza North", status: "Coming soon"}], hooks: ["Congrats on the new location."]};
  throw new Error("unexpected prompt: " + prompt.slice(0, 80));
}
