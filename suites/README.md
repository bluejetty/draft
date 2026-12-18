# suites/index.html — the SUITE PLANNER

**jb, 17 Dec 2026**, on North Point:

> *"create another small 'side program' ... would only show very basic black
> and white PLAN view for each floor level ... and i can place and move around
> the SUITES. then on the side area it would have a short menu that shows each
> hologram, how many, and when they pick one, all of that TYPE of hologram
> would light up (maybe make the 'light up' different colors for each type and
> allow them to LIGHT up multiple types at a time"*

A **separate program**, like `viewer/` and `neighborhood/`: nothing else in
the repo loads this folder, so deleting it leaves every other page working.
It is for the drafter's **customer**: they open the building's `.draft`, see
where every suite stands, and send the file back. It borrows the drafter's own
modules from the folder above — wall types, wall faces, the hologram
placement — so a suite stands here exactly where MODEL draws it.

## Stage 1

- **OPEN FILE** — a `.draft` or a SAVE AS ZIP, or drop either on the page. A
  locked copy is refused in plain words: it is sealed, and only the drafter
  can open it.
- **The floors one above the other**, top floor first (*"main on bottom and
  2nd floor on top"*). One camera for all of them, so they stay lined up.
  **FULL SCREEN** on a floor shows it alone to zoom further (*"bring up only
  one on screen ... to full screen"*); **ALL FLOORS** or Escape brings them
  back.
- **SUITES**: each type with its count and how many are on each floor. Press
  a type to light every one of them up in its own colour; several at once.
- **CHECK**: suites stacked on each other (the same suite twice in one spot,
  which nobody can see on a plan) and suites overlapping. **FIND** takes the
  view there.
- **SAVE .DRAFT** — the building back out, for the customer to keep and send
  to the drafter. **OPEN IN 3D** — the 3D viewer in a new tab, with the
  building as it stands (the same hand-over MODEL's OPEN IN 3D uses).

## Stage 2

- **MOVE** — tap a suite to pick it (SHIFT or CTRL adds one); drag it and it
  slides along its outside wall (the suite's thickest wall, its ICF front).
  It never overlaps another suite or runs into the shell's walls, and a gap of
  2 ft or less to either neighbour closes (*"click them together"*); otherwise
  it lands on the half inch. **SELECT JOINED** picks the whole row it is in
  (neighbours within 6") to slide together. **UNDO** / Ctrl+Z takes back each
  change. A suite on two floors moves on both.
- **CHECK** gains **REMOVE EXTRAS** for a stacked suite: the hidden copies
  come out, the one on top stays. UNDO puts them back.
- **AREAS** (*"leave a space with no suite and then mark it 'nurse area' or
  'lounge area' or 'office' etc."*) — press a name (NURSE STATION, LOUNGE,
  OFFICE, ELEVATOR ... or OTHER to type one) and tap the floor. Drag it,
  RENAME it, DELETE it. Each is written as an ordinary MODEL note on that
  floor's plan, no leader, so the drafter opens the file and finds them
  standing on his plan. A note the drafter wrote is shown but never moved.
- SAVE .DRAFT lights up while there are changes not saved, and the browser
  asks before closing the page on them.
- **LINE UP** (jb, on PHASE 2: *"this 1 BD sticks out a bit on the ext
  wall"*) — CHECK lists a suite whose outside wall is within a foot of the
  shell's but not on it (MODEL's own test, hologram.js `suiteSnap`), and
  LINE UP slides it on. UNDO takes it back.

## Putting suites down (17 Dec 2026, later)

One route for all of these (`suite-plan.js` `settle`): the suite's middle
where it was put, its outside wall lined up on the nearest exterior wall of
the same make (MODEL's `suiteSnap`), turned to face that wall if the far one
is nearer, slid to the nearest spot where it overlaps nothing, and clicked to
a neighbour within 2 ft. A spot it cannot have is said; nothing is left
behind. Each is one UNDO.

- **COPY / PASTE** (Ctrl+C / Ctrl+V): PASTE, then tap the floor. Another
  floor works; a two-storey suite keeps its floors together.
- **DRAG FROM THE MENU**: press a type in SUITES and pull it onto a floor. A
  tap still lights it up.
- **CHANGE TO**: with one suite picked, a chip for every other type; it
  becomes that type where it stood.
- **LOOSE**: a suite pulled more than 4 ft off its wall comes loose. Let go
  within 6 ft of an exterior wall and it goes on that wall; anywhere else it
  is PARKED where it was let go (not on another suite), to be put on later.
- **FLIP**: the picked suite mirrored side to side along its wall.

## A compiled plan, and LOCK (17 Dec 2026, later)

jb: "within Phase 1 and Phase 2 there are holograms placed ... in the
compiled plan those are dropped off ... can we keep the multiple levels of
holograms so the suites will also show up?" -- and PHASE 2 looked like "a
large square building with a T inside it". Then: "phase 1 is completed so we
should have the ability to LOCK that phase one suites in so they can't be
moved by the user".

- A suite hologram that holds suites of its own is a **BUILDING**
  (`suite-plan.js` walk, up to `NEST_DEPTH` 3 deep). Its walls are drawn as
  shell -- black, no rectangle round it, not a type in the menu -- with its
  name over its top edge. That rectangle round the whole phase was the
  "large square".
- Its suites are pieces like any other, id `BUILDING/suite` (hologram.js's
  own naming), placed through every hologram they sit in and their
  levelMaps. They are counted, lit, stacked and overlap-checked with the
  rest.
- One inside a building does **everything** a suite of this file does
  (18 Dec 2026, jb: "rest it outside the building ... move it to the other
  side and (autoflip it)"): slide, pull loose and park, land on another
  wall turned to face it, FLIP, COPY / PASTE (into whichever building the
  spot is in), CHANGE TO, REMOVE EXTRAS, LINE UP. Each is worked in that
  building's own file (`suite-plan.js` scopeOf: its walls, suites, floors
  and frame), with the suites it switches off (hiddenInside) out of the
  way, and written into the building's copy inside this file. **A REFRESH of the building in MODEL brings back
  the phase file's own places**, so a move made here has to be carried into
  the phase file to keep it.
- **LOCK**: `locked: true` on a hologram, saved in the .draft and kept by
  MODEL (drawing-format.js). The BUILDINGS group locks a whole phase; the
  LOCK button locks picked suites. A locked suite does not slide, flip,
  change or line up, and a press on it doesn't pan. It can still be copied:
  the copy is free. Each lock is one UNDO.

## The file stays open through a reload (18 Dec 2026)

jb: "when i press F5 the file that is loaded is removed ... can we make it so
it stays in the browser unless the user opens a new one, or maybe close it
out by different method" -- "or both". The open drawing, its name and
whether it has changes not saved to a file are kept in this browser
(IndexedDB `draft-suite-planner`, its own database, not MODEL's store),
written a quarter second after every change. A reload opens it again and
says so; OPEN FILE replaces it; **CLOSE** forgets it, asking first when
there are changes not saved to a file. UNDO's history is not kept. The
leave-the-page warning now only comes when the browser could not keep it.

## DELETE (18 Dec 2026)

jb: "allow the user to select a suite/hologram and then press DELETE or
BACKSPACE to delete the hologram". The picked suites come out of the file
(out of their phase's copy, inside one) on DELETE, BACKSPACE or the DELETE
button in MOVE; one UNDO puts them all back where they were. A locked suite
is refused. An AREA picked takes the key first, as before.

## NOTES / CALC and ONLINE (18 Dec 2026)

jb: "can we add a notepad like on the rough3d and allow me to put in a
password so i can save the NORTH file online and i can just give shawn a link
that he can open and the file will already be saved for him... and then he
can save it to his computer or change it and save that one to his computer".

- **NOTES / CALC** is the 3D viewer's pad (`viewer/notepad.js`, with
  `calc-engine.js`), the same five pages under the same keys, so what is
  typed in MODEL, the viewer or here shows in all three.
- **ONLINE** shows only while `3DBONES` is on lines 1 to 5 of the pad's
  page 1, as MODEL's ONLINE and the viewer's PROJECTS. **SAVE ONLINE** puts
  the open plan in the projects folder (`workers/projects/worker.mjs`)
  under a name, with the **upload password** (the same one, remembered in
  one place for all three), and gives the link: this page with `?p=NAME`.
  Saving again replaces it.
- **The link** opens the plan for anyone, no password. Changes stay in that
  browser (kept through a reload, the same as any open file) and SAVE .DRAFT
  gives a file. A browser holding the same plan with changes not yet saved
  to a file keeps them rather than taking the drafter's copy; CLOSE, then
  the link, gets the latest.
- A plan name that also has a 3D **customer copy** hands that locked copy
  to anyone without the password, which the planner cannot open: give the
  planner its own name (`north-point-plan`).
- Saving online is allowed from roughdrafter.com and ruffdrafter.com, and
  from draft.bluejetty.ca once the Worker is re-pasted with this change (or
  `ALLOWED_ORIGINS` set to `https://draft.bluejetty.ca` on it). Opening a
  link works from anywhere.

## Coming

- **UPDATE TYPE** from a newer file of it. Opening a phase from the site
  file it sits in.

What it writes into the drawing: a suite's place (`x`, `z`, its turn and
mirror), suites added by COPY / PASTE and the menu, a suite's type by CHANGE
TO, suites taken out by REMOVE EXTRAS, and area notes. Everything else goes back out exactly
as it came in.

## Fast, on purpose

jb: *"make this one really simplistic ... so it operates quickly and won't
stall or be choppy to annoy the client"*. Everything about the drawing is
worked out once, when the file opens (`suite-plan.js` `read`): the floors,
every suite's rectangle and wall blocks, the counts. A frame only fills those
shapes, one path per colour; nothing is drawn for a suite off the screen; and
a frame is only drawn when something changed, once per screen refresh.
jb's 21-suite PHASE 2 opens in about a tenth of a second.

## Files

- `suite-plan.js` — the arithmetic, no page: floors, suites, counts, stacks,
  overlaps, wall blocks. Checked by `proto/suite-plan-harness.js`.
- `planner.js` — the page: drawing, the menu, open / save / 3D.
- `index.html` — the markup and ROUGH 3D's look (*"make the layout similar to
  rough3d"*), with one side menu (*"maybe only one side menu"*).
- Tests: `tests/suite-planner.spec.js`, on the building in
  `proto/suite-planner-fixture.js`.
