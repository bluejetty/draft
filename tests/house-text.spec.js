// HOUSE TEXT on the NOTES pad (jb, 4 Dec 2026: "a text file description
// (with the dimensions in the text) that outlines how to build the house ...
// drop into the NOTEPAD area and get the program to build the house based on
// the text file" -- "like a text file description of the house that we could
// copy and recreate the house"). The text's rules are proved in
// proto/house-text-harness.js; these press the two keys on MODEL.html.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const empty = (extra = {}) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
  ...extra,
});

async function open(page, f = empty()) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f }) => {
    localStorage.removeItem('draft.turtle');
    localStorage.removeItem('draft.notepad');
    localStorage.removeItem('draft.notepad.pages');
    localStorage.removeItem('draft.notepad.page');
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f });
  await page.goto('/MODEL.html');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
async function openNotes(page) {
  const tab = page.locator('#notes-tab');
  if (await tab.getAttribute('aria-expanded') !== 'true') await tab.click();
  await page.locator('[data-pad-tab="notes"]').click();
  await expect(page.locator('[data-notes-text]')).toBeVisible();
}
const strip = page => page.locator('#strip-message');
const errors = page => page.locator('[data-house-text-errors]');

const BUNGALOW = `ROUGH-DRAFTER HOUSE
NAME     SMITH BUNGALOW
TYPE     BUNGALOW
GARAGE   NONE
FRONT    E
OUTLINE  (outside face of wall, start at front right corner)
 1  S  40'-0"
 2  W  28'-0"
 3  N  40'-0"
 4  E  28'-0"

HEIGHTS
MAIN FL WALLS      9'-1 1/8"
FOUNDATION WALLS   8'-0"

ROOF
PITCH 6/12
OVERHANG 1'-6"
GABLE ON 2 4

DOORS
EXT 36" X 80"   WALL 1  AT 20'-0"

WINDOWS
48" X 48"  WALL 1  AT 8'-0"   SILL 3'-6"
36" X 48"  WALL 3  AT 12'-0"  SILL 3'-6"  DOUBLE
`;

async function buildFromText(page, text) {
  await openNotes(page);
  await page.locator('[data-notes-text]').fill(text);
  await page.locator('[data-house-text-build]').click();
}
const round = n => Math.round(n * 1000) / 1000;

test('BUILD FROM TEXT builds the house the text says: outline, heights, roof gables, the door and the windows where they are written', async ({ page }) => {
  await open(page);
  await buildFromText(page, BUNGALOW);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: SMITH BUNGALOW built', { timeout: 10000 });
  await expect(errors(page)).toBeHidden();
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  expect(d.buildType).toBe('bungalow');
  expect(d.projectInfo?.name).toBe('SMITH BUNGALOW');
  // THE OUTLINE IS THE WALK, north up: the 40 ft front runs S down the
  // E1 side, x = 0, and the house is 28 deep. FRONT E is the plan's turn 3.
  expect(d.planTurn).toBe(3);
  const house = d.outlines.find(o => Number(o.levelId) === 3 && !o.garage && !o.site);
  const xs = house.points.map(p => p.x), zs = house.points.map(p => p.z);
  expect([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]).toEqual([-28, 0, 0, 40]);
  // THE HEIGHTS went in as the PROJECT numbers the build reads.
  expect(round(d.levelAssemblies[3].wallHeightFt)).toBe(round(109.125 / 12));
  const main = d.walls.filter(w => Number(w.levelId) === 3);
  expect(main.length).toBeGreaterThanOrEqual(4);
  expect(main.every(w => Math.abs((w.topHeight - (w.baseHeight || 0)) - 109.125 / 12) < 0.01)).toBe(true);
  expect(d.walls.filter(w => Number(w.levelId) === 1).length, 'a foundation under it').toBeGreaterThan(0);
  // THE ROOF: gables over the two 28 ft ends, eaves front and back.
  const roof = d.roofs.find(r => Number(r.levelId) === 7 && !r.garage);
  expect(roof.pitch).toBe(6);
  const gableSides = roof.points.map((p, i) => [p, roof.points[(i + 1) % roof.points.length], roof.edges[i]])
    .filter(([, , k]) => k === 'gable').map(([a, b]) => Math.abs(a.z - b.z) < 1e-6 ? 'end' : 'side');
  expect(gableSides).toEqual(['end', 'end']);
  // THE OPENINGS: the text's three and none of the autohouse's own.
  const at = f => {
    const w = d.walls.find(x => x.id === f.wallId);
    const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, l = Math.hypot(dx, dz);
    return [round(w.start.x + dx / l * f.offset), round(w.start.z + dz / l * f.offset)];
  };
  const doors = d.fenestrations.filter(f => f.type === 'door');
  const windows = d.fenestrations.filter(f => f.type === 'window');
  expect(doors.length).toBe(1);
  expect(windows.length).toBe(2);
  // The door 20 ft along the front from the front right corner (0, 0),
  // on the wall the autohouse calls its front (E1's side).
  expect(at(doors[0])).toEqual([0, 20]);
  expect([doors[0].width, round(doors[0].headHeight), doors[0].doorType]).toEqual([3, round(80 / 12), 'ext']);
  const front = windows.find(f => at(f)[0] === 0);
  const back = windows.find(f => at(f)[0] === -28);
  expect(at(front)).toEqual([0, 8]);
  expect([front.width, front.sillHeight, front.headHeight]).toEqual([4, 3.5, 7.5]);
  // Wall 3 runs N along the back from (-28, 40): 12 ft along.
  expect(at(back)).toEqual([-28, 28]);
  expect(back.casement).toBe('double');
});

test('HOUSE TO TEXT writes the house back onto an empty NOTES page, and that text reads as the same house', async ({ page }) => {
  await open(page);
  await buildFromText(page, BUNGALOW);
  await expect(strip(page)).toContainText('built', { timeout: 10000 });
  await page.locator('[data-house-text-write]').click();
  await expect(strip(page)).toContainText('HOUSE TO TEXT: written on NOTES page 2');
  const text = await page.locator('[data-notes-text]').inputValue();
  expect(text.startsWith('ROUGH-DRAFTER HOUSE')).toBe(true);
  for (const line of ['TYPE      BUNGALOW', 'FRONT     E', 'S         40\'-0"', 'W         28\'-0"', 'MAIN FL WALLS      9\'-1 1/8"',
    'PITCH          6/12', 'OVERHANG       1\'-6"', 'GABLE ON       2 4',
    'EXT  36" X 80"  WALL 1  AT 20\'-0"', '48" X 48"  WALL 1  AT 8\'-0"  SILL 3\'-6"',
    '36" X 48"  WALL 3  AT 12\'-0"  SILL 3\'-6"  DOUBLE']) {
    expect(text, line).toContain(line);
  }
  // THE ROUND TRIP: the written text, built again, is the same house.
  const before = await page.evaluate(() => DraftHouseText.fromDrawing(drawing).house);
  await page.locator('[data-house-text-build]').click();
  // NEW's own question first: there is a house on the sheet to lose.
  const guard = page.locator('#file-guard');
  await expect(guard).toContainText('NEW clears this drawing');
  await guard.getByRole('button', { name: 'Discard' }).click();
  await expect(strip(page)).toContainText('built', { timeout: 10000 });
  const after = await page.evaluate(() => DraftHouseText.fromDrawing(drawing).house);
  expect(after.outline).toEqual(before.outline);
  expect(after.roof).toEqual(before.roof);
  expect(after.doors).toEqual(before.doors);
  expect(after.windows).toEqual(before.windows);
  expect(after.heights).toEqual(before.heights);
});

