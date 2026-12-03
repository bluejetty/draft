// THE LANDING'S EDGE IN 3D (jb, 3 Dec 2026): "the bottom flight -top- step
// that hits the landing looks like it has a backing but no nosing". A flat
// landing ends over the flight walking down off it as a floor does: a 1"
// nosing board flush with the landing's top, out over the top riser, and
// that riser stops up under it -- as the STAIR SECTION draws the landing's
// end (1 1/2" backing, 1/2" nosing).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-movie-2storey-garage.draft');

async function landingEdge(p, shape, extra) {
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  const saved = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  return p.evaluate(([s, shape, extra]) => {
    s.stairs.forEach(st => { if (st.levelId === 5) Object.assign(st, { shape, turn: 'right', auto: false }, extra); });
    const built = DraftViewer.loadDrawing(s, 'test');
    const of = kind => built.faces.filter(f => f.kind === kind && !f.hologram);
    const top = built.stack.floors.find(l => l.id === 5).floorTop;
    const maxY = f => Math.max(...f.pts.map(q => q.y));
    // Every landing's top under the 2ND FL: the top of each landing
    // block's upright sides.
    const minY = f => Math.min(...f.pts.map(q => q.y));
    const landTops = [...new Set(of('landing').filter(f => maxY(f) - minY(f) > 0.05)
      .map(f => maxY(f).toFixed(4)))].map(Number).filter(v => v < top - 0.1 && v > top - 9);
    return landTops.map(t => ({
      nosing: of('stair-head').filter(f => Math.abs(maxY(f) - t) < 1e-3).length,
      riserUnder: of('riser').filter(f => Math.abs(maxY(f) - (t - 1 / 12)) < 1e-3).length,
      // (The riser of the flight above stands ON the landing: its foot is at t.)
      riserThrough: of('riser').filter(f => Math.abs(maxY(f) - t) < 1e-3 && minY(f) < t - 0.05).length,
    }));
  }, [saved, shape, extra]);
}

const CASES = [
  ['L', {}, 1],
  ['U level landing', { midRisers: 0 }, 1],
  // A middle flight between the two landings: both landings' edges.
  ['U with a middle flight', { midRisers: 3 }, 2],
];
for (const [name, extra, landings] of CASES) {
  test(`${name}: each landing has a nosing over the flight below, its top riser tucked under it`, async ({ page }) => {
    const edges = await landingEdge(page, name[0], extra);
    expect(edges.length).toBe(landings);
    edges.forEach(e => {
      expect(e.nosing, 'a nosing board flush with the landing').toBeGreaterThan(0);
      expect(e.riserUnder, 'the top riser stops 1" down, under the nosing').toBeGreaterThan(0);
      expect(e.riserThrough, 'no riser up to the landing top').toBe(0);
    });
  });
}
