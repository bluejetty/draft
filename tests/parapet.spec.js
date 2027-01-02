// PARAPETS (jb, 2 Jan 2027: "oh ya parapets and drains also a good idea").
// A roof edge, eave or gable, whose wall carries on up past the roof: 2'-0"
// to start, level all round, the wall's own finish outside and a PFM cap
// flashing on top, on the elevations, sections, roof plan and in 3D.
const { test, expect } = require('@playwright/test');
const H = require('../proto/harness-env.js');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const CORNERS = [[0, 0], [36, 0], [36, 26], [0, 26]];
// A 36 x 26 box under a 1/4" in 12 roof, its low side on edge 0.
const flat = (parapets = null, more = {}) => {
  const ring = (from, levelId, view, wallType, topHeight) => CORNERS.map((c, i) => ({
    id: `w${from + i}`, start: P(...c), end: P(...CORNERS[(i + 1) % 4]), levelId, view, wallType,
    baseHeight: 0, topHeight, refLine: 'left', ...(view === 'plan' ? { finish: 'steel_v' } : {}) }));
  return { version: 1,
    levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -9 }],
    walls: [...ring(0, 3, 'plan', 'stud_2x6', 97.125 / 12), ...ring(10, 1, 'foundation', 'concrete_8', 8)],
    outlines: [],
    roofs: [{ id: 'r1', levelId: 7, sourceLevelId: 3, pitch: 0.25, overhang: 0, roofing: 'membrane',
      points: CORNERS.map(c => P(...c)), edges: ['eave', 'gable', 'gable', 'gable'], follows: 'none',
      ...(parapets ? { edgeGableWall: parapets.map(v => (v ? { parapet: v } : null)) } : {}), ...more }] };
};
const ROOF_HIGH = 26 * 0.25 / 12;
const r3 = v => Math.round(v * 1000) / 1000;

test('the parapets stand level all round, over the highest the roof comes to, and meet at mitred corners', () => {
  const win = H.loadDraftModules();
  const G = win.DraftGeometry2D;
  const roofOf = d => H.buildEnv(win, d).roofs()[0];
  const all = G.roofParapets(roofOf(flat([24, 24, 24, 24])));
  expect(all.map(p => p.index)).toEqual([0, 1, 2, 3]);
  all.forEach(p => expect(p.top).toBeCloseTo(ROOF_HIGH + 2, 3));
  expect(all[0].low).toBeCloseTo(0, 3);
  expect(all.every(p => !p.free[0] && !p.free[1])).toBe(true);
  // 5 1/2" thick, in from the roof's edge, the corner shared.
  expect([all[0].ia.x, all[0].ia.z].map(r3)).toEqual([0.458, 0.458]);
  expect([all[3].ib.x, all[3].ib.z].map(r3)).toEqual([0.458, 0.458]);
  // The low side left open: its neighbours run out square to the edge.
  const three = G.roofParapets(roofOf(flat([0, 30, 24, 24])));
  expect(three.map(p => p.index)).toEqual([1, 2, 3]);
  expect(three[0].free).toEqual([true, false]);
  expect(r3(three[0].ia.z)).toBe(0);
  expect(three[0].top - three[1].top).toBeCloseTo(0.5, 6);
  expect(G.roofParapets(roofOf(flat()))).toEqual([]);
});

test('the elevations: one wall up to a cap on top, no roof line through it, and the view makes room', () => {
  const win = H.loadDraftModules();
  const paint = (d, id) => {
    const env = H.buildEnv(win, d);
    return H.paintElevation(win, env, H.standardElevationCuts(env).find(c => c.id === id), { finishes: true });
  };
  const lines = p => p.strokes.filter(s => s.ink !== '#fff').flatMap(s => s.pts.slice(1).map((b, i) => ({ a: s.pts[i], b, w: s.w })))
    .filter(l => !l.b.move);
  const eave = 97.125 / 12 + 5.5 / 12;
  const capY = eave + ROOF_HIGH + 2;
  // The roof's own outline is the heavy one (1.5).
  const outline = p => lines(p).filter(l => l.w === 1.5 && Math.abs(l.a.u - l.b.u) > 10 && l.a.e > eave - 0.05 && l.a.e < eave + 1);
  ['E1', 'E2', 'E3', 'E4'].forEach(id => {
    const open = paint(flat(), id), on = paint(flat([24, 24, 24, 24]), id);
    expect(outline(open).length, `${id} plain roof`).toBeGreaterThan(0);
    expect(outline(on), `${id} roof line`).toEqual([]);
    expect(on.yTop, `${id} room`).toBeGreaterThan(capY + 1);
  });
  // The steel's ribs are drawn once over the wall and once over the parapet,
  // each in its own stretch: the clip of the second starts at its foot.
  const three = paint(flat([0, 24, 24, 24]), 'E3');
  expect(outline(three).length).toBeGreaterThan(0);
});

