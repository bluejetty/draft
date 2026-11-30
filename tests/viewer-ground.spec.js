// ROUGH 3D DRAWS THE GROUND (jb, 29 Nov 2026): the grass and dirt are the
// drawing's GROUND now (ground.js, MODEL's SITE), not a box made up round the
// house: they fill the PROPERTY LINE, sit at its HEIGHT, run its DIRT deep,
// leave its hand holes open, and are gone when it is deleted. With no lot
// drawn the ground is the 15' round the house it always was.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-movie-2storey-garage.draft');
const BASE = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

async function build(p, patch) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  const r = await p.evaluate(saved => {
    const M = window.DraftHouseMesh;
    const plain = M.build(JSON.parse(JSON.stringify(saved.base)));
    const b = plain.bounds;
    const lot = [{ x: b.lo.x - 30, y: 0, z: b.lo.z - 20 }, { x: b.hi.x + 25, y: 0, z: b.lo.z - 20 },
      { x: b.hi.x + 25, y: 0, z: b.hi.z + 40 }, { x: b.lo.x - 30, y: 0, z: b.hi.z + 40 }];
    const file = JSON.parse(JSON.stringify(saved.base));
    if (saved.patch.lot) file.outlines.push({ id: 'lot', levelId: 8, site: true, points: lot });
    if (saved.patch.ground) file.ground = saved.patch.ground;
    // AN ELEVATION POINT on the lot's far corner (part 2).
    if (saved.patch.cornerIn) file.ground = { ...(file.ground || {}), elevationPoints: [{ id: 'gpt-1', x: lot[2].x, z: lot[2].z, heightIn: saved.patch.cornerIn }] };
    if (saved.patch.hole) {
      const x = b.hi.x + 10, z = b.lo.z;
      file.surfaceOpenings = [...(file.surfaceOpenings || []), { id: 'pond', hostType: 'ground', hostId: 'ground', levelId: 8,
        points: [{ x, z }, { x: x + 6, z }, { x: x + 6, z: z + 8 }, { x, z: z + 8 }] }];
    }
    const built = M.build(file);
    const grass = built.faces.filter(f => f.kind === 'ground');
    const dirt = built.faces.filter(f => f.kind === 'dirt');
    const all = grass.flatMap(f => f.pts);
    const ys = [...new Set([...grass, ...dirt].flatMap(f => f.pts.map(q => +q.y.toFixed(4))))].sort((m, n) => m - n);
    const area = fs => fs.reduce((s, f) => s + Math.abs(f.pts.reduce((a, p, i) => {
      const q = f.pts[(i + 1) % f.pts.length]; return a + p.x * q.z - q.x * p.z; }, 0) / 2), 0);
    const capX = built.dirt ? M.dirtCaps(built.dirt, { axis: 'x', value: b.hi.x + 13, keepBelow: true }) : [];
    return {
      grassCount: grass.length,
      box: all.length ? { minX: Math.min(...all.map(q => q.x)), maxX: Math.max(...all.map(q => q.x)),
        minZ: Math.min(...all.map(q => q.z)), maxZ: Math.max(...all.map(q => q.z)) } : null,
      lot: { minX: lot[0].x, maxX: lot[1].x, minZ: lot[0].z, maxZ: lot[2].z },
      house: { lo: b.lo, hi: b.hi },
      grassY: [...new Set(grass.flatMap(f => f.pts.map(q => +q.y.toFixed(4))))],
      ys, grassArea: area(grass), sides: dirt.filter(f => f.tex).length,
      plainGrade: plain.faces.filter(f => f.kind === 'ground')[0]?.pts[0].y,
      capPieces: capX.length,
      // Every dirt side faces away from the middle of the ground -- or, on
      // the pond's walls, into the pond.
      sidesRight: (() => {
        const pond = saved.patch.hole ? { x: b.hi.x + 13, z: b.lo.z + 4 } : null;
        const mid = { x: (lot[0].x + lot[1].x) / 2, z: (lot[0].z + lot[2].z) / 2 };
        return dirt.filter(f => f.tex).every(f => {
          const n = M.normalOf(f.pts), c = f.pts.reduce((a, q) => ({ x: a.x + q.x / 4, z: a.z + q.z / 4 }), { x: 0, z: 0 });
          const inPond = pond && Math.abs(c.x - pond.x) <= 3.01 && Math.abs(c.z - pond.z) <= 4.01;
          return inPond ? n.x * (pond.x - c.x) + n.z * (pond.z - c.z) > 0 : n.x * (c.x - mid.x) + n.z * (c.z - mid.z) > 0;
        });
      })(),
      groups: built.groups.map(g => g.id),
      grassUp: grass.every(f => M.normalOf(f.pts).y > 0),
      grassMaxY: all.length ? Math.max(...all.map(q => q.y)) : null,
      atCorner: (() => { const q = all.find(v => Math.hypot(v.x - lot[2].x, v.z - lot[2].z) < 1e-6); return q ? q.y : null; })(),
      // The grass where it meets the house: every grass corner on the
      // house's box edges.
      atHouse: (() => {
        const segs = (built.footprints || []).flatMap(r => r.map((p, k) => [p, r[(k + 1) % r.length]]));
        const on = v => segs.some(([p, q]) => {
          const dx = q.x - p.x, dz = q.z - p.z, L = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((v.x - p.x) * dx + (v.z - p.z) * dz) / L));
          return Math.hypot(p.x + dx * t - v.x, p.z + dz * t - v.z) < 1e-4;
        });
        return [...new Set(all.filter(on).map(v => +v.y.toFixed(3)))];
      })(),
      dirtSidesTopMax: Math.max(...dirt.filter(f => f.tex).flatMap(f => f.pts.map(q => q.y))),
      capTops: [...new Set(capX.flatMap(f => f.pts.map(q => +q.y.toFixed(3))))].length,
    };
  }, { base: BASE, patch });
  return { r, errors };
}

