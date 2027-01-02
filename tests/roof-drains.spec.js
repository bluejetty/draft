// ROOF DRAINS, SCUPPERS, SLOPE ARROWS and THE ROOFING HATCH ON THE PLAN
// (jb, 2 Jan 2027: "oh ya parapets and drains also a good idea after the
// hatch stuff"). Out of the ROOF key's pop-up, on the ROOF plan; they ride in
// drawing.roofVents, so they drag, copy, save and print as roof vents do.
const { test, expect } = require('@playwright/test');
const H = require('../proto/harness-env.js');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const CORNERS = [[0, 0], [36, 0], [36, 26], [0, 26]];
// A 36 x 26 box under a 1/4" in 12 roof, its low side on edge 0 (z = 0).
const FLAT = (roof = {}, marks = []) => ({
  version: 1, planTurn: 0, activeLevelIdx: 1, nextDrawingItemId: 40,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -9 }],
  walls: CORNERS.map((c, i) => ({ id: `w${i}`, start: P(...c), end: P(...CORNERS[(i + 1) % 4]), levelId: 3, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 97.125 / 12, refLine: 'left' })),
  roofs: [{ id: 'r1', levelId: 7, sourceLevelId: 3, pitch: 0.25, overhang: 0, roofing: 'membrane', follows: 'none',
    points: CORNERS.map(c => P(...c)), edges: ['eave', 'gable', 'gable', 'gable'], ...roof }],
  roofVents: marks,
});
const PARAPETS = { edgeGableWall: [24, 24, 24, 24].map(parapet => ({ parapet, thick: 8 })) };

async function open(page, drawing) {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing, url: '/MODEL.html?level=7&left=1&lpane=drafting' });
  await page.evaluate(() => { view.cx = 18; view.cz = 13; view.scale = 18; paint(); });
  return h.planFrame(page);
}
const marks = page => page.evaluate(() => JSON.parse(JSON.stringify(drawing.roofVents || [])));

test('the slope arrows: one down each slope with its pitch, or four in to a drain; none on a roof that never asked', () => {
  const win = H.loadDraftModules();
  const G = win.DraftGeometry2D, K = win.DraftRoofVents;
  const roof = H.buildEnv(win, FLAT()).roofs()[0];
  const faces = G.roofFaces(roof, G.roofSkeleton(roof));
  expect(K.arrows(roof, faces, [])).toEqual([]);
  const down = K.arrows({ ...roof, slopeArrows: 'roof' }, faces, []);
  expect(down).toHaveLength(1);
  expect(down[0].label).toBe('SLOPE 1/4:12');
  // To the low side, straight at the eave.
  expect(down[0].b.z).toBeLessThan(down[0].a.z - 3);
  expect(down[0].b.x).toBeCloseTo(down[0].a.x, 6);
  const drain = { id: 'd1', kind: 'drain', levelId: 7, sizeIn: 12, rot: 0, point: { x: 18, z: 13 } };
  const four = K.arrows(roof, faces, [drain]);
  expect(four).toHaveLength(4);
  const far = p => Math.hypot(p.x - 18, p.z - 13);
  four.forEach(a => { expect(far(a.b)).toBeCloseTo(1, 6); expect(far(a.a)).toBeCloseTo(5, 6); });
  expect(K.arrows({ ...roof, slopeArrows: 'off' }, faces, [drain])).toEqual([]);
  // By a corner the arrows stop a foot inside the roof.
  K.arrows(roof, faces, [{ ...drain, point: { x: 3.5, z: 3.5 } }]).forEach(({ a }) => {
    expect(Math.min(a.x, a.z)).toBeGreaterThanOrEqual(1 - 1e-9);
  });
  expect([0.25, 0.5, 1.5, 4, 0.2].map(K.pitchWord)).toEqual(['1/4:12', '1/2:12', '1 1/2:12', '4:12', '0.2:12']);
});

