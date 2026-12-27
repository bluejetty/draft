// THE CUT VIEW'S ENV -- what cut-view.js has to be handed to draw a section
// or an elevation of a saved drawing.
//
// LIFTED OUT OF LAYOUT.html on 27 Sep, verbatim, because the Real Estate
// Layout became the THIRD page to need it. It was already the second: MODEL
// keeps its own, woven through with editor concerns, and proto/harness-env.js
// keeps a third for the offline engines. A fourth hand copy is the shape every
// one of this repo's module extractions was written against -- plan-composition
// for the plan draw order, shell-bars for the furniture, drawing-format for the
// record -- and the failure is always the same: the copy that drifts is the one
// nobody was measuring.
//
// WHAT IT IS: a bag of FUNCTIONS over one saved drawing. cut-view.js never
// reaches into a drawing; it asks this. So this file is the whole of the
// contract between a page's stored JSON and the painter, and a page that can
// build one can draw every view the app has.
//
// IT NORMALISES ON THE WAY IN and answers the same objects every time it is
// asked -- a painter walks `walls()` thousands of times in one frame, and a
// fresh array per call would be a new identity for every Map this file feeds.
//
// MODEL IS NOT A CALLER YET. Its copy carries the pooled-vertex identity the
// editor needs and untangling that is its own job; the two are held together
// today by tests/write-tier.spec.js and the elevation specs rather than by
// sharing this. Said here so the next reader knows the count is three, not two.
if (!window.DraftCutViewEnv) {
(() => {
  // Once per page: this env is rebuilt on every level change.
  let warnedNoRoofWords = false;
  let warnedNoLayerStandards = false;

  const DEFAULT_FOOTING_WIDTH_IN = 20;
  const ICF_FOOTING_WIDTH_IN = 24;

  // `levels` is format.levels(saved.levels) -- the caller has it already,
  // because it is what drives its own level rail.
  function buildCutViewEnv(saved, levels) {
    // The file's made wall types (CREATE WALL TYPE), so a section cuts them
    // at their own thickness and slices.
    if (saved && window.DraftWallTypes?.adoptDrawing) window.DraftWallTypes.adoptDrawing(saved);
    if (!saved) return null;
    const { normaliseLevelAssembly, levelRole, levelFloorFt, DEFAULT_WALL_TOP_FT }
      = window.DraftLevelAssembly;
    const format = window.DraftDrawingFormat;
    const levelIds = new Set(levels.map(level => level.id));
    const num = value => (Number.isFinite(Number(value)) ? Number(value) : null);
    const point = raw => {
      const x = num(raw?.x), z = num(raw?.z);
      return x === null || z === null ? null : { x, z };
    };
    const walls = (Array.isArray(saved.walls) ? saved.walls : []).map(wall => {
      const start = point(wall?.start), end = point(wall?.end);
      if (!start || !end || !levelIds.has(Number(wall?.levelId))) return null;
      const topHeight = num(wall?.topHeight);
      return {
        id: String(wall?.id || ''),
        start,
        end,
        levelId: Number(wall.levelId),
        view: wall?.view || 'plan',
        ...(wall?.body === 'garage' ? { body: 'garage' } : {}),
        wallType: wall?.wallType,
        // A MADE TYPE (CREATE WALL TYPE) keeps its width too, for a file
        // whose type list is gone, and which way its slices run.
        ...((wall?.wallType === 'custom' || /^wt_/.test(String(wall?.wallType || ''))) && Number(wall?.widthIn) > 0
          ? { widthIn: Number(wall.widthIn) } : {}),
        ...(wall?.sliceFlip === true ? { sliceFlip: true } : {}),
        ...(Number(wall?.offsetFt) ? { offsetFt: Number(wall.offsetFt) } : {}),
        baseHeight: num(wall?.baseHeight) ?? 0,
        // HUNG UNDER A ROOF (`hoodOf`, boneyard-edit.js roofHood): a wall that
        // stands on the storey below's ceiling, with no floor of its own under it.
        // Dropped here, LAYOUT's elevation laid the OVER GARAGE floor band under
        // it, in front of the main wall and over its window (Movie, 9 Oct, on E3:
        // "the lines look like they are effected by the 2nd floor").
        ...(wall?.hoodOf != null ? { hoodOf: String(wall.hoodOf) } : {}),
        // A PIECE OF A STEPPED FOUNDATION WALL (jb, 21 Dec 2026): it bears
        // on its own footing whatever its base (footing-outline.js).
        ...(wall?.fdnStep === true ? { fdnStep: true } : {}),
      ...(wall?.fdnHung === true ? { fdnHung: true } : {}),
        topHeight: topHeight !== null && topHeight > 0 ? topHeight : DEFAULT_WALL_TOP_FT,
        // WHAT THE WALL WEARS, carried through rather than re-validated. The
        // record was normalised by drawing-format.js when the file was opened,
        // and a page that draws no finishes is not affected by their being
        // here -- but the Real Estate Layout draws nothing else, and a wall
        // arriving here stripped of its cladding would be a blank elevation
        // with no error anywhere to say why.
        ...(wall?.finish ? { finish: wall.finish } : {}),
        ...(wall?.finishColor ? { finishColor: wall.finishColor } : {}),
        ...(Array.isArray(wall?.finishBands) && wall.finishBands.length
          ? { finishBands: wall.finishBands } : {}),
        ...(wall?.gableFinish ? { gableFinish: wall.gableFinish } : {}),
        ...(wall?.heelFinish ? { heelFinish: wall.heelFinish } : {}),
        ...(Array.isArray(wall?.finishSpecials) && wall.finishSpecials.length
          ? { finishSpecials: wall.finishSpecials } : {}),
        ...(wall?.sideFinishes ? { sideFinishes: wall.sideFinishes } : {}),
        // AND THE NUMBERED FINISH each area wears, with the colours of the
        // areas that carry their own (jb, 6 Dec 2026, finish-list.js): the 3D
        // EXT FINISH panel's CHANGE FINISH n reads them off the faces.
        ...(wall?.finishNo ? { finishNo: wall.finishNo } : {}),
        ...(wall?.gableFinishNo ? { gableFinishNo: wall.gableFinishNo } : {}),
        ...(wall?.gableColor ? { gableColor: wall.gableColor } : {}),
        ...(wall?.heelFinishNo ? { heelFinishNo: wall.heelFinishNo } : {}),
        ...(wall?.heelColor ? { heelColor: wall.heelColor } : {}),
        ...(wall?.sideFinishNos ? { sideFinishNos: wall.sideFinishNos } : {}),
        ...(wall?.sideColors ? { sideColors: wall.sideColors } : {}),
        // PANEL LAYOUT (jb, 6 Dec 2026): the wall piece's panel rows / shift.
        ...(wall?.panelLayout ? { panelLayout: wall.panelLayout } : {}),
        // WHICH FACE THE LINE IS. cut-view.js's section stands a wall's band
        // half its thickness inside its reference line, so an exterior wall
        // keeps the outline on its exterior face and lines up with the
        // concrete under it. Dropped here, every wall on a LAYOUT section
        // was centred on its line instead -- the framed storey a thickness
        // and a quarter off the foundation it stands on (Movie, 17 Oct: "it
        // should be the EXT of the EXT wall and line up with the GRADE BEAM
        // edge below - all in line with the OUTLINE line").
        ...(wall?.refLine ? { refLine: wall.refLine } : {}),
        // A PONY WALL'S OWN TOP (jb, 2 Dec 2026; pony-walls.js).
        ...(wall?.pony && typeof wall.pony === 'object' ? { pony: { ...wall.pony } } : {}),
      };
    }).filter(Boolean);
    const standingWalls = walls.filter(wall => !wall.pony);
    const ponyWalls = walls.filter(wall => wall.pony);
    // AND THE SUITES' BALCONIES, decks and guards (hologram.js hostBalconies).
    const balconies = (typeof window !== 'undefined' && window.DraftHologram?.hostBalconies?.(saved)) || { floors: [], railings: [] };
    const floors = [...(Array.isArray(saved.floors) ? saved.floors : []), ...balconies.floors].map(floor => {
      const points = (Array.isArray(floor?.points) ? floor.points : []).map(point).filter(Boolean);
      if (points.length < 3 || !levelIds.has(Number(floor?.levelId))) return null;
      return {
        // THE ID TRAVELS. cut-view.js asks `env.floorOpenings(floor.id)` for
        // the stair hole in a floor band, and this record had no id -- so on
        // the sheet every band ran unbroken across its stair while MODEL's
        // showed the opening (found 16 Oct, painting one section through
        // both envs: two band fills there, one here).
        id: String(floor?.id || ''),
        points,
        levelId: Number(floor.levelId),
        view: floor?.view || 'floor',
        garage: floor?.garage === true,
        thickenedEdge: floor?.thickenedEdge === true,
        // A DECK'S BAND IS ITS OWN THICKNESS (cut-view deckBands), so the
        // sheet carries it as the screen does.
        ...(Number(floor?.thickness) > 0 ? { thickness: Number(floor.thickness) } : {}),
        ...(typeof floor?.deck === 'boolean' ? { deck: floor.deck } : {}),
        ...(Number.isFinite(Number(floor?.deckDropIn)) && floor?.deckDropIn != null
          ? { deckDropIn: Number(floor.deckDropIn) } : {}),
          // DECK SKIRT (deck-skirt.js): ON, and the ground under it.
          ...(floor?.deckSkirt === true ? { deckSkirt: true } : {}),
          ...(Number.isFinite(Number(floor?.deckSkirtGradeIn)) && floor?.deckSkirtGradeIn != null
            ? { deckSkirtGradeIn: Number(floor.deckSkirtGradeIn) } : {}),
        // DECK FINISHES (jb, 5 Dec 2026, deck-finishes.js): what the walking
        // surface and the sides are and their colours, kept only when picked.
        ...['deckTop', 'deckTopColor', 'deckSide', 'deckSideColor'].reduce((o, k) => (typeof floor?.[k] === 'string'
          && /^(#[0-9a-f]{6}|composite|vinyl|painted)$/i.test(floor[k]) ? { ...o, [k]: floor[k].toLowerCase() } : o), {}),
      };
    }).filter(Boolean);
    // THE ROOF'S OWN WORDS COME WITH IT. Without these two lists the
    // normaliser drops `roofing` and `gableCorner`, and a page whose subject
    // IS the roofing draws every roof in asphalt with nothing anywhere saying
    // why -- which is exactly how the finish page came up blank on 27 Sep.
    const roofTypes = window.DraftRoofTypes || null;
    const profiles = window.DraftProfileManager || null;
    // The comment above says what this costs; this says it OUT LOUD, where a
    // drafter looking at a roof drawn in the wrong material can find it. A
    // dropped `roofing` reads as data loss, not as a missing script tag.
    if (!warnedNoRoofWords && (!roofTypes || !profiles)) {
      warnedNoRoofWords = true;
      console.warn('cut-view-env: '
        + [!roofTypes && 'roof-types.js', !profiles && 'profile-manager.js']
          .filter(Boolean).join(' and ')
        + ' is not loaded, so a stored roofing or gable-corner choice is dropped '
        + 'on load -- the roof draws as the default and the saved choice is gone.');
    }
    const roofs = format.roofs(saved.roofs, levelIds, {
      roofingIds: roofTypes ? roofTypes.ROOFING_TYPES.map(r => r.id) : null,
      cornerStyles: profiles ? profiles.GABLE_CORNER_STYLES : null,
    });
    // AND THE SUITES' ON THE SHELL'S WALLS (hologram.js hostOpenings, Movie,
    // 18 Oct): a suite placed on the shell hands its windows to the shell
    // wall its own lines up with.
    const hologram = typeof window !== 'undefined' ? window.DraftHologram : null;
    const fenestrations = format.fenestrations([...(Array.isArray(saved.fenestrations) ? saved.fenestrations : []),
      ...(hologram?.hostOpenings ? hologram.hostOpenings(saved) : [])], levelIds);
    const outlines = format.outlines(saved.outlines, levelIds);
    // Columns too: the elevation draws the piles under a grade beam.
    const columns = format.columns
      ? format.columns(saved.columns, levelIds, {}) : (saved.columns || []);
    // And the beams, so a section stands its posts under them.
    let beams = [];
    try { beams = format.beams ? format.beams(saved.beams, levelIds, {}) : (saved.beams || []); } catch (e) { beams = []; }
    if (!Array.isArray(beams)) beams = [];
    const shelves = format.boneyardShelves(saved.boneyardShelves);
    const masters = format.boneyardOutlines(saved.boneyardOutlines, new Set(shelves.map(shelf => shelf.id)));
    const assemblies = saved.levelAssemblies && typeof saved.levelAssemblies === 'object'
      ? saved.levelAssemblies : {};
    // Role-aware since PR #323: OVER GARAGE spans clear on a 19 1/4" joist
    // and ENTRY frames on 2x10s. Reading these levels as plain floors drew
    // this board's sections and elevations off MODEL.dc.html's.
    const levelAssembly = levelId => normaliseLevelAssembly(assemblies[levelId], levelRole(levelId));
    // SITE and ROOF are whole-level contexts and the FOUNDATION bears no floor
    // of its own — the floor-bearing stack is every other level, lowest first.
    const floorLevels = levels
      // CEILING (6, jb 29 Nov 2026) is a plan, not a storey: nothing stacks on it.
      .filter(level => level.id > 0 && level.id !== 1 && level.id !== 6 && level.id !== 7 && level.id !== 8)
      .slice()
      .reverse();
    const levelWallTopFt = (levelId, view = 'plan') => {
      const tops = walls
        .filter(wall => wall.levelId === levelId && wall.view === view)
        .map(wall => wall.topHeight);
      return tops.length ? Math.max(...tops) : DEFAULT_WALL_TOP_FT;
    };
    // Board #346: the last outboard copy of point-to-segment, collapsed onto the
    // shared export. geometry-2d.js is already loaded here (line 16), and this
    // page's env feeds cut-view.js's garageOfWall through edgeOnOutline below —
    // the same contract proto/elevation-harness.js serves, whose identical copy
    // collapsed in PR #353.
    //
    // NO CALLER-LOCAL FALLBACK. The export refuses a segment under 0.01ft
    // (Infinity) where this copy answered distance-to-`a`, and the one caller
    // was measured rather than assumed: edgeOnOutline's onBoundary is a
    // `.some()` across every edge, and a zero-length edge sits exactly on a
    // point its two neighbours already reach, so the Infinity is skipped and a
    // neighbour answers the same number. Checked against a clean square, a
    // duplicated corner, an edge ending on the duplicate, three identical
    // points, and a point only the zero-length edge could match: no flip in any
    // of them. It differs in one shape only — an outline whose edges are ALL
    // degenerate — and there `false` is the better answer, because something
    // that is one point has no boundary for an edge to lie along.
    const distToSeg = (pt, a, b) =>
      window.DraftGeometry2D.pointToSegment(pt, { start: a, end: b }).d;
    const standards = window.DraftStructureStandards.normaliseStructureStandards(
      window.DraftProfileManager?.getActive('standards')?.content?.model?.structureStandards);
    // ── AND THE LAYER TICKS, off the same active profile ──────────────────
    //
    // Movie, 29 Sep: "can we make the window number get layer A-DIMS-FENS so
    // the user can turn them off in ELEVATION views if desired".
    //
    // A window's size tag IS a fenestration dimension -- it is the elevation's
    // way of saying what the plan's opening-centre string says -- so it
    // answers to that layer rather than to a switch of its own. One tick, both
    // drawings, which is the point of the layer being named for what it
    // measures instead of for the sheet it sits on.
    const layerApi = window.DraftLayerStandards;
    if (!warnedNoLayerStandards && !(window.DraftProfileManager && layerApi)) {
      warnedNoLayerStandards = true;
      console.warn('cut-view-env: profile-manager.js is not loaded, so every '
        + 'layer draws regardless of its Visible tick -- window size tags '
        + 'cannot be switched off on any elevation this env draws.');
    }
    const layerTable = window.DraftProfileManager && layerApi
      ? layerApi.normaliseLayerStandards(
        window.DraftProfileManager.getActive('standards')?.content?.model?.layerStandards)
      : null;
    const datum = format.number(saved.elevationDatum, 0) === 100 ? 100 : 0;
    const units = saved.units === 'metric' ? 'metric' : 'imperial';
    const ftIn = feet => window.DraftFormatters.formatArchitecturalInches(feet * 12);
    return {
      // null for a layer the table does not carry, which the painter reads as
      // "draws" -- the same shape plan-composition's layerShows uses, so the
      // plan and the elevation cannot answer differently.
      layerStandard: layerTable ? (id => layerTable[id] || null) : null,
      // The office's Fenestration labels, for the one switch cut-view asks
      // of them: whether a door carries its size on an elevation.
      fenStandards: () => (window.DraftFenLabels && window.DraftProfileManager
        ? window.DraftFenLabels.normaliseFenStandards(
          window.DraftProfileManager.getActive('standards')?.content?.model?.fenestrationStandards)
        : null),
      floorLevels: () => floorLevels,
      topPlates: levelId => window.DraftLevelAssembly.topPlatesOf(levelAssembly(levelId)),
      levelAssembly,
      // ASKS THE MODULE. This spelt the arithmetic out until 7 Sep -- one of
      // four hand copies of `(joistDepthIn + sheathingIn) / 12`, which is
      // exactly what level-assembly.js's own comment warned the inlined form
      // would invite: "reading it at the call site invites someone to forget
      // the sheathing". Three call sites inlined it anyway.
      levelFloorFt: levelId => levelFloorFt(levelAssembly(levelId)),
      levelWallTopFt,
      footingWidthIn: levelId => {
        const assembly = levelAssembly(levelId);
        if (assembly.footingWidthIn) return assembly.footingWidthIn;
        const icf = walls.some(wall => wall.levelId === levelId
          && wall.view === 'foundation'
          && String(wall.wallType || '').startsWith('icf'));
        return icf ? ICF_FOOTING_WIDTH_IN : DEFAULT_FOOTING_WIDTH_IN;
      },
      // The drafter's lines and notes on each elevation, so a sheet prints
      // the view as MODEL shows it (Movie, 5 Oct: "Yes", on the sheets too).
      elevationMarks: (() => {
        const marks = format && format.elevationMarks ? format.elevationMarks(saved.elevationMarks) : [];
        return name => marks.filter(m => m.cut === name);
      })(),
      // A PONY WALL (jb, 2 Dec 2026) is handed apart: its top is the
      // stair's (cut-view.js ponyWallProfiles), never a storey's wall height.
      walls: () => standingWalls,
      ponyWalls: () => ponyWalls,
      roofs: () => roofs,
      // THE TRAYS AND VAULTS on the CEILING plan (jb, 29 Nov 2026), solved
      // once: geometry-2d.js ceilingShapes, read by the sections and 3D.
      ceilings: (() => {
        let solved = null;
        return () => solved || (solved = window.DraftGeometry2D?.ceilingShapes
          ? window.DraftGeometry2D.ceilingShapes(saved, roofs) : []);
      })(),
      floors: () => floors,
      stairs: () => (Array.isArray(saved.stairs) ? saved.stairs : []),
      // THE DECK STAIRS (jb, 30 Nov 2026), read through the format's reader:
      // the elevations, sections and 3D draw them (deck-stairs.js).
      deckStairs: (() => {
        let read = null;
        return () => read || (read = format && format.deckStairs
          ? format.deckStairs(saved.deckStairs, levelIds) : (Array.isArray(saved.deckStairs) ? saved.deckStairs : []));
      })(),
      // THE WINDOW WELLS (jb, 2 Dec 2026), read through the format's reader
      // (window-wells.js).
      windowWells: (() => {
        let read = null;
        return () => read || (read = format && format.windowWells
          ? format.windowWells(saved.windowWells, levelIds) : (Array.isArray(saved.windowWells) ? saved.windowWells : []));
      })(),
      // THE SIGNS (jb, 17 Dec 2026), read through the format's reader
      // (signs.js): the elevations draw them.
      signs: (() => {
        let read = null;
        return () => read || (read = format && format.signs
          ? format.signs(saved.signs, levelIds) : (Array.isArray(saved.signs) ? saved.signs : []));
      })(),
      fixtures: () => (Array.isArray(saved.fixtures) ? saved.fixtures : []),
      // THE RAILINGS (jb, 30 Nov 2026), read through the format's reader.
      railings: (() => {
        let read = null;
        const railingsHere = [...(Array.isArray(saved.railings) ? saved.railings : []), ...balconies.railings];
        return () => read || (read = format && format.railings
          ? format.railings(railingsHere, levelIds, {}) : railingsHere);
      })(),
      // THE ROOM TAGS, for the flooring a shaped tag lays (cut-view.js).
      roomTags: () => (format && format.roomTags
        ? format.roomTags(saved.roomTags, levelIds) : (Array.isArray(saved.roomTags) ? saved.roomTags : [])),
      floorOpenings: floorId => (Array.isArray(saved.surfaceOpenings) ? saved.surfaceOpenings : [])
        .filter(o => o.hostType === 'floor' && String(o.hostId) === String(floorId)),
      columns: () => columns,
      beams: () => beams,
      fenestrations: () => fenestrations,
      // MAIN WINDOWS / MAIN DOORS (drawing-format.js openingLook).
      openingLook: () => (format.openingLook ? format.openingLook(saved.openingLook) : undefined),
      garageOutlines: levelId => outlines.filter(outline =>
        outline.levelId === levelId && outline.garage && outline.points.length >= 3),
      // THE PAINTER'S OWN RULE, not a copy of it. This read the outline and
      // its master and answered 'gradebeam' for everything else -- so a
      // frost-walled garage whose kind PROJECT's table holds (which is where
      // the build writes it) drew no floor on the SECTIONS sheet while MODEL
      // drew the slab (Movie, 16 Oct: "the slab shows in model space but not
      // on the construction plan layout"). See cut-view.js garageFoundationKind.
      garageFoundation: garage => window.DraftCutView.garageFoundationKind(garage, {
        master: masters.find(master => master.id === garage?.masterId) || null,
        sectionRow: rowId => saved.sectionTable?.rows?.[rowId] ?? null,
      }),
      // WHAT KIND OF BUILDING, and PROJECT's section-table row for it: a
      // BILEVEL stands its ENTRY and OVER GARAGE where PROJECT's numbers put
      // them (cut-view.js splitFloorStack), and without these two every sheet
      // would stack them a full storey apart.
      buildType: () => saved.buildType ?? null,
      sectionRow: rowId => saved.sectionTable?.rows?.[rowId] ?? null,
      // How the framing is held down, PROJECT's own pair: a sill or a PT
      // ladder, and the ladder's depth.
      foundationHoldDown: () => ({ attachment: saved.foundationAttachment, ladderIn: saved.foundationLadderIn }),
      edgeOnOutline: (a, b, outline, eps = 0.1) => {
        if (!outline) return false;
        const count = outline.open ? outline.points.length - 1 : outline.points.length;
        const onBoundary = pt => outline.points.some((p, index) => {
          if (index >= count) return false;
          const q = outline.points[(index + 1) % outline.points.length];
          return distToSeg(pt, p, q) <= eps;
        });
        return onBoundary(a) && onBoundary(b)
          && onBoundary({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
      },
      masterPointById: srcId => {
        for (const master of masters) {
          const src = master.points.find(p => p.id === srcId);
          if (src) return src;
        }
        return null;
      },
      gableCornerStyle: () => standards.gableCorner,
      elevLabel: elev => {
        const sign = elev > 0 && !datum ? '+' : '';
        return sign + (units === 'imperial' ? ftIn(elev) : (elev * 0.3048).toFixed(3) + ' m');
      },
      ftIn,
      elevationDatum: () => datum,
      // The size tags read the same switch the level marks do.
      units,
      // DIM STYLE ROUGH / ARCHICAD (jb, 19 Dec 2026), the file's own.
      dimStyle: saved.dimStyle === 'archicad' ? 'archicad' : 'rough',
      // THE FOUNDATION'S RIGID INSULATION (jb, 22 Dec 2026; cut-view.js
      // RIGID_KINDS), read as the painter reads it.
      rigidInsulation: () => (Array.isArray(saved.rigidInsulation) ? saved.rigidInsulation : []),
    };
  }

  window.DraftCutViewEnv = Object.freeze({ buildCutViewEnv });
})();
}
