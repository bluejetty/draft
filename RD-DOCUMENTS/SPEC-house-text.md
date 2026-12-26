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
| 1a | `2ND FL OUTLINE` | the 2nd floor's own walls, when it is not the main floor's |
| 2 | `HEIGHTS` | the PROJECT numbers: walls, joists, foundation, slab, footing |
| 3 | `ROOF` | pitch, overhangs, raised heel, gables |
| 4 | `GARAGE OUTLINE` | the garage's walls G1, G2 ..., its wall height and roof |
| 4a | `GARAGE 2 OUTLINE` | a second garage (a duplex's), its walls H1, H2 ... |
| 5 | `INSIDE WALLS` | A walls: each starts on an outside wall |
| 6 | `FREE WALLS` | B walls: each starts off a wall named above |
| 7 | `DOORS` | EXT / INT / OVERHEAD, size, wall, distance, style (FRENCH, GARDEN ...) |
| 8 | `WINDOWS` | size, wall, distance, sill, SINGLE / DOUBLE / TRIPLE, SLOPED low-height LEFT / RIGHT (seen from outside; the size's height is the tall side) |
| 9 | `FIXTURES` | kitchen, bath and laundry pieces, each on a named wall |
| 10 | `DECKS` | decks off a house wall, their stairs and railings |
| 11 | `STAIRS` | the house's stairs, each down from its floor, placed by its top |
| 12 | `FLOOR BEAMS` | the beams over the main floor that hold up the 2nd floor, with their posts |

The same style holds everywhere:

- One thing per line. A keyword first, then its numbers.
- Walls are named the same way in every section: `1 2 3` for the house
  outline, `G1 G2` for the garage, `A1 B1` for inside walls (`A3.2` is A3's
  second leg), `D1.1 D1.2` for a deck's own edges. `2ND FL` in front of a line puts it on the 2nd floor.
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
BEAMS     N-S                 the way the floor beams run on the plan (left out: the long way)
```

BEAMS keeps the way the floor beams run, not where they land: the autohouse
still spaces them by the joist span. It is kept on the drawing, so a rebuild
of the beams and a turn of the plan keep it too. The garage's dropped beam
keeps its own rule (side wall to side wall).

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

## 2ND FL OUTLINE

When the 2nd floor is not the main floor's shape -- out over the garage,
cantilevered past a wall, short of a 1-storey part -- it gets its own
outline. START hangs its first corner off a main floor wall: AT along that
wall from its start corner, then OUT past its outside face (or IN). Then
its own walls, clockwise, back to the start.

```
2ND FL OUTLINE
START  WALL 1  AT 4'-0"  OUT 2'-0"
1  S  30'-0"
2  W  32'-0"
3  N  30'-0"
4  E  32'-0"
```

With a 2ND FL OUTLINE, `WALL n` on a `2ND FL` line (a window, an inside
wall, a fixture, a stair's top) is the 2nd floor's own wall n. The roof
goes over the 2nd floor as one, and what of the main floor and the garage
stands past it is roofed low, each piece dying flush into the 2nd floor's
wall. A house with a 2ND FL OUTLINE says `GARAGE ATTACHED`, not ATTACHED
ROOM OVER: the outline says what stands over the garage.

### LOW ROOF

A low piece of the main floor past the 2nd floor can be described its own
way, in the ROOF section, named by a main floor wall standing under it:

```
LOW ROOF ON WALL 2  SHED  WALLS 11'-1 1/8"  PITCH 3/12
```

`SHED` slopes it away from the 2nd floor's wall (that side flush and
high, the far side the eave, the two between rakes); `HIP` (the default)
hips it with the side against the 2nd floor flush. `WALLS` is its walls'
height when they stand taller than the storey's, built as a raised heel
on every edge but the one against the 2nd floor, so elevations and 3D
climb the wall finish up to it. `PITCH` is its own pitch; left out, the
roof's. Each low piece is dropped onto the main floor (drawn on the 2nd,
bearing on MAIN FL, red on the ROOF plan), and HOUSE TO TEXT writes one
LOW ROOF line for each.

### PORCH ROOF

A roof over a deck (jb, 11 Dec 2026: "the lower roofs ... should go out and
rest on the columns"), in the ROOF section, named by the deck edge it runs
out to:

```
PORCH ROOF ON D1.2  HIP  PITCH 2/12  OVERHANG 1'-0"
PORCH ROOF ON D1.3  SHED  FROM 2'-0" TO 14'-0"
```

It covers the ground from the deck edge named back to the house wall it
dies into (the 2nd floor's wall on a 2 STOREY, the main floor's on a
BUNGALOW), flush there and bearing on the main floor walls. `SHED` (the
default) slopes it away from the house, its two ends rakes; `HIP` hips its
ends; `GABLE` runs a ridge out to a gable over the deck edge. Its ends are
left open (GABLE WALL OFF), standing on the deck's posts: give the deck
`POST ON` lines where the columns are. `PITCH` and `OVERHANG` are its own
(left out, the roof's). `FROM d TO d` roofs only part of the edge, measured
from the edge's start. A deck running a sliver (1'-6" or less) past a
corner in the wall behind stops its roof at that corner; the overhang
covers the rest. Two porch roofs side by side: the smaller dies flush into
the bigger. The main floor under a porch roof takes no LOW ROOF of its own.
HOUSE TO TEXT writes each back.

### CANOPY

A little roof hung off a wall over a door, no deck or posts under it (jb,
11 Dec 2026: "the little low slope roof missing over that bottom middle
door"):

```
CANOPY ON WALL 1  AT 20'-0"  WIDE 6'-0"  DEEP 4'-0"  HEIGHT 8'-6"  PITCH 1/12
BASEMENT CANOPY ON WALL 3  AT 5'-0"  WIDE 10'-0"  DEEP 6'-0"
```

`WALL n` is a wall of the floor named in front (MAIN FL when none,
`BASEMENT` or `2ND FL`). `AT` is to its middle along the wall, like a door;
`WIDE` along the wall, `DEEP` out from the wall's outside face, and it must
stay off the house (in a recess it fits between the recess walls).
`HEIGHT` is its low edge over that floor; left out, 8'-0" or 6" over the
tallest door under it. `SHED` (the default), `HIP` or `GABLE`; `PITCH`
its own; no overhang unless `OVERHANG` says (DEEP is the whole roof). It
bears at its HEIGHT (roof.bearAtFt, cut-view roofBaseElev), not on a
storey's walls, and its ends are open.

## ROOF CHECK

The roof described a second way (jb, 11 Dec 2026: "describe the roof in
multiple ways so we can get it closer ... or have 2nd check"): heights read
straight off the elevations, in a section of their own.

```
ROOF CHECK
RIDGE    24'-6"
PLATE    19'-9 1/4"
2ND FL   10'-6"
MAIN FL  11'-2 3/4"  OVER BASEMENT
```

Each is over MAIN FL 0'-0", or `OVER BASEMENT` (the basement slab) for a set
whose elevation marks count up from the ground floor; `MAIN FL` is only
written OVER BASEMENT. `RIDGE` is the top of the highest house roof (not a
garage, porch roof or canopy), `PLATE` the top of the walls it bears on,
`2ND FL` / `MAIN FL` the floors' tops. The build measures the house it
raised and says, on the strip, each height more than 2" off and by how
much, or that every height is within 2". A `RIDGE` with no `PITCH` in the
ROOF section sets the pitch: the whole X/12 that brings the built ridge
nearest, said on the strip. HOUSE TO TEXT writes the section back from the
text it read; it does not measure a drawing into one.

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

### Garage gables

`GABLE ON` in a garage section gables the garage roof over the walls it
names (G walls; H walls in the GARAGE 2 OUTLINE). The garage is then
roofed on its own, square over its walls, its end against the house
dying flush into the house roof; every edge not named is a hip. A roof
edge standing over two garage walls (a stepped front) is a gable when
either is named.

```
GABLE ON       G2 G4
```

On a 2 STOREY, whose garage already has a roof of its own, the gables are
set on that roof as it stands.

### A second garage

A side-by-side duplex has a garage for each unit. `GARAGE 2 OUTLINE`
comes after the first and reads the same way: `ON WALL n AT d`, then its
own walls H1, H2 ... back onto the house, then PITCH, OVERHANG and
GABLE ON (WALL HEIGHT is the first garage's). Its doors go in DOORS by
their H wall: `OVERHEAD  108" X 96"  WALL H2  AT 6'-0"`. It needs the
first GARAGE OUTLINE and GARAGE ATTACHED, may not overlap the first, and
takes no ROOM OVER, inside walls or fixtures yet. With a second garage,
each garage and the house are roofed apart (the house roof is the house
alone, its wings in it), the garages each square, dying into the house.

### A gable on part of a straight side

Two outline walls may run on in one line (`2  N  20'-0"` then
`3  N  8'-0"`). The plan joins them into one wall, but the roof edge over
them is cut where they meet, so `GABLE ON 2` gables only wall 2's stretch
and wall 3's stays an eave (a duplex's side gable running on into its back
wing's eave). HOUSE TO TEXT writes the two walls back where the roof's
edge is cut.

### The room over the garage

With `GARAGE ATTACHED ROOM OVER` (2 STOREY only), `ROOM OVER` in the
GARAGE OUTLINE says how deep the room runs off the house wall the garage
stands against (whole feet, as the drag on the plan does; left out, the
autohouse's 18 ft or the whole garage when it is shallower):

```
ROOM OVER      14'-0"
```

An inside wall can start on a garage wall by its G name, on either floor:
`2ND FL  A1  WALL G1  AT 6'-0"  N 10'-0"`. AT runs from G1's start to the
inside wall's near face, as on a house wall.

## Door styles

A door takes the DOOR tool's style after its place: `SINGLE` (left out),
`FRENCH` (or `DOUBLE`), `GARDEN`, `SLIDE`, `POCKET`, `BARN`, `BYPASS`,
`SIDELIGHT`.

```
EXT  72" X 80"  WALL 4  AT 4'-6"  GARDEN
INT  60" X 80"  WALL A2  AT 3'-0"  FRENCH
```

## FIXTURES

Each piece stands on a wall, the same way a door does: its kind, its size
(width along the wall X depth off it, in inches), then `WALL n AT d` to its
middle. On an outside or garage wall it faces into the room. On an inside
wall, `FACING` says which side of the wall it stands on.

```
FIXTURES
SINK CABINET    36" X 24"  WALL 3  AT 6'-0"  BOWLS DOUBLE
DW              24" X 24"  WALL 3  AT 8'-6"
FRIDGE          36" X 30"  WALL 3  AT 18'-0"  NO UPPERS
ISLAND          72" X 24"  WALL 3  AT 8'-0"  OFF 3'-6"
TOILET          36" X 28"  WALL A1  AT 4'-0"  FACING N
2ND FL  VANITY  60" X 22"  WALL A1  AT 8'-0"  FACING S
```

The kinds are the FIXTURE menu's: CABINET, SINK CABINET, DRAWERS, DOOR BASE,
CORNER CABINET, FULL HT CAB, SINK APRON, FRIDGE, FRIDGE 30, STOVE, DW, ISLAND,
PANTRY, TUB, TOILET, SHOWER, STALL, VANITY, VANITY DRAWERS, PEDESTAL 24,
PEDESTAL 30, WASHER, DRYER, SINK LAUNDRY, SINK MOP, CLOSET, FIREPLACE,
PANTRY SHELF, CLOSET SHELF, SIDE PANEL, ROD. DISHWASHER, RANGE, BATHTUB and
WC also read.

The settings that can follow the place:

| Setting | For | What it does |
|---|---|---|
| `FACING E` | any piece on an inside wall | the side of the wall it stands on |
| `ATTACH LEFT` / `RIGHT` | most pieces | stands on its side against the wall |
| `NO UPPERS` | kitchen pieces | no upper cabinets over it |
| `BOWLS SINGLE/DOUBLE/RIGHT/LEFT` | SINK CABINET, SINK APRON | the bowls |
| `SINK 30"` | SINK CABINET | the sink size (18, 24, 30 or 33) |
| `NO SINK` / `WITH SINK` | VANITY, VANITY DRAWERS | the vanity's sink |
| `CORNER AT START` / `END` | CORNER CABINET | which end stands in the corner |
| `TAP AT START` | TUB | the tap at the near end |
| `OFF 3'-6"` | ISLAND | from the wall's face to the island |
| `OVERHANG FRONT 12" BACK 1" ...` | ISLAND | counter overhang per side (left out: the new-island counter) |
| `NO PONY WALL`, `DOUBLE SINK` | ISLAND | the island's pony wall and sink |

The app's own placement rules still apply after a build. A toilet's box
grows to 36" where there is room, and a piece pressed into a corner stands
1/2" off the other wall. So HOUSE TO TEXT may write a toilet wider, or a
cabinet 1/2" along, from the text it was built from.

Not written yet: a shelf's own shelf heights and rods, and a fixture on the
basement.

## DECKS

A deck hangs off a house wall the way the garage does: `D1 ON WALL n AT d`,
then its own edges as compass legs joined by `THEN`, until it is back on
the house's outside face. Its edges are `D1.1`, `D1.2` ... in the order
walked. The run home along the house is the house's own wall and is not
written. `2ND FL` in front of the deck's line puts it on the 2nd floor.

Every other line about a deck starts with its name:

```
DECKS
D1  ON WALL 3  AT 4'-0"  S 10'-0"  THEN W 16'-0"  THEN N 10'-0"
D1  DROP 3"
D1  SKIRT
D1  STAIR ON D1.2  AT 8'-0"  CLOSED RISERS
D1  RAILING ON OPEN EDGES
2ND FL  D2  ON WALL 5  AT 2'-0"  N 6'-0"  THEN E 12'-0"  THEN S 6'-0"
D2  RAILING ON D2.1  D2.3  METAL
D2  RAILING ON D2.2  FROM 0'-0"  TO 4'-0"  GLASS  HEIGHT 36"
```

| Line | What it sets |
|---|---|
| `DROP 3"` | the deck top below the floor inside (2" unless it says; up to 24") |
| `TOP VINYL GREY` | its walking surface: WOOD, COMPOSITE or VINYL, then a colour from that material's list (deck-finishes.js) |
| `SIDES PAINTED GREY` | its rim and skirt: WOOD, COMPOSITE or PAINTED, then a colour |
| `POST ON D1.1 AT d` | a post standing on the deck, `AT` from that edge's start corner, 3" in from the edge; it rises to the storey over it, with an AUTO footing under it (a front step's decorative post) |
| `SKIRT` | the deck skirt on |
| `STAIR ON D1.2 AT d` | a deck stair off that edge, square out from the deck; `AT` from the edge's start corner to the middle of the stair |
| `WIDTH 48"` | the stair's width (42" unless it says) |
| `CLOSED RISERS` | riser boards (open unless it says) |
| `RAILS BOTH SIDES` | a wood guard down each side of the stair |
| `RAILING ON OPEN EDGES` | a guard on every edge not against the house, left open at its stairs (the deck panel's RAIL OPEN EDGES) |
| `RAILING ON D1.1 D1.3` | a guard the whole length of each edge named |
| `FROM a TO b` | a guard along part of one edge, from its start corner |
| `METAL`, `GLASS`, `HEIGHT 36"` | the railing's style, glass infill, and height (3'-6" wood unless it says) |

The stair's pad and grade are the app's own: it reads the ground under the
pad when the stair is placed.

HOUSE TO TEXT writes `RAILING ON OPEN EDGES` when the railings are just
that: one kind, covering every open edge except at the stairs. Otherwise it
writes each edge, or `FROM .. TO ..` for part of one.

A concrete front step is a deck dropped near grade, `TOP VINYL GREY` and
`SIDES PAINTED GREY` with a `SKIRT`, its stair the step down.

Not written yet: the framing posts and beams under a deck, a deck that does not touch the
house, and a railing that is not on a deck edge (a stairwell guard).

## STAIRS

Each stair goes DOWN from the floor its line names, the way the app keeps
a stair: `MAIN FL` goes down to the basement, `2ND FL` down to the main
floor. Its TOP is the middle of the top step's edge (the nosing at the floor
opening), placed off an outside wall: `WALL n AT d` along from the wall's
start corner, `IN e` in from its outside face. `DOWN` is the way its first
flight runs.

```
STAIRS
MAIN FL  S1  U LEFT    WIDTH 3'-6"  TOP WALL 6 AT 20'-0" IN 9'-0"  DOWN S
2ND FL   S1  STRAIGHT  TOP WALL 6 AT 16'-0" IN 1'-6"  DOWN N  RAIL BOTH
```

| Word | What it sets |
|---|---|
| `STRAIGHT`, `L LEFT`, `L RIGHT`, `U LEFT`, `U RIGHT` | the shape, and the way an L or U turns walking down |
| `WIDTH 3'-6"` | the stair's width (3'-0" unless it says) |
| `RISERS 15` | the riser count (the fewest the rise allows unless it says) |
| `RAIL LEFT/RIGHT/BOTH/NONE` | the handrail side walking down (LEFT unless it says) |
| `WINDERS 2` or `3` | winders in place of an L or U's landing |
| `PUBLIC` | laid out by STANDARDS' PUBLIC stair numbers; PRIVATE when absent |

A text with a STAIRS section builds its stairs in place of the
autobuilder's, and cuts each one's floor hole where the text puts it. A text
without one keeps the autobuilder's stairs.

Not written yet: a stair's own landing sizes, each flight's own width, and
a stair from a split-level entry landing.

## FLOOR BEAMS

The beams on the main floor plan that hold up the 2nd floor, with the posts
under them, as a plan sheet shows them (jb, 7 Dec 2026). Each beam starts
off an outside wall the way a stair's top does: `WALL n AT d` along from the
wall's start corner to the beam's middle line, and `IN e` in from the wall's
outside face (left out, it is 0: the beam starts at the outside face, as a
wall-to-wall beam does). Then comes the way it runs (`N S E W`) and its
length. Beams are named `BM1`, `BM2` ...

```
FLOOR BEAMS
MAIN FL  BM1  WALL 2  AT 14'-0"  S 12'-0"  DROPPED  POST AT 12'-0"
MAIN FL  BM2  WALL 2  AT 14'-0"  IN 12'-0"  S 16'-0"  POST AT 6'-0"
MAIN FL  BM3  WALL 6  AT 20'-0"  N 9'-0"  POST AT 9'-0"
```

| Word | What it sets |
|---|---|
| `FLUSH` / `DROPPED` | in the joists, or hung under them (FLUSH unless it says) |
| `POST AT d` | a post under the beam, `d` along from its start; one line per post, and two beams meeting share one |

A text with a FLOOR BEAMS section builds its beams in place of the
autobuilder's rows over the main floor and the 2nd floor stair's side
framing. The beams under the main floor (the basement beam) still come from
the `BEAMS N-S` / `E-W` top line. On the plan they are drawn dash-dot as
beams ABOVE, with their posts.

Not written yet: beams under the main floor, beams that do not run square
to the plan, and beam sizes.

## The BASEMENT as a ground floor

A house standing up on its ground floor, with parking underneath (jb, 11
Dec 2026). `BASEMENT` in front of a line puts it on the FOUNDATION level's
BASEMENT (WALLS) plan, the way `2ND FL` puts a line on the 2nd floor. It
works on INSIDE WALLS, FREE WALLS, DOORS, WINDOWS and FIXTURES. On the
basement, `WALL n` is the foundation wall under main floor wall `n`, and an
inside wall's `AT` and first leg are measured from that concrete's inside
face.

```
GARAGE    BASEMENT

HEIGHTS
FOUNDATION WALLS   10'-0"

GROUND
ALL WALLS  DOWN TO SLAB

BASEMENT GARAGE
BG1  ON WALL 1  AT 0'-0"  WIDE 20'-0"  DEEP 24'-0"

INSIDE WALLS
BASEMENT A1  WALL 1  AT 20'-0"  N 24'-0"

DOORS
BASEMENT OVERHEAD  192" X 96"  WALL 1  AT 10'-0"
BASEMENT INT  32" X 80"  WALL A1  AT 12'-0"
```

| Line | What it does |
|---|---|
| `GARAGE BASEMENT` | no garage on the main floor; the bays are in BASEMENT GARAGE |
| `GROUND` / `ALL WALLS DOWN TO SLAB` | grade is the top of the basement slab, so the elevations and sections show the house standing up out of the ground (`ALL WALLS NORMAL` is the usual grade) |
| `BASEMENT GARAGE` / `BGn ON WALL n AT d WIDE w DEEP e` | a bay: a box off that wall's face, `AT` along the wall to its near side, `WIDE` along it, `DEEP` into the house. It is a GARAGE room tag with its area |
| `BASEMENT OVERHEAD ...` | a garage door in a foundation wall (on the main floor an OVERHEAD door still goes only on a garage wall) |

`FOUNDATION WALLS` is the height of the concrete, the pour only (jb, 11 Dec
2026: "the foundation should be 8ft concrete and then 1.5\" sill plate on
top"): 8'-0" for the usual pour, never 8'-1 1/2"; the build adds the
1 1/2" sill plate on top. The built foundation walls
take it, and so do the BASEMENT inside walls. Basement doors stand on the
slab and are drawn on the elevations, garage doors with their panels.

Not written yet: a walkout on some walls only (the ground sloping down one
side), breakaway or slatted walls as their own type, piers instead of
concrete walls, and HOUSE TO TEXT writing the BASEMENT lines back (it writes
GROUND).

## Mistakes

The whole text is checked before anything is built. If there is any mistake,
nothing is built, and each mistake is listed under the pad by its line
number. The walls a mistake names light red on the plan.

## What comes next (one section at a time, one PR each)

1. GARAGE (built).
2. FIXTURES: kitchen cabinets, island, bath and laundry pieces (built).
3. DECKS outside, with railings and stairs (built).
4. A 2nd floor with its own outline (cantilevers, over the garage) (built).
5. STAIRS (built), FLOOR BEAMS (built), then room tags.
6. The BASEMENT as a ground floor: walls, doors, garage bays, GROUND DOWN TO SLAB (built). Next: a walkout on some walls.
6. Later: the bilevels, with a TYPE-specific layout (entry, landing).

HOUSE TO TEXT lists at the foot of its text what it could not write yet.
