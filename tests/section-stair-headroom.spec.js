// THE HEADROOM OVER A STAIR ON A SECTION (jb, 14 Dec 2026): "if you notice a
// headroom under 6'10 place a YELLOW line (the headroom should measure from
// the stair nosing dia line, to the corner of the ceiling or beam that is
// closest" ... "if its less than 6'4.75 put in a red line (show the dims on
// those lines too)" ... "don't refuse any stairs for headroom problems just
// point it out with showing the GREEN (for over 6'10) yellow for 6'4.75 -
// 6'10 and red for under" ... "allow the user to delete that dimension (on
// the construction plan don't show the color just draw it black and white"
// ... "6'-10" HEADROOM".
//
// jb's TIMBER, S2: the basement stair's bottom flight runs in under the
// FOUNDATION's dropped beam, 1'-0" deep, at the opening (6'-8 7/16", yellow, with 10 1/2" treads); the main
// stair's bottom flight under the 2nd floor's flush beam (7'-7 5/8", green).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-stair-headroom.draft'), 'utf8'));

async function s2(page, drawing = JB()) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.__hrTexts = [];
    const f = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, ...a) {
      if (/HEADROOM/.test(String(t))) window.__hrTexts.push({ t: String(t), fill: String(this.fillStyle) });
      return f.call(this, t, ...a);
    };
  });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing, url: '/MODEL.html?left=0&right=0&level=5&view=cut:2', webgl: false });
  return errors;
}
const marks = page => page.evaluate(() => JSON.parse(document.querySelector('#plan').getAttribute('data-section-headroom') || '[]'));

test('S2: each flight the cut slices along its run gets a headroom figure, coloured by band', async ({ page }) => {
  const errors = await s2(page);
  expect(errors).toEqual([]);
  const got = await marks(page);
  const basement = got.find(m => m.key === '1:2');
  const main = got.find(m => m.key === '2:2');
  expect(basement).toBeTruthy();
  expect(main).toBeTruthy();
  // Plumb from the nosing line to the dropped beam's bottom corner.
  expect(basement.what).toBe('beam');
  expect(basement.top).toBeCloseTo(-2.2292, 3);   // the dropped beam 1'-0" deep (#1587)
  expect(basement.h * 12).toBeCloseTo(80.46, 1);   // 10 1/2" treads since #1585 (was 80.74 at 10")
  expect(basement.band).toBe('yellow');
  expect(main.what).toBe('beam');
  expect(main.h * 12).toBeCloseTo(91.61, 1);   // was 91.9 at 10" treads
  expect(main.band).toBe('green');
  // The figure reads with HEADROOM after it, in the band's colour.
  expect(await page.evaluate(() => window.__hrTexts)).toEqual(expect.arrayContaining([
    { t: '6\'-8 7/16" HEADROOM', fill: '#a88400' }, { t: '7\'-7 5/8" HEADROOM', fill: '#1d9a3e' }]));
});

test('bands: green at the STANDARDS headroom, yellow down to the code 1950 mm, red under', async ({ page }) => {
  await s2(page);
  const got = await page.evaluate(() => {
    const { headroomBand, HEADROOM_CODE_MIN_FT } = window.DraftCutView;
    const t = 82 / 12;
    return { min: HEADROOM_CODE_MIN_FT * 12, at: headroomBand(t, t), justUnder: headroomBand(81.75 / 12, t),
      code: headroomBand(76.78 / 12, t), flat: headroomBand(76.75 / 12, t), low: headroomBand(66 / 12, t) };
  });
  expect(got.min).toBeCloseTo(76.772, 3);
  expect(got).toMatchObject({ at: 'green', justUnder: 'yellow', code: 'yellow', flat: 'red', low: 'red' });
});

test('the green line follows the STANDARDS headroom', async ({ page }) => {
  await s2(page);
  // An office aiming at 8'-0" sees the main stair's 7'-7 7/8" in yellow.
  await page.evaluate(() => { window.DraftStairGeometry.useStairStandards({ headroomIn: 96 }); paint(); });
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').band).toBe('yellow');
});

