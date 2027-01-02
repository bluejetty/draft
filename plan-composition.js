// THE PLAN, COMPOSED ONCE (work order: RD-DOCUMENTS/ORDER-construction-layouts.md).
//
// A plan drawing is not one painter, it is a dozen of them in an order that
// matters -- floors under walls, walls under their openings, labels over
// everything -- and until this module existed that order lived in THREE
// places. Counted on 20 Sep, `drawFloor2D` call sites and the annotation each
// page draws beside them:
//
//     MODEL.dc.html    8   fen 5   dims 3   marks 6   closets 10   fixtures 6
//     MODEL.html       8   fen 0   dims 1   marks 2   closets  1   fixtures 1
//     layout-plan.js   0   fen 0   dims 0   marks 0   closets  0   fixtures 0
//
// The third row is the reason this exists. LAYOUT.html draws a construction
// sheet through `layout-plan.js`, whose own header says what it is -- "the
// wall painter is the shared DraftRender2D one" -- and walls are the whole of
// it. So the sheet the page's own link calls "the sheet that goes to site"
// carries no dimension strings, no window or door tags, no cut marks.
//
// WRITING THAT ANNOTATION INTO THE LAYOUT PAGE WOULD HAVE BEEN A FOURTH COPY,
// which is the defect this codebase refuses by name everywhere else --
// cut-view.js calls it "a second, smaller renderer that could drift". So the
// composition moves here and the pages call it.
//
// ── WHAT THIS MODULE IS NOT ──────────────────────────────────────────────
//
// IT DRAWS THE DRAWING, NEVER THE EDITOR. The model page's overlay also paints
// the grid, the origin, underlays, the half-drawn wall chain, placement
// ghosts, selection halos and hit indices -- all of which are answers to
// "what is this drafter doing right now", and none of which belongs on a
// sheet. That seam is why this module takes no tool, no snap point and no
// selection: a caller that wants those draws them itself, after.
//
// IT COMPUTES NOTHING. Every painter here is `render-2d.js`'s, called with the
// env that page already builds for it. What this module owns is the ORDER and
// the FILTERING -- which entities belong to a level and a layer view -- and
// those are exactly the two things that drifted.
//
// AUTO-DIMENSIONS ARE NOT DRAWN HERE, and that surprised me enough to write it
// down: the model does not paint its exterior dimension strings, it PLACES
// them. `_placeAutoDims` computes the segments and pushes them into the
// drawing as ordinary dimension records carrying `auto: true`, so they are in
// the saved file like any other. A sheet therefore gets them for free by
// drawing the `dimensions` collection, and `auto-dims.js` is not a dependency
// of this module at all.
if (!window.DraftPlanComposition) {
(() => {
  'use strict';

  const R = () => window.DraftRender2D;

  const list = value => (Array.isArray(value) ? value : []);

  // ── WHICH DRAWING OF A LEVEL ─────────────────────────────────────────────
  //
  // A level with layer views shows ONE of them; a whole-level context (ROOF,
  // SITE) shows everything it holds. That is `_drawPlanThumb2D`'s rule and it
  // is the one an entity filter has to carry, because a foundation plan that
  // also draws the basement's stud walls is two drawings on one sheet.
  //
  // `viewId` NULL MEANS EVERY VIEW, which is what the layout page's saved
  // viewports mean when they carry no view -- `layout-plan.js` documents that
  // compatibility and it has to survive the move.
  // ── AND `strict`, FOR THE COLLECTIONS THAT TAKE NO FALLBACK ─────────────
  //
  // `item.view || 'plan'` is the rule for walls, lines and floors: a record
  // saved without a view is a plan record. It is NOT the rule for stairs, and
  // MODEL.html says so beside its own accessor, having copied it from the
  // page this order was lifted from:
  //
  //   "STAIRS FILTER STRICTLY ON view ... `stair.view === view` with NO
  //    `|| 'plan'` fallback, unlike every wall, line and fixture beside it.
  //    So a stair saved without a view is hidden on a level that has layer
  //    views, and shown on one that has none. Reusing onPlan() here would
  //    have quietly REVEALED those stairs on this page only."
  //
  // This module reused the equivalent, and did exactly that -- on the
  // CONSTRUCTION SHEET, because layout-plan.js supplies `stairEnv`. Measured
  // by proto/plan-composition-harness.js: two stairs on one level, one
  // without a view, and the sheet drew both.
  const onView = (viewId, hasLayerViews, strict = false) => item =>
    !hasLayerViews || (!strict && viewId === null)
    || (strict ? item.view === viewId : (item.view || 'plan') === viewId);

  const forLevel = (items, levelId, viewId, hasLayerViews, { views = true, strict = false } = {}) => {
    const keep = onView(viewId, hasLayerViews, strict);
    return list(items).filter(item => item.levelId === levelId && (!views || keep(item)));
  };

  // A LAYER ANSWERS THREE TIMES: is it ON THIS DRAWING, is it on, and does it
  // print. The second only binds when something is actually printing, and a
  // caller that supplies no standards gets everything -- a sheet with no
  // layer table should draw the drawing, not nothing.
  //
  // ── AND THE FIRST IS `viewLayers`, WHICH IS PER-VIEW AND NOT PER-SHEET ──
  //
  // `layer-views.js` has carried a `contents` list for every view since it was
  // written and, until this, nothing read one -- its own header said so: "AND
  // `layersFor` HAS NO CALLERS ... The export exists, the lists are
  // maintained, and no painter has ever asked one of them what to draw." What
  // gated a layer was the PROFILE alone, one answer for the whole drawing, so
  // a FOUNDATION plan and an ELECTRIC plan of the same level could not differ
  // by a single layer without the drafter re-ticking the table between them.
  //
  // THE LIST IS THE CALLER'S, not this module's, for the same reason every
  // painter's env is: a page that cannot honestly say which view it is
  // composing supplies none, and gates nothing.
  //
  // AN UNTAGGED ENTITY ALWAYS DRAWS, and that is the load-bearing half. The
  // format writes a `layer` key for eight kinds of record and no more, and it
  // writes NO KEY rather than a null when there is nothing to say
  // (drawing-format.js:233). Gating on membership alone would therefore hide
  // every floor, wall and line in every drawing ever saved -- they are not
  // absent from the view, they were never asked. Only a record that NAMES a
  // layer can be told the view does not carry it.
  const layerShows = env => {
    const carried = Array.isArray(env.viewLayers) && env.viewLayers.length
      ? new Set(env.viewLayers)
      : null;
    return layerId => {
      if (carried && layerId != null && layerId !== '' && !carried.has(layerId)) return false;
      const standard = env.layerStandard ? env.layerStandard(layerId) : null;
      if (!standard) return true;
      if (!standard.visible) return false;
      return !env.isPrinting || standard.printable !== false;
    };
  };

  // ── THE CAD LAYER EACH PIECE GOES OUT ON ─────────────────────────────────
  // Movie, 9 Oct, on the DXF a sheet saves to: "all the layers that show on
  // the specific layer should show". A canvas has no such thing and is not
  // touched; the DXF recorder (dxf-writer.js) carries `dxfLayer`, and files
  // what is drawn next under the last one named.
  const onLayer = (ctx, layer) => { if (ctx && 'dxfLayer' in ctx) ctx.dxfLayer = layer; };
  // A wall carries no layer of its own: a stud wall 4 1/2" or thinner is an
  // interior one, anything heavier -- 2x6, ICF, concrete -- an exterior one,
  // which is how this app builds a house.
  const wallLayer = wall => {
    const WTc = window.DraftWallTypes;
    const type = WTc?.isCustomWall(wall) ? WTc.wallTypeOf(wall)
      : (WTc?.WALL_TYPES || []).find(t => t.id === wall.wallType);
    return type && type.totalIn <= 4.5 ? 'A-WALL-INT' : 'A-WALL-EXT';
  };

  // ── THE ORDER ────────────────────────────────────────────────────────────
  //
  // Lifted from MODEL.dc.html's `_redrawOverlay`, minus every editor step.
  // The two-pass wall draw is not a stylistic choice and must not be collapsed
  // into one loop: every wall's FILL goes down before any wall's STROKE, so a
  // join reads as one continuous assembly instead of each wall's body being
  // painted over its neighbour's edge.
  // THE TEXT IDS for words that ride a piece with no layer of their own
  // (jb, 25 Nov 2026). Not drawing layers -- nothing is filed on them -- only
  // names a viewport's SHOW LAYERS list can switch off.
  // CABINET TEXT is a kitchen piece's or a vanity's name (A-DIMS-EQUIP,
  // the standards table's size tag for casework); BUILTINS TEXT is every
  // other word a plan writes on its pieces -- tub, toilet, washer, a stair's
  // DN 13R, a beam's or a joist's tag, a pile mark, a shape's label (jb:
  // "put everything else in there").
  const TEXT_IDS = Object.freeze({
    cabinet: 'A-DIMS-EQUIP',
    builtin: 'BUILTIN-TEXT',
  });
  const isCabinet = fixture => {
    const K = window.DraftFixtureKinds;
    if (!K || !K.isKind(fixture?.kind)) return false;
    const kind = K.kindFor(fixture.kind);
    return kind.group === 'KITCHEN' || kind.casework === true;
  };

  const drawPlan = (ctx, toS, env) => {
    const render = R();
    if (!render || !ctx || typeof toS !== 'function') return;

    const levelId = env.levelId;
    const hasLayerViews = Boolean(env.hasLayerViews);
    const viewId = env.viewId === undefined ? null : env.viewId;
    const shows = layerShows(env);
    // A HOLOGRAM'S LAYERS SWITCHED OFF (Movie, 26 Oct: "bring in the suites
    // and turn off most or all of the text and dimension layers"), by layer
    // id. Unlike the view's own list above, an untagged record is asked by
    // the layer it is drawn on (its painter's default), so a suite's AUTO
    // DIMS -- which carry no layer key -- go off with A-DIMS.
    const off = id => Boolean(env.layersOff && id && env.layersOff.has(id));
    const pick = (items, options) => forLevel(items, levelId, viewId, hasLayerViews, options);
    // THE WORDS OF A KIND, OFF ON THEIR OWN (jb, 25 Nov 2026: TEXT on SHOW
    // LAYERS splits into DOOR TEXT, ROOM NAMES, WINDOW TEXT, CABINET TEXT,
    // ANNOTATION TEXT ...). Where the words have no layer of their own --
    // a stair's DN 13R, a beam's tag, a cabinet's name, a shape's label --
    // the piece is drawn as ever with the canvas's lettering stopped, under
    // a text id the viewport's list can name (TEXT_IDS below).
    const muted = (id, draw) => {
      if (!off(id) || !ctx) return draw();
      const own = ['fillText', 'strokeText'].map(k => [k, Object.prototype.hasOwnProperty.call(ctx, k), ctx[k]]);
      ctx.fillText = () => {};
      ctx.strokeText = () => {};
      try { return draw(); } finally {
        own.forEach(([k, had, fn]) => { if (had) ctx[k] = fn; else delete ctx[k]; });
      }
    };

    // Roofs and outlines are whole-level, not per-view: a roof belongs to the
    // level it covers and shows on every drawing of it.
    const floors = pick(env.floors).filter(floor => shows(floor.layer) && !off(floor.layer || 'A-FL'));
    // A SHAPE ON THE NO-DRAFT LAYER NEVER REACHES A SHEET (jb, 6 Nov: "we
    // should have a properties to SHOW or NOT SHOW ... DRAFT or NO DRAFT ...
    // maybe can use the existing layers"). It is the line tool's own
    // never-printing layer, asked here by name rather than through the
    // standards table, because a sheet composes with isPrinting false and
    // the table's print tick does not bind.
    //
    // AN AREA SAVED WITH NO VIEW was drawn on whichever plan was up, and
    // MODEL shows it on all of them (jb, 28 Dec 2026: "the hatch isn't
    // showing on the PDF but was there"). So the FOUNDATION sheet draws it
    // too, beside the walls plan it already fell to -- but not a room's
    // flooring or a suite's outline, which are the walls plan's.
    const areas = viewId !== 'foundation' ? pick(env.shapes)
      : list(env.shapes).filter(shape => shape.levelId === levelId
        && (!hasLayerViews || (shape.view ? shape.view === viewId : !shape.flooring && shape.suite !== true)));
    const shapes = areas.filter(shape => shape.layer !== 'no-draft'
      && shows(shape.layer) && !off(shape.layer || 'SHAPE'));
    const roofs = pick(env.roofs, { views: false }).filter(roof => !off(roof.layer || 'A-ROOF'));
    const walls = pick(env.walls);
    // A JOIST CALLOUT PICKED UP AS A LINE is still a joist callout: it goes
    // off with STRUCTURE / ROOF as the drawn ones do, as well as with its
    // line layer.
    const lines = pick(env.lines).filter(line => shows(line.layer) && !off(line.layer || 'draft')
      && !(line.joist && off('S-BEAM')));
    const dimensions = pick(env.dimensions).filter(dimension => shows(dimension.layer) && !off(dimension.layer || 'A-DIMS'));
    // A STAIR NOTE BELONGS TO THE STAIR WORKSPACE, which is a separate
    // surface with its own painter -- and the exclusion sits ON TOP of the
    // view match rather than inside it, because a level with NO layer views
    // matches every note it holds, stair ones included. Both model pages
    // apply it; this module did not, so stair notes were landing on plan
    // viewports on the sheet.
    const notes = pick(env.notes)
      .filter(note => note.view !== 'stair' && shows(note.layer) && !off(note.layer || 'A-ANNO-NOTE'));

    // A STAGE WITH NO ENV IS SKIPPED, NOT GUESSED. These painters read their
    // colours, their formatters and their host lookups straight off the env --
    // `drawFloor2D` reaches for `env.colors.fill` with no guard at all -- so a
    // caller that cannot honestly supply one would not draw a paler floor, it
    // would throw in the middle of a sheet. A caller says what it can draw by
    // supplying the env for it, and this is where that is honoured.
    // ORDER'S FRONT AND BACK (jb, 27 Dec 2026), as MODEL paints them: a shape
    // or a line sent to the back goes down before the floors, one brought to
    // the front after the walls, stairs and fixtures, under the dimensions,
    // the structure and the notes.
    const inBand = (items, band) => items.filter(item => (item.drawOrder || '') === band);
    const paintShapeBand = band => {
      if (env.shapeEnv) muted(TEXT_IDS.builtin, () => inBand(shapes, band).forEach(shape => { onLayer(ctx, shape.layer || 'SHAPE'); render.drawShape2D(ctx, toS, shape, {}, env.shapeEnv); }));
    };
    paintShapeBand('bottom');
    strokeLines(ctx, toS, inBand(lines, 'bottom'), env);
    if (env.floorEnv) floors.forEach(floor => { onLayer(ctx, floor.layer || 'A-FL'); render.drawFloor2D(ctx, toS, floor, {}, env.floorEnv); });
    paintShapeBand('');
    if (env.roofEnv) roofs.forEach(roof => { onLayer(ctx, roof.layer || 'A-ROOF'); render.drawRoof2D(ctx, toS, roof, {}, env.roofEnv); });
    // THE FLOORING A ROOM TAG LAYS (Movie, 23 Oct), under the walls so their
    // fill stops it at the face, on the finishes layer. Only a shaped tag
    // with its flooring on reaches paper; the painter drops the bare shape
    // on a print. The tags' own pass (the names) stays last.
    const roomShapes = env.roomTagEnv && render.drawRoomShape2D
      ? pick(env.roomTags, { views: false }).filter(tag => (tag.points || []).length >= 3 && shows('A-FL-FLOORING') && !off('A-FL-FLOORING'))
      : [];
    roomShapes.forEach(tag => { onLayer(ctx, 'A-FL-FLOORING'); render.drawRoomShape2D(ctx, toS, tag, {}, env.roomTagEnv); });
    // EVERY WC IN 1 FT TILE (jb, 11 Dec 2026: "can we always place the 1ft
    // white tile in all the WCs" -- "yes also in floor plans please"): the
    // rooms render-2d's wcTileRooms finds, the MODEL plan's and the 3D
    // viewer's rule, on the floor plan where the room tags are. Nothing is
    // saved; a tag laying flooring of its own keeps its room.
    const G2 = typeof window !== 'undefined' ? window.DraftGeometry2D : null;
    if (env.roomTagEnv && env.fixtureEnv && render.wcTileRooms && G2 && G2.roomLoops
      && (viewId == null || viewId === 'plan') && shows('A-FL-FLOORING') && !off('A-FL-FLOORING')) {
      const hosts = Array.isArray(env.fixtureHosts) ? env.fixtureHosts : walls;
      const hostById = new Map(hosts.map(wall => [wall.id, wall]));
      let rooms = [];
      try {
        rooms = render.wcTileRooms({
          walls: hosts.filter(wall => wall && Number(wall.levelId) === Number(levelId)),
          fixtures: list(env.fixtures).filter(fixture => fixture && fixture.levelId === levelId),
          fixtureGeometry: fixture => env.fixtureEnv.fixtureGeometry(fixture, hostById.get(fixture.wallId) || undefined),
          roomLoops: G2.roomLoops,
          tags: pick(env.roomTags, { views: false }),
          shapes: pick(env.shapes),
        });
      } catch (e) { rooms = []; }
      rooms.forEach(room => { onLayer(ctx, 'A-FL-FLOORING'); render.drawRoomShape2D(ctx, toS, room, {}, env.roomTagEnv); });
    }

    // MELDED where a wall ends on another or two cross (geometry-2d's
    // meldPieces) -- the pieces are for the painter only; openings and
    // fixtures below still read the real walls.
    // NO FLOOR LAID BY THE FIXTURES (jb, 27 Nov 2026): a toilet no longer
    // tiles its room on its own; flooring is a room tag's or a shape's, so
    // the drafter can pick it and change or clear it.
    // A PONY WALL (jb, 2 Dec 2026) is not a full-height wall: it joins no
    // corner and is drawn below as a low wall's thin grey outline.
    const ponyWalls = walls.filter(wall => wall && wall.pony)
    const standing = ponyWalls.length ? walls.filter(wall => !(wall && wall.pony)) : walls;
    const melded = env.meldPieces ? env.meldPieces(standing) : standing;
    // Walls set OFF their line join only walls of the same offset (geometry-2d offsetApart).
    const pieces = window.DraftGeometry2D && window.DraftGeometry2D.offsetApart
      ? window.DraftGeometry2D.offsetApart(melded) : melded;
    const joins = env.wallJoins ? env.wallJoins(pieces) : null;
    // ── A MADE WALL TYPE'S SLICES, BY PLAN (jb, 16 Nov 2026) ──────────────
    // FOUNDATION shows a foundation type's FDN slices; BASEMENT its BSMT
    // slices, and draws the foundation walls of one under its own walls.
    const WTs = window.DraftWallTypes;
    const slicePlan = Number(levelId) === 1 && hasLayerViews
      ? (viewId === 'foundation' ? 'fdn' : viewId === 'plan' ? 'bsmt' : null) : null;
    if (env.wallEnv && slicePlan) env = { ...env, wallEnv: { ...env.wallEnv, slicePlan } };
    const fdnUnder = slicePlan === 'bsmt' && WTs?.isUserWallTypeId
      ? list(env.foundationUnder || env.walls).filter(wall => wall.levelId === levelId && wall.view === 'foundation'
        && WTs.isUserWallTypeId(wall.wallType) && WTs.hasSlicesFor(WTs.wallTypeOf(wall), 'bsmt')
        && !off(wallLayer(wall)))
      : [];
    if (fdnUnder.length) {
      const fdnJoins = env.wallJoins ? env.wallJoins(fdnUnder) : null;
      fdnUnder.forEach(wall => { if (off('A-WALL-PATT')) return; onLayer(ctx, 'A-WALL-PATT'); render.drawWallSeg2D(ctx, toS, wall, false, fdnJoins, 'fill', env.wallEnv); });
      fdnUnder.forEach(wall => { onLayer(ctx, wallLayer(wall)); render.drawWallSeg2D(ctx, toS, wall, false, fdnJoins, 'stroke', env.wallEnv); });
    }
    // The fill pass is the wall's hatch -- its own layer, so an engineer can
    // switch the pattern off and keep the wall.
    // A WALL SWITCHED OFF goes with its hatch; the openings and fixtures it
    // hosts still ask their own layers.
    // THE PAD FOOTINGS (jb, 14 Dec 2026), worked out by the caller
    // (layout-plan padGroups, build-house.js's grouping and name). Down
    // before the walls, as MODEL paints them: concrete in the ground, under
    // what stands on it.
    if (Array.isArray(env.padGroups) && env.padGroups.length && env.structureEnv
      && typeof render.drawPadGroup2D === 'function' && shows('S-COL-FOOTING') && !off('S-COL-FOOTING')) {
      onLayer(ctx, 'S-COL-FOOTING');
      muted(TEXT_IDS.builtin, () => env.padGroups.forEach(group => render.drawPadGroup2D(ctx, toS, group,
        { label: group.label || '' }, env.structureEnv)));
    }
    const drawnPieces = pieces.filter(wall => !off(wallLayer(wall)));
    drawnPieces.forEach(wall => { if (off('A-WALL-PATT')) return; onLayer(ctx, 'A-WALL-PATT'); render.drawWallSeg2D(ctx, toS, wall, false, joins, 'fill', env.wallEnv); });
    drawnPieces.forEach(wall => { onLayer(ctx, wallLayer(wall)); render.drawWallSeg2D(ctx, toS, wall, false, joins, 'stroke', env.wallEnv); });
    // THE TRAYS AND VAULTS over the walls (jb, 29 Nov 2026), their tags
    // with the other words a plan writes on its pieces.
    if (env.shapeEnv && (env.ceilingMarks || []).length && render.drawCeilingMarks2D && !off('SHAPE')) {
      muted(TEXT_IDS.builtin, () => { onLayer(ctx, 'SHAPE'); render.drawCeilingMarks2D(ctx, toS, env.ceilingMarks, {}, env.shapeEnv); });
    }
    // BRICK AND STONE OUTSIDE THE WALL (jb, 27 Nov 2026), on the wall's layer.
    if (render.drawFinishVeneer2D && viewId !== 'foundation') {
      const clad = walls.filter(wall => Number(wall.levelId) > 1 && !off(wallLayer(wall)));
      if (clad.length) { onLayer(ctx, wallLayer(clad[0])); render.drawFinishVeneer2D(ctx, toS, clad, env.wallEnv, list(env.fenestrations)); }
    }

    // THE STRIP FOOTING'S OUTLINE (jb, 16 Nov 2026), dashed, worked out by
    // the caller (footing-outline.js through layout-plan) on S-FOOTING.
    if (Array.isArray(env.footingOutline) && env.footingOutline.length && shows('S-FOOTING')
      && !off('S-FOOTING') && window.DraftFootingOutline) {
      onLayer(ctx, 'S-FOOTING');
      window.DraftFootingOutline.drawFootingOutline2D(ctx, toS, env.footingOutline, { ink: '#1d1f20' });
    }
    // THE UNDER-SLAB RIGID INSULATION'S GAP (jb, 22 Dec 2026), dotted.
    if (Array.isArray(env.rigidGap) && env.rigidGap.length && !off('S-FOOTING') && window.DraftFootingOutline?.drawRigidGap2D) {
      onLayer(ctx, 'S-FOOTING');
      window.DraftFootingOutline.drawRigidGap2D(ctx, toS, env.rigidGap, { ink: '#1d1f20' });
    }
    // THE STEPS OF A STEPPED FOUNDATION WALL (jb, 21 Dec 2026), worked out
    // by the caller: the step line and both sides' T/C and B/C drops.
    if (Array.isArray(env.stepMarks) && env.stepMarks.length && window.DraftFootingOutline?.drawStepMarks2D
      && !off('S-FOOTING')) {
      onLayer(ctx, 'S-FOOTING');
      window.DraftFootingOutline.drawStepMarks2D(ctx, toS, env.stepMarks, { ink: '#1d1f20',
        ...(env.labelFont ? { font: env.labelFont } : {}) });
    }
    // THE DOOR BUCKS, over the concrete they are cut from (Movie, 16 Oct):
    // worked out by the caller (door-bucks.js through layout-plan), painted
    // here after the walls so the knock-out lands on the hatch.
    if (Array.isArray(env.doorBucks) && env.doorBucks.length && typeof render.drawDoorBucks2D === 'function') {
      onLayer(ctx, 'A-WALL-EXT');
      render.drawDoorBucks2D(ctx, toS, env.doorBucks, env.buckEnv || {});
    }
    // THE BEAM POCKETS, likewise (jb, 19 Nov 2026; beam-pockets.js through
    // layout-plan): a notch 4" into the concrete, 8" wide, at a beam's end.
    if (Array.isArray(env.beamPockets) && env.beamPockets.length && typeof render.drawBeamPockets2D === 'function') {
      onLayer(ctx, 'S-FDN');
      render.drawBeamPockets2D(ctx, toS, env.beamPockets, env.buckEnv || {});
    }

    // FOUNDATION draws a window as its hole, BASEMENT draws the windows in
    // the foundation walls it shows as whole windows (jb, 2 Dec 2026).
    drawOpenings(ctx, toS, slicePlan ? { ...env, openingEnv: { ...(env.openingEnv || {}), slicePlan } } : env,
      fdnUnder.length ? [...walls, ...fdnUnder] : walls, shows, off);
    // THE WINDOW WELLS outside them (jb, 13 Dec 2026), worked out by the
    // caller (layout-plan windowWells) and painted by MODEL's own painter
    // (window-wells.js paintPlan2D), no W.W. on either; off with the wall
    // they stand against.
    if (Array.isArray(env.windowWells) && env.windowWells.length && window.DraftWindowWells?.paintPlan2D) {
      const o = toS({ x: 0, z: 0 }), e = toS({ x: 1, z: 0 });
      const pxPerFt = Math.hypot(e.x - o.x, e.y - o.y);
      env.windowWells.forEach(build => {
        const wellLayer = build.wall ? wallLayer(build.wall) : 'A-WALL-EXT';
        if (off(wellLayer)) return;
        onLayer(ctx, wellLayer);
        window.DraftWindowWells.paintPlan2D(ctx, toS, build, {
          ink: '#1d1f20', pxPerFt,
        });
      });
    }

    // FIXTURES RIDE THEIR HOST WALL, so the painter is handed the wall as its
    // own argument rather than looking it up. `_redrawOverlay` draws them
    // immediately after the openings and before anything measured, which is
    // the order kept here.
    // A FIXTURE INHERITS ITS WALL'S VISIBILITY and carries no view rule of
    // its own -- level, plus "is the host wall on this drawing", which is the
    // rule both model pages keep. Filtering it by view instead was wrong in
    // BOTH directions at once, measured: a fixture on a drawn wall vanished
    // because its own view said something else, and one on a wall that is not
    // drawn appeared because its view happened to match.
    if (env.fixtureEnv) {
      // `fixtureHosts`: the caller's walls a fixture may stand on, where they
      // are more than the drawn ones (the BASEMENT plan's foundation walls,
      // layout-plan.js). Absent, the drawn walls.
      const wallById = new Map((Array.isArray(env.fixtureHosts) ? env.fixtureHosts : walls).map(wall => [wall.id, wall]));
      const drawn = list(env.fixtures)
        .filter(fixture => fixture.levelId === levelId
          // A FREE PIECE (no wall, `host`) is a FLOOR PLAN piece: not on the
          // FLOOR LAYOUT (jb, 1 Dec 2026), as one on a wall goes by its wall.
          && (wallById.has(fixture.wallId) || (fixture.wallId == null && fixture.host && (!hasLayerViews || viewId == null || viewId === 'plan')))
          && shows(fixture.layer)
          && !off(fixture.layer || 'A-FIXT'));
      drawn.forEach(fixture => muted(isCabinet(fixture) ? TEXT_IDS.cabinet : TEXT_IDS.builtin, () => {
        onLayer(ctx, fixture.layer || 'A-FIXT');
        render.drawFixture2D(ctx, toS, fixture, {}, wallById.get(fixture.wallId) || undefined, env.fixtureEnv);
        // THE UPPERS OVER A KITCHEN PIECE, dashed and lighter (the overhead
        // convention, Movie 16 Oct). Which pieces is the caller's answer.
        if (typeof env.fixtureEnv.hasUppers === 'function' && env.fixtureEnv.hasUppers(fixture)
          && typeof render.drawUpperCabinets2D === 'function') {
          render.drawUpperCabinets2D(ctx, toS, fixture, wallById.get(fixture.wallId) || undefined, env.fixtureEnv);
        }
      }));
      // ONE COUNTER over the pieces under it, and the uppers as one run.
      if (env.fixtureEnv.meldCounters === true && typeof render.drawCounters2D === 'function') {
        onLayer(ctx, 'A-FIXT');
        muted(TEXT_IDS.cabinet, () => render.drawCounters2D(ctx, toS, drawn, env.fixtureEnv));
      }
      // THE SIZE MARKS, as the Model Space draws them (jb, 3 Dec 2026: "put
      // the numbers for the vanities and cabinets and tub etc"). Placement is
      // render-2d's drawFixtureSizeMarks2D, the one MODEL calls. The tub's,
      // shower's and pedestal's marks go with BUILTINS TEXT, a cabinet's or
      // vanity's with CABINET TEXT -- each piece's own words, as above.
      // env.sizeMarks is the caller's: { showFixtures, showCabinets }, absent
      // on a listing, a shell or a hologram.
      if (env.sizeMarks && typeof render.drawFixtureSizeMarks2D === 'function') {
        const metric = env.units === 'metric';
        const FL = window.DraftFenLabels;
        const marks = {
          fixtureGeometry: fixture => env.fixtureEnv.fixtureGeometry(fixture, wallById.get(fixture.wallId) || undefined),
          hasUppers: fixture => typeof env.fixtureEnv.hasUppers === 'function' && env.fixtureEnv.hasUppers(fixture),
          say: ft => (metric && FL && FL.mmTo ? String(FL.mmTo(ft, 5)) : String(Math.round(ft * 12))),
          ink: env.labelColor || '#1d1f20',
          scale: env.inkScale || 1,
          showFixtures: env.sizeMarks.showFixtures !== false,
          showCabinets: env.sizeMarks.showCabinets !== false,
          // WHAT WAS SAID, by level, for the specs (layout-fixtures.spec.js).
          onMark: ({ what, fixture, label }) => said.push({ what, kind: fixture.kind, id: fixture.id, label }),
        };
        const said = [];
        if (typeof window !== 'undefined') (window.__sheetSizeMarks = window.__sheetSizeMarks || {})[levelId] = said;
        ctx.save();
        ctx.font = env.labelFont || "600 9px 'Barlow Condensed', system-ui, sans-serif";
        onLayer(ctx, 'A-DIMS-EQUIP');
        [[TEXT_IDS.cabinet, true], [TEXT_IDS.builtin, false]].forEach(([id, cabinets]) => {
          const pieces = drawn.filter(fixture => isCabinet(fixture) === cabinets);
          if (pieces.length) muted(id, () => render.drawFixtureSizeMarks2D(ctx, toS, { ...marks, fixtures: pieces }));
        });
        ctx.restore();
      }
    }

    // ELECTRIC IS ITS OWN SHEET'S WORTH OF MARKS and electric-symbols.js owns
    // every one of them; this only decides WHICH devices and how big the mark
    // is. The size is measured off the transform rather than assumed, so a
    // symbol tracks zoom exactly -- two world points a known distance apart,
    // which is the old page's own trick.
    if (env.electricEnv && window.DraftElectricSymbols) {
      const symbols = window.DraftElectricSymbols;
      const devices = pick(env.electricDevices).filter(device => shows(device.layer) && !off(device.layer || 'E-POWER'));
      if (devices.length && env.electricDeviceAt) {
        const a = toS({ x: 0, y: 0, z: 0 });
        const b = toS({ x: env.electricEnv.deviceFt || 0.5, y: 0, z: 0 });
        const size = Math.max(3, Math.hypot(b.x - a.x, b.y - a.y));
        devices.forEach(device => {
          const placed = env.electricDeviceAt(device);
          if (!placed) return;
          const at = toS(placed.pt);
          onLayer(ctx, device.layer || 'E-POWER');
          const paint = symbols[env.electricEnv.symbolFor?.(device.kind) || 'wallOutlet']
            || symbols.wallOutlet;
          symbols.drawDevice(ctx, (c, sz) => paint(c, sz), at.x, at.y, size, placed.rotation);
        });
      }
    }

    // PONY / GUARD / HANDRAIL WALLS go on AFTER the stairs, filled with the
    // paper, so the wall covers the stair lines under it (jb, 11 Dec 2026:
    // "just allow the wall to 'cover' the purple so it doesn't show behind
    // where the wall is" -- the landing corners poking into his handrail
    // wall's ends on the 2ND FL sheet). Lines past the wall's ends stay.
    const paintPonyWalls = () => {
      if (!(render.drawPonyWall2D && env.wallEnv)) return;
      const paper = (env.stairEnv && env.stairEnv.paperColor) || env.paperColor || null;
      ponyWalls.filter(wall => !off(wallLayer(wall))).forEach(wall => {
        onLayer(ctx, wallLayer(wall));
        const WT = window.DraftWallTypes;
        let inches = 3.5;
        try { inches = Number(WT && WT.wallTypeOf && WT.wallTypeOf(wall) && WT.wallTypeOf(wall).totalIn) || 3.5; } catch (e) { inches = 3.5; }
        render.drawPonyWall2D(ctx, toS, wall, { thicknessFt: inches / 12, pieces: env.ponyPieces ? env.ponyPieces(wall, levelId) : null,
          grey: env.wallEnv.colors && env.wallEnv.colors.ponyEdge || '#8c8f93', paper });
      });
    };

    // STAIRS PAINT A COLLECTION rather than one item -- render-2d resolves the
    // list off the env it is handed -- so the env arrives WITHOUT its `stairs`
    // and this puts the filtered ones in. The alternative was a caller
    // filtering by level and view for itself, which is the one job this module
    // exists to stop being written twice.
    // THE CALLER MAY HAVE PICKED THEM ALREADY (`stairsShown`, layout-plan):
    // a plan shows the stairs landing on it and the ones under it too
    // (Movie, 16 Oct), which a level filter here could not know about.
    if (env.stairEnv && !off('A-STR')) {
      onLayer(ctx, 'A-STR');
      const shownStairs = Array.isArray(env.stairsShown) ? env.stairsShown : pick(env.stairs, { strict: true });
      muted(TEXT_IDS.builtin, () => render.drawStairs2D(ctx, toS, { ...env.stairEnv, stairs: shownStairs }));
      // EACH FLIGHT'S WIDTH (jb, 4 Dec 2026: "show the widths on each stair
      // (flight)"), as MODEL draws it: a construction sheet's env asks.
      // Words, so the stair's text layer puts them away (plate and all).
      if (env.stairEnv.widthMarks && !off(TEXT_IDS.builtin) && typeof render.drawStairWidthMarks2D === 'function') {
        const roleFor = typeof env.stairEnv.roleFor === 'function' ? env.stairEnv.roleFor : () => 'own';
        render.drawStairWidthMarks2D(ctx, toS, {
          ...env.stairEnv, shown: shownStairs.map(stair => ({ stair, role: roleFor(stair) || 'own' })),
        });
      }
    }
    paintPonyWalls();
    // THE RAILINGS AND THE DECK STAIRS (the full audit, 25 Dec 2026: on
    // MODEL's plans, on no sheet), worked out by the caller (layout-plan) and
    // painted by MODEL's own painters. Off with the stairs.
    if (!off('A-STR')) {
      const k = env.inkScale || 1;
      list(env.railings).forEach(({ railing, standing }) => {
        onLayer(ctx, 'A-STR');
        window.DraftRailings.paintPlan2D(ctx, toS, railing, { standing, ink: '#1d1f20', inkScale: k, list: list(env.railings).map(r => r.railing) });
      });
      list(env.deckStairs).forEach(({ stair, lay }) => {
        onLayer(ctx, 'A-STR');
        window.DraftDeckStairs.paintPlan2D(ctx, toS, stair, lay, {
          mode: viewId === 'floor' ? 'full' : 'thin', ink: '#1d1f20', page: env.paperColor || '#ffffff', inkScale: k,
        });
      });
    }
    if (env.cutMarkEnv) { onLayer(ctx, 'A-SECT-MARK'); render.drawCutMarks2D(ctx, toS, env.cutMarkEnv); }
    if (env.outlineEnv && !off('OUTLINE')) { onLayer(ctx, 'OUTLINE'); render.drawOutlines2D(ctx, toS, env.outlineEnv); }

    strokeLines(ctx, toS, inBand(lines, ''), env);
    paintShapeBand('top');
    strokeLines(ctx, toS, inBand(lines, 'top'), env);

    // DIMENSIONS AND NOTES GO LAST of what this module draws, over the
    // geometry they measure. The model's overlay puts its selection halos
    // above even these, which is an editor step and stays with the editor.
    if (env.dimensionEnv) {
      dimensions.forEach(dimension => { onLayer(ctx, dimension.layer || 'A-DIMS'); render.drawDimension2D(ctx, toS, dimension, {}, env.dimensionEnv); });
    }
    // STRUCTURE GOES OVER THE DRAWING IT HOLDS UP. `_redrawOverlay` puts beams
    // and columns after the room tags and before the stairs, which is late on
    // purpose: a telepost is read against the floor it stands on, so it is
    // drawn last of the things that are not text.
    //
    // THE PAINTERS ARE render-2d.js's AND HAVE BEEN ALL ALONG -- drawBeam2D
    // and drawColumn2D, with a mutation suite on them in
    // proto/render-2d-harness.js. MODEL.html calls them; MODEL.dc.html has a
    // 134-line inline twin and never adopted them. Composing them here is how
    // that twin stops being the only way the old page can draw structure.
    //
    // THE FOOTING IS THE CALLER'S ANSWER, not the painter's -- only a pile
    // changes the drawn shape, a telepost being the default square.
    // THE CANTILEVER OF THE FLOOR ABOVE AND THE ROOF OVERHANG (Movie, 16
    // Oct), dashed and lighter. Worked out by the caller (layout-plan
    // overheadLines); this only paints them, on the exterior wall layer
    // they hang past, before the structure so a beam above reads over them.
    // EACH SEGMENT ASKS ITS OWN LAYER (jb, 25 Nov 2026): the roof overhang
    // is A-ROOF and goes off with STRUCTURE / ROOF; a cantilever is
    // A-WALL-EXT. An untagged segment is the exterior wall, as it was.
    if (Array.isArray(env.overheadLines) && env.overheadLines.length && typeof render.drawOverheadLines2D === 'function') {
      const byLayer = new Map();
      env.overheadLines.forEach(seg => {
        const layer = seg?.layer || 'A-WALL-EXT';
        if (off(layer)) return;
        if (!byLayer.has(layer)) byLayer.set(layer, []);
        byLayer.get(layer).push(seg);
      });
      byLayer.forEach((segs, layer) => {
        onLayer(ctx, layer);
        render.drawOverheadLines2D(ctx, toS, segs, env.overheadEnv || {});
      });
    }
    // THE STAIR OPENING IN THE FLOOR ABOVE, short-dashed (jb, 14 Dec 2026),
    // worked out by the caller (layout-plan openingsAbove) and painted with
    // MODEL's own painter on the stair layer, before the structure so the
    // beam reads over it as it does in MODEL.
    if (Array.isArray(env.openingsAbove) && env.openingsAbove.length && !off('A-STR')
      && typeof render.drawOpeningAbove2D === 'function') {
      onLayer(ctx, 'A-STR');
      env.openingsAbove.forEach(points => render.drawOpeningAbove2D(ctx, toS, points, {}, env.openingAboveEnv || {}));
    }
    if (env.structureEnv) muted(TEXT_IDS.builtin, () => {
      // THE TAG OPPOSITE THE BEAM'S STRING, one per line (render-2d
      // beamTagSides), read off the dimensions this same pass draws.
      const beamsHere = pick(env.beams).filter(beam => !off(beam.layer || 'S-BEAM'));
      const tags = typeof render.beamTagSides === 'function' ? render.beamTagSides(beamsHere, dimensions) : new Map();
      // FLUSH OR DROPPED ON EACH SPAN between its columns (jb, 19 Nov 2026),
      // so the line's own name leaves the word out (spanTags).
      const spanTags = typeof render.drawBeamSpanTags2D === 'function' && typeof render.beamSpans === 'function';
      const postsHere = pick(env.columns);
      beamsHere.forEach(beam => { onLayer(ctx, beam.layer || 'S-BEAM'); render.drawBeam2D(ctx, toS, beam, { tag: tags.get(beam.id), spanTags }, env.structureEnv); });
      if (spanTags && beamsHere.length) {
        onLayer(ctx, 'S-BEAM');
        render.drawBeamSpanTags2D(ctx, toS, render.beamSpans(beamsHere, postsHere), { tags }, env.structureEnv);
      }
      // THE BEAM IN THE FLOOR SYSTEM OVER THIS PLAN (Movie, 16 Oct): dash-dot
      // and lighter, tagged ABOVE. Worked out by the caller (layout-plan
      // beamsAbove); this only paints them.
      const beamsOver = pick(env.beamsAbove).filter(beam => !off(beam.layer || 'S-BEAM'));
      const overTags = typeof render.beamTagSides === 'function' ? render.beamTagSides(beamsOver, dimensions) : new Map();
      beamsOver.forEach(beam => { onLayer(ctx, beam.layer || 'S-BEAM'); render.drawBeam2D(ctx, toS, beam, { above: true, tag: overTags.get(beam.id), spanTags }, env.structureEnv); });
      if (spanTags && beamsOver.length) {
        onLayer(ctx, 'S-BEAM');
        render.drawBeamSpanTags2D(ctx, toS, render.beamSpans(beamsOver, postsHere), { tags: overTags, above: true }, env.structureEnv);
      }
      pick(env.columns).filter(column => !off(column.layer || 'S-COL-FOOTING')).forEach(column => {
        onLayer(ctx, column.layer || 'S-COL-FOOTING');
        render.drawColumn2D(ctx, toS, column, {
          footing: env.columnFooting ? env.columnFooting(column) : null,
        }, env.structureEnv);
      });
      // THE JOIST CALLOUTS: one arrow and its words per floor area and per
      // deck (jb, 25 Nov 2026), the ones the drafter has not picked up as a
      // line of their own (those print with the lines). Worked out by the
      // caller (layout-plan joistCalloutsFor, build-house joistCalloutSeeds);
      // this only paints them, over the beams they span between.
      // THEY GO WITH THE STRUCTURE (jb, 26 Nov 2026): STRUCTURE / ROOF off on
      // a viewport's SHOW LAYERS takes them off with the beams they span.
      if (Array.isArray(env.joistCallouts) && typeof render.drawJoistCallout2D === 'function' && !off('S-BEAM')) {
        env.joistCallouts.forEach(callout => { onLayer(ctx, 'S-BEAM'); render.drawJoistCallout2D(ctx, toS, callout, env.structureEnv, { inkScale: env.inkScale }); });
      }
    });

    if (env.noteEnv) {
      // A note lettered at its real size (DXF text) needs the sheet's feet.
      const o = toS({ x: 0, z: 0 }), one = toS({ x: 1, z: 0 });
      const pxPerFt = Math.hypot(one.x - o.x, one.y - o.y);
      notes.forEach(note => { onLayer(ctx, note.layer || 'A-ANNO-NOTE'); render.drawNoteScreen2D(ctx, toS(note.anchor), toS(note.text), note, { pxPerFt }, env.noteEnv); });
    }

    // ROOM TAGS, last, over what they name (Movie, 1 Oct): the NAME on every
    // plan, and the SIZE under it on a Real Estate plan only -- which line
    // shows is the caller's `areaFor`. Gated by ROOM-IDS-AREA like any layer,
    // which also keeps them to the walls plan on a sheet that names a view.
    if (env.roomTagEnv) {
      // A tag lettered at its real size (TEXT SIZE, jb 11 Nov) needs the
      // sheet's feet, as a sized note does.
      const o = toS({ x: 0, z: 0 }), one = toS({ x: 1, z: 0 });
      const pxPerFt = Math.hypot(one.x - o.x, one.y - o.y);
      pick(env.roomTags, { views: false })
        .filter(tag => shows(tag.layer || 'ROOM-IDS-AREA') && !off(tag.layer || 'ROOM-IDS-AREA'))
        // A NAME TURNED OFF on its panel (jb, 27 Nov 2026) prints nothing;
        // its shape and flooring are their own pass and go on regardless.
        .filter(tag => tag.nameShown !== false)
        .forEach(tag => { onLayer(ctx, tag.layer || 'ROOM-IDS-AREA'); render.drawRoomTag2D(ctx, toS, tag, { pxPerFt }, env.roomTagEnv); });
    }
  };

  // ── OPENINGS, AND THE TWO THINGS WRITTEN BESIDE THEM ─────────────────────
  //
  // The opening itself, then the office's naming ladder (G 8x16 / ED36 / D32 /
  // W 24x36), then the grade-beam cut note. All three are lifted from
  // `_redrawOverlay` unchanged in what they draw.
  //
  // AN OPENING IS FILTERED BY ITS HOST WALL, not by its own level. A wall
  // shared between storeys can put another level's openings on this draw, and
  // the host-wall test is the one that gets that right -- which is also why
  // the label pass looks the outline up per LEVEL rather than once.
  const drawOpenings = (ctx, toS, env, walls, shows, off = () => false) => {
    const render = R();
    if (!env.openingGeometry) return;
    const hostIds = new Set(walls.map(wall => wall.id));
    const openings = list(env.fenestrations)
      .filter(opening => hostIds.has(opening.wallId) && shows(opening.layer)
        && !off(opening.layer || (opening.type === 'door' ? 'A-DOOR' : 'A-GLAZ')));
    if (!openings.length) return;

    const geometryOf = new Map();
    openings.forEach(opening => {
      const geometry = env.openingGeometry(opening);
      if (geometry) geometryOf.set(opening, geometry);
    });

    geometryOf.forEach((geometry, opening) => {
      onLayer(ctx, opening.layer || (opening.type === 'door' ? 'A-DOOR' : 'A-GLAZ'));
      render.drawOpening2D(ctx, toS, opening, { geometry },
        { isPrinting: Boolean(env.isPrinting), ...(env.openingEnv || {}) });
    });

    // ── AND EACH WINDOW SAYS ITS SIZE ────────────────────────────────────
    //
    // Movie, 30 Sep: *"the window tags are eg 36X36 and are on floor plans and
    // elevations centered on the windows"*. The elevation boxes on a sheet
    // have carried them all along -- cut-view.js tags a window wherever it
    // draws one -- and the PLAN box beside them carried nothing, so one sheet
    // gave a builder window sizes off the elevations only.
    //
    // THIS STAGE HAD NEVER RUN. It was gated on `env.showFenLabels`, which
    // nothing in the repo ever passed. The gate is the LAYER now, which is a
    // switch a drafter actually has.
    //
    // THE PLACEMENT IS fen-labels.js's, SHARED WITH THE MODEL SPACE. What
    // stood here was the placement from before 28 Sep: horizontal fillText,
    // the side taken from the glazing's perpendicular -- whose sign is
    // whichever way the wall was drawn, so it landed inside the house as often
    // as out -- and a tag on EVERY opening, doors included. It looked
    // plausible and it was three rulings out of date.
    //
    // env.houseOutline IS THE SHELL GATE TOO. A neighborhood at 1"=40' asks
    // for the building and not the construction document, and layout-plan
    // withholds the outline there for the same reason it withholds dimensions
    // -- so this needs no mode of its own.
    const showWin = shows('A-DIMS-WIN') && !off('A-DIMS-WIN'), showDoor = shows('A-DIMS-DOOR') && !off('A-DIMS-DOOR');
    if (env.houseOutline && (showWin || showDoor)
      && window.DraftFenLabels && window.DraftFenLabels.openingTagLine
      && window.DraftRender2D && window.DraftRender2D.labelAlongLine2D) {
      const FL = window.DraftFenLabels;
      const R = window.DraftRender2D;
      const outlineByLevel = new Map();
      const outlineFor = id => {
        if (!outlineByLevel.has(id)) outlineByLevel.set(id, env.houseOutline(id));
        return outlineByLevel.get(id);
      };
      ctx.save();
      ctx.font = env.labelFont || "600 9px 'Barlow Condensed', system-ui, sans-serif";
      geometryOf.forEach((geometry, opening) => {
        // WINDOWS ON A-DIMS-WIN, DOORS ON A-DIMS-DOOR, each by its own tick
        // (Movie, 1 Oct: "all window/door/equipe sizes on floor plans on
        // construction plans"). A door's garage-ness is its own record's to
        // say, so it is not inferred from the wall here.
        const isWindow = opening.type === 'window';
        if (isWindow ? !showWin : (opening.type !== 'door' || !showDoor)) return;
        const label = FL.fenLabelForOpening(opening, { exteriorWall: isWindow, units: env.units });
        if (!label) return;
        // AND WITH NO OUTLINE, OFF THE WALL AWAY FROM THE LEVEL'S MIDDLE,
        // as MODEL does (fen-labels planTagLine, wallsCentre).
        const line = FL.openingTagLine(opening, geometry, outlineFor(opening.levelId),
          { centre: FL.wallsCentre ? FL.wallsCentre(walls) : null });
        if (!line) return;
        onLayer(ctx, isWindow ? 'A-DIMS-WIN' : 'A-DIMS-DOOR');
        R.labelAlongLine2D(ctx, toS(line.a), toS(line.b), label,
          { offset: 0, color: env.labelColor || '#1d1f20' });
      });
      ctx.restore();
    }

    // THE GRADE-BEAM CUT, on the FOUNDATION drawing only. A door through a
    // poured wall marks the pour cut -- down 12" the width of the door, with
    // the 4" slab pouring over the top of the beam -- and it is a note the
    // site reads, so it belongs on the sheet and not only on the screen.
    if (env.viewId === 'foundation' && env.concreteWallIds) {
      const concrete = env.concreteWallIds();
      ctx.save();
      ctx.fillStyle = env.gradeBeamColor || '#b04050';
      ctx.font = env.labelFont || "600 9px 'Barlow Condensed', system-ui, sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      geometryOf.forEach((geometry, opening) => {
        if (opening.type !== 'door' || !concrete.has(opening.wallId)) return;
        const c = toS(geometry.center);
        onLayer(ctx, 'S-FNDN-NOTE');
        ctx.fillText('CUT GRADE BEAM DN 12" — SLAB POURS OVER', c.x, c.y - 9);
      });
      ctx.restore();
    }
  };

  // Lines carry a bulge, so they are not all straight: the control point comes
  // from the caller because the curve's shape is the page's arithmetic.
  //
  // EACH LINE IN ITS OWN WEIGHT, COLOUR AND STYLE (Movie, 19 Oct: "for the
  // LINE -- it need some PROPERTIES that can change too"), off line-styles.js
  // -- the table the Model Space's painter and the LINE panel read -- so a
  // line printed is the line drawn. `env.inkScale` is print's multiplier on
  // every width, 1 on screen. A line with none of the three set is FINE,
  // solid, in the sheet's line ink: what every line printed as before. A
  // page that does not load the table strokes as it always did.
  const strokeLines = (ctx, toS, lines, env) => {
    if (!lines.length) return;
    const LS = typeof window !== 'undefined' ? window.DraftLineStyles : null;
    const inkScale = env.inkScale || 1;
    ctx.save();
    lines.forEach(seg => {
      // A JOIST CALLOUT the drafter picked up prints as one (jb, 25 Nov 2026).
      const R0 = typeof window !== 'undefined' ? window.DraftRender2D : null;
      if (seg.joist && R0 && R0.drawJoistCallout2D) {
        onLayer(ctx, seg.layer || 'draft');
        R0.drawJoistCallout2D(ctx, toS, { start: seg.start, end: seg.end, text: seg.joist.text, side: seg.joist.side, warn: seg.joist.warn },
          { columnColor: env.lineColor || '#1d1f20' }, { inkScale, color: seg.color || null });
        return;
      }
      const ink = LS ? LS.strokeFor(seg, { inkScale }) : { lineWidth: 1, dash: [], color: null };
      ctx.strokeStyle = ink.color || env.lineColor || '#1d1f20';
      ctx.lineWidth = ink.lineWidth;
      if (ctx.setLineDash) ctx.setLineDash(ink.dash);
      const a = toS(seg.start), b = toS(seg.end);
      onLayer(ctx, seg.layer || 'draft');
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      // A BENT LINE IS A CIRCULAR ARC (jb, 11 Nov), through the same
      // tracer the model screen uses, so the sheet and the DXF (which
      // records ctx.arc as an ARC entity) carry the circle the drafter drew.
      const R = typeof window !== 'undefined' ? window.DraftRender2D : null;
      if (seg.bulge && R && R.traceSegTo2D) {
        R.traceSegTo2D(ctx, toS, seg, { controlPoint: env.lineControlPoint }, b);
      } else if (seg.bulge && env.lineControlPoint) {
        const c = toS(env.lineControlPoint(seg));
        ctx.quadraticCurveTo(c.x, c.y, b.x, b.y);
      } else {
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
      // ARROW ENDS (jb, 16 Nov), the same heads the Model Space draws,
      // scaled with the print's ink.
      if (seg.arrows && R && R.drawLineArrows2D) {
        ctx.fillStyle = ctx.strokeStyle;
        R.drawLineArrows2D(ctx, toS, seg, { inkScale });
      }
    });
    ctx.restore();
  };

  window.DraftPlanComposition = Object.freeze({
    drawPlan,
    TEXT_IDS,
    // Exported for the harness and for a caller that wants the same filtering
    // without the painting -- a sheet that has to FIT a plan needs the points
    // before it can draw them.
    forLevel,
    onView,
  });
})();
}
