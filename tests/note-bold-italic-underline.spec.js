// BOLD, ITALIC AND UNDERLINE IN A NOTE (jb, 14 Dec 2026: "i'd like to
// underline titles in the text boxes annotations can we allow CTL-U to work,
// might as well get CTL-B for bold and CTL I for italic too"; shown in the
// box as typed, his pick). Select words in the plan note box, Ctrl+B / I / U
// marks them; the note keeps `fmt` ([start, end, flags] over the body) and
// the painter draws it. A note with no marks draws as it always did.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const SITE = 8;
const ring = ([w, d]) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]
  .map(([x, z]) => ({ x, y: 0, z }));
const TAPPED = { id: 1, anchor: { x: 0, y: 0, z: -40 }, text: { x: 0, y: 0, z: -40 }, levelId: SITE, view: 'plan',
  body: 'Plan heading', end: 'none', caps: true, layer: 'A-ANNO-NOTE' };
const LED = { id: 2, anchor: { x: 30, y: 0, z: 60 }, text: { x: 45, y: 0, z: 75 }, levelId: SITE, view: 'plan',
  body: 'Iron pin found', end: 'arrow', caps: true, layer: 'A-ANNO-NOTE' };
const siteFile = (notes = [TAPPED, LED]) => ({
  version: 1, planTurn: 0, board: 'drafting', standalone: 'site',
  levels: [{ id: SITE, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -10 }],
  activeLevelIdx: 0,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [{ id: 'lot', levelId: SITE, site: true, garage: false, detached: false, masterId: null,
    foundation: null, closed: true, points: ring([60, 120]), overriddenSrcIds: [] }],
  shapes: [], surfaceOpenings: [], stairs: [], notes,
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});

async function openSite(page, notes) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: siteFile(notes), bucket: BUCKET, url: `/MODEL.html?level=${SITE}&lpane=drafting&left=1`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
  const later = page.locator('#lot-pick [data-lot-pick-ok]');
  if (await later.isVisible().catch(() => false)) await later.click();
}
const saved = async page => {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
};
const noteById = async (page, id) => (await saved(page)).notes.find(n => n.id === id);
// Pick a note by a click inside its text block (the block grows right of
// the text point when the anchor is on it or to its left).
const pickNote = async (page, note) => {
  await page.keyboard.press('s');
  const f = await h.planFrame(page);
  const [x, y] = f.at(note.text.x, note.text.z);
  await page.mouse.click(x + 12, y);
  await expect(page.locator('#props-box')).toContainText('NOTE');
};
const panel = page => page.locator('#props-box');

test('Ctrl+U underlines the selected title in a new note; the note keeps it and draws it', async ({ page }) => {
  await openSite(page, []);
  await h.armFromRail(page, 'annotation');
  const f = await h.planFrame(page);
  await page.mouse.click(...f.at(0, -50));
  const box = page.locator('[data-elev-note]');
  await expect(box).toBeFocused();
  await page.keyboard.type('Pad footing typ');
  await page.keyboard.press('Shift+Home');
  // The browser's own Ctrl+U (view source) must not go: the box takes the key.
  await page.evaluate(() => {
    const el = document.querySelector('[data-elev-note]');
    el.addEventListener('keydown', e => { window.__lastKeyTaken = e.defaultPrevented; });
  });
  await page.keyboard.press('Control+u');
  expect(await page.evaluate(() => window.__lastKeyTaken)).toBe(true);
  await expect(box.locator('u')).toHaveText('Pad footing typ');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  // As in any word processor the underline runs on; Ctrl+U again stops it.
  await page.keyboard.press('Control+u');
  await page.keyboard.type('36x36x8 dp');
  await page.locator('[data-note-close]').click();
  await expect(box).toHaveCount(0);
  const [note] = (await saved(page)).notes;
  expect(note.body).toBe('Pad footing typ\n36x36x8 dp');
  expect(note.fmt).toEqual([[0, 15, 'u']]);
  // Back after a reload, and painted with an underline under the first line.
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  expect((await h.savedDrawing(page)).notes[0].fmt).toEqual([[0, 15, 'u']]);
});

test('Ctrl+B and Ctrl+I mark their own words; EDIT TEXT shows them, Ctrl+U again takes it off, UNDO puts it back', async ({ page }) => {
  const NOTE = { ...TAPPED, body: 'Title\nbody words', fmt: [[0, 5, 'u']] };
  await openSite(page, [NOTE]);
  await pickNote(page, NOTE);
  await panel(page).locator('[data-note-retype]').click();
  const box = page.locator('[data-note-edit]');
  await expect(box).toBeFocused();
  await expect(box.locator('u')).toHaveText('Title');
  // Take the underline off the title; bold "body", italic "words".
  await page.evaluate(() => {
    const el = document.querySelector('[data-note-edit]');
    const pick = (node, a, b) => {
      const r = document.createRange();
      r.setStart(node, a); r.setEnd(node, b);
      const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    };
    window.__pick = (text, a, b) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) if (n.nodeValue.includes(text)) return pick(n, n.nodeValue.indexOf(text) + a, n.nodeValue.indexOf(text) + b);
    };
  });
  await page.evaluate(() => window.__pick('Title', 0, 5));
  await page.keyboard.press('Control+u');
  await page.evaluate(() => window.__pick('body', 0, 4));
  await page.keyboard.press('Control+b');
  await page.evaluate(() => window.__pick('words', 0, 5));
  await page.keyboard.press('Control+i');
  await page.locator('[data-note-close]').click();
  let n = await noteById(page, 1);
  expect(n.body).toBe('Title\nbody words');
  expect(n.fmt).toEqual([[6, 10, 'b'], [11, 16, 'i']]);
  await page.locator('[data-model-undo]').click();
  n = await noteById(page, 1);
  expect(n.fmt).toEqual([[0, 5, 'u']]);
});

