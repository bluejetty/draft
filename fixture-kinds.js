// THE FIXTURE CATALOGUE — what a drafter can put against a wall.
//
// LIFTED FROM MODEL.dc.html, NOT REWRITTEN. The array below is that page's
// `FIXTURE_KINDS` moved verbatim: same ids, same sizes, same notes, same
// order. It moved because MODEL.html — the page the front door now links to —
// has no fixture tool at all, and a kitchen is seven fixtures, so FIT-OUT
// cannot start until both pages can name the same cabinet.
// See RD-DOCUMENTS/ORDER-tiers-of-assembly.md.
//
// WHAT A KIND IS, field by field, because three of the six flags change how a
// click behaves rather than how a fixture looks:
//
//   widthFt/depthFt  the catalogue size. `width` is stored per fixture, so a
//                    run or a stretched tub overrides it; `depth` is taken
//                    from here and stored as given.
//   casework         draws with a countertop line, and lands on the CASEWORK
//                    layer instead of the fixture layer.
//   run              TWO clicks along one wall, which set the extents. Only
//                    cabinet, vanity and closet.
//   preset           not a fixture at all — a click that drops SEVERAL. The
//                    kitchen L is the only one, and `kitchenL` is therefore
//                    NOT a storable kind (see the pairing below).
//
// IT DOES NOT VALIDATE, AND drawing-format.js STILL HAS ITS OWN LIST. That
// duplication is deliberate and load-bearing: drawing-format.js is the module
// every page loads FIRST and it reads nothing off `window` on purpose — its
// own comment at :337 names the trap, counted thirteen times by the module
// review gate. So the format keeps a bare id list and this file keeps the
// catalogue, and `proto/fixture-kinds-harness.js` fails if the two ever
// disagree about which ids exist.
//
// LOAD AFTER closets.js. The closet's depth is the clear inside plus its own
// 2x4 wall, and both numbers are Movie's, held in closets.js. Reading them
// here rather than restating them is why this file has a load order at all.

