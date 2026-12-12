// THE 3D VIEWER (jb, 25 Nov 2026) -- viewer/index.html, a separate program.
//
// Two promises are held here.
//
// 1. THE 2D DRAFTER NEVER LOADS 3D. jb: "if i just delete it all the 2d stuff
//    will still work?" -- yes, because no 2D page asks for anything in
//    viewer/ or for three.js. The pages are read off the disk (as
//    no-third-party.spec.js does), so a page added tomorrow is covered.
//    MODEL.dc.html is the one exception: the OLD editor has always loaded
//    three.js for its own wireframe, and it is not the page jb draws on.
//    The sheet pages' 3D tiles (view3d-host.js, 27 Nov 2026) open viewer/
//    in a FRAME, a separate page: none of its code runs in the sheet, and
//    with viewer/ gone the tile says so (tests/realestate-3d.spec.js).
//
// 2. THE VIEWER BUILDS THE HOUSE from a .draft and from a SAVE AS ZIP, with
//    the plain-canvas painter jb's own PC (no graphics card, no WebGL) uses.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'proto', 'repro-movie-2storey-garage.draft');
const OLD_EDITOR_WITH_ITS_OWN_THREE = new Set(['MODEL.dc.html']);
const TWO_D_PAGES = fs.readdirSync(ROOT)
  .filter(name => name.endsWith('.html') && !OLD_EDITOR_WITH_ITS_OWN_THREE.has(name))
  .sort();
const is3D = url => /\/viewer\/|three-[\d.]+(\.min)?\.js|orbitcontrols/i.test(url);

test('the scan finds the 2D pages, MODEL.html among them', () => {
  expect(TWO_D_PAGES.length).toBeGreaterThan(5);
  expect(TWO_D_PAGES).toContain('MODEL.html');
});

test('no 2D page names the viewer or three.js in its source', () => {
  const offenders = TWO_D_PAGES.filter(name => {
    const html = fs.readFileSync(path.join(ROOT, name), 'utf8');
    return /<script[^>]+src=["'][^"']*(viewer\/|three-[\d.]+)/i.test(html);
  });
  expect(offenders).toEqual([]);
});

for (const page of ['MODEL.html', 'LAYOUT.html', 'index.html']) {
  test(`${page} loads without asking for any 3D file`, async ({ page: p }) => {
    const asked = [];
    p.on('request', req => { if (is3D(req.url())) asked.push(req.url()); });
    await p.goto(`/${page}`);
    await p.waitForLoadState('load');
    expect(asked).toEqual([]);
    expect(await p.evaluate(() => typeof window.THREE)).toBe('undefined');
  });
}

async function openViewer(p, painter = 'plain') {
  const errors = [];
  const urls = [];
  p.on('pageerror', e => errors.push(String(e)));
  p.on('request', req => urls.push(req.url()));
  // These tests look at the whole house, below grade too: a plain WHITE
  // background, not SCENE (COLOUR's own since jb, 6 Dec 2026), which
  // leaves out all below the grass.
  await p.addInitScript(() => { try { if (!localStorage.getItem('draft-viewer-backdrop:colour')) localStorage.setItem('draft-viewer-backdrop:colour', 'white'); } catch (e) { /* none */ } });
  await p.goto(`/viewer/index.html?painter=${painter}`);
  await p.waitForSelector('body[data-ready="1"]');
  const origin = new URL(p.url()).origin;
  // Read when asked, so requests made after this call count too.
  const offSite = { toJSON: () => urls.filter(u => /^https?:/i.test(u) && !u.startsWith(origin)) };
  return { errors, offSite, offSiteNow: () => offSite.toJSON() };
}

// Pixels on the plain canvas that are not the stage colour.
const inkedPixels = p => p.evaluate(() => {
  const c = document.getElementById('plain');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 16) {
    if (Math.abs(d[i] - 0xdf) + Math.abs(d[i + 1] - 0xe6) + Math.abs(d[i + 2] - 0xee) > 30) n += 1;
  }
  return n;
});

test('the viewer opens a .draft and builds the house on the plain canvas', async ({ page: p }) => {
  const { errors, offSiteNow } = await openViewer(p, 'plain');
  expect(await p.evaluate(() => document.body.dataset.painter)).toBe('plain');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => document.body.dataset.loaded && Number(document.body.dataset.frames) > 0);
  const s = await p.evaluate(() => ({ counts: DraftViewer.state.counts, faces: DraftViewer.state.faces.length,
    kinds: [...new Set(DraftViewer.state.faces.map(f => f.kind))].sort(), drawn: DraftViewer.state.lastDrawn }));
  // 8 house walls a storey on two storeys, 4 garage walls, 8 foundation walls.
  expect(s.counts.walls).toBe(12 + 4);
  expect(s.counts.foundationWalls).toBe(8);
  expect(s.counts.roofs).toBeGreaterThan(0);
  expect(s.kinds).toEqual(expect.arrayContaining(['wall', 'garageWall', 'foundation', 'footing', 'floor', 'slab', 'roof']));
  expect(s.drawn).toBeGreaterThan(20);
  expect(await inkedPixels(p)).toBeGreaterThan(2000);
  expect(errors).toEqual([]);
  expect(offSiteNow()).toEqual([]);
});

test('the heights are the level stack the elevations use', async ({ page: p }) => {
  await openViewer(p, 'plain');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => document.body.dataset.loaded);
  const r = await p.evaluate(() => {
    const saved = DraftViewer.state;   // faces already built
    const top = kind => Math.max(...saved.faces.filter(f => f.kind === kind).flatMap(f => f.pts.map(q => q.y)));
    const low = kind => Math.min(...saved.faces.filter(f => f.kind === kind).flatMap(f => f.pts.map(q => q.y)));
    return { wallTop: top('wall'), fdnTop: top('foundation'), footingLow: low('footing'), roofLow: low('roof') };
  });
  // 2ND FL: main deck at 0, 8'-1 1/8" walls, a 12 5/8" TJI deck, 8' walls on it.
  expect(r.wallTop).toBeGreaterThan(17);
  expect(r.wallTop).toBeLessThan(17.3);
  // The concrete stops a plate under the main floor's bearing line.
  expect(r.fdnTop).toBeCloseTo(-1.177, 2);
  expect(r.footingLow).toBeLessThan(-9.5);
  // The roof's eave is above the garage's own plate, not on the ground.
  expect(r.roofLow).toBeGreaterThan(8);
});

test('the viewer opens a SAVE AS ZIP and finds the drawing inside it', async ({ page: p }) => {
  const { errors } = await openViewer(p, 'plain');
  const text = fs.readFileSync(FIXTURE, 'utf8');
  const built = await p.evaluate(async drawingText => {
    const blob = await DraftZipBundle.writeZip([
      { name: 'house.draft', data: drawingText },
      { name: 'holograms/', data: '' },
      { name: 'notes/house NOTES.txt', data: 'CALL THE ENGINEER' },
    ]);
    const file = new File([blob], 'house.zip', { type: 'application/zip' });
    const result = await DraftViewer.openFile(file);
    return { faces: result ? result.faces.length : 0, name: DraftViewer.state.name };
  }, text);
  expect(built.name).toBe('house.draft');
  expect(built.faces).toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('a file that is not a drawing says so instead of breaking', async ({ page: p }) => {
  const { errors } = await openViewer(p, 'plain');
  await p.setInputFiles('#file', { name: 'junk.draft', mimeType: 'application/json', buffer: Buffer.from('not json') });
  await p.waitForFunction(() => document.body.dataset.loaded === 'error');
  await expect(p.locator('#status')).toContainText('Could not open junk.draft');
  expect(errors).toEqual([]);
});

test('the mouse turns and zooms the house, and FIT brings it back', async ({ page: p }) => {
  await openViewer(p, 'plain');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => document.body.dataset.loaded);
  const cam = () => p.evaluate(() => ({ ...DraftViewer.state.camera }));
  const before = await cam();
  const box = await p.locator('#stage').boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width / 2 + 100, box.y + box.height / 2 + 40, { steps: 5 });
  await p.mouse.up();
  const turned = await cam();
  expect(turned.yaw).not.toBeCloseTo(before.yaw, 1);
  expect(turned.pitch).not.toBeCloseTo(before.pitch, 1);
  await p.mouse.wheel(0, 400);
  expect((await cam()).dist).toBeGreaterThan(turned.dist);
  await p.keyboard.press('ArrowLeft');
  await p.click('#fit');
  const back = await cam();
  expect(back.yaw).toBeCloseTo(before.yaw, 5);
  expect(back.dist).toBeCloseTo(before.dist, 5);
});

test('WEBGL is used when the browser has it, and PLAIN can always be picked', async ({ page: p }) => {
  const { errors } = await openViewer(p, 'auto');
  const ok = await p.evaluate(() => DraftViewer.state.webglOk);
  expect(await p.evaluate(() => document.body.dataset.painter)).toBe(ok ? 'webgl' : 'plain');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => document.body.dataset.loaded);
  await p.click('[data-painter="plain"]');
  await p.waitForFunction(() => document.body.dataset.painter === 'plain');
  await p.waitForFunction(() => DraftViewer.state.lastDrawn > 20);
  expect(await inkedPixels(p)).toBeGreaterThan(2000);
  expect(errors).toEqual([]);
});

test('with no WebGL at all the viewer falls back to the plain canvas', async ({ page: p }) => {
  // What jb's PC does: no context to be had.
  await p.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      if (/webgl/i.test(kind)) return null;
      return real.call(this, kind, ...rest);
    };
  });
  const { errors } = await openViewer(p, 'auto');
  expect(await p.evaluate(() => DraftViewer.state.webglOk)).toBe(false);
  expect(await p.evaluate(() => document.body.dataset.painter)).toBe('plain');
  await expect(p.locator('#painter-note')).toContainText('no WebGL');
  await expect(p.locator('[data-painter="webgl"]')).toBeDisabled();
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => document.body.dataset.loaded && DraftViewer.state.lastDrawn > 20);
  expect(await inkedPixels(p)).toBeGreaterThan(2000);
  expect(errors).toEqual([]);
});

// ── PHASE 2: GABLE ENDS AND FASCIA ───────────────────────────────────────
const WINGS = path.join(ROOT, 'proto', 'repro-movie-roof-wings.draft');
const HOOD = path.join(ROOT, 'proto', 'repro-movie-roofplan-hood.draft');

async function built(p, file) {
  await openViewer(p, 'plain');
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => document.body.dataset.loaded);
  return p.evaluate(() => {
    const s = DraftViewer.state;
    // (The roof sheets and boards themselves: not the roofing's lip out
    // over the fascia or the drip edge, roof-fascia-cover.spec.js.)
    const ys = kind => s.faces.filter(f => f.kind === kind && !f.lip && !f.drip).flatMap(f => f.pts.map(q => q.y));
    return {
      counts: s.counts,
      gableTop: Math.max(...ys('gable')), gableLow: Math.min(...ys('gable')),
      roofTop: Math.max(...ys('roof')), fasciaLow: Math.min(...ys('fascia')), roofLow: Math.min(...ys('roof')),
    };
  });
}

test('a gable end is filled from the plate up to the roof', async ({ page: p }) => {
  const r = await built(p, WINGS);
  // roof-108's three gables that stand clear of the main roof.
  expect(r.counts.gables).toBe(3);
  // From the plate the roof bears on (cut-view.js roofBaseElev, 9.094 on
  // this file) up to just under the ridge.
  expect(r.gableLow).toBeCloseTo(9.094, 2);
  expect(r.gableTop).toBeGreaterThan(r.gableLow + 3);
  expect(r.gableTop).toBeLessThan(r.roofTop);
});

test('every open eave and rake wears a fascia board hung under the roof', async ({ page: p }) => {
  const r = await built(p, WINGS);
  expect(r.counts.fascia).toBeGreaterThan(10);
  // 5 1/2" board: the lowest board edge is that far under the lowest eave.
  expect(r.fasciaLow).toBeCloseTo(r.roofLow - 5.5 / 12, 2);
});

test('a gable that butts into a bigger roof gets no wall and no fascia', async ({ page: p }) => {
  // Every gable on this file is a wing's end dying into the main roof
  // (overhang 0, the main roof's surface carrying on just outside it), as
  // the elevations draw it: hidden.
  const r = await built(p, HOOD);
  expect(r.counts.gables).toBe(0);
  expect(r.counts.fascia).toBeGreaterThan(0);
});

