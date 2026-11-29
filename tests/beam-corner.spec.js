// THE AUTO BEAM'S CUT AND ITS POSTS, asked of build-house.js midSpanBeams in
// the page: a post stands only where nothing bears, a run trimmed mid-floor
// is posted at its free end, and the cut lines up on a corner when it can
// without over-spanning.
//
// Moved off the old page (MODEL.dc.html), 28 Nov 2026: MODEL.html loads the
// same build-house.js. The old page's UI checks (the auto beam snapping onto
// a jog corner and riding the master) have MODEL.html twins in
// model-boneyard.spec.js ("the riders move too") and model-html-auto-beam.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

async function openPage(page) {
  await h.openEditor(page, { url: '/MODEL.html', webgl: false });
  await page.waitForFunction(() => !!window.DraftBuildHouse?.midSpanBeams);
}

// ── The beam posts what bears on nothing, and lines up where it can ──
// These are the geometry, exercised through the shipped module in the page
// rather than through the UI: midSpanBeams is pure, so a plan goes in and
// beams and columns come out, and the plans below are ones the tour cannot
// easily be driven to trace.
//
// THE QUESTION IS ALWAYS "DOES SOMETHING BEAR HERE", NEVER "IS THIS ON THE
// OUTLINE". The outline is only midSpanBeams' DEFAULT answer, because the
// foundation wall usually traces it — but a cantilever, a walkout corner or
// a garage slab edge are outline points with nothing beneath. Asserting
// against the bearing answer rather than the outline is what makes it safe
// to delete board #244's vertex rule instead of merely inverting it: an
// honest bearing lookup keeps the post on an unsupported end automatically.
//
// A bearing test cannot be serialised into the page, so a case names the
// unsupported stretch and the page builds the predicate.
const beamsFor = (page, points, { unsupportedEastOf = null, ...opts } = {}) => page.evaluate(
  ({ pts, o, cut }) => {
    const onOutline = p => pts.some((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2));
      return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t)) < 1e-6;
    });
    const bearsAt = cut == null ? null : (p => onOutline(p) && p.x < cut);
    const result = window.DraftBuildHouse.midSpanBeams(pts, bearsAt ? { ...o, bearsAt } : o);
    // Hand the bearing answer back so the assertions can use the same one the
    // module used, rather than a second opinion about the outline.
    const bears = bearsAt || onOutline;
    return {
      ...result,
      bearing: result.columns.map(bears),
      endBearing: [...result.beams].map(b => [bears(b.start), bears(b.end)]),
    };
  },
  { pts: points.map(([x, z]) => ({ x, z })), o: opts, cut: unsupportedEastOf });

// A free end is a beam endpoint no other segment shares — a run's own end,
// not one of the intermediate splits.
const freeEnds = beams => beams.flatMap(b => [b.start, b.end]).filter(p =>
  beams.filter(o => [o.start, o.end].some(q =>
    Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.z - p.z) < 1e-6)).length === 1);
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 1e-6;

const L_HOUSE = [[-15, -12], [15, -12], [15, -2], [3, -2], [3, 12], [-15, 12]];
// Two notches at different depths: whatever the cut snaps to, the local span
// still drops under the trigger away from the notch corners, so trimRun cuts
// runs at break coordinates out in the floor.
const TWO_NOTCH = [[-40, -12], [40, -12], [40, 12], [20, 12], [20, 6],
  [0, 6], [0, 12], [-20, 12], [-20, 2], [-40, 2]];

test.describe('posts go where nothing bears', () => {
  test('no post stands where something already bears', async ({ page }) => {
    await openPage(page);
    const { columns, bearing } = await beamsFor(page, L_HOUSE);

    // The run dead-ends on the jog corner, which bears. Board #244 posted it;
    // that was the inverted rule. Not one column sits on a bearing point.
    expect(columns.length).toBeGreaterThan(0);
    expect(bearing.some(Boolean)).toBe(false);
  });

  test('a run trimmed mid-floor gets a post at its free end', async ({ page }) => {
    await openPage(page);
    const { beams, columns, bearing, endBearing } = await beamsFor(page, TWO_NOTCH);

    // Pair each free end with the bearing answer the module itself used.
    const ends = freeEnds(beams);
    const bearsAtEnd = new Map();
    beams.forEach((b, i) => {
      bearsAtEnd.set(`${b.start.x},${b.start.z}`, endBearing[i][0]);
      bearsAtEnd.set(`${b.end.x},${b.end.z}`, endBearing[i][1]);
    });
    const posted = p => columns.some(c => near(c, p));
    const hanging = ends.filter(p => bearsAtEnd.get(`${p.x},${p.z}`) === false);

    // trimRun really cut runs short out in the floor on this plan.
    expect(hanging.length).toBeGreaterThan(0);
    // Every unsupported free end carries a post ...
    hanging.forEach(p => expect(posted(p)).toBe(true));
    // ... and no post stands anywhere something already bears.
    expect(bearing.some(Boolean)).toBe(false);
  });

  test('an end ON the outline with nothing under it keeps its post', async ({ page }) => {
    await openPage(page);
    // The east side of the L is cantilevered — outline, but no concrete. This
    // is the case that would regress if the rule read the outline instead of
    // asking; #244's node at (3,-2) is on the outline and unsupported here.
    const { beams, columns } = await beamsFor(page, L_HOUSE, { unsupportedEastOf: 0 });

    const ends = freeEnds(beams);
    const eastEnd = ends.find(p => p.x > 0);
    expect(eastEnd).toBeTruthy();
    expect(columns.some(c => near(c, eastEnd))).toBe(true);
    // The west end is over the wall and still gets nothing.
    const westEnd = ends.find(p => p.x < -10);
    expect(westEnd).toBeTruthy();
    expect(columns.some(c => near(c, westEnd))).toBe(false);
  });
});

test.describe('the cut favours a line-up over the middle', () => {
  // Convex throughout, so the old re-entrant-only snap could never fire and
  // the cut sat at dead centre. The chamfer corner is at z = -7.
  const CHAMFER = [[-15, -12], [10, -12], [15, -7], [15, 12], [-15, 12]];
  // 40 x 30: dead centre leaves two 15' joist runs, but lining up on the
  // chamfer at z = -12 would leave a 27' run — over the 19' trigger.
  const OVER_SPAN = [[-20, -15], [15, -15], [20, -12], [20, 15], [-20, 15]];

  test('a cut that can reach a corner lands on it, not at mid-span', async ({ page }) => {
    await openPage(page);
    const { beams } = await beamsFor(page, CHAMFER);

    expect(beams.length).toBeGreaterThan(0);
    beams.forEach(beam => {
      expect(beam.start.z).toBeCloseTo(-7, 5);
      expect(beam.end.z).toBeCloseTo(-7, 5);
    });
  });

  test('a corner snap that would over-span is refused — spanning is a rule', async ({ page }) => {
    await openPage(page);
    const { beams } = await beamsFor(page, OVER_SPAN);

    expect(beams.length).toBeGreaterThan(0);
    beams.forEach(beam => {
      expect(beam.start.z).toBeCloseTo(0, 5);
      expect(beam.end.z).toBeCloseTo(0, 5);
    });
  });
});
