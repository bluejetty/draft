// LEVEL CUTS AND SPLIT AT HEIGHT ON THE 3D PAGE (jb, 4 Dec 2026: "see how
// the seperation lines are vert. can we make them horiz. i'd like the height
// to be changeable .. might need 2 surfaces for an area"; "maybe those lines
// for seperating the window can go horiz instead of vert and those small area
// can be 'colored' seperately"; "go ahead with everything").
//
// viewer/ext-finish.js: a wall plane is cut level at its windows' heads and
// sills into ABOVE / BESIDE / BELOW parts, each changed on its own and
// outlined round its own edge only; SPLIT AT HEIGHT adds the customer's own
// level line (- / +, typed, dragged), REMOVE SPLIT joins the parts again,
// ALL splits every wall of the finish; the choices come back on the faces
// they were made on.
const { test, expect } = require('@playwright/test');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');

async function viewer(p) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(() => { try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; } });
  await p.setViewportSize({ width: 1366, height: 720 });
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  return errors;
}

const parts = p => p.evaluate(() => DraftViewerExtFinish.pieces());
const looks = p => p.evaluate(() => DraftViewer.state.whole.faces.map(f => `${typeof f.finish === 'string' ? f.finish : ''}|${(f.colour || []).join(',')}`));
const pick = (p, re) => p.evaluate(src => {
  const q = DraftViewerExtFinish.pieces().find(x => new RegExp(src).test(x.name));
  DraftViewerExtFinish.select(q.id);
  return q;
}, re.source);
const height = p => p.evaluate(() => DraftViewerExtFinish.splitHeight());

test('a wall is cut level at its window: ABOVE, BESIDE and BELOW, each on its own, nothing lost', async ({ page: p }) => {
  const errors = await viewer(p);
  const all = await parts(p);
  const wall = all.filter(q => q.layer === 'level' && /^LEFT WALL · 2ND FL · SIDING/.test(q.name));
  expect(wall.map(q => q.name)).toEqual([
    'LEFT WALL · 2ND FL · SIDING · BELOW WINDOW',
    'LEFT WALL · 2ND FL · SIDING · BESIDE WINDOW',
    'LEFT WALL · 2ND FL · SIDING · ABOVE WINDOW',
  ]);
  // One on top of the next, level lines between.
  for (let i = 0; i + 1 < wall.length; i += 1) expect(wall[i].hi).toBeCloseTo(wall[i + 1].lo, 6);
  expect(new Set(all.map(q => q.name)).size).toBe(all.length);

  // The cutting keeps every bit of the outside: the same area of each finish
  // as the house as built.
  const areas = await p.evaluate(() => {
    const area = f => {
      let nx = 0, ny = 0, nz = 0;
      f.pts.forEach((a, i) => { const b = f.pts[(i + 1) % f.pts.length]; nx += (a.y - b.y) * (a.z + b.z); ny += (a.z - b.z) * (a.x + b.x); nz += (a.x - b.x) * (a.y + b.y); });
      return Math.hypot(nx, ny, nz) / 2;
    };
    const sum = faces => {
      const m = {};
      faces.filter(f => f.kind === 'finish' || f.kind === 'gable').forEach(f => { const k = `${f.kind}|${f.finish || f.wears || ''}`; m[k] = (m[k] || 0) + area(f); });
      return m;
    };
    return { shown: sum(DraftViewer.state.whole.faces), built: sum(DraftHouseMesh.build(DraftViewer.state.saved).faces) };
  });
  expect(Object.keys(areas.shown).sort()).toEqual(Object.keys(areas.built).sort());
  Object.keys(areas.built).forEach(k => expect(areas.shown[k]).toBeCloseTo(areas.built[k], 3));

  // BESIDE changes alone.
  await p.click('#extfin-open');
  const before = await looks(p);
  const beside = await pick(p, /^LEFT WALL · 2ND FL · SIDING · BESIDE WINDOW$/);
  await p.click('#extfin-colours [data-colour="#7a3b2e"]');
  const after = await looks(p);
  const changed = after.map((l, i) => (l !== before[i] ? i : -1)).filter(i => i >= 0);
  expect(changed.length).toBe(beside.faces);
  const now = await parts(p);
  expect(now.find(q => q.id === beside.id).colour).toBe('#7a3b2e');
  expect(now.filter(q => q.id !== beside.id && /^LEFT WALL · 2ND FL · SIDING/.test(q.name)).every(q => q.colour !== '#7a3b2e')).toBe(true);
  expect(errors).toEqual([]);
});