test('a lower wing running into a gable leaves no hole: the gable comes down onto the wing', async ({ page: p }) => {
  // jb, 28 Nov 2026, TIMBERHOUSE front: the 3 ft porch wing (roof-64, ridge
  // 4.33 ft up) runs into the main front gable (roof-61, ridge 6.5 ft up) at
  // x = -1. Behind the wing's ridge (z -6.5 to -13) the wing's back slope
  // falls away while the main roof climbs; the main gable wall used to stop
  // a station short and open a hole there. jb: "should go down and cut a
  // lower peak" -- the wall's foot follows the wing's slope, and the rake
  // board runs to the wing's ridge.
  await openViewer(p, 'plain');
  await p.setInputFiles('#file', path.join(ROOT, 'proto', 'repro-jb-floor-strip-jog.draft'));
  await p.waitForFunction(() => document.body.dataset.loaded);
  const r = await p.evaluate(() => {
    const s = DraftViewer.state;
    // The outer face of each piece standing on the plane x = -1.
    const onPlane = (kind, off = 0) => s.faces.filter(f => f.kind === kind && f.pts.every(q => Math.abs(Math.abs(q.x + 1) - off) < 1e-6));
    // The gable's face stands out past the wall line by its finish, flush
    // with the wall's skin under it (jb, 2 Dec 2026).
    const skinOf = f => (f.wears ? (Number(DraftWallTypes.finishById(f.wears).thicknessIn) || 0) / 12 : 0);
    const gable = s.faces.filter(f => f.kind === 'gable' && f.pts.every(q => Math.abs(Math.abs(q.x + 1) - skinOf(f)) < 1e-6));
    // The rake board itself, not the end caps of the eave boards. A board
    // in a wall finish (this one is Stucco Dark) stands out past the roof's
    // edge by the finish (jb, 1 Dec 2026: one surface with the wall's skin).
    const out = DraftHouseMesh.fasciaStandOutFt(s.saved.roofs.find(r => r.id === 'roof-61'));
    const rake = onPlane('fascia', out).filter(f => {
      const z = f.pts.map(q => q.z);
      // (Each rake its own board, made in two at the peak, jb 7 Dec 2026:
      // the short one from the wing's ridge up to the peak counts too.)
      return Math.max(...z) - Math.min(...z) > 2;
    });
    const zs = fs => fs.flatMap(f => f.pts.map(q => q.z));
    // Lowest wall point at depth z: the foot there.
    const footAt = z => {
      let lo = Infinity;
      gable.forEach(f => f.pts.forEach((q, i) => {
        const n = f.pts[(i + 1) % f.pts.length];
        if ((q.z - z) * (n.z - z) > 0 || q.z === n.z) return;
        const y = q.y + (n.y - q.y) * (z - q.z) / (n.z - q.z);
        lo = Math.min(lo, y);
      }));
      return lo;
    };
    return {
      gables: gable.length, gableFront: Math.max(...zs(gable)), rakeFront: Math.max(...zs(rake)),
      // The rake board's end at the wing's ridge: its top and bottom there.
      rakeEnd: (() => {
        const ys = rake.flatMap(f => f.pts).filter(q => Math.abs(q.z - Math.max(...zs(rake))) < 1e-3).map(q => q.y);
        return { top: Math.max(...ys), low: Math.min(...ys) };
      })(),
      foot: [-7, -9.75, -12, -16].map(footAt),
      eave: Math.min(...s.faces.filter(f => f.kind === 'roof' && !f.lip).flatMap(f => f.pts.map(q => q.y))),
    };
  });
  expect(r.gables).toBe(1);
  // The rake starts right at the wing's ridge. This gable has no rake
  // overhang, so it stops under the board (jb, 29 Nov 2026: the two in one
  // face painted in stripes) and starts where it shows below the board's
  // 5 1/2" -- a few inches back, the board's foot on the wing till then.
  expect(r.gableFront).toBeLessThan(-6.5);
  expect(r.gableFront).toBeGreaterThan(-6.5 - 0.5);
  expect(r.rakeFront).toBeCloseTo(-6.5, 2);
  // jb: the board's end is cut plumb at the lower peak, full depth (5 1/2"),
  // its foot tucked behind the wing -- not sliced along the wing's slope.
  expect(r.rakeEnd.top - r.rakeEnd.low).toBeCloseTo(5.5 / 12, 2);
  // The foot rides the wing's back slope (8/12, an inch under it) ...
  const slope = 8 / 12;
  expect(r.foot[0] - r.eave).toBeCloseTo((13 - 7) * slope - 1 / 12, 2);
  expect(r.foot[1] - r.eave).toBeCloseTo((13 - 9.75) * slope - 1 / 12, 2);
  expect(r.foot[2] - r.eave).toBeCloseTo((13 - 12) * slope - 1 / 12, 2);
  // ... and past the wing it stands on the plate again.
  expect(r.foot[3]).toBeLessThan(r.eave + 0.01);
});

test('the plain painter hides what is behind, whatever order the faces come in', async ({ page: p }) => {
  await openViewer(p, 'plain');
  // Two squares, the near one listed FIRST: a far-to-near sort by list order
  // or a bad middle would paint the far red one over the near green one.
  const centre = await p.evaluate(() => {
    const sq = (z, colour) => ({ kind: 'test', colour, twoSided: true,
      pts: [{ x: -5, y: -5, z }, { x: 5, y: -5, z }, { x: 5, y: 5, z }, { x: -5, y: 5, z }] });
    const s = DraftViewer.state;
    s.faces = [sq(4, [0, 200, 0]), { ...sq(-4, [200, 0, 0]), pts: [{ x: -40, y: -40, z: -4 }, { x: 40, y: -40, z: -4 }, { x: 40, y: 40, z: -4 }, { x: -40, y: 40, z: -4 }] }];
    s.painter.setFaces(s.faces);
    s.camera = { target: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, dist: 60, fov: 40 };
    s.painter.render(s.camera, { background: '#dfe6ee', ambient: 1, edges: false });
    const c = document.getElementById('plain');
    const d = c.getContext('2d').getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
    return [d[0], d[1], d[2]];
  });
  expect(centre).toEqual([0, 200, 0]);
});

// ── PHASE 3: OPENINGS, STAIRS, DECKS, HOLOGRAMS (jb, 26 Nov 2026) ─────────
//
// Built straight from the parsed drawing in the page, so a test can change
// the drawing first (a deck, a hologram) without a file of its own.
async function build3(p, change = null) {
  await openViewer(p, 'plain');
  const saved = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  return p.evaluate(([s, src]) => {
    if (src) s = (new Function('s', src))(s) || s;
    const built = DraftViewer.loadDrawing(s, 'test');
    const levels = {};
    built.stack.floors.forEach(l => { levels[l.id] = l.floorTop; });
    // The fill (glass or door slab) standing in an opening: the one whose
    // middle is nearest the opening's centre on its wall.
    const fill = id => {
      const f = s.fenestrations.find(o => o.id === id);
      const w = s.walls.find(x => x.id === f.wallId);
      const len = Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z);
      const c = { x: w.start.x + (w.end.x - w.start.x) * f.offset / len, z: w.start.z + (w.end.z - w.start.z) * f.offset / len };
      const mid = face => ({ x: face.pts.reduce((a, q) => a + q.x, 0) / 4, z: face.pts.reduce((a, q) => a + q.z, 0) / 4 });
      const near = built.faces.filter(face => ['glass', 'door', 'overhead'].includes(face.kind) && !face.hologram)
        .map(face => ({ face, d: Math.hypot(mid(face).x - c.x, mid(face).z - c.z) }))
        .filter(o => o.d < 0.6)
        .sort((a, b) => Math.min(...a.face.pts.map(q => q.y)) - Math.min(...b.face.pts.map(q => q.y)));
      if (!near.length) return null;
      const face = near[0].face;
      return { kind: face.kind, y0: Math.min(...face.pts.map(q => q.y)), y1: Math.max(...face.pts.map(q => q.y)),
        // Measured along the wall: the pane stands mid-thickness, off the line.
        wide: (() => { const t = face.pts.map(q => ((q.x - w.start.x) * (w.end.x - w.start.x) + (q.z - w.start.z) * (w.end.z - w.start.z)) / len);
          return Math.max(...t) - Math.min(...t); })() };
    };
    const ys = kind => built.faces.filter(f => f.kind === kind && !f.hologram).flatMap(f => f.pts.map(q => q.y));
    const xs = pred => built.faces.filter(pred).flatMap(f => f.pts.map(q => q.x));
    return {
      counts: built.counts, levels, slabTop: built.stack.foundation.slabTop,
      win7: fill('fenestration-7'), win20: fill('fenestration-20'), door6: fill('fenestration-6'), garage36: fill('fenestration-36'),
      seams: built.faces.filter(f => f.seams).length,
      stairTop: Math.max(...ys('stair')), stairLow: Math.min(...ys('stair')),
      deckTop: ys('deck').length ? Math.max(...ys('deck')) : null, deckLow: ys('deck').length ? Math.min(...ys('deck')) : null,
      holoFaces: built.faces.filter(f => f.hologram).length,
      holoColour: (built.faces.find(f => f.hologram && f.kind === 'wall') || {}).colour || null,
      houseX: [Math.min(...xs(f => !f.hologram && f.group !== 'ground')), Math.max(...xs(f => !f.hologram && f.group !== 'ground'))],
      holoX: built.faces.some(f => f.hologram) ? [Math.min(...xs(f => f.hologram)), Math.max(...xs(f => f.hologram))] : null,
      status: document.getElementById('status').textContent,
    };
  }, [saved, change]);
}

test('every door and window is cut through its wall at the elevation heights', async ({ page: p }) => {
  const r = await build3(p);
  // The 24 openings on this file: 21 windows, 2 doors and the overhead.
  expect(r.counts.windows).toBe(21);
  expect(r.counts.doors).toBe(3);
  expect(r.status).toContain('21 windows, 3 doors');
  // MAIN FL window: sill 2'-10", head 7'-0", 4' wide, glass in it -- inside
  // its standard 2" frame (jb, 28 Nov 2026), so the glass is the opening
  // less the frame all round.
  const FR = 2 / 12;
  expect(r.win7.kind).toBe('glass');
  expect(r.win7.y0).toBeCloseTo(r.levels[3] + 2.8333 + FR, 3);
  expect(r.win7.y1).toBeCloseTo(r.levels[3] + 7 - FR, 3);
  expect(r.win7.wide).toBeCloseTo(4 - 2 * FR, 2);
  // 2ND FL window stands on the 2ND FL.
  expect(r.win20.y0).toBeCloseTo(r.levels[5] + 2.8333 + FR, 3);
  // A house door on its 1/2" threshold (no frame under a door), up to its
  // 6'-8" head less the frame over it.
  expect(r.door6.kind).toBe('door');
  expect(r.door6.y0).toBeCloseTo(r.levels[3] + 0.5 / 12, 3);
  expect(r.door6.y1).toBeCloseTo(r.levels[3] + 6.6667 - FR, 3);
  // The overhead door seals to the garage slab: well under the house floor.
  expect(r.garage36.kind).toBe('overhead');
  expect(r.garage36.y0).toBeLessThan(r.levels[3] - 0.5);
  // The wall faces round each opening are joined at seams, never inked.
  expect(r.seams).toBeGreaterThan(48);
});

test('a stair steps down one riser a tread from its floor to the one below', async ({ page: p }) => {
  const r = await build3(p);
  expect(r.counts.stairs).toBe(2);
  // MAIN FL -> slab, 2ND FL -> MAIN FL: the top tread one riser under the
  // 2ND FL, the lowest one riser over the slab.
  const riserUp = (r.levels[5] - r.levels[3]) / 14;
  expect(r.stairTop).toBeCloseTo(r.levels[5] - riserUp, 1);
  expect(r.stairTop).toBeLessThan(r.levels[5]);
  expect(r.stairLow).toBeGreaterThan(r.slabTop - 0.01);
  expect(r.stairLow).toBeLessThan(r.slabTop + 1);
});

test('a deck stands under its floor by its drop, 2x10 + 3/4" deep', async ({ page: p }) => {
  const r = await build3(p, `
    s.floors.push({ id: 'deck-t', levelId: 3, view: 'plan', deck: true,
      points: [{ x: 40, y: 0, z: 0 }, { x: 50, y: 0, z: 0 }, { x: 50, y: 0, z: 10 }, { x: 40, y: 0, z: 10 }] });
    return s;`);
  expect(r.counts.decks).toBe(1);
  expect(r.deckTop).toBeCloseTo(r.levels[3] - 2 / 12, 3);
  expect(r.deckLow).toBeCloseTo(r.deckTop - 10 / 12, 3);
});

test('a hologram is built where the plan puts it, in its file colour', async ({ page: p }) => {
  const r = await build3(p, `
    const copy = JSON.parse(JSON.stringify(s));
    s.holograms = [{ id: 'h1', name: 'NEXT DOOR', x: 100, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: copy }];
    return s;`);
  expect(r.counts.holograms).toBe(1);
  expect(r.holoFaces).toBeGreaterThan(500);
  // Slid 100 ft along x, the same width as the house.
  expect(r.holoX[0]).toBeCloseTo(r.houseX[0] + 100, 1);
  expect(r.holoX[1]).toBeCloseTo(r.houseX[1] + 100, 1);
  // Mixed toward the first file's blue.
  expect(r.holoColour[2]).toBeGreaterThan(r.holoColour[0]);
});

test('the name follows the skin: RUFF 3D on RUFF, ROUGH 3D on ROUGH', async ({ page: p }) => {
  await p.goto('/viewer/index.html?theme=rough');
  await p.waitForSelector('body[data-ready="1"]');
  await expect(p.locator('#brand')).toHaveText('ROUGH 3D');
  await expect(p).toHaveTitle('ROUGH 3D');
  await p.goto('/viewer/index.html?theme=ruff');
  await p.waitForSelector('body[data-ready="1"]');
  await expect(p.locator('#brand')).toHaveText('RUFF 3D');
  // A desk (localhost) with nothing chosen is RUFF, as MODEL is.
  await p.goto('/viewer/index.html');
  await p.waitForSelector('body[data-ready="1"]');
  await expect(p.locator('#brand')).toHaveText('RUFF 3D');
});

// ── PHASE 4: FINISHES, LEVELS, SECTION, FRAMING, OPEN IN 3D (jb, 26 Nov) ──
const near = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) <= 1);

test('a wall wears its finish outside, its bands where they lie, drywall inside', async ({ page: p }) => {
  const r = await build3(p, `
    s.walls.filter(w => w.levelId === 3 && (w.view || 'plan') === 'plan').forEach(w => {
      w.finish = 'brick';
      w.finishBands = [{ finishId: 'ledgestone', lowFt: 0, highFt: 3 }];
    });
    return s;`);
  const faces = await p.evaluate(() => DraftViewer.state.faces
    .filter(f => f.group === 'L3' && (f.kind === 'wall' || f.kind === 'garageWall'))
    .map(f => ({ colour: f.colour, lo: Math.min(...f.pts.map(q => q.y)), hi: Math.max(...f.pts.map(q => q.y)) })));
  const brick = faces.filter(f => near(f.colour, [166, 88, 66]));
  const stone = faces.filter(f => near(f.colour, [112, 118, 124]));   // grey slate (jb, 29 Nov 2026)
  const dry = faces.filter(f => near(f.colour, [238, 236, 230]));
  expect(brick.length).toBeGreaterThan(10);
  expect(stone.length).toBeGreaterThan(4);
  expect(dry.length).toBeGreaterThan(10);
  // The stone runs 3 ft up from the wall's sill line, the brick above it.
  const stoneTop = Math.max(...stone.map(f => f.hi)), stoneLow = Math.min(...stone.map(f => f.lo));
  expect(stoneTop - stoneLow).toBeCloseTo(3, 2);
  expect(Math.min(...brick.map(f => f.lo))).toBeCloseTo(stoneTop, 2);
  expect(r.counts.walls).toBe(16);
});

