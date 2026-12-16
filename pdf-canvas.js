// A SHEET AS LINES, NOT A PICTURE (jb, 16 Dec 2026: "maybe during
// roughdrafter saving process there can be an option to save PDF as vector,
// or save PDF as flattened"). SAVE PDF has always drawn each sheet onto a
// 300 dpi canvas and put that picture in the file, which is the flattened
// kind a permit office asks for. The vector kind is the same drawing kept as
// drawing: every line, arc, fill and word written as PDF instructions, so it
// stays sharp at any zoom, the text can be searched and copied, and a sheet
// is a fraction of the size.
//
// HOW: a stand-in for the canvas. The sheet painter (_paintSheet in
// LAYOUT.html, paintSheet in spec-sheets.js) only ever talks to a 2D
// context, so it is handed this one instead. It keeps the same state a real
// context keeps -- transform, colours, line width, dash, font, clip through
// save/restore -- and writes each beginPath ... stroke as PDF path operators.
// Nothing about the drawing code changes, so the vector sheet cannot drift
// from the flattened one: they are one painting sent to two presses.
//
// COORDINATES are written in the canvas's own device pixels (the 300 dpi
// grid the flattened sheet uses), with one matrix at the top of the page
// that turns pixels into points and flips y. Every point is pushed through
// the current transform as it is added to the path, which is exactly when a
// real canvas applies it; line widths and dashes are scaled by the transform
// at stroke time, as a canvas does.
//
// TEXT is real text in the app's own type. The fonts are the same Barlow,
// Barlow Condensed and DM Mono the screen uses (OFL, see vendor/fonts),
// kept beside the woff2 files as TrueType (vendor/fonts/pdf) because a PDF
// cannot carry woff2. Each is fetched only when a vector PDF is written, and
// embedded whole (about 30 KB packed). Words are placed with the browser's
// own measurement, so alignment and centring land where the canvas puts
// them. Any other family (a bare Arial) falls back to the PDF's built-in
// Helvetica, which has Arial's widths.
//
// PICTURES on a sheet (the logo, a 3D view, a traced plan) go in as
// pictures, at their own resolution. A gradient fill (the ANTIQUE and
// BLUEPRINT papers) is drawn as a small picture of itself clipped to its
// shape: a gradient is soft by nature and gains nothing from vectors.
//
// What it leaves out, knowingly: shadows (a printed sheet has none) and
// composite modes other than ordinary painting (only the 3D hologram uses
// them, onto canvases of its own, never onto a sheet).
if (!window.DraftPdfCanvas) {
(() => {
  const FONT_DIR = (() => {
    try { return new URL('vendor/fonts/pdf/', document.currentScript?.src || location.href).href; } catch (e) { return 'vendor/fonts/pdf/'; }
  })();
  // The families the PDF can carry, by weight. A weight in between takes
  // the nearest one there is.
  const FAMILIES = {
    'barlow condensed': { 400: 'barlow-condensed-400', 500: 'barlow-condensed-500', 600: 'barlow-condensed-600', 700: 'barlow-condensed-700' },
    barlow: { 400: 'barlow-400', 500: 'barlow-500', 700: 'barlow-700' },
    'dm mono': { 400: 'dm-mono-400', 500: 'dm-mono-500' },
  };
  const NativePath2D = typeof Path2D === 'function' ? Path2D : null;

  // ONE REAL CONTEXT, for the browser's own answers: what a font string or
  // a colour string normalises to (and whether it was valid at all), and how
  // wide a word is.
  let probe = null;
  const real = () => {
    if (!probe) probe = document.createElement('canvas').getContext('2d');
    return probe;
  };

  const num = v => {
    if (!Number.isFinite(v)) return '0';
    const s = (Math.round(v * 100) / 100).toString();
    return s === '-0' ? '0' : s;
  };
  const fix4 = v => (Math.round(v * 10000) / 10000).toString();

  // Colours. The probe turns any CSS colour into '#rrggbb' or 'rgba(...)'.
  const parseColour = s => {
    if (typeof s !== 'string') return null;
    let m = /^#([0-9a-f]{6})$/i.exec(s);
    if (m) {
      const n = parseInt(m[1], 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
    }
    m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/i.exec(s);
    if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] };
    return null;
  };

  // [a b c d e f] maps (x, y) to (a x + c y + e, b x + d y + f), as DOMMatrix.
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const multiply = (m, n) => [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
  const invert = m => {
    const det = m[0] * m[3] - m[1] * m[2];
    if (!det) return null;
    return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det,
      (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
  };
  const scaleOf = m => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 0;

  // A PATH kept in user space, for Path2D: replayed through whatever
  // transform is current when it is filled or stroked, as a canvas does.
  const PATH_METHODS = ['moveTo', 'lineTo', 'closePath', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect'];
  const PdfPath2D = NativePath2D ? class extends NativePath2D {
    constructor(from) {
      super(from);
      this.__ops = from && from.__ops ? from.__ops.slice() : [];
    }
    addPath(p, m) {
      super.addPath(p, m);
      if (p && p.__ops) this.__ops.push(['__add', p.__ops.slice(), m ? [m.a, m.b, m.c, m.d, m.e, m.f] : null]);
    }
  } : null;
  if (PdfPath2D) {
    PATH_METHODS.forEach(name => {
      PdfPath2D.prototype[name] = function (...args) {
        NativePath2D.prototype[name]?.apply(this, args);
        this.__ops.push([name, args]);
      };
    });
  }

  // ── THE CONTEXT ─────────────────────────────────────────────────────────
  const freshState = () => ({
    m: [1, 0, 0, 1, 0, 0],
    fillStyle: '#000000', strokeStyle: '#000000',
    lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10,
    dash: [], dashOffset: 0, globalAlpha: 1,
    font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
    direction: 'ltr', letterSpacing: '0px',
    globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: true, imageSmoothingQuality: 'low',
    shadowColor: 'rgba(0, 0, 0, 0)', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
    filter: 'none', fontKerning: 'auto', wordSpacing: '0px', textRendering: 'auto',
  });

  class PdfContext {
    constructor(canvas, { grey = false } = {}) {
      this.canvas = canvas;
      this._grey = grey;
      this._s = freshState();
      this._stack = [];
      this._path = [];       // device-space PDF path operators
      this._cur = null;      // current point, device space
      this._start = null;    // start of the current subpath, device space
      this._out = [];        // content stream pieces: strings, or text runs
      this._images = [];     // { rgba, width, height }
      this._alphas = new Map();  // 'CA ca' -> name
      this._fonts = new Set();
      this._depth = 0;
    }

    // ── state ──
    get fillStyle() { return this._s.fillStyle; }
    set fillStyle(v) { const c = this._paint(v, this._s.fillStyle); if (c != null) this._s.fillStyle = c; }
    get strokeStyle() { return this._s.strokeStyle; }
    set strokeStyle(v) { const c = this._paint(v, this._s.strokeStyle); if (c != null) this._s.strokeStyle = c; }
    _paint(v, was) {
      if (v && typeof v === 'object') return v.__pdfPaint ? v : null;
      const p = real();
      p.fillStyle = typeof was === 'string' ? was : '#000000';
      p.fillStyle = String(v);
      return p.fillStyle;
    }
    get lineWidth() { return this._s.lineWidth; }
    set lineWidth(v) { v = +v; if (Number.isFinite(v) && v > 0) this._s.lineWidth = v; }
    get lineCap() { return this._s.lineCap; }
    set lineCap(v) { if (['butt', 'round', 'square'].includes(v)) this._s.lineCap = v; }
    get lineJoin() { return this._s.lineJoin; }
    set lineJoin(v) { if (['miter', 'round', 'bevel'].includes(v)) this._s.lineJoin = v; }
    get miterLimit() { return this._s.miterLimit; }
    set miterLimit(v) { v = +v; if (Number.isFinite(v) && v > 0) this._s.miterLimit = v; }
    get lineDashOffset() { return this._s.dashOffset; }
    set lineDashOffset(v) { v = +v; if (Number.isFinite(v)) this._s.dashOffset = v; }
    get globalAlpha() { return this._s.globalAlpha; }
    set globalAlpha(v) { v = +v; if (Number.isFinite(v) && v >= 0 && v <= 1) this._s.globalAlpha = v; }
    get font() { return this._s.font; }
    set font(v) {
      const p = real();
      p.font = this._s.font;
      p.font = String(v);
      this._s.font = p.font;
    }
    get textAlign() { return this._s.textAlign; }
    set textAlign(v) { if (['start', 'end', 'left', 'right', 'center'].includes(v)) this._s.textAlign = v; }
    get textBaseline() { return this._s.textBaseline; }
    set textBaseline(v) { if (['top', 'hanging', 'middle', 'alphabetic', 'ideographic', 'bottom'].includes(v)) this._s.textBaseline = v; }
    get direction() { return this._s.direction; }
    set direction(v) { if (['ltr', 'rtl', 'inherit'].includes(v)) this._s.direction = v; }
    get letterSpacing() { return this._s.letterSpacing; }
    set letterSpacing(v) { if (/^-?[\d.]+px$/.test(String(v))) this._s.letterSpacing = String(v); }
    // Kept so a painter can set and read them; not drawn (see the head).
    get globalCompositeOperation() { return this._s.globalCompositeOperation; }
    set globalCompositeOperation(v) { this._s.globalCompositeOperation = String(v); }
    get imageSmoothingEnabled() { return this._s.imageSmoothingEnabled; }
    set imageSmoothingEnabled(v) { this._s.imageSmoothingEnabled = !!v; }
    get imageSmoothingQuality() { return this._s.imageSmoothingQuality; }
    set imageSmoothingQuality(v) { this._s.imageSmoothingQuality = String(v); }
    get shadowColor() { return this._s.shadowColor; }
    set shadowColor(v) { this._s.shadowColor = String(v); }
    get shadowBlur() { return this._s.shadowBlur; }
    set shadowBlur(v) { this._s.shadowBlur = +v || 0; }
    get shadowOffsetX() { return this._s.shadowOffsetX; }
    set shadowOffsetX(v) { this._s.shadowOffsetX = +v || 0; }
    get shadowOffsetY() { return this._s.shadowOffsetY; }
    set shadowOffsetY(v) { this._s.shadowOffsetY = +v || 0; }
    get filter() { return this._s.filter; }
    set filter(v) { this._s.filter = String(v); }
    get fontKerning() { return this._s.fontKerning; }
    set fontKerning(v) { this._s.fontKerning = String(v); }
    get wordSpacing() { return this._s.wordSpacing; }
    set wordSpacing(v) { this._s.wordSpacing = String(v); }
    get textRendering() { return this._s.textRendering; }
    set textRendering(v) { this._s.textRendering = String(v); }
    getContextAttributes() { return { alpha: true, desynchronized: false, colorSpace: 'srgb', willReadFrequently: false }; }
    isContextLost() { return false; }

    save() {
      this._stack.push({ ...this._s, m: this._s.m.slice(), dash: this._s.dash.slice() });
      this._out.push('q\n');
      this._depth += 1;
    }
    restore() {
      if (!this._stack.length) return;
      this._s = this._stack.pop();
      this._out.push('Q\n');
      this._depth -= 1;
    }
    reset() {
      while (this._stack.length) this.restore();
      this._s = freshState();
      this.beginPath();
    }

    // ── transform ──
    setTransform(a, b, c, d, e, f) {
      if (a && typeof a === 'object') ({ a, b, c, d, e, f } = { a: a.a ?? a.m11, b: a.b ?? a.m12, c: a.c ?? a.m21, d: a.d ?? a.m22, e: a.e ?? a.m41, f: a.f ?? a.m42 });
      else if (a === undefined) { a = 1; b = 0; c = 0; d = 1; e = 0; f = 0; }
      const m = [a, b, c, d, e, f].map(Number);
      if (m.every(Number.isFinite)) this._s.m = m;
    }
    resetTransform() { this._s.m = [1, 0, 0, 1, 0, 0]; }
    getTransform() { const [a, b, c, d, e, f] = this._s.m; return new DOMMatrix([a, b, c, d, e, f]); }
    transform(a, b, c, d, e, f) {
      const n = [a, b, c, d, e, f].map(Number);
      if (n.every(Number.isFinite)) this._s.m = multiply(this._s.m, n);
    }
    translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
    scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
    rotate(a) { const c = Math.cos(a), s = Math.sin(a); this.transform(c, s, -s, c, 0, 0); }

    // ── path, built in device space as it goes ──
    beginPath() { this._path = []; this._cur = null; this._start = null; }
    _dev(x, y) { return apply(this._s.m, +x, +y); }
    _moveDev(p) { this._path.push(`${num(p[0])} ${num(p[1])} m`); this._cur = p; this._start = p; }
    _lineDev(p) {
      if (!this._cur) { this._moveDev(p); return; }
      this._path.push(`${num(p[0])} ${num(p[1])} l`); this._cur = p;
    }
    _curveDev(c1, c2, p) {
      if (!this._cur) this._moveDev(c1);
      this._path.push(`${num(c1[0])} ${num(c1[1])} ${num(c2[0])} ${num(c2[1])} ${num(p[0])} ${num(p[1])} c`);
      this._cur = p;
    }
    moveTo(x, y) { if (Number.isFinite(+x) && Number.isFinite(+y)) this._moveDev(this._dev(x, y)); }
    lineTo(x, y) { if (Number.isFinite(+x) && Number.isFinite(+y)) this._lineDev(this._dev(x, y)); }
    closePath() {
      if (!this._cur) return;
      this._path.push('h');
      this._cur = this._start;
    }
    bezierCurveTo(x1, y1, x2, y2, x, y) {
      if (![x1, y1, x2, y2, x, y].every(v => Number.isFinite(+v))) return;
      this._curveDev(this._dev(x1, y1), this._dev(x2, y2), this._dev(x, y));
    }
    quadraticCurveTo(qx, qy, x, y) {
      if (![qx, qy, x, y].every(v => Number.isFinite(+v))) return;
      const q = this._dev(qx, qy), p = this._dev(x, y);
      if (!this._cur) this._moveDev(q);
      const p0 = this._cur;
      const c1 = [p0[0] + (2 / 3) * (q[0] - p0[0]), p0[1] + (2 / 3) * (q[1] - p0[1])];
      const c2 = [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])];
      this._curveDev(c1, c2, p);
    }
    // An elliptical arc in user space, as cubic Béziers of at most 90° each;
    // an affine transform maps a Bézier exactly, so the control points are
    // simply transformed.
    ellipse(x, y, rx, ry, rot, a0, a1, ccw = false) {
      if (![x, y, rx, ry, rot, a0, a1].every(v => Number.isFinite(+v))) return;
      if (rx < 0 || ry < 0) throw new DOMException('The radius provided is negative.', 'IndexSizeError');
      const TAU = Math.PI * 2;
      let sweep;
      if (!ccw) sweep = a1 - a0 >= TAU ? TAU : ((((a1 - a0) % TAU) + TAU) % TAU);
      else sweep = a0 - a1 >= TAU ? -TAU : -((((a0 - a1) % TAU) + TAU) % TAU);
      const cr = Math.cos(rot), sr = Math.sin(rot);
      const at = t => {
        const ex = rx * Math.cos(t), ey = ry * Math.sin(t);
        return this._dev(x + ex * cr - ey * sr, y + ex * sr + ey * cr);
      };
      const tangent = t => {
        const dx = -rx * Math.sin(t), dy = ry * Math.cos(t);
        return [dx * cr - dy * sr, dx * sr + dy * cr];
      };
      const p0 = at(a0);
      if (this._cur) this._lineDev(p0); else this._moveDev(p0);
      if (sweep === 0) return;
      const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-9));
      const step = sweep / n;
      const k = (4 / 3) * Math.tan(step / 4);
      for (let i = 0; i < n; i += 1) {
        const t0 = a0 + step * i, t1 = t0 + step;
        const s0 = tangent(t0), s1 = tangent(t1);
        const ex0 = rx * Math.cos(t0), ey0 = ry * Math.sin(t0);
        const ex1 = rx * Math.cos(t1), ey1 = ry * Math.sin(t1);
        const u0 = [x + ex0 * cr - ey0 * sr, y + ex0 * sr + ey0 * cr];
        const u1 = [x + ex1 * cr - ey1 * sr, y + ex1 * sr + ey1 * cr];
        this._curveDev(
          this._dev(u0[0] + k * s0[0], u0[1] + k * s0[1]),
          this._dev(u1[0] - k * s1[0], u1[1] - k * s1[1]),
          this._dev(u1[0], u1[1]),
        );
      }
    }
    arc(x, y, r, a0, a1, ccw = false) { this.ellipse(x, y, r, r, 0, a0, a1, ccw); }
    arcTo(x1, y1, x2, y2, r) {
      if (![x1, y1, x2, y2, r].every(v => Number.isFinite(+v))) return;
      if (r < 0) throw new DOMException('The radius provided is negative.', 'IndexSizeError');
      if (!this._cur) { this.moveTo(x1, y1); return; }
      const inv = invert(this._s.m);
      if (!inv) return;
      const [x0, y0] = apply(inv, this._cur[0], this._cur[1]);
      const v1 = [x0 - x1, y0 - y1], v2 = [x2 - x1, y2 - y1];
      const l1 = Math.hypot(...v1), l2 = Math.hypot(...v2);
      const cross = v1[0] * v2[1] - v1[1] * v2[0];
      if (!l1 || !l2 || !r || Math.abs(cross) < 1e-9) { this.lineTo(x1, y1); return; }
      const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2);
      const angle = Math.acos(Math.max(-1, Math.min(1, cos)));
      const d = r / Math.tan(angle / 2);
      const t1 = [x1 + (v1[0] / l1) * d, y1 + (v1[1] / l1) * d];
      const t2 = [x1 + (v2[0] / l2) * d, y1 + (v2[1] / l2) * d];
      // The centre sits along the bisector, r from both tangents.
      const bis = [v1[0] / l1 + v2[0] / l2, v1[1] / l1 + v2[1] / l2];
      const bl = Math.hypot(...bis);
      const h = Math.hypot(d, r);
      const c = [x1 + (bis[0] / bl) * h, y1 + (bis[1] / bl) * h];
      const s = Math.atan2(t1[1] - c[1], t1[0] - c[0]);
      const e = Math.atan2(t2[1] - c[1], t2[0] - c[0]);
      this.lineTo(t1[0], t1[1]);
      this.arc(c[0], c[1], r, s, e, cross > 0);
    }
    rect(x, y, w, h) {
      if (![x, y, w, h].every(v => Number.isFinite(+v))) return;
      this._moveDev(this._dev(x, y));
      this._lineDev(this._dev(x + w, y));
      this._lineDev(this._dev(x + w, y + h));
      this._lineDev(this._dev(x, y + h));
      this.closePath();
      this._moveDev(this._dev(x, y));
    }
    roundRect(x, y, w, h, radii = 0) {
      if (![x, y, w, h].every(v => Number.isFinite(+v))) return;
      const list = Array.isArray(radii) ? radii : [radii];
      const rad = v => (typeof v === 'object' && v ? Math.max(0, +v.x || 0) : Math.max(0, +v || 0));
      let [tl, tr, br, bl] = list.length === 1 ? [list[0], list[0], list[0], list[0]]
        : list.length === 2 ? [list[0], list[1], list[0], list[1]]
          : list.length === 3 ? [list[0], list[1], list[2], list[1]]
            : list.slice(0, 4);
      [tl, tr, br, bl] = [tl, tr, br, bl].map(rad);
      if (w < 0) { x += w; w = -w; [tl, tr, br, bl] = [tr, tl, bl, br]; }
      if (h < 0) { y += h; h = -h; [tl, tr, br, bl] = [bl, br, tr, tl]; }
      const f = Math.min(1, w / (tl + tr || Infinity), w / (bl + br || Infinity), h / (tl + bl || Infinity), h / (tr + br || Infinity));
      [tl, tr, br, bl] = [tl, tr, br, bl].map(r => r * f);
      const P = Math.PI;
      this.moveTo(x + tl, y);
      this.lineTo(x + w - tr, y);
      if (tr) this.arc(x + w - tr, y + tr, tr, -P / 2, 0);
      this.lineTo(x + w, y + h - br);
      if (br) this.arc(x + w - br, y + h - br, br, 0, P / 2);
      this.lineTo(x + bl, y + h);
      if (bl) this.arc(x + bl, y + h - bl, bl, P / 2, P);
      this.lineTo(x, y + tl);
      if (tl) this.arc(x + tl, y + tl, tl, P, P * 1.5);
      this.closePath();
      this._moveDev(this._dev(x, y));
    }

    // A Path2D, replayed through the current transform into a path of its
    // own; the context's own path is left as it was.
    _withPath(p, fn) {
      if (!p || !p.__ops) return false;
      const keep = [this._path, this._cur, this._start];
      this.beginPath();
      const replay = (ops, extra) => {
        ops.forEach(([name, args, m]) => {
          if (name === '__add') {
            const was = this._s.m;
            if (m) this._s.m = multiply(was, m);
            replay(args);
            this._s.m = was;
            return;
          }
          this[name](...args);
        });
      };
      replay(p.__ops);
      fn();
      [this._path, this._cur, this._start] = keep;
      return true;
    }

    // ── painting ──
    _alphaName(stroke, fill) {
      const key = `${fix4(stroke)} ${fix4(fill)}`;
      if (!this._alphas.has(key)) this._alphas.set(key, `GA${this._alphas.size}`);
      return this._alphas.get(key);
    }
    _colourOp(style, stroking) {
      const c = parseColour(style) || { r: 0, g: 0, b: 0, a: 1 };
      if (this._grey) {
        const y = (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
        return { op: `${fix4(y)} ${stroking ? 'G' : 'g'}`, a: c.a };
      }
      return { op: `${fix4(c.r / 255)} ${fix4(c.g / 255)} ${fix4(c.b / 255)} ${stroking ? 'RG' : 'rg'}`, a: c.a };
    }
    _strokeState() {
      const k = scaleOf(this._s.m);
      const s = this._s;
      const dash = s.dash.length ? `[${s.dash.map(d => num(d * k)).join(' ')}] ${num(s.dashOffset * k)} d` : '[] 0 d';
      return `${num(s.lineWidth * k)} w ${['butt', 'round', 'square'].indexOf(s.lineCap)} J `
        + `${['miter', 'round', 'bevel'].indexOf(s.lineJoin)} j ${num(s.miterLimit)} M ${dash}`;
    }
    _emitPath() { return this._path.join('\n'); }
    _hasPaint() { return this._path.some(op => !op.endsWith(' m')); }

    fill(a, b) {
      if (a && typeof a === 'object') { this._withPath(a, () => this.fill(b)); return; }
      if (!this._path.length || !this._hasPaint()) return;
      const rule = a === 'evenodd' ? 'f*' : 'f';
      if (this._s.fillStyle?.__pdfPaint) { this._gradientFill(this._s.fillStyle, a === 'evenodd'); return; }
      const c = this._colourOp(this._s.fillStyle, false);
      const alpha = c.a * this._s.globalAlpha;
      if (alpha <= 0) return;
      this._out.push(`/${this._alphaName(1, alpha)} gs ${c.op}\n${this._emitPath()}\n${rule}\n`);
    }
    stroke(p) {
      if (p && typeof p === 'object') { this._withPath(p, () => this.stroke()); return; }
      if (!this._path.length) return;
      const style = this._s.strokeStyle?.__pdfPaint ? this._s.strokeStyle.mid() : this._s.strokeStyle;
      const c = this._colourOp(style, true);
      const alpha = c.a * this._s.globalAlpha;
      if (alpha <= 0) return;
      this._out.push(`/${this._alphaName(alpha, 1)} gs ${c.op} ${this._strokeState()}\n${this._emitPath()}\nS\n`);
    }
    clip(a, b) {
      if (a && typeof a === 'object') { this._withPath(a, () => this.clip(b)); return; }
      if (!this._path.length) { this._out.push('0 0 m W n\n'); return; }
      this._out.push(`${this._emitPath()}\n${a === 'evenodd' ? 'W*' : 'W'} n\n`);
    }
    _rectPath(x, y, w, h, fn) {
      const keep = [this._path, this._cur, this._start];
      this.beginPath();
      this._moveDev(this._dev(x, y));
      this._lineDev(this._dev(x + w, y));
      this._lineDev(this._dev(x + w, y + h));
      this._lineDev(this._dev(x, y + h));
      this.closePath();
      fn();
      [this._path, this._cur, this._start] = keep;
    }
    fillRect(x, y, w, h) {
      if (![x, y, w, h].every(v => Number.isFinite(+v)) || !w || !h) return;
      this._rectPath(x, y, w, h, () => this.fill());
    }
    strokeRect(x, y, w, h) {
      if (![x, y, w, h].every(v => Number.isFinite(+v))) return;
      this._rectPath(x, y, w, h, () => this.stroke());
    }
    // Cleared paper is white paper.
    clearRect(x, y, w, h) {
      if (![x, y, w, h].every(v => Number.isFinite(+v)) || !w || !h) return;
      this._rectPath(x, y, w, h, () => {
        this._out.push(`/${this._alphaName(1, 1)} gs 1 g\n${this._emitPath()}\nf\n`);
      });
    }
    setLineDash(list) {
      if (!Array.isArray(list) && !(list && typeof list.length === 'number')) return;
      const d = Array.from(list, Number);
      if (d.some(v => !Number.isFinite(v) || v < 0)) return;
      this._s.dash = d.length % 2 ? d.concat(d) : d;
      if (this._s.dash.every(v => v === 0)) this._s.dash = [];
    }
    getLineDash() { return this._s.dash.slice(); }
    isPointInPath() { return false; }
    isPointInStroke() { return false; }

    // ── gradients and patterns ──
    createLinearGradient(x0, y0, x1, y1) { return this._gradient('linear', [x0, y0, x1, y1]); }
    createRadialGradient(x0, y0, r0, x1, y1, r1) { return this._gradient('radial', [x0, y0, r0, x1, y1, r1]); }
    createConicGradient(a, x, y) { return this._gradient('conic', [a, x, y]); }
    _gradient(kind, args) {
      const stops = [];
      return {
        __pdfPaint: true, kind, args, stops,
        addColorStop(offset, colour) {
          const p = real();
          p.fillStyle = '#000000';
          p.fillStyle = String(colour);
          stops.push([+offset, p.fillStyle]);
        },
        mid() { return stops.length ? stops[Math.floor(stops.length / 2)][1] : '#000000'; },
      };
    }
    // A pattern is a picture repeated; a sheet never fills with one, and
    // the PDF answers a pattern fill with nothing rather than a guess.
    createPattern() { return { __pdfPaint: true, kind: 'pattern', args: [], stops: [], addColorStop() {}, mid: () => 'rgba(0, 0, 0, 0)' }; }

    // A GRADIENT FILL AS A SMALL PICTURE OF ITSELF, clipped to its shape:
    // the path's box is painted on a real canvas with the real gradient, at
    // a quarter of the sheet's pixels (a gradient is soft by nature).
    _gradientFill(g, evenodd) {
      if (g.kind === 'pattern' || !this._path.length) return;
      const pts = [];
      this._path.forEach(op => {
        const n = op.split(' ').slice(0, -1).map(Number);
        for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]);
      });
      if (!pts.length) return;
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const W = this.canvas.width, H = this.canvas.height;
      const x0 = Math.max(0, Math.floor(Math.min(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys)));
      const x1 = Math.min(W, Math.ceil(Math.max(...xs))), y1 = Math.min(H, Math.ceil(Math.max(...ys)));
      if (x1 <= x0 || y1 <= y0) return;
      const q = 0.25;
      const cw = Math.max(1, Math.round((x1 - x0) * q)), ch = Math.max(1, Math.round((y1 - y0) * q));
      const cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch;
      const r = cv.getContext('2d');
      // Device space onto the small canvas, then the user transform on top,
      // so the gradient's own coordinates mean what they meant.
      const base = [q, 0, 0, q, -x0 * q, -y0 * q];
      r.setTransform(...multiply(base, this._s.m));
      const a = g.args;
      const real2 = g.kind === 'linear' ? r.createLinearGradient(...a)
        : g.kind === 'radial' ? r.createRadialGradient(...a)
          : (r.createConicGradient ? r.createConicGradient(...a) : r.createLinearGradient(0, 0, 1, 0));
      g.stops.forEach(([o, c]) => real2.addColorStop(o, c));
      r.fillStyle = real2;
      r.globalAlpha = this._s.globalAlpha;
      r.setTransform(1, 0, 0, 1, 0, 0);
      r.fillRect(0, 0, cw, ch);
      if (this._grey) greyPixels(r, cw, ch);
      const rgba = r.getImageData(0, 0, cw, ch).data;
      const name = this._addImage(rgba, cw, ch);
      this._out.push(`q\n${this._emitPath()}\n${evenodd ? 'W*' : 'W'} n\n/${this._alphaName(1, 1)} gs `
        + `${num(x1 - x0)} 0 0 ${num(-(y1 - y0))} ${num(x0)} ${num(y1)} cm /${name} Do\nQ\n`);
    }

    // ── pictures ──
    _addImage(rgba, width, height) {
      this._images.push({ rgba: new Uint8ClampedArray(rgba), width, height });
      return `Im${this._images.length - 1}`;
    }
    drawImage(src, ...args) {
      if (!src) return;
      const sw0 = src.naturalWidth || src.videoWidth || src.displayWidth || src.width || 0;
      const sh0 = src.naturalHeight || src.videoHeight || src.displayHeight || src.height || 0;
      if (!sw0 || !sh0) return;
      let sx = 0, sy = 0, sw = sw0, sh = sh0, dx, dy, dw, dh;
      if (args.length >= 8) [sx, sy, sw, sh, dx, dy, dw, dh] = args;
      else if (args.length >= 4) [dx, dy, dw, dh] = args;
      else { [dx, dy] = args; dw = sw0; dh = sh0; }
      if (![sx, sy, sw, sh, dx, dy, dw, dh].every(v => Number.isFinite(+v)) || !sw || !sh || !dw || !dh) return;
      // The picture at its own resolution, but never more pixels than the
      // flattened sheet would have given it.
      const k = scaleOf(this._s.m);
      const want = Math.max(1, Math.abs(dw * k)), wantH = Math.max(1, Math.abs(dh * k));
      const f = Math.min(1, want / Math.abs(sw), wantH / Math.abs(sh)) || 1;
      const cw = Math.max(1, Math.round(Math.abs(sw) * f)), ch = Math.max(1, Math.round(Math.abs(sh) * f));
      const cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch;
      const r = cv.getContext('2d');
      let rgba;
      try {
        r.drawImage(src, sx, sy, sw, sh, 0, 0, cw, ch);
        if (this._grey) greyPixels(r, cw, ch);
        rgba = r.getImageData(0, 0, cw, ch).data;
      } catch (e) { return; }   // a picture from elsewhere that will not be read: left off, as a tainted canvas would refuse it
      const name = this._addImage(rgba, cw, ch);
      // The unit square onto the destination box, top row at the top.
      const m = multiply(this._s.m, [dw, 0, 0, -dh, dx, dy + dh]);
      const alpha = this._s.globalAlpha;
      if (alpha <= 0) return;
      this._out.push(`q /${this._alphaName(1, alpha)} gs ${m.map(num).join(' ')} cm /${name} Do Q\n`);
    }
    createImageData(w, h) {
      if (w && typeof w === 'object') return new ImageData(w.width, w.height);
      return new ImageData(Math.max(1, Math.abs(w | 0)), Math.max(1, Math.abs(h | 0)));
    }
    // Reading back a sheet that is being written as instructions: there are
    // no pixels yet, so it reads as blank paper, transparent.
    getImageData(x, y, w, h) { return this.createImageData(w, h); }
    putImageData(img, dx, dy) {
      if (!img?.data) return;
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      cv.getContext('2d').putImageData(img, 0, 0);
      const keep = this._s;
      this._s = { ...keep, m: [1, 0, 0, 1, 0, 0], globalAlpha: 1 };
      this.drawImage(cv, dx, dy);
      this._s = keep;
    }

    // ── text ──
    _measureReal(text, baseline) {
      const p = real();
      p.font = this._s.font;
      if ('letterSpacing' in p) p.letterSpacing = this._s.letterSpacing;
      p.textBaseline = baseline || 'alphabetic';
      p.textAlign = 'left';
      return p.measureText(text);
    }
    measureText(text) {
      const p = real();
      p.font = this._s.font;
      if ('letterSpacing' in p) p.letterSpacing = this._s.letterSpacing;
      p.textBaseline = this._s.textBaseline;
      p.textAlign = this._s.textAlign;
      p.direction = this._s.direction === 'rtl' ? 'rtl' : 'ltr';
      return p.measureText(String(text));
    }
    _text(text, x, y, maxWidth, stroking) {
      text = String(text).replace(/[\t\n\f\r]/g, ' ');
      if (!text || !Number.isFinite(+x) || !Number.isFinite(+y)) return;
      const s = this._s;
      const font = parseFont(s.font);
      const width = this._measureReal(text).width;
      let hscale = 1;
      if (maxWidth !== undefined && Number.isFinite(+maxWidth)) {
        if (+maxWidth <= 0) return;
        if (width > maxWidth) hscale = maxWidth / width;
      }
      const rtl = s.direction === 'rtl';
      const align = s.textAlign === 'start' ? (rtl ? 'right' : 'left')
        : s.textAlign === 'end' ? (rtl ? 'left' : 'right') : s.textAlign;
      const shown = width * hscale;
      const dx = align === 'right' ? -shown : align === 'center' ? -shown / 2 : 0;
      // From the asked baseline down to the alphabetic one, as the browser
      // measures it for this very font.
      let dy = 0;
      if (s.textBaseline !== 'alphabetic') {
        const a = this._measureReal(text, 'alphabetic');
        const b = this._measureReal(text, s.textBaseline);
        dy = (a.fontBoundingBoxAscent ?? 0) - (b.fontBoundingBoxAscent ?? 0);
      }
      const m = s.m;
      const tx = +x + dx, ty = +y + dy;
      const tm = [m[0] * hscale, m[1] * hscale, -m[2], -m[3], m[0] * tx + m[2] * ty + m[4], m[1] * tx + m[3] * ty + m[5]];
      const style = stroking ? s.strokeStyle : s.fillStyle;
      const c = this._colourOp(style?.__pdfPaint ? style.mid() : style, stroking);
      const alpha = c.a * s.globalAlpha;
      if (alpha <= 0) return;
      const spacing = parseFloat(s.letterSpacing) || 0;
      this._fonts.add(font.key);
      this._out.push({
        text, font, size: font.size, tm, spacing,
        pre: `/${this._alphaName(stroking ? alpha : 1, stroking ? 1 : alpha)} gs ${c.op}`
          + (stroking ? ` ${num(s.lineWidth * scaleOf(m))} w` : ''),
        mode: stroking ? 1 : 0,
      });
    }
    fillText(text, x, y, maxWidth) { this._text(text, x, y, maxWidth, false); }
    strokeText(text, x, y, maxWidth) { this._text(text, x, y, maxWidth, true); }
  }

  const greyPixels = (r, w, h) => {
    const img = r.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29 + 128) >> 8;
      d[i] = d[i + 1] = d[i + 2] = y;
    }
    r.putImageData(img, 0, 0);
  };

  // A normalised canvas font string ('italic 600 12px "Barlow Condensed",
  // sans-serif') into the face the PDF will use.
  const parseFont = str => {
    const m = /^(.*?)([\d.]+)px(?:\s*\/\s*[^\s]+)?\s+(.+)$/.exec(str) || [];
    const pre = (m[1] || '').toLowerCase();
    const size = +m[2] || 10;
    const families = (m[3] || 'sans-serif').split(',').map(f => f.trim().replace(/^["']|["']$/g, '').toLowerCase());
    const italic = /\b(italic|oblique)\b/.test(pre);
    const w = /\b([1-9]00)\b/.exec(pre);
    const weight = w ? +w[1] : /\bbold\b/.test(pre) ? 700 : /\blighter\b/.test(pre) ? 300 : 400;
    for (const fam of families) {
      const faces = FAMILIES[fam];
      if (!faces) continue;
      const best = Object.keys(faces).map(Number).sort((a, b) => Math.abs(a - weight) - Math.abs(b - weight) || b - a)[0];
      return { key: faces[best], embedded: true, size, italic };
    }
    const bold = weight >= 600;
    const base = families.some(f => /mono|courier/.test(f)) ? 'Courier' : families.some(f => /^serif$|times|georgia/.test(f)) ? 'Times' : 'Helvetica';
    const key = base === 'Times'
      ? `Times-${bold && italic ? 'BoldItalic' : bold ? 'Bold' : italic ? 'Italic' : 'Roman'}`
      : `${base}${bold || italic ? '-' : ''}${bold ? 'Bold' : ''}${italic ? 'Oblique' : ''}`;
    return { key, embedded: false, size, italic };
  };

  // ── TRUETYPE, read just enough to embed ─────────────────────────────────
  const fontCache = new Map();
  const loadFont = key => {
    if (!fontCache.has(key)) {
      fontCache.set(key, fetch(`${FONT_DIR}${key}.ttf`).then(r => {
        if (!r.ok) throw new Error(`the ${key} type could not be fetched`);
        return r.arrayBuffer();
      }).then(buf => readTrueType(new Uint8Array(buf), key)).catch(error => { fontCache.delete(key); throw error; }));
    }
    return fontCache.get(key);
  };
  const readTrueType = (bytes, key) => {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tables = {};
    const n = v.getUint16(4);
    for (let i = 0; i < n; i += 1) {
      const at = 12 + i * 16;
      const tag = String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));
      tables[tag] = { offset: v.getUint32(at + 8), length: v.getUint32(at + 12) };
    }
    const head = tables.head.offset;
    const upm = v.getUint16(head + 18);
    const bbox = [v.getInt16(head + 36), v.getInt16(head + 38), v.getInt16(head + 40), v.getInt16(head + 42)];
    const hhea = tables.hhea.offset;
    const ascent = v.getInt16(hhea + 4), descent = v.getInt16(hhea + 6);
    const nMetrics = v.getUint16(hhea + 34);
    const numGlyphs = v.getUint16(tables.maxp.offset + 4);
    const widths = new Array(numGlyphs);
    let last = 0;
    for (let g = 0; g < numGlyphs; g += 1) {
      if (g < nMetrics) last = v.getUint16(tables.hmtx.offset + g * 4);
      widths[g] = Math.round(last * 1000 / upm);
    }
    let capHeight = Math.round(ascent * 0.7);
    if (tables['OS/2'] && v.getUint16(tables['OS/2'].offset) >= 2) capHeight = v.getInt16(tables['OS/2'].offset + 88);
    let italicAngle = 0;
    if (tables.post) italicAngle = v.getInt32(tables.post.offset + 4) / 65536;
    // The (3,1) cmap, format 4: Unicode BMP to glyph.
    const cmap = new Map();
    const c0 = tables.cmap.offset;
    const count = v.getUint16(c0 + 2);
    let sub = -1;
    for (let i = 0; i < count; i += 1) {
      const p = v.getUint16(c0 + 4 + i * 8), e = v.getUint16(c0 + 6 + i * 8);
      if (p === 3 && e === 1) sub = c0 + v.getUint32(c0 + 8 + i * 8);
    }
    if (sub >= 0 && v.getUint16(sub) === 4) {
      const segX2 = v.getUint16(sub + 6);
      const ends = sub + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
      for (let s = 0; s < segX2; s += 2) {
        const end = v.getUint16(ends + s), start = v.getUint16(starts + s);
        const delta = v.getInt16(deltas + s), range = v.getUint16(ranges + s);
        for (let ch = start; ch <= end && ch !== 0xffff; ch += 1) {
          let g;
          if (!range) g = (ch + delta) & 0xffff;
          else {
            const at = ranges + s + range + (ch - start) * 2;
            g = v.getUint16(at);
            if (g) g = (g + delta) & 0xffff;
          }
          if (g) cmap.set(ch, g);
        }
      }
    }
    const name = key.split('-').map((w, i, a) => (i === a.length - 1 && /^\d+$/.test(w)
      ? { 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold' }[w] || w
      : w[0].toUpperCase() + w.slice(1)));
    const weightWord = name.pop();
    return {
      bytes, upm, widths, cmap, numGlyphs, ascent: Math.round(ascent * 1000 / upm), descent: Math.round(descent * 1000 / upm),
      capHeight: Math.round(capHeight * 1000 / upm), bbox: bbox.map(b => Math.round(b * 1000 / upm)), italicAngle,
      postScriptName: `${name.join('')}-${weightWord}`,
    };
  };

  // WinAnsi for the built-in fonts: Latin-1 as is, the cp1252 extras mapped.
  const CP1252 = { 0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f, 0x2032: 0x27, 0x2033: 0x22, 0x2212: 0x2d };
  const winAnsi = text => {
    let out = '';
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      const b = cp >= 0x20 && cp < 0x7f ? cp : cp >= 0xa0 && cp <= 0xff ? cp : CP1252[cp] || 0x3f;
      out += b === 0x28 || b === 0x29 || b === 0x5c ? `\\${String.fromCharCode(b)}`
        : b < 0x7f ? String.fromCharCode(b) : `\\${b.toString(8).padStart(3, '0')}`;
    }
    return `(${out})`;
  };

  // A stand-in canvas: what the painters read (width, height, getContext)
  // and what the writer looks for (pdfVector).
  const create = (width, height, { grey = false } = {}) => {
    const canvas = { width: Math.round(width), height: Math.round(height), style: {} };
    const ctx = new PdfContext(canvas, { grey });
    canvas.getContext = kind => (kind === '2d' ? ctx : null);
    canvas.pdfVector = ctx;
    canvas.toBlob = cb => cb(null);
    canvas.toDataURL = () => 'data:,';
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: canvas.width, height: canvas.height, right: canvas.width, bottom: canvas.height, x: 0, y: 0 });
    return canvas;
  };

  // Path2D, for the length of one painting, is a kind the PDF context can
  // read back; a real canvas still takes it, since it is a real Path2D too.
  const withPath2D = fn => {
    if (!PdfPath2D) return fn();
    const was = window.Path2D;
    window.Path2D = PdfPath2D;
    try { return fn(); } finally { window.Path2D = was; }
  };

  // ── INTO THE FILE: called by pdf-writer.js ──────────────────────────────
  // Resolves the fonts a document used, then hands back a page builder.
  // `alloc` numbers an object, `put(n, parts)` writes it, `deflate(bytes)`
  // packs a stream (or returns null where the browser cannot).
  const fontsFor = async contexts => {
    const keys = new Set();
    contexts.forEach(c => c._fonts.forEach(k => keys.add(k)));
    const loaded = new Map();
    for (const key of keys) {
      if (FAMILIES_FILES.has(key)) loaded.set(key, await loadFont(key));
    }
    return loaded;
  };
  // Every byte of the pixels, hashed (FNV-1a, two seeds): equal pictures
  // and only equal pictures share an object.
  const fingerprint = ({ rgba, width, height }) => {
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < rgba.length; i += 1) {
      h1 = Math.imul(h1 ^ rgba[i], 16777619);
      h2 = Math.imul(h2 ^ rgba[i], 2246822519);
    }
    return `${width}x${height}:${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
  };
  const FAMILIES_FILES = new Set(Object.values(FAMILIES).flatMap(f => Object.values(f)));

  const writer = async ({ contexts, alloc, put, deflate, encodeImage, bytes }) => {
    const loaded = await fontsFor(contexts);
    const fontObjects = new Map();   // key -> { n, used: Map(gid -> text), info }
    const pictures = new Map();      // fingerprint -> object number
    const fontRef = key => {
      if (!fontObjects.has(key)) fontObjects.set(key, { n: alloc(), used: new Map(), info: loaded.get(key) || null });
      return fontObjects.get(key);
    };
    const stream = async (dict, data) => {
      const raw = typeof data === 'string' ? bytes(data) : data;
      const packed = await deflate(raw);
      return packed
        ? [`<< ${dict} /Filter /FlateDecode /Length ${packed.length} >>\nstream\n`, packed, '\nendstream']
        : [`<< ${dict} /Length ${raw.length} >>\nstream\n`, raw, '\nendstream'];
    };

    // One page: content stream and resources, as objects. Returns the
    // page's /Resources and /Contents.
    const page = async (ctx, widthPt, heightPt) => {
      const k = widthPt / ctx.canvas.width;
      const kh = heightPt / ctx.canvas.height;
      const fontNames = new Map();
      let body = `${fix4(k)} 0 0 ${fix4(-kh)} 0 ${num(heightPt)} cm\n`;
      const parts = [];
      for (const piece of ctx._out) {
        if (typeof piece === 'string') { parts.push(piece); continue; }
        const f = fontRef(piece.font.key);
        if (!fontNames.has(piece.font.key)) fontNames.set(piece.font.key, `F${fontNames.size}`);
        const name = fontNames.get(piece.font.key);
        let shown;
        if (f.info) {
          let hex = '';
          for (const ch of piece.text) {
            const cp = ch.codePointAt(0);
            const g = f.info.cmap.get(cp) || 0;
            if (g && !f.used.has(g)) f.used.set(g, ch);
            hex += g.toString(16).padStart(4, '0');
          }
          shown = `<${hex}>`;
        } else shown = winAnsi(piece.text);
        // A face the PDF has no italic of is slanted instead.
        const tm = piece.font.italic && f.info && !f.info.italicAngle
          ? multiply(piece.tm, [1, 0, 0.2, 1, 0, 0]) : piece.tm;
        parts.push(`BT ${piece.pre} /${name} ${num(piece.size)} Tf ${piece.mode} Tr ${num(piece.spacing)} Tc `
          + `${tm.map(v => fix4(v)).join(' ')} Tm ${shown} Tj ET\n`);
      }
      for (let i = 0; i < ctx._depth; i += 1) parts.push('Q\n');
      body += parts.join('');

      const res = [];
      if (fontNames.size) res.push(`/Font << ${[...fontNames].map(([key, nm]) => `/${nm} ${fontRef(key).n} 0 R`).join(' ')} >>`);
      if (ctx._alphas.size) {
        res.push(`/ExtGState << ${[...ctx._alphas].map(([key, nm]) => {
          const [CA, ca] = key.split(' ');
          return `/${nm} << /Type /ExtGState /CA ${CA} /ca ${ca} >>`;
        }).join(' ')} >>`);
      }
      if (ctx._images.length) {
        const refs = [];
        for (let i = 0; i < ctx._images.length; i += 1) {
          // The same picture on every sheet (the logo) is stored once.
          const image = ctx._images[i];
          const key = fingerprint(image);
          let n = pictures.get(key);
          if (!n) { n = await encodeImage(image); pictures.set(key, n); }
          refs.push(`/Im${i} ${n} 0 R`);
        }
        res.push(`/XObject << ${refs.join(' ')} >>`);
      }
      const contents = alloc();
      put(contents, await stream('', body));
      return { resources: `<< ${res.join(' ')} >>`, contents };
    };

    // After every page: the fonts, each with what the pages used of it.
    const finish = async () => {
      for (const [key, f] of fontObjects) {
        if (!f.info) {
          put(f.n, `<< /Type /Font /Subtype /Type1 /BaseFont /${key} /Encoding /WinAnsiEncoding >>`);
          continue;
        }
        const info = f.info;
        const cid = alloc(), desc = alloc(), file = alloc(), uni = alloc();
        put(f.n, `<< /Type /Font /Subtype /Type0 /BaseFont /${info.postScriptName} /Encoding /Identity-H `
          + `/DescendantFonts [${cid} 0 R] /ToUnicode ${uni} 0 R >>`);
        put(cid, `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${info.postScriptName} `
          + '/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> '
          + `/FontDescriptor ${desc} 0 R /CIDToGIDMap /Identity /DW 500 /W [0 [${info.widths.join(' ')}]] >>`);
        put(desc, `<< /Type /FontDescriptor /FontName /${info.postScriptName} /Flags 4 `
          + `/FontBBox [${info.bbox.join(' ')}] /ItalicAngle ${num(info.italicAngle)} /Ascent ${info.ascent} `
          + `/Descent ${info.descent} /CapHeight ${info.capHeight} /StemV 80 /FontFile2 ${file} 0 R >>`);
        put(file, await stream(`/Length1 ${info.bytes.length}`, info.bytes));
        const hex4 = n => n.toString(16).padStart(4, '0');
        const utf16 = s => [...s].map(ch => {
          const cp = ch.codePointAt(0);
          if (cp < 0x10000) return hex4(cp);
          const u = cp - 0x10000;
          return hex4(0xd800 + (u >> 10)) + hex4(0xdc00 + (u & 0x3ff));
        }).join('');
        const entries = [...f.used].sort((a, b) => a[0] - b[0]);
        const chunks = [];
        for (let i = 0; i < entries.length; i += 100) {
          const part = entries.slice(i, i + 100);
          chunks.push(`${part.length} beginbfchar\n${part.map(([g, ch]) => `<${hex4(g)}> <${utf16(ch)}>`).join('\n')}\nendbfchar`);
        }
        const cmap = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n'
          + '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n'
          + '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n'
          + '1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n'
          + `${chunks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
        put(uni, await stream('', cmap));
      }
    };
    return { page, finish };
  };

  window.DraftPdfCanvas = Object.freeze({ create, withPath2D, writer, parseFont, FONT_DIR });
})();
}
