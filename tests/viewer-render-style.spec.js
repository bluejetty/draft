// RENDERING STYLE in the 3D viewer (jb, 5 Dec 2026: "on the 3D can we have
// a couple more options for RENDERING STYLE. first can we try like black
// lines, and then can we try 'freehand' illustrated lines").
// viewer/render-style.js; drawn by viewer/paint-canvas.js (and WebGL for
// BLACK LINES). FREEHAND always uses the plain painter.
const { test, expect } = require('@playwright/test');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-movie-2storey-garage.draft');

async function open(p, painter = 'plain') {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(() => { try { localStorage.removeItem('draft-viewer-style'); } catch (e) { /* none */ } });
  await p.goto(`/viewer/index.html?painter=${painter}`);
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => document.body.dataset.loaded && Number(document.body.dataset.frames) > 0);
  return errors;
}

const frame = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

// Counts of pixels on the plain canvas: near white, near black, coloured.
const tally = p => p.evaluate(() => {
  const c = document.getElementById('plain');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let white = 0, black = 0, colour = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    n += 1;
    if (r > 235 && g > 235 && b > 235) white += 1;
    else if (r < 60 && g < 60 && b < 60) black += 1;
    else if (Math.max(r, g, b) - Math.min(r, g, b) > 30) colour += 1;
  }
  return { white: white / n, black: black / n, colour: colour / n };
});

test('COLOUR is the default and BLACK LINES draws white faces with black lines', async ({ page: p }) => {
  const errors = await open(p);
  await expect(p.locator('[data-style="colour"]')).toHaveClass(/lit/);
  const before = await tally(p);
  await p.click('[data-style="lines"]');
  await frame(p);
  await expect(p.locator('[data-style="lines"]')).toHaveClass(/lit/);
  const after = await tally(p);
  expect(after.white).toBeGreaterThan(0.9);
  expect(after.black).toBeGreaterThan(0.002);
  expect(after.colour).toBeLessThan(before.colour / 5);
  // Remembered for the next visit.
  expect(await p.evaluate(() => localStorage.getItem('draft-viewer-style'))).toBe('lines');
  expect(errors).toEqual([]);
});

test('FREEHAND sketches on paper with the plain painter, the same lines every frame', async ({ page: p }) => {
  const errors = await open(p, 'auto');
  await p.click('[data-style="freehand"]');
  await frame(p);
  expect(await p.evaluate(() => document.body.dataset.painter)).toBe('plain');
  const grab = () => p.evaluate(() => document.getElementById('plain').toDataURL());
  const one = await grab();
  await p.evaluate(() => DraftViewer.redraw());
  await frame(p);
  expect(await grab()).toBe(one);   // the wobble is seeded, never jitters
  const t = await tally(p);
  expect(t.black).toBeGreaterThan(0.001);
  await p.click('[data-style="colour"]');
  await frame(p);
  expect(await p.evaluate(() => DraftViewer.LOOK.style)).toBe('colour');
  expect(errors).toEqual([]);
});

test('a hand-drawn line runs past its corners and stays near its true line', async ({ page: p }) => {
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  const r = await p.evaluate(() => {
    const RS = window.DraftRenderStyle;
    const s = RS.stroke('a|b', 300, 1, 0);
    let most = 0;
    for (let t = -s.o0; t <= 1 + s.o1; t += 0.01) most = Math.max(most, Math.abs(s.at(t)));
    return { o0: s.o0 * 300, o1: s.o1 * 300, most, same: RS.stroke('a|b', 300, 1, 0).at(0.3) === s.at(0.3) };
  });
  expect(r.o0).toBeGreaterThan(0.5);
  expect(r.o1).toBeGreaterThan(0.5);
  expect(r.most).toBeLessThan(6);
  expect(r.same).toBe(true);
});
