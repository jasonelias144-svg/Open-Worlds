// tests/web/make-spore-vectors.mjs
// Writes vectors/spore-v1.json from Living Society's own code, so that
// web/lib/spore.js is checked against what Living Society's decoder reads or
// refuses, not against a second reading of it. Run it from a checkout of
// Living-Society at the commit named below, with the path to that checkout:
//
//   git -C ../Living-Society checkout c4bd627
//   node tests/web/make-spore-vectors.mjs ../Living-Society > vectors/spore-v1.json
//
// The commit it records is the checkout's own (git rev-parse HEAD); for a
// copy that isn't a git checkout, give the commit as a second argument. It
// prints the vectors; it reads nothing of this repository's own.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const LS = resolve(process.argv[2] || "../Living-Society");
const at = p => pathToFileURL(resolve(LS, p)).href;
const { encodeSpore, decodeSpore, createBaselineState } = await import(at("src/spore-store.js"));
const { defaultDirectivesFor } = await import(at("src/organisms.js"));
const sha = p => createHash("sha256").update(readFileSync(resolve(LS, p))).digest("hex");
import { execFileSync } from "node:child_process";
let COMMIT = process.argv[3];
if (!COMMIT) {
  try { COMMIT = execFileSync("git", ["-C", LS, "rev-parse", "--short=7", "HEAD"], { encoding: "utf8" }).trim(); }
  catch (_e) { console.error("Not a git checkout: give the commit as the second argument."); process.exit(2); }
}
const base = createBaselineState();
const st = (o) => ({ ...base, ...o, myconet: { ...base.myconet, ...(o.myconet||{}) }, glion: { ...base.glion, ...(o.glion||{}) }, neuromod: { ...base.neuromod, ...(o.neuromod||{}) } });
const states = {
  "baseline": base,
  "deep reader (slow glia high)": st({ sessions: 7, axis: 20, glion: { eFast: 0.40, gSlow: 0.70 } }),
  "concise reader (fast glia high)": st({ sessions: 3, axis: 80, glion: { eFast: 0.75, gSlow: 0.30 } }),
  "both high: deep wins": st({ glion: { eFast: 0.90, gSlow: 0.90 } }),
  "boundary: gSlow exactly 0.58": st({ glion: { eFast: 0.20, gSlow: 0.58 } }),
  "boundary: eFast exactly 0.68": st({ glion: { eFast: 0.68, gSlow: 0.30 } }),
  "just below both boundaries": st({ glion: { eFast: 0.67, gSlow: 0.57 } }),
  "explore (phasic above tonic)": st({ neuromod: { tonic: 0.30, phasic: 0.80 }, myconet: { conductance: [0.9,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.1], shuttleU: 0.42 } }),
  "out of range everywhere, as encodeSpore clamps it": st({ sessions: 0, axis: 999, myconet: { conductance: [5,-1,0.5,0.5,0.5,0.5,0.5,0.5,0.5], shuttleU: -7 }, glion: { eFast: 3, gSlow: -2 }, neuromod: { tonic: 9, phasic: 0 } }),
};
const fields = s => ({ sessions: s.sessions, axis: s.axis, conductance: s.myconet.conductance, shuttleU: s.myconet.shuttleU, eFast: s.glion.eFast, gSlow: s.glion.gSlow, tonic: s.neuromod.tonic, phasic: s.neuromod.phasic });
const valid = [];
for (const [name, s] of Object.entries(states)) {
  const code = encodeSpore(s);
  const d = decodeSpore(code);
  valid.push({ name, code, decoded: fields(d), density: defaultDirectivesFor(d).density, explore: defaultDirectivesFor(d).exploreMode });
}
// The same Spore as JSON text, and with spaces around it: decodeSpore takes both.
const j = Buffer.from(valid[1].code, "base64").toString("utf8");
for (const [name, code] of [["as JSON text", j], ["with spaces and a newline around it", "  " + valid[2].code + "\n"]]) {
  const d = decodeSpore(code); valid.push({ name, code, decoded: fields(d), density: defaultDirectivesFor(d).density, explore: defaultDirectivesFor(d).exploreMode });
}
// Spores written by hand, which encodeSpore would never write: each goes
// where Living Society's own decodeSpore puts it, read or refused, so the
// reader's clamps, defaults and limits are checked against Living Society's.
const G = Array(9).fill(25);
const base1 = { v: 1, s: 2, a: 50, u: 0, e: 30, gs: 25, nt: 55, np: 35, g: G };
const hand = [
  ["zeros", { v: 1, s: 2, a: 0, u: 0, e: 0, gs: 0, nt: 0, np: 0, g: [0,0,0,0,0,0,0,0,0] }],
  ["negative everywhere", { v: 1, s: -5, a: -3, u: -250, e: -40, gs: -10, nt: -1, np: -99, g: [-1,-50,-100,-0.5,-200,-3,-7,-9,-25] }],
  ["above every limit", { v: 1, s: 1e9, a: 101, u: 250, e: 150, gs: 99, nt: 96, np: 500, g: [100,150,99.5,1000,1e6,101,200,300,400] }],
  ["fractions", { v: 1, s: 3.7, a: 49.5, u: 12.34, e: 33.333, gs: 57.99, nt: 54.6, np: 35.5, g: [10.4,10.5,10.6,25.25,98.9,99.1,0.1,9.99,50.5] }],
  ["half-way slider, rounded up", { ...base1, a: 50.5 }],
  ["strings, numeric strings and other values", { v: 1, s: "7", a: "x", u: null, e: "55", gs: [], nt: {}, np: true, g: [null, "x", "42", "", [], {}, true, false, "  12 "] }],
  ["nulls where numbers go", { v: 1, s: null, a: null, u: null, e: null, gs: null, nt: null, np: null, g: [null,null,null,null,null,null,null,null,null] }],
  ["slow measure just at the deep boundary", { ...base1, gs: 58 }],
  ["fast measure just at the concise boundary", { ...base1, e: 68, gs: 57 }],
  ["phasic equal to tonic", { ...base1, nt: 50, np: 50 }],
  ["an unknown field beside the known ones", { ...base1, extra: "kept out" }],
];
const cases = hand.map(([name, obj]) => [name, JSON.stringify(obj)]);
// Written as text, since JSON.stringify would write 1e400 as null and -0 as 0.
// (A visit count of 1e400 decodes to Infinity, which JSON can't hold, so it
// isn't among these vectors. The third independent review of Open-Worlds #173
// compared the two decoders on such inputs directly and found no difference.)
cases.push(["numbers too large to hold, written as text",
  '{"v":1,"s":2,"a":1e400,"u":"x","e":1e400,"gs":-1e400,"nt":55,"np":35,"g":[1e400,-1e400,25,25,25,25,25,25,25]}']);
