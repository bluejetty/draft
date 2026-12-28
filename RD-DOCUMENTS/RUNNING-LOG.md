# RUNNING LOG — mistakes found in use, and how they were fixed

jb, 16 Dec 2026: "ok do you want to make the RUNNING LOG and next time i find
mistakes i'll ask you to log them there".

This is the readable record of what went wrong **while drafting real
houses**, and what was done about it. The commit history has every change;
this has the ones that came from using the program, in a few lines each, so
a new session (or jb) can see what has already been found and fixed.

## How to add an entry

- **Newest first**, under the right section.
- **No client names, addresses, legal descriptions or permit numbers.** Name
  a house by a short label (the file name, e.g. TIMBERHOUSE), never the owner.
- Each entry has five lines:

```
YYYY-MM-DD  SHORT TITLE (HOUSE LABEL)
Seen:   what jb saw, in his words where possible.
Cause:  why it happened.
Fix:    what changed, and the PR.
Guard:  the test (or harness check) that stops it coming back.
```

- A mistake not fixed yet still goes in, with `Fix: open` and what is known.
- **HOUSE TEXT** mistakes go in their own section. When one is fixed, the
  AI instructions (`house-text-ai/ROUGH-DRAFTER-HOUSE-TEXT-INSTRUCTIONS.txt`)
  get a "not this ... this" line in the same change, and a convention that
  changes is noted here with why. The instructions file stays the one place
  the conventions are written; this log is how they got there.

---

## Drafting

```
2026-12-27  HATCH SCALE ONLY SIZED CONC AND GRASS (TIMBERHOUSE)
Seen:   "in the details or maybe in general ... i need to be able to change
        the hatch scales".
Cause:  the box stood under all sixteen hatches; the dots and the eight
        exterior finishes never read it.
Fix:    render-2d.js passes the shape's scale to both.
Guard:  tests/shape-hatch.spec.js.
```

```
2026-12-27  A HEEL FIGURE TYPED INTO THE FASCIA BOX (OBJ / PROP)
Seen:   "the spacing in the menus makes it seem like the boxes are the wrong
        thing, can we fix that spaceing so the word is tighter to its text
        box and space on the other side".
Cause:  each label stood as close to the box above it as to its own.
Fix:    2 px under a label, 12 px over it, in the OBJ / PROP window and the
        left rail alike (model.css .props-title). PR #1759.
Guard:  tests/props-label-spacing.spec.js.
```

```
2026-12-26  THE SECOND UNDO LEFT THE DIMENSIONS BEHIND (FOUND BY A TEST)
Seen:   not seen by jb; found testing the interior row on suites. Two moves
        with AUTO DIMS on, two UNDOs: the walls went back and the strings of
        the first move stayed.
Cause:  each re-lay made a new list of dimensions, and the step before still
        held the old one, so its UNDO took nothing off the drawing.
Fix:    the list is thinned where it stands (model/12 keepDims). Branch:
        claude/auto-dims-suite-walls.
Guard:  tests/auto-dims-suite-walls.spec.js "two moves of a wall".
```

```
2026-12-27  R DID NOT OPEN THE LENGTH BOX ON A SECTION (TIMBERHOUSE)
Seen:   "i'm trying to draw a line in the section but it isn't brining up
        the length box when i click R".
Cause:  the LENGTH box only knew the runs drawn on a plan. A LINE or SHAPE
        on a section or elevation is kept apart, and was never offered.
Fix:    with one in hand on a view the box opens to R or a digit; ENTER
        puts the end that far along the way the hand points.
Guard:  tests/section-typed-length.spec.js.
```

