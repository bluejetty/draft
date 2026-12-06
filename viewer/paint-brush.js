// ARTIST STYLES -- the house painted in brush strokes (jb, 5 Dec 2026: "can
// we do different artist styles.. try vangough style and then monet style").
//
// The plain painter (paint-canvas.js) first paints the house in its own
// colours, as COLOUR does; this file then paints over that picture, stroke
// by stroke, reading each stroke's colour from it:
//
//   VAN GOGH  thick short strokes laid along the shapes (along each edge the
//             picture shows, and in one slant per face where there is none),
//             colours pushed bolder, the gaps between strokes dark blue, a
//             sky of swirling blues; dark blue outlines drawn after by hand
//             (paint-canvas.js inkLines).
//   MONET     small soft dabs in a lighter, chalkier colour, every dab a
//             little off in hue, violet in the shadows and warm in the
//             light, no lines at all, a hazy lilac-blue sky.
//
// The strokes sit on a grid of the picture with a seeded jitter, so a still
// picture never shimmers between frames; as the house turns the paint is
// laid again. Plain painter only (render-style.js plainOnly).
(function () {
  'use strict';
  if (window.DraftPaintBrush) return;

  // A seeded number 0..1 from three integers: the same cell gets the same
  // stroke every frame.
  const hash = (a, b, c) => {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const clamp = v => (v < 0 ? 0 : v > 255 ? 255 : v);
  const pack = (r, g, b) => ((255 << 24) | (clamp(Math.round(b)) << 16) | (clamp(Math.round(g)) << 8) | clamp(Math.round(r))) >>> 0;

  // The order the cells are painted in, shuffled once per picture size, so
  // strokes overlap every which way rather than row by row.
  let orderFor = null;
  function cellOrder(n) {
    if (orderFor && orderFor.length === n) return orderFor;
    const o = new Uint32Array(n);
    for (let i = 0; i < n; i += 1) o[i] = i;
    for (let i = n - 1; i > 0; i -= 1) {
      const j = Math.floor(hash(i, 17, 3) * (i + 1));
      const t = o[i]; o[i] = o[j]; o[j] = t;
    }
    orderFor = o;
    return o;
  }

  // ── THE TWO PAINTERS' HABITS ─────────────────────────────────────────
  // Stroke sizes: jb, 6 Dec 2026, after a tight version: "somewhere in
  // between about 60% to the left side" -- 60% of the way from the tight
  // strokes back to the first, bigger ones.
  const STYLE = {
    vangogh: {
      spacing: 2.9, len: [6.8, 13], radius: 1.7, alpha: 1, segments: 3, keepSides: true, clip: 'face', smooth: true,
      under(r, g, b) { return [r * 0.42 + 18, g * 0.42 + 26, b * 0.42 + 58]; },
      paint(r, g, b, j, lum) {
        // Bolder: away from grey, a little more contrast, and a touch
        // warmer in the light, bluer in the shade.
        const l = (r + g + b) / 3;
        const f = 1.65;
        let R = l + (r - l) * f, G = l + (g - l) * f, B = l + (b - l) * f;
        const c = 1.15, m = 128;
        R = m + (R - m) * c; G = m + (G - m) * c; B = m + (B - m) * c;
        const warm = (lum - 128) / 128;
        R += warm * 14; G += warm * 6; B -= warm * 14;
        const v = (j - 0.5) * 30;
        return [R + v, G + v, B + v * 0.8];
      },
      sky(x, y, W, H, j) {
        const t = y / H;
        const palette = t < 0.35
          ? [[30, 55, 140], [45, 82, 170], [80, 125, 200], [26, 44, 110]]
          : [[60, 105, 185], [95, 145, 210], [150, 185, 225], [205, 218, 228]];
        const c = palette[Math.floor(j * palette.length) % palette.length];
        return c;
      },
      // The swirl of the sky: a slow wave across, and a few whirls.
      skyAngle(x, y, W, H) {
        let vx = 1, vy = 0.35 * Math.sin(x / (W * 0.08) + y / (H * 0.2));
        const whirls = [[0.22, 0.16, 0.13], [0.62, 0.1, 0.1], [0.86, 0.3, 0.12], [0.08, 0.42, 0.09]];
        for (const [fx, fy, fr] of whirls) {
          const cx = fx * W, cy = fy * H, rad = fr * Math.max(W, H);
          const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
          if (d < rad && d > 1) {
            const w = (1 - d / rad) * 3.5;
            vx += (-dy / d) * w; vy += (dx / d) * w;
          }
        }
        return Math.atan2(vy, vx);
      },
      stars: true,
    },
    monet: {
      spacing: 2.9, len: [4.2, 8.4], radius: 2.6, alpha: 0.72, segments: 1, keepSides: false, skyStays: true, smooth: true, clip: 'house',
      under(r, g, b) { return [r * 0.8 + 45, g * 0.8 + 45, b * 0.8 + 44]; },
      paint(r, g, b, j, lum, j2, j3) {
        // Lighter, every dab a little off in hue; violet in the shadows
        // and warm in the light.
        let R = r * 0.86 + 34, G = g * 0.86 + 33, B = b * 0.86 + 32;
        if (lum < 120) { const k = (120 - lum) / 120; R += 10 * k; G -= 6 * k; B += 26 * k; }
        else { const k = (lum - 120) / 135; R += 14 * k; G += 8 * k; B -= 10 * k; }
        return [R + (j - 0.5) * 23, G + (j2 - 0.5) * 20, B + (j3 - 0.5) * 23];
      },
      sky(x, y, W, H, j) {
        const t = y / H;
        const palette = t < 0.4
          ? [[160, 192, 222], [184, 200, 230], [200, 188, 222], [214, 222, 236]]
          : [[214, 205, 228], [236, 214, 200], [224, 228, 232], [188, 208, 228]];
        return palette[Math.floor(j * palette.length) % palette.length];
      },
      skyAngle(x, y) { return 0.25 * Math.sin(x * 0.05 + y * 0.03); },
      stars: false,
    },
    // TOM THOMSON (jb, 6 Dec 2026: "maybe group of 7 ... Thom Thomson"):
    // his oil sketches on board -- broad, flat, square-ended strokes laid
    // straight, colours pushed strong and warm like the fall bush, the dark
    // board showing between, a sky in bands of turquoise, cream and rose,
    // and dark outlines round the shapes (paint-canvas.js inkLines).
    thomson: {
      spacing: 5.6, len: [8, 14], radius: 3.8, alpha: 1, segments: 1, keepSides: true, clip: 'face', smooth: true, flat: true,
      under(r, g, b) { return [r * 0.28 + 44, g * 0.24 + 30, b * 0.22 + 26]; },
      paint(r, g, b, j, lum, j2) {
        // Strong colour: away from grey, and a few bold steps, not a smooth
        // run; greens turn toward the gold and rust of the fall.
        const l = (r + g + b) / 3;
        let R = l + (r - l) * 1.9, G = l + (g - l) * 1.9, B = l + (b - l) * 1.9;
        if (G > R && G > B) { R += (G - R) * 0.45; B -= 12; }
        const step = v => Math.round(v / 38) * 38;
        R = step(R) + 10; G = step(G) + 6; B = step(B);
        R += (lum - 120) * 0.12; B -= (lum - 120) * 0.08;
        const v = (j - 0.5) * 34, w = (j2 - 0.5) * 18;
        return [R + v + w, G + v, B + v - w];
      },
      sky(x, y, W, H, j) {
        // Bands across the sky, wavering a little.
        const t = y / H + 0.04 * Math.sin(x / (W * 0.11));
        const bands = [
          [[40, 88, 140], [58, 112, 160], [34, 70, 120]],
          [[86, 160, 172], [112, 182, 184], [70, 140, 160]],
          [[232, 220, 184], [246, 232, 196], [222, 200, 168]],
          [[224, 158, 128], [236, 182, 140], [200, 128, 120]],
          [[112, 170, 184], [150, 196, 196], [96, 150, 172]],
        ];
        const b = bands[Math.min(bands.length - 1, Math.max(0, Math.floor(t * 1.6 * bands.length)))];
        return b[Math.floor(j * b.length) % b.length];
      },
      skyAngle(x, y, W) { return 0.12 * Math.sin(x / (W * 0.09) + y * 0.01); },
      stars: false,
    },
  };

  // Paints `pix` (the picture, W x H, little-endian RGBA words) over in
  // brush strokes of the named style. `owner` says which pixels are house
  // (non-zero) and which sky. `s` is the pixel scale (device pixel ratio).
  // `o.scene`: the picture behind the house is the SCENE (backdrop.js),
  // ground and sky, horizon at `o.horizon`; it is painted over from its own
  // colours, as the house is, rather than replaced by the painter's sky.
  function paint(name, pix, W, H, owner, s, o) {
    const P = STYLE[name];
    if (!P) return;
    const scene = !!(o && o.scene);
    const horizon = scene && Number.isFinite(o.horizon) ? o.horizon : -Infinity;
    const src = pix.slice();
    const lumAt = i => { const v = src[i]; return ((v & 255) * 0.3 + ((v >>> 8) & 255) * 0.59 + ((v >>> 16) & 255) * 0.11); };
    // The underpainting: what shows in the gaps between strokes.
    for (let i = 0; i < pix.length; i += 1) {
      const v = src[i];
      const u = owner[i] || scene ? P.under(v & 255, (v >>> 8) & 255, (v >>> 16) & 255)
        : P.under(...P.sky(i % W, (i / W) | 0, W, H, 0.5));
      pix[i] = pack(u[0], u[1], u[2]);
    }

    const sp = Math.max(1.5, P.spacing * s);
    const cols = Math.ceil(W / sp), rows = Math.ceil(H / sp);
    const order = cellOrder(cols * rows);
    const r0 = Math.max(1, P.radius * s);
    const gStep = Math.max(1, Math.round(2 * s));

    // Which way a stroke runs at (x, y): along the edge the picture shows
    // there, else the face's own slant (or the sky's swirl).
    const angleAt = (x, y, id, jit) => {
      // The ground of a SCENE is laid in long, nearly level strokes, the
      // way a field runs off to the horizon.
      if (!id) return y > horizon ? (jit - 0.5) * 0.35 + 0.08 * Math.sin(x * 0.03) : P.skyAngle(x, y, W, H);
      const xa = Math.max(0, x - gStep), xb = Math.min(W - 1, x + gStep);
      const ya = Math.max(0, y - gStep), yb = Math.min(H - 1, y + gStep);
      const gx = lumAt(y * W + xb) - lumAt(y * W + xa);
      const gy = lumAt(yb * W + x) - lumAt(ya * W + x);
      if (Math.abs(gx) + Math.abs(gy) > 14) return Math.atan2(gx, -gy) + (jit - 0.5) * 0.25;
      return Math.PI / 2 + (hash(id, 5, 9) - 0.5) * 1.2 + (jit - 0.5) * 0.5;
    };

    for (let k = 0; k < order.length; k += 1) {
      const cell = order[k];
      const cx = cell % cols, cy = (cell / cols) | 0;
      const j1 = hash(cx, cy, 1), j2 = hash(cx, cy, 2), j3 = hash(cx, cy, 3), j4 = hash(cx, cy, 4), j5 = hash(cx, cy, 5);
      let x = (cx + j1) * sp, y = (cy + j2) * sp;
      const ix = Math.min(W - 1, x | 0), iy = Math.min(H - 1, y | 0);
      const at = iy * W + ix;
      const id = owner[at];
      let col;
      if (id || scene) {
        let cr, cg, cb;
        if (P.smooth) {
          // MONET takes the colour of the patch, not of one pixel, so the
          // siding's laps and other fine lines melt into the paint.
          const d = Math.max(1, Math.round(r0));
          cr = 0; cg = 0; cb = 0; let n = 0;
          for (let qy = -1; qy <= 1; qy += 1) {
            for (let qx = -1; qx <= 1; qx += 1) {
              const sx = ix + qx * d, sy = iy + qy * d;
              if (sx < 0 || sy < 0 || sx >= W || sy >= H || owner[sy * W + sx] !== id) continue;
              const v = src[sy * W + sx];
              cr += v & 255; cg += (v >>> 8) & 255; cb += (v >>> 16) & 255; n += 1;
            }
          }
          if (n) { cr /= n; cg /= n; cb /= n; } else { const v = src[at]; cr = v & 255; cg = (v >>> 8) & 255; cb = (v >>> 16) & 255; }
        } else { const v = src[at]; cr = v & 255; cg = (v >>> 8) & 255; cb = (v >>> 16) & 255; }
        const l0 = cr * 0.3 + cg * 0.59 + cb * 0.11;
        // Open blue sky in a SCENE is the painter's own sky (VAN GOGH's
        // swirling blues, MONET's lilac haze, TOM THOMSON's bands); the
        // clouds, trees and grass are the scene's, in his paint.
        if (!id && iy < horizon && cb > cr + 20 && l0 < 222) {
          col = P.sky(ix, iy, W, H, j3);
          const v = (j4 - 0.5) * 18;
          col = [col[0] + v, col[1] + v, col[2] + v];
        } else col = P.paint(cr, cg, cb, j3, l0, j4, j5);
        // A few bright stars of paint in the sky (VAN GOGH).
        if (!id && P.stars && j5 > 0.996 && iy < Math.min(H * 0.45, horizon - 20 * s)) col = [240, 214, 96];
      } else {
        col = P.sky(ix, iy, W, H, j3);
        const v = (j4 - 0.5) * 18;
        col = [col[0] + v, col[1] + v, col[2] + v];
        // A few bright stars of paint in the sky (VAN GOGH).
        if (P.stars && j5 > 0.996 && iy < H * 0.45) col = [240, 214, 96];
      }
      const len = (P.len[0] + (P.len[1] - P.len[0]) * j4) * s;
      const r = r0 * (0.8 + 0.45 * j5);
      const seg = P.segments, step = Math.max(1, r * 0.7);
      const house = !!id;
      // Start half a stroke back, so the stroke is centred on its cell.
      let ang = angleAt(ix, iy, id, j5);
      x -= Math.cos(ang) * len / 2; y -= Math.sin(ang) * len / 2;
      const bristle = j1 * 6.28;
      for (let sgi = 0; sgi < seg; sgi += 1) {
        if (sgi) {
          const qx = Math.max(0, Math.min(W - 1, x | 0)), qy = Math.max(0, Math.min(H - 1, y | 0));
          const na = angleAt(qx, qy, owner[qy * W + qx] || (house ? id : 0), j5);
          // Keep turning the same way round (a stroke never doubles back).
          let d = na - ang;
          while (d > Math.PI / 2) d -= Math.PI;
          while (d < -Math.PI / 2) d += Math.PI;
          ang += d * 0.7;
        }
        const ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux;
        const n = Math.max(1, Math.round(len / seg / step));
        for (let st = 0; st < n; st += 1) {
          x += ux * step; y += uy * step;
          const ri = Math.ceil(r), bx = Math.round(x), by = Math.round(y);
          for (let dy = -ri; dy <= ri; dy += 1) {
            const py = by + dy;
            if (py < 0 || py >= H) continue;
            for (let dx = -ri; dx <= ri; dx += 1) {
              // TOM THOMSON's brush is flat and square-ended: a stamp as wide
              // as the brush across the stroke, only a little along it.
              if (P.flat ? Math.abs(dx * ux + dy * uy) > r * 0.55 || Math.abs(dx * nx + dy * ny) > r : dx * dx + dy * dy > r * r) continue;
              const px = bx + dx;
              if (px < 0 || px >= W) continue;
              const idx = py * W + px;
              // VAN GOGH keeps the house and the sky apart, so the house's
              // shape still reads under the paint.
              if (P.keepSides && (!!owner[idx]) !== house) continue;
              // TIGHTER (jb, 6 Dec 2026: "tighten the monet and vangough
              // patterns so they look a bit more realistic"): a stroke on
              // the house stays on its own face, so every window, board and
              // roof edge stays where it is.
              if (P.clip === 'face' && house && owner[idx] !== id) continue;
              // MONET's dabs may run from one face onto the next, softening
              // the house's own edges, but never out into the sky.
              if (P.clip === 'house' && house && !owner[idx]) continue;
              // MONET's sky dabs stay off the house; the house's spill
              // softly over its edges.
              if (P.skyStays && !house && owner[idx]) continue;
              // Bristles: thin light and dark streaks along the stroke.
              const o = dx * nx + dy * ny;
              const b = 1 + 0.13 * Math.sin(o * 2.4 / s + bristle);
              const a = P.alpha;
              const v = pix[idx];
              pix[idx] = pack(
                (v & 255) * (1 - a) + col[0] * b * a,
                ((v >>> 8) & 255) * (1 - a) + col[1] * b * a,
                ((v >>> 16) & 255) * (1 - a) + col[2] * b * a);
            }
          }
        }
      }
    }
  }

  window.DraftPaintBrush = Object.freeze({ paint, STYLES: Object.keys(STYLE) });
})();
