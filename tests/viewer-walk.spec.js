// THE WALKTHROUGH (jb, 28 Nov 2026) -- viewer/walk.js.
//
// "the user camera is placed on about 6ft above groundlevel and he can
// 'walk' through the house and rise up using the staircase". The fixture
// is the two-storey with the garage: main floor at 0, the second at
// 9.146 ft, a straight stair along z = 16.7 rising toward -x from x = -5.5
// to x = -16.4, the garage-to-house door in the wall at x = 8.8, z = 22.5.
const { test, expect } = require('@playwright/test');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'proto', 'repro-movie-2storey-garage.draft');
const SECOND = 9.145833333333334;

async function viewer(p) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await expect(p.locator('#walk')).toBeDisabled();
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  return errors;
}

// Walk with the clock in the spec's hands: `secs` of a key held.
const walkFor = (p, from, yaw, secs, key = 'fwd') => p.evaluate(([from, yaw, secs, key]) => {
  const W = DraftViewerWalk;
  if (!W.walker.on) W.start();
  W.standAt(from.x, from.y, from.z, from.kind, from.group);
  W.walker.yaw = yaw;
  W.keys.clear();
  W.keys.add(key);
  for (let t = 0; t < secs; t += 0.05) W.step(0.05);
  W.keys.clear();
  for (let t = 0; t < 1; t += 0.05) W.step(0.05);   // settle onto the floor
  const w = W.walker;
  return { x: w.x, z: w.z, feet: w.feet, kind: w.kind, group: w.group };
}, [from, yaw, secs, key]);

// jb, 29 Nov 2026: "rather than the user picking a point let move the camera
// to in front of the house looking towards the front door and he can start
// to walk from there" -- "when they press the walk button". This house's
// E1 faces east (+x); its front door is in the jog at x = 8.8, z = 22.5.
test('WALK puts you out front on the ground looking at the front door, eye 5\'-6" up, and Esc puts the house back', async ({ page: p }) => {
  const errors = await viewer(p);
  const orbit = await p.evaluate(() => DraftViewer.state.camera);
  await p.locator('#walk').click();
  await expect(p.locator('body')).toHaveAttribute('data-walking', '1');
  await expect(p.locator('#walk-pad')).toBeVisible();
  const w = await p.evaluate(() => ({ ...DraftViewerWalk.walker, eye: DraftViewerCamera.eyeOf(DraftViewer.state.camera), front: DraftViewer.frontYaw() }));
  expect(w.front).toBe(90);
  expect(w.kind).toBe('ground');
  expect(w.z).toBeCloseTo(22.5, 1);              // square in front of the door
  expect(w.x).toBeGreaterThan(8.8 + 10);         // well out on the lawn
  expect(w.yaw).toBeCloseTo(90, 3);              // looking back at it (-x)
  expect(w.pitch).toBe(0);
  expect(w.eye.y).toBeCloseTo(-2.34375 + 5.5, 2);
  await expect(p.locator('#status')).toContainText('WALKING outside');
  // Walk straight ahead: you go up to the door and in through it.
  await p.evaluate(() => {
    const W = DraftViewerWalk;
    W.keys.add('fwd');
    for (let t = 0; t < 6; t += 0.05) W.step(0.05);
    W.keys.clear();
    for (let t = 0; t < 1; t += 0.05) W.step(0.05);
  });
  const inside = await p.evaluate(() => ({ ...DraftViewerWalk.walker }));
  expect(inside.x).toBeLessThan(8.8);
  expect(inside.kind).toBe('floor');
  // Drawn where you now stand, so the spot is seen (spot-memory.js).
  await p.evaluate(() => DraftViewer.redraw());
  await p.waitForTimeout(100);
  await p.keyboard.press('Escape');
  await expect(p.locator('body')).toHaveAttribute('data-walking', '');
  expect(await p.evaluate(() => DraftViewer.state.camera)).toEqual(orbit);
  // WALK again puts you back where you left off (jb, 3 Dec 2026: "if they
  // leave and come back they will be in the same location"); RESET puts you
  // out front again.
  await p.locator('#walk').click();
  const again = await p.evaluate(() => ({ ...DraftViewerWalk.walker }));
  expect(again.x).toBeCloseTo(inside.x, 3);
  expect(again.z).toBeCloseTo(inside.z, 3);
  await p.locator('#walk-reset').click();
  const reset = await p.evaluate(() => ({ ...DraftViewerWalk.walker }));
  expect(reset.x).toBeCloseTo(w.x, 3);
  expect(reset.z).toBeCloseTo(w.z, 3);
  expect(errors).toEqual([]);
});

