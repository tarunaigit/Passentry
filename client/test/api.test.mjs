import assert from "node:assert/strict";
import test from "node:test";
import { apiFetch } from "../src/api/client.js";

function requests(t) {
  const queue = [];
  t.mock.method(globalThis, "fetch", (_, { signal, cache }) => {
    assert.equal(cache, "no-store");
    return new Promise((resolve, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason));
      queue.push({ signal, finish: (value) => resolve(Response.json(value)) });
    });
  });
  return queue;
}

test("concurrent reads share one request and cancel independently", async (t) => {
  const queue = requests(t);
  const a = new AbortController();
  const b = new AbortController();
  const first = apiFetch("/api/events", { signal: a.signal });
  const second = apiFetch("/api/events", { signal: b.signal });
  assert.equal(queue.length, 1);
  a.abort();
  await assert.rejects(first, { name: "AbortError" });
  assert.equal(queue[0].signal.aborted, false);
  queue[0].finish("current");
  assert.equal(await second, "current");

  const next = apiFetch("/api/events", { signal: b.signal });
  b.abort();
  await assert.rejects(next, { name: "AbortError" });
  assert.equal(queue[1].signal.aborted, true);
});

test("reads cannot cross a mutation or reuse a settled result", async (t) => {
  const queue = requests(t);
  const before = apiFetch("/api/events");
  const write = apiFetch("/api/events", { method: "POST" });
  const during = apiFetch("/api/events");
  queue[1].finish("saved");
  await write;
  const after = apiFetch("/api/events");
  assert.equal(queue.length, 4);
  queue[0].finish("old");
  queue[2].finish("pending");
  queue[3].finish("new");
  assert.deepEqual(await Promise.all([before, during, after]), [
    "old",
    "pending",
    "new",
  ]);
  const latest = apiFetch("/api/events");
  queue[4].finish("fresh");
  assert.equal(await latest, "fresh");
});
