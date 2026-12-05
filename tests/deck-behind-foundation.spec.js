// A DECK BEHIND THE HOUSE STAYS BEHIND ITS FOUNDATION (jb, 5 Dec 2026).
//
// jb, TIMBER E3 (the back): "can you see those 2 white squares in the
// foundation wall", after he changed the deck. The front porch deck is on the
// far side of the house. Every foundation is painted before the sorted faces,
// so once that deck sat lower than the house's siding its band (and the
// outlines of its pieces) came through the back foundation wall. And the pass
// that lays decks back down over the line passes (deck-hides-lines-behind)
// counted the concrete as an occluder only up to its own top, not the sill
// plate over it, so a strip of the far deck came through there too.
//
// Read headless, as paint order: at a spot on the back foundation, the last
// fill laid over it is not the far deck.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const H = require('../proto/harness-env.js');

const FILE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-eave-wall-3d.draft');

const paint = mutate => {
  const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  mutate(saved);
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, saved);
  // Bench E4 is jb's E3 on this file (planTurn 1): the back, with the two
  // W 30 X 30 basement windows, the front porch deck (floor-109) behind it.
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E4');
  return H.paintElevation(win, env, cut);
};
const inPoly = (u, e, poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.e > e) !== (b.e > e) && u < (b.u - a.u) * (e - a.e) / (b.e - a.e) + a.u) inside = !inside;
  }
  return inside;
};
const subpaths = pts => {
  const out = [];
  pts.forEach(p => {
    if (p.close) return;
    if (p.move || !out.length) out.push([]);
    out[out.length - 1].push(p);
  });
  return out.filter(poly => poly.length > 2);
};
// A clip is even-odd over its sub-paths (an outer box with holes cut in it,
// or a set of side-by-side cells): a spot is let through when an odd number
// of them hold it.
const covers = (fill, u, e) => {
  if (!inPoly(u, e, fill.pts)) return false;
  if (!fill.clip) return true;
  return subpaths(fill.clip).filter(poly => inPoly(u, e, poly)).length % 2 === 1;
};
const lastOver = (out, u, e) => out.modelFills.filter(f => covers(f, u, e)).sort((a, b) => b.seq - a.seq)[0] || null;
// The far deck's fills: boxes from u 6.47 to 19.48 at the deck's height.
const isFarDeck = (fill, top, bottom) => {
  const us = fill.pts.map(p => p.u), es = fill.pts.map(p => p.e);
  return Math.min(...us) > 6.4 && Math.max(...us) < 19.55
    && Math.abs(Math.max(...es) - top) < 0.03 && Math.abs(Math.min(...es) - bottom) < 0.03;
};

test('jb\'s TIMBER, front deck dropped 12": none of it shows on the back foundation wall', () => {
  const out = paint(s => { s.floors.find(f => f.id === 'floor-109').deckDropIn = 12; });
  const top = -1, bottom = top - 10 / 12;
  // NOT VACUOUS: the far deck is painted (in the sort, behind the house).
  expect(out.modelFills.some(f => isFarDeck(f, top + 0.02, bottom - 0.01) || isFarDeck(f, -0.98, -1.83)),
    'the far deck is painted at all').toBe(true);
  const found = out.modelFills.filter(f => f.pts.length === 4 && f.ink === '#e8e8ea'
    && Math.max(...f.pts.map(p => p.u)) - Math.min(...f.pts.map(p => p.u)) > 15);
  expect(found.length, 'the back foundation face is painted').toBeGreaterThan(0);
  // Across the concrete, at the jogs where the squares were, and in the
  // sill plate's strip over the concrete.
  [[7.0, -1.6], [7.5, -1.6], [12, -1.6], [18.48, -1.6], [19, -1.6], [12, -1.27]].forEach(([u, e]) => {
    const last = lastOver(out, u, e);
    expect(last, `something is painted at u ${u}, e ${e}`).not.toBeNull();
    expect(isFarDeck(last, -0.98, -1.83), `the far deck is not the last paint at u ${u}, e ${e}`).toBe(false);
  });
});

test('the near deck still laps over the back foundation in front of it', () => {
  const out = paint(s => { s.floors.find(f => f.id === 'floor-113').deckDropIn = 12; });
  // floor-113 runs u 0..6.5 in front of the back wall: dropped 12" it reaches
  // down over the concrete, and there it is the last paint.
  const last = lastOver(out, 3, -1.6);
  expect(last).not.toBeNull();
  const us = last.pts.map(p => p.u);
  expect(Math.min(...us)).toBeLessThan(0.1);
  expect(Math.max(...us)).toBeGreaterThan(6.4);
  expect(Math.max(...us)).toBeLessThan(6.6);
});
