// THE SUITE PLANNER ON A COMPILED PLAN, and LOCK (jb, 17 Dec 2026).
//
// "i have a 'complied plan' and when i upload it it places Phase 1 and Phase
// 2 together, but within Phase 1 and Phase 2 there are holograms placed ...
// in the compiled plan those are dropped off ... can we keep the multiple
// levels of holograms so the suites will also show up?"; "phase 2 is a
// sidewys T, but there is extra filled in lines that make it look like a
// large square building with a T inside it"; and "phase 1 is completed so
// we should have the ability to LOCK that phase one suites in so they can't
// be moved by the user".
//
// The site is proto/suite-planner-fixture.js buildCompiled: PHASE1 turned 90
// and slid to x 300 (its h1 stands 270..300 x 10..36, h2 and h3 stacked at
// 270..300 x 40..66), PHASE2 slid to z 200 with its h1 switched off. The
// arithmetic is proto/suite-plan-harness.js's; these check the page.
const { test, expect } = require('@playwright/test');
const { buildDrawing, buildCompiled } = require('../proto/suite-planner-fixture.js');

const fileOf = (drawing, name = 'COMPILED.draft') => ({
  name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(drawing)),
});
async function openPlanner(page) {
  await page.addInitScript(() => { delete window.showSaveFilePicker; });
  await page.goto('/suites/');
  await page.waitForFunction(() => document.body.dataset.plannerReady === '1');
}
async function openFile(page, drawing) {
  await page.setInputFiles('#file', fileOf(drawing));
  await page.waitForFunction(() => document.body.dataset.plannerLoaded === '1');
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}
// The whole site fits small; a test zooms in on a spot, 12 px to the foot.
async function look(page, x, z) {
  await page.evaluate(([x, z]) => {
    const P = window.DraftSuitePlanner;
    Object.assign(P.state.cam, { x, z, ppf: 12 });
    P.redraw();
  }, [x, z]);
}
async function at(page, levelId, x, z) {
  const box = await page.locator(`.floor[data-level="${levelId}"]`).boundingBox();
  const s = await page.evaluate(([l, p]) => window.DraftSuitePlanner.toS(l, p), [levelId, { x, z }]);
  return { x: box.x + s.x, y: box.y + s.y };
}
async function dragOnPlan(page, levelId, from, to) {
  const a = await at(page, levelId, from.x, from.z);
  const b = await at(page, levelId, to.x, to.z);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}
async function tap(page, levelId, x, z) {
  const a = await at(page, levelId, x, z);
  await page.mouse.click(a.x, a.y);
}
// PHASE1's own h1, inside the compiled file.
const insideH1 = page => page.evaluate(() => {
  const p1 = window.DraftSuitePlanner.state.saved.holograms[0];
  return { x: p1.source.holograms[0].x, z: p1.source.holograms[0].z, p1x: p1.x, locked: p1.locked };
});

test('a compiled plan shows the phases as buildings and the suites inside them, counted', async ({ page }) => {
  await openPlanner(page);
  await openFile(page, buildCompiled());
  await expect(page.locator('#buildings-group')).toBeVisible();
  await expect(page.locator('#buildings li')).toHaveCount(2);
  await expect(page.locator('#buildings li').nth(0)).toContainText('PHASE1');
  await expect(page.locator('#buildings li').nth(0)).toContainText('4 suites inside');
  await expect(page.locator('#buildings li').nth(1)).toContainText('3 suites inside');
  // The menu lists the suites, not the phases.
  await expect(page.locator('#types .type')).toHaveCount(2);
  await expect(page.locator('#types .type[data-type="1BD"] .ct')).toHaveText('×5');
  await expect(page.locator('#types .type[data-type="PHASE1"]')).toHaveCount(0);
  // Pointing at one names it and its building.
  const p = await at(page, 3, 285, 23);
  await page.mouse.move(p.x, p.y);
  await expect(page.locator('#status')).toContainText('1BD in PHASE1 on MAIN FL');
  // A plain building has no BUILDINGS group.
  await openFile(page, buildDrawing());
  await expect(page.locator('#buildings-group')).toBeHidden();
});

