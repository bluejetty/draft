// SOLID WALL, the third INFILL of a railing (jb, 2 Jan 2027, off the
// Fallingwater balconies): a balcony's guard as one low wall, on the plan,
// the elevations, a section, in 3D, on the panel, in a save and in the text.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const box = (x0, z0, x1, z1) => [P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)];
const HOUSE = box(0, 0, 30, 20);
const ring = (pre, levelId, view, wallType, topHeight) => HOUSE.map((a, i) => ({ id: `${pre}${i}`, start: a, end: HOUSE[(i + 1) % 4],
  levelId, view, wallType, baseHeight: 0, topHeight }));
const rail = (id, a, b, more = {}) => ({ id, levelId: 5, view: 'floor', start: P(...a), end: P(...b), kind: 'guard', infill: 'solid', ...more });
// A 30 x 20 two storey, a deck 20 wide and 8 deep off the 2nd floor's front.
const RAILS = [rail('railing-1', [5, 20], [5, 28]), rail('railing-2', [5, 28], [25, 28]), rail('railing-3', [25, 28], [25, 20])];
const house = (railings = RAILS) => ({ version: 1, activeLevelIdx: 2,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 }, { id: 5, name: '2ND FL', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -9 }],
  walls: [...ring('m', 3, 'plan', 'stud_2x6', 97.125 / 12), ...ring('u', 5, 'plan', 'stud_2x6', 97.125 / 12), ...ring('f', 1, 'foundation', 'concrete_8', 8)],
  floors: [{ id: 'f3', levelId: 3, view: 'floor', structure: 'floor', thickness: 1, points: HOUSE },
    { id: 'f5', levelId: 5, view: 'floor', structure: 'floor', thickness: 1, points: HOUSE },
    { id: 'dk', levelId: 5, view: 'floor', structure: 'floor', thickness: 1, deck: true, points: box(5, 20, 25, 28) }],
  railings });

const viewer = async page => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
};

test('two meet at a mitred corner, whichever way each was drawn', async ({ page }) => {
  await viewer(page);
  const at = (r, list) => page.evaluate(([i, l]) => window.DraftRailings.solidRing(l[i], l)
    .map(p => [p.x, p.z].map(v => Math.round(v * 1000) / 1000)), [list.indexOf(r), list]);
  const [a, b, c] = [rail('a', [0, 0], [10, 0], { solidIn: 12 }), rail('b', [10, 0], [10, 8], { solidIn: 12 }), rail('c', [0, 8], [0, 0], { solidIn: 12 })];
  const list = [a, b, c];
  expect(await at(a, list)).toEqual([[0.5, 0.5], [9.5, 0.5], [10.5, -0.5], [-0.5, -0.5]]);
  expect(await at(b, list)).toEqual([[9.5, 0.5], [9.5, 8], [10.5, 8], [10.5, -0.5]]);
  expect(await at(c, list)).toEqual([[0.5, 8], [0.5, 0.5], [-0.5, -0.5], [-0.5, 8]]);
  // Turned round, the same corner; beside a glass guard, a square end.
  const back = rail('b', [10, 8], [10, 0], { solidIn: 12 });
  expect((await at(a, [a, back]))[1]).toEqual([9.5, 0.5]);
  expect((await at(a, [a, { ...b, infill: 'glass' }]))[1]).toEqual([10, 0.5]);
});

test('a save keeps it, and a HANDRAIL or a finish nobody has is not one', async ({ page }) => {
  await viewer(page);
  const r = await page.evaluate(base => {
    const keep = x => window.DraftDrawingFormat.railings([{ ...base, ...x }], new Set([5]))[0];
    const R = window.DraftRailings;
    return { good: keep({ solidIn: 7.5, solidFinish: 'ledgestone', color: '#DCB98F' }), bad: keep({ solidFinish: 'marzipan', solidIn: 90 }),
      spec: R.spec(base), hand: R.spec({ ...base, kind: 'handrail' }).infill, posts: R.postStations(base) };
  }, RAILS[1]);
  expect(r.good).toMatchObject({ infill: 'solid', solidIn: 7.5, solidFinish: 'ledgestone', color: '#dcb98f' });
  expect(r.bad.infill).toBe('solid');
  expect(r.bad).not.toHaveProperty('solidFinish');
  expect(r.bad).not.toHaveProperty('solidIn');
  expect(r.spec).toMatchObject({ infill: 'solid', solidIn: 5.5, solidFinish: 'stucco' });
  expect(r.hand).toBe('balusters');
  expect(r.posts).toEqual([]);
});

