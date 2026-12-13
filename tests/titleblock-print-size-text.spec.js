// THE TITLEBLOCK'S LETTERING AT PRINT SIZE (jb, 13 Dec 2026: "the TB text
// changes size, can you lock it at print size"). Zoomed out on the 11x17
// SITE PLAN, PROJECT NO. / REVISION / DATE / SCALE / DRAFT BY / CHECKED BY
// held a 6 px screen floor while their cells shrank under them, and spilled
// out of the strip over the drawing. Every titleblock word is now its print
// size times the sheet's zoom: on every paper, both ways up, strip or band.
// Print (zoom = 72 px per inch, inkScale 1) is exactly what it was.
const { test, expect } = require('@playwright/test');

async function openLayout(page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
}

const INFO = {
  projectName: 'TIMBERLINE DEVELOPMENTS', pageTitle: 'SITE PLAN',
  address: '119 BATTERSBY AVE S', owner: 'J. OWNER', projectNumber: '2026-014',
  revision: 'A', date: '2026-12-13', scale: '1" = 10\'', drafterName: 'JB',
  drafterPhone: '555-0100', checkedBy: 'M. QUEST', sheet: '1', northArrow: true,
};

test('every titleblock word is its print size times the zoom, on every frame', async ({ page }) => {
  await openLayout(page);
  const out = await page.evaluate(info => {
    const T = window.DraftTitleblock;
    const cv = document.createElement('canvas');
    cv.width = 4000; cv.height = 4000;
    const ctx = cv.getContext('2d');
    // One draw, every word it letters with its px size and its ink width.
    const letter = (style, box, ink) => {
      const words = [];
      const was = ctx.fillText;
      ctx.fillText = function (text, ...rest) {
        const px = parseFloat(/([\d.]+)px/.exec(this.font)[1]);
        words.push({ text: String(text), px, w: this.measureText(text).width });
        return was.call(this, text, ...rest);
      };
      try { T.draw(ctx, box, style, { ...info, inkScale: ink }, null); } finally { delete ctx.fillText; }
      return words;
    };
    const bad = [];
    let frames = 0;
    for (const fr of T.FRAMES) {
      const { pw, ph } = T.paperOnSheet(fr.paper, fr.orientation);
      // A plain wordmark (not logo-only) so the company text is lettered too.
      const style = { ...T.compose(fr.id, T.MARKS[0].id, []), logoOnly: false };
      const boxAt = z => (style.placement === 'right'
        ? { x: 10, y: 10, w: style.stripWIn * z, h: (ph - 1) * z }
        : { x: 10, y: 10, w: (pw - 1) * z, h: style.bandHIn * z });
      const print = letter(style, boxAt(72), 1);
      for (const z of [12, 30, 150]) {
        const k = z / 72;
        const desk = letter(style, boxAt(z), k);
        if (desk.length !== print.length) { bad.push(`${fr.id} z${z}: ${desk.length} words vs ${print.length}`); continue; }
        desk.forEach((d, i) => {
          const p = print[i];
          if (d.text !== p.text || Math.abs(d.px - p.px * k) > p.px * k * 0.001) {
            bad.push(`${fr.id} z${z} "${d.text}": ${d.px.toFixed(3)}px, print ${p.px}px x ${k.toFixed(3)}`);
          }
        });
        // The record rows stay inside the strip at the smallest zoom.
        if (style.placement === 'right' && z === 12) {
          const box = boxAt(z);
          desk.filter(d => /^(PROJECT NO\.|REVISION|DATE|SCALE|DRAFT BY|CHECKED BY)$/.test(d.text))
            .forEach(d => { if (d.w > box.w) bad.push(`${fr.id} "${d.text}" ${d.w.toFixed(1)} wider than strip ${box.w.toFixed(1)}`); });
        }
      }
      frames++;
    }
    return { bad, frames };
  }, INFO);
  expect(out.frames).toBeGreaterThan(50);
  expect(out.bad).toEqual([]);
});

test('the LAYOUT desk letters the titleblock at zoom / 72, print at 1', async ({ page }) => {
  await openLayout(page);
  const out = await page.evaluate(() => {
    const L = window.__layoutPage;
    const cv = document.createElement('canvas');
    cv.width = 2000; cv.height = 1400;
    const ctx = cv.getContext('2d');
    const sizeOf = (zoom, print) => {
      let px = null;
      const was = ctx.fillText;
      ctx.fillText = function (text, ...rest) {
        if (text === 'CHECKED BY' && px == null) px = parseFloat(/([\d.]+)px/.exec(this.font)[1]);
        return was.call(this, text, ...rest);
      };
      try {
        L._paintSheet(ctx, cv, { zoom, panX: 0, panY: 0 }, L.state.activeSheet, print ? { print: true } : {});
      } finally { delete ctx.fillText; }
      return px;
    };
    return { print: sizeOf(72, true), small: sizeOf(18, false), big: sizeOf(144, false) };
  });
  expect(out.print).toBeGreaterThan(6);
  expect(out.small).toBeCloseTo(out.print * 18 / 72, 3);
  expect(out.big).toBeCloseTo(out.print * 2, 3);
});
