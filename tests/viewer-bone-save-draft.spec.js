// SAVE .draft FILE on the bone's menu (jb, 7 Dec 2026: "can we leave that one
// and also add one to the BONE menu down there for SAVE .draft FILE"). The
// same save as the EXT FINISH panel's, free: the drafter's own house saves
// its EXT FINISH changes into the .draft (SAVE TO DRAWING), or as it is when
// nothing changed; a customer's locked copy saves their choices and stays
// locked (SAVE MY CHOICES). No bone is taken.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');
const CODE = 'STANDIN-PAD-CODE';

async function viewer(p, opts = {}) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(o => {
    try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; }
    if (o.pad) localStorage.setItem('draft.notepad', o.pad);
  }, { pad: opts.pad || null });
  await p.setViewportSize({ width: 1366, height: 720 });
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  return errors;
}
async function openFile(p, file) {
  await p.evaluate(() => { delete document.body.dataset.loaded; });
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
}
const bones = p => p.evaluate(() => DraftBoneWallet.read().balance);
const saveLine = p => p.locator('#spend [data-spend="draft"]');
async function saveFromBone(p) {
  await p.click('#bone-foot');
  await expect(p.locator('#spend')).toBeVisible();
  await expect(saveLine(p)).toBeEnabled();
  await expect(saveLine(p).locator('span')).toHaveText('free');
  const [dl] = await Promise.all([p.waitForEvent('download'), saveLine(p).click()]);
  await expect(p.locator('#spend-note')).toContainText('Saved');
  await expect(p.locator('#spend')).toBeVisible();
  return JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
}

test('the bone menu has SAVE .draft FILE, free; with nothing changed the drawing saves as it is', async ({ page: p }) => {
  const errors = await viewer(p);
  await p.click('#bone-foot');
  await expect(saveLine(p)).toBeDisabled();
  await p.click('#spend-close');
  await openFile(p, FIXTURE);
  const was = await bones(p);
  const saved = await saveFromBone(p);
  expect(saved.walls.length).toBe(JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).walls.length);
  expect(await bones(p)).toBe(was);
  expect(errors).toEqual([]);
});

test('EXT FINISH changes on your own house save into the .draft from the bone menu', async ({ page: p }) => {
  const errors = await viewer(p);
  await openFile(p, FIXTURE);
  await p.click('#extfin-open');
  await p.evaluate(() => {
    const q = DraftViewerExtFinish.pieces().find(x => /^RIGHT WALL · MAIN FL · SIDING$/.test(x.name));
    DraftViewerExtFinish.select(q.id);
  });
  await p.click('#extfin-all');
  await p.click('#extfin-mats [data-material="brick"]');
  await p.click('#extfin-close');
  const was = await bones(p);
  const saved = await saveFromBone(p);
  const finishes = saved.walls.flatMap(w => (w.finishBands || []).map(b => b.finishId));
  expect(finishes).not.toContain('siding_h');
  expect(await p.evaluate(() => Number(document.body.dataset.savedToDrawing))).toBeGreaterThan(0);
  expect(await bones(p)).toBe(was);
  expect(errors).toEqual([]);
});

test('a locked customer copy saves with the choices in it and stays locked', async ({ page: p, browser }, info) => {
  test.setTimeout(180000);
  // jb's side: the locked copy.
  const ctx = await browser.newContext();
  const j = await ctx.newPage();
  await viewer(j, { pad: CODE });
  await openFile(j, FIXTURE);
  await j.evaluate(() => DraftProfileManager.saveActive(DraftProfileManager.createPackage('settings', null, { model: { drafter: { name: 'TEST DRAFTER', email: 'drafter@example.com' } } })));
  await j.evaluate(async code => { DraftLockedCopy.trust(await DraftLockedCopy.checkOf(code)); await DraftViewer.showLockSave(); }, CODE);
  const [got] = await Promise.all([j.waitForEvent('download'), j.click('#lock-save')]);
  const locked = info.outputPath(path.basename(FIXTURE));
  await got.saveAs(locked);
  await ctx.close();

  const errors = await viewer(p);
  await openFile(p, locked);
  const wall = (await p.evaluate(() => DraftViewerExtFinish.pieces())).find(q => q.cat === 'wall' && q.finish === 'siding_h');
  await p.click('#extfin-open');
  await p.evaluate(id => DraftViewerExtFinish.select(id), wall.id);
  await p.click('#extfin-mats [data-material="brick"]');
  await p.click('#extfin-close');
  const was = await bones(p);
  const saved = await saveFromBone(p);
  expect(saved.customer && saved.customer.edits.length).toBeGreaterThan(0);
  expect(saved.walls).toBeUndefined();
  expect(await p.evaluate(() => !!DraftViewer.state.lockedFile)).toBe(true);
  expect(await bones(p)).toBe(was);
  expect(errors).toEqual([]);
});
