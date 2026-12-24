// THE MIDDLE OF A WALL OR A LINE IS A NODE (jb, 24 Dec 2026): "sometimes i
// like to put a door or window right in the middle of a wall. can we make it
// so a node appears at the midpoint on walls or lines longer that 2'" --
// "then i can plop a door right in the middle easy".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const W = (id, a, b, extra = {}) => ({ id, start: P(...a), end: P(...b), levelId: 3, view: 'plan',
  wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8, ...extra });
// 'w' is 13'-0": its middle, x = 6.5, is on no foot. 's' is 2'-0", 't' 2'-6".
const drawing = (extra = {}) => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('w', [0, 0], [13, 0]), W('s', [0, 6], [2, 6]), W('t', [5, 6], [7.5, 6])],
  lines: [{ id: 'l', start: P(0, 10), end: P(9, 10), levelId: 3, view: 'plan' }],
  floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [], ...extra,
});
async function open(page, f = drawing()) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { drawing: f, url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return (await h.planFrame(page)).at;
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const mid = page => page.evaluate(() => document.querySelector('#plan').getAttribute('data-opening-mid'));

test('a middle on walls and lines longer than 2\', none at 2\' or under; an arc\'s is on the arc', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => midNodes().map(m => [m.x, m.z]))).toEqual([[6.5, 0], [6.25, 6], [4.5, 10]]);
  const arc = await page.evaluate(() => midNodeOf({ start: { x: 0, y: 0, z: 0 }, end: { x: 4, y: 0, z: 0 }, bulge: 2 }));
  expect([arc.x, Math.abs(arc.z)]).toEqual([2, 1]);
});

for (const type of ['door', 'window']) {
  test(`a ${type} pressed near the middle goes right in the middle; further along it goes where it is pressed`, async ({ page }) => {
    const at = await open(page);
    await page.evaluate(t => { setTool('fenestration'); fenestrationType = t; }, type);
    await page.mouse.move(...at(3, 0.05));
    expect(await mid(page)).toBe(null);
    await page.mouse.move(...at(6.75, 0.05));
    expect(await mid(page)).toBe('w');
    await page.mouse.click(...at(6.75, 0.05));
    const offs = () => page.evaluate(() => drawing.fenestrations.map(f => f.offset));
    expect(await offs()).toEqual([6.5]);
    // The middle is taken now, so it offers no other.
    await page.mouse.move(...at(6.7, 0.05));
    expect(await mid(page)).toBe(null);
    await page.mouse.click(...at(2.8, 0));
    expect((await offs())[1]).toBeCloseTo(2.8, 1);
    expect(await page.evaluate(() => drawing.fenestrations[0].type)).toBe(type);
  });
}

test('with Ctrl held, or SNAP off, there is no middle and the door goes where it is pressed', async ({ page }) => {
  const at = await open(page);
  await page.evaluate(() => setTool('fenestration'));
  await page.keyboard.down('Control');
  await page.mouse.move(...at(6.75, 0));
  expect(await mid(page)).toBe(null);
  await page.mouse.click(...at(6.75, 0));
  await page.keyboard.up('Control');
  expect(await page.evaluate(() => drawing.fenestrations[0].offset)).toBeCloseTo(6.75, 1);
});

test('a line drawn to a wall\'s middle starts on it, with the ring; a dragged door catches its wall\'s middle', async ({ page }) => {
  const at = await open(page, drawing({ fenestrations: [{ id: 'd', wallId: 'w', levelId: 3, view: 'plan', type: 'door', offset: 3, width: 3, headHeight: 7 }] }));
  await page.evaluate(() => setTool('line'));
  await page.mouse.move(...at(6.45, 0.05));
  await page.mouse.move(...at(6.46, 0.06));
  expect(await page.evaluate(() => JSON.parse(document.querySelector('#plan').getAttribute('data-snap-node')))).toEqual([6.5, 0]);
  await page.mouse.click(...at(6.46, 0.06));
  expect(await page.evaluate(() => [drawStart.x, drawStart.z])).toEqual([6.5, 0]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('s');
  await page.mouse.click(...at(3, 0));
  await page.waitForTimeout(80);
  await page.mouse.move(...at(3, 0));
  await page.mouse.down();
  await page.mouse.move(...at(4, 0), { steps: 4 });
  await page.mouse.move(...at(6.45, 0), { steps: 8 });
  await page.mouse.up();
  expect(await page.evaluate(() => drawing.fenestrations[0].offset)).toBeCloseTo(6.5, 6);
});
