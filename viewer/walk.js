// THE WALKTHROUGH -- stand in the house at eye height and walk round it.
//
// jb, 28 Nov 2026: "would it be possible to have a 'walkthough where the
// user camera is placed on about 6ft above groundlevel and he can 'walk'
// through the house and rise up using the staircase etc ?" ... "ok go ahead
// lets try it".
//
// WALK puts you out in front of the house, looking at the front door (see
// WHERE YOU START below), the eye 5'-6" over your feet (a 6 ft person's
// eyes). Then:
//   W / S or the up and down arrows   walk forward and back
//   A / D                             step sideways
//   the left and right arrows         turn
//   drag                              grab the view and pull it round
//   Shift                             walk faster
//   the thumb pad (bottom centre,     walk on a tablet; push it to the side and
//     its foot under the bone)        you turn that way; drag elsewhere looks
//   Esc, or WALK again                back to turning the house round
//
// THE HOUSE HOLDS YOU UP AND STOPS YOU. It is read from the same faces the
// painters draw (house-mesh.js), all of them, whichever levels are hidden:
//   - you stand on the highest floor, slab, stair tread, deck or ground
//     under you that you can step onto: a stair's rise (STEP_UP), or a
//     door's sill height off the ground outside (STEP_UP_GROUND), since
//     entry steps are not drawn. Lower than you, you go down to it -- the
//     next tread or landing -- but never more than STEP_DOWN at once: a
//     stairwell's edge, a stair's open side or a deck's edge holds you back
//     like a rail, so you cannot fall through to the floor below.
//   - a stair's landing is stood on like a tread. (jb, 29 Nov 2026: "i
//     tried to go to the 2nd floor and then i fell into the basement" --
//     TIMBERHOUSE's L stairs, one over the other: the main stair's landing
//     was not walkable, so you dropped through it and down the basement
//     stair's well to the FOUNDATION.)
//   - walls, their finish, foundation walls, posts and glass stop you, cut
//     at your knees, chest and head, so you pass under a door's head and
//     through its opening, not through the wall beside it or a window over
//     a sill. Doors and garage doors stand open: you walk through them.
//
// The camera is the viewer's own (viewer-camera.js) with the target a foot
// in front of the eye, so both painters, TAKE PHOTO and EXPORT need nothing
// new. While you move, the plain painter draws a half-size picture and
// sharpens it when you stop (viewer.js state.lowRes), so jb's PC keeps up.
(function () {
  'use strict';
  if (window.DraftViewerWalk) return;

  const $ = id => document.getElementById(id);
  const V = () => window.DraftViewer;

  const EYE = 5.5;              // feet over the floor
  const RADIUS = 0.9;           // feet: how close a wall lets you come
  const STEP_UP = 1.0;          // a stair's rise, with room to spare
  const STEP_UP_GROUND = 3.0;   // from grade, up through a door with no steps drawn
  const STEP_DOWN = 3.0;        // the most you go down in one step; more is a rail
  // jb, 3 Dec 2026: "walk about 25% faster" (was 4.5).
  // jb, 5 Dec 2026: "lets try 50% faster for walking speed": 5.6 -> 8.4.
  const WALK_FPS = 8.4;         // feet a second
  const RUN_FPS = 11;
  const TURN_DPS = 100;         // degrees a second on the arrow keys
  // jb, 29 Nov 2026: "can it also cause the guy to start turning in the
  // direction as he moves to the side" ... "forward to the side a bit would
  // go forward and angle a bit slowly turn". The thumb pad steers: push it
  // sideways and you turn that way, faster the further over it goes (a bit
  // over turns slowly, all the way over at PAD_TURN_DPS), and you
  // still step sideways, at half the pace (until 30 Nov, below). A / D stay a plain sidestep.
  const PAD_DEAD = 0.1;         // a thumb's wobble off straight ahead does not turn you
  // jb, 29 Nov 2026, after trying it: "turns too fast, can you make it just
  // turn a tiny bit at a time". A quarter of the arrow keys' rate, right over.
  // "i want to try to make it like a guy walking how he would turn": the
  // turn eases in over about half a second and eases out when you let go,
  // the way a person leans into a turn, rather than snapping round.
  // jb, 3 Dec 2026: "increase the spead of turning about 50% faster ...
  // (i might want even faster)": 25 -> 37.5, easing kept. This one number
  // sets how fast the pad turns you, right over.
  // jb, 5 Dec 2026: "even faster about 75% faster for turning": 37.5 -> 65.6,
  // easing kept.
  const PAD_TURN_DPS = 65.6;
  const PAD_TURN_EASE = 0.35;   // seconds for the turn to come most of the way up to speed
  // jb, 30 Nov 2026: "for the joystick, he can only go FORWARD and BACKWARD,
  // if he presses to the side he will slow down and start to turn (in spot,
  // not advancing)". So the pad no longer sidesteps: up and down walk, and
  // the further over it goes the more the walk gives way to the turn, until
  // right over you stand and turn on the spot. A / D still step sideways.
  const RISE_FPS = 7;           // how fast the eye climbs a step
  const FALL_FPS = 16;          // and drops
  // A DRAG GRABS THE VIEW (jb, 3 Dec 2026): "grab a spot and move it around
  // on the screen (rather than the inverted move)". The spot under the
  // pointer follows it, like dragging a street-view picture: drag right and
  // the scene goes right (you turn left), drag down and it comes down (you
  // look up). Degrees per pixel come from the lens, so the grabbed spot stays
  // about under the pointer (exact at the middle of the screen).
  const lookDegPx = heightPx => 2 * Math.tan(rad(walkLens() / 2)) / Math.max(heightPx, 1) * 180 / Math.PI;
  const FOV = 65;
  const LEAD = 1;               // feet from the eye to the camera's target
  // THE EYE FOLLOWS THE STAIR (jb, 29 Nov 2026): "when a guy comes towards
  // the stairs ... tilt his view up a bit maybe 15degrees upward or 15degree
  // downward when he approached and climbs down the stairs and then go back
  // to level view at the top or bottom tread when he is onto the floor level
  // again" ... "before he hits the first stair about 1-6 back start to tilt
  // at top and bottom and then full tilt by 0 ft when he hits the first
  // step" ... "if they move back tilt back".
  // On a floor, facing a stair's first step (up or down) TILT_START or
  // closer, the eye tilts by how near you are: level at 1'-6", the full
  // TILT_DEG at the step, and back as you back away. On the stair it stays
  // tilted, up or down by the tread LOOK_AHEAD in front of you (across a
  // landing it keeps what it had), and levels again once you are on the
  // floor. A drag to look adds to it.
  // jb, 30 Nov 2026: "when he goes up and down stairs can we make the head
  // angle 8 degree rather than 15 degree".
  const TILT_DEG = 8;
  const TILT_START = 1.5;
  const TILT_DPS = 90;          // how fast the eye follows (walking asks ~45)
  const LOOK_AHEAD = 2.5;

  const WALK_KINDS = new Set(['floor', 'slab', 'stair', 'landing', 'ground', 'deck']);
  // A landing is part of the stair: a stair's rise up from it, "on the stairs".
  const walkKind = k => (k === 'landing' ? 'stair' : k);
  const BLOCK_KINDS = new Set(['wall', 'finish', 'garageWall', 'foundation', 'glass', 'post', 'railing']);

  const rad = d => d * Math.PI / 180;

  // ── THE HOUSE AS FLOORS AND WALLS ──────────────────────────────────────
  let index = null;   // { faces, walk:[...], block:[...] }

  function buildIndex(faces) {
    const M = window.DraftHouseMesh;
    const walk = [], block = [];
    faces.forEach(f => {
      if (!f.pts || f.pts.length < 3) return;
      const n = M.normalOf(f.pts);
      const xs = f.pts.map(p => p.x), zs = f.pts.map(p => p.z), ys = f.pts.map(p => p.y);
      const box = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
      if (WALK_KINDS.has(f.kind) && n.y > 0.6) {
        const p0 = f.pts[0];
        walk.push({ f, n, d: n.x * p0.x + n.y * p0.y + n.z * p0.z, poly: f.pts.map(p => [p.x, p.z]), box, group: f.group, kind: walkKind(f.kind) });
      } else if (BLOCK_KINDS.has(f.kind) && Math.abs(n.y) < 0.25) {
        const hl = Math.hypot(n.x, n.z) || 1;
        const axis = { x: -n.z / hl, z: n.x / hl };   // along the wall, level
        const o = f.pts[0];
        block.push({ pts: f.pts, axis, o, y0: Math.min(...ys), y1: Math.max(...ys), box, nrm: { x: n.x / hl, z: n.z / hl },
          rail: f.kind === 'railing' });
      }
    });
    return { faces, walk, block };
  }
  const ensureIndex = () => {
    const faces = V().state.faces;
    if (!index || index.faces !== faces) index = buildIndex(faces);
    return index;
  };

  const inPoly = (poly, x, z) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, zi] = poly[i], [xj, zj] = poly[j];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  };

  // The surface you would stand on at (x, z): the highest one no more than
  // `up` over your feet. null where there is nothing at all (off the world).
  //
  // A surface too high to step onto but under your head is a floor edge you
  // would walk into (a landing's side, a floor over a crawlspace): that is
  // `blocked`, so you are stopped rather than walking on underneath it.
  //
  // Feet are not a point: the surface is looked for under the middle of you
  // and half a foot round, the highest wins, so a sliver of gap between a
  // top tread and the floor's edge is stepped over, not fallen through.
  const FOOT = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]];
  function floorAt(x, z, feet, up, ring = FOOT) {
    let best = null, blocked = false;
    for (const w of ensureIndex().walk) {
      if (x < w.box.x0 - 0.5 || x > w.box.x1 + 0.5 || z < w.box.z0 - 0.5 || z > w.box.z1 + 0.5) continue;
      ring.forEach(([ox, oz], i) => {
        const px = x + ox, pz = z + oz;
        if (!inPoly(w.poly, px, pz)) return;
        const y = (w.d - w.n.x * px - w.n.z * pz) / w.n.y;
        if (y > feet + up + 0.01) { if (i === 0 && y < feet + EYE + 0.3) blocked = true; return; }
        if (!best || y > best.y + 1e-6) best = { y, group: w.group, kind: w.kind };
      });
    }
    return best ? { ...best, blocked } : null;
  }

  // The walls round (x, z) at your knee, chest and head, as level segments.
  function wallsNear(x, z, feet, up) {
    const hs = [feet + up + 0.15, feet + 3.2, feet + EYE + 0.2];
    const reach = RADIUS + 1;
    const segs = [];
    for (const b of ensureIndex().block) {
      if (x < b.box.x0 - reach || x > b.box.x1 + reach || z < b.box.z0 - reach || z > b.box.z1 + reach) continue;
      // A RAILING (jb, 30 Nov 2026: WALK stops at the rail) is cut wherever
      // it stands between your knee and your eye -- a guard is lower than
      // a wall, and a lowered top rail or a stair's 3'-0" would pass under
      // the knee and chest cuts. One under your feet is a floor below.
      let cuts = hs;
      if (b.rail) {
        const lo = Math.max(b.y0, feet + 0.3), hi = Math.min(b.y1, feet + EYE);
        if (!(hi > lo)) continue;
        cuts = [(lo + hi) / 2];
      } else if (b.y1 < hs[0] || b.y0 > hs[2]) continue;
      cuts.forEach(h => {
        if (h < b.y0 || h > b.y1) return;
        const us = [];
        const P = b.pts;
        for (let i = 0; i < P.length; i += 1) {
          const a = P[i], c = P[(i + 1) % P.length];
          if ((a.y > h) === (c.y > h)) continue;
          const t = (h - a.y) / (c.y - a.y);
          const px = a.x + (c.x - a.x) * t, pz = a.z + (c.z - a.z) * t;
          us.push((px - b.o.x) * b.axis.x + (pz - b.o.z) * b.axis.z);
        }
        us.sort((p, q) => p - q);
        for (let i = 0; i + 1 < us.length; i += 2) {
          if (us[i + 1] - us[i] < 1e-6) continue;
          segs.push({
            ax: b.o.x + b.axis.x * us[i], az: b.o.z + b.axis.z * us[i],
            bx: b.o.x + b.axis.x * us[i + 1], bz: b.o.z + b.axis.z * us[i + 1], nrm: b.nrm,
          });
        }
      });
    }
    return segs;
  }

  // Push the point (x, z) out of every wall it is closer to than RADIUS.
  function pushOut(x, z, segs, fromX, fromZ) {
    for (let iter = 0; iter < 4; iter += 1) {
      let moved = false;
      for (const s of segs) {
        const dx = s.bx - s.ax, dz = s.bz - s.az;
        const L2 = dx * dx + dz * dz || 1e-9;
        const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / L2));
        const cx = s.ax + dx * t, cz = s.az + dz * t;
        let ox = x - cx, oz = z - cz;
        let d = Math.hypot(ox, oz);
        if (d >= RADIUS) continue;
        if (d < 1e-6) {
          // On the line: out to the side you came from.
          const side = (fromX - cx) * s.nrm.x + (fromZ - cz) * s.nrm.z >= 0 ? 1 : -1;
          ox = s.nrm.x * side; oz = s.nrm.z * side; d = 1e-6;
          x = cx + ox * RADIUS; z = cz + oz * RADIUS;
        } else {
          x = cx + ox / d * RADIUS; z = cz + oz / d * RADIUS;
        }
        moved = true;
      }
      if (!moved) break;
    }
    return { x, z };
  }

  // A wall crossed outright between two points (a fast step, a thin wall).
  function crosses(x0, z0, x1, z1, segs) {
    for (const s of segs) {
      const d1x = x1 - x0, d1z = z1 - z0, d2x = s.bx - s.ax, d2z = s.bz - s.az;
      const den = d1x * d2z - d1z * d2x;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((s.ax - x0) * d2z - (s.az - z0) * d2x) / den;
      const u = ((s.ax - x0) * d1z - (s.az - z0) * d1x) / den;
      if (t > 0 && t <= 1 && u >= 0 && u <= 1) return true;
    }
    return false;
  }

  // ── THE WALKER ─────────────────────────────────────────────────────────
  const walker = { on: false, x: 0, z: 0, feet: 0, ground: 0, kind: null, group: null, yaw: 0, pitch: 0, tilt: 0, tiltTo: 0, orbit: null };

  // On a stair, a stair's rise. Anywhere else a bigger step: entry steps
  // and the garage's steps up into the house are not drawn, so a sill up
  // to 3 ft is stepped onto.
  const stepUp = () => (walker.kind === 'stair' ? STEP_UP : STEP_UP_GROUND);

  // The LENS slider's walking lens (lens.js), FOV until it is moved.
  const walkLens = () => { const l = V().state.lens; return l && l.walk > 0 ? l.walk : FOV; };

  function cameraOf() {
    const eye = { x: walker.x, y: walker.feet + EYE, z: walker.z };
    const pitch = Math.max(-80, Math.min(80, walker.pitch + walker.tilt));
    const cp = Math.cos(rad(pitch)), sp = Math.sin(rad(pitch));
    const sy = Math.sin(rad(walker.yaw)), cy = Math.cos(rad(walker.yaw));
    return {
      target: { x: eye.x - LEAD * cp * sy, y: eye.y - LEAD * sp, z: eye.z - LEAD * cp * cy },
      yaw: walker.yaw, pitch, dist: LEAD, fov: walkLens(),
    };
  }

  function levelName(group) {
    const g = (V().state.groups || []).find(x => x.id === group);
    return g ? g.name : group === 'ground' ? 'GROUND' : '';
  }

  function sayWhere() {
    const where = walker.kind === 'ground' ? 'outside, on the ground' : walker.kind === 'stair' ? `on the stairs${levelName(walker.group) ? ` (${levelName(walker.group)})` : ''}` : `on ${levelName(walker.group) || 'the floor'}`;
    V().setStatus(`WALKING ${where}. W/S or arrows walk, A/D step aside, drag to look, Shift goes faster, Esc stops.`);
    document.body.dataset.walkOn = walker.kind || '';
  }

  function show() {
    const v = V();
    v.state.camera = cameraOf();
    v.redraw();
  }

  // Stand at a spot, looking the way walker.yaw already points.
  function standAt(x, y, z, kind, group) {
    walker.x = x; walker.z = z; walker.feet = y; walker.ground = y;
    walker.kind = kind; walker.group = group;
    walker.pitch = 0; walker.tilt = 0; walker.tiltTo = 0; padTurn = 0;
    walker.on = true;
    document.body.dataset.walking = '1';
    $('walk-pad').hidden = false;
    sayWhere();
    show();
  }

  // ── WHERE YOU START: OUT FRONT, FACING THE FRONT DOOR ──────────────────
  //
  // jb, 29 Nov 2026: "for the walkthrough, rather than the user picking a
  // point let move the camera to in front of the house looking towards the
  // front door and he can start to walk from there" ... "when they press
  // the walk button".
  //
  // THE FRONT is E1's side, which follows HOUSE ROTATE (viewer.js frontYaw).
  // THE FRONT DOOR is an outside door -- a swinging one (walk-doors.js tags
  // its leaves), not a garage door -- with a house floor on one side and
  // the ground, a deck or nothing on the other. Of those that face the
  // front (within about 45 degrees), the one furthest forward; two level
  // with each other, the one nearer the middle of the house. None facing
  // the front: the outside door that faces most nearly that way (a side
  // door). No outside door at all: the middle of the front.
  //
  // You stand STAND_FT out from it, on the ground (or the porch deck, or
  // past the grass at grade), looking straight at it; nearer if that spot
  // is in the house (a door in an inside corner of an L).
  const STAND_FT = 25;
  const SPARE_FT = 15;
  const PROBE_FT = 3;
  const INDOOR = new Set(['floor', 'slab', 'stair']);
  const CENTRE_RING = [[0, 0]];

  function frontDir() {
    const v = V();
    const yaw = v.frontYaw ? v.frontYaw() : 0;
    return { x: Math.sin(rad(yaw)), z: Math.cos(rad(yaw)), yaw };
  }

  // The grade: the ground's own height, where there is ground.
  function gradeY() {
    const g = ensureIndex().walk.find(w => w.kind === 'ground');
    if (!g) return null;
    const cx = (g.box.x0 + g.box.x1) / 2, cz = (g.box.z0 + g.box.z1) / 2;
    return (g.d - g.n.x * cx - g.n.z * cz) / g.n.y;
  }

  // Every outside door: its middle, the way out, and its sill.
  function outsideDoors() {
    const seen = new Set(), out = [];
    ensureIndex().faces.forEach(f => {
      const sv = f && f.swing;
      if (!sv || !sv.door || sv.mode === 'lift' || seen.has(sv.door)) return;
      seen.add(sv.door);
      const d = sv.door;
      const L = Math.hypot(d.bx - d.ax, d.bz - d.az);
      if (!(L > 1e-6)) return;
      const mx = (d.ax + d.bx) / 2, mz = (d.az + d.bz) / 2;
      const nx = -(d.bz - d.az) / L, nz = (d.bx - d.ax) / L;
      const side = sg => {
        const hit = floorAt(mx + nx * PROBE_FT * sg, mz + nz * PROBE_FT * sg, d.y0, 0.5, CENTRE_RING);
        return !!(hit && INDOOR.has(hit.kind));
      };
      const inA = side(1), inB = side(-1);
      if (inA === inB) return;   // between two rooms, or standing alone
      const sg = inA ? -1 : 1;
      out.push({ x: mx, z: mz, ox: nx * sg, oz: nz * sg, y0: d.y0, width: L });
    });
    return out;
  }

  function frontDoor() {
    const F = frontDir();
    const doors = outsideDoors().map(d => ({ ...d, facing: d.ox * F.x + d.oz * F.z, ahead: d.x * F.x + d.z * F.z }));
    if (!doors.length) return null;
    const b = V().state.bounds;
    const cx = b ? (b.lo.x + b.hi.x) / 2 : 0, cz = b ? (b.lo.z + b.hi.z) / 2 : 0;
    const across = d => Math.abs((d.x - cx) * F.z - (d.z - cz) * F.x);
    const front = doors.filter(d => d.facing > 0.7);
    if (front.length) {
      front.sort((p, q) => (Math.abs(p.ahead - q.ahead) > 2 ? q.ahead - p.ahead : across(p) - across(q)));
      return front[0];
    }
    doors.sort((p, q) => q.facing - p.facing);
    return doors[0];
  }

  // Where to stand when WALK is pressed: some of DISTS feet out
  // along (ox, oz) from (x, z), the furthest of DISTS that is on the ground
  // or a deck (not in the house, not past the grass); else, past the grass
  // at grade, the one nearest SPARE_FT out.
  function standOut(x, z, ox, oz, from, dists) {
    const grade = gradeY();
    let spare = null;
    for (const dist of dists) {
      const px = x + ox * dist, pz = z + oz * dist;
      const hit = floorAt(px, pz, from, 0.5, CENTRE_RING);
      if (hit && INDOOR.has(hit.kind)) continue;
      if (hit && !hit.blocked) return { x: px, y: hit.y, z: pz, kind: hit.kind, group: hit.group };
      // Past the grass, at grade: kept as a spare, the one nearest SPARE_FT.
      if (!spare || Math.abs(dist - SPARE_FT) < Math.abs(spare.dist - SPARE_FT)) spare = { dist, x: px, y: grade != null ? grade : from, z: pz, kind: 'ground', group: 'ground' };
    }
    if (!spare) return null;
    const { dist, ...at } = spare;
    return at;
  }

  function frontSpot() {
    const door = frontDoor();
    if (door) {
      const at = standOut(door.x, door.z, door.ox, door.oz, door.y0, [STAND_FT, 20, 15, 12, 9, 6, 4]);
      if (at) return { ...at, yaw: (Math.atan2(door.ox, door.oz) * 180 / Math.PI + 360) % 360, door };
    }
    // No outside door: the middle of the front, looking square at it.
    const F = frontDir();
    const b = V().state.bounds;
    const lo = b ? b.lo : { x: 0, y: 0, z: 0 }, hi = b ? b.hi : { x: 0, y: 0, z: 0 };
    const cx = (lo.x + hi.x) / 2, cz = (lo.z + hi.z) / 2;
    const reach = Math.abs(F.x) * (hi.x - lo.x) / 2 + Math.abs(F.z) * (hi.z - lo.z) / 2;
    const grade = gradeY();
    const from = (grade != null ? grade : lo.y) + 1;
    // Out from the middle of the front of everything drawn.
    const fx = cx + F.x * reach, fz = cz + F.z * reach;
    const at = standOut(fx, fz, F.x, F.z, from, [STAND_FT, 22, 20, 18, 15, 12])
      || { x: fx + F.x * STAND_FT, y: from - 1, z: fz + F.z * STAND_FT, kind: 'ground', group: 'ground' };
    return { ...at, yaw: F.yaw, door: null };
  }

  // ── BACK WHERE YOU LEFT OFF (jb, 3 Dec 2026) ───────────────────────────
  //
  // "save the location of a user so if they leave and come back they will
  // be in the same location": WALK puts you back where you last stood in
  // this house, looking the same way (spot-memory.js keeps it). The spot
  // must still be on the house: standing on a floor, a stair or the ground
  // (or out past the grass, within reach of the house). A house redrawn
  // since, with no floor there now, starts you out front instead.
  const REACH_FT = 150;
  function keptSpot() {
    const S = window.DraftViewerSpots;
    const s = S && S.walk(V().state);
    if (!s) return null;
    const b = V().state.bounds;
    if (b && (s.x < b.lo.x - REACH_FT || s.x > b.hi.x + REACH_FT || s.z < b.lo.z - REACH_FT || s.z > b.hi.z + REACH_FT)) return null;
    const under = floorAt(s.x, s.z, s.feet, STEP_UP_GROUND);
    const pitch = Math.max(-80, Math.min(80, s.pitch));
    if (under && !under.blocked && Math.abs(under.y - s.feet) <= STEP_UP_GROUND) {
      return { x: s.x, y: under.y, z: s.z, kind: under.kind, group: under.group, yaw: s.yaw, pitch };
    }
    if (s.kind === 'ground') return { x: s.x, y: s.feet, z: s.z, kind: 'ground', group: 'ground', yaw: s.yaw, pitch };
    return null;
  }

  function start() {
    const v = V();
    if (!v.state.shown || !v.state.shown.length) return;
    if (walker.on) { stop(); return; }
    v.closeOthers && v.closeOthers('');
    walker.orbit = v.state.camera;
    $('walk').classList.add('lit');
    const at = keptSpot() || frontSpot();
    walker.yaw = at.yaw;
    standAt(at.x, at.y, at.z, at.kind, at.group);
    if (at.pitch) { walker.pitch = at.pitch; show(); }
  }

  // RESET while walking (spot-memory.js): out front, facing the front door.
  function startFront() {
    if (!walker.on) return;
    const at = frontSpot();
    walker.yaw = at.yaw;
    standAt(at.x, at.y, at.z, at.kind, at.group);
  }

  function stop() {
    const v = V();
    const was = walker.on;
    walker.on = false;
    keys.clear(); pad.active = false; padTurn = 0;
    $('walk').classList.remove('lit');
    $('walk-pad').hidden = true;
    document.body.dataset.walking = '';
    if (was && walker.orbit) { v.state.camera = walker.orbit; v.state.lowRes = false; v.redraw(); }
    if (was) v.setStatus(`${v.state.name}: turning the house round again.`);
  }

  // ── MOVING ─────────────────────────────────────────────────────────────
  const keys = new Set();
  const pad = { active: false, id: null, cx: 0, cy: 0, dx: 0, dy: 0 };
  let last = 0, ticking = false, sharpen = null;
  let padTurn = 0;   // degrees a second the thumb pad is turning you now (eased)

  const moving = () => keys.has('fwd') || keys.has('back') || keys.has('left') || keys.has('right') || keys.has('turnL') || keys.has('turnR')
    || (pad.active && (Math.abs(pad.dx) > 0.08 || Math.abs(pad.dy) > 0.08)) || padTurn !== 0 || Math.abs(walker.feet - walker.ground) > 0.005
    || Math.abs(walker.tilt - walker.tiltTo) > 0.05;

  function blur() {
    const v = V();
    v.state.lowRes = true;
    clearTimeout(sharpen);
    sharpen = setTimeout(() => { v.state.lowRes = false; v.redraw(); }, 180);
  }

  // The tilt the stair asks for, facing (fx, fz). Up is a negative pitch.
  const CENTRE = [[0, 0]];
  const slopeOf = dy => (dy > 0.3 ? -TILT_DEG : dy < -0.3 ? TILT_DEG : 0);
  function stairTilt(fx, fz) {
    if (walker.kind === 'stair') {
      // On the flight: up or down by the tread ahead; a landing or the
      // floor at the top or foot ahead keeps what you have.
      const ax = walker.x + fx * LOOK_AHEAD, az = walker.z + fz * LOOK_AHEAD;
      if (crosses(walker.x, walker.z, ax, az, wallsNear(ax, az, walker.ground, STEP_UP_GROUND))) return walker.tiltTo;
      const ahead = floorAt(ax, az, walker.ground, STEP_UP_GROUND);
      const t = ahead && ahead.kind === 'stair' ? slopeOf(ahead.y - walker.ground) : 0;
      return t || walker.tiltTo;
    }
    // On a floor: the first step within TILT_START in front of your feet.
    const R = RADIUS * 0.5;   // your toes, just ahead of the middle of you
    for (let d = 0; d <= TILT_START + 1e-6; d += 0.125) {
      const ax = walker.x + fx * (d + R), az = walker.z + fz * (d + R);
      const ahead = floorAt(ax, az, walker.ground, STEP_UP_GROUND, CENTRE);
      if (!ahead || ahead.kind !== 'stair') continue;
      if (crosses(walker.x, walker.z, ax, az, wallsNear(ax, az, walker.ground, STEP_UP_GROUND))) return 0;
      const t = slopeOf(ahead.y - walker.ground);
      if (t) return t * (1 - d / TILT_START);
    }
    return 0;
  }

  // One step of dt seconds. Exposed for the spec, which walks without a clock.
  function step(dt) {
    if (!walker.on) return;
    const was = `${walker.kind}|${walker.group}`;
    const run = keys.has('run');
    const speed = run ? RUN_FPS : WALK_FPS;
    if (keys.has('turnL')) walker.yaw = (walker.yaw + TURN_DPS * dt) % 360;
    if (keys.has('turnR')) walker.yaw = (walker.yaw - TURN_DPS * dt + 360) % 360;
    let f = (keys.has('fwd') ? 1 : 0) - (keys.has('back') ? 1 : 0);
    let s = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    const over = pad.active ? Math.max(0, Math.abs(pad.dx) - PAD_DEAD) / (1 - PAD_DEAD) : 0;
    if (pad.active) f += -pad.dy * (1 - over);
    const want = -Math.sign(pad.dx) * over * over * PAD_TURN_DPS;
    const ease = Math.abs(want) < Math.abs(padTurn) ? PAD_TURN_EASE / 2 : PAD_TURN_EASE;   // settles quicker than it builds
    padTurn += (want - padTurn) * (1 - Math.exp(-dt / ease));
    if (!pad.active && Math.abs(padTurn) < 0.05) padTurn = 0;
    if (padTurn) walker.yaw = (walker.yaw + padTurn * dt + 360) % 360;
    const mag = Math.hypot(f, s);
    if (mag > 1) { f /= mag; s /= mag; }
    const sy = Math.sin(rad(walker.yaw)), cy = Math.cos(rad(walker.yaw));
    // Forward is the way the eye looks, level; right is a quarter turn round.
    const fx = -sy, fz = -cy, rx = cy, rz = -sy;
    let dist = Math.hypot(f, s) * speed * dt;
    const n = Math.max(1, Math.ceil(dist / 0.25));
    for (let i = 0; i < n && dist > 0; i += 1) {
      const k = speed * dt / n;
      const tx = walker.x + (fx * f + rx * s) * k, tz = walker.z + (fz * f + rz * s) * k;
      const up = stepUp();
      const segs = wallsNear(tx, tz, walker.feet, up);
      const q = pushOut(tx, tz, segs, walker.x, walker.z);
      if (crosses(walker.x, walker.z, q.x, q.z, segs)) break;
      // Past the grass's edge, outside: the ground goes on at the height you
      // are at (jb, 29 Nov 2026: "allow the user to continue to walk
      // backwards as if there were a surface beyond the 'site plan'
      // rectangle at the same height"), so you can stand back from the house.
      const under = floorAt(q.x, q.z, walker.feet, up) || (walker.kind === 'ground' ? { y: walker.ground, kind: 'ground', group: 'ground', blocked: false } : null);
      if (!under || under.blocked) break;   // a floor's edge, or off the end of a floor: stay put
      if (under.y < walker.ground - STEP_DOWN) break;   // a stairwell or a deck's edge: the rail holds you
      walker.x = q.x; walker.z = q.z;
      walker.ground = under.y; walker.kind = under.kind; walker.group = under.group;
    }
    // Where you stand now, even without a step (a level shown again, say).
    const under = floorAt(walker.x, walker.z, walker.feet, stepUp());
    if (under) { walker.ground = under.y; walker.kind = under.kind; walker.group = under.group; }
    // Facing the flight on a floor, or walking forward on it (backing down
    // a stair keeps the tilt you had).
    if (walker.kind !== 'stair' || f > 0.1) walker.tiltTo = stairTilt(fx, fz);
    const dTilt = walker.tiltTo - walker.tilt;
    walker.tilt += Math.sign(dTilt) * Math.min(Math.abs(dTilt), TILT_DPS * dt);
    if (walker.ground > walker.feet) walker.feet = Math.min(walker.ground, walker.feet + RISE_FPS * dt);
    else if (walker.ground < walker.feet) walker.feet = Math.max(walker.ground, walker.feet - FALL_FPS * dt);
    if (`${walker.kind}|${walker.group}` !== was) sayWhere();
  }

  function tick(now) {
    ticking = false;
    if (!walker.on) return;
    const dt = Math.min(0.06, Math.max(0, (now - last) / 1000));
    last = now;
    step(dt);
    blur();
    show();
    if (moving()) { ticking = true; requestAnimationFrame(tick); }
  }
  function go() {
    if (ticking || !walker.on) return;
    ticking = true;
    last = performance.now();
    requestAnimationFrame(tick);
  }

  const KEYMAP = {
    KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back',
    KeyA: 'left', KeyD: 'right', ArrowLeft: 'turnL', ArrowRight: 'turnR',
    ShiftLeft: 'run', ShiftRight: 'run',
  };

  function wire() {
    const stage = $('stage');
    $('walk').addEventListener('click', start);

    // Keys: caught before the viewer's own (arrows turn the house, F fits).
    window.addEventListener('keydown', e => {
      if (!walker.on) return;
      if (e.target.closest && e.target.closest('input,select,textarea')) return;
      if (e.key === 'Escape') { stop(); e.preventDefault(); e.stopPropagation(); return; }
      const k = KEYMAP[e.code];
      if (!k) { if (/^(f|F|Home|\+|=|-)$/.test(e.key)) e.stopPropagation(); return; }
      keys.add(k);
      e.preventDefault(); e.stopPropagation();
      go();
    }, true);
    window.addEventListener('keyup', e => {
      const k = KEYMAP[e.code];
      if (k) keys.delete(k);
    }, true);
    window.addEventListener('blur', () => keys.clear());

    // The mouse: caught on the stage before the viewer's orbit drag.
    let drag = null;
    const onUi = e => !!(e.target.closest && e.target.closest('.panel, #embed-bar, #pad, #pad-tab, #bone-foot, #walk, #walk-reset, #walk-pad'));
    stage.addEventListener('pointerdown', e => {
      if (!walker.on) return;
      if (onUi(e)) return;
      e.stopPropagation();
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* gone */ }
    }, true);
    stage.addEventListener('pointermove', e => {
      if (!drag || drag.id !== e.pointerId) return;
      e.stopPropagation();
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      const k = lookDegPx(stage.clientHeight);
      walker.yaw = (walker.yaw + dx * k + 360) % 360;
      walker.pitch = Math.max(-80, Math.min(80, walker.pitch - dy * k));
      blur();
      show();
    }, true);
    const up = e => {
      if (!drag || drag.id !== e.pointerId) return;
      e.stopPropagation();
      drag = null;
    };
    stage.addEventListener('pointerup', up, true);
    stage.addEventListener('pointercancel', up, true);
    stage.addEventListener('wheel', e => { if (walker.on && !onUi(e)) { e.stopPropagation(); e.preventDefault(); } }, { capture: true, passive: false });
    stage.addEventListener('touchstart', e => { if (walker.on) e.stopPropagation(); }, { capture: true, passive: true });
    stage.addEventListener('touchmove', e => { if (walker.on) e.stopPropagation(); }, { capture: true, passive: true });

    // The thumb pad: push the knob the way to walk.
    const padEl = $('walk-pad'), knob = $('walk-knob');
    const R = 44;
    const setKnob = () => { knob.style.transform = `translate(${pad.dx * R}px, ${pad.dy * R}px)`; };
    padEl.addEventListener('pointerdown', e => {
      e.stopPropagation(); e.preventDefault();
      const r = padEl.getBoundingClientRect();
      pad.active = true; pad.id = e.pointerId; pad.cx = r.left + r.width / 2; pad.cy = r.top + r.height / 2;
      try { padEl.setPointerCapture(e.pointerId); } catch (err) { /* gone */ }
      padMove(e);
    });
    const padMove = e => {
      if (!pad.active || e.pointerId !== pad.id) return;
      e.stopPropagation();
      let dx = (e.clientX - pad.cx) / R, dy = (e.clientY - pad.cy) / R;
      const m = Math.hypot(dx, dy);
      if (m > 1) { dx /= m; dy /= m; }
      pad.dx = dx; pad.dy = dy;
      setKnob();
      go();
    };
    padEl.addEventListener('pointermove', padMove);
    const padUp = e => {
      if (e.pointerId !== pad.id) return;
      e.stopPropagation();
      pad.active = false; pad.dx = 0; pad.dy = 0; setKnob();
    };
    padEl.addEventListener('pointerup', padUp);
    padEl.addEventListener('pointercancel', padUp);

    // A new house, or none: stop walking.
    window.addEventListener('draft-viewer-shown', () => {
      const v = V();
      $('walk').disabled = !(v.state.shown && v.state.shown.length);
      if (walker.on && index && index.faces !== v.state.faces) { walker.orbit = null; stop(); }
    });
  }

  function boot() {
    if (!$('walk') || !V()) return;
    if (document.body.dataset.embed === '1') { $('walk').hidden = true; return; }
    wire();
  }

  window.DraftViewerWalk = Object.freeze({
    EYE, RADIUS, STEP_UP, STEP_UP_GROUND,
    start, startFront, stop, standAt, step, keptSpot, frontDoor, frontSpot, floorAt, wallsNear,
    keys, walker, pad,
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
