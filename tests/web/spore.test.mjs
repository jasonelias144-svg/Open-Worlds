// tests/web/spore.test.mjs
// The Spore reader (web/lib/spore.js) and the World Map's use of it.
//
// What decisions 0028 and 0029 ask of a world: it reads a Spore only when
// the visitor offers it, uses it for that visit only, and keeps nothing. So:
//   1. the reader reads every case in vectors/spore-v1.json as Living
//      Society's own decodeSpore did, read or refused (some of the cases
//      its encoder wrote, the rest were written by hand;
//      tests/web/make-spore-vectors.mjs);
//   2. the reader, run in a sandbox where the 32 names listed in KEEPERS and
//      the page's two (window, document) are traps, and where every name it
//      looks up bare beyond the built-ins and atob is recorded, touches none
//      of them, leaves no new name or property behind on the sandbox, the
//      built-ins listed in BUILTINS or this file's own (HERE), hands out only
//      frozen functions and plain, frozen results, and keeps, in the
//      variables its functions hold as V8 lists them, only its own names;
//   3. the map's own Spore code, cut from the page and run in strict mode in
//      the same kind of sandbox with a strict stand-in page (its functions and
//      list frozen), its handlers called as a browser calls them, does what
//      the page says (use,
//      forget, leave), touches no trap and no property it has no business
//      with, looks up no bare name but the built-ins and what it is handed,
//      adds no listener of its own, leaves nothing on the stand-in page, the
//      reader's sandbox or this file's global and built-ins, freezes its own words,
//      functions and listeners, and keeps, as V8 lists it, only its five
//      names; outside it, the page's script, its comments taken out by a pass
//      that knows strings, doesn't spell the Spore, the field or the reader in
//      any of the ways listed, and listens only on its houses and pickers.
// The reader and the block are also checked as text: one name to each
// top-level declaration, each a const (the block's visit a let), no template or regular expression, no / but the reader's
// divisions by 100, and no globalThis. What is checked is listed in each
// test. These checks are meant to catch ordinary mistakes. Code written to
// get round them (a name the rest of the page computes as it runs, a regular
// expression placed where the scanner reads a division in the rest of the
// page, or a way of keeping something none of these looks for) is left to
// review.
// Run with `node --test tests/web/`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { Session } from "node:inspector/promises";

const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const source = read("web/lib/spore.js");
const vectors = JSON.parse(read("vectors/spore-v1.json"));
const page = read("web/map/index.html");