test('a roof with eaves of their own: SIDE OVERHANG on the gables, a wall named after ON its own, and HOUSE TO TEXT writes them back off the roof', async ({ page }) => {
  // jb, 5 Dec 2026: "the overhang says 0, but the roofs are actually 6inch".
  await open(page);
  await buildFromText(page, BUNGALOW.replace('GABLE ON 2 4', 'SIDE OVERHANG 0\'-6"\nGABLE ON 2 4\nOVERHANG 0\'-0" ON 3\nRAISE HEEL 6" ON 1'));
  await expect(strip(page)).toContainText('BUILD FROM TEXT: SMITH BUNGALOW built', { timeout: 10000 });
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  const roof = d.roofs.find(r => Number(r.levelId) === 7 && !r.garage);
  // Each edge by the wall under it: the front at x = 0 (wall 1), the back
  // at x = -28 (wall 3), the ends at z = 0 and z = 40 (walls 4 and 2).
  const line = roof.footprint || roof.points;
  const n = line.length;
  const by = {};
  line.forEach((p, i) => {
    const q = line[(i + 1) % n];
    const key = Math.abs(p.x - q.x) < 1e-6 ? (Math.abs(p.x) < 1 ? 'front' : 'back') : 'end';
    by[key] = [...(by[key] || []), [roof.edges[i], roof.edgeOverhang[i], (roof.edgeHeelIn || [])[i] || 0]];
  });
  expect(by.front).toEqual([['eave', 1.5, 6]]);
  expect(by.back).toEqual([['eave', 0, 0]]);
  expect(by.end).toEqual([['gable', 0.5, 0], ['gable', 0.5, 0]]);
  await page.locator('[data-house-text-write]').click();
  await expect(strip(page)).toContainText('HOUSE TO TEXT: written');
  const text = await page.locator('[data-notes-text]').inputValue();
  for (const want of ['OVERHANG       1\'-6"', 'SIDE OVERHANG  0\'-6"', 'GABLE ON       2 4', 'OVERHANG       0\'-0"  ON 3', 'RAISE HEEL     6"  ON 1']) {
    expect(text, want).toContain(want);
  }
});

test('INSIDE WALLS from text: on an outside wall to the near face, round a corner with THEN, a free wall off one, a door on one, and HOUSE TO TEXT writes them back', async ({ page }) => {
  // jb, 4-5 Dec 2026: walls that meet an outside wall first, numbered
  // clockwise, a length each; then the ones that touch no outside wall;
  // AT to the near face.
  await open(page);
  const text = BUNGALOW.replace('\nDOORS', `
INSIDE WALLS
A1  WALL 1  AT 16'-0"  W 12'-0"
A2  WALL 3  AT 10'-0"  E 10'-0"  THEN S 4'-0"  2X6
FREE WALLS
B1  OFF A1  AT 6'-0"  N 7'-0"

DOORS`).replace('AT 20\'-0"\n', 'AT 20\'-0"\nINT 30" X 80"  WALL A1  AT 3\'-0"\n');
  await buildFromText(page, text);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: SMITH BUNGALOW built', { timeout: 10000 });
  await expect(strip(page)).not.toContainText('No place');
  await expect(strip(page)).not.toContainText('No wall');
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  const ext = d.walls.find(w => Number(w.levelId) === 3 && Math.abs(w.start.x) < 0.01 && Math.abs(w.end.x) < 0.01);
  const extT = await page.evaluate(w => window.DraftWallTypes.wallThicknessFt(w), ext);
  const inside = d.walls.filter(w => Number(w.levelId) === 3 && w.refLine === 'center')
    .map(w => `${w.wallType} ${round(w.start.x)},${round(w.start.z)} ${round(w.end.x)},${round(w.end.z)}`).sort();
  // Wall 1 runs S down x = 0; A1's near face 16 ft along it, its middle
  // 1 3/4" on, 12 ft in from the inside face. A2 off wall 3 (x = -28, run N
  // from z = 40): 10 ft along is z = 30, the 2x6 middle 2 3/4" on.
  // B1 off A1, 6 ft along A1 from its start, N off A1's N face.
  const a1z = round(16 + 1.75 / 12);
  const a2z = round(30 - 2.75 / 12);
  expect(inside).toEqual([
    `stud_2x4 ${round(-extT)},${a1z} ${round(-extT - 12)},${a1z}`,
    `stud_2x4 ${round(-extT - 6 - 1.75 / 12)},${round(a1z - 1.75 / 12)} ${round(-extT - 6 - 1.75 / 12)},${round(a1z - 1.75 / 12 - 7)}`,
    `stud_2x6 ${round(-28 + extT)},${a2z} ${round(-28 + extT + 10)},${a2z}`,
    `stud_2x6 ${round(-28 + extT + 10)},${a2z} ${round(-28 + extT + 10)},${round(a2z + 4)}`,
  ].sort());
  // The autohouse's own inside walls gave way to the text's.
  const onBox = p => Math.abs(p.x) < 0.01 || Math.abs(p.x + 28) < 0.01 || Math.abs(p.z) < 0.01 || Math.abs(p.z - 40) < 0.01;
  const notOutside = d.walls.filter(w => Number(w.levelId) === 3 && (w.view || 'plan') === 'plan'
    && !(onBox(w.start) && onBox(w.end) && (Math.abs(w.start.x - w.end.x) < 0.01 || Math.abs(w.start.z - w.end.z) < 0.01)));
  expect(notOutside.length).toBe(4);
  const door = d.fenestrations.find(f => f.doorType === 'int');
  const host = d.walls.find(w => w.id === door.wallId);
  expect([round(host.start.z), round(door.offset), door.width]).toEqual([a1z, 3, 2.5]);
  await page.locator('[data-house-text-write]').click();
  await expect(strip(page)).toContainText('HOUSE TO TEXT: written');
  const back = await page.locator('[data-notes-text]').inputValue();
  for (const want of ['A1   WALL 1  AT 16\'-0"  W 12\'-0"', 'A2   WALL 3  AT 10\'-0"  E 10\'-0"  THEN S 4\'-0"  2X6',
    'B1   OFF A1  AT 6\'-0"  N 7\'-0"', 'INT  30" X 80"  WALL A1  AT 3\'-0"']) {
    expect(back, want).toContain(want);
  }
});