```
2026-12-24  A SHOWER STUCK WHERE THE 2X4 MEETS THE 2X6 (NORTH POINT)
Seen:   "i am trying to move this shower so it is back against the hallway
        wall (to the left) but it is getting stuck where the 2x4 wall meets
        the 2x6 wall ... make it so it can go past that point".
Cause:  a piece was held between the ends of the one wall it stands on,
        though the next wall carries the same flat face on; and a piece held
        by its side was drawn no further than its own wall's end.
Fix:    it slides on along the next wall when the faces are flush, up to the
        wall that stops it, and belongs to that wall once its middle is on
        it (fixture-geometry.js flushRun). Branch:
        claude/slide-past-wall-joint.
Guard:  tests/fixture-slide-past-joint.spec.js

2026-12-24  2ND FLOOR DIDN'T SHOW THE FLOOR AND ROOF BELOW (NORTH POINT)
Seen:   "on the second floor can we show the outline of the main floor in a
        grey, light line (or maybe should show a light line for the roof too
        ...)", "just the ext wall ... so then the construction plan gets
        printed it will show too"; BG on ROOF PLAN "doesn't seem to show".
Cause:  the light line of the floor below, and BG, both read this drawing's
        own work, and a compiled plan is all holograms.
Fix:    each building brought in shows its storey below as a light outline,
        with its lower roofs in grey, on MODEL and on the sheets
        (hologram.js paintBelow); the sheet's window takes them in; BG shows
        the buildings, without suites or words. Branch:
        claude/fervent-cori-ne62q1.
Guard:  tests/hologram-below.spec.js.
```

```
2026-12-27  TO FRONT LEFT A LINE BEHIND THE WALL (TIMBERHOUSE)
Seen:   "i drew a line but it is hiding behind, can i have somewhere to
        'object to top'".
Cause:  ORDER sorted a thing among its own kind only, and walls paint after
        every line.
Fix:    TO FRONT puts a line or a hatched shape over the walls, under the
        dimensions; TO BACK under everything; NORMAL undoes it. MODEL and
        the sheets alike (drawOrder on the record).
Guard:  tests/order-front-back.spec.js.
```

```
2026-12-24  REFRESH LEFT THE SUITE'S SHELF ON THE OLD DRAWING (NORTH POINT)
Seen:   "when i REFRESH it should replace the wider previous 1BDphase2
        hologram with the new one ... it looks like the update happened on
        the actual plan, but the suite file still looks like the old wider
        one".
Cause:  a suite's shelf was only filled when the plan was opened; REFRESH
        changed the copies on the plan and never the shelf.
Fix:    REFRESH makes the shelves again from the plan (model/16
        reshelveHolograms). A shelf changed and not saved is kept beside the
        new one. Branch: claude/refresh-updates-shelf.
Guard:  tests/hologram-shelves.spec.js
```

```
2026-12-27  THE SHEETS WERE GONE FROM INSIDE A DETAIL (TIMBERHOUSE)
Seen:   "when i went to the construction layout the model pages aren't here
        how come?" -- and "how do i go back to the model area?".
Cause:  a detail is drawn in the library's own file while the house waits, so
        CONSTRUCTION LAYOUT opened the library's blank sheet; and BACK TO HOUSE
        scrolled away with the pane.
Fix:    leaving the library for another page keeps it, brings the house back
        and opens the page on the house; the button stays on screen.
Guard:  tests/details-strip.spec.js.
```

```
2026-12-18  SAVE AS DID NOTHING IN THE WIREFRAME (NORTH POINT)
Seen:   "can we allow the user to SAVE AS in the wireframe too".
Cause:  the WIREFRAME page (BONEYARD.html) never wired its top bar's file
        row, so shell-bars.js greyed NEW, OPEN, SAVE and SAVE AS there.
Fix:    the page wires them through file-row.js, as SPECS does: SAVE AS
        waits for the page's last write and downloads the drawing with it;
        NEW goes through MODEL's blank and comes back. PR: wireframe-save-as.
Guard:  tests/boneyard-file-row.spec.js (a wall pushed, then SAVE AS: the
        pushed wall is in the file).
```

```
2026-12-24  AN OLD SUITE WOULD NOT GO, OR COME BACK NEW (NORTH POINT)
Seen:   "is there an easy way to delete holograms so i can see that it is
        gone before i bring in another one", and the one brought in did not
        look updated. "delete all of one certain TYPE of hologram and take
        them all out of the drawing".
Cause:  the X on a shelf square closed the shelf and left its copies on the
        plan; copies deleted one by one left the old shelf up, and BRING IN
        never made it again.
Fix:    DELETE ALL on a file's HOLOGRAM card, and DELETE IT AND ALL ITS
        COPIES on the X's question, take the copies and the shelf together;
        BRING IN puts the new file on its shelf. Branch:
        claude/remove-suite-file.
Guard:  tests/hologram-shelves.spec.js
```

