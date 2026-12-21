// THE SPECIFICATION SHEETS, AS PAPER: built once, here, for every page that
// shows or prints them.
//
// jb, 15 Dec 2026: "make it so i can add the specs at the end of the
// construcion layouts as they are shown in specs area, and allow the 8x5x11
// or 11x17". SPECS used to build its sheets inside its own script, so the
// only way to put them anywhere else would have been a second copy of the
// look -- and the first time one copy changed, the pages at the back of the
// set would stop matching the pages on SPECS. So the building lives here:
// SPECS lays its sheets out with it, and CONSTRUCTION LAYOUT's print card
// lays the same sheets out off screen and paints them onto canvases at the
// printer's dpi, the way it draws its own sheets.
//
// THE PAPER is the job's (drawing.specs.paper): 'letter' is 11 x 8.5
// landscape, the office spec page. 'ledger' is 17 x 11 like the drawing
// sheets, and on it the SAME letter page is printed blown up (jb, 15 Dec
// 2026, picked over five columns at letter type): same columns, same page
// breaks, the type larger. The letter page is wider for its height than a
// ledger sheet, so it fills the 11" height (x 1.29) and sits centred, the
// blank either side of it.
//
// Needs spec-master.js and spec-pages.js; electric-symbols.js for the 16-B
// legend marks (blank without it); drawing-format.js for the normaliser.
if (!window.DraftSpecSheets) {
(() => {
  const PX_PER_IN = 96;
  // The page as laid out: always the letter sheet. 695 is its column height.
  const SHEET = Object.freeze({ wIn: 11, hIn: 8.5, cols: 3, colH: 695 });
  const PAPERS = Object.freeze({
    letter: Object.freeze({ key: 'letter', label: '8.5 \u00d7 11', wIn: 11, hIn: 8.5 }),
    ledger: Object.freeze({ key: 'ledger', label: '11 \u00d7 17', wIn: 17, hIn: 11 }),
  });
  const paperOf = specs => PAPERS[specs?.paper] || PAPERS.letter;
  // How the letter sheet lands on a paper: its scale and the inches of blank
  // to its left and above it.
  const placement = paper => {
    const scale = Math.min(paper.wIn / SHEET.wIn, paper.hIn / SHEET.hIn);
    return { scale, leftIn: (paper.wIn - SHEET.wIn * scale) / 2, topIn: (paper.hIn - SHEET.hIn * scale) / 2 };
  };
  const geometry = () => ({ w: SHEET.wIn * PX_PER_IN, h: SHEET.hIn * PX_PER_IN, cols: SHEET.cols, colH: SHEET.colH });

  // ── The look of the paper ─────────────────────────────────────────────
  // Scoped under .spec-sheets so a page with sheets of its own (LAYOUT) is
  // not restyled by it. The paper's size rides on custom properties set by
  // applyPaper, so one rule serves both sizes.
  const CSS = `
    .spec-sheets .sheet, .spec-sheets.sheet-measure { position:relative; box-sizing:border-box;
      width:var(--spec-w, 1056px); height:var(--spec-h, 816px); background:#fff;
      /* AND ITS OWN INK. Paper is dark ink on white on all four skins,
         because it is a drawing of a printed page -- the body's colour is a
         role that goes near-white on a night skin. */
      color:#1d1f20; border:1px solid rgba(29,31,32,.2); box-shadow:0 1px 3px rgba(0,0,0,.08); padding:36px 36px 30px; transform-origin:top center; }
    .spec-sheets.for-print .sheet { border:0; box-shadow:none; }
    .spec-sheets .sheet-head { display:flex; align-items:baseline; gap:10px; border-bottom:1.5px solid #1d1f20; padding-bottom:5px; margin-bottom:9px; }
    .spec-sheets .sheet-head .title { font-family:'Barlow Condensed',system-ui,sans-serif; font-size:16px; font-weight:600; letter-spacing:.08em; text-transform:uppercase; }
    .spec-sheets .sheet-head .job { margin-left:auto; font-family:'Barlow Condensed',system-ui,sans-serif; font-size:11px; letter-spacing:.06em; text-transform:uppercase; color:rgba(29,31,32,.6); }
    .spec-sheets .sheet-cols { display:grid; grid-template-columns:repeat(var(--spec-cols, 3), minmax(0, 1fr)); gap:18px; height:var(--spec-col-h, 695px); }
    .spec-sheets.sheet-measure .sheet-cols { height:auto; }
    .spec-sheets .sheet-col { overflow:hidden; }
    .spec-sheets .sheet-foot { position:absolute; left:36px; right:36px; bottom:11px; display:flex; font-family:'Barlow Condensed',system-ui,sans-serif; font-size:9px; letter-spacing:.06em; text-transform:uppercase; color:rgba(29,31,32,.5); }
    .spec-sheets .sheet-foot .no { margin-left:auto; }
    /* Spec type. Small, tight, upper -- the way a spec column is set. */
    .spec-sheets .spec-item { font-family:'Barlow Condensed',system-ui,sans-serif; font-size:9.5px; line-height:1.32; letter-spacing:.01em; }
    .spec-sheets .spec-head { font-size:10.5px; font-weight:700; letter-spacing:.05em; text-transform:uppercase; padding-top:6px; }
    .spec-sheets .spec-head:first-child { padding-top:0; }
    .spec-sheets .spec-div { font-size:11px; font-weight:700; letter-spacing:.07em; text-transform:uppercase; border-bottom:1px solid #1d1f20; padding:7px 0 2px; margin-bottom:2px; }
    .spec-sheets .spec-div:first-child { padding-top:0; }
    .spec-sheets .spec-line { white-space:pre-wrap; }
    .spec-sheets .spec-row { display:grid; grid-template-columns:78px minmax(0,1fr); gap:5px; }
    .spec-sheets .spec-row.legend { grid-template-columns:34px minmax(0,1fr); align-items:center; }
    .spec-sheets .spec-row .cell-a { font-weight:600; }
    .spec-sheets .spec-row canvas { display:block; }
    .spec-sheets .spec-blank { color:rgba(29,31,32,.35); }
    .spec-sheets .spec-row.legend .spec-blank { min-height:18px; }
  `;
  const ensureStyle = (doc = document) => {
    if (doc.querySelector('style[data-spec-sheets-style]')) return;
    const style = doc.createElement('style');
    style.dataset.specSheetsStyle = '';
    style.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(style);
  };
  const applyPaper = node => {
    const g = geometry();
    node.style.setProperty('--spec-w', `${g.w}px`);
    node.style.setProperty('--spec-h', `${g.h}px`);
    node.style.setProperty('--spec-cols', String(g.cols));
    node.style.setProperty('--spec-col-h', `${g.colH}px`);
  };

  // MEASURE AFTER THE TYPE ARRIVES (PR #1605): fonts.ready only waits on
  // faces already being fetched, and nothing has asked for the paper's
  // 400-weight Barlow Condensed before the sheets exist -- so ask by name.
  const waitForType = async (doc = document) => {
    try {
      await Promise.all([
        '400 9.5px "Barlow Condensed"', '600 9.5px "Barlow Condensed"',
        '700 10.5px "Barlow Condensed"', '700 11px "Barlow Condensed"',
        '600 16px "Barlow Condensed"',
      ].map(face => doc.fonts.load(face)));
    } catch {}
    try { await doc.fonts.ready; } catch {}
  };

  // ── Master + this job's differences = the sections that print ─────────
  const resolved = specs => {
    const master = window.DraftSpecMaster;
    const overrides = Array.isArray(specs?.sections) ? specs.sections : [];
    const overrideFor = id => overrides.find(section => section.id === id) || null;
    const out = master.sections().map(section => {
      const over = overrideFor(section.id);
      return {
        ...section,
        off: !!over?.off,
        body: over && typeof over.body === 'string' ? over.body : section.body,
        edited: !!(over && typeof over.body === 'string'),
        added: false,
      };
    });
    overrides.filter(section => section.added).forEach(section => {
      out.push({
        id: section.id,
        div: section.div,
        divTitle: master.divisionTitle(section.div) || `DIVISION ${section.div}`,
        title: section.title,
        kind: section.kind,
        body: section.body,
        verify: false,
        note: null,
        off: false,
        edited: false,
        added: true,
      });
    });
    // Division order, then the drafter's own numbering inside it.
    return out.sort((a, b) => a.div - b.div || a.id.localeCompare(b.id, 'en', { numeric: true }));
  };

  // ── Each section as column-width elements ─────────────────────────────
  // One element per line, because a line is the smallest thing a column
  // break may land between. The section heading is keepWithNext.
  const makeEl = doc => (cls, text) => {
    const node = doc.createElement('div');
    node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };

  // Each legend line names a symbol; the mark beside it is the electric
  // painter's own (the one the ELECTRIC plan draws), so the spec and the
  // plan always show the same thing. The four jacks are left blank (jb, 11
  // Dec 2026: "we don't need the first 4 can skip those"), and a name the
  // painter does not know prints blank rather than as a stand-in.
  const LEGEND_KINDS = {
    'outlet-220': 'stove-outlet',
    'outlet-110': 'outlet',
    switch: 'switch',
    'vent-fan-light': 'fan-light',
    'vent-fan': 'vent-fan',
    undercabinet: 'undercab',
    recessed: 'pot',
    'wall-light': 'wall-light',
    'ceiling-light': 'light',
    'switch-wire': 'wire',
  };
  const LEGEND_SKIP = new Set(['tel-cable-lan', 'tel', 'cable', 'lan', 'jack']);
  // The cell is 32 x 18 on the page; the canvas behind it is drawn at four
  // times that so the marks stay crisp when the page is zoomed or printed.
  const CELL_W = 32, CELL_H = 18, CELL_RES = 4, CELL_FT_PX = 13;
  // A list reads one mark at a time, so the very small ones (the $ and the
  // undercabinet light) are drawn larger than true scale and the two fan
  // boxes a little smaller, to sit evenly down the column.
  const CELL_SCALE = { switch: 2, undercab: 1.6, 'fan-light': 0.85, 'vent-fan': 0.85 };
  const legendCell = (doc, el, name) => {
    const symbols = window.DraftElectricSymbols;
    const kind = LEGEND_SKIP.has(name) ? null
      : LEGEND_KINDS[name] || (symbols && symbols.KINDS[name] ? name : null);
    if (!kind || !symbols || !symbols.drawLegendMark) return el('spec-blank', '');
    const canvas = doc.createElement('canvas');
    canvas.width = CELL_W * CELL_RES; canvas.height = CELL_H * CELL_RES;
    canvas.style.width = `${CELL_W}px`; canvas.style.height = `${CELL_H}px`;
    canvas.dataset.symbol = kind;
    const ctx = canvas.getContext('2d');
    ctx.scale(CELL_RES, CELL_RES);
    symbols.drawLegendMark(ctx, kind, 12, CELL_H / 2, CELL_FT_PX * (CELL_SCALE[kind] || 1), { weight: 1 });
    return canvas;
  };

  const itemsFor = (doc, el, section) => {
    const master = window.DraftSpecMaster;
    const items = [];
    items.push({ key: `${section.id}::head`, node: el('spec-item spec-head', `${section.id}  ${section.title}`), keepWithNext: true, id: section.id });
    if (section.kind === 'notes') {
      String(section.body || '').split('\n').forEach((line, index) => {
        items.push({ key: `${section.id}::${index}`, node: el('spec-item spec-line', line || ' '), keepWithNext: false, id: section.id });
      });
      return items;
    }
    master.rows(section.body).forEach((cells, index) => {
      const row = el(`spec-item spec-row${section.kind === 'legend' ? ' legend' : ''}`);
      if (section.kind === 'legend') {
        row.appendChild(legendCell(doc, el, cells[0]));
        row.appendChild(el('cell-b', cells[1] || cells[0]));
      } else if (cells.length > 1) {
        row.appendChild(el('cell-a', cells[0]));
        row.appendChild(el('cell-b', cells.slice(1).join(' ')));
      } else {
        const only = el('cell-b', cells[0]);
        only.style.gridColumn = '1 / -1';
        row.appendChild(only);
      }
      items.push({ key: `${section.id}::${index}`, node: row, keepWithNext: false, id: section.id });
    });
    return items;
  };

  // The whole document as flowable items, division rules included.
  const buildItems = (specs, doc = document) => {
    const el = makeEl(doc);
    const items = [];
    let lastDiv = null;
    resolved(specs).filter(section => !section.off).forEach(section => {
      if (section.div !== lastDiv) {
        lastDiv = section.div;
        items.push({ key: `div::${section.div}`, node: el('spec-item spec-div', `${section.div}. ${section.divTitle}`), keepWithNext: true, id: null });
      }
      itemsFor(doc, el, section).forEach(item => items.push(item));
    });
    return items;
  };

  // ── Flow and paint ────────────────────────────────────────────────────
  // host: where the sheets go (it should carry .spec-sheets, or sit in one).
  // measureCol: a .sheet-col inside a .spec-sheets.sheet-measure box, the
  // same width as a real column -- the only honest height is the one the
  // browser gives the real nodes at the real width.
  // mark(item, node): lets SPECS tag the nodes it makes clickable.
  // Returns the number of pages.
  const layout = ({ host, measureCol, specs, jobLine, zoom = 1, mark = null, doc = document }) => {
    const el = makeEl(doc);
    const g = geometry();
    const measureBox = measureCol.closest('.sheet-measure');
    if (measureBox) applyPaper(measureBox);
    applyPaper(host);
    const items = buildItems(specs, doc);
    measureCol.textContent = '';
    items.forEach(item => measureCol.appendChild(item.node));
    // Margins count: a division rule carries 2px under its line, and a
    // height read off the box alone leaves that out of every rule.
    const outer = node => {
      const style = getComputedStyle(node);
      return node.getBoundingClientRect().height
        + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
    };
    const measured = items.map(item => ({ key: item.key, h: outer(item.node), keepWithNext: item.keepWithNext }));
    const pages = window.DraftSpecPages.flow(measured, g.colH, g.cols);
    const byKey = new Map(items.map(item => [item.key, item]));

    host.textContent = '';
    pages.forEach((page, pageIndex) => {
      const sheet = el('sheet');
      sheet.dataset.sheet = String(pageIndex + 1);
      if (zoom !== 1) {
        sheet.style.transform = `scale(${zoom})`;
        sheet.style.marginBottom = `${(zoom - 1) * g.h}px`;
      }
      const head = el('sheet-head');
      head.appendChild(el('title', pageIndex === 0 ? 'Specifications' : 'Specifications (cont.)'));
      head.appendChild(el('job', jobLine));
      sheet.appendChild(head);
      const cols = el('sheet-cols');
      page.forEach(column => {
        const col = el('sheet-col');
        column.forEach(key => {
          const item = byKey.get(key);
          if (!item) return;
          if (mark) mark(item, item.node);
          col.appendChild(item.node);
        });
        cols.appendChild(col);
      });
      sheet.appendChild(cols);
      const foot = el('sheet-foot');
      foot.appendChild(el('who', 'Office master specification'));
      foot.appendChild(el('no', `Page ${pageIndex + 1} of ${pages.length}`));
      sheet.appendChild(foot);
      host.appendChild(sheet);
    });
    measureCol.textContent = '';
    return pages.length;
  };

  const jobLineOf = drawing => {
    const format = window.DraftDrawingFormat;
    const info = format?.projectInfo ? format.projectInfo(drawing?.projectInfo) : (drawing?.projectInfo || {});
    return [info.name, info.address].filter(Boolean).join('  \u00b7  ') || 'Untitled project';
  };
  const specsOf = drawing => {
    const format = window.DraftDrawingFormat;
    return format?.specs ? format.specs(drawing?.specs) : (drawing?.specs || { sections: [] });
  };

  // ── A laid-out sheet onto a canvas ────────────────────────────────────
  // The sheet is HTML; a print package is canvases. So the sheet is read
  // back off the page as it lies -- every word where the browser set it,
  // every rule, every legend mark -- and drawn again at the printer's dpi.
  // Word by word rather than line by line so the canvas never re-spaces a
  // line the browser already set: what prints is what SPECS shows.
  // `vector` paints onto pdf-canvas.js's stand-in, for a VECTOR PDF: the
  // same words in the same places, kept as text.
  // TEXT: BARLOW (plan-font.js) is not followed here: the words were set
  // in the sheet's own Barlow Condensed, so they are lettered in it too.
  const paintSheet = (sheet, paper, dpi = 300, options = {}) => {
    const F = window.DraftPlanFont;
    return F?.asLaidOut ? F.asLaidOut(() => paintSheetNow(sheet, paper, dpi, options)) : paintSheetNow(sheet, paper, dpi, options);
  };
  const paintSheetNow = (sheet, paper, dpi, { vector = false, grey = false } = {}) => {
    const doc = sheet.ownerDocument;
    const V = vector ? window.DraftPdfCanvas : null;
    const canvas = V ? V.create(paper.wIn * dpi, paper.hIn * dpi, { grey }) : doc.createElement('canvas');
    canvas.width = Math.round(paper.wIn * dpi);
    canvas.height = Math.round(paper.hIn * dpi);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const box = sheet.getBoundingClientRect();
    const z = box.width / sheet.offsetWidth || 1;
    const at = placement(paper);
    const k = (dpi / PX_PER_IN) * at.scale;
    ctx.setTransform(k / z, 0, 0, k / z, at.leftIn * dpi - box.left * k / z, at.topIn * dpi - box.top * k / z);
    const clipOf = node => {
      const col = node.closest('.sheet-col');
      return col ? col.getBoundingClientRect() : box;
    };

    // Rules: the head's underline and the division rules.
    sheet.querySelectorAll('*').forEach(node => {
      const style = getComputedStyle(node);
      const r = node.getBoundingClientRect();
      [['Top', 0], ['Bottom', 1]].forEach(([side, at]) => {
        const width = parseFloat(style[`border${side}Width`]) || 0;
        if (!width || style[`border${side}Style`] === 'none') return;
        ctx.fillStyle = style[`border${side}Color`];
        ctx.fillRect(r.left, at ? r.bottom - width * z : r.top, r.width, width * z);
      });
      if (node.tagName === 'CANVAS') {
        const clip = clipOf(node);
        if (r.top >= clip.bottom) return;
        ctx.drawImage(node, r.left, r.top, r.width, r.height);
      }
    });

    // Words.
    const range = doc.createRange();
    const walker = doc.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
    const metrics = new Map();
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const parent = text.parentElement;
      if (!parent || !text.data.trim()) continue;
      const style = getComputedStyle(parent);
      if (style.display === 'none') continue;   // (the off-screen host is visibility:hidden on purpose)
      const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      ctx.font = font;
      if ('letterSpacing' in ctx) ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
      ctx.fillStyle = style.color;
      ctx.textBaseline = 'alphabetic';
      if (!metrics.has(font)) {
        const m = ctx.measureText('Hg');
        metrics.set(font, m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent);
      }
      const ascent = metrics.get(font);
      const upper = style.textTransform === 'uppercase';
      const clip = clipOf(parent);
      const words = /\S+/g;
      for (let match = words.exec(text.data); match; match = words.exec(text.data)) {
        range.setStart(text, match.index);
        range.setEnd(text, match.index + match[0].length);
        const rects = range.getClientRects();
        if (!rects.length) continue;
        // A word the column broke in two (a run with no spaces) is drawn a
        // letter at a time, each where it was set.
        const pieces = rects.length === 1
          ? [[match[0], rects[0]]]
          : [...match[0]].map((ch, i) => {
            range.setStart(text, match.index + i);
            range.setEnd(text, match.index + i + 1);
            return [ch, range.getBoundingClientRect()];
          });
        pieces.forEach(([word, r]) => {
          if (r.top >= clip.bottom - 0.5) return;   // under a column's foot: not on the paper
          // The text rect is the font's box; the baseline sits its ascent down.
          ctx.save();
          ctx.translate(r.left, r.top);
          ctx.scale(z, z);
          ctx.fillText(upper ? word.toUpperCase() : word, 0, ascent);
          ctx.restore();
        });
      }
    }
    return canvas;
  };

  // ── The sheets for a print package ────────────────────────────────────
  // Laid out off screen in this document, at true size, painted, and
  // cleared away. Returns [{ canvas, widthIn, heightIn }] in page order.
  const OFFSCREEN = 'position:absolute;left:-30000px;top:0;visibility:hidden;pointer-events:none;';
  const withSheets = async (drawing, fn, doc = document) => {
    ensureStyle(doc);
    await waitForType(doc);
    const specs = specsOf(drawing);
    const paper = paperOf(specs);
    const wrap = doc.createElement('div');
    wrap.dataset.specSheetsOffscreen = '';
    wrap.style.cssText = OFFSCREEN;
    const host = doc.createElement('div');
    host.className = 'spec-sheets for-print';
    const measure = doc.createElement('div');
    measure.className = 'spec-sheets sheet-measure';
    measure.innerHTML = '<div class="sheet-cols"><div class="sheet-col"></div></div>';
    wrap.append(host, measure);
    doc.body.appendChild(wrap);
    try {
      const count = layout({ host, measureCol: measure.querySelector('.sheet-col'), specs, jobLine: jobLineOf(drawing), doc });
      return await fn({ host, paper, count });
    } finally {
      wrap.remove();
    }
  };
  const countPages = drawing => withSheets(drawing, ({ paper, count }) => ({ paper, count }));
  const renderForPrint = ({ drawing, dpi = 300, vector = false, grey = false }) => withSheets(drawing, ({ host, paper }) =>
    [...host.querySelectorAll('.sheet')].map(sheet => ({
      canvas: paintSheet(sheet, paper, dpi, { vector, grey }), widthIn: paper.wIn, heightIn: paper.hIn,
    })));

  window.DraftSpecSheets = Object.freeze({
    PAPERS, SHEET, PX_PER_IN, paperOf, placement, geometry, ensureStyle, applyPaper, waitForType,
    resolved, buildItems, layout, paintSheet, countPages, renderForPrint,
  });
  ensureStyle(document);
})();
}