test('WALL NUMBERS tags each wall on the plan as the text names it, and a mistake lights the walls its line names in red', async ({ page }) => {
  // jb, 5 Dec 2026: "sure" -- to the wall-number tags and the red mistakes.
  await open(page);
  const text = BUNGALOW.replace('\nDOORS', `
INSIDE WALLS
A1  WALL 1  AT 16'-0"  W 12'-0"
FREE WALLS
B1  OFF A1  AT 6'-0"  N 7'-0"

DOORS`);
  await buildFromText(page, text);
  await expect(strip(page)).toContainText('built', { timeout: 10000 });
  const key = page.locator('[data-house-text-tags]');
  await expect(key).toBeVisible();
  await expect(key).toHaveAttribute('aria-pressed', 'false');
  await key.click();
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  const names = await page.evaluate(() => window.ModelHouseText.tagsNow().filter(t => t.level === 3).map(t => t.name).join(' '));
  expect(names).toBe('1 2 3 4 A1 B1');
  // A1's tag sits on A1: halfway along its 12 ft from the inside face.
  const a1 = await page.evaluate(() => window.ModelHouseText.tagsNow().find(t => t.name === 'A1').at);
  expect(round(a1.z)).toBe(round(16 + 1.75 / 12));
  // The tags are ink on the plan: the canvas changes when they go off.
  const shot = () => page.locator('canvas#plan, #plan canvas, canvas').first().screenshot();
  const on = await shot();
  await key.click();
  await expect(key).toHaveAttribute('aria-pressed', 'false');
  expect(Buffer.compare(on, await shot())).not.toBe(0);
  // A MISTAKE NAMING WALL 3 AND B1 lights them red, numbers on.
  const bad = text.replace('WALL 3  AT 12\'-0"', 'WALL 3  AT 39\'-0"').replace('B1  OFF A1  AT 6\'-0"', 'B1  OFF A1  AT 13\'-0"');
  await page.locator('[data-notes-text]').fill(bad);
  await page.locator('[data-house-text-build]').click();
  await expect(errors(page)).toContainText('THE WALLS THEY NAME ARE RED ON THE PLAN');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  const lit = await page.evaluate(t => [...window.ModelHouseText.wallsNamedBy(t, window.DraftHouseText.parse(t).errors.map(e => e.line))].sort().join(' '), bad);
  expect(lit).toBe('3:3 3:A1 3:B1 5:3');
});

test('a text with mistakes builds nothing and lists each mistake by its line under the pad', async ({ page }) => {
  await open(page);
  const bad = BUNGALOW.replace(' 4  E  28\'-0"', ' 4  E  27\'-0"').replace('WALL 3', 'WALL 9').replace('PITCH 6/12', 'PITCH steep');
  await buildFromText(page, bad);
  await expect(errors(page)).toBeVisible();
  await expect(errors(page)).toContainText('NOTHING BUILT');
  await expect(errors(page)).toContainText('LINE 10: the OUTLINE does not come back to its start -- it is open by 1\'-0"');
  await expect(errors(page)).toContainText('LINE 17: PITCH is rise in 12');
  await expect(errors(page)).toContainText('LINE 26: there is no wall 9');
  await expect(strip(page)).toContainText('nothing built');
  expect(await page.evaluate(() => (drawing.walls || []).length)).toBe(0);
  // Put right, the list goes and the house goes up.
  await buildFromText(page, BUNGALOW);
  await expect(errors(page)).toBeHidden();
  await expect(strip(page)).toContainText('built', { timeout: 10000 });
});

test('the two keys sit on the NOTES tab only, as CLEAR does', async ({ page }) => {
  await open(page);
  await openNotes(page);
  await expect(page.locator('[data-house-text-write]')).toBeVisible();
  await expect(page.locator('[data-house-text-build]')).toBeVisible();
  await page.locator('[data-pad-tab="calc"]').click();
  await expect(page.locator('[data-house-text-write]')).toBeHidden();
  await expect(page.locator('[data-house-text-build]')).toBeHidden();
  await page.locator('[data-pad-tab="notes"]').click();
  await expect(page.locator('[data-house-text-build]')).toBeVisible();
});

test('a 2 STOREY from text: the 2ND FL walls at their height and its windows on the 2ND FL', async ({ page }) => {
  await open(page);
  const text = BUNGALOW.replace('TYPE     BUNGALOW', 'TYPE     2 STOREY').replace('SMITH BUNGALOW', 'JONES 2 STOREY')
    .replace('MAIN FL WALLS      9\'-1 1/8"', 'MAIN FL WALLS      9\'-1 1/8"\n2ND FL WALLS       8\'-1 1/8"')
    .replace('WINDOWS\n', 'WINDOWS\n2ND FL  36" X 48"  WALL 1  AT 30\'-0"  SILL 3\'-0"\n');
  await buildFromText(page, text);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: JONES 2 STOREY built', { timeout: 10000 });
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  expect(d.buildType).toBe('twoStorey');
  const upper = d.walls.filter(w => Number(w.levelId) === 5);
  expect(upper.length).toBeGreaterThanOrEqual(4);
  expect(round(d.levelAssemblies[5].wallHeightFt)).toBe(round(97.125 / 12));
  const up = d.fenestrations.filter(f => Number(f.levelId) === 5);
  expect(up.length, 'only the text\'s one window upstairs').toBe(1);
  const w = d.walls.find(x => x.id === up[0].wallId);
  const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, l = Math.hypot(dx, dz);
  expect([round(w.start.x + dx / l * up[0].offset), round(w.start.z + dz / l * up[0].offset)]).toEqual([0, 30]);
  // AND IT WRITES BACK THE SAME.
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  expect(back).toContain('2ND FL  36" X 48"  WALL 1  AT 30\'-0"  SILL 3\'-0"');
  expect(back).toContain('2ND FL WALLS       8\'-1 1/8"');
});

test('a text with no DOORS or WINDOWS keeps the autohouse\'s own, and its front door is on wall 1, the front', async ({ page }) => {
  await open(page);
  await buildFromText(page, BUNGALOW.replace(/DOORS[\s\S]*$/, ''));
  await expect(strip(page)).toContainText('built', { timeout: 10000 });
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  expect(back).toMatch(/\nEXT  36" X 80"  WALL 1  AT /);
});

// THE GARAGE (jb, 6 Dec 2026: "need garage for sure"): its own GARAGE
// OUTLINE off a house wall, its walls G1, G2 ..., OVERHEAD doors on them.
const GARAGED = BUNGALOW.replace('TYPE     BUNGALOW', 'TYPE     2 STOREY').replace('GARAGE   NONE', 'GARAGE   ATTACHED')
  .replace('SMITH BUNGALOW', 'BROWN GARAGE').replace('GABLE ON 2 4', 'HIP ALL')
  .replace('\nDOORS', `
GARAGE OUTLINE
ON WALL 3  AT 4'-0"
G1  W  24'-0"
G2  N  24'-0"
G3  E  24'-0"
WALL HEIGHT  10'-0"
PITCH  4/12
OVERHANG  1'-0"

DOORS`)
  .replace('EXT 36" X 80"   WALL 1  AT 20\'-0"', 'EXT 36" X 80"   WALL 1  AT 20\'-0"\nOVERHEAD 192" X 84"  WALL G2  AT 12\'-0"\nEXT 32" X 80"  WALL G1  AT 12\'-0"');