test('a house with no outside door: WALK puts you on the lawn in the middle of the front, looking square at it', async ({ page: p }) => {
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', path.join(ROOT, 'proto', 'perf-bungalow.draft'));
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  await p.locator('#walk').click();
  const r = await p.evaluate(() => ({ w: { ...DraftViewerWalk.walker }, b: DraftViewer.state.bounds, door: DraftViewerWalk.frontDoor() }));
  expect(r.door).toBeNull();
  expect(r.w.kind).toBe('ground');
  expect(r.w.yaw).toBe(0);                         // E1 to the south, looking north
  expect(r.w.z).toBeGreaterThan(r.b.hi.z + 10);
  expect(r.w.x).toBeCloseTo((r.b.lo.x + r.b.hi.x) / 2, 3);
});

test('the keys walk you, a drag grabs the view, and the plain painter draws half size while you move', async ({ page: p }) => {
  await viewer(p);
  await p.evaluate(() => { DraftViewerWalk.start(); DraftViewerWalk.standAt(0, 0, 5, 'floor', 'L3'); DraftViewerWalk.walker.yaw = 0; });
  const full = await p.evaluate(() => document.getElementById('plain').width);
  await p.keyboard.down('w');
  await p.waitForTimeout(400);
  const mid = await p.evaluate(() => ({ z: DraftViewerWalk.walker.z, w: document.getElementById('plain').width }));
  await p.keyboard.up('w');
  expect(mid.z).toBeLessThan(5 - 0.5);        // yaw 0 looks along -z
  expect(mid.w).toBeLessThan(full * 0.6);     // the quick picture
  await p.waitForFunction(full => document.getElementById('plain').width === full, full);
  // The arrows turn you; they do not turn the house.
  await p.keyboard.down('ArrowLeft');
  await p.waitForTimeout(300);
  await p.keyboard.up('ArrowLeft');
  expect(await p.evaluate(() => DraftViewerWalk.walker.yaw)).toBeGreaterThan(10);
  // A drag grabs the view (jb, 3 Dec 2026): pull it down and you look up,
  // pull it right and you turn left, the grabbed spot staying under the
  // pointer -- so 100 px is the lens's share of the screen height.
  const box = await p.locator('#stage').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const want = await p.evaluate(px => {
    const l = DraftViewer.state.lens, fov = l && l.walk > 0 ? l.walk : 65;
    return 2 * Math.tan(fov / 2 * Math.PI / 180) / document.getElementById('stage').clientHeight * 180 / Math.PI * px;
  }, 100);
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx, cy + 100, { steps: 5 });
  await p.mouse.up();
  const pitch = await p.evaluate(() => DraftViewerWalk.walker.pitch);
  expect(pitch).toBeCloseTo(-want, 1);
  const yaw0 = await p.evaluate(() => DraftViewerWalk.walker.yaw);
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + 100, cy, { steps: 5 });
  await p.mouse.up();
  const turned = (await p.evaluate(() => DraftViewerWalk.walker.yaw) - yaw0 + 360) % 360;
  expect(turned).toBeCloseTo(want, 1);
});