test('a suite inside a phase slides along its wall, written into that phase', async ({ page }) => {
  await openPlanner(page);
  await openFile(page, buildCompiled());
  await look(page, 285, 30);
  // PHASE1 is turned 90: its h1 slides along z. 2.5' toward h2 clicks the
  // last 1.5', as it does in PHASE1's own file (10 -> 14).
  await dragOnPlan(page, 3, { x: 285, z: 20 }, { x: 285, z: 22.5 });
  const h = await insideH1(page);
  expect(h.x).toBeCloseTo(14, 6);
  expect(h.p1x).toBe(300);
  await expect(page.locator('#status')).toContainText('clicked against its neighbour');
  await page.keyboard.press('Control+z');
  expect((await insideH1(page)).x).toBe(10);
});

// jb, 18 Dec 2026: "i can't move the suite to rest it outside the building
// to move stuff around and then put it back in and i can't seperate it from
// the exterior wall and move it to the other side and (autoflip it)".
test('a suite inside a phase pulls loose: parked outside, or let go by the far wall it turns and lines up there', async ({ page }) => {
  await openPlanner(page);
  await openFile(page, buildCompiled());
  await look(page, 280, 30);
  // Out past PHASE1's front wall: parked.
  await dragOnPlan(page, 3, { x: 285, z: 20 }, { x: 325, z: 20 });
  await expect(page.locator('#status')).toContainText('parked');
  let h = await insideH1(page);
  expect(h.z).toBeCloseTo(-40, 6);
  expect(h.p1x).toBe(300);
  await page.keyboard.press('Control+z');
  // To the back wall (x 238): turned about, lined up on it.
  await dragOnPlan(page, 3, { x: 285, z: 20 }, { x: 250, z: 20 });
  await expect(page.locator('#status')).toContainText('put on the wall there');
  const inner = await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[0].source.holograms[0]);
  expect(Number(inner.angleDeg)).toBe(180);
  const box = await page.evaluate(() => window.DraftSuitePlanner.state.plan.pieces.find(p => p.id === 'P1/h1' && p.levelId === 3).box);
  expect(box.x0).toBeCloseTo(238, 2);
  expect(box.x1).toBeCloseTo(268, 2);
});

test('FLIP, COPY / PASTE and CHANGE TO work on a suite inside a phase', async ({ page }) => {
  await openPlanner(page);
  await openFile(page, buildCompiled());
  await look(page, 285, 30);
  await tap(page, 3, 285, 23);
  await expect(page.locator('#sel-said')).toContainText('1BD in PHASE1 picked');
  await expect(page.locator('#change-to')).toBeVisible();
  await page.locator('#flip').click();
  await expect(page.locator('#status')).toContainText('flipped side to side');
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[0].source.holograms[0].flip)).toBe(true);
  await page.keyboard.press('Control+z');
  // Copied, and pasted into PHASE2 where its h1 is switched off.
  await tap(page, 3, 285, 23);
  await page.locator('#copy').click();
  await page.locator('#paste').click();
  await look(page, 23, 215);
  await tap(page, 3, 23, 215);
  await expect(page.locator('#status')).toContainText('put down on MAIN FL');
  const added = await page.evaluate(() => [...window.DraftSuitePlanner.state.sel][0]);
  expect(added.startsWith('P2/')).toBe(true);
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[1].source.holograms.length)).toBe(7);
  // CHANGE TO on the copy: it becomes a 2BD, still in PHASE2.
  await page.locator('#change-to button[data-change-to="2BD"]').click();
  await expect(page.locator('#status')).toContainText('changed to 2BD');
  expect(await page.evaluate(id => window.DraftSuitePlanner.state.plan.pieces.find(p => p.id === id).type, added)).toBe('2BD');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[1].source.holograms.length)).toBe(6);
});