test('ROOF DRAIN and SCUPPER go down with a click, drag, size and undo; a scupper stays in the parapet', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, FLAT(PARAPETS));
  await page.evaluate(() => setTool('roofdrain'));
  await page.mouse.click(...at(12, 9));
  await page.evaluate(() => setTool('roofscupper'));
  await page.mouse.click(...at(25, 0.6));
  let [drain, scupper] = await marks(page);
  expect(drain).toMatchObject({ kind: 'drain', sizeIn: 12, levelId: 7 });
  expect(drain.point.x).toBeCloseTo(12, 0);
  expect(scupper).toMatchObject({ kind: 'scupper', deepIn: 8 });
  // Mid-thickness of the 8" parapet on the low side.
  expect(scupper.point.z).toBeCloseTo(4 / 12, 2);
  // Out on the lawn: nothing, and it says so.
  await page.evaluate(() => setTool('roofdrain'));
  await page.mouse.click(...at(18, 31));
  expect(await marks(page)).toHaveLength(2);
  // Picked and dragged to the left side, the scupper turns into that wall.
  await page.evaluate(() => { setTool(RESTING_TOOL); });
  await page.mouse.click(...at(scupper.point.x, scupper.point.z));
  expect(await page.evaluate(() => selection.map(s => s.item.kind))).toEqual(['scupper']);
  await page.mouse.move(...at(scupper.point.x, scupper.point.z));
  await page.mouse.down();
  await page.mouse.move(...at(8, 10), { steps: 4 });
  await page.mouse.move(...at(1, 12), { steps: 4 });
  await page.mouse.up();
  const moved = (await marks(page))[1];
  expect(moved.point.x).toBeCloseTo(4 / 12, 2);
  expect(moved.point.z).toBeGreaterThan(10);
  await page.keyboard.press('Control+z');
  expect((await marks(page))[1].point).toEqual(scupper.point);
  // A copy lands 2'-0" along, still in the wall, still a scupper; by the
  // corner it stops inside it.
  const copies = await page.evaluate(() => [30, 35.5].map(x => {
    const raw = { ...JSON.parse(JSON.stringify(drawing.roofVents[1])), point: { x, z: 4 / 12 } }, copy = { ...raw };
    ModelRoofVents.pasted(copy, raw, { levelId: 7 });
    return [copy.kind, copy.point.x, copy.point.z];
  }));
  expect(copies[0][0]).toBe('scupper');
  expect(copies[0][1]).toBeCloseTo(32, 2);
  expect(copies[0][2]).toBeCloseTo(4 / 12, 2);
  expect(copies[1][1]).toBeLessThanOrEqual(36);
  // Its width and OVERFLOW in OBJ / PROP.
  await page.locator('#objprop-tab').click();
  await page.evaluate(() => { selection = [{ type: 'roofvent', item: drawing.roofVents[0] }]; renderObjProp(); });
  const size = page.locator('#objprop [data-roof-field="size, in"]');
  await size.fill('18');
  await size.press('Enter');
  await page.locator('#objprop [data-prop-row="overflow"] [data-prop-value="on"]').click();
  [drain] = await marks(page);
  expect(drain).toMatchObject({ sizeIn: 18, overflow: true });
  // It saves as it stands.
  const kept = await page.evaluate(() => DraftDrawingFormat.roofVents(JSON.parse(JSON.stringify(drawing.roofVents)), new Set([7])));
  expect(kept).toEqual(await marks(page));
  await page.evaluate(() => { selection = []; paint(); });
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/drains-model.png` });
  expect(errors).toEqual([]);
});

test('the roof\'s own rows: ROOFING HATCH ON PLAN and SLOPE ARROWS, kept in the save', async ({ page }) => {
  await open(page, FLAT());
  await page.locator('#objprop-tab').click();
  await page.evaluate(() => { selection = [{ type: 'roof', item: drawing.roofs[0] }]; renderObjProp(); });
  await page.locator('#objprop [data-roof-plan-hatch] [data-prop-value="on"]').click();
  await page.locator('#objprop [data-roof-slope-arrows] [data-prop-value="roof"]').click();
  const kept = await page.evaluate(() => { const r = DraftDrawingFormat.roofs(JSON.parse(JSON.stringify(drawing.roofs)), new Set(drawing.levels.map(l => l.id)))[0];
    return [r.planHatch, r.slopeArrows]; });
  expect(kept).toEqual([true, 'roof']);
});

test('the ROOF PLAN sheet prints the drain, its arrows and the hatch; a plain roof prints as it did', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const print = (d, shot) => page.evaluate(({ saved }) => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 700;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 900, 700);
    const s = 20, toS = p => ({ x: 90 + p.x * s, y: 90 + p.z * s });
    const said = []; const was = ctx.fillText.bind(ctx); ctx.fillText = (t, ...r) => { said.push(String(t)); was(t, ...r); };
    DraftLayoutPlan.drawPlan(ctx, toS, saved, 7, { levelMarks: false, inkScale: 1.4 });
    // How much ink stands in a patch of bare roof, and round the drain.
    const ink = (x, z, r) => { const q = toS({ x, z }), d = ctx.getImageData(q.x - r, q.y - r, r * 2, r * 2).data; let n = 0;
      for (let k = 0; k < d.length; k += 4) if (d[k] < 225) n += 1; return n; };
    return { said, field: ink(28, 20, 60), drain: ink(18, 13, 16), url: c.toDataURL() };
  }, { saved: d }).then(r => { if (shot && process.env.SHOT) require('fs').writeFileSync(`${process.env.SHOT}/${shot}`, Buffer.from(r.url.split(',')[1], 'base64')); return r; });
  const plain = await print(FLAT());
  expect(plain.field).toBe(0);
  expect(plain.drain).toBe(0);
  const drain = { id: 'd1', kind: 'drain', levelId: 7, sizeIn: 12, rot: 0, point: { x: 18, z: 13 } };
  const scupper = { id: 's1', kind: 'scupper', levelId: 7, sizeIn: 12, deepIn: 8, rot: 0, overflow: true, point: { x: 9, z: 4 / 12 } };
  const on = await print(FLAT({ ...PARAPETS, planHatch: true, roofing: 'torch_on' }, [drain, scupper]), 'drains-sheet.png');
  expect(on.said).toEqual(expect.arrayContaining(['RD', 'O/F SCUPPER']));
  expect(on.field).toBeGreaterThan(50);
  expect(on.drain).toBeGreaterThan(40);
});
