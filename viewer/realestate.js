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
// pick, 4 Dec 2026) -- and go BACK TO 3D. Nothing on it is edited.
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const V = () => window.DraftViewer;
  const W = () => window.DraftBoneWallet;
  const BAKE_MS = 120000;
  const EMBED = new URLSearchParams(location.search).get('embed') === '1';

  let pages = [];        // [{ w, h, src, thumb }] for the house open now
  let pagesFor = null;   // the state.saved they were drawn from (plain .draft)
  let baking = null;     // the bake under way, if any
  let at = 0;            // the page on the screen
  let busy = false;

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
  function refreshHouse() {
    const st = V() && V().state;
    const L = window.DraftLockedCopy;
    if (st && st.lockedFile) { pages = L ? L.sheetsOf(st.lockedFile) : []; pagesFor = null; }
    else if (!st || st.saved !== pagesFor) { pages = []; pagesFor = null; }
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
        if (V().state.saved === saved) { pages = list; pagesFor = saved; paintButton(); }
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
    show(Math.min(at, pages.length - 1));
    paintToll();
    $('rplan-back').focus();
  }

  function close(fromHistory) {
    const page = $('rplan');
    if (page.hidden) return;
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
    img.src = pg.src;
    img.alt = `Real estate plan, page ${at + 1} of ${pages.length}`;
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
      t.src = p.thumb;
      t.alt = '';
      t.style.aspectRatio = `${p.w} / ${p.h}`;
      const w = document.createElement('span');
      w.textContent = `PAGE ${n + 1}`;
      b.appendChild(t);
      b.appendChild(w);
      b.addEventListener('click', () => show(n));
      strip.appendChild(b);
    });
    document.body.dataset.rplanPage = String(at + 1);
    fit();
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
      const p = mid(e);
      zoomAt(view.k * Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    }, { passive: false });
    const touches = new Map();
    let drag = null, pinch = null;
    desk.addEventListener('pointerdown', e => {
      if (e.target.closest && e.target.closest('.rp-zoom')) return;
      desk.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, mid(e));
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: view.k };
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
        zoomAt(pinch.k * d / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
      } else if (drag) {
        view.x += e.clientX - drag.x;
        view.y += e.clientY - drag.y;
        drag = { x: e.clientX, y: e.clientY };
        place();
      }
    });
    const up = e => {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = null;
      if (!touches.size) drag = null;
    };
    desk.addEventListener('pointerup', up);
    desk.addEventListener('pointercancel', up);
    desk.addEventListener('dblclick', e => {
      const p = mid(e);
      if (view.k > 1) fit(); else zoomAt(2.5, p.x, p.y);
    });
    window.addEventListener('resize', () => { if (!$('rplan').hidden) place(); });
  }

  // ── PRINT AND SAVE PDF ────────────────────────────────────────────────
  const prices = () => {
    const c = (W() && W().COSTS) || {};
    return { print: Number(c.printPackage) || 0, pdf: Number(c.realEstatePdf) || 0 };
  };
  const bonesWord = n => `${n} BONE${n === 1 ? '' : 'S'}`;
  function paintToll() {
    const have = W() ? W().read().balance : Infinity;
    [['print', 'rplan-print', 'PRINT'], ['pdf', 'rplan-pdf', 'SAVE PDF']].forEach(([mode, id, word]) => {
      const b = $(id);
      const cost = prices()[mode];
      b.querySelector('.rp-word').textContent = word;
      b.querySelector('.rp-cost').textContent = cost ? bonesWord(cost) : '';
      b.disabled = busy || !pages.length;
      b.classList.toggle('short', cost > 0 && have < cost);
      b.title = cost > 0 && have < cost
        ? `${word} costs ${cost} bones and you have ${have}.`
        : `${word} ${pages.length > 1 ? `all ${pages.length} pages` : 'the plan'}${cost ? ` (${cost} bone${cost === 1 ? '' : 's'})` : ''}`;
    });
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
  // THE BONE pressed on this page: the wallet and this page's prices, in
  // the line at the desk's foot (the 3D spend card is for the house).
  function boneNote() {
    const w = W() ? W().read() : null;
    const have = w ? w.balance : 0;
    const p = prices();
    let t = `You have ${bonesWord(have).toLowerCase()}. PRINT ${bonesWord(p.print).toLowerCase()}, SAVE PDF ${bonesWord(p.pdf).toLowerCase()}.`;
    if (w && w.nextDripMs != null) t += ` Next free bone in ${Math.max(1, Math.ceil(w.nextDripMs / 60000))} min.`;
    say(t, have < Math.min(p.print || Infinity, p.pdf || Infinity));
    return t;
  }
  // Short of bones: say so, spend nothing.
  function canPay(mode) {
    const cost = prices()[mode];
    const have = W() ? W().read().balance : Infinity;
    if (cost > 0 && have < cost) {
      say(`${mode === 'pdf' ? 'SAVE PDF' : 'PRINT'} needs ${bonesWord(cost).toLowerCase()} (you have ${have}).`, true);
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
      for (const pg of pages) {
        const img = await loadImg(pg.src);
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0);
        canvases.push({ canvas: c, widthIn: pg.w, heightIn: pg.h });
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
      pages.forEach((p, i) => {
        const img = doc.createElement('img');
        img.src = p.src;
        img.alt = `Real estate plan page ${i + 1}`;
        img.style.cssText = `page:p${sizes.indexOf(`${p.w}x${p.h}`)};width:${p.w}in;height:${p.h}in`;
        doc.body.appendChild(img);
      });
      await Promise.all([...doc.images].map(img => (img.decode ? img.decode().catch(() => {}) : null)));
      if (!pay('print')) { frame.remove(); return; }
      const done = () => frame.remove();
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
    $('rplan-print').addEventListener('click', print);
    $('rplan-pdf').addEventListener('click', savePdf);
    $('rplan-fit').addEventListener('click', fit);
    $('rplan-in').addEventListener('click', () => zoomAt(view.k * 1.4, 0, 0));
    $('rplan-out').addEventListener('click', () => zoomAt(view.k / 1.4, 0, 0));
    wireDesk();
    window.addEventListener('popstate', () => { if (!$('rplan').hidden) { pushed = false; close(true); } });
    document.addEventListener('keydown', e => {
      if ($('rplan').hidden) return;
      // The 3D page's own keys (F, WASD, arrows) sleep while the plan is up.
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); return; }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); e.stopPropagation(); show(at + 1); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); e.stopPropagation(); show(at - 1); }
    }, true);
    window.addEventListener('draft-viewer-loaded', refreshHouse);
    window.addEventListener('draft-bones-changed', () => { if (!$('rplan').hidden) paintToll(); });
    window.addEventListener('storage', e => { if (e.key === 'draft-bone-wallet' && !$('rplan').hidden) paintToll(); });
    refreshHouse();
  }

  window.DraftViewerRealEstate = Object.freeze({
    bake, open, close, show, fit, boneNote,
    pages: () => pages.slice(),
    refresh: refreshHouse,
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
