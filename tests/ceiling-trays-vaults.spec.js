// TRAYS AND VAULTS ON THE CEILING PLAN (jb, 29 Nov 2026): "we will need
// FLAT, and TRAY AREA (like make a shape and allow the user to raise that
// area for roof truss builtin tray (or lower the ouside edges of the area
// to frame down ceiling) and also will need ability to create vaulted
// ceilings" -- "FLAT , TRAYS, VAULTS", and the dotted lines "on the roof
// plan and the 2nd floor plan". A tray or a vault is a SHAPE on the CEILING
// plan (level 6) carrying a `ceiling` record; FLAT is the rest, at the
// plate. jb's defaults: raised 12"; DROP EDGES a 2'-0" band dropped 12";
// a vault at half the roof's pitch, or FOLLOW ROOF.
//
// The fixture is the two-storey with the garage: 2ND FL at 9.146 ft, its
// plate 8'-1 1/8" up, the roofs 4/12.
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'proto', 'repro-movie-2storey-garage.draft');
const PLATE = 9.145833333333334 + 8 + 1.125 / 12;
const BUCKET = 'model-drawing';

const sq = (x0, z0, x1, z1) => [{ x: x0, y: 0, z: z0 }, { x: x1, y: 0, z: z0 }, { x: x1, y: 0, z: z1 }, { x: x0, y: 0, z: z1 }];
const withCeilings = () => {
  const d = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const roofAt = d.levels.findIndex(l => Number(l.id) === 7);
  d.levels.splice(roofAt + 1, 0, { id: 6, name: 'CEILING', elev: d.levels[roofAt].elev, visible: true });
  d.shapes = [
    { id: 'tray', levelId: 6, points: sq(-25, 5, -15, 15), layer: 'SHAPE', ceiling: { kind: 'tray', edges: 'raise', riseIn: 12 } },
    { id: 'vault', levelId: 6, points: sq(-10, 5, 2, 15), layer: 'SHAPE', ceiling: { kind: 'vault', slope: 'half' } },
    { id: 'drop', levelId: 6, points: sq(12, 3, 22, 13), layer: 'SHAPE', ceiling: { kind: 'tray', edges: 'drop', bandIn: 24, dropIn: 12 } },
  ];
  return d;
};

test('the format keeps a tray or a vault on the CEILING plan only, inside its limits', async ({ page: p }) => {
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  const r = await p.evaluate(() => {
    const F = window.DraftDrawingFormat;
    const pts = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }];
    const read = (levelId, ceiling) => F.shapes([{ id: 's', levelId, points: pts, ceiling }], new Set([5, 6]))[0].ceiling ?? null;
    return {
      tray: read(6, { kind: 'tray' }),
      drop: read(6, { kind: 'tray', edges: 'drop', bandIn: 500, dropIn: 0.2 }),
      vault: read(6, { kind: 'vault', slope: 'follow' }),
      junk: read(6, { kind: 'dome' }),
      onFloor: read(5, { kind: 'tray' }),
    };
  });
  expect(r.tray).toEqual({ kind: 'tray', edges: 'raise', riseIn: 12 });
  expect(r.drop).toEqual({ kind: 'tray', edges: 'drop', bandIn: 96, dropIn: 1 });
  expect(r.vault).toEqual({ kind: 'vault', slope: 'follow' });
  expect(r.junk).toBeNull();
  expect(r.onFloor).toBeNull();
});

