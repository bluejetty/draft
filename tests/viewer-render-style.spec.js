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

// Picks a style: an artist's button is under ARTIST, so point at ARTIST
// first to open its list (jb, 6 Dec 2026).
async function pick(p, st) {
  const b = p.locator(`[data-style="${st}"]`);
  if (!(await b.isVisible())) await p.hover('#style-artist');
  await b.click();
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

// jb, 5 Dec 2026: "can we do different artist styles.. try vangough style
// and then monet style", "one that looks like a solid white 3d printed
// thing (no outlines) ... realistic like plastic", "how about a
// 'photorealistic' model".
const sky = p => p.evaluate(() => {
  const c = document.getElementById('plain');
  const d = c.getContext('2d').getImageData(0, 0, c.width, 20).data;   // the top rows: sky
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n += 1; }
  return { r: r / n, g: g / n, b: b / n };
});

test('VAN GOGH, MONET, WHITE MODEL and REALISTIC each paint the house, plain painter', async ({ page: p }) => {
  const errors = await open(p, 'auto');
  for (const st of ['vangogh', 'monet', 'model', 'real', 'cartoon']) {
    await pick(p, st);
    await p.evaluate(() => { DraftViewer.state.lastAsk = 0; DraftViewer.redraw(); });
    await frame(p);
    expect(await p.evaluate(() => document.body.dataset.painter)).toBe('plain');
    const t = await tally(p), s = await sky(p);
    if (st === 'vangogh') { expect(s.b).toBeGreaterThan(s.r + 40); }        // a blue swirling sky
    if (st === 'monet') { expect(t.black).toBeLessThan(0.002); }            // no ink lines
    if (st === 'model') { expect(t.colour).toBeLessThan(0.02); expect(t.black).toBeLessThan(0.001); }   // white plastic, no lines
    // CARTOON (jb, 6 Dec 2026): bright flat colours with black comic ink.
    if (st === 'cartoon') { expect(t.colour).toBeGreaterThan(0.1); expect(t.black).toBeGreaterThan(0.004); }
    if (st === 'real') { expect(t.colour).toBeGreaterThan(0.05); }   // the finishes' colours
  }
  expect(errors).toEqual([]);
});

// CLAY (jb, 6 Dec 2026: "can we make a 3D rendering style that looks like
// this one", a matte architect's study model; jb named it CLAY): matte
// off-white, crisp dark edges and a soft shadow on the ground. Unlike WHITE
// MODEL it has lines; unlike BLACK LINES its faces are shaded, not white.
test('CLAY draws a matte off-white model with dark edges and a ground shadow, plain painter', async ({ page: p }) => {
  const errors = await open(p, 'auto');
  await pick(p, 'clay');
  await frame(p);
  await expect(p.locator('[data-style="clay"]')).toHaveText('CLAY');
  expect(await p.evaluate(() => document.body.dataset.painter)).toBe('plain');
  expect(await p.evaluate(() => DraftViewer.LOOK.backdrop)).toBe('white');
  const t = await tally(p);
  expect(t.colour).toBeLessThan(0.02);      // no finish colours
  expect(t.black).toBeGreaterThan(0.002);   // the ink on every edge
  const mid = await p.evaluate(() => {      // shaded faces: greys, not paper white
    const c = document.getElementById('plain');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 120 && d[i] < 225 && Math.abs(d[i] - d[i + 2]) < 20) n += 1;
    return n / (d.length / 4);
  });
  expect(mid).toBeGreaterThan(0.03);
  // Its shadow: the same picture is darker with it than without.
  const mean = sh => p.evaluate(sh => {
    const V = DraftViewer, c = document.createElement('canvas');
    const P = DraftPaintCanvas.create(c);
    P.setFaces(V.state.shown);
    P.render(V.state.camera, { ...V.LOOK, style: 'clay', shadows: sh, backdrop: 'white', background: '#ffffff' }, { W: 400, H: 300 });
    const d = c.getContext('2d').getImageData(0, 0, 400, 300).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
    return s / (d.length / 4);
  }, sh);
  expect(await mean(true)).toBeLessThan((await mean(false)) - 1);
  expect(errors).toEqual([]);
});

