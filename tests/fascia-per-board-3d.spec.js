// FASCIA AND SOFFIT PER BOARD on the 3D EXT FINISH (jb, 7 Dec 2026: "allow
// it to be a different material that allows the user to change the color,
// make it PFM default and user should most often use that one"; soffits
// "ALL / ALL THAT ARE SAME COLOR/MATERIAL / or SEPERATELY"). Each eave board
// and each rake (either side of a gable's peak) is its own piece, and the
// soffit under it another; Shift / + ADD picks more, BOTH RAKES the other
// rake, ALL SAME every board in the same look. SAVE TO DRAWING writes the
// roof's edgeTrim, kept by drawing-format and read back the same.
const { test, expect } = require('@playwright/test');
const path = require('path');

const L_HOUSE = path.join(__dirname, '..', 'proto', 'repro-L-house.draft');
const TIMBER = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');

async function viewer(p, file) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.setViewportSize({ width: 1366, height: 720 });
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  await p.click('#extfin-open');
  return errors;
}
const boards = p => p.evaluate(() => DraftViewerExtFinish.pieces().filter(x => x.cat === 'fascia' || x.cat === 'soffit')
  .map(x => ({ id: x.id, cat: x.cat, name: x.name, finish: x.finish, colour: x.colour, board: x.board })));

test('every eave board and every rake is a piece of its own, the soffit under it another', async ({ page: p }) => {
  const errors = await viewer(p, L_HOUSE);
  const list = await boards(p);
  const fascia = list.filter(x => x.cat === 'fascia'), soffit = list.filter(x => x.cat === 'soffit');
  expect(fascia.length).toBe(8);
  expect(soffit.length).toBe(8);
  expect(fascia.map(x => x.name)).toEqual(expect.arrayContaining(['FRONT EAVE', 'FRONT GABLE · LEFT RAKE', 'FRONT GABLE · RIGHT RAKE', 'BACK EAVE']));
  expect(soffit.map(x => x.name)).toContain('SOFFIT · FRONT EAVE');
  expect(fascia.every(x => x.finish === 'pfm' && x.colour === '#ffffff')).toBe(true);
  // PFM first and big; the rest under MORE.
  const front = fascia.find(x => x.name === 'FRONT GABLE · LEFT RAKE');
  await p.evaluate(id => DraftViewerExtFinish.select(id), front.id);
  await expect(p.locator('#extfin-mats .mat')).toHaveCount(2);
  await expect(p.locator('#extfin-mats .mat').first()).toHaveAttribute('data-material', 'pfm');
  await p.click('#extfin-mats [data-material="more"]');
  await expect(p.locator('#extfin-mats [data-material]')).toHaveCount(6);
  await expect(p.locator('#extfin-colours button')).toHaveCount(8);
  expect(errors).toEqual([]);
});

test('Shift adds a board, BOTH RAKES takes the other rake, ALL SAME every board in that look', async ({ page: p }) => {
  await viewer(p, L_HOUSE);
  const list = await boards(p);
  const id = n => list.find(x => x.name === n).id;
  await p.evaluate(i => DraftViewerExtFinish.select(i), id('FRONT EAVE'));
  await p.evaluate(i => DraftViewerExtFinish.select(i, true), id('BACK EAVE'));
  expect((await p.evaluate(() => DraftViewerExtFinish.targets())).sort()).toEqual([id('FRONT EAVE'), id('BACK EAVE')].sort());
  await expect(p.locator('#extfin-one')).toHaveText('THESE 2');
  await p.click('#extfin-colours [data-colour="#1f2022"]');
  const now = await boards(p);
  expect(now.filter(x => x.cat === 'fascia' && x.colour === '#1f2022').map(x => x.name).sort()).toEqual(['BACK EAVE', 'FRONT EAVE']);
  // The PFM soffit under a recoloured board goes with it.
  expect(now.find(x => x.name === 'SOFFIT · FRONT EAVE').colour).toBe('#1f2022');
  expect(now.find(x => x.name === 'SOFFIT · LEFT EAVE').colour).toBe('#ffffff');
  // BOTH RAKES.
  await p.evaluate(i => DraftViewerExtFinish.select(i), id('FRONT GABLE · LEFT RAKE'));
  await expect(p.locator('#extfin-rakes')).toBeVisible();
  await p.click('#extfin-rakes');
  expect((await p.evaluate(() => DraftViewerExtFinish.targets())).sort()).toEqual([id('FRONT GABLE · LEFT RAKE'), id('FRONT GABLE · RIGHT RAKE')].sort());
  // ALL SAME: the six white boards, not the two black.
  await p.click('#extfin-same');
  expect((await p.evaluate(() => DraftViewerExtFinish.targets())).length).toBe(6);
});

test('SAVE TO DRAWING keeps each board on its roof edge, and the house comes back the same', async ({ page: p }) => {
  await viewer(p, L_HOUSE);
  const r = await p.evaluate(() => {
    const E = DraftViewerExtFinish, V = DraftViewer;
    const by = n => E.pieces().find(x => x.name === n);
    E.select(by('BACK EAVE').id); E.apply({ colour: '#2f4a3c' });
    E.select(by('FRONT GABLE · LEFT RAKE').id); E.apply({ finish: 'stucco', colour: '#e8dcc2' });
    E.select(by('SOFFIT · RIGHT EAVE').id); E.apply({ finish: 'stucco_dark', colour: '#5a5650' });
    const look = () => E.pieces().filter(x => x.cat === 'fascia' || x.cat === 'soffit').map(x => `${x.name}|${x.finish}|${x.colour}`);
    const before = look();
    const res = DraftSaveToDrawing.apply(V.state.saved, E.drawingChanges());
    const kept = DraftDrawingFormat.roofs(res.drawing.roofs, new Set(res.drawing.levels.map(l => l.id)))[0];
    V.loadDrawing(res.drawing, 'x');
    return { before, after: look(), edgeTrim: kept.edgeTrim, records: res.records.map(x => Object.keys(x.fields)) };
  });
  expect(r.edgeTrim).toEqual([null, { fasciaColor: '#2f4a3c' }, null, { a: { fascia: 'stucco', fasciaColor: '#e8dcc2' } },
    { soffit: 'stucco_dark', soffitColor: '#5a5650' }, null]);
  expect(r.records).toEqual([['edgeTrim']]);
  expect(r.after).toEqual(r.before);
});

test('ALL FASCIA saves the roofs\' own fascia and clears the boards\' own; TIMBER\'s stucco boards go PFM', async ({ page: p }) => {
  await viewer(p, TIMBER);
  const r = await p.evaluate(() => {
    const E = DraftViewerExtFinish, V = DraftViewer;
    const f = E.pieces().find(x => x.cat === 'fascia');
    E.select(f.id); E.setAll(true); E.apply({ finish: 'pfm', colour: '#1f2022' });
    const res = DraftSaveToDrawing.apply(V.state.saved, E.drawingChanges());
    V.loadDrawing(res.drawing, 'x');
    return { roofs: res.drawing.roofs.map(x => [x.fasciaFinish || 'pfm', x.fasciaColor, !!x.edgeTrim]),
      looks: [...new Set(E.pieces().filter(x => x.cat === 'fascia').map(x => `${x.finish}|${x.colour}`))] };
  });
  expect(r.roofs.every(([fin, col, own]) => fin === 'pfm' && col === '#1f2022' && !own)).toBe(true);
  expect(r.looks).toEqual(['pfm|#1f2022']);
});
