// SIGNS — raised 3D lettering on a wall: a store's name, a house number.
//
// jb, 17 Dec 2026, looking at an old drive-thru's renderings: "oh ya the 3D
// lettering... i should create those for ROUGH DRAFTER too". Asked how hard
// fonts would be to add later: built so a font is a file dropped in and one
// line below. "pick some fairly standard basic looking ones that would be
// good for signage" -- the four in FONTS, all Bold.
//
// ITS RECORD (drawing.signs[]):
//
//   { id: 'sign-N', levelId,          -- the floor plan it was put on
//     wallId, alongFt,                -- the wall, and its middle along it
//                                        (feet from the wall's start)
//     side: 1 | -1,                   -- which face: the wall's left normal
//                                        (+1) or the other; the face clicked
//     text: 'SIGN',                   -- one line; capitals as typed
//     font: 'oswald',                 -- a key in FONTS
//     heightIn: 18,                   -- the CAPITALS' height, as a sign
//                                        maker means "18 inch letters"
//     depthIn: 2,                     -- how thick each letter stands
//     baseIn: 96,                     -- the letters' foot over the floor
//     offIn: 1,                       -- the gap behind them, off the wall's
//                                        face (pin-mounted lettering)
//     colour: '#1a1a1a' }
//
// Only what differs from DEFAULTS is kept, so an old file and a new one
// read the same.
//
// THE LETTERS ARE THE FONT'S OWN OUTLINES (opentype.js reads the .ttf),
// flattened to straight runs and sorted into each letter's outside and its
// holes (the middle of an O, an A, a B), centred on the sign's middle with
// the baseline at its foot. shapes() hands back plain rings in feet:
// u across the face (left to right as read standing in front of it), v up.
// The 3D viewer stands them out from the wall (viewer/house-mesh.js);
// MODEL draws the sign's footprint on the plan (model/36-signs.js).
//
// THE FONTS LOAD ON FIRST USE: a drawing with no sign never fetches them,
// nor the 170 KB reader. load() returns a promise; until it settles,
// shapes() is null and widthFt() is a fair estimate.
//
// Pure apart from that loading: node-loadable for its harness.
if (!window.DraftSigns) {
(() => {
  // ── THE FONTS: ONE LINE EACH ────────────────────────────────────────────
  // key: what the record keeps; label: what the panel shows; file: in
  // vendor/fonts/sign/ (README.txt there says how to add one).
  const FONTS = Object.freeze([
    Object.freeze({ key: 'oswald', label: 'OSWALD', file: 'Oswald-Bold.ttf' }),
    Object.freeze({ key: 'montserrat', label: 'MONTSERRAT', file: 'Montserrat-Bold.ttf' }),
    Object.freeze({ key: 'roboto', label: 'ROBOTO', file: 'Roboto-Bold.ttf' }),
    Object.freeze({ key: 'robotoslab', label: 'ROBOTO SLAB', file: 'RobotoSlab-Bold.ttf' }),
  ]);
  const READER = 'vendor/opentype-1.3.4.min.js';
  const FONT_DIR = 'vendor/fonts/sign/';

  const DEFAULTS = Object.freeze({
    text: 'SIGN',
    font: 'oswald',
    heightIn: 18,
    depthIn: 2,
    baseIn: 96,
    offIn: 1,
    colour: '#1a1a1a',
  });
  const LIMITS = Object.freeze({
    heightIn: [1, 120],
    depthIn: [0.25, 12],
    baseIn: [-120, 480],
    offIn: [0, 24],
  });
  const NUM_KEYS = ['heightIn', 'depthIn', 'baseIn', 'offIn'];
  const MAX_TEXT = 60;

  const num = v => (v === null || v === undefined || v === '' ? NaN : Number(v));
  const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
  const fontOf = key => FONTS.find(f => f.key === key) || null;
  const cleanText = t => String(t == null ? '' : t).replace(/[\r\n\t]+/g, ' ').slice(0, MAX_TEXT);
  const cleanColour = c => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null);
  const valueOf = (sign, key) => {
    if (!sign) return DEFAULTS[key];
    if (key === 'text') return typeof sign.text === 'string' ? sign.text : DEFAULTS.text;
    if (key === 'font') return fontOf(sign.font) ? sign.font : DEFAULTS.font;
    if (key === 'colour') return cleanColour(sign.colour) || DEFAULTS.colour;
    return Number.isFinite(num(sign[key])) ? num(sign[key]) : DEFAULTS[key];
  };

  // ── THE RECORD ──────────────────────────────────────────────────────────
  const clean = (raw, { levelIds } = {}) => {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.id !== 'string' || !raw.id) return null;
    if (raw.wallId === undefined || raw.wallId === null || raw.wallId === '') return null;
    const along = num(raw.alongFt);
    if (!Number.isFinite(along)) return null;
    const levelId = Number.isFinite(num(raw.levelId)) ? num(raw.levelId) : 3;
    if (levelIds && typeof levelIds.has === 'function' && levelIds.size && !levelIds.has(levelId)) return null;
    const out = { id: raw.id, levelId, wallId: raw.wallId, alongFt: along, side: Number(raw.side) < 0 ? -1 : 1 };
    if (typeof raw.text === 'string' && cleanText(raw.text) !== DEFAULTS.text) out.text = cleanText(raw.text);
    if (fontOf(raw.font) && raw.font !== DEFAULTS.font) out.font = raw.font;
    NUM_KEYS.forEach(key => {
      const v = num(raw[key]);
      if (Number.isFinite(v) && v !== DEFAULTS[key]) out[key] = clamp(v, LIMITS[key]);
    });
    const c = cleanColour(raw.colour);
    if (c && c !== DEFAULTS.colour) out.colour = c;
    return out;
  };
  const cleanList = (list, opts) => {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).map(r => clean(r, opts))
      .filter(r => r && !seen.has(r.id) && seen.add(r.id));
  };

  // ── LOADING (the reader and each font, once) ────────────────────────────
  // Paths are this file's neighbours, wherever the page that loaded it
  // stands (MODEL.html at the root, the viewer one folder down).
  const scriptSrc = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || '';
  const resolve = rel => {
    try { return scriptSrc ? new URL(rel, scriptSrc).href : rel; } catch (e) { return rel; }
  };
  const fonts = new Map();      // key -> parsed font
  const pending = new Map();    // key -> promise
  let readerPromise = null;
  const ready = () => {
    if (typeof window !== 'undefined' && window.opentype) return Promise.resolve(window.opentype);
    if (readerPromise) return readerPromise;
    if (typeof document === 'undefined') return Promise.reject(new Error('no page to load the font reader into'));
    readerPromise = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = resolve(READER);
      s.onload = () => (window.opentype ? ok(window.opentype) : no(new Error('font reader did not load')));
      s.onerror = () => { readerPromise = null; no(new Error('font reader did not load')); };
      document.head.append(s);
    });
    return readerPromise;
  };
  const loadFont = key => {
    const f = fontOf(key) || fontOf(DEFAULTS.font);
    if (fonts.has(f.key)) return Promise.resolve(fonts.get(f.key));
    if (pending.has(f.key)) return pending.get(f.key);
    const p = ready()
      .then(ot => fetch(resolve(FONT_DIR + f.file)).then(r => {
        if (!r.ok) throw new Error(`${f.file}: ${r.status}`);
        return r.arrayBuffer();
      }).then(buf => ot.parse(buf)))
      .then(font => { fonts.set(f.key, font); pending.delete(f.key); return font; },
        e => { pending.delete(f.key); throw e; });
    pending.set(f.key, p);
    return p;
  };
  // A node harness (or a test) hands a parsed font in directly.
  const useFont = (key, font) => { if (fontOf(key) && font) fonts.set(key, font); };
  const fontIfReady = key => fonts.get((fontOf(key) || fontOf(DEFAULTS.font)).key) || null;
  const missing = signs => [...new Set((Array.isArray(signs) ? signs : []).map(s => valueOf(s, 'font')))]
    .filter(k => !fonts.has(k));
  // Every font these signs use; settles (never rejects) once all have tried.
  const load = signs => Promise.all(missing(signs).map(k => loadFont(k).catch(() => null))).then(() => missing(signs).length === 0);

  // THE SAME FOR A WHOLE FILE: its own signs, those of the holograms standing
  // in it and of the other files its sheets show. True once they are in.
  const signsOf = d => (!d || typeof d !== 'object' ? [] : [
    ...(Array.isArray(d.signs) ? d.signs : []),
    ...(Array.isArray(d.holograms) ? d.holograms : []).flatMap(h => signsOf(h?.source)),
    ...(Array.isArray(d.layout?.sources) ? d.layout.sources : []).flatMap(src => signsOf(src?.drawing)),
  ]);
  const loadFor = drawing => load(signsOf(drawing));

  // ── SIZE ────────────────────────────────────────────────────────────────
  // The font size (in feet) that makes the CAPITALS heightIn tall.
  const capRatio = font => {
    const os2 = font && font.tables && font.tables.os2;
    const cap = os2 && Number(os2.sCapHeight) > 0 ? Number(os2.sCapHeight) : 0.7 * font.unitsPerEm;
    return cap / font.unitsPerEm;
  };
  const sizeFt = (sign, font) => valueOf(sign, 'heightIn') / 12 / capRatio(font);
  // Across the face, feet. Before its font is in, a fair guess (a bold sans
  // capital runs about 0.65 of its height wide).
  const widthFt = sign => {
    const text = valueOf(sign, 'text');
    const font = fontIfReady(valueOf(sign, 'font'));
    if (!font) return text.length * valueOf(sign, 'heightIn') / 12 * 0.65;
    return font.getAdvanceWidth(text, sizeFt(sign, font), { kerning: true });
  };

  // ── THE OUTLINES ────────────────────────────────────────────────────────
  const area = ring => ring.reduce((s, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return s + p.u * q.v - q.u * p.v;
  }, 0) / 2;
  const inRing = (ring, p) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a.v > p.v) !== (b.v > p.v) && p.u < (b.u - a.u) * (p.v - a.v) / (b.v - a.v) + a.u) inside = !inside;
    }
    return inside;
  };
  // Curves flattened to this many straight runs: plenty for letters a few
  // inches to a few feet tall, few enough to keep the 3D light.
  const Q_STEPS = 6, C_STEPS = 8;
  // A path's commands (y down, as fonts draw) to closed rings in (u, v), v up.
  const ringsOf = commands => {
    const rings = [];
    let ring = null, x = 0, y = 0;
    const put = (px, py) => {
      const p = { u: px, v: -py };
      const last = ring && ring[ring.length - 1];
      if (!last || Math.hypot(last.u - p.u, last.v - p.v) > 1e-7) ring.push(p);
    };
    const close = () => {
      if (ring && ring.length > 1) {
        const a = ring[0], b = ring[ring.length - 1];
        if (Math.hypot(a.u - b.u, a.v - b.v) < 1e-7) ring.pop();
      }
      if (ring && ring.length >= 3 && Math.abs(area(ring)) > 1e-10) rings.push(ring);
      ring = null;
    };
    commands.forEach(c => {
      if (c.type === 'M') { close(); ring = []; put(c.x, c.y); }
      else if (c.type === 'L') { if (!ring) ring = []; put(c.x, c.y); }
      else if (c.type === 'Q') {
        if (!ring) ring = [];
        for (let i = 1; i <= Q_STEPS; i += 1) {
          const t = i / Q_STEPS, s = 1 - t;
          put(s * s * x + 2 * s * t * c.x1 + t * t * c.x, s * s * y + 2 * s * t * c.y1 + t * t * c.y);
        }
      } else if (c.type === 'C') {
        if (!ring) ring = [];
        for (let i = 1; i <= C_STEPS; i += 1) {
          const t = i / C_STEPS, s = 1 - t;
          put(s * s * s * x + 3 * s * s * t * c.x1 + 3 * s * t * t * c.x2 + t * t * t * c.x,
            s * s * s * y + 3 * s * s * t * c.y1 + 3 * s * t * t * c.y2 + t * t * t * c.y);
        }
      } else if (c.type === 'Z') close();
      if (c.x !== undefined) { x = c.x; y = c.y; }
    });
    close();
    return rings;
  };
  // Rings sorted into shapes: a ring inside an odd number of others is a
  // hole in the smallest of them; the rest are outsides. Outsides run
  // counter-clockwise (positive area, v up), holes clockwise.
  const shapesOf = rings => {
    const info = rings.map(r => ({ r, a: Math.abs(area(r)) }));
    const parentOf = info.map((me, i) => {
      let best = -1;
      info.forEach((o, j) => {
        if (j === i || !(o.a > me.a) || !inRing(o.r, me.r[0])) return;
        if (best < 0 || o.a < info[best].a) best = j;
      });
      return best;
    });
    const depth = i => (parentOf[i] < 0 ? 0 : 1 + depth(parentOf[i]));
    const shapes = new Map();
    info.forEach((me, i) => {
      if (depth(i) % 2 === 0) shapes.set(i, { outer: area(me.r) > 0 ? me.r : me.r.slice().reverse(), holes: [] });
    });
    info.forEach((me, i) => {
      if (depth(i) % 2 === 1 && shapes.has(parentOf[i])) {
        shapes.get(parentOf[i]).holes.push(area(me.r) < 0 ? me.r : me.r.slice().reverse());
      }
    });
    return [...shapes.values()];
  };
  // The sign's letters, centred across on its middle, the baseline at v = 0.
  // Null until its font has loaded.
  const shapes = sign => {
    const font = fontIfReady(valueOf(sign, 'font'));
    if (!font) return null;
    const text = valueOf(sign, 'text');
    const size = sizeFt(sign, font);
    const width = font.getAdvanceWidth(text, size, { kerning: true });
    const path = font.getPath(text, -width / 2, 0, size, { kerning: true });
    return { width, size, shapes: shapesOf(ringsOf(path.commands || [])) };
  };

  // ── WHERE IT STANDS ─────────────────────────────────────────────────────
  // The face point at its middle, the way it faces (out), and the way its
  // text reads (right, as seen standing in front of it). Plan feet.
  const wallFrame = wall => {
    if (!wall || !wall.start || !wall.end) return null;
    const WW = typeof window !== 'undefined' ? window.DraftWindowWells : null;
    if (WW && WW.wallFrame) return WW.wallFrame(wall);
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z, len = Math.hypot(dx, dz);
    if (!(len > 1e-6)) return null;
    const u = { x: dx / len, z: dz / len }, n = { x: -u.z, z: u.x };
    const t = Number(wall.widthIn) > 0 ? Number(wall.widthIn) / 12 : 6 / 12;
    return { wall, len, u, n, t, startOff: -t / 2, endOff: t / 2 };
  };
  const frame = (sign, wall) => {
    const fr = wallFrame(wall);
    if (!fr) return null;
    const side = Number(sign.side) < 0 ? -1 : 1;
    const faceOff = side > 0 ? fr.endOff : fr.startOff;
    const along = Math.max(0, Math.min(fr.len, num(sign.alongFt) || 0));
    const off = valueOf(sign, 'offIn') / 12;
    const face = { x: wall.start.x + fr.u.x * along + fr.n.x * faceOff, z: wall.start.z + fr.u.z * along + fr.n.z * faceOff };
    const out = { x: fr.n.x * side, z: fr.n.z * side };
    // Standing in front of it, looking at the wall (along -out), y up:
    // right = (-out) x up.
    const right = { x: out.z, z: -out.x };
    const o = { x: face.x + out.x * off, z: face.z + out.z * off };
    // u across (right), t out from its back; plan feet.
    const at = (u, t) => ({ x: o.x + right.x * u + out.x * t, z: o.z + right.z * u + out.z * t });
    return { face, o, out, right, at, wallFrame: fr, along };
  };
  // Its footprint on the plan: the text's width across, its depth out.
  const footprint = (sign, wall) => {
    const F = frame(sign, wall);
    if (!F) return null;
    const h = widthFt(sign) / 2, d = valueOf(sign, 'depthIn') / 12;
    return [F.at(-h, 0), F.at(h, 0), F.at(h, d), F.at(-h, d)];
  };

  // ── WHICH WALL A CLICK MEANS ────────────────────────────────────────────
  // The nearest wall within reach; the sign's middle where the click falls
  // along it, on the face the click is on.
  const distSeg = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
  };
  const onWall = (walls, p, { reachFt = Infinity } = {}) => {
    let best = null;
    (walls || []).forEach(wall => {
      const fr = wallFrame(wall);
      if (!fr) return;
      const dist = distSeg(p, wall.start, wall.end);
      if (dist > reachFt + fr.t || (best && dist >= best.dist)) return;
      const t = (p.x - wall.start.x) * fr.u.x + (p.z - wall.start.z) * fr.u.z;
      const across = (p.x - wall.start.x) * fr.n.x + (p.z - wall.start.z) * fr.n.z;
      best = { wall, dist, alongFt: Math.max(0, Math.min(fr.len, t)), side: across >= (fr.startOff + fr.endOff) / 2 ? 1 : -1 };
    });
    return best;
  };

  window.DraftSigns = Object.freeze({
    FONTS, DEFAULTS, LIMITS, NUM_KEYS, MAX_TEXT,
    fontOf, valueOf, clean, cleanList,
    load, loadFor, signsOf, loadFont, useFont, fontIfReady, missing,
    capRatio, sizeFt, widthFt, ringsOf, shapesOf, shapes, area,
    frame, footprint, onWall,
  });
})();
}
