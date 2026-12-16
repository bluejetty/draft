// SAVE PDF AS VECTOR (jb, 16 Dec 2026: "maybe during roughdrafter saving
// process there can be an option to save PDF as vector, or save PDF as
// flattened").
//
// pdf-canvas.js is a stand-in 2D context: the sheet painter draws onto it
// exactly as it draws onto the 300 dpi canvas, and it keeps the drawing as
// PDF lines and real text instead of pixels. These check that the stand-in
// draws what a real canvas draws, that its text is text, that B&W stays
// grey, and that LAYOUT's print card offers the choice (VECTOR by default,
// jb: "those are better"), remembers it, and names the vector file the way
// jb marks his own (NF, not flattened).
const { test, expect } = require('@playwright/test');

const loadPdfJs = () => new Promise((resolve, reject) => {
  if (window.pdfjsLib) { resolve(); return; }
  const s = document.createElement('script'); s.src = './vendor/pdf-3.11.174.min.js';
  s.onload = () => {
    const lib = window.pdfjsLib || window['pdfjs-dist/build/pdf'];
    lib.GlobalWorkerOptions.workerSrc = './vendor/pdf-3.11.174.worker.min.js';
    resolve();
  };
  s.onerror = reject; document.head.appendChild(s);
});

test('the stand-in draws what a canvas draws, and its words are text', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1' && window.DraftPdfCanvas && window.DraftPdfWriter);
  const got = await page.evaluate(async loader => {
    await (0, eval)(`(${loader})`)();
    // One painting, sent to both: lines, a dashed line, arcs, a rounded box,
    // an even-odd fill with a hole, a clip, rotated and centred text, and a
    // Path2D hatch -- the kinds of thing a sheet is made of.
    const paint = ctx => {
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 1200, 900);
      ctx.save();
      ctx.scale(3, 3);
      ctx.strokeStyle = '#1d1f20'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(20, 20); ctx.lineTo(380, 20); ctx.lineTo(380, 280); ctx.stroke();
      ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(20, 40); ctx.lineTo(360, 40); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(80, 120, 40, 0, Math.PI * 1.5); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(200, 120, 50, 25, 0.4, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(260, 70, 100, 80, 12); ctx.stroke();
      ctx.fillStyle = '#7a7a7a';
      ctx.beginPath(); ctx.rect(30, 180, 120, 80); ctx.rect(60, 200, 40, 30); ctx.fill('evenodd');
      ctx.save();
      ctx.beginPath(); ctx.rect(180, 180, 100, 80); ctx.clip();
      const hatch = new Path2D();
      for (let x = 150; x < 320; x += 10) { hatch.moveTo(x, 170); hatch.lineTo(x + 100, 270); }
      ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke(hatch);
      ctx.restore();
      ctx.fillStyle = '#000';
      ctx.font = "600 18px 'Barlow Condensed', sans-serif";
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('MAIN FL PLAN', 330, 210);
      ctx.save(); ctx.translate(390, 200); ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.font = "400 12px 'Barlow Condensed', sans-serif";
      ctx.fillText('ELEVATIONS', 0, 0);
      ctx.restore();
      ctx.restore();
    };
    await document.fonts.load("600 18px 'Barlow Condensed'");
    await document.fonts.load("400 12px 'Barlow Condensed'");
    const real = document.createElement('canvas'); real.width = 1200; real.height = 900;
    paint(real.getContext('2d'));
    const vec = window.DraftPdfCanvas.create(1200, 900);
    window.DraftPdfCanvas.withPath2D(() => paint(vec.getContext('2d')));
    const blob = await window.DraftPdfWriter.write({ title: 't', pages: [{ canvas: vec, widthIn: 4, heightIn: 3 }] });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const lib = window.pdfjsLib;
    const doc = await lib.getDocument({ data: bytes.slice() }).promise;
    const pg = await doc.getPage(1);
    const text = (await pg.getTextContent()).items.map(i => i.str).join(' ');
    const viewport = pg.getViewport({ scale: 1200 / 288 });
    const out = document.createElement('canvas'); out.width = 1200; out.height = 900;
    await pg.render({ canvasContext: out.getContext('2d'), viewport }).promise;
    // Compared softened (2 px blocks), so anti-aliasing at an edge is not a
    // difference but a line in the wrong place, or missing, is.
    const soft = c => {
      const d = c.getContext('2d').getImageData(0, 0, 1200, 900).data;
      const g = new Float32Array(600 * 450);
      for (let y = 0; y < 900; y += 1) for (let x = 0; x < 1200; x += 1) g[(y >> 1) * 600 + (x >> 1)] += d[(y * 1200 + x) * 4] / 4;
      return g;
    };
    const a = soft(real), b = soft(out);
    let sum = 0, big = 0, ink = 0;
    for (let i = 0; i < a.length; i += 1) {
      const diff = Math.abs(a[i] - b[i]);
      sum += diff; if (diff > 128) big += 1; if (a[i] < 128) ink += 1;
    }
    const raw = new TextDecoder('latin1').decode(bytes);
    return {
      text, mean: sum / a.length, big, ink,
      images: (raw.match(/\/Subtype \/Image/g) || []).length,
      embedded: /\/FontFile2/.test(raw), size: bytes.length,
    };
  }, loadPdfJs.toString());
  expect(got.text).toContain('MAIN FL PLAN');
  expect(got.text).toContain('ELEVATIONS');
  expect(got.embedded, 'the app\'s own type travels with the file').toBe(true);
  expect(got.images, 'no pictures: it is all drawing').toBe(0);
  expect(got.ink, 'the painting has ink to compare').toBeGreaterThan(2000);
  expect(got.big, 'every mark lands where the canvas put it').toBeLessThan(got.ink * 0.03);
  expect(got.mean).toBeLessThan(3);
});