test('the thumb pad walks forward and back only: a bit to the side turns you as you walk on, right over turns you on the spot; A / D only sidestep', async ({ page: p }) => {
  // jb, 29 Nov 2026: "forward to the side a bit would go forward and angle a
  // bit slowly turn". Upstairs, in the open middle of the second floor.
  await viewer(p);
  const run = (dx, dy, secs) => p.evaluate(([dx, dy, secs]) => {
    const W = DraftViewerWalk;
    if (!W.walker.on) W.start();
    W.standAt(0, 9.145833333333334, 8, 'floor', 'L5');
    W.walker.yaw = 0; W.keys.clear();
    Object.assign(W.pad, { active: true, dx, dy });
    for (let t = 0; t < secs; t += 0.05) W.step(0.05);
    Object.assign(W.pad, { active: false, dx: 0, dy: 0 });
    const w = W.walker;
    return { x: w.x, z: w.z, yaw: w.yaw > 180 ? w.yaw - 360 : w.yaw };
  }, [dx, dy, secs]);
  // Straight ahead, a thumb's wobble over: no turn.
  expect((await run(0.08, -1, 0.5)).yaw).toBeCloseTo(0, 5);
  // Forward and a bit right: walks on and slowly turns right (yaw goes down).
  const bit = await run(0.35, -0.94, 1);
  expect(bit.z).toBeLessThan(8 - 2.5);
  expect(bit.yaw).toBeLessThan(-0.5);
  expect(bit.yaw).toBeGreaterThan(-5);   // a tiny bit at a time
  // jb, 30 Nov 2026: "he can only go FORWARD and BACKWARD, if he presses to
  // the side he will slow down and start to turn (in spot, not advancing)".
  // Right over: no step at all, a turn on the spot, easing in like a person
  // leaning into a turn (about 44 degrees in the first second since jb's
  // 5 Dec "about 75% faster"; 25 after 3 Dec, 17 before).
  const over = await run(1, 0, 1);
  expect(Math.hypot(over.x, over.z - 8)).toBeLessThan(0.01);
  expect(over.yaw).toBeLessThan(-38);
  expect(over.yaw).toBeGreaterThan(-50);
  // Right over with a touch forward: as good as on the spot.
  const nearly = await run(0.97, -0.24, 1);
  expect(Math.hypot(nearly.x, nearly.z - 8)).toBeLessThan(0.2);
  // Halfway over: walks on, slower than straight ahead, with no sidestep.
  const half = await run(0.55, -0.83, 1);
  const ahead = await run(0, -1, 1);
  expect(8 - half.z).toBeGreaterThan(0.5);
  expect(8 - half.z).toBeLessThan((8 - ahead.z) * 0.6);
  expect(Math.abs(half.x)).toBeLessThan(0.5);
  // Back and over: backs up slowly while turning.
  expect((await run(0.5, 0.86, 1)).z).toBeGreaterThan(8.5);
  // Left turns left.
  expect((await run(-0.6, -0.8, 1)).yaw).toBeGreaterThan(3);
  // The real pad, by mouse: push the knob right and you turn right.
  await p.evaluate(() => { DraftViewerWalk.standAt(0, 9.145833333333334, 8, 'floor', 'L5'); DraftViewerWalk.walker.yaw = 0; });
  const pad = await p.locator('#walk-pad').boundingBox();
  const cx = pad.x + pad.width / 2, cy = pad.y + pad.height / 2;
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + 60, cy, { steps: 3 });
  await p.waitForTimeout(400);
  await p.mouse.up();
  const yaw = await p.evaluate(() => DraftViewerWalk.walker.yaw);
  expect(yaw).toBeGreaterThan(180);
  expect(yaw).toBeLessThan(359);
  // Let go and the turn settles out in about a second -- of WALK time,
  // stepped here: the page's own frames each count at most 0.06 s (walk.js),
  // so on a slow machine a second on the clock is less than a second of
  // walking and the turn had not died away when it was read (CI, 30 Nov
  // 2026). From right over (65.6 deg/s) the ease-out (PAD_TURN_EASE / 2) is
  // under the 0.05 deg/s stop after about 1.2 s, so 1.5 s is allowed.
  const settledAfter = secs => p.evaluate(secs => {
    const W = DraftViewerWalk;
    for (let t = 0; t < secs; t += 0.05) W.step(0.05);
    return W.walker.yaw;
  }, secs);
  const settled = await settledAfter(1.5);
  expect(await settledAfter(0.3)).toBe(settled);
  // D is still a plain sidestep: no turn.
  await p.evaluate(() => { DraftViewerWalk.walker.yaw = 0; });
  await p.keyboard.down('d');
  await p.waitForTimeout(300);
  await p.keyboard.up('d');
  expect(await p.evaluate(() => DraftViewerWalk.walker.yaw)).toBe(0);
});

test('the thumb pad sits bottom centre with its foot under the bone: the bone still takes its clicks, the pad still steers', async ({ page: p }) => {
  // jb, 29 Nov 2026: "move the joystick to centered with the bone button, and
  // it can slide under the button ... the user still should be able to move
  // the joystick and won't interfere". jb, 3 Dec 2026: on a wide screen the
  // bone went to the foot of the right bar; the pad stays bottom centre.
  for (const size of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    await p.setViewportSize(size);
    await viewer(p);
    await p.evaluate(() => { DraftViewerWalk.start(); DraftViewerWalk.standAt(0, 9.145833333333334, 8, 'floor', 'L5'); DraftViewerWalk.walker.yaw = 0; });
    const pad = await p.locator('#walk-pad').boundingBox();
    const bone = await p.locator('#bone-foot').boundingBox();
    const knob = await p.locator('#walk-knob').boundingBox();
    const stage = await p.locator('#stage').boundingBox();
    // The pad bottom centre of the picture either way.
    expect(Math.abs((pad.x + pad.width / 2) - (stage.x + stage.width / 2))).toBeLessThan(2);
    if (size.width < 820) {
      // Centred on each other, the bone over the pad's foot, the knob clear above it.
      expect(Math.abs((pad.x + pad.width / 2) - (bone.x + bone.width / 2))).toBeLessThan(2);
      expect(bone.y).toBeLessThan(pad.y + pad.height);
      expect(bone.y).toBeGreaterThan(pad.y + pad.height / 2);
      expect(knob.y + knob.height).toBeLessThan(bone.y);
    } else {
      // The bone off the picture, in the right bar.
      expect(bone.x).toBeGreaterThanOrEqual(stage.x + stage.width);
    }
    // What is on top at the bone's middle is the bone.
    const top = await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest('#bone-foot'), [bone.x + bone.width / 2, bone.y + bone.height / 2]);
    expect(top).toBe(true);
    // The pad, pushed up from its middle: you walk forward.
    const cx = pad.x + pad.width / 2, cy = pad.y + pad.height / 2;
    await p.mouse.move(cx, cy);
    await p.mouse.down();
    await p.mouse.move(cx, cy - 40, { steps: 3 });
    await p.waitForTimeout(300);
    await p.mouse.up();
    expect(await p.evaluate(() => DraftViewerWalk.walker.z)).toBeLessThan(7.5);
    // A click on the bone opens the bones card and does not walk you.
    const z = await p.evaluate(() => DraftViewerWalk.walker.z);
    await p.mouse.click(bone.x + bone.width / 2, bone.y + bone.height / 2);
    await expect(p.locator('#bone-foot')).toHaveAttribute('aria-expanded', 'true');
    expect(await p.evaluate(() => DraftViewerWalk.walker.z)).toBe(z);
  }
});

