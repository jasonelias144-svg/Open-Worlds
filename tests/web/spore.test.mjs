// tests/web/spore.test.mjs
// The Spore reader (web/lib/spore.js) and the World Map's use of it.
//
// What decisions 0028 and 0029 ask of a world: it reads a Spore only when
// the visitor offers it, uses it for that visit only, and keeps nothing. So:
//   1. the reader reads every case in vectors/spore-v1.json as Living
//      Society's own decodeSpore did, read or refused (some of the cases
//      its encoder wrote, the rest were written by hand;
//      tests/web/make-spore-vectors.mjs);
//   2. the reader, run in a sandbox where the 30 names listed in KEEPERS and
//      the page's two (window, document) are traps, touches none of them,
//      leaves nothing behind in the sandbox or on its built-ins, hands out
//      only frozen functions, and declares in its closure only its six names
//      (as read from its declaration lines);
//   3. the map's own Spore code, cut from the page and run in a sandbox with
//      a strict stand-in page, does what the page says (use, forget, leave),
//      touches no trap and no property it has no business with, and declares
//      only its own five names; outside it, nothing on the page names the
//      field or the reader, or listens to the field. (The rest of the page
//      is otherwise left to review.)
// Run with `node --test tests/web/`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const source = read("web/lib/spore.js");
const vectors = JSON.parse(read("vectors/spore-v1.json"));
const page = read("web/map/index.html");

// Every name through which a script could keep or send something, look
// at the page, or leave something for later. In each sandbox below these
// are traps: touching one, even to see whether it is there, is recorded.
const KEEPERS = ["localStorage", "sessionStorage", "indexedDB", "caches", "cookieStore",
  "fetch", "XMLHttpRequest", "WebSocket", "EventSource", "navigator", "Image", "Worker",
  "SharedWorker", "BroadcastChannel", "postMessage", "location", "history", "opener",
  "parent", "top", "self", "frames", "name", "setTimeout", "setInterval",
  "requestAnimationFrame", "queueMicrotask", "console", "alert", "open"];

// Each sandbox has its own built-ins (Math, JSON, Object, String and the
// rest); only atob is handed in from outside.
function sandbox(extra) {
  const touched = [];
  const box = { atob, ...extra };
  for (const name of KEEPERS) {
    Object.defineProperty(box, name, {
      get() { touched.push(name); return undefined; },
      set() { touched.push(name + " (set)"); },
    });
  }
  const context = vm.createContext(box);
  // Its own names, and those of the built-ins a script could hang things on.
  const BUILTINS = "[globalThis, Math, JSON, Object, Object.prototype, String.prototype, Array.prototype, Function.prototype, Number.prototype, Error.prototype]";
  const names = () => JSON.stringify(vm.runInContext(BUILTINS, context).map(o => Object.getOwnPropertyNames(o).sort()));
  return { context, touched, names };
}
// An error thrown in a sandbox is that sandbox's Error, not this file's.
const refused = e => e instanceof Object || typeof e === "object";

// The reader runs with no page at all: window and document are traps too.
const PAGE = ["window", "document"];
function reader() {
  const s = sandbox({});
  for (const name of PAGE) {
    Object.defineProperty(s.context, name, { get() { s.touched.push(name); return undefined; } });
  }
  const Spore = vm.runInContext(source + "\n;OpenWorldsSpore", s.context);
  return { Spore, ...s };
}

