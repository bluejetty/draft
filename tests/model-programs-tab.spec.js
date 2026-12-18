// PROGRAMS (jb, 18 Dec 2026: "can we add a 3rd 'folder tab' under draft and
// build on the left side that when opend will show links to the
// ROUGH-BINDER, ROUGH3D, and ROUGH-SUITE programs"). The tab sits under BUILD
// on the left edge, clear of it, and its pane holds one link per program,
// each opening in a new tab so the drawing stays open.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

test('PROGRAMS sits under BUILD and opens three links, each in a new tab', async ({ page }) => {
  await h.openModel(page, { webgl: false });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/MODEL.html?left=1');
  const tab = page.locator('#programs-tab');
  await expect(tab).toBeVisible();
  const build = await page.locator('#build-tab').boundingBox();
  const box = await tab.boundingBox();
  expect(box.y, 'below BUILD, not on top of it').toBeGreaterThanOrEqual(build.y + build.height);
  expect(box.x, 'on the left edge').toBeLessThan(5);
  await tab.click();
  const pane = page.locator('[data-left-pane="programs"]');
  await expect(pane).toBeVisible();
  await expect(page.locator('[data-left-pane="drafting"]')).toBeHidden();
  await expect(page.locator('[data-left-pane="properties"]')).toBeHidden();
  const links = await pane.locator('a.program-link').evaluateAll(as => as.map(a =>
    [a.querySelector('b').textContent, a.getAttribute('href'), a.target]));
  expect(links).toEqual([
    ['ROUGH-BINDER', 'binder/', '_blank'],
    ['ROUGH3D', 'viewer/', '_blank'],
    ['ROUGH-SUITE', 'suites/', '_blank'],
  ]);
  // Its place in the address, like the other two tabs: a reload keeps it.
  await expect(page).toHaveURL(/lpane=programs/);
  await page.reload();
  await expect(pane).toBeVisible();
  // Pressed again, it shuts the rail, as DRAFTING and BUILD do.
  await tab.click();
  await expect(page.locator('#left-rail')).toBeHidden();
});