test('walls and windows stop you; a doorway lets you through and up into the house', async ({ page: p }) => {
  await viewer(p);
  // Upstairs, walking north into the outside wall: stopped a little short of it.
  const wall = await walkFor(p, { x: 0, y: SECOND, z: 5, kind: 'floor', group: 'L5' }, 0, 6);
  expect(wall.z).toBeGreaterThan(-1.2);
  expect(wall.z).toBeLessThan(1);
  expect(wall.feet).toBeCloseTo(SECOND, 3);
  // From the garage side, through the door at z 22.5 and up into the house.
  const door = await walkFor(p, { x: 13, y: -2.34375, z: 22.5, kind: 'ground', group: 'ground' }, 90, 4);
  expect(door.x).toBeLessThan(5);
  expect(door.feet).toBeCloseTo(0, 3);
  expect(door).toMatchObject({ kind: 'floor', group: 'L3' });
  // Two feet along the same wall there is no door: you stay out.
  const shut = await walkFor(p, { x: 13, y: -2.34375, z: 26.5, kind: 'ground', group: 'ground' }, 90, 4);
  expect(shut.x).toBeGreaterThan(8.8);
});

test('the stairs carry you up a tread at a time to the second floor, and back down', async ({ page: p }) => {
  await viewer(p);
  const heights = await p.evaluate(() => {
    const W = DraftViewerWalk;
    W.start(); W.standAt(-3, 0, 16.7, 'floor', 'L3'); W.walker.yaw = 90;
    W.keys.add('fwd');
    const seen = [];
    for (let t = 0; t < 4; t += 0.05) { W.step(0.05); seen.push(W.walker.feet); }
    W.keys.clear();
    return seen;
  });
  // Never a jump bigger than a riser in one frame, and always climbing.
  for (let i = 1; i < heights.length; i += 1) {
    expect(heights[i] - heights[i - 1]).toBeLessThan(0.7);
    expect(heights[i]).toBeGreaterThanOrEqual(heights[i - 1] - 1e-9);
  }
  const up = await walkFor(p, { x: -3, y: 0, z: 16.7, kind: 'floor', group: 'L3' }, 90, 5);
  expect(up).toMatchObject({ kind: 'floor', group: 'L5' });
  expect(up.feet).toBeCloseTo(SECOND, 3);
  const down = await walkFor(p, { x: -25, y: SECOND, z: 16.7, kind: 'floor', group: 'L5' }, 270, 6);
  expect(down).toMatchObject({ kind: 'floor', group: 'L3' });
  expect(down.feet).toBeCloseTo(0, 3);
  await expect(p.locator('#status')).toContainText('MAIN FL');
});

// jb, 29 Nov 2026: "i tried to go to the 2nd floor and then i fell into
// the basement". TIMBERHOUSE has two L stairs, one over the other (main
// floor at 0, the second at 9.32, the basement slab at -9.23): the first
// flight runs -z from z = -12.5 to a landing at x -5.4..-1.5, z -19..-15.1,
// the second flight -x to x = -13.75. The landing was not stood on, so you
// dropped through it and down the basement stair's well.
const TIMBER = path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft');
const walkLegs = (p, from, legs) => p.evaluate(([from, legs]) => {
  const W = DraftViewerWalk;
  if (!W.walker.on) W.start();
  W.standAt(from.x, from.y, from.z, from.kind, from.group); W.step(0);
  let lowest = W.walker.feet;
  for (const [yaw, secs] of legs) {
    W.walker.yaw = yaw; W.keys.add('fwd');
    for (let t = 0; t < secs; t += 0.05) { W.step(0.05); lowest = Math.min(lowest, W.walker.feet); }
    W.keys.clear();
    for (let i = 0; i < 20; i += 1) W.step(0.05);
  }
  const w = W.walker;
  return { x: w.x, z: w.z, feet: w.feet, kind: w.kind, group: w.group, lowest };
}, [from, legs]);

