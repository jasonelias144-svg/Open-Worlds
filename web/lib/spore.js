// web/lib/spore.js
// Reads a Spore: the short code that the project's Living Society layer
// exports (format spore-v1, Living-Society src/spore-store.js), so that a
// world can meet a visitor who offers one. A world uses an offered Spore
// for that visit only and keeps nothing from it (policy-handbook,
// decisions 0028 and 0029). So this file stores nothing, sends nothing and
// remembers nothing between calls: it turns a code into numbers, and the
// numbers into how much a page shows. tests/web/spore.test.mjs checks it
// against vectors/spore-v1.json: cases each read or refused by Living
// Society's own decoder, some written by its encoder, the rest by hand.
//
// The format, and decodeSpore and sanitizeState, which this file follows
// field for field, are Gemini's (AI), in Living Society; this port, and any
// fault in it, is Claude's (AI). A classic script, as checks.js is; it
// defines one name, OpenWorldsSpore, a frozen object of two functions and
// two numbers.
"use strict";
const OpenWorldsSpore = (function () {
  const VERSION = 1;   // spore-v1
  const VOICES = 9;    // one conductance for each of the nine voices
  const MAX = 1024;    // the longest code Living Society reads

  const clamp = Object.freeze((v, lo, hi) => Math.max(lo, Math.min(hi, v)));

  // Living Society's decodeSpore, then its sanitizeState, field for field
  // (src/spore-store.js at c4bd627). Where Living Society writes
  // `Number(x) || d`, a zero reads as the default; that is kept, so that a
  // Spore reads the same in both places.
  const decode = Object.freeze(function decode(code) {
    const text = String(code == null ? "" : code).trim();
    if (!text || text.length > MAX) throw new Error("A Spore is between 1 and " + MAX + " characters long.");
    let obj;
    try {
      obj = JSON.parse(text.startsWith("{") ? text : atob(text));
    } catch (_e) {
      throw new Error("This isn't a Spore: it doesn't read as one.");
    }
    if (!obj || typeof obj !== "object" || obj.v !== VERSION || !Array.isArray(obj.g) || obj.g.length !== VOICES) {
      throw new Error("This isn't a spore-v1 Spore with nine voices.");
    }
    const g = obj.g.map(n => Number(n) / 100);
    const conductance = Object.freeze(g.map(x => clamp(Number.isFinite(x) ? x : 0.25, 0.10, 0.99)));
    return Object.freeze({
      sessions: Math.max(1, Math.floor(Number(obj.s) || 1)),
      axis: clamp(Math.round(Number.isFinite(Number(obj.a)) ? Number(obj.a) : 50), 0, 100),
      conductance,
      shuttleU: clamp(Number(obj.u) / 100 || 0, -1, 1),
      eFast: clamp(Number(obj.e) / 100 || 0.30, 0.08, 0.98),
      gSlow: clamp(Number(obj.gs) / 100 || 0.25, 0.12, 0.98),
      tonic: clamp(Number(obj.nt) / 100 || 0.55, 0.15, 0.95),
      phasic: clamp(Number(obj.np) / 100 || 0.35, 0.15, 0.95),
    });
  });

  // How the visitor reads, as Living Society's defaultDirectivesFor puts
  // it (src/organisms.js): deep when the slow measure is high, concise
  // when the fast one is, balanced otherwise. A Spore carries no chosen
  // density of its own, so this is always worked out. `explore` is the same
  // file's exploreMode; the World Map doesn't use it yet.
  const meet = Object.freeze(function meet(s) {
    const density = s.gSlow >= 0.58 ? "deep" : (s.eFast >= 0.68 ? "concise" : "balanced");
    return Object.freeze({ density, explore: s.phasic > s.tonic });
  });

  // Frozen too, so nothing can be hung on them between calls.
  return Object.freeze({ VERSION, MAX, decode: Object.freeze(decode), meet: Object.freeze(meet) });
})();
