// THE CUSTOMER'S 3D VIEW IN ANY STYLE, A BORDER ROUND IT, AND THE LOGO ON A
// WHITE CARD IN BLUEPRINT INVERTED (jb, 6 Dec 2026: "when it goes the the
// BLUEPRINT INVERTED with blue background can the logo have a white square
// behind it and invert the text color to white for the areas too... also
// when i click on the 3D view to change it lets allow all the styles to
// change cartoon, rainy, realistic, artists etc (don't do the ext. finishes
// here)", then "maybe add a border to the 3D drawing too").
//
// viewer/realestate.js CHANGE SHEET 3D VIEW chips; viewer/realestate-sheet.js
// lookOf / border; sheet-styles.js logoCard; viewer.js picture(look).
const { test, expect } = require('@playwright/test');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timberhouse-5dec.draft');
const SHOTS = process.env.RPLAN_SHOTS || '';

async function viewer(p) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.setViewportSize({ width: 1400, height: 860 });
  await p.addInitScript(() => {
    try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; }
  });
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  return errors;
}
async function openPlan(p) {
  await p.evaluate(() => { delete document.body.dataset.loaded; });
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => document.body.dataset.loaded);
  await p.locator('#rplan-thumb, #rplan-open-btn').filter({ visible: true }).first().click();
  await p.waitForSelector('body[data-rplan="open"]', { timeout: 120000 });
  await p.waitForFunction(() => Number(document.body.dataset.rplanDrawn || 0) > 0);
}
const choices = p => p.evaluate(() => window.DraftViewerRealEstate.choices());
const partsOf = (p, kind) => p.evaluate(k => window.DraftViewerRealEstate.pages()[0].parts.items.filter(it => it.kind === k), kind);
async function at(p, xIn, yIn) {
  const r = await p.locator('#rplan-paper').boundingBox();
  const pg = await p.evaluate(() => { const pg = window.DraftViewerRealEstate.pages()[0]; return { w: pg.w, h: pg.h }; });
  return { x: r.x + xIn / pg.w * r.width, y: r.y + yIn / pg.h * r.height };
}
// The canvas over a box in paper inches: mean colour.
const meanIn = (p, b) => p.evaluate(b => {
  const c = document.getElementById('rplan-canvas');
  const pg = window.DraftViewerRealEstate.pages()[0];
  const x = Math.round(b.x / pg.w * c.width), y = Math.round(b.y / pg.h * c.height);
  const w = Math.max(1, Math.round(b.w / pg.w * c.width)), h = Math.max(1, Math.round(b.h / pg.h * c.height));
  const d = c.getContext('2d').getImageData(x, y, w, h).data;
  const m = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) { m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; }
  const n = d.length / 4;
  return m.map(v => Math.round(v / n));
}, b);
const settled = async p => {
  const n = await p.evaluate(() => Number(document.body.dataset.rplanDrawn || 0));
  await p.waitForFunction(was => Number(document.body.dataset.rplanDrawn || 0) > was, n, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(300);
};
const shot = async (p, name) => {
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name) });
};

