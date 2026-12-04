// LOCKED COPIES FROM THE 3D PAGE (jb, 3 Dec 2026: "later on i won't want the
// customer to get the DRAFT file ... if they save from that location they
// get the LOCKED version"; "don't need the LOCKED in the title"; "nobody
// will understand that they have the real file, they will just think its a
// 3D file").
//
// locked-copy.js: SAVE .DRAFT shows only with the drafter's code on the
// NOTES pad, writes <same name>.draft holding the built house (shown here)
// and the drawing sealed with the code. These specs use a stand-in code and
// add its check for the page (trust); the real code is never in the repo.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');
const CODE = 'STANDIN-PAD-CODE';

async function viewer(p, pad) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(text => {
    // No save picker: the file comes down as a download the spec can read.
    try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; }
    if (text != null) localStorage.setItem('draft.notepad', text);
  }, pad == null ? null : pad);
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  return errors;
}

async function trustStandIn(p) {
  await p.evaluate(async code => {
    DraftLockedCopy.trust(await DraftLockedCopy.checkOf(code));
    // A drafter email in SETTINGS, so SAVE .DRAFT does not ask for one.
    DraftProfileManager.saveActive(DraftProfileManager.createPackage('settings', null, { model: { drafter: { name: 'TEST DRAFTER', email: 'drafter@example.com' } } }));
    await DraftViewer.showLockSave();
  }, CODE);
}

async function openFile(p, file) {
  await p.evaluate(() => { delete document.body.dataset.loaded; });
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => document.body.dataset.loaded);
}

// What the 3D page shows, as numbers: every face's kind, colour and corners.
const facesSig = p => p.evaluate(() => {
  const r = v => Math.round(v * 1e4) / 1e4;
  return DraftViewer.state.faces.map(f => [f.kind, (f.colour || []).join(','), f.group || '',
    f.pts.map(q => `${r(q.x)},${r(q.y)},${r(q.z)}`).join(' ')].join('|'));
});

const printSig = p => p.evaluate(() => {
  DraftViewer.state.hidden = new Set();
  return window.DraftPrintModel.SCALES.map(sc => {
    localStorage.setItem('draft.viewer.print', JSON.stringify({ scale: sc.id, split: 'lift', format: '3mf' }));
    const pre = DraftViewer.state.printBuilt && DraftViewer.state.printBuilt[sc.id];
    const P = window.DraftPrintModel;
    const placed = pre ? P.place(P.pieces(pre, null, 'lift'), sc.ratio) : P.prepare(DraftViewer.state.saved, { ratio: sc.ratio, split: 'lift' });
    return placed.map(pc => `${pc.name}:${pc.tris.length}:${pc.size.map(v => v.toFixed(3)).join('x')}`).join(';');
  });
});

test('no code on the pad: no SAVE .DRAFT', async ({ page: p }) => {
  const errors = await viewer(p, 'w 12\n25BONES\n3DBONES');
  await openFile(p, FIXTURE);
  await p.evaluate(() => DraftViewer.showLockSave());
  await expect(p.locator('#lock-save')).toBeHidden();
  // The stand-in on the pad is no code until the page trusts its check.
  await p.evaluate(code => localStorage.setItem('draft.notepad', `notes\n${code}`), CODE);
  await p.evaluate(() => DraftViewer.showLockSave());
  await expect(p.locator('#lock-save')).toBeHidden();
  expect(errors).toEqual([]);
});

test('SAVE .DRAFT writes a locked copy that opens here the same and only unlocks with the code', async ({ page: p, browser }, info) => {
  test.setTimeout(120000);
  const errors = await viewer(p, `w 12\n25BONES\n  ${CODE.toLowerCase()}  \nmore notes`);
  await openFile(p, FIXTURE);
  await trustStandIn(p);
  await expect(p.locator('#lock-save')).toBeVisible();
  await expect(p.locator('#lock-save')).toHaveText('SAVE .DRAFT');
  const shown = await facesSig(p);
  const printed = await printSig(p);
  const original = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#lock-save')]);
  // Same name as the drawing: nothing says LOCKED (jb).
  expect(download.suggestedFilename()).toBe(path.basename(FIXTURE));
  const out = info.outputPath(download.suggestedFilename());
  await download.saveAs(out);
  const text = fs.readFileSync(out, 'utf8');
  const locked = JSON.parse(text);
  expect(Object.keys(locked).filter(k => k !== 'sheets').sort()).toEqual(['format', 'pack', 'version', 'view']);
  // Nothing of the drawing readable in it: no wall, level or note names.
  for (const word of ['"levels"', '"walls"', '"projectInfo"', 'wallType', 'TIMBER']) expect(text).not.toContain(word);
  expect(errors).toEqual([]);

  // A customer: no code on the pad. The house opens and is the same house.
  const ctx = await browser.newContext();
  const q = await ctx.newPage();
  const qErrors = await viewer(q, null);
  await openFile(q, out);
  expect(await q.evaluate(() => document.body.dataset.loaded)).toBe(String(shown.length));
  expect(await facesSig(q)).toEqual(shown);
  expect(await printSig(q)).toEqual(printed);
  await expect(q.locator('#lock-save')).toBeHidden();
  await expect(q.locator('#print-open')).toBeEnabled();
  // Nothing on screen says it is locked.
  expect(await q.locator('body').innerText()).not.toMatch(/lock/i);
  // Wrong codes and an empty pad open nothing.
  expect(await q.evaluate(async t => DraftLockedCopy.unlock(JSON.parse(t), ['3DBONES', 'nope']), text)).toBeNull();
  expect(await q.evaluate(async t => DraftLockedCopy.unlockWithPad(JSON.parse(t)), text)).toBeNull();
  // The code, in any case, gives the whole drawing back.
  const back = await q.evaluate(async ([t, c]) => DraftLockedCopy.unlock(JSON.parse(t), ['nope', c]), [text, CODE.toLowerCase()]);
  expect(back).toEqual(original);
  expect(qErrors).toEqual([]);
  await ctx.close();
});

test('a locked copy open on the page saves again as it is', async ({ page: p }, info) => {
  test.setTimeout(120000);
  await viewer(p, CODE);
  await openFile(p, FIXTURE);
  await trustStandIn(p);
  const [first] = await Promise.all([p.waitForEvent('download'), p.click('#lock-save')]);
  const a = info.outputPath('a.draft');
  await first.saveAs(a);
  await openFile(p, a);
  await p.evaluate(() => DraftViewer.showLockSave());
  const [second] = await Promise.all([p.waitForEvent('download'), p.click('#lock-save')]);
  const b = info.outputPath('b.draft');
  await second.saveAs(b);
  expect(fs.readFileSync(b, 'utf8')).toBe(fs.readFileSync(a, 'utf8'));
});