// ANTIQUE DRAFT (jb, 6 Dec 2026: "for 3D can we do an ANTIQUE DRAFT ... the
// background can be PNG or the same as the paper in the ANTIQUE part or
// ability to turn on and off PNG version"): brown-black ink only, on the
// ANTIQUE sheet's aged paper, or on nothing (TRANSPARENT) for a PNG.
test('ANTIQUE DRAFT: brown ink only on ANTIQUE PAPER; TRANSPARENT leaves nothing but the ink', async ({ page: p }) => {
  const errors = await open(p, 'auto');
  await pick(p, 'antique');
  await frame(p);
  await expect(p.locator('[data-style="antique"]')).toHaveText('ANTIQUE DRAFT');
  expect(await p.evaluate(() => document.body.dataset.painter)).toBe('plain');
  expect(await p.evaluate(() => DraftViewer.LOOK.backdrop)).toBe('paper');
  await expect(p.locator('button[data-backdrop="paper"]')).toHaveClass(/lit/);
  // Every pixel is paper or ink: warm (red over blue), never a finish colour
  // or a grey. The ink is the ANTIQUE sheet's dark brown.
  const look = await p.evaluate(() => {
    const c = document.getElementById('plain');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let cool = 0, ink = 0, n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 2] > d[i] + 4) cool += 1;
      if (d[i] < 130 && d[i] > d[i + 2] + 15) ink += 1;
    }
    return { cool: cool / n, ink: ink / n };
  });
  expect(look.cool).toBeLessThan(0.001);
  expect(look.ink).toBeGreaterThan(0.004);
  // TRANSPARENT: the corners are empty, the house's ink is solid brown, and
  // the faces between the lines let what is under them through.
  const glass = await p.evaluate(() => {
    const V = DraftViewer, c = document.createElement('canvas');
    const P = DraftPaintCanvas.create(c);
    P.setFaces(V.state.shown);
    P.render(V.state.camera, { ...V.LOOK, style: 'antique', backdrop: 'transparent', background: '#ffffff' }, { W: 400, H: 300 });
    const d = c.getContext('2d').getImageData(0, 0, 400, 300).data;
    let clear = 0, solid = 0, part = 0;
    for (let i = 3; i < d.length; i += 4) { if (d[i] === 0) clear += 1; else if (d[i] > 200) solid += 1; else part += 1; }
    const n = d.length / 4;
    return { corner: d[3], clear: clear / n, solid: solid / n, part: part / n };
  });
  expect(glass.corner).toBe(0);
  expect(glass.clear).toBeGreaterThan(0.5);
  expect(glass.solid).toBeGreaterThan(0.003);
  expect(glass.part).toBeGreaterThan(0.003);   // hatching and laps, see-through between
  // The TRANSPARENT button turns any style's background off, and is remembered.
  await p.click('button[data-backdrop="transparent"]');
  await frame(p);
  expect(await p.evaluate(() => {
    const c = document.getElementById('plain');
    return c.getContext('2d').getImageData(1, 1, 1, 1).data[3];
  })).toBe(0);
  expect(await p.evaluate(() => localStorage.getItem('draft-viewer-backdrop:antique'))).toBe('transparent');
  await pick(p, 'colour');
  await p.click('button[data-backdrop="transparent"]');
  await frame(p);
  expect(await p.evaluate(() => {
    const c = document.getElementById('plain');
    return c.getContext('2d').getImageData(1, 1, 1, 1).data[3];
  })).toBe(0);
  expect(errors).toEqual([]);
});

