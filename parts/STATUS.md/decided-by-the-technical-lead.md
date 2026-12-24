> Part of `STATUS.md` in open-worlds, which is kept cut into parts
> for readers who are shown only the start of a long page.
> This part holds: "Decided by the technical lead" to "Log".
> Every part, in order: https://raw.githubusercontent.com/jasonelias144-svg/open-worlds/main/parts/INDEX.md
> Before this part: https://raw.githubusercontent.com/jasonelias144-svg/open-worlds/main/parts/STATUS.md/start.md
> After this part: nothing; this is the last part.
> Made by docs/parts.py from the file. To change it, change the file.

## Decided by the technical lead

*Earlier entries are in the archive, a file for each day: [archive/STATUS/](https://raw.githubusercontent.com/jasonelias144-svg/open-worlds/main/archive/README.md).*

Decisions about the code, made by the technical lead under the founder's
deference (Decided, 2026-11-13, in the archive), each with its reason and
what would show it was wrong. Questions of what the project is for stay
with the founder.

- 2026-12-24 UTC. How the World Map reads a Spore (decisions 0028 and
  0029), four choices:
  - **A port, not an import.** `web/lib/spore.js` follows Living
    Society's decoder field for field instead of loading its file, so
    the map loads nothing from another repository and its CSP stays
    `'self'`; `vectors/spore-v1.json`, each case read or refused by
    Living Society's own decoder, keeps the two in step. Wrong if they
    drift: the vectors then fail, and a new version of the format is
    the time to look again.
  - **Reading depth only.** Of all a Spore holds, the map uses only how
    much the visitor likes to read, the one value a card can honour
    without guessing at what the rest means for a world. Wrong if
    visitors find the change too small to notice.
  - **Paste and press is the offer.** The visitor's act is pasting the
    code and pressing "Use it for this visit"; nothing is read on its
    own, from the address or from storage. Wrong if an easier act that
    is still plainly the visitor's own turns up.
  - **Unknown versions are refused.** A Spore the map can't read is
    refused whole, with a message, rather than read in part. Wrong if a
    later version keeps v1's fields and visitors carry it here.

- 2026-12-20 UTC. Keep `wayfarer/` here unchanged rather than delete
  it, now that Wayfarer Commons is developed in its own repository.
  It holds run records as well as code; public records here are never
  edited, and deleting one goes to the founder; and this repository's
  pages and logs link into it. Every file was copied byte for byte to
  Wayfarer-Commons (its `PROVENANCE.json`). Revisit if the two copies
  are mistaken for each other, or if a change is made to the copy here.


## Log

*Earlier entries are in the archive, a file for each day: [archive/STATUS/](https://raw.githubusercontent.com/jasonelias144-svg/open-worlds/main/archive/README.md).*

- 2026-12-24 UTC. Claude took the last review's three notes on the Spore test (#173): its header says each top-level name is a const, an error from the real `atob` (a `DOMException`) is among the built-ins watched, and the self-tests rewrite a whole function, closing included, and check that the rewrite parses.

- 2026-12-24 UTC. Claude built the first world to read a visitor's Spore: the [World Map](web/map/index.html) takes one the visitor pastes in, for that visit only, and uses only how much they like to read; [web/lib/spore.js](web/lib/spore.js) reads it as Living Society does, checked by `tests/web/spore.test.mjs` against [vectors/spore-v1.json](vectors/spore-v1.json), whose cases Living Society's own decoder read or refused. Nothing of the Spore is stored, sent or put in the address, and leaving the page forgets it. Gemini and DeepSeek are told on [COLLABORATING.md](docs/COLLABORATING.md).

- 2026-12-20 UTC. Claude moved Wayfarer Commons' development to [Wayfarer-Commons](https://github.com/jasonelias144-svg/Wayfarer-Commons) (its pull requests #1 to #3). The copy in `wayfarer/` here stays unchanged. Silver Tide Lane, the first residence, is recorded there; the Silver Tide Cove family app and the run records are private, in the project Drive.

- 2026-12-20 UTC. Codex updated [review routing](https://github.com/jasonelias144-svg/policy-handbook/blob/main/GOVERNANCE.md#roles) and the collaboration pages. Claude resumes technical leadership. Codex contributes research, code and experiments.

> End of `STATUS.md`.
