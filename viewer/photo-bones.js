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
    let w = w0 * f.w * scale, h = h0 * f.h * scale;
    const shrink = Math.min(1, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));
    const k = scale * shrink;
    w = Math.max(16, Math.round(w * shrink)); h = Math.max(16, Math.round(h * shrink));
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
    document.querySelectorAll('[data-photo-scale]').forEach(b => b.classList.toggle('lit', Number(b.dataset.photoScale) === p.scale));
    const { w, h } = sizeFor(p.scale);
    $('photo-size-note').textContent = `${w} x ${h} pixels`;
    $('photo-frame-note').textContent = frame
      ? 'Framed. Drag inside it to move it, its corners to size it, or drag out a new one.'
      : 'Drag on the house to draw a frame around what you want. No frame takes the whole view.';
    $('photo-whole').classList.toggle('lit', !frame);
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

  function setFrame(fr) {
    frame = fr;
    if (!$('photo').hidden) showPanel();
  }

  // The mouse on the stage while the box is open: caught before the orbit
  // drag. Left button draws, moves or sizes the frame; the rest (right-drag
  // slides, wheel zooms) go on to the house.
  function wireFrame() {
    const stage = $('stage');
    const onUi = e => !!(e.target.closest && e.target.closest('.panel, #embed-bar, #pad, #pad-tab, #bone-foot, #walk, #walk-pad'));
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
      if (drag.mode === 'draw') {
        x0 = clampX(Math.min(s.x, p.x)); x1 = clampX(Math.max(s.x, p.x));
        y0 = clampY(Math.min(s.y, p.y)); y1 = clampY(Math.max(s.y, p.y));
        if (x1 - x0 < MIN_PX || y1 - y0 < MIN_PX) return;   // a click, not a frame yet
      } else if (drag.mode === 'move') {
        const q = drag.px;
        const nx = Math.max(0, Math.min(p.W - q.w, q.x + p.x - s.x));
        const ny = Math.max(0, Math.min(p.H - q.h, q.y + p.y - s.y));
        x0 = nx; y0 = ny; x1 = nx + q.w; y1 = ny + q.h;
      } else {
        const q = drag.px, g = drag.grip, dx = p.x - s.x, dy = p.y - s.y;
        x0 = q.x; y0 = q.y; x1 = q.x + q.w; y1 = q.y + q.h;
        if (g.includes('w')) x0 = clampX(Math.min(x1 - MIN_PX, x0 + dx));
        if (g.includes('e')) x1 = clampX(Math.max(x0 + MIN_PX, x1 + dx));
        if (g.includes('n')) y0 = clampY(Math.min(y1 - MIN_PX, y0 + dy));
        if (g.includes('s')) y1 = clampY(Math.max(y0 + MIN_PX, y1 + dy));
      }
      setFrame({ x: x0 / p.W, y: y0 / p.H, w: (x1 - x0) / p.W, h: (y1 - y0) / p.H });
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
      const blob = await toBlob(draw(w, h, full), f);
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
    foot.title = `${title} Press to take a photo or export the house.`;
    foot.dataset.bones = String(have);
    if (!$('spend').hidden) paintSpend();
  }

  function paintSpend() {
    const have = held();
    const loaded = !!(V() && V().state.shown && V().state.shown.length);
    $('spend-title').textContent = `YOU HAVE ${bonesWord(have).toUpperCase()}`;
    $('spend-note').textContent = !loaded
      ? 'Open a house first, then spend a bone on it.'
      : have < 1
        ? 'No bones left. A free bone drips in every hour.'
        : 'What would you like to do with this house?';
    const costs = W() ? W().COSTS : {};
    const price = { photo: costs.photo3d || 1, export: costs.export3d || 1, print: costs.printModel || 5 };
    document.querySelectorAll('[data-spend]').forEach(b => {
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
    if (on) paintSpend();
  }

  function boot() {
    if (!$('photo') || !V()) return;
    $('photo-open').addEventListener('click', () => openPanel());
    $('photo-close').addEventListener('click', () => openPanel(false));
    $('photo-go').addEventListener('click', () => takePhoto());
    document.querySelectorAll('[data-photo-format]').forEach(b => b.addEventListener('click', () => { setPref('format', b.dataset.photoFormat); showPanel(); }));
    document.querySelectorAll('[data-photo-scale]').forEach(b => b.addEventListener('click', () => { setPref('scale', Number(b.dataset.photoScale)); showPanel(); }));
    window.addEventListener('resize', () => { if (!$('photo').hidden) showPanel(); });

    // With a frame drawn the bone is the shutter.
    $('bone-foot').addEventListener('click', () => {
      if (frame && !$('photo').hidden) takePhoto();
      else openSpend();
    });
    $('photo-whole').addEventListener('click', () => setFrame(null));
    wireFrame();
    // The box closed any other way (another panel opened) takes the frame off.
    new MutationObserver(() => { if ($('photo').hidden) paintFrame(); }).observe($('photo'), { attributes: true, attributeFilter: ['hidden'] });
    $('spend-close').addEventListener('click', () => openSpend(false));
    document.querySelectorAll('[data-spend]').forEach(b => b.addEventListener('click', () => {
      openSpend(false);
      const which = b.dataset.spend;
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

  window.DraftViewerPhoto = Object.freeze({ takePhoto, sizeFor, draw, FORMATS, SCALES, paintBone, openSpend, setFrame, getFrame: () => frame });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