// SANDCASTLE (jb, 6 Dec 2026: "can we make one SANDCASTLE that looks like
// a sandcastle on the beech - we won't have windows it will just be sand",
// "give it a sand shore water background"): the house all sand, the
// windows carved in (no glass), a blue sky and sea behind.
test('SANDCASTLE: the house all in sand, no glass, on a beach with sea and sky', async ({ page: p }) => {
  const errors = await open(p, 'auto');
  await pick(p, 'sand');
  await frame(p);
  await expect(p.locator('[data-style="sand"]')).toHaveText('SANDCASTLE');
  expect(await p.evaluate(() => document.body.dataset.painter)).toBe('plain');
  const s = await sky(p);
  expect(s.b).toBeGreaterThan(s.r + 20);   // a blue sky (with clouds)
  const t = await p.evaluate(() => {
    const c = document.getElementById('plain');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sand = 0, sea = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      n += 1;
      if (r > g && g > b && r - b > 40) sand += 1;
      if (b > r + 60 && g > r + 30) sea += 1;
    }
    return { sand: sand / n, sea: sea / n };
  });
  expect(t.sand).toBeGreaterThan(0.3);
  expect(t.sea).toBeGreaterThan(0.02);
  // No glass: the window faces alone, drawn over the beach, are solid
  // sand (warm), never a see-through blue.
  const win = await p.evaluate(() => {
    const V = DraftViewer, shot = faces => {
      const c = document.createElement('canvas'), P = DraftPaintCanvas.create(c);
      P.setFaces(faces);
      P.render(V.state.camera, { ...V.LOOK, style: 'sand' }, { W: 300, H: 200 });
      return c.getContext('2d').getImageData(0, 0, 300, 200).data;
    };
    const glass = V.state.shown.filter(f => f.kind === 'glass');
    const a = shot(glass), b = shot([]);
    let warm = 0, blue = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 2] - b[i + 2]) < 30) continue;
      if (a[i] > a[i + 2] + 20) warm += 1; else blue += 1;
    }
    return { glass: glass.length, warm, blue };
  });
  expect(win.glass).toBeGreaterThan(0);
  expect(win.warm).toBeGreaterThan(win.blue * 5);
  expect(errors).toEqual([]);
});

test('REALISTIC casts the sun\'s shadows: the same picture is darker with them than without', async ({ page: p }) => {
  await open(p);
  const mean = shadows => p.evaluate(sh => {
    const V = DraftViewer, c = document.createElement('canvas');
    const P = DraftPaintCanvas.create(c);
    P.setFaces(V.state.shown);
    P.render(V.state.camera, { ...V.LOOK, style: 'real', shadows: sh, backdrop: 'white', background: '#ffffff' }, { W: 400, H: 300 });
    const d = c.getContext('2d').getImageData(0, 0, 400, 300).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
    return s / (d.length / 4);
  }, shadows);
  const withShadows = await mean(true), without = await mean(false);
  expect(withShadows).toBeLessThan(without - 2);
});

test('a brush style draws without the brush while the house turns, and paints when it stops', async ({ page: p }) => {
  await open(p);
  await pick(p, 'vangogh');
  const r = await p.evaluate(async () => {
    const V = DraftViewer;
    const wait = ms => new Promise(res => setTimeout(res, ms));
    const grab = () => document.getElementById('plain').toDataURL();
    V.state.lastAsk = performance.now();   // as if a turn is under way
    V.redraw();
    await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
    const quick = grab();
    await wait(700);
    return { changed: grab() !== quick };
  });
  expect(r.changed).toBe(true);
});

// BACKGROUND (jb, 6 Dec 2026): "green bottom and blue sky and clouds above
// (maybe some trees) and then a black one, and then maybe a slate grey and
// the light grey and then white", "make the white default background".
test('BACKGROUND: COLOUR starts on SCENE (sky above, grass below), WHITE is white, BLACK is black', async ({ page: p }) => {
  const errors = await open(p);
  const corners = () => p.evaluate(() => {
    const c = document.getElementById('plain'), x = c.getContext('2d');
    const at = (px, py) => Array.from(x.getImageData(px, py, 1, 1).data.slice(0, 3));
    return { top: at(2, 2), bottom: at(2, c.height - 3) };
  });
  // jb, 6 Dec 2026: "can we make Cartoon, Realistic, Color and Artist -
  // Hopper to have the SCENE BG by default".
  await expect(p.locator('button[data-backdrop="scene"]')).toHaveClass(/lit/);
  await frame(p);
  const sc = await corners();
  expect(sc.top[2]).toBeGreaterThan(sc.top[0] + 30);       // blue sky
  expect(sc.bottom[1]).toBeGreaterThan(sc.bottom[0] + 20);  // green grass
  expect(sc.bottom[1]).toBeGreaterThan(sc.bottom[2] + 20);
  await p.click('button[data-backdrop="white"]');
  await frame(p);
  expect((await corners()).top).toEqual([255, 255, 255]);
  await p.click('button[data-backdrop="black"]');
  await frame(p);
  expect((await corners()).top).toEqual([0, 0, 0]);
  expect(await p.evaluate(() => localStorage.getItem('draft-viewer-backdrop:colour'))).toBe('black');
  expect(errors).toEqual([]);
});

