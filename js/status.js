// Progress, errors and the busy state.
// One live line ("Checking DoorDash…") with the full step list folded away; messages sit below it and survive redraws.
import { $, esc } from "./util.js";
import { state, loadFailures } from "./state.js";

export const statusEl = $("#status");
let steps = [], stepsOpen = false;
export function statusParts(){
  if (!statusEl.querySelector("#prog")) statusEl.innerHTML = `<div id="prog"></div><div id="notes"></div>`;
  return {prog: statusEl.querySelector("#prog"), notes: statusEl.querySelector("#notes")};
}
statusEl.addEventListener("toggle", e => { if (e.target.classList?.contains("steps")) stepsOpen = e.target.open; }, true);
function draw(){
  statusEl.hidden = false;
  const {prog} = statusParts();
  if (!steps.length) { prog.innerHTML = ""; return; }
  const cur = steps.filter(x => x.s === "live").pop() || steps[steps.length - 1];
  const done = steps.filter(x => x.s === "done").length;
  prog.innerHTML = `<div class="progress ${state.busy ? "running" : ""}">
    <div class="pbar"><span class="spin" aria-hidden="true"></span><span class="now" aria-live="polite">${esc(cur.t)}</span><span class="count">${state.busy ? `${done} of ${steps.length} steps` : "Done"}</span></div>
    <details class="steps" ${stepsOpen ? "open" : ""}><summary>All steps</summary><ol>${steps.map(x => `<li class="${x.s}">${esc(x.t)}</li>`).join("")}</ol></details>
  </div>`;
}
export function setSteps(l){ steps = l.map(t => ({t, s: ""})); statusParts().notes.innerHTML = ""; draw(); }
export function step(i,s,t){ if(steps[i]){ steps[i].s=s; if(t) steps[i].t=t; } draw(); }
export function addStep(t){ steps.push({t,s:"live"}); draw(); return steps.length-1; }
export function showError(m){ statusEl.hidden = false; statusParts().notes.insertAdjacentHTML("beforeend", `<div class="notice err">${esc(m)}</div>`); }

export function setBusy(on){ state.busy = on; $("#go").textContent = on ? "Stop" : "Look up"; $("#go").classList.toggle("stop", on); if (steps.length) draw(); }

// After a search: which pages didn't load, why, and what (if anything) to do about it.
export function showLoadReport(){
  if (!loadFailures.length) return;
  const byKind = {};
  for (const f of loadFailures) (byKind[f.kind] ||= new Map()).set(f.host, f.text);
  const advice = {
    permission: "The Claude browser asks before it opens a new website. When the app asks, allow the site (or allow all sites for this page), then search again.",
    timeout: "These sites were slow to respond. The tool tried each one twice; searching again later may work.",
    missing: "These were page addresses that don't exist (often a guessed /about or /contact page). Nothing is missing because of them.",
    file: "These were file downloads such as PDF menus, which the browser can't show as a page.",
    browser: "The Claude browser disconnected partway through. Keep this page open in the Claude desktop app and search again.",
    other: "",
  };
  const parts = Object.entries(byKind).map(([kind, hosts]) => {
    const list = [...hosts.entries()].map(([h, t]) => kind === "other" ? `${h} (${t})` : h).join(", ");
    return `<li><b>${esc(list)}</b>${kind === "other" ? "" : `: ${esc([...hosts.values()][0])}.`} ${esc(advice[kind] || "")}</li>`;
  }).join("");
  statusEl.hidden = false;
  statusParts().notes.insertAdjacentHTML("beforeend", `<details class="notice loadreport"><summary>${loadFailures.length} page${loadFailures.length === 1 ? "" : "s"} didn't load: see why</summary><ul>${parts}</ul></details>`);
}
