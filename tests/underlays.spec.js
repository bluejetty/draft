// INSERT PHOTO / PDF (#147): the top-bar INSERT button opens an
// inspect-before-convert card. Vector PDFs keep their original bytes (small,
// sharp, re-render at any zoom) with the paper scale read off the titleblock
// text; raster PDFs and photos convert once to a compressed project image.
// The result lands as a non-editable underlay drawn beneath the plan and
// survives a reload from the shared file store's `underlays` bucket.
//
// Moved off the old page (MODEL.dc.html), 28 Nov 2026: MODEL.html's PHOTO
// card runs the same pdf-scan.js. What is checked here is what the file is
// KEPT as; calibrating, a photo, moving and deleting are model-html-trace's.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

// Hand-built one-page PDFs: makePdf wires the object bodies into a valid
// xref so pdf.js parses them. The vector one carries text (with a titleblock
// scale note) and stroked paths; the raster one is a single image XObject.
function makePdf(objs) {
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 1; i < objs.length; i += 1) {
    offsets[i] = pdf.length;
    pdf += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i += 1) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'binary');
}

function vectorPdf() {
  const stream = 'BT /F1 14 Tf 72 700 Td (SCALE: 1/4\\" = 1\'-0\\") Tj ET\n'
    + '1 w 72 100 m 500 100 l S 72 120 m 500 120 l S 72 140 m 300 140 l S '
    + '100 200 m 100 600 l S 200 200 m 200 600 l S';
  return makePdf([
    null,
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]);
}

function rasterPdf() {
  const imgData = Buffer.alloc(3 * 4 * 4, 200).toString('binary');
  const stream = 'q 612 0 0 792 0 0 cm /Im1 Do Q';
  return makePdf([
    null,
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    `<< /Type /XObject /Subtype /Image /Width 4 /Height 4 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length ${imgData.length} >>\nstream\n${imgData}\nendstream`,
  ]);
}

// A scan wearing an OCR layer: one page-filling image plus INVISIBLE text
// (text rendering mode 3) carrying the titleblock scale note.
function ocrPdf() {
  const imgData = Buffer.alloc(3 * 4 * 4, 200).toString('binary');
  const stream = 'q 612 0 0 792 0 0 cm /Im1 Do Q\n'
    + 'BT 3 Tr /F1 14 Tf 72 700 Td (SCALE: 1/4\\" = 1\'-0\\") Tj ET';
  return makePdf([
    null,
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> /Font << /F1 6 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    `<< /Type /XObject /Subtype /Image /Width 4 /Height 4 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length ${imgData.length} >>\nstream\n${imgData}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]);
}

// The construction-PDF reality: real vector linework and visible text with
// an embedded raster image riding along.
function hybridPdf() {
  const imgData = Buffer.alloc(3 * 4 * 4, 200).toString('binary');
  const stream = 'BT /F1 14 Tf 72 700 Td (SCALE: 1/4\\" = 1\'-0\\") Tj ET\n'
    + '1 w 72 100 m 500 100 l S 72 120 m 500 120 l S 72 140 m 300 140 l S '
    + '100 200 m 100 600 l S 200 200 m 200 600 l S\n'
    + 'q 100 0 0 100 300 300 cm /Im1 Do Q';
  return makePdf([
    null,
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> /Font << /F1 6 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    `<< /Type /XObject /Subtype /Image /Width 4 /Height 4 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length ${imgData.length} >>\nstream\n${imgData}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]);
}

const BLANK = {
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
};

const card = page => page.locator('#trace-insert');

// The PHOTO card, a file picked, and the card ready to insert.
async function pickFile(page, name, mimeType, buffer) {
  await h.openEditor(page, { drawing: BLANK, url: '/MODEL.html?level=3', webgl: false });
  await page.evaluate(() => { try { localStorage.removeItem('draft.trace.on'); } catch { /* fine */ } });
  await h.underlayPick(page, 'trace');
  await page.locator('[data-trace-upload]').click();
  await page.locator('[data-trace-file]').setInputFiles({ name, mimeType, buffer });
  await expect(card(page).locator('[data-trace-go]')).toBeVisible({ timeout: 20000 });
}

async function insert(page) {
  await card(page).locator('[data-trace-go]').click();
  await expect(card(page)).toBeHidden();
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
  return h.savedDrawing(page);
}

async function storedUnderlayFiles(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('pdf-img-mgr-shared', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const records = await new Promise((resolve, reject) => {
      const req = db.transaction('files').objectStore('files').get('underlays');
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return records.map(r => ({ name: r.name, type: r.type, size: r.blob.size }));
  });
}

test('vector PDF: the printed scale is read and the original bytes are kept', async ({ page }) => {
  await pickFile(page, 'plan.pdf', 'application/pdf', vectorPdf());
  await expect(card(page).locator('[data-trace-verdict]')).toContainText('KEPT AS THE PDF');
  await expect(card(page).locator('[data-trace-scale-chip]').first()).toHaveText(`1/4" = 1'-0"`);

  const drawing = await insert(page);
  expect(drawing.underlays).toHaveLength(1);
  const underlay = drawing.underlays[0];
  expect(underlay.kind).toBe('pdf');
  expect(underlay.name).toBe('plan.pdf');
  // 8.5x11 page at 1/4" = 1'-0" spans 34ft x 44ft of real building.
  expect(h.near(underlay.widthFt, 34, 0.1)).toBe(true);
  expect(h.near(underlay.heightFt, 44, 0.1)).toBe(true);

  // The binary stays the original PDF -- no raster conversion.
  const files = await storedUnderlayFiles(page);
  expect(files).toHaveLength(1);
  expect(files[0].type).toBe('application/pdf');
});

test('image-based PDF converts once to a compressed image', async ({ page }) => {
  await pickFile(page, 'scan.pdf', 'application/pdf', rasterPdf());
  await expect(card(page).locator('[data-trace-verdict]')).toContainText('KEPT AS AN IMAGE');
  // No printed scale to read, so the width sizes it.
  await card(page).locator('[data-trace-width]').fill(`30'`);

  const drawing = await insert(page);
  expect(drawing.underlays).toHaveLength(1);
  expect(drawing.underlays[0].kind).toBe('image');
  expect(h.near(drawing.underlays[0].widthFt, 30, 0.1)).toBe(true);
  const files = await storedUnderlayFiles(page);
  expect(files).toHaveLength(1);
  expect(files[0].type).toBe('image/webp');
});

test('OCR scan: the invisible text layer does not pass for drawn lines, but its scale is still read', async ({ page }) => {
  await pickFile(page, 'ocr-scan.pdf', 'application/pdf', ocrPdf());
  await expect(card(page).locator('[data-trace-verdict]')).toContainText('KEPT AS AN IMAGE');
  await expect(card(page).locator('[data-trace-scale-chip]').first()).toHaveText(`1/4" = 1'-0"`);

  const drawing = await insert(page);
  expect(drawing.underlays[0].kind).toBe('image');
  expect(h.near(drawing.underlays[0].widthFt, 34, 0.1)).toBe(true);
  const files = await storedUnderlayFiles(page);
  expect(files[0].type).toBe('image/webp');
});

test('hybrid PDF (drawn lines + an embedded image) keeps the original bytes', async ({ page }) => {
  await pickFile(page, 'hybrid.pdf', 'application/pdf', hybridPdf());
  await expect(card(page).locator('[data-trace-verdict]')).toContainText('KEPT AS THE PDF');

  const drawing = await insert(page);
  expect(drawing.underlays[0].kind).toBe('pdf');
  const files = await storedUnderlayFiles(page);
  expect(files[0].type).toBe('application/pdf');
});
