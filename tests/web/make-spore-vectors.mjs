// tests/web/make-spore-vectors.mjs
// Writes vectors/spore-v1.json from Living Society's own code, so that
// web/lib/spore.js is checked against the Spores Living Society writes, not
// against a second reading of them. Run it from a checkout of
// Living-Society at the commit named below, with the path to that checkout:
//
//   git -C ../Living-Society checkout c4bd627
//   node tests/web/make-spore-vectors.mjs ../Living-Society > vectors/spore-v1.json
//
// It prints the vectors; it reads nothing of this repository's own.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const LS = resolve(process.argv[2] || "../Living-Society");
const at = p => pathToFileURL(resolve(LS, p)).href;
const { encodeSpore, decodeSpore, createBaselineState } = await import(at("src/spore-store.js"));
const { defaultDirectivesFor } = await import(at("src/organisms.js"));
const sha = p => createHash("sha256").update(readFileSync(resolve(LS, p))).digest("hex");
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
  "out of range everywhere": st({ sessions: 0, axis: 999, myconet: { conductance: [5,-1,0.5,0.5,0.5,0.5,0.5,0.5,0.5], shuttleU: -7 }, glion: { eFast: 3, gSlow: -2 }, neuromod: { tonic: 9, phasic: 0 } }),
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
// A hand-written Spore with zeros: Living Society reads a zero e, gs, nt or np as its default.
{ const code = JSON.stringify({ v: 1, s: 2, a: 0, u: 0, e: 0, gs: 0, nt: 0, np: 0, g: [0,0,0,0,0,0,0,0,0] });
  const d = decodeSpore(code); valid.push({ name: "zeros, written by hand", code, decoded: fields(d), density: defaultDirectivesFor(d).density, explore: defaultDirectivesFor(d).exploreMode }); }
const invalid = [
  ["empty", ""], ["only spaces", "   "], ["too long (1,025 characters)", "a".repeat(1025)],
  ["not base64 or JSON", "%%%not a spore%%%"], ["JSON, but not an object", "[1,2,3]"],
  ["version 2", JSON.stringify({ v: 2, g: Array(9).fill(25) })],
  ["eight voices", JSON.stringify({ v: 1, g: Array(8).fill(25) })],
  ["no voices", JSON.stringify({ v: 1 })], ["null", "null"],
];
const rejected = invalid.map(([name, code]) => { let threw = false; try { decodeSpore(code); } catch { threw = true; } return { name, code, rejected: threw }; });
console.log(JSON.stringify({
  about: "spore-v1 vectors made by Living Society's own code (src/spore-store.js encodeSpore and decodeSpore, src/organisms.js defaultDirectivesFor), so that Open Worlds' reader (web/lib/spore.js) reads a Spore exactly as Living Society writes it. Written by tests/web/make-spore-vectors.mjs.",
  source: { repository: "jasonelias144-svg/Living-Society", commit: "c4bd627", files: { "src/spore-store.js": sha("src/spore-store.js"), "src/organisms.js": sha("src/organisms.js") } },
  valid, invalid: rejected }, null, 1));
