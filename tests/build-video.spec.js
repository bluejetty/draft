// MAKE VIDEO (jb, 5 Dec 2026): the build recording replayed in a frame on a
// store of its own, filmed, with the voice mixed in, for 1 bone. The film and
// the voice are stand-ins here (a headless browser cannot share a tab, and the
// real voice downloads from the internet); the replay itself is the real one.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const V = (x, z) => ({ x, y: 0, z });
const SQUARE = {
  version: 1, levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0,
  walls: [
    ['n', V(-10, -10), V(10, -10)], ['e', V(10, -10), V(10, 10)],
    ['s', V(10, 10), V(-10, 10)], ['w', V(-10, 10), V(-10, -10)],
  ].map(([id, start, end]) => ({ id, start, end, levelId: 3, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' })),
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [],
  groups: [], levelLocks: [], underlays: [], nextDrawingItemId: 20,
};
const screenOf = (page, x, z) => page.evaluate(({ x, z }) => {
  const r = canvas.getBoundingClientRect();
  const s = toS({ x, z });
  return [r.left + s.x, r.top + s.y];
}, { x, z });
const wallCount = page => page.evaluate(() => drawing.walls.length);
const balance = page => page.evaluate(() => window.DraftBoneWallet.read().balance);
const stubs = page => page.evaluate(() => {
  window.DraftBuildVideo.setCapture(async () => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 180;
    const g = c.getContext('2d');
    const tick = () => { g.fillStyle = `hsl(${Date.now() % 360},60%,50%)`; g.fillRect(0, 0, 320, 180); };
    tick(); setInterval(tick, 50);
    return c.captureStream(15);
  });
  window.__said = [];
  window.DraftBuildVideo.setVoice({
    prepare: async () => {},
    say: async text => { window.__said.push(text); return { audio: new Float32Array(1200).fill(0.01), sampling_rate: 24000 }; },
  });
});

async function drawAWall(page) {
  await h.openEditor(page, { drawing: SQUARE, webgl: false });
  await expect.poll(() => page.evaluate(() => window.DraftBuildRecorder.stats().recording), { timeout: 10000 }).toBe(true);
  await h.armWall(page);
  await page.mouse.click(...(await screenOf(page, -10, 0)));
  await page.mouse.move(...(await screenOf(page, 0, 0)));
  await page.mouse.click(...(await screenOf(page, 10, 0)));
  await page.keyboard.press('Escape');
  await expect.poll(() => wallCount(page)).toBeGreaterThan(4);
}

test('MAKE VIDEO replays the presses in a frame of its own, films them with the voice, and costs 1 bone', async ({ page }) => {
  test.setTimeout(90000);
  await drawAWall(page);
  const walls = await wallCount(page);
  const ends = await page.evaluate(() => drawing.walls.map(w => [w.start.x, w.start.z, w.end.x, w.end.z]
    .map(n => Math.round(Number(n) * 12) / 12)));
  await page.evaluate(() => localStorage.setItem('draft.notepad', 'MY OWN NOTES'));
  await stubs(page);
  const before = await balance(page);
  await page.locator('#file-save-as').click();
  await page.locator('[data-make-video]').click();
  await expect(page.locator('[data-build-video-card]')).toBeVisible();
  await expect(page.locator('[data-bv-source]')).toContainText('presses');
  await expect(page.locator('[data-bv-toll]')).toContainText('Costs 1 bone');
  await expect(page.locator('[data-bv-voice-note]'), 'the wait is said before it is chosen')
    .toContainText(/video itself runs about .* with the voice.*BUILT-IN VOICE also takes about .*WORDS ONLY starts right away/);
  await page.locator('[data-bv-go]').click();
  await expect.poll(() => page.evaluate(() => window.DraftBuildVideo.last()), { timeout: 60000 }).not.toBeNull();
  const last = await page.evaluate(() => window.DraftBuildVideo.last());
  expect(last.size, 'a film was made').toBeGreaterThan(0);
  expect(last.final.walls, 'the replay drew the same wall').toBe(walls);
  expect(last.walls, 'to the inch').toEqual(ends);
  const said = await page.evaluate(() => window.__said);
  // IN FULL SENTENCES (jb, 5 Dec 2026).
  expect(said).toEqual(expect.arrayContaining(['Here is how this house was drawn, in Rough Drafter.', 'That adds a wall.']));
  expect(said.some(l => /^(Now the wall tool|Press wall)\.$/.test(l)), `the WALL key is said by name: ${said.join(' | ')}`).toBe(true);
  expect(last.parts.map(p => p.name), 'one short build is one file, no part number')
    .toEqual([expect.stringMatching(/ BUILD VIDEO\.(mp4|webm)$/)]);
  expect(await balance(page), 'one bone').toBe(before - 1);
  expect(await wallCount(page), 'the drawing on screen is untouched').toBe(walls);
  expect(await page.evaluate(() => localStorage.getItem('draft.notepad'))).toBe('MY OWN NOTES');
  await expect(page.locator('#build-video-stage-wrap')).toHaveCount(0);
  await expect(page.locator('[data-build-video-card]'), 'the card comes back and says where it went').toBeVisible();
  await expect(page.locator('[data-bv-say]')).toContainText(/Done\. The video is saved as ".* BUILD VIDEO\.(mp4|webm)" in your Downloads folder/);
});

// jb, 5 Dec: "the drive through is popped up for most of it and i don't
// think the garage actually shows getting drawn". With BONE REVEAL on, DRAW
// GARAGE saves and goes to the BONEYARD to grow the bones, and the press was
// lost with the page, so the replay never ordered it and the board stood over
// everything after. The press is now kept as the page goes, the replay grows
// the bones in place, and a page that came back lands with the sign down.
test('a drive-thru garage order replays: DRAW GARAGE is kept across the BONEYARD trip, and what is drawn after it is drawn', async ({ page }) => {
  test.setTimeout(120000);
  const EMPTY = { ...SQUARE, walls: [] };
  await h.openEditor(page, { drawing: EMPTY, webgl: false, boneReveal: true });
  await expect.poll(() => page.evaluate(() => window.DraftBuildRecorder.stats().recording), { timeout: 10000 }).toBe(true);
  await h.openDriveThru(page);
  const entry = page.locator('[data-build-entry="detached-thickened"]');
  if (!(await entry.isVisible().catch(() => false))) await page.locator('[data-build-family="detachedGarage"]').click();
  await entry.click();
  await page.locator('#dt-banner-build').click();
  // The bones grow on the BONEYARD, which sends the drafter back here.
  await page.waitForURL(/BONEYARD/, { timeout: 15000 });
  await page.waitForURL(u => /\/MODEL\.html/.test(new URL(u).pathname), { timeout: 30000 });
  await expect.poll(() => page.evaluate(() => (typeof drawing !== 'undefined' && drawing ? drawing.walls.length : 0)),
    { timeout: 15000 }).toBe(4);
  await expect.poll(() => page.evaluate(() => window.DraftBuildRecorder.stats().recording), { timeout: 10000 }).toBe(true);
  const kept = await page.evaluate(async () => JSON.parse(await window.DraftBuildRecorder.exportText()).events);
  expect(kept.some(e => e.e === 'c' && e.el && e.el.l === 'DRAW GARAGE'), 'the press that left the page is kept').toBe(true);
  expect(kept.some(e => e.e === 'cp'), 'so no checkpoint has to stand in for it').toBe(false);
  // Back on the plan, a wall inside the garage.
  await h.pickModelLevel(page, 3);
  await h.armWall(page);
  await page.mouse.click(...(await screenOf(page, 4, 6)));
  await page.mouse.move(...(await screenOf(page, 8, 6)));
  await page.mouse.click(...(await screenOf(page, 14, 6)));
  await page.keyboard.press('Escape');
  await expect.poll(() => wallCount(page)).toBe(5);
  const ends = await page.evaluate(() => drawing.walls.map(w => [w.start.x, w.start.z, w.end.x, w.end.z]
    .map(n => Math.round(Number(n) * 12) / 12)));
  await stubs(page);
  await page.evaluate(() => window.DraftBuildVideo.open());
  await page.locator('[data-bv-go]').click();
  await expect.poll(() => page.evaluate(() => window.DraftBuildVideo.last()), { timeout: 90000 }).not.toBeNull();
  const last = await page.evaluate(() => window.DraftBuildVideo.last());
  expect(last.misses, 'every press landed where it was made').toEqual([]);
  expect(last.stoppedEarly, 'the replay ran to the end').toBe(false);
  expect(last.final.walls, `the garage and the wall after it; missed: ${JSON.stringify(last.misses)}`).toBe(5);
  expect(last.walls).toEqual(ends);
  const said = await page.evaluate(() => window.__said);
  expect(said.some(l => /^Press draw garage\.$/.test(l)), 'DRAW GARAGE is pressed and said').toBe(true);
});

// jb, 5 Dec: "too much zooming ... minimize the zooming around looking at
// stuff". The wheel and the drags that only panned are left out of the video,
// and the wall drawn after them still lands where it was drawn.
test('the zooming and panning are left out, and the presses after them still land', async ({ page }) => {
  test.setTimeout(90000);
  await h.openEditor(page, { drawing: SQUARE, webgl: false });
  await expect.poll(() => page.evaluate(() => window.DraftBuildRecorder.stats().recording), { timeout: 10000 }).toBe(true);
  const [cx, cy] = await screenOf(page, 0, 0);
  await page.mouse.move(cx, cy);
  for (let i = 0; i < 6; i += 1) { await page.mouse.wheel(0, i < 3 ? -200 : 120); await page.waitForTimeout(60); }
  // a middle-button drag only moves the view
  await page.mouse.move(cx + 40, cy + 40);
  await page.mouse.down({ button: 'middle' });
  for (let i = 1; i <= 8; i += 1) await page.mouse.move(cx + 40 + i * 12, cy + 40 + i * 6);
  await page.mouse.up({ button: 'middle' });
  await page.waitForTimeout(200);
  await h.armWall(page);
  await page.mouse.click(...(await screenOf(page, -10, 0)));
  await page.mouse.move(...(await screenOf(page, 0, 0)));
  await page.mouse.click(...(await screenOf(page, 10, 0)));
  await page.keyboard.press('Escape');
  await expect.poll(() => wallCount(page)).toBe(5);
  const ends = await page.evaluate(() => drawing.walls.map(w => [w.start.x, w.start.z, w.end.x, w.end.z]
    .map(n => Math.round(Number(n) * 12) / 12)));
  const { all, kept } = await page.evaluate(async () => {
    const events = JSON.parse(await window.DraftBuildRecorder.exportText()).events;
    const count = list => list.reduce((o, e) => { o[e.e] = (o[e.e] || 0) + 1; return o; }, {});
    return { all: count(events), kept: count(window.DraftBuildVideo.tidy(events)) };
  });
  expect(all.wh, 'the wheel was recorded').toBeGreaterThan(0);
  expect(kept.wh || 0, 'and is not replayed').toBe(0);
  expect(kept.v, 'fewer view changes').toBeLessThan(all.v);
  expect(kept.pd, 'the pan drag is gone, the two wall clicks and the WALL key stay').toBeLessThan(all.pd);
  await stubs(page);
  await page.evaluate(() => window.DraftBuildVideo.open());
  await page.locator('[data-bv-go]').click();
  await expect.poll(() => page.evaluate(() => window.DraftBuildVideo.last()), { timeout: 60000 }).not.toBeNull();
  const last = await page.evaluate(() => window.DraftBuildVideo.last());
  expect(last.misses).toEqual([]);
  expect(last.final.walls).toBe(5);
  expect(last.walls).toEqual(ends);
});

// PARTS OF UP TO FIVE MINUTES (jb, 5 Dec 2026), cut at a natural break.
test('a long build is cut into parts of up to 5 minutes, at a level or tool press', async ({ page }) => {
  await h.openEditor(page, { drawing: SQUARE, webgl: false });
  const out = await page.evaluate(() => {
    const V = window.DraftBuildVideo;
    const events = [{ e: 's', t: 0, q: '' }];
    // 600 button presses, each about a second and a half of film, a level
    // card every 50 presses.
    for (let i = 0; i < 600; i += 1) {
      const level = i % 50 === 49;
      const el = level ? { p: '#levels > .lv-card:nth-of-type(2)', h: '[data-level="3"]', l: 'MAIN FL' }
        : { p: '#keys > button:nth-of-type(1)', l: `KEY ${i}` };
      events.push({ e: 'pd', t: 400, el }, { e: 'pu', t: 40, el }, { e: 'c', t: 10, el });
    }
    const starts = V.partsOf(events, false);
    return { starts, at: starts.map(i => events[i] && events[i].el && events[i].el.l) };
  });
  expect(out.starts.length, 'more than one part').toBeGreaterThan(1);
  expect(out.starts[0]).toBe(0);
  expect(out.at.slice(1).every(l => l === 'MAIN FL'), `each part after the first starts on the level press: ${out.at}`).toBe(true);
});

// NEW PART ONLY (jb: "if they make a video and then keep changing a house
// they can extend the video with another section later on").
test('after a video, NEW PART ONLY films just what was done since, from the house as it stood, as PART 2', async ({ page }) => {
  test.setTimeout(120000);
  await drawAWall(page);
  await stubs(page);
  await page.evaluate(() => window.DraftBuildVideo.open());
  await expect(page.locator('[data-bv-what-row]'), 'no earlier video, so nothing to choose').toBeHidden();
  await page.locator('[data-bv-go]').click();
  await expect.poll(() => page.evaluate(() => window.DraftBuildVideo.last()), { timeout: 60000 }).not.toBeNull();
  const first = await page.evaluate(() => window.DraftBuildVideo.last());
  expect(first.final.walls).toBe(5);
  await page.locator('[data-bv-cancel]').click();
  // A second wall, after the video.
  await h.armWall(page);
  await page.mouse.click(...(await screenOf(page, -10, 5)));
  await page.mouse.click(...(await screenOf(page, 10, 5)));
  await page.keyboard.press('Escape');
  await expect.poll(() => wallCount(page)).toBe(6);
  const ends = await page.evaluate(() => drawing.walls.map(w => [w.start.x, w.start.z, w.end.x, w.end.z]
    .map(n => Math.round(Number(n) * 12) / 12)));
  await page.evaluate(() => { window.__said = []; });
  await page.evaluate(() => window.DraftBuildVideo.open());
  await expect(page.locator('[data-bv-what-row]')).toBeVisible();
  await expect(page.locator('[data-bv-source]')).toContainText('since your last video, as part 2');
  await page.locator('[data-bv-go]').click();
  await expect.poll(() => page.evaluate(() => window.DraftBuildVideo.last().parts[0].part), { timeout: 60000 }).toBe(2);
  const second = await page.evaluate(() => window.DraftBuildVideo.last());
  expect(second.parts.map(p => p.name)).toEqual([expect.stringMatching(/ BUILD VIDEO PART 2\.(mp4|webm)$/)]);
  expect(second.final.walls, 'it began on the house with the first wall in it').toBe(6);
  expect(second.walls).toEqual(ends);
  expect(second.misses).toEqual([]);
  const said = await page.evaluate(() => window.__said);
  expect(said).toContain('Part 2.');
  expect(said).not.toContain('Here is how this house was drawn, in Rough Drafter.');
  expect(said.filter(l => l === 'That adds a wall.').length, 'only the new wall is drawn').toBeGreaterThan(0);
  // Nothing new since this one, so the card offers the whole build again.
  await expect(page.locator('[data-bv-what-row]')).toBeHidden();
  await expect(page.locator('[data-bv-source]')).toContainText('the whole build');
});

test('at no bones MAKE VIDEO is refused and nothing is filmed', async ({ page }) => {
  await drawAWall(page);
  await stubs(page);
  await page.evaluate(() => localStorage.setItem('draft-bone-wallet',
    JSON.stringify({ balance: 0, lastDripAt: Date.now(), createdAt: Date.now() })));
  await page.evaluate(() => window.DraftBuildVideo.open());
  await expect(page.locator('[data-bv-toll]')).toContainText('costs 1 bone and you have 0');
  await page.locator('[data-bv-go]').click();
  await expect(page.locator('[data-bv-say]')).toContainText('Not enough bones');
  await expect(page.locator('#build-video-stage-wrap')).toHaveCount(0);
  expect(await page.evaluate(() => window.DraftBuildVideo.last())).toBeNull();
});

test('the words a step is said and shown in', async ({ page }) => {
  await h.openEditor(page, { drawing: SQUARE, webgl: false });
  const out = await page.evaluate(() => {
    const V = window.DraftBuildVideo;
    return {
      len: V.sayable("typed 32'-6\""),
      caps: V.sayable('SAVE AS ZIP'),
      change: V.changeWords({ walls: 4, doors: 0 }, { walls: 5, doors: 2 }),
      sentence: V.changeLine(['1 wall added', '2 doors added', '1 island added', '1 window removed']),
      press: V.pressLine({ e: 'c', el: { l: 'SAVE AS ZIP' } }),
      tick: V.pressLine({ e: 'ch', el: { l: 'T-SQUARE' }, v: true }),
      key: V.keyName('z', 2),
      brush: V.captionOf('DRAFTING BRUSH — press a thing to pick …',
        'DRAFTING BRUSH — press a thing to pick its properties up, then press another of the same kind to give them to it'),
      seat: V.captionOf('1 MAIN FL PLAN (WALLS)', 'tap to bring this plan center'),
      plain: V.captionOf('WALL', 'WALL'),
    };
  });
  expect(out.len).toBe('typed 32 feet 6 inches');
  expect(out.caps).toBe('save as zip');
  expect(out.change).toEqual(['1 wall added', '2 doors added']);
  expect(out.sentence).toBe('That adds a wall, 2 doors and an island. That removes a window.');
  expect(out.press).toBe('Press save as zip.');
  expect(out.tick).toBe('Turn t-square on.');
  expect(out.key).toBe('CTRL+Z');
  // jb, 10 Dec 2026: a key kept by its cut-short hover note read twice.
  expect(out.brush).toBe('DRAFTING BRUSH — press a thing to pick its properties up, then press another of the same kind to give them to it');
  expect(out.seat).toBe('1 MAIN FL PLAN (WALLS) — tap to bring this plan center');
  expect(out.plain).toBe('WALL');
});

test('the real voice runs in a worker, and a voice that cannot load says so and spends nothing', async ({ page, context }) => {
  test.setTimeout(60000);
  await context.route(/huggingface\.co|hf\.co|cdn\.jsdelivr\.net/, route => route.abort());
  await drawAWall(page);
  await page.evaluate(() => window.DraftBuildVideo.setCapture(async () => {
    const c = document.createElement('canvas'); c.getContext('2d').fillRect(0, 0, 9, 9); return c.captureStream(10);
  }));
  const before = await balance(page);
  await page.evaluate(() => window.DraftBuildVideo.open());
  await page.locator('[data-bv-go]').click();
  await expect(page.locator('[data-bv-say]')).toContainText('did not work on this computer', { timeout: 40000 });
  await expect(page.locator('[data-bv-say]')).toContainText('Nothing was spent');
  expect(await balance(page)).toBe(before);
  await expect(page.locator('#build-video-stage-wrap')).toHaveCount(0);
});

test('CANCEL while the voice is being made stops it, and nothing is spent', async ({ page }) => {
  await drawAWall(page);
  await page.evaluate(() => {
    window.DraftBuildVideo.setCapture(async () => { throw new Error('should not film'); });
    window.DraftBuildVideo.setVoice({
      prepare: async () => {},
      say: () => new Promise(r => setTimeout(() => r({ audio: new Float32Array(10), sampling_rate: 24000 }), 400)),
    });
  });
  const before = await balance(page);
  await page.evaluate(() => window.DraftBuildVideo.open());
  await page.locator('[data-bv-go]').click();
  await expect(page.locator('[data-bv-say]')).toContainText(/Making the voice… \d+ of \d+, about .* left/, { timeout: 10000 });
  await page.locator('[data-bv-cancel]').click();
  await expect(page.locator('[data-bv-say]')).toHaveText('Stopped. Nothing was spent.');
  await expect(page.locator('[data-build-video-card]')).toBeVisible();
  expect(await balance(page)).toBe(before);
});

// jb, 9 Dec 2026 (Brave on Linux): "one line took over 3 minutes". A line stuck
// on the graphics card starts again on the processor, and this browser keeps
// to the processor from then on.
test('a line stuck on the graphics card is made again on the processor, which is kept for next time', async ({ page }) => {
  await page.addInitScript(() => {
    window.__loads = [];
    window.Worker = class {
      constructor() { this.device = null; }
      postMessage(data) {
        if (data.type === 'load') {
          const device = data.device === 'auto' ? 'webgpu' : data.device;
          window.__loads.push(data.device);
          this.device = device;
          setTimeout(() => this.onmessage({ data: { type: 'loaded', device } }), 10);
        } else if (data.type === 'say' && this.device === 'wasm') {
          setTimeout(() => this.onmessage({ data: { type: 'said', id: data.id, audio: new Float32Array(1200), rate: 24000 } }), 10);
        } // on 'webgpu' the line never comes back
      }
      terminate() { this.dead = true; }
    };
  });
  await drawAWall(page);
  await page.evaluate(() => {
    localStorage.removeItem('draft-build-video-voice-device');
    window.DraftBuildVideo.setCardLimit(300);
    window.DraftBuildVideo.setCapture(async () => { throw new Error('stop at filming'); });
  });
  await page.evaluate(() => window.DraftBuildVideo.open());
  await page.locator('[data-bv-go]').click();
  await expect(page.locator('[data-bv-say]')).toContainText('Filming was not allowed', { timeout: 20000 });
  expect(await page.evaluate(() => window.__loads)).toEqual(['auto', 'wasm']);
  expect(await page.evaluate(() => localStorage.getItem('draft-build-video-voice-device'))).toBe('wasm');
});


// jb, 9 Dec 2026: "i tried to make a video with the GARAGE i drew, but it
// create a video of the duplex we made from txt file". A BUILD FROM TEXT that
// built a house starts a fresh recording after itself, so one still in a
// recording built nothing live; the replay read the pad as it is NOW and
// built the house written there. It is never played.
const HOUSE_TEXT = `ROUGH-DRAFTER HOUSE
NAME     SMITH BUNGALOW
TYPE     BUNGALOW
GARAGE   NONE
FRONT    E
OUTLINE  (outside face of wall, start at front right corner)
 1  S  40'-0"
 2  W  28'-0"
 3  N  40'-0"
 4  E  28'-0"

HEIGHTS
MAIN FL WALLS      9'-1 1/8"
FOUNDATION WALLS   8'-0"

ROOF
PITCH 6/12
OVERHANG 1'-6"
GABLE ON 2 4

DOORS
EXT 36" X 80"   WALL 1  AT 20'-0"

WINDOWS
48" X 48"  WALL 1  AT 8'-0"   SILL 3'-6"
36" X 48"  WALL 3  AT 12'-0"  SILL 3'-6"  DOUBLE
`;
test('a BUILD FROM TEXT press that built nothing is not played, even with a house on the pad now', async ({ page }) => {
  await h.openEditor(page, { drawing: { ...SQUARE, walls: [] }, webgl: false });
  await expect.poll(() => page.evaluate(() => window.DraftBuildRecorder.stats().recording), { timeout: 10000 }).toBe(true);
  const tab = page.locator('#notes-tab');
  if (await tab.getAttribute('aria-expanded') !== 'true') await tab.click();
  await page.locator('[data-pad-tab="notes"]').click();
  await page.evaluate(() => { document.querySelector('[data-notes-text]').value = 'NOT A HOUSE'; });
  await page.locator('[data-house-text-build]').click();
  await expect(page.locator('#strip-message')).toContainText('BUILD FROM TEXT');
  expect(await wallCount(page)).toBe(0);
  await expect.poll(async () => JSON.parse(await page.evaluate(() => window.DraftBuildRecorder.exportText()))
    .events.some(e => e.el && e.el.h === '[data-house-text-build]'), { timeout: 10000 }).toBe(true);
  // the pad as it is now: a whole house written on it
  await page.evaluate(text => {
    localStorage.setItem('draft.notepad', text);
    document.querySelector('[data-notes-text]').value = text;
  }, HOUSE_TEXT);
  await stubs(page);
  await page.evaluate(() => window.DraftBuildVideo.open());
  await page.locator('[data-bv-go]').click();
  await expect.poll(() => page.evaluate(() => window.DraftBuildVideo.last()), { timeout: 60000 }).not.toBeNull();
  const last = await page.evaluate(() => window.DraftBuildVideo.last());
  expect(last.final.walls).toBe(0);
});


// jb, 9 Dec 2026: "the garage didn't get built". A traced 1 STOREY + GARAGE
// replayed with an empty plan: the replay cut the two seconds the bone glows
// before the sign rises, so the sign rose late over the garage corners, and
// the Enter that put Gruff's garage lesson away was never recorded (the
// lesson takes it on the window before the recorder heard it).
const TRACE_BLANK = { version: 1, levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 }, { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }], activeLevelIdx: 3, walls: [],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [], levelAssemblies: { 3: { wallHeightFt: 109.125 / 12 } } };
async function drawType(page, family, entry) {
  await h.openDriveThru(page);
  await page.locator(`[data-build-family="${family}"]`).click();
  await page.locator(`[data-build-entry="${entry}"]`).click();
  await page.locator('#dt-banner-outline').click();
  await expect(page.locator('#drivethru')).toBeHidden();
  await h.dropSeededCorner(page);
}
async function trace(page, corners) {
  const { at } = await h.planFrame(page);
  for (const [x, z] of [...corners, corners[0]]) { await page.mouse.move(...at(x, z), { steps: 3 }); await page.mouse.click(...at(x, z)); await page.waitForTimeout(250); }
  await page.waitForTimeout(400);
  if (await page.locator('#garage-lesson').isVisible()) { await page.keyboard.press('Enter'); await expect(page.locator('#garage-lesson')).toBeHidden(); }
  await page.waitForTimeout(300);
  if (await page.locator('#corner-join').isVisible()) { await page.keyboard.press('Enter'); await expect(page.locator('#corner-join')).toBeHidden(); }
}
const HOUSE = [[-10, -8], [10, -8], [10, 8], [-10, 8]];
const GARAGE = [[-2, 8], [12, 8], [12, 24], [-2, 24]];
test('a traced house with its garage is built in the replay, as it was drawn', async ({ page }) => {
  test.setTimeout(120000);
  await h.openEditor(page, { drawing: TRACE_BLANK, url: '/MODEL.html', webgl: false });
  await expect.poll(() => page.evaluate(() => window.DraftBuildRecorder.stats().recording), { timeout: 10000 }).toBe(true);
  await drawType(page, 'bungalow', 'bungalow-garage');
  await trace(page, HOUSE);
  await trace(page, GARAGE);
  await expect.poll(() => page.evaluate(() => drawing.walls.length), { timeout: 10000 }).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  const live = await page.evaluate(() => drawing.walls.length);
  const recorded = JSON.parse(await page.evaluate(() => window.DraftBuildRecorder.exportText())).events;
  expect(recorded.some(e => e.e === 'kd' && e.k === 'Enter' && e.mo === 'garage-lesson'), 'the Enter on the lesson is kept').toBe(true);
  await stubs(page);
  await page.evaluate(() => window.DraftBuildVideo.open());
  await page.locator('[data-bv-go]').click();
  await expect.poll(() => page.evaluate(() => window.DraftBuildVideo.last()), { timeout: 90000 }).not.toBeNull();
  const last = await page.evaluate(() => window.DraftBuildVideo.last());
  expect(last.misses).toEqual([]);
  expect(last.final.walls).toBe(live);

  // A RECORDING MADE BEFORE THE FIX, with no Enter for the lesson: the
  // replay never puts the lesson up, so it is built all the same.
  const old = JSON.parse(await page.evaluate(() => window.DraftBuildRecorder.exportText()));
  const at = old.events.findIndex(e => e.e === 'kd' && e.mo === 'garage-lesson');
  const up = old.events.findIndex((e, i) => i > at && e.e === 'ku' && e.k === 'Enter');
  old.events = old.events.filter((_, i) => i !== at && i !== up);
  await page.evaluate(() => window.DraftBuildVideo.open());
  await page.locator('[data-bv-file]').setInputFiles({ name: 'OLD BUILD.rdrec', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(old)) });
  await page.evaluate(() => { window.__lastBefore = window.DraftBuildVideo.last(); });
  await page.locator('[data-bv-go]').click();
  await expect.poll(() => page.evaluate(() => window.DraftBuildVideo.last() !== window.__lastBefore && window.DraftBuildVideo.last().name), { timeout: 90000 }).toMatch(/OLD/);
  const again = await page.evaluate(() => window.DraftBuildVideo.last());
  expect(again.misses).toEqual([]);
  expect(again.final.walls).toBe(live);
});