test('LOCK on PHASE1 holds every suite in it; UNDO frees them; SAVE writes the lock', async ({ page }) => {
  await openPlanner(page);
  await openFile(page, buildCompiled());
  await page.locator('#buildings li').nth(0).locator('button').click();
  await expect(page.locator('#buildings li').nth(0)).toContainText('LOCKED');
  await expect(page.locator('#buildings li').nth(0).locator('button')).toHaveText('UNLOCK');
  await look(page, 285, 30);
  const cam = await page.evaluate(() => ({ ...window.DraftSuitePlanner.state.cam }));
  await dragOnPlan(page, 3, { x: 285, z: 20 }, { x: 285, z: 22.5 });
  expect((await insideH1(page)).x).toBe(10);
  await expect(page.locator('#status')).toContainText('PHASE1, which is locked');
  // The press did not pan the view either.
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.cam.z)).toBeCloseTo(cam.z, 6);
  // PHASE2's still slide.
  await look(page, 50, 215);
  await dragOnPlan(page, 3, { x: 50, z: 215 }, { x: 47, z: 215 });
  // (The press takes the top one of its stacked pair, h2 or h3.)
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[1].source.holograms
    .filter(h => h.id === 'h2' || h.id === 'h3').map(h => h.x).sort((a, b) => a - b)[0])).toBeCloseTo(37, 6);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const out = JSON.parse(require('fs').readFileSync(await download.path(), 'utf8'));
  expect(out.holograms[0].locked).toBe(true);
  expect(out.holograms[1].locked).toBeUndefined();
  // UNDO twice: PHASE2's slide, then the lock.
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect((await insideH1(page)).locked).toBeUndefined();
  await expect(page.locator('#buildings li').nth(0).locator('button')).toHaveText('LOCK');
});

test('LOCK on picked suites in a plain building: they stay put until unlocked', async ({ page }) => {
  await openPlanner(page);
  await openFile(page, buildDrawing());
  await tap(page, 3, 20, 15);
  await page.locator('#lock').click();
  await expect(page.locator('#lock')).toHaveText('UNLOCK');
  await expect(page.locator('#sel-said')).toContainText('LOCKED');
  await dragOnPlan(page, 3, { x: 20, z: 15 }, { x: 22.5, z: 15 });
  const x = () => page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[0].x);
  expect(await x()).toBe(10);
  await expect(page.locator('#status')).toContainText('press LOCK again to unlock');
  // A locked suite still copies; the copy is free.
  await page.locator('#copy').click();
  await expect(page.locator('#paste')).toBeEnabled();
  await page.locator('#lock').click();
  await expect(page.locator('#lock')).toHaveText('LOCK');
  await dragOnPlan(page, 3, { x: 20, z: 15 }, { x: 22.5, z: 15 });
  expect(await x()).toBeCloseTo(14, 6);
});