test('a GARAGE from text: hung off the house wall where the text says, its overhead door on its wall, its own roof, and HOUSE TO TEXT writes it back', async ({ page }) => {
  await open(page);
  await buildFromText(page, GARAGED);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: BROWN GARAGE built', { timeout: 10000 });
  await expect(errors(page)).toBeHidden();
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  expect([d.buildType, d.garagePlan]).toEqual(['twoStorey', 'attached']);
  // THE GARAGE STANDS OFF WALL 3 -- the back, x = -28, running N from the
  // S end -- 4 ft along it, 24 ft out and 24 ft wide.
  const g = d.outlines.find(o => Number(o.levelId) === 3 && o.garage === true);
  const xs = g.points.map(p => p.x), zs = g.points.map(p => p.z);
  expect([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]).toEqual([-52, -28, 12, 36]);
  expect(d.walls.filter(w => w.body === 'garage').length).toBeGreaterThanOrEqual(3);
  // ITS DOORS ARE THE TEXT'S: the overhead door in the middle of the far
  // wall G2 (x = -52), the man door in the middle of G1 (z = 36).
  const at = f => {
    const w = d.walls.find(x => x.id === f.wallId);
    const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, l = Math.hypot(dx, dz);
    return [round(w.start.x + dx / l * f.offset), round(w.start.z + dz / l * f.offset)];
  };
  const over = d.fenestrations.filter(f => f.garage === true);
  expect(over.length).toBe(1);
  expect([over[0].doorStyle, over[0].width, round(over[0].headHeight), ...at(over[0])]).toEqual(['overhead', 16, 7, -52, 24]);
  const garageWalls = new Set(d.walls.filter(w => w.body === 'garage').map(w => w.id));
  const man = d.fenestrations.filter(f => !f.garage && garageWalls.has(f.wallId));
  expect(man.map(at)).toEqual([[-40, 36]]);
  // ITS OWN ROOF, at its own pitch.
  const roof = d.roofs.find(r => Number(r.levelId) === 7 && r.garage === true);
  expect(roof.pitch).toBe(4);
  // AND IT DIES INTO THE HOUSE: its edge on the house wall (x = -28) a
  // gable with no overhang, every other edge an eave (jb, 7 Dec 2026: the
  // house end was an eave hanging into the main roof, the gable at the far end).
  const n = roof.points.length;
  const kinds = roof.points.map((p, i) => {
    const q = roof.points[(i + 1) % n];
    return [round(p.x) === -28 && round(q.x) === -28 ? 'house' : 'out', roof.edges[i], roof.edgeOverhang[i]];
  });
  expect(kinds.filter(k => k[0] === 'house')).toEqual([['house', 'gable', 0]]);
  expect(kinds.filter(k => k[0] === 'out').every(k => k[1] === 'eave')).toBe(true);
  // AND IT WRITES BACK THE SAME.
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  for (const line of ['GARAGE    ATTACHED', 'ON WALL 3  AT 4\'-0"', 'G1  W         24\'-0"', 'G2  N         24\'-0"', 'G3  E         24\'-0"',
    'WALL HEIGHT    10\'-0"', 'PITCH          4/12', 'OVERHANG       1\'-0"',
    'OVERHEAD  192" X 84"  WALL G2  AT 12\'-0"', 'EXT  32" X 80"  WALL G1  AT 12\'-0"']) {
    expect(back, line).toContain(line);
  }
  expect(back).not.toContain('the garage');
});

test('a garage mistake builds nothing: one that never comes back to the house is listed by its line', async ({ page }) => {
  await open(page);
  await buildFromText(page, GARAGED.replace('G3  E  24\'-0"', 'G3  E  20\'-0"'));
  await expect(errors(page)).toContainText('LINE 25: the garage does not end back on a house wall');
  expect(await page.evaluate(() => (drawing.walls || []).length)).toBe(0);
});

// FIXTURES (jb, 6 Dec 2026: "kitchen cabinets and fixtures too"): each on
// a named wall, AT to its middle; an inside wall's by the side it FACES.
const FITTED = BUNGALOW.replace('NAME     SMITH BUNGALOW', 'NAME     GREEN KITCHEN').replace('\nDOORS', `
INSIDE WALLS
A1  WALL 1  AT 16'-0"  W 12'-0"

DOORS`) + `
FIXTURES
SINK CABINET    36" X 24"  WALL 3  AT 6'-0"  BOWLS DOUBLE
FRIDGE          36" X 30"  WALL 3  AT 18'-0"  NO UPPERS
ISLAND          72" X 24"  WALL 3  AT 8'-0"  OFF 3'-6"
TOILET          36" X 28"  WALL A1  AT 4'-0"  FACING N
VANITY          36" X 24"  WALL A1  AT 8'-0"  FACING S  NO SINK
`;

test('FIXTURES from text: on the outside wall facing in, on an inside wall the side it FACES, the island off its wall, and HOUSE TO TEXT writes them back', async ({ page }) => {
  await open(page);
  await buildFromText(page, FITTED);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: GREEN KITCHEN built', { timeout: 10000 });
  await expect(errors(page)).toBeHidden();
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  const fx = d.fixtures.filter(f => Number(f.levelId) === 3);
  expect(fx.map(f => f.kind).sort()).toEqual(['fridge', 'island', 'sinkbase', 'toilet', 'vanity']);
  // WHERE EACH STANDS: its middle on its wall, and the side it is on.
  const where = f => {
    const w = d.walls.find(x => x.id === f.wallId);
    const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, l = Math.hypot(dx, dz);
    const n = { x: -dz / l * f.side, z: dx / l * f.side };
    return [round(w.start.x + dx / l * f.offset), round(w.start.z + dz / l * f.offset), Math.round(n.x) + 0, Math.round(n.z) + 0];
  };
  const by = k => fx.find(f => f.kind === k);
  // Wall 3 runs N up the back, x = -28, from z = 40: 6 ft along is z = 34,
  // and the piece faces E, into the house.
  expect(where(by('sinkbase'))).toEqual([-28, 34, 1, 0]);
  expect(by('sinkbase').bowls).toBe('double');
  expect(by('fridge').uppers).toBe(false);
  expect(where(by('island')).slice(2)).toEqual([1, 0]);
  expect(by('island').standoff).toBe(3.5);
  // A1 runs W off the front at z = 16: the toilet on its N face, the vanity
  // on its S.
  expect(where(by('toilet')).slice(2)).toEqual([0, -1]);
  expect(where(by('vanity')).slice(2)).toEqual([0, 1]);
  expect(by('vanity').sink).toBe(false);
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  for (const line of ['SINK CABINET   36" X 24"  WALL 3  AT 6\'-0"  BOWLS DOUBLE', 'FRIDGE         36" X 30"  WALL 3  AT 18\'-0"  NO UPPERS',
    'ISLAND         72" X 24"  WALL 3  AT 8\'-0"  OFF 3\'-6"', 'TOILET         36" X 28"  WALL A1  AT 4\'-0"  FACING N',
    'VANITY         36" X 24"  WALL A1  AT 8\'-0"  FACING S  NO SINK']) {
    expect(back, line).toContain(line);
  }
});

const DECKED = BUNGALOW.replace('NAME     SMITH BUNGALOW', 'NAME     PATIO HOUSE') + `
DECKS
D1  ON WALL 2  AT 8'-0"  S 10'-0"  THEN W 16'-0"  THEN N 10'-0"
D1  DROP 3"
D1  STAIR ON D1.2  AT 8'-0"  CLOSED RISERS
D1  RAILING ON OPEN EDGES
D2  ON WALL 3  AT 10'-0"  W 6'-0"  THEN N 12'-0"  THEN E 6'-0"
D2  RAILING ON D2.1  D2.3  METAL
D2  RAILING ON D2.2  FROM 0'-0"  TO 4'-0"  METAL
`;

