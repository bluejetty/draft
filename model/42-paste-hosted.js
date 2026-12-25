// ── A COPY OF WHAT HANGS ON SOMETHING (jb, 25 Dec 2026) ───────────────────
//
// Elevators, signs, window wells, deck stairs and holes cut by hand did not
// copy ("do the ... copying", off the audit's list): each names what it is on
// -- a wall, a deck's edge, a floor -- and a paste had nowhere to put it.
// Here is where each lands: on the same spot when that is free (another
// floor), else the nearest clear spot beside the first, along its own wall or
// deck edge, or inside its own floor. When its wall or floor comes in the
// same paste it goes on that one's copy, exactly where it was.
//
// model/08 pasteHeld asks `land` for each; false leaves it out and is said.
(() => {
  const TYPES = new Set(['elevator', 'sign', 'windowwell', 'deckstair', 'hole']);
  const GAP_FT = 1;
  const STEPS = 40;
  const PG = () => window.DraftGeometry2D;
  const same = (a, b) => String(a) === String(b);
  // 0, then a step one way and the other, further out each time.
  const tries = (step, ok) => {
    if (ok(0)) return 0;
    for (let k = 1; k <= STEPS; k += 1) {
      if (ok(k * step)) return k * step;
      if (ok(-k * step)) return -k * step;
    }
    return null;
  };
  const boxOf = ring => ({ x0: Math.min(...ring.map(p => p.x)), x1: Math.max(...ring.map(p => p.x)),
    z0: Math.min(...ring.map(p => p.z)), z1: Math.max(...ring.map(p => p.z)) });
  const shifted = (b, dx, dz) => ({ x0: b.x0 + dx, x1: b.x1 + dx, z0: b.z0 + dz, z1: b.z1 + dz });
  const meet = (a, b) => a.x0 < b.x1 - 0.01 && a.x1 > b.x0 + 0.01 && a.z0 < b.z1 - 0.01 && a.z1 > b.z0 + 0.01;
  const EPS = 1e-6;

  // ── ALONG A WALL: a sign or a window well ───────────────────────────────
  const alongWall = (copy, wall, widthOf, others) => {
    const fr = window.DraftWindowWells?.wallFrame(wall);
    if (!fr) return false;
    const w = widthOf(copy), at = Number(copy.alongFt) || 0;
    const by = tries(w + GAP_FT, d => {
      const t = at + d;
      if (d !== 0 && (t - w / 2 < -EPS || t + w / 2 > fr.len + EPS)) return false;
      return !others.some(o => same(o.wallId, wall.id) && o.side === copy.side
        && Math.abs(Number(o.alongFt) - t) < (w + widthOf(o)) / 2 - 0.01);
    });
    if (by == null) return false;
    copy.alongFt = Math.round((at + by) * 192) / 192;
    return true;
  };
  const wallById = id => (drawing.walls || []).find(w => same(w.id, id)) || null;
  const landSign = (copy, raw, { wallIds, exact }) => {
    const S = window.DraftSigns, M = window.ModelSigns;
    if (!S || !M) return false;
    if (wallIds.has(String(raw.wallId))) { copy.wallId = wallIds.get(String(raw.wallId)); return true; }
    if (!M.viewOk()) return false;
    let wall = wallById(raw.wallId);
    if (!wall) return false;
    if (Number(wall.levelId) !== Number(copy.levelId)) {
      // ANOTHER FLOOR: the wall there that stands where this one does.
      const F = S.frame(raw, wall);
      const hit = F && M.hitAt({ x: F.o.x + F.out.x * 0.1, z: F.o.z + F.out.z * 0.1 });
      if (!hit || hit.dist > 1) return false;
      wall = hit.wall;
      Object.assign(copy, { wallId: wall.id, alongFt: hit.alongFt, side: hit.side });
    }
    return exact || alongWall(copy, wall, S.widthFt, M.all().filter(s => (S.valueOf(s, 'baseIn') < S.valueOf(copy, 'baseIn') + S.valueOf(copy, 'heightIn'))
      && (S.valueOf(copy, 'baseIn') < S.valueOf(s, 'baseIn') + S.valueOf(s, 'heightIn'))));
  };
  const landWell = (copy, raw, { wallIds, exact }) => {
    const W = window.DraftWindowWells, M = window.ModelWindowWells;
    if (!W || !M || !M.viewOk()) return false;
    copy.levelId = 1;
    const carried = wallIds.has(String(raw.wallId));
    if (carried) copy.wallId = wallIds.get(String(raw.wallId));
    const wall = wallById(copy.wallId);
    if (!wall) return false;
    if (!carried && !exact && !alongWall(copy, wall, w => W.valueOf(w, 'widthIn') / 12, M.all())) return false;
    M.settleGrade(copy);
    return true;
  };

  // ── ALONG A DECK'S EDGES ────────────────────────────────────────────────
  const landDeckStair = (copy, raw, { hostIds, exact }) => {
    const D = window.DraftDeckStairs, M = window.ModelDeckStairs;
    if (!D || !M || !M.viewOk()) return false;
    const w = D.widthFt(copy);
    const put = hit => {
      copy.start = { x: hit.start.x, z: hit.start.z };
      copy.dir = { x: hit.dir.x, z: hit.dir.z };
      copy.deckId = hit.deck.id ?? null;
    };
    if (hostIds.has(String(raw.deckId))) copy.deckId = hostIds.get(String(raw.deckId));
    else if (!exact) {
      const e = { x: -copy.dir.z, z: copy.dir.x }, from = { x: copy.start.x, z: copy.start.z };
      const others = M.all().filter(s => Number(s.levelId) === Number(copy.levelId));
      const clear = hit => !!hit && !hit.house && !others.some(s =>
        Math.hypot(s.start.x - hit.start.x, s.start.z - hit.start.z) < (w + D.widthFt(s)) / 2 - 0.01);
      let hit = null;
      tries(w + GAP_FT, d => {
        const p = { x: from.x + e.x * d, z: from.z + e.z * d };
        const h = M.edgeNear(Number(copy.levelId), p, w * 12, 0.25);
        const on = clear(h) && Math.hypot(h.start.x - p.x, h.start.z - p.z) < 0.25
          && h.dir.x * raw.dir.x + h.dir.z * raw.dir.z > 0.99;
        if (on) hit = h;
        return on;
      });
      // NO ROOM ON THAT EDGE: the middle of another open one of the same deck.
      if (!hit) {
        const deck = (drawing.floors || []).find(f => same(f.id, raw.deckId));
        (deck?.points || []).some((a, i, pts) => {
          const b = pts[(i + 1) % pts.length];
          if (Math.hypot(b.x - a.x, b.z - a.z) < w) return false;
          const h = M.edgeNear(Number(copy.levelId), { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, w * 12, 0.25);
          if (clear(h)) hit = h;
          return !!hit;
        });
      }
      if (!hit) return false;
      put(hit);
    }
    M.settleGrade(copy);
    return true;
  };

  // ── AN ELEVATOR, beside the first; the floors it serves are its own ─────
  const landElevator = (copy, raw, { exact }) => {
    const E = window.DraftElevators, M = window.ModelElevators;
    if (!E || !M || !M.viewOk()) return false;
    // Copied on a floor it only passes through, it starts where the first does.
    if (E.roleOn(raw, copy.levelId, drawing.levels)) copy.levelId = raw.levelId;
    copy.at = { x: raw.at.x, z: raw.at.z };
    if (exact) return true;
    const serves = new Set(E.floorsOf(copy, drawing.levels));
    const boxes = M.all().filter(o => E.floorsOf(o, drawing.levels).some(id => serves.has(id))).map(o => boxOf(M.footprintOf(o)));
    const own = boxOf(M.footprintOf(copy));
    const by = tries(own.x1 - own.x0 + GAP_FT, d => !boxes.some(b => meet(shifted(own, d, 0), b)));
    if (by == null) return false;
    copy.at.x += by;
    return true;
  };

  // ── A HOLE CUT BY HAND, inside the same floor, roof or ground ───────────
  const ringOf = pts => (PG()?.flattenLoop ? PG().flattenLoop(pts) : pts);
  const inside = (ring, p) => {
    let on = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const a = ring[i], b = ring[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) on = !on;
    }
    return on;
  };
  const landHole = (copy, raw, { hostIds, exact }) => {
    copy.id = newDrawingItemId('opening');
    const pts = copy.points || [];
    if (pts.length < 3) return false;
    copy.levelId = raw.levelId;
    if (hostIds.has(String(raw.hostId))) {
      const host = [...(drawing.floors || []), ...(drawing.roofs || [])].find(o => same(o.id, hostIds.get(String(raw.hostId))));
      if (!host) return false;
      copy.hostId = host.id;
      copy.levelId = host.levelId;
      return true;
    }
    const own = ringOf(pts);
    const holds = host => {
      if (raw.hostType === 'ground') return (dx, dz) => own.every(p => window.ModelGround?.at({ x: p.x + dx, z: p.z + dz }));
      const ring = ringOf(host.points);
      return (dx, dz) => own.every(p => inside(ring, { x: p.x + dx, z: p.z + dz }));
    };
    const shown = raw.hostType === 'ground' ? (window.ModelGround?.shown() ? [{ id: 'ground', levelId: raw.levelId }] : [])
      : raw.hostType === 'roof' ? pickRoofs() : floors();
    // Its own floor when that is on the plan, else the one here that takes it.
    const host = shown.find(o => same(o.id, raw.hostId)) || shown.find(o => holds(o)(0, 0));
    if (!host) return false;
    copy.hostId = host.id;
    copy.levelId = host.levelId;
    if (exact) return true;
    const fits = holds(host), box = boxOf(own);
    const others = (drawing.surfaceOpenings || []).filter(o => same(o.hostId, host.id) && (o.points || []).length >= 3)
      .map(o => boxOf(ringOf(o.points)));
    const ok = (dx, dz) => fits(dx, dz) && !others.some(b => meet(shifted(box, dx, dz), b));
    const w = box.x1 - box.x0 + GAP_FT, d = box.z1 - box.z0 + GAP_FT;
    let by = tries(w, v => ok(v, 0)), across = true;
    if (by == null) { by = tries(d, v => ok(0, v)); across = false; }
    if (by == null) return false;
    copy.points = pts.map(p => ({ ...p, x: p.x + (across ? by : 0), z: p.z + (across ? 0 : by) }));
    return true;
  };

  const LAND = { elevator: landElevator, sign: landSign, windowwell: landWell, deckstair: landDeckStair, hole: landHole };
  const WHERE = {
    elevator: 'an ELEVATOR pastes on a floor plan',
    sign: 'a SIGN needs clear room on its wall, or a wall in the same place on this floor',
    windowwell: 'a WINDOW WELL pastes on the BASEMENT or FOUNDATION plan, where its wall has clear room',
    deckstair: 'a DECK STAIR pastes on the FLOOR LAYOUT, where its deck has a clear open edge',
    hole: 'a hole needs a clear spot inside a floor on this plan',
  };
  const NAMES = { elevator: 'ELEVATOR', sign: 'SIGN', windowwell: 'WINDOW WELL', deckstair: 'DECK STAIR', hole: 'HOLE' };
  const names = types => [...new Set(types)].map(t => NAMES[t]).join(', ');
  window.ModelPasteHosted = Object.freeze({
    holds: type => TYPES.has(type),
    // A STAIR'S OWN HOLE goes with its stair, which cuts one for its copy.
    copies: entry => entry.type !== 'hole' || handHole(entry.item),
    // `turned`: the copy is about to be mirrored or arrayed from its own
    // spot. Only an elevator goes by itself there; the rest slide on what
    // they hang on, so they stay behind as they always have.
    land: (copy, raw, ctx) => !(ctx.turned && raw && LAND[ctx.type] !== landElevator) && !!LAND[ctx.type]?.(copy, raw, ctx),
    nowhere: types => `NOT PASTED -- ${[...new Set(types)].map(t => WHERE[t]).join('; ')}.`,
    landed: types => `PASTED ${names(types)} -- drag ${types.length === 1 ? 'it' : 'each one'} where it goes.`,
  });
})();
