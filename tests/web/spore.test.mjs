// tests/web/spore.test.mjs
// The Spore reader (web/lib/spore.js), run in Node as a browser runs it,
// against vectors/spore-v1.json, which Living Society's own code wrote
// (tests/web/make-spore-vectors.mjs). And what decisions 0028 and 0029 ask
// of a world: it uses an offered Spore for that visit only and keeps
// nothing, so the reader must touch no storage, no network and no state of
// its own, and the World Map must offer it only when the visitor asks.
// Run with `node --test tests/web/`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const source = read("web/lib/spore.js");
const vectors = JSON.parse(read("vectors/spore-v1.json"));

// Every way a page could keep or send something. In the reader's context
// each of these is a trap: touching one, even to see if it is there, is
// recorded, and the tests below fail if anything was.
const KEEPERS = ["localStorage", "sessionStorage", "indexedDB", "caches", "fetch",
  "XMLHttpRequest", "WebSocket", "EventSource", "navigator", "document", "location",
  "history", "BroadcastChannel", "postMessage", "opener", "parent", "top", "Image",
  "Worker", "SharedWorker", "setTimeout", "setInterval", "queueMicrotask", "console"];
function reader() {
  const touched = [];
  const sandbox = { atob, JSON, Math, Number, String, Array, Object, Error };
  for (const name of KEEPERS) {
    Object.defineProperty(sandbox, name, { get() { touched.push(name); return undefined; } });
  }
  const context = vm.createContext(sandbox);
  const Spore = vm.runInContext(source + "\n;OpenWorldsSpore", context);
  return { Spore, touched };
}

test("reads every Spore Living Society wrote as Living Society reads it", () => {
  const { Spore } = reader();
  assert.ok(vectors.valid.length >= 12);
  for (const v of vectors.valid) {
    const s = Spore.decode(v.code);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), v.decoded, v.name);
    assert.equal(Spore.meet(s).density, v.density, v.name + ": density");
    assert.equal(Spore.meet(s).explore, v.explore, v.name + ": explore");
  }
});

test("refuses what Living Society refuses", () => {
  const { Spore } = reader();
  assert.ok(vectors.invalid.length >= 9);
  for (const v of vectors.invalid) {
    assert.equal(v.rejected, true, v.name + ": Living Society refuses it");
    assert.throws(() => Spore.decode(v.code), Error, v.name);
  }
  assert.throws(() => Spore.decode(undefined), Error);
  assert.throws(() => Spore.decode(null), Error);
});

test("a code of exactly the longest length is read, one more is refused", () => {
  const { Spore } = reader();
  // A Spore written as JSON, padded with a field Living Society ignores.
  const padded = JSON.stringify({ v: 1, s: 2, a: 50, u: 0, e: 30, gs: 25, nt: 55, np: 35, g: Array(9).fill(25), pad: "" });
  const exact = padded.replace('"pad":""', '"pad":"' + "p".repeat(Spore.MAX - padded.length) + '"');
  assert.equal(exact.length, Spore.MAX);
  assert.equal(Spore.decode(exact).sessions, 2);
  const over = exact.replace('"pad":"', '"pad":"p');
  assert.equal(over.length, Spore.MAX + 1);
  assert.throws(() => Spore.decode(over), Error);
});

test("keeps nothing: no storage, no network, no page, no timers", () => {
  const { Spore, touched } = reader();
  for (const v of vectors.valid) Spore.meet(Spore.decode(v.code));
  for (const v of vectors.invalid) { try { Spore.decode(v.code); } catch (_e) { /* refused */ } }
  assert.deepEqual(touched, []);
});

test("remembers nothing between calls, and hands out nothing that can be changed", () => {
  const { Spore } = reader();
  const [a, b] = vectors.valid;
  const first = Spore.decode(a.code);
  Spore.decode(b.code);
  assert.deepEqual(JSON.parse(JSON.stringify(Spore.decode(a.code))), JSON.parse(JSON.stringify(first)));
  assert.ok(Object.isFrozen(Spore) && Object.isFrozen(first) && Object.isFrozen(first.conductance));
  assert.ok(Object.isFrozen(Spore.meet(first)));
  // No state of its own: at the top of the reader, and inside its one
  // closure, only constants (a function's own locals are indented deeper).
  assert.doesNotMatch(source, /^ {0,2}(let|var)\s/m);
});

test("the World Map offers it only on the visitor's word, and forgets it", () => {
  const page = read("web/map/index.html");
  // The reader is loaded, and the only way in is the field the visitor pastes into.
  assert.match(page, /<script src="\.\.\/lib\/spore\.js"><\/script>/);
  const field = page.match(/<textarea[^>]*id="spore-code"[^>]*>/);
  assert.ok(field, "the paste field");
  for (const attr of ['autocomplete="off"', 'spellcheck="false"']) assert.ok(field[0].includes(attr), attr);
  // Never from the address, so it isn't in a server's logs or the history.
  assert.doesNotMatch(page, /searchParams\.get\(["']spore/i);
  assert.doesNotMatch(page, /location\.(hash|search)[^;]*spore/i);
  // Nothing kept or sent, by the page itself, anywhere.
  for (const k of ["localStorage", "sessionStorage", "indexedDB", "document.cookie", "sendBeacon", "WebSocket", "postMessage", "caches"]) {
    assert.ok(!page.includes(k), "the map page uses " + k);
  }
  // Leaving the page forgets it, back-and-forward cache included.
  assert.match(page, /addEventListener\("pagehide"/);
});
