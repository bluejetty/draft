// ELEVATORS — a shaft through the floors, drawn from its properties.
//
// jb, 17 Dec 2026, on North Point: "i am also going to need to place a few
// elevators 2 or 3"; "if you can look at the SASKSHINES PDF carehome, that
// has an elevator that would be similar or exactly the same ... it would
// need to span 2 floors ... we need a special BUILD button for it, and allow
// the users to change properties if he needs to but we can start with how
// the Sask Shines one is sizewise"; "most of how we design the elevator
// should be within the OBJ PROP"; "similar to how the stairs are designed
// (nobody actually draws anything its just based on its properties)".
//
// THE SASK SHINES ELEVATOR (jb's own 2020 care home set, sheets 4, 8, 12):
// a 6'-2" x 7'-5" shaft inside, framed in 3 1/2" walls, its door in one end;
// the pit "DROPS 14" DOWN TO 10" DP PAD FOOTING", inside 8" concrete pit
// walls, the pad 11'-6" across: 2'-0" of pad, the 8" wall, the 6'-2" pit,
// the 8" wall, 2'-0" of pad (the section's 2' / 8" / 6'-2" / 2'-8"). Those
// are the DEFAULTS below; every one of them is a field in OBJ / PROP.
//
// ITS RECORD (drawing.elevators[]):
//
//   { id: 'elevator-N',
//     levelId,          -- the lowest floor it stops at (the pit is under it)
//     at: { x, z },     -- the middle of the shaft, inside (a point, so
//                          MOVE, the arrows and ROTATE carry it as they
//                          carry a roof vent's)
//     turn: 0..3,       -- quarter turns; at 0 its width runs along x and its
//                          FRONT faces -z (up the screen)
//     floors: 2,        -- how many storeys it serves, counted up from levelId
//     insideWIn, insideDIn, wallIn, doorWIn, doorSide ('front' | 'back' |
//     'left' | 'right'), pitIn, padIn, pitWallIn, padLipIn
//   }
// Only what differs from DEFAULTS is kept, as signs.js keeps its records.
//
// ONE RECORD, EVERY FLOOR: it stands on `levelId` and the next `floors - 1`
// storeys above it, in the drawing's own order (SITE, ROOF and the
// boneyard's shelves are never storeys). Inside a hologram that order is the
// hologram's file's, and its levelMap moves `levelId` the way it moves a
// wall's, so an ELEVATOR.draft brought into a building lands on its floors.
//
// DRAWN THROUGH `toS` POINT BY POINT, so a hologram's turn and mirror (which
// arrive composed into `toS`, hologram.js) turn and mirror the shaft too.
//
// Loaded by MODEL.html (the tool, the panel), LAYOUT.html and every page
// that draws a plan through layout-plan.js (which asks for it by name and
// draws nothing when it is not there).
if (!window.DraftElevators) {
(() => {
  const SITE_LEVEL_ID = 8;
  const ROOF_LEVEL_ID = 7;
  const CEILING_LEVEL_ID = 6;   // the CEILING PLAN: a drawing of the top floor, not a floor to stop at

  const DEFAULTS = Object.freeze({
    floors: 2,
    insideWIn: 74,        // 6'-2"
    insideDIn: 89,        // 7'-5"
    wallIn: 3.5,
    doorWIn: 42,
    doorSide: 'front',
    pitIn: 14,            // the pit drops this far under the lowest floor
    padIn: 10,            // the pad footing's depth
    pitWallIn: 8,         // the pit's concrete walls
    padLipIn: 24,         // the pad past the pit walls, all round
  });
  const LIMITS = Object.freeze({
    floors: [1, 12],
    insideWIn: [36, 240],
    insideDIn: [36, 240],
    wallIn: [2, 24],
    doorWIn: [24, 96],
    pitIn: [0, 96],
    padIn: [4, 36],
    pitWallIn: [4, 16],
    padLipIn: [0, 60],
  });
  const SIDES = Object.freeze(['front', 'back', 'left', 'right']);
  const KEYS = Object.keys(LIMITS);

  const num = v => (v === null || v === undefined || v === '' ? NaN : Number(v));
  const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
  const valueOf = (elev, key) => {
    if (key === 'doorSide') return SIDES.includes(elev?.doorSide) ? elev.doorSide : DEFAULTS.doorSide;
    const v = num(elev?.[key]);
    return Number.isFinite(v) ? clamp(key === 'floors' ? Math.round(v) : v, LIMITS[key]) : DEFAULTS[key];
  };
  // The door is never wider than the wall it is in.
  const doorWIn = elev => {
    const side = valueOf(elev, 'doorSide');
    const across = side === 'front' || side === 'back' ? valueOf(elev, 'insideWIn') : valueOf(elev, 'insideDIn');
    return Math.min(valueOf(elev, 'doorWIn'), across);
  };

  // ── THE RECORD ──────────────────────────────────────────────────────────
  const round6 = v => Math.round(v * 1e6) / 1e6;
  const clean = (raw, { levelIds } = {}) => {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.id ?? '').trim();
    const levelId = Number(raw.levelId);
    const x = num(raw.at?.x), z = num(raw.at?.z);
    if (!id || !Number.isInteger(levelId) || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    if (levelIds && !(levelIds.has ? levelIds.has(levelId) : levelIds.includes(levelId))) return null;
    const out = { id, levelId, at: { x: round6(x), z: round6(z) } };
    const turn = ((Math.round(num(raw.turn)) % 4) + 4) % 4;
    if (Number.isFinite(turn) && turn) out.turn = turn;
    KEYS.forEach(k => {
      const v = num(raw[k]);
      if (!Number.isFinite(v)) return;
      const kept = clamp(k === 'floors' ? Math.round(v) : Math.round(v * 64) / 64, LIMITS[k]);
      if (kept !== DEFAULTS[k]) out[k] = kept;
    });
    if (SIDES.includes(raw.doorSide) && raw.doorSide !== DEFAULTS.doorSide) out.doorSide = raw.doorSide;
    return out;
  };
  const cleanList = (raw, opts = {}) => {
    const seen = new Set();
    return (Array.isArray(raw) ? raw : []).map(r => clean(r, opts)).filter(r => {
      if (!r || seen.has(r.id)) return false;
      seen.add(r.id);
      return true;
    });
  };

  // ── WHICH FLOORS ────────────────────────────────────────────────────────
  // The drawing's storeys, lowest first.
  const storeysOf = levels => (Array.isArray(levels) ? levels : [])
    .filter(l => Number.isInteger(Number(l?.id)) && Number(l.id) > 0 && Number(l.id) !== SITE_LEVEL_ID && Number(l.id) !== ROOF_LEVEL_ID
      && Number(l.id) !== CEILING_LEVEL_ID)
    .slice().sort((a, b) => (Number(a.elev) || 0) - (Number(b.elev) || 0) || Number(a.id) - Number(b.id));
  const floorsOf = (elev, levels) => {
    const list = storeysOf(levels);
    const at = list.findIndex(l => Number(l.id) === Number(elev?.levelId));
    if (at < 0) return [Number(elev?.levelId)];
    return list.slice(at, at + valueOf(elev, 'floors')).map(l => Number(l.id));
  };
  // The storey under the lowest floor, where the pit is drawn; null if none.
  const pitLevelOf = (elev, levels) => {
    const list = storeysOf(levels);
    const at = list.findIndex(l => Number(l.id) === Number(elev?.levelId));
    return at > 0 ? Number(list[at - 1].id) : null;
  };
  // What it is on a given level: 'shaft', 'pit', or null.
  const roleOn = (elev, levelId, levels) => {
    if (floorsOf(elev, levels).includes(Number(levelId))) return 'shaft';
    if (valueOf(elev, 'pitIn') > 0 && pitLevelOf(elev, levels) === Number(levelId)) return 'pit';
    return null;
  };

  // ── ITS SHAPE ───────────────────────────────────────────────────────────
  //
  // In the shaft's own frame: p along its width, q along its depth, the
  // FRONT at -q. A quarter turn is a swap and a sign, exact.
  const frame = elev => {
    const t = ((Number(elev?.turn) || 0) % 4 + 4) % 4;
    const u = [{ x: 1, z: 0 }, { x: 0, z: 1 }, { x: -1, z: 0 }, { x: 0, z: -1 }][t];
    const v = { x: -u.z, z: u.x };
    const c = { x: Number(elev?.at?.x) || 0, z: Number(elev?.at?.z) || 0 };
    return { u, v, c, at: (p, q) => ({ x: c.x + u.x * p + v.x * q, z: c.z + u.z * p + v.z * q }) };
  };
  // CARRIED BY A TURN OR A MIRROR (jb, 24 Dec 2026: "the elevator is
  // resistance to FLIP, or ROTATE"): `vec` maps a direction { dx, dz }, and
  // the answer is the quarter its depth now runs nearest, with LEFT and RIGHT
  // changed over by a mirror. The middle is the caller's to move.
  const carried = (elev, vec) => {
    const map = d => { const r = vec({ dx: d.x, dz: d.z }); return { x: r.dx, z: r.dz }; };
    const dot = (a, b) => a.x * b.x + a.z * b.z;
    const F = frame(elev), u = map(F.u), v = map(F.v);
    let turn = 0, best = -Infinity;
    [0, 1, 2, 3].forEach(t => {
      const d = dot(frame({ turn: t }).v, v);
      if (d > best + 1e-9) { best = d; turn = t; }
    });
    const side = valueOf(elev, 'doorSide');
    const mirrored = F.u.x * F.v.z - F.u.z * F.v.x > 0 !== u.x * v.z - u.z * v.x > 0;
    return { turn, doorSide: mirrored && side === 'left' ? 'right' : mirrored && side === 'right' ? 'left' : side };
  };
  const rect = (F, p0, p1, q0, q1) => [F.at(p0, q0), F.at(p1, q0), F.at(p1, q1), F.at(p0, q1)];
  const sizes = elev => {
    const a = valueOf(elev, 'insideWIn') / 24, b = valueOf(elev, 'insideDIn') / 24, t = valueOf(elev, 'wallIn') / 12;
    return { a, b, t };
  };
  // The four walls, the door's one in two pieces either side of it.
  const wallBodies = elev => {
    const F = frame(elev);
    const { a, b, t } = sizes(elev);
    const side = valueOf(elev, 'doorSide');
    const w = doorWIn(elev) / 24;
    const out = [];
    const run = (name, along0, along1, piece) => {
      if (side !== name) { out.push(piece(along0, along1)); return; }
      if (-w - along0 > 1e-6) out.push(piece(along0, -w));
      if (along1 - w > 1e-6) out.push(piece(w, along1));
    };
    run('front', -a - t, a + t, (s, e) => rect(F, s, e, -b - t, -b));
    run('back', -a - t, a + t, (s, e) => rect(F, s, e, b, b + t));
    run('left', -b, b, (s, e) => rect(F, -a - t, -a, s, e));
    run('right', -b, b, (s, e) => rect(F, a, a + t, s, e));
    return out;
  };
  const inside = elev => { const F = frame(elev), { a, b } = sizes(elev); return rect(F, -a, a, -b, b); };
  const outside = elev => { const F = frame(elev), { a, b, t } = sizes(elev); return rect(F, -a - t, a + t, -b - t, b + t); };
  // The pit's walls (inside face on the shaft's inside) and the pad.
  const pitRings = elev => {
    const F = frame(elev), { a, b } = sizes(elev);
    const pw = valueOf(elev, 'pitWallIn') / 12, lip = valueOf(elev, 'padLipIn') / 12;
    return {
      pitIn: rect(F, -a, a, -b, b),
      pitOut: rect(F, -a - pw, a + pw, -b - pw, b + pw),
      pad: rect(F, -a - pw - lip, a + pw + lip, -b - pw - lip, b + pw + lip),
    };
  };
  // Where the door opening is: its two jamb points on the inside face.
  const doorAt = elev => {
    const F = frame(elev), { a, b } = sizes(elev), w = doorWIn(elev) / 24;
    const side = valueOf(elev, 'doorSide');
    if (side === 'front') return [F.at(-w, -b), F.at(w, -b)];
    if (side === 'back') return [F.at(w, b), F.at(-w, b)];
    if (side === 'left') return [F.at(-a, w), F.at(-a, -w)];
    return [F.at(a, -w), F.at(a, w)];
  };
  const inRing = (ring, p) => {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const A = ring[i], B = ring[j];
      if ((A.z > p.z) !== (B.z > p.z) && p.x < (B.x - A.x) * (p.z - A.z) / (B.z - A.z) + A.x) hit = !hit;
    }
    return hit;
  };
  const hit = (elev, p, padFt = 0) => {
    const F = frame(elev), { a, b, t } = sizes(elev);
    const dx = p.x - F.c.x, dz = p.z - F.c.z;
    const pp = dx * F.u.x + dz * F.u.z, qq = dx * F.v.x + dz * F.v.z;
    return Math.abs(pp) <= a + t + padFt && Math.abs(qq) <= b + t + padFt;
  };

  // ── ON A PLAN ───────────────────────────────────────────────────────────
  //
  // A FLOOR IT SERVES: its walls filled, the open shaft crossed corner to
  // corner (the X jb draws on Sask Shines), and ELEV written in it.
  // THE FLOOR UNDER IT: the pit's walls and the pad, dashed -- they are under
  // the slab -- and what they are, written.
  const path = (ctx, toS, ring) => {
    ring.forEach((p, i) => { const s = toS({ x: p.x, y: 0, z: p.z }); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); });
    ctx.closePath();
  };
  const paintPlan = (ctx, toS, elev, { levelId, levels, ink = '#1d1f20', fill = null, picked = null, words = true } = {}) => {
    const role = roleOn(elev, levelId, levels);
    if (!role) return false;
    ctx.save();
    if (role === 'shaft') {
      ctx.beginPath();
      wallBodies(elev).forEach(r => path(ctx, toS, r));
      ctx.fillStyle = fill || ink;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = ink;
      ctx.stroke();
      const r = inside(elev).map(p => toS({ x: p.x, y: 0, z: p.z }));
      ctx.beginPath();
      ctx.moveTo(r[0].x, r[0].y); ctx.lineTo(r[2].x, r[2].y);
      ctx.moveTo(r[1].x, r[1].y); ctx.lineTo(r[3].x, r[3].y);
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 0.75;
      ctx.stroke();
      ctx.setLineDash([]);
      if (words) {
        const mid = { x: (r[0].x + r[2].x) / 2, y: (r[0].y + r[2].y) / 2 };
        const across = Math.min(Math.hypot(r[1].x - r[0].x, r[1].y - r[0].y), Math.hypot(r[3].x - r[0].x, r[3].y - r[0].y));
        if (across > 22) {
          const px = Math.max(8, Math.min(16, across / 4));
          ctx.font = `700 ${px}px Arial, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = paperBehind(ctx);
          ctx.fillRect(mid.x - px * 1.3, mid.y - px * 0.65, px * 2.6, px * 1.3);
          ctx.fillStyle = ink;
          ctx.fillText('ELEV', mid.x, mid.y);
        }
      }
      if (picked) {
        ctx.beginPath();
        path(ctx, toS, outside(elev));
        ctx.strokeStyle = picked;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 6;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    } else {
      const P = pitRings(elev);
      ctx.setLineDash([7, 4]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = ink;
      ctx.beginPath();
      path(ctx, toS, P.pitIn);
      path(ctx, toS, P.pitOut);
      ctx.stroke();
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      path(ctx, toS, P.pad);
      ctx.stroke();
      ctx.setLineDash([]);
      if (words) {
        const r = P.pitIn.map(p => toS({ x: p.x, y: 0, z: p.z }));
        const mid = { x: (r[0].x + r[2].x) / 2, y: (r[0].y + r[2].y) / 2 };
        const across = Math.min(Math.hypot(r[1].x - r[0].x, r[1].y - r[0].y), Math.hypot(r[3].x - r[0].x, r[3].y - r[0].y));
        if (across > 40) {
          const px = Math.max(7, Math.min(12, across / 8));
          ctx.font = `600 ${px}px Arial, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = ink;
          pitWords(elev).forEach((line, i, all) => ctx.fillText(line, mid.x, mid.y + (i - (all.length - 1) / 2) * px * 1.25));
        }
      }
      if (picked) {
        ctx.beginPath();
        path(ctx, toS, P.pad);
        ctx.strokeStyle = picked;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 6;
        ctx.stroke();
      }
    }
    ctx.restore();
    return true;
  };
  // A canvas's own paper is not known here; white unless the caller's
  // context says otherwise (layout-plan hands one with `paperColor`).
  const paperBehind = ctx => (ctx && ctx.__paperColor) || '#ffffff';
  // Feet and inches to the eighth, the way a plan writes them: 6'-2",
  // 3 1/2", 14". `inchesOnly` keeps a small size in inches (the pit's drop).
  const inchesText = (v, { inchesOnly = false } = {}) => {
    const eighths = Math.round(v * 8);
    const ft = inchesOnly ? 0 : Math.floor(eighths / 96);
    const rest = eighths - ft * 96;
    const whole = Math.floor(rest / 8), part = rest - whole * 8;
    const frac = part ? ({ 1: '1/8', 2: '1/4', 3: '3/8', 4: '1/2', 5: '5/8', 6: '3/4', 7: '7/8' })[part] : '';
    const inch = whole && frac ? `${whole} ${frac}` : (frac || String(whole));
    return ft ? `${ft}'-${inch}"` : `${inch}"`;
  };
  const pitWords = elev => [
    'ELEVATOR PIT',
    `${inchesText(valueOf(elev, 'pitIn'), { inchesOnly: true })} DROP`,
    `${inchesText(valueOf(elev, 'padIn'), { inchesOnly: true })} DP PAD`,
  ];

  // Everything on one level of a drawing, for the painters that draw a
  // whole plan (layout-plan.js drawPlan).
  const paintAll = (ctx, toS, saved, levelId, opts = {}) => {
    const list = cleanList(saved?.elevators);
    let any = false;
    list.forEach(elev => { if (paintPlan(ctx, toS, elev, { ...opts, levelId, levels: saved?.levels })) any = true; });
    return any;
  };

  // What OBJ / PROP and the strip say it is.
  const describe = elev => `${inchesText(valueOf(elev, 'insideWIn'))} x ${inchesText(valueOf(elev, 'insideDIn'))} INSIDE, `
    + `${inchesText(valueOf(elev, 'wallIn'))} WALLS, ${inchesText(doorWIn(elev))} DOOR`;

  window.DraftElevators = Object.freeze({
    DEFAULTS, LIMITS, SIDES, KEYS, valueOf, doorWIn, clean, cleanList,
    storeysOf, floorsOf, pitLevelOf, roleOn, frame, carried, wallBodies, inside, outside, pitRings, doorAt, hit, inRing,
    paintPlan, paintAll, pitWords, describe, inchesText,
  });
})();
}