if (!window.DraftFixtureKinds) {
(() => {
  const CLOSET_INSIDE_DEPTH_FT = window.DraftClosets.INSIDE_DEPTH_FT;
  const CLOSET_WALL_FT = window.DraftClosets.WALL_FT;

  // `uppers`: the piece has upper cabinets over it, which a plan draws dashed
  // and lighter (the overhead convention, Movie 16 Oct: "upper kitchen
  // cabinets dashed as well"). The wall-hung kitchen pieces carry them -- a
  // hood over the stove, a cabinet over the fridge, uppers over the bases,
  // the sink and the dishwasher; the island stands free, the pantry and the
  // FULL HT CAB are full height already. Each piece's own `uppers: false`
  // turns them off (hasUppers).
  const FIXTURE_KINDS = [
    { id: 'cabinet', label: 'CABINET', group: 'KITCHEN',  widthFt: 3,      depthFt: 2,      casework: true,  run: true, uppers: true,
      note: 'Base cabinet run — two clicks along a wall set the run; 24" deep with a countertop line.' },
    { id: 'sink',    label: 'SINK APRON', group: 'KITCHEN', widthFt: 2.5,  depthFt: 2,      casework: false, run: false, uppers: true,
      note: 'Apron-front (farmhouse) sink, no cabinet under it — click it onto a wall. SINK CABINET is the drop-in sink in a base cabinet.' },
    { id: 'fridge',  label: 'FRIDGE',  group: 'KITCHEN',  widthFt: 3,      depthFt: 2.5,    casework: false, run: false, uppers: true,
      note: 'Refrigerator box — click it onto a wall.' },
    { id: 'stove',   label: 'STOVE',   group: 'KITCHEN',  widthFt: 2.5,    depthFt: 2.17,   casework: false, run: false, uppers: true,
      note: 'Range with burners — click it onto a wall.' },
    { id: 'dish',    label: 'DW',      group: 'KITCHEN',  widthFt: 2,      depthFt: 2,      casework: false, run: false, uppers: true,
      note: '24" dishwasher — click it onto a wall, usually beside the sink.' },
    // A NEW ISLAND (jb, 1 Dec 2026): a 24" x 72" cabinet with a 2x4 pony
    // wall behind it and a 42" deep counter -- fixture-geometry.js
    // ISLAND_DEFAULT_OVERHANG, put on by the BUILD press.
    { id: 'island',  label: 'ISLAND',  group: 'KITCHEN',  widthFt: 6,      depthFt: 2,      casework: false, run: false,
      note: '72" island, 24" cabinet + 2x4 pony wall under a 42" counter — click it onto a wall; it stands 42" clear of the counter and slides along the run.' },
    // NO LONGER OFFERED ON MODEL.html's BUILD pane (jb, 2 Dec 2026: "we can
    // remove the PANTRY which is old, i will make a better one later").
    // Pantries already drawn still open, draw, pick and save as before;
    // `offered: false` only keeps the chip off the KITCHEN row, as CLOSET's.
    { id: 'pantry',  label: 'PANTRY',  group: 'KITCHEN',  widthFt: 4,      depthFt: 4,      casework: false, run: false, offered: false,
      note: '48" x 48" corner walk-in pantry with a 45° angled door — click it into a corner.' },
    // MOVIE'S KITCHEN PIECES (KITCHENITEMS1/2.DXF, 9 Oct): each placed on its
    // own, one click onto a wall; where two touch they read as one counter
    // with a light line at the joint.
    // SINK CABINET (jb, 27 Nov 2026: "make it similar to a CABINET but show a
    // sink hole with a sink"): the old SINK BASE, its id kept so saved files
    // open, now named for what it is and drawn as a cabinet with a drop-in
    // sink. OBJ / PROP's SINK row turns a CABINET into one and back.
    // 24" TO START (jb, 4 Dec 2026: "lets make it narrower default", "we
    // can increase size easy"): TAB while placing steps it 6" wider, up to
    // 48" -- two 24" doors (SINK_TAB_WIDTHS_FT).
    { id: 'sinkbase', label: 'SINK CABINET', group: 'KITCHEN', widthFt: 2, depthFt: 2, casework: false, run: false, uppers: true,
      note: '24" sink cabinet with a small drop-in double sink — click it onto a wall. TAB / SHIFT+TAB make the next one 6" wider or narrower, up to 48".' },
    { id: 'drawerbase', label: 'DRAWERS', group: 'KITCHEN', widthFt: 2, depthFt: 2, casework: false, run: false, uppers: true,
      note: '24" drawer base, four drawers — click it onto a wall.' },
    { id: 'doorbase', label: 'DOOR BASE', group: 'KITCHEN', widthFt: 2, depthFt: 2, casework: false, run: false, uppers: true,
      note: '24" door base, a drawer over a door — click it onto a wall.' },
    // THE CORNER (Movie, 21 Oct: "a 'corner peice that is 28" x 28" - 24"
    // deep counter that will allow 4" space in the corner before the first
    // drawers or doors start (not a lazy suzan or anything in the corner just
    // dead space"): an L, each leg 28" along its wall and 24" deep, pressed
    // into a corner. The PANTRY is the other way to take a corner.
    { id: 'cornerbase', label: 'CORNER', group: 'KITCHEN', widthFt: 28 / 12, depthFt: 2, casework: false, run: false, uppers: true,
      note: 'Corner base, 28" x 28" with a 24" deep counter: dead space in the corner, the next drawers or doors start 28" out on either wall — press it into a corner.' },
    { id: 'tallcab', label: 'FULL HT CAB', group: 'KITCHEN', widthFt: 17.75 / 12, depthFt: 2, casework: false, run: false,
      note: 'FULL HEIGHT CAB, the pantry piece: 17 3/4" wide, 6\'-10 3/4" tall — click it onto a wall.' },
    { id: 'fridge30', label: 'FRIDGE 30', group: 'KITCHEN', widthFt: 2.5, depthFt: 2, casework: false, run: false, uppers: true,
      note: '30" top-freezer refrigerator, 66" tall — click it onto a wall. FRIDGE is the 36" side-by-side.' },
    // A PENINSULA (jb, 8 Dec 2026): an island with a 2'-0" corner at one end
    // whose 4" deck the wall run's cabinets (or a stove's edge) meet. Only
    // the BUILD chip, last on the KITCHEN row so the row fits the rail: what it places is an ISLAND record with `peninsula`
    // (fixture-geometry peninsulaOf).
    { id: 'peninsula', label: 'PENINSULA', group: 'KITCHEN', widthFt: 8, depthFt: 2, casework: false, run: false, places: 'island',
      note: '96" peninsula: the island\'s 24" cabinet, 2x4 pony wall and 42" counter with a double sink, and a 24" corner at one end — click it by a wall: it runs out from the wall, its corner deck against the end of the cabinets there.' },
    { id: 'kitchenL', label: 'L PRESET', group: 'KITCHEN', widthFt: 4,     depthFt: 2,      casework: false, run: false, preset: true,
      note: 'Corner-L kitchen — click the inside corner where two walls meet: cabinets, sink, DW, fridge, and stove drop in at the proven spots; every piece stays movable.' },
    { id: 'tub',     label: 'TUB',     group: 'BATH',     widthFt: 5,      depthFt: 2.5,    casework: false, run: false,
      note: 'Alcove tub — click the back wall, then the faucet-end wall; the tub fills the alcove.' },
    // ITS BOX IS 36" WIDE (jb, 5 Dec 2026: "make the toilet 'box 36" by
    // default so we always give the toilet nice space needed" -- "could go
    // less so allow user to reduce it"). The bowl is drawn its own size in
    // the middle of it; WIDTH in OBJ / PROP takes it narrower.
    { id: 'toilet',  label: 'TOILET',  group: 'BATH',     widthFt: 3,      depthFt: 7 / 3,  casework: false, run: false,
      note: 'Toilet — 36" clear box, tank against the wall, click it into place. WIDTH in OBJ / PROP takes it narrower.' },
    { id: 'shower',  label: 'SHOWER',  group: 'BATH',     widthFt: 3,      depthFt: 3,      casework: false, run: false,
      note: '36" square shower — click it onto a wall.' },
    { id: 'stall',   label: 'STALL',   group: 'BATH',     widthFt: 4,      depthFt: 8 / 3,  casework: false, run: false,
      note: '48" x 32" shower stall — click it onto a wall.' },
    { id: 'vanity',  label: 'VANITY',  group: 'BATH',     widthFt: 2.5,    depthFt: 2,      casework: true,  run: true,
      note: 'Vanity run — two clicks along a wall set the run; 24" deep with a basin.' },
    // VANITY DRAWERS (jb, 1 Dec 2026: "a vanity type cabinet for the WC with
    // 4 drawers on the front and no sink", "1ft width default"): the vanity's
    // box, top and backsplash at the vanity's height, four drawers on the
    // front, no basin. One click onto a wall; pressed beside a vanity it
    // stands flush against it.
    { id: 'vanitydrawers', label: 'VANITY DRAWERS', group: 'BATH', widthFt: 1, depthFt: 2, casework: true, run: false,
      note: '12" vanity drawer cabinet, 24" deep, four drawers and no sink, the vanity\'s height and top — click it onto a wall. Change WIDTH in OBJ / PROP.' },
    // THE PEDESTAL SINK (Movie, 24 Oct: "add PEDESTAL SINK 2ft and 30"",
    // "make 22" for both pedestals", "pedestal also 1/2" off wall"): a basin
    // on a column, no cabinet under it, so it is drawn with no box -- like
    // the toilet -- and keeps the half inch off the wall every other piece
    // does.
    { id: 'pedestal', label: 'PEDESTAL 24', group: 'BATH', widthFt: 2, depthFt: 22 / 12, casework: false, run: false,
      note: '24" pedestal sink, 22" deep — click it onto a wall.' },
    { id: 'pedestal30', label: 'PEDESTAL 30', group: 'BATH', widthFt: 2.5, depthFt: 22 / 12, casework: false, run: false,
      note: '30" pedestal sink, 22" deep — click it onto a wall.' },
    { id: 'washer',  label: 'WASHER',  group: 'LAUNDRY',  widthFt: 2.25,   depthFt: 2.25,   casework: false, run: false,
      note: 'Washer box — click it onto a wall.' },
    { id: 'dryer',   label: 'DRYER',   group: 'LAUNDRY',  widthFt: 2.25,   depthFt: 2.25,   casework: false, run: false,
      note: 'Dryer box — click it onto a wall.' },
    // SINK LAUNDRY and SINK MOP (jb, 27 Nov 2026, named SINK first like SINK
    // CABINET and SINK APRON): a freestanding laundry tub, 24" x 22", one
    // deep bowl; and a janitor's mop sink, a 24" square basin at the floor
    // inside a curb.
    { id: 'laundrysink', label: 'SINK LAUNDRY', group: 'LAUNDRY', widthFt: 2, depthFt: 22 / 12, casework: false, run: false,
      note: 'Laundry tub, 24" x 22", one deep bowl — click it onto a wall.' },
    { id: 'mopsink', label: 'SINK MOP', group: 'LAUNDRY', widthFt: 2, depthFt: 2, casework: false, run: false,
      note: 'Mop sink, a 24" x 24" floor basin with a curb — click it onto a wall.' },
    // NO LONGER OFFERED ON MODEL.html's BUILD pane (jb, 1 Dec 2026: "oh ya
    // the other 'BEDROOM / CLOSET button' that one lets delete it, this one
    // much better" -- the CLOSET SHELF in BUILT-INS). Closets already drawn
    // still open, draw, pick and save as before; `offered: false` only keeps
    // the chip off the row.
    { id: 'closet',  label: 'CLOSET',  group: 'BEDROOM',  widthFt: 4,      depthFt: CLOSET_INSIDE_DEPTH_FT + CLOSET_WALL_FT, casework: false, run: true, offered: false,
      note: 'Closet — two clicks along a wall set the width; 2\'-1" inside with 2x4 closet walls, rod + shelf, and the door picked from the DD/D ladder.' },
    // THE FIREPLACE (jb, 27 Nov 2026: "i need a 'fireplace' ... 'attach'
    // itself to a 2x4 or 2x6 wall so the front will show the opening and
    // frame / glass and small threshold and allow the user to change the
    // dimensions in the 'OBJ' PROP/ area"). A gas unit drawn the way jb's
    // construction set draws its GAS FP: a 5'-0" box 1'-7" deep against the
    // room face of any wall, firebox and glass inside, a hearth strip in
    // front. Its OPENING and THRESHOLD are its own (fixture-geometry.js
    // fireplaceParts); it sits tight to the framing, no half inch.
    { id: 'fireplace', label: 'FIREPLACE', group: 'LIVING', widthFt: 5, depthFt: 19 / 12, casework: false, run: false,
      note: 'Gas fireplace — click it onto a 2x4 or 2x6 wall; the front faces the room with the opening, frame, glass and threshold. Change WIDTH, DEPTH, OPENING and THRESHOLD in OBJ / PROP.' },
    // BUILT-INS (jb, 28-29 Nov 2026: "i need a ability to make 'shelf' and
    // will need side of shelf too sometimes ... and i guess will need a bar
    // for cloths hanging"). 3/4" wood, wood colour on plan, each at a height
    // the drafter sets in OBJ / PROP; fixture-geometry.js builtInParts holds
    // their defaults. Named WOOD / PANTRY / CLOSET SHELF, never plain SHELF:
    // + SHELF and the SHELVES strip are the stored-drawings shelf. They sit
    // on the BEDROOM row as ONE chip, BUILT-INS, beside CLOSET, the four in
    // its pop-up like the sinks' (BUILT_IN_KIND_IDS below), so the BUILD
    // pane still fits the rail at 1366x768.
    //   PANTRY SHELF  two clicks along a wall; 1'-0" deep (jb, 2 Dec 2026:
    //                 "1ft deep (can we make that default", was 1'-10"),
    //                 shelves at 3'-0", 4'-6" and 6'-0" (jb: "make the
    //                 shelves default 3' / 4'6 / 6'"), a 3/4" side at each
    //                 end down to the floor, on by default.
    //   CLOSET SHELF  two clicks along a wall; one shelf at 6'-0", its edge
    //                 1'-6" off the back wall, and a ROD 1'-0" off it at
    //                 5'-6" (jb: "rail ... at 1' from the back wall and edge
    //                 of shelf at 1'6 from back DEFAULT", "rod lets go 5-6").
    //   SIDE PANEL    one click onto a wall: the 3/4" end board of a run of
    //                 shelves, standing out from the wall, 6'-0" tall.
    //   ROD           two clicks along a wall: a hanging rod on its own,
    //                 1'-0" off the wall at 5'-6", a light dashed line.
    { id: 'pantryshelf', label: 'PANTRY SHELF', group: 'BEDROOM', widthFt: 4, depthFt: 1, casework: false, run: true,
      note: 'Pantry shelves — two clicks along a wall set the run; 3/4" wood shelves 1\'-0" deep at 3\'-0", 4\'-6" and 6\'-0", with a 3/4" side at each end down to the floor. Add, remove or move shelves, change the depth, take a side off or add MIDDLE SUPPORTs in OBJ / PROP.' },
    { id: 'closetshelf', label: 'CLOSET SHELF', group: 'BEDROOM', widthFt: 4, depthFt: 1.5, casework: false, run: true,
      note: 'Closet shelf and rod — two clicks along a wall set the run; a 3/4" shelf 1\'-6" deep at 6\'-0" and a rod 1\'-0" off the wall at 5\'-6". Change them in OBJ / PROP.' },
    { id: 'sidepanel', label: 'SIDE PANEL', group: 'BEDROOM', widthFt: 0.75 / 12, depthFt: 22 / 12, casework: false, run: false,
      note: 'Side panel — click it onto a wall: a 3/4" wood board standing out from the wall, 1\'-10" deep and 6\'-0" tall. Change the depth and height in OBJ / PROP.' },
    { id: 'rod', label: 'ROD', group: 'BEDROOM', widthFt: 4, depthFt: 1, casework: false, run: true,
      note: 'Hanging rod — two clicks along a wall set its length; 1\'-0" off the wall at 5\'-6". Change the height and distance off the wall in OBJ / PROP.' },
  ];

  // The old page's own fallback, carried with it: an unknown id answers with
  // the FIRST kind rather than null, so a click is never silently swallowed.
  // Callers that need to know whether an id is real ask `isKind`.
  const kindFor = id => FIXTURE_KINDS.find(kind => kind.id === id) || FIXTURE_KINDS[0];
  const isKind = id => FIXTURE_KINDS.some(kind => kind.id === id);

  // WHAT CAN BE STORED IS NOT WHAT CAN BE CLICKED. A preset drops several
  // ordinary fixtures and is never itself written to a drawing, so the ids
  // the format must accept are the catalogue MINUS the presets. This is the
  // list the harness holds drawing-format.js against. A chip that `places`
  // another kind (the PENINSULA, an ISLAND record) is never written either.
  const STORABLE_KIND_IDS = FIXTURE_KINDS
    .filter(kind => kind.preset !== true && !kind.places).map(kind => kind.id);

  // Panel order, derived rather than listed: a new kind appears under its own
  // heading without a second place to edit.
  const GROUPS = [...new Set(FIXTURE_KINDS.map(kind => kind.group))];
  // CAN THIS PIECE CARRY UPPERS AT ALL: a lower kitchen piece on its wall.
  // A piece standing off the wall (an island's, a peninsula's) has nothing
  // to hang them on.
  const takesUppers = fixture => {
    const id = typeof fixture === 'string' ? fixture : fixture?.kind;
    if (!FIXTURE_KINDS.some(kind => kind.id === id && kind.uppers === true)) return false;
    // NOR ONE STANDING ON ITS SIDE (attach 'left' / 'right'): no wall behind it.
    if (typeof fixture !== 'string' && (fixture?.attach === 'left' || fixture?.attach === 'right')) return false;
    return typeof fixture === 'string' || !(Number(fixture?.standoff) > 0);
  };
  // DOES IT CARRY THEM: every lower piece does until its UPPERS switch is
  // turned off (Movie, 24 Oct: "allow the lower cabinets to turn on or off
  // upper cabinet that would match the width" -- "All lowers, all ON", the
  // sink, the sink base and the dishwasher with the rest).
  const hasUppers = fixture => takesUppers(fixture)
    && (typeof fixture === 'string' || fixture?.uppers !== false);
  const kindsInGroup = group => FIXTURE_KINDS.filter(kind => kind.group === group);
  // ONE SINK BUTTON (jb, 27 Nov 2026: "lets have one SINK button but when
  // user scolls over offers the 4 buttons (or more)", "make the SINK CABINET
  // the default"): the sinks share one chip on the BUILD pane, the first id
  // here is what a press on the chip itself arms, and the rest pop up beside
  // it on hover. A sink added to this list joins the pop-up by itself, and
  // OBJ / PROP's SINK TYPE offers the same list.
  const SINK_KIND_IDS = ['sinkbase', 'sink', 'laundrysink', 'mopsink'];
  // THE SINK CABINET'S TAB STEPS while placing (jb, 4 Dec 2026: "start at
  // 24" and then allow the user to tab 6" wider at a time", "4' max", "24"
  // doors"): 24, 30, 36, 42, 48 inches.
  const SINK_TAB_WIDTHS_FT = Object.freeze([2, 2.5, 3, 3.5, 4]);
  // ITS SINK'S SIZE (jb, 4 Dec 2026: "make the user able to increase sink
  // size or auto change it if they increase size but allow them to switch to
  // the small one in a large area"). No `sinkSize` key is AUTO: the drop-in
  // grows with the cabinet, 3" in from each end up to a 33" double (25"
  // single) -- how every sink cabinet has always drawn, so old files keep
  // their look. A size here is the rim's width in inches, held whatever the
  // cabinet's width, still never closer than 3" to its ends. 18" is the
  // SMALL double a 24" cabinet takes in AUTO.
  const SINK_SIZES_IN = Object.freeze([18, 24, 30, 33]);
  const sinkSizeIn = fixture => (fixture?.kind === 'sinkbase' && SINK_SIZES_IN.includes(Number(fixture.sinkSize))
    ? Number(fixture.sinkSize) : null);
  // THE BUILT-INS CHIP (jb, 29 Nov 2026), the same way: a press arms the
  // CLOSET SHELF, hover offers the four.
  const BUILT_IN_KIND_IDS = ['closetshelf', 'pantryshelf', 'sidepanel', 'rod'];
  // THE VANITY CHIP (jb, 1 Dec 2026: "make when scroll over vanity ask for
  // SINK / DRAWERS", "sink or drawers 2 options for now"): a press arms the
  // VANITY with its sink, hover offers SINK or DRAWERS (VANITY_POP_LABELS).
  const VANITY_KIND_IDS = ['vanity', 'vanitydrawers'];
  const VANITY_POP_LABELS = Object.freeze({ vanity: 'SINK', vanitydrawers: 'DRAWERS' });
  // A VANITY'S SINK ON OR OFF (jb, 1 Dec 2026: "allow them to turn on and
  // off the sink so they can have a cabinet with doors and no sink"): the
  // VANITY (doors) has one unless its `sink` is false, the VANITY DRAWERS
  // has none unless its `sink` is true.
  const vanityHasSink = fixture => {
    const id = typeof fixture === 'string' ? fixture : fixture?.kind;
    if (id !== 'vanity' && id !== 'vanitydrawers') return false;
    if (typeof fixture !== 'string' && typeof fixture?.sink === 'boolean') return fixture.sink;
    return id === 'vanity';
  };

  window.DraftFixtureKinds = Object.freeze({
    FIXTURE_KINDS: Object.freeze(FIXTURE_KINDS.map(kind => Object.freeze({ ...kind }))),
    STORABLE_KIND_IDS: Object.freeze(STORABLE_KIND_IDS),
    SINK_KIND_IDS: Object.freeze(SINK_KIND_IDS),
    SINK_TAB_WIDTHS_FT,
    SINK_SIZES_IN,
    sinkSizeIn,
    BUILT_IN_KIND_IDS: Object.freeze(BUILT_IN_KIND_IDS),
    VANITY_KIND_IDS: Object.freeze(VANITY_KIND_IDS),
    VANITY_POP_LABELS,
    vanityHasSink,
    GROUPS: Object.freeze(GROUPS),
    kindFor,
    isKind,
    kindsInGroup,
    hasUppers,
    takesUppers,
  });
})();
}