test('from the deck\'s underside to 3\'-6" over it; the elevations draw its finish, a section cuts it', async ({ page }) => {
  await page.goto('/EXTFINISH.html');
  await page.waitForFunction(() => window.DraftFinishPatterns && window.DraftCutView && window.DraftRailings);
  const draw = (drawing, cut) => page.evaluate(([d, cut]) => {
    const CV = window.DraftCutView, env = window.DraftCutViewEnv.buildCutViewEnv(d, window.DraftDrawingFormat.levels(d.levels));
    const stack = CV.sectionLevelStack(env);
    const c = document.createElement('canvas'); c.width = 900; c.height = 700;
    const x = c.getContext('2d', { willReadFrequently: true });
    CV.drawCutView(env, x, 900, 700, cut, { finishes: true });
    const px = x.getImageData(0, 0, 900, 700).data;
    // The deck's own grey, which a wall in front of it hides.
    let grey = 0;
    for (let y = 250; y < 480; y += 1) for (let u = 340; u < 560; u += 1) {
      const i = (y * 900 + u) * 4;
      if (px[i] > 200 && px[i] < 240 && Math.abs(px[i] - px[i + 2]) < 6) grey += 1;
    }
    let dark = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 600) dark += 1;
    return { top: stack.floors.find(l => Number(l.id) === 5).floorTop - 2 / 12, dark, grey,
      section: c.getAttribute('data-section-railings'), edges: CV.railingProfiles(env, stack).map(r => r.profile.solid && r.profile.solid.edge) };
  }, [drawing, cut]);
  const front = { id: 'E1', kind: 'elevation', startPt: { x: -5, z: 40 }, endPt: { x: 35, z: 40 }, dirVec: { x: 0, z: 1 } };
  const plain = await draw(house(), front);
  plain.edges.forEach(edge => edge.forEach(p => {
    expect(p.topFt).toBeCloseTo(plain.top + 3.5, 4);
    expect(p.bottomFt).toBeCloseTo(plain.top - 10 / 12, 4);
  }));
  // On the house's own floor run out as a balcony, with a lower canopy deck
  // along its edge: off the floor, level, all the way.
  const out = house([rail('railing-9', [29.7, 21], [29.7, 29])]);
  out.floors = [out.floors[0], { ...out.floors[1], points: box(0, 0, 30, 30) },
    { id: 'canopy', levelId: 5, view: 'floor', structure: 'floor', thickness: 1, deck: true, deckDropIn: 9, points: box(30, 15, 34, 26) }];
  const [run] = (await draw(out, front)).edges;
  expect(run.length).toBe(2);
  expect(run[0].topFt).toBeCloseTo(plain.top + 2 / 12 + 3.5, 4);
  expect(run[0].topFt - run[0].bottomFt).toBeCloseTo(3.5 + 12.625 / 12, 2);
  const open = await draw(house(RAILS.map(r => ({ ...r, infill: 'glass' }))), front);
  expect(open.grey).toBeGreaterThan(1500);
  expect(plain.grey).toBeLessThan(open.grey / 8);
  const stone = await draw(house(RAILS.map(r => ({ ...r, solidFinish: 'ledgestone' }))), front);
  expect(stone.dark).toBeGreaterThan(plain.dark + 500);
  const s = await draw(house(), { id: 'S1', kind: 'section', startPt: { x: 15, z: -5 }, endPt: { x: 15, z: 40 }, dirVec: { x: 1, z: 0 } });
  const hit = JSON.parse(s.section).find(q => q.cut);
  expect(hit).toMatchObject({ id: 'railing-2' });
  expect(hit.top - hit.foot).toBeCloseTo(3.5 + 10 / 12, 3);
});

test('ROUGH 3D: a wall, not a frame -- its faces in the finish and colour picked, no balusters built for a swap', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const d = house(RAILS.map(r => ({ ...r, solidFinish: 'ledgestone', color: '#336699' })));
  const r = await page.evaluate(x => {
    const M = window.DraftHouseMesh, f = M.build(x).faces.filter(k => k.railingId != null);
    const ys = f.flatMap(k => k.pts.map(p => p.y));
    return { n: f.length, off: f.filter(k => k.off).length, tex: f.filter(k => k.finish === 'ledgestone' && k.tex).length,
      colours: [...new Set(f.map(k => k.colour.join()))], high: Math.max(...ys) - Math.min(...ys),
      deck: [...new Set(f.map(k => k.railDeckId))],
      out: Math.max(...f.flatMap(k => k.pts.map(p => p.x))) };
  }, d);
  expect(r.n).toBe(18);            // three runs: two faces, top, foot, two ends
  expect(r.off).toBe(0);
  expect(r.tex).toBe(6);
  expect(r.colours).toEqual(['51,102,153']);
  expect(r.high).toBeCloseTo(3.5 + 10 / 12, 3);
  expect(r.deck).toEqual(['dk']);
  expect(r.out).toBeCloseTo(25 + 2.75 / 12, 3);
});

test('MODEL: INFILL, SOLID WALL on the panel, its finish and thickness, one UNDO each', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await h.openEditor(page, { drawing: house(RAILS.map(({ infill, ...r }) => r)), url: '/MODEL.html?level=5&left=1&lpane=drafting' });
  await page.locator('#objprop-tab').click();
  await page.evaluate(() => { selection = [{ type: 'railing', item: drawing.railings[1] }]; renderObjProp(); paint(); });
  const panel = page.locator('#objprop');
  await expect(panel.locator('[data-railing-field="post"]')).toHaveCount(1);
  await panel.locator('[data-railing-infill="solid"]').click();
  const now = () => page.evaluate(() => { const { infill, solidIn, solidFinish } = drawing.railings[1]; return { infill, solidIn, solidFinish }; });
  expect(await now()).toEqual({ infill: 'solid' });
  await expect(panel.locator('[data-railing-field="post"]')).toHaveCount(0);
  await expect(panel.locator('[data-prop-row="style"]')).toHaveCount(0);
  await panel.locator('[data-railing-finish]').selectOption('ledgestone');
  const thick = panel.locator('[data-railing-field="solid"] input');
  await thick.fill('7 1/2'); await thick.press('Enter');
  expect(await now()).toEqual({ infill: 'solid', solidIn: 7.5, solidFinish: 'ledgestone' });
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await now()).toEqual({ infill: 'solid' });
  await page.keyboard.press('Control+z');
  expect(await now()).toEqual({});
  expect(errors).toEqual([]);
});
