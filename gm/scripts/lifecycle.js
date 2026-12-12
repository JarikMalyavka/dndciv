/* The streaming lease survives normal background-timer throttling. */
(() => {
  "use strict";
  const tab = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  let token;
  let sequence = 0;
  let stopped = false;
  let leaseController;

  function payload() {
    return JSON.stringify({token, tab, sequence: ++sequence, visible: document.visibilityState !== "hidden"});
  }

  function send(action, keepalive = false) {
    if (!token || (stopped && action !== "close")) return;
    const body = payload();
    const url = `/__lifecycle/${action}`;
    if (keepalive && navigator.sendBeacon) {
      try {
        if (navigator.sendBeacon(url, new Blob([body], {type: "text/plain"}))) return;
      } catch (_) { /* Fetch also supports navigation-safe delivery. */ }
    }
    fetch(url, {method: "POST", body, headers: {"Content-Type": "text/plain"}, credentials: "same-origin", keepalive}).catch(() => {});
  }

  async function openLease() {
    if (!token || stopped || leaseController) return;
    const controller = new AbortController();
    leaseController = controller;
    try {
      const response = await fetch("/__lifecycle/lease", {
        method: "POST", body: payload(), headers: {"Content-Type": "text/plain"}, credentials: "same-origin", cache: "no-store", signal: controller.signal
      });
      if (!response.ok || !response.body) return;
      const reader = response.body.getReader();
      while (!stopped && !(await reader.read()).done) {}
    } catch (_) {
      // The next pageshow opens a fresh lease; static hosting has no lifecycle route.
    } finally {
      if (leaseController === controller) leaseController = undefined;
    }
  }

  fetch("/__lifecycle/config", {credentials: "same-origin", cache: "no-store"})
    .then(response => response.ok ? response.json() : Promise.reject(new Error("not a launcher")))
    .then(config => {
      if (typeof config.token !== "string" || !config.token) return;
      token = config.token;
      openLease();
    })
    .catch(() => {}); // Ordinary static hosting has no launcher lifecycle.

  document.addEventListener("visibilitychange", () => send("heartbeat"));
  window.addEventListener("pageshow", () => { stopped = false; openLease(); });
  window.addEventListener("pagehide", () => {
    stopped = true;
    leaseController?.abort();
    send("close", true);
  });
})();
