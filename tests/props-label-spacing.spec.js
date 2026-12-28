// A LABEL BELONGS TO THE BOX UNDER IT (jb, 27 Dec 2026).
//
// "the spacing in the menus makes it seem like the boxes are the wrong thing,
// can we fix that spaceing so the word is tighter to its text box and space on
// the other side". jb typed a RAISE HEEL figure into the FASCIA box, because
// each label sat as close to the box above it as to its own.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const ring = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => ({ x, y: 0, z }));
const drawing = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 1,
  walls: [{ id: 1, levelId: 3, view: 'plan', start: { x: 0, y: 0, z: 0 }, end: { x: 40, y: 0, z: 0 },
    heightFt: 8, thicknessFt: 0.5 }],
  lines: [], floors: [], fenestrations: [], dimensions: [],
  outlines: [{ id: 'OUT-1', levelId: 3, view: 'plan', points: ring(0, 0, 40, 30).map(({ x, z }) => ({ x, z })) }], shapes: [], surfaceOpenings: [], notes: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
  stairs: [{ id: 9, levelId: 3, view: 'plan', layer: 'A-STR', start: { x: 14, z: 5 }, end: { x: 22, z: 5 },
    widthFt: 3, riseFt: 9, rail: 'left', shape: 'L', turn: 'right', winders: 0, auto: false }],
  roofs: [{ id: 'roof-1', levelId: 7, follows: 'none', pitch: 3, overhang: 2,
    points: ring(0, 0, 40, 30), edges: ['eave', 'gable', 'eave', 'gable'] }],
});

async function open(page, level) {
  await h.openEditor(page, { drawing: drawing(), bucket: BUCKET,
    url: `/MODEL.html?left=1&right=1&level=${level}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
  return (await h.planFrame(page)).at;
}
const WINDOW = '[data-objprop-props]';
const RAIL = '#props-slot';
// The panel in its own OBJ / PROP window, where jb reads it.
const showPanel = async page => {
  const tab = page.locator('#objprop-tab');
  await expect(tab).toBeVisible();
  if ((await tab.getAttribute('aria-expanded')) !== 'true') await tab.click();
  await expect(page.locator(WINDOW)).toBeVisible();
};

// Every label with a control over it: the clear paper up to that control, and
// down to whatever the label heads, in px. EDGE 1 OF 4 stands between its two
// arrows, not over a box, so it is not judged; nor are the panel's own name
// and the stair grid's column heads, which are headings.
const gaps = (page, where) => page.evaluate(where => {
  const slot = document.querySelector(where);
  const boxes = [...slot.querySelectorAll('input, select, button, .sel-help')]
    .map(el => el.getBoundingClientRect()).filter(r => r.width && r.height);
  return [...slot.querySelectorAll('.props-title')]
    .filter(el => el.textContent.trim() && el !== slot.firstElementChild
      && !el.closest('.stair-flight-grid') && el.dataset.roofEdgeLabel === undefined)
    .map(el => {
      const r = el.getBoundingClientRect();
      const over = boxes.filter(b => b.bottom <= r.top + 1).map(b => r.top - b.bottom);
      const next = el.nextElementSibling && el.nextElementSibling.getBoundingClientRect();
      return { label: el.textContent, above: Math.min(...over), below: next && next.height ? next.top - r.bottom : NaN };
    })
    .filter(g => Number.isFinite(g.above) && Number.isFinite(g.below));
}, where);
const judge = (list, atLeast) => {
  expect(list.length).toBeGreaterThanOrEqual(atLeast);
  expect(list.filter(g => g.above < g.below + 5)).toEqual([]);
};

test('ROOF: every label stands nearer its own box than the one above it', async ({ page }) => {
  const at = await open(page, 7);
  await page.mouse.click(...at(20, 7));
  await showPanel(page);
  await expect(page.locator(`${WINDOW} [data-roof-field="raise heel, in"]`)).toBeVisible();
  const list = await gaps(page, WINDOW);
  judge(list, 6);
  // The left rail's box holds the same rows, laid out the same.
  judge(await gaps(page, RAIL), 6);
  // The pair jb mixed up.
  expect(list.map(g => g.label)).toEqual(expect.arrayContaining(['FASCIA, IN', 'RAISE HEEL, IN']));
});

test('WALL: TOP and OFFSET read with the boxes under them', async ({ page }) => {
  const at = await open(page, 3);
  await page.mouse.click(...at(30, 0));
  await showPanel(page);
  await expect(page.locator(`${RAIL} .props-title`).first()).toHaveText('WALL');
  judge(await gaps(page, WINDOW), 4);
});

test('STAIR: the rows open up, and the flight grid keeps its heads on one line', async ({ page }) => {
  const at = await open(page, 3);
  await page.mouse.click(...at(16, 5));
  await showPanel(page);
  const grid = page.locator(`${WINDOW} .stair-flight-grid`);
  await expect(grid).toBeVisible();
  expect(await grid.locator('> .props-title').first().evaluate(el => getComputedStyle(el).margin)).toBe('0px');
  const tops = await grid.locator('> .props-title').evaluateAll(els => els.filter(e => e.textContent).map(e => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});
