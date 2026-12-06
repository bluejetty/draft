// THE VIEWER'S CAMERA -- one orbit camera both painters read.
//
// A camera is plain data: { target:{x,y,z}, yaw, pitch, dist, fov }. yaw
// turns round the house (degrees, 0 = looking north along -z), pitch tips
// up and down (degrees above the horizon), dist is feet from the target.
// The mouse, the wheel and the arrow keys change these numbers and nothing
// else, so the WebGL painter and the plain-canvas painter always show the
// same view, and switching painters never jumps.
(function () {
  'use strict';
  if (window.DraftViewerCamera) return;

  const rad = d => d * Math.PI / 180;

  function fit(bounds) {
    const { lo, hi } = bounds;
    const target = { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2, z: (lo.z + hi.z) / 2 };
    const size = Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z, 10);
    return { target, yaw: 35, pitch: 25, dist: size * 1.9, fov: 40 };
  }

  function eyeOf(c) {
    const cp = Math.cos(rad(c.pitch)), sp = Math.sin(rad(c.pitch));
    const sy = Math.sin(rad(c.yaw)), cy = Math.cos(rad(c.yaw));
    return { x: c.target.x + c.dist * cp * sy, y: c.target.y + c.dist * sp, z: c.target.z + c.dist * cp * cy };
  }

  // The camera's frame: right, up and forward, and a point mapped into it
  // (x right, y up, z = distance in front of the eye).
  function basis(c) {
    const eye = eyeOf(c);
    let fx = c.target.x - eye.x, fy = c.target.y - eye.y, fz = c.target.z - eye.z;
    const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    // right = forward x worldUp
    let rx = -fz, rz = fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
    return {
      eye,
      right: { x: rx, y: 0, z: rz }, up: { x: ux, y: uy, z: uz }, forward: { x: fx, y: fy, z: fz },
      toCamera(p) {
        const dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z;
        return { x: dx * rx + dz * rz, y: dx * ux + dy * uy + dz * uz, z: dx * fx + dy * fy + dz * fz };
      },
    };
  }

  const MIN_DIST = 2;   // feet, eye to pivot
  // HOW FAR OUT (jb, 6 Dec 2026: "the zoom is a bit too far for this
  // house ... for bigger buildings it might need to zoom out more"): the
  // furthest the drone backs off is a number of house sizes, set when a
  // house loads (setReach), and longer for a long lens, so at the limit
  // the house is always about a twelfth of the view across.
  const REACH = 11;   // house sizes (plan diagonal) at a normal 40 degree lens
  let reachFt = 5000;
  const maxFor = c => reachFt * Math.tan(rad(20)) / Math.tan(rad(Math.max(5, Math.min(170, c.fov || 40)) / 2));
  function setReach(bounds) {
    if (!bounds || !bounds.lo || !bounds.hi) { reachFt = 5000; return; }
    const size = Math.hypot(bounds.hi.x - bounds.lo.x, bounds.hi.z - bounds.lo.z, (bounds.hi.y - bounds.lo.y) * 0.5);
    reachFt = Math.max(120, size * REACH);
  }
  const clampPitch = p => Math.max(-85, Math.min(89, p));

  function orbit(c, dYaw, dPitch) { return { ...c, yaw: (c.yaw + dYaw) % 360, pitch: clampPitch(c.pitch + dPitch) }; }
  function zoom(c, factor) { return { ...c, dist: Math.max(MIN_DIST, Math.min(Math.max(maxFor(c), factor < 1 ? c.dist : 0), c.dist * factor)) }; }
  // ZOOM ABOUT THE CURSOR (jb, 3 Dec 2026: "zoom into the location the user
  // places the cursor, not to middle"). `ox`, `oy` are the cursor's pixels
  // from the middle of a picture `heightPx` high, `depth` how far in front
  // of the eye (along the view) the house is under it (rayDepth below), or
  // nothing when the cursor is off the house. The camera slides in or out
  // along the line through that spot, so the spot stays under the cursor
  // and the camera never turns. The turn pivot (target) comes forward onto
  // the spot's depth when the spot is nearer, so after zooming in on a
  // door the drone turns round the door, not round a point behind it.
  function zoomAt(c, factor, ox, oy, heightPx, depth) {
    if (!(factor > 0) || factor === 1) return c;
    const b = basis(c);
    const focal = (Math.max(heightPx, 1) / 2) / Math.tan(rad(c.fov / 2));
    const hit = depth > 0 ? depth : c.dist;   // the spot's depth
    let d = Math.min(hit, c.dist);              // the pivot's depth
    // Zooming in toward a spot beyond the pivot: once the pivot would come
    // closer than MIN_DIST, carry it out to the spot's own depth instead.
    if (hit > c.dist && c.dist * factor < MIN_DIST) d = hit;
    const at = s => ({ x: b.eye.x + b.forward.x * s, y: b.eye.y + b.forward.y * s, z: b.eye.z + b.forward.z * s });
    const target = at(d);
    const next = Math.max(Math.min(MIN_DIST, d), Math.min(Math.max(maxFor(c), factor < 1 ? d : 0), d * factor));
    const f = next / d;
    if (f === 1) return { ...c, target, dist: d };
    // The spot under the cursor (screen y runs down, up runs up).
    const sx = ox / focal * hit, sy = -oy / focal * hit, h = at(hit);
    const P = { x: h.x + b.right.x * sx + b.up.x * sy, y: h.y + b.up.y * sy, z: h.z + b.right.z * sx + b.up.z * sy };
    // Everything scaled about P: P stays put on screen, the view keeps its turn.
    return { ...c, dist: next, target: { x: P.x + (target.x - P.x) * f, y: P.y + (target.y - P.y) * f, z: P.z + (target.z - P.z) * f } };
  }

  // How far in front of the eye (along the view, not along the ray) the
  // nearest face under screen pixel (ox, oy) from the middle stands, or 0
  // when the ray misses everything. Faces are { pts:[{x,y,z}...] }.
  function rayDepth(c, faces, ox, oy, heightPx) {
    const hit = rayHit(c, faces, ox, oy, heightPx);
    return hit ? hit.depth : 0;
  }

  // The nearest face under screen pixel (ox, oy) from the middle, and its
  // depth: { face, depth }, or null when the ray misses everything.
  function rayHit(c, faces, ox, oy, heightPx) {
    const b = basis(c);
    const focal = (Math.max(heightPx, 1) / 2) / Math.tan(rad(c.fov / 2));
    const u = ox / focal, v = -oy / focal;
    const dir = {
      x: b.forward.x + b.right.x * u + b.up.x * v,
      y: b.forward.y + b.up.y * v,
      z: b.forward.z + b.right.z * u + b.up.z * v,
    };
    const e = b.eye;
    let best = Infinity, bestFace = null;
    for (const f of faces || []) {
      const pts = f.pts;
      // A see-through MASK (SCENE's skirt round the ground) is never hit.
      if (!pts || pts.length < 3 || f.mask) continue;
      // Newell normal: right for any flat polygon, convex or not.
      let nx = 0, ny = 0, nz = 0;
      for (let i = 0; i < pts.length; i += 1) {
        const p = pts[i], q = pts[(i + 1) % pts.length];
        nx += (p.y - q.y) * (p.z + q.z); ny += (p.z - q.z) * (p.x + q.x); nz += (p.x - q.x) * (p.y + q.y);
      }
      const den = nx * dir.x + ny * dir.y + nz * dir.z;
      if (Math.abs(den) < 1e-12) continue;
      const t = (nx * (pts[0].x - e.x) + ny * (pts[0].y - e.y) + nz * (pts[0].z - e.z)) / den;
      if (!(t > 1e-3) || t >= best) continue;
      const hx = e.x + dir.x * t, hy = e.y + dir.y * t, hz = e.z + dir.z * t;
      // Point in polygon, flattened along the normal's biggest axis.
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      const A = ax >= ay && ax >= az ? 'y' : 'x', B = az >= ax && az >= ay ? 'y' : 'z';
      const pa = A === 'y' ? hy : hx, pb = B === 'y' ? hy : hz;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
        const ai = pts[i][A], bi = pts[i][B], aj = pts[j][A], bj = pts[j][B];
        if ((bi > pb) !== (bj > pb) && pa < (aj - ai) * (pb - bi) / (bj - bi) + ai) inside = !inside;
      }
      if (inside) { best = t; bestFace = f; }
    }
    // dir's forward part is 1, so t is depth
    return bestFace ? { face: bestFace, depth: best } : null;
  }

  // The drone stays where it is and turns its nose to look at `p`: the
  // turn pivot becomes p, dist the eye's distance to it. Used to bring the
  // middle of the house back to the middle of the picture before a turn.
  function aimAt(c, p) {
    const e = eyeOf(c);
    const dx = e.x - p.x, dy = e.y - p.y, dz = e.z - p.z;
    const dist = Math.hypot(dx, dy, dz);
    if (!(dist > 1e-6)) return c;
    const yaw = Math.atan2(dx, dz) * 180 / Math.PI;
    const pitch = Math.asin(Math.max(-1, Math.min(1, dy / dist))) * 180 / Math.PI;
    return { ...c, target: { x: p.x, y: p.y, z: p.z }, yaw: (yaw + 360) % 360, pitch: clampPitch(pitch), dist };
  }

  // Slide the target across the screen, in screen pixels at this distance.
  function pan(c, dxPx, dyPx, heightPx) {
    const b = basis(c);
    const feetPerPx = 2 * c.dist * Math.tan(rad(c.fov / 2)) / Math.max(heightPx, 1);
    const sx = -dxPx * feetPerPx, sy = dyPx * feetPerPx;
    return { ...c, target: {
      x: c.target.x + b.right.x * sx + b.up.x * sy,
      y: c.target.y + b.up.y * sy,
      z: c.target.z + b.right.z * sx + b.up.z * sy,
    } };
  }

  // The camera pulled in or out (and its target centred) so the whole box
  // `bounds` fills `fill` of a picture `aspect` wide per unit high, seen
  // from the camera's own yaw and pitch. For a view made for a sheet, where
  // the picture's shape is the tile's, not the window's.
  function frame(c, bounds, aspect = 1, fill = 0.9) {
    const { lo, hi } = bounds;
    const target = { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2, z: (lo.z + hi.z) / 2 };
    const corners = [];
    [lo.x, hi.x].forEach(x => [lo.y, hi.y].forEach(y => [lo.z, hi.z].forEach(z => corners.push({ x, y, z }))));
    const tanV = Math.tan(rad(c.fov / 2)), tanH = tanV * Math.max(aspect, 0.05);
    let cam = { ...c, target, dist: Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z, 10) * 2 };
    for (let i = 0; i < 8; i += 1) {
      const b = basis(cam);
      let need = 0;
      corners.forEach(p => {
        const q = b.toCamera(p);
        const z = Math.max(q.z, 1e-3);
        need = Math.max(need, Math.abs(q.x) / (z * tanH), Math.abs(q.y) / (z * tanV));
      });
      if (!(need > 0)) break;
      const next = cam.dist * need / fill;
      if (Math.abs(next - cam.dist) < cam.dist * 0.002) { cam = { ...cam, dist: next }; break; }
      cam = { ...cam, dist: next };
    }
    return cam;
  }

  window.DraftViewerCamera = Object.freeze({ fit, frame, eyeOf, basis, orbit, zoom, zoomAt, setReach, reach: c => maxFor(c), rayDepth, rayHit, pan, aimAt });
})();