// jb, 10 Dec 2026: "the make garage video ... it looks like the outline
// completes but then there is no garage created". On a turned plan the press
// that closes a traced detached garage builds it and fits the view to it
// while the button is still down; the hand's shake before the release
// recorded that new view inside the press, and the video left the press out
// as a pan. The corners all played, the closing press did not, and the next
// tool press wiped the open trace.
test('a detached garage traced on a turned plan is built in the replay, a shaky closing press and all', async ({ page }) => {
  test.setTimeout(120000);
  await h.openEditor(page, { drawing: { ...TRACE_BLANK, planTurn: 1 }, url: '/MODEL.html', webgl: false });
  await expect.poll(() => page.evaluate(() => window.DraftBuildRecorder.stats().recording), { timeout: 10000 }).toBe(true);
  await h.openDriveThru(page);
  await page.locator('[data-build-family="detachedGarage"]').click();
  await page.locator('[data-build-entry="detached-thickened"]').click();
  await page.locator('#dt-banner-outline').click();
  await expect(page.locator('#drivethru')).toBeHidden();
  const { at } = await h.planFrame(page);
  // jb's L: from the corner already on the bullseye, round and home again.
  let p = await page.evaluate(() => outlineCorners[0]);
  for (const [dx, dz] of [[0, -20], [-10, 0], [0, -28], [-22, 0], [0, 48], [32, 0]]) {
    p = { x: p.x + dx, z: p.z + dz };
    const [sx, sy] = at(p.x, p.z);
    await page.mouse.move(sx, sy, { steps: 3 });
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.move(sx + 2, sy + 1);
    await page.waitForTimeout(80);
    await page.mouse.move(sx + 3, sy + 2);
    await page.mouse.up();
    await page.waitForTimeout(250);
  }
  await expect.poll(() => page.evaluate(() => drawing.walls.length), { timeout: 10000 }).toBeGreaterThan(0);
  await page.waitForTimeout(800);
  const live = await page.evaluate(() => drawing.walls.length);
  const recorded = JSON.parse(await page.evaluate(() => window.DraftBuildRecorder.exportText())).events;
  const lastDown = recorded.map(e => e.e).lastIndexOf('pd');
  const lastUp = recorded.map(e => e.e).lastIndexOf('pu');
  expect(recorded.slice(lastDown, lastUp).some(e => e.e === 'v'), 'the view moved inside the closing press, as it did for jb').toBe(true);
  const kept = await page.evaluate(text => window.DraftBuildVideo.tidy(JSON.parse(text).events), JSON.stringify({ events: recorded }));
  expect(kept.filter(e => e.e === 'pd' && e.x != null && !e.el).length, 'all six corner presses are played').toBe(6);
  await stubs(page);
  await page.evaluate(() => window.DraftBuildVideo.open());
  await page.locator('[data-bv-go]').click();
  await expect.poll(() => page.evaluate(() => window.DraftBuildVideo.last()), { timeout: 90000 }).not.toBeNull();
  const last = await page.evaluate(() => window.DraftBuildVideo.last());
  expect(last.misses).toEqual([]);
  expect(last.final.walls, 'the garage is built in the video').toBe(live);
});