// jb, 29 Nov 2026, walking the TIMBER basement: "the main floor INTERIOR
// walls should only go to 0", "the 2nd floor should go to the top of 2nd
// floor", "int of the basement wall will always be finished with the white
// gyp".
test('interior walls stand on their own floor, the shell runs down over the floor package, and the basement side of a foundation wall is gyp', async ({ page: p }) => {
  const r = await build3(p, `
    s.walls.push(
      { id: 'part-3', levelId: 3, view: 'plan', wallType: 'stud_2x4', start: { x: -31, y: 0, z: 15 }, end: { x: 9, y: 0, z: 15 } },
      { id: 'part-5', levelId: 5, view: 'plan', wallType: 'stud_2x4', start: { x: -31, y: 0, z: 15 }, end: { x: 9, y: 0, z: 15 } });
    return s;`);
  const got = await p.evaluate(() => {
    const F = DraftViewer.state.faces;
    // A long face of a wall along z = 15 (the partition) or x = -31 (the shell).
    const along = (f, key, v) => f.pts.every(q => Math.abs(q[key] - v) < 0.5);
    const low = list => Math.min(...list.map(f => Math.min(...f.pts.map(q => q.y))));
    const out = {};
    ['L3', 'L5'].forEach(g => {
      const walls = F.filter(f => f.group === g && f.kind === 'wall');
      out[g] = { part: low(walls.filter(f => along(f, 'z', 15))), shell: low(walls.filter(f => along(f, 'x', -31))) };
    });
    const fdn = F.filter(f => f.kind === 'foundation' && f.pts.every(q => Math.abs(q.x + 31) < 0.8) && f.pts.every(q => q.z > -2 && q.z < 32));
    const gyp = c => Math.abs(c[0] - 238) <= 1 && Math.abs(c[1] - 236) <= 1;
    out.inGyp = fdn.filter(f => gyp(f.colour)).map(f => ({ x: f.pts[0].x, lo: Math.min(...f.pts.map(q => q.y)) }));
    out.concrete = fdn.filter(f => !gyp(f.colour)).map(f => f.pts[0].x);
    return out;
  });
  expect(got.L3.part).toBeCloseTo(r.levels[3], 3);
  expect(got.L5.part).toBeCloseTo(r.levels[5], 3);
  expect(got.L3.shell).toBeLessThan(r.levels[3] - 0.5);
  expect(got.L5.shell).toBeLessThan(r.levels[5] - 0.5);
  // The basement side of the foundation wall at x = -31 (its outside face;
  // the basement face is 8" in) is gyp from the slab up; outside, concrete.
  expect(got.inGyp.length).toBeGreaterThan(0);
  // The gyp stops 1/2" over the slab, its bottom plate showing under it
  // (jb, 6 Dec 2026: drywall off the floor, no base trim).
  got.inGyp.forEach(f => { expect(f.x).toBeGreaterThan(-30.9); expect(f.lo).toBeCloseTo(r.slabTop + 0.5 / 12, 3); });
  expect(got.concrete.some(x => x < -30.99)).toBe(true);
  expect(got.inGyp.some(f => f.x < -30.99)).toBe(false);
});

test('the drafter\'s own colour wins over the finish\'s', async ({ page: p }) => {
  await build3(p, `
    s.walls.filter(w => w.levelId === 3).forEach(w => { w.finish = 'siding_h'; w.finishColor = '#336699'; });
    return s;`);
  const n = await p.evaluate(() => DraftViewer.state.faces.filter(f => f.group === 'L3'
    && f.colour[0] === 0x33 && f.colour[1] === 0x66 && f.colour[2] === 0x99).length);
  expect(n).toBeGreaterThan(10);
});

// NO LEVELS CHIPS (jb, 28 Nov 2026: "take out levels because the user can cut
// from top to bottom and do the same thing but its more confusing with more
// buttons"): the whole house shows, and SECTION's PLAN cut takes floors off.
test('there are no LEVELS chips: every level shows, and the PLAN cut takes the floors above off', async ({ page: p }) => {
  await build3(p);
  await expect(p.locator('#levels, [data-level]')).toHaveCount(0);
  expect(await p.evaluate(() => DraftViewer.state.shown.length)).toBe(await p.evaluate(() => DraftViewer.state.faces.length));
  await p.locator('[data-cut="y"]').click();
  expect(await p.evaluate(() => DraftViewer.state.shown.some(f => f.kind === 'roof'))).toBe(false);
  await p.locator('[data-cut="off"]').click();
});

test('a SECTION keeps one side of the cut, and FLIP the other', async ({ page: p }) => {
  await build3(p);
  await p.locator('[data-cut="x"]').click();
  const side = () => p.evaluate(() => {
    const b = DraftViewer.state.bounds, mid = (b.lo.x + b.hi.x) / 2;
    const xs = DraftViewer.state.shown.flatMap(f => f.pts.map(q => q.x));
    return { mid, lo: Math.min(...xs), hi: Math.max(...xs), section: document.body.dataset.shown };
  });
  const a = await side();
  expect(a.hi).toBeLessThanOrEqual(a.mid + 1e-6);
  await p.locator('#cut-flip').click();
  const b = await side();
  expect(b.lo).toBeGreaterThanOrEqual(b.mid - 1e-6);
  // PLAN takes the top off 4 ft over the lowest storey's floor.
  await p.locator('[data-cut="y"]').click();
  const top = await p.evaluate(() => Math.max(...DraftViewer.state.shown.flatMap(f => f.pts.map(q => q.y))));
  const main = await p.evaluate(() => Math.min(...DraftViewer.state.stack.floors.map(l => l.floorTop)));
  expect(top).toBeCloseTo(main + 4, 1);
  await p.locator('[data-cut="off"]').click();
  expect(await p.evaluate(() => DraftViewer.state.shown.length)).toBe(await p.evaluate(() => DraftViewer.state.faces.length));
});

test('the cut colour is solid black (jb, 29 Nov 2026)', async ({ page: p }) => {
  await openViewer(p, 'plain');
  expect(await p.evaluate(() => DraftViewer.LOOK.cutColour)).toBe('#000000');
});

test('what a section cuts open is drawn in the cut colour on the plain painter', async ({ page: p }) => {
  await openViewer(p, 'plain');
  const centre = await p.evaluate(() => {
    // A closed 4 ft cube, wound outward, cut through the middle and looked
    // into from the cut side: what shows is its own inside.
    const v = (x, y, z) => ({ x: x * 2, y: y * 2, z: z * 2 });
    const quad = (a, b, c, d) => ({ kind: 'test', colour: [0, 200, 0], pts: [a, b, c, d] });
    const cube = [
      quad(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)), quad(v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1)),
      quad(v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1)), quad(v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1)),
      quad(v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1)), quad(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1)),
    ];
    const s = DraftViewer.state;
    s.faces = cube;
    s.bounds = { lo: v(-1, -1, -1), hi: v(1, 1, 1) };
    s.cut = { axis: 'z', at: 0.5, flip: false };
    DraftViewer.applyView();
    s.camera = { target: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, dist: 30, fov: 40 };
    s.painter.render(s.camera, { background: '#dfe6ee', ambient: 1, edges: false, section: true, cutColour: '#4a4744' });
    const c = document.getElementById('plain');
    const d = c.getContext('2d').getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
    return [d[0], d[1], d[2]];
  });
  expect(centre).toEqual([0x4a, 0x47, 0x44]);
});

test('beams carry the floor over them, and a basement column stands up under one', async ({ page: p }) => {
  const r = await build3(p, `
    const b = s.beams.find(x => x.view === 'foundation' && x.mode !== 'dropped');
    s.columns.push({ id: 900, point: { x: (b.start.x + b.end.x) / 2, y: 0, z: (b.start.z + b.end.z) / 2 },
      levelId: 1, view: 'foundation', footing: 'pad24' });
    window.__post900 = s.columns[s.columns.length - 1].point;
    return s;`);
  expect(r.counts.beams).toBe(8);
  // The added one, and the AUTO BEAM's own teleposts (cut-view.js
  // framingPieces, shared with the sections since 26 Nov 2026), 6 of them.
  expect(r.counts.posts).toBe(7);
  const got = await p.evaluate(mainTop => {
    const s = DraftViewer.state;
    // (The roof sheets and boards themselves: not the roofing's lip out
    // over the fascia or the drip edge, roof-fascia-cover.spec.js.)
    const ys = kind => s.faces.filter(f => f.kind === kind && !f.lip && !f.drip).flatMap(f => f.pts.map(q => q.y));
    // The added post: the faces nearest the middle of the first flush foundation beam.
    const posts = s.faces.filter(f => f.kind === 'post');
    const mid = f => ({ x: f.pts.reduce((a, q) => a + q.x, 0) / f.pts.length, z: f.pts.reduce((a, q) => a + q.z, 0) / f.pts.length });
    const at = window.__post900;
    const own = posts.filter(f => Math.hypot(mid(f).x - at.x, mid(f).z - at.z) < 0.3).flatMap(f => f.pts.map(q => q.y));
    const beams = ys('beam');
    // The foundation's beams, under the main floor; MAIN FL's floor-view
    // beams carry the 2nd floor (jb, 12 Dec 2026) and stand a storey up.
    const main = beams.filter(y => y < mainTop + 0.01);
    return { beamTop: Math.max(...main), postLow: Math.min(...own), postTop: Math.max(...own),
      beamLow: Math.min(...beams), highest: Math.max(...beams) };
  }, r.levels[3]);
  // FLUSH: up under the main floor's sheathing.
  expect(got.beamTop).toBeCloseTo(r.levels[3] - 0.75 / 12, 3);
  // AND THE 2ND FLOOR'S, up under the 2nd floor's sheathing.
  expect(got.highest).toBeCloseTo(r.levels[5] - 0.75 / 12, 3);
  // The post from the slab up to the beam's underside.
  expect(got.postLow).toBeCloseTo(r.slabTop, 3);
  expect(got.postTop).toBeCloseTo(got.beamLow, 3);
});

test('OPEN IN 3D on the drafter opens the viewer with the drawing as it stands', async ({ page: p }) => {
  const h = require('./helpers');
  await h.openModel(p);
  await h.selectTool(p, 'Outline');
  for (const [x, z] of [[-12, -9], [12, -9], [12, 9], [-12, 9]]) await h.clickWorld(p, x, z);
  await p.keyboard.press('Enter');
  await h.waitForSaved(p);
  await h.climbTourToMain(p);
  await p.locator('[data-build-house]').click();
  await h.waitForSaved(p);
  await p.goto('/MODEL.html?right=1&left=1&level=3');
  const chip = p.locator('#strip-3d');
  await expect(chip).toBeVisible();
  // Stacked over HOUSE turn, the same size.
  const [cube, turn] = await Promise.all([chip.boundingBox(), p.locator('#strip-rotate').boundingBox()]);
  expect(Math.abs(cube.x - turn.x)).toBeLessThanOrEqual(1);
  expect(cube.y + cube.height).toBeLessThanOrEqual(turn.y);
  expect(Math.abs(cube.width - turn.width)).toBeLessThanOrEqual(1);
  // Still nothing 3D on the drafter.
  expect(await p.evaluate(() => typeof window.THREE)).toBe('undefined');
  const [tab] = await Promise.all([p.waitForEvent('popup'), chip.click()]);
  await tab.waitForFunction(() => Number(document.body.dataset.loaded) > 0, null, { timeout: 15000 });
  const counts = await tab.evaluate(() => DraftViewer.state.counts);
  expect(counts.walls).toBeGreaterThanOrEqual(4);
  expect(counts.roofs).toBeGreaterThanOrEqual(1);
});

// ── PHASE 5: EXPORTS ─────────────────────────────────────────────────────
//
// jb, 25 Nov 2026: "ok do as many 'open' filetypes as you can", "cost 1
// bone, leave it as viewer". Each file is read back here the way the
// program that opens it would, so a writer that drifts from its format
// fails here, not on jb's desk.

const wallet = (p, n) => p.evaluate(n => localStorage.setItem('draft-bone-wallet',
  JSON.stringify({ balance: n, lastDripAt: Date.now(), createdAt: Date.now() })), n);
const bonesLeft = p => p.evaluate(() => DraftBoneWallet.read().balance);

async function viewerWithPicker(p, mode = 'save') {
  await p.addInitScript(mode => {
    window.__files = [];
    window.showSaveFilePicker = async opts => {
      if (mode === 'cancel') throw new DOMException('cancelled', 'AbortError');
      return { kind: 'file', name: opts.suggestedName, createWritable: async () => ({
        write: async blob => { window.__files.push({ name: opts.suggestedName, size: blob.size }); }, close: async () => {} }) };
    };
  }, mode);
  const v = await openViewer(p, 'plain');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  return v;
}

