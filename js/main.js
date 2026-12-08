// Entry point: wire up the search form, show recent lookups, and render the fictional example.
// host.js stands in for the Claude desktop app when the page runs in the local app.
import "./host.js";
import { renderRecent } from "./store.js";
import { render } from "./render/summary.js";
import { initSearch } from "./research.js";
import { EXAMPLE } from "./example.js";

initSearch();
renderRecent();
render(EXAMPLE);