test('BLUEPRINT INVERTED: logo on a white card, area words white; 3D view in any style with its own background, weather and border', async ({ page: p }) => {
  test.setTimeout(300000);
  const errors = await viewer(p);
  await openPlan(p);
  await p.locator('#rplan-edit').click();
  await p.locator('[data-sheet-style="blueprint-inverted"]').click();
  await p.waitForFunction(() => document.body.dataset.rplanStyle === 'blueprint-inverted');
  await settled(p);

  // THE LOGO'S WHITE CARD: just outside the picture, the paper is white,
  // not blue.
  const [logo] = await partsOf(p, 'logo');
  expect(logo).toBeTruthy();
  // The card reaches a little past the picture, which fills its box one
  // way or the other: one side or the top is white past the box.
  const outL = await meanIn(p, { x: logo.x - 0.035, y: logo.y + logo.h / 2 - 0.05, w: 0.02, h: 0.1 });
  const outT = await meanIn(p, { x: logo.x + logo.w / 2 - 0.05, y: logo.y - 0.035, w: 0.1, h: 0.02 });
  const white = c => c[0] > 200 && c[1] > 200 && c[2] > 200;
  await shot(p, '1-blueprint-inverted-logo-card.png');
  expect(white(outL) || white(outT)).toBe(true);
  // THE AREA WORDS: ink, white on the blue (brighter than the paper).
  const tags = [...await partsOf(p, 'areatag'), ...await partsOf(p, 'areas')];
  expect(tags.length).toBeGreaterThan(0);
  if (tags.length) {
    const t = tags[0];
    const lit = await p.evaluate(b => {
      const c = document.getElementById('rplan-canvas');
      const pg = window.DraftViewerRealEstate.pages()[0];
      const d = c.getContext('2d').getImageData(Math.round(b.x / pg.w * c.width), Math.round(b.y / pg.h * c.height),
        Math.round(b.w / pg.w * c.width), Math.round(b.h / pg.h * c.height)).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 200 && d[i + 2] > 200) n += 1;
      return n;
    }, t);
    expect(lit).toBeGreaterThan(20);
  }

  // THE 3D VIEW: its chips rest until it is picked.
  await expect(p.locator('#rplan-3d-styles button').first()).toBeDisabled();
  const [v] = await partsOf(p, 'view3d');
  const mid = await at(p, v.x + v.w / 2, v.y + v.h / 2);
  await p.mouse.click(mid.x, mid.y);
  await expect(p.locator('#rplan-3d-styles button').first()).toBeEnabled();
  const counts = await p.evaluate(() => ({ all: window.DraftRenderStyle.ORDER.length, artists: window.DraftRenderStyle.ARTISTS.length }));
  await expect(p.locator('#rplan-3d-styles button')).toHaveCount(counts.all - counts.artists);
  await expect(p.locator('#rplan-3d-artists button')).toHaveCount(counts.artists);
  await expect(p.locator('#rplan-3d-styles [data-rp-look="colour"]')).toHaveClass(/lit/);
  // CLAY (jb, 6 Dec 2026) is among the 3D view's own styles.
  await expect(p.locator('#rplan-3d-styles [data-rp-look="clay"]')).toHaveText('CLAY');
  // SANDCASTLE (jb, 6 Dec 2026) is among the 3D view's own styles.
  await expect(p.locator('#rplan-3d-styles [data-rp-look="sand"]')).toHaveText('SANDCASTLE');
  await expect(p.locator('#rplan-3d-bg [data-rp-bg="white"]')).toHaveClass(/lit/);

  const inside = { x: v.x + v.w * 0.05, y: v.y + v.h * 0.05, w: v.w * 0.2, h: v.h * 0.15 };
  const sky0 = await meanIn(p, inside);
  // CARTOON brings its own background (SCENE): the sky shows up top.
  await p.locator('[data-rp-look="cartoon"]').click();
  await settled(p);
  let c = await choices(p);
  expect(c.items[v.id].look).toEqual({ style: 'cartoon' });
  await expect(p.locator('#rplan-3d-bg [data-rp-bg="scene"]')).toHaveClass(/lit/);
  const sky1 = await meanIn(p, inside);
  expect(Math.abs(sky1[0] - sky0[0]) + Math.abs(sky1[2] - sky0[2])).toBeGreaterThan(20);
  await shot(p, '2-cartoon.png');
  // Back on WHITE by hand.
  await p.locator('[data-rp-bg="white"]').click();
  c = await choices(p);
  expect(c.items[v.id].look).toEqual({ style: 'cartoon', bg: 'white' });

  // REALISTIC: WEATHER shows; RAINY kept with the view.
  await expect(p.locator('#rplan-3d-weather')).toBeHidden();
  await p.locator('[data-rp-look="real"]').click();
  await expect(p.locator('#rplan-3d-weather')).toBeVisible();
  await p.locator('[data-rp-weather="rain"]').click();
  c = await choices(p);
  expect(c.items[v.id].look).toEqual({ style: 'real', weather: 'rain', bg: 'scene' });
  // The viewer's own weather is not changed by the sheet.
  expect(await p.evaluate(() => window.DraftBackdrop.weather())).toBe('sunny');
  await p.waitForTimeout(1500);
  await settled(p);
  await shot(p, '3-realistic-rainy.png');

  // AN ARTIST.
  await p.locator('[data-rp-look="mondrian"]').click();
  await settled(p);
  await expect(p.locator('#rplan-3d-artists [data-rp-look="mondrian"]')).toHaveClass(/lit/);
  await expect(p.locator('#rplan-3d-weather')).toBeHidden();
  await shot(p, '4-mondrian.png');

  // THE MINI TB: SQUARE by default, NONE takes it away, ROUNDED kept.
  await p.locator('[data-rp-look="colour"]').click();
  await p.locator('[data-rp-bg="white"]').click();
  await settled(p);
  await expect(p.locator('[data-rp-outline="square"]')).toHaveClass(/lit/);
  await p.locator('#rplan-edit-done').click();
  await settled(p);
  // The line runs along the picture's left edge (2/96" in).
  const line = { x: v.x - 0.5 / 96, y: v.y + v.h * 0.3, w: 2.5 / 96, h: v.h * 0.1 };
  const withLine = await meanIn(p, line);
  await p.locator('#rplan-edit').click();
  await p.mouse.click(mid.x, mid.y);
  await p.locator('[data-rp-outline="none"]').click();
  c = await choices(p);
  expect(c.items[v.id].outline).toBe('none');
  await p.locator('#rplan-edit-done').click();
  await settled(p);
  const noLine = await meanIn(p, line);
  // The line is ink: white on the blue, brighter than without it.
  expect(withLine[0] + withLine[1]).toBeGreaterThan(noLine[0] + noLine[1] + 10);
  await p.locator('#rplan-edit').click();
  await p.mouse.click(mid.x, mid.y);
  await p.locator('[data-rp-outline="round"]').click();
  c = await choices(p);
  expect(c.items[v.id].outline).toBe('round');

  // THE AREA TAG: moved like the logo, then OFF and ON.
  if (tags.length) {
    const t = tags[0];
    const tm = await at(p, t.x + t.w / 2, t.y + t.h / 2);
    await p.mouse.move(tm.x, tm.y);
    await p.mouse.down();
    await p.mouse.move(tm.x - 120, tm.y - 40, { steps: 5 });
    await p.mouse.up();
    c = await choices(p);
    expect(c.items[t.id].x).toBeLessThan(t.x);
    await settled(p);
    await shot(p, '5-area-tag-moved-round-outline.png');
    await p.locator('[data-rp-area="off"]').click();
    c = await choices(p);
    expect(c.items[t.id].off).toBe(true);
    await expect(p.locator('[data-rp-area="off"]')).toHaveClass(/lit/);
    await p.locator('[data-rp-area="on"]').click();
    c = await choices(p);
    expect(c.items[t.id].off).toBeUndefined();
  }

  // Kept: a new visit draws it the same.
  await p.reload();
  await p.waitForSelector('body[data-ready="1"]');
  await openPlan(p);
  c = await choices(p);
  expect(c.items[v.id].look).toEqual({ style: 'colour', bg: 'white' });
  expect(c.items[v.id].outline).toBe('round');
  expect(errors).toEqual([]);
});