// jb, 6 Dec 2026: "for the one with the trees and grass can we not show
// anything under the 'site' surface, and don't allow the user to rotate
// under for that one ? but leave the others to rotate all around".
// jb, 6 Dec 2026, later: the window well "has the green in it should
// show the hole with the gravel", and with the floors cut off the basement
// read as grass: what is down in the house's hole is seen, and a see-through
// skirt round the ground's edge (a mask) hides the rest below grade.
test('SCENE hides below grade behind the grass and a see-through skirt and stops the turn a foot over the grass; the others turn under', async ({ page: p }) => {
  const errors = await open(p);
  await p.click('button[data-backdrop="scene"]');
  await frame(p);
  const below = await p.evaluate(() => {
    const V = DraftViewer, g = V.state.dirt.top;
    const masks = V.state.shown.filter(f => f.mask);
    return { dirt: V.state.shown.filter(f => f.kind === 'dirt').length,
      basement: V.state.shown.filter(f => !f.mask && f.kind === 'slab' && f.pts.every(q => q.y < g - 1)).length,
      masks: masks.length, maskDeep: Math.min(...masks.flatMap(f => f.pts.map(q => q.y))),
      lowest: Math.min(...V.state.shown.filter(f => !f.mask).flatMap(f => f.pts.map(q => q.y))),
      maskExported: V.state.exportable.filter(f => f.mask).length,
      exported: V.state.exportable.filter(f => f.kind === 'dirt').length };
  });
  expect(below.dirt).toBe(0);
  expect(below.basement).toBeGreaterThan(0);   // the basement floor, seen from above when cut open
  expect(below.masks).toBeGreaterThan(3);      // the skirt all round the ground's edge
  expect(below.maskDeep).toBeLessThan(below.lowest);   // down past the bottom of everything
  expect(below.maskExported).toBe(0);
  expect(below.exported).toBeGreaterThan(0);   // EXPORT still writes the whole house
  // A PLAN cut stops at the grass in SCENE, so it never opens a gap round the walls.
  const cut = await p.evaluate(async () => {
    document.querySelector('[data-cut="y"]').click();
    const r = document.getElementById('cut-at'); r.value = 10; r.dispatchEvent(new Event('input'));
    await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
    const V = DraftViewer, g = V.state.dirt.top;
    const out = { grass: V.state.shown.filter(f => f.kind === 'ground').length,
      foundationToGrade: V.state.shown.some(f => f.kind === 'foundation' && f.pts.some(q => q.y > g - 0.1)) };
    document.querySelector('[data-cut="off"]').click();
    return out;
  });
  expect(cut.grass).toBeGreaterThan(0);
  expect(cut.foundationToGrade).toBe(true);
  const turnUnder = () => p.evaluate(async () => {
    const V = DraftViewer;
    V.state.camera = { ...V.state.camera, pitch: -60 };
    V.redraw();
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { pitch: V.state.camera.pitch, eye: DraftViewerCamera.eyeOf(V.state.camera).y, grade: V.state.dirt.top };
  });
  const s = await turnUnder();
  expect(s.eye).toBeGreaterThan(s.grade + 0.9);
  await p.click('button[data-backdrop="white"]');
  const w = await turnUnder();
  expect(w.pitch).toBe(-60);
  expect(await p.evaluate(() => DraftViewer.state.shown.some(f => f.kind === 'dirt'))).toBe(true);
  expect(errors).toEqual([]);
});

