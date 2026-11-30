// THE SECTION'S SOFFIT RIDES UP WITH A RAISED HEEL.
//
// jb, 30 Nov 2026, on S2 of his TIMBER-like house with the heel raised 12":
// "noticed problem on the section where the soffit is located on this raised
// heel the soffit should raise (only should be 5.5" down from top of eave
// fascia)", and "i think the 3D was good already". The 3D soffit hangs at the
// fascia board's foot; the section drew the overhang's underside at the plate
// a foot below it. Now the section's soffit sits at the fascia's foot across
// the overhang and meets the heel face at the wall, the plate line runs
// between the walls only, and the heel stands at the wall: the eave's OWN
// overhang (this roof has 6" eaves and bare gables, roof.overhang 0), not
// the roof's single figure, which had put the heel out at the fascia.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const SAVED = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-raised-heel-gable.draft'), 'utf8'));
const PX = 40, UMIN = -5, YTOP = 30;

async function segments(page, heelIn) {
  return page.evaluate(({ s, heelIn, PX, UMIN, YTOP }) => {
    s.roofs.forEach(r => { r.heelIn = heelIn; });
    window.DraftWallTypes.adoptFinishSettings(s);
    const env = window.DraftCutViewEnv.buildCutViewEnv(s, window.DraftDrawingFormat.levels(s.levels));
    const canvas = document.createElement('canvas'); canvas.width = 1600; canvas.height = 1400;
    const ctx = canvas.getContext('2d');
    const out = []; let at = null;
    const mv = ctx.moveTo.bind(ctx), ln = ctx.lineTo.bind(ctx);
    const toU = x => UMIN + x / PX, toE = y => YTOP - y / PX;
    ctx.moveTo = (x, y) => { at = { u: toU(x), e: toE(y) }; mv(x, y); };
    ctx.lineTo = (x, y) => {
      const b = { u: toU(x), e: toE(y) };
      if (at) out.push({ a: at, b, ink: String(ctx.strokeStyle) });
      at = b; ln(x, y);
    };
    window.DraftCutView.drawCutView(env, ctx, 1600, 1400, s.cuts[0],
      { frame: { pxPerFt: PX, x0: 0, y0: 0, uMin: UMIN, yTop: YTOP } });
    return out;
  }, { s: JSON.parse(JSON.stringify(SAVED)), heelIn, PX, UMIN, YTOP });
}

const level = (segs, e, lo, hi) => segs.filter(g => Math.abs(g.a.e - e) < 0.02 && Math.abs(g.b.e - e) < 0.02
  && Math.min(g.a.u, g.b.u) < lo + 0.02 && Math.max(g.a.u, g.b.u) > hi - 0.02);
const plumb = (segs, u, e0, e1) => segs.filter(g => Math.abs(g.a.u - u) < 0.03 && Math.abs(g.b.u - u) < 0.03
  && Math.min(g.a.e, g.b.e) < e0 + 0.02 && Math.max(g.a.e, g.b.e) > e1 - 0.02);

async function ready(page) {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
}

const PLATE = 17.4167;            // the bearing
const FASCIA = 5.5 / 12;
// The eaves: the roof's edge at u -0.5 and 20, the walls 6" in at 0 and 19.5.

test('raised 12": the soffit hangs 5 1/2" under the eave fascia top, from the board to the wall', async ({ page }) => {
  await ready(page);
  const segs = await segments(page, 12);
  const eaveTop = PLATE + FASCIA + 1;
  const soffit = eaveTop - FASCIA;
  expect(level(segs, soffit, -0.5, 0).length, 'left soffit').toBeGreaterThan(0);
  expect(level(segs, soffit, 19.5, 20).length, 'right soffit').toBeGreaterThan(0);
  // No line left under the overhang at the plate.
  expect(segs.filter(g => Math.abs(g.a.e - PLATE) < 0.02 && Math.abs(g.b.e - PLATE) < 0.02
    && Math.min(g.a.u, g.b.u) < -0.25 && Math.max(g.a.u, g.b.u) > -0.25 && !g.ink.includes("0.25)")).length).toBe(0);
  // The plate line runs wall to wall.
  expect(level(segs, PLATE, 0, 19.5).length, 'plate between the walls').toBeGreaterThan(0);
  // The heel stands at the wall face, up through the soffit.
  expect(plumb(segs, 0, PLATE, soffit).length, 'left heel at the wall').toBeGreaterThan(0);
  expect(plumb(segs, 19.5, PLATE, soffit).length, 'right heel at the wall').toBeGreaterThan(0);
});

test('not raised: the plate line still doubles as the soffit, out to the fascia', async ({ page }) => {
  await ready(page);
  const segs = await segments(page, 0);
  expect(level(segs, PLATE, -0.5, 20).length).toBeGreaterThan(0);
});
