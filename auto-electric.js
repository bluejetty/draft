// AUTO ELECTRIC: lays a floor's electric plan from its rooms (jb, 6 Dec 2026:
// "there should be a button or somthing to produce the 'electric plan'" ...
// "yes go for auto electric").
//
// The rules are the ones read off jb's three drawing sets and his answers,
// written up in https://claude.ai/artifact/2YjwpZboZpAdoufeLKjTvR:
//
//   - THE ROOMS are the wall loops (geometry-2d roomLoops). A ROOM TAG inside
//     one names it; an untagged room is GUESSED from what is drawn in it --
//     toilet -> bath, range / fridge / DW / island -> kitchen, washer or
//     dryer -> laundry, shelving in a small room -> closet, a big door
//     -> garage, a room with a window -> bedroom -- and a room nothing
//     tells is UNKNOWN: a light in the middle, a switch at the door,
//     outlets round it. The caller shows the guessed and unknown ones
//     before laying ("can't do it until the rooms are labeled probably").
//   - SWITCHES: inside the room, on the latch side of its door, ganged; the
//     room's lights name the switch (`switchId`) and the plan draws the wire.
//   - LIGHTS: one ceiling light mid-room; open rooms by size, about one per
//     7 ft (recessed), "user might need to adjust those ones"; kitchen one
//     over the island, one over the sink, one over the stove; a vent fan over
//     every toilet and a vanity light over every basin, whatever room they
//     stand in (jb, 7 Dec 2026); a walk-in closet a light,
//     a reach-in none; a light outside every exterior door.
//   - OUTLETS round each room's walls, none more than 6 ft (1.8 m) from any
//     spot on the floor line (so 12 ft apart at most), doors skipped; by the
//     sink, at the fridge and DW, 220V at the range and dryer; one beside each bath vanity.
//   - ALARMS: an SD on the ceiling near each bedroom door; one SD/CO per
//     floor outside the bedroom doors, away from the kitchen; with no
//     bedrooms, by the mech room door.
//
// Pure: takes the drawing and a level, returns the devices to add and what
// it made of each room. The page (model/32-auto-electric.js) stores them.