test('an L stair with a landing carries you up and down, from the basement to the second floor', async ({ page: p }) => {
  const errors = await viewer(p);
  await p.setInputFiles('#file', TIMBER);
  await p.waitForFunction(() => DraftViewer.state.faces.some(f => f.kind === 'landing' && f.pts.some(q => q.y > 2)));
  // Main floor up the first flight, across the landing, up to the 2ND FL.
  const up = await walkLegs(p, { x: -3.3, y: 0, z: -10, kind: 'floor', group: 'L3' }, [[0, 1.5], [90, 5]]);
  expect(up).toMatchObject({ kind: 'floor', group: 'L5' });
  expect(up.feet).toBeCloseTo(9.32, 1);
  expect(up.lowest).toBeGreaterThan(-0.01);
  // Basement up to the main floor.
  const fromBasement = await walkLegs(p, { x: -3.6, y: -9.23, z: -10, kind: 'slab', group: 'fdn' }, [[0, 1.5], [90, 4]]);
  expect(fromBasement).toMatchObject({ kind: 'floor', group: 'L3' });
  expect(fromBasement.feet).toBeCloseTo(0, 2);
  // Second floor back down to the main floor, never lower.
  const down = await walkLegs(p, { x: -20, y: 9.32, z: -17, kind: 'floor', group: 'L5' }, [[270, 4], [180, 3]]);
  expect(down).toMatchObject({ kind: 'floor', group: 'L3' });
  expect(down.lowest).toBeGreaterThan(-0.01);
  await expect(p.locator('#status')).toContainText('MAIN FL');
  expect(errors).toEqual([]);
});

test('the edge of a stairwell holds you back like a rail: you do not drop to the stair below', async ({ page: p }) => {
  await viewer(p);
  await p.setInputFiles('#file', TIMBER);
  await p.waitForFunction(() => DraftViewer.state.faces.some(f => f.kind === 'landing' && f.pts.some(q => q.y > 2)));
  // On the 2ND FL just north of the well, walking into it: the stair is 4 ft down.
  const edge = await walkLegs(p, { x: -8, y: 9.32, z: -13.8, kind: 'floor', group: 'L5' }, [[0, 3]]);
  expect(edge).toMatchObject({ kind: 'floor', group: 'L5' });
  expect(edge.lowest).toBeCloseTo(9.32, 1);
  expect(edge.z).toBeGreaterThan(-16);   // the well starts at -15.3; feet reach half a foot over
});

