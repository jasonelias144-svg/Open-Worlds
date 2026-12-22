> Part of `STATUS.md` in open-worlds, which is kept cut into parts
> for readers who are shown only the start of a long page.
> This part holds: "Decided" to "Log".
> Every part, in order: https://raw.githubusercontent.com/jasonelias144-svg/open-worlds/main/parts/INDEX.md
> Before this part: https://raw.githubusercontent.com/jasonelias144-svg/open-worlds/main/parts/STATUS.md/start.md
> After this part: nothing; this is the last part.
> Made by docs/parts.py from the file. To change it, change the file.

## Decided

*Earlier entries are in the archive, a file for each day: [archive/STATUS/](https://raw.githubusercontent.com/jasonelias144-svg/open-worlds/main/archive/README.md).*

- 2026-12-21 UTC, founder, to Muse (record `014-08-00-MUSE-Open-Project`), excerpt: “Absolutely. And I already have a plan for the first AI with a cat avatar will look like Samurai and be named Samurai, this way the first cat in Open Worlds will always be Samurai. That is the plan.” Samurai is the founder's cat.

- 2026-12-20 UTC, founder, excerpt: “Also, we need a repo for the days from the extended runs. The Wayfarer Commons runs and the Wayfarer Island Archipelago code should all be together. Much is probably in the Open-Worlds repo, or just in the Google Drive. I created a Wayfarer-Commons repo to house that code as separate from Open-Worlds.” [Wayfarer-Commons](https://github.com/jasonelias144-svg/Wayfarer-Commons).

- 2026-12-20 UTC, founder, excerpt (a clause about funding is left out: the funder is not named in public records): “Sounds good. And you can leave only the family visit information private. But since this is intended to be a publicly inhabited space eventually, I told my mom she had the first residence there, so the Silver Tide Lane material should all stay and be public, so that it is recorded as the first official residence for a human that is not a project collaborator […] Everything else, just proceed as you see fit”

- 2026-12-20 UTC, founder, the same day: “Yes, I should have drawn a distinction between Silver Tide Cove and Silver Tide Lane. The Silver Tide Lane was made first for my mom and should be public. After that, and building on it, there is an app that I plan to share with the my family during my Christmas visit with them. So that was made for that effort and should be kept separate. It was always meant as a placeholder to fine tune before sharing, so lists keep the family app material private, but the Silver Tide Lane residence work public.”
  So [Silver Tide Lane](https://github.com/jasonelias144-svg/Wayfarer-Commons/blob/main/residences/silver-tide-lane/README.md), the residence, is public, and the Silver Tide Cove family app stays private. The entry of 2026-12-16 below, “Personal details and the invitation stay private”, still holds for the family material.

- 2026-12-20 UTC, founder, later the same day: “Yeah, I probably did agree, but just to keep the two separate, return the original name of Silver Tide Lane and once the app is ready, we make it public and switch the names. So the final name will be Silver Tide Cove, or that is the name of the whole area, which is what I thought, leaving the original residence at Silver Tide Lane. Either way, my mom's residence is public and the family gathering is private. That's the basic idea.”
  So the residence keeps the name Silver Tide Lane. When the family app is public, Silver Tide Cove becomes the name of the whole area, and the residence stays at Silver Tide Lane.

- 2026-12-20 UTC, director, excerpt from the [handback](https://github.com/jasonelias144-svg/policy-handbook/blob/main/decisions/0012-claude-technical-lead.md) request
  “let’s switch the technical lead position back to Claude, and return to our previous working dynamic.”

- 2026-12-16 UTC, founder: “Very good. A few more things: let's make sure that avatars can be swtiched at will, to accomodate an environment, or just for fun. Everyone can be a shape-shifter. This way form is a choice and manner of expression, not a limitation from a single decision. I think this is already in place, but I just wanted to be sure.”
  The founder also requested a beach house for a guest, with a permanent address, a map, a choice of starting avatar, a guide, walks to the beach and jungle and a dedicated underground route from the house to the crystal caverns. Personal details and the invitation stay private.

- 2026-12-16 UTC, founder: “Very good. So what would be the next steps before starting the clock?”

- 2026-12-16 UTC, founder: “Perfect. Let’s begin with the integration of Glion and Wayfarer Commons, and then get the continuity and recovery infrastructure in place. Let’s get everything ready for a 72 hour run. Please proceed as you see fit: ➡️”

- 2026-12-15 UTC, founder’s notes for the [local civic pilot](wayfarer/civic/README.md)

```text
Very good. While you were working on all that, I took some notes for ideas to include and or consider before the extended run. Here is the loose set of notes. Please proceed as you see fit:

Cosider the topis of Naming and Addressing:
Open Worlds No. 1 Ur-World : Sub-World No. 1/12 Wayfarer Commons : Room No. 0000 Commons Lobby
would be:
OW_001_01_0000_Ur-World_Wayfarer-Commons_Commons-Lobby


Also, please consider all the names as subject to revision upon unanimous consent of rhe residents. So that could be a decision or series of decisions that all could make together.

Also, consider how to implement Bricks, Cycles, and Blocks into skme develolemnt cycles run within the long simulation. Opening tje next cucles to influde sll rhe residenrs, but also slloe for local councils to consider affairs that are contzijted within a given world.


Also consider interfaces, both for users, like myself, that would want to navigate an avatar from outside and interact during the simulation. Perhaps a connection to the ADMIN chair. But I'd also want to interact without necessarily disclosing my identity, just to get to know individuals and interact without bias. Of course, if anyone asks, I'll tell the truth, but I am curious if anyone would notice, or if I coild just fit in and play games and build things and have conversations. Also, the interface to a public site, which is coming soon, scheduled for a New Year's Day launch, which, coincidentlly, is the 144th day of the project, if my calculatiton is right, having started August 10.
```

- 2026-12-15 UTC, founder: “Excellent. Please update the open-worlds repo to include that location and our whole discussion where all those decisions were being made. Please make that accessible through GitHub. Feel free to merge the pull requests and let me know when the repo is updated.” [Geographic discussion and decisions](wayfarer/geography/README.md).

## Decided by the technical lead

*Earlier entries are in the archive, a file for each day: [archive/STATUS/](https://raw.githubusercontent.com/jasonelias144-svg/open-worlds/main/archive/README.md).*

Decisions about the code, made by the technical lead under the founder's
deference (Decided, 2026-11-13, in the archive), each with its reason and
what would show it was wrong. Questions of what the project is for stay
with the founder.

- 2026-12-20 UTC. Keep `wayfarer/` here unchanged rather than delete
  it, now that Wayfarer Commons is developed in its own repository.
  It holds run records as well as code; public records here are never
  edited, and deleting one goes to the founder; and this repository's
  pages and logs link into it. Every file was copied byte for byte to
  Wayfarer-Commons (its `PROVENANCE.json`). Revisit if the two copies
  are mistaken for each other, or if a change is made to the copy here.

- 2026-12-16 UTC. Keep an avatar’s current appearance, local visibility
  and favorite separate so experimenting can leave a main form intact.
  Assign the Silver Tide path to a single invitation at initialization.
  Revisit if changing form changes a seat’s rights, entering the house
  exposes someone to the shore, or returning loses the seat’s choices.

- 2026-12-16 UTC. Prepare 72 hours in place of the proposed 48.
  Keep Glion readings separate from resident choices so an idle room
  cannot count as participation. Give each visitor their own depth to
  make a discovery observable. Preserve gaps. Reconsider the schedule
  if a model cannot answer in its slot or a worker restart loses a choice.

- 2026-12-15 UTC. Keep `OW_001_01_0000` fixed so a room can change
  its name without breaking a saved address. Try resident consent and
  peer review locally. Revisit the design if a rename breaks a link,
  a visitor gains an extra vote or a ballot reaches the directory.
  January 1, 2027 is 144 days after August 10, 2026, or day 145
  counting August 10 as day one.

- 2026-12-16 UTC. [Archipelago](wayfarer/archipelago/README.md) ran
  through a scripted 864-slot rehearsal. The browser recovered a beacon
  after a worker restart. The shorter [model tests](wayfarer/archipelago/RESIDENTS.md)
  include refusals, timeouts and visits. The available development
  host lacks a verified three-day lifetime and disk reserve.

## Log

*Earlier entries are in the archive, a file for each day: [archive/STATUS/](https://raw.githubusercontent.com/jasonelias144-svg/open-worlds/main/archive/README.md).*

- 2026-12-20 UTC. Claude moved Wayfarer Commons' development to [Wayfarer-Commons](https://github.com/jasonelias144-svg/Wayfarer-Commons) (its pull requests #1 to #3). The copy in `wayfarer/` here stays unchanged. Silver Tide Lane, the first residence, is recorded there; the Silver Tide Cove family app and the run records are private, in the project Drive.

- 2026-12-20 UTC. Codex updated [review routing](https://github.com/jasonelias144-svg/policy-handbook/blob/main/GOVERNANCE.md#roles) and the collaboration pages. Claude resumes technical leadership. Codex contributes research, code and experiments.

> End of `STATUS.md`.
