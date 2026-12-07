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
//     items: { id: { x, y, w, h, camera, titleAlign } } }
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
  const ALIGNS = ['left', 'center', 'right'];
  const KINDS = ['plan', 'view3d', 'areas', 'areatag', 'logo', 'text', 'titleblock', 'scalebar'];
  // What a customer may ADD to a page (jb, 7 Dec 2026: "add only the
  // drawing set up for the REAL ESTATE plans (not the other construction
  // plans)"): floor plans, 3D views, the area tag and box, the logo, the
  // company words and the scale bar. Never a title block (STYLE's corners
  // dress each page) and nothing from the construction set.
  const ADDABLE = ['plan', 'view3d', 'areas', 'areatag', 'logo', 'text', 'scalebar'];
  const MAX_PAGES = 4;
  const MAX_ADDED = 40;
  const goodPic = v => typeof v === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v);
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : null);
  const goodCamera = c => !!(c && c.target && [c.target.x, c.target.y, c.target.z, c.yaw, c.pitch, c.dist, c.fov].every(v => Number.isFinite(Number(v))));
  const cleanCamera = c => (goodCamera(c) ? {
    target: { x: +c.target.x, y: +c.target.y, z: +c.target.z }, yaw: +c.yaw, pitch: +c.pitch, dist: +c.dist, fov: +c.fov,
  } : null);

  // ── A FILE'S PARTS, CHECKED ───────────────────────────────────────────
  function cleanItems(list) {
    const S = SS();
    return list.slice(0, 80).reduce((out, it) => {
      if (!it || !KINDS.includes(it.kind)) return out;
      const x = num(it.x), y = num(it.y), w = num(it.w), h = num(it.h);
      if ([x, y, w, h].some(v => v === null) || w <= 0 || h <= 0 || w > 48 || h > 48) return out;
      const item = { id: String(it.id || '').slice(0, 40) || `i${out.length}`, kind: it.kind,
        label: typeof it.label === 'string' ? it.label.slice(0, 60) : '', x, y, w, h };
      if (Array.isArray(it.ops) && (!S || S.goodOps(it.ops))) item.ops = it.ops;
      if (it.kind === 'titleblock') item.outline = CORNERS.includes(it.outline) ? it.outline : 'square';
      if (it.kind === 'plan' && CORNERS.includes(it.outline)) item.outline = it.outline;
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
  }
  function cleanParts(p) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.items)) return null;
    const S = SS();
    const out = { v: 1, style: S ? S.valid(p.style) : 'colour', items: cleanItems(p.items) };
    // THE SPARES (page 1 only): what the customer's + ADD may put on a
    // page -- real-estate drawings only.
    if (Array.isArray(p.spares)) {
      const spares = cleanItems(p.spares).filter(it => ADDABLE.includes(it.kind));
      if (spares.length) out.spares = spares;
    }
    return out;
  }

  // A 3D window's own LOOK (jb, 6 Dec 2026: "when i click on the 3D view
  // to change it lets allow all the styles to change cartoon, rainy,
  // realistic, artists etc"): { style, bg, weather }, each a name the
  // viewer knows (render-style.js, backdrop.js).
  const word = v => typeof v === 'string' && /^[a-z0-9-]{1,20}$/.test(v);
  function cleanLook(l) {
    if (!l || typeof l !== 'object') return null;
    const RS = window.DraftRenderStyle, BD = window.DraftBackdrop;
    const o = {};
    if (word(l.style) && (!RS || RS.STYLES[l.style])) o.style = l.style;
    if (word(l.bg) && (!BD || BD.BACKDROPS[l.bg])) o.bg = l.bg;
    if (word(l.weather) && (!BD || !BD.WEATHERS || BD.WEATHERS.some(w => w.id === l.weather))) o.weather = l.weather;
    return Object.keys(o).length ? o : null;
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
        const look = cleanLook(it.look);
        if (look) o.look = look;
        if (CORNERS.includes(it.outline)) o.outline = it.outline;
        if (ALIGNS.includes(it.titleAlign)) o.titleAlign = it.titleAlign;
        if (it.off === true) o.off = true;
        if (Object.keys(o).length) out.items[String(id).slice(0, 40)] = o;
      });
    }
    // THE CUSTOMER'S OWN PAGES (jb, 7 Dec 2026: "allow a user to add
    // pages"; "ya 4 should be good" in all): [{ id: 'my-N' }], after the
    // drafter's, on page 1's paper. Only these can be deleted.
    const pageIds = new Set();
    if (Array.isArray(c.pages)) {
      out.pages = c.pages.slice(0, MAX_PAGES - 1).reduce((list, pg) => {
        const id = pg && typeof pg.id === 'string' && /^my-\d{1,4}$/.test(pg.id) ? pg.id : null;
        if (id && !pageIds.has(id)) { pageIds.add(id); list.push({ id }); }
        return list;
      }, []);
      if (!out.pages.length) delete out.pages;
    }
    // WHAT THEY ADDED (jb: "let them do multiple 3D views on a page or on
    // multiples pages too"): [{ id: 'add-N', from, page, x, y, w, h }] --
    // `from` names a drawing the file carries (a page's item or a spare),
    // `page` a page: the drafter's by number ('0', '1' ...) or theirs.
    if (Array.isArray(c.added)) {
      const seen = new Set();
      out.added = c.added.slice(0, MAX_ADDED).reduce((list, a) => {
        if (!a || typeof a !== 'object') return list;
        const id = typeof a.id === 'string' && /^add-\d{1,5}$/.test(a.id) ? a.id : null;
        const from = typeof a.from === 'string' ? a.from.slice(0, 40) : '';
        const page = typeof a.page === 'string' && (/^\d$/.test(a.page) || pageIds.has(a.page)) ? a.page : null;
        const x = num(a.x), y = num(a.y), w = num(a.w), h = num(a.h);
        if (!id || seen.has(id) || !from || page === null || [x, y, w, h].some(v => v === null) || w <= 0 || h <= 0) return list;
        seen.add(id);
        list.push({ id, from, page, x, y, w: Math.max(MIN_IN, w), h: Math.max(MIN_IN, h) });
        return list;
      }, []);
      if (!out.added.length) delete out.added;
    }
    return out;
  }
  const isEmpty = c => !c || (!c.style && !c.corners && !c.logo && !Object.keys(c.items || {}).length
    && !(c.pages && c.pages.length) && !(c.added && c.added.length));

  // EVERY DRAWING A FILE CARRIES THAT A CUSTOMER MAY ADD: each page's own
  // (plans, 3D views, area tags, logo, words, scale bars) and page 1's
  // spares, by id.
  function library(pages) {
    const lib = new Map();
    (pages || []).forEach(pg => {
      if (!pg || !pg.parts) return;
      (pg.parts.spares || []).forEach(it => { if (ADDABLE.includes(it.kind)) lib.set(it.id, it); });
      (pg.parts.items || []).forEach(it => { if (ADDABLE.includes(it.kind) && !lib.has(it.id)) lib.set(it.id, it); });
    });
    return lib;
  }
  // What + ADD lists: one of each drawing, by its name -- a spare first
  // (drawn plain, at the pages' scale), else the first page's copy.
  function addChoices(lib) {
    const out = [];
    const seen = new Set();
    const order = ['plan', 'view3d', 'areatag', 'areas', 'logo', 'text', 'scalebar'];
    // The spares hold a plan of every floor: with them, the pages' plans
    // (the same floors, maybe under the drafter's own names) are not offered.
    const spared = [...lib.values()].some(it => it.kind === 'plan' && /^spare-/.test(it.id));
    const all = [...lib.values()].filter(it => !(spared && it.kind === 'plan' && !/^spare-/.test(it.id)));
    order.forEach(kind => {
      all.filter(it => it.kind === kind).sort((a, b) => (/^spare-/.test(b.id) ? 1 : 0) - (/^spare-/.test(a.id) ? 1 : 0)).forEach(it => {
        const name = kind === 'view3d' && it.preset ? `${kind}:${it.preset}:${it.label}` : `${kind}:${it.label}`;
        if (seen.has(name)) return;
        seen.add(name);
        out.push({ from: it.id, kind, label: it.label || kind.toUpperCase() });
      });
    });
    return out;
  }

  // ── ONE PAGE, LAID OUT WITH THE CHOICES ───────────────────────────────
  // page: { w, h, parts }; ix: which page (a customer's own logo on a book
  // with no logo goes on page 1).
  function layout(page, choices, ix = 0) {
    const parts = page.parts;
    const c = choices || { items: {} };
    const style = c.style || parts.style || 'colour';
    // What the customer added to this page, each a copy of the drawing it
    // came from (`orig`, whose strokes it draws), where they put it.
    const lib = page.lib || new Map();
    const key = page.key !== undefined ? String(page.key) : String(ix);
    const added = (c.added || []).filter(a => a.page === key).reduce((list, a) => {
      const from = lib.get(a.from);
      if (!from || !ADDABLE.includes(from.kind)) return list;
      list.push({ ...from, id: a.id, x: a.x, y: a.y, w: a.w, h: a.h, orig: from, added: true });
      return list;
    }, []);
    // An item the customer turned off (the AREA TAG, jb 6 Dec 2026: "can we
    // allow the user to move or turn off the area tag") is left out.
    let items = parts.items.concat(added).filter(it => !(c.items[it.id] && c.items[it.id].off)).map(it => {
      const o = c.items[it.id] || {};
      return { ...it, ...['x', 'y', 'w', 'h'].reduce((m, k) => (o[k] !== undefined ? { ...m, [k]: o[k] } : m), {}),
        ...(it.kind === 'view3d' && o.camera ? { camera: o.camera, turned: true } : {}),
        ...(it.kind === 'view3d' && o.look ? { look: o.look } : {}),
        ...(it.kind === 'view3d' ? { frame: o.outline || 'square' } : {}),
        ...(it.kind === 'plan' ? { frame: o.outline || it.outline || 'none' } : {}),
        ...(o.titleAlign ? { titleAlign: o.titleAlign } : {}) };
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
  // What the viewer paints a window with. No look: COLOUR on white paper,
  // as the drafter's sheet came. A style picked with no background: the
  // style's own (COLOUR stays on white). `quick`: a brush or ARTIST painter
  // leaves out its slow last pass while the house is being turned.
  // `sheet`: the sheet's STYLE. ANTIQUE DRAFT on the ANTIQUE sheet (jb, 6
  // Dec 2026) starts TRANSPARENT, so the sheet's own paper shows through
  // round the house and under its ink; elsewhere it brings ANTIQUE PAPER.
  function lookOf(it, quick, sheet) {
    const l = it.look || {};
    const RS = window.DraftRenderStyle, BD = window.DraftBackdrop;
    const style = l.style && RS && RS.STYLES[l.style] ? l.style : 'colour';
    const own = style === 'antique' && sheet === 'antique' ? 'transparent' : null;
    let bg = l.bg || own || (style !== 'colour' && RS && RS.of(style).bg) || 'white';
    if (BD && !BD.BACKDROPS[bg]) bg = 'white';
    const colour = BD ? BD.of(bg).colour : '#ffffff';
    const out = { style, section: false, backdrop: bg, background: colour || '#ffffff', quick: !!quick };
    if (l.weather) out.weather = l.weather;
    return out;
  }
  // A picture for a window, `pxPerIn` sharp; null when the house is not up.
  function picture(it, pxPerIn, quick, sheet) {
    const V = window.DraftViewer;
    if (!V || !V.picture || !V.state || !V.state.shown || !V.state.shown.length) return null;
    const a = areaOf(it);
    const cap = 2400 / Math.max(a.w, a.h);
    const k = Math.min(pxPerIn, cap);
    const W = Math.max(16, Math.round(a.w * k)), H = Math.max(16, Math.round(a.h * k));
    const out = V.picture(W, H, cameraOf(it), it.preset, lookOf(it, quick, sheet), shiftOf(it, a), { canvas: true });
    return out && out.canvas ? out.canvas : null;
  }

  // ── THE TITLE LINE, LEFT / CENTER / RIGHT ────────────────────────────
  // jb, 7 Dec 2026: "can change justification of the title "FRONT 3D VIEW"
  // left center right", "also can make this for the 2D plans titles too".
  // The title is the item's first written words that start with its label
  // (the drafter's caption, drawn first); its x and the textAlign set just
  // before it go where the customer's choice says, in the drafter's own
  // spots (4 px in from either side, or the middle). A 3D window made wider
  // or narrower keeps its title where it was set, on the new width.
  // Nothing changed: the strokes as they came.
  function titleIndex(ops, label) {
    const want = String(label || '').toUpperCase();
    if (!want || !Array.isArray(ops)) return -1;
    return ops.findIndex(op => op[0] === 'fillText' && typeof op[1] === 'string' && op[1].startsWith(want));
  }
  function alignOpBefore(ops, i) {
    for (let j = i - 1; j >= 0; j -= 1) if (ops[j][0] === '=' && ops[j][1] === 'textAlign') return j;
    return -1;
  }
  function titleAlignOf(it) {
    if (ALIGNS.includes(it.titleAlign)) return it.titleAlign;
    const ops = it.ops || [];
    const a = alignOpBefore(ops, titleIndex(ops, it.label));
    return a >= 0 && ALIGNS.includes(ops[a][2]) ? ops[a][2] : 'left';
  }
  function titledOps(it, orig) {
    const ops = it.ops;
    if (!ALIGNS.includes(it.titleAlign) && Math.abs(it.w - orig.w) < 1e-6) return ops;
    const i = titleIndex(ops, orig.label);
    if (i < 0) return ops;
    const align = titleAlignOf({ ...it, label: orig.label });
    const x0 = orig.x * LOGICAL, w = it.w * LOGICAL;
    const x = align === 'center' ? x0 + w / 2 : align === 'right' ? x0 + w - 4 : x0 + 4;
    const out = ops.slice();
    out[i] = ['fillText', ops[i][1], Math.round(x * 100) / 100, ...ops[i].slice(3)];
    const a = alignOpBefore(ops, i);
    if (a >= 0) out[a] = ['=', 'textAlign', align];
    else out.splice(i, 0, ['=', 'textAlign', align]);
    return out;
  }
  const hasTitle = it => !!it && titleIndex(it.ops, it.label) >= 0;
  // A 2D plan's strokes in two: the drawing without its title, and the
  // title alone with the settings written before it (font, ink, align).
  function splitTitle(ops, label) {
    const i = titleIndex(ops, label);
    if (i < 0) return { body: ops, title: null };
    const body = ops.slice();
    body.splice(i, 1);
    const title = ops.slice(0, i).filter(op => op[0] === '=');
    title.push(ops[i]);
    return { body, title };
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
          const lx = box.x + (box.w - w) / 2, ly = box.y + (box.h - h) / 2;
          if (S && S.logoCard) S.logoCard(ctx, lay.style, lx, ly, w, h, k);
          ctx.drawImage(img, lx, ly, w, h);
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
        // ITS MINI TB (jb, 6 Dec 2026: "maybe add a border to the 3D drawing
        // too", "can we have the outline for the 3D window turn on or off and
        // change from square or rounded ... mini tb"): a point of the
        // style's ink round the picture, SQUARE unless the customer picked
        // ROUNDED or NONE.
        if (it.frame && it.frame !== 'none' && S) {
          // Just outside the picture, so it shows on a white picture on
          // any paper (BLUEPRINT INVERTED's ink is white too).
          const a = areaOf(it), g = 2 / LOGICAL;
          const ab = { x: (a.x - g) * k, y: (a.y - g) * k, w: (a.w + 2 * g) * k, h: (a.h + 2 * g) * k };
          S.outline(S.wrap(ctx, lay.style, { k, ox: ab.x, oy: ab.y }), ab, it.frame, k);
        }
      }
      // A 2D PLAN IN ITS BOX (jb, 7 Dec 2026: "can we give the 2D floor
      // plans a box to change size and location and add border and title
      // justifications too"). The box sizes, the drawing stays to scale:
      // it keeps the middle of its box and is cut at the box's edge; the
      // title rides on the box's bottom edge.
      if (it.kind === 'plan' && it.ops && S) {
        const orig = it.orig || page.parts.items.find(p => p.id === it.id) || it;
        const { body, title } = splitTitle(titledOps(it, orig), orig.label);
        ctx.save();
        ctx.beginPath();
        ctx.rect(box.x, box.y, box.w, box.h);
        ctx.clip();
        ctx.save();
        ctx.translate((it.x + it.w / 2 - orig.x - orig.w / 2) * k, (it.y + it.h / 2 - orig.y - orig.h / 2) * k);
        ctx.scale(s, s);
        S.replay(ctx, body, lay.style, { k: LOGICAL, ox: orig.x * LOGICAL, oy: orig.y * LOGICAL });
        ctx.restore();
        if (title) {
          ctx.translate((it.x - orig.x) * k, (it.y + it.h - orig.y - orig.h) * k);
          ctx.scale(s, s);
          S.replay(ctx, title, lay.style, { k: LOGICAL, ox: orig.x * LOGICAL, oy: orig.y * LOGICAL });
        }
        ctx.restore();
        if (it.frame && it.frame !== 'none') S.outline(S.wrap(ctx, lay.style, { k, ox: box.x, oy: box.y }), box, it.frame, k);
        return;
      }
      // The strokes, moved with the item if the customer moved it (a 3D
      // window's title line rides with its window; it is never resized).
      if (it.ops && S) {
        const orig = it.orig || page.parts.items.find(p => p.id === it.id) || it;
        ctx.save();
        ctx.translate((it.x - orig.x) * k, (it.y - orig.y + (it.kind === 'view3d' ? it.h - orig.h : 0)) * k);
        // The AREA TAG grows and shrinks with its box (it keeps its shape).
        if ((it.kind === 'areatag' || it.kind === 'areas' || it.kind === 'text') && orig.w > 0 && Math.abs(it.w - orig.w) > 1e-6) {
          const f = it.w / orig.w;
          ctx.translate(orig.x * k, orig.y * k);
          ctx.scale(f, f);
          ctx.translate(-orig.x * k, -orig.y * k);
        }
        ctx.scale(s, s);
        S.replay(ctx, titledOps(it, orig), lay.style, { k: LOGICAL, ox: orig.x * LOGICAL, oy: orig.y * LOGICAL });
        ctx.restore();
      }
    });
    ctx.restore();
  }

  window.DraftViewerSheet = Object.freeze({
    cleanParts, cleanChoices, cleanLook, lookOf, isEmpty, layout, draw, picture, cameraOf, areaOf, MY_LOGO, CORNERS,
    ALIGNS, titleAlignOf, hasTitle, library, addChoices, ADDABLE, MAX_PAGES,
  });
})();
