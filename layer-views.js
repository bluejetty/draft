// LAYER VIEWS — which drawing of a level you are looking at.
//
// A level is not one drawing. MAIN FL has a walls plan, a floor layout, a
// stair drawing and an electrical plan; FOUNDATION has basement walls and
// the concrete below them. MODEL has always known this — it is what the
// layer-set buttons switch between — but the table lived inside
// MODEL.dc.html, so the sheet composer could not see it and a plan viewport
// could only say WHICH LEVEL, never WHICH DRAWING OF IT (board NEW-2 part 2).
//
// This file is that table and nothing else: pure data plus two lookups, no
// DOM, node-loadable, frozen. MODEL and LAYOUT both read it, so the sheet
// set and the drawing board can never disagree about what a view contains.
//
// `contents` is the CAD layer list a view shows. Some of those layers have
// no entity in the drawing format yet (E-POWER, S-SLAB, S-FDN, S-FOOTING) —
// the table states the intent, and a view whose layers carry nothing simply
// deals no sheet rather than a blank one.
//
// `layersFor` IS WIRED, and this is what reads it. Until the composer took
// it, this table's `contents` was read by nothing: the export existed, the
// lists were maintained, and no painter had ever asked one of them what to
// draw. A layer was gated by the PROFILE alone — one answer for the whole
// drawing, not one per view.
//
// Now `layout-plan.js` hands the composed sheet `viewLayers: layersFor(...)`
// and plan-composition.js's `layerShows` asks membership first. So the lists
// below are load-bearing on both sheet pages, and a layer removed from one of
// them stops being drawn on that view.
//
// TWO THINGS THE WIRING DELIBERATELY DOES NOT DO. A record that names NO
// layer is never gated — the format writes the key for eight kinds and omits
// it entirely otherwise, so membership cannot be asked of the rest. And
// MODEL.html is not wired: the Model Space is where a drafter is EDITING, and
// a layer hidden there is one they cannot click.
//
// Naming the retired PLAN / FLOOR / FOUNDATION / E-POWER DIMENSION ids here
// would have left the table lying about layers that no longer exist.
if (!window.DraftLayerViews) {
(() => {
  // 'draft' -- THE LINE TOOL'S LAYER -- RIDES WITH A-ANNO-NOTE ON EVERY VIEW
  // (jb, 26 Nov 2026: "on the construction layout the joist text isn't
  // showing"). A LINE is filed on 'draft', and no list here named it, so
  // every line on a floor level -- a joist callout the drafter picked up
  // among them -- was in the file and on no sheet a view was named for.
  // SITE and ROOF name no views, which is why their lines always printed.
  //
  // A-DIMS-HAND -- THE DIMENSION TOOL'S STRINGS -- RIDE ON EVERY DRAWN VIEW
  // (jb, 2 Dec 2026: "i don't think the HAND DIMS are showing on the layout
  // view"). The same fault again: a hand dimension is filed under the view it
  // was drawn on and on A-DIMS-HAND, no list named that layer, so every one on
  // a floor, basement or foundation sheet was dropped, with HAND DIMS ON in
  // SHOW LAYERS. SITE and ROOF name no views, which is why theirs printed.
  // THE ELECTRIC PLAN (jb, 6 Dec 2026: "you saw on the electric plan how the
  // dims and most text and stuff didn't show just the walls and fixtures etc
  // and the electric stuff"): the walls, doors, windows, stairs and fixtures
  // of the floor plan, the electric and its alarms -- no auto dims, no room
  // tags. The drafter's own hand dims, notes and lines on the card still
  // print, as they do on every view.
  const ELECTRIC_CONTENTS = Object.freeze(['E-POWER', 'E-SAFETY', 'A-WALL-EXT', 'A-WALL-INT', 'A-DOOR', 'A-GLAZ',
    'A-STR', 'A-FIXT', 'A-DIMS-HAND', 'A-ANNO-NOTE', 'draft']);
  const FLOOR_LEVEL_VIEWS = Object.freeze([
    Object.freeze({ id:'e-power', label:'ELECTRIC', contents: ELECTRIC_CONTENTS }),
    // A-FIXT JOINS THE WALLS PLAN (1 Oct). Every fixture -- casework too, now
    // that A-CASE folded into it -- is drawn on the floor plan, and a sheet
    // naming this view hid them all while no view listed the layer.
    // SHAPE JOINS THE PLANS (jb, 6 Nov: "shapes like your tree don't print on
    // layout sheets yet"). A shape is drawn on a level's walls plan and its
    // floor layout in MODEL, and a sheet of either showed none while no view
    // named the layer -- the same fault A-FIXT had above. A NO-DRAFT shape
    // is kept off by plan-composition, not by this list.
    Object.freeze({ id:'plan', label:'FLOOR PLAN (WALLS)', contents: Object.freeze(['A-WALL-EXT', 'A-WALL-INT', 'A-DOOR', 'A-GLAZ', 'A-FL', 'A-FL-DECK', 'A-FL-FLOORING', 'SHAPE', 'A-STR', 'A-FIXT', 'A-DIMS-OVR', 'A-DIMS-EXT', 'A-DIMS-INT', 'A-DIMS-FENS', 'A-DIMS-WIN', 'A-DIMS-DOOR', 'ROOM-IDS-AREA', 'A-DIMS-HAND', 'A-ANNO-NOTE', 'draft']) }),
    // S-COL-FOOTING JOINS S-BEAM HERE (Movie, 25 Sep). A floor's beam was
    // already on this view and what holds it up was on none: S-COL-FOOTING
    // appeared only in the FOUNDATION set below, so a post on MAIN FL was a
    // record in the file and on no sheet -- present always, drawn never.
    //
    // THE LAYER NAME IS THE FORMAT'S, not a claim about footings. A column
    // record is written with `layer: 'S-COL-FOOTING'` unconditionally
    // (drawing-format.js:657) whether it stands on a pad or on the beam
    // below, so a floor view that wants to draw posts has to name that layer.
    // Renaming it would be a format change for a word.
    Object.freeze({ id:'floor', label:'FLOOR LAYOUT (FLOOR)', contents: Object.freeze(['S-BEAM', 'S-COL-FOOTING', 'S-SLAB', 'A-FL', 'SHAPE', 'A-DIMS-OVR', 'A-DIMS-EXT', 'A-DIMS-INT', 'A-DIMS-COLS', 'A-DIMS-HAND', 'A-ANNO-NOTE', 'draft']) }),
    Object.freeze({ id:'stair', label:'STAIR', contents: Object.freeze(['A-STR', 'A-FL', 'STAIR SECTION', 'A-ANNO-NOTE', 'draft']) }),
  ]);
  const LEVEL_LAYER_VIEWS = Object.freeze({
    5: FLOOR_LEVEL_VIEWS,
    3: FLOOR_LEVEL_VIEWS,
    1: Object.freeze([
      Object.freeze({ id:'e-power', label:'ELECTRIC', contents: ELECTRIC_CONTENTS }),
      // THE BASEMENT PLAN IS DIMENSIONED TOO (Movie, 12 Oct: dimensions on
      // every plan but the electric one).
      // A-FIXT JOINS IT (jb, 4 Dec 2026: "the kitchen cabinets sink ref.
      // etc. aren't showing in basement", "also show WC stuff"): a basement
      // kitchen or washroom printed as empty rooms while no list here named
      // the fixtures' layer, as the main floor plan's did until 1 Oct.
      Object.freeze({ id:'plan', label:'BASEMENT (WALLS)', contents: Object.freeze(['A-WALL-EXT', 'A-WALL-INT', 'A-DOOR', 'A-GLAZ', 'SHAPE', 'A-FIXT', 'ROOM-IDS-AREA', 'A-DIMS-OVR', 'A-DIMS-EXT', 'A-DIMS-INT', 'A-DIMS-FENS', 'A-DIMS-WIN', 'A-DIMS-DOOR', 'A-DIMS-HAND', 'A-ANNO-NOTE', 'draft']) }),
      // A-DIMS-FENS AND A-DIMS-INT JOIN THE FOUNDATION (jb, 14 Dec 2026:
      // "the back dimensions aren't showing on the construction plan").
      // auto-dims.js lays a FENS row (foundation windows, from the corners)
      // and an INT row (wall faces) on the foundation like any plan, and
      // MODEL draws them; this list never named either layer, so the sheet
      // dropped those rows and a side with nothing else on it went bare.
      Object.freeze({ id:'foundation', label:'FOUNDATION', contents: Object.freeze(['S-FDN', 'A-GLAZ', 'S-COL-FOOTING', 'S-FOOTING', 'S-BEAM', 'S-SLAB', 'SHAPE', 'A-DIMS-OVR', 'A-DIMS-EXT', 'A-DIMS-INT', 'A-DIMS-FENS', 'A-DIMS-COLS', 'A-DIMS-HAND', 'A-ANNO-NOTE', 'draft']) }),
    ]),
  });
  // SITE and ROOF are whole-level drafting contexts; every other positive
  // level — including levels added with + ADD — is a floor with the
  // standard sets.
  // CEILING JOINS THEM (jb, 29 Nov 2026: "add another 'plan' for the ceiling
  // between 2nd floor and roof plan"). Id 6 is the slot the odd/even
  // numbering left free between 2ND FL (5) and ROOF (7). It carries no
  // floor, so floorLevels() never stacks it as a storey.
  const CEILING_LEVEL_ID = 6;
  const WHOLE_LEVEL_IDS = Object.freeze([CEILING_LEVEL_ID, 7, 8]);
  const layerViewsForLevelId = levelId => {
    const id = Number(levelId);
    return LEVEL_LAYER_VIEWS[id]
      || (id > 0 && !WHOLE_LEVEL_IDS.includes(id) ? FLOOR_LEVEL_VIEWS : []);
  };
  // FOUNDATION opens on the concrete foundation plan; floors open on walls.
  const defaultLayerViewId = levelId => {
    const views = layerViewsForLevelId(levelId);
    if (!views.length) return null;
    return views.some(view => view.id === 'foundation') ? 'foundation' : 'plan';
  };
  // The layer list one view of one level shows. An unknown view id is not an
  // error — it falls back to the level's own default rather than painting
  // nothing, so an old or hand-edited layout still draws.
  const layersFor = (levelId, viewId) => {
    const views = layerViewsForLevelId(levelId);
    if (!views.length) return [];
    const view = views.find(v => v.id === viewId)
      || views.find(v => v.id === defaultLayerViewId(levelId));
    return view ? view.contents : [];
  };

  // The levels that carry a floor, bottom-up. The levels rail lists top-down,
  // so this reverses -- and the reversal is the part worth having one home for:
  // a stair climbs from the level BELOW, and reading this list the wrong way up
  // lands the flight on the wrong storey.
  //
  // It lives here because "does this level have a floor" is a layer-views
  // question -- the filter asks this file's own table -- and the pages that
  // needed the answer were each re-asking it in their own words.
  const floorLevels = levels => (levels || [])
    .filter(level => layerViewsForLevelId(level.id).some(view => view.id === 'floor'))
    .slice()
    .reverse();

  // WHERE A FLOOR OUTLINE SAVES, which is not always the layer set it was
  // drawn on. Lifted from MODEL.dc.html:9262 so the two pages cannot come to
  // different answers -- it is a layer-views question, the same as floorLevels
  // above, and the pages were each about to ask it in their own words.
  //
  // THE SECOND CLAUSE IS THE ONE THAT SURPRISES. Drawn on FOUNDATION, a floor
  // is a concrete slab, which is obvious. Drawn anywhere else on a level that
  // HAS a foundation set, it is STILL a slab -- because a level with a
  // foundation is a level whose floor IS the foundation, whichever layer set
  // the drafter happened to be looking at. Only a level with no foundation set
  // at all gets a plain framed floor.
  //
  // drawing-format.js:218 records what this costs when it is got wrong: "THE
  // FALLBACK IS 'floor', NOT 'plan' ... MODEL.html got this wrong in tier 2a
  // and no fixture could catch it, because the old page always writes the
  // field explicitly."
  const floorHomeView = (viewId, levelId) => {
    if (viewId === 'foundation') return 'foundation';
    return layerViewsForLevelId(levelId).some(view => view.id === 'foundation')
      ? 'foundation' : 'floor';
  };

  window.DraftLayerViews = Object.freeze({
    FLOOR_LEVEL_VIEWS, LEVEL_LAYER_VIEWS, WHOLE_LEVEL_IDS, CEILING_LEVEL_ID,
    layerViewsForLevelId, defaultLayerViewId, layersFor, floorLevels,
    floorHomeView,
  });
})();
}
