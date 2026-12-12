// PLAIN-CANVAS PAINTER -- the house drawn pixel by pixel, no WebGL, no library.
//
// jb's own Linux PC has no graphics card and WebGL fails there, so this is
// not a fallback in name only: it is the painter that PC will always use.
//
// IT KEEPS A DEPTH FOR EVERY PIXEL, like a graphics card does. Phase 1 drew
// whole faces far-to-near (the 3D ISO view's way), and a sort like that is
// wrong whenever a big face and a small one overlap: a fascia board behind a
// roof plane, or a floor deck tucked inside its walls, came out drawn on top
// because its middle happened to be nearer. Here every triangle is filled
// into an ImageData with a depth test per pixel, so the nearest surface
// always wins, whatever order the faces come in. The edges are drawn after,
// each pixel only where it is not hidden.
//
// It reads the face list DraftHouseMesh.build made and the shared camera
// (viewer-camera.js); it keeps nothing of its own between frames but its
// buffers.
(function () {
  'use strict';
  if (window.DraftPaintCanvas) return;

  // LIGHT BOUNCED UP FROM THE FLOOR (jb, 28 Nov 2026: "make the ceiling ...
  // WHITE (GYP Painted)"): a face turned down -- a ceiling, a stair soffit,
  // an eave -- is lit from below as a room's ceiling is, rather than left
  // in the ambient alone, where white board read as dark grey. The WebGL
  // painter has the same light (paint-webgl.js `bounce`).
  const BOUNCE = 0.75;
  // How far (feet) something may stand in front of an edge and still let it
  // show: the edge's own pixel is shared with the face beside it. A quarter
  // inch, at any distance (see the edge pass in render).
  const EDGE_SLACK_FT = 0.02;
  const LIGHT = (() => { const v = { x: -0.45, y: 0.8, z: 0.4 }; const l = Math.hypot(v.x, v.y, v.z); return { x: v.x / l, y: v.y / l, z: v.z / l }; })();

  const hexRgb = hex => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    const v = m ? parseInt(m[1], 16) : 0xdfe6ee;
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  };

  // The part of triangle t in front of the plane z = near (camera space),
  // as triangles of its own. Edges keep whether they were the face's own
  // (inked) edges; the cut along the near plane is never inked.
  function clipNear(t, za, zb, zc, near) {
    const P = [t.a, t.b, t.c], Z = [za, zb, zc], out = [];
    for (let i = 0; i < 3; i += 1) {
      const j = (i + 1) % 3, cin = Z[i] >= near, nin = Z[j] >= near;
      if (cin) out.push({ p: P[i], e: t.edges[i] });
      if (cin !== nin) {
        const f = (near - Z[i]) / (Z[j] - Z[i]);
        const a = P[i], b = P[j];
        out.push({ p: { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }, e: cin ? false : t.edges[i] });
      }
    }
    const res = [];
    for (let i = 1; i + 1 < out.length; i += 1) {
      res.push({ ...t, a: out[0].p, b: out[i].p, c: out[i + 1].p,
        edges: [i === 1 ? out[0].e : false, out[i].e, i + 2 === out.length ? out[i + 1].e : false] });
    }
    return res;
  }

  // INK ONLY (ANTIQUE DRAFT): the house was drawn on plain paper (ST.fill);
  // every pixel's ink is how far it went from the paper toward the ink, and
  // that much ink is laid over what was behind (`under`: the aged paper, a
  // flat colour, or nothing). Over nothing the ink keeps its own colour
  // and the pixel is only as solid as the ink is dark.
  function inkOver(ST, pix, under) {
    const [ir, ig, ib] = ST.ink, [pr, pg, pb] = ST.fill;
    const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
    const Lp = lum(pr, pg, pb), span = Math.max(1, Lp - lum(ir, ig, ib));
    for (let i = 0; i < pix.length; i += 1) {
      const v = pix[i];
      const a = Math.max(0, Math.min(1, (Lp - lum(v & 255, (v >>> 8) & 255, (v >>> 16) & 255)) / span));
      const u = under[i], ua = (u >>> 24) / 255;
      const out = a + ua * (1 - a);
      if (out <= 0) { pix[i] = u; continue; }
      const mixc = (ink, c) => Math.round((ink * a + c * ua * (1 - a)) / out);
      pix[i] = ((Math.round(out * 255) << 24) | (mixc(ib, (u >>> 16) & 255) << 16)
        | (mixc(ig, (u >>> 8) & 255) << 8) | mixc(ir, u & 255)) >>> 0;
    }
  }

  // THE INK OF A LINE STYLE (render-style.js). Each edge is tested for
  // being seen along its TRUE line (the same test as the grey edges), and
  // in FREEHAND the pencil is drawn a little off it: a wobble, a bow and a
  // run past each corner, the same every frame.
  function inkLines(ST, inked, B) {
    const { W, H, depth, owner, pix, ownsNear } = B;
    const [ir, ig, ib] = ST.ink;
    const blend = (x, y, a) => {
      if (x < 0 || x >= W || y < 0 || y >= H || a <= 0) return;
      const idx = y * W + x, v = pix[idx], k = 1 - a;
      const rr = Math.round((v & 255) * k + ir * a);
      const gg = Math.round(((v >>> 8) & 255) * k + ig * a);
      const bl = Math.round(((v >>> 16) & 255) * k + ib * a);
      pix[idx] = ((255 << 24) | (bl << 16) | (gg << 8) | rr) >>> 0;
    };
    // THE OUTLINE (BLACK LINES): where the house meets the sky, a second
    // pixel of ink inside the edge, so the whole house reads as one shape.
    // CARTOON'S OUTLINE: a bold, soft-edged line all round the house, the
    // ink fading out over its last pixel, so it reads smooth, not stepped.
    if (ST.outline === 'soft') {
      const R = ST.outlineW * B.dpr, Ri = Math.ceil(R + 1);
      const ring = [];
      for (let dy = -Ri; dy <= Ri; dy += 1) for (let dx = -Ri; dx <= Ri; dx += 1) {
        const d = Math.hypot(dx, dy);
        if (d <= R + 1 && d > 0) ring.push([dx, dy, d]);
      }
      ring.sort((a, b) => a[2] - b[2]);
      const ink = new Float32Array(W * H);
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          if (!owner[y * W + x]) continue;
          // Nearest sky pixel within reach: full ink up to R, fading over
          // the last pixel.
          for (let k = 0; k < ring.length; k += 1) {
            const xx = x + ring[k][0], yy = y + ring[k][1];
            if (xx < 0 || yy < 0 || xx >= W || yy >= H || !owner[yy * W + xx]) {
              ink[y * W + x] = Math.max(0, Math.min(1, R + 0.5 - ring[k][2]));
              break;
            }
          }
        }
      }
      for (let i = 0; i < ink.length; i += 1) if (ink[i] > 0) blend(i % W, (i / W) | 0, ink[i]);
    } else if (ST.outline) {
      const t = Math.max(1, Math.round(B.dpr));
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          if (!owner[y * W + x]) continue;
          let out = false;
          for (let d = 1; d <= t + 1 && !out; d += 1) {
            if ((x - d < 0 || !owner[y * W + x - d]) || (x + d >= W || !owner[y * W + x + d])
              || (y - d < 0 || !owner[(y - d) * W + x]) || (y + d >= H || !owner[(y + d) * W + x])) out = true;
          }
          if (out) blend(x, y, 1);
        }
      }
    }
    const seenAt = (x, y, iz, e) => {
      if (x < 0 || x >= W || y < 0 || y >= H) return false;
      const at = depth[y * W + x];
      return at <= iz || (1 / iz - 1 / at) < EDGE_SLACK_FT || ownsNear(x, y, e.id) || (e.id2 && ownsNear(x, y, e.id2));
    };
    // TOM THOMSON's outlines are laid on thicker.
    const thick = Math.max(1, Math.round(B.thick * (ST.inkThick || 1)));
    const RS = window.DraftRenderStyle;
    inked.forEach(e => {
      const P = e.P, Q = e.Q;
      const dx = Q.x - P.x, dy = Q.y - P.y;
      const len = Math.hypot(dx, dy);
      if (!(len >= 0.5) || len > 20000) return;
      if (ST.smooth) {
        // COMIC INKING: a round pen, smooth at its edge, swelling in the
        // middle of a line and tapering at both ends, the way an inker's
        // brush lands and lifts.
        const w = ST.inkW * B.dpr * Math.min(1, 0.55 + len / (120 * B.dpr));
        const taper = Math.min(len * 0.35, 10 * B.dpr);
        const steps = Math.ceil(len * 2);
        const rr = w / 2 + 1, ri = Math.ceil(rr);
        const cov = new Map();   // pixel -> ink, the strongest stamp wins
        for (let s = 0; s <= steps; s += 1) {
          const f = steps ? s / steps : 0;
          const tx = Math.floor(P.x + dx * f), ty = Math.floor(P.y + dy * f);
          if (!seenAt(tx, ty, P.iz + (Q.iz - P.iz) * f, e)) continue;
          const along = Math.min(f * len, (1 - f) * len);
          const half = (w / 2) * (ST.noTaper ? 1 : taper > 0 ? 0.45 + 0.55 * Math.min(1, along / taper) : 1);
          const cx = P.x + dx * f, cy = P.y + dy * f;
          for (let oy = -ri; oy <= ri; oy += 1) {
            for (let ox = -ri; ox <= ri; ox += 1) {
              const px = Math.floor(cx) + ox, py = Math.floor(cy) + oy;
              const d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy);
              const a = Math.max(0, Math.min(1, half + 0.5 - d));
              if (a <= 0) continue;
              const key = py * W + px;
              if ((cov.get(key) || 0) < a) cov.set(key, a);
            }
          }
        }
        cov.forEach((a, key) => blend(key % W, (key / W) | 0, a * ST.inkAlpha));
        return;
      }
      if (!ST.freehand) {
        const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
        for (let s = 0; s <= steps; s += 1) {
          const f = steps ? s / steps : 0;
          const x = Math.floor(P.x + dx * f), y = Math.floor(P.y + dy * f);
          if (!seenAt(x, y, P.iz + (Q.iz - P.iz) * f, e)) continue;
          blend(x, y, ST.inkAlpha);
          for (let o = 1; o < thick; o += 1) { blend(x, y + o, ST.inkAlpha); blend(x + o, y, ST.inkAlpha); }
        }
        return;
      }
      // FREEHAND: one stroke, and a second lighter one on longer lines, as
      // a hand goes over a line twice.
      const nx = -dy / len, ny = dx / len;
      const passes = len > 80 * B.dpr ? 2 : 1;
      for (let pass = 0; pass < passes; pass += 1) {
        const st = RS.stroke(e.key, len, B.dpr, pass);
        const alpha = ST.inkAlpha * (pass ? 0.45 : 1);
        const t0 = -st.o0, t1 = 1 + st.o1;
        const steps = Math.ceil(len * (t1 - t0));
        let lastX = null, lastY = null;
        for (let s = 0; s <= steps; s += 1) {
          const t = t0 + (t1 - t0) * (steps ? s / steps : 0);
          const f = Math.min(1, Math.max(0, t));
          // Seen or not along the true line, at the nearest point on it.
          const tx = Math.floor(P.x + dx * f), ty = Math.floor(P.y + dy * f);
          if (!seenAt(tx, ty, P.iz + (Q.iz - P.iz) * f, e)) { lastX = null; continue; }
          const off = st.at(t) * (ST.wobble != null ? ST.wobble : 1);
          const x = Math.round(P.x + dx * t + nx * off), y = Math.round(P.y + dy * t + ny * off);
          if (x === lastX && y === lastY) continue;
          lastX = x; lastY = y;
          // Lighter where the pencil lands and lifts.
          const ends = Math.min(1, (t - t0) * len / (6 * B.dpr), (t1 - t) * len / (6 * B.dpr));
          const a = alpha * (0.45 + 0.55 * ends);
          blend(x, y, a);
          for (let o = 1; o < thick; o += 1) { blend(x + Math.round(nx * o), y + Math.round(ny * o), a * 0.8); }
        }
      }
    });
  }

  const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return { x: v[0] / l, y: v[1] / l, z: v[2] / l }; };
  const pack3 = (r, g, b) => ((255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;

  // THE SUN'S SHADOWS (REALISTIC): the house drawn once as the sun sees it,
  // keeping at every texel how far toward the sun the nearest surface
  // stands. A pixel lower than that is in shadow. The sun stands still
  // (the plain painter's LIGHT), so the map is made once per house and
  // only read after, however the house is turned.
  const SUN_N = 2048;
  function makeSunMap(tris, S) {
    let rx = S.z, rz = -S.x; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    const ux = S.y * rz, uy = S.z * rx - S.x * rz, uz = -S.y * rx;
    const X = p => p.x * rx + p.z * rz, Y = p => p.x * ux + p.y * uy + p.z * uz, D = p => p.x * S.x + p.y * S.y + p.z * S.z;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    // Glass lets the sun through; a ceiling (NO BACK) is inside the house
    // and only ever seen from below, but runs out to the wall's outer face,
    // where it cast a false band of shade across the front just under the
    // gable (jb, 6 Dec 2026: "a shadow ... about 1-2 ft under the bottom of
    // the gable ... don't think there should be one there").
    // A storey's floor lies inside the house too, but its edge runs out to
    // the wall's outer face: with the sun low across a wall (HOPPER's raking
    // sun) that edge cast broken dark streaks along the floor line (jb, 6
    // Dec 2026: "hopper appears to show extra 'shadow lines' on the floor
    // lines"). The walls round it cast the shade a floor would.
    const solid = tris.filter(t => !t.clear && !t.noBack && !t.floor);
    solid.forEach(t => [t.a, t.b, t.c].forEach(p => {
      const x = X(p), y = Y(p);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }));
    if (!(x1 > x0) || !(y1 > y0)) return null;
    const N = SUN_N, scale = (N - 2) / Math.max(x1 - x0, y1 - y0);
    const map = new Float32Array(N * N).fill(-Infinity);
    solid.forEach(t => {
      const P = [t.a, t.b, t.c].map(p => ({ x: (X(p) - x0) * scale + 0.5, y: (Y(p) - y0) * scale + 0.5, d: D(p) }));
      const [A, B, C] = P;
      const area = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
      if (Math.abs(area) < 1e-9) return;
      const inv = 1 / area;
      const xa = Math.max(0, Math.floor(Math.min(A.x, B.x, C.x))), xb = Math.min(N - 1, Math.ceil(Math.max(A.x, B.x, C.x)));
      const ya = Math.max(0, Math.floor(Math.min(A.y, B.y, C.y))), yb = Math.min(N - 1, Math.ceil(Math.max(A.y, B.y, C.y)));
      for (let y = ya; y <= yb; y += 1) {
        const py = y + 0.5;
        for (let x = xa; x <= xb; x += 1) {
          const px = x + 0.5;
          const w0 = ((B.x - px) * (C.y - py) - (B.y - py) * (C.x - px)) * inv;
          const w1 = ((C.x - px) * (A.y - py) - (C.y - py) * (A.x - px)) * inv;
          const w2 = 1 - w0 - w1;
          // A texel's worth of slack round the edges, so thin boards
          // (fascia, posts) still cast.
          if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
          const d = w0 * A.d + w1 * B.d + w2 * C.d, i = y * N + x;
          if (d > map[i]) map[i] = d;
        }
      }
    });
    const texel = 1 / scale;
    return {
      // How much of the sun reaches (x, y, z), 0 to 1: four texels round
      // it, for a softer edge. `facing` is how square the face is to the
      // sun: the more it slants, the more slack it needs.
      lit(x, y, z, facing) {
        const p = { x, y, z };
        const fx = (X(p) - x0) * scale, fy = (Y(p) - y0) * scale, d = D(p);
        const bias = 0.06 + texel * 1.5 / Math.max(0.15, facing);
        const ix = Math.floor(fx - 0.5), iy = Math.floor(fy - 0.5);
        const ax = fx - 0.5 - ix, ay = fy - 0.5 - iy;
        const at = (cx, cy) => (cx < 0 || cy < 0 || cx >= N || cy >= N || map[cy * N + cx] <= d + bias ? 1 : 0);
        const top = at(ix, iy) * (1 - ax) + at(ix + 1, iy) * ax;
        const bot = at(ix, iy + 1) * (1 - ax) + at(ix + 1, iy + 1) * ax;
        return top * (1 - ay) + bot * ay;
      },
    };
  }

  // SOFT SHADOW IN THE CORNERS (WHITE MODEL): a pixel with nearer surfaces
  // close round it, within a couple of feet, is darkened, as light finds
  // it hard to get into an inside corner, under an eave or a step. Read
  // off the depth buffer (1/z), at two reaches, eight ways each.
  function occlude(depth, pix, W, H, s) {
    // Opposite pairs: on a flat face 1/z runs straight across the screen,
    // so the middle of a pair is their average. Where the middle lies
    // further back than that, it is in a crease or an inside corner.
    const reach = [Math.round(3 * s), Math.round(9 * s)];
    const dirs = [[1, 0], [0, 1], [0.7, 0.7], [0.7, -0.7]];
    const offs = [];
    reach.forEach(r => dirs.forEach(([dx, dy]) => offs.push([Math.round(dx * r), Math.round(dy * r)])));
    const dark = new Float32Array(W * H);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const i = y * W + x, iz = depth[i];
        if (!iz) continue;
        const z = 1 / iz;
        let occ = 0;
        for (let k = 0; k < offs.length; k += 1) {
          const ox = offs[k][0], oy = offs[k][1];
          const xa = x + ox, ya = y + oy, xb = x - ox, yb = y - oy;
          if (xa < 0 || ya < 0 || xa >= W || ya >= H || xb < 0 || yb < 0 || xb >= W || yb >= H) continue;
          const ja = depth[ya * W + xa], jb = depth[yb * W + xb];
          if (!ja || !jb) continue;
          const d = z - 2 / (ja + jb);   // feet the middle sits behind the pair's line
          if (d > 0.03 && d < 4) occ += Math.min(1, d / 0.6) * (1 - d / 4);
        }
        dark[i] = occ / offs.length;
      }
    }
    for (let i = 0; i < dark.length; i += 1) {
      if (!dark[i]) continue;
      const k = 1 - Math.min(0.45, dark[i] * 1.3);
      const v = pix[i];
      pix[i] = ((255 << 24) | (Math.round(((v >>> 16) & 255) * k) << 16) | (Math.round(((v >>> 8) & 255) * k) << 8) | Math.round((v & 255) * k)) >>> 0;
    }
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let tris = null;   // [{ a, b, c, edges:[ab,bc,ca], n, twoSided, colour, mid }]
    let image = null, depth = null, pix = null, owner = null, light = null;
    let sunMap = null;   // REALISTIC's shadow map, made once per house (and sun)
    // What the artist styles (paint-artist.js) need to know of each face,
    // by its number: its own colour, its group, which way it faces, and
    // (worked out each frame) the slant its engraved lines run at.
    let info = [], angle = null;
    let gradeY = 0;   // the site grass's height, where REALISTIC lays its lawn
    const TREE = -1;  // owner of a pixel one of REALISTIC's trees covers
    let houseBox = null;

    // PICASSO sees the house from more than one side at once: other
    // painters of the same faces, drawn from turned cameras.
    let lastFaces = null, alts = [];
    function setFaces(faces) {
      lastFaces = faces;
      alts.forEach(a => { a.stale = true; });
      const M = window.DraftHouseMesh;
      tris = [];
      sunMap = null;
      info = [null];
      angle = new Float32Array(faces.length + 2);
      const gr = faces.filter(f => f.kind === 'ground' && f.group === 'ground');
      gradeY = gr.length ? Math.max(...gr.map(f => Math.max(...f.pts.map(p => p.y)))) : 0;
      // The house's plan box, for REALISTIC's trees to stand clear of.
      houseBox = null;
      faces.forEach(f => {
        if (f.group === 'ground') return;
        f.pts.forEach(p => {
          if (!houseBox) houseBox = { x0: p.x, x1: p.x, z0: p.z, z1: p.z };
          houseBox.x0 = Math.min(houseBox.x0, p.x); houseBox.x1 = Math.max(houseBox.x1, p.x);
          houseBox.z0 = Math.min(houseBox.z0, p.z); houseBox.z1 = Math.max(houseBox.z1, p.z);
        });
      });
      const late = [];   // glass: drawn after every solid, blended over it
      faces.forEach((f, fi) => {
        const n = M.normalOf(f.pts);
        const count = f.pts.length;
        // A triangle edge is one of the face's own edges when its corners
        // are neighbours round the polygon; the rest are cuts, never drawn.
        // A face may also mark some of its own edges as seams (f.seams[i]
        // for the edge from corner i to i+1): a wall face cut in pieces round
        // a window is one face to the eye, so the joins are not drawn.
        const seam = i => !!(f.seams && f.seams[i]);
        const real = (i, j) => {
          const d = Math.abs(i - j);
          if (d === 1) return !seam(Math.min(i, j));
          if (d === count - 1) return !seam(count - 1);
          return false;
        };
        const clear = f.kind === 'glass';
        // A FINISH'S TEXTURE (finish-texture.js): its row as the house has
        // it, and the way along the wall its pattern runs.
        const WT = window.DraftWallTypes;
        // A PANEL is laid out on its own wall piece, in that piece's frame.
        const FTx = window.DraftFinishTexture;
        const worn = f.finish && WT && FTx ? (FTx.finishOfFace ? FTx.finishOfFace(f) : typeof f.finish === 'object' ? f.finish : WT.finishById(f.finish)) : null;
        const panelTex = worn && worn.layout && f.panelFrame ? f.panelFrame.tex : null;
        const tex = worn && (panelTex || f.tex) ? { ...(panelTex || f.tex), finish: worn } : null;
        const id = fi + 1;
        info[id] = { colour: f.colour, group: f.group || '', kind: f.kind || '', glass: clear, n };
        M.triangulate(f.pts).forEach(([i, j, k]) => {
          const a = f.pts[i], b = f.pts[j], c = f.pts[k];
          (clear ? late : tris).push({
            id, a, b, c, n, twoSided: !!f.twoSided, noBack: !!f.noBack, mask: !!f.mask, floor: f.kind === 'floor' || f.kind === 'tileFloor', colour: f.colour, clear, tex, refl: clear ? f.refl || null : null,
            edges: [real(i, j), real(j, k), real(k, i)],
            mid: { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3 },
          });
        });
      });
      tris.push(...late);
    }

    function buffers(W, H) {
      if (!image || image.width !== W || image.height !== H) {
        image = ctx.createImageData(W, H);
        depth = new Float32Array(W * H);
        owner = new Int32Array(W * H);
        light = new Uint8Array(W * H);
        pix = new Uint32Array(image.data.buffer);
      }
    }

    // `size` ({ W, H } in pixels) draws at that exact size instead of the
    // canvas's size on screen: a picture for a sheet, made off screen.
    // `size.full` ({ W, H, x, y }) draws only a window of a bigger view:
    // the view is full.W x full.H and this picture is the W x H of it whose
    // top left sits at (x, y) -- the TAKE PHOTO frame (jb, 29 Nov 2026).
    // THE ANTIQUE SHEET'S PAPER (sheet-styles.js), painted once for a size
    // and kept: the stains stay put as the house turns. A TAKE PHOTO
    // frame's picture is a whole sheet of its own.
    let paperKept = null;
    function paper(id, W, H) {
      const key = id + '|' + W + 'x' + H;
      if (!paperKept || paperKept.key !== key) {
        const SS = window.DraftSheetStyles;
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const x = c.getContext('2d', { willReadFrequently: true });
        if (SS && SS.paintPaper) SS.paintPaper(x, id, 0, 0, W, H, { k: Math.max(W, H) / 11, seed: 3 });
        else { x.fillStyle = '#ebdfc4'; x.fillRect(0, 0, W, H); }
        paperKept = { key, px: new Uint32Array(x.getImageData(0, 0, W, H).data.buffer.slice(0)) };
      }
      pix.set(paperKept.px);
    }

    function render(camera, look, size) {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const W = size ? Math.max(1, Math.round(size.W)) : Math.max(1, Math.round(w * dpr));
      const H = size ? Math.max(1, Math.round(size.H)) : Math.max(1, Math.round(h * dpr));
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      buffers(W, H);
      // THE RENDERING STYLE (render-style.js): null is COLOUR, the house as
      // it always was; BLACK LINES and FREEHAND paint white or paper faces
      // and draw the edges in ink.
      const RS = window.DraftRenderStyle;
      const ST = RS && look.style && look.style !== 'colour' && RS.STYLES[look.style] ? RS.STYLES[look.style] : null;
      // THE BACKGROUND (backdrop.js, jb 6 Dec 2026): the BACKGROUND chosen
      // goes behind every style but VAN GOGH and MONET, whose sky is part
      // of the painting. Without a choice (a sheet's picture) the style's
      // own, then the look's.
      const own = ST && (ST.brush || ST.ownSky);
      const [br, bg, bb] = hexRgb(own ? ST.background : look.backdrop ? look.background
        : ST && ST.background ? ST.background : look.background);
      // Little-endian RGBA packed into one 32-bit word.
      pix.fill(((255 << 24) | (bb << 16) | (bg << 8) | br) >>> 0);
      // ANTIQUE PAPER and TRANSPARENT (backdrop.js): the aged sheet paper,
      // or nothing at all (white, fully see-through, so glass over it stays
      // light).
      const BDc = window.DraftBackdrop;
      const bdOf = !own && look.backdrop && BDc ? BDc.of(look.backdrop) : null;
      if (bdOf && bdOf.clear) pix.fill(0x00ffffff);
      else if (bdOf && bdOf.paper) paper(bdOf.paper, W, H);
      // ANTIQUE DRAFT is ink only: what is behind is kept aside, the house
      // is drawn on plain paper, and at the end the ink is laid over it.
      const under = ST && ST.inkOnly ? pix.slice() : null;
      if (under) pix.fill(pack3(ST.fill[0], ST.fill[1], ST.fill[2]));
      // REALISTIC: a sky, deep blue overhead to pale at the horizon.
      if (ST && ST.sky && !ST.scene && (!look.backdrop || own)) {
        const [t0, t1] = ST.sky;
        for (let y = 0; y < H; y += 1) {
          const f = Math.pow(y / Math.max(1, H - 1), 0.8);
          const w = pack3(t0[0] + (t1[0] - t0[0]) * f, t0[1] + (t1[1] - t0[1]) * f, t0[2] + (t1[2] - t0[2]) * f);
          pix.fill(w, y * W, (y + 1) * W);
        }
      }
      // One shadow map per house and sun: REALISTIC and HOPPER stand the
      // sun in different places.
      const sunKey = ST && ST.sun ? ST.sun.join(',') : '';
      if (sunMap && sunMap.key !== sunKey) sunMap = null;
      if (ST && ST.shadows && look.shadows !== false && !sunMap && tris) {
        sunMap = makeSunMap(tris, ST.sun ? unit(ST.sun) : LIGHT);
        if (sunMap) sunMap.key = sunKey;
      }
      depth.fill(0);   // 1/z: 0 is infinitely far, bigger is nearer
      owner.fill(0);   // which face won the pixel (its number + 1)
      if (ST && ST.filter) { light.fill(0); angle.fill(NaN); }
      if (!tris) { ctx.putImageData(image, 0, 0); return 0; }

      const view = window.DraftViewerCamera.basis(camera);
      const full = size && size.full ? size.full : null;
      const focal = ((full ? full.H : H) / 2) / Math.tan(camera.fov * Math.PI / 360);
      const cx = full ? full.W / 2 - full.x : W / 2, cy = full ? full.H / 2 - full.y : H / 2;
      const eye = view.eye;
      // WHITE MODEL is lit like a model photographed on a table: the lamp
      // over the photographer's left shoulder, so it follows the turn.
      const LT = ST && ST.studio ? (() => {
        const f = view.forward, rt = view.right;
        const v = { x: -f.x * 0.8 - rt.x * 0.5, y: -f.y * 0.8 + 0.95, z: -f.z * 0.8 - rt.z * 0.5 };
        const l = Math.hypot(v.x, v.y, v.z) || 1;
        return { x: v.x / l, y: v.y / l, z: v.z / l };
      })() : ST && ST.sun ? unit(ST.sun) : LIGHT;
      const near = Math.max(0.1, camera.dist / 500);
      const proj = p => {
        const q = view.toCamera(p);
        return { x: cx + q.x * focal / q.z, y: cy - q.y * focal / q.z, iz: 1 / q.z, z: q.z };
      };
      // SCENE behind the house; an ARTIST's own scene, to be painted over.
      const scene = !!(window.DraftBackdrop && (ST && ST.scene || (look.backdrop === 'scene' && !own)));
      const photo = !!(scene && ST && ST.photo);
      // REALISTIC's WEATHER (backdrop.js): RAINY has no sun to cast shadows.
      const weather = photo && window.DraftBackdrop.weatherShown ? window.DraftBackdrop.weatherShown() : 'sunny';
      const horizon = scene ? window.DraftBackdrop.paintScene(pix, W, H, view, focal, cx, cy, full ? { x: full.x, y: full.y, H: full.H } : null,
        photo ? { photo: true, grade: gradeY } : ST && ST.gibli ? { gibli: true, grade: gradeY } : ST && ST.beach ? { beach: true, grade: gradeY, target: camera.target } : null) : null;
      // A MASK face (SCENE's skirt round the ground, house-mesh.js
      // sceneRim) hides what is behind it and shows the background: a copy
      // of the background as painted, to put back where it stands.
      const behind = tris.some(t => t.mask) ? pix.slice() : null;
      const lines = [];
      // In a line style an edge two faces share is drawn once (a hand never
      // draws a corner twice): the second face only adds its id, so the
      // edge still shows wherever either face is seen.
      const inked = ST ? new Map() : null;
      const inkEdge = (P, Q, a, b, id) => {
        const key = RS.edgeKey(a, b);
        const had = inked.get(key);
        if (had) { if (had.id2 === 0 && had.id !== id) had.id2 = id; return; }
        inked.set(key, { P, Q, id, id2: 0, key });
      };
      let drawn = 0;

      for (const whole of tris) {
        const n = whole.n, m = whole.mid;
        const facing = n.x * (eye.x - m.x) + n.y * (eye.y - m.y) + n.z * (eye.z - m.z);
        // The inside of a solid is only ever seen through a SECTION cut, and
        // there it is the solid's own body: drawn flat in the cut colour.
        const inside = facing < 0 && !whole.twoSided;
        // A face with NO BACK (a ceiling) has no body behind it to cut.
        if (inside && (!look.section || whole.noBack)) continue;
        // CLIPPED AT THE EYE (the WALKTHROUGH, jb 28 Nov 2026): standing in
        // a room, the wall beside you runs back past your shoulder. A
        // triangle partly behind the eye is cut at the near plane and the
        // part in front drawn; only one wholly behind is left out.
        const za = view.toCamera(whole.a).z, zb = view.toCamera(whole.b).z, zc = view.toCamera(whole.c).z;
        if (za < near && zb < near && zc < near) continue;
        const parts = za >= near && zb >= near && zc >= near ? [whole] : clipNear(whole, za, zb, zc, near * 1.001);
        for (const t0 of parts) {
        // A flat-colour artist (MONDRIAN, HOKUSAI ...) paints the windows as
        // solid shapes of their own colour, not see-through.
        const t = ST && ST.solidGlass && t0.clear ? { ...t0, clear: false, colour: ST.solidGlass } : t0;
        const A = proj(t.a), B = proj(t.b), C = proj(t.c);
        if (A.z < near * 0.999 || B.z < near * 0.999 || C.z < near * 0.999) continue;
        const area = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
        if (Math.abs(area) < 1e-9) continue;
        const sn = facing < 0 ? -1 : 1;
        const lam = Math.min(1, Math.max(0, sn * (n.x * LT.x + n.y * LT.y + n.z * LT.z))
          + BOUNCE * Math.max(0, -sn * n.y));
        // Glass shows the sky it catches, so a window on the shady side
        // stays blue instead of going grey: it takes little of the shading.
        // A style with its own fill (BLACK LINES, FREEHAND, WHITE MODEL)
        // paints every face that colour; the brush styles paint the
        // house's own colours first and brush over them after.
        const fill = ST && ST.fill;
        const k = fill ? (t.clear ? 1 : ST.ambient != null ? ST.ambient + (1 - ST.ambient) * lam : 1 - ST.shade * (1 - Math.min(1, lam)))
          : t.clear ? 0.85 + 0.15 * lam : look.ambient + (1 - look.ambient) * lam;
        // SANDCASTLE's windows are carved in the sand: solid, a shade darker.
        let base = fill ? (t.clear ? ST.glass : t0.clear && ST.solidGlass ? ST.solidGlass : ST.fill) : t.colour;
        // CARTOON (jb, 6 Dec 2026): the house's own colours, a little
        // brighter and bolder, in flat comic tones -- full in the light, one
        // step darker in the shade -- rather than a smooth fall-off.
        let kk = k;
        if (ST && ST.cartoon && !inside) {
          const c = t.colour, l = (c[0] + c[1] + c[2]) / 3;
          base = c.map(v => {
            const sat = l + (v - l) * ST.cartoon.saturate;
            return Math.max(0, Math.min(255, 255 - (255 - sat) * ST.cartoon.lift));
          });
          kk = t.clear ? 1 : lam > 0.5 ? 1 : lam > 0.18 ? ST.cartoon.mid : ST.cartoon.shade;
        }
        // WHITE MODEL'S SHINE (plastic): worked out at every pixel from
        // where that pixel is, the eye and the lamp.
        const spec = !!(ST && ST.shine && !inside && !t.clear);
        const shineAt = spec ? (px, py, pz) => {
          const vx = eye.x - px, vy = eye.y - py, vz = eye.z - pz;
          const vl = Math.hypot(vx, vy, vz) || 1;
          const hx = vx / vl + LT.x, hy = vy / vl + LT.y, hz = vz / vl + LT.z;
          const hl = Math.hypot(hx, hy, hz) || 1;
          const d = sn * (n.x * hx + n.y * hy + n.z * hz) / hl;
          // A tight bright highlight and a broad soft sheen, as on a print.
          return d > 0 ? 255 * (ST.shine * Math.pow(d, 60) + ST.sheen * Math.pow(d, 6)) : 0;
        } : null;
        const aw = t.a, bw = t.b, cw = t.c;
        const cut = inside ? hexRgb(look.cutColour || '#000000') : null;
        // REALISTIC: warm in the sun, a little blue in the shade, and the
        // sun's part of the light taken away wherever the sun map says
        // something stands between this pixel and the sun.
        const tint = ST && ST.sunTint && !cut && !t.clear ? ST.sunTint : null;
        const r = cut ? cut[0] : Math.min(255, Math.round(base[0] * kk * (tint ? tint[0] : 1)));
        const g = cut ? cut[1] : Math.min(255, Math.round(base[1] * kk * (tint ? tint[1] : 1)));
        const b = cut ? cut[2] : Math.min(255, Math.round(base[2] * kk * (tint ? tint[2] : 1)));
        const sunDot = sn * (n.x * LT.x + n.y * LT.y + n.z * LT.z);
        const shaded = !!(ST && ST.shadows && look.shadows !== false && weather !== 'rain' && sunMap && !inside && !t.clear && sunDot > 0.02);
        let rS = r, gS = g, bS = b;
        if (shaded) {
          // CLAY's shadow is soft: no darker than a side turned from the light.
          const amb = ST.ambient != null ? ST.ambient : look.ambient;
          const kS = amb + (1 - amb) * Math.min(1, BOUNCE * Math.max(0, -sn * n.y));
          const sh = ST.shadeTint;
          rS = Math.min(255, Math.round(base[0] * kS * sh[0]));
          gS = Math.min(255, Math.round(base[1] * kS * sh[1]));
          bS = Math.min(255, Math.round(base[2] * kS * sh[2]));
        }
        const perPixel = spec || shaded;
        // This pixel's colour where it needs working out one by one (the
        // shine, the sun's shadow); q is the texture's shade.
        const colourAt = (w0, w1, w2, iz, q) => {
          const px = (w0 * aw.x * A.iz + w1 * bw.x * B.iz + w2 * cw.x * C.iz) / iz;
          const py = (w0 * aw.y * A.iz + w1 * bw.y * B.iz + w2 * cw.y * C.iz) / iz;
          const pz = (w0 * aw.z * A.iz + w1 * bw.z * B.iz + w2 * cw.z * C.iz) / iz;
          const hi = spec ? shineAt(px, py, pz) : 0;
          const v = shaded ? sunMap.lit(px, py, pz, sunDot) : 1;
          const R = (rS + (r - rS) * v) * q + hi, G = (gS + (g - gS) * v) * q + hi, Bl = (bS + (b - bS) * v) * q + hi;
          return ((255 << 24) | (Math.min(255, Bl) << 16) | (Math.min(255, G) << 8) | Math.min(255, R)) >>> 0;
        };
        const word = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
        // CLAY's glass is pale and nearly solid, as on a study model (glassShow).
        const show = ST && ST.glassShow != null ? ST.glassShow : window.DraftHouseMesh.GLASS_SHOW, keep = 1 - show;
        const x0 = Math.max(0, Math.floor(Math.min(A.x, B.x, C.x)));
        const x1 = Math.min(W - 1, Math.ceil(Math.max(A.x, B.x, C.x)));
        const y0 = Math.max(0, Math.floor(Math.min(A.y, B.y, C.y)));
        const y1 = Math.min(H - 1, Math.ceil(Math.max(A.y, B.y, C.y)));
        if (x0 > x1 || y0 > y1) continue;
        drawn += 1;
        const inv = 1 / area;
        // The artist filters read the light on each pixel, and ESCHER the
        // way the face runs on screen (along a wall, down a roof).
        const lamB = Math.round(Math.min(1, kk) * 255);
        if (ST && ST.filter && !inside && Number.isNaN(angle[t.id])) {
          let u;
          if (Math.abs(n.y) > 0.95) u = { x: 1, y: 0, z: 0 };
          else if (Math.abs(n.y) < 0.3) u = { x: -n.z, y: 0, z: n.x };
          else u = { x: n.x * n.y, y: -(n.x * n.x + n.z * n.z), z: n.z * n.y };
          const ul = Math.hypot(u.x, u.y, u.z) || 1;
          const m = t.mid, q0 = view.toCamera(m), q1 = view.toCamera({ x: m.x + u.x / ul, y: m.y + u.y / ul, z: m.z + u.z / ul });
          if (q0.z > near && q1.z > near) {
            angle[t.id] = Math.atan2(-(q1.y / q1.z - q0.y / q0.z), q1.x / q1.z - q0.x / q0.z);
          }
        }
        const lit = !!(ST && ST.filter);
        // TEXTURED: feet along the wall and feet up at each corner, over z,
        // so the pattern stays put in perspective; and how many feet a pixel
        // covers (below, per pixel), so a far wall's joints fade instead of
        // shimmering.
        const tx = !inside && look.textures !== false && t.tex ? t.tex : null;
        let sA = 0, sB = 0, sC = 0, yA = 0, yB = 0, yC = 0, shadeAt = null;
        if (tx) {
          const sOf = p => (p.x - tx.ox) * tx.ax.x + (p.z - tx.oz) * tx.ax.z;
          sA = sOf(t.a) * A.iz; sB = sOf(t.b) * B.iz; sC = sOf(t.c) * C.iz;
          // A level face (a soffit) runs its pattern across the plan by
          // a second axis, `ay`, in place of feet up.
          const yOf = tx.ay ? p => (p.x - tx.ox) * tx.ay.x + (p.z - tx.oz) * tx.ay.z : p => p.y;
          yA = yOf(t.a) * A.iz; yB = yOf(t.b) * B.iz; yC = yOf(t.c) * C.iz;
          shadeAt = window.DraftFinishTexture.shadeAt;
        }
        // GLASS REFLECTS (glass-reflection.js): where in the picture each
        // corner looks from this eye, over z, like a texture.
        const GR = (!ST || ST.sky) && t.clear && t.refl && look.textures !== false ? window.DraftGlassReflection : null;
        if (GR) {
          // Where the pane looks into the picture from this eye (a mirror).
          const where = GR.seenFrom(t.refl, t.n, t.a, eye);
          const qa = where(t.a), qb = where(t.b), qc = where(t.c);
          sA = qa[0] * A.iz; sB = qb[0] * B.iz; sC = qc[0] * C.iz;
          yA = qa[1] * A.iz; yB = qb[1] * B.iz; yC = qc[1] * C.iz;
        }
        // ANTIQUE DRAFT'S HATCHING: the sides turned from the light ruled
        // over in fine pen lines, one way on a side turned left and the
        // other on one turned right, crossed where it is darkest. Laid on
        // the picture, a few pixels apart (more on a bigger photo). The
        // ground is left clean.
        const HT = ST && ST.hatch && !inside && !t.clear && !(info[t.id] && info[t.id].group === 'ground') && lam < ST.hatch.light ? ST.hatch : null;
        let hatchAt = null;
        if (HT) {
          const hs = size ? Math.max(1, Math.min(W, H) / 700) : dpr;
          const gap = Math.max(3, HT.gap * hs), pen = Math.max(1, 0.9 * hs);
          const dir = sn * (n.x * view.right.x + n.y * view.right.y + n.z * view.right.z) >= 0 ? 1 : -1;
          const dark = 1 - HT.ink * (0.65 + 0.35 * (1 - lam / HT.light));
          const cross = lam < HT.cross;
          const on = u => { const m = u % gap; return (m < 0 ? m + gap : m) < pen; };
          hatchAt = (x, y) => (on(x + dir * y) || (cross && on(x - dir * y)) ? dark : 1);
        }
        const rf = window.DraftHouseMesh.GLASS_REFLECT, rk = 1 - rf;
        // Barycentric weights from the edge functions, stepped a pixel at a time.
        const e0dx = (B.y - C.y) * inv, e0dy = (C.x - B.x) * inv;
        const e1dx = (C.y - A.y) * inv, e1dy = (A.x - C.x) * inv;
        const e2dx = (A.y - B.y) * inv, e2dy = (B.x - A.x) * inv;
        const px0 = x0 + 0.5, py0 = y0 + 0.5;
        // HOW MANY FEET A PIXEL COVERS, worked out AT EACH PIXEL, along the
        // wall and up it apart (jb, 1 Dec 2026: the siding "goes off and on
        // ... looks like triangle ... keep them all solid up close"). It
        // was one figure per triangle, from the triangle's middle, and
        // spread both ways by the slant: a long wall seen at an angle has
        // its far triangle's middle much further off than the near one's,
        // so one triangle kept its laps and the other lost them along the
        // diagonal. Now the fade follows the real distance pixel by pixel,
        // evenly across the wall, and a lap line (which runs along the
        // wall) only thins when the laps really crowd UP the screen; seeing
        // the wall at a slant no longer wipes them.
        let dSx = 0, dSy = 0, dYx = 0, dYy = 0, dZx = 0, dZy = 0;
        if (tx) {
          dSx = e0dx * sA + e1dx * sB + e2dx * sC; dSy = e0dy * sA + e1dy * sB + e2dy * sC;
          dYx = e0dx * yA + e1dx * yB + e2dx * yC; dYy = e0dy * yA + e1dy * yB + e2dy * yC;
          dZx = e0dx * A.iz + e1dx * B.iz + e2dx * C.iz; dZy = e0dy * A.iz + e1dy * B.iz + e2dy * C.iz;
        }
        let w0r = ((B.x - px0) * (C.y - py0) - (B.y - py0) * (C.x - px0)) * inv;
        let w1r = ((C.x - px0) * (A.y - py0) - (C.y - py0) * (A.x - px0)) * inv;
        let w2r = ((A.x - px0) * (B.y - py0) - (A.y - py0) * (B.x - px0)) * inv;
        const EPS = -1e-7;
        for (let y = y0; y <= y1; y += 1) {
          let w0 = w0r, w1 = w1r, w2 = w2r;
          let idx = y * W + x0;
          for (let x = x0; x <= x1; x += 1, idx += 1) {
            if (w0 >= EPS && w1 >= EPS && w2 >= EPS) {
              const iz = w0 * A.iz + w1 * B.iz + w2 * C.iz;
              if (iz > depth[idx]) {
                if (t.mask) {
                  depth[idx] = iz; owner[idx] = 0;
                  pix[idx] = behind ? behind[idx] : pix[idx];
                } else if (!t.clear && tx) {
                  const sv = (w0 * sA + w1 * sB + w2 * sC) / iz, yv = (w0 * yA + w1 * yB + w2 * yC) / iz;
                  const gsx = (dSx - sv * dZx) / iz, gsy = (dSy - sv * dZy) / iz;
                  const gyx = (dYx - yv * dZx) / iz, gyy = (dYy - yv * dZy) / iz;
                  let q = shadeAt(tx.finish, sv, yv, Math.sqrt(gsx * gsx + gsy * gsy), null, Math.sqrt(gyx * gyx + gyy * gyy));
                  // In a line style the pattern is only its joints, in light grey.
                  if (ST && ST.texture != null) q = q >= 1 ? 1 : 1 - (1 - q) * ST.texture;
                  if (hatchAt) q *= hatchAt(x, y);
                  depth[idx] = iz; owner[idx] = t.id;
                  if (lit) light[idx] = lamB;
                  pix[idx] = perPixel ? colourAt(w0, w1, w2, iz, q)
                    : ((255 << 24) | (Math.min(255, b * q) << 16) | (Math.min(255, g * q) << 8) | Math.min(255, r * q)) >>> 0;
                } else if (!t.clear) {
                  depth[idx] = iz; owner[idx] = t.id;
                  if (lit) light[idx] = lamB;
                  const hq = hatchAt ? hatchAt(x, y) : 1;
                  pix[idx] = perPixel ? colourAt(w0, w1, w2, iz, hq) : hq === 1 ? word
                    : ((255 << 24) | (Math.round(b * hq) << 16) | (Math.round(g * hq) << 8) | Math.round(r * hq)) >>> 0;
                } else {
                  // SEE-THROUGH: half sky-blue glass over what is behind
                  // it (GLASS_SHOW), and no depth kept, so the room beyond
                  // still shows.
                  const v = pix[idx];
                  let gr = r, gg0 = g, gb = b;
                  if (GR) {
                    const q = GR.at((w0 * sA + w1 * sB + w2 * sC) / iz, GR.ease((w0 * yA + w1 * yB + w2 * yC) / iz));
                    gr = r * rk + Math.min(255, q[0] * k) * rf;
                    gg0 = g * rk + Math.min(255, q[1] * k) * rf;
                    gb = b * rk + Math.min(255, q[2] * k) * rf;
                  }
                  const rr = Math.round((v & 255) * keep + gr * show);
                  const gg = Math.round(((v >>> 8) & 255) * keep + gg0 * show);
                  const bl = Math.round(((v >>> 16) & 255) * keep + gb * show);
                  pix[idx] = ((255 << 24) | (bl << 16) | (gg << 8) | rr) >>> 0;
                }
              }
            }
            w0 += e0dx; w1 += e1dx; w2 += e2dx;
          }
          w0r += e0dy; w1r += e1dy; w2r += e2dy;
        }
        if (ST && ST.edges && !inside) {
          if (t.edges[0]) inkEdge(A, B, t.a, t.b, t.id);
          if (t.edges[1]) inkEdge(B, C, t.b, t.c, t.id);
          if (t.edges[2]) inkEdge(C, A, t.c, t.a, t.id);
        } else if (!ST && look.edges && !inside) {
          if (t.edges[0]) lines.push(A, B, t.id);
          if (t.edges[1]) lines.push(B, C, t.id);
          if (t.edges[2]) lines.push(C, A, t.id);
        }
        }
      }

      // The edges, darkened in where nothing nearer covers them. An edge
      // shows where its own face won the pixel or one beside it (the face
      // it bounds is right there), or where nothing stands more than
      // EDGE_SLACK_FT in front of it.
      //
      // jb, 30 Nov 2026 (TIMBER, zoomed out): "the stairs are showing
      // through too.. shouldn't", and lines at the 2nd floor. The old test
      // let an edge through anything within 0.4% of its distance: 2" at
      // 40 ft but 8" at 160 ft, so from far off the stair's lines and the
      // inside walls' ends came through the outside wall. The slack is now
      // a fixed fraction of an inch, whatever the distance, and an edge
      // seen at a slant along its own face is kept by the face test.
      const thick = size ? Math.max(1, Math.round(Math.min(W, H) / 500)) : Math.max(1, Math.round(dpr));
      // REALISTIC's trees (jb's photos, backdrop.js): standing round the lot,
      // clear of the house and off to the sides of its front, each a
      // picture turned to the eye, hidden by what stands nearer, with a
      // soft shadow on the lawn.
      function plant(view, focal, cx, cy, sun, weather, gibli) {
        const BD = window.DraftBackdrop, pics = gibli ? BD.gibliStanding() : BD.standing();
        if (!houseBox || look.trees === false) return;
        const fr = window.DraftViewerCamera.basis({ ...camera, yaw: look.frontYaw || 0 }).forward;
        const fl = Math.hypot(fr.x, fr.z) || 1;
        const F = { x: -fr.x / fl, z: -fr.z / fl }, Sd = { x: -F.z, z: F.x };   // out the front; along it
        const mx = (houseBox.x0 + houseBox.x1) / 2, mz = (houseBox.z0 + houseBox.z1) / 2;
        let hw = 0, hd = 0;
        [[houseBox.x0, houseBox.z0], [houseBox.x1, houseBox.z0], [houseBox.x0, houseBox.z1], [houseBox.x1, houseBox.z1]].forEach(([x, z]) => {
          hw = Math.max(hw, Math.abs((x - mx) * Sd.x + (z - mz) * Sd.z));
          hd = Math.max(hd, Math.abs((x - mx) * F.x + (z - mz) * F.z));
        });
        // [picture, feet along the front (+ right), feet out the front (- behind), height]
        // jb, 7 Dec 2026: the trees "are still too close they bring me out
        // of the 'emmersion'" -- "move them back so they are just a bit
        // bigger than the background ones by maybe 30% max", "blur the
        // details kindof like the other ones but not as blurred", "maybe
        // more trees when they re back there". So no tree near the lot:
        // all stand past where the camera can zoom out to, sized against
        // the tallest trees in the far strip, softened and hazed. None out
        // the front.
        const CAM = window.DraftViewerCamera;
        const base = Math.min(1500, Math.max(450, CAM.reach ? CAM.reach({ fov: 40 }) : 800)) + 250;
        const STRIP = Math.tan((92 / 2048) * Math.PI / 2) * 0.93;   // far strip's tallest trees, height / distance
        // GIBLI plants its own painted trees: mostly big round ones, some
        // poplars, and flowering bushes (kept low: a bush is not a tree).
        const KINDS = gibli ? ['tree-round', 'tree-round', 'tree-poplar', 'tree-round', 'bush'] : ['tree-maple', 'tree-oak', 'tree-spruce', 'tree-birch'];
        const LOW = gibli ? { bush: 0.3, 'tree-round': 0.75, 'tree-poplar': 0.85 } : {};
        // jb, 7 Dec 2026: "randomize the more forwards trees maybe have a
        // couple clumps of a few trees and then some double and singles and
        // put some a bit futher back and some a bit futher back from that
        // too", and "just a few maybe up closer like about 130% the size of
        // the bigger ones". So the trees come in groups -- clumps of 3-6,
        // doubles, singles -- each group in its own stretch of the arc round
        // the back and sides, at one of three depths, and four lone trees nearer, standing about 1.3 times the biggest of the
        // rest. Seeded, so the same lot every frame and every visit.
        let seed = 0x7ee5;
        const rnd = () => {
          seed = (seed + 0x6D2B79F5) | 0;
          let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        const pickKind = () => KINDS[(rnd() * KINDS.length) | 0];
        const BANDS = [base, base + 260, base + 560];
        const groups = [];
        [5, 4, 3, 6, 4, 7].forEach(n => groups.push({ n, band: 1 + ((rnd() * 2) | 0) }));      // clumps, mid and far
        for (let k = 0; k < 7; k += 1) groups.push({ n: 2, band: (rnd() * 3) | 0 });    // doubles
        for (let k = 0; k < 10; k += 1) groups.push({ n: 1, band: (rnd() * 3) | 0 });    // singles
        for (let k = 0; k < 4; k += 1) groups.push({ n: 1, near: true });               // the few up closer
        // shuffle, so the near ones and the clumps fall anywhere round the arc
        for (let k = groups.length - 1; k > 0; k -= 1) { const j = (rnd() * (k + 1)) | 0; [groups[k], groups[j]] = [groups[j], groups[k]]; }
        const LOT = [];
        const ARC0 = 40, ARC = 280, slot = ARC / groups.length;
        groups.forEach((g, gi) => {
          const mid = ARC0 + slot * (gi + 0.2 + 0.6 * rnd());
          const d0 = g.near ? base - 40 - 80 * rnd() : BANDS[g.band] + 60 * (rnd() - 0.5);
          const lead = pickKind();   // a clump is mostly one kind
          for (let m = 0; m < g.n; m += 1) {
            const spread = g.n > 1 ? (m - (g.n - 1) / 2) * (1.3 + 1.0 * rnd()) : 0;   // degrees, side by side
            const ang = (mid + spread) * Math.PI / 180;
            let d = d0 + (g.n > 1 ? 70 * (rnd() - 0.5) : 0);
            const kind = g.n > 2 && rnd() < 0.7 ? lead : pickKind();
            let size = g.near ? 1.25 * 1.3 * (0.95 + 0.1 * rnd()) : 0.9 + 0.35 * rnd();   // x the strip's tallest
            // GIBLI (jb, 12 Dec 2026: "some of the individual trees forward
            // closer to us and some back not all in a line some a little
            // smaller further some a little bigger closer but not too far in
            // either direction"): each tree at its own depth, from about two
            // thirds of the way in to a little past the far band, and a tree
            // nearer looks a little bigger, a tree farther a little smaller.
            if (gibli) {
              d = base * (0.62 + 0.7 * Math.pow(rnd(), 0.9));
              size *= Math.pow(base / d, 0.45);
            }
            LOT.push([kind, Math.sin(ang) * d, Math.cos(ang) * d, d * STRIP * size]);
          }
        });
        const items = [];
        LOT.forEach(([k, a, b, h]) => {
          const pic = pics[k];
          if (!pic) return;
          const P = { x: mx + Sd.x * a + F.x * b, y: gradeY, z: mz + Sd.z * a + F.z * b };
          const q = view.toCamera(P);
          const hh = h * (LOW[k] || 1);
          items.push({ pic, P, h: hh, w: hh * pic.W / pic.H, q, d: Math.hypot(a, b) });
        });
        if (!items.length) return;
        // A softer copy of each picture, halved and halved again (alpha
        // weighted, so the leaves' edges don't go dark), for the blur.
        const mips = pic => {
          if (pic.mips) return pic.mips;
          const out = [{ W: pic.W, H: pic.H, px: pic.px }];
          for (let lv = out[0]; lv.H > 6;) {
            const w = Math.max(1, lv.W >> 1), h = Math.max(1, lv.H >> 1), px = new Uint32Array(w * h);
            for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
              let r = 0, g = 0, bl = 0, al = 0;
              for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
                const c = lv.px[Math.min(lv.H - 1, y * 2 + dy) * lv.W + Math.min(lv.W - 1, x * 2 + dx)], ca = c >>> 24;
                r += (c & 255) * ca; g += ((c >>> 8) & 255) * ca; bl += ((c >>> 16) & 255) * ca; al += ca;
              }
              px[y * w + x] = al ? (((al / 4) << 24) | (Math.round(bl / al) << 16) | (Math.round(g / al) << 8) | Math.round(r / al)) >>> 0 : 0;
            }
            lv = { W: w, H: h, px };
            out.push(lv);
          }
          pic.mips = out;
          return out;
        };
        // Then the trees, far to near: read from a copy about half as fine
        // as the screen and smoothed between its pixels, hazed a little
        // less than the far strip.
        const HZ = [206, 220, 234];
        // The far strip sits dropped below the true horizon when looking
        // down (backdrop.js paintScene). Stand these along the strip's foot,
        // a touch in front of it (a third of how far below the true horizon
        // their own foot would be, at most 2% of the picture), so they grow out of the strip rather
        // than float over it or sit out on the lawn.
        const vf = view.forward, vfl = Math.hypot(vf.x, vf.z) || 1;
        const hq = view.toCamera({ x: view.eye.x + vf.x / vfl * 1e5, y: view.eye.y, z: view.eye.z + vf.z / vfl * 1e5 });
        const yTrue = hq.z > 0 ? cy - hq.y * focal / hq.z : null;
        const down = Math.asin(Math.max(-1, Math.min(1, -vf.y))) * 180 / Math.PI;
        const drop = 0.12 * H * Math.max(0, Math.min(1, down / 20));
        const sink = BD.stripSink ? BD.stripSink(focal) : 0;   // the strip's foot, sunk into the lawn
        items.sort((m, n) => n.q.z - m.q.z).forEach(t => {
          if (t.q.z <= near) return;
          const iz = 1 / t.q.z, sx = cx + t.q.x * focal * iz, sy0 = cy - t.q.y * focal * iz,
            footLine = yTrue == null ? sy0 : yTrue + drop + sink + Math.min(0.02 * H, Math.max(0, sy0 - yTrue) / 3),
            // GIBLI: a nearer tree stands on its own spot in the meadow, down
            // from the hills' foot, so they don't all stand in one line.
            // (the painted horizon is dropped below the true one, so a nearer
            // tree's foot is brought down with it, by how near it stands)
            nearK = gibli ? Math.max(0, Math.min(1, (base * 1.05 - t.d) / (base * 0.43))) : 0,
            sy = gibli ? Math.max(sy0, footLine + nearK * 0.07 * H) : footLine;
          const hp = t.h * focal * iz, wp = t.w * focal * iz;
          const x0 = Math.max(0, Math.floor(sx - wp / 2)), x1 = Math.min(W - 1, Math.ceil(sx + wp / 2));
          const y0 = Math.max(0, Math.floor(sy - hp)), y1 = Math.min(H - 1, Math.ceil(sy));
          if (x0 > x1 || y0 > y1 || hp < 2) return;
          const all = mips(t.pic);
          let pic = all[0];
          for (const lv of all) if (lv.H >= hp * 0.45) pic = lv;
          const sc = pic.H / hp, hz = Math.min(0.12, 0.85 * (1 - Math.exp(-t.q.z / 2600)) * 0.45);
          const at = (tx, ty) => pic.px[Math.max(0, Math.min(pic.H - 1, ty)) * pic.W + Math.max(0, Math.min(pic.W - 1, tx))];
          for (let y = y0; y <= y1; y += 1) {
            const fy = (y + 0.5 - (sy - hp)) * sc - 0.5, ty = Math.floor(fy), vy = fy - ty;
            for (let x = x0; x <= x1; x += 1) {
              const i = y * W + x;
              if (depth[i] >= iz) continue;
              const fx = (x + 0.5 - (sx - wp / 2)) * sc - 0.5, tx = Math.floor(fx), vx = fx - tx;
              let r = 0, g = 0, bl = 0, al = 0;
              for (const [c, k] of [[at(tx, ty), (1 - vx) * (1 - vy)], [at(tx + 1, ty), vx * (1 - vy)], [at(tx, ty + 1), (1 - vx) * vy], [at(tx + 1, ty + 1), vx * vy]]) {
                const ca = (c >>> 24) * k;
                r += (c & 255) * ca; g += ((c >>> 8) & 255) * ca; bl += ((c >>> 16) & 255) * ca; al += ca;
              }
              if (al < 0.08 * 255) continue;
              const a = al / 255, v = pix[i];
              r = r / al + (HZ[0] - r / al) * hz; g = g / al + (HZ[1] - g / al) * hz; bl = bl / al + (HZ[2] - bl / al) * hz;
              pix[i] = pack3((v & 255) * (1 - a) + r * a, ((v >>> 8) & 255) * (1 - a) + g * a, ((v >>> 16) & 255) * (1 - a) + bl * a);
              if (a > 0.5) { depth[i] = iz; owner[i] = TREE; }
            }
          }
        });
      }
      // RAINY: grey, wet and dim, with rain falling across the picture.
      // FRESH SNOW: a gentle dusting on everything facing up (roofs, deck,
      // sills), and flakes coming down. Seeded, so every frame is the same.
      function weatherPass(weather, horizon, sc) {
        const rnd = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
        const hz = horizon == null ? 0 : horizon;
        if (weather === 'rain') {
          for (let i = 0; i < W * H; i += 1) {
            if (!owner[i] && (i / W | 0) < hz) continue;   // the rain sky is grey already
            const v = pix[i], r = v & 255, g = (v >>> 8) & 255, b = (v >>> 16) & 255, l = r * 0.3 + g * 0.55 + b * 0.15;
            pix[i] = pack3(Math.min(255, (r * 0.62 + l * 0.38) * 0.74), Math.min(255, (g * 0.62 + l * 0.38) * 0.76), Math.min(255, (b * 0.62 + l * 0.38) * 0.82 + 6));
          }
          const n = Math.round(W * H / 900);
          for (let k = 0; k < n; k += 1) {
            const x0 = rnd(k, 1) * (W + 40) - 20, y0 = rnd(k, 2) * H, len = (14 + 26 * rnd(k, 3)) * sc, a = 0.16 + 0.2 * rnd(k, 4);
            for (let j = 0; j < len; j += 1) {
              const x = Math.round(x0 - j * 0.2), y = Math.round(y0 + j);
              if (x < 0 || x >= W || y < 0 || y >= H) continue;
              const i = y * W + x, v = pix[i];
              pix[i] = pack3((v & 255) * (1 - a) + 214 * a, ((v >>> 8) & 255) * (1 - a) + 220 * a, ((v >>> 16) & 255) * (1 - a) + 228 * a);
            }
          }
          if (look.flash) lightning(look.flash, hz, sc, rnd);
          return;
        }
        if (weather !== 'snow') return;
        for (let y = 0; y < H; y += 1) {
          for (let x = 0; x < W; x += 1) {
            const i = y * W + x, o = owner[i], f = o && info[o];
            // a roof is two-sided and may face either way round
            if (!f || f.glass || f.group === 'ground' || !f.n || (f.kind === 'roof' ? Math.abs(f.n.y) : f.n.y) < 0.35) continue;
            const c = Array.isArray(f.colour) ? f.colour : [160, 160, 160];
            const lc = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15 || 1;
            const v = pix[i], lp = (v & 255) * 0.3 + ((v >>> 8) & 255) * 0.55 + ((v >>> 16) & 255) * 0.15;
            const k = Math.max(0.7, Math.min(1.04, 0.15 + lp / lc));
            const cover = rnd(x, y) > 0.96 ? 0.6 : 0.94;   // a few dark specks: a dusting, not a blanket
            pix[i] = pack3((v & 255) * (1 - cover) + 238 * k * cover, ((v >>> 8) & 255) * (1 - cover) + 242 * k * cover, ((v >>> 16) & 255) * (1 - cover) + 250 * k * cover);
          }
        }
        const n = Math.round(W * H / 1400);
        for (let k = 0; k < n; k += 1) {
          const x0 = rnd(k, 7) * W, y0 = rnd(k, 8) * H, r = (0.6 + 1.6 * Math.pow(rnd(k, 9), 2)) * sc, a = 0.55 + 0.4 * rnd(k, 10);
          for (let y = Math.max(0, Math.floor(y0 - r)); y <= Math.min(H - 1, Math.ceil(y0 + r)); y += 1) {
            for (let x = Math.max(0, Math.floor(x0 - r)); x <= Math.min(W - 1, Math.ceil(x0 + r)); x += 1) {
              const d = Math.hypot(x - x0, y - y0) / r;
              if (d >= 1) continue;
              const i = y * W + x, v = pix[i], al = a * (1 - d * d);
              pix[i] = pack3((v & 255) * (1 - al) + 252 * al, ((v >>> 8) & 255) * (1 - al) + 252 * al, ((v >>> 16) & 255) * (1 - al) + 255 * al);
            }
          }
        }
      }
      // LIGHTNING (jb, 6 Dec 2026: "not that often and use a different
      // each time"): viewer.js asks for a flash now and then with a fresh
      // seed; the whole picture lights up and a forked bolt drops from the
      // clouds to the horizon, a new shape every strike.
      function lightning(flash, hz, sc, rnd) {
        const seed = flash.seed | 0, glow = flash.glow == null ? 1 : flash.glow;
        let n = 0;
        const R = () => rnd(seed * 7919 + n * 104729, (seed >>> 7) ^ (n++ * 2654435761));
        // How near this strike is (0 far off .. 1 close): a near one is
        // thick and lights everything; a far one is a thin line and a glow.
        const r0 = R(), r1 = R();
        const near = flash.near != null ? flash.near : r0, at = flash.at != null ? flash.at : r1;
        const lift = (0.12 + 0.45 * near) * glow;
        for (let i = 0; i < W * H; i += 1) {
          const v = pix[i], top = (i / W | 0) < hz && !owner[i] ? 1.5 : 1;
          const k = lift * top;
          pix[i] = pack3(Math.min(255, (v & 255) * (1 + k) + 18 * k), Math.min(255, ((v >>> 8) & 255) * (1 + k) + 20 * k), Math.min(255, ((v >>> 16) & 255) * (1 + k) + 34 * k));
        }
        if (glow < 0.6 || hz <= 8) return;
        const bottom = Math.min(H - 1, hz + 2);
        // jb's bolts: one picked by the strike, flipped or not, standing on
        // the horizon, taller and brighter the nearer it is.
        const BL = window.DraftBackdrop.bolts && window.DraftBackdrop.bolts();
        if (BL && BL.length) {
          const pic = BL[(seed >>> 3) % BL.length], flip = (seed >>> 5) & 1;
          const bh = Math.max(20, Math.min(bottom, bottom * (0.4 + 0.75 * near))), bw = bh * pic.W / pic.H;
          const left = W * (0.05 + 0.9 * at) - bw / 2, top = bottom - bh, sh = pic.H / bh, bright = 0.65 + 0.35 * near;
          for (let y = Math.max(0, Math.floor(top)); y <= bottom; y += 1) {
            const ty = Math.min(pic.H - 1, ((y - top) * sh) | 0);
            for (let x = Math.max(0, Math.floor(left)); x <= Math.min(W - 1, Math.ceil(left + bw)); x += 1) {
              const i = y * W + x;
              if (owner[i]) continue;   // only in the sky: the house and trees stand in front
              let tx = ((x - left) * sh) | 0;
              if (tx < 0 || tx >= pic.W) continue;
              if (flip) tx = pic.W - 1 - tx;
              const c = pic.px[ty * pic.W + tx], a = (c >>> 24) / 255 * bright;
              if (a < 0.02) continue;
              const v = pix[i];
              pix[i] = pack3(Math.min(255, (v & 255) + (c & 255) * a), Math.min(255, ((v >>> 8) & 255) + ((c >>> 8) & 255) * a), Math.min(255, ((v >>> 16) & 255) + ((c >>> 16) & 255) * a));
            }
          }
          return;
        }
        const segs = [];
        const fork = (x, y, w, depth) => {
          while (y < bottom) {
            const step = (8 + 14 * R()) * sc;
            const nx = x + (R() - 0.5) * step * 1.4, ny = Math.min(bottom, y + step);
            segs.push([x, y, nx, ny, w]);
            if (depth < 2 && R() < 0.12) fork(nx, ny, w * 0.5, depth + 1);
            if (depth > 0 && R() < 0.08) return;
            x = nx; y = ny;
          }
        };
        fork(W * (0.05 + 0.9 * at), 0, (0.7 + 2.4 * near) * sc, 0);
        const dab = (x, y, r, c, a) => {
          for (let yy = Math.max(0, Math.floor(y - r)); yy <= Math.min(H - 1, Math.ceil(y + r)); yy += 1) {
            for (let xx = Math.max(0, Math.floor(x - r)); xx <= Math.min(W - 1, Math.ceil(x + r)); xx += 1) {
              const i = yy * W + xx;
              if (owner[i] || yy > bottom) continue;   // only in the sky: the house stands in front
              const d = Math.hypot(xx - x, yy - y) / r;
              if (d >= 1) continue;
              const al = a * (1 - d), v = pix[i];
              pix[i] = pack3((v & 255) * (1 - al) + c[0] * al, ((v >>> 8) & 255) * (1 - al) + c[1] * al, ((v >>> 16) & 255) * (1 - al) + c[2] * al);
            }
          }
        };
        [[7, [170, 180, 255], 0.12 + 0.14 * near], [1, [255, 255, 255], 0.7 + 0.3 * near]].forEach(([grow, c, a]) => segs.forEach(([x0, y0, x1, y1, w]) => {
          const len = Math.hypot(x1 - x0, y1 - y0);
          for (let t = 0; t <= len; t += 1) dab(x0 + (x1 - x0) * t / len, y0 + (y1 - y0) * t / len, w * grow * 0.5 + 0.6, c, a);
        }));
      }
      function lawn(view, focal, cx, cy, soft) {
        const BD = window.DraftBackdrop, f = view.forward, rt = view.right, up = view.up, e = view.eye;
        let lit = 0;
        for (let i = 0; i < W * H; i += 1) {
          const o = owner[i];
          if (o && info[o] && info[o].kind === 'ground' && info[o].group === 'ground') lit = Math.max(lit, (pix[i] >>> 8) & 255);
        }
        if (!lit) return;
        for (let y = 0; y < H; y += 1) {
          const vv = (cy - (y + 0.5)) / focal;
          for (let x = 0; x < W; x += 1) {
            const i = y * W + x, o = owner[i];
            if (!o || !info[o] || info[o].kind !== 'ground' || info[o].group !== 'ground') continue;
            const z = 1 / depth[i], uu = (x + 0.5 - cx) / focal;
            const dx = f.x + rt.x * uu + up.x * vv, dy = f.y + rt.y * uu + up.y * vv, dz = f.z + rt.z * uu + up.z * vv;
            const dl = Math.hypot(dx, dy, dz), dist = z * dl;
            const c = BD.grassAt(e.x + dx * z, e.z + dz * z, dist / focal / Math.max(0.08, Math.abs(dy) / dl) * 0.4, dist);
            let k = Math.min(1.1, ((pix[i] >>> 8) & 255) / lit);
            // GIBLI: a soft painted shadow on the meadow, cool lilac, not near black
            if (soft && k < 0.98) {
              const s2 = 1 - (1 - k) * 0.55;
              pix[i] = pack3(Math.min(255, (c & 255) * s2 + 22 * (1 - s2)), Math.min(255, ((c >>> 8) & 255) * s2 * 0.96), Math.min(255, ((c >>> 16) & 255) * s2 + 70 * (1 - s2)));
              continue;
            }
            pix[i] = pack3(Math.min(255, (c & 255) * k), Math.min(255, ((c >>> 8) & 255) * k), Math.min(255, ((c >>> 16) & 255) * k));
          }
        }
      }
      const ownsNear = (x, y, id) => {
        for (let dy = -1; dy <= 1; dy += 1) {
          const yy = y + dy;
          if (yy < 0 || yy >= H) continue;
          for (let dx = -1; dx <= 1; dx += 1) {
            const xx = x + dx;
            if (xx >= 0 && xx < W && owner[yy * W + xx] === id) return true;
          }
        }
        return false;
      };
      if (ST) {
        // WHITE MODEL: the soft shadow in every corner and crease
        // (ambient occlusion from the depth of the picture).
        // REALISTIC: the site grass wears the lawn photo, kept in its own
        // sun and shadow (each pixel's green over the sunlit grass's).
        if (photo && window.DraftBackdrop.photoReady()) {
          lawn(view, focal, cx, cy);
          plant(view, focal, cx, cy, ST.sun ? unit(ST.sun) : LIGHT, weather);
          if (weather !== 'sunny') weatherPass(weather, horizon, size ? Math.max(1, Math.min(W, H) / 700) : dpr);
        }
        // GIBLI: the site grass wears the painted meadow, its trees stand
        // round the lot, like REALISTIC's (jb's ChatGPT paintings).
        const gibliPics = !!(ST.gibli && scene && window.DraftBackdrop.gibliReady && window.DraftBackdrop.gibliReady());
        if (gibliPics) {
          lawn(view, focal, cx, cy, true);
          plant(view, focal, cx, cy, ST.sun ? unit(ST.sun) : LIGHT, 'sunny', true);
        }
        if (ST.ao) occlude(depth, pix, W, H, size ? Math.max(1, Math.min(W, H) / 700) : dpr);
        // SANDCASTLE: packed sand, a fine grain over every face.
        if (ST.grain) {
          for (let i = 0; i < W * H; i += 1) {
            if (!owner[i]) continue;
            let h = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d); h ^= h >>> 15; h = Math.imul(h, 0x165667b1); h ^= h >>> 13;
            const k = 1 + ST.grain * (((h >>> 0) / 4294967296) - 0.5) * 2, v = pix[i];
            pix[i] = pack3(Math.min(255, (v & 255) * k), Math.min(255, ((v >>> 8) & 255) * k), Math.min(255, ((v >>> 16) & 255) * k));
          }
        }
        // VAN GOGH, MONET: brushed over (paint-brush.js), then any ink.
        const sc = size ? Math.max(1, Math.min(W, H) / 700) : dpr;
        if (ST.brush && !look.quick && window.DraftPaintBrush) window.DraftPaintBrush.paint(ST.brush, pix, W, H, owner, sc, { scene: !!ST.scene, horizon });
        // The other artists (paint-artist.js): dots, blocks, prints, engraving.
        // PICASSO: the same house from turned cameras, for his shards to
        // borrow from (skipped while the house is being turned).
        const heavy = !!(ST.views && ST.views.length > 1);
        let views = null;
        if (heavy && !look.base && !look.quick) {
          views = [{ pix: pix.slice(), owner: owner.slice() }];
          ST.views.slice(1).forEach((turn, k) => {
            if (!alts[k]) alts[k] = { painter: create(document.createElement('canvas')), stale: true };
            const a = alts[k];
            if (a.stale) { a.painter.setFaces(lastFaces || []); a.stale = false; }
            a.painter.render({ ...camera, yaw: camera.yaw + turn[0], pitch: Math.max(-10, Math.min(80, camera.pitch + turn[1])) },
              { ...look, base: true }, { ...(size || {}), W, H });
            views.push(a.painter.grab());
          });
        }
        if (ST.filter && !look.base && !(heavy && look.quick) && window.DraftPaintArtist) window.DraftPaintArtist.paint(ST.filter, { pix, W, H, owner, depth, light, info, angle, s: sc, quick: !!look.quick, scene: !!ST.scene, horizon, views,
          focal, cx, turn: camera.yaw - (look.frontYaw || 0) });
        if (ST.edges) inkLines(ST, inked, { W, H, thick, depth, owner, pix, ownsNear, dpr: size ? Math.max(1, Math.min(W, H) / 700) : dpr });
        if (under) inkOver(ST, pix, under);
        // GIBLI: the whole picture on watercolour paper, faintly.
        if (ST.paper && window.DraftBackdrop && window.DraftBackdrop.paperOver) window.DraftBackdrop.paperOver(pix, W, H, ST.paper, size ? Math.max(1, Math.min(W, H) / 700) : dpr);
        ctx.putImageData(image, 0, 0);
        return drawn;
      }
      for (let i = 0; i < lines.length; i += 3) {
        const P = lines[i], Q = lines[i + 1], id = lines[i + 2];
        const steps = Math.ceil(Math.max(Math.abs(Q.x - P.x), Math.abs(Q.y - P.y)));
        if (!(steps >= 1) || steps > 20000) continue;
        for (let s = 0; s <= steps; s += 1) {
          const f = s / steps;
          const x = Math.floor(P.x + (Q.x - P.x) * f), y = Math.floor(P.y + (Q.y - P.y) * f);
          // Depth along the line in true feet (1/z runs straight on screen).
          const iz = P.iz + (Q.iz - P.iz) * f;
          if (x < 0 || x >= W || y < 0 || y >= H) continue;
          const at = depth[y * W + x];
          const seen = at <= iz || (1 / iz - 1 / at) < EDGE_SLACK_FT || ownsNear(x, y, id);
          if (!seen) continue;
          for (let oy = 0; oy < thick; oy += 1) {
            const yy = y + oy;
            if (yy >= H) continue;
            const idx = yy * W + x;
            const v = pix[idx];
            const rr = Math.round((v & 255) * 0.62);
            const gg = Math.round(((v >>> 8) & 255) * 0.62);
            const bl = Math.round(((v >>> 16) & 255) * 0.62);
            pix[idx] = ((255 << 24) | (bl << 16) | (gg << 8) | rr) >>> 0;
          }
        }
      }
      ctx.putImageData(image, 0, 0);
      return drawn;
    }

    // This painter's last picture and who owns each pixel (PICASSO's other views).
    const grab = () => ({ pix: pix.slice(), owner: owner.slice() });
    return { kind: 'plain', setFaces, render, grab, dispose() { tris = null; image = null; depth = null; pix = null; alts = []; } };
  }

  window.DraftPaintCanvas = Object.freeze({ create });
})();