test('a paste comes in as plain words, and Escape leaves the marks as they were', async ({ page }) => {
  const NOTE = { ...TAPPED, body: 'Title', fmt: [[0, 5, 'b']] };
  await openSite(page, [NOTE]);
  await pickNote(page, NOTE);
  await panel(page).locator('[data-note-retype]').click();
  await page.keyboard.press('Control+b');
  await page.keyboard.press('Escape');
  expect((await noteById(page, 1)).fmt).toEqual([[0, 5, 'b']]);
  await panel(page).locator('[data-note-retype]').click();
  await page.keyboard.press('End');
  await page.evaluate(() => {
    const el = document.querySelector('[data-note-edit]');
    const data = new DataTransfer();
    data.setData('text/html', '<i>slanted</i>');
    data.setData('text/plain', ' more');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await page.locator('[data-note-close]').click();
  const n = await noteById(page, 1);
  expect(n.body).toBe('Title more');
  // The paste carries the bold of the words it lands after, never the page's
  // italic.
  expect(n.fmt.every(([, , f]) => !f.includes('i'))).toBe(true);
});

test('render-2d: marked runs draw in their own face with an underline; a plain note draws as before', async ({ page }) => {
  await openSite(page, []);
  const out = await page.evaluate(() => {
    const R = window.DraftRender2D;
    const spy = () => {
      const c = document.createElement('canvas').getContext('2d');
      const calls = [];
      const fill = c.fillText.bind(c), line = c.lineTo.bind(c);
      c.fillText = (t, x, y) => { calls.push(['text', t, c.font, x, y]); fill(t, x, y); };
      c.lineTo = (x, y) => { calls.push(['line', x, y]); line(x, y); };
      return { c, calls };
    };
    const env = { color: '#000', fillColor: '#fff' };
    const at = { x: 100, y: 100 };
    const plain = spy();
    R.drawNoteScreen2D(plain.c, at, at, { body: 'TITLE\nWORDS', end: 'none' }, {}, env);
    const marked = spy();
    R.drawNoteScreen2D(marked.c, at, at, { body: 'TITLE\nBOLD ITAL', end: 'none',
      fmt: [[0, 5, 'u'], [6, 10, 'b'], [11, 15, 'i']] }, {}, env);
    const box = R.noteBoxScreen2D(document.createElement('canvas').getContext('2d'), at, at,
      { body: 'TITLE\nBOLD ITAL', fmt: [[0, 5, 'u']] }, 0);
    return { plain: plain.calls, marked: marked.calls, lines: box.lines, runs: R.noteRuns({ body: 'AB\nC', fmt: [[1, 4, 'bu']] }) };
  });
  expect(out.plain.filter(c => c[0] === 'text').map(c => c[1])).toEqual(['TITLE', 'WORDS']);
  expect(out.plain.some(c => c[0] === 'line')).toBe(false);
  const texts = out.marked.filter(c => c[0] === 'text');
  expect(texts.map(c => c[1])).toEqual(['TITLE', 'BOLD', ' ', 'ITAL']);
  expect(texts[1][2]).toMatch(/\b(700|800)\b/);
  expect(texts[3][2]).toMatch(/^italic /);
  expect(texts[0][2]).not.toMatch(/italic|700|800/);
  // One underline, under the first line only.
  const lines = out.marked.filter(c => c[0] === 'line');
  expect(lines).toHaveLength(1);
  expect(lines[0][2]).toBeGreaterThan(texts[0][4]);
  expect(lines[0][2]).toBeLessThan(texts[1][4]);
  expect(out.lines).toEqual(['TITLE', 'BOLD ITAL']);
  // The newline breaks a mark; each line keeps its own runs.
  expect(out.runs.map(l => l.map(r => [r.text, r.flags]))).toEqual([[['A', ''], ['B', 'bu']], [['C', 'bu']]]);
});

test('the file format keeps marks that fit the words and drops the rest', async ({ page }) => {
  await openSite(page, []);
  const out = await page.evaluate(([one, two]) => window.DraftDrawingFormat.notes([one, two], new Set([8])), [
    { ...TAPPED, body: 'Title', fmt: [[0, 5, 'u'], [3, 99, 'b'], [2, 1, 'i'], [0, 2, 'x'], 'junk'] }, LED]);
  expect(out.find(n => n.id === 1).fmt).toEqual([[0, 5, 'u']]);
  expect('fmt' in out.find(n => n.id === 2), 'a plain note keeps no key').toBe(false);
});