test('the ceiling steps along a cut: up into a raised tray, down for a dropped band, sloped in a vault', async ({ page: p }) => {
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  const r = await p.evaluate(drawing => {
    const G = window.DraftGeometry2D;
    const env = window.DraftCutViewEnv.buildCutViewEnv(drawing, window.DraftDrawingFormat.levels(drawing.levels));
    const list = env.ceilings();
    const at = (x, z) => Number(G.ceilingOffsetAt(list, { x, z }).toFixed(4));
    const prof = G.ceilingProfile(list, { x: -30, z: 10 }, { x: 26, z: 10 })
      .map(q => [Number((-30 + 56 * q.t).toFixed(3)), Number(q.off.toFixed(3))]);
    return {
      n: list.length,
      vaultPitch: list.find(c => c.id === 'vault').pitch,
      tray: at(-20, 10), vaultMid: at(-4, 10), vaultEdge: at(-9.5, 10), band: at(11, 8), inside: at(17, 8), flat: at(5, 25),
      prof,
      marks5: G.ceilingMarksFor(drawing, 5, 'plan').map(m => [m.id, m.dotted, m.lines.join(' / ')]),
      marks7: G.ceilingMarksFor(drawing, 7).map(m => m.dotted),
      lines7: G.ceilingMarksFor(drawing, 7).map(m => m.lines.join(' / ')),
      lines6: G.ceilingMarksFor(drawing, 6).map(m => m.lines.join(' / ')),
      marks6: G.ceilingMarksFor(drawing, 6).map(m => m.dotted),
      marks3: G.ceilingMarksFor(drawing, 3, 'plan').length,
      marks5floor: G.ceilingMarksFor(drawing, 5, 'floor').length,
    };
  }, withCeilings());
  expect(r.n).toBe(3);
  // Half the roofs' 4/12: a scissor truss at 2/12.
  expect(r.vaultPitch).toBe(2);
  expect(r.tray).toBe(1);
  // 5 ft in from the vault's nearest edge at 2/12.
  expect(r.vaultMid).toBeCloseTo(5 * 2 / 12, 3);
  expect(r.vaultEdge).toBeCloseTo(0.5 * 2 / 12, 3);
  expect(r.band).toBe(-1);
  expect(r.inside).toBe(0);
  expect(r.flat).toBe(0);
  // Along z = 10: flat, up a foot over the tray, flat, the vault's ridge
  // run, flat, down a foot over the band, flat inside the dropped tray.
  const offs = r.prof.map(q => q[1]);
  expect(Math.max(...offs)).toBeCloseTo(1, 3);
  expect(Math.min(...offs)).toBeCloseTo(-1, 3);
  expect(r.prof.some(([u, off]) => Math.abs(u + 25) < 1e-3 && off === 1)).toBe(true);
  expect(r.prof.some(([u, off]) => Math.abs(u - 10) < 1e-3 && off === -1)).toBe(true);
  // The dotted outlines: on the 2ND FL plan and the ROOF plan, solid on the
  // CEILING plan, nowhere else.
  // A tray's words only on the ROOF and CEILING plans (jb, 14 Dec 2026):
  // the floor plan draws its dotted line bare.
  expect(r.marks5).toEqual([
    ['tray', true, ''],
    ['vault', true, 'VAULTED CEILING / 2/12 SCISSOR'],
    ['drop', true, ''],
  ]);
  const said = ['TRAY CEILING / RAISED 1\'-0"', 'VAULTED CEILING / 2/12 SCISSOR', 'TRAY CEILING / 2\'-0" BAND DROPPED 1\'-0"'];
  expect(r.lines7).toEqual(said);
  expect(r.lines6).toEqual(said);
  expect(r.marks7).toEqual([true, true, true]);
  expect(r.marks6).toEqual([false, false, false]);
  expect(r.marks3).toBe(0);
  expect(r.marks5floor).toBe(0);
});

