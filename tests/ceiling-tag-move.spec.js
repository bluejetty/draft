// A TRAY'S WORDS PICKED, MOVED AND SIZED (jb, 21 Dec 2026: "i'd like to be
// able to select and move over the TRAY ceiling text, currently i can't
// seem to grab or move it" + "allow the user to change the size of the
// text for TRAY CEILING ... in OBJ PROP"). A press on the tag on the
// CEILING or ROOF plan picks the tray and a drag moves the words alone
// (tagX / tagZ on its ceiling record); OBJ / PROP's TEXT row sizes them,
// TEXT BACK puts them back. One UNDO each.
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const h = require('./helpers');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-movie-2storey-garage.draft');
const sq = (x0, z0, x1, z1) => [{ x: x0, y: 0, z: z0 }, { x: x1, y: 0, z: z0 }, { x: x1, y: 0, z: z1 }, { x: x0, y: 0, z: z1 }];
const FILE = () => {
  const d = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const roofAt = d.levels.findIndex(l => Number(l.id) === 7);
  d.levels.splice(roofAt + 1, 0, { id: 6, name: 'CEILING', elev: d.levels[roofAt].elev, visible: true });
  d.shapes = [
    { id: 'tray', levelId: 6, points: sq(-25, 5, -15, 15), layer: 'SHAPE', ceiling: { kind: 'tray', edges: 'raise', riseIn: 12 } },
  ];
  return d;
};
const tray = page => page.evaluate(() => {
  const s = drawing.shapes.find(x => x.id === 'tray');
  return { points: s.points.map(p => [p.x, p.z]), ceiling: { ...s.ceiling } };
});
const hits = page => page.evaluate(() => ceilingTagHits.map(b => ({ ...b })));

for (const level of [6, 7]) {
  test(`level ${level}: press the TRAY CEILING words, drag them; the shape stays; UNDO`, async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await h.openEditor(page, { drawing: FILE(), url: `/MODEL.html?right=1&level=${level}`, webgl: false });
    await page.keyboard.press('0');
    await page.waitForTimeout(200);
    const f = await h.planFrame(page);
    const before = await tray(page);
    const [box] = await hits(page);
    expect(box).toBeTruthy();
    const rect = await page.locator('#plan').boundingBox();
    const sx = rect.x + (box.x0 + box.x1) / 2, sy = rect.y + (box.y0 + box.y1) / 2;
    // 3 ft to the right and 2 ft down on the plan.
    const [ax, ay] = f.at(-20, 10), [bx, by] = f.at(-17, 12);
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(sx + (bx - ax) / 2, sy + (by - ay) / 2, { steps: 4 });
    await page.mouse.move(sx + (bx - ax), sy + (by - ay), { steps: 4 });
    await page.mouse.up();
    const after = await tray(page);
    expect(after.points).toEqual(before.points);
    expect(Math.abs(after.ceiling.tagX - 3)).toBeLessThan(0.1);
    expect(Math.abs(after.ceiling.tagZ - 2)).toBeLessThan(0.1);
    const picked = await page.evaluate(() => selection.map(s => s.item.id));
    expect(picked).toEqual(['tray']);
    const [moved] = await hits(page);
    expect(moved.x0).toBeGreaterThan(box.x0 + 10);
    await page.keyboard.press('Control+z');
    expect((await tray(page)).ceiling.tagX).toBeUndefined();
  });
}

test('OBJ / PROP TEXT: bigger, TEXT BACK; kept through save and kind changes', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?left=1&level=6', webgl: false });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  const [box] = await hits(page);
  const rect = await page.locator('#plan').boundingBox();
  await page.mouse.click(rect.x + (box.x0 + box.x1) / 2, rect.y + (box.y0 + box.y1) / 2);
  await page.evaluate(() => { if (typeof renderObjProp === 'function') renderObjProp(); });
  const more = page.locator('[data-ceiling-text-step="1"]:visible').first();
  await expect(more).toBeVisible();
  await more.click();
  await more.click();
  expect((await tray(page)).ceiling.tagSize).toBe(1.5);
  await expect(page.locator('[data-ceiling-text-size]:visible').first()).toHaveText('150%');
  const [big] = await hits(page);
  expect(big.x1 - big.x0).toBeGreaterThan((box.x1 - box.x0) * 1.3);
  // DROP EDGES keeps the size.
  await page.locator('[data-ceiling-edges="drop"]:visible').first().click();
  expect((await tray(page)).ceiling.tagSize).toBe(1.5);
  // The format keeps it; 100% carries no key.
  const kept = await page.evaluate(() => window.DraftDrawingFormat.ceilingOf(drawing.shapes[0].ceiling));
  expect(kept.tagSize).toBe(1.5);
  expect(await page.evaluate(() => window.DraftDrawingFormat.ceilingOf({ kind: 'tray', tagSize: 1 }).tagSize)).toBeUndefined();
  await page.locator('[data-ceiling-text-back]:visible').first().click();
  expect((await tray(page)).ceiling.tagSize).toBeUndefined();
});
