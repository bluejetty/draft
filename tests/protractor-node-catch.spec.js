// THE PROTRACTOR GIVES WAY TO A LIT NODE (jb, 16 Dec 2026: "i try to start a
// line on the node of the floor hole and it is off abit" -- "the snap cirle
// works good but when the lineis placed its a bit off").
//
// With the 45 / 30 protractor up, the hover ring lit the node under the hand
// (drawSnap) while the press went down on the protractor's step at the
// hand's length: on jb's TIMBERHOUSE, ending a line on each corner of the
// main floor's stair well, the ring sat on the corner and the line ended 0.6"
// to 1.6" off it, those corners being a hair off square. What the ring shows
// is where it lands now, as it already was with the T-square; MIRROR's and
// ROTATE's picks the same.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
// A line whose far end is a little off square from the near one: 10' along
// and an inch and a half across, like the well's long edge.
const FILE = () => ({
  version: 1, board: 'drafting',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 2,
  walls: [], fenestrations: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [], shapes: [], stairs: [],
  notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [], surfaceOpenings: [],
  lines: [{ id: 'edge', levelId: 3, view: 'plan', start: P(0, 0), end: P(10, 0.125) }],
});

test('protractor up: a line ended on a lit node ends on it, not on the step', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?left=1&right=1&level=3', webgl: false });
  await page.evaluate(() => { protractorOn = true; tsquareOn = false; view.cx = 5; view.cz = 0; view.scale = 40; paint(); setTool('line'); });
  const f = await h.planFrame(page);
  const [x0, y0] = f.at(0, 0);
  await page.mouse.move(x0 + 2, y0 + 2, { steps: 2 });
  await page.mouse.click(x0 + 2, y0 + 2);
  const [x1, y1] = f.at(10, 0.125);
  await page.mouse.move(x1 + 2, y1 - 2, { steps: 4 });
  const ring = await page.evaluate(() => canvas.dataset.snapNode);
  expect(ring, 'the ring is on the end').toBe(JSON.stringify([10, 0.125]));
  await page.mouse.click(x1 + 2, y1 - 2);
  await page.keyboard.press('Escape');
  const line = await page.evaluate(() => drawing.lines[drawing.lines.length - 1]);
  expect(line.id).not.toBe('edge');
  expect([line.start.x, line.start.z]).toEqual([0, 0]);
  expect([line.end.x, line.end.z], 'where the ring was').toEqual([10, 0.125]);
});

test('protractor up, nothing lit: the line still takes the step', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?left=1&right=1&level=3', webgl: false });
  await page.evaluate(() => { protractorOn = true; tsquareOn = false; view.cx = 5; view.cz = 5; view.scale = 40; paint(); setTool('line'); });
  const f = await h.planFrame(page);
  const [x0, y0] = f.at(0, 6);
  await page.mouse.click(x0, y0);
  // 8' along and 3" across: nearest step is level.
  const [x1, y1] = f.at(8, 6.25);
  await page.mouse.move(x1, y1, { steps: 4 });
  await page.mouse.click(x1, y1);
  await page.keyboard.press('Escape');
  const line = await page.evaluate(() => drawing.lines[drawing.lines.length - 1]);
  expect(Math.abs(line.end.z - line.start.z), 'on the step').toBeLessThan(1e-9);
});
