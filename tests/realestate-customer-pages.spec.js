// THE CUSTOMER ADDS PAGES AND REAL-ESTATE DRAWINGS (jb, 7 Dec 2026: "we
// should allow a user to add pages and add only the drawing set up for the
// REAL ESTATE plans (not the other construction plans)"; "4 should be
// good"; customers delete only their own pages; "let them do multiple 3D
// views on a page or on multiples pages too").
//
// viewer/realestate.js CHANGE SHEET: PAGES (+ PAGE / DELETE PAGE), + ADD TO
// THIS PAGE (the drawings the file carries: page items and page 1's spares
// from REALESTATEPLAN.html's bake), REMOVE PICKED.
const { test, expect } = require('@playwright/test');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timberhouse-5dec.draft');
const SHOTS = process.env.RPLAN_SHOTS || '';

async function openPlan(p) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.setViewportSize({ width: 1400, height: 860 });
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.evaluate(() => { delete document.body.dataset.loaded; localStorage.clear(); });
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => document.body.dataset.loaded);
  await p.locator('#rplan-thumb, #rplan-open-btn').filter({ visible: true }).first().click();
  await p.waitForSelector('body[data-rplan="open"]', { timeout: 120000 });
  await p.waitForFunction(() => Number(document.body.dataset.rplanDrawn || 0) > 0);
  return errors;
}
const choices = p => p.evaluate(() => window.DraftViewerRealEstate.choices());
const pageCount = p => p.evaluate(() => window.DraftViewerRealEstate.pages().length);
const settled = async p => {
  const n = await p.evaluate(() => Number(document.body.dataset.rplanDrawn || 0));
  await p.waitForFunction(was => Number(document.body.dataset.rplanDrawn || 0) > was, n, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(300);
};
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name) }); };
// Dark pixels on the whole sheet canvas.
const ink = p => p.evaluate(() => {
  const c = document.getElementById('rplan-canvas');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 16) if (d[i] < 140 && d[i + 1] < 140 && d[i + 2] < 140) n += 1;
  return n;
});

