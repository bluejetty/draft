// A GABLE WALL BUST INTO PIECES, MOVED, WITH ITS OWN BOTTOM AND THICKNESS
// (jb, 4 Dec 2026).
//
// "i'm trying to make something kindof like this - the upper roof i have
// 1/12 slope (not flat) and then i'd like to be able to 'break' the gable
// wall and move it around and change the 'bottom height' of the gable
// wall" -- "or BUST might be the proper word". jb's picks ("go"): bust and
// move on the ROOF and CEILING plans; a piece pushed out brings only its
// part of the roof edge; BOTTOM HEIGHT from MAIN FL 0'-0"; THICKNESS per
// piece.
//
// TIMBERHOUSE's porch roof (roof-64): its gable edge 2 out at x = 2, from
// z = -13 to z = 0.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const TIMBER = () => {
  const f = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));
  f.planTurn = 0;
  return f;
};
async function open(page, drawing, level = 7) {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing, url: `/MODEL.html?level=${level}&left=1&lpane=drafting` });
  await page.keyboard.press('0');
  await page.waitForTimeout(300);
  return h.planFrame(page);
}
const porch = page => page.evaluate(() => {
  const r = drawing.roofs.find(roof => roof.id === 'roof-64');
  return { points: r.points.map(p => [Math.round(p.x * 1000) / 1000, Math.round(p.z * 1000) / 1000]),
    edges: r.edges.slice(), edgeOverhang: r.edgeOverhang.slice(), edgeGableWall: r.edgeGableWall || null };
});
const drag = async (page, at, from, to) => {
  await page.mouse.move(...at(...from));
  await page.mouse.down();
  const [x1, y1] = at(...from), [x2, y2] = at(...to);
  for (let i = 1; i <= 8; i++) await page.mouse.move(x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8);
  await page.mouse.up();
  await page.waitForTimeout(150);
};
// Bust the porch gable at z = -9 and z = -4: three pieces.
async function bustPorch(page, at) {
  await page.mouse.click(...at(1.8, -6.5));
  await page.waitForTimeout(120);
  await expect(page.locator('[data-roof-wall="gable"]')).toHaveText('GABLE WALL');
  await page.locator('[data-gable-wall-bust]').click();
  await page.mouse.click(...at(1.8, -9));
  await page.mouse.click(...at(1.8, -4));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(120);
}

test('BUST GABLE WALL puts nodes on the gable where it is clicked; each piece is a gable of its own', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  await bustPorch(page, at);
  const now = await porch(page);
  expect(now.points).toEqual([[-1, 0], [-1, -13], [2, -13], [2, -9], [2, -4], [2, 0]]);
  expect(now.edges).toEqual(['joint', 'eave', 'gable', 'gable', 'gable', 'eave']);
  // Three bands on the porch now, one per piece.
  const bands = await page.evaluate(() => gableWallBands().filter(b => b.roof.id === 'roof-64').map(b => b.index));
  expect(bands).toEqual([2, 3, 4]);
  expect(errors).toEqual([]);
});

test('a piece dragged out brings its own part of the roof edge with it; one UNDO puts it back', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  await bustPorch(page, at);
  const busted = await porch(page);
  // Press the middle piece's band and drag it a foot out.
  await page.mouse.click(...at(-20, -30));
  await drag(page, at, [1.8, -6.5], [2.8, -6.5]);
  const now = await porch(page);
  expect(now.points).toEqual([[-1, 0], [-1, -13], [2, -13], [2, -9], [3, -9], [3, -4], [2, -4], [2, 0]]);
  expect(now.edges).toEqual(['joint', 'eave', 'gable', 'gable', 'gable', 'gable', 'gable', 'eave']);
  expect(await page.evaluate(() => roofEdgeIdx)).toBe(4);
  // And back in line (SNAP off, so the deck below catches nothing): the
  // returns go, the bust nodes stay.
  await page.evaluate(() => { snapOn = false; });
  await drag(page, at, [2.8, -6.5], [1.8, -6.5]);
  expect((await porch(page)).points).toEqual(busted.points);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect((await porch(page)).points).toEqual(now.points);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect((await porch(page)).points).toEqual(busted.points);
  expect(errors).toEqual([]);
});

