// A CUSTOMER'S CHOICES (jb, 3 Dec 2026: "when they change stuff can you make
// it so they can SAVE what they changes and send me the file - less work for
// me !"; the button reads "email to DRAFTER"; "use that email or ask them to
// enter an email if there isn't one and send that email and record the
// DRAFTER EMAIL in project for the future").
//
// On a house a drafter saved for a customer (locked-copy.js) the EXT FINISH
// panel has YOUR CHOICES: SAVE MY CHOICES writes the same file with the picks
// in it, EMAIL TO DRAFTER sends it to the drafter's email (from SETTINGS when
// the copy was saved, or typed by the customer). Opened again, the picks are
// on; opened in ROUGH-DRAFTER with the pad code, the drafter gets a list.
// The mail worker is stood in for by a route: nothing leaves the test.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');
const CODE = 'STANDIN-PAD-CODE';
const WORKER = 'https://bluejetty-mail.bluejetty.workers.dev/**';
const ORIGINAL = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

async function viewer(p, opts = {}) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(o => {
    try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; }
    if (o.pad) localStorage.setItem('draft.notepad', o.pad);
  }, { pad: opts.pad || null });
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  return errors;
}

async function openFile(p, file) {
  await p.evaluate(() => { delete document.body.dataset.loaded; });
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
}

const setDrafter = (p, drafter) => p.evaluate(d => {
  DraftProfileManager.saveActive(DraftProfileManager.createPackage('settings', null, { model: { drafter: d } }));
}, drafter);

// jb's side: a locked copy, saved from the 3D page with the stand-in code.
async function lockedCopy(browser, info, drafter, file = path.basename(FIXTURE)) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await viewer(p, { pad: CODE });
  await openFile(p, FIXTURE);
  if (drafter) await setDrafter(p, drafter);
  await p.evaluate(async code => {
    DraftLockedCopy.trust(await DraftLockedCopy.checkOf(code));
    await DraftViewer.showLockSave();
  }, CODE);
  const got = p.waitForEvent('download');
  await p.click('#lock-save');
  if (!drafter || !drafter.email) {
    await expect(p.locator('#drafter-ask')).toBeVisible();
    await p.click('#drafter-ask-skip');
  }
  const out = info.outputPath(file);
  await (await got).saveAs(out);
  await ctx.close();
  return out;
}

const viewOf = (p, text) => p.evaluate(async t => DraftLockedCopy.openView(JSON.parse(t)), text);