```
2026-12-24  A DOOR HELD OFF THE WALL IT IS BESIDE (NORTH POINT)
Seen:   "this door i'd like to push closer to the top / seperation wall. but
        something is blocking it" -- a 2'-0" door stopped 7" short.
Cause:  its wall is butted into the side of the separation wall, sharing no
        corner with it, so that end read as free and kept a 6x6 post and the
        bearing back.
Fix:    an end that runs into another wall's side is met by it, and the door
        goes up to its face (geometry-2d.js teeReserveFt). Branch:
        claude/door-to-tee-wall.
Guard:  tests/opening-to-the-edge.spec.js; proto/opening-geometry-harness.js
```

```
2026-12-24  A CLOSET DOOR HELD OFF THE CORNER ABOVE IT (NORTH POINT)
Seen:   "can't move it too close to the upper wall but it will go all the
        way down to the lower wall" -- stopped 7" short at the top.
Cause:  the closet's thin front wall butts in at a corner, past where the
        upper wall's own line ends though inside its drawn body, so that end
        still read as free and kept a post back.
Fix:    a wall counts as solid out to its corner's outside face
        (geometry-2d.js teeReserveFt). Branch: claude/door-to-corner-tee.
Guard:  tests/opening-to-the-edge.spec.js
```

```
2026-12-24  A TYPED DISTANCE WAS DROPPED ON A WALL'S END NODE
Seen:   drag the node, M, 2', ENTER: it "only moves it to where the cursor
        position is (not the distance that was specified)".
Cause:  a wall with doors or windows on it writes the drag to UNDO as a
        batch; the typed distance watched the move inside it, so it read as
        something else done since, and the box did nothing.
Fix:    it watches the step on the stack, and settles the doors and windows
        again for where the typed distance leaves the end.
Guard:  tests/typed-drag.spec.js, an end node with windows on its wall.
```

```
2026-12-27  THE SAME SPEND SENT TWICE AT ONCE COULD BE TAKEN TWICE (FOUND BY A TEST)
Seen:   accounts-worker-harness failed about one run in fifteen: 130 paid bones
        left, not 135.
Cause:  the Worker looked for the spend's ref, then read the purse; the same
        spend landing between the two was not seen.
Fix:    the purse only changes if that ref is still not in the ledger.
Guard:  proto/accounts-worker-harness.js, the in-between case made every run.
```

```
2026-12-24  MOVE COULD NOT LEAVE A COPY BEHIND
Seen:   "in archicad if i press C (copy i can MOVE and item and leave one
        behind in the original position". Here it was COPY, PASTE, MOVE, and a
        door or fixture copied without its wall did not paste at all.
Fix:    K (COPY's key) tapped while a move is in hand: the copy lands where it
        is let go, the original stays. Not CTRL, SHIFT or ALT: in a drag they
        are SNAP OFF, the T-square and letting a corner go. model/41.
        Branch: claude/move-leaves-copy.
Guard:  tests/move-leave-copy.spec.js
```

```
2026-12-24  A WINDOW SLID PAST THE 1' LIGHT (NORTH POINT)
Seen:   "the 1' button doesn't work for when i move windows i noticed (it
        slides at 1/16" rate when its clicked)". 9'-0" became 9'-5 1/16".
Cause:  a door's or window's slide has its own code, for SELECT and for MOVE,
        and neither read the 1' light.
Fix:    lit, it goes by whole steps from where it stood; a snap still wins.
        Branch: claude/window-foot-steps.
Guard:  tests/opening-slide-snap.spec.js
```

```
2026-12-18  SAVE AS ON A SHELF SAVED THE WHOLE PLAN OVER A SUITE (1BDEN)
Seen:   "i accidentaly saved over my 1BDEN plan with a full plan" -- "i
        pressed the SAVE AS upper right" instead of SAVE SHELF.
Cause:  SAVE AS always writes the whole drawing, whatever the sheet shows;
        standing on a shelf, the name typed was the shelf's file.
Fix:    SAVE AS on a shelf (in a drawing with floors) now asks first:
        SAVE THIS SHELF -- NAME (lit, the default), SAVE THE WHOLE DRAWING,
        or CANCEL. PR: save-as-shelf-ask.
Guard:  tests/save-as-shelf-ask.spec.js; model-html-gestures declares the
        three new buttons.
```

