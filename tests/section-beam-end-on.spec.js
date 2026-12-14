// A DROPPED BEAM SEEN END ON BEYOND THE CUT IS DRAWN (jb, 14 Dec 2026,
// TIMBER S2: "can we show the background dropped beam that this lowered
// column supports").
//
// S2 cuts across the basement ENGD LVL through its FLUSH span; the next span,
// DROPPED, runs straight away from the cut to the post at x -34'-4". The post
// was drawn stopping 1'-0" under the floor band (its dropped beam's
// underside) but the beam itself was not: its centre line projects to a
// single point on the sheet. Now (cut-view.js drawSectionFraming) a beam
// beyond is as wide on the sheet as its own 4 1/2" face shows.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-s2-dropped-beam-end-on.draft'), 'utf8'));

test('S2: the dropped LVL span behind the cut sits end on on its post', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(), url: '/MODEL.html?left=0&right=0&level=5&view=cut:2', webgl: false });
  const framing = await page.evaluate(() => JSON.parse(document.querySelector('#plan').getAttribute('data-section-framing') || 'null'));
  expect(errors).toEqual([]);
  expect(framing).toBeTruthy();
  const post = framing.posts.find(p => p.kind === 'telepost' && Math.abs(p.u + 5.8125) < 0.05);
  expect(post, JSON.stringify(framing.posts)).toBeTruthy();
  const beam = framing.beams.find(b => b.mode === 'dropped' && !b.cut);
  expect(beam, JSON.stringify(framing.beams)).toBeTruthy();
  // 4 1/2" wide, centred over the post, hung 1'-0" with the post under it.
  expect(beam.u1 - beam.u0).toBeCloseTo(4.5 / 12, 2);
  expect((beam.u0 + beam.u1) / 2).toBeCloseTo(post.u, 2);
  expect(beam.top - beam.bottom).toBeCloseTo(1, 3);
  expect(post.top).toBeCloseTo(beam.bottom, 3);
});
