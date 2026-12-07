// THE BONE AT THE FOOT, AND TAKE PHOTO -- spending bones in the viewer.
//
// jb, 28 Nov 2026:
//   - "we should add a bone button to the 3D viewer maybe?" ... "can we have
//     the bone button position in a similar location bottom center?" ...
//     "when they press it ask them if they would like to take a photo or
//     export the 3D model". The bone wears the wallet's count, the drafter's
//     art for the skin (shell-bars.js BONE_ART), and opens a card: TAKE
//     PHOTO and EXPORT 3D MODEL 1 bone each, PRINT MODEL 5 (jb, 29 Nov 2026).
//   - "in the 3D area we should also allow the user to TAKE PHOTO" ... "and
//     give them a file JPG or PNG etc whatever they choose" ... "make a photo
//     1 bone too". What is on screen -- the angle, the levels that are on,
//     the section, textures and edges as set -- drawn again off screen at 1,
//     2 or 4 times the window, with no buttons in it, saved as PNG, JPG or
//     WEBP. The bone is taken once the picture is saved (a cancelled save
//     picker is free), the rule EXPORT and PRINT MODEL keep.
//
//
// THE FRAME (jb, 29 Nov 2026): "when the user wants to take a photo we
// should allow him to change the size of the photo" ... "i mean have
// rectangle to frame the house in the photo" ... "make it so when they make
// the frame a bone button appears in the bottom center and they press it to
// finialize the photo". With the TAKE PHOTO box open, a drag on the stage
// draws a rectangle; the picture is only what is inside it. Drag inside it
// to move it, its corners and sides to size it; right-drag still slides the
// house and the wheel zooms. Once there is a frame the bone at the foot
// lights up and says so: pressing it takes the photo (the same bone the box
// says). 1x / 2x / 4x times the frame's size on screen. WHOLE VIEW drops
// the frame. The frame is kept as parts of the stage, so it holds its place
// when the window is sized.
//
// THE SET SHAPES (jb, 2 Dec 2026): "can we add buttons beside the WHOLE VIEW
// button have a couple standard aspect ratios that will place rectangles on
// the scree they can change H-V if they want and scale but the ASPECT ratio
// loced" ... "so when they press it a good size apect ration rectange appear
// on the viewport they can move anround and adjust size". 16:9, 4:3, 3:2
// and 1:1 beside WHOLE VIEW: each puts a frame of that shape in the middle of
// the stage, as big as fits with a margin. Moved as before; its corners and
// sides size it about the far corner (or far side's middle) and the shape
// holds. H / V (or the lit shape pressed again) turns it wide to tall. A
// frame drawn out new while a shape is lit comes out that shape; WHOLE VIEW
// (or Esc) lets the shape go and the next frame drawn is free again.
// "and then a last buttons FREEHAND RECTANLGE": the frame of any shape, as
// it always was; pressed with a set shape up it lets the shape go and keeps
// the frame where it is, with none up it puts one in the middle.
// "maybe has a spot where it shows what current WIDTH / HEIGHT is and allow
// them to change it. if they chose ASPECT RATIO LOCK change both when they
// change either side": WIDTH / HEIGHT are the photo's own pixels, typed in
// exactly. With a set shape (or the whole view, the window's shape) a new
// width makes the height and the other way; a FREEHAND frame takes each on
// its own and changes shape to suit. The frame on screen takes the typed
// shape about its middle; the photo is drawn at the typed size exactly, so
// 1x / 2x / 4x go dark until one is pressed or the frame is dragged.
//
// Always drawn by the plain painter, whatever is on screen: it draws at any
// size on any computer, jb's PC without a graphics card included.
(function () {
  'use strict';
  if (window.DraftViewerPhoto) return;

  const $ = id => document.getElementById(id);
  const V = () => window.DraftViewer;
  const W = () => window.DraftBoneWallet;
  const PREF_KEY = 'draft-viewer-photo';
  const FORMATS = Object.freeze({
    png: { mime: 'image/png', ext: 'png', label: 'PNG' },
    jpg: { mime: 'image/jpeg', ext: 'jpg', label: 'JPG', quality: 0.92 },
    webp: { mime: 'image/webp', ext: 'webp', label: 'WEBP', quality: 0.92 },
  });
  const SCALES = [1, 2, 4];
  // The most pixels one picture may have: past this a browser's canvas, or
  // the plain painter's memory for depth, gives out. A 4x of a big window
  // is brought down to fit, and the panel says the size it will be.
  const MAX_PIXELS = 16e6;
  const MAX_SIDE = 8192;

  const ART = Object.freeze({
    ruff: '../assets/bone-red.png',
    rough: '../assets/house-blue-off.png',
  });

  const bonesWord = n => (W() ? W().bonesWord(n) : `${n} bone${n === 1 ? '' : 's'}`);
  const held = () => (W() ? W().read().balance : 0);
  const cost = () => (W() && W().COSTS.photo3d ? W().COSTS.photo3d : 1);

  function prefs() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(PREF_KEY) || 'null'); } catch (e) { p = null; }
    p = p && typeof p === 'object' ? p : {};
    return { format: FORMATS[p.format] ? p.format : 'png', scale: SCALES.includes(p.scale) ? p.scale : 2 };
  }
  function setPref(key, value) {
    const p = { ...prefs(), [key]: value };
    try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (e) { /* private window */ }
  }

  // ── THE FRAME ──────────────────────────────────────────────────────────
  // { x, y, w, h } as parts (0..1) of the stage, or null for the whole view.
  let frame = null;
  const MIN_PX = 24;   // smallest frame side on screen
  // The set shape, width over height lying wide; null is a free frame.
  const RATIOS = Object.freeze({ '16:9': 16 / 9, '4:3': 4 / 3, '3:2': 3 / 2, '1:1': 1 });
  let ratio = null;    // { key, tall }
  const ratioWH = () => (ratio ? (ratio.tall ? 1 / RATIOS[ratio.key] : RATIOS[ratio.key]) : null);
  const FILL = 0.8;    // a new set-shape frame: as big as fits in 80% of the stage
  // The photo's size typed in WIDTH / HEIGHT, { w, h } pixels; null when it
  // is the frame times 1x / 2x / 4x.
  let exact = null;
  const stageSize = () => {
    const st = $('stage');
    return { w: Math.max(16, st ? st.clientWidth : 800), h: Math.max(16, st ? st.clientHeight : 600) };
  };

  // The picture's size in pixels for a scale: the frame (or the whole
  // stage) times the scale, brought down (same shape) to the limits. `full`
  // is the whole view at that size, and where the frame sits in it.
  function sizeFor(scale, fr = frame) {
    const { w: w0, h: h0 } = stageSize();
    const f = fr || { x: 0, y: 0, w: 1, h: 1 };
    if (exact && fr === frame) {
      // Typed in: that many pixels, the view drawn big enough to fill them.
      const k = exact.w / (w0 * f.w);
      const full = fr ? { W: w0 * k, H: h0 * k, x: f.x * w0 * k, y: f.y * h0 * k } : null;
      return { w: exact.w, h: exact.h, full };
    }
    let w = w0 * f.w * scale, h = h0 * f.h * scale;
    const shrink = Math.min(1, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));
    const k = scale * shrink;
    w = Math.max(16, Math.round(w * shrink)); h = Math.max(16, Math.round(h * shrink));
    // A set shape saves that shape to the pixel, not the frame's rounding.
    if (fr && fr === frame && ratio) h = Math.max(16, Math.round(w / ratioWH()));
    const full = fr ? { W: w0 * k, H: h0 * k, x: f.x * w0 * k, y: f.y * h0 * k } : null;
    return { w, h, full };
  }

  // Draw what is on screen (or the framed part of it) into a canvas of w x h.
  function draw(w, h, full) {
    const v = V();
    const canvas = document.createElement('canvas');
    const painter = window.DraftPaintCanvas.create(canvas);
    painter.setFaces(v.state.shown);
    painter.render(v.state.camera, { ...v.LOOK }, full ? { W: w, H: h, full } : { W: w, H: h });
    if (painter.dispose) painter.dispose();
    return canvas;
  }

  const toBlob = (canvas, f) => new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error(`this browser cannot write ${f.label}`))), f.mime, f.quality);
  });

  function baseName() {
    const n = String((V() && V().state.name) || 'house').replace(/\.(draft|json|zip)$/i, '').replace(/[\\/:*?"<>|]+/g, '-');
    return n || 'house';
  }

  function showToll(said) {
    const el = $('photo-toll');
    const c = cost(), have = held();
    const short = have < c;
    el.textContent = said || (short
      ? `A photo costs ${bonesWord(c)} and you have ${have}. A free bone drips in every hour.`
      : `Each photo costs ${bonesWord(c)} (you have ${have}).`);
    el.classList.toggle('warn', short && !said);
  }

  function showPanel() {
    const p = prefs();
    document.querySelectorAll('[data-photo-format]').forEach(b => b.classList.toggle('lit', b.dataset.photoFormat === p.format));
    document.querySelectorAll('[data-photo-scale]').forEach(b => b.classList.toggle('lit', !exact && Number(b.dataset.photoScale) === p.scale));
    const { w, h } = sizeFor(p.scale);
    $('photo-size-note').textContent = exact ? 'typed in below' : `${w} x ${h} pixels`;
    if (document.activeElement !== $('photo-w')) $('photo-w').value = String(w);
    if (document.activeElement !== $('photo-h')) $('photo-h').value = String(h);
    $('photo-wh-note').textContent = ratio
      ? `Shape held at ${ratio.tall && ratio.key !== '1:1' ? ratio.key.split(':').reverse().join(':') : ratio.key}: type either, the other follows.`
      : frame
        ? 'FREEHAND: type each on its own, the frame takes that shape.'
        : 'The whole view keeps the window\'s shape: type either, the other follows.';
    $('photo-frame-note').textContent = frame && ratio
      ? `${ratio.key} frame, ${ratio.key === '1:1' ? 'square' : ratio.tall ? 'tall' : 'wide'}. Drag inside it to move it, its corners or sides to size it: the shape stays.${ratio.key === '1:1' ? '' : ' H / V turns it.'}`
      : frame
        ? 'Framed. Drag inside it to move it, its corners to size it, or drag out a new one.'
        : 'Drag on the house to draw a frame around what you want, or pick a shape. No frame takes the whole view.';
    $('photo-whole').classList.toggle('lit', !frame);
    $('photo-free').classList.toggle('lit', !!frame && !ratio);
    document.querySelectorAll('[data-photo-ratio]').forEach(b => b.classList.toggle('lit', !!ratio && b.dataset.photoRatio === ratio.key));
    const turn = $('photo-turn');
    turn.disabled = !ratio || ratio.key === '1:1';
    turn.classList.toggle('lit', !!ratio && ratio.tall && ratio.key !== '1:1');
    showToll();
    paintFrame();
  }

  // Put the rectangle on screen, and light the bone when there is one.
  function paintFrame() {
    const layer = $('photo-frame-layer'), box = $('photo-frame');
    const open = !$('photo').hidden;
    const on = open && !!frame;
    layer.hidden = !open;
    $('stage').classList.toggle('photo-framing', open);
    box.hidden = !on;
    if (on) {
      box.style.left = `${frame.x * 100}%`; box.style.top = `${frame.y * 100}%`;
      box.style.width = `${frame.w * 100}%`; box.style.height = `${frame.h * 100}%`;
    }
    const foot = $('bone-foot');
    foot.toggleAttribute('data-shutter', on);
    $('bone-say').hidden = !on;
    if (on) $('bone-say').textContent = `PRESS THE BONE TO TAKE THE PHOTO (${bonesWord(cost())})`;
    document.body.dataset.photoFrame = on ? [frame.x, frame.y, frame.w, frame.h].map(n => n.toFixed(4)).join(',') : '';
  }

  function setFrame(fr, keepExact) {
    frame = fr;
    if (!fr) ratio = null;   // WHOLE VIEW / Esc lets the shape go
    if (!keepExact) exact = null;
    if (!$('photo').hidden) showPanel();
  }

  // A frame of w x h screen pixels about (cx, cy), brought down (same
  // shape) to fit the stage and kept on it, as parts of the stage.
  function fitAbout(cx, cy, w, h) {
    const { w: W, h: H } = stageSize();
    const k = Math.min(1, W / w, H / h);
    w *= k; h *= k;
    const x = Math.max(0, Math.min(W - w, cx - w / 2)), y = Math.max(0, Math.min(H - h, cy - h / 2));
    return { x: x / W, y: y / H, w: w / W, h: h / H };
  }

  // A shape button: a new frame of that shape in the middle; the lit one
  // pressed again turns it.
  function pickRatio(key) {
    if (!RATIOS[key]) return;
    if (ratio && ratio.key === key && frame) { turnFrame(); return; }
    ratio = { key, tall: !!(ratio && ratio.tall) };
    const r = ratioWH(), { w: W, h: H } = stageSize();
    let w = W * FILL, h = w / r;
    if (h > H * FILL) { h = H * FILL; w = h * r; }
    setFrame(fitAbout(W / 2, H / 2, w, h));
  }

  // FREEHAND RECTANGLE: any shape. The frame up stays where it is, its
  // shape let go; with none, one in the middle to drag about or draw over.
  function pickFree() {
    ratio = null;
    if (frame) { setFrame(frame, true); return; }
    const { w: W, h: H } = stageSize();
    setFrame(fitAbout(W / 2, H / 2, W * FILL, H * FILL));
  }

  // WIDTH / HEIGHT typed in (which: 'w' or 'h'). Held shapes make the
  // other side; the photo's limits bring both down together.
  function typeSize(which) {
    const p = prefs();
    const now = sizeFor(p.scale);
    let w = Math.round(Number($('photo-w').value)), h = Math.round(Number($('photo-h').value));
    if (!(w > 0)) w = now.w;
    if (!(h > 0)) h = now.h;
    const { w: W, h: H } = stageSize();
    const r = ratio ? ratioWH() : frame ? null : W / H;
    if (r) { if (which === 'h') w = h * r; else h = w / r; }
    const shrink = Math.min(1, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));
    w *= shrink; h *= shrink;
    const grow = Math.max(1, 16 / Math.min(w, h));
    w *= grow; h *= grow;
    // The side typed is rounded; with a held shape the other follows it.
    if (r && which === 'h') { h = Math.round(h); w = Math.round(h * r); }
    else if (r) { w = Math.round(w); h = Math.round(w / r); }
    else { w = Math.round(w); h = Math.round(h); }
    exact = { w, h };
    if (frame) {
      // The frame takes that shape about its middle, at the size 1x / 2x /
      // 4x would give it, kept on the stage.
      const cx = (frame.x + frame.w / 2) * W, cy = (frame.y + frame.h / 2) * H;
      setFrame(fitAbout(cx, cy, w / p.scale, h / p.scale), true);
    } else if (!$('photo').hidden) showPanel();
  }

  // H / V: the set-shape frame on its side, about its own middle.
  function turnFrame() {
    if (!ratio || ratio.key === '1:1') return;
    ratio.tall = !ratio.tall;
    if (!frame) { pickRatio(ratio.key); return; }
    const { w: W, h: H } = stageSize();
    const w = frame.w * W, h = frame.h * H;
    if (exact) exact = { w: exact.h, h: exact.w };   // a typed size turns with it
    setFrame(fitAbout((frame.x + frame.w / 2) * W, (frame.y + frame.h / 2) * H, h, w), !!exact);
  }

  // The window sized: a set-shape frame keeps its shape (the stage's own
  // shape may have changed under it), its width and middle.
  function refit() {
    if (!ratio || !frame) return;
    const { w: W, h: H } = stageSize();
    const w = frame.w * W;
    frame = fitAbout((frame.x + frame.w / 2) * W, (frame.y + frame.h / 2) * H, w, w / ratioWH());
  }

  // A set-shape box held at (ax, ay): sx / sy say which way it grows from
  // there (+1 right / down, -1 left / up, 0 centred on it). wantW / wantH
  // are where the mouse would put the sides (null for a side not dragged).
  // Drawn out, the bigger wins; a corner of a frame (cur, its old size)
  // goes by the side the mouse moved more, so it shrinks as well as grows.
  // The shape holds and the stage bounds it.
  function lockedBox(ax, ay, sx, sy, wantW, wantH, W, H, cur) {
    const r = ratioWH();
    let w;
    if (wantW != null && wantH != null && cur) {
      w = Math.abs(wantW - cur.w) / cur.w >= Math.abs(wantH - cur.h) / cur.h ? wantW : wantH * r;
    } else w = Math.max(wantW == null ? 0 : wantW, wantH == null ? 0 : wantH * r);
    w = Math.max(w, MIN_PX, MIN_PX * r);
    let h = w / r;
    const room = (s, a, L) => (s > 0 ? L - a : s < 0 ? a : 2 * Math.min(a, L - a));
    const k = Math.min(1, room(sx, ax, W) / w, room(sy, ay, H) / h);
    w *= k; h *= k;
    const x0 = sx > 0 ? ax : sx < 0 ? ax - w : ax - w / 2;
    const y0 = sy > 0 ? ay : sy < 0 ? ay - h : ay - h / 2;
    return [x0, y0, x0 + w, y0 + h];
  }

  // The mouse on the stage while the box is open: caught before the orbit
  // drag. Left button draws, moves or sizes the frame; the rest (right-drag
  // slides, wheel zooms) go on to the house.
  function wireFrame() {
    const stage = $('stage');
    const onUi = e => !!(e.target.closest && e.target.closest('.panel, #embed-bar, #pad, #pad-tab, #bone-foot, #walk, #walk-reset, #walk-pad'));
    let drag = null;
    const at = e => {
      const r = stage.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, W: r.width, H: r.height };
    };
    stage.addEventListener('pointerdown', e => {
      if ($('photo').hidden || e.button !== 0 || e.shiftKey || e.ctrlKey || onUi(e)) return;
      if (document.body.dataset.walking === '1') return;
      e.stopPropagation(); e.preventDefault();
      const p = at(e);
      const grip = e.target.dataset && e.target.dataset.grip;
      const px = frame ? { x: frame.x * p.W, y: frame.y * p.H, w: frame.w * p.W, h: frame.h * p.H } : null;
      if (grip && px) drag = { mode: 'size', grip, start: p, px };
      else if (e.target.id === 'photo-frame' && px) drag = { mode: 'move', start: p, px };
      else drag = { mode: 'draw', start: p };
      drag.id = e.pointerId;
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* gone */ }
    }, true);
    stage.addEventListener('pointermove', e => {
      if (!drag || drag.id !== e.pointerId) return;
      e.stopPropagation();
      const p = at(e), s = drag.start;
      const clampX = v => Math.max(0, Math.min(p.W, v)), clampY = v => Math.max(0, Math.min(p.H, v));
      let x0, y0, x1, y1;
      if (drag.mode === 'draw' && ratio) {
        const dx = p.x - s.x, dy = p.y - s.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < MIN_PX) return;   // a click, not a frame yet
        [x0, y0, x1, y1] = lockedBox(clampX(s.x), clampY(s.y), dx < 0 ? -1 : 1, dy < 0 ? -1 : 1, Math.abs(dx), Math.abs(dy), p.W, p.H);
      } else if (drag.mode === 'draw') {
        x0 = clampX(Math.min(s.x, p.x)); x1 = clampX(Math.max(s.x, p.x));
        y0 = clampY(Math.min(s.y, p.y)); y1 = clampY(Math.max(s.y, p.y));
        if (x1 - x0 < MIN_PX || y1 - y0 < MIN_PX) return;   // a click, not a frame yet
      } else if (drag.mode === 'move') {
        const q = drag.px;
        const nx = Math.max(0, Math.min(p.W - q.w, q.x + p.x - s.x));
        const ny = Math.max(0, Math.min(p.H - q.h, q.y + p.y - s.y));
        x0 = nx; y0 = ny; x1 = nx + q.w; y1 = ny + q.h;
      } else if (ratio) {
        const q = drag.px, g = drag.grip, dx = p.x - s.x, dy = p.y - s.y;
        const sx = g.includes('e') ? 1 : g.includes('w') ? -1 : 0;
        const sy = g.includes('s') ? 1 : g.includes('n') ? -1 : 0;
        const ax = sx > 0 ? q.x : sx < 0 ? q.x + q.w : q.x + q.w / 2;
        const ay = sy > 0 ? q.y : sy < 0 ? q.y + q.h : q.y + q.h / 2;
        [x0, y0, x1, y1] = lockedBox(ax, ay, sx, sy, sx ? q.w + sx * dx : null, sy ? q.h + sy * dy : null, p.W, p.H, q);
      } else {
        const q = drag.px, g = drag.grip, dx = p.x - s.x, dy = p.y - s.y;
        x0 = q.x; y0 = q.y; x1 = q.x + q.w; y1 = q.y + q.h;
        if (g.includes('w')) x0 = clampX(Math.min(x1 - MIN_PX, x0 + dx));
        if (g.includes('e')) x1 = clampX(Math.max(x0 + MIN_PX, x1 + dx));
        if (g.includes('n')) y0 = clampY(Math.min(y1 - MIN_PX, y0 + dy));
        if (g.includes('s')) y1 = clampY(Math.max(y0 + MIN_PX, y1 + dy));
      }
      // Moving keeps a typed size; drawing or sizing goes back to 1x/2x/4x.
      setFrame({ x: x0 / p.W, y: y0 / p.H, w: (x1 - x0) / p.W, h: (y1 - y0) / p.H }, drag.mode === 'move');
    }, true);
    const up = e => {
      if (!drag || drag.id !== e.pointerId) return;
      e.stopPropagation();
      drag = null;
    };
    stage.addEventListener('pointerup', up, true);
    stage.addEventListener('pointercancel', up, true);
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && frame && !$('photo').hidden) setFrame(null);
    });
  }

  let taking = false;
  async function takePhoto(opts) {
    const v = V();
    if (taking || !v || !v.state.shown || !v.state.shown.length || !v.state.camera) return null;
    const p = { ...prefs(), ...(opts || {}) };
    const f = FORMATS[p.format] || FORMATS.png;
    const c = cost();
    if (!W() || held() < c) { showToll(); return null; }
    taking = true;
    $('photo-go').disabled = true;
    try {
      const { w, h, full } = sizeFor(p.scale, p.frame !== undefined ? p.frame : frame);
      showToll(`Drawing the photo, ${w} x ${h}...`);
      await new Promise(r => setTimeout(r, 30));   // let the words show first
      let pic = draw(w, h, full);
      // A JPG has no see-through: a TRANSPARENT photo goes on white.
      if (f.mime === 'image/jpeg') {
        const flat = document.createElement('canvas');
        flat.width = pic.width; flat.height = pic.height;
        const fx = flat.getContext('2d');
        fx.fillStyle = '#ffffff'; fx.fillRect(0, 0, flat.width, flat.height);
        fx.drawImage(pic, 0, 0);
        pic = flat;
      }
      const blob = await toBlob(pic, f);
      const file = { name: `${baseName()} 3D.${f.ext}`, blob, mime: f.mime };
      const written = await v.writeOut(file);
      if (!written) { showToll(`Photo not saved: the save was cancelled, no bone taken. Each photo costs ${bonesWord(c)} (you have ${held()}).`); return null; }
      W().spend(c);
      window.dispatchEvent(new CustomEvent('draft-bones-changed'));
      showToll(`Saved ${file.name}, ${w} x ${h} (${bonesWord(c)}, ${held()} left).`);
      document.body.dataset.photo = `${file.name}|${w}x${h}|${blob.type}`;
      return { ...file, w, h };
    } catch (e) {
      showToll(`Could not take the photo: ${e && e.message ? e.message : e}. No bone taken.`);
      return null;
    } finally {
      taking = false;
      $('photo-go').disabled = false;
    }
  }

  function openPanel(want) {
    const panel = $('photo');
    const on = want == null ? panel.hidden : !!want;
    if (on) V().closeOthers('photo');
    panel.hidden = !on;
    $('photo-open').classList.toggle('lit', on);
    if (on) showPanel();
    else paintFrame();
  }

  // ── THE BONE AT THE FOOT ───────────────────────────────────────────────
  function paintBone() {
    const foot = $('bone-foot');
    if (!foot) return;
    const theme = document.body.dataset.theme === 'rough' ? 'rough' : 'ruff';
    const art = ART[theme];
    if ($('bone-art').getAttribute('src') !== art) $('bone-art').setAttribute('src', art);
    const wallet = W() ? W().read() : null;
    const have = wallet ? wallet.balance : 0;
    $('bone-count').textContent = String(have);
    foot.toggleAttribute('data-broke', have <= 0);
    let title = `${bonesWord(have)}`;
    if (wallet) {
      title += wallet.nextDripMs == null
        ? `; the wallet is full at ${wallet.cap}.`
        : `; next free bone in ${Math.max(1, Math.ceil(wallet.nextDripMs / 60000))} min (fills to ${wallet.cap}).`;
    }
    foot.title = `${title} Press to take a photo, export the house or save the .draft.`;
    foot.dataset.bones = String(have);
    if (!$('spend').hidden) paintSpend();
  }

  function paintSpend() {
    const have = held();
    const loaded = !!(V() && V().state.shown && V().state.shown.length);
    $('spend-title').textContent = `YOU HAVE ${bonesWord(have).toUpperCase()}`;
    if ($('spend-mail') && !$('spend-mail').hidden) return;
    $('spend-note').textContent = !loaded
      ? 'Open a house first, then spend a bone on it.'
      : have < 1
        ? 'No bones left. A free bone drips in every hour.'
        : 'What would you like to do with this house?';
    const costs = W() ? W().COSTS : {};
    const price = { photo: costs.photo3d || 1, export: costs.export3d || 1, print: costs.printModel || 5, email: costs.emailDrafter3d || 1 };
    const X = window.DraftViewerExtFinish;
    document.querySelectorAll('[data-spend]').forEach(b => {
      if (b.dataset.spend === 'draft') { b.disabled = !(loaded && X && X.canSaveFile && X.canSaveFile()); return; }
      if (b.dataset.spend === 'email') { b.disabled = !(loaded && X && X.canSaveFile && X.canSaveFile() && window.DraftBackupEmail); b.querySelector('span').textContent = bonesWord(price.email); return; }
      b.disabled = !loaded;
      b.querySelector('span').textContent = bonesWord(price[b.dataset.spend]);
    });
  }

  function openSpend(want) {
    const panel = $('spend');
    const on = want == null ? panel.hidden : !!want;
    if (on) V().closeOthers('spend');
    panel.hidden = !on;
    $('bone-foot').setAttribute('aria-expanded', String(on));
    if (on) { showMail(false); paintSpend(); }
  }

  // ── EMAIL TO DRAFTER (jb, 7 Dec 2026: "1 bone") ────────────────────────
  // The house goes by email (ext-finish.js emailFile); the bone is taken
  // once it has gone.
  const mailCost = () => (W() && W().COSTS.emailDrafter3d) || 1;
  let mailing = false;
  function showMail(show) {
    const box = $('spend-mail');
    if (!box) return;
    box.hidden = !show;
    document.querySelector('#spend .choices').style.display = show ? 'none' : '';
    if (!show) return;
    const X = window.DraftViewerExtFinish;
    if (!$('spend-to').value && X && X.emailTo) $('spend-to').value = X.emailTo();
    $('spend-note').textContent = held() < mailCost()
      ? `EMAIL TO DRAFTER costs ${bonesWord(mailCost())} and you have ${held()}. A free bone drips in every hour.`
      : `Sends this house as a .draft (${bonesWord(mailCost())}).`;
    $('spend-send').disabled = held() < mailCost();
    ($('spend-to').value ? $('spend-from') : $('spend-to')).focus();
  }
  async function sendMail() {
    const X = window.DraftViewerExtFinish, v = V();
    if (mailing || !X || !X.emailFile) return false;
    const to = $('spend-to').value.trim(), from = $('spend-from').value.trim();
    const note = t => { $('spend-note').textContent = t; };
    if (!v.validEmail(to)) { note('Type the drafter\'s email, like name@example.com.'); $('spend-to').focus(); return false; }
    const c = mailCost();
    if (!W() || held() < c) { note(`EMAIL TO DRAFTER costs ${bonesWord(c)} and you have ${held()}. A free bone drips in every hour.`); return false; }
    mailing = true;
    $('spend-send').disabled = true;
    try {
      await X.emailFile({ to, from, progress: t => note(t) });
      W().spend(c);
      window.dispatchEvent(new CustomEvent('draft-bones-changed'));
      showMail(false);
      paintSpend();
      note(`Sent to ${to} (${bonesWord(c)}, ${held()} left).`);
      return true;
    } catch (e) {
      note(`Could not send: ${e && e.message ? e.message : e}. No bone taken.`);
      return false;
    } finally {
      mailing = false;
      if (!$('spend-mail').hidden) $('spend-send').disabled = held() < c;
    }
  }

  function boot() {
    if (!$('photo') || !V()) return;
    $('photo-open').addEventListener('click', () => openPanel());
    $('photo-close').addEventListener('click', () => openPanel(false));
    $('photo-go').addEventListener('click', () => takePhoto());
    document.querySelectorAll('[data-photo-format]').forEach(b => b.addEventListener('click', () => { setPref('format', b.dataset.photoFormat); showPanel(); }));
    document.querySelectorAll('[data-photo-scale]').forEach(b => b.addEventListener('click', () => { exact = null; setPref('scale', Number(b.dataset.photoScale)); showPanel(); }));
    $('photo-w').addEventListener('change', () => typeSize('w'));
    $('photo-h').addEventListener('change', () => typeSize('h'));
    // The view's own keys (F fits, arrows turn) are not for these boxes.
    [$('photo-w'), $('photo-h')].forEach(el => el.addEventListener('keydown', e => e.stopPropagation()));
    window.addEventListener('resize', () => { refit(); if (!$('photo').hidden) showPanel(); });

    // With a frame drawn the bone is the shutter.
    $('bone-foot').addEventListener('click', () => {
      // On the REAL ESTATE PLAN page the bone just says what you have.
      if (document.body.dataset.rplan === 'open' && window.DraftViewerRealEstate) { window.DraftViewerRealEstate.boneNote(); return; }
      if (frame && !$('photo').hidden) takePhoto();
      else openSpend();
    });
    $('photo-whole').addEventListener('click', () => setFrame(null));
    document.querySelectorAll('[data-photo-ratio]').forEach(b => b.addEventListener('click', () => pickRatio(b.dataset.photoRatio)));
    $('photo-turn').addEventListener('click', turnFrame);
    $('photo-free').addEventListener('click', pickFree);
    wireFrame();
    // The box closed any other way (another panel opened) takes the frame off.
    new MutationObserver(() => { if ($('photo').hidden) paintFrame(); }).observe($('photo'), { attributes: true, attributeFilter: ['hidden'] });
    $('spend-close').addEventListener('click', () => openSpend(false));
    if ($('spend-mail')) {
      $('spend-send').addEventListener('click', sendMail);
      $('spend-back').addEventListener('click', () => { showMail(false); paintSpend(); });
      ['spend-to', 'spend-from'].forEach(id => $(id).addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') sendMail();
      }));
    }
    document.querySelectorAll('[data-spend]').forEach(b => b.addEventListener('click', async () => {
      const which = b.dataset.spend;
      if (which === 'email') { showMail(true); return; }
      // SAVE .draft FILE (free): the menu stays open and says how it went.
      if (which === 'draft') {
        const X = window.DraftViewerExtFinish;
        if (!X || !X.saveFile) return;
        b.disabled = true;
        $('spend-note').textContent = 'Saving...';
        const r = await X.saveFile();
        paintSpend();
        $('spend-note').textContent = r.text || (r.ok ? 'Saved.' : 'Not saved.');
        return;
      }
      openSpend(false);
      if (which === 'photo') openPanel(true);
      else $(`${which}-open`).click();
    }));
    paintBone();
    window.addEventListener('draft-bones-changed', () => { paintBone(); if (!$('photo').hidden && !taking) showToll(); });
    window.addEventListener('storage', e => { if (e.key === 'draft-bone-wallet' || e.key === 'draft.notepad' || e.key === null) paintBone(); });
    window.addEventListener('draft-viewer-shown', () => { if (!$('spend').hidden) paintSpend(); });
    // The hourly drip lands while the page sits open.
    setInterval(paintBone, 60000);
  }

  window.DraftViewerPhoto = Object.freeze({ takePhoto, sizeFor, draw, FORMATS, SCALES, paintBone, openSpend, setFrame, getFrame: () => frame,
    pickRatio, turnFrame, pickFree, typeSize, RATIOS, getRatio: () => (ratio ? { ...ratio } : null) });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