```
2026-12-25  FLIP LEFT ARCS, SIGNS AND DIMENSIONS BEHIND (THE FULL AUDIT)
Seen:   every pickable item put through every command and its UNDO, the
        drawing read back. An arc flipped bent the wrong way; a wall flipped
        left its sign, outlet and window well on the old side; a dimension on
        a wall turned 90 closed to a dot, and UNDO left it so; a hologram
        with nothing on the level in view lost its place; a ceiling light
        stayed when the rest was moved; a mirrored suite's stair and arcs
        were the wrong hand on the elevations.
Cause:  a mirror changes left for right, and FLIP, MIRROR and the hologram
        each listed only some of what has a left and a right.
Fix:    model/09 turnArcsOver, crossHung, hologramSpread; model/15
        followDimLinks turns the dimension with its wall; hologram.js
        placed. Branch: claude/audit-flip-turn.
Guard:  tests/flip-keeps-the-hand.spec.js
```

```
2026-12-24  A SHOWER'S SIZE MARK WRONG, WHATEVER WAS TYPED (NORTH POINT)
Seen:   "the shower is marked wrong, and im not able to change the numbers"
        -- a 36 x 72 shower marked 36X36.
Cause:  it is attached by its side, so its depth lies along the wall, and the
        mark read the run along the wall as its width.
Fix:    the mark says the piece's own width (render-2d.js
        drawFixtureSizeMarks2D); vanities, cabinets and sinks attached by
        their side too. Branch: claude/shower-size-words.
Guard:  tests/size-marks.spec.js
```

```
2026-12-18  FRONT COLUMN'S UPPER PIECE NOT SHOWING (TIMBER)
Seen:   "the side thick line has returned but the front view column not
        showing still" -- on E1 the left stucco column stopped at the porch
        beam; above it the gable wall showed through.
Cause:  the rule that hides a face behind a nearer one (cut-view.js
        faceHidden) asked the porch roof's little front gable piece for its
        storey's plate (19'-5"), though the piece stops at 8'-6", so it
        "hid" the column's whole upper piece. The right column escaped only
        because it is drawn a quarter degree off square. Same mistake as the
        side view's (2026-12-18 COLUMN EDGE MISSING, carriesOn).
Fix:    a gable piece hides only up to its own top. PR: fin-front-gable-piece.
Guard:  tests/fin-corner-gable-piece.spec.js (front view, both upper
        column pieces outlined to their top).
```

```
2026-12-25  CTRL+SHIFT+Z DID NOTHING AFTER CTRL+Z (THE FULL AUDIT)
Seen:   REDO pressed after a plain UNDO: nothing, on every item in the
        program. It worked only after a jump in the UNDO / REDO list.
Cause:  each UNDO was noted as an edit, a new version at the front, so
        there was never a version ahead to step forward to.
Fix:    an UNDO moves the cursor back to the version it lands on and keeps
        what it undid ahead of it (model/16 historyUndone). The list also
        names elevators, signs, railings and floor holes, not "settings".
        Branch: claude/audit-redo.
Guard:  tests/history-tab.spec.js
```

```
2026-12-24  MIRROR LEFT A TOILET AND VANITY BEHIND (NORTH POINT)
Seen:   a washroom's fixtures wanted on the wall round the corner: "select
        the 1st point of the 'reflection line' ... then make a 45 line down
        to the right and press the mouse button and it mirrors to the other
        wall". "flip might work but we need a 45".
Cause:  MIRROR (J) refused a fixture whose wall was not picked with it, and
        FLIP only went left / right and up / down.
Fix:    the pieces come off their wall, mirror, and go onto the wall their
        back then stands against; FLIP has LINE / 45, which moves them.
        Branch: claude/mirror-fixtures.
Guard:  tests/mirror-wall-fixtures.spec.js
```

