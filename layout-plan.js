// LAYOUT plan viewports (board #168): pure helpers that turn a saved drawing's
// plan-level entities into ink on a sheet. Everything model-side stays in feet;
// the caller owns the model→screen transform (toS), built from the viewport's
// architectural scale (paper inches per model foot) and the sheet zoom. The
// wall painter is the shared DraftRender2D one; walls parsed from JSON get
// their shared corners re-interned so the identity-keyed join index works
// exactly as it does in the Model Space.
if (!window.DraftLayoutPlan) {
(() => {
  const { WALL_TYPES, LEGACY_WALL_TYPES } = window.DraftWallTypes;

  // ── SAID ONCE, AND SAID BY NAME ────────────────────────────────────────
  //
  // Both fallbacks below are the shape that cost this repo three defects on
  // 28 Sep: an absent module becomes an empty object or a null stage, the
  // sheet paints, drawPlan returns true, and nothing anywhere says a word.
  // The page looks finished and is missing a storey's worth of stairs.
  //
  // ONCE PER PAGE, NOT PER PAINT. These sit in a draw that runs on every
  // repaint, and sixty identical lines a second is a warning nobody reads.
  // cut-view.js keeps the same shape for its pattern modules.
  let warnedNoStandards = false;
  let warnedNoLayerViews = false;
  let warnedNoLayerStandards = false;
  let warnedNoLevelAssembly = false;

  const num = value => (Number.isFinite(Number(value)) ? Number(value) : null);

  // Walls of one level as the PLAN context shows them: the level's own plan
  // walls plus its foundation structure (the foundation-level PLAN draws the
  // int walls against the poured concrete). Shared endpoints intern to one
  // point object per coordinate so the join index can key on identity.
  // `view` selects WHICH DRAWING of the level: 'plan' is the walls plan,
  // 'foundation' the concrete under it (board NEW-2 part 2). Passing null
  // means "every wall on this level", which is what this function did before
  // views existed -- a saved layout whose viewports carry no view therefore
  // composes byte-for-byte as it did, which the order requires. Only a
  // viewport that names its view gets filtered.
  //
  // Without that filter a FOUNDATION sheet draws the basement walls and the
  // concrete on top of each other, since both live on level 1.
  function planWalls(saved, levelId, view = null) {
    const interned = new Map();
    const intern = raw => {
      const x = num(raw?.x), z = num(raw?.z);
      if (x === null || z === null) return null;
      const key = `${Math.round(x * 4096)},${Math.round(z * 4096)}`;
      if (!interned.has(key)) interned.set(key, { x, y: 0, z });
      return interned.get(key);
    };
    return (Array.isArray(saved?.walls) ? saved.walls : [])
      .filter(wall => wall?.levelId === levelId)
      .filter(wall => view === null || (wall.view || 'plan') === view)
      .map(wall => {
        const start = intern(wall.start), end = intern(wall.end);
        if (!start || !end || start === end) return null;
        // A MADE TYPE (CREATE WALL TYPE, jb 16 Nov 2026) is kept by its id
        // when this page was handed it, or when the wall knows its width.
        const WTm = window.DraftWallTypes;
        const made = !!(WTm?.isUserWallTypeId && WTm.isUserWallTypeId(wall.wallType)
          && (WTm.userWallTypeById(wall.wallType) || Number(wall.widthIn) > 0));
        const custom = (wall.wallType === 'custom' || made) && Number(wall.widthIn) > 0;
        const wallType = custom || made || WALL_TYPES.some(type => type.id === wall.wallType)
          ? wall.wallType
          : (LEGACY_WALL_TYPES[wall.wallType] || 'stud_2x6');
        return {
          ...(custom ? { widthIn: Number(wall.widthIn) } : {}),
          id: wall.id,
          start,
          end,
          levelId,
          // WHICH DRAWING OF THE LEVEL THIS WALL BELONGS TO, carried rather
          // than dropped -- and dropping it was a silent hole for as long as
          // the view argument existed.
          //
          // THE FILTER RUNS TWICE. This function narrows to the view, and
          // then plan-composition's own `forLevel` narrows AGAIN on
          // `item.view` because it is handed every other collection raw. With
          // the field stripped here, the second pass read every wall as
          // 'plan' and threw out the entire foundation drawing -- an empty
          // sheet from a filter that had already done its job.
          //
          // It went unseen because no caller had ever passed a view: the
          // sheet page drew whole levels, so the second filter never had
          // anything to disagree with. The first caller to use the argument
          // (LAYOUT's FOUNDATION sheet, 23 Sep) got a blank page.
          view: wall.view || 'plan',
          wallType,
          ...(made && wall.sliceFlip === true ? { sliceFlip: true } : {}),
          ...(Number(wall.offsetFt) ? { offsetFt: Number(wall.offsetFt) } : {}),
          refLine: ['left', 'right', 'center'].includes(wall.refLine) ? wall.refLine : 'left',
          // A PONY / GUARD / HANDRAIL WALL stays one (jb, 11 Dec 2026): left
          // off here, the sheet drew it as a full wall and the stair's purple
          // showed through it. With it, plan-composition draws the low wall's
          // grey outline over the stairs, filled with the paper.
          ...(wall.pony && typeof wall.pony === 'object' ? { pony: wall.pony } : {}),
          // A STEPPED FOUNDATION PIECE (jb, 21 Dec 2026): its footing and
          // the T/C / B/C drops at each step on the FOUNDATION sheet.
          ...(wall.fdnStep === true ? { fdnStep: true } : {}),
          ...(wall.fdnHung === true ? { fdnHung: true } : {}),
        };
      })
      .filter(Boolean);
  }

  function planOpenings(saved, levelId, walls) {
    const wallIds = new Set(walls.map(wall => wall.id));
    return (Array.isArray(saved?.fenestrations) ? saved.fenestrations : [])
      .filter(opening => opening?.levelId === levelId
        && wallIds.has(opening.wallId)
        && num(opening.offset) !== null
        && num(opening.width) > 0);
  }

  // Extents of the walls in model feet, outside faces included, so the
  // viewport centres on the drawn plan rather than on the reference lines.
  function wallBounds(walls) {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    walls.forEach(wall => {
      const def = (window.DraftWallTypes && window.DraftWallTypes.isCustomWall(wall) ? window.DraftWallTypes.wallTypeOf(wall) : (WALL_TYPES.find(type => type.id === wall.wallType) || WALL_TYPES[1]));
      // A WHOLE ASSEMBLY EACH WAY, ON PURPOSE (audit 3.2 asked). A wall drawn
      // on its LEFT or RIGHT face puts all of its thickness on one side of
      // the line, and a mitred corner carries the outer face past the
      // endpoint by up to the same again -- so half would clip real ink.
      // The cost is a frame up to one wall thickness roomy on a centred wall,
      // which planBounds' callers pad over anyway.
      const reach = def.totalIn / 12;
      [wall.start, wall.end].forEach(pt => {
        minX = Math.min(minX, pt.x - reach); maxX = Math.max(maxX, pt.x + reach);
        minZ = Math.min(minZ, pt.z - reach); maxZ = Math.max(maxZ, pt.z + reach);
      });
    });
    if (minX > maxX) return null;
    return { minX, minZ, maxX, maxZ };
  }

  // ── WHAT A PLAN CLAIMS ON PAPER ──────────────────────────────────────────
  //
  // `wallBounds` above answers "where are the walls", and for a long time that
  // was also the answer to "how big is this viewport" -- which was right only
  // while walls were the only thing a sheet drew. They are not any more.
  //
  // THE MODEL SPACE ALREADY HAD THE SHAPE OF THIS ANSWER and it is followed
  // here rather than invented: MODEL.html's `allPoints` fits a plan over
  // WALLS, LINES, FLOORS, and -- when it needs the whole level -- ROOFS and
  // OUTLINES, with its own comment pointing at MODEL.dc.html:7269's thumbnail
  // bounds as where the five came from. A ROOF or SITE level holds no walls at
  // all, so a bounds over walls alone finds nothing there and frames the level
  // off the side of the sheet.
  //
  // AND THEN THE ONE THING IT NEEDED. Neither page counts DIMENSIONS, and on
  // screen that is correct -- a dimension string outside the fit is one pan
  // away, and including them would re-zoom every drawing the drafter opens.
  // A SHEET CANNOT PAN. What falls outside a viewport is not further away, it
  // is gone, and on Movie's own drawing the strings stand 3 to 4.5 ft outside
  // the walls they measure -- so the sheet was clipping off the very numbers
  // it exists to carry. Measured rather than allowed for, because 4.5 ft is
  // this drawing's answer and not every drawing's.
  //
  // WALLS STILL COUNT THEIR THICKNESS. A wall's record is its reference LINE,
  // and the ink is half an assembly either side of it, which is the whole
  // reason `wallBounds` exists and why this reuses it rather than reading
  // start and end points like the other four collections.
  //
  // LEVEL-WIDE, NO VIEW FILTER, matching what `_planBounds` already asked
  // `planWalls` for. A viewport sized over every view of a level is a superset
  // of the one drawing it shows, and for a FRAME a superset is safe in the one
  // direction that matters: it can be roomier than it needs, never tighter.
  // `floorBelow: false` is for a caller that does NOT draw the storey below --
  // the neighborhood's shell. The frame and the ink have to agree: a box sized
  // for a ghost nobody draws makes the house smaller on the page for nothing,
  // and a box that leaves out a ghost that IS drawn clips it off the paper.
  // The default is on, because every construction sheet draws it.
  // `dims: false` leaves the dimensions out, for a sheet that draws none: the
  // REAL ESTATE listing (jb, 3 Dec 2026). A stray hand dimension a hundred
  // feet off the house shrank the listing's MAIN FL to a smudge.
  // `stamps: false` leaves the BUILDING AREA TAGs out, for the listing that
  // does not draw them in its plans (jb, 5 Dec 2026).
  function planBounds(saved, levelId, { floorBelow: withBelow = true, dims = true, stamps = true } = {}) {
    // A FULL FLOOR'S FRAME TAKES IN ITS HALF-FLOOR, drawn on the same sheet.
    const half = halfLevelUnder(levelId);
    const box = wallBounds(planWalls(saved, levelId)
      .concat(half != null ? planWalls(saved, half) : []));
    let minX = box ? box.minX : Infinity, maxX = box ? box.maxX : -Infinity;
    let minZ = box ? box.minZ : Infinity, maxZ = box ? box.maxZ : -Infinity;
    const eat = pt => {
      const x = num(pt?.x), z = num(pt?.z);
      if (x === null || z === null) return;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    };
    const onLevel = key => (Array.isArray(saved?.[key]) ? saved[key] : [])
      .filter(item => item?.levelId === levelId);
    onLevel('lines').forEach(item => { eat(item.start); eat(item.end); });
    // A DIMENSION'S LABEL STRADDLES ITS LINE, so the outermost row needs room
    // past its own record or half its figure is clipped at the frame edge
    // (Movie's roof plan, 11 Oct: the 70'-0" overall cut in two).
    const DIM_LABEL_ROOM_FT = 1.5;
    const eatDimension = item => [item.start, item.end].forEach(pt => {
      const x = num(pt?.x), z = num(pt?.z);
      if (x === null || z === null) return;
      [-1, 1].forEach(sx => [-1, 1].forEach(sz =>
        eat({ x: x + sx * DIM_LABEL_ROOM_FT, z: z + sz * DIM_LABEL_ROOM_FT })));
    });
    if (dims) onLevel('dimensions').forEach(eatDimension);
    // AND THE BEAM ROWS BORROWED FROM THE LEVEL UNDER, which the floor
    // layout draws (structureUnder) and which stand outside the walls.
    const under = dims ? structureUnder(saved, levelId) : null;
    if (under) {
      (Array.isArray(saved?.dimensions) ? saved.dimensions : [])
        .filter(item => heldByUnder(item, under)
          && item.layer === COLUMN_DIM_LAYER)
        .forEach(eatDimension);
    }
    // AND ITS SHAPES, which print now (jb, 6 Nov): a tree past the house
    // on the SITE level is drawn, so the frame takes it in. A NO-DRAFT
    // shape is sized for too; the frame can be roomier, never tighter.
    // A SHAPE'S OR FLOOR'S ARC BOWS PAST ITS CORNERS (jb, 11 Nov), so the
    // frame takes the flattened ring in.
    const flat = points => (window.DraftGeometry2D?.flattenLoop ? window.DraftGeometry2D.flattenLoop(points) : points);
    ['floors', 'roofs', 'outlines', 'shapes'].forEach(key => onLevel(key)
      .forEach(item => flat(Array.isArray(item.points) ? item.points : []).forEach(eat)));
    // AND ITS ROOM TAGS (jb, 11 Nov: "the room tag still doesn't show on
    // the layout view"): a tag set down outside its area, past the lot's
    // corner, fell outside the frame and the window clipped it. The tag's
    // point with room for its name, and its shape.
    const TAG_ROOM_FT = 1.5;
    // A BUILDING AREA TAG is a block of rows (jb, 3 Dec 2026), and its
    // JUSTIFY point may be a corner: room enough round it for the rows.
    const STAMP_ROOM_FT = 9;
    onLevel('roomTags').forEach(tag => {
      if (tag.stamp && !stamps) return;
      const room = tag.stamp ? STAMP_ROOM_FT : TAG_ROOM_FT;
      if (tag.at) [-1, 1].forEach(sx => [-1, 1].forEach(sz =>
        eat({ x: num(tag.at.x) + sx * room, z: num(tag.at.z) + sz * room })));
      (Array.isArray(tag.points) ? tag.points : []).forEach(eat);
    });
    // AND THE GHOST OF THE STOREY UNDERNEATH (Movie, 12 Oct: "adjust the
    // scale so the larger plan with the extra lightweight lines fits on the
    // upper floors (which are smaller without the background lines)"). The
    // viewport's scale is picked from this box, so an upper floor set back
    // from the one below has to carry it here or the ghost is drawn outside
    // the frame and clipped — which on screen is a pan and on paper is gone.
    if (withBelow) ghostLoops(saved, levelId).forEach(points => points.forEach(eat));
    // AND WHAT HANGS OVER THE WALLS PLAN -- the cantilever above and the
    // roof overhang (overhead-lines.js) -- which by definition lie outside
    // the walls and would otherwise be clipped at the frame.
    if (window.DraftOverheadLines && window.DraftLevelAssembly && window.DraftLayerViews) {
      const LA = window.DraftLevelAssembly;
      const lines = window.DraftOverheadLines.overheadLines({
        levelId,
        ladder: window.DraftLayerViews.floorLevels(Array.isArray(saved?.levels) ? saved.levels : [])
          .map(level => Number(level.id))
          .filter(id => !LA.STOREY_NUMBER || !(id in LA.STOREY_NUMBER) || Number.isInteger(Number(LA.STOREY_NUMBER[id]))),
        outlines: Array.isArray(saved?.outlines) ? saved.outlines : [],
        roofs: Array.isArray(saved?.roofs) ? saved.roofs : [],
      });
      [...lines.cantilevers, ...lines.overhangs].forEach(seg => { eat(seg.start); eat(seg.end); });
    }
    // THE SITE SHEET FRAMES WHAT THE SITE SHEET DRAWS. Its own level carries
    // the lot and nothing else, so sizing it level-by-level like a storey
    // would cut the building off the page -- and a building that does not fit
    // its lot (the case that started all this) is exactly when a drafter
    // needs to see both.
    if (num(levelId) === SITE_LEVEL_ID) {
      const parts = sitePlanParts(saved);
      [...parts.bodies, ...parts.roofs].forEach(item => item.points.forEach(eat));
    }
    if (minX > maxX) return null;
    return { minX, minZ, maxX, maxZ };
  }

  // ── THREE TWINS RETIRED HERE, and naming them is the point ───────────────
  //
  // This file used to carry its own `wallJoins` (68 lines), its own
  // `openingGeometry` (45) and its own `drawOpening2D` (90) -- a second copy
  // of each, beside the shared ones in geometry-2d.js and render-2d.js that
  // the Model Space draws with. Its own header called it out and then did it
  // anyway: "the wall painter is the shared DraftRender2D one".
  //
  // WHAT THAT COST WAS NOT LINES, IT WAS AGREEMENT. A door on a construction
  // sheet and the same door on the drafter's screen were drawn by two
  // different painters and placed by two different clamps -- the shared
  // `openingGeometry` clamps an opening against its NEIGHBOURING WALLS
  // (`clampOpeningToWall` takes the whole wall list), this file's twin clamped
  // it between two fixed jamb margins and knew nothing about neighbours. Two
  // answers to "where does this window sit", and the sheet is the one that
  // goes to site.
  //
  // WHAT THIS FILE KEEPS is the half that is genuinely its own: turning SAVED
  // JSON into entities the painters can take -- interning shared corners so
  // the identity-keyed join index works, resolving legacy wall types, and
  // filtering to a level and a view. That is parsing, not drawing, and it has
  // no twin anywhere.

  // The opening clamp needs a wall's total thickness as a function, because
  // the shared geometry asks per wall rather than being told once.
  // THE MODEL SPACE'S OWN LOOK, carried rather than re-chosen: these are the
  // literals MODEL.dc.html:17038 passes its floor painter and :8899 its
  // dimension painter. A sheet that picked its own blues would be a second
  // opinion about what a floor looks like, which is the whole disease this
  // file is being cured of.
  const FLOOR_COLORS = Object.freeze({
    fill: 'rgba(89,128,166,0.16)',
    fillPreview: 'rgba(89,128,166,0.12)',
    stroke: '#47779a',
    strokePreview: 'rgba(89,128,166,0.72)',
    selected: '#5980a6',
  });
  // MODEL.dc.html:2462's own STAIR_COLOR, carried for the same reason as the
  // floor blues above -- a stair drawn violet on screen and some other colour
  // on the sheet is two opinions about one object.
  const STAIR_COLOR = '#5d4a8a';
  // MODEL.dc.html:2518 and :15703. The fill is a translucent white so a
  // fixture reads as a solid object over the floor tint without hiding the
  // wall behind it.
  const FIXTURE_COLOR = '#1d1f20';
  const FIXTURE_FILL = 'rgba(255,255,255,0.65)';
  // ── A SHAPE'S INK ON PAPER, AND WHAT IT SAYS ABOUT ITSELF ─────────────
  //
  // render-2d's drawShape2D reads five keys off its env, listed at
  // model/01-skin-view.js paintEnv: the colour, isPrinting, the flooring
  // table and the two area helpers. The colour is the day skin's draw-shape
  // (palette.js), the one MODEL shows on a white ground, so a shape is the
  // same green on the sheet as on the board. isPrinting drops the corner
  // handles, which are an editor's and not paper's.
  //
  // THE AREA IS THE SHOELACE the Model Space uses, restated here as its
  // paintEnv restates it, and labelled in the drawing's own units -- a
  // metric drawing's area reads in m², as a room tag's does there.
  const SHAPE_COLOR = '#2f6b5b';
  const shapeAreaSqFt = points => {
    if (!Array.isArray(points) || points.length < 3) return 0;
    // A SHAPE WITH ARCS (jb, 11 Nov) counts its bows, as the Model Space does.
    const G = window.DraftGeometry2D;
    if (G?.loopHasArcs?.(points)) return G.loopAreaSqFt(points);
    let doubled = 0;
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i], b = points[(i + 1) % points.length];
      doubled += a.x * b.z - b.x * a.z;
    }
    return Math.abs(doubled) / 2;
  };
  // A VIEWPORT'S TEXT SIZE (jb, 25 Dec 2026: "i might need to adjust the sizes
  // of text for drawings ... allow the user to adjust it"): `env.textSize`,
  // { names, dims, other }, each a multiplier on that lettering's printed
  // size and absent at 1. The line work keeps its own ink.
  const textSizeOf = (env, kind) => {
    const v = Number(env?.textSize?.[kind]);
    return v > 0 ? v : 1;
  };
  const shapeEnv = (saved, inkScale, textScale = 1) => ({
    textScale,
    shapeColor: SHAPE_COLOR,
    inkScale,
    isPrinting: true,
    flooringTypes: window.DraftDrawingFormat?.FLOORING_FINISHES || [],
    outlineAreaSqFt: shapeAreaSqFt,
    areaLabel: sqFt => (sqFt > 0
      ? (saved?.units === 'metric'
        ? `${(Math.round(sqFt * 0.09290304 * 10) / 10).toLocaleString('en-US')} m\u00b2`
        : `${(Math.round(sqFt * 10) / 10).toLocaleString('en-US')} SQ FT`)
      : ''),
  });

  // A ROOM TAG ON PAPER: its name, the size as typed (every sheet), and
  // the AREA a shaped tag measures in the drawing's own units -- the same
  // figure MODEL shows under the name (model/01 roomTagEnv), not the
  // painter's SQ FT fallback on a metric drawing. Printing, so no UNDER MIN
  // nag reaches paper.
  // `inkScale` locks a SCREEN-size tag to the size it prints, so it zooms
  // with the paper like the dimensions (jb, 19 Nov).
  const roomTagEnv = (saved, inkScale, textScale = 1) => ({
    textScale,
    color: '#1d1f20',
    inkScale,
    isPrinting: true,
    // THE TYPED SIZE TEXT ON EVERY SHEET (jb, 2 Dec 2026: "shows on the
    // model plan but not on construction plan"). It was a listing's alone
    // (Movie, 1 Oct, below); jb's TOTAL and 2ND FL tags carry their figure
    // there, so a construction sheet prints it as MODEL draws it: the name,
    // the typed text, then the measured area when SHOW AREA is on.
    areaFor: tag => tag.size || '',
    areaLabel: sqFt => (saved?.units === 'metric'
      ? `${(Math.round(sqFt * 0.09290304 * 10) / 10).toLocaleString('en-US')} m\u00b2`
      : `${Math.round(sqFt).toLocaleString('en-US')} SQ FT`),
    // A BUILDING AREA TAG (jb, 3 Dec 2026): the same rows MODEL draws, in
    // one block, so a sheet at any scale keeps them apart.
    stampCells: tag => (window.DraftAreaStamp
      ? window.DraftAreaStamp.cells(tag, saved, {
        metric: saved?.units === 'metric',
        areaLabel: sqFt => (saved?.units === 'metric'
          ? `${(Math.round(sqFt * 0.09290304 * 10) / 10).toLocaleString('en-US')} m\u00b2`
          : `${Math.round(sqFt).toLocaleString('en-US')} SQ FT`),
      }) : []),
  });

  // THE FIGURE ON A SHEET'S DIMENSION: the drawing's own switch (a sheet off
  // a metric drawing printed feet-and-inches while its window tags printed
  // millimetres), and a dimension that chose its own units for itself --
  // IMPERIAL, METRIC or both on one line (jb, 10 Nov). The site strings are
  // computed rows with no `units` and follow the switch.
  const dimLabel = saved => {
    const fmt = window.DraftFormatters || {};
    return (ft, dimension) => (fmt.formatDimension
      ? fmt.formatDimension(ft, saved?.units, dimension?.units, dimension?.round) : `${Math.round(ft)}'`);
  };

  const DIMENSION_COLORS = Object.freeze({
    stroke: '#365e86',
    selected: '#5980a6',
    selectedHalo: 'rgba(89,128,166,0.35)',
    preview: 'rgba(89,128,166,0.58)',
    labelBack: 'rgba(255,255,255,0.92)',
    // DIM STYLE ARCHICAD's black (render-2d): slashes and figures, lines grey.
    ink: '#1d1f20',
  });

  const thicknessFt = wall =>
    ((window.DraftWallTypes && window.DraftWallTypes.isCustomWall(wall) ? window.DraftWallTypes.wallTypeOf(wall) : (WALL_TYPES.find(type => type.id === (wall.wallType || 'stud_2x6')) || WALL_TYPES[1])).totalIn / 12);

  // Paint one plan viewport. The ORDER and the FILTERING are
  // plan-composition.js's now, shared with the Model Space; this builds the
  // env that composition draws through.
  //
  // `padFt` IS THE ZOOM FACT, not a geometry one, and it arrives from the
  // caller for that reason: the wall boundary stroke is centred on the face,
  // so an opening's gap has to reach a little past each face to interrupt it,
  // and "a little" is a couple of SCREEN pixels. The sheet owns its camera.
  // ── THE ROOF PLAN SHEET ──────────────────────────────────────────────────
  //
  // Movie, 6 Oct: "yes lets do the roof plan sheet" -- the ROOF PLAN sheet was
  // dealt by name and left blank, because this painter drew a level only
  // through its walls and the roof level has none. It draws what the Model
  // Space's roof plan draws (MODEL.html paintRoofs): every roof on the level,
  // each stopped at the outside face of a storey whose own roof stands over
  // it, and the tops of the exterior walls each roof stands on, thin and solid
  // (geometry-2d roofBearing, render-2d drawWallTops2D). False when the level
  // has no roofs either, so a caller still learns there was nothing to draw.
  // The plate line's ink on paper: MODEL.dc.html's own, like every other
  // literal in this file.
  const ROOF_PLATE_INK = '#1d1f20';

  const LOWER_ROOF_PRINT = '#9a9a9a';
  // The ROOF level's sheet, and the grey of MODEL's gable wall band
  // (model/01 paintGableWallBands).
  const ROOF_SHEET_LEVEL_ID = 7;
  const GABLE_WALL_FILL = 'rgba(120,126,134,0.55)';
  const ROOF_VENT_FILL = '#ffffff';
  // ── THE COMPANY'S LAYER TABLE, read once per paint ──────────────────────
  // STANDARDS.html writes visible / printable / weight / linetype into the
  // active standards profile; this is the one place a sheet reads them back.
  const layerTableNow = () => {
    const profiles = window.DraftProfileManager;
    const layerApi = window.DraftLayerStandards;
    return profiles && layerApi
      ? layerApi.normaliseLayerStandards(
        profiles.getActive('standards')?.content?.model?.layerStandards)
      : null;
  };

  // ── THE PEN TABLE GOES IN FRONT OF THE CONTEXT (jb, 9 Nov) ──────────────
  //
  // "walls heavy, dims light, hidden dashed", printed that way. Every public
  // painter in this file hands its context through here first, so the canvas
  // (screen, print and PDF) and the DXF recorder alike stroke each layer at
  // the pen the company standard gives it -- pen-table.js listens for the
  // `dxfLayer` plan-composition names before each piece. Wrapping twice is
  // harmless (the proxy recognises itself), which is what lets drawPlan hand
  // on to drawSitePlan and drawLevelMarks without each guarding the other.
  // A page that has not loaded pen-table.js, or a standard with every pen
  // at DEFAULT, paints exactly as before.
  const penned = (ctx, env) => {
    const pens = window.DraftPenTable;
    const table = pens ? layerTableNow() : null;
    if (!table) return ctx;
    return pens.wrap(ctx, { lookup: id => table[id] || null, inkScale: env.inkScale });
  };

  // ── GREY PIECES ON THE ROOF SHEET: ONE OUTLINE (jb, 13 Dec 2026) ──────
  const quadArea = quad => quad.reduce((sum, p, i) => {
    const q = quad[(i + 1) % quad.length];
    return sum + p.x * q.z - q.x * p.z;
  }, 0) / 2;
  // The stretch [t0, t1] of segment a-b strictly inside convex `quad`
  // (Cyrus-Beck), or null. A segment lying on the quad's edge is not inside.
  const insideSpan = (a, b, quad) => {
    const ring = quadArea(quad) < 0 ? quad.slice().reverse() : quad;
    const EPS = 1e-4;
    let t0 = 0, t1 = 1;
    const dx = b.x - a.x, dz = b.z - a.z;
    for (let i = 0; i < ring.length; i += 1) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const ex = q.x - p.x, ez = q.z - p.z;
      const el = Math.hypot(ex, ez);
      if (!(el > 1e-9)) continue;
      // Inside of a CCW ring: left of each edge, by more than EPS feet.
      const num = (ex * (a.z - p.z) - ez * (a.x - p.x)) / el - EPS;
      const den = (ex * dz - ez * dx) / el;
      if (Math.abs(den) < 1e-12) { if (num <= 0) return null; continue; }
      const t = -num / den;
      if (den > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
      if (t0 >= t1) return null;
    }
    return t1 - t0 > 1e-6 ? [t0, t1] : null;
  };
  // The stretches of edge a-b that another piece's edge runs along from the
  // far side (two pieces butting): a seam inside the grey, not its outline.
  const abutSpans = (a, b, quad) => {
    const me = quadArea(quad) < 0 ? quad.slice().reverse() : quad;
    const dx = b.x - a.x, dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    if (!(len2 > 1e-12)) return [];
    const len = Math.sqrt(len2);
    const off = p => Math.abs((p.x - a.x) * dz - (p.z - a.z) * dx) / len;
    const along = p => ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2;
    const out = [];
    me.forEach((p, i) => {
      const q = me[(i + 1) % me.length];
      if (off(p) > 0.01 || off(q) > 0.01) return;
      // Running the other way round = the other piece lies on the far side.
      if ((q.x - p.x) * dx + (q.z - p.z) * dz >= 0) return;
      const t0 = Math.max(0, Math.min(along(p), along(q)));
      const t1 = Math.min(1, Math.max(along(p), along(q)));
      if (t1 - t0 > 1e-6) out.push([t0, t1]);
    });
    return out;
  };
  // Every quad's edges less the stretches inside another quad: the outline
  // of the pieces taken together. [[a, b], ...] in plan feet.
  const quadsOutline = quads => {
    const out = [];
    const rings = quads.map(quad => (quadArea(quad) < 0 ? quad.slice().reverse() : quad));
    rings.forEach((quad, k) => quad.forEach((a, i) => {
      const b = quad[(i + 1) % quad.length];
      const cuts = rings.flatMap((other, j) => (j === k ? []
        : [insideSpan(a, b, other), ...abutSpans(a, b, other)]))
        .filter(Boolean).sort((x, y) => x[0] - y[0]);
      let t = 0;
      const at = u => ({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u });
      cuts.forEach(([c0, c1]) => {
        if (c0 > t + 1e-6) out.push([at(t), at(c0)]);
        t = Math.max(t, c1);
      });
      if (t < 1 - 1e-6) out.push([at(t), at(1)]);
    }));
    return out;
  };
  // A plate wall standing OUTSIDE its own storey's outline -- a stub out past
  // the house, like TIMBER's two 1 ft porch stubs that carry the front
  // columns -- as a filled rectangle on its faces. One per place.
  const greyStubQuads = (saved, plateWalls, thicknessFt) => {
    const geo = window.DraftGeometry2D;
    if (!geo || !geo.wallFaceOffsets) return [];
    const of = key => (Array.isArray(saved?.[key]) ? saved[key] : []);
    const prints = levelId => [
      ...of('outlines').filter(o => Number(o.levelId) === Number(levelId)).map(o => o.points),
      ...of('floors').filter(f => Number(f.levelId) === Number(levelId) && f.view !== 'foundation').map(f => f.points),
    ].filter(pts => Array.isArray(pts) && pts.length >= 3);
    const inOrOn = (pts, p) => {
      if (pts.some((a, i) => geo.pointToSegment(p, { start: a, end: pts[(i + 1) % pts.length] }).d < 0.05)) return true;
      let hit = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
        const a = pts[i], b = pts[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) hit = !hit;
      }
      return hit;
    };
    const seen = new Set();
    const quads = [];
    plateWalls.forEach(wall => {
      const own = prints(wall.levelId);
      if (!own.length) return;
      const mid = { x: (wall.start.x + wall.end.x) / 2, z: (wall.start.z + wall.end.z) / 2 };
      if (own.some(pts => inOrOn(pts, mid))) return;
      const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
      const len = Math.hypot(dx, dz);
      if (!(len > 1e-6)) return;
      const n = { x: -dz / len, z: dx / len };
      const { startOff, endOff } = geo.wallFaceOffsets(wall, thicknessFt(wall));
      const quad = [
        { x: wall.start.x + n.x * startOff, z: wall.start.z + n.z * startOff },
        { x: wall.end.x + n.x * startOff, z: wall.end.z + n.z * startOff },
        { x: wall.end.x + n.x * endOff, z: wall.end.z + n.z * endOff },
        { x: wall.start.x + n.x * endOff, z: wall.start.z + n.z * endOff },
      ];
      const key = quad.map(p => `${p.x.toFixed(2)},${p.z.toFixed(2)}`).sort().join('|');
      if (seen.has(key)) return;
      seen.add(key);
      quads.push(quad);
    });
    return quads;
  };

  function drawRoofPlan(ctx, toS, saved, levelId, env = {}) {
    ctx = penned(ctx, env);
    const geo = window.DraftGeometry2D;
    const render = window.DraftRender2D;
    if (!geo || !render) return false;
    const of = key => (Array.isArray(saved?.[key]) ? saved[key] : []);
    const roofs = of('roofs').filter(roof => roof?.levelId === levelId
      && Array.isArray(roof.points) && roof.points.length >= 3);
    if (!roofs.length) return false;
    const openings = of('surfaceOpenings');
    const roofEnv = {
      isPrinting: true,
      offsetOutline: (pts, dist) => geo.offsetOutline(pts, dist),
      offsetOutlineVariable: (pts, dists) => geo.offsetOutlineVariable(pts, dists),
      roofSkeleton: geo.roofSkeleton,
      cutRoofSegment: geo.cutRoofSegment,
      roofWelds: roof => geo.roofWeldSpans(roof, roofs),
      roofHidden: roof => geo.roofHiddenSpans(roof, roofs),
      roofWallOver: (roof, wallRing) => geo.gableWallOverSpans(roof, roofs, wallRing),
      surfaceOpeningsFor: (hostType, hostId) => openings.filter(opening =>
        opening.hostType === hostType && opening.hostId === hostId
        && Array.isArray(opening.points) && opening.points.length >= 3),
      // THE ROOFING HATCHED (jb, 2 Jan 2027), on the ROOF PLAN sheet only.
      ...(env.siteFootprint !== true && env.shell !== true && env.listing !== true && window.DraftRoofVents?.drawHatch
        ? { roofHatch: (c, s, roof) => window.DraftRoofVents.drawHatch(c, s, roof, geo.roofFaces(roof, geo.roofSkeleton(roof)),
          { ink: ROOF_PLATE_INK, minSpacingPx: 1.5 }) } : {}),
    };
    const bearing = new Map((geo.roofBearing ? geo.roofBearing({
      roofs, walls: of('walls'), outlines: of('outlines'), levels: of('levels'),
    }) : []).map(b => [b.roof, b]));
    // A LOWER ROOF PRINTS GREY (Movie, 28 Oct: "make the printed
    // construction layout a dimmer or greyer line"): the screen marks it red,
    // paper only has to say it is not the main roof.
    const lowerEnv = { ...roofEnv, colors: { roof: LOWER_ROOF_PRINT, roofGuide: LOWER_ROOF_PRINT } };
    roofs.forEach(roof => {
      const b = bearing.get(roof);
      render.drawRoof2D(ctx, toS, roof, b && b.exclude.length ? { exclude: b.exclude } : {},
        roof.drawnOn != null ? lowerEnv : roofEnv);
    });
    const thicknessFt = wall => {
      const type = (window.DraftWallTypes?.isCustomWall(wall) ? window.DraftWallTypes.wallTypeOf(wall) : null)
        || WALL_TYPES.find(t => t.id === wall.wallType)
        || WALL_TYPES.find(t => t.id === LEGACY_WALL_TYPES[wall.wallType])
        || WALL_TYPES.find(t => t.id === 'stud_2x6');
      return (type ? type.totalIn : 5.5) / 12;
    };
    // ── THE PLATES THE ROOF RESTS ON, IN THE CALLER'S INK ─────────────────
    //
    // Movie, 14 Oct: "please show the outline of the top plates of walls that
    // the roof rests on that are n the roof plan - show those lines also in
    // the site plane".
    //
    // THEY WERE ALREADY BEING DRAWN ON BOTH, in `#1d1f20` -- MODEL.dc.html's
    // paper ink, which is right on a sheet and is BLACK ON A BLACK GROUND on
    // MODEL's own site plan. So the lines he was asking for were under his
    // cursor and invisible: the sheet had them, the screen painted them into
    // the dark. The same thing the property line and the site dimension rows
    // were handed their ink for, two reports earlier the same day, and for
    // exactly the same reason.
    //
    // THE DEFAULT IS STILL PAPER. A caller that says nothing gets what every
    // construction sheet has always drawn; only a caller painting on its own
    // ground has to say so.
    const plateWalls = geo.roofPlanWalls ? geo.roofPlanWalls({
      walls: of('walls'), outlines: of('outlines'), floors: of('floors'), levels: of('levels'),
    }) : [];
    if (render.drawWallTops2D && geo.roofPlanWalls) {
      render.drawWallTops2D(ctx, toS, plateWalls, { thicknessFt, color: env.wallTopInk || ROOF_PLATE_INK },
        { wallFaceOffsets: geo.wallFaceOffsets });
    }
    // THE GREY GABLE WALLS, AS MODEL SHOWS THEM (jb, 12 Dec 2026: "the
    // 'grey gable walls' aren't showing the same way on the construction
    // layout can we show those grey ones"). The same bands MODEL's ROOF plan
    // paints (geometry-2d roofGableWallBands): the 3D's gable slab seen from
    // above, filled grey and outlined. A wall switched OFF stays a
    // MODEL-only dotted mark (jb, 4 Dec 2026) and is left off the sheet.
    //
    // AND THE WALL STUBS OUT PAST THE HOUSE GREY WITH THEM, THE CORNERS
    // BLENDED (jb, 13 Dec 2026: "can we show the 2 1ft wide columns as grey as
    // well, and for the 'gable wall' can we 'blend the corners so they don't
    // croos /overlag"). A plate wall standing outside its own storey's
    // outline (TIMBER's two 1 ft porch stubs that carry the front columns)
    // fills grey like a gable wall. All the grey pieces fill as one, and only
    // the outline of the whole is stroked: no line runs on inside another
    // piece, so where two meet the corner reads as one wall.
    if (geo.roofGableWallBands && Number(levelId) === ROOF_SHEET_LEVEL_ID
      && env.siteFootprint !== true && env.shell !== true && env.listing !== true) {
      // ON PLAN OFF (jb, 14 Dec 2026) leaves a band off the sheet too, the
      // wall still standing on the elevations; a wall OFF set ON PLAN prints.
      const quads = roofs.flatMap(roof => geo.roofGableWallBands(roof))
        .filter(band => (band.onPlan === undefined ? !band.open : band.onPlan))
        .map(band => band.quad);
      greyStubQuads(saved, plateWalls, thicknessFt).forEach(q => quads.push(q));
      if (quads.length) {
        if ('dxfLayer' in ctx) ctx.dxfLayer = 'A-ROOF';
        ctx.save();
        ctx.fillStyle = GABLE_WALL_FILL;
        ctx.strokeStyle = env.wallTopInk || ROOF_PLATE_INK;
        ctx.lineWidth = 1.25 * (env.inkScale || 1);
        // One path, every piece wound the same way: an overlap fills once.
        ctx.beginPath();
        quads.forEach(quad => {
          const ring = quadArea(quad) < 0 ? quad.slice().reverse() : quad;
          ring.forEach((pt, i) => { const q = toS(pt); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
          ctx.closePath();
        });
        // PAPER FIRST, so no roof line drawn earlier shows through the wall.
        const grey = ctx.fillStyle;
        ctx.fillStyle = env.paperColor || '#ffffff';
        ctx.fill('nonzero');
        ctx.fillStyle = grey;
        ctx.fill('nonzero');
        ctx.beginPath();
        quadsOutline(quads).forEach(([a, b]) => {
          const p = toS(a), q = toS(b);
          ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
        });
        ctx.stroke();
        ctx.restore();
      }
    }
    // THE ROOF VENTS, AS MODEL SHOWS THEM (jb, 13 Dec 2026: "the 1ft vents
    // aren't showing on the construction plan"). The same plain 1'-0" square
    // MODEL's ROOF plan paints (roof-vents.js corners: no inner square, no
    // dimensions, jb 12 Dec), filled paper white so the roof lines under it
    // stop at its edge, in the plates' ink. Prints and PDFs draw this sheet
    // through the same call, so they carry them too.
    const ventKit = typeof window !== 'undefined' ? window.DraftRoofVents : null;
    if (ventKit && ventKit.corners && Number(levelId) === ROOF_SHEET_LEVEL_ID
      && env.siteFootprint !== true && env.shell !== true && env.listing !== true) {
      const vents = of('roofVents').filter(vent => Number(vent?.levelId) === ROOF_SHEET_LEVEL_ID
        && vent.point && Number.isFinite(Number(vent.point.x)) && Number.isFinite(Number(vent.point.z)));
      // DRAINS, SCUPPERS AND SLOPE ARROWS (jb, 2 Jan 2027) go with them, the
      // one painter MODEL uses (roof-vents.js).
      const ink = env.wallTopInk || ROOF_PLATE_INK, scale = env.inkScale || 1;
      const look = { ink, paper: ROOF_VENT_FILL, scale,
        font: `600 ${8 * scale * textSizeOf(env, 'other')}px 'Barlow Condensed', system-ui, sans-serif` };
      const slopes = roofs.flatMap(roof => (ventKit.arrowsMode(roof, vents) === 'off' ? []
        : ventKit.arrows(roof, geo.roofFaces(roof, geo.roofSkeleton(roof)), vents)));
      if (vents.length || slopes.length) {
        if ('dxfLayer' in ctx) ctx.dxfLayer = 'A-ROOF';
        ventKit.drawArrows(ctx, toS, slopes, look);
        vents.forEach(vent => ventKit.drawItem(ctx, toS, vent, look));
      }
    }
    // AND ITS DIMENSIONS (Movie, 11 Oct: "can we add the dimensions to the
    // roof plan"). The roof level's strings -- overhang and wall faces, roof
    // edge to roof edge, the full length -- are stored on the level like any
    // plan's, and this sheet left them behind. Last, over what they measure,
    // and only on a construction sheet: a listing, a shell and a hologram
    // carry no dimensions on any other sheet either.
    if (render.drawDimension2D && env.shell !== true && env.listing !== true
      && env.hologram !== true && env.siteFootprint !== true) {
      const dimensionEnv = {
        label: dimLabel(saved),
        // DIM STYLE, the file's (render-2d: ROUGH or ARCHICAD).
        dimStyle: saved?.dimStyle,
        colors: DIMENSION_COLORS,
        textScale: textSizeOf(env, 'dims'),
        atLine: true,
        // Figures placed so far this draw (render-2d: an overflowing figure
        // steps out a row only past one of these).
        placedPlates: [],
        // Paper units: the sheet zoom over its print zoom (render-2d).
        inkScale: env.inkScale,
      };
      // AND A VIEWPORT'S OWN LAYERS OFF (jb, 10 Nov: SHOW LAYERS on the
      // sheet's right-click menu), by the same id the composer asks.
      const off = id => Boolean(env.layersOff && env.layersOff.has(id));
      of('dimensions').filter(dimension => dimension?.levelId === levelId
        && !off(dimension.layer || 'A-DIMS')).forEach(dimension => {
        if (ctx && 'dxfLayer' in ctx) ctx.dxfLayer = dimension.layer || 'A-DIMS';
        render.drawDimension2D(ctx, toS, dimension, {}, dimensionEnv);
      });
    }
    return true;
  }

  // THE SPLIT'S HALF-FLOORS RIDE ON THEIR FULL FLOOR (Movie, 7 Oct): "in
  // layout areas we will only need to show the MAIN floors" -- the 0.5 floor
  // is drawn on MAIN FL's sheet and the 1.5 floor on 2ND FL's, "slightly
  // lighter in shade ... and if any lines are on top of each other the 2nd
  // floor lines should overrule". Walls, windows, doors and stairs only.
  //
  // THE PAIRING IS READ OFF THE LADDER, NOT LISTED HERE (Movie, 14 Oct):
  // "if there are any 3rd floors added in the future i will also want to
  // present it that way for all the layouts". This was `{3: 2, 5: 4}`, a
  // second copy of what level-assembly.js's STOREY_FLOOR already says -- 2
  // and 3 are both MAIN FL, 4 and 5 are both 2ND FL -- so a 2.5 floor added
  // to that table would have folded nowhere until somebody remembered this
  // line as well. Derived, the ladder stays the one place a storey is
  // described, and every list that asks follows it the same day.
  //
  // WITHIN A STOREY THE HIGHER ID IS THE FULL FLOOR. That is the ladder's
  // own rule -- level-assembly's `storeyHeadOf` takes the highest id of the
  // storey -- and it is why these two are a `max` and a `min` rather than a
  // lookup: the half floor is the mate BELOW, the full floor the mate ABOVE.
  const storeyMates = levelId => {
    const LA = window.DraftLevelAssembly;
    if (!LA || !LA.STOREY_FLOOR || typeof LA.sameStorey !== 'function') return [];
    return Object.keys(LA.STOREY_FLOOR).map(Number).filter(Number.isFinite)
      .filter(other => other !== Number(levelId) && LA.sameStorey(other, levelId));
  };
  // The half floor drawn on this level's sheet, or null for a level that is
  // not a storey's head.
  const halfLevelUnder = levelId => {
    const below = storeyMates(levelId).filter(id => id < Number(levelId));
    return below.length ? Math.max(...below) : null;
  };
  // And the other way round: the full floor a half floor rides on.
  const fullFloorOver = levelId => {
    const above = storeyMates(levelId).filter(id => id > Number(levelId));
    return above.length ? Math.min(...above) : null;
  };
  const HALF_LEVEL_SHEET_ALPHA = 0.6;

  // ── THE STOREY UNDER THIS ONE, GHOSTED (Movie, 12 Oct) ─────────────────
  //
  // "we should also show a very lightweight line that shows that ext wall
  // outlines of the wlls below and then adjust the scale so the larger plan
  // with the extra lightweight lines fits on the upper floors (which are
  // smaller without the background lines)" -- "it gives the user a better
  // visual underatanding of what they are looking at".
  //
  // THE SAME SHAPE AS THE BASEMENT'S FOUNDATION, one storey up. His 7 Oct
  // ruling below -- "show the FOUNDATION WALL (slightly lighter ...)" -- is
  // this request with the levels swapped, so it is answered the same way:
  // drawn first so every real line is over it, at a lower alpha, and taken
  // into the frame so it cannot be clipped off the paper.
  //
  // OUTLINES, NOT WALLS, and that is forced rather than preferred. "Ext wall
  // outlines" needs to know which walls are exterior and NOTHING IN A DRAWING
  // SAYS: A-WALL-EXT and A-WALL-INT are in the standards table and no code
  // has ever put a wall on either (auto-dims.js writes the same sentence
  // where it meets the same wall). An OUTLINE is the traced footprint the
  // house was built from, so it already IS the exterior line -- closed, and
  // carrying its garages. A level drawn wall by wall with no outline gets NO
  // ghost rather than a guessed one, which is why `floorBelow` keeps looking
  // down for a storey that has one.
  //
  // WHICH LEVEL IS "BELOW" COMES FROM THE LADDER THAT ALREADY EXISTS:
  // level-assembly.js's STOREY_NUMBER, ids ascending with height, kept in one
  // place precisely so each page does not keep its own answer. FOUNDATION,
  // ROOF and SITE carry no storey number -- "a number here means a floor to
  // stand on and they are not floors" -- so none of them is ever the floor
  // below. That is deliberate for the foundation: it sits under MAIN FL on
  // the same footprint, the BASEMENT sheet already draws it (below), and a
  // second line on top of the first would be ink for nothing.
  //
  // THE HALF-FLOOR IS SKIPPED because it is already on this sheet, in full,
  // at HALF_LEVEL_SHEET_ALPHA. 2ND FL therefore shows 1.5 the way it always
  // did and MAIN FL under the pair as the ghost -- the storey below, not the
  // half of this one.
  //
  // ON EVERY VIEW OF THE LEVEL, not just 'plan'. `planBounds` is cached per
  // LEVEL and has no view to go on, so a ghost drawn on some views and not
  // others would mean a frame sized for ink that is not there. Drawing it
  // wherever the frame allows for it keeps the two exactly in step, and the
  // orientation it gives is as useful on a FLOOR LAYOUT as on a plan.
  const GHOST_BELOW_ALPHA = 0.3;
  // The page is white paper and takes MODEL.dc.html's ink literal, the same
  // way `structureEnv` below does.
  const GHOST_BELOW_INK = '#1d1f20';

  const outlineLoopsOn = (saved, levelId) =>
    (Array.isArray(saved?.outlines) ? saved.outlines : [])
      .filter(outline => outline?.levelId === levelId
        && Array.isArray(outline.points) && outline.points.length >= 3)
      .map(outline => outline.points);

  function floorBelow(saved, levelId) {
    // SAID BY NAME IF THE LADDER IS NOT THERE. This is the shape the header
    // of this file names: an absent module reads as an empty object, the
    // ladder comes back empty, every floor quietly has nothing below it, and
    // the sheet looks finished. Once per page, like the three above it.
    const assembly = window.DraftLevelAssembly;
    if (!assembly || !assembly.STOREY_NUMBER) {
      if (!warnedNoLevelAssembly) {
        warnedNoLevelAssembly = true;
        console.warn('layout-plan: level-assembly.js is missing, so no plan can '
          + 'show the storey below it. Load it before this file.');
      }
      return null;
    }
    const ladder = Object.keys(assembly.STOREY_NUMBER)
      .map(Number).filter(Number.isFinite).sort((a, b) => a - b);
    if (!ladder.includes(levelId)) return null;
    const half = halfLevelUnder(levelId);
    const under = ladder.filter(id => id < levelId && id !== half);
    for (let i = under.length - 1; i >= 0; i -= 1) {
      if (outlineLoopsOn(saved, under[i]).length) return under[i];
    }
    return null;
  }

  // The loops an upper floor shows the storey under it by, or [] for a level
  // that has nothing under it to show.
  function floorBelowLoops(saved, levelId) {
    const below = floorBelow(saved, levelId);
    return below == null ? [] : outlineLoopsOn(saved, below);
  }

  // THE BUILDING'S FOOTPRINT -- the house and its garage, as the lowest
  // storey that has outlines draws them (Movie, 16 Oct: a faded footprint
  // line on every PLAN-view page, the same scale page to page, so the pages
  // read as one building). Not the lot line, which is the SITE's.
  //
  // THE GROUND STOREY IS READ OFF THE SAME LADDER floorBelow reads
  // (level-assembly's STOREY_NUMBER), and it is the lowest FULL storey that
  // has outlines: a bilevel's ENTRY landing is half a storey and not the
  // building's footprint. Without the ladder there is no footprint, for the
  // reason floorBelow gives: a ghost of a guessed level is worse than none.
  function footprintLoops(saved) {
    const assembly = window.DraftLevelAssembly;
    if (!assembly || !assembly.STOREY_NUMBER) return [];
    const storeys = Object.keys(assembly.STOREY_NUMBER)
      .filter(id => Number.isInteger(Number(assembly.STOREY_NUMBER[id])))
      .map(Number).filter(Number.isFinite).sort((lo, hi) => lo - hi);
    const ground = storeys.find(id => outlineLoopsOn(saved, id).length);
    if (ground == null) return [];
    return (Array.isArray(saved?.outlines) ? saved.outlines : [])
      .filter(outline => outline?.levelId === ground && outline.site !== true
        && Array.isArray(outline.points) && outline.points.length >= 3)
      .map(outline => outline.points);
  }

  // WHAT A PLAN PAGE GHOSTS UNDER ITSELF: the storey below (12 Oct) and the
  // building's footprint (16 Oct), each loop once, and none this level
  // already draws as its own outline -- a ghost under the same line is ink
  // for nothing.
  function ghostLoops(saved, levelId) {
    const key = points => JSON.stringify(points.map(pt => [Math.round(num(pt?.x) * 100) / 100, Math.round(num(pt?.z) * 100) / 100]));
    const own = new Set(outlineLoopsOn(saved, levelId).map(key));
    const seen = new Set();
    return [...floorBelowLoops(saved, levelId), ...footprintLoops(saved)].filter(points => {
      const k = key(points);
      if (own.has(k) || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  const CEILING_SHEET_LEVEL_ID = 6;
  // THE TRAYS AND VAULTS on a sheet with no walls of its own -- dotted on
  // the ROOF plan, tagged on the CEILING PLAN (jb, 29 Nov 2026). A storey's
  // sheet draws them through the composer, over its walls.
  function drawCeilingSheetMarks(ctx, toS, saved, levelId, env = {}) {
    const geo = window.DraftGeometry2D, render = window.DraftRender2D;
    if (!geo?.ceilingMarksFor || !render?.drawCeilingMarks2D) return false;
    if (env.shell === true || env.listing === true || env.hologram === true || env.siteFootprint === true) return false;
    if (env.layersOff && env.layersOff.has('SHAPE')) return false;
    const marks = geo.ceilingMarksFor(saved, levelId, 'plan');
    if (!marks.length) return false;
    render.drawCeilingMarks2D(penned(ctx, env), toS, marks,
      { tags: !(env.layersOff && env.layersOff.has('BUILTIN-TEXT')) }, shapeEnv(saved, env.inkScale, textSizeOf(env, 'other')));
    return true;
  }
  const CEILING_GHOST_ALPHA = 0.45;
  function drawFloorBelowGhost(ctx, toS, saved, levelId) {
    const loops = ghostLoops(saved, levelId);
    if (!loops.length) return;
    ctx.save();
    ctx.globalAlpha *= GHOST_BELOW_ALPHA;
    ctx.strokeStyle = GHOST_BELOW_INK;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    loops.forEach(points => {
      ctx.beginPath();
      points.forEach((pt, index) => {
        const p = toS(pt);
        if (index === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.stroke();
    });
    ctx.restore();
  }

  // A HALF-FLOOR GETS NO SHEET OF ITS OWN once its full floor has walls to
  // carry it; alone (no full floor drawn yet) it still prints by itself.
  // The basement plan's faded foundation: the house's walls, not the garage's.
  const BASEMENT_LEVEL_ID = 1;
  // WHAT THE CUT VIEW LAYS OUT AND A PLAN DRAWS TOO, once per saved object:
  // the cut env is the same one the sheet's sections and elevations read.
  const cutBuildsOf = (key, builder, kit) => {
    const cache = new WeakMap();
    return saved => {
      if (!saved || !Array.isArray(saved[key]) || !saved[key].length) return [];
      if (cache.has(saved)) return cache.get(saved);
      let builds = [];
      try {
        const CV = window.DraftCutView, CE = window.DraftCutViewEnv, fmt = window.DraftDrawingFormat;
        if (CV && CV[builder] && CE && window[kit]) {
          const levels = fmt && fmt.levels ? fmt.levels(saved.levels) : (Array.isArray(saved.levels) ? saved.levels : []);
          const env = CE.buildCutViewEnv(saved, levels);
          builds = env ? CV[builder](env, CV.sectionLevelStack(env)) : [];
        }
      } catch (e) { builds = []; }
      cache.set(saved, builds);
      return builds;
    };
  };
  const windowWellBuildsFor = cutBuildsOf('windowWells', 'windowWellBuilds', 'DraftWindowWells');
  const deckStairBuildsFor = cutBuildsOf('deckStairs', 'deckStairBuilds', 'DraftDeckStairs');
  // A STOREY'S RAILINGS, each with where its posts stand: none at an end
  // against a wall, one at a corner two guards share (as MODEL, model/25).
  const railingsFor = (saved, levelId) => {
    const RL = window.DraftRailings, WT = window.DraftWallTypes;
    if (!RL || !RL.paintPlan2D || !Array.isArray(saved?.railings)) return [];
    const walls = (saved.walls || []).filter(w => w && w.start && w.end && num(w.levelId) === num(levelId) && (w.view || 'plan') === 'plan');
    const halfThickFt = w => {
      let inches = 5.5;
      try { inches = Number(WT?.wallTypeOf?.(w)?.totalIn) || 5.5; } catch (e) { inches = 5.5; }
      return inches / 24;
    };
    return saved.railings.filter(r => r && r.start && r.end && num(r.levelId) === num(levelId)).map(railing => ({ railing,
      standing: RL.standingPosts(railing, RL.postStations(railing, { endOnWall: RL.endOnWallIn(railing, walls, halfThickFt) }),
        RL.endSharedIn(railing, saved.railings)) }));
  };
  const BASEMENT_FOUNDATION_ALPHA = HALF_LEVEL_SHEET_ALPHA;
  function basementGhostKeeps(saved, wallId) {
    const wall = (Array.isArray(saved?.walls) ? saved.walls : []).find(item => item?.id === wallId);
    return !!wall && wall.body !== 'garage';
  }

  // THE JOIST CALLOUTS OF A LEVEL'S DECK, for the composer to paint
  // (render-2d drawJoistSpans2D): build-house joistBays per floor body, with
  // the beams filed on the level under (`under`, structureUnder's answer),
  // the holes in this deck, and the label off the schedule.
  // ONE PER FLOOR AREA AND ONE PER DECK (jb, 25 Nov 2026): build-house
  // joistCalloutSeeds with the beams filed on the level under (`under`,
  // structureUnder's answer) -- the same list the Model Space draws, less
  // the ones the drafter picked up as lines of their own.
  function joistCalloutsFor(saved, levelId, under) {
    const B = window.DraftBuildHouse;
    if (!B || typeof B.joistCalloutSeeds !== 'function') return [];
    const of = key => (Array.isArray(saved?.[key]) ? saved[key] : []);
    const beams = under ? of('beams').filter(beam => heldByUnder(beam, under)) : [];
    return B.joistCalloutSeeds(saved, levelId, beams);
  }

  // A level's FLOOR LAYOUT: the floors filed on its 'floor' view.
  function hasFloorLayout(saved, levelId) {
    return (Array.isArray(saved?.floors) ? saved.floors : []).some(floor =>
      floor?.levelId === levelId && (floor.view || 'floor') === 'floor'
      && Array.isArray(floor.points) && floor.points.length >= 3);
  }

  // ── WHAT HOLDS A FLOOR UP IS ON ITS SHEET ────────────────────────────────
  //
  // Movie, 12 Oct: "the beam BELOW the floor should show on the main floor
  // (the exact same one as in the basement) and on the 2nd floor layout the
  // MAIN FLOOR beam and colms should show", all at normal weight, with their
  // AUTO DIMS rows.
  //
  // A BEAM IS STORED ON THE LEVEL IT STANDS ON, not the floor it carries:
  // placeAutoBeam files the main floor's beam on FOUNDATION / foundation and
  // the 2nd floor's on MAIN FL / floor (MODEL.html floorCarriedBy). So a
  // floor layout borrows the structure of the level under it -- FOUNDATION
  // for the lowest floor, the floor below for every other -- and no longer
  // draws its own, which is the next floor up's.
  //
  // NULL WHEN THE DRAWING CANNOT SAY, which keeps the sheet drawing its own
  // structure the way it did: a drawing with no levels list, or a level that
  // carries no floor.
  const COLUMN_DIM_LAYER = 'A-DIMS-COLS'; // auto-dims.js DIM_LAYERS.COLUMNS
  // THE FLOOR HOLES OVER THE FOUNDATION: the floor the foundation carries
  // is the lowest storey, named by its head (level-assembly storeyHeadOf),
  // as MODEL's floorCarriedBy names it. Each hole is its ring of points.
  function openingsOverFoundation(saved) {
    const VIEWS = window.DraftLayerViews;
    const LA = window.DraftLevelAssembly;
    if (!VIEWS || typeof VIEWS.floorLevels !== 'function') return [];
    const floors = VIEWS.floorLevels(Array.isArray(saved?.levels) ? saved.levels : []);
    if (!floors.length) return [];
    const key = id => (LA && typeof LA.storeyKeyOf === 'function' ? LA.storeyKeyOf(id) : `level ${Number(id)}`);
    const storey = floors.filter(level => key(level.id) === key(floors[0].id)).map(level => level.id);
    const head = LA && typeof LA.storeyHeadOf === 'function' ? LA.storeyHeadOf(storey, storey[0]) : storey[0];
    return (Array.isArray(saved?.surfaceOpenings) ? saved.surfaceOpenings : [])
      .filter(opening => Number(opening?.levelId) === Number(head) && opening.hostType === 'floor'
        && Array.isArray(opening.points) && opening.points.length >= 3)
      .map(opening => opening.points);
  }

  function structureUnder(saved, levelId) {
    const VIEWS = window.DraftLayerViews;
    if (!VIEWS || typeof VIEWS.floorLevels !== 'function') return null;
    const floors = VIEWS.floorLevels(Array.isArray(saved?.levels) ? saved.levels : []);
    const at = floors.findIndex(level => Number(level?.id) === Number(levelId));
    if (at < 0) return null;
    if (at === 0) return { levelId: BASEMENT_LEVEL_ID, view: 'foundation' };
    return { levelId: Number(floors[at - 1].id), view: 'floor' };
  }

  // AND WHAT WAS DRAWN OR PASTED ON THAT LEVEL'S WALLS PLAN (jb, 26 Nov
  // 2026: "the main floor beam and column should show on the 2nd floor
  // layout ... like how it shows the foundation beam and columns on the main
  // floor layout"). AUTO BEAM files a storey's beam on its 'floor' view, but
  // the BEAM / COLUMN tools and PASTE on the walls plan file it on 'plan'
  // (model/08 pasteHeld) -- the same level, standing on the same floor,
  // holding up the same deck -- and the floor layout above never saw it.
  // Either view of the level under is structure under this floor.
  function heldByUnder(item, under) {
    if (!under || Number(item?.levelId) !== Number(under.levelId)) return false;
    const view = item.view || 'plan';
    return view === under.view || view === 'plan';
  }

  function ridesOnFullFloor(saved, levelId) {
    const full = fullFloorOver(levelId);
    return full != null && planWalls(saved, Number(full)).length > 0;
  }

  // ── THE SITE PLAN ────────────────────────────────────────────────────────
  //
  // Movie, 14 Oct, having drawn a lot and gone to the layout: "i tried to do
  // the site plan in the layout area - it should pop up a viewport with the
  // new site plan, (nothing happens) i tried to RE-DEAL the sheets, and it
  // still didn't pop up a site plan" -- and, before that, "also show a
  // 'footprint shape' of the building on the site plan. is that possible".
  //
  // THE SHEET WAS DEALT AND EMPTY ON PURPOSE, until there was something to
  // put on it: SITE PLAN is one of the names the set deals "even with nothing
  // to draw on it", because a set with towns missing teaches the wrong shape.
  // The lot arrived on 13 Oct and nobody came back to this.
  //
  // WHAT A SITE PLAN IS, HERE: the lot line, the building's footprint inside
  // it, and the eave line the footprint sits under -- which is the drawing
  // his own setback question is asked of ("for that 30 for garage with 2ft
  // overhangs would be min 38 min"): the eave is what comes closest to the
  // property line, so it is the line that has to be on the sheet.
  const SITE_LEVEL_ID = 8;
  const SITE_FOOTPRINT_FILL = 'rgba(29,31,32,0.10)';
  // THE HOUSE'S OWN AREA, DARKER (Movie, 14 Oct): "perrhaps the FOOTPRINT
  // area of the house could be darker shading too (everything withing
  // interior walls". Over the roof plan rather than under it, because the
  // roof's own planes are filled and would bury a tone laid first -- and a
  // translucent wash over line work is what a hatch is anyway: the ridges and
  // hips still read through it.
  const SITE_INSIDE_FILL = 'rgba(29,31,32,0.22)';

  // ── THE PROPERTY LINE ─────────────────────────────────────────────────
  //
  // Movie, 14 Oct: "can we make the SITE OUTLINE for the property THICK BLACK
  // LINES on the layout for contruction plan and on the NIGHT make them
  // bright thick white and make the long DASH and THICK DOT - LONG DASH -
  // THICK DOT repeated over and over".
  //
  // THAT IS THE SURVEYOR'S LINE, and it is the one line on a site plan that
  // is read before anything else: every setback on the sheet is measured to
  // it. It was a plain 2px solid stroke in the page's grey-black, which on a
  // sheet carrying a roof plan and a wall outline read as one more edge.
  //
  // THE DOT IS A ZERO-LENGTH DASH UNDER A ROUND CAP, which is how a canvas
  // draws a round dot on a dashed line -- a short dash would be a tick, and
  // ticks and dashes at the same weight read as a broken line rather than as
  // dash-dot. The cap also adds half the width to each end of the long dash,
  // so the gaps are written longer than they look to compensate.
  //
  // IN PAPER UNITS where the sheet has them: a site plan is drawn at 1:200 or
  // thereabouts, and a pattern in screen pixels would be a different pattern
  // on every zoom.
  const SITE_LINE_INK = '#000000';
  const SITE_LINE_W = 3;
  const SITE_LINE_DASH = Object.freeze([14, 8, 0, 8]);

  // ── THE TWO ROWS OUTSIDE THE PROPERTY LINE ────────────────────────────
  //
  // Movie, 14 Oct: "the dimensions which i will also add to the outside of the
  // site lines. we need the front to back and side to side FULL dimensions of
  // the site on the outmost dimension and on the inner dimension we need the
  // location of the hosue from front of site, width of house and then to the
  // back of the site and same for hosue position side to side ... (make it 3ft
  // from the property line on the outside for the first dimension position and
  // then 2ft future for the outside dimensino line".
  //
  // THE HOUSE'S POSITION READS NEAREST THE LOT and the lot's own size reads
  // outside it, which is the order a reader wants: the setback you check
  // against the bylaw sits beside the line it is measured to.
  //
  // ON PAPER, NOT ON THE GROUND (Movie, 26 Oct: "on the site plan the
  // dimensions are too close together due to the scale and size ... locked
  // in the position and size that they will be displayed on paper"). Three
  // and two feet were a sixteenth of an inch apart at 1" = 60'. Each row now
  // stands 3/8" of PAPER out -- the first off the property line, the second
  // off the first -- so the ground distance is the sheet's scale's business:
  // 22'-6" at 1" = 60', 7'-6" at 1" = 20'. `pif` is the scale (paper inches
  // per foot) the rows are laid out for: each LAYOUT viewport hands its own,
  // so two viewports of the one site at two scales both read 3/8" apart, and
  // MODEL hands the scale its DIM SCALE names. None given reads 1" = 30'.
  const SITE_DIM_PAPER_IN = 3 / 8;
  const SITE_DIM_DEFAULT_PIF = 1 / 30;
  const siteDimFt = pif => SITE_DIM_PAPER_IN / (pif > 0 ? pif : SITE_DIM_DEFAULT_PIF);

  const boxOfPoints = points => (points.length ? {
    minX: Math.min(...points.map(pt => pt.x)), maxX: Math.max(...points.map(pt => pt.x)),
    minZ: Math.min(...points.map(pt => pt.z)), maxZ: Math.max(...points.map(pt => pt.z)),
  } : null);

  // WHICH WAY IS THE FRONT. E1 is the front of the house and of the lot, and
  // cut-marks owns which compass side that is once the plan has been turned --
  // so the rows are built off its answer rather than off a hardcoded "front is
  // +z", which would stand both of them on the wrong edges of a turned site.
  const siteAxes = planTurn => {
    const CM = window.DraftCutMarks;
    const dir = id => (CM && typeof CM.eMarkDir === 'function' ? CM.eMarkDir(id, planTurn) : null);
    return { front: dir('E1') || { x: 0, z: 1 }, left: dir('E2') || { x: -1, z: 0 } };
  };

  // ONE ROW: the stops along `axis`, on a line whose other coordinate is
  // `lineAt` for all of them -- which is what makes a row a row. A stop pair
  // closer than a quarter inch is dropped rather than drawn as a zero: a house
  // built to the property line is legal and common, and "0" against the line
  // it is built on tells a reader nothing.
  const siteChain = (stops, axis, lineAt, row) => {
    const out = [];
    for (let i = 0; i < stops.length - 1; i += 1) {
      if (Math.abs(stops[i + 1] - stops[i]) < 0.02) continue;
      out.push({
        start: axis === 'z' ? { x: lineAt, z: stops[i] } : { x: stops[i], z: lineAt },
        end: axis === 'z' ? { x: lineAt, z: stops[i + 1] } : { x: stops[i + 1], z: lineAt },
        axis,
        row,
      });
    }
    return out;
  };

  // THE SITE'S OWN DIMENSION STRINGS, generated rather than stored: they
  // restate the lot and the building, and the drafter edits both by dragging
  // -- a stored copy would be a second record of the same two boxes, going
  // stale between drags. Exported so MODEL paints the same rows on screen and
  // seats its elevation marks clear of them.
  function siteDimStrings(saved, pif) {
    const firstFt = siteDimFt(pif), outerFt = 2 * siteDimFt(pif);
    const { lot, bodies } = sitePlanParts(saved);
    if (!lot) return [];
    const lotBox = boxOfPoints(lot.points);
    if (!lotBox) return [];
    const houseBox = boxOfPoints(bodies.flatMap(body => body.points));
    const { front, left } = siteAxes(num(saved?.planTurn) || 0);
    const rows = [];
    const build = (axis, side) => {
      const lo = axis === 'z' ? lotBox.minZ : lotBox.minX;
      const hi = axis === 'z' ? lotBox.maxZ : lotBox.maxX;
      const across = axis === 'z' ? 'x' : 'z';
      const sign = Math.sign(across === 'z' ? side.z : side.x) || -1;
      const edge = sign > 0
        ? (across === 'z' ? lotBox.maxZ : lotBox.maxX)
        : (across === 'z' ? lotBox.minZ : lotBox.minX);
      const at = outFt => edge + sign * outFt;
      // INNER: where the building stands between the two lot lines -- lot
      // line to house, the house itself, house to the far lot line.
      if (houseBox) {
        const hLo = axis === 'z' ? houseBox.minZ : houseBox.minX;
        const hHi = axis === 'z' ? houseBox.maxZ : houseBox.maxX;
        rows.push(...siteChain([lo, hLo, hHi, hi], axis, at(firstFt), 'inner'));
      }
      // OUTER: the lot, end to end.
      rows.push(...siteChain([lo, hi], axis, at(outerFt), 'outer'));
    };
    // Front to back is measured along the front's own axis and read from the
    // LEFT side; side to side is measured across it and read from the FRONT.
    // Two edges, so neither row crosses the other's figures.
    build(front.z ? 'z' : 'x', left);
    build(front.z ? 'x' : 'z', front);
    return rows;
  }

  // HOW FAR OUT EVERYTHING ELSE HAS TO STAND. Movie, same message: "the E1-E4
  // on the outside can we make it so it is on the OUTSIDE of the site lines".
  // The marks are seated by MODEL, which asks here rather than keeping its own
  // copy of the spacing -- one number, so a change to the rows moves the ring
  // with them instead of leaving it among the figures. At the same `pif`.
  const siteDimReachFt = pif => 2 * siteDimFt(pif);

  // THE FOOTPRINT IS THE GROUND FLOOR'S OUTLINES, every building on it. The
  // lowest floor level that HAS outlines answers -- a bungalow's and a
  // detached garage's are both on MAIN FL, and a split's lowest is ENTRY --
  // so what is drawn is what stands on the ground rather than one storey of
  // it. The lot itself is excluded by its own flag, which is what the flag
  // is for.
  function sitePlanParts(saved) {
    const outlines = (Array.isArray(saved?.outlines) ? saved.outlines : [])
      .filter(item => item && Array.isArray(item.points) && item.points.length > 2);
    // THIS FILE'S LOT, unless its box in REGISTRATION is off (hologram.js
    // siteLots, Movie 28 Oct: "no double lines").
    const lot = saved?.siteLots?.own === false ? null
      : outlines.find(item => item.site === true) || null;
    // THE FOOTPRINT IS OPTIONAL (Movie, 6 Nov: "i decided not to AUTOBUILD
    // a house, i just want to draw a site plan, but this GREY BOX appears
    // and i can't seem to delete it ... the AUTOHOUSE should be optional").
    // The file's own switch -- MODEL's HOUSE FOOTPRINT chip on the SITE
    // level writes it -- takes the building off the site plan without
    // touching the building: no bodies, no roofs, so nothing is shaded, the
    // house's own dimension rows go with it, and the sheet's fit frames the
    // lot alone. Read HERE rather than in the painter so that every reader of
    // these parts -- the rows, the sheet's bounds, the screen's pick -- agrees
    // that there is nothing on the lot.
    if (saved?.siteFootprint === false) return { lot, bodies: [], roofs: [] };
    const bodies = outlines.filter(item => item.site !== true
      && num(item.levelId) !== null && num(item.levelId) > 1
      && num(item.levelId) !== SITE_LEVEL_ID && num(item.levelId) !== 7);
    const ground = bodies.length
      ? Math.min(...bodies.map(item => num(item.levelId))) : null;
    const roofs = (Array.isArray(saved?.roofs) ? saved.roofs : [])
      .filter(item => item && Array.isArray(item.points) && item.points.length > 2);
    return {
      lot,
      bodies: ground === null ? [] : bodies.filter(item => num(item.levelId) === ground),
      roofs,
    };
  }

  // ── THE DRAFTER'S OWN MARKS ON A LEVEL THAT HAS NO WALLS ──────────────
  //
  // Movie, 6 Nov: "i have some lines draws on the SITE PLAN i need to show".
  // The SITE sheet painted the lot, the footprint and the setback rows and
  // nothing he drew himself -- drawPlan hands the SITE level to drawSitePlan
  // and the ROOF level (or any level with no walls yet) to drawRoofPlan,
  // and neither asks the composer for the level's lines, notes or hand
  // dimensions. MODEL paints them on every level, so a line he could see on
  // the screen was not on the sheet, and the sheet is what he prints.
  //
  // THE SAME COMPOSER, THE SAME FILTER, a smaller env: the three collections
  // the composer draws without a building under them. A SITE or ROOF level
  // has no layer views, so every record on the level draws -- the whole-level
  // rule plan-composition.js carries for them. A shell (a thumbnail), a
  // listing, a hologram and the site footprint on another sheet carry no
  // annotation anywhere else and carry none here.
  //
  // `dimensions: false` is for the roof path, whose own painter already
  // draws the level's strings; drawing them twice would double the ink.
  //
  // `words: false` is a detail on a sheet's thumbnail: its lines and shapes,
  // without the notes and tags that are a smear at that size.
  function drawLevelMarks(ctx, toS, saved, levelId, env = {}, { dimensions = true, words = true } = {}) {
    ctx = penned(ctx, env);
    const composition = window.DraftPlanComposition;
    const geo = window.DraftGeometry2D;
    if (!composition || !geo) return false;
    if (env.shell === true || env.listing === true || env.siteFootprint === true) return false;
    const of = key => (Array.isArray(saved?.[key]) ? saved[key] : [])
      .filter(item => item?.levelId === levelId);
    // A HOLOGRAM'S LINES AND SHAPES (jb, 10 Nov: a shelf saved as a HOLOGRAM
    // and brought in on the SITE plan): the same as its pass on a storey,
    // which draws those and leaves its notes and dimensions off.
    const hologram = env.hologram === true;
    const lines = of('lines');
    const notes = hologram || !words ? [] : of('notes').filter(note => note.view !== 'stair');
    const dims = dimensions && !hologram ? of('dimensions') : [];
    // AND THE LEVEL'S SHAPES (jb, 6 Nov): a tree drawn on the SITE plan is
    // a shape, and it reached the screen and never the sheet exactly as
    // the lines did.
    const shapes = of('shapes');
    // AND ITS ROOM TAGS (jb, 10 Nov: "it isn't showing the room tag on the
    // construction plan"): a tag with an area shape on the SITE plan is how
    // he labels a lot's parcels, and the sheet painted its note and not
    // its tag. A hologram's tags draw, as they do on a storey's pass.
    // A BUILDING AREA TAG is its own storey's, never a ghost on another's.
    const roomTags = !words ? [] : of('roomTags').filter(tag => !(hologram && tag?.stamp));
    if (!lines.length && !notes.length && !dims.length && !shapes.length && !roomTags.length) return false;
    const fmt = window.DraftFormatters || {};
    composition.drawPlan(ctx, toS, {
      levelId,
      viewId: null,
      hasLayerViews: false,
      isPrinting: false,
      walls: [], floors: [], roofs: [], fixtures: [], stairs: [],
      beams: [], columns: [], fenestrations: [],
      roomTags,
      roomTagEnv: roomTagEnv(saved, env.inkScale, textSizeOf(env, 'names')),
      shapes,
      shapeEnv: shapeEnv(saved, env.inkScale, textSizeOf(env, 'other')),
      lines,
      notes,
      dimensions: dims,
      // A VIEWPORT'S LAYERS SWITCHED OFF (jb, 10 Nov: SHOW LAYERS on the
      // sheet's right-click menu) reach the SITE and ROOF marks too.
      layersOff: env.layersOff || null,
      lineControlPoint: geo.lineControlPoint,
      inkScale: env.inkScale,
      dimensionEnv: {
        label: dimLabel(saved),
        // DIM STYLE, the file's (render-2d: ROUGH or ARCHICAD).
        dimStyle: saved?.dimStyle,
        colors: DIMENSION_COLORS,
        textScale: textSizeOf(env, 'dims'),
        atLine: true,
        // Figures placed so far this draw (render-2d: an overflowing figure
        // steps out a row only past one of these).
        placedPlates: [],
        inkScale: env.inkScale,
      },
      noteEnv: { color: '#1d1f20', fillColor: env.paperColor || '#ffffff', inkScale: env.inkScale,
        textScale: textSizeOf(env, 'other') },
    });
    return true;
  }

  const siteLoop = (ctx, toS, points) => {
    ctx.beginPath();
    points.forEach((pt, i) => {
      const s = toS(pt);
      if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y);
    });
    ctx.closePath();
  };

  function drawSitePlan(ctx, toS, saved, env = {}) {
    ctx = penned(ctx, env);
    const geo = window.DraftGeometry2D;
    const { lot, bodies, roofs } = sitePlanParts(saved);
    // NOTHING BUT HIS OWN LINES IS STILL A SITE PLAN (Movie, 6 Nov): a lot
    // traced by hand, a drive, a tree -- the marks go on below, and the
    // sheet says it drew something.
    // NOT ON MODEL (jb, 10 Nov: "how come the dimensions are still
    // double"): the screen paints the level's own lines, notes, dimensions
    // and shapes itself, so `levelMarks: false` keeps this pass for the
    // sheet, where nothing else draws them. On the screen every hand
    // dimension on the SITE stood twice -- once where MODEL put it and once
    // here, in the sheet's ink with a white plate.
    const marks = env.levelMarks !== false;
    // A VIEWPORT'S LAYERS OFF REACH THE SITE TOO (jb, 25 Nov 2026: "ROOF /
    // STRUCTURE layer isn't turning off the roof ... the site plan line should
    // also be out"): the roof footprint asks A-ROOF, the building outline
    // OUTLINE (the WALLS row), the lot line A-SITE (the NOTES & LINES row).
    const off = id => Boolean(env.layersOff && env.layersOff.has(id));
    if (!lot && !bodies.length && !roofs.length) {
      return marks ? drawLevelMarks(ctx, toS, saved, SITE_LEVEL_ID, env) : false;
    }
    // ── THE FOOTPRINT IS THE ROOF PLAN (Movie, 14 Oct) ──────────────────
    //
    // "for the FOOTPRINT on the site plan the ROOF PLAN with the WALL
    // OUTLINES would be a good drawing to use for the FOOTPRINT on the SITE
    // PLAN (but the dimensioning will be different on the site plan".
    //
    // WHICH IS A DRAWING THIS FILE ALREADY MAKES: drawRoofPlan lays the roof
    // planes with their ridges and hips, and then drawWallTops2D puts the
    // wall outlines under them -- the two halves he named, in one call. The
    // first cut of this painter drew its own dashed eave line and a filled
    // outline, which was a worse drawing of the same thing and a second copy
    // of geometry the roof plan owns.
    //
    // WITHOUT THE DIMENSIONS, because "the dimensioning will be different on
    // the site plan": a roof plan measures the building, and a site plan
    // measures the setbacks to the lot lines. `siteFootprint` is named rather
    // than borrowing `listing` or `shell`, which mean other things and would
    // read as this painter pretending to be a sheet it is not.
    let drewFootprint = false;
    // THE DECKS, an outline each, under the roof (jb, 20 Dec 2026: "show the
    // deck lines in a similar way as the outdoor stairs are shown on the
    // site plan"), and the stairs off them after it. MODEL paints its own.
    const decksToo = marks && env.hologram !== true && env.siteFootprint !== true && !off('A-STR');
    if (decksToo && geo?.deckFloors) {
      const floors = (Array.isArray(saved?.floors) ? saved.floors : []).filter(floor => (floor?.view || 'floor') === 'floor'
        && num(floor.levelId) !== SITE_LEVEL_ID && Array.isArray(floor.points) && floor.points.length >= 3);
      if ('dxfLayer' in ctx) ctx.dxfLayer = 'A-STR';
      ctx.strokeStyle = '#1d1f20';
      ctx.lineWidth = env.inkScale || 1;
      (floors.length ? geo.deckFloors(floors, saved.walls || []) : []).forEach(deck => {
        siteLoop(ctx, toS, geo.flattenLoop ? geo.flattenLoop(deck.points) : deck.points);
        ctx.stroke();
      });
    }
    [...new Set((off('A-ROOF') ? [] : roofs).map(roof => num(roof.levelId)))]
      .filter(id => id !== null)
      .forEach(id => {
        if (drawRoofPlan(ctx, toS, saved, id, { ...env, siteFootprint: true })) {
          drewFootprint = true;
        }
      });
    // AND THE AREA INSIDE THE WALLS, SHADED. "everything withing interior
    // walls" -- so the outline, which is the EXTERIOR face, is pulled in by
    // one wall thickness before it is filled. The thickness is the one the
    // level's own walls are built at, not a number typed here; a body with no
    // walls to ask falls back to the outline itself rather than guessing an
    // inset, which on a thin building would turn the shading inside out.
    const insideOf = body => {
      const level = num(body.levelId);
      const walls = planWalls(saved, level).filter(wall => wall.wallType);
      const type = walls.length
        ? ((window.DraftWallTypes?.isCustomWall(walls[0]) ? window.DraftWallTypes.wallTypeOf(walls[0]) : null)
          || WALL_TYPES.find(t => t.id === walls[0].wallType)
          || WALL_TYPES.find(t => t.id === LEGACY_WALL_TYPES[walls[0].wallType]))
        : null;
      const thick = (type ? type.totalIn : 5.5) / 12;
      if (!geo || typeof geo.offsetOutline !== 'function') return body.points;
      const inner = geo.offsetOutline(body.points, -thick);
      return Array.isArray(inner) && inner.length === body.points.length
        && inner.every(pt => Number.isFinite(pt.x) && Number.isFinite(pt.z))
        ? inner : body.points;
    };
    if (drewFootprint && bodies.length && !off('OUTLINE')) {
      if ('dxfLayer' in ctx) ctx.dxfLayer = 'A-PLAN';
      ctx.fillStyle = SITE_INSIDE_FILL;
      bodies.forEach(body => { siteLoop(ctx, toS, insideOf(body)); ctx.fill(); });
    }
    // NO ROOF YET, SO THE OUTLINE STANDS IN. A drafter who has traced his
    // walls and not yet pressed the bone still has a lot to place a building
    // on, and an empty square on the site sheet would say he has not.
    if (!drewFootprint && !off('OUTLINE')) {
      if ('dxfLayer' in ctx) ctx.dxfLayer = 'A-PLAN';
      ctx.fillStyle = SITE_FOOTPRINT_FILL;
      ctx.strokeStyle = 'rgba(29,31,32,0.95)';
      ctx.lineWidth = 1.5;
      bodies.forEach(body => {
        siteLoop(ctx, toS, body.points);
        ctx.fill();
        ctx.stroke();
      });
    }
    if (decksToo) {
      if ('dxfLayer' in ctx) ctx.dxfLayer = 'A-STR';
      deckStairBuildsFor(saved).forEach(({ stair, lay }) => window.DraftDeckStairs.paintPlan2D(ctx, toS, stair, lay,
        { mode: 'thin', ink: '#1d1f20', page: env.paperColor || '#ffffff', inkScale: env.inkScale || 1 }));
    }
    // AND THE LOT LINE OVER EVERYTHING, heavy: it is the boundary the whole
    // sheet is about, and on a crowded corner lot the footprint may touch it.
    if (lot && !off('A-SITE')) {
      if ('dxfLayer' in ctx) ctx.dxfLayer = 'A-SITE';
      ctx.save();
      const scale = env.inkScale || 1;
      ctx.lineCap = 'round';
      ctx.setLineDash(SITE_LINE_DASH.map(part => part * scale));
      ctx.strokeStyle = env.siteLineInk || SITE_LINE_INK;
      ctx.lineWidth = SITE_LINE_W * scale;
      siteLoop(ctx, toS, lot.points);
      ctx.stroke();
      ctx.restore();
    }
    // AND THE TWO ROWS OUTSIDE IT (Movie, 14 Oct): the house's position
    // against the lot lines nearest the lot, the lot's own size outside that.
    // Drawn last, like every other sheet's dimensions, over what they measure.
    const render = window.DraftRender2D;
    // `siteDims: false` is a page hiding them (MODEL's AUTO DIMS chip).
    // AND NEVER FOR A HOLOGRAM (jb, 10 Nov: "how come there are 2 dims that
    // show?"): a suite or hologram saved off this file carries its lot and
    // footprint, and this pass laid the source's own rows over the file's
    // -- at the default scale rather than the DIM SCALE, so a row in from
    // them. A hologram draws no dimensions anywhere else (drawLevelMarks,
    // drawPlan's dimensionEnv); the site rows are the file's to draw.
    const rows = env.siteDims === false || env.hologram === true ? [] : siteDimStrings(saved, env.pif);
    if (rows.length && render && render.drawDimension2D
      && !(env.layersOff && (env.layersOff.has('A-DIMS') || env.layersOff.has('A-DIMS-EXT')))) {
      if ('dxfLayer' in ctx) ctx.dxfLayer = 'A-SITE-DIMS';
      const dimensionEnv = {
        label: dimLabel(saved),
        // DIM STYLE, the file's (render-2d: ROUGH or ARCHICAD).
        dimStyle: saved?.dimStyle,
        colors: env.siteDimColors || DIMENSION_COLORS,
        textScale: textSizeOf(env, 'dims'),
        // ON THE LINE, because the line is already where it belongs: the rows
        // stand 3/8" and 3/4" of paper off the lot, and the screen's default
        // 19px stand-off would add a second offset in a different unit on top
        // of it -- the two rows would sit at a different spacing on every zoom.
        atLine: true,
        // Figures placed so far this draw (render-2d: an overflowing figure
        // steps out a row only past one of these).
        placedPlates: [],
        inkScale: env.inkScale,
      };
      rows.forEach(row => render.drawDimension2D(ctx, toS, row, {}, dimensionEnv));
    }
    // AND WHAT THE DRAFTER DREW ON THE SITE LEVEL, over all of it -- on
    // the sheet; MODEL paints its own (`levelMarks: false`).
    if (marks) drawLevelMarks(ctx, toS, saved, SITE_LEVEL_ID, env);
    return true;
  }

  function drawPlan(ctx, toS, saved, levelId, env = {}) {
    ctx = penned(ctx, env);
    const composition = window.DraftPlanComposition;
    const geo = window.DraftGeometry2D;
    if (!composition || !geo) return false;

    // THE SITE LEVEL IS NOT A STOREY, and has no walls to find: its sheet is
    // the lot, the footprint and the eave line (drawSitePlan above).
    // AN ELECTRIC SHEET (jb, 6 Dec 2026) DRAWS THE FLOOR PLAN'S WALLS,
    // doors, windows, fixtures and stairs -- they are filed on the plan --
    // through its own layer list, which leaves the dims and notes off, and
    // the electric over it (drawElectric).
    const sheetView = env.view || null;
    const view = sheetView === 'e-power' ? 'plan' : sheetView;
    if (num(levelId) === SITE_LEVEL_ID) {
      // A HOLOGRAM'S WALLS ON THE SITE (jb, 11 Nov 2026: a shelf holding a
      // floor plan, dragged onto the SITE PLAN and dropped as a HOLOGRAM):
      // the site pass draws a lot, a footprint and the level's marks, never
      // a wall, so the shelf came down invisible. Its walls take the storey
      // pass below instead, which draws the lines and shapes too, so the
      // site pass keeps its marks to itself.
      const bodied = env.hologram === true && planWalls(saved, SITE_LEVEL_ID, view).length > 0;
      const site = drawSitePlan(ctx, toS, saved, bodied ? { ...env, levelMarks: false } : env);
      if (!bodied) return site;
    }

    // WHICH PILE IS WHICH, by what stands over it (Movie, 15 Oct). The rule is
    // build-house.js's; the bodies are every building outline on the drawing,
    // on any storey, with the LOT LINE left out because a lot is not a
    // building -- the same `site` flag sitePlanParts and auto-dims read.
    const pileBodies = (Array.isArray(saved?.outlines) ? saved.outlines : [])
      .filter(outline => outline && outline.site !== true
        && Array.isArray(outline.points) && outline.points.length > 2)
      .map(outline => ({ points: outline.points, garage: outline.garage === true }));
    const pileMarkOf = column => (window.DraftBuildHouse
      ? window.DraftBuildHouse.pileMark(column.point, pileBodies)
      : String(column.footing || ''));
    // A MADE FOUNDATION TYPE (jb, 16 Nov 2026) prints its BSMT slices on the
    // BASEMENT plan at full strength -- "the full wall to show on Basement
    // Plan" -- so it leaves the faint foundation ghost below to them.
    const WTp = window.DraftWallTypes;
    const fullOnBasement = wall => !!(WTp?.isUserWallTypeId && WTp.isUserWallTypeId(wall.wallType)
      && WTp.hasSlicesFor(WTp.wallTypeOf(wall), 'bsmt'));
    const walls = planWalls(saved, levelId, view)
      .filter(wall => env.foundationGhost !== true || (basementGhostKeeps(saved, wall.id) && !fullOnBasement(wall)));
    // THE WALLS A FIXTURE ON THIS SHEET MAY STAND ON: its own, and on the
    // BASEMENT plan the house's foundation walls too, as MODEL's BASEMENT
    // plan hosts them (model/11 fixtureWallsHere = walls + basementGhostWalls).
    // AND A SUITE'S WALLS THE SHELL HAS TAKEN (hologram.js takenWalls): not
    // drawn, but the vanity on one still is.
    const taken = Array.isArray(saved?.takenWalls) && saved.takenWalls.length
      ? planWalls({ ...saved, walls: saved.takenWalls }, levelId, view) : [];
    const ownHosts = taken.length ? walls.concat(taken) : walls;
    const fixtureHosts = levelId === BASEMENT_LEVEL_ID && view === 'plan' && env.foundationGhost !== true
      ? ownHosts.concat(planWalls(saved, levelId, 'foundation').filter(wall => basementGhostKeeps(saved, wall.id)
        && !ownHosts.some(own => own.id === wall.id)))
      : ownHosts;
    const foundationUnder = levelId === BASEMENT_LEVEL_ID && view === 'plan' && env.foundationGhost !== true
      ? planWalls(saved, levelId, 'foundation').filter(fullOnBasement) : [];
    // A FLOOR LAYOUT HAS FLOORS, NOT WALLS of its own: the deck, its holes,
    // the beams and posts under it and its dimensions.
    const floorLayout = view === 'floor' && hasFloorLayout(saved, levelId);
    // THE ELEVATORS (jb, 17 Dec 2026, elevators.js): drawn from their
    // properties on every floor they serve, their pit dashed on the floor
    // under them. A hologram's too: its `toS` carries the hologram's turn
    // and mirror, and elevators.js draws every point through it. On a
    // storey with no walls as well -- an ELEVATOR.draft brought in as a
    // hologram has none, and a FOUNDATION sheet may have none yet.
    const drawElevatorsHere = () => {
      const EL = window.DraftElevators;
      const sheet = env.view || null;
      // No view named is the plan, as it is for every stage below.
      if (!EL || !(sheet == null || sheet === 'plan' || sheet === 'foundation')) return false;
      if (!Array.isArray(saved?.elevators) || !saved.elevators.length) return false;
      try { ctx.__paperColor = env.paperColor || '#ffffff'; } catch (e) { /* a context that takes no names */ }
      const drew = EL.paintAll(ctx, toS, saved, num(levelId), { ink: '#1d1f20', words: env.shell !== true });
      try { delete ctx.__paperColor; } catch (e) { /* as above */ }
      return drew;
    };
    if (!walls.length && !floorLayout && !foundationUnder.length) {
      // A ROOF LEVEL, OR A STOREY WITH NO WALLS YET: its roofs, then the
      // lines and notes drawn on it (Movie, 6 Nov). drawRoofPlan carries the
      // level's dimensions itself, but only when it finds a roof to draw.
      // THE CEILING PLAN DRAWS THE TOP FLOOR IT COVERS (jb, 29 Nov 2026), its
      // walls alone and faded, as MODEL shows them, under the trays and vaults.
      let drewUnder = false;
      if (num(levelId) === CEILING_SHEET_LEVEL_ID && env.shell !== true && env.hologram !== true
        && env.ceilingGhost !== true) {
        const top = window.DraftGeometry2D?.ceilingFloorLevelId?.(saved);
        if (top != null) {
          ctx.save();
          ctx.globalAlpha *= CEILING_GHOST_ALPHA;
          drewUnder = drawPlan(ctx, toS, saved, top, { ...env, view: 'plan', shell: true, ceilingGhost: true }) !== false;
          ctx.restore();
        }
      }
      const drewRoof = drawRoofPlan(ctx, toS, saved, levelId, env);
      const drewMarks = drawLevelMarks(ctx, toS, saved, levelId, env, { dimensions: !drewRoof });
      const drewCeilings = drawCeilingSheetMarks(ctx, toS, saved, levelId, env);
      const drewElevators = drawElevatorsHere();
      return drewRoof || drewMarks || drewUnder || drewCeilings || drewElevators;
    }

    // THE STOREY UNDER THIS ONE, FIRST OF ALL, so every other line on the
    // sheet — this floor's and the half-floor's alike — lands over it.
    //
    // ONLY ON THIS LEVEL'S OWN PASS: the recursive calls below are this same
    // function drawing the half-floor and the foundation, and each would
    // otherwise ghost ITS OWN storey below as well.
    //
    // NOT ON A SHELL AND NOT ON A HOLOGRAM, for the reasons those two modes
    // exist. A SHELL is a house seen at 1"=40' on the neighborhood, stripped
    // to walls because everything else at that scale "is a blue smudge that
    // hides the walls" -- a second footprint behind this one is exactly that
    // smudge. A HOLOGRAM is ANOTHER drawing shown under the one being drawn,
    // so its storey below would be a ghost of a ghost, two buildings deep.
    // A LISTING keeps it: `listing` takes away dimensions and sizes -- the
    // annotation a buyer does not read -- and this is geometry, which is what
    // that plan is for.
    if (env.halfLevel !== true && env.foundationGhost !== true
      && env.shell !== true && env.hologram !== true) {
      drawFloorBelowGhost(ctx, toS, saved, levelId);
    }

    // UNDER, so the full floor's own lines are the ones left on top.
    const half = env.halfLevel === true ? null : halfLevelUnder(levelId);
    if (half != null && (planWalls(saved, half, view).length
      || (view === 'floor' && hasFloorLayout(saved, half)))) {
      ctx.save();
      ctx.globalAlpha *= HALF_LEVEL_SHEET_ALPHA;
      drawPlan(ctx, toS, saved, half, { ...env, halfLevel: true });
      ctx.restore();
    }
    // THE BASEMENT PLAN SHOWS THE FOUNDATION IT STANDS IN (Movie, 7 Oct):
    // "show the FOUNDATION WALL (slightly lighter ...) (don't show footings,
    // but show where columns are located". The house's foundation walls and
    // its posts, off the FOUNDATION view, under the basement's own walls --
    // no pads, and no piles, which are the garage's footings.
    if (levelId === BASEMENT_LEVEL_ID && view === 'plan' && env.halfLevel !== true
      && env.foundationGhost !== true) {
      const fdnWalls = planWalls(saved, levelId, 'foundation')
        .filter(wall => basementGhostKeeps(saved, wall.id));
      if (fdnWalls.length) {
        ctx.save();
        ctx.globalAlpha *= BASEMENT_FOUNDATION_ALPHA;
        drawPlan(ctx, toS, saved, levelId, { ...env, view: 'foundation', foundationGhost: true });
        ctx.restore();
      }
    }
    const foundationGhost = env.foundationGhost === true;
    const halfLevel = env.halfLevel === true || foundationGhost;
    // On the half-floor's pass, only what Movie named.
    const only = list => (halfLevel ? [] : list);
    // A FLOOR LAYOUT DRAWS WHAT HOLDS IT UP (structureUnder): the level
    // under's beams, posts and beam rows, re-filed onto this sheet so the
    // composer's level and view filter keeps them. Not the piles, which are
    // the garage's footings and stay on the foundation.
    const under = view === 'floor' && !halfLevel ? structureUnder(saved, levelId) : null;
    const borrowed = (key, keep) => (Array.isArray(saved?.[key]) ? saved[key] : [])
      .filter(item => heldByUnder(item, under) && keep(item))
      .map(item => ({ ...item, levelId, view }));
    const notPile = column => !/pile/i.test(String(column.footing || ''));
    const beamRow = dimension => dimension.layer === COLUMN_DIM_LAYER;
    const ownBeamRow = dimension => dimension?.levelId === levelId && dimension.view === view
      && beamRow(dimension);

    // THE BUILDING, OR THE CONSTRUCTION DOCUMENT. `env.shell` asks for the
    // first: walls, floors, roofs and the holes in them, and nothing that
    // exists to be READ -- no dimension strings, no notes, no fixtures, no
    // stairs, no beams or columns.
    //
    // It is not a style. It is what a plan MEANS at a different distance. A
    // house on a neighborhood at 1"=40' is a building among buildings, and
    // its dimension strings at that scale are a blue smudge that hides the
    // walls they measure -- measured by looking at four real houses placed on
    // neighborhood/index.html, which is the caller this was added for.
    //
    // Every stage in plan-composition.js is already env-gated, so this only
    // has to decline to build an env rather than teach the composer a mode.
    const shell = env.shell === true;
    const unless = built => (shell ? null : built);
    // A REAL ESTATE PLAN (`listing: true`): the plan a buyer reads. Movie, 1
    // Oct: "on REAL ESTATE LAYOUTS we should NOT show the dimensions at all,
    // but they should show ROOM TAGS with approx size", walls SOLID, and no
    // window, door or equipment sizes ("not on any real estate plans"). It
    // keeps what `shell` throws away -- stairs and fixtures, which is how a
    // buyer reads a room -- so it is its own switch rather than shell's.
    const listing = env.listing === true;
    const forConstruction = built => (shell || listing ? null : built);
    // A HOLOGRAM (`hologram: true`): another .draft shown under the one being
    // drawn (Movie, 8 Oct, the existing house on a lot getting an addition).
    // The building as it is drawn -- walls, doors, windows, stairs, fixtures,
    // room names -- without its dimension strings and notes, which are the
    // OTHER drawing's annotation and would read as this one's.
    const hologram = env.hologram === true;
    // THE POSTS THAT HOLD UP THE FLOOR ABOVE, ON THE WALLS PLAN (Movie, 12
    // Oct: "on the PLANS, only show the column which will support the floor
    // above (show columns on main that will support 2nd floor)"). Those are
    // this level's own floor-layout posts, re-filed onto the plan, drawn dark
    // where they stand in a wall. Not on a listing, where the walls are solid
    // ("you won't see the columns"), and not the piles.
    const planPosts = view === 'plan' && !halfLevel && !listing && !shell && !hologram
      ? (Array.isArray(saved?.columns) ? saved.columns : []).filter(column => column?.levelId === levelId && column.view === 'floor'
        && !/pile/i.test(String(column.footing || ''))).map(column => ({ ...column, view }))
      : null;

    const of = key => (Array.isArray(saved?.[key]) ? saved[key] : []);
    // THE SUITES' WINDOWS IN THE SHELL'S WALLS (hologram.js hostOpenings).
    // A hologram's own pass has none: its holograms were dropped on the way in.
    const H = window.DraftHologram;
    const fensOf = () => (hologram || !H?.hostOpenings ? of('fenestrations')
      : [...of('fenestrations'), ...H.hostOpenings(saved)]);
    const openings = of('surfaceOpenings');
    const surfaceOpeningsFor = (hostType, hostId) => openings.filter(opening =>
      opening.hostType === hostType && opening.hostId === hostId
      && Array.isArray(opening.points) && opening.points.length >= 3);
    const paperColor = env.paperColor || '#ffffff';
    const fmt = window.DraftFormatters || {};
    const stairs = window.DraftStairGeometry || null;
    const fixtures = window.DraftFixtureGeometry || null;
    const closets = window.DraftClosets || null;
    const STANDARDS = (window.DraftCutView && window.DraftCutView.STANDARDS) || {};
    if (!warnedNoStandards && !Object.keys(STANDARDS).length) {
      warnedNoStandards = true;
      // "OR THREW ON LOAD" IS NOT HEDGING. cut-view.js destructures
      // DraftFormatters at load, so a page that lists it BEFORE formatters.js
      // has the tag and no module -- indistinguishable from here, and the
      // exact fault REALESTATEPLAN shipped with.
      console.warn('layout-plan: cut-view.js is not loaded, or threw on load, so '
        + 'every drawing standard reads undefined -- the garage slab note prints '
        + 'with no thickness and its thickened edge is sized from nothing.');
    }
    // The level's own elevation, which the stair painter measures its descent
    // from. Absent means zero, the way every other level-keyed lookup here
    // treats a level it cannot find.
    const levelElev = (Array.isArray(saved?.levels) ? saved.levels : [])
      .find(level => level?.id === levelId)?.elev || 0;

    // THE LEVEL READINGS A STAIR IS DERIVED FROM, which is the whole reason
    // `stairCurrentLayout` takes a second argument: a stair does not store its
    // risers, it re-derives them from the storey heights every time it is
    // drawn, so a sheet that cannot read the heights cannot draw the stair.
    // MODEL.dc.html gathers exactly these four off its component state
    // (`_stairLevels`); here they come off the saved JSON through the same
    // pure functions that page's accessors are wrappers over, so the two
    // cannot count risers differently.
    //
    // `wallTopFtFor` reads the RAW saved walls, not `walls` above: it wants
    // `topHeight` off every level's walls, and `planWalls` both filters to
    // this level and drops that field on its way to the painter.
    const LEVELS = window.DraftLevelAssembly;
    const VIEWS = window.DraftLayerViews;
    // GATED ON THE STAGE HAVING WANTED TO RUN. A drawing with no stairs, or a
    // page with no level assembly, is not missing anything -- warning there
    // would be noise, and noise is how a real warning gets ignored.
    if (!warnedNoLayerViews && stairs && LEVELS && !VIEWS) {
      warnedNoLayerViews = true;
      console.warn('layout-plan: layer-views.js is not loaded, so the stair stage '
        + 'is skipped entirely -- no stair on any level will be drawn.');
    }
    const stairLevels = stairs && LEVELS && VIEWS ? {
      floors: VIEWS.floorLevels(saved?.levels),
      assemblyFor: id => LEVELS.levelAssemblyFor(saved?.levelAssemblies, id),
      floorFtFor: id => LEVELS.levelFloorFt(LEVELS.levelAssemblyFor(saved?.levelAssemblies, id)),
      wallTopFtFor: (id, forView) => LEVELS.levelWallTopFt(of('walls'), id, forView),
      storeyFtFor: id => LEVELS.storeyWallHeightFt(of('walls'), id,
        LEVELS.levelAssemblyFor(saved?.levelAssemblies, id).wallHeightFt),
    } : null;
    // THE STAIRS THIS LEVEL'S PLAN SHOWS, by role (stair-geometry
    // stairsShownOn): only the plan's stairs, which is where a stair lives.
    const stairRoles = new Map(stairLevels && typeof stairs.stairsShownOn === 'function'
      ? stairs.stairsShownOn(levelId, of('stairs').filter(stair =>
        (stair.view || 'plan') === (view || 'plan')), stairLevels.floors)
        .map(entry => [entry.stair, entry.role])
      : []);
    const stairBreaks = stairLevels && typeof stairs.stairBreaksOn === 'function'
      ? stairs.stairBreaksOn([...stairRoles].map(([stair, role]) => ({ stair, role })), stairLevels)
      : new Map();
    // THE FLOOR OVER A STAIR HIDES IT (jb, 1 Dec 2026): the DN flight and
    // any stair under this level show only through the openings in its
    // floor layout -- the same answer MODEL gives.
    const stairCovers = stairLevels && typeof stairs.stairCoversOn === 'function'
      ? stairs.stairCoversOn([...stairRoles].map(([stair, role]) => ({ stair, role })), stairLevels,
        levelId, of('floors'), of('surfaceOpenings'))
      : new Map();

    // ── THE GATE GETS ITS HANDLE ────────────────────────────────────────
    //
    // plan-composition.js has asked every entity `layerShows(layer)` since it
    // was written, and that function opens with:
    //
    //     const standard = env.layerStandard ? env.layerStandard(layerId) : null;
    //     if (!standard) return true;
    //
    // Nobody has ever passed `layerStandard`. Checked across every page and
    // module on 29 Sep: STANDARDS.html WRITES visible/printable into the saved
    // profile, and no painter has ever READ them back. So every tick a drafter
    // has set on that page since it shipped has changed nothing on any sheet.
    // A gate fitted and no handle -- and it fails the safe way, which is why
    // it went unnoticed: the drawing looks right, it just cannot be edited.
    //
    // This is the handle. It belongs in this file because both sheet pages
    // paint through it -- LAYOUT.html and REALESTATEPLAN.html each load
    // profile-manager.js before this one -- so one wiring serves both rather
    // than each page growing its own copy of the same lookup.
    //
    // MODEL.html is deliberately NOT wired: it paints its own plan rather than
    // calling this composer (board items 38-40), and the Model Space is where
    // a drafter is EDITING. A dimension hidden there is one they cannot click.
    const profiles = window.DraftProfileManager;
    const layerApi = window.DraftLayerStandards;
    if (!warnedNoLayerStandards && !(profiles && layerApi)) {
      warnedNoLayerStandards = true;
      console.warn('layout-plan: '
        + (!profiles ? 'profile-manager.js' : 'layer standards')
        + ' is not loaded, so every layer draws regardless of its Visible tick '
        + '-- STANDARDS can be set and this sheet will ignore it.');
    }
    const layerTable = layerTableNow();

    composition.drawPlan(ctx, toS, {
      levelId,
      viewId: view,
      // PRINT'S INK SCALE reaches the lines too, so a BOLD line on paper is
      // bold in proportion with the rest of the sheet's ink.
      inkScale: env.inkScale,
      // THE DRAWING'S OWN SWITCH, for the window and door size tags: a sheet
      // off a metric drawing tags W 915 X 1065, as the Model Space does.
      units: saved?.units === 'metric' ? 'metric' : 'imperial',
      // ── AND THOSE TAGS HOLD THEIR SIZE ON THE PAPER ───────────────────
      //
      // Movie, 13 Oct: "on construction layouts the WINDOW/DOOR text marks
      // D36 etc change as i zoom in and out. can you lock those with the same
      // size text as in the INT wall walls (5.5" and 3.5")".
      //
      // THEY WERE THE ONE LETTERING LEFT IN SCREEN PIXELS. This env passed no
      // labelFont at all, so plan-composition fell back to a bare 9px -- a
      // SCREEN size, which holds still while the drawing under it zooms, so
      // the tag grows against the plan on the way out and shrinks on the way
      // in. Everything beside it had already been moved onto paper units: the
      // dimension figures take `inkScale` for exactly this (11 Oct, "ticks and
      // figures scale with the sheet when it zooms instead of holding their
      // screen size").
      //
      // 8px x inkScale IS THE INTERIOR DIMENSION FIGURE, to the pixel --
      // render-2d.js's TIGHT_FONT, which is what prints 5 1/2" and 3 1/2"
      // between the studs. Movie named that text as the one to match, so it
      // is the same arithmetic rather than a number that looks like it.
      labelFont: `600 ${8 * (env.inkScale || 1) * textSizeOf(env, 'other')}px 'Barlow Condensed', system-ui, sans-serif`,
      // ── WHICH OUTLINE IS THE HOUSE, for the window size tag ───────────
      //
      // The tag sits on the EXTERIOR side of the glass and nothing can say
      // which side that is without the outline. building-bodies.js answers
      // it, and the MODEL SPACE ASKS THE SAME FUNCTION -- which is the whole
      // point, because a sheet that nearly agreed with the screen would put
      // the tag inside the house on exactly the plans where a body sits over
      // the garage.
      //
      // WITHHELD IN SHELL, by the same `unless` the dimensions take. A
      // neighborhood at 1"=40' asks for the building rather than the
      // construction document, so the tag stage never opens there and needs
      // no mode of its own.
      houseOutline: halfLevel || hologram ? null : forConstruction(id => (window.DraftBuildingBodies
        ? window.DraftBuildingBodies.houseOutlineOn(saved, id) : null)),
      // THE FIXTURES' AND CABINETS' SIZE MARKS (jb, 3 Dec 2026: "put the
      // numbers for the vanities and cabinets and tub etc"), by the office's
      // STANDARDS switches CABINET SIZES / FIXTURE SIZES the Model Space
      // reads. A construction sheet's, as the door and window tags are.
      sizeMarks: halfLevel || hologram ? null : forConstruction((() => {
        const FL = window.DraftFenLabels;
        const std = FL && profiles ? FL.normaliseFenStandards(
          profiles.getActive('standards')?.content?.model?.fenestrationStandards) : null;
        return { showFixtures: !std || std.fixtureSizes !== false, showCabinets: !std || std.cabinetSizes !== false };
      })()),
      // null for a layer the table does not carry, which layerShows reads as
      // "draws" -- an untagged dimension from before this key existed, and a
      // profile that predates a layer being added, both keep drawing.
      layerStandard: layerTable ? (id => layerTable[id] || null) : null,
      // A HOLOGRAM'S OWN LAYERS SWITCHED OFF (hologram.js layersOffFor).
      layersOff: env.layersOff || null,
      // ── AND WHICH LAYERS THIS VIEW CARRIES AT ALL ─────────────────────
      //
      // The other half of the same gate, and the first caller `layersFor`
      // has ever had. The profile answers "is this layer on" once for the
      // drawing; the view's own `contents` answers "is it on THIS drawing of
      // the level" -- which is what lets one sheet of a level show its
      // interior strings and another not, without the drafter re-ticking the
      // standards table between two viewports of the same house.
      //
      // NULL WHEN NO VIEW WAS NAMED, which is the same compatibility promise
      // `hasLayerViews` keeps below: a layout composed before views existed
      // is composed byte-for-byte as it was, because there is no view whose
      // contents could exclude anything.
      //
      // `layersFor` FALLS BACK TO THE LEVEL'S DEFAULT VIEW rather than to an
      // empty list, so an old or hand-edited layout naming a view that no
      // longer exists draws that level's default drawing instead of a blank
      // viewport.
      viewLayers: sheetView !== null && VIEWS ? VIEWS.layersFor(levelId, sheetView) : null,
      // A SAVED VIEWPORT CARRYING NO VIEW MEANS EVERY VIEW ON THE LEVEL, which
      // is this file's standing compatibility promise -- a layout composed
      // before views existed must compose byte-for-byte as it did. Saying
      // `hasLayerViews` only when a view was named is how that survives the
      // move into the shared filter.
      hasLayerViews: view !== null,
      foundationUnder,
      isPrinting: false,

      walls,
      fenestrations: fensOf(),
      // ON A FLOOR LAYOUT THE HALF-FLOOR'S DECK COMES TOO (Movie, 7 Oct: "we
      // should also show the 0.5 FLOOR in the 1 FLOOR"), lighter and under.
      floors: env.halfLevel === true && view === 'floor' ? of('floors') : only(of('floors')),
      roofs: only(of('roofs')),
      shapes: only(of('shapes')),
      // THE TRAYS AND VAULTS, dotted on the top floor and ROOF sheets, with
      // their tags on the CEILING PLAN (jb, 29 Nov 2026).
      ceilingMarks: geo.ceilingMarksFor ? geo.ceilingMarksFor(saved, levelId, view ?? 'plan') : [],
      lines: only(of('lines')),
      // ITS OWN BEAM ROW once MODEL has laid one (`framesUnder`, jb 15 Dec
      // 2026: each sheet its own string); a file laid before then still
      // borrows the one filed under.
      dimensions: under
        ? (of('dimensions').some(dimension => ownBeamRow(dimension) && dimension.framesUnder === true)
          ? of('dimensions').filter(dimension => !ownBeamRow(dimension) || dimension.framesUnder === true)
          : of('dimensions').filter(dimension => !ownBeamRow(dimension)).concat(borrowed('dimensions', beamRow)))
        : only(of('dimensions')),
      notes: only(of('notes')),

      wallJoins: geo.wallJoins,
      meldPieces: walls => geo.meldPieces(geo.sharedEnds ? geo.sharedEnds(walls) : walls),
      lineControlPoint: geo.lineControlPoint,
      openingGeometry: opening => {
        const wall = walls.find(w => w.id === opening.wallId)
          || foundationUnder.find(w => w.id === opening.wallId);
        return wall && geo.openingGeometry(opening, wall,
          { walls, thicknessFt, padFt: env.padFt || 0 });
      },

      // THE SHEET IS PAPER, so the opening gap is paper-coloured rather than
      // the screen's #fafafa -- which the Model Space chose to match ITS clear
      // colour. That one value is the whole of what this page has ever needed
      // to say about the look of an opening, and it is why render-2d's painter
      // takes colours at all.
      // isPrinting: a door's or window's centre grab dot is MODEL's
      // editing mark (jb, 4 Dec 2026: "take them off in the cont. layout
      // (keep them in model"), as the walls' end dots are below.
      openingEnv: { openingGapColor: paperColor, isPrinting: true },
      // THE DOOR BUCKS ON A FOUNDATION SHEET (Movie, 16 Oct; door-bucks.js):
      // the garage's doors on the walls plan, projected onto the concrete
      // under them. The slab's own wash pours through.
      doorBucks: view === 'foundation' && !shell && window.DraftDoorBucks
        ? window.DraftDoorBucks.doorBucks({
          walls: of('walls'), fenestrations: fensOf(),
          thicknessFt, faceOffsets: geo.wallFaceOffsets, concreteLevelId: levelId,
        }) : [],
      // THE BEAM POCKETS (jb, 19 Nov 2026; beam-pockets.js): where a
      // basement beam's ends sit in the concrete, not on a bilevel.
      beamPockets: view === 'foundation' && !shell && window.DraftBeamPockets
        ? window.DraftBeamPockets.beamPockets({
          walls: of('walls'), beams: of('beams'), levelId, buildType: saved?.buildType ?? null,
          thicknessFt, faceOffsets: geo.wallFaceOffsets,
        }) : [],
      buckEnv: { paperColor, slabFill: 'rgba(89,128,166,0.16)', wallInk: '#1d1f20', belowAlpha: 0.4 },
      // THE WINDOW WELLS (jb, 13 Dec 2026: the CONSTRUCTION LAYOUT
      // foundation sheet showed no window openings and no W.W.). Built the
      // way MODEL builds them (cut-view.js windowWellBuilds off the file's
      // own cut env) on level 1's BASEMENT and FOUNDATION sheets, painted
      // by window-wells.js paintPlan2D, MODEL's own painter.
      windowWells: Number(levelId) === BASEMENT_LEVEL_ID && (view === 'foundation' || view === 'plan')
        && !shell && !hologram && !foundationGhost ? windowWellBuildsFor(saved) : [],
      // THE RAILINGS AND DECK STAIRS (the full audit, 25 Dec 2026), on the
      // storey's walls plan and its FLOOR LAYOUT as in MODEL.
      ...((sheetView === 'plan' || sheetView === 'floor') && !shell && !listing && !halfLevel ? {
        railings: railingsFor(saved, levelId),
        // A hologram's balcony has its guards; a deck stair needs the ground
        // under it, which its file has not.
        deckStairs: hologram ? [] : deckStairBuildsFor(saved).filter(build => num(build.stair.levelId) === num(levelId)),
      } : {}),
      // THE PAD FOOTINGS UNDER THE POSTS (jb, 14 Dec 2026: "on construction
      // layout can you show the PAD footings"), grouped and named by
      // build-house.js as MODEL's FOUNDATION plan does (model/01
      // paintColumnPads): dashed, TYP 36x36 PAD.
      padGroups: view === 'foundation' && !shell && !hologram && !foundationGhost && window.DraftBuildHouse?.padGroups
        ? window.DraftBuildHouse.padGroups(of('columns').filter(column => Number(column?.levelId) === Number(levelId)
          && (column.view || 'plan') === 'foundation'))
          .map(group => ({ ...group, label: window.DraftBuildHouse.padGroupLabel ? window.DraftBuildHouse.padGroupLabel(group) : '' }))
        : [],
      footingOutline: view === 'foundation' && !shell && window.DraftFootingOutline
        ? window.DraftFootingOutline.footingOutline({
          walls: of('walls'), levelId, levelAssemblies: saved?.levelAssemblies,
        }) : [],
      // THE UNDER-SLAB RIGID INSULATION'S GAP (jb, 22 Dec 2026), dotted, as
      // MODEL's FOUNDATION shows it; and the footing's, outside. Not in the
      // concrete lent to the BASEMENT plan.
      rigidGap: view === 'foundation' && !shell && !foundationGhost && window.DraftFootingOutline?.rigidGapLines
        ? [...window.DraftFootingOutline.rigidGapLines({ walls: of('walls'), levelId, levelAssemblies: saved?.levelAssemblies },
          window.DraftFootingOutline.rigidGapFt(saved)),
        ...window.DraftFootingOutline.rigidWingLines({ walls: of('walls'), levelId, levelAssemblies: saved?.levelAssemblies },
          window.DraftFootingOutline.rigidWingFt(saved))] : [],
      // THE STEPS OF A STEPPED FOUNDATION WALL (jb, 21 Dec 2026): T/C and
      // B/C drops either side of each step line, as MODEL's FOUNDATION writes.
      stepMarks: view === 'foundation' && !shell && window.DraftFootingOutline?.stepMarks
        ? window.DraftFootingOutline.stepMarks({
          walls: of('walls'), levelId, levelAssemblies: saved?.levelAssemblies,
        }) : [],
      // isPrinting: the walls' centreline end dots are MODEL's editing
      // marks and stay off the sheet (render-2d drawWallSeg2D).
      wallEnv: { wallTypes: WALL_TYPES, solid: listing, isPrinting: true },
      floorEnv: {
        cornerMarks: false,
        surfaceOpeningsFor,
        offsetOutline: (pts, dist) => geo.offsetOutline(pts, dist),
        formatInchesOnly: fmt.formatInchesOnly,
        // Derived the way MODEL.dc.html:2279 derives it, off the two the cut
        // view exports, rather than carried here as a third copy of a number.
        garageSlabThicknessIn: STANDARDS.GARAGE_SLAB_THICKNESS_IN,
        garageEdgeDepthIn: STANDARDS.GARAGE_EDGE_DEPTH_IN,
        garageEdgeTaperRunIn: STANDARDS.GARAGE_EDGE_DEPTH_IN - STANDARDS.GARAGE_SLAB_THICKNESS_IN,
        colors: FLOOR_COLORS,
        // A DECK reads apart from the house floor (jb, 11 Dec 2026): a
        // faint diagonal hatch, no wash. Same rule as MODEL's FLOOR LAYOUT.
        isDeck: floor => !!(geo.isDeckFloor && geo.isDeckFloor(floor, of('walls'))),
      },
      // STAIRS. The painter is render-2d.js's drawStairs2D and the arithmetic
      // is stair-geometry.js's -- MODEL.dc.html's own two helpers for this are
      // two-line wrappers over `stairCurrentLayout` and `stairPlanParts`, so
      // there is nothing here to port, only to hand over.
      //
      // THE LAYER ANSWERS YES because this page keeps no layer table. A sheet
      // with no standards draws the drawing rather than nothing, which is the
      // same rule the composition applies to every other collection.
      stairEnv: !shell && stairLevels ? {
        layer: { visible: true, printable: true },
        isPrinting: false,
        elev: levelElev,
        stairColor: STAIR_COLOR,
        treadRunIn: stairs.STAIR_TREAD_RUN_IN,
        layoutFor: stair => stairs.stairCurrentLayout(stair, stairLevels),
        partsFor: (stair, layout) => stairs.stairPlanParts(stair, layout),
        // A landing that runs to the wall (jb, 4 Dec 2026), as MODEL draws it.
        wallFitFor: (stair, parts) => (typeof stairs.stairPlanWallFit === 'function'
          ? stairs.stairPlanWallFit(stair, parts, stairLevels, of('walls'), null, of('fenestrations')) : null),
        formatInchesOnly: fmt.formatInchesOnly,
        roleFor: stair => (stairRoles.get(stair) || 'own'),
        // THE Z BREAK where a DN flight and an UP flight stack (jb, 16 Nov
        // 2026) -- the same answer MODEL gives.
        breakFor: stair => (stairBreaks.get(stair) || null),
        coverFor: stair => (stairCovers.get(stair) || null),
        // EACH FLIGHT'S WIDTH in inches (jb, 4 Dec 2026), on a construction
        // sheet only: a listing is the buyer's plan.
        widthMarks: Boolean(forConstruction(true)),
        paperColor,
        // UP / DN AT THEIR PRINTED SIZE (jb, 5 Dec 2026: "the FULL HEIGHT
        // mark and i think REF mark change with the zoom"): the sheet's
        // `inkScale`, 1 on paper, the zoom on screen -- as MODEL's TEXT LOCK.
        textInk: (env.inkScale || 1) * textSizeOf(env, 'other'),
      } : null,
      stairs: of('stairs'),
      // WHICH STAIRS THIS SHEET SHOWS, AND HOW (Movie, 16 Oct; stair-geometry
      // stairsShownOn): its own going DN, the ones landing on it going UP,
      // the ones entirely under it lighter -- the same answer MODEL gives.
      stairsShown: !shell && stairLevels && typeof stairs.stairsShownOn === 'function'
        ? [...stairRoles.keys()] : null,

      // FIXTURES -- which is what a WASHROOM actually is on a plan.
      //
      // The dealt WC is four walls and a group; nothing about it is a fixture
      // record (`_dealWashrooms` writes walls only). Its tub, toilet and basin
      // are placed by the drafter as wall-hosted fixtures, and until now the
      // sheet drew the four walls and left the room EMPTY -- a three-piece
      // bathroom printed as a blank box. The same silence covered every
      // kitchen, laundry and closet, because they are all the same record.
      //
      // Nothing is re-derived here. `fixtureGeometry` is the module both pages
      // ask, and the numbers beside it (the closet's rod and shelf, the
      // counter overhang, the ink) are read off their own modules rather than
      // retyped -- MODEL.dc.html:15692 builds this same env from the same
      // exports.
      //
      // IT IS HANDED THE LEVEL'S WALLS, NOT THE DRAWING'S. An alcove tub finds
      // its far end by looking for a crossing wall, and a wall on another
      // storey is not one. This also keeps the wall objects identical to the
      // ones the composition looks the host up in, so a tub and its host agree
      // about which wall they mean.
      // AND ON THE BASEMENT PLAN, THE FOUNDATION WALLS they stand against
      // (fixtureHosts): MODEL hosts a basement kitchen run on the concrete
      // (model/11 fixtureWallsHere, jb 4 Dec 2026).
      fixtureHosts,
      fixtureEnv: !shell && fixtures && closets ? {
        fixtureGeometry: (fixture, wall) => fixtures.fixtureGeometry(fixtureHosts, fixture, wall),
        wallCross: (a, frame, b) => fixtures.wallCross(a, frame, b),
        wallFrame: wall => fixtures.wallFrame(wall),
        walls: fixtureHosts,
        closetDoorFor: outsideWidthFt => closets.doorFor(outsideWidthFt),
        CLOSET_CLOTHES_FT: closets.CLOTHES_FT,
        CLOSET_ROD_FT: closets.RAIL_FT,
        CLOSET_SHELF_FT: closets.SHELF_FT,
        CLOSET_WALL_FT: closets.WALL_FT,
        COUNTER_OVERHANG_FT: fixtures.COUNTER_OVERHANG_FT,
        FIXTURE_COLOR,
        fixtureFill: FIXTURE_FILL,
        // The neighbours a counter piece melds with at a joint.
        fixtures: only(of('fixtures')),
        // Which pieces carry upper cabinets, drawn dashed and lighter over
        // them (the overhead convention): the catalogue's answer. Not on a
        // listing, which is the furniture plan and not the construction
        // document -- the same line planPosts and beamsAbove draw.
        hasUppers: fixture => !listing && !!(window.DraftFixtureKinds && window.DraftFixtureKinds.hasUppers(fixture)),
        // ONE COUNTER (Movie, 21 Oct: "meld the COUNTER"), as on the plan.
        meldCounters: true,
        // FULL HT., REF, DW, W / D, a closet's shelves, a fireplace's name
        // at their printed size (jb, 5 Dec 2026), zooming with the paper.
        textInk: (env.inkScale || 1) * textSizeOf(env, 'other'),
      } : null,
      fixtures: only(of('fixtures')),

      // WHICH PILE IS WHICH, by what stands over it -- build-house.js's rule,
      // asked with every building outline on the drawing (the LOT LINE is not
      // a building, which is what `site` is for).
      // BEAMS AND COLUMNS, which a foundation sheet is arguably FOR: a site
      // builder setting teleposts reads them off this drawing. The painters
      // are render-2d.js's own -- drawBeam2D and drawColumn2D, with a mutation
      // suite already on them -- so this supplies colour and nothing else.
      //
      // THE MODEL SPACE'S INKS, carried rather than re-chosen: beams brown,
      // columns the drawing's ink. MODEL.html reads them off its skin; this
      // page is white paper like MODEL.dc.html, so it takes that page's
      // literals.
      structureEnv: unless({
        isPrinting: false,
        beamColor: '#7a4a21',
        columnColor: '#1d1f20',
        // The beam's tag at its printed size too (jb, 5 Dec 2026).
        labelFont: `600 ${9 * (env.inkScale || 1) * textSizeOf(env, 'other')}px 'Barlow Condensed', system-ui, sans-serif`,
        // and its gap to the line with it (jb, 17 Dec 2026), render-2d inkOf.
        inkScale: env.inkScale,
        // A FLUSH beam's tag carries the joist depth of the deck it sits in
        // (build-house beamDepthLabel, 16 Nov 2026). On a FLOOR LAYOUT the
        // storey under's beams are re-filed onto this level, which is the
        // deck they hold.
        beamDepthLabel: beam => (window.DraftBuildHouse?.beamDepthLabel
          ? window.DraftBuildHouse.beamDepthLabel(beam, saved, under ? levelId : null) : null),
      }),
      beams: under ? borrowed('beams', () => true) : only(of('beams')),
      // THE BEAM IN THE FLOOR SYSTEM OVER THIS PLAN (Movie, 16 Oct, the
      // overhead convention): the beams this level carries, filed on it
      // under its floor view (the basement's on 'foundation', a storey's on
      // 'floor'), re-filed onto the plan so the composer's filter keeps them
      // and painted dash-dot and lighter as `above`. The same rows planPosts
      // already borrows the posts from -- "columns already shown".
      // THE CANTILEVER OF THE FLOOR ABOVE AND THE ROOF OVERHANG (same note),
      // dashed and lighter: overhead-lines.js clips the storey above's
      // outline and this storey's roofs to what lies outside this level's
      // own outlines, on the full-storey ladder (a bilevel's half levels
      // left out). A listing keeps them -- geometry, which is what that
      // plan is for -- a shell, a hologram and the half-level pass do not.
      overheadLines: view === 'plan' && !halfLevel && !shell && !hologram && window.DraftOverheadLines
        ? (() => {
          const LA = window.DraftLevelAssembly;
          const lines = window.DraftOverheadLines.overheadLines({
            levelId,
            ladder: VIEWS.floorLevels(of('levels')).map(level => Number(level.id))
              .filter(id => !LA || !LA.STOREY_NUMBER || !(id in LA.STOREY_NUMBER)
                || Number.isInteger(Number(LA.STOREY_NUMBER[id]))),
            outlines: of('outlines'),
            roofs: of('roofs'),
          });
          // EACH ON THE LAYER IT BELONGS TO (jb, 25 Nov 2026: "whats the
          // dotted roof line? it didn't turn off"): a cantilever is the wall
          // above, A-WALL-EXT; a roof overhang is the roof, A-ROOF -- so
          // SHOW LAYERS takes each off with its group.
          return [...lines.cantilevers.map(seg => ({ ...seg, layer: 'A-WALL-EXT' })),
            ...lines.overhangs.map(seg => ({ ...seg, layer: 'A-ROOF' }))];
        })()
        : [],
      overheadEnv: { ink: GHOST_BELOW_INK },
      // THE STAIR OPENING IN THE MAIN FLOOR, on the FOUNDATION sheet (jb,
      // 14 Dec 2026: "on foundation plan can you show a dotted line where
      // the main floor stair opening will be"). MODEL has drawn it there
      // since 25 Sep (model/01 paintOpeningsAbove); the sheet now asks the
      // same question: the floor the foundation carries is the lowest
      // storey's head (MODEL floorCarriedBy), and its floor holes are drawn
      // short-dashed by MODEL's own painter (render-2d drawOpeningAbove2D).
      openingsAbove: view === 'foundation' && Number(levelId) === BASEMENT_LEVEL_ID
        && !shell && !hologram && !foundationGhost ? openingsOverFoundation(saved) : [],
      openingAboveEnv: { openingAboveColor: STAIR_COLOR },
      beamsAbove: view === 'plan' && !halfLevel && !listing && !shell && !hologram
        ? of('beams').filter(beam => beam?.levelId === levelId
          && beam.view === (levelId === BASEMENT_LEVEL_ID ? 'foundation' : 'floor'))
          .map(beam => ({ ...beam, view }))
        : [],
      // THE JOIST CALLOUT IN EVERY BAY OF THIS DECK (Movie, 16 Oct): the
      // bays between the storey under's beams, the arrow clear of the
      // stairwell, the short form off this storey's schedule. A bare deck
      // over a garage runs with the door wall.
      joistCallouts: unless(view === 'floor' && !halfLevel && hasFloorLayout(saved, levelId)
        ? joistCalloutsFor(saved, levelId, under) : []),
      columns: foundationGhost
        ? of('columns').filter(column => !/pile/i.test(String(column.footing || '')))
        : under ? borrowed('columns', notPile)
          : planPosts ? only(of('columns')).concat(planPosts) : only(of('columns')),
      // ONLY A PILE CHANGES THE DRAWN SHAPE; a telepost is the default square.
      // The same rule MODEL.html:3266 applies, and it is the CALLER's answer
      // rather than the painter's.
      //
      // AND THE LABEL IS THE SCHEDULE MARK, as it is in MODEL space (Movie,
      // 15 Oct): P3 under a house outline on any storey, P2 under a garage,
      // P1 for the rest. It used to be the raw id, so a LAYOUT foundation
      // sheet printed "pile12" under every pile -- the same defect MODEL.html
      // carried until the table went in, surviving here because nothing on
      // this side read the table either.
      //
      // THE DIAMETER IS STILL THE OLD HARD-CODED 6, deliberately: fixing it
      // changes the size of every pile drawn on a LAYOUT sheet, which is a
      // question about this page's pixels and not about what a pile is called.
      // Named here rather than left to be found.
      columnFooting: column => (/pile/i.test(String(column.footing || ''))
        ? { pile: true, sizeIn: 6, label: pileMarkOf(column) }
        : column.footing === 'efoot' && window.DraftBuildHouse
          ? window.DraftBuildHouse.footingFor('efoot') : null),
      roofEnv: {
        // The roof's round corner handles are MODEL's too (drawRoof2D).
        isPrinting: true,
        offsetOutline: (pts, dist) => geo.offsetOutline(pts, dist),
        offsetOutlineVariable: (pts, dists) => geo.offsetOutlineVariable(pts, dists),
        roofSkeleton: geo.roofSkeleton,
        cutRoofSegment: geo.cutRoofSegment,
        // WELDED AGAINST WHAT THIS SHEET ACTUALLY DRAWS. plan-composition
        // picks roofs with `{ views: false }` -- a roof is never view-filtered
        // -- so `of('roofs')` is exactly the set that reaches the painter, and
        // a roof cannot be welded to one that is not on the drawing.
        roofWelds: roof => geo.roofWeldSpans(roof, of('roofs')),
        roofHidden: roof => geo.roofHiddenSpans(roof, of('roofs')),
        roofWallOver: (roof, wallRing) => geo.gableWallOverSpans(roof, of('roofs'), wallRing),
        surfaceOpeningsFor,
      },
      // SHAPES PRINT (jb, 6 Nov: "shapes like your tree don't print on
      // layout sheets yet ... yes i will need to see it"). The env was null
      // for want of a shared home for the area arithmetic; shapeEnv below is
      // that home. A hologram's shapes draw too (jb, 10 Nov: a DUPLEX
      // shape traced on a shelf "isn't showing the AREA / SHAPE house
      // outline in the hologram"); its dimensions and notes stay off, a
      // shell draws none, and a NO-DRAFT shape is kept off by the composer.
      shapeEnv: unless(shapeEnv(saved, env.inkScale, textSizeOf(env, 'other'))),
      dimensionEnv: hologram ? null : forConstruction({
        label: dimLabel(saved),
        // DIM STYLE, the file's (render-2d: ROUGH or ARCHICAD).
        dimStyle: saved?.dimStyle,
        colors: DIMENSION_COLORS,
        textScale: textSizeOf(env, 'dims'),
        // THE LINE WHERE IT IS STORED, so the frame (sized to the records)
        // holds every row of a stack (render-2d drawDimension2D).
        atLine: true,
        // Figures placed so far this draw (render-2d: an overflowing figure
        // steps out a row only past one of these).
        placedPlates: [],
        // AND ITS INK IN PAPER UNITS: ticks and figures scale with the sheet
        // when it zooms instead of holding their screen size (Movie, 11 Oct).
        inkScale: env.inkScale,
      }),
      // THE NAME AND THE TYPED SIZE on a construction plan and a listing
      // both (jb, 2 Dec 2026), where it was once a listing's alone (Movie,
      // 1 Oct: "the 2nd line will be only for REAL ESTATE LAYOUTS").
      // Printing, so no UNDER MIN nag reaches paper.
      roomTagEnv: unless(roomTagEnv(saved, env.inkScale, textSizeOf(env, 'names'))),
      // NO BUILDING AREA TAG IN A LISTING'S PLANS (jb, 5 Dec 2026: "don't
      // show the Building areas on the real estate plans in the viewports,
      // we'll just use the 'special' Building area tag"): the sheet prints
      // its own copy of the rows as an item of its own.
      // AND NOT ON A CONSTRUCTION SHEET THAT PRINTS ITS OWN BUILDING AREAS
      // item (jb, 5 Dec 2026, `noStamps`): the figures once, where he put them.
      roomTags: only(of('roomTags')).filter(tag => !((listing || env.noStamps === true) && tag?.stamp)),
      noteEnv: hologram ? null : unless({ color: '#1d1f20', fillColor: paperColor, inkScale: env.inkScale,
        textScale: textSizeOf(env, 'other') }),
    });
    drawElevatorsHere();
    if (!shell && !listing && !hologram) drawElectric(ctx, toS, saved, num(levelId), sheetView, env);
    return true;
  }

  // ── THE ELECTRIC ON A SHEET (jb, 6 Dec 2026) ────────────────────────────
  //
  // An ELECTRIC sheet draws every device of its floor and the switch wires;
  // the FLOOR PLAN sheet its smoke and CO alarms ("on the elec plan and the
  // floorplans too BOTH"). electric-symbols.js draws each mark, as MODEL's
  // ELECTRIC card does. RED, as in MODEL, on a colour print; a black thin-
  // medium line in black and white (`env.electricMono`: "thin-med black in
  // b/w"). A layer switched off on the viewport (SHOW LAYERS) or on STANDARDS
  // keeps its devices off.
  function drawElectric(ctx, toS, saved, levelId, sheetView, env = {}) {
    const ES = window.DraftElectricSymbols, F = window.DraftDrawingFormat, FG = window.DraftFixtureGeometry;
    if (!ES || !F || !FG || typeof ES.drawKind !== 'function') return 0;
    const every = sheetView === 'e-power';
    if (!every && sheetView !== 'plan') return 0;
    const ids = new Set((Array.isArray(saved?.levels) ? saved.levels : []).map(level => num(level?.id)));
    const off = new Set(env.layersOff instanceof Set ? [...env.layersOff] : Array.isArray(env.layersOff) ? env.layersOff : []);
    const table = typeof layerTableNow === 'function' ? layerTableNow() : null;
    const layerOn = id => !off.has(id) && !(table && table[id] && table[id].visible === false);
    const devices = F.electricDevices(saved?.electricDevices, ids)
      .filter(d => d.levelId === levelId && (every || d.kind === 'smoke' || d.kind === 'co-smoke') && layerOn(d.layer));
    if (!devices.length) return 0;
    const walls = new Map((Array.isArray(saved?.walls) ? saved.walls : []).filter(w => w && w.start && w.end).map(w => [w.id, w]));
    const placeOf = device => {
      if (device.host !== 'wall') return { pt: device.at, n: null };
      const wall = walls.get(device.wallId);
      const fr = wall ? FG.wallFrame(wall) : null;
      if (!fr) return null;
      const s = device.side === -1 ? -1 : 1;
      const p = fr.at(Math.min(device.offset, fr.len), s === -1 ? fr.startOff : fr.endOff);
      return { pt: { x: p.x, z: p.z }, n: { x: fr.nx * s, z: fr.nz * s } };
    };
    const o = toS({ x: 0, y: 0, z: 0 }), e = toS({ x: 1, y: 0, z: 0 });
    const u = Math.hypot(e.x - o.x, e.y - o.y);
    if (!(u > 0)) return 0;
    const ink = env.electricMono === true ? ES.BLACK : ES.RED;
    const weight = Math.max(0.5, 0.9 * (env.inkScale || 1));
    const placed = new Map();
    devices.forEach(d => { const at = placeOf(d); if (at) placed.set(d.id, { d, at }); });
    ctx.save();
    if (every) {
      // A wire pulled into a shape of its own in MODEL (jb, 12 Dec 2026)
      // keeps that shape on the sheet.
      ES.wires(placed).forEach(w => {
        const ctrl = w.bend ? toS(ES.wireCtrl(w.a, w.b, w.bend)) : null;
        ES.drawWire(ctx, toS(w.a), toS(w.b), u, { bow: w.bow, ink, weight, ...(ctrl ? { ctrl } : {}) });
      });
    }
    let drawn = 0;
    placed.forEach(({ d, at }) => {
      const s = toS(at.pt);
      let turn = 0;
      if (at.n) {
        const t = toS({ x: at.pt.x + at.n.x, z: at.pt.z + at.n.z });
        turn = Math.atan2(-(t.x - s.x), t.y - s.y);
      }
      if (ES.drawKind(ctx, d.kind, s.x, s.y, u, turn, { ink, weight })) drawn += 1;
    });
    ctx.restore();
    return drawn;
  }

  window.DraftLayoutPlan = Object.freeze({
    planWalls,
    planOpenings,
    wallBounds,
    planBounds,
    floorBelow,
    floorBelowLoops,
    footprintLoops,
    ghostLoops,
    joistCalloutsFor,
    ridesOnFullFloor,
    halfLevelUnder,
    fullFloorOver,
    hasFloorLayout,
    structureUnder,
    heldByUnder,
    drawPlan,
    drawElectric,
    sitePlanParts,
    drawSitePlan,
    drawLevelMarks,
    siteDimStrings,
    siteDimReachFt,
    SITE_DIM_DEFAULT_PIF,
  });
})();
}
