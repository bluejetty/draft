// SOLID FASCIA, ITS COLOUR, AND THE SHAKE HATCH ON A 3D GABLE.
//
// jb, 29 Nov 2026, TIMBER house in WALK, back wall, PLAIN painter: "can we
// add the HATCH pattern for the cedar shake, also the back fasica looks like
// it is 2 colors. and the darker color is coming through in diag lines ...
// the fascia of the roofs should be solid based on what the user selects for
// the 5.5" fascia material/color ... Make default color white and lets allow
// black and then a colorbar for now".
//
// Causes: with no rake overhang the gable triangle stood in the rake board's
// own face, the two painted in one spot came out in stripes; the gable wore
// its finish's colour but not its texture.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TIMBER = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));

const open = async page => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
};

test('the fascia is white unless picked, BLACK or any colour when picked, kept in the file', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const M = window.DraftHouseMesh, DF = window.DraftDrawingFormat;
    const colours = d => [...new Set(M.build(d).faces.filter(f => f.kind === 'fascia').map(f => f.colour.join(',')))];
    const plain = JSON.parse(JSON.stringify(saved));
    // On a PFM board (a stucco dark board wears its finish's grey, below).
    plain.roofs.forEach(r => { delete r.fasciaColor; delete r.fasciaFinish; });
    const black = JSON.parse(JSON.stringify(plain));
    black.roofs.forEach(r => { r.fasciaColor = '#1f2022'; });
    const kept = DF.roofs([{ ...plain.roofs[0], fasciaColor: '#AA3311' }], new Set(plain.levels.map(l => l.id)))[0];
    const junk = DF.roofs([{ ...plain.roofs[0], fasciaColor: 'red' }], new Set(plain.levels.map(l => l.id)))[0];
    return { white: colours(plain), black: colours(black), kept: kept.fasciaColor, junk: 'fasciaColor' in junk };
  }, TIMBER);
  expect(r.white).toEqual(['255,255,255']);
  expect(r.black).toEqual(['31,32,34']);
  expect(r.kept).toBe('#aa3311');
  expect(r.junk).toBe(false);
});

test('a gable with no rake overhang stops under the board, so the two never share a face', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const faces = window.DraftHouseMesh.build(saved).faces;
    const plane = f => {
      const n = window.DraftHouseMesh.normalOf(f.pts);
      if (Math.abs(n.y) > 0.3) return null;
      const p = f.pts[0];
      return { n, d: n.x * p.x + n.z * p.z };
    };
    // Every corner of a gable face lying in the outer face of a rake board
    // must sit a board's depth under the board's top there.
    let overlaps = 0;
    const boards = faces.filter(f => f.kind === 'fascia').map(f => ({ f, pl: plane(f) })).filter(b => b.pl);
    // The board's top over a point `s` along it (highest crossing of its outline).
    const topAt = (pts, along, s) => {
      let y = -Infinity;
      pts.forEach((q, i) => {
        const n = pts[(i + 1) % pts.length];
        const a = along(q), b = along(n);
        if ((a - s) * (b - s) > 0 || Math.abs(a - b) < 1e-9) return;
        y = Math.max(y, q.y + (n.y - q.y) * (s - a) / (b - a));
      });
      return y;
    };
    faces.filter(f => f.kind === 'gable').forEach(g => {
      const pl = plane(g);
      if (!pl) return;
      boards.forEach(({ f, pl: bp }) => {
        if (Math.abs(Math.abs(pl.n.x * bp.n.x + pl.n.z * bp.n.z) - 1) > 1e-3) return;
        if (Math.abs(pl.d * Math.sign(pl.n.x * bp.n.x + pl.n.z * bp.n.z) - bp.d) > 1e-3) return;
        const along = q => q.x * bp.n.z - q.z * bp.n.x;
        g.pts.forEach(q => {
          const top = topAt(f.pts, along, along(q));
          if (Number.isFinite(top) && q.y > top - 5.5 / 12 + 1e-3) overlaps += 1;
        });
      });
    });
    return { overlaps, gables: faces.filter(f => f.kind === 'gable').length };
  }, TIMBER);
  expect(r.gables).toBeGreaterThan(0);
  expect(r.overlaps).toBe(0);
});

test('a cedar shake gable wears the shake texture, along its wall', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const d = JSON.parse(JSON.stringify(saved));
    d.walls.forEach(w => { if ((w.view || 'plan') === 'plan') w.gableFinish = 'shake'; });
    const faces = window.DraftHouseMesh.build(d).faces.filter(f => f.kind === 'gable');
    const shake = faces.filter(f => f.wears === 'shake');
    const off = window.DraftHouseMesh.build({ ...d, finishSettings: { shake: { texture: false } } }).faces
      .filter(f => f.kind === 'gable' && f.tex);
    return {
      shake: shake.length,
      textured: shake.filter(f => f.tex && f.finish === 'shake').length,
      axisLevel: shake.filter(f => f.tex).every(f => Math.abs(Math.hypot(f.tex.ax.x, f.tex.ax.z) - 1) < 1e-6),
      off: off.length,
    };
  }, TIMBER);
  expect(r.shake).toBeGreaterThan(0);
  expect(r.textured).toBeGreaterThan(0);
  expect(r.axisLevel).toBe(true);
  expect(r.off, 'TEXTURE IN 3D off for shake: plain').toBe(0);
});