```
24 Dec 2026  NORTH POINT: A SUITE'S SINK GONE ONCE ON THE SHELL
Seen:  jb put his care room on the shell and "the sink isn't showing". Its
       vanity stands on the outside wall.
Cause: a suite wall that lines up with the shell's is left to the shell, and
       a fixture is drawn only when its wall is. The windows were handed to
       the shell's wall; nothing was done for the fixtures.
Fix:   the walls taken go along to the painter as `takenWalls`, to stand on
       and not to draw (hologram.js, layout-plan.js).
Guard: tests/suite-pieces-on-shell-wall.spec.js
```

```
2026-12-25  A WALL CORNER WALKED A HAIR EVERY PAINT (NORTH POINT, THE AUDIT)
Seen:   one suite wall's end stood somewhere new after every edit, always by
        the same hair and the same way. jb had asked "think i have a crooked
        wall again?" and found an extra 1/8" before.
Cause:  a room's corner saved a hair off a wall's end is joined to it when
        the file opens (a thousandth of a foot or closer), one point for
        both. Its link then stood it that hair off itself, every paint, and
        the wall went with it: up to 1/85" a paint.
Fix:    a corner that is its wall's own end stands off nothing (model/01
        followRoomLinks, and as the file opens, model/17). Branch:
        claude/audit-corner-creep.
Guard:  tests/room-corner-stays.spec.js
```

```
2026-12-24  THE WC TILE WENT OUTSIDE THE ROOM (NORTH POINT)
Seen:   "the flooring goes outside the WC" -- a thin wedge of tile under the
        bathroom's bottom wall.
Cause:  the room's ring is traced through wall ends welded up to 0.7' apart.
        A 2x4 partition ends beside a 2x6 corner, so the side between the
        welds leaned off the partition.
Fix:    the tile's corners are where its walls' own lines cross
        (geometry-2d.js loopOnWalls, used by render-2d.js wcTileRooms: the
        plan, the sheets and the 3D). Branch: claude/wc-tile-on-walls.
Guard:  tests/model-wc-tile.spec.js
```

```
2026-12-24  THE WC TILE COULD NOT BE PICKED (NORTH POINT)
Seen:   "i'm trying to select it but i'm not able to grab it", then "the
        flooring should lay itself but then be editable later by the user, he
        should be able to select it".
Cause:  the tile is found from the walls and fixtures, never stored, so there
        was nothing to pick. NO FLOORING on a WC's tag laid it straight back.
Fix:    a click takes it up as FLOORING (a room tag, its name off); put down
        untouched it lays itself again. Flooring picks from anywhere on it,
        and NO FLOORING in a WC stays bare (`bare` on the tag).
        Branch: claude/wc-tile-select.
Guard:  tests/wc-tile-select.spec.js
```

```
2026-12-25  RAILINGS AND DECK STAIRS PRINTED ON NO PLAN (THE AUDIT)
Seen:   a deck's railing and its stair stood on MODEL's FLOOR PLAN, FLOOR
        LAYOUT and SITE, and on the elevations; the CONSTRUCTION LAYOUT's
        plans had neither, and its SITE PLAN no deck. On NIGHT a deck
        stair's lines were dark on dark.
Cause:  their painters lived in MODEL's own page parts (model/25, 26), so
        the sheets had nothing to call. The ink asked for a colour name
        that does not exist (`draw-dsLine`) and fell back to near black.
Fix:    the painters moved to railings.js and deck-stairs.js (paintPlan2D),
        called by MODEL and by plan-composition.js; SITE PLAN draws the
        decks' outlines and stairs. SHOW LAYERS: with the stairs. Branch:
        claude/audit-print-rails.
Guard:  tests/deck-rails-on-sheets.spec.js
```

```
2026-12-18  SUITES INSIDE A PHASE WOULD NOT COME LOOSE OR FLIP (NORTH POINT COMPILED PLAN)
Seen:   "i can't move the suite to rest it outside the building ... and i
        can't seperate it from the exterior wall and move it to the other
        side and (autoflip it) to line up the ext walls".
Cause:  by design in the first cut (PR planner-nested): a suite inside a
        phase could only slide; the rest was refused.
Fix:    every tool works on it, in its phase's own file and frame (scopeOf),
        written into the phase's copy; a phase's switched-off suites are
        out of the way. PR: planner-nested-moves.
Guard:  proto/suite-plan-harness.js (flip, loose and land turned, park,
        paste across phases, change to, remove extras, line up, undo);
        tests/suite-planner-compiled.spec.js.
```

