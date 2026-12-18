// SPELL CHECK WHERE WORDS ARE TYPED (jb, 18 Dec 2026: "a spell check for my
// roughdrafter program too if possible for the annotations and
// specification"). The browser's own red underline: on in a plan note's box,
// the NOTES pad and a spec typed in place; left off where numbers and moves
// are typed.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

test('a plan note box and the NOTES pad are spell checked', async ({ page }) => {
  await h.openModel(page, { webgl: false });
  await page.goto('/MODEL.html?level=3');
  await page.locator('[data-notes-text]').waitFor({ state: 'attached' });
  const got = await page.evaluate(() => ({
    pad: document.querySelector('[data-notes-text]').spellcheck,
    turtle: document.querySelector('[data-turtle-paste]').spellcheck,
  }));
  expect(got).toEqual({ pad: true, turtle: false });
  // The note box is built inside model/13 and not reachable from the page.
  const part = fs.readFileSync(path.join(__dirname, '..', 'model', '13-suites-trim-follow.js'), 'utf8');
  const at = part.indexOf('const noteRichBox = ');
  expect(at).toBeGreaterThan(0);
  expect(part.slice(at, at + 700)).toContain('box.spellcheck = true;');
});

test('a spec typed in place is spell checked', () => {
  const specs = fs.readFileSync(path.join(__dirname, '..', 'SPECS.html'), 'utf8');
  const at = specs.indexOf("box.dataset.inPlace = id;");
  expect(at).toBeGreaterThan(0);
  expect(specs.slice(at, at + 400)).toContain('box.spellcheck = true;');
});
