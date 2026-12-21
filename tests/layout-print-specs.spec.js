// THE SPECS AT THE BACK OF THE SET.
//
// jb, 15 Dec 2026: "make it so i can add the specs at the end of the
// construcion layouts as they are shown in specs area, and allow the 8x5x11
// or 11x17". The print card's + SPECIFICATIONS tick adds the SPECS page's
// own sheets after the last drawing sheet, on the paper picked on SPECS:
// 8.5 x 11 landscape, or 11 x 17 with the letter page blown up to fill its
// height (his pick on the decision card). These pin: the tick is off until
// ticked and kept once ticked; the spec pages come LAST, at the right paper,
// with ink on them (the words, not just the rules); a print window holding
// two papers names the second one; and SPECS's paper pick saves with the job.
const { test, expect } = require('@playwright/test');

const BUCKET = 'model-drawing';
const point = (x, z) => ({ x, y: 0, z });
function drawing(specs) {
  const wall = (id, sx, sz, ex, ez) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId: 3, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8.09, refLine: 'left',
  });
  return {
    version: 1,
    levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 3, name: 'MAIN FL', elev: 0 }],
    walls: [wall(1, 0, 0, 36, 0), wall(2, 36, 0, 36, 26), wall(3, 36, 26, 0, 26), wall(4, 0, 26, 0, 0)],
    projectInfo: { name: 'TIMBERHOUSE' },
    ...(specs ? { specs } : {}),
    layout: { auto: true },
  };
}
async function openLayout(page, saved) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.evaluate(async ({ bucket, saved }) => {
    const file = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(file, bucket);
  }, { bucket: BUCKET, saved });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.waitForFunction(() => Number(document.body.dataset.layoutSaveSeq || 0) > 0
    && document.body.dataset.layoutSaveDirty !== '1');
  await page.evaluate(() => localStorage.setItem('draft-bone-wallet',
    JSON.stringify({ balance: 20, lastDripAt: Date.now(), createdAt: Date.now() })));
}
// Each page of the next print: size, and ink in its middle 60% (the spec
// words) counted small.
async function capturePrints(page) {
  await page.evaluate(() => {
    window.__captured = null;
    window.__draftPrintCapture = ({ doc, sheets, done }) => {
      const pages = [...doc.images].map(img => {
        const c = document.createElement('canvas');
        c.width = 340; c.height = 220;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0, c.width, c.height);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let ink = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] < 250) ink += 1;
        // Is the left tenth of the page blank (the ledger's side margin)?
        const side = g.getImageData(0, 0, 30, 220).data;
        let sideInk = 0;
        for (let i = 0; i < side.length; i += 4) if (side[i] < 200) sideInk += 1;
        return { w: img.naturalWidth, h: img.naturalHeight, ink, sideInk, specs: img.hasAttribute('data-specs-page'), cls: img.className };
      });
      window.__captured = { sheets, pages, css: doc.querySelector('style').textContent };
      done();
    };
  });
}

test('+ SPECIFICATIONS adds the spec sheets after the last drawing sheet, 8.5 x 11 landscape', async ({ page }) => {
  await openLayout(page, drawing());
  await capturePrints(page);
  await page.locator('#bone').click();
  const tick = page.locator('[data-print-specs]');
  await expect(tick, 'off until asked for').not.toBeChecked();
  const n = await page.locator('[data-print-sheet]').count();
  await expect(page.locator('[data-print-go]')).toHaveText(`PRINT ${n} SHEETS`);
  await tick.check();
  await expect(page.locator('[data-print-go]')).toHaveText(`PRINT ${n} SHEETS + SPECS`);
  await expect(page.locator('[data-print-specs-note]')).toContainText(/\d+ PAGES · 8\.5 × 11/);
  const specCount = Number((await page.locator('[data-print-specs-note]').textContent()).match(/\d+/)[0]);
  expect(specCount).toBeGreaterThan(1);

  await page.locator('[data-print-go]').click();
  await page.waitForFunction(() => window.__captured, null, { timeout: 60000 });
  const got = await page.evaluate(() => window.__captured);
  expect(got.pages).toHaveLength(n + specCount);
  got.pages.forEach((p, i) => {
    if (i < n) {
      expect(p.specs, `page ${i + 1} is a drawing sheet`).toBe(false);
      expect([p.w, p.h]).toEqual([5100, 3300]);
    } else {
      expect(p.specs, `page ${i + 1} is a spec sheet`).toBe(true);
      expect([p.w, p.h], 'letter landscape at 300 dpi').toEqual([3300, 2550]);
      expect(p.cls, 'on a named page of its own size').toBe('other');
      expect(p.ink, 'the words are printed, not only the rules').toBeGreaterThan(1500);
    }
  });
  expect(got.css).toContain('@page{size:17in 11in;margin:0}');
  expect(got.css).toContain('@page other{size:11in 8.5in;margin:0}');

  // The tick is kept for the next package.
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.locator('#bone').click();
  await expect(page.locator('[data-print-specs]')).toBeChecked();
});