```
2026-12-24  "LINEBENDGRIPAT IS NOT DEFINED", OPENING E1 FROM THE LAYOUT
Seen:   the fault card "popped up" on MODEL.html?view=cut:E1.
Cause:  the page's script comes in 40 parts. The mouse moved over the drawing
        when part 16 was in and part 19, which it calls, was not. What
        follows the opening (part 17) could run ahead of part 22 likewise.
Fix:    until every part is in, the page hears no mouse and no keys, and what
        follows the opening waits (model/01 wholePage). Branch:
        claude/hands-wait-for-page.
Guard:  tests/hands-wait-for-page.spec.js
```

```
2026-12-25  A SIGN PRINTED ON NO SHEET (THE AUDIT)
Seen:   a SIGN stood on MODEL's elevations and in ROUGH 3D, not on the
        CONSTRUCTION LAYOUT's ELEVATIONS nor on EXT. FINISH.
Cause:  the elevation painter asks signs.js for the letters, and neither
        page loaded it. Nothing says so: a missing module draws nothing.
Fix:    both load it, draw again when the font is in, and a print waits for
        it (LAYOUT `_signsIn`). Fonts load for a hologram's signs too.
        Branch: claude/audit-print-signs.
Guard:  tests/signs.spec.js, "the ELEVATION sheet and EXT. FINISH draw the
        letters"
```

```
2026-12-18  SUITE PLANNER FORGETS THE FILE ON F5 (NORTH POINT COMPILED PLAN)
Seen:   "when i press F5 the file that is loaded is removed and goes to
        empty with no file loaded".
Cause:  the planner held the drawing only in the page; nothing kept it.
Fix:    the open file (and whether it has unsaved changes) is kept in the
        browser's IndexedDB after every change and opened again on a
        reload; CLOSE puts it away. PR: planner-remember-file.
Guard:  tests/suite-planner-compiled.spec.js (F5 keeps a slide; CLOSE
        asks, then stays closed; OPEN FILE replaces it).
```

```
2026-12-24  THE TOILET KEY GAVE A SHELF, AND BUILT-INS WOULD NOT GO OFF
Seen:   "if i select toilet it gives me a shelf instead"; "can't turn off
        the built in".
Cause:  the BUILD key with the toilet on it armed whatever fixture was used
        last, and a lit fixture button only ever armed itself again.
Fix:    that key gives a toilet; any lit fixture button pressed again goes
        back to SELECT. Branch: claude/fixture-buttons-off.
Guard:  tests/fixture-buttons-off.spec.js
```

```
2026-12-25  THE PDF PRINTED WINDOW SIZES WITH NO WINDOWS (NORTH POINT)
Seen:   ELEVATION E1 at 1" = 20': on screen the windows, in the PDF a row of
        "W 30 X 42" with the windows gone behind them.
Cause:  a tag that does not fit its window is drawn on a paper patch, off
        only when a foot is under half the tag's height; 1" = 20' is just
        over half. The patch is wider than the window and half as tall.
Fix:    off under three quarters (cut-view.js drawSizeTag): 3/32" and up
        keep every tag, 1/16", 1" = 20' and smaller draw the windows. A tag
        moved or sized by hand always draws. Branch:
        claude/audit-elevation-tags.
Guard:  tests/elevation-size-tags-move.spec.js, "on a small scale sheet"
```

```
2026-12-18  COLUMN EDGE MISSING ON THE SIDE VIEW (TIMBER)
Seen:   "on the side view the thick line is missing in that location" --
        the front stucco column's outside edge, from the porch roof up to
        the cap under the 2nd floor.
Cause:  the porch roof's little gable stands on the column's wall line,
        past its end. The edge rule (cut-view.js carriesOn) read it as
        covering the column's end up to its storey's plate (19'-5"),
        though the piece stops under its rake at 8'-8 3/4", so the end
        was taken for a wall carrying on and its line was left out. Not
        new: the same file drew it the same way on 1 Dec.
Fix:    a gable piece covers a neighbour's end only to its own top. PR:
        fin-corner-gable-piece.
Guard:  tests/fin-corner-gable-piece.spec.js on his file
        (proto/repro-jb-timber-fin-corner.draft, address and site notes
        taken out).
```

