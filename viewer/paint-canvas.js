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
    if (ST.outline) {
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
    const thick = B.thick;
    const RS = window.DraftRenderStyle;
    inked.forEach(e => {
      const P = e.P, Q = e.Q;
      const dx = Q.x - P.x, dy = Q.y - P.y;
      const len = Math.hypot(dx, dy);
      if (!(len >= 0.5) || len > 20000) return;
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
          const off = st.at(t);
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

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let tris = null;   // [{ a, b, c, edges:[ab,bc,ca], n, twoSided, colour, mid }]
    let image = null, depth = null, pix = null, owner = null;

    function setFaces(faces) {
      const M = window.DraftHouseMesh;
      tris = [];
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
        const tex = f.tex && f.finish && WT && window.DraftFinishTexture
          ? { ...f.tex, finish: typeof f.finish === 'object' ? f.finish : WT.finishById(f.finish) } : null;
        const id = fi + 1;
        M.triangulate(f.pts).forEach(([i, j, k]) => {
          const a = f.pts[i], b = f.pts[j], c = f.pts[k];
          (clear ? late : tris).push({
            id, a, b, c, n, twoSided: !!f.twoSided, noBack: !!f.noBack, colour: f.colour, clear, tex, refl: clear ? f.refl || null : null,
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
        pix = new Uint32Array(image.data.buffer);
      }
    }

    // `size` ({ W, H } in pixels) draws at that exact size instead of the
    // canvas's size on screen: a picture for a sheet, made off screen.
    // `size.full` ({ W, H, x, y }) draws only a window of a bigger view:
    // the view is full.W x full.H and this picture is the W x H of it whose
    // top left sits at (x, y) -- the TAKE PHOTO frame (jb, 29 Nov 2026).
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
      const [br, bg, bb] = hexRgb(ST && ST.background ? ST.background : look.background);
      // Little-endian RGBA packed into one 32-bit word.
      pix.fill(((255 << 24) | (bb << 16) | (bg << 8) | br) >>> 0);
      depth.fill(0);   // 1/z: 0 is infinitely far, bigger is nearer
      owner.fill(0);   // which face won the pixel (its number + 1)
      if (!tris) { ctx.putImageData(image, 0, 0); return 0; }

      const view = window.DraftViewerCamera.basis(camera);
      const full = size && size.full ? size.full : null;
      const focal = ((full ? full.H : H) / 2) / Math.tan(camera.fov * Math.PI / 360);
      const cx = full ? full.W / 2 - full.x : W / 2, cy = full ? full.H / 2 - full.y : H / 2;
      const eye = view.eye;
      const near = Math.max(0.1, camera.dist / 500);
      const proj = p => {
        const q = view.toCamera(p);
        return { x: cx + q.x * focal / q.z, y: cy - q.y * focal / q.z, iz: 1 / q.z, z: q.z };
      };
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
        for (const t of parts) {
        const A = proj(t.a), B = proj(t.b), C = proj(t.c);
        if (A.z < near * 0.999 || B.z < near * 0.999 || C.z < near * 0.999) continue;
        const area = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
        if (Math.abs(area) < 1e-9) continue;
        const sn = facing < 0 ? -1 : 1;
        const lam = Math.min(1, Math.max(0, sn * (n.x * LIGHT.x + n.y * LIGHT.y + n.z * LIGHT.z))
          + BOUNCE * Math.max(0, -sn * n.y));
        // Glass shows the sky it catches, so a window on the shady side
        // stays blue instead of going grey: it takes little of the shading.
        const k = ST ? (t.clear ? 1 : 1 - ST.shade * (1 - Math.min(1, lam)))
          : t.clear ? 0.85 + 0.15 * lam : look.ambient + (1 - look.ambient) * lam;
        const base = ST ? (t.clear ? ST.glass : ST.fill) : t.colour;
        const cut = inside ? hexRgb(look.cutColour || '#000000') : null;
        const r = cut ? cut[0] : Math.min(255, Math.round(base[0] * k));
        const g = cut ? cut[1] : Math.min(255, Math.round(base[1] * k));
        const b = cut ? cut[2] : Math.min(255, Math.round(base[2] * k));
        const word = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
        const show = window.DraftHouseMesh.GLASS_SHOW, keep = 1 - show;
        const x0 = Math.max(0, Math.floor(Math.min(A.x, B.x, C.x)));
        const x1 = Math.min(W - 1, Math.ceil(Math.max(A.x, B.x, C.x)));
        const y0 = Math.max(0, Math.floor(Math.min(A.y, B.y, C.y)));
        const y1 = Math.min(H - 1, Math.ceil(Math.max(A.y, B.y, C.y)));
        if (x0 > x1 || y0 > y1) continue;
        drawn += 1;
        const inv = 1 / area;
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
        const GR = !ST && t.clear && t.refl && look.textures !== false ? window.DraftGlassReflection : null;
        if (GR) {
          // Where the pane looks into the picture from this eye (a mirror).
          const where = GR.seenFrom(t.refl, t.n, t.a, eye);
          const qa = where(t.a), qb = where(t.b), qc = where(t.c);
          sA = qa[0] * A.iz; sB = qb[0] * B.iz; sC = qc[0] * C.iz;
          yA = qa[1] * A.iz; yB = qb[1] * B.iz; yC = qc[1] * C.iz;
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
                if (!t.clear && tx) {
                  const sv = (w0 * sA + w1 * sB + w2 * sC) / iz, yv = (w0 * yA + w1 * yB + w2 * yC) / iz;
                  const gsx = (dSx - sv * dZx) / iz, gsy = (dSy - sv * dZy) / iz;
                  const gyx = (dYx - yv * dZx) / iz, gyy = (dYy - yv * dZy) / iz;
                  let q = shadeAt(tx.finish, sv, yv, Math.sqrt(gsx * gsx + gsy * gsy), null, Math.sqrt(gyx * gyx + gyy * gyy));
                  // In a line style the pattern is only its joints, in light grey.
                  if (ST) q = q >= 1 ? 1 : 1 - (1 - q) * ST.texture;
                  depth[idx] = iz; owner[idx] = t.id;
                  pix[idx] = ((255 << 24) | (Math.min(255, b * q) << 16) | (Math.min(255, g * q) << 8) | Math.min(255, r * q)) >>> 0;
                } else if (!t.clear) { depth[idx] = iz; owner[idx] = t.id; pix[idx] = word; } else {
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
        } else if (look.edges && !inside) {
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
        inkLines(ST, inked, { W, H, thick, depth, owner, pix, ownsNear, dpr: size ? Math.max(1, Math.min(W, H) / 700) : dpr });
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

    return { kind: 'plain', setFaces, render, dispose() { tris = null; image = null; depth = null; pix = null; } };
  }

  window.DraftPaintCanvas = Object.freeze({ create });
})();
