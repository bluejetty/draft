// MORE ARTIST STYLES -- the plain painter's picture made over in the manner
// of a painter or printmaker (jb, 6 Dec 2026: "put a rendering style as
// 'ARTIST' ... lets get some other distinctive artist styles in there",
// and "those other ones you pick look like a good idea"):
//
//   SEURAT        the whole picture in small dots of pure colour on a cream
//                 ground, a few dots of a neighbouring hue among them, so
//                 the colour mixes in the eye.
//   MONDRIAN      every face one flat block -- mostly white, some red,
//                 yellow and blue, by finish and the way it faces -- ruled
//                 off in heavy black lines.
//   HOKUSAI       a woodblock print: the colours cut down to a printer's few
//                 inks (Prussian blue, indigo, sand, rust, pine), the sky
//                 shading from deep blue at the top into the paper, the
//                 grain of the block showing, Prussian-blue key lines.
//   HOPPER        hard late-day sun and long shadows (paint-canvas.js, from
//                 the shadow map), quiet flat colour; here only the canvas.
//   LICHTENSTEIN  pop art: flat primary colours, the shade in Ben-Day dots,
//                 a dotted sky, heavy black inking.
//   ESCHER        a black-and-white engraving: the shade cut in fine lines
//                 that run along each face, crossing where it is darker.
//
// Each reads the picture (`pix`) and what the painter kept of it: which face
// won each pixel (`owner`), the light on it (`light`, 0-255), each face's own
// colour and group (`info`) and the slant it runs at on screen (`angle`).
// Everything is seeded by place, so a still picture never shimmers.
(function () {
  'use strict';
  if (window.DraftPaintArtist) return;

  const hash = (a, b, c) => {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const clamp = v => (v < 0 ? 0 : v > 255 ? 255 : v);
  const pack = (r, g, b) => ((255 << 24) | (clamp(Math.round(b)) << 16) | (clamp(Math.round(g)) << 8) | clamp(Math.round(r))) >>> 0;
  const rgb = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255];
  const lum = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  const hueOf = c => {
    const [r, g, b] = c, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 0;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
    return h < 0 ? h + 360 : h;
  };
  // A colour turned round the colour wheel by `deg` (about its grey).
  const turn = (c, deg) => {
    const a = deg * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
    const k = 1 / 3, sq = Math.sqrt(k);
    const m = [
      cs + (1 - cs) * k, k * (1 - cs) - sq * sn, k * (1 - cs) + sq * sn,
      k * (1 - cs) + sq * sn, cs + k * (1 - cs), k * (1 - cs) - sq * sn,
      k * (1 - cs) - sq * sn, k * (1 - cs) + sq * sn, cs + k * (1 - cs),
    ];
    return [c[0] * m[0] + c[1] * m[1] + c[2] * m[2], c[0] * m[3] + c[1] * m[4] + c[2] * m[5], c[0] * m[6] + c[1] * m[7] + c[2] * m[8]];
  };
  const nearest = (c, pal) => {
    let best = pal[0], bd = Infinity;
    for (const p of pal) {
      const dr = c[0] - p[0], dg = c[1] - p[1], db = c[2] - p[2];
      const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  };

  let orderFor = null;
  function cellOrder(n) {
    if (orderFor && orderFor.length === n) return orderFor;
    const o = new Uint32Array(n);
    for (let i = 0; i < n; i += 1) o[i] = i;
    for (let i = n - 1; i > 0; i -= 1) {
      const j = Math.floor(hash(i, 23, 7) * (i + 1));
      const t = o[i]; o[i] = o[j]; o[j] = t;
    }
    orderFor = o;
    return o;
  }

  // ── SEURAT ───────────────────────────────────────────────────────────
  function seurat(B) {
    const { pix, W, H, s, owner } = B;
    const src = pix.slice();
    const ground = pack(238, 228, 204);
    pix.fill(ground);
    const sp = Math.max(2.4, 3.6 * s);
    const cols = Math.ceil(W / sp), rows = Math.ceil(H / sp);
    const order = cellOrder(cols * rows);
    for (let k = 0; k < order.length; k += 1) {
      const cell = order[k];
      const cx = cell % cols, cy = (cell / cols) | 0;
      const j1 = hash(cx, cy, 1), j2 = hash(cx, cy, 2), j3 = hash(cx, cy, 3), j4 = hash(cx, cy, 4);
      const x = (cx + j1) * sp, y = (cy + j2) * sp;
      const ix = Math.min(W - 1, x | 0), iy = Math.min(H - 1, y | 0);
      let c = rgb(src[iy * W + ix]);
      // Purer colour: away from grey, a touch lighter.
      const l = (c[0] + c[1] + c[2]) / 3;
      const sat = Math.max(...c) - Math.min(...c);
      // A grey or a white he never mixed on the palette: it is warm and
      // cool dots side by side (orange and blue), greying in the eye.
      if (sat < 34 && owner[iy * W + ix]) c = j3 < 0.5 ? [l + 22, l + 4, l - 26] : [l - 22, l - 4, l + 26];
      else c = c.map(v => 128 + (l + (v - l) * 1.7 - 128) * 1.18 + 4);
      // Among the dots, some of a neighbouring hue and a few of the
      // complement, as Seurat laid them.
      if (j3 < 0.22) c = turn(c, j3 < 0.11 ? 28 : -28);
      else if (j3 > 0.95) c = mix(c, turn(c, 180), 0.55);
      const v = (j4 - 0.5) * 20;
      c = [c[0] + v, c[1] + v, c[2] + v];
      const word = pack(c[0], c[1], c[2]);
      const r = Math.max(1.3, 2.05 * s * (0.85 + 0.3 * j4)), ri = Math.ceil(r);
      for (let dy = -ri; dy <= ri; dy += 1) {
        const py = iy + dy;
        if (py < 0 || py >= H) continue;
        for (let dx = -ri; dx <= ri; dx += 1) {
          if (dx * dx + dy * dy > r * r) continue;
          const px = ix + dx;
          if (px >= 0 && px < W) pix[py * W + px] = word;
        }
      }
    }
  }

  // ── MONDRIAN ─────────────────────────────────────────────────────────
  const M_WHITE = [244, 240, 230], M_RED = [204, 34, 38], M_YELLOW = [246, 204, 32], M_BLUE = [30, 64, 150], M_GREY = [206, 206, 200];
  const M_PICK = [[M_WHITE, 0.5], [M_RED, 0.17], [M_YELLOW, 0.15], [M_BLUE, 0.13], [M_GREY, 0.05]];
  function mondrianColour(f) {
    if (f.group === 'ground') return [228, 226, 218];
    if (f.glass) return hashStr('g' + f.n.x.toFixed(1) + f.n.z.toFixed(1)) < 0.5 ? M_BLUE : M_YELLOW;
    // One colour for every face of one finish facing one way, so a wall
    // cut in pieces round its windows is still one block.
    const key = (f.colour || []).join(',') + '|' + f.n.x.toFixed(1) + ',' + f.n.y.toFixed(1) + ',' + f.n.z.toFixed(1);
    let u = hashStr(key);
    for (const [c, w] of M_PICK) { if (u < w) return c; u -= w; }
    return M_WHITE;
  }
  function hashStr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function mondrian(B) {
    const { pix, owner, info } = B;
    const words = new Map();
    for (let i = 0; i < pix.length; i += 1) {
      const id = owner[i];
      if (!id) continue;
      let w = words.get(id);
      if (w == null) {
        const f = info[id];
        const c = f ? mondrianColour(f) : M_WHITE;
        w = pack(c[0], c[1], c[2]);
        words.set(id, w);
      }
      pix[i] = w;
    }
  }

  // ── HOKUSAI ──────────────────────────────────────────────────────────
  const H_PAL = [
    [34, 52, 92], [52, 92, 148], [138, 174, 196], [236, 224, 196], [246, 240, 222],
    [212, 186, 140], [196, 150, 84], [170, 84, 56], [86, 112, 82], [146, 160, 120],
    [150, 150, 142], [52, 48, 50],
  ];
  const grain = (x, y, s) => {
    // The grain of the block: long wavering streaks across, and the paper's fibre.
    const g = Math.sin(x * 0.045 / s + Math.sin(y * 0.11 / s) * 2.2 + y * 0.9 / s) * 0.5 + 0.5;
    return 1 - 0.05 * g - 0.03 * hash(x, y, 9);
  };
  function hokusai(B) {
    const { pix, W, H, owner, s } = B;
    const top = [36, 64, 118], paper = [236, 224, 196];
    const hz = B.scene && Number.isFinite(B.horizon) ? B.horizon : null;
    for (let y = 0; y < H; y += 1) {
      // The sky: deep blue at the top, shading into the paper (bokashi).
      const f = Math.min(1, y / (H * 0.42));
      const sky = mix(top, paper, f * f * (3 - 2 * f));
      for (let x = 0; x < W; x += 1) {
        const i = y * W + x;
        let c;
        if (!owner[i] && hz == null) c = sky;
        else {
          c = rgb(pix[i]);
          const l = (c[0] + c[1] + c[2]) / 3;
          c = nearest(c.map(v => l + (v - l) * 1.25), H_PAL);
          // The SCENE in his inks: the sky still shades down from deep
          // blue at the top of the print.
          if (!owner[i] && y < hz) {
            const k = Math.max(0, 1 - y / Math.max(1, hz * 0.6));
            c = mix(c, top, k * k * 0.9);
          }
        }
        const g = grain(x, y, s);
        pix[i] = pack(c[0] * g, c[1] * g, c[2] * g);
      }
    }
  }

  // ── HOPPER ───────────────────────────────────────────────────────────
  // The light and shadow are the painter's own (a low sun, flat steps of
  // colour); the canvas adds its weave.
  function hopper(B) {
    const { pix, W, H, s } = B;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const i = y * W + x, c = rgb(pix[i]);
        const weave = 1 + 0.025 * (Math.sin(x * 1.9 / s) * Math.sin(y * 1.9 / s)) + 0.03 * (hash(x >> 1, y >> 1, 4) - 0.5);
        pix[i] = pack(c[0] * weave, c[1] * weave, c[2] * weave);
      }
    }
  }

  // ── LICHTENSTEIN ─────────────────────────────────────────────────────
  const L_RED = [226, 38, 40], L_YELLOW = [252, 214, 40], L_BLUE = [34, 96, 196], L_SKY = [120, 176, 236],
    L_GREEN = [60, 168, 80], L_WHITE = [255, 255, 255];
  function popColour(c) {
    const mx = Math.max(...c), mn = Math.min(...c), l = lum(c);
    if (mx - mn < 40) return l > 165 ? L_WHITE : l > 95 ? L_SKY : L_BLUE;
    const h = hueOf(c);
    if (h < 18 || h >= 320) return L_RED;
    if (h < 70) return l < 105 ? L_RED : L_YELLOW;
    if (h < 165) return L_GREEN;
    if (h < 205) return L_SKY;
    if (h < 265) return L_BLUE;
    return L_RED;
  }
  function lichtenstein(B) {
    const { pix, W, H, owner, light, info, s } = B;
    const sp = 6 * s, skySp = 7.5 * s;
    const cols = new Map();
    // A dot screen at 45 degrees: how far (in screens) (x, y) lies from the
    // nearest dot centre.
    const dotAt = (x, y, g) => {
      const u = (x + y) * 0.7071 / g, v = (x - y) * 0.7071 / g;
      const fu = u - Math.round(u), fv = v - Math.round(v);
      return Math.sqrt(fu * fu + fv * fv);
    };
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const i = y * W + x, id = owner[i];
        if (!id && B.scene) {
          // The SCENE in pop colours: the blue of the sky in pale dots on
          // white, clouds white, grass flat green, the trees dotted dark.
          const sc = rgb(pix[i]);
          let pc = popColour(sc);
          // The far trees, a dull dark green, read as green, not blue.
          if (pc === L_BLUE && sc[1] >= sc[2]) pc = L_GREEN;
          if (pc === L_SKY || pc === L_BLUE && y < (B.horizon || 0)) {
            const d = dotAt(x, y, skySp);
            const a = Math.max(0, Math.min(1, (0.3 - d) * skySp));
            pix[i] = pack(255 + (L_SKY[0] - 255) * a, 255 + (L_SKY[1] - 255) * a, 255 + (L_SKY[2] - 255) * a);
          } else if (lum(sc) < 95 && pc !== L_WHITE) {
            const d = dotAt(x, y, sp), a = Math.max(0, Math.min(1, (0.4 - d) * sp));
            const dc = pc.map(v => v * 0.38);
            pix[i] = pack(pc[0] + (dc[0] - pc[0]) * a, pc[1] + (dc[1] - pc[1]) * a, pc[2] + (dc[2] - pc[2]) * a);
          } else pix[i] = pack(pc[0], pc[1], pc[2]);
          continue;
        }
        if (!id) {
          // The sky: pale blue dots on white.
          const d = dotAt(x, y, skySp);
          const a = Math.max(0, Math.min(1, (0.3 - d) * skySp));
          pix[i] = pack(255 + (L_SKY[0] - 255) * a, 255 + (L_SKY[1] - 255) * a, 255 + (L_SKY[2] - 255) * a);
          continue;
        }
        let c = cols.get(id);
        if (!c) { const f = info[id]; c = popColour(f ? f.colour || [200, 200, 200] : [200, 200, 200]); cols.set(id, c); }
        const L = light[i];
        if (L > 220) { pix[i] = pack(c[0], c[1], c[2]); continue; }
        // In the shade: Ben-Day dots, bigger where it is darker. White
        // takes red dots, as the comic's faces did; the rest a dark of
        // their own colour.
        const rad = L > 175 ? 0.3 : 0.44;
        const dc = c === L_WHITE ? L_RED : c === L_SKY ? L_BLUE : c.map(v => v * 0.38);
        const d = dotAt(x, y, sp);
        const a = Math.max(0, Math.min(1, (rad - d) * sp));
        pix[i] = pack(c[0] + (dc[0] - c[0]) * a, c[1] + (dc[1] - c[1]) * a, c[2] + (dc[2] - c[2]) * a);
      }
    }
  }

  // ── ESCHER ───────────────────────────────────────────────────────────
  function escher(B) {
    const { pix, W, H, owner, angle, s } = B;
    const paper = [247, 244, 234], ink = [18, 18, 20];
    const sp = Math.max(2.2, 3.4 * s);
    // Ink of one set of engraved lines at slant a, for a tone t (0 light,
    // 1 dark): lines that swell as the tone deepens.
    const lineInk = (x, y, a, w) => {
      if (w <= 0) return 0;
      const u = (-x * Math.sin(a) + y * Math.cos(a)) / sp;
      const d = Math.abs(u - Math.round(u)) * sp;
      return Math.max(0, Math.min(1, w / 2 + 0.5 - d)) * Math.min(1, w);
    };
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const i = y * W + x, id = owner[i];
        let k;
        if (!id && B.scene) {
          // The SCENE engraved: level lines, as dark as the ground or sky.
          let t = 1 - lum(rgb(pix[i])) / 255;
          t = Math.max(0, Math.min(1, (t - 0.18) / 0.72));
          k = lineInk(x, y, 0, t * sp * 0.62);
          if (t > 0.5) k = Math.max(k, lineInk(x, y, Math.PI / 4, (t - 0.5) * sp * 1.1));
        } else if (!id) {
          // The sky: fine level lines, closer at the top, fading out.
          const t = Math.max(0, 0.32 - y / H * 0.75);
          k = lineInk(x, y, 0, t * sp * 0.5);
        } else {
          const c = rgb(pix[i]);
          let t = 1 - lum(c) / 255;
          t = Math.max(0, Math.min(1, (t - 0.1) / 0.78));
          let a = angle[id];
          if (Number.isNaN(a)) a = Math.PI / 4;
          k = lineInk(x, y, a, t * sp * 0.62);
          if (t > 0.42) k = Math.max(k, lineInk(x, y, a + Math.PI / 2, (t - 0.42) * sp * 0.9));
          if (t > 0.72) k = Math.max(k, lineInk(x, y, a + Math.PI / 4, (t - 0.72) * sp * 1.4));
        }
        pix[i] = pack(paper[0] + (ink[0] - paper[0]) * k, paper[1] + (ink[1] - paper[1]) * k, paper[2] + (ink[2] - paper[2]) * k);
      }
    }
  }

  const FILTERS = { seurat, mondrian, hokusai, hopper, lichtenstein, escher };
  function paint(name, B) {
    const f = FILTERS[name];
    if (f) f(B);
  }

  window.DraftPaintArtist = Object.freeze({ paint, FILTERS: Object.keys(FILTERS) });
})();