test('DECKS from text: a deck off a house wall, its stair square off the edge it names, railings round its open edges, and HOUSE TO TEXT writes it back', async ({ page }) => {
  await open(page);
  await buildFromText(page, DECKED);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: PATIO HOUSE built', { timeout: 10000 });
  await expect(errors(page)).toBeHidden();
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  const decks = d.floors.filter(f => f.deck === true);
  expect(decks.length).toBe(2);
  // Wall 2 runs W along the back of the lot side, z = 40, from x = 0: the
  // deck stands out from x = -8 to -24, z = 40 to 50.
  const box = f => {
    const xs = f.points.map(p => p.x), zs = f.points.map(p => p.z);
    return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)].map(round);
  };
  const d1 = decks.find(f => box(f)[3] === 50);
  expect(box(d1)).toEqual([-24, -8, 40, 50]);
  expect(d1.levelId).toBe(3);
  expect(d1.deckDropIn).toBe(3);
  // THE STAIR: the middle of D1.2, 8 ft along from x = -8, running S, out.
  expect(d.deckStairs.length).toBe(1);
  const st = d.deckStairs[0];
  expect([round(st.start.x), round(st.start.z), round(st.dir.x) + 0, round(st.dir.z)]).toEqual([-16, 50, 0, 1]);
  expect(st.risers).toBe('closed');
  expect(st.deckId).toBe(d1.id);
  // OPEN EDGES: D1.1, D1.3 whole, and D1.2 either side of the stair.
  const rails = d.railings.filter(r => Number(r.levelId) === 3);
  const wood = rails.filter(r => r.style === 'wood');
  expect(wood.length).toBe(4);
  const metal = rails.filter(r => r.style === 'metal');
  expect(metal.length).toBe(3);
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  for (const line of ['D1  ON WALL 2  AT 8\'-0"  S 10\'-0"  THEN W 16\'-0"  THEN N 10\'-0"', 'D1  DROP 3"',
    'D1  STAIR ON D1.2  AT 8\'-0"  CLOSED RISERS', 'D1  RAILING ON OPEN EDGES',
    'D2  ON WALL 3  AT 10\'-0"  W 6\'-0"  THEN N 12\'-0"  THEN E 6\'-0"', 'D2  RAILING ON D2.1  D2.3  METAL',
    'D2  RAILING ON D2.2  FROM 0\'-0"  TO 4\'-0"  METAL']) {
    expect(back, line).toContain(line);
  }
});

test('a deck mistake builds nothing: one that runs into the house, and a stair off an edge it does not have, listed by line', async ({ page }) => {
  await open(page);
  await buildFromText(page, `${BUNGALOW}
DECKS
D1  ON WALL 2  AT 8'-0"  N 10'-0"  THEN W 16'-0"  THEN S 10'-0"
D2  ON WALL 2  AT 8'-0"  S 10'-0"  THEN W 16'-0"  THEN N 10'-0"
D2  STAIR ON D2.4  AT 2'-0"
`);
  await expect(errors(page)).toBeVisible();
  await expect(errors(page)).toContainText('deck edge D1.1 runs inside the house');
  await expect(errors(page)).toContainText('D2 has no edge 4');
  expect(await page.evaluate(() => (drawing.floors || []).filter(f => f.deck === true).length)).toBe(0);
});

test('a garage that runs on past the house corner and back onto the next wall: its roof still dies into the house with one gable', async ({ page }) => {
  await open(page);
  // Off wall 3 (x = -28) 20 ft along, out 24 ft, up 10 ft past the
  // house's corner (z = 0) and 8" across, then back onto wall 4 -- the
  // shape of jb's MAZ garage (7 Dec 2026).
  await buildFromText(page, GARAGED.replace(`ON WALL 3  AT 4'-0"
G1  W  24'-0"
G2  N  24'-0"
G3  E  24'-0"`, `ON WALL 3  AT 20'-0"
G1  W  24'-0"
G2  N  30'-0"
G3  E  24'-8"
G4  S  10'-0"`).replace('OVERHEAD 192" X 84"  WALL G2  AT 12\'-0"', 'OVERHEAD 108" X 84"  WALL G2  AT 6\'-0"')
    .replace('WALL HEIGHT  10\'-0"\n', ''));
  await expect(strip(page)).toContainText('BUILD FROM TEXT: BROWN GARAGE built', { timeout: 10000 });
  const roof = await page.evaluate(() => JSON.parse(JSON.stringify(drawing.roofs.find(r => Number(r.levelId) === 7 && r.garage === true))));
  const n = roof.points.length;
  const gables = roof.points.map((p, i) => [p, roof.points[(i + 1) % n], roof.edges[i], roof.edgeOverhang[i]]).filter(e => e[2] === 'gable');
  // ONE GABLE, on the house wall's line (x = -28), with no overhang: not an
  // eave hanging over into the house, and not a gable at the far end.
  expect(gables.length).toBe(1);
  expect([round(gables[0][0].x), round(gables[0][1].x), gables[0][3]]).toEqual([-28, -28, 0]);
});

const STAIRED = BUNGALOW.replace('NAME     SMITH BUNGALOW', 'NAME     STAIR HOUSE') + `
STAIRS
MAIN FL  S1  STRAIGHT  WIDTH 3'-6"  TOP WALL 4 AT 14'-0" IN 10'-0"  DOWN S  RAIL BOTH
`;

test('STAIRS from text: the autohouse stair gives way to the text\'s, its top where it says and down the way it says, its hole cut, and HOUSE TO TEXT writes it back', async ({ page }) => {
  await open(page);
  await buildFromText(page, STAIRED);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: STAIR HOUSE built', { timeout: 10000 });
  await expect(errors(page)).toBeHidden();
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  // ONE STAIR: wall 4 runs E along the N side (z = 0) from x = -28, so 14 ft
  // along and 10 ft in is (-14, 10), and it runs down S (+z).
  expect(d.stairs.length).toBe(1);
  const st = d.stairs[0];
  expect([st.levelId, st.shape, st.widthFt, st.rail, round(st.start.x), round(st.start.z)]).toEqual([3, 'straight', 3.5, 'both', -14, 10]);
  expect(round(st.end.x)).toBe(-14);
  expect(st.end.z).toBeGreaterThan(st.start.z + 5);
  expect(d.surfaceOpenings.filter(o => o.stairId === st.id).length).toBe(1);
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  expect(back).toContain('MAIN FL  S1  STRAIGHT WIDTH 3\'-6"  TOP WALL 4 AT 14\'-0" IN 10\'-0"  DOWN S  RAIL BOTH');
});

// A ROOM OVER THE GARAGE (jb, 7 Dec 2026: "there should be 2 bedrooms over
// the garage"): ROOM OVER says how deep it runs off the house wall, and a
// 2ND FL inside wall starts on a garage wall by its G name.
const ROOMED = GARAGED.replace('GARAGE   ATTACHED', 'GARAGE   ATTACHED ROOM OVER')
  .replace('OVERHANG  1\'-0"\n\nDOORS', 'OVERHANG  1\'-0"\nROOM OVER  14\'-0"\n\nINSIDE WALLS\n2ND FL  A1  WALL G1  AT 6\'-0"  N 10\'-0"\n\nDOORS');

