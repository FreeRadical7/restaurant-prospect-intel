// Search history (this browser only) and the "Recent:" chips under the search bar.
import { $ } from "./util.js";
import { render } from "./render/summary.js";

const store = {
  get(){ try { return JSON.parse(localStorage.getItem("rpi-history") || "[]"); } catch { return []; } },
  put(l){ try { localStorage.setItem("rpi-history", JSON.stringify(l.slice(0,10))); } catch {} }
};
export function renderRecent(){
  const list = store.get(), el = $("#recent");
  el.hidden = !list.length; el.textContent = "";
  if (!list.length) return;
  const s = document.createElement("span"); s.textContent = "Recent:"; el.append(s);
  list.forEach(it => { const b = document.createElement("button"); b.type = "button"; b.textContent = it.restaurant?.name || it.query; b.onclick = () => render(it); el.append(b); });
}
export function remember(r){ const l = store.get().filter(x => x.query.toLowerCase() !== r.query.toLowerCase()); l.unshift(r); store.put(l); renderRecent(); }