// A REAL PAN STILL GOES: a press dragged across the screen with the view
// following is left out, so the fix above did not let panning back in.
test('a drag that panned the plan is still left out of the video', async ({ page }) => {
  await h.openEditor(page, { drawing: SQUARE, webgl: false });
  const kept = await page.evaluate(() => {
    const v = (cx, cz) => ({ e: 'v', cx, cz, s: 10, w: 800, h: 600, t: 0 });
    return window.DraftBuildVideo.tidy([
      v(0, 0),
      { e: 'pd', x: 0, z: 0, n: 0, b: 1, t: 10 },
      { e: 'pm', x: 0, z: 0, b: 1, t: 50 }, v(-5, 0),
      { e: 'pm', x: 0, z: 0, b: 1, t: 50 }, v(-10, 0),
      { e: 'pu', x: 0, z: 0, n: 0, b: 0, t: 50 },
      { e: 'c', x: 0, z: 0, n: 0, b: 0, t: 0 },
      { e: 'kd', k: 'w', t: 300 },
    ]).map(e => e.e);
  });
  expect(kept).not.toContain('pd');
  expect(kept).not.toContain('c');
});

// jb, 11 Dec 2026, of a garage he traced square: "the garage video kindof
// works but the lines i drew were straight and they changes to angled
// lines". The T-SQUARE is this browser's setting, not the drawing's, and the
// replay frame read it from this browser as it stood when the video was
// made. He had started with the T-square off and pressed T to turn it on;
// by the time he made the video it was on, so the replay started on, his T
// press turned it OFF, and every line after it came out at the angle his
// hand happened to be at. The recording keeps the lights now (`li`), and
// the replay starts with them.
// HIS SITTING, as a spec: the T-square off when he began, the PROTRACTOR
// lit for good measure (it is the one light the page does not keep in its
// store), then the T-square turned on -- by T, or by a press on its chip --
// and a wall drawn well off square, which the T-square holds level. Returns
// the walls as drawn.
async function squareWithTheTSquareTurnedOn(page, by = 'key') {
  await h.openEditor(page, { drawing: SQUARE, webgl: false });
  // THE T-SQUARE OFF, the way his browser had it when he began.
  await page.evaluate(() => {
    const keep = JSON.parse(localStorage.getItem('draft-skin') || '{}');
    localStorage.setItem('draft-skin', JSON.stringify({ ...keep, tsquare: false }));
  });
  await page.reload();
  await expect(page.locator('#readout')).toContainText(/\S/, { timeout: 10000 });
  await expect(page.locator('[data-mode-tsquare]')).not.toHaveClass(/\blit\b/);
  await page.locator('[data-mode-protractor]').click();
  await expect(page.locator('[data-mode-protractor]')).toHaveClass(/\blit\b/);
  await expect.poll(() => page.evaluate(() => window.DraftBuildRecorder.stats().recording), { timeout: 10000 }).toBe(true);
  // A FRESH RECORDING from here, as NEW starts one.
  await page.evaluate(() => window.DraftBuildRecorder.begin(window.DraftVideoSource.drawingText(), 'new'));
  const startLights = await page.evaluate(async () => JSON.parse(await window.DraftBuildRecorder.exportText()).events[0].li);
  expect(startLights && startLights.tsquare, 'the recording kept the T-square as it was: off').toBe(false);
  expect(startLights.protractor, 'and the protractor as the PAGE had it, lit -- the store never knows that').toBe(true);
  // ON. Then a wall from the left side to a point well off square.
  await page.mouse.move(...(await screenOf(page, 0, 0)));
  if (by === 'key') await page.keyboard.press('t');
  else await page.locator('[data-mode-tsquare]').click();
  await expect(page.locator('[data-mode-tsquare]')).toHaveClass(/\blit\b/);
  await h.armWall(page);
  await page.mouse.click(...(await screenOf(page, -10, 0)));
  await page.mouse.move(...(await screenOf(page, 0, 2)));
  await page.mouse.click(...(await screenOf(page, 10, 4)));
  await page.keyboard.press('Escape');
  await expect.poll(() => wallCount(page)).toBe(5);
  const ends = await page.evaluate(() => drawing.walls.map(w => [w.start.x, w.start.z, w.end.x, w.end.z]
    .map(n => Math.round(Number(n) * 12) / 12)));
  expect(ends[4][1], 'drawn square: it starts on the line').toBe(ends[4][3]);
  // AND NOW THIS BROWSER HAS THE T-SQUARE ON, which is what the replay used
  // to start from.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('draft-skin')).tsquare)).toBe(true);
  return ends;
}
const makeTheVideo = async page => {
  await stubs(page);
  await page.evaluate(() => window.DraftBuildVideo.open());
  await page.locator('[data-bv-go]').click();
  await expect.poll(() => page.evaluate(() => window.DraftBuildVideo.last()), { timeout: 60000 }).not.toBeNull();
  return page.evaluate(() => window.DraftBuildVideo.last());
};

