// EXT FINISH ON THE 3D PAGE (jb, 3 Dec 2026: "change the finishes either ALL
// a certain type change or change induvidual peices"; "even slicker ...
// super simple for the user"; "ipad friendly").
//
// viewer/ext-finish.js: tap a part of the house, it is named in words, pick a
// material and a colour; THIS PIECE or ALL of that finish; UNDO; RESET TO
// ORIGINAL. Same on a locked copy (locked-copy.js), which has no drawing.
const { test, expect } = require('@playwright/test');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');
const CODE = 'STANDIN-PAD-CODE';

async function viewer(p, opts = {}) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(code => {
    try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; }
    if (code) localStorage.setItem('draft.notepad', code);
  }, opts.pad || null);
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  return errors;
}

async function openFile(p, file) {
  await p.evaluate(() => { delete document.body.dataset.loaded; });
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
}

// Every outside face's finish and colour, by face number.
const looks = p => p.evaluate(() => DraftViewer.state.whole.faces.map(f => `${typeof f.finish === 'string' ? f.finish : ''}|${(f.colour || []).join(',')}`));

test('tap a wall, change THIS PIECE, ALL of its finish, UNDO and RESET', async ({ page: p }) => {
  const errors = await viewer(p);
  await openFile(p, FIXTURE);
  await expect(p.locator('#extfin-open')).toBeEnabled();
  const pieces = await p.evaluate(() => DraftViewerExtFinish.pieces());
  const names = pieces.map(q => q.name);
  for (const n of ['WINDOW FRAMES', 'FRONT DOOR']) expect(names).toContain(n);
  // A fascia board and a soffit each a piece of its own (jb, 7 Dec 2026).
  expect(names.some(n => /^(FRONT|BACK|LEFT|RIGHT) (EAVE|GABLE · (LEFT|RIGHT) RAKE)/.test(n))).toBe(true);
  expect(pieces.some(q => q.cat === 'soffit')).toBe(true);
  expect(names.some(n => /^FRONT WALL · MAIN FL/.test(n))).toBe(true);
  expect(names.some(n => /^ROOF · (LEFT|RIGHT)/.test(n))).toBe(true);
  expect(new Set(names).size).toBe(names.length);

  await p.click('#extfin-open');
  await expect(p.locator('#extfin')).toBeVisible();
  await expect(p.locator('#extfin-hint')).toBeVisible();
  const before = await looks(p);

  // A siding wall with others of its finish.
  const wall = pieces.find(q => q.cat === 'wall' && q.finish === 'siding_h' && pieces.filter(o => o.finish === 'siding_h').length > 1);
  await p.evaluate(id => DraftViewerExtFinish.select(id), wall.id);
  await expect(p.locator('#extfin-name')).toHaveText(wall.name);
  // ALL is the wall's FINISH number (jb, 6 Dec 2026): every level part on it.
  await expect(p.locator('#extfin-all')).toHaveText(`CHANGE FINISH ${wall.no} (${pieces.filter(o => o.cat === 'wall' && o.layer === 'level' && o.no === wall.no).length})`);
  await p.click('#extfin-mats [data-material="brick"]');
  const one = await looks(p);
  const changedOne = one.map((l, i) => (l !== before[i] ? i : -1)).filter(i => i >= 0);
  expect(changedOne.length).toBe(wall.faces);
  expect(changedOne.every(i => one[i].startsWith('brick|156,74,52'))).toBe(true);
  // THIS PIECE took a number of its own.
  await expect(p.locator('#extfin-now')).toHaveText(/^Now: FINISH \d+ · brick · #9c4a34$/);
  await expect(p.locator('#extfin-now')).not.toHaveText(`Now: FINISH ${wall.no} · brick · #9c4a34`);
  expect(await p.evaluate(() => DraftViewerExtFinish.edits().length)).toBe(wall.faces);
  // A colour on top, then UNDO twice: back where it started.
  await p.click('#extfin-colours [data-colour="#7a3b2e"]');
  expect((await looks(p)).filter(l => l.startsWith('brick|122,59,46')).length).toBe(wall.faces);
  await p.click('#extfin-undo');
  expect(await looks(p)).toEqual(one);
  await p.click('#extfin-undo');
  expect(await looks(p)).toEqual(before);
  await expect(p.locator('#extfin-undo')).toBeDisabled();

  // ALL: every wall part still in siding goes stucco.
  await p.click('#extfin-all');
  await p.click('#extfin-mats [data-material="stucco"]');
  // (The level parts: the upright strips keep their own, unpainted.)
  const after = (await p.evaluate(() => DraftViewerExtFinish.pieces())).filter(q => q.layer !== 'upright');
  const was = pieces.filter(q => q.layer !== 'upright');
  expect(after.filter(q => q.finish === 'siding_h')).toEqual([]);
  expect(after.filter(q => q.cat === 'wall' && q.finish === 'stucco').length)
    .toBe(was.filter(q => q.cat === 'wall' && (q.finish === 'siding_h' || q.finish === 'stucco')).length);
  // Nothing else moved: roofs, doors and the other finishes are as drawn.
  expect(after.filter(q => q.cat !== 'wall')).toEqual(was.filter(q => q.cat !== 'wall'));

  // A roof colour.
  const roof = pieces.find(q => q.cat === 'roof');
  await p.evaluate(id => DraftViewerExtFinish.select(id), roof.id);
  await expect(p.locator('#extfin-mats')).toBeHidden();
  await p.click('#extfin-colours [data-colour="#7a3b2e"]');
  expect((await p.evaluate(() => DraftViewerExtFinish.pieces())).find(q => q.id === roof.id).colour).toBe('#7a3b2e');

  await p.click('#extfin-reset');
  expect(await looks(p)).toEqual(before);
  expect(await p.evaluate(() => DraftViewerExtFinish.edits())).toEqual([]);
  await expect(p.locator('#extfin-reset')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('a tap on the house picks the part under it; a drag turns the house and picks nothing', async ({ page: p }) => {
  const errors = await viewer(p);
  await openFile(p, FIXTURE);
  await p.click('#extfin-open');
  const stage = await p.locator('#stage').boundingBox();
  // Walk a grid of taps until one lands on a part; it must be the part the
  // ray hits.
  let got = null;
  for (let gy = 0.35; gy <= 0.75 && !got; gy += 0.05) {
    for (let gx = 0.3; gx <= 0.7 && !got; gx += 0.05) {
      const x = stage.x + stage.width * gx, y = stage.y + stage.height * gy;
      await p.mouse.click(x, y);
      const r = await p.evaluate(([cx, cy]) => {
        const st = DraftViewer.state, r = document.getElementById('stage').getBoundingClientRect();
        const hit = window.DraftViewerCamera.rayHit(st.camera, st.shown, cx - (r.left + r.width / 2), cy - (r.top + r.height / 2), r.height);
        return { picked: DraftViewerExtFinish.picked(), kind: hit && hit.face.kind };
      }, [x, y]);
      if (r.picked != null) got = r;
    }
  }
  expect(got).not.toBeNull();
  expect(['finish', 'gable', 'roof', 'fascia', 'soffit', 'door', 'frame']).toContain(got.kind);
  await expect(p.locator('#extfin-body')).toBeVisible();
  await expect(p.locator('#extfin-colours button')).toHaveCount(8);
  // The light on the part is drawn.
  const lit = await p.evaluate(() => {
    const c = document.getElementById('extfin-hl');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n += 1;
    return n;
  });
  expect(lit).toBeGreaterThan(50);

  // A drag: the camera turns, the pick stays as it was.
  const was = await p.evaluate(() => ({ yaw: DraftViewer.state.camera.yaw, picked: DraftViewerExtFinish.picked() }));
  await p.mouse.move(stage.x + stage.width * 0.5, stage.y + stage.height * 0.5);
  await p.mouse.down();
  await p.mouse.move(stage.x + stage.width * 0.2, stage.y + stage.height * 0.5, { steps: 6 });
  await p.mouse.up();
  const now = await p.evaluate(() => ({ yaw: DraftViewer.state.camera.yaw, picked: DraftViewerExtFinish.picked() }));
  expect(now.yaw).not.toBe(was.yaw);
  expect(now.picked).toBe(was.picked);
  expect(errors).toEqual([]);
});

test('a locked copy has the same parts and changes the same way', async ({ page: p, browser }, info) => {
  test.setTimeout(120000);
  await viewer(p, { pad: CODE });
  await openFile(p, FIXTURE);
  const pieces = await p.evaluate(() => DraftViewerExtFinish.pieces());
  await p.evaluate(async code => {
    DraftLockedCopy.trust(await DraftLockedCopy.checkOf(code));
    // A drafter email in SETTINGS, so SAVE .DRAFT does not ask for one.
    DraftProfileManager.saveActive(DraftProfileManager.createPackage('settings', null, { model: { drafter: { name: 'TEST DRAFTER', email: 'drafter@example.com' } } }));
    await DraftViewer.showLockSave();
  }, CODE);
  await expect(p.locator('#lock-save')).toBeVisible();
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#lock-save')]);
  const out = info.outputPath('locked.draft');
  await download.saveAs(out);

  const ctx = await browser.newContext();
  const q = await ctx.newPage();
  const errors = await viewer(q);
  await openFile(q, out);
  expect(await q.evaluate(() => DraftViewerExtFinish.pieces())).toEqual(pieces);
  const door = pieces.find(x => x.name === 'FRONT DOOR');
  await q.click('#extfin-open');
  await q.evaluate(id => DraftViewerExtFinish.select(id), door.id);
  await q.click('#extfin-colours [data-colour="#7a3b2e"]');
  expect((await q.evaluate(() => DraftViewerExtFinish.pieces())).find(x => x.id === door.id).colour).toBe('#7a3b2e');
  expect(errors).toEqual([]);
  await ctx.close();
});
