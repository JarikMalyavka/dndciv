"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

test("late visibility events cannot revive a page after pagehide", async () => {
  const events = {};
  const requests = [];
  const document = {visibilityState:"visible", addEventListener:(name, fn) => { events[name] = fn; }};
  const context = {
    document, crypto:{randomUUID:() => "test-tab-123"}, AbortController, Blob,
    window:{addEventListener:(name, fn) => { events[name] = fn; }},
    navigator:{sendBeacon:(url, body) => { requests.push({url, body}); return true; }},
    fetch:async (url, options) => {
      requests.push({url, options});
      if (url.endsWith("config")) return {ok:true, json:async () => ({token:"test-token"})};
      return {ok:true, body:{getReader:() => ({read:() => new Promise(() => {})})}};
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../scripts/lifecycle.js"),"utf8"), context);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(requests.some(request => request.url.endsWith("lease")));
  events.pagehide();
  assert.ok(requests.at(-1).url.endsWith("close"));
  const count = requests.length;
  document.visibilityState = "hidden";
  events.visibilitychange();
  assert.equal(requests.length, count);
});