test('the replay starts with the T-square as he had it, so a T press turns it ON as it did for him, and the walls come out square', async ({ page }) => {
  test.setTimeout(90000);
  const ends = await squareWithTheTSquareTurnedOn(page);
  // THE T WAS KEPT AS THE KEY, and not also as the click on the chip the
  // key makes: played, the two were two toggles.
  const kept = await page.evaluate(async () => JSON.parse(await window.DraftBuildRecorder.exportText()).events
    .filter(e => (e.e === 'kd' && e.k === 't') || (e.e === 'c' && e.el && /strip-tsquare/.test(e.el.p))).map(e => e.e));
  expect(kept, 'the T press, once').toEqual(['kd']);
  const last = await makeTheVideo(page);
  expect(last.misses).toEqual([]);
  expect(last.final.walls).toBe(5);
  expect(last.walls[4], `the replay's wall is square, as he drew it: ${JSON.stringify(last.walls[4])}`).toEqual(ends[4]);
  expect(last.walls).toEqual(ends);
  // AND HIS LIGHTS ARE PUT BACK as they were when the video began.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('draft-skin')).tsquare)).toBe(true);
});

// HIS GARAGE ITSELF was recorded before any of this, with no lights kept.
// The same sitting, the T-square turned on at its chip, its recording put
// back the way the old recorder wrote it: the replay works out that he
// began with the T-square off, and the wall comes out square. (Before, the
// replay began with this browser's T-square -- on -- and his press on the
// chip turned it OFF.)
test('a recording made before the lights were kept replays square too: its start is worked out from its presses', async ({ page }) => {
  test.setTimeout(90000);
  const ends = await squareWithTheTSquareTurnedOn(page, 'chip');
  const adopted = await page.evaluate(async () => {
    const rec = JSON.parse(await window.DraftBuildRecorder.exportText());
    const events = rec.events.map(({ li, ...rest }) => rest);
    const ok = await window.DraftBuildRecorder.adopt(JSON.stringify({ ...rec, events }), window.DraftVideoSource.drawingText());
    const back = JSON.parse(await window.DraftBuildRecorder.exportText()).events;
    return { ok, presses: back.filter(e => e.e === 'c' && e.el && /strip-tsquare/.test(e.el.p)).length,
      kept: back.slice(0, -2).filter(e => e.li).length };
  });
  expect(adopted.ok).toBe(true);
  expect(adopted.presses, 'the press on the chip is in it').toBe(1);
  expect(adopted.kept, 'and no lights before the last session').toBe(0);
  const last = await makeTheVideo(page);
  expect(last.misses).toEqual([]);
  expect(last.walls[4], `the replay's wall is square, as he drew it: ${JSON.stringify(last.walls[4])}`).toEqual(ends[4]);
  expect(last.walls).toEqual(ends);
});

