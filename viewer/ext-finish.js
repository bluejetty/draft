// EXT FINISH ON THE 3D PAGE (jb, 3 Dec 2026: "in that 3D program i'd like to
// expand it with a EXT FINISH type area where the user can change the
// finishes either ALL a certain type change or change induvidual peices";
// "make this EXT FINISH area even slicker than the one we have ... super
// simple for the user"; "also ipad friendly").
//
// For someone who has never used the program: open EXT FINISH, tap a part of
// the outside of the house, it lights up and is named in words (FRONT GABLE,
// ROOF · LEFT), then tap a material and a colour. THIS PIECE changes the one
// part, ALL changes every part of the same kind (ALL H. SIDING). UNDO steps
// back, RESET TO ORIGINAL puts the house back as it was drawn.
//
// It changes the faces on screen only (the house as built, viewer/house-mesh.js
// faces): `finish` and `colour` of the faces of the piece. Works the same on a
// locked copy (locked-copy.js), which has no drawing, only the built house.
//
// PIECES are worked out from the faces once a house is open:
//   walls   the finish skins (kind finish) and gable ends: one piece per wall
//           plane, level and finish as drawn. The small faces round a window
//           or at a corner go with the plane they sit against.
//   roof    one piece per roof plane.
//   doors   one piece per door; fascia, soffit and window frames one piece each.
//
// LEVEL CUTS AND SPLIT AT HEIGHT (jb, 4 Dec 2026: "see how the seperation
// lines are vert. can we make them horiz. i'd like the height to be
// changeable .. might need 2 surfaces for an area"; "maybe those lines for
// seperating the window can go horiz instead of vert and those small area
// can be 'colored' seperately"; "go ahead with everything"). A wall plane is
// cut LEVEL at each window's head and sill (and a door's head) into PARTS --
// ABOVE WINDOW, BESIDE WINDOW, BELOW WINDOW -- each tapped and changed on its
// own. SPLIT AT HEIGHT adds a level line of the customer's own across the
// wall (a stone wainscot at 3'-0"): - / + by the inch, typed, or dragged on
// the house; REMOVE SPLIT joins the two again; with ALL on, every wall of
// that finish splits at one height. The picked part is outlined round its
// own edge only. The cuts are made here, on the faces shown (the house as
// built is not touched), so a locked copy splits the same way.
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const V = () => window.DraftViewer;
  const WT = () => window.DraftWallTypes;

  const hex = rgb => `#${rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
  const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  // WHAT A CUSTOMER CAN PICK. Wall materials are the drafter's own finishes
  // (wall-types.js); each comes with eight colours.
  const LIGHTS = ['#f4f2ec', '#d4d7da', '#e8dcc2', '#9aa79a', '#5f7487', '#4a5058', '#7a3b2e', '#2b2d30'];
  const MATERIALS = [
    { id: 'siding_h', label: 'SIDING', colours: LIGHTS },
    { id: 'siding_v_bb', label: 'BOARD & BATTEN', colours: LIGHTS },
    { id: 'shake', label: 'SHAKE', colours: ['#a88864', '#8a6a4a', '#6f5238', '#c2a27a', '#9a9a92', '#5f6a6a', '#4a5058', '#2b2d30'] },
    { id: 'stucco', label: 'STUCCO', colours: ['#f4f2ec', '#e8e2d4', '#e8dcc2', '#d4d7da', '#b8b2a6', '#9aa79a', '#807e7a', '#5a5650'] },
    { id: 'brick', label: 'BRICK', colours: ['#9c4a34', '#7a3b2e', '#b5694a', '#8a5a44', '#c9b79c', '#6b6b6b', '#4a3a34', '#d8cfc4'] },
    { id: 'ledgestone', label: 'STONE', colours: ['#70767c', '#80858a', '#9b9387', '#b8ad9b', '#5e5a52', '#8c7d6a', '#a7a29a', '#4e5256'] },
  ];
  const TRIM = ['#f4f2ec', '#d4d7da', '#e8dcc2', '#4a5058', '#2b2d30', '#5f7487', '#7a3b2e', '#3f5a4a'];
  const COLOURS = {
    roof: ['#4a5058', '#2b2d30', '#5a4a3e', '#6b6b6b', '#7a3b2e', '#3f5a4a', '#8a8f94', '#a07850'],
    fascia: TRIM, soffit: TRIM, frame: TRIM,
    door: ['#4a5058', '#2b2d30', '#7a3b2e', '#3f5a4a', '#5f7487', '#f4f2ec', '#a88864', '#c9a227'],
  };
  // The look of each material tile (CSS), so the tiles read at a glance.
  const TILE = {
    siding_h: 'repeating-linear-gradient(0deg,#cfd3d6 0 7px,#b9bec2 7px 8px)',
    siding_v_bb: 'repeating-linear-gradient(90deg,#d6d9dc 0 12px,#b9bec2 12px 15px)',
    shake: 'repeating-linear-gradient(90deg,#8a6a4a 0 8px,#6f5238 8px 9px)',
    stucco: 'radial-gradient(#e9e2d4 1px,#d9d0bd 2px) 0 0/5px 5px',
    brick: 'repeating-linear-gradient(0deg,#9c4a34 0 9px,#d8cfc4 9px 11px)',
    ledgestone: 'repeating-linear-gradient(0deg,#80858a 0 4px,#5e5a52 4px 5px,#9b9387 5px 9px,#5e5a52 9px 10px)',
  };
  const CAT = { finish: 'wall', gable: 'wall', roof: 'roof', fascia: 'fascia', soffit: 'soffit', door: 'door', frame: 'frame' };
  const ONE_PIECE = { fascia: 'FASCIA', soffit: 'SOFFIT', frame: 'WINDOW FRAMES' };


  const IN = 1 / 12;        // an inch, in feet
  const NEAR = 0.02;        // two level lines this close are one
  const SPLIT_DEFAULT_FT = 3;

  // THE HOUSE AS BUILT, kept so every change starts again from it.
  let orig = [];            // the face objects as built (fid = index)
  let kept = [];            // fid -> { pts, seams, finish, colour, tex } as built
  let basePieces = [];      // the pieces as built: { key, cat, name, fids, finish0, plane? }
  let planes = new Map();   // wall plane key -> { key, n, u, floor, lo, hi, auto:[y], windows:[{lo,hi}] }
  // WHAT THE CUSTOMER HAS DONE: splits and looks, nothing else.
  let splits = [];          // { id, grp, plane, h } h ft above the plane's floor
  let looks = new Map();    // part key -> { finish?, colour? }
  let nextSplit = 1;
  // WHAT IS ON SCREEN NOW, made from the two.
  let pieces = [];          // { id, key, cat, name, fids, finish0, plane?, lo?, hi?, loId?, hiId? }
  let pieceOf = new Map();  // fid -> piece
  let srcOf = [];           // fid -> the as-built face it was cut from
  let cutsOf = new Map();   // fid -> [{ i, y }] the edges a level cut made
  let undo = [];
  let picked = null;
  let all = false;
  let outlineCache = null;

  // ── GEOMETRY ────────────────────────────────────────────────────────────
  function normalOf(pts) {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      nx += (p.y - q.y) * (p.z + q.z); ny += (p.z - q.z) * (p.x + q.x); nz += (p.x - q.x) * (p.y + q.y);
    }
    const area = Math.hypot(nx, ny, nz) / 2;
    const l = area * 2 || 1;
    return { x: nx / l, y: ny / l, z: nz / l, area };
  }
  const centroid = pts => {
    const c = { x: 0, y: 0, z: 0 };
    pts.forEach(p => { c.x += p.x; c.y += p.y; c.z += p.z; });
    return { x: c.x / pts.length, y: c.y / pts.length, z: c.z / pts.length };
  };
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  // A gable end can carry its finish as `wears` only.
  const finishId = f => (typeof f.finish === 'string' ? f.finish : typeof f.wears === 'string' ? f.wears : null);

  // Which side of the house a direction faces, from the front (frontYaw:
  // the camera's yaw standing in front; yaw 0 sits at +z).
  function sideOf(n) {
    if (Math.hypot(n.x, n.z) < 0.2) return null;
    const yaw = (Math.atan2(n.x, n.z) * 180 / Math.PI + 360) % 360;
    const rel = (yaw - V().frontYaw() + 360 + 45) % 360;
    return ['FRONT', 'RIGHT', 'BACK', 'LEFT'][Math.floor(rel / 90)];
  }

  // A face cut LEVEL at y: the part below (keepBelow) or above. Each corner
  // carries what its edge (to the next corner) is: `seam` (not inked, as
  // house-mesh blendSeams left it) and `cut` (the height, for an edge the
  // cut made).
  function clipY(pts, info, y, keepBelow) {
    const inside = p => (keepBelow ? p.y <= y + 1e-6 : p.y >= y - 1e-6);
    let out = [], oi = [];
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b);
      if (ia) { out.push(a); oi.push(info[i]); }
      if (ia !== ib) {
        const t = (y - a.y) / (b.y - a.y);
        const x = { x: a.x + (b.x - a.x) * t, y, z: a.z + (b.z - a.z) * t };
        out.push(x);
        oi.push(ia ? { seam: false, cut: y } : info[i]);
      }
    }
    // A corner twice over: the later says what its edge is.
    const same = (p, q) => Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - q.y) < 1e-6 && Math.abs(p.z - q.z) < 1e-6;
    const P = [], I = [];
    out.forEach((p, i) => {
      if (P.length && same(P[P.length - 1], p)) { P[P.length - 1] = p; I[I.length - 1] = oi[i]; return; }
      P.push(p); I.push(oi[i]);
    });
    if (P.length > 1 && same(P[P.length - 1], P[0])) { P.pop(); I.pop(); }
    out = P; oi = I;
    return { pts: out, info: oi };
  }

  // ── PIECES AS BUILT ─────────────────────────────────────────────────────
  function build() {
    const v = V(), st = v.state;
    orig = []; kept = []; basePieces = []; planes = new Map();
    splits = []; looks = new Map(); undo = []; picked = null; all = false; nextSplit = 1;
    pieces = []; pieceOf = new Map(); srcOf = []; cutsOf = new Map(); outlineCache = null;
    const base = st.whole && st.whole.faces;
    if (!base) { $('extfin-open').disabled = true; return; }
    orig = base.slice();
    const b = st.whole.bounds || st.bounds;
    const mid = b ? { x: (b.lo.x + b.hi.x) / 2, y: (b.lo.y + b.hi.y) / 2, z: (b.lo.z + b.hi.z) / 2 } : { x: 0, y: 0, z: 0 };
    const levelName = new Map((st.groups || []).map(g => [g.id, g.name]));
    const floorOf = new Map((st.groups || []).filter(g => Number.isFinite(g.floor)).map(g => [g.id, g.floor]));
    const byKey = new Map();
    const at = new Map();     // fid -> piece as built
    const add = (key, make, f) => {
      if (!byKey.has(key)) { const p = { key, fids: [], ...make() }; byKey.set(key, p); basePieces.push(p); }
      const p = byKey.get(key);
      p.fids.push(f.fid);
      at.set(f.fid, p);
    };
    // The planes walls and roofs are made of, from their big faces; the
    // small faces (window reveals, ends, edges) join the nearest of them.
    const planar = [];
    base.forEach((f, i) => {
      f.fid = i;
      kept[i] = { pts: f.pts, seams: f.seams, finish: f.finish, colour: f.colour ? f.colour.slice() : f.colour, tex: f.tex };
      const cat = CAT[f.kind];
      if (!cat || !f.pts || f.pts.length < 3) return;
      if (f.kind === 'door' && !f.swing) return;
      if (ONE_PIECE[cat]) { add(cat, () => ({ cat, name: ONE_PIECE[cat] }), f); return; }
      if (cat === 'door') {
        const d = f.swing.door || f.swing;
        const key = `door|${[d.ax, d.az, d.bx, d.bz].map(x => Math.round((x || 0) * 10)).join(',')}`;
        const n = { x: f.swing.nx || 0, y: 0, z: f.swing.nz || 0 };
        add(key, () => ({ cat, name: `${sideOf(n) || ''} DOOR`.trim() }), f);
        return;
      }
      const n = normalOf(f.pts), c = centroid(f.pts);
      // Outward: away from the middle of the house (roofs: upward).
      if (cat === 'roof' ? n.y < 0 : (n.x * (c.x - mid.x) + n.z * (c.z - mid.z)) < 0) { n.x = -n.x; n.y = -n.y; n.z = -n.z; }
      planar.push({ f, cat, n, c, d: n.x * c.x + n.y * c.y + n.z * c.z });
    });
    const found = [];
    const keyOf = (q, n, d) => [q.cat, q.cat === 'wall' ? q.f.group || '' : '', q.cat === 'wall' ? finishId(q.f) || q.f.kind : '',
      q.cat === 'wall' && q.f.kind === 'gable' ? 'g' : '', Math.round(n.x * 20), Math.round(n.y * 20), Math.round(n.z * 20),
      Math.round(d * 4)].join('|');
    const sameFamily = (q, pl) => pl.cat === q.cat && (q.cat !== 'wall'
      || (pl.group === (q.f.group || '') && pl.finish === (finishId(q.f) || q.f.kind) && pl.gable === (q.f.kind === 'gable')));
    planar.filter(q => q.n.area >= 1 && (q.cat === 'roof' || Math.abs(q.n.y) < 0.3)).forEach(q => {
      const key = keyOf(q, q.n, q.d);
      if (!found.some(pl => pl.key === key)) {
        found.push({ key, cat: q.cat, n: q.n, d: q.d, group: q.f.group || '', finish: finishId(q.f) || q.f.kind, gable: q.f.kind === 'gable' });
      }
    });
    const nameOf = pl => {
      const side = sideOf(pl.n);
      if (pl.cat === 'roof') return side ? `ROOF · ${side}` : 'ROOF · FLAT';
      if (pl.gable) return `${side || ''} GABLE`.trim();
      const level = levelName.get(pl.group);
      return `${side || ''} WALL${level ? ` · ${level}` : ''}`.trim();
    };
    const asPlane = pl => ({ cat: pl.cat, name: nameOf(pl), finish0: pl.finish, n: pl.n, group: pl.group });
    planar.forEach(q => {
      let best = null, gap = Infinity;
      found.forEach(pl => {
        if (!sameFamily(q, pl)) return;
        const g = Math.abs(pl.n.x * q.c.x + pl.n.y * q.c.y + pl.n.z * q.c.z - pl.d);
        const turn = 1 - (pl.n.x * q.n.x + pl.n.y * q.n.y + pl.n.z * q.n.z);
        const score = g + turn * 0.05;
        if (score < gap) { gap = score; best = pl; }
      });
      if (best && gap < 0.75) add(best.key, () => asPlane(best), q.f);
      else if (q.n.area >= 0.05 && (q.cat === 'roof' || Math.abs(q.n.y) < 0.5)) {
        const key = keyOf(q, q.n, q.d);
        add(key, () => asPlane({ cat: q.cat, n: q.n, gable: q.f.kind === 'gable', group: q.f.group || '', finish: finishId(q.f) || q.f.kind }), q.f);
      }
    });
    // Two parts with one name: the wall's finish as drawn says which, then
    // a number.
    const tally = () => { const m = new Map(); basePieces.forEach(p => m.set(p.name, (m.get(p.name) || 0) + 1)); return m; };
    let seen = tally();
    basePieces.forEach(p => {
      if (seen.get(p.name) > 1 && p.cat === 'wall' && p.finish0 && p.finish0 !== 'gable') p.name = `${p.name} · ${finishLabel(p.finish0)}`;
    });
    seen = tally();
    const count = new Map();
    basePieces.forEach(p => {
      if (seen.get(p.name) < 2) return;
      count.set(p.name, (count.get(p.name) || 0) + 1);
      p.name = `${p.name} ${count.get(p.name)}`;
    });
    // EACH WALL PLANE: where it runs, its floor, and the level lines its
    // windows give (the heads and sills, from the reveals: an upright face
    // across the wall that starts or stops inside its height).
    basePieces.filter(p => p.cat === 'wall').forEach(p => {
      const N = { x: p.n.x, y: 0, z: p.n.z };
      const nl = Math.hypot(N.x, N.z) || 1;
      N.x /= nl; N.z /= nl;
      let lo = Infinity, hi = -Infinity;
      const jambs = [];
      p.fids.forEach(fid => {
        const f = base[fid], m = normalOf(f.pts);
        const ys = f.pts.map(q => q.y);
        if (Math.abs(dot(m, N)) > 0.9) { lo = Math.min(lo, ...ys); hi = Math.max(hi, ...ys); return; }
        if (Math.abs(m.y) < 0.3 && Math.abs(dot(m, N)) < 0.3) jambs.push({ lo: Math.min(...ys), hi: Math.max(...ys) });
      });
      if (!(hi - lo > 0.1)) return;
      const auto = [];
      const addAuto = y => { if (y > lo + NEAR && y < hi - NEAR && !auto.some(a => Math.abs(a - y) < NEAR)) auto.push(y); };
      const windows = [];
      jambs.forEach(j => {
        const inside = j.lo > lo + NEAR || j.hi < hi - NEAR;
        if (!inside || !(j.hi - j.lo > 0.3)) return;
        addAuto(j.lo); addAuto(j.hi);
        if (!windows.some(w => Math.abs(w.lo - j.lo) < NEAR && Math.abs(w.hi - j.hi) < NEAR)) windows.push({ lo: j.lo, hi: j.hi });
      });
      auto.sort((a, b) => a - b);
      const floor = floorOf.has(p.group) ? floorOf.get(p.group) : null;
      const plane = { key: p.key, n: N, u: { x: -N.z, y: 0, z: N.x }, floor, lo, hi, auto, windows, name: p.name };
      planes.set(p.key, plane);
      p.plane = plane;
    });
    $('extfin-open').disabled = !basePieces.length;
    rebuild(null);
    // A customer's own saved picks (a copy they saved or sent back): on
    // again, over the house as drawn, so RESET still goes back to that.
    const mine = st.lockedFile && st.lockedFile.customer;
    if (mine && (Array.isArray(mine.edits) || Array.isArray(mine.splits))) restoreChoices(mine, { quiet: true });
    document.body.dataset.extfinChanges = String(edits().length);
    document.body.dataset.extfinSplits = String(splits.length);
  }

  // ── THE PARTS ON SCREEN: the house as built, cut and dressed ────────────
  const splitY = s => {
    const pl = planes.get(s.plane);
    return pl ? ref(pl) + s.h : NaN;
  };
  const ref = pl => (Number.isFinite(pl.floor) ? pl.floor : pl.lo);
  // Each wall plane's level lines, low to high, with what each is.
  function linesOf(pl) {
    const out = [{ y: pl.lo, id: 'b' }];
    pl.auto.forEach(y => out.push({ y, id: `w${Math.round(y * 96)}` }));
    splits.filter(s => s.plane === pl.key).forEach(s => {
      const y = splitY(s);
      if (y > pl.lo + NEAR && y < pl.hi - NEAR) out.push({ y, id: `s${s.id}` });
    });
    out.push({ y: pl.hi, id: 't' });
    out.sort((a, b) => a.y - b.y);
    // Two lines on one spot: the customer's own wins (it can be moved off).
    const keep = [];
    out.forEach(l => {
      const last = keep[keep.length - 1];
      if (last && Math.abs(l.y - last.y) < NEAR) {
        if (l.id[0] === 's' && last.id !== 'b') keep[keep.length - 1] = l;
        else if (l.id === 't') keep[keep.length - 1] = l;
        return;
      }
      keep.push(l);
    });
    return keep;
  }

  // A row's name from the openings beside it: a door stands on the floor.
  function rowLabel(pl, lo, hi) {
    const mid = (lo + hi) / 2;
    if (!pl.windows.length) return null;
    const door = w => w.lo < ref(pl) + 0.5;
    const word = pl.windows.every(door) ? 'DOOR' : 'WINDOW';
    if (pl.windows.some(w => mid > w.lo && mid < w.hi)) return `BESIDE ${pl.windows.filter(w => mid > w.lo && mid < w.hi).every(door) ? 'DOOR' : 'WINDOW'}`;
    if (pl.windows.every(w => mid >= w.hi)) return `ABOVE ${word}`;
    if (pl.windows.every(w => mid <= w.lo)) return `BELOW ${word}`;
    return 'BETWEEN WINDOWS';
  }

  // prev: the parts as they were (to carry each look on to the parts made
  // from it); null when the house is new.
  function rebuild(prev) {
    const v = V(), st = v.state;
    if (!orig.length) return;
    const faces = orig.slice();
    srcOf = orig.map((f, i) => i);
    cutsOf = new Map();
    const made = new Map(); // fid -> part key
    const newPieces = [];
    basePieces.forEach(bp => {
      const pl = bp.plane;
      if (!pl) {
        const p = { key: bp.key, cat: bp.cat, name: bp.name, finish0: bp.finish0, fids: bp.fids.slice() };
        bp.fids.forEach(fid => {
          const f = orig[fid], k = kept[fid];
          f.pts = k.pts; if (k.seams) f.seams = k.seams.slice(); else delete f.seams;
        });
        newPieces.push(p);
        return;
      }
      const lines = linesOf(pl);
      pl.lines = lines;
      const rows = [];
      for (let k = 0; k + 1 < lines.length; k += 1) {
        rows.push({ lo: lines[k].y, hi: lines[k + 1].y, loId: lines[k].id, hiId: lines[k + 1].id, fids: [] });
      }
      const rowAt = y => {
        for (let k = 0; k < rows.length; k += 1) if (y < rows[k].hi) return rows[k];
        return rows[rows.length - 1];
      };
      const cutYs = lines.slice(1, -1).map(l => l.y);
      bp.fids.forEach(fid => {
        const f = orig[fid], k = kept[fid];
        let pts = k.pts, info = pts.map((q, i) => ({ seam: !!(k.seams && k.seams[i]), cut: null }));
        const frags = [];
        const ys = pts.map(q => q.y);
        const fy0 = Math.min(...ys), fy1 = Math.max(...ys);
        cutYs.forEach(y => {
          if (!(y > fy0 + 1e-4 && y < fy1 - 1e-4) || !pts.length) return;
          const below = clipY(pts, info, y, true), above = clipY(pts, info, y, false);
          if (below.pts.length >= 3 && normalOf(below.pts).area > 1e-6) frags.push(below);
          pts = above.pts; info = above.info;
        });
        if (pts.length >= 3 && (!frags.length || normalOf(pts).area > 1e-6)) frags.push({ pts, info });
        if (!frags.length) frags.push({ pts: k.pts, info: k.pts.map((q, i) => ({ seam: !!(k.seams && k.seams[i]), cut: null })) });
        frags.forEach((fr, n) => {
          // A face left whole is the face as built; a cut one is new pieces,
          // the face as built kept as it was (the house built is not cut).
          let face;
          if (n === 0) { face = frags.length > 1 ? { ...f } : f; faces[fid] = face; } else { face = { ...f }; faces.push(face); srcOf.push(fid); }
          face.fid = n === 0 ? fid : faces.length - 1;
          face.pts = fr.pts;
          const seams = fr.info.map(x => !!x.seam);
          if (seams.some(Boolean)) face.seams = seams; else delete face.seams;
          const cuts = [];
          fr.info.forEach((x, i) => { if (x.cut != null) cuts.push({ i, y: x.cut }); });
          if (cuts.length) cutsOf.set(face.fid, cuts);
          // Which row: by its middle; a level face (a head, a sill) goes
          // with the wall it is the underside or the top of.
          const m = normalOf(fr.pts), c = centroid(fr.pts);
          rowAt(c.y - m.y * 0.01).fids.push(face.fid);
        });
      });
      const live = rows.filter(r => r.fids.length);
      const labels = live.map(r => rowLabel(pl, r.lo, r.hi));
      // Several rows of one name: LOWER / UPPER, or numbered from the bottom.
      const plain = ['LOWER', 'UPPER'], three = ['LOWER', 'MIDDLE', 'UPPER'];
      const group = new Map();
      labels.forEach((l, i) => { const g = l || ''; if (!group.has(g)) group.set(g, []); group.get(g).push(i); });
      const names = labels.slice();
      group.forEach((idx, l) => {
        if (idx.length === 1) return;
        idx.forEach((i, k) => {
          const tag = idx.length === 2 ? plain[k] : idx.length === 3 ? three[k] : `${k + 1}`;
          names[i] = l ? `${l} · ${tag}` : (idx.length <= 3 ? tag : `BAND ${tag}`);
        });
      });
      live.forEach((r, i) => {
        const key = `${pl.key}#${r.loId}~${r.hiId}`;
        newPieces.push({ key, cat: 'wall', name: live.length > 1 && names[i] ? `${bp.name} · ${names[i]}` : bp.name,
          finish0: bp.finish0, fids: r.fids, plane: pl, lo: r.lo, hi: r.hi, loId: r.loId, hiId: r.hiId });
        r.fids.forEach(fid => made.set(fid, key));
      });
    });
    // Each part takes the look of the part it came from.
    if (prev) {
      const next = new Map();
      newPieces.forEach(p => {
        if (looks.has(p.key)) { next.set(p.key, looks.get(p.key)); return; }
        if (!p.plane) return;
        const olds = prev.filter(o => o.plane === p.plane);
        const mid = (p.lo + p.hi) / 2;
        const from = (p.hiId[0] === 's' && olds.find(o => o.hiId === p.hiId))
          || (p.loId[0] === 's' && olds.find(o => o.loId === p.loId))
          || olds.find(o => mid >= o.lo && mid < o.hi);
        if (from && looks.has(from.key)) next.set(p.key, { ...looks.get(from.key) });
      });
      looks = next;
    }
    pieces = newPieces.map((p, id) => ({ ...p, id }));
    pieceOf = new Map();
    pieces.forEach(p => p.fids.forEach(fid => pieceOf.set(fid, p)));
    st.whole.faces = faces;
    outlineCache = null;
    dress();
  }

  // The looks on the faces: as built, then each part's own.
  function dress() {
    const faces = V().state.whole.faces;
    faces.forEach((f, fid) => {
      const k = kept[srcOf[fid]];
      if (!k || !pieceOf.has(fid)) return;
      f.finish = k.finish; f.colour = k.colour ? k.colour.slice() : k.colour; f.tex = k.tex;
      if (f.finish === undefined) delete f.finish;
      if (f.tex === undefined) delete f.tex;
    });
    pieces.forEach(p => {
      const look = looks.get(p.key);
      if (!look) return;
      p.fids.forEach(fid => {
        const f = faces[fid];
        if (look.finish && p.cat === 'wall' && look.finish !== finishId(f)) { f.finish = look.finish; f.tex = texFor(f); }
        if (look.colour) f.colour = rgbOf(look.colour);
      });
    });
    // A cut line is inked only where the two parts look different.
    const lookOf = fid => { const f = faces[fid]; return `${finishId(f) || ''}|${(f.colour || []).join(',')}`; };
    const byLine = new Map();
    pieces.forEach(p => {
      if (!p.plane || !p.fids.length) return;
      byLine.set(`${p.plane.key}@lo${p.loId}`, lookOf(p.fids[0]));
      byLine.set(`${p.plane.key}@hi${p.hiId}`, lookOf(p.fids[0]));
    });
    cutsOf.forEach((cuts, fid) => {
      const p = pieceOf.get(fid);
      if (!p || !p.plane) return;
      const f = faces[fid];
      const seams = f.pts.map((q, i) => !!(f.seams && f.seams[i]));
      cuts.forEach(({ i, y }) => {
        const line = (p.plane.lines || []).find(l => Math.abs(l.y - y) < 1e-6);
        const below = line && byLine.get(`${p.plane.key}@hi${line.id}`), above = line && byLine.get(`${p.plane.key}@lo${line.id}`);
        seams[i] = !!line && below === above;
      });
      if (seams.some(Boolean)) f.seams = seams; else delete f.seams;
    });
  }

  const faceOf = fid => V().state.whole.faces[fid];
  const nowFinish = p => finishId(faceOf(p.fids[0])) || null;
  const nowColour = p => hex(faceOf(p.fids[0]).colour || [200, 200, 200]);
  const materialOf = id => MATERIALS.find(m => m.id === id) || null;
  const finishLabel = id => {
    const m = materialOf(id);
    if (m) return m.label;
    const f = id && WT() && WT().finishById ? WT().finishById(id) : null;
    return f && f.label ? String(f.label).toUpperCase() : 'FINISH';
  };
  // The parts ALL reaches: walls of the same finish as it stands now, or
  // every part of the kind.
  function family(p) {
    if (p.cat !== 'wall') return pieces.filter(q => q.cat === p.cat);
    const id = nowFinish(p);
    return pieces.filter(q => q.cat === 'wall' && nowFinish(q) === id);
  }
  const targets = () => (picked ? (all ? family(picked) : [picked]) : []);

  // ── CHANGING ────────────────────────────────────────────────────────────
  function texFor(f) {
    if (f.tex) return f.tex;
    const n = normalOf(f.pts);
    const l = Math.hypot(n.x, n.z);
    if (l < 0.5) return f.tex;
    return { ax: { x: -n.z / l, z: n.x / l }, ox: f.pts[0].x, oz: f.pts[0].z };
  }

  const snapshot = () => ({ splits: splits.map(s => ({ ...s })), looks: new Map([...looks].map(([k, o]) => [k, { ...o }])),
    picked: picked ? picked.key : null });
  function remember() { undo.push(snapshot()); }
  function reselect(key) { picked = key ? pieces.find(p => p.key === key) || null : null; }

  function apply(change) {
    const list = targets();
    if (!list.length) return;
    remember();
    list.forEach(p => {
      const look = { ...(looks.get(p.key) || {}) };
      if (change.finish && p.cat === 'wall') look.finish = change.finish;
      if (change.colour) look.colour = change.colour;
      looks.set(p.key, look);
    });
    dress();
    changed();
  }

  function restore(snap) {
    splits = snap.splits.map(s => ({ ...s }));
    looks = new Map([...snap.looks].map(([k, o]) => [k, { ...o }]));
    rebuild(null);
    reselect(snap.picked);
  }

  function undoOne() {
    const step = undo.pop();
    if (!step) return;
    restore(step);
    changed();
  }

  function resetAll() {
    if (!splits.length && !looks.size) return;
    remember();
    const key = picked ? picked.key : null;
    splits = []; looks = new Map();
    rebuild(null);
    reselect(key);
    changed();
  }

  // The faces were changed: the painters take them again.
  function changed() {
    V().useFaces();
    paint();
    document.body.dataset.extfinChanges = String(edits().length);
    document.body.dataset.extfinSplits = String(splits.length);
    window.dispatchEvent(new Event('draft-viewer-finishes'));
  }

  // What differs from the house as drawn, face by face (for saving later).
  // With splits, the faces are those the splits make: choices() keeps both.
  function edits() {
    const out = [];
    V().state.whole.faces.forEach((f, fid) => {
      const k = kept[srcOf[fid]];
      if (!k || !pieceOf.has(fid)) return;
      const c0 = k.colour ? hex(k.colour) : '', c1 = f.colour ? hex(f.colour) : '';
      if (f.finish !== k.finish || c0 !== c1) out.push({ fid, finish: finishId(f), colour: c1 });
    });
    return out;
  }
  // The customer's choices to keep: the splits, then the looks face by face
  // on the faces those splits make.
  const choices = () => ({ splits: splits.map(s => ({ plane: s.plane, h: s.h, grp: s.grp })), edits: edits() });
  function restoreChoices(c, opts = {}) {
    if (!c || !orig.length) return;
    splits = []; looks = new Map(); nextSplit = 1;
    (Array.isArray(c.splits) ? c.splits : []).forEach(s => {
      if (!s || !planes.has(s.plane) || !Number.isFinite(s.h)) return;
      splits.push({ id: nextSplit++, grp: Number.isFinite(s.grp) ? s.grp : nextSplit, plane: s.plane, h: s.h });
    });
    rebuild(null);
    const faces = V().state.whole.faces;
    (Array.isArray(c.edits) ? c.edits : []).forEach(e => {
      const p = e && Number.isInteger(e.fid) ? pieceOf.get(e.fid) : null;
      if (!p || looks.has(p.key)) return;
      const look = {};
      if (typeof e.finish === 'string' && p.cat === 'wall' && materialOf(e.finish) && e.finish !== finishId(faces[e.fid])) look.finish = e.finish;
      if (typeof e.colour === 'string' && /^#[0-9a-f]{6}$/i.test(e.colour)) look.colour = e.colour.toLowerCase();
      if (look.finish || look.colour) looks.set(p.key, look);
    });
    dress();
    if (opts.quiet) return;
    V().useFaces();
    paint();
  }

  // ── SPLIT AT HEIGHT ─────────────────────────────────────────────────────
  // The customer's line on the picked part: its top if that is one, else
  // its bottom.
  function activeSplit() {
    if (!picked || !picked.plane) return null;
    const id = picked.hiId[0] === 's' ? picked.hiId : picked.loId[0] === 's' ? picked.loId : null;
    return id ? splits.find(s => `s${s.id}` === id) || null : null;
  }
  const inRange = (pl, y) => y > pl.lo + IN - 1e-6 && y < pl.hi - IN + 1e-6;
  const roundIn = h => Math.round(h * 12) / 12;

  function addSplit() {
    if (!picked || !picked.plane) return;
    const pl = picked.plane, r = ref(pl);
    let h = SPLIT_DEFAULT_FT;
    if (!(r + h > picked.lo + IN && r + h < picked.hi - IN)) h = roundIn((picked.lo + picked.hi) / 2 - r);
    if (!inRange(pl, r + h)) return;
    remember();
    const prev = pieces;
    const grp = nextSplit;
    const planesHit = all ? [...new Set(family(picked).filter(p => p.plane).map(p => p.plane))] : [pl];
    let mine = null;
    planesHit.forEach(q => {
      if (!inRange(q, ref(q) + h)) return;
      if (splits.some(s => s.plane === q.key && Math.abs(splitY(s) - (ref(q) + h)) < NEAR)) return;
      const s = { id: nextSplit++, grp, plane: q.key, h };
      splits.push(s);
      if (q === pl) mine = s;
    });
    if (!mine) { undo.pop(); return; }
    rebuild(prev);
    // The part below the new line is picked (a wainscot is the usual).
    picked = pieces.find(p => p.plane === pl && p.hiId === `s${mine.id}`) || pieces.find(p => p.plane === pl && p.loId === `s${mine.id}`) || null;
    changed();
  }

  const moving = s => (all ? splits.filter(o => o.grp === s.grp) : [s]);

  // Move the line (and with ALL on, its fellows) to h above the floor.
  function moveSplit(h, opts = {}) {
    const s = activeSplit();
    if (!s) return false;
    const pl = planes.get(s.plane);
    h = roundIn(h);
    const r = ref(pl);
    h = Math.max(pl.lo + IN - r, Math.min(pl.hi - IN - r, h));
    if (Math.abs(h - s.h) < 1e-6) return false;
    if (!opts.quiet) remember();
    const side = picked.hiId === `s${s.id}` ? 'hiId' : 'loId';
    const prev = pieces;
    if (!all && splits.some(o => o !== s && o.grp === s.grp)) s.grp = nextSplit++;
    moving(s).forEach(o => {
      const q = planes.get(o.plane);
      o.h = Math.max(q.lo + IN - ref(q), Math.min(q.hi - IN - ref(q), h));
    });
    rebuild(prev);
    picked = pieces.find(p => p.plane === pl && p[side] === `s${s.id}`) || null;
    changed();
    return true;
  }

  function removeSplit() {
    const s = activeSplit();
    if (!s) return;
    remember();
    const gone = moving(s);
    // The joined part takes the look of the part that was picked.
    const keep = looks.get(picked.key);
    const pickedSide = picked.hiId === `s${s.id}` ? 'below' : 'above';
    gone.forEach(o => {
      const below = pieces.find(p => p.plane && p.plane.key === o.plane && p.hiId === `s${o.id}`);
      const above = pieces.find(p => p.plane && p.plane.key === o.plane && p.loId === `s${o.id}`);
      if (!below || !above) return;
      const joined = `${o.plane}#${below.loId}~${above.hiId}`;
      const look = o === s ? keep : looks.get((pickedSide === 'below' ? below : above).key);
      looks.delete(below.key); looks.delete(above.key);
      if (look) looks.set(joined, { ...look }); else looks.delete(joined);
    });
    const plane = picked.plane;
    const mid = (picked.lo + picked.hi) / 2;
    splits = splits.filter(o => !gone.includes(o));
    rebuild(null);
    picked = pieces.find(p => p.plane === plane && mid >= p.lo && mid < p.hi) || null;
    changed();
  }

  const F = () => window.DraftFormatters;
  const showFt = h => (F() ? F().formatArchitecturalInches(Math.round(h * 12)) : `${Math.round(h * 12)}"`);
  function typedHeight(text) {
    const r = F() ? F().parseArchitecturalLength(String(text || '').trim()) : null;
    if (!r || !r.ok || !Number.isFinite(r.inches)) return false;
    return moveSplit(r.inches / 12);
  }

  // The same, part by part and in words, for the drafter: which part, as
  // drawn, and as picked.
  const words = (p, finish, colour) => `${p.cat === 'wall' && finish ? `${finishLabel(finish).toLowerCase()} · ` : ''}${colour}`;
  function changes() {
    // The customer's level lines first (the parts below are named by them).
    const lines = splits.map(sp => {
      const pl = planes.get(sp.plane);
      return { piece: pl ? pl.name : 'WALL', was: 'one piece',
        now: `split at ${showFt(sp.h)} ${pl && Number.isFinite(pl.floor) ? 'from the floor' : 'from the bottom'}` };
    });
    const moved = new Set(edits().map(e => e.fid));
    return lines.concat(pieces.filter(p => p.fids.some(fid => moved.has(fid))).map(p => {
      const fid = p.fids.find(x => moved.has(x));
      const o = kept[srcOf[fid]], f = faceOf(fid);
      return {
        piece: p.name,
        was: words(p, typeof o.finish === 'string' ? o.finish : typeof f.wears === 'string' ? f.wears : null, o.colour ? hex(o.colour) : ''),
        now: words(p, finishId(f), f.colour ? hex(f.colour) : ''),
      };
    }));
  }

  // ── YOUR CHOICES: SAVE MY CHOICES and EMAIL TO DRAFTER ─────────────────
  // (jb, 3 Dec 2026: "when they change stuff can you make it so they can
  // SAVE what they changes and send me the file - less work for me"; the
  // button reads EMAIL TO DRAFTER; "use that email or ask them to enter an
  // email if there isn't one".) Only on a house a drafter saved for a
  // customer (locked-copy.js): the same file under the same name, with the
  // picks in its `customer` part. Free. The drafter opens it in
  // ROUGH-DRAFTER with the pad code and is shown the list.
  const lockedNow = () => V().state.lockedFile || null;
  const drafterOf = file => {
    const keptTo = file && file.customer && typeof file.customer.drafterEmail === 'string' ? file.customer.drafterEmail : '';
    const d = (viewOf && viewOf.drafter) || {};
    return { name: String(d.name || ''), email: keptTo || String(d.email || '') };
  };
  let viewOf = null;   // the open copy's drafter, read from its view
  async function readDrafter() {
    viewOf = null;
    const file = lockedNow();
    if (!file || !window.DraftLockedCopy) return;
    try { const view = await window.DraftLockedCopy.openView(file); viewOf = { drafter: view.drafter || {} }; } catch (e) { viewOf = null; }
    showMine();
  }

  function withChoices(extra = {}) {
    const file = lockedNow();
    const was = file.customer || {};
    const customer = {
      // The splits first: the edits are on the faces they make.
      splits: choices().splits,
      edits: edits(),
      changes: changes(),
      at: new Date().toISOString(),
      from: typeof extra.from === 'string' ? extra.from : (was.from || ''),
      drafterEmail: typeof extra.drafterEmail === 'string' ? extra.drafterEmail : (was.drafterEmail || ''),
    };
    const next = { ...file, customer };
    V().state.lockedFile = next;
    return next;
  }
  const fileName = () => `${String(V().state.name || 'house').replace(/\.(draft|json|zip)$/i, '').replace(/[\\/:*?"<>|]+/g, '-') || 'house'}.draft`;
  const blobOf = obj => new Blob([JSON.stringify(obj)], { type: 'application/json' });

  function say(text, warn) {
    const el = $('extfin-said');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('warn', !!warn);
  }

  let busy = false;
  async function saveMine() {
    if (busy || !lockedNow()) return null;
    busy = true;
    try {
      const obj = withChoices();
      const file = { name: fileName(), mime: 'application/json', blob: blobOf(obj) };
      if (!await V().writeOut(file)) { say('Not saved.'); return null; }
      say(`Saved ${file.name} with your choices.`);
      document.body.dataset.choicesSaved = file.name;
      return file;
    } catch (e) {
      say(`Could not save: ${e && e.message ? e.message : e}`, true);
      return null;
    } finally {
      busy = false;
    }
  }

  function showSend(show) {
    const box = $('extfin-send');
    if (!box) return;
    box.hidden = !show;
    $('extfin-email').classList.toggle('lit', show);
    if (show) {
      const d = drafterOf(lockedNow());
      $('extfin-to').value = d.email;
      const was = lockedNow() && lockedNow().customer;
      if (was && was.from && !$('extfin-from').value) $('extfin-from').value = was.from;
      say(d.email ? `Goes to ${d.name ? `${d.name}, ` : ''}${d.email}.` : 'Type the drafter\'s email.');
      (d.email ? $('extfin-from') : $('extfin-to')).focus();
    }
  }

  async function sendMine() {
    if (busy || !lockedNow()) return false;
    const B = window.DraftBackupEmail;
    const to = $('extfin-to').value.trim(), from = $('extfin-from').value.trim();
    if (!V().validEmail(to)) { say('Type the drafter\'s email, like name@example.com.', true); $('extfin-to').focus(); return false; }
    if (!B) { say('Email is not available here. SAVE MY CHOICES and send the file yourself.', true); return false; }
    busy = true;
    $('extfin-send-go').disabled = true;
    try {
      // An address the customer typed stays in their copy (jb: "record the
      // DRAFTER EMAIL"); the drafter's own is in the view already.
      const drawn = String((viewOf && viewOf.drafter && viewOf.drafter.email) || '');
      const obj = withChoices({ from, drafterEmail: to.toLowerCase() === drawn.toLowerCase() ? '' : to });
      await B.sendFile({ to, name: fileName(), blob: blobOf(obj), progress: t => say(t) });
      document.body.dataset.choicesSent = to;
      showSend(false);
      say(`Sent to ${to}. Thank you!`);
      return true;
    } catch (e) {
      say(`Could not send: ${e && e.message ? e.message : e}. SAVE MY CHOICES keeps them on this computer.`, true);
      return false;
    } finally {
      busy = false;
      $('extfin-send-go').disabled = false;
    }
  }

  function showMine() {
    const box = $('extfin-mine');
    if (!box) return;
    box.hidden = !lockedNow();
  }

  // ── PICKING ─────────────────────────────────────────────────────────────
  function pickAt(clientX, clientY) {
    const v = V(), st = v.state;
    const stage = $('stage'), r = stage.getBoundingClientRect();
    if (!st.camera || !r.height) return null;
    const hit = window.DraftViewerCamera.rayHit(st.camera, st.shown, clientX - (r.left + r.width / 2), clientY - (r.top + r.height / 2), r.height);
    const p = hit && hit.face && hit.face.fid != null ? pieceOf.get(hit.face.fid) : null;
    select(p || null);
    return p || null;
  }

  function select(p) {
    picked = p;
    if (p && p.cat !== 'wall' && p.cat !== 'roof') all = false;
    paint();
    V().redraw();
  }

  // ── THE LIGHT ON THE PICKED PART ────────────────────────────────────────
  // Its outline: the edges of its faces that no other face of it shares,
  // plane by plane (a window's reveals are lit, not outlined).
  function outlineOf(shown, lit) {
    const groups = new Map();
    shown.forEach(f => {
      if (f.fid == null || !lit.has(f.fid) || f.pts.length < 3) return;
      const p = pieceOf.get(f.fid);
      const m = normalOf(f.pts);
      if (p && p.plane && Math.abs(m.y) > 0.3) return;
      if (p && p.plane) {
        const N = p.plane.n;
        if (Math.abs(m.x * N.x + m.z * N.z) < 0.9) return;
      }
      // By direction and depth: a skin is a box, its back is the same
      // shape a hair behind and must not cancel its front.
      const sg = (Math.abs(m.x) > 1e-3 ? m.x : Math.abs(m.y) > 1e-3 ? m.y : m.z) < 0 ? -1 : 1;
      const d = sg * dot(m, f.pts[0]);
      const key = `${Math.round(m.x * sg * 50)},${Math.round(m.y * sg * 50)},${Math.round(m.z * sg * 50)}|${Math.round(d * 48)}`;
      if (!groups.has(key)) groups.set(key, { n: m, faces: [] });
      groups.get(key).faces.push(f);
    });
    const segs = [];
    groups.forEach(({ n, faces }) => {
      let u = Math.abs(n.y) > 0.95 ? { x: 1, y: 0, z: 0 } : { x: -n.z, y: 0, z: n.x };
      const ul = Math.hypot(u.x, u.y, u.z) || 1;
      u = { x: u.x / ul, y: u.y / ul, z: u.z / ul };
      const w = { x: n.y * u.z - n.z * u.y, y: n.z * u.x - n.x * u.z, z: n.x * u.y - n.y * u.x };
      const lines = new Map();
      faces.forEach(f => f.pts.forEach((a, i) => {
        const b = f.pts[(i + 1) % f.pts.length];
        const sa = dot(a, u), ta = dot(a, w), sb = dot(b, u), tb = dot(b, w);
        const L = Math.hypot(sb - sa, tb - ta);
        if (!(L > 1e-4)) return;
        let th = Math.atan2(tb - ta, sb - sa);
        if (th < 0) th += Math.PI;
        if (th >= Math.PI - 1e-6) th = 0;
        const c = Math.cos(th), s = Math.sin(th);
        const off = -s * sa + c * ta;
        const key = `${Math.round(th * 200)}|${Math.round(off * 50)}`;
        let pa = c * sa + s * ta, pb = c * sb + s * tb, A = a, B = b;
        if (pa > pb) { [pa, pb] = [pb, pa]; [A, B] = [B, A]; }
        if (!lines.has(key)) lines.set(key, []);
        lines.get(key).push({ pa, pb, A, B });
      }));
      lines.forEach(list => {
        const cuts = [...new Set(list.flatMap(e => [e.pa, e.pb]))].sort((a, b) => a - b);
        for (let k = 0; k + 1 < cuts.length; k += 1) {
          const x0 = cuts[k], x1 = cuts[k + 1];
          if (!(x1 - x0 > 1e-4)) continue;
          const m = (x0 + x1) / 2;
          const on = list.filter(e => e.pa <= m && e.pb >= m);
          if (on.length !== 1) continue;
          const e = on[0], span = e.pb - e.pa;
          const P = t => { const r = (t - e.pa) / span; return { x: e.A.x + (e.B.x - e.A.x) * r, y: e.A.y + (e.B.y - e.A.y) * r, z: e.A.z + (e.B.z - e.A.z) * r }; };
          const last = segs[segs.length - 1];
          const p0 = P(x0), p1 = P(x1);
          if (last && last.k === e && Math.abs(last.t1 - x0) < 1e-6) { last.b = p1; last.t1 = x1; } else segs.push({ a: p0, b: p1, k: e, t1: x1 });
        }
      });
    });
    return segs.map(s => [s.a, s.b]);
  }

  // The customer's line as drawn on the house: across its wall at its
  // height, in the plane of the wall's face (mirrored as shown).
  function splitLineOf(s) {
    const st = V().state;
    const fids = new Set(pieces.filter(p => p.plane && p.plane.key === s.plane).flatMap(p => p.fids));
    const y = splitY(s);
    let N = null, u = null, d = 0, n = 0, lo = Infinity, hi = -Infinity;
    (st.shown || []).forEach(f => {
      if (f.fid == null || !fids.has(f.fid) || f.pts.length < 3) return;
      const m = normalOf(f.pts);
      if (Math.abs(m.y) > 0.3) return;
      const l = Math.hypot(m.x, m.z) || 1;
      if (!N) { N = { x: m.x / l, y: 0, z: m.z / l }; u = { x: -N.z, y: 0, z: N.x }; }
      if (Math.abs((m.x * N.x + m.z * N.z) / l) < 0.9) return;
      f.pts.forEach(q => { const t = dot(q, u); lo = Math.min(lo, t); hi = Math.max(hi, t); d += dot(q, N); n += 1; });
    });
    if (!N || !(hi > lo)) return null;
    d /= n;
    const P = t => ({ x: u.x * t + N.x * d, y, z: u.z * t + N.z * d });
    return [P(lo), P(hi)];
  }

  function toScreen(p) {
    const st = V().state, stage = $('stage');
    const H = stage.clientHeight, W = stage.clientWidth;
    const b = window.DraftViewerCamera.basis(st.camera);
    const focal = (H / 2) / Math.tan(st.camera.fov * Math.PI / 360);
    const q = b.toCamera(p);
    if (q.z < 0.1) return null;
    return { x: W / 2 + q.x / q.z * focal, y: H / 2 - q.y / q.z * focal };
  }

  let lineOnScreen = null;  // the active line as drawn: [{x,y},{x,y}], for dragging
  function drawHighlight() {
    const cv = $('extfin-hl');
    if (!cv) return;
    const st = V().state, stage = $('stage');
    const W = stage.clientWidth, H = stage.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    lineOnScreen = null;
    if (!picked || $('extfin').hidden || !st.camera) return;
    const lit = new Set(targets().flatMap(p => p.fids));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = 'rgba(240,180,41,0.14)';
    const shown = st.shown || [];
    shown.forEach(f => {
      if (f.fid == null || !lit.has(f.fid)) return;
      const q = f.pts.map(toScreen);
      if (q.some(p => !p)) return;
      g.beginPath();
      q.forEach((p, i) => { if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
      g.closePath();
      g.fill();
    });
    const litKey = [...lit].join(',');
    if (!outlineCache || outlineCache.shown !== shown || outlineCache.lit !== litKey) {
      outlineCache = { shown, lit: litKey, segs: outlineOf(shown, lit) };
    }
    g.strokeStyle = '#f0b429';
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.beginPath();
    outlineCache.segs.forEach(([a, b]) => {
      const p = toScreen(a), q = toScreen(b);
      if (!p || !q) return;
      g.moveTo(p.x, p.y); g.lineTo(q.x, q.y);
    });
    g.stroke();
    // The customer's line on the picked part, red and dashed, with its height.
    const s = activeSplit();
    if (!s) return;
    g.strokeStyle = '#d0342c';
    g.lineWidth = 3;
    g.setLineDash([10, 6]);
    let tag = null;
    const ln = splitLineOf(s);
    const p = ln && toScreen(ln[0]), q = ln && toScreen(ln[1]);
    if (p && q) {
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
      lineOnScreen = [p, q]; tag = p.x > q.x ? p : q;
    }
    g.setLineDash([]);
    if (tag) {
      const text = `${showFt(s.h)} ↕`;
      g.font = 'bold 15px system-ui, sans-serif';
      const tw = g.measureText(text).width;
      g.fillStyle = '#fff';
      g.strokeStyle = '#d0342c';
      g.lineWidth = 2;
      g.fillRect(tag.x + 8, tag.y - 13, tw + 12, 26);
      g.strokeRect(tag.x + 8, tag.y - 13, tw + 12, 26);
      g.fillStyle = '#d0342c';
      g.fillText(text, tag.x + 14, tag.y + 5);
    }
  }

  // ── THE PANEL ───────────────────────────────────────────────────────────
  function button(text, cls, onClick, title) {
    const b = document.createElement('button');
    b.type = 'button';
    if (cls) b.className = cls;
    b.textContent = text;
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  }

  function paint() {
    const panel = $('extfin');
    if (!panel || panel.hidden) { drawHighlight(); return; }
    const has = !!picked;
    $('extfin-hint').hidden = has;
    $('extfin-body').hidden = !has;
    $('extfin-undo').disabled = !undo.length;
    $('extfin-reset').disabled = !edits().length && !splits.length;
    if (has) {
      const fin = nowFinish(picked);
      $('extfin-name').textContent = picked.name;
      $('extfin-now').textContent = `Now: ${picked.cat === 'wall' ? `${finishLabel(fin).toLowerCase()} · ` : ''}${nowColour(picked)}`;
      const fam = family(picked);
      const one = $('extfin-one'), many = $('extfin-all');
      one.classList.toggle('on', !all);
      many.classList.toggle('on', all);
      many.textContent = picked.cat === 'wall' ? `ALL ${finishLabel(fin)} (${fam.length})`
        : picked.cat === 'roof' ? `WHOLE ROOF (${fam.length})` : picked.cat === 'door' ? `ALL DOORS (${fam.length})` : 'ALL';
      $('extfin-seg').hidden = fam.length < 2;
      // SPLIT AT HEIGHT: walls only.
      const box = $('extfin-split');
      if (box) {
        box.hidden = !picked.plane;
        const s = activeSplit();
        $('extfin-split-add').hidden = !!s;
        $('extfin-split-on').hidden = !s;
        if (s) {
          const input = $('extfin-split-at');
          if (document.activeElement !== input) input.value = showFt(s.h);
          $('extfin-split-head').textContent = Number.isFinite(picked.plane.floor) ? 'SPLIT · HEIGHT FROM FLOOR' : 'SPLIT · HEIGHT FROM BOTTOM';
        } else {
          $('extfin-split-head').textContent = 'SPLIT';
        }
      }
      // Materials: walls only.
      const mats = $('extfin-mats');
      mats.textContent = '';
      $('extfin-mats-head').hidden = picked.cat !== 'wall';
      mats.hidden = picked.cat !== 'wall';
      if (picked.cat === 'wall') {
        MATERIALS.forEach(m => {
          const b = button(m.label, `mat${m.id === fin ? ' on' : ''}`, () => {
            const keep = m.colours.includes(nowColour(picked));
            apply({ finish: m.id, colour: keep ? null : m.colours[0] });
          }, `${m.label}: change to ${m.label.toLowerCase()}`);
          b.dataset.material = m.id;
          b.style.background = TILE[m.id];
          mats.appendChild(b);
        });
      }
      const sw = $('extfin-colours');
      sw.textContent = '';
      const list = picked.cat === 'wall' ? (materialOf(fin) || MATERIALS[0]).colours : COLOURS[picked.cat] || TRIM;
      const now = nowColour(picked);
      list.forEach(c => {
        const b = button('', `sw${c === now ? ' on' : ''}`, () => apply({ colour: c }), c);
        b.style.background = c;
        b.dataset.colour = c;
        b.setAttribute('aria-label', c);
        sw.appendChild(b);
      });
    }
    drawHighlight();
  }

  function open(show) {
    const panel = $('extfin');
    const want = show == null ? panel.hidden : show;
    if (want) V().closeOthers('extfin');
    panel.hidden = !want;
    $('extfin-open').classList.toggle('lit', want);
    document.body.dataset.extfin = want ? '1' : '';
    paint();
    V().redraw();
  }

  function wire() {
    $('extfin-open').addEventListener('click', () => open());
    $('extfin-close').addEventListener('click', () => open(false));
    $('extfin-one').addEventListener('click', () => { all = false; paint(); });
    $('extfin-all').addEventListener('click', () => { all = true; paint(); });
    $('extfin-undo').addEventListener('click', undoOne);
    $('extfin-reset').addEventListener('click', resetAll);
    if ($('extfin-split')) {
      $('extfin-split-add').addEventListener('click', addSplit);
      $('extfin-split-del').addEventListener('click', removeSplit);
      $('extfin-split-down').addEventListener('click', () => { const s = activeSplit(); if (s) moveSplit(s.h - IN); });
      $('extfin-split-up').addEventListener('click', () => { const s = activeSplit(); if (s) moveSplit(s.h + IN); });
      const input = $('extfin-split-at');
      const take = () => { if (!typedHeight(input.value)) paint(); };
      input.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') { take(); input.blur(); }
        if (e.key === 'Escape') { input.blur(); paint(); }
      });
      input.addEventListener('change', take);
    }
    // A TAP on the house picks (a drag still turns it).
    const stage = $('stage');
    let down = null;
    // A press on the red line drags it (and not the house).
    let dragging = null;
    stage.addEventListener('pointerdown', e => {
      if ($('extfin').hidden || !lineOnScreen || (e.target.closest && e.target.closest('.panel'))) return;
      const s = activeSplit();
      if (!s) return;
      const r = stage.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const [a, b] = lineOnScreen;
      const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L2));
      const gap = Math.hypot(a.x + dx * t - x, a.y + dy * t - y);
      if (gap > (e.pointerType === 'touch' ? 22 : 12)) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      down = null;
      // Feet up the wall for each pixel up the screen, where it was pressed.
      const pl = planes.get(s.plane);
      const ln = splitLineOf(s);
      const mid = ln ? { x: (ln[0].x + ln[1].x) / 2, y: ln[0].y, z: (ln[0].z + ln[1].z) / 2 } : null;
      const p0 = mid && toScreen(mid), p1 = mid && toScreen({ ...mid, y: mid.y + 1 });
      if (!pl || !p0 || !p1 || !(Math.abs(p0.y - p1.y) > 0.5)) return;
      remember();
      dragging = { id: e.pointerId, y0: e.clientY, h0: s.h, perPx: 1 / (p0.y - p1.y), moved: false };
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    }, true);
    window.addEventListener('pointermove', e => {
      if (!dragging || e.pointerId !== dragging.id) return;
      const h = dragging.h0 + (dragging.y0 - e.clientY) * dragging.perPx;
      if (moveSplit(h, { quiet: true })) dragging.moved = true;
    });
    const endDrag = e => {
      if (!dragging || e.pointerId !== dragging.id) return;
      if (!dragging.moved) undo.pop();
      dragging = null;
      paint();
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    stage.addEventListener('pointerdown', e => {
      down = $('extfin').hidden || (e.target.closest && e.target.closest('.panel, #pad, #pad-tab, #bone-foot, #walk-pad')) ? null
        : { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
    });
    stage.addEventListener('pointerup', e => {
      const d = down;
      down = null;
      if (!d || d.id !== e.pointerId || Date.now() - d.t > 600 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
      pickAt(e.clientX, e.clientY);
    });
    window.addEventListener('draft-viewer-loaded', () => {
      build();
      V().useFaces();
      say('');
      if ($('extfin-send')) showSend(false);
      showMine();
      readDrafter();
      paint();
    });
    if ($('extfin-mine')) {
      $('extfin-save').addEventListener('click', saveMine);
      $('extfin-email').addEventListener('click', () => showSend($('extfin-send').hidden));
      $('extfin-send-back').addEventListener('click', () => { showSend(false); say(''); });
      $('extfin-send-go').addEventListener('click', sendMine);
      ['extfin-to', 'extfin-from'].forEach(id => $(id).addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') sendMine();
      }));
    }
    window.addEventListener('draft-viewer-drawn', drawHighlight);
    window.addEventListener('resize', drawHighlight);
  }

  wire();
  window.DraftViewerExtFinish = Object.freeze({
    open, pickAt, select: id => select(pieces[id] || null), apply, undo: undoOne, reset: resetAll, edits, changes,
    choices, restoreChoices,
    split: addSplit, unsplit: removeSplit, moveSplit: h => moveSplit(h), splitHeight: () => { const s = activeSplit(); return s ? s.h : null; },
    saveMine, sendMine, drafter: () => drafterOf(lockedNow()),
    setAll: on => { all = !!on; paint(); },
    pieces: () => pieces.map(p => ({ id: p.id, cat: p.cat, name: p.name, faces: p.fids.length, finish: nowFinish(p), colour: nowColour(p),
      ...(p.plane ? { lo: p.lo, hi: p.hi, floor: p.plane.floor } : {}) })),
    outline: () => (outlineCache ? outlineCache.segs.map(sg => sg.map(q => ({ x: q.x, y: q.y, z: q.z }))) : []),
    // The red line where it is on the stage, in page pixels (for tests).
    splitLineOnScreen: () => {
      if (!lineOnScreen) return null;
      const r = $('stage').getBoundingClientRect();
      return lineOnScreen.map(q => ({ x: q.x + r.left, y: q.y + r.top }));
    },
    picked: () => (picked ? picked.id : null),
    MATERIALS, COLOURS,
  });
})();
