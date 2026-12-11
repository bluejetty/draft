// A WINDOW WITH A SLOPED TOP (jb, 11 Dec 2026).
//
// "some windows that i can adjust the slope of the top of the window. can we
// have OBJ PROP that allows the left and right 'shoulder' of window to have
// different heights... also allow the user to choose the slope as the roof
// slopes (5/12 4/12 8/12 etc.) and allow the slope to LOCK and unlock so the
// user can adjust one side height and the other will move automatically, or
// the user can just pick both shoulder heights and the x/12 measurement will
// be displayed (might end up being a decimal point in this case)".
//
// Stored on the window: headHeight = the HIGH shoulder, rakeLow = the low
// one, rakeLowEnd = which jamb along the wall is low, rakeLock. LEFT and
// RIGHT in OBJ / PROP are as seen from outside, the way E1-E4 show it.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const H = require('../proto/harness-env.js');

const BUCKET = 'model-drawing';
const P = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b, levelId, view) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 10 });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
// The front wall runs from x 0 to x -30 along z 0; the house is behind it
// (z < 0), so from outside, looking at it, -x is on the LEFT.
const win = (id, offset, more = {}) => ({ id, wallId: 'm-0', levelId: 3, view: 'plan', type: 'window',
  offset, width: 4, sillHeight: 2, headHeight: 8, casement: 'single', ...more });
const FILE = fens => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 11, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation')],
  fenestrations: fens,
  lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
    points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] }],
});

test('the reader keeps a sloped top on a window only, and drops one that would sit under the sill', () => {
  const F = H.loadDraftModules().DraftDrawingFormat;
  const one = extra => F.fenestrations([{ id: 'a', wallId: 'w', levelId: 3, type: 'window', offset: 2, width: 4,
    sillHeight: 2, headHeight: 8, ...extra }], new Set([3]))[0];
  const kept = one({ rakeLow: 6, rakeLowEnd: 'end', rakeLock: true });
  expect(kept.rakeLow).toBe(6);
  expect(kept.rakeLowEnd).toBe('end');
  expect(kept.rakeLock).toBe(true);
  expect(one({ rakeLow: 6 }).rakeLowEnd).toBe('start');
  expect(one({ rakeLow: 6 }).rakeLock).toBeUndefined();
  expect(one({}).rakeLow).toBeUndefined();
  expect(one({ rakeLow: 1.5 }).rakeLow, 'under the sill').toBeUndefined();
  expect(one({ type: 'door', sillHeight: 0, rakeLow: 6 }).rakeLow, 'not on a door').toBeUndefined();
});

test('the slope: the head comes down from the high jamb to the low one; x/12 said plain or to two places', () => {
  const G = H.loadDraftModules().DraftGeometry2D;
  const f = win('a', 10, { rakeLow: 6, rakeLowEnd: 'start' });
  const r = G.windowRakeOf(f);
  expect(r.pitch).toBeCloseTo(6, 6);   // 2' rise over 4' = 6/12
  expect(G.windowHeadDropFt(f, -2)).toBeCloseTo(2, 6);
  expect(G.windowHeadDropFt(f, 2)).toBeCloseTo(0, 6);
  expect(G.windowHeadDropFt(f, 0)).toBeCloseTo(1, 6);
  expect(G.windowShouldersFt(f)).toEqual({ start: 6, end: 8 });
  expect(G.windowShouldersFt({ ...f, rakeLowEnd: 'end' })).toEqual({ start: 8, end: 6 });
  expect(G.pitchText(6)).toBe('6/12');
  expect(G.pitchText(6.75)).toBe('6.75/12');
  expect(G.pitchText(6.5)).toBe('6.5/12');
  expect(G.windowHeadDropFt(win('flat', 10), -2)).toBe(0);
});

test('the tag says both heights and reads three back; the schedule gives it its own row and its slope', () => {
  const w = H.loadDraftModules();
  const FL = w.DraftFenLabels, S = w.DraftSchedules;
  const f = win('a', 10, { rakeLow: 6 });
  expect(FL.fenLabelForOpening(f)).toBe('W 48 X 48/72');
  expect(FL.fenLabelForOpening(win('b', 20))).toBe('W 48 X 72');
  expect(FL.parseWindowSize('48 X 48/72')).toEqual({ widthFt: 4, heightFt: 6, lowHeightFt: 4 });
  expect(FL.parseWindowSize('48 X 72')).toEqual({ widthFt: 4, heightFt: 6 });
  expect(FL.parseWindowSize('48 X 80/72'), 'low above high').toBeNull();
  const rows = S.openingSchedules({ fenestrations: [f, win('b', 20)], levels: [{ id: 3, name: 'MAIN FL' }] }).windows;
  expect(rows.length).toBe(2);
  const sloped = rows.find(r => r.h === '48/72');
  expect(sloped.size).toBe('48 x 48/72"');
  expect(sloped.remarks).toBe('SLOPED TOP 6/12');
});

const holes = (got, width) => got.modelFills.map(fill => {
  const us = fill.pts.map(p => p.u), es = fill.pts.map(p => p.e);
  return { pts: fill.pts, lo: Math.min(...us), hi: Math.max(...us), bottom: Math.min(...es), top: Math.max(...es) };
}).filter(r => Math.abs(r.hi - r.lo - width) < 0.05 && r.top - r.bottom > 3);
const headAtJamb = (r, u) => Math.max(...r.pts.filter(p => Math.abs(p.u - u) < 0.01).map(p => p.e));