test("reads every case as Living Society's own decoder did, read or refused", () => {
  const { Spore } = reader();
  assert.equal(Spore.MAX, 1024);
  assert.equal(vectors.limit, Spore.MAX);
  assert.ok(vectors.valid.length >= 30, "the cases read");
  assert.ok(vectors.invalid.length >= 15, "the cases refused");
  for (const v of vectors.valid) {
    const s = Spore.decode(v.code);
    // Field for field, and -0 apart from 0.
    for (const [k, want] of Object.entries(v.decoded)) {
      if (Array.isArray(want)) want.forEach((w, i) => assert.ok(Object.is(s[k][i], w), v.name + ": " + k + "[" + i + "]"));
      else assert.ok(Object.is(s[k], want), v.name + ": " + k + " is " + s[k] + ", not " + want);
    }
    assert.deepEqual(Object.keys(s).sort(), Object.keys(v.decoded).sort(), v.name + ": fields");
    assert.equal(Spore.meet(s).density, v.density, v.name + ": density");
    assert.equal(Spore.meet(s).explore, v.explore, v.name + ": explore");
  }
  for (const v of vectors.invalid) {
    assert.equal(v.rejected, true, v.name);
    assert.throws(() => Spore.decode(v.code), refused, v.name);
  }
  for (const bad of [undefined, null, 0, false, {}, []]) assert.throws(() => Spore.decode(bad), refused);
});

test("the vectors check both sides of the length limit with codes that are otherwise valid", () => {
  const by = name => vectors.valid.concat(vectors.invalid).find(v => v.name === name);
  const exact = by("exactly 1,024 characters"), over = by("1,025 characters, otherwise valid");
  assert.equal(exact.code.length, 1024);
  assert.ok(!exact.rejected);
  assert.equal(over.code.length, 1025);
  assert.equal(over.rejected, true);
  // Spaces around a code don't count, as Living Society trims first.
  const spaced = by("1,024 characters with spaces around it");
  assert.ok(spaced.code.length > 1024 && !spaced.rejected);
});

