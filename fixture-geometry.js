// FIXTURE GEOMETRY — where a fixture's rectangle actually lands on a wall.
//
// Pulled out of MODEL.dc.html so both boards can draw a fixture from ONE copy
// of the maths. render-2d.js's drawFixture2D asks its caller for `wallFrame`,
// `wallCross` and `fixtureGeometry`; before this file the only place those
// existed was the Model Space component, so the MODEL.html board could not
// paint a sink without duplicating them. Duplicated geometry is geometry that
// drifts, and a fixture drawn two ways is worse than a fixture drawn once.
//
// Everything here is pure. It works on plain { x, y, z } points and a walls
// ARRAY passed in by the caller — no component state, no THREE, no canvas.
// The one dependency is wall-types.js, for the assembly width that decides
// which face of a wall the fixture backs onto.
//
// The four functions, and why they come as a set:
//
//   wallFrame(wall)                  the wall's own axes: unit vector along it,
//                                    unit normal across it, and where its two
//                                    faces sit relative to the drawn line.
//   wallCross(wall, frame, other)    feet along this wall where another wall's
//                                    centreline crosses it.
//   fixtureGeometry(walls, fixture)  the fixture's four corners and centre.
//   tubGeometry(walls, fixture, ...) the same, for a tub in an alcove, which
//                                    stretches to fit and grows decks either
//                                    side of what it cannot fill.
//
// fixtureGeometry hands the tub case to tubGeometry, tubGeometry needs
// wallCross and wallFrame to find the alcove's far end, and both frames come
// from wallFrame. Splitting any one of them out again would only move the
// dependency, not remove it.
if (!window.DraftFixtureGeometry) {
(() => {
  // The tub's own spec, and it lives here rather than at the call sites: a tub
  // is the one fixture whose drawn length is not the length it was placed at.
  // THE TUB IS ITS OWN SIZE (Movie, 24 Oct: "the tub should only be 42 x 72
  // (not 73), but should have the extra 1/2" on each side (so will need 73
  // space but tub is 72"): it no longer grows to fill an alcove. It grew up
  // to 6", and a 72" tub in a 73 3/4" alcove read 42X73.
  const TUB_STRETCH_MAX_FT = 0;
  // SLACK UNDER AN INCH IS GAP, NOT DECK: an alcove a hair longer than the
  // tub and its two half inches draws no sliver of a deck strip.
  const TUB_DECK_MIN_FT = 1 / 12;
  // HOW FAR PAST ITS BACK WALL'S END A TUB MAY STAND: to the face of a
  // side wall that wall stops short of (an alcove), or for a plain tub, the
  // corner it was set in (FLIP, jb 7 Dec 2026). The shelves' allowance.
  const TUB_OVER_FT = 1;
  const TUB_MIN_LENGTH_FT = 4;       // an alcove shorter than this can't take the tub
  // NOR A ROOM'S LENGTH OF DECK (jb, 29 Nov 2026): a tub's tap end in the
  // corner of a long wall drew a deck strip from its far end clear across
  // the room, under the toilet and the vanity. Past 2' the leftover is
  // floor, not deck.
  const TUB_DECK_MAX_FT = 2;
  // Not read in this file: drawFixture2D takes it through env, and the kitchen
  // island reads it to stand its cabinet off the counter. It lives here because
  // it is the fixture's spec and both boards need the same number -- a counter
  // that overhangs by a different amount on each page is the drift this module
  // was extracted to stop.
  // HALF AN INCH (Movie, 24 Oct: "should only be 1/2" over the edge of
  // cabinet").
  const COUNTER_OVERHANG_FT = 0.5 / 12; // countertop edge past the cabinet face

  // ── AN ISLAND'S OWN COUNTER (jb, 1 Dec 2026) ─────────────────────────
  //
  // "for ISLAND OBJ/PROP can we have the ability to change the OVERHANG of
  // each end (all 4 ends) and show a dotted line where the lower cabinet
  // edge [is] located" -- "make it default overhang 1" on all sides except
  // make one side extra ft, cabinet 2' -- island 3'2"" -- "put in a 2x4 wall
  // behind the cabinet actually ... make it 42" total" -- "make it 3.5"".
  // WIDTH and DEPTH stay the CABINET. FRONT is the seating side, away from
  // the counter the island stands off (its doors face that counter, its
  // BACK); LEFT and RIGHT as a person standing at the FRONT facing the
  // island sees them, the OBJ / PROP views' own convention. The 2x4 WALL
  // stands against the cabinet's front, and FRONT overhang runs past it.
  // An island saved with no `overhang` is how every island drew before: a
  // half inch all round and no wall, so a drawing opens unchanged.
  const ISLAND_SIDES = Object.freeze(['front', 'back', 'left', 'right']);
  const ISLAND_WALL_FT = 3.5 / 12;
  const ISLAND_DEFAULT_DEPTH_FT = 2;
  // 1" + 24" cabinet + 3 1/2" wall + 13 1/2" = 42".
  const ISLAND_DEFAULT_OVERHANG = Object.freeze({ front: 13.5 / 12, back: 1 / 12, left: 1 / 12, right: 1 / 12 });
  const islandOverhang = fixture => {
    const o = fixture && fixture.overhang;
    const out = {};
    ISLAND_SIDES.forEach(side => {
      const n = o ? Number(o[side]) : NaN;
      out[side] = Number.isFinite(n) && n >= 0 ? n : COUNTER_OVERHANG_FT;
    });
    return out;
  };
  const islandWallFt = fixture => (fixture && fixture.kneeWall === true ? ISLAND_WALL_FT : 0);
  // Standing at the FRONT facing the island, is the low-along end on the
  // left? World x right and z down, as the plan draws it.
  const islandLeftIsLow = geo => {
    const f = geo.frame;
    const lo = f.at(geo.alongStart, geo.frontOff), hi = f.at(geo.alongEnd, geo.frontOff), back = f.at(geo.alongStart, geo.backOff);
    const dx = back.x - lo.x, dy = back.z - lo.z;
    return (dy * (hi.x - lo.x) - dx * (hi.z - lo.z)) < 0;
  };
  // THE COUNTER'S REACH past the cabinet, in the island's own terms: `lo`
  // and `hi` along its wall past alongStart / alongEnd, `back` past the
  // back face, `front` past the front face (the wall, when on, included).
  // `wall` is the 2x4's thickness, 0 for none.
  const islandReach = (fixture, geo) => {
    const oh = islandOverhang(fixture);
    const wall = islandWallFt(fixture);
    const leftLow = geo && geo.frame ? islandLeftIsLow(geo) : true;
    return { lo: leftLow ? oh.left : oh.right, hi: leftLow ? oh.right : oh.left,
      back: oh.back, front: wall + oh.front, wall, leftIsLow: leftLow, overhang: oh };
  };
  // THE COUNTER'S OUTLINE in plan, world feet: a press anywhere on the
  // top picks the island, overhang and all.
  const islandCounterRing = (fixture, geo) => {
    if (!fixture || fixture.kind !== 'island' || !geo || !geo.frame) return null;
    const r = islandReach(fixture, geo);
    const dir = geo.frontOff >= geo.backOff ? 1 : -1;
    const a0 = geo.alongStart - r.lo, a1 = geo.alongEnd + r.hi;
    const c0 = geo.backOff - dir * r.back, c1 = geo.frontOff + dir * r.front;
    const P = (a, c) => geo.frame.at(a, c);
    // A PENINSULA'S TOP turns the corner over its 4" deck (peninsulaOf).
    const pen = geo.peninsula;
    if (pen) {
      const inner = pen.innerAlong - pen.corner * r.back;
      const end = pen.corner > 0 ? a1 : a0;
      return pen.corner > 0
        ? [P(a0, c0), P(inner, c0), P(inner, pen.deckOff), P(end, pen.deckOff), P(a1, c1), P(a0, c1)]
        : [P(end, pen.deckOff), P(inner, pen.deckOff), P(inner, c0), P(a1, c0), P(a1, c1), P(a0, c1)];
    }
    return [P(a0, c0), P(a1, c0), P(a1, c1), P(a0, c1)];
  };
  // THE TOP AS RECTANGLES in the island's own [a0, a1, c0, c1] terms: the
  // one over the cabinet, and for a peninsula the one over its deck, so a
  // counter that melds with the run beside it reads as one.
  const islandCounterRects = (fixture, geo) => {
    if (!fixture || fixture.kind !== 'island' || !geo || !geo.frame) return [];
    const r = islandReach(fixture, geo);
    const dir = geo.frontOff >= geo.backOff ? 1 : -1;
    const a0 = geo.alongStart - r.lo, a1 = geo.alongEnd + r.hi;
    const c0 = geo.backOff - dir * r.back, c1 = geo.frontOff + dir * r.front;
    const out = [[a0, a1, c0, c1]];
    const pen = geo.peninsula;
    if (pen) {
      const inner = pen.innerAlong - pen.corner * r.back;
      const end = pen.corner > 0 ? a1 : a0;
      out.push([Math.min(inner, end), Math.max(inner, end), pen.deckOff, c0]);
    }
    return out;
  };
  // AN ISLAND SEEN IN A SECTION (jb, 1 Dec 2026: "doesn't show a wall in
  // elev ... should be an actual pony wall to underside of counter"), in
  // inches as fixture-profiles.js faces are: 'front' across its width,
  // centred on the cabinet, `a` running with its wall (alongStart low);
  // 'side' out from the cabinet's back (its door side, toward the counter
  // it stands off). The counter 1 1/2" thick on top at 36", the cabinet
  // with its toe kick under the doors, the 2x4 PONY WALL floor to the
  // underside of the counter.
  const ISLAND_COUNTER_TOP_IN = 36, ISLAND_BODY_TOP_IN = 34.5, ISLAND_KICK_IN = 4, ISLAND_KICK_BACK_IN = 3;
  const islandFace = (fixture, view, geo) => {
    if (!fixture || fixture.kind !== 'island') return null;
    const r = islandReach(fixture, geo);
    const w = (Number(fixture.width) || 0) * 12, d = (Number(fixture.depth) || 0) * 12;
    const wall = r.wall * 12;
    const T = ISLAND_COUNTER_TOP_IN, B = ISLAND_BODY_TOP_IN, K = ISLAND_KICK_IN;
    const box = (x0, x1, y0, y1) => [x0, y0, x1, y0, x1, y1, x0, y1, x0, y0];
    if (view === 'front') {
      const c0 = -w / 2 - r.lo * 12, c1 = w / 2 + r.hi * 12;
      const top = box(c0, c1, B, T);
      const body = box(-w / 2, w / 2, 0, B);
      const polys = [top, body];
      if (!(wall > 0)) polys.push([-w / 2, K, w / 2, K]);
      return { w: c1 - c0, sil: [top, body], polys };
    }
    const c0 = -r.back * 12, c1 = d + r.front * 12;
    const top = box(c0, c1, B, T);
    const cab = box(0, d, K, B), kick = box(ISLAND_KICK_BACK_IN, d, 0, K);
    const polys = [top, cab, kick];
    const sil = [top, cab, kick];
    if (wall > 0) { const pw = box(d, d + wall, 0, B); polys.push(pw); sil.push(pw); }
    return { w: c1 - c0, sil, polys, ponyWall: wall > 0 ? [d, d + wall] : null };
  };
  // A SINK IN THE ISLAND: 'double' (a double drop-in, centred on the
  // cabinet) or none. Only the double for now (jb, 1 Dec 2026).
  const islandSinkOf = fixture => (fixture && fixture.kind === 'island' && fixture.sink === 'double' ? 'double' : null);
  // ── A PENINSULA (jb, 8 Dec 2026) ──────────────────────────────────────
  //
  // "make a similar peice but call it PENINSULA and put a 'corner' on the
  // sink side on one end so it will 'attach' to the cabinets along the
  // wall or the edge of the stove could also be in that position" -- "it
  // will be 4" by 24" like the corner cabinets" -- "place the sink so it is
  // a little bit into that 2ft corner area" ("up to 12"", "perfect") --
  // "DW will sit on outside" -- the 2x4 pony wall at the back as the
  // island's. An ISLAND record with `peninsula`: the end of its line the
  // corner is at, 1 the high-along end, -1 the low one (sinkShift's own
  // terms). The last PENINSULA_CORNER_FT of the cabinet at that end is the
  // dead corner; a PENINSULA_DECK_FT deep, 24" long deck stands proud of
  // its door side (the CORNER cabinet's 4" face) for the wall run's last
  // cabinet -- or a stove's edge -- to meet, and the top runs over it.
  const PENINSULA_CORNER_FT = 2, PENINSULA_DECK_FT = 4 / 12, PENINSULA_SINK_INTO_FT = 1;
  const peninsulaOf = fixture => (fixture && fixture.kind === 'island'
    && (fixture.peninsula === 1 || fixture.peninsula === -1) ? fixture.peninsula : 0);
  // THE SINK'S RIM: AUTO (no `sinkSize`) 33" or the cabinet less 3" each
  // end; a size picked in OBJ / PROP (the SINK CABINET's 18 / 24 / 30 /
  // 33") is held, still never closer than 3" to an end (jb, 8 Dec 2026:
  // "the sink i will need to change size").
  const ISLAND_SINK_SIZES_IN = Object.freeze([18, 24, 30, 33]);
  const islandSinkSizeIn = fixture => (ISLAND_SINK_SIZES_IN.includes(Number(fixture && fixture.sinkSize))
    ? Number(fixture.sinkSize) : null);
  // THE SINK SLIDES OVER FOR A DW (jb, 2 Dec 2026: "good idea to slide the
  // sink"): `sinkShift`, feet along the island's wall from its middle; none
  // is centred, as every island sink was before. Its rim as the plan and
  // 3D draw it: 33" or the cabinet less 3" each end, whichever is less.
  const ISLAND_SINK_RIM_FT = 33 / 12, ISLAND_SINK_END_FT = 3 / 12;
  // Never past the cabinet's ends, so an island made narrower after its
  // sink was slid (jb, 2 Dec 2026: slid by hand) keeps the sink inside it.
  const islandSinkRimFt = fixture => Math.max(0.5,
    Math.min((islandSinkSizeIn(fixture) || 33) / 12, (Number(fixture && fixture.width) || 0) - 2 * ISLAND_SINK_END_FT));
  // HOW FAR THE SINK'S MIDDLE MAY GO EACH WAY from the cabinet's middle:
  // an island's to its cabinet ends, a peninsula's no further than
  // PENINSULA_SINK_INTO_FT into its corner.
  const islandSinkRoom = fixture => {
    const w = Number(fixture && fixture.width) || 0;
    const room = Math.max(0, (w - islandSinkRimFt(fixture)) / 2);
    const c = peninsulaOf(fixture);
    if (!c) return [-room, room];
    const lim = Math.max(-room, Math.min(room, room - (PENINSULA_CORNER_FT - PENINSULA_SINK_INTO_FT)));
    return c > 0 ? [-room, lim] : [-lim, room];
  };
  const islandSinkShift = fixture => {
    const n = Number(fixture && fixture.sinkShift);
    const [lo, hi] = islandSinkRoom(fixture);
    // A peninsula's sink with no shift saved still keeps out of the corner.
    if (!Number.isFinite(n)) return Math.min(Math.max(0, lo), hi);
    return Math.min(Math.max(n, lo), hi);
  };
  // WHERE THE SINK'S CENTRE IS MEASURED FROM (jb, 9 Dec 2026): a
  // peninsula's corner end, an island's L end as seen from the FRONT.
  // { base, sign, word }: a shift is base + sign * (feet from that end).
  const islandSinkEnd = (fixture, geo) => {
    const w = Number(fixture && fixture.width) || 0;
    const pc = peninsulaOf(fixture);
    if (pc) return { sign: pc > 0 ? -1 : 1, base: pc > 0 ? w / 2 : -w / 2, word: 'CORNER END' };
    const low = geo && geo.frame ? islandLeftIsLow(geo) : true;
    return { sign: low ? 1 : -1, base: low ? -w / 2 : w / 2, word: 'L END' };
  };
  // ITS RIM along the island's wall, [lo, hi] in the record's own `offset`
  // terms (or about `centre`, a geometry's `along`); null with no sink.
  const islandSinkSpan = (fixture, centre) => {
    if (!islandSinkOf(fixture)) return null;
    const mid = (centre != null ? centre : Number(fixture.offset) || 0) + islandSinkShift(fixture);
    const half = islandSinkRimFt(fixture) / 2;
    return [mid - half, mid + half];
  };

  // HALF AN INCH OFF THE WALLS IT STANDS AGAINST (Movie, 23 Oct: "for the
  // BATHRUB / SHOWER / and SINK / KITCHEN CABINETS.. can you add 1/2" to the
  // sides of the item (for example a 60X30 bathtub show it 60x30 but add 1/2"
  // on back and sides (not on front)" -- "the corner at the extra 1/2" point
  // will be the important point i need to attached to the corner of wall";
  // "anything that is 'against' a wall"; "not the toilet"; "only when
  // against a wall"; "update all the stuff"). The piece keeps its size; it
  // stands WALL_GAP_FT off the wall it backs onto, and an end of it (or of
  // the run it is in) that meets a crossing wall stands the same off that
  // wall (settleWallGaps). A toilet, an island (its aisle is its standoff)
  // and a closet (its own walls) take none.
  const WALL_GAP_FT = 0.5 / 12;
  const NO_WALL_GAP = new Set(['toilet', 'island', 'closet', 'fireplace']);
  const wallGapOf = fixture => (!fixture || NO_WALL_GAP.has(fixture.kind) || (Number(fixture.standoff) || 0) > 0
    ? 0 : WALL_GAP_FT);
  // ROOM BEHIND THE LAUNDRY (Movie, 25 Oct: "the LAUDRY Washer and Dryer,
  // they need about 6-8" space behind for the venting and plugs and stuff
  // . can we add a 7" space behind them where they attach to the wall"): a
  // washer or a dryer stands 7" off the wall it backs onto; its ends keep
  // the half inch (wallGapOf).
  const BACK_GAP_FT = { washer: 7 / 12, dryer: 7 / 12 };
  // ── THE HALF INCH BESIDE A STOVE (jb, 2 Dec 2026) ──────────────────────
  //
  // "having a hard time connecting the stove at the 1/2" gap line so its
  // same as the other side of stove". A stove slides in between its
  // cabinets with its half-inch side lines kept, so a piece's side caught
  // by a stove's (or a stove's by a piece's) stands WALL_GAP_FT off it, not
  // tight. 0 for every other pair, which still meet side to side.
  const SIDE_GAP_KINDS = new Set(['stove']);
  const sideGapBetween = (a, b) => (!a || !b || !(SIDE_GAP_KINDS.has(a.kind) || SIDE_GAP_KINDS.has(b.kind))
    || !wallGapOf(a) || !wallGapOf(b) ? 0 : WALL_GAP_FT);
  const backGapOf = fixture => (wallGapOf(fixture) ? (BACK_GAP_FT[fixture.kind] ?? WALL_GAP_FT) : 0);

  // ── ATTACHED BY ITS SIDE (jb, 27 Nov 2026) ─────────────────────────────
  //
  // "when it attached to the wall can we have a popup that says ATTACH TO
  // BACK / LEFT / RIGHT". `attach` is 'left' or 'right' -- the piece's own
  // side, standing at its front -- and missing for the back, which is every
  // piece until a drafter says otherwise. A piece on its side stands its
  // DEPTH along the wall and its WIDTH off it, its doors facing along the
  // wall. Not a tub, an island, a closet, a corner or a toilet: each of
  // those has its own way of meeting a wall. Nor a fireplace: its opening
  // faces the room, and on its side it would face along the wall.
  const NO_SIDE_ATTACH = new Set(['tub', 'island', 'closet', 'cornerbase', 'toilet', 'fireplace']);
  const canAttachSide = fixture => !!fixture && !NO_SIDE_ATTACH.has(fixture.kind)
    && !(Number(fixture.standoff) > 0) && fixture.endWallId == null;
  const attachOf = fixture => (canAttachSide(fixture) && (fixture.attach === 'left' || fixture.attach === 'right')
    ? fixture.attach : 'back');
  // WHAT IT TAKES UP ALONG ITS WALL: its width on its back, its depth on a side.
  const alongWidth = fixture => (attachOf(fixture) === 'back' ? Number(fixture.width) : Number(fixture.depth)) || 0;

  const wallTypes = () => {
    const WT = window.DraftWallTypes;
    if (!WT) throw new Error('fixture-geometry.js: wall-types.js did not load, so a wall has no assembly width');
    return WT.WALL_TYPES;
  };

  // The wall's local axes plus its two faces. startOff/endOff are the faces'
  // offsets across the wall from the line the drafter drew, which is why a
  // refLine of 'left' puts the drawn line ON the outside face rather than
  // through the middle. `at(along, across)` converts back to world.
  // TWO WALLS ON ONE FLOOR: the same level and plan -- and on the BASEMENT
  // (jb, 4 Dec 2026: "THE CORNER CABINET keeps flipping ... just problem in
  // basement") the FOUNDATION's walls too, which the basement plan draws
  // under its own: a cabinet on a basement stud wall meets the concrete
  // wall at its end as it meets any wall. Only level 1 has both.
  const onSameFloor = (wall, other) => {
    if (!wall || !other || String(other.levelId) !== String(wall.levelId)) return false;
    const a = wall.view || 'plan', b = other.view || 'plan';
    return a === b || ((a === 'plan' && b === 'foundation') || (a === 'foundation' && b === 'plan'));
  };
  const wallFrame = wall => {
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return null;
    const ux = dx / len, uz = dz / len;
    const nx = -uz, nz = ux;
    const TYPES = wallTypes();
    const custom = window.DraftWallTypes.isCustomWall(wall) ? window.DraftWallTypes.wallTypeOf(wall) : null;
    const def = custom || TYPES.find(w => w.id === (wall.wallType || 'stud_2x6')) || TYPES[1];
    const totalFt = def.totalIn / 12;
    const refLine = wall.refLine || 'center';
    const startOff = (refLine === 'left' ? 0 : refLine === 'right' ? -totalFt : -totalFt / 2)
      + window.DraftWallTypes.wallLineShiftFt(wall);
    return {
      ux, uz, nx, nz, len, totalFt, startOff, endOff: startOff + totalFt,
      at: (along, across) => ({
        x: wall.start.x + ux * along + nx * across,
        y: wall.start.y || 0,
        z: wall.start.z + uz * along + nz * across,
      }),
    };
  };

  // Where another wall's centreline crosses this wall's axis: feet along the
  // host wall, plus the crossing parameter on the other wall (0..1 inside it).
  // Null when the walls are parallel.
  const wallCross = (wall, frame, other) => {
    const vx = other.end.x - other.start.x, vz = other.end.z - other.start.z;
    const denom = frame.ux * vz - frame.uz * vx;
    if (Math.abs(denom) < 1e-6) return null;
    const rx = other.start.x - wall.start.x, rz = other.start.z - wall.start.z;
    return {
      along: (rx * vz - rz * vx) / denom,
      s: (frame.uz * rx - frame.ux * rz) / denom,
    };
  };

  // WHERE A CROSSING WALL'S TWO FACES MEET THIS WALL'S LINE, along it. Its
  // faces sit at startOff / endOff across ITS drawn line, which is a face
  // for an exterior wall (refLine 'left'), not its middle -- so half its
  // thickness either side of the crossing put a tub 2 3/4" into a 2x6 it
  // ran into (WC BF2 dropped against the house). An offset across the other
  // wall moves its crossing along this one by offset / (its normal . this
  // direction).
  const facesAlong = (frame, other, along) => {
    const of = wallFrame(other);
    const k = of ? of.nx * frame.ux + of.nz * frame.uz : 0;
    if (Math.abs(k) < 1e-6) return [along, along];
    return [along + of.startOff / k, along + of.endOff / k];
  };

  const tubGeometry = (walls, fixture, wall, frame) => {
    const endWall = walls.find(w => w.id === fixture.endWallId);
    if (!endWall) return null;
    const cross = wallCross(wall, frame, endWall);
    if (!cross || cross.s < -0.2 || cross.s > 1.2) return null;
    const dir = fixture.dir === -1 ? -1 : 1;
    // The end wall's face on the tub's side, and each crossing wall's face
    // that looks back at the tub.
    const endFaces = facesAlong(frame, endWall, cross.along);
    // HALF AN INCH OFF EACH END WALL, and off the back (wallGapOf).
    const gap = wallGapOf(fixture);
    const bare = dir > 0 ? Math.max(...endFaces) : Math.min(...endFaces);
    // The alcove's far bound: the nearest crossing wall past the faucet wall,
    // or the end of the back wall itself. A CROSSING WALL'S FACE A LITTLE
    // PAST THAT END counts too (jb, 7 Dec 2026: "when i flip this tub it
    // moves over a bit into the wall"): a back wall drawn from the side
    // wall's face, or from inside it, stops short of the corner, and the
    // tub with its tap at the other end was cut off at the back wall's end
    // -- shorter, and FLIP found no alcove there and set it off its corner.
    // Taken either way, the alcove runs face to face.
    const endLimit = dir > 0 ? frame.len : 0;
    let farFace = endLimit + dir * TUB_OVER_FT;
    walls.forEach(other => {
      if (other === wall || other === endWall) return;
      if (!onSameFloor(wall, other)) return;
      const hit = wallCross(wall, frame, other);
      if (!hit || hit.s < -0.05 || hit.s > 1.05) return;
      const otherFaces = facesAlong(frame, other, hit.along);
      const otherFace = dir > 0 ? Math.min(...otherFaces) : Math.max(...otherFaces);
      if (dir * (otherFace - bare) > 0.5 && dir * (otherFace - bare) < dir * (farFace - bare)) farFace = otherFace;
    });
    if (dir * (farFace - endLimit) > 0 && farFace === endLimit + dir * TUB_OVER_FT) farFace = endLimit;
    // The alcove found between the bare faces; the tub then keeps its half
    // inch off each -- or what the alcove can spare past the tub's own
    // length, shared: a 72" tub in a 72" alcove (BF2) stays 72".
    const ends = Math.max(0, Math.min(gap, (dir * (farFace - bare) - fixture.width) / 2));
    const face = bare + dir * ends;
    farFace -= dir * ends;
    const alcove = dir * (farFace - face);
    if (alcove < TUB_MIN_LENGTH_FT) return null;
    const tubLen = Math.min(alcove, fixture.width + TUB_STRETCH_MAX_FT);
    const room = Math.max(alcove - tubLen, 0);
    const slide = Math.min(Math.max(fixture.offset, 0), room);
    const near = face + dir * slide;
    const far = near + dir * tubLen;
    const faceOff = fixture.side === -1 ? frame.startOff : frame.endOff;
    const backOff = faceOff + fixture.side * gap;
    const frontOff = backOff + fixture.side * fixture.depth;
    const rect = (a0, a1) => [
      frame.at(a0, backOff), frame.at(a1, backOff), frame.at(a1, frontOff), frame.at(a0, frontOff),
    ];
    const decks = [];
    const decked = d => d > TUB_DECK_MIN_FT && d <= TUB_DECK_MAX_FT;
    if (decked(slide)) decks.push(rect(Math.min(face, near), Math.max(face, near)));
    if (decked(room - slide)) decks.push(rect(Math.min(far, farFace), Math.max(far, farFace)));
    return {
      wall, frame, tub: true, dir, face, farFace, alcove, tubLen, gap: room, wallGap: gap, faceOff, slide,
      faucetAlong: near,
      along: (near + far) / 2,
      // What it takes up: the tub and any deck strip, not a room of floor.
      alongStart: Math.min(decked(slide) ? face : near, decked(room - slide) ? farFace : far),
      alongEnd: Math.max(decked(slide) ? face : near, decked(room - slide) ? farFace : far),
      tubAlongStart: Math.min(near, far), tubAlongEnd: Math.max(near, far),
      backOff, frontOff, width: tubLen, side: fixture.side,
      corners: rect(Math.min(near, far), Math.max(near, far)),
      decks,
      center: frame.at((near + far) / 2, (backOff + frontOff) / 2),
    };
  };

  // A PIECE ON ITS SIDE: the box on the plan, by the wall's own axes (its
  // depth along, its width off, the half inch between its side and the wall
  // face), so every slide, pick and gap reads it as any other piece; and
  // `piece`, the same box by the piece's OWN axes -- along its width, back to
  // front -- which is what the painter draws its symbol by, so a sink's bowls
  // face its front and not the wall. The drafter's left, standing at the
  // front in plan (x right, z down the sheet), is (-F.z, F.x) for a front F:
  // the side named goes to the wall.
  const sideGeometry = (walls, fixture, wall, frame, attach) => {
    const side = fixture.side === -1 ? -1 : 1;
    // A SIDE PANEL is its own 3/4" (jb, 29 Nov 2026), not the half foot
    // every other piece is held to.
    const width = Math.max(Number(fixture.width) || 0, isBuiltIn(fixture) ? 0.25 / 12 : 0.5);
    const depth = Math.max(Number(fixture.depth) || 0, 0.5);
    const half = depth / 2;
    // PAST ITS WALL'S END as a piece on its back goes (jb, 24 Dec 2026).
    const [endLo, endHi] = fixture.wallId != null ? pieceEnds(walls, wall, side) : [0, frame.len];
    const lo = endLo + half + (endLo < 0 ? 0 : 0.01), hi = endHi - half - (endHi > frame.len ? 0 : 0.01);
    const along = Math.min(Math.max(Number(fixture.offset), lo), Math.max(hi, lo));
    const faceOff = side === -1 ? frame.startOff : frame.endOff;
    const wallGap = wallGapOf(fixture);
    const backOff = faceOff + side * wallGap;
    const frontOff = backOff + side * width;
    const u = { x: frame.ux, z: frame.uz };
    const toward = attach === 'left' ? -side : side;
    const F = { x: toward * u.x, z: toward * u.z };          // its front, along the wall
    const U = { x: F.z, z: -F.x };                           // its own left to right
    const center = frame.at(along, (backOff + frontOff) / 2);
    const y = center.y || 0;
    const pieceFrame = {
      ux: U.x, uz: U.z, nx: F.x, nz: F.z, len: width,
      at: (a, c) => ({ x: center.x + U.x * a + F.x * c, y, z: center.z + U.z * a + F.z * c }),
    };
    return {
      wall, frame, attach,
      along, alongStart: along - half, alongEnd: along + half,
      backOff, frontOff, width: depth, side, faceOff, wallGap, backGap: wallGap,
      corners: [
        frame.at(along - half, backOff),
        frame.at(along + half, backOff),
        frame.at(along + half, frontOff),
        frame.at(along - half, frontOff),
      ],
      center,
      piece: {
        frame: pieceFrame, along: 0, alongStart: -width / 2, alongEnd: width / 2,
        backOff: -depth / 2, frontOff: depth / 2, width, side: 1, faceOff: null, wallGap: 0, backGap: 0,
      },
    };
  };

  // ITS WALL, or the line it was kept on when that wall was deleted (`host`,
  // Movie, 21 Oct): every drawing of it reads the one frame either way.
  const hostOf = (walls, fixture) => (fixture?.wallId == null && fixture?.host
    ? { levelId: fixture.levelId, view: 'plan', ...fixture.host }
    : walls.find(w => w.id === fixture.wallId));
  const fixtureGeometry = (walls, fixture, wall = hostOf(walls, fixture)) => {
    if (!wall) return null;
    const frame = wallFrame(wall);
    if (!frame) return null;
    if (fixture.kind === 'tub' && fixture.endWallId) return tubGeometry(walls, fixture, wall, frame);
    // ITS OWN WIDTH, WHATEVER THE WALL'S LENGTH (Movie, 23 Oct: "lets only
    // allow the object to change if they click on it and change the
    // properties"): a shower on a wall shortened under it keeps its size and
    // stands past the wall's end, rather than shrinking to fit. It used to
    // be cut down to the wall.
    const attach = attachOf(fixture);
    if (attach !== 'back') return sideGeometry(walls, fixture, wall, frame, attach);
    // A built-in keeps its own size: a SIDE PANEL is 3/4" (jb, 29 Nov 2026).
    const width = Math.max(fixture.width, isBuiltIn(fixture) ? 0.25 / 12 : 0.5);
    const half = width / 2;
    // A SHELF OR ROD MAY RUN A LITTLE PAST ITS WALL'S END (jb, 1 Dec 2026):
    // a closet's side wall stops at the back wall's centreline or short of
    // it, and the shelf goes on to the back wall's face.
    const over = isBuiltIn(fixture) ? BUILT_IN_OVER_FT : fixture.kind === 'tub' ? TUB_OVER_FT : 0;
    const [endLo, endHi] = !over && fixture.wallId != null ? pieceEnds(walls, wall, fixture.side) : [0, frame.len];
    // Past a wall's end to a corner's face it goes right to it.
    const mLo = endLo < 0 ? 0 : 0.01, mHi = endHi > frame.len ? 0 : 0.01;
    const along = Math.min(Math.max(fixture.offset, endLo + half + mLo - over),
      Math.max(endHi - half - mHi + over, endLo + half + mLo - over));
    // A standoff floats the body clear of the wall face (the island's aisle),
    // and the half inch off the wall does the same (wallGapOf).
    const faceOff = fixture.side === -1 ? frame.startOff : frame.endOff;
    const wallGap = wallGapOf(fixture);
    const backGap = backGapOf(fixture);
    // A FIREPLACE SITS IN ITS WALL (jb, 27 Nov 2026: "that's where the
    // 'fireplace' should sit within the wall (the threshold and trim will be
    // on outside of wall and fireplace on the inside of that box i make with
    // the 4 2x4 walls"): only its trim stands proud of the room face; the
    // body goes back through the wall into the framed box behind it.
    const recess = fixture.kind === 'fireplace'
      ? Math.max(0, fixture.depth - fireplaceParts(fixture).frameDepth) : 0;
    const backOff = faceOff + fixture.side * ((fixture.standoff || 0) + backGap - recess);
    const frontOff = backOff + fixture.side * fixture.depth;
    const geo = {
      wall, frame,
      along, alongStart: along - half, alongEnd: along + half,
      backOff, frontOff, width, side: fixture.side, faceOff, wallGap, backGap, recess,
      corners: [
        frame.at(along - half, backOff),
        frame.at(along + half, backOff),
        frame.at(along + half, frontOff),
        frame.at(along - half, frontOff),
      ],
      center: frame.at(along, (backOff + frontOff) / 2),
    };
    // A PLAIN TUB'S TAP END (jb, 1 Dec 2026, FLIP): the far end of its line
    // unless `tapStart` puts it at the near one. Only the near one is said,
    // so a tub that never flipped draws as it always did.
    if (fixture.kind === 'tub' && fixture.tapStart === true) geo.faucetAlong = geo.alongStart;
    // A PENINSULA'S CORNER (peninsulaOf): `cornerAlong` its corner end,
    // `innerAlong` 24" in from it, `deckOff` the deck's face out past the
    // door side. The deck is a part of it, picked with it.
    const pc = peninsulaOf(fixture);
    if (pc) {
      const cornerAlong = pc > 0 ? along + half : along - half;
      const innerAlong = cornerAlong - pc * Math.min(PENINSULA_CORNER_FT, width);
      const deckOff = backOff - fixture.side * PENINSULA_DECK_FT;
      geo.peninsula = { corner: pc, cornerAlong, innerAlong, deckOff };
      geo.decks = [[frame.at(cornerAlong, backOff), frame.at(innerAlong, backOff),
        frame.at(innerAlong, deckOff), frame.at(cornerAlong, deckOff)]];
    }
    // THE CORNER PIECE'S OTHER LEG: out along the crossing wall to its own
    // length off this wall, its depth deep off that one -- the box is the leg
    // on this wall, the deck the 4" of the other leg past it, so a pick takes
    // the whole L. `cornerAlong` is the corner end, `legAlong` the other
    // leg's inside face, `legOff` its far end off this wall.
    if (fixture.kind === 'cornerbase') {
      const c = fixture.corner === -1 ? -1 : 1;
      geo.cornerAlong = c > 0 ? along + half : along - half;
      geo.legAlong = geo.cornerAlong - c * fixture.depth;
      // FROM THE WALL'S FACE, not from the half inch: the next piece on the
      // other wall still stands tight to the leg's end.
      geo.legOff = faceOff + fixture.side * width;
      geo.decks = [[frame.at(geo.cornerAlong, frontOff), frame.at(geo.legAlong, frontOff),
        frame.at(geo.legAlong, geo.legOff), frame.at(geo.cornerAlong, geo.legOff)]];
    }
    return geo;
  };

  // ── A RUN, AN ISLAND, AND WHAT STOPS A SLIDE (Movie, 20 Oct) ────────────
  //
  // "i'd like to be able to move sink / dw in island back an forth / and
  // they shouldn't overlap". Two fixtures are RUN MATES when they stand on
  // the same wall, on the same face, the same distance off it: a counter's
  // pieces, or the pieces an island holds. A piece whose centre lies within
  // an island that is its run mate is IN that island; a slide keeps it
  // there and off the others. The tub keeps its own geometry and is nobody's
  // mate.
  const RUN_TOL_FT = 0.01;
  const hostKey = f => (f.wallId != null ? `w:${f.wallId}` : `h:${f.host?.id ?? ''}`);
  const runMates = (fixtures, piece) => fixtures.filter(other => other !== piece
    && hostKey(other) === hostKey(piece)
    && String(other.levelId) === String(piece.levelId)
    && (other.side === -1 ? -1 : 1) === (piece.side === -1 ? -1 : 1)
    && Math.abs((Number(other.standoff) || 0) - (Number(piece.standoff) || 0)) <= RUN_TOL_FT
    && other.kind !== 'tub' && piece.kind !== 'tub');
  const spanOf = f => [Number(f.offset) - alongWidth(f) / 2, Number(f.offset) + alongWidth(f) / 2];
  const within = (f, piece) => spanOf(f)[0] - RUN_TOL_FT <= Number(piece.offset)
    && Number(piece.offset) <= spanOf(f)[1] + RUN_TOL_FT;
  const islandHolding = (fixtures, piece) => (piece.kind === 'island' ? null
    : runMates(fixtures, piece).find(other => other.kind === 'island' && within(other, piece)) || null);
  const islandPieces = (fixtures, island) => (island.kind !== 'island' ? []
    : runMates(fixtures, island).filter(other => other.kind !== 'island' && within(island, other)));
  // ── A DW PRESSED ONTO AN ISLAND (jb, 2 Dec 2026) ─────────────────────
  //
  // "can we make it so a user can place it into a 2' wide area on the
  // island (2ft default)" -- "good idea to slide the sink" -- "don't
  // increase the width, if it doesn't fit give them a note". Where along
  // the island a piece `width` wide goes for a press at `target` (offset
  // terms): the nearest place inside the cabinet clear of the island's
  // sink and the pieces it already holds, caught flush to an island end,
  // the sink or a piece within ISLAND_BAY_CATCH_FT. No room beside a
  // centred sink: the piece goes to the island end nearer the press and
  // the sink slides over tight against it. { offset, sinkShift } -- the
  // shift only when the sink moved -- or null when even that will not fit.
  const ISLAND_BAY_CATCH_FT = 0.5;
  const islandBayFor = (fixtures, island, target, width) => {
    if (!island || island.kind !== 'island') return null;
    const mid = Number(island.offset) || 0;
    const half = width / 2;
    const bounds = [mid - island.width / 2, mid + island.width / 2];
    // A PENINSULA'S corner is no place for a piece, and its DW goes on the
    // OUTSIDE of the sink, away from the corner (jb, 8 Dec 2026: "DW will
    // sit on outside").
    const pc = peninsulaOf(island);
    const sinkBounds = bounds.slice();
    if (pc) {
      const inner = pc > 0 ? bounds[1] - Math.min(PENINSULA_CORNER_FT, island.width) : bounds[0] + Math.min(PENINSULA_CORNER_FT, island.width);
      if (pc > 0) bounds[1] = inner; else bounds[0] = inner;
      const room = islandSinkRoom(island), rimHalf = islandSinkRimFt(island) / 2;
      if (pc > 0) sinkBounds[1] = mid + room[1] + rimHalf; else sinkBounds[0] = mid + room[0] - rimHalf;
    }
    const held = islandPieces(fixtures || [], island).map(spanOf);
    const sink = islandSinkSpan(island);
    const fits = (at, blocks) => at - half >= bounds[0] - 1e-6 && at + half <= bounds[1] + 1e-6
      && blocks.every(([lo, hi]) => Math.min(at + half, hi) - Math.max(at - half, lo) <= 1e-6);
    const inside = pc && sink ? (pc > 0 ? [sink[0], bounds[1]] : [bounds[0], sink[1]]) : null;
    const blocks = held.concat(inside ? [inside] : sink ? [sink] : []);
    const at = slideClamp(target, half, bounds, blocks);
    if (at != null) {
      const edges = [bounds[0] + half, bounds[1] - half];
      blocks.forEach(([lo, hi]) => edges.push(lo - half, hi + half));
      let best = at, gap = ISLAND_BAY_CATCH_FT + 1e-9;
      edges.forEach(e => { if (Math.abs(e - at) < gap && fits(e, blocks)) { best = e; gap = Math.abs(e - at); } });
      return { offset: best };
    }
    if (!sink) return null;
    const rim = sink[1] - sink[0];
    const ends = pc ? [-pc] : target <= mid ? [-1, 1] : [1, -1];
    for (const end of ends) {
      const offset = end < 0 ? bounds[0] + half : bounds[1] - half;
      const sinkMid = offset - end * (half + rim / 2);
      const sinkSpan = [sinkMid - rim / 2, sinkMid + rim / 2];
      if (sinkSpan[0] < sinkBounds[0] - 1e-6 || sinkSpan[1] > sinkBounds[1] + 1e-6) continue;
      if (!fits(offset, held) || held.some(([lo, hi]) => Math.min(sinkSpan[1], hi) - Math.max(sinkSpan[0], lo) > 1e-6)) continue;
      return { offset, sinkShift: sinkMid - mid };
    }
    return null;
  };
  // WHERE A SLIDE MAY PUT A CENTRE: the nearest point to `target` inside
  // `bounds` that keeps the piece -- half its width each way -- off every
  // block. Null when nothing fits.
  const slideClamp = (target, half, bounds, blocks = []) => {
    let free = [[bounds[0] + half, bounds[1] - half]];
    blocks.forEach(([lo, hi]) => {
      free = free.flatMap(([a, b]) => {
        const cutLo = lo - half, cutHi = hi + half;   // the centres that would overlap
        if (cutHi <= a || cutLo >= b) return [[a, b]];
        const out = [];
        if (cutLo > a) out.push([a, cutLo]);
        if (cutHi < b) out.push([cutHi, b]);
        return out;
      });
    });
    free = free.filter(([a, b]) => b - a >= -1e-9);
    if (!free.length) return null;
    let best = null;
    free.forEach(([a, b]) => {
      const at = Math.min(Math.max(target, a), b);
      if (best === null || Math.abs(at - target) < Math.abs(best - target)) best = at;
    });
    return best;
  };

  // ── THE ISLAND SINK SLID BY HAND (jb, 2 Dec 2026) ─────────────────────
  //
  // "make it so the user can grab the sink within the island and move it
  // side to side (to one end or the other or back to center etc". The rim
  // stays inside the cabinet, ISLAND_SINK_END_FT in from each end, and off
  // any piece the island holds (a DW bay). `shift` asks for a `sinkShift`;
  // the answer is the nearest one that fits, caught within `catchFt` of the
  // centre, either end, or flush against a held piece. { shift, caught }
  // -- caught 'centre' | 'end' | 'piece' | null -- or null when no place.
  const islandSinkSlide = (fixtures, island, shift, catchFt = 0) => {
    if (!islandSinkOf(island)) return null;
    const mid = Number(island.offset) || 0;
    const w = Number(island.width) || 0;
    const half = islandSinkRimFt(island) / 2;
    const end = Math.max(0, Math.min(ISLAND_SINK_END_FT, w / 2 - half));
    const bounds = [mid - w / 2 + end, mid + w / 2 - end];
    // A PENINSULA'S SINK goes no more than a foot into its corner.
    const pc = peninsulaOf(island);
    if (pc) {
      const room = islandSinkRoom(island);
      if (pc > 0) bounds[1] = Math.min(bounds[1], mid + room[1] + half);
      else bounds[0] = Math.max(bounds[0], mid + room[0] - half);
    }
    const blocks = islandPieces(fixtures || [], island).map(spanOf);
    const at = slideClamp(mid + shift, half, bounds, blocks);
    if (at == null) return null;
    const fits = x => x - half >= bounds[0] - 1e-6 && x + half <= bounds[1] + 1e-6
      && blocks.every(([lo, hi]) => Math.min(x + half, hi) - Math.max(x - half, lo) <= 1e-6);
    const marks = [[mid, 'centre'], [bounds[0] + half, 'end'], [bounds[1] - half, 'end']];
    blocks.forEach(([lo, hi]) => marks.push([lo - half, 'piece'], [hi + half, 'piece']));
    let best = at, caught = null, gap = catchFt + 1e-9;
    marks.forEach(([x, why]) => {
      if (Math.abs(x - at) < gap && fits(x)) { best = x; caught = why; gap = Math.abs(x - at); }
    });
    const out = best - mid;
    return { shift: Math.abs(out) < 1e-6 ? 0 : out, caught };
  };
  // ITS RIM IN PLAN, world feet, across the cabinet's depth: a press inside
  // it on a picked island takes the sink, not the island.
  const islandSinkRing = (fixture, geo) => {
    if (!islandSinkOf(fixture) || !geo || !geo.frame) return null;
    const half = islandSinkRimFt(fixture) / 2;
    const mid = (geo.alongStart + geo.alongEnd) / 2 + islandSinkShift(fixture);
    const f = geo.frame;
    return [f.at(mid - half, geo.backOff), f.at(mid + half, geo.backOff),
      f.at(mid + half, geo.frontOff), f.at(mid - half, geo.frontOff)];
  };

  // ── THE HALF INCH OFF A CROSSING WALL (Movie, 23 Oct) ─────────────────
  //
  // Where a piece's end -- or the end of the run of pieces it stands in,
  // touching end to end on one face of one wall -- meets a crossing wall, it
  // stands WALL_GAP_FT off that wall's face: within GAP_SNAP_FT of it, or
  // into it by up to a few inches, the run slides -- in or out -- to
  // exactly the half inch.
  // Pieces within a run stay tight ("only when against a wall"). A run with
  // a wall at both ends and no inch to spare is left where it is. A tub in
  // its alcove (endWallId) takes its half inches in tubGeometry.
  // The changes as [{ fixture, offset }], nothing mutated.
  const GAP_SNAP_FT = 3 / 12;
  const GAP_INTO_FT = 3 / 12;
  // Only a wall that comes out on the pieces' own side stands in their way
  // (reachesSide): the wall an L corner turns along, met from the corner's
  // outside, is no wall to stand a half inch off (jb, 10 Dec 2026: "I WOULD
  // LIKE TO MOVE THE 5' CABINET UP A BIT BUT IT IS sticking about 6\" in on
  // the lower 18\" cabinet" -- each slide up let go was settled a half inch
  // off that wall's far face, which pushed the run under it, and the
  // cabinet beside it crept further in each time).
  // `pairs`: each wall's two faces kept together, low then high.
  const crossFacesOn = (walls, wall, frame, side = null, pairs = false) => {
    const faces = [];
    (walls || []).forEach(other => {
      if (!other || other === wall || !other.start || !other.end) return;
      if (!onSameFloor(wall, other)) return;
      if (!reachesSide(wall, frame, other, side)) return;
      const hit = wallCross(wall, frame, other);
      if (!hit || hit.s < -0.05 || hit.s > 1.05) return;
      const two = facesAlong(frame, other, hit.along);
      if (pairs) faces.push(two.slice().sort((p, q) => p - q));
      else faces.push(...two);
    });
    return faces;
  };
  const settleWallGaps = (walls, fixtures) => {
    const groups = new Map();
    (fixtures || []).forEach(f => {
      if (!f || f.endWallId != null || !wallGapOf(f) || !(alongWidth(f) > 0)) return;
      const key = `${hostKey(f)}|${f.side === -1 ? -1 : 1}|${f.levelId}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(f);
    });
    const out = [];
    groups.forEach(list => {
      const wall = hostOf(walls, list[0]);
      const frame = wall ? wallFrame(wall) : null;
      if (!frame) return;
      const faces = crossFacesOn(walls, wall, frame, list[0].side === -1 ? -1 : 1, true);
      if (!faces.length) return;
      const span = f => [Number(f.offset) - alongWidth(f) / 2, Number(f.offset) + alongWidth(f) / 2];
      const sorted = list.slice().sort((a, b) => span(a)[0] - span(b)[0]);
      const runs = [];
      sorted.forEach(f => {
        const last = runs[runs.length - 1];
        if (last && span(f)[0] - last.hi < RUN_TOL_FT * 2) { last.items.push(f); last.hi = Math.max(last.hi, span(f)[1]); }
        else runs.push({ items: [f], lo: span(f)[0], hi: span(f)[1] });
      });
      runs.forEach(run => {
        // THE SLIDE EACH END ASKS FOR, toward or away from the face nearest
        // it; a run asked both ways by two walls has no room and stays.
        let lo = null, hi = null;
        // A run's low end stands off a wall's HIGH face, the one looking
        // at it, its high end off a LOW face -- never the wall's far face,
        // which put a cabinet's end through the wall it met (jb, 10 Dec 2026).
        faces.forEach(([f0, f1]) => {
          let face = f1;
          const dLo = run.lo - face;
          if (dLo > -GAP_INTO_FT && dLo < GAP_SNAP_FT && face < run.hi) {
            const ask = face + WALL_GAP_FT - run.lo;
            if (lo == null || Math.abs(ask) < Math.abs(lo)) lo = ask;
          }
          face = f0;
          const dHi = face - run.hi;
          if (dHi > -GAP_INTO_FT && dHi < GAP_SNAP_FT && face > run.lo) {
            const ask = face - WALL_GAP_FT - run.hi;
            if (hi == null || Math.abs(ask) < Math.abs(hi)) hi = ask;
          }
        });
        const shift = lo != null && hi != null ? (Math.abs(lo - hi) < 1e-4 ? lo : 0) : lo ?? hi ?? 0;
        if (Math.abs(shift) < 1e-4) return;
        run.items.forEach(f => out.push({ fixture: f, offset: Number(f.offset) + shift }));
      });
    });
    return out;
  };

  // A PIECE PRESSED BY A CORNER: the centre that stands its end exactly the
  // half inch off the crossing wall's face, when that end is within `reach`
  // of the face or runs into the wall; null when no end is near one.
  const snapToWallGap = (walls, wall, along, width, reach = 0.5) => {
    const frame = wall && wallFrame(wall);
    if (!frame) return null;
    const half = width / 2;
    let best = null;
    crossFacesOn(walls, wall, frame).forEach(face => {
      const lo = along - half, hi = along + half;
      if (face <= along && lo - face > -half && lo - face < reach) {
        const at = face + WALL_GAP_FT + half;
        if (!best || Math.abs(at - along) < Math.abs(best - along)) best = at;
      }
      if (face >= along && face - hi > -half && face - hi < reach) {
        const at = face - WALL_GAP_FT - half;
        if (!best || Math.abs(at - along) < Math.abs(best - along)) best = at;
      }
    });
    return best;
  };

  // ── A DRYER BESIDE THE WASHER (jb, 10 Dec 2026) ─────────────────────
  //
  // "i can't place the dryer beside the washer properly its rotating
  // sideways. if a user places a dryer right beside a washer can the program
  // position them same direction beside each other and lock the back to same
  // wall". In a tight laundry closet the spot the dryer will stand is nearer
  // the closet's side wall than the back wall the washer stands on, so the
  // nearest-wall rule hung it on the side wall, turned a quarter, over the
  // washer. Now a washer or dryer put down (pressed, or let go) by another
  // one takes that one's wall, face and standoff and stands tight beside it,
  // on the side it was put down. No room that side, the other side; no room
  // either side but room for both between the crossing walls, the mate
  // slides over to its half inch off the far wall to make room. Null when
  // nothing laundry is near or there is no room at all.
  //   piece: { kind, width } (and `self`, the record when it already exists)
  //   pt:    where it was put down, world feet
  // Returns { mate, wall, side, offset, standoff, mateOffset } -- mateOffset
  // only when the mate has to slide.
  const LAUNDRY_KINDS = new Set(['washer', 'dryer']);
  const LAUNDRY_NEAR_FT = 1;
  const laundryPairFor = (walls, fixtures, piece, pt) => {
    if (!piece || !LAUNDRY_KINDS.has(piece.kind) || !pt) return null;
    const w = Number(piece.width) || 0;
    if (!(w > 0)) return null;
    let best = null;
    (fixtures || []).forEach(mate => {
      if (!mate || mate === piece.self || !LAUNDRY_KINDS.has(mate.kind) || mate.wallId == null) return;
      if (attachOf(mate) !== 'back') return;
      const geo = fixtureGeometry(walls || [], mate);
      if (!geo?.frame || !geo.center) return;
      const f = geo.frame;
      const rx = pt.x - geo.wall.start.x, rz = pt.z - geo.wall.start.z;
      const a = rx * f.ux + rz * f.uz;
      const o = rx * f.nx + rz * f.nz;
      // IN FRONT OF THE MATE'S WALL, no deeper than a foot past its front.
      const inFront = (o - geo.faceOff) * geo.side;
      const frontDepth = (geo.frontOff - geo.faceOff) * geo.side;
      if (inFront < 0 || inFront > frontDepth + LAUNDRY_NEAR_FT) return;
      const mid = (geo.alongStart + geo.alongEnd) / 2;
      const reach = (geo.alongEnd - geo.alongStart + w) / 2 + LAUNDRY_NEAR_FT;
      if (Math.abs(a - mid) > reach) return;
      const d = Math.hypot(pt.x - geo.center.x, pt.z - geo.center.z);
      if (!best || d < best.d) best = { mate, geo, a, mid, d };
    });
    if (!best) return null;
    const { mate, geo, a, mid } = best;
    const wall = geo.wall;
    const frame = geo.frame;
    const side = mate.side === -1 ? -1 : 1;
    const mw = alongWidth(mate);
    const mo = Number(mate.offset) || 0;
    const faces = crossFacesOn(walls || [], wall, frame);
    // WHAT ELSE STANDS ON THAT FACE OF THAT WALL, as spans along it.
    const blocks = (fixtures || []).filter(o => o && o !== mate && o !== piece.self && o.wallId != null
      && String(o.wallId) === String(mate.wallId) && (o.side === -1 ? -1 : 1) === side
      && String(o.levelId) === String(mate.levelId)).map(spanOf);
    const clear = ([lo, hi]) => lo >= -1e-6 && hi <= frame.len + 1e-6
      && faces.every(face => face <= lo - WALL_GAP_FT + 1e-4 || face >= hi + WALL_GAP_FT - 1e-4)
      && blocks.every(([blo, bhi]) => Math.min(hi, bhi) - Math.max(lo, blo) <= 1e-4);
    const pref = a >= mid ? 1 : -1;
    const out = { mate, wall, side, standoff: Number(mate.standoff) || 0 };
    for (const dir of [pref, -pref]) {
      const at = mo + dir * (mw + w) / 2;
      if (clear([at - w / 2, at + w / 2])) return { ...out, offset: at };
    }
    // ROOM FOR BOTH between the crossing walls round the mate: the mate goes
    // to its half inch off the far one, the new piece beside it.
    const below = faces.filter(face => face <= mo).sort((x, y) => y - x)[0];
    const above = faces.filter(face => face >= mo).sort((x, y) => x - y)[0];
    const far = pref > 0 ? below : above;
    if (far == null) return null;
    const mateAt = far + pref * (WALL_GAP_FT + mw / 2);
    const at = mateAt + pref * (mw + w) / 2;
    const pair = [Math.min(mateAt - mw / 2, at - w / 2), Math.max(mateAt + mw / 2, at + w / 2)];
    if (!clear(pair)) return null;
    return { ...out, offset: at, mateOffset: mateAt };
  };

  // ── THE CORNER SEATS AGAINST BOTH WALLS (jb, 2 Dec 2026) ──────────────
  //
  // "the back of the CORNER cab isn't seeming to find the ext sidewall, for
  // snapping/magnetic it will need to BLEND the counter with the counter
  // beside it on each side (or maybe no side or just one of the sides)". A
  // CORNER slid along its wall found the side wall only at the half-inch
  // settle (3") on let go, and a cabinet slid along the side wall never
  // found the corner's leg at all, so the counter showed a joint and a gap.
  // Both now catch, like a magnet, within CORNER_CATCH_FT.
  const CORNER_CATCH_FT = 0.5;
  // THE FACES OF THE WALLS THAT RUN INTO THE ROOM off `wall`'s face `side`,
  // along it: a wall crossing it on the far side (a closet behind) is not a
  // wall a cabinet in this room can stand against.
  const roomSideFaces = (walls, wall, frame, side) => {
    const faceOff = side === -1 ? frame.startOff : frame.endOff;
    const out = [];
    (walls || []).forEach(other => {
      if (!other || other === wall || !other.start || !other.end) return;
      if (!onSameFloor(wall, other)) return;
      const hit = wallCross(wall, frame, other);
      if (!hit || hit.s < -0.05 || hit.s > 1.05) return;
      const across = p => (p.x - wall.start.x) * frame.nx + (p.z - wall.start.z) * frame.nz;
      const reachIn = Math.max(side * (across(other.start) - faceOff), side * (across(other.end) - faceOff));
      if (reachIn < 0.25) return;
      out.push(facesAlong(frame, other, hit.along).slice().sort((a, b) => a - b));
    });
    return out;
  };
  // A CORNER AT `offset` ON ITS WALL: the offset that stands its corner end
  // the half inch off the side wall's face, when that end is within `reach`
  // of it (or a little into it); null when no side wall is near.
  const cornerEndCatch = (walls, fixture, offset, reach = CORNER_CATCH_FT) => {
    if (!fixture || fixture.kind !== 'cornerbase') return null;
    const wall = hostOf(walls, fixture);
    const frame = wall && wallFrame(wall);
    if (!frame) return null;
    const c = fixture.corner === -1 ? -1 : 1;
    const side = fixture.side === -1 ? -1 : 1;
    const half = (Number(fixture.width) || 0) / 2;
    const end = offset + c * half;
    const gap = wallGapOf(fixture);
    let best = null;
    roomSideFaces(walls, wall, frame, side).forEach(([f0, f1]) => {
      // THE FACE LOOKING AT THE PIECE: the near one, the way its corner points.
      const face = c > 0 ? f0 : f1;
      if (c * (face - offset) <= 0) return;
      const at = face - c * (gap + half);
      const d = Math.abs(at + c * half - end);
      if (d <= reach && (!best || d < best.d)) best = { d, offset: at, face };
    });
    if (!best) return null;
    const faceOff = side === -1 ? frame.startOff : frame.endOff;
    const p = frame.at(best.face, faceOff);
    return { offset: best.offset, pt: { x: p.x, y: 0, z: p.z } };
  };
  // A PIECE ON A WALL AT `offset`: the offset that puts its end against a
  // CORNER's leg on a crossing wall (the leg's end, 28" out, is where the
  // next drawers or doors start), so the counter turns the corner as one.
  // Within `reach`; the piece goes on the side away from the corner.
  const cornerLegCatch = (walls, fixtures, piece, offset, reach = CORNER_CATCH_FT) => {
    if (!piece || piece.kind === 'cornerbase' || piece.kind === 'island' || Number(piece.standoff) > 0) return null;
    const wall = hostOf(walls, piece);
    const frame = wall && wallFrame(wall);
    if (!frame) return null;
    const side = piece.side === -1 ? -1 : 1;
    const faceOff = side === -1 ? frame.startOff : frame.endOff;
    const half = alongWidth(piece) / 2;
    let best = null;
    (fixtures || []).forEach(fx => {
      if (!fx || fx === piece || fx.kind !== 'cornerbase' || hostKey(fx) === hostKey(piece)) return;
      if (String(fx.levelId) !== String(piece.levelId)) return;
      const geo = fixtureGeometry(walls, fx);
      if (!geo || geo.cornerAlong == null) return;
      const local = q => ({ along: (q.x - wall.start.x) * frame.ux + (q.z - wall.start.z) * frame.uz,
        across: (q.x - wall.start.x) * frame.nx + (q.z - wall.start.z) * frame.nz });
      // THE LEG'S END EDGE, its middle on this wall's face side, half the
      // corner's depth off it.
      const m = local(geo.frame.at((geo.cornerAlong + geo.legAlong) / 2, geo.legOff));
      if (Math.abs(side * (m.across - faceOff) - (Number(fx.depth) || 0) / 2) > 0.3) return;
      const centre = local(geo.center);
      const away = m.along >= centre.along ? 1 : -1;
      const at = m.along + away * half;
      const d = Math.abs(at - offset);
      if (d <= reach && (!best || d < best.d)) {
        const p = geo.frame.at(geo.cornerAlong - (geo.cornerAlong > geo.legAlong ? 1 : -1) * (Number(fx.depth) || 0), geo.legOff);
        best = { d, offset: at, pt: { x: p.x, y: 0, z: p.z } };
      }
    });
    return best ? { offset: best.offset, pt: best.pt } : null;
  };

  // ── THE HALF INCH'S CORNERS, AS NODES (Movie, 24 Oct) ─────────────────
  //
  // "the corner where the 2 X 1/2" faint lines meet so the user can place it
  // against a wall and if there is a corner node the use can 'connect' them
  // when they are located at the same location". Where the faint line along
  // the wall face meets a faint side line: each end of the piece, half an
  // inch out, on the face. An end another piece stands against (a run kept
  // tight) has no side line there, and no node. `end` is -1 at the low end
  // along the wall, +1 at the high.
  const GAP_JOINT_FT = 0.03;
  const gapCorners = (walls, fixture, fixtures = []) => {
    const geo = fixtureGeometry(walls, fixture);
    if (!geo || !geo.frame || geo.faceOff == null || !(geo.wallGap > 0)) return [];
    const g = geo.wallGap;
    const a0 = geo.tub ? geo.tubAlongStart : geo.alongStart;
    const a1 = geo.tub ? geo.tubAlongEnd : geo.alongEnd;
    const side = fixture.side === -1 ? -1 : 1;
    const abuts = at => fixtures.some(other => other && other !== fixture
      && hostKey(other) === hostKey(fixture) && String(other.levelId) === String(fixture.levelId)
      && (other.side === -1 ? -1 : 1) === side && (() => {
        const o = fixtureGeometry(walls, other);
        return !!o && (Math.abs(o.alongEnd - at) < GAP_JOINT_FT || Math.abs(o.alongStart - at) < GAP_JOINT_FT);
      })());
    const out = [];
    if (!abuts(a0)) out.push({ ...geo.frame.at(a0 - g, geo.faceOff), end: -1 });
    if (!abuts(a1)) out.push({ ...geo.frame.at(a1 + g, geo.faceOff), end: 1 });
    return out.map(p => ({ x: p.x, z: p.z, end: p.end }));
  };

  // ── THE FIREPLACE'S PARTS (jb, 27 Nov 2026) ──────────────────────────
  //
  // A gas unit on plan, as jb's construction set draws its GAS FP: the box
  // against the wall, the FRAME (surround) round the opening at the front,
  // the GLASS across the opening, the firebox tapering back from it, and a
  // THRESHOLD (hearth) strip on the floor in front. The drafter sets the
  // OPENING (glass width) and THRESHOLD (hearth depth, 0 for none) in OBJ /
  // PROP; the rest follows from them and the box. Everything is in feet, the
  // opening held inside the box less its frame so a narrowed box never draws
  // glass past its own sides.
  const FIREPLACE_OPENING_FT = 3;
  const FIREPLACE_HEARTH_FT = 4 / 12;
  const FIREPLACE_FRAME_FT = 3 / 12;       // the surround each side of the glass
  const FIREPLACE_FRAME_DEPTH_FT = 2 / 12; // and its thickness at the front
  const FIREPLACE_HEARTH_PAST_FT = 4 / 12; // the hearth runs past the frame each side
  const fireplaceParts = fixture => {
    const width = Math.max(0, Number(fixture?.width) || 0);
    const depth = Math.max(0, Number(fixture?.depth) || 0);
    const frame = Math.min(FIREPLACE_FRAME_FT, width / 6);
    const asked = Number(fixture?.opening) > 0 ? Number(fixture.opening) : FIREPLACE_OPENING_FT;
    const opening = Math.max(0, Math.min(asked, width - 2 * frame));
    const hearthAsked = Number(fixture?.hearth);
    const hearth = Number.isFinite(hearthAsked) && hearthAsked >= 0 ? hearthAsked : FIREPLACE_HEARTH_FT;
    const frameDepth = Math.min(FIREPLACE_FRAME_DEPTH_FT, depth / 4);
    // The firebox's back: half the opening, 3" in from the box's back.
    const backInset = Math.min(3 / 12, depth / 5);
    return {
      width, depth, opening, frame, frameDepth, hearth, backInset,
      fireboxBack: opening / 2,
      hearthWidth: Math.min(width, opening + 2 * (frame + FIREPLACE_HEARTH_PAST_FT)),
      maxOpening: Math.max(0, width - 2 * frame),
    };
  };

  // THE CENTRE TAB (jb, 28 Nov 2026: "make a 'tab' on the fireplace right in
  // the dead center of the fireplace (widthwise) so i can pick up and move
  // it to the center of the dimension line and therefore center it in the
  // wall"): a grab point at the middle of the piece's width, just inside its
  // front edge. Held by it, the piece's centre is what snaps.
  const centreTab = (walls, fixture) => {
    const geo = fixtureGeometry(walls, fixture);
    if (!geo?.frame || geo.tub) return null;
    const dir = geo.frontOff >= geo.backOff ? 1 : -1;
    const inset = Math.min(1.5 / 12, Math.abs(geo.frontOff - geo.backOff) / 4);
    const p = geo.frame.at(geo.along, geo.frontOff - dir * inset);
    return { x: p.x, z: p.z, along: geo.along };
  };
  // EVERY PIECE THAT SLIDES ALONG A WALL HAS ONE (jb, 24 Dec 2026: "can we
  // make the sink and other cabinets and fixtures get a node in the center"
  // -- "the center node for sure"). Not a corner, an island, a closet, a tub
  // or a built-in: each of those has its own way of meeting its walls.
  const CENTRE_TAB_KINDS = Object.freeze(['fireplace', 'cabinet', 'vanity', 'vanitydrawers', 'sink', 'sinkbase',
    'drawerbase', 'doorbase', 'tallcab', 'pantry', 'fridge', 'fridge30', 'stove', 'dish', 'washer', 'dryer',
    'laundrysink', 'mopsink', 'toilet', 'shower', 'stall', 'pedestal', 'pedestal30']);
  // THE MIDDLE OF THE SPACE A PIECE STANDS IN (jb, 24 Dec 2026: "so i can
  // move it to the center - i'l like the outside edges to even out"): from
  // the nearest wall face or neighbour's side below it to the nearest above,
  // on its side of its wall. { mid, spare, walls } -- `spare` what is left at
  // each end with it centred, `walls` a wall at both ends -- or null when an
  // end is open, or nothing is to spare. A sink in a cabinet is centred in
  // the cabinet, or in what its other pieces leave of it.
  const centreSpace = (walls, fixtures, fixture, offset = Number(fixture?.offset)) => {
    if (!fixture || !CENTRE_TAB_KINDS.includes(fixture.kind)) return null;
    const wall = hostOf(walls || [], fixture);
    const frame = wall ? wallFrame(wall) : null;
    const w = alongWidth(fixture);
    if (!frame || !(w > 0)) return null;
    let lo = null, hi = null, loWall = false, hiWall = false;
    const below = (at, isWall) => { if (lo == null || at > lo) { lo = at; loWall = isWall; } };
    const above = (at, isWall) => { if (hi == null || at < hi) { hi = at; hiWall = isWall; } };
    crossFacesOn(walls || [], wall, frame, fixture.side === -1 ? -1 : 1, true).forEach(([f0, f1]) => {
      if ((f0 + f1) / 2 <= offset) below(f1, true); else above(f0, true);
    });
    runMates(fixtures || [], fixture).filter(o => o.kind !== 'island').forEach(o => {
      const m = Number(o.offset), mw = alongWidth(o);
      const m0 = m - mw / 2, m1 = m + mw / 2;
      if (mw > w && offset > m0 && offset < m1) { below(m0, false); above(m1, false); }   // the cabinet it sits in
      else if (mw < w && m > offset - w / 2 && m < offset + w / 2) return;                 // one sitting in it
      else if (m <= offset) below(m1, false); else above(m0, false);
    });
    if (lo == null || hi == null) return null;
    const spare = (hi - lo - w) / 2;
    return spare > 1e-4 ? { mid: (lo + hi) / 2, spare, walls: loWall && hiWall } : null;
  };

  // ── THE BUILT-INS (jb, 28-29 Nov 2026) ──────────────────────────────────
  //
  // Wood shelving for pantries and closets, a side panel, a hanging rod:
  // PANTRY SHELF, CLOSET SHELF, SIDE PANEL and ROD on the BUILD pane's
  // BUILT-INS chip (BEDROOM row). Each is an ordinary fixture on its wall -- width along
  // it, depth out from it -- and what makes it a built-in is here: its
  // heights, its 3/4" board, its rod. Everything in FEET; a key the record
  // does not carry is the default below (jb's numbers, word for word in
  // fixture-kinds.js).
  //   shelves  [{ h, d }] -- each shelf's TOP off the floor, lowest first,
  //            `d` its own depth (none: the piece's DEPTH)
  //   rod      null, or { h, off } -- the rod's centre off the floor and
  //            out from the wall
  //   panelH   a SIDE PANEL's height
  // They tuck tight to the wall and the walls each side, no half inch, and
  // never stand on their side.
  const BUILT_IN_KINDS = Object.freeze(['pantryshelf', 'closetshelf', 'sidepanel', 'rod']);
  const SHELF_KINDS = Object.freeze(['pantryshelf', 'closetshelf']);
  BUILT_IN_KINDS.forEach(kind => { NO_WALL_GAP.add(kind); NO_SIDE_ATTACH.add(kind); });
  const isBuiltIn = fixture => !!fixture && BUILT_IN_KINDS.includes(typeof fixture === 'string' ? fixture : fixture.kind);
  const WOOD_FT = 0.75 / 12;
  const BUILT_IN_MAX_MIDS = 3;
  const BUILT_IN_DEFAULTS = Object.freeze({
    pantryShelves: Object.freeze([3, 4.5, 6]),
    closetShelves: Object.freeze([6]),
    rodH: 5.5,
    rodOff: 1,
    panelH: 6,
    rodDiaFt: 1.25 / 12,
  });
  const posOr = (v, fallback) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : fallback);
  const builtInParts = fixture => {
    if (!isBuiltIn(fixture)) return null;
    const kind = fixture.kind;
    const depth = posOr(fixture.depth, 0);
    const thick = posOr(fixture.thick, WOOD_FT);
    const stack = Array.isArray(fixture.shelves) && fixture.shelves.length
      ? fixture.shelves
      : (kind === 'pantryshelf' ? BUILT_IN_DEFAULTS.pantryShelves
        : kind === 'closetshelf' ? BUILT_IN_DEFAULTS.closetShelves : []).map(h => ({ h }));
    const shelves = SHELF_KINDS.includes(kind)
      ? stack.map(sh => ({ h: posOr(sh?.h, 0), d: posOr(sh?.d, depth), own: posOr(sh?.d, 0) > 0 }))
        .filter(sh => sh.h > 0).sort((p, q) => p.h - q.h)
      : [];
    const rod = kind === 'rod'
      ? { h: posOr(fixture.rodH, BUILT_IN_DEFAULTS.rodH), off: depth }
      : kind === 'closetshelf' && fixture.rodOn !== false
        ? { h: posOr(fixture.rodH, BUILT_IN_DEFAULTS.rodH), off: posOr(fixture.rodOff, BUILT_IN_DEFAULTS.rodOff) }
        : null;
    const panelH = kind === 'sidepanel' ? posOr(fixture.height, BUILT_IN_DEFAULTS.panelH) : 0;
    // ITS OWN SIDE PANELS (jb, 30 Nov 2026: "so it can have a 3/4" ply side
    // self supporting 'wall' edge of cabinet from floor to 6' shelf 1'6 from
    // wall. allow user to turn on or off the side panels for each side" --
    // "Left & right"). A board the shelf's thickness at that end, inside its
    // width, the piece's depth deep, from the floor to the top shelf's top.
    // LEFT and RIGHT as the drafter stands in front of it.
    const ends = SHELF_KINDS.includes(kind)
      ? { left: fixture.panelL === true, right: fixture.panelR === true } : { left: false, right: false };
    const endH = shelves.length ? Math.max(...shelves.map(sh => sh.h)) : 0;
    // ITS MIDDLE SUPPORTS (jb, 2 Dec 2026: "allow the user to add the
    // 'vertical 3/4" end peices to seperate the 'shelves' ... allow user to
    // add "MIDDLE SUPPORT" and divide the space evenly based on how many
    // middle peices they ask for allow for 0-3"). A pantry's only; each a
    // board like its side panels, floor to the top shelf, its depth deep.
    const mids = kind === 'pantryshelf' ? Math.max(0, Math.min(BUILT_IN_MAX_MIDS, Math.round(Number(fixture.mids) || 0))) : 0;
    return { kind, depth, thick, shelves, rod, panelH, ends, endH, mids };
  };
  // THE WORDS A SHELF WEARS ON THE PLAN (jb, 24 Dec 2026: "an option to turn
  // on a text on that will say SHELF by default (and the user can change the
  // text if he wants)" -- "i won't want it in most case, just sometimes" --
  // "i'm thinking SHELF does the job"). A CLOSET SHELF says nothing until
  // TEXT is turned on, then SHELF; a PANTRY SHELF goes on saying how many it holds
  // (jb, 1 Dec 2026) until it is turned off. The drafter's own words win.
  const builtInText = fixture => {
    if (!isBuiltIn(fixture) || !SHELF_KINDS.includes(fixture.kind)) return { on: false, words: '', own: false };
    const pantry = fixture.kind === 'pantryshelf';
    const own = typeof fixture.text === 'string' ? fixture.text.trim() : '';
    const n = pantry ? builtInParts(fixture).shelves.length : 0;
    return { on: pantry ? fixture.textOn !== false : fixture.textOn === true,
      words: own || (pantry ? `${n} ${n === 1 ? 'SHELF' : 'SHELVES'}` : 'SHELF'), own: !!own };
  };
  // WHERE THE MIDDLE SUPPORTS STAND between a run's two ends `a0` < `a1`
  // (with `in0` / `in1` taken by side panels there): the space between the
  // ends' inner faces split into equal bays, `n` boards `t` thick between
  // them. [[b0, b1], ...] in the same measure as a0 / a1.
  const builtInMiddleSpans = (a0, a1, t, in0, in1, n) => {
    const lo = a0 + in0, hi = a1 - in1;
    const bay = (hi - lo - n * t) / (n + 1);
    if (!(n > 0) || !(bay > 0)) return [];
    return Array.from({ length: n }, (_, k) => {
      const b0 = lo + (k + 1) * bay + k * t;
      return [b0, b0 + t];
    });
  };
  // The shelves' own pieces between the side panels and middle supports:
  // [[s0, s1], ...] in the same measure.
  const builtInBays = (a0, a1, t, in0, in1, n) => {
    const cuts = builtInMiddleSpans(a0, a1, t, in0, in1, n);
    const out = [];
    let from = a0 + in0;
    cuts.forEach(([b0, b1]) => { out.push([from, b0]); from = b1; });
    out.push([from, a1 - in1]);
    return out;
  };
  // WHICH END ALONG THE WALL each side panel stands at: the drafter in
  // front of it has the wall's low end on the left when the piece stands on
  // its wall's +side (sideGeometry's rule: left is (-F.z, F.x) for front F).
  // { lo, hi } true where a panel stands.
  const builtInPanelEnds = fixture => {
    const parts = builtInParts(fixture);
    if (!parts) return { lo: false, hi: false };
    const leftIsLo = fixture.side !== -1;
    return { lo: leftIsLo ? parts.ends.left : parts.ends.right, hi: leftIsLo ? parts.ends.right : parts.ends.left };
  };

  // WALL TO WALL (jb, 29 Nov 2026: "the shelf should go to both sidewalls
  // or the 3/4" vertical 6ft peice would be used at the end for no wall
  // attachement"). A shelf or rod run pressed with an end within a foot of a
  // crossing wall runs to that wall's face; an end with no wall near stays
  // where it was pressed, for a SIDE PANEL to close. `lo` < `hi`, along the
  // host wall in feet.
  const BUILT_IN_SNAP_FT = 1;
  const BUILT_IN_OVER_FT = 1;
  // A CROSSING WALL ON THE PIECE'S SIDE (jb, 1 Dec 2026: "think it has
  // something to do with the plumbing wall in the WC next door"): a wall
  // that meets the host wall only from the far side -- the WC's own walls
  // behind a closet's side wall -- is no end for a shelf in the closet. Kept
  // when some of it stands out past the host's face on `side`, or no side
  // is given.
  // A SHORT CROSSING WALL THAT STOPS AT THE HOST'S FACE still meets it
  // (jb, 1 Dec 2026): a closet's 5'-4" side walls end at the back wall's
  // face, 2 3/4" short of its line, which a share of the wall's own length
  // missed. Its end may stand the host's thickness and an inch off the line.
  const meetsHost = (hit, other, frame) => {
    if (!hit) return false;
    const len = Math.hypot(other.end.x - other.start.x, other.end.z - other.start.z) || 1;
    const tol = Math.max(0.05, (frame.totalFt + 1 / 12) / len);
    return hit.s >= -tol && hit.s <= 1 + tol;
  };
  const reachesSide = (wall, frame, other, side) => {
    if (side !== 1 && side !== -1) return true;
    const face = side === 1 ? frame.endOff : frame.startOff;
    const across = p => (p.x - wall.start.x) * frame.nx + (p.z - wall.start.z) * frame.nz;
    const of = wallFrame(other);
    const half = of ? of.totalFt / 2 : 0;
    return Math.max(side * across(other.start), side * across(other.end)) > side * face + half + 0.01;
  };
  // ── HOW FAR ALONG ITS WALL A PIECE MAY STAND (jb, 10 Dec 2026) ───────
  //
  // Its wall's own line, end to end -- and past an end, on to the far face
  // of a wall that turns the corner there AWAY from the piece's side: on the
  // outside of an L the wall's face runs on to the corner, and so may the
  // piece. It was held at the wall's middle line, a few inches short of the
  // corner, with no way to slide it up clear of the piece below it. A wall
  // that comes out on the piece's own side stands it off: `gap` (its half
  // inch, wallGapOf) short of that wall's face when `inside` is asked for
  // -- a slide stops there, rather than going into the wall and being put
  // back by settleWallGaps on the release, which took the piece beside it
  // along too. [lo, hi], feet along the wall.
  //
  // AND ON ALONG THE NEXT WALL, where that wall's face carries this one's on
  // (jb, 24 Dec 2026, a shower in the corner: "it is getting stuck where the
  // 2x4 wall meets the 2x6 wall can you look at that and make it so it can go
  // past that point"). One flat face to the piece, drawn as two walls.
  // THE WALLS THAT CARRY A FACE ON: parallel, on this floor, their face on
  // side `s` flush with it within FLUSH_FT, end to end with it -- or with
  // only a wall that turns away standing between them. [{ wall, lo, hi }],
  // feet along `wall`, nearest first each way, with [lo, hi] of the lot.
  const FLUSH_FT = 0.5 / 12, JOIN_FT = 0.05;
  const flushRun = (walls, wall, side) => {
    const frame = wall && wallFrame(wall);
    if (!frame) return { lo: 0, hi: 0, parts: [] };
    const s = side === -1 ? -1 : 1;
    const face = s === 1 ? frame.endOff : frame.startOff;
    const here = (walls || []).filter(o => o && o !== wall && o.start && o.end && onSameFloor(wall, o));
    const flush = [], turns = [];
    here.forEach(other => {
      const of = wallFrame(other);
      if (!of) return;
      const along = p => (p.x - wall.start.x) * frame.ux + (p.z - wall.start.z) * frame.uz;
      const across = p => (p.x - wall.start.x) * frame.nx + (p.z - wall.start.z) * frame.nz;
      if (Math.abs(of.ux * frame.nx + of.uz * frame.nz) < 0.002) {
        const turned = of.nx * frame.nx + of.nz * frame.nz > 0 ? 1 : -1;
        const off = s * turned === 1 ? of.endOff : of.startOff;
        const [a, b] = [of.at(0, off), of.at(of.len, off)];
        if (Math.abs(across(a) - face) <= FLUSH_FT && Math.abs(across(b) - face) <= FLUSH_FT) {
          flush.push({ wall: other, side: s * turned, lo: Math.min(along(a), along(b)), hi: Math.max(along(a), along(b)) });
        }
      } else if (!reachesSide(wall, frame, other, s)) {
        const hit = wallCross(wall, frame, other);
        // It turns away from the FAR side of the next wall as often as not,
        // so its end may stand its own thickness back as well as this wall's.
        const tol = (frame.totalFt + of.totalFt + 1 / 12) / of.len;
        if (hit && hit.s >= -tol && hit.s <= 1 + tol) turns.push(facesAlong(frame, other, hit.along).sort((p, q) => p - q));
      }
    });
    let lo = 0, hi = frame.len;
    const parts = [];
    for (let grew = true; grew;) {
      grew = false;
      flush.forEach(f => {
        if (parts.includes(f)) return;
        const bridged = (p, q) => q - p <= JOIN_FT
          || turns.some(([f0, f1]) => f0 <= p + JOIN_FT && f1 >= q - JOIN_FT);
        const below = f.lo < lo - JOIN_FT && f.hi < hi && bridged(f.hi, lo);
        const above = f.hi > hi + JOIN_FT && f.lo > lo && bridged(hi, f.lo);
        if (!below && !above) return;
        parts.push(f);
        if (below) lo = f.lo; else hi = f.hi;
        grew = true;
      });
    }
    return { lo, hi, parts };
  };
  const pieceEnds = (walls, wall, side, { inside = false, gap = 0 } = {}) => {
    const frame = wall && wallFrame(wall);
    if (!frame) return [0, 0];
    const run = flushRun(walls, wall, side);
    let { lo, hi } = run;
    const s = side === -1 ? -1 : 1;
    (walls || []).forEach(other => {
      if (!other || other === wall || !other.start || !other.end) return;
      if (!onSameFloor(wall, other)) return;
      const reaches = reachesSide(wall, frame, other, s);
      if (reaches && !inside) return;
      const hit = wallCross(wall, frame, other);
      if (!meetsHost(hit, other, frame)) return;
      const [f0, f1] = facesAlong(frame, other, hit.along).sort((p, q) => p - q);
      // At either end of the face, or anywhere past its own wall's end.
      const atLo = f0 <= 0.02 && f1 >= run.lo - 0.02, atHi = f0 <= run.hi + 0.02 && f1 >= frame.len - 0.02;
      if (reaches) {
        if (atLo) lo = Math.max(lo, f1 + gap);
        if (atHi) hi = Math.min(hi, f0 - gap);
      } else {
        if (atLo) lo = Math.min(lo, f0);
        if (atHi) hi = Math.max(hi, f1);
      }
    });
    return [lo, hi];
  };
  // A PIECE'S OWN [lo, hi] on its wall, a slide's bounds: inside walls and
  // its half inch included.
  //
  // ITS MIDDLE STAYS ON ITS OWN WALL unless `past`: `offset` is kept from
  // that wall's start and a file does not take one below it. A drag passes
  // `past` and hands the piece to the wall its middle came down on when it
  // lets go (rehostAlong).
  const pieceSlideEnds = (walls, fixture, { past = false } = {}) => {
    const wall = hostOf(walls, fixture);
    const ends = pieceEnds(walls, wall, fixture?.side, { inside: true, gap: wallGapOf(fixture) });
    const frame = wall && wallFrame(wall);
    if (past || !frame) return ends;
    const half = alongWidth(fixture) / 2;
    return [Math.max(ends[0], Math.min(0, -half)), Math.min(ends[1], frame.len + half)];
  };
  // THE WALL A PIECE'S MIDDLE STANDS ON, when it was slid past its own:
  // { wallId, offset, side, reversed }, the piece where it stood; or null.
  const rehostAlong = (walls, fixture) => {
    const wall = fixture?.wallId != null ? hostOf(walls, fixture) : null;
    const frame = wall && wallFrame(wall);
    const at = Number(fixture?.offset);
    if (!frame || (at >= 0 && at <= frame.len)) return null;
    const parts = flushRun(walls, wall, fixture.side).parts;
    const near = p => Math.max(p.lo - at, at - p.hi, 0);
    const to = parts.slice().sort((p, q) => near(p) - near(q))[0];
    const of = to && wallFrame(to.wall);
    if (!of) return null;
    const p = frame.at(at, 0);
    const along = (p.x - to.wall.start.x) * of.ux + (p.z - to.wall.start.z) * of.uz;
    return { wallId: to.wall.id, offset: Math.min(Math.max(along, 0), of.len), side: to.side,
      reversed: of.ux * frame.ux + of.uz * frame.uz < 0 };
  };
  const builtInRunEnds = (walls, wall, lo, hi, reach = BUILT_IN_SNAP_FT, side = null) => {
    const frame = wall && wallFrame(wall);
    if (!frame) return [lo, hi];
    let a = lo, b = hi, bestA = Infinity, bestB = Infinity;
    (walls || []).forEach(other => {
      if (!other || other === wall || !other.start || !other.end) return;
      if (!onSameFloor(wall, other)) return;
      if (!reachesSide(wall, frame, other, side)) return;
      const hit = wallCross(wall, frame, other);
      if (!meetsHost(hit, other, frame)) return;
      const [f0, f1] = facesAlong(frame, other, hit.along).sort((p, q) => p - q);
      // The low end runs back to the wall's near (high) face, the high end
      // on to its near (low) face -- never through the wall.
      if (lo > f0 - 0.01 && lo < f1 + reach && hi > f1 + 0.25 && Math.abs(lo - f1) < bestA) { bestA = Math.abs(lo - f1); a = f1; }
      if (hi < f1 + 0.01 && hi > f0 - reach && lo < f0 - 0.25 && Math.abs(hi - f0) < bestB) { bestB = Math.abs(hi - f0); b = f0; }
    });
    // To the face found, a little past the wall's end if it stands there.
    return [Math.max(a === lo ? 0 : -BUILT_IN_OVER_FT, a), Math.min(frame.len + (b === hi ? 0 : BUILT_IN_OVER_FT), b)];
  };

  // ITS ENDS TAKE HOLD LIKE A WALL'S (jb, 30 Nov 2026: "CAN WE MAKE THE
  // ENDs of the closet shelf/rod so i can click on it like a wall and extend
  // or reduce the shelf to meet the wall (or where user chooses)" -- "like
  // click on the edge than move it paralell like moving a wall"). A shelf or
  // rod run on a wall has two end edges, back to front; each is a grip.
  // [{ end: 'lo' | 'hi', a, b, along }] in world feet, `along` on the wall.
  // None for a SIDE PANEL (its width is its 3/4") or a piece on no wall.
  const BUILT_IN_END_KINDS = Object.freeze(['pantryshelf', 'closetshelf', 'rod']);
  const builtInEndGrips = (walls, fixture) => {
    if (!fixture || !BUILT_IN_END_KINDS.includes(fixture.kind) || fixture.wallId == null) return [];
    const geo = fixtureGeometry(walls, fixture);
    if (!geo?.frame || geo.wall?.id == null) return [];
    return [['lo', geo.alongStart], ['hi', geo.alongEnd]].map(([end, along]) => ({
      end, along, a: geo.frame.at(along, geo.backOff), b: geo.frame.at(along, geo.frontOff),
    }));
  };
  // THE WALLS CROSSING `wall`, each as its two faces along it in feet,
  // [[near, far], ...]: where a dragged end meets a wall, and the body it
  // stops at rather than run through.
  const crossFaces = (walls, wall, side = null) => {
    const frame = wall && wallFrame(wall);
    if (!frame) return [];
    const out = [];
    (walls || []).forEach(other => {
      if (!other || other === wall || !other.start || !other.end) return;
      if (!onSameFloor(wall, other)) return;
      if (!reachesSide(wall, frame, other, side)) return;
      const hit = wallCross(wall, frame, other);
      if (!meetsHost(hit, other, frame)) return;
      out.push(facesAlong(frame, other, hit.along).sort((p, q) => p - q));
    });
    return out;
  };

  // ITS FACE IN A SECTION OR ON OBJ / PROP's views, in INCHES, the shape
  // fixture-profiles.js traces: polylines [a, h, ...], `h` up from the
  // floor; FRONT with `a` centred on the piece, SIDE with `a` out from the
  // wall face. `w` is the face's own width, so nothing stretches it; `wood`
  // says to fill it the colour of wood. Null for anything not a built-in.
  const builtInFace = (fixture, view) => {
    const parts = builtInParts(fixture);
    if (!parts) return null;
    const front = view === 'front';
    const widthIn = posOr(fixture.width, 0) * 12;
    const rect = (x0, x1, y0, y1) => [x0, y0, x1, y0, x1, y1, x0, y1, x0, y0];
    const t = parts.thick * 12;
    const polys = [];
    // Its side panels, LEFT on the left of its front; the shelves run
    // between them.
    const endH = parts.endH * 12;
    const inL = front && parts.ends.left ? t : 0, inR = front && parts.ends.right ? t : 0;
    if (front) {
      if (parts.ends.left) polys.push(rect(-widthIn / 2, -widthIn / 2 + t, 0, endH));
      if (parts.ends.right) polys.push(rect(widthIn / 2 - t, widthIn / 2, 0, endH));
      // The middle supports between them, the shelves cut into bays.
      builtInMiddleSpans(-widthIn / 2, widthIn / 2, t, inL, inR, parts.mids)
        .forEach(([b0, b1]) => polys.push(rect(b0, b1, 0, endH)));
    } else if (parts.ends.left || parts.ends.right || parts.mids) {
      polys.push(rect(0, parts.depth * 12, 0, endH));
    }
    const bays = front ? builtInBays(-widthIn / 2, widthIn / 2, t, inL, inR, parts.mids) : [null];
    parts.shelves.forEach(sh => {
      const top = sh.h * 12;
      bays.forEach(bay => polys.push(front ? rect(bay[0], bay[1], top - t, top) : rect(0, sh.d * 12, top - t, top)));
    });
    if (parts.kind === 'sidepanel') {
      polys.push(front ? rect(-widthIn / 2, widthIn / 2, 0, parts.panelH * 12)
        : rect(0, parts.depth * 12, 0, parts.panelH * 12));
    }
    if (parts.rod) {
      const r = (BUILT_IN_DEFAULTS.rodDiaFt * 12) / 2, h = parts.rod.h * 12;
      if (front) {
        const inset = Math.min(1, widthIn / 4);
        polys.push(rect(-widthIn / 2 + inset, widthIn / 2 - inset, h - r, h + r));
      } else {
        const ring = [];
        for (let i = 0; i <= 12; i += 1) {
          const a = (i / 12) * Math.PI * 2;
          ring.push(parts.rod.off * 12 + Math.cos(a) * r, h + Math.sin(a) * r);
        }
        polys.push(ring);
      }
    }
    return { w: front ? widthIn : parts.depth * 12, sil: polys, polys, wood: true };
  };

  // ── THE TOILET'S 36" BOX (jb, 5 Dec 2026) ───────────────────────────────
  //
  // "can we make the toilet 'box 36" by default so we always give the toilet
  // nice space needed" -- "could go less so allow user to reduce it, but
  // less isn't that nice" -- and, of the toilets already drawn, "you can
  // grow them to 36"". The bowl is drawn its own size whatever the box
  // (render-2d), so only the box grows: about its own middle, so the bowl
  // stays where it was plumbed, and only as far as the nearer of what is
  // beside it on its face -- another piece, a tub coming off the next wall,
  // a crossing wall's face -- allows. Never narrower than it was.
  // [{ fixture, width }], nothing mutated.
  const TOILET_BOX_FT = 3;
  const growToilets = (walls, fixtures, target = TOILET_BOX_FT) => {
    const out = [];
    (fixtures || []).forEach(t => {
      if (!t || t.kind !== 'toilet' || attachOf(t) !== 'back' || (Number(t.standoff) || 0) > 0) return;
      const was = Number(t.width) || 0;
      if (!(was < target - 1e-6)) return;
      const geo = fixtureGeometry(walls, t);
      if (!geo?.frame) return;
      const { frame, wall } = geo;
      const mid = geo.along;
      const band = [Math.min(geo.backOff, geo.frontOff), Math.max(geo.backOff, geo.frontOff)];
      let lo = 0, hi = frame.len;
      const block = (a0, a1) => {
        if (a1 <= mid) lo = Math.max(lo, a1);
        else if (a0 >= mid) hi = Math.min(hi, a0);
        else { lo = mid; hi = mid; }
      };
      const local = p => ({
        along: (p.x - wall.start.x) * frame.ux + (p.z - wall.start.z) * frame.uz,
        across: (p.x - wall.start.x) * frame.nx + (p.z - wall.start.z) * frame.nz,
      });
      crossFaces(walls, wall, t.side === -1 ? -1 : 1).forEach(([f0, f1]) => block(f0, f1));
      (fixtures || []).forEach(o => {
        if (!o || o === t || String(o.levelId) !== String(t.levelId)) return;
        const g = fixtureGeometry(walls, o);
        if (!g?.corners) return;
        const pts = g.corners.concat(...(g.decks || [])).map(local);
        const a0 = Math.min(...pts.map(p => p.along)), a1 = Math.max(...pts.map(p => p.along));
        const c0 = Math.min(...pts.map(p => p.across)), c1 = Math.max(...pts.map(p => p.across));
        if (c1 <= band[0] + 1e-4 || c0 >= band[1] - 1e-4) return;
        block(a0, a1);
      });
      const room = 2 * Math.min(mid - lo, hi - mid);
      const width = Math.min(target, Math.max(was, room));
      if (width > was + 1e-4) out.push({ fixture: t, width });
    });
    return out;
  };

  window.DraftFixtureGeometry = Object.freeze({
    centreTab,
    CENTRE_TAB_KINDS,
    centreSpace,
    GAP_SNAP_FT,
    BUILT_IN_KINDS,
    BUILT_IN_DEFAULTS,
    isBuiltIn,
    builtInParts,
    builtInText,
    builtInFace,
    builtInRunEnds,
    builtInPanelEnds,
    builtInMiddleSpans,
    builtInBays,
    BUILT_IN_MAX_MIDS,
    BUILT_IN_END_KINDS,
    BUILT_IN_OVER_FT,
    builtInEndGrips,
    crossFaces,
    fireplaceParts,
    FIREPLACE_OPENING_FT,
    FIREPLACE_HEARTH_FT,
    gapCorners,
    canAttachSide,
    attachOf,
    alongWidth,
    WALL_GAP_FT,
    snapToWallGap,
    CORNER_CATCH_FT,
    cornerEndCatch,
    cornerLegCatch,
    wallGapOf,
    sideGapBetween,
    laundryPairFor,
    LAUNDRY_KINDS,
    backGapOf,
    settleWallGaps,
    pieceEnds,
    pieceSlideEnds,
    flushRun,
    rehostAlong,
    TOILET_BOX_FT,
    growToilets,
    runMates,
    islandHolding,
    islandPieces,
    islandBayFor,
    slideClamp,
    wallFrame,
    onSameFloor,
    wallCross,
    facesAlong,
    fixtureGeometry,
    hostOf,
    hostKey,
    tubGeometry,
    TUB_MIN_LENGTH_FT,
    TUB_STRETCH_MAX_FT,
    COUNTER_OVERHANG_FT,
    ISLAND_SIDES,
    ISLAND_WALL_FT,
    ISLAND_DEFAULT_DEPTH_FT,
    ISLAND_DEFAULT_OVERHANG,
    islandOverhang,
    islandWallFt,
    islandLeftIsLow,
    islandReach,
    islandSinkOf,
    islandSinkShift,
    islandSinkEnd,
    islandSinkRimFt,
    islandSinkSpan,
    islandSinkSlide,
    islandSinkRing,
    islandCounterRing,
    islandCounterRects,
    islandFace,
    PENINSULA_CORNER_FT,
    PENINSULA_DECK_FT,
    PENINSULA_SINK_INTO_FT,
    peninsulaOf,
    ISLAND_SINK_SIZES_IN,
    islandSinkSizeIn,
    islandSinkRoom,
  });
})();
}