test('every export format writes a file that reads back with the house in it', async ({ page: p }) => {
  const { errors } = await viewerWithPicker(p);
  const r = await p.evaluate(async () => {
    const X = DraftExportWriters, faces = DraftViewer.state.shown;
    const { triCount, groups } = X.prepare(faces, 'ft', false);
    const out = { triCount, groups: groups.length, ids: X.FORMATS.map(f => f.id) };
    const bytes = async b => new Uint8Array(await b.arrayBuffer());
    const xmlOk = text => !new DOMParser().parseFromString(text, 'application/xml').querySelector('parsererror');
    // GLB: magic, version, length, the JSON chunk, then BIN.
    let f = await X.exportAs('glb', faces, 'house');
    let b = await bytes(f.blob);
    const dv = new DataView(b.buffer);
    const jsonLen = dv.getUint32(12, true);
    const gltf = JSON.parse(new TextDecoder().decode(b.slice(20, 20 + jsonLen)));
    out.glb = { name: f.name, magic: dv.getUint32(0, true), version: dv.getUint32(4, true), length: dv.getUint32(8, true), size: b.length,
      jsonType: dv.getUint32(16, true), binType: dv.getUint32(20 + jsonLen + 4, true), asset: gltf.asset.version,
      tris: gltf.meshes[0].primitives.reduce((s, pr) => s + gltf.accessors[pr.attributes.POSITION].count / 3, 0),
      materials: gltf.materials.length };
    // glTF text: the same, the buffer inside as a data URI.
    f = await X.exportAs('gltf', faces, 'house');
    const g2 = JSON.parse(await f.blob.text());
    out.gltf = { name: f.name, dataUri: /^data:application\/octet-stream;base64,/.test(g2.buffers[0].uri) };
    // OBJ + MTL in a zip.
    f = await X.exportAs('obj', faces, 'house', 'ft');
    let z = await DraftZipBundle.readZip(f.blob);
    const objText = new TextDecoder().decode(z.find(e => e.name.endsWith('.obj')).bytes);
    const mtlText = new TextDecoder().decode(z.find(e => e.name.endsWith('.mtl')).bytes);
    out.obj = { name: f.name, files: z.map(e => e.name).sort(), mtllib: /^mtllib house\.mtl$/m.test(objText),
      v: (objText.match(/^v /gm) || []).length, f: (objText.match(/^f /gm) || []).length,
      usemtl: (objText.match(/^usemtl /gm) || []).length, newmtl: (mtlText.match(/^newmtl /gm) || []).length };
    // STL: 80-byte header, a count, 50 bytes a triangle.
    f = await X.exportAs('stl', faces, 'house', 'ft');
    b = await bytes(f.blob);
    out.stl = { name: f.name, count: new DataView(b.buffer).getUint32(80, true), size: b.length };
    // 3MF: the zip a printer reads.
    f = await X.exportAs('3mf', faces, 'house', 'mm');
    z = await DraftZipBundle.readZip(f.blob);
    const model = new TextDecoder().decode(z.find(e => e.name === '3D/3dmodel.model').bytes);
    const doc = new DOMParser().parseFromString(model, 'application/xml');
    out.threeMf = { name: f.name, files: z.map(e => e.name).sort(), xml: xmlOk(model), unit: doc.documentElement.getAttribute('unit'),
      tris: doc.getElementsByTagName('triangle').length };
    // PLY: the header says how many faces follow.
    f = await X.exportAs('ply', faces, 'house', 'ft');
    const head = new TextDecoder().decode((await bytes(f.blob)).slice(0, 400));
    out.ply = { name: f.name, binary: /format binary_little_endian 1\.0/.test(head), faces: Number((head.match(/element face (\d+)/) || [])[1]),
      colour: /property uchar red/.test(head) };
    // COLLADA, X3D: well-formed XML naming its unit / scene.
    f = await X.exportAs('dae', faces, 'house', 'in');
    let t = await f.blob.text();
    let d = new DOMParser().parseFromString(t, 'application/xml');
    out.dae = { name: f.name, xml: xmlOk(t), unit: d.getElementsByTagName('unit')[0].getAttribute('name'),
      up: d.getElementsByTagName('up_axis')[0].textContent, geometries: d.getElementsByTagName('geometry').length };
    f = await X.exportAs('x3d', faces, 'house', 'ft');
    t = await f.blob.text();
    d = new DOMParser().parseFromString(t, 'application/xml');
    out.x3d = { name: f.name, xml: xmlOk(t), shapes: d.getElementsByTagName('Shape').length };
    f = await X.exportAs('wrl', faces, 'house', 'ft');
    t = await f.blob.text();
    out.wrl = { name: f.name, head: t.split('\n')[0], shapes: (t.match(/Shape \{/g) || []).length };
    // DXF: R12 3DFACEs, every group code paired with a value.
    f = await X.exportAs('dxf', faces, 'house', 'ft');
    t = await f.blob.text();
    const lines = t.trim().split('\n');
    out.dxf = { name: f.name, even: lines.length % 2 === 0, ver: lines[lines.indexOf('$ACADVER') + 2], faces: (t.match(/^3DFACE$/gm) || []).length,
      layers: [...new Set((t.match(/^3D-[A-Z_0-9]+$/gm) || []))].length, eof: lines[lines.length - 1] };
    return out;
  });
  expect(r.ids).toEqual(['glb', 'gltf', 'obj', 'stl', '3mf', 'ply', 'dae', 'x3d', 'wrl', 'dxf']);
  expect(r.triCount).toBeGreaterThan(500);
  const T = r.triCount;
  expect(r.glb).toMatchObject({ name: 'house.glb', magic: 0x46546c67, version: 2, jsonType: 0x4e4f534a, binType: 0x004e4942, asset: '2.0', tris: T });
  expect(r.glb.length).toBe(r.glb.size);
  expect(r.glb.materials).toBe(r.groups);
  expect(r.gltf).toEqual({ name: 'house.gltf', dataUri: true });
  expect(r.obj).toMatchObject({ name: 'house-obj.zip', files: ['house.mtl', 'house.obj'], mtllib: true, usemtl: r.groups, newmtl: r.groups });
  expect(r.obj.f).toBeGreaterThan(100);
  expect(r.stl).toEqual({ name: 'house.stl', count: T, size: 84 + 50 * T });
  expect(r.threeMf).toEqual({ name: 'house.3mf', files: ['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels'], xml: true, unit: 'millimeter', tris: T });
  expect(r.ply).toEqual({ name: 'house.ply', binary: true, faces: T, colour: true });
  expect(r.dae).toEqual({ name: 'house.dae', xml: true, unit: 'inch', up: 'Y_UP', geometries: r.groups });
  expect(r.x3d).toEqual({ name: 'house.x3d', xml: true, shapes: r.groups });
  expect(r.wrl).toEqual({ name: 'house.wrl', head: '#VRML V2.0 utf8', shapes: r.groups });
  expect(r.dxf).toMatchObject({ name: 'house.dxf', even: true, ver: 'AC1009', eof: 'EOF' });
  expect(r.dxf.faces).toBeGreaterThan(T / 2);
  expect(r.dxf.faces).toBeLessThanOrEqual(T);
  expect(r.dxf.layers).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});

test('EXPORT: a file costs 1 bone once written, a cancel is free, and at 0 it is refused', async ({ page: p }) => {
  await viewerWithPicker(p);
  await wallet(p, 3);
  await p.locator('#export-open').click();
  await expect(p.locator('#export')).toBeVisible();
  await expect(p.locator('[data-export]')).toHaveCount(10);
  await expect(p.locator('[data-export-toll]')).toHaveText('Each file costs 1 bone (you have 3).');
  // Units: the pick sticks, and an STL in mm is 304.8 times one in feet.
  await p.locator('[data-unit="mm"]').click();
  await expect(p.locator('[data-unit="mm"]')).toHaveClass(/lit/);
  await p.locator('[data-export="stl"]').click();
  await expect(p.locator('[data-export-toll]')).toHaveText('Saved repro-movie-2storey-garage.stl (1 bone, 2 left).');
  expect(await bonesLeft(p)).toBe(2);
  expect(await p.evaluate(() => window.__files.map(f => f.name))).toEqual(['repro-movie-2storey-garage.stl']);
  // A section cut exports cut: fewer triangles than the whole house.
  const whole = await p.evaluate(() => DraftExportWriters.prepare(DraftViewer.state.shown, 'ft').triCount);
  await p.locator('[data-cut="x"]').click();
  const cut = await p.evaluate(() => DraftExportWriters.prepare(DraftViewer.state.shown, 'ft').triCount);
  expect(cut).toBeLessThan(whole);
  await p.locator('[data-export="glb"]').click();
  await expect(p.locator('[data-export-toll]')).toContainText('1 left');
  await wallet(p, 0);
  await p.locator('[data-export="obj"]').click();
  await expect(p.locator('[data-export-toll]')).toHaveText(/An export costs 1 bone and you have 0\. .*Turning the house round is free\./);
  await expect(p.locator('[data-export-toll]')).toHaveClass(/warn/);
  expect(await p.evaluate(() => window.__files.length), 'nothing written at 0').toBe(2);
});

test('EXPORT: a cancelled save picker takes no bone', async ({ page: p }) => {
  await viewerWithPicker(p, 'cancel');
  await wallet(p, 2);
  await p.locator('#export-open').click();
  await p.locator('[data-export="ply"]').click();
  await expect(p.locator('[data-export-toll]')).toContainText('the save was cancelled, no bone taken');
  expect(await bonesLeft(p)).toBe(2);
});

// ── PHASE 6: PRINT MODEL ─────────────────────────────────────────────────
//
// jb, 26 Nov 2026: "go Sir !!" on the planned print phase: a scale, the thin
// parts thickened, the house in lift-off pieces, a file a slicer fills. A
// slicer fills only CLOSED shells, so every edge of the print house must be
// met by the same edge running the other way.

// Edges left open, per kind: 0 everywhere means every part is a closed,
// consistently wound solid.
const openEdges = faces => {
  const key = q => q.map(v => Math.round(v * 1000)).join(',');
  const m = new Map();
  faces.forEach(pts => pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const ka = key(a), kb = key(b);
    if (ka === kb) return;
    const back = `${kb}>${ka}`;
    if (m.get(back) > 0) m.set(back, m.get(back) - 1); else m.set(`${ka}>${kb}`, (m.get(`${ka}>${kb}`) || 0) + 1);
  }));
  let open = 0;
  m.forEach(v => { open += v; });
  return open;
};

test('the print house is closed solids: openings open, roofs slabs, walls thickened to the minimum', async ({ page: p }) => {
  await viewerWithPicker(p);
  const r = await p.evaluate(() => {
    const s = DraftViewer.state;
    const minFt = DraftPrintModel.minFtAt(200);
    const b = DraftHouseMesh.build(s.saved, { print: { minFt } });
    const kinds = {};
    b.faces.forEach(f => { (kinds[f.kind] = kinds[f.kind] || []).push(f.pts.map(q => [q.x, q.y, q.z])); });
    // The screen build is untouched by a print build.
    const again = DraftHouseMesh.build(s.saved);
    return { kinds, twoSided: b.faces.filter(f => f.twoSided).length, counts: b.counts,
      screenGlass: again.faces.filter(f => f.kind === 'glass').length, minFt };
  });
  expect(r.twoSided).toBe(0);
  expect(Object.keys(r.kinds)).not.toContain('glass');
  expect(Object.keys(r.kinds)).not.toContain('door');
  expect(r.counts.windows).toBe(21);
  expect(r.screenGlass).toBe(21);
  const open = Object.fromEntries(Object.entries(r.kinds).map(([k, list]) => [k, openEdges(list)]));
  expect(Object.values(open).every(v => v === 0), JSON.stringify(open)).toBe(true);
});

// EVERY HOUSE CLOSES (jb, 29 Nov 2026: a print shop must take the file).
// The test above watches one house; TIMBER's floor strip at a 2 1/2" notch
// and MOVIE's corner garage floor were left open and nothing saw it. Every
// drawing in proto/ now builds a print house with no open edge.
test('every proto drawing builds a print house with no open edge', async ({ page: p }) => {
  await openViewer(p, 'plain');
  const names = fs.readdirSync(path.join(ROOT, 'proto')).filter(n => n.endsWith('.draft'));
  const open = {};
  for (const name of names) {
    const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', name), 'utf8'));
    const faces = await p.evaluate(s => DraftHouseMesh.build(s, { print: { minFt: DraftPrintModel.minFtAt(96) } })
      .faces.map(f => f.pts.map(q => [q.x, q.y, q.z])), saved);
    const n = openEdges(faces);
    if (n) open[name] = n;
  }
  expect(names.length).toBeGreaterThan(20);
  expect(open).toEqual({});
});

// ONE SOLID A PIECE (jb, 29 Nov 2026: "go for it !"). The written file has
// each piece merged into one solid (manifold-3d, vendor/): in the 3MF every
// edge is met by exactly one edge running back, no edge is shared by four
// faces, the corners all join up into one body, and the colours survive.
test('PRINT MODEL writes each piece as one strict solid, in colour', async ({ page: p }) => {
  await openViewer(p, 'plain');
  for (const [name, lumps] of [['repro-jb-timberhouse-notches.draft', [1, 1, 1, 1]], ['repro-movie-2storey-garage.draft', [1, 1, 1, 2]]]) {
    const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', name), 'utf8'));
    const r = await p.evaluate(async s => {
      const placed = DraftPrintModel.prepare(s, { ratio: 96, split: 'lift' });
      const f = await DraftPrintModel.write(placed, 'house', '3mf');
      const z = await DraftZipBundle.readZip(f.blob);
      const doc = new DOMParser().parseFromString(new TextDecoder().decode(z.find(e => e.name === '3D/3dmodel.model').bytes), 'application/xml');
      const colours = doc.getElementsByTagName('base').length;
      return { merged: f.merged, colours, objects: [...doc.getElementsByTagName('object')].map(o => {
        const t = [...o.getElementsByTagName('triangle')].map(e => ['v1', 'v2', 'v3'].map(a => Number(e.getAttribute(a))));
        const dir = new Map(), und = new Map();
        t.forEach(([a, b, c]) => [[a, b], [b, c], [c, a]].forEach(([x, y]) => {
          dir.set(`${x}>${y}`, (dir.get(`${x}>${y}`) || 0) + 1);
          const k = x < y ? `${x}-${y}` : `${y}-${x}`;
          und.set(k, (und.get(k) || 0) + 1);
        }));
        let unpaired = 0;
        dir.forEach((n, k) => { const [x, y] = k.split('>'); if ((dir.get(`${y}>${x}`) || 0) !== n) unpaired += 1; });
        const shared = [...und.values()].filter(n => n !== 2).length;
        // Bodies: corners joined by triangles.
        const up = new Map();
        const find = x => { while (up.has(x) && up.get(x) !== x) x = up.get(x); return x; };
        t.forEach(([a, b, c]) => { [a, b, c].forEach(v => { if (!up.has(v)) up.set(v, v); }); up.set(find(b), find(a)); up.set(find(c), find(a)); });
        const bodies = new Set([...up.keys()].map(find)).size;
        return { name: o.getAttribute('name'), unpaired, shared, bodies };
      }) };
    }, saved);
    expect(r.merged, name).toBe(true);
    expect(r.colours, `${name} keeps its colours`).toBeGreaterThan(3);
    expect(r.objects.map(o => o.name)).toEqual(['FOUNDATION', 'MAIN FL', '2ND FL', 'ROOF']);
    r.objects.forEach(o => {
      expect(o.unpaired, `${name} ${o.name} closed`).toBe(0);
      expect(o.shared, `${name} ${o.name} no edge on four faces`).toBe(0);
    });
    // The garage's roof does not touch the house's: two bodies, honestly.
    expect(r.objects.map(o => o.bodies), name).toEqual(lumps);
  }
});