test('3D: the raised tray has a lid and sides, the band hangs down, the vault slopes up, all facing down into the rooms', async ({ page: p }, info) => {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  const file = info.outputPath('ceilings.draft');
  fs.writeFileSync(file, JSON.stringify(withCeilings()));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  const r = await p.evaluate(plate => {
    const M = window.DraftHouseMesh;
    const ceil = DraftViewer.state.faces.filter(f => f.kind === 'ceiling' && f.group === 'L5');
    const ys = f => f.pts.map(q => q.y);
    const flatAt = y => ceil.filter(f => ys(f).every(v => Math.abs(v - y) < 1e-6));
    const inBox = (f, x0, z0, x1, z1) => f.pts.every(q => q.x >= x0 - 1e-6 && q.x <= x1 + 1e-6 && q.z >= z0 - 1e-6 && q.z <= z1 + 1e-6);
    const plumb = ceil.filter(f => Math.abs(M.normalOf(f.pts).y) < 1e-6);
    const sloped = ceil.filter(f => { const n = M.normalOf(f.pts); return n.y < -0.5 && n.y > -0.999; });
    return {
      lid: flatAt(plate + 1).filter(f => inBox(f, -25, 5, -15, 15)).length,
      band: flatAt(plate - 1).filter(f => inBox(f, 10, 1, 24, 15)).length,
      trayPlumb: plumb.filter(f => inBox(f, -25, 5, -15, 15)).length,
      dropPlumb: plumb.filter(f => inBox(f, 10, 1, 24, 15)).length,
      sloped: sloped.length,
      vaultTop: Math.max(...sloped.flatMap(ys)) - plate,
      // Nothing of the FLAT ceiling is left over the tray.
      flatOverTray: flatAt(plate).filter(f => inBox(f, -24.9, 5.1, -15.1, 14.9)).length,
      allNoBack: ceil.every(f => f.noBack === true),
      // Every flat or sloped piece faces down; a side faces into the room it
      // stands over.
      down: ceil.filter(f => !plumb.includes(f)).every(f => M.normalOf(f.pts).y < 0),
      trayIn: plumb.filter(f => inBox(f, -25, 5, -15, 15)).every(f => {
        const n = M.normalOf(f.pts);
        const c = f.pts.reduce((s, q) => ({ x: s.x + q.x / f.pts.length, z: s.z + q.z / f.pts.length }), { x: 0, z: 0 });
        return n.x * (-20 - c.x) + n.z * (10 - c.z) > 0;
      }),
      counts: DraftViewer.state.counts ? { trays: DraftViewer.state.counts.trays, vaults: DraftViewer.state.counts.vaults } : null,
    };
  }, PLATE);
  expect(r.lid).toBeGreaterThan(0);
  expect(r.band).toBeGreaterThan(0);
  expect(r.trayPlumb).toBe(4);
  expect(r.dropPlumb).toBe(8);
  expect(r.sloped).toBeGreaterThanOrEqual(4);
  // 12' x 10' vault at 2/12: 5 ft to the ridge, 10" up.
  expect(r.vaultTop).toBeCloseTo(5 * 2 / 12, 3);
  expect(r.flatOverTray).toBe(0);
  expect(r.allNoBack).toBe(true);
  expect(r.down).toBe(true);
  expect(r.trayIn).toBe(true);
  expect(errors).toEqual([]);
});

const choice = (p, id) => p.locator(`[data-ceiling-pop-choice="${id}"]`);

