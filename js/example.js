// A fictional restaurant shown before the first lookup.
export const EXAMPLE = {
  example:true, query:"Example", mode:"example",
  restaurant:{name:"Bella Forno Pizzeria", cuisine:"Pizza & Italian", address:"412 Example Ave, Springfield, IL", phone:"(555) 010-4477", email:"hello@bellaforno.example", website:"", hours:["Mon–Thu 11 AM–10 PM","Fri–Sat 11 AM–11 PM","Sun 12–9 PM"]},
  reviews:{rating:4.3, count:812, summary:"Customers love the crust and the family feel. Several complain about late deliveries on Friday nights.", delivery_mentions:"About 1 in 10 recent reviews mention slow or cold delivery."},
  pos:{system:"Toast", evidence:"The Order Online button links to a toasttab.com ordering page.", confidence:"high"},
  online_ordering:{platform:"Toast Online Ordering", url:""},
  delivery:{third_party:["DoorDash","Uber Eats"], in_house:"Yes", evidence:"The website says 'We deliver within 3 miles', and the restaurant posted a delivery driver job listing.", confidence:"medium"},
  ownership:{type:"Multi-location group", locations:3, brand:"", notes:"Family-owned, with 3 locations across the metro area."},
  decision_makers:[
    {name:"Maria Russo", title:"Owner", role:"Owner", notes:"Named as founder on the About page.", source:"", confidence:"high"},
    {name:"Tom Russo", title:"Operations Manager", role:"Operator", notes:"Runs day-to-day operations across all 3 stores.", source:"", confidence:"medium"}
  ],
  group_scan:{brand:"Russo Hospitality", group_name:"Russo Hospitality", group_website:"", concept:"Bella Forno", franchise:true, business_model:"Mixed", owned_count:2, franchised_count:1, total_locations:3, all_found:"Yes", ownership_pattern:"Mixed",
    ownership_summary:"Russo Hospitality (Maria and Tom Russo) owns the Springfield and Chatham Bella Forno stores. The Decatur store is a franchise owned by DP Pizza LLC (Dev Patel).",
    coverage_note:"Built from the group website's Restaurants page and Google Maps searches in each city Bella Forno is in. A same-name pizzeria in Ohio was found and marked unrelated.",
    concepts:[{name:"Bella Forno", cuisine:"Pizza & Italian", website:"", cities:["Springfield, IL","Chatham, IL","Decatur, IL"], current:true},{name:"Russo's Tap House", cuisine:"Gastropub", website:"", cities:["Springfield, IL"]},{name:"Little Russo", cuisine:"Italian deli", website:"", cities:["Chatham, IL"]}],
    decision_makers:[
      {name:"Maria Russo", title:"Founder & CEO", level:"Ownership", scope:"Group", status:"Current", source:"Group website", confidence:"high"},
      {name:"Jordan Lee", title:"Director of Operations", level:"Operations", scope:"Group (all concepts)", status:"Current", source:"LinkedIn", confidence:"high"},
      {name:"Sam Ortiz", title:"Operations Manager", level:"Operations", scope:"Bella Forno (all stores)", status:"Current", source:"LinkedIn", confidence:"medium"},
      {name:"Priya Nair", title:"General Manager", level:"Location", scope:"Russo's Tap House, Springfield", status:"Current", source:"Local news", confidence:"medium"},
      {name:"Chris Webb", title:"Director of Operations", level:"Operations", scope:"Group", status:"Possibly former", source:"LinkedIn (role ended 2025)", confidence:"medium"}
    ],
    emails:[{email:"catering@bellaforno.example", label:"Catering, all stores", source:"Website catering page"},{email:"decatur@bellaforno.example", label:"Decatur store", source:"Decatur store's Facebook page"}],
    phones:[{number:"(555) 010-4478", label:"Chatham store", source:"Google Maps"},{number:"(555) 010-9921", label:"Decatur store", source:"Google Maps"}],
    locations:[
      {concept:"Bella Forno", name:"Bella Forno Pizzeria", address:"412 Example Ave, Springfield, IL", phone:"(555) 010-4477", email:"hello@bellaforno.example", owner:"Russo Hospitality", relation:"Group-owned", rating:"4.3", reviews:"812", evidence:"This restaurant."},
      {concept:"Bella Forno", name:"Bella Forno Chatham", address:"88 Sample St, Chatham, IL", phone:"(555) 010-4478", email:"", owner:"Russo Hospitality", relation:"Group-owned", rating:"4.5", reviews:"301", evidence:"Listed on the group's Locations page; same website."},
      {concept:"Bella Forno", name:"Bella Forno Decatur", address:"9 Demo Rd, Decatur, IL", phone:"(555) 010-9921", email:"decatur@bellaforno.example", owner:"DP Pizza LLC (Dev Patel)", relation:"Franchised", rating:"4.0", reviews:"144", evidence:"The brand's franchise page lists Decatur as franchisee-owned, and local news names Dev Patel as the franchisee."},
      {concept:"Bella Forno", name:"Bella Forno Pizza", address:"77 Other St, Dayton, OH", phone:"(555) 010-3300", email:"", owner:"", relation:"Unrelated", rating:"4.1", reviews:"52", evidence:"Different website and state; no link to the group."}
    ]},
  shipday_fit:{score:5, angle:"They run their own drivers on top of DoorDash and Uber Eats, and reviews complain about late deliveries. Shipday's dispatch, live tracking and lower-commission ordering go straight at that problem.", talking_points:["Toast integration: orders flow straight into Shipday dispatch","Live tracking links cut 'where's my food' calls","Run their own drivers across 3 stores from one dashboard"],
    hypothesis:"They run their own drivers on Toast delivery and charge guests $4.99, and two recent 1-star reviews mention late Friday deliveries: the pain is running short on drivers when it gets busy.",
    branch:"A", branch_reason:"own drivers plus DoorDash/Uber", toast_delivery:"On", guest_delivery_fee:"$4.99", likely_tds:"No",
    one_star_delivery:"Two recent 1-star reviews mention cold pizza and 70-minute waits on Friday nights.", app_markup:"About 15% higher on DoorDash (large cheese $18.99 vs $16.49 on their site).",
    catering:"Yes", catering_delivered:"Yes", uses_shipday:"", skip_reason:""},
  sources:[]
};