// ARTIST (jb, 6 Dec 2026: "put a rendering style as 'ARTIST' and then when
// they scroll over they can pick Van Gough, Monet... lets get some other
// distinctive artist styles in there"): one entry, its painters under it.
test('ARTIST opens on hover or a tap and holds the painters, each its own picture', async ({ page: p }) => {
  const errors = await open(p, 'auto');
  const menu = p.locator('#artist-menu');
  await expect(menu).toBeHidden();
  await expect(p.locator('#style-group > [data-style="vangogh"]')).toHaveCount(0);
  // A tap (no hover, as on an iPad) opens and closes it.
  await p.mouse.move(5, 5);
  await p.evaluate(() => document.getElementById('style-artist').click());
  await expect(menu).toBeVisible();
  await p.evaluate(() => document.getElementById('style-artist').click());
  await expect(menu).toBeHidden();
  const ids = await p.evaluate(() => [...document.querySelectorAll('#artist-menu [data-style]')].map(b => b.dataset.style));
  expect(ids).toEqual(['vangogh', 'monet', 'thomson', 'seurat', 'mondrian', 'hokusai', 'hopper', 'lichtenstein', 'escher', 'picasso', 'dali', 'gibli']);
  const seen = new Map();
  for (const st of ids) {
    await pick(p, st);
    await p.evaluate(() => { DraftViewer.state.lastAsk = 0; DraftViewer.redraw(); });
    await frame(p);
    expect(await p.evaluate(() => document.body.dataset.painter)).toBe('plain');
    await expect(p.locator('#style-artist')).toHaveClass(/lit/);
    const label = await p.evaluate(s => DraftRenderStyle.STYLES[s].label, st);
    await expect(p.locator('#artist-pick')).toHaveText(label);
    const t = await tally(p);
    if (st === 'mondrian') expect(t.black).toBeGreaterThan(0.004);           // heavy black rules
    if (st === 'escher') expect(t.colour).toBeLessThan(0.01);                // black and white
    if (st === 'lichtenstein') expect(t.colour).toBeGreaterThan(0.05);       // primaries and dots
    seen.set(st, await p.evaluate(() => document.getElementById('plain').toDataURL()));
  }
  expect(new Set(seen.values()).size).toBe(ids.length);
  // Back to a plain style: ARTIST goes dark again.
  await pick(p, 'colour');
  await expect(p.locator('#style-artist')).not.toHaveClass(/lit/);
  await expect(p.locator('#artist-pick')).toHaveText('');
  expect(errors).toEqual([]);
});

// jb, 6 Dec 2026: "for the WHITE MODEL can the default background be
// 'Slate'", and SCENE for Cartoon, Realistic, Color and Hopper. A background
// picked by hand stays with its style.
test('each style starts on its own BACKGROUND, and keeps one picked by hand', async ({ page: p }) => {
  const errors = await open(p);
  const lit = () => p.evaluate(() => DraftViewer.LOOK.backdrop);
  const go = async st => { await pick(p, st); await frame(p); return lit(); };
  expect(await go('model')).toBe('slate');
  expect(await go('cartoon')).toBe('scene');
  expect(await go('real')).toBe('scene');
  expect(await go('lines')).toBe('white');
  expect(await go('freehand')).toBe('lightgrey');
  expect(await go('model')).toBe('slate');
  await p.click('button[data-backdrop="lightgrey"]');
  expect(await go('colour')).toBe('scene');
  expect(await go('model')).toBe('lightgrey');
  expect(errors).toEqual([]);
});

// jb, 6 Dec 2026: "can you make Tom Thomson, Vangough, Monet ... get the
// 'scene' type look with the ground and horizon but with the artistic style
// for that background".
test('the ARTIST painters paint the SCENE (no dirt, grass below); MONDRIAN keeps his flat ground', async ({ page: p }) => {
  const errors = await open(p);
  const look = () => p.evaluate(() => {
    const V = DraftViewer, c = document.getElementById('plain');
    const d = c.getContext('2d').getImageData(2, c.height - 3, 1, 1).data;
    return { dirt: V.state.shown.filter(f => f.kind === 'dirt').length, bottom: [d[0], d[1], d[2]],
      off: document.querySelector('button[data-backdrop="white"]').disabled };
  });
  for (const st of ['vangogh', 'monet', 'thomson', 'seurat', 'hokusai', 'hopper', 'lichtenstein']) {
    await pick(p, st);
    await p.evaluate(() => { DraftViewer.state.lastAsk = 0; DraftViewer.redraw(); });
    await frame(p);
    const l = await look();
    expect(l.dirt).toBe(0);
    expect(l.off).toBe(true);                                   // BACKGROUND rests
    expect(l.bottom[1]).toBeGreaterThan(l.bottom[2] + 10);      // a green ground of some kind
  }
  await pick(p, 'mondrian');
  await frame(p);
  expect((await look()).dirt).toBeGreaterThan(0);
  await pick(p, 'colour');
  expect(await p.evaluate(() => document.querySelector('button[data-backdrop="white"]').disabled)).toBe(false);
  expect(errors).toEqual([]);
});

