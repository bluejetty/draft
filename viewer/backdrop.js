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
//   ANTIQUE PAPER  the REAL ESTATE ANTIQUE sheet's aged paper.
//   PNG            nothing: a see-through PNG (was TRANSPARENT; saved id stays 'transparent').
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
    // ANTIQUE PAPER (jb, 6 Dec 2026, with ANTIQUE DRAFT): the REAL ESTATE
    // PLAN's ANTIQUE sheet paper (sheet-styles.js paintPaper), aged toward
    // its edges with a few soft stains. WebGL shows its plain colour.
    paper: Object.freeze({ id: 'paper', label: 'ANTIQUE PAPER', colour: '#ebdfc4', paper: 'antique' }),
    // TRANSPARENT: nothing behind the house, so TAKE PHOTO saves a PNG
    // that lays cleanly on any sheet (JPG has no see-through: it comes out
    // white). Shown on screen over a grey check.
    transparent: Object.freeze({ id: 'transparent', label: 'PNG', colour: '#ffffff', clear: true }),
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
  const PHOTO_FILES = { sky: 'real/sky.jpg', trees: 'real/treeline.png' };
  // Trees and a shrub that stand round the lot (paint-canvas.js plants them).
  const STANDING = ['tree-maple', 'tree-oak', 'tree-spruce', 'tree-birch', 'shrub'];
  // GRASS (jb, 6 Dec 2026: "maybe in the REALISTIC model they can change
  // the grass"): the lawns he had made, picked in the left bar.
  const GRASSES = Object.freeze([
    { id: '1', label: 'BRIGHT' }, { id: '2', label: 'SUMMER' }, { id: '3', label: 'BACKYARD' },
    { id: '4', label: 'DRY' }, { id: '5', label: 'SPRING' }, { id: '6', label: 'PRAIRIE' }]);
  const GRASS_KEY = 'draft-viewer-grass', GRASS_DEFAULT = '2';
  const GRASS_FT = 5;   // feet one grass tile covers
  // WEATHER (jb, 6 Dec 2026: "RAINY / FRESH SNOW", picked inside
  // REALISTIC). Each may bring its own sky, ground, tree line and trees;
  // a picture not sent yet is stood in for by the sunny one, changed.
  const WEATHERS = Object.freeze([
    { id: 'sunny', label: 'SUNNY' }, { id: 'rain', label: 'RAINY' }, { id: 'snow', label: 'FRESH SNOW' }]);
  const WEATHER_KEY = 'draft-viewer-weather';
  const WEATHER_FILES = {
    rain: { sky: 'real/sky-rain.jpg' },
    snow: { sky: 'real/sky-winter.jpg', ground: 'real/snow.jpg', trees: 'real/treeline-winter.png',
      standing: { 'tree-maple': 'real/tree-bare.png', 'tree-oak': 'real/tree-bare.png', 'tree-birch': 'real/tree-bare.png', 'tree-spruce': 'real/tree-spruce-snow.png' } },
  };
  let weatherId = (() => {
    let v = null;
    try { v = localStorage.getItem(WEATHER_KEY); } catch (e) { /* private window */ }
    return WEATHERS.some(w => w.id === v) ? v : 'sunny';
  })();
  const wx = {};   // weather id -> { sky, trees, ground (mips), standing }
  // A picture made over from the sunny one, pixel by pixel.
  function remade(t, fn) {
    if (!t) return null;
    const px = new Uint32Array(t.px.length);
    for (let i = 0; i < px.length; i += 1) {
      const v = t.px[i];
      const c = fn(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, i % t.W, (i / t.W) | 0);
      px[i] = (((v >>> 24) << 24) | (clamp(c[2]) << 16) | (clamp(c[1]) << 8) | clamp(c[0])) >>> 0;
    }
    return { W: t.W, H: t.H, px };
  }
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  const STAND_IN = {
    rain: {
      sky: (r, g, b) => { const l = (r * 0.3 + g * 0.55 + b * 0.15); const k = 0.42 + 0.5 * Math.pow(l / 255, 2.2); return [118 * k + 18, 124 * k + 18, 136 * k + 22]; },
    },
    snow: {
      sky: (r, g, b) => { const l = (r * 0.3 + g * 0.55 + b * 0.15) / 255; return [196 + 52 * l, 206 + 44 * l, 222 + 30 * l]; },
      ground: (r, g, b, x, y) => { const l = (r + g + b) / 765; const n = hash(x, y) * 10; const k = 226 + 26 * l + n; return [k - 6, k - 2, k + 4]; },
      trees: (r, g, b) => { const l = (r + g + b) / 3; return [l * 0.55 + 230 * 0.45, l * 0.55 + 234 * 0.45, l * 0.55 + 240 * 0.45]; },
      standing: (r, g, b) => { const l = (r + g + b) / 3; const s = 0.25 + 0.4 * Math.min(1, l / 150); return [l * (1 - s) * 0.85 + 236 * s, l * (1 - s) * 0.88 + 240 * s, l * (1 - s) * 0.9 + 248 * s]; },
    },
  };
  let photo = null, photoAsked = false;
  const lawns = {}, lawnAsked = {};
  function readGrass() {
    let v = null;
    try { v = localStorage.getItem(GRASS_KEY); } catch (e) { /* private window */ }
    return GRASSES.some(g => g.id === v) ? v : GRASS_DEFAULT;
  }
  let grassId = readGrass();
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
  const announce = () => window.dispatchEvent(new Event('draft-backdrop-photo'));
  function fetchPixels(file, done) {
    const img = new Image();
    img.onload = () => { let got = null; try { got = pixelsOf(img); } catch (e) { got = null; } done(got); };
    img.onerror = () => done(null);
    img.src = BASE + file;
  }
  function loadLawn(id) {
    if (lawns[id]) return lawns[id];
    if (!lawnAsked[id] && typeof Image !== 'undefined') {
      lawnAsked[id] = true;
      fetchPixels('real/grass-' + id + '.jpg', t => { if (t) { lawns[id] = mipsOf(t); announce(); } });
    }
    return null;
  }
  function loadPhoto() {
    loadLawn(grassId);
    if (photo) return lawns[grassId] ? photo : null;
    if (photoAsked || typeof Image === 'undefined') return null;
    photoAsked = true;
    const got = { standing: {} };
    const files = Object.entries(PHOTO_FILES).concat(STANDING.map(k => ['standing:' + k, 'real/' + k + '.png']));
    let left = files.length;
    files.forEach(([k, file]) => fetchPixels(file, t => {
      if (k.startsWith('standing:')) { if (t) got.standing[k.slice(9)] = t; } else got[k] = t;
      left -= 1;
      if (!left && got.sky && got.trees) { photo = got; announce(); }
    }));
    return null;
  }
  // The pictures for a weather, its own where sent, stand-ins where not.
  function loadWeather(id) {
    if (id === 'sunny' || !photo || !lawns[grassId]) return null;
    if (wx[id] && wx[id].ready) return wx[id];
    if (wx[id]) return null;
    const files = WEATHER_FILES[id] || {}, si = STAND_IN[id] || {};
    const w = wx[id] = { ready: false, standing: {} };
    const jobs = [];
    ['sky', 'trees'].forEach(k => jobs.push([k, files[k], () => (si[k] ? remade(photo[k], si[k]) : photo[k])]));
    jobs.push(['ground', files.ground, () => (si.ground ? remade(lawns[grassId][0], si.ground) : null)]);
    STANDING.forEach(k => {
      const f = files.standing && files.standing[k];
      jobs.push(['standing:' + k, f, () => (si.standing ? remade(photo.standing[k], si.standing) : photo.standing[k])]);
    });
    let left = jobs.length;
    const put = (k, t) => {
      if (k === 'ground') w.ground = t ? mipsOf(t) : null;
      else if (k.startsWith('standing:')) w.standing[k.slice(9)] = t;
      else w[k] = t;
      left -= 1;
      if (!left) { w.ready = true; announce(); }
    };
    jobs.forEach(([k, file, make]) => {
      if (!file) { put(k, make()); return; }
      fetchPixels(file, t => put(k, t || make()));
    });
    return null;
  }
  // LIGHTNING (jb's bolts, for RAINY): loaded with the rain.
  let bolts = null, boltsAsked = false;
  function loadBolts() {
    if (bolts || boltsAsked || typeof Image === 'undefined') return bolts;
    boltsAsked = true;
    const got = [];
    let left = 5;
    for (let k = 1; k <= 5; k += 1) {
      fetchPixels('real/lightning-' + k + '.png', t => {
        if (t) got.push(t);
        left -= 1;
        if (!left && got.length) bolts = got;
      });
    }
    return null;
  }
  function setWeather(id) {
    if (!WEATHERS.some(w => w.id === id)) return;
    weatherId = id;
    try { localStorage.setItem(WEATHER_KEY, id); } catch (e) { /* private window */ }
    loadWeather(id);
  }
  // One picture in another weather (a REAL ESTATE sheet window's own),
  // the viewer's weather kept as it was and not written down.
  function withWeather(id, fn) {
    if (!WEATHERS.some(w => w.id === id) || id === weatherId) return fn();
    const was = weatherId;
    weatherId = id;
    try { loadWeather(id); return fn(); } finally { weatherId = was; }
  }
  // What this weather paints with: its own pictures, or sunny's.
  function kit() {
    const w = weatherId !== 'sunny' ? loadWeather(weatherId) : null;
    return {
      sky: (w && w.sky) || photo.sky, trees: (w && w.trees) || photo.trees,
      ground: (w && w.ground) || lawns[grassId], standing: w ? { ...photo.standing, ...w.standing } : photo.standing,
      weather: w ? weatherId : 'sunny',
    };
  }
  function setGrass(id) {
    if (!GRASSES.some(g => g.id === id)) return;
    grassId = id;
    try { localStorage.setItem(GRASS_KEY, id); } catch (e) { /* private window */ }
    loadLawn(id);
  }
  const HAZE = [206, 220, 234];
  // The lawn's colour at (wx, wz) in feet, `ftPx` feet to a pixel, `dist`
  // feet off: the right halving of the grass, hazed with distance.
  let curGround = null, curFt = GRASS_FT, curHaze = HAZE;
  function grassAt(wx, wz, ftPx, dist) {
    const mips = curGround || lawns[grassId], HAZE = curHaze;
    const L = Math.max(0, Math.min(mips.length - 1, Math.log2(Math.max(1e-6, ftPx * mips[0].W / curFt)) + 0.5 | 0));
    const m = mips[L];
    let u = (wx / curFt) % 1, v = (wz / curFt) % 1;
    if (u < 0) u += 1;
    if (v < 0) v += 1;
    const c = m.px[((v * m.H) | 0) * m.W + ((u * m.W) | 0)];
    const h = 0.85 * (1 - Math.exp(-dist / 2600));
    return pack((c & 255) + (HAZE[0] - (c & 255)) * h, ((c >>> 8) & 255) + (HAZE[1] - ((c >>> 8) & 255)) * h, ((c >>> 16) & 255) + (HAZE[2] - ((c >>> 16) & 255)) * h);
  }

  // The far tree strip's height on screen, and how far its foot is sunk
  // below the horizon line into the lawn (paint-canvas.js stands the lot's
  // trees on the same foot).
  const stripH = (T, focal) => Math.tan((T.H / T.W) * (TAU / 4)) * focal;
  const stripSink = th => 1.5 + th * 0.1;

  // The photo scene: sky picture round the compass, lawn laid flat at
  // grade in true perspective, the tree strip along the horizon.
  function paintPhoto(pix, W, H, view, focal, cx, cy, ox, oy, yH, az, grade) {
    const P = photo, f = view.forward, rt = view.right, up = view.up, eye = view.eye;
    const K = kit(), S = K.sky, T = K.trees;
    curGround = K.ground; curFt = GRASS_FT; curHaze = HAZE;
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
    // jb, 7 Dec 2026: "move the back row of trees down a bit there is a
    // blue line shining through". The lawn's last rows before the horizon
    // are hazed nearly to sky colour, and the strip's foot was a little
    // see-through: its foot now stands sunk into the lawn (stripSink) and
    // its lower third grows solid, so no pale line shows under it.
    const REP = 4, th = stripH(T, focal), foot = yH + stripSink(th);
    if (yH > 0 && foot - th < H) {
      const top = foot - th;
      for (let y = Math.max(0, Math.floor(top)); y < Math.min(H, Math.ceil(foot) + 1); y += 1) {
        const ty = Math.max(0, Math.min(T.H - 1, ((y + 0.5 - top) / th * T.H) | 0));
        const solid = Math.max(0, Math.min(1, ((y + 0.5 - top) / th - 0.66) / 0.24));   // 0 up top, 1 at the foot
        for (let x = 0; x < W; x += 1) {
          let u = az[x] / TAU * REP;
          u -= Math.floor(u);
          const c = T.px[ty * T.W + ((u * T.W) | 0)], a0 = (c >>> 24) / 255;
          if (a0 <= 0.02) continue;
          const a = a0 + (Math.min(1, a0 * 1.6) - a0) * solid;
          const i = y * W + x, v = pix[i], k = a * (0.92 + 0.08 * solid);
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
    // GIBLI (opts.gibli): a soft hand-painted countryside.
    if (opts && opts.gibli) {
      if (loadGibli()) paintGibliPics(pix, W, H, view, focal, cx, cy, yH, az, opts.grade || 0);
      else paintGibli(pix, W, H, view, focal, cx, cy, ox, oy, yH, az, f, fl);
      return yH;
    }
    // SANDCASTLE's beach (opts.beach): its own sky, sea and sand.
    if (opts && opts.beach) {
      paintBeach(pix, W, H, view, focal, cx, cy, oy, yH, az, opts);
      clouds(pix, W, H, view, focal, cx, yH, f, fl);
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
    clouds(pix, W, H, view, focal, cx, yH, f, fl);
    // Where the horizon fell: the ARTIST painters paint sky and ground
    // their own ways (paint-brush.js, paint-artist.js).
    return yH;
  }


  // GIBLI's pictures (jb had ChatGPT paint them, 12 Dec 2026, from the
  // prompts in project files gibli-3d/): viewer/gibli/. Loaded on first
  // ask; until they come the drawn countryside below stands in.
  const GIBLI_FILES = { sky: 'gibli/sky.jpg', hills: 'gibli/hills.png', meadow: 'gibli/meadow.jpg', paper: 'gibli/paper.jpg' };
  const GIBLI_STANDING = ['tree-round', 'tree-poplar', 'bush'];
  const GIBLI_FT = 14;                      // feet one meadow tile covers: big enough that its brushwork shows
  const GIBLI_HAZE = [124, 168, 100];       // far meadow fades to the hills' own foot green
  let gib = null, gibAsked = false;
  function loadGibli() {
    if (gib) return gib;
    if (gibAsked || typeof Image === 'undefined') return null;
    gibAsked = true;
    const got = { standing: {} };
    const files = Object.entries(GIBLI_FILES).concat(GIBLI_STANDING.map(k => ['standing:' + k, 'gibli/' + k + '.png']));
    let left = files.length;
    files.forEach(([k, file]) => fetchPixels(file, t => {
      if (k.startsWith('standing:')) { if (t) got.standing[k.slice(9)] = t; } else if (k === 'meadow') got.meadow = t ? mipsOf(t) : null;
      else got[k] = t;
      left -= 1;
      if (!left && got.sky && got.hills && got.meadow) { gib = got; announce(); }
    }));
    return null;
  }
  // The painted countryside: the sky picture round the compass (twice
  // round, so its clouds stand big), the meadow laid flat at grade in true
  // perspective, the hills strip three times round along the horizon.
  function paintGibliPics(pix, W, H, view, focal, cx, cy, yH, az, grade) {
    const G = gib, S = G.sky, T = G.hills, f = view.forward, rt = view.right, up = view.up, eye = view.eye;
    curGround = G.meadow; curFt = GIBLI_FT; curHaze = GIBLI_HAZE;
    const SREP = 2, SKY_SPAN = (S.H / S.W) * (TAU / SREP);
    const hEye = Math.max(0.5, eye.y - grade);
    for (let y = 0; y < H; y += 1) {
      const vv = (cy - (y + 0.5)) / focal, row = y * W;
      if (y < yH) {
        const e = Math.atan((yH - y) / focal);
        const sy = Math.max(0, Math.min(S.H - 1, (S.H - 1) * (1 - e / SKY_SPAN))) | 0;
        for (let x = 0; x < W; x += 1) {
          let u = az[x] / TAU * SREP;
          u -= Math.floor(u);
          pix[row + x] = S.px[sy * S.W + ((u * S.W) | 0)] | 0xff000000;
        }
        continue;
      }
      for (let x = 0; x < W; x += 1) {
        const uu = (x + 0.5 - cx) / focal;
        const dx = f.x + rt.x * uu + up.x * vv, dy = f.y + rt.y * uu + up.y * vv, dz = f.z + rt.z * uu + up.z * vv;
        if (dy >= -1e-4) { pix[row + x] = pack(GIBLI_HAZE[0], GIBLI_HAZE[1], GIBLI_HAZE[2]); continue; }
        const t = hEye / -dy, dl = Math.hypot(dx, dy, dz), dist = t * dl;
        const ftPx = dist / focal / Math.max(0.08, -dy / dl);
        pix[row + x] = grassAt(eye.x + dx * t, eye.z + dz * t, ftPx * 0.4, dist);
      }
    }
    // The hills: their foot a little into the meadow, so no seam shows.
    const REP = 4, th = Math.tan((T.H / T.W) * (TAU / REP)) * focal * 0.7, foot = yH + 1.5 + th * 0.12;
    if (yH > 0 && foot - th < H) {
      const top = foot - th;
      for (let y = Math.max(0, Math.floor(top)); y < Math.min(H, Math.ceil(foot) + 1); y += 1) {
        const ty = Math.max(0, Math.min(T.H - 1, ((y + 0.5 - top) / th * T.H) | 0));
        // the foot melts into the meadow over its last fifth
        const fade = Math.max(0, Math.min(1, (foot - (y + 0.5)) / (th * 0.2)));
        for (let x = 0; x < W; x += 1) {
          let u = az[x] / TAU * REP;
          u -= Math.floor(u);
          const c = T.px[ty * T.W + ((u * T.W) | 0)], a = (c >>> 24) / 255 * fade;
          if (a <= 0.02) continue;
          const i = y * W + x, v = pix[i];
          pix[i] = pack((v & 255) * (1 - a) + (c & 255) * a, ((v >>> 8) & 255) * (1 - a) + ((c >>> 8) & 255) * a, ((v >>> 16) & 255) * (1 - a) + ((c >>> 16) & 255) * a);
        }
      }
    }
  }
  // Watercolour paper over the whole picture, faintly (`k` 0..1), tiled at
  // `sc` screen pixels to one paper pixel.
  function paperOver(pix, W, H, k, sc) {
    const P = gib && gib.paper;
    if (!P || !(k > 0)) return;
    if (!P.mean) {
      let m = 0;
      for (let i = 0; i < P.px.length; i += 1) { const v = P.px[i]; m += (v & 255) * 0.3 + ((v >>> 8) & 255) * 0.55 + ((v >>> 16) & 255) * 0.15; }
      P.mean = m / P.px.length;
    }
    const inv = 1 / Math.max(1, sc);
    for (let y = 0; y < H; y += 1) {
      const py = ((y * inv) | 0) % P.H;
      for (let x = 0; x < W; x += 1) {
        const c = P.px[py * P.W + (((x * inv) | 0) % P.W)];
        const l = ((c & 255) * 0.3 + ((c >>> 8) & 255) * 0.55 + ((c >>> 16) & 255) * 0.15) / P.mean;
        const g = 1 + (l - 1) * 2.2 * k, i = y * W + x, v = pix[i];
        pix[i] = pack((v & 255) * g, ((v >>> 8) & 255) * g, ((v >>> 16) & 255) * g);
      }
    }
  }

  // GIBLI (jb, 12 Dec 2026: a 3D look "STUDIO GIBLI style", jb's name for
  // it): a soft hand-painted anime countryside -- a deep summer blue sky
  // going warm and pale at the horizon, big towering cumulus lit warm on
  // top and lilac underneath, rolling hills fading blue with distance, a
  // lush meadow with painted dabs of light and dark green. All fixed to the
  // compass, so it turns with the house.
  const G_SKY_TOP = [46, 116, 206], G_SKY_MID = [104, 170, 228], G_SKY_LOW = [236, 236, 214];
  const G_HILL_FAR = [128, 168, 170], G_HILL_MID = [92, 150, 96], G_MEADOW_FAR = [132, 182, 82], G_MEADOW_NEAR = [70, 138, 52];
  const G_TREE = [36, 86, 52], G_TREE_LIT = [92, 150, 70];
  function paintGibli(pix, W, H, view, focal, cx, cy, ox, oy, yH, az, f, fl) {
    for (let y = 0; y < H; y += 1) {
      let c;
      if (y < yH) {
        const e = Math.min(1, Math.atan((yH - y) / focal) / (Math.PI / 2) * 1.7);
        c = e < 0.18 ? mix(G_SKY_LOW, G_SKY_MID, e / 0.18) : mix(G_SKY_MID, G_SKY_TOP, Math.pow((e - 0.18) / 0.82, 0.8));
      } else {
        const e = Math.atan((y - yH) / focal) / (Math.PI / 2);
        c = mix(G_MEADOW_FAR, G_MEADOW_NEAR, Math.pow(Math.min(1, e * 2.5), 0.6));
      }
      pix.fill(pack(c[0], c[1], c[2]), y * W, (y + 1) * W);
    }
    gibliClouds(pix, W, H, focal, cx, yH, f, fl);
    // Rolling hills: two rows, the far one blue with haze.
    const hill = (x, amp, seed) => {
      const a = az[x];
      let v = 0;
      for (let k = 1; k <= 4; k += 1) v += Math.sin(a * (2 + k * 3) + hash(seed, k) * TAU) * (1 / k);
      return Math.max(0, (0.6 + 0.4 * v)) * amp;
    };
    for (const [amp, seed, col] of [[0.05, 3, G_HILL_FAR], [0.028, 8, G_HILL_MID]]) {
      for (let x = 0; x < W; x += 1) {
        const top = yH - Math.tan(hill(x, amp, seed)) * focal;
        for (let y = Math.max(0, Math.floor(top)); y < Math.min(H, Math.ceil(yH) + 1); y += 1) {
          const k = (y - top) / Math.max(1, yH - top);
          const cc = mix(col, G_MEADOW_FAR, 0.25 * k);
          const lit = y - top < 2.5 ? 1.08 : 1;
          pix[y * W + x] = pack(cc[0] * lit, cc[1] * lit, cc[2] * lit);
        }
      }
    }
    // Clumps of round trees standing on the near hills.
    if (yH > 0 && yH < H + focal * 0.1) {
      const B = 0.011;
      for (let x = 0; x < W; x += 1) {
        const a = az[x], b0 = Math.floor(a / B);
        let top = 0, dd = 0;
        for (let b = b0 - 4; b <= b0 + 4; b += 1) {
          const bi = ((b % 571) + 571) % 571;
          if (hash(Math.floor(bi / 7), 91) < 0.5 || hash(bi, 15) < 0.3) continue;
          const w = B * (1.3 + 1.5 * hash(bi, 16)), d = Math.abs(wrap(a - (b + 0.5) * B)) / w;
          if (d >= 1) continue;
          const ht = (0.01 + 0.022 * hash(bi, 17)) * Math.sqrt(1 - d * d);
          if (ht > top) { top = ht; dd = (a - (b + 0.5) * B) / w; }
        }
        if (top <= 0) continue;
        const yTop = yH - Math.tan(top) * focal;
        for (let y = Math.max(0, Math.floor(yTop)); y < Math.min(H, Math.ceil(yH) + 1); y += 1) {
          const k = (y - yTop) / Math.max(1, yH - yTop);
          const litSide = Math.max(0, Math.min(1, 0.6 - dd * 0.6 - k * 0.7));
          const cc = mix(G_TREE, G_TREE_LIT, litSide);
          pix[y * W + x] = pack(cc[0], cc[1], cc[2]);
        }
      }
    }
    // Painted dabs in the meadow: lighter and darker strokes, wider near.
    if (yH < H) {
      for (let y = Math.max(0, Math.ceil(yH) + 1); y < H; y += 1) {
        const e = (y - yH) / focal, len = Math.max(2, Math.round(2 + e * 26));
        for (let x = 0; x < W; x += len) {
          const h = hash(Math.round(az[x] * 260 / (0.2 + e)), Math.round((y + oy) / Math.max(1, len * 0.35)));
          if (h < 0.82) continue;
          const k = h > 0.94 ? 1.05 : 0.97, warm = h > 0.99 ? 8 : 0;
          for (let j = 0; j < len && x + j < W; j += 1) {
            const i = y * W + x + j, v = pix[i];
            pix[i] = pack((v & 255) * k + warm, ((v >>> 8) & 255) * k + warm * 0.6, ((v >>> 16) & 255) * k);
          }
        }
      }
    }
  }
  // Big summer cumulus: piles of round billows, warm white where the sun
  // catches the tops, soft lilac grey underneath, a soft painted edge.
  function gibliClouds(pix, W, H, focal, cx, yH, f, fl) {
    const heading = Math.atan2(f.x, f.z), cosP = Math.max(0.2, Math.cos(Math.atan2(f.y, fl)));
    for (let i = 0; i < 22; i += 1) {
      const a0 = hash(i, 111) * TAU, e0 = 0.06 + 0.32 * Math.pow(hash(i, 112), 1.3);
      const d = wrap(a0 - heading);
      if (Math.abs(d) > 1.4) continue;
      const px = cx + Math.tan(d) * focal / cosP, base = yH - Math.tan(e0) * focal;
      const R = Math.tan(0.07 + 0.09 * hash(i, 113)) * focal * (0.7 + 0.6 * (1 - e0));
      const billows = [];
      const n = 9 + Math.floor(hash(i, 114) * 8);
      for (let k = 0; k < n; k += 1) {
        const t = hash(i, 120 + k), up = hash(i, 160 + k);
        const r = R * (0.25 + 0.3 * hash(i, 200 + k)) * (1 - 0.4 * up);
        billows.push([px + (t - 0.5) * R * 2.6 * (1 - 0.5 * up), base - r * 0.4 - up * R * 1.1, r]);
      }
      const top = Math.min(...billows.map(b => b[1] - b[2])), bot = base, soft = Math.max(3, R * 0.4);
      const xa = Math.max(0, Math.floor(Math.min(...billows.map(b => b[0] - b[2])))), xb = Math.min(W - 1, Math.ceil(Math.max(...billows.map(b => b[0] + b[2]))));
      const ya = Math.max(0, Math.floor(top)), yb = Math.min(H - 1, Math.ceil(Math.min(bot, yH)));
      for (let y = ya; y <= yb; y += 1) {
        for (let x = xa; x <= xb; x += 1) {
          let cov = 0, lit = 0;
          for (const [bx, by, r] of billows) {
            const dx = (x - bx) / r, dy = (y - by) / r, dd = dx * dx + dy * dy;
            if (dd >= 1) continue;
            const c = Math.min(1, (1 - dd) * 5);
            const l = Math.max(0, Math.min(1, 0.95 - dy * 0.55 - dx * 0.12));
            if (c > 0 && l > lit) lit = l;
            if (c > cov) cov = c;
          }
          if (cov <= 0) continue;
          cov *= Math.max(0, Math.min(1, (bot + soft - y) / soft));   // a flat soft base
          const v = (y - top) / Math.max(1, bot - top);
          const k = Math.max(0, Math.min(1, lit - v * 0.45));
          const cc = k > 0.7 ? mix([246, 246, 244], [255, 250, 232], (k - 0.7) / 0.3) : mix([182, 186, 214], [246, 246, 244], k / 0.7);
          const a = cov * 0.97, idx = y * W + x, p = pix[idx];
          pix[idx] = pack((p & 255) * (1 - a) + cc[0] * a, ((p >>> 8) & 255) * (1 - a) + cc[1] * a, ((p >>> 16) & 255) * (1 - a) + cc[2] * a);
        }
      }
    }
  }

  // Clouds: soft white puffs, each fixed to its place in the sky.
  function clouds(pix, W, H, view, focal, cx, yH, f, fl) {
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
  }

  // THE BEACH behind SANDCASTLE (jb, 6 Dec 2026: "give it a sand shore
  // water background", "use the colors in this one ... (don't need the
  // chairs and shades)"): a bright blue sky, deep blue sea going turquoise
  // toward the shore, white surf rolling in, wet sand at the water's edge
  // and warm golden sand up to the house. The shore is a ring round the
  // eye a little past the house, so the sea is always behind it, as in a
  // photo of a sandcastle; its edge wanders, fixed to the world.
  const BEACH_SKY_TOP = [38, 128, 214], BEACH_SKY_LOW = [176, 222, 244];
  const SEA_FAR = [22, 108, 178], SEA_NEAR = [52, 186, 204], SURF = [244, 250, 250];
  const SAND_WET = [196, 168, 126], SAND_FAR = [226, 202, 160], SAND_NEAR = [234, 196, 136];
  function paintBeach(pix, W, H, view, focal, cx, cy, oy, yH, az, opts) {
    const e = view.eye, hEye = Math.max(0.5, e.y - (opts.grade || 0));
    // How far off the house stands, measured the way the ground is drawn
    // (from the drawn horizon), so the shore always falls behind it.
    let houseAt = 60;
    if (opts.target) {
      const q = view.toCamera(opts.target);
      const ty = q.z > 0 ? cy - q.y * focal / q.z : H;
      const dep = Math.atan(Math.max(1, ty - yH) / focal);
      const hd = Math.hypot(opts.target.x - e.x, opts.target.z - e.z) || 1;
      houseAt = hEye / Math.tan(dep) * (1 + 32 / Math.max(30, hd));
    }
    const shore = houseAt;   // just behind the house
    for (let y = 0; y < H; y += 1) {
      const row = y * W;
      if (y < yH) {
        const k = Math.atan((yH - y) / focal) / (Math.PI / 2);
        const c = mix(BEACH_SKY_LOW, BEACH_SKY_TOP, Math.pow(Math.min(1, k * 1.8), 0.6));
        pix.fill(pack(c[0], c[1], c[2]), row, row + W);
        continue;
      }
      const dep = Math.atan(Math.max(0.05, y + 0.5 - yH) / focal);
      const dist = hEye / Math.tan(dep);
      const fine = dist / focal / Math.max(0.02, Math.sin(dep));   // feet a pixel covers
      for (let x = 0; x < W; x += 1) {
        const a = az[x];
        const gx = e.x + Math.sin(a) * dist, gz = e.z + Math.cos(a) * dist;
        // The water's edge wanders, and the surf runs up and back.
        const edge = shore + (Math.sin(gx * 0.045 + gz * 0.03) * 7 + Math.sin(gx * 0.11 - gz * 0.08) * 3) * Math.min(1, shore / 80);
        const d = dist - edge;   // feet past the water's edge
        let c;
        if (d < 0) {
          // Sand: wet and darker the last few feet, golden nearer.
          const wet = Math.max(0, 1 - (-d) / 9);
          c = mix(mix(SAND_FAR, SAND_NEAR, Math.min(1, Math.max(0, 1 - dist / (shore * 1.2)))), SAND_WET, wet * wet);
          const n = hash(Math.round(gx * 3), Math.round(gz * 3));
          const g = fine < 0.6 ? 0.94 + 0.12 * n : 1;
          c = [c[0] * g, c[1] * g, c[2] * g];
        } else {
          // Sea: turquoise in the shallows, deep blue out, paler far off.
          const deep = Math.min(1, d / (40 + shore * 0.6));
          c = mix(SEA_NEAR, SEA_FAR, Math.pow(deep, 0.7));
          c = mix(c, BEACH_SKY_LOW, Math.min(0.5, Math.pow(dep < 0.002 ? 1 : 0.002 / dep, 0.5) * 0.6));
          // Surf: the foam line at the edge, and rows of breaking waves.
          // Far off, a foot is less than a pixel: the surf is sized in
          // pixels there, so it still shows as a line of white.
          const sc = Math.max(1, fine / 1.2), ds = d / sc;
          const foam = ds < 5 ? 1 - ds / 5 : 0;
          const wave = Math.max(0, Math.sin(ds * 0.55 + Math.sin(gx * 0.07 + gz * 0.05) * 2.2));
          const rows = ds < 34 ? Math.pow(wave, 10) * (1 - ds / 34) : 0;
          const fl = d < 60 && fine < 2 ? hash(Math.round(gx * 2), Math.round(gz * 2)) : 0;
          const glint = fl > 0.985 ? 0.4 : 0;
          c = mix(c, SURF, Math.min(1, foam * 0.95 + rows * 0.9 + glint));
        }
        pix[row + x] = pack(c[0], c[1], c[2]);
      }
    }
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
    photoReady: () => !!(photo && lawns[grassId]), grassAt: (...a) => ((curGround || (photo && lawns[grassId])) ? grassAt(...a) : 0),
    gibliReady: () => !!loadGibli(), gibliStanding: () => (gib ? gib.standing : {}), paperOver,
    GRASSES, grass: () => grassId, setGrass, standing: () => (photo && lawns[grassId] ? kit().standing : {}),
    // Pixels the far strip's foot sits below the horizon, at this focal.
    stripSink: focal => (photo ? stripSink(stripH(kit().trees, focal)) : 0),
    WEATHERS, weather: () => weatherId, setWeather, withWeather,
    // The weather the picture is painted in now (SUNNY until its pictures load).
    weatherShown: () => (photo && lawns[grassId] ? kit().weather : 'sunny'),
    bolts: () => (weatherId === 'rain' ? loadBolts() : bolts) });
})();
