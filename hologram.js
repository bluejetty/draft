// HOLOGRAMS: ANOTHER .draft SHOWN UNDER THIS ONE, AND WHAT COMES OUT OF IT.
//
// Movie, 8 Oct: "allow users to bring DRAFT 'HOLOGRAM' into another file" --
// the existing house on a lot getting a new house or an addition -- and
// then DEMO: "the hologram will stay, but just parts will be 'removed' from
// the new 'hologram' the DEMO parts, and then the user can REDRAW the new
// stuff in that location".
//
// SHARED, because it is drawn in more than one place. It lived in MODEL.html
// for its first three PRs; the LAYOUT sheets (hologram PR 4) are the second
// caller, and a second copy of "what does the existing plan leave out" is
// the drift this repo keeps paying for. The record itself -- the copy, the
// placement, the DEMO lists -- is drawing-format.js's; this file is what is
// DRAWN from it.
//
// It reads its neighbours off `window` when called, like every other shared
// module here: DraftLayoutPlan (the whole-drawing painter), DraftDrawingFormat
// (the placement), DraftGeometry2D, DraftWallTypes, DraftFixtureGeometry.
(() => {
  const BLUE = 'rgb(82,151,218)';
  const PALE = 'rgb(186,214,242)';
  const ALPHA = 0.75;
  const VIEWS = new Set(['plan', 'floor', 'foundation']);
  // ONE COLOUR PER FILE (Movie, 20 Oct: "i'd like a different color for each
  // new 'HOLOGRAM'" -- "1 per file (and 1 color per file)"). The blue first,
  // so a drawing with one file looks as it always did; each pair is the ink a
  // line turns and the pale a wall's body turns (see PAINTING below). A copy
  // is the same file, so it is the same colour. Shown on a blue HOLOGRAM; a
  // SUITE draws in the drawing's own inks.
  const COLOURS = Object.freeze([
    Object.freeze({ ink: BLUE, pale: PALE }),
    Object.freeze({ ink: 'rgb(222,140,60)', pale: 'rgb(244,214,184)' }),
    Object.freeze({ ink: 'rgb(84,178,104)', pale: 'rgb(196,232,204)' }),
    Object.freeze({ ink: 'rgb(186,96,196)', pale: 'rgb(232,204,238)' }),
    Object.freeze({ ink: 'rgb(206,182,48)', pale: 'rgb(240,232,184)' }),
    Object.freeze({ ink: 'rgb(56,176,176)', pale: 'rgb(188,232,232)' }),
    Object.freeze({ ink: 'rgb(214,92,92)', pale: 'rgb(242,200,200)' }),
  ]);
  // A FILE IS ITS NAME: the copies are named for the file they came from,
  // which is what REFRESH already reads as one block.
  const fileOf = holo => String(holo?.name || holo?.id || '');
  // ── A HOLOGRAM'S LAYERS (Movie, 26 Oct) ────────────────────────────────
  //
  // "in the hologram area can we have a LAYERS area where the user can turn
  // on and off different layers in the holograms ... the SAME like the TB,
  // but you can also check a box to delink it from the main LAYER SET and set
  // up a 'special set' for a particual 'SUITE/SHELF/TYPE COLOR' or also ...
  // 1 specific suite" -- "basically i'd like to bring in the suites and turn
  // off most or all of the text and dimension layers". Then, of the two
  // lists offered: "try option A ... can we make option B a more advanced
  // option they can turn on and off?"
  //
  // FIVE GROUPS (A), each a handful of the drafting layers; ADVANCED (B) is
  // every layer by its own name. Both write one thing, the layers OFF, and
  // the plan painter (plan-composition) skips what is on it. A hologram
  // never drew its dimension strings or its notes (layout-plan: they are the
  // OTHER drawing's annotation), so there is no switch for them: TEXT is the
  // words a suite does carry -- room names, door and window marks, fixture
  // marks, area labels -- and `HOLO-TEXT` takes every one of them at once.
  const WORDS = 'HOLO-TEXT';
  const LAYER_GROUPS = Object.freeze([
    Object.freeze({ id: 'walls', label: 'WALLS', layers: Object.freeze(['A-WALL-EXT', 'A-WALL-INT', 'A-WALL-PATT']) }),
    Object.freeze({ id: 'openings', label: 'DOORS & WINDOWS', layers: Object.freeze(['A-DOOR', 'A-GLAZ']) }),
    Object.freeze({ id: 'fixtures', label: 'FIXTURES / CABINETS', layers: Object.freeze(['A-FIXT', 'E-POWER']) }),
    Object.freeze({ id: 'flooring', label: 'FLOORING / AREAS', layers: Object.freeze(['A-FL', 'A-FL-DECK', 'A-FL-FLOORING', 'SHAPE']) }),
    Object.freeze({ id: 'text', label: 'TEXT & ROOM NAMES', layers: Object.freeze([WORDS, 'ROOM-IDS-AREA', 'A-DIMS-WIN', 'A-DIMS-DOOR']) }),
  ]);
  // THE ONE-PRESS SET: every word off, the drawing on.
  const TEXT_OFF = LAYER_GROUPS.find(g => g.id === 'text').layers;
  // NO WORDS AT ALL on a hologram drawn with HOLO-TEXT off: the painters
  // write room names, fixture and door marks deep inside, so the context
  // they write through simply writes nothing for the length of its pass.
  const withoutWords = (ctx, off, draw) => {
    if (!off || !off.has(WORDS)) return draw();
    ctx.fillText = () => {};
    ctx.strokeText = () => {};
    try { return draw(); } finally { delete ctx.fillText; delete ctx.strokeText; }
  };
  // `env.noWords` (a MODEL rail seat, 82 px across): the hologram's own set
  // plus every word, the way the seat writes none of the drawing's own.
  // AND THE SHEET VIEWPORT'S OWN LAYERS OFF (`env.viewportLayersOff`, jb 25
  // Nov 2026: SHOW LAYERS on a holograms-only plan switched nothing off,
  // because each hologram wore only its own set). Added to the hologram's.
  const wordless = (off, env) => {
    let set = off;
    const sheet = env && env.viewportLayersOff;
    if (sheet && sheet.size) set = new Set([...(set || []), ...sheet]);
    if (env && env.noWords) set = new Set([...(set || []), ...TEXT_OFF]);
    return set;
  };
  // A SUITE AT ITS WALLS (`env.suites` 'walls', the SUITES switch by the
  // shelves on MODEL): walls, doors and windows; no fixtures, tile or words.
  const WALLS_ALONE = Object.freeze([...new Set([...LAYER_GROUPS.find(g => g.id === 'fixtures').layers, 'A-FL-FLOORING', ...TEXT_OFF])]);
  const cleanOff = raw => [...new Set((Array.isArray(raw) ? raw : []).map(v => String(v ?? '').trim()).filter(Boolean))];
  // WHICH SET A HOLOGRAM WEARS: its own (THIS ONE ONLY), else its file's
  // (THIS TYPE ONLY), else the drawing's main set. `{ off, from }`, `from`
  // being 'copy', 'type' or 'main'.
  const layerSetFor = (holo, saved) => {
    if (holo?.layersOwn === true) return { off: cleanOff(holo.layersOff), from: 'copy' };
    const sets = saved?.hologramLayers || {};
    const file = sets.files && Object.prototype.hasOwnProperty.call(sets.files, fileOf(holo)) ? sets.files[fileOf(holo)] : null;
    if (file) return { off: cleanOff(file), from: 'type' };
    return { off: cleanOff(sets.off), from: 'main' };
  };
  const layersOffFor = (holo, saved) => {
    const { off } = layerSetFor(holo, saved);
    return off.length ? new Set(off) : null;
  };
  // Its colour: the one any of its copies was given when it came in, else
  // its place among the drawing's files, in the order they first appear.
  const colourIndex = (holo, saved) => {
    const all = Array.isArray(saved?.holograms) ? saved.holograms : [];
    const key = fileOf(holo);
    const given = [holo, ...all.filter(h => fileOf(h) === key)]
      .find(h => Number.isInteger(h?.colour) && h.colour >= 0);
    if (given) return given.colour % COLOURS.length;
    const files = [];
    all.forEach(h => { const k = fileOf(h); if (!files.includes(k)) files.push(k); });
    return Math.max(0, files.indexOf(key)) % COLOURS.length;
  };
  const colourOf = (holo, saved) => COLOURS[colourIndex(holo, saved)];
  // The colour a file coming in takes: the first no file here has.
  const nextColour = saved => {
    const taken = new Set((Array.isArray(saved?.holograms) ? saved.holograms : []).map(h => colourIndex(h, saved)));
    for (let i = 0; i < COLOURS.length; i += 1) if (!taken.has(i)) return i;
    return taken.size % COLOURS.length;
  };

  // The drawing of a level a hologram shows under a given one: the same view
  // where it has one, the PLAN for any other (electrical, stair), and the
  // roof or site as itself.
  const planViewFor = viewId => (VIEWS.has(viewId) ? viewId : (viewId == null ? null : 'plan'));

  // ── WHAT IS EXISTING AND WHAT IS COMING OUT ───────────────────────────────
  //
  // A WALL COMING OUT TAKES ITS DOORS, WINDOWS AND FIXTURES WITH IT, so a
  // drafter demolishing a wall does not have to find each thing on it.
  //
  // PART OF A WALL (hologram PR 3): a wall with pieces cut out of it stands
  // in the existing plan as the runs either side of them, each its own
  // wall, and what sat in a piece -- a window where the addition opens up
  // -- comes out with the piece. What sat on a run moves onto that run.
  const wallRunsOutside = (wall, pieces) => {
    const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
    const cuts = pieces.map(p => [Math.max(0, p.from), Math.min(len, p.to)])
      .filter(([a, b]) => b > a).sort((m, n) => m[0] - n[0]);
    const runs = [];
    let at = 0;
    cuts.forEach(([a, b]) => { if (a > at + 1e-6) runs.push([at, a]); at = Math.max(at, b); });
    if (len > at + 1e-6) runs.push([at, len]);
    return { len, runs, cuts };
  };
  const wallAlong = (wall, len, d) => ({
    x: wall.start.x + (wall.end.x - wall.start.x) * d / len,
    y: wall.start.y || 0,
    z: wall.start.z + (wall.end.z - wall.start.z) * d / len,
  });
  // ── WHICH FLOOR OF THE SHELL (Movie, 18 Oct: "we might want the same suite
  // on different floors" -- "make the ability to copy the suite floor to
  // floor easily and match up") ─────────────────────────────────────────
  //
  // `levelMap` is the suite's own levels to this drawing's: { 3: 5 } puts a
  // suite drawn on MAIN FL onto 2ND FL, and a two-storey suite's both floors
  // go up together ({ 3: 5, 5: 9 }). Absent, every level is its own id, as a
  // hologram has always been. A level mapped to nothing is not shown. What
  // every painter reads, so plan, elevation, the shell's windows and the
  // snap all move with it.
  // KEPT, as is `parts` below: both are asked for every suite many times a
  // paint, and a file's records are never changed in place (REFRESH puts a new
  // file in), so the same file cut the same way is the same answer.
  const movedKept = new WeakMap();
  const levelsMoved = holo => {
    const source = holo?.source || {};
    const map = holo?.levelMap;
    if (!map || typeof map !== 'object' || !Object.keys(map).length) return source;
    const key = JSON.stringify(map);
    if (!movedKept.has(source)) movedKept.set(source, new Map());
    const kept = movedKept.get(source);
    if (!kept.has(key)) kept.set(key, levelsMovedFresh(source, map));
    return kept.get(key);
  };
  const levelsMovedFresh = (source, map) => {
    const to = id => (Object.prototype.hasOwnProperty.call(map, String(id)) ? map[String(id)] : id);
    const out = { ...source };
    Object.keys(source).forEach(key => {
      const list = source[key];
      if (key === 'levels' || !Array.isArray(list)) return;
      if (!list.some(item => item && typeof item === 'object' && 'levelId' in item)) return;
      out[key] = list.map(item => {
        if (!item || typeof item !== 'object' || !('levelId' in item)) return item;
        const levelId = to(item.levelId);
        return levelId == null ? null : { ...item, levelId };
      }).filter(Boolean);
    });
    return out;
  };

  const partsKept = new WeakMap();
  const parts = holo => {
    const source = levelsMoved(holo);
    const key = holo.demo ? JSON.stringify(holo.demo) : '';
    const kept = partsKept.get(source);
    if (kept && kept.key === key) return kept.out;
    const out = partsFresh(holo, source);
    partsKept.set(source, { key, out });
    return out;
  };
  const partsFresh = (holo, source) => {
    const marked = kind => new Set(holo.demo?.[kind] || []);
    const walls = marked('walls');
    const fens = marked('fenestrations');
    const fixes = marked('fixtures');
    const list = key => (Array.isArray(source[key]) ? source[key] : []);
    const piecesOn = new Map();
    (holo.demo?.pieces || []).forEach(piece => {
      if (walls.has(piece.wallId)) return;            // the whole wall is out already
      if (!piecesOn.has(piece.wallId)) piecesOn.set(piece.wallId, []);
      piecesOn.get(piece.wallId).push(piece);
    });
    // Each cut wall: its runs as walls of their own, and the pieces.
    const split = new Map();
    list('walls').forEach(wall => {
      const pieces = piecesOn.get(wall.id);
      if (!pieces) return;
      const { len, runs, cuts } = wallRunsOutside(wall, pieces);
      if (!(len > 0)) return;
      split.set(wall.id, {
        len, cuts,
        runs: runs.map(([a, b], i) => ({ from: a, wall: { ...wall, id: `${wall.id}~${i + 1}`,
          start: wallAlong(wall, len, a), end: wallAlong(wall, len, b) } })),
        pieces: cuts.map(([a, b]) => ({ ...wall, start: wallAlong(wall, len, a), end: wallAlong(wall, len, b) })),
      });
    });
    // Something ON a wall: out with the wall, out with a piece it touches,
    // or moved onto the run it sits on.
    const placed = (item, halfFt) => {
      if (walls.has(item?.wallId)) return null;
      const cut = split.get(item?.wallId);
      if (!cut) return item;
      const centre = Number(item.offset) || 0;
      const lo = centre - halfFt, hi = centre + halfFt;
      // Only what fits wholly on one run stays; touching a piece, it goes.
      const run = cut.runs.find(r => lo >= r.from - 1e-6
        && hi <= r.from + Math.hypot(r.wall.end.x - r.wall.start.x, r.wall.end.z - r.wall.start.z) + 1e-6);
      return run ? { ...item, wallId: run.wall.id, offset: centre - run.from } : null;
    };
    const keepFen = list('fenestrations').map(f => (fens.has(f.id) ? null : placed(f, (Number(f.width) || 0) / 2)));
    const keepFix = list('fixtures').map(f => (fixes.has(f.id) ? null : placed(f, 0)));
    return {
      existing: {
        ...source,
        walls: list('walls').flatMap(wall => (walls.has(wall.id) ? []
          : split.has(wall.id) ? split.get(wall.id).runs.map(run => run.wall) : [wall])),
        fenestrations: keepFen.filter(Boolean),
        fixtures: keepFix.filter(Boolean),
      },
      demo: {
        walls: list('walls').filter(wall => walls.has(wall.id))
          .concat([...split.values()].flatMap(cut => cut.pieces)),
        fenestrations: list('fenestrations').filter((f, i) => !keepFen[i]),
        fixtures: list('fixtures').filter((f, i) => !keepFix[i]),
      },
    };
  };

  // ── OUTLINES, IN THE HOLOGRAM'S OWN FEET ──────────────────────────────────
  const wallThicknessFt = wall => {
    if (window.DraftWallTypes.isCustomWall(wall)) return window.DraftWallTypes.wallThicknessFt(wall);
    const types = window.DraftWallTypes.WALL_TYPES;
    return ((types.find(type => type.id === (wall?.wallType || 'stud_2x6')) || types[1]).totalIn / 12);
  };
  // The four corners of a wall's body, off its stored line and refLine.
  const wallCorners = wall => {
    const G = window.DraftGeometry2D;
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    if (!(len > 0)) return null;
    const nx = -dz / len, nz = dx / len;
    const { startOff, endOff } = G.wallFaceOffsets(wall, wallThicknessFt(wall));
    const at = (p, off) => ({ x: p.x + nx * off, z: p.z + nz * off });
    return [at(wall.start, startOff), at(wall.end, startOff), at(wall.end, endOff), at(wall.start, endOff)];
  };
  // ── A SUITE: NORMAL COLOURS, AND ITS WINDOWS IN THE SHELL'S WALL ─────────
  //
  // Movie, 18 Oct, building the SHELL and saving each SUITE as its own .draft:
  // "can we have an option where it is shaded the normal colors but NOT
  // editable from the 'SHELL BUILDING' file except to MOVE, COPY or FLIP etc"
  // -- and "CUT THE HOLES for the WINDOWS in the SUITES in the proper
  // locations on the SHELL ... all the FENSTRATIONS from the SUITE exterior
  // wall will 'OVERRIDE' the SOLID SHELL wall", "as long as it will look
  // normal without having the 2 walls overlapping".
  //
  // SO A SUITE WALL WHOSE BOTH FACES LINE UP WITH A SHELL WALL'S, lying
  // wholly along it, is the shell's wall: the suite's copy is not drawn, and
  // its doors and windows are handed to the shell wall at the same spot.
  // The shell wall stays the one real wall -- its type, its siding. Where a
  // shell opening and a suite opening land on the same stretch, BOTH are
  // drawn and the clash is reported ("Show both + warn").
  const isSuite = holo => holo?.mode === 'suite';
  // ── A SHELL IS A WHOLE BUILDING IN THE NORMAL COLOURS (jb, 27 Dec 2026,
  // the compiled plan of PHASE 1 and PHASE 2: "maybe we should add a second
  // type called SHELLS") ────────────────────────────────────────────────────
  //
  // A SUITE wears the normal colours but takes this drawing's heights and has
  // no foundation of its own; a HOLOGRAM keeps its own heights and foundation
  // but is tinted as existing work. A compiled plan wants the one thing
  // neither was: the hologram's heights and hole in the ground, in the
  // drawing's own inks. Its suites come with it (drawn()), as they always did.
  const isShell = holo => holo?.mode === 'shell';
  const FACE_TOL_FT = 0.02;        // a quarter inch: faces "line up"
  // AND A FOOT AT THE ENDS (Movie, 20 Oct: "if i go past the corner a bit it
  // doesn't allow to switch the windows, can we allow it to change the
  // windows even if its up to 1ft off (not alligned) at the sides"). The faces
  // must still line up to the quarter inch; along the shell wall, the suite's
  // wall may run up to a foot past either end of it.
  const SIDE_TOL_FT = 1;
  const wallFrame = wall => {
    const G = window.DraftGeometry2D;
    if (!wall?.start || !wall?.end) return null;
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    if (!(len > 1e-6)) return null;
    const u = { x: dx / len, z: dz / len }, n = { x: -u.z, z: u.x };
    const { startOff, endOff } = G.wallFaceOffsets(wall, wallThicknessFt(wall));
    return { wall, s: wall.start, u, n, len, faces: [startOff, endOff] };
  };
  const dot = (a, b) => a.x * b.x + a.z * b.z;
  // How far the suite wall's faces sit from the host's, across the host: the
  // two gaps, low face to low face and high to high.
  const faceGaps = (sf, hf) => {
    const across = dot({ x: sf.s.x - hf.s.x, z: sf.s.z - hf.s.z }, hf.n);
    const turn = dot(sf.n, hf.n);
    const S = sf.faces.map(o => across + o * turn).sort((a, b) => a - b);
    const Hs = hf.faces.slice().sort((a, b) => a - b);
    return [Hs[0] - S[0], Hs[1] - S[1]];
  };
  const parallel = (sf, hf) => Math.abs(sf.u.x * hf.u.z - sf.u.z * hf.u.x) < 1e-4;
  // Where the suite wall runs along the host, in feet from the host's start.
  const alongHost = (sf, hf) => {
    const a = dot({ x: sf.s.x - hf.s.x, z: sf.s.z - hf.s.z }, hf.u);
    const dir = dot(sf.u, hf.u) >= 0 ? 1 : -1;
    return { a, dir, lo: Math.min(a, a + dir * sf.len), hi: Math.max(a, a + dir * sf.len) };
  };
  // ── PART OF A WALL ON THE SHELL'S (jb, 24 Dec 2026) ─────────────────────
  //
  // His care room runs past the end of the shell's outside wall, its washroom
  // in the part that is not on it: "the window isn't going into the EXT wall -
  // can we allow the window to punch a hole in the wall if it is in
  // appropriate location even if another part of the wall isn't". A wall whose
  // faces line up is the shell's for the stretch the two share, with the doors
  // and windows wholly in that stretch; the rest stays the suite's own wall.
  // An opening across the end of the stretch stays whole on the suite's part.
  // `covers`: { host, lo, hi, openings }; `runs`: what is left, in feet from
  // the suite wall's start. Null when under a foot is shared.
  const partOnShell = (sf, hosts, openings) => {
    const covers = hosts.filter(h => h.wall.levelId === sf.wall.levelId && parallel(sf, h)
      && faceGaps(sf, h).every(g => Math.abs(g) < FACE_TOL_FT)).map(host => {
      const { a, dir } = alongHost(sf, host);
      const ends = [-a * dir, (host.len - a) * dir].sort((p, q) => p - q);
      return { host, lo: Math.max(0, ends[0]), hi: Math.min(sf.len, ends[1]) };
    }).filter(c => c.hi - c.lo > SIDE_TOL_FT).sort((p, q) => p.lo - q.lo);
    let from = 0;
    covers.forEach(c => { c.lo = Math.max(c.lo, from); from = Math.max(from, c.hi); });
    const edges = o => [(Number(o.offset) || 0) - (Number(o.width) || 0) / 2, (Number(o.offset) || 0) + (Number(o.width) || 0) / 2];
    covers.forEach(c => openings.map(edges).forEach(([p, q]) => {
      if (p < c.lo - 1e-6 && q > c.lo) c.lo = q;
      if (p < c.hi && q > c.hi + 1e-6) c.hi = p;
    }));
    const kept = covers.filter(c => c.hi - c.lo > SIDE_TOL_FT);
    if (!kept.length) return null;
    kept.forEach(c => {
      c.openings = openings.filter(o => { const [p, q] = edges(o); return p >= c.lo - 1e-6 && q <= c.hi + 1e-6; });
    });
    const runs = [];
    let at = 0;
    kept.forEach(c => { if (c.lo - at > FACE_TOL_FT) runs.push([at, c.lo]); at = c.hi; });
    if (sf.len - at > FACE_TOL_FT) runs.push([at, sf.len]);
    return { covers: kept, runs };
  };
  const hostWalls = saved => (Array.isArray(saved?.walls) ? saved.walls : []);
  // WORKED OUT ONCE PER CHANGE, not on every paint (Movie, 26 Oct, his
  // 22-suite file: a suite drag ran at seven frames a second, and this was
  // asked four times a frame). The answer is kept against what it reads --
  // the shell's walls and openings, and where each suite stands -- so any
  // edit to those asks afresh.
  const sourceIds = new WeakMap();
  let sourceSeq = 0;
  const sourceId = src => {
    if (!src || typeof src !== 'object') return 0;
    if (!sourceIds.has(src)) sourceIds.set(src, ++sourceSeq);
    return sourceIds.get(src);
  };
  const holoKey = holo => {
    const { source, ...rest } = holo || {};
    return `${sourceId(source)}:${JSON.stringify(rest)}`;
  };
  const sharedMemo = new WeakMap();
  const shared = saved => {
    // NO SUITE, NOTHING TO KEEP: the plain house asks this on every paint,
    // and building the key would be the whole cost.
    if (!saved || typeof saved !== 'object' || !shown(saved).some(isSuite)) return sharedFresh(saved);
    const key = `${JSON.stringify(hostWalls(saved))}|${JSON.stringify(saved.fenestrations || [])}|${
      shown(saved).filter(isSuite).map(holoKey).join(';')}`;
    const kept = sharedMemo.get(saved);
    if (kept && kept.key === key) return kept.out;
    const out = sharedFresh(saved);
    sharedMemo.set(saved, { key, out });
    return out;
  };
  const sharedFresh = saved => {
    const out = { openings: [], hidden: new Map(), cuts: new Map(), clashes: [], balconies: { floors: [], railings: [] } };
    const suites = shown(saved).filter(isSuite);
    if (!suites.length || !window.DraftGeometry2D || !window.DraftWallTypes) return out;
    const hosts = hostWalls(saved).map(wallFrame).filter(Boolean);
    if (hosts.length) out.balconies = balconiesOf(suites);
    suites.forEach(holo => {
      const split = parts(holo);
      const walls = placed(holo, { walls: split.existing.walls || [] }).walls;
      const fens = placed(holo, { fenestrations: split.existing.fenestrations || [] }).fenestrations;
      const hidden = new Set(), cuts = new Map();
      walls.forEach(wall => {
        const sf = wallFrame(wall);
        if (!sf) return;
        const hf = hosts.find(h => h.wall.levelId === wall.levelId && parallel(sf, h)
          && faceGaps(sf, h).every(g => Math.abs(g) < FACE_TOL_FT)
          && (() => { const r = alongHost(sf, h); return r.lo > -SIDE_TOL_FT && r.hi < h.len + SIDE_TOL_FT; })());
        const onWall = fens.filter(o => o && o.wallId === wall.id);
        const part = hf ? null : partOnShell(sf, hosts, onWall);
        if (!hf && !part) return;
        const give = (host, openings) => {
          const { a, dir } = alongHost(sf, host);
          openings.forEach(o => {
            // AN OPENING'S OFFSET IS ITS MIDDLE (clampOpeningToWall), so it
            // maps straight across, whichever way the two walls run.
            const offset = Math.max(0, a + dir * o.offset);
            const flipped = dir < 0;
            out.openings.push({ ...o, id: `${holo.id}:${o.id}`, wallId: host.wall.id, levelId: host.wall.levelId,
              offset, suite: holo.id,
              ...(flipped && o.type === 'door' ? { hingeFlip: o.hingeFlip !== true } : {}),
              ...(flipped ? { swingFlip: o.swingFlip !== true } : {}) });
          });
        };
        if (part) {
          part.covers.forEach(c => give(c.host, c.openings));
          cuts.set(wall.id, { runs: part.runs, given: new Set(part.covers.flatMap(c => c.openings.map(o => o.id))) });
          return;
        }
        hidden.add(wall.id);
        give(hf, onWall);
      });
      if (hidden.size) out.hidden.set(holo.id, hidden);
      if (cuts.size) out.cuts.set(holo.id, cuts);
    });
    // THE CLASH: a suite opening over a shell opening, or over another
    // suite's, on the same wall.
    const own = Array.isArray(saved?.fenestrations) ? saved.fenestrations : [];
    const span = o => [Number(o.offset) || 0, (Number(o.offset) || 0) + (Number(o.width) || 0)];
    const overlaps = (p, q) => { const [a, b] = span(p), [c, d] = span(q); return Math.min(b, d) - Math.max(a, c) > 1e-3; };
    out.openings.forEach((o, i) => {
      own.filter(h => h && String(h.wallId) === String(o.wallId) && overlaps(o, h))
        .forEach(h => out.clashes.push({ wallId: o.wallId, suite: o, other: h }));
      out.openings.slice(i + 1).filter(p => p.wallId === o.wallId && p.suite !== o.suite && overlaps(o, p))
        .forEach(p => out.clashes.push({ wallId: o.wallId, suite: o, other: p }));
    });
    return out;
  };
  // THE SNAP (Movie, 18 Oct: "when they go close to lining them up it snaps
  // to make it easy for them"). While a suite is dragged, each of its walls
  // on this level that runs beside a shell wall of the same thickness, faces
  // within `reachFt` of lining up and the two overlapping along their length,
  // offers the slide across the shell wall that lines them up. The nearest
  // is taken, then the nearest across a second direction, so a suite in a
  // corner of the shell lines up both ways. Returns the slide, { x, z }.
  const suiteSnap = (saved, holo, levelId, reachFt = 0.25) => {
    const none = { x: 0, z: 0 };
    if (!isSuite(holo) || !window.DraftGeometry2D || !window.DraftWallTypes) return none;
    const hosts = hostWalls(saved).filter(w => w?.levelId === levelId).map(wallFrame).filter(Boolean);
    const walls = placed(holo, { walls: (parts(holo).existing.walls || []).filter(w => w?.levelId === levelId) }).walls;
    const offers = [];
    walls.map(wallFrame).filter(Boolean).forEach(sf => hosts.forEach(hf => {
      if (!parallel(sf, hf)) return;
      const [g0, g1] = faceGaps(sf, hf);
      if (Math.abs(g0 - g1) > FACE_TOL_FT || Math.abs(g0) > reachFt) return;
      const r = alongHost(sf, hf);
      if (Math.min(r.hi, hf.len) - Math.max(r.lo, 0) <= FACE_TOL_FT) return;
      offers.push({ n: hf.n, d: (g0 + g1) / 2 });
    }));
    if (!offers.length) return none;
    offers.sort((p, q) => Math.abs(p.d) - Math.abs(q.d));
    const first = offers[0];
    const second = offers.find(o => Math.abs(o.n.x * first.n.z - o.n.z * first.n.x) > 0.5);
    const out = { x: first.n.x * first.d, z: first.n.z * first.d };
    if (second) {
      // The second slide, less what the first already moved along it.
      const left = second.d - (out.x * second.n.x + out.z * second.n.z);
      const t = { x: -first.n.z, z: first.n.x };
      const k = t.x * second.n.x + t.z * second.n.z;
      if (Math.abs(k) > 1e-6) { out.x += t.x * left / k; out.z += t.z * left / k; }
    }
    return out;
  };
  // WHAT A DRAGGED SUITE IS BESIDE (Movie, 18 Oct: "the wall alignement snap
  // should light up the walls when they are close enough for auto snap
  // allignment and then show where the windows ard doors are"). Each shell
  // wall on this level a suite wall runs beside, faces within `reachFt`:
  // whether both faces line up (it will cut), or the two are not one
  // thickness and never can.
  const suiteNear = (saved, holo, levelId, reachFt = 0.25) => {
    if (!isSuite(holo) || !window.DraftGeometry2D || !window.DraftWallTypes) return [];
    const hosts = hostWalls(saved).filter(w => w?.levelId === levelId).map(wallFrame).filter(Boolean);
    const walls = placed(holo, { walls: (parts(holo).existing.walls || []).filter(w => w?.levelId === levelId) }).walls;
    const out = [];
    walls.map(wallFrame).filter(Boolean).forEach(sf => hosts.forEach(hf => {
      if (!parallel(sf, hf)) return;
      const [g0, g1] = faceGaps(sf, hf);
      if (Math.min(Math.abs(g0), Math.abs(g1)) > reachFt) return;
      const r = alongHost(sf, hf);
      if (Math.min(r.hi, hf.len) - Math.max(r.lo, 0) <= FACE_TOL_FT) return;
      if (out.some(o => o.host === hf.wall && o.lined)) return;
      out.push({ host: hf.wall, wall: sf.wall,
        lined: Math.abs(g0) < FACE_TOL_FT && Math.abs(g1) < FACE_TOL_FT,
        sameThickness: Math.abs(g0 - g1) < FACE_TOL_FT,
        suiteIn: wallThicknessFt(sf.wall) * 12, shellIn: wallThicknessFt(hf.wall) * 12 });
    }));
    return out;
  };
  // A SUITE'S SUPER NODES, where the hologram's placement puts them (Movie,
  // 20 Oct: "place them on the corners of the suites where they will attach
  // to the other SUPER NODES"), on this level. Any hologram's, in fact: a
  // blue one's are read too, so the page can say it would have caught.
  // ITS FOUR CORNERS ONLY now (Movie, 26 Oct: SUPERNODE removed): super
  // nodes an old suite file carries are read past.
  const suiteSuperNodes = (holo, levelId) => {
    const existing = parts(holo).existing;
    const mine = (isSuite(holo) || isSuiteFile(holo)) ? cornerSuperNodes(existing.walls, levelId) : [];
    if (!mine.length) return [];
    return placed(holo, { superNodes: registered(mine, existing.walls, levelId, holo?.source?.planTurn || 0) }).superNodes;
  };
  // THE ONE ON THE SUITE'S REGISTRATION CORNER, marked (Movie, 22 Oct: "it
  // will probably be one of the SUPERNODE corners"; "make that SUPERNODE
  // corner gold to match"): the node nearest the front-and-left corner the
  // suite's file reads as its gold target -- cut-marks' siteDatum over its
  // walls on this level, read as one storey -- within a foot.
  const REGISTRATION_REACH_FT = 1;
  const registered = (nodes, walls, levelId, turn) => {
    const CM = window.DraftCutMarks, WT = window.DraftWallTypes;
    if (!CM?.siteDatum) return nodes;
    const thicknessFt = w => (WT?.isCustomWall(w) ? WT.wallTypeOf(w).totalIn
      : (WT?.WALL_TYPES.find(t => t.id === w.wallType)?.totalIn || 0)) / 12;
    const own = (walls || []).filter(w => Number(w?.levelId) === Number(levelId)).map(w => ({ ...w, levelId: 3 }));
    const datum = CM.siteDatum(own, { turn, thicknessFt });
    if (!datum) return nodes;
    let best = null, bestD = REGISTRATION_REACH_FT;
    nodes.forEach(n => {
      const d = Math.hypot(n.point.x - datum.x, n.point.z - datum.z);
      if (d <= bestD) { best = n; bestD = d; }
    });
    return nodes.map(n => (n === best ? { ...n, registration: true } : n));
  };
  // A SUITE'S CORNERS ARE ITS SUPER NODES UNTIL HE PLACES HIS OWN (Movie, 20
  // Oct: "auto place those on the SUITES at the furthest corners of the
  // 'SUITE how the user draws it make a RECTAGLE shape that contains it" --
  // "but we wil maybe need the to be placed manually or moved too afterwards
  // by the user for unique suite situations"). The rectangle that holds every
  // wall of the floor, out to the walls' outside faces, in the suite's own
  // frame -- so it turns and mirrors with the hologram. Any super node drawn
  // in the suite's own file replaces all four.
  const cornerSuperNodes = (walls, levelId) => {
    const pts = (walls || []).filter(w => Number(w?.levelId) === Number(levelId))
      .flatMap(w => wallCorners(w) || []);
    if (pts.length < 2) return [];
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    if (x1 - x0 < 1e-6 || z1 - z0 < 1e-6) return [];
    return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z], i) => ({
      id: `corner-${i + 1}`, levelId: Number(levelId), view: 'plan', point: { x, y: 0, z }, auto: true }));
  };
  // A SUITE'S TWO END LINES (Movie, 25 Oct: "on the suite i think the RINGS
  // on the corners don't work that great. how about we make a LINE on each
  // end of the suite (top and bott of the screen) that start and end where
  // the RINGS are located and when the user puts the suite holograms close
  // together those LINES should snap"). The top and bottom of the rectangle
  // the four corner rings stood on, in the suite's own frame, so they turn
  // and mirror with it; `n` points out of the suite. A suite or a suite
  // file has them; a plain hologram (an existing house) has none.
  const suiteEndLines = (holo, levelId) => {
    const existing = parts(holo).existing;
    // WHAT HAD RINGS HAS LINES: a suite, or a suite file still blue.
    if (!(isSuite(holo) || isSuiteFile(holo))) return [];
    const corners = cornerSuperNodes(existing.walls, levelId);
    if (corners.length !== 4) return [];
    const p = placed(holo, { superNodes: corners }).superNodes.map(n => n.point);
    const mid = { x: (p[0].x + p[1].x + p[2].x + p[3].x) / 4, z: (p[0].z + p[1].z + p[2].z + p[3].z) / 4 };
    const line = (end, a, b) => {
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      let n = { x: -(b.z - a.z) / len, z: (b.x - a.x) / len };
      if (((a.x + b.x) / 2 - mid.x) * n.x + ((a.z + b.z) / 2 - mid.z) * n.z < 0) n = { x: -n.x, z: -n.z };
      // DRAWN 2 FT PAST EACH CORNER (Movie, 25 Oct: "can those lines extend
      // about 5 feet past the front and back ... so a user can see them
      // easily and grab onto the line directly", then "maybe 3 ft", then
      // "lets go 2ft , should be enough and not too much"): `ea`/`eb` are what is drawn and pressed; the snap
      // reads the corners themselves.
      const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
      return { end, a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, n, len,
        ea: { x: a.x - u.x * SUITE_LINE_REACH_FT, z: a.z - u.z * SUITE_LINE_REACH_FT },
        eb: { x: b.x + u.x * SUITE_LINE_REACH_FT, z: b.z + u.z * SUITE_LINE_REACH_FT } };
    };
    return [line('top', p[0], p[1]), line('bottom', p[3], p[2])];
  };
  const SUITE_LINE_REACH_FT = 2;
  // THE LINE SNAP: one of the held suite's end lines facing one of another
  // suite's, parallel, within `reachFt` across and overlapping along, pulls
  // the suite across until the two are ONE line -- "should line up to become
  // one line" -- and ONLY across: "sometimes the suite will jog in or out so
  // will need to slide back and forth to allow that", the along-the-line
  // place being the shell wall's to set ("lock into the ext wall to ext
  // wall (to show the windows and doors)"). The nearest pair wins.
  // AND THE ENDS MEET (jb, 26 Dec 2026: "can we make the end of the colored
  // lines snapable it will be easier to snap those together if i'm zoomed
  // out"): two lines that meet, with an end of one within `reachFt` of an end
  // of the other, slide along too, so the ends land on each other. An end
  // further off than that is a jog, and is kept. Returns
  // { dx, dz, mine, line, other, holo, ends } or null.
  const suiteLineSnap = (holo, others, levelId, reachFt = 0.25) => {
    const mine = suiteEndLines(holo, levelId);
    if (!mine.length) return null;
    let best = null;
    (others || []).forEach(other => suiteEndLines(other, levelId).forEach(M => mine.forEach(L => {
      if (L.n.x * M.n.x + L.n.z * M.n.z > -0.999) return;
      const d = (M.a.x - L.a.x) * L.n.x + (M.a.z - L.a.z) * L.n.z;
      if (Math.abs(d) > reachFt) return;
      const u = { x: (L.b.x - L.a.x) / L.len, z: (L.b.z - L.a.z) / L.len };
      const t0 = (M.a.x - L.a.x) * u.x + (M.a.z - L.a.z) * u.z;
      const t1 = (M.b.x - L.a.x) * u.x + (M.b.z - L.a.z) * u.z;
      if (Math.min(L.len, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1)) <= 0.01) return;
      const along = [t0, t1, t0 - L.len, t1 - L.len].reduce((p, q) => (Math.abs(q) < Math.abs(p) ? q : p));
      const ends = Math.abs(along) <= reachFt;
      const e = ends ? along : 0;
      const off = Math.abs(d) - (best ? Math.abs(best.d) : Infinity);
      if (off < -1e-6 || (off < 1e-6 && ends && (!best.ends || Math.abs(e) < Math.abs(best.e)))) {
        best = { d, e, ends, dx: L.n.x * d + u.x * e, dz: L.n.z * d + u.z * e, mine: L, line: M, other, holo };
      }
    })));
    return best;
  };
  // A SHELF'S OWN CORNERS (Movie, 23 Oct: "in the little SHELF layout in the
  // middle above the bone can you show the corner colors so they can easily
  // identify each suite type"): the same four corners a suite gets when it
  // stands on a plan, read off the walls on the shelf's level as they are,
  // with the registration corner marked. The shelf is unturned and unmoved.
  // THE SHELF'S TURN IS THE DRAWING'S (Movie, 23 Oct: "how come the lower
  // left corner is gold? ... only the TARGET node should be gold"): the
  // target the sheet draws on a shelf follows planTurn, and the registration
  // was read at turn 0, so a turned drawing showed gold on two corners.
  const shelfSuperNodes = (walls, levelId, turn = 0) => registered(cornerSuperNodes(walls, levelId), walls, levelId, turn);
  // A suite's own plan less the walls the shell has taken, and their openings.
  // WHAT STANDS ON A TAKEN WALL STAYS (jb, 24 Dec 2026: "the sink isn't
  // showing" -- his care room's vanity stands on the outside wall, which is
  // the shell's once the suite is in place): a fixture is drawn only when its
  // wall is, so the taken walls go along as `takenWalls`, to stand on and not
  // to draw (layout-plan's fixtureHosts).
  // A wall taken in part (partOnShell) is drawn as the runs left of it, each a
  // wall of its own with the openings still on it; its pieces stand on the
  // whole wall, as it was.
  const lessTaken = (walls, fens, gone, cuts) => {
    const runsOf = new Map([...cuts].map(([id, cut]) => {
      const wall = (walls || []).find(w => w.id === id);
      const len = wall ? Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z) : 0;
      return [id, !wall ? [] : cut.runs.map(([a, b], i) => ({ a, b, wall: { ...wall, id: `${id}~own${i + 1}`,
        start: wallAlong(wall, len, a), end: wallAlong(wall, len, b) } }))];
    }));
    return {
      takenWalls: (walls || []).filter(w => gone.has(w.id) || cuts.has(w.id)),
      walls: (walls || []).flatMap(w => (gone.has(w.id) ? [] : cuts.has(w.id) ? runsOf.get(w.id).map(r => r.wall) : [w])),
      fenestrations: (fens || []).flatMap(o => {
        if (gone.has(o.wallId)) return [];
        if (!cuts.has(o.wallId)) return [o];
        const run = cuts.get(o.wallId).given.has(o.id) ? null
          : runsOf.get(o.wallId).find(r => Number(o.offset) >= r.a - 1e-6 && Number(o.offset) <= r.b + 1e-6);
        return run ? [{ ...o, wallId: run.wall.id, offset: Number(o.offset) - run.a }] : [];
      }),
    };
  };
  const suiteExisting = (holo, existing, info) => {
    const gone = info?.hidden.get(holo.id) || new Set();
    const cuts = info?.cuts.get(holo.id) || new Map();
    if (!gone.size && !cuts.size) return existing;
    return { ...existing, ...lessTaken(existing.walls, existing.fenestrations, gone, cuts) };
  };
  // THE SUITES' OWN WALLS WHERE THEY STAND ON THE PLAN, less what the shell's
  // walls have taken over: what AUTO DIMS strings its interior row to (jb, 26
  // Dec 2026). Whatever the SUITES switch says -- a dimension is the
  // drawing's, not the screen's.
  const suiteWalls = saved => {
    const suites = shown(saved).filter(isSuite);
    if (!suites.length) return [];
    const info = shared(saved);
    return suites.flatMap(holo =>
      placed(holo, { walls: suiteExisting(holo, parts(holo).existing, info).walls || [] }).walls
        .map(wall => ({ ...wall, suite: holo.id })));
  };
  // The openings the shell's walls carry from the suites placed on them --
  // what every painter of the shell adds to its own.
  // Copies, so a caller's change to one is never kept for the next.
  // A SUITE'S BALCONY STANDS OUTSIDE THE SHELL (jb, 25 Dec 2026: "sure try it
  // out"). The shell's pass goes on last and painted over it, so an elevation
  // is handed the suites' decks and guards as the shell's own, as it is their
  // windows, and the suite's pass leaves them out. With no shell wall there is
  // nothing to stand them on, and the suite keeps them.
  const isBalcony = floor => Boolean(floor && floor.deck === true && floor.view !== 'foundation');
  const balconiesOf = suites => {
    const out = { floors: [], railings: [] };
    suites.forEach(holo => {
      const src = parts(holo).existing;
      const decks = (src.floors || []).filter(isBalcony);
      if (!decks.length) return;
      const moved = placed(holo, { floors: decks, railings: (src.railings || []).filter(Boolean) });
      const mine = item => ({ ...item, id: `${holo.id}:${item.id}`, suite: holo.id });
      out.floors.push(...moved.floors.map(mine));
      out.railings.push(...moved.railings.map(mine));
    });
    return out;
  };
  const hostBalconies = saved => shared(saved).balconies;
  const lessBalconies = (existing, info) => (info?.balconies.floors.length && (existing.floors || []).some(isBalcony)
    ? { ...existing, floors: existing.floors.filter(f => !isBalcony(f)), railings: [] } : existing);
  const hostOpenings = saved => shared(saved).openings.map(o => ({ ...o }));
  const clashes = saved => shared(saved).clashes.map(c => ({ ...c }));

  // What a demo pick or a dashed outline needs about each thing: its outline,
  // and a line to measure a click to.
  const shapes = (holo, items, levelId, view) => {
    const G = window.DraftGeometry2D;
    const FX = window.DraftFixtureGeometry;
    const sourceWalls = (levelsMoved(holo).walls || []).filter(wall => wall.levelId === levelId);
    const onView = item => item.levelId === levelId && (item.view || 'plan') === view;
    const out = [];
    items.walls.filter(onView).forEach(wall => {
      const corners = wallCorners(wall);
      if (corners) out.push({ kind: 'walls', id: wall.id, corners, line: [wall.start, wall.end],
        reach: wallThicknessFt(wall) / 2 });
    });
    items.fenestrations.filter(onView).forEach(opening => {
      const wall = sourceWalls.find(w => w.id === opening.wallId);
      const geo = wall && G.openingGeometry(opening, wall,
        { walls: sourceWalls, thicknessFt: wallThicknessFt, faceReferenced: false });
      if (geo) out.push({ kind: 'fenestrations', id: opening.id, corners: geo.corners,
        line: geo.glazing, reach: wallThicknessFt(wall) / 2 + 0.25 });
    });
    items.fixtures.filter(onView).forEach(fixture => {
      const geo = FX && FX.fixtureGeometry(sourceWalls, fixture);
      if (geo && geo.corners) out.push({ kind: 'fixtures', id: fixture.id, corners: geo.corners,
        line: null, reach: 0 });
    });
    return out;
  };

  // DASHED, in the ink the hologram is screened blue from, so a demo line is
  // the hologram's colour and goes on and off with it.
  const paintDemo = (ink, place, holo, split, levelId, view) => {
    const outlines = shapes(holo, split.demo, levelId, view);
    if (!outlines.length) return false;
    ink.save();
    ink.setLineDash([7, 5]);
    ink.lineWidth = 1.4;
    ink.strokeStyle = '#000';
    outlines.forEach(shape => {
      const pts = shape.corners.map(place);
      ink.beginPath();
      pts.forEach((p, i) => (i ? ink.lineTo(p.x, p.y) : ink.moveTo(p.x, p.y)));
      ink.closePath();
      ink.stroke();
      // A door or window: its glazing line too, so it reads as an opening.
      if (shape.kind === 'fenestrations' && shape.line) {
        const [a, b] = shape.line.map(place);
        ink.beginPath(); ink.moveTo(a.x, a.y); ink.lineTo(b.x, b.y); ink.stroke();
      }
    });
    ink.restore();
    return true;
  };

  // ── ITS OUTLINES (jb, 10 Nov 2026: a building outline drawn on a shelf,
  // saved, brought in on the SITE plan) ──────────────────────────────────
  //
  // The sheet painter (layout-plan.js drawPlan) draws walls, floors, lines
  // and the rest of a level, but never an OUTLINE record as such: on a
  // storey the walls stand where it was traced, and on the SITE the ground
  // floor's outlines are shaded as the footprint. A hologram of a shelf
  // that holds only an outline would draw nothing anywhere. So each outline
  // the hologram carries on the level is drawn here, dashed the way the
  // screen draws a traced outline, in black for the colour pass to tint
  // (and a suite's in the drawing's own ink). The lot line is not: it is
  // REGISTRATION's (siteLots), shown or not by its box.
  // OFF WITH 'OUTLINE' (jb, 25 Nov 2026: a holograms-only plan with every
  // layer off still drew the suites' dashed footprint): the viewport's
  // WALLS row carries it, as the drawing's own outline is gated.
  const paintOutlines = (ink, place, existing, levelId, layersOff = null) => {
    if (layersOff && layersOff.has('OUTLINE')) return false;
    const G = window.DraftGeometry2D;
    const loops = (existing.outlines || []).filter(o => o && o.site !== true
      && Number(o.levelId) === Number(levelId) && Array.isArray(o.points) && o.points.length > 1);
    if (!loops.length) return false;
    ink.save();
    ink.strokeStyle = '#1d1f20';
    ink.lineWidth = 2;
    ink.lineCap = 'butt';
    ink.setLineDash([9, 5]);
    loops.forEach(outline => {
      // A BUILDING'S FOOTPRINT ON A SITE PLAN (site-footprint.js) is the
      // building, not a traced line: solid, and named.
      ink.setLineDash(outline.footprint === true ? [] : [9, 5]);
      const count = G?.outlineSegmentCount ? G.outlineSegmentCount(outline)
        : (outline.open === true ? outline.points.length - 1 : outline.points.length);
      ink.beginPath();
      for (let i = 0; i < count; i++) {
        const seg = G?.outlineSegment ? G.outlineSegment(outline, i)
          : { start: outline.points[i], end: outline.points[(i + 1) % outline.points.length], bulge: 0 };
        const a = place(seg.start), b = place(seg.end);
        if (!i) ink.moveTo(a.x, a.y);
        const arc = seg.bulge && G?.screenArc ? G.screenArc(seg, place) : null;
        if (arc) {
          ink.arc(arc.x, arc.y, arc.r, arc.a0, arc.a1, arc.anticlockwise);
        } else if (seg.bulge && G?.lineControlPoint) {
          const c = place(G.lineControlPoint(seg));
          ink.quadraticCurveTo(c.x, c.y, b.x, b.y);
        } else {
          ink.lineTo(b.x, b.y);
        }
      }
      ink.stroke();
      if (outline.footprint === true && outline.label && !(layersOff && layersOff.has(WORDS))) footprintLabel(ink, place, outline);
    });
    ink.restore();
    return true;
  };
  // ITS NAME IN ITS MIDDLE, upright whatever the plan's turn, sized to the
  // screen like the plan's other words. Off with HOLO-TEXT, as words are.
  const footprintLabel = (ink, place, outline) => {
    const pts = outline.points.map(place);
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const wide = Math.max(...xs) - Math.min(...xs);
    ink.save();
    ink.fillStyle = '#1d1f20';
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    const px = Math.max(9, Math.min(22, wide / Math.max(6, String(outline.label).length) * 1.2));
    ink.font = `700 ${px}px Arial, sans-serif`;
    ink.fillText(String(outline.label), cx, cy);
    ink.restore();
  };

  // ── PAINTING: BLUE, ON ANY GROUND ─────────────────────────────────────────
  //
  // LIGHT BLUE, the colour MODEL.dc.html's BACKGROUND ghost already used, so
  // it cannot be read as the drawing's own ink. The painters draw in black on
  // the ground they are given; SCREEN with blue turns the black to blue, and
  // MULTIPLY by a pale blue turns a wall's white body pale blue -- screen
  // alone left it a white bar that read as the drawing's own wall. A dark
  // ground stays dark through both. The second canvas is the mask that keeps
  // the passes off the empty parts.
  //
  // DRAWN ON A CANVAS OF ITS OWN THE SIZE OF THE TARGET, under the target's
  // own transform, and laid back on with none -- so a clip the caller has set
  // (a LAYOUT viewport's window) still holds.
  const scratch = new WeakMap();
  const canvasesFor = target => {
    let pair = scratch.get(target);
    if (!pair) {
      pair = { ink: document.createElement('canvas'), mask: document.createElement('canvas') };
      scratch.set(target, pair);
    }
    [pair.ink, pair.mask].forEach(c => {
      if (c.width !== target.width || c.height !== target.height) {
        c.width = target.width; c.height = target.height;
      }
    });
    return pair;
  };
  // ── EACH SUITE A PICTURE OF ITS OWN ─────────────────────────────────────
  //
  // Movie, 26 Oct, his 22-suite file: dragging one suite redrew all twenty-two
  // on every move of the mouse -- seven frames a second. Each suite is drawn
  // once onto a canvas the size of its own box and laid on after; it is drawn
  // afresh only when what it shows changes (its file, its demo, the shell
  // walls taken from it, its layers, the zoom or its turn). A pan or a move
  // only slides the picture, to the nearest whole pixel. A suite wholly off
  // the screen is not drawn at all (on MODEL's plan; a DXF keeps every line).
  //
  // THE BOX IS ITS WALLS AND FIXTURES with room around them for what stands
  // outside a wall -- a door swing, a window's size -- and never less than
  // PICTURE_PAD_PX. A suite drawn bigger than PICTURE_MAX_PX (zoomed right in
  // on it) is drawn straight on, as before, rather than kept. MODEL's plan
  // asks for pictures (`env.pictures`); a sheet, a print or a DXF does not,
  // and is drawn line by line as it always was.
  //
  // WHILE THE WHEEL TURNS THE PICTURES STRETCH (jb, 26 Dec 2026, NORTH POINT's
  // suites: "its getting a bit choppy and hard to zoom in and out"). Every
  // notch is a new size, so every suite was drawn again on every notch.
  // `env.soft` is `{ budgetMs, spent, pending }`: a picture that is out by its
  // size alone is laid on stretched, up to PICTURE_STRETCH either way, once
  // `budgetMs` of drawing is spent, and `pending` says some still are. The page
  // brings the budget up when the wheel rests (model/16) until none is left.
  // `env.pictureSet` names a second set for the same canvas: a BG layer's.
  const PICTURE_STRETCH = 4;
  // One off the screen is kept if it is small, so zooming back out has it.
  const PICTURE_KEEP_PX = 4e5;
  const PICTURE_PAD_FT = 8;
  const PICTURE_PAD_PX = 48;
  const PICTURE_MAX_PX = 8e6;
  const pictureStore = new WeakMap();
  const picturesFor = (target, set = '') => {
    if (!pictureStore.has(target)) pictureStore.set(target, new Map());
    const sets = pictureStore.get(target);
    if (!sets.has(set)) sets.set(set, new Map());
    return sets.get(set);
  };
  // HOW MANY TIMES BIGGER the plan stands than the picture was drawn, or null
  // where more than the size changed (a turn, a mirror) or it is too far off.
  const stretchOf = (pic, axes) => {
    const was = Math.hypot(pic.axes[0], pic.axes[1]), now = Math.hypot(axes[0], axes[1]);
    if (!(was > 0) || !(now > 0)) return null;
    const k = now / was;
    if (k > PICTURE_STRETCH || k < 1 / PICTURE_STRETCH) return null;
    return axes.every((v, i) => Math.abs(v - pic.axes[i] * k) < 1e-6 * now) ? k : null;
  };
  const suiteBox = (existing, levelId, toDev) => {
    const pts = [];
    (existing.walls || []).filter(wall => wall && Number(wall.levelId) === Number(levelId))
      .forEach(wall => { if (wall.start && wall.end) pts.push(wall.start, wall.end); });
    (existing.outlines || []).filter(o => o && Number(o.levelId) === Number(levelId) && Array.isArray(o.points))
      .forEach(o => o.points.forEach(pt => { if (Number.isFinite(pt?.x) && Number.isFinite(pt?.z)) pts.push(pt); }));
    // A balcony reaches out past the suite's walls.
    (existing.floors || []).filter(f => isBalcony(f) && Number(f.levelId) === Number(levelId)).forEach(f => pts.push(...(f.points || [])));
    if (!pts.length) return null;
    const devs = pts.map(toDev);
    const o = toDev({ x: 0, z: 0 }), e = toDev({ x: 1, z: 0 });
    const pxPerFt = Math.hypot(e.x - o.x, e.y - o.y);
    const pad = Math.max(PICTURE_PAD_PX, PICTURE_PAD_FT * pxPerFt);
    return { x0: Math.min(...devs.map(p => p.x)) - pad, y0: Math.min(...devs.map(p => p.y)) - pad,
      x1: Math.max(...devs.map(p => p.x)) + pad, y1: Math.max(...devs.map(p => p.y)) + pad };
  };
  const shown = saved => (Array.isArray(saved?.holograms) ? saved.holograms : []).filter(holo => !holo.hidden);
  // ── A HOLOGRAM'S OWN HOLOGRAMS COME WITH IT (Movie, 18 Oct: "i put a
  // HOLOGRAM of SUITE S into the PHASE 1, and then i saved it and i loaded the
  // PHASE 1 into PHASE 2 and the SUITE HOLOGRAMS didn't show. we need those to
  // also show as part of the PHASE 1 hologram") ────────────────────────────
  //
  // WHAT IS DRAWN, not what is listed: the card still shows PHASE 1 as one
  // hologram, moved and turned as one. Each hologram inside it is drawn as
  // part of it -- placed where PHASE 1 put it, then wherever PHASE 1 is put
  // here -- and PHASE 1's shell wears its suites' windows, with the suite
  // walls that are the shell's own left out, exactly as PHASE 1 drew them.
  // In PHASE 1's own colours here: what came in with it is existing work.
  // As deep as the files go: a suite holding a hologram brings that too.
  // ITS OWN HOLOGRAMS, less the ones switched off on it (`hiddenInside`,
  // Movie, 21 Oct) -- off is HIDDEN all the way down: not drawn, and no
  // windows cut by them.
  const insideShown = holo => {
    const src = holo?.source || {};
    const off = new Set((Array.isArray(holo?.hiddenInside) ? holo.hiddenInside : []).map(String));
    if (!off.size || !Array.isArray(src.holograms)) return src;
    return { ...src, holograms: src.holograms.map(child => (off.has(String(child.id)) ? { ...child, hidden: true } : child)) };
  };
  const drawn = (saved, depth = 0) => shown(saved).flatMap(holo => {
    const src = insideShown(holo);
    if (depth > 4 || !shown(src).length) return [holo];
    const own = shared(src);
    const outer = { ...holo, source: { ...src, holograms: [],
      fenestrations: [...(Array.isArray(src.fenestrations) ? src.fenestrations : []), ...own.openings],
      ...(own.balconies.floors.length ? { floors: [...(src.floors || []), ...own.balconies.floors],
        railings: [...(src.railings || []), ...own.balconies.railings] } : {}) } };
    const inner = drawn(src, depth + 1).map(child => {
      const moved = placed(child, isSuite(child) ? lessBalconies(levelsMoved(child), own) : levelsMoved(child));
      const hidden = own.hidden.get(child.id), cuts = own.cuts.get(child.id);
      if ((hidden || cuts) && Array.isArray(moved.walls)) {
        Object.assign(moved, lessTaken(moved.walls, moved.fenestrations, hidden || new Set(), cuts || new Map()));
      }
      return { ...holo, id: `${holo.id}/${child.id}`, demo: child.demo, source: moved, nested: true };
    });
    return [outer, ...inner];
  });

  // A page ground darker than mid-grey is a NIGHT page.
  const darkGround = color => {
    const m = String(color || '').match(/^#([0-9a-f]{6})$/i)
      || null;
    let r, g, b;
    if (m) { const v = parseInt(m[1], 16); r = v >> 16; g = (v >> 8) & 255; b = v & 255; } else {
      const c = String(color || '').match(/\d+(\.\d+)?/g);
      if (!c || c.length < 3) return false;
      [r, g, b] = c.map(Number);
    }
    return (0.299 * r + 0.587 * g + 0.114 * b) < 128;
  };
  // SUITES IN NORMAL COLOURS. The plan painter draws a sheet's black on
  // white; on a night page that black is turned over to the page's light ink
  // (an invert through the scratch canvas), so a suite reads as drawing, not
  // as the blue of an existing house.
  const paintSuites = (ctx, toS, list, info, levelId, view, env) => {
    const LP = window.DraftLayoutPlan;
    const F = window.DraftDrawingFormat;
    const night = darkGround(env.paperColor);
    const { ink: inkCanvas } = canvasesFor(ctx.canvas);
    const w = inkCanvas.width, h = inkCanvas.height;
    // STRAIGHT ONTO THE PAGE: the scratch is only there for a faded pass laid
    // on as one, and for a sheet's night invert; clearing and copying a whole
    // screen of it is most of the cost with no graphics card. At night each
    // picture is turned over once, when it is drawn, not the screen each paint.
    const direct = !!env.pictures && ctx.globalAlpha === 1;
    const ink = direct ? ctx : inkCanvas.getContext('2d');
    if (!direct) {
      ink.setTransform(1, 0, 0, 1, 0, 0);
      ink.globalCompositeOperation = 'source-over';
      ink.clearRect(0, 0, w, h);
      ink.setTransform(ctx.getTransform());
    }
    let drew = false;
    const pictures = picturesFor(ctx.canvas, env.pictureSet);
    const soft = env.pictures ? env.soft : null;
    const used = new Set();
    const T = ctx.getTransform();
    const dev = p => ({ x: T.a * p.x + T.c * p.y + T.e, y: T.b * p.x + T.d * p.y + T.f });
    list.forEach(holo => {
      try {
        const place = pt => toS(F.hologramPoint(holo, pt));
        const own = parts(holo).existing;
        const existing = suiteExisting(holo, own, info);
        const gone = info.hidden.get(holo.id), cuts = info.cuts.get(holo.id);
        const worn = wordless(layersOffFor(holo, env.saved), env);
        const layersOff = env.suites === 'walls' ? new Set([...(worn || []), ...WALLS_ALONE]) : worn;
        const paperColor = night ? '#ffffff' : (env.paperColor || '#ffffff');
        const draw = target => {
          const plan = withoutWords(target, layersOff, () => LP.drawPlan(target, place, existing, levelId,
            { view, hologram: true, paperColor, layersOff, inkScale: env.inkScale, textSize: env.textSize }));
          return paintOutlines(target, place, existing, levelId, layersOff) || plan;
        };
        // ONE TOO BIG TO KEEP, at night: through the scratch, turned over.
        const drawBig = () => {
          if (!direct || !night) return draw(ink);
          const sc = inkCanvas.getContext('2d');
          sc.setTransform(1, 0, 0, 1, 0, 0);
          sc.clearRect(0, 0, w, h);
          sc.setTransform(T);
          const any = draw(sc);
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.filter = 'invert(1)';
          ctx.drawImage(inkCanvas, 0, 0);
          ctx.restore();
          sc.setTransform(1, 0, 0, 1, 0, 0);
          sc.clearRect(0, 0, w, h);
          return any;
        };
        // OFF THE SCREEN, NOT DRAWN; ON IT, DRAWN ONCE AND LAID ON AFTER.
        const box = suiteBox(existing, levelId, pt => dev(place(pt)));
        if (env.pictures && box && (box.x1 < 0 || box.y1 < 0 || box.x0 > w || box.y0 > h)) {
          const c = pictures.get(holo.id)?.canvas;
          if (c && c.width * c.height <= PICTURE_KEEP_PX) used.add(holo.id);
          return;
        }
        const big = !box || (box.x1 - box.x0) * (box.y1 - box.y0) > PICTURE_MAX_PX;
        if (!env.pictures || (big && !(soft && soft.spent >= soft.budgetMs && pictures.has(holo.id)))) {
          drew = drawBig() || drew;
          return;
        }
        const anchor = dev(place({ x: 0, z: 0 }));
        const ux = dev(place({ x: 1, z: 0 })), uz = dev(place({ x: 0, z: 1 }));
        // WHERE IT STANDS IS NOT IN THE KEY: a move slides the picture.
        const key = [holoKey({ ...holo, x: 0, z: 0 }), gone ? [...gone].sort().join(',') : '',
          cuts ? JSON.stringify([...cuts].map(([id, c]) => [id, c.runs, [...c.given]])) : '',
          levelId, view, paperColor, [...(layersOff || [])].join(','), env.pictureKey || '', direct && night,
        ].join('|');
        const axes = [ux.x - anchor.x, ux.y - anchor.y, uz.x - anchor.x, uz.y - anchor.y];
        const turn = axes.map(v => v.toFixed(6)).join(',');
        used.add(holo.id);
        let pic = pictures.get(holo.id);
        if (soft && soft.spent >= soft.budgetMs && pic && pic.key === key && pic.turn !== turn) {
          const k = stretchOf(pic, axes);
          if (k) {
            soft.pending = true;
            if (!pic.any) return;
            ink.save();
            ink.setTransform(1, 0, 0, 1, 0, 0);
            ink.drawImage(pic.canvas, anchor.x + (pic.x0 - pic.anchor.x) * k, anchor.y + (pic.y0 - pic.anchor.y) * k,
              pic.canvas.width * k, pic.canvas.height * k);
            ink.restore();
            drew = true;
            return;
          }
        }
        if (big) { drew = drawBig() || drew; return; }
        if (!pic || pic.key !== key || pic.turn !== turn) {
          const t0 = soft ? performance.now() : 0;
          const x0 = Math.floor(box.x0), y0 = Math.floor(box.y0);
          const c = pic?.canvas || document.createElement('canvas');
          c.width = Math.max(1, Math.ceil(box.x1) - x0);
          c.height = Math.max(1, Math.ceil(box.y1) - y0);
          const pc = c.getContext('2d');
          pc.setTransform(T.a, T.b, T.c, T.d, T.e - x0, T.f - y0);
          const any = draw(pc);
          if (any && direct && night) {
            pc.setTransform(1, 0, 0, 1, 0, 0);
            pc.globalCompositeOperation = 'copy';
            pc.filter = 'invert(1)';
            pc.drawImage(c, 0, 0);
          }
          pic = { key, turn, axes, canvas: c, any, x0, y0, anchor };
          pictures.set(holo.id, pic);
          if (soft) soft.spent += performance.now() - t0;
        }
        if (!pic.any) return;
        ink.save();
        ink.setTransform(1, 0, 0, 1, 0, 0);
        ink.drawImage(pic.canvas, pic.x0 + Math.round(anchor.x - pic.anchor.x), pic.y0 + Math.round(anchor.y - pic.anchor.y));
        ink.restore();
        drew = true;
      } catch (error) {
        console.warn(`suite ${holo.name || holo.id} could not be drawn`, error);
      }
    });
    [...pictures.keys()].forEach(id => { if (!used.has(id)) pictures.delete(id); });
    if (direct) return drew;
    if (drew) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (night) ctx.filter = 'invert(1)';
      ctx.drawImage(inkCanvas, 0, 0);
      ctx.restore();
    }
    // The scratch handed back empty: the blue pass draws on it next.
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.clearRect(0, 0, w, h);
    ink.setTransform(ctx.getTransform());
    return drew;
  };

  // Paint every shown hologram of `saved` at `levelId`. `toS` is the caller's
  // feet-to-screen; env: { view, show: { existing, demo }, paperColor }.
  // Returns whether anything was drawn.
  // ── WHICH SITE PLAN SHOWS (Movie, 28 Oct: "i will need to add a 2nd exact
  // site plan for the PHASE 2 as PHASE 1, but will only want to show the
  // PHASE 2 site (no double lines)" -- "in the registration box show the
  // different site plans on which holograms / file and they can checkbox the
  // one they want to use"). `saved.siteLots` holds the boxes, keyed 'own' or
  // by the hologram's id; a box never touched shows a hologram's lot only
  // while this file has none of its own.
  const ownLotOf = saved => (Array.isArray(saved?.outlines) ? saved.outlines : [])
    .find(o => o && o.site === true && Array.isArray(o.points) && o.points.length > 2) || null;
  const lotShown = (key, saved) => {
    const v = saved?.siteLots?.[String(key)];
    if (typeof v === 'boolean') return v;
    return key === 'own' ? true : !ownLotOf(saved);
  };
  // Every lot in reach: this file's, then each hologram's, laid where it
  // stands in this drawing.
  const siteLots = saved => {
    const out = [];
    if (ownLotOf(saved)) out.push({ key: 'own', name: 'THIS FILE', shown: lotShown('own', saved) });
    shown(saved).filter(holo => !isSuite(holo)).forEach(holo => {
      const lot = ownLotOf(holo.source);
      if (!lot) return;
      out.push({ key: String(holo.id), name: holo.name || 'HOLOGRAM', shown: lotShown(String(holo.id), saved),
        points: placed(holo, lot.points), size: holo.source?.lot || null });
    });
    return out;
  };
  // A hologram's existing drawing less its lot line, where its box is off.
  const lotLess = (holo, saved, existing, levelId) => (Number(levelId) === 8
    && !lotShown(String(holo.id).split('/')[0], saved)
    ? { ...existing, outlines: (existing.outlines || []).filter(o => !o?.site) } : existing);

  // NO FLOORING ON A FLOOR LAYOUT (jb, 26 Dec 2026: "we won't need to show the
  // FLOORING on that page, only on the plans for the flooring"): the joists
  // and beams are read there, on screen and on its sheet.
  const LAYOUT_OFF = 'A-FL-FLOORING';
  // THE SHELLS, in the drawing's own inks: all of them through the scratch
  // once, turned over once on a night page (paintSuites' own invert).
  const paintShells = (ctx, toS, list, levelId, view, env) => {
    if (!list.length) return false;
    const LP = window.DraftLayoutPlan, F = window.DraftDrawingFormat;
    const night = darkGround(env.paperColor);
    const { ink: inkCanvas } = canvasesFor(ctx.canvas);
    const ink = inkCanvas.getContext('2d');
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.globalCompositeOperation = 'source-over';
    ink.clearRect(0, 0, inkCanvas.width, inkCanvas.height);
    ink.setTransform(ctx.getTransform());
    let drew = false;
    list.forEach(holo => {
      try {
        const place = pt => toS(F.hologramPoint(holo, pt));
        const own = parts(holo).existing;
        const layersOff = wordless(layersOffFor(holo, env.saved), env);
        drew = withoutWords(ink, layersOff, () => LP.drawPlan(ink, place, lotLess(holo, env.saved, own, levelId), levelId,
          { view, hologram: true, paperColor: night ? '#ffffff' : (env.paperColor || '#ffffff'), layersOff,
            inkScale: env.inkScale, textSize: env.textSize })) || drew;
        drew = paintOutlines(ink, place, own, levelId, layersOff) || drew;
      } catch (error) {
        console.warn(`shell ${holo.name || holo.id} could not be drawn`, error);
      }
    });
    if (!drew) return false;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Light for dark and no more: a plain invert turns the roofs' brown blue.
    if (night) ctx.filter = 'invert(1) hue-rotate(180deg)';
    ctx.drawImage(inkCanvas, 0, 0);
    ctx.restore();
    return true;
  };
  const paint = (ctx, toS, saved, levelId, env = {}) => {
    if (env.view === 'floor') {
      env = { ...env, viewportLayersOff: new Set([...(env.viewportLayersOff || []), LAYOUT_OFF]) };
    }
    // `env.suites` 'off': every suite left out, a building kept.
    const list = env.suites === 'off' ? drawn(saved).filter(holo => !isSuite(holo)) : drawn(saved);
    const LP = window.DraftLayoutPlan;
    const F = window.DraftDrawingFormat;
    if (!list.length || !LP || !F) return false;
    const show = { existing: true, demo: true, ...(env.show || {}) };
    if (!show.existing && !show.demo) return false;
    const { ink: inkCanvas, mask: maskCanvas } = canvasesFor(ctx.canvas);
    const w = inkCanvas.width, h = inkCanvas.height;
    const ink = inkCanvas.getContext('2d');
    const view = planViewFor(env.view);
    const info = shared(saved);
    // THE SUITES FIRST, straight onto the target in the drawing's own inks.
    const suiteDrew = list.some(isSuite) && show.existing
      ? paintSuites(ctx, toS, list.filter(isSuite), info, levelId, view, { ...env, saved }) : false;
    // ONE PASS PER COLOUR: each file's holograms drawn, tinted its colour
    // through the mask, laid on, and the scratch cleared for the next.
    const groups = new Map();
    const shellDrew = show.existing ? paintShells(ctx, toS, list.filter(isShell), levelId, view, { ...env, saved }) : false;
    list.filter(holo => !isSuite(holo) && !isShell(holo)).forEach(holo => {
      const i = colourIndex(holo, saved);
      if (!groups.has(i)) groups.set(i, []);
      groups.get(i).push(holo);
    });
    let any = false;
    groups.forEach((group, i) => {
      const colour = COLOURS[i];
      let drew = false;
      ink.setTransform(1, 0, 0, 1, 0, 0);
      ink.globalCompositeOperation = 'source-over';
      ink.clearRect(0, 0, w, h);
      ink.setTransform(ctx.getTransform());
      group.forEach(holo => {
        try {
          const place = pt => toS(F.hologramPoint(holo, pt));
          const split = parts(holo);
          if (show.existing) {
            const layersOff = wordless(layersOffFor(holo, saved), env);
            drew = withoutWords(ink, layersOff, () => LP.drawPlan(ink, place, lotLess(holo, saved, split.existing, levelId), levelId,
              { view, hologram: true, paperColor: env.paperColor || '#ffffff', layersOff,
                inkScale: env.inkScale, textSize: env.textSize })) || drew;
            drew = paintOutlines(ink, place, split.existing, levelId, layersOff) || drew;
          }
          if (show.demo) drew = paintDemo(ink, place, holo, split, levelId, view || 'plan') || drew;
        } catch (error) {
          console.warn(`hologram ${holo.name || holo.id} could not be drawn`, error);
        }
      });
      if (!drew) return;
      any = true;
      ink.setTransform(1, 0, 0, 1, 0, 0);
      const mask = maskCanvas.getContext('2d');
      mask.globalCompositeOperation = 'copy';
      mask.drawImage(inkCanvas, 0, 0);
      ink.globalCompositeOperation = 'screen';
      ink.fillStyle = colour.ink;
      ink.fillRect(0, 0, w, h);
      ink.globalCompositeOperation = 'multiply';
      ink.fillStyle = colour.pale;
      ink.fillRect(0, 0, w, h);
      ink.globalCompositeOperation = 'destination-in';
      ink.drawImage(maskCanvas, 0, 0);
      ink.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha *= ALPHA;
      ctx.drawImage(inkCanvas, 0, 0);
      ctx.restore();
    });
    return any || suiteDrew || shellDrew;
  };

  // ── ON A REAL ESTATE PLAN (jb, 25 Dec 2026: "show suites there") ─────────
  // The buyer's plan of NORTH POINT was an empty shell: its suites and care
  // rooms are holograms and that page drew none. Here each one is drawn as
  // the house is: a listing (solid walls, no sizes), in the page's own ink
  // and never the file's colour, strokes straight onto the sheet so its
  // STYLES and a customer's copy take them. What is coming out (DEMO) is not
  // the house a buyer gets, so it is left out.
  const paintListing = (ctx, toS, saved, levelId, env = {}) => {
    const list = drawn(saved);
    const LP = window.DraftLayoutPlan;
    const F = window.DraftDrawingFormat;
    if (!list.length || !LP || !F) return false;
    const info = shared(saved);
    let drew = false;
    list.forEach(holo => {
      ctx.save();
      try {
        const place = pt => toS(F.hologramPoint(holo, pt));
        const own = lotLess(holo, saved, parts(holo).existing, levelId);
        const existing = isSuite(holo) ? suiteExisting(holo, own, info) : own;
        const layersOff = wordless(layersOffFor(holo, saved), env);
        drew = withoutWords(ctx, layersOff, () => LP.drawPlan(ctx, place, existing, levelId, {
          view: 'plan', hologram: true, listing: true, paperColor: env.paperColor || '#ffffff',
          pif: env.pif, inkScale: env.inkScale, textSize: env.textSize, layersOff })) || drew;
      } catch (error) {
        console.warn(`hologram ${holo.name || holo.id} could not be drawn`, error);
      }
      ctx.restore();
    });
    return drew;
  };

  // ── THE STOREY BELOW, OF THE BUILDINGS BROUGHT IN (jb, 24 Dec 2026, a
  // compiled plan of PHASE 1, one storey, and PHASE 2, two: "on the second
  // floor can we show the outline of the main floor in a grey, light line (or
  // maybe should show a light line for the roof too ...)", "just the ext
  // wall ... so then the construction plan gets printed it will show too") ──
  //
  // layout-plan.js ghosts the storey below off this drawing's OWN outlines,
  // and a drawing made of holograms has none. Each building's outline of the
  // storey below is drawn here in the same light line, and with it every
  // LOWER ROOF: one that does not stand over this floor, so it is looked down
  // on from it. The roof over this floor's own walls is above the reader and
  // is left out. Buildings only -- a suite's outline is a room line.
  //
  // Returns [{ holo, loops, roofs }], loops placed in this drawing's feet and
  // roofs left in the hologram's own.
  const LOWER_ROOF_SHARE = 0.5;   // more than this of it over the floor: above
  const roofShareOver = (points, loops) => {
    const inLoop = window.DraftBuildingBodies?.pointInLoop;
    if (!inLoop || !loops.length) return 0;
    const xs = points.map(p => p.x), zs = points.map(p => p.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const N = 24;
    let on = 0, over = 0;
    for (let i = 0; i < N; i += 1) {
      for (let j = 0; j < N; j += 1) {
        const at = { x: x0 + ((i + 0.5) / N) * (x1 - x0), z: z0 + ((j + 0.5) / N) * (z1 - z0) };
        if (!inLoop(points, at)) continue;
        on += 1;
        if (loops.some(loop => inLoop(loop, at))) over += 1;
      }
    }
    return on ? over / on : 0;
  };
  const below = (saved, levelId) => {
    const LP = window.DraftLayoutPlan;
    if (!LP?.floorBelowLoops) return [];
    const loopKey = pts => JSON.stringify(pts.map(p => [Math.round(p.x * 100), Math.round(p.z * 100)]));
    return shown(saved).filter(holo => !isSuiteFile(holo)).map(holo => {
      const moved = levelsMoved(holo);
      const under = { ...moved, outlines: (moved.outlines || []).filter(o => o && o.site !== true) };
      const loops = LP.floorBelowLoops(under, Number(levelId));
      if (!loops.length) return null;
      const here = under.outlines.filter(o => Number(o.levelId) === Number(levelId)
        && Array.isArray(o.points) && o.points.length >= 3).map(o => o.points);
      const drawnHere = new Set(here.map(loopKey));
      // A STOREY OF WALLS WITH NO OUTLINE cannot be told from the roof over
      // it, so it gets no roof rather than its own drawn as a lower one.
      const untraced = !here.length && (moved.walls || []).some(w => Number(w?.levelId) === Number(levelId)
        && (w.view || 'plan') === 'plan');
      // `drawnOn` is what layout-plan.js prints a lower roof GREY by.
      const roofs = (untraced ? [] : moved.roofs || []).filter(r => r && Array.isArray(r.points) && r.points.length >= 3
        && roofShareOver(r.points, here) <= LOWER_ROOF_SHARE)
        .map(r => ({ ...r, drawnOn: r.drawnOn ?? Number(levelId) }));
      return { holo, roofs, loops: placed(holo, loops.filter(loop => !drawnHere.has(loopKey(loop)))) };
    }).filter(Boolean);
  };
  // What `paintBelow` draws, for a caller framing the drawing.
  const belowPoints = (saved, levelId) => below(saved, levelId)
    .flatMap(b => [...b.loops.flat(), ...placed(b.holo, b.roofs.map(r => r.points)).flat()]);
  const BELOW_ALPHA = 0.3;        // layout-plan.js GHOST_BELOW_ALPHA
  const paintBelow = (ctx, toS, saved, levelId, env = {}) => {
    const list = below(saved, levelId);
    if (!list.length) return false;
    ctx.save();
    ctx.globalAlpha *= BELOW_ALPHA;
    // THE ROOFS through the suites' own pass, which knows a night page.
    const roofed = list.filter(b => b.roofs.length);
    [...new Set(roofed.flatMap(b => b.roofs.map(r => Number(r.levelId))))].forEach(roofLevel => {
      paint(ctx, toS, { holograms: roofed.map(b => {
        const { demo, levelMap, layersOwn, layersOff, ...at } = b.holo;
        return { ...at, mode: 'suite', source: { levels: b.holo.source.levels, roofs: b.roofs } };
      }) }, roofLevel, { view: null, show: { demo: false }, paperColor: env.paperColor, noWords: true });
    });
    ctx.strokeStyle = darkGround(env.paperColor) ? '#ffffff' : '#1d1f20';
    ctx.lineWidth = env.lineWidth || 1;
    ctx.setLineDash([]);
    list.forEach(b => b.loops.forEach(points => {
      ctx.beginPath();
      points.forEach((pt, i) => { const p = toS(pt); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
      ctx.closePath();
      ctx.stroke();
    }));
    ctx.restore();
    return true;
  };

  // The shown holograms' walls where they are placed, for a caller framing
  // the drawing -- every level, or one.
  const framePoints = (saved, levelId = null) => {
    const F = window.DraftDrawingFormat;
    return drawn(saved).flatMap(holo => {
      const moved = levelsMoved(holo);
      const on = item => levelId == null || item?.levelId === levelId;
      return [
        ...(Array.isArray(moved.walls) ? moved.walls : []).filter(on).flatMap(wall => [wall?.start, wall?.end]),
        ...(Array.isArray(moved.outlines) ? moved.outlines : []).filter(o => on(o) && o?.site !== true)
          .flatMap(o => (Array.isArray(o.points) ? o.points : [])),
        // ITS ROOFS, so a ROOF PLAN of holograms alone has a frame (24 Nov).
        ...(Array.isArray(moved.roofs) ? moved.roofs : []).filter(on)
          .flatMap(r => (Array.isArray(r?.points) ? r.points : [])),
      ].filter(pt => Number.isFinite(pt?.x) && Number.isFinite(pt?.z))
        .map(pt => F.hologramPoint(holo, pt));
    });
  };

  // EVERY SHOWN HOLOGRAM'S ITEMS OF ONE KIND ('walls', 'roofs', ...) on the
  // levels they stand on in this drawing (a suite's MAIN FL is the shell's).
  // LAYOUT asks it to deal sheets for a drawing made of holograms alone (jb,
  // 24 Nov 2026). Levels only: the points are left in the hologram's feet.
  const itemsOn = (saved, key) => drawn(saved).flatMap(holo => {
    const list = levelsMoved(holo)[key];
    return Array.isArray(list) ? list.filter(Boolean) : [];
  });

  // ── ELEVATIONS AND SECTIONS (hologram PR 5) ──────────────────────────────
  //
  // The cut painter reads a drawing in its own feet, so the hologram goes in
  // MOVED: every point of the copy (anything carrying an x and a z) through
  // its placement. Lengths along a wall -- an opening's offset, a piece's
  // run -- do not move, and a turn does not change them.
  //
  // A fixture's own left and right, changed over in place (FLIP's too).
  const handSwapped = f => {
    if (f.attach === 'left' || f.attach === 'right') f.attach = f.attach === 'left' ? 'right' : 'left';
    if (f.bowls === 'right' || f.bowls === 'left') f.bowls = f.bowls === 'right' ? 'left' : 'right';
    const o = f.overhang;
    if (o && typeof o === 'object' && (o.left != null || o.right != null)) {
      const next = { ...o };
      delete next.left; delete next.right;
      if (o.right != null) next.left = o.right;
      if (o.left != null) next.right = o.left;
      f.overhang = next;
    }
    return f;
  };
  // A MIRRORED HOLOGRAM TURNS ITS RECORDS OVER TOO (17 Oct). Its points go
  // through the mirror like any other, but a wall keeps start and end, so
  // the left of its line is now its right: a face line, a fixture's side and
  // a door's swing are all named by that left, and each is flipped so the
  // cut painter stands them where the plan shows them.
  //
  // AND THE REST OF WHAT HAS A HAND (the full audit, 25 Dec 2026), as FLIP
  // turns it on the drawing itself (model/09): an arc bends the other way, a
  // stair that turned left turns right, a corner cabinet and a sink's bowls
  // change ends, and what hangs on a wall by its side -- a sign, a window
  // well, an electric symbol -- crosses with it. Turned or mirrored, an
  // elevator's door faces where the shaft was carried, and a deck stair runs
  // the way its deck went: its `dir` is a direction, and was moved as a point.
  const placed = (holo, value) => {
    const F = window.DraftDrawingFormat;
    const flipped = holo?.flip === true;
    const vec = ({ dx, dz }) => {
      const o = F.hologramPoint(holo, { x: 0, z: 0 }), p = F.hologramPoint(holo, { x: dx, z: dz });
      return { dx: p.x - o.x, dz: p.z - o.z };
    };
    const walk = v => {
      if (Array.isArray(v)) return v.map(walk);
      if (!v || typeof v !== 'object') return v;
      const out = {};
      Object.keys(v).forEach(key => {
        if (key === 'dir' && Number.isFinite(v.dir?.x) && Number.isFinite(v.dir?.z)) {
          const d = vec({ dx: v.dir.x, dz: v.dir.z });
          out.dir = { ...v.dir, x: d.dx, z: d.dz };
        } else out[key] = walk(v[key]);
      });
      if (flipped && Number(v.bulge)) out.bulge = -v.bulge;
      if (Number.isFinite(v.x) && Number.isFinite(v.z)) {
        const p = F.hologramPoint(holo, v);
        out.x = p.x; out.z = p.z;
      }
      return out;
    };
    const moved = walk(value);
    const EL = window.DraftElevators;
    if (EL && Array.isArray(moved?.elevators)) {
      moved.elevators = moved.elevators.map(e => (e ? { ...e, ...EL.carried(e, vec) } : e));
    }
    if (holo?.flip !== true || !moved || typeof moved !== 'object' || Array.isArray(moved)) return moved;
    const other = { left: 'right', right: 'left' };
    if (Array.isArray(moved.walls)) {
      moved.walls = moved.walls.map(w => (w && other[w.refLine] ? { ...w, refLine: other[w.refLine] }
        : w && Number(w.offsetFt) ? { ...w, offsetFt: -Number(w.offsetFt) } : w));
    }
    if (Array.isArray(moved.fixtures)) {
      moved.fixtures = moved.fixtures.map(f => (f && Number.isFinite(f.side) ? handSwapped({ ...f, side: -f.side }) : f));
    }
    ['signs', 'windowWells', 'electricDevices'].forEach(key => {
      if (Array.isArray(moved[key])) moved[key] = moved[key].map(i => (i && Number.isFinite(i.side) ? { ...i, side: -i.side } : i));
    });
    if (Array.isArray(moved.stairs)) {
      moved.stairs = moved.stairs.map(st => (st && other[st.turn] ? { ...st, turn: other[st.turn] } : st));
    }
    if (Array.isArray(moved.fenestrations)) {
      moved.fenestrations = moved.fenestrations.map(o => (o ? { ...o, swingFlip: o.swingFlip !== true } : o));
    }
    return moved;
  };
  // A raster dash: a fine checker knocked out of a pass breaks every line in
  // it, whatever its slope -- the cut painter strokes solid, and DEMO reads
  // dashed on every other drawing of the set.
  let checker = null;
  const dashPattern = ctx => {
    if (!checker) {
      checker = document.createElement('canvas');
      checker.width = checker.height = 8;
      const c = checker.getContext('2d');
      c.fillStyle = '#000';
      c.fillRect(0, 0, 4, 4);
      c.fillRect(4, 4, 4, 4);
    }
    return ctx.createPattern(checker, 'repeat');
  };
  // Paint every shown hologram of `saved` into an elevation or section, in
  // that drawing's frame -- called from the cut painter's `opts.underlay`,
  // after its ground and before its own lines, so the new work is drawn over
  // the existing house and hides what stands behind it. env:
  // { show: { existing, demo }, paperColor }.
  // ── A SUITE TAKES THE FLOOR'S HEIGHTS ─────────────────────────────────────
  //
  // Movie, 20 Oct: "the HEIGHTS won't really need to be determined until it
  // is place onto a plan and it will take the floor and ceiling height and
  // fit itself into that height". The floors it stands on are the shell's,
  // and so are the numbers that stack them: each floor's wall height and
  // floor package (levelAssemblies), a split's row (sectionTable, buildType)
  // and the foundation's attachment. Its own file's levels fill in only a
  // floor the shell has none of. A wall's top in a cut is its storey's, so
  // handing the env these is the whole fit -- no wall is rewritten.
  const SHELL_HEIGHT_KEYS = ['levelAssemblies', 'sectionTable', 'buildType', 'zoneHeights',
    'foundationAttachment', 'foundationAttachmentIn', 'foundationLadderIn', 'elevationDatum'];
  const shellHeights = saved => {
    const out = {};
    SHELL_HEIGHT_KEYS.forEach(key => { out[key] = saved?.[key]; });
    return out;
  };
  const shellLevels = (holo, saved) => {
    const F = window.DraftDrawingFormat;
    const source = holo.source || {};
    const own = F.levels ? F.levels(source.levels) : (source.levels || []);
    const host = F.levels ? F.levels(saved.levels) : (saved.levels || []);
    return [...host, ...own.filter(l => !host.some(hl => hl.id === l.id))];
  };
  // A FILE MADE AS A SUITE (RESIDENTIAL / COMMERCIAL, 20 Oct) fits the floor
  // even while it is still a blue hologram.
  const isSuiteFile = holo => Boolean(window.DraftDrawingFormat?.suiteKind?.(holo?.source?.suiteKind));

  // IN FRONT OR BEHIND, FROM WHERE THIS ELEVATION STANDS (Movie, 21 Oct: the
  // PHASE 1 hologram's roof "doesn't show in the E1 top layer position").
  // A hologram goes down under the drawing, which is right while it stands
  // behind; from E1 PHASE 1 is the NEARER building, and the PHASE 2 gable
  // painted over it left only its eaves and a sliver of hip. So each hologram
  // is weighed whole: every point of it at least as near the viewer (the
  // +dirVec side) as the drawing's nearest wall, give or take a wall's
  // thickness where the two meet, and it goes on OVER the building. A suite
  // inside the shell is never wholly in front of it, so it stays under.
  const FRONT_TOL_FT = 2;
  const nearSpan = (walls, cut) => {
    const d = cut.dirVec, o = cut.startPt;
    let lo = Infinity, hi = -Infinity;
    walls.forEach(wall => [wall?.start, wall?.end].forEach(p => {
      if (!p) return;
      const v = (p.x - o.x) * d.x + (p.z - o.z) * d.z;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }));
    return lo <= hi ? { lo, hi } : null;
  };
  const standsInFront = (holo, saved, cut) => {
    if (!cut?.dirVec || !cut?.startPt) return false;
    const own = nearSpan((saved?.walls || []).filter(wall => Number(wall?.levelId) >= 0), cut);
    const it = nearSpan(placed(holo, parts(holo).existing.walls || []), cut);
    return Boolean(own && it && it.lo >= own.hi - FRONT_TOL_FT);
  };

  // ── NOTHING BEHIND THE CUT (jb, 3 Dec 2026, North Point S1: "the PHASE 1
  // hologram is showing in the section view (should be behind where the cut
  // line shows)") ──────────────────────────────────────────────────────────
  //
  // A hologram the cut line crosses is cut, and its parts past the cut are
  // seen, by the section painter's own rules. One it does NOT cross was
  // handed to drawElevationView whole -- "standing outside the model looking
  // at it" -- with no word on which side of the line it stood, so PHASE 1,
  // every wall of it on the viewer's side of S1, was drawn as an elevation
  // over the cut through PHASE 2. A hologram (or a suite in one) whose every
  // wall stands on the viewer's side of the cut (the dirVec side) is behind
  // the one looking and is left out of the view, as a wall of the house
  // behind the cut is. E1-E4 stand outside every hologram, so they lose none.
  const BEHIND_TOL_FT = 0.01;
  const behindCut = (holo, cut) => {
    if (!cut?.dirVec || !cut?.startPt) return false;
    const span = nearSpan(placed(holo, parts(holo).existing.walls || []), cut);
    return Boolean(span && span.lo > BEHIND_TOL_FT);
  };
  const seenFrom = (saved, cut) => drawn(saved).filter(holo => !behindCut(holo, cut));

  const paintCut = (ctx, w, h, cut, saved, frame, env = {}) => {
    // A HOLOGRAM'S OWN SUITES BEFORE ITS SHELL (Movie, 20 Oct: "the EXT
    // WALL isn't showing ... only showing up on the HOLOGRAM that has a
    // HOLOGRAM SHELL - phase 1 and also the SUITES within that shell" -- "it
    // is working in the CURRENT PHASE 2"). Each elevation pass paints its own
    // faces over what is under it, so the shell has to go on last, over its
    // suites, the order this drawing's own shell takes over its suites: drawn
    // shell-first, a suite's back and side walls painted over the shell's
    // front face and left it a bare outline round its windows.
    // `env.front`: true paints only the holograms standing in front, false
    // only those behind; a nested one goes with the hologram it came in.
    const front = new Set(shown(saved).filter(holo => standsInFront(holo, saved, cut)).map(holo => String(holo.id)));
    const top = holo => String(holo.id).split('/')[0];
    const all = seenFrom(saved, cut).filter(holo => env.front == null || front.has(top(holo)) === env.front);
    // FAR ONES FIRST, NEAR ONES LAST (jb, 25 Nov 2026: on the PHASE master
    // plan turned so E1 looks along the row, "the FRONT Elevation ... looks
    // like it cutting through end of suite 1 near suite 2"). Each pass paints
    // its faces over what is under it, so the passes went in the file's order
    // and PHASE2, standing BEHIND PHASE1 from E1, was painted over it -- its
    // far end, where it meets PHASE1, drawn as if it were the front. Every
    // hologram now goes in by how near its nearest wall stands to the viewer
    // (the cut's dirVec points at the viewer), a nested one with the hologram
    // it came in, its suites still before its shell.
    const nearest = new Map();
    const nearOf = holo => {
      const id = top(holo);
      if (!nearest.has(id)) {
        const owner = shown(saved).find(item => String(item.id) === id) || holo;
        const span = cut?.dirVec && cut?.startPt ? nearSpan(placed(owner, parts(owner).existing.walls || []), cut) : null;
        nearest.set(id, span ? span.hi : -Infinity);
      }
      return nearest.get(id);
    };
    const order = new Map(all.map((holo, i) => [holo, i]));
    const list = [...all].sort((a, b) => (nearOf(a) - nearOf(b))
      || (top(a) === top(b) ? (b.nested ? 1 : 0) - (a.nested ? 1 : 0) : 0)
      || (order.get(a) - order.get(b)));
    const CV = window.DraftCutView;
    const CE = window.DraftCutViewEnv;
    const F = window.DraftDrawingFormat;
    if (!list.length || !CV || !CE || !F || !frame || !cut) return false;
    const show = { existing: true, demo: true, ...(env.show || {}) };
    if (!show.existing && !show.demo) return false;
    const { ink: inkCanvas, mask: maskCanvas } = canvasesFor(ctx.canvas);
    const W = inkCanvas.width, H = inkCanvas.height;
    const ink = inkCanvas.getContext('2d');
    const extra = maskCanvas.getContext('2d');
    const clear = c => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, W, H);
      c.setTransform(ctx.getTransform());
    };
    clear(ink);
    const paperColor = env.paperColor || '#ffffff';
    // In the drawing's own inks, so a night page gets night faces.
    const pass = { hologram: true, frame, paperColor, inkScale: env.inkScale, textSize: env.textSize, ...(env.colors ? { colors: env.colors } : {}) };
    let drew = false;
    const info = shared(saved);
    // A SUITE IN THE DRAWING'S OWN INKS, straight onto the target, less the
    // walls the shell has taken (their windows come with the shell's).
    let suiteDrew = false;
    if (show.existing) {
      list.filter(isSuite).forEach(holo => {
        try {
          // THE SHELL'S HEIGHTS: a suite stands on the shell's floor, at the
          // shell's elevation -- its own file's levels fill in only what the
          // shell has none of.
          const levels = shellLevels(holo, saved);
          const cutEnv = CE.buildCutViewEnv(
            { ...placed(holo, lessBalconies(suiteExisting(holo, parts(holo).existing, info), info)), ...shellHeights(saved) }, levels);
          if (cutEnv) { CV.drawCutView(cutEnv, ctx, w, h, cut, pass); suiteDrew = true; }
        } catch (error) {
          console.warn(`suite ${holo.name || holo.id} could not be drawn in ${cut.name}`, error);
        }
      });
    }
    // WHAT IS WAITING ON THE SCRATCH, laid on in its tint. Once at the end --
    // and before a SHELL, which goes straight onto the target: the far
    // buildings must be down before the near one is painted over them.
    const lay = () => {
      if (!drew) return;
      ink.setTransform(1, 0, 0, 1, 0, 0);
      extra.setTransform(1, 0, 0, 1, 0, 0);
      extra.globalCompositeOperation = 'copy';
      extra.drawImage(inkCanvas, 0, 0);
      extra.globalCompositeOperation = 'source-over';
      ink.globalCompositeOperation = 'screen';
      ink.fillStyle = BLUE;
      ink.fillRect(0, 0, W, H);
      ink.globalCompositeOperation = 'multiply';
      ink.fillStyle = PALE;
      ink.fillRect(0, 0, W, H);
      ink.globalCompositeOperation = 'destination-in';
      ink.drawImage(maskCanvas, 0, 0);
      ink.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha *= ALPHA;
      ctx.drawImage(inkCanvas, 0, 0);
      ctx.restore();
      clear(ink);
      drew = false;
      laid = true;
    };
    let laid = false;
    list.filter(holo => !isSuite(holo)).forEach(holo => {
      try {
        const split = parts(holo);
        const source = holo.source || {};
        if (isShell(holo)) {
          if (!show.existing) return;
          lay();
          const shellEnv = CE.buildCutViewEnv(placed(holo, split.existing), F.levels ? F.levels(source.levels) : (source.levels || []));
          if (shellEnv) { CV.drawCutView(shellEnv, ctx, w, h, cut, pass); laid = true; }
          return;
        }
        // A SUITE FILE STILL BLUE fits the floor it is stood on all the same.
        const fits = isSuiteFile(holo);
        const levels = fits ? shellLevels(holo, saved)
          : (F.levels ? F.levels(source.levels) : (source.levels || []));
        const heights = fits ? shellHeights(saved) : {};
        if (show.existing) {
          const cutEnv = CE.buildCutViewEnv({ ...placed(holo, split.existing), ...heights }, levels);
          if (cutEnv) { CV.drawCutView(cutEnv, ink, w, h, cut, pass); drew = true; }
        }
        const out = split.demo;
        if (show.demo && (out.walls.length || out.fenestrations.length)) {
          // The demo parts alone, dashed, then laid onto the ink.
          clear(extra);
          const demoEnv = CE.buildCutViewEnv({ ...placed(holo, { ...source, walls: out.walls,
            fenestrations: out.fenestrations, fixtures: out.fixtures, roofs: [], floors: [] }), ...heights }, levels);
          if (demoEnv) {
            CV.drawCutView(demoEnv, extra, w, h, cut, pass);
            extra.setTransform(1, 0, 0, 1, 0, 0);
            extra.globalCompositeOperation = 'destination-out';
            extra.fillStyle = dashPattern(extra);
            extra.fillRect(0, 0, W, H);
            extra.globalCompositeOperation = 'source-over';
            ink.save();
            ink.setTransform(1, 0, 0, 1, 0, 0);
            ink.drawImage(maskCanvas, 0, 0);
            ink.restore();
            drew = true;
          }
        }
      } catch (error) {
        console.warn(`hologram ${holo.name || holo.id} could not be drawn in ${cut.name}`, error);
      }
    });
    lay();
    return laid || suiteDrew;
  };

  // The cut painter's options for a drawing that may carry a hologram: its
  // `underlay` and, with NEW off, `underlayOnly`. Nothing at all when there
  // is no hologram to show, so a plain drawing paints exactly as before.
  // ── WHERE THE HOLOGRAMS STAND IN A CUT VIEW, ALL OF THEM TOGETHER (jb, 24
  // Nov 2026: a file built of PHASE 1/2/3 SUITES and nothing else -- "the
  // layout views aren't showing and the elevations aren't being produced") ──
  //
  // A hologram's pass is drawn in the frame of the drawing it sits under, and
  // a drawing with no walls of its own sets no frame: the elevation said "the
  // cut line crosses no walls" over three buildings. cut-view.js now frames
  // such a view from these instead -- the union of each hologram's own
  // cutViewExtents, built from the same env its pass is drawn from, so the
  // frame and the drawing agree. LAYOUT sizes a viewport from them too.
  const cutExtents = (cut, saved) => {
    const CV = window.DraftCutView;
    const CE = window.DraftCutViewEnv;
    const F = window.DraftDrawingFormat;
    if (!cut || !CV || !CE || !F || typeof CV.cutViewExtents !== 'function') return null;
    const info = shared(saved);
    const boxes = [];
    seenFrom(saved, cut).forEach(holo => {
      try {
        let built = null;
        if (isSuite(holo)) {
          built = CE.buildCutViewEnv({ ...placed(holo, lessBalconies(suiteExisting(holo, parts(holo).existing, info), info)),
            ...shellHeights(saved) }, shellLevels(holo, saved));
        } else {
          const suiteFile = isSuiteFile(holo) && !isShell(holo);
          const source = holo.source || {};
          const levels = suiteFile ? shellLevels(holo, saved)
            : (F.levels ? F.levels(source.levels) : (source.levels || []));
          built = CE.buildCutViewEnv({ ...placed(holo, parts(holo).existing), ...(suiteFile ? shellHeights(saved) : {}) }, levels);
        }
        if (!built || !(built.walls() || []).some(wall => wall.levelId > 0)) return;
        const box = CV.cutViewExtents(built, cut);
        if (box && [box.uMin, box.uMax, box.yTop, box.yBottom].every(Number.isFinite)) boxes.push(box);
      } catch (error) {
        console.warn(`hologram ${holo.name || holo.id} could not be measured in ${cut.name}`, error);
      }
    });
    if (!boxes.length) return null;
    const lo = key => Math.min(...boxes.map(box => box[key]));
    const hi = key => Math.max(...boxes.map(box => box[key]));
    return {
      uMin: lo('uMin'), uMax: hi('uMax'), yTop: hi('yTop'), yBottom: lo('yBottom'),
      yTopDrawn: hi('yTopDrawn'), yBottomDrawn: lo('yBottomDrawn'), grade: boxes[0].grade,
    };
  };

  const cutOptions = (ctx, w, h, cut, saved, env = {}) => {
    if (!drawn(saved).length) return {};
    const show = { existing: true, demo: true, new: true, ...(env.show || {}) };
    return {
      // Asked only when the drawing has nothing of its own in the view.
      hologramExtents: () => cutExtents(cut, saved),
      underlay: frame => paintCut(ctx, w, h, cut, saved, frame, { ...env, show, front: frame?.section ? null : false }),
      overlay: frame => paintCut(ctx, w, h, cut, saved, frame, { ...env, show, front: true }),
      ...(show.new ? {} : { underlayOnly: true }),
    };
  };

  // ── EVERY EDGE A HOLOGRAM DRAWS ON A LEVEL, PLACED (jb, 10 Nov 2026: a
  // DUPLEX hologram of a shape and two lines on the SITE plan "wasn't able
  // to grab and move those lines") ────────────────────────────────────────
  //
  // The page picked a hologram by its walls alone, so a hologram with no
  // walls -- an outline, a shape, a line traced on a shelf -- could be seen
  // and never grabbed. Its walls, lines, outlines (not the lot, which is
  // REGISTRATION's) and shapes on `levelId`, each as segments where it
  // stands on this drawing, for the pick, the box and the corners.
  const edgesOn = (holo, levelId) => {
    const F = window.DraftDrawingFormat;
    const src = levelsMoved(holo);
    const on = item => item && Number(item.levelId) === Number(levelId);
    const place = pt => F.hologramPoint(holo, pt);
    const seg = (a, b) => (Number.isFinite(a?.x) && Number.isFinite(b?.x) ? [{ start: place(a), end: place(b) }] : []);
    const loop = (points, open) => {
      const pts = (Array.isArray(points) ? points : []).filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.z));
      return pts.flatMap((a, i) => (open && i === pts.length - 1 ? [] : seg(a, pts[(i + 1) % pts.length])));
    };
    return [
      ...(parts(holo).existing.walls || []).filter(on).flatMap(w => seg(w.start, w.end)),
      ...(src.lines || []).filter(on).flatMap(l => seg(l.start, l.end)),
      ...(src.outlines || []).filter(o => on(o) && o.site !== true).flatMap(o => loop(o.points, o.open === true)),
      ...(src.shapes || []).filter(on).flatMap(sh => loop(sh.points, false)),
    ];
  };

  window.DraftHologram = Object.freeze({
    edgesOn, hostBalconies, lessBalconies,
    BLUE, PALE, ALPHA, VIEWS, COLOURS, colourOf, colourIndex, nextColour, fileOf,
    planViewFor, parts, shapes, wallThicknessFt, paint, paintListing, framePoints, below, belowPoints, paintBelow,
    placed, paintCut, cutOptions, cutExtents, itemsOn, standsInFront, isSuite, isShell, shared, hostOpenings, suiteWalls, clashes, suiteSnap, levelsMoved, suiteNear,
    drawn, siteLots, lotShown, suiteSuperNodes, shelfSuperNodes, suiteEndLines, suiteLineSnap,
    LAYER_GROUPS, TEXT_OFF, WORDS, layerSetFor, layersOffFor,
  });
})();
