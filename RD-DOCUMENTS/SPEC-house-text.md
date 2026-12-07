# SPEC: the HOUSE TEXT

A house written out as plain text on the NOTES pad, and read back in.
**HOUSE TO TEXT** writes the open house onto a NOTES page. **BUILD FROM TEXT**
reads the page showing and builds that house in a new drawing. **WALL
NUMBERS** puts each wall's name on the plan, so a line of the text can be
found on the sheet.

jb, 4 Dec 2026: "a text file description of the house that we could copy and
recreate the house". jb, 6 Dec 2026: "can we add more detail to how the house
is described need garage for sure. kitchen cabinets and fixtures too ... decks
also outside ... you will need to keep the info organized".

The rules live in `house-text.js`, which is pure and proved in
`proto/house-text-harness.js`. The build lives in `model/30-house-text.js`,
tested in `tests/house-text.spec.js`.

## How a text is laid out

The sections always come in this order. A section left out means "the
autohouse's own": with no DOORS section, for example, the autohouse's doors
stay.

| # | Section | What it says |
|---|---|---|
| - | top lines | `ROUGH-DRAFTER HOUSE`, then `NAME`, `TYPE`, `GARAGE`, `FRONT` |
| 1 | `OUTLINE` | the house walls 1, 2, 3 ... as compass legs |
| 2 | `HEIGHTS` | the PROJECT numbers: walls, joists, foundation, slab, footing |
| 3 | `ROOF` | pitch, overhangs, raised heel, gables |
| 4 | `GARAGE OUTLINE` | the garage's walls G1, G2 ..., its wall height and roof |
| 5 | `INSIDE WALLS` | A walls: each starts on an outside wall |
| 6 | `FREE WALLS` | B walls: each starts off a wall named above |
| 7 | `DOORS` | EXT / INT / OVERHEAD, size, wall, distance |
| 8 | `WINDOWS` | size, wall, distance, sill, SINGLE / DOUBLE / TRIPLE |

The same style holds everywhere:

- One thing per line. A keyword first, then its numbers.
- Walls are named the same way in every section: `1 2 3` for the house
  outline, `G1 G2` for the garage, `A1 B1` for inside walls (`A3.2` is A3's
  second leg). `2ND FL` in front of a line puts it on the 2nd floor.
- Directions are the plan's compass, N up: `N S E W`, the 16 points, or
  bearings like `N 30 E`.
- Lengths in feet are the drafter's: `40'-0"`, `40-0`, `8'-1 1/8"`, `12.2m`.
  Door and window sizes are inches, width X height: `36" X 80"`.
- `AT` is always measured from the start corner of the wall named. For a
  door or window it runs to the middle of the opening. For an inside wall it
  runs to the near face.
- Anything in (brackets), and anything after a `#`, is a note to the reader.
  The builder skips it.

## The top lines

```
ROUGH-DRAFTER HOUSE
NAME      SMITH HOUSE
TYPE      2 STOREY            BUNGALOW or 2 STOREY (BILEVEL later)
GARAGE    ATTACHED            NONE, ATTACHED or ATTACHED ROOM OVER (2 STOREY only)
FRONT     E                   the way the front faces; a new drawing's is E
```

TYPE and GARAGE together pick the BUILD board's entry, for example
`2 STOREY + GARAGE`. A GARAGE other than NONE needs a GARAGE OUTLINE section.

## OUTLINE

The outside face of the house walls, walked clockwise from the front right
corner (standing in front of the house). Each row is a wall: its number, a
direction and a length. The walk must come back to its start.

```
OUTLINE
1   S         40'-0"
2   W         28'-0"
3   N         40'-0"
4   E         28'-0"
```

## GARAGE OUTLINE

The garage hangs off a house wall. `ON WALL n AT d` says where it leaves the
house, measured from that wall's start corner along the outside face. Then
the garage's own walls G1, G2 ... are walked as compass legs until the last
one stops back on the house's outside face, on the same wall or round a
corner. The run home along the house is not written, because it is the
house's own wall.

```
GARAGE OUTLINE
ON WALL 3  AT 4'-0"
G1  W   24'-0"
G2  N   24'-0"
G3  E   24'-0"
WALL HEIGHT    10'-0"         the garage walls (left out: lined up with the house ceiling)
PITCH          4/12           the garage roof
OVERHANG       1'-0"
```

WALL HEIGHT, PITCH and OVERHANG are PROJECT's ATTACHED GARAGE row. The
garage's doors and windows go in DOORS and WINDOWS by their G wall:

```
OVERHEAD  192" X 84"  WALL G2  AT 12'-0"
EXT        32" X 80"  WALL G1  AT 12'-0"
```

An OVERHEAD door goes only on a garage wall. With a DOORS or WINDOWS
section, the autohouse's own garage doors come off and the text's go on.

## Mistakes

The whole text is checked before anything is built. If there is any mistake,
nothing is built, and each mistake is listed under the pad by its line
number. The walls a mistake names light red on the plan.

## What comes next (one section at a time, one PR each)

1. GARAGE (this section).
2. Fixtures: kitchen cabinets, island, bathroom fixtures along named walls.
3. Decks outside, with railings and stairs.
4. A 2nd floor with its own outline (cantilevers, over the garage).
5. House stairs, then room tags.
6. Later: the bilevels, with a TYPE-specific layout (entry, landing).

HOUSE TO TEXT lists at the foot of its text what it could not write yet.
