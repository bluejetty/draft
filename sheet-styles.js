// SHEET STYLES: how a REAL ESTATE PLAN sheet is dressed.
//
// jb, 6 Dec 2026: "1st option for 2D rendering will just be B/W (not color
// as it is now) but everything the same", then four more from his example
// pictures: "COMTEMPORARY FREEHAND (slightly squiggly lines not perfectly
// straight but a guy trying to draw a straight line as good as he can (but
// you can still tell it was handdrawn) ... ANTIQUE (the white brownish old
// style paper and ink.) BLUEPRINT INVERTED (blue background white lines)
// ... regular BLUEPRINT (white paper background and blue lines)".
//
// A STYLE DRESSES THE WHOLE SHEET: the paper, the plans' lines and fills,
// the words, the area stamp and the title block. The 3D pictures and the
// logo are pictures and stay as they are.
//
// HOW: every painter on the sheet already draws through a 2D context, so a
// style is a thin proxy in front of that context (as pen-table.js is). It
// sorts every colour asked for into INK or PAPER by how dark it is -- a
// stroke is ink unless it is near white (a knock-out), a fill is ink only
// when it is dark (wall poché, words), so light fills (tile, cabinets,
// rooms) become paper -- and paints it in the style's ink or paper colour.
// FREEHAND also bends every straight line a little, the same way each time
// it is drawn.
//
// The list is meant to grow: a new style is one entry in STYLES.
(() => {
  'use strict';

  const STYLES = Object.freeze([
    { id: 'colour', label: 'COLOUR', paper: '#ffffff', ink: null },
    { id: 'bw', label: 'B/W', paper: '#ffffff', ink: '#000000' },
    { id: 'freehand', label: 'CONTEMPORARY FREEHAND', paper: '#ffffff', ink: '#26282b', wobble: true },
    { id: 'antique', label: 'ANTIQUE', paper: '#ebdfc4', ink: '#4a3322', aged: true },
    { id: 'blueprint', label: 'BLUEPRINT', paper: '#fbfcfe', ink: '#1f4f9e' },
    // jb, 6 Dec 2026: "when it goes the the BLUEPRINT INVERTED with blue
    // background can the logo have a white square behind it".
    { id: 'blueprint-inverted', label: 'BLUEPRINT INVERTED', paper: '#1e4b8c', ink: '#f1f6ff', mottled: true, logoCard: '#ffffff' },
  ]);
  const DEFAULT = 'colour';
  const of = id => STYLES.find(s => s.id === id) || STYLES[0];
  const valid = id => (STYLES.some(s => s.id === id) ? id : DEFAULT);

  // ── COLOURS ───────────────────────────────────────────────────────────
  // Any CSS colour the painters use, read back through a 1 x 1 canvas so
  // names, #rgb and rgba() all come out the same way.
  let probe = null;
  const parsed = new Map();
  const rgba = colour => {
    if (typeof colour !== 'string') return null;
    if (parsed.has(colour)) return parsed.get(colour);
    let out = null;
    try {
      if (!probe) probe = document.createElement('canvas').getContext('2d');
      probe.fillStyle = '#010203';
      probe.fillStyle = colour;
      const s = String(probe.fillStyle);
      let m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s);
      if (m) out = { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16), a: 1 };
      m = m ? null : /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(s);
      if (m) out = { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] };
    } catch (e) { out = null; }
    if (parsed.size > 500) parsed.clear();
    parsed.set(colour, out);
    return out;
  };
  const hex = h => ({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) });
  const withAlpha = (h, a) => {
    if (a >= 1) return h;
    const c = hex(h);
    return `rgba(${c.r}, ${c.g}, ${c.b}, ${Math.round(a * 1000) / 1000})`;
  };
  // How light a colour looks, 0 black to 1 white.
  const lightness = c => (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
  // INK OR PAPER. A stroke is a line, and a line is ink unless it is a
  // near-white knock-out; a fill is ink only when it is dark.
  const STROKE_PAPER_FROM = 0.9;
  const FILL_INK_BELOW = 0.5;
  const isInk = (colour, role) => {
    const c = rgba(colour);
    if (!c) return role === 'stroke';
    return lightness(c) < (role === 'stroke' ? STROKE_PAPER_FROM : FILL_INK_BELOW);
  };
  const recolour = (style, value, role) => {
    if (!style.ink) return value;
    if (typeof value !== 'string') return role === 'stroke' ? style.ink : style.paper;
    const c = rgba(value);
    const a = c ? c.a : 1;
    if (a <= 0) return value;
    return withAlpha(isInk(value, role) ? style.ink : style.paper, a);
  };

  // ── THE PAPER ─────────────────────────────────────────────────────────
  // Plain colour, ANTIQUE aged toward its edges with a few soft stains,
  // BLUEPRINT INVERTED a little lighter in the middle, as the real prints
  // are. `k` is pixels per paper inch; `seed` keeps the stains in one place.
  const paintPaper = (ctx, id, x, y, w, h, { k = 96, seed = 1 } = {}) => {
    const style = of(id);
    ctx.save();
    ctx.fillStyle = style.paper;
    ctx.fillRect(x, y, w, h);
    if (style.aged || style.mottled) {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      const cx = x + w / 2, cy = y + h / 2, r = Math.hypot(w, h) / 2;
      const g = ctx.createRadialGradient(cx, cy, r * 0.35, cx, cy, r);
      if (style.aged) {
        g.addColorStop(0, 'rgba(255, 250, 235, 0.25)');
        g.addColorStop(1, 'rgba(120, 82, 40, 0.28)');
      } else {
        g.addColorStop(0, 'rgba(255, 255, 255, 0.07)');
        g.addColorStop(1, 'rgba(0, 10, 40, 0.22)');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      // SOFT BLOTCHES, placed by the seed: foxing on old paper, uneven
      // wash on a blueprint.
      const rand = rng(seed);
      const n = style.aged ? 14 : 10;
      for (let i = 0; i < n; i += 1) {
        const bx = x + rand() * w, by = y + rand() * h;
        const br = (0.6 + rand() * 1.8) * k;
        const blot = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        blot.addColorStop(0, style.aged ? `rgba(150, 105, 55, ${0.05 + rand() * 0.07})` : `rgba(255, 255, 255, ${0.02 + rand() * 0.04})`);
        blot.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = blot;
        ctx.fillRect(bx - br, by - br, br * 2, br * 2);
      }
    }
    ctx.restore();
  };

  // A small steady random number maker, so a seed gives the same marks.
  function rng(seed) {
    let s = (Math.floor(Math.abs(seed)) % 2147483646) + 1;
    return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }
  const hash = (a, b, c, d) => {
    let h = 2166136261;
    [a, b, c, d].forEach(v => {
      h ^= Math.round(v * 100) | 0;
      h = Math.imul(h, 16777619);
    });
    return (h >>> 0) / 4294967296;
  };

  // ── THE PROXY ─────────────────────────────────────────────────────────
  // wrap(ctx, id, { k, ox, oy }) -- `k` pixels per paper inch where the
  // painter starts; (ox, oy) a fixed corner (the item's box), so FREEHAND's
  // bends are measured from the item and stay put as the sheet pans.
  // COLOUR gives the context back as it is.
  const RAW = Symbol('DraftSheetStyles.raw');
  const WOBBLE = {
    stepIn: 0.07,      // one bend point every so far along a line
    bowIn: 0.012,      // a long line's sag in the middle, at most
    waveIn: 0.0035,    // the hand's small waver
    shortIn: 0.025,    // shorter than this stays straight
  };
  const wrap = (ctx, id, { k = 96, ox = 0, oy = 0 } = {}) => {
    const style = of(id);
    if (!ctx || !style.ink) return ctx;
    const t0 = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
    const det0 = t0 ? Math.abs(t0.a * t0.d - t0.b * t0.c) || 1 : 1;
    // Pixels per paper inch in the painter's units right now.
    const perIn = () => {
      if (!t0 || typeof ctx.getTransform !== 'function') return k;
      const t = ctx.getTransform();
      const det = Math.abs(t.a * t.d - t.b * t.c) || det0;
      return k / Math.sqrt(det / det0);
    };
    // FREEHAND: where the pen is and where this run of lines began.
    let pen = null, start = null;
    const bentTo = (x1, y1) => {
      if (!pen) { ctx.moveTo(x1, y1); pen = { x: x1, y: y1 }; start = start || pen; return; }
      const x0 = pen.x, y0 = pen.y;
      const kk = perIn();
      const len = Math.hypot(x1 - x0, y1 - y0);
      const lenIn = len / kk;
      if (lenIn < WOBBLE.shortIn) { ctx.lineTo(x1, y1); pen = { x: x1, y: y1 }; return; }
      const r1 = hash((x0 - ox) / kk, (y0 - oy) / kk, (x1 - ox) / kk, (y1 - oy) / kk);
      const r2 = hash((x1 - ox) / kk, (y1 - oy) / kk, (x0 - ox) / kk, (y0 - oy) / kk);
      const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
      const bow = Math.min(WOBBLE.bowIn, 0.003 + lenIn * 0.004) * (r1 < 0.5 ? -1 : 1) * (0.5 + r1);
      const wave = WOBBLE.waveIn * (0.6 + r2 * 0.8);
      const cycles = Math.max(1, Math.round(lenIn / 0.8 + r2));
      const phase = r2 * Math.PI * 2;
      const steps = Math.min(80, Math.max(3, Math.ceil(lenIn / WOBBLE.stepIn)));
      for (let i = 1; i <= steps; i += 1) {
        const t = i / steps;
        // The ends stay on their points so corners still meet.
        const ease = Math.sin(Math.PI * t);
        const off = (bow * ease + wave * Math.sin(phase + t * cycles * Math.PI * 2) * ease) * kk;
        ctx.lineTo(x0 + (x1 - x0) * t + nx * off, y0 + (y1 - y0) * t + ny * off);
      }
      pen = { x: x1, y: y1 };
    };
    const bentRect = (x, y, w, h) => {
      pen = null; start = null;
      bentTo(x, y);
      bentTo(x + w, y);
      bentTo(x + w, y + h);
      bentTo(x, y + h);
      bentTo(x, y);
      ctx.closePath();
      pen = null; start = null;
    };
    const wobble = !!style.wobble;
    const handler = {
      has: (target, prop) => prop === RAW || prop in target,
      get: (target, prop) => {
        if (prop === RAW) return target;
        if (wobble) {
          if (prop === 'beginPath') return () => { pen = null; start = null; target.beginPath(); };
          if (prop === 'moveTo') return (x, y) => { target.moveTo(x, y); pen = { x, y }; start = pen; };
          if (prop === 'lineTo') return (x, y) => bentTo(x, y);
          if (prop === 'closePath') {
            return () => {
              if (pen && start && (pen.x !== start.x || pen.y !== start.y)) bentTo(start.x, start.y);
              target.closePath();
              pen = start;
            };
          }
          if (prop === 'rect') return (x, y, w, h) => bentRect(x, y, w, h);
          if (prop === 'strokeRect') {
            return (x, y, w, h) => { target.beginPath(); bentRect(x, y, w, h); target.stroke(); target.beginPath(); pen = null; };
          }
          // Curves end somewhere the pen should know about.
          if (prop === 'arc' || prop === 'ellipse') {
            return (...a) => { target[prop](...a); pen = null; };
          }
          if (prop === 'arcTo') return (...a) => { target.arcTo(...a); pen = null; };
          if (prop === 'quadraticCurveTo') return (...a) => { target.quadraticCurveTo(...a); pen = { x: a[2], y: a[3] }; };
          if (prop === 'bezierCurveTo') return (...a) => { target.bezierCurveTo(...a); pen = { x: a[4], y: a[5] }; };
        }
        const value = target[prop];
        return typeof value === 'function' ? value.bind(target) : value;
      },
      set: (target, prop, value) => {
        if (prop === 'fillStyle') { target.fillStyle = recolour(style, value, 'fill'); return true; }
        if (prop === 'strokeStyle') { target.strokeStyle = recolour(style, value, 'stroke'); return true; }
        if (prop === 'shadowColor') { target.shadowColor = 'rgba(0, 0, 0, 0)'; return true; }
        target[prop] = value;
        return true;
      },
    };
    const proxy = new Proxy(ctx, handler);
    // The colours already set on the context are sorted too.
    proxy.fillStyle = ctx.fillStyle;
    proxy.strokeStyle = ctx.strokeStyle;
    return proxy;
  };
  // The real context behind a styled one (for a clip that must stay straight).
  const rawOf = ctx => (ctx && ctx[RAW]) || ctx;

  // ── A SHEET ITEM KEPT AS ITS STROKES ──────────────────────────────────
  // jb, 6 Dec 2026: the customer's REAL ESTATE PLAN on the 3D page gets the
  // STYLES and its own 3D view, logo and title block. A customer copy has
  // no drawing to draw a plan from, so each item is kept as the list of
  // canvas calls that drew it (`record`) and drawn again in any style
  // (`replay`). Only the calls and settings below are kept or replayed:
  // a file is a thing anyone can edit, and nothing else in one is run.
  const CALLS = ['save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'rect', 'arc', 'arcTo', 'ellipse',
    'quadraticCurveTo', 'bezierCurveTo', 'fill', 'stroke', 'clip', 'fillRect', 'strokeRect', 'clearRect',
    'fillText', 'strokeText', 'setLineDash', 'translate', 'scale', 'rotate', 'transform', 'setTransform', 'resetTransform'];
  const PROPS = ['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'lineDashOffset', 'font',
    'textAlign', 'textBaseline', 'globalAlpha', 'direction', 'letterSpacing'];
  const CALL_SET = new Set(CALLS), PROP_SET = new Set(PROPS);
  const r2 = v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
  const plainArg = v => typeof v === 'number' ? Number.isFinite(v) : typeof v === 'string' || typeof v === 'boolean'
    || (Array.isArray(v) && v.every(x => typeof x === 'number' && Number.isFinite(x)));
  // record(ctx): a stand-in for `ctx` that draws on it as usual and writes
  // down what it did. ops() is the list: [name, ...args] for a call, ['=',
  // prop, value] for a setting. A call it cannot write down (a picture, a
  // gradient) is drawn and left out.
  const record = ctx => {
    const ops = [];
    const handler = {
      has: (target, prop) => prop in target,
      get: (target, prop) => {
        const value = target[prop];
        if (typeof value !== 'function') return value;
        if (!CALL_SET.has(prop)) return value.bind(target);
        // SILENCED FOR A PASS (hologram.js withoutWords puts its own fillText
        // on the context): it draws nothing, so nothing is written down.
        if (Object.prototype.hasOwnProperty.call(target, prop)) return value;
        return (...args) => {
          if (args.every(plainArg)) {
            ops.push([prop, ...args.map(a => (Array.isArray(a) ? a.map(r2) : r2(a)))]);
          }
          return value.apply(target, args);
        };
      },
      set: (target, prop, value) => {
        target[prop] = value;
        if (PROP_SET.has(prop) && plainArg(value) && !Array.isArray(value)) ops.push(['=', prop, r2(value)]);
        return true;
      },
    };
    return { ctx: new Proxy(ctx, handler), ops: () => ops };
  };
  // Is this list something replay will draw? (A file's list, checked.)
  const MAX_OPS = 400000;
  const goodOps = ops => Array.isArray(ops) && ops.length <= MAX_OPS && ops.every(op => Array.isArray(op) && (
    op[0] === '=' ? op.length === 3 && PROP_SET.has(op[1]) && plainArg(op[2]) && !Array.isArray(op[2])
      : CALL_SET.has(op[0]) && op.length <= 10 && op.slice(1).every(plainArg)));
  // replay(ctx, ops, id, { k, ox, oy }): drawn in style `id`, in the units
  // they were written in (set the transform first). A rectangle that only
  // makes a clip stays straight in every style.
  const replay = (ctx, ops, id, { k = 96, ox = 0, oy = 0 } = {}) => {
    if (!goodOps(ops)) return false;
    ctx.save();
    const draw = wrap(ctx, id, { k, ox, oy });
    for (let i = 0; i < ops.length; i += 1) {
      const op = ops[i];
      if (op[0] === '=') { draw[op[1]] = op[2]; continue; }
      const on = op[0] === 'rect' && ops[i + 1] && ops[i + 1][0] === 'clip' ? ctx : draw;
      try { on[op[0]](...op.slice(1)); } catch (e) { /* a bad call is skipped */ }
    }
    ctx.restore();
    return true;
  };

  // ── THE TITLE BLOCK'S LINE ────────────────────────────────────────────
  // One point of ink inside the box, square or with rounded corners (jb,
  // 5 Dec 2026), the same on the drafter's sheet and the customer's.
  const OUTLINE_IN = 1 / 72;
  const OUTLINE_ROUND_IN = 0.15;
  const outline = (ctx, box, corners, k) => {
    const lw = Math.max(1, OUTLINE_IN * k);
    const x = box.x + lw / 2, y = box.y + lw / 2, w = box.w - lw, h = box.h - lw;
    if (w <= 0 || h <= 0) return;
    ctx.save();
    ctx.strokeStyle = '#1f2326';
    ctx.lineWidth = lw;
    ctx.setLineDash([]);
    ctx.beginPath();
    if (corners === 'round') {
      const r = Math.min(OUTLINE_ROUND_IN * k, w / 4, h / 4);
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.stroke();
    ctx.restore();
  };

  // ── THE LOGO'S CARD ───────────────────────────────────────────────────
  // A logo is a picture made for white paper. On a dark paper (BLUEPRINT
  // INVERTED) it sits on a white square a little bigger than the picture.
  // ctx raw (not a style's proxy); x, y, w, h where the picture lands.
  const LOGO_PAD_IN = 0.06;
  const logoCard = (ctx, id, x, y, w, h, k) => {
    const card = of(id).logoCard;
    if (!card || w <= 0 || h <= 0) return false;
    const p = LOGO_PAD_IN * k;
    ctx.save();
    ctx.fillStyle = card;
    ctx.fillRect(x - p, y - p, w + p * 2, h + p * 2);
    ctx.restore();
    return true;
  };

  window.DraftSheetStyles = Object.freeze({ STYLES, DEFAULT, of, valid, wrap, rawOf, paintPaper, recolour, isInk,
    record, replay, goodOps, outline, logoCard });
})();