test('no lot: the ground is 15\' round the house at grade, as before', async ({ page }) => {
  const { r, errors } = await build(page, {});
  expect(r.grassCount).toBeGreaterThan(0);
  expect(r.box.minX).toBeCloseTo(r.house.lo.x - 15, 4);
  expect(r.box.maxZ).toBeCloseTo(r.house.hi.z + 15, 4);
  expect(r.sides).toBe(4);
  expect(errors).toEqual([]);
});

test('with a PROPERTY LINE the grass fills the lot, the house its hole', async ({ page }) => {
  const { r, errors } = await build(page, { lot: true });
  expect(r.box).toEqual(r.lot);
  expect(r.sidesRight).toBe(true);
  expect(r.grassY).toEqual([+r.plainGrade.toFixed(4)]);
  // The lot less the house: less than the whole lot, more than none.
  const lotArea = (r.lot.maxX - r.lot.minX) * (r.lot.maxZ - r.lot.minZ);
  expect(r.grassArea).toBeLessThan(lotArea - 100);
  expect(r.grassArea).toBeGreaterThan(lotArea / 2);
  expect(r.groups).toContain('ground');
  expect(errors).toEqual([]);
});

test('HEIGHT moves the whole ground as a block; DIRT sets its depth', async ({ page }) => {
  const { r, errors } = await build(page, { lot: true, ground: { heightIn: -18, dirtFt: 5 } });
  const top = +(r.plainGrade - 1.5).toFixed(4);
  expect(r.grassY).toEqual([top]);
  expect(r.ys).toEqual([+(top - 5).toFixed(4), top]);
  expect(errors).toEqual([]);
});

test('OWN SHAPE: the grass takes its own corners, not the lot\'s', async ({ page }) => {
  const own = [{ x: -60, z: -60 }, { x: 120, z: -60 }, { x: 120, z: 120 }, { x: -60, z: 120 }];
  const { r, errors } = await build(page, { lot: true, ground: { points: own } });
  expect(r.box).toEqual({ minX: -60, maxX: 120, minZ: -60, maxZ: 120 });
  expect(errors).toEqual([]);
});

test('a hole cut by hand is open in the grass, its dirt walls face into it, and a SECTION through it stops at it', async ({ page }) => {
  const whole = (await build(page, { lot: true })).r;
  const { r, errors } = await build(page, { lot: true, hole: true });
  expect(r.grassArea).toBeCloseTo(whole.grassArea - 48, 3);
  expect(r.sides).toBe(8);
  expect(r.sidesRight).toBe(true);
  // The cut at x through the pond: dirt either side of it, and either side of
  // nothing else (the house is not on that line).
  expect(r.capPieces).toBe(2);
  expect(errors).toEqual([]);
});

test('DELETED on SITE: no grass and no dirt at all', async ({ page }) => {
  const { r, errors } = await build(page, { lot: true, ground: { off: true } });
  expect(r.grassCount).toBe(0);
  expect(r.ys).toEqual([]);
  expect(r.groups).not.toContain('ground');
  expect(errors).toEqual([]);
});

