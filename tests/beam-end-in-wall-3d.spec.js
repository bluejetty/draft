// jb, 5 Dec 2026, TIMBER in ROUGH 3D: "the beam shouldn't stick out and show
// on the ext/ wall". The MAIN FL LAYOUT's ENG'D LVL BEAM (FLUSH) is drawn to
// the right part's front wall line (x -38.5, the framing's outside face). Its
// box ran on half its 4 1/2" width past the drawn end, out through the siding
// as a tan block beside the deck. A beam end that lands in a wall now stops
// 1/2" inside that wall's far face; a free end still runs on half its width.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-eave-wall-3d.draft');

async function beamSpan(page, saved) {
  return page.evaluate(text => {
    const faces = window.DraftHouseMesh.build(JSON.parse(text)).faces.filter(f => f.kind === 'beam');
    const xs = faces.flatMap(f => f.pts.map(p => p.x));
    return { n: faces.length, lo: Math.min(...xs), hi: Math.max(...xs) };
  }, JSON.stringify(saved));
}

test('jb\'s TIMBER: the floor beam drawn to the outside wall stops inside it, not out through the siding', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=webgl');
  await page.waitForSelector('body[data-ready="1"]');
  const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const got = await beamSpan(page, saved);
  expect(got.n).toBeGreaterThan(0);
  // The wall's outside framing face is x -38.5 (siding beyond it, to -x).
  expect(got.lo).toBeGreaterThan(-38.5);
  expect(got.lo).toBeCloseTo(-38.5 + 0.5 / 12, 3);
});

test('a beam end in the open still runs on half its width past the drawn point', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=webgl');
  await page.waitForSelector('body[data-ready="1"]');
  const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  // Pull the outside end 3 ft in off the wall, into the open floor.
  saved.beams[0].end = { ...saved.beams[0].end, x: -35.5 };
  const got = await beamSpan(page, saved);
  expect(got.lo).toBeCloseTo(-35.5 - 2.25 / 12, 3);
});