test('B&W: the stand-in writes no colour at all', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1' && window.DraftPdfCanvas);
  const ops = await page.evaluate(() => {
    const c = window.DraftPdfCanvas.create(400, 300, { grey: true });
    const g = c.getContext('2d');
    g.fillStyle = '#d00'; g.fillRect(10, 10, 50, 50);
    g.strokeStyle = 'rgb(0, 80, 200)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(100, 100); g.stroke();
    g.fillText('X', 5, 5);
    return c.pdfVector._out.map(p => (typeof p === 'string' ? p : p.pre)).join(' ');
  });
  expect(ops).not.toMatch(/\b(rg|RG)\b/);
  expect(ops).toMatch(/\bg\b/);
  expect(ops).toMatch(/\bG\b/);
});

// The print card, end to end, on a small house.
const BUCKET = 'model-drawing';
const point = (x, z) => ({ x, y: 0, z });
function houseDrawing() {
  const wall = (id, levelId, view, sx, sz, ex, ez, top) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId, view,
    wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6',
    baseHeight: 0, topHeight: top, refLine: 'left',
  });
  const ring = (idBase, levelId, view, top) => [
    wall(idBase + 1, levelId, view, 0, 0, 36, 0, top),
    wall(idBase + 2, levelId, view, 36, 0, 36, 26, top),
    wall(idBase + 3, levelId, view, 36, 26, 0, 26, top),
    wall(idBase + 4, levelId, view, 0, 26, 0, 0, top),
  ];
  return {
    version: 1,
    levels: [
      { id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
      { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -9 },
    ],
    walls: [...ring(0, 3, 'plan', 8.09), ...ring(10, 1, 'foundation', 8)],
    roofs: [{
      id: 1, levelId: 7, pitch: 4, overhang: 1.5,
      points: [{ x: -1.5, z: -1.5 }, { x: 37.5, z: -1.5 }, { x: 37.5, z: 27.5 }, { x: -1.5, z: 27.5 }],
      edges: ['eave', 'gable', 'eave', 'gable'],
    }],
    cuts: [], fenestrations: [],
    layout: { auto: true },
  };
}
async function openLayout(page) {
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
  }, { bucket: BUCKET, saved: houseDrawing() });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.waitForFunction(() => Number(document.body.dataset.layoutSaveSeq || 0) > 0
    && document.body.dataset.layoutSaveDirty !== '1');
  await page.evaluate(() => {
    localStorage.setItem('draft-bone-wallet', JSON.stringify({ balance: 50, lastDripAt: Date.now(), createdAt: Date.now() }));
    window.dispatchEvent(new CustomEvent('draft-bones-changed'));
    window.__draftPdfCapture = async ({ blob, name, sheets }) => {
      const buf = new Uint8Array(await blob.arrayBuffer());
      const text = new TextDecoder('latin1').decode(buf);
      window.__pdf = { name, sheets, size: buf.length, head: text.slice(0, 8), tail: text.slice(-6).trim(),
        pages: (text.match(/\/Type \/Page\b/g) || []).length,
        sheetImages: (text.match(/\/Width 5100/g) || []).length,
        fonts: (text.match(/\/FontFile2/g) || []).length };
    };
  });
}
const savePdf = async (page, kind) => {
  await page.evaluate(() => { window.__pdf = null; document.querySelectorAll('[data-backup-email]').forEach(e => e.remove()); });
  await page.locator('#bone').click();
  if (kind) await page.locator(`[data-print-pdfkind="${kind}"]`).click();
  await page.locator('[data-print-pdf]').click();
  await page.waitForFunction(() => window.__pdf, null, { timeout: 120000 });
  return page.evaluate(() => window.__pdf);
};

test('the print card: VECTOR by default, FLAT on asking, remembered, and VECTOR marked NF', async ({ page }) => {
  await openLayout(page);
  await page.locator('#bone').click();
  await expect(page.locator('[data-print-pdfkind="vector"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-print-pdfkind="flat"]')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#lay-print-close').click();

  const vector = await savePdf(page);
  expect(vector.head).toBe('%PDF-1.4');
  expect(vector.tail).toBe('%%EOF');
  expect(vector.sheetImages, 'VECTOR: no sheet is a picture').toBe(0);
  expect(vector.fonts, 'the type is embedded').toBeGreaterThan(0);
  expect(vector.name).toMatch(/ NF\.pdf$/);
  await expect(page.locator('[data-layout-status]')).toHaveText(/AS VECTOR PDF/);

  const flat = await savePdf(page, 'flat');
  expect(flat.pages).toBe(vector.pages);
  expect(flat.sheetImages, 'FLAT: one 300 dpi picture per sheet, as always').toBe(flat.pages);
  expect(flat.name).not.toMatch(/ NF\.pdf$/);
  expect(vector.size, 'a fraction of the flattened file').toBeLessThan(flat.size / 2);

  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.locator('#bone').click();
  await expect(page.locator('[data-print-pdfkind="flat"]'), 'the choice is kept').toHaveAttribute('aria-pressed', 'true');
});