test('customer adds pages, puts plans and several 3D views on them, deletes only their own; PDF takes every page', async ({ page: p }) => {
  test.setTimeout(300000);
  const errors = await openPlan(p);
  const drafted = await pageCount(p);
  expect(drafted).toBeGreaterThan(0);
  await p.locator('#rplan-edit').click();
  await settled(p);

  // THE DRAFTER'S PAGES CANNOT BE DELETED.
  await expect(p.locator('#rplan-page-del')).toBeDisabled();

  // + ADD offers only real-estate drawings: floor plans, 3D views, area tag...
  const kinds = await p.locator('#rplan-add button').evaluateAll(bs => bs.map(b => b.dataset.rpAddKind));
  expect(kinds).toContain('plan');
  expect(kinds).toContain('view3d');
  kinds.forEach(k => expect(['plan', 'view3d', 'areas', 'areatag', 'logo', 'text', 'scalebar']).toContain(k));
  const labels = await p.locator('#rplan-add button').allTextContents();
  labels.forEach(l => expect(l).not.toMatch(/FOUNDATION|ROOF|CEILING|SITE|SECTION|ELEVATION|ELECTRIC|TITLE BLOCK/i));
  // The level under the house is offered as its BASEMENT floor plan.
  expect(labels).toContain('BASEMENT');
  // Every floor plan the house has, from the spares, whether or not it is on a page.
  const spares = await p.evaluate(() => (window.DraftViewerRealEstate.pages()[0].parts.spares || []).map(s => s.kind));
  expect(spares.filter(k => k === 'plan').length).toBeGreaterThan(0);
  expect(spares.filter(k => k === 'view3d').length).toBe(3);

  // + PAGE: a blank page of their own, shown.
  await p.locator('#rplan-page-add').click();
  await settled(p);
  expect(await pageCount(p)).toBe(drafted + 1);
  await expect(p.locator('body')).toHaveAttribute('data-rplan-page', String(drafted + 1));
  await expect(p.locator('#rplan-page-del')).toBeEnabled();
  const blank = await ink(p);

  // TWO 3D VIEWS AND A PLAN ON IT.
  const views = p.locator('#rplan-add button[data-rp-add-kind="view3d"]');
  await views.nth(0).click();
  await settled(p);
  await views.nth(1).click();
  await settled(p);
  await p.locator('#rplan-add button[data-rp-add-kind="plan"]').first().click();
  await settled(p);
  let c = await choices(p);
  expect(c.pages.length).toBe(1);
  expect(c.added.length).toBe(3);
  c.added.forEach(a => expect(a.page).toBe(c.pages[0].id));
  const lay = await p.evaluate(() => {
    const R = window.DraftViewerRealEstate, S = window.DraftViewerSheet;
    const pg = R.pages()[R.pages().length - 1];
    return S.layout(pg, R.choices(), R.pages().length - 1).items.map(it => it.kind);
  });
  expect(lay.filter(k => k === 'view3d').length).toBe(2);
  expect(lay.filter(k => k === 'plan').length).toBe(1);
  expect(await ink(p)).toBeGreaterThan(blank + 200);
  // The picked plan (just added) drags.
  const before = c.added[2];
  const r = await p.locator('#rplan-paper').boundingBox();
  const pg = await p.evaluate(() => { const x = window.DraftViewerRealEstate.pages()[0]; return { w: x.w, h: x.h }; });
  const cx = r.x + (before.x + before.w / 2) / pg.w * r.width, cy = r.y + (before.y + before.h / 2) / pg.h * r.height;
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx - 60, cy + 30, { steps: 5 });
  await p.mouse.up();
  await settled(p);
  c = await choices(p);
  expect(c.items[before.id].x).toBeLessThan(before.x - 0.2);
  await shot(p, '1-own-page-two-3d-views-and-a-plan.png');

  // A 3D VIEW ADDED TO THE DRAFTER'S PAGE 1 TOO.
  await p.locator('.rplan-tile[data-page="1"]').click();
  await settled(p);
  await expect(p.locator('#rplan-page-del')).toBeDisabled();
  await views.nth(2).click();
  await settled(p);
  c = await choices(p);
  expect(c.added.filter(a => a.page === '0').length).toBe(1);
  // REMOVE PICKED takes it off again.
  await p.locator('#rplan-remove').click();
  await settled(p);
  c = await choices(p);
  expect(c.added.filter(a => a.page === '0').length).toBe(0);

  // UP TO 4 PAGES IN ALL.
  while (await pageCount(p) < 4) {
    await p.locator('#rplan-page-add').click();
    await settled(p);
  }
  await expect(p.locator('#rplan-page-add')).toBeDisabled();
  await shot(p, '2-four-pages.png');

  // THE PDF TAKES EVERY PAGE, at the same price.
  await p.evaluate(() => {
    localStorage.setItem('draft-bone-wallet', JSON.stringify({ balance: 10, lastDripAt: Date.now(), createdAt: Date.now() }));
    window.dispatchEvent(new CustomEvent('draft-bones-changed'));
    window.__got = null;
    window.__rplanPdfCapture = async ({ blob }) => {
      const text = new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
      window.__got = { pages: (text.match(/\/Type \/Page /g) || []).length };
    };
  });
  await p.locator('#rplan-pdf').click();
  await p.waitForFunction(() => window.__got, null, { timeout: 120000 });
  expect((await p.evaluate(() => window.__got)).pages).toBe(4);
  expect(await p.evaluate(() => window.DraftBoneWallet.read().balance)).toBe(5);

  // DELETE PAGE on their own page; the drawings on it go with it.
  await p.locator(`.rplan-tile[data-page="${drafted + 1}"]`).click();
  await settled(p);
  await p.locator('#rplan-page-del').click();
  await settled(p);
  expect(await pageCount(p)).toBe(3);
  c = await choices(p);
  expect((c.added || []).length).toBe(0);

  // Kept for the next visit (this browser), and checked when read back.
  const kept = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('draft-rplan-sheet:')).map(k => JSON.parse(localStorage.getItem(k))));
  expect(kept[0].pages.length).toBe(3 - drafted);
  const clean = await p.evaluate(() => window.DraftViewerSheet.cleanChoices({
    pages: [{ id: 'my-1' }, { id: 'bad' }, { id: 'my-2' }, { id: 'my-3' }, { id: 'my-4' }],
    added: [{ id: 'add-1', from: 'x', page: 'my-1', x: 1, y: 1, w: 2, h: 2 }, { id: 'add-2', from: 'x', page: 'my-9', x: 1, y: 1, w: 2, h: 2 }],
  }));
  expect(clean.pages.map(x => x.id)).toEqual(['my-1', 'my-2']);
  expect(clean.added.map(x => x.id)).toEqual(['add-1']);

  // START OVER: the sheet as it came, the drafter's pages only.
  await p.locator('#rplan-start-over').click();
  await settled(p);
  expect(await pageCount(p)).toBe(drafted);
  expect(errors).toEqual([]);
});