test('the picked part is outlined round its own edge, not strip by strip', async ({ page: p }) => {
  const errors = await viewer(p);
  await p.click('#extfin-open');
  await pick(p, /^LEFT WALL · 2ND FL · SIDING · ABOVE WINDOW$/);
  await p.evaluate(() => DraftViewer.redraw());
  const segs = await p.evaluate(() => DraftViewerExtFinish.outline());
  expect(segs.length).toBeGreaterThan(3);
  // A band right across the wall: every upright edge is at one of the two
  // ends of the wall, none where the window's strips used to join.
  const ups = segs.filter(([a, b]) => Math.abs(a.y - b.y) > 0.05);
  const along = q => q.z; // LEFT WALL runs along z in this house
  const ends = [Math.min(...segs.flat().map(along)), Math.max(...segs.flat().map(along))];
  expect(ups.length).toBeGreaterThan(0);
  ups.forEach(([a]) => expect(ends.some(e => Math.abs(along(a) - e) < 0.2)).toBe(true));
  // And it is drawn.
  const lit = await p.evaluate(() => {
    const c = document.getElementById('extfin-hl');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 90) n += 1;
    return n;
  });
  expect(lit).toBeGreaterThan(30);
  expect(errors).toEqual([]);
});

test('SPLIT AT HEIGHT: two parts, - / +, typed, dragged, REMOVE SPLIT, UNDO, RESET', async ({ page: p }) => {
  const errors = await viewer(p);
  await p.click('#extfin-open');
  const start = await looks(p);
  const n0 = (await parts(p)).length;
  const below = await pick(p, /^LEFT WALL · 2ND FL · SIDING · BELOW WINDOW$/);
  await expect(p.locator('#extfin-split-add')).toBeVisible();
  await expect(p.locator('#extfin-split-on')).toBeHidden();
  await p.click('#extfin-split-add');
  // 3'-0" off the floor, the part under it picked.
  expect(await height(p)).toBeCloseTo(3, 6);
  await expect(p.locator('#extfin-split-at')).toHaveValue(`3'-0"`);
  await expect(p.locator('#extfin-split-head')).toHaveText('SPLIT · HEIGHT FROM FLOOR');
  await expect(p.locator('#extfin-name')).toHaveText('LEFT WALL · 2ND FL · SIDING · BELOW WINDOW · LOWER');
  let now = await parts(p);
  expect(now.length).toBe(n0 + 1);
  const lower = now.find(q => q.name === 'LEFT WALL · 2ND FL · SIDING · BELOW WINDOW · LOWER');
  const upper = now.find(q => q.name === 'LEFT WALL · 2ND FL · SIDING · BELOW WINDOW · UPPER');
  expect(lower.lo).toBeCloseTo(below.lo, 6);
  expect(lower.hi).toBeCloseTo(lower.floor + 3, 6);
  expect(upper.lo).toBeCloseTo(lower.hi, 6);
  expect(upper.hi).toBeCloseTo(below.hi, 6);
  // Splitting alone changes no look.
  expect((await looks(p)).filter(l => !start.includes(l))).toEqual([]);

  // Stone below, siding stays above.
  await p.click('#extfin-mats [data-material="ledgestone"]');
  now = await parts(p);
  expect(now.find(q => q.name.endsWith('BELOW WINDOW · LOWER') && /^LEFT WALL · 2ND/.test(q.name)).finish).toBe('ledgestone');
  expect(now.find(q => q.name.endsWith('BELOW WINDOW · UPPER') && /^LEFT WALL · 2ND/.test(q.name)).finish).toBe('siding_h');

  // - / + by the inch; the stone goes with the line.
  await p.click('#extfin-split-up');
  await p.click('#extfin-split-up');
  expect(await height(p)).toBeCloseTo(3 + 2 / 12, 6);
  await p.click('#extfin-split-down');
  expect(await height(p)).toBeCloseTo(3 + 1 / 12, 6);
  await expect(p.locator('#extfin-split-at')).toHaveValue(`3'-1"`);
  // Typed.
  await p.fill('#extfin-split-at', `2'6`);
  await p.press('#extfin-split-at', 'Enter');
  expect(await height(p)).toBeCloseTo(2.5, 6);
  now = await parts(p);
  const low = now.find(q => q.name === 'LEFT WALL · 2ND FL · SIDING · BELOW WINDOW · LOWER');
  expect(low.finish).toBe('ledgestone');
  expect(low.hi).toBeCloseTo(low.floor + 2.5, 6);
  // Nonsense typed: nothing moves.
  await p.fill('#extfin-split-at', 'abc');
  await p.press('#extfin-split-at', 'Enter');
  expect(await height(p)).toBeCloseTo(2.5, 6);

  // Dragged on the house: up the screen is up the wall, by whole inches.
  await p.evaluate(() => DraftViewer.redraw());
  const ln = await p.evaluate(() => DraftViewerExtFinish.splitLineOnScreen());
  expect(ln).not.toBeNull();
  const yaw0 = await p.evaluate(() => DraftViewer.state.camera.yaw);
  const mx = (ln[0].x + ln[1].x) / 2, my = (ln[0].y + ln[1].y) / 2;
  await p.mouse.move(mx, my);
  await p.mouse.down();
  await p.mouse.move(mx, my - 4, { steps: 4 });
  await p.mouse.up();
  const dragged = await height(p);
  expect(dragged).toBeLessThan(3.4);
  expect(dragged).toBeGreaterThan(2.5);
  expect(Math.abs(dragged * 12 - Math.round(dragged * 12))).toBeLessThan(1e-6);
  expect(await p.evaluate(() => DraftViewer.state.camera.yaw)).toBe(yaw0);
  expect((await parts(p)).find(q => q.name === 'LEFT WALL · 2ND FL · SIDING · BELOW WINDOW · LOWER').finish).toBe('ledgestone');
  // One drag is one UNDO.
  await p.click('#extfin-undo');
  expect(await height(p)).toBeCloseTo(2.5, 6);

  // REMOVE SPLIT: one part again, in the look of the part that was picked.
  await p.click('#extfin-split-del');
  now = await parts(p);
  expect(now.length).toBe(n0);
  const joined = now.find(q => q.name === 'LEFT WALL · 2ND FL · SIDING · BELOW WINDOW');
  expect(joined.finish).toBe('ledgestone');
  expect(joined.lo).toBeCloseTo(below.lo, 6);
  expect(joined.hi).toBeCloseTo(below.hi, 6);
  await expect(p.locator('#extfin-split-add')).toBeVisible();
  // UNDO brings the line back.
  await p.click('#extfin-undo');
  expect(await height(p)).toBeCloseTo(2.5, 6);
  expect((await parts(p)).length).toBe(n0 + 1);

  // RESET TO ORIGINAL: no lines, no changes.
  await p.click('#extfin-reset');
  expect((await parts(p)).length).toBe(n0);
  expect(await looks(p)).toEqual(start);
  await expect(p.locator('#extfin-reset')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('ALL splits every wall of the finish at one height, and moves them together', async ({ page: p }) => {
  const errors = await viewer(p);
  await p.click('#extfin-open');
  const before = await parts(p);
  await pick(p, /^LEFT WALL · 2ND FL · SIDING · BELOW WINDOW$/);
  await p.click('#extfin-all');
  await p.click('#extfin-split-add');
  const got = await p.evaluate(() => DraftViewerExtFinish.choices().splits);
  // One line for each siding wall plane tall enough to take it, all at 3'-0".
  expect(got.length).toBeGreaterThan(2);
  expect(got.every(s => Math.abs(s.h - 3) < 1e-6)).toBe(true);
  expect(new Set(got.map(s => s.grp)).size).toBe(1);
  // Nothing in another finish is cut.
  const after = await parts(p);
  expect(after.filter(q => q.finish !== 'siding_h').map(q => q.name)).toEqual(before.filter(q => q.finish !== 'siding_h').map(q => q.name));
  await p.click('#extfin-split-up');
  expect((await p.evaluate(() => DraftViewerExtFinish.choices().splits)).every(s => Math.abs(s.h - 3 - 1 / 12) < 1e-6)).toBe(true);
  // THIS PIECE moves its own line only.
  await p.click('#extfin-one');
  await p.click('#extfin-split-up');
  const mixed = await p.evaluate(() => DraftViewerExtFinish.choices().splits.map(s => s.h));
  expect(mixed.filter(h => Math.abs(h - 3 - 2 / 12) < 1e-6).length).toBe(1);
  expect(errors).toEqual([]);
});

test('the choices come back: splits first, then the looks on the faces they make', async ({ page: p }) => {
  const errors = await viewer(p);
  await p.click('#extfin-open');
  await pick(p, /^LEFT WALL · 2ND FL · SIDING · BELOW WINDOW$/);
  await p.click('#extfin-split-add');
  await p.click('#extfin-mats [data-material="ledgestone"]');
  await pick(p, /^LEFT WALL · 2ND FL · SIDING · ABOVE WINDOW$/);
  await p.click('#extfin-colours [data-colour="#4a5058"]');
  const kept = await p.evaluate(() => JSON.parse(JSON.stringify(DraftViewerExtFinish.choices())));
  const want = await looks(p);
  const names = (await parts(p)).map(q => `${q.name}|${q.finish}|${q.colour}`);
  // The house again from the file, then the choices.
  await p.evaluate(() => { delete document.body.dataset.loaded; });
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  expect(await p.evaluate(() => DraftViewerExtFinish.choices().splits)).toEqual([]);
  await p.evaluate(c => DraftViewerExtFinish.restoreChoices(c), kept);
  expect(await looks(p)).toEqual(want);
  expect((await parts(p)).map(q => `${q.name}|${q.finish}|${q.colour}`)).toEqual(names);
  expect(errors).toEqual([]);
});

test('on a customer copy, SAVE MY CHOICES keeps the split; opened again it is back, and the drafter reads it', async ({ page: p, browser }, info) => {
  test.setTimeout(180000);
  const fs = require('fs');
  const CODE = 'STANDIN-PAD-CODE';
  // A locked copy, saved from the 3D page with the stand-in code.
  const ctx0 = await browser.newContext();
  const j = await ctx0.newPage();
  await j.addInitScript(code => {
    try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; }
    localStorage.setItem('draft.notepad', code);
  }, CODE);
  await j.goto('/viewer/index.html?painter=plain');
  await j.waitForSelector('body[data-ready="1"]');
  await j.setInputFiles('#file', FIXTURE);
  await j.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  await j.evaluate(() => DraftProfileManager.saveActive(DraftProfileManager.createPackage('settings', null, { model: { drafter: { name: 'T', email: 'drafter@example.com' } } })));
  await j.evaluate(async code => { DraftLockedCopy.trust(await DraftLockedCopy.checkOf(code)); await DraftViewer.showLockSave(); }, CODE);
  const got = j.waitForEvent('download');
  await j.click('#lock-save');
  const locked = info.outputPath('locked.draft');
  await (await got).saveAs(locked);
  await ctx0.close();

  // The customer splits a wall, stone below.
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(() => { try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; } });
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', locked);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  await p.click('#extfin-open');
  await pick(p, /^LEFT WALL · 2ND FL · SIDING · BELOW WINDOW$/);
  await p.click('#extfin-split-add');
  await p.click('#extfin-mats [data-material="ledgestone"]');
  const want = await parts(p);
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#extfin-save')]);
  const mine = info.outputPath('mine.draft');
  await download.saveAs(mine);
  const saved = JSON.parse(fs.readFileSync(mine, 'utf8'));
  expect(saved.customer.splits).toEqual([{ id: expect.any(Number), plane: expect.any(String), h: 3, grp: expect.any(Number) }]);
  expect(saved.customer.changes[0]).toEqual({ piece: 'LEFT WALL · 2ND FL · SIDING', was: 'one piece', now: `split at 3'-0" from the floor` });
  expect(saved.customer.changes.some(c => c.piece === 'LEFT WALL · 2ND FL · SIDING · BELOW WINDOW · LOWER' && /^FINISH \d+ · stone/.test(c.now))).toBe(true);

  // Opened again: the line and the stone are back; RESET takes both away.
  await p.evaluate(() => { delete document.body.dataset.loaded; });
  await p.setInputFiles('#file', mine);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  expect(await parts(p)).toEqual(want);
  await p.click('#extfin-reset');
  expect((await parts(p)).length).toBe(want.length - 1);
  expect(errors).toEqual([]);
});

// STRIPS (jb, 4 Dec 2026: "a vertical' paint thing like a switch where the
// panels switch to the vert ones ... so he can create long strips up and
// down too"; "on the corner he could make 2 strips of 1 ft each brick to
// make it look like a brick column on the corner"; "allow each panel to be
// moved forward or back behind the other 'paint' surface").
const finishArea = (p, id) => p.evaluate(fin => {
  const area = f => {
    let nx = 0, ny = 0, nz = 0;
    f.pts.forEach((a, i) => { const b = f.pts[(i + 1) % f.pts.length]; nx += (a.y - b.y) * (a.z + b.z); ny += (a.z - b.z) * (a.x + b.x); nz += (a.x - b.x) * (a.y + b.y); });
    return Math.hypot(nx, ny, nz) / 2;
  };
  return DraftViewer.state.whole.faces.filter(f => f.finish === fin).reduce((s, f) => s + area(f), 0);
}, id);

test('STRIPS: a foot of brick at each end of a wall, moved by the inch, in front of or behind a level band', async ({ page: p }) => {
  const errors = await viewer(p);
  await p.click('#extfin-open');
  // The same wall, the other way: strips beside the window, the window's
  // own strip above and below it.
  const strips = (await parts(p)).filter(q => q.layer === 'upright' && /^LEFT WALL · 2ND FL · SIDING · STRIP/.test(q.name)).map(q => q.name);
  // Three windows: a strip each side, the strips between, and each window's
  // own strip in two, below it and above it.
  expect(strips[0]).toBe('LEFT WALL · 2ND FL · SIDING · STRIP · LEFT OF WINDOW');
  expect(strips[strips.length - 1]).toBe('LEFT WALL · 2ND FL · SIDING · STRIP · RIGHT OF WINDOW');
  for (const n of ['BELOW WINDOW · 1', 'ABOVE WINDOW · 1', 'BELOW WINDOW · 3', 'BETWEEN WINDOWS · RIGHT']) {
    expect(strips).toContain(`LEFT WALL · 2ND FL · SIDING · STRIP · ${n}`);
  }
  expect(strips.length).toBe(10);
  // The switch: a tap on the wall picks a strip.
  await pick(p, /^LEFT WALL · 2ND FL · SIDING · BELOW WINDOW$/);
  await p.click('#extfin-strips');
  await expect(p.locator('#extfin-strips')).toHaveClass(/on/);
  await expect(p.locator('#extfin-name')).toContainText('STRIP');

  // Left end: a foot in.
  await pick(p, /^LEFT WALL · 2ND FL · SIDING · STRIP · LEFT OF WINDOW$/);
  await expect(p.locator('#extfin-split-add')).toHaveText('SPLIT AT DISTANCE');
  await p.click('#extfin-split-add');
  expect(await height(p)).toBeCloseTo(1, 6);
  expect(await p.evaluate(() => DraftViewerExtFinish.splitEnd())).toBe('L');
  await expect(p.locator('#extfin-split-head')).toHaveText('SPLIT · DISTANCE FROM LEFT END');
  let now = await parts(p);
  const left = now[await p.evaluate(() => DraftViewerExtFinish.picked())];
  expect(left.t0).toBeCloseTo(left.tlo, 6);
  expect(left.t1 - left.t0).toBeCloseTo(1, 6);
  expect(left.hi - left.lo).toBeGreaterThan(8);
  await p.click('#extfin-mats [data-material="brick"]');
  const oneFoot = await finishArea(p, 'brick');

  // Right end: a foot in from the right, the strip at the end picked.
  await pick(p, /^LEFT WALL · 2ND FL · SIDING · STRIP · RIGHT OF WINDOW$/);
  await p.click('#extfin-split-add');
  expect(await p.evaluate(() => DraftViewerExtFinish.splitEnd())).toBe('R');
  now = await parts(p);
  const right = now[await p.evaluate(() => DraftViewerExtFinish.picked())];
  expect(right.t1).toBeCloseTo(right.thi, 6);
  expect(right.t1 - right.t0).toBeCloseTo(1, 6);
  await p.click('#extfin-mats [data-material="brick"]');
  expect(await finishArea(p, 'brick')).toBeCloseTo(2 * oneFoot, 1);
  // ▶ moves the line to the right: an inch narrower.
  await p.click('#extfin-split-up');
  expect(await height(p)).toBeCloseTo(11 / 12, 6);
  await p.fill('#extfin-split-at', `1'4`);
  await p.press('#extfin-split-at', 'Enter');
  expect(await height(p)).toBeCloseTo(16 / 12, 6);
  // Dragged sideways: by whole inches, and the house does not turn.
  await p.evaluate(() => DraftViewer.redraw());
  const ln = await p.evaluate(() => DraftViewerExtFinish.splitLineOnScreen());
  expect(ln).not.toBeNull();
  const yaw0 = await p.evaluate(() => DraftViewer.state.camera.yaw);
  const mx = (ln[0].x + ln[1].x) / 2, my = (ln[0].y + ln[1].y) / 2;
  await p.mouse.move(mx, my);
  await p.mouse.down();
  await p.mouse.move(mx + 6, my, { steps: 3 });
  await p.mouse.move(mx - 6, my, { steps: 3 });
  await p.mouse.up();
  const dragged = await height(p);
  expect(Math.abs(dragged * 12 - Math.round(dragged * 12))).toBeLessThan(1e-6);
  expect(dragged).not.toBeCloseTo(16 / 12, 6);
  expect(await p.evaluate(() => DraftViewer.state.camera.yaw)).toBe(yaw0);
  await p.click('#extfin-undo');
  expect(await height(p)).toBeCloseTo(16 / 12, 6);
  const twoStrips = await finishArea(p, 'brick');

  // A stone band below the window, painted after: it is in front, over the
  // foot of each strip.
  await p.click('#extfin-level');
  await pick(p, /^LEFT WALL · 2ND FL · SIDING · BELOW WINDOW$/);
  await p.click('#extfin-mats [data-material="ledgestone"]');
  expect(await finishArea(p, 'brick')).toBeLessThan(twoStrips - 1);
  expect(await p.evaluate(() => DraftViewerExtFinish.inFront())).toBe(true);
  await expect(p.locator('#extfin-fwd')).toBeDisabled();
  // SEND BACK: the strips run over it again.
  await p.click('#extfin-back');
  expect(await finishArea(p, 'brick')).toBeCloseTo(twoStrips, 1);
  expect(await p.evaluate(() => DraftViewerExtFinish.inFront())).toBe(false);
  // The strip's own BRING FORWARD / SEND BACK.
  await pick(p, /^LEFT WALL · 2ND FL · SIDING · STRIP · LEFT OF WINDOW · LEFT$/);
  await expect(p.locator('#extfin-order')).toBeVisible();
  await p.click('#extfin-back');
  expect(await finishArea(p, 'brick')).toBeLessThan(twoStrips - 0.1);
  await p.click('#extfin-fwd');
  expect(await finishArea(p, 'brick')).toBeCloseTo(twoStrips, 1);

  // Kept and back again, strips, band, order and all.
  const kept = await p.evaluate(() => JSON.parse(JSON.stringify(DraftViewerExtFinish.choices())));
  const want = await looks(p);
  const names = (await parts(p)).map(q => `${q.name}|${q.finish}|${q.colour}`);
  const words = await p.evaluate(() => DraftViewerExtFinish.changes());
  expect(words.filter(w => /^split upright at/.test(w.now)).map(w => w.now)).toEqual([`split upright at 1'-0" from the left end`, `split upright at 1'-4" from the right end`]);
  await p.evaluate(() => { delete document.body.dataset.loaded; });
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  await p.evaluate(c => DraftViewerExtFinish.restoreChoices(c), kept);
  expect(await looks(p)).toEqual(want);
  expect((await parts(p)).map(q => `${q.name}|${q.finish}|${q.colour}`)).toEqual(names);

  // REMOVE SPLIT on a strip: one strip again, in the picked strip's paint.
  await pick(p, /^LEFT WALL · 2ND FL · SIDING · STRIP · RIGHT OF WINDOW · RIGHT$/);
  await p.click('#extfin-split-del');
  now = await parts(p);
  const joined = now[await p.evaluate(() => DraftViewerExtFinish.picked())];
  expect(joined.name).toBe('LEFT WALL · 2ND FL · SIDING · STRIP · RIGHT OF WINDOW');
  expect(joined.finish).toBe('brick');
  expect(errors).toEqual([]);
});