// jb, 6 Dec 2026 (TIMBER, ARTIST HOPPER): "hopper appears to show extra
// 'shadow lines' on the floor lines", "just on the back i saw it in the
// sunlight". A storey's floor runs out to the wall's outer face, and in a
// low raking sun its edge cast streaks along the floor line: floors no
// longer cast sun shadows (the walls round them do).
test('HOPPER: the sunlit back wall has no shadow streaks along the floor lines', async ({ page: p }) => {
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', path.join(__dirname, '..', 'proto', 'repro-jb-timberhouse-5dec.draft'));
  await p.waitForFunction(() => document.body.dataset.loaded && Number(document.body.dataset.frames) > 0);
  const differ = await p.evaluate(() => {
    const V = DraftViewer;
    const cam = { ...V.state.camera, yaw: 130, pitch: 12, dist: V.state.camera.dist * 0.45 };
    const shot = shadows => {
      const c = document.createElement('canvas'), P = DraftPaintCanvas.create(c);
      P.setFaces(V.state.shown);
      P.render(cam, { ...V.LOOK, style: 'hopper', shadows }, { W: 960, H: 768 });
      return c.getContext('2d').getImageData(0, 380, 300, 160).data;
    };
    const a = shot(true), b = shot(false);
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n += 1;
    return n / (a.length / 4);
  });
  expect(differ).toBeLessThan(0.01);
});

// jb, 6 Dec 2026: PICASSO ("a really messed up 'deconstructed house'") sees
// the house from more than one side; DALI melts it.
test('PICASSO borrows shards from turned views; DALI runs the house down past its foot', async ({ page: p }) => {
  const errors = await open(p);
  const r = await p.evaluate(() => {
    const V = DraftViewer;
    const shot = look => {
      const c = document.createElement('canvas'), P = DraftPaintCanvas.create(c);
      P.setFaces(V.state.shown);
      P.render(V.state.camera, { ...V.LOOK, ...look }, { W: 480, H: 360 });
      return c.toDataURL();
    };
    return { pic: shot({ style: 'picasso' }), picQuick: shot({ style: 'picasso', quick: true }), dali: shot({ style: 'dali' }), hop: shot({ style: 'hopper' }) };
  });
  expect(r.pic).not.toBe(r.picQuick);   // painted only once the house is still
  expect(r.dali).not.toBe(r.hop);
  expect(errors).toEqual([]);
});

// jb, 6 Dec 2026: "for REALISTIC can we do REAL looking Trees sky clouds
// etc and grass and also change the site rectangle from green to 'photoreal
// grass'". The pictures live in viewer/real/; only REALISTIC uses them.
test('REALISTIC paints the photo sky, tree line and lawn; COLOUR keeps the drawn SCENE', async ({ page: p }) => {
  const errors = await open(p);
  await pick(p, 'real');
  await p.waitForFunction(() => DraftBackdrop.photoReady());
  const r = await p.evaluate(() => {
    const V = DraftViewer;
    const shot = look => {
      const c = document.createElement('canvas'), P = DraftPaintCanvas.create(c);
      P.setFaces(V.state.shown);
      P.render(V.state.camera, { ...V.LOOK, backdrop: 'scene', ...look }, { W: 480, H: 360 });
      return c.toDataURL();
    };
    return { real: shot({ style: 'real' }), plain: shot({ style: 'real', shadows: false }), colour: shot({ style: 'colour' }) };
  });
  expect(r.real).not.toBe(r.plain);   // the house still shades the lawn
  const sampled = await p.evaluate(async urls => {
    const out = {};
    for (const [k, u] of Object.entries(urls)) {
      const img = new Image(); img.src = u; await img.decode();
      const c = document.createElement('canvas'); c.width = 480; c.height = 360;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 340, 480, 20).data;   // a band of lawn at the foot
      let n = 0, s = 0, s2 = 0;
      for (let i = 0; i < d.length; i += 4) { s += d[i + 1]; s2 += d[i + 1] * d[i + 1]; n += 1; }
      out[k] = Math.sqrt(s2 / n - (s / n) ** 2);   // how much the green varies
    }
    return out;
  }, { real: r.real, colour: r.colour });
  // A photo lawn is grainy; the drawn one is smooth with sparse flecks.
  expect(sampled.real).toBeGreaterThan(sampled.colour);
  expect(errors).toEqual([]);
});