test('a held headroom figure goes with DELETE, UNDO brings it back, and the file keeps it off', async ({ page }) => {
  await s2(page);
  const plate = await page.evaluate(() => elevHeadroomPlates.find(p => p.key === '1:2'));
  expect(plate).toBeTruthy();
  const box = await page.locator('#plan').boundingBox();
  await page.mouse.click(box.x + plate.x + plate.w / 2, box.y + plate.y + plate.h / 2);
  await expect.poll(() => page.evaluate(() => elevHeadroomHeld)).toBe('1:2');
  await page.keyboard.press('Delete');
  await expect.poll(async () => (await marks(page)).map(m => m.key)).toEqual(['2:2']);
  expect(await page.evaluate(() => drawing.cuts.find(c => c.id === 2).headroomOff)).toEqual(['1:2']);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await marks(page)).map(m => m.key).sort()).toEqual(['1:2', '2:2']);
});

test('the file reader keeps a section\'s deleted headroom keys', async ({ page }) => {
  const d = JB();
  d.cuts.find(c => c.id === 2).headroomOff = ['2:2'];
  await s2(page, d);
  expect((await marks(page)).map(m => m.key)).toEqual(['1:2']);
});

// THE HEADROOM FIGURE IS THE SAME SIZE AS THE VIEW'S OTHER DIMENSIONS (jb,
// 14 Dec 2026: "the text on the auto generated headroom measure is different
// scale than the regular dimenesion, can we match them at the smaller size").
test('the HEADROOM figure is set in the same size as a dimension on the section', async ({ page }) => {
  const drawing = JB();
  drawing.elevationMarks = (drawing.elevationMarks || []).concat([{ id: 'mark-hr-size', cut: 'S2', kind: 'dim',
    a: { u: 0, e: 0 }, b: { u: 0, e: 8 }, la: { u: -3, e: 0 }, lb: { u: -3, e: 8 } }]);
  await page.addInitScript(() => {
    window.__fonts = [];
    const f = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, ...a) {
      if (this.canvas && this.canvas.id === 'plan') window.__fonts.push({ t: String(t), font: String(this.font) });
      return f.call(this, t, ...a);
    };
  });
  const errors = await s2(page, drawing);
  expect(errors).toEqual([]);
  const size = font => parseFloat((/([\d.]+)px/.exec(font) || [])[1]);
  const fonts = await page.evaluate(() => window.__fonts);
  const hr = fonts.filter(x => /HEADROOM/.test(x.t)).map(x => size(x.font));
  const dim = fonts.filter(x => x.t === '8\'-0"').map(x => size(x.font));
  expect(hr.length).toBeGreaterThan(0);
  expect(dim.length).toBeGreaterThan(0);
  const last = a => a[a.length - 1];
  expect(last(hr)).toBeCloseTo(last(dim), 3);
});

// HELD, IT FILLS THE OBJ / PROP WINDOW (jb's screen, 14 Dec 2026: the strip
// said HEADROOM DIMENSION HELD and OBJ / PROP still said PICK ANYTHING).
test('a held headroom figure fills OBJ / PROP: what it reads, and DELETE', async ({ page }) => {
  await s2(page);
  await page.locator('#objprop-tab').click();
  const plate = await page.evaluate(() => elevHeadroomPlates.find(p => p.key === '2:2'));
  const box = await page.locator('#plan').boundingBox();
  await page.mouse.click(box.x + plate.x + plate.w / 2, box.y + plate.y + plate.h / 2);
  const win = page.locator('[data-objprop-kind="elev-headroom"]');
  await expect(win).toHaveCount(1);
  await expect(win.locator('[data-objprop-title]')).toHaveText('HEADROOM DIMENSION');
  await expect(win.locator('[data-elev-headroom-reads]')).toContainText('7\'-7 5/8" HEADROOM');
  await win.locator('[data-elev-headroom-delete]').click();
  await expect.poll(async () => (await marks(page)).map(m => m.key)).toEqual(['1:2']);
  await expect(page.locator('[data-objprop-kind="elev-headroom"]')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await marks(page)).map(m => m.key).sort()).toEqual(['1:2', '2:2']);
});

