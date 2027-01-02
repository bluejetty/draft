// FINISH TEXTURES IN 3D (jb, 27 Nov 2026) -- step 3 of the finish thickness job.
//
// jb: *"maybe also have TEXTURES on the shapes for 3D like the brick joints
// and siding [laps] etc"*, and asked *"you think you'll have bricks with
// lines in it?"* -- yes. Each finish's surface is shaded from the SAME
// numbers the elevation hatch uses (wall-types.js params, as the house has
// them: brick long / high / joint, siding exposure, board and batten,
// shake exposure, stone sizes), so the 3D brick is the elevation's brick.
//
// ONE FUNCTION, TWO PAINTERS. `shadeAt(finish, s, y, ftPerPx)` answers how
// much light a point on the surface keeps (1 = the finish's own colour,
// less in a joint or under a lap) for a point `s` feet along the wall and `y`
// feet up. The plain painter (jb's PC, no WebGL) asks it per pixel; the WebGL
// painter paints it once into a tile (`tileCanvas`) and repeats the tile.
//
// PAINTED, NOT MODELLED: a brick is not its own 3D piece -- a house of
// separate bricks would be a million faces, too heavy to turn and to export.
//
// AND IT FADES WITH DISTANCE, the way the 2D hatch drops a pattern closer
// than three pixels: `ftPerPx` is how many feet one pixel covers there, and
// a joint narrower than a pixel is drawn as the share of the pixel it
// covers, a pattern finer than a few pixels not at all -- otherwise a far
// wall shimmers with moire instead of reading as brick.
(function () {
  'use strict';
  if (window.DraftFinishTexture) return;

  const hash2 = (a, b) => {
    let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const mod = (v, m) => ((v % m) + m) % m;
  const wrapI = (i, n) => (n ? mod(i, n) : i);
  const param = (finish, key, fallback) => {
    const p = (finish.params || []).find(q => q.key === key);
    return (p ? p.in : fallback) / 12;
  };
  // How much of a pixel a line of half width `hw` covers at distance `d`
  // from its centre line, with a pixel `px` wide.
  // ── ONE PANEL JOINT, ACROSS IT ────────────────────────────────────────
  // How much light is left at v (feet along the wall, or up it when `level`)
  // from the nearest joint of the layout. A GAP: dark in the recess with the
  // shade the user picked, darkest under its top edge (a level joint) or
  // beside its left edge (an upright one), where the panel's own edge shades
  // it. A BATTEN: its two edges inked and the shadow it throws on the panel
  // below it (level) or to its right (upright).
  const panelJointFt = finish => (finish.joint === 'batten' ? param(finish, 'battenIn', 3.5) : param(finish, 'gapIn', 0.5));
  function panelAcross(finish, L, v, px, level) {
    const list = level ? L.ys : L.xs;
    if (!list || !list.length) return 1;
    const half = panelJointFt(finish) / 2;
    const shade = Number.isFinite(L.shade) ? L.shade : 0.6;
    const reach = half + 0.07 + px;
    let q = 1;
    for (let i = 0; i < list.length; i += 1) {
      const d = v - list[i];
      const a = Math.abs(d);
      if (a > reach) continue;
      let r;
      if (finish.joint === 'batten') {
        const edge = cover(a - half, 0.01, px);
        const away = level ? -d : d;           // the side the shadow falls on
        const cast = away > half && away < half + 0.06 ? 0.2 : 0;
        r = (1 - 0.45 * edge) * (1 - cast);
      } else {
        const inGap = cover(a, half, px);
        if (inGap <= 0) continue;
        const t = Math.max(0, Math.min(1, (level ? half - d : d + half) / (2 * half || 1)));
        r = 1 - shade * (1 - 0.35 * t) * inGap;
      }
      if (r < q) q = r;
    }
    return q;
  }
  // A panel with no wall layout to go by: the widest panel, from s = 0.
  const panelGrid = (finish, s) => {
    const W = param(finish, 'panelIn', 48);
    const k = Math.floor(s / W);
    return { xs: [k * W, (k + 1) * W], ys: [], shade: 0.6 };
  };
  // ── A PANEL FINISH ON ONE WALL PIECE (jb, 6 Dec 2026) ──────────────────
  // The row as the house has it, plus the joints of the face's own piece
  // (house-mesh panelFrame: its corners, sill, ceiling line, top and its
  // panelLayout -- or `set`, a customer's own rows / shift / gap shade from
  // EXT FINISH): { ...row, layout: { xs, ys, shade, s0, s1, y0, y1 } }.
  // One object per piece and look, kept, so both painters and the WebGL
  // tile cache see the same thing every frame.
  const panelMemo = new Map();
  function panelOf(finish, frame, set) {
    const WT = window.DraftWallTypes;
    if (!finish || finish.pattern !== 'panel' || !frame || !WT || !WT.panelLayout) return finish;
    const own = set || frame.set || null;
    const key = `${finish.id}|${JSON.stringify(finish.params)}|${frame.sa}|${frame.sb}|${frame.sill}|${frame.plate}|${frame.head}|${JSON.stringify(own)}`;
    let hit = panelMemo.get(key);
    if (!hit) {
      const maxFt = param(finish, 'panelIn', 48);
      const lay = WT.panelLayout(frame, own, maxFt);
      hit = Object.freeze({ ...finish, layout: Object.freeze({
        xs: lay.xs, ys: lay.ys, shade: WT.panelGapShadeOf ? WT.panelGapShadeOf(own) : 0.6,
        s0: Math.min(frame.sa, frame.sb) - 1, s1: Math.max(frame.sa, frame.sb) + 1,
        y0: Math.floor(Math.min(frame.sill, frame.plate) - 2), y1: Math.max(frame.head, frame.plate) + 2,
      }) });
      if (panelMemo.size > 2000) panelMemo.clear();
      panelMemo.set(key, hit);
    }
    return hit;
  }
  // What a face wears, for a painter: its finish as the house has it, and a
  // PANEL laid out on the face's own piece.
  function finishOfFace(f) {
    const WT = window.DraftWallTypes;
    if (!f || !f.finish) return null;
    const row = typeof f.finish === 'object' ? f.finish : WT && WT.finishById ? WT.finishById(f.finish) : null;
    if (row && row.pattern === 'panel' && f.panelFrame) return panelOf(row, f.panelFrame, f.panelSet || null);
    return row;
  }
  const cover = (d, hw, px) => {
    const p = Math.max(px, 1e-6);
    const c = Math.min(1, Math.max(0, (hw + p / 2 - Math.abs(d)) / p));
    return c * Math.min(1, (2 * hw) / p);
  };
  // A pattern repeating every `period` feet fades out below a few pixels.
  const fadeFor = (period, px) => Math.min(1, Math.max(0, (period / Math.max(px, 1e-6) - 2.5) / 2.5));
  const ink = (m, fade) => 1 - (1 - m) * fade;

  // A running-bond grid: brick, ashlar. Returns { cov, tone }.
  const bond = (s, y, long, high, joint, offsetOf, wrap, px, pxY = px) => {
    const row = Math.floor(y / high);
    const yy = y - row * high;
    const dy = Math.min(Math.abs(yy - joint / 2), Math.abs(yy - high - joint / 2));
    const off = offsetOf(wrapI(row, wrap && wrap.rows)) * long;
    const sx = s + off;
    const k = Math.floor(sx / long);
    const xx = sx - k * long;
    const dx = Math.min(Math.abs(xx - joint / 2), Math.abs(xx - long - joint / 2));
    const cov = Math.max(cover(dy, joint / 2, pxY), cover(dx, joint / 2, px));
    const tone = hash2(wrapI(k, wrap && wrap.cols), wrapI(row, wrap && wrap.rows));
    return { cov, tone };
  };

  // A random-length course: ledgestone, shake. Joints wander inside cells.
  const courses = (s, y, high, cell, joint, wrap, px, salt, pxY = px) => {
    const row = Math.floor(y / high);
    const yy = y - row * high;
    const dy = Math.min(Math.abs(yy - joint / 2), Math.abs(yy - high - joint / 2));
    const r = wrapI(row, wrap && wrap.rows);
    const sx = s + hash2(r, 7 + salt) * cell;
    const k = Math.floor(sx / cell);
    const at = i => (i + 0.5 + (hash2(r, wrapI(i, wrap && wrap.cols) + salt) - 0.5) * 0.7) * cell;
    const dx = Math.min(Math.abs(sx - at(k - 1)), Math.abs(sx - at(k)), Math.abs(sx - at(k + 1)));
    const piece = sx < at(k) ? k : k + 1;
    return { covY: cover(dy, joint / 2, pxY), covX: cover(dx, joint / 2, px), yy, row,
      tone: hash2(wrapI(piece, wrap && wrap.cols), r + 31) };
  };

  // Rubble: the nearest of a jittered grid of stone centres (Voronoi).
  const rubble = (s, y, size, joint, wrap, px) => {
    const gx = Math.floor(s / size), gy = Math.floor(y / size);
    let d1 = Infinity, d2 = Infinity, best = null;
    for (let j = -1; j <= 1; j += 1) {
      for (let i = -1; i <= 1; i += 1) {
        const cx = gx + i, cy = gy + j;
        const hx = wrapI(cx, wrap && wrap.cols), hy = wrapI(cy, wrap && wrap.rows);
        const px0 = (cx + 0.15 + 0.7 * hash2(hx, hy)) * size;
        const py0 = (cy + 0.15 + 0.7 * hash2(hy + 97, hx + 13)) * size;
        const d = Math.hypot(s - px0, y - py0);
        if (d < d1) { d2 = d1; d1 = d; best = [hx, hy]; } else if (d < d2) d2 = d;
      }
    }
    return { edge: (d2 - d1) / 2, d1, tone: best ? hash2(best[0] + 5, best[1] + 3) : 0.5 };
  };

  // `wrap` (optional) makes the hashes repeat every so many units, for a tile.
  // `ftPerPxY` (optional): feet a pixel covers UP the surface, when that
  // differs from along it (the plain painter, a wall seen at a slant); a
  // line running along the wall (a siding lap, a brick bed joint) thins and
  // fades by that one, a joint running up it by `ftPerPx`.
  function shadeAt(finish, s, y, ftPerPx, wrap, ftPerPxY) {
    if (!finish || finish.texture === false) return 1;
    const px = ftPerPx > 0 ? ftPerPx : 0;
    const pxY = ftPerPxY > 0 ? ftPerPxY : px;
    const pxM = Math.max(px, pxY);
    switch (finish.pattern) {
      case 'brick': {
        const joint = param(finish, 'jointIn', 0.375);
        const long = param(finish, 'brickLongIn', 7.625) + joint;
        const high = param(finish, 'brickHighIn', 2.25) + joint;
        const b = bond(s, y, long, high, joint, row => (row % 2) * 0.5, wrap, px, pxY);
        const fade = fadeFor(high, pxY);
        return ink((0.9 + 0.12 * b.tone) * (1 - 0.42 * b.cov), fade);
      }
      case 'ashlar': {
        const joint = param(finish, 'jointIn', 1);
        const long = param(finish, 'stoneLongIn', 16) + joint;
        const high = param(finish, 'stoneHighIn', 8) + joint;
        const b = bond(s, y, long, high, joint, row => hash2(row, 3), wrap, px, pxY);
        return ink((0.86 + 0.16 * b.tone) * (1 - 0.45 * b.cov), fadeFor(high, pxY));
      }
      case 'stacked': {
        const joint = param(finish, 'jointIn', 1) * 0.5;
        const high = param(finish, 'courseIn', 3) + joint;
        const c = courses(s, y, high, 1.1, joint, wrap, px, 0, pxY);
        const cov = Math.max(c.covY, c.covX);
        return ink((0.82 + 0.22 * c.tone) * (1 - 0.5 * cov), fadeFor(high, pxY));
      }
      case 'round':
      case 'field': {
        const joint = param(finish, 'jointIn', finish.pattern === 'field' ? 0.5 : 1);
        const size = param(finish, 'stoneIn', finish.pattern === 'field' ? 12 : 8) + joint;
        const r = rubble(s, y, size, joint, wrap, pxM);
        const cov = cover(r.edge, joint / 2, pxM);
        const dome = finish.pattern === 'round' ? 1 - 0.18 * Math.min(1, r.d1 / (size * 0.6)) : 1;
        return ink((0.82 + 0.22 * r.tone) * dome * (1 - 0.5 * cov), fadeFor(size, pxM));
      }
      case 'lines': {
        // Lap siding: each board's butt throws a thin shadow on the one under.
        const exp = param(finish, 'exposureIn', 4);
        const yy = mod(y, exp);
        const cov = cover(yy - 0.03, 0.03, pxY);
        return ink(1 - 0.38 * cov - 0.06 * (yy / exp), fadeFor(exp, pxY));
      }
      case 'batten': {
        const board = param(finish, 'boardIn', 12);
        const batten = param(finish, 'battenIn', 2);
        const xx = mod(s + board / 2, board) - board / 2;   // signed, from the nearest joint
        const edge = Math.abs(Math.abs(xx) - batten / 2);
        const cov = cover(edge, 0.012, px);
        const shade = xx > 0 && Math.abs(xx) > batten / 2 && Math.abs(xx) < batten / 2 + 0.05 ? 0.12 : 0;
        return ink(1 - 0.4 * cov - shade, fadeFor(board, px));
      }
      case 'seam': {
        // Steel siding: a thin raised seam, its shadow on one side.
        const pan = param(finish, 'panIn', 16);
        const xx = mod(s + pan / 2, pan) - pan / 2;   // signed, from the nearest seam
        const shade = xx > 0.03 && xx < 0.1 ? 0.16 : 0;
        return ink(1 - 0.42 * cover(Math.abs(xx) - 0.02, 0.02, px) - shade, fadeFor(pan, px));
      }
      case 'shake': {
        const exp = param(finish, 'exposureIn', 7);
        const c = courses(s, y, exp, 0.6, 0.025, wrap, px, 11, pxY);
        const butt = cover(c.yy - 0.03, 0.03, pxY);
        const split = c.covX * (c.yy < exp * 0.92 ? 1 : 0);
        return ink((0.88 + 0.16 * c.tone) * (1 - 0.42 * butt) * (1 - 0.35 * split), fadeFor(exp, pxY));
      }
      case 'soil': {
        // THE EARTH HATCH, as jb draws it (jb, 29 Nov 2026: "make it look
        // exactly same style as in the pdf"; his 142 MAZ section sheet, 3/16"
        // = 1'-0"): on the 45, long lines up to the right in fours, 3 1/4"
        // apart, and between each four a band 3 spaces wide of short rungs
        // the other way, also 3 1/4" apart, running line to line. Lines a
        // little darker than the brown.
        const d = 3.28 / 12;                       // line and rung spacing
        const a = (s + y) / Math.SQRT2, b = (y - s) / Math.SQRT2;
        const bm = mod(b, 6 * d);
        const toLine = Math.min(...[0, 1, 2, 3, 6].map(k => Math.abs(bm - k * d)));
        let cov = cover(toLine, 0.02, pxM);
        if (bm > 3 * d && bm < 6 * d) cov = Math.max(cov, cover(mod(a + d / 2, d) - d / 2, 0.02, pxM));
        return ink(1 - 0.45 * cov, fadeFor(d, pxM));
      }
      case 'vented': {
        // VENTED SOFFIT (jb, 29 Nov 2026: "make it look like 'vented' soffit
        // with the little cut holes ... the soffits are installed in strips
        // maybe show lines for the peices too"). `s` runs along the eave,
        // `y` across the overhang. A strip `stripIn` wide runs from the
        // fascia back to the wall; a joint line between strips, and rows of
        // little holes across each.
        const strip = param(finish, 'stripIn', 12);
        const hole = param(finish, 'holeIn', 0.25);
        const pitch = param(finish, 'holePitchIn', 1);
        const xx = mod(s, strip);
        const joint = cover(Math.min(xx, strip - xx), 0.012, px);
        // Holes on a 1" grid across the strip, clear of its edges.
        let holes = 0;
        if (xx > pitch && xx < strip - pitch) {
          const hx = mod(xx, pitch) - pitch / 2, hy = mod(y, pitch) - pitch / 2;
          holes = cover(Math.hypot(hx, hy), hole / 2, pxM);
        }
        const far = 1 - fadeFor(pitch * 2, pxM);   // too fine to see: a touch darker
        return ink(1 - 0.38 * joint, fadeFor(strip, px)) * (1 - 0.55 * holes * (1 - far)) * (1 - 0.05 * far);
      }
      case 'floortile': {
        // TILE FLOORING (jb, 30 Nov 2026: "white floor ... the 1ftx1ft
        // grid"): square tiles `tileIn` a side, grout `jointIn` wide, the
        // joints on the plan's grid lines (s and y are feet from the plan
        // tiler's corner, along and across its square side).
        const size = param(finish, 'tileIn', 12);
        const joint = param(finish, 'jointIn', 0.1875);
        const xx = mod(s, size), yy = mod(y, size);
        const cov = Math.max(cover(Math.min(xx, size - xx), joint / 2, px), cover(Math.min(yy, size - yy), joint / 2, pxY));
        return ink(1 - 0.45 * cov, fadeFor(size, pxM));
      }
      case 'hardwood': {
        // HARDWOOD STRIP FLOORING (jb, 6 Dec 2026: a suite on its own wears
        // "maple hardwood"): strips `boardIn` wide running along s, a butt
        // joint every `pieceIn` staggered row to row, each strip a shade
        // lighter or darker than its neighbours, as real boards are.
        const board = param(finish, 'boardIn', 2.25), piece = param(finish, 'pieceIn', 48);
        const row = Math.floor(y / board);
        const r = wrapI(row, wrap && wrap.rows);
        const yy = mod(y, board);
        const seam = cover(Math.min(yy, board - yy), 0.02 / 12, pxY);
        const sx = s + hash2(r, 7) * piece;
        const k = Math.floor(sx / piece);
        const xs = sx - k * piece;
        const butt = cover(Math.min(xs, piece - xs), 0.02 / 12, px);
        const tone = 1 + 0.12 * (hash2(r + 11, wrapI(k, wrap && wrap.cols)) - 0.5);
        return ink(1 - 0.45 * seam - 0.35 * butt * (1 - seam), fadeFor(board, pxY)) * ink(tone, fadeFor(board * 2, pxM));
      }
      case 'deckboards': {
        // DECK BOARDS (jb, 5 Dec 2026): boards `boardIn` wide, `gapIn` apart,
        // running along s; an end joint every 8 ft, staggered board to board.
        const board = param(finish, 'boardIn', 5.5), gap = param(finish, 'gapIn', 0.25);
        const pitch = board + gap;
        const row = Math.floor(y / pitch);
        const yy = mod(y, pitch);
        const groove = cover(yy - gap / 2, gap / 2, pxY);
        const xs = mod(s + mod(row, 8) * 3, 8);
        const butt = cover(Math.min(xs, 8 - xs), 0.01, px);
        return ink(1 - 0.6 * groove - 0.35 * butt * (1 - groove), fadeFor(pitch, pxY));
      }
      case 'panel': {
        // PANEL (jb, 6 Dec 2026): flat boards, their joints where the wall
        // piece's layout puts them (panelOf). A GAP is "just a small recess
        // and shadow" (his photo); a BATTEN a 1x4 over the joint.
        const L = finish.layout || panelGrid(finish, s);
        const q = Math.min(panelAcross(finish, L, s, px, false), panelAcross(finish, L, y, pxY, true));
        // Joints are sparse (a panel apart), so they fade only when the
        // panels themselves crowd together; a joint under a pixel wide is
        // the share of the pixel it covers.
        return ink(q, fadeFor(param(finish, 'panelIn', 48), pxM));
      }
      case 'stipple': {
        const g = 0.03;
        const n = hash2(wrapI(Math.floor(s / g), wrap && wrap.cols), wrapI(Math.floor(y / g), wrap && wrap.rows));
        return ink(0.9 + 0.12 * n, fadeFor(g * 3, pxM));
      }
      default:
        return 1;
    }
  }

  // ── A TILE FOR THE WEBGL PAINTER ──────────────────────────────────────
  // The pattern over one repeat, in feet ({ w, h }), and the hash wrap that
  // makes its edges meet. Painted grey on white: the material colour is the
  // face's own, multiplied in by the renderer.
  function tileOf(finish) {
    const P = (k, f) => param(finish, k, f);
    switch (finish && finish.pattern) {
      case 'brick': { const j = P('jointIn', 0.375); const L = P('brickLongIn', 7.625) + j, H = P('brickHighIn', 2.25) + j; return { w: L * 8, h: H * 16, wrap: { cols: 8, rows: 16 } }; }
      case 'ashlar': { const j = P('jointIn', 1); const L = P('stoneLongIn', 16) + j, H = P('stoneHighIn', 8) + j; return { w: L * 6, h: H * 8, wrap: { cols: 6, rows: 8 } }; }
      case 'stacked': { const H = P('courseIn', 3) + P('jointIn', 1) * 0.5; return { w: 1.1 * 8, h: H * 24, wrap: { cols: 8, rows: 24 } }; }
      case 'round': case 'field': { const S = P('stoneIn', finish.pattern === 'field' ? 12 : 8) + P('jointIn', 1); return { w: S * 8, h: S * 8, wrap: { cols: 8, rows: 8 } }; }
      case 'lines': { const E = P('exposureIn', 4); return { w: 2, h: E * 6, wrap: null }; }
      case 'batten': { const B = P('boardIn', 12); return { w: B * 4, h: 2, wrap: null }; }
      case 'seam': { const B = P('panIn', 16); return { w: B * 3, h: 2, wrap: null }; }
      case 'shake': { const E = P('exposureIn', 7); return { w: 0.6 * 12, h: E * 12, wrap: { cols: 12, rows: 12 } }; }
      case 'soil': { const T = 6 * Math.SQRT2 * 3.28 / 12; return { w: T, h: T, wrap: null }; }
      case 'vented': { const S = P('stripIn', 12); return { w: S * 2, h: P('holePitchIn', 1) * 12, wrap: null }; }
      case 'floortile': { const S = P('tileIn', 12); return { w: S * 4, h: S * 4, wrap: null }; }
      case 'hardwood': { const B = P('boardIn', 2.25); return { w: P('pieceIn', 48) * 2, h: B * 16, wrap: { cols: 2, rows: 16 } }; }
      case 'deckboards': { const B = P('boardIn', 5.5) + P('gapIn', 0.25); return { w: 8, h: B * 8, wrap: null }; }
      case 'panel': {
        const L = finish.layout;
        if (!L) { const W = P('panelIn', 48); return { w: W * 2, h: W * 2, wrap: null }; }
        return { w: L.s1 - L.s0, h: L.y1 - L.y0, wrap: null, s0: L.s0, y0: L.y0, pxPerFt: 32 };
      }
      case 'stipple': return { w: 0.03 * 64, h: 0.03 * 64, wrap: { cols: 64, rows: 64 } };
      default: return null;
    }
  }
  function tileCanvas(finish, sizePx = 512) {
    const tile = tileOf(finish);
    if (!tile) return null;
    const c = document.createElement('canvas');
    // A tile laid in feet from (s0, y0) -- a PANEL's whole wall piece --
    // holds what a uv of s / w, y / h lands on: the same point a repeat
    // round from 0 would put there.
    const s0 = tile.s0 || 0, y0 = tile.y0 || 0;
    const W = tile.pxPerFt ? Math.max(16, Math.min(4096, Math.round(tile.w * tile.pxPerFt))) : sizePx;
    const H = tile.pxPerFt ? Math.max(16, Math.min(4096, Math.round(tile.h * tile.pxPerFt))) : Math.max(16, Math.round(sizePx * tile.h / tile.w));
    c.width = W; c.height = tile.pxPerFt ? H : Math.min(2048, H);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(c.width, c.height);
    const ftPerPx = tile.w / W;
    const ftPerPxY = tile.h / c.height;
    if (finish.pattern === 'panel' && finish.texture !== false) {
      // One profile along, one up: a pixel is the darker of the two.
      const L = finish.layout || panelGrid(finish, 0);
      const col = new Float32Array(W), row = new Float32Array(c.height);
      for (let i = 0; i < W; i += 1) col[i] = panelAcross(finish, L, s0 + mod(tile.w * (i + 0.5) / W - s0, tile.w), ftPerPx, false);
      for (let j = 0; j < c.height; j += 1) row[j] = panelAcross(finish, L, y0 + mod(tile.h * (1 - (j + 0.5) / c.height) - y0, tile.h), ftPerPxY, true);
      for (let j = 0; j < c.height; j += 1) {
        for (let i = 0; i < W; i += 1) {
          const v = Math.max(0, Math.min(255, Math.round(255 * Math.min(col[i], row[j]))));
          const k = (j * W + i) * 4;
          img.data[k] = v; img.data[k + 1] = v; img.data[k + 2] = v; img.data[k + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return { canvas: c, w: tile.w, h: tile.h };
    }
    for (let j = 0; j < c.height; j += 1) {
      const y = y0 + mod(tile.h * (1 - (j + 0.5) / c.height) - y0, tile.h);
      for (let i = 0; i < W; i += 1) {
        const s = s0 + mod(tile.w * (i + 0.5) / W - s0, tile.w);
        const v = Math.max(0, Math.min(255, Math.round(255 * shadeAt(finish, s, y, ftPerPx, tile.wrap, ftPerPxY))));
        const k = (j * W + i) * 4;
        img.data[k] = v; img.data[k + 1] = v; img.data[k + 2] = v; img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return { canvas: c, w: tile.w, h: tile.h };
  }

  window.DraftFinishTexture = Object.freeze({ shadeAt, tileOf, tileCanvas, hash2, panelOf, finishOfFace });
})();