// A SITE PLAN DRAWN ON ITS OWN, BROUGHT IN AS A HOLOGRAM (jb, 29 Nov 2026:
// "will the hole get created?"). The hole is never stored -- it is wherever
// a foundation stands -- so it is made in both cases: a site hologram over
// this file's own house, and a site hologram beside a house hologram in a
// file with nothing of its own.
const holoOf = (id, source, x = 0, z = 0) => ({ id, name: id.toUpperCase(), x, z, angleDeg: 0, pivotX: 0, pivotZ: 0, source });
async function buildWith(p, make) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  const r = await p.evaluate(([base, makeSrc]) => {
    const M = window.DraftHouseMesh;
    const b = M.build(JSON.parse(JSON.stringify(base))).bounds;
    const lot = [{ x: b.lo.x - 30, y: 0, z: b.lo.z - 20 }, { x: b.hi.x + 25, y: 0, z: b.lo.z - 20 },
      { x: b.hi.x + 25, y: 0, z: b.hi.z + 40 }, { x: b.lo.x - 30, y: 0, z: b.hi.z + 40 }];
    const site = { version: 1, levels: [{ id: 8, name: 'SITE', elev: 0 }], standalone: 'site',
      outlines: [{ id: 'lot', levelId: 8, site: true, points: lot }] };
    // eslint-disable-next-line no-new-func
    const file = new Function('base', 'site', makeSrc)(JSON.parse(JSON.stringify(base)), site);
    const built = M.build(file);
    const grass = built.faces.filter(f => f.kind === 'ground');
    const all = grass.flatMap(f => f.pts);
    const area = grass.reduce((s, f) => s + Math.abs(f.pts.reduce((a, q, i) => {
      const n = f.pts[(i + 1) % f.pts.length]; return a + q.x * n.z - n.x * q.z; }, 0) / 2), 0);
    // A press in the middle of the house: no grass over it.
    const mid = { x: (b.lo.x + b.hi.x) / 2, z: (b.lo.z + b.hi.z) / 2 };
    const inside = (pts, q) => { let k = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
      const u = pts[i], v = pts[j]; if ((u.z > q.z) !== (v.z > q.z) && q.x < ((v.x - u.x) * (q.z - u.z)) / (v.z - u.z) + u.x) k = !k; } return k; };
    return {
      grass: grass.length, area,
      box: all.length ? { minX: Math.min(...all.map(q => q.x)), maxX: Math.max(...all.map(q => q.x)),
        minZ: Math.min(...all.map(q => q.z)), maxZ: Math.max(...all.map(q => q.z)) } : null,
      lot: { minX: lot[0].x, maxX: lot[1].x, minZ: lot[0].z, maxZ: lot[2].z },
      overHouse: grass.some(f => inside(f.pts, mid)),
      holograms: built.counts.holograms,
    };
  }, [BASE, make]);
  return { r, errors };
}

test('a SITE PLAN hologram over this file\'s house: the grass fills its lot and the house is the hole', async ({ page }) => {
  const { r, errors } = await buildWith(page, `
    base.holograms = [{ id: 'site', name: 'SITE', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: site }];
    return base;`);
  expect(r.box).toEqual(r.lot);
  expect(r.overHouse).toBe(false);
  expect(errors).toEqual([]);
});

test('a SITE PLAN hologram beside a HOUSE hologram, nothing of this file\'s own: grass on the lot, the hologram house its hole', async ({ page }) => {
  const { r, errors } = await buildWith(page, `
    const empty = { version: 1, levels: base.levels, walls: [], floors: [], outlines: [], roofs: [] };
    empty.holograms = [
      { id: 'site', name: 'SITE', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: site },
      { id: 'house', name: 'HOUSE', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: base },
    ];
    return empty;`);
  expect(r.holograms).toBeGreaterThan(0);
  expect(r.box).toEqual(r.lot);
  expect(r.overHouse).toBe(false);
  expect(errors).toEqual([]);
});

test('ELEVATION POINTS (part 2): the grass tilts up to a point on the lot corner, flat at the house; dirt sides and a section follow', async ({ page }) => {
  const { r, errors } = await build(page, { lot: true, cornerIn: 48 });
  const grade = r.plainGrade;
  expect(r.box).toEqual(r.lot);
  expect(r.grassUp).toBe(true);
  expect(r.atCorner).toBeCloseTo(grade + 4, 4);
  expect(r.grassMaxY).toBeCloseTo(grade + 4, 4);
  expect(r.atHouse).toEqual([+grade.toFixed(3)]);
  expect(r.dirtSidesTopMax).toBeCloseTo(grade + 4, 4);
  // The section through the far side cuts a sloped top: more than a
  // bottom and one top height.
  expect(r.capPieces).toBeGreaterThan(1);
  expect(r.capTops).toBeGreaterThan(2);
  // The whole lot is still covered, less the house: same plan area as flat.
  const flat = await build(page, { lot: true });
  expect(r.grassArea).toBeCloseTo(flat.r.grassArea, 3);
  expect(errors).toEqual([]);
});
