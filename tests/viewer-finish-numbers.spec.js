// FINISH NUMBERS ON THE 3D PAGE (jb, 6 Dec 2026): every wall part wears a
// numbered FINISH; ALL reads CHANGE FINISH n and changes every part on it;
// "the user can still select induvidual panels and change the FINISH 1 to
// FINISH 7 or something if they want and only that panel will change and
// then if they change FINSIH 7 it will change along with all other used with
// FINISH 7". The customer's picks are kept in their choices and told to the
// drafter as one line per number.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');

async function viewer(p) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  return errors;
}
async function openFile(p, file) {
  await p.evaluate(() => { delete document.body.dataset.loaded; });
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
}
const parts = p => p.evaluate(() => DraftViewerExtFinish.pieces());

test('an old house: one number per look; a part moved onto another number follows that number', async ({ page: p }) => {
  const errors = await viewer(p);
  await openFile(p, FIXTURE);
  await p.click('#extfin-open');
  let all = (await parts(p)).filter(q => q.cat === 'wall' && q.layer === 'level');
  expect(all.every(q => Number.isInteger(q.no))).toBe(true);
  // Same finish and colour, same number; and the other way round.
  const lookOf = q => `${q.finish}|${q.colour}`;
  all.forEach(a => all.forEach(b => expect(a.no === b.no).toBe(lookOf(a) === lookOf(b))));
  const nums = await p.evaluate(() => DraftViewerExtFinish.numbers());
  expect(nums.length).toBeGreaterThan(1);
  const [n1, n2] = nums;
  // One part of FINISH n1 onto FINISH n2: only it changes.
  const part = all.find(q => q.no === n1.no);
  await p.evaluate(id => DraftViewerExtFinish.select(id), part.id);
  await expect(p.locator('#extfin-nos')).toBeVisible();
  await expect(p.locator(`#extfin-nos [data-finish-no="${n1.no}"]`)).toHaveClass(/on/);
  await p.click(`#extfin-nos [data-finish-no="${n2.no}"]`);
  let now = (await parts(p)).filter(q => q.cat === 'wall' && q.layer === 'level');
  const moved = now.find(q => q.id === part.id);
  expect(moved).toMatchObject({ no: n2.no, finish: n2.finish, colour: n2.colour });
  expect(now.filter(q => q.id !== part.id && q.no === n1.no).every(q => lookOf(q) === `${n1.finish}|${n1.colour}`)).toBe(true);
  // CHANGE FINISH n2 to brick: the moved part goes with it, FINISH n1 does not.
  await p.click('#extfin-all');
  await expect(p.locator('#extfin-all')).toHaveText(new RegExp(`^CHANGE FINISH ${n2.no} \\(\\d+\\)$`));
  await p.click('#extfin-mats [data-material="brick"]');
  now = (await parts(p)).filter(q => q.cat === 'wall' && q.layer === 'level');
  expect(now.filter(q => q.no === n2.no).every(q => q.finish === 'brick')).toBe(true);
  expect(now.find(q => q.id === part.id).finish).toBe('brick');
  expect(now.filter(q => q.no === n1.no).every(q => q.finish === n1.finish)).toBe(true);
  // Told to the drafter: one line for the number, one for the part moved.
  const changes = await p.evaluate(() => DraftViewerExtFinish.changes());
  expect(changes.some(c => new RegExp(`^FINISH ${n2.no} \\(\\d+ parts?\\)$`).test(c.piece) && /^brick · #/.test(c.now))).toBe(true);
  expect(changes.some(c => c.piece === part.name && new RegExp(`^FINISH ${n1.no} · `).test(c.was)
    && new RegExp(`^FINISH ${n2.no} · brick`).test(c.now))).toBe(true);
  // The choices keep the numbers: opened again, the same.
  const kept = await p.evaluate(() => JSON.parse(JSON.stringify(DraftViewerExtFinish.choices())));
  const want = (await parts(p)).map(q => `${q.name}|${q.no || ''}|${q.finish}|${q.colour}`);
  await openFile(p, FIXTURE);
  await p.evaluate(c => DraftViewerExtFinish.restoreChoices(c), kept);
  expect((await parts(p)).map(q => `${q.name}|${q.no || ''}|${q.finish}|${q.colour}`)).toEqual(want);
  expect(errors).toEqual([]);
});

test('the drawing\'s own numbers: two walls of one finish on two numbers change apart', async ({ page: p }) => {
  const errors = await viewer(p);
  const saved = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const plan = saved.walls.filter(w => (w.view || 'plan') === 'plan');
  plan.forEach(w => { w.finish = 'siding_h'; w.finishNo = 1; delete w.finishColor; });
  // Every other wall on FINISH 7, the same siding.
  plan.forEach((w, i) => { if (i % 2) w.finishNo = 7; });
  saved.finishList = [{ no: 1, finish: 'siding_h' }, { no: 7, finish: 'siding_h' }];
  const file = path.join(os.tmpdir(), `finish-numbers-${process.pid}.draft`);
  fs.writeFileSync(file, JSON.stringify(saved));
  await openFile(p, file);
  await p.click('#extfin-open');
  const walls = (await parts(p)).filter(q => q.cat === 'wall' && q.layer === 'level' && q.finish === 'siding_h');
  const seven = walls.filter(q => q.no === 7), one = walls.filter(q => q.no === 1);
  expect(seven.length).toBeGreaterThan(0);
  expect(one.length).toBeGreaterThan(0);
  await p.evaluate(id => DraftViewerExtFinish.select(id), one[0].id);
  await p.click('#extfin-all');
  await p.click('#extfin-mats [data-material="stucco"]');
  const now = (await parts(p)).filter(q => q.cat === 'wall' && q.layer === 'level');
  expect(now.filter(q => q.no === 1).every(q => q.finish === 'stucco')).toBe(true);
  expect(now.filter(q => q.no === 7).every(q => q.finish === 'siding_h')).toBe(true);
  fs.unlinkSync(file);
  expect(errors).toEqual([]);
});
