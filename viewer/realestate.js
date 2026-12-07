// THE REAL ESTATE PLAN ON THE 3D PAGE (jb, 4 Dec 2026: "a page that shows
// the 'REAL ESTATE PLAN' in a way kindof similar to in the rough drafter
// program, but lets simplify it for just viewing and printing a PDF or
// printing ... maybe a button on this 3D page that takes them to the real
// estate plan - maybe a small real estate plan layout view in small even
// might be nice, and maybe allow 3 or 4 pages"; "make it a similar style to
// the 3D rough its looks nice and friendly and soft").
//
// WHERE THE PAGES COME FROM. A customer copy (locked-copy.js) has no drawing
// a sheet could be drawn from, so the drafter's REAL ESTATE PLAN pages are
// drawn when the copy is made -- ../REALESTATEPLAN.html?bake=1 in a hidden
// frame, handed the drawing -- and travel in the copy as pictures
// (`sheets`). A plain .draft opened here is drawn the same way the first
// time the plan is asked for.
//
// WHAT A VISITOR CAN DO: look (page buttons, wheel / pinch zoom, drag),
// PRINT (2 bones) and SAVE PDF (5 bones, jb 5 Dec 2026) -- the program's own prices (jb's
// pick, 4 Dec 2026) -- and go BACK TO 3D.
//
// CHANGE SHEET (jb, 6 Dec 2026: "i'd like the guy to have some extra
// options for making it for their company advertising ... change the 3D
// view window for sure. and also change the logo and offer the square or
// rounded TBs", and the STYLES): on pages that came in parts
// (realestate-sheet.js) the visitor turns, zooms, slides, moves and sizes
// the 3D views, puts on their own logo, picks the title block's corners
// and the STYLE. Their choices are kept in this browser, and in a
// customer copy's `customer.sheet` (SAVE MY CHOICES). The drawing is never
// changed. Free; PRINT and SAVE PDF cost what they did.
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const V = () => window.DraftViewer;
  const W = () => window.DraftBoneWallet;
  const BAKE_MS = 120000;
  const EMBED = new URLSearchParams(location.search).get('embed') === '1';

  let drafted = [];      // [{ w, h, src, thumb, parts }]: the drafter's pages
  let pages = [];        // drafted, then the visitor's own pages (rebuild)
  let pagesFor = null;   // the state.saved they were drawn from (plain .draft)
  let baking = null;     // the bake under way, if any
  let at = 0;            // the page on the screen
  let busy = false;
  const S = () => window.DraftViewerSheet;
  let choices = { items: {} };   // the visitor's sheet (realestate-sheet.js cleanChoices)
  let choicesFor = null;         // the house they were read for
  let editing = false;
  let picked = null;             // the item picked while CHANGE SHEET is on

  // ── DRAWING THE PAGES ────────────────────────────────────────────────
  // The program's own REAL ESTATE PLAN page, in a frame of its own, off
  // screen. Resolves the pages ([] when there are none or it failed).
  function bake(drawing, { dpi = 200 } = {}) {
    if (!drawing) return Promise.resolve([]);
    return new Promise(resolve => {
      const frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.tabIndex = -1;
      frame.dataset.rplanBake = '';
      Object.assign(frame.style, { position: 'fixed', left: '-10000px', top: '0', width: '1100px', height: '850px', border: '0', visibility: 'hidden' });
      let done = false;
      const finish = list => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        frame.remove();
        resolve(Array.isArray(list) ? list : []);
      };
      const timer = setTimeout(() => finish([]), BAKE_MS);
      function onMessage(e) {
        if (e.origin !== location.origin || e.source !== frame.contentWindow || !e.data) return;
        if (e.data.type === 'draft-rp-ready') {
          frame.contentWindow.postMessage({ type: 'draft-rp-bake', drawing, dpi }, location.origin);
        } else if (e.data.type === 'draft-rp-baked') {
          const L = window.DraftLockedCopy;
          finish(e.data.error ? [] : (L ? L.sheetsOf({ sheets: e.data.pages }) : e.data.pages));
        }
      }
      window.addEventListener('message', onMessage);
      frame.src = new URL('../REALESTATEPLAN.html?bake=1', location.href).href;
      document.body.appendChild(frame);
    });
  }

  // ── WHAT THIS HOUSE HAS ──────────────────────────────────────────────
  // A customer copy: the pages it carries (none = no button). A plain
  // drawing: drawn on first ask; the button shows while it has floors.
  function plainDrawing() {
    const st = V() && V().state;
    return !!(st && st.saved && !st.lockedFile && Array.isArray(st.saved.walls) && st.saved.walls.length);
  }
  // THE BOOK: the drafter's pages, then the visitor's own (jb, 7 Dec 2026:
  // "allow a user to add pages"), each on page 1's paper with page 1's
  // title block, so STYLE and its corners dress them alike. Up to 4 in all.
  let lib = new Map();
  function rebuild() {
    lib = S() ? S().library(drafted) : new Map();
    const out = drafted.map((p, i) => ({ ...p, key: String(i), lib }));
    const first = drafted[0];
    if (first && first.parts && S()) {
      const tb = first.parts.items.find(it => it.kind === 'titleblock');
      (choices.pages || []).slice(0, Math.max(0, S().MAX_PAGES - drafted.length)).forEach(cp => {
        out.push({ w: first.w, h: first.h, key: cp.id, mine: true, lib, thumb: null,
          parts: { v: 1, style: first.parts.style, items: tb ? [{ ...tb, id: `${cp.id}-tb` }] : [] } });
      });
    }
    pages = out;
    document.body.dataset.rplanPages = String(pages.length);
  }
  function refreshHouse() {
    const st = V() && V().state;
    // Another house: its own pictures and its own choices.
    pics.clear();
    base = null;
    choicesFor = null;
    const L = window.DraftLockedCopy;
    if (st && st.lockedFile) { drafted = L ? L.sheetsOf(st.lockedFile) : []; pagesFor = null; }
    else if (!st || st.saved !== pagesFor) { drafted = []; pagesFor = null; }
    if (drafted.length) readChoices();
    rebuild();
    at = Math.min(at, Math.max(0, pages.length - 1));
    paintButton();
  }

  function paintButton() {
    const grp = $('rplan-group');
    if (!grp) return;
    const show = !EMBED && (pages.length > 0 || plainDrawing());
    grp.hidden = !show;
    const img = $('rplan-thumb-img');
    const thumb = $('rplan-thumb');
    if (pages.length) {
      img.src = pages[0].thumb;
      img.style.aspectRatio = `${pages[0].w} / ${pages[0].h}`;
      thumb.dataset.has = '1';
      $('rplan-thumb-words').textContent = pages.length > 1 ? `${pages.length} PAGES` : '1 PAGE';
    } else {
      img.removeAttribute('src');
      thumb.dataset.has = '';
      $('rplan-thumb-words').textContent = 'TAP TO OPEN';
    }
    document.body.dataset.rplanPages = String(pages.length);
  }

  async function ensurePages() {
    if (pages.length) return pages;
    if (!plainDrawing()) return pages;
    const st = V().state;
    if (!baking) {
      const saved = st.saved;
      V().setStatus('Drawing the REAL ESTATE PLAN...');
      baking = bake(saved).then(list => {
        baking = null;
        if (V().state.saved === saved) { drafted = list; pagesFor = saved; readChoices(); rebuild(); paintButton(); }
        V().setStatus(list.length ? 'REAL ESTATE PLAN ready.' : 'This house has no REAL ESTATE PLAN to show yet.', !list.length);
        return list;
      });
    }
    return baking;
  }

  // ── THE PLAN PAGE ─────────────────────────────────────────────────────
  const view = { k: 1, x: 0, y: 0 };   // zoom over FIT, and the slide in px
  let pushed = false;

  async function open() {
    if ($('rplan-open-btn').disabled) return;
    $('rplan-open-btn').disabled = true;
    $('rplan-thumb').disabled = true;
    try {
      await ensurePages();
    } finally {
      $('rplan-open-btn').disabled = false;
      $('rplan-thumb').disabled = false;
    }
    if (!pages.length) return;
    V().closeOthers(null);
    const page = $('rplan');
    page.hidden = false;
    document.body.dataset.rplan = 'open';
    const info = (V().state.saved && V().state.saved.projectInfo) || {};
    $('rplan-house').textContent = String(info.projectName || info.name || V().state.name || '').replace(/\.(draft|json|zip)$/i, '');
    if (!pushed) {
      try { history.pushState({ rplan: 1 }, '', '#plan'); pushed = true; } catch (e) { pushed = false; }
    }
    readChoices();
    rebuild();
    show(Math.min(at, pages.length - 1));
    paintToll();
    $('rplan-back').focus();
  }

  function close(fromHistory) {
    const page = $('rplan');
    if (page.hidden) return;
    if (editing) setEditing(false);
    $('rplan-spend').hidden = true;
    page.hidden = true;
    delete document.body.dataset.rplan;
    if (pushed && !fromHistory) { pushed = false; try { history.back(); } catch (e) { /* no history */ } }
    pushed = false;
    $('rplan-thumb').focus();
  }

  function show(i) {
    at = Math.max(0, Math.min(i, pages.length - 1));
    const pg = pages[at];
    const img = $('rplan-img');
    const parts = composedAt(at);
    img.hidden = parts;
    $('rplan-canvas').hidden = !parts;
    if (!parts) img.src = pg.src;
    img.alt = `Real estate plan, page ${at + 1} of ${pages.length}`;
    $('rplan-edit').hidden = !pages.some((p, n) => composedAt(n));
    if (!parts && editing) setEditing(false);
    picked = null;
    $('rplan-count').textContent = pages.length > 1 ? `PAGE ${at + 1} OF ${pages.length}` : '';
    const strip = $('rplan-strip');
    strip.textContent = '';
    strip.hidden = pages.length < 2;
    pages.forEach((p, n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rplan-tile';
      b.dataset.page = String(n + 1);
      b.setAttribute('aria-label', `Page ${n + 1}`);
      b.setAttribute('aria-current', n === at ? 'page' : 'false');
      const t = document.createElement('img');
      const src = thumbSrc(n);
      if (src) t.src = src;
      t.alt = '';
      t.style.aspectRatio = `${p.w} / ${p.h}`;
      const w = document.createElement('span');
      w.textContent = p.mine ? `PAGE ${n + 1} · MINE` : `PAGE ${n + 1}`;
      if (p.mine) b.dataset.mine = '1';
      b.appendChild(t);
      b.appendChild(w);
      b.addEventListener('click', () => show(n));
      strip.appendChild(b);
    });
    document.body.dataset.rplanPage = String(at + 1);
    if (editing) paintPanel();
    fit();
  }

  // A visitor's own page has no drafter's picture: a small one drawn here
  // (quick 3D), and drawn again a moment after each change.
  function thumbSrc(n) {
    const p = pages[n];
    if (!p) return '';
    if (!p.mine) return p.thumb;
    if (!S()) return '';
    const c = document.createElement('canvas');
    const k = 160 / p.w;
    c.width = 160; c.height = Math.max(1, Math.round(p.h * k));
    const lay = S().layout(p, choices, n);
    const pmap = new Map(), lmap = new Map();
    lay.items.forEach(it => {
      if (it.kind === 'view3d') { const pic = S().picture(it, k * 2, true, lay.style); if (pic) pmap.set(it.id, pic); }
      if (it.src) { const img = logoOf(it.src); if (img && img.complete && img.naturalWidth) lmap.set(it.src, img); }
    });
    try {
      S().draw(c.getContext('2d'), p, lay, { k, pics: pmap, logos: lmap });
      return c.toDataURL('image/jpeg', 0.8);
    } catch (e) { return ''; } finally { pmap.forEach(pic => { pic.width = pic.height = 0; }); }
  }
  let stripTimer = 0;
  function stripSoon() {
    clearTimeout(stripTimer);
    stripTimer = setTimeout(() => {
      if ($('rplan').hidden) return;
      $('rplan-strip').querySelectorAll('.rplan-tile[data-mine="1"] img').forEach(img => {
        const n = Number(img.parentElement.dataset.page) - 1;
        const src = thumbSrc(n);
        if (src) img.src = src;
      });
    }, 500);
  }

  // FIT: the whole page in the window, with a little room round it.
  function fit() {
    view.k = 1; view.x = 0; view.y = 0;
    place();
  }
  function baseSize() {
    const box = $('rplan-desk');
    const pg = pages[at];
    if (!box || !pg) return { w: 0, h: 0 };
    const room = 28;
    const s = Math.min((box.clientWidth - room * 2) / pg.w, (box.clientHeight - room * 2) / pg.h);
    return { w: Math.max(1, pg.w * s), h: Math.max(1, pg.h * s) };
  }
  function place() {
    const paper = $('rplan-paper');
    const b = baseSize();
    paper.style.width = `${b.w * view.k}px`;
    paper.style.height = `${b.h * view.k}px`;
    paper.style.transform = `translate(calc(-50% + ${view.x}px), calc(-50% + ${view.y}px))`;
    $('rplan-zoom-word').textContent = `${Math.round(view.k * 100)}%`;
    if (composedAt(at)) paintSoon();
  }
  // Zoom about a point on the desk (px from its middle).
  function zoomAt(k, cx, cy) {
    const next = Math.max(1, Math.min(6, k));
    const f = next / view.k;
    view.x = cx - (cx - view.x) * f;
    view.y = cy - (cy - view.y) * f;
    view.k = next;
    if (view.k === 1) { view.x = 0; view.y = 0; }
    place();
  }

  function wireDesk() {
    const desk = $('rplan-desk');
    const mid = e => {
      const r = desk.getBoundingClientRect();
      return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
    };
    desk.addEventListener('wheel', e => {
      e.preventDefault();
      if (editWheel(e)) return;
      const p = mid(e);
      zoomAt(view.k * Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    }, { passive: false });
    const touches = new Map();
    let drag = null, pinch = null;
    desk.addEventListener('contextmenu', e => { if (editing) e.preventDefault(); });
    desk.addEventListener('pointerdown', e => {
      if (e.target.closest && e.target.closest('.rp-zoom')) return;
      desk.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, mid(e));
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        // Two fingers on the picked 3D view zoom the house (CHANGE SHEET).
        const onPick = !!edit && edit.kind === 'view3d';
        if (edit) { edit = null; }
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: view.k, house: onPick };
        drag = null;
      } else if (editDown(e)) {
        drag = null;
      } else {
        drag = { x: e.clientX, y: e.clientY };
      }
    });
    desk.addEventListener('pointermove', e => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, mid(e));
      if (pinch && touches.size === 2) {
        const [a, b] = [...touches.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        if (pinch.house) { editPinch(pinch.d / d); pinch.d = d; return; }
        zoomAt(pinch.k * d / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
      } else if (edit) {
        editMove(e);
      } else if (drag) {
        view.x += e.clientX - drag.x;
        view.y += e.clientY - drag.y;
        drag = { x: e.clientX, y: e.clientY };
        place();
      }
    });
    const up = e => {
      touches.delete(e.pointerId);
      if (pinch && pinch.house && touches.size < 2) choose(c => c, 'Zoomed.');
      if (edit && !touches.size) editUp();
      if (touches.size < 2) pinch = null;
      if (!touches.size) drag = null;
    };
    desk.addEventListener('pointerup', up);
    desk.addEventListener('pointercancel', up);
    desk.addEventListener('dblclick', e => {
      if (editing) return;
      const p = mid(e);
      if (view.k > 1) fit(); else zoomAt(2.5, p.x, p.y);
    });
    window.addEventListener('resize', () => { if (!$('rplan').hidden) place(); });
  }

  // ── CHANGE SHEET ──────────────────────────────────────────────────────
  // A page drawn here from its parts, with the visitor's choices.
  function composedAt(i) {
    const pg = pages[i];
    return !!(pg && pg.parts && S() && window.DraftSheetStyles);
  }
  // THE CHOICES ARE KEPT PER HOUSE: in a customer copy's own file once
  // saved (customer.sheet), and in this browser for the next visit.
  const CHOICE_KEY = 'draft-rplan-sheet:';
  const houseKey = () => String((V() && V().state && V().state.name) || 'house').toLowerCase();
  function readChoices() {
    const key = houseKey();
    if (choicesFor === key) return;
    choicesFor = key;
    const st = V() && V().state;
    const inFile = st && st.lockedFile && st.lockedFile.customer && st.lockedFile.customer.sheet;
    let kept = null;
    try { kept = JSON.parse(localStorage.getItem(CHOICE_KEY + key) || 'null'); } catch (e) { kept = null; }
    choices = S() ? S().cleanChoices(kept || inFile || null) : { items: {} };
  }
  function writeChoices() {
    const key = houseKey();
    const empty = S().isEmpty(choices);
    try {
      if (empty) localStorage.removeItem(CHOICE_KEY + key);
      else localStorage.setItem(CHOICE_KEY + key, JSON.stringify(choices));
    } catch (e) { say('This browser is full: your sheet is kept until the page closes.', true); }
    // A customer copy carries them when it is saved (SAVE MY CHOICES).
    const st = V().state;
    if (st.lockedFile) {
      const customer = { ...(st.lockedFile.customer || {}) };
      if (empty) delete customer.sheet; else customer.sheet = choices;
      st.lockedFile = { ...st.lockedFile, customer };
    }
    document.body.dataset.rplanChoices = empty ? '' : JSON.stringify(choices);
  }
  function choose(fn, word) {
    const had = pages.length;
    choices = S().cleanChoices(JSON.parse(JSON.stringify(fn(JSON.parse(JSON.stringify(choices))) || choices)));
    writeChoices();
    rebuild();
    if (pages.length !== had) { paintButton(); show(Math.min(at, pages.length - 1)); }
    else stripSoon();
    paintPanel();
    paintSoon();
    if (word) say(word);
  }

  // ── DRAWING THE PAGE ON THE SCREEN ────────────────────────────────────
  const pics = new Map();     // item id -> { key, canvas }
  const logos = new Map();    // src -> Image
  let base = null;            // { key, canvas }: paper, title block, plans
  let soon = 0, quick = false;
  function paintSoon(fast) {
    quick = quick || !!fast;
    if (soon) return;
    soon = requestAnimationFrame(() => { soon = 0; const f = quick; quick = false; paint(f); });
  }
  const layoutNow = () => S().layout(pages[at], choices, at);
  const isArea = it => it.kind === 'areatag' || it.kind === 'areas';
  // What the customer can pick: the 3D views, the logo, the area tag, the
  // plans, and anything they added.
  const isTop = it => !!it.added || it.kind === 'view3d' || it.kind === 'logo' || it.kind === 'plan' || isArea(it);
  function logoOf(src) {
    if (!src) return null;
    if (!logos.has(src)) {
      const img = new Image();
      img.onload = () => paintSoon();
      img.src = src;
      logos.set(src, img);
    }
    return logos.get(src);
  }
  // The 3D picture for a window at `k` px per inch, made again only when its
  // camera, size or sharpness changed.
  // REALISTIC's sky, trees and weather pictures come in after a first
  // picture is drawn: each one in draws the views again.
  let photoAt = 0;
  window.addEventListener('draft-backdrop-photo', () => {
    photoAt += 1;
    if (!$('rplan').hidden) paintSoon();
  });
  function picFor(it, k, fast, sheet) {
    const cam = S().cameraOf(it);
    const key = JSON.stringify([cam, it.w, it.h, it.slide, it.lens, Math.round(k), it.look || null, !!fast, photoAt, sheet || '']);
    const was = pics.get(it.id);
    if (was && was.key === key) return was.canvas;
    const canvas = S().picture(it, k, fast, sheet);
    if (!canvas) return was ? was.canvas : null;
    pics.set(it.id, { key, canvas });
    return canvas;
  }
  function paint(fast) {
    if ($('rplan').hidden || !composedAt(at)) return;
    const pg = pages[at];
    const cv = $('rplan-canvas');
    const paperEl = $('rplan-paper');
    const dpr = window.devicePixelRatio || 1;
    const cssW = paperEl.clientWidth || 1;
    const scale = Math.min(dpr, 4096 / Math.max(cssW, 1));
    const wpx = Math.max(1, Math.round(cssW * scale));
    const hpx = Math.max(1, Math.round(wpx * pg.h / pg.w));
    if (cv.width !== wpx || cv.height !== hpx) { cv.width = wpx; cv.height = hpx; }
    const k = wpx / pg.w;
    const lay = layoutNow();
    // The still part, kept while only the 3D views or the logo move.
    const baseItems = lay.items.filter(it => !isTop(it));
    const baseKey = JSON.stringify([at, wpx, lay.style, baseItems.map(it => [it.id, it.x, it.y, it.w, it.h, it.outline, it.titleAlign])]);
    if (!base || base.key !== baseKey) {
      const c = document.createElement('canvas');
      c.width = wpx; c.height = hpx;
      S().draw(c.getContext('2d'), pg, { style: lay.style, items: baseItems }, { k });
      base = { key: baseKey, canvas: c };
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base.canvas, 0, 0);
    const top = lay.items.filter(isTop);
    const pmap = new Map();
    const lmap = new Map();
    top.forEach(it => {
      if (it.kind === 'view3d') {
        // While a turn is under way, a quicker picture; sharp when let go.
        const c = picFor(it, fast ? Math.min(k, 60) : Math.min(k, 200), fast, lay.style);
        if (c) pmap.set(it.id, c);
      } else if (it.src) {
        const img = logoOf(it.src);
        if (img && img.complete && img.naturalWidth) lmap.set(it.src, img);
      }
    });
    S().draw(ctx, pg, { style: lay.style, items: top }, { k, pics: pmap, logos: lmap, paper: false });
    if (editing) paintPicks(ctx, lay, k);
    document.body.dataset.rplanStyle = lay.style;
    document.body.dataset.rplanDrawn = String(Number(document.body.dataset.rplanDrawn || 0) + 1);
  }
  // CHANGE SHEET's marks: what can be changed, dashed; the picked one
  // outlined with its corner grips.
  const GRIP = 7;
  function paintPicks(ctx, lay, k) {
    const dpr = $('rplan-canvas').width / Math.max(1, $('rplan-paper').clientWidth);
    ctx.save();
    lay.items.filter(isTop).forEach(it => {
      const x = it.x * k, y = it.y * k, w = it.w * k, h = it.h * k;
      if (picked === it.id) {
        ctx.setLineDash([]);
        ctx.strokeStyle = '#f0b429';
        ctx.lineWidth = 3 * dpr;
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = '#ffffff';
        ctx.lineWidth = 2 * dpr;
        const g = GRIP * dpr;
        [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].forEach(([gx, gy]) => {
          ctx.fillRect(gx - g, gy - g, g * 2, g * 2);
          ctx.strokeRect(gx - g, gy - g, g * 2, g * 2);
        });
      } else {
        ctx.setLineDash([6 * dpr, 4 * dpr]);
        ctx.strokeStyle = 'rgba(52, 80, 111, 0.7)';
        ctx.lineWidth = 1.5 * dpr;
        ctx.strokeRect(x, y, w, h);
      }
    });
    ctx.restore();
  }

  // ── THE PANEL ─────────────────────────────────────────────────────────
  function setEditing(on) {
    editing = !!on && composedAt(at);
    $('rplan-panel').hidden = !editing;
    $('rplan-edit').classList.toggle('lit', editing);
    $('rplan-edit').setAttribute('aria-pressed', editing ? 'true' : 'false');
    if (editing) document.body.dataset.rplanEdit = '1'; else delete document.body.dataset.rplanEdit;
    if (!editing) picked = null;
    paintPanel();
    // The desk is narrower with the panel: FIT again.
    fit();
    if (editing) say('Tap a 3D view or your logo to change it.');
  }
  function paintPanel() {
    if (!S()) return;
    const lay = composedAt(at) ? layoutNow() : null;
    const SSx = window.DraftSheetStyles;
    const host = $('rplan-styles');
    if (SSx && !host.childElementCount) {
      SSx.STYLES.forEach(st => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.sheetStyle = st.id;
        b.textContent = st.label;
        b.addEventListener('click', () => choose(c => ({ ...c, style: st.id }), `STYLE: ${st.label}.`));
        host.appendChild(b);
      });
    }
    const style = lay ? lay.style : '';
    host.querySelectorAll('button').forEach(b => b.classList.toggle('lit', b.dataset.sheetStyle === style));
    const tb = lay && lay.items.find(it => it.kind === 'titleblock');
    const corners = tb ? tb.outline : 'none';
    document.querySelectorAll('#rplan-panel [data-corners]').forEach(b => b.classList.toggle('lit', b.dataset.corners === corners));
    const logo = choices.logo;
    $('rplan-logo-up').classList.toggle('lit', !!logo && logo !== 'none');
    $('rplan-logo-none').classList.toggle('lit', logo === 'none');
    $('rplan-logo-theirs').classList.toggle('lit', !logo);
    const pick = lay && picked && lay.items.find(it => it.id === picked);
    $('rplan-3d-views').querySelectorAll('button').forEach(b => { b.disabled = !(pick && pick.kind === 'view3d'); });
    paintLookChips(pick && pick.kind === 'view3d' ? pick : null);
    paintPlanTitleChips(lay);
    const areaIds = composedAt(at) ? (pages[at].parts.items || []).filter(isArea).map(x => x.id) : [];
    const areaOff = areaIds.length > 0 && areaIds.every(id => choices.items[id] && choices.items[id].off);
    document.querySelectorAll('#rplan-area-onoff button').forEach(b => {
      b.disabled = !areaIds.length;
      b.classList.toggle('lit', !!areaIds.length && (b.dataset.rpArea === 'off') === areaOff);
    });
    paintPagesChips(lay, pick);
    const st = V() && V().state;
    $('rplan-save-mine').hidden = !(st && st.lockedFile && window.DraftViewerExtFinish && window.DraftViewerExtFinish.saveMine);
    $('rplan-start-over').disabled = S().isEmpty(choices);
  }
  // THE PICKED 3D VIEW'S LOOK: its RENDERING style (the ARTIST painters
  // too), its BACKGROUND, REALISTIC's WEATHER and its BORDER. The chips are
  // made once from the viewer's own lists; a view not picked rests them.
  function lookChips() {
    const RS = window.DraftRenderStyle, BD = window.DraftBackdrop;
    const make = (host, list, data, onPick) => {
      if (!host || host.childElementCount) return;
      list.forEach(({ id, label }) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset[data] = id;
        b.textContent = label;
        b.addEventListener('click', () => onPick(id, label));
        host.appendChild(b);
      });
    };
    const setLook = (patch, word) => {
      const lay = layoutNow();
      const it = lay.items.find(x => x.id === picked && x.kind === 'view3d');
      if (!it) return;
      choose(c => {
        const was = (c.items[it.id] && c.items[it.id].look) || {};
        const look = { ...was, ...patch };
        Object.keys(look).forEach(k => { if (look[k] == null) delete look[k]; });
        return { ...c, items: { ...c.items, [it.id]: { ...(c.items[it.id] || {}), look } } };
      }, word);
    };
    if (RS) {
      const plain = RS.ORDER.filter(id => !RS.STYLES[id].artist).map(id => ({ id, label: RS.STYLES[id].label }));
      const artists = RS.ARTISTS.map(id => ({ id, label: RS.STYLES[id].label }));
      // A new style brings its own background, as the viewer's does.
      // WEATHER belongs to REALISTIC: another style lets it go.
      const pickStyle = (id, label) => setLook({ style: id, bg: null, ...(RS.STYLES[id].photo ? {} : { weather: null }) }, `3D view: ${label}.`);
      make($('rplan-3d-styles'), plain, 'rpLook', pickStyle);
      make($('rplan-3d-artists'), artists, 'rpLook', pickStyle);
    }
    if (BD) {
      make($('rplan-3d-bg'), BD.ORDER.map(id => ({ id, label: BD.of(id).label })), 'rpBg',
        (id, label) => setLook({ bg: id }, `3D view background: ${label}.`));
      if (BD.WEATHERS) {
        make($('rplan-3d-weather'), BD.WEATHERS, 'rpWeather',
          (id, label) => setLook({ weather: id, bg: 'scene' }, `3D view weather: ${label}.`));
      }
    }
  }
  function paintLookChips(it) {
    lookChips();
    const RS = window.DraftRenderStyle;
    const L = it ? S().lookOf(it, false, layoutNow().style) : null;
    const st = L && RS ? RS.of(L.style) : null;
    const own = !!(st && (st.brush || st.ownSky));
    document.querySelectorAll('#rplan-3d-styles button, #rplan-3d-artists button').forEach(b => {
      b.disabled = !it;
      b.classList.toggle('lit', !!L && b.dataset.rpLook === L.style);
    });
    document.querySelectorAll('#rplan-3d-bg button').forEach(b => {
      b.disabled = !it || own;
      b.classList.toggle('lit', !!L && !own && b.dataset.rpBg === L.backdrop);
    });
    const wx = !!(L && st && st.photo && L.backdrop === 'scene');
    $('rplan-3d-weather').hidden = !wx;
    $('rplan-3d-weather-label').hidden = !wx;
    const weather = (it && it.look && it.look.weather) || 'sunny';
    document.querySelectorAll('#rplan-3d-weather button').forEach(b => {
      b.disabled = !it;
      b.classList.toggle('lit', wx && b.dataset.rpWeather === weather);
    });
    document.querySelectorAll('#rplan-3d-outline button').forEach(b => {
      b.disabled = !it;
      b.classList.toggle('lit', !!it && b.dataset.rpOutline === (it.frame || 'square'));
    });
    const titled = !!it && S().hasTitle(it);
    const was = titled ? S().titleAlignOf(it) : '';
    document.querySelectorAll('#rplan-3d-title button').forEach(b => {
      b.disabled = !titled;
      b.classList.toggle('lit', titled && b.dataset.rpTitle === was);
    });
  }
  // The 2D plans the 2D PLANS chips change: the picked one, else every
  // plan on the page.
  const plansAt = lay => {
    if (!lay) return [];
    const all = lay.items.filter(it => it.kind === 'plan');
    const pick = all.find(it => it.id === picked);
    return pick ? [pick] : all;
  };
  function paintPlanTitleChips(lay) {
    const plans = plansAt(lay);
    const titled = plans.filter(it => S().hasTitle(it));
    const aligns = new Set(titled.map(it => S().titleAlignOf(it)));
    document.querySelectorAll('#rplan-plan-title button').forEach(b => {
      b.disabled = !titled.length;
      b.classList.toggle('lit', aligns.size === 1 && aligns.has(b.dataset.rpPlanTitle));
    });
    const frames = new Set(plans.map(it => it.frame || 'none'));
    document.querySelectorAll('#rplan-plan-outline button').forEach(b => {
      b.disabled = !plans.length;
      b.classList.toggle('lit', frames.size === 1 && frames.has(b.dataset.rpPlanOutline));
    });
  }

  // PAGES AND + ADD (jb, 7 Dec 2026: "we should allow a user to add pages
  // and add only the drawing set up for the REAL ESTATE plans (not the
  // other construction plans)"; "4 should be good"; they delete only the
  // pages they added; "let them do multiple 3D views on a page or on
  // multiples pages too"). + ADD lists the real-estate drawings the file
  // carries; each lands in the middle of the page, picked, ready to drag.
  const nextNum = (list, re) => list.reduce((n, x) => { const m = re.exec(x.id); return m ? Math.max(n, Number(m[1])) : n; }, 0) + 1;
  function paintPagesChips(lay, pick) {
    const pg = pages[at];
    const room = !!(pages[0] && pages[0].parts) && pages.length < S().MAX_PAGES;
    $('rplan-page-add').disabled = !room;
    $('rplan-page-add').title = room ? 'Add a page of your own (up to 4 pages in all)' : 'The plan has 4 pages, the most it can have.';
    $('rplan-page-del').disabled = !(pg && pg.mine);
    $('rplan-page-del').title = pg && pg.mine ? 'Delete this page of yours' : 'Only pages you added can be deleted.';
    const host = $('rplan-add');
    const offer = S().addChoices(lib);
    const sig = offer.map(o => o.from).join('|');
    if (host.dataset.sig !== sig) {
      host.textContent = '';
      host.dataset.sig = sig;
      offer.forEach(o => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.rpAdd = o.from;
        b.dataset.rpAddKind = o.kind;
        b.textContent = o.label;
        b.title = `Put ${o.label} on this page`;
        b.addEventListener('click', () => addItem(o));
        host.appendChild(b);
      });
    }
    $('rplan-add-none').hidden = offer.length > 0;
    host.querySelectorAll('button').forEach(b => { b.disabled = !(pg && pg.parts); });
    $('rplan-remove').disabled = !(pick && pick.added);
  }
  function addPage() {
    if (!pages[0] || !pages[0].parts || pages.length >= S().MAX_PAGES) return;
    const id = `my-${nextNum(choices.pages || [], /^my-(\d+)$/)}`;
    at = pages.length;
    picked = null;
    choose(c => ({ ...c, pages: [...(c.pages || []), { id }] }), `PAGE ${at + 1} added. + ADD puts drawings on it.`);
  }
  function deletePage() {
    const pg = pages[at];
    if (!pg || !pg.mine) return;
    const n = at + 1;
    const gone = new Set((choices.added || []).filter(a => a.page === pg.key).map(a => a.id));
    at = Math.max(0, at - 1);
    picked = null;
    choose(c => {
      const items = { ...c.items };
      gone.forEach(id => { delete items[id]; });
      return { ...c, items, pages: (c.pages || []).filter(x => x.id !== pg.key), added: (c.added || []).filter(a => !gone.has(a.id)) };
    }, `PAGE ${n} deleted.`);
  }
  function addItem(o) {
    const pg = pages[at];
    const from = lib.get(o.from);
    if (!pg || !pg.parts || !from) return;
    if ((choices.added || []).length >= 40) { say('That is as many drawings as can be added.', true); return; }
    const w = Math.min(from.w, pg.w), h = Math.min(from.h, pg.h);
    const id = `add-${nextNum(choices.added || [], /^add-(\d+)$/)}`;
    const spot = freeSpot(pg, w, h);
    const item = { id, from: o.from, page: pg.key, x: spot.x, y: spot.y, w, h };
    picked = id;
    choose(c => ({ ...c, added: [...(c.added || []), item] }), `${o.label} added. Drag it where it goes.`);
  }
  // Where a new drawing goes: the spot inside the margin that covers the
  // least of what is on the page already, top left first, so a second 3D
  // view sits beside the first rather than on it.
  function freeSpot(pg, w, h) {
    const M = 0.5, step = 0.25;
    const others = layoutNow().items.filter(it => it.kind !== 'titleblock');
    const over = (x, y) => others.reduce((sum, it) => {
      const ox = Math.min(x + w, it.x + it.w) - Math.max(x, it.x);
      const oy = Math.min(y + h, it.y + it.h) - Math.max(y, it.y);
      return ox > 0 && oy > 0 ? sum + ox * oy : sum;
    }, 0);
    const x1 = Math.max(M, pg.w - M - w), y1 = Math.max(M, pg.h - M - h);
    let best = { x: Math.max(0, (pg.w - w) / 2), y: Math.max(0, (pg.h - h) / 2), cost: Infinity };
    for (let y = Math.min(M, y1); y <= y1 + 1e-6; y += step) {
      for (let x = Math.min(M, x1); x <= x1 + 1e-6; x += step) {
        const cost = over(x, y);
        if (cost < best.cost - 1e-6) best = { x, y, cost };
      }
    }
    return { x: best.x, y: best.y };
  }
  function removePicked() {
    const lay = layoutNow();
    const it = picked && lay.items.find(x => x.id === picked && x.added);
    if (!it) return;
    picked = null;
    choose(c => {
      const items = { ...c.items };
      delete items[it.id];
      return { ...c, items, added: (c.added || []).filter(a => a.id !== it.id) };
    }, `${it.label || 'Drawing'} taken off the page.`);
  }

  // THEIR OWN LOGO: a picture from their computer, made no bigger than it
  // needs to be and kept as a PNG.
  function takeLogo(file) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const f = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * f));
      c.height = Math.max(1, Math.round(img.naturalHeight * f));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const src = c.toDataURL('image/png');
      // A logo box keeps the drafter's spot; the shape follows the picture.
      choose(ch => {
        const lay = S().layout(pages[0], ch, 0);
        const spot = lay.items.find(it => it.kind === 'logo');
        const out = { ...ch, logo: src };
        if (spot) {
          const w = spot.w, h = Math.min(spot.h * 1.5, w * c.height / c.width);
          const ww = h * c.width / c.height;
          out.items = { ...out.items, [spot.id]: { ...(out.items[spot.id] || {}), x: spot.x + spot.w - ww, y: spot.y + spot.h - h, w: ww, h } };
        } else {
          const w = 1.6, h = w * c.height / c.width;
          out.items = { ...out.items, [S().MY_LOGO]: { w, h } };
        }
        return out;
      }, 'Your logo is on the sheet. Tap it to move or size it.');
    };
    img.onerror = () => { URL.revokeObjectURL(url); say('That picture could not be read.', true); };
    img.src = url;
  }
  function wirePanel() {
    $('rplan-edit').addEventListener('click', () => setEditing(!editing));
    $('rplan-edit-done').addEventListener('click', () => setEditing(false));
    document.querySelectorAll('#rplan-panel [data-corners]').forEach(b => b.addEventListener('click', () => {
      choose(c => ({ ...c, corners: b.dataset.corners }), `TITLE BLOCK: ${b.textContent}.`);
    }));
    $('rplan-logo-up').addEventListener('click', () => $('rplan-logo-file').click());
    $('rplan-logo-file').addEventListener('change', e => { takeLogo(e.target.files && e.target.files[0]); e.target.value = ''; });
    $('rplan-logo-theirs').addEventListener('click', () => choose(c => { const o = { ...c }; delete o.logo; return o; }, 'The original logo.'));
    $('rplan-logo-none').addEventListener('click', () => choose(c => ({ ...c, logo: 'none' }), 'No logo.'));
    $('rplan-3d-views').querySelectorAll('[data-rp-preset]').forEach(b => b.addEventListener('click', () => {
      const lay = layoutNow();
      const it = lay.items.find(x => x.id === picked && x.kind === 'view3d');
      if (!it) return;
      const a = S().areaOf(it);
      const cam = V().presetCamera(b.dataset.rpPreset, a.w / Math.max(0.01, a.h));
      choose(c => ({ ...c, items: { ...c.items, [it.id]: { ...(c.items[it.id] || {}), camera: cam } } }), `${b.textContent} view.`);
    }));
    $('rplan-3d-outline').querySelectorAll('[data-rp-outline]').forEach(b => b.addEventListener('click', () => {
      const lay = layoutNow();
      const it = lay.items.find(x => x.id === picked && x.kind === 'view3d');
      if (!it) return;
      const v = b.dataset.rpOutline;
      choose(c => {
        const o = { ...(c.items[it.id] || {}) };
        if (v === 'square') delete o.outline; else o.outline = v;
        return { ...c, items: { ...c.items, [it.id]: o } };
      }, `3D view outline: ${b.textContent}.`);
    }));
    // THE PICKED 3D VIEW'S TITLE, LEFT / CENTER / RIGHT.
    $('rplan-3d-title').querySelectorAll('[data-rp-title]').forEach(b => b.addEventListener('click', () => {
      const lay = layoutNow();
      const it = lay.items.find(x => x.id === picked && x.kind === 'view3d');
      if (!it) return;
      const v = b.dataset.rpTitle;
      choose(c => ({ ...c, items: { ...c.items, [it.id]: { ...(c.items[it.id] || {}), titleAlign: v } } }),
        `3D view title: ${b.textContent}.`);
    }));
    // THE PICKED 2D PLAN (or every plan on the page): TITLE LEFT / CENTER /
    // RIGHT and its BORDER.
    const setPlans = (patch, word) => {
      const plans = plansAt(composedAt(at) ? layoutNow() : null);
      if (!plans.length) return;
      choose(c => {
        const items = { ...c.items };
        plans.forEach(it => { items[it.id] = { ...(items[it.id] || {}), ...patch }; });
        return { ...c, items };
      }, `${plans.length > 1 ? 'Plans' : 'Plan'} ${word}.`);
    };
    $('rplan-plan-title').querySelectorAll('[data-rp-plan-title]').forEach(b => b.addEventListener('click', () => {
      setPlans({ titleAlign: b.dataset.rpPlanTitle }, `title: ${b.textContent}`);
    }));
    $('rplan-plan-outline').querySelectorAll('[data-rp-plan-outline]').forEach(b => b.addEventListener('click', () => {
      setPlans({ outline: b.dataset.rpPlanOutline }, `border: ${b.textContent}`);
    }));
    // THE AREA TAG ON OR OFF (every area tag on this page).
    $('rplan-area-onoff').querySelectorAll('[data-rp-area]').forEach(b => b.addEventListener('click', () => {
      const ids = (pages[at].parts.items || []).filter(isArea).map(x => x.id);
      if (!ids.length) return;
      const off = b.dataset.rpArea === 'off';
      if (off && ids.includes(picked)) picked = null;
      choose(c => {
        const items = { ...c.items };
        ids.forEach(id => {
          const o = { ...(items[id] || {}) };
          if (off) o.off = true; else delete o.off;
          items[id] = o;
        });
        return { ...c, items };
      }, off ? 'Area tag off.' : 'Area tag on.');
    }));
    $('rplan-page-add').addEventListener('click', addPage);
    $('rplan-page-del').addEventListener('click', deletePage);
    $('rplan-remove').addEventListener('click', removePicked);
    $('rplan-start-over').addEventListener('click', () => {
      choose(() => ({ items: {} }), 'The sheet is back as it came.');
      picked = null;
    });
    $('rplan-save-mine').addEventListener('click', async () => {
      writeChoices();
      const E = window.DraftViewerExtFinish;
      if (!E || !E.saveMine) return;
      const got = await E.saveMine();
      if (got) say(`Saved ${got.name} with your sheet.`);
    });
  }

  // ── PICK, TURN, MOVE, SIZE ────────────────────────────────────────────
  // Where a press is on the paper, in inches.
  function paperPt(e) {
    const r = $('rplan-paper').getBoundingClientRect();
    const pg = pages[at];
    return { x: (e.clientX - r.left) / r.width * pg.w, y: (e.clientY - r.top) / r.height * pg.h, perIn: r.width / pg.w };
  }
  const BAND_PX = 12;
  function hitAt(pt) {
    const lay = layoutNow();
    const grab = (BAND_PX + 4) / pt.perIn;
    const sel = picked && lay.items.find(it => it.id === picked);
    if (sel && sel.kind !== 'scalebar') {
      const corners = [['nw', sel.x, sel.y], ['ne', sel.x + sel.w, sel.y], ['sw', sel.x, sel.y + sel.h], ['se', sel.x + sel.w, sel.y + sel.h]];
      const c = corners.find(([, cx, cy]) => Math.abs(pt.x - cx) <= grab && Math.abs(pt.y - cy) <= grab);
      if (c) return { it: sel, mode: 'size', corner: c[0] };
    }
    const tops = lay.items.filter(isTop);
    for (let i = tops.length - 1; i >= 0; i -= 1) {
      const it = tops[i];
      const band = BAND_PX / pt.perIn;
      if (pt.x < it.x - band / 2 || pt.x > it.x + it.w + band / 2 || pt.y < it.y - band / 2 || pt.y > it.y + it.h + band / 2) continue;
      if (it.kind !== 'view3d') return { it, mode: 'move' };
      const onEdge = pt.x < it.x + band || pt.x > it.x + it.w - band || pt.y < it.y + band || pt.y > it.y + it.h - band;
      return { it, mode: onEdge ? 'move' : 'turn' };
    }
    return null;
  }
  let edit = null;   // the drag under way
  function itemPatch(id, patch) {
    choices.items[id] = { ...(choices.items[id] || {}), ...patch };
  }
  function editDown(e) {
    if (!editing || !composedAt(at)) return false;
    const pt = paperPt(e);
    const hit = hitAt(pt);
    if (!hit) {
      if (picked) { picked = null; paintPanel(); paintSoon(); }
      return false;
    }
    picked = hit.it.id;
    paintPanel();
    let mode = hit.mode;
    if (mode === 'turn' && (e.shiftKey || e.ctrlKey || e.button === 2 || e.button === 1)) mode = 'slide';
    edit = { id: hit.it.id, mode, corner: hit.corner, start: pt, from: { x: hit.it.x, y: hit.it.y, w: hit.it.w, h: hit.it.h },
      kind: hit.it.kind, cam: hit.it.kind === 'view3d' ? S().cameraOf(hit.it) : null, last: { x: e.clientX, y: e.clientY }, moved: false };
    const words = { move: 'Moving', size: 'Sizing', turn: 'Turning the house', slide: 'Sliding the house' };
    say(`${words[mode]}...`);
    paintSoon();
    return true;
  }
  function editMove(e) {
    if (!edit) return;
    const pg = pages[at];
    const pt = paperPt(e);
    const dx = pt.x - edit.start.x, dy = pt.y - edit.start.y;
    const f = edit.from;
    edit.moved = true;
    if (edit.mode === 'move') {
      itemPatch(edit.id, { x: Math.max(-f.w * 0.5, Math.min(pg.w - f.w * 0.5, f.x + dx)), y: Math.max(-f.h * 0.5, Math.min(pg.h - f.h * 0.5, f.y + dy)) });
    } else if (edit.mode === 'size') {
      const c = edit.corner;
      let x0 = f.x, y0 = f.y, x1 = f.x + f.w, y1 = f.y + f.h;
      if (c.includes('w')) x0 = Math.min(x1 - 0.4, f.x + dx); else x1 = Math.max(x0 + 0.4, f.x + f.w + dx);
      if (c.includes('n')) y0 = Math.min(y1 - 0.4, f.y + dy); else y1 = Math.max(y0 + 0.4, f.y + f.h + dy);
      // A logo keeps its shape.
      if (edit.kind === 'logo' || edit.kind === 'text' || isArea(edit)) {
        const s = Math.max((x1 - x0) / f.w, (y1 - y0) / f.h);
        const w = Math.max(0.4, f.w * s), h = Math.max(0.4 * f.h / f.w, f.h * s);
        if (c.includes('w')) x0 = x1 - w; else x1 = x0 + w;
        if (c.includes('n')) y0 = y1 - h; else y1 = y0 + h;
      }
      itemPatch(edit.id, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    } else {
      const C = window.DraftViewerCamera;
      const mx = e.clientX - edit.last.x, my = e.clientY - edit.last.y;
      edit.last = { x: e.clientX, y: e.clientY };
      if (!C || !edit.cam) return;
      if (edit.mode === 'turn') edit.cam = C.orbit(edit.cam, -mx * 0.4, my * 0.3);
      else edit.cam = C.pan(edit.cam, mx, my, Math.max(20, S().areaOf({ ...f }).h * pt.perIn));
      itemPatch(edit.id, { camera: edit.cam });
    }
    paintSoon(edit.mode === 'turn' || edit.mode === 'slide' || edit.kind === 'view3d');
  }
  function editUp() {
    if (!edit) return;
    const was = edit;
    edit = null;
    if (was.moved) choose(c => c, { move: 'Moved.', size: 'Sized.', turn: 'Turned. DONE when it looks right.', slide: 'Slid.' }[was.mode]);
    else paintSoon();
  }
  // The wheel over the picked 3D view zooms the house, not the page.
  function editWheel(e) {
    if (!editing || !picked) return false;
    const hit = hitAt(paperPt(e));
    if (!hit || hit.it.id !== picked || hit.it.kind !== 'view3d') return false;
    const C = window.DraftViewerCamera;
    if (!C) return false;
    const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
    const cam = C.zoom(S().cameraOf(hit.it), Math.exp(dy * 0.0015));
    itemPatch(hit.it.id, { camera: cam });
    paintSoon(true);
    clearTimeout(editWheel.t);
    editWheel.t = setTimeout(() => choose(c => c, 'Zoomed.'), 300);
    return true;
  }
  // Two fingers on the picked 3D view zoom the house.
  function editPinch(ratio) {
    const lay = layoutNow();
    const it = picked && lay.items.find(x => x.id === picked && x.kind === 'view3d');
    const C = window.DraftViewerCamera;
    if (!it || !C) return false;
    itemPatch(it.id, { camera: C.zoom(S().cameraOf(it), ratio) });
    paintSoon(true);
    return true;
  }

  // ── EVERY PAGE FOR PAPER ──────────────────────────────────────────────
  // A page drawn at `dpi` with the visitor's choices (parts), or the
  // drafter's picture as it came (pages from before parts).
  async function pageCanvas(i, dpi = 200) {
    const pg = pages[i];
    const c = document.createElement('canvas');
    if (composedAt(i)) {
      c.width = Math.round(pg.w * dpi);
      c.height = Math.round(pg.h * dpi);
      const lay = S().layout(pg, choices, i);
      const pmap = new Map(), lmap = new Map();
      for (const it of lay.items) {
        if (it.kind === 'view3d') { const p = S().picture(it, dpi, false, lay.style); if (p) pmap.set(it.id, p); }
        if (it.kind === 'logo' && it.src) { try { lmap.set(it.src, await loadImg(it.src)); } catch (e) { /* no logo */ } }
      }
      S().draw(c.getContext('2d'), pg, lay, { k: dpi, pics: pmap, logos: lmap });
      return c;
    }
    const img = await loadImg(pg.src);
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    return c;
  }

  // ── PRINT, SAVE PDF, SAVE JPG, SAVE PNG ───────────────────────────────
  // SAVE JPG / SAVE PNG (jb, 6 Dec 2026: "SAVE JPG and SAVE PNG for 1 BONE
  // each"): every page, drawn as the PDF draws it (200 dpi).
  const prices = () => {
    const c = (W() && W().COSTS) || {};
    const img = Number(c.realEstateImage) || 0;
    return { print: Number(c.printPackage) || 0, pdf: Number(c.realEstatePdf) || 0, jpg: img, png: img };
  };
  const WORDS = { print: 'PRINT', pdf: 'SAVE PDF', jpg: 'SAVE JPG', png: 'SAVE PNG' };
  const bonesWord = n => `${n} BONE${n === 1 ? '' : 'S'}`;
  function paintToll() {
    const have = W() ? W().read().balance : Infinity;
    Object.keys(WORDS).map(mode => [mode, `rplan-${mode}`, WORDS[mode]]).forEach(([mode, id, word]) => {
      const b = $(id);
      const cost = prices()[mode];
      b.querySelector('.rp-word').textContent = word;
      b.querySelector('.rp-cost').textContent = cost ? bonesWord(cost) : '';
      b.disabled = busy || !pages.length;
      b.classList.toggle('short', cost > 0 && have < cost);
      const what = pages.length > 1
        ? `all ${pages.length} pages${mode === 'jpg' || mode === 'png' ? ' in a ZIP' : ''}`
        : 'the plan';
      b.title = cost > 0 && have < cost
        ? `${word} costs ${cost} bone${cost === 1 ? '' : 's'} and you have ${have}.`
        : `${word} ${what}${cost ? ` (${cost} bone${cost === 1 ? '' : 's'})` : ''}`;
    });
    if (!$('rplan-spend').hidden) paintSpend();
  }
  function say(text, warn) {
    const el = $('rplan-said');
    el.textContent = text || '';
    el.classList.toggle('warn', !!warn);
  }
  const loadImg = src => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('a page did not load'));
    img.src = src;
  });
  const fileBase = () => {
    const info = (V().state.saved && V().state.saved.projectInfo) || {};
    const name = String(info.projectName || info.name || V().state.name || 'house').replace(/\.(draft|json|zip)$/i, '');
    return name.replace(/[<>&"/\\:*?|]+/g, '').trim() || 'house';
  };
  // THE BONE pressed on this page (jb, 6 Dec 2026: "if they press the bone
  // give them a menu of what they can get and how many bones"): the wallet
  // and everything this page sells, each line press-to-buy. A second press
  // closes it. The 3D spend card is for the house.
  function walletLine() {
    const w = W() ? W().read() : null;
    const have = w ? w.balance : 0;
    let t = `You have ${bonesWord(have).toLowerCase()}.`;
    if (w && w.nextDripMs != null) t += ` Next free bone in ${Math.max(1, Math.ceil(w.nextDripMs / 60000))} min.`;
    return t;
  }
  function paintSpend() {
    const have = W() ? W().read().balance : Infinity;
    $('rplan-spend-note').textContent = walletLine();
    document.querySelectorAll('[data-rplan-buy]').forEach(b => {
      const cost = prices()[b.dataset.rplanBuy];
      b.querySelector('span').textContent = cost ? bonesWord(cost).toLowerCase() : 'free';
      b.classList.toggle('short', cost > 0 && have < cost);
      b.disabled = busy || !pages.length;
    });
  }
  function openSpend(on = $('rplan-spend').hidden) {
    $('rplan-spend').hidden = !on;
    if (on) paintSpend();
  }
  function boneNote() {
    openSpend();
    const p = prices();
    return `${walletLine()} ${Object.keys(WORDS).map(m => `${WORDS[m]} ${bonesWord(p[m]).toLowerCase()}`).join(', ')}.`;
  }
  const BUY = { print: () => print(), pdf: () => savePdf(), jpg: () => saveImage('jpg'), png: () => saveImage('png') };
  // Short of bones: say so, spend nothing.
  function canPay(mode) {
    const cost = prices()[mode];
    const have = W() ? W().read().balance : Infinity;
    if (cost > 0 && have < cost) {
      say(`${WORDS[mode]} needs ${bonesWord(cost).toLowerCase()} (you have ${have}).`, true);
      return false;
    }
    return true;
  }
  function pay(mode) {
    const cost = prices()[mode];
    if (!W() || !cost) return true;
    if (!W().spend(cost)) { say('Not enough bones.', true); return false; }
    window.dispatchEvent(new CustomEvent('draft-bones-changed'));
    return true;
  }

  async function savePdf() {
    if (busy || !pages.length || !canPay('pdf')) return;
    busy = true;
    paintToll();
    const canvases = [];
    try {
      say('Making the PDF...');
      for (let i = 0; i < pages.length; i += 1) {
        canvases.push({ canvas: await pageCanvas(i), widthIn: pages[i].w, heightIn: pages[i].h });
      }
      if (!window.DraftPdfWriter) throw new Error('the PDF writer did not load');
      const blob = await window.DraftPdfWriter.write({ title: `${fileBase()} - real estate plan`, pages: canvases });
      const name = `${fileBase()} real estate plan.pdf`;
      if (typeof window.__rplanPdfCapture === 'function') {
        if (!pay('pdf')) return;
        window.__rplanPdfCapture({ blob, name });
      } else {
        if (!await V().writeOut({ name, mime: 'application/pdf', blob })) { say('Not saved.'); return; }
        if (!pay('pdf')) return;
      }
      say(`Saved ${name}.`);
    } catch (e) {
      say(`Could not make the PDF: ${e && e.message ? e.message : e}`, true);
    } finally {
      canvases.forEach(p => { p.canvas.width = p.canvas.height = 0; });
      busy = false;
      paintToll();
    }
  }

  // Every page as a picture, 1 bone for the lot (jb, 6 Dec 2026: "sure" to
  // one bone saving all pages). One page: the picture itself; more: a ZIP
  // of them, so it is one save. White under each, so a JPG has no black.
  async function pagePicture(i, mime) {
    const c = await pageCanvas(i);
    try {
      const ctx = c.getContext('2d');
      ctx.save();
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.restore();
      const blob = await new Promise(resolve => c.toBlob(resolve, mime, 0.92));
      if (!blob) throw new Error('the picture was too big for this browser');
      return { blob, width: c.width, height: c.height };
    } finally {
      c.width = c.height = 0;
    }
  }
  async function saveImage(kind) {
    if (busy || !pages.length || !canPay(kind)) return;
    busy = true;
    paintToll();
    const mime = kind === 'jpg' ? 'image/jpeg' : 'image/png';
    const KIND = kind.toUpperCase();
    try {
      say(`Making the ${KIND}${pages.length > 1 ? 's' : ''}...`);
      const base = `${fileBase()} real estate plan`;
      const pics = [];
      for (let i = 0; i < pages.length; i += 1) pics.push(await pagePicture(i, mime));
      let file;
      if (pics.length === 1) {
        file = { name: `${base}.${kind}`, mime, blob: pics[0].blob };
      } else {
        if (!window.DraftZipBundle) throw new Error('the ZIP writer did not load');
        const blob = await window.DraftZipBundle.writeZip(pics.map((p, i) => ({ name: `${base} page ${i + 1}.${kind}`, data: p.blob })));
        file = { name: `${base} ${KIND}.zip`, mime: 'application/zip', blob };
      }
      if (typeof window.__rplanImageCapture === 'function') {
        if (!pay(kind)) return;
        window.__rplanImageCapture({ ...file, pics });
      } else {
        if (!await V().writeOut(file)) { say('Not saved.'); return; }
        if (!pay(kind)) return;
      }
      say(`Saved ${file.name}.`);
    } catch (e) {
      say(`Could not make the ${KIND}: ${e && e.message ? e.message : e}`, true);
    } finally {
      busy = false;
      paintToll();
    }
  }

  async function print() {
    if (busy || !pages.length || !canPay('print')) return;
    busy = true;
    paintToll();
    try {
      say('Getting the pages ready to print...');
      const frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.dataset.rplanPrint = '';
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
      document.body.appendChild(frame);
      const doc = frame.contentDocument;
      // A named @page per paper size, so mixed pages each print at their own size.
      const sizes = [...new Set(pages.map(p => `${p.w}x${p.h}`))];
      const css = `@page{size:${pages[0].w}in ${pages[0].h}in;margin:0}`
        + sizes.map((sz, i) => { const [w, h] = sz.split('x'); return `@page p${i}{size:${w}in ${h}in;margin:0}`; }).join('')
        + 'html,body{margin:0;padding:0;background:white}img{display:block;break-after:page}img:last-child{break-after:auto}';
      doc.open();
      doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${fileBase().replace(/[<>&"]/g, '')} - real estate plan</title><style>${css}</style></head><body></body></html>`);
      doc.close();
      // Each page as the visitor made it (or as it came).
      const srcs = [];
      for (let i = 0; i < pages.length; i += 1) {
        if (!composedAt(i)) { srcs.push(pages[i].src); continue; }
        const c = await pageCanvas(i);
        const blob = await new Promise(resolve => c.toBlob(resolve, 'image/png'));
        c.width = c.height = 0;
        srcs.push(blob ? URL.createObjectURL(blob) : pages[i].src);
      }
      pages.forEach((p, i) => {
        const img = doc.createElement('img');
        img.src = srcs[i];
        img.alt = `Real estate plan page ${i + 1}`;
        img.style.cssText = `page:p${sizes.indexOf(`${p.w}x${p.h}`)};width:${p.w}in;height:${p.h}in`;
        doc.body.appendChild(img);
      });
      await Promise.all([...doc.images].map(img => (img.decode ? img.decode().catch(() => {}) : null)));
      if (!pay('print')) { frame.remove(); return; }
      const done = () => { frame.remove(); srcs.forEach(u => { if (u.startsWith('blob:')) URL.revokeObjectURL(u); }); };
      say('Sent to the print window.');
      if (typeof window.__rplanPrintCapture === 'function') { window.__rplanPrintCapture({ frame, doc, done }); return; }
      frame.contentWindow.addEventListener('afterprint', () => setTimeout(done, 0), { once: true });
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch (e) {
      say(`Could not print: ${e && e.message ? e.message : e}`, true);
    } finally {
      busy = false;
      paintToll();
    }
  }

  // ── WIRING ────────────────────────────────────────────────────────────
  function wire() {
    if (EMBED || !$('rplan')) return;
    $('rplan-thumb').addEventListener('click', open);
    $('rplan-open-btn').addEventListener('click', open);
    $('rplan-back').addEventListener('click', () => close(false));
    $('rplan-rough3d').addEventListener('click', () => close(false));
    $('rplan-print').addEventListener('click', print);
    $('rplan-pdf').addEventListener('click', savePdf);
    $('rplan-jpg').addEventListener('click', () => saveImage('jpg'));
    $('rplan-png').addEventListener('click', () => saveImage('png'));
    document.querySelectorAll('[data-rplan-buy]').forEach(b => b.addEventListener('click', () => {
      openSpend(false);
      BUY[b.dataset.rplanBuy]();
    }));
    $('rplan-spend-close').addEventListener('click', () => openSpend(false));
    $('rplan-fit').addEventListener('click', fit);
    $('rplan-in').addEventListener('click', () => zoomAt(view.k * 1.4, 0, 0));
    $('rplan-out').addEventListener('click', () => zoomAt(view.k / 1.4, 0, 0));
    wireDesk();
    wirePanel();
    window.addEventListener('popstate', () => { if (!$('rplan').hidden) { pushed = false; close(true); } });
    document.addEventListener('keydown', e => {
      if ($('rplan').hidden) return;
      // The 3D page's own keys (F, WASD, arrows) sleep while the plan is up.
      e.stopPropagation();
      if (e.target && e.target.closest && e.target.closest('input,select,textarea')) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!$('rplan-spend').hidden) openSpend(false); else if (editing) setEditing(false); else close(false); return; }
      if (editing && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); removePicked(); return; }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); e.stopPropagation(); show(at + 1); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); e.stopPropagation(); show(at - 1); }
    }, true);
    window.addEventListener('draft-viewer-loaded', refreshHouse);
    window.addEventListener('draft-bones-changed', () => { if (!$('rplan').hidden) paintToll(); });
    window.addEventListener('storage', e => { if (e.key === 'draft-bone-wallet' && !$('rplan').hidden) paintToll(); });
    refreshHouse();
  }

  window.DraftViewerRealEstate = Object.freeze({
    bake, open, close, show, fit, boneNote, edit: setEditing, choices: () => JSON.parse(JSON.stringify(choices)), pageCanvas,
    pages: () => pages.slice(),
    refresh: refreshHouse,
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