// ITS COLOUR (jb, 21 Dec 2026: "can i also select the GREEN HEADROOM dim to
// change the color"): held, OBJ / PROP gives COLOUR + AUTO; the cut keeps it,
// the file keeps it, UNDO takes it back; LAYOUT stays black and white.
test('a held headroom figure takes a picked COLOUR; AUTO, UNDO and the file', async ({ page }) => {
  await s2(page);
  await page.locator('#objprop-tab').click();
  const plate = await page.evaluate(() => elevHeadroomPlates.find(p => p.key === '2:2'));
  const box = await page.locator('#plan').boundingBox();
  await page.mouse.click(box.x + plate.x + plate.w / 2, box.y + plate.y + plate.h / 2);
  const win = page.locator('[data-objprop-kind="elev-headroom"]');
  await expect(win.locator('[data-elev-headroom-color-auto]')).toHaveAttribute('aria-pressed', 'true');
  await expect(win.locator('[data-elev-headroom-color]')).toHaveValue('#1d9a3e');
  await win.locator('[data-elev-headroom-color]').evaluate(el => {
    el.value = '#7a2ff0';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').ink).toBe('#7a2ff0');
  expect((await marks(page)).find(m => m.key === '1:2').ink).toBeUndefined();
  await page.evaluate(() => { window.__hrTexts = []; elevHeadroomHeld = null; paint(); });
  expect(await page.evaluate(() => window.__hrTexts)).toEqual(expect.arrayContaining([
    { t: '7\'-7 5/8" HEADROOM', fill: '#7a2ff0' }, { t: '6\'-8 7/16" HEADROOM', fill: '#a88400' }]));
  // The file keeps it.
  const saved = await page.evaluate(() => window.DraftDrawingFormat.cuts(drawing.cuts, new Set(drawing.levels.map(l => l.id))).find(c => c.id === 2).headroomInk);
  expect(saved).toEqual({ '2:2': '#7a2ff0' });
  // UNDO takes it back to the band's green.
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').ink).toBeUndefined();
  // Picked again, then AUTO.
  await page.evaluate(() => { activeCut().headroomInk = { '2:2': '#123456' }; elevHeadroomHeld = '2:2'; showElevMarkProps(); paint(); });
  await expect(win.locator('[data-elev-headroom-color-auto]')).toHaveAttribute('aria-pressed', 'false');
  await win.locator('[data-elev-headroom-color-auto]').click();
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').ink).toBeUndefined();
});

test('a file with a picked headroom colour opens with it', async ({ page }) => {
  const d = JB();
  d.cuts.find(c => c.id === 2).headroomInk = { '1:2': '#FF00AA', '9:9': 'nope' };
  await s2(page, d);
  const got = await marks(page);
  expect(got.find(m => m.key === '1:2').ink).toBe('#ff00aa');
  expect(got.find(m => m.key === '2:2').ink).toBeUndefined();
});

// ITS LINE AND TEXT (jb, 21 Dec 2026: "i need to be able to change the
// thickness of the dimension line and text too. can we have another choice to
// MATCH TEXT and MATCH DIMS to main dims"): held, OBJ / PROP gives LINE
// (MATCH DIMS, AUTO, the six weights) and TEXT (MATCH TEXT, size); the cut
// keeps them, the file keeps them, UNDO takes them back.
async function spyHeadroomInk(page) {
  await page.evaluate(() => {
    window.__hrStrokes = []; window.__hrFonts = [];
    const proto = CanvasRenderingContext2D.prototype;
    if (!window.__hrSpied) {
      window.__hrSpied = true;
      const st = proto.stroke, ft = proto.fillText;
      proto.stroke = function (...a) {
        if (String(this.strokeStyle) === '#1d9a3e') window.__hrStrokes.push(Number(this.lineWidth.toFixed(3)));
        return st.apply(this, a);
      };
      proto.fillText = function (t, ...a) {
        if (/^7'-7 5\/8" HEADROOM$/.test(String(t))) window.__hrFonts.push(String(this.font));
        return ft.call(this, t, ...a);
      };
    }
    elevHeadroomHeld = null; paint();
  });
  return page.evaluate(() => ({ strokes: [...new Set(window.__hrStrokes)].sort(), fonts: [...new Set(window.__hrFonts)] }));
}

test('a held headroom figure takes MATCH DIMS / a LINE weight and MATCH TEXT / a TEXT size', async ({ page }) => {
  const d = JB();
  d.dimStyle = 'archicad';
  d.textStyle = 'barlow';
  const errors = await s2(page, d);
  const before = await spyHeadroomInk(page);
  expect(before.strokes).toEqual([2]);
  expect(before.fonts[0]).toMatch(/^500 /);   // Barlow Condensed 600 lettered in Barlow 500
  await page.locator('#objprop-tab').click();
  const plate = await page.evaluate(() => elevHeadroomPlates.find(p => p.key === '2:2'));
  const box = await page.locator('#plan').boundingBox();
  await page.mouse.click(box.x + plate.x + plate.w / 2, box.y + plate.y + plate.h / 2);
  const win = page.locator('[data-objprop-kind="elev-headroom"]');
  await expect(win.locator('[data-elev-headroom-line-auto]')).toHaveAttribute('aria-pressed', 'true');
  await expect(win.locator('[data-elev-headroom-match-dims]')).toHaveAttribute('aria-pressed', 'false');
  // A weight: HEAVY 2.5 px, scaled with the sheet's ink as the view's own
  // lines are; FINE 1 px, the same scale.
  await win.locator('[data-elev-headroom-weight="4"]').click();
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').look).toEqual({ lineWeight: 4 });
  const heavy = (await spyHeadroomInk(page)).strokes;
  expect(heavy.length).toBe(1);
  expect(heavy[0]).toBeGreaterThan(2);
  await page.evaluate(() => { elevHeadroomHeld = '2:2'; showElevMarkProps(); paint(); });
  await win.locator('[data-elev-headroom-weight="2"]').click();
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').look).toEqual({ lineWeight: 2 });
  const fine = (await spyHeadroomInk(page)).strokes;
  expect(heavy[0] / fine[0]).toBeCloseTo(2.5, 2);
  // MATCH DIMS: FINE-SLASH's thin line and slash ticks.
  await page.evaluate(() => { elevHeadroomHeld = '2:2'; showElevMarkProps(); paint(); });
  await win.locator('[data-elev-headroom-match-dims]').click();
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').look).toEqual({ matchDims: true });
  const AD = await page.evaluate(() => window.DraftRender2D.archicadDim2D());
  const matched = await spyHeadroomInk(page);
  expect(matched.strokes.length).toBe(2);
  expect(matched.strokes[1] / matched.strokes[0]).toBeCloseTo(AD.tickWidth / AD.lineWidth, 2);
  // MATCH TEXT: lettered as the FINE-SLASH dims are (Barlow 400).
  await page.evaluate(() => { elevHeadroomHeld = '2:2'; showElevMarkProps(); paint(); });
  await win.locator('[data-elev-headroom-match-text]').click();
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').look).toEqual({ matchDims: true, matchText: true });
  const lettered = await spyHeadroomInk(page);
  // (the canvas reads weight 400 back as no weight at all)
  expect(lettered.fonts[0]).toBe(`${before.fonts[0].split(' ')[1]} Barlow, Arial, sans-serif`);
  // The other flight's figure is untouched.
  expect((await marks(page)).find(m => m.key === '1:2').look).toBeUndefined();
  // A TEXT size takes MATCH TEXT off.
  await page.evaluate(() => { elevHeadroomHeld = '2:2'; showElevMarkProps(); paint(); });
  await win.locator('[data-elev-headroom-size="1"]').click();
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').look).toEqual({ matchDims: true, textSize: 1.25 });
  await expect(win.locator('[data-elev-headroom-size-shown]')).toHaveText('125%');
  // The file keeps it.
  const saved = await page.evaluate(() => window.DraftDrawingFormat.cuts(drawing.cuts, new Set(drawing.levels.map(l => l.id))).find(c => c.id === 2).headroomLook);
  expect(saved).toEqual({ '2:2': { matchDims: true, textSize: 1.25 } });
  // UNDO walks it back.
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').look).toEqual({ matchDims: true, matchText: true });
  for (let i = 0; i < 4; i++) await page.keyboard.press('Control+z');
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').look).toBeUndefined();
  expect(errors).toEqual([]);
});

test('MATCH DIMS on THICK-ARROW dims draws 1 px with arrowheads; a file opens with its look', async ({ page }) => {
  const d = JB();
  delete d.dimStyle;
  d.cuts.find(c => c.id === 2).headroomLook = { '2:2': { matchDims: true, lineWeight: 5, textSize: 9 }, '1:2': { lineWeight: 5 }, '9:9': 'nope' };
  await s2(page, d);
  const got = await marks(page);
  expect(got.find(m => m.key === '2:2').look).toEqual({ matchDims: true });
  expect(got.find(m => m.key === '1:2').look).toEqual({ lineWeight: 5 });
  expect((await spyHeadroomInk(page)).strokes).toEqual([1]);
});

// ITS WORDS MOVE (jb, 21 Dec 2026: "can we allow the user to select the
// dimension text on that top autodim so the user cn move it around a bit"):
// a press on the words holds the dimension and a drag carries the words
// alone; the line stays. TEXT BACK, UNDO and the file.
test('a headroom dimension\'s words drag on their own; TEXT BACK, UNDO and the file', async ({ page }) => {
  const errors = await s2(page);
  await page.locator('#objprop-tab').click();
  const before = await page.evaluate(() => ({
    text: elevHeadroomPlates.find(p => p.key === '2:2' && p.text),
    line: (JSON.parse(document.querySelector('#plan').getAttribute('data-section-headroom')).find(m => m.key === '2:2')),
  }));
  expect(before.text).toBeTruthy();
  const box = await page.locator('#plan').boundingBox();
  const sx = box.x + before.text.x + before.text.w / 2, sy = box.y + before.text.y + before.text.h / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 20, sy - 10, { steps: 4 });
  await page.mouse.move(sx + 40, sy - 30, { steps: 4 });
  await page.mouse.up();
  const look = (await marks(page)).find(m => m.key === '2:2').look;
  const ppf = before.text.pxPerFt;
  expect(look.textAt.side).toBeCloseTo(40 / ppf, 1);
  expect(look.textAt.up).toBeCloseTo(30 / ppf, 1);
  // The words moved; the line and what it reads did not.
  const after = await page.evaluate(() => elevHeadroomPlates.find(p => p.key === '2:2' && p.text));
  expect(after.x - before.text.x).toBeCloseTo(40, -1);
  expect(after.y - before.text.y).toBeCloseTo(-30, -1);
  const line = (await marks(page)).find(m => m.key === '2:2');
  expect([line.u, line.nose, line.top]).toEqual([before.line.u, before.line.nose, before.line.top]);
  // Held, so OBJ / PROP is up, with TEXT BACK lit up to press.
  const win = page.locator('[data-objprop-kind="elev-headroom"]');
  await expect(win.locator('[data-elev-headroom-text-back]')).toBeEnabled();
  // The file keeps it.
  const saved = await page.evaluate(() => window.DraftDrawingFormat.cuts(drawing.cuts, new Set(drawing.levels.map(l => l.id))).find(c => c.id === 2).headroomLook);
  expect(saved['2:2'].textAt.side).toBeCloseTo(look.textAt.side, 3);
  // UNDO puts the words back; drag again, then TEXT BACK.
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').look).toBeUndefined();
  await page.evaluate(() => { activeCut().headroomLook = { '2:2': { textAt: { up: 1, side: 2 } } }; elevHeadroomHeld = '2:2'; showElevMarkProps(); paint(); });
  await win.locator('[data-elev-headroom-text-back]').click();
  await expect.poll(async () => (await marks(page)).find(m => m.key === '2:2').look).toBeUndefined();
  expect(errors).toEqual([]);
});