test('PRINT MODEL lists the lift-off pieces at the scale, writes a 3MF a slicer reads, and takes 5 bones', async ({ page: p }) => {
  await viewerWithPicker(p);
  await wallet(p, 7);
  await p.locator('#print-open').click();
  await expect(p.locator('#print')).toBeVisible();
  // Defaults: 1/8" = 1', LIFT-OFF, 3MF.
  await expect(p.locator('[data-scale="96"]')).toHaveClass(/lit/);
  await expect(p.locator('[data-split="lift"]')).toHaveClass(/lit/);
  await expect(p.locator('[data-piece]')).toHaveText([/^FOUNDATION: /, /^MAIN FL: /, /^2ND FL: /, /^ROOF: /]);
  await expect(p.locator('[data-print-fit]')).toHaveText('At 1/8" = 1\' every piece fits a 250 mm bed.');
  await expect(p.locator('[data-print-toll]')).toHaveText('Costs 5 bones (you have 7).');
  const at96 = await p.evaluate(() => DraftViewer.state.printPlaced.map(pc => pc.size));
  // Twice the scale, twice the size, and too big for the bed.
  await p.locator('[data-scale="48"]').click();
  const at48 = await p.evaluate(() => DraftViewer.state.printPlaced.map(pc => pc.size));
  at48.forEach((s, i) => s.forEach((v, j) => expect(v).toBeCloseTo(at96[i][j] * 2, 0)));
  await expect(p.locator('[data-print-fit]')).toContainText('bigger than a 250 mm bed');
  await expect(p.locator('[data-print-fit]')).toHaveClass(/warn/);
  await p.locator('[data-scale="96"]').click();
  // A level left out does not print (no chips on the page now: by code).
  const roofOff = on => p.evaluate(on => { if (on) DraftViewer.state.hidden.add('roof'); else DraftViewer.state.hidden.delete('roof'); DraftViewer.applyView(); }, on);
  await roofOff(true);
  await expect(p.locator('[data-piece]')).toHaveCount(3);
  await roofOff(false);
  await expect(p.locator('[data-piece]')).toHaveCount(4);
  // Save: the bone goes once the file is written.
  const blob = p.evaluate(() => new Promise(res => {
    const real = window.showSaveFilePicker;
    window.showSaveFilePicker = async o => { const h = await real(o); const w = await h.createWritable();
      return { ...h, createWritable: async () => ({ write: async b => { await w.write(b); res(Array.from(new Uint8Array(await b.arrayBuffer()))); }, close: async () => {} }) }; };
  }));
  await p.locator('#print-go').click();
  await expect(p.locator('[data-print-toll]')).toHaveText('Saved repro-movie-2storey-garage-print.3mf (5 bones, 2 left).');
  expect(await bonesLeft(p)).toBe(2);
  const bytes = await blob;
  const r = await p.evaluate(async bytes => {
    const z = await DraftZipBundle.readZip(new Blob([new Uint8Array(bytes)]));
    const text = new TextDecoder().decode(z.find(e => e.name === '3D/3dmodel.model').bytes);
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const objects = [...doc.getElementsByTagName('object')].map(o => {
      const v = [...o.getElementsByTagName('vertex')].map(e => ['x', 'y', 'z'].map(a => Number(e.getAttribute(a))));
      const t = [...o.getElementsByTagName('triangle')].map(e => ['v1', 'v2', 'v3'].map(a => Number(e.getAttribute(a))));
      // Welded and closed: every directed edge a->b has its b->a.
      const edges = new Map();
      t.forEach(([a, b, c]) => [[a, b], [b, c], [c, a]].forEach(([x, y]) => edges.set(`${x}>${y}`, (edges.get(`${x}>${y}`) || 0) + 1)));
      let open = 0;
      edges.forEach((n, k) => { const [x, y] = k.split('>'); open += Math.abs(n - (edges.get(`${y}>${x}`) || 0)); });
      const zMin = Math.min(...v.map(q => q[2]));
      const box = [0, 1].map(i => [Math.min(...v.map(q => q[i])), Math.max(...v.map(q => q[i]))]);
      return { name: o.getAttribute('name'), tris: t.length, open, zMin, box };
    });
    return { unit: doc.documentElement.getAttribute('unit'), items: doc.getElementsByTagName('item').length,
      parse: !doc.querySelector('parsererror'), objects };
  }, bytes);
  expect(r).toMatchObject({ unit: 'millimeter', items: 4, parse: true });
  expect(r.objects.map(o => o.name)).toEqual(['FOUNDATION', 'MAIN FL', '2ND FL', 'ROOF']);
  r.objects.forEach(o => {
    expect(o.tris, o.name).toBeGreaterThan(20);
    expect(o.open, `${o.name} is closed`).toBe(0);
    expect(o.zMin, `${o.name} stands on the bed`).toBeCloseTo(0, 3);
  });
  // Packed on the bed: no two pieces overlap, each row within 250 mm.
  r.objects.forEach((a, i) => r.objects.slice(i + 1).forEach(b => {
    const apart = a.box[0][1] <= b.box[0][0] || b.box[0][1] <= a.box[0][0] || a.box[1][1] <= b.box[1][0] || b.box[1][1] <= a.box[1][0];
    expect(apart, `${a.name} and ${b.name} apart`).toBe(true);
  }));
  r.objects.forEach(o => expect(o.box[0][1]).toBeLessThanOrEqual(250));
});

test('PRINT MODEL: STL pieces in a zip, ONE PIECE as one STL, refused at 0 bones', async ({ page: p }) => {
  await viewerWithPicker(p);
  await wallet(p, 10);
  await p.locator('#print-open').click();
  await p.locator('[data-print-format="stl"]').click();
  await p.locator('#print-go').click();
  await expect(p.locator('[data-print-toll]')).toContainText('Saved repro-movie-2storey-garage-print-stl.zip');
  const pieces = await p.evaluate(async () => {
    const f = await DraftPrintModel.write(DraftViewer.state.printPlaced, 'house', 'stl');
    const z = await DraftZipBundle.readZip(f.blob);
    return z.map(e => ({ name: e.name, count: new DataView(e.bytes.buffer, e.bytes.byteOffset).getUint32(80, true), size: e.bytes.length }));
  });
  expect(pieces.map(e => e.name)).toEqual(['house-01-foundation.stl', 'house-02-main-fl.stl', 'house-03-2nd-fl.stl', 'house-04-roof.stl']);
  pieces.forEach(e => expect(e.size).toBe(84 + 50 * e.count));
  await p.locator('[data-split="one"]').click();
  await expect(p.locator('[data-piece]')).toHaveText([/^HOUSE: /]);
  await p.locator('#print-go').click();
  await expect(p.locator('[data-print-toll]')).toHaveText('Saved repro-movie-2storey-garage-print.stl (5 bones, 0 left).');
  await p.locator('#print-go').click();
  await expect(p.locator('[data-print-toll]')).toHaveText(/A print file costs 5 bones and you have 0\./);
  expect(await p.evaluate(() => window.__files.length), 'nothing written at 0').toBe(2);
});

// THE FRONT DOOR LINKS IT (jb, 27 Nov 2026: "is the RUFF 3D done? if so
// put a lin to it on the main entry page"): box 10, the free left cell of
// the bottom row with the other programs, named as the viewer names itself.
test('the entry page links the 3D viewer in the bottom row, named by the skin', async ({ page: p }) => {
  await p.goto('/index.html');
  const link = p.locator('a[data-viewer-link]');
  await expect(link).toHaveText('RUFF 3D');   // a desk is RUFF
  await expect(link).toHaveAttribute('href', 'viewer/');
  const [three, pdf, logo] = await Promise.all([link.boundingBox(), p.locator('a[href="https://pdf.bluejetty.ca/"]').boundingBox(), p.locator('.enter-logo').boundingBox()]);
  expect(Math.abs(three.y - pdf.y)).toBeLessThanOrEqual(2);
  expect(three.x + three.width).toBeLessThanOrEqual(pdf.x);
  expect(three.y).toBeGreaterThan(logo.y + logo.height - 1);
  await p.evaluate(() => localStorage.setItem('draft-skin', JSON.stringify({ theme: 'rough' })));
  await p.reload();
  await expect(link).toHaveText('ROUGH 3D');
  await link.click();
  await p.waitForSelector('body[data-ready="1"]');
  await expect(p.locator('#brand')).toHaveText('ROUGH 3D');
});

// WALLS MEET CLEAN (jb, 27 Nov 2026: "the walls look overlapped or missing
// at corners depending on inside or outside corner"). No two wall faces lie
// in one plane, facing one way, over each other (an end poking through the
// next wall's face), and the corner's two outside faces end on one line.
test('walls meet at a corner without poking through each other or leaving a notch', async ({ page: p }) => {
  for (const fixture of ['repro-movie-2storey-garage.draft', 'repro-timberhouse-jog-fascia.draft']) {
    await openViewer(p, 'plain');
    const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', fixture), 'utf8'));
    const r = await p.evaluate(s => {
      const M = DraftHouseMesh;
      const built = DraftViewer.loadDrawing(s, 'test');
      const walls = built.faces.filter(f => ['wall', 'garageWall', 'foundation'].includes(f.kind));
      const rect = f => {
        const n = M.normalOf(f.pts);
        if (Math.abs(n.y) > 0.01) return null;
        const u = { x: -n.z, z: n.x };
        const along = f.pts.map(q => q.x * u.x + q.z * u.z), ys = f.pts.map(q => q.y);
        const d = n.x * f.pts[0].x + n.z * f.pts[0].z;
        return { n, d, a0: Math.min(...along), a1: Math.max(...along), y0: Math.min(...ys), y1: Math.max(...ys), group: f.group };
      };
      const R = walls.map(rect).filter(Boolean);
      let overlaps = 0;
      for (let i = 0; i < R.length; i += 1) for (let j = i + 1; j < R.length; j += 1) {
        const a = R[i], b = R[j];
        if (a.group !== b.group || Math.abs(a.d - b.d) > 1e-3 || a.n.x * b.n.x + a.n.z * b.n.z < 0.999) continue;
        const w = Math.min(a.a1, b.a1) - Math.max(a.a0, b.a0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (w > 0.02 && h > 0.02) overlaps += 1;
      }
      return { overlaps, walls: built.counts.walls };
    }, saved);
    expect(r.walls, fixture).toBeGreaterThan(4);
    expect(r.overlaps, `${fixture}: wall faces over each other`).toBe(0);
  }
});

// NO CREASE (jb: "shouldn't be a crease, should blend where surfaces match
// on adjacent lined up surfaces"): where one finish runs on in one plane,
// the join is a seam no painter inks -- and a floor's rim tucked a hair
// behind the siding draws no line through it.
test('a join inside one finish in one plane is not inked', async ({ page: p }) => {
  await openViewer(p, 'plain');
  const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
  const r = await p.evaluate(s => {
    const built = DraftViewer.loadDrawing(s, 'test');
    // The floor rims just inside the west wall's outside face (x = -41.5):
    // every edge a seam.
    const rims = built.faces.filter(f => f.kind === 'floor' && DraftHouseMesh.normalOf(f.pts).x < -0.99
      && f.pts.every(q => q.x < -41.4));
    const inked = rims.filter(f => !(f.seams && f.seams.every(Boolean))).length;
    return { rims: rims.length, inked };
  }, saved);
  expect(r.rims).toBeGreaterThan(4);
  expect(r.inked, 'a floor rim behind the siding shows a line').toBe(0);
});

// ONE FINISH OVER THE FLOOR BAND (jb, 29 Nov 2026: "blend edges (don't
// show seam line) where the 2 textures are the same for adjacent aligned
// surfaces"). Each storey's skin stopped at its own wall, so the floor band
// between two storeys of one stucco was a bare groove inked at both lips.
// The skin is carried across it now, and nothing is inked along it on the
// outside -- while a change of finish (stucco heel band over siding) keeps
// its line, and so do the roof's hips.
test('one finish runs over the floor band with no line; a change of finish keeps its line', async ({ page: p }) => {
  await openViewer(p, 'plain');
  const read = name => JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', name), 'utf8'));
  const r = await p.evaluate(([two, timber]) => {
    const M = DraftHouseMesh;
    // Inked stretches of edge running along the wall, between y0 and y1,
    // in the outside face plane z = zf (the front, facing -z).
    const inkedAlong = (faces, zf, y0, y1, x0, x1) => {
      let n = 0;
      faces.forEach(f => f.pts.forEach((a, i) => {
        if (f.seams && f.seams[i]) return;
        const b = f.pts[(i + 1) % f.pts.length];
        if (Math.abs(a.y - b.y) > 1e-4 || a.y < y0 || a.y > y1) return;
        if (Math.abs(a.z - zf) > 0.06 || Math.abs(b.z - zf) > 0.06) return;
        if (Math.min(a.x, b.x) > x1 || Math.max(a.x, b.x) < x0 || Math.abs(a.x - b.x) < 0.5) return;
        n += 1;
      }));
      return n;
    };
    const A = DraftViewer.loadDrawing(two, 'two').faces;
    const skins = A.filter(f => f.kind === 'finish' && M.normalOf(f.pts).z < -0.99
      && f.pts.every(q => Math.abs(q.z + 1.04) < 0.01));
    // CARRIED ACROSS: a band face fills the floor band, or -- now that an
    // 8'-0" wall stands at its storey's height (jb, 30 Nov 2026) -- the main
    // floor's skin runs right up to where the 2ND FL's starts.
    const lo = f => Math.min(...f.pts.map(q => q.y)), hi = f => Math.max(...f.pts.map(q => q.y));
    const bands = skins.filter(f => f.band
      || skins.some(g => g !== f && lo(g) > lo(f) + 1 && Math.abs(lo(g) - hi(f)) < 1e-3));
    const front = inkedAlong(A, -1.02, 7.99, 8.1, -31, -21);
    // Hips: two roof planes that meet at a slant keep their line.
    // An edge lying along the inner edge of the roofing's lip (the roof's
    // own edge over the fascia).
    const underLipOf = faces => {
      const lips = faces.filter(f => f.lip);
      const on = (q, c, d) => {
        const D = { x: d.x - c.x, y: d.y - c.y, z: d.z - c.z }, LL = D.x * D.x + D.y * D.y + D.z * D.z;
        if (!(LL > 1e-8)) return false;
        const t = ((q.x - c.x) * D.x + (q.y - c.y) * D.y + (q.z - c.z) * D.z) / LL;
        return t > -1e-3 && t < 1 + 1e-3 && Math.hypot(c.x + D.x * t - q.x, c.y + D.y * t - q.y, c.z + D.z * t - q.z) < 0.01;
      };
      return (a, b) => lips.some(l => [a, b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }]
        .every(q => l.pts.some((c, k) => on(q, c, l.pts[(k + 1) % l.pts.length]))))
        || [a, b].every(q => lips.some(l => l.pts.some((c, k) => on(q, c, l.pts[(k + 1) % l.pts.length]))));
    };
    // (The roof sheets: the roofing's lip out over a rake, and the rake's
    // own edge under it, are no hips.)
    const roofs = A.filter(f => f.kind === 'roof' && !f.lip);
    const underLip = underLipOf(A);
    const hipsInked = roofs.every(f => f.pts.every((a, i) => {
      const b = f.pts[(i + 1) % f.pts.length];
      if (Math.abs(a.y - b.y) < 0.01) return true;   // eaves and ridges: not a hip
      if (underLip(a, b)) return true;
      return !(f.seams && f.seams[i]);
    }));
    const T = DraftViewer.loadDrawing(timber, 'timber').faces;
    // The siding meeting the STUCCO DARK corner column on the back wall
    // (z = 0.04 out, x = 0), up the 2ND FL: a change of finish, so a line.
    // (It used to be the siding band's top 4" under the plate, but a band
    // that close runs on to the plate, as the elevations draw it.)
    let heelLine = 0;
    T.forEach(f => f.pts.forEach((a, i) => {
      if (f.seams && f.seams[i]) return;
      const b = f.pts[(i + 1) % f.pts.length];
      if (Math.abs(a.x) < 0.01 && Math.abs(b.x) < 0.01 && Math.abs(a.z - 0.04) < 0.01 && Math.abs(b.z - 0.04) < 0.01
        && Math.min(a.y, b.y) > 8 && Math.abs(a.y - b.y) > 5) heelLine += 1;
    }));
    return { bands: bands.length, front, hipsInked, heelLine };
  }, [read('repro-movie-2storey-garage.draft'), read('repro-jb-timberhouse-notches.draft')]);
  expect(r.bands, 'the stucco is carried across the floor band').toBeGreaterThan(0);
  expect(r.front, 'a line along the floor band on the front').toBe(0);
  expect(r.hipsInked, 'a hip lost its line').toBe(true);
  expect(r.heelLine, 'siding against stucco dark lost its line').toBeGreaterThan(0);
});