(() => {
  const G = () => window.DraftGeometry2D;
  const FG = () => window.DraftFixtureGeometry;

  // ── NAMES ON THE TAGS ────────────────────────────────────────────────────
  // First match wins, so MASTER BATH is a bath and not a bedroom.
  const ROOM_WORDS = [
    ['bath', /BATH|ENS\b|ENS\.|ENSUITE|\bWC\b|POWDER|WASH ?ROOM|\bLAV/],
    ['kitchen', /KITCH/],
    ['laundry', /LAUND/],
    ['mech', /MECH|FURN|UTIL/],
    ['garage', /GARAGE/],
    ['closet', /W\.?I\.?C|WALK.?IN|CLOSET|\bCL\b|\bCL\.|PANTRY|LINEN|\bSTOR/],
    ['bed', /BED|MASTER|PRIMARY|NURSERY|GUEST/],
    ['hall', /HALL|FOYER|ENTRY|VEST|LANDING|STAIR|MUD/],
    ['open', /LIVING|FAMILY|GREAT|DINING|DEN\b|OFFICE|REC\b|REC\.|RECREATION|NOOK|LOUNGE|MEDIA|GAME|BONUS|PLAY|STUDY/],
    ['undev', /UNDEV|UNFIN|BASEMENT/],
  ];
  const typeOfName = name => {
    const n = String(name || '').toUpperCase();
    const hit = ROOM_WORDS.find(([, re]) => re.test(n));
    return hit ? hit[0] : 'room';
  };

  const BATH_FX = new Set(['toilet', 'tub', 'shower', 'stall', 'vanity', 'vanitydrawers', 'pedestal', 'pedestal30']);
  const KITCHEN_FX = new Set(['stove', 'fridge', 'fridge30', 'dish', 'island']);
  const LAUNDRY_FX = new Set(['washer', 'dryer', 'laundrysink']);
  const SHELF_FX = new Set(['closetshelf', 'rod', 'pantryshelf', 'closet']);
  // A basin: what gets a vanity light (VANITY DRAWERS has none).
  const BASIN_FX = new Set(['vanity', 'pedestal', 'pedestal30']);
  const TOILET_FX = new Set(['toilet', 'wc']);
  // Pieces standing tall against a wall: no outlet behind them.
  const BLOCK_FX = new Set(['tub', 'shower', 'stall', 'tallcab', 'pantry', 'fireplace', 'fridge', 'fridge30', 'closet']);

  const SPACING_FT = 12;      // 1.8 m either way of an outlet
  const KITCHEN_SPACING_FT = 8;
  const OPEN_LIGHT_FT = 7;    // jb: "~1 per 7 ft"
  const GARAGE_LIGHT_FT = 10;
  const UNDEV_LIGHT_FT = 14;
  const SWITCH_OFF_JAMB_FT = 0.5;
  const GANG_FT = 0.33;
  const ALARM_IN_FT = 2.5;

  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const distSeg = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z;
    const l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0;
    return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
  };
  const inLoop = (p, loop) => {
    const g = G();
    if (g && typeof g.pointInLoop === 'function') return g.pointInLoop(p, loop.points);
    let inside = false;
    const pts = loop.points;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  const edgeDist = (p, pts) => pts.reduce((m, a, i) => Math.min(m, distSeg(p, a, pts[(i + 1) % pts.length])), Infinity);
  // THE MIDDLE OF A ROOM: the spot furthest from its walls, on an 11 x 11
  // grid over its box -- a rectangle's exact centre, an L's fat leg.
  const middleOf = loop => {
    const xs = loop.points.map(p => p.x), zs = loop.points.map(p => p.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    let best = null, bestD = -1;
    for (let i = 0; i <= 10; i++) {
      for (let j = 0; j <= 10; j++) {
        const p = { x: x0 + (x1 - x0) * i / 10, z: z0 + (z1 - z0) * j / 10 };
        if (!inLoop(p, loop)) continue;
        const d = edgeDist(p, loop.points);
        if (d > bestD + 1e-6) { bestD = d; best = p; }
      }
    }
    return best || { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  };
  const box = loop => {
    const xs = loop.points.map(p => p.x), zs = loop.points.map(p => p.z);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  };
  // LIGHTS ON A GRID about `step` apart, kept to the room and 1'-6" off its
  // walls; a room too small or too odd for any gets its middle.
  const gridIn = (loop, step) => {
    const b = box(loop);
    const nx = Math.max(1, Math.round((b.x1 - b.x0) / step));
    const nz = Math.max(1, Math.round((b.z1 - b.z0) / step));
    const out = [];
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const p = { x: b.x0 + (b.x1 - b.x0) * (i + 0.5) / nx, z: b.z0 + (b.z1 - b.z0) * (j + 0.5) / nz };
        if (inLoop(p, loop) && edgeDist(p, loop.points) >= 1.5) out.push(p);
      }
    }
    return out.length ? out : [middleOf(loop)];
  };

  // ── THE LEVEL'S WALLS, OPENINGS, FIXTURES AND TAGS ───────────────────────
  // A basement's walls are its plan walls and the foundation walls round it.
  const levelParts = (drawing, levelId) => {
    const id = Number(levelId);
    const walls = (drawing.walls || []).filter(w => w && w.start && w.end && Number(w.levelId) === id
      && (!w.view || w.view === 'plan' || (id === 1 && w.view === 'foundation')));
    const ids = new Set(walls.map(w => w.id));
    const openings = (drawing.fenestrations || []).filter(o => o && ids.has(o.wallId) && Number(o.levelId) === id);
    const fixtures = (drawing.fixtures || []).filter(f => f && Number(f.levelId) === id
      && (f.wallId == null || ids.has(f.wallId)));
    const tags = (drawing.roomTags || []).filter(t => t && Number(t.levelId) === id && t.at);
    return { walls, openings, fixtures, tags };
  };

  // A loop's edges, each on the wall it runs along: the along range on that
  // wall, and which face (+1 the end face, -1 the start face) is the room's.
  const edgesOf = (loop, walls) => {
    const edges = [];
    const n = loop.points.length;
    for (let i = 0; i < n; i++) {
      const p = loop.points[i], q = loop.points[(i + 1) % n];
      const cands = (loop.segments || []).concat(walls);
      const wall = cands.find(w => w && w.start && distSeg(p, w.start, w.end) < 0.06 && distSeg(q, w.start, w.end) < 0.06);
      if (!wall) continue;
      const frame = FG().wallFrame(wall);
      if (!frame) continue;
      const proj = pt => (pt.x - wall.start.x) * frame.ux + (pt.z - wall.start.z) * frame.uz;
      const a = proj(p), b = proj(q);
      const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
      const probe = { x: mid.x + frame.nx * 0.6, z: mid.z + frame.nz * 0.6 };
      const side = inLoop(probe, loop) ? 1 : -1;
      edges.push({ wall, frame, lo: Math.min(a, b), hi: Math.max(a, b), side, a, b, dir: b >= a ? 1 : -1 });
    }
    return edges;
  };
  const faceOf = (frame, side) => (side === 1 ? frame.endOff : frame.startOff);
  // A point off a wall's face by `into` feet, on the given side.
  const offFace = (frame, along, side, into) => {
    const p = frame.at(along, faceOf(frame, side) + side * into);
    return { x: p.x, z: p.z };
  };

  // ── THE STAIRS' ENDS ON A FLOOR ──────────────────────────────────────────
  // A flight is filed on the floor it goes DN from: its top is on that floor,
  // its foot on the floor it lands on (stair-geometry stairLandingLevelId).
  // Each end: the point, and the way down the flight there (`dir`, so the
  // top's light goes over the flight and the foot's out past it).
  const stairEnds = (drawing, levelId) => {
    const SG = window.DraftStairGeometry, LV = window.DraftLayerViews;
    if (!SG || typeof SG.stairPlanParts !== 'function') return [];
    let floors = [];
    try { floors = LV && typeof LV.floorLevels === 'function' ? LV.floorLevels(drawing.levels) : []; } catch (e) { floors = []; }
    const out = [];
    (drawing.stairs || []).forEach(stair => {
      if (!stair || !stair.start || !stair.end) return;
      const top = Number(stair.levelId) === Number(levelId);
      const foot = !top && SG.stairLandingLevelId(stair.levelId, floors) === Number(levelId);
      if (!top && !foot) return;
      let parts = null;
      // The page's own storey stack (model/03 stairLevels) where there is
      // one; else the stair's own rise.
      let stack = null;
      try { stack = typeof stairLevels === 'function' ? stairLevels() : null; } catch (e) { stack = null; }
      if (!stack) stack = { floors: [], riseFtFor: () => ({ riseFt: stair.riseFt }) };
      try { parts = SG.stairPlanParts(stair, SG.stairCurrentLayout(stair, stack)); } catch (e) { parts = null; }
      const runs = parts && parts.runs && parts.runs.length ? parts.runs : null;
      if (!runs) return;
      if (top) {
        out.push({ stair, end: 'top', at: runs[0].start, dir: runs[0].dir });
      } else {
        const last = runs[runs.length - 1];
        out.push({ stair, end: 'foot', dir: last.dir,
          at: { x: last.start.x + last.dir.x * last.lenFt, z: last.start.z + last.dir.z * last.lenFt } });
      }
    });
    return out;
  };

  // THE WALL FACE NEAREST A POINT, within 4 ft: the wall, how far along, and
  // the face the point is on -- slid clear of a door that is there.
  //
  // AUTO lays nothing on a wall under 1'-6" and keeps 6" off each end. A
  // drafter's own item may go on a short one (jb, 12 Dec 2026: "i want to
  // move this around the corner on the left side of the fireplace" -- the
  // side of a fireplace box is a 2x4 wall about 1'-5" long): opts.minLen
  // lets shorter walls in, and on one too short for the 6" each end the item
  // sits mid-wall.
  const nearestFace = (walls, openings, p, reachFt = 4, opts = {}) => {
    const minLen = opts.minLen != null ? opts.minLen : 1.5;
    let best = null;
    walls.forEach(wall => {
      const fr = FG().wallFrame(wall);
      if (!fr || fr.len < minLen) return;
      const clear = Math.min(0.5, fr.len / 2);
      const along = Math.max(clear, Math.min(fr.len - clear,
        (p.x - wall.start.x) * fr.ux + (p.z - wall.start.z) * fr.uz));
      const across = (p.x - wall.start.x) * fr.nx + (p.z - wall.start.z) * fr.nz;
      const side = across >= 0 ? 1 : -1;
      const foot = fr.at(along, faceOf(fr, side));
      const d = Math.hypot(p.x - foot.x, p.z - foot.z);
      if (d <= reachFt && (!best || d < best.d)) best = { wall, fr, along, side, d };
    });
    if (!best) return null;
    openings.filter(o => o.type === 'door' && o.wallId === best.wall.id).forEach(o => {
      const half = (Number(o.width) || 3) / 2 + 0.5;
      if (Math.abs(best.along - o.offset) < half) {
        const up = o.offset + half, dn = o.offset - half;
        best.along = up <= best.fr.len - 0.3 && (best.along >= o.offset || dn < 0.3) ? up : dn;
      }
    });
    return best;
  };

  // ── ONE LEVEL ────────────────────────────────────────────────────────────
  const layLevel = (drawing, levelId, opts = {}) => {
    const id = Number(levelId);
    const g = G(), fg = FG();
    const result = { levelId: id, devices: [], rooms: [] };
    if (!g || !fg || typeof g.roomLoops !== 'function') return result;
    const { walls, openings, fixtures, tags } = levelParts(drawing, id);
    if (!walls.length) return result;
    let loops = [];
    try { loops = g.roomLoops(walls); } catch (e) { loops = []; }
    loops = loops.filter(l => l.area >= 12);
    if (!loops.length) return result;

    const taken = new Set((drawing.electricDevices || []).map(d => String(d && d.id)));
    let seq = 0;
    const newId = () => {
      let next;
      do { seq += 1; next = `ae${id}-${seq}`; } while (taken.has(next));
      taken.add(next);
      return next;
    };
    // Hand devices stay, and an auto one is not laid on top of one of its kind.
    const hand = (drawing.electricDevices || []).filter(d => d && Number(d.levelId) === id && d.auto !== true);
    const handAt = (kind, p) => hand.some(d => d.kind === kind && d.at && dist(d.at, p) < 1);
    const handOnWall = (kind, wallId, offset) => hand.some(d => d.kind === kind && d.wallId === wallId
      && Math.abs(Number(d.offset) - offset) < 1);
    const out = result.devices;
    const addWall = (kind, wall, offset, side, extra = {}) => {
      const frame = fg.wallFrame(wall);
      if (!frame) return null;
      const off = Math.max(0.1, Math.min(frame.len - 0.1, offset));
      if (handOnWall(kind, wall.id, off)) return null;
      const d = { id: newId(), levelId: id, kind, wallId: wall.id, offset: Math.round(off * 1000) / 1000,
        side: side === -1 ? -1 : 1, auto: true, ...extra };
      out.push(d);
      return d;
    };
    const addPoint = (kind, p, extra = {}) => {
      if (handAt(kind, p)) return null;
      const d = { id: newId(), levelId: id, kind, at: { x: Math.round(p.x * 1000) / 1000, y: 0, z: Math.round(p.z * 1000) / 1000 },
        auto: true, ...extra };
      out.push(d);
      return d;
    };

    const fxGeo = fx => { try { return fg.fixtureGeometry(walls, fx); } catch (e) { return null; } };
    const placedFx = fixtures.map(fx => ({ fx, geo: fxGeo(fx) })).filter(f => f.geo && f.geo.center);
    const inAnyLoop = p => loops.some(l => inLoop(p, l));

    // THE ROOMS: what each is, its edges, doors and fixtures.
    const rooms = loops.map(loop => {
      const tag = tags.find(t => inLoop(t.at, loop));
      const edges = edgesOf(loop, walls);
      const fx = placedFx.filter(f => inLoop(f.geo.center, loop));
      const kinds = new Set(fx.map(f => f.fx.kind));
      const doors = [];
      edges.forEach(edge => {
        openings.filter(o => o.type === 'door' && o.wallId === edge.wall.id
          && o.offset >= edge.lo - 0.1 && o.offset <= edge.hi + 0.1).forEach(o => {
          const half = (Number(o.width) || 3) / 2;
          const overhead = o.garage === true || o.doorStyle === 'overhead';
          const across = { x: 0, z: 0 };
          const outside = offFace(edge.frame, o.offset, -edge.side, 0.6);
          Object.assign(across, outside);
          const ext = o.doorType === 'ext' || overhead || (o.doorType !== 'int' && !inAnyLoop(outside));
          doors.push({ o, edge, half, overhead, ext, latch: o.hingeFlip ? -1 : 1, roomEdges: edges });
        });
      });
      const hasWindow = edges.some(edge => openings.some(o => o.type === 'window' && o.wallId === edge.wall.id
        && o.offset >= edge.lo - 0.1 && o.offset <= edge.hi + 0.1));
      let type, how;
      if (tag) {
        type = typeOfName(tag.name); how = 'tag';
        if (type === 'closet' && /STOR/.test(String(tag.name).toUpperCase()) && loop.area > 40) type = 'undev';
      } else {
        how = 'guess';
        if ([...kinds].some(k => BATH_FX.has(k))) type = 'bath';
        else if ([...kinds].some(k => KITCHEN_FX.has(k)) || (kinds.has('sink') && fx.length > 1)) type = 'kitchen';
        else if ([...kinds].some(k => LAUNDRY_FX.has(k))) type = 'laundry';
        else if ([...kinds].some(k => SHELF_FX.has(k)) && loop.area < 60) type = 'closet';
        else if (doors.some(d => d.overhead)) type = 'garage';
        else if (hasWindow && loop.area >= 70 && doors.filter(d => !d.ext).length >= 1 && id !== 1) type = 'bed';
        else if (id === 1 && loop.area > 200) { type = 'undev'; how = 'unknown'; }
        else { type = 'room'; how = 'unknown'; }
      }
      const name = tag ? String(tag.name || '').toUpperCase() : null;
      return { loop, tag, name, type, how, edges, fx, kinds, doors, hasWindow, area: loop.area };
    });

    // THE ROOM'S DOOR: the widest inside door, else the house door it has.
    const mainDoor = room => {
      const pool = room.doors.filter(d => !d.overhead);
      const inside = pool.filter(d => !d.ext);
      const from = inside.length ? inside : pool;
      return from.slice().sort((a, b) => b.half - a.half)[0] || null;
    };
    // SWITCHES AT A DOOR, ganged: the first a half foot past the latch jamb,
    // the next a third of a foot further on. Off the wall's end, the other
    // jamb.
    // TIGHT TO A CORNER (jb, 7 Dec 2026: "sometimes on the side wall if it is
    // tight (side of closet usually or the seperation wall if swing is other
    // direction"): round the corner on the latch side, the side wall's
    // room face, a half foot out of the corner and ganged on from there. Only
    // with no side wall there does it go to the hinge side.
    const gangs = new Map(), sideGangs = new Map();
    const sideWallSpot = door => {
      const { edge } = door;
      const cornerAlong = door.latch > 0 ? edge.hi : edge.lo;
      const corner = edge.frame.at(cornerAlong, faceOf(edge.frame, edge.side));
      let best = null;
      (door.roomEdges || []).forEach(e => {
        if (e === edge || e.wall === edge.wall) return;
        const face = faceOf(e.frame, e.side);
        [[e.lo, 1], [e.hi, -1]].forEach(([end, inward]) => {
          const p = e.frame.at(end, face);
          const d = Math.hypot(p.x - corner.x, p.z - corner.z);
          if (d < 1 && (!best || d < best.d)) best = { e, end, inward, d };
        });
      });
      return best;
    };
    const switchAt = door => {
      const n = gangs.get(door) || 0;
      gangs.set(door, n + 1);
      const { o, edge, half } = door;
      const step = half + SWITCH_OFF_JAMB_FT + n * GANG_FT;
      const along = o.offset + door.latch * step;
      if (along >= edge.lo + 0.3 && along <= edge.hi - 0.3) return addWall('switch', edge.wall, along, edge.side);
      const side = sideWallSpot(door);
      if (side) {
        const k = sideGangs.get(door) || 0;
        const at = side.end + side.inward * (SWITCH_OFF_JAMB_FT + k * GANG_FT);
        if (at >= side.e.lo + 0.3 && at <= side.e.hi - 0.3) {
          sideGangs.set(door, k + 1);
          return addWall('switch', side.e.wall, at, side.e.side);
        }
      }
      return addWall('switch', edge.wall, o.offset - door.latch * step, edge.side);
    };

    // OUTLETS ROUND A ROOM. Each wall face is cut at its doors and at the tall
    // pieces against it; what is left, corner to corner, makes RUNS of wall a
    // door or a tall piece ends. Along each run no spot is more than half the
    // spacing (6 ft) from an outlet.
    //
    // OFF THE OUTSIDE WALLS (jb, 7 Dec 2026: "its better to minimize the
    // outlets on the ext wall so i will place plugs on the interior wall
    // close to the exterior walls and then if there is a longspan of exterior
    // wall sometimes we need one or maybe 2 outlets in the ext wall, but try
    // to min those to get better insulation"): walking each run, the next
    // outlet goes as far on as the rule lets it, on an inside wall where one
    // is in reach -- so it lands on the inside wall at the outside corner --
    // and on the outside wall only where a long stretch of it leaves no
    // inside spot in reach.
    const isExterior = edge => {
      const midAlong = (edge.lo + edge.hi) / 2;
      return !inAnyLoop(offFace(edge.frame, midAlong, -edge.side, 0.6));
    };
    const runsOf = room => {
      const runs = [];
      let run = null, lastEnd = null, lastEdge = null;
      room.edges.forEach(edge => {
        const lo = edge.lo, hi = edge.hi;
        const ext = isExterior(edge);
        const blocks = [];
        openings.filter(o => o.type === 'door' && o.wallId === edge.wall.id).forEach(o => {
          const half = (Number(o.width) || 3) / 2;
          blocks.push([o.offset - half - 0.3, o.offset + half + 0.3]);
        });
        room.fx.filter(f => BLOCK_FX.has(f.fx.kind) && f.fx.wallId === edge.wall.id).forEach(f => {
          blocks.push([f.geo.alongStart - 0.2, f.geo.alongEnd + 0.2]);
        });
        let pieces = hi - lo > 0 ? [[lo, hi]] : [];
        blocks.forEach(([b0, b1]) => {
          pieces = pieces.flatMap(([a, b]) => (b1 <= a || b0 >= b ? [[a, b]]
            : [[a, Math.min(b, b0)], [Math.max(a, b1), b]].filter(([x, y]) => y - x > 0)));
        });
        // In the loop's own direction round the room.
        const ordered = pieces.map(([x, y]) => (edge.dir > 0 ? [x, y] : [y, x]))
          .sort((p, q) => edge.dir * (p[0] - q[0]));
        const startsAtCorner = ordered.length && Math.abs(ordered[0][0] - (edge.dir > 0 ? lo : hi)) < 0.01;
        // NOT UNDER A WINDOW (jb, 7 Dec 2026: "don't place the outlet under
        // the window go on whichever side is better"): a window is a gap in
        // where an outlet may go, not a break in the run, so the outlet goes
        // to the side of it the spacing wants.
        const windows = openings.filter(o => o.type === 'window' && o.wallId === edge.wall.id).map(o => {
          const half = (Number(o.width) || 3) / 2 + 0.25;
          return [o.offset - half, o.offset + half];
        });
        // Nor jammed in a corner: a foot clear of each end of the face.
        windows.push([lo - 1, lo + 1], [hi - 1, hi + 1]);
        ordered.forEach(([from, to], i) => {
          const len = Math.abs(to - from);
          // A piece carries on the run only round a bare corner from the
          // last edge's end.
          const carries = run && i === 0 && startsAtCorner && lastEdge && lastEnd;
          if (!carries) { run = { segs: [], len: 0, startCorner: i === 0 && startsAtCorner }; runs.push(run); }
          // The piece less its windows, in run distance from the piece's start.
          let open = [[0, len]];
          windows.forEach(([w0, w1]) => {
            const d0 = edge.dir * (w0 - from), d1 = edge.dir * (w1 - from);
            const g0 = Math.min(d0, d1), g1 = Math.max(d0, d1);
            open = open.flatMap(([x, y]) => (g1 <= x || g0 >= y ? [[x, y]]
              : [[x, Math.min(y, g0)], [Math.max(x, g1), y]].filter(([m, n]) => n - m > 0.05)));
          });
          open.forEach(([x, y]) => run.segs.push({ edge, from: from + edge.dir * x, dir: edge.dir,
            s0: run.len + x, s1: run.len + y, ext }));
          run.len += len;
          const endsAtCorner = i === ordered.length - 1 && Math.abs(to - (edge.dir > 0 ? hi : lo)) < 0.01;
          lastEnd = endsAtCorner; lastEdge = edge;
        });
        if (!ordered.length) { run = null; lastEnd = false; }
      });
      // Round the last corner back to the first edge.
      if (runs.length > 1 && lastEnd) {
        const first = runs[0], last = runs[runs.length - 1];
        if (first.startCorner && first !== last) {
          first.segs.forEach(sg => last.segs.push({ ...sg, s0: sg.s0 + last.len, s1: sg.s1 + last.len }));
          last.len += first.len;
          runs.shift();
        }
      }
      return runs;
    };
    const roomOutlets = new Set(); // the spacing ones: free to slide to a partner
    const outletsRound = (room, spacing, onlyOne = false) => {
      const reach = spacing / 2;
      let laid = 0;
      const at = (sg, sPos) => {
        const d = addWall('outlet', sg.edge.wall, sg.from + sg.dir * (sPos - sg.s0), sg.edge.side);
        if (d) roomOutlets.add(d);
        return d;
      };
      runsOf(room).forEach(run => {
        if (run.len < 1.5 || (onlyOne && laid)) return;
        if (onlyOne) {
          const sg = run.segs.find(x => !x.ext && x.s1 - x.s0 >= 1.5) || run.segs.find(x => x.s1 - x.s0 >= 1.5);
          if (sg && at(sg, (sg.s0 + sg.s1) / 2)) laid += 1;
          return;
        }
        // A short run gets one, in its middle (or the middle of its inside part).
        let p = 0, guard = 0;
        while (p < run.len - 1e-6 && guard++ < 200) {
          const lim = Math.min(run.len, p + reach);
          const inReach = run.segs.filter(sg => sg.s1 > p - 1e-6 && sg.s0 < lim + 1e-6);
          const best = (ext) => {
            let pick = null;
            inReach.filter(sg => sg.ext === ext).forEach(sg => {
              const pos = Math.min(sg.s1, lim);
              if (pos >= sg.s0 && (!pick || pos > pick.pos)) pick = { sg, pos };
            });
            return pick;
          };
          // The furthest on: the run's last outlet sits in the middle of what
          // is left when one is enough for the rest.
          let pick = best(false) || best(true);
          if (!pick) break;
          if (run.len - p <= 2 * reach && p === 0) {
            const mid = run.len / 2;
            const inner = run.segs.filter(sg => !sg.ext);
            const near = inner.map(sg => ({ sg, pos: Math.max(sg.s0, Math.min(sg.s1, mid)) }))
              .filter(c => Math.abs(c.pos - mid) <= reach)
              .sort((x, y) => Math.abs(x.pos - mid) - Math.abs(y.pos - mid))[0];
            if (near) pick = near;
            else {
              const sg = run.segs.find(x => x.s0 <= mid && x.s1 >= mid) || pick.sg;
              pick = { sg, pos: Math.max(sg.s0, Math.min(sg.s1, mid)) };
            }
          }
          if (at(pick.sg, pick.pos)) laid += 1;
          const next = pick.pos + reach;
          p = next > p ? next : p + reach;
        }
      });
      return laid;
    };

    // EVERY TOILET A VENT FAN OVER IT, EVERY BASIN A VANITY LIGHT ON THE WALL
    // BEHIND IT, centred, with an outlet beside (jb, 7 Dec 2026: "above each
    // vanity should be a wall mounted light", "a VENT above each toilet").
    // Whatever the room is called, and in no room at all: the fixture says it.
    // What it lays goes on `lights`, for the room's switch. Returns the fans
    // and the vanity lights it laid, and how many toilets it found.
    const bathFixtures = (fxList, lights) => {
      const fans = [], bars = [];
      const push = (d, into) => { if (d) { lights.push(d); into.push(d); } };
      const toilets = fxList.filter(f => TOILET_FX.has(f.fx.kind));
      // A TOILET BESIDE A TUB (jb, 7 Dec 2026: "position the vent so it is
      // centered on the toilet and also the tub so it would move forward on
      // the toilet centerline until the 2-6 halfway on the tub"): the fan
      // keeps to the toilet's centreline, out from its wall to level with the
      // middle of the tub's length.
      const tubs = placedFx.filter(t => t.fx.kind === 'tub');
      const fanSpot = f => {
        const c = f.geo.center, fr = f.geo.frame;
        if (!f.fx.wallId || !fr) return c;
        const sd = f.fx.side === -1 ? -1 : 1;
        const n = { x: fr.nx * sd, z: fr.nz * sd }, u = { x: fr.ux, z: fr.uz };
        const tub = tubs.map(t => {
          const d = { x: t.geo.center.x - c.x, z: t.geo.center.z - c.z };
          return { t, side: Math.abs(d.x * u.x + d.z * u.z), out: d.x * n.x + d.z * n.z };
        }).filter(k => k.side <= 5 && k.out > -1.5 && k.out < 4)
          .sort((a, b) => a.side - b.side)[0];
        return tub ? { x: c.x + n.x * tub.out, z: c.z + n.z * tub.out } : c;
      };
      toilets.forEach(f => push(addPoint('vent-fan', fanSpot(f)), fans));
      fxList.filter(f => BASIN_FX.has(f.fx.kind)).forEach(f => {
        let wall = null, along = 0, side = 1, lo = 0, hi = 0;
        if (f.fx.wallId && f.geo.wall) {
          wall = f.geo.wall; along = f.geo.along; side = f.fx.side;
          lo = f.geo.alongStart; hi = f.geo.alongEnd;
        } else {
          const spot = nearestFace(walls, openings, f.geo.center, 3);
          if (!spot) return;
          const half = (Number(f.geo.width) || 2) / 2;
          wall = spot.wall; along = spot.along; side = spot.side; lo = along - half; hi = along + half;
        }
        push(addWall('vanity', wall, along, side), bars);
        const len = fg.wallFrame(wall)?.len || 0;
        const by = hi + 0.5 <= len - 0.3 ? hi + 0.5 : lo - 0.5;
        addWall('outlet', wall, by, side);
      });
      return { fans, bars, toilets: toilets.length };
    };

    const lightsBy = new Map(); // room -> its switch's lights
    rooms.forEach(room => {
      const door = mainDoor(room);
      const lights = [];
      const light = (kind, p) => { const d = addPoint(kind, p); if (d) lights.push(d); return d; };
      const mid = middleOf(room.loop);
      const fxOf = set => room.fx.filter(f => set.has(f.fx.kind));
      switch (room.type) {
        // THE BATH'S SWITCHES (jb, 7 Dec 2026: "the switches i usually place
        // in WC - 2 beside the door or 3 if 2 sinks 1 for each light and one
        // for the vent fan"): ganged at the door, one a vanity light, one the
        // fans. No ceiling light ("don't need the extra ceiling light in the
        // WCs", jb, 7 Dec 2026).
        case 'bath': {
          const got = bathFixtures(room.fx, lights);
          const fans = got.fans.slice();
          if (!got.toilets) { const f = light('vent-fan', mid); if (f) fans.push(f); }
          const groups = got.bars.map(b => [b]);
          if (fans.length) groups.push(fans);
          room.switchGroups = groups;
          break;
        }
        case 'kitchen': {
          // OVER THE SINK AND THE RANGE, but out past the counter's front in
          // the walking part of the kitchen (jb, 7 Dec 2026: "move the lights
          // above the sink and stove back a bit into the 'walking' part of
          // the kitchen"): 1'-6" off the counter's front, on the fixture's
          // centreline. The island's stays over the island.
          const WALK_OUT_FT = 1.5;
          const walkSpot = f => {
            const fr = f.geo.frame;
            if (!f.fx.wallId || !fr) return f.geo.center;
            const sd = f.fx.side === -1 ? -1 : 1;
            const deep = Math.max(2, Number(f.fx.depth) || Number(f.geo.depth) || 2);
            const foot = fr.at(f.geo.along, faceOf(fr, sd));
            return { x: foot.x + fr.nx * sd * (deep + WALK_OUT_FT), z: foot.z + fr.nz * sd * (deep + WALK_OUT_FT) };
          };
          const over = [...fxOf(new Set(['island'])).map(f => f.geo.center),
            ...fxOf(new Set(['sink', 'sinkbase', 'stove'])).map(walkSpot)];
          over.forEach(p => light('light', p));
          if (!over.length) light('light', mid);
          // AN OPEN KITCHEN / LIVING: the rest of the room lit as an open
          // room, clear of the lights over the island, sink and range.
          if (room.area > 200) {
            gridIn(room.loop, OPEN_LIGHT_FT)
              .filter(p => !over.some(q => dist(p, q) < 6))
              .forEach(p => light('pot', p));
          }
          room.fx.forEach(f => {
            const fx = f.fx;
            if (!fx.wallId) return;
            const wall = f.geo.wall, side = fx.side;
            if (fx.kind === 'stove') addWall('stove-outlet', wall, f.geo.along, side);
            else if (fx.kind === 'fridge' || fx.kind === 'fridge30' || fx.kind === 'dish') addWall('outlet', wall, f.geo.along, side);
            else if (fx.kind === 'sink' || fx.kind === 'sinkbase') {
              addWall('outlet', wall, f.geo.alongStart - 1, side);
              addWall('outlet', wall, f.geo.alongEnd + 1, side);
            }
            // No undercabinet lights laid (jb, 7 Dec 2026: "lets take off the
            // undercabinet lights"); + ELECTRIC still places one by hand.
          });
          outletsRound(room, KITCHEN_SPACING_FT);
          break;
        }
        case 'laundry': {
          light('light', mid);
          room.fx.forEach(f => {
            if (!f.fx.wallId) return;
            if (f.fx.kind === 'dryer') addWall('dryer-outlet', f.geo.wall, f.geo.along, f.fx.side);
            if (f.fx.kind === 'washer') addWall('outlet', f.geo.wall, f.geo.along, f.fx.side);
          });
          break;
        }
        case 'mech':
          light('light', mid);
          outletsRound(room, SPACING_FT, true);
          break;
        case 'closet':
          if (room.area >= 20 && door) light('light', mid);
          break;
        case 'garage':
          gridIn(room.loop, GARAGE_LIGHT_FT).forEach(p => light('light', p));
          outletsRound(room, SPACING_FT);
          break;
        case 'hall': {
          const b = box(room.loop);
          const long = Math.max(b.x1 - b.x0, b.z1 - b.z0);
          const pts = long > 14 ? gridIn(room.loop, 10) : [mid];
          pts.forEach(p => light('light', p));
          if (long > 15) outletsRound(room, SPACING_FT, true);
          break;
        }
        case 'open': {
          const pts = gridIn(room.loop, OPEN_LIGHT_FT);
          pts.forEach(p => light(pts.length > 1 ? 'pot' : 'light', p));
          outletsRound(room, SPACING_FT);
          break;
        }
        case 'undev':
          gridIn(room.loop, UNDEV_LIGHT_FT).forEach(p => light('light', p));
          outletsRound(room, SPACING_FT);
          break;
        default: // bed, room
          light('light', mid);
          outletsRound(room, SPACING_FT);
      }
      if (room.type !== 'bath') bathFixtures(room.fx, lights);
      if (lights.length && door) {
        (room.switchGroups || [lights]).forEach(group => {
          const sw = group.length ? switchAt(door) : null;
          if (sw) group.forEach(d => { d.switchId = sw.id; });
        });
      }
      lightsBy.set(room, lights);
    });

    // A toilet or basin the room finder put in no room (walls not closed
    // round it) still gets its fan and its light, unswitched.
    bathFixtures(placedFx.filter(f => !inAnyLoop(f.geo.center)), []);

    // BACK TO BACK (jb, 7 Dec 2026: "place the outlets in opposite rooms on
    // the same stud but op side of the stud ... the wires will be tidier"):
    // a spacing outlet within 3 ft of one on the other face of the same wall
    // slides to sit beside it, 1 1/2" over -- the stud between them. "When
    // possible, if not that's ok": never into a door or under a window, and
    // not where it would leave more than the spacing to the next outlet on
    // its own face.
    const STUD_FT = 1.5 / 12, PAIR_FT = 3;
    const clearAt = (wallId, off) => !openings.some(o => o.wallId === wallId
      && Math.abs(off - o.offset) < (Number(o.width) || 3) / 2 + (o.type === 'door' ? 0.3 : 0.25));
    const paired = new Set();
    out.filter(d => roomOutlets.has(d)).forEach(d => {
      if (paired.has(d)) return;
      const mate = out.filter(m => m !== d && m.wallId === d.wallId && m.side !== d.side && !paired.has(m)
        && (m.kind === 'outlet' || m.kind === 'stove-outlet' || m.kind === 'dryer-outlet')
        && Math.abs(m.offset - d.offset) <= PAIR_FT)
        .sort((a, b) => Math.abs(a.offset - d.offset) - Math.abs(b.offset - d.offset))[0];
      if (!mate) return;
      const len = fg.wallFrame(walls.find(w => w.id === d.wallId))?.len || 0;
      const way = d.offset >= mate.offset ? 1 : -1;
      const tries = [mate.offset + way * STUD_FT, mate.offset - way * STUD_FT];
      const sameFace = out.filter(m => m !== d && m.wallId === d.wallId && m.side === d.side && /outlet/.test(m.kind));
      const keepsSpacing = t => {
        const before = sameFace.filter(m => m.offset < d.offset).map(m => m.offset);
        const after = sameFace.filter(m => m.offset > d.offset).map(m => m.offset);
        const b = before.length ? Math.max(...before) : null, a = after.length ? Math.min(...after) : null;
        return (b === null || t - b <= SPACING_FT) && (a === null || a - t <= SPACING_FT);
      };
      const to = tries.find(t => t > 0.3 && t < len - 0.3 && clearAt(d.wallId, t) && keepsSpacing(t));
      if (to === undefined) return;
      d.offset = Math.round(to * 1000) / 1000;
      paired.add(d); paired.add(mate);
    });

    // A LIGHT OUTSIDE EVERY EXTERIOR DOOR, switched inside it.
    rooms.forEach(room => room.doors.filter(d => d.ext).forEach(door => {
      const { o, edge, half } = door;
      const fr = edge.frame;
      let along = o.offset + door.latch * (half + 0.75);
      if (along < 0.3 || along > fr.len - 0.3) along = o.offset - door.latch * (half + 0.75);
      const lamp = addWall('wall-light', edge.wall, along, -edge.side);
      if (!lamp) return;
      const atDoor = door.overhead ? mainDoor(room) : door;
      if (!atDoor) return;
      const sw = switchAt(atDoor);
      if (sw) lamp.switchId = sw.id;
    }));

    // ALARMS. An SD inside each bedroom by its door; one SD/CO for the floor.
    const beds = rooms.filter(r => r.type === 'bed');
    const kitchens = rooms.filter(r => r.type === 'kitchen');
    const okForCo = p => inAnyLoop(p) && !kitchens.some(k => inLoop(p, k.loop))
      && !beds.some(b => inLoop(p, b.loop)) && !kitchens.some(k => edgeDist(p, k.loop.points) < 3 && inLoop(p, k.loop));
    const outsideDoors = [];
    beds.forEach(room => {
      const door = mainDoor(room);
      if (!door) { addPoint('smoke', middleOf(room.loop)); return; }
      addPoint('smoke', offFace(door.edge.frame, door.o.offset, door.edge.side, ALARM_IN_FT));
      if (!door.ext) outsideDoors.push(offFace(door.edge.frame, door.o.offset, -door.edge.side, ALARM_IN_FT));
    });
    let co = null;
    if (outsideDoors.length) {
      const avg = { x: outsideDoors.reduce((s, p) => s + p.x, 0) / outsideDoors.length,
        z: outsideDoors.reduce((s, p) => s + p.z, 0) / outsideDoors.length };
      co = okForCo(avg) ? avg : outsideDoors.find(okForCo) || outsideDoors[0];
    } else {
      const mech = rooms.find(r => r.type === 'mech' && mainDoor(r) && !mainDoor(r).ext);
      if (mech) {
        const d = mainDoor(mech);
        co = offFace(d.edge.frame, d.o.offset + d.latch * (d.half + 1.5), -d.edge.side, ALARM_IN_FT);
      } else {
        const order = ['hall', 'open', 'undev', 'room', 'garage'];
        const host = rooms.filter(r => order.includes(r.type))
          .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || b.area - a.area)[0];
        if (host && host.type !== 'garage') co = middleOf(host.loop);
      }
    }
    if (co) addPoint('co-smoke', co);

    // TWO-WAY AT EVERY STAIR (jb's sheets): a three-way switch at the top and
    // one at the foot, each by the flight, each working a light over its end
    // -- and each light names both switches, so either one works both. Each
    // floor lays its own half (the top on the floor the flight goes DN from,
    // the foot on the floor it lands on), under ids made from the stair's, so
    // a REGENERATE of one floor still meets the other floor's half.
    stairEnds(drawing, id).forEach(({ stair, end, at, dir }) => {
      const own = `ae-st${stair.id}-${end}`, other = `ae-st${stair.id}-${end === 'top' ? 'foot' : 'top'}`;
      const spot = nearestFace(walls, openings, at);
      if (!spot) return;
      const sw = addWall('switch3', spot.wall, spot.along, spot.side, { id: `${own}-sw` });
      if (!sw) return;
      // The light over the end, a couple of feet along the flight (top) or
      // past its foot -- kept to a room.
      let lp = { x: at.x + dir.x * 2, z: at.z + dir.z * 2 };
      if (!inAnyLoop(lp)) lp = { x: at.x - dir.x * 1, z: at.z - dir.z * 1 };
      addPoint('light', lp, { id: `${own}-lt`, switchId: sw.id, switchIds: [`${other}-sw`] });
    });

    result.rooms = rooms.map(r => ({ name: r.name, type: r.type, how: r.how, area: Math.round(r.area) }));
    return result;
  };

  // THE FLOORS THAT HAVE AN ELECTRIC CARD.
  const electricLevels = drawing => {
    const LV = window.DraftLayerViews;
    return (drawing.levels || []).filter(level => !LV || typeof LV.layerViewsForLevelId !== 'function'
      || LV.layerViewsForLevelId(level.id).some(v => v.id === 'e-power')).map(level => Number(level.id));
  };

  const ROOM_LABEL = { bath: 'BATH', kitchen: 'KITCHEN', laundry: 'LAUNDRY', mech: 'MECH.', garage: 'GARAGE',
    closet: 'CLOSET', bed: 'BEDROOM', hall: 'HALL', open: 'OPEN ROOM', undev: 'UNDEVELOPED', room: 'ROOM' };

  window.DraftAutoElectric = Object.freeze({ layLevel, electricLevels, typeOfName, ROOM_LABEL, levelParts, nearestFace, stairEnds });
})();