```
2026-12-17  SUITES INSIDE THE PHASES MISSING IN THE PLANNER (NORTH POINT COMPILED PLAN)
Seen:   "within Phase 1 and Phase 2 there are holograms placed ... but in
        the compiled plan those are dropped off"; PHASE 2 "look like a
        large square building with a T inside it".
Cause:  the SUITE PLANNER only read the file's own holograms. Each phase
        was one "suite", drawn with a rectangle round the whole phase, and
        the suites inside it were never looked at.
Fix:    a hologram holding suites is a BUILDING: its walls are drawn as
        shell, and its suites are shown, counted and checked, and slide
        along their walls. LOCK added for a finished phase (or picked
        suites), saved in the .draft. PR: planner-nested.
Guard:  proto/suite-plan-harness.js (compiled plan and LOCK checks),
        tests/suite-planner-compiled.spec.js.
```

```
25 Dec 2026 -- THE REAL ESTATE PLAN DREW AN EMPTY SHELL (NORTH POINT)
Seen:  in the full audit, a building with its suites and care rooms placed
       showed bare walls on the REAL ESTATE PLAN. jb: "Show suites there".
Cause: the suites are holograms, and that page never loaded hologram.js. A
       drawing made of holograms alone was offered no plan at all.
Fix:   hologram.js paintListing draws each as the house is drawn there: solid
       walls, no sizes, the page's own ink. The page frames them and gives
       their floors a plan. A customer's copy keeps TEXT OFF off
       (sheet-styles.js record).
Guard: tests/realestate-holograms.spec.js.
```

```
2026-12-24  THE WHOLE PLAN CAME IN WHERE A SUITE WAS PICKED (NORTH POINT)
Seen:  LAYOUT, + ADD VIEWPORT, OPEN A .DRAFT FILE, a suite's file, then a
       click on the sheet: the plan open here went down, twice.
Cause: nothing on the other file's list was picked yet, and a press with
       no pick put down this drawing's own floor. And the suites MODEL
       shows on shelves are not shelves in the file, so SHELVES was empty.
Fix:   that press puts nothing down and says to pick. Every suite of the
       plan is offered under SHELVES, and its window follows the suite.
Guard: tests/layout-from-other-file.spec.js
```

```
25 Dec 2026 -- ROOM NAMES PILED UP ON A SMALL SCALE SHEET (NORTH POINT)
Seen:  at 1" = 30' and smaller the room names cover the plan. jb: "don't take
       out tight names automatically, allow the user to adjust it or turn it
       off if he wants too".
Fix:   TEXT SIZE on a viewport's right-click menu, CONSTRUCTION LAYOUT and REAL
       ESTATE PLAN: room names, dimensions, notes and marks, and an elevation's
       window sizes, each - / + and ON / OFF. Saved on the viewport
       (`textSize`). Nothing is hidden or resized unless the user does it.
Also:  a hologram's words did not follow the sheet's zoom on screen, and its
       pass under an elevation reset the elevation's own text scale.
Guard: tests/sheet-text-size.spec.js.
```

```
2026-12-17  STAIR HOLE HARD TO PICK AND MOVE (NORTH POINT)
Seen:   "i'm still having a hard time selecting the 'stair hole' in the
        floor so i can either move the hole or move a point on the hole".
Cause:  a picked floor's or hole's corners were 7 px squares caught from
        11 px; a hole sits under its floor (and the joist callout), so a
        click took the floor; and a press-drag inside a picked hole opened
        a selection box instead of moving it.
Fix:    floor and hole corners draw 11 px and catch from 15 px. A
        DOUBLE-CLICK on a floor lights its holes with big nodes; a click
        then picks one, ESC or a click away puts them back. A picked hole
        drags whole from inside it (off its edges, which still push), with
        UNDO. PR: floor-hole-nodes.
Guard:  tests/floor-hole-focus.spec.js; stair-well-hand-edit and
        split-crossed-loop still pass (edges and shapes keep their reach).
```