// ROOF PIECES IN ONE PLANE: one roofing, one surface, no line between them.
// A BAND THAT STOPS JUST SHORT OF THE PLATE (jb, 30 Nov 2026, TIMBER: "the
// back and right sides have 2 dark lines along the middle band where the
// 2nd floor is"). Two main-floor walls wear siding as a band typed 10'-3"
// up from the sill when the storey was 8'-1 1/8"; at 9'-1 1/8" it stops
// 2 3/8" short of the plate. The elevations carry such a band to the plate
// (cut-view carriedBands); the 3D left a strip of the wall's base stucco
// there, so the floor band showed two lines. Now it runs on to the plate
// and the siding blends over the floor band, all four sides alike.
test('a siding band stopping just under the plate runs on to it: no strip at the floor band', async ({ page: p }) => {
  await openViewer(p, 'plain');
  const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-band-short.draft'), 'utf8'));
  const r = await p.evaluate(s => {
    const M = DraftHouseMesh;
    const built = DraftViewer.loadDrawing(s, 'test');
    const inked = [];
    let strips = 0;
    built.faces.forEach(f => {
      if (f.kind !== 'finish') return;
      const n = M.normalOf(f.pts);
      if (Math.abs(n.y) > 0.01) return;
      const ys = f.pts.map(q => q.y);
      if (f.finish === 'stucco' && Math.max(...ys) - Math.min(...ys) < 0.5 && Math.min(...ys) > 8 && Math.max(...ys) < 10) strips += 1;
      f.pts.forEach((a, i) => {
        const b = f.pts[(i + 1) % f.pts.length];
        if (Math.abs(a.y - b.y) > 1e-3 || a.y < 8.5 || a.y > 9.5 || (f.seams && f.seams[i])) return;
        if (Math.hypot(a.x - b.x, a.z - b.z) > 10) inked.push(a.y.toFixed(3));
      });
    });
    return { strips, inked };
  }, saved);
  expect(r.strips, 'stucco strips under the 2nd floor').toBe(0);
  expect(r.inked, 'long lines inked at the 2nd floor band').toEqual([]);
});

test('roof pieces lying in one plane with one roofing show no joint', async ({ page: p }) => {
  await openViewer(p, 'plain');
  const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-modbilevel-roof-hood.draft'), 'utf8'));
  const r = await p.evaluate(s => {
    const M = DraftHouseMesh;
    // An edge lying along the inner edge of the roofing's lip (the roof's
    // own edge over the fascia).
    const underLipOf = faces => {
      const lips = faces.filter(f => f.lip);
      const on = (q, c, d) => {
        const D = { x: d.x - c.x, y: d.y - c.y, z: d.z - c.z }, LL = D.x * D.x + D.y * D.y + D.z * D.z;
        if (!(LL > 1e-8)) return false;
        const t = ((q.x - c.x) * D.x + (q.y - c.y) * D.y + (q.z - c.z) * D.z) / LL;
        return t > -1e-3 && t < 1 + 1e-3 && Math.hypot(c.x + D.x * t - q.x, c.y + D.y * t - q.y, c.z + D.z * t - q.z) < 0.01;
      };
      return (a, b) => lips.some(l => [a, b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }]
        .every(q => l.pts.some((c, k) => on(q, c, l.pts[(k + 1) % l.pts.length]))))
        || [a, b].every(q => lips.some(l => l.pts.some((c, k) => on(q, c, l.pts[(k + 1) % l.pts.length]))));
    };
    // The roof pieces themselves (not the roofing's lip over the fascia;
    // the roof's own edge under the lip is not a joint between pieces).
    const all = DraftViewer.loadDrawing(s, 'hood').faces;
    const roofs = all.filter(f => f.kind === 'roof' && !f.lip);
    const underLip = underLipOf(all);
    const plane = f => { const n = M.normalOf(f.pts); return { n, d: n.x * f.pts[0].x + n.y * f.pts[0].y + n.z * f.pts[0].z }; };
    const onEdge = (q, a, b) => {
      const D = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, LL = D.x * D.x + D.y * D.y + D.z * D.z;
      const t = ((q.x - a.x) * D.x + (q.y - a.y) * D.y + (q.z - a.z) * D.z) / LL;
      return t > -1e-3 && t < 1 + 1e-3 && Math.hypot(a.x + D.x * t - q.x, a.y + D.y * t - q.y, a.z + D.z * t - q.z) < 0.01;
    };
    let hidden = 0, wrong = 0;
    roofs.forEach(f => f.pts.forEach((a, i) => {
      if (!(f.seams && f.seams[i])) return;
      const b = f.pts[(i + 1) % f.pts.length];
      if (underLip(a, b)) return;
      hidden += 1;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
      const P = plane(f);
      // Every face beside a hidden joint lies in the same plane.
      roofs.forEach(o => {
        if (o === f || !o.pts.some((c, k) => onEdge(mid, c, o.pts[(k + 1) % o.pts.length]))) return;
        const Q = plane(o), dot = P.n.x * Q.n.x + P.n.y * Q.n.y + P.n.z * Q.n.z;
        if (Math.abs(dot) < 0.9999 || Math.abs(P.d - Math.sign(dot) * Q.d) > 0.01) wrong += 1;
      });
    }));
    return { hidden, wrong };
  }, saved);
  expect(r.hidden, 'no joint between roof pieces was hidden').toBeGreaterThan(0);
  expect(r.wrong, 'a fold between two planes was hidden').toBe(0);
});

// SEE-THROUGH GLASS: what is behind a window shows through it, tinted.
test('glass is see-through on the plain painter', async ({ page: p }) => {
  await openViewer(p, 'plain');
  const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
  const shares = await p.evaluate(s => {
    DraftViewer.loadDrawing(s, 'test');
    const M = DraftHouseMesh;
    const pane = DraftViewer.state.faces.find(f => f.kind === 'glass');
    const n = M.normalOf(pane.pts);
    const c = pane.pts.reduce((m, q) => ({ x: m.x + q.x / 4, y: m.y + q.y / 4, z: m.z + q.z / 4 }), { x: 0, y: 0, z: 0 });
    const cam = { target: c, yaw: 0, pitch: 0, dist: 6, fov: 40 };
    // Square on to the pane: the eye on its normal.
    cam.yaw = Math.atan2(n.x, n.z) * 180 / Math.PI;
    const look = { background: '#ffffff', ambient: 0.6, edges: false };
    const px = faces => {
      const cv = document.createElement('canvas');
      const pt = window.DraftPaintCanvas.create(cv);
      pt.setFaces(faces);
      pt.render(cam, look, { W: 80, H: 80 });
      return Array.from(cv.getContext('2d').getImageData(40, 40, 1, 1).data.slice(0, 3));
    };
    const all = DraftViewer.state.faces;
    return { glass: px(all), open: px(all.filter(f => f !== pane)), pane: pane.colour };
  }, saved);
  // Not the pane's own colour flat: the room behind tints through it ...
  expect(shares.glass).not.toEqual(shares.open);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // ... and it is nearer what is behind than a solid pane would be.
  expect(dist(shares.glass, shares.open)).toBeLessThan(dist(shares.open, shares.pane));
});

// GLASS REFLECTS (jb, 28 Nov 2026): a faint sky and clouds up high, trees
// low down, drawn (no photo) and laid on the panes in feet from grade.
test('glass reflects trees low down and sky up high, faintly', async ({ page: p }) => {
  const run = await openViewer(p, 'plain');
  const saved = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const r = await p.evaluate(s => {
    DraftViewer.loadDrawing(s, 'test');
    const G = DraftGlassReflection;
    const avg = h => {
      const sum = [0, 0, 0];
      for (let s2 = 0; s2 < G.FT_W; s2 += 0.5) G.at(s2, h).forEach((v, i) => { sum[i] += v; });
      return sum.map(v => v / (G.FT_W * 2));
    };
    const panes = DraftViewer.state.faces.filter(f => f.kind === 'glass');
    return { low: avg(3), high: avg(36), panes: panes.length, marked: panes.filter(f => f.refl && f.refl.ax).length,
      reflect: DraftHouseMesh.GLASS_REFLECT };
  }, saved);
  // Low down mostly leaves: more green than blue; up high, sky: blue leads.
  expect(r.low[1]).toBeGreaterThan(r.low[2]);
  expect(r.high[2]).toBeGreaterThan(r.high[1]);
  expect(r.marked).toBe(r.panes);
  // Faint: never more than half the pane.
  expect(r.reflect).toBeGreaterThan(0);
  expect(r.reflect).toBeLessThanOrEqual(0.5);
  expect(run.errors).toEqual([]);
});

// FRAMES AND MULLIONS (jb, 28 Nov 2026): every window and door stands in a
// frame of MAIN's width and colour, a DOUBLE or TRIPLE has its mullions, a
// SPECIAL wears its own, and PRINT MODEL leaves the openings open.
test('windows and doors have frames and mullions in MAIN or their own colours', async ({ page: p }) => {
  const run = await openViewer(p, 'plain');
  const saved = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const r = await p.evaluate(s => {
    const wins = (s.fenestrations || []).filter(f => f.type === 'window');
    wins[0].casement = 'triple';
    wins[1].look = { frameMaterial: 'wood', frameColor: '#5b4a3a' };
    s.openingLook = { window: { frameMaterial: 'aluminum', frameColor: '#26282a', frameIn: 3, mullionColor: '#f4f3ee' },
      door: { slabColor: '#8a2a2a' } };
    const built = DraftHouseMesh.build(s);
    const of = kind => built.faces.filter(f => f.kind === kind && !f.hologram);
    const colours = list => [...new Set(list.map(f => f.colour.join(',')))].sort();
    const printed = DraftHouseMesh.build(s, { print: { minFt: 0.05 } });
    return {
      frames: of('frame').length, frameColours: colours(of('frame')),
      mullions: of('mullion').length, mullionColours: colours(of('mullion')),
      doors: colours(of('door')), glass: of('glass').length,
      printKinds: [...new Set(printed.faces.map(f => f.kind))],
    };
  }, saved);
  expect(r.frames).toBeGreaterThan(0);
  expect(r.frameColours).toContain('38,40,42');     // MAIN: black
  expect(r.frameColours).toContain('91,74,58');     // the SPECIAL: bronze
  // A triple has two mullions, each a 6-sided bar, in MAIN's mullion colour.
  expect(r.mullions).toBeGreaterThanOrEqual(12);
  expect(r.mullionColours).toEqual(['244,243,238']);
  expect(r.doors).toEqual(['138,42,42']);
  expect(r.glass).toBe(21);
  expect(r.printKinds).not.toContain('frame');
  expect(r.printKinds).not.toContain('mullion');
  expect(run.errors).toEqual([]);
});

// THE DIRT UNDER THE GRASS (jb, 29 Nov 2026: "about 3 feet of brown dirt
// under the grass layer", its outside faces in the soil hatch, "3 diag lines
// each direction in a pattern repeated"): the ground is a slab 3'-0" deep,
// green on top, brown hatched sides and a bottom with the house's hole, and a
// SECTION closes its cut with a brown hatched face that stops at the house.
test('the grass sits on 3 feet of brown dirt, hatched, and a SECTION cuts it', async ({ page: p }) => {
  const { errors } = await openViewer(p, 'plain');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => document.body.dataset.loaded);
  const r = await p.evaluate(() => {
    const V = DraftViewer.state, M = DraftHouseMesh;
    const grass = V.faces.filter(f => f.kind === 'ground'), dirt = V.faces.filter(f => f.kind === 'dirt');
    const grade = grass[0].pts[0].y;
    const sides = dirt.filter(f => f.tex);
    const bottoms = dirt.filter(f => !f.tex);
    const hatch = y => window.DraftFinishTexture.shadeAt(sides[0].finish, 0.37 * y, y, 0.001);
    // Along a diagonal of the first cell: on a line and between lines.
    const samples = [];
    for (let i = 0; i < 400; i += 1) samples.push(hatch(0.4 + i * 0.0018));
    const capsOf = (axis, keepBelow) => {
      const lo = V.bounds.lo[axis], hi = V.bounds.hi[axis];
      return M.dirtCaps(V.dirt, { axis, value: (lo + hi) / 2, keepBelow });
    };
    const x = capsOf('x', true);
    document.querySelector('[data-cut="x"]').click();
    return {
      grade, sideCount: sides.length,
      sideYs: [...new Set(sides.flatMap(f => f.pts.map(q => +q.y.toFixed(4))))].sort((a, b) => a - b),
      bottomY: [...new Set(bottoms.flatMap(f => f.pts.map(q => +q.y.toFixed(4))))],
      bottomDown: bottoms.every(f => M.normalOf(f.pts).y < -0.99),
      sidesOut: sides.every(f => { const n = M.normalOf(f.pts), c = f.pts.reduce((a, q) => ({ x: a.x + q.x / 4, z: a.z + q.z / 4 }), { x: 0, z: 0 });
        const mid = { x: (V.dirt.box.minX + V.dirt.box.maxX) / 2, z: (V.dirt.box.minZ + V.dirt.box.maxZ) / 2 };
        return n.x * (c.x - mid.x) + n.z * (c.z - mid.z) > 0; }),
      darkest: Math.min(...samples), lightest: Math.max(...samples),
      // jb's earth hatch (his 142 MAZ section sheet): across the long lines,
      // four lines 3 1/4" apart, then a 3-space band of rungs; along a rung
      // band, rungs 3 1/4" apart. On the 45, a step of t in s and -t in y
      // crosses the long lines square.
      across: (() => {
        const F = window.DraftFinishTexture, fin = sides[0].finish, hits = [];
        let was = false;
        for (let i = 0; i < 4000; i += 1) {
          const t = i * 0.001, on = F.shadeAt(fin, -t / Math.SQRT2, t / Math.SQRT2 + 3.28 / 12 / Math.SQRT2, 0.001) < 0.9;
          if (on && !was) hits.push(t);
          was = on;
        }
        return hits;
      })(),
      // Up the 45 inside a rung band: rungs every 3 1/4".
      along: (() => {
        const F = window.DraftFinishTexture, fin = sides[0].finish, d = 3.28 / 12, hits = [];
        let was = false;
        for (let i = 0; i < 1200; i += 1) {
          const t = i * 0.001, b = 4.5 * d;
          const sv = (t - b) / Math.SQRT2, yv = (t + b) / Math.SQRT2;
          const on = F.shadeAt(fin, sv, yv, 0.001) < 0.9;
          if (on && !was) hits.push(t);
          was = on;
        }
        return hits;
      })(),
      colour: dirt[0].colour, groups: [...new Set(dirt.map(f => f.group))],
      // Framed on the house, not the 15' of ground round it.
      fitsHouse: V.bounds.lo.x > V.dirt.box.minX + 10,
      caps: x.length, capFacing: x.map(f => M.normalOf(f.pts).x),
      capGap: x.length === 2 ? Math.min(...x[1].pts.map(q => q.z)) - Math.max(...x[0].pts.map(q => q.z)) : 0,
      capsShown: V.shown.filter(f => f.cap).length,
      noCapAboveGrade: M.dirtCaps(V.dirt, { axis: 'y', value: grade + 2, keepBelow: true }).length,
    };
  });
  expect(r.sideCount).toBe(4);
  expect(r.sideYs).toEqual([+(r.grade - 3).toFixed(4), +r.grade.toFixed(4)]);
  expect(r.bottomY).toEqual([+(r.grade - 3).toFixed(4)]);
  expect(r.bottomDown).toBe(true);
  expect(r.sidesOut).toBe(true);
  // Brown, with the hatch's lines a little darker than the brown.
  expect(r.colour[0]).toBeGreaterThan(r.colour[1]);
  expect(r.colour[1]).toBeGreaterThan(r.colour[2]);
  expect(r.lightest).toBe(1);
  expect(r.darkest).toBeLessThan(0.75);
  expect(r.darkest).toBeGreaterThan(0.4);
  const gaps = list => list.slice(1).map((t, i) => +(t - list[i]).toFixed(2));
  // Four long lines 3 1/4" apart, a band three spaces wide, four again.
  const across = gaps(r.across), band = across.indexOf(0.82);
  expect(band).toBeGreaterThanOrEqual(0);
  expect(across.slice(band, band + 5)).toEqual([0.82, 0.27, 0.27, 0.27, 0.82]);
  expect(new Set(gaps(r.along).slice(1))).toEqual(new Set([0.27]));
  expect(r.along.length).toBeGreaterThan(3);
  expect(r.groups).toEqual(['ground']);
  expect(r.fitsHouse).toBe(true);
  // The cut through the middle crosses the house: dirt either side of it,
  // both pieces facing the side taken away.
  expect(r.caps).toBe(2);
  r.capFacing.forEach(n => expect(n).toBeCloseTo(1, 5));
  expect(r.capGap).toBeGreaterThan(10);
  expect(r.capsShown).toBe(2);
  expect(r.noCapAboveGrade).toBe(0);
  expect(errors).toEqual([]);
});

