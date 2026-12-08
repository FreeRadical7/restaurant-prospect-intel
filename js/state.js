// Mutable state shared across modules. ES module bindings are read-only to importers, so it lives on one object.
import { fail } from "./util.js";

export const state = {
  busy: false,
  ctl: null,          // AbortController for the running lookup
  currentTab: (() => { try { return localStorage.getItem("rpi-tab") || "pitch"; } catch { return "pitch"; } })(),
  lastUrl: "",        // address the browser actually landed on (after redirects)
  lastNav: "",        // what the browser reported right after opening the page (often includes its links)
};

// Pages that failed to load during the current lookup.
export const loadFailures = [];

// Stop a running lookup when the user pressed Stop; callers' catch blocks look for code "cancelled".
export const throwIfCancelled = () => { if (state.ctl.signal.aborted) throw fail("cancelled"); };
