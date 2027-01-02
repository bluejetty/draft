// HOUSE MESH -- a saved drawing turned into plain 3D faces, and nothing else.
//
// jb, 25 Nov 2026: a separate 3D VIEWER that opens a .draft (or a SAVE AS
// ZIP) and builds the house. The 2D drafter never loads this file or
// anything else in viewer/ -- delete the folder and every 2D page still works.
//
// ONE LIST OF FACES, TWO PAINTERS. Everything the viewer shows or exports is
// built here first as plain polygons in feet: { pts: [{x,y,z}...], kind,
// colour, twoSided }. y is up; x and z are the plan's own axes. No 3D
// library is touched here, so jb's PC with no graphics card (no WebGL) gets
// the very same house from the plain-canvas painter, and the exporters
// (Phase 5) read this list rather than a three.js scene.
//
// IT ASKS THE DRAFTER, NEVER RE-DERIVES. The heights come from the same
// level stack every elevation and section is drawn from
// (DraftCutView.sectionLevelStack over DraftCutViewEnv.buildCutViewEnv), the
// roof planes from geometry-2d.js's skeleton and faces, a wall's thickness
// and reference side from wall-types.js. Fix a roof once and both programs
// see it -- RD-DOCUMENTS/RULING-a-ported-rule-keeps-one-home.md.
//
// PHASE 1: walls on every storey, the garage on its own plate, foundation
// walls and footings, floor decks and slabs, and the roof planes. PHASE 2:
// gable-end walls and fascia. PHASE 3: doors and windows cut through the
// walls (glass and door panels in them), stairs, decks at their own height,
// and holograms stood where the plan puts them.
(function () {
  'use strict';
  if (window.DraftHouseMesh) return;

  const COLOURS = Object.freeze({
    wall: [226, 220, 205],
    garageWall: [214, 208, 192],
    foundation: [168, 168, 164],
    footing: [140, 140, 136],
    floor: [196, 164, 120],
    // TILE flooring: white (jb, 30 Nov 2026), its grout grid painted on.
    tile: [246, 246, 242],
    // MAPLE HARDWOOD, a suite's floors seen alone (jb, 6 Dec 2026): pale
    // honey maple.
    maple: [226, 190, 140],
    slab: [184, 184, 178],
    // Shingles dark grey / slate (jb, 29 Nov 2026).
    roof: [74, 80, 88],
    gable: [226, 220, 205],
    fascia: [238, 236, 228],
    // Sky-blue, like a window catching the sky: jb 28 Nov, the old pale
    // [168,212,240] at a third read as no glass at all. GLASS_SHOW says how
    // much of it covers what is behind (both painters use it).
    glass: [118, 168, 212],
    // A door's leaf when nobody picked one and its side is not known; an
    // outside door is SLATE and an inside one WHITE (drawing-format
    // DOOR_DEFAULT_COLOURS).
    door: [74, 80, 88],
    // A door's knob and pulls: brushed aluminium (jb, 29 Nov 2026: "the
    // handles BRUSSED ALUMN").
    hardware: [196, 200, 204],
    overhead: [74, 80, 88],
    deck: [176, 150, 116],
    // A window well's granular rock fill (jb, 2 Dec 2026).
    gravel: [158, 156, 148],
    // The grass: the fresh green of SCENE's near ground (backdrop.js
    // GRASS_NEAR, jb 6 Dec 2026: "make the grass that same green as you have
    // in the background ... closer to the front, a bit darker green"), set a
    // little brighter here since a level face is shaded to about 0.89.
    ground: [94, 148, 70],
    // The dirt under the grass (jb, 29 Nov 2026: "about 3 feet of brown dirt
    // under the grass layer"), its sides wearing the soil hatch.
    dirt: [176, 132, 90],
    stringer: [196, 170, 128],
    riser: [200, 166, 120],
    underWood: [204, 180, 140],
    stair: [190, 156, 112],
    landing: [182, 148, 104],
    drywall: [238, 236, 230],
    // THE BOTTOM PLATE painted where the drywall stops short of the floor
    // (jb, 6 Dec 2026): the cabinets' toe-kick colour (fixtures-3d.js kick).
    plate: [70, 70, 72],
    beam: [158, 124, 86],
    post: [150, 118, 82],
    // RAILINGS (jb, 30 Nov 2026): a deck's in wood, inside the house "1" dia
    // black metal".
    railWood: [176, 146, 108],
    railMetal: [34, 34, 36],
  });
  // WHAT EACH EXTERIOR FINISH LOOKS LIKE (wall-types.js EXTERIOR_FINISHES and
  // the fascia's PFM). The drafter's own colour (finishColor, a band's
  // color) wins over these -- Movie, 27 Sep: "we don't have 3d Window yet so
  // COLOR won't show anywhere yet". It shows here.
  // jb, 29 Nov 2026, the defaults: "SIDING STUCCO WHITE, SHAKE BROWNs,
  // BOARD AND BATTEN WHITE", "GREY SLATE STONE", brick its own red.
  const FINISH_COLOURS = Object.freeze({
    wood: [246, 246, 243], fibre_cement: [246, 246, 243],
    stucco: [246, 246, 243], stucco_dark: [128, 126, 122], siding_v_bb: [246, 246, 243], siding_h: [246, 246, 243],
    shake: [168, 136, 100], ledgestone: [112, 118, 124], ashlar: [128, 133, 138],
    roundstone: [118, 122, 128], fieldstone: [104, 110, 116], brick: [166, 88, 66],
    pfm: [246, 246, 243],
    steel_v: [60, 64, 70],     // STEEL SIDING: PFM charcoal, like the panels
    // PANEL (jb, 6 Dec 2026): PFM charcoal, wood natural cedar -- the first
    // of each one's colours (wall-types.js PANEL_COLOURS).
    panel_pfm: [60, 64, 70], panel_pfm_batten: [60, 64, 70], panel_pfm_solid: [60, 64, 70],
    panel_wood: [185, 135, 90], panel_wood_batten: [185, 135, 90], panel_wood_solid: [185, 135, 90],
  });
  // What a hologram's faces are mixed toward, by its file's colour (the same
  // order as hologram.js COLOURS: blue first). A suite keeps the house's own.
  const HOLO_TINTS = Object.freeze([
    [82, 151, 218], [222, 140, 60], [84, 178, 104], [186, 96, 196],
    [206, 182, 48], [56, 176, 176], [214, 92, 92],
  ]);

  const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
  // A ROOF'S OWN COLOUR (jb, 6 Dec 2026, SAVE TO DRAWING from the 3D EXT
  // FINISH panel): `roofColor` on the roof record, else the slate it has
  // always been.
  const roofRgb = roof => (roof && typeof roof.roofColor === 'string' && /^#[0-9a-f]{6}$/i.test(roof.roofColor)
    ? hexRgb(roof.roofColor) : COLOURS.roof);
  const hexRgb = hex => {
    const v = parseInt(String(hex).slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  };

  // ── A WALL'S BODY IN PLAN ──────────────────────────────────────────────
  // The stored line is the wall's REFERENCE line, not its centre: 'left'
  // keeps the body on the +normal side (-dz, dx), 'right' on the other, and
  // an OFFSET FROM LINE moves the whole body (wall-types.js). The same rule
  // cut-view.js's sectionWallCrossings reads.
  function wallFrame(wall, thickFt) {
    const a = wall.start, b = wall.end;
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (!(len > 1e-6)) return null;
    const ux = dx / len, uz = dz / len;
    const nx = -uz, nz = ux;
    const WT = window.DraftWallTypes;
    const ref = wall.refLine || 'center';
    const shift = (WT && WT.wallLineShiftFt ? WT.wallLineShiftFt(wall) : 0);
    const mid = (ref === 'left' ? thickFt / 2 : ref === 'right' ? -thickFt / 2 : 0) + shift;
    // A centre-line wall meets its neighbour at the centre, so each end runs
    // on half a thickness to close the corner. A face-line wall already
    // meets at the face: no stretch, or the corner would poke out.
    const ext = ref === 'center' ? thickFt / 2 : 0;
    const lo = mid - thickFt / 2, hi = mid + thickFt / 2;
    // `t` is feet along the stored line from its start -- the same measure a
    // door's or window's `offset` is kept in -- and `off` feet across it.
    const p = (t, off) => ({ x: a.x + ux * t + nx * off, z: a.z + uz * t + nz * off });
    const at = (t, off, y) => ({ x: a.x + ux * t + nx * off, y, z: a.z + uz * t + nz * off });
    return { p, at, t0: -ext, t1: len + ext, lo, hi, len, u: { x: ux, z: uz }, n: { x: nx, z: nz } };
  }
  // ── WALLS MEET CLEAN AT A CORNER ────────────────────────────────────────
  //
  // jb, 27 Nov 2026: "the walls look overlapped or missing at corners
  // depending on inside or outside corner". A wall's body was a box run on
  // half a thickness at each end (a centre-line wall) or not at all (a
  // face-line wall), so at an L one box poked through the other's face, or
  // left the outside corner square empty. Now each end is cut to the corner:
  //   an L (one other wall ends at the same point): each face runs to where
  //     it meets the other wall's same face, outside to outside and inside
  //     to inside, so the two bodies meet on the mitre line;
  //   a T (this wall ends on the middle of another): both faces stop on the
  //     other wall's near face;
  //   two walls in line: each stops at the point they share.
  // Returns the frame with `ends` = { lo: [t0, t1], hi: [t0, t1] }, the
  // feet along the line where each face starts and stops; t0 / t1 become the
  // span both faces share, so an opening never runs into a mitre.
  function joinedFrame(wall, thickFt, peers) {
    const f = wallFrame(wall, thickFt);
    if (!f) return null;
    const ends = { lo: [f.t0, f.t1], hi: [f.t0, f.t1] };
    // An end no other wall meets stands in the open (a wing wall's front).
    const free = [false, false];
    const near = (p, q) => Math.hypot(p.x - q.x, p.z - q.z) < 0.08;
    const hitT = (off, g, gOff) => {
      // Where this wall's line at `off` across crosses g's line at gOff.
      const un = f.u.x * g.n.x + f.u.z * g.n.z;
      if (Math.abs(un) < 0.05) return null;
      const p0 = f.p(0, off), g0 = g.p(0, 0);
      return (gOff - ((p0.x - g0.x) * g.n.x + (p0.z - g0.z) * g.n.z)) / un;
    };
    [[0, wall.start, wall.end], [1, wall.end, wall.start]].forEach(([k, E, other]) => {
      const keep = t => Number.isFinite(t) && Math.abs(t - (k ? f.len : 0)) < thickFt * 4 + 1;
      const away = { x: other.x - E.x, z: other.z - E.z };
      // A T first: this end on the middle of another wall's body.
      for (const pw of peers) {
        if (pw.wall === wall || !pw.frame) continue;
        const g = pw.frame;
        const d = { x: E.x - pw.wall.start.x, z: E.z - pw.wall.start.z };
        const along = d.x * g.u.x + d.z * g.u.z, across = d.x * g.n.x + d.z * g.n.z;
        if (along < g.t0 + 0.1 || along > g.t1 - 0.1) continue;
        if (across < g.lo - 0.08 || across > g.hi + 0.08) continue;
        if (near(E, pw.wall.start) || near(E, pw.wall.end)) continue;
        const towardMe = away.x * g.n.x + away.z * g.n.z > 0 ? g.hi : g.lo;
        const a = hitT(f.lo, g, towardMe), b = hitT(f.hi, g, towardMe);
        if (keep(a) && keep(b)) { ends.lo[k] = a; ends.hi[k] = b; return; }
      }
      const meets = peers.filter(pw => pw.wall !== wall && pw.frame
        && (near(E, pw.wall.start) || near(E, pw.wall.end)));
      const inLine = g => Math.abs(f.u.x * g.u.z - f.u.z * g.u.x) < 0.05;
      if (meets.length > 1) {
        // Three or more at a point. One in line with me: we run on through
        // it, so I stop at the point. Two in line with each other: they are
        // one wall I end on, a T at its end.
        if (meets.some(pw => inLine(pw.frame))) { ends.lo[k] = ends.hi[k] = k ? f.len : 0; return; }
        const pair = meets.find(pw => meets.some(q => q !== pw
          && Math.abs(pw.frame.u.x * q.frame.u.z - pw.frame.u.z * q.frame.u.x) < 0.05));
        if (!pair) return;
        const g = pair.frame;
        const towardMe = away.x * g.n.x + away.z * g.n.z > 0 ? g.hi : g.lo;
        const a = hitT(f.lo, g, towardMe), b = hitT(f.hi, g, towardMe);
        if (keep(a) && keep(b)) { ends.lo[k] = a; ends.hi[k] = b; }
        return;
      }
      if (meets.length !== 1) { if (!meets.length) free[k] = true; return; }
      const pw = meets[0], g = pw.frame;
      const gOther = near(E, pw.wall.start) ? pw.wall.end : pw.wall.start;
      const gAway = { x: gOther.x - E.x, z: gOther.z - E.z };
      const unit = Math.abs(f.u.x * g.u.z - f.u.z * g.u.x);
      if (unit < 0.05) {
        // In line: each stops where they meet.
        ends.lo[k] = ends.hi[k] = k ? f.len : 0;
        return;
      }
      // My inside face is the one toward the other wall's body; its inside
      // face the one toward mine.
      const myIn = gAway.x * f.n.x + gAway.z * f.n.z > 0 ? 'hi' : 'lo';
      const itsIn = away.x * g.n.x + away.z * g.n.z > 0 ? g.hi : g.lo;
      const itsOut = itsIn === g.hi ? g.lo : g.hi;
      const myOut = myIn === 'hi' ? 'lo' : 'hi';
      const tIn = hitT(f[myIn], g, itsIn), tOut = hitT(f[myOut], g, itsOut);
      if (keep(tIn) && keep(tOut)) { ends[myIn][k] = tIn; ends[myOut][k] = tOut; }
    });
    return { ...f, ends, free, t0: Math.max(ends.lo[0], ends.hi[0]), t1: Math.min(ends.lo[1], ends.hi[1]) };
  }
  function wallFootprint(wall, thickFt) {
    const f = wallFrame(wall, thickFt);
    if (!f) return null;
    return [f.p(f.t0, f.lo), f.p(f.t1, f.lo), f.p(f.t1, f.hi), f.p(f.t0, f.hi)];
  }

  // Signed area in plan (x, z), for winding.
  const planArea = ring => ring.reduce((s, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return s + p.x * q.z - q.x * p.z;
  }, 0) / 2;

  // A plan ring stood between two heights: top, bottom and one quad per side,
  // every face wound so its normal points OUT of the solid.
  function prism(ring, bottom, top, kind, colour, out) {
    if (!ring || ring.length < 3 || !(top - bottom > 1e-4)) return;
    // Counter-clockwise seen from above (+y) -- in x/z with y up that is a
    // NEGATIVE planArea, because z runs toward the viewer.
    const r = planArea(ring) > 0 ? ring.slice().reverse() : ring.slice();
    const up = r.map(p => ({ x: p.x, y: top, z: p.z }));
    const down = r.slice().reverse().map(p => ({ x: p.x, y: bottom, z: p.z }));
    out.push({ pts: up, kind, colour });
    out.push({ pts: down, kind, colour });
    for (let i = 0; i < r.length; i += 1) {
      const p = r[i], q = r[(i + 1) % r.length];
      out.push({ pts: [
        { x: p.x, y: bottom, z: p.z }, { x: q.x, y: bottom, z: q.z },
        { x: q.x, y: top, z: q.z }, { x: p.x, y: top, z: p.z },
      ], kind, colour });
    }
  }

  // A ring pulled in by `d` feet, each corner along its own bisector (the
  // two neighbouring edges moved in and crossed). A floor deck stops a hair
  // inside the walls' outside face: the two would otherwise lie in one plane
  // and flicker through each other on WebGL.
  function insetRing(ring, d) {
    const n = ring.length;
    if (n < 3) return ring;
    const sign = planArea(ring) > 0 ? 1 : -1;   // which side is inside
    const out = [];
    for (let i = 0; i < n; i += 1) {
      const p0 = ring[(i + n - 1) % n], p1 = ring[i], p2 = ring[(i + 1) % n];
      const e1 = { x: p1.x - p0.x, z: p1.z - p0.z }, e2 = { x: p2.x - p1.x, z: p2.z - p1.z };
      const l1 = Math.hypot(e1.x, e1.z) || 1, l2 = Math.hypot(e2.x, e2.z) || 1;
      // Inward normals: for a positive-area ring in (x, z), inside is left.
      const n1 = { x: -e1.z / l1 * sign, z: e1.x / l1 * sign }, n2 = { x: -e2.z / l2 * sign, z: e2.x / l2 * sign };
      const bx = n1.x + n2.x, bz = n1.z + n2.z;
      const cos = (bx * n1.x + bz * n1.z);
      const bl = Math.hypot(bx, bz);
      if (bl < 1e-6 || cos < 0.2) { out.push({ x: p1.x + n2.x * d, z: p1.z + n2.z * d }); continue; }
      const k = d / cos;   // along (bx, bz), which is n1 + n2
      out.push({ x: p1.x + bx * k / 1, z: p1.z + bz * k / 1 });
    }
    return out;
  }

  function thicknessFt(wall, fallbackIn) {
    const WT = window.DraftWallTypes;
    let type = null;
    try { type = WT && WT.wallTypeOf ? WT.wallTypeOf(wall) : null; } catch (e) { type = null; }
    return (type && type.totalIn ? type.totalIn : fallbackIn) / 12;
  }

  // ── PHASE 3: A WALL WITH ITS DOORS AND WINDOWS CUT THROUGH ─────────────
  //
  // A face turned so its normal points along `outward` (any vector), its
  // seams kept on the same edges when the corners are turned round.
  // '#rrggbb' to [r, g, b], or null.
  function rgbOf(hex) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || ''));
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
  }

  function facing(pts, outward, kind, colour, seams, out, twoSided) {
    let p = pts, sm = seams || null;
    const n = normalOf(p);
    if (n.x * outward.x + n.y * outward.y + n.z * outward.z < 0) {
      const k = p.length;
      p = p.slice().reverse();
      // Reversed, new edge i joins old corners k-1-i and k-2-i: old edge k-2-i.
      if (sm) sm = p.map((_, i) => !!seams[((k - 2 - i) % k + k) % k]);
    }
    const face = { pts: p, kind, colour };
    if (sm && sm.some(Boolean)) face.seams = sm;
    if (twoSided) face.twoSided = true;
    out.push(face);
  }

  // ── A DOOR THAT OPENS IN THE WALKTHROUGH ──────────────────────────────
  //
  // jb, 29 Nov 2026: "can we make the doors open to 90 degrees when the
  // user walks near it". Each leaf face carries `swing`: where the door is
  // (`door`, shared by its leaves) and how this leaf moves, in world feet,
  // so walk-doors.js can stand it open without knowing walls:
  //   swing      turns about the hinge (hx, hz) from u (toward the latch)
  //              round to n (the side the plan swings it to)
  //   pocket     slides `len` back past the hinge jamb, into the wall
  //   barn       the same, out on the swing face
  //   slideOver  slides `len` toward the latch, just off the other panel
  //   lift       a garage door tips up about its head, into the garage
  // Nothing here moves a face: closed is how the house is built.
  function doorOpener(h, frame, mid, lo, hi) {
    const o = h.opens;
    if (!o || (h.type !== 'door' && h.type !== 'overhead')) return null;
    const U = frame.u, N = frame.n;
    const a = frame.at(h.t0, mid, h.y0), b = frame.at(h.t1, mid, h.y0);
    const door = { ax: a.x, az: a.z, bx: b.x, bz: b.z, y0: h.y0, y1: h.y1, ...(h.fenId ? { fenId: h.fenId } : {}) };
    const flipH = o.hingeFlip === true;
    return {
      opens: o,
      // `t0`..`t1` the leaf along the wall; `hingeAtEnd` hangs it on its
      // far edge (a FRENCH door's second leaf), else on the hinge jamb's side.
      // `side` -1 swings it to the other side (an OPPOSITE SWING pair).
      leaf(face, t0, t1, mode, hingeAtEnd, side = 1) {
        if (!face) return;
        const len = t1 - t0;
        if (mode === 'lift') {
          const s = o.inSign || 1;
          const top = Math.max(...face.pts.map(p => p.y));   // under the frame's head
          const hp = frame.at(t0, mid, top);
          face.swing = { door, mode, hx: hp.x, hz: hp.z, hy: top, nx: N.x * s, nz: N.z * s };
          return;
        }
        // Along the wall from the hinge toward the latch.
        const towardLatch = hingeAtEnd === undefined ? !flipH : !hingeAtEnd;
        const ux = towardLatch ? U.x : -U.x, uz = towardLatch ? U.z : -U.z;
        const sw = (o.swingSign || 1) * side;
        const nx = N.x * sw, nz = N.z * sw;
        const hingeT = towardLatch ? t0 : t1;
        const hp = frame.at(hingeT, mid, h.y0);
        const sv = { door, mode, hx: hp.x, hz: hp.z, ux, uz, nx, nz, len };
        // A barn door rides out on the face it swings to; a slider passes
        // 2" off its fixed panel.
        if (mode === 'barn') sv.off = ((hi - lo) / 2) + 1.5 / 12;
        if (mode === 'slideOver') sv.off = 2 / 12;
        face.swing = sv;
      },
    };
  }

  // ── A DOOR LEAF'S PANELS, STILES, RAILS AND KNOB ───────────────────────
  //
  // jb, 29 Nov 2026: "on 2d the front door has a panel and handle but 3D
  // didn't notice those" -- "in 2D in 3D should match". The pieces come
  // from geometry-2d doorLeafPartsFt, the same call the elevation draws its
  // lines from, laid out over the leaf's own opening (`ta`..`tb`, `ya`..`yb`,
  // as the elevation measures it) and kept inside what the frame leaves
  // (`clip`). The stiles and rails stand a 1-3/4" door thick; the panels sit
  // back in the middle of it (glass where the design says glass); the knob
  // goes right through, 2-1/4" proud each face. Returns the faces made, so
  // the caller can hang them on the leaf's hinge for WALK.
  const LEAF_HALF_FT = 0.875 / 12;
  const KNOB_PROUD_FT = 2.25 / 12;
  function doorLeafPieces(at, frame, mid, ext, clip, parts, colour, hingeAtStart, out) {
    const made = [];
    const from = out.length;
    const { ta, tb, ya } = ext;
    const T = x => (hingeAtStart ? ta + x : tb - x);
    const Yat = y => ya + y;
    const inT = t => Math.max(clip.t0, Math.min(clip.t1, t));
    const inY = y => Math.max(clip.y0, Math.min(clip.y1, y));
    const span = r => {
      const a = inT(Math.min(T(r.x0), T(r.x1))), b = inT(Math.max(T(r.x0), T(r.x1)));
      const y0 = inY(Yat(r.y0)), y1 = inY(Yat(r.y1));
      return b - a > 1e-4 && y1 - y0 > 1e-4 ? { a, b, y0, y1 } : null;
    };
    if (!parts.panels.length) {
      // A plain slab: the whole leaf.
      out.push({ pts: [at(clip.t0, mid, clip.y0), at(clip.t1, mid, clip.y0), at(clip.t1, mid, clip.y1), at(clip.t0, mid, clip.y1)],
        kind: 'door', colour, twoSided: true });
    } else {
      parts.panels.forEach(r => {
        const q = span(r);
        if (!q) return;
        out.push({ pts: [at(q.a, mid, q.y0), at(q.b, mid, q.y0), at(q.b, mid, q.y1), at(q.a, mid, q.y1)],
          kind: r.glass ? 'glass' : 'door', colour: r.glass ? COLOURS.glass : colour, twoSided: true });
      });
      parts.members.forEach(r => {
        const q = span(r);
        if (q) wallBox(at, frame.u, frame.n, [q.a, q.b, q.a, q.b], mid - LEAF_HALF_FT, mid + LEAF_HALF_FT, q.y0, q.y1, 'door', colour, out);
      });
    }
    // THE KNOB: an eight-sided boss through the leaf at its own height.
    const k = parts.knob;
    if (k && k.r > 0) {
      const tc = inT(T(k.x)), yc = Yat(k.y), r = k.r;
      const lo = mid - LEAF_HALF_FT - KNOB_PROUD_FT, hi = mid + LEAF_HALF_FT + KNOB_PROUD_FT;
      const ring = [];
      for (let i = 0; i < 8; i += 1) {
        const th = (i + 0.5) * Math.PI / 4;
        ring.push([tc + r * Math.cos(th), yc + r * Math.sin(th), th]);
      }
      const u = frame.u, n = frame.n;
      facing(ring.map(([t, y]) => at(t, lo, y)), { x: -n.x, y: 0, z: -n.z }, 'hardware', COLOURS.hardware, null, out);
      facing(ring.map(([t, y]) => at(t, hi, y)), { x: n.x, y: 0, z: n.z }, 'hardware', COLOURS.hardware, null, out);
      ring.forEach(([t, y], i) => {
        const [t2, y2] = ring[(i + 1) % 8];
        const th = (i + 1) * Math.PI / 4;
        const c = Math.cos(th), sn = Math.sin(th);
        facing([at(t, lo, y), at(t2, lo, y2), at(t2, hi, y2), at(t, hi, y)],
          { x: u.x * c, y: sn, z: u.z * c }, 'hardware', COLOURS.hardware, null, out);
      });
    }
    for (let i = from; i < out.length; i += 1) made.push(out[i]);
    return made;
  }

  // A PULL on a pocket, barn, slider or bypass door, as the elevation draws
  // it: a short bar `y0`..`y1` at `t`, standing off each face.
  function doorPull(at, frame, mid, t, w, y0, y1, out) {
    const from = out.length;
    wallBox(at, frame.u, frame.n, [t - w / 2, t + w / 2, t - w / 2, t + w / 2],
      mid - LEAF_HALF_FT - 1 / 12, mid + LEAF_HALF_FT + 1 / 12, y0, y1, 'hardware', COLOURS.hardware, out);
    return out.slice(from);
  }

  // The wall body between `bottom` and `top`, less its openings. `holes` are
  // { t0, t1, y0, y1, type } in the frame's own measure (feet along the line,
  // feet up). The wall is cut into upright columns at every jamb: a plain
  // column is the full height, an opening's column keeps what is under its
  // sill and over its head. Each long face is those pieces, joined at seams
  // the painters do not ink, so it reads as one face with holes in it; the
  // jambs, sill and head are the reveals you see into the thickness.
  // `paint`, when given, colours the two long faces: { lo, hi } are each a
  // function from a height to a colour (a wall's finish and its bands on an
  // outside face, drywall inside), and `cuts` the heights where a band
  // starts or stops, so each colour is its own piece with a line between.
  function wallWithOpenings(frame, bottom, top, holes, kind, colour, out, counts, paint) {
    if (!frame || !(top - bottom > 1e-4)) return;
    const { at, t0: T0, t1: T1 } = frame;
    let { lo, hi } = frame;
    // Each face's own start and stop (joinedFrame): a mitred end runs one
    // face further than the other.
    const E = frame.ends || { lo: [T0, T1], hi: [T0, T1] };
    const tOn = (side, t) => (Math.abs(t - T0) < 1e-9 ? E[side][0] : Math.abs(t - T1) < 1e-9 ? E[side][1] : t);
    if (PRINT && hi - lo < PRINT.minFt) {
      const c = (lo + hi) / 2;
      lo = c - PRINT.minFt / 2; hi = c + PRINT.minFt / 2;
    }
    const fits = (holes || []).map(h => ({
      ...h, t0: Math.max(h.t0, T0 + 0.02), t1: Math.min(h.t1, T1 - 0.02),
      // An opening a hair off the wall's foot or top runs to it: no sliver
      // of sill or head left across it (a window run down through the band
      // to the top of the wall under it, a rounding off its skin's foot).
      y0: h.y0 - bottom < 0.01 ? bottom : h.y0, y1: top - h.y1 < 0.01 ? top : h.y1,
    })).filter(h => h.t1 - h.t0 > 0.05 && h.y1 - h.y0 > 0.05).sort((x, y) => x.t0 - y.t0);
    // Two openings that overlap (a drafting slip) keep the first. Two one
    // above the other in the same stretch of wall both stay (jb, 3 Dec 2026:
    // a basement window run up into the floor band under the main floor's
    // window -- the band's hole was dropped as an overlap and the siding
    // covered the window's top).
    const keep = [];
    fits.forEach(h => {
      if (!keep.some(k => h.t0 < k.t1 + 0.01 && h.t1 > k.t0 - 0.01 && h.y0 < k.y1 + 0.01 && h.y1 > k.y0 - 0.01)) keep.push(h);
    });
    // The wall in columns, cut at every opening's sides; each column with
    // the openings that cross it, and the wall left between them.
    const cols = [];
    const cutsAt = [...new Set([T0, T1, ...keep.flatMap(h => [h.t0, h.t1])])].sort((x, y) => x - y);
    for (let i = 0; i + 1 < cutsAt.length; i += 1) {
      const a = cutsAt[i], b = cutsAt[i + 1];
      if (!(b - a > 1e-6)) continue;
      const hs = keep.filter(h => h.t0 <= a + 1e-6 && h.t1 >= b - 1e-6).sort((x, y) => x.y0 - y.y0);
      cols.push({ a, b, holes: hs });
    }
    // A ROUNDED OPENING (jb, 8 Dec 2026): the wall comes down from its head
    // to the arch, in strips across it -- [t0, t1, arch at t0, arch at t1].
    const archStrips = h => {
      const G2 = window.DraftGeometry2D;
      // A SLOPED-TOP WINDOW (jb, 11 Dec 2026): one strip, the wall down to
      // the slope from the high head; in pieces for a print's boxes.
      if (h.rakeTop) {
        const [ya, yb] = h.rakeTop;
        if (!(h.t1 - h.t0 > 0.05)) return [];
        const n = PRINT ? 12 : 1;
        return Array.from({ length: n }, (_, i) => {
          const a = h.t0 + (h.t1 - h.t0) * i / n, b = h.t0 + (h.t1 - h.t0) * (i + 1) / n;
          return [a, b, ya + (yb - ya) * i / n, ya + (yb - ya) * (i + 1) / n];
        }).filter(([, , y0, y1]) => h.y1 - Math.min(y0, y1) > 1e-4);
      }
      if (!h.bare || h.arch !== 'round' || !G2 || !G2.openingArchProfileFt) return [];
      const w = h.t1 - h.t0, ht = h.y1 - h.y0;
      if (!(w > 0.05) || !(ht > 0.05)) return [];
      const prof = G2.openingArchProfileFt(w, ht, 'round', 24);
      const strips = [];
      for (let i = 0; i + 1 < prof.length; i += 1) {
        const ya = h.y0 + prof[i].y, yb = h.y0 + prof[i + 1].y;
        if (h.y1 - Math.min(ya, yb) > 1e-4) strips.push([h.t0 + prof[i].x, h.t0 + prof[i + 1].x, ya, yb]);
      }
      return strips;
    };
    const spans = c => {
      const out = [];
      let y = bottom;
      c.holes.forEach(h => { if (h.y0 - y > 1e-4) out.push([y, h.y0]); y = Math.max(y, h.y1); });
      if (top - y > 1e-4) out.push([y, top]);
      return out;
    };
    if (PRINT) {
      // Print: a closed box for each piece of wall; the openings stay open.
      const box = (a, b, y0, y1) => {
        if (b - a > 1e-4 && y1 - y0 > 1e-4) {
          wallBox(at, frame.u, frame.n, [tOn('lo', a), tOn('lo', b), tOn('hi', a), tOn('hi', b)], lo, hi, y0, y1, kind, colour, out);
        }
      };
      cols.forEach(c => spans(c).forEach(([y0, y1]) => box(c.a, c.b, y0, y1)));
      // A ROUNDED OPENING's arch filled in, in strips (the print's boxes).
      keep.forEach(h => archStrips(h).forEach(([a, b, ya, yb]) => box(a, b, Math.min(ya, yb), h.y1)));
      keep.forEach(h => { if (counts) { if (h.type === 'window') counts.windows += 1; else counts.doors += 1; } });
      return;
    }
    if (!keep.length) {
      if (!paint) {
        prism([frame.p(E.lo[0], lo), frame.p(E.lo[1], lo), frame.p(E.hi[1], hi), frame.p(E.hi[0], hi)], bottom, top, kind, colour, out);
        return;
      }
    }
    const u = frame.u, n = frame.n;
    const atEnd = v => Math.abs(v - T0) < 1e-9 || Math.abs(v - T1) < 1e-9;
    // The two long faces.
    const cuts = paint && Array.isArray(paint.cuts) ? paint.cuts.filter(y => y > bottom + 1e-4 && y < top - 1e-4) : [];
    [{ off: lo, key: 'lo', dir: { x: -n.x, y: 0, z: -n.z }, tint: paint && paint.lo },
      { off: hi, key: 'hi', dir: { x: n.x, y: 0, z: n.z }, tint: paint && paint.hi }].forEach(side => {
      cols.forEach(c => spans(c).forEach(([s0, s1]) => {
        const own = paint && paint.sideCuts && paint.sideCuts[side.key] ? paint.sideCuts[side.key] : [];
        const ys = [s0, ...[...new Set([...cuts, ...own])].filter(y => y > s0 + 1e-4 && y < s1 - 1e-4).sort((a, b) => a - b), s1];
        for (let i = 0; i + 1 < ys.length; i += 1) {
          const y0 = ys[i], y1 = ys[i + 1];
          const col = side.tint ? side.tint((y0 + y1) / 2) : colour;
          const ca = tOn(side.key, c.a), cb = tOn(side.key, c.b);
          facing([at(ca, side.off, y0), at(cb, side.off, y0), at(cb, side.off, y1), at(ca, side.off, y1)],
            side.dir, kind, col, [false, !atEnd(c.b), false, !atEnd(c.a)], out);
        }
      }));
    });
    // Top and bottom, under each column that reaches them.
    cols.forEach(c => {
      const sp = spans(c);
      if (sp.some(([, y1]) => Math.abs(y1 - top) < 1e-6)) {
        facing([at(tOn('lo', c.a), lo, top), at(tOn('lo', c.b), lo, top), at(tOn('hi', c.b), hi, top), at(tOn('hi', c.a), hi, top)],
          { x: 0, y: 1, z: 0 }, kind, colour, [false, !atEnd(c.b), false, !atEnd(c.a)], out);
      }
      if (sp.some(([y0]) => Math.abs(y0 - bottom) < 1e-6)) {
        facing([at(tOn('lo', c.a), lo, bottom), at(tOn('lo', c.b), lo, bottom), at(tOn('hi', c.b), hi, bottom), at(tOn('hi', c.a), hi, bottom)],
          { x: 0, y: -1, z: 0 }, kind, colour, [false, !atEnd(c.b), false, !atEnd(c.a)], out);
      }
    });
    // The two ends.
    [[0, -1], [1, 1]].forEach(([k, sg]) => {
      const tl = E.lo[k], th = E.hi[k];
      facing([at(tl, lo, bottom), at(th, hi, bottom), at(th, hi, top), at(tl, lo, top)],
        { x: u.x * sg, y: 0, z: u.z * sg }, kind, colour, null, out);
    });
    // ── A SLOPED-TOP WINDOW'S FRAME AND GLASS (jb, 11 Dec 2026) ──────────
    // A shape in the wall's plane (t along it, y up), counter-clockwise,
    // made solid between depths d0 and d1.
    const rakePrism = (quad, d0, d1, kindOf, col) => {
      const P = (q, d) => at(q[0], d, q[1]);
      facing(quad.map(q => P(q, d0)), { x: -n.x, y: 0, z: -n.z }, kindOf, col, null, out);
      facing(quad.map(q => P(q, d1)), { x: n.x, y: 0, z: n.z }, kindOf, col, null, out);
      quad.forEach((q, i) => {
        const r = quad[(i + 1) % quad.length];
        const nt = r[1] - q[1], ny = -(r[0] - q[0]);
        if (Math.hypot(nt, ny) < 1e-6) return;
        facing([P(q, d0), P(r, d0), P(r, d1), P(q, d1)], { x: u.x * nt, y: ny, z: u.z * nt }, kindOf, col, null, out);
      });
    };
    const slopedWindowFill = (h, mid, wlo, whi) => {
      const [ya, yb] = h.rakeTop;
      const slope = (yb - ya) / (h.t1 - h.t0);
      const headAt = t => ya + (t - h.t0) * slope;
      const L = h.look;
      let g0 = h.t0, g1 = h.t1, gy0 = h.y0, drop = 0;
      if (L) {
        const w = h.t1 - h.t0, ht = Math.min(ya, yb) - h.y0;
        const fw = Math.min(L.frameIn / 12, w * 0.3, ht * 0.3);
        const dLo = h.depth ? h.depth.lo : wlo, dHi = h.depth ? h.depth.hi : whi;
        const dMid = (dLo + dHi) / 2;
        const half = Math.min(1.5 / 12, Math.max(0.5 / 12, (dHi - dLo) / 2 - 0.25 / 12));
        const f0 = dMid - half, f1 = dMid + half;
        const fc = rgbOf(L.frameColour) || COLOURS.fascia;
        // The head member is fw deep measured square to the slope.
        drop = fw * Math.sqrt(1 + slope * slope);
        const ta = h.t0 + fw, tb = h.t1 - fw;
        rakePrism([[h.t0, h.y0], [ta, h.y0], [ta, headAt(ta)], [h.t0, headAt(h.t0)]], f0, f1, 'frame', fc);
        rakePrism([[tb, h.y0], [h.t1, h.y0], [h.t1, headAt(h.t1)], [tb, headAt(tb)]], f0, f1, 'frame', fc);
        rakePrism([[ta, headAt(ta) - drop], [tb, headAt(tb) - drop], [tb, headAt(tb)], [ta, headAt(ta)]], f0, f1, 'frame', fc);
        if (!h.openBottom) rakePrism([[ta, h.y0], [tb, h.y0], [tb, h.y0 + fw], [ta, h.y0 + fw]], f0, f1, 'frame', fc);
        g0 = ta; g1 = tb; if (!h.openBottom) gy0 = h.y0 + fw;
        const panes = h.panes || 1;
        if (panes > 1) {
          const mw = Math.min(2 / 12, (g1 - g0) / panes / 3);
          const mc = rgbOf(L.mullionColour) || fc;
          for (let k = 1; k < panes; k += 1) {
            const c = h.t0 + (h.t1 - h.t0) * k / panes;
            const m0 = c - mw / 2, m1 = c + mw / 2;
            rakePrism([[m0, gy0], [m1, gy0], [m1, headAt(m1) - drop], [m0, headAt(m0) - drop]], f0, f1, 'mullion', mc);
          }
        }
      }
      out.push({ pts: [at(g0, mid, gy0), at(g1, mid, gy0), at(g1, mid, headAt(g1) - drop), at(g0, mid, headAt(g0) - drop)],
        kind: 'glass', colour: COLOURS.glass, twoSided: true });
    };
    // Each opening: its reveals, and what fills it.
    const mid0 = (lo + hi) / 2;
    keep.forEach(h => {
      // A basement window sits in the plane of the wall over it (h.depth).
      const mid = h.depth ? (h.depth.lo + h.depth.hi) / 2 : mid0;
      // The jambs run up to the head, or to where a ROUNDED head's arch springs.
      const strips = archStrips(h);
      // (A SLOPED top's two jambs stand to their own shoulders.)
      const jy = strips.length ? strips[0][2] : h.y1;
      const jy1 = strips.length ? strips[strips.length - 1][3] : h.y1;
      facing([at(h.t0, lo, h.y0), at(h.t0, hi, h.y0), at(h.t0, hi, jy), at(h.t0, lo, jy)],
        { x: u.x, y: 0, z: u.z }, kind, colour, null, out);
      facing([at(h.t1, lo, h.y0), at(h.t1, hi, h.y0), at(h.t1, hi, jy1), at(h.t1, lo, jy1)],
        { x: -u.x, y: 0, z: -u.z }, kind, colour, null, out);
      if (h.y0 > bottom + 1e-6) {
        facing([at(h.t0, lo, h.y0), at(h.t1, lo, h.y0), at(h.t1, hi, h.y0), at(h.t0, hi, h.y0)],
          { x: 0, y: 1, z: 0 }, kind, colour, null, out);
      }
      if (h.y1 < top - 1e-6 && !strips.length) {
        facing([at(h.t0, lo, h.y1), at(h.t1, lo, h.y1), at(h.t1, hi, h.y1), at(h.t0, hi, h.y1)],
          { x: 0, y: -1, z: 0 }, kind, colour, null, out);
      }
      // THE ARCH: each strip's two faces, flush with the wall's, and its
      // underside, the arch's soffit, looking down into the opening.
      strips.forEach(([a, b, ya, yb]) => {
        const tintLo = paint && paint.lo ? paint.lo((ya + h.y1) / 2) : colour;
        const tintHi = paint && paint.hi ? paint.hi((ya + h.y1) / 2) : colour;
        facing([at(a, lo, ya), at(b, lo, yb), at(b, lo, h.y1), at(a, lo, h.y1)],
          { x: -n.x, y: 0, z: -n.z }, kind, tintLo, null, out);
        facing([at(a, hi, ya), at(b, hi, yb), at(b, hi, h.y1), at(a, hi, h.y1)],
          { x: n.x, y: 0, z: n.z }, kind, tintHi, null, out);
        const mt = (a + b) / 2, cx = (h.t0 + h.t1) / 2;
        const sl = b - a > 1e-6 ? (yb - ya) / (b - a) : 0;
        const down = h.rakeTop ? { x: u.x * sl, y: -1, z: u.z * sl }
          : { x: u.x * (cx - mt), y: -Math.abs(h.t1 - h.t0), z: u.z * (cx - mt) };
        facing([at(a, lo, ya), at(b, lo, yb), at(b, hi, yb), at(a, hi, ya)], down, kind, colour, null, out);
      });
      // Glass in a window, a slab in a door: one sheet down the middle of
      // the wall, seen from both sides.
      const slab = h.look && h.look.slabColour ? rgbOf(h.look.slabColour) : null;
      const fill = h.type === 'window' ? ['glass', COLOURS.glass]
        : h.type === 'overhead' ? ['overhead', slab || COLOURS.overhead] : ['door', slab || COLOURS.door];
      if (counts) {
        if (h.type === 'window') counts.windows += 1; else counts.doors += 1;
      }
      // A finish skin (finishSkin) has the hole and its reveals, not a
      // second pane: the wall behind it already glazed the opening.
      if (frame.noFill) return;
      // An OPENING has nothing in it: no frame, no leaf.
      if (h.bare) return;
      if (h.rakeTop && h.type === 'window') { slopedWindowFill(h, mid, lo, hi); return; }
      const door = doorOpener(h, frame, mid, lo, hi);
      // ONE LEAF over the opening `ta`..`tb` (as the elevation measures it),
      // within `clip`, framed or a plain slab, hung on its hinge for WALK.
      const leafOf = (ta, tb, clip, framed, hingeAtEnd, mode, side = 1) => {
        const flipH = !!(h.opens && h.opens.hingeFlip === true);
        const hingeAtStart = hingeAtEnd === undefined ? !flipH : !hingeAtEnd;
        const G2 = window.DraftGeometry2D;
        const floor = h.floor != null ? h.floor : h.y0;
        const parts = G2 && G2.doorLeafPartsFt
          ? G2.doorLeafPartsFt(tb - ta, h.y1 - h.y0, { leaf: h.leaf || 'panel', framed,
            knobFt: Math.min(floor + 3, (h.y0 + h.y1) / 2) - h.y0 })
          : { members: [], panels: [], knob: null };
        const slab = h.look && h.look.slabColour ? rgbOf(h.look.slabColour) : null;
        const faces = doorLeafPieces(at, frame, mid, { ta, tb, ya: h.y0 }, clip, parts, slab || COLOURS.door, hingeAtStart, out);
        if (door) faces.forEach(face => door.leaf(face, clip.t0, clip.t1, mode, hingeAtEnd, side));
      };
      // THE FRAME (jb, 28 Nov 2026): a ring of its own width and colour
      // round the glass or the leaf, 3" deep at the middle of the wall (no
      // sill piece under a door), and a 2" MULLION between the panes of a
      // DOUBLE or TRIPLE. The glass or leaf fills what the frame leaves.
      const L = h.look;
      let g0 = h.t0, g1 = h.t1, gy0 = h.y0, gy1 = h.y1;
      if (L) {
        const w = h.t1 - h.t0, ht = h.y1 - h.y0;
        const fw = Math.min(L.frameIn / 12, w * 0.3, ht * 0.3);
        const dLo = h.depth ? h.depth.lo : lo, dHi = h.depth ? h.depth.hi : hi;
        const dMid = (dLo + dHi) / 2;
        const half = Math.min(1.5 / 12, Math.max(0.5 / 12, (dHi - dLo) / 2 - 0.25 / 12));
        const f0 = dMid - half, f1 = dMid + half;
        const fc = rgbOf(L.frameColour) || COLOURS.fascia;
        const bar = (a, b, y0, y1, kind, col) => {
          if (b - a > 1e-4 && y1 - y0 > 1e-4) wallBox(at, frame.u, frame.n, [a, b, a, b], f0, f1, y0, y1, kind, col, out);
        };
        const sill = h.type === 'window' && !h.openBottom;
        bar(h.t0, h.t0 + fw, h.y0, h.y1, 'frame', fc);
        bar(h.t1 - fw, h.t1, h.y0, h.y1, 'frame', fc);
        if (!h.openTop) bar(h.t0 + fw, h.t1 - fw, h.y1 - fw, h.y1, 'frame', fc);
        if (sill) bar(h.t0 + fw, h.t1 - fw, h.y0, h.y0 + fw, 'frame', fc);
        g0 = h.t0 + fw; g1 = h.t1 - fw; if (!h.openTop) gy1 = h.y1 - fw; if (sill) gy0 = h.y0 + fw;
        const panes = h.panes || 1;
        if (h.type === 'window' && panes > 1) {
          const mw = Math.min(2 / 12, (g1 - g0) / panes / 3);
          const mc = rgbOf(L.mullionColour) || fc;
          for (let k = 1; k < panes; k += 1) {
            const c = h.t0 + (h.t1 - h.t0) * k / panes;
            bar(c - mw / 2, c + mw / 2, gy0, gy1, 'mullion', mc);
          }
        }
      }
      // A door with lights beside it: a 2" bar at each join, and each
      // panel filled with its own -- glass in a light, the slab in the leaf.
      if (h.type === 'door' && Array.isArray(h.panels) && h.panels.length > 1) {
        const mw = Math.min(2 / 12, (g1 - g0) / h.panels.length / 3);
        const bc = L ? (rgbOf(L.mullionColour) || rgbOf(L.frameColour) || COLOURS.fascia) : COLOURS.fascia;
        const half = Math.min(1.5 / 12, Math.max(0.5 / 12, (hi - lo) / 2 - 0.25 / 12));
        const sorted = h.panels.slice().sort((p, q) => p.t0 - q.t0);
        sorted.forEach((p, k) => {
          let a = Math.max(g0, p.t0), b = Math.min(g1, p.t1);
          if (k > 0) a += mw / 2;
          if (k < sorted.length - 1) {
            b -= mw / 2;
            const c = p.t1;
            if (mw > 1e-4) wallBox(at, frame.u, frame.n, [c - mw / 2, c + mw / 2, c - mw / 2, c + mw / 2],
              mid - half, mid + half, gy0, gy1, 'mullion', bc, out);
          }
          if (b - a <= 1e-4) return;
          if (p.glass) {
            out.push({ pts: [at(a, mid, gy0), at(b, mid, gy0), at(b, mid, gy1), at(a, mid, gy1)],
              kind: 'glass', colour: COLOURS.glass, twoSided: true });
            return;
          }
          // The leaf, framed and with its knob, swings (walk-doors.js); its
          // lights stay put.
          leafOf(p.t0, p.t1, { t0: a, t1: b, y0: gy0, y1: gy1 }, true, undefined, 'swing');
        });
        return;
      }
      const leafFace = (a, b) => {
        const face = { pts: [at(a, mid, gy0), at(b, mid, gy0), at(b, mid, gy1), at(a, mid, gy1)], kind: fill[0], colour: fill[1], twoSided: true };
        // Where a window runs on into the next wall, no line where its two
        // panes meet (jb, 3 Dec 2026: "lines in the window in 3D where the
        // floor and basement wall meet").
        if (h.openBottom || h.openTop) face.seams = [!!h.openBottom, false, !!h.openTop, false];
        out.push(face);
        return face;
      };
      if (!door) { leafFace(g0, g1); return; }
      const st = door.opens.style;
      const hingeFlip = door.opens.hingeFlip === true;
      const swingAll = (faces, a, b, mode, hingeAtEnd) => faces.forEach(face => door.leaf(face, a, b, mode, hingeAtEnd));
      // The pulls stand where the elevation draws them, 3' up or half way.
      const pullY = Math.min((h.floor != null ? h.floor : h.y0) + 3, (h.y0 + h.y1) / 2);
      if (st === 'french') {
        const c = (g0 + g1) / 2, oc = (h.t0 + h.t1) / 2;
        // OPPOSITE SWING: the leaf far from the hinge jamb goes the other
        // way, as the plan draws it (render-2d.js).
        const opp = door.opens.oppositeSwing === true;
        leafOf(h.t0, oc, { t0: g0, t1: c, y0: gy0, y1: gy1 }, true, false, 'swing', opp && hingeFlip ? -1 : 1);
        leafOf(oc, h.t1, { t0: c, t1: g1, y0: gy0, y1: gy1 }, true, true, 'swing', opp && !hingeFlip ? -1 : 1);
      } else if (st === 'slide' || st === 'bypass') {
        // Two panels; the one at the hinge jamb slides over the other.
        const c = (g0 + g1) / 2;
        const hingeHalf = hingeFlip ? [c, g1] : [g0, c];
        const fixed = hingeFlip ? [g0, c] : [c, g1];
        const moving = [leafFace(hingeHalf[0], hingeHalf[1])];
        const still = [leafFace(fixed[0], fixed[1])];
        // Their pulls: a slider's 8" bar on the sliding panel 3" off the
        // meeting stile; a bypass's 6" pull 3" in from each outer edge.
        const IN = 1 / 12, oc = (h.t0 + h.t1) / 2;
        if (st === 'slide') {
          const t = hingeFlip ? oc + 3 * IN : oc - 3 * IN;
          moving.push(...doorPull(at, frame, mid, t, 1 * IN, pullY - 4 * IN, pullY + 4 * IN, out));
        } else {
          const tHinge = hingeFlip ? h.t1 - 3 * IN : h.t0 + 3 * IN;
          const tFixed = hingeFlip ? h.t0 + 3 * IN : h.t1 - 3 * IN;
          moving.push(...doorPull(at, frame, mid, tHinge, 1 * IN, pullY - 3 * IN, pullY + 3 * IN, out));
          still.push(...doorPull(at, frame, mid, tFixed, 1 * IN, pullY - 3 * IN, pullY + 3 * IN, out));
        }
        swingAll(moving, hingeHalf[0], hingeHalf[1], 'slideOver');
      } else if (st === 'pocket' || st === 'barn') {
        // A pocket's recessed pull 1" to 3" in from the latch edge, 6" tall;
        // a barn door's 18" bar 3" in.
        const IN = 1 / 12;
        const latchT = hingeFlip ? h.t0 : h.t1, inward = hingeFlip ? 1 : -1;
        const faces = [leafFace(g0, g1)];
        if (st === 'pocket') faces.push(...doorPull(at, frame, mid, latchT + inward * 2 * IN, 2 * IN, pullY - 3 * IN, pullY + 3 * IN, out));
        else faces.push(...doorPull(at, frame, mid, latchT + inward * 3 * IN, 1 * IN, pullY - 9 * IN, pullY + 9 * IN, out));
        swingAll(faces, g0, g1, st);
      } else if (st === 'overhead') {
        door.leaf(leafFace(g0, g1), g0, g1, 'lift');
      } else {
        // A single: a slab with its knob, or a design's panels and glass.
        leafOf(h.t0, h.t1, { t0: g0, t1: g1, y0: gy0, y1: gy1 }, false, undefined, 'swing');
      }
    });
  }

  // ── THE BUILD ──────────────────────────────────────────────────────────
  // `saved` is the parsed .draft. Returns { faces, stack, counts, bounds }.
  // `opts.levels` stands the drawing on other levels than its own (a suite
  // on its shell's floors); `opts.inner` builds a hologram's drawing, which
  // brings no holograms of its own (hologram.js drawn() has flattened them).
  // ── PHASE 6: THE PRINT BUILD ───────────────────────────────────────────
  //
  // build(saved, { print: { minFt } }) makes the house for a 3D printer
  // instead of the screen: every part a CLOSED solid a slicer can fill.
  // Walls are boxes, one for each piece between and over and under the
  // openings (the screen's walls share faces across a jamb, which leaves
  // edges a slicer reads as holes); glass and door slabs are left out, so
  // the openings print open; a roof plane becomes a slab under its top
  // surface; and a wall or roof thinner than `minFt` is thickened to it
  // (the thinnest a nozzle lays down, in feet at the model's scale).
  // Holograms build inside the same call, so they print the same way.
  let PRINT = null;
  const PRINT_ROOF_FT = 4 / 12;   // a printed roof slab: sheathing and rafters, about 4"
  function build(saved, opts = {}) {
    // A SUITE OPENED BY ITSELF stands on its lowest floor (shelfOnFloor).
    if (!opts.inner) {
      const F = window.DraftDrawingFormat;
      const alone = F && F.shelfOnFloor ? F.shelfOnFloor(saved) : null;
      if (alone) { saved = alone; opts = { ...opts, suiteFloors: true }; }
    }
    const before = PRINT;
    if (!opts.inner) PRINT = opts.print && opts.print.minFt >= 0 ? opts.print : null;
    try { return buildHouse(saved, opts); } finally { PRINT = before; }
  }

  // A closed box from a wall frame: along the line a..b, across lo..hi,
  // up y0..y1. Six faces, each turned out.
  // [aLo, bLo, aHi, bHi]: where each long face starts and stops (a mitred
  // end is a slanted end face; the box is still closed).
  function wallBox(at, u, n, [a, b, a2, b2], lo, hi, y0, y1, kind, colour, out) {
    facing([at(a, lo, y0), at(b, lo, y0), at(b, lo, y1), at(a, lo, y1)], { x: -n.x, y: 0, z: -n.z }, kind, colour, null, out);
    facing([at(a2, hi, y0), at(b2, hi, y0), at(b2, hi, y1), at(a2, hi, y1)], { x: n.x, y: 0, z: n.z }, kind, colour, null, out);
    facing([at(a, lo, y1), at(b, lo, y1), at(b2, hi, y1), at(a2, hi, y1)], { x: 0, y: 1, z: 0 }, kind, colour, null, out);
    facing([at(a, lo, y0), at(b, lo, y0), at(b2, hi, y0), at(a2, hi, y0)], { x: 0, y: -1, z: 0 }, kind, colour, null, out);
    facing([at(a, lo, y0), at(a2, hi, y0), at(a2, hi, y1), at(a, lo, y1)], { x: -u.x, y: 0, z: -u.z }, kind, colour, null, out);
    facing([at(b, lo, y0), at(b2, hi, y0), at(b2, hi, y1), at(b, lo, y1)], { x: u.x, y: 0, z: u.z }, kind, colour, null, out);
  }

  // A sheet (a roof plane) made a slab: its own face on top, the same face
  // `th` feet under it along its normal, and the sides between.
  function sheetSlab(pts, th, kind, colour, out) {
    let top = pts;
    let n = normalOf(top);
    if (n.y < 0) { top = top.slice().reverse(); n = { x: -n.x, y: -n.y, z: -n.z }; }
    const under = top.map(p => ({ x: p.x - n.x * th, y: p.y - n.y * th, z: p.z - n.z * th }));
    out.push({ pts: top, kind, colour });
    out.push({ pts: under.slice().reverse(), kind, colour });
    for (let i = 0; i < top.length; i += 1) {
      const j = (i + 1) % top.length;
      const e = { x: top[j].x - top[i].x, y: top[j].y - top[i].y, z: top[j].z - top[i].z };
      const outward = { x: e.y * n.z - e.z * n.y, y: e.z * n.x - e.x * n.z, z: e.x * n.y - e.y * n.x };
      facing([top[i], top[j], under[j], under[i]], outward, kind, colour, null, out);
    }
  }

  function buildHouse(saved, opts) {
    const format = window.DraftDrawingFormat;
    const CV = window.DraftCutView;
    const G = window.DraftGeometry2D;
    if (!format || !CV || !G || !window.DraftCutViewEnv) throw new Error('The drafter modules did not load.');
    if (window.DraftWallTypes && window.DraftWallTypes.adoptDrawing) window.DraftWallTypes.adoptDrawing(saved);
    // Each finish's thickness and texture as THIS house has them (a
    // hologram's file is built inside its host and wears the host's).
    if (!opts.inner && window.DraftWallTypes && window.DraftWallTypes.adoptFinishSettings) window.DraftWallTypes.adoptFinishSettings(saved);
    const levels = opts.levels || format.levels(saved.levels);
    const env = window.DraftCutViewEnv.buildCutViewEnv(saved, levels);
    const stack = CV.sectionLevelStack(env);
    const faces = [];
    const counts = { walls: 0, foundationWalls: 0, floors: 0, roofs: 0, gables: 0, fascia: 0,
      windows: 0, doors: 0, stairs: 0, deckStairs: 0, decks: 0, holograms: 0, beams: 0, posts: 0 };
    if (!stack) return { faces, stack: null, counts, groups: [], bounds: boundsOf(faces) };

    const fdn = stack.foundation;
    const levelById = {};
    stack.floors.forEach(level => { levelById[level.id] = level; });
    const plateFt = 1.5 / 12;

    // Where a garage's own roof bears -- the top of that garage's walls, as
    // the elevations stand them (cut-view.js elevationFaces).
    const garageCache = {};
    const garageRoofBase = new Map();
    const roofBaseFor = garage => {
      if (!garageRoofBase.has(garage)) {
        const roof = env.roofs().find(r => {
          const g = CV.garageOfRoof(r, env);
          if (g !== undefined) return !!g && CV.sameGarageBody(g, garage);
          const pts = r.points || [];
          if (r.garage !== true || pts.length < 3) return false;
          const mid = { x: pts.reduce((s, q) => s + q.x, 0) / pts.length, z: pts.reduce((s, q) => s + q.z, 0) / pts.length };
          return G.pointInLoop ? !!G.pointInLoop(mid, garage.points || []) : false;
        });
        garageRoofBase.set(garage, roof ? CV.roofBaseElev(roof, stack, env) : null);
      }
      return garageRoofBase.get(garage);
    };

    // ── THE OPENINGS IN EACH WALL ─────────────────────────────────────────
    // Heights as the elevations stand them (cut-view.js drawElevationView):
    // a window from its floor + sill to floor + head, a door from the floor
    // (on a 1/2" threshold; an OVERHEAD door seals to the slab) to the head,
    // the head never above the wall's top. A garage wall's floor is the
    // garage's bearing on its lowest storey, and a garage door stands on the
    // slab where it is.
    const HEAD_FT = 6 + 10 / 12, SILL_FT = 3;
    const THRESHOLD_FT = ((CV.STANDARDS && CV.STANDARDS.DOOR_THRESHOLD_IN) || 0.5) / 12;
    const fenByWall = new Map();
    const mainLook = env.openingLook ? env.openingLook() : undefined;
    (env.fenestrations ? env.fenestrations() : []).forEach(f => {
      if (!f || f.wallId == null) return;
      const key = String(f.wallId);
      if (!fenByWall.has(key)) fenByWall.set(key, []);
      fenByWall.get(key).push(f);
    });
    // A SIDELIGHT or GARDEN door's panels along the wall (jb, 28 Nov 2026:
    // the sidelights read as one wood slab in 3D): the leaf a slab, each
    // light glass. Measured from the hinge jamb -- the wall's start unless
    // FLIP HINGE -- as the plan and the elevations hang it.
    const doorPanels = (f, t0, t1) => {
      if (f.type !== 'door' || f.garage) return null;
      let list = null;
      if (f.doorStyle === 'sidelight' && G.sidelightPanelsFt) {
        list = G.sidelightPanelsFt(f).panels.map(p => ({ s0: p.s0, s1: p.s1, glass: p.kind === 'light' }));
      } else if (f.doorStyle === 'garden' && G.gardenSplitFt) {
        const sp = G.gardenSplitFt(f);
        list = [{ s0: 0, s1: sp.doorFt, glass: false }, { s0: sp.doorFt, s1: sp.doorFt + sp.windowFt, glass: true }];
      }
      if (!list) return null;
      const flip = f.hingeFlip === true;
      return list.map(p => {
        const a = flip ? t1 - p.s1 : t0 + p.s0, b = flip ? t1 - p.s0 : t0 + p.s1;
        return { t0: a, t1: b, glass: p.glass };
      });
    };
    // HOW A DOOR OPENS in the walkthrough (walk-doors.js): its style, the
    // hinge jamb and the side it swings to as the plan hangs it (FLIP HINGE,
    // FLIP SWING), and for a garage door the side the garage is on.
    const opensOf = (wall, f, garage) => {
      if (f.type !== 'door') return null;
      if (f.garage) {
        let inSign = 1;
        try {
          const a = wall.start, b = wall.end, L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
          const nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
          const at = CV.doorPoint(wall, f);
          const loop = garage && garage.points;
          if (at && loop && G.pointInLoop) inSign = G.pointInLoop({ x: at.x + nx * 2, z: at.z + nz * 2 }, loop) ? 1 : -1;
        } catch (e) { inSign = 1; }
        return { style: 'overhead', inSign };
      }
      return { style: f.doorStyle || 'single', hingeFlip: f.hingeFlip === true, swingSign: f.swingFlip === true ? -1 : 1,
        oppositeSwing: f.oppositeSwing === true };
    };
    // Is the wall at `c` feet along it on the house's outline: inside a
    // floor loop on one side, not on the other?
    const doorOutside = (wall, c) => {
      const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
      const len = Math.hypot(dx, dz);
      if (!(len > 1e-6)) return true;
      const ux = dx / len, uz = dz / len;
      const px = wall.start.x + ux * c, pz = wall.start.z + uz * c;
      const loops = loopsOn(wall.levelId, wall.view || 'plan');
      if (!loops.length) return true;
      const off = thicknessFt(wall, 5.5) / 2 + 0.4;
      const inside = sg => loops.some(pts => G.pointInLoop({ x: px - uz * off * sg, z: pz + ux * off * sg }, pts));
      return inside(1) !== inside(-1);
    };
    // A WINDOW RUN INTO THE WALL ABOVE OR BELOW (jb, 2 Dec 2026): each wall
    // it reaches is cut where it passes (cut-view stackedWindowPieces), with
    // its sill and head off that wall's floor, and the floor band between
    // is cut too (jb: "no floor band in the window area").
    let stackedPieces = new Map();
    try { if (CV.stackedWindowPieces) stackedPieces = CV.stackedWindowPieces(env, stack); } catch (e) { stackedPieces = new Map(); }
    // A BASEMENT WINDOW AS DEEP AS THE WALL OVER IT (jb, 3 Dec 2026): its
    // frame and glass in that wall's plane, so the panes line up all the way
    // up; the rest of the concrete's depth is the open return round it.
    let depthBands = new Map();
    try { if (CV.windowDepthBands) depthBands = CV.windowDepthBands(env, stack); } catch (e) { depthBands = new Map(); }
    const holesFor = (wall, floor, top, garage) => [...(fenByWall.get(String(wall.id)) || []),
      ...(stackedPieces.get(String(wall.id)) || []).filter(p => !p.own).map(p => ({ ...p.f, wallId: wall.id,
        offset: p.offset, width: p.width, sillHeight: p.sill, headHeight: p.head, stackPiece: p }))].map(f => {
      const width = num(f.width);
      if (!(width > 0)) return null;
      const head = f.stackPiece ? f.headHeight : f.headHeight > 0 ? f.headHeight : HEAD_FT;
      const sill = f.stackPiece ? f.sillHeight
        : CV && CV.windowSillFt ? CV.windowSillFt(f, SILL_FT) : f.sillHeight > 0 ? f.sillHeight : SILL_FT;
      // A piece run on down through the floor under its wall (jb, 2 Dec
      // 2026) opens the band down to the top of the wall below.
      let y0 = floor + (f.stackPiece && f.stackPiece.bandSill < 0 ? f.stackPiece.bandSill : sill);
      // FROM FLOOR (jb, 1 Dec 2026): the whole door set down or up off its
      // floor (drawing-format doorFromFloorFt), its head with it.
      const rise = f.type === 'door' && format.doorFromFloorFt ? format.doorFromFloorFt(f) : 0;
      if (f.type === 'door') {
        let stands = floor;
        if (garage) {
          try {
            const at = CV.garageFloorAt(env, fdn, garage, CV.doorPoint(wall, f));
            if (Number.isFinite(at)) stands = at;
          } catch (e) { stands = floor; }
        }
        // An OPENING (jb, 8 Dec 2026) has no door, so no threshold.
        y0 = stands + (f.garage || f.doorStyle === 'opening' ? 0 : THRESHOLD_FT) + rise;
      }
      const c = num(f.offset);
      // Where the window runs on into the wall above or below, no frame
      // across the join: one glass from sill to head.
      const piece = f.stackPiece || (f.type === 'window'
        ? (stackedPieces.get(String(wall.id)) || []).find(p => p.own && p.f === f) : null);
      return { t0: c - width / 2, t1: c + width / 2, y0, y1: Math.min(floor + head + rise, top),
        fenId: f.id != null && !f.stackPiece ? String(f.id) : null,
        openTop: !!(piece && !piece.hasHead), openBottom: !!(piece && !piece.hasSill),
        depth: f.type === 'window' && !f.stackPiece ? depthBands.get(String(f.id)) || null : null,
        type: f.type === 'door' ? (f.garage ? 'overhead' : 'door') : 'window',
        // AN OPENING (jb, 8 Dec 2026): a hole with no door, frame or glass,
        // its head SQUARE or ROUNDED (geometry-2d openingArchOf).
        bare: f.type === 'door' && !f.garage && f.doorStyle === 'opening',
        arch: G.openingArchOf ? G.openingArchOf(f) : 'square',
        // A SLOPED TOP (jb, 11 Dec 2026): the head at the start jamb and at
        // the end jamb; a piece of a window run on keeps a square top.
        rakeTop: (() => {
          if (f.type !== 'window' || f.stackPiece || piece || !G.windowRakeOf) return null;
          const r = G.windowRakeOf(f);
          if (!r || !r.sloped) return null;
          const sh = G.windowShouldersFt(f);
          const ya = Math.min(floor + sh.start, top), yb = Math.min(floor + sh.end, top);
          return Math.abs(ya - yb) > 1e-4 ? [ya, yb] : null;
        })(),
        // Its frame, mullions and colours (drawing-format resolveOpeningLook).
        // A door unpicked takes its side's colours (jb, 29 Nov 2026): SLATE
        // outside, garage overhead doors too, WHITE inside.
        look: format.resolveOpeningLook ? format.resolveOpeningLook(mainLook, f,
          f.type === 'door' ? { exterior: !!f.garage || !!garage || doorOutside(wall, c) } : {}) : null,
        panes: (G.CASEMENT_PANES && G.CASEMENT_PANES[f.casement]) || 1,
        panels: doorPanels(f, c - width / 2, c + width / 2),
        // Its leaf design and the floor its knob is measured from (geometry-2d
        // doorLeafPartsFt, as the elevations draw them).
        leaf: f.type === 'door' && G.doorLeafOf ? G.doorLeafOf(f) : 'panel',
        floor: floor + rise,
        opens: opensOf(wall, f, garage) };
    }).filter(Boolean);
    // A garage's lowest storey, where its walls bear on the garage's own
    // foundation (cut-view.js bearsOnGarage).
    const garageGround = [];
    env.walls().forEach(wall => {
      const storey = wall && levelById[wall.levelId];
      if (!storey || (wall.view || 'plan') !== 'plan' || !wall.start || !wall.end) return;
      const garage = CV.garageOfWall(wall, env, garageCache);
      if (!garage) return;
      const at = garageGround.find(g => CV.sameGarageBody(g.garage, garage));
      if (!at) garageGround.push({ garage, floorTop: storey.floorTop });
      else if (storey.floorTop < at.floorTop) at.floorTop = storey.floorTop;
    });
    const bearsOnGarage = (garage, storey) => {
      const at = garageGround.find(g => CV.sameGarageBody(g.garage, garage));
      return !at || storey.floorTop <= at.floorTop + 0.01;
    };

    // ── WHICH LEVEL EACH FACE BELONGS TO, for the viewer's level chips:
    // 'fdn' (foundation, basement and slabs), 'L<id>' for a storey, 'roof'.
    // WHAT STANDS IN THE GROUND, in plan, for the GROUND to leave a hole
    // round: the foundation walls' bodies and the slabs and first floors
    // inside them.
    const footprints = [];
    const mark = (from, group) => {
      for (let i = from; i < faces.length; i += 1) if (!faces[i].group) faces[i].group = group;
    };

    // ── WHAT EACH WALL WEARS ──────────────────────────────────────────────
    // Outside, its finish (wall-types.js finishAtFt, bands and all, measured
    // from the same three lines the elevations clad to: the sill, the plate
    // and the head); inside, drywall. The outside is the side away from every
    // room its level's walls close (geometry-2d.js roomLoops); a wall with
    // rooms on neither side, or on both, wears its finish on both faces only
    // when it was given one.
    const WT = window.DraftWallTypes;
    // A BALCONY IS OUTDOORS (jb, 2 Jan 2027, off the Fallingwater model: the
    // house wall behind a walled balcony wore drywall). Walls drawn round a
    // balcony close a loop as a room's do. It is no room where one of them
    // is LOW (under LOW_WALL_FT, and short of its storey) and more than half
    // of it has neither a roof nor a higher storey's floor over it. A storey
    // whose knee walls stand under its roof keeps its rooms; so does one in
    // a drawing with nothing overhead yet, its roof still to come.
    const LOW_WALL_FT = 5;
    const overheadOf = levelId => {
      const storey = levelById[levelId];
      if (!storey) return [];
      const rings = [];
      env.roofs().forEach(r => {
        if (!r || !Array.isArray(r.points) || r.points.length < 3 || r.levelId < 0) return;
        let eave = NaN;
        try { eave = CV.roofEaveElev(r, stack, env); } catch (e) { eave = NaN; }
        if (!Number.isFinite(eave) || eave > storey.floorTop + 1) rings.push(r.points.map(p => ({ x: p.x, z: p.z })));
      });
      env.floors().forEach(f => {
        const over = f && f.view !== 'foundation' && levelById[f.levelId];
        if (over && over.floorTop > storey.floorTop + 1e-6 && Array.isArray(f.points) && f.points.length >= 3) {
          rings.push(f.points.map(p => ({ x: p.x, z: p.z })));
        }
      });
      return rings;
    };
    const openToTheSky = (loop, levelId) => {
      const storey = levelById[levelId];
      if (!storey) return false;
      const high = storey.wallTop - storey.floorTop;
      const low = (loop.segments || []).some(w => {
        const t = num(w && w.topHeight, high);
        return t < LOW_WALL_FT && t < high - 1;
      });
      if (!low) return false;
      const over = overheadOf(levelId);
      if (!over.length) return false;
      const areaOf = list => list.reduce((sum, poly) => sum + Math.abs(planArea(poly)), 0);
      return areaOf(planRegion([loop.points], over)) > areaOf(planRegion([loop.points], [])) / 2;
    };
    const loopsByLevel = new Map();
    const loopsOn = (levelId, view) => {
      const key = `${levelId}/${view}`;
      if (!loopsByLevel.has(key)) {
        let loops = [];
        try {
          const own = env.walls().filter(w => w && w.levelId === levelId && (w.view || 'plan') === view && w.start && w.end);
          const closed = G.roomLoops ? G.roomLoops(own) : [];
          loops = closed.map(l => l.points);
          if (view === 'plan') loops = closed.filter(l => !openToTheSky(l, levelId)).map(l => l.points);
        } catch (e) { /* keep what was closed */ }
        loopsByLevel.set(key, loops);
      }
      return loopsByLevel.get(key);
    };
    // An INTERIOR wall has its level's rooms on both sides of it. A wall
    // with the outside on either side is the shell; one with rooms on
    // neither side (walls that close nothing yet) is left as the shell too,
    // and so is the wall between the house and its garage, whose garage
    // face runs down past the floor package to the lower slab.
    const isInteriorWall = wall => {
      const frame = joined(wall);
      if (!frame) return false;
      const loops = loopsOn(wall.levelId, wall.view || 'plan');
      if (!loops.length) return false;
      const garages = garageRings([wall.levelId]);
      const mid = (frame.t0 + frame.t1) / 2;
      const inside = off => {
        const q = frame.p(mid, off);
        return loops.some(pts => G.pointInLoop(q, pts)) && !garages.some(pts => G.pointInLoop(q, pts));
      };
      return inside(frame.lo - 0.4) && inside(frame.hi + 0.4);
    };
    const garageRings = ids => {
      const out = [];
      ids.forEach(id => {
        try { (env.garageOutlines(id) || []).forEach(g => { if (g && Array.isArray(g.points) && g.points.length >= 3) out.push(g.points); }); } catch (e) { /* none */ }
      });
      return out;
    };
    // THE BASEMENT SIDE OF A FOUNDATION WALL IS GYP (jb, 29 Nov 2026: "int
    // of the basement wall will always be finished with the white gyp").
    // The face toward the basement's rooms wears drywall from the slab up;
    // below the slab, and the whole outside face, stay concrete.
    const basementGyp = (wall, frame, bottom, top) => {
      if (!frame) return null;
      const loops = loopsOn(wall.levelId, wall.view || 'plan');
      if (!loops.length) return null;
      // A garage's frost walls close a loop too; its side is not basement.
      const garages = garageRings([1, 2, 3]);
      const mid = (frame.t0 + frame.t1) / 2;
      const inside = off => {
        const q = frame.p(mid, off);
        return loops.some(pts => G.pointInLoop(q, pts)) && !garages.some(pts => G.pointInLoop(q, pts));
      };
      const inLo = inside(frame.lo - 0.4), inHi = inside(frame.hi + 0.4);
      if (inLo === inHi) return null;
      const floorY = Math.max(bottom, fdn.slabTop);
      if (!(top > floorY + 1e-4)) return null;
      const gyp = y => (y >= floorY ? COLOURS.drywall : COLOURS.foundation);
      const bare = () => COLOURS.foundation;
      return { lo: inLo ? gyp : bare, hi: inHi ? gyp : bare, cuts: floorY > bottom + 1e-4 ? [floorY] : [] };
    };
    // DRYWALL OFF THE FLOOR (jb, 6 Dec 2026: "leave 1/2" or 1" maybe gap to
    // floor ... not need trim just paint the bottom wall plate black and do
    // the flooring into that gap", then "can we do that drywall feature
    // entire house?"): every drywall face stops PLATE_GAP_FT over the floor
    // it stands on, the plate showing under it in the toe-kick colour. jb is
    // still checking the figure (1/2" to 1"): change it here and in
    // fixtures-3d.js DRYWALL_FLOOR_GAP (the island's pony wall).
    const PLATE_GAP_FT = 0.5 / 12;
    const withPlate = (paint, floorY) => {
      if (!paint || PRINT || !Number.isFinite(floorY)) return paint;
      const band = tint => (typeof tint === 'function' ? y => {
        const c = tint(y);
        return c === COLOURS.drywall && y >= floorY - 1e-6 && y < floorY + PLATE_GAP_FT ? COLOURS.plate : c;
      } : tint);
      // The line at the drywall's foot on the drywall side only: an outside
      // face keeps its finish unbroken.
      const mid = floorY + PLATE_GAP_FT / 2;
      const dry = tint => typeof tint === 'function' && tint(mid) === COLOURS.drywall;
      const at = [floorY, floorY + PLATE_GAP_FT];
      return { ...paint, lo: band(paint.lo), hi: band(paint.hi),
        sideCuts: { lo: dry(paint.lo) ? at : [], hi: dry(paint.hi) ? at : [] } };
    };
    const finishColour = (id, own) => {
      if (typeof own === 'string' && /^#[0-9a-f]{6}$/i.test(own)) return hexRgb(own);
      return FINISH_COLOURS[id] || FINISH_COLOURS.stucco;
    };
    const paintFor = (wall, frame, bottom, top, plate) => {
      if (!frame || !WT || !WT.finishAtFt) return null;
      const loops = loopsOn(wall.levelId, wall.view || 'plan');
      const mid = (frame.t0 + frame.t1) / 2;
      const inside = off => loops.some(pts => G.pointInLoop(frame.p(mid, off), pts));
      const inLo = inside(frame.lo - 0.4), inHi = inside(frame.hi + 0.4);
      const given = !!(wall.finish || wall.finishColor || (wall.finishBands && wall.finishBands.length));
      let outLo = !inLo, outHi = !inHi;
      if (outLo === outHi) { outLo = given || outLo; outHi = given || outHi; }
      const lines = { sill: bottom, plate, head: top };
      wall = carriedWall(wall, lines);
      // THE HEEL BAND (jb, 28 Nov 2026): a wall climbed to a raised soffit
      // wears its `heelFinish` from the plate up, when it has one.
      const heelId = heelFinishOf(wall);
      const inHeel = y => !!heelId && top > plate + 0.01 && y >= plate - 1e-6;
      const outside = y => {
        if (inHeel(y)) return finishColour(heelId, wall.heelColor || null);
        const f = WT.finishAtFt(wall, y, lines); return finishColour(f.id, f.color);
      };
      const cuts = heelId && top > plate + 0.01 ? [plate] : [];
      (wall.finishBands || []).forEach(band => {
        const r = WT.bandRange ? WT.bandRange(band, lines) : null;
        if (r) cuts.push(r.lo, r.hi);
      });
      // A SIDE FACE WITH ITS OWN FINISH (jb, 1 Dec 2026, wall-types.js
      // sideFinishes): `lo` is the right of the stored line, `hi` the left.
      const ownSide = side => {
        const id = WT.sideFinishOf ? WT.sideFinishOf(wall, side) : null;
        return id ? () => finishColour(id, (wall.sideColors && wall.sideColors[side]) || null) : outside;
      };
      return { lo: outLo ? ownSide('right') : () => COLOURS.drywall, hi: outHi ? ownSide('left') : () => COLOURS.drywall, cuts,
        outLo, outHi, lines, carried: wall };
    };

    // ── THE FINISH STANDS OUT OFF THE WALL (jb, 27 Nov 2026) ──────────────
    //
    // jb: brick "a few inches thicker than siding" should show in 3D. Each
    // outside face gets a SKIN: the finish's own thickness (wall-types.js
    // finishById, the house's setting or the catalogue's) standing OUTWARD
    // off the wall, so the framing stays where it was drawn and only the
    // cladding moves. Cut where a band starts or stops, up the wall and
    // along it (its side insets), so a brick wainscot is a slab proud of the
    // siding above it, its top a ledge you can see. The openings go through
    // it, with reveals.
    //
    // AT AN OUTSIDE CORNER the skin runs on past the wall's corner by its
    // own thickness, so the two skins close the corner square between them
    // and, where brick meets siding round a corner, the brick's end stands
    // proud of the siding on the other face -- the step jb asked to see.
    // At an inside corner it stops at the face; the neighbour's skin closes
    // it.
    const SKIN_MIN_FT = 1 / 96;   // an eighth of an inch: below it, no skin
    // A BAND THAT REACHES THE PLATE CARRIES ON UP a wall climbed to a raised
    // soffit, as the elevations carry it (cut-view carriedBands; jb: "i like
    // how the siding moves up automatically"). And a band that stops within
    // half a foot of the plate runs on TO the plate on any wall, as the
    // elevations draw it: a band typed when the storey was 8'-1 1/8" left
    // a 2 3/8" strip of the base finish under the floor once the storey
    // went to 9'-1 1/8" (jb's TIMBER, 30 Nov 2026: "2 dark lines along the
    // middle band" on two sides only).
    function carriedWall(wall, lines) {
      const bands = Array.isArray(wall.finishBands) ? wall.finishBands : [];
      if (!bands.length || !Number.isFinite(lines.plate) || !WT.bandRange) return wall;
      return { ...wall, finishBands: bands.map(band => {
        if (!band || band.toTop) return band;
        const r = WT.bandRange(band, lines);
        return r && r.lo < lines.plate - 0.5 && r.hi >= lines.plate - 0.5 ? { ...band, toTop: true } : band;
      }) };
    }
    function heelFinishOf(wall) {
      const id = wall && typeof wall.heelFinish === 'string' ? wall.heelFinish : null;
      return id && WT && WT.finishById && WT.finishById(id).id === id ? id : null;
    }
    // ── SPECIAL SHAPES ON THE WALL (jb, 28 Nov 2026) ─────────────────────
    //
    // The audit: a ledgestone base and a brick patch drawn as SPECIAL shapes
    // in EXT. FINISH showed on every elevation and not at all in 3D -- jb:
    // "all three, one PR each". A shape is the wall's own (`finishSpecials`,
    // each point `s` feet along the wall from its start and `h` feet above
    // its floor, as the elevations paint it). Here it becomes the finish of
    // the skin cells it covers: the grid is cut at its corners, and along a
    // sloped edge every quarter foot so a raked shape steps finely. Its
    // COLOUR and pattern only: a shape's own thickness is still the later
    // job, so it stands at the thickness of what it covers.
    const SPECIAL_STEP_FT = 0.25;
    function specialsOf(wall, floor) {
      if (wall.gableOf || !Array.isArray(wall.finishSpecials) || !Number.isFinite(floor)) return [];
      return wall.finishSpecials.map((sp, i) => {
        const pts = (Array.isArray(sp && sp.pts) ? sp.pts : [])
          .map(q => ({ t: Number(q && q.s), y: floor + Number(q && q.h) }))
          .filter(q => Number.isFinite(q.t) && Number.isFinite(q.y));
        return pts.length >= 3 && sp.finishId ? { id: sp.finishId, pts, color: sp.color || null, no: sp.finishNo || null,
          area: `s:${wall.id}:${sp.id ?? i}` } : null;
      }).filter(Boolean);
    }
    const insidePts = (pts, t, y) => {
      let hit = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[i], b = pts[j];
        if ((a.y > y) !== (b.y > y) && t < (b.t - a.t) * (y - a.y) / (b.y - a.y) + a.t) hit = !hit;
      }
      return hit;
    };
    // ── WHERE A PANEL FINISH'S JOINTS GO (jb, 6 Dec 2026) ───────────────
    // Every skin face along a wall carries its piece's frame -- corner to
    // corner (the wall's ends plus half its thickness, as the elevations lay
    // it out), sill plate, ceiling line, top -- and the piece's own
    // panelLayout, so whatever it wears (a PANEL the drafter chose or one a
    // customer picks in EXT FINISH) the painter can place the joints
    // (finish-texture.js panelOf). `tex` is the along-the-wall frame a
    // customer's PANEL is painted in.
    function panelFrameOf(wall, lines, head) {
      if (!WT || !WT.panelLayout || !lines || !wall || !wall.start || !wall.end) return null;
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      if (!(len > 1e-6)) return null;
      const half = (WT.wallThicknessFt ? WT.wallThicknessFt(wall) : 0) / 2;
      return {
        sa: -half, sb: len + half, sill: lines.sill, plate: lines.plate,
        head: Number.isFinite(head) ? head : lines.plate,
        set: WT.normalizePanelLayout ? WT.normalizePanelLayout(wall.panelLayout) : null,
        tex: { ax: { x: (wall.end.x - wall.start.x) / len, z: (wall.end.z - wall.start.z) / len }, ox: wall.start.x, oz: wall.start.z },
      };
    }
    function wallRefOf(wall, side, floor, lines, top, ta, tb, end) {
      if (!wall || !wall.start || !wall.end) return null;
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      if (!(len > 1e-6)) return null;
      return { id: String(wall.id), side, floor, sill: lines.sill, plate: lines.plate, head: top, ta, tb,
        ox: wall.start.x, oz: wall.start.z, ux: (wall.end.x - wall.start.x) / len, uz: (wall.end.z - wall.start.z) / len,
        ...(end ? { end: true } : {}) };
    }
    function finishSkin(wall, frame, bottom, top, paint, holes, floor, bodyFrom) {
      if (PRINT || !frame || !paint || !WT || !WT.finishById) return;
      const lines = paint.lines;
      if (paint.carried) wall = paint.carried;
      const E = frame.ends || { lo: [frame.t0, frame.t1], hi: [frame.t0, frame.t1] };
      const asBuilt = wall;
      wearFreeEnds(asBuilt, frame, bottom, top, paint, bodyFrom);
      [['lo', 'hi', -1, paint.outLo], ['hi', 'lo', 1, paint.outHi]].forEach(([side, other, sg, out]) => {
        if (!out) return;
        // A side with its own finish wears it over the whole face (lo is the
        // right of the stored line, hi the left).
        const sideName = side === 'hi' ? 'left' : 'right';
        const wall = WT.sideWall ? WT.sideWall(asBuilt, sideName) : asBuilt;
        const bands = Array.isArray(wall.finishBands) ? wall.finishBands : [];
        const specials = specialsOf(wall, floor);
        const ta = E[side][0], tb = E[side][1];
        if (!(tb - ta > 0.05)) return;
        // WHICH WALL AND WHICH OF ITS AREAS each skin face is (jb, 6 Dec
        // 2026, SAVE TO DRAWING on the 3D EXT FINISH panel): the wall, the
        // face's side, its heights and the line it runs along, and on each
        // face the finish-list.js key of the area it wears (w: the wall, b:
        // a band, s: a special, h: the heel band, f: a side's own finish).
        const ref = wallRefOf(asBuilt, sideName, floor, lines, top, ta, tb);
        const baseKey = WT.sideFinishOf && WT.sideFinishOf(asBuilt, sideName) ? `f:${asBuilt.id}:${sideName}` : `w:${asBuilt.id}`;
        const panelFrame = panelFrameOf(asBuilt, lines, top);
        // Is each end an OUTSIDE corner (this face runs past the other)?
        // A free end (wearFreeEnds) is an outside corner both ways: the
        // skin runs on round it to meet the end's own skin.
        const free = frame.free && (paint.outLo || paint.outHi) ? frame.free : [false, false];
        const outerA = E[side][0] < E[other][0] - 1e-3 || free[0];
        const outerB = E[side][1] > E[other][1] + 1e-3 || free[1];
        // The cells: up the wall at every band edge, along it at every inset.
        const heelId = heelFinishOf(wall);
        const heelOn = !!heelId && top > lines.plate + 0.01;
        const ys = heelOn ? [bottom, top, lines.plate] : [bottom, top];
        const ts = [ta, tb];
        bands.forEach(band => {
          const r = WT.bandRange ? WT.bandRange(band, lines) : null;
          if (r) { ys.push(r.lo, r.hi); }
          const sp = WT.bandSpan ? WT.bandSpan(band, ta, tb) : null;
          if (sp) ts.push(sp.lo, sp.hi);
        });
        specials.forEach(sp => sp.pts.forEach((p, i) => {
          ts.push(p.t); ys.push(p.y);
          const q = sp.pts[(i + 1) % sp.pts.length];
          if (Math.abs(q.t - p.t) > 1e-3 && Math.abs(q.y - p.y) > 1e-3) {
            const n = Math.min(64, Math.ceil(Math.max(Math.abs(q.t - p.t), Math.abs(q.y - p.y)) / SPECIAL_STEP_FT));
            for (let k = 1; k < n; k += 1) { ts.push(p.t + (q.t - p.t) * k / n); ys.push(p.y + (q.y - p.y) * k / n); }
          }
        }));
        const clean = (list, lo, hi) => [...new Set(list.filter(v => Number.isFinite(v) && v >= lo - 1e-6 && v <= hi + 1e-6)
          .map(v => Math.round(v * 1e4) / 1e4))].sort((a, b) => a - b);
        const Y = clean(ys, bottom, top), T = clean(ts, ta, tb);
        const baseAt = (t, y) => {
          if (heelOn && y >= lines.plate) return { id: heelId, color: wall.heelColor || null, no: wall.heelFinishNo || null, area: `h:${asBuilt.id}` };
          for (let i = bands.length - 1; i >= 0; i -= 1) {
            const band = bands[i];
            const r = WT.bandRange ? WT.bandRange(band, lines) : null;
            const sp = WT.bandSpan ? WT.bandSpan(band, ta, tb) : { lo: ta, hi: tb };
            if (r && sp && y >= r.lo && y < r.hi && t >= sp.lo && t < sp.hi) {
              return { id: band.finishId, color: band.color || (band.finishNo ? null : wall.finishColor) || null, no: band.finishNo || null,
                area: `b:${asBuilt.id}:${i}` };
            }
          }
          return { id: wall.finish || WT.DEFAULT_FINISH_ID, color: wall.finishColor || null, no: wall.finishNo || null, area: baseKey };
        };
        // The last shape laid wins, as the elevations paint them.
        const finishAt = (t, y) => {
          for (let i = specials.length - 1; i >= 0; i -= 1) {
            if (insidePts(specials[i].pts, t, y)) {
              const under = baseAt(t, y);
              return { id: specials[i].id, color: specials[i].color || null, no: specials[i].no, special: true,
                thickIn: Number(WT.finishById(under.id).thicknessIn) || 0, area: specials[i].area };
            }
          }
          return baseAt(t, y);
        };
        for (let j = 0; j + 1 < Y.length; j += 1) {
          const y0 = Y[j], y1 = Y[j + 1];
          if (!(y1 - y0 > 1e-3)) continue;
          // Along the row, neighbouring cells of one finish are one piece.
          const runs = [];
          for (let i = 0; i + 1 < T.length; i += 1) {
            const a = T[i], b = T[i + 1];
            if (!(b - a > 1e-3)) continue;
            const f = finishAt((a + b) / 2, (y0 + y1) / 2);
            const last = runs[runs.length - 1];
            if (last && last.id === f.id && last.color === f.color && !!last.special === !!f.special
              && last.thickIn === f.thickIn && (last.no || null) === (f.no || null) && last.area === f.area) last.b = b;
            else runs.push({ a, b, id: f.id, color: f.color, no: f.no || null, special: !!f.special, thickIn: f.thickIn, area: f.area });
          }
          runs.forEach(run => {
            const th = run.special
              ? Math.max(SKIN_MIN_FT, (Number(run.thickIn) || 0) / 12)
              : (Number(WT.finishById(run.id).thicknessIn) || 0) / 12;
            if (!(th >= SKIN_MIN_FT)) return;
            const a = run.a - (outerA && Math.abs(run.a - ta) < 1e-3 ? th : 0);
            const b = run.b + (outerB && Math.abs(run.b - tb) < 1e-3 ? th : 0);
            const face = frame[side];
            const lo = sg < 0 ? face - th : face, hi = sg < 0 ? face : face + th;
            const sub = { ...frame, lo, hi, t0: a, t1: b, ends: { lo: [a, b], hi: [a, b] }, noFill: true };
            const n0 = faces.length;
            wallWithOpenings(sub, y0, y1, holes, 'finish', finishColour(run.id, run.color), faces, null, null);
            // THE TEXTURE'S CO-ORDINATES (step 3): feet along the wall from
            // its start, feet up. A reveal or an end runs across the wall,
            // so it measures across instead; a ledge or soffit has none.
            const textured = run.id !== 'pfm' && (WT.finishTextureOn ? WT.finishTextureOn(run.id) : true);
            for (let k = n0; k < faces.length; k += 1) {
              faces[k].finish = run.id;
              // ITS FINISH NUMBER (jb, 6 Dec 2026, finish-list.js), for the
              // 3D EXT FINISH panel's CHANGE FINISH n.
              if (run.no) faces[k].finishNo = run.no;
              if (ref) { faces[k].wallRef = ref; faces[k].area = run.area; }
              const nn = normalOf(faces[k].pts);
              if (Math.abs(nn.y) > 0.7) continue;
              const alongN = Math.abs(nn.x * frame.n.x + nn.z * frame.n.z) > 0.7;
              if (alongN && panelFrame) faces[k].panelFrame = panelFrame;
              if (!textured) continue;
              faces[k].tex = { ax: alongN ? frame.u : frame.n, ox: wall.start.x, oz: wall.start.z };
            }
          });
        }
      });
    }

    // ── A FREE END WEARS THE FINISH (jb, 1 Dec 2026, TIMBER's entry) ─────
    //
    // "the fascia is DARK STUCCO and the 2 stub walls i have all DARK
    // STUCCO but they look differnt colors and there are lines". A wing
    // wall's front -- an end no other wall meets -- was left as bare wall
    // body (the tan the house's raw walls are), so the 1 FT front of each
    // stub read as a different colour from its stucco sides and from the
    // stucco fascia over it. The skin wraps round it now: the bare end is
    // replaced, flush where it stood, by one face for each finish up it --
    // the outside face's finish (the face without a side finish of its own
    // when both are outside), its heel band over the plate -- textured
    // across the wall, as a skin's own ends are -- a box the finish's
    // thickness deep, the side skins running on round it, so its face lies
    // in the plane of a fascia in that finish hung over it (dressRoof
    // stands such a board's face out by the same thickness) and blendSeams
    // joins them where they match.
    function wearFreeEnds(wall, frame, bottom, top, paint, bodyFrom) {
      if (!Number.isFinite(bodyFrom) || !frame.free || !(paint.outLo || paint.outHi)) return;
      const sides = [['lo', 'right', paint.outLo], ['hi', 'left', paint.outHi]].filter(s => s[2]);
      const pick = sides.find(([, name]) => !(WT.sideFinishOf && WT.sideFinishOf(wall, name))) || sides[0];
      const worn = WT.sideWall ? WT.sideWall(wall, pick[1]) : wall;
      const lines = paint.lines;
      const heelId = heelFinishOf(worn);
      const heelOn = !!heelId && top > lines.plate + 0.01;
      const bandsOf = Array.isArray(worn.finishBands) ? worn.finishBands : [];
      const baseKey = WT.sideFinishOf && WT.sideFinishOf(wall, pick[1]) ? `f:${wall.id}:${pick[1]}` : `w:${wall.id}`;
      const finishAt = y => {
        if (heelOn && y >= lines.plate) return { id: heelId, color: worn.heelColor || null, no: worn.heelFinishNo || null, area: `h:${wall.id}` };
        const f = WT.finishAtFt(worn, y, lines);
        const i = f.band ? bandsOf.indexOf(f.band) : -1;
        return { id: f.id, color: f.color, no: f.no, area: i >= 0 ? `b:${wall.id}:${i}` : baseKey };
      };
      const ref = wallRefOf(wall, pick[1], null, lines, top, null, null, true);
      const ys = [bottom, top];
      if (heelOn) ys.push(lines.plate);
      (Array.isArray(worn.finishBands) ? worn.finishBands : []).forEach(band => {
        const r = WT.bandRange ? WT.bandRange(band, lines) : null;
        if (r) ys.push(r.lo, r.hi);
      });
      const Y = [...new Set(ys.filter(v => Number.isFinite(v) && v >= bottom - 1e-6 && v <= top + 1e-6)
        .map(v => Math.round(v * 1e4) / 1e4))].sort((a, b) => a - b);
      const textured = id => id !== 'pfm' && (WT.finishTextureOn ? WT.finishTextureOn(id) : true);
      [[0, -1], [1, 1]].forEach(([k, sg]) => {
        if (!frame.free[k]) return;
        const t = frame.ends ? frame.ends.lo[k] : (k ? frame.t1 : frame.t0);
        const dir = { x: frame.u.x * sg, y: 0, z: frame.u.z * sg };
        // The body's own end face: facing out along the wall, at its end.
        const at = faces.findIndex((f, i) => {
          if (i < bodyFrom || (f.kind !== 'wall' && f.kind !== 'garageWall')) return false;
          const nn = normalOf(f.pts);
          if (nn.x * dir.x + nn.z * dir.z < 0.999) return false;
          const q = f.pts[0];
          const along = (q.x - wall.start.x) * frame.u.x + (q.z - wall.start.z) * frame.u.z;
          return Math.abs(along - t) < 1e-3;
        });
        if (at < 0) return;
        const body = faces[at];
        const pieces = [];
        for (let j = 0; j + 1 < Y.length; j += 1) {
          const y0 = Y[j], y1 = Y[j + 1];
          if (!(y1 - y0 > 1e-3)) continue;
          const f = finishAt((y0 + y1) / 2);
          const last = pieces[pieces.length - 1];
          if (last && last.id === f.id && last.color === f.color && (last.no || null) === (f.no || null) && last.area === f.area) last.y1 = y1;
          else pieces.push({ y0, y1, id: f.id, color: f.color, no: f.no || null, area: f.area });
        }
        // Each piece a box its finish's thickness deep out from the end,
        // as wide as the wall body; the side skins run on over its sides.
        faces.splice(at, 1);
        pieces.forEach(pc => {
          const th = (Number(WT.finishById(pc.id).thicknessIn) || 0) / 12;
          const n0 = faces.length;
          if (!(th >= SKIN_MIN_FT)) {
            // No thickness to speak of: the bare end, painted.
            facing([frame.at(t, frame.lo, pc.y0), frame.at(t, frame.hi, pc.y0), frame.at(t, frame.hi, pc.y1), frame.at(t, frame.lo, pc.y1)],
              dir, 'finish', finishColour(pc.id, pc.color), null, faces);
          } else {
            const a = k ? t : t - th, b = k ? t + th : t;
            const sub = { ...frame, t0: a, t1: b, ends: { lo: [a, b], hi: [a, b] }, noFill: true };
            wallWithOpenings(sub, pc.y0, pc.y1, [], 'finish', finishColour(pc.id, pc.color), faces, null, null);
          }
          for (let i = n0; i < faces.length; i += 1) {
            const f = faces[i];
            f.finish = pc.id;
            if (pc.no) f.finishNo = pc.no;
            if (ref) { f.wallRef = ref; f.area = pc.area; }
            if (body.group != null) f.group = body.group;
            if (!textured(pc.id)) continue;
            const nn = normalOf(f.pts);
            if (Math.abs(nn.y) > 0.7) continue;
            const alongN = Math.abs(nn.x * frame.n.x + nn.z * frame.n.z) > 0.7;
            f.tex = { ax: alongN ? frame.u : frame.n, ox: wall.start.x, oz: wall.start.z };
          }
        });
      });
    }

    // ── WALLS ─────────────────────────────────────────────────────────────
    // The walls each one can meet at a corner: same level, same view.
    const wallThick = wall => thicknessFt(wall, (wall.view || 'plan') === 'foundation' ? 8 : 5.5);
    const peersBy = new Map();
    const peersOf = wall => {
      const key = `${wall.levelId}|${wall.view || 'plan'}`;
      if (!peersBy.has(key)) {
        peersBy.set(key, env.walls().filter(w => w && w.start && w.end && w.levelId === wall.levelId
          && (w.view || 'plan') === (wall.view || 'plan')).map(w => ({ wall: w, frame: wallFrame(w, wallThick(w)) })));
      }
      return peersBy.get(key);
    };
    const joined = wall => joinedFrame(wall, wallThick(wall), peersOf(wall));
    const raisedEaves = [];
    let roofBases = null;          // lowerRoofsBelow, filled on first use
    const heelSpans = new Map();   // wall -> the stretches its raised edges run over (heelTopFor)
    env.roofs().forEach(roof => {
      const pts = (roof && roof.points) || [];
      const n = pts.length;
      const heel = Array.isArray(roof && roof.edgeHeelIn) && roof.edgeHeelIn.length === n ? roof.edgeHeelIn : null;
      // The whole-roof RAISE HEEL (roof.heelIn) lifts every eave; a drop
      // leaves the wall on its plate, the board hanging past it.
      const raise = Math.max(0, CV.roofHeelShiftFt ? CV.roofHeelShiftFt(roof) : 0);
      if ((!heel && !(raise > 0)) || n < 3) return;
      let base;
      try { base = CV.roofBaseElev(roof, stack, env); } catch (e) { return; }
      if (!Number.isFinite(base)) return;
      // Which side of an edge the roof lies on: the side its middle is.
      const mid = { x: pts.reduce((t, p) => t + p.x, 0) / n, z: pts.reduce((t, p) => t + p.z, 0) / n };
      const sideOf = (a, b) => Math.sign((mid.x - a.x) * (b.z - a.z) - (mid.z - a.z) * (b.x - a.x));
      const overOf = i => (Array.isArray(roof.edgeOverhang) && Number.isFinite(Number(roof.edgeOverhang[i]))
        ? Number(roof.edgeOverhang[i]) : Number(roof.overhang) || 0);
      // How far each end of edge i runs past the wall line of the edge it
      // meets there (that edge's overhang), for heelTopFor's lower-roof trim.
      const endOvers = i => [Math.max(0, overOf((i + n - 1) % n)), Math.max(0, overOf((i + 1) % n))];
      pts.forEach((a, i) => {
        const kind = roof.edges && roof.edges[i];
        if (kind === 'sloped' || kind === 'joint' || kind === 'flush') return;
        // AND THE GABLE END CLIMBS WITH THEM, by the roof's RAISE HEEL (jb,
        // 28 Nov 2026: "the heel height on the 3D shouldn't go past the corner
        // below the eave"). With only the eave walls up, their raised ends
        // stood out past the gable end's face at every corner, the gable over
        // them a thinner board. Now the corner is the walls' own, square,
        // and the gable stands on the raised wall.
        if (kind === 'gable') {
          if (!(raise > 0)) return;
          const overG = Array.isArray(roof.edgeOverhang) && Number.isFinite(Number(roof.edgeOverhang[i]))
            ? Number(roof.edgeOverhang[i]) : Number(roof.overhang) || 0;
          raisedEaves.push({ a, b: pts[(i + 1) % n], base, lift: raise, reach: overG + 1, inSide: sideOf(a, pts[(i + 1) % n]),
            gable: true, over: overG, roof, ends: endOvers(i) });
          return;
        }
        const lift = (heel ? Math.max(0, Number(heel[i]) || 0) / 12 : 0) + raise;
        if (!(lift > 0)) return;
        const over = Array.isArray(roof.edgeOverhang) && Number.isFinite(Number(roof.edgeOverhang[i]))
          ? Number(roof.edgeOverhang[i]) : Number(roof.overhang) || 0;
        raisedEaves.push({ a, b: pts[(i + 1) % n], base, lift, reach: over + 1, inSide: sideOf(a, pts[(i + 1) % n]), roof, ends: endOvers(i) });
      });
    });
    const footedLevels = new Set();
    env.walls().forEach(wall => {
      if (!wall || !wall.start || !wall.end || wall.levelId < 0) return;
      const n0 = faces.length;
      wallOne(wall);
      // A partition stands on its own floor: never skin it across the band.
      if (isInteriorWall(wall)) for (let k = n0; k < faces.length; k++) faces[k].ownFloor = true;
      mark(n0, (wall.view || 'plan') === 'foundation' || wall.levelId === 1 ? 'fdn' : `L${wall.levelId}`);
    });
    heelInfills();
    {
      const n0 = faces.length;
      footedLevels.forEach(levelId => footingSolid(levelId));
      mark(n0, 'fdn');
    }
    // ── THE STRIP FOOTING: ONE SOLID UNDER THE CONCRETE ──────────────────
    //
    // jb, 29 Nov 2026 (TIMBER from underneath): "the footings should be
    // centered under the 8" conc part of the wall (or the center of a ICF
    // wall). and the stub walls are alligned with the foundation so the
    // footing should also align, and the corners shouldnt show sams. the
    // front inner corner is missing a small peice too". Each wall's footing
    // was its whole body (concrete AND 2x6 lining) grown to 20", a box of
    // its own: off centre, out of line with an 8" stub beside it, a seam at
    // every corner and a notch where a short jog's boxes did not reach.
    // Now the footing rectangles are footing-outline.js's -- centred on the
    // concrete, run out to the far edge of the footing they meet -- and
    // their union is stood up as one solid: top and bottom cut in bands
    // with no lines between them, a side on each straight run of outline.
    function footingSolid(levelId) {
      const FO = window.DraftFootingOutline;
      let rects = [];
      try {
        rects = FO.footingRects({ walls: env.walls(), levelId, levelAssemblies: saved && saved.levelAssemblies });
      } catch (e) { rects = []; }
      // A STEPPED WALL'S FOOTING STEPS WITH IT (jb, 21 Dec 2026): each
      // piece's footing tops out at its own base, so the rectangles go up as
      // one solid per height, lapping where they meet at a step.
      const depth = fdn.wallBottom - fdn.footingBottom;
      const byBase = new Map();
      rects.forEach(r => {
        const base = Math.round(num(r.wall && r.wall.baseHeight) * 192) / 192;
        if (!byBase.has(base)) byBase.set(base, []);
        byBase.get(base).push(r);
      });
      byBase.forEach((list, base) => footingSolidAt(list.map(r => r.ring).filter(r => r && r.length >= 3),
        fdn.wallBottom + base, fdn.wallBottom + base - depth));
    }
    function footingSolidAt(rings, top, bottom) {
      const FO = window.DraftFootingOutline;
      if (!rings.length) return;
      if (!(top - bottom > 1e-4)) return;
      // A PRINT is closed solids a slicer welds: a box per rectangle, the
      // boxes lapping where footings meet, as a printer takes them.
      if (PRINT) { rings.forEach(r => prism(r, bottom, top, 'footing', COLOURS.footing, faces)); return; }
      const traps = planRegion(rings, []);
      traps.forEach(t => {
        faces.push(flatFace(t, top, true, 'footing', COLOURS.footing));
        faces.push(flatFace(t, bottom, false, 'footing', COLOURS.footing));
      });
      const inUnion = q => rings.some(r => {
        let c = false;
        for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1) {
          if ((r[i].z > q.z) !== (r[j].z > q.z)
            && q.x < (r[j].x - r[i].x) * (q.z - r[i].z) / (r[j].z - r[i].z) + r[i].x) c = !c;
        }
        return c;
      });
      FO.outlineOf(rings).forEach(seg => {
        const dx = seg.end.x - seg.start.x, dz = seg.end.z - seg.start.z;
        const len = Math.hypot(dx, dz);
        if (!(len > 1e-4)) return;
        const mid = { x: (seg.start.x + seg.end.x) / 2, z: (seg.start.z + seg.end.z) / 2 };
        let nx = dz / len, nz = -dx / len;
        // Out is the side with open ground.
        if (inUnion({ x: mid.x + nx * 0.01, z: mid.z + nz * 0.01 })) { nx = -nx; nz = -nz; }
        facing([
          { x: seg.start.x, y: bottom, z: seg.start.z }, { x: seg.end.x, y: bottom, z: seg.end.z },
          { x: seg.end.x, y: top, z: seg.end.z }, { x: seg.start.x, y: top, z: seg.start.z },
        ], { x: nx, y: 0, z: nz }, 'footing', COLOURS.footing, null, faces);
      });
    }
    // ── A RAISED HEEL: THE WALL UNDER IT CLIMBS TO THE SOFFIT ────────────
    //
    // jb, 28 Nov 2026: with every eave raised, the roof and its fascia went
    // up and left an open slot over the plate. The elevations' own rule
    // (cut-view.js heelTopAt; Movie, 29 Oct: "the lower wall extends up
    // until it hits the soffit / fascia"): a wall along a raised eave, inside
    // it by no more than its overhang and a foot, on the plate that roof
    // bears on, stands up by the lift -- its own finish all the way, the
    // fascia's foot landing on its top.
    function heelTopFor(wall, top) {
      if (!raisedEaves.length) return top;
      const wx = wall.end.x - wall.start.x, wz = wall.end.z - wall.start.z;
      const wLen = Math.hypot(wx, wz);
      if (!(wLen > 1e-6)) return top;
      const mid = { x: (wall.start.x + wall.end.x) / 2, z: (wall.start.z + wall.end.z) / 2 };
      let out = top;
      const spans = [];
      raisedEaves.forEach(({ a, b, base, lift, reach, inSide, roof, ends }) => {
        if (Math.abs(base - top) > 0.6) return;
        const gx = b.x - a.x, gz = b.z - a.z;
        const gLen = Math.hypot(gx, gz);
        if (!(gLen > 1e-6)) return;
        if (Math.abs(wx * gz - wz * gx) / (wLen * gLen) > 0.2) return;
        const along = ((mid.x - a.x) * gx + (mid.z - a.z) * gz) / gLen;
        const off = Math.abs((mid.x - a.x) * gz - (mid.z - a.z) * gx) / gLen;
        if (off > reach) return;
        // ONLY UNDER ITS OWN ROOF (jb, 21 Dec 2026, 119 Bottomley: "the
        // walls are doing something funny poking through the roof"). The
        // bay's front wall stood a foot out past the main roof's raised
        // gable end, under the bay's own lower roof, and climbed to the main
        // heel anyway, up through the bay roof at its eaves. A wall outside
        // the edge (on the side away from the roof) does not climb under it.
        if (off > 0.05 && Math.sign((mid.x - a.x) * gz - (mid.z - a.z) * gx) !== inSide) return;
        // The stretch of the wall (feet from its start) the edge runs over.
        let tA = ((a.x - wall.start.x) * wx + (a.z - wall.start.z) * wz) / wLen;
        let tB = ((b.x - wall.start.x) * wx + (b.z - wall.start.z) * wz) / wLen;
        // NOT OUT OVER A LOWER ROOF (jb, 21 Dec 2026, 119 Bottomley: "on the
        // left the wall pops up above the roof"). Each end of the edge runs
        // past the wall line it meets by that edge's overhang; where a lower
        // roof covers that bit of this wall (the bay roof the side wall runs
        // on under), the wall stays at its plate there instead of standing
        // up to the soffit through the lower roof.
        if (ends) {
          const dir = tB >= tA ? 1 : -1;
          const trimA = lowerRoofOver(wall, tA, tA + dir * ends[0], roof, base + lift);
          const trimB = lowerRoofOver(wall, tB, tB - dir * ends[1], roof, base + lift);
          if (trimA) tA += dir * ends[0];
          if (trimB) tB -= dir * ends[1];
        }
        spans.push([Math.min(tA, tB), Math.max(tA, tB), base + lift]);
        if (along < 0 || along > gLen) return;
        out = Math.max(out, base + lift);
      });
      heelSpans.set(wall, out > top ? spans : null);
      return out;
    }
    // Another roof, below `top`, over the wall's stretch t0..t1 (feet from
    // its start, the middle of it on the wall's line).
    function lowerRoofsBelow(top, own) {
      if (!roofBases) {
        roofBases = [];
        env.roofs().forEach(r => {
          if (!r || !Array.isArray(r.points) || r.points.length < 3) return;
          let b; try { b = CV.roofBaseElev(r, stack, env); } catch (e) { return; }
          if (Number.isFinite(b)) roofBases.push({ roof: r, base: b });
        });
      }
      return roofBases.filter(o => o.roof !== own && o.base < top - 0.05);
    }
    function lowerRoofOver(wall, t0, t1, own, top) {
      if (!(Math.abs(t1 - t0) > 0.05) || !G.pointInLoop) return false;
      const wx = wall.end.x - wall.start.x, wz = wall.end.z - wall.start.z;
      const wLen = Math.hypot(wx, wz);
      const t = (t0 + t1) / 2;
      const q = { x: wall.start.x + wx / wLen * t, z: wall.start.z + wz / wLen * t };
      return lowerRoofsBelow(top, own).some(o => G.pointInLoop(q, o.roof.points));
    }
    // THE MAIN WALL CARRIED ON OVER A LOWER ROOF (jb, 21 Dec 2026, 119
    // Bottomley: "the little extra wall and different color wall showing in
    // little triangle areas above the 2nd front roof ... it would be better
    // if the main wall siding hatch filled in these areas"). A raised gable
    // end stands on its wall line, the heel band (plate to raised plate)
    // under it. Where a bay or porch jogs out under its own lower roof, no
    // wall is drawn on that line, so between the lower roof and the gable
    // the house stood open. Each such stretch of the line, with a lower roof
    // outside it and no wall on it, is filled plate to raised plate by a
    // copy of the wall the line does carry (its finish, its thickness); the
    // lower roof hides all of it but what shows above its slope.
    function heelInfills() {
      raisedEaves.forEach(({ a, b, base, lift, inSide, gable, over, roof }) => {
        if (!gable || !(lift > 0.05)) return;
        const gx = b.x - a.x, gz = b.z - a.z;
        const gLen = Math.hypot(gx, gz);
        if (!(gLen > 1e-6)) return;
        const ux = gx / gLen, uz = gz / gLen;
        // In toward the roof.
        let nx = -uz, nz = ux;
        if (Math.sign((-uz) * gz - ux * gx) === 0) return;
        const sideN = Math.sign((a.x + nx - a.x) * gz - (a.z + nz - a.z) * gx);
        if (sideN !== inSide) { nx = -nx; nz = -nz; }
        const L0 = { x: a.x + nx * over, z: a.z + nz * over };
        const at = (t, off) => ({ x: L0.x + ux * t + nx * off, z: L0.z + uz * t + nz * off });
        // Walls standing on the line, on the plate this roof bears on.
        const onLine = env.walls().filter(w => {
          if (!w || !w.start || !w.end || (w.view || 'plan') !== 'plan' || w.levelId <= 1 || isInteriorWall(w)) return false;
          const storey = levelById[w.levelId];
          if (!storey || Math.abs(storey.wallTop - base) > 0.6) return false;
          const wx = w.end.x - w.start.x, wz = w.end.z - w.start.z;
          const wLen = Math.hypot(wx, wz);
          if (!(wLen > 1e-6) || Math.abs(wx * uz - wz * ux) / wLen > 0.02) return false;
          const off = q => (q.x - L0.x) * nx + (q.z - L0.z) * nz;
          return Math.abs(off(w.start)) < 0.1 && Math.abs(off(w.end)) < 0.1;
        }).map(w => {
          const t = q => (q.x - L0.x) * ux + (q.z - L0.z) * uz;
          return { wall: w, lo: Math.min(t(w.start), t(w.end)), hi: Math.max(t(w.start), t(w.end)) };
        });
        if (!onLine.length) return;
        const lower = lowerRoofsBelow(base + lift, roof);
        if (!lower.length) return;
        // Break points: wall ends and the lower roofs' corners, on the line.
        const cuts = new Set([0, gLen]);
        onLine.forEach(o => { cuts.add(o.lo); cuts.add(o.hi); });
        lower.forEach(o => o.roof.points.forEach(q => cuts.add((q.x - L0.x) * ux + (q.z - L0.z) * uz)));
        const ts = [...cuts].filter(t => t >= -1e-6 && t <= gLen + 1e-6).sort((p, q) => p - q);
        const runs = [];
        for (let i = 0; i + 1 < ts.length; i += 1) {
          const t0 = ts[i], t1 = ts[i + 1];
          if (!(t1 - t0 > 0.05)) continue;
          const tm = (t0 + t1) / 2;
          if (onLine.some(o => tm > o.lo - 1e-6 && tm < o.hi + 1e-6)) continue;
          // A lower roof just outside the line, and this roof just inside it.
          if (!lower.some(o => G.pointInLoop(at(tm, -0.3), o.roof.points))) continue;
          if (!G.pointInLoop(at(tm, 0.3), roof.points)) continue;
          const last = runs[runs.length - 1];
          if (last && t0 - last[1] < 0.06) last[1] = t1; else runs.push([t0, t1]);
        }
        runs.forEach(([t0, t1]) => {
          // The wall the line carries nearest the run lends its finish.
          const gap = o => Math.max(0, o.lo - t1, t0 - o.hi);
          const donor = onLine.slice().sort((p, q) => gap(p) - gap(q))[0].wall;
          const storey = levelById[donor.levelId];
          // Along the donor's own stored line, so its reference line holds.
          const dx = donor.end.x - donor.start.x, dz = donor.end.z - donor.start.z;
          const dLen = Math.hypot(dx, dz);
          const dt = t => { const q = at(t, 0); return ((q.x - donor.start.x) * dx + (q.z - donor.start.z) * dz) / dLen; };
          const onDonor = s => ({ x: donor.start.x + dx / dLen * s, z: donor.start.z + dz / dLen * s });
          const copy = { ...donor, id: `${donor.id}~heel`, start: onDonor(dt(t0)), end: onDonor(dt(t1)), finishBands: [] };
          const frame = wallFrame(copy, wallThick(donor));
          if (!frame) return;
          frame.t0 = 0; frame.t1 = frame.len;
          const n0 = faces.length;
          const bottom = CV.faceSillFt(env, { level: storey, garage: null }, stack);
          const paint = paintFor(copy, frame, bottom, base + lift, base);
          wallWithOpenings(frame, base, base + lift, [], 'wall', COLOURS.wall, faces, counts, paint);
          finishSkin(copy, frame, base, base + lift, paint, [], storey.floorTop, n0);
          mark(n0, `L${donor.levelId}`);
        });
      });
    }
    // A CLIMBED WALL IN PIECES: the stretches its raised edges run over
    // stand at the raised top, the rest at the plate -- [t0, t1, top] in
    // feet along the frame, in order, end to end. One piece when the whole
    // wall climbs (or none does).
    function heelPieces(wall, frame, plateTop, top) {
      const spans = heelSpans.get(wall);
      if (!spans || !spans.length || !frame || !(top - plateTop > 0.05)) return [[frame && frame.t0, frame && frame.t1, top]];
      const T0 = frame.t0, T1 = frame.t1, tol = 0.05;
      // Each stretch stands as high as the highest raised edge over it (no
      // higher than the wall's own climb), else at the plate.
      const cuts = [...new Set([T0, T1, ...spans.flatMap(([lo, hi]) => [lo, hi]).filter(t => t > T0 + tol && t < T1 - tol)])].sort((p, q) => p - q);
      const heightAt = t => spans.reduce((h, [lo, hi, y]) => (t > lo - 1e-6 && t < hi + 1e-6 ? Math.max(h, Math.min(y, top)) : h), plateTop);
      const out = [];
      for (let i = 0; i + 1 < cuts.length; i += 1) {
        const y = heightAt((cuts[i] + cuts[i + 1]) / 2);
        const last = out[out.length - 1];
        if (last && Math.abs(last[2] - y) < 1e-9) last[1] = cuts[i + 1]; else out.push([cuts[i], cuts[i + 1], y]);
      }
      return out.length ? out : [[T0, T1, top]];
    }
    // The frame cut to the stretch a..b: a cut end is square and meets the
    // next piece (never free).
    function framePiece(frame, a, b) {
      if (Math.abs(a - frame.t0) < 1e-9 && Math.abs(b - frame.t1) < 1e-9) return frame;
      const E = frame.ends || { lo: [frame.t0, frame.t1], hi: [frame.t0, frame.t1] };
      const keepLo = Math.abs(a - frame.t0) < 1e-9, keepHi = Math.abs(b - frame.t1) < 1e-9;
      const free = frame.free ? [keepLo && frame.free[0], keepHi && frame.free[1]] : frame.free;
      return { ...frame, t0: a, t1: b, free,
        ends: { lo: [keepLo ? E.lo[0] : a, keepHi ? E.lo[1] : b], hi: [keepLo ? E.hi[0] : a, keepHi ? E.hi[1] : b] } };
    }
    // The record a stepped piece's pony wall is painted as: the piece's
    // line, on the first storey (so inside and outside are read off the
    // floor it carries), in the finish of the main floor wall standing on it.
    function ponyOver(wall) {
      const first = (stack.floors || []).filter(l => l && Number(l.id) !== 1).slice().sort((a, b) => a.floorTop - b.floorTop)[0] || null;
      const levelId = first ? first.id : 3;
      const wx = wall.end.x - wall.start.x, wz = wall.end.z - wall.start.z, wl = Math.hypot(wx, wz) || 1;
      const mid = { x: (wall.start.x + wall.end.x) / 2, z: (wall.start.z + wall.end.z) / 2 };
      const above = env.walls().find(w => w && Number(w.levelId) === Number(levelId) && (w.view || 'plan') === 'plan'
        && w.start && w.end && Math.abs((w.end.x - w.start.x) * wz - (w.end.z - w.start.z) * wx)
          / ((Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z) || 1) * wl) < 0.05
        && Math.abs(((mid.x - w.start.x) * (w.end.z - w.start.z) - (mid.z - w.start.z) * (w.end.x - w.start.x))
          / (Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z) || 1)) < 1.5);
      const keep = above ? { finish: above.finish, finishColor: above.finishColor, finishBands: above.finishBands,
        sideFinishes: above.sideFinishes, sideColors: above.sideColors } : {};
      return { ...wall, ...keep, levelId, view: 'plan', fdnStep: undefined };
    }
    function wallOne(wall) {
      const view = wall.view || 'plan';
      if (view === 'foundation') {
        const garage = CV.garageOfWall(wall, env, garageCache);
        const top = garage ? fdn.wallBottom + num(wall.topHeight, 8)
          : Math.min(fdn.wallBottom + num(wall.topHeight, 8), fdn.wallTop - plateFt);
        const bottom = fdn.wallBottom + num(wall.baseHeight);
        const t = thicknessFt(wall, 8);
        // A door drawn in a foundation wall (a detached garage's frost wall)
        // is cut down to the slab it closes onto.
        const fFrame = joined(wall);
        wallWithOpenings(fFrame, bottom, top, holesFor(wall, bottom, top, garage),
          'foundation', COLOURS.foundation, faces, counts, garage ? null : withPlate(basementGyp(wall, fFrame, bottom, top), Math.max(bottom, fdn.slabTop)));
        // A STEPPED PIECE'S PONY WALL (jb, 21 Dec 2026: "usually a 2x6 pony
        // wall or whatever is being used for the main floor wall type"):
        // framed from its lowered top of concrete up to the bearing line,
        // wearing the finish of the main floor wall over it.
        if (!garage && wall.fdnStep === true && fdn.wallTop - plateFt - top > 1 / 96) {
          const pony = ponyOver(wall);
          const pPaint = paintFor(pony, fFrame, top, fdn.wallTop, fdn.wallTop);
          wallWithOpenings(fFrame, top, fdn.wallTop, holesFor(wall, top, fdn.wallTop, null),
            'wall', COLOURS.wall, faces, counts, withPlate(pPaint, top));
        }
        // The strip footing under a wall that bears on one (base at 0).
        // Bearing CONCRETE (8" concrete, ICF, the stock 8" CONC + 2X6) is
        // footed as one solid after the walls (footingSolids), from the
        // same rectangles the FOUNDATION plan dashes its outline round.
        const FO = window.DraftFootingOutline;
        if (FO && FO.footingRects && FO.isFooted(wall)) {
          const f = wallFrame(wall, t);
          if (f) footprints.push([f.p(f.t0, f.lo), f.p(f.t1, f.lo), f.p(f.t1, f.hi), f.p(f.t0, f.hi)]);
          footedLevels.add(Number(wall.levelId));
        } else if (num(wall.baseHeight) <= 0.01) {
          // THE WALL'S OWN BODY GROWN BY THE SAME AMOUNT ON EVERY SIDE (jb,
          // 27 Nov 2026: "the footing look a bit funny"). It was the wall
          // re-drawn centre-line at the footing's width, which runs each end
          // on half a footing past the corner -- an ear at every corner of a
          // face-line wall. Grown from the body, the two footings at a corner
          // end on each other's outer edge, square.
          const wide = Math.max(t, num(fdn.footingWidthIn, 20) / 12);
          const f = wallFrame(wall, t);
          if (f) footprints.push([f.p(f.t0, f.lo), f.p(f.t1, f.lo), f.p(f.t1, f.hi), f.p(f.t0, f.hi)]);
          if (f) {
            const d = (wide - t) / 2;
            const ring = [f.p(f.t0 - d, f.lo - d), f.p(f.t1 + d, f.lo - d), f.p(f.t1 + d, f.hi + d), f.p(f.t0 - d, f.hi + d)];
            prism(ring, fdn.footingBottom, bottom, 'footing', COLOURS.footing, faces);
          }
        }
        counts.foundationWalls += 1;
        return;
      }
      // A basement wall (FOUNDATION level, plan view) stands on the slab.
      if (wall.levelId === 1) {
        const bottom = fdn.slabTop;
        const top = Math.min(bottom + num(wall.topHeight, 8), fdn.wallTop);
        const frame = joined(wall);
        const holes = holesFor(wall, bottom, top, null);
        const paint = withPlate(paintFor(wall, frame, bottom, top, top), bottom);
        wallWithOpenings(frame, bottom, top, holes, 'wall', COLOURS.wall, faces, counts, paint);
        counts.walls += 1;
        return;
      }
      const storey = levelById[wall.levelId];
      if (!storey) return;
      const garage = CV.garageOfWall(wall, env, garageCache);
      // AN 8'-0" WALL STANDS AT ITS STOREY'S HEIGHT (jb, 28 and 30 Nov 2026):
      // the old wall-tool default, read as PROJECT everywhere else
      // (level-assembly.js storeyWallHeightFt), so a MAIN FL raised to
      // 9'-1 1/8" does not leave its hand-drawn partitions a foot short.
      const legacyFt = window.DraftLevelAssembly?.LEGACY_WALL_TOP_FT ?? 8;
      const ownFt = num(wall.topHeight, storey.wallTop - storey.floorTop);
      let top = storey.floorTop + (Math.abs(ownFt - legacyFt) < 1 / 192 ? storey.wallTop - storey.floorTop : ownFt);
      let bottom;
      if (garage) {
        const plate = roofBaseFor(garage);
        if (plate != null) top = plate;
        bottom = CV.faceSillFt(env, { level: storey, garage }, stack);
      } else if (isInteriorWall(wall)) {
        // AN INTERIOR WALL STANDS ON ITS OWN FLOOR (jb, 29 Nov 2026: "the
        // main floor INTERIOR walls should only go to 0", "the 2nd floor
        // should go to the top of 2nd floor"). Only the shell runs down over
        // the floor package; a partition hanging through it showed in the
        // basement as a wall under the joists.
        bottom = storey.floorTop;
      } else {
        // Down over the floor package (and the sill plate on the first
        // storey), as the cladding runs on the elevations.
        bottom = CV.faceSillFt(env, { level: storey, garage: null }, stack);
      }
      let floor = storey.floorTop + (wall.hoodOf ? Math.max(0, num(wall.baseHeight)) : 0);
      if (garage && bearsOnGarage(garage, storey)) {
        try { const b = CV.garageBearing(env, fdn, garage); if (Number.isFinite(b)) floor = b; } catch (e) { /* keep the storey's */ }
      }
      const plateTop = top;
      if (!garage) top = heelTopFor(wall, top);
      const frame = joined(wall);
      const holes = holesFor(wall, floor, top, garage);
      const paint = withPlate(paintFor(wall, frame, bottom, top, Math.min(plateTop, storey.wallTop)), storey.floorTop);
      const pieces = garage || !frame ? [[frame && frame.t0, frame && frame.t1, top]] : heelPieces(wall, frame, plateTop, top);
      pieces.forEach(([a, b, pieceTop]) => {
        const f = pieces.length > 1 ? framePiece(frame, a, b) : frame;
        const own = pieces.length > 1 ? holes.filter(h => h.t1 > a + 0.05 && h.t0 < b - 0.05) : holes;
        const bodyFrom = faces.length;
        wallWithOpenings(f, bottom, pieceTop, own,
          garage ? 'garageWall' : 'wall', garage ? COLOURS.garageWall : COLOURS.wall, faces, counts, paint);
        finishSkin(wall, f, bottom, pieceTop, paint, own, floor, bodyFrom);
      });
      counts.walls += 1;
    }

    // ── FLOORS AND SLABS ─────────────────────────────────────────────────
    // A DECK stands its own floor type's depth (2x10 + 3/4"), its top a
    // little under its storey's floor (geometry-2d.js deckSpec, jb 20 Nov).
    const lowestStorey = stack.floors.slice().sort((a, b) => a.floorTop - b.floorTop)[0] || null;
    let deckSet = new Set();
    try { deckSet = new Set(G.deckFloors ? G.deckFloors(env.floors(), env.walls()) : []); } catch (e) { deckSet = new Set(); }
    // Decks numbered in the drawing's order, as the EXT. FINISH page numbers them.
    DECK_NO = new Map([...deckSet].map((d, i) => [String(d.id), i + 1]));
    env.floors().forEach(floor => {
      const n0 = faces.length;
      floorOne(floor);
      mark(n0, floor && (floor.view === 'foundation' || floor.levelId === 1) ? 'fdn' : `L${floor && floor.levelId}`);
    });

    // ── TILE FLOORS (jb, 30 Nov 2026: "can you show the tile flooring in 3D
    // as white floor (could put the 1ftx1ft grid if you want too") ────────
    // A room tag or a SHAPE laying TILE flooring (the FLOORING tool) lays a
    // white floor over its loop, a hair over the floor it stands on, with
    // the plan's 1 ft grid painted on it as a texture: the same corner and
    // the same square side the plan's tiler starts from (render-2d.js
    // squareSideOf), so a joint in 3D is the joint on the plan. Hardwood,
    // laminate and carpet keep the plain floor. Not on a print.
    if (!PRINT) {
      const tiled = [...(env.roomTags ? env.roomTags() : []),
        ...(Array.isArray(saved.shapes) ? saved.shapes : [])]
        .filter(t => t && t.flooring && t.flooring.type === 'tile' && Array.isArray(t.points) && t.points.length >= 3);
      tiled.forEach(tag => {
        const n0 = faces.length;
        const below = tag.levelId === 1 ? null : levelById[tag.levelId];
        if (!below && tag.levelId !== 1) return;
        const top = (below ? below.floorTop : fdn.slabTop) + TILE_LIFT_FT;
        if (!Number.isFinite(top)) return;
        const ring = tag.points.map(p => ({ x: Number(p.x), z: Number(p.z) }));
        if (ring.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.z))) return;
        const floorIds = new Set((Array.isArray(saved.floors) ? saved.floors : []).filter(f => f && f.levelId === tag.levelId).map(f => f.id));
        const holes = (Array.isArray(saved.surfaceOpenings) ? saved.surfaceOpenings : [])
          .filter(o => o && o.hostType === 'floor' && floorIds.has(o.hostId) && Array.isArray(o.points) && o.points.length >= 3)
          .map(o => o.points.map(p => ({ x: p.x, z: p.z })));
        // Only the holes that reach into this room cut it.
        const box = l => ({ x0: Math.min(...l.map(p => p.x)), x1: Math.max(...l.map(p => p.x)), z0: Math.min(...l.map(p => p.z)), z1: Math.max(...l.map(p => p.z)) });
        const rb = box(ring);
        const inRoom = holes.filter(h => { const hb = box(h); return hb.x0 < rb.x1 && hb.x1 > rb.x0 && hb.z0 < rb.z1 && hb.z1 > rb.z0; });
        faces.push(...tileFloorFaces(ring, inRoom, top));
        mark(n0, tag.levelId === 1 ? 'fdn' : `L${tag.levelId}`);
        counts.tileFloors = (counts.tileFloors || 0) + 1;
      });
    }
    // ── EVERY WC IN WHITE 1 FT TILE (jb, 11 Dec 2026: "can we always place
    // the 1ft white tile in all the WCs") ─────────────────────────────────
    // Which rooms are WCs is render-2d's wcTileRooms, the plan's own rule,
    // so the plan's tiled rooms are the ones tiled here: the same white
    // floor a room tag's TILE lays, a hair over its storey's floor. On the
    // basement level the foundation walls close the rooms too. A suite
    // alone tiles its WCs in its own pass (below). Not on a print.
    const R2W = window.DraftRender2D;
    if (!opts.suiteFloors && !PRINT && G && G.roomLoops && R2W && R2W.wcTileRooms) {
      const FG = window.DraftFixtureGeometry;
      const allWalls = (env.walls() || []).filter(w => w && w.start && w.end
        && ((w.view || 'plan') === 'plan' || (w.view === 'foundation' && Number(w.levelId) === 1)));
      const tags = env.roomTags ? env.roomTags() : [];
      const shapes = Array.isArray(saved.shapes) ? saved.shapes : [];
      const fixtures = env.fixtures ? env.fixtures() : [];
      const levelIds = [...new Set([...allWalls, ...tags].map(w => w && w.levelId))];
      levelIds.forEach(levelId => {
        const below = levelId === 1 ? null : levelById[levelId];
        if (!below && levelId !== 1) return;
        const top = (below ? below.floorTop : fdn.slabTop) + TILE_LIFT_FT;
        if (!Number.isFinite(top)) return;
        const same = t => t && Number(t.levelId) === Number(levelId);
        const walls = allWalls.filter(same);
        const rooms = R2W.wcTileRooms({
          walls, fixtures: fixtures.filter(same), roomLoops: G.roomLoops,
          fixtureGeometry: fx => (FG ? FG.fixtureGeometry(walls, fx) : null),
          tags: tags.filter(same), shapes: shapes.filter(same),
        });
        if (!rooms.length) return;
        const floorIds = new Set((Array.isArray(saved.floors) ? saved.floors : []).filter(same).map(f => f.id));
        const holes = (Array.isArray(saved.surfaceOpenings) ? saved.surfaceOpenings : [])
          .filter(o => o && o.hostType === 'floor' && floorIds.has(o.hostId) && Array.isArray(o.points) && o.points.length >= 3)
          .map(o => o.points.map(p => ({ x: p.x, z: p.z })));
        const n0 = faces.length;
        rooms.forEach(room => {
          faces.push(...roomFloorFaces(room.points, holes, top, { kind: 'tileFloor', colour: COLOURS.tile, finish: FLOOR_TILE }));
          counts.wcTileFloors = (counts.wcTileFloors || 0) + 1;
        });
        mark(n0, levelId === 1 ? 'fdn' : `L${levelId}`);
      });
    }
    // ── A SUITE ON ITS OWN WEARS ITS FLOORS (jb, 6 Dec 2026, SHOW ONLY on
    // a suite: "fill the floor in the 'maple hardwood' (except wcs white
    // tile)"). A suite file has no floor of its own (its building's slabs
    // carry it), so seen alone it stood on nothing. Every room its walls
    // close (geometry-2d's roomLoops, the rooms the plan's WC tiler finds)
    // gets a floor level with the bottom of its doorways (jb: "the floor
    // will go at level of bottom of doorways right?"), the door threshold
    // over its storey's floor: maple strips, or white 1 ft tile
    // in a WC -- a room with a toilet, tub, shower or stall in it, as the
    // plan tiles it, or one whose room tag says WC / BATH / ENSUITE /
    // POWDER. A room tag laying its own TILE keeps it on top. Only for
    // buildAlone (opts.suiteFloors); never on a print.
    if (opts.suiteFloors && !PRINT && G && G.roomLoops) {
      const FG = window.DraftFixtureGeometry;
      const allWalls = (env.walls() || []).filter(w => w && w.start && w.end && (w.view || 'plan') === 'plan');
      const tags = env.roomTags ? env.roomTags() : [];
      const fixtures = (env.fixtures ? env.fixtures() : []).filter(fx => fx && WET_KINDS.has(fx.kind));
      const levelIds = [...new Set(allWalls.map(w => w.levelId))];
      levelIds.forEach(levelId => {
        const below = levelId === 1 ? null : levelById[levelId];
        if (!below && levelId !== 1) return;
        const top = (below ? below.floorTop : fdn.slabTop) + THRESHOLD_FT;
        if (!Number.isFinite(top)) return;
        const walls = allWalls.filter(w => w.levelId === levelId);
        let loops = [];
        try { loops = G.roomLoops(walls.map(w => ({ start: w.start, end: w.end }))); } catch (e) { loops = []; }
        if (!loops.length) return;
        const inside = (p, loop) => p && G.pointInLoop(p, loop.points);
        const smallestRound = p => loops.filter(l => inside(p, l)).sort((a, b) => a.area - b.area)[0] || null;
        const wet = new Set();
        fixtures.filter(fx => Number(fx.levelId) === Number(levelId)).forEach(fx => {
          let g = null;
          try { g = FG && FG.fixtureGeometry(walls, fx); } catch (e) { g = null; }
          const l = g && g.center ? smallestRound(g.center) : null;
          if (l) wet.add(l);
        });
        tags.filter(t => Number(t.levelId) === Number(levelId) && WET_ROOM_NAME.test(String(t.name || ''))).forEach(t => {
          const l = smallestRound(t.at);
          if (l) wet.add(l);
        });
        const floorIds = new Set((Array.isArray(saved.floors) ? saved.floors : []).filter(f => f && f.levelId === levelId).map(f => f.id));
        const holes = (Array.isArray(saved.surfaceOpenings) ? saved.surfaceOpenings : [])
          .filter(o => o && o.hostType === 'floor' && floorIds.has(o.hostId) && Array.isArray(o.points) && o.points.length >= 3)
          .map(o => o.points.map(p => ({ x: p.x, z: p.z })));
        const n0 = faces.length;
        loops.forEach(loop => {
          const ring = loop.points.map(p => ({ x: p.x, z: p.z }));
          const look = wet.has(loop) ? { kind: 'tileFloor', colour: COLOURS.tile, finish: FLOOR_TILE }
            : { kind: 'woodFloor', colour: COLOURS.maple, finish: FLOOR_MAPLE };
          faces.push(...roomFloorFaces(ring, holes, top, look));
          counts.suiteFloors = (counts.suiteFloors || 0) + 1;
        });
        mark(n0, levelId === 1 ? 'fdn' : `L${levelId}`);
      });
    }
    function floorOne(floor) {
      const pts = (floor && floor.points) || [];
      if (pts.length < 3 || floor.levelId < 0) return;
      const ring = pts.map(p => ({ x: p.x, z: p.z }));
      let garage = null;
      try { garage = CV.garageOfFloor(floor, env); } catch (e) { garage = null; }
      // A garage slab filed on the FOUNDATION level has no garage outline on
      // its own level to match; the flag says it is a garage's, and the
      // outline round its middle says whose.
      if (!garage && floor.garage === true) {
        const mid = { x: ring.reduce((s, p) => s + p.x, 0) / ring.length, z: ring.reduce((s, p) => s + p.z, 0) / ring.length };
        [3, 2, 1, 5].some(id => {
          garage = (env.garageOutlines(id) || []).find(g => G.pointInLoop(mid, g.points || [])) || null;
          return !!garage;
        });
      }
      if (floor.view === 'foundation' || floor.levelId === 1 || floor.structure === 'slab') {
        footprints.push(ring);
        let top = null;
        if (garage) { try { top = CV.garageSlabTop(env, fdn, garage); } catch (e) { top = null; } }
        if (Number.isFinite(top)) {
          prism(ring, top - 4 / 12, top, 'slab', COLOURS.slab, faces);
        } else {
          prism(ring, fdn.slabTop - fdn.slabIn / 12, fdn.slabTop, 'slab', COLOURS.slab, faces);
        }
        counts.floors += 1;
        return;
      }
      const storey = levelById[floor.levelId];
      if (!storey) return;
      if (deckSet.has(floor)) {
        const spec = G.deckSpec(floor);
        const top = storey.floorTop - spec.dropFt;
        deckPrism(floor, ring, top - spec.thickFt, top, faces);
        counts.decks += 1;
        counts.floors += 1;
        return;
      }
      if (storey === lowestStorey) footprints.push(ring);
      if (garage || floor.garage === true) {
        let top = storey.floorTop;
        try { if (garage) top = CV.garageSlabTop(env, fdn, garage); } catch (e) { top = storey.floorTop; }
        prism(ring, top - 4 / 12, top, 'slab', COLOURS.slab, faces);
      } else {
        // THE STAIR'S HOLE (jb, 27 Nov 2026: "no stair opening holes in the
        // floor"): the drafter's floor openings hosted on this floor.
        const holes = (Array.isArray(saved.surfaceOpenings) ? saved.surfaceOpenings : [])
          .filter(o => o && o.hostType === 'floor' && o.hostId === floor.id && Array.isArray(o.points) && o.points.length >= 3)
          .map(o => o.points.map(p => ({ x: p.x, z: p.z })));
        // A WINDOW RUN DOWN THROUGH THIS FLOOR'S BAND (jb, 2 Dec 2026: "the
        // floor level isn't creating the hole"): the floor's edge is notched
        // across its wall's thickness where the window passes, so the
        // opening reads as one hole from outside, no floor showing in it.
        stackedPieces.forEach(list => list.forEach(piece => {
          const w = piece.wall;
          if (!w || piece.own || !(piece.bandSill < 0) || Number(w.levelId) !== Number(floor.levelId)) return;
          const fr = wallFrame(w, wallThick(w));
          if (!fr) return;
          const t0 = piece.offset - piece.width / 2, t1 = piece.offset + piece.width / 2;
          holes.push([fr.p(t0, fr.lo - 0.01), fr.p(t1, fr.lo - 0.01), fr.p(t1, fr.hi + 0.01), fr.p(t0, fr.hi + 0.01)]);
        }));
        // CEILINGS AND THE STAIR WELL WHITE (jb, 28 Nov 2026: "make the
        // ceiling and inside of stair opening default to WHITE (GYP
        // Painted)"): the floor's top stays wood, what is seen from below
        // is painted board.
        // The 1/4" inset keeps the floor's edge off the wall faces on screen;
        // a PRINT is welded into one solid, and the inset can fold a short
        // jog in the outline back over itself (MOVIE's corner garage), so a
        // print floor takes the ring as drawn.
        holedSlab(PRINT ? ring : insetRing(ring, 0.02), holes, storey.floorBottom, storey.floorTop, 'floor', COLOURS.floor, faces, COLOURS.drywall);
      }
      counts.floors += 1;
    }

    // ── THE TOP FLOOR'S CEILING (jb, 29 Nov 2026) ───────────────────────
    // "we don't have a 'ceiling' on the 2nd floor": a storey's ceiling was
    // only ever the underside of the floor over it, so the top floor -- and
    // any part of a lower one with no floor above, a bungalow wing beside a
    // 2nd floor -- looked straight up into the roof sheathing. FLAT, at the
    // plate (the storey's wallTop, the line the sections draw the truss's
    // bottom chord on), over the storey's own framed floors less every floor
    // of a storey above. White gyp facing down only, so from outside, with
    // the roof hidden, the rooms still show. Not on the bilevel ENTRY, whose
    // foyer is open to MAIN's ceiling. Not printed: the print is the shell.
    if (!PRINT) {
      const LA = window.DraftLevelAssembly;
      const roleOf = id => (LA && LA.levelRole ? LA.levelRole(id) : 'floor');
      const framedRings = levelId => env.floors()
        .filter(f => f && Number(f.levelId) === Number(levelId) && Array.isArray(f.points) && f.points.length >= 3
          && f.view !== 'foundation' && f.structure !== 'slab' && f.garage !== true && !deckSet.has(f))
        .filter(f => { try { return !CV.garageOfFloor(f, env); } catch (e) { return true; } })
        .map(f => insetRing(f.points.map(p => ({ x: p.x, z: p.z })), 0.02));
      // THE TRAYS AND VAULTS (jb, 29 Nov 2026: "FLAT, TRAYS, VAULTS"), on
      // the top floor only, jb's ruling for now: the highest storey with a
      // framed floor. Each comes out of the FLAT ceiling and is built from
      // geometry-2d.js ceilingPieces -- a raised tray's lid and plumb sides,
      // a dropped band's underside and its two sides, a vault's faces
      // sloping up off its edges -- all white gyp, seen from below.
      const ceilingList = typeof env.ceilings === 'function' ? env.ceilings() : [];
      const topStorey = ceilingList.length ? stack.floors
        .filter(s => ['floor', 'overGarage'].includes(roleOf(s.id)) && framedRings(s.id).length)
        .sort((a, b) => b.floorTop - a.floorTop)[0] : null;
      const facedAs = (pts, want) => {
        const n = normalOf(pts);
        return n.x * want.x + n.y * want.y + n.z * want.z < 0 ? pts.slice().reverse() : pts;
      };
      const ceilingFace = pts => ({ pts, kind: 'ceiling', colour: COLOURS.drywall, seams: pts.map(() => true), noBack: true });
      const roofRings = env.roofs()
        .filter(r => r && Array.isArray(r.points) && r.points.length >= 3 && !(r.levelId < 0))
        .map(r => r.points.map(p => ({ x: p.x, z: p.z })));
      stack.floors.forEach(storey => {
        const role = roleOf(storey.id);
        if (role !== 'floor' && role !== 'overGarage') return;
        const own = framedRings(storey.id);
        if (!own.length) return;
        const above = stack.floors.filter(s => s.floorTop > storey.floorTop + 1e-6)
          .flatMap(s => env.floors()
            .filter(f => f && Number(f.levelId) === Number(s.id) && Array.isArray(f.points) && f.points.length >= 3)
            .map(f => f.points.map(p => ({ x: p.x, z: p.z }))));
        const pieces = storey === topStorey ? G.ceilingPieces(ceilingList) : null;
        const n0 = faces.length;
        const plate = storey.wallTop;
        // ONLY WHERE THERE IS AN INDOORS (jb, 2 Jan 2027): inside the walls,
        // or under a roof. A floor run out past the walls as a balcony, or a
        // flat slab on top of the house, has neither, and its ceiling stood
        // in the air over it. `sky` is the floor less both.
        const sky = planRegion(own, loopsOn(storey.id, 'plan').concat(roofRings));
        planRegion(own, above.concat(pieces ? pieces.holes : [], sky))
          .forEach(t => faces.push({ ...flatFace(t, plate, false, 'ceiling', COLOURS.drywall), noBack: true }));
        if (pieces) {
          pieces.flats.forEach(f => planRegion(f.outers, f.holes.concat(above))
            .forEach(t => faces.push({ ...flatFace(t, plate + f.off, false, 'ceiling', COLOURS.drywall), noBack: true })));
          pieces.sides.forEach(e => {
            if (!(e.hi - e.lo > 1e-6)) return;
            const pts = [{ x: e.a.x, y: plate + e.lo, z: e.a.z }, { x: e.b.x, y: plate + e.lo, z: e.b.z },
              { x: e.b.x, y: plate + e.hi, z: e.b.z }, { x: e.a.x, y: plate + e.hi, z: e.a.z }];
            faces.push(ceilingFace(facedAs(pts, { x: e.out.x, y: 0, z: e.out.z })));
          });
          pieces.slopes.forEach(poly => {
            const pts = poly.map(p => ({ x: p.x, y: plate + p.off, z: p.z }));
            faces.push(ceilingFace(facedAs(pts, { x: 0, y: -1, z: 0 })));
          });
          counts.trays = ceilingList.filter(c => c.spec.kind === 'tray').length;
          counts.vaults = ceilingList.filter(c => c.spec.kind === 'vault').length;
        }
        if (faces.length > n0) counts.ceilings = (counts.ceilings || 0) + 1;
        mark(n0, `L${storey.id}`);
      });
    }

    // ── ROOFS ────────────────────────────────────────────────────────────
    const roofFrom = faces.length;
    const solved = [];
    env.roofs().forEach(roof => {
      if (!roof || !Array.isArray(roof.points) || roof.points.length < 3 || roof.levelId < 0) return;
      let list = [];
      try { list = G.roofFaces(roof, G.roofSkeleton(roof)) || []; } catch (e) { list = []; }
      const eave = CV.roofEaveElev(roof, stack, env);
      const sheets = [];
      list.forEach(face => {
        const poly = face.points || [];
        if (poly.length < 3) return;
        const pts = poly.map(p => ({ x: p.x, y: eave + G.roofFaceRise(face, p, roof.pitch || 4), z: p.z }));
        if (PRINT) sheetSlab(pts, Math.max(PRINT.minFt, PRINT_ROOF_FT), 'roof', roofRgb(roof), faces);
        else { const f = { pts, kind: 'roof', colour: roofRgb(roof), twoSided: true, roofId: String(roof.id) }; faces.push(f); sheets.push(f); }
      });
      if (list.length) {
        counts.roofs += 1;
        solved.push({ roof, list, eave, sheets, base: CV.roofBaseElev(roof, stack, env) });
      }
    });
    // ── WHAT A GABLE WEARS (jb, 28 Nov 2026) ─────────────────────────────
    // The gable was plain tan. Now it wears the wall it stands on: the
    // rectangle under a raised heel its HEEL BAND finish, the triangle over
    // it its GABLE finish, each "the same as the wall" -- what the wall wears
    // at its plate, a band that reaches the plate carried up as the
    // elevations carry it -- until it is given its own.
    const gableWear = (pt, wa, wb, base, roof) => {
      if (PRINT || !WT || !WT.finishAtFt) return null;
      const raise = CV.roofHeelShiftFt ? CV.roofHeelShiftFt(roof) : 0;
      const gx = wb.x - wa.x, gz = wb.z - wa.z;
      const gLen = Math.hypot(gx, gz);
      if (!(gLen > 1e-6)) return null;
      let best = null, plane = null;
      env.walls().forEach(wall => {
        if (!wall || !wall.start || !wall.end || (wall.view || 'plan') !== 'plan') return;
        const storey = levelById[wall.levelId];
        if (!storey || Math.abs(storey.wallTop - base) > 0.6) return;
        const wx = wall.end.x - wall.start.x, wz = wall.end.z - wall.start.z;
        const wLen = Math.hypot(wx, wz);
        if (!(wLen > 1e-6) || Math.abs(wx * gz - wz * gx) / (wLen * gLen) > 0.05) return;
        const along = ((pt.x - wall.start.x) * wx + (pt.z - wall.start.z) * wz) / wLen;
        const off = Math.abs((pt.x - wall.start.x) * wz - (pt.z - wall.start.z) * wx) / wLen;
        // A GABLE DRAGGED OUT PAST THE WALL BELOW (jb, 1 Dec 2026) still
        // wears that wall: the nearest one within the gable's reach, when
        // none stands right under it.
        // A WALL IN THE GABLE'S OWN PLANE DRESSES IT FIRST (jb, 21 Dec 2026,
        // 119 Bottomley: "the front gable is no longer hatched and colored").
        // As the elevations pick (cut-view.js gableInfills): a wall standing
        // on the gable's wall line anywhere along it, the gable running on
        // from it; only then the nearest wall under its middle. The main
        // front gable stood on the 1 ft jog (shake gable) but its middle
        // fell over the bay's wall a foot in front, so 3D dressed it in the
        // bay's stucco while E1 showed shake.
        const lineOff = p => Math.abs((p.x - wa.x) * gz - (p.z - wa.z) * gx) / gLen;
        const tOf = p => ((p.x - wa.x) * gx + (p.z - wa.z) * gz) / gLen;
        const t0 = Math.min(tOf(wall.start), tOf(wall.end)), t1 = Math.max(tOf(wall.start), tOf(wall.end));
        if (lineOff(wall.start) < 0.05 && lineOff(wall.end) < 0.05 && t1 > 0.05 && t0 < gLen - 0.05) {
          const gap = Math.max(0, t0 - tOf(pt), tOf(pt) - t1);
          if (!plane || gap < plane.gap) plane = { wall, storey, off: 0, gap };
        }
        if (along < -0.5 || along > wLen + 0.5 || off > 4) return;
        if (!best || off < best.off) best = { wall, storey, off };
      });
      if (plane && !(best && best.off < 0.05)) best = plane;
      if (!best) return null;
      const { wall, storey } = best;
      const wx0 = wall.end.x - wall.start.x, wz0 = wall.end.z - wall.start.z, wLen0 = Math.hypot(wx0, wz0);
      let sill = storey.floorBottom;
      try { sill = CV.faceSillFt(env, { level: storey, garage: null }, stack); } catch (e) { /* the floor's underside */ }
      const plate = storey.wallTop;
      const lines = { sill, plate, head: plate };
      const bands = (Array.isArray(wall.finishBands) ? wall.finishBands : []).map(band => {
        if (!band || band.toTop || !WT.bandRange) return band;
        const r = WT.bandRange(band, lines);
        return r && r.lo < plate - 0.5 && r.hi >= plate - 0.5 ? { ...band, toTop: true } : band;
      });
      const atPlate = WT.finishAtFt({ ...wall, finishBands: bands }, plate - 0.01, lines);
      const atIdx = atPlate.band ? bands.indexOf(atPlate.band) : -1;
      const atArea = atIdx >= 0 ? `b:${wall.id}:${atIdx}` : `w:${wall.id}`;
      const own = id => (id && WT.finishById(id).id === id ? id : null);
      const lowId = own(wall.heelFinish), highId = own(wall.gableFinish);
      // The pattern runs along the wall from the wall's own start, as its
      // finish skin does (finishSkin), so the courses carry on up the gable.
      const tex = { ax: { x: wx0 / wLen0, z: wz0 / wLen0 }, ox: wall.start.x, oz: wall.start.z };
      return {
        tex,
        // The wall's panel joints carry on up the gable (finishSkin).
        panel: panelFrameOf(wall, lines, plate + 60),
        // Out past the wall below, no wall climbs under the heel band here,
        // so the gable keeps its rectangle as well as its triangle.
        away: best.off > 1,
        cut: base + Math.max(0, raise),
        wallId: String(wall.id),
        low: { id: lowId || atPlate.id, colour: lowId ? finishColour(lowId, wall.heelColor || null) : finishColour(atPlate.id, atPlate.color),
          no: (lowId ? wall.heelFinishNo : atPlate.no) || null, area: lowId ? `h:${wall.id}` : atArea, part: 'low' },
        high: { id: highId || atPlate.id, colour: highId ? finishColour(highId, wall.gableColor || null) : finishColour(atPlate.id, atPlate.color),
          no: (highId ? wall.gableFinishNo : atPlate.no) || null, area: highId ? `g:${wall.id}` : atArea, part: 'high' },
      };
    };
    // ── WHAT THE WALLS UNDER AN EAVE BOARD WEAR (jb, 2 Dec 2026) ─────────
    // Along the wall line from (wa) to (wb), the walls of the storey the
    // roof bears on that stand on it, each as the stretch (t0..t1, 0 at wa)
    // it covers and what it wears at its plate. dressRoof stops a fascia in
    // a wall finish where its own walls end (see there).
    const wearsUnderEave = (wa, wb, base) => {
      if (PRINT || !WT || !WT.finishAtFt) return [];
      const gx = wb.x - wa.x, gz = wb.z - wa.z;
      const gLen = Math.hypot(gx, gz);
      if (!(gLen > 1e-6)) return [];
      const spans = [];
      env.walls().forEach(wall => {
        if (!wall || !wall.start || !wall.end || (wall.view || 'plan') !== 'plan') return;
        const storey = levelById[wall.levelId];
        if (!storey || Math.abs(storey.wallTop - base) > 0.6) return;
        const wx = wall.end.x - wall.start.x, wz = wall.end.z - wall.start.z;
        const wLen = Math.hypot(wx, wz);
        if (!(wLen > 1e-6) || Math.abs(wx * gz - wz * gx) / (wLen * gLen) > 0.02) return;
        const off = p => Math.abs((p.x - wa.x) * gz - (p.z - wa.z) * gx) / gLen;
        if (off(wall.start) > 0.25 || off(wall.end) > 0.25) return;
        const tOf = p => ((p.x - wa.x) * gx + (p.z - wa.z) * gz) / (gLen * gLen);
        const t0 = Math.max(0, Math.min(tOf(wall.start), tOf(wall.end)));
        const t1 = Math.min(1, Math.max(tOf(wall.start), tOf(wall.end)));
        if (!((t1 - t0) * gLen > 0.05)) return;
        let sill = storey.floorBottom;
        try { sill = CV.faceSillFt(env, { level: storey, garage: null }, stack); } catch (e) { /* the floor's underside */ }
        const plate = storey.wallTop;
        const lines = { sill, plate, head: plate };
        const at = WT.finishAtFt(carriedWall(wall, lines), plate - 0.01, lines);
        if (!at || !at.id) return;
        spans.push({ t0, t1, id: at.id, colour: finishColour(at.id, at.color),
          tex: { ax: { x: wx / wLen, z: wz / wLen }, ox: wall.start.x, oz: wall.start.z } });
      });
      return spans.sort((p, q) => p.t0 - q.t0);
    };
    // A ROOF EDGE UP AGAINST A WALL (jb, 5 Dec 2026, TIMBER's entry porch:
    // "when the roof is against the wlal can we not have the fasica boards
    // on that side (against walls)"). True where, just outside the edge (a
    // couple of inches out) at a quarter, half and three quarters along, a
    // drawn wall stands whose height reaches past the board (yLo..yHi).
    const againstWall = (a, b, inward, yLo, yHi, open = false) => {
      if (PRINT) return false;
      const rings = [];
      env.walls().forEach(wall => {
        if (!wall || !wall.start || !wall.end || (wall.view || 'plan') !== 'plan') return;
        const storey = levelById[wall.levelId];
        if (!storey || !(storey.floorTop < yHi) || !(storey.wallTop > yLo)) return;
        const ring = wallFootprint(wall, wallThick(wall));
        if (ring) rings.push(ring);
      });
      if (!rings.length) return false;
      const hit = t => {
        const p = { x: a.x + (b.x - a.x) * t - inward.x * 0.15, z: a.z + (b.z - a.z) * t - inward.z * 0.15 };
        return rings.some(r => inRing(p, r));
      };
      // An open side (GABLE WALL OFF) in a notch round a wall: touching the
      // wall anywhere along it is enough; it is a notch's side, not an eave.
      if (open) return [0.1, 0.3, 0.5, 0.7, 0.9].some(hit);
      return [0.25, 0.5, 0.75].every(hit);
    };
    // Where a gable wall stands out past the wall below (cut-view.js
    // gableSoffitSpans), shared with the elevation's light line.
    // ── A ROOF STANDING MOSTLY OUT PAST THE BUILDING: ITS CEILING ─────────
    //
    // jb, 1 Dec 2026, TIMBER's entry canopy over the front door ("the
    // soffit between the gables not showing"): a roof drawn out from the
    // house over the door, its sides gable walls, has the whole underside
    // between them open. Where most of a roof's plan, inside its wall lines
    // (each edge in by its own overhang), lies off the floor of the storey
    // it bears on, what lies off it is closed level at the plate: a porch
    // ceiling, the soffit between the gables. Off for every ordinary roof
    // (mostly over its storey), whose underside the house closes.
    const canopyCache = new Map();
    const canopyOf = item => {
      if (canopyCache.has(item.roof)) return canopyCache.get(item.roof);
      let traps = null;
      // (A garage roof stands over its own slab, not a storey's floor.)
      let garage = false;
      try { garage = !!(CV.isGarageRoof && CV.isGarageRoof(item.roof, env)); } catch (e) { garage = false; }
      if (!PRINT && !garage && Array.isArray(item.roof.points) && item.roof.points.length >= 3) {
        const storey = stack.floors.find(l => Math.abs(l.wallTop - item.base) <= 0.6);
        const rings = storey ? env.floors()
          .filter(f => f && Number(f.levelId) === Number(storey.id) && Array.isArray(f.points) && f.points.length >= 3
            && f.view !== 'foundation' && !deckSet.has(f))
          .map(f => f.points.map(p => ({ x: p.x, z: p.z }))) : [];
        if (rings.length) {
          const ring = wallLineRing(item.roof);
          const whole = Math.abs(planArea(ring));
          const off = planRegion([ring], rings);
          const area = off.reduce((sum, t) => sum + Math.abs(planArea(t)), 0);
          if (whole > 1 && area > whole / 2) traps = off;
        }
      }
      canopyCache.set(item.roof, traps);
      return traps;
    };
    const gableSoffits = (roof, i) => {
      const item = solved.find(it => it.roof === roof);
      if (item && canopyOf(item)) return [];   // the canopy's ceiling closes it
      return CV.gableSoffitSpans ? CV.gableSoffitSpans(env, stack, roof, i) : [];
    };
    solved.forEach(item => dressRoof(item, solved, G, faces, counts, gableWear, gableSoffits, canopyOf(item), wearsUnderEave, againstWall));
    mark(roofFrom, 'roof');

    // ── BEAMS AND POSTS ──────────────────────────────────────────────────
    const beamFrom = faces.length;
    buildFraming(saved, env, stack, levelById, levels, faces, counts);
    for (let i = beamFrom; i < faces.length; i += 1) if (!faces[i].group) faces[i].group = faces[i].groupHint || 'fdn';

    // ── STAIRS ───────────────────────────────────────────────────────────
    const SG = window.DraftStairGeometry;
    if (SG) env.stairs().forEach(stair => {
      const n0 = faces.length;
      let group = null;
      // The holes in the floor it comes down from: where its head stands.
      const floorIds = new Set((Array.isArray(saved.floors) ? saved.floors : []).filter(f => f && f.levelId === stair.levelId).map(f => f.id));
      const holes = (Array.isArray(saved.surfaceOpenings) ? saved.surfaceOpenings : [])
        .filter(o => o && o.hostType === 'floor' && floorIds.has(o.hostId) && Array.isArray(o.points) && o.points.length >= 3)
        .map(o => o.points.map(p => ({ x: p.x, z: p.z })));
      try { group = buildStair(stair, stack, levelById, SG, faces, holes); } catch (e) { group = null; /* a stair that will not solve is left out */ }
      if (group) { counts.stairs += 1; mark(n0, group); }
    });

    // ── DECK STAIRS (jb, 30 Nov 2026) ────────────────────────────────────
    // "a 'special' set of stairs for the exterior that i can put on the edge
    // of the deck ... a 4x4 conc pad that sits 1" above grade ... make the
    // material default the deck wood colour". The same solids the elevations
    // and sections draw (cut-view.js deckStairBuilds, deck-stairs.js): the
    // treads (WALK steps down them), the 2x12 stringers' saw-tooth, closed
    // risers when asked, all in the deck's wood; the pad in concrete.
    if (CV.deckStairBuilds && window.DraftDeckStairs) {
      let builds = [];
      try { builds = CV.deckStairBuilds(env, stack); } catch (e) { builds = []; }
      builds.forEach(build => {
        const n0 = faces.length;
        const deck = (env.floors ? env.floors() || [] : []).find(f => f && String(f.id) === String(build.stair.deckId)) || null;
        try { buildDeckStair(build, faces, deck); } catch (e) { faces.length = n0; return; }
        if (faces.length > n0) { counts.deckStairs += 1; mark(n0, `L${build.stair.levelId}`); }
      });
    }

    // ── DECK SKIRTS (jb, 2 Dec 2026) ─────────────────────────────────────
    // "a flat peice sam color as the deck that goes to 2" above grade": a
    // 1 1/2" board round each open edge of a deck whose OBJ / PROP says DECK
    // SKIRT ON, 1/2" in under its edge, the corners mitred -- the same
    // solids the elevations and sections draw (cut-view.js deckSkirtBuilds).
    if (CV.deckSkirtBuilds && window.DraftDeckSkirt) {
      let builds = [];
      try { builds = CV.deckSkirtBuilds(env, stack); } catch (e) { builds = []; }
      builds.forEach(build => {
        const n0 = faces.length;
        try {
          const side = deckSideRgb(build.deck);
          build.solids.forEach(sol => prism(sol.ring.map(p => ({ x: p.x, z: p.z })), sol.y0, sol.y1, 'stringer', side, faces));
          tagDeck(faces, n0, faces.length, build.deck, () => 'side');
        } catch (e) { faces.length = n0; return; }
        if (faces.length > n0) { counts.deckSkirts = (counts.deckSkirts || 0) + 1; mark(n0, `L${build.deck.levelId}`); }
      });
    }

    // ── WINDOW WELLS (jb, 2 Dec 2026) ────────────────────────────────────
    // "elevations and 3D ... yes": the three 1 1/2" walls in the deck's
    // wood, 2" over the grass, and the granular rock fill at the bottom --
    // the same solids the sections cut (cut-view.js windowWellBuilds). The
    // drain pipe runs on down in the dirt, out of sight. The grass is cut
    // open over each well (wellHoles, below) so the well can be seen into.
    const wellHoles = [];
    if (CV.windowWellBuilds && window.DraftWindowWells) {
      let builds = [];
      try { builds = CV.windowWellBuilds(env, stack); } catch (e) { builds = []; }
      builds.forEach(build => {
        const n0 = faces.length;
        try {
          build.solids.forEach(sol => {
            if (sol.part === 'pipe') return;
            const ring = sol.ring.map(p => ({ x: p.x, z: p.z }));
            if (sol.part === 'fill') prism(ring, sol.y0, sol.y1, 'slab', COLOURS.gravel, faces);
            else prism(ring, sol.y0, sol.y1, 'stringer', COLOURS.deck, faces);
          });
        } catch (e) { faces.length = n0; return; }
        if (faces.length > n0) {
          counts.windowWells = (counts.windowWells || 0) + 1;
          mark(n0, 'fdn');
          const F = build.plan.frame, L = build.lay;
          wellHoles.push([F.at(-0.05, -L.W / 2), F.at(L.A, -L.W / 2), F.at(L.A, L.W / 2), F.at(-0.05, L.W / 2)]
            .map(p => ({ x: p.x, z: p.z })));
        }
      });
    }

    // ── SIGNS (jb, 17 Dec 2026: "the 3D lettering... i should create those
    // for ROUGH DRAFTER too") ─────────────────────────────────────────────
    // Each letter the font's own outline (signs.js shapes), stood out from
    // its wall's face: its back offIn off the face, depthIn thick, its foot
    // baseIn over its floor. A sign whose font has not loaded yet is left
    // out; the viewer builds again once it has (viewer.js loadDrawing).
    buildSigns(saved, levelById, fdn, faces, counts, holedSlab, mark);

    // ── RAILINGS (jb, 30 Nov 2026) ───────────────────────────────────────
    const railFrom = faces.length;
    buildRailings(env, stack, faces, counts);
    // AND THE PONY WALLS (jb, 2 Dec 2026), the env hands them apart from the walls.
    buildPonyWalls(env, stack, faces, counts);
    for (let i = railFrom; i < faces.length; i += 1) if (!faces[i].group) faces[i].group = faces[i].groupHint || 'fdn';

    // ── FIXTURES (jb, 1 Dec 2026: "start the 3D cabinets toilet etc") ───
    // Cabinets, counters, uppers, appliances, the bath and laundry pieces,
    // the built-ins and the fireplace, as simple solids (fixtures-3d.js).
    // Not printed: PRINT MODEL is the shell. A HOLOGRAM'S FIXTURES STAND TOO
    // (jb, 3 Dec 2026: "it isn't showing the toilets and cabinets in the
    // holograms"): its copy carries them, moved with its walls.
    counts.fixtures = 0;
    if (!PRINT && window.DraftFixtures3D) {
      const n0 = faces.length;
      try {
        // THE BASEMENT'S FIXTURES TOO (jb, 5 Dec 2026: "in 3D the cabinets
        // and fixtures aren't showing"). Fixtures drawn on FOUNDATION
        // (level 1) stand on the slab, with the foundation's group, as its
        // tile floors do; the storeys above are stack.floors only.
        const fixtureLevels = { ...levelById };
        if (!fixtureLevels[1] && fdn && Number.isFinite(fdn.slabTop)) {
          fixtureLevels[1] = { id: 1, group: 'fdn', floorTop: fdn.slabTop, wallTop: fdn.wallTop };
        }
        window.DraftFixtures3D.build({ saved, env, levelById: fixtureLevels, out: faces, prism, holedSlab, facing, counts });
      } catch (e) { faces.length = n0; counts.fixtures = 0; }
    }

    // ── THE GROUND (jb, 27 Nov 2026: "ground at grad nice idea") ────────
    // A plain at grade round the house, 15' past it on every side, with the
    // house's own footprint left open, so what is below grade (footings, the
    // basement's outside) is under ground as on the elevations. Its own
    // LEVELS chip, GROUND, takes it away. Not on a print model or a hologram.
    // THE GROUND IS DRAWN NOW (jb, 29 Nov 2026: "an actual GROUND / GRASS
    // object ... fill in the site area and leave a hole for the house"):
    // ground.js reads it off the drawing -- the PROPERTY LINE (or its own
    // shape), raised or lowered as a block by its HEIGHT, its dirt as deep
    // as it says, and the holes cut in it by hand. No property line: the
    // 15' round the house it always was. DELETED on SITE: no ground at all.
    // THE HOLOGRAMS ARE BUILT FIRST (jb, 29 Nov 2026: a SITE PLAN drawn on
    // its own, brought in as a hologram beside a house hologram or into a
    // file with a house): a hologram house's foundation cuts its hole in the
    // ground too, and a hologram house alone still stands in grass.
    const holoFaces = [];
    const holoFoot = { rings: [], grade: null, shellGrade: null };
    if (!opts.inner) buildHolograms(saved, holoFaces, counts, holoFoot);
    const allFoot = [...footprints, ...holoFoot.rings];
    // A COMPILED PLAN HAS NO GROUND OF ITS OWN (jb, 27 Dec 2026, North Point:
    // the grass 11 7/8" too low under PHASE 1 and 2): with no walls here, the
    // stock foundation's grade is nobody's, and the first SHELL's is used.
    const wallless = !(Array.isArray(saved.walls) && saved.walls.length);
    const grade = wallless && Number.isFinite(holoFoot.shellGrade) ? holoFoot.shellGrade
      : Number.isFinite(fdn.grade) ? fdn.grade : holoFoot.grade;
    let dirt = null;
    const GR = window.DraftGround;
    if (!PRINT && !opts.inner && Number.isFinite(grade) && allFoot.length && !(GR && GR.isOff(saved))) {
      const b = boundsOf([...faces, ...holoFaces]);
      if (b) {
        const n0 = faces.length;
        const drawn = GR ? GR.ring(saved) : null;
        const edge = drawn && drawn.length >= 3 ? drawn
          : (GR ? GR.marginRing({ minX: b.lo.x, maxX: b.hi.x, minZ: b.lo.z, maxZ: b.hi.z })
            : [{ x: b.lo.x - 15, z: b.lo.z - 15 }, { x: b.hi.x + 15, z: b.lo.z - 15 }, { x: b.hi.x + 15, z: b.hi.z + 15 }, { x: b.lo.x - 15, z: b.hi.z + 15 }]);
        const top = grade + (GR ? GR.heightIn(saved) / 12 : 0);
        const deep = GR ? GR.dirtFt(saved) : DIRT_FT;
        const handHoles = GR ? GR.handHoles(saved) : [];
        const xs = edge.map(p => p.x), zs = edge.map(p => p.z);
        const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
        const houses = allFoot.map(r => r.map(p => ({ x: p.x, z: p.z })));
        // ELEVATION POINTS (jb, 29 Nov 2026): the grass tilts between them,
        // flat at the house; the dirt's bottom stays level, under the lowest.
        const tin = GR && GR.surface ? GR.surface(saved, edge, houses) : null;
        const surf = tin ? { tris: tin.tris, at: (x, z) => grade + tin.heightAt(x, z) / 12 } : null;
        const low = surf ? Math.min(top, ...tin.tris.flat().map(v => grade + v.h / 12)) : top;
        dirt = { box, edge, top, bottom: low - deep, surf,
          rings: [...houses, ...handHoles, ...wellHoles], handHoles, houses, wellHoles };
        groundFaces(dirt, faces);
        dirtFaces(dirt, faces);
        mark(n0, 'ground');
        counts.ground = faces.length > n0 ? 1 : 0;
      }
    }

    // ── HOLOGRAMS (built above, before the ground) ──────────────────────
    holoFaces.forEach(f => faces.push(f));

    const groups = [{ id: 'fdn', name: 'FOUNDATION' },
      ...stack.floors.slice().sort((a, b) => a.floorTop - b.floorTop).map(l => ({
        id: `L${l.id}`, name: ((levels.find(v => v.id === l.id) || {}).name || `LEVEL ${l.id}`).toUpperCase(),
        // Its floor, for EXT FINISH's SPLIT AT HEIGHT ("from the floor").
        floor: l.floorTop })),
      { id: 'roof', name: 'ROOF' }, { id: 'ground', name: 'GROUND' }].filter(g => faces.some(f => f.group === g.id));
    // Framed on the house: the ground is 15' of margin, not part of it.
    if (!PRINT) { bridgeFinishBands(faces); blendSeams(faces); }
    if (!opts.inner) markReflections(faces, Number.isFinite(fdn.grade) ? fdn.grade : 0);
    return { faces, stack, counts, groups, dirt, footprints, grade: fdn.grade, bounds: boundsOf(faces.filter(f => f.group !== 'ground')) };
  }

  // ── ONE FINISH CARRIED OVER THE FLOOR BAND ──────────────────────────────
  //
  // jb, 29 Nov 2026: "blend edges (don't show seam line) where the 2
  // textures are the same for adjacent aligned surfaces". Each storey's wall
  // wears its own skin, from its own bottom to its own top, so where one
  // siding runs up two storeys the floor band between them (the rim, an
  // inch or a foot of it) was left bare: a groove the skin's thickness deep
  // across the house, inked at both lips. The elevations paint the cladding
  // across that band when it is one finish over and under (cut-view.js
  // rimBands oneSkin); here the skin is carried across it the same way: a
  // piece of the same finish, in the same plane, from the top of the skin
  // below to the bottom of the skin above. Only where nothing else is in
  // the band, or what is behind it is house (a floor's rim, a wall): never
  // over a window or a door.
  const BAND_MAX_FT = 2;
  // ── A GRID OF BOXES, so a pass over the faces asks only its neighbours ──
  //
  // jb, 17 Dec 2026: NORTH POINT's PHASE 2, 21 suites as holograms, took
  // about 30 s to open in 3D (8 s on the test box), against 0.3 s without
  // them. Building the suites was 1.3 s of it; the rest was blendSeams and
  // bridgeFinishBands, which asked EVERY face in a plane about every other
  // face in it -- 49,000 faces, so the work went as the square of them.
  //
  // `boxGrid(boxes)` files each box [x0, x1, y0, y1] in the 4 ft cells it
  // covers, and `near(box)` hands back the index of every box filed in a
  // cell the query box touches, in no set order (every caller only asks
  // whether ANY of them holds a point). That is never fewer
  // than the boxes that meet it, and every caller still tests its own
  // overlap after, so what each pass decides is exactly what the walk over
  // all of them decided -- only the boxes nowhere near are no longer asked.
  // A box too big for the grid (a floor the size of the site) is kept in
  // `wide` and handed back every time.
  const GRID_CELL_FT = 4;
  const GRID_WIDE_CELLS = 256;
  function boxGrid(boxes, cell = GRID_CELL_FT) {
    const cells = new Map();
    const wide = [];
    const span = b => [Math.floor(b[0] / cell), Math.floor(b[1] / cell), Math.floor(b[2] / cell), Math.floor(b[3] / cell)];
    // A cell's number: a lot is never 8 miles across.
    const key = (i, j) => (i + 32768) * 65536 + (j + 32768);
    boxes.forEach((b, k) => {
      const [i0, i1, j0, j1] = span(b);
      if (![i0, i1, j0, j1].every(Number.isFinite) || (i1 - i0 + 1) * (j1 - j0 + 1) > GRID_WIDE_CELLS) { wide.push(k); return; }
      for (let i = i0; i <= i1; i += 1) {
        for (let j = j0; j <= j1; j += 1) {
          const list = cells.get(key(i, j));
          if (list) list.push(k); else cells.set(key(i, j), [k]);
        }
      }
    });
    const seen = new Int32Array(boxes.length);
    let stamp = 0;
    const all = boxes.map((_, k) => k);
    return box => {
      const [i0, i1, j0, j1] = span(box);
      if (![i0, i1, j0, j1].every(Number.isFinite) || (i1 - i0 + 1) * (j1 - j0 + 1) > GRID_WIDE_CELLS * 4) return all;
      stamp += 1;
      const out = [];
      const take = k => { if (seen[k] !== stamp) { seen[k] = stamp; out.push(k); } };
      wide.forEach(take);
      for (let i = i0; i <= i1; i += 1) {
        for (let j = j0; j <= j1; j += 1) {
          const list = cells.get(key(i, j));
          if (list) list.forEach(take);
        }
      }
      return out;
    };
  }
  const BAND_SKINS = new Set(['finish', 'wall', 'garageWall']);
  const DRYWALL = COLOURS.drywall.join(',');
  const BAND_BEHIND = new Set(['floor', 'wall', 'garageWall', 'finish', 'beam', 'foundation', 'slab']);
  function bridgeFinishBands(faces) {
    const groups = new Map();
    const parallel = new Map();
    faces.forEach((f, fi) => {
      if (f.twoSided || f.pts.length < 3) return;
      const n = normalOf(f.pts);
      if (Math.abs(n.y) > 0.01) return;
      const d = n.x * f.pts[0].x + n.z * f.pts[0].z;
      const nk = `${n.x.toFixed(3)},${n.z.toFixed(3)}`;
      if (!parallel.has(nk)) parallel.set(nk, []);
      parallel.get(nk).push({ f, d, fi });
      // The outside of the house: a finish's skin, or a wall face that wears
      // its finish flat (no thickness). Never the drywall in the rooms.
      if (!BAND_SKINS.has(f.kind) || f.ownFloor || f.colour.join(',') === DRYWALL) return;
      const key = `${nk}|${d.toFixed(2)}|${f.finish || ''}|${f.colour.join(',')}`;
      if (!groups.has(key)) groups.set(key, { n, d, nk, tops: [], bottoms: [] });
      const g = groups.get(key);
      const cy = f.pts.reduce((m, p) => m + p.y, 0) / f.pts.length;
      const u = { x: -n.z, z: n.x };
      f.pts.forEach((a, i) => {
        const b = f.pts[(i + 1) % f.pts.length];
        if (Math.abs(a.y - b.y) > 1e-4) return;
        const sa = a.x * u.x + a.z * u.z, sb = b.x * u.x + b.z * u.z;
        const e = { f, y: a.y, s0: Math.min(sa, sb), s1: Math.max(sa, sb) };
        if (!(e.s1 - e.s0 > 0.05)) return;
        (cy < a.y ? g.tops : g.bottoms).push(e);
      });
    });
    const inside = (poly, q) => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
        const [ax, ay] = poly[i], [bx, by] = poly[j];
        if ((ay > q[1]) !== (by > q[1]) && q[0] < (bx - ax) * (q[1] - ay) / (by - ay) + ax) c = !c;
      }
      return c;
    };
    const added = [];
    // Each facing's faces sorted by how far out they stand, so a group takes
    // the few a foot and a half either side of it by halving (boxGrid's
    // note) and not by walking them all; back in their own order after, so
    // a tie for the nearest goes the way it always went.
    parallel.forEach(list => list.sort((a, b) => a.d - b.d));
    groups.forEach(g => {
      if (!g.tops.length || !g.bottoms.length) return;
      const u = { x: -g.n.z, z: g.n.x };
      const along = p => p.x * u.x + p.z * u.z;
      // Everything facing the same way, in (s, y), with how far behind.
      const facing = parallel.get(g.nk) || [];
      let lo = 0, hi = facing.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (g.d - facing[mid].d >= 1.5) lo = mid + 1; else hi = mid; }
      let end = lo;
      while (end < facing.length && g.d - facing[end].d > -0.005) end += 1;
      const near = facing.slice(lo, end).sort((a, b) => a.fi - b.fi).map(o => {
        const poly = o.f.pts.map(p => [along(p), p.y]);
        return { f: o.f, back: g.d - o.d, poly, box: poly.reduce((b, p) => [Math.min(b[0], p[0]), Math.max(b[1], p[0]),
          Math.min(b[2], p[1]), Math.max(b[3], p[1])], [Infinity, -Infinity, Infinity, -Infinity]) };
      }).filter(o => o.back > -0.005 && o.back < 1.5);
      g.tops.forEach(t => {
        g.bottoms.forEach(b => {
          const gap = b.y - t.y;
          if (!(gap > 0.005 && gap <= BAND_MAX_FT)) return;
          const s0 = Math.max(t.s0, b.s0), s1 = Math.min(t.s1, b.s1);
          if (!(s1 - s0 > 0.05)) return;
          // Only what stands over the band's own stretch can hold a sample.
          const here = near.filter(o => o.box[0] <= s1 && o.box[1] >= s0 && o.box[2] <= b.y && o.box[3] >= t.y);
          // Open all the way across: nothing in the skin's plane there, and
          // the nearest thing behind every sample is house.
          const ok = [0.02, 0.25, 0.5, 0.75, 0.98].every(fs => [0.2, 0.5, 0.8].every(fy => {
            const q = [s0 + (s1 - s0) * fs, t.y + gap * fy];
            let best = null;
            here.forEach(o => {
              if (!inside(o.poly, q)) return;
              if (!best || o.back < best.back) best = o;
            });
            return !best || (best.back > 0.005 && BAND_BEHIND.has(best.f.kind));
          }));
          if (!ok) return;
          const at = (s, y) => ({ x: u.x * s + g.n.x * g.d, y, z: u.z * s + g.n.z * g.d });
          let pts = [at(s0, t.y), at(s1, t.y), at(s1, b.y), at(s0, b.y)];
          const nn = normalOf(pts);
          if (nn.x * g.n.x + nn.z * g.n.z < 0) pts = pts.reverse();
          const face = { ...t.f, pts, band: true };
          delete face.seams;
          face.group = b.f.group || t.f.group;
          added.push(face);
        });
      });
    });
    faces.push(...added);
    return added.length;
  }

  // ── NO CREASE WHERE ONE FINISH RUNS ON ──────────────────────────────────
  //
  // jb, 27 Nov 2026: "creases in the exter finish where there is a same
  // finish on both surfaces -- shouldn't be a crease, should blend where
  // surfaces match on adjacent lined up surfaces"; and again 29 Nov: "blend
  // edges (don't show seam line) where the 2 textures are the same for
  // adjacent aligned surfaces". A stretch of edge is left un-inked (a seam)
  // where, on the other side of it:
  //   - faces in the SAME PLANE and the SAME COLOUR carry on (the storey
  //     break up a wall of one siding, two walls in line, a floor's bands);
  //   - a face a hair in front covers it (a floor's rim tucked behind the
  //     siding never shows, nor its edges);
  //   - or it is BURIED: the face stands back from a surface, its edge in
  //     that surface or just behind it, and the surface goes on over both
  //     sides of it (the top of the skin under the floor band, the top of
  //     the wall under that). A face standing OUT of a surface (a sill, a
  //     ledge, a deck) is in front of it and keeps its line.
  // An edge only partly covered -- the garage's top under the room over it
  // and then under nothing -- is cut where the cover ends, and only the
  // open part inked. A real corner, a change of finish, or an edge with
  // nothing beside it is still drawn.
  const BURIED_FT = 0.1;
  const FASCIA_PROUD_FT = 0.01;
  const FASCIA_SKIN_FLUSH_FT = 0.02;
  // The wall finish a roof's fascia board is in (Stucco Dark, say), or null
  // for a painted board (PFM, wood, fibre cement).
  function fasciaWallFinishOf(roof) {
    const WTs = window.DraftWallTypes;
    if (!WTs || !WTs.fasciaFinishIdOf || !WTs.fasciaPainted || !WTs.finishById) return null;
    const id = WTs.fasciaFinishIdOf(roof);
    return !WTs.fasciaPainted(id) && WTs.finishById(id).id === id ? id : null;
  }
  // How far such a board's face stands out past the roof's edge: its
  // finish's thickness and a hair (dressRoof). 0 for a painted board.
  function fasciaStandOutFt(roof) {
    const id = fasciaWallFinishOf(roof);
    return id ? (Number(window.DraftWallTypes.finishById(id).thicknessIn) || 0) / 12 + FASCIA_PROUD_FT : 0;
  }
  function blendSeams(faces) {
    const buckets = new Map();
    faces.forEach((f, fi) => {
      if (f.twoSided || f.pts.length < 3) return;
      const n = normalOf(f.pts);
      const d = n.x * f.pts[0].x + n.y * f.pts[0].y + n.z * f.pts[0].z;
      // Rounded to a thousandth, -0 read as 0: a face whose normal came out
      // a hair under zero (a gable's, wound by its slope) is in the same
      // plane as one a hair over (jb, 2 Dec 2026: the line between the
      // back gable and the wall under it).
      const r3 = v => (Math.round(v * 1000) + 0) / 1000;
      const key = `${r3(n.x)},${r3(n.y)},${r3(n.z)}`;
      if (!buckets.has(key)) buckets.set(key, { n, list: [] });
      // The colour, and the finish when the face wears one: with siding and
      // stucco both white now (jb, 29 Nov 2026 defaults) the colour alone no
      // longer tells two finishes apart, and "a change of finish keeps its
      // line". A face with no finish id (a wall wearing its finish flat)
      // still blends on colour.
      buckets.get(key).list.push({ fi, d, colour: f.colour.join(','), finish: typeof f.finish === 'string' ? f.finish : (f.wears || null), glass: f.kind === 'glass', fascia: f.kind === 'fascia' });
    });
    // Inside a face, in its own plane: dropped to the two axes the normal
    // leans on least.
    const flat = (n, p) => (Math.abs(n.x) >= Math.abs(n.y) && Math.abs(n.x) >= Math.abs(n.z) ? [p.y, p.z]
      : Math.abs(n.y) >= Math.abs(n.z) ? [p.x, p.z] : [p.x, p.y]);
    const inPoly = (poly, q) => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
        const [ax, ay] = poly[i], [bx, by] = poly[j];
        if ((ay > q[1]) !== (by > q[1]) && q[0] < (bx - ax) * (q[1] - ay) / (by - ay) + ax) c = !c;
      }
      return c;
    };
    // `poly` is a face as seen in its plane, its box kept to look past it fast.
    const inside = (o, q) => q[0] >= o.box[0] && q[0] <= o.box[1] && q[1] >= o.box[2] && q[1] <= o.box[3]
      && inPoly(o.poly, q);
    const boxOf = poly => poly.reduce((b, p) => [Math.min(b[0], p[0]), Math.max(b[1], p[0]),
      Math.min(b[2], p[1]), Math.max(b[3], p[1])], [Infinity, -Infinity, Infinity, -Infinity]);
    // An edge's box in a plane, a little over, and whether two boxes meet.
    const edgeBox = (m, a, b) => {
      const p = flat(m, a), q = flat(m, b);
      return [Math.min(p[0], q[0]) - 0.02, Math.max(p[0], q[0]) + 0.02, Math.min(p[1], q[1]) - 0.02, Math.max(p[1], q[1]) + 0.02];
    };
    const meets = (u, v) => u[0] <= v[1] && v[0] <= u[1] && u[2] <= v[3] && v[2] <= u[3];
    const planes = [];
    buckets.forEach(b => {
      b.polys = b.list.map(m => {
        const poly = faces[m.fi].pts.map(p => flat(b.n, p));
        return { ...m, poly, box: boxOf(poly) };
      });
      // The plane's faces filed by where they sit (boxGrid).
      b.near = boxGrid(b.polys.map(o => o.box));
      // Glass is see-through: it buries nothing.
      const solid = b.polys.filter(m => !m.glass).sort((p, q) => p.d - q.d);
      if (solid.length) planes.push({ n: b.n, list: solid, ds: solid.map(m => m.d), near: boxGrid(solid.map(o => o.box)) });
    });
    const across = (D, n) => {
      const w = { x: D.y * n.z - D.z * n.y, y: D.z * n.x - D.x * n.z, z: D.x * n.y - D.y * n.x };
      const wl = Math.hypot(w.x, w.y, w.z) || 1;
      return { x: w.x / wl, y: w.y / wl, z: w.z / wl };
    };
    const T5 = [0.03, 0.25, 0.5, 0.75, 0.97];
    const splits = [];
    buckets.forEach(({ n, list, polys, near }) => {
      // The surfaces a face's edge could be buried in are never in its own
      // plane's direction: asked once a facing, not once an edge.
      const across0 = planes.filter(P => !(Math.abs(P.n.x * n.x + P.n.y * n.y + P.n.z * n.z) > 0.999));
      list.forEach(({ fi, d, colour, finish, fascia }, li) => {
        const f = faces[fi];
        // A FASCIA IN THE WALL'S OWN FINISH (jb, 1 Dec 2026, TIMBER's dark
        // stucco entry) stands a hair proud of the wall's skin (dressRoof,
        // FASCIA_PROUD_FT); the two are one surface all the same, as the
        // elevations take them. Only a board and a face wearing the same
        // finish id, and only that far apart.
        const flush = o => (finish && o.finish === finish && fascia !== o.fascia ? FASCIA_SKIN_FLUSH_FT : 0.005);
        // Only the faces near this one can lie beside one of its edges: an
        // edge's box (edgeBox) is inside this face's own, 0.02 over.
        const fb = polys[li].box;
        const around = near([fb[0] - 0.02, fb[1] + 0.02, fb[2] - 0.02, fb[3] + 0.02]).map(k => polys[k]);
        const same0 = around.filter(o => o.fi !== fi && o.colour === colour && !(o.finish && finish && o.finish !== finish)
          && Math.abs(o.d - d) < flush(o));
        const over0 = around.filter(o => o.d - d > 0.001 && o.d - d < 0.1);
        const c = f.pts.reduce((m, p) => ({ x: m.x + p.x / f.pts.length, y: m.y + p.y / f.pts.length, z: m.z + p.z / f.pts.length }), { x: 0, y: 0, z: 0 });
        const cuts = [];
        f.pts.forEach((a, i) => {
          if (f.seams && f.seams[i]) return;
          const b = f.pts[(i + 1) % f.pts.length];
          const D = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
          const L = Math.hypot(D.x, D.y, D.z);
          if (!(L > 1e-4)) return;
          // Across the edge, in the plane, away from this face.
          let w = across(D, n);
          if ((c.x - a.x) * w.x + (c.y - a.y) * w.y + (c.z - a.z) * w.z > 0) w = { x: -w.x, y: -w.y, z: -w.z };
          // The surfaces this edge could be buried in.
          const da0 = n.x * a.x + n.y * a.y + n.z * a.z;
          const graves = across0.map(P => {
            const m = P.n;
            if (Math.abs(m.x * D.x + m.y * D.y + m.z * D.z) > 1e-3 * L) return null;
            const da = m.x * a.x + m.y * a.y + m.z * a.z;
            let lo = 0, hi = P.ds.length;
            while (lo < hi) { const mid = (lo + hi) >> 1; if (P.ds[mid] <= da - 0.005) lo = mid + 1; else hi = mid; }
            if (lo >= P.ds.length || P.ds[lo] >= da + BURIED_FT) return null;
            const eb = edgeBox(m, a, b);
            const on = [];
            let top = lo;
            while (top < P.ds.length && P.ds[top] < da + BURIED_FT && top - lo <= 32) top += 1;
            if (top - lo <= 32) {
              for (let k = lo; k < top; k += 1) if (meets(P.list[k].box, eb)) on.push(P.list[k]);
            } else {
              // A crowded plane (every suite's floor at one height): the
              // grid's faces near the edge, then the same two tests.
              P.near(eb).forEach(k => { if (k >= lo && P.ds[k] < da + BURIED_FT && meets(P.list[k].box, eb)) on.push(P.list[k]); });
            }
            if (!on.length) return null;
            // The face behind the surface, all of it.
            if (f.pts.some(p => m.x * p.x + m.y * p.y + m.z * p.z > da + 0.005)) return null;
            return { m, on, w: across(D, m) };
          }).filter(Boolean);
          const ebox = edgeBox(n, a, b);
          const same = same0.filter(o => meets(o.box, ebox)), over = over0.filter(o => meets(o.box, ebox));
          if (!same.length && !over.length && !graves.length) return;
          const covered = t => {
            const p = { x: a.x + D.x * t, y: a.y + D.y * t, z: a.z + D.z * t };
            if (same.length) {
              const q = flat(n, { x: p.x + w.x * 0.01, y: p.y + w.y * 0.01, z: p.z + w.z * 0.01 });
              if (same.some(o => inside(o, q))) return true;
            }
            if (over.length) {
              const q = flat(n, p);
              if (over.some(o => inside(o, q))) return true;
            }
            return graves.some(({ m, on, w: v }) => [-0.01, 0.01].every(k => {
              const q = flat(m, { x: p.x + v.x * k, y: p.y + v.y * k, z: p.z + v.z * k });
              return on.some(o => inside(o, q));
            }));
          };
          // A first look every couple of feet (five times at least).
          const M0 = Math.max(5, Math.ceil(L / 2));
          const five = M0 === 5 ? T5.map(covered) : Array.from({ length: M0 }, (_, k) => covered((k + 0.5) / M0));
          if (five.every(Boolean)) { cuts.push({ i, spans: null }); return; }
          if (!five.some(Boolean)) return;
          // Partly covered: in cells of about an inch, then each change
          // found to a hair.
          const N = Math.min(400, Math.max(8, Math.ceil(L / 0.1)));
          const cell = [];
          for (let k = 0; k < N; k += 1) cell.push(covered((k + 0.5) / N));
          if (!cell.some(Boolean)) return;
          if (cell.every(Boolean)) { cuts.push({ i, spans: null }); return; }
          const spans = [];
          let from = 0;
          for (let k = 1; k < N; k += 1) {
            if (cell[k] === cell[k - 1]) continue;
            let lo = (k - 0.5) / N, hi = (k + 0.5) / N;
            for (let r = 0; r < 12; r += 1) {
              const mid = (lo + hi) / 2;
              if (covered(mid) === cell[k - 1]) lo = mid; else hi = mid;
            }
            const at = (lo + hi) / 2;
            spans.push({ t0: from, t1: at, seam: cell[k - 1] });
            from = at;
          }
          spans.push({ t0: from, t1: 1, seam: cell[N - 1] });
          // Too short to matter either way: joined to its neighbour.
          const kept = spans.filter(s => (s.t1 - s.t0) * L > 0.02);
          if (kept.length) cuts.push({ i, spans: kept });
        });
        if (cuts.length) splits.push({ f, cuts });
      });
    });
    splits.forEach(({ f, cuts }) => {
      const by = new Map(cuts.map(c => [c.i, c.spans]));
      const pts = [], seams = [];
      f.pts.forEach((a, i) => {
        const was = !!(f.seams && f.seams[i]);
        if (!by.has(i)) { pts.push(a); seams.push(was); return; }
        const spans = by.get(i);
        if (!spans) { pts.push(a); seams.push(true); return; }
        const b = f.pts[(i + 1) % f.pts.length];
        spans.forEach((s, k) => {
          pts.push(k === 0 ? a : { x: a.x + (b.x - a.x) * s.t0, y: a.y + (b.y - a.y) * s.t0, z: a.z + (b.z - a.z) * s.t0 });
          seams.push(s.seam);
        });
      });
      f.pts = pts;
      if (seams.some(Boolean)) f.seams = seams; else delete f.seams;
    });
    roofFolds(faces);
  }

  // ── ONE ROOFING OVER A FOLD ─────────────────────────────────────────────
  //
  // jb, 29 Nov 2026: "also for the roof lines when the textures match".
  // Two roof pieces lying in ONE plane with the same roofing, side by side,
  // are one surface: the join between them is not inked. A hip, a valley
  // or a ridge is a real fold and keeps its line (jb: "you can show the
  // hips and valleys"); so does a change of roofing, and the roof's own
  // edge over the fascia.
  function roofFolds(faces) {
    const roofs = faces.filter(f => f.kind === 'roof' && f.pts.length >= 3);
    if (roofs.length < 2) return;
    const segs = roofs.map(f => f.pts.map((a, i) => ({ a, b: f.pts[(i + 1) % f.pts.length] })));
    const onSeg = (q, s) => {
      const D = { x: s.b.x - s.a.x, y: s.b.y - s.a.y, z: s.b.z - s.a.z };
      const LL = D.x * D.x + D.y * D.y + D.z * D.z;
      if (!(LL > 1e-8)) return false;
      const t = ((q.x - s.a.x) * D.x + (q.y - s.a.y) * D.y + (q.z - s.a.z) * D.z) / LL;
      if (t < -1e-3 || t > 1 + 1e-3) return false;
      return Math.hypot(s.a.x + D.x * t - q.x, s.a.y + D.y * t - q.y, s.a.z + D.z * t - q.z) < 0.01;
    };
    // A roof face is two-sided: the same plane whichever way it is wound.
    const planeOf = f => {
      const n = normalOf(f.pts);
      return { n, d: n.x * f.pts[0].x + n.y * f.pts[0].y + n.z * f.pts[0].z };
    };
    const planes = roofs.map(planeOf);
    const samePlane = (p, q) => {
      const dot = p.n.x * q.n.x + p.n.y * q.n.y + p.n.z * q.n.z;
      if (Math.abs(dot) < 0.9999) return false;
      return Math.abs(p.d - Math.sign(dot) * q.d) < 0.01;
    };
    roofs.forEach((f, fi) => {
      const colour = f.colour.join(',');
      const others = [];
      roofs.forEach((o, oi) => {
        if (oi !== fi && o.colour.join(',') === colour && samePlane(planes[fi], planes[oi])) others.push(...segs[oi]);
      });
      if (!others.length) return;
      f.pts.forEach((a, i) => {
        if (f.seams && f.seams[i]) return;
        const b = f.pts[(i + 1) % f.pts.length];
        const shared = [0.03, 0.25, 0.5, 0.75, 0.97].every(t => {
          const q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
          return others.some(s => onSeg(q, s));
        });
        if (!shared) return;
        if (!f.seams) f.seams = f.pts.map(() => false);
        f.seams[i] = true;
      });
    });
  }

  // ── A PLAN REGION: SOME RINGS LESS OTHERS ───────────────────────────────
  //
  // Cut in bands across z: a band runs between two of the z's where
  // anything changes (a corner, or two edges crossing), so inside it every
  // edge is one straight line and the region is trapezoids between them.
  // A point is in the region where any of `outers` covers it and none of
  // `holes` does (each ring counted the same way round, non-zero), so
  // overlapping rings are one shape. Returns plan trapezoids [{x, z}...].
  function planRegion(outers, holes) {
    const edges = [];
    const add = (rings, tag) => rings.forEach(raw => {
      if (!raw || raw.length < 3) return;
      const ring = planArea(raw) > 0 ? raw : raw.slice().reverse();
      ring.forEach((a, i) => {
        const c = ring[(i + 1) % ring.length];
        if (Math.abs(a.z - c.z) < 1e-9) return;
        edges.push(a.z < c.z ? { a, b: c, w: 1, tag } : { a: c, b: a, w: -1, tag });
      });
    });
    add(outers, 'o');
    add(holes, 'h');
    const xAt = (e, z) => e.a.x + (e.b.x - e.a.x) * (z - e.a.z) / (e.b.z - e.a.z);
    const zs = new Set();
    edges.forEach(e => { zs.add(e.a.z); zs.add(e.b.z); });
    for (let i = 0; i < edges.length; i += 1) {
      for (let j = i + 1; j < edges.length; j += 1) {
        const p = edges[i], q = edges[j];
        const lo = Math.max(p.a.z, q.a.z), hi = Math.min(p.b.z, q.b.z);
        if (!(hi > lo)) continue;
        const d0 = xAt(p, lo) - xAt(q, lo), d1 = xAt(p, hi) - xAt(q, hi);
        if (d0 * d1 < 0) zs.add(lo + (hi - lo) * d0 / (d0 - d1));
      }
    }
    const cuts = [...zs].sort((a, b) => a - b);
    const traps = [];
    for (let k = 0; k + 1 < cuts.length; k += 1) {
      const z0 = cuts[k], z1 = cuts[k + 1];
      if (!(z1 - z0 > 1e-6)) continue;
      const zm = (z0 + z1) / 2;
      const across = edges.filter(e => e.a.z <= zm && e.b.z >= zm)
        .map(e => ({ e, xm: xAt(e, zm) })).sort((p, q) => p.xm - q.xm);
      let wo = 0, wh = 0, open = null;
      across.forEach(({ e }) => {
        const was = wo !== 0 && wh === 0;
        if (e.tag === 'o') wo += e.w; else wh += e.w;
        const now = wo !== 0 && wh === 0;
        const at = { x0: xAt(e, z0), x1: xAt(e, z1) };
        if (!was && now) open = at;
        else if (was && !now && open) {
          if (at.x0 - open.x0 > 1e-7 || at.x1 - open.x1 > 1e-7) {
            const q = [{ x: open.x0, z: z0 }, { x: at.x0, z: z0 }, { x: at.x1, z: z1 }, { x: open.x1, z: z1 }];
            traps.push(q.filter((p, n) => Math.hypot(p.x - q[(n + 1) % 4].x, p.z - q[(n + 1) % 4].z) > 1e-7));
          }
          open = null;
        }
      });
    }
    return traps.filter(t => t.length >= 3);
  }

  // A plan trapezoid laid flat at y, facing up (or down), its edges seams:
  // the bands are one surface to the eye.
  // THE TILE FLOOR'S FACES: the loop (less any stair hole in it) flat at
  // `top`, facing up, white, wearing the grid. The grid's axes are the
  // plan's: from the corner of the side the tile is square to, along it.
  const TILE_LIFT_FT = 1 / 4 / 12;
  const FLOOR_TILE = Object.freeze({ id: 'floor_tile', name: 'TILE', pattern: 'floortile',
    params: Object.freeze([{ key: 'tileIn', in: 12 }, { key: 'jointIn', in: 3 / 16 }]) });
  // A suite's floors (buildAlone): maple strips, 2 1/4" wide, along the
  // room's square side; WCs in the tile above. Level with the doorways'
  // bottoms (buildHouse's THRESHOLD_FT).
  const FLOOR_MAPLE = Object.freeze({ id: 'floor_maple', name: 'MAPLE HARDWOOD', pattern: 'hardwood',
    params: Object.freeze([{ key: 'boardIn', in: 2.25 }, { key: 'pieceIn', in: 48 }]) });
  const WET_KINDS = new Set(['toilet', 'tub', 'shower', 'stall']);
  const WET_ROOM_NAME = /\b(W\.?C|BATH|BATHROOM|ENSUITE|ENS|POWDER)(?![A-Z])/i;
  function roomFloorFaces(ring, holes, top, look) {
    const R2 = window.DraftRender2D;
    const n = ring.length;
    let k = 0;
    try { if (R2 && R2.squareSideOf) k = R2.squareSideOf(ring); } catch (e) { k = 0; }
    const o = ring[k], q = ring[(k + 1) % n];
    const len = Math.hypot(q.x - o.x, q.z - o.z) || 1;
    const ax = { x: (q.x - o.x) / len, z: (q.z - o.z) / len };
    const tex = { ax, ay: { x: -ax.z, z: ax.x }, ox: o.x, oz: o.z };
    const box = l => ({ x0: Math.min(...l.map(p => p.x)), x1: Math.max(...l.map(p => p.x)), z0: Math.min(...l.map(p => p.z)), z1: Math.max(...l.map(p => p.z)) });
    const rb = box(ring);
    const inRoom = holes.filter(h => { const hb = box(h); return hb.x0 < rb.x1 && hb.x1 > rb.x0 && hb.z0 < rb.z1 && hb.z1 > rb.z0; });
    const dress = f => ({ ...f, kind: look.kind, colour: look.colour, finish: look.finish, tex, seams: undefined });
    if (!inRoom.length) {
      const pts = ring.map(p => ({ x: p.x, y: top, z: p.z }));
      return [dress({ pts: planArea(pts) < 0 ? pts : pts.reverse() })];
    }
    return planRegion([ring], inRoom).map(t => ({ ...dress(flatFace(t, top, true, look.kind, look.colour)), seams: t.map(() => true) }));
  }
  function tileFloorFaces(ring, holes, top) {
    const R2 = window.DraftRender2D;
    const n = ring.length;
    let k = 0;
    try { if (R2 && R2.squareSideOf) k = R2.squareSideOf(ring); } catch (e) { k = 0; }
    const o = ring[k], q = ring[(k + 1) % n];
    const len = Math.hypot(q.x - o.x, q.z - o.z) || 1;
    const ax = { x: (q.x - o.x) / len, z: (q.z - o.z) / len };
    const tex = { ax, ay: { x: -ax.z, z: ax.x }, ox: o.x, oz: o.z };
    const dress = f => ({ ...f, kind: 'tileFloor', colour: COLOURS.tile, finish: FLOOR_TILE, tex, seams: undefined });
    if (!holes.length) {
      const pts = ring.map(p => ({ x: p.x, y: top, z: p.z }));
      return [dress({ pts: planArea(pts) < 0 ? pts : pts.reverse() })];
    }
    // A hole through it: in bands, as the floor under it is cut; the bands'
    // joins are not drawn.
    return planRegion([ring], holes).map(t => ({ ...dress(flatFace(t, top, true, 'tileFloor', COLOURS.tile)), seams: t.map(() => true) }));
  }

  function flatFace(trap, y, up, kind, colour) {
    const ring = trap.map(p => ({ x: p.x, y, z: p.z }));
    // Facing up is counter-clockwise from above: a NEGATIVE planArea.
    const facesUp = planArea(ring) < 0;
    const pts = facesUp === up ? ring : ring.reverse();
    return { pts, kind, colour, seams: pts.map(() => true) };
  }

  // THE GROUND: its edge less the house (and the holes cut by hand), flat
  // at its height, facing up.
  function groundFaces(dirt, out) {
    const traps = planRegion([dirt.edge], dirt.rings);
    if (!dirt.surf) {
      traps.forEach(t => out.push(flatFace(t, dirt.top, true, 'ground', COLOURS.ground)));
      return;
    }
    tiltedPieces(traps, dirt.surf).forEach(pts => {
      const facesUp = planArea(pts) < 0;
      const up = facesUp ? pts : pts.slice().reverse();
      out.push({ pts: up, kind: 'ground', colour: COLOURS.ground, seams: up.map(() => true) });
    });
  }
  // THE GRASS TILTED (ground.js surface): each plan trapezoid cut by every
  // triangle of the surface it overlaps, each piece flat in its triangle's
  // plane. Returns 3D rings.
  function tiltedPieces(traps, surf) {
    const boxOf = r => r.reduce((b, p) => ({ x0: Math.min(b.x0, p.x), x1: Math.max(b.x1, p.x), z0: Math.min(b.z0, p.z), z1: Math.max(b.z1, p.z) }),
      { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });
    const tris = surf.tris.map(t => ({ t, b: boxOf(t) }));
    const pieces = [];
    traps.forEach(trap => {
      const tb = boxOf(trap);
      tris.forEach(({ t, b }) => {
        if (b.x1 < tb.x0 || b.x0 > tb.x1 || b.z1 < tb.z0 || b.z0 > tb.z1) return;
        const poly = clipConvex(trap, t);
        if (poly.length < 3 || Math.abs(planArea(poly)) < 1e-8) return;
        const [a, c, d] = t;
        const det = (c.z - d.z) * (a.x - d.x) + (d.x - c.x) * (a.z - d.z);
        const y = p => {
          const l1 = ((c.z - d.z) * (p.x - d.x) + (d.x - c.x) * (p.z - d.z)) / det;
          const l2 = ((d.z - a.z) * (p.x - d.x) + (a.x - d.x) * (p.z - d.z)) / det;
          return surf.at(a.x, a.z) * l1 + surf.at(c.x, c.z) * l2 + surf.at(d.x, d.z) * (1 - l1 - l2);
        };
        pieces.push(poly.map(p => ({ x: p.x, y: y(p), z: p.z })));
      });
    });
    return pieces;
  }
  // A convex plan polygon clipped by a convex one (Sutherland-Hodgman).
  function clipConvex(subject, clip) {
    const ccw = planArea(clip) > 0;
    let out = subject.map(p => ({ x: p.x, z: p.z }));
    for (let i = 0; i < clip.length && out.length; i += 1) {
      const a = clip[i], b = clip[(i + 1) % clip.length];
      const side = p => ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) * (ccw ? 1 : -1);
      const input = out;
      out = [];
      input.forEach((p, k) => {
        const q = input[(k + 1) % input.length];
        const sp = side(p), sq = side(q);
        if (sp >= -1e-12) out.push(p);
        if ((sp >= -1e-12) !== (sq >= -1e-12)) {
          const t = sp / (sp - sq);
          out.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t });
        }
      });
    }
    return out.filter((p, k) => Math.hypot(p.x - out[(k + 1) % out.length].x, p.z - out[(k + 1) % out.length].z) > 1e-7);
  }
  // A plan run p->q cut where it crosses the surface's triangles, each bit
  // [{x, z, y}, {x, z, y}] with the grass's height at its ends: the dirt's
  // top along an edge or a cut follows the tilt.
  function alongSurface(p, q, surf, top) {
    if (!surf) return [[{ ...p, y: top }, { ...q, y: top }]];
    const ts = [0, 1];
    const dx = q.x - p.x, dz = q.z - p.z;
    surf.tris.forEach(t => t.forEach((a, i) => {
      const b = t[(i + 1) % 3];
      const ex = b.x - a.x, ez = b.z - a.z;
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-12) return;
      const u = ((a.x - p.x) * ez - (a.z - p.z) * ex) / den;
      const v = ((a.x - p.x) * dz - (a.z - p.z) * dx) / den;
      if (u > 1e-9 && u < 1 - 1e-9 && v >= -1e-9 && v <= 1 + 1e-9) ts.push(u);
    }));
    ts.sort((m, n) => m - n);
    const at = u => { const x = p.x + dx * u, z = p.z + dz * u; return { x, z, y: surf.at(x, z) }; };
    const bits = [];
    for (let k = 0; k + 1 < ts.length; k += 1) if (ts[k + 1] - ts[k] > 1e-9) bits.push([at(ts[k]), at(ts[k + 1])]);
    return bits;
  }

  // THE DIRT UNDER THE GRASS (jb, 29 Nov 2026): the ground is a slab
  // DIRT_FT deep (the GROUND's DIRT DEPTH), green on top, brown sides
  // wearing the soil hatch on every edge of the ground -- and round each
  // hole cut by hand, facing into it -- and a brown bottom with the same
  // holes the grass has, so the foundation runs down through it. A SECTION
  // cut through it is closed by dirtCaps().
  const DIRT_FT = 3;
  // The soil hatch is painted, like a finish (finish-texture.js 'soil').
  const SOIL = Object.freeze({ id: 'soil', pattern: 'soil' });
  function dirtFaces(dirt, out) {
    const { edge, top, bottom } = dirt;
    planRegion([edge], dirt.rings).forEach(t => out.push(flatFace(t, bottom, false, 'dirt', COLOURS.dirt)));
    // Out of the ground on its edge; into the hole on a hole's.
    dirtRing(dirt, edge, true, bottom).forEach(f => out.push(f));
    (dirt.handHoles || []).forEach(h => dirtRing(dirt, h, false, bottom).forEach(f => out.push({ ...f, hole: true })));
  }
  // The upright dirt faces round one ring, from the grass down to `bottom`:
  // out of the ground on its edge (`outward`), into the hole on a hole's.
  function dirtRing(dirt, ring, outward, bottom) {
    const out = [];
    const ccw = planArea(ring) > 0;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      if (Math.hypot(q.x - p.x, q.z - p.z) < 1e-6) return;
      // Left of p->q in plan, for a ring planArea calls positive.
      let n = { x: -(q.z - p.z), z: q.x - p.x };
      if (ccw !== outward) n = { x: -n.x, z: -n.z };
      alongSurface(p, q, dirt.surf, dirt.top).forEach(([a, b]) => out.push(dirtSide(a, b, bottom, a.y, { x: -n.x, z: -n.z }, b.y)));
    });
    return out;
  }
  // SCENE'S EDGE OF THE GROUND (jb, 6 Dec 2026): the grass ends at the
  // property line but SCENE paints its green on to the horizon, with no
  // dirt drawn. A see-through skirt round the ground's edge, from the grass
  // down past the bottom of everything (`bottom`), hides what is below
  // grade from outside, as the ground would: the painters draw it in the
  // background (mask) and only its front (noBack). The house's own holes,
  // its window wells and the holes cut by hand stay open, so what is down
  // in them is seen.
  function sceneRim(dirt, bottom) {
    if (!dirt || !dirt.edge || dirt.edge.length < 3) return [];
    return dirtRing(dirt, dirt.edge, true, bottom).map(f => ({ pts: f.pts, kind: 'rim', colour: f.colour,
      mask: true, noBack: true, group: 'ground', seams: f.pts.map(() => true) }));
  }
  // An upright face of dirt from p to q, turned to face `out` (plan), the
  // hatch running along it.
  // `topQ`, when given, is the top at q (the grass tilted); else level.
  function dirtSide(p, q, bottom, top, out, topQ = top) {
    let pts = [{ x: p.x, y: bottom, z: p.z }, { x: q.x, y: bottom, z: q.z }, { x: q.x, y: topQ, z: q.z }, { x: p.x, y: top, z: p.z }];
    const n = normalOf(pts);
    if (n.x * out.x + n.z * out.z < 0) pts = pts.reverse();
    // The hatch runs to the right as you face it, so its long lines lean
    // up to the right on every face, as on a drawn section.
    const f = normalOf(pts), len = Math.hypot(f.z, f.x) || 1;
    return { pts, kind: 'dirt', colour: COLOURS.dirt, finish: SOIL,
      tex: { ax: { x: f.z / len, z: -f.x / len }, ox: p.x, oz: p.z } };
  }
  // Where the footprints cover the line `axis` = v, as intervals along the
  // other plan axis (each ring a simple polygon; overlaps joined).
  function coveredAlong(rings, axis, v) {
    const other = axis === 'x' ? 'z' : 'x';
    const spans = [];
    rings.forEach(ring => {
      const hits = [];
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        if ((a[axis] <= v) === (b[axis] <= v)) return;
        hits.push(a[other] + (b[other] - a[other]) * (v - a[axis]) / (b[axis] - a[axis]));
      });
      hits.sort((m, n) => m - n);
      for (let k = 0; k + 1 < hits.length; k += 2) spans.push([hits[k], hits[k + 1]]);
    });
    spans.sort((m, n) => m[0] - n[0]);
    const merged = [];
    spans.forEach(sp => {
      const last = merged[merged.length - 1];
      if (last && sp[0] <= last[1] + 1e-9) last[1] = Math.max(last[1], sp[1]);
      else merged.push(sp.slice());
    });
    return merged;
  }
  // THE DIRT'S CUT FACE for a SECTION plane ({ axis, value, keepBelow },
  // viewer.js cutPlane): brown and hatched like the sides, facing the side
  // that was taken away, with the house's footprint left out so the cut
  // foundation shows in it.
  function dirtCaps(dirt, plane) {
    if (!dirt || !plane) return [];
    const { top, bottom } = dirt, { axis, value: v } = plane;
    const edge = dirt.edge || (dirt.box && [{ x: dirt.box.minX, z: dirt.box.minZ }, { x: dirt.box.maxX, z: dirt.box.minZ },
      { x: dirt.box.maxX, z: dirt.box.maxZ }, { x: dirt.box.minX, z: dirt.box.maxZ }]);
    if (!edge) return [];
    const face = plane.keepBelow ? 1 : -1;
    const out = [];
    if (axis === 'y') {
      if (dirt.surf) {
        // TILTED: where the grass is above the cut, each piece's plan part.
        if (!(v > bottom + 1e-6)) return out;
        tiltedPieces(planRegion([edge], dirt.rings), dirt.surf).forEach(piece => {
          const kept = [];
          piece.forEach((p, k) => {
            const q = piece[(k + 1) % piece.length];
            if (p.y >= v) kept.push({ x: p.x, z: p.z });
            if ((p.y >= v) !== (q.y >= v)) {
              const t = (v - p.y) / (q.y - p.y);
              kept.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t });
            }
          });
          if (kept.length >= 3 && Math.abs(planArea(kept)) > 1e-8) out.push({ ...flatFace(kept, v, face > 0, 'dirt', COLOURS.dirt), cap: true });
        });
        return out;
      }
      if (!(v > bottom + 1e-6 && v < top - 1e-6)) return out;
      planRegion([edge], dirt.rings).forEach(t => out.push({ ...flatFace(t, v, face > 0, 'dirt', COLOURS.dirt), cap: true }));
      return out;
    }
    // Where the ground covers the cut line, less where the house and the
    // hand holes do.
    const pieces = [];
    coveredAlong([edge], axis, v).forEach(([from, to]) => {
      let at = from;
      coveredAlong(dirt.rings, axis, v).forEach(([a, b]) => {
        if (b <= at || a >= to) return;
        if (a > at) pieces.push([at, a]);
        at = Math.max(at, b);
      });
      if (at < to) pieces.push([at, to]);
    });
    const pt = w => (axis === 'x' ? { x: v, z: w } : { x: w, z: v });
    const dir = axis === 'x' ? { x: face, z: 0 } : { x: 0, z: face };
    pieces.filter(([a, b]) => b - a > 1e-6).forEach(([a, b]) => alongSurface(pt(a), pt(b), dirt.surf, top)
      .forEach(([p, q]) => out.push({ ...dirtSide(p, q, bottom, p.y, dir, q.y), cap: true })));
    return out;
  }

  // A SLAB WITH HOLES IN IT (a floor with its stair opening): the top and
  // bottom cut in bands, and a side on every edge of the ring and of each
  // hole, turned to face out of the solid.
  //
  // `under`, when given, is the colour of what is seen from below: the
  // bottom and the inside of each hole (the ceiling and the stair well).
  // ── SIGNS: RAISED LETTERING ON A WALL (signs.js) ──────────────────────
  // A letter is built lying flat -- its outline in plan as (u, -v), its
  // depth up -- with holedSlab (the middle of an O is a hole through it),
  // then turned to stand on the wall: plan x to the sign's right, plan y to
  // its out, plan z to its down. That turn keeps every face turned out.
  function buildSigns(saved, levelById, fdn, faces, counts, slab, mark) {
    const S = window.DraftSigns;
    const list = S && Array.isArray(saved.signs) ? saved.signs : [];
    if (!list.length) return;
    const walls = Array.isArray(saved.walls) ? saved.walls : [];
    list.forEach(raw => {
      const sign = S.clean(raw);
      if (!sign) return;
      const wall = walls.find(w => w && String(w.id) === String(sign.wallId));
      const F = wall && S.frame(sign, wall);
      const got = F && S.shapes(sign);
      if (!got || !got.shapes.length) return;
      const level = levelById[sign.levelId];
      const floorY = level && Number.isFinite(level.floorTop) ? level.floorTop
        : (Number(sign.levelId) === 1 && fdn && Number.isFinite(fdn.slabTop) ? fdn.slabTop : null);
      if (floorY === null) return;
      const foot = floorY + S.valueOf(sign, 'baseIn') / 12;
      const depth = S.valueOf(sign, 'depthIn') / 12;
      const colour = rgbOf(S.valueOf(sign, 'colour')) || [26, 26, 26];
      const n0 = faces.length;
      try {
        const flat = [];
        got.shapes.forEach(sh => {
          const ring = sh.outer.map(p => ({ x: p.u, z: -p.v }));
          const holes = sh.holes.map(h => h.map(p => ({ x: p.u, z: -p.v })));
          slab(ring, holes, 0, depth, 'sign', colour, flat);
        });
        const R = F.right, N = F.out;
        const place = p => ({ x: F.o.x + R.x * p.x + N.x * p.y, y: foot - p.z, z: F.o.z + R.z * p.x + N.z * p.y });
        flat.forEach(f => faces.push({ ...f, pts: f.pts.map(place), kind: 'sign', colour, signId: sign.id }));
      } catch (e) { faces.length = n0; return; }
      if (faces.length > n0) {
        counts.signs = (counts.signs || 0) + 1;
        mark(n0, level && level.group ? level.group : (Number(sign.levelId) === 1 ? 'fdn' : `L${sign.levelId}`));
      }
    });
  }

  function holedSlab(ring, holes, bottom, top, kind, colour, out, under) {
    const below = under || colour;
    if (!holes.length) {
      const from = out.length;
      prism(ring, bottom, top, kind, colour, out);
      // prism pushes the top, then the bottom.
      if (out[from + 1]) out[from + 1].colour = below;
      return;
    }
    const traps = planRegion([ring], holes);
    if (!traps.length) return;
    // WELDED: a band corner that lands part way along a neighbour's edge (or
    // a side's) is put into that edge too, so the solid has no T-joints and
    // closes for PRINT. The ring's and holes' own corners go in the pool
    // too: a band can run straight past one (TIMBER's floor strip at a 2 1/2"
    // notch did), and the side wall there is split at it, so the band's top
    // and bottom must be as well or the slab is left open (jb, 29 Nov 2026).
    const pool = [];
    const toPool = p => { if (!pool.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 1e-7)) pool.push(p); };
    [ring, ...holes, ...traps].forEach(t => t.forEach(toPool));
    // And where a hole's edge CROSSES the ring's (or another hole's), so the
    // side walls stop there and the band edges meet them (a hood's floor).
    const segs = [];
    [ring, ...holes].forEach(l => l.forEach((a, i) => segs.push([a, l[(i + 1) % l.length]])));
    for (let i = 0; i < segs.length; i += 1) {
      for (let j = i + 1; j < segs.length; j += 1) {
        const [p, p2] = segs[i], [q, q2] = segs[j];
        const rx = p2.x - p.x, rz = p2.z - p.z, sx = q2.x - q.x, sz = q2.z - q.z;
        const den = rx * sz - rz * sx;
        if (Math.abs(den) < 1e-12) continue;
        const t = ((q.x - p.x) * sz - (q.z - p.z) * sx) / den, u = ((q.x - p.x) * rz - (q.z - p.z) * rx) / den;
        if (t > 1e-7 && t < 1 - 1e-7 && u > 1e-7 && u < 1 - 1e-7) toPool({ x: p.x + rx * t, z: p.z + rz * t });
      }
    }
    const between = (a, b) => {
      const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
      if (!(L2 > 1e-14)) return [];
      return pool.map(p => ({ p, t: ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2 }))
        .filter(({ p, t }) => t > 1e-7 && t < 1 - 1e-7
          && Math.abs((p.x - a.x) * dz - (p.z - a.z) * dx) / Math.sqrt(L2) < 1e-6)
        .sort((m, n) => m.t - n.t).map(m => m.p);
    };
    const welded = t => t.flatMap((a, i) => [a, ...between(a, t[(i + 1) % t.length])]);
    traps.forEach(t => {
      const w = welded(t);
      out.push(flatFace(w, top, true, kind, colour));
      out.push(flatFace(w, bottom, false, kind, below));
    });
    const inLoop = (p, loop) => {
      let c = false;
      for (let i = 0, j = loop.length - 1; i < loop.length; j = i, i += 1) {
        const a = loop[i], b = loop[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) c = !c;
      }
      return c;
    };
    const solid = p => inLoop(p, ring) && !holes.some(h => inLoop(p, h));
    [ring, ...holes].map(welded).forEach((loop, li) => loop.forEach((a, i) => {
      const b = loop[(i + 1) % loop.length];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (!(len > 1e-6)) return;
      // Out of the solid is the side of the edge the solid is not on.
      const nx = (b.z - a.z) / len, nz = -(b.x - a.x) / len;
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      const probe = { x: mid.x + nx * 0.01, z: mid.z + nz * 0.01 };
      const back = { x: mid.x - nx * 0.01, z: mid.z - nz * 0.01 };
      if (solid(probe) === solid(back)) return;   // an edge with solid both sides, or neither
      const outN = solid(probe) ? { x: -nx, z: -nz } : { x: nx, z: nz };
      const pts = [{ x: a.x, y: bottom, z: a.z }, { x: b.x, y: bottom, z: b.z }, { x: b.x, y: top, z: b.z }, { x: a.x, y: top, z: a.z }];
      const n = normalOf(pts);
      out.push({ pts: n.x * outN.x + n.z * outN.z >= 0 ? pts : pts.reverse(), kind, colour: li > 0 ? below : colour });
    }));
  }

  // A PROFILE IN A FLIGHT'S UPRIGHT PLANE, made solid across it: `prof` is
  // [u, y] round the outline (u along the flight walking down), stood at
  // across-offsets v0..v1 by `at(u, v, y)`. Each face turned out.
  function extrudeProfile(prof, at, v0, v1, kind, colour, out) {
    let area = 0;
    prof.forEach((p, i) => { const q = prof[(i + 1) % prof.length]; area += p[0] * q[1] - q[0] * p[1]; });
    const P = area > 0 ? prof : prof.slice().reverse();   // counter-clockwise in (u, y)
    const o = at(0, 0, 0), du = at(1, 0, 0), dv = at(0, 1, 0);
    const U = { x: du.x - o.x, y: du.y - o.y, z: du.z - o.z }, V = { x: dv.x - o.x, y: dv.y - o.y, z: dv.z - o.z };
    const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
    const turned = (pts, want) => (dot(normalOf(pts), want) >= 0 ? pts : pts.slice().reverse());
    const side0 = P.map(([u, y]) => at(u, v0, y)), side1 = P.map(([u, y]) => at(u, v1, y));
    out.push({ pts: turned(side0, { x: -V.x, y: -V.y, z: -V.z }), kind, colour });
    out.push({ pts: turned(side1, V), kind, colour });
    P.forEach(([u, y], i) => {
      const [u2, y2] = P[(i + 1) % P.length];
      if (Math.hypot(u2 - u, y2 - y) < 1e-7) return;
      // Out of a counter-clockwise outline is to the right of each edge.
      const ou = y2 - y, oy = -(u2 - u);
      const want = { x: U.x * ou, y: oy + U.y * ou, z: U.z * ou };
      out.push({ pts: turned([at(u, v0, y), at(u2, v0, y2), at(u2, v1, y2), at(u, v1, y)], want), kind, colour });
    });
  }

  // ── A STAIR, TREAD BY TREAD ─────────────────────────────────────────────
  //
  // Filed on the floor it goes DOWN from (stair-geometry.js stairDescent):
  // it starts at that storey's floor and lands on the storey below it, or on
  // the basement slab under the lowest. The plan parts (stairPlanParts) give
  // each flight's centre line, direction walking down and width, and each
  // landing's outline; stairSequence gives the order they come in. Every
  // tread is one riser lower than the last; a flat landing is one riser, a
  // landing of winders as many risers as it has winders. The upper floor is
  // the top tread, so the first tread already stands one riser down.
  // How far back from a flight's head, against its walking direction `d`,
  // the edge of the floor hole it stands in lies -- the gap the backing
  // fills. 0 when no hole holds it; never more than 6".
  function headGap(start, d, holes) {
    const inLoop = (p, loop) => {
      let c = false;
      for (let i = 0, j = loop.length - 1; i < loop.length; j = i, i += 1) {
        const a = loop[i], b = loop[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) c = !c;
      }
      return c;
    };
    const probe = { x: start.x + d.x * 0.01, z: start.z + d.z * 0.01 };
    const hole = holes.find(h => inLoop(probe, h));
    if (!hole) return 0;
    let best = Infinity;
    hole.forEach((a, i) => {
      const b = hole[(i + 1) % hole.length];
      // Ray start - t d meets segment a + s (b - a).
      const ex = b.x - a.x, ez = b.z - a.z;
      const den = (-d.x) * ez - (-d.z) * ex;
      if (Math.abs(den) < 1e-9) return;
      const wx = a.x - start.x, wz = a.z - start.z;
      const t = (wx * ez - wz * ex) / den;
      const sv = (wx * (-d.z) - wz * (-d.x)) / den;
      if (t >= -1e-6 && sv >= -1e-6 && sv <= 1 + 1e-6) best = Math.min(best, Math.max(0, t));
    });
    return Number.isFinite(best) && best <= 0.5 ? best : 0;
  }

  // ── WHAT A DECK WEARS (jb, 5 Dec 2026) ─────────────────────────────────
  // "the side surfaces of a ext deck and also the walking surface changeable
  // color/surface" (deck-finishes.js). The walking surface on the deck's top
  // (boards shown where it is laid in boards), the sides on its rim; the
  // underside stays the framing's wood. Untouched, a deck is the wood it was.
  function deckTopRgb(deck) {
    const DF = window.DraftDeckFinishes;
    return DF && deck ? hexRgb(DF.topOf(deck).colour) : COLOURS.deck;
  }
  function deckSideRgb(deck) {
    const DF = window.DraftDeckFinishes;
    return DF && deck ? hexRgb(DF.sideOf(deck).colour) : COLOURS.deck;
  }
  // DECK BOARDS as a texture: the gaps between, laid along the deck's
  // longest edge.
  const DECK_BOARDS = (window.DraftDeckFinishes && window.DraftDeckFinishes.BOARDS_FINISH)
    || Object.freeze({ id: 'deck_boards', name: 'DECK BOARDS', pattern: 'deckboards',
      params: Object.freeze([{ key: 'boardIn', in: 5.5 }, { key: 'gapIn', in: 0.25 }]) });
  function deckPrism(floor, ring, bottom, top, out) {
    const n0 = out.length;
    prism(ring, bottom, top, 'deck', COLOURS.deck, out);
    const DF = window.DraftDeckFinishes;
    if (!DF || out.length === n0) return;
    const wear = DF.topOf(floor);
    const topFace = out[n0];
    topFace.colour = hexRgb(wear.colour);
    topFace.deckTop = true;
    {
      let k = 0, best = -1;
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        const l = Math.hypot(q.x - p.x, q.z - p.z);
        if (l > best) { best = l; k = i; }
      });
      const o = ring[k], q = ring[(k + 1) % ring.length];
      const len = Math.hypot(q.x - o.x, q.z - o.z) || 1;
      const ax = { x: (q.x - o.x) / len, z: (q.z - o.z) / len };
      // The boards' run is kept on every deck top, so a membrane changed
      // to boards on the 3D page has it.
      topFace.boardsTex = { ax, ay: { x: -ax.z, z: ax.x }, ox: o.x, oz: o.z };
      if (wear.boards) { topFace.finish = DECK_BOARDS; topFace.tex = topFace.boardsTex; }
    }
    const sideWear = DF.sideOf(floor);
    const side = hexRgb(sideWear.colour);
    for (let i = n0 + 2; i < out.length; i += 1) { out[i].colour = side; out[i].deckSide = true; }
    tagDeck(out, n0, out.length, floor, i => (i === n0 ? 'top' : i === n0 + 1 ? null : 'side'));
  }
  // WHICH DECK, and which of its two surfaces (the 3D page's EXT FINISH
  // picks DECK FLOOR and DECK SIDES as pieces). `partOf(i)` null: neither
  // (the framing's underside).
  let DECK_NO = new Map();
  function tagDeck(out, from, to, deck, partOf) {
    const DF = window.DraftDeckFinishes;
    if (!deck || !DF) return;
    const top = DF.topOf(deck).id, side = DF.sideOf(deck).id;
    for (let i = from; i < to; i += 1) {
      const part = partOf(i);
      if (!part) continue;
      out[i].deckId = String(deck.id);
      out[i].deckPart = part;
      out[i].deckMat = part === 'top' ? top : side;
      if (DECK_NO.has(String(deck.id))) out[i].deckNo = DECK_NO.get(String(deck.id));
    }
  }

  // A DECK STAIR's solids as faces (deck-stairs.js solids): boxes stood up
  // as prisms, each stringer's (u, y) saw-tooth across its 1 1/2".
  const DECK_STAIR_KIND = { tread: 'stair', nose: 'stair', riser: 'riser', backer: 'riser', pad: 'slab', stringer: 'stringer' };
  function buildDeckStair({ stair, solids }, out, deck = null) {
    const DS = window.DraftDeckStairs;
    const F = DS.frame(stair);
    const at3 = (u, v, y) => { const p = F.at(u, v); return { x: p.x, y, z: p.z }; };
    // The treads in the deck's walking surface, the stringers and risers in
    // its sides (jb, 5 Dec 2026).
    const topRgb = deckTopRgb(deck), sideRgb = deckSideRgb(deck);
    solids.forEach(sol => {
      const kind = DECK_STAIR_KIND[sol.part] || 'stair';
      const tread = sol.part === 'tread' || sol.part === 'nose';
      const colour = sol.part === 'pad' ? COLOURS.slab : tread ? topRgb : sideRgb;
      const k = out.length;
      if (sol.type === 'box') prism(sol.ring.map(p => ({ x: p.x, z: p.z })), sol.y0, sol.y1, kind, colour, out);
      else extrudeProfile(sol.prof, at3, sol.v0, sol.v1, kind, colour, out);
      if (sol.part !== 'pad') tagDeck(out, k, out.length, deck, () => (tread ? 'top' : 'side'));
    });
  }

  function buildStair(stair, stack, levelById, SG, out, holes = []) {
    if (!stair || !stair.start || !stair.end) return false;
    const storey = levelById[stair.levelId];
    if (!storey) return false;
    const below = stack.floors.filter(l => l.floorTop < storey.floorTop - 0.01)
      .sort((a, b) => b.floorTop - a.floorTop)[0];
    const landOn = below ? below.floorTop : stack.foundation.slabTop;
    // It stands in the room it comes down into, so it shows with that level.
    const group = below ? `L${below.id}` : 'fdn';
    const riseFt = storey.floorTop - landOn;
    if (!(riseFt > 0.2)) return false;
    const layout = SG.stairCurrentLayout(stair, { floors: [], riseFtFor: () => ({ riseFt }) });
    const parts = SG.stairPlanParts(stair, layout);
    if (!parts || !parts.runs || !parts.runs.length) return false;
    // Each flight's own riser (stairFlightRisers): even, unless a landing is
    // set to a height of its own (jb, 13 Dec 2026). `riser` is the one the
    // flight in hand climbs; a flat landing moves on to the next.
    const perFlight = parts.split && SG.stairFlightRisers ? SG.stairFlightRisers(parts.split, layout).riserIn.map(v => v / 12) : null;
    let flightNo = 0;
    let riser = perFlight ? perFlight[0] : layout.riseFt / layout.risers;
    const step = layout.treadRunIn / 12;
    // In descending order: flights and landings as stairSequence lays them.
    const seq = parts.split ? SG.stairSequence(parts.split) : [{ treads: layout.treads }];
    const flights = [parts.runs[0], ...(parts.middle ? [parts.middle] : []), ...parts.runs.slice(1)];
    const landings = parts.landings && parts.landings.length ? parts.landings : (parts.landing ? [parts.landing] : []);
    const landingCount = seq.length - 2 - (parts.middle ? 1 : 0);
    const landingList = landingCount === 1 && landings.length > 1 && parts.landing ? [parts.landing] : landings;
    let y = storey.floorTop;
    let fi = 0, li = 0;
    // Set by a flat landing for the flight that walks down off it.
    let offFlatLanding = false;
    const block = (ring, top, kind, colour) => prism(ring, top - Math.min(riser, 0.75), top, kind, colour, out);
    // AS A STAIR IS BUILT (jb, 27 Nov 2026): 2x12 stringers notched to the
    // steps -- 11 1/4" measured square from the outer corner of a notch to
    // the back edge -- at no more than 16" apart across the width, the two
    // outside ones at its edges, wherever they fall (against a wall too);
    // and on them thin tread boards, 1" with a 1" nosing. The stringers make
    // the saw-tooth; nothing under the treads is solid.
    const TREAD_FT = Math.max(1 / 12, PRINT ? PRINT.minFt : 0);
    const NOSE_FT = 1 / 12;
    const STRINGER_T = Math.max(1.5 / 12, PRINT ? PRINT.minFt : 0);
    const STRINGER_D = 11.25 / 12;
    const MAX_OC = 16 / 12;
    // CLOSED RISERS AND THE UNDERSIDE (jb, 28 Nov 2026): "a 1/2 board on the
    // front of the steps to cover the hole", unless stair.riserBoards is
    // false ("the kickplate on front or no plate"); and under the flight a
    // 1/2" board on the slope, wood or "GYP (painted white)", unless
    // stair.underside is 'open' and the stringers show ("they do make it
    // look higher quality"). Both on by default, the backing wood; chosen on
    // OBJ PROP. Neither is printed: PRINT MODEL keeps the stair as it was.
    const BOARD_FT = 0.5 / 12;
    const underside = PRINT || stair.underside === 'open' ? null : (stair.underside === 'gyp' ? 'gyp' : 'wood');
    const underColour = underside === 'gyp' ? COLOURS.drywall : COLOURS.underWood;
    // seq is [flight] straight, [flight, landing, flight] for an L (or a U
    // whose landings merge), [flight, landing, (middle flight), landing,
    // flight] for a U. A landing of winders carries `treads` too, so a
    // flight is known by its place, not by its fields.
    seq.forEach((item, idx) => {
      const isFlight = idx === 0 || idx === seq.length - 1 || (seq.length === 5 && idx === 2);
      if (isFlight) {
        const run = flights[fi++];
        const offLanding = offFlatLanding;
        offFlatLanding = false;
        if (!run) return;
        const d = run.dir, side = { x: -d.z, z: d.x }, half = run.widthFt / 2;
        const count = Math.max(0, Math.round(run.treads != null ? run.treads : item.treads));
        const at3 = (u, v, yy) => ({ x: run.start.x + d.x * u + side.x * v, y: yy, z: run.start.z + d.z * u + side.z * v });
        const at = (u, v) => ({ x: run.start.x + d.x * u + side.x * v, z: run.start.z + d.z * u + side.z * v });
        // A FLIGHT OF ONE RISER, NO TREAD (jb, 1 Dec 2026: "1 rise ... only
        // need 1.5\" backing and 0.5\" nosing"): the floor's backing and
        // nosing over the riser board down to the landing.
        if (!count) {
          if (!PRINT && idx === 0) {
            const back = headGap(run.start, d, holes);
            const nTop = y, nLow = y - TREAD_FT;
            if (back > 1e-3) {
              extrudeProfile([[-back, storey.floorBottom], [0, storey.floorBottom], [0, nLow], [-back, nLow]], at3, -half, half, 'stair-head', COLOURS.stair, out);
            }
            extrudeProfile([[-back, nLow], [BOARD_FT + NOSE_FT, nLow], [BOARD_FT + NOSE_FT, nTop], [-back, nTop]], at3, -half, half, 'stair-head', COLOURS.stair, out);
            if (stair.riserBoards !== false) {
              prism([at(0, -half), at(BOARD_FT, -half), at(BOARD_FT, half), at(0, half)], y - riser, nLow, 'riser', COLOURS.riser, out);
            }
          }
          return;
        }
        const yTop = y;
        const tops = [];
        for (let k = 0; k < count; k += 1) {
          y -= riser;
          tops.push(y);
          // The board, its nosing over the step below.
          const a = k * step, b = (k + 1) * step + NOSE_FT;
          prism([at(a, -half), at(b, -half), at(b, half), at(a, half)], y - TREAD_FT, y, 'stair', COLOURS.stair, out);
        }
        // Where the flight lands: the next landing's top, or the floor.
        const yFoot = y - riser;
        const runEnd = count * step;
        // The saw-tooth the treads sit on, walking down.
        const teeth = [];
        tops.forEach((t, k) => { teeth.push([k * step, t - TREAD_FT], [(k + 1) * step, t - TREAD_FT]); });
        const m = -riser / step;
        const drop = STRINGER_D * Math.sqrt(1 + m * m);
        // The back edge, parallel to the line of the outer notch corners.
        const back = u => (tops[0] - TREAD_FT) + m * (u - step) - drop;
        const uFoot = (yFoot - (tops[0] - TREAD_FT) + drop) / m + step;
        let prof;
        if (back(0) <= yFoot || uFoot <= 0) {
          prof = [[0, yFoot], ...teeth, [runEnd, yFoot]];
        } else {
          prof = [[0, back(0)], ...teeth, [runEnd, yFoot], [Math.min(runEnd, uFoot), yFoot]];
        }
        void yTop;
        // THE RISERS: a board on the face of every notch, from the top of
        // the tread (or floor, or landing) below up under the tread above,
        // tucked behind its nosing; and one under the top tread up to the
        // floor or landing the flight comes down from.
        if (!PRINT && stair.riserBoards !== false) {
          const riserAt = (u, lo, hi) => {
            if (!(hi - lo > 1e-4)) return;
            prism([at(u, -half), at(u + BOARD_FT, -half), at(u + BOARD_FT, half), at(u, half)], lo, hi, 'riser', COLOURS.riser, out);
          };
          riserAt(0, tops[0], idx === 0 || (offLanding && !PRINT) ? yTop - TREAD_FT : yTop);
          tops.forEach((t, k) => riserAt((k + 1) * step, k + 1 < count ? tops[k + 1] : yFoot, t - TREAD_FT));
        }
        // THE HEAD OF THE FLIGHT (jb, 28 Nov 2026: "the top step looks like
        // there is a gap, there should be a nosing or backing board of WOOD
        // in there"): as the STAIR SECTION builds it (stair-section.js
        // topBacking), a wood backing on the opening's header from the hole's
        // edge to the top riser, down the floor's depth, and a nosing board
        // flush with the floor over it and the top riser.
        if (!PRINT && idx === 0) {
          const back = headGap(run.start, d, holes);
          const nTop = yTop, nLow = yTop - TREAD_FT;
          if (back > 1e-3) {
            extrudeProfile([[-back, storey.floorBottom], [0, storey.floorBottom], [0, nLow], [-back, nLow]], at3, -half, half, 'stair-head', COLOURS.stair, out);
          }
          extrudeProfile([[-back, nLow], [BOARD_FT + NOSE_FT, nLow], [BOARD_FT + NOSE_FT, nTop], [-back, nTop]], at3, -half, half, 'stair-head', COLOURS.stair, out);
        }
        // THE LANDING'S EDGE (jb, 3 Dec 2026: "the bottom flight -top- step
        // that hits the landing looks like it has a backing but no
        // nosing"): a flat landing ends as a floor does over the flight
        // walking down off it -- a nosing board flush with the landing's top
        // over the top riser, as the STAIR SECTION draws the landing's end
        // (1 1/2" backing, 1/2" nosing), so its top step reads like the rest.
        if (!PRINT && offLanding) {
          const nTop = yTop, nLow = yTop - TREAD_FT;
          extrudeProfile([[0, nLow], [BOARD_FT + NOSE_FT, nLow], [BOARD_FT + NOSE_FT, nTop], [0, nTop]], at3, -half, half, 'stair-head', COLOURS.stair, out);
        }
        // THE UNDERSIDE BOARD, along the stringers' bottom edge from the top
        // of the flight down to where it meets the floor or landing.
        if (underside) {
          const u0 = prof[0][0], y0 = prof[0][1];
          const uE = Math.min(runEnd, uFoot);
          if (u0 === 0 && y0 > yFoot && uE > 1e-4) {
            const ms = (yFoot - y0) / uE;
            const tv = BOARD_FT * Math.sqrt(1 + ms * ms);
            const uLow = uE + tv / ms;
            if (uLow > 1e-4) {
              extrudeProfile([[0, y0], [uE, yFoot], [uLow, yFoot], [0, y0 - tv]], at3, -half, half, 'stair-under', underColour, out);
            }
            // THE FLAT AT THE TOP (jb, 28 Nov 2026: "extra drywall at the back
            // flat part of stringer"): the stringers' plumb ends at the head
            // of the flight, closed with the same board standing behind
            // them, from the soffit up to the top tread (whose top riser
            // closes the rest), whether a floor's header is there or the
            // hole runs on past it.
            const hTop = tops[0] - TREAD_FT, hLow = y0 - tv;
            if (hTop - hLow > 1e-3) {
              extrudeProfile([[-BOARD_FT, hLow], [0, hLow], [0, hTop], [-BOARD_FT, hTop]], at3, -half, half, 'stair-under', underColour, out);
            }
          }
        }
        // How many, evenly spaced, no more than 16" apart, centred 3/4" in.
        const span = Math.max(0, run.widthFt - STRINGER_T);
        const n = Math.max(2, Math.ceil(span / MAX_OC - 1e-6) + 1);
        for (let s = 0; s < n; s += 1) {
          const vc = -half + STRINGER_T / 2 + (n > 1 ? span * s / (n - 1) : 0);
          extrudeProfile(prof, at3, vc - STRINGER_T / 2, vc + STRINGER_T / 2, 'stringer', COLOURS.stringer, out);
        }
        return;
      }
      const landing = landingList[li++];
      const drops = item.treads > 0 ? item.treads : 1;
      // A landing of winders stands at the middle of its fall.
      const top = y - riser * Math.ceil(drops / 2);
      y -= riser * drops;
      offFlatLanding = drops === 1;
      if (landing && landing.poly && landing.poly.length >= 3) {
        block(landing.poly.map(p => ({ x: p.x, z: p.z })), top, 'landing', COLOURS.landing);
      }
      if (item.flatFt != null && perFlight) {
        flightNo += 1;
        if (Number.isFinite(perFlight[flightNo])) riser = perFlight[flightNo];
      }
    });
    return group;
  }

  // ── BEAMS AND POSTS ─────────────────────────────────────────────────────
  //
  // A BEAM carries a floor. One drawn on the FOUNDATION plan carries the
  // lowest storey; one on a FLOOR LAYOUT sits in that level's own floor; one
  // on a storey's plan carries the storey above it. FLUSH (the default) sits
  // in the joist depth, under the sheathing; DROPPED hangs its full depth
  // under the joists. The model keeps no beam size, so it is drawn a
  // joist-deep, 3-ply (4 1/2") wide.
  //
  // A POST: the drafter's own piles in the open, under a deck or a roof,
  // as the elevations stand them (cut-view.js pilePosts, 6x6 from the top of
  // the concrete up to what they carry); a column inside the concrete is a
  // basement telepost from the slab up under the beam over it, or under the
  // floor where no beam passes; a column on a storey is a post from that
  // floor up under the floor or beam above.
  const BEAM_WIDE_FT = 4.5 / 12;
  function buildFraming(saved, env, stack, levelById, levels, out, counts) {
    const F = window.DraftDrawingFormat;
    const CV = window.DraftCutView;
    const ids = new Set(levels.map(l => l.id));
    let beams = [];
    try { beams = F.beams ? F.beams(saved.beams, ids) : (saved.beams || []); } catch (e) { beams = []; }
    if (beams && !Array.isArray(beams) && Array.isArray(beams.items)) beams = beams.items;
    if (!Array.isArray(beams)) beams = [];
    // ONE ANSWER WITH THE SECTIONS: cut-view.js framingPieces stands every
    // beam and post up, and this only builds the solids.
    const framing = CV.framingPieces
      ? CV.framingPieces(Object.assign(Object.create(env), { beams: () => beams }), stack)
      : { beams: [], posts: [] };
    // A BEAM END IN A WALL STOPS INSIDE IT (jb, 5 Dec 2026: "the beam
    // shouldn't stick out and show on the ext/ wall"). A beam's box runs on
    // half its width past each drawn end so it covers the post it lands on;
    // an end drawn to an outside wall's line (TIMBER's MAIN FL LAYOUT LVL,
    // drawn to the framing face) then came out through the siding as a tan
    // block. An end that lands in a wall -- on its body, or out to its
    // finish -- now stops 1/2" short of that wall's far face, so it is
    // buried in the wall whatever line it was drawn to.
    const BEAM_IN_WALL_FT = 0.5 / 12;
    const FINISH_ALLOW_FT = 2 / 12;
    const beamWalls = (env.walls ? env.walls() || [] : [])
      .filter(w => w && w.start && w.end)
      .map(w => wallFrame(w, thicknessFt(w, (w.view || 'plan') === 'foundation' ? 8 : 5.5)))
      .filter(Boolean);
    // Feet along the beam's own line (from `from` toward `to`) its end at
    // `to` may run: half the beam's width past it when free, less where it
    // sits in a wall.
    const endReach = (from, to) => {
      const len = Math.hypot(to.x - from.x, to.z - from.z);
      if (!(len > 1e-6)) return BEAM_WIDE_FT / 2;
      const d = { x: (to.x - from.x) / len, z: (to.z - from.z) / len };
      let reach = BEAM_WIDE_FT / 2;
      beamWalls.forEach(f => {
        const dn = d.x * f.n.x + d.z * f.n.z;
        if (Math.abs(dn) < 0.5) return;                  // runs along it, not into it
        const a = f.p(0, 0);
        const rx = to.x - a.x, rz = to.z - a.z;
        const along = rx * f.u.x + rz * f.u.z;
        const across = rx * f.n.x + rz * f.n.z;
        if (along < f.t0 - BEAM_WIDE_FT / 2 || along > f.t1 + BEAM_WIDE_FT / 2) return;
        if (across < f.lo - FINISH_ALLOW_FT || across > f.hi + FINISH_ALLOW_FT) return;
        const far = dn > 0 ? f.hi - BEAM_IN_WALL_FT : f.lo + BEAM_IN_WALL_FT;
        reach = Math.min(reach, (far - across) / dn);
      });
      return reach;
    };
    framing.beams.forEach(b => {
      const len = Math.hypot(b.b.x - b.a.x, b.b.z - b.a.z);
      if (!(len > 1e-6)) return;
      const ux = (b.b.x - b.a.x) / len, uz = (b.b.z - b.a.z) / len;
      const t0 = -endReach(b.b, b.a), t1 = len + endReach(b.a, b.b);
      if (!(t1 - t0 > 0.05)) return;
      const h = BEAM_WIDE_FT / 2;
      const at = (t, s) => ({ x: b.a.x + ux * t - uz * s, z: b.a.z + uz * t + ux * s });
      const ring = [at(t0, -h), at(t1, -h), at(t1, h), at(t0, h)];
      const n0 = out.length;
      prism(ring, b.bottom, b.top, 'beam', COLOURS.beam, out);
      const group = b.filing === 'fdn' ? 'fdn' : `L${b.beam.levelId}`;
      for (let i = n0; i < out.length; i += 1) out[i].groupHint = group;
      counts.beams += 1;
    });
    const square = (p, sizeFt) => [
      { x: p.x - sizeFt / 2, z: p.z - sizeFt / 2 }, { x: p.x + sizeFt / 2, z: p.z - sizeFt / 2 },
      { x: p.x + sizeFt / 2, z: p.z + sizeFt / 2 }, { x: p.x - sizeFt / 2, z: p.z + sizeFt / 2 }];
    framing.posts.forEach(pp => {
      if (!(pp.top - pp.foot > 0.2)) return;
      const group = pp.kind === 'telepost' ? 'fdn' : (pp.levelId != null ? `L${pp.levelId}` : 'fdn');
      const n0 = out.length;
      prism(square(pp.point, (pp.sizeIn || 3.5) / 12), pp.foot, pp.top, 'post', COLOURS.post, out);
      // WHAT IT STANDS ON: a pile's square cap and the round pile under it
      // (drawn 4' into the ground; its depth is the soils report's), or a
      // basement post's pad under the slab.
      const BH = window.DraftBuildHouse;
      if (pp.efoot && Number.isFinite(pp.efoot.top) && Number.isFinite(pp.efoot.bottom)) {
        // AN ELEPHANT FOOT: a precast block, wider at its foot, set 2" into
        // the ground with the post standing on its top.
        const w = (pp.efoot.sizeIn || 12) / 12;
        const ring = (half, y) => [
          { x: pp.point.x - half, y, z: pp.point.z - half }, { x: pp.point.x + half, y, z: pp.point.z - half },
          { x: pp.point.x + half, y, z: pp.point.z + half }, { x: pp.point.x - half, y, z: pp.point.z + half }];
        const lo = ring(w * 0.75, pp.efoot.bottom), hi = ring(Math.max(w * 0.4, (pp.sizeIn || 5.5) / 24 + 0.08), pp.efoot.top);
        facing(hi, { x: 0, y: 1, z: 0 }, 'footing', COLOURS.footing, null, out);
        facing(lo, { x: 0, y: -1, z: 0 }, 'footing', COLOURS.footing, null, out);
        for (let i = 0; i < 4; i += 1) {
          const j = (i + 1) % 4;
          const mx = (lo[i].x + lo[j].x) / 2 - pp.point.x, mz = (lo[i].z + lo[j].z) / 2 - pp.point.z;
          facing([lo[i], lo[j], hi[j], hi[i]], { x: mx, y: 0, z: mz }, 'footing', COLOURS.footing, null, out);
        }
      } else if (pp.kind === 'pile') {
        const pile = BH && BH.footingFor ? BH.footingFor(pp.column.footing) : null;
        const dia = ((pile && pile.sizeIn) || 12) / 12;
        const round = Array.from({ length: 12 }, (_, i) => ({
          x: pp.point.x + Math.cos(i * Math.PI / 6) * dia / 2, z: pp.point.z + Math.sin(i * Math.PI / 6) * dia / 2 }));
        const capOn = pp.cap && Number.isFinite(pp.cap.top) && Number.isFinite(pp.cap.bottom);
        const pileTop = capOn ? pp.cap.bottom : pp.seat;
        prism(round, Math.min(pileTop, (Number.isFinite(stack.foundation.grade) ? stack.foundation.grade : pileTop)) - 4,
          pileTop, 'footing', COLOURS.footing, out);
        if (capOn) prism(square(pp.point, (pp.cap.sizeIn || 16) / 12), pp.cap.bottom, pp.cap.top, 'footing', COLOURS.footing, out);
      } else if (pp.pad && Number.isFinite(pp.pad.top) && Number.isFinite(pp.pad.bottom)) {
        prism(square(pp.point, (pp.pad.sizeIn || 36) / 12), pp.pad.bottom, pp.pad.top, 'footing', COLOURS.footing, out);
        // A PAD POST OUT IN THE OPEN (cut-view openPadPosts): its round
        // concrete pier from the pad up to just over grade.
        if (pp.pier && Number.isFinite(pp.pier.top) && Number.isFinite(pp.pier.bottom)) {
          prism(roundRing(pp.point, (pp.pier.sizeIn || 12) / 12, 12), pp.pier.bottom, pp.pier.top, 'footing', COLOURS.footing, out);
        }
      }
      for (let i = n0; i < out.length; i += 1) out[i].groupHint = group;
      counts.posts += 1;
    });
  }

  // ── RAILINGS, AS THE ELEVATIONS STAND THEM ─────────────────────────────
  //
  // jb, 30 Nov 2026: a guard round a deck (3'-6", 1 1/2" balusters at 4"
  // o.c., posts), sloping 3'-0" over the nosings on a stair, black steel
  // inside the house. cut-view.js railingProfiles answers every height --
  // the same answer the elevations and sections draw -- and this builds the
  // solids: each rail swept along its line (sloping where it slopes), each
  // post and baluster a square or round upright. A print leaves the
  // balusters off: they are too thin to print.
  function roundRing(p, dia, sides) {
    return Array.from({ length: sides }, (_, i) => ({
      x: p.x + Math.cos(i * 2 * Math.PI / sides) * dia / 2, z: p.z + Math.sin(i * 2 * Math.PI / sides) * dia / 2 }));
  }
  function squareRing(p, size, u) {
    const h = size / 2, n = { x: -u.z, z: u.x };
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({
      x: p.x + (u.x * a + n.x * b) * h, z: p.z + (u.z * a + n.z * b) * h }));
  }
  function buildRailings(env, stack, out, counts) {
    const CV = window.DraftCutView;
    if (!CV || !CV.railingProfiles) return;
    let rps = [];
    try { rps = CV.railingProfiles(env, stack); } catch (e) { rps = []; }
    counts.railings = 0;
    // THE DECK EACH RAILING STANDS ON (jb, 6 Dec 2026: "offer 'DECK 1' RAIL
    // (to change all as once) or DECK 2 *back deck"): numbered as the EXT.
    // FINISH page numbers its decks, in the drawing's order. A guard down a
    // deck stair starts on its deck's edge, so it is that deck's.
    const DF = window.DraftDeckFinishes, G = window.DraftGeometry2D;
    let decks = [];
    try { decks = DF && G && G.deckFloors ? G.deckFloors(env.floors() || [], env.walls() || []) : []; } catch (e) { decks = []; }
    const deckOf = r => {
      const i = decks.findIndex(d => DF.railingsOfDeck(d, [r]).length);
      return i < 0 ? null : { id: String(decks[i].id), no: i + 1 };
    };
    rps.forEach(({ railing, profile, alt, ring: solidRing }) => {
      const s = profile.spec;
      const a = railing.start, b = railing.end;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (!(len > 0.05)) return;
      const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len }, n = { x: -u.z, z: u.x };
      // ITS COLOUR (jb, 5 Dec 2026): the one picked, else the style's own
      // (a GLASS railing's frame is black aluminium, railings.js spec).
      const colour = s.color ? hexRgb(s.color) : (s.style === 'metal' ? COLOURS.railMetal : COLOURS.railWood);
      const at = (t, v, y) => ({ x: a.x + u.x * t + n.x * v, y, z: a.z + u.z * t + n.z * v });
      const n0 = out.length;
      // A RAIL: its line's points as the top, its depth under them.
      const rail = (line, widthFt, depthFt) => {
        if (!line || line.length < 2) return;
        const prof = [...line.map(p => [p.t, p.ft]), ...line.slice().reverse().map(p => [p.t, p.ft - depthFt])];
        extrudeProfile(prof, at, -widthFt / 2, widthFt / 2, 'railing', colour, out);
      };
      const handrail = s.kind === 'handrail';
      // A SOLID WALL (jb, 2 Jan 2027): its two faces wear the finish picked,
      // its ends and top the colour alone; mitred to the wall round a corner.
      if (profile.solid && solidRing) {
        const WT = window.DraftWallTypes, id = profile.solid.finish;
        const textured = !PRINT && id !== 'pfm' && (!WT || !WT.finishTextureOn || WT.finishTextureOn(id));
        const e = profile.solid.edge, last = e.length - 1, h = profile.solid.thickIn / 24;
        const side = (i, k) => (i === 0 ? solidRing[k ? 3 : 0] : i === last ? solidRing[k ? 2 : 1]
          : { x: e[i].x + n.x * (k ? -h : h), z: e[i].z + n.z * (k ? -h : h) });
        const up = (i, k, y) => ({ x: side(i, k).x, y, z: side(i, k).z });
        for (let i = 0; i < last; i += 1) {
          const p = e[i], q = e[i + 1], seams = [true, i === last - 1, true, i === 0];
          [0, 1].forEach(k => {
            const from = out.length;
            facing([up(i, k, p.bottomFt), up(i + 1, k, q.bottomFt), up(i + 1, k, q.topFt), up(i, k, p.topFt)],
              { x: n.x * (k ? -1 : 1), y: 0, z: n.z * (k ? -1 : 1) }, 'railing', colour, seams, out);
            out[from].wears = id;
            if (textured) { out[from].finish = id; out[from].tex = { ax: { x: u.x, z: u.z }, ox: 0, oz: 0 }; }
          });
          facing([up(i, 0, p.topFt), up(i + 1, 0, q.topFt), up(i + 1, 1, q.topFt), up(i, 1, p.topFt)], { x: 0, y: 1, z: 0 }, 'railing', colour, null, out);
          facing([up(i, 0, p.bottomFt), up(i + 1, 0, q.bottomFt), up(i + 1, 1, q.bottomFt), up(i, 1, p.bottomFt)], { x: 0, y: -1, z: 0 }, 'railing', colour, null, out);
        }
        [0, last].forEach(i => facing([up(i, 0, e[i].bottomFt), up(i, 1, e[i].bottomFt), up(i, 1, e[i].topFt), up(i, 0, e[i].topFt)],
          { x: u.x * (i ? 1 : -1), y: 0, z: u.z * (i ? 1 : -1) }, 'railing', colour, null, out));
      } else if (handrail) rail(profile.topRail, s.handrailIn / 12, s.handrailIn / 12);
      else {
        rail(profile.topRail, s.railWIn / 12, s.railTIn / 12);
        rail(profile.bottomRail, s.railWIn / 12, s.railTIn / 12);
      }
      const upright = (p, round, sizeIn, sides) => {
        if (!(p.topFt - p.bottomFt > 0.02)) return;
        const ring = round ? roundRing(p, sizeIn / 12, sides) : squareRing(p, sizeIn / 12, u);
        prism(ring, p.bottomFt, p.topFt, 'railing', colour, out);
      };
      profile.posts.forEach(p => upright(p, p.shape === 'round', p.sizeIn, 12));
      // THE INFILL, tagged by what it is, so the 3D page can swap a guard
      // between balusters and glass (both are built; the one not drawn is
      // `off`, and the painters leave it out).
      const tagFrom = (k, infill, off) => { for (let i = k; i < out.length; i += 1) { out[i].railInfill = infill; if (off) out[i].off = true; } };
      const balusters = (list, off) => {
        if (PRINT) return;
        const k = out.length;
        list.forEach(p => upright(p, p.shape === 'round', p.sizeIn, 6));
        tagFrom(k, 'balusters', off);
      };
      balusters(profile.balusters, false);
      // GLASS PANELS (jb, 5 Dec 2026: "just replace the bullasters with the
      // glass panels"): one clear sheet between each pair of posts, the
      // windows' sky-blue glass, seen from both sides. A print stands it as
      // a thin solid in the railing's colour, which a printer can make.
      const panels = (list, off) => {
        const k = out.length;
        (list || []).forEach(panel => {
          const e = panel.edge || [];
          if (e.length < 2) return;
          const prof = [...e.map(p => [p.t, p.bottomFt]), ...e.slice().reverse().map(p => [p.t, p.topFt])];
          if (PRINT) { extrudeProfile(prof, at, -panel.thickIn / 24, panel.thickIn / 24, 'railing', colour, out); return; }
          const pts = prof.map(([t, y]) => at(t, 0, y));
          out.push({ pts, kind: 'glass', colour: COLOURS.glass, twoSided: true, railGlass: true });
        });
        tagFrom(k, 'glass', off);
      };
      panels(profile.panels, false);
      if (alt && !PRINT && !handrail) {
        if (s.infill === 'glass') balusters(alt.balusters, true);
        else panels(alt.panels, true);
      }
      const onDeck = deckOf(railing);
      for (let i = n0; i < out.length; i += 1) {
        if (onDeck) { out[i].railDeckId = onDeck.id; out[i].railDeckNo = onDeck.no; }
        out[i].groupHint = `L${railing.levelId}`;
        // WHICH RAILING (the 3D page's EXT FINISH picks it as one piece).
        out[i].railingId = String(railing.id);
        out[i].railInfillNow = s.infill;
      }
      if (out.length > n0) counts.railings += 1;
    });
  }

  // ── PONY WALLS (jb, 2 Dec 2026) ────────────────────────────────────────
  //
  // "call it PONY WALL": a half wall whose top the stair beside it sets --
  // 3'-0" over the nosings along a flight, 3'-6" level elsewhere, or the
  // drafter's own (pony-walls.js). cut-view.js ponyWallProfiles answers the
  // top and the base along it, the same answer the sections draw, and this
  // stands the wall's thickness up under it: one solid, sloped where the
  // stair is, standing on the floor below beside a flight going down.
  function buildPonyWalls(env, stack, out, counts) {
    const CV = window.DraftCutView;
    const G = window.DraftGeometry2D;
    if (!CV || !CV.ponyWallProfiles) return;
    let pws = [];
    try { pws = CV.ponyWallProfiles(env, stack); } catch (e) { pws = []; }
    counts.ponyWalls = 0;
    pws.forEach(({ wall, profile, halfFt }) => {
      const a = wall.start, b = wall.end;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (!(len > 0.05) || profile.points.length < 2) return;
      const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len }, n = { x: -u.z, z: u.x };
      const faces = G && G.wallFaceOffsets ? G.wallFaceOffsets(wall, halfFt * 2) : { startOff: -halfFt, endOff: halfFt };
      const at = (t, v, y) => ({ x: a.x + u.x * t + n.x * v, y, z: a.z + u.z * t + n.z * v });
      const pts = profile.points;
      const prof = [...pts.map(p => [p.t, p.top]), ...pts.slice().reverse().map(p => [p.t, p.base])]
        .filter((p, i, arr) => i === 0 || Math.hypot(p[0] - arr[i - 1][0], p[1] - arr[i - 1][1]) > 1e-7);
      const n0 = out.length;
      extrudeProfile(prof, at, faces.startOff, faces.endOff, 'wall', COLOURS.wall, out);
      for (let i = n0; i < out.length; i += 1) out[i].groupHint = `L${wall.levelId}`;
      if (out.length > n0) counts.ponyWalls += 1;
    });
  }

  // ── HOLOGRAMS, STOOD WHERE THE PLAN PUTS THEM ───────────────────────────
  //
  // Each hologram as hologram.js draws it (drawn(): its own holograms come
  // with it), less its DEMO parts (parts().existing), moved, turned and
  // mirrored by placed(). A SUITE, or a suite file, stands on the shell's
  // floors at the shell's heights (hologram.js shellLevels / shellHeights,
  // copied rule for rule from paintCut); any other hologram on its own.
  // A blue hologram is mixed toward its file's colour; a suite keeps the
  // house's own colours, as it does on the plan.
  const SHELL_HEIGHT_KEYS = ['levelAssemblies', 'sectionTable', 'buildType', 'zoneHeights',
    'foundationAttachment', 'foundationAttachmentIn', 'foundationLadderIn', 'elevationDatum'];
  function buildHolograms(saved, out, counts, foot) {
    const H = window.DraftHologram;
    const F = window.DraftDrawingFormat;
    if (!H || !Array.isArray(saved.holograms) || !saved.holograms.length) return;
    let list = [];
    try { list = H.drawn(saved); } catch (e) { list = []; }
    const hostLevels = F.levels(saved.levels);
    list.forEach((holo, index) => {
      try {
        const source = holo.source || {};
        const suite = H.isSuite(holo);
        // A SHELL (jb, 27 Dec 2026) is a building on its own heights and its
        // own foundation, in the house's own colours.
        const shell = H.isShell(holo);
        const fits = suite || (!shell && Boolean(F.suiteKind && F.suiteKind(source.suiteKind)));
        const own = F.levels(source.levels);
        const levels = fits ? [...hostLevels, ...own.filter(l => !hostLevels.some(h => h.id === l.id))] : own;
        const heights = {};
        if (fits) SHELL_HEIGHT_KEYS.forEach(key => { heights[key] = saved[key]; });
        // The shell carries a suite's balcony, as cut-view-env.js hands it one.
        const mine = H.parts(holo).existing;
        const moved = H.placed(holo, suite && !holo.nested ? H.lessBalconies(mine, H.shared(saved)) : mine);
        const built = build({ ...moved, holograms: [], ...heights }, { inner: true, levels });
        // A house hologram's foundation is a hole in the ground (not a suite's:
        // it stands inside a house that has its own).
        if (foot && !fits && Array.isArray(built.footprints)) {
          built.footprints.forEach(r => foot.rings.push(r));
          if (foot.grade == null && built.footprints.length && Number.isFinite(built.grade)) foot.grade = built.grade;
          if (shell && foot.shellGrade == null && built.footprints.length && Number.isFinite(built.grade)) foot.shellGrade = built.grade;
        }
        const tint = suite || shell ? null
          : HOLO_TINTS[(Number.isInteger(holo.colour) ? holo.colour : index) % HOLO_TINTS.length];
        built.faces.forEach(f => {
          if (tint) f.colour = f.colour.map((v, i) => Math.round(v * 0.45 + tint[i] * 0.55));
          f.hologram = holo.id;
          out.push(f);
        });
        counts.holograms += 1;
        counts.fixtures = (counts.fixtures || 0) + ((built.counts && built.counts.fixtures) || 0);
      } catch (e) {
        if (typeof console !== 'undefined') console.warn(`hologram ${holo.name || holo.id} could not be built`, e);
      }
    });
  }

  // ONE SUITE ON ITS OWN (jb, 3 Dec 2026: "each suite in a list so it will
  // show just each suite without anything else"). The hologram's file built
  // the way buildHolograms builds it in place (inside, on the host's floors
  // at the host's heights, its DEMO parts left out), but not moved, turned or
  // mirrored: the suite as its own file draws it, and no ground under it.
  // `chain` is the hologram and the holograms it sits inside, itself first;
  // each one's LEVEL MAP is carried out to the host, as drawn() does.
  function buildAlone(host, chain) {
    const H = window.DraftHologram;
    const F = window.DraftDrawingFormat;
    const holo = chain[0];
    let source = holo.source || {};
    chain.forEach(h => { source = H.levelsMoved({ ...h, source }); });
    const at = { id: holo.id, name: holo.name, demo: holo.demo, mode: holo.mode, source,
      x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, flip: false };
    const hostLevels = F.levels(host.levels);
    const own = F.levels(source.levels);
    const levels = [...hostLevels, ...own.filter(l => !hostLevels.some(h => h.id === l.id))];
    const heights = {};
    SHELL_HEIGHT_KEYS.forEach(key => { heights[key] = host[key]; });
    const moved = H.placed(at, H.parts(at).existing);
    const built = build({ ...moved, holograms: [], ...heights }, { inner: true, levels, suiteFloors: true });
    built.faces.forEach(f => { f.hologram = `alone:${holo.id}`; });
    return { faces: built.faces, counts: built.counts, bounds: boundsOf(built.faces), dirt: null };
  }

  // ── PHASE 2: WHAT HANGS OFF A ROOF'S EDGES ──────────────────────────────
  //
  // A roof record names each edge (roof.edges[i], from points[i] to
  // points[i+1]): 'eave' sheds water and wears a fascia; 'gable' is a rake,
  // wearing a fascia up the slope and a wall filling the triangle under it;
  // 'flush' dies into a wall and 'joint' meets the piece next door, and
  // neither gets anything -- the elevations' own rule (cut-view.js draws no
  // fascia and no gable wall under a joint).
  //
  // ONE WALK SERVES BOTH. The height of the roof along any line in plan is
  // the drafter's own roofRiseAt over the solved faces, read at every place
  // the line crosses a face edge or passes a face corner -- the surface is
  // flat between those, so that polyline is exact, not sampled. A fascia is
  // that polyline along the roof's outer edge with its board hung under it
  // (roof.fascia inches, which "grows down"); a gable wall is the same walk
  // taken along the wall line -- the edge moved in by its own overhang --
  // from the plate up to the roof.
  const FASCIA_THICK_FT = 1.5 / 12;
  // The soffit's pattern (finish-texture.js 'vented'): 12" strips, 1/4"
  // holes on a 1" grid. One object, so the WebGL painter makes one tile.
  const SOFFIT_TUCK_FT = 1 / 96;
  const VENTED_SOFFIT = Object.freeze({ id: 'soffit_vented', name: 'VENTED SOFFIT', pattern: 'vented', params: [] });
  const GABLE_THICK_FT = 5.5 / 12;
  // THE ROOFING RUNS OUT OVER THE FASCIA (jb, 2 Dec 2026: "can we make it
  // so the roof covers the fascia board (the shingles would overlap the
  // edge with a drip edge at the edge that would be same color as fascia
  // and overlap the fascia"). As a roofer finishes an edge: a drip edge in
  // the fascia's own material and colour laps 2" down over the board's
  // face, standing 1/4" off it, and the shingles run on 1/2" past the drip
  // edge, their own 1/4" edge showing.
  const DRIP_OUT_FT = 0.25 / 12;
  const DRIP_DROP_FT = 2 / 12;
  const SHINGLE_PAST_FT = 0.5 / 12;
  const SHINGLE_EDGE_FT = 0.25 / 12;
  const roofFasciaFt = roof => (Number(roof.fascia) > 0 ? Number(roof.fascia) : 5.5) / 12;

  // The roof surface's height along a -> b, as runs of {t, y} where the
  // roof covers the line. `inward` is the unit plan normal into the roof: the
  // read is taken a hair inside, since a point exactly on a face's boundary
  // can fall outside every face.
  // `alsoLists` are other roofs' faces whose corners and edges become
  // stations too, so a neighbour's ridge or valley crossing the line is read
  // exactly rather than at the nearest foot.
  function surfaceAlong(roof, list, eave, a, b, inward, G, keep, alsoLists) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (!(len > 1e-6)) return [];
    const ts = new Set([0, 1]);
    const addT = t => { if (t > -1e-9 && t < 1 + 1e-9) ts.add(Math.min(1, Math.max(0, Math.round(t * 1e7) / 1e7))); };
    [list, ...(alsoLists || [])].forEach(faces => (faces || []).forEach(face => {
      const poly = face.points || [];
      poly.forEach((p, i) => {
        // A corner on (or within an inch of) the line.
        const t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (len * len);
        const off = Math.abs((p.x - a.x) * dz - (p.z - a.z) * dx) / len;
        if (off < 0.1) addT(t);
        // Where this face edge crosses the line.
        const q = poly[(i + 1) % poly.length];
        const ex = q.x - p.x, ez = q.z - p.z;
        const den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-12) return;
        const tt = ((p.x - a.x) * ez - (p.z - a.z) * ex) / den;
        const u = ((p.x - a.x) * dz - (p.z - a.z) * dx) / den;
        if (u > -1e-9 && u < 1 + 1e-9) addT(tt);
      });
    }));
    // Every foot as well: the surface is flat between the breakpoints, so
    // these add nothing to the shape, but they let `keep` cut a run where
    // another roof takes over part way along.
    const steps = Math.min(400, Math.floor(len));
    for (let k = 1; k < steps; k += 1) addT(k / steps);
    const NUDGE = 0.02;
    const END_SLOP = 0.05;
    const sorted = [...ts].sort((x, y) => x - y);
    const runs = [];
    let run = [];
    sorted.forEach(t => {
      // A hair in from each end too, so an end on a corner still reads.
      const tAt = Math.min(1 - 1e-4, Math.max(1e-4, t));
      const p = { x: a.x + dx * tAt + inward.x * NUDGE, z: a.z + dz * tAt + inward.z * NUDGE };
      let rise = G.roofRiseAt(roof, p, list);
      // A CORNER A HAIR OFF ITS SOLVED FACE (jb, 4 Dec 2026, TIMBER's porch:
      // "the gables and fascias are looking funny in 3D"). A corner moved
      // and moved back can sit a few thousandths of a foot outside the
      // squared face the roof is solved as. The end then read as off the
      // roof, and the board and wall began at the next foot along: a foot
      // of fascia missing at the corner and a wall stepped short of it.
      // Within END_SLOP of an end the surface is read that far in instead.
      if (rise == null && (t < END_SLOP / len || t > 1 - END_SLOP / len)) {
        const tIn = t < 0.5 ? END_SLOP / len : 1 - END_SLOP / len;
        rise = G.roofRiseAt(roof, { x: a.x + dx * tIn + inward.x * NUDGE, z: a.z + dz * tIn + inward.z * NUDGE }, list);
      }
      const p0 = { x: a.x + dx * tAt, z: a.z + dz * tAt };
      if (rise == null || !Number.isFinite(rise) || (keep && !keep(p0, eave + rise))) {
        if (run.length > 1) runs.push(run);
        run = [];
        return;
      }
      run.push({ t, y: eave + rise });
    });
    if (run.length > 1) runs.push(run);
    return runs;
  }

  // A planar polygon given thickness `depth` along plan direction `dir`,
  // every face turned to point out of the solid.
  function slab(front, dir, depth, kind, colour, out) {
    if (front.length < 3) return;
    const M = { normalOf };
    const off = { x: dir.x * depth, y: 0, z: dir.z * depth };
    let f = front.slice();
    let n = M.normalOf(f);
    // The front looks AWAY from the thickness.
    if (n.x * off.x + n.z * off.z > 0) { f = f.reverse(); }
    const back = f.map(p => ({ x: p.x + off.x, y: p.y, z: p.z + off.z })).reverse();
    out.push({ pts: f, kind, colour });
    out.push({ pts: back, kind, colour });
    // Each side turned out by its own edge: with the front wound round its
    // normal fn, edge x fn points away from the polygon. (A test against
    // the centre turned the sides of a stepped board inward.)
    const fn = normalOf(f);
    for (let i = 0; i < f.length; i += 1) {
      const p = f[i], q = f[(i + 1) % f.length];
      if (Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) <= 1e-6) continue;
      const e = { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z };
      let quad = [p, q, { x: q.x + off.x, y: q.y, z: q.z + off.z }, { x: p.x + off.x, y: p.y, z: p.z + off.z }];
      const want = { x: e.y * fn.z - e.z * fn.y, y: e.z * fn.x - e.x * fn.z, z: e.x * fn.y - e.y * fn.x };
      const qn = normalOf(quad);
      if (qn.x * want.x + qn.y * want.y + qn.z * want.z < 0) quad = quad.reverse();
      out.push({ pts: quad, kind, colour });
    }
  }

  // A flat polygon cut by the level y = c: the part under it, the part over.
  function splitAtY(poly, c) {
    const clip = keepUnder => {
      const out = [];
      for (let i = 0; i < poly.length; i += 1) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        const pin = keepUnder ? p.y <= c : p.y >= c;
        const qin = keepUnder ? q.y <= c : q.y >= c;
        if (pin) out.push(p);
        if (pin !== qin && Math.abs(q.y - p.y) > 1e-9) {
          const t = (c - p.y) / (q.y - p.y);
          out.push({ x: p.x + (q.x - p.x) * t, y: c, z: p.z + (q.z - p.z) * t });
        }
      }
      return out.filter((p, i, a) => {
        const q = a[(i + 1) % a.length];
        return Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) > 1e-6;
      });
    };
    if (!(c > Math.min(...poly.map(p => p.y)) + 0.01)) return [[], poly];
    return [clip(true), clip(false)];
  }

  // Stations {t, top, foot} along a line, cut into the stretches where the
  // top stands above the foot. Both are straight between stations, so a
  // stretch starts and ends at the exact crossing, not the nearest station.
  function openPieces(st) {
    const OPEN = 1e-4;
    const pieces = [];
    let cur = [];
    st.forEach((s, k) => {
      const open = s.top - s.foot > OPEN;
      const prev = st[k - 1];
      if (prev && (prev.top - prev.foot > OPEN) !== open) {
        const d0 = prev.top - prev.foot, d1 = s.top - s.foot;
        const f = Math.min(1, Math.max(0, d0 / (d0 - d1)));
        const y = prev.top + (s.top - prev.top) * f;
        cur.push({ t: prev.t + (s.t - prev.t) * f, top: y, foot: y });
        if (!open) { pieces.push(cur); cur = []; }
      }
      if (open) cur.push(s);
    });
    if (cur.length) pieces.push(cur);
    return pieces.filter(run => run.length >= 2);
  }
  // A stretch's outline: along the top, back along the foot.
  const ringOf = run => [...run.map(s => ({ t: s.t, y: s.top })), ...run.slice().reverse().map(s => ({ t: s.t, y: s.foot }))];

  // A wall outline in (t along the line, y) with repeated corners and
  // corners in a straight run taken out: ear clipping cannot clip a straight
  // corner and would fall back to a fan.
  function tidyRing(ring, len) {
    let pts = ring.slice();
    let changed = true;
    while (changed && pts.length > 3) {
      changed = false;
      for (let i = 0; i < pts.length && pts.length > 3; i += 1) {
        const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
        const ux = (b.t - a.t) * len, uy = b.y - a.y, vx = (c.t - b.t) * len, vy = c.y - b.y;
        const same = Math.hypot(ux, uy) < 1e-6;
        const straight = Math.abs(ux * vy - uy * vx) < 1e-6 * Math.max(1, Math.hypot(ux, uy) * Math.hypot(vx, vy)) && ux * vx + uy * vy >= 0;
        if (same || straight) { pts.splice(i, 1); changed = true; i -= 1; }
      }
    }
    return pts;
  }

  const inRing = (p, ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  // A roof's wall lines: each edge moved in by its own overhang.
  const wallLineRing = roof => {
    const pts = roof.points, n = pts.length;
    const sg = planArea(pts) > 0 ? 1 : -1;
    const ov = k => (Array.isArray(roof.edgeOverhang) && Number.isFinite(Number(roof.edgeOverhang[k]))
      ? Number(roof.edgeOverhang[k]) : Number(roof.overhang) || 0);
    const lines = pts.map((a, k) => {
      const b = pts[(k + 1) % n];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const d = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
      const inn = { x: -d.z * sg, z: d.x * sg };
      return { p: { x: a.x + inn.x * ov(k), z: a.z + inn.z * ov(k) }, d };
    });
    return lines.map((L, k) => {
      const P = lines[(k + n - 1) % n];
      const den = P.d.x * L.d.z - P.d.z * L.d.x;
      if (Math.abs(den) < 1e-9) return { ...L.p };
      const u = ((L.p.x - P.p.x) * L.d.z - (L.p.z - P.p.z) * L.d.x) / den;
      return { x: P.p.x + P.d.x * u, z: P.p.z + P.d.z * u };
    });
  };
  function dressRoof(item, solved, G, out, counts, gableWear, gableSoffits, canopy, wearsUnderEave, againstWall) {
    const { roof, list, eave, base } = item;
    const sheets = item.sheets || [];
    const pts = roof.points;
    const n = pts.length;
    const edges = Array.isArray(roof.edges) ? roof.edges : [];
    const sign = planArea(pts) > 0 ? 1 : -1;
    const fasciaFt = roofFasciaFt(roof);
    // THE INSIDE SOFFIT'S HEIGHT (jb, 4-5 Dec 2026: "allow user to drop or
    // lift the soffit ... leave that 0,0 at bot of fascia"; "the inside
    // soffit within the dropped eave gable walls maybe that should be able
    // to drop ... but not the outter ones that touch the fascia bottom
    // edge"): the porch ceiling only, feet from the bottom of the fascia.
    // The soffits under the overhangs stay at the fascia's foot.
    const soffitLift = G.roofSoffitLiftFt ? G.roofSoffitLiftFt(roof) : null;
    // What the fascia wears (jb, 13 Nov 2026: FASCIA finish), PFM unless set.
    const WTs = window.DraftWallTypes;
    // Its colour is the roof's FASCIA COLOUR (jb, 29 Nov 2026: "solid based
    // on what the user selects"), white unless picked, whatever the finish.
    // jb, 30 Nov 2026: a FASCIA MATERIAL other than PFM. A painted board
    // (PFM, wood, fibre cement) is white until a colour is picked; a board
    // in a wall finish wears that finish's colour until one is picked.
    // FASCIA AND SOFFIT PER BOARD (jb, 7 Dec 2026): each board (an edge, a
    // rake on its side of the peak) reads the roof as wall-types roofAtEdge
    // gives it, its own words over the roof's. `useLook` sets these for the
    // board being made.
    let fasciaId, fasciaPicked, fasciaColour, soffitId, soffitPicked, soffitColour, soffitFinish, fasciaWears, fasciaSkinFt, fasciaTextured;
    let soffitFollows = false;
    const useLook = (edge, side) => {
      const R = WTs && WTs.roofAtEdge && edge != null ? WTs.roofAtEdge(roof, edge, side) : roof;
      fasciaId = WTs && WTs.fasciaFinishIdOf ? WTs.fasciaFinishIdOf(R) : 'pfm';
      fasciaPicked = WTs && WTs.fasciaColourPickedOf ? WTs.fasciaColourPickedOf(R) : null;
      fasciaColour = fasciaPicked ? hexRgb(fasciaPicked)
        : (!WTs || !WTs.fasciaPainted || WTs.fasciaPainted(fasciaId)) ? hexRgb(WTs && WTs.DEFAULT_FASCIA_COLOUR || '#ffffff')
          : (FINISH_COLOURS[fasciaId] || COLOURS.fascia);
      // THE SOFFIT'S MATERIAL (jb, 30 Nov 2026: "allow user to change soffit
      // material (i need stucco for sure, get light and dark stucco)"): the
      // vented PFM soffit in the fascia's colour unless another is picked,
      // which wears its own finish colour (and texture, where it has one).
      soffitId = WTs && WTs.soffitFinishIdOf ? WTs.soffitFinishIdOf(R) : 'pfm';
      // A soffit colour of its own (jb, 6 Dec 2026, SAVE TO DRAWING): `soffitColor`.
      soffitPicked = typeof R.soffitColor === 'string' && /^#[0-9a-f]{6}$/i.test(R.soffitColor) ? hexRgb(R.soffitColor) : null;
      soffitColour = soffitPicked || (soffitId === 'pfm' ? fasciaColour : (FINISH_COLOURS[soffitId] || fasciaColour));
      soffitFinish = soffitId === 'pfm' ? VENTED_SOFFIT
        : (WTs.finishById && WTs.finishById(soffitId).id === soffitId ? soffitId : null);
      // A BOARD IN A WALL FINISH IS THAT FINISH (jb, 1 Dec 2026, TIMBER's
      // entry: the front gable's fascia and the two 1 FT wing walls all Stucco
      // Dark "look different colors and there are lines not blending"). The
      // board wears the finish's id and its texture, as a wall skin does, so
      // it shades the same as the wall beside it and blendSeams drops the
      // line where the two meet in one plane. A painted board (PFM, wood,
      // fibre cement) stays a plain board in its colour.
      fasciaWears = fasciaWallFinishOf(R);
      // Its face stands out by the finish's own thickness, as the finish
      // stands proud of a wall's body, so the board's face and the wall's
      // skin meet in one plane -- and a hair more (FASCIA_PROUD_FT), so that
      // where a wall's skin runs on up behind the board the board is in front
      // of it, not fighting it in one plane. blendSeams takes the two as
      // flush (FASCIA_SKIN_FLUSH_FT).
      fasciaSkinFt = fasciaStandOutFt(R);
      fasciaTextured = !!fasciaWears && (WTs.finishTextureOn ? WTs.finishTextureOn(fasciaWears) : true);

      soffitFollows = !soffitPicked && soffitId === 'pfm';
    };
    useLook(null, null);
    const wearFasciaFinish = (list, from) => {
      if (!fasciaWears) return;
      for (let k = from; k < list.length; k += 1) {
        const f = list[k];
        f.finish = fasciaWears;
        if (!fasciaTextured) continue;
        const nn = normalOf(f.pts);
        if (Math.abs(nn.y) > 0.7) continue;
        // Feet along the face (level, across its normal) and feet up, the
        // same measure a wall's skin is textured in.
        const hl = Math.hypot(nn.x, nn.z) || 1;
        f.tex = { ax: { x: -nn.z / hl, z: nn.x / hl }, ox: 0, oz: 0 };
      }
    };
    // An edge's wall line set in from the roof edge (a gable with its wall
    // on at its set back, an eave with its EAVE WALL/BEAM on at that wall's
    // set back), or null where no wall stands under it.
    const wallLineOf = k0 => {
      const k = ((k0 % n) + n) % n;
      const kind = edges[k] || 'eave';
      let over = null;
      if (kind === 'eave' && G.roofEaveWallOn && G.roofEaveWallOn(roof, k)) over = G.roofEaveWallBackFt(roof, k);
      else if (kind === 'gable' && !(G.roofGableOpen && G.roofGableOpen(roof, k))) {
        over = Array.isArray(roof.edgeOverhang) && Number.isFinite(Number(roof.edgeOverhang[k]))
          ? Number(roof.edgeOverhang[k]) : Number(roof.overhang) || 0;
      }
      if (over == null) return null;
      const a = pts[k], b = pts[(k + 1) % n];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      if (!(l > 1e-6)) return null;
      const inw = { x: -(b.z - a.z) / l * sign, z: (b.x - a.x) / l * sign };
      return { a: { x: a.x + inw.x * over, z: a.z + inw.z * over }, d: { x: (b.x - a.x) / l, z: (b.z - a.z) / l }, eaveWall: kind === 'eave',
        inw, thick: G.roofGableThickFt ? G.roofGableThickFt(roof, k) : GABLE_THICK_FT };
    };
    // Where wall i's line (wa to wb) meets its neighbour j's wall line, as t
    // along wa..wb, at a corner where either is an EAVE WALL/BEAM; else null.
    const eaveWallMeet = (i, j, wa, wb) => {
      const me = wallLineOf(i), them = wallLineOf(j);
      if (!me || !them || !(me.eaveWall || them.eaveWall)) return null;
      const dx = wb.x - wa.x, dz = wb.z - wa.z;
      const den = dx * them.d.z - dz * them.d.x;
      if (Math.abs(den) < 1e-9) return null;
      // (jb, 5 Dec 2026: "slightly overlapping lines at the corner"): the
      // eave wall runs on to the gables' outside faces, and a gable stops at
      // the eave wall's INSIDE face, so the eave wall's face runs unbroken
      // across the corner with no gable end lying in it.
      const sh = them.eaveWall && !me.eaveWall ? them.thick : 0;
      const ta = { x: them.a.x + them.inw.x * sh, z: them.a.z + them.inw.z * sh };
      const t = ((ta.x - wa.x) * them.d.z - (ta.z - wa.z) * them.d.x) / den;
      return t > -0.5 && t < 1.5 ? t : null;
    };
    // PARAPETS (jb, 2 Jan 2027): each edge's wall from the plate up past the
    // roof, its outside in the wall's own skin under it, and a cap flashing
    // on its top. The edge has no fascia, soffit or gable of its own then:
    // the parapet stands in front of where they would hang.
    const parapets = new Map((G.roofParapets ? G.roofParapets(roof) : []).map(p => [p.index, p]));
    parapets.forEach(p => {
      const mid = { x: (p.a.x + p.b.x) / 2, z: (p.a.z + p.b.z) / 2 };
      const wear = gableWear ? gableWear(mid, p.a, p.b, base, roof) : null;
      const w = wear && wear.low;
      const skin = w && w.id && WTs && WTs.finishById && WTs.finishById(w.id).id === w.id
        ? (Number(WTs.finishById(w.id).thicknessIn) || 0) / 12 : 0;
      const top = eave + p.top, capFt = (G.PARAPET_CAP_IN || 3) / 12;
      const textured = w && w.id && w.id !== 'pfm' && wear.tex && (WTs.finishTextureOn ? WTs.finishTextureOn(w.id) : true);
      // A box over a plan ring, its sides turned out, the top closed.
      const box = (ring, y0, y1, kind, colour, each) => {
        const area = ring.reduce((sum, q, k) => { const r = ring[(k + 1) % ring.length]; return sum + q.x * r.z - r.x * q.z; }, 0);
        const r = area > 0 ? ring : ring.slice().reverse();
        r.forEach((q, k) => {
          const s = r[(k + 1) % r.length];
          const f = { pts: [{ x: q.x, y: y0, z: q.z }, { x: q.x, y: y1, z: q.z }, { x: s.x, y: y1, z: s.z }, { x: s.x, y: y0, z: s.z }], kind, colour };
          const ex = s.x - q.x, ez = s.z - q.z, len2 = Math.hypot(ex, ez) || 1;
          const nn = normalOf(f.pts);
          if (nn.x * ez / len2 - nn.z * ex / len2 < 0) f.pts.reverse();
          out.push(f);
          if (each) each(f);
        });
        const lid = y => r.map(q => ({ x: q.x, y, z: q.z }));
        const up = lid(y1);
        if (normalOf(up).y < 0) up.reverse();
        out.push({ pts: up, kind, colour });
        const down = lid(y0);
        if (normalOf(down).y > 0) down.reverse();
        out.push({ pts: down, kind, colour });
      };
      // The skin stands the outside face off the wall line by the finish's
      // thickness, as the wall's own skin below does, and round a free end.
      const o = { x: p.out.x * skin, z: p.out.z * skin };
      const run = { x: (p.b.x - p.a.x), z: (p.b.z - p.a.z) };
      const rl = Math.hypot(run.x, run.z) || 1;
      const e0 = { x: -run.x / rl * skin, z: -run.z / rl * skin }, e1 = { x: -e0.x, z: -e0.z };
      const ring = [{ x: p.a.x + o.x + e0.x, z: p.a.z + o.z + e0.z }, { x: p.b.x + o.x + e1.x, z: p.b.z + o.z + e1.z },
        { x: p.ib.x + (p.free[1] ? e1.x : 0), z: p.ib.z + (p.free[1] ? e1.z : 0) }, { x: p.ia.x + (p.free[0] ? e0.x : 0), z: p.ia.z + (p.free[0] ? e0.z : 0) }];
      box(ring, base, top - capFt / 2, 'gable', w ? w.colour : COLOURS.gable, f => {
        if (!w) return;
        f.wears = w.id;
        if (w.no) f.finishNo = w.no;
        f.gableRef = { id: wear.wallId, part: w.part };
        f.area = w.area;
        const nn = normalOf(f.pts);
        if (nn.x * p.out.x + nn.z * p.out.z < 0.7) return;
        if (wear.panel) f.panelFrame = wear.panel;
        if (textured) { f.finish = w.id; f.tex = wear.tex; }
      });
      useLook(p.index, null);
      const capColour = typeof roof.capColor === 'string' ? hexRgb(roof.capColor) : fasciaPicked ? fasciaColour : hexRgb('#ffffff');
      const grow = skin;
      const cap = [{ x: p.cap[0].x + o.x + e0.x * (grow ? 1 : 0), z: p.cap[0].z + o.z + e0.z }, { x: p.cap[1].x + o.x + e1.x, z: p.cap[1].z + o.z + e1.z }, p.cap[2], p.cap[3]];
      box(cap, top - capFt, top, 'fascia', capColour);
      counts.parapets = (counts.parapets || 0) + 1;
    });
    for (let i = 0; i < n; i += 1) {
      const kind = edges[i] || 'eave';
      if (kind !== 'eave' && kind !== 'gable') continue;
      if (parapets.has(i)) continue;
      useLook(i, null);
      const a = pts[i], b = pts[(i + 1) % n];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (!(len > 1e-6)) continue;
      const inward = { x: -(b.z - a.z) / len * sign, z: (b.x - a.x) / len * sign };
      // AN EDGE BURIED IN ANOTHER ROOF IS NOT AN EDGE ANYONE SEES. Where a
      // wing's gable butts into the main roof, the main roof's surface
      // carries on just outside it at or above the wing's own height; no
      // fascia hangs there and no gable wall stands there, as on the
      // elevations, where the bigger roof hides it. Where the other roof
      // only comes part way up a board or a gable wall (a lower wing running
      // into this roof's gable), it cuts that board or wall along its own
      // surface instead (jb, 28 Nov 2026: "should go down and cut a lower
      // peak"), so nothing opens between the two roofs.
      const others = solved.filter(other => other !== item);
      const alsoLists = others.map(o => o.list);
      // The highest other roof just outside the line from (pa) to (pb) at t,
      // tucked `tuck` under its sheathing, or -Infinity.
      // A ROOF WHOLLY ABOVE THIS ONE BURIES NOTHING (jb, 1 Dec 2026, TIMBER:
      // the entry canopy over the front door, under the 2nd floor porch
      // roof). Read from straight above, the porch roof is "higher just
      // outside the line" all along the canopy's side gables where it
      // overhangs them, so their gable walls and rake boards stopped there,
      // well short of the house. Only a roof bearing below this one's top
      // can run into it.
      const otherTopAt = (pa, pb, tRaw, tuck, below = Infinity, lid = false) => {
        // A hair in from each end, as surfaceAlong reads: a point exactly on
        // the other roof's own edge can fall outside all its faces.
        const t = Math.min(1 - 1e-4, Math.max(1e-4, tRaw));
        const q = { x: pa.x + (pb.x - pa.x) * t - inward.x * 0.15, z: pa.z + (pb.z - pa.z) * t - inward.z * 0.15 };
        let y = -Infinity;
        others.forEach(other => {
          // Over its own wall lines it stands on its storey's walls, which
          // close it down to this roof whatever its height (a split-level's
          // hood gables against the storey above); out in its overhang it
          // is only a lid overhead.
          // (Not at a rake's ends out in its eaves' overhang: there a wing's
          // gable meeting a taller storey's corner stays tucked under it.)
          if (!(other.base < below) && tRaw > (tLo > 0 ? tLo + 0.25 / len : -1) && tRaw < (tHi < 1 ? tHi - 0.25 / len : 2)) {
            if (!other.ring) other.ring = wallLineRing(other.roof);
            // (Read half a foot deeper in, so a gable standing right on the
            // other roof's wall line counts as against that wall.)
            if (!inRing({ x: q.x - inward.x * 0.5, z: q.z - inward.z * 0.5 }, other.ring)) return;
          }
          const rise = G.roofRiseAt(other.roof, q, other.list);
          if (!(rise != null && Number.isFinite(rise))) return;
          // A LID HIGH OVERHEAD BURIES NOTHING EITHER (jb, 1 Dec 2026,
          // TIMBER: "the fascia trim gap" where the porch roof meets the main
          // gable). Out in the other roof's overhang (not over its walls),
          // with its whole board still above this edge's top, the two never
          // meet: the porch's eave board runs on under the main rake right
          // to the gable face instead of stopping where the rake starts.
          // (Eave boards only: a wing's gable dying into a bigger roof keeps
          // the old reading.)
          if (lid && other.eave + rise - roofFasciaFt(other.roof) > below + 1 / 12) {
            if (!other.ring) other.ring = wallLineRing(other.roof);
            if (!inRing({ x: q.x - inward.x * 0.5, z: q.z - inward.z * 0.5 }, other.ring)) return;
          }
          y = Math.max(y, other.eave + rise - tuck);
        });
        return y;
      };
      const at = (t, y, shift = 0) => ({
        x: a.x + (b.x - a.x) * t + inward.x * shift, y, z: a.z + (b.z - a.z) * t + inward.z * shift,
      });
      // ── THE SOFFIT (jb, 29 Nov 2026) ──────────────────────────────────
      // "pit a 'soffit' peice from the bottom of the fascia back to the
      // house, make it PFM same color as the fascia trim", vented, "with the
      // little cut holes", in strips with "lines for the peices". Level
      // under an eave, along the slope under a rake, from the back of the
      // board in to the wall line. A rake's runs in only between the eaves
      // round its corners, so the two never lie one over the other.
      // (Round the ring: the last edge's neighbour is the first.)
      const edgeOver = k0 => {
        const k = ((k0 % n) + n) % n;
        return Array.isArray(roof.edgeOverhang) && Number.isFinite(Number(roof.edgeOverhang[k]))
          ? Number(roof.edgeOverhang[k]) : Number(roof.overhang) || 0;
      };
      const overHere = edgeOver(i);
      const isEave = k => { const e = edges[(k + n) % n] || 'eave'; return e === 'eave'; };
      const tLo = kind === 'gable' && isEave(i - 1) ? Math.max(0, edgeOver(i - 1)) / len : 0;
      const tHi = kind === 'gable' && isEave(i + 1) ? 1 - Math.max(0, edgeOver(i + 1)) / len : 1;
      const soffitTex = { ax: { x: (b.x - a.x) / len, z: (b.z - a.z) / len }, ox: a.x, oz: a.z, ay: inward };
      const soffitUnder = run => {
        if (PRINT || !(overHere > FASCIA_THICK_FT + 0.02)) return;
        // The run cut to tLo..tHi, its ends read off the board between
        // stations so the rake's soffit meets the eave's at the wall line.
        const cutAt = t => {
          for (let k = 0; k + 1 < run.length; k += 1) {
            const p = run[k], q = run[k + 1];
            if (t >= p.t - 1e-9 && t <= q.t + 1e-9) {
              const f = q.t - p.t > 1e-12 ? (t - p.t) / (q.t - p.t) : 0;
              return { t, top: p.top + (q.top - p.top) * f };
            }
          }
          return null;
        };
        if (!run.length) return;
        const lo = Math.max(tLo, run[0].t), hi = Math.min(tHi, run[run.length - 1].t);
        if (!(hi - lo > 1e-6)) return;
        const st = [cutAt(lo), ...run.filter(s2 => s2.t > lo + 1e-6 && s2.t < hi - 1e-6), cutAt(hi)].filter(Boolean);
        // AN EAVE MEETS AN EAVE ON A MITRE, the corner's own bisector from
        // the roof's corner to the walls': cut short round an outside
        // corner (no two strips on one spot), carried on round an inside
        // one (no square left open).
        const mitreT = (end, shift) => {
          const k = end === 0 ? i - 1 : i + 1;
          if (!isEave(k) || !(edgeOver(k) > 0)) return null;
          const P = end === 0 ? a : b;
          const kk = (k + n) % n;
          const na = pts[kk], nb = pts[(kk + 1) % n];
          const nl = Math.hypot(nb.x - na.x, nb.z - na.z);
          if (!(nl > 1e-6)) return null;
          const nIn = { x: -(nb.z - na.z) / nl * sign, z: (nb.x - na.x) / nl * sign };
          // This edge's wall line and the neighbour's, where they cross.
          const p0 = { x: a.x + inward.x * overHere, z: a.z + inward.z * overHere };
          const d0 = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
          const q0 = { x: na.x + nIn.x * edgeOver(kk), z: na.z + nIn.z * edgeOver(kk) };
          const e1 = { x: (nb.x - na.x) / nl, z: (nb.z - na.z) / nl };
          const den = d0.x * e1.z - d0.z * e1.x;
          if (Math.abs(den) < 1e-9) return null;
          const u = ((q0.x - p0.x) * e1.z - (q0.z - p0.z) * e1.x) / den;
          const W = { x: p0.x + d0.x * u, z: p0.z + d0.z * u };
          const along = ((W.x - P.x) * d0.x + (W.z - P.z) * d0.z) * (shift / overHere);
          return (end === 0 ? 0 : 1) + along / len;
        };
        const yAt = t => {
          const c = cutAt(Math.min(st[st.length - 1].t, Math.max(st[0].t, t)));
          return (c ? c.top : st[0].top) - fasciaFt - SOFFIT_TUCK_FT;
        };
        if (kind !== 'gable') {
          // One piece the length of the run, its ends on the mitres.
          const ends = sh => [st[0].t < 1e-6 ? mitreT(0, sh) ?? st[0].t : st[0].t,
            st[st.length - 1].t > 1 - 1e-6 ? mitreT(1, sh) ?? st[st.length - 1].t : st[st.length - 1].t];
          const [oa, ob] = ends(FASCIA_THICK_FT), [ia, ib] = ends(overHere);
          if (!(ob - oa > 1e-4) || !(ib - ia > 1e-4)) return;
          const mids = (lo, hi) => st.filter(s2 => s2.t > lo + 1e-6 && s2.t < hi - 1e-6).map(s2 => s2.t);
          const outer = [oa, ...mids(oa, ob), ob].map(t => at(t, yAt(t), FASCIA_THICK_FT));
          const inner = [ia, ...mids(ia, ib), ib].map(t => at(t, yAt(t), overHere)).reverse();
          out.push({ pts: [...outer, ...inner], kind: 'soffit', colour: soffitColour, twoSided: true, ...(soffitFinish ? { finish: soffitFinish, tex: soffitTex } : {}) });
          counts.soffits = (counts.soffits || 0) + 1;
          return;
        }
        for (let k = 0; k + 1 < st.length; k += 1) {
          const p = st[k], q = st[k + 1];
          if (!((q.t - p.t) * len > 1e-3)) continue;
          // A hair under the board's foot, so the gable's end standing on
          // the plate out in the eave's overhang stays above it.
          const yp = p.top - fasciaFt - SOFFIT_TUCK_FT, yq = q.top - fasciaFt - SOFFIT_TUCK_FT;
          out.push({ pts: [at(p.t, yp, FASCIA_THICK_FT), at(q.t, yq, FASCIA_THICK_FT), at(q.t, yq, overHere), at(p.t, yp, overHere)],
            kind: 'soffit', colour: soffitColour, twoSided: true, ...(soffitFinish ? { finish: soffitFinish, tex: soffitTex } : {}) });
        }
        // A RAKE'S SOFFIT STARTS UP ITS SLOPE from the eave's, which stays
        // level out to the board: the step between them is closed by a
        // plumb return, as a soffit is boxed at the corner.
        // Only at an end of the edge's own soffit (tLo / tHi), where the
        // eave meets it: not where the rake is made in two at its peak
        // (jb, 8 Dec 2026: a white board stood from TIMBER's front gable
        // peak down to the eave, "a funny split in the roof gable"), nor
        // where another roof cuts the run short.
        if (kind === 'gable' && st.length) {
          const atLo = st[0].t <= tLo + 1e-6, atHi = st[st.length - 1].t >= tHi - 1e-6;
          [[st[0], atLo && tLo > 1e-6 ? edgeOver(i - 1) : 0], [st[st.length - 1], atHi && tHi < 1 - 1e-6 ? edgeOver(i + 1) : 0]].forEach(([e, otherOver]) => {
            if (!(otherOver > 0)) return;
            const yHi = e.top - fasciaFt - SOFFIT_TUCK_FT;
            const yLo = eaveFootNear(e.t);
            if (!(yHi - yLo > 0.01)) return;
            out.push({ pts: [at(e.t, yLo, FASCIA_THICK_FT), at(e.t, yHi, FASCIA_THICK_FT), at(e.t, yHi, overHere), at(e.t, yLo, overHere)],
              kind: 'soffit', colour: soffitColour, twoSided: true });
          });
        }
        counts.soffits = (counts.soffits || 0) + 1;
      };
      // The eave soffit's height at the corner end of this rake: the
      // roof's eave height less its board, as the eave's own board reads.
      const eaveFootNear = t => {
        const near = t < 0.5 ? a : b;
        let y = Infinity;
        surfaceAlong(roof, list, eave, near, near === a ? b : a, inward, G, null, alsoLists).forEach(w => {
          if (w.length) y = Math.min(y, w[0].y);
        });
        return (Number.isFinite(y) ? y : eave) - fasciaFt - SOFFIT_TUCK_FT;
      };
      // ── THE CORNER WHERE A RAKE MEETS AN EAVE (jb, 1 Dec 2026, TIMBER:
      // "the gable wall can be seen at the edge where it shouldn't show",
      // "something is poking out at the bottom of the eave on the corner").
      // Out in the eave's overhang the rake board's foot climbs the slope
      // while the eave's soffit stays level, which left a little open
      // triangle at the corner, and the gable wall ran on out to the roof's
      // edge, its end showing as a square of shake on the eave board's face.
      // As a builder boxes it: the rake board comes down plumb to the eave
      // board's foot across the eave's overhang (a fascia return), and the
      // gable wall stops at the eave's wall line, the soffit closing under.
      const soffitAt = k => isEave(k) && edgeOver(k) > FASCIA_THICK_FT + 0.02;
      // Only round an outside corner: there the eave's wall line crosses
      // this edge inside it, its inward side pointing along this edge.
      const outsideAt = end => {
        const kk = ((end === 0 ? i - 1 : i + 1) + n) % n;
        const na = pts[kk], nb = pts[(kk + 1) % n];
        const nl = Math.hypot(nb.x - na.x, nb.z - na.z);
        if (!(nl > 1e-6)) return false;
        const along = (-(nb.z - na.z) / nl * sign * (b.x - a.x) + (nb.x - na.x) / nl * sign * (b.z - a.z)) / len;
        return end === 0 ? along > 0.5 : along < -0.5;
      };
      const boxLo = !PRINT && kind === 'gable' && tLo > 1e-6 && soffitAt(i - 1) && outsideAt(0);
      const boxHi = !PRINT && kind === 'gable' && tHi < 1 - 1e-6 && soffitAt(i + 1) && outsideAt(1);
      // The stations cut to lo..hi, top and foot read between stations.
      const clipStations = (st, lo, hi) => {
        const lerp = (p, q, t) => {
          const f = q.t - p.t > 1e-12 ? (t - p.t) / (q.t - p.t) : 0;
          return { t, top: p.top + (q.top - p.top) * f, foot: p.foot + (q.foot - p.foot) * f };
        };
        const outSt = [];
        for (let k = 0; k < st.length; k += 1) {
          const p = st[k], q = st[k + 1];
          if (p.t >= lo - 1e-9 && p.t <= hi + 1e-9) outSt.push(p);
          if (!q) break;
          if (p.t < lo - 1e-9 && q.t > lo + 1e-9) outSt.push(lerp(p, q, lo));
          if (p.t < hi - 1e-9 && q.t > hi + 1e-9) outSt.push(lerp(p, q, hi));
        }
        return outSt;
      };
      // The rake board's foot, dropped plumb to the eave board's foot out in
      // the eave's overhang (only where the board reaches the roof's corner).
      const boxedReturn = board => {
        if (!board.length) return board;
        let st = board;
        const drop = (end, tw) => {
          const corner = end === 0 ? st[0] : st[st.length - 1];
          if (Math.abs(corner.t - end) > 1e-6) return;
          const y = corner.top - fasciaFt;
          const cut = end === 0 ? clipStations(st, tw, st[st.length - 1].t) : clipStations(st, st[0].t, tw);
          const at0 = end === 0 ? cut[0] : cut[cut.length - 1];
          if (!at0 || Math.abs(at0.t - tw) > 1e-6) return;
          const inside = cut.filter(s => (end === 0 ? s.t > tw + 1e-9 : s.t < tw - 1e-9));
          const outside = st.filter(s => (end === 0 ? s.t < tw - 1e-9 : s.t > tw + 1e-9)).map(s => ({ ...s, foot: Math.min(s.foot, y) }));
          const step = [{ ...at0, foot: Math.min(at0.foot, y) }, { ...at0 }];
          st = end === 0 ? [...outside, ...step, ...inside] : [...inside, ...step.reverse(), ...outside];
        };
        if (boxLo) drop(0, tLo);
        if (boxHi) drop(1, tHi);
        return st;
      };
      // A BOARD IN A WALL FINISH STOPS WHERE ITS WALLS END (jb, 2 Dec 2026,
      // TIMBER's front entry: "there are extra lines on the side of the
      // front gable, opposite side doesn't have these lines"). The entry
      // roof's Stucco Dark eave boards run 1 ft past the stub walls to the
      // house. On one side that foot is over a 1 ft Stucco Dark wall and the
      // two blend; on the long-wall side it is over the siding, and a dark
      // box stood out at the top of the siding, lines round it. jb's pick:
      // the dark board ends at the stub's corner, and over a wall in
      // another finish the board wears that wall's finish, so the wall runs
      // on up to the roof. Only where the edge also runs over walls in the
      // board's own finish, and only a board on the wall line: a dark board
      // chosen over siding all along, or out on an overhang, stays dark.
      let eaveWears = [], under = [];
      if (kind === 'eave' && fasciaWears && wearsUnderEave) {
        const wa = { x: a.x + inward.x * overHere, z: a.z + inward.z * overHere };
        const wb = { x: b.x + inward.x * overHere, z: b.z + inward.z * overHere };
        under = wearsUnderEave(wa, wb, base);
        // (Only a board standing on the wall line, no soffit: a board out
        // on an overhang is a fascia whatever the walls in under it wear.)
        if (overHere < FASCIA_THICK_FT + 0.02 && under.some(w => w.id === fasciaWears)) {
          eaveWears = under.filter(w => w.id !== fasciaWears && !under.some(o => o.id === fasciaWears && o.t0 < w.t1 - 1e-6 && o.t1 > w.t0 + 1e-6))
            .map(w => ({ ...w,
              outFt: (Number(WTs.finishById(w.id).thicknessIn) || 0) / 12 + FASCIA_PROUD_FT,
              textured: WTs.finishTextureOn ? WTs.finishTextureOn(w.id) : true }));
        }
      }
      // ── THE ROOFING'S LIP AND THE DRIP EDGE (jb, 2 Dec 2026) ─────────────
      // The roof surface carried on out past the board, in its own plane
      // (level over a board stood out in a wall finish, so the board's face
      // meets it), to the drip edge and half an inch past.
      // How far this edge's outer line runs on past its end (feet per foot
      // out; less than nothing at an inside corner) to meet the neighbour's
      // on a mitre, or null where the neighbour has no board of its own.
      const mitreAt = end => {
        const kk = ((end === 0 ? i - 1 : i + 1) + n) % n;
        const nk = edges[kk] || 'eave';
        if (nk !== 'eave' && nk !== 'gable') return null;
        const na = pts[kk], nb = pts[(kk + 1) % n];
        const nl = Math.hypot(nb.x - na.x, nb.z - na.z);
        if (!(nl > 1e-6)) return null;
        const nd = { x: (nb.x - na.x) / nl, z: (nb.z - na.z) / nl };
        const nin = { x: -nd.z * sign, z: nd.x * sign };
        const d = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
        // The two outer lines a foot out, c - inward + d s and c - nin + nd u.
        const rx = inward.x - nin.x, rz = inward.z - nin.z;
        const den = d.x * -nd.z - d.z * -nd.x;
        if (Math.abs(den) < 1e-6) return null;
        const sAlong = (rx * -nd.z - rz * -nd.x) / den;
        const m = end === 0 ? -sAlong : sAlong;
        return Math.max(-4, Math.min(4, m));
      };
      // `standFt`: how far the board's face stands out past the roof's edge
      // (the most of any piece of it).
      const roofingLip = (run, freeCorner, standFt) => {
        let st = run.map(s => ({ t: s.t, y: s.top }));
        st = st.filter((s, k) => {
          if (k === 0 || k === st.length - 1) return true;
          const p = st[k - 1], q = st[k + 1];
          const ux = (s.t - p.t) * len, uy = s.y - p.y, vx = (q.t - s.t) * len, vy = q.y - s.y;
          return Math.abs(ux * vy - uy * vx) > 1e-6 * Math.max(1, Math.hypot(ux, uy) * Math.hypot(vx, vy));
        });
        const k1 = st.length - 1;
        if (k1 < 1) return null;
        // How fast the roof falls going out across the edge at each station
        // (an eave its pitch, a rake nothing), read a few inches in.
        const fall = st.map(s => {
          const tt = Math.min(1 - 1e-3, Math.max(1e-3, s.t));
          const q = { x: a.x + (b.x - a.x) * tt + inward.x * 0.25, z: a.z + (b.z - a.z) * tt + inward.z * 0.25 };
          const rise = G.roofRiseAt(roof, q, list);
          return rise != null && Number.isFinite(rise) ? Math.max(0, (eave + rise - s.y) / 0.25) : 0;
        });
        // And going on past each end along the edge (a rake's foot falls).
        const fallLo = (st[1].y - st[0].y) / Math.max(1e-9, (st[1].t - st[0].t) * len);
        const fallHi = (st[k1 - 1].y - st[k1].y) / Math.max(1e-9, (st[k1].t - st[k1 - 1].t) * len);
        const m0 = Math.abs(st[0].t) < 1e-6 && freeCorner(a) ? mitreAt(0) : null;
        const m1 = Math.abs(st[k1].t - 1) < 1e-6 && freeCorner(b) ? mitreAt(1) : null;
        const outFt = standFt + DRIP_OUT_FT + SHINGLE_PAST_FT;
        // Station k, d feet out past the edge (on along the edge at a mitred end).
        const P = (k, d, dy = 0) => {
          const m = k === 0 ? m0 : k === k1 ? m1 : null;
          const e = m != null ? m * d : 0;
          const t = st[k].t + (k === 0 ? -e : k === k1 ? e : 0) / len;
          const f = k === 0 ? fallLo : fallHi;
          const y = st[k].y - (e > 0 ? f * Math.max(0, e - standFt) : 0) - fall[k] * Math.max(0, d - standFt);
          return at(t, y + dy, -d);
        };
        const faces = [];
        const ds = standFt > 1e-4 ? [0, standFt, outFt] : [0, outFt];
        for (let r = 0; r + 1 < ds.length; r += 1) {
          const last = r + 2 === ds.length;
          for (let k = 0; k < k1; k += 1) {
            faces.push({ pts: [P(k, ds[r]), P(k + 1, ds[r]), P(k + 1, ds[r + 1]), P(k, ds[r + 1])],
              kind: 'roof', colour: roofRgb(roof), roofId: String(roof.id), twoSided: true, lip: true, seams: [true, k + 1 < k1, !last, k > 0] });
          }
        }
        // The shingles' own edge, turned down at the lip.
        for (let k = 0; k < k1; k += 1) {
          faces.push({ pts: [P(k, outFt), P(k + 1, outFt), P(k + 1, outFt, -SHINGLE_EDGE_FT), P(k, outFt, -SHINGLE_EDGE_FT)],
            kind: 'roof', colour: roofRgb(roof), roofId: String(roof.id), twoSided: true, lip: true, seams: [true, k + 1 < k1, false, k > 0] });
        }
        // The drip edge: its face 1/4" off the board's, down 2" over it,
        // its top tucked 3/8" under the shingles (so its edge is never inked
        // through them). A slab with no top (under the shingles) and no back
        // (on the board's face).
        const dOut = standFt + DRIP_OUT_FT;
        const drop = Math.min(DRIP_DROP_FT, fasciaFt * 0.6);
        const tops = st.map((_, k) => P(k, dOut, -0.03));
        const front = [...tops, ...tops.slice().reverse().map(p => ({ ...p, y: p.y - drop }))];
        const drip = [];
        slab(front, inward, DRIP_OUT_FT, 'fascia', fasciaColour, drip);
        drip.forEach(f => {
          const nn = normalOf(f.pts);
          if (nn.y > 0.2 || nn.x * inward.x + nn.z * inward.z > 0.9) return;
          f.drip = true;
          faces.push(f);
        });
        // The roof's own edge is now inside the roofing: not inked.
        const tt = v => ((v.x - a.x) * (b.x - a.x) + (v.z - a.z) * (b.z - a.z)) / (len * len);
        const off = v => Math.abs((v.x - a.x) * (b.z - a.z) - (v.z - a.z) * (b.x - a.x)) / len;
        sheets.forEach(f => f.pts.forEach((p, j) => {
          const q = f.pts[(j + 1) % f.pts.length];
          if (!(off(p) < 0.01 && off(q) < 0.01)) return;
          if (Math.min(tt(p), tt(q)) < st[0].t - 1e-3 || Math.max(tt(p), tt(q)) > st[k1].t + 1e-3) return;
          if (!f.seams) f.seams = f.pts.map(() => false);
          f.seams[j] = true;
        }));
        return faces;
      };
      // The fascia board: the surface along the edge, hung down by its depth.
      // No board (nor its soffit and drip edge) on an edge up against a wall.
      const boardAgainstWall = !!(againstWall && againstWall(a, b, inward, eave - fasciaFt - 1, eave + 1,
        kind === 'gable' && !!(G.roofGableOpen && G.roofGableOpen(roof, i))));
      surfaceAlong(roof, list, eave, a, b, inward, G, null, alsoLists).forEach(whole => {
        if (boardAgainstWall) return;
        // The board shows wherever its top stands above the other roof, and
        // ends there with a plumb cut, full depth, its foot tucked behind
        // the other roof (jb, 28 Nov 2026: "should be cut VERT at the lower
        // roof peak"), not sliced along the other roof's slope.
        const st = whole.map(s => ({ t: s.t, top: s.y, foot: Math.max(s.y - fasciaFt, otherTopAt(a, b, s.t, 0, s.y, kind === 'eave')) }));
        // A GABLE EDGE IS TWO RAKES (jb, 7 Dec 2026: pick one rake board in
        // 3D, BOTH RAKES a chip). Its board is made in two at the peak (the
        // highest station): `a` climbing from the edge's start, `b` falling
        // to its end, each its own piece with its own look (edgeTrim). A
        // rake with no peak in between (a shed's side) is all one side.
        let tPeak = null;
        if (kind === 'gable' && st.length > 1) {
          let top = -Infinity;
          st.forEach(s2 => { if (s2.top > top + 1e-6) { top = s2.top; tPeak = s2.t; } });
        }
        const sideOfRun = (lo, hi) => (tPeak == null ? null : hi <= tPeak + 1e-6 ? 'a' : 'b');
        const halves = run => {
          if (tPeak == null || !(tPeak > run[0].t + 1e-6 && tPeak < run[run.length - 1].t - 1e-6)) return [run];
          return [run.filter(s2 => s2.t <= tPeak + 1e-9), run.filter(s2 => s2.t >= tPeak - 1e-9)];
        };
        openPieces(st).flatMap(halves).forEach(run => {
          if (run.length < 2) return;
          const side = sideOfRun(run[0].t, run[run.length - 1].t);
          useLook(i, side);
          const tagFrom = out.length;
          const board = boxedReturn(run.map(s => ({ t: s.t, top: s.top, foot: s.top - fasciaFt })));
          const n0 = out.length;
          // A board stood out runs on as far again at a corner of the
          // roof, so two boards stood out still close the corner.
          // (t runs 0 to 1 along the edge.)
          // Not where the corner is in under another roof (a porch's eave
          // board butting the house's gable): nothing stands out there.
          const freeCorner = p => !others.some(o => {
            const ring = o.roof && o.roof.points;
            if (!Array.isArray(ring) || ring.length < 3 || !G.pointInLoop) return false;
            return [[0, 0], [0.02, 0], [-0.02, 0], [0, 0.02], [0, -0.02]]
              .some(([dx, dz]) => G.pointInLoop({ x: p.x + dx, z: p.z + dz }, ring));
          });
          const runA = fasciaSkinFt > 0 && freeCorner(a), runB = fasciaSkinFt > 0 && freeCorner(b);
          // The board in pieces where it passes over a wall in another
          // finish (eaveWears, below): each piece its own slab.
          const pieces = [];
          let from = board[0].t;
          eaveWears.forEach(w => {
            const lo = Math.max(from, w.t0), hi = Math.min(board[board.length - 1].t, w.t1);
            if (!(hi - lo > 1e-6)) return;
            if (lo > from + 1e-6) pieces.push({ lo: from, hi: lo, wear: null });
            pieces.push({ lo, hi, wear: w });
            from = hi;
          });
          if (board[board.length - 1].t > from + 1e-6) pieces.push({ lo: from, hi: board[board.length - 1].t, wear: null });
          pieces.forEach(piece => {
            const part = pieces.length > 1 ? clipStations(board, piece.lo, piece.hi) : board;
            if (part.length < 2) return;
            const m0 = out.length;
            const outFt = piece.wear ? piece.wear.outFt : fasciaSkinFt;
            const runOn = q => (runA && q.t < 1e-9 ? { ...q, t: q.t - outFt / len }
              : runB && q.t > 1 - 1e-9 ? { ...q, t: q.t + outFt / len } : q);
            slab(tidyRing(ringOf(part), len).map(runOn).map(q => at(q.t, q.y)).map(p => ({ x: p.x - inward.x * outFt, y: p.y, z: p.z - inward.z * outFt })),
              inward, FASCIA_THICK_FT + outFt, 'fascia', piece.wear ? piece.wear.colour : fasciaColour, out);
            // Under the roofing's lip the board's top is never seen; left
            // in, it lay in the roof's own plane up a rake and came through
            // the shingles in a ragged white strip.
            if (!PRINT) {
              for (let k = out.length - 1; k >= m0; k -= 1) {
                if (normalOf(out[k].pts).y > 0.2) out.splice(k, 1);
              }
            }
            // STANDING ON THE WALL (no overhang, walls right under it all
            // along), the board's underside is only a sliver the hair it
            // stands proud of the wall's skin, which runs on up behind the
            // board. Looking up at it, the sliver and its edges came
            // through as a dotted line along the board's foot: it is left
            // out, and the skin behind shows there.
            const covered = (lo, hi) => {
              let reach = lo;
              under.forEach(w => { if (w.t0 <= reach + 1e-4 && w.t1 > reach) reach = w.t1; });
              return reach >= hi - 1e-4;
            };
            if (outFt > 0 && overHere < FASCIA_THICK_FT + 0.02 && covered(piece.lo, piece.hi)) {
              for (let k = out.length - 1; k >= m0; k -= 1) {
                if (normalOf(out[k].pts).y < -0.99) out.splice(k, 1);
              }
            }
            if (!piece.wear) { wearFasciaFinish(out, m0); return; }
            // Over the other wall the board wears that wall's finish, its
            // pattern run from the wall's own start, so the wall carries on
            // up its face (the siding's courses run on up to the roof).
            for (let k = m0; k < out.length; k += 1) {
              const f = out[k];
              f.finish = piece.wear.id;
              if (piece.wear.textured && Math.abs(normalOf(f.pts).y) <= 0.7) f.tex = piece.wear.tex;
            }
          });
          if (!PRINT) {
            const standFt = Math.max(fasciaSkinFt, ...eaveWears.map(w => w.outFt));
            const lip = roofingLip(run, freeCorner, standFt);
            if (lip) {
              // The drip edge in the fascia's own material: one with the board.
              wearFasciaFinish(lip.filter(f => f.drip), 0);
              out.push(...lip);
              counts.dripEdges = (counts.dripEdges || 0) + 1;
            }
          }
          counts.fascia = (counts.fascia || 0) + 1;
          soffitUnder(run);
          // Which board each face is, for the 3D EXT FINISH (one piece per
          // board) and SAVE TO DRAWING (roof.edgeTrim).
          // (`fascia` / `soffit`: the materials it was built in; `stex`: how
          // a soffit would be textured, should it be given a textured one.)
          const trimRef = { roofId: String(roof.id), edge: i, side, kind, fascia: fasciaId, soffit: soffitId,
            out: { x: 0 - inward.x, z: 0 - inward.z }, dir: { x: (b.x - a.x) / len + 0, z: (b.z - a.z) / len + 0 } };
          for (let k = tagFrom; k < out.length; k += 1) {
            const f = out[k];
            if (f.kind !== 'fascia' && f.kind !== 'soffit') continue;
            f.trimRef = trimRef;
            if (f.kind === 'soffit') {
              f.stex = f.tex || soffitTex;
              if (soffitFollows) f.soffitFollows = true;
            }
          }
        });
        useLook(i, null);
      });
      // AN EAVE WALL/BEAM (jb, 4 Dec 2026: "i want the gable to go all 3
      // edges (even flat one"): an eave edge with its wall switched on stands
      // one as a gable edge does, at its own set back from the roof edge.
      const eaveWall = kind === 'eave' && !!(G.roofEaveWallOn && G.roofEaveWallOn(roof, i));
      if (kind !== 'gable' && !eaveWall) continue;
      // GABLE WALL OFF (jb, 30 Nov 2026): an open side, the rake board only.
      if (!eaveWall && G.roofGableOpen && G.roofGableOpen(roof, i)) continue;
      // The gable wall: on the wall line (the edge in by its overhang), from
      // the plate the roof bears on up to the underside of the roof.
      const over = eaveWall ? G.roofEaveWallBackFt(roof, i)
        : Array.isArray(roof.edgeOverhang) && Number.isFinite(Number(roof.edgeOverhang[i]))
          ? Number(roof.edgeOverhang[i]) : Number(roof.overhang) || 0;
      const wa = { x: a.x + inward.x * over, z: a.z + inward.z * over };
      const wb = { x: b.x + inward.x * over, z: b.z + inward.z * over };
      const wat = (t, y) => ({ x: wa.x + (wb.x - wa.x) * t, y, z: wa.z + (wb.z - wa.z) * t });
      // A GABLE WALL PIECE'S OWN BOTTOM AND THICKNESS (jb, 4 Dec 2026):
      // from MAIN FL 0'-0" (the elevations' datum, the mesh's y) where one is
      // set, else from the plate or a lower roof as before.
      const ownBottom = G.roofGableBottomFt ? G.roofGableBottomFt(roof, i) : null;
      const gThick = G.roofGableThickFt ? G.roofGableThickFt(roof, i) : GABLE_THICK_FT;
      // The foot follows a lower roof running into this gable, an inch under
      // its sheathing, and the wall stops where that roof is as high as this.
      surfaceAlong(roof, list, eave, wa, wb, inward, G, null, alsoLists).forEach(whole => {
        // An inch under the roof, so its top never shares a plane with the
        // roof sheathing (the two would flicker through each other).
        // jb, 29 Nov 2026: "the back fascia looks like it is 2 colors, the
        // darker color coming through in diag lines". With no (or less than
        // a board's thickness of) rake overhang the gable stands in the
        // fascia's own face, and the two painted in one spot came out in
        // stripes. There the gable stops at the fascia's foot, as the
        // elevation draws it: the board covers the top of the gable.
        // (PRINT MODEL keeps the old top: its pieces are welded into one
        // solid, where the overlap ties the gable to the roof.)
        const underBoard = !PRINT && over < FASCIA_THICK_FT + 0.01;
        const topOf = s => (underBoard ? s.y - fasciaFt : s.y - 1 / 12);
        const st0 = whole.map(s => ({ t: s.t, top: topOf(s), foot: ownBottom != null ? ownBottom : Math.max(base, otherTopAt(wa, wb, s.t, 1 / 12, s.y)) }));
        // Stopped at the eaves' wall lines where their soffits close under
        // (see the corner above): no end of it out at the eave board's face.
        // Where an eave has no soffit (no overhang past its board), the
        // board stands at the wall line: the gable stops just behind its back,
        // so its end never lies in the board's face (the porch's gable showed
        // there as a little square).
        const inBoard = (k, end) => (isEave(k) && !soffitAt(k) && !PRINT && outsideAt(end) ? (FASCIA_THICK_FT + SOFFIT_TUCK_FT) / len : 0);
        // AN EAVE WALL/BEAM MEETS ITS GABLES ON THEIR WALL LINES (jb, 4 Dec
        // 2026, TIMBER's porch: "the gables and fascias are looking funny in
        // 3D"). The eave wall ran on to the roof's corners through the
        // gables' overhang and the gables ran on past it to the fascia, so
        // each stuck out past the other's face in a step. As the elevations
        // draw them, each now ends at the other's outside face: one square
        // corner.
        const meetLo = eaveWallMeet(i, i - 1, wa, wb), meetHi = eaveWallMeet(i, i + 1, wa, wb);
        const st = clipStations(st0, meetLo != null ? meetLo : boxLo ? tLo : inBoard(i - 1, 0),
          meetHi != null ? meetHi : boxHi ? tHi : 1 - inBoard(i + 1, 1));
        openPieces(st).forEach(run => {
          if (!run.some(s => s.top > s.foot + 0.6)) return;   // nothing to fill under a near-flat run
          const ring = tidyRing(ringOf(run), len).map(q => wat(q.t, q.y));
          const wear = gableWear
            ? gableWear(wat((run[0].t + run[run.length - 1].t) / 2, base), wa, wb, base, roof) : null;
          if (!wear) slab(ring, inward, gThick, 'gable', COLOURS.gable, out);
          else {
            // Split at the top of the heel band: the rectangle is the wall
            // under it, climbed to the band's top (heelTopFor), so only the
            // triangle is the gable's.
            // (A gable standing out past the wall below keeps its rectangle,
            // in the band's finish: no wall below climbs into it there.)
            const [lo, hi] = splitAtY(ring, wear.cut);
            [...(wear.away || ownBottom != null ? [[lo, wear.low]] : []), [hi, wear.high]].forEach(([poly, w]) => {
              if (poly.length < 3) return;
              const n0 = out.length;
              // ITS FACE IN THE WALL'S SKIN (jb, 2 Dec 2026, TIMBER's entry:
              // "the line between the back gable and wall showing"). The
              // wall's finish stands its thickness proud of the wall line
              // (finishSkin); the gable stood on the bare line, half an inch
              // behind, so the skin's top edge drew a line across the face.
              // The gable stands out by its finish's thickness too: one plane
              // with the wall under it, and blendSeams joins them where the
              // finish runs on.
              const skin = !PRINT && w.id && WTs && WTs.finishById && WTs.finishById(w.id).id === w.id
                ? (Number(WTs.finishById(w.id).thicknessIn) || 0) / 12 : 0;
              const face = skin > 0 ? poly.map(q => ({ x: q.x - inward.x * skin, y: q.y, z: q.z - inward.z * skin })) : poly;
              slab(face, inward, gThick + skin, 'gable', w.colour, out);
              // jb, 29 Nov 2026: "can we add the HATCH pattern for the cedar
              // shake" -- the gable wears its finish's texture (shake,
              // siding...) on its faces, not a flat colour.
              const WTt = window.DraftWallTypes;
              const textured = wear.tex && w.id && w.id !== 'pfm'
                && (WTt && WTt.finishTextureOn ? WTt.finishTextureOn(w.id) : true);
              for (let k = n0; k < out.length; k += 1) {
                out[k].wears = w.id;
                if (w.no) out[k].finishNo = w.no;
                // Its wall and area (SAVE TO DRAWING, ext-finish.js).
                out[k].gableRef = { id: wear.wallId, part: w.part };
                out[k].area = w.area;
                  const nn = normalOf(out[k].pts);
                if (Math.abs(nn.x * inward.x + nn.z * inward.z) < 0.7) continue;
                if (wear.panel) out[k].panelFrame = wear.panel;
                if (!textured) continue;
                out[k].finish = w.id;
                out[k].tex = wear.tex;
              }
            });
          }
          counts.gables = (counts.gables || 0) + 1;
        });
      });
      // ── A SOFFIT UNDER A GABLE WALL STANDING OUT PAST THE WALL BELOW ────
      //
      // jb, 1 Dec 2026: "under the 'gable walls' for the 2nd floor roof that
      // covers entry ... add the soffit for 3D". Dragged out on the ROOF
      // plan, the gable stands on nothing, and from below one looked up past
      // its foot into the underside of the roof. Closed here as a builder
      // closes it: level at the gable's foot (the plate), from the gable's
      // outside face back to the wall below, in the roof's own soffit
      // material. A hair under the plate, so it runs inside the walls it
      // meets rather than in the plane of their tops.
      if (PRINT || !gableSoffits) continue;
      gableSoffits(roof, i).forEach(span => {
        const y = span.base - SOFFIT_TUCK_FT;
        const p = (s, off) => ({ x: span.wa.x + span.dir.x * s + span.inward.x * off, y, z: span.wa.z + span.dir.z * s + span.inward.z * off });
        out.push({ pts: [p(span.lo, 0), p(span.hi, 0), p(span.hi, span.off), p(span.lo, span.off)],
          kind: 'soffit', colour: soffitColour, twoSided: true, gableSoffit: true,
          trimRef: { roofId: String(roof.id), edge: i, side: null, kind: 'gableSoffit', soffit: soffitId, out: { x: 0 - span.inward.x, z: 0 - span.inward.z } }, stex: { ...soffitTex, ay: span.inward }, ...(soffitFollows ? { soffitFollows: true } : {}),
          ...(soffitFinish ? { finish: soffitFinish, tex: { ...soffitTex, ay: span.inward } } : {}) });
        counts.soffits = (counts.soffits || 0) + 1;
      });
    }
    // The canopy's ceiling (build: canopyOf), level a hair under the plate,
    // facing down, in the roof's soffit material, strips running out from
    // the house along the first eave.
    if (canopy && canopy.length) {
      useLook(null, null);
      const k = Math.max(0, edges.findIndex(e => (e || 'eave') === 'eave'));
      const ea = pts[k], eb = pts[(k + 1) % n];
      const el = Math.hypot(eb.x - ea.x, eb.z - ea.z) || 1;
      const ax = { x: (eb.x - ea.x) / el, z: (eb.z - ea.z) / el };
      const tex = { ax, ox: ea.x, oz: ea.z, ay: { x: -ax.z * sign, z: ax.x * sign } };
      // Its height: the roof's SOFFIT (feet from the foot of its lowest eave
      // board), 0 unless set; at the plate only where the roof has no eave.
      // jb, 5 Dec 2026: "bottom of fascia (as starting point default)": with
      // no SOFFIT set the ceiling stands at the fascia's foot too (0").
      let ceilY = base - SOFFIT_TUCK_FT;
      {
        let foot = Infinity;
        for (let k = 0; k < n; k += 1) {
          if ((edges[k] || 'eave') !== 'eave') continue;
          const p = pts[k], q = pts[(k + 1) % n];
          const l = Math.hypot(q.x - p.x, q.z - p.z);
          if (!(l > 1e-6)) continue;
          const inw = { x: -(q.z - p.z) / l * sign, z: (q.x - p.x) / l * sign };
          const rise = G.roofRiseAt(roof, { x: (p.x + q.x) / 2 + inw.x * 0.02, z: (p.z + q.z) / 2 + inw.z * 0.02 }, list);
          if (rise != null && Number.isFinite(rise)) foot = Math.min(foot, eave + rise - fasciaFt);
        }
        // Unset: the fascia's foot, or the plate where the board's foot is
        // above it (a steep roof's gable ends stand down to the plate).
        if (Number.isFinite(foot)) {
          ceilY = soffitLift != null ? foot + soffitLift - SOFFIT_TUCK_FT : Math.min(base, foot) - SOFFIT_TUCK_FT;
        }
      }
      canopy.forEach(t => {
        out.push({ ...flatFace(t, ceilY, false, 'soffit', soffitColour), twoSided: true, canopySoffit: true,
          trimRef: { roofId: String(roof.id), edge: null, side: null, kind: 'canopy', soffit: soffitId }, stex: tex,
          ...(soffitFinish ? { finish: soffitFinish, tex } : {}) });
      });
      counts.soffits = (counts.soffits || 0) + 1;
    }
  }

  function boundsOf(faces) {
    const lo = { x: Infinity, y: Infinity, z: Infinity }, hi = { x: -Infinity, y: -Infinity, z: -Infinity };
    faces.forEach(f => f.pts.forEach(p => {
      ['x', 'y', 'z'].forEach(k => { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; });
    }));
    if (!faces.length) return { lo: { x: -10, y: 0, z: -10 }, hi: { x: 10, y: 10, z: 10 } };
    return { lo, hi };
  }

  // ── NORMALS AND TRIANGLES (shared by both painters and the exporters) ──
  // Newell's normal: robust for any planar polygon, convex or not.
  function normalOf(pts) {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      nx += (p.y - q.y) * (p.z + q.z);
      ny += (p.z - q.z) * (p.x + q.x);
      nz += (p.x - q.x) * (p.y + q.y);
    }
    const len = Math.hypot(nx, ny, nz) || 1;
    return { x: nx / len, y: ny / len, z: nz / len };
  }

  // Ear clipping on the polygon's dominant plane. Returns index triples in
  // the polygon's own winding, so a triangle keeps the face's normal.
  function triangulate(pts) {
    const n = pts.length;
    if (n < 3) return [];
    if (n === 3) return [[0, 1, 2]];
    const nm = normalOf(pts);
    const ax = Math.abs(nm.x), ay = Math.abs(nm.y), az = Math.abs(nm.z);
    // Drop the dominant axis; keep the 2D winding the same sign as the normal.
    const to2 = ax >= ay && ax >= az ? (p => [p.y, p.z]) : ay >= az ? (p => [p.z, p.x]) : (p => [p.x, p.y]);
    const flat = pts.map(to2);
    const area = flat.reduce((s, p, i) => { const q = flat[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
    const ccw = area > 0;
    const idx = [];
    for (let i = 0; i < n; i += 1) idx.push(i);
    const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    // A corner of the ring inside the ear, or ON its edge, keeps it from
    // being cut (jb, 3 Dec 2026: "the slabs in the basement overlap at the
    // interior corners creating webs"): an inside corner lying exactly on
    // the ear's long side (PHASE2's basement slab, corner (-331, -58) on
    // the line from (-331, 11) to (-331, -94)) was let through, and the ear
    // spread a sheet of slab across the notch outside the outline. A corner
    // sitting on one of the ear's own corners (a doubled point) does not
    // count. `loose` is the old strict test, the fallback for a ring too
    // bent to cut the careful way.
    const same = (p, q) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;
    const inside = (p, a, b, c, loose) => {
      if (same(p, a) || same(p, b) || same(p, c)) return false;
      const d1 = cross(a, b, p), d2 = cross(b, c, p), d3 = cross(c, a, p);
      const e = loose ? 1e-12 : -1e-12;
      return ccw ? d1 > e && d2 > e && d3 > e : d1 < -e && d2 < -e && d3 < -e;
    };
    const tris = [];
    let guard = n * n;
    while (idx.length > 3 && guard-- > 0) {
      let clipped = false;
      for (const loose of [false, true]) {
        for (let k = 0; k < idx.length; k += 1) {
          const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length];
          const a = flat[i0], b = flat[i1], c = flat[i2];
          const turn = cross(a, b, c);
          if (ccw ? turn <= 1e-12 : turn >= -1e-12) continue;
          if (idx.some(j => j !== i0 && j !== i1 && j !== i2 && inside(flat[j], a, b, c, loose))) continue;
          tris.push([i0, i1, i2]);
          idx.splice(k, 1);
          clipped = true;
          break;
        }
        if (clipped) break;
      }
      if (!clipped) break;   // degenerate: fan the rest rather than lose it
    }
    if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
    else for (let k = 1; k + 1 < idx.length; k += 1) tris.push([idx[0], idx[k], idx[k + 1]]);
    return tris;
  }

  // How much of the glass's colour covers what is behind it (both painters).
  const GLASS_SHOW = 0.6;
  // How much of the reflected sky and trees (glass-reflection.js) the glass
  // takes on: jb, "we shouldn't really notice it too much / won't draw
  // attentions unless you look carefully".
  const GLASS_REFLECT = 0.45;
  // Each pane learns which way along the wall the reflected scene runs and
  // where grade is, so the painters can read glass-reflection.js in feet.
  function markReflections(faces, grade) {
    faces.forEach(f => {
      if (f.kind !== 'glass' || f.pts.length < 2) return;
      let best = null;
      f.pts.forEach((p, i) => {
        const q = f.pts[(i + 1) % f.pts.length];
        const dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz);
        if (!best || len > best.len) best = { len, dx, dz };
      });
      if (!best || best.len < 1e-6) return;
      // Pointed the same way for both senses of a wall, so the scene runs
      // on from one window to the next.
      let ax = { x: best.dx / best.len, z: best.dz / best.len };
      if (ax.x < -1e-9 || (Math.abs(ax.x) < 1e-9 && ax.z < 0)) ax = { x: -ax.x, z: -ax.z };
      f.refl = { ax, grade };
    });
  }
  window.DraftHouseMesh = Object.freeze({ VENTED_SOFFIT, build, buildAlone, dirtCaps, sceneRim, DIRT_FT, normalOf, triangulate, COLOURS, GLASS_SHOW, GLASS_REFLECT, wallFootprint, wallFrame, fasciaStandOutFt });
})();