// The code of a script with its comments, strings and regular expressions
// taken out (strings left as "", a regular expression as /r/), so that
// brackets and commas can be counted. A regular expression is told from a
// division by what comes before it. It also says which kinds of literal it
// met, so that a test can refuse code it can't read reliably.
function scan(src, { keep = false } = {}) {
  let out = "", i = 0;
  const met = { template: false, regex: false };
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === "/" && d === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && d === "*") { const j = src.indexOf("*/", i + 2); i = j < 0 ? src.length : j + 2; out += " "; continue; }
    if (c === '"' || c === "'" || c === "`") {
      if (c === "`") met.template = true;
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === "\\" ? 2 : 1;
      out += keep ? src.slice(i, j + 1) : '""'; i = j + 1; continue;
    }
    if (c === "/" && /(^|[(,=:[!&|?{};+\-*%<>~^]|\b(?:return|typeof|case|do|else|in|of|new|delete|void|throw))\s*$/.test(out)) {
      met.regex = true;
      let j = i + 1, inClass = false;
      while (j < src.length && (inClass || src[j] !== "/") && src[j] !== "\n") {
        if (src[j] === "\\") j++;
        else if (src[j] === "[") inClass = true;
        else if (src[j] === "]") inClass = false;
        j++;
      }
      j++;
      while (/[a-z]/.test(src[j] || "")) j++;
      out += keep ? src.slice(i, j) : "/r/"; i = j; continue;
    }
    out += c; i++;
  }
  return { code: out, met };
}
const codeOnly = src => scan(src).code;
// A script with only its comments taken out: strings and regular
// expressions are kept as written, and a // or /* inside one is left alone.
const withoutComments = src => scan(src, { keep: true }).code;
// Code the declaration check reads must hold no template or regular
// expression, which it would have to trust a simple scanner with.
function plainCode(src, what) {
  const { code, met } = scan(src);
  assert.ok(!met.template && !met.regex, what + " holds a template literal or a regular expression, which the declaration check can't read");
  // A regular expression after ) reads to the scanner as a division, so
  // every / left must be one: the reader divides only by 100.
  assert.deepEqual(code.match(/\/(?! 100\b)/g) || [], [], what + " holds a / that isn't a division by 100");
  // And no name for the global object: names are recorded only when they
  // are looked up bare.
  assert.doesNotMatch(code, /(?<![\w$.])globalThis(?![\w$])/, what + " names globalThis");
}
// The declarations at the top level of some code: each const, let, var,
// function or class at bracket depth 0, with its name, and whether it
// declares more than one name (a comma at its own depth) or destructures.
function topDeclarations(code) {
  const found = [];
  let depth = 0;
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if ("([{".includes(c)) { depth++; continue; }
    if (")]}".includes(c)) { depth--; continue; }
    if (depth !== 0 || /[\w$.]/.test(code[i - 1] || "")) continue;
    const m = /^(const|let|var|function|class)\b\s*([A-Za-z_$][\w$]*)?/.exec(code.slice(i));
    if (!m) continue;
    const d = { kw: m[1], name: m[2] || null, several: false };
    if (m[1] === "const" || m[1] === "let" || m[1] === "var") {
      // To the end of the statement, a ; at depth 0, looking for a comma at
      // its own depth. The scan then goes on from just after the keyword, not
      // past the statement, so a declaration after a missing ; is still seen.
      let k = i + m[0].length, dd = 0;
      for (; k < code.length; k++) {
        const ch = code[k];
        if ("([{".includes(ch)) dd++;
        else if (")]}".includes(ch)) dd--;
        else if (dd === 0 && ch === ",") d.several = true;
        else if (dd === 0 && ch === ";") break;
      }
    }
    found.push(d);
  }
  return found;
}
// The body of the reader's closure: between "(function () {" and its brace.
function closureBody(code) {
  const at = code.indexOf("(function () {") + "(function () {".length;
  let depth = 1, i = at;
  for (; i < code.length && depth > 0; i++) { if (code[i] === "{") depth++; else if (code[i] === "}") depth--; }
  return code.slice(at, i - 1);
}
// A const holding a frozen function, rewritten as the function declared on
// its own: the opening becomes `replacement`, and the "});" that closes it
// becomes "}".
function asDeclared(code, opening, replacement) {
  const at = code.indexOf(opening);
  assert.ok(at >= 0, opening);
  let depth = 1, i = at + opening.length;
  for (; i < code.length && depth > 0; i++) { if (code[i] === "{") depth++; else if (code[i] === "}") depth--; }
  assert.equal(code.slice(i, i + 2), ");", "the function's closing is followed by );");
  return code.slice(0, at) + replacement + code.slice(at + opening.length, i) + code.slice(i + 2);
}
function declaresOnly(code, names, what, lets = []) {
  // var reaches out of blocks to the closure's level, so none is allowed.
  assert.doesNotMatch(code, /(?<![\w$.])var(?![\w$])/, what + " uses var");
  const decls = topDeclarations(code);
  assert.deepEqual(decls.map(d => d.name).sort(), names.slice().sort(), what + " declares only its own names");
  for (const d of decls) assert.ok(!d.several && d.name, what + ": " + (d.name || d.kw) + " declares one name, without destructuring");
  // Each is a const, so it can't be given something else to hold later,
  // except the ones named in lets.
  for (const d of decls) assert.equal(d.kw, lets.includes(d.name) ? "let" : "const", what + ": " + d.name + " is a " + (lets.includes(d.name) ? "let" : "const"));
}
// The variables some functions keep, as V8 itself lists them in each
// function's [[Scopes]], through the inspector: every closure, block or
// script scope, leaving out the global object and the recording scope (the
// "With Block"). A variable no function uses isn't kept, so isn't listed;
// one that is kept is listed however it was declared or hidden from a
// scanner of the text.
async function keptNames(fns) {
  const session = new Session();
  session.connect();
  const names = new Set();
  try {
    for (const fn of fns) {
      globalThis.__probe = fn;
      const { result } = await session.post("Runtime.evaluate", { expression: "globalThis.__probe" });
      const props = await session.post("Runtime.getProperties", { objectId: result.objectId, ownProperties: true });
      const scopes = props.internalProperties.find(p => p.name === "[[Scopes]]");
      assert.ok(scopes, "V8 lists the function's scopes");
      const list = await session.post("Runtime.getProperties", { objectId: scopes.value.objectId, ownProperties: true });
      for (const entry of list.result) {
        if (!/^\d+$/.test(entry.name)) continue;
        if (/^(Global|With Block)$/.test(entry.value.description)) continue;
        const inner = await session.post("Runtime.getProperties", { objectId: entry.value.objectId, ownProperties: true });
        for (const v of inner.result) names.add(v.name);
      }
    }
  } finally {
    delete globalThis.__probe;
    session.disconnect();
  }
  return [...names].sort();
}
// This file's own global and built-ins, which the stand-ins it hands to a
// sandbox lead back to (a stand-in's constructor is this file's Function,
// say): nothing may be hung on them either.
const HERE = [Object, Object.prototype, Function, Function.prototype, Array, Array.prototype, String.prototype,
  Number.prototype, Boolean.prototype, Error.prototype, JSON, Math, Reflect,
  // An error from the real atob, which the reader's catch receives, is one of these.
  DOMException, DOMException.prototype];
