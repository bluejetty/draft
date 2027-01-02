// Wall assembly definitions shared by the Model Space and the LAYOUT sheets:
// totalIn is full assembly width in inches, centreline-based layers listed
// left→right (outside→inside); fill: 'stud'|'concrete'|'insulation'.
if (!window.DraftWallTypes) {
(() => {
  const WALL_TYPES = [
    { id:'stud_2x4',    label:'2×4 Stud  (3½")',   totalIn:3.5,   layers:[{in:3.5,   fill:'stud'}] },
    { id:'stud_2x6',    label:'2×6 Stud  (5½")',   totalIn:5.5,   layers:[{in:5.5,   fill:'stud'}] },
    // 2x8 (Movie, 18 Oct, on the WALL panel's types: "2x4, 2X6, 2X8, 11.25"
    // (6"CORE) ICF 13.25 (8"CORE) ICF, 8" CONC").
    { id:'stud_2x8',    label:'2×8 Stud  (7¼")',   totalIn:7.25,  layers:[{in:7.25,  fill:'stud'}] },
    // Basement wall insul at concrete — 2×4 SPF @ 24" O.C. held 2½" off the conc
    // wall, 5½" batt filling out to a ½" air space at the concrete, VB on the
    // warm side under ½" drywall; lines the concrete on the foundation PLAN.
    { id:'insulation_6', label:'Insul Wall  (6½")',   totalIn:6.5,   layers:[{in:2.5,   fill:'insulation'},{in:3.5, fill:'insulation'},{in:0.5, fill:'stud'}] },
    // A GUARDRAIL IS A WALL. Movie, 19 Sep: "lets consider a 'RAIL' a wall
    // type", and "any wall could be made into a 'RAIL'" -- so a pony wall is
    // a wall whose TYPE is this one, and needs no key of its own in the file.
    //
    // GUARDRAIL, NOT RAIL, and Movie drew the line himself on 20 Sep: "it
    // should be clarified as GUARDRAIL (typical 42" height) / to be not
    // confused with HANDRAIL which would be 3' height an accompany min one
    // side of a staircase". Two different things at two different heights,
    // and the short word fits both. `rail` is retired to the legacy table
    // below rather than deleted, so a drawing saved in the hours it existed
    // still opens. RD-DOCUMENTS/DEFINITIONS.md carries the distinction.
    //
    // 3 1/2" HERE IS THE THICKNESS, not the height -- the assembly is a 2x4,
    // and a guardrail's 42" is a HEIGHT, which lives on the wall as its top.
    // The two numbers sit one line apart in this table's labels and are not
    // the same kind of thing.
    //
    // A HELD DEFAULT, not a measurement. Movie named what is still open --
    // "we will need extra special 'properties' for the RAIL ... or Subwall
    // type maybe", and "will need walls with Ballusters specially made for
    // specialty rails". None of that is here. What is here is the ASSEMBLY,
    // so the type can be picked, stored and drawn while the rest is decided.
    //
    // IN NEITHER SPECIAL LIST, and that is the placement rather than an
    // omission: FOUNDATION_WALL_TYPE_IDS is what holds a house up and
    // EXTERIOR_WALL_TYPE_IDS is what PROJECT offers for its skin. A
    // guardrail is neither, so it lands in the framed group a drafter picks
    // from on a floor and nowhere else.
    { id:'guardrail',   label:'Guardrail  (3\u00bd")',   totalIn:3.5,   layers:[{in:3.5,   fill:'stud'}] },
    { id:'concrete_8',  label:'8" Concrete',         totalIn:8,     layers:[{in:8,     fill:'concrete'}] },
    { id:'icf',         label:'ICF  (11¼")',         totalIn:11.25, layers:[{in:2.625,fill:'insulation'},{in:6,fill:'concrete'},{in:2.625,fill:'insulation'}] },
    { id:'icf_13',      label:'ICF  (13¼")',         totalIn:13.25, layers:[{in:2.625,fill:'insulation'},{in:8,fill:'concrete'},{in:2.625,fill:'insulation'}] },
    { id:'pt_wood_fdn', label:'2×8 PT Wood Fdn  (8")', totalIn:8,   layers:[{in:0.75,fill:'stud'},{in:7.25,fill:'stud'}] },
  ];
  // Retired wall types in saved drawings map to their closest current assembly.
  // `rail` SHIPPED FOR A DAY under the short name and was clarified out of
  // it (Movie, 20 Sep, above). It maps to the name that survives, which is
  // exactly what this table is for.
  const LEGACY_WALL_TYPES = Object.freeze({ concrete_12: 'concrete_8', rail: 'guardrail' });
  // Structural assemblies live on the FOUNDATION layer set only; every other
  // context offers the stud / insul walls.
  const FOUNDATION_WALL_TYPE_IDS = Object.freeze(['concrete_8', 'icf', 'icf_13', 'pt_wood_fdn']);
  // The assemblies a house's exterior walls come in — what the PROJECT page
  // offers for the shared exterior type and its per-floor overrides. ICF runs
  // above grade too, so the two lists overlap without being each other.
  const EXTERIOR_WALL_TYPE_IDS = Object.freeze(['stud_2x4', 'stud_2x6', 'icf', 'icf_13']);

  // ── WHAT A WALL IS CLAD IN ────────────────────────────────────────────
  //
  // Movie, 26 Sep, dictating the list: *"1. STUCCO  2. V. SIDING  3. H.
  // SIDING (B&B)"*.
  //
  // A FINISH IS NOT AN ASSEMBLY, which is why it is its own table beside
  // WALL_TYPES rather than a column in it. An assembly is what the wall is
  // built of and how thick it is; a finish is what it wears. The same 2x6
  // stud wall takes any of these, and cut-view.js's `C.face` -- one palette
  // role standing in for "cladding" -- is what this replaces.
  //
  // EVERY ROW CARRIES A THICKNESS, and these three carry zero. Stucco is a
  // coat; siding and battens are three quarters of an inch of wood at the
  // butt, which at any scale this draws is nothing. So no wall face moves,
  // no foundation grows a ledge, no overhang is measured from a new line --
  // and every drawing in the repo renders exactly as it did.
  //
  // THE FIELD IS HERE ANYWAY because Movie said what is coming: *"the next
  // few will need to have thickness"*. A masonry finish stands its own
  // width off the sheathing plus an air gap, and wants a ledge under it to
  // carry that weight. Writing `thicknessIn` in now costs a word per row;
  // adding it once drawings are saved costs a migration.
  //
  // AND SINCE 27 NOV 2026 IT IS READ (jb: brick "a few inches thicker than
  // siding" on the elevations, the sheets and in 3D). The finish stands its
  // thickness OUTWARD off the sheathing: the framing, its dimensions and the
  // roof overhangs stay measured from the wall, and only the finish moves.
  // The number here is the default; a drawing may carry its own
  // (finishSettings below).
  //
  // COLOUR IS NOT IN THIS TABLE EITHER. Movie: *"the 'color' of stucco might
  // not be white"*. Colour is orthogonal to material -- any of these comes in
  // any colour -- so it is a field on the FACE, and baking it in here would
  // mean a second finish for every colour anyone ever wanted.
  //
  // THE NUMBERS ARE DEFAULTS, NOT CONSTANTS. *"make default 4\" but allow
  // them to change it (then we don't need multiple types)"* -- so his 6" and
  // 8" vertical are this row with one field edited, and a 5" or a 12" costs
  // nothing later. What is fixed per row is the PATTERN; what varies is its
  // spacing.
  const EXTERIOR_FINISHES = Object.freeze([
    // Blank on purpose. A hatch earns its place by telling one material from
    // its neighbour, and stucco is the quiet background the others read
    // against -- hatch everything and an elevation is noise carrying no more
    // information than before.
    //
    // BLANK IS NOT THICKNESS-LESS, and that is Movie's 27 Sep correction to
    // his own 26 Sep ruling (*"the stucco doesn't need thickess"*): *"for the
    // thin wall types like siding and stucco - lets give them 1/2\" thickness
    // if they are applied on the 'outside' of the wall (not a full wall
    // finish)"*. A coat of stucco on a wall IS half an inch of material
    // standing off the sheathing, whatever it is drawn as -- and giving it
    // that half inch is what stops it sharing a plane with the wall behind it,
    // which is the coplanar trouble he named an hour earlier. The physical
    // answer, rather than a fudge factor.
    { id: 'stucco', label: 'Stucco', pattern: 'none', thicknessIn: 0.5,
      params: Object.freeze([]) },
    // STUCCO DARK (jb, 26 Nov 2026): "a 2nd STUCCO version called STUCCO
    // DARK ... (for white reg STUCCO no dots) but for DARK STUCCO make a
    // random dot/scratch type stucco pattern which will cause a shaded look".
    // The same material as the row above -- half an inch of coat -- drawn
    // as a stipple so a dark coat reads darker than a white one on the
    // sheet. A different WORD, so the seam rule keeps the line where dark
    // stucco meets white.
    { id: 'stucco_dark', label: 'Stucco Dark', pattern: 'stipple', axis: 'horizontal', thicknessIn: 0.5,
      params: Object.freeze([{ key: 'grainIn', label: 'Grain', in: 2 }]) },
    // ── VERTICAL SIDING IS BOARD AND BATTEN ────────────────────────────
    //
    // Movie, 27 Sep: *"i made a mistake in my Vertical Siding / Horizontal
    // siding (i got them mixed up 90 degrees)"*, *"switch the h and the v"*,
    // *"and change the style to the opposite directions"*.
    //
    // AND THE CORRECTION PUTS THE TRADE BACK THE RIGHT WAY UP. He had called
    // board and batten horizontal on 26 Sep and it was recorded as his --
    // "the drafter naming the finish is the one who owns what it means here"
    // -- which was the right instinct about WHOSE call it is and the wrong
    // answer to keep. B&B is boards standing UP with a narrow batten over
    // each joint; lap siding is what runs across. So vertical siding IS the
    // battened one, and horizontal siding is the plain lap.
    //
    // TWO WIDTHS, NOT ONE EXPOSURE, which is what separates this row from the
    // one below: a wide board with a narrow batten over each joint draws as a
    // PAIR of close lines at a wide interval, not as evenly spaced singles.
    { id: 'siding_v_bb', label: 'V. Siding (B&B)', pattern: 'batten', axis: 'vertical',
      thicknessIn: 0.5,
      params: Object.freeze([
        { key: 'boardIn', label: 'Board', in: 12 },
        { key: 'battenIn', label: 'Batten', in: 2 },
      ]) },
    // STEEL SIDING (jb, 2 Jan 2027: "pfm steel roof, and could also use that
    // hatch for walls too"): the roof's standing seam stood up on a wall, a
    // pan with one seam line between it and the next. The pan is the number
    // roof-types.js gives PFM, so a steel roof and a steel wall match.
    { id: 'steel_v', label: 'V. Steel Siding (PFM)', pattern: 'seam', axis: 'vertical',
      thicknessIn: 0.5,
      params: Object.freeze([{ key: 'panIn', label: 'Pan', in: 16 }]) },
    // Lap siding: courses running across, one line per joint. Movie: *"make
    // default 4\" but allow them to change it (then we don't need multiple
    // types)"* -- so his 6" and 8" are this row with one field edited.
    // Courses run off the wall's FOOT, because that is where a sider starts,
    // and the odd course lands at the top the way it does on site.
    { id: 'siding_h', label: 'H. Siding', pattern: 'lines', axis: 'horizontal', thicknessIn: 0.5,
      params: Object.freeze([{ key: 'exposureIn', label: 'Exposure', in: 4 }]) },
    // Movie: *"also CEDAR SHAKE - which is used for details sparingly for
    // some styles"*. SPARINGLY IS THE POINT, and it is why this row exists
    // rather than being folded into the siding above: shakes turn up in a
    // gable, a dormer cheek, a band under a window -- a PART of a face, not a
    // face. It is the material that proves a face needs more than one finish.
    //
    // STAGGERED, which is what tells it from lap siding at a glance: the
    // courses are the same idea but the joints between shakes wander, and a
    // ruled grid would read as panelling instead.
    // A SHAKE HAS A BUTT, which is Movie asking *"can we give the cedar ... a
    // texture with 1\" thickness?"*. A shake is split, not sawn: it is thick
    // at the bottom and thin at the top, each course laps the one below, and
    // the line a drafter draws at every course IS the shadow off that butt.
    // So it stands off the wall like masonry does and takes relief like
    // masonry does -- and is not masonry, which is the distinction the two
    // lists below are about.
    { id: 'shake', label: 'Cedar Shake', pattern: 'shake', axis: 'horizontal',
      thicknessIn: 1, relief: true,
      params: Object.freeze([{ key: 'exposureIn', label: 'Exposure', in: 7 }]) },
    // ── THE STONES, WHICH ARE FOUR PATTERNS AND NOT ONE MATERIAL ────────
    //
    // Movie, 26 Sep: *"1 LEDGESTONE (stacked stone)  2. ASHLAR (rectangle
    // stone)  3. ROUNDSTONE  4. FIELDSTONE (odd shapes)"* -- his own glosses,
    // kept because they are what tells them apart on a sheet. Stacked thin
    // courses, squared coursed blocks, cobbles, and random rubble read
    // nothing like each other, so one STONE row with a "style" field would be
    // four painters hiding behind one id.
    //
    // THEY ARE THE FIRST ROWS WITH A THICKNESS, and it is not yet drawable.
    // See the note above: a face offset is masonry's own piece of work.
    //
    // VENEER, NOT FULL BED, and Movie settled it when asked which: *"we will
    // use vaneer stone but make the stone about 2\" thick and mortar 1\""*. The
    // difference is not decoration -- a full bed is 4" of stone on a 1" air
    // space and wants a LEDGE under it to carry the weight, which would put
    // this in the foundation as well as the elevation. A veneer hangs on the
    // wall, so what is left is two inches of face offset and no ledge at all.
    //
    // AND THE JOINT IS A PARAMETER, not a constant, because it is what the
    // relief below is measured against: a one inch mortar joint with the
    // stone standing two inches proud of the sheathing is a deep shadow, and
    // a drafter who wants it tighter changes the number rather than the row.
    //
    // ── AND THEY STAND PROUD OF THE JOINT, WHICH IS `relief` ────────────
    //
    // Movie: *"can we give these texture where the stone stuck out past the
    // mortor"*. That is the thing that makes stone read as stone: the unit
    // sits forward and the mortar is recessed behind it, so on an elevation
    // each stone throws a SHADOW rather than merely being outlined. Outline
    // it flat and the same pattern reads as a tile floor stood on end.
    //
    // ONE FLAG, NOT A DRAWING. `relief: true` says the units are proud of
    // their joints; which sides go dark is the painter's, and it takes the
    // convention every set uses -- light from the upper left, so the shadow
    // falls on the BOTTOM and the RIGHT of each unit. Written as a flag so
    // the four stones and the brick cannot each answer it differently.
    { id: 'ledgestone', label: 'Ledgestone', pattern: 'stacked', axis: 'horizontal',
      thicknessIn: 2, relief: true, masonry: true,
      cap: Object.freeze({ projectIn: 1, highIn: 2, drip: true }),
      params: Object.freeze([
        { key: 'courseIn', label: 'Course', in: 3 },
        { key: 'jointIn', label: 'Joint', in: 1 },
      ]) },
    { id: 'ashlar', label: 'Ashlar', pattern: 'ashlar', axis: 'horizontal',
      thicknessIn: 2, relief: true, masonry: true,
      cap: Object.freeze({ projectIn: 1, highIn: 2, drip: true }),
      params: Object.freeze([
        { key: 'stoneHighIn', label: 'Stone high', in: 8 },
        { key: 'stoneLongIn', label: 'Stone long', in: 16 },
        { key: 'jointIn', label: 'Joint', in: 1 },
      ]) },
    { id: 'roundstone', label: 'Roundstone', pattern: 'round', axis: 'horizontal',
      thicknessIn: 2, relief: true, masonry: true,
      cap: Object.freeze({ projectIn: 1, highIn: 2, drip: true }),
      params: Object.freeze([
        { key: 'stoneIn', label: 'Stone', in: 8 },
        { key: 'jointIn', label: 'Joint', in: 1 },
      ]) },
    // NO COURSE AND NO GRID: rubble laid to no line, which is what "odd
    // shapes" means and what separates it from the ashlar above. The one
    // number is a nominal size for the painter to scatter around.
    { id: 'fieldstone', label: 'Fieldstone', pattern: 'field', axis: 'horizontal',
      thicknessIn: 2, relief: true, masonry: true,
      cap: Object.freeze({ projectIn: 1, highIn: 2, drip: true }),
      params: Object.freeze([
        { key: 'stoneIn', label: 'Stone', in: 12 },
        // HALF AN INCH, Movie 27 Sep: *"a bricklayer would be choosing a
        // shape to fill the gaps as much as possible and leave about 1/2\"
        // mortor if possible"*. A mason fitting rubble picks the stone that
        // fills the hole; the mortar is what is left over, not a bed the
        // stones are spaced out on. Tighter than every other stone here for
        // that reason -- the coursed ones are laid to a line and take theirs.
        { key: 'jointIn', label: 'Joint', in: 0.5 },
      ]) },
    // ── AND A WAINSCOT IS CAPPED, WHICH IS `cap` ───────────────────────
    //
    // Movie: *"we should put a ledge at the top of the stone that overhangs
    // the top of the stone"*. That is the WATER TABLE, and it is not trim: a
    // band of stone stopped partway up a wall is an open horizontal joint
    // facing the weather, and the cap oversails it so the water drips clear
    // of the face instead of running down behind it.
    //
    // IT OVERHANGS, so on an elevation the wall steps OUT at the cap and back
    // IN above -- which puts a shadow under the cap's nose, and that shadow
    // is the line that reads the whole detail at a glance. Projection is
    // measured past the STONE's face, not the sheathing, because the stone is
    // what it has to shed water clear of.
    //
    // ONLY WHERE THE BAND STOPS SHORT -- Movie's own qualifier, given in the
    // same breath: *"(if its not at top of wall)"*, *"at top of the wall
    // won't need a legde"*. A cap is the TERMINATION of a wainscot; stone
    // carried to the underside of the soffit has nothing to terminate and
    // takes none. That is the painter's test, not a field here, because it is
    // a fact about the BAND rather than about the material -- the same stone
    // is capped in one place and bare in another on one drawing.
    //
    // AND THE NOSE IS KERFED: Movie, naming it, *"drip edge"*. A projecting
    // cap without one is worse than no cap at all -- water follows the
    // underside back to the wall by surface tension and runs down the face it
    // was put there to protect. The groove breaks that path and the drop
    // falls clear.
    //
    // IT IS A SECTION DETAIL THAT ELEVATIONS INHERIT. What a drafter sees on
    // an elevation is the shadow under the nose, which the projection already
    // gives; the kerf itself shows where the cap is CUT. Carried as a flag
    // rather than a dimension because a drip is present or absent -- an eighth
    // of an inch of groove in one office and three sixteenths in the next
    // makes no difference to either drawing.
    //
    // THE NUMBERS ARE MINE, NOT MOVIE'S -- 1" of nose past a 2" stone and a
    // 2" course -- and they are defaults on a row, so a drafter who wants a
    // heavier cap sets two fields rather than waiting on a new material.

    // ── BRICK, WHICH IS THE ONE MASONRY THAT COMES IN A SIZE ───────────
    //
    // A stone is whatever the mason pulled off the pallet, which is why the
    // four above are drawn from a nominal size and scattered. A brick is a
    // MANUFACTURED unit: every one the same, laid to a bond, and its coursing
    // is arithmetic rather than character.
    //
    // MODULAR, WHICH IS NOT 8 BY 2. Movie asked: *"BRICK standard 8\"x 2\"? -
    // is this standard brick size?"* The length is right and the height is
    // not. A North American modular brick is 7 5/8" by 2 1/4" ACTUAL, laid
    // with a 3/8" joint: 8" long nominal, and 2 5/8" per COURSE.
    //
    // 2 5/8", NOT THE 2 2/3" THE TABLES PRINT, and the difference is worth
    // the line it takes. Modular brick is published as 4 x 2 2/3 x 8 nominal,
    // and 2 2/3 is where "three courses to eight inches" comes from -- but
    // 2 1/4 of brick plus a 3/8 joint is 2 5/8, and three of those come to
    // 7 7/8.
    //
    // AND NO STANDARD JOINT CLOSES THE GAP. The joint that would land three
    // courses on 8" is 8/3 - 2 1/4 = 5/12", which nobody lays; 7/16 overshoots
    // to 8 1/16. So "three to eight" is a rule of thumb with no exact joint
    // behind it, and a drawing that believed it would be an eighth out per
    // course and two inches by the top of a storey.
    //
    // SO THE UNIT AND THE JOINT ARE BOTH STORED and the coursing is their
    // sum, whatever that comes to. Storing the nominal instead would mean a
    // drafter editing the joint silently changed the brick.
    //
    // RUNNING BOND, the half-lap every other course, because it is what a
    // house is laid in unless somebody says otherwise. Stack, soldier and the
    // rest are bonds of the same unit rather than materials of their own, so
    // when they are wanted they are a field beside these and not new rows.
    { id: 'brick', label: 'Brick', pattern: 'brick', axis: 'horizontal',
      thicknessIn: 4.625, relief: true, masonry: true,
      cap: Object.freeze({ projectIn: 1, highIn: 2, drip: true }),
      params: Object.freeze([
        { key: 'brickLongIn', label: 'Brick long', in: 7.625 },
        { key: 'brickHighIn', label: 'Brick high', in: 2.25 },
        { key: 'jointIn', label: 'Joint', in: 0.375 },
      ]) },
    // ── PANEL (jb, 6 Dec 2026) ─────────────────────────────────────────
    //
    // "an exterior that is something like 'PANEL maybe just like a flat
    // board. this one would want to be wood or PFM metal. and able to change
    // colors", "make it SOLID / PANEL 2 options". Flat boards, either
    // pre-finished metal (PFM) or wood, in three looks, each its own WORD so
    // every list, band, gable, shape and 3D pick carries it unchanged:
    //   GAP    -- panels with an open joint between them, "just a small
    //             recess and shadow" (his photo of a metal panel wall);
    //   BATTEN -- the joint covered by a 1x4 (or a 1x6: Batten 5 1/2");
    //   SOLID  -- one flat piece, no breaks (a small gable piece).
    // The joints are laid out per wall piece by panelLayout below: one at
    // every floor line (the ceiling of each storey), each storey cut into 2,
    // 3 or 4 rows, panels at most 4 ft wide with the leftover split evenly
    // between the two end panels.
    ...[['pfm', 'PFM Metal', 0.5], ['wood', 'Wood', 0.75]].flatMap(([mat, word, th]) => [
      { id: `panel_${mat}`, label: `Panel ${word} (Gap)`, pattern: 'panel', joint: 'gap', panelMaterial: mat,
        axis: 'horizontal', thicknessIn: th,
        params: Object.freeze([
          { key: 'panelIn', label: 'Panel max', in: 48 },
          { key: 'gapIn', label: 'Gap', in: 0.5 },
        ]) },
      { id: `panel_${mat}_batten`, label: `Panel ${word} (Batten)`, pattern: 'panel', joint: 'batten', panelMaterial: mat,
        axis: 'horizontal', thicknessIn: th,
        params: Object.freeze([
          { key: 'panelIn', label: 'Panel max', in: 48 },
          { key: 'battenIn', label: 'Batten', in: 3.5 },
        ]) },
      { id: `panel_${mat}_solid`, label: `Panel ${word} (Solid)`, pattern: 'none', joint: 'solid', panelMaterial: mat,
        thicknessIn: th, params: Object.freeze([]) },
    ]),
  ]);
  // THE PANEL COLOURS (jb, 6 Dec 2026, "good"): PFM in white, black,
  // charcoal, slate, grey, bronze, beige and dark green; wood in eight stains
  // from natural cedar to dark walnut. The first is each one's default.
  const PANEL_COLOURS = Object.freeze({
    pfm: Object.freeze([['charcoal', '#3c4046'], ['white', '#f4f4f1'], ['black', '#1f2022'], ['slate', '#4a5058'],
      ['grey', '#8d9196'], ['bronze', '#5b4a3a'], ['beige', '#d8ccb4'], ['dark green', '#2f4a3c']]),
    wood: Object.freeze([['natural cedar', '#b9875a'], ['honey', '#c99a5e'], ['light oak', '#c8a87e'], ['teak', '#9a6a3e'],
      ['redwood', '#8a4a32'], ['chestnut', '#6e4a30'], ['ebony grey', '#5a5450'], ['dark walnut', '#4a3426']]),
  });
  const PANEL_ROWS = Object.freeze([1, 2, 3, 4]);
  const PANEL_ROWS_DEFAULT = 2;
  const PANEL_SHIFT_MAX_FT = 4;
  const PANEL_GAP_SHADE = 0.6;
  // A wall piece's own panel layout (`wall.panelLayout`): ROWS per storey
  // (2, 3 or 4; 1 is a storey-high panel) and SHIFT, feet along the wall from
  // its start (x) and up (y). Only departures are kept.
  const normalizePanelLayout = raw => {
    if (!raw || typeof raw !== 'object') return null;
    const out = {};
    const rows = Number(raw.rows);
    if (PANEL_ROWS.includes(rows) && rows !== PANEL_ROWS_DEFAULT) out.rows = rows;
    ['dx', 'dy'].forEach(k => {
      const v = Number(raw[k]);
      if (Number.isFinite(v) && Math.abs(v) > 1e-4) out[k] = Math.max(-PANEL_SHIFT_MAX_FT, Math.min(PANEL_SHIFT_MAX_FT, Math.round(v * 9600) / 9600));
    });
    // GAP SHADE (jb: "maybe allow the user to darken or lighten the paint
    // in the gap"): how dark the recess reads, 0.1 (barely) to 0.9 (near
    // black); default PANEL_GAP_SHADE.
    const g = Number(raw.gap);
    if (Number.isFinite(g) && Math.abs(g - PANEL_GAP_SHADE) > 1e-3) out.gap = Math.max(0.1, Math.min(0.9, Math.round(g * 100) / 100));
    return Object.keys(out).length ? out : null;
  };
  const panelGapShadeOf = set => (set && Number.isFinite(Number(set.gap)) ? Math.max(0.1, Math.min(0.9, Number(set.gap))) : PANEL_GAP_SHADE);
  const panelRowsOf = set => (set && PANEL_ROWS.includes(Number(set.rows)) ? Number(set.rows) : PANEL_ROWS_DEFAULT);
  // ── WHERE THE JOINTS GO ───────────────────────────────────────────────
  //
  // frame: { sa, sb } feet along the wall (the face's two corners, measured
  // from the wall's start), { sill, plate, head } heights (the wall's sill
  // plate, its ceiling line, its top); set: the wall's panelLayout; maxFt:
  // the widest panel. Answers { xs, ys }: the upright joints (feet along the
  // wall) and the level ones (heights), the face's own edges left out.
  //
  // ACROSS (jb: "keep all the middle ones 4ft end ones even out the extra so
  // both ends might be 3ft or 2'6 from the corner"): the fewest 4 ft middle
  // panels that leave each end panel no wider than 4 ft, the rest shared by
  // the two ends. A shift slides the whole run; an end that grows past the
  // widest panel gets another joint.
  //
  // UP (jb: "horizontal lines at ceiling of main floor and then divide by 2 3
  // or 4 between the sill plate and that one for main floor and to the
  // ceiling of the 2nd floor for the 2nd floor part also divided"): a joint
  // at the ceiling line, the storey from its sill to it cut into equal rows;
  // a gable over the plate carries on at the same row height. A shift moves
  // the rows inside the storey; the ceiling joint stays on the floor line.
  const panelLayout = (frame, set, maxFt = 4) => {
    const out = { xs: [], ys: [] };
    if (!frame) return out;
    const W = Math.max(0.5, Number(maxFt) || 4);
    const sa = Math.min(frame.sa, frame.sb), sb = Math.max(frame.sa, frame.sb);
    const L = sb - sa;
    const dx = Number(set && set.dx) || 0, dy = Number(set && set.dy) || 0;
    const EDGE = 1 / 24;
    if (L > W + 1e-6) {
      const mid = Math.max(0, Math.ceil((L - 2 * W) / W - 1e-6));
      const end = (L - W * mid) / 2;
      const mod = (v, m) => ((v % m) + m) % m;
      const first = sa + mod(end + dx, W);
      for (let x = first; x < sb - EDGE; x += W) if (x > sa + EDGE) out.xs.push(x);
    } else if (Math.abs(dx) > 1e-6) {
      // One panel: a shift brings a joint in from the end it moves toward.
      const x = dx > 0 ? sa + dx : sb + dx;
      if (x > sa + EDGE && x < sb - EDGE) out.xs.push(x);
    }
    const sill = Number(frame.sill), plate = Number(frame.plate), head = Number(frame.head);
    if (Number.isFinite(sill) && Number.isFinite(plate) && plate - sill > 0.5) {
      const rows = panelRowsOf(set);
      const pitch = (plate - sill) / rows;
      const top = Number.isFinite(head) ? head : plate;
      for (let k = 1; k < rows; k += 1) {
        const y = sill + pitch * k + dy;
        if (y > sill + EDGE && y < plate - EDGE) out.ys.push(y);
      }
      if (rows > 1 && Math.abs(dy) > 1e-6) {
        // Shifted, the row that slid off one end comes back at the other.
        const y = dy > 0 ? sill + dy : plate + dy;
        if (y > sill + EDGE && y < plate - EDGE && !out.ys.some(v => Math.abs(v - y) < EDGE)) out.ys.push(y);
      }
      if (plate < top - EDGE || Math.abs(plate - top) <= EDGE) out.ys.push(plate);
      for (let y = plate + pitch; y < top - EDGE; y += pitch) out.ys.push(y);
      out.ys.sort((a, b) => a - b);
    }
    return out;
  };
  const isPanelFinish = id => {
    const row = EXTERIOR_FINISHES.find(f => f.id === id);
    return !!(row && row.panelMaterial);
  };
  // ── ONE LIST, AND MASONRY IS A PROPERTY ON A ROW ──────────────────────
  //
  // There was briefly a second list here, splitting the "special" finishes --
  // the ones with a thickness -- from the plain ones. Movie called it off the
  // moment he saw it: *"don't seperate the finishes"*. So a drafter is offered
  // ONE list, and what varies between its rows is what the rows say, not which
  // group they were filed under.
  //
  // MASONRY STAYS, BECAUSE IT IS NOT A GROUPING. It answers a detailing
  // question a painter has to ask -- does this have mortar joints to stand
  // proud of, and does a band of it need a capped, kerfed water table where it
  // stops -- and it is DECLARED on the row rather than inferred from
  // thickness. Inferred, it broke: it was read off `thicknessIn > 0` while
  // every thick finish happened to be stone or brick, and the moment cedar
  // shake took its 1" butt the checks began asking a shake for a mortar joint
  // and a stone ledge. A shake stands off the wall and is not masonry; it
  // terminates on a trim board.
  const MASONRY_FINISH_IDS = Object.freeze(
    EXTERIOR_FINISHES.filter(f => f.masonry === true).map(f => f.id));
  // ── AND THE TWO SIDINGS CHANGED NAMES WHEN THEY CHANGED PLACES ────────
  //
  // Movie clad walls with these before the 27 Sep correction, and an id that
  // no longer exists is DROPPED by drawing-format.js -- so without this a
  // wall he had sided would come back stucco with nothing anywhere saying
  // why. Mapped by ORIENTATION, which is what he actually chose and what he
  // actually saw: a wall picked as vertical stays vertical, and gets the
  // battens it should have had.
  const LEGACY_FINISH_IDS = Object.freeze({
    siding_v: 'siding_v_bb',
    siding_h_bb: 'siding_h',
  });
  const DEFAULT_FINISH_ID = 'stucco';

  // ── WHAT A FASCIA WEARS ─────────────────────────────────────────────
  //
  // jb, 13 Nov 2026: "default fascia, soffit, eavestroughs = PFM (pre-finished
  // metal); stucco etc chosen per piece". A fascia is a band 5.5" deep, so
  // its finish is not a hatch to look at but a MATERIAL to compare: where a
  // wall stands flush under it wearing the same thing, the two are one
  // surface and the painter draws no line between them (cut-view.js, the
  // seam rule). PFM heads the list because it is the default; the rest is
  // the wall table, so a stucco fascia and a stucco wall are the same word.
  //
  // A roof carries `fasciaFinish`; absent means PFM, the record rule every
  // finish on this file keeps (the default is stored as nothing).
  //
  // FASCIA MATERIAL (jb, 30 Nov 2026: "sometimes i will need the fascia to
  // be a different material other than PFM, can PFM be default materia with
  // white and black and other colors options as they are added"). The
  // PAINTED boards (PFM, wood, fibre cement) carry their own colour list --
  // add a colour to a material by adding a row here -- and are WHITE until
  // a colour is picked; a board in a wall finish (stucco, siding...) wears
  // that finish's own colour until one is picked.
  // jb, 7 Dec 2026 (3D EXT FINISH, fascia per board): PFM gets the eight
  // pre-finished metal colours, white first (the default) and black second.
  const PAINTED_COLOURS = Object.freeze([['white', '#ffffff'], ['black', '#1f2022'], ['charcoal', '#3c4046'],
    ['slate', '#4a5058'], ['grey', '#8d9196'], ['bronze', '#5b4a3a'], ['beige', '#d8ccb4'], ['dark green', '#2f4a3c']]);
  const PFM_FINISH = Object.freeze({ id: 'pfm', label: 'Pre-Finished Metal (PFM)',
    pattern: 'none', thicknessIn: 0, params: Object.freeze([]), painted: true, colours: PAINTED_COLOURS });
  const WOOD_FASCIA = Object.freeze({ id: 'wood', label: 'Wood (painted)',
    pattern: 'none', thicknessIn: 0, params: Object.freeze([]), painted: true, colours: PAINTED_COLOURS });
  const FIBRE_FASCIA = Object.freeze({ id: 'fibre_cement', label: 'Fibre Cement Board',
    pattern: 'none', thicknessIn: 0, params: Object.freeze([]), painted: true, colours: PAINTED_COLOURS });
  const FASCIA_FINISHES = Object.freeze([PFM_FINISH, WOOD_FASCIA, FIBRE_FASCIA, ...EXTERIOR_FINISHES]);
  const DEFAULT_FASCIA_FINISH_ID = PFM_FINISH.id;
  // A PANEL FASCIA IS SOLID (jb, 7 Dec 2026: "if its used in the FASCIA
  // don't put any panels .. only use solid for FASCIA"). A 5 1/2" board has
  // no room for a panel joint, so a PANEL or BATTEN pick wears the same
  // material's SOLID row -- on the elevations, in 3D and in the seam rule.
  const fasciaSolidOf = id => {
    const m = /^panel_(pfm|wood)(_batten)?$/.exec(String(id || ''));
    return m ? `panel_${m[1]}_solid` : id;
  };
  const fasciaFinishById = id => FASCIA_FINISHES.find(f => f.id === fasciaSolidOf(id))
    || PFM_FINISH;
  // THE WORD A ROOF'S FASCIA WEARS, and the word a wall's base finish wears,
  // from the records -- so "same finish" is one comparison everywhere.
  const fasciaFinishIdOf = roof => (typeof roof?.fasciaFinish === 'string'
    && FASCIA_FINISHES.some(f => f.id === roof.fasciaFinish))
    ? fasciaSolidOf(roof.fasciaFinish) : DEFAULT_FASCIA_FINISH_ID;
  // THE FASCIA'S COLOUR (jb, 29 Nov 2026): "the fascia of the roofs should
  // be solid based on what the user selects for the 5.5" fascia
  // material/color ... Make default color white and lets allow black and
  // then a colorbar for now." A roof carries `fasciaColor` ('#rrggbb');
  // absent is WHITE. It paints the board one solid colour in 3D whatever
  // its finish (the elevations are ink and draw no colour).
  const FASCIA_COLOURS = Object.freeze([['white', '#ffffff'], ['black', '#1f2022']]);
  const DEFAULT_FASCIA_COLOUR = FASCIA_COLOURS[0][1];
  const fasciaColourPickedOf = roof => (typeof roof?.fasciaColor === 'string'
    && /^#[0-9a-f]{6}$/i.test(roof.fasciaColor) ? roof.fasciaColor.toLowerCase() : null);
  const fasciaColourOf = roof => fasciaColourPickedOf(roof) || DEFAULT_FASCIA_COLOUR;
  // The colours offered for a material: its own list, else the painted one.
  const fasciaColoursFor = id => fasciaFinishById(id).colours || FASCIA_COLOURS;
  // Is the board painted (WHITE until picked), or wearing a wall finish?
  const fasciaPainted = id => !!fasciaFinishById(id).painted;
  // SOFFIT MATERIAL (jb, 30 Nov 2026: "allow user to change soffit material
  // (i need stucco for sure, get light and dark stucco)"). A roof carries
  // `soffitFinish`; absent is the vented PFM soffit, in the fascia's
  // colour. The stuccos are the wall table's own, so they match the walls.
  const SOFFIT_FINISHES = Object.freeze([
    Object.freeze({ ...PFM_FINISH, label: 'Pre-Finished Metal (PFM), vented' }),
    ...['stucco', 'stucco_dark'].map(id => EXTERIOR_FINISHES.find(f => f.id === id)).filter(Boolean),
    WOOD_FASCIA, FIBRE_FASCIA,
  ]);
  const DEFAULT_SOFFIT_FINISH_ID = PFM_FINISH.id;
  const soffitFinishIdOf = roof => (typeof roof?.soffitFinish === 'string'
    && SOFFIT_FINISHES.some(f => f.id === roof.soffitFinish)) ? roof.soffitFinish : DEFAULT_SOFFIT_FINISH_ID;
  // ── FASCIA AND SOFFIT PER BOARD (jb, 7 Dec 2026) ───────────────────
  //
  // jb on the 3D EXT FINISH: pick one fascia board (or a couple) and give it
  // its own material and colour, "make it PFM default", soffits the same.
  // A roof carries `edgeTrim`, one entry per edge (as edgeGableWall): null,
  // or the departures for that edge's board and the soffit under it --
  // { fascia, fasciaColor, soffit, soffitColor } -- and for a gable edge,
  // whose board is two rakes meeting at the peak, `a` (the rake climbing
  // along the edge's direction, start to peak) and `b` (peak to end) on top
  // of the edge's own. Absent, a board wears the roof's own fascia.
  const HEX = /^#[0-9a-f]{6}$/i;
  const trimLookRecord = raw => {
    if (!raw || typeof raw !== 'object') return null;
    const out = {};
    if (typeof raw.fascia === 'string' && FASCIA_FINISHES.some(f => f.id === raw.fascia)) out.fascia = raw.fascia;
    if (typeof raw.fasciaColor === 'string' && HEX.test(raw.fasciaColor)) out.fasciaColor = raw.fasciaColor.toLowerCase();
    if (typeof raw.soffit === 'string' && SOFFIT_FINISHES.some(f => f.id === raw.soffit)) out.soffit = raw.soffit;
    if (typeof raw.soffitColor === 'string' && HEX.test(raw.soffitColor)) out.soffitColor = raw.soffitColor.toLowerCase();
    return Object.keys(out).length ? out : null;
  };
  const edgeTrimRecord = raw => {
    const out = { ...(trimLookRecord(raw) || {}) };
    ['a', 'b'].forEach(k => { const r = raw && trimLookRecord(raw[k]); if (r) out[k] = r; });
    return Object.keys(out).length ? out : null;
  };
  // The list kept for a roof with `n` edges, or null (a list that no longer
  // fits the outline is dropped, as edgeGableWall is).
  const normalizeEdgeTrim = (list, n) => {
    if (!Array.isArray(list) || list.length !== n) return null;
    const out = list.map(edgeTrimRecord);
    return out.some(Boolean) ? out : null;
  };
  // What one board (edge, side 'a' | 'b' | null) wears over the roof's own.
  const trimLookOf = (roof, edge, side) => {
    const list = roof && Array.isArray(roof.edgeTrim) && Array.isArray(roof.points) && roof.edgeTrim.length === roof.points.length
      ? roof.edgeTrim : null;
    const e = list ? edgeTrimRecord(list[edge]) : null;
    if (!e) return {};
    const { a, b, ...own } = e;
    return { ...own, ...((side === 'a' ? a : side === 'b' ? b : null) || {}) };
  };
  // The roof as one board sees it: its fascia / soffit words replaced by the
  // board's own, so every reader of the roof's words reads the board's.
  const roofAtEdge = (roof, edge, side) => {
    const t = trimLookOf(roof, edge, side);
    if (!Object.keys(t).length) return roof;
    return { ...roof,
      ...(t.fascia ? { fasciaFinish: t.fascia } : {}), ...(t.fasciaColor ? { fasciaColor: t.fasciaColor } : {}),
      ...(t.soffit ? { soffitFinish: t.soffit } : {}), ...(t.soffitColor ? { soffitColor: t.soffitColor } : {}) };
  };
  const hasEdgeTrim = roof => !!(roof && Array.isArray(roof.edgeTrim) && roof.edgeTrim.some(Boolean));

  const stockFinishById = id => EXTERIOR_FINISHES.find(f => f.id === id)
    || EXTERIOR_FINISHES.find(f => f.id === LEGACY_FINISH_IDS[id])
    || EXTERIOR_FINISHES.find(f => f.id === DEFAULT_FINISH_ID);

  // ── THICKNESS AND TEXTURE, PER FINISH, PER HOUSE (jb, 27 Nov 2026) ──────
  //
  // jb: *"add a section in the OBJ PROP to allow the user to change the
  // thickness and texture. but place the textures and thicknesses to
  // appropriate thickness and texture"*. The rows above ARE the appropriate
  // defaults; what a drafter changes is kept on the drawing as
  // `drawing.finishSettings`, keyed by finish id:
  //
  //   { brick: { thicknessIn: 3.625, params: { jointIn: 0.5 }, texture: false } }
  //
  // ONE BRICK PER HOUSE, not one per wall: a mason buys one brick for the
  // job, so changing its size or depth on one wall changes it on all of
  // them, which is also what keeps the elevations, the sheets and the 3D
  // agreeing without each asking a wall. A record holds departures from the
  // row and nothing else -- a finish at its defaults has no entry, and a
  // drawing nobody touched has no key.
  //
  // HELD HERE, LIVE, the way the made wall types are (adoptDrawing above):
  // each page that opens a drawing hands it over once (adoptFinishSettings),
  // and finishById answers with the row as this house has it. Every painter
  // already asks finishById, so none of them learns a new question. The
  // object is held BY REFERENCE, so a page that edits it in place (MODEL's
  // OBJ / PROP, and UNDO putting it back) is read on the very next paint.
  const FINISH_THICKNESS_MAX_IN = 12;
  const FINISH_PARAM_MAX_IN = 120;
  const finishSettingRecord = (id, raw) => {
    const row = EXTERIOR_FINISHES.find(f => f.id === id);
    if (!row || !raw || typeof raw !== 'object') return null;
    const out = {};
    const th = Number(raw.thicknessIn);
    if (Number.isFinite(th) && th >= 0 && th <= FINISH_THICKNESS_MAX_IN
      && Math.abs(th - row.thicknessIn) > 1e-6) out.thicknessIn = th;
    const params = {};
    (row.params || []).forEach(p => {
      const v = Number(raw.params && raw.params[p.key]);
      if (Number.isFinite(v) && v > 0 && v <= FINISH_PARAM_MAX_IN && Math.abs(v - p.in) > 1e-6) params[p.key] = v;
    });
    if (Object.keys(params).length) out.params = params;
    if (raw.texture === false) out.texture = false;
    return Object.keys(out).length ? out : null;
  };
  const normalizeFinishSettings = raw => {
    const out = {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      Object.keys(raw).forEach(key => {
        const id = LEGACY_FINISH_IDS[key] || key;
        const rec = finishSettingRecord(id, raw[key]);
        if (rec) out[id] = rec;
      });
    }
    return out;
  };
  let finishSettings = null;   // the drawing's own object, by reference
  const finishMerged = new Map(); // id -> { stamp, row }
  const adoptFinishSettings = saved => {
    finishSettings = saved && typeof saved === 'object'
      && saved.finishSettings && typeof saved.finishSettings === 'object'
      ? saved.finishSettings : null;
  };
  const finishSettingOf = id => {
    if (!finishSettings) return null;
    return finishSettingRecord(id, finishSettings[id]);
  };
  const finishById = id => {
    const row = stockFinishById(id);
    if (!row) return row;
    const rec = finishSettingOf(row.id);
    if (!rec) return row;
    const stamp = JSON.stringify(rec);
    const hit = finishMerged.get(row.id);
    if (hit && hit.stamp === stamp) return hit.row;
    const merged = Object.freeze({
      ...row,
      ...(rec.thicknessIn !== undefined ? { thicknessIn: rec.thicknessIn } : {}),
      ...(rec.texture === false ? { texture: false } : {}),
      params: Object.freeze((row.params || []).map(p => (rec.params && rec.params[p.key] !== undefined
        ? Object.freeze({ ...p, in: rec.params[p.key] }) : p))),
    });
    finishMerged.set(row.id, { stamp, row: merged });
    return merged;
  };
  // Does this finish draw its texture in 3D? On unless the drafter said no.
  const finishTextureOn = id => finishById(id).texture !== false;

  // ── WHAT A WALL WEARS, AND WHERE ──────────────────────────────────────
  //
  // A wall is not ONE finish. Movie, 26 Sep: *"i'd like to make it easy to for
  // instance choose the bottom 3 ft of a certain wall for LEDGESTONE"* -- so a
  // wall carries a BASE finish that covers it whole, and BANDS laid over that
  // base. Stone to 3 ft with stucco above is one band on a default wall, which
  // is the case this has to make cheap.
  //
  // ── AND A BAND IS ANCHORED TO A NAMED LINE ───────────────────────────
  //
  // Not to "the bottom of the wall", which is what this was and what four
  // separate asks on 27 Sep turned out to be one idea about:
  //
  //   *"the top area where they should start the finishing should be the
  //    bottom of the sill plate"*
  //   *"sometimes the foundation might have finishing too so we should allow
  //    that bottom 'sill' line the location for starting a bottom band"*
  //   *"allow them to move either the upper BOTTOM line to below the bottom of
  //    the SILL, or the lower foundation finish allow it to go above, but make
  //    that bottom of sill the starting point as default position for both"*
  //   *"if there is a gable area allow the full triangle to be filled and then
  //    they can adjust how far up or down the finish is"*
  //
  // THREE LINES, ONE RULE. Each is a place a drafter names rather than a
  // number he measures, each is a DEFAULT position rather than a boundary, and
  // a band may sit on either side of its own:
  //
  //   SILL   the bottom of the sill plate -- where cladding starts. A wall's
  //          finish runs UP from it and a foundation's runs DOWN from it, and
  //          either may cross it.
  //   PLATE  the top of the wall, which is the bottom of a gable triangle.
  //   HEAD   the top of the face, whatever is there -- a ridge, a rake. It is
  //          what makes "fill the gable" a CHOICE rather than a number a
  //          drafter has to guess and re-guess as the roof changes.
  //
  // SO THE OFFSETS MAY BE NEGATIVE, and that is the whole of how a band
  // crosses its line: `sill` with a low of -2 is cladding carried two feet
  // down over the concrete. The old record refused a negative and was right to
  // while every band measured from a wall's foot; it is wrong now.
  const FINISH_ANCHORS = Object.freeze(['sill', 'plate', 'head']);
  const DEFAULT_FINISH_ANCHOR = 'sill';

  // THE STEP IS THE UI'S, THE NUMBER IS THE RECORD'S. Movie: *"make it 1ft
  // changes default and then later when he get the L R commands and the
  // lengthbox we can allow them to use specific length other than 1ft"*. So
  // the nudges move a foot at a time and the field holds real feet -- a typed
  // 2'-6" lands in the same field the buttons move, and needs no migration.
  const FINISH_NUDGE_FT = 1;

  // ── AND NOTHING SITS EXACTLY ON THE WALL'S OWN PLANE ──────────────────
  //
  // Movie, 27 Sep, out of his own practice: *"if these exteriors 'touch' the
  // actual wall, on autocad it would cause problems for renderings and wall
  // drawing, should we offset the new finishes by maybe 0.01ft off the actual
  // wall (that's what i did in archicad to solve this problem)"*.
  //
  // TWO COPLANAR SURFACES ARE AN AMBIGUITY, and every renderer resolves it
  // differently and none of them resolves it stably: the z-buffer has no
  // answer for two faces at one depth, so the picture flickers between them as
  // the camera moves. An exporter has the same trouble in two dimensions --
  // the wall's edge and the finish's edge land on one another and the file
  // carries a doubled line that a drafter then has to hunt for.
  //
  // AN EIGHTH OF AN INCH, which is what 0.01 ft is, and the point is that it
  // is TOO SMALL TO BE A DIMENSION and too big to be a rounding error. Nobody
  // measures it and no float loses it.
  //
  // IT IS NOT A THICKNESS, which is why it is not in the table. `thicknessIn`
  // says what a material IS -- stone is two inches, stucco is nothing, and
  // Movie was explicit that stucco has none. This is a fact about DRAWING
  // rather than about building, so a flat finish keeps its honest zero and
  // still never shares a plane with the sheathing behind it.
  //
  // DECLARED HERE AND USED WHEN THERE IS GEOMETRY TO USE IT ON. The 2D hatch
  // is painted rather than built, so nothing can z-fight with it today; the
  // number is here so that the 3D window and any exporter find it already
  // named and already reasoned about, instead of each inventing its own.
  // AND HE PREDICTED WHERE IT WILL BITE: *"similar to the garage connection
  // ... we might run into similar issues i predict"*. He is right, and the
  // precedent is this repo's own. Every defect at the garage-to-house junction
  // has been the same shape -- two surfaces at one place and no rule saying
  // which is in front. Board #30's one-foot standoff where a garage wall meets
  // a house corner, #35's garage showing THROUGH the house, #52 and #53's wall
  // line at the abutting band, and on 27 Sep the gable rake: a roof plane
  // projecting to a line, filling nothing, invisible for as long as the wall
  // behind it was the same white.
  //
  // MEASURED ON repro-garage-house, the sharpest example: the garage's
  // concrete tops out THREE EIGHTHS OF AN INCH above the house's -- 8.125
  // against 8.09375, two different answers to "how tall is the foundation" --
  // and an occlusion test that asked `>=` let a face through on it. A standoff
  // does not fix that; it makes the two surfaces DECIDABLE, which is the most
  // any drawing can do about a junction whose numbers disagree.
  // AND NOTHING NEEDS IT TODAY, which is the better outcome: the thin
  // finishes carry a real half inch now, so no row in the table stands at
  // zero and nothing shares a plane with the sheathing on its own account.
  // Kept because it is the documented answer to a question that will be asked
  // again the moment a finish with no thickness is added, and because the 3D
  // window will want a minimum it did not have to invent.
  const FINISH_STANDOFF_FT = 0.01;

  // WHERE A BAND SITS, in the face's own elevation feet. `lines` is what the
  // painter knows and the record does not: the three named heights for THIS
  // face. A band with `toTop` runs to the head whatever the head turns out to
  // be, which is what fills a gable.
  const bandRange = (band, lines) => {
    if (!band || !lines) return null;
    const at = lines[band.anchor || DEFAULT_FINISH_ANCHOR];
    if (!Number.isFinite(at)) return null;
    const lo = at + (Number(band.lowFt) || 0);
    const hi = band.toTop ? lines.head : at + (Number(band.highFt) || 0);
    if (!Number.isFinite(hi) || hi <= lo) return null;
    return { lo, hi };
  };

  // AND HOW FAR ALONG THE WALL IT RUNS. Movie: *"allow the user move the
  // bottom or top up by 1' and also on the sides by 1ft"*. Insets from each
  // END of the wall, so a band need not run its full width -- measured from
  // the ends rather than as a start and a length, because that is what a
  // drafter adjusts: he pulls the stone back from a corner.
  const bandSpan = (band, loU, hiU) => {
    const a = loU + Math.max(0, Number(band?.startFt) || 0);
    const b = hiU - Math.max(0, Number(band?.endFt) || 0);
    return b > a ? { lo: a, hi: b } : null;
  };

  // A BAND IS A HEIGHT RANGE, NOT A RECTANGLE, and the difference is that a
  // range follows the wall. Stored as a rectangle in elevation space it would
  // be measured off whichever elevation the drafter happened to be looking at,
  // and moving the wall, or reading it on the other elevation, would leave the
  // stone behind.
  //
  // LAST BAND WINS, which is paint order and not a rule to remember. A drafter
  // who puts stone up to 3 ft and then shake from 2 to 6 gets shake over the
  // top foot of the stone, the same as if they had drawn it that way, rather
  // than an error about an overlap they can see perfectly well.
  //
  // HALF OPEN, [lo, hi), so two bands stacked at the same height do not fight
  // over it: the upper one owns the line.
  const finishAtFt = (wall, elev, lines) => {
    const bands = Array.isArray(wall?.finishBands) ? wall.finishBands : [];
    for (let i = bands.length - 1; i >= 0; i -= 1) {
      const band = bands[i];
      const span = bandRange(band, lines);
      if (span && elev >= span.lo && elev < span.hi) {
        // A NUMBERED BAND (finish-list.js) wears its own row's colour, which
        // may be the finish's own -- never the wall's by accident.
        return Object.freeze({ id: band.finishId, band,
          color: band.color || (band.finishNo ? null : wall?.finishColor) || null,
          no: band.finishNo || null });
      }
    }
    return Object.freeze({ id: wall?.finish || DEFAULT_FINISH_ID, band: null,
      color: wall?.finishColor || null, no: wall?.finishNo || null });
  };

  // EVERY FINISH ON A WALL, base first and bands in the order they were laid.
  // What a legend needs, and what a painter needs to know whether to set up a
  // pattern at all.
  const finishesOnWall = wall => Object.freeze([
    wall?.finish || DEFAULT_FINISH_ID,
    ...(Array.isArray(wall?.finishBands) ? wall.finishBands.map(b => b.finishId) : []),
  ].filter((id, i, all) => all.indexOf(id) === i));

  // ── A SIDE FACE WITH ITS OWN FINISH (jb, 1 Dec 2026) ──────────────────
  //
  // jb, on the TIMBER covered entry between two 1 FT wing walls: "the
  // exterior on the inside walls i can't grab", and chose (card, 1 Dec) to
  // give each wing's inside face its OWN material. A wall record has one
  // finish for all its faces; `sideFinishes` names a whole-face finish for
  // one of its two long faces, by the side of its stored line (start to
  // end): `left` is the face on the left normal (-dz, dx), `right` the other.
  // Absent = the face wears the wall's own finish, bands and all.
  const WALL_SIDES = Object.freeze(['left', 'right']);
  const sideFinishOf = (wall, side) => {
    const own = wall && wall.sideFinishes && typeof wall.sideFinishes === 'object'
      ? wall.sideFinishes[side] : null;
    return typeof own === 'string' && own ? own : null;
  };
  // The wall as that face wears it: its side finish over the whole face (no
  // bands, colour or shapes of the wall's), or the wall itself.
  const sideWall = (wall, side) => {
    const id = sideFinishOf(wall, side);
    if (!id) return wall;
    const out = { ...wall, finish: id, finishBands: [], finishSpecials: [], cladSide: side };
    delete out.finishColor;
    delete out.finishNo;
    delete out.heelFinish;
    // ITS OWN COLOUR AND NUMBER (finish-list.js, 6 Dec 2026), when it has them.
    const colour = wall.sideColors && wall.sideColors[side];
    if (typeof colour === 'string' && colour) out.finishColor = colour;
    const no = wall.sideFinishNos && wall.sideFinishNos[side];
    if (no) out.finishNo = no;
    return out;
  };

  // ── AND WHETHER THE BAND IS CAPPED ────────────────────────────────────
  //
  // Movie gave the test himself, in the same breath as the ledge: *"(if its not
  // at top of wall)"*, *"at top of the wall won't need a legde"*. A water table
  // is the TERMINATION of a wainscot, so stone carried to the soffit has
  // nothing to terminate and takes none -- and that is a fact about the BAND,
  // not about the material, which is why `cap` on the row is a default and
  // this is the question a painter actually asks.
  //
  // THE BASE FINISH IS NEVER CAPPED, because it has no top to stop short at:
  // it runs the whole wall by definition. Only a band can end in mid air.
  const bandIsCapped = (band, lines) => {
    if (!band || !finishById(band.finishId)?.cap) return false;
    const span = bandRange(band, lines);
    return !!span && Number.isFinite(lines?.head) && span.hi < lines.head - 1e-6;
  };

  // ── CUSTOM WIDTH (jb, 15 Nov 2026) ─────────────────────────────────────
  //
  // "add one more selection that allows the user to enter the WIDTH of the
  // wall and just make a basic wall that width ... so the user can enter a
  // specific width he wants for a specific wall". The TYPE is 'custom' and
  // the width lives on the wall itself (`widthIn`), so two custom walls can
  // be two widths. It is ONE plain layer -- the stud fill, which is the
  // blank wall colour with no hatch -- so it reads as a basic wall.
  //
  // wallTypeOf(wall) IS THE ONE ANSWER to "what is this wall made of", for
  // every painter: a custom wall gets its own row built from its width, any
  // other the table's row (a retired id its substitute, an unknown one 2x6).
  const CUSTOM_WALL_TYPE_ID = 'custom';
  const CUSTOM_WALL_MIN_IN = 0.5;
  const CUSTOM_WALL_MAX_IN = 48;
  const CUSTOM_WALL_DEFAULT_IN = 4.5;
  const customWidthIn = value => {
    const n = Number(value);
    return Number.isFinite(n) && n >= CUSTOM_WALL_MIN_IN && n <= CUSTOM_WALL_MAX_IN ? n : null;
  };
  const inchWords = inches => {
    const F = window.DraftFormatters;
    return F?.formatInchesOnly ? F.formatInchesOnly(inches) : `${inches}"`;
  };
  const customCache = new Map();
  const customWallType = widthIn => {
    const w = customWidthIn(widthIn) ?? CUSTOM_WALL_DEFAULT_IN;
    if (!customCache.has(w)) {
      customCache.set(w, Object.freeze({ id: CUSTOM_WALL_TYPE_ID, custom: true,
        label: `Custom Width  (${inchWords(w)})`, totalIn: w,
        layers: Object.freeze([Object.freeze({ in: w, fill: 'stud' })]) }));
    }
    return customCache.get(w);
  };
  // ── WALL TYPES THE DRAFTER MAKES (jb, 16 Nov 2026) ─────────────────────
  //
  // "can i have another button - create wall-type. which will allow the user
  // to identify the 'slice compoments' of the wall with their thicknesses
  // showing. allow the user to 'hatch or shade' each slice" -- and "this is
  // needed for the foundation walls too exactly the same".
  //
  // A MADE TYPE IS A ROW LIKE THE TABLE'S: an id, a label, a total and its
  // layers listed outside to inside. Each layer carries a NAME (DRYWALL,
  // 2X6 STUDS ...), its inches, and its `fill` -- the three wall fills
  // (stud / concrete / insulation) or any SHAPE hatch id (render-2d.js
  // SHAPE_HATCHES). A slice may be 0" thick: a vapour barrier is a line.
  //
  // FOUNDATION TYPES SHOW SLICES BY PLAN (jb: "a foundation wall ... that
  // shows the 8" conc on the foundation plan, but shows the other component
  // (air space and 2x4 wall with batt insul, VB and gyp finish) but those
  // parts to not show on foundation, the full wall to show on Basement
  // Plan"). `fdn` / `bsmt` false hide a slice on that plan; the hidden ones
  // keep their room, so the concrete stands in the same place on both.
  //
  // THE TYPES LIVE IN THE DRAWING FILE (`wallTypes`), so a file opens with
  // its walls anywhere. This registry is what every painter's wallTypeOf()
  // reads: each page that opens a drawing hands it over (adoptDrawing),
  // holograms' source files included.
  const USER_WALL_TYPE_PREFIX = 'wt_';
  const USER_WALL_TYPE_KINDS = Object.freeze(['floor', 'foundation']);
  const USER_SLICE_FILLS = Object.freeze(['stud', 'concrete', 'insulation',
    'black', 'grey', 'lightgrey', 'white', 'transparent', 'dots',
    'siding_h', 'siding_v_bb', 'shake', 'ledgestone', 'ashlar', 'roundstone', 'fieldstone', 'brick']);
  const USER_SLICE_MAX = 24;
  const isUserWallTypeId = id => typeof id === 'string' && id.startsWith(USER_WALL_TYPE_PREFIX)
    && /^wt_[a-z0-9_-]{1,40}$/i.test(id);
  const sliceInches = value => {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 && n <= CUSTOM_WALL_MAX_IN ? Math.round(n * 64) / 64 : null;
  };
  const cleanWords = (value, max = 40) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max).toUpperCase();
  // A type as the file may carry it, made safe, or null. Read once on the
  // way in, so everything past here can trust the row.
  const normalizeUserWallType = raw => {
    if (!raw || !isUserWallTypeId(raw.id)) return null;
    const layers = (Array.isArray(raw.layers) ? raw.layers : []).slice(0, USER_SLICE_MAX).map(layer => {
      const inches = sliceInches(layer?.in);
      if (inches == null) return null;
      return Object.freeze({
        in: inches,
        fill: USER_SLICE_FILLS.includes(layer?.fill) ? layer.fill : 'stud',
        name: cleanWords(layer?.name),
        ...(layer?.fdn === false ? { fdn: false } : {}),
        ...(layer?.bsmt === false ? { bsmt: false } : {}),
      });
    }).filter(Boolean);
    const totalIn = Math.round(layers.reduce((sum, layer) => sum + layer.in, 0) * 64) / 64;
    if (!layers.length || !(totalIn >= CUSTOM_WALL_MIN_IN) || totalIn > CUSTOM_WALL_MAX_IN) return null;
    const name = cleanWords(raw.name) || 'MY WALL';
    return Object.freeze({
      id: raw.id, user: true, name,
      kind: USER_WALL_TYPE_KINDS.includes(raw.kind) ? raw.kind : 'floor',
      label: `${name}  (${inchWords(totalIn)})`,
      totalIn, layers: Object.freeze(layers),
    });
  };
  // What the file writes back: the plain row, no label (it is derived).
  const userWallTypeRecord = type => ({
    id: type.id, name: type.name, kind: type.kind,
    layers: type.layers.map(layer => ({ name: layer.name, in: layer.in, fill: layer.fill,
      ...(layer.fdn === false ? { fdn: false } : {}),
      ...(layer.bsmt === false ? { bsmt: false } : {}) })),
  });
  const normalizeUserWallTypes = raw => {
    const seen = new Set();
    return (Array.isArray(raw) ? raw : []).map(normalizeUserWallType)
      .filter(type => type && !seen.has(type.id) && seen.add(type.id));
  };
  const userRegistry = new Map();
  // ── STOCK SLICED TYPES (jb, 16 Nov 2026) ──────────────────────────────
  //
  // "can we make another 8\" conc foundation wall, but this one will show as
  // only 8\" foundation on the FOUNDATION PLAN, but on the Basement plan the
  // other part of the wall will show the 1/2\" air space and 5.5\" batt
  // insulated wall studs". A made foundation type does exactly this, so the
  // stock one IS a made type every page already holds: same `wt_` id shape,
  // same slices, same FDN / BSMT flags, so the plans, LAYOUT sheets, sections,
  // WALL SECTION and ESTIMATES all treat it as they treat one jb made. It is
  // `stock`: never written into a file's `wallTypes`, never edited on the
  // card, and a file cannot redefine it. Slices outside to inside.
  const STOCK_WALL_TYPES = Object.freeze([
    { id: 'wt_stock_conc8_bsmt', name: '8" CONC + 2X6 BSMT', kind: 'foundation', layers: [
      { name: '8" CONCRETE', in: 8, fill: 'concrete' },
      { name: 'AIR SPACE', in: 0.5, fill: 'transparent', fdn: false },
      // A plain stud wall on the plan, as jb drew it on his BASEMENT plan.
      { name: '2X6 STUDS + BATT', in: 5.5, fill: 'stud', fdn: false },
    ] },
  ].map(raw => Object.freeze({ ...normalizeUserWallType(raw), stock: true })));
  const isStockWallType = id => STOCK_WALL_TYPES.some(type => type.id === id);
  STOCK_WALL_TYPES.forEach(type => userRegistry.set(type.id, type));
  const registerUserWallTypes = raw => {
    normalizeUserWallTypes(raw).forEach(type => {
      if (!isStockWallType(type.id)) userRegistry.set(type.id, type);
    });
  };
  // A DRAWING, AND EVERY FILE SHOWN UNDER IT AS A HOLOGRAM, to any depth the
  // format keeps (four).
  const adoptDrawing = (saved, depth = 0) => {
    if (!saved || typeof saved !== 'object') return;
    registerUserWallTypes(saved.wallTypes);
    if (depth < 5 && Array.isArray(saved.holograms)) {
      saved.holograms.forEach(holo => adoptDrawing(holo?.source, depth + 1));
    }
  };
  const userWallTypeById = id => userRegistry.get(id) || null;
  // THE TYPES A DRAWING MADE, for its TYPE chips: the file's own list, as
  // the registry holds them now.
  const userWallTypesOf = saved => normalizeUserWallTypes(saved?.wallTypes)
    .filter(type => !isStockWallType(type.id))
    .map(type => userRegistry.get(type.id) || type);
  const newUserWallTypeId = () => `${USER_WALL_TYPE_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  // WHICH SLICES A PLAN SHOWS: 'fdn' on the FOUNDATION plan, 'bsmt' on the
  // BASEMENT plan, null (every slice) anywhere else.
  const sliceShows = (layer, planKind) => !planKind || layer?.[planKind] !== false;
  const hasSlicesFor = (type, planKind) => (type?.layers || []).some(layer => sliceShows(layer, planKind));
  const isFoundationWallType = id => FOUNDATION_WALL_TYPE_IDS.includes(id)
    || userWallTypeById(id)?.kind === 'foundation';

  // A WALL WHOSE TYPE IS NOT A ROW OF THE TABLE -- a CUSTOM WIDTH, or one the
  // drafter made. Every painter asks this first and then wallTypeOf(), so a
  // made type draws, mitres and measures wherever a custom one already does.
  const isCustomWidthWall = wall => (wall?.wallType || '') === CUSTOM_WALL_TYPE_ID;
  const isCustomWall = wall => isCustomWidthWall(wall) || isUserWallTypeId(wall?.wallType);
  const wallTypeOf = (wall, fallbackId = 'stud_2x6') => {
    if (isCustomWidthWall(wall)) return customWallType(wall.widthIn);
    if (isUserWallTypeId(wall?.wallType)) {
      const made = userWallTypeById(wall.wallType);
      if (made) return made;
      // A MADE TYPE THIS PAGE WAS NOT HANDED draws at the width it was
      // saved at (widthIn rides on the wall for exactly this), never 2x6.
      if (customWidthIn(wall.widthIn) != null) return customWallType(wall.widthIn);
    }
    const id = wall?.wallType || fallbackId;
    return WALL_TYPES.find(t => t.id === id)
      || WALL_TYPES.find(t => t.id === LEGACY_WALL_TYPES[id])
      || WALL_TYPES.find(t => t.id === fallbackId)
      || WALL_TYPES[1];
  };
  const wallThicknessFt = wall => wallTypeOf(wall).totalIn / 12;

  // ── OFFSET FROM LINE (jb, 16 Nov 2026) ──────────────────────────────────
  // "have spot where the user can displace the wall from the line ... i will
  // use 8" for mine": a basement's insulated stud wall traced along the
  // foundation line but standing 8" inside it, clear of the concrete, so the
  // two walls never overlap. `offsetFt` on the wall moves its whole body off
  // its stored line, AWAY from the line on the side the body already sits
  // (WALL SIDE); a negative offset moves it the other way. A CENTERLINE wall
  // moves the way a LEFT-referenced ('left') body lies. The stored line stays
  // where it was drawn, so corners still join at their shared points and the
  // faces mitre as before, each pushed by its own wall's offset.
  //
  // `wallLineShiftFt` IS THE ONE NUMBER every face calculation adds to its
  // start offset (geometry-2d wallFaceOffsets, render-2d, fixture-geometry,
  // cut-marks, trim-extend, cut-view), signed along the wall's own normal
  // (-dz, dx)/len.
  const WALL_OFFSET_MAX_FT = 20;
  const wallOffsetFt = wall => {
    const v = Number(wall?.offsetFt);
    if (!Number.isFinite(v) || Math.abs(v) < 1e-9) return 0;
    return Math.max(-WALL_OFFSET_MAX_FT, Math.min(WALL_OFFSET_MAX_FT, v));
  };
  const wallLineShiftFt = wall => (wall?.refLine === 'right' ? -1 : 1) * wallOffsetFt(wall);

  window.DraftWallTypes = Object.freeze({
    WALL_TYPES,
    CUSTOM_WALL_TYPE_ID,
    CUSTOM_WALL_MIN_IN,
    CUSTOM_WALL_MAX_IN,
    CUSTOM_WALL_DEFAULT_IN,
    customWidthIn,
    customWallType,
    isCustomWall,
    isCustomWidthWall,
    wallTypeOf,
    USER_WALL_TYPE_PREFIX,
    USER_WALL_TYPE_KINDS,
    USER_SLICE_FILLS,
    USER_SLICE_MAX,
    isUserWallTypeId,
    sliceInches,
    normalizeUserWallType,
    normalizeUserWallTypes,
    userWallTypeRecord,
    registerUserWallTypes,
    adoptDrawing,
    userWallTypeById,
    userWallTypesOf,
    newUserWallTypeId,
    STOCK_WALL_TYPES,
    isStockWallType,
    sliceShows,
    hasSlicesFor,
    isFoundationWallType,
    wallThicknessFt,
    WALL_OFFSET_MAX_FT,
    wallOffsetFt,
    wallLineShiftFt,
    LEGACY_WALL_TYPES,
    FOUNDATION_WALL_TYPE_IDS,
    EXTERIOR_WALL_TYPE_IDS,
    EXTERIOR_FINISHES,
    PANEL_COLOURS,
    PANEL_ROWS,
    PANEL_ROWS_DEFAULT,
    PANEL_SHIFT_MAX_FT,
    normalizePanelLayout,
    panelRowsOf,
    PANEL_GAP_SHADE,
    panelGapShadeOf,
    panelLayout,
    isPanelFinish,
    MASONRY_FINISH_IDS,
    LEGACY_FINISH_IDS,
    DEFAULT_FINISH_ID,
    finishById,
    stockFinishById,
    finishSettingRecord,
    normalizeFinishSettings,
    adoptFinishSettings,
    finishSettingOf,
    finishTextureOn,
    FINISH_THICKNESS_MAX_IN,
    FINISH_PARAM_MAX_IN,
    FASCIA_FINISHES,
    DEFAULT_FASCIA_FINISH_ID,
    fasciaFinishById,
    fasciaFinishIdOf,
    FASCIA_COLOURS,
    DEFAULT_FASCIA_COLOUR,
    fasciaColourOf,
    fasciaColourPickedOf,
    fasciaColoursFor,
    fasciaPainted,
    SOFFIT_FINISHES,
    DEFAULT_SOFFIT_FINISH_ID,
    soffitFinishIdOf,
    trimLookRecord,
    edgeTrimRecord,
    normalizeEdgeTrim,
    trimLookOf,
    roofAtEdge,
    hasEdgeTrim,
    FINISH_ANCHORS,
    DEFAULT_FINISH_ANCHOR,
    FINISH_NUDGE_FT,
    FINISH_STANDOFF_FT,
    bandRange,
    bandSpan,
    finishAtFt,
    finishesOnWall,
    WALL_SIDES,
    sideFinishOf,
    sideWall,
    bandIsCapped,
  });
})();
}