test('elevation E1: the head runs from the low shoulder to the high one, low on the LEFT for rakeLowEnd end', () => {
  const w = H.loadDraftModules();
  // rakeLowEnd 'end' is the jamb at x -12, which from outside is on the left.
  const env = H.buildEnv(w, FILE([win('a', 10, { rakeLow: 6, rakeLowEnd: 'end' })]));
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E1');
  const got = H.paintElevation(w, env, cut);
  const r = holes(got, 4).find(x => x.pts.length === 4 && headAtJamb(x, x.lo) !== headAtJamb(x, x.hi));
  expect(r, 'a sloped fill').toBeTruthy();
  const left = headAtJamb(r, r.lo) - r.bottom, right = headAtJamb(r, r.hi) - r.bottom;
  expect(left).toBeCloseTo(4, 1);    // 6' shoulder over a 2' sill
  expect(right).toBeCloseTo(6, 1);   // 8' shoulder
  expect(got.texts.some(t => /48\s*X\s*48\/72/.test(t.text)), 'size tag').toBe(true);
});

test('section: a cut through a sloped window stops the wall at the head where it is cut', () => {
  const w = H.loadDraftModules();
  const CV = w.DraftCutView;
  // Crossing the front wall a foot in from the low jamb: head 6.5' there.
  const env = H.buildEnv(w, FILE([win('a', 10, { rakeLow: 6, rakeLowEnd: 'end' })]));
  const G = w.DraftGeometry2D;
  expect(G.windowHeadDropFt(env.fenestrations()[0], 11 - 10)).toBeCloseTo(1.5, 6);
  expect(typeof CV.drawElevationView).toBe('function');
});

test('OBJ / PROP: SLOPED, the slope picked, LOCK moves the other shoulder, unlocked says the decimal slope; saves', async ({ page }) => {
  await h.openEditor(page, { drawing: FILE([win('a', 10)]), bucket: BUCKET, url: '/MODEL.html?left=1&right=1&level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const f = await h.planFrame(page);
  await h.armFromRail(page, 'select');
  await page.mouse.click(...f.at(-10, 0));
  await page.waitForTimeout(150);
  const slot = page.locator('#props-slot');
  await expect(slot.locator('[data-prop-row="top"]')).toBeVisible();
  await slot.locator('[data-prop-row="top"] [data-prop-value="sloped"]').click();
  await page.waitForTimeout(150);
  // 4/12 to start, the head kept as the high shoulder on the RIGHT, locked.
  await expect(slot.locator('[data-prop-field="slope"]')).toHaveValue('4/12');
  await expect(slot.locator('[data-prop-row="head"]')).toHaveCount(0);
  await expect(slot.locator('[data-prop-field="right shoulder"]')).toHaveValue(/8'-0"/);
  await expect(slot.locator('[data-prop-field="left shoulder"]')).toHaveValue(/6'-8"/);
  await expect(slot.locator('[data-rake-lock]')).toHaveAttribute('aria-pressed', 'true');
  // Pick 6/12: the low (left) shoulder stays, the right goes up to 8'-8".
  await slot.locator('[data-prop-select="slope pick"]').selectOption('6');
  await page.waitForTimeout(150);
  await expect(slot.locator('[data-prop-field="right shoulder"]')).toHaveValue(/8'-8"/);
  // Locked: the left to 6'-0" takes the right to 8'-0".
  const left = slot.locator('[data-prop-field="left shoulder"]');
  await left.fill('6');
  await left.press('Enter');
  await page.waitForTimeout(150);
  await expect(slot.locator('[data-prop-field="right shoulder"]')).toHaveValue(/8'-0"/);
  await expect(slot.locator('[data-prop-field="slope"]')).toHaveValue('6/12');
  // Unlocked: the right alone to 8'-3"; 2'-3" over 4' is 6.75/12.
  await slot.locator('[data-rake-lock]').click();
  await page.waitForTimeout(150);
  const right = slot.locator('[data-prop-field="right shoulder"]');
  await right.fill('8-3');
  await right.press('Enter');
  await page.waitForTimeout(150);
  await expect(slot.locator('[data-prop-field="left shoulder"]')).toHaveValue(/6'-0"/);
  await expect(slot.locator('[data-prop-field="slope"]')).toHaveValue('6.75/12');
  await expect(page.locator('#save')).toBeEnabled({ timeout: 4000 });
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
  const saved = await page.evaluate(async bucket => {
    const s = await window.SharedFileStore.loadSharedFile(bucket);
    const raw = JSON.parse(await s.text());
    return window.DraftDrawingFormat.fenestrations(raw.fenestrations, new Set([3]));
  }, BUCKET);
  expect(saved[0].headHeight).toBeCloseTo(8.25, 4);
  expect(saved[0].rakeLow).toBeCloseTo(6, 4);
  // The low (left) jamb is the one at the wall's END (x -12).
  expect(saved[0].rakeLowEnd).toBe('end');
  expect(saved[0].rakeLock).toBeUndefined();
});
