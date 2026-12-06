// ── THE AREA STAMP (jb, 3 Dec 2026) ──────────────────────────────────────
//
// "make one stamp with 3 items so when the scale changes they stay
// positioned properly": the MAIN FL / 2ND FL / TOTAL AREA figures were three
// ROOM TAGs set side by side. On a sheet the lettering keeps its printed size
// while the gap between tags shrinks with the scale, so at 1/8" they landed
// on top of each other. One stamp with its rows laid out INSIDE it keeps its
// spacing at any scale, on MODEL, the CONSTRUCTION LAYOUT and the REAL ESTATE
// PLAN alike ("same one in both locations").
//
// THE STAMP IS A ROOM TAG carrying `stamp`, so it is placed, picked, moved,
// copied, sized, turned, bordered and printed by everything a tag already
// has. It has no area shape of its own, so it measures nothing and adds
// nothing to any roll-up.
//
//   stamp = {
//     arrange: 'column' | 'row' | 'grid',   (jb: "row of 3 or 4, column of 3
//                                            (or 4) and GRID 2 column 2 row")
//     rows: [{ label, src, levelId?, ref?, text? }],
//   }
//
//   src 'floor'  the level's measured floor area (areas.js, the figure the
//                REAL ESTATE FLOOR AREAS box prints)
//   src 'pick'   a ROOM TAG's or SHAPE's area outline: ref 'roomtag:ID' or
//                'shape:ID' ("allow the user to select the area as usual")
//   src 'typed'  only what was typed ("optionally he can manually enter")
//   src 'total'  the sum of the rows above it ("for Total add it up")
//
// `text`, when typed, wins over what the row measures on every kind: a bare
// number is read in the drawing's units and counts toward a TOTAL; anything
// else prints as typed and counts nothing. Clearing it brings the measured
// figure (or the sum) back.
//
// Pure: drawing in, words out. Each page's roomTagEnv hands render-2d a
// `stampCells` built from this, so MODEL and the sheets print the same rows.
(() => {
  if (window.DraftAreaStamp) return;

  const SQM_PER_SQFT = 0.09290304;

  // ── THE RECORD, as the file keeps it: drawing-format.js owns it, so a
  // load and a paint read one rule.
  const normalise = raw => (window.DraftDrawingFormat?.areaStamp
    ? window.DraftDrawingFormat.areaStamp(raw) : null);

  // ── THE STARTING ROWS: MAIN FL, 2ND FL, TOTAL AREA ──────────────────────
  // "start with default MAIN FL, 2nd FLOOR and TOTAL AREA like in my
  // construction plan" -- each floor row measures its level when the
  // drawing has one by that name (level-assembly's storey names: '3 MAIN
  // FL', '2ND FL' ...), and is left to be picked or typed when it has not.
  const levelNamed = (levels, re) => (Array.isArray(levels) ? levels : [])
    .find(level => re.test(String(level?.name || '').toUpperCase()));
  const floorRow = (label, level) => (level
    ? { label, src: 'floor', levelId: Number(level.id) }
    : { label, src: 'typed' });
  const starting = levels => ({
    arrange: 'column',
    rows: [
      floorRow('MAIN FL', levelNamed(levels, /MAIN/)),
      floorRow('2ND FL', levelNamed(levels, /2ND|SECOND|UPPER/)),
      { label: 'TOTAL AREA', src: 'total' },
    ],
  });
  // + ROW: the next storey up when there is one, a typed row when not.
  const nextRow = (stamp, levels) => {
    const used = new Set(stamp.rows.filter(row => row.src === 'floor').map(row => row.levelId));
    const n = stamp.rows.filter(row => row.src !== 'total').length + 1;
    const ord = n === 1 ? '1ST' : n === 2 ? '2ND' : n === 3 ? '3RD' : `${n}TH`;
    const level = levelNamed(levels.filter(l => !used.has(Number(l.id))), new RegExp(`${ord} FL`));
    return floorRow(`${ord} FL`, level);
  };

  // ── WHAT EACH ROW MEASURES ─────────────────────────────────────────────
  const list = value => (Array.isArray(value) ? value : []);
  const loopArea = points => {
    const F = window.DraftDrawingFormat;
    const G = window.DraftGeometry2D;
    if (G?.loopHasArcs?.(points) && G.loopAreaSqFt) return G.loopAreaSqFt(points);
    if (window.DraftAreas?.polygonArea) return window.DraftAreas.polygonArea(points);
    return F?.loopAreaSqFt ? F.loopAreaSqFt(points) : 0;
  };
  // A LEVEL'S FLOOR AREA, measured as the REAL ESTATE FLOOR AREAS box
  // measures it: its floors less the holes cut in them, the garage kept out,
  // its outline when no floor is drawn. Null when there is neither.
  const isDeck = (floor, drawing) => {
    const G = window.DraftGeometry2D;
    if (floor.deck === true) return true;
    return !!(G?.isDeckFloor && G.isDeckFloor(floor, list(drawing?.walls)));
  };
  const levelSqFt = (drawing, levelId) => {
    const A = window.DraftAreas;
    if (!A?.computeAreas || !drawing) return null;
    const floors = list(drawing.floors).filter(f => f && Array.isArray(f.points) && !isDeck(f, drawing));
    const whole = A.fullAreaLevelIds ? A.fullAreaLevelIds(list(drawing.levels), floors) : [];
    const report = A.computeAreas({
      levels: [{ id: levelId, name: '' }],
      // THE MAIN FLOOR KEEPS ITS STAIR HOLE in its figure, the floors above
      // do not (jb, 5 Dec 2026, the real estate rule).
      // and a basement keeps its whole floor too (jb, 6 Dec 2026).
      keepOpeningsOn: whole,
      // NO DECKS (jb, 4 Dec 2026: "make sure they don't get counted"): a
      // floor the drafter typed DECK, or an untyped one standing out past
      // the walls, is not floor area (geometry-2d isDeckFloor, the rule the
      // FLOOR panel's TYPE and the elevations use).
      floors: floors
        .map(f => ({ id: f.id, levelId: Number(f.levelId), points: f.points, garage: f.garage === true })),
      openings: list(drawing.surfaceOpenings)
        .filter(o => o && o.hostType === 'floor' && Array.isArray(o.points))
        .map(o => ({ hostId: o.hostId, points: o.points })),
      outlines: list(drawing.outlines).filter(o => o && Array.isArray(o.points))
        .map(o => ({ levelId: Number(o.levelId), points: o.points, site: o.site === true })),
      roomTags: [],
      basementLevelId: null,
    });
    const row = report.levels[0];
    return row && row.netSqFt !== null ? row.netSqFt : null;
  };
  // THE AREAS A ROW CAN PICK: every room tag with an outline (a stamp has
  // none) and every shape of three corners or more, by name and level.
  const pickable = drawing => {
    const levelName = id => (list(drawing?.levels).find(l => Number(l.id) === Number(id))?.name || '');
    const out = [];
    list(drawing?.roomTags).forEach(tag => {
      if (!tag || tag.stamp || !Array.isArray(tag.points) || tag.points.length < 3) return;
      out.push({ ref: `roomtag:${tag.id}`, name: String(tag.name || 'ROOM TAG'), level: levelName(tag.levelId),
        sqFt: loopArea(tag.points) });
    });
    list(drawing?.shapes).forEach(shape => {
      if (!shape || !Array.isArray(shape.points) || shape.points.length < 3) return;
      out.push({ ref: `shape:${shape.id}`, name: String(shape.label || (shape.suite ? 'SUITE' : 'SHAPE')),
        level: levelName(shape.levelId), sqFt: loopArea(shape.points) });
    });
    return out;
  };
  const pickedSqFt = (drawing, ref) => {
    const hit = pickable(drawing).find(item => item.ref === ref);
    return hit && hit.sqFt > 0 ? hit.sqFt : null;
  };

  // A TYPED FIGURE: a bare number (commas allowed, "SQ FT" / "SF" / "M2"
  // tolerated after it) is an area in the drawing's units; anything else is
  // words, printed as typed.
  const typedNumber = text => {
    const m = /^\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*(?:SQ\.?\s*FT\.?|SQFT|SF|FT2|M2|M²|SQ\.?\s*M)?\s*$/i.exec(String(text || ''));
    if (!m) return null;
    const n = Number(m[1].replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  };

  // ── THE CELLS A PAINTER DRAWS ──────────────────────────────────────────
  // [{ label, value, total }] in the stamp's order. `areaLabel(sqFt)` is the
  // page's own unit wording, so a metric drawing prints m².
  const cells = (tag, drawing, opts = {}) => {
    const stamp = normalise(tag?.stamp);
    if (!stamp) return [];
    const metric = opts.metric === true;
    const label = opts.areaLabel || (sqFt => `${Math.round(sqFt).toLocaleString('en-US')} SQ FT`);
    let running = 0;
    return stamp.rows.map(row => {
      let sqFt = null, value = '';
      const typed = row.text || '';
      if (typed) {
        const n = typedNumber(typed);
        if (n !== null) { sqFt = metric ? n / SQM_PER_SQFT : n; value = label(sqFt); } else value = typed;
      } else if (row.src === 'floor' && row.levelId != null) {
        sqFt = levelSqFt(drawing, row.levelId);
      } else if (row.src === 'pick' && row.ref) {
        sqFt = pickedSqFt(drawing, row.ref);
      } else if (row.src === 'total') {
        sqFt = running;
      }
      if (!value) value = sqFt !== null && sqFt > 0 ? label(sqFt) : '—';
      if (row.src !== 'total' && sqFt !== null) running += sqFt;
      return { label: row.label, value, total: row.src === 'total' };
    });
  };

  window.DraftAreaStamp = Object.freeze({
    normalise, starting, nextRow, cells, pickable, levelSqFt, typedNumber,
  });
})();