test('SAVE .DRAFT with no drafter email asks once and keeps it in SETTINGS', async ({ page: p }, info) => {
  test.setTimeout(120000);
  const errors = await viewer(p, { pad: CODE });
  await openFile(p, FIXTURE);
  await setDrafter(p, { name: 'TEST DRAFTER', phone: '555', email: '' });
  await p.evaluate(async code => {
    DraftLockedCopy.trust(await DraftLockedCopy.checkOf(code));
    await DraftViewer.showLockSave();
  }, CODE);
  await p.click('#lock-save');
  await expect(p.locator('#drafter-ask')).toBeVisible();
  await p.fill('#drafter-ask-email', 'not an email');
  await p.click('#drafter-ask-go');
  await expect(p.locator('#drafter-ask-said')).toContainText('you@example.com');
  await expect(p.locator('#drafter-ask')).toBeVisible();
  await p.fill('#drafter-ask-email', 'jb@example.com');
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#drafter-ask-go')]);
  const out = info.outputPath('asked.draft');
  await download.saveAs(out);
  await expect(p.locator('#drafter-ask')).toBeHidden();
  // Kept for next time, beside the name and phone already there.
  expect(await p.evaluate(() => DraftProfileManager.getActive('settings').content.model.drafter))
    .toEqual({ name: 'TEST DRAFTER', phone: '555', email: 'jb@example.com' });
  expect((await viewOf(p, fs.readFileSync(out, 'utf8'))).drafter).toEqual({ name: 'TEST DRAFTER', email: 'jb@example.com' });
  // The next save does not ask.
  await openFile(p, FIXTURE);
  await p.evaluate(() => DraftViewer.showLockSave());
  await Promise.all([p.waitForEvent('download'), p.click('#lock-save')]);
  await expect(p.locator('#drafter-ask')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a drawing of your own has no YOUR CHOICES', async ({ page: p }) => {
  await viewer(p);
  await openFile(p, FIXTURE);
  await p.click('#extfin-open');
  await expect(p.locator('#extfin-mine')).toBeHidden();
});

test('a customer saves their choices; the copy opens with them on, and the drafter gets the list', async ({ page: p, browser }, info) => {
  test.setTimeout(180000);
  const locked = await lockedCopy(browser, info, { name: 'TEST DRAFTER', email: 'drafter@example.com' });
  const errors = await viewer(p);
  await openFile(p, locked);
  await p.click('#extfin-open');
  await expect(p.locator('#extfin-mine')).toBeVisible();
  await expect(p.locator('#extfin-email')).toHaveText('EMAIL TO DRAFTER');
  const pieces = await p.evaluate(() => DraftViewerExtFinish.pieces());
  const wall = pieces.find(q => q.cat === 'wall' && q.finish === 'siding_h');
  const door = pieces.find(q => q.name === 'FRONT DOOR');
  await p.evaluate(id => DraftViewerExtFinish.select(id), wall.id);
  await p.click('#extfin-mats [data-material="brick"]');
  await p.evaluate(id => DraftViewerExtFinish.select(id), door.id);
  await p.click('#extfin-colours [data-colour="#7a3b2e"]');
  const picked = await p.evaluate(() => DraftViewerExtFinish.pieces());
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#extfin-save')]);
  expect(download.suggestedFilename()).toBe(path.basename(FIXTURE));
  const mine = info.outputPath('mine.draft');
  await download.saveAs(mine);
  await expect(p.locator('#extfin-said')).toContainText('with your choices');
  const saved = JSON.parse(fs.readFileSync(mine, 'utf8'));
  expect(Object.keys(saved).filter(k => k !== 'sheets').sort()).toEqual(['customer', 'format', 'pack', 'version', 'view']);
  // Part by part, in the order the parts are listed.
  // A piece changed on its own moves off its old FINISH number onto a new one.
  const wallNow = picked.find(q => q.id === wall.id);
  expect(wallNow.no).not.toBe(wall.no);
  const wallRow = { piece: wall.name, was: `FINISH ${wall.no} · siding · ${wall.colour}`, now: `FINISH ${wallNow.no} · brick · #9c4a34` };
  const doorRow = { piece: 'FRONT DOOR', was: door.colour, now: '#7a3b2e' };
  const rows = wall.id < door.id ? [wallRow, doorRow] : [doorRow, wallRow];
  expect(saved.customer.changes).toEqual(rows);
  expect(await p.locator('body').innerText()).not.toMatch(/lock/i);
  expect(errors).toEqual([]);

  // Opened again (anyone, no code): the picks are on, RESET goes to as drawn.
  const ctx = await browser.newContext();
  const q = await ctx.newPage();
  const qErrors = await viewer(q);
  await openFile(q, mine);
  expect(await q.evaluate(() => DraftViewerExtFinish.pieces())).toEqual(picked);
  expect(await q.evaluate(() => DraftViewerExtFinish.changes())).toEqual(saved.customer.changes);
  await q.click('#extfin-open');
  await q.click('#extfin-reset');
  expect(await q.evaluate(() => DraftViewerExtFinish.pieces())).toEqual(pieces);
  expect(qErrors).toEqual([]);
  await ctx.close();

  // The drafter, code on the pad, in ROUGH-DRAFTER: the drawing as drawn,
  // and the list of what the customer picked.
  const m = await browser.newPage();
  await h.openEditor(m);
  await m.evaluate(code => localStorage.setItem('draft.notepad', code), CODE);
  await m.locator('#file-input').setInputFiles(mine);
  await expect.poll(() => m.evaluate(() => drawing.walls.length), { timeout: 15000 }).toBe(ORIGINAL.walls.length);
  await expect(m.locator('#notice')).toHaveClass(/show/);
  await expect(m.locator('#notice')).toContainText("CUSTOMER'S CHOICES");
  await expect(m.locator('ul[data-customer-choices] li')).toHaveText(rows.map(r => `${r.piece}: ${r.was} → ${r.now}`));
  await m.close();
});

test('EMAIL TO DRAFTER sends the copy to the drafter email it carries', async ({ page: p, browser }, info) => {
  test.setTimeout(120000);
  const locked = await lockedCopy(browser, info, { name: 'TEST DRAFTER', email: 'drafter@example.com' });
  const errors = await viewer(p);
  const sent = [];
  await p.route(WORKER, async route => {
    sent.push(JSON.parse(route.request().postData()));
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  });
  await openFile(p, locked);
  await p.click('#extfin-open');
  const roof = (await p.evaluate(() => DraftViewerExtFinish.pieces())).find(q => q.cat === 'roof');
  await p.evaluate(id => DraftViewerExtFinish.select(id), roof.id);
  await p.click('#extfin-colours [data-colour="#7a3b2e"]');
  await p.click('#extfin-email');
  await expect(p.locator('#extfin-to')).toHaveValue('drafter@example.com');
  await expect(p.locator('#extfin-said')).toContainText('Goes to TEST DRAFTER, drafter@example.com');
  await p.fill('#extfin-from', 'Pat Customer');
  await p.click('#extfin-send-go');
  await expect(p.locator('#extfin-said')).toContainText('Sent to drafter@example.com');
  expect(sent.length).toBe(1);
  expect(sent[0].app).toBe('roughdrafter');
  expect(sent[0].email).toBe('drafter@example.com');
  expect(sent[0].filename).toBe(path.basename(FIXTURE));
  const file = JSON.parse(Buffer.from(sent[0].dataUrl.split(',')[1], 'base64').toString('utf8'));
  expect(file.customer.from).toBe('Pat Customer');
  expect(file.customer.drafterEmail).toBe('');
  expect(file.customer.changes).toEqual([{ piece: roof.name, was: roof.colour, now: '#7a3b2e' }]);
  expect(errors).toEqual([]);
});

test('no drafter email in the copy: the customer types it and it stays in their copy', async ({ page: p, browser }, info) => {
  test.setTimeout(120000);
  const locked = await lockedCopy(browser, info, null);
  const errors = await viewer(p);
  const sent = [];
  await p.route(WORKER, async route => {
    sent.push(JSON.parse(route.request().postData()));
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  });
  await openFile(p, locked);
  await p.click('#extfin-open');
  // Never hidden, even with no address to send to.
  await expect(p.locator('#extfin-email')).toBeVisible();
  await p.click('#extfin-email');
  await expect(p.locator('#extfin-to')).toHaveValue('');
  await p.click('#extfin-send-go');
  await expect(p.locator('#extfin-said')).toContainText("Type the drafter's email");
  expect(sent).toEqual([]);
  await p.fill('#extfin-to', 'someone@example.com');
  await p.click('#extfin-send-go');
  await expect(p.locator('#extfin-said')).toContainText('Sent to someone@example.com');
  const file = JSON.parse(Buffer.from(sent[0].dataUrl.split(',')[1], 'base64').toString('utf8'));
  expect(file.customer.drafterEmail).toBe('someone@example.com');
  // Their saved copy remembers it.
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#extfin-save')]);
  const mine = info.outputPath('mine.draft');
  await download.saveAs(mine);
  await openFile(p, mine);
  await p.click('#extfin-email');
  await expect(p.locator('#extfin-to')).toHaveValue('someone@example.com');
  expect(errors).toEqual([]);
});

// jb, 6 Dec 2026: contractors pick PANEL in their copy and send it back. The
// PANEL layout (rows, joint shift, gap shade) is a part's own look, not a
// face's finish, so it travels in `looks` and comes back on open.
test('a customer-s PANEL rows, joint shift and gap shade are saved, come back on open and are listed', async ({ page: p, browser }, info) => {
  test.setTimeout(180000);
  const locked = await lockedCopy(browser, info, { name: 'TEST DRAFTER', email: 'drafter@example.com' });
  const errors = await viewer(p);
  await openFile(p, locked);
  await p.click('#extfin-open');
  const pieces = await p.evaluate(() => DraftViewerExtFinish.pieces());
  const wall = pieces.find(q => q.cat === 'wall' && q.finish === 'siding_h');
  await p.evaluate(id => DraftViewerExtFinish.select(id), wall.id);
  await p.click('#extfin-mats [data-material="panel_pfm"]');
  await p.click('#extfin-panel-rows button[data-value="3"]');
  await p.click('#extfin-panel-right');
  await p.click('#extfin-panel-darker');
  const looks = await p.evaluate(() => DraftViewerExtFinish.choices().looks);
  const mineLook = looks.find(l => l.panel);
  expect(mineLook.panel).toEqual({ rows: 3, dx: 1 / 12, gap: 0.7 });
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#extfin-save')]);
  const mine = info.outputPath('mine.draft');
  await download.saveAs(mine);
  const saved = JSON.parse(fs.readFileSync(mine, 'utf8'));
  expect(saved.customer.looks.find(l => l.key === mineLook.key).panel).toEqual(mineLook.panel);
  const row = saved.customer.changes.find(r => r.piece === wall.name);
  expect(row.now).toMatch(/(^|· )panel .*3 rows, shifted 0'-1" along, gap shade 70%$/i);
  expect(errors).toEqual([]);

  const ctx = await browser.newContext();
  const q = await ctx.newPage();
  const qErrors = await viewer(q);
  await openFile(q, mine);
  const back = await q.evaluate(() => DraftViewerExtFinish.choices().looks);
  expect(back.find(l => l.key === mineLook.key).panel).toEqual(mineLook.panel);
  expect(await q.evaluate(() => DraftViewerExtFinish.changes())).toEqual(saved.customer.changes);
  expect(qErrors).toEqual([]);
  await ctx.close();
});