test('a room over the garage from text: as deep as ROOM OVER says, its end wall kept, a 2ND FL wall off a garage wall, and HOUSE TO TEXT writes them back', async ({ page }) => {
  await open(page);
  await buildFromText(page, ROOMED);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: BROWN GARAGE built', { timeout: 10000 });
  await expect(errors(page)).toBeHidden();
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  // THE ROOM RUNS 14 FT OFF THE HOUSE WALL (x = -28), to x = -42, and its
  // end wall across the garage stands: the text's inside walls take the
  // autohouse's away, never the room's own.
  const room = d.outlines.find(o => Number(o.levelId) === 5 && o.garage !== true && o.points.some(p => p.x < -29));
  expect(Math.min(...room.points.map(p => p.x))).toBe(-42);
  const up = d.walls.filter(w => Number(w.levelId) === 5);
  expect(up.some(w => round(w.start.x) === -42 && round(w.end.x) === -42)).toBe(true);
  // A1 STANDS OFF G1 (z = 36, running W from the house), its near face 6 ft
  // along, and runs N 10 ft into the room.
  const a1 = up.filter(w => w.refLine === 'center' && round(w.start.x) === round(w.end.x) && w.start.x < -30);
  expect(a1.length).toBe(1);
  expect(round(Math.abs(a1[0].start.z - a1[0].end.z))).toBe(10);
  expect(round(a1[0].start.x)).toBe(round(-28 - 6 - 3.5 / 24));
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  expect(back).toContain('GARAGE    ATTACHED ROOM OVER');
  expect(back).toContain('ROOM OVER      14\'-0"');
  expect(back).toMatch(/2ND FL {2}A1 {3}WALL G1 {2}AT 6'-0" {2}N 10'-0"/);
});

// THE WAY THE BEAMS RUN (jb, 7 Dec 2026: "the beam goes the wrong
// direction.. doesn't need to be the same position but keep it same
// direction"): BEAMS N-S or E-W, on the plan's compass, whatever way the
// front faces; left out, they run the long way.
test('BEAMS E-W turns the floor beams across the long way, the file keeps it, and HOUSE TO TEXT writes it back', async ({ page }) => {
  const runs = d => [...new Set((d.beams || []).filter(b => b.auto && Number(b.levelId) === 1)
    .map(b => (Math.abs(b.end.x - b.start.x) > Math.abs(b.end.z - b.start.z) ? 'E-W' : 'N-S')))];
  await open(page);
  await buildFromText(page, BUNGALOW);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: SMITH BUNGALOW built', { timeout: 10000 });
  // 40 FT N-S BY 28 E-W: left to itself the beam runs the long way, N-S.
  expect(runs(await page.evaluate(() => JSON.parse(JSON.stringify(drawing))))).toEqual(['N-S']);
  await open(page);
  await buildFromText(page, BUNGALOW.replace('FRONT    E\n', 'FRONT    E\nBEAMS    E-W\n'));
  await expect(strip(page)).toContainText('BUILD FROM TEXT: SMITH BUNGALOW built', { timeout: 10000 });
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const saved = await h.savedDrawing(page);
  expect(runs(saved)).toEqual(['E-W']);
  expect(saved.beamAxis).toBe('x');
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  expect(back).toContain('BEAMS     E-W');
  // AND OPENED AGAIN, the drawing still knows, so a rebuild keeps the way.
  await open(page, saved);
  expect(await page.evaluate(() => drawing.beamAxis)).toBe('x');
});

// FLOOR BEAMS (jb, 7 Dec 2026: "the beam should go across the whole house
// ... then those 2 other short beams ... and a really short one across the
// hallway"): the beams holding up the 2nd floor where the text puts them.
test('FLOOR BEAMS from text: the beams over the main floor where the text says, with their posts, in place of the build\'s rows, and HOUSE TO TEXT writes them back', async ({ page }) => {
  await open(page);
  // Wall 4 runs E along z = 0 from x = -28; wall 1 runs S down x = 0.
  const text = BUNGALOW.replace('TYPE     BUNGALOW', 'TYPE     2 STOREY') + `
FLOOR BEAMS
MAIN FL  BM1  WALL 4  AT 14'-0"  S 40'-0"  DROPPED  POST AT 20'-0"
MAIN FL  BM2  WALL 1  AT 10'-0"  IN 6'-0"  W 4'-0"  POST AT 0'-0"  POST AT 4'-0"
`;
  await buildFromText(page, text);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: SMITH BUNGALOW built', { timeout: 10000 });
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  const pt = p => `${round(p.x)},${round(p.z)}`;
  const over = d.beams.filter(b => Number(b.levelId) === 3 && b.view === 'floor');
  expect(over.map(b => `${pt(b.start)}>${pt(b.end)} ${b.mode} ${b.auto}`)).toEqual(['-14,0>-14,40 dropped false', '-6,10>-10,10 flush false']);
  expect(d.columns.filter(c => Number(c.levelId) === 3 && c.view === 'floor').map(c => pt(c.point))).toEqual(['-14,20', '-6,10', '-10,10']);
  // THE 2ND FLOOR'S OWN STAIR FRAMING GOES WITH THE ROWS: the text's beams
  // are that floor's framing.
  expect(d.beams.filter(b => Number(b.levelId) === 5 && b.view === 'floor' && b.stairId != null)).toEqual([]);
  // DRAWN OVER THE MAIN FLOOR PLAN, as the plan sheet shows them.
  await expect(page.locator('#plan')).toHaveAttribute('data-beams-above', '2');
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  expect(back).toContain('MAIN FL  BM1  WALL 4  AT 14\'-0"  S 40\'-0"  DROPPED  POST AT 20\'-0"');
  expect(back).toContain('MAIN FL  BM2  WALL 1  AT 10\'-0"  IN 6\'-0"  W 4\'-0"  POST AT 0\'-0"  POST AT 4\'-0"');
});

// THE 2ND FLOOR'S OWN OUTLINE (jb, 7 Dec 2026): out 2 ft past both long
// walls, and 4 ft and 6 ft short of the two ends, which stay 1 storey.
const UPPERED = BUNGALOW.replace('NAME     SMITH BUNGALOW', 'NAME     UPPER HOUSE').replace('TYPE     BUNGALOW', 'TYPE     2 STOREY')
  .replace('GABLE ON 2 4', 'HIP ALL').replace('\nHEIGHTS', `
2ND FL OUTLINE
START  WALL 1  AT 4'-0"  OUT 2'-0"
1  S  30'-0"
2  W  32'-0"
3  N  30'-0"
4  E  32'-0"

HEIGHTS`).replace('36" X 48"  WALL 3  AT 12\'-0"  SILL 3\'-6"  DOUBLE', '36" X 48"  WALL 3  AT 12\'-0"  SILL 3\'-6"  DOUBLE\n2ND FL 48" X 48"  WALL 2  AT 16\'-0"  SILL 3\'-0"')
  .replace('EXT 36" X 80"   WALL 1  AT 20\'-0"', 'EXT 72" X 80"   WALL 1  AT 20\'-0"  GARDEN');

test('a 2ND FL OUTLINE from text: the 2nd floor where it says, its window on its own wall 2, one roof over it and low ones past it, a GARDEN door, and HOUSE TO TEXT writes them back', async ({ page }) => {
  await open(page);
  await buildFromText(page, UPPERED);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: UPPER HOUSE built', { timeout: 10000 });
  await expect(errors(page)).toBeHidden();
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  // THE 2ND FLOOR: x -30 to 2, z 4 to 34 -- 2 ft out past the main floor's
  // long walls (x -28 and 0), short of its ends (z 0 and 40).
  const box = pts => [Math.min(...pts.map(p => p.x)), Math.max(...pts.map(p => p.x)), Math.min(...pts.map(p => p.z)), Math.max(...pts.map(p => p.z))].map(round);
  const upOutline = d.outlines.filter(o => Number(o.levelId) === 5 && o.garage !== true);
  expect(upOutline.length).toBe(1);
  expect(box(upOutline[0].points)).toEqual([-30, 2, 4, 34]);
  const upFloor = d.floors.filter(f => Number(f.levelId) === 5 && (f.view || 'floor') === 'floor');
  expect(box(upFloor[0].points)).toEqual([-30, 2, 4, 34]);
  // ITS WALLS STAND ON THAT RING, none on the main floor's.
  const upWalls = d.walls.filter(w => Number(w.levelId) === 5 && (w.view || 'plan') === 'plan');
  expect(box(upWalls.flatMap(w => [w.start, w.end]))).toEqual([-30, 2, 4, 34]);
  // ITS WALL 2 (W 32 ft along z = 34) TAKES THE 2ND FL WINDOW, 16 ft along.
  const win = d.fenestrations.find(f => f.type === 'window' && Number(f.levelId) === 5);
  const host = d.walls.find(w => w.id === win.wallId);
  expect([round(host.start.z), round(host.end.z)]).toEqual([34, 34]);
  // ONE ROOF OVER THE 2ND FLOOR, and the 1 storey ends roofed low off the
  // main floor's walls, each dying into the 2nd floor flush.
  const roofs = d.roofs.filter(r => Number(r.levelId) === 7);
  const low = roofs.filter(r => Number(r.sourceLevelId) === 3);
  expect(roofs.length - low.length).toBe(1);
  expect(low.length).toBe(2);
  low.forEach(r => expect(r.edges.filter((e, i) => e === 'gable' && Number(r.edgeOverhang[i]) === 0).length).toBeGreaterThanOrEqual(1));
  // THE GARDEN DOOR IS THE DOOR TOOL'S GARDEN.
  expect(d.fenestrations.find(f => f.type === 'door' && f.doorType === 'ext').doorStyle).toBe('garden');
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  for (const line of ['2ND FL OUTLINE', 'START  WALL 1  AT 4\'-0"  OUT 2\'-0"', '2ND FL  48" X 48"  WALL 2  AT 16\'-0"', 'WALL 1  AT 20\'-0"  GARDEN']) {
    expect(back, line).toContain(line);
  }
});

// THE MAIN FLOOR PAST THE 2ND FLOOR, ITS OWN WAY (jb, 7 Dec 2026, a dining
// room with no 2nd floor over it: "that back roof should drop", its walls
// 2 ft taller): a SHED off the 2nd floor's wall at 3/12, a raised heel for
// the taller walls, dropped onto the main floor -- and the 2nd floor's own
// roof drawn whole on the ROOF plan ("the roof has a blank spot").
test('a LOW ROOF from text: a 3/12 shed off the 2nd floor over walls 2 ft taller, the 2nd floor roof whole on the ROOF plan, and HOUSE TO TEXT writes it back', async ({ page }) => {
  await open(page);
  await buildFromText(page, UPPERED.replace('HIP ALL', 'HIP ALL\nLOW ROOF ON WALL 2  SHED  WALLS 11\'-1 1/8"  PITCH 3/12'));
  await expect(strip(page)).toContainText('BUILD FROM TEXT: UPPER HOUSE built', { timeout: 10000 });
  await expect(errors(page)).toBeHidden();
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  const roofs = d.roofs.filter(r => Number(r.levelId) === 7);
  const upper = roofs.filter(r => Number(r.sourceLevelId) === 5);
  expect(upper.length).toBe(1);
  // THE ROOF PLAN CUTS NOTHING OUT OF THE 2ND FLOOR'S ROOF.
  const exclude = await page.evaluate(() => window.DraftGeometry2D.roofBearing({ roofs: drawing.roofs.filter(r => Number(r.levelId) === 7),
    walls: drawing.walls, outlines: drawing.outlines, levels: drawing.levels }).map(b => b.exclude.length));
  expect(exclude.every(n => n === 0)).toBe(true);
  // THE LOW ROOFS: dropped onto the main floor; the one on wall 2's end a
  // shed (one eave, the rest gables) at 3/12, raised 2 ft but where it
  // dies into the 2nd floor; the other end the roof's own 6/12 hip.
  const low = roofs.filter(r => Number(r.sourceLevelId) === 3);
  expect(low.length).toBe(2);
  low.forEach(r => expect(r.drawnOn).toBe(5));
  const shed = low.find(r => Number(r.pitch) === 3);
  expect(shed.edges.filter(e => e === 'eave').length).toBe(1);
  expect(shed.edgeHeelIn.map((v, i) => (Number(shed.edgeOverhang[i]) === 0 ? 'flush' : v)).sort()).toEqual([24, 24, 24, 'flush']);
  expect(low.find(r => r !== shed).pitch).toBe(6);
  // the shed's flat side dies into the 2nd floor wall: no gable wall of its own there (3D stub)
  const flushAt = shed.edgeOverhang.map((v, i) => (Number(v) === 0 && shed.edges[i] === 'gable' ? i : -1)).filter(i => i >= 0);
  expect(flushAt.length).toBeGreaterThan(0);
  expect(flushAt.some(i => shed.edgeOpen && shed.edgeOpen[i] === true)).toBe(true);
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  expect(back).toContain('LOW ROOF ON WALL 2  SHED  WALLS 11\'-1 1/8"  PITCH 3/12');
});

// A FRONT STEP (jb, 7 Dec 2026: "the front step and column aren't
// showing"): a deck dropped 24", grey like concrete, its stair the step down,
// and a post standing on its corner with a pile under it.
test('a front step from text: a deck dropped 24", TOP VINYL GREY and SIDES PAINTED GREY, a POST on its edge with a pile under it, and HOUSE TO TEXT writes it back', async ({ page }) => {
  await open(page);
  await buildFromText(page, DECKED.replace('D1  DROP 3"', 'D1  DROP 24"\nD1  TOP VINYL GREY\nD1  SIDES PAINTED GREY\nD1  POST ON D1.1  AT 2\'-0"'));
  await expect(strip(page)).toContainText('BUILD FROM TEXT: PATIO HOUSE built', { timeout: 10000 });
  await expect(errors(page)).toBeHidden();
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  const d1 = d.floors.find(f => f.deck === true && Math.max(...f.points.map(p => p.z)) > 49);
  expect(d1.deckDropIn).toBe(24);
  expect([d1.deckTop, d1.deckSide]).toEqual(['vinyl', 'painted']);
  // GREY is the vinyl's first colour, kept as no key; the paint's is said.
  expect(await page.evaluate(f => [DraftDeckFinishes.topOf(f).colour, DraftDeckFinishes.sideOf(f).colour], d1)).toEqual(['#9a9a96', '#9a9ea2']);
  // THE POST: D1.1 runs S from (-8, 40); 2 ft along, 3" in onto the deck.
  const posts = d.columns.filter(c => (c.view || 'plan') === 'plan' && Number(c.levelId) === 3);
  expect(posts.length).toBe(1);
  expect([round(posts[0].point.x), round(posts[0].point.z)]).toEqual([round(-8.25), 42]);
  const piles = d.columns.filter(c => c.view === 'foundation' && Math.hypot(c.point.x - posts[0].point.x, c.point.z - posts[0].point.z) < 0.05);
  expect(piles.length).toBe(1);
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  for (const line of ['D1  DROP 24"', 'D1  TOP VINYL GREY', 'D1  SIDES PAINTED GREY', 'D1  POST ON D1.1  AT 2\'-0"']) {
    expect(back, line).toContain(line);
  }
  // THE POST AND ITS PILE ARE WRITTEN, not left among the columns.
  const left = (back.match(/(\d+) columns?\b/) || [0, 0])[1];
  expect(Number(left)).toBe(d.columns.length - 2);
});

// TWO GARAGES (jb, 8 Dec 2026: a side-by-side duplex, "the roof needs
// work"): the second a GARAGE 2 OUTLINE, its walls H1, H2 ...; each garage
// roofed on its own, dying into the house, gabled where its GABLE ON says.
const TWO_GARAGED = `ROUGH-DRAFTER HOUSE
NAME     TWIN GARAGES
TYPE     BUNGALOW
GARAGE   ATTACHED
FRONT    S
OUTLINE
 1  W  60'-0"
 2  N  30'-0"
 3  E  60'-0"
 4  S  30'-0"

ROOF
PITCH 6/12
OVERHANG 2'-0"
GABLE ON 2 4

GARAGE OUTLINE
ON WALL 1  AT 2'-0"
G1  S  20'-0"
G2  W  20'-0"
G3  N  20'-0"
PITCH  6/12
OVERHANG  2'-0"
GABLE ON  G2

GARAGE 2 OUTLINE
ON WALL 1  AT 38'-0"
H1  S  20'-0"
H2  W  20'-0"
H3  N  20'-0"
PITCH  6/12
OVERHANG  2'-0"
GABLE ON  H2

DOORS
EXT 36" X 80"   WALL 1  AT 30'-0"
OVERHEAD 192" X 84"  WALL G2  AT 10'-0"
OVERHEAD 192" X 84"  WALL H2  AT 10'-0"
`;

test('two garages from text: the second off its own wall, each its own roof gabled at the front and dying into the house, its door on H2, and HOUSE TO TEXT writes them back', async ({ page }) => {
  await open(page);
  await buildFromText(page, TWO_GARAGED);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: TWIN GARAGES built.', { timeout: 10000 });
  await expect(strip(page)).not.toContainText('No ');
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  const garages = d.outlines.filter(o => Number(o.levelId) === 3 && o.garage === true);
  expect(garages.map(o => Number(o.garageNo) || 1).sort()).toEqual([1, 2]);
  // EACH GARAGE ITS OWN ROOF: its front a gable with an overhang, its back
  // on the house wall a gable with none, its sides eaves.
  const groofs = d.roofs.filter(r => Number(r.levelId) === 7 && r.garage === true);
  expect(groofs.length).toBe(2);
  groofs.forEach(roof => {
    const n = roof.points.length;
    const zs = roof.points.map(p => p.z);
    const front = Math.max(...zs);
    const edges = roof.points.map((p, i) => ({ p, q: roof.points[(i + 1) % n], kind: roof.edges[i], over: roof.edgeOverhang[i] }));
    const across = edges.filter(e => Math.abs(e.p.z - e.q.z) < 1e-6);
    expect(across.find(e => Math.abs(e.p.z - front) < 1e-6).kind).toBe('gable');
    expect(across.filter(e => e.kind === 'gable' && Number(e.over) === 0).length).toBe(1);
    expect(edges.filter(e => Math.abs(e.p.x - e.q.x) < 1e-6).every(e => e.kind === 'eave')).toBe(true);
  });
  // THE HOUSE ROOF IS THE HOUSE ALONE: no union with either garage.
  const house = d.roofs.filter(r => Number(r.levelId) === 7 && r.garage !== true);
  expect(house.length).toBe(1);
  expect(Math.max(...house[0].points.map(p => p.z))).toBeLessThan(5);
  // THE SECOND GARAGE'S OVERHEAD DOOR is on its own wall H2.
  const g2 = new Set(d.walls.filter(w => w.body === 'garage').map(w => w.id));
  expect(d.fenestrations.filter(f => f.garage === true && g2.has(f.wallId)).length).toBe(2);
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  for (const line of ['GARAGE 2 OUTLINE', 'H1  S         20\'-0"', 'GABLE ON       G2', 'GABLE ON       H2',
    'OVERHEAD  192" X 84"  WALL H2  AT 10\'-0"', 'OVERHEAD  192" X 84"  WALL G2  AT 10\'-0"']) {
    expect(back, line).toContain(line);
  }
  const again = await page.evaluate(t => DraftHouseText.parse(t), back);
  expect(again.ok).toBe(true);
});

// A GABLE ON PART OF A STRAIGHT SIDE (the duplex's side gable running on
// into its back wing's eave): two walls in one line, one named.
const WINGED = `ROUGH-DRAFTER HOUSE
NAME     WING HOUSE
TYPE     BUNGALOW
GARAGE   NONE
FRONT    S
OUTLINE
 1  W  40'-0"
 2  N  20'-0"
 3  N  8'-0"
 4  E  12'-0"
 5  S  8'-0"
 6  E  28'-0"
 7  S  20'-0"

ROOF
PITCH 6/12
OVERHANG 2'-0"
GABLE ON 2 4 7

WINDOWS
36" X 48"  WALL 3  AT 4'-0"  SILL 3'-6"
`;

test('a gable on part of a straight side: the roof edge is cut where the two walls meet, the wing\'s side stays an eave, its window stays on wall 3, and HOUSE TO TEXT writes the two walls back', async ({ page }) => {
  await open(page);
  await buildFromText(page, WINGED);
  await expect(strip(page)).toContainText('BUILD FROM TEXT: WING HOUSE built.', { timeout: 10000 });
  await expect(strip(page)).not.toContainText('No roof edge');
  const d = await page.evaluate(() => JSON.parse(JSON.stringify(drawing)));
  const roof = d.roofs.find(r => Number(r.levelId) === 7);
  const n = roof.points.length;
  const leftX = Math.min(...roof.points.map(p => p.x));
  const left = roof.points.map((p, i) => ({ p, q: roof.points[(i + 1) % n], kind: roof.edges[i] }))
    .filter(e => Math.abs(e.p.x - leftX) < 1e-6 && Math.abs(e.q.x - leftX) < 1e-6)
    .map(e => [round(Math.max(e.p.z, e.q.z) - Math.min(e.p.z, e.q.z)) > 20 ? 'main' : 'wing', e.kind]);
  expect(left.sort()).toEqual([['main', 'gable'], ['wing', 'eave']]);
  const back = await page.evaluate(() => DraftHouseText.write(DraftHouseText.fromDrawing(drawing).house));
  for (const line of ['2   N         20\'-0"', '3   N         8\'-0"', 'GABLE ON       2 4 7', '36" X 48"  WALL 3  AT 4\'-0"']) {
    expect(back, line).toContain(line);
  }
  expect(back).not.toContain('drawn along an outside wall');
});
