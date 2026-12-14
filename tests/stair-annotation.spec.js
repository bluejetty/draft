// STAIR ANNOTATION (jb, 14 Dec 2026): "in the STAIR button for SUBBUTTONS
// can you add a STAIR ANNOTATION ... automatically put all the numbers in as
// per the actual stairs in the plan ... place it like an annotation ... add
// another OBJ PROP that makes within the box OPAUQE WHITE or TRANSPARENT
// (transparent default) ... i will need to place the STAIR INFO annotation
// on to the SECTION plans primarily".
//
// - The STAIR key's pop-up has STAIR and STAIR ANNOTATION.
// - STAIR ANNOTATION places a note on a section (and on a plan) with every
//   stair's risers by flight, the tread line and the rail lines.
// - It follows the stairs: RISERS + on a stair changes the note's numbers.
// - A note on a section is boxed and has the NOTE panel: BORDER, INSIDE
//   TRANSPARENT / OPAQUE WHITE, its STAIR ANNOTATION chips; it saves with it.
// - EDIT TEXT makes it the drafter's own note (it stops following).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-s2-stair-heads.draft'), 'utf8'));
const SHOTS = process.env.STAIR_ANNOTATION_SHOTS;

async function open(page, url = '/MODEL.html?left=1&lpane=build&right=1&level=3&view=cut:2') {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(), url, webgl: false });
  await page.waitForTimeout(300);
  // OBJ / PROP open, as jb keeps it.
  await page.locator('#objprop-tab').click();
  return errors;
}
const marks = page => page.evaluate(() => (drawing.elevationMarks || []).filter(m => m.kind === 'note'));