test('BOTTOM HEIGHT and THICKNESS go on the piece and its returns; the band draws the thickness', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  await bustPorch(page, at);
  await page.mouse.click(...at(-20, -30));
  await drag(page, at, [1.8, -6.5], [2.8, -6.5]);
  // BOTTOM reads inches off the bottom of the fascia (jb, 4 Dec 2026).
  const bottom = page.locator('[data-roof-field^="bottom (from bottom of fascia"]');
  await expect(bottom).toHaveValue('');
  await expect(bottom).toHaveAttribute('placeholder', 'AT THE PLATE');
  const fascia = await page.evaluate(() => roofFasciaBottomFt(drawing.roofs.find(r => r.id === 'roof-64'), roofEdgeIdx));
  await bottom.fill('-12');
  await bottom.press('Enter');
  await page.waitForTimeout(150);
  const thick = page.locator('[data-roof-field="thickness, in"]');
  await thick.fill('16');
  await thick.press('Enter');
  await page.waitForTimeout(150);
  const now = await porch(page);
  const piece = { bottom: fascia - 1, thick: 16 };
  const got = now.edgeGableWall.map(e => (e ? { bottom: Math.round(e.bottom * 1e4) / 1e4, thick: e.thick } : null));
  const want = { bottom: Math.round(piece.bottom * 1e4) / 1e4, thick: 16 };
  expect(got).toEqual([null, null, null, want, want, want, null, null]);
  const band = await page.evaluate(() => {
    const b = gableWallBands().find(x => x.roof.id === 'roof-64' && x.index === 4);
    return Math.hypot(b.quad[3].x - b.quad[0].x, b.quad[3].z - b.quad[0].z);
  });
  expect(band).toBeCloseTo(16 / 12, 4);
  // BOTTOM AT THE PLATE clears the bottom, keeps the thickness.
  await page.locator('[data-gable-wall-at-plate]').click();
  await page.waitForTimeout(150);
  const cleared = (await porch(page)).edgeGableWall;
  expect(cleared[4]).toEqual({ thick: 16 });
  // It saves and opens again.
  const saved = await page.evaluate(() => window.DraftDrawingFormat.roofs([drawing.roofs.find(r => r.id === 'roof-64')],
    new Set((drawing.levels || []).map(l => l.id)))[0].edgeGableWall);
  expect(saved[4]).toEqual({ thick: 16 });
  expect(errors).toEqual([]);
});

test('a middle piece SET BACK under the roof stands square; the pieces beside it do not slant to meet it', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const f = TIMBER();
  const r = f.roofs.find(roof => roof.id === 'roof-64');
  // The porch gable already bust at z = -9 and z = -4, the middle piece
  // 1'-6" in under the roof (typed SET BACK: the roof edge stays).
  r.points = [[-1, 0], [-1, -13], [2, -13], [2, -9], [2, -4], [2, 0]].map(([x, z]) => ({ x, z }));
  r.edges = ['joint', 'eave', 'gable', 'gable', 'gable', 'eave'];
  r.edgeOverhang = [0, 0, 0, 1.5, 0, 0];
  await open(page, f);
  const lines = await page.evaluate(() => {
    const roof = drawing.roofs.find(x => x.id === 'roof-64');
    const G = window.DraftGeometry2D;
    const pts = roof.points.map(p => ({ x: p.x, z: p.z }));
    return [2, 3, 4].map(i => G.roofEdgeWallLine(pts, roof.edgeOverhang, i))
      .map(l => [l.a.x, l.a.z, l.b.x, l.b.z].map(v => Math.round(v * 1000) / 1000));
  });
  expect(lines[0]).toEqual([2, -13, 2, -9]);
  expect(lines[1]).toEqual([0.5, -9, 0.5, -4]);
  expect(lines[2]).toEqual([2, -4, 2, 0]);
  // The ROOF plan bands stand on those lines.
  const bands = await page.evaluate(() => gableWallBands()
    .filter(b => b.roof.id === 'roof-64')
    .map(b => [b.index, ...[b.a.x, b.a.z, b.b.x, b.b.z].map(v => Math.round(v * 1000) / 1000)]));
  const side = bands.find(b => b[0] === 2);
  expect(side[1]).toBe(2);
  expect(side[3]).toBe(2);
  const mid = bands.find(b => b[0] === 3);
  expect(mid[1]).toBe(0.5);
  expect(mid[3]).toBe(0.5);
  expect(errors).toEqual([]);
});