// THE RECORDINGS MADE BEFORE THE LIGHTS WERE KEPT -- his garage is one. Their
// start is worked back from where this browser's lights stand now: a light
// pressed an odd number of times started the other way.
test('a recording that kept no lights has its starting lights worked out from its own presses', async ({ page }) => {
  await h.openEditor(page, { drawing: SQUARE, webgl: false });
  const out = await page.evaluate(() => {
    const { lightsAt, planOf } = window.DraftBuildVideo;
    // A PRESS ON A CHIP, as a mouse makes one: down, up, click.
    const press = el => [{ e: 'pd', t: 10, el, b: 1 }, { e: 'pu', t: 10, el }, { e: 'c', t: 10, el }];
    const chip = id => press({ p: `#${id}`, l: id });
    const inner = id => press({ p: `#${id} > svg:nth-of-type(1)`, h: '[data-x]' });
    // The click a key made: no pointer behind it.
    const made = id => ({ e: 'c', t: 10, el: { p: `#${id}`, l: id } });
    const L = (list, at, now) => lightsAt(list.flat(), at, now);
    const key = (k, extra = {}) => ({ e: 'kd', t: 10, k, c: `Key${k.toUpperCase()}`, m: 0, ...extra });
    const s = { e: 's', t: 0, q: '' };
    const ON = { tsquare: true, protractor: false, foot: true, snap: true, track: true, step: 45 };
    return {
      // His garage: T pressed once, the T-square on now. He started OFF.
      oneT: L([s, key('t'), { e: 'pd', t: 10, x: 1, z: 2 }], 0, ON).tsquare,
      // The chip pressed on its drawing, not its edge, is the same press.
      chipInner: L([s, inner('strip-tsquare')], 0, ON).tsquare,
      // Twice: back where it started.
      twoT: L([s, key('t'), chip('strip-tsquare')], 0, ON).tsquare,
      // A T typed into a box is a letter, not the T-square.
      typedT: L([s, key('t', { el: { p: '#strip-length-box > input' } })], 0, ON).tsquare,
      // So is CTRL+T.
      ctrlT: L([s, key('t', { m: 2 })], 0, ON).tsquare,
      // The PROTRACTOR puts the T-square out without a T press; the page
      // keeps only the T-square's own press. ON now, after protractor then
      // T: the T press found it out and turned it on, whatever it began as
      // -- so the start is not knowable and is taken as now.
      protractorThenT: L([s, chip('strip-protractor'), key('t')], 0, ON).tsquare,
      // T then protractor: the page kept the T press's ON. He began OFF.
      tThenProtractor: L([s, key('t'), chip('strip-protractor')], 0, ON).tsquare,
      // The 1' FOOT, SNAP and the protractor's step, by how often each was pressed.
      foot: L([s, chip('strip-scale'), chip('strip-snap'), chip('strip-snap'), chip('strip-protractor-step')],
        0, ON),
      // And partway in: the lights as they stood at the press asked for.
      // FOOT pressed once and on now: it began off -- and at the mark,
      // after the press, it is on, with the T-square.
      footStart: L([s, key('t'), chip('strip-scale'), { e: 'mk', t: 10, d: '{}', n: 1 }], 0, ON),
      midway: L([s, key('t'), chip('strip-scale'), { e: 'mk', t: 10, d: '{}', n: 1 }], 5, ON),
      // A session that KEPT its lights is taken at its word, and pressed on
      // from there.
      keptS: L([{ ...s, li: { ...ON, tsquare: false } }], 0, ON).tsquare,
      keptThenT: L([{ ...s, li: { ...ON, tsquare: false } }, key('t'), { e: 'mk', t: 10, d: '{}', n: 1 }], 2, ON).tsquare,
      keptMk: L([s, key('t'), { e: 'mk', t: 10, d: '{}', n: 1, li: { ...ON, foot: false } }], 2, ON).foot,
      // HIS OWN RECORDING, made before the click a key makes was left out:
      // T, then the chip's click with no pointer down behind it. That is
      // one press, not two -- and the replay plays the key and not the click.
      keyAndItsClick: L([s, key('t'), made('strip-tsquare'), { e: 'ku', t: 10, k: 't' }], 0, ON).tsquare,
      keyAndItsClickPlayed: [...window.DraftBuildVideo.madeByKey([s, key('t'), made('strip-tsquare'),
        chip('strip-tsquare'), key('Enter'), made('save')].flat())],
      // And the replay's own list leaves it out: the T, the real click, ENTER's click.
      playedClicks: window.DraftBuildVideo.playable([s, key('t'), made('strip-tsquare'),
        chip('strip-tsquare'), key('Enter'), made('save'), { e: 'pd', t: 10, x: 0, z: 0, b: 1 }].flat())
        .filter(e => e.e === 'c').map(e => e.el.p),
      // The plan a video plays carries them.
      plan: planOf({ head: { start: '{}', why: 'new' }, events: [s, key('t'), { e: 'pd', t: 10, x: 1, z: 2, b: 1 }] }, 'whole', ON).li,
    };
  });
  expect(out.oneT, 'his garage: T pressed once and on now, so it began off').toBe(false);
  expect(out.chipInner).toBe(false);
  expect(out.twoT).toBe(true);
  expect(out.typedT, 'a T typed into a box is not the T-square').toBe(true);
  expect(out.ctrlT, 'nor is CTRL+T').toBe(true);
  expect(out.protractorThenT).toBe(true);
  expect(out.tThenProtractor).toBe(false);
  expect(out.foot).toEqual({ tsquare: true, protractor: false, foot: false, snap: true, track: true, step: 30 });
  expect(out.footStart, 'at the start: both off').toEqual({ tsquare: false, protractor: false, foot: false,
    snap: true, track: true, step: 45 });
  expect(out.midway, 'at the mark: both on').toEqual({ tsquare: true, protractor: false, foot: true,
    snap: true, track: true, step: 45 });
  expect(out.keptS).toBe(false);
  expect(out.keptThenT).toBe(true);
  expect(out.keptMk).toBe(false);
  expect(out.plan.tsquare, 'the whole build starts with the T-square off').toBe(false);
  expect(out.keyAndItsClick, 'T and the click it made are one press: he began off').toBe(false);
  expect(out.keyAndItsClickPlayed, 'only the click the T made is left out: not a real click, not an ENTER\'s').toEqual([2]);
  expect(out.playedClicks, 'the replay plays the real click and ENTER\'s, not the one the T made')
    .toEqual(['#strip-tsquare', '#save']);
});