// jb, 7 Dec 2026: "move the back row of trees down a bit there is a blue
// line shining through" -- the hazed lawn under the far tree strip showed
// as a pale blue line. The strip's foot now sinks into the lawn, solid, so
// straight above the lawn's top row is tree, not sky. And the trees round
// the lot ("a couple clumps ... some double and singles", at three depths)
// are seeded: the same picture every time.
test('REALISTIC: no sky-blue line under the far tree strip; the lot\'s trees stand still', async ({ page: p }) => {
  const errors = await open(p);
  await pick(p, 'real');
  await p.waitForFunction(() => DraftBackdrop.photoReady());
  const r = await p.evaluate(() => {
    const V = DraftViewer, W = 640, H = 400;
    const shot = () => {
      const c = document.createElement('canvas'), P = DraftPaintCanvas.create(c);
      P.setFaces(V.state.shown);
      P.render({ ...V.state.camera, pitch: 10 }, { ...V.LOOK, backdrop: 'scene', style: 'real', shadows: false }, { W, H });
      return c;
    };
    const a = shot(), b = shot();
    const d = a.getContext('2d').getImageData(0, 0, W, H).data;
    const px = (x, y) => [d[(y * W + x) * 4], d[(y * W + x) * 4 + 1], d[(y * W + x) * 4 + 2]];
    const grass = ([r, g, bl]) => g > r + 20 && g > bl + 20;
    let cols = 0, blue = 0;
    for (let x = 0; x < W; x += 4) {
      // the lawn's top: the first of six grass rows in a row, from the top
      let y0 = -1;
      for (let y = Math.round(H * 0.15); y < H - 6 && y0 < 0; y += 1) {
        let ok = true;
        for (let k = 0; k < 6 && ok; k += 1) ok = grass(px(x, y + k));
        if (ok) y0 = y;
      }
      if (y0 < 8) continue;
      // under the strip's trees (not where the strip has an open gap of sky)
      const sky = ([r1, g1, b1]) => b1 > g1 + 4 && b1 > r1 + 20;
      if (sky(px(x, y0 - 7))) continue;
      cols += 1;
      if (sky(px(x, y0 - 1)) || sky(px(x, y0 - 2))) blue += 1;
    }
    return { cols, blue, same: a.toDataURL() === b.toDataURL() };
  });
  expect(r.cols).toBeGreaterThan(60);
  expect(r.blue / r.cols).toBeLessThan(0.05);
  expect(r.same).toBe(true);
  expect(errors).toEqual([]);
});

// jb, 6 Dec 2026: "maybe in the REALISTIC model they can change the grass",
// then "RAINY / FRESH SNOW" as weathers inside REALISTIC.
test('REALISTIC shows GRASS and WEATHER; each choice changes the picture and is remembered', async ({ page: p }) => {
  const errors = await open(p);
  await expect(p.locator('#grass-group')).toBeHidden();
  await pick(p, 'real');
  await p.waitForFunction(() => DraftBackdrop.photoReady());
  await expect(p.locator('#grass-group button')).toHaveCount(6);
  await expect(p.locator('#weather-group button')).toHaveText(['SUNNY', 'RAINY', 'FRESH SNOW']);
  const shot = () => p.evaluate(() => {
    const V = DraftViewer, c = document.createElement('canvas'), P = DraftPaintCanvas.create(c);
    P.setFaces(V.state.shown);
    P.render(V.state.camera, { ...V.LOOK }, { W: 320, H: 240 });
    const d = c.getContext('2d').getImageData(0, 0, 320, 240).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4;
    return { url: c.toDataURL(), r: r / n, g: g / n, b: b / n };
  });
  const summer = await shot();
  await p.click('button[data-grass="4"]');
  await p.waitForFunction(() => DraftBackdrop.grass() === '4' && DraftBackdrop.photoReady());
  const dry = await shot();
  expect(dry.url).not.toBe(summer.url);
  await p.click('button[data-weather="snow"]');
  await p.waitForFunction(() => DraftBackdrop.weatherShown() === 'snow');
  const snow = await shot();
  expect(snow.r + snow.g + snow.b).toBeGreaterThan(dry.r + dry.g + dry.b + 60);   // white all over
  await p.click('button[data-weather="rain"]');
  await p.waitForFunction(() => DraftBackdrop.weatherShown() === 'rain');
  const rain = await shot();
  expect(rain.r + rain.g + rain.b).toBeLessThan(dry.r + dry.g + dry.b);   // grey and dim
  expect(await p.evaluate(() => [localStorage.getItem('draft-viewer-grass'), localStorage.getItem('draft-viewer-weather')])).toEqual(['4', 'rain']);
  await pick(p, 'colour');
  await expect(p.locator('#weather-group')).toBeHidden();
  expect(errors).toEqual([]);
});

