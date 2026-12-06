// THE BACKGROUND behind the 3D house (jb, 6 Dec 2026: "can we have option to
// change the background color maybe have one with green bottom and blue sky
// and clouds above (maybe some trees) and then a black one, and then maybe a
// slate grey and the light grey and then white", and "make the white default
// background").
//
//   SCENE       green ground to the horizon, a blue sky with clouds, a line
//               of trees along the horizon. It turns with the camera: the
//               clouds and trees stay where they are in the world.
//   BLACK, SLATE, LIGHT GREY, WHITE   one flat colour.
//
// The plain painter paints SCENE (paint-canvas.js); WebGL shows the sky
// colour. The ARTIST painters paint this same scene over in their own
// style (render-style.js `scene`); MONDRIAN keeps his flat ground.
(function () {
  'use strict';
  if (window.DraftBackdrop) return;

  const KEY = 'draft-viewer-backdrop';
  const BACKDROPS = Object.freeze({
    scene: Object.freeze({ id: 'scene', label: 'SCENE', colour: '#bcd3ea' }),
    black: Object.freeze({ id: 'black', label: 'BLACK', colour: '#000000' }),
    slate: Object.freeze({ id: 'slate', label: 'SLATE', colour: '#4a5058' }),
    lightgrey: Object.freeze({ id: 'lightgrey', label: 'LIGHT GREY', colour: '#d9dde2' }),
    white: Object.freeze({ id: 'white', label: 'WHITE', colour: '#ffffff' }),
  });
  const DEFAULT = 'white';
  const of = id => BACKDROPS[id] || BACKDROPS[DEFAULT];
  const read = () => { try { const v = localStorage.getItem(KEY); return BACKDROPS[v] ? v : DEFAULT; } catch (e) { return DEFAULT; } };
  const write = v => { try { localStorage.setItem(KEY, v); } catch (e) { /* private window */ } };

  const hash = (a, b) => {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const pack = (r, g, b) => ((255 << 24) | (Math.max(0, Math.min(255, Math.round(b))) << 16)
    | (Math.max(0, Math.min(255, Math.round(g))) << 8) | Math.max(0, Math.min(255, Math.round(r)))) >>> 0;
  const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  const TAU = Math.PI * 2;
  const wrap = a => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; };

  const SKY_TOP = [88, 142, 212], SKY_LOW = [200, 222, 240];
  const GRASS_FAR = [150, 178, 120], GRASS_NEAR = [78, 128, 58];
  const TREE = [46, 82, 46], TREE_FAR = [108, 138, 112];

  // Paints the SCENE into `pix` (W x H little-endian RGBA words). `view` is
  // viewer-camera's basis; the picture's middle is (cx, cy) and `focal`
  // its focal length in pixels.
  // `win` ({ x, y, H }): this picture is a window of a bigger view (TAKE
  // PHOTO's frame), top left at (x, y) in a view H high, so the scene
  // falls on the same pixels as in the whole view.
  // REALISTIC's photo scene (jb, 6 Dec 2026: "REAL looking Trees sky
  // clouds etc and grass"): pictures jb had ChatGPT make, in viewer/real/.
  // Loaded on first ask; until they come the drawn SCENE stands in, and a
  // 'draft-backdrop-photo' event on window says to paint again.
  const BASE = (() => {
    const s = document.currentScript && document.currentScript.src;
    return s ? s.replace(/[^/]*$/, '') : '';
  })();
  const PHOTO_FILES = { sky: 'real/sky.jpg', trees: 'real/treeline.png', grass: 'real/grass.jpg' };
  const GRASS_FT = 5;   // feet one grass tile covers
  let photo = null, photoAsked = false;
  function pixelsOf(img) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    return { W: c.width, H: c.height, px: new Uint32Array(x.getImageData(0, 0, c.width, c.height).data.buffer) };
  }
  // The grass halved again and again (each level the average of four), so
  // far lawn reads as its true colour instead of glittering.
  function mipsOf(t) {
    const out = [t];
    let a = t;
    while (a.W > 1 && a.H > 1) {
      const W2 = a.W >> 1, H2 = a.H >> 1, px = new Uint32Array(W2 * H2);
      for (let y = 0; y < H2; y += 1) {
        for (let x = 0; x < W2; x += 1) {
          let r = 0, g = 0, b = 0;
          for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const v = a.px[(y * 2 + dy) * a.W + x * 2 + dx];
            r += v & 255; g += (v >>> 8) & 255; b += (v >>> 16) & 255;
          }
          px[y * W2 + x] = pack(r / 4, g / 4, b / 4);
        }
      }
      a = { W: W2, H: H2, px };
      out.push(a);
    }
    return out;
  }
  function loadPhoto() {
    if (photo) return photo;
    if (photoAsked || typeof Image === 'undefined') return null;
    photoAsked = true;
    const got = {};
    const keys = Object.keys(PHOTO_FILES);
    let left = keys.length;
    keys.forEach(k => {
      const img = new Image();
      img.onload = () => {
        try { got[k] = pixelsOf(img); } catch (e) { got[k] = null; }
        left -= 1;
        if (!left && got.sky && got.trees && got.grass) {
          got.mips = mipsOf(got.grass);
          photo = got;
          window.dispatchEvent(new Event('draft-backdrop-photo'));
        }
      };
      img.onerror = () => { left -= 1; };
      img.src = BASE + PHOTO_FILES[k];
    });
    return null;
  }
  const HAZE = [206, 220, 234];
  // The lawn's colour at (wx, wz) in feet, `ftPx` feet to a pixel, `dist`
  // feet off: the right halving of the grass, hazed with distance.
  function grassAt(wx, wz, ftPx, dist) {
    const P = photo;
    const L = Math.max(0, Math.min(P.mips.length - 1, Math.log2(Math.max(1e-6, ftPx * P.grass.W / GRASS_FT)) + 0.5 | 0));
    const m = P.mips[L];
    let u = (wx / GRASS_FT) % 1, v = (wz / GRASS_FT) % 1;
    if (u < 0) u += 1;
    if (v < 0) v += 1;
    const c = m.px[((v * m.H) | 0) * m.W + ((u * m.W) | 0)];
    const h = 1 - Math.exp(-dist / 900);
    return pack((c & 255) + (HAZE[0] - (c & 255)) * h, ((c >>> 8) & 255) + (HAZE[1] - ((c >>> 8) & 255)) * h, ((c >>> 16) & 255) + (HAZE[2] - ((c >>> 16) & 255)) * h);
  }

  // The photo scene: sky picture round the compass, lawn laid flat at
  // grade in true perspective, the tree strip along the horizon.
  function paintPhoto(pix, W, H, view, focal, cx, cy, ox, oy, yH, az, grade) {
    const P = photo, f = view.forward, rt = view.right, up = view.up, eye = view.eye;
    const S = P.sky, T = P.trees;
    const SKY_SPAN = 62 * Math.PI / 180;   // the sky picture's height, horizon up
    const hEye = Math.max(0.5, eye.y - grade);
    for (let y = 0; y < H; y += 1) {
      const vv = (cy - (y + 0.5)) / focal;
      const row = y * W;
      if (y < yH) {
        const e = Math.atan((yH - y) / focal);
        const sy = Math.max(0, Math.min(S.H - 1, (S.H - 1) * (1 - e / SKY_SPAN))) | 0;
        for (let x = 0; x < W; x += 1) {
          let u = az[x] / TAU;
          u -= Math.floor(u);
          pix[row + x] = S.px[sy * S.W + ((u * S.W) | 0)] | 0xff000000;
        }
        continue;
      }
      for (let x = 0; x < W; x += 1) {
        const uu = (x + 0.5 - cx) / focal;
        const dx = f.x + rt.x * uu + up.x * vv, dy = f.y + rt.y * uu + up.y * vv, dz = f.z + rt.z * uu + up.z * vv;
        if (dy >= -1e-4) { pix[row + x] = pack(HAZE[0], HAZE[1], HAZE[2]); continue; }
        const t = hEye / -dy, dl = Math.hypot(dx, dy, dz), dist = t * dl;
        // feet a pixel covers on the lawn, stretched by the slant
        const ftPx = dist / focal / Math.max(0.08, -dy / dl);
        pix[row + x] = grassAt(eye.x + dx * t, eye.z + dz * t, ftPx * 0.4, dist);
      }
    }
    // The tree strip, four times round, its trees about as wide as tall.
    const REP = 4, th = Math.tan((T.H / T.W) * (TAU / REP)) * focal;
    if (yH > 0 && yH - th < H) {
      const top = yH - th;
      for (let y = Math.max(0, Math.floor(top)); y < Math.min(H, Math.ceil(yH) + 1); y += 1) {
        const ty = Math.max(0, Math.min(T.H - 1, ((y + 0.5 - top) / th * T.H) | 0));
        for (let x = 0; x < W; x += 1) {
          let u = az[x] / TAU * REP;
          u -= Math.floor(u);
          const c = T.px[ty * T.W + ((u * T.W) | 0)], a = (c >>> 24) / 255;
          if (a <= 0.02) continue;
          const i = y * W + x, v = pix[i], k = a * 0.92;
          // a touch of haze: far off
          const r = (c & 255) * 0.85 + HAZE[0] * 0.15, g = ((c >>> 8) & 255) * 0.85 + HAZE[1] * 0.15, b = ((c >>> 16) & 255) * 0.85 + HAZE[2] * 0.15;
          pix[i] = pack((v & 255) * (1 - k) + r * k, ((v >>> 8) & 255) * (1 - k) + g * k, ((v >>> 16) & 255) * (1 - k) + b * k);
        }
      }
    }
  }

  function paintScene(pix, W, H, view, focal, cx, cy, win, opts) {
    const ox = win ? Math.round(win.x) : 0, oy = win ? Math.round(win.y) : 0, viewH = win ? win.H : H;
    const f = view.forward, rt = view.right;
    // The horizon: a point far off straight ahead at eye height.
    const fl = Math.hypot(f.x, f.z) || 1;
    const far = { x: view.eye.x + f.x / fl * 1e5, y: view.eye.y, z: view.eye.z + f.z / fl * 1e5 };
    const q = view.toCamera(far);
    // Dropped 12% of the picture's height below the true eye-level line
    // (jb, 6 Dec 2026: "can you drop horizon about 12% on screen"), so
    // more sky shows behind the house -- when looking down on it. Brought
    // down to the ground, the eye sees the true horizon, so the house
    // never floats over it.
    const down = Math.asin(Math.max(-1, Math.min(1, -f.y))) * 180 / Math.PI;
    const drop = 0.12 * viewH * Math.max(0, Math.min(1, down / 20));
    const yH = (q.z > 0 ? cy - q.y * focal / q.z : (f.y > 0 ? H * 2 : -H)) + drop;
    // Which way each column of the picture looks, round the compass.
    const az = new Float64Array(W);
    for (let x = 0; x < W; x += 1) {
      const u = (x + 0.5 - cx) / focal;
      az[x] = Math.atan2(f.x + rt.x * u, f.z + rt.z * u);
    }
    // REALISTIC: the photographs, once they have come.
    if (opts && opts.photo && loadPhoto()) {
      paintPhoto(pix, W, H, view, focal, cx, cy, ox, oy, yH, az, opts.grade || 0);
      return yH;
    }
    // Sky and ground.
    for (let y = 0; y < H; y += 1) {
      let c;
      if (y < yH) {
        const e = Math.atan((yH - y) / focal) / (Math.PI / 2);
        c = mix(SKY_LOW, SKY_TOP, Math.pow(Math.min(1, e * 1.6), 0.7));
      } else {
        const e = Math.atan((y - yH) / focal) / (Math.PI / 2);
        c = mix(GRASS_FAR, GRASS_NEAR, Math.pow(Math.min(1, e * 2.5), 0.6));
      }
      pix.fill(pack(c[0], c[1], c[2]), y * W, (y + 1) * W);
    }
    // A little grass texture: seeded flecks, fixed to the compass.
    if (yH < H) {
      for (let y = Math.max(0, Math.ceil(yH) + 2); y < H; y += 1) {
        if ((y + oy) % 2) continue;
        for (let x = (3 - ox % 3) % 3; x < W; x += 3) {
          const h = hash(Math.round(az[x] * 900), y + oy);
          if (h > 0.82) {
            const i = y * W + x, v = pix[i], k = h > 0.93 ? 1.08 : 0.92;
            pix[i] = pack((v & 255) * k, ((v >>> 8) & 255) * k, ((v >>> 16) & 255) * k);
          }
        }
      }
    }
    // Trees along the horizon: rounded crowns, a little taller or shorter,
    // in clumps, pale with distance.
    if (yH > 0 && yH < H + focal * 0.1) {
      const B = 0.012;   // radians a crown slot covers
      for (let x = 0; x < W; x += 1) {
        const a = az[x];
        const b0 = Math.floor(a / B);
        let top = 0, shade = 0;
        for (let b = b0 - 4; b <= b0 + 4; b += 1) {
          const bi = ((b % 524) + 524) % 524;
          const clump = hash(Math.floor(bi / 9), 77);
          if (clump < 0.35) continue;   // open country between clumps
          const hh = hash(bi, 5);
          if (hh < 0.25) continue;
          const w = B * (1.4 + 1.6 * hash(bi, 6));
          const centre = (b + 0.5) * B;
          const d = Math.abs(wrap(a - centre)) / w;
          if (d >= 1) continue;
          const ht = (0.012 + 0.03 * hh) * Math.sqrt(1 - d * d);
          if (ht > top) { top = ht; shade = hash(bi, 9); }
        }
        if (top <= 0) continue;
        const yTop = yH - Math.tan(top) * focal;
        const c = mix(TREE, TREE_FAR, 0.35 + 0.3 * shade);
        for (let y = Math.max(0, Math.floor(yTop)); y < Math.min(H, Math.ceil(yH) + 1); y += 1) {
          const k = 0.92 + 0.16 * (y - yTop) / Math.max(1, yH - yTop);
          pix[y * W + x] = pack(c[0] * (2 - k), c[1] * (2 - k), c[2] * (2 - k));
        }
      }
    }
    // Clouds: soft white puffs, each fixed to its place in the sky.
    for (let i = 0; i < 46; i += 1) {
      const a0 = hash(i, 11) * TAU, e0 = 0.05 + 0.4 * Math.pow(hash(i, 12), 1.4);
      const size = 0.05 + 0.07 * hash(i, 13);
      const d = wrap(a0 - Math.atan2(f.x, f.z));
      if (Math.abs(d) > 1.35) continue;
      const px = cx + Math.tan(d) * focal / Math.max(0.2, Math.cos(Math.atan2(f.y, fl)));
      const py = yH - Math.tan(e0) * focal;
      const R = Math.tan(size) * focal;
      for (let k = 0; k < 7; k += 1) {
        const ox = (hash(i, 20 + k) - 0.5) * R * 2.4, oy = (hash(i, 40 + k) - 0.5) * R * 0.5;
        const r = R * (0.45 + 0.45 * hash(i, 60 + k));
        puff(pix, W, H, px + ox, py + oy - r * 0.2, r * 1.3, r * 0.75, yH);
      }
    }
    // Where the horizon fell: the ARTIST painters paint sky and ground
    // their own ways (paint-brush.js, paint-artist.js).
    return yH;
  }

  // One soft white ellipse, fading at its rim and a little grey underneath,
  // only above the horizon.
  function puff(pix, W, H, x0, y0, rx, ry, yH) {
    const xa = Math.max(0, Math.floor(x0 - rx)), xb = Math.min(W - 1, Math.ceil(x0 + rx));
    const ya = Math.max(0, Math.floor(y0 - ry)), yb = Math.min(H - 1, Math.ceil(Math.min(y0 + ry, yH)));
    for (let y = ya; y <= yb; y += 1) {
      for (let x = xa; x <= xb; x += 1) {
        const dx = (x - x0) / rx, dy = (y - y0) / ry, d = dx * dx + dy * dy;
        if (d >= 1) continue;
        const a = Math.min(1, (1 - d) * 2.2) * 0.85;
        const w = 255 - 22 * Math.max(0, dy);   // the underside a touch grey
        const i = y * W + x, v = pix[i];
        pix[i] = pack((v & 255) * (1 - a) + w * a, ((v >>> 8) & 255) * (1 - a) + w * a, ((v >>> 16) & 255) * (1 - a) + (w + 4) * a);
      }
    }
  }

  window.DraftBackdrop = Object.freeze({ KEY, BACKDROPS, DEFAULT, ORDER: Object.keys(BACKDROPS), of, read, write, paintScene,
    photoReady: () => !!photo, grassAt: (...a) => (photo ? grassAt(...a) : 0) });
})();