// jb, 29 Nov 2026: tilt the view "15degrees upward or 15degree downward"
// (30 Nov: "make the head angle 8 degree rather than 15 degree")
// on the stairs, starting "about 1-6 back" from the first step, full "by 0
// ft", level again on the floor, and "if they move back tilt back ... to
// original location". Up is a negative pitch.
test('the eye tilts 8 degrees up or down on a stair, from 1\'-6" before the first step, and back to your own look off it', async ({ page: p }) => {
  await viewer(p);
  await p.setInputFiles('#file', TIMBER);
  await p.waitForFunction(() => DraftViewer.state.faces.some(f => f.kind === 'landing' && f.pts.some(q => q.y > 2)));
  const trace = (from, legs, look = 0) => p.evaluate(([from, legs, look]) => {
    const W = DraftViewerWalk;
    if (!W.walker.on) W.start();
    W.standAt(from.x, from.y, from.z, from.kind, from.group); W.step(0);
    W.walker.pitch = look;
    const seen = [];
    for (const [key, yaw, secs] of legs) {
      if (yaw != null) W.walker.yaw = yaw;
      W.keys.add(key);
      for (let t = 0; t < secs; t += 0.05) {
        W.step(0.05);
        seen.push({ z: W.walker.z, x: W.walker.x, feet: W.walker.feet, kind: W.walker.kind, look: DraftViewer.state.camera ? W.walker.pitch + W.walker.tilt : 0, tilt: W.walker.tilt });
      }
      W.keys.clear();
      for (let i = 0; i < 10; i += 1) W.step(0.05);
      seen.push({ end: true, tilt: W.walker.tilt, kind: W.walker.kind, feet: W.walker.feet });
    }
    return seen;
  }, [from, legs, look]);
  // Up from the main floor: level until 1'-6" short of the first step (its
  // edge is at z = -12.5), the full 8 up on the stair, level on the 2ND FL.
  const up = await trace({ x: -3.3, y: 0, z: -9, kind: 'floor', group: 'L3' }, [['fwd', 0, 1.5], ['fwd', 90, 5]]);
  const floorBit = up.filter(s => !s.end && s.kind === 'floor' && s.feet < 1);
  floorBit.filter(s => s.z > -12.5 + 1.6 + 0.45).forEach(s => expect(s.tilt).toBeCloseTo(0, 5));
  expect(Math.min(...floorBit.map(s => s.tilt))).toBeLessThan(-4);
  up.filter(s => !s.end && s.kind === 'stair').forEach(s => expect(s.tilt).toBeCloseTo(-8, 5));
  expect(up[up.length - 1]).toMatchObject({ kind: 'floor' });
  expect(up[up.length - 1].tilt).toBeCloseTo(0, 5);
  // Down from the 2ND FL: 8 down on the flight, level at the foot.
  const down = await trace({ x: -20, y: 9.32, z: -17, kind: 'floor', group: 'L5' }, [['fwd', 270, 3.5], ['fwd', 180, 3]]);
  down.filter(s => !s.end && s.kind === 'stair').forEach(s => expect(s.tilt).toBeCloseTo(8, 5));
  expect(down[down.length - 1].tilt).toBeCloseTo(0, 5);
  // Step toward the stair and back: the eye goes back to your own look.
  const back = await trace({ x: -3.3, y: 0, z: -10.3, kind: 'floor', group: 'L3' }, [['fwd', 0, 0.3], ['back', null, 0.6]], -5);
  expect(Math.min(...back.filter(s => !s.end).map(s => s.look))).toBeLessThan(-7);
  expect(back[back.length - 1].tilt).toBeCloseTo(0, 5);
  expect(await p.evaluate(() => DraftViewerWalk.walker.pitch)).toBe(-5);
});

test('standing in a room, the walls beside you are drawn, cut at the eye rather than left out', async ({ page: p }) => {
  await viewer(p);
  await p.evaluate(() => { DraftViewerWalk.start(); DraftViewerWalk.standAt(-3, 0, 16.7, 'floor', 'L3'); DraftViewerWalk.walker.yaw = 90; DraftViewerWalk.step(0); });
  await p.evaluate(() => { DraftViewerWalk.keys.add('turnL'); DraftViewerWalk.step(0); DraftViewerWalk.keys.clear(); });
  await p.waitForTimeout(300);
  // The left and right edges of the picture are wall, not the stage colour
  // the old painter left where a wall ran back past the eye.
  const edges = await p.evaluate(() => {
    DraftViewer.state.painter.render(DraftViewer.state.camera, DraftViewer.LOOK);
    const c = document.getElementById('plain'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const bg = [0xdf, 0xe6, 0xee];
    const isBg = (x, y) => { const i = (y * c.width + x) * 4; return Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 12; };
    let bgCount = 0, n = 0;
    for (let y = Math.round(c.height * 0.3); y < c.height * 0.7; y += 5) { n += 2; if (isBg(2, y)) bgCount++; if (isBg(c.width - 3, y)) bgCount++; }
    return { bgCount, n };
  });
  expect(edges.bgCount).toBe(0);
});

// THE GLASS IS A MIRROR (jb, 28 Nov 2026): "when the guy is doing walkthrough
// looking up he should mostly see sky and cloud reflection", and "make it so
// when the user walks by the reflections will change based on his angle".
// The front windows of the fixture are at z = 30.8: the main floor's centred
// 4.9 ft up, the second floor's at 14.1.
test('a window reflects what lies along your line of sight: it slides as you walk by, and is sky when you look up', async ({ page: p }) => {
  await viewer(p);
  const r = await p.evaluate(() => {
    const G = DraftGlassReflection, M = DraftHouseMesh, st = DraftViewer.state;
    const centre = f => f.pts.reduce((a, q) => ({ x: a.x + q.x / f.pts.length, y: a.y + q.y / f.pts.length, z: a.z + q.z / f.pts.length }), { x: 0, y: 0, z: 0 });
    const pane = (group, y) => st.faces.find(f => f.kind === 'glass' && f.group === group
      && Math.abs(centre(f).x + 3) < 0.5 && Math.abs(centre(f).z - 30.8) < 0.5 && Math.abs(centre(f).y - y) < 0.5);
    const low = pane('L3', 4.9), high = pane('L5', 14.1);
    const at = (f, eye) => G.seenFrom(f.refl, M.normalOf(f.pts), f.pts[0], eye)(centre(f));
    // Standing on the ground in front of the house, eye 5'-6" up.
    const eye = { x: -3, y: -2.34375 + 5.5, z: 40 };
    const lowH = G.ease(at(low, eye)[1]), highH = G.ease(at(high, eye)[1]);
    // Five feet along the front: the same spot on the glass shows another part of the picture.
    const slid = at(low, { ...eye, x: 2 })[0] - at(low, eye)[0];
    // The colour up there, averaged along the picture.
    const sum = [0, 0, 0];
    for (let s = 0; s < G.FT_W; s += 0.5) G.at(s, highH).forEach((v, i) => { sum[i] += v; });

    // AND THE PAINTER USES IT: the upper pane alone on the stage, aimed at
    // from two sides. With the reflection off the glass is one flat colour
    // from both; with it on, the two views see different things in it.
    const painter = st.painter;
    painter.setFaces([high]);
    const C = centre(high);
    const px = (cam, look) => {
      painter.render({ target: C, dist: 12, fov: 65, ...cam }, { ...DraftViewer.LOOK, ...look }, { W: 200, H: 200 });
      const d = document.getElementById('plain').getContext('2d').getImageData(95, 95, 10, 10).data;
      const m = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) { m[0] += d[i] / 100; m[1] += d[i + 1] / 100; m[2] += d[i + 2] / 100; }
      return m;
    };
    const left = px({ yaw: -25, pitch: -5 }), right = px({ yaw: 25, pitch: -5 });
    const leftOff = px({ yaw: -25, pitch: -5 }, { textures: false }), rightOff = px({ yaw: 25, pitch: -5 }, { textures: false });
    const lookUp = px({ yaw: 0, pitch: -45 });
    painter.setFaces(st.faces);
    DraftViewer.redraw();
    return { lowH, highH, slid, sky: sum.map(v => v / (G.FT_W * 2)), left, right, leftOff, rightOff, lookUp };
  });
  // Looking straight across at the main-floor window: trees and shrubs.
  expect(r.lowH).toBeLessThan(18);
  // Looking up at the second-floor window from the ground: well up in the sky.
  expect(r.highH).toBeGreaterThan(30);
  expect(r.sky[2]).toBeGreaterThan(r.sky[1]);
  // Walking 5 ft along shifts the picture in the glass by far more than 5 ft.
  expect(Math.abs(r.slid)).toBeGreaterThan(10);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  expect(dist(r.leftOff, r.rightOff)).toBeLessThan(2);
  expect(dist(r.left, r.right)).toBeGreaterThan(4);
  // From below, the pane is sky: blue leads green.
  expect(r.lookUp[2]).toBeGreaterThan(r.lookUp[1]);
});