cases.push(["negative zero and a slider just below zero, written as text",
  '{"v":1,"s":2,"a":-0.4,"u":-0,"e":30,"gs":25,"nt":55,"np":35,"g":[-0,25,25,25,25,25,25,25,25]}']);
cases.push(["a very large visit count", JSON.stringify({ ...base1, s: 1e15 })]);
cases.push(["JSON with spaces and a newline around it", "\n  " + JSON.stringify(base1) + "  \n"]);
cases.push(["base64 without its padding", valid[1].code.replace(/=+$/, "")]);
cases.push(["base64 with a space inside it", valid[1].code.slice(0, 20) + " " + valid[1].code.slice(20)]);
cases.push(["base64 with a stray character inside it", valid[1].code.slice(0, 20) + "!" + valid[1].code.slice(20)]);
{ // The length limit, on both sides, with codes that are otherwise valid.
  const padded = JSON.stringify({ ...base1, pad: "" });
  const exact = padded.replace('"pad":""', '"pad":"' + "p".repeat(1024 - padded.length) + '"');
  cases.push(["exactly 1,024 characters", exact]);
  cases.push(["1,025 characters, otherwise valid", exact.replace('"pad":"', '"pad":"p')]);
  cases.push(["1,024 characters with spaces around it", "  " + exact + "  "]);
}
cases.push(["empty", ""], ["only spaces", "   "], ["not base64 or JSON", "%%%not a spore%%%"],
  ["a JSON array, not an object", "[1,2,3]"], ["null", "null"], ["a number", "5"],
  ["version 2", JSON.stringify({ v: 2, g: G })], ["version as a string", JSON.stringify({ ...base1, v: "1" })],
  ["eight voices", JSON.stringify({ v: 1, g: Array(8).fill(25) })], ["ten voices", JSON.stringify({ v: 1, g: Array(10).fill(25) })],
  ["voices not a list", JSON.stringify({ ...base1, g: "25,25" })], ["no voices", JSON.stringify({ v: 1 })],
  ["base64 of something that isn't JSON", Buffer.from("not json at all").toString("base64")]);
const rejected = [];
for (const [name, code] of cases) {
  let d = null;
  try { d = decodeSpore(code); } catch (_e) { d = null; }
  if (d) valid.push({ name, code, decoded: fields(d), density: defaultDirectivesFor(d).density, explore: defaultDirectivesFor(d).exploreMode });
  else rejected.push({ name, code, rejected: true });
}
console.log(JSON.stringify({
  about: "spore-v1 cases, each read or refused by Living Society's own decoder (src/spore-store.js decodeSpore; the density and explore from src/organisms.js defaultDirectivesFor): some written by its encoder (encodeSpore), the rest by hand to reach what the encoder never writes. Open Worlds' reader (web/lib/spore.js) must read each as Living Society did. Written by tests/web/make-spore-vectors.mjs.",
  source: { repository: "jasonelias144-svg/Living-Society", commit: COMMIT, files: { "src/spore-store.js": sha("src/spore-store.js"), "src/organisms.js": sha("src/organisms.js") } },
  limit: 1024, valid, invalid: rejected }, null, 1));