test('a section cuts the parapet: from the plate to its top, its own thickness; the far ones show behind', async ({ page }) => {
  await page.goto('/EXTFINISH.html');
  await page.waitForFunction(() => window.DraftCutView && window.DraftCutViewEnv);
  const cuts = await page.evaluate(d => {
    const env = DraftCutViewEnv.buildCutViewEnv(d, DraftDrawingFormat.levels(d.levels));
    const c = document.createElement('canvas'); c.width = 900; c.height = 600;
    DraftCutView.drawCutView(env, c.getContext('2d'), 900, 600, { id: 1, name: 'S1', elev: 0, levelId: 3,
      startPt: { x: 18, z: -4 }, endPt: { x: 18, z: 30 }, dirVec: { x: 1, z: 0 } }, {});
    return JSON.parse(c.getAttribute('data-section-parapets'));
  }, flat([24, 24, 24, 24]));
  expect(cuts.map(c => c.edge).sort()).toEqual([0, 2]);
  cuts.forEach(c => {
    expect(c.hi - c.lo).toBeCloseTo(5.5 / 12, 3);
    expect(c.foot).toBeCloseTo(97.125 / 12, 2);
    expect(c.top).toBeCloseTo(97.125 / 12 + 5.5 / 12 + ROOF_HIGH + 2, 2);
  });
});

test('ROUGH 3D: the wall carries on up in its steel, the cap in its own colour', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const read = d => page.evaluate(x => {
    const m = DraftHouseMesh.build(x);
    const g = m.faces.filter(f => f.kind === 'gable' && f.finish === 'steel_v');
    const cap = m.faces.filter(f => f.colour.join() === '59,63,66' && f.kind === 'fascia');
    const ys = m.faces.filter(f => f.kind !== 'ground').flatMap(f => f.pts.map(p => p.y));
    return { walls: g.length, parapets: m.counts.parapets || 0, caps: cap.length, top: Math.max(...ys),
      steelTop: Math.max(...g.flatMap(f => f.pts.map(p => p.y))) };
  }, d);
  const on = await read(flat([24, 24, 24, 24], { capColor: '#3b3f42' }));
  expect(on.parapets).toBe(4);
  expect(on.walls).toBe(4);
  expect(on.caps).toBeGreaterThanOrEqual(24);
  expect(on.top).toBeCloseTo(97.125 / 12 + 5.5 / 12 + ROOF_HIGH + 2, 2);
  expect(on.top - on.steelTop).toBeLessThan(0.3);
  expect((await read(flat())).parapets).toBe(0);
});

test('MODEL: PARAPET ON at 2\'-0", type a height, ALL EDGES, a cap colour; the overhang comes in; it saves; NONE takes them off', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const d = flat(null, { overhang: 2, edgeOverhang: [2, 2, 2, 2] });
  d.roofs[0].points = [P(-2, -2), P(38, -2), P(38, 28), P(-2, 28)];
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing: d, url: '/MODEL.html?level=7&left=1&lpane=drafting' });
  await page.keyboard.press('0');
  await page.waitForTimeout(300);
  await page.locator('#objprop-tab').click();
  await page.evaluate(() => { selection = [{ type: 'roof', item: drawing.roofs[0] }]; roofEdgeIdx = 0; renderObjProp(); });
  const roof = () => page.evaluate(() => { const r = drawing.roofs[0]; return { pts: r.points.map(p => [p.x, p.z]), overs: r.edgeOverhang, walls: r.edgeGableWall || null, cap: r.capColor || null }; });
  const row = page.locator('#objprop [data-parapet]');
  await expect(row.locator('[data-prop-value="off"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#objprop [data-parapet-height]')).toHaveCount(0);
  await row.locator('[data-prop-value="on"]').click();
  let now = await roof();
  expect(now.walls).toEqual([{ parapet: 24 }, null, null, null]);
  expect(now.overs).toEqual([0, 2, 2, 2]);
  const field = page.locator('#objprop [data-parapet-height] input');
  await field.fill('3-6');
  await field.press('Enter');
  expect((await roof()).walls[0]).toEqual({ parapet: 42 });
  await page.locator('#objprop [data-parapet-all]').click();
  now = await roof();
  expect(now.walls).toEqual([42, 42, 42, 42].map(parapet => ({ parapet })));
  expect(now.pts).toEqual([[0, 0], [36, 0], [36, 26], [0, 26]]);
  expect(await page.evaluate(() => gableWallBands().filter(b => b.parapet).length)).toBe(4);
  await page.locator('#objprop [data-parapet-cap] [data-prop-value]').nth(2).click();
  const cap = (await roof()).cap;
  expect(cap).toMatch(/^#[0-9a-f]{6}$/);
  // What the save keeps: the heights and the cap's colour.
  const kept = await page.evaluate(() => { const r = DraftDrawingFormat.roofs(JSON.parse(JSON.stringify(drawing.roofs)), new Set(drawing.levels.map(l => l.id)))[0];
    return [r.edgeGableWall, r.capColor]; });
  expect(kept).toEqual([[42, 42, 42, 42].map(parapet => ({ parapet })), cap]);
  await page.locator('#objprop [data-parapet-none]').click();
  now = await roof();
  expect(now.walls).toBeNull();
  expect(now.cap).toBeNull();
  await page.keyboard.press('Control+z');
  expect((await roof()).walls).toEqual([42, 42, 42, 42].map(parapet => ({ parapet })));
  expect(errors).toEqual([]);
});