```
2026-12-17  3D VIEWER SLOW TO OPEN A BIG SITE (NORTH POINT PHASE 2)
Seen:   "it takes about 30 seconds for it to load up in the 3d program".
Cause:  two clean-up passes after the build (seam blending, finish bands)
        compared every face with every other face in its plane; 21 suites
        made 49,000 faces, so the time went with the square of them.
Fix:    a grid of face boxes so each face asks only its neighbours
        (viewer/house-mesh.js boxGrid). 7.1 s to 3.5 s on the test box, the
        model face for face the same. PR #1622.
Guard:  fingerprints of the 3D output for PHASE 2 and all 63 proto/*.draft
        drawings, before and after; the viewer specs.
```

```
2026-12-16  STAIR HOLE JUMPED BACK AFTER IT WAS MOVED (TIMBERHOUSE)
Seen:   "the stair hole moved down previously, and i moved it back and then
        i moved down again into this position".
Cause:  a corner or edge dragged marked a stair's well handShaped; MOVE (and
        ROTATE, MIRROR, STRETCH, a nudge) of the whole well did not, so the
        next change to the stair cut it fresh round the flight.
Fix:    any move of the well on its own marks it, in the move's own UNDO
        step (model/11 holdMovedWells). PR #1619.
Guard:  tests/stair-well-hand-edit.spec.js "MOVE of a stair's well keeps it
        where it was put; a dimension on its corner rides; UNDO takes both
        back".
```

```
2026-12-16  RING ON THE CORNER, LINE LANDS OFF IT (TIMBERHOUSE)
Seen:   "the snap cirle works good but when the lineis placed its a bit off".
Cause:  with the protractor (45 / 30 steps) up, the hover ring lit the node
        but the press went down on the protractor's step: 0.6" to 1.6" off
        corners that were not dead on the step.
Fix:    a node the ring lights beats the protractor's step, for LINE and the
        drawing tools (model/10 drawPoint) and MIRROR / ROTATE picks
        (model/18 draftPickAt). PR #1619.
Guard:  tests/protractor-node-catch.spec.js.
```

```
2026-12-16  A PRESS NEAR A HOLE CORNER DIDN'T SNAP (TIMBERHOUSE)
Seen:   "i try to start a line on the node of the floor hole and it is off
        abit".
Cause:  a node caught from 2" on the plan, but never less than 4 px; at
        whole-floor zoom (about 25 px a foot) that was 4 px, so a press 5 or
        6 px off went down where the hand was.
Fix:    a node's floor is 8 px, but never past 6" on the plan (zoomed right
        out a foot is 8 px, and 8 px took the neighbouring corner of a
        one-foot jog), and never under 4 px. Yellow corners and faces keep
        4 px. PR #1619.
Guard:  tests/snap-settings.spec.js "zoomed in close a node reaches 16 px";
        proto/snap-strength-mutants.js; tests/entry-door-clear.spec.js and
        tests/roof-against-wall.spec.js (the one-foot jogs).
```

```
2026-12-16  DIMENSIONS DIDN'T STICK TO THE HOLE CORNERS (TIMBERHOUSE)
Seen:   "sometimes the dims don't stick to the floor hole nodes", and "if it
        moves the dims should also move too".
Cause:  a dimension end took hold of any hole corner within a foot, so an
        end that missed the corner (caught an edge or a cross line instead)
        rode the hole about 2" short of it. TIMBERHOUSE's dimension 75680 is
        one: redraw it.
Fix:    a dimension end holds a floor opening's corner only when it is on
        it (model/15 dimLinkAt). Ends on the corner already followed a moved
        hole. PR #1619.
Guard:  tests/stair-well-hand-edit.spec.js "a dimension end holds a hole
        corner only when it is on the corner".
```

```
2026-12-16  FLUSH / BEAM NAME SEEMED TO CHANGE SIZE WITH THE ZOOM (LAYOUT)
Seen:   "the text for FLUSH BEAM etc changes size as i zoom in and out can
        we make it fixed size".
Cause:  the letters already scaled with the sheet, but their 5 px gap to the
        beam line did not, so zooming in walked the words onto the line and
        zooming out floated them off it.
Fix:    the gap and the FLUSH / DROPPED click box scale with the letters
        (render-2d inkOf). PR #1620.
Guard:  proto/render-2d-harness.js "beam tag gap", and its mutants.
```

---

## HOUSE TEXT

Nothing logged yet.