const hereNames = () => JSON.stringify([globalThis, ...HERE].map(o => Reflect.ownKeys(o).map(String).sort()));
// Taken once, before any test runs the reader or the block.
const HERE_AT_START = hereNames();

// Every name through which a script could keep or send something, look
// at the page, or leave something for later. In each sandbox below these
// are traps: touching one, even to see whether it is there, is recorded.
const KEEPERS = ["localStorage", "sessionStorage", "indexedDB", "caches", "cookieStore",
  "fetch", "XMLHttpRequest", "WebSocket", "EventSource", "navigator", "Image", "Worker",
  "SharedWorker", "BroadcastChannel", "postMessage", "location", "history", "opener",
  "parent", "top", "self", "frames", "name", "setTimeout", "setInterval",
  "requestAnimationFrame", "queueMicrotask", "console", "alert", "open", "navigation", "performance"];

// Each sandbox has its own built-ins (Math, JSON, Object, String and the
// rest); only atob is handed in from outside, as a frozen wrapper.
const BUILTINS = "[globalThis, Math, JSON, Reflect, Object, Object.prototype, Array, Array.prototype, String, String.prototype, " +
  "Number, Number.prototype, Function, Function.prototype, Error, Error.prototype, TypeError, TypeError.prototype, " +
  "RegExp, RegExp.prototype, Symbol, Symbol.prototype, Boolean.prototype, Map.prototype, Set.prototype, WeakMap.prototype, " +
  "Promise, Promise.prototype, Date, Date.prototype, atob]";
// The JavaScript built-ins any sandbox has.
const BUILTIN_NAMES = vm.runInContext("Object.getOwnPropertyNames(globalThis)", vm.createContext({}));
function sandbox(extra) {
  const touched = [];
  const box = { atob: undefined, ...extra };
  // Code run through enclose() looks up every name it doesn't declare
  // itself through this scope first, which records any name outside the
  // built-ins and what the sandbox hands in (a typeof check included), and
  // then lets the lookup go on as it would.
  const unknown = [];
  const allowed = new Set([...BUILTIN_NAMES, ...Object.keys(box)]);
  box.__scope = new Proxy({}, { has(_t, k) { if (typeof k === "string" && !allowed.has(k)) unknown.push(k); return false; } });
  for (const name of KEEPERS) {
    Object.defineProperty(box, name, {
      get() { touched.push(name); return undefined; },
      set() { touched.push(name + " (set)"); },
    });
  }
  const context = vm.createContext(box);
  // atob is the sandbox's own function, so what can be reached through it
  // (its constructor, its prototype) is the sandbox's, which names() checks;
  // the real atob it calls is out of reach in its closure.
  box.atob = vm.runInContext("(f => Object.freeze(text => f(text)))", context)(text => atob(text));
  // Its own names, and those of the built-ins a script could hang things
  // on, symbols and hidden properties included.
  const names = () => JSON.stringify(vm.runInContext(BUILTINS, context).map(o => Reflect.ownKeys(o).map(String).sort()));
  return { context, touched, names, unknown };
}
// Runs body, strict, inside the recording scope, and returns what result
// names.
const enclose = (body, result) => "(function () { with (__scope) { return (function () {\n" + body + "\n;return " + result + ";\n})(); } })()";
// An error thrown in a sandbox is that sandbox's Error, not this file's;
// anything else thrown (null, a plain object) is not a refusal.
const refused = e => Object.prototype.toString.call(e) === "[object Error]";

// The reader runs with no page at all: window and document are traps too.
const PAGE = ["window", "document"];
function reader() {
  const s = sandbox({});
  for (const name of PAGE) {
    Object.defineProperty(s.context, name, { get() { s.touched.push(name); return undefined; } });
  }
  const Spore = vm.runInContext(enclose(source, "OpenWorldsSpore"), s.context);
  return { Spore, ...s };
}