// jb, 29 Nov 2026: "allow the user to continue to walk backwards as if
// there were a surface beyond the 'site plan' rectangle at the same height".
test('outside, you walk on past the edge of the grass at the same height, and back again', async ({ page: p }) => {
  await viewer(p);
  await p.setInputFiles('#file', TIMBER);
  await p.waitForFunction(() => DraftViewer.state.faces.some(f => f.kind === 'landing' && f.pts.some(q => q.y > 2)));
  const r = await p.evaluate(() => {
    const g = DraftViewer.state.faces.filter(f => f.kind === 'ground');
    const zs = g.flatMap(f => f.pts.map(q => q.z)), y = g[0].pts[0].y, edge = Math.max(...zs);
    const W = DraftViewerWalk;
    W.start(); W.standAt(-20, y, edge - 3, 'ground', 'ground'); W.walker.yaw = 0;
    W.keys.add('back'); for (let t = 0; t < 4; t += 0.05) W.step(0.05); W.keys.clear();
    const out = { z: W.walker.z, feet: W.walker.feet, kind: W.walker.kind };
    W.keys.add('fwd'); for (let t = 0; t < 4; t += 0.05) W.step(0.05); W.keys.clear();
    return { y, edge, out, back: { z: W.walker.z, feet: W.walker.feet } };
  });
  expect(r.out.z).toBeGreaterThan(r.edge + 10);
  expect(r.out.feet).toBeCloseTo(r.y, 5);
  expect(r.out.kind).toBe('ground');
  expect(r.back.z).toBeLessThan(r.edge - 2);
  expect(r.back.feet).toBeCloseTo(r.y, 5);
});

