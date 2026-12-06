// THE CUSTOMER'S REAL ESTATE PLAN, PUT TOGETHER ON THE 3D PAGE.
//
// jb, 6 Dec 2026: "for the REAL ESTATE plan i'd like the guy to have some
// extra options for making it for their company advertising or whatever.
// can we allow the user to change the 3D view window for sure. and also
// change the logo and offer the square or rounded TBs", and the 2D STYLES
// (B/W, CONTEMPORARY FREEHAND, ANTIQUE, BLUEPRINT, BLUEPRINT INVERTED).
//
// The drafter's page (REALESTATEPLAN.html ?bake=1) hands each page over in
// PARTS: every item where it sits in paper inches -- the plans, areas,
// words and scale bar as the strokes that drew them (sheet-styles.js), a
// 3D view as its camera, a logo as its picture, the title block as its
// corners. This file lays a page out again with the customer's CHOICES:
//   { style, corners: 'none' | 'square' | 'round', logo: 'none' | data URL,
//     items: { id: { x, y, w, h, camera } } }
// (nothing set = as the drafter made it), and draws it: the paper, the
// title block, the drawn items in the style, the 3D views drawn fresh from
// the house on the screen, the logo. Nothing here touches the drawing.
(function () {
  'use strict';

  const SS = () => window.DraftSheetStyles;
  const LOGICAL = 96;           // the parts' strokes are in 96ths of an inch
  const MARGIN_IN = 0.5;        // where a title block the drafter left off goes
  const MIN_IN = 0.4;
  const MY_LOGO = 'my-logo';
  const CORNERS = ['none', 'square', 'round'];
  const KINDS = ['plan', 'view3d', 'areas', 'areatag', 'logo', 'text', 'titleblock', 'scalebar'];
  const goodPic = v => typeof v === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v);
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : null);
  const goodCamera = c => !!(c && c.target && [c.target.x, c.target.y, c.target.z, c.yaw, c.pitch, c.dist, c.fov].every(v => Number.isFinite(Number(v))));
  const cleanCamera = c => (goodCamera(c) ? {
    target: { x: +c.target.x, y: +c.target.y, z: +c.target.z }, yaw: +c.yaw, pitch: +c.pitch, dist: +c.dist, fov: +c.fov,
  } : null);

  // ── A FILE'S PARTS, CHECKED ───────────────────────────────────────────
  function cleanParts(p) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.items)) return null;
    const S = SS();
    const items = p.items.slice(0, 80).reduce((out, it) => {
      if (!it || !KINDS.includes(it.kind)) return out;
      const x = num(it.x), y = num(it.y), w = num(it.w), h = num(it.h);
      if ([x, y, w, h].some(v => v === null) || w <= 0 || h <= 0 || w > 48 || h > 48) return out;
      const item = { id: String(it.id || '').slice(0, 40) || `i${out.length}`, kind: it.kind,
        label: typeof it.label === 'string' ? it.label.slice(0, 60) : '', x, y, w, h };
      if (Array.isArray(it.ops) && (!S || S.goodOps(it.ops))) item.ops = it.ops;
      if (it.kind === 'titleblock') item.outline = CORNERS.includes(it.outline) ? it.outline : 'square';
      if (it.kind === 'logo' && goodPic(it.src)) item.src = it.src;
      if (it.kind === 'view3d') {
        item.preset = typeof it.preset === 'string' ? it.preset.slice(0, 20) : 'front-left';
        item.camera = cleanCamera(it.camera);
        ['slide', 'lens'].forEach(k => {
          if (it[k] && num(it[k].x) !== null && num(it[k].y) !== null) item[k] = { x: +it[k].x, y: +it[k].y };
        });
      }
      out.push(item);
      return out;
    }, []);
    return { v: 1, style: S ? S.valid(p.style) : 'colour', items };
  }

  // ── THE CUSTOMER'S CHOICES, CHECKED ───────────────────────────────────
  function cleanChoices(c) {
    const out = { items: {} };
    if (!c || typeof c !== 'object') return out;
    const S = SS();
    if (typeof c.style === 'string' && (!S || S.STYLES.some(s => s.id === c.style))) out.style = c.style;
    if (CORNERS.includes(c.corners)) out.corners = c.corners;
    if (c.logo === 'none' || goodPic(c.logo)) out.logo = c.logo;
    if (c.items && typeof c.items === 'object') {
      Object.keys(c.items).slice(0, 80).forEach(id => {
        const it = c.items[id];
        if (!it || typeof it !== 'object') return;
        const o = {};
        ['x', 'y', 'w', 'h'].forEach(k => { if (num(it[k]) !== null) o[k] = +it[k]; });
        if (o.w !== undefined && o.w < MIN_IN) o.w = MIN_IN;
        if (o.h !== undefined && o.h < MIN_IN) o.h = MIN_IN;
        const cam = cleanCamera(it.camera);
        if (cam) o.camera = cam;
        if (Object.keys(o).length) out.items[String(id).slice(0, 40)] = o;
      });
    }
    return out;
  }
  const isEmpty = c => !c || (!c.style && !c.corners && !c.logo && !Object.keys(c.items || {}).length);

  // ── ONE PAGE, LAID OUT WITH THE CHOICES ───────────────────────────────
  // page: { w, h, parts }; ix: which page (a customer's own logo on a book
  // with no logo goes on page 1).
  function layout(page, choices, ix = 0) {
    const parts = page.parts;
    const c = choices || { items: {} };
    const style = c.style || parts.style || 'colour';
    let items = parts.items.map(it => {
      const o = c.items[it.id] || {};
      return { ...it, ...['x', 'y', 'w', 'h'].reduce((m, k) => (o[k] !== undefined ? { ...m, [k]: o[k] } : m), {}),
        ...(it.kind === 'view3d' && o.camera ? { camera: o.camera, turned: true } : {}) };
    });
    // THE TITLE BLOCK: the drafter's, with the customer's corners, or one on
    // the margin when the customer asks and the page had none.
    if (c.corners === 'none') items = items.filter(it => it.kind !== 'titleblock');
    else if (c.corners) {
      if (items.some(it => it.kind === 'titleblock')) {
        items = items.map(it => (it.kind === 'titleblock' ? { ...it, outline: c.corners } : it));
      } else {
        items.unshift({ id: 'my-titleblock', kind: 'titleblock', outline: c.corners,
          x: MARGIN_IN, y: MARGIN_IN, w: page.w - MARGIN_IN * 2, h: page.h - MARGIN_IN * 2 });
      }
    }
    // THE LOGO: theirs in place of the drafter's, or none.
    if (c.logo === 'none') items = items.filter(it => it.kind !== 'logo');
    else if (c.logo) {
      const had = items.some(it => it.kind === 'logo');
      items = items.map(it => (it.kind === 'logo' ? { ...it, src: c.logo, mine: true } : it));
      if (!had && ix === 0) {
        const o = c.items[MY_LOGO] || {};
        const w = o.w || 1.6, h = o.h || 1;
        items.push({ id: MY_LOGO, kind: 'logo', src: c.logo, mine: true,
          x: o.x !== undefined ? o.x : page.w - MARGIN_IN - 0.1 - w, y: o.y !== undefined ? o.y : page.h - MARGIN_IN - 0.1 - h, w, h });
      }
    }
    return { style, items };
  }

  // ── THE 3D PICTURE ────────────────────────────────────────────────────
  // The window's picture area in paper inches, the drafter's own (2 px of
  // border, 18 px for the title line, at 96 to the inch).
  const areaOf = it => ({ x: it.x + 2 / LOGICAL, y: it.y + 2 / LOGICAL, w: it.w - 4 / LOGICAL, h: it.h - 18 / LOGICAL });
  // The drafter's slide and lens, as parts of the picture.
  const shiftOf = (it, area) => ({
    x: area.w > 0 ? (it.slide ? it.slide.x : 0) / area.w : 0,
    y: area.h > 0 ? (it.slide ? it.slide.y : 0) / area.h : 0,
    lx: area.w > 0 ? (it.lens ? it.lens.x : 0) / area.w : 0,
    ly: area.h > 0 ? (it.lens ? it.lens.y : 0) / area.h : 0,
  });
  // The camera the window shows now: turned by the customer, else the
  // drafter's, else its preset framed on this window.
  function cameraOf(it) {
    if (it.camera) return it.camera;
    const V = window.DraftViewer;
    const a = areaOf(it);
    return V && V.presetCamera ? V.presetCamera(it.preset || 'front-left', a.w / Math.max(0.01, a.h)) : null;
  }
  // A picture for a window, `pxPerIn` sharp; null when the house is not up.
  function picture(it, pxPerIn) {
    const V = window.DraftViewer;
    if (!V || !V.picture || !V.state || !V.state.shown || !V.state.shown.length) return null;
    const a = areaOf(it);
    const cap = 2400 / Math.max(a.w, a.h);
    const k = Math.min(pxPerIn, cap);
    const W = Math.max(16, Math.round(a.w * k)), H = Math.max(16, Math.round(a.h * k));
    const out = V.picture(W, H, cameraOf(it), it.preset, { style: 'colour', section: false, backdrop: 'white', background: '#ffffff' }, shiftOf(it, a), { canvas: true });
    return out && out.canvas ? out.canvas : null;
  }

  // ── DRAWING A PAGE ────────────────────────────────────────────────────
  // ctx in pixels, `k` pixels per paper inch, the page's top-left at 0, 0.
  // pics: Map id -> canvas (3D pictures); logos: Map src -> Image.
  // paper: false draws the items only (over a sheet already drawn).
  function draw(ctx, page, lay, { k, pics = new Map(), logos = new Map(), seed = 7, paper = true } = {}) {
    const S = SS();
    const W = page.w * k, H = page.h * k;
    ctx.save();
    if (paper) {
      if (S) S.paintPaper(ctx, lay.style, 0, 0, W, H, { k, seed });
      else { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); }
    }
    const s = k / LOGICAL;
    lay.items.forEach(it => {
      const box = { x: it.x * k, y: it.y * k, w: it.w * k, h: it.h * k };
      if (it.kind === 'titleblock') {
        if (S) S.outline(S.wrap(ctx, lay.style, { k, ox: box.x, oy: box.y }), box, it.outline, k);
        return;
      }
      if (it.kind === 'logo') {
        const img = it.src && logos.get(it.src);
        if (img && img.naturalWidth) {
          const f = Math.min(box.w / img.naturalWidth, box.h / img.naturalHeight);
          const w = img.naturalWidth * f, h = img.naturalHeight * f;
          ctx.drawImage(img, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
        }
        return;
      }
      if (it.kind === 'view3d') {
        const pic = pics.get(it.id);
        if (pic) {
          const a = areaOf(it);
          const ax = a.x * k, ay = a.y * k, aw = a.w * k, ah = a.h * k;
          ctx.save();
          ctx.beginPath();
          ctx.rect(ax, ay, aw, ah);
          ctx.clip();
          const f = Math.min(aw / pic.width, ah / pic.height);
          ctx.drawImage(pic, ax + (aw - pic.width * f) / 2, ay + (ah - pic.height * f) / 2, pic.width * f, pic.height * f);
          ctx.restore();
        }
      }
      // The strokes, moved with the item if the customer moved it (a 3D
      // window's title line rides with its window; it is never resized).
      if (it.ops && S) {
        const orig = page.parts.items.find(p => p.id === it.id) || it;
        ctx.save();
        ctx.translate((it.x - orig.x) * k, (it.y - orig.y + (it.kind === 'view3d' ? it.h - orig.h : 0)) * k);
        ctx.scale(s, s);
        S.replay(ctx, it.ops, lay.style, { k: LOGICAL, ox: orig.x * LOGICAL, oy: orig.y * LOGICAL });
        ctx.restore();
      }
    });
    ctx.restore();
  }

  window.DraftViewerSheet = Object.freeze({
    cleanParts, cleanChoices, isEmpty, layout, draw, picture, cameraOf, areaOf, MY_LOGO, CORNERS,
  });
})();