test("reads every case as Living Society's own decoder did, read or refused", () => {
  const { Spore, context, unknown } = reader();
  const OBJECT = vm.runInContext("Object.prototype", context), ARRAY = vm.runInContext("Array.prototype", context);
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
    assert.deepEqual(Reflect.ownKeys(s).map(String).sort(), Object.keys(v.decoded).sort(), v.name + ": fields, and nothing hidden");
    assert.deepEqual(Reflect.ownKeys(s.conductance).map(String), ["0", "1", "2", "3", "4", "5", "6", "7", "8", "length"], v.name + ": conductance");
    assert.equal(Object.getPrototypeOf(s), OBJECT, v.name + ": a plain object, nothing hidden behind it");
    assert.equal(Object.getPrototypeOf(s.conductance), ARRAY, v.name + ": a plain list");
    assert.equal(Spore.meet(s).density, v.density, v.name + ": density");
    assert.equal(Spore.meet(s).explore, v.explore, v.name + ": explore");
  }
  for (const v of vectors.invalid) {
    assert.equal(v.rejected, true, v.name);
    assert.throws(() => Spore.decode(v.code), refused, v.name);
  }
  for (const bad of [undefined, null, 0, false, {}, []]) assert.throws(() => Spore.decode(bad), refused);
  assert.deepEqual(unknown, [], "the reader looks up no name but the built-ins and atob");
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

test("the reader keeps nothing: no trap touched, nothing left in its sandbox", async () => {
  const { Spore, touched, names, unknown } = reader();
  const before = names();
  for (const v of vectors.valid) Spore.meet(Spore.decode(v.code));
  for (const v of vectors.invalid) { try { Spore.decode(v.code); } catch (_e) { /* refused */ } }
  assert.deepEqual(touched, []);
  assert.deepEqual(unknown, []);
  assert.deepEqual(names(), before);
  assert.equal(hereNames(), HERE_AT_START, "nothing hung on this file's built-ins");
  // What its two functions keep, as V8 lists it: only the reader's own
  // names, whatever the text says.
  const kept = await keptNames([Spore.decode, Spore.meet]);
  assert.ok(kept.includes("MAX"), "the closures are listed");
  assert.deepEqual(kept.filter(n => !["MAX", "VERSION", "VOICES", "clamp", "decode", "meet", "OpenWorldsSpore"].includes(n)), [], "the reader's functions keep only its own names");
  // Nothing remembered between calls, and nothing handed out that can be changed.
  const [a, b] = vectors.valid;
  const first = Spore.decode(a.code);
  Spore.decode(b.code);
  assert.deepEqual(JSON.parse(JSON.stringify(Spore.decode(a.code))), JSON.parse(JSON.stringify(first)));
  assert.ok(Object.isFrozen(Spore) && Object.isFrozen(first) && Object.isFrozen(first.conductance));
  assert.ok(Object.isFrozen(Spore.meet(first)));
  assert.ok(Object.isFrozen(Spore.decode) && Object.isFrozen(Spore.meet), "the functions are frozen");
  // The top of its closure declares only what it needs, one name to a
  // statement: no list or object to keep things in. And outside the
  // closure, the file declares only OpenWorldsSpore.
  plainCode(source, "the reader");
  declaresOnly(closureBody(codeOnly(source)), ["MAX", "VERSION", "VOICES", "clamp", "decode", "meet"], "the reader's closure");
  declaresOnly(codeOnly(source).replace(closureBody(codeOnly(source)), ""), ["OpenWorldsSpore"], "the reader's file");
});

test("the declaration check catches what it says it does", () => {
  const body = closureBody(codeOnly(source));
  for (const [what, extra] of [["after a comma", "  let MAX2 = 1, KEPT;\n"], ["over two lines", "  const A = 1,\n    KEPT = [];\n"],
    ["after a semicolon", "  const B = 1; const KEPT = [];\n"], ["at three spaces", "   const KEPT = [];\n"], ["destructured", "  const [KEPT] = [[]];\n"],
    ["after a missing semicolon", "  const C = 1\n  const KEPT = [];\n"], ["with a comma leading the next line", "  const D = 1\n    , KEPT = [];\n"],
    ["with var, in a block", "  { var KEPT = []; }\n"]]) {
    assert.throws(() => declaresOnly(body + extra, ["MAX", "VERSION", "VOICES", "clamp", "decode", "meet"], what), assert.AssertionError, what);
  }
  // A function declared, not held in a const, could be rebound later.
  const asFunction = asDeclared(codeOnly(source), "const decode = Object.freeze(function decode(code) {", "function decode(code) {");
  assert.notEqual(asFunction, codeOnly(source));
  assert.throws(() => declaresOnly(closureBody(asFunction), ["MAX", "VERSION", "VOICES", "clamp", "decode", "meet"], "decode as a function"), assert.AssertionError);
  const blockAsFunction = asDeclared(codeOnly(block), "const applyVisit = Object.freeze(function applyVisit() {", "function applyVisit() {");
  // The rewritten code still parses, so the check fails on the declaration, not on a stray bracket.
  for (const code of [asFunction, blockAsFunction]) assert.doesNotThrow(() => new Function(code), "the rewrite parses");
  assert.notEqual(blockAsFunction, codeOnly(block));
  assert.throws(() => declaresOnly(blockAsFunction, ["READS", "applyVisit", "forgetSpore", "sporeStatus", "visit"], "applyVisit as a function", ["visit"]), assert.AssertionError);
  // What the scanner can't read reliably is refused outright.
  for (const [what, extra] of [["a template", "  const T = `x`;\n"], ["a regular expression after =", "  const R = /'/;\n"],
    ["a regular expression after )", "  if (VOICES) /'/.test(\"\");\n"], ["a / that isn't a division by 100", "  const H = MAX / 2;\n"],
    ["globalThis", "  const G = globalThis[\"nav\" + \"igator\"];\n"]]) {
    assert.throws(() => plainCode(source.replace("  const MAX = ", extra + "  const MAX = "), what), assert.AssertionError, what);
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
  const added = [];
  // Symbol keys count too, so nothing can be hung on a stand-in by symbol.
  const strict = (name, obj, allowed) => new Proxy(obj, {
    get(t, k) { if (!allowed.includes(k)) asked.push(name + "." + String(k)); return t[k]; },
    set(t, k, v) { if (!allowed.includes(k)) asked.push(name + "." + String(k) + " (set)"); t[k] = v; return true; },
    has(t, k) { if (!allowed.includes(k)) asked.push(name + " has " + String(k)); return k in t; },
    deleteProperty(t, k) { if (!allowed.includes(k)) asked.push("delete " + name + "." + String(k)); return delete t[k]; },
    defineProperty(t, k, d) { asked.push("define " + name + "." + String(k)); return Reflect.defineProperty(t, k, d); },
    ownKeys(t) { asked.push("keys of " + name); return Reflect.ownKeys(t); },
    getPrototypeOf(t) { asked.push("prototype of " + name); return Reflect.getPrototypeOf(t); },
    setPrototypeOf(t, p) { asked.push("set prototype of " + name); return Reflect.setPrototypeOf(t, p); },
  });
  const plain = {}; // what the tests read, outside the proxies
  const el = (id, allowed) => {
    const raw = { value: "", textContent: "", className: "", handlers: {},
      addEventListener: Object.freeze(function addEventListener(type, fn) { added.push("#" + id + " " + type); raw.handlers[type] = fn; }) };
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
  Object.freeze(details);
  const document = strict("document", { body,
    querySelectorAll: Object.freeze(function querySelectorAll(sel) { assert.equal(sel, "#ur details, #cards details"); return details; }) },
    ["body", "querySelectorAll"]);
  const window = strict("window", { addEventListener: Object.freeze(function addEventListener(type, fn) { added.push("window " + type); listeners[type] = fn; }) }, ["addEventListener"]);
  const $ = Object.freeze(id => { if (!(id in els)) asked.push("$(" + id + ")"); return els[id]; });
  // An event as a handler gets it: nothing on it is the handler's business.
  const event = name => strict(name, {}, []);
  return { els: plain, details: rawDetails, body: rawBody, listeners, asked, added, document, window, $, event };
}
// A button pressed, or the page left, as a browser does it: the handler is
// called on the (strict) element or window, with a (strict) event.
const press = (fake, id) => fake.els[id].handlers.click.call(fake.$(id), fake.event("click event"));
const leave = fake => fake.listeners.pagehide.call(fake.window, fake.event("pagehide event"));

function runBlock() {
  const fake = fakePage();
  const r = reader();
  const s = sandbox({ document: fake.document, window: fake.window, $: fake.$, OpenWorldsSpore: r.Spore });
  const before = s.names(), readerBefore = r.names();
  // Strict, as on the page, whose script begins "use strict", and inside the
  // recording scope, so any name it looks up from the rest of the page or the
  // browser (houses, navigation, performance) is recorded.
  const api = vm.runInContext(enclose('"use strict";\n' + block,
    "{ state: () => visit, own: [READS, applyVisit, sporeStatus, forgetSpore] }"), s.context);
  const ownKeys = () => JSON.stringify(api.own.map(o => Reflect.ownKeys(o).map(String).sort()));
  const ownBefore = ownKeys();
  // After any step: no trap touched, nothing asked of the stand-in page
  // beyond its business, no listener but the block's three, nothing new on
  // the sandbox or the block's own names, and a state of only a density.
  const clean = () => {
    assert.deepEqual(s.touched, []);
    assert.deepEqual(fake.asked, []);
    assert.deepEqual(fake.added.slice().sort(), ["#spore-forget click", "#spore-use click", "window pagehide"]);
    assert.deepEqual(s.unknown, [], "the block looks up no name but the built-ins and what it is handed");
    assert.deepEqual(s.names(), before);
    // Nor on the reader's sandbox, reached through the reader's functions,
    // nor on this file's built-ins, reached through the stand-ins.
    assert.deepEqual([r.touched, r.unknown], [[], []]);
    assert.equal(r.names(), readerBefore);
    assert.equal(hereNames(), HERE_AT_START);
    assert.equal(ownKeys(), ownBefore);
    // Frozen, so nothing can be hung on them or put behind them.
    for (const o of api.own) assert.ok(Object.isFrozen(o), "the block's own words and functions are frozen");
    for (const fn of [fake.els["spore-use"].handlers.click, fake.els["spore-forget"].handlers.click, fake.listeners.pagehide]) {
      assert.ok(Object.isFrozen(fn), "its listeners are frozen");
    }
    const v = api.state();
    if (v !== null) {
      assert.deepEqual(Reflect.ownKeys(v), ["density"]);
      assert.equal(Object.getPrototypeOf(v), vm.runInContext("Object.prototype", s.context));
    }
  };
  // The functions that outlive the block's run: its own and its three
  // listeners (once added).
  const lasting = () => [...api.own.filter(o => typeof o === "function"), fake.els["spore-use"].handlers.click,
    fake.els["spore-forget"].handlers.click, fake.listeners.pagehide];
  return { fake, s, before, api, clean, lasting };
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
    assert.equal(e.value, "", id + " holds no value: the field is empty after every step");
  }
}

test("the map's Spore code is cut whole from the page, and declares only its own names", () => {
  assert.ok(blockAt > 0 && blockEnd > blockAt, "both markers are on the page");
  assert.match(block, /let visit = null;/);
  assert.match(block, /addEventListener\("pagehide"/);
  plainCode(block, "the map's Spore code");
  declaresOnly(codeOnly(block), ["READS", "applyVisit", "forgetSpore", "sporeStatus", "visit"], "the map's Spore code", ["visit"]);
  // The page's script is strict, as the test runs the block.
  assert.match(page, /<script>\n"use strict";\n\(function \(\) \{/);
  // It uses none of the names the rest of the page's script declares,
  // except $, so it can't leave anything with them (in the sandbox they
  // don't exist, so a test couldn't see it).
  const script = rest.slice(rest.lastIndexOf("<script>"));
  const top = closureBody(codeOnly(script));
  const destructured = [...top.matchAll(/(?<![\w$.])(?:const|let)\s*\{([^}]*)\}/g)].flatMap(m => m[1].split(",").map(x => x.split(":").pop().trim()));
  const pageNames = [...topDeclarations(top).map(d => d.name), ...destructured].filter(n => n && n !== "$");
  assert.ok(pageNames.length > 20, "the page's own names are found");
  const used = new Set([...codeOnly(block).matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)/g)].map(m => m[1]));
  assert.deepEqual(pageNames.filter(n => used.has(n)), [], "names from the rest of the page");
});

test("what the map's Spore code keeps, as V8 lists it, is only its own names", async () => {
  const { fake, clean, lasting } = runBlock();
  fake.els["spore-code"].value = code("deep reader");
  press(fake, "spore-use");
  press(fake, "spore-forget");
  clean();
  const kept = await keptNames(lasting());
  assert.ok(kept.includes("visit"), "the closures are listed");
  assert.deepEqual(kept.filter(n => !["READS", "applyVisit", "forgetSpore", "sporeStatus", "visit"].includes(n)), [], "its functions keep only its own names");
});

const said = depth => "Read for this visit: " + {
  concise: "you read concisely, so each card shows its name and what it is, without its facts",
  balanced: "you read at a middle pace, so the cards are shown as they are for everyone",
  deep: "you read in depth, so each card also opens what this page checked",
}[depth] + ". Nothing else in your Spore is used, and nothing is kept.";

test("Use reads the field once, clears it, and changes only how much the cards show", () => {
  const { fake, api, clean } = runBlock();
  const { els, body, details } = fake;
  els["spore-code"].value = code("concise reader");
  press(fake, "spore-use");
  assert.equal(body.dataset.density, "concise");
  assert.equal(els["spore-code"].value, "", "the field is cleared once read");
  assert.equal(els["spore-status"].textContent, said("concise"), "the status says what was read, word for word");
  // (Compared as JSON: the object comes from the sandbox's own Object.)
  assert.equal(JSON.stringify(api.state()), '{"density":"concise"}', "only the density is held");
  assert.ok(details.every(d => !d.open));
  holdsOnly(fake);
  clean();
  // Deep opens the checks; Forget closes only what it opened.
  details[0].open = true; // opened by the visitor
  els["spore-code"].value = code("deep reader");
  press(fake, "spore-use");
  assert.equal(body.dataset.density, "deep");
  assert.equal(els["spore-status"].textContent, said("deep"));
  assert.ok(details.every(d => d.open));
  holdsOnly(fake);
  clean();
  press(fake, "spore-forget");
  assert.equal(body.dataset.density, undefined);
  assert.equal(api.state(), null);
  assert.deepEqual(details.map(d => d.open), [true, false, false, false]);
  assert.equal(els["spore-status"].textContent, "Forgotten. The map is shown as it is for everyone.");
  holdsOnly(fake);
  clean();
  // A balanced Spore, as every new Living Society visitor's reads: the page
  // as it is for everyone, said so, with nothing opened.
  els["spore-code"].value = code("baseline");
  press(fake, "spore-use");
  assert.equal(body.dataset.density, "balanced");
  assert.equal(els["spore-code"].value, "");
  assert.equal(els["spore-status"].textContent, said("balanced"));
  assert.deepEqual(details.map(d => d.open), [true, false, false, false]);
  holdsOnly(fake);
  clean();
});

test("a code it can't read changes nothing but forgetting, and says what to do", () => {
  const { fake, api, clean } = runBlock();
  const { els, body } = fake;
  els["spore-code"].value = code("deep reader");
  press(fake, "spore-use");
  let first = true; // the first refusal comes after a Spore in use
  for (const bad of ["not a spore at all", "{\"v\":2,\"g\":[]}", "  ", { toString() { throw new Error("raw engine text"); } }]) {
    els["spore-code"].value = bad;
    press(fake, "spore-use");
    assert.equal(api.state(), null);
    assert.equal(body.dataset.density, undefined);
    assert.equal(els["spore-code"].value, "");
    assert.equal(els["spore-status"].className, "status bad");
    assert.equal(els["spore-status"].textContent, first
      ? "That isn't a Spore this map can read, so the map is shown as it is for everyone, and the Spore you used before is forgotten too. Copy your Spore from Living Society again and paste it here."
      : "That isn't a Spore this map can read, so the map is shown as it is for everyone. Copy your Spore from Living Society again and paste it here.", "the refusal word for word");
    first = false;
    assert.doesNotMatch(els["spore-status"].textContent, /raw engine text|primitive|Unexpected/);
    holdsOnly(fake);
    clean();
  }
});

test("leaving the page forgets it", () => {
  const { fake, api, clean } = runBlock();
  const { els, body, listeners } = fake;
  els["spore-code"].value = code("deep reader");
  press(fake, "spore-use");
  els["spore-code"].value = "something typed after";
  assert.equal(typeof listeners.pagehide, "function");
  leave(fake);
  assert.equal(api.state(), null);
  assert.equal(body.dataset.density, undefined);
  assert.equal(els["spore-code"].value, "");
  assert.equal(els["spore-status"].textContent, "");
  holdsOnly(fake);
  clean();
});

// How often the rest of the page's script says house and pick, as written.
const HOUSE_USES = 8, PICK_USES = 8;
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
    "window.name", "searchParams", "location.hash", "location.search", "navigation", "performance",
    "setTimeout", "setInterval", "requestAnimationFrame", "requestIdleCallback", "queueMicrotask"]) {
    assert.ok(!page.includes(k), "the map page uses " + k);
  }
  assert.doesNotMatch(page, /\.name\s*=(?!=)/);
  // Nor the plain ways round the names: no other field, no id built from
  // these parts, no other way listed here to find the field, and no
  // listening for what is typed. These are spellings in the text; a name
  // the rest of the page's script computes as it runs is left to review.
  assert.equal(rest.split(/<textarea/i).length - 1, 1, "one textarea, the Spore's own");
  assert.doesNotMatch(rest, /<input|<select|contenteditable/i, "and no other field");
  for (const k of ['"spore-"', "'spore-'", "#spore", "getElementsBy", ".forms", "activeElement",
    "querySelector(\"textarea", "elements[", "oninput", "onchange", "onpaste", "onkey"]) {
    assert.ok(!rest.includes(k), "outside the block, the page uses " + k);
  }
  // The page's script outside the block, its comments set aside: no
  // "spore" in any letter case, no textarea, none of the listed ways of
  // finding or walking to an element, every $() and getElementById() an id
  // written out, and no property looked up by a name built with +.
  const script = rest.slice(rest.lastIndexOf("<script>"));
  // (HTML-like comments, which a script may also hold, are refused here and
  // in the block and the reader, so the scanner never has to read them.)
  for (const [what, text] of [["the page's script", script], ["the map's Spore code", block], ["the reader", source]]) {
    assert.doesNotMatch(text, /<!--|-->/, what + " holds an HTML-like comment");
  }
  const uncommented = withoutComments(script);
  assert.ok(!/spore/i.test(uncommented), "the script outside the block names the Spore");
  for (const k of ["textarea", "querySelector", "closest(", "children", "childNodes", "firstChild", "firstElementChild",
    "lastChild", "lastElementChild", "nextSibling", "nextElementSibling", "previousSibling", "previousElementSibling",
    "parentNode", "parentElement", "ownerDocument", "getRootNode", "document.all", "createTreeWalker",
    "createNodeIterator", "elementFromPoint", "elementsFromPoint", "getElementsBy"]) {
    assert.ok(!uncommented.includes(k), "the script outside the block uses " + k);
  }
  assert.deepEqual([...uncommented.matchAll(/\$\s*\(([^)]*)\)/g)].map(m => m[1]).filter(a => !/^"[a-z-]+"$/.test(a)), [], "every $() names an id");
  assert.deepEqual([...uncommented.matchAll(/getElementById\s*\(([^)]*)\)/g)].map(m => m[1]), ["id", '"garden"'], "getElementById only in $ and for the garden");
  assert.match(uncommented, /\n {2}const \$ = Object\.freeze\(id => document\.getElementById\(id\)\);\n/, "$ is frozen");
  // (A lookup is a bracket after a name, ) or ]; a list made with + is fine,
  // as after return.)
  const built = [...codeOnly(uncommented).matchAll(/([\w$]+|[)\]])\s*\[[^\]]*\+[^\]]*\]/g)]
    .filter(m => !/^(?:return|typeof|case|in|of|void|delete|new|throw|else|do|yield|await)$/.test(m[1]));
  assert.deepEqual(built.map(m => m[0]), [], "no property looked up by a name built with +");
  // Every listener outside the block is one of the map's own three, on a
  // house or the picker: none on the window, the document or the field, and
  // none that could hear what is typed or pasted. The names are pinned to
  // what they are: each house a <g> in the garden, each picker a button.
  const listeners = [...rest.matchAll(/([\w$]+)\.addEventListener\(\s*"(\w+)"/g)].map(m => m[1] + " " + m[2]).sort();
  assert.deepEqual(listeners, ["house click", "house keydown", "pick click"]);
  assert.equal(rest.split("addEventListener").length - 1, listeners.length, "no listener added any other way");
  assert.deepEqual([...uncommented.matchAll(/\b(house|pick)\s*=(?![=>])\s*([^;\n]{0,24})/g)].map(m => m[1] + " = " + m[2]),
    ['house = svg("g", { class: "house', "pick = () => select(i, true)", 'pick = el("button", { class: "p'],
    "house is a <g> made by svg(), pick a handler or a button made by el(), and nothing else");
  // Every use of the two names, so neither can be declared again another way.
  assert.equal(uncommented.match(/\bhouse\b/g).length, HOUSE_USES, "house is used where it was");
  assert.equal(uncommented.match(/\bpick\b/g).length, PICK_USES, "pick is used where it was");
  assert.doesNotMatch(rest, /\.on[a-z]+\s*=(?!=)/, "no on… handlers");
  assert.doesNotMatch(page, /[\s"'/]on[a-z]+\s*=/i, "no on… attribute anywhere on the page");
  assert.doesNotMatch(script, /["'`]on[a-z]+["'`]|\bon[a-z]+\s*:/, "no on… handler set as an attribute");
  // The page's one fetch reads the vectors it names, inside fetchJson.
  assert.equal(rest.split("fetch(").length - 1, 1, "one fetch");
  assert.match(rest, /async function fetchJson\(path\) \{\n\s*const r = await fetch\(path, \{ credentials: "omit", referrerPolicy: "no-referrer" \}\);/);
  assert.ok([...rest.matchAll(/fetchJson\(([^)]*)\)/g)].map(m => m[1]).filter(a => a !== "path").every(a => /^SOURCES\.(log|head|hosted)$/.test(a)), "fetchJson reads only SOURCES");
});