// jb, 30 Nov 2026: "put that button over the actual 3D screen at the bottom
// at the same height as the bone button, but to the right of the bone button
// about halfway to the blue bar (centered between) so the user will notice
// it more"; then "put WALK / DRONE on one button same button just go back
// and forth" and "light up the word being used at the time".
test('WALK / DRONE sits on the picture, level with the bone, halfway from the bone to the right bar, clear of the thumb pad', async ({ page: p }) => {
  for (const size of [{ width: 1366, height: 680 }, { width: 1024, height: 768 }, { width: 390, height: 800 }, { width: 360, height: 740 }, { width: 320, height: 640 }]) {
    await p.setViewportSize(size);
    await viewer(p);
    const walk = p.locator('#walk');
    await expect(walk).toHaveText('WALKDRONE');
    await expect(walk).toBeEnabled();
    // jb: "light up the word being used at the time": DRONE lit out here.
    const gold = 'rgb(240, 180, 41)';
    const bg = sel => p.locator(sel).evaluate(e => getComputedStyle(e).backgroundColor);
    expect(await bg('#walk .wm-drone')).toBe(gold);
    expect(await bg('#walk .wm-walk')).not.toBe(gold);
    const stage = await p.locator('#stage').boundingBox();
    const w = await walk.boundingBox();
    const bone = await p.locator('#bone-foot').boundingBox();
    // On the picture, not in a side bar.
    expect(w.x).toBeGreaterThanOrEqual(stage.x);
    expect(w.x + w.width).toBeLessThanOrEqual(stage.x + stage.width);
    if (size.width >= 820) {
      // jb, 3 Dec 2026: the bone moved to the foot of the right bar; the
      // button keeps its spot on the picture, left of the bone.
      expect(w.x + w.width).toBeLessThan(bone.x);
    } else {
      // Level with the bone: middles within 2px.
      expect(Math.abs((w.y + w.height / 2) - (bone.y + bone.height / 2))).toBeLessThanOrEqual(2);
      // Right of the bone.
      expect(w.x).toBeGreaterThan(bone.x + bone.width);
    }
    // On a wide picture, centred halfway between the bone and the right bar.
    if (size.width >= 820) {
      const want = stage.x + stage.width * 0.75;
      expect(Math.abs(w.x + w.width / 2 - want)).toBeLessThanOrEqual(2);
    }
    // Pressing it walks, and the thumb pad that comes up does not run under it.
    await walk.click();
    await expect(p.locator('#walk-pad')).toBeVisible();
    await expect(walk).toHaveClass(/lit/);
    expect(await bg('#walk .wm-walk')).toBe(gold);
    expect(await bg('#walk .wm-drone')).not.toBe(gold);
    // The pad is round: the button's nearest corner stays outside its rim.
    const pad = await p.locator('#walk-pad').boundingBox();
    const cx = pad.x + pad.width / 2, cy = pad.y + pad.height / 2;
    const nx = Math.max(w.x, Math.min(cx, w.x + w.width)), ny = Math.max(w.y, Math.min(cy, w.y + w.height));
    expect(Math.hypot(nx - cx, ny - cy)).toBeGreaterThan(pad.width / 2);
    // The hint text at the bottom left never reaches it.
    await walk.click();
    await expect(p.locator('#walk-pad')).toBeHidden();
    expect(await bg('#walk .wm-drone')).toBe(gold);
    const help = p.locator('#help');
    if (await help.isVisible()) {
      const h = await help.boundingBox();
      expect(h.x + h.width).toBeLessThan(w.x);
    }
  }
});

test('the bone sits by itself at the foot of the right bar, centred across it, well below NOTEPAD (jb, 3 Dec 2026)', async ({ page: p }) => {
  // "place the BONE button in the center bottom on the right blue bar (under
  // notes but way down at the very bottom by itself".
  for (const size of [{ width: 1366, height: 768 }, { width: 1366, height: 680 }, { width: 1024, height: 768 }, { width: 1920, height: 1080 }]) {
    await p.setViewportSize(size);
    await viewer(p);
    const bar = await p.locator('#tools').boundingBox();
    const bone = await p.locator('#bone-foot').boundingBox();
    const notes = await p.locator('#pad-tab').boundingBox();
    expect(Math.abs((bone.x + bone.width / 2) - (bar.x + bar.width / 2))).toBeLessThanOrEqual(2);
    expect(bone.y + bone.height).toBeLessThanOrEqual(bar.y + bar.height);
    expect(bar.y + bar.height - (bone.y + bone.height)).toBeLessThan(24);
    expect(bone.y - (notes.y + notes.height)).toBeGreaterThan(40);
    // Still the bone under the pointer, and a press opens the bones card on the picture.
    const top = await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest('#bone-foot'), [bone.x + bone.width / 2, bone.y + bone.height / 2]);
    expect(top).toBe(true);
    await p.locator('#bone-foot').click();
    await expect(p.locator('#spend')).toBeVisible();
    const card = await p.locator('#spend').boundingBox();
    const stage = await p.locator('#stage').boundingBox();
    expect(card.x).toBeGreaterThanOrEqual(stage.x);
    expect(card.x + card.width).toBeLessThanOrEqual(stage.x + stage.width);
  }
});