test('MODEL: CEILING beside FLOOR offers FLAT, TRAYS, VAULTS; TRAYS goes to the CEILING plan and draws a raised tray', async ({ page: p }) => {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  const drawing = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  await h.openEditor(p, { drawing, url: '/MODEL.html?level=5&left=1&lpane=build', webgl: false });
  const key = p.locator('[data-ceiling-key]');
  await expect(key).toBeVisible();
  // Straight after FLOOR in the BUILD keys.
  const after = await p.evaluate(() => document.querySelector('[data-tool-key="floor"]').nextElementSibling?.hasAttribute('data-ceiling-key'));
  expect(after).toBe(true);
  await key.hover();
  await expect(p.locator('#ceiling-pop')).toBeVisible();
  await expect(p.locator('#ceiling-pop button')).toHaveText(['FLAT', 'TRAYS', 'VAULTS', 'BULKHEAD']);
  await choice(p, 'tray').click();
  expect(await p.evaluate(() => [Number(activeLevelId()), activeTool, floorChoice])).toEqual([6, 'shape', 'tray']);
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  await p.mouse.move(700, 400);
  const frame = await h.planFrame(p);
  for (const [x, z] of [[-25, 5], [-15, 5], [-15, 15], [-25, 15], [-25, 5]]) {
    const [px, py] = frame.at(x, z);
    await p.mouse.click(px, py);
    await p.waitForTimeout(100);
  }
  const shape = await p.evaluate(() => drawing.shapes[drawing.shapes.length - 1]);
  expect(Number(shape.levelId)).toBe(6);
  expect(shape.ceiling).toEqual({ kind: 'tray', edges: 'raise', riseIn: 12 });
  // Its panel: TRAY lit, RAISE lit, the rise in inches.
  await expect(p.locator('[data-shape-ceiling="tray"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(p.locator('[data-ceiling-edges="raise"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(p.locator('[data-ceiling-rise]')).toHaveValue('12');
  // DROP EDGES: a 2'-0" band dropped 12".
  await p.locator('[data-ceiling-edges="drop"]').click();
  expect(await p.evaluate(() => drawing.shapes[drawing.shapes.length - 1].ceiling))
    .toEqual({ kind: 'tray', edges: 'drop', bandIn: 24, dropIn: 12 });
  await p.locator('[data-ceiling-band]').fill('30');
  await p.locator('[data-ceiling-band]').press('Enter');
  expect(await p.evaluate(() => drawing.shapes[drawing.shapes.length - 1].ceiling.bandIn)).toBe(30);
  // VAULT, then FOLLOW ROOF.
  await p.locator('[data-shape-ceiling="vault"]').click();
  expect(await p.evaluate(() => drawing.shapes[drawing.shapes.length - 1].ceiling)).toEqual({ kind: 'vault', slope: 'half' });
  await expect(p.locator('[data-ceiling-pitch]')).toHaveText(/^2\/12/);
  await p.locator('[data-ceiling-slope="follow"]').click();
  expect(await p.evaluate(() => drawing.shapes[drawing.shapes.length - 1].ceiling)).toEqual({ kind: 'vault', slope: 'follow' });
  // UNDO walks it back one step.
  await p.evaluate(() => undoOnce());
  expect(await p.evaluate(() => drawing.shapes[drawing.shapes.length - 1].ceiling)).toEqual({ kind: 'vault', slope: 'half' });
  // FLAT off the key's pop-up puts the picked one back flat.
  await key.hover();
  await choice(p, 'flat').click();
  expect(await p.evaluate(() => drawing.shapes[drawing.shapes.length - 1].ceiling ?? null)).toBeNull();
  // The 2ND FL and the ROOF plan paint the marks without a fault.
  await p.evaluate(() => { drawing.shapes[drawing.shapes.length - 1].ceiling = { kind: 'tray', edges: 'raise', riseIn: 12 }; });
  await h.pickModelLevel(p, 5);
  await h.pickModelLevel(p, 7);
  expect(errors).toEqual([]);
});

test('MODEL: a tray saved comes back on the CEILING plan, and LAYOUT offers a CEILING PLAN viewport', async ({ page: p }) => {
  const drawing = withCeilings();
  await h.openEditor(p, { drawing, url: '/MODEL.html?left=1', webgl: false });
  const kept = await p.evaluate(() => drawing.shapes.filter(s => s.ceiling).map(s => [s.id, Number(s.levelId), s.ceiling.kind]));
  expect(kept).toEqual([['tray', 6, 'tray'], ['vault', 6, 'vault'], ['drop', 6, 'tray']]);
  await p.evaluate(async ({ bucket, file }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(file)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, file: drawing });
  await p.goto('/LAYOUT.html');
  await p.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const plans = await p.evaluate(() => (page._addChoices().find(([head]) => head === 'PLANS') || [null, []])[1].map(v => v.label));
  expect(plans).toContain('CEILING PLAN');
});