// AN 8'-0" PARTITION STANDS AT ITS STOREY'S HEIGHT (jb, 30 Nov 2026: "i
// change the main floor from 8-1 1/8" to 9- 1 1/8" but it didn;t change the
// int walls"). The old wall-tool default reads as PROJECT, as the sections do.
test('a MAIN FL raised to 9\'-1 1/8" takes its 8\'-0" walls up with it', async ({ page: p }) => {
  await openViewer(p, 'plain');
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));
  const NOW = 9 + 1.125 / 12;
  d.levelAssemblies = { ...(d.levelAssemblies || {}), 3: { ...((d.levelAssemblies || {})[3] || {}), wallHeightFt: NOW } };
  d.walls.forEach(w => { if (w.levelId === 3 && Math.abs(w.topHeight - (8 + 1.125 / 12)) < 1e-3) w.topHeight = NOW; });
  expect(d.walls.some(w => w.levelId === 3 && w.topHeight === 8), 'the fixture has 8\'-0" walls').toBe(true);
  const tops = await p.evaluate(d => {
    const faces = DraftViewer.loadDrawing(d, 'timber').faces.filter(f => f.kind === 'wall' && f.group === 'L3');
    return [...new Set(faces.map(f => Math.max(...f.pts.map(q => q.y)).toFixed(3)))];
  }, d);
  expect(tops.length).toBeGreaterThan(0);
  expect(tops, 'no main floor wall stops at 8\'-0"').not.toContain('8.000');
});

// jb, 30 Nov 2026, TIMBER zoomed out on the plain painter: "the stairs are
// showing through too.. shouldn't", and a line across the wall at the 2nd
// floor. The edge pass let a line through anything within 0.4% of its
// distance -- 8" at 160 ft -- so a stair half a foot behind the outside
// wall came through it. Now a line shows only where its own face is, or
// where nothing stands more than a hair in front of it, near or far.
test('lines behind a wall never show through it, near or far (plain painter)', async ({ page: p }) => {
  await openViewer(p, 'plain');
  const r = await p.evaluate(() => {
    const quad = (x0, x1, y0, y1, z, colour) => ({ kind: 'wall', colour,
      pts: [{ x: x0, y: y0, z }, { x: x1, y: y0, z }, { x: x1, y: y1, z }, { x: x0, y: y1, z }] });
    const wall = quad(-10, 10, 0, 10, 0, [200, 200, 200]);
    // A stair's side, 6" inside the wall.
    const behind = quad(-3, 3, 2, 8, -0.5, [120, 90, 60]);
    const shot = (faces, dist, edges = true) => {
      const look = { background: '#ffffff', ambient: 0.6, edges };
      const cv = document.createElement('canvas');
      const pt = window.DraftPaintCanvas.create(cv);
      pt.setFaces(faces);
      pt.render({ target: { x: 0, y: 5, z: 0 }, yaw: 0, pitch: 0, dist, fov: 40 }, look, { W: 400, H: 300 });
      return cv.getContext('2d').getImageData(0, 0, 400, 300).data;
    };
    const out = [];
    for (const dist of [30, 160, 400]) {
      const a = shot([wall], dist), b = shot([wall, behind], dist), bare = shot([wall], dist, false);
      let differ = 0, inked = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) differ += 1;
        if (a[i] !== bare[i]) inked += 1;   // the wall's own outline
      }
      out.push({ dist, differ, inked });
    }
    return out;
  });
  for (const { dist, differ, inked } of r) {
    expect(differ, `at ${dist} ft`).toBe(0);
    expect(inked, `at ${dist} ft the wall keeps its outline`).toBeGreaterThan(20);
  }
});

// ── TILE FLOORS (jb, 30 Nov 2026: "can you show the tile flooring in 3D as
// white floor (could put the 1ftx1ft grid if you want too") ─────────────
// TIMBER's three WCs carry TILE flooring on their room tags: each lays a
// white floor a hair over its own storey's floor, wearing the 1 ft grid from
// the corner the plan's tiler starts at, and the grid is really painted.
test('a room with TILE flooring gets a white floor with the plan\'s 1 ft grid on it', async ({ page: p }) => {
  await openViewer(p, 'plain');
  await p.setInputFiles('#file', path.join(ROOT, 'proto', 'repro-jb-timber-porch-end-out.draft'));
  await p.waitForFunction(() => document.body.dataset.loaded);
  const r = await p.evaluate(() => {
    const s = DraftViewer.state;
    const tops = Object.fromEntries(s.stack.floors.map(l => [l.id, l.floorTop]));
    const tiles = s.faces.filter(f => f.kind === 'tileFloor');
    const R2 = window.DraftRender2D, FT = window.DraftFinishTexture;
    return {
      count: s.counts.tileFloors,
      faces: tiles.map(f => ({ group: f.group, lift: f.pts[0].y - tops[f.group.slice(1)], flat: f.pts.every(q => q.y === f.pts[0].y),
        colour: f.colour, pattern: f.finish.pattern, up: window.DraftHouseMesh.normalOf(f.pts).y })),
      // The grid's corner and side are the plan's (render-2d.js squareSideOf).
      origins: tiles.map(f => [f.tex.ox, f.tex.oz]),
      // Grout on a joint, tile between joints; fades out when far.
      joint: FT.shadeAt(tiles[0].finish, 2, 0.4, 0.002), field: FT.shadeAt(tiles[0].finish, 2.5, 0.5, 0.002),
      far: FT.shadeAt(tiles[0].finish, 2, 0.4, 1), squareSide: typeof R2.squareSideOf,
    };
  });
  expect(r.count).toBe(3);
  expect(r.faces.map(f => f.group).sort()).toEqual(['L3', 'L5', 'L5']);
  r.faces.forEach(f => {
    expect(f.lift).toBeCloseTo(0.25 / 12, 5);
    expect(f.flat).toBe(true);
    expect(f.up).toBeGreaterThan(0.99);
    expect(Math.min(...f.colour)).toBeGreaterThan(235);
    expect(f.pattern).toBe('floortile');
  });
  expect(r.squareSide).toBe('function');
  expect(r.origins).toContainEqual([-3.852148, -6.541667]);
  expect(r.joint).toBeLessThan(0.75);
  expect(r.field).toBe(1);
  expect(r.far).toBe(1);
  // HARDWOOD keeps the plain floor, and a print model leaves the tile out.
  const other = await p.evaluate(() => {
    const M = window.DraftHouseMesh, saved = JSON.parse(JSON.stringify(DraftViewer.state.saved));
    const printed = M.build(saved, { print: { minFt: 0.1 } }).faces.filter(f => f.kind === 'tileFloor').length;
    saved.roomTags.forEach(t => { if (t.flooring) t.flooring.type = 'hardwood'; });
    return { hardwood: M.build(saved).faces.filter(f => f.kind === 'tileFloor').length, printed };
  });
  expect(other).toEqual({ hardwood: 0, printed: 0 });
});

// ── FIXTURES IN 3D (jb, 1 Dec 2026: "start the 3D cabinets toilet etc") ──
// TIMBER with one of every kind on its main floor (kitchen on the north
// wall, an island holding an apron sink, fridges and the FULL HT CAB on the
// kitchen's west wall, the walk-in pantry, bath and laundry pieces and the
// built-ins on the south wall) beside jb's own baths, laundry and closet.
function allFixturesHouse() {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-main-end-out.draft'), 'utf8'));
  let n = 0;
  const fx = (kind, wallId, offset, width, depth, more = {}) => ({ id: `fx3d-${n += 1}`, wallId, levelId: 3, view: 'plan',
    kind, layer: 'A-FIXT', offset, width, depth, side: 1, ...more });
  d.fixtures = d.fixtures.filter(f => f.levelId !== 3 || ['toilet', 'vanity', 'fireplace', 'closetshelf'].includes(f.kind)).concat([
    fx('cornerbase', 'wall-14', 8.52, 28 / 12, 2, { corner: -1 }),
    fx('cabinet', 'wall-14', 15.7, 12, 2),
    fx('sinkbase', 'wall-14', 13, 4, 2),
    fx('dish', 'wall-14', 16, 2, 2),
    fx('stove', 'wall-14', 19, 2.5, 2.17),
    fx('drawerbase', 'wall-14', 22.7, 2, 2),
    fx('doorbase', 'wall-14', 24.6, 1.8, 2),
    fx('island', 'wall-14', 15, 6, 3, { standoff: 5.5 }),
    fx('sink', 'wall-14', 15.5, 2.5, 2, { standoff: 5.5 }),
    fx('fridge', 'wall-196', 1.6, 3, 2.5),
    fx('fridge30', 'wall-196', 4.5, 2.5, 2),
    fx('tallcab', 'wall-196', 6.54, 17.75 / 12, 2),
    fx('pantry', 'wall-19', 2.3, 4, 4),
    fx('stall', 'wall-16', 13.5, 4, 8 / 3),
    fx('vanitydrawers', 'wall-16', 5, 1, 2),
    fx('pedestal', 'wall-16', 16.5, 2, 22 / 12),
    fx('pedestal30', 'wall-16', 19, 2.5, 22 / 12),
    fx('laundrysink', 'wall-16', 21.5, 2, 22 / 12),
    fx('pantryshelf', 'wall-16', 26, 4, 22 / 12, { panelL: true }),
    fx('sidepanel', 'wall-16', 28.4, 0.75 / 12, 22 / 12),
    fx('rod', 'wall-16', 31, 4, 1),
    fx('mopsink', 'wall-16', 31, 2, 2),
    fx('washer', 'wall-16', 34.7, 2.25, 2.25, { attach: 'left' }),
    fx('shower', 'wall-16', 38.7, 3, 3),
  ]);
  return { name: 'fixtures-3d.draft', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) };
}

// A PANTRY'S MIDDLE SUPPORTS IN 3D (jb, 2 Dec 2026): each a board floor to
// the top shelf, the shelves cut into bays between them. The pantry here
// has its LEFT side: 1 side + 3 shelves is 4 boxes; with 2 supports it is
// 1 side + 2 supports + 3 shelves x 3 bays, 12 boxes.
test('a pantry shelf\'s MIDDLE SUPPORTs stand in 3D and cut its shelves into bays', async ({ page: p }) => {
  const v = await openViewer(p, 'plain');
  await p.setInputFiles('#file', allFixturesHouse());
  await p.waitForFunction(() => document.body.dataset.loaded);
  const r = await p.evaluate(() => {
    const M = window.DraftHouseMesh;
    const FG = window.DraftFixtureGeometry;
    const count = mids => {
      const saved = JSON.parse(JSON.stringify(DraftViewer.state.saved));
      const f = saved.fixtures.find(x => x.kind === 'pantryshelf');
      if (mids) f.mids = mids;
      const g = FG.fixtureGeometry(saved.walls, f);
      const xs = g.corners.map(q => q.x), zs = g.corners.map(q => q.z);
      const inBox = q => q.x >= Math.min(...xs) - 0.01 && q.x <= Math.max(...xs) + 0.01 && q.z >= Math.min(...zs) - 0.01 && q.z <= Math.max(...zs) + 0.01;
      const faces = M.build(saved).faces.filter(face => face.kind === 'fixture' && face.group === 'L3' && face.pts.every(inBox));
      const ys = faces.flatMap(face => face.pts.map(q => q.y));
      return { n: faces.length, tall: Math.max(...ys) - Math.min(...ys) };
    };
    return { none: count(0), two: count(2) };
  });
  expect(v.errors).toEqual([]);
  expect(r.none.n).toBeGreaterThan(0);
  expect(r.two.n).toBe(r.none.n * 3);
  expect(r.two.tall).toBeCloseTo(r.none.tall, 3);
});

