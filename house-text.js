// HOUSE TEXT — a house written out as plain text, and read back in.
//
// jb, 4 Dec 2026: "would it be possible to make a text file description
// (with the dimensions in the text) that outlines how to build the house, so
// if a guy learned how the 'file' was set up he could just change what he
// wants in the file and could use that text to drop into the NOTEPAD area and
// get the program to build the house based on the text file" -- and "like a
// text file description of the house that we could copy and recreate the
// house". So it runs both ways: HOUSE TO TEXT writes the open house onto a
// NOTES page, BUILD FROM TEXT reads a page and builds the house it says.
//
// THE FIRST VERSION IS THE AUTOHOUSE AND ITS OPENINGS: the outline, the
// type, the storey heights, the roof, the doors and windows on the outside
// walls. Then inside walls (5 Dec) and the attached garage (6 Dec, its own
// GARAGE OUTLINE off a house wall), fixtures (6 Dec) and decks (7 Dec,
// off a house wall like the garage). Stairs come later, one section at a time -- the order and the format are in
// RD-DOCUMENTS/SPEC-house-text.md. (jb's way for inside walls: the ones
// that touch an outside wall first, numbered going round clockwise the way
// the dims are measured, then the free-standing ones.) The writer says what
// it left out.
//
// THE OUTLINE IS A TURTLE TABLE, the same directions the TURTLE tab reads
// (turtle-path.js): N S E W and the 16 compass points, bearings N 30 E.
// Lengths are the drafter's: 40'-0", 40-0, 40 0, 40, 8'-1 1/8", 12.2m.
// The directions are the plan's own, north up as the N chip shows it, so a
// text reads the way the TURTLE tab and the sheet do. FRONT says which way
// the house faces -- a new drawing's front is E, the E1 side, on the right
// (jb, 1 Oct: "E1 on the right side looking leftwards towards the house").
// The walls are numbered in outline order, which the writer makes clockwise
// from the front right corner, standing in front of the house.
//
// Pure: text in, a plain house out, and a drawing in, a plain house out. The
// page (model/30-house-text.js) does the building. Its rules are proved in
// proto/house-text-harness.js.
if (!window.DraftHouseText) {
(() => {
  const HEAD = 'ROUGH-DRAFTER HOUSE';
  const MAIN_FL = 3;
  const UPPER_FL = 5;
  const FOUNDATION = 1;
  const ROOF_LEVEL = 7;
  // An opening, or a gable, belongs to an outline wall when it lies on that
  // wall's line within this much: the wall's own centreline runs on the
  // outline's face, so a few inches is plenty.
  const ON_LINE_FT = 0.25;
  // A roof edge is a wall's when it runs alongside it no farther out than
  // the largest overhang the PROJECT page allows plus a hair.
  const ROOF_REACH_FT = 6.5;

  const F = () => window.DraftFormatters;
  const T = () => window.DraftTurtlePath;

  const TYPES = Object.freeze({
    bungalow: 'BUNGALOW',
    twoStorey: '2 STOREY',
    bilevel: 'BILEVEL',
    modifiedBilevel: 'MOD BILEVEL',
  });
  // WHAT THIS VERSION CAN BUILD. The splits stand on an entry the autohouse
  // notches into the front wall and the MOD BILEVEL hangs a garage, so their
  // text needs the garage section first.
  const BUILDS = Object.freeze(['bungalow', 'twoStorey']);
  const GARAGES = Object.freeze({ none: 'NONE', attached: 'ATTACHED', attachedRoomOver: 'ATTACHED ROOM OVER' });

  const squash = s => String(s ?? '').toUpperCase().replace(/[\s_-]+/g, ' ').trim();
  const typeOfWord = word => {
    const w = squash(word).replace(/TWO/g, '2').replace(/STORY/g, 'STOREY').replace(/MODIFIED/g, 'MOD');
    if (w === 'BUNGALOW') return 'bungalow';
    if (w === '2 STOREY' || w === '2STOREY') return 'twoStorey';
    if (w === 'BILEVEL' || w === 'BI LEVEL') return 'bilevel';
    if (w === 'MOD BILEVEL' || w === 'MOD BI LEVEL') return 'modifiedBilevel';
    return null;
  };

  // ── LENGTHS ────────────────────────────────────────────────────────────
  // Feet unless marked (a wall, a height, a distance along a wall); inches
  // unless marked (a joist, a slab, a door or window size, a heel).
  const feetOf = text => {
    const r = F().parseArchitecturalLength(String(text ?? '').trim());
    return r.ok ? r.inches / 12 : null;
  };
  const inchesOf = text => {
    const r = F().parseInches(String(text ?? '').trim());
    return r.ok ? r.inches : null;
  };
  const ftIn = ft => F().formatArchitecturalInches(ft * 12);
  const inch = n => F().formatInchesOnly(n);
  // A SIZE, W X H in inches: 36" X 80", 36 x 80, 3'-0" X 6'-8".
  const sizeOf = text => {
    const m = String(text ?? '').match(/^(.+?)\s*[xX×]\s*(.+)$/);
    if (!m) return null;
    const w = inchesOf(m[1]), h = inchesOf(m[2]);
    return w > 0 && h > 0 ? { w, h } : null;
  };
  // The turtle table's own length: feet, a space, inches -- what its
  // calculator reads as one length (it reads 8'-1 1/8" as a subtraction).
  const turtleDist = ft => {
    const s = F().formatArchitecturalInches(ft * 12);
    const m = s.match(/^(-?\d+)'-(.*)$/);
    return m ? `${m[1]}' ${m[2]}` : s;
  };

  // ── THE WALK ───────────────────────────────────────────────────────────
  const walkOutline = rows => {
    const points = [{ x: 0, z: 0 }];
    const legs = [];
    let heading = 0;
    rows.forEach(row => {
      const dir = T().parseDirection(row.dir);
      const deg = dir.kind === 'turn' ? (((heading + dir.turn) % 360) + 360) % 360 : dir.deg;
      heading = deg;
      const rad = deg * Math.PI / 180;
      const from = points[points.length - 1];
      const to = {
        x: Math.round((from.x + Math.cos(rad) * row.ft) * 1e6) / 1e6,
        z: Math.round((from.z - Math.sin(rad) * row.ft) * 1e6) / 1e6,
      };
      points.push(to);
      legs.push({ from, to, ft: row.ft, deg });
    });
    const last = points[points.length - 1];
    return { points: points.slice(0, -1), legs, gapFt: Math.hypot(last.x, last.z) };
  };
  // ── THE PLAN'S TURN IS WHERE THE FRONT IS ─────────────────────────────
  // The autohouse builds FRONT DOWN, +z the front (model/07 builtFrontDown),
  // and a drawing's planTurn stands that frame round in quarter turns
  // (plan-rotate.js's spin): a new drawing's 3 puts the front to the E.
  const spin = (p, turns) => {
    let x = p.x, z = p.z;
    for (let i = 0; i < (((turns % 4) + 4) % 4); i += 1) { const was = x; x = -z; z = was; }
    return { x: x + 0, z: z + 0 };
  };
  const turnOf = drawing => ((Number(drawing?.planTurn) || 0) % 4 + 4) % 4;
  const FRONTS = ['S', 'W', 'N', 'E'];   // by planTurn 0..3
  const frontOfTurn = turn => FRONTS[turn];
  const turnOfFront = word => FRONTS.indexOf(word);

  const crosses = points => {
    const n = points.length;
    const side = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
    for (let i = 0; i < n; i += 1) {
      const a = points[i], b = points[(i + 1) % n];
      for (let j = i + 2; j < n; j += 1) {
        if (i === 0 && j === n - 1) continue;
        const c = points[j], d = points[(j + 1) % n];
        const d1 = side(c, d, a), d2 = side(c, d, b), d3 = side(a, b, c), d4 = side(a, b, d);
        if (((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9))
          && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9))) return true;
      }
    }
    return false;
  };

  // ── READING ────────────────────────────────────────────────────────────
  const SECTIONS = ['OUTLINE', '2ND FL OUTLINE', 'HEIGHTS', 'ROOF', 'GARAGE OUTLINE', 'GARAGE 2 OUTLINE', 'DOORS', 'WINDOWS', 'FIXTURES', 'DECKS', 'STAIRS', 'FLOOR BEAMS', 'GROUND', 'BASEMENT GARAGE', 'ROOF CHECK'];
  // THE FLOOR A LINE IS ON, said first: MAIN FL (the default), 2ND FL, or
  // BASEMENT (jb, 11 Dec 2026: the ground floor garages of a house standing
  // up on piers) -- the FOUNDATION level's own BASEMENT (WALLS) plan, whose
  // outside walls are the foundation walls under the main floor's outline.
  const FLOOR_WORD = /^(2ND FL|2ND FLOOR|2ND|MAIN FL|MAIN FLOOR|MAIN|BASEMENT|BSMT)\s+/i;
  const levelOfWord = w => (/^2/.test(w) ? UPPER_FL : /^B/i.test(w) ? FOUNDATION : MAIN_FL);
  // The HEIGHTS lines: what each word sets and how its number is read.
  const HEIGHT_KEYS = Object.freeze([
    { words: ['MAIN FL WALLS', 'MAIN WALLS', 'MAIN FL WALL', 'MAIN WALL'], key: 'mainWallFt', unit: 'ft' },
    { words: ['MAIN FL JOISTS', 'MAIN JOISTS', 'MAIN FL JOIST', 'MAIN JOIST'], key: 'mainJoistIn', unit: 'in' },
    { words: ['2ND FL WALLS', '2ND WALLS', '2ND FL WALL', '2ND WALL', 'UPPER WALLS'], key: 'upperWallFt', unit: 'ft' },
    { words: ['2ND FL JOISTS', '2ND JOISTS', '2ND FL JOIST', '2ND JOIST', 'UPPER JOISTS'], key: 'upperJoistIn', unit: 'in' },
    { words: ['FOUNDATION WALLS', 'FOUNDATION WALL', 'FDN WALLS', 'FDN WALL'], key: 'fdnWallFt', unit: 'ft' },
    { words: ['SLAB'], key: 'slabIn', unit: 'in' },
    { words: ['FOOTING WIDTH', 'FTG WIDTH'], key: 'footingWidthIn', unit: 'in' },
    { words: ['FOOTING DEPTH', 'FTG DEPTH'], key: 'footingDepthIn', unit: 'in' },
  ]);
  const ROOF_KEYS = Object.freeze([
    { words: ['SIDE OVERHANG'], key: 'sideOverhangFt', unit: 'ft' },
    { words: ['OVERHANG'], key: 'overhangFt', unit: 'ft' },
    { words: ['RAISE HEEL', 'HEEL'], key: 'heelIn', unit: 'in' },
  ]);
  // THE GARAGE'S OWN NUMBERS, in its GARAGE OUTLINE section: what PROJECT's
  // ATTACHED GARAGE row holds (level-assembly.js projectRoofFor,
  // attachedGarageWallFt).
  const GARAGE_KEYS = Object.freeze([
    { words: ['WALL HEIGHT', 'WALLS'], key: 'wallFt', unit: 'ft' },
    { words: ['PITCH'], key: 'pitch', unit: 'pitch' },
    { words: ['OVERHANG'], key: 'overhangFt', unit: 'ft' },
    // HOW DEEP THE ROOM OVER IT IS, from the house wall it shares (GARAGE
    // ATTACHED ROOM OVER; the app's room over the garage, in whole feet).
    { words: ['ROOM OVER', 'ROOM DEPTH'], key: 'roomFt', unit: 'ft' },
  ]);
  const keyed = (text, list) => {
    const up = text.toUpperCase();
    for (const entry of list) {
      for (const w of entry.words) {
        if (up === w || up.startsWith(`${w} `) || up.startsWith(`${w}\t`)) return { entry, rest: text.slice(w.length).trim() };
      }
    }
    return null;
  };
  const numberAt = (value, unit) => (unit === 'ft' ? feetOf(value) : inchesOf(value));

  const DOOR_STYLE_OF = Object.freeze({ SINGLE: 'single', DOUBLE: 'french', FRENCH: 'french', GARDEN: 'garden',
    SLIDE: 'slide', SLIDING: 'slide', POCKET: 'pocket', BARN: 'barn', BYPASS: 'bypass', SIDELIGHT: 'sidelight' });
  // WALL n AT d [SILL s] -- shared by doors and windows.
  const placeOf = (rest, say) => {
    const m = rest.match(/\bWALL\s+(\d+|[A-Z]\d+(?:\.\d+)?)\s+AT\s+(.+?)(?=\s+SILL\b|\s+SLOPED\b|\s+(?:SINGLE|DOUBLE|TRIPLE|EXT|INT|FRENCH|GARDEN|SLIDE|SLIDING|POCKET|BARN|BYPASS|SIDELIGHT)\b|$)/i);
    if (!m) { say('say which wall and how far along it, like WALL 1 AT 8\'-0"'); return null; }
    const at = feetOf(m[2]);
    if (at == null || at < 0) { say(`cannot read the distance "${m[2]}"`); return null; }
    // A GARAGE WALL, G1 G2 ... in the GARAGE OUTLINE's order; H1 H2 ... the
    // second garage's, in the GARAGE 2 OUTLINE's (a duplex, jb 8 Dec 2026).
    const g = m[1].match(/^([GH])(\d+)$/i);
    if (g) return { wall: null, gWall: Number(g[2]), ...(/^H$/i.test(g[1]) ? { gNo: 2 } : {}), atFt: at };
    // An inside wall by its name, A2 or A2.2 for its second leg.
    if (/^[A-Z]/i.test(m[1])) {
      const [nm, leg] = m[1].toUpperCase().split('.');
      return { wall: null, inside: nm, leg: leg ? Number(leg) : 1, atFt: at };
    }
    return { wall: Number(m[1]), atFt: at };
  };

  // ── FIXTURES (jb, 6 Dec 2026: "kitchen cabinets and fixtures too") ───────
  //
  // Every piece stands on a named wall, as a door does: its kind, its size
  // (width along the wall X depth off it, inches), WALL n AT d to its
  // middle. On an outside or garage wall it faces into the room; on an
  // inside wall FACING says which side it stands on. The rest are the
  // piece's own settings, each a word or two after it. The kinds are the
  // catalogue's (fixture-kinds.js), by the names its FIXTURE menu shows.
  const FIXTURE_WORDS = Object.freeze({
    cabinet: 'CABINET', sinkbase: 'SINK CABINET', drawerbase: 'DRAWERS', doorbase: 'DOOR BASE',
    cornerbase: 'CORNER CABINET', tallcab: 'FULL HT CAB', sink: 'SINK APRON', fridge: 'FRIDGE', fridge30: 'FRIDGE 30',
    stove: 'STOVE', dish: 'DW', island: 'ISLAND', pantry: 'PANTRY',
    tub: 'TUB', toilet: 'TOILET', shower: 'SHOWER', stall: 'STALL', vanity: 'VANITY', vanitydrawers: 'VANITY DRAWERS',
    pedestal: 'PEDESTAL 24', pedestal30: 'PEDESTAL 30',
    washer: 'WASHER', dryer: 'DRYER', laundrysink: 'SINK LAUNDRY', mopsink: 'SINK MOP',
    closet: 'CLOSET', fireplace: 'FIREPLACE', pantryshelf: 'PANTRY SHELF', closetshelf: 'CLOSET SHELF',
    sidepanel: 'SIDE PANEL', rod: 'ROD',
  });
  // Other names a drafter may type for the same piece.
  const FIXTURE_ALSO = Object.freeze({ DISHWASHER: 'dish', 'CORNER BASE': 'cornerbase', RANGE: 'stove', BATHTUB: 'tub', WC: 'toilet', 'LAUNDRY SINK': 'laundrysink' });
  const FIXTURE_LIST = [...Object.entries(FIXTURE_WORDS).map(([k, w]) => [w, k]), ...Object.entries(FIXTURE_ALSO)]
    .sort((a, b) => b[0].length - a[0].length);
  const SINK_SIZES = [18, 24, 30, 33];
  // A NEW ISLAND'S COUNTER (fixture-geometry.js ISLAND_DEFAULT_OVERHANG, jb
  // 1 Dec 2026): what BUILD FROM TEXT gives an island whose OVERHANG leaves
  // a side out, so only a side that differs is written.
  const ISLAND_OVERHANG = Object.freeze({ front: 13.5 / 12, back: 1 / 12, left: 1 / 12, right: 1 / 12 });
  const BOWLS = ['SINGLE', 'DOUBLE', 'RIGHT', 'LEFT'];
  // The settings after a piece's place: [pattern, what it sets, the kinds it
  // is for (null: any)].
  const FIXTURE_OPTS = [
    [/^FACING\s+([NSEW]{1,3})\b/i, (f, m) => { f.facing = m[1].toUpperCase(); }, null],
    [/^ATTACH\s+(LEFT|RIGHT)\b/i, (f, m) => { f.attach = m[1].toLowerCase(); }, null],
    [/^OFF\s+(\S+(?:\s+\d+\/\d+"?)?)/i, (f, m) => { f.offFt = feetOf(m[1]); if (!(f.offFt >= 0)) return `cannot read OFF "${m[1]}"`; return null; }, ['island']],
    [/^NO\s+UPPERS\b/i, f => { f.uppers = false; }, null],
    [/^BOWLS\s+(SINGLE|DOUBLE|RIGHT|LEFT)\b/i, (f, m) => { f.bowls = m[1].toLowerCase(); }, ['sinkbase', 'sink']],
    [/^SINK\s+(\d+)"?(?=\s|$)/i, (f, m) => { f.sinkSize = Number(m[1]); return SINK_SIZES.includes(f.sinkSize) ? null : `a SINK is ${SINK_SIZES.join('", ').replace(/, (\d+)$/, ' or $1')}"`; }, ['sinkbase']],
    [/^NO\s+SINK\b/i, f => { f.sink = false; }, ['vanity', 'vanitydrawers']],
    [/^WITH\s+SINK\b/i, f => { f.sink = true; }, ['vanity', 'vanitydrawers']],
    [/^DOUBLE\s+SINK\b/i, f => { f.islandSink = 'double'; }, ['island']],
    [/^NO\s+PONY\s+WALL\b/i, f => { f.kneeWall = false; }, ['island']],
    [/^PONY\s+WALL\b/i, f => { f.kneeWall = true; }, ['island']],
    [/^CORNER\s+AT\s+(START|END)\b/i, (f, m) => { f.corner = /START/i.test(m[1]) ? -1 : 1; }, ['cornerbase']],
    [/^TAP\s+AT\s+(START|END)\b/i, (f, m) => { f.tapStart = /START/i.test(m[1]); }, ['tub']],
    [/^OVERHANG((?:\s+(?:FRONT|BACK|LEFT|RIGHT)\s+\d+(?:\.\d+)?(?:\s+\d+\/\d+)?"?)+)/i, (f, m) => {
      f.overhang = {};
      const re = /(FRONT|BACK|LEFT|RIGHT)\s+(\d+(?:\.\d+)?(?:\s+\d+\/\d+)?"?)/gi;
      let k;
      while ((k = re.exec(m[1]))) {
        const v = inchesOf(k[2]);
        if (v == null || v < 0) return `cannot read the overhang "${k[2]}"`;
        f.overhang[k[1].toLowerCase()] = v / 12;
      }
      return null;
    }, ['island']],
  ];
  const OPT_START = /\s+(?=(?:FACING|ATTACH|OFF|NO|BOWLS|SINK|WITH|DOUBLE|PONY|CORNER|TAP|OVERHANG)\b)/i;
  const parseFixture = (rest, say) => {
    const up = rest.toUpperCase();
    const hit = FIXTURE_LIST.find(([w]) => up === w || up.startsWith(`${w} `));
    if (!hit) { say(`not a fixture this text knows -- one of ${Object.values(FIXTURE_WORDS).join(', ')}`); return null; }
    const kind = hit[1];
    let body = rest.slice(hit[0].length).trim();
    const sm = body.match(/^(.+?\s*[xX×]\s*\S+(?:\s+\d+\/\d+"?)?)\s+(?=WALL\b)/i);
    const size = sm ? sizeOf(sm[1]) : null;
    if (!size) { say(`after the kind comes its size, width X depth, like ${hit[0]} 36" X 24"`); return null; }
    body = body.slice(sm[0].length);
    const cut = body.search(OPT_START);
    const place = cut >= 0 ? body.slice(0, cut) : body;
    let opts = cut >= 0 ? body.slice(cut).trim() : '';
    const at = placeOf(place, say);
    if (!at) return null;
    if (at.gNo === 2) { say('a fixture on the second garage is not in the text yet -- only on the house or the first garage'); return null; }
    const f = { kind, widthFt: size.w / 12, depthFt: size.h / 12, wall: at.wall, atFt: at.atFt,
      ...(at.inside ? { inside: at.inside, leg: at.leg } : {}), ...(at.gWall ? { gWall: at.gWall } : {}) };
    while (opts) {
      const o = FIXTURE_OPTS.find(([re]) => re.test(opts));
      if (!o) { say(`cannot read "${opts}" -- after the place come FACING, ATTACH, NO UPPERS, BOWLS, SINK, CORNER AT, TAP AT, OFF, OVERHANG, PONY WALL`); return null; }
      const m = opts.match(o[0]);
      if (o[2] && !o[2].includes(kind)) { say(`${m[0].trim().split(/\s+/).slice(0, 2).join(' ')} is not for a ${FIXTURE_WORDS[kind]}`); return null; }
      const why = o[1](f, m);
      if (why) { say(why); return null; }
      opts = opts.slice(m[0].length).trim();
    }
    return f;
  };

  // ── THE GARAGE (jb, 6 Dec 2026: "need garage for sure") ─────────────────
  //
  // A GARAGE HANGS OFF A HOUSE WALL: it starts ON WALL n AT d (from that
  // wall's start corner, on the outside face), walks its own walls G1, G2
  // ... as compass legs, and ends back on the house's outside face. The run
  // home along the house is not written -- it is the house's own wall -- and
  // goes round the house the short way, the side that leaves the garage
  // outside the house. Returns the garage's whole ring (as a TURTLE HOUSE
  // walk draws it), its own walls' legs, and where it starts; or { why }.
  const GARAGE_HOME_FT = 1 / 12;
  const GARAGE_WORDS = Object.freeze({ noun: 'garage', edge: i => `garage wall G${i + 1}` });
  const garageRing = (go, legs, what = GARAGE_WORDS) => {
    if (!go.onWall || go.onWall > legs.length) return { why: `there is no wall ${go.onWall} -- the outline has ${legs.length}`, line: go.onLine };
    const host = legs[go.onWall - 1];
    const hl = Math.hypot(host.to.x - host.from.x, host.to.z - host.from.z);
    if (go.atFt > hl + 1e-6) return { why: `the ${what.noun} starts past the end of wall ${go.onWall}, which is ${ftIn(hl)} long`, line: go.onLine };
    const along = (leg, t) => {
      const l = Math.hypot(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
      return { x: leg.from.x + (leg.to.x - leg.from.x) * t / l, z: leg.from.z + (leg.to.z - leg.from.z) * t / l };
    };
    const start = along(host, go.atFt);
    const pts = [start];
    const gLegs = [];
    go.legs.forEach(row => {
      const d = unitOf(T().parseDirection(row.dir).deg);
      const p = pts[pts.length - 1];
      const q = { x: Math.round((p.x + d.x * row.ft) * 1e6) / 1e6, z: Math.round((p.z + d.z * row.ft) * 1e6) / 1e6 };
      gLegs.push({ from: p, to: q });
      pts.push(q);
    });
    const end = pts[pts.length - 1];
    const lastLine = go.legs[go.legs.length - 1].line;
    // WHERE IT COMES HOME: the house wall the last leg ends on.
    let home = null;
    legs.forEach((leg, i) => {
      const l = Math.hypot(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
      const u = { x: (leg.to.x - leg.from.x) / l, z: (leg.to.z - leg.from.z) / l };
      const t = (end.x - leg.from.x) * u.x + (end.z - leg.from.z) * u.z;
      const off = Math.abs((end.x - leg.from.x) * u.z - (end.z - leg.from.z) * u.x);
      if (t < -GARAGE_HOME_FT || t > l + GARAGE_HOME_FT || off > GARAGE_HOME_FT) return;
      if (!home || off < home.off) home = { i, t: Math.min(l, Math.max(0, t)), off };
    });
    if (!home) return { why: `the ${what.noun} does not end back on a house wall -- its last leg must stop on the house's outside face`, line: lastLine };
    const sIdx = go.onWall - 1;
    // The two ways home along the house, as corners from the end to the start.
    const n = legs.length;
    // Forward runs the way the outline is walked, back the other way; on
    // the start's own wall the way that meets it first goes straight there.
    const fwd = [], back = [];
    if (!(home.i === sIdx && go.atFt >= home.t - 1e-9)) {
      let i = home.i;
      do { fwd.push(legs[i].to); i = (i + 1) % n; } while (i !== sIdx);
    }
    if (!(home.i === sIdx && go.atFt <= home.t + 1e-9)) {
      let i = home.i;
      do { back.push(legs[i].from); i = (i + n - 1) % n; } while (i !== sIdx);
    }
    const snapEnd = along(legs[home.i], home.t);
    const ringOf = way => [...pts.slice(0, -1), snapEnd, ...way];
    const cands = [ringOf(fwd), ringOf(back)].map(r => cleanRing(r)).filter(r => r.length >= 3 && !crosses(r));
    if (!cands.length) return { why: `the ${what.noun} crosses itself`, line: lastLine };
    const ring = cands.sort((a, b) => Math.abs(areaOf(a)) - Math.abs(areaOf(b)))[0];
    if (Math.abs(areaOf(ring)) < 1) return { why: `the ${what.noun} encloses nothing`, line: lastLine };
    // NOT INTO THE HOUSE: each of its own walls stands outside it.
    const houseRing = legs.map(l => l.from);
    const into = gLegs.findIndex(l => {
      const len = Math.hypot(l.to.x - l.from.x, l.to.z - l.from.z);
      return [0.25, 0.5, 0.75].some(k => {
        const p = { x: l.from.x + (l.to.x - l.from.x) * k, z: l.from.z + (l.to.z - l.from.z) * k };
        return len > 0.2 && ringInside(houseRing, p) && !onOutline(legs, p);
      });
    });
    if (into >= 0) return { why: `${what.edge(into)} runs inside the house`, line: go.legs[into].line };
    // THE TURTLE TABLE that walks it: from the start, round the ring.
    const at = ring.findIndex(p => Math.hypot(p.x - start.x, p.z - start.z) < 1e-6);
    const walkRing = at >= 0 ? ring.slice(at).concat(ring.slice(0, at)) : ring;
    const rows = walkRing.map((p, i) => {
      const q = walkRing[(i + 1) % walkRing.length];
      const dx = q.x - p.x, dz = q.z - p.z;
      return { dir: dirWord(dx, dz), dist: turtleDist(Math.hypot(dx, dz)) };
    });
    return { ring: walkRing, start: walkRing[0], legs: gLegs, rows };
  };

  // ── DECKS (jb, 6 Dec 2026: "decks also outside") ────────────────────────
  //
  // A DECK HANGS OFF A HOUSE WALL as the garage does: D1 ON WALL n AT d,
  // then its own edges as compass legs until it is back on the house's
  // outside face. Those edges are D1.1, D1.2 ... in the order walked. The
  // deck's other lines start with its name: DROP, SKIRT, a STAIR off one of
  // its edges (AT to the stair's middle, from the edge's start corner) and
  // its RAILINGs -- ON OPEN EDGES (every edge not against the house, left
  // open at a stair, as the deck panel's RAIL OPEN EDGES lays them), or on
  // named edges, or FROM .. TO .. along one.
  const DECK_DROP_IN = 2;
  // deck-finishes.js TOPS and SIDES, by id.
  const DECK_TOPS = ['wood', 'composite', 'vinyl'];
  const DECK_SIDES = ['wood', 'composite', 'painted'];
  const DECK_STAIR_IN = 42;
  const COMPASS_LEG = /^(N\s*\d+(?:\.\d+)?\s*[EW]|S\s*\d+(?:\.\d+)?\s*[EW]|[NSEW]{1,3})\s+(.+)$/i;
  const deckLegs = (text, say) => {
    const legs = [];
    for (const piece of text.split(/\s+THEN\s+/i)) {
      const m = piece.trim().match(COMPASS_LEG);
      const dir = m && T().parseDirection(m[1]);
      if (!dir || dir.kind === 'turn') { say(`each edge is a compass direction and a length, like S 10'-0" -- cannot read "${piece.trim()}"`); return null; }
      const ft = feetOf(m[2]);
      if (!(ft > 0)) { say(`cannot read the length "${m[2]}"`); return null; }
      legs.push({ dir: m[1].toUpperCase().replace(/\s+/g, ' '), ft });
    }
    return legs;
  };
  // A railing's settings, and a stair's, each a word or two after its place.
  const RAIL_OPTS = [
    [/^METAL\b/i, r => { r.style = 'metal'; }],
    [/^WOOD\b/i, r => { r.style = 'wood'; }],
    [/^GLASS\b/i, r => { r.glass = true; }],
    [/^SOLID(?:\s+WALL)?\b/i, r => { r.solid = true; }],
    [/^HEIGHT\s+(\S+(?:\s+\d+\/\d+"?)?)/i, (r, m) => {
      const v = inchesOf(m[1]);
      if (!(v >= 24 && v <= 72)) return 'a railing stands from 24" to 72", like HEIGHT 42"';
      r.heightIn = v;
      return null;
    }],
  ];
  const STAIR_OPTS = [
    [/^WIDTH\s+(\S+(?:\s+\d+\/\d+"?)?)/i, (s, m) => {
      const v = inchesOf(m[1]);
      if (!(v >= 30 && v <= 120)) return 'a deck stair is from 30" to 120" wide, like WIDTH 48"';
      s.widthIn = v;
      return null;
    }],
    [/^CLOSED\s+RISERS\b/i, s => { s.closed = true; }],
    [/^OPEN\s+RISERS\b/i, s => { s.closed = false; }],
    [/^RAILS?\s+BOTH\s+SIDES\b/i, s => { s.rails = true; }],
  ];
  const takeOpts = (text, list, into, say, what) => {
    let opts = text.trim();
    while (opts) {
      const o = list.find(([re]) => re.test(opts));
      if (!o) { say(`cannot read "${opts}" -- ${what}`); return false; }
      const m = opts.match(o[0]);
      const why = o[1](into, m);
      if (why) { say(why); return false; }
      opts = opts.slice(m[0].length).trim();
    }
    return true;
  };
  const edgeRef = (text, name) => {
    const m = String(text).toUpperCase().match(/^(D\d+)\.(\d+)$/);
    return m ? { deck: m[1], edge: Number(m[2]), ok: m[1] === name } : null;
  };
  // One line of the DECKS section: a deck, or something said about one.
  const parseDeckLine = (line, say) => {
    let rest = line;
    let level = MAIN_FL, leveled = false;
    const floor = rest.match(/^(2ND FL|2ND FLOOR|2ND|MAIN FL|MAIN FLOOR|MAIN)\s+/i);
    if (floor) { level = /^2/.test(floor[1]) ? UPPER_FL : MAIN_FL; leveled = true; rest = rest.slice(floor[0].length); }
    const nm = rest.match(/^(D\d+)\s+/i);
    if (!nm) { say('start with the deck\'s name, like D1'); return null; }
    const name = nm[1].toUpperCase();
    rest = rest.slice(nm[0].length);
    const on = rest.match(/^ON\s+WALL\s+(\d+)\s+AT\s+([^A-Za-z]+?)\s+(?=[NSEW])/i);
    if (on) {
      const at = feetOf(on[2]);
      if (at == null || at < 0) { say(`cannot read the distance "${on[2].trim()}"`); return null; }
      const legs = deckLegs(rest.slice(on[0].length), say);
      if (!legs) return null;
      return { deck: { name, level, onWall: Number(on[1]), atFt: at, legs, dropIn: null, skirt: false, stairs: [], railings: [], posts: [] } };
    }
    if (/^ON\b/i.test(rest)) { say('a deck starts ON WALL n AT d, then its edges, like ON WALL 3 AT 4\'-0" S 10\'-0" THEN W 16\'-0" THEN N 10\'-0"'); return null; }
    if (leveled) { say('2ND FL goes on the line that places the deck, ON WALL ...'); return null; }
    const drop = rest.match(/^DROP\s+(.+)$/i);
    if (drop) {
      const v = inchesOf(drop[1]);
      if (!(v >= 0 && v <= 24)) { say('a deck drops from 0" to 24" below the floor, like DROP 2"'); return null; }
      return { say: { name, kind: 'drop', dropIn: v } };
    }
    if (/^SKIRT$/i.test(rest)) return { say: { name, kind: 'skirt' } };
    // WHAT IT IS MADE OF (deck-finishes.js): its walking surface and its
    // sides, each with a colour from that material's own list -- a concrete
    // step reads as TOP VINYL GREY, SIDES PAINTED GREY.
    const finish = rest.match(/^(TOP|SIDES?)\s+(\S+)(?:\s+(\S+))?$/i);
    if (finish) {
      const top = /^TOP$/i.test(finish[1]);
      const ids = top ? DECK_TOPS : DECK_SIDES;
      const id = finish[2].toLowerCase();
      if (!ids.includes(id)) { say(`${top ? 'TOP' : 'SIDES'} is ${ids.map(x => x.toUpperCase()).join(', ')}, then a colour, like ${top ? 'TOP VINYL GREY' : 'SIDES PAINTED GREY'}`); return null; }
      return { say: { name, kind: top ? 'top' : 'sides', finish: { id, colour: finish[3] ? finish[3].toUpperCase() : null } } };
    }
    // A POST STANDING ON IT (jb, 7 Dec 2026, a front step's decorative
    // post): on one of its edges, AT from that edge's start corner, set in
    // onto the deck; it stands from the floor up to the storey over it.
    const post = rest.match(/^POST\s+ON\s+(\S+)\s+AT\s+(.+)$/i);
    if (post) {
      const ref = edgeRef(post[1], name);
      if (!ref || !ref.ok) { say(`a post goes on one of the deck's edges, like POST ON ${name}.1 AT 4'-0"`); return null; }
      const at = feetOf(post[2]);
      if (at == null || at < 0) { say(`cannot read the distance "${post[2]}"`); return null; }
      return { say: { name, kind: 'post', post: { edge: ref.edge, atFt: at } } };
    }
    const stair = rest.match(/^STAIR\s+ON\s+(\S+)\s+AT\s+(.+?)(?=\s+(?:WIDTH|CLOSED|OPEN|RAILS?)\b|$)(.*)$/i);
    if (stair) {
      const ref = edgeRef(stair[1], name);
      if (!ref) { say(`a stair goes on one of the deck's edges, like STAIR ON ${name}.2 AT 6'-0"`); return null; }
      if (!ref.ok) { say(`${stair[1].toUpperCase()} is not an edge of ${name}`); return null; }
      const at = feetOf(stair[2]);
      if (at == null || at < 0) { say(`cannot read the distance "${stair[2]}"`); return null; }
      const s = { edge: ref.edge, atFt: at };
      if (!takeOpts(stair[3], STAIR_OPTS, s, say, 'after the place come WIDTH, CLOSED RISERS, RAILS BOTH SIDES')) return null;
      return { say: { name, kind: 'stair', stair: s } };
    }
    if (/^STAIR\b/i.test(rest)) { say(`a stair is STAIR ON ${name}.2 AT 6'-0" -- the edge it comes off and how far along to its middle`); return null; }
    const rail = rest.match(/^RAILINGS?\s+ON\s+(.+)$/i);
    if (rail) {
      let body = rail[1];
      const r = {};
      const open = body.match(/^OPEN\s+EDGES\b/i);
      if (open) {
        r.open = true;
        body = body.slice(open[0].length);
      } else {
        const edges = [];
        let m;
        while ((m = body.match(/^\s*(D\d+\.\d+)\b[\s,&]*/i))) {
          const ref = edgeRef(m[1], name);
          if (!ref.ok) { say(`${m[1].toUpperCase()} is not an edge of ${name}`); return null; }
          edges.push(ref.edge);
          body = body.slice(m[0].length);
        }
        if (!edges.length) { say(`say which edges, like RAILING ON ${name}.1 ${name}.2, or RAILING ON OPEN EDGES`); return null; }
        r.edges = edges;
        const span = body.match(/^\s*FROM\s+(.+?)\s+TO\s+(.+?)(?=\s+(?:METAL|WOOD|GLASS|SOLID|HEIGHT)\b|$)/i);
        if (span) {
          if (edges.length > 1) { say('FROM .. TO .. is along one edge -- name one'); return null; }
          const a = feetOf(span[1]), b = feetOf(span[2]);
          if (a == null || b == null || a < 0 || !(b > a)) { say(`FROM and TO are distances along the edge, FROM the nearer -- cannot read "${span[0].trim()}"`); return null; }
          r.fromFt = a;
          r.toFt = b;
          body = body.slice(span[0].length);
        }
      }
      if (!takeOpts(body, RAIL_OPTS, r, say, 'after the edges come FROM .. TO .., METAL, WOOD, GLASS, SOLID WALL, HEIGHT')) return null;
      return { say: { name, kind: 'rail', rail: r } };
    }
    say('a deck line is ON WALL n AT d and its edges, or DROP, SKIRT, TOP, SIDES, STAIR ON .., POST ON .., RAILING ON ..');
    return null;
  };
  // EACH DECK CHECKED AND HUNG ON THE HOUSE: its ring, its own edges.
  const checkDecks = (house, deckSays, walkAt, errors) => {
    const out = [];
    if (!Array.isArray(house.decks)) {
      deckSays.forEach(d => errors.push({ line: d.line, text: '', why: 'this belongs under a DECKS line' }));
      return out;
    }
    const byName = new Map();
    house.decks.forEach(d => {
      if (byName.has(d.name)) { errors.push({ line: d.line, text: '', why: `${d.name} is named twice -- on line ${byName.get(d.name).line} too` }); return; }
      byName.set(d.name, d);
    });
    deckSays.forEach(s => {
      const d = byName.get(s.name);
      if (!d) { errors.push({ line: s.line, text: '', why: `there is no deck ${s.name} -- place it first, ${s.name} ON WALL n AT d ...` }); return; }
      if (s.kind === 'drop') d.dropIn = s.dropIn;
      else if (s.kind === 'skirt') d.skirt = true;
      else if (s.kind === 'top') d.top = s.finish;
      else if (s.kind === 'sides') d.sides = s.finish;
      else if (s.kind === 'post') d.posts.push({ ...s.post, line: s.line });
      else if (s.kind === 'stair') d.stairs.push({ ...s.stair, line: s.line });
      else d.railings.push({ ...s.rail, line: s.line });
    });
    house.decks.forEach(d => {
      if (byName.get(d.name) !== d) return;
      if (d.level === UPPER_FL && house.type !== 'twoStorey') { errors.push({ line: d.line, text: '', why: 'a BUNGALOW has no 2ND FL' }); return; }
      const walk = walkAt(d.level);
      const walls = d.level === UPPER_FL && house.upper ? house.upper.legs.length : house.outline.length;
      if (d.onWall < 1 || d.onWall > walls) { errors.push({ line: d.line, text: '', why: `there is no wall ${d.onWall} -- the outline has ${walls}` }); return; }
      if (!walk || walk.gapFt > 1 / 12) return;
      const hung = garageRing({ onWall: d.onWall, atFt: d.atFt, onLine: d.line, legs: d.legs.map(l => ({ ...l, line: d.line })) }, walk.legs,
        { noun: `deck ${d.name}`, edge: i => `deck edge ${d.name}.${i + 1}` });
      if (hung.why) { errors.push({ line: d.line, text: '', why: hung.why }); return; }
      const edgeLen = k => d.legs[k - 1]?.ft;
      d.stairs.forEach(s => {
        const len = edgeLen(s.edge);
        if (len == null) { errors.push({ line: s.line, text: '', why: `${d.name} has no edge ${s.edge} -- it has ${d.legs.length}` }); return; }
        const half = (s.widthIn || DECK_STAIR_IN) / 24;
        if (s.atFt - half < -1e-6 || s.atFt + half > len + 1e-6) {
          errors.push({ line: s.line, text: '', why: `that stair runs off ${d.name}.${s.edge}, which is ${ftIn(len)} long (AT is to the middle of the stair)` });
        }
      });
      (d.posts || []).forEach(o => {
        const len = edgeLen(o.edge);
        if (len == null) { errors.push({ line: o.line, text: '', why: `${d.name} has no edge ${o.edge} -- it has ${d.legs.length}` }); return; }
        if (o.atFt > len + 1e-6) errors.push({ line: o.line, text: '', why: `that post is off ${d.name}.${o.edge}, which is ${ftIn(len)} long` });
      });
      d.railings.forEach(r => (r.edges || []).forEach(k => {
        const len = edgeLen(k);
        if (len == null) { errors.push({ line: r.line, text: '', why: `${d.name} has no edge ${k} -- it has ${d.legs.length}` }); return; }
        if (r.toFt != null && r.toFt > len + 1e-6) errors.push({ line: r.line, text: '', why: `that railing runs off ${d.name}.${k}, which is ${ftIn(len)} long` });
      }));
      out.push({ deck: d, ring: hung.ring, legs: hung.legs });
    });
    return out;
  };

  // ── STAIRS (jb, 7 Dec 2026: "can you try to describe the stairs more
  // accurately?") ──────────────────────────────────────────────────────────
  //
  // EACH STAIR GOES DOWN FROM THE FLOOR ITS LINE NAMES (MAIN FL to the
  // basement, 2ND FL to the main floor), as the app keeps a stair: its TOP
  // is the middle of the top step's edge, the nosing at the floor opening,
  // placed off an outside wall -- WALL n AT d (along from the wall's start
  // corner) IN e (in from its outside face) -- and DOWN is the way its first
  // flight runs. Then its shape (STRAIGHT, L or U with the way it turns
  // walking down), its width and the rest.
  const STAIR_SHAPES = Object.freeze({ STRAIGHT: ['straight', null], 'L LEFT': ['L', 'left'], 'L RIGHT': ['L', 'right'], 'U LEFT': ['U', 'left'], 'U RIGHT': ['U', 'right'] });
  const STAIR_WIDE_FT = 3;
  const FLIGHT_OPTS = [
    [/^WIDTH\s+(\S+(?:\s+\d+\/\d+"?)?)/i, (s, m) => {
      const v = feetOf(m[1]);
      if (!(v >= 2 && v <= 10)) return 'a stair is from 2\'-0" to 10\'-0" wide, like WIDTH 3\'-6"';
      s.widthFt = v;
      return null;
    }],
    [/^RISERS\s+(\d+)\b/i, (s, m) => { s.risers = Number(m[1]); return s.risers >= 2 && s.risers <= 30 ? null : 'RISERS is a count from 2 to 30'; }],
    [/^RAIL\s+(LEFT|RIGHT|BOTH|NONE)\b/i, (s, m) => { s.rail = m[1].toLowerCase(); }],
    [/^WINDERS\s+([23])\b/i, (s, m) => { s.winders = Number(m[1]); }],
    [/^PUBLIC\b/i, s => { s.use = 'public'; }],
  ];
  const parseStair = (line, say) => {
    let rest = line;
    let level = MAIN_FL;
    const floor = rest.match(/^(2ND FL|2ND FLOOR|2ND|MAIN FL|MAIN FLOOR|MAIN)\s+/i);
    if (floor) { level = /^2/.test(floor[1]) ? UPPER_FL : MAIN_FL; rest = rest.slice(floor[0].length); }
    const nm = rest.match(/^(S\d+)\s+/i);
    if (!nm) { say('start with the stair\'s name, like S1'); return null; }
    rest = rest.slice(nm[0].length);
    const up = rest.toUpperCase();
    const shapeWord = Object.keys(STAIR_SHAPES).sort((a, b) => b.length - a.length).find(w => up === w || up.startsWith(`${w} `));
    if (!shapeWord && /^[LU]$/.test(up.split(' ')[0])) { say('say which way it turns walking down: L LEFT, U RIGHT ...'); return null; }
    if (!shapeWord) { say('after the name comes its shape: STRAIGHT, L LEFT, L RIGHT, U LEFT or U RIGHT (the way it turns walking down)'); return null; }
    rest = rest.slice(shapeWord.length).trim();
    const [shape, turn] = STAIR_SHAPES[shapeWord];
    const top = rest.match(/\bTOP\s+WALL\s+(\d+)\s+AT\s+(.+?)\s+IN\s+(.+?)\s+DOWN\s+(N\s*\d+(?:\.\d+)?\s*[EW]|S\s*\d+(?:\.\d+)?\s*[EW]|[NSEW]{1,3})(?=\s|$)/i);
    if (!top) { say('say where its top is and the way it goes down: TOP WALL 6 AT 14\'-0" IN 6\'-0" DOWN N'); return null; }
    const at = feetOf(top[2]), inFt = feetOf(top[3]);
    if (at == null || at < 0) { say(`cannot read the distance "${top[2]}"`); return null; }
    if (!(inFt > 0)) { say(`cannot read IN "${top[3]}" -- how far in from the wall's outside face`); return null; }
    const dir = T().parseDirection(top[4]);
    if (!dir || dir.kind === 'turn') { say(`DOWN is a compass direction -- cannot read "${top[4]}"`); return null; }
    const s = { name: nm[1].toUpperCase(), level, shape, turn: turn || 'right', wall: Number(top[1]), atFt: at, inFt, down: top[4].toUpperCase().replace(/\s+/g, ' ') };
    const before = rest.slice(0, top.index).trim();
    const after = rest.slice(top.index + top[0].length).trim();
    if (!takeOpts(`${before} ${after}`, FLIGHT_OPTS, s, say, 'after the shape come WIDTH, TOP .. DOWN .., RISERS, RAIL, WINDERS, PUBLIC')) return null;
    if (s.winders && shape === 'straight') { say('WINDERS are for an L or a U'); return null; }
    return s;
  };

  // ── FLOOR BEAMS (jb, 7 Dec 2026: "the beam should go across the whole
  // house throught the KITCH/ PANTRY wall then across the opening an across
  // the backside of the stairs.. then those 2 other short beams") ─────────
  //
  // A BEAM IS DRAWN ON THE PLAN OF THE FLOOR ITS POSTS STAND ON and holds up
  // the floor over it, as a plan sheet shows it: MAIN FL beams carry the 2nd
  // floor. Each starts off an outline wall as a stair's top does -- WALL n
  // AT d (along from the wall's start corner to the beam's middle line), IN
  // e (in from the wall's outside face, 0 when left out: the beam starts
  // on the outside face, as a wall-to-wall beam does) -- then runs a compass
  // way and a length. FLUSH (in the joists) unless it says DROPPED; a POST AT
  // d stands under it d along from its start.
  const BEAM_MODES = ['FLUSH', 'DROPPED'];
  const parseBeam = (line, say) => {
    let rest = line;
    let level = MAIN_FL;
    const floor = rest.match(/^(2ND FL|2ND FLOOR|2ND|MAIN FL|MAIN FLOOR|MAIN)\s+/i);
    if (floor) { level = /^2/.test(floor[1]) ? UPPER_FL : MAIN_FL; rest = rest.slice(floor[0].length); }
    if (level !== MAIN_FL) { say('beams are on the MAIN FL plan for now (they hold up the 2nd floor)'); return null; }
    const nm = rest.match(/^(BM\d+)\s+/i);
    if (!nm) { say('start with the beam\'s name, like BM1'); return null; }
    rest = rest.slice(nm[0].length);
    const m = rest.match(/^WALL\s+(\d+)\s+AT\s+(.+?)(?:\s+IN\s+(.+?))?\s+([NSEW])\s+(.+?)(?=\s+(?:FLUSH|DROPPED|POST)\b|$)(.*)$/i);
    if (!m) { say('a beam is WALL n AT d [IN e], then the way it runs and its length, like BM1  WALL 2 AT 12\'-0"  S 20\'-0"'); return null; }
    const at = feetOf(m[2]);
    if (at == null || at < 0) { say(`cannot read the distance "${m[2]}"`); return null; }
    const inFt = m[3] != null ? feetOf(m[3]) : 0;
    if (inFt == null || inFt < 0) { say(`cannot read IN "${m[3]}" -- how far in from the wall's outside face`); return null; }
    const len = feetOf(m[5]);
    if (!(len > 0)) { say(`cannot read the length "${m[5]}"`); return null; }
    const b = { name: nm[1].toUpperCase(), level, wall: Number(m[1]), atFt: at, inFt, dir: m[4].toUpperCase(), lenFt: len, mode: 'flush', posts: [] };
    const opts = [
      [/^(FLUSH|DROPPED)\b/i, (o, x) => { o.mode = x[1].toLowerCase(); }],
      [/^POST\s+AT\s+(.+?)(?=\s+(?:FLUSH|DROPPED|POST)\b|$)/i, (o, x) => {
        const d = feetOf(x[1]);
        if (d == null || d < -1e-6 || d > o.lenFt + 1e-6) return `a POST AT is along the beam from its start, 0'-0" to ${ftIn(o.lenFt)}`;
        o.posts.push(Math.max(0, Math.min(o.lenFt, d)));
        return null;
      }],
    ];
    if (!takeOpts(m[6], opts, b, say, `after the length come ${BEAM_MODES.join(' or ')} and POST AT d`)) return null;
    b.posts.sort((x, y) => x - y);
    return b;
  };

  const parse = text => {
    const errors = [];
    const house = {
      name: null, type: null, garage: 'none', front: 'E', outline: [], heights: {}, roof: {},
      doors: null, windows: null, inside: null, garageOutline: null, fixtures: null, decks: null, stairs: null, floorBeams: null,
    };
    const deckSays = [];
    let section = null;
    let sawHead = false;
    let sawType = false;
    String(text ?? '').replace(/\r/g, '').split('\n').forEach((raw, i) => {
      const n = i + 1;
      const say = why => errors.push({ line: n, text: raw.trim(), why });
      // Words in brackets are notes to the reader, and so is anything after
      // a # -- the writer explains itself that way.
      const line = raw.replace(/\([^)]*\)/g, ' ').replace(/#.*$/, '').replace(/[“”″]/g, '"')
        .replace(/[‘’′]/g, "'").replace(/\s+/g, ' ').trim();
      if (!line) return;
      const up = line.toUpperCase();
      if (up === HEAD) { sawHead = true; return; }
      if (SECTIONS.includes(up) || INSIDE_SECTIONS.includes(up)) {
        section = up;
        if (INSIDE_SECTIONS.includes(up)) house.inside = house.inside || [];
        if (up === 'DOORS') house.doors = house.doors || [];
        if (up === 'WINDOWS') house.windows = house.windows || [];
        if (up === 'FIXTURES') house.fixtures = house.fixtures || [];
        if (up === 'DECKS') house.decks = house.decks || [];
        if (up === 'STAIRS') house.stairs = house.stairs || [];
        if (up === 'FLOOR BEAMS') house.floorBeams = house.floorBeams || [];
        if (up === 'BASEMENT GARAGE') house.basementGarages = house.basementGarages || [];
        if (up === 'ROOF CHECK') house.roofCheck = house.roofCheck || [];
        if (up === '2ND FL OUTLINE') { house.upper = house.upper || { onWall: null, atFt: null, outFt: 0, legs: [], line: n }; }
        if (up === 'GARAGE OUTLINE') { house.garageOutline = house.garageOutline || { onWall: null, atFt: null, legs: [], line: n }; }
        if (up === 'GARAGE 2 OUTLINE') { house.garage2Outline = house.garage2Outline || { onWall: null, atFt: null, legs: [], line: n }; }
        return;
      }
      const top = up.match(/^(NAME|TYPE|GARAGE|FRONT|BEAMS)\b\s*(.*)$/);
      if (top) {
        const value = line.slice(top[1].length).trim();
        if (top[1] === 'NAME') { house.name = value || null; return; }
        // THE WAY THE FLOOR BEAMS RUN on the plan (jb, 7 Dec 2026: "the beam
        // goes the wrong direction.. doesn't need to be the same position but
        // keep it same direction"): N-S or E-W; left out, the long way.
        if (top[1] === 'BEAMS') {
          const b = squash(value).replace(/^RUN\s+/, '').replace(/\s*-\s*|\s+TO\s+|\s+/g, '');
          const axis = { NS: 'z', SN: 'z', EW: 'x', WE: 'x' }[b];
          if (!axis) { say('BEAMS is N-S or E-W -- the way the floor beams run on the plan'); return; }
          house.beams = axis;
          return;
        }
        if (top[1] === 'FRONT') {
          const f = squash(value).replace(/^FACES /, '');
          if (!FRONTS.includes(f)) { say('FRONT is N, S, E or W -- the way the front of the house faces'); return; }
          house.front = f;
          return;
        }
        if (top[1] === 'TYPE') {
          sawType = true;
          const type = typeOfWord(value);
          if (!type) { say('TYPE is BUNGALOW, 2 STOREY, BILEVEL or MOD BILEVEL'); return; }
          if (!BUILDS.includes(type)) { say(`${TYPES[type]} is not in the house text yet -- BUNGALOW or 2 STOREY for now`); return; }
          house.type = type;
          return;
        }
        const g = squash(value);
        if (g === 'NONE' || g === 'NO') { house.garage = 'none'; return; }
        // GARAGE BASEMENT: no garage on the main floor; its bays are in the
        // BASEMENT GARAGE section, under the house.
        if (g === 'BASEMENT' || g === 'IN BASEMENT' || g === 'UNDER') { house.garage = 'none'; house.garageBasement = n; return; }
        const plan = Object.keys(GARAGES).find(k => GARAGES[k] === g);
        if (!plan) { say('GARAGE is NONE, ATTACHED, ATTACHED ROOM OVER or BASEMENT'); return; }
        house.garage = plan;
        house.garageLine = n;
        return;
      }
      if (section === 'OUTLINE') {
        // "1 W 40'-0"" or "W 40'-0"": the wall number is for the reader.
        const m = line.match(/^(?:(\d+)[.)]?\s+)?(N\s*\d+(?:\.\d+)?\s*[EW]|S\s*\d+(?:\.\d+)?\s*[EW]|[NSEW]{1,3}|[LR]\d*(?:\.\d+)?)\s+(.+)$/i);
        if (!m) { say('an outline line is a direction and a length, like W 40\'-0"'); return; }
        const dir = T().parseDirection(m[2]);
        if (!dir) { say(`cannot read the direction "${m[2]}"`); return; }
        const ft = feetOf(m[3]);
        if (!(ft > 0)) { say(`cannot read the length "${m[3]}"`); return; }
        house.outline.push({ dir: m[2].toUpperCase().replace(/\s+/g, ' '), ft, line: n });
        return;
      }
      // THE 2ND FLOOR'S OWN OUTLINE (jb, 7 Dec 2026): it starts off a main
      // floor wall -- START WALL n AT d, then OUT e past its outside face
      // (or IN e) -- and walks its own walls 1, 2 ... back to the start.
      if (section === '2ND FL OUTLINE') {
        const u = house.upper;
        const st = line.match(/^START\s+(?:ON\s+)?WALL\s+(\d+)\s+AT\s+(.+?)(?:\s+(OUT|IN)\s+(.+))?$/i);
        if (st) {
          const at = feetOf(st[2]);
          if (at == null || at < 0) { say(`cannot read the distance "${st[2]}"`); return; }
          const off = st[4] != null ? feetOf(st[4]) : 0;
          if (off == null || off < 0) { say(`cannot read the distance "${st[4]}"`); return; }
          u.onWall = Number(st[1]);
          u.atFt = at;
          u.outFt = /^IN$/i.test(st[3] || '') ? -off : off;
          u.onLine = n;
          return;
        }
        const m = line.match(/^(?:U?\d+[.)]?\s+)?(N\s*\d+(?:\.\d+)?\s*[EW]|S\s*\d+(?:\.\d+)?\s*[EW]|[NSEW]{1,3})\s+(.+)$/i);
        const dir = m && T().parseDirection(m[1]);
        if (!m || !dir || dir.kind === 'turn') { say('a 2ND FL OUTLINE line is START WALL n AT d OUT e, or a compass direction and a length like N 12\'-6"'); return; }
        const ft = feetOf(m[2]);
        if (!(ft > 0)) { say(`cannot read the length "${m[2]}"`); return; }
        u.legs.push({ dir: m[1].toUpperCase().replace(/\s+/g, ' '), ft, line: n });
        return;
      }
      if (section === 'GARAGE OUTLINE' || section === 'GARAGE 2 OUTLINE') {
        const second = section === 'GARAGE 2 OUTLINE';
        const go = second ? house.garage2Outline : house.garageOutline;
        const letter = second ? 'H' : 'G';
        // ITS ROOF'S GABLES (jb, 8 Dec 2026, the CLAY DUPLEX's front-gabled
        // garages): the roof edge over each garage wall named is a gable, the
        // rest hips; the end against the house dies into it either way.
        const gab = up.match(/^GABLE\s+ON\s+(.+)$/);
        if (gab) {
          const names = gab[1].trim().split(/[\s,]+/);
          const bad = names.find(w => !new RegExp(`^${letter}?\\d+$`).test(w));
          if (bad) { say(`GABLE ON names this garage's own walls, like GABLE ON ${letter}2`); return; }
          go.gables = [...new Set(names.map(w => Number(w.replace(/^[GH]/, ''))))].sort((a, b) => a - b);
          go.gableLine = n;
          return;
        }
        const on = up.match(/^(?:STARTS\s+)?ON\s+WALL\s+(\d+)\s+AT\s+(.+)$/);
        if (on) {
          const at = feetOf(line.replace(/^.*?\bAT\s+/i, ''));
          if (at == null || at < 0) { say(`cannot read the distance "${on[2]}"`); return; }
          go.onWall = Number(on[1]);
          go.atFt = at;
          go.onLine = n;
          return;
        }
        const hit = keyed(line, GARAGE_KEYS);
        if (hit) {
          if (hit.entry.key === 'pitch') {
            const pm = hit.rest.match(/^(\d+(?:\.\d+)?)(?:\s*\/\s*12|\s*:\s*12)?$/);
            const v = pm ? Number(pm[1]) : NaN;
            if (!(v >= 0 && v <= 24)) { say('PITCH is rise in 12, from 0 to 24, like PITCH 5/12'); return; }
            go.pitch = v;
            return;
          }
          const v = numberAt(hit.rest, hit.entry.unit);
          if (v == null || v < 0) { say(`cannot read "${hit.rest}"`); return; }
          if (hit.entry.key === 'overhangFt' && v > 6) { say('an overhang runs from 0 to 6\'-0"'); return; }
          if (hit.entry.key === 'wallFt' && !(v >= 6 && v <= 20)) { say('a garage wall stands from 6\'-0" to 20\'-0"'); return; }
          go[hit.entry.key] = v;
          return;
        }
        // "G1 W 24'-6"" or "W 24'-6"": the name is for the reader.
        const m = line.match(/^(?:[GH]?\d+[.)]?\s+)?(N\s*\d+(?:\.\d+)?\s*[EW]|S\s*\d+(?:\.\d+)?\s*[EW]|[NSEW]{1,3})\s+(.+)$/i);
        const dir = m && T().parseDirection(m[1]);
        if (!m || !dir || dir.kind === 'turn') { say('a garage line is ON WALL n AT d, a compass direction and a length like W 24\'-0", or WALL HEIGHT, PITCH, OVERHANG or GABLE ON'); return; }
        if (second && go.roomFt != null) { say('ROOM OVER is for the first garage'); return; }
        const ft = feetOf(m[2]);
        if (!(ft > 0)) { say(`cannot read the length "${m[2]}"`); return; }
        go.legs.push({ dir: m[1].toUpperCase().replace(/\s+/g, ' '), ft, line: n });
        return;
      }
      if (section === 'HEIGHTS') {
        const hit = keyed(line, HEIGHT_KEYS);
        if (hit) {
          const v = numberAt(hit.rest, hit.entry.unit);
          if (!(v > 0)) { say(`cannot read "${hit.rest}"`); return; }
          house.heights[hit.entry.key] = v;
          return;
        }
        const ftg = up.match(/^(?:FOOTING|FTG)\s+(.+)$/);
        if (ftg) {
          const size = sizeOf(line.replace(/^\S+\s+/, ''));
          if (!size) { say('FOOTING is width X depth, like 20" X 8"'); return; }
          house.heights.footingWidthIn = size.w;
          house.heights.footingDepthIn = size.h;
          return;
        }
        say('not a height this text knows: MAIN FL WALLS, MAIN FL JOISTS, 2ND FL WALLS, 2ND FL JOISTS, FOUNDATION WALLS, SLAB, FOOTING');
        return;
      }
      if (section === 'ROOF') {
        const pitch = up.match(/^PITCH\s+(\d+(?:\.\d+)?)(?:\s*\/\s*12|\s*:\s*12)?$/);
        if (pitch) {
          const v = Number(pitch[1]);
          if (!(v >= 0 && v <= 24)) { say('a pitch runs from 0 to 24'); return; }
          house.roof.pitch = v;
          return;
        }
        if (/^PITCH\b/.test(up)) { say('PITCH is rise in 12, like PITCH 6/12'); return; }
        if (/^HIP( ALL)?$/.test(up) || /^GABLE ON NONE$/.test(up)) { house.roof.gables = []; return; }
        const gable = up.match(/^GABLES? ON\s+(.+)$/);
        if (gable) {
          const nums = gable[1].split(/[\s,&]+|AND/).filter(Boolean);
          if (!nums.every(s => /^\d+$/.test(s))) { say('GABLE ON is wall numbers, like GABLE ON 2 4'); return; }
          house.roof.gables = nums.map(Number);
          house.roof.gableLine = n;
          return;
        }
        // A LOW ROOF OF ITS OWN (jb, 7 Dec 2026, a dining room past the 2nd
        // floor: "that back roof should drop", its walls 2 ft taller): the
        // piece of the main floor no 2nd floor stands over, named by a main
        // wall under it -- SHED off the 2nd floor wall or HIP, its own walls'
        // height and its own pitch.
        if (/^LOW ROOF\b/.test(up)) {
          const m = up.match(/^LOW ROOF\s+ON\s+(?:WALL\s+)?(\d+)((?:\s+(?:SHED|HIP|WALLS\s+.+?|PITCH\s+\d+(?:\.\d+)?(?:\s*\/\s*12)?))*)\s*$/);
          if (!m) { say('a low roof is LOW ROOF ON WALL n, then SHED or HIP, WALLS height, PITCH n/12, like LOW ROOF ON WALL 3  SHED  WALLS 11\'-1 1/8"  PITCH 3/12'); return; }
          const low = { wall: Number(m[1]), kind: 'hip', wallFt: null, pitch: null, line: n };
          let rest = m[2].trim();
          while (rest) {
            let w;
            if ((w = rest.match(/^(SHED|HIP)\b\s*/))) { low.kind = w[1].toLowerCase(); rest = rest.slice(w[0].length); continue; }
            if ((w = rest.match(/^PITCH\s+(\d+(?:\.\d+)?)(?:\s*\/\s*12)?\s*/))) {
              const v = Number(w[1]);
              if (!(v > 0 && v <= 24)) { say('a pitch runs from 0 to 24'); return; }
              low.pitch = v; rest = rest.slice(w[0].length); continue;
            }
            if ((w = rest.match(/^WALLS\s+(.+?)(?=\s+(?:SHED|HIP|PITCH)\b|$)\s*/))) {
              const v = numberAt(w[1], 'ft');
              if (v == null || !(v >= 6 && v <= 30)) { say(`cannot read the wall height "${w[1]}"`); return; }
              low.wallFt = v; rest = rest.slice(w[0].length); continue;
            }
            say(`cannot read "${rest}"`); return;
          }
          house.roof.lowRoofs = [...(house.roof.lowRoofs || []), low];
          return;
        }
        // A PORCH ROOF (jb, 11 Dec 2026: "the lower roofs ... should go out
        // and rest on the columns"): a roof over a deck, from the house wall
        // it dies into out past the deck edge named, carried on that edge's
        // posts. SHED (the default) slopes away from the house, HIP hips its
        // ends, GABLE runs its ridge out to a gable over the deck edge.
        if (/^PORCH ROOF\b/.test(up)) {
          const m = up.match(/^PORCH ROOF\s+ON\s+(D\d+)\.(\d+)\s*(.*)$/);
          if (!m) { say('a porch roof is PORCH ROOF ON D1.4, then SHED, HIP or GABLE, PITCH n/12, OVERHANG o, FROM d TO d, like PORCH ROOF ON D1.4  SHED  PITCH 2/12  OVERHANG 1\'-0"'); return; }
          const porch = { deck: m[1], edge: Number(m[2]), kind: 'shed', pitch: null, overhangFt: null, fromFt: null, toFt: null, line: n };
          let rest = m[3].trim();
          while (rest) {
            let w;
            if ((w = rest.match(/^(SHED|HIP|GABLE)\b\s*/))) { porch.kind = w[1].toLowerCase(); rest = rest.slice(w[0].length); continue; }
            if ((w = rest.match(/^PITCH\s+(\d+(?:\.\d+)?)(?:\s*\/\s*12)?\s*/))) {
              const v = Number(w[1]);
              if (!(v > 0 && v <= 24)) { say('a pitch runs from 0 to 24'); return; }
              porch.pitch = v; rest = rest.slice(w[0].length); continue;
            }
            if ((w = rest.match(/^OVERHANG\s+(.+?)(?=\s+(?:SHED|HIP|GABLE|PITCH|FROM)\b|$)\s*/))) {
              const v = numberAt(w[1], 'ft');
              if (v == null || v < 0 || v > 6) { say('an overhang runs from 0 to 6\'-0"'); return; }
              porch.overhangFt = v; rest = rest.slice(w[0].length); continue;
            }
            if ((w = rest.match(/^FROM\s+(.+?)\s+TO\s+(.+?)(?=\s+(?:SHED|HIP|GABLE|PITCH|OVERHANG)\b|$)\s*/))) {
              const a = feetOf(w[1]), b = feetOf(w[2]);
              if (a == null || b == null || !(b > a) || a < 0) { say(`FROM d TO d is along the deck edge from its start, the second farther -- cannot read "${w[0].trim()}"`); return; }
              porch.fromFt = a; porch.toFt = b; rest = rest.slice(w[0].length); continue;
            }
            say(`cannot read "${rest}"`); return;
          }
          house.roof.porchRoofs = [...(house.roof.porchRoofs || []), porch];
          return;
        }
        // A CANOPY (jb, 11 Dec 2026: "the little low slope roof missing over
        // that bottom middle door"): a little roof hung off a wall over a
        // door, no deck or posts under it. On WALL n of the floor named
        // (MAIN FL unless BASEMENT or 2ND FL leads), AT to its middle like a
        // door, WIDE along the wall, DEEP out from the wall's outside face;
        // HEIGHT is its low edge over that floor. SHED (the default) slopes
        // away from the wall.
        const canopyAt = up.match(/^(?:(2ND FL|2ND FLOOR|2ND|MAIN FL|MAIN FLOOR|MAIN|BASEMENT|BSMT)\s+)?CANOPY\b/);
        if (canopyAt) {
          const level = canopyAt[1] ? levelOfWord(canopyAt[1]) : MAIN_FL;
          const body = up.slice(canopyAt[1] ? canopyAt[0].length - 'CANOPY'.length : 0);
          const m = body.match(/^CANOPY\s+ON\s+WALL\s+(\d+)\s+AT\s+(.+?)\s+WIDE\s+(.+?)\s+DEEP\s+(.+?)(?=\s+(?:HEIGHT|PITCH|SHED|HIP|GABLE|OVERHANG)\b|$)\s*(.*)$/);
          const example = 'a canopy is CANOPY ON WALL n AT d WIDE w DEEP e, then HEIGHT h, PITCH n/12, SHED, HIP or GABLE, OVERHANG o, like BASEMENT CANOPY ON WALL 3  AT 6\'-9"  WIDE 8\'-0"  DEEP 4\'-0"  HEIGHT 9\'-0"  PITCH 1/12';
          if (!m) { say(example); return; }
          const atFt = feetOf(m[2]), wideFt = feetOf(m[3]), deepFt = feetOf(m[4]);
          if (atFt == null || wideFt == null || deepFt == null) { say(example); return; }
          if (!(wideFt >= 2 && wideFt <= 60)) { say('a canopy is from 2\'-0" to 60\'-0" wide'); return; }
          if (!(deepFt >= 1 && deepFt <= 16)) { say('a canopy is from 1\'-0" to 16\'-0" deep'); return; }
          const canopy = { level, wall: Number(m[1]), atFt, wideFt, deepFt, heightFt: null, pitch: null, kind: 'shed', overhangFt: null, line: n };
          let rest = m[5].trim();
          while (rest) {
            let w;
            if ((w = rest.match(/^(SHED|HIP|GABLE)\b\s*/))) { canopy.kind = w[1].toLowerCase(); rest = rest.slice(w[0].length); continue; }
            if ((w = rest.match(/^PITCH\s+(\d+(?:\.\d+)?)(?:\s*\/\s*12)?\s*/))) {
              const v = Number(w[1]);
              if (!(v > 0 && v <= 24)) { say('a pitch runs from 0 to 24'); return; }
              canopy.pitch = v; rest = rest.slice(w[0].length); continue;
            }
            if ((w = rest.match(/^HEIGHT\s+(.+?)(?=\s+(?:SHED|HIP|GABLE|PITCH|OVERHANG)\b|$)\s*/))) {
              const v = feetOf(w[1]);
              if (v == null || !(v >= 6 && v <= 30)) { say(`a canopy's HEIGHT runs from 6'-0" to 30'-0" -- cannot read "${w[1]}"`); return; }
              canopy.heightFt = v; rest = rest.slice(w[0].length); continue;
            }
            if ((w = rest.match(/^OVERHANG\s+(.+?)(?=\s+(?:SHED|HIP|GABLE|PITCH|HEIGHT)\b|$)\s*/))) {
              const v = feetOf(w[1]);
              if (v == null || v < 0 || v > 6) { say('an overhang runs from 0 to 6\'-0"'); return; }
              canopy.overhangFt = v; rest = rest.slice(w[0].length); continue;
            }
            say(`cannot read "${rest}"`); return;
          }
          house.roof.canopies = [...(house.roof.canopies || []), canopy];
          return;
        }
        const hit = keyed(line, ROOF_KEYS);
        // ONE WALL'S OWN: "OVERHANG 6" ON 3 5", "RAISE HEEL 4" ON 2". A
        // roof is rarely one number all round -- a porch end flush, a side
        // eave cut short -- so the walls that differ are named after ON.
        const onWalls = hit && hit.rest.match(/^(.+?)\s+ON\s+([\d\s,&]+)$/i);
        if (hit && onWalls) {
          const v = numberAt(onWalls[1], hit.entry.unit);
          if (v == null || v < 0) { say(`cannot read "${onWalls[1]}"`); return; }
          if (hit.entry.key !== 'heelIn' && v > 6) { say('an overhang runs from 0 to 6\'-0"'); return; }
          if (hit.entry.key === 'heelIn' && v > 48) { say('a raised heel runs from 0 to 48"'); return; }
          const nums = onWalls[2].split(/[\s,&]+/).filter(Boolean).map(Number);
          const key = hit.entry.key === 'heelIn' ? 'wallHeelIn' : 'wallOverhangFt';
          house.roof[key] = house.roof[key] || [];
          nums.forEach(wall => house.roof[key].push({ wall, value: v, line: n }));
          return;
        }
        if (hit) {
          const v = numberAt(hit.rest, hit.entry.unit);
          if (v == null || v < 0) { say(`cannot read "${hit.rest}"`); return; }
          if (hit.entry.key !== 'heelIn' && v > 6) { say('an overhang runs from 0 to 6\'-0"'); return; }
          house.roof[hit.entry.key] = v;
          return;
        }
        say('not a roof line this text knows: PITCH, OVERHANG, SIDE OVERHANG, RAISE HEEL, GABLE ON, HIP ALL, OVERHANG ... ON');
        return;
      }
      if (INSIDE_SECTIONS.includes(section)) {
        let rest = line;
        let level = MAIN_FL;
        const floor = rest.match(FLOOR_WORD);
        if (floor) { level = levelOfWord(floor[1]); rest = rest.slice(floor[0].length); }
        const nm = rest.match(/^([A-Z]\d+)\s+/i);
        if (!nm) { say('start with the wall\'s name, like A1 or B1'); return; }
        const name = nm[1].toUpperCase();
        if (/^G/.test(name)) { say('G1, G2 ... are the garage\'s walls -- name an inside wall A or B'); return; }
        if (/^H/.test(name)) { say('H1, H2 ... are the second garage\'s walls -- name an inside wall A or B'); return; }
        rest = rest.slice(nm[0].length);
        let wallType = INSIDE_TYPE;
        const tm = rest.match(/\s+(2X\d+|TYPE\s+\S+)$/i);
        if (tm) {
          wallType = /^TYPE/i.test(tm[1]) ? tm[1].replace(/^TYPE\s+/i, '') : `stud_${tm[1].toLowerCase()}`;
          rest = rest.slice(0, tm.index);
        }
        const onOut = rest.match(/^WALL\s+([GH]?\d+)\s+AT\s+([^A-Za-z]+?)\s+(?=[NSEW])/i);
        const offRun = rest.match(/^OFF\s+([A-Z]\d+)(?:\.(\d+))?\s+AT\s+([^A-Za-z]+?)\s+(?=[NSEW])/i);
        if (!onOut && !offRun) { say('say where it starts: WALL 1 AT 16\'-0" (an outside wall) or OFF A1 AT 6\'-0" (a wall named above), then the way it runs'); return; }
        const atText = onOut ? onOut[2] : offRun[3];
        const at = feetOf(atText);
        // A little under nothing is a wall starting round the corner of the
        // wall it starts off.
        if (at == null || at < -2) { say(`cannot read the distance "${atText.trim()}"`); return; }
        const legs = [];
        const pieces = rest.slice((onOut || offRun)[0].length).split(/\s+THEN\s+/i);
        for (const piece of pieces) {
          const m = piece.trim().match(/^(N\s*\d+(?:\.\d+)?\s*[EW]|S\s*\d+(?:\.\d+)?\s*[EW]|[NSEW]{1,3})\s+(.+)$/i);
          const dir = m && T().parseDirection(m[1]);
          if (!dir || dir.kind === 'turn') { say(`each leg is a direction and a length, like W 12'-0" -- cannot read "${piece.trim()}"`); return; }
          const ft = feetOf(m[2]);
          if (!(ft > 0)) { say(`cannot read the length "${m[2]}"`); return; }
          legs.push({ dir: m[1].toUpperCase().replace(/\s+/g, ' '), ft });
        }
        if (onOut && /^H/i.test(onOut[1])) { say('an inside wall on the second garage is not in the text yet -- only on the house or the first garage'); return; }
        const from = onOut ? (/^G/i.test(onOut[1]) ? { wall: null, gWall: Number(onOut[1].slice(1)) } : { wall: Number(onOut[1]) }) : { off: offRun[1].toUpperCase(), leg: offRun[2] ? Number(offRun[2]) : 1 };
        house.inside.push({ name, level, wallType, from, atFt: at, legs, line: n });
        return;
      }
      if (section === 'FIXTURES') {
        let rest = line;
        let level = MAIN_FL;
        const floor = rest.match(FLOOR_WORD);
        if (floor) { level = levelOfWord(floor[1]); rest = rest.slice(floor[0].length); }
        const f = parseFixture(rest, say);
        if (f) house.fixtures.push({ ...f, level, line: n });
        return;
      }
      // WHERE THE GROUND MEETS THE HOUSE (jb, 11 Dec 2026). For now one
      // answer for every wall: the ground is at the basement slab and the
      // house stands up out of it, as a house on piers over its parking does.
      if (section === 'GROUND') {
        if (/^(ALL(\s+WALLS)?\s+)?(DOWN\s+TO|AT)\s+(THE\s+)?SLAB$/i.test(line)) { house.ground = { atSlab: true, line: n }; return; }
        if (/^(ALL(\s+WALLS)?\s+)?NORMAL$/i.test(line)) { house.ground = { atSlab: false, line: n }; return; }
        say('GROUND is ALL WALLS DOWN TO SLAB (the house stands up out of the ground) or ALL WALLS NORMAL -- a walkout on some walls only is not in the text yet');
        return;
      }
      // THE ROOF DESCRIBED A SECOND WAY (jb, 11 Dec 2026: "describe the roof
      // in multiple ways so we can get it closer ... or have 2nd check"):
      // heights read straight off the elevations. The build measures the
      // house it raised against them and says each one more than 2" off.
      // Over MAIN FL 0'-0", or OVER BASEMENT (the basement slab) for a set
      // whose elevations count up from the ground floor. A RIDGE with no
      // PITCH in ROOF sets the pitch: the whole X/12 that brings the ridge
      // nearest.
      if (section === 'ROOF CHECK') {
        const m = line.match(/^(RIDGE|PLATE|2ND FL|2ND FLOOR|MAIN FL|MAIN FLOOR)\s+(.+?)(\s+OVER\s+(?:THE\s+)?(?:BASEMENT|BSMT|GROUND FLOOR)(?:\s+SLAB)?)?$/i);
        if (!m) { say('a roof check is RIDGE, PLATE, 2ND FL or MAIN FL and a height over MAIN FL 0\'-0", OVER BASEMENT to count from the basement slab, like RIDGE 24\'-6"'); return; }
        const ft = feetOf(m[2]);
        if (ft == null || !(ft > 0 && ft <= 80)) { say(`cannot read the height "${m[2]}"`); return; }
        const word = m[1].toUpperCase();
        const what = word === 'RIDGE' ? 'ridge' : word === 'PLATE' ? 'plate' : /^2/.test(word) ? 'upperFloor' : 'mainFloor';
        const overBasement = !!m[3];
        if (what === 'mainFloor' && !overBasement) { say('MAIN FL is 0\'-0" -- say MAIN FL h OVER BASEMENT for its height over the basement slab'); return; }
        if (house.roofCheck.some(c => c.what === what)) { say(`${word} is checked twice`); return; }
        house.roofCheck.push({ what, ft, overBasement, line: n });
        return;
      }
      // A GARAGE BAY IN THE BASEMENT: a box on an outside wall, AT along
      // that wall from its start corner to the bay's near side, WIDE along
      // the wall, DEEP into the house.
      if (section === 'BASEMENT GARAGE') {
        const m = line.match(/^(BG\d+)\s+ON\s+WALL\s+(\d+)\s+AT\s+(.+?)\s+WIDE\s+(.+?)\s+DEEP\s+(.+)$/i);
        if (!m) { say('a basement garage is BG1  ON WALL n AT d  WIDE w  DEEP e, like BG1 ON WALL 5 AT 0\'-0" WIDE 20\'-0" DEEP 24\'-0"'); return; }
        const at = feetOf(m[3]), wide = feetOf(m[4]), deep = feetOf(m[5]);
        if (at == null || at < 0) { say(`cannot read the distance "${m[3]}"`); return; }
        if (!(wide > 0)) { say(`cannot read WIDE "${m[4]}"`); return; }
        if (!(deep > 0)) { say(`cannot read DEEP "${m[5]}"`); return; }
        house.basementGarages.push({ name: m[1].toUpperCase(), wall: Number(m[2]), atFt: at, wideFt: wide, deepFt: deep, line: n });
        return;
      }
      if (section === 'FLOOR BEAMS') {
        const b = parseBeam(line, say);
        if (b) house.floorBeams.push({ ...b, line: n });
        return;
      }
      if (section === 'STAIRS') {
        const st = parseStair(line, say);
        if (st) house.stairs.push({ ...st, line: n });
        return;
      }
      if (section === 'DECKS') {
        const d = parseDeckLine(line, say);
        if (!d) return;
        if (d.deck) house.decks.push({ ...d.deck, line: n });
        else deckSays.push({ ...d.say, line: n });
        return;
      }
      if (section === 'DOORS' || section === 'WINDOWS') {
        let rest = line;
        let level = MAIN_FL;
        const floor = rest.match(FLOOR_WORD);
        if (floor) { level = levelOfWord(floor[1]); rest = rest.slice(floor[0].length); }
        let kind = null;
        if (section === 'DOORS') {
          const k = rest.match(/^(EXT|INT|OVERHEAD)\s+/i);
          kind = k ? k[1].toLowerCase() : 'ext';
          if (k) rest = rest.slice(k[0].length);
        }
        const sm = rest.match(/^(.+?\s*[xX×]\s*\S+(?:\s+\d+\/\d+"?)?)\s+(?=WALL\b)/i);
        const size = sm ? sizeOf(sm[1]) : null;
        if (!size) { say(`start with the size, width X height, like ${section === 'DOORS' ? 'EXT 36" X 80"' : '48" X 48"'}`); return; }
        const at = placeOf(rest, say);
        if (!at) return;
        const sill = rest.match(/\bSILL\s+(.+?)(?=\s+(?:SINGLE|DOUBLE|TRIPLE|SLOPED)\b|$)/i);
        const casement = (rest.match(/\b(SINGLE|DOUBLE|TRIPLE)\b/i) || [])[1];
        const item = { level, widthFt: size.w / 12, heightFt: size.h / 12, wall: at.wall, atFt: at.atFt, line: n,
          ...(at.inside ? { inside: at.inside, leg: at.leg } : {}), ...(at.gWall ? { gWall: at.gWall } : {}), ...(at.gNo ? { gNo: at.gNo } : {}) };
        if (section === 'DOORS') {
          // THE DOOR TOOL'S STYLES (jb, 7 Dec 2026: a 6 ft deck door "too
          // wide for a single swing"): FRENCH (DOUBLE), GARDEN, SLIDE ...
          const sw = (rest.slice(rest.search(/\bWALL\b/i)).match(/\s(SINGLE|DOUBLE|FRENCH|GARDEN|SLIDE|SLIDING|POCKET|BARN|BYPASS|SIDELIGHT)\b/i) || [])[1];
          const style = sw ? DOOR_STYLE_OF[sw.toUpperCase()] : null;
          if (style && kind === 'overhead') { say('an OVERHEAD door has no other style'); return; }
          house.doors.push({ ...item, kind, ...(style && style !== 'single' ? { style } : {}) });
          return;
        }
        let sillFt = 3;
        if (sill) {
          sillFt = feetOf(sill[1]);
          if (sillFt == null || sillFt < 0) { say(`cannot read the sill "${sill[1]}"`); return; }
        }
        // A SLOPED TOP (jb, 11 Dec 2026): SLOPED 48" LEFT -- the glass at
        // the low jamb, and which side that is, seen from outside; the size's
        // height is the tall side.
        let sloped = null;
        const sl = rest.match(/\bSLOPED\s+(.+?)\s+(LEFT|RIGHT)\b/i);
        if (/\bSLOPED\b/i.test(rest)) {
          const lowIn = sl ? inchesOf(sl[1]) : null;
          if (lowIn == null || !(lowIn > 0) || lowIn > size.h + 1e-6) {
            say('write a sloped top as SLOPED 48" LEFT -- the glass height at the low side, LEFT or RIGHT seen from outside, no taller than the window');
            return;
          }
          sloped = { lowFt: lowIn / 12, side: sl[2].toLowerCase() };
        }
        house.windows.push({ ...item, sillFt, casement: casement ? casement.toLowerCase() : 'single', ...(sloped ? { sloped } : {}) });
        return;
      }
      say(section ? 'this line is not one the text knows' : `start with ${HEAD}, then NAME, TYPE and the OUTLINE`);
    });
    // NOT A HOUSE TEXT AT ALL: one line saying so, not a list of every line.
    if (!sawHead) return { ok: false, errors: [{ line: 1, text: '', why: `this page is not a house text -- the first line must say ${HEAD}` }], house };
    if (!sawType) errors.push({ line: 0, text: '', why: 'no TYPE line -- TYPE BUNGALOW or TYPE 2 STOREY' });
    // THE OUTLINE MUST COME HOME and enclose something.
    let walk = null;
    if (house.outline.length < 3) {
      errors.push({ line: 0, text: '', why: 'the OUTLINE needs three walls at least' });
    } else {
      walk = walkOutline(house.outline);
      if (walk.gapFt > 1 / 12) {
        errors.push({ line: house.outline[house.outline.length - 1].line, text: '',
          why: `the OUTLINE does not come back to its start -- it is open by ${ftIn(walk.gapFt)}` });
      } else if (crosses(walk.points)) {
        errors.push({ line: 0, text: '', why: 'the OUTLINE crosses itself' });
      }
    }
    // THE 2ND FLOOR'S OWN OUTLINE, hung off the main floor's.
    let upper = null;
    const uo = house.upper;
    if (uo) {
      if (house.type !== 'twoStorey') errors.push({ line: uo.line, text: '', why: 'a 2ND FL OUTLINE is for a 2 STOREY' });
      else if (uo.onWall == null) errors.push({ line: uo.line, text: '', why: 'say where the 2nd floor starts: START WALL 1 AT 6\'-0" OUT 2\'-0"' });
      else if (uo.legs.length < 3) errors.push({ line: uo.line, text: '', why: 'the 2ND FL OUTLINE needs three walls at least' });
      else if (walk && walk.gapFt <= 1 / 12) {
        if (uo.onWall < 1 || uo.onWall > walk.legs.length) errors.push({ line: uo.onLine, text: '', why: `there is no wall ${uo.onWall} -- the outline has ${walk.legs.length}` });
        else if (uo.atFt > house.outline[uo.onWall - 1].ft + 1e-6) errors.push({ line: uo.onLine, text: '', why: `the 2nd floor starts past the end of wall ${uo.onWall}, which is ${ftIn(house.outline[uo.onWall - 1].ft)} long` });
        else {
          const f = legFrame(walk.legs, uo.onWall - 1);
          const start = { x: f.from.x + f.u.x * uo.atFt - f.n.x * uo.outFt, z: f.from.z + f.u.z * uo.atFt - f.n.z * uo.outFt };
          const w = walkOutline(uo.legs);
          const move = p => ({ x: Math.round((p.x + start.x) * 1e6) / 1e6, z: Math.round((p.z + start.z) * 1e6) / 1e6 });
          if (w.gapFt > 1 / 12) {
            errors.push({ line: uo.legs[uo.legs.length - 1].line, text: '', why: `the 2ND FL OUTLINE does not come back to its start -- it is open by ${ftIn(w.gapFt)}` });
          } else if (crosses(w.points)) {
            errors.push({ line: uo.line, text: '', why: 'the 2ND FL OUTLINE crosses itself' });
          } else {
            const points = w.points.map(move);
            upper = { points, legs: w.legs.map((l, i) => ({ ...l, from: points[i], to: points[(i + 1) % points.length] })), start: points[0] };
          }
        }
      }
    }
    // ON THE 2ND FLOOR, WALL n IS THE 2ND FLOOR'S OWN WALL when it has an
    // outline of its own; everywhere else, the main floor's.
    const rowsAt = level => (level === UPPER_FL && uo ? uo.legs : house.outline);
    const walkAt = level => (level === UPPER_FL && uo ? (upper ? { legs: upper.legs, points: upper.points, gapFt: 0 } : null) : walk);
    const wallsAt = level => rowsAt(level).length;
    const walls = house.outline.length;
    if (house.roof.gables) {
      house.roof.gables.forEach(k => {
        if (k < 1 || k > walls) errors.push({ line: house.roof.gableLine, text: '', why: `there is no wall ${k} -- the outline has ${walls}` });
      });
    }
    (house.roof.lowRoofs || []).forEach(o => {
      if (!house.upper) errors.push({ line: o.line, text: '', why: 'a LOW ROOF is the main floor past the 2nd floor -- it needs a 2ND FL OUTLINE' });
      else if (!(o.wall >= 1 && o.wall <= walls)) errors.push({ line: o.line, text: '', why: `there is no wall ${o.wall} -- the outline has ${walls}` });
    });
    [...(house.roof.wallOverhangFt || []), ...(house.roof.wallHeelIn || [])].forEach(o => {
      if (o.wall < 1 || o.wall > walls) errors.push({ line: o.line, text: '', why: `there is no wall ${o.wall} -- the outline has ${walls}` });
    });
    // THE GARAGE: said at the top, drawn in its section, hung on the house.
    let garage = null;
    const go = house.garageOutline;
    if (house.garage !== 'none' && !go) {
      errors.push({ line: house.garageLine || 0, text: '', why: `GARAGE ${GARAGES[house.garage]} needs a GARAGE OUTLINE section saying where it stands` });
    } else if (house.garage === 'none' && go) {
      errors.push({ line: go.line, text: '', why: 'there is a GARAGE OUTLINE but the top says GARAGE NONE -- say GARAGE ATTACHED' });
    } else if (go) {
      if (house.garage === 'attachedRoomOver' && house.type !== 'twoStorey') {
        errors.push({ line: house.garageLine || 0, text: '', why: 'a room over the garage is for a 2 STOREY -- a BUNGALOW takes GARAGE ATTACHED' });
      }
      if (house.garage === 'attachedRoomOver' && house.upper) {
        errors.push({ line: house.garageLine || 0, text: '', why: 'the 2ND FL OUTLINE says what stands over the garage -- say GARAGE ATTACHED' });
      }
      if (go.roomFt != null && house.garage !== 'attachedRoomOver') {
        errors.push({ line: go.line, text: '', why: 'ROOM OVER is for GARAGE ATTACHED ROOM OVER -- say so at the top' });
      }
      if (go.onWall == null) errors.push({ line: go.line, text: '', why: 'say where the garage starts: ON WALL 1 AT 6\'-0"' });
      else if (go.legs.length < 1) errors.push({ line: go.line, text: '', why: 'the garage needs its walls, like W 24\'-0"' });
      else if (walk && walk.gapFt <= 1 / 12) {
        garage = garageRing(go, walk.legs);
        if (garage.why) { errors.push({ line: garage.line || go.line, text: '', why: garage.why }); garage = null; }
      }
    }
    // THE SECOND GARAGE (jb, 8 Dec 2026: a side by side duplex, a double
    // garage for each unit): hung on the house the same way, walls H1, H2 ...
    let garage2 = null;
    const go2 = house.garage2Outline;
    if (go2) {
      if (!go) errors.push({ line: go2.line, text: '', why: 'a GARAGE 2 OUTLINE needs the first GARAGE OUTLINE too' });
      else if (house.garage !== 'attached') errors.push({ line: go2.line, text: '', why: 'a second garage is for GARAGE ATTACHED' });
      else if (house.upper) errors.push({ line: go2.line, text: '', why: 'a second garage with a 2ND FL OUTLINE is not in the text yet' });
      else if (go2.onWall == null) errors.push({ line: go2.line, text: '', why: 'say where the second garage starts: ON WALL 1 AT 6\'-0"' });
      else if (go2.legs.length < 1) errors.push({ line: go2.line, text: '', why: 'the second garage needs its walls, like W 24\'-0"' });
      else if (walk && walk.gapFt <= 1 / 12) {
        garage2 = garageRing(go2, walk.legs, { noun: 'second garage', edge: i => `second garage wall H${i + 1}` });
        if (garage2.why) { errors.push({ line: garage2.line || go2.line, text: '', why: garage2.why }); garage2 = null; }
        // NOT ON THE FIRST GARAGE: no corner of either inside the other.
        else if (garage && (() => {
          const legsOf = r => r.map((p, i) => ({ from: p, to: r[(i + 1) % r.length] }));
          const over = (a, b) => a.some(p => ringInside(b, p) && !onOutline(legsOf(b), p));
          return over(garage2.ring, garage.ring) || over(garage.ring, garage2.ring);
        })()) {
          errors.push({ line: go2.line, text: '', why: 'the second garage stands on the first one' });
          garage2 = null;
        }
      }
    }
    [[go, 'G'], [go2, 'H']].forEach(([g, letter]) => (g && g.gables ? g.gables : []).forEach(k => {
      if (k < 1 || k > g.legs.length) errors.push({ line: g.gableLine, text: '', why: `there is no wall ${letter}${k} -- the garage has ${g.legs.length}` });
    }));
    const garageOf = o => (o.gNo === 2 ? go2 : go);
    const gName = o => `${o.gNo === 2 ? 'H' : 'G'}${o.gWall}`;
    // EVERY INSIDE WALL: a name of its own, off a wall that is there, and
    // starting on it, not past its end.
    const insideBy = new Map();
    (house.inside || []).forEach(w => {
      const key = `${w.level}:${w.name}`;
      if (w.level === UPPER_FL && house.type === 'bungalow') { errors.push({ line: w.line, text: '', why: 'a BUNGALOW has no 2ND FL' }); return; }
      if (insideBy.has(key)) { errors.push({ line: w.line, text: '', why: `${w.name} is named twice -- on line ${insideBy.get(key).line} too` }); return; }
      insideBy.set(key, w);
    });
    const legLenOf = (w, k) => (k === 1 ? w.legs[0].ft : w.legs[k - 1]?.ft);
    (house.inside || []).forEach(w => {
      if (insideBy.get(`${w.level}:${w.name}`) !== w) return;
      const tw = thickOf(w.wallType);
      if (w.from.gWall && w.level === FOUNDATION) { errors.push({ line: w.line, text: '', why: 'the BASEMENT has no garage walls G1, G2 ... -- start it on a house wall' }); return; }
      if (w.from.gWall) {
        if (!go) { errors.push({ line: w.line, text: '', why: `there is no garage for WALL G${w.from.gWall} -- add a GARAGE OUTLINE` }); return; }
        if (w.from.gWall > go.legs.length) { errors.push({ line: w.line, text: '', why: `there is no wall G${w.from.gWall} -- the garage has ${go.legs.length}` }); return; }
        if (w.level === UPPER_FL && house.garage !== 'attachedRoomOver') { errors.push({ line: w.line, text: '', why: 'there is no 2ND FL over the garage -- say GARAGE ATTACHED ROOM OVER' }); return; }
        const len = go.legs[w.from.gWall - 1].ft;
        if (w.atFt + tw > len + 1e-6) errors.push({ line: w.line, text: '', why: `${w.name} starts past the end of wall G${w.from.gWall}, which is ${ftIn(len)} long` });
        return;
      }
      if (w.from.wall != null) {
        if (w.from.wall < 1 || w.from.wall > wallsAt(w.level)) { errors.push({ line: w.line, text: '', why: `there is no wall ${w.from.wall} -- the outline has ${wallsAt(w.level)}` }); return; }
        const len = rowsAt(w.level)[w.from.wall - 1].ft;
        if (w.atFt + tw > len + 1e-6) errors.push({ line: w.line, text: '', why: `${w.name} starts past the end of wall ${w.from.wall}, which is ${ftIn(len)} long` });
        return;
      }
      const parent = insideBy.get(`${w.level}:${w.from.off}`);
      if (!parent) { errors.push({ line: w.line, text: '', why: `there is no ${w.from.off} on that floor to start ${w.name} off` }); return; }
      if (parent === w) { errors.push({ line: w.line, text: '', why: `${w.name} cannot start off itself` }); return; }
      const len = legLenOf(parent, w.from.leg);
      if (len == null) { errors.push({ line: w.line, text: '', why: `${w.from.off} has no leg ${w.from.leg} -- it has ${parent.legs.length}` }); return; }
      if (w.atFt + tw > len + thickOf(parent.wallType) + 1e-6) errors.push({ line: w.line, text: '', why: `${w.name} starts past the end of ${w.from.off}${w.from.leg > 1 ? `.${w.from.leg}` : ''}, which is ${ftIn(len)} long` });
    });
    // A ring of walls each off the next stands on nothing.
    (house.inside || []).forEach(w => {
      const seen = new Set();
      let cur = w;
      while (cur && cur.from.off != null && !seen.has(cur)) { seen.add(cur); cur = insideBy.get(`${cur.level}:${cur.from.off}`); }
      if (cur && seen.has(cur) && cur === w) errors.push({ line: w.line, text: '', why: `${w.name} goes round in a ring of walls each off the next -- one of them must start on an outside wall` });
    });
    // EVERY OPENING ON A WALL THAT IS THERE, AND INSIDE IT.
    const fits = (list, what) => (list || []).forEach(o => {
      if (o.kind === 'overhead' && !o.gWall && o.level !== FOUNDATION) { errors.push({ line: o.line, text: '', why: 'an OVERHEAD door goes on a garage wall, WALL G1, G2 ... or on a BASEMENT wall' }); return; }
      if (o.level === FOUNDATION && o.gWall) { errors.push({ line: o.line, text: '', why: 'the BASEMENT has no garage walls G1, G2 ... -- name a house wall or a BASEMENT inside wall' }); return; }
      if (o.gWall) {
        const og = garageOf(o);
        if (!og) { errors.push({ line: o.line, text: '', why: `there is no garage for WALL ${gName(o)} -- add a ${o.gNo === 2 ? 'GARAGE 2 OUTLINE' : 'GARAGE OUTLINE'}` }); return; }
        if (o.gWall > og.legs.length) { errors.push({ line: o.line, text: '', why: `there is no wall ${gName(o)} -- the garage has ${og.legs.length}` }); return; }
        if (o.level === UPPER_FL && (o.gNo === 2 || house.garage !== 'attachedRoomOver')) { errors.push({ line: o.line, text: '', why: 'there is no 2ND FL over the garage -- say GARAGE ATTACHED ROOM OVER' }); return; }
        const len = og.legs[o.gWall - 1].ft;
        if (o.atFt - o.widthFt / 2 < -1e-6 || o.atFt + o.widthFt / 2 > len + 1e-6) {
          errors.push({ line: o.line, text: '', why: `that ${what} runs off wall ${gName(o)}, which is ${ftIn(len)} long (AT is to the middle of the ${what})` });
        }
        return;
      }
      if (o.inside) {
        const w = insideBy.get(`${o.level}:${o.inside}`);
        if (!w) { errors.push({ line: o.line, text: '', why: `there is no inside wall ${o.inside} on that floor` }); return; }
        const len = legLenOf(w, o.leg);
        if (len == null) { errors.push({ line: o.line, text: '', why: `${o.inside} has no leg ${o.leg} -- it has ${w.legs.length}` }); return; }
        if (o.atFt - o.widthFt / 2 < -1e-6 || o.atFt + o.widthFt / 2 > len + 1e-6) {
          errors.push({ line: o.line, text: '', why: `that ${what} runs off ${o.inside}${o.leg > 1 ? `.${o.leg}` : ''}, which is ${ftIn(len)} long (AT is to the middle of the ${what})` });
        }
        return;
      }
      if (o.level === UPPER_FL && house.type === 'bungalow') { errors.push({ line: o.line, text: '', why: 'a BUNGALOW has no 2ND FL' }); return; }
      if (o.wall < 1 || o.wall > wallsAt(o.level)) { errors.push({ line: o.line, text: '', why: `there is no wall ${o.wall} -- the outline has ${wallsAt(o.level)}` }); return; }
      const len = rowsAt(o.level)[o.wall - 1].ft;
      if (o.atFt - o.widthFt / 2 < -1e-6 || o.atFt + o.widthFt / 2 > len + 1e-6) {
        errors.push({ line: o.line, text: '', why: `that ${what} runs off wall ${o.wall}, which is ${ftIn(len)} long (AT is to the middle of the ${what})` });
      }
    });
    fits(house.doors, 'door');
    fits(house.windows, 'window');
    // EVERY FIXTURE ON A WALL THAT IS THERE, its middle on it, and on an
    // inside wall the side it stands on said.
    (house.fixtures || []).forEach(f => {
      if (f.level === UPPER_FL && house.type === 'bungalow') { errors.push({ line: f.line, text: '', why: 'a BUNGALOW has no 2ND FL' }); return; }
      let len, name;
      if (f.gWall) {
        if (!go || f.gWall > go.legs.length) { errors.push({ line: f.line, text: '', why: `there is no wall G${f.gWall}` }); return; }
        len = go.legs[f.gWall - 1].ft; name = `G${f.gWall}`;
      } else if (f.inside) {
        const w = insideBy.get(`${f.level}:${f.inside}`);
        if (!w) { errors.push({ line: f.line, text: '', why: `there is no inside wall ${f.inside} on that floor` }); return; }
        len = legLenOf(w, f.leg); name = `${f.inside}${f.leg > 1 ? `.${f.leg}` : ''}`;
        if (len == null) { errors.push({ line: f.line, text: '', why: `${f.inside} has no leg ${f.leg} -- it has ${w.legs.length}` }); return; }
        if (!f.facing) { errors.push({ line: f.line, text: '', why: `say which side of ${name} it stands on, like FACING E` }); return; }
        const d = unitOf(T().parseDirection(w.legs[f.leg - 1].dir).deg);
        const fc = T().parseDirection(f.facing);
        const u = fc && fc.kind !== 'turn' ? unitOf(fc.deg) : null;
        if (!u || Math.abs(cross2(d, u)) < 0.5) { errors.push({ line: f.line, text: '', why: `${name} runs ${w.legs[f.leg - 1].dir} -- FACING must be across it, to one side` }); return; }
      } else {
        if (f.wall < 1 || f.wall > wallsAt(f.level)) { errors.push({ line: f.line, text: '', why: `there is no wall ${f.wall} -- the outline has ${wallsAt(f.level)}` }); return; }
        len = rowsAt(f.level)[f.wall - 1].ft; name = String(f.wall);
      }
      if (f.atFt > len + 1e-6) errors.push({ line: f.line, text: '', why: `its middle is past the end of wall ${name}, which is ${ftIn(len)} long (AT is to the middle of the piece)` });
    });
    // EVERY BASEMENT GARAGE on a wall that is there, inside its length.
    const bgBy = new Map();
    (house.basementGarages || []).forEach(g => {
      if (bgBy.has(g.name)) { errors.push({ line: g.line, text: '', why: `${g.name} is named twice -- on line ${bgBy.get(g.name).line} too` }); return; }
      bgBy.set(g.name, g);
      if (g.wall < 1 || g.wall > walls) { errors.push({ line: g.line, text: '', why: `there is no wall ${g.wall} -- the outline has ${walls}` }); return; }
      const len = house.outline[g.wall - 1].ft;
      if (g.atFt + g.wideFt > len + 1e-6) errors.push({ line: g.line, text: '', why: `it runs off wall ${g.wall}, which is ${ftIn(len)} long (AT is to the near side, then WIDE along the wall)` });
    });
    if (house.garageBasement && !(house.basementGarages || []).length) {
      errors.push({ line: house.garageBasement, text: '', why: 'GARAGE BASEMENT needs its bays in a BASEMENT GARAGE section, like BG1 ON WALL 1 AT 0\'-0" WIDE 20\'-0" DEEP 24\'-0"' });
    }
    // EVERY STAIR: a name of its own on its floor, its top inside the house.
    const stairBy = new Map();
    (house.stairs || []).forEach(st => {
      if (st.level === UPPER_FL && house.type !== 'twoStorey') { errors.push({ line: st.line, text: '', why: 'a BUNGALOW has no 2ND FL' }); return; }
      const key = `${st.level}:${st.name}`;
      if (stairBy.has(key)) { errors.push({ line: st.line, text: '', why: `${st.name} is named twice -- on line ${stairBy.get(key).line} too` }); return; }
      stairBy.set(key, st);
      if (st.wall < 1 || st.wall > wallsAt(st.level)) { errors.push({ line: st.line, text: '', why: `there is no wall ${st.wall} -- the outline has ${wallsAt(st.level)}` }); return; }
      const len = rowsAt(st.level)[st.wall - 1].ft;
      if (st.atFt > len + 1e-6) { errors.push({ line: st.line, text: '', why: `its top is past the end of wall ${st.wall}, which is ${ftIn(len)} long` }); return; }
      const sw = walkAt(st.level);
      if (sw && sw.gapFt <= 1 / 12) {
        const p = stairTopAt(sw.legs, st);
        if (!ringInside(sw.points, p)) errors.push({ line: st.line, text: '', why: `its top is outside the house -- IN is measured from wall ${st.wall}'s outside face into the house` });
      }
    });
    // EVERY FLOOR BEAM: a 2nd floor over it, a name of its own, its middle
    // inside the house.
    const beamBy = new Map();
    (house.floorBeams || []).forEach(b => {
      if (house.type !== 'twoStorey') { errors.push({ line: b.line, text: '', why: 'a MAIN FL beam holds up the 2nd floor -- a BUNGALOW has none' }); return; }
      if (beamBy.has(b.name)) { errors.push({ line: b.line, text: '', why: `${b.name} is named twice -- on line ${beamBy.get(b.name).line} too` }); return; }
      beamBy.set(b.name, b);
      if (b.wall < 1 || b.wall > wallsAt(b.level)) { errors.push({ line: b.line, text: '', why: `there is no wall ${b.wall} -- the outline has ${wallsAt(b.level)}` }); return; }
      const len = rowsAt(b.level)[b.wall - 1].ft;
      if (b.atFt > len + 1e-6) { errors.push({ line: b.line, text: '', why: `it starts past the end of wall ${b.wall}, which is ${ftIn(len)} long` }); return; }
      const bw = walkAt(b.level);
      if (bw && bw.gapFt <= 1 / 12) {
        const { start, end } = beamEnds(bw.legs, b);
        const mid = { x: (start.x + end.x) / 2, z: (start.z + end.z) / 2 };
        if (!ringInside(bw.points, mid)) errors.push({ line: b.line, text: '', why: `it runs outside the house -- IN is from wall ${b.wall}'s outside face into the house, then it runs ${b.dir}` });
      }
    });
    // THE DECKS, each off a house wall.
    const decks = checkDecks(house, deckSays, walkAt, errors);
    // EVERY PORCH ROOF over a deck that is there, on one of its edges, and
    // a house wall behind it to die into.
    const porches = [];
    (house.roof.porchRoofs || []).forEach(o => {
      const d = (house.decks || []).find(x => x.name === o.deck);
      if (!d) { errors.push({ line: o.line, text: '', why: `there is no deck ${o.deck} -- place it in DECKS` }); return; }
      if (d.level !== MAIN_FL) { errors.push({ line: o.line, text: '', why: 'a porch roof is over a MAIN FL deck for now' }); return; }
      const len = d.legs[o.edge - 1]?.ft;
      if (len == null) { errors.push({ line: o.line, text: '', why: `${o.deck} has no edge ${o.edge} -- it has ${d.legs.length}` }); return; }
      if (o.toFt != null && o.toFt > len + 1e-6) { errors.push({ line: o.line, text: '', why: `TO is past the end of ${o.deck}.${o.edge}, which is ${ftIn(len)} long` }); return; }
      const hung = (decks || []).find(x => x.deck === d);
      if (!hung) return;
      const against = house.type === 'twoStorey' && upper ? upper.points : walk?.points;
      const ring = against ? porchRing(hung.legs, o.edge, o.fromFt, o.toFt, hung.ring, against) : null;
      if (!ring) { errors.push({ line: o.line, text: '', why: `no house wall behind ${o.deck}.${o.edge} for the roof to die into -- name the deck edge farthest from the house, square to it` }); return; }
      porches.push({ spec: o, ring, deckLegs: hung.legs, against });
    });
    // A 2ND FL HEIGHT TO CHECK needs a 2nd floor.
    (house.roofCheck || []).forEach(c => {
      if (c.what === 'upperFloor' && house.type !== 'twoStorey') errors.push({ line: c.line, text: '', why: 'a BUNGALOW has no 2nd floor to check' });
    });
    // EVERY CANOPY on a wall that is there, wholly outside the house, over
    // the doors under it.
    const canopies = [];
    (house.roof.canopies || []).forEach(o => {
      if (o.level === UPPER_FL && house.type !== 'twoStorey') { errors.push({ line: o.line, text: '', why: 'a BUNGALOW has no 2nd floor to hang it on' }); return; }
      if (!(o.wall >= 1 && o.wall <= wallsAt(o.level))) { errors.push({ line: o.line, text: '', why: `there is no wall ${o.wall} -- the outline has ${wallsAt(o.level)}` }); return; }
      const w = walkAt(o.level);
      if (!w || !w.legs || !w.legs[o.wall - 1]) return;
      const ring = canopyRing(w.legs[o.wall - 1], o.atFt, o.wideFt, o.deepFt, w.points);
      if (!ring) { errors.push({ line: o.line, text: '', why: `it runs into the house -- WIDE ${ftIn(o.wideFt)} centred AT ${ftIn(o.atFt)} must stay off the other walls, and DEEP goes out from wall ${o.wall}` }); return; }
      // UNDER IT: the doors on that wall whose width it covers. Its low edge
      // clears the tallest of them by 6" unless HEIGHT says.
      const under = (house.doors || []).filter(d => d.level === o.level && d.wall === o.wall && !d.gWall && !d.inside
        && Math.abs(d.atFt - o.atFt) < (d.widthFt + o.wideFt) / 2);
      const head = Math.max(0, ...under.map(d => d.heightFt || 0));
      const heightFt = o.heightFt != null ? o.heightFt : Math.max(8, head + 0.5);
      if (head > heightFt + 1e-6) { errors.push({ line: o.line, text: '', why: `a ${ftIn(head)} door stands under it -- HEIGHT ${ftIn(heightFt)} is lower than its head` }); return; }
      canopies.push({ spec: { ...o, heightFt }, ring, against: w.points });
    });
    // AND NO TWO ON TOP OF EACH OTHER.
    const all = [...(house.doors || []), ...(house.windows || [])];
    all.forEach((a, i) => all.slice(i + 1).forEach(b => {
      if (a.level !== b.level || a.wall !== b.wall || a.gWall !== b.gWall || (a.gNo || 1) !== (b.gNo || 1) || a.inside !== b.inside || (a.leg || 1) !== (b.leg || 1)) return;
      if (Math.abs(a.atFt - b.atFt) < (a.widthFt + b.widthFt) / 2 - 1e-6) {
        errors.push({ line: b.line, text: '', why: `this one overlaps the one on line ${a.line}` });
      }
    }));
    errors.sort((a, b) => a.line - b.line);
    return errors.length ? { ok: false, errors, house } : { ok: true, errors: [], house, walk, garage, garage2, decks, upper, porches, canopies };
  };

  // ── INSIDE WALLS (jb, 4-5 Dec 2026) ────────────────────────────────────
  //
  // "mark the walls like how the dims are measure so where they touch the
  // ouside walls first and then go around in a clockwise direction and
  // number each wall.. and then each wall will need a length for cuts and
  // then next walls will be the int. only (not touching ext) walls and will
  // need a different method to explain".
  //
  // SO TWO KINDS OF ROW. An A wall starts on an outside wall: WALL n AT d,
  // d from that wall's start corner to the NEAR FACE of the inside wall (jb,
  // 5 Dec: the face first reached measuring from the start corner). A B
  // wall starts off a wall already named: OFF A3 AT d, d along A3 from its
  // start (the outside wall's face, for an A) to B's near face; OFF A3.2 is
  // A3's second leg. Then each leg as a compass direction and a length --
  // the first from the face it starts at, the rest corner to corner on the
  // wall's middle line -- with THEN between legs, as the OUTLINE walks.
  const INSIDE_SECTIONS = ['INSIDE WALLS', 'FREE WALLS'];
  const WT = () => window.DraftWallTypes;
  const INSIDE_TYPE = 'stud_2x4';
  const thickOf = wallType => {
    const W = WT();
    if (W && W.wallThicknessFt) return W.wallThicknessFt({ wallType });
    return (/2x6/i.test(String(wallType)) ? 5.5 : 3.5) / 12;
  };
  const typeWord = id => {
    if (!id || id === INSIDE_TYPE) return '';
    const m = /^stud_(2x\d+)$/i.exec(String(id));
    return m ? m[1].toUpperCase() : `TYPE ${id}`;
  };
  const unitOf = deg => { const r = deg * Math.PI / 180; return { x: Math.cos(r), z: -Math.sin(r) }; };
  const degOf = (dx, dz) => (((Math.atan2(-dz, dx) * 180 / Math.PI) % 360) + 360) % 360;
  // A wall drawn a hair off square (under SNAP_DEG) is written square: the
  // text says W, not N 89.83 W, for a wall a sixteenth out over its length.
  const SNAP_DEG = 0.6;
  const dirWord = (dx, dz) => {
    const deg = degOf(dx, dz);
    const near = Math.round(deg / 45) * 45;
    return T().directionText(Math.abs(deg - near) < SNAP_DEG ? near % 360 : Math.round(deg * 1000) / 1000);
  };
  const ringInside = (ring, p) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  // The unit along an outline wall and the unit into the house from it.
  const legFrame = (legs, i) => {
    const leg = legs[i];
    const len = Math.hypot(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
    const u = { x: (leg.to.x - leg.from.x) / len, z: (leg.to.z - leg.from.z) / len };
    let n = { x: -u.z, z: u.x };
    const ring = legs.map(l => l.from);
    const mid = { x: (leg.from.x + leg.to.x) / 2 + n.x * 0.01, z: (leg.from.z + leg.to.z) / 2 + n.z * 0.01 };
    if (!ringInside(ring, mid)) n = { x: -n.x, z: -n.z };
    return { from: leg.from, u, n, len };
  };
  // A STAIR'S TOP: WALL n AT d IN e -- along the wall from its start
  // corner, then in from its outside face.
  const stairTopAt = (legs, st) => {
    const f = legFrame(legs, st.wall - 1);
    return { x: f.from.x + f.u.x * st.atFt + f.n.x * st.inFt, z: f.from.z + f.u.z * st.atFt + f.n.z * st.inFt };
  };
  const cross2 = (a, b) => a.x * b.z - a.z * b.x;
  // A FLOOR BEAM'S TWO ENDS: off its wall as a stair's top is, then its
  // compass way and length (N is up the plan, -z).
  const BEAM_DIRS = Object.freeze({ N: { x: 0, z: -1 }, S: { x: 0, z: 1 }, E: { x: 1, z: 0 }, W: { x: -1, z: 0 } });
  const beamEnds = (legs, b) => {
    const start = stairTopAt(legs, b);
    const d = BEAM_DIRS[b.dir];
    return { start, end: { x: start.x + d.x * b.lenFt, z: start.z + d.z * b.lenFt }, d };
  };
  const dot2 = (a, b) => a.x * b.x + a.z * b.z;
  // WHERE EACH INSIDE WALL STANDS: its middle line, start (on the face it
  // starts from) to end, in plan feet. extThickFt(wallNo, level) is the
  // outside wall's thickness. Walls in the order they are named; a row that
  // cannot stand is left out and named in `missed`.
  const insideLines = (house, mainLegs, extThickFt, gLegs = null, upLegs = null) => {
    const placed = new Map();
    const missed = [];
    const rows = house.inside || [];
    let progress = true;
    const todo = rows.slice();
    while (todo.length && progress) {
      progress = false;
      for (let i = 0; i < todo.length; i += 1) {
        const row = todo[i];
        const tw = thickOf(row.wallType);
        const d = unitOf(T().parseDirection(row.legs[0].dir).deg);
        let start = null;
        if (row.from.wall != null || row.from.gWall) {
          const legs = row.level === UPPER_FL && upLegs ? upLegs : mainLegs;
          const g = row.from.gWall;
          if (g && !(gLegs && gLegs[g - 1])) { missed.push(row); todo.splice(i, 1); i -= 1; continue; }
          const f = g ? legFrame(gLegs, g - 1) : legFrame(legs, row.from.wall - 1);
          const s = Math.abs(cross2(f.u, d));
          if (s < 1e-6 || dot2(d, f.n) <= 0) { missed.push(row); todo.splice(i, 1); i -= 1; continue; }
          const tc = row.atFt + (tw / 2) / s;
          const t = extThickFt(g ? `G${g}` : row.from.wall, row.level);
          start = { x: f.from.x + f.u.x * tc + f.n.x * t, z: f.from.z + f.u.z * tc + f.n.z * t };
        } else {
          const parent = placed.get(`${row.level}:${row.from.off}`);
          if (!parent) continue;
          const k = row.from.leg || 1;
          if (k > parent.pts.length - 1) { missed.push(row); todo.splice(i, 1); i -= 1; continue; }
          const a = parent.pts[k - 1], b = parent.pts[k];
          const len = Math.hypot(b.x - a.x, b.z - a.z);
          const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
          const n = { x: -u.z, z: u.x };
          const s = Math.abs(cross2(u, d));
          if (s < 1e-6) { missed.push(row); todo.splice(i, 1); i -= 1; continue; }
          const side = dot2(d, n) > 0 ? 1 : -1;
          const tc = row.atFt + (tw / 2) / s;
          const tp = thickOf(parent.wallType);
          start = { x: a.x + u.x * tc + n.x * side * tp / 2, z: a.z + u.z * tc + n.z * side * tp / 2 };
        }
        const pts = [start];
        row.legs.forEach(leg => {
          const v = unitOf(T().parseDirection(leg.dir).deg);
          const p = pts[pts.length - 1];
          pts.push({ x: Math.round((p.x + v.x * leg.ft) * 1e6) / 1e6, z: Math.round((p.z + v.z * leg.ft) * 1e6) / 1e6 });
        });
        pts[0] = { x: Math.round(start.x * 1e6) / 1e6, z: Math.round(start.z * 1e6) / 1e6 };
        placed.set(`${row.level}:${row.name}`, { row, pts, wallType: row.wallType, level: row.level });
        todo.splice(i, 1);
        i -= 1;
        progress = true;
      }
    }
    todo.forEach(r => missed.push(r));
    return { placed, missed };
  };

  // ── INSIDE WALLS, READ OFF A DRAWING ───────────────────────────────────
  // The drawn walls joined into runs: through a corner where two walls of
  // one type meet, and straight on through a T. Each run is then hung on
  // what it starts from -- an outside wall first, else a run already named.
  const wallOrder = w => (typeof w === 'string' ? 1000 + Number(w.slice(1)) : w);
  // gLegs, when there is a garage: its walls G1, G2 ... are outside walls
  // too (the room over it on 2ND FL), named after the house's own.
  const insideRunsOf = (walls, legs, level, extThickFt, gLegs = null) => {
    const W = WT();
    const tOf = w => (W && W.wallThicknessFt ? W.wallThicknessFt(w) : thickOf(w.wallType));
    const shiftOf = w => (W && W.wallLineShiftFt ? W.wallLineShiftFt(w) : 0);
    const segs = walls.map(w => {
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, len = Math.hypot(dx, dz);
      if (!(len > 1e-6)) return null;
      const n = { x: -dz / len, z: dx / len };
      const t = tOf(w);
      const ref = w.refLine || 'center';
      const off = (ref === 'left' ? t / 2 : ref === 'right' ? -t / 2 : 0) + shiftOf(w);
      // Joined by the drawn line's ends (where the drafter's walls meet),
      // measured on the middle line.
      return {
        w, t, type: w.wallType || INSIDE_TYPE,
        a: { x: w.start.x, z: w.start.z },
        b: { x: w.end.x, z: w.end.z },
        ca: { x: w.start.x + n.x * off, z: w.start.z + n.z * off },
        cb: { x: w.end.x + n.x * off, z: w.end.z + n.z * off },
      };
    }).filter(Boolean);
    // Corners within a hair are one node.
    const nodes = [];
    const nodeOf = p => {
      let i = nodes.findIndex(q => Math.hypot(q.x - p.x, q.z - p.z) < 0.02);
      if (i < 0) { nodes.push({ x: p.x, z: p.z, segs: [] }); i = nodes.length - 1; }
      return i;
    };
    segs.forEach((s, i) => { s.na = nodeOf(s.a); s.nb = nodeOf(s.b); nodes[s.na].segs.push(i); nodes[s.nb].segs.push(i); });
    const other = (s, ni) => (s.na === ni ? s.nb : s.na);
    const away = (s, ni) => {
      const p = nodes[ni], q = nodes[other(s, ni)];
      const l = Math.hypot(q.x - p.x, q.z - p.z);
      return { x: (q.x - p.x) / l, z: (q.z - p.z) / l };
    };
    // Where a run arriving at a node along seg i goes on, if it does.
    const onFrom = (i, ni) => {
      const s = segs[i];
      const at = nodes[ni].segs.filter(j => j !== i && segs[j].type === s.type);
      if (nodes[ni].segs.length === 2 && at.length === 1) return at[0];
      const inDir = away(s, ni);
      const straight = at.filter(j => dot2(away(segs[j], ni), inDir) < -0.999);
      return straight.length === 1 ? straight[0] : null;
    };
    const used = new Set();
    const runs = [];
    segs.forEach((s, i) => {
      if (used.has(i)) return;
      // Back to the run's start, then forward to its end.
      let cur = i, ni = s.na;
      for (let guard = 0; guard < segs.length; guard += 1) {
        const j = onFrom(cur, ni);
        if (j == null || j === i || used.has(j)) break;
        cur = j; ni = other(segs[j], ni);
      }
      const first = cur, firstNode = ni;
      const chain = [first];
      const starts = [firstNode];
      used.add(first);
      let node = other(segs[first], firstNode);
      let loop = false;
      for (let guard = 0; guard < segs.length; guard += 1) {
        const j = onFrom(chain[chain.length - 1], node);
        if (j == null) break;
        if (j === first) { loop = true; break; }
        if (used.has(j) && !chain.includes(j)) break;
        chain.push(j); used.add(j); starts.push(node);
        node = other(segs[j], node);
      }
      // The middle lines, end to end: each corner where one meets the next.
      const mid = chain.map((j, k) => {
        const sg = segs[j];
        return sg.na === starts[k] ? { p: sg.ca, q: sg.cb } : { p: sg.cb, q: sg.ca };
      });
      const pts = [mid[0].p];
      for (let k = 1; k < mid.length; k += 1) {
        const A = mid[k - 1], B = mid[k];
        const r = { x: A.q.x - A.p.x, z: A.q.z - A.p.z }, q = { x: B.q.x - B.p.x, z: B.q.z - B.p.z };
        const den = cross2(r, q);
        if (Math.abs(den) < 1e-9) { pts.push(A.q); continue; }
        const tt = cross2({ x: B.p.x - A.p.x, z: B.p.z - A.p.z }, q) / den;
        pts.push({ x: A.p.x + r.x * tt, z: A.p.z + r.z * tt });
      }
      pts.push(mid[mid.length - 1].q);
      // Corners on a straight run are not corners.
      const clean = [pts[0]];
      for (let k = 1; k < pts.length - 1; k += 1) {
        const a = clean[clean.length - 1], b = pts[k], c = pts[k + 1];
        const u = { x: b.x - a.x, z: b.z - a.z }, v = { x: c.x - b.x, z: c.z - b.z };
        if (Math.abs(cross2(u, v)) / (Math.hypot(u.x, u.z) * Math.hypot(v.x, v.z)) < Math.sin(SNAP_DEG * Math.PI / 180) && dot2(u, v) > 0) continue;
        clean.push(b);
      }
      clean.push(pts[pts.length - 1]);
      runs.push({ segs: chain.map(k => segs[k].w), pts: clean.map(p => ({ x: p.x, z: p.z })), loop, type: s.type, t: segs[first].t });
    });
    // WHAT A RUN'S END STARTS FROM. d is the run's way in from that end.
    const outsides = [
      ...legs.map((_, i) => ({ f: legFrame(legs, i), wall: i + 1, t: extThickFt(i + 1, level) })),
      ...(gLegs || []).map((_, i) => ({ f: legFrame(gLegs, i), wall: `G${i + 1}`, t: extThickFt(`G${i + 1}`, level) })),
    ];
    const fromOutside = (p, d) => {
      let best = null;
      outsides.forEach(({ f, wall, t }) => {
        const s = Math.abs(cross2(f.u, d));
        if (s < 0.05 || dot2(d, f.n) <= 0) return;
        const into = dot2({ x: p.x - f.from.x, z: p.z - f.from.z }, f.n);
        if (into < -0.05 || into > t + 0.1) return;
        // The middle line crossed with the inside face.
        const back = (into - t) / dot2(d, f.n);
        const face = { x: p.x - d.x * back, z: p.z - d.z * back };
        const along = dot2({ x: face.x - f.from.x, z: face.z - f.from.z }, f.u);
        if (along < -0.05 || along > f.len + 0.05) return;
        if (!best || Math.abs(into - t) < best.gap) best = { wall, f, face, s, gap: Math.abs(into - t) };
      });
      return best;
    };
    const fromRun = (p, d, named) => {
      let best = null;
      named.forEach(pr => pr.pts.slice(1).forEach((b, k) => {
        const a = pr.pts[k];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
        const n = { x: -u.z, z: u.x };
        const s = Math.abs(cross2(u, d));
        if (s < 0.05) return;
        const side = dot2(d, n) > 0 ? 1 : -1;
        const off = dot2({ x: p.x - a.x, z: p.z - a.z }, n) * side;
        if (off > pr.t / 2 + 0.1 || off < -pr.t / 2 - 0.1) return;
        const back = (off - pr.t / 2) / Math.abs(dot2(d, n));
        const face = { x: p.x - d.x * back, z: p.z - d.z * back };
        // Round the end of the wall too, as far as that wall is thick: a
        // wall carried on past the one it crosses starts off its far face.
        const along = dot2({ x: face.x - a.x, z: face.z - a.z }, u);
        if (along < -pr.t - 0.1 || along > len + pr.t + 0.1) return;
        const gap = Math.abs(off);
        if (!best || gap < best.gap) best = { run: pr, leg: k + 1, along, face, s, gap };
      }));
      return best;
    };
    const ends = run => {
      const p0 = run.pts[0], p1 = run.pts[1];
      const q0 = run.pts[run.pts.length - 1], q1 = run.pts[run.pts.length - 2];
      const l0 = Math.hypot(p1.x - p0.x, p1.z - p0.z), l1 = Math.hypot(q1.x - q0.x, q1.z - q0.z);
      return [
        { p: p0, d: { x: (p1.x - p0.x) / l0, z: (p1.z - p0.z) / l0 }, flip: false },
        { p: q0, d: { x: (q1.x - q0.x) / l1, z: (q1.z - q0.z) / l1 }, flip: true },
      ];
    };
    const legsOf = pts => pts.slice(1).map((b, k) => ({
      dir: dirWord(b.x - pts[k].x, b.z - pts[k].z), ft: Math.hypot(b.x - pts[k].x, b.z - pts[k].z),
    }));
    const named = [];
    const open = runs.filter(r => !r.loop && r.pts.length >= 2);
    // A WALLS: those that start on an outside wall, clockwise.
    const aRuns = [];
    open.forEach(run => {
      const hits = ends(run).map(e => ({ e, hit: fromOutside(e.p, e.d) })).filter(x => x.hit);
      if (!hits.length) return;
      const tw = run.t;
      hits.forEach(x => {
        const { f } = x.hit;
        x.at = dot2({ x: x.hit.face.x - f.from.x, z: x.hit.face.z - f.from.z }, f.u) - (tw / 2) / x.hit.s;
      });
      hits.sort((a, b) => wallOrder(a.hit.wall) - wallOrder(b.hit.wall) || a.at - b.at);
      const h = hits[0];
      const pts = h.e.flip ? run.pts.slice().reverse() : run.pts.slice();
      pts[0] = h.hit.face;
      const g = typeof h.hit.wall === 'string';
      aRuns.push({ run, pts, from: g ? { wall: null, gWall: Number(h.hit.wall.slice(1)) } : { wall: h.hit.wall }, atFt: h.at, key: wallOrder(h.hit.wall) });
    });
    aRuns.sort((a, b) => a.key - b.key || a.atFt - b.atFt);
    aRuns.forEach(a => named.push({ ...a, t: a.run.t, kind: 'A' }));
    // B WALLS: off a run already named, round and round until none is left
    // that can be hung.
    let rest = open.filter(r => !aRuns.some(a => a.run === r));
    let more = true;
    while (rest.length && more) {
      more = false;
      const found = [];
      rest.forEach(run => {
        const hits = ends(run).map(e => ({ e, hit: fromRun(e.p, e.d, named) })).filter(x => x.hit);
        if (!hits.length) return;
        hits.sort((a, b) => named.indexOf(a.hit.run) - named.indexOf(b.hit.run) || a.hit.along - b.hit.along);
        const h = hits[0];
        const pts = h.e.flip ? run.pts.slice().reverse() : run.pts.slice();
        pts[0] = h.hit.face;
        found.push({ run, pts, parent: h.hit.run, leg: h.hit.leg, atFt: h.hit.along - (run.t / 2) / h.hit.s, t: run.t, kind: 'B' });
      });
      if (found.length) {
        more = true;
        found.sort((a, b) => named.indexOf(a.parent) - named.indexOf(b.parent) || a.leg - b.leg || a.atFt - b.atFt);
        found.forEach(f => named.push(f));
        rest = rest.filter(r => !found.some(f => f.run === r));
      }
    }
    const left = runs.filter(r => !named.some(n => n.run === r)).reduce((s, r) => s + r.segs.length, 0);
    let na = 0, nb = 0;
    named.forEach(n => { n.legs = legsOf(n.pts); n.wallType = n.run.type; n.name = n.kind === 'A' ? `A${na += 1}` : `B${nb += 1}`; });
    return { named, left, unnamed: runs.filter(r => !named.some(n => n.run === r)) };
  };

  // ── WRITING ────────────────────────────────────────────────────────────
  const pad = (s, n) => (s.length >= n ? `${s} ` : s + ' '.repeat(n - s.length));
  const write = house => {
    const out = [HEAD];
    out.push(`${pad('NAME', 10)}${house.name || 'NEW HOUSE'}`);
    out.push(`${pad('TYPE', 10)}${TYPES[house.type] || 'BUNGALOW'}`);
    out.push(`${pad('GARAGE', 10)}${GARAGES[house.garage] || 'NONE'}`);
    out.push(`${pad('FRONT', 10)}${house.front || 'E'}   (the way the front faces; N is up on the plan)`);
    if (house.beams === 'x' || house.beams === 'z') out.push(`${pad('BEAMS', 10)}${house.beams === 'z' ? 'N-S' : 'E-W'} (the way the floor beams run on the plan)`);
    out.push('');
    out.push('OUTLINE  (outside face of the walls, clockwise from the front right corner)');
    house.outline.forEach((row, i) => out.push(`${pad(String(i + 1), 4)}${pad(row.dir, 10)}${ftIn(row.ft)}`));
    const uo = house.upper;
    if (uo && uo.onWall != null) {
      out.push('', '2ND FL OUTLINE  (outside face; START is along a main floor wall from its start corner, then OUT past its outside face; on 2ND FL lines WALL n is this outline\'s wall n)');
      out.push(`START  WALL ${uo.onWall}  AT ${ftIn(uo.atFt)}${uo.outFt ? `  ${uo.outFt < 0 ? 'IN' : 'OUT'} ${ftIn(Math.abs(uo.outFt))}` : ''}`);
      uo.legs.forEach((row, i) => out.push(`${pad(String(i + 1), 4)}${pad(row.dir, 10)}${ftIn(row.ft)}`));
    }
    const h = house.heights || {};
    const lines = [];
    if (h.mainWallFt != null) lines.push(['MAIN FL WALLS', ftIn(h.mainWallFt)]);
    if (h.mainJoistIn != null) lines.push(['MAIN FL JOISTS', inch(h.mainJoistIn)]);
    if (h.upperWallFt != null) lines.push(['2ND FL WALLS', ftIn(h.upperWallFt)]);
    if (h.upperJoistIn != null) lines.push(['2ND FL JOISTS', inch(h.upperJoistIn)]);
    if (h.fdnWallFt != null) lines.push(['FOUNDATION WALLS', ftIn(h.fdnWallFt)]);
    if (h.slabIn != null) lines.push(['SLAB', inch(h.slabIn)]);
    if (h.footingWidthIn != null) lines.push(['FOOTING WIDTH', inch(h.footingWidthIn)]);
    if (h.footingDepthIn != null) lines.push(['FOOTING DEPTH', inch(h.footingDepthIn)]);
    if (lines.length) {
      out.push('', 'HEIGHTS');
      lines.forEach(([k, v]) => out.push(`${pad(k, 19)}${v}`));
    }
    if (house.ground?.atSlab) out.push('', 'GROUND', 'ALL WALLS  DOWN TO SLAB');
    const r = house.roof || {};
    out.push('', 'ROOF');
    if (r.pitch != null) out.push(`${pad('PITCH', 15)}${Math.round(r.pitch * 100) / 100}/12`);
    if (r.overhangFt != null) out.push(`${pad('OVERHANG', 15)}${ftIn(r.overhangFt)}`);
    if (r.sideOverhangFt != null) out.push(`${pad('SIDE OVERHANG', 15)}${ftIn(r.sideOverhangFt)}`);
    if (r.heelIn != null) out.push(`${pad('RAISE HEEL', 15)}${inch(r.heelIn)}`);
    if (Array.isArray(r.gables)) out.push(r.gables.length ? `${pad('GABLE ON', 15)}${r.gables.join(' ')}` : 'HIP ALL');
    // THE WALLS WHOSE EAVE IS NOT THE ROOF'S OWN, grouped by number.
    const byValue = (list, fmt, word) => {
      const groups = new Map();
      (list || []).forEach(o => { const k = fmt(o.value); groups.set(k, [...(groups.get(k) || []), o.wall]); });
      [...groups.entries()].map(([k, ws]) => [k, ws.sort((a, b) => a - b)]).sort((a, b) => a[1][0] - b[1][0])
        .forEach(([k, ws]) => out.push(`${pad(word, 15)}${k}  ON ${ws.join(' ')}`));
    };
    if ((r.wallOverhangFt || []).length || (r.wallHeelIn || []).length) out.push('(the walls named after ON have their own)');
    byValue(r.wallOverhangFt, ftIn, 'OVERHANG');
    byValue(r.wallHeelIn, inch, 'RAISE HEEL');
    (r.lowRoofs || []).forEach(o => out.push(`LOW ROOF ON WALL ${o.wall}  ${o.kind === 'shed' ? 'SHED' : 'HIP'}`
      + `${o.wallFt != null ? `  WALLS ${ftIn(o.wallFt)}` : ''}${o.pitch != null ? `  PITCH ${Math.round(o.pitch * 100) / 100}/12` : ''}`));
    const p12 = v => `${Math.round(v * 100) / 100}/12`;
    (r.porchRoofs || []).forEach(o => out.push(`PORCH ROOF ON ${o.deck}.${o.edge}  ${(o.kind || 'shed').toUpperCase()}`
      + `${o.pitch != null ? `  PITCH ${p12(o.pitch)}` : ''}${o.overhangFt != null ? `  OVERHANG ${ftIn(o.overhangFt)}` : ''}`
      + `${o.fromFt != null && o.toFt != null ? `  FROM ${ftIn(o.fromFt)} TO ${ftIn(o.toFt)}` : ''}`));
    (r.canopies || []).forEach(o => out.push(`${o.level === FOUNDATION ? 'BASEMENT ' : o.level === UPPER_FL ? '2ND FL ' : ''}CANOPY ON WALL ${o.wall}  AT ${ftIn(o.atFt)}  WIDE ${ftIn(o.wideFt)}  DEEP ${ftIn(o.deepFt)}`
      + `${o.heightFt != null ? `  HEIGHT ${ftIn(o.heightFt)}` : ''}${o.pitch != null ? `  PITCH ${p12(o.pitch)}` : ''}`
      + `${o.kind && o.kind !== 'shed' ? `  ${o.kind.toUpperCase()}` : ''}${o.overhangFt != null ? `  OVERHANG ${ftIn(o.overhangFt)}` : ''}`));
    if ((house.roofCheck || []).length) {
      out.push('', 'ROOF CHECK  (heights off the elevations, over MAIN FL 0\'-0" unless OVER BASEMENT; the build says any more than 2" off)');
      const word = { ridge: 'RIDGE', plate: 'PLATE', upperFloor: '2ND FL', mainFloor: 'MAIN FL' };
      house.roofCheck.forEach(c => out.push(`${pad(word[c.what], 10)}${ftIn(c.ft)}${c.overBasement ? '  OVER BASEMENT' : ''}`));
    }
    const go = house.garageOutline;
    if (go && house.garage !== 'none') {
      out.push('', 'GARAGE OUTLINE  (outside face; starts on a house wall, AT from that wall\'s start corner, then its own walls G1, G2 ... clockwise until it is back on the house)');
      out.push(`ON WALL ${go.onWall}  AT ${ftIn(go.atFt)}`);
      go.legs.forEach((row, i) => out.push(`${pad(`G${i + 1}`, 4)}${pad(row.dir, 10)}${ftIn(row.ft)}`));
      if (go.wallFt != null) out.push(`${pad('WALL HEIGHT', 15)}${ftIn(go.wallFt)}`);
      if (go.pitch != null) out.push(`${pad('PITCH', 15)}${Math.round(go.pitch * 100) / 100}/12`);
      if (go.roomFt != null && house.garage === 'attachedRoomOver') out.push(`${pad('ROOM OVER', 15)}${ftIn(go.roomFt)}  (how deep the room over the garage is, from the house wall)`);
      if (go.overhangFt != null) out.push(`${pad('OVERHANG', 15)}${ftIn(go.overhangFt)}`);
      if (Array.isArray(go.gables) && go.gables.length) out.push(`${pad('GABLE ON', 15)}${go.gables.map(k => `G${k}`).join(' ')}`);
      const g2 = house.garage2Outline;
      if (g2) {
        out.push('', 'GARAGE 2 OUTLINE  (a second garage, its walls H1, H2 ...; read like the GARAGE OUTLINE)');
        out.push(`ON WALL ${g2.onWall}  AT ${ftIn(g2.atFt)}`);
        g2.legs.forEach((row, i) => out.push(`${pad(`H${i + 1}`, 4)}${pad(row.dir, 10)}${ftIn(row.ft)}`));
        if (g2.pitch != null) out.push(`${pad('PITCH', 15)}${Math.round(g2.pitch * 100) / 100}/12`);
        if (g2.overhangFt != null) out.push(`${pad('OVERHANG', 15)}${ftIn(g2.overhangFt)}`);
        if (Array.isArray(g2.gables) && g2.gables.length) out.push(`${pad('GABLE ON', 15)}${g2.gables.map(k => `H${k}`).join(' ')}`);
      }
    }
    const floorWord = o => (o.level === UPPER_FL ? '2ND FL  ' : '');
    const wallRef = o => (o.gWall ? `${o.gNo === 2 ? 'H' : 'G'}${o.gWall}` : o.inside ? `${o.inside}${o.leg > 1 ? `.${o.leg}` : ''}` : String(o.wall));
    if (Array.isArray(house.inside)) {
      const legText = w => w.legs.map(l => `${l.dir} ${ftIn(l.ft)}`).join('  THEN ');
      const tail = w => (typeWord(w.wallType) ? `  ${typeWord(w.wallType)}` : '');
      const aRows = house.inside.filter(w => w.from.wall != null || w.from.gWall);
      const bRows = house.inside.filter(w => w.from.wall == null && !w.from.gWall);
      out.push('', 'INSIDE WALLS  (each starts on an outside wall; AT is from that wall\'s start corner to the NEAR FACE of the inside wall)');
      out.push('(the first length is from the face it starts at, the rest corner to corner; 2X4 unless it says)');
      aRows.forEach(w => out.push(`${floorWord(w)}${pad(w.name, 5)}WALL ${w.from.gWall ? `G${w.from.gWall}` : w.from.wall}  AT ${ftIn(w.atFt)}  ${legText(w)}${tail(w)}`));
      if (bRows.length) {
        out.push('', 'FREE WALLS  (each starts off a wall named above; OFF A3.2 is A3\'s second leg; AT is along it to the NEAR FACE)');
        bRows.forEach(w => out.push(`${floorWord(w)}${pad(w.name, 5)}OFF ${w.from.off}${w.from.leg > 1 ? `.${w.from.leg}` : ''}  AT ${ftIn(w.atFt)}  ${legText(w)}${tail(w)}`));
      }
    }
    // Outside walls first by number, then the inside walls in the order named.
    const order = o => (o.gWall ? 500 + o.gWall : o.inside ? 1000 + (house.inside || []).findIndex(w => w.level === o.level && w.name === o.inside) * 10 + (o.leg || 1) : o.wall);
    const doorsOrdered = (house.doors || []).slice().sort((a, b) => a.level - b.level || order(a) - order(b) || a.atFt - b.atFt);
    const winsOrdered = (house.windows || []).slice().sort((a, b) => a.level - b.level || order(a) - order(b) || a.atFt - b.atFt);
    out.push('', `DOORS  (AT is from the wall's start corner to the middle of the door${go && house.garage !== 'none' ? '; OVERHEAD is a garage door' : ''})`);
    const kindWord = k => (k === 'int' ? 'INT' : k === 'overhead' ? 'OVERHEAD' : 'EXT');
    doorsOrdered.forEach(d => out.push(`${floorWord(d)}${kindWord(d.kind)}  ${inch(d.widthFt * 12)} X ${inch(d.heightFt * 12)}  WALL ${wallRef(d)}  AT ${ftIn(d.atFt)}${d.style && d.style !== 'single' ? `  ${d.style.toUpperCase()}` : ''}`));
    out.push('', 'WINDOWS  (width X height, SILL is floor to bottom of window)');
    winsOrdered.forEach(w => out.push(`${floorWord(w)}${inch(w.widthFt * 12)} X ${inch(w.heightFt * 12)}  WALL ${wallRef(w)}  AT ${ftIn(w.atFt)}  SILL ${ftIn(w.sillFt)}${w.casement && w.casement !== 'single' ? `  ${w.casement.toUpperCase()}` : ''}${w.sloped ? `  SLOPED ${inch(w.sloped.lowFt * 12)} ${w.sloped.side.toUpperCase()}` : ''}`));
    if (Array.isArray(house.fixtures) && house.fixtures.length) {
      out.push('', 'FIXTURES  (width X depth; AT is from the wall\'s start corner to the middle of the piece; FACING is the side of an inside wall it stands on)');
      house.fixtures.slice().sort((a, b) => a.level - b.level || order(a) - order(b) || a.atFt - b.atFt).forEach(f => {
        out.push(`${floorWord(f)}${pad(FIXTURE_WORDS[f.kind], 15)}${inch(f.widthFt * 12)} X ${inch(f.depthFt * 12)}  WALL ${wallRef(f)}  AT ${ftIn(f.atFt)}${fixtureOptsText(f)}`);
      });
    }
    if (Array.isArray(house.stairs)) {
      out.push('', 'STAIRS  (each goes DOWN from the floor named; TOP is the middle of its top step\'s edge: WALL n AT d from the wall\'s start corner, IN e from its outside face; DOWN is the way its first flight runs)');
      out.push(`(L and U turn LEFT or RIGHT walking down; ${ftIn(STAIR_WIDE_FT)} wide unless it says)`);
      house.stairs.slice().sort((a, b) => a.level - b.level || (a.name > b.name ? 1 : -1)).forEach(st => {
        const shape = Object.keys(STAIR_SHAPES).find(k => STAIR_SHAPES[k][0] === st.shape && (st.shape === 'straight' || STAIR_SHAPES[k][1] === st.turn));
        const o = [];
        if (st.widthFt != null && Math.abs(st.widthFt - STAIR_WIDE_FT) > 1 / 96) o.push(`WIDTH ${ftIn(st.widthFt)}`);
        o.push(`TOP WALL ${st.wall} AT ${ftIn(st.atFt)} IN ${ftIn(st.inFt)}  DOWN ${st.down}`);
        if (st.risers) o.push(`RISERS ${st.risers}`);
        if (st.rail && st.rail !== 'left') o.push(`RAIL ${st.rail.toUpperCase()}`);
        if (st.winders) o.push(`WINDERS ${st.winders}`);
        if (st.use === 'public') o.push('PUBLIC');
        out.push(`${st.level === UPPER_FL ? '2ND FL  ' : 'MAIN FL  '}${pad(st.name, 4)}${pad(shape, 9)}${o.join('  ')}`);
      });
    }
    if (Array.isArray(house.floorBeams) && house.floorBeams.length) {
      out.push('', 'FLOOR BEAMS  (on the plan of the floor their posts stand on, holding up the floor over it; each starts WALL n AT d from the wall\'s start corner to the beam\'s middle line, IN e from its outside face, then runs a way and a length)');
      out.push('(FLUSH in the joists unless it says DROPPED; POST AT is along the beam from its start)');
      house.floorBeams.slice().sort((a, b) => (Number(a.name.slice(2)) - Number(b.name.slice(2)))).forEach(b => {
        const o = [`WALL ${b.wall}  AT ${ftIn(b.atFt)}`];
        if (b.inFt > 1 / 96) o.push(`IN ${ftIn(b.inFt)}`);
        o.push(`${b.dir} ${ftIn(b.lenFt)}`);
        if (b.mode === 'dropped') o.push('DROPPED');
        (b.posts || []).forEach(d => o.push(`POST AT ${ftIn(d)}`));
        out.push(`MAIN FL  ${pad(b.name, 5)}${o.join('  ')}`);
      });
    }
    if (Array.isArray(house.decks) && house.decks.length) {
      out.push('', 'DECKS  (outside edge; each starts on a house wall, AT from that wall\'s start corner, then its own edges D1.1, D1.2 ... until it is back on the house)');
      out.push(`(a STAIR's AT is from its edge's start corner to the middle of the stair; ${inch(DECK_STAIR_IN)} wide, open risers and a DROP of ${inch(DECK_DROP_IN)} unless it says)`);
      house.decks.forEach(d => {
        const nm = pad(d.name, 4);
        out.push(`${floorWord(d)}${nm}ON WALL ${d.onWall}  AT ${ftIn(d.atFt)}  ${d.legs.map(l => `${l.dir} ${ftIn(l.ft)}`).join('  THEN ')}`);
        if (d.dropIn != null) out.push(`${nm}DROP ${inch(d.dropIn)}`);
        if (d.skirt) out.push(`${nm}SKIRT`);
        if (d.top) out.push(`${nm}TOP ${d.top.id.toUpperCase()}${d.top.colour ? ` ${d.top.colour}` : ''}`);
        if (d.sides) out.push(`${nm}SIDES ${d.sides.id.toUpperCase()}${d.sides.colour ? ` ${d.sides.colour}` : ''}`);
        (d.posts || []).forEach(o => out.push(`${nm}POST ON ${d.name}.${o.edge}  AT ${ftIn(o.atFt)}`));
        (d.stairs || []).forEach(st => out.push(`${nm}STAIR ON ${d.name}.${st.edge}  AT ${ftIn(st.atFt)}${deckStairText(st)}`));
        (d.railings || []).forEach(r => {
          const where = r.open ? 'OPEN EDGES' : `${r.edges.map(k => `${d.name}.${k}`).join('  ')}${r.fromFt != null ? `  FROM ${ftIn(r.fromFt)}  TO ${ftIn(r.toFt)}` : ''}`;
          out.push(`${nm}RAILING ON ${where}${railText(r)}`);
        });
      });
    }
    if (Array.isArray(house.notWritten) && house.notWritten.length) {
      out.push('', `(NOT IN THIS TEXT YET: ${house.notWritten.join(', ')})`);
    }
    return out.join('\n') + '\n';
  };

  // A deck stair's settings and a railing's, as the reader takes them.
  const deckStairText = st => {
    const o = [];
    if (st.widthIn != null && Math.abs(st.widthIn - DECK_STAIR_IN) > 1 / 32) o.push(`WIDTH ${inch(st.widthIn)}`);
    if (st.closed === true) o.push('CLOSED RISERS');
    if (st.rails === true) o.push('RAILS BOTH SIDES');
    return o.length ? `  ${o.join('  ')}` : '';
  };
  const railText = r => {
    const o = [];
    if (r.style === 'metal') o.push('METAL');
    if (r.glass === true) o.push('GLASS');
    if (r.solid === true) o.push('SOLID WALL');
    if (r.heightIn != null) o.push(`HEIGHT ${inch(r.heightIn)}`);
    return o.length ? `  ${o.join('  ')}` : '';
  };
  // A piece's settings, in the order the reader takes them.
  const fixtureOptsText = f => {
    const o = [];
    if (f.facing) o.push(`FACING ${f.facing}`);
    if (f.attach) o.push(`ATTACH ${f.attach.toUpperCase()}`);
    if (f.offFt != null) o.push(`OFF ${ftIn(f.offFt)}`);
    if (f.uppers === false) o.push('NO UPPERS');
    if (f.bowls) o.push(`BOWLS ${f.bowls.toUpperCase()}`);
    if (f.sinkSize) o.push(`SINK ${f.sinkSize}"`);
    if (f.sink === false) o.push('NO SINK');
    if (f.sink === true) o.push('WITH SINK');
    if (f.islandSink === 'double') o.push('DOUBLE SINK');
    if (f.kneeWall === false) o.push('NO PONY WALL');
    if (f.corner === -1) o.push('CORNER AT START');
    if (f.corner === 1) o.push('CORNER AT END');
    if (f.tapStart === true) o.push('TAP AT START');
    if (f.overhang) {
      const sides = ['front', 'back', 'left', 'right'].filter(k => f.overhang[k] != null);
      if (sides.length) o.push(`OVERHANG ${sides.map(k => `${k.toUpperCase()} ${inch(f.overhang[k] * 12)}`).join(' ')}`);
    }
    return o.length ? `  ${o.join('  ')}` : '';
  };

  // ── A DRAWING, READ AS A HOUSE ─────────────────────────────────────────
  const areaOf = pts => pts.reduce((s, p, i) => {
    const q = pts[(i + 1) % pts.length];
    return s + (p.x * q.z - q.x * p.z);
  }, 0) / 2;
  // CLOCKWISE AS SEEN ON A PLAN WITH NORTH UP (north is -z), starting at the
  // front right corner: the front is the +z side, and looking at the house
  // from the street its right hand end is the east (+x) end.
  const clockwiseFromFrontRight = pts => {
    // On the plan, y up = -z: a ring that is clockwise there has a positive
    // area in (x, z).
    let ring = pts.map(p => ({ x: p.x, z: p.z }));
    if (areaOf(ring) < 0) ring = ring.reverse();
    let best = 0;
    ring.forEach((p, i) => {
      const b = ring[best];
      if (p.z > b.z + 1e-6 || (Math.abs(p.z - b.z) <= 1e-6 && p.x > b.x)) best = i;
    });
    return ring.slice(best).concat(ring.slice(0, best));
  };
  // Drop corners that are not corners: a point on a straight run, or a
  // repeated point.
  const cleanRing = pts => {
    let ring = pts.filter((p, i) => {
      const q = pts[(i + 1) % pts.length];
      return Math.hypot(q.x - p.x, q.z - p.z) > 1e-4;
    });
    let changed = true;
    while (changed && ring.length > 3) {
      changed = false;
      for (let i = 0; i < ring.length; i += 1) {
        const a = ring[(i + ring.length - 1) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length];
        const cross = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x);
        const dot = (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z);
        if (Math.abs(cross) < 1e-6 && dot > 0) { ring.splice(i, 1); changed = true; break; }
      }
    }
    return ring;
  };
  // WHAT OF RING a LIES OUTSIDE RING b, as square rings of its own: the
  // main floor past the 2nd floor's walls (a 1-storey part, roofed low), or
  // the garage past them. Square plans only: cut into the grid both rings'
  // lines make, the cells of a not under b are kept, and their outer edges
  // walked into rings, each the way a goes round. A ring with a slanted
  // wall answers null.
  // THE GROUND A PORCH ROOF COVERS: the deck edge named (or FROM .. TO
  // along it), and straight back from it to the house wall it dies into --
  // the rectangle off the edge, less the house. A deck edge running square
  // to the plan only; null when nothing of the house stands behind it.
  const porchRing = (deckLegs, edge, fromFt, toFt, deckRing, houseRing) => {
    const leg = deckLegs[edge - 1];
    if (!leg) return null;
    const dx = leg.to.x - leg.from.x, dz = leg.to.z - leg.from.z;
    const len = Math.hypot(dx, dz);
    if (!(len > 1e-6) || (Math.abs(dx) > 1e-6 && Math.abs(dz) > 1e-6)) return null;
    const u = { x: dx / len, z: dz / len };
    let nrm = { x: -u.z, z: u.x };
    const inside = (r, p) => {
      let c = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1) {
        const a = r[i], b = r[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) c = !c;
      }
      return c;
    };
    let a0 = fromFt != null ? fromFt : 0, a1 = toFt != null ? toFt : len;
    const mid = { x: leg.from.x + u.x * (a0 + a1) / 2, z: leg.from.z + u.z * (a0 + a1) / 2 };
    if (!inside(deckRing, { x: mid.x + nrm.x * 0.1, z: mid.z + nrm.z * 0.1 })) nrm = { x: -nrm.x, z: -nrm.z };
    const reach = Math.max(0, ...houseRing.map(p => (p.x - mid.x) * nrm.x + (p.z - mid.z) * nrm.z));
    if (!(reach > 0.5)) return null;
    // A SLIVER PAST A HOUSE CORNER IS NOT ROOFED: a deck running a foot on
    // past a jog in the wall behind would leave the roof a strip a foot
    // wide, which the roof's own cleaning (a jog that small is no jog) folds
    // into a spike. The roof stops at that corner; its overhang covers the
    // rest of the deck.
    const SLIVER_FT = 1.5;
    houseRing.forEach(p => {
      const t = (p.x - leg.from.x) * u.x + (p.z - leg.from.z) * u.z;
      const d = (p.x - leg.from.x) * nrm.x + (p.z - leg.from.z) * nrm.z;
      if (!(d > 0.05 && d < reach + 0.05)) return;
      if (t > a1 - SLIVER_FT && t < a1 - 0.05 && t > a0 + SLIVER_FT) a1 = t;
      if (t < a0 + SLIVER_FT && t > a0 + 0.05 && t < a1 - SLIVER_FT) a0 = t;
    });
    const r6 = v => Math.round(v * 1e6) / 1e6;
    const p0 = { x: leg.from.x + u.x * a0, z: leg.from.z + u.z * a0 };
    const p1 = { x: leg.from.x + u.x * a1, z: leg.from.z + u.z * a1 };
    const rect = [p0, p1, { x: p1.x + nrm.x * reach, z: p1.z + nrm.z * reach }, { x: p0.x + nrm.x * reach, z: p0.z + nrm.z * reach }]
      .map(p => ({ x: r6(p.x), z: r6(p.z) }));
    const pieces = ringMinus(rect, houseRing.map(p => ({ x: p.x, z: p.z }))) || [];
    const probe = { x: mid.x + nrm.x * 0.1, z: mid.z + nrm.z * 0.1 };
    const piece = pieces.find(r => inside(r, probe));
    if (!piece) return null;
    // IT MUST REACH THE HOUSE: some side of it lies on the house's.
    const onHouse = piece.some((p, i) => {
      const q = piece[(i + 1) % piece.length];
      const m = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
      return houseRing.some((h, j) => {
        const k = houseRing[(j + 1) % houseRing.length];
        const hx = k.x - h.x, hz = k.z - h.z, hl = Math.hypot(hx, hz);
        if (!(hl > 1e-9)) return false;
        const t = ((m.x - h.x) * hx + (m.z - h.z) * hz) / (hl * hl);
        const off = Math.abs((m.x - h.x) * hz - (m.z - h.z) * hx) / hl;
        return t > 0 && t < 1 && off < 0.02;
      });
    });
    return onHouse ? piece : null;
  };
  // THE GROUND A CANOPY COVERS: off `leg` (a wall's outside face), WIDE
  // centred AT along it, DEEP out from it. Null when it is not wholly
  // outside the house ring (a canopy in a recess fits between its walls).
  const canopyRing = (leg, atFt, wideFt, deepFt, houseRing) => {
    const dx = leg.to.x - leg.from.x, dz = leg.to.z - leg.from.z;
    const len = Math.hypot(dx, dz);
    if (!(len > 1e-6) || (Math.abs(dx) > 1e-6 && Math.abs(dz) > 1e-6)) return null;
    const u = { x: dx / len, z: dz / len };
    const mid = { x: leg.from.x + u.x * atFt, z: leg.from.z + u.z * atFt };
    let nrm = { x: -u.z, z: u.x };
    if (ringInside(houseRing, { x: mid.x + nrm.x * 0.1, z: mid.z + nrm.z * 0.1 })) nrm = { x: -nrm.x, z: -nrm.z };
    const r6 = v => Math.round(v * 1e6) / 1e6;
    const a = { x: mid.x - u.x * wideFt / 2, z: mid.z - u.z * wideFt / 2 };
    const b = { x: mid.x + u.x * wideFt / 2, z: mid.z + u.z * wideFt / 2 };
    const rect = [a, b, { x: b.x + nrm.x * deepFt, z: b.z + nrm.z * deepFt }, { x: a.x + nrm.x * deepFt, z: a.z + nrm.z * deepFt }]
      .map(p => ({ x: r6(p.x), z: r6(p.z) }));
    const left = ringMinus(rect, houseRing.map(p => ({ x: p.x, z: p.z }))) || [];
    const area = r => Math.abs(r.reduce((t, p, i) => { const q = r[(i + 1) % r.length]; return t + p.x * q.z - q.x * p.z; }, 0)) / 2;
    if (left.length !== 1 || Math.abs(area(left[0]) - wideFt * deepFt) > 1e-3) return null;
    return rect;
  };
  const ringMinus = (a, b) => {
    const square = r => r.every((p, i) => { const q = r[(i + 1) % r.length]; return Math.abs(q.x - p.x) < 1e-6 || Math.abs(q.z - p.z) < 1e-6; });
    if (!square(a) || !square(b)) return null;
    const key = v => Math.round(v * 1e4) / 1e4;
    const xs = [...new Set([...a, ...b].map(p => key(p.x)))].sort((p, q) => p - q);
    const zs = [...new Set([...a, ...b].map(p => key(p.z)))].sort((p, q) => p - q);
    const kept = (i, j) => {
      if (i < 0 || j < 0 || i >= xs.length - 1 || j >= zs.length - 1) return false;
      const c = { x: (xs[i] + xs[i + 1]) / 2, z: (zs[j] + zs[j + 1]) / 2 };
      return ringInside(a, c) && !ringInside(b, c);
    };
    const keep = xs.slice(0, -1).map((_, i) => zs.slice(0, -1).map((__, j) => kept(i, j)));
    // Each kept cell's sides that face a cell not kept, walked with the cell
    // on the left (x right, z down): one way round for every ring.
    const out = new Map();
    const add = (p, q) => { const k = `${p.x},${p.z}`; if (!out.has(k)) out.set(k, []); out.get(k).push({ p, q }); };
    keep.forEach((col, i) => col.forEach((on, j) => {
      if (!on) return;
      const x0 = xs[i], x1 = xs[i + 1], z0 = zs[j], z1 = zs[j + 1];
      if (!kept(i, j - 1)) add({ x: x1, z: z0 }, { x: x0, z: z0 });
      if (!kept(i - 1, j)) add({ x: x0, z: z0 }, { x: x0, z: z1 });
      if (!kept(i, j + 1)) add({ x: x0, z: z1 }, { x: x1, z: z1 });
      if (!kept(i + 1, j)) add({ x: x1, z: z1 }, { x: x1, z: z0 });
    }));
    const rings = [];
    for (;;) {
      const first = [...out.values()].find(l => l.length);
      if (!first) break;
      const ring = [];
      let e = first.pop();
      for (let guard = 0; e && guard < 10000; guard += 1) {
        ring.push(e.p);
        const next = out.get(`${e.q.x},${e.q.z}`);
        e = next && next.length ? next.pop() : null;
      }
      let r = cleanRing(ring);
      if (r.length >= 4 && Math.abs(areaOf(r)) > 1e-3) {
        if (Math.sign(areaOf(r)) !== Math.sign(areaOf(a))) r = r.reverse();
        rings.push(r);
      }
    }
    return rings;
  };
  const houseOutlineOf = drawing => {
    const list = (drawing?.outlines || []).filter(o => o && Number(o.levelId) === MAIN_FL
      && o.garage !== true && o.site !== true && Array.isArray(o.points) && o.points.length >= 3);
    if (!list.length) return null;
    return list.slice().sort((a, b) => Math.abs(areaOf(b.points)) - Math.abs(areaOf(a.points)))[0];
  };
  // THE FIRST GARAGE, or with no = 2 the second (BUILD FROM TEXT marks the
  // GARAGE 2 OUTLINE's ring garageNo 2).
  const garageOutlineOf = (drawing, no = 1) => {
    const list = (drawing?.outlines || []).filter(o => o && Number(o.levelId) === MAIN_FL
      && o.garage === true && o.site !== true && Array.isArray(o.points) && o.points.length >= 3
      && (Number(o.garageNo) === 2) === (no === 2));
    if (!list.length) return null;
    return list.slice().sort((a, b) => Math.abs(areaOf(b.points)) - Math.abs(areaOf(a.points)))[0];
  };
  // THE GARAGE, READ OFF ITS RING: the stretch along the house is the
  // house's wall; the rest, clockwise, is the garage's own walls, from
  // where it leaves the house to where it comes back.
  const garageFromRing = (points, legs) => {
    let ring = cleanRing(points.map(p => ({ x: p.x, z: p.z })));
    if (ring.length < 3) return { why: 'its outline is not a ring' };
    // Clockwise on the plan, as the house is written.
    if (areaOf(ring) < 0) ring.reverse();
    // A house corner partway along a garage edge splits it there.
    const split = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      split.push(a);
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
      legs.map(l => l.from)
        .map(p => ({ p, t: (p.x - a.x) * u.x + (p.z - a.z) * u.z, off: Math.abs((p.x - a.x) * u.z - (p.z - a.z) * u.x) }))
        .filter(c => c.off < 1e-3 && c.t > 1e-3 && c.t < len - 1e-3)
        .sort((c, d) => c.t - d.t)
        .forEach(c => split.push({ x: c.p.x, z: c.p.z }));
    });
    ring = split;
    const n = ring.length;
    const onHouse = p => { const o = onOutline(legs, p); return o && o.off < 0.05; };
    const shared = ring.map((a, i) => {
      const b = ring[(i + 1) % n];
      return !!(onHouse(a) && onHouse(b) && onHouse({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }));
    });
    if (!shared.some(Boolean)) return { why: 'it does not stand against the house' };
    const starts = shared.map((sh, i) => !sh && shared[(i + n - 1) % n]).reduce((k, v, i) => (v ? [...k, i] : k), []);
    if (starts.length !== 1) return { why: 'it meets the house in more than one place' };
    const gLegs = [];
    for (let i = starts[0]; !shared[i]; i = (i + 1) % n) gLegs.push({ from: ring[i], to: ring[(i + 1) % n] });
    const on = onOutline(legs, gLegs[0].from);
    // AT A CORNER, the wall it starts along: AT 0 on the next, not the end of this.
    if (on.atFt > legLen(legs[on.wall - 1]) - 1e-3) { on.wall = on.wall % legs.length + 1; on.atFt = 0; }
    return {
      go: {
        onWall: on.wall, atFt: on.atFt,
        legs: gLegs.map(l => ({ dir: dirWord(l.to.x - l.from.x, l.to.z - l.from.z), ft: Math.hypot(l.to.x - l.from.x, l.to.z - l.from.z) })),
      },
      legs: gLegs,
      ring,
    };
  };
  // Where on the outline a point lies: the wall it is on and how far from
  // that wall's start, or null.
  const onOutline = (legs, p) => {
    let best = null;
    legs.forEach((leg, i) => {
      const dx = leg.to.x - leg.from.x, dz = leg.to.z - leg.from.z;
      const len = Math.hypot(dx, dz);
      const t = ((p.x - leg.from.x) * dx + (p.z - leg.from.z) * dz) / len;
      if (t < -ON_LINE_FT || t > len + ON_LINE_FT) return;
      const off = Math.abs((p.x - leg.from.x) * dz - (p.z - leg.from.z) * dx) / len;
      if (off > ON_LINE_FT) return;
      if (!best || off < best.off) best = { wall: i + 1, atFt: Math.min(len, Math.max(0, t)), off };
    });
    return best;
  };
  // WHICH OUTLINE WALL A DRAWN WALL STANDS ON, if any: both its ends on
  // that one wall's line. (Each end alone can be taken for the next wall at
  // a corner, so the ends are not asked one at a time.)
  const legOfWall = (legs, w) => {
    if (!w || !w.start || !w.end) return null;
    let best = null;
    legs.forEach((leg, i) => {
      const dx = leg.to.x - leg.from.x, dz = leg.to.z - leg.from.z;
      const len = Math.hypot(dx, dz);
      const fit = p => {
        const t = ((p.x - leg.from.x) * dx + (p.z - leg.from.z) * dz) / len;
        const off = Math.abs((p.x - leg.from.x) * dz - (p.z - leg.from.z) * dx) / len;
        return t >= -ON_LINE_FT && t <= len + ON_LINE_FT && off <= ON_LINE_FT ? off : null;
      };
      const a = fit(w.start), b = fit(w.end);
      if (a == null || b == null) return;
      if (!best || a + b < best.off) best = { wall: i + 1, off: a + b };
    });
    return best ? best.wall : null;
  };
  // A WALL THAT CARRIES AN OUTLINE WALL end to end: the plan joins two
  // outline walls in one line into one wall.
  const carriesLeg = (legs, w) => {
    if (!w || !w.start || !w.end) return false;
    const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z;
    const len = Math.hypot(dx, dz);
    if (!(len > 1e-6)) return false;
    const on = p => {
      const t = ((p.x - w.start.x) * dx + (p.z - w.start.z) * dz) / len;
      const off = Math.abs((p.x - w.start.x) * dz - (p.z - w.start.z) * dx) / len;
      return t >= -ON_LINE_FT && t <= len + ON_LINE_FT && off <= ON_LINE_FT;
    };
    return legs.some(leg => on(leg.from) && on(leg.to));
  };
  const wallRuns = wall => {
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    return { dx: dx / len, dz: dz / len, len };
  };
  // WHICH OUTLINE WALL A ROOF EDGE STANDS OVER: parallel, alongside, and no
  // farther out than an eave goes.
  const roofEdgeOver = (legs, a, b) => {
    const ex = b.x - a.x, ez = b.z - a.z;
    const elen = Math.hypot(ex, ez);
    if (!(elen > 1e-6)) return null;
    let best = null;
    legs.forEach((leg, i) => {
      const dx = leg.to.x - leg.from.x, dz = leg.to.z - leg.from.z;
      const len = Math.hypot(dx, dz);
      const cross = Math.abs(ex * dz - ez * dx) / (elen * len);
      if (cross > 1e-3) return;
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      const off = Math.abs((mid.x - leg.from.x) * dz - (mid.z - leg.from.z) * dx) / len;
      if (off > ROOF_REACH_FT) return;
      // Overlap along the wall, so a roof edge over another wall in the
      // same line is not taken for this one.
      const t1 = ((a.x - leg.from.x) * dx + (a.z - leg.from.z) * dz) / len;
      const t2 = ((b.x - leg.from.x) * dx + (b.z - leg.from.z) * dz) / len;
      const lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(len, Math.max(t1, t2));
      if (hi - lo < Math.min(len, elen) * 0.5) return;
      if (!best || off < best.off) best = { wall: i + 1, off };
    });
    return best;
  };
  // EVERY WALL UNDER A ROOF EDGE: parallel, no farther out than an eave
  // goes, and at least half of the wall alongside it (a garage box roof's
  // one front gable stands over both walls of a stepped front).
  const wallsUnderEdge = (legs, p, q) => {
    const ex = q.x - p.x, ez = q.z - p.z, elen = Math.hypot(ex, ez);
    if (!(elen > 1e-6)) return [];
    const under = [];
    legs.forEach((leg, k) => {
      const dx = leg.to.x - leg.from.x, dz = leg.to.z - leg.from.z, len = Math.hypot(dx, dz);
      if (!(len > 1e-6) || Math.abs(ex * dz - ez * dx) / (elen * len) > 1e-3) return;
      const off = Math.abs((p.x - leg.from.x) * dz - (p.z - leg.from.z) * dx) / len;
      if (off > ROOF_REACH_FT) return;
      const t1 = ((p.x - leg.from.x) * dx + (p.z - leg.from.z) * dz) / len;
      const t2 = ((q.x - leg.from.x) * dx + (q.z - leg.from.z) * dz) / len;
      const lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(len, Math.max(t1, t2));
      if (hi - lo >= len * 0.5) under.push(k + 1);
    });
    return under;
  };
  const houseRoofsOf = drawing => (drawing?.roofs || []).filter(r => r && Number(r.levelId) === ROOF_LEVEL
    && r.garage !== true && Array.isArray(r.points) && r.points.length >= 3);
  // EACH OUTLINE WALL'S ROOF EDGE: its kind, overhang and raised heel, off
  // the line the eave hangs from (the roof's kept footprint, else its eave).
  // Where two roof edges stand over one wall the longer one speaks for it.
  const roofEdgesOverWalls = (roofs, legs) => {
    const per = new Map();
    roofs.forEach(roof => {
      const n = roof.points.length;
      const line = Array.isArray(roof.footprint) && roof.footprint.length === n ? roof.footprint : roof.points;
      const fallback = Number(roof.overhang) || 0;
      const own = (list, i, dflt) => {
        const v = Array.isArray(list) && list.length === n ? Number(list[i]) : NaN;
        return Number.isFinite(v) ? v : dflt;
      };
      line.forEach((p, i) => {
        const k = roof.edges?.[i];
        const kind = k === 'gable' ? 'gable' : (k === 'sloped' || k === 'joint' ? null : 'eave');
        if (!kind) return;
        const q = line[(i + 1) % n];
        const over = roofEdgeOver(legs, p, q);
        if (!over) return;
        const len = Math.hypot(q.x - p.x, q.z - p.z);
        const was = per.get(over.wall);
        if (was && was.len >= len) return;
        per.set(over.wall, { kind, len, overhangFt: own(roof.edgeOverhang, i, fallback), heelIn: own(roof.edgeHeelIn, i, 0) });
      });
    });
    return per;
  };
  const legLen = leg => Math.hypot(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
  const legsOfRing = ring => ring.map((p, i) => ({ from: p, to: ring[(i + 1) % ring.length] }));

  // A WALL GABLED FOR PART OF ITS RUN (BUILD FROM TEXT's two walls in one
  // line, one named in GABLE ON) is one wall on the plan; the roof keeps the
  // joint, a straight-through corner where its gable turns to eave. The
  // ring is cut there, so the text has the two walls back.
  const splitAtRoofJoints = (ring, roofs) => {
    roofs.forEach(roof => {
      const n = roof.points.length;
      const foot = Array.isArray(roof.footprint) && roof.footprint.length === n;
      const line = foot ? roof.footprint : roof.points;
      const reach = foot ? 0.1 : ROOF_REACH_FT;
      line.forEach((v, i) => {
        const a = line[(i + n - 1) % n], b = line[(i + 1) % n];
        const ka = roof.edges?.[(i + n - 1) % n] === 'gable', kb = roof.edges?.[i] === 'gable';
        if (ka === kb) return;
        const ax = v.x - a.x, az = v.z - a.z, bx = b.x - v.x, bz = b.z - v.z;
        const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
        if (!(la > 1e-6 && lb > 1e-6)) return;
        if (Math.abs(ax * bz - az * bx) / (la * lb) > 1e-6 || ax * bx + az * bz <= 0) return;
        for (let k = 0; k < ring.length; k += 1) {
          const p = ring[k], q = ring[(k + 1) % ring.length];
          const dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz);
          if (!(len > 1e-6) || Math.abs(dx * az - dz * ax) / (len * la) > 1e-6) continue;
          const t = ((v.x - p.x) * dx + (v.z - p.z) * dz) / len;
          const off = Math.abs((v.x - p.x) * dz - (v.z - p.z) * dx) / len;
          if (off > reach || t < 0.05 || t > len - 0.05) continue;
          ring.splice(k + 1, 0, { x: p.x + dx * t / len, z: p.z + dz * t / len });
          return;
        }
      });
    });
    return ring;
  };
  // deps: { LA: DraftLevelAssembly } -- read at call time.
  const fromDrawing = (drawing, deps = {}) => {
    const LA = deps.LA || window.DraftLevelAssembly;
    const outline = houseOutlineOf(drawing);
    if (!outline) return { ok: false, why: 'There is no house outline on MAIN FL to write out.' };
    const turn = turnOf(drawing);
    // THE FRONT RIGHT CORNER is found front down, then the ring is stood
    // back on the drawing: the walls are written in the plan's directions.
    const ring = clockwiseFromFrontRight(cleanRing(outline.points.map(p => spin(p, 4 - turn))))
      .map(p => spin(p, turn));
    splitAtRoofJoints(ring, houseRoofsOf(drawing));
    const legs = legsOfRing(ring);
    const house = {
      name: drawing?.projectInfo?.name || null,
      type: drawing?.buildType || 'bungalow',
      garage: drawing?.garagePlan || 'none',
      front: frontOfTurn(turn),
      ...(drawing?.beamAxis === 'x' || drawing?.beamAxis === 'z' ? { beams: drawing.beamAxis } : {}),
      outline: legs.map(leg => {
        const dx = leg.to.x - leg.from.x, dz = leg.to.z - leg.from.z;
        return { dir: T().directionText(Math.atan2(-dz, dx) * 180 / Math.PI), ft: Math.hypot(dx, dz) };
      }),
      heights: {}, roof: {}, doors: [], windows: [], notWritten: [],
    };
    // ── THE 2ND FLOOR'S OWN OUTLINE, when it is not the main floor's ───
    // (one 2nd floor outline; two are a house and a room over its garage).
    let upLegs = null;
    if (house.type === 'twoStorey') {
      const ups = (drawing?.outlines || []).filter(o => o && Number(o.levelId) === UPPER_FL && o.garage !== true
        && Array.isArray(o.points) && o.points.length >= 3);
      if (ups.length === 1) {
        const uRing = clockwiseFromFrontRight(cleanRing(ups[0].points.map(p => spin(p, 4 - turn)))).map(p => spin(p, turn));
        const near = (p, q) => Math.hypot(p.x - q.x, p.z - q.z) < 1e-3;
        const same = uRing.length === ring.length && uRing.every(p => ring.some(q => near(p, q)));
        if (!same) {
          const start = uRing[0];
          let best = null;
          legs.forEach((leg, i) => {
            const f = legFrame(legs, i);
            const d = { x: start.x - f.from.x, z: start.z - f.from.z };
            const at = dot2(d, f.u), out = -dot2(d, f.n);
            if (at < -1e-6 || at > f.len + 1e-6) return;
            if (!best || Math.abs(out) < Math.abs(best.out)) best = { wall: i + 1, at: Math.max(0, Math.min(f.len, at)), out };
          });
          if (best) {
            upLegs = legsOfRing(uRing);
            house.upper = {
              onWall: best.wall, atFt: best.at, outFt: Math.abs(best.out) < 1e-6 ? 0 : best.out,
              legs: upLegs.map(leg => {
                const dx = leg.to.x - leg.from.x, dz = leg.to.z - leg.from.z;
                return { dir: dirWord(dx, dz), ft: Math.hypot(dx, dz) };
              }),
            };
          }
        }
      }
    }
    // ON THE 2ND FLOOR, its own outline's walls.
    const legsAt = level => (Number(level) === UPPER_FL && upLegs ? upLegs : legs);
    // ── HEIGHTS: the PROJECT numbers the autohouse is built with ─────────
    const asm = id => LA.levelAssemblyFor(drawing?.levelAssemblies, id);
    const main = asm(MAIN_FL);
    house.heights.mainWallFt = main.wallHeightFt;
    house.heights.mainJoistIn = main.joistDepthIn;
    if (house.type === 'twoStorey') {
      const up = asm(UPPER_FL);
      house.heights.upperWallFt = up.wallHeightFt;
      house.heights.upperJoistIn = up.joistDepthIn;
    }
    const fdn = asm(FOUNDATION);
    const attachIn = Number(drawing?.foundationAttachmentIn) > 0 ? Number(drawing.foundationAttachmentIn) : LA.SILL_PLATE_IN;
    house.heights.fdnWallFt = fdn.wallHeightFt - attachIn / 12;
    house.heights.slabIn = fdn.slabThicknessIn;
    if (fdn.footingWidthIn != null) house.heights.footingWidthIn = fdn.footingWidthIn;
    house.heights.footingDepthIn = fdn.footingDepthIn;
    if (fdn.groundAtSlab === true) house.ground = { atSlab: true };
    // ── ROOF ────────────────────────────────────────────────────────────
    // READ OFF THE ROOFS THEMSELVES, NOT THE PROJECT PAGE (jb, 5 Dec 2026:
    // "the overhang says 0, but the roofs are actually 6inch"). A roof
    // shaped on the ROOF panel keeps its own overhang per edge, its own
    // pitch and its own raised heel; the PROJECT numbers are only what a
    // fresh build starts from. The PROJECT numbers stand only when there
    // is no roof to read.
    const roofNums = LA.projectRoofFor(drawing, 'house', house.type);
    // A LOW ROOF past a 2nd floor of its own is its own LOW ROOF line, not
    // the main roof's numbers.
    // A PORCH ROOF or CANOPY the text raised is its own line too.
    const isText = r => !!(r && (r.porch || r.canopy));
    const isLow = r => !isText(r) && !!house.upper && Number(r.drawnOn) === UPPER_FL && Number(r.sourceLevelId) === MAIN_FL;
    const allRoofs = houseRoofsOf(drawing);
    const roofs = allRoofs.filter(r => !isLow(r) && !isText(r));
    {
      const seen = new Set();
      const porchRoofs = [];
      const canopies = [];
      allRoofs.forEach(r => {
        const o = r.porch || r.canopy;
        if (!o) return;
        const key = JSON.stringify(o);
        if (seen.has(key)) return;
        seen.add(key);
        if (r.porch) porchRoofs.push({ deck: o.deck, edge: o.edge, kind: o.kind || 'shed', pitch: o.pitch ?? null, overhangFt: o.overhangFt ?? null, fromFt: o.fromFt ?? null, toFt: o.toFt ?? null });
        else canopies.push({ level: o.level, wall: o.wall, atFt: o.atFt, wideFt: o.wideFt, deepFt: o.deepFt, heightFt: o.heightFt ?? null, kind: o.kind || 'shed', pitch: o.pitch ?? null, overhangFt: o.overhangFt ?? null });
      });
      if (porchRoofs.length) house.roof.porchRoofs = porchRoofs;
      if (canopies.length) house.roof.canopies = canopies;
    }
    const edges = roofEdgesOverWalls(roofs, legs);
    if (!edges.size) {
      house.roof.pitch = roofNums.pitch;
      house.roof.overhangFt = roofNums.overhangFt;
      if (drawing?.roofSideOverhang != null && Number.isFinite(Number(drawing.roofSideOverhang))) {
        house.roof.sideOverhangFt = Number(drawing.roofSideOverhang);
      }
      if (drawing?.roofHeelIn != null && Number.isFinite(Number(drawing.roofHeelIn))) house.roof.heelIn = Number(drawing.roofHeelIn);
    } else {
      const big = roofs.slice().sort((a, b) => Math.abs(areaOf(b.points)) - Math.abs(areaOf(a.points)))[0];
      house.roof.pitch = Number.isFinite(Number(big.pitch)) ? Number(big.pitch) : roofNums.pitch;
      const list = [...edges.entries()].map(([wall, e]) => ({ wall, ...e, ft: legLen(legs[wall - 1]) }));
      const eaves = list.filter(e => e.kind !== 'gable');
      const gableWalls = list.filter(e => e.kind === 'gable');
      house.roof.gables = gableWalls.map(e => e.wall).sort((a, b) => a - b);
      // THE ROOF'S OWN NUMBER IS THE ONE MOST OF THE WALL CARRIES; the
      // walls that differ are written after it, by name.
      // On a tie the bigger overhang is the roof's (a flush end is the odd
      // one out) and the smaller heel (a raised heel is).
      const usual = (group, key, tieBig) => {
        const tally = new Map();
        group.forEach(e => { const k = Math.round(e[key] * 192) / 192; tally.set(k, (tally.get(k) || 0) + e.ft); });
        let best = null;
        tally.forEach((ft, k) => {
          const tie = best != null && Math.abs(ft - tally.get(best)) <= 1e-9;
          if (best == null || ft > tally.get(best) + 1e-9 || (tie && (tieBig ? k > best : k < best))) best = k;
        });
        return best;
      };
      const same = (a, b) => Math.abs(a - b) < 1 / 192;
      house.roof.overhangFt = eaves.length ? usual(eaves, 'overhangFt', true) : usual(list, 'overhangFt', true);
      house.roof.sideOverhangFt = gableWalls.length ? usual(gableWalls, 'overhangFt', true) : house.roof.overhangFt;
      const heel = eaves.length ? usual(eaves, 'heelIn', false) : 0;
      if (heel > 0) house.roof.heelIn = heel;
      house.roof.wallOverhangFt = list
        .filter(e => !same(e.overhangFt, e.kind === 'gable' ? house.roof.sideOverhangFt : house.roof.overhangFt))
        .map(e => ({ wall: e.wall, value: e.overhangFt }));
      house.roof.wallHeelIn = eaves.filter(e => !same(e.heelIn, heel)).map(e => ({ wall: e.wall, value: e.heelIn }));
      // A ROOF PIECE OF ITS OWN PITCH (a jogged porch at 10/12 on an 8/12
      // house) has no line in the text yet: said, not dropped.
      const ownPitch = roofs.filter(r => r !== big && Number.isFinite(Number(r.pitch)) && !same(Number(r.pitch), house.roof.pitch)).length;
      if (ownPitch) house.roof.ownPitchPieces = ownPitch;
    }
    // ── THE LOW ROOFS past a 2nd floor of its own: dropped onto the main
    // floor (drawn on the 2nd, bearing on MAIN FL), named by the first main
    // wall standing wholly under each.
    if (house.upper) {
      const inside = (p, ring) => {
        let hit = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
          const a = ring[i], b = ring[j];
          if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) hit = !hit;
        }
        return hit;
      };
      const lowRoofs = [];
      allRoofs.filter(isLow).forEach(r => {
        const k = legs.findIndex(l => inside(l.from, r.points) && inside(l.to, r.points));
        if (k < 0) return;
        const eaves = (r.edges || []).filter(e => e !== 'gable' && e !== 'joint').length;
        const pitch = Number(r.pitch);
        // ITS WALLS' HEIGHT is the storey's and the heel it is raised by.
        const heel = Math.max(0, ...(Array.isArray(r.edgeHeelIn) ? r.edgeHeelIn.map(v => Number(v) || 0) : [0]));
        lowRoofs.push({ wall: k + 1, kind: eaves === 1 ? 'shed' : 'hip',
          wallFt: heel > 0 ? house.heights.mainWallFt + heel / 12 : null,
          pitch: Number.isFinite(pitch) && Math.abs(pitch - house.roof.pitch) > 1e-6 ? pitch : null });
      });
      if (lowRoofs.length) house.roof.lowRoofs = lowRoofs.sort((a, b) => a.wall - b.wall);
    }
    // ── THE GARAGE ──────────────────────────────────────────────────────
    let gLegs = null;
    let gRing = null;
    let hLegs = null;
    let hRing = null;
    // A GARAGE'S OWN ROOF, when each garage has one: the garage roof over
    // the middle of its ring; else the biggest garage roof.
    const groofs = (drawing?.roofs || []).filter(r => r && Number(r.levelId) === ROOF_LEVEL && r.garage === true
      && Array.isArray(r.points) && r.points.length >= 3);
    const roofOfGarage = gr => {
      const mid = gr.reduce((m, p) => ({ x: m.x + p.x / gr.length, z: m.z + p.z / gr.length }), { x: 0, z: 0 });
      return groofs.find(r => ringInside(r.points, mid))
        || groofs.slice().sort((a, b) => Math.abs(areaOf(b.points)) - Math.abs(areaOf(a.points)))[0];
    };
    // ITS GABLES: a gable edge with an eave hanging past it (the end dying
    // flush into the house is not one) over one of the garage's own walls.
    const garageGables = (roof, own) => {
      const n = roof.points.length;
      const over = Array.isArray(roof.edgeOverhang) && roof.edgeOverhang.length === n ? roof.edgeOverhang : null;
      const line = Array.isArray(roof.footprint) && roof.footprint.length === n ? roof.footprint : roof.points;
      const found = new Set();
      line.forEach((p, i) => {
        if (roof.edges?.[i] !== 'gable') return;
        if (over && !(Number(over[i]) > 1e-6)) return;
        wallsUnderEdge(own, p, line[(i + 1) % n]).forEach(k => found.add(k));
      });
      return [...found].sort((a, b) => a - b);
    };
    // ITS EAVE: the overhang most of its eave carries (the end against the
    // house is flush, 0, and is not its eave).
    const garageEave = roof => {
      const tally = new Map();
      const n = roof.points.length;
      (Array.isArray(roof.edgeOverhang) && roof.edgeOverhang.length === n ? roof.edgeOverhang : []).forEach((v, i) => {
        const ov = Number(v);
        if (!(ov > 1e-6) || roof.edges?.[i] === 'joint') return;
        const a = roof.points[i], b = roof.points[(i + 1) % n];
        const k = Math.round(ov * 192) / 192;
        tally.set(k, (tally.get(k) || 0) + Math.hypot(b.x - a.x, b.z - a.z));
      });
      const best = [...tally.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
      return best ? best[0] : Number(roof.overhang);
    };
    if (house.garage !== 'none') {
      const g = garageOutlineOf(drawing);
      const read = g ? garageFromRing(g.points, legs) : { why: 'no garage outline on MAIN FL' };
      if (read.why) {
        house.garageMissing = read.why;
      } else {
        house.garageOutline = read.go;
        gLegs = read.legs;
        gRing = read.ring;
        const gw = LA.attachedGarageWallFt ? LA.attachedGarageWallFt(drawing) : null;
        if (Number.isFinite(gw)) house.garageOutline.wallFt = gw;
        // THE SECOND GARAGE (a duplex's): its own ring, H walls.
        const g2 = garageOutlineOf(drawing, 2);
        const read2 = g2 ? garageFromRing(g2.points, legs) : null;
        if (read2 && read2.why) house.garage2Missing = read2.why;
        else if (read2) {
          house.garage2Outline = read2.go;
          hLegs = read2.legs;
          hRing = read2.ring;
          const r2 = groofs.length ? roofOfGarage(hRing) : null;
          if (r2) {
            if (Number.isFinite(Number(r2.pitch))) house.garage2Outline.pitch = Number(r2.pitch);
            const ov = garageEave(r2);
            if (Number.isFinite(ov)) house.garage2Outline.overhangFt = ov;
            const gab = garageGables(r2, hLegs);
            if (gab.length) house.garage2Outline.gables = gab;
          }
        }
        if (groofs.length) {
          const big = roofOfGarage(gRing);
          const gab = garageGables(big, gLegs);
          if (gab.length) house.garageOutline.gables = gab;
          if (Number.isFinite(Number(big.pitch))) house.garageOutline.pitch = Number(big.pitch);
          const ov = garageEave(big);
          if (Number.isFinite(ov)) house.garageOutline.overhangFt = ov;
        } else {
          const nums = LA.projectRoofFor(drawing, 'attachedGarage', house.type);
          house.garageOutline.pitch = nums.pitch;
          house.garageOutline.overhangFt = nums.overhangFt;
        }
      }
    }
    // ── THE ROOM OVER THE GARAGE: its own outline on 2ND FL, beside the
    // house's; how deep it is, square off the house wall it stands against.
    let roomLegs = null;
    if (house.garage === 'attachedRoomOver' && house.garageOutline) {
      const room = (drawing?.outlines || []).find(o => o && Number(o.levelId) === UPPER_FL && o.garage !== true
        && Array.isArray(o.points) && o.points.length >= 3 && !o.points.every(p => onOutline(legs, p)));
      if (room) {
        roomLegs = room.points.map((p, i) => ({ from: p, to: room.points[(i + 1) % room.points.length] }));
        const shared = roomLegs.map(l => ({ k: legOfWall(legs, { start: l.from, end: l.to }), len: Math.hypot(l.to.x - l.from.x, l.to.z - l.from.z) }))
          .filter(x => x.k != null).sort((a, b) => b.len - a.len)[0]?.k;
        if (shared != null) {
          const f = legFrame(legs, shared - 1);
          const depth = Math.max(...room.points.map(p => -dot2({ x: p.x - f.from.x, z: p.z - f.from.z }, f.n)));
          if (depth > 1e-3) house.garageOutline.roomFt = Math.round(depth * 192) / 192;
        }
      }
    }
    // ── INSIDE WALLS ────────────────────────────────────────────────────
    const levels = house.type === 'twoStorey' ? [MAIN_FL, UPPER_FL] : [MAIN_FL];
    // THE GARAGE'S OWN WALLS are its, not inside walls -- nor the walls of a
    // room over it.
    const garageWall = w => w.body === 'garage' || (gLegs && legOfWall(gLegs, w) != null) || (hLegs && legOfWall(hLegs, w) != null)
      || (roomLegs && Number(w.levelId) === UPPER_FL && legOfWall(roomLegs, w) != null);
    // A WALL THAT HUGS THE OUTLINE is an outside wall, however its ends sit
    // (a drawn corner can run past the outline's, a stub can stand on it):
    // parallel to an outline wall, within a wall's thickness of it, and
    // alongside it for at least half its own length.
    const hugs = w => {
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, wl = Math.hypot(dx, dz);
      if (!(wl > 1e-6)) return true;
      return legsAt(w.levelId).some(leg => {
        const lx = leg.to.x - leg.from.x, lz = leg.to.z - leg.from.z, ll = Math.hypot(lx, lz);
        if (Math.abs(dx * lz - dz * lx) / (wl * ll) > 1e-3) return false;
        const mid = { x: (w.start.x + w.end.x) / 2, z: (w.start.z + w.end.z) / 2 };
        if (Math.abs((mid.x - leg.from.x) * lz - (mid.z - leg.from.z) * lx) / ll > 0.75) return false;
        const t1 = ((w.start.x - leg.from.x) * lx + (w.start.z - leg.from.z) * lz) / ll;
        const t2 = ((w.end.x - leg.from.x) * lx + (w.end.z - leg.from.z) * lz) / ll;
        return Math.min(ll, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2)) >= wl * 0.5 - 1e-6;
      });
    };
    // (a wall run on through two outline walls in one line is on them too)
    const onLegs = w => legOfWall(legsAt(w.levelId), w) != null || carriesLeg(legsAt(w.levelId), w);
    const W = WT();
    const extT = new Map();
    (drawing?.walls || []).forEach(w => {
      if ((w.view || 'plan') !== 'plan' || !onLegs(w)) return;
      const key = `${Number(w.levelId)}:${legOfWall(legsAt(w.levelId), w)}`;
      if (!extT.has(key)) extT.set(key, W && W.wallThicknessFt ? W.wallThicknessFt(w) : 5.5 / 12);
    });
    (drawing?.walls || []).forEach(w => {
      if ((w.view || 'plan') !== 'plan' || !gLegs || onLegs(w)) return;
      const k = legOfWall(gLegs, w);
      if (k == null) return;
      const key = `${Number(w.levelId)}:G${k}`;
      if (!extT.has(key)) extT.set(key, W && W.wallThicknessFt ? W.wallThicknessFt(w) : 5.5 / 12);
    });
    const extThickFt = (wallNo, level) => extT.get(`${level}:${wallNo}`) ?? extT.get(`${MAIN_FL}:${wallNo}`) ?? 5.5 / 12;
    const runsBy = new Map();
    let insideLeft = 0;
    let alongside = 0;
    house.inside = [];
    levels.forEach(level => {
      const walls = (drawing?.walls || []).filter(w => Number(w.levelId) === level && (w.view || 'plan') === 'plan'
        && w.start && w.end && !onLegs(w) && !hugs(w) && !garageWall(w));
      const { named, left } = insideRunsOf(walls, legsAt(level), level, extThickFt, level === UPPER_FL && !upLegs ? gLegs : null);
      insideLeft += left;
      alongside += (drawing?.walls || []).filter(w => Number(w.levelId) === level && (w.view || 'plan') === 'plan'
        && w.start && w.end && !onLegs(w) && hugs(w) && !garageWall(w)).length;
      named.forEach(r => house.inside.push({
        name: r.name, level, wallType: r.wallType, atFt: r.atFt, legs: r.legs,
        from: r.kind === 'A' ? r.from : { off: r.parent.name, leg: r.leg },
      }));
      runsBy.set(level, named);
    });
    // An opening on an inside wall: the leg it is on, and how far along.
    const onInside = (level, p) => {
      let best = null;
      (runsBy.get(level) || []).forEach(r => r.pts.slice(1).forEach((b, k) => {
        const a = r.pts[k];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
        const off = Math.abs((p.x - a.x) * u.z - (p.z - a.z) * u.x);
        const along = (p.x - a.x) * u.x + (p.z - a.z) * u.z;
        if (off > r.t / 2 + 0.1 || along < -0.05 || along > len + 0.05) return;
        if (!best || off < best.off) best = { inside: r.name, leg: k + 1, atFt: Math.min(len, Math.max(0, along)), off };
      }));
      return best;
    };
    // ON A GARAGE WALL: the first garage's G wall, else the second's H wall.
    const onGarage = p => {
      const a = gLegs ? onOutline(gLegs, p) : null;
      const b = hLegs ? onOutline(hLegs, p) : null;
      if (a && (!b || a.off <= b.off)) return a;
      return b ? { ...b, gNo: 2 } : null;
    };
    // ── DOORS AND WINDOWS ────────────────────────────────────────────────
    const wallsById = new Map((drawing?.walls || []).map(w => [String(w.id), w]));
    let skipped = 0;
    (drawing?.fenestrations || []).forEach(f => {
      const level = Number(f.levelId);
      if (level !== MAIN_FL && level !== UPPER_FL) { skipped += 1; return; }
      if (level === UPPER_FL && house.type !== 'twoStorey') { skipped += 1; return; }
      const wall = wallsById.get(String(f.wallId));
      if (!wall || !wall.start || !wall.end) { skipped += 1; return; }
      const run = wallRuns(wall);
      const mid = { x: wall.start.x + run.dx * Number(f.offset), z: wall.start.z + run.dz * Number(f.offset) };
      const overhead = f.garage === true || f.doorStyle === 'overhead';
      const onG = gLegs && (garageWall(wall) || overhead) ? onGarage(mid) : null;
      const out = onG || overhead ? null : onOutline(legsAt(level), mid);
      const ins = out || onG || overhead ? null : onInside(level, mid);
      if (!out && !ins && !onG) { skipped += 1; return; }
      const at = onG ? { wall: null, atFt: onG.atFt, gWall: onG.wall, gNo: onG.gNo }
        : out ? { wall: out.wall, atFt: out.atFt } : { wall: null, atFt: ins.atFt, inside: ins.inside, leg: ins.leg };
      const placeKeys = { ...(at.inside ? { inside: at.inside, leg: at.leg } : {}), ...(at.gWall ? { gWall: at.gWall } : {}),
        ...(at.gNo === 2 ? { gNo: 2 } : {}) };
      const width = Number(f.width);
      const head = Number(f.headHeight);
      if (f.type === 'door') {
        const fromFloor = Number(f.fromFloor) || 0;
        const style = !overhead && f.doorStyle && f.doorStyle !== 'single' && Object.values(DOOR_STYLE_OF).includes(f.doorStyle) ? f.doorStyle : null;
        house.doors.push({ level, kind: overhead ? 'overhead' : f.doorType === 'int' ? 'int' : 'ext', widthFt: width, heightFt: head - fromFloor, wall: at.wall, atFt: at.atFt,
          ...placeKeys, ...(style ? { style } : {}) });
      } else {
        const sill = Number(f.sillHeight) || 0;
        // A SLOPED TOP: the low jamb's glass, and its side seen from outside.
        const G = window.DraftGeometry2D, FL = window.DraftFenLabels;
        const rake = G && G.windowRakeOf ? G.windowRakeOf(f) : null;
        let sloped = null;
        if (rake && rake.sloped) {
          let outline = null;
          try { outline = window.DraftBuildingBodies ? window.DraftBuildingBodies.houseOutlineOn(drawing, level) : null; } catch (e) { outline = null; }
          const leftEnd = FL && FL.outsideLeftEnd ? FL.outsideLeftEnd(wall, f.offset, outline,
            (drawing.walls || []).filter(w => Number(w.levelId) === level)) : 'start';
          sloped = { lowFt: rake.lowFt - sill, side: rake.lowEnd === leftEnd ? 'left' : 'right' };
        }
        house.windows.push({ level, widthFt: width, heightFt: head - sill, sillFt: sill, wall: at.wall, atFt: at.atFt, casement: f.casement || 'single',
          ...placeKeys, ...(sloped ? { sloped } : {}) });
      }
    });
    // ── FIXTURES ────────────────────────────────────────────────────────
    // Each by the middle of what it takes up along its wall -- an alcove
    // tub's offset is its gap, so its drawn span is asked for -- and, on an
    // inside wall, the side it stands on.
    const FG = window.DraftFixtureGeometry;
    let fixturesLeft = 0;
    const allWalls = drawing?.walls || [];
    house.fixtures = [];
    (drawing?.fixtures || []).forEach(f => {
      const level = Number(f.levelId);
      const kind = FIXTURE_WORDS[f.kind] ? f.kind : null;
      const host = f.wallId != null ? wallsById.get(String(f.wallId)) : (f.host ? { ...f.host, levelId: level } : null);
      if (!kind || !host || !host.start || !host.end || (level !== MAIN_FL && level !== UPPER_FL)
        || (level === UPPER_FL && house.type !== 'twoStorey')) { fixturesLeft += 1; return; }
      const run = wallRuns(host);
      let along = Number(f.offset);
      let width = Number(f.width);
      if (kind === 'tub' && f.endWallId) {
        const geo = FG && FG.fixtureGeometry ? FG.fixtureGeometry(allWalls, f, host) : null;
        if (!geo) { fixturesLeft += 1; return; }
        along = (geo.alongStart + geo.alongEnd) / 2;
        width = geo.alongEnd - geo.alongStart;
      }
      const mid = { x: host.start.x + run.dx * along, z: host.start.z + run.dz * along };
      const onG = gLegs && garageWall(host) ? onGarage(mid) : null;
      // (a fixture on the second garage's walls is not in the text yet)
      if (onG && onG.gNo === 2) { fixturesLeft += 1; return; }
      const out = onG ? null : onOutline(legsAt(level), mid);
      const ins = out || onG ? null : onInside(level, mid);
      if (!out && !ins && !onG) { fixturesLeft += 1; return; }
      const rec = { level, kind, widthFt: width, depthFt: Number(f.depth), wall: out ? out.wall : null,
        atFt: onG ? onG.atFt : out ? out.atFt : ins.atFt,
        ...(ins ? { inside: ins.inside, leg: ins.leg } : {}), ...(onG ? { gWall: onG.wall } : {}) };
      if (ins) {
        const side = f.side === -1 ? -1 : 1;
        rec.facing = dirWord(-run.dz * side, run.dx * side);
      }
      if (f.attach === 'left' || f.attach === 'right') rec.attach = f.attach;
      if (kind === 'island' && Number(f.standoff) > 0) rec.offFt = Number(f.standoff);
      if (f.uppers === false) rec.uppers = false;
      if ((kind === 'sinkbase' || kind === 'sink') && f.bowls) rec.bowls = f.bowls;
      if (kind === 'sinkbase' && f.sinkSize) rec.sinkSize = Number(f.sinkSize);
      if ((kind === 'vanity' || kind === 'vanitydrawers') && typeof f.sink === 'boolean') rec.sink = f.sink;
      if (kind === 'island') {
        if (f.sink === 'double') rec.islandSink = 'double';
        if (f.kneeWall !== true) rec.kneeWall = false;
        if (f.overhang && typeof f.overhang === 'object') {
          const own = Object.fromEntries(['front', 'back', 'left', 'right']
            .filter(k => Number.isFinite(Number(f.overhang[k])) && Math.abs(Number(f.overhang[k]) - ISLAND_OVERHANG[k]) > 1 / 192)
            .map(k => [k, Number(f.overhang[k])]));
          if (Object.keys(own).length) rec.overhang = own;
        }
      }
      if (kind === 'cornerbase') rec.corner = f.corner === -1 ? -1 : 1;
      if (kind === 'tub' && f.tapStart === true) rec.tapStart = true;
      house.fixtures.push(rec);
    });
    // ── STAIRS ───────────────────────────────────────────────────────────
    // Each by its top off the outline wall it stands nearest to, inside the
    // house, and the way its first flight runs down.
    house.stairs = [];
    let stairsLeft = 0;
    (drawing?.stairs || []).forEach(st => {
      const level = Number(st.levelId);
      if ((level !== MAIN_FL && level !== UPPER_FL) || (level === UPPER_FL && house.type !== 'twoStorey')
        || !st.start || !st.end || (st.view || 'plan') !== 'plan') { stairsLeft += 1; return; }
      let best = null;
      const sLegs = legsAt(level);
      sLegs.forEach((leg, i) => {
        const f = legFrame(sLegs, i);
        const d = { x: st.start.x - f.from.x, z: st.start.z - f.from.z };
        const at = dot2(d, f.u), inFt = dot2(d, f.n);
        if (at < -1e-6 || at > f.len + 1e-6 || !(inFt > 0)) return;
        if (!best || inFt < best.inFt) best = { wall: i + 1, atFt: at, inFt };
      });
      if (!best) { stairsLeft += 1; return; }
      const rec = { name: null, level, shape: st.shape || 'straight', turn: st.turn === 'left' ? 'left' : 'right', ...best,
        down: dirWord(st.end.x - st.start.x, st.end.z - st.start.z) };
      if (Number.isFinite(Number(st.widthFt))) rec.widthFt = Number(st.widthFt);
      if (Number.isInteger(Number(st.riserCount)) && Number(st.riserCount) > 0) rec.risers = Number(st.riserCount);
      if (st.rail && st.rail !== 'left') rec.rail = st.rail;
      if (rec.shape !== 'straight' && [2, 3].includes(Number(st.winders))) rec.winders = Number(st.winders);
      if (st.use === 'public') rec.use = 'public';
      house.stairs.push(rec);
    });
    [MAIN_FL, UPPER_FL].forEach(level => house.stairs.filter(st => st.level === level).forEach((st, i) => { st.name = `S${i + 1}`; }));
    const deckTags = [];
    // ── DECKS ────────────────────────────────────────────────────────────
    // Each deck floor on a storey, read off its ring as the garage is: the
    // stretch along the house is the house's; the rest, its own edges. Its
    // stairs by the edge they leave and the middle of the stair; its
    // railings by the edges they stand on -- ON OPEN EDGES when they are
    // just what RAIL OPEN EDGES lays.
    const G2 = window.DraftGeometry2D;
    let decksLeft = 0;
    const railsUsed = new Set();
    const postsUsed = new Set();
    const deckHas = (ring, p) => {
      let hit = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
        const a = ring[i], b = ring[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) hit = !hit;
      }
      return hit;
    };
    house.decks = [];
    const deckLevels = house.type === 'twoStorey' ? [MAIN_FL, UPPER_FL] : [MAIN_FL];
    deckLevels.forEach(level => {
      const own = (drawing?.floors || []).filter(f => f && Number(f.levelId) === level && (f.view || 'floor') === 'floor'
        && f.garage !== true && Array.isArray(f.points) && f.points.length >= 3);
      const decks = own.filter(f => f.deck === true
        || (f.deck !== false && G2 && G2.deckFloors && G2.deckFloors([f], drawing?.walls || []).length > 0));
      decks.forEach(floor => {
        const read = garageFromRing(floor.points, legsAt(level));
        if (read.why) { decksLeft += 1; return; }
        const name = `D${house.decks.length + 1}`;
        const dLegs = read.legs;
        const d = { name, level, onWall: read.go.onWall, atFt: read.go.atFt, legs: read.go.legs, dropIn: null, skirt: false, stairs: [], railings: [], posts: [] };
        const drop = Number(floor.deckDropIn);
        if (Number.isFinite(drop) && floor.deckDropIn !== null && floor.deckDropIn !== '' && Math.abs(drop - DECK_DROP_IN) > 1 / 64) d.dropIn = drop;
        if (floor.deckSkirt === true) d.skirt = true;
        // ITS FINISHES, by the material's own colour names.
        const DF = window.DraftDeckFinishes;
        const named = (list, id, hex) => {
          const m = (list || []).find(t => t.id === id);
          const c = m && hex ? m.colours.find(([, h]) => h === String(hex).toLowerCase()) : null;
          return { id, colour: c ? c[0] : null };
        };
        if (DF && floor.deckTop && DECK_TOPS.includes(floor.deckTop)) d.top = named(DF.TOPS, floor.deckTop, DF.topOf(floor).colour);
        if (DF && floor.deckSide && DECK_SIDES.includes(floor.deckSide)) d.sides = named(DF.SIDES, floor.deckSide, DF.sideOf(floor).colour);
        // Where along its own edges a point lies: the edge and the distance.
        const onEdge = p => onOutline(dLegs, p);
        // ITS POSTS: a column on its storey standing on it or on its edge,
        // and the pile under one, which goes with it.
        (drawing?.columns || []).filter(c => c && c.point && Number(c.levelId) === level && (c.view || 'plan') === 'plan').forEach(c => {
          const at = onEdge(c.point);
          if (!at || at.off > 1) return;
          if (!(at.off <= 0.05 || deckHas(floor.points, c.point))) return;
          d.posts.push({ edge: at.wall, atFt: at.atFt });
          postsUsed.add(c);
          (drawing?.columns || []).filter(f => f && f.point && (f.view === 'foundation')
            && Math.hypot(f.point.x - c.point.x, f.point.z - c.point.z) < 0.05).forEach(f => postsUsed.add(f));
        });
        d.posts.sort((a, b) => a.edge - b.edge || a.atFt - b.atFt);
        const stairSpans = new Map();
        (drawing?.deckStairs || []).filter(st => st && st.start && st.dir && Number(st.levelId) === level
          && (st.deckId == null || String(st.deckId) === String(floor.id))).forEach(st => {
          const at = onEdge(st.start);
          if (!at || at.off > 0.1) return;
          const width = Number.isFinite(Number(st.widthIn)) ? Number(st.widthIn) : DECK_STAIR_IN;
          const rec = { edge: at.wall, atFt: at.atFt };
          if (Math.abs(width - DECK_STAIR_IN) > 1 / 32) rec.widthIn = width;
          if (st.risers === 'closed') rec.closed = true;
          // ITS SIDE GUARDS: a railing down each side, from the deck's edge.
          const s = { x: -st.dir.z, z: st.dir.x }, half = width / 24;
          const sides = (drawing?.railings || []).filter(r => r && r.start && r.end && Number(r.levelId) === level && !railsUsed.has(r)
            && [-half, half].some(v => {
              const q = { x: st.start.x + s.x * v, z: st.start.z + s.z * v };
              const rx = r.end.x - r.start.x, rz = r.end.z - r.start.z, rl = Math.hypot(rx, rz);
              return rl > 0.5 && Math.abs((rx * st.dir.x + rz * st.dir.z) / rl) > 0.99 && Math.hypot(r.start.x - q.x, r.start.z - q.z) < 0.5;
            }));
          if (sides.length === 2) { rec.rails = true; sides.forEach(r => railsUsed.add(r)); }
          d.stairs.push(rec);
          stairSpans.set(at.wall, [...(stairSpans.get(at.wall) || []), [at.atFt - width / 24, at.atFt + width / 24]]);
        });
        d.stairs.sort((a, b) => a.edge - b.edge || a.atFt - b.atFt);
        // THE RAILINGS ON ITS EDGES: both ends on one edge.
        const pieces = [];
        (drawing?.railings || []).filter(r => r && r.start && r.end && Number(r.levelId) === level && !railsUsed.has(r)).forEach(r => {
          // By its middle: an end at a corner is on two edges.
          const m = onEdge({ x: (r.start.x + r.end.x) / 2, z: (r.start.z + r.end.z) / 2 });
          if (!m || m.off > 0.1) return;
          const leg = dLegs[m.wall - 1];
          const a = onOutline([leg], r.start), b = onOutline([leg], r.end);
          if (!a || !b || a.off > 0.1 || b.off > 0.1) return;
          a.wall = m.wall;
          railsUsed.add(r);
          const opts = { ...(r.style === 'metal' ? { style: 'metal' } : {}), ...(r.infill === 'glass' ? { glass: true } : {}), ...(r.infill === 'solid' ? { solid: true } : {}),
            ...(Number.isFinite(Number(r.heightIn)) && r.heightIn != null ? { heightIn: Number(r.heightIn) } : {}) };
          pieces.push({ edge: a.wall, from: Math.min(a.atFt, b.atFt), to: Math.max(a.atFt, b.atFt), opts, key: railText(opts) });
        });
        // ON OPEN EDGES: one kind of railing, every edge covered but its stairs.
        const open = pieces.length > 0 && pieces.every(p => p.key === pieces[0].key) && dLegs.every((leg, i) => {
          const len = legLen(leg);
          const runs = pieces.filter(p => p.edge === i + 1).map(p => [p.from, p.to])
            .concat(stairSpans.get(i + 1) || []).sort((x, y) => x[0] - y[0]);
          let reach = 0;
          runs.forEach(([x, y]) => { if (x <= reach + 1 / 12) reach = Math.max(reach, y); });
          return reach >= len - 1 / 12;
        });
        if (open) {
          d.railings.push({ open: true, ...pieces[0].opts });
        } else {
          // A whole edge each, edges with the same railing on one line; a
          // part of one with its FROM and TO.
          const whole = new Map();
          pieces.sort((x, y) => x.edge - y.edge || x.from - y.from).forEach(p => {
            const len = legLen(dLegs[p.edge - 1]);
            if (p.from < 1 / 12 && p.to > len - 1 / 12) {
              if (!whole.has(p.key)) { const r = { edges: [], ...p.opts }; whole.set(p.key, r); d.railings.push(r); }
              whole.get(p.key).edges.push(p.edge);
            } else {
              d.railings.push({ edges: [p.edge], fromFt: p.from, toFt: p.to, ...p.opts });
            }
          });
        }
        house.decks.push(d);
        deckTags.push(...dLegs.map((leg, i) => ({ level, name: `${name}.${i + 1}`, leg, ring: read.ring })));
      });
    });
    // ── FLOOR BEAMS ──────────────────────────────────────────────────────
    // The beams holding up the 2nd floor (the main floor's 'floor' view, as
    // model/12 placeAutoBeam files them) that a drafter or a text put there
    // -- not the build's own rows, not a stair's framing -- each off
    // the outline wall its start is nearest inside, square to the plan, with
    // the posts standing under it.
    const beamsUsed = new Set();
    if (house.type === 'twoStorey') {
      const bLegs = legsAt(MAIN_FL);
      const near = (a, b) => Math.abs(a - b) < 1e-3;
      (drawing?.beams || []).forEach(beam => {
        if (Number(beam.levelId) !== MAIN_FL || beam.view !== 'floor' || beam.auto === true || beam.stairId != null || !beam.start || !beam.end) return;
        const dx = beam.end.x - beam.start.x, dz = beam.end.z - beam.start.z;
        const lenFt = Math.hypot(dx, dz);
        const dir = Object.keys(BEAM_DIRS).find(k => near(BEAM_DIRS[k].x * lenFt, dx) && near(BEAM_DIRS[k].z * lenFt, dz));
        if (!dir || !(lenFt > 0)) return;
        let best = null;
        bLegs.forEach((leg, i) => {
          const f = legFrame(bLegs, i);
          const d = { x: beam.start.x - f.from.x, z: beam.start.z - f.from.z };
          const at = dot2(d, f.u), inFt = dot2(d, f.n);
          if (at < -1e-6 || at > f.len + 1e-6 || inFt < -1e-6) return;
          if (!best || inFt < best.inFt) best = { wall: i + 1, atFt: Math.max(0, at), inFt: Math.max(0, inFt) };
        });
        if (!best) return;
        const u = { x: dx / lenFt, z: dz / lenFt };
        const posts = [];
        (drawing?.columns || []).forEach(c => {
          if (postsUsed.has(c) || Number(c.levelId) !== MAIN_FL || c.view !== 'floor' || !c.point) return;
          const d = { x: c.point.x - beam.start.x, z: c.point.z - beam.start.z };
          const t = dot2(d, u), off = Math.abs(cross2(u, d));
          if (off > 0.1 || t < -0.05 || t > lenFt + 0.05) return;
          postsUsed.add(c);
          posts.push(Math.max(0, Math.min(lenFt, t)));
        });
        beamsUsed.add(beam);
        house.floorBeams = house.floorBeams || [];
        house.floorBeams.push({ name: `BM${house.floorBeams.length + 1}`, level: MAIN_FL, ...best, dir, lenFt,
          mode: beam.mode === 'dropped' ? 'dropped' : 'flush', posts: posts.sort((a, b) => a - b) });
      });
    }
    const railsLeft = (drawing?.railings || []).filter(r => r && !railsUsed.has(r)).length;
    // ── WHAT THIS VERSION LEAVES OUT, SAID ──────────────────────────────
    const count = (n, one, many) => (n ? `${n} ${n === 1 ? one : many}` : null);
    const inside = insideLeft;
    house.notWritten = [
      house.garageMissing ? `the garage (${house.garageMissing})` : null,
      count(inside, 'inside wall that starts off no other wall', 'inside walls that start off no other wall'),
      count(alongside, 'wall drawn along an outside wall but not on the outline', 'walls drawn along the outside walls but not on the outline'),
      count(skipped, 'door or window on a wall not in the text', 'doors and windows on walls not in the text'),
      count(house.roof.ownPitchPieces || 0, 'roof piece with its own pitch', 'roof pieces with their own pitch'),
      count(stairsLeft, 'stair not on a floor in the text', 'stairs not on a floor in the text'),
      count(fixturesLeft, 'fixture on a wall not in the text', 'fixtures on walls not in the text'),
      count(decksLeft, 'deck not against the house', 'decks not against the house'),
      count(railsLeft, 'railing not on a deck edge', 'railings not on a deck edge'),
      count((drawing?.roomTags || []).length, 'room tag', 'room tags'),
      count((drawing?.beams || []).filter(b => !beamsUsed.has(b)).length, 'beam', 'beams'),
      count((drawing?.columns || []).filter(c => !postsUsed.has(c)).length, 'column', 'columns'),
    ].filter(Boolean);
    // WHERE EACH WALL'S NAME GOES ON THE PLAN (the NOTES pad's WALL NUMBERS
    // key): an outline wall's number at its middle, just outside; an inside
    // wall's name at the middle of its first leg.
    const tags = [];
    levels.forEach(level => legsAt(level).forEach((leg, i, all) => {
      const f = legFrame(all, i);
      const mid = { x: (leg.from.x + leg.to.x) / 2, z: (leg.from.z + leg.to.z) / 2 };
      tags.push({ level, name: String(i + 1), at: mid, out: { x: -f.n.x, z: -f.n.z }, outside: true });
    }));
    (gLegs || []).forEach((leg, i) => {
      const mid = { x: (leg.from.x + leg.to.x) / 2, z: (leg.from.z + leg.to.z) / 2 };
      const l = Math.hypot(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
      let o = { x: (leg.to.z - leg.from.z) / l, z: -(leg.to.x - leg.from.x) / l };
      if (ringInside(gRing, { x: mid.x + o.x * 0.05, z: mid.z + o.z * 0.05 })) o = { x: -o.x, z: -o.z };
      tags.push({ level: MAIN_FL, name: `G${i + 1}`, at: mid, out: o, outside: false });
      if (house.garage === 'attachedRoomOver') tags.push({ level: UPPER_FL, name: `G${i + 1}`, at: mid, out: o, outside: false });
    });
    (hLegs || []).forEach((leg, i) => {
      const mid = { x: (leg.from.x + leg.to.x) / 2, z: (leg.from.z + leg.to.z) / 2 };
      const l = Math.hypot(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
      let o = { x: (leg.to.z - leg.from.z) / l, z: -(leg.to.x - leg.from.x) / l };
      if (ringInside(hRing, { x: mid.x + o.x * 0.05, z: mid.z + o.z * 0.05 })) o = { x: -o.x, z: -o.z };
      tags.push({ level: MAIN_FL, name: `H${i + 1}`, at: mid, out: o, outside: false });
    });
    deckTags.forEach(({ level, name, leg, ring: dr }) => {
      const mid = { x: (leg.from.x + leg.to.x) / 2, z: (leg.from.z + leg.to.z) / 2 };
      const l = legLen(leg);
      let o = { x: (leg.to.z - leg.from.z) / l, z: -(leg.to.x - leg.from.x) / l };
      if (ringInside(dr, { x: mid.x + o.x * 0.05, z: mid.z + o.z * 0.05 })) o = { x: -o.x, z: -o.z };
      tags.push({ level, name, at: mid, out: o, outside: false });
    });
    runsBy.forEach((named, level) => named.forEach(r => {
      const a = r.pts[0], b = r.pts[1];
      tags.push({ level, name: r.name, at: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, out: null, outside: false });
    }));
    return { ok: true, house, tags };
  };

  // ── WHAT THE BUILD NEEDS ───────────────────────────────────────────────
  // The fresh file's PROJECT numbers, in the keys PROJECT.html writes (its
  // liveField setters for the HOUSE column): level assemblies, the pour
  // under the sill, the roof's own drawing keys.
  const projectKeep = house => {
    const h = house.heights || {};
    const r = house.roof || {};
    const asm = {};
    const put = (id, key, v) => { if (v != null) { asm[id] = asm[id] || {}; asm[id][key] = v; } };
    put(MAIN_FL, 'wallHeightFt', h.mainWallFt);
    put(MAIN_FL, 'joistDepthIn', h.mainJoistIn);
    put(UPPER_FL, 'wallHeightFt', h.upperWallFt);
    put(UPPER_FL, 'joistDepthIn', h.upperJoistIn);
    // THE CELL IS THE POUR, the stored assembly is the bearing line (PROJECT
    // setHousePourFt): the sill goes on top.
    put(FOUNDATION, 'wallHeightFt', h.fdnWallFt != null ? h.fdnWallFt + 1.5 / 12 : null);
    put(FOUNDATION, 'slabThicknessIn', h.slabIn);
    put(FOUNDATION, 'footingWidthIn', h.footingWidthIn);
    put(FOUNDATION, 'footingDepthIn', h.footingDepthIn);
    // GROUND DOWN TO SLAB: the house stands up out of the ground.
    if (house.ground?.atSlab) put(FOUNDATION, 'groundAtSlab', true);
    const go = house.garage !== 'none' ? house.garageOutline : null;
    const gRow = {};
    if (go?.pitch != null) gRow.roofPitch = go.pitch;
    if (go?.overhangFt != null) gRow.roofOverhangFt = go.overhangFt;
    if (go?.wallFt != null) gRow.mainWallHeightFt = go.wallFt;
    const keep = {
      buildType: house.type,
      garagePlan: house.garage || 'none',
      ...(Object.keys(gRow).length ? { sectionTable: { rows: { attachedGarage: gRow } } } : {}),
      ...(house.name ? { projectInfo: { name: house.name } } : {}),
      ...(Object.keys(asm).length ? { levelAssemblies: asm } : {}),
    };
    if (r.pitch != null) keep.roofPitch = r.pitch;
    if (r.overhangFt != null) keep.roofOverhang = r.overhangFt;
    if (r.sideOverhangFt != null) keep.roofSideOverhang = r.sideOverhangFt;
    if (r.heelIn != null) keep.roofHeelIn = r.heelIn;
    return keep;
  };
  // The TURTLE table the build walks: the text's rows, in lengths its
  // calculator reads.
  const turtleRows = house => house.outline.map(row => ({ dir: row.dir, dist: turtleDist(row.ft) }));

  const api = Object.freeze({
    HEAD, MAIN_FL, UPPER_FL, BUILDS, TYPES,
    parse, write, fromDrawing, projectKeep, ringMinus, porchRing, canopyRing, turtleRows, walkOutline, spin, turnOf, frontOfTurn, turnOfFront, FRONTS,
    onOutline, legOfWall, roofEdgeOver, legsOfRing, clockwiseFromFrontRight, cleanRing, houseOutlineOf, houseRoofsOf,
    garageOutlineOf, garageFromRing, wallsUnderEdge, carriesLeg, garageRing, GARAGES, FIXTURE_WORDS,
    feetOf, inchesOf, sizeOf, turtleDist, insideLines, insideRunsOf, thickOf, INSIDE_TYPE, beamEnds,
  });
  window.DraftHouseText = api;
})();
}
