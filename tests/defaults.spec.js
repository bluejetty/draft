// The SHIPPING configuration, end to end (audit Q15).
//
// Most specs open the editor with a fat bone wallet and the two newest
// default-ON features OFF -- the bone reveal (#283) and stair suggestions
// (#260) -- because both move the view or place geometry under tests
// written before they existed. That is a reasonable accommodation and a real
// blind spot: most specs run a configuration no user has, so a feature that
// only misbehaves ALONGSIDE another one has nothing watching for it.
//
// This spec is that watch. It seeds no drawing, no settings and no wallet:
// three bones like a new browser, the reveal on, suggestions on, windows on,
// and one drafter's path straight through -- the DRIVE-THRU's BUNGALOW, the
// bone, SAVE, and out onto a LAYOUT sheet.
//
// No drawing seeded on purpose: a brand-new browser opens MODEL.html with
// nothing stored, and that first blank must still claim the edit lease or
// SAVE stays dead (found moving this spec off MODEL.dc.html, 28 Nov 2026).
//
// THE RULE THIS PINS: a new default-on feature ships with its place in this
// combination test. If it changes what the drafter sees on this path, it
// belongs here; if adding it here is awkward, that is the finding.

const { test, expect } = require('@playwright/test');
const h = require('./helpers');

test('the shipping defaults build a whole house, save it, and put it on a sheet', async ({ page }) => {
  // boneWallet false leaves the real 3-bone grant, and asking for BOTH
  // boneReveal and autoStairs skips the settings seed, so every model
  // setting sits at its shipped value.
  await h.openEditor(page, { url: '/MODEL.html', webgl: false,
    boneWallet: false, boneReveal: true, autoStairs: true, autoWindows: true });

  // ── the bone ───────────────────────────────────────────────────────────
  await h.openDriveThru(page);
  await page.locator('#dt-tiles [data-build-family="bungalow"]').click();
  await page.locator('#dt-tiles [data-build-entry="bungalow"]').click();
  await page.locator('#dt-bone').click();
  const beamAsk = page.locator('[data-beam-ask-yes]');
  // The span may ask about a beam; the shipped answer is yes.
  await beamAsk.first().click({ timeout: 3000 }).catch(() => {});

  // ── SAVE: the first house in a new browser can be kept ─────────────────
  await expect(page.locator('#save')).toBeEnabled({ timeout: 10000 });
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
  const saved = await h.savedDrawing(page);
  expect(saved.walls.length).toBeGreaterThan(0);
  expect(saved.roofs.length).toBeGreaterThan(0);
  // Suggestions at their shipped default: the stair and the windows came
  // with the house, nothing placed by hand.
  expect(saved.stairs.length).toBeGreaterThan(0);
  expect(saved.fenestrations.length).toBeGreaterThan(0);

  // ── out onto paper ─────────────────────────────────────────────────────
  // The same file, opened by LAYOUT: the house the model built is what the
  // sheet draws, the hand-off the audit once found a clobber in.
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1', null, { timeout: 15000 });
  await expect(page.locator('[data-layout-canvas]')).toBeVisible();
  const onPaper = await page.evaluate(async bucket => {
    const file = await window.SharedFileStore.loadSharedFile(bucket);
    return JSON.parse(await file.text());
  }, h.STORAGE_BUCKET);
  expect(onPaper.walls.length).toBe(saved.walls.length);
  expect(onPaper.roofs.length).toBe(saved.roofs.length);
  // And LAYOUT dealt the default sheet set (#168) on its own: plans first,
  // then E1+E2 on one sheet and E3+E4 on the next.
  const vps = onPaper.layout.viewports;
  const elev = id => vps.find(v => v.elevId === id);
  expect(vps[0].kind).toBe('plan');
  expect(elev('E1').sheet).toBe(elev('E2').sheet);
  expect(elev('E3').sheet).toBe(elev('E4').sheet);
  expect(elev('E3').sheet).toBe(elev('E1').sheet + 1);
  expect(onPaper.layout.auto).toBe(true);
});