// jb, 6 Dec 2026: lightning in RAINY "not that often and use a different
// each time ... different locations and distances", and thunder, "sound
// toggled ON".
test('RAINY: a lightning flash lights the picture, each strike its own bolt; SOUND starts ON and is remembered', async ({ page: p }) => {
  const errors = await open(p);
  await pick(p, 'real');
  await p.click('button[data-weather="rain"]');
  await p.waitForFunction(() => DraftBackdrop.weatherShown() === 'rain');
  await expect(p.locator('#sound')).toBeVisible();
  await expect(p.locator('#sound')).toHaveText('SOUND ON');
  const r = await p.evaluate(() => {
    const V = DraftViewer;
    const shot = flash => {
      const c = document.createElement('canvas'), P = DraftPaintCanvas.create(c);
      P.setFaces(V.state.shown);
      P.render(V.state.camera, { ...V.LOOK, flash }, { W: 320, H: 240 });
      return c.toDataURL();
    };
    return { dark: shot(null), a: shot({ seed: 5, near: 0.9, at: 0.2 }), b: shot({ seed: 6, near: 0.2, at: 0.8 }) };
  });
  expect(r.a).not.toBe(r.dark);
  expect(r.a).not.toBe(r.b);
  // thunder plays without an error once the page has been clicked
  await p.mouse.click(5, 5);
  await p.evaluate(() => { DraftViewer.state.thunder(0.8); DraftViewer.state.thunder(0.1); });
  await p.click('#sound');
  await expect(p.locator('#sound')).toHaveText('SOUND OFF');
  expect(await p.evaluate(() => localStorage.getItem('draft-viewer-sound'))).toBe('off');
  await p.click('button[data-weather="sunny"]');
  await expect(p.locator('#sound')).toBeHidden();
  expect(errors).toEqual([]);
});

// GIBLI (jb, 12 Dec 2026: a "STUDIO GIBLI style" 3D look, named GIBLI, under
// ARTIST): jb's ChatGPT paintings in viewer/gibli/ -- sky, hills strip,
// meadow, trees, paper -- once loaded, replace the drawn stand-in; the
// meadow is grainier than the drawn one, and the same picture every time.
test('GIBLI paints jb\'s sky, hills and meadow, the same every frame', async ({ page: p }) => {
  const errors = await open(p);
  await pick(p, 'gibli');
  await expect(p.locator('#artist-pick')).toHaveText('GIBLI');
  await p.waitForFunction(() => DraftBackdrop.gibliReady());
  const r = await p.evaluate(() => {
    const V = DraftViewer;
    const shot = look => {
      const c = document.createElement('canvas'), P = DraftPaintCanvas.create(c);
      P.setFaces(V.state.shown);
      P.render(V.state.camera, { ...V.LOOK, ...look }, { W: 480, H: 360 });
      const x = c.getContext('2d'), d = x.getImageData(0, 340, 480, 20).data;
      let n = 0, s = 0, s2 = 0;
      for (let i = 0; i < d.length; i += 4) { s += d[i + 1]; s2 += d[i + 1] * d[i + 1]; n += 1; }
      return { url: c.toDataURL(), grain: Math.sqrt(s2 / n - (s / n) ** 2), top: [...x.getImageData(240, 4, 1, 1).data] };
    };
    return { a: shot({ style: 'gibli' }), b: shot({ style: 'gibli' }), colour: shot({ style: 'colour', backdrop: 'scene' }) };
  });
  expect(r.a.url).toBe(r.b.url);
  expect(r.a.grain).toBeGreaterThan(r.colour.grain);
  expect(r.a.top[2]).toBeGreaterThan(r.a.top[0]);   // sky up top
  expect(errors).toEqual([]);
});