test('specs set to 11 x 17 on SPECS print as the letter page blown up, centred, in SAVE PDF', async ({ page }) => {
  await openLayout(page, drawing({ sections: [], paper: 'ledger' }));
  await page.evaluate(() => {
    window.__pdf = null;
    window.__draftPdfCapture = async ({ blob, name, sheets, specs }) => {
      const text = new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
      const boxes = [...text.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map(m => [Number(m[1]), Number(m[2])]);
      window.__pdf = { name, sheets, specs, boxes };
    };
  });
  await page.locator('#bone').click();
  await page.locator('[data-print-specs]').check();
  await expect(page.locator('[data-print-specs-note]')).toContainText('11 × 17');
  // Only the specs: every drawing sheet off.
  await page.locator('[data-print-none]').click();
  await expect(page.locator('[data-print-go]')).toHaveText('PRINT 0 SHEETS + SPECS');
  await expect(page.locator('[data-print-pdf]')).toBeEnabled();
  await page.locator('[data-print-pdf]').click();
  await page.waitForFunction(() => window.__pdf, null, { timeout: 60000 });
  const pdf = await page.evaluate(() => window.__pdf);
  expect(pdf.sheets).toEqual([]);
  expect(pdf.specs).toBeGreaterThan(1);
  expect(pdf.name, 'VECTOR is the default, marked NF').toMatch(/ specs NF\.pdf$/);
  expect(pdf.boxes).toHaveLength(pdf.specs);
  pdf.boxes.forEach(box => expect(box, '17 x 11 in points').toEqual([1224, 792]));

  // Painted: the letter page fills the 11" height and leaves the sides blank.
  const sides = await page.evaluate(async () => {
    const [first] = await window.DraftSpecSheets.renderForPrint({ drawing: { specs: { sections: [], paper: 'ledger' } }, dpi: 40 });
    const g = first.canvas.getContext('2d');
    const ink = (x, w) => {
      const d = g.getImageData(x, 0, w, first.canvas.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 200) n += 1;
      return n;
    };
    return { w: first.canvas.width, h: first.canvas.height, left: ink(0, 50), middle: ink(300, 80) };
  });
  expect([sides.w, sides.h]).toEqual([680, 440]);
  expect(sides.left, 'blank down the left side').toBe(0);
  expect(sides.middle).toBeGreaterThan(100);
});

test('SPECS: the paper pick saves with the job and sets the printed page', async ({ page }) => {
  await page.goto('/SPECS.html');
  await expect(page.locator('body')).toHaveAttribute('data-specs-ready', '1');
  await expect(page.locator('[data-spec-paper="letter"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.locator('style[data-spec-page]').evaluate(n => n.textContent)).toMatch(/size:letter landscape/);
  await page.locator('[data-spec-paper="ledger"]').click();
  await expect(page.locator('#status')).toContainText('11 × 17');
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-specs-ready', '1');
  await expect(page.locator('[data-spec-paper="ledger"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.locator('style[data-spec-page]').evaluate(n => n.textContent)).toMatch(/size:ledger landscape/);
  // Still the same three-column letter page on screen: blown up only on paper.
  await expect(page.locator('.sheet').first().locator('.sheet-col')).toHaveCount(3);
  await page.emulateMedia({ media: 'print' });
  const box = await page.evaluate(() => {
    const r = document.querySelector('.sheet').getBoundingClientRect();
    return Math.round(r.height);
  });
  expect(box, 'the 8.5" sheet fills 11" printed').toBe(1056);
  // And an edit to a section keeps the paper.
  await page.emulateMedia({ media: 'screen' });
  await page.locator('[data-toc-row="2-A"]').click();
  await page.locator('[data-section-body]').fill('DIG IT.');
  await page.locator('[data-save-body]').click();
  await expect(page.locator('#status')).toContainText('saved with the drawing');
  const saved = await page.evaluate(async () => JSON.parse(await (await window.SharedFileStore.loadSharedFile('model-drawing')).text()).specs);
  expect(saved.paper).toBe('ledger');
});

// jb, 21 Dec 2026: with TEXT: BARLOW picked, the spec pages in a SAVE PDF
// came out with their words run into each other. The sheets are set in
// Barlow Condensed (HTML) and read back word by word onto the canvas, where
// plan-font.js's setter lettered them in wider Barlow. The spec pages keep
// the face they were set in, in both PDF kinds; the plan's pick still holds
// after.
test('TEXT: BARLOW does not re-letter the spec pages (words set in Barlow Condensed stay in it)', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const out = await page.evaluate(async () => {
    window.DraftPlanFont.use({ textStyle: 'barlow' });
    const pages = await window.DraftSpecSheets.renderForPrint({ drawing: { specs: { sections: [] } }, dpi: 72, vector: true });
    const keys = new Set();
    pages.forEach(p => p.canvas.pdfVector._fonts.forEach(k => keys.add(k)));
    // A FLAT page: one word painted where the sheet set it, letter for letter.
    const probe = document.createElement('canvas').getContext('2d');
    let flatFont = '';
    window.DraftPlanFont.asLaidOut(() => { probe.font = '400 9.5px "Barlow Condensed", sans-serif'; flatFont = probe.font; });
    return { keys: [...keys], flatFont, after: window.DraftPlanFont.current() };
  });
  expect(out.keys.length).toBeGreaterThan(0);
  expect(out.keys.every(k => k.startsWith('barlow-condensed-')), out.keys.join(', ')).toBe(true);
  expect(out.flatFont).toMatch(/Barlow Condensed/);
  expect(out.after, 'the drawing\'s own pick is put back').toBe('barlow');
});
