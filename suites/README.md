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

## Stage 1 (this one)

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

## Coming

- **Stage 2** — select a suite and slide it along the wall; select a joined
  row and slide it as one; never an overlap.
- **Stage 3** — drag a suite type from the menu onto a floor: it finds the
  nearest place it fits, its outside wall against the shell's, and clicks
  against a neighbour within 2 ft.

What it will ever write into the drawing is a suite's place: `x`, `z`,
`angleDeg`, `flip`, `levelMap` (and, at stage 3, new suites copied from ones
already in the file). Everything else goes back out exactly as it came in.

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