test('every fixture on the plan stands in 3D on its own floor, and none is printed', async ({ page: p }) => {
  const v = await openViewer(p, 'plain');
  await p.setInputFiles('#file', allFixturesHouse());
  await p.waitForFunction(() => document.body.dataset.loaded);
  const r = await p.evaluate(() => {
    const s = DraftViewer.state;
    const tops = Object.fromEntries(s.stack.floors.map(l => [`L${l.id}`, l.floorTop]));
    const fx = s.faces.filter(f => f.kind === 'fixture');
    const FG = window.DraftFixtureGeometry;
    // How high each kind stands over its floor: the faces round its plan box.
    const heightOf = kind => {
      const f = s.saved.fixtures.find(x => x.kind === kind);
      const g = FG.fixtureGeometry(s.saved.walls, f);
      const xs = g.corners.map(q => q.x), zs = g.corners.map(q => q.z);
      const inBox = q => q.x >= Math.min(...xs) - 0.01 && q.x <= Math.max(...xs) + 0.01 && q.z >= Math.min(...zs) - 0.01 && q.z <= Math.max(...zs) + 0.01;
      const ys = fx.filter(face => face.group === `L${f.levelId}` && face.pts.every(inBox)).flatMap(face => face.pts.map(q => q.y));
      return ys.length ? Math.round((Math.max(...ys) - tops[`L${f.levelId}`]) * 12 * 100) / 100 : null;
    };
    const M = window.DraftHouseMesh;
    const printed = M.build(JSON.parse(JSON.stringify(s.saved)), { print: { minFt: 0.05 } });
    return {
      count: s.counts.fixtures, total: s.saved.fixtures.length,
      groups: [...new Set(fx.map(f => f.group))].sort(),
      below: fx.filter(f => f.pts.some(q => q.y < tops[f.group] - 0.6 / 12)).length,
      glass: s.faces.filter(f => f.kind === 'glass' && f.twoSided && f.group === 'L3').length,
      toilet: heightOf('toilet'), tub: heightOf('tub'), dish: heightOf('dish'), drawers: heightOf('drawerbase'),
      tall: heightOf('tallcab'), vanityDrawers: heightOf('vanitydrawers'), washer: heightOf('washer'), laundry: heightOf('laundrysink'),
      printedFixtures: printed.faces.filter(f => f.kind === 'fixture').length, printedCount: printed.counts.fixtures,
    };
  });
  expect(v.errors).toEqual([]);
  // Every fixture on a drawn level (35 in the file, all on MAIN FL or 2ND FL;
  // the SINK APRON the island holds is drawn in the island's top).
  expect(r.count).toBe(r.total - 1);
  expect(r.groups).toEqual(['L3', 'L5']);
  // Nothing hangs below its floor but a bowl's bottom under a counter.
  expect(r.below).toBe(0);
  // Real heights off the floor: a 36" counter (the uppers stand 84" over
  // a DW and the DRAWERS), the toilet's 28 1/2" tank, a 20" tub, the FULL HT
  // CAB, a 38" washer plus its 4" back, the laundry tub's 34" rim.
  expect(r.dish).toBeCloseTo(84, 1);
  expect(r.drawers).toBeCloseTo(84, 1);
  expect(r.toilet).toBeCloseTo(28.5, 1);
  expect(r.tub).toBeCloseTo(20, 1);
  expect(r.tall).toBeCloseTo(82.75, 1);
  // VANITY DRAWERS (jb, 1 Dec 2026): the vanity's 36" top and 3 1/2" splash.
  expect(r.vanityDrawers).toBeCloseTo(39.5, 1);
  expect(r.washer).toBeCloseTo(42, 1);
  expect(r.laundry).toBeCloseTo(34, 1);
  // The stall's and shower's glass, seen from both sides.
  expect(r.glass).toBeGreaterThan(6);
  // PRINT MODEL is the shell: no fixtures in it.
  expect(r.printedFixtures).toBe(0);
  expect(r.printedCount).toBe(0);
});

// A HOLOGRAM'S FIXTURES (jb, 3 Dec 2026: "on my north point, it isn't
// showing the toilets and cabinets in the holograms"): a building made of
// holograms shows each copy's cabinets, toilets and the rest, moved and
// turned with its walls, the same pieces as in the house itself.
test('a hologram\'s toilets and cabinets stand in 3D with it, moved and turned', async ({ page: p }) => {
  const v = await openViewer(p, 'plain');
  await p.setInputFiles('#file', allFixturesHouse());
  await p.waitForFunction(() => document.body.dataset.loaded);
  const r = await p.evaluate(() => {
    const M = window.DraftHouseMesh;
    const house = JSON.parse(JSON.stringify(DraftViewer.state.saved));
    const own = M.build(JSON.parse(JSON.stringify(house)));
    const ownFx = own.faces.filter(f => f.kind === 'fixture');
    const host = JSON.parse(JSON.stringify(house));
    host.walls = []; host.fenestrations = []; host.fixtures = []; host.roofs = []; host.floors = [];
    host.holograms = [
      { id: 'h1', name: 'SLID', x: 200, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: JSON.parse(JSON.stringify(house)) },
      { id: 'h2', name: 'TURNED', x: 0, z: 200, angleDeg: 90, pivotX: 0, pivotZ: 0, source: JSON.parse(JSON.stringify(house)) },
    ];
    const built = M.build(host);
    const of = id => built.faces.filter(f => f.kind === 'fixture' && f.hologram === id);
    const xs = list => list.flatMap(f => f.pts.map(q => q.x));
    const ys = list => list.flatMap(f => f.pts.map(q => q.y));
    return {
      own: ownFx.length, ownCount: own.counts.fixtures, count: built.counts.fixtures,
      slid: of('h1').length, turned: of('h2').length,
      ownX: Math.min(...xs(ownFx)), slidX: Math.min(...xs(of('h1'))),
      ownTop: Math.max(...ys(ownFx)), slidTop: Math.max(...ys(of('h1'))), turnedTop: Math.max(...ys(of('h2'))),
    };
  });
  expect(v.errors).toEqual([]);
  expect(r.own).toBeGreaterThan(100);
  // Every piece of the house is in each copy, and counted.
  expect(r.slid).toBe(r.own);
  // (Turned a quarter, a few cut edges round off into a split or two.)
  expect(Math.abs(r.turned - r.own)).toBeLessThan(r.own * 0.02);
  expect(r.count).toBe(r.ownCount * 2);
  // Slid 200 ft with its walls, at the same heights.
  expect(r.slidX).toBeCloseTo(r.ownX + 200, 1);
  expect(r.slidTop).toBeCloseTo(r.ownTop, 3);
  expect(r.turnedTop).toBeCloseTo(r.ownTop, 3);
});

// jb, 5 Dec 2026: "in 3D the cabinets and fixtures aren't showing". A
// basement kitchen is drawn on FOUNDATION (level 1), which is not one of the
// storeys: its fixtures were left out. They stand on the slab now, with the
// foundation's group, as the basement's tile floors do.
test('fixtures drawn on FOUNDATION stand on the basement slab in 3D', async ({ page: p }) => {
  const v = await openViewer(p, 'plain');
  await p.setInputFiles('#file', path.join(ROOT, 'proto', 'repro-jb-timber-eave-wall-3d.draft'));
  await p.waitForFunction(() => document.body.dataset.loaded);
  const r = await p.evaluate(() => {
    const s = DraftViewer.state;
    const slab = s.stack.foundation.slabTop;
    const fdnFx = s.faces.filter(f => f.kind === 'fixture' && f.group === 'fdn');
    const ys = fdnFx.flatMap(f => f.pts.map(q => q.y));
    return {
      onFdn: s.saved.fixtures.filter(f => f.levelId === 1).length,
      count: s.counts.fixtures, total: s.saved.fixtures.length,
      faces: fdnFx.length, low: Math.min(...ys) - slab, high: Math.max(...ys) - slab,
    };
  });
  expect(v.errors).toEqual([]);
  expect(r.onFdn).toBeGreaterThan(0);
  expect(r.count).toBe(r.total);
  expect(r.faces).toBeGreaterThan(0);
  expect(r.low).toBeGreaterThan(-0.01);
  expect(r.high).toBeLessThan(9);
});

// jb, 6 Dec 2026: "the zoom is a bit too far for this house ... for bigger
// buildings it might need to zoom out more". The drone backs off at most a
// number of house sizes, so the house stays in sight.
test('zooming out stops a set number of house sizes away, further for a bigger house', async ({ page }) => {
  await openViewer(page);
  await page.setInputFiles('#file', FIXTURE);
  await page.waitForFunction(() => !!DraftViewer.state.bounds);
  const out = async () => {
    await page.mouse.move(683, 400);
    for (let i = 0; i < 60; i += 1) await page.keyboard.press('-');
    return page.evaluate(() => {
      const b = DraftViewer.state.bounds;
      return { dist: DraftViewer.state.camera.dist, size: Math.hypot(b.hi.x - b.lo.x, b.hi.z - b.lo.z) };
    });
  };
  const a = await out();
  expect(a.dist).toBeLessThan(a.size * 14);
  expect(a.dist).toBeGreaterThan(a.size * 6);
  // a house twice the size reaches twice as far
  const r = await page.evaluate(() => {
    const C = DraftViewerCamera, b = DraftViewer.state.bounds;
    const cam = { ...DraftViewer.state.camera, fov: 40 };
    const one = C.reach(cam);
    C.setReach({ lo: { x: b.lo.x * 2, y: b.lo.y, z: b.lo.z * 2 }, hi: { x: b.hi.x * 2, y: b.hi.y, z: b.hi.z * 2 } });
    const two = C.reach(cam);
    C.setReach(b);
    return two / one;
  });
  expect(r).toBeGreaterThan(1.7);
});

// DRYWALL OFF THE FLOOR (jb, 6 Dec 2026: "leave 1/2" or 1" maybe gap to floor
// for drywall finish ... not need trim just paint the bottom wall plate black
// and do the flooring into that gap", then "can we do that drywall feature
// entire house?"). The ISLAND: its toe kick a plain rectangle under the
// cabinet, set back from its doors and tight to the pony wall; the pony wall
// drywall from 1/2" up, its plate in the kick colour under it.
test('drywall stops 1/2" off the floor over a plate in the kick colour; the island kick runs to its pony wall', async ({ page: p }) => {
  await openViewer(p, 'plain');
  const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
    levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
  const d = {
    version: 1, board: 'drafting', planTurn: 0, levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0,
    walls: [W('a', [0, 0], [24, 0]), W('b', [24, 0], [24, 18]), W('c', [24, 18], [0, 18]), W('d', [0, 18], [0, 0]), W('p', [18, 0], [18, 18])],
    fixtures: [{ id: 'isl', wallId: 'a', levelId: 3, view: 'plan', kind: 'island', layer: 'A-FIXT', offset: 9, width: 6, depth: 2, side: 1,
      standoff: 5.5, overhang: { front: 13.5 / 12, back: 1 / 12, left: 1 / 12, right: 1 / 12 }, kneeWall: true }],
    lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
    roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
  };
  await p.setInputFiles('#file', { name: 'island.draft', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) });
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  const r = await p.evaluate(() => {
    const s = DraftViewer.state, FG = window.DraftFixtureGeometry, K = window.DraftFixtures3D.COLOURS.kick;
    const same = (c, k) => c && c[0] === k[0] && c[1] === k[1] && c[2] === k[2];
    const g = FG.fixtureGeometry(s.saved.walls, s.saved.fixtures[0]);
    const floor = s.stack.floors.find(l => l.id === 3 || l.levelId === 3) || s.stack.floors[0];
    const y0 = floor.floorTop;
    const ys = f => f.pts.map(q => q.y), zs = f => f.pts.map(q => q.z);
    // The partition at x = 18: its faces in the plate colour, and the gyp above.
    const part = s.faces.filter(f => f.kind === 'wall' && f.pts.every(q => Math.abs(q.x - 18) < 0.3));
    const plate = part.filter(f => same(f.colour, K));
    const gyp = part.filter(f => !same(f.colour, K));
    // The island's kick and its plate, by depth off the counter wall.
    const kick = s.faces.filter(f => f.kind === 'fixture' && same(f.colour, K) && f.pts.every(q => q.x > 5.9 && q.x < 12.1));
    const low = kick.filter(f => Math.max(...ys(f)) <= y0 + 4 / 12 + 1e-6);
    return {
      y0, back: g.backOff, front: g.frontOff,
      plateTop: plate.length ? Math.max(...plate.flatMap(ys)) : null, plateLow: plate.length ? Math.min(...plate.flatMap(ys)) : null,
      gypLow: Math.min(...gyp.flatMap(ys)),
      kickZ: [Math.min(...low.flatMap(zs)), Math.max(...low.flatMap(zs))],
    };
  });
  expect(r.plateLow).toBeCloseTo(r.y0, 4);
  expect(r.plateTop).toBeCloseTo(r.y0 + 0.5 / 12, 4);
  expect(r.gypLow).toBeLessThanOrEqual(r.y0 + 0.5 / 12 + 1e-6);
  // The kick set back 3" from the doors (the island's back) and running on
  // through to the pony wall's plate, past the cabinet's far face.
  expect(r.kickZ[0]).toBeCloseTo(r.back + 3 / 12, 3);
  expect(r.kickZ[1]).toBeGreaterThan(r.front);
});

// ── EVERY WC IN WHITE 1 FT TILE (jb, 11 Dec 2026: "can we always place the
// 1ft white tile in all the WCs") ────────────────────────────────────────
// TIMBER with no TILE on its room tags, then with no room tags at all: each
// WC (a WC tag, or a toilet/tub in a room the walls close) still lays the
// white tile floor a hair over its storey's floor. A tag laying flooring of
// its own keeps its room: the saved file's three TILE tags, and nothing more.
test('every WC gets the white 1 ft tile floor without being told', async ({ page: p }) => {
  const { errors } = await openViewer(p, 'plain');
  const file = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-porch-end-out.draft'), 'utf8'));
  const look = async (name, saved) => {
    await p.evaluate(() => { delete document.body.dataset.loaded; });
    await p.setInputFiles('#file', { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(saved)) });
    await p.waitForFunction(() => document.body.dataset.loaded);
    return p.evaluate(() => {
      const s = DraftViewer.state;
      const tops = Object.fromEntries(s.stack.floors.map(l => [l.id, l.floorTop]));
      const tiles = s.faces.filter(f => f.kind === 'tileFloor');
      return {
        own: s.counts.tileFloors || 0, wc: s.counts.wcTileFloors || 0,
        groups: [...new Set(tiles.map(f => f.group))].sort(),
        lifts: tiles.map(f => f.pts[0].y - tops[f.group.slice(1)]),
        white: tiles.every(f => f.colour === tiles[0].colour && f.finish.pattern === 'floortile'),
      };
    });
  };
  const asSaved = await look('as-saved.draft', file);
  expect(asSaved.own).toBe(3);
  expect(asSaved.wc).toBe(0);
  const noTile = await look('no-tile.draft', { ...file, roomTags: file.roomTags.map(({ flooring, ...t }) => t) });
  expect(noTile.own).toBe(0);
  expect(noTile.wc).toBe(3);
  expect(noTile.groups).toEqual(['L3', 'L5']);
  expect(noTile.white).toBe(true);
  noTile.lifts.forEach(l => expect(l).toBeCloseTo(0.25 / 12, 5));
  const noTags = await look('no-tags.draft', { ...file, roomTags: [] });
  expect(noTags.wc).toBe(3);
  expect(errors).toEqual([]);
});