// THE DEFAULT COLOURS (jb, 29 Nov 2026): "SIDING STUCCO WHITE, SHAKE BROWNs,
// BOARD AND BATTEN WHITE", "GREY SLATE STONE", shingles dark grey / slate,
// garage overhead doors SLATE, "ext windows white frames, ext doors slate and
// slate materials. in doors white". A colour anyone picked still wins.
test('unpicked colours: white siding, slate shingles, slate outside doors, white inside doors', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const DF = window.DraftDrawingFormat;
    const door = { type: 'door' };
    const outside = DF.resolveOpeningLook(undefined, door, { exterior: true });
    const inside = DF.resolveOpeningLook(undefined, door, { exterior: false });
    const picked = DF.resolveOpeningLook({ door: { slabColor: '#aa0000', frameMaterial: 'wood' } }, door, { exterior: true });
    const win = DF.resolveOpeningLook(undefined, { type: 'window' }, { exterior: true });
    const faces = window.DraftHouseMesh.build(saved).faces;
    const kinds = k => [...new Set(faces.filter(f => f.kind === k).map(f => f.colour.join(',')))];
    return { outside, inside, picked, win, roof: kinds('roof'), overhead: kinds('overhead'), doors: kinds('door'),
      finishes: [...new Set(faces.filter(f => f.kind === 'finish' && f.finish === 'stucco').map(f => f.colour.join(',')))] };
  }, JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-movie-2storey-garage.draft'), 'utf8')));
  expect(r.outside.slabColour).toBe('#4a5058');
  expect(r.outside.frameColour).toBe('#4a5058');
  expect(r.inside.slabColour).toBe('#f4f3ee');
  expect(r.inside.frameColour).toBe('#f4f3ee');
  expect(r.picked.slabColour, 'a picked leaf colour wins').toBe('#aa0000');
  expect(r.picked.frameColour, 'a picked frame material wins').toBe('#94653c');
  expect(r.win.frameColour, 'windows keep white frames').toBe('#f4f3ee');
  expect(r.roof).toEqual(['74,80,88']);
  expect(r.overhead).toEqual(['74,80,88']);
  expect(r.doors).toContain('74,80,88');
  if (r.finishes.length) expect(r.finishes).toEqual(['246,246,243']);
});

// FASCIA MATERIAL AND SOFFIT MATERIAL (jb, 30 Nov 2026): "can PFM be default
// materia with white and black and other colors options as they are added",
// "allow user to change soffit material (i need stucco for sure, get light
// and dark stucco)".
test('fascia material: PFM by default, painted boards white until picked; soffit material stucco light or dark', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const M = window.DraftHouseMesh, WT = window.DraftWallTypes, DF = window.DraftDrawingFormat;
    const base = JSON.parse(JSON.stringify(saved));
    base.roofs.forEach(r => { delete r.fasciaColor; delete r.fasciaFinish; delete r.soffitFinish; r.overhang = 1.5; r.edgeOverhang = r.edgeOverhang && r.edgeOverhang.map(() => 1.5); });
    const withRoofs = patch => { const d = JSON.parse(JSON.stringify(base)); d.roofs.forEach(r => Object.assign(r, patch)); return d; };
    const colours = (d, k) => [...new Set(M.build(d).faces.filter(f => f.kind === k).map(f => f.colour.join(',')))];
    const ids = list => list.map(f => f.id);
    return {
      fasciaList: ids(WT.FASCIA_FINISHES).slice(0, 3),
      soffitList: ids(WT.SOFFIT_FINISHES),
      pfmColours: WT.fasciaColoursFor('pfm').map(c => c[0]),
      defaultMaterial: WT.fasciaFinishIdOf(base.roofs[0]),
      woodFascia: colours(withRoofs({ fasciaFinish: 'wood' }), 'fascia'),
      darkStuccoFascia: colours(withRoofs({ fasciaFinish: 'stucco_dark' }), 'fascia'),
      darkStuccoBlack: colours(withRoofs({ fasciaFinish: 'stucco_dark', fasciaColor: '#1f2022' }), 'fascia'),
      pfmSoffit: colours(withRoofs({ fasciaColor: '#1f2022' }), 'soffit'),
      lightSoffit: colours(withRoofs({ soffitFinish: 'stucco' }), 'soffit'),
      darkSoffit: colours(withRoofs({ soffitFinish: 'stucco_dark' }), 'soffit'),
      kept: DF.roofs([{ ...base.roofs[0], soffitFinish: 'stucco_dark' }], new Set(base.levels.map(l => l.id)))[0].soffitFinish,
    };
  }, TIMBER);
  expect(r.fasciaList).toEqual(['pfm', 'wood', 'fibre_cement']);
  expect(r.soffitList).toEqual(['pfm', 'stucco', 'stucco_dark', 'wood', 'fibre_cement']);
  expect(r.pfmColours).toEqual(['white', 'black', 'charcoal', 'slate', 'grey', 'bronze', 'beige', 'dark green']);
  expect(r.defaultMaterial).toBe('pfm');
  expect(r.woodFascia).toEqual(['255,255,255']);
  expect(r.darkStuccoFascia, 'a stucco dark board wears its finish colour').toEqual(['128,126,122']);
  expect(r.darkStuccoBlack, 'a picked colour wins').toEqual(['31,32,34']);
  expect(r.pfmSoffit, 'the PFM soffit follows the fascia colour').toEqual(['31,32,34']);
  expect(r.lightSoffit).toEqual(['246,246,243']);
  expect(r.darkSoffit).toEqual(['128,126,122']);
  expect(r.kept).toBe('stucco_dark');
});