test('a look from a file is checked: unknown styles, backgrounds and weathers are dropped', async ({ page: p }) => {
  await viewer(p);
  const out = await p.evaluate(() => window.DraftViewerSheet.cleanChoices({ items: {
    a: { look: { style: 'cartoon', bg: 'scene', weather: 'snow' }, outline: 'none', off: true },
    b: { look: { style: 'nope', bg: '<b>', weather: 'hail' } },
    c: { look: { style: 'hokusai' }, outline: 'wavy', off: 'yes' },
  } }));
  expect(out.items.a).toEqual({ look: { style: 'cartoon', bg: 'scene', weather: 'snow' }, outline: 'none', off: true });
  expect(out.items.b).toBeUndefined();
  expect(out.items.c).toEqual({ look: { style: 'hokusai' } });
});

// ANTIQUE DRAFT on the ANTIQUE sheet (jb, 6 Dec 2026): the 3D view starts
// TRANSPARENT, so the sheet's own aged paper shows round the house and under
// its ink; on another sheet it brings its ANTIQUE PAPER.
test('ANTIQUE DRAFT on the ANTIQUE sheet lets the sheet paper show through', async ({ page: p }) => {
  test.setTimeout(200000);
  const errors = await viewer(p);
  await openPlan(p);
  await p.locator('#rplan-edit').click();
  await p.locator('[data-sheet-style="antique"]').click();
  await p.waitForFunction(() => document.body.dataset.rplanStyle === 'antique');
  const [v] = await partsOf(p, 'view3d');
  const mid = await at(p, v.x + v.w / 2, v.y + v.h / 2);
  await p.mouse.click(mid.x, mid.y);
  const inside = { x: v.x + v.w * 0.05, y: v.y + v.h * 0.05, w: v.w * 0.2, h: v.h * 0.15 };
  const white = await meanIn(p, inside);   // COLOUR's white picture
  expect(Math.min(...white)).toBeGreaterThan(240);
  await p.locator('#rplan-3d-styles [data-rp-look="antique"]').click();
  await settled(p);
  await expect(p.locator('#rplan-3d-bg [data-rp-bg="transparent"]')).toHaveClass(/lit/);
  expect((await choices(p)).items[v.id].look).toEqual({ style: 'antique' });
  // The sheet's paper there now: warm, no longer white.
  const paper = await meanIn(p, inside);
  expect(paper[0] - paper[2]).toBeGreaterThan(20);
  expect(paper[2]).toBeLessThan(225);
  await shot(p, '9-antique-draft-on-antique.png');
  // On B/W paper it brings its own ANTIQUE PAPER.
  await p.locator('[data-sheet-style="bw"]').click();
  await settled(p);
  await expect(p.locator('#rplan-3d-bg [data-rp-bg="paper"]')).toHaveClass(/lit/);
  expect(errors).toEqual([]);
});