// ── THE FILE STAYS OPEN THROUGH A RELOAD (jb, 18 Dec 2026) ────────────────
//
// "when i press F5 the file that is loaded is removed and goes to empty ...
// can we make it so it stays in the browser unless the user opens a new one,
// or maybe close it out by different method" -- "or both".
const remembered = page => page.waitForFunction(() => document.body.dataset.plannerRemembered);
test('F5 opens the same file again, a slide not yet saved included; CLOSE puts it away for good', async ({ page }) => {
  await openPlanner(page);
  await openFile(page, buildCompiled());
  await remembered(page);
  await look(page, 285, 30);
  await dragOnPlan(page, 3, { x: 285, z: 20 }, { x: 285, z: 22.5 });
  expect((await insideH1(page)).x).toBeCloseTo(14, 6);
  await page.evaluate(() => { delete document.body.dataset.plannerRemembered; });
  await remembered(page);
  // A reload: no question asked, the file and its slide are back.
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.plannerLoaded === '1');
  await expect(page.locator('#file-name')).toHaveText('COMPILED.DRAFT');
  await expect(page.locator('#buildings li')).toHaveCount(2);
  expect((await insideH1(page)).x).toBeCloseTo(14, 6);
  await expect(page.locator('#status')).toContainText('opened again from last time, with your changes not yet saved');
  await expect(page.locator('#save')).toHaveClass(/lit/);
  // CLOSE asks about the unsaved slide; saying no keeps it open.
  page.once('dialog', d => d.dismiss());
  await page.locator('#close').click();
  await expect(page.locator('#file-name')).toHaveText('COMPILED.DRAFT');
  // Saying yes: an empty planner, and a reload stays empty.
  page.once('dialog', d => d.accept());
  await Promise.all([page.waitForEvent('load'), page.locator('#close').click()]);
  await page.waitForFunction(() => document.body.dataset.plannerRecalled === '1');
  await expect(page.locator('#drop-hint')).toBeVisible();
  await expect(page.locator('.floor')).toHaveCount(0);
  await expect(page.locator('#close')).toBeDisabled();
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.plannerRecalled === '1');
  await expect(page.locator('.floor')).toHaveCount(0);
});

test('OPEN FILE replaces the remembered one; a saved file closes without asking', async ({ page }) => {
  await openPlanner(page);
  await openFile(page, buildCompiled());
  await remembered(page);
  await page.evaluate(() => { delete document.body.dataset.plannerRemembered; });
  await page.setInputFiles('#file', fileOf(buildDrawing(), 'PHASE1.draft'));
  await page.waitForFunction(() => document.body.dataset.plannerRemembered);
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.plannerLoaded === '1');
  await expect(page.locator('#file-name')).toHaveText('PHASE1.DRAFT');
  await expect(page.locator('#status')).not.toContainText('not yet saved');
  let asked = false;
  page.once('dialog', d => { asked = true; d.accept(); });
  await Promise.all([page.waitForEvent('load'), page.locator('#close').click()]);
  expect(asked).toBe(false);
});

// ── DELETE (jb, 18 Dec 2026) ─────────────────────────────────────────────
//
// "can we allow the user to select a suite/hologram and then press DELETE or
// BACKSPACE to delete the hologram".
test('DELETE or BACKSPACE takes the picked suites out, inside a phase too; UNDO puts them back; a locked one stays', async ({ page }) => {
  await openPlanner(page);
  await openFile(page, buildDrawing());
  const ids = () => page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms.map(h => h.id).join(','));
  const all = await ids();
  // DELETE on h1.
  await tap(page, 3, 20, 15);
  await expect(page.locator('#delete-suite')).toBeEnabled();
  await page.keyboard.press('Delete');
  expect(await ids()).toBe(all.replace('h1,', ''));
  await expect(page.locator('#status')).toContainText('1BD deleted');
  await expect(page.locator('#save')).toHaveClass(/lit/);
  await page.keyboard.press('Control+z');
  expect(await ids()).toBe(all);
  // The button does the same.
  await tap(page, 3, 20, 15);
  await page.locator('#delete-suite').click();
  expect(await ids()).toBe(all.replace('h1,', ''));
  await page.keyboard.press('Control+z');
  // Locked: it stays.
  await tap(page, 3, 20, 15);
  await page.locator('#lock').click();
  await page.keyboard.press('Delete');
  expect(await ids()).toBe(all);
  await expect(page.locator('#status')).toContainText('locked');
  // Inside a phase, with BACKSPACE: out of PHASE1's copy, and back.
  await openFile(page, buildCompiled());
  await look(page, 285, 30);
  await tap(page, 3, 285, 23);
  await page.keyboard.press('Backspace');
  const inner = () => page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[0].source.holograms.map(h => h.id).join(','));
  expect(await inner()).not.toContain('h1');
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.plan.pieces.some(p => p.id === 'P1/h1'))).toBe(false);
  await page.keyboard.press('Control+z');
  expect(await inner()).toBe('h1,h2,h3,h4,h5,h6');
});