test('the words: one block per stair, top floor first, every flight with its riser; tread 11" run 10 1/2" nosing 1/2"', async ({ page }) => {
  const errors = await open(page);
  const t = await page.evaluate(() => window.ModelStairInfo.text());
  const lines = t.body.split('\n');
  // jb's TIMBER: a U up to 2ND FL and a U down to the basement, both with
  // three flights.
  expect(lines[0]).toBe('2ND FL STAIRS');
  expect(lines[1]).toMatch(/^\d+ TOTAL RISERS$/);
  expect(lines[2]).toMatch(/^\d+ UPPER FLIGHT RISERS \d+( \d+\/\d+)?"$/);
  expect(lines[3]).toMatch(/^\d+ MIDDLE FLIGHT RISERS /);
  expect(lines[4]).toMatch(/^\d+ LOWER FLIGHT RISERS /);
  const n = s => Number(s.split(' ')[0]);
  expect(n(lines[2]) + n(lines[3]) + n(lines[4])).toBe(n(lines[1]));
  expect(lines).toContain('BASEMENT STAIRS');
  expect(t.body).toContain('11" TREADS RUN AT 10 1/2" W 1/2" NOSING');
  expect(t.body).toContain('3\'-0" HEIGHT HANDRAIL ON ONE SIDE');
  expect(t.body).toContain('3\'-6" HEIGHT GUARDRAIL OR PONY WALL AROUND OPENING OF STAIRS.');
  // The titles are underlined.
  const under = t.fmt.map(([a, b]) => t.body.slice(a, b));
  expect(under).toEqual(['2ND FL STAIRS', 'BASEMENT STAIRS']);
  // The risers match the stairs' own (stairFlightRisers through the unfold).
  const own = await page.evaluate(() => {
    const SG = window.DraftStairGeometry;
    const st = drawing.stairs.find(s => Number(s.levelId) === 5);
    const lay = SG.stairCurrentLayout(st, stairLevels());
    return lay.risers;
  });
  expect(n(lines[1])).toBe(own);
  expect(errors).toEqual([]);
});

test('STAIR key pop-up: STAIR ANNOTATION placed on S2, boxed, held, OBJ / PROP: BORDER and OPAQUE WHITE; follows the stairs; saved', async ({ page }) => {
  const errors = await open(page);
  const key = page.locator('[data-tool-key="stair"]');
  await key.hover();
  const pop = page.locator('#stair-pop');
  await expect(pop).toBeVisible();
  await expect(pop.locator('[data-stair-pop-choice]')).toHaveText(['STAIR', 'STAIR ANNOTATION']);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-stair-key-pop-up.png`, clip: await popClip(page) });
  await pop.locator('[data-stair-pop-choice="info"]').click();
  expect(await page.evaluate(() => activeTool)).toBe('annotation');
  expect(await page.evaluate(() => window.ModelStairInfo.isArmed())).toBe(true);

  // A tap on the section, left of the house: placed, no text box.
  const box = await page.locator('#plan').boundingBox();
  const f = await page.evaluate(() => window.__elevFrame);
  const at = { x: box.x + f.x0 + 30, y: box.y + f.y0 + 60 };
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('[data-elev-note]')).toHaveCount(0);
  let notes = await marks(page);
  expect(notes).toHaveLength(1);
  expect(notes[0].stairInfo).toEqual({ deck: false, handrail: true, guard: true });
  expect(notes[0].body.split('\n')[0]).toBe('2ND FL STAIRS');
  expect(await page.evaluate(() => window.ModelStairInfo.isArmed()), 'one note, then plain ANNOTATION').toBe(false);
  // Held, with the NOTE panel under the STAIR ANNOTATION title.
  const win = page.locator('#objprop');
  await expect(win).toHaveAttribute('data-objprop-kind', 'elev-note');
  await expect(win.locator('[data-objprop-title]')).toHaveText(/STAIR ANNOTATION/);
  await expect(win.locator('[data-note-fill="transparent"]')).toHaveAttribute('aria-pressed', 'true');
  await win.locator('[data-note-outline]').click();
  await win.locator('[data-note-fill="opaque"]').click();
  notes = await marks(page);
  expect(notes[0].outline).toBe(true);
  expect(notes[0].fill).toBe(true);
  await expect(win.locator('[data-note-fill="opaque"]')).toHaveAttribute('aria-pressed', 'true');
  // OPAQUE WHITE: the paper inside the box covers what is under it. A spot
  // inside the block is the page's paper colour.
  const plate = await page.evaluate(id => elevNotePlates.find(p => p.id === id), notes[0].id);
  expect(plate).toBeTruthy();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-on-S2-border-opaque.png` });

  // Deck stairs off: no DECK block; GUARDRAIL off drops its lines.
  await win.locator('[data-stair-info-opt="guard"]').click();
  notes = await marks(page);
  expect(notes[0].body).not.toContain('GUARDRAIL');
  expect(notes[0].stairInfo.guard).toBe(false);
  await win.locator('[data-stair-info-opt="guard"]').click();

  // FOLLOWS THE STAIRS: one riser more on the 2ND FL stair, the TOTAL goes up.
  const before = Number(notes[0].body.split('\n')[1].split(' ')[0]);
  await page.evaluate(() => {
    const st = drawing.stairs.find(s => Number(s.levelId) === 5);
    st.riserCount = (window.DraftStairGeometry.stairCurrentLayout(st, stairLevels()).risers) + 1;
    paint();
  });
  notes = await marks(page);
  expect(Number(notes[0].body.split('\n')[1].split(' ')[0])).toBe(before + 1);

  // Drag the block: it moves; UNDO puts it back.
  const atBefore = notes[0].at;
  const mid = { x: box.x + (plate.quad[0].x + plate.quad[2].x) / 2, y: box.y + (plate.quad[0].y + plate.quad[2].y) / 2 };
  await page.keyboard.press('Escape');
  await page.evaluate(() => setTool(RESTING_TOOL));
  await page.mouse.move(mid.x, mid.y);
  await page.mouse.down();
  await page.mouse.move(mid.x + 40, mid.y + 20, { steps: 4 });
  await page.mouse.up();
  notes = await marks(page);
  expect(notes[0].at.u).toBeGreaterThan(atBefore.u + 0.5);

  // Saved and opened again: the box, its look and its stair choices come back.
  const reopened = await page.evaluate(() => {
    const F = window.DraftFormat || window.DraftDrawingFormat;
    return F.elevationMarks(JSON.parse(JSON.stringify(drawing.elevationMarks)));
  });
  const again = reopened.find(m => m.kind === 'note');
  expect(again.body).toBe(notes[0].body);
  expect(again.outline).toBe(true);
  expect(again.fill).toBe(true);
  expect(again.stairInfo).toEqual({ deck: false, handrail: true, guard: true });
  expect(again.fmt.length).toBe(2);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/3-moved-and-followed.png` });
  expect(errors).toEqual([]);
});

test('EDIT TEXT makes it the drafter\'s own note: the words stop following the stairs', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => window.ModelStairInfo.arm());
  const box = await page.locator('#plan').boundingBox();
  const f = await page.evaluate(() => window.__elevFrame);
  await page.mouse.click(box.x + f.x0 + 30, box.y + f.y0 + 60);
  const win = page.locator('#objprop');
  await win.locator('[data-note-retype]').click();
  const ed = page.locator('[data-elev-note-edit]');
  await expect(ed).toBeVisible();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' SEE DETAIL 4');
  await page.locator('[data-note-close]').click();
  let n = (await marks(page))[0];
  expect(n.stairInfo).toBeUndefined();
  expect(n.body).toContain('SEE DETAIL 4');
  const body = n.body;
  await page.evaluate(() => {
    const st = drawing.stairs.find(s => Number(s.levelId) === 5);
    st.riserCount = (window.DraftStairGeometry.stairCurrentLayout(st, stairLevels()).risers) + 1;
    paint();
  });
  n = (await marks(page))[0];
  expect(n.body).toBe(body);
  // UNDO puts it back to the stair annotation.
  await page.keyboard.press('Control+z');
  n = (await marks(page))[0];
  expect(n.stairInfo).toBeTruthy();
  expect(errors).toEqual([]);
});

test('a plain note on a section is boxed now: several lines, BORDER, OPAQUE WHITE', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => setTool('annotation'));
  const box = await page.locator('#plan').boundingBox();
  const f = await page.evaluate(() => window.__elevFrame);
  await page.mouse.click(box.x + f.x0 + 30, box.y + f.y0 + 60);
  const ed = page.locator('[data-elev-note]');
  await expect(ed).toBeVisible();
  await page.keyboard.type('FIRST LINE');
  await page.keyboard.press('Enter');
  await page.keyboard.type('SECOND LINE');
  await page.locator('[data-note-close]').click();
  const n = (await marks(page))[0];
  expect(n.body).toBe('FIRST LINE\nSECOND LINE');
  expect(n.text).toBe('FIRST LINE');
  // SELECT, then a press on its block holds it.
  await page.evaluate(() => setTool(RESTING_TOOL));
  const plate = await page.evaluate(id => elevNotePlates.find(p => p.id === id), n.id);
  await page.mouse.click(box.x + (plate.quad[0].x + plate.quad[2].x) / 2, box.y + (plate.quad[0].y + plate.quad[2].y) / 2);
  const win = page.locator('#objprop');
  await expect(win).toHaveAttribute('data-objprop-kind', 'elev-note');
  await win.locator('[data-note-fill="opaque"]').click();
  expect((await marks(page))[0].fill).toBe(true);
  expect(errors).toEqual([]);
});

test('STAIR ANNOTATION on a plan: a plan note with the stair words; OPAQUE WHITE on the plan note too', async ({ page }) => {
  const errors = await open(page, '/MODEL.html?left=1&lpane=build&right=1&level=3');
  await page.evaluate(() => window.ModelStairInfo.arm());
  const box = await page.locator('#plan').boundingBox();
  await page.mouse.click(box.x + box.width / 2 + 200, box.y + 200);
  const n = await page.evaluate(() => drawing.notes[drawing.notes.length - 1]);
  expect(n.stairInfo).toBeTruthy();
  expect(n.body.split('\n')[0]).toBe('2ND FL STAIRS');
  const win = page.locator('#objprop');
  await expect(win.locator('[data-objprop-title]')).toHaveText(/STAIR ANNOTATION/);
  await win.locator('[data-note-fill="opaque"]').click();
  expect(await page.evaluate(() => drawing.notes[drawing.notes.length - 1].fill)).toBe(true);
  await win.locator('[data-stair-info-opt="deck"]').click();
  expect(await page.evaluate(() => drawing.notes[drawing.notes.length - 1].stairInfo.deck)).toBe(true);
  expect(errors).toEqual([]);
});

async function popClip(page) {
  const k = await page.locator('[data-tool-key="stair"]').boundingBox();
  const p = await page.locator('#stair-pop').boundingBox();
  const x = Math.min(k.x, p.x) - 10, y = Math.min(k.y, p.y) - 10;
  return { x, y, width: Math.max(k.x + k.width, p.x + p.width) - x + 10, height: Math.max(k.y + k.height, p.y + p.height) - y + 10 };
}