test("the reader keeps nothing: no trap touched, nothing left in its sandbox", () => {
  const { Spore, touched, names } = reader();
  const before = names();
  for (const v of vectors.valid) Spore.meet(Spore.decode(v.code));
  for (const v of vectors.invalid) { try { Spore.decode(v.code); } catch (_e) { /* refused */ } }
  assert.deepEqual(touched, []);
  assert.deepEqual(names(), before);
  // Nothing remembered between calls, and nothing handed out that can be changed.
  const [a, b] = vectors.valid;
  const first = Spore.decode(a.code);
  Spore.decode(b.code);
  assert.deepEqual(JSON.parse(JSON.stringify(Spore.decode(a.code))), JSON.parse(JSON.stringify(first)));
  assert.ok(Object.isFrozen(Spore) && Object.isFrozen(first) && Object.isFrozen(first.conductance));
  assert.ok(Object.isFrozen(Spore.meet(first)));
  assert.ok(Object.isFrozen(Spore.decode) && Object.isFrozen(Spore.meet), "the functions are frozen");
  // Its closure declares only what it needs, one name a line: no list or
  // object to keep things in.
  const lines = source.split("\n").filter(l => /^ {2}(?:const|let|var|function|class)\b/.test(l));
  const declared = lines.map(l => l.match(/^ {2}(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/)).map(m => m && m[1]).sort();
  assert.deepEqual(declared, ["MAX", "VERSION", "VOICES", "clamp", "decode", "meet"]);
  for (const l of lines) {
    assert.doesNotMatch(l, /^ {2}(?:const|let|var)\s*[[{]/, "no destructuring: " + l);
    assert.doesNotMatch(l, /,\s*[A-Za-z_$][\w$]*\s*=(?![=>])/, "one name a line: " + l);
  }
});

// ---- The World Map's own Spore code.
const START = "  // ---- A Spore the visitor offers", END = "  function notice(";
const blockAt = page.indexOf(START), blockEnd = page.indexOf(END);
const block = page.slice(blockAt, blockEnd);
const rest = page.slice(0, blockAt) + page.slice(blockEnd);

// A stand-in page in which every object the block may touch records any
// property outside a short list of the ones it has business with.
function fakePage() {
  const listeners = {};
  const asked = [];
  const strict = (name, obj, allowed) => new Proxy(obj, {
    get(t, k) { if (typeof k === "string" && !allowed.includes(k)) asked.push(name + "." + k); return t[k]; },
    set(t, k, v) { if (typeof k === "string" && !allowed.includes(k)) asked.push(name + "." + k + " (set)"); t[k] = v; return true; },
    has(t, k) { if (typeof k === "string" && !allowed.includes(k)) asked.push(name + " has " + k); return k in t; },
    deleteProperty(t, k) { if (typeof k === "string" && !allowed.includes(k)) asked.push("delete " + name + "." + k); return delete t[k]; },
    defineProperty(t, k, d) { asked.push("define " + name + "." + String(k)); return Reflect.defineProperty(t, k, d); },
  });
  const plain = {}; // what the tests read, outside the proxies
  const el = (id, allowed) => {
    const raw = { value: "", textContent: "", className: "", handlers: {},
      addEventListener(type, fn) { raw.handlers[type] = fn; } };
    plain[id] = raw;
    return strict("#" + id, raw, allowed);
  };
  const els = {
    "spore-code": el("spore-code", ["value"]),
    "spore-use": el("spore-use", ["addEventListener"]),
    "spore-forget": el("spore-forget", ["addEventListener"]),
    "spore-status": el("spore-status", ["textContent", "className"]),
  };
  const rawDetails = [1, 2, 3, 4].map(() => ({ open: false, dataset: {} }));
  const details = rawDetails.map((d, i) => strict("details" + i,
    { get open() { return d.open; }, set open(v) { d.open = v; },
      dataset: strict("details" + i + ".dataset", d.dataset, ["openedForVisit"]) }, ["open", "dataset"]));
  const rawBody = { dataset: {} };
  const body = strict("body", { dataset: strict("body.dataset", rawBody.dataset, ["density"]) }, ["dataset"]);
  const document = strict("document", { body,
    querySelectorAll(sel) { assert.equal(sel, "#ur details, #cards details"); return details; } },
    ["body", "querySelectorAll"]);
  const window = strict("window", { addEventListener(type, fn) { listeners[type] = fn; } }, ["addEventListener"]);
  const $ = id => { if (!(id in els)) asked.push("$(" + id + ")"); return els[id]; };
  return { els: plain, details: rawDetails, body: rawBody, listeners, asked, document, window, $ };
}

function runBlock() {
  const fake = fakePage();
  const { Spore } = reader();
  const s = sandbox({ document: fake.document, window: fake.window, $: fake.$, OpenWorldsSpore: Spore });
  const before = s.names();
  const api = vm.runInContext("(function () {\n" + block + "\nreturn { state: () => visit };\n})()", s.context);
  return { fake, s, before, api };
}
const code = name => vectors.valid.find(v => v.name.startsWith(name)).code;
// What the stand-in page holds after a step: the lists' marks are empty,
// the body holds a reading depth or nothing, and the four elements hold
// only what they show.
function holdsOnly(fake) {
  for (const d of fake.details) for (const v of Object.values(d.dataset)) assert.equal(v, "", "a list's mark holds nothing");
  assert.deepEqual(Object.keys(fake.body.dataset).filter(k => k !== "density"), []);
  assert.ok([undefined, "concise", "balanced", "deep"].includes(fake.body.dataset.density));
  for (const [id, e] of Object.entries(fake.els)) {
    assert.deepEqual(Object.keys(e).sort(), ["addEventListener", "className", "handlers", "textContent", "value"], id);
    assert.ok(["", "status", "status bad"].includes(e.className), id);
    if (id !== "spore-code") assert.equal(e.value, "", id);
  }
}

test("the map's Spore code is cut whole from the page, and declares only its own names", () => {
  assert.ok(blockAt > 0 && blockEnd > blockAt, "both markers are on the page");
  assert.match(block, /let visit = null;/);
  assert.match(block, /addEventListener\("pagehide"/);
  const lines = block.split("\n").filter(l => /^ {2}(?:const|let|var|function|class)\b/.test(l));
  const declared = lines.map(l => l.match(/^ {2}(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/)).map(m => m && m[1]).sort();
  assert.deepEqual(declared, ["READS", "applyVisit", "forgetSpore", "sporeStatus", "visit"]);
  for (const l of lines) {
    assert.doesNotMatch(l, /^ {2}(?:const|let|var)\s*[[{]/, "no destructuring: " + l);
    assert.doesNotMatch(l, /,\s*[A-Za-z_$][\w$]*\s*=(?![=>])/, "one name a line: " + l);
  }
});

test("Use reads the field once, clears it, and changes only how much the cards show", () => {
  const { fake, s, before, api } = runBlock();
  const { els, body, details } = fake;
  els["spore-code"].value = code("concise reader");
  els["spore-use"].handlers.click();
  assert.equal(body.dataset.density, "concise");
  assert.equal(els["spore-code"].value, "", "the field is cleared once read");
  assert.match(els["spore-status"].textContent, /concisely/);
  assert.ok(!els["spore-status"].textContent.includes(code("concise reader").slice(0, 12)), "the status never shows the code");
  // (Compared as JSON: the object comes from the sandbox's own Object.)
  assert.equal(JSON.stringify(api.state()), '{"density":"concise"}', "only the density is held");
  assert.ok(details.every(d => !d.open));
  holdsOnly(fake);
  // Deep opens the checks; Forget closes only what it opened.
  details[0].open = true; // opened by the visitor
  els["spore-code"].value = code("deep reader");
  els["spore-use"].handlers.click();
  assert.equal(body.dataset.density, "deep");
  assert.ok(details.every(d => d.open));
  holdsOnly(fake);
  els["spore-forget"].handlers.click();
  assert.equal(body.dataset.density, undefined);
  assert.equal(api.state(), null);
  assert.deepEqual(details.map(d => d.open), [true, false, false, false]);
  assert.match(els["spore-status"].textContent, /Forgotten/);
  // A balanced Spore, as every new Living Society visitor's reads: the page
  // as it is for everyone, said so, with nothing opened.
  els["spore-code"].value = code("baseline");
  els["spore-use"].handlers.click();
  assert.equal(body.dataset.density, "balanced");
  assert.equal(els["spore-code"].value, "");
  assert.match(els["spore-status"].textContent, /^Read for this visit: you read at a middle pace, so the cards are shown as they are for everyone\./);
  assert.deepEqual(details.map(d => d.open), [true, false, false, false]);
  holdsOnly(fake);
  assert.deepEqual(s.touched, []);
  assert.deepEqual(fake.asked, []);
  assert.deepEqual(s.names(), before);
});

test("a code it can't read changes nothing but forgetting, and says what to do", () => {
  const { fake, s, api } = runBlock();
  const { els, body } = fake;
  els["spore-code"].value = code("deep reader");
  els["spore-use"].handlers.click();
  for (const bad of ["not a spore at all", "{\"v\":2,\"g\":[]}", "  ", { toString() { throw new Error("raw engine text"); } }]) {
    els["spore-code"].value = bad;
    els["spore-use"].handlers.click();
    assert.equal(api.state(), null);
    assert.equal(body.dataset.density, undefined);
    assert.equal(els["spore-code"].value, "");
    assert.equal(els["spore-status"].className, "status bad");
    assert.match(els["spore-status"].textContent, /^That isn't a Spore this map can read, so the map is shown as it is for everyone/);
    assert.doesNotMatch(els["spore-status"].textContent, /raw engine text|primitive|Unexpected/);
    holdsOnly(fake);
  }
  assert.deepEqual(s.touched, []);
  assert.deepEqual(fake.asked, []);
});

test("leaving the page forgets it", () => {
  const { fake, s, api } = runBlock();
  const { els, body, listeners } = fake;
  els["spore-code"].value = code("deep reader");
  els["spore-use"].handlers.click();
  els["spore-code"].value = "something typed after";
  assert.equal(typeof listeners.pagehide, "function");
  listeners.pagehide({ persisted: true });
  assert.equal(api.state(), null);
  assert.equal(body.dataset.density, undefined);
  assert.equal(els["spore-code"].value, "");
  assert.equal(els["spore-status"].textContent, "");
  holdsOnly(fake);
  assert.deepEqual(s.touched, []);
  assert.deepEqual(fake.asked, []);
});

test("nothing else on the page names the Spore's field or the reader, or listens to the field", () => {
  // Outside the cut block, the field's id appears only in its label and the
  // field itself, and the reader and the other controls not at all.
  assert.equal(rest.split("spore-code").length - 1, 2);
  for (const id of ["OpenWorldsSpore", "spore-use", "spore-forget", "spore-status"]) {
    const n = rest.split(id).length - 1;
    assert.ok(id === "OpenWorldsSpore" ? n === 0 : n === 1, id + " appears " + n + " times outside the block");
  }
  assert.match(page, /<script src="\.\.\/lib\/spore\.js"><\/script>/);
  const field = page.match(/<textarea[^>]*id="spore-code"[^>]*>/);
  for (const attr of ['autocomplete="off"', 'spellcheck="false"', 'autocorrect="off"']) assert.ok(field[0].includes(attr), attr);
  assert.doesNotMatch(field[0], /maxlength/, "a cut paste would read differently from Living Society");
  // Never from the address, never Living Society's own storage, and no way
  // of keeping or sending anywhere on the page. (The page's fetch reads the
  // garden's vectors; it is outside the block, which can't reach it.)
  for (const k of ["open_project_living_society", "localStorage", "sessionStorage", "indexedDB",
    "document.cookie", "sendBeacon", "WebSocket", "postMessage", "caches", "history.", "new Image",
    "window.name", "searchParams", "location.hash", "location.search"]) {
    assert.ok(!page.includes(k), "the map page uses " + k);
  }
  assert.doesNotMatch(page, /\.name\s*=(?!=)/);
  // Nor any way round the names: no other field, no building the id from
  // parts, no other way to find the field, no listening for what is typed.
  assert.equal(rest.split("<textarea").length - 1, 1, "one field, the Spore's own");
  for (const k of ['"spore-"', "'spore-'", "#spore", "getElementsBy", ".forms", "activeElement",
    "querySelector(\"textarea", "elements[", "oninput", "onchange", "onpaste", "onkey"]) {
    assert.ok(!rest.includes(k), "outside the block, the page uses " + k);
  }
  // Every listener outside the block is one of the map's own three, on a
  // house or the picker: none on the window, the document or the field, and
  // none that could hear what is typed or pasted.
  const listeners = [...rest.matchAll(/([\w$]+)\.addEventListener\(\s*"(\w+)"/g)].map(m => m[1] + " " + m[2]).sort();
  assert.deepEqual(listeners, ["house click", "house keydown", "pick click"]);
  assert.equal(rest.split("addEventListener").length - 1, listeners.length, "no listener added any other way");
  assert.doesNotMatch(rest, /\.on[a-z]+\s*=(?!=)/, "no on… handlers");
  // The page's one fetch reads the vectors it names, inside fetchJson.
  assert.equal(rest.split("fetch(").length - 1, 1, "one fetch");
  assert.match(rest, /async function fetchJson\(path\) \{\n\s*const r = await fetch\(path, \{ credentials: "omit", referrerPolicy: "no-referrer" \}\);/);
  assert.ok([...rest.matchAll(/fetchJson\(([^)]*)\)/g)].map(m => m[1]).filter(a => a !== "path").every(a => /^SOURCES\.(log|head|hosted)$/.test(a)), "fetchJson reads only SOURCES");
});
