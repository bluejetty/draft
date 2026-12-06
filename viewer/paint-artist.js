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

  // ── PICASSO ──────────────────────────────────────────────────────────
  // jb, 6 Dec 2026: "for artist can you do Pablo Picasso and make a really
  // messed up 'deconstructed house'", "try to get the pablo picasso broken
  // up weird look as best as you can". The picture is broken into shards
  // (a Voronoi of seeded points, cut again by a few long slashes); every
  // shard shows the house from one of three viewpoints (B.views, drawn by
  // the painter from turned cameras), shifted, turned and scaled on its
  // own, shaded across like a plane of a cubist face, in his browns, ochres
  // and grey-blues, with heavy dark lines along the house's edges and many
  // of the shards' own.
  const P_PAL = [
    [204, 166, 96], [150, 106, 62], [104, 74, 50], [168, 96, 60], [222, 206, 168],
    [92, 108, 124], [138, 150, 156], [122, 124, 80], [182, 132, 112], [52, 46, 44],
  ];
  const P_BACK = [[186, 160, 116], [150, 138, 116], [120, 124, 128], [204, 186, 146], [160, 118, 84]];
  function picasso(B) {
    const { pix, W, H, owner, s } = B;
    const views = B.views && B.views.length ? B.views : [{ pix: pix.slice(), owner: owner.slice() }];
    const D = Math.min(W, H);
    // The shards: seeded points (spread over the picture, closer in the
    // middle where the house is) and four slashes right across.
    const N = 40;
    const seeds = [];
    for (let k = 0; k < N; k += 1) {
      const u = hash(k, 1, 77), v = hash(k, 2, 77);
      const pull = k < 30 ? 0.5 : 1.1;
      seeds.push({ x: W * (0.5 + (u - 0.5) * pull), y: H * (0.5 + (v - 0.5) * pull) });
    }
    const slashes = [];
    for (let k = 0; k < 4; k += 1) {
      const a = hash(k, 3, 78) * Math.PI, cx = W * (0.3 + 0.4 * hash(k, 4, 78)), cy = H * (0.3 + 0.4 * hash(k, 5, 78));
      slashes.push({ nx: Math.cos(a), ny: Math.sin(a), d: Math.cos(a) * cx + Math.sin(a) * cy });
    }
    const regionAt = (x, y) => {
      let best = 0, bd = Infinity;
      for (let k = 0; k < N; k += 1) {
        const dx = x - seeds[k].x, dy = y - seeds[k].y, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = k; }
      }
      let bits = 0;
      for (let k = 0; k < slashes.length; k += 1) if (x * slashes[k].nx + y * slashes[k].ny > slashes[k].d) bits |= 1 << k;
      return best * 16 + bits;
    };
    // Each shard's own way of seeing.
    const looks = new Map();
    const lookOf = key => {
      let L = looks.get(key);
      if (L) return L;
      const k = key >> 4, seed = seeds[k];
      const h = i => hash(key, i, 91);
      const ang = (h(1) - 0.5) * 0.5, sc = 0.88 + 0.3 * h(2);
      const fa = h(3) * Math.PI * 2;
      L = {
        view: h(4) < 0.4 ? 0 : 1 + Math.floor(h(5) * (views.length - 1)) % Math.max(1, views.length - 1),
        cx: seed.x, cy: seed.y,
        ox: (h(6) - 0.5) * 0.08 * W, oy: (h(7) - 0.5) * 0.07 * H,
        cos: Math.cos(ang) / sc, sin: Math.sin(ang) / sc,
        dir: [Math.cos(fa), Math.sin(fa)], tone: 0.88 + 0.3 * h(8),
        back: P_BACK[Math.floor(h(9) * P_BACK.length)],
        flat: h(10) < 0.06,   // now and then a shard of plain colour
      };
      L.view = Math.min(views.length - 1, L.view);
      looks.set(key, L);
      return L;
    };
    const reg = new Int32Array(W * H);
    const out = new Uint32Array(W * H);
    const step = Math.max(1, Math.round(1.6 * s));
    const ink = [34, 28, 26];
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const i = y * W + x, key = regionAt(x, y), L = lookOf(key);
        reg[i] = key;
        // Where in its view this shard looks: turned and scaled about its
        // seed, and slid.
        const dx = x - L.cx - L.ox, dy = y - L.cy - L.oy;
        const sx = Math.round(L.cx + dx * L.cos - dy * L.sin), sy = Math.round(L.cy + dx * L.sin + dy * L.cos);
        const V = views[L.view];
        let c, id = 0, edge = false;
        if (sx >= 0 && sy >= 0 && sx < W && sy < H && !L.flat) {
          const j = sy * W + sx;
          id = V.owner[j];
          c = rgb(V.pix[j]);
          const ex = Math.min(W - 1, sx + step), ey = Math.min(H - 1, sy + step);
          edge = V.owner[sy * W + ex] !== id || V.owner[ey * W + sx] !== id;
        }
        if (!id) c = L.back;
        else {
          const l = (c[0] + c[1] + c[2]) / 3;
          c = nearest(c.map(v => l + (v - l) * 0.8), P_PAL);
        }
        // Shaded across, as one plane of a cubist face.
        const f = ((x - L.cx) * L.dir[0] + (y - L.cy) * L.dir[1]) / (D * 0.35);
        const k = L.tone * Math.max(0.62, Math.min(1.22, 1 + f * 0.35));
        c = [c[0] * k, c[1] * k, c[2] * k];
        if (edge) c = ink;
        out[i] = pack(c[0], c[1], c[2]);
      }
    }
    // Heavy lines along most of the shards' own edges.
    const w = Math.max(1, Math.round(1.8 * s));
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const i = y * W + x, a = reg[i];
        let other = -1;
        for (let d = 1; d <= w && other < 0; d += 1) {
          if (x + d < W && reg[i + d] !== a) other = reg[i + d];
          else if (y + d < H && reg[i + d * W] !== a) other = reg[i + d * W];
        }
        if (other < 0) continue;
        const lo = Math.min(a, other), hi = Math.max(a, other);
        if (hash(lo, hi, 5) < 0.7) out[i] = pack(ink[0], ink[1], ink[2]);
      }
    }
    pix.set(out);
  }

  // ── DALI ─────────────────────────────────────────────────────────────
  // jb, 6 Dec 2026: "Salvador Dali, where stuff melts can you figure
  // something out like that?". The house sags like warm wax: every level
  // line bows down a little more toward the bottom, and here and there it
  // runs down in long rounded drips past its own foot; it stands on a bare
  // ochre plain under a deep blue sky going gold at the horizon, with the
  // long shadows of a low sun (paint-canvas.js, from the shadow map).
  function dali(B) {
    const { pix, W, H, owner, info, s } = B;
    const hz = Number.isFinite(B.horizon) ? Math.max(0, Math.min(H, B.horizon)) : H * 0.45;
    // The site's grass is the dream plain too.
    const plainAt = y => {
      const t = Math.max(0, Math.min(1, (y - hz) / Math.max(1, H - hz)));
      return mix([214, 170, 108], [146, 98, 56], Math.pow(t, 0.7));
    };
    const src = pix.slice(), own = owner.slice();
    for (let i = 0; i < src.length; i += 1) {
      const id = own[i], f = id ? info[id] : null;
      if (f && f.group === 'ground' && f.kind !== 'dirt') {
        const c = rgb(src[i]), l = lum(c) / 140;
        const p = plainAt((i / W) | 0);
        src[i] = pack(p[0] * l, p[1] * l, p[2] * l);
        own[i] = -1;   // the plain does not melt
      }
    }
    // How far the house reaches up and down the picture.
    let top = H, bot = 0;
    for (let i = 0; i < own.length; i += 1) if (own[i] > 0) { const y = (i / W) | 0; if (y < top) top = y; if (y > bot) bot = y; }
    const hh = Math.max(1, bot - top);
    // The drips: a few columns where the wax runs, each its own length and
    // width, rounded at the tip.
    const drips = [];
    for (let k = 0; k < 16; k += 1) {
      drips.push({ x: W * (0.15 + 0.7 * hash(k, 1, 33)), w: W * (0.006 + 0.018 * hash(k, 2, 33)), len: 0.08 + 0.26 * hash(k, 3, 33) });
    }
    const dripAt = x => {
      let m = 0;
      for (const d of drips) { const u = (x - d.x) / d.w; m = Math.max(m, d.len * Math.exp(-u * u)); }
      return m;
    };
    const sag = new Float32Array(W), drip = new Float32Array(W);
    for (let x = 0; x < W; x += 1) {
      sag[x] = 0.05 + 0.04 * Math.sin(x / W * 9.4 + 1.3) + 0.03 * Math.sin(x / W * 23 + 0.4);
      drip[x] = dripAt(x);
    }
    const back = new Uint8Array(W * H);   // sky and plain, where the figures may stand
    for (let y = 0; y < H; y += 1) {
      const skyT = Math.max(0, Math.min(1, y / Math.max(1, hz)));
      const sky = skyT < 0.6 ? mix([34, 58, 118], [96, 128, 170], skyT / 0.6) : mix([96, 128, 170], [240, 196, 128], (skyT - 0.6) / 0.4);
      for (let x = 0; x < W; x += 1) {
        const i = y * W + x;
        // How far down this pixel's paint has run: more toward the foot.
        const t = Math.max(0, (y - top) / hh);
        const m = hh * (sag[x] * Math.min(1, t) + drip[x] * t * t);
        const sway = 0.012 * W * Math.sin(y / H * 7 + x / W * 3) * Math.min(1, t);
        const sx = Math.round(x - sway), sy = Math.round(y - m);
        let c = null;
        if (sx >= 0 && sy >= 0 && sx < W && sy < H && own[sy * W + sx] > 0) {
          c = rgb(src[sy * W + sx]);
          // A warm, waxy sheen down the long runs.
          const r = Math.min(1, m / (hh * 0.25));
          c = [c[0] * (1 + 0.08 * r) + 6, c[1] * (1 + 0.03 * r), c[2] * (1 - 0.05 * r)];
        } else if (own[i] < 0) c = rgb(src[i]);
        else if (y < hz) { c = sky; back[i] = 1; }
        else { c = plainAt(y); back[i] = 1; }
        pix[i] = pack(c[0], c[1], c[2]);
      }
    }
    daliFigures(B, back, hz);
  }

  // ── DALI'S DREAM FIGURES ──────────────────────────────────────────────
  // jb, 6 Dec 2026: "put some salvador dali type figures in the background
  // like clocks giraffes elephant ... make a digital clock maybe too ...
  // give it a twist", "weird animals". Out on the plain round the house,
  // each fixed to its own bearing from the house's front, so they wheel
  // past as the house turns: an elephant on long stilt legs, a giraffe with
  // drawers in its side, a snail whose shell is a clock, and a digital
  // clock melting over a stone block, showing the time. Drawn only on the
  // sky and plain, never over the house; each casts a long shadow away
  // from the low sun.
  function daliFigures(B, back, hz) {
    const { pix, W, H, s } = B;
    const focal = B.focal || H, cx = B.cx != null ? B.cx : W / 2, turn = B.turn || 0;
    const put = (x, y, c, a = 1) => {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = y * W + x;
      if (!back[i]) return;
      if (a >= 1) { pix[i] = pack(c[0], c[1], c[2]); return; }
      const v = rgb(pix[i]);
      pix[i] = pack(v[0] + (c[0] - v[0]) * a, v[1] + (c[1] - v[1]) * a, v[2] + (c[2] - v[2]) * a);
    };
    const poly = (pts, c, a) => {
      let y0 = Infinity, y1 = -Infinity;
      pts.forEach(p => { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.ceil(y1)); y += 1) {
        const xs = [];
        for (let k = 0; k < pts.length; k += 1) {
          const p = pts[k], q = pts[(k + 1) % pts.length];
          if ((p[1] <= y + 0.5) !== (q[1] <= y + 0.5)) xs.push(p[0] + (y + 0.5 - p[1]) / (q[1] - p[1]) * (q[0] - p[0]));
        }
        xs.sort((m, n) => m - n);
        for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(W - 1, Math.floor(xs[k + 1] - 0.5)); x += 1) put(x, y, c, a);
      }
    };
    const ell = (ex, ey, rx, ry, c, a) => {
      const pts = [];
      for (let k = 0; k < 28; k += 1) { const t = k / 28 * Math.PI * 2; pts.push([ex + Math.cos(t) * rx, ey + Math.sin(t) * ry]); }
      poly(pts, c, a);
    };
    const line = (x0, y0, x1, y1, w, c) => {
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2;
      poly([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], c);
    };
    const shadow = (gx, gy, len, wid) => poly([[gx - wid, gy], [gx + wid, gy], [gx + len + wid * 0.4, gy + wid * 0.35], [gx + len - wid * 0.4, gy + wid * 0.5]], [70, 40, 20], 0.35);

    // Where a figure at bearing `deg` from the house front, `far` (0 at the
    // horizon .. 1 close), stands on screen, and how many pixels a unit is.
    const at = (deg, far, size) => {
      let rel = ((deg - turn) % 360 + 540) % 360 - 180;
      if (Math.abs(rel) > 75) return null;
      const x = cx - Math.tan(rel * Math.PI / 180) * focal;
      const y = hz + (H - hz) * far * 0.5;
      const k = size * H / 100 * (0.5 + far * 1.5);
      return { x, y, k };
    };
    const DARK = [62, 50, 46], LIT = [120, 98, 84];

    // The elephant on stilts.
    const elephant = ({ x, y, k }) => {
      const L = 7;
      shadow(x, y, 9 * k, 1.2 * k);
      [[-0.8, -0.5], [-0.35, -0.2], [0.35, 0.25], [0.8, 0.55]].forEach(([a, b]) => {
        line(x + a * k, y - (L + 0.2) * k, x + a * k * 0.7 + b * k, y - L * 0.5 * k, 0.12 * k + 1, DARK);
        line(x + a * k * 0.7 + b * k, y - L * 0.5 * k, x + a * k * 1.2, y, 0.1 * k + 1, DARK);
      });
      ell(x, y - (L + 0.7) * k, 1.3 * k, 0.75 * k, DARK);
      ell(x - 0.3 * k, y - (L + 0.95) * k, 0.9 * k, 0.35 * k, LIT, 0.5);
      ell(x + 1.3 * k, y - (L + 0.95) * k, 0.5 * k, 0.48 * k, DARK);
      ell(x + 1.05 * k, y - (L + 0.95) * k, 0.38 * k, 0.55 * k, LIT, 0.8);
      line(x + 1.7 * k, y - (L + 0.9) * k, x + 2.1 * k, y - (L - 0.3) * k, 0.22 * k + 1, DARK);
      line(x + 2.1 * k, y - (L - 0.3) * k, x + 1.9 * k, y - (L - 0.9) * k, 0.16 * k + 1, DARK);
      // a little tower carried on its back
      poly([[x - 0.35 * k, y - (L + 1.4) * k], [x + 0.35 * k, y - (L + 1.4) * k], [x + 0.2 * k, y - (L + 3.2) * k], [x - 0.2 * k, y - (L + 3.2) * k]], [214, 190, 150]);
    };

    // The giraffe with drawers in its side.
    const giraffe = ({ x, y, k }) => {
      const G = [204, 146, 72], SP = [128, 76, 40];
      shadow(x, y, 7 * k, 1 * k);
      [-0.8, -0.4, 0.5, 0.9].forEach(a => line(x + a * k, y - 2.6 * k, x + a * k * 1.05, y, 0.18 * k + 1, G));
      ell(x, y - 2.9 * k, 1.25 * k, 0.55 * k, G);
      line(x + 0.9 * k, y - 3.1 * k, x + 1.9 * k, y - 7 * k, 0.45 * k + 1, G);
      ell(x + 2.15 * k, y - 7.1 * k, 0.5 * k, 0.24 * k, G);
      line(x + 1.9 * k, y - 7.3 * k, x + 1.85 * k, y - 7.7 * k, 0.08 * k + 1, SP);
      [[-0.6, -2.95], [0.1, -3.1], [0.5, -2.7], [1.2, -4.3], [1.5, -5.6]].forEach(([a, b]) => ell(x + a * k, y + b * k, 0.17 * k, 0.12 * k, SP));
      // the drawers, half open
      [[-0.55, -2.75], [0.2, -2.75]].forEach(([a, b]) => {
        poly([[x + a * k, y + b * k], [x + (a + 0.55) * k, y + b * k], [x + (a + 0.65) * k, y + (b + 0.32) * k], [x + (a + 0.1) * k, y + (b + 0.32) * k]], [92, 54, 30]);
        ell(x + (a + 0.35) * k, y + (b + 0.17) * k, 0.05 * k + 0.5, 0.05 * k + 0.5, [236, 210, 140]);
      });
    };

    // The snail whose shell is a clock, its face sagging.
    const snail = ({ x, y, k }) => {
      shadow(x, y, 5 * k, 1.4 * k);
      poly([[x - 2 * k, y], [x + 2.6 * k, y], [x + 2.4 * k, y - 0.5 * k], [x - 1.6 * k, y - 0.6 * k]], [150, 132, 104]);
      line(x + 2.1 * k, y - 0.5 * k, x + 2.4 * k, y - 1.6 * k, 0.08 * k + 1, [120, 104, 80]);
      line(x + 2.3 * k, y - 0.5 * k, x + 2.8 * k, y - 1.4 * k, 0.08 * k + 1, [120, 104, 80]);
      const sx = x, sy = y - 1.7 * k, R = 1.3 * k;
      ell(sx, sy, R * 1.05, R, [176, 140, 64]);
      // the face, drooping into a drip on one side
      ell(sx, sy, R * 0.85, R * 0.8, [244, 236, 214]);
      poly([[sx + R * 0.2, sy + R * 0.6], [sx + R * 0.75, sy + R * 0.3], [sx + R * 0.7, sy + R * 1.5], [sx + R * 0.45, sy + R * 1.65]], [244, 236, 214]);
      for (let h = 0; h < 12; h += 1) {
        const t = h / 12 * Math.PI * 2;
        line(sx + Math.sin(t) * R * 0.66, sy - Math.cos(t) * R * 0.62, sx + Math.sin(t) * R * 0.76, sy - Math.cos(t) * R * 0.72, 0.05 * k + 1, [40, 34, 30]);
      }
      line(sx, sy, sx + R * 0.1, sy - R * 0.5, 0.07 * k + 1, [40, 34, 30]);
      line(sx, sy, sx + R * 0.45, sy + R * 0.9, 0.05 * k + 1, [40, 34, 30]);
    };

    // The digital clock melting over a stone block, showing the time.
    const clock = ({ x, y, k }) => {
      shadow(x, y, 6 * k, 2 * k);
      const bw = 2.2 * k, bh = 1.5 * k, bd = 0.6 * k;
      poly([[x - bw, y], [x + bw, y], [x + bw, y - bh], [x - bw, y - bh]], [176, 160, 130]);
      poly([[x - bw, y - bh], [x + bw, y - bh], [x + bw - bd, y - bh - bd * 0.6], [x - bw - bd, y - bh - bd * 0.6]], [206, 192, 160]);
      // the clock: lying on top, its front sagging down over the edge in drips
      const top = y - bh - bd * 0.6, cl = x - 1.9 * k, cr = x + 1.2 * k;
      poly([[cl, top + 0.1 * k], [cr, top + 0.1 * k], [cr - 0.25 * k, top - 0.35 * k], [cl - 0.25 * k, top - 0.35 * k]], [30, 30, 34]);
      const sag = [];
      for (let q = 0; q <= 20; q += 1) {
        const u = q / 20, xx = cl + (cr - cl) * u;
        const drop = (0.9 + 0.5 * Math.sin(u * 7.5) + 0.7 * Math.exp(-(((u - 0.7) / 0.08) ** 2))) * k;
        sag.push([xx, y - bh + drop]);
      }
      poly([[cl, top + 0.1 * k], [cr, top + 0.1 * k], ...sag.reverse()], [30, 30, 34]);
      // the digits (now), red, sliding down as the face sags
      const now = new Date(), txt = String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
      const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
      const dw = 0.45 * k, dh = 0.8 * k, red = [236, 52, 40];
      [...txt].forEach((ch, n) => {
        const ox = cl + 0.25 * k + n * 0.68 * k + (n > 1 ? 0.25 * k : 0);
        const slide = 0.25 * k * Math.sin(n * 1.7 + 0.5) + 0.15 * k * n;
        const oy = top + 0.25 * k + slide, w = 0.07 * k + 1;
        const S = { a: [0, 0, 1, 0], b: [1, 0, 1, 0.5], c: [1, 0.5, 1, 1], d: [0, 1, 1, 1], e: [0, 0.5, 0, 1], f: [0, 0, 0, 0.5], g: [0, 0.5, 1, 0.5] };
        [...SEG[ch]].forEach(sg => { const v = S[sg]; line(ox + v[0] * dw, oy + v[1] * dh, ox + v[2] * dw, oy + v[3] * dh, w, red); });
      });
      ell(cl + 1.62 * k, top + 0.5 * k, 0.06 * k + 1, 0.06 * k + 1, red);
      ell(cl + 1.62 * k, top + 0.8 * k, 0.06 * k + 1, 0.06 * k + 1, red);
    };

    // A fish on butterfly wings, drifting in the sky.
    const fish = ({ x, y, k }) => {
      const B1 = [70, 110, 150], WG = [232, 150, 60], WE = [60, 40, 30];
      poly([[x - 0.2 * k, y], [x - 1.9 * k, y - 2.1 * k], [x - 2.4 * k, y - 0.9 * k], [x - 0.6 * k, y + 0.2 * k]], WG, 0.9);
      poly([[x + 0.2 * k, y], [x + 1.6 * k, y - 2.3 * k], [x + 2.3 * k, y - 1.1 * k], [x + 0.6 * k, y + 0.2 * k]], WG, 0.9);
      ell(x - 1.6 * k, y - 1.3 * k, 0.3 * k, 0.3 * k, WE, 0.8);
      ell(x + 1.5 * k, y - 1.4 * k, 0.3 * k, 0.3 * k, WE, 0.8);
      ell(x, y + 0.2 * k, 1.5 * k, 0.55 * k, B1);
      ell(x - 0.2 * k, y + 0.05 * k, 1.1 * k, 0.22 * k, [150, 190, 214], 0.6);
      poly([[x + 1.3 * k, y + 0.2 * k], [x + 2.2 * k, y - 0.4 * k], [x + 2.1 * k, y + 0.85 * k]], B1);
      ell(x - 0.95 * k, y + 0.05 * k, 0.12 * k + 0.5, 0.12 * k + 0.5, [250, 246, 230]);
      ell(x - 0.95 * k, y + 0.05 * k, 0.06 * k + 0.5, 0.06 * k + 0.5, [20, 20, 24]);
    };

    // Where each one stands: bearing from the house front, how near
    // (0 horizon .. 1 close), size. The set comes round again behind the
    // house so turning finds more of them.
    [[elephant, 8, 0.02, 3], [giraffe, 45, 0.03, 3], [snail, 44, 0.5, 1.8], [clock, 4, 0.55, 2],
      [elephant, 230, 0.03, 2.2], [giraffe, 160, 0.02, 2.6], [snail, 125, 0.45, 1.6], [clock, 200, 0.5, 1.9],
      [clock, 290, 0.45, 1.9], [giraffe, 320, 0.03, 2.4]].forEach(([draw, deg, far, size]) => {
      const p = at(deg, far, size);
      if (p) draw(p);
    });
    [[19, 0.25, 4.5], [150, 0.3, 4], [265, 0.2, 4.5]].forEach(([deg, up, size]) => {
      const p = at(deg, 0, size);
      if (p) fish({ x: p.x, y: hz * (1 - up * 2.2), k: p.k });
    });
  }

  const FILTERS = { seurat, mondrian, hokusai, hopper, lichtenstein, escher, picasso, dali };
  function paint(name, B) {
    const f = FILTERS[name];
    if (f) f(B);
  }

  window.DraftPaintArtist = Object.freeze({ paint, FILTERS: Object.keys(FILTERS) });
})();
