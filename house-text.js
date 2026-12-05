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
// walls. Inside walls, stairs, fixtures, decks and garages come later, one
// section at a time (jb's way for inside walls: the ones that touch an
// outside wall first, numbered going round clockwise the way the dims are
// measured, then the free-standing ones). The writer says what it left out.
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
  const SECTIONS = ['OUTLINE', 'HEIGHTS', 'ROOF', 'DOORS', 'WINDOWS'];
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

  // WALL n AT d [SILL s] -- shared by doors and windows.
  const placeOf = (rest, say) => {
    const m = rest.match(/\bWALL\s+(\d+)\s+AT\s+(.+?)(?=\s+SILL\b|\s+(?:SINGLE|DOUBLE|TRIPLE|EXT|INT)\b|$)/i);
    if (!m) { say('say which wall and how far along it, like WALL 1 AT 8\'-0"'); return null; }
    const at = feetOf(m[2]);
    if (at == null || at < 0) { say(`cannot read the distance "${m[2]}"`); return null; }
    return { wall: Number(m[1]), atFt: at };
  };

  const parse = text => {
    const errors = [];
    const house = {
      name: null, type: null, garage: 'none', front: 'E', outline: [], heights: {}, roof: {},
      doors: null, windows: null,
    };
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
      if (SECTIONS.includes(up)) {
        section = up;
        if (up === 'DOORS') house.doors = house.doors || [];
        if (up === 'WINDOWS') house.windows = house.windows || [];
        return;
      }
      const top = up.match(/^(NAME|TYPE|GARAGE|FRONT)\b\s*(.*)$/);
      if (top) {
        const value = line.slice(top[1].length).trim();
        if (top[1] === 'NAME') { house.name = value || null; return; }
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
        say('a garage is not in the house text yet -- GARAGE NONE for now');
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
      if (section === 'DOORS' || section === 'WINDOWS') {
        let rest = line;
        let level = MAIN_FL;
        const floor = rest.match(/^(2ND FL|2ND FLOOR|2ND|MAIN FL|MAIN FLOOR|MAIN)\s+/i);
        if (floor) { level = /^2/.test(floor[1]) ? UPPER_FL : MAIN_FL; rest = rest.slice(floor[0].length); }
        let kind = null;
        if (section === 'DOORS') {
          const k = rest.match(/^(EXT|INT)\s+/i);
          kind = k ? k[1].toLowerCase() : 'ext';
          if (k) rest = rest.slice(k[0].length);
        }
        const sm = rest.match(/^(.+?\s*[xX×]\s*\S+(?:\s+\d+\/\d+"?)?)\s+(?=WALL\b)/i);
        const size = sm ? sizeOf(sm[1]) : null;
        if (!size) { say(`start with the size, width X height, like ${section === 'DOORS' ? 'EXT 36" X 80"' : '48" X 48"'}`); return; }
        const at = placeOf(rest, say);
        if (!at) return;
        const sill = rest.match(/\bSILL\s+(.+?)(?=\s+(?:SINGLE|DOUBLE|TRIPLE)\b|$)/i);
        const casement = (rest.match(/\b(SINGLE|DOUBLE|TRIPLE)\b/i) || [])[1];
        const item = { level, widthFt: size.w / 12, heightFt: size.h / 12, wall: at.wall, atFt: at.atFt, line: n };
        if (section === 'DOORS') {
          house.doors.push({ ...item, kind });
          return;
        }
        let sillFt = 3;
        if (sill) {
          sillFt = feetOf(sill[1]);
          if (sillFt == null || sillFt < 0) { say(`cannot read the sill "${sill[1]}"`); return; }
        }
        house.windows.push({ ...item, sillFt, casement: casement ? casement.toLowerCase() : 'single' });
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
    const walls = house.outline.length;
    if (house.roof.gables) {
      house.roof.gables.forEach(k => {
        if (k < 1 || k > walls) errors.push({ line: house.roof.gableLine, text: '', why: `there is no wall ${k} -- the outline has ${walls}` });
      });
    }
    [...(house.roof.wallOverhangFt || []), ...(house.roof.wallHeelIn || [])].forEach(o => {
      if (o.wall < 1 || o.wall > walls) errors.push({ line: o.line, text: '', why: `there is no wall ${o.wall} -- the outline has ${walls}` });
    });
    // EVERY OPENING ON A WALL THAT IS THERE, AND INSIDE IT.
    const fits = (list, what) => (list || []).forEach(o => {
      if (o.wall < 1 || o.wall > walls) { errors.push({ line: o.line, text: '', why: `there is no wall ${o.wall} -- the outline has ${walls}` }); return; }
      if (o.level === UPPER_FL && house.type === 'bungalow') { errors.push({ line: o.line, text: '', why: 'a BUNGALOW has no 2ND FL' }); return; }
      const len = house.outline[o.wall - 1].ft;
      if (o.atFt - o.widthFt / 2 < -1e-6 || o.atFt + o.widthFt / 2 > len + 1e-6) {
        errors.push({ line: o.line, text: '', why: `that ${what} runs off wall ${o.wall}, which is ${ftIn(len)} long (AT is to the middle of the ${what})` });
      }
    });
    fits(house.doors, 'door');
    fits(house.windows, 'window');
    // AND NO TWO ON TOP OF EACH OTHER.
    const all = [...(house.doors || []), ...(house.windows || [])];
    all.forEach((a, i) => all.slice(i + 1).forEach(b => {
      if (a.level !== b.level || a.wall !== b.wall) return;
      if (Math.abs(a.atFt - b.atFt) < (a.widthFt + b.widthFt) / 2 - 1e-6) {
        errors.push({ line: b.line, text: '', why: `this one overlaps the one on line ${a.line}` });
      }
    }));
    errors.sort((a, b) => a.line - b.line);
    return errors.length ? { ok: false, errors, house } : { ok: true, errors: [], house, walk };
  };

  // ── WRITING ────────────────────────────────────────────────────────────
  const pad = (s, n) => (s.length >= n ? `${s} ` : s + ' '.repeat(n - s.length));
  const write = house => {
    const out = [HEAD];
    out.push(`${pad('NAME', 10)}${house.name || 'NEW HOUSE'}`);
    out.push(`${pad('TYPE', 10)}${TYPES[house.type] || 'BUNGALOW'}`);
    out.push(`${pad('GARAGE', 10)}${GARAGES[house.garage] || 'NONE'}`);
    out.push(`${pad('FRONT', 10)}${house.front || 'E'}   (the way the front faces; N is up on the plan)`);
    out.push('');
    out.push('OUTLINE  (outside face of the walls, clockwise from the front right corner)');
    house.outline.forEach((row, i) => out.push(`${pad(String(i + 1), 4)}${pad(row.dir, 10)}${ftIn(row.ft)}`));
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
      groups.forEach((ws, k) => out.push(`${pad(word, 15)}${k}  ON ${ws.sort((a, b) => a - b).join(' ')}`));
    };
    if ((r.wallOverhangFt || []).length || (r.wallHeelIn || []).length) out.push('(the walls named after ON have their own)');
    byValue(r.wallOverhangFt, ftIn, 'OVERHANG');
    byValue(r.wallHeelIn, inch, 'RAISE HEEL');
    const floorWord = o => (o.level === UPPER_FL ? '2ND FL  ' : '');
    const doorsOrdered = (house.doors || []).slice().sort((a, b) => a.level - b.level || a.wall - b.wall || a.atFt - b.atFt);
    const winsOrdered = (house.windows || []).slice().sort((a, b) => a.level - b.level || a.wall - b.wall || a.atFt - b.atFt);
    out.push('', 'DOORS  (AT is from the wall\'s start corner to the middle of the door)');
    doorsOrdered.forEach(d => out.push(`${floorWord(d)}${d.kind === 'int' ? 'INT' : 'EXT'}  ${inch(d.widthFt * 12)} X ${inch(d.heightFt * 12)}  WALL ${d.wall}  AT ${ftIn(d.atFt)}`));
    out.push('', 'WINDOWS  (width X height, SILL is floor to bottom of window)');
    winsOrdered.forEach(w => out.push(`${floorWord(w)}${inch(w.widthFt * 12)} X ${inch(w.heightFt * 12)}  WALL ${w.wall}  AT ${ftIn(w.atFt)}  SILL ${ftIn(w.sillFt)}${w.casement && w.casement !== 'single' ? `  ${w.casement.toUpperCase()}` : ''}`));
    if (Array.isArray(house.notWritten) && house.notWritten.length) {
      out.push('', `(NOT IN THIS TEXT YET: ${house.notWritten.join(', ')})`);
    }
    return out.join('\n') + '\n';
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
  const houseOutlineOf = drawing => {
    const list = (drawing?.outlines || []).filter(o => o && Number(o.levelId) === MAIN_FL
      && o.garage !== true && o.site !== true && Array.isArray(o.points) && o.points.length >= 3);
    if (!list.length) return null;
    return list.slice().sort((a, b) => Math.abs(areaOf(b.points)) - Math.abs(areaOf(a.points)))[0];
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
    const legs = legsOfRing(ring);
    const house = {
      name: drawing?.projectInfo?.name || null,
      type: drawing?.buildType || 'bungalow',
      garage: drawing?.garagePlan || 'none',
      front: frontOfTurn(turn),
      outline: legs.map(leg => {
        const dx = leg.to.x - leg.from.x, dz = leg.to.z - leg.from.z;
        return { dir: T().directionText(Math.atan2(-dz, dx) * 180 / Math.PI), ft: Math.hypot(dx, dz) };
      }),
      heights: {}, roof: {}, doors: [], windows: [], notWritten: [],
    };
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
    // ── ROOF ────────────────────────────────────────────────────────────
    // READ OFF THE ROOFS THEMSELVES, NOT THE PROJECT PAGE (jb, 5 Dec 2026:
    // "the overhang says 0, but the roofs are actually 6inch"). A roof
    // shaped on the ROOF panel keeps its own overhang per edge, its own
    // pitch and its own raised heel; the PROJECT numbers are only what a
    // fresh build starts from. The PROJECT numbers stand only when there
    // is no roof to read.
    const roofNums = LA.projectRoofFor(drawing, 'house', house.type);
    const roofs = houseRoofsOf(drawing);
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
    // ── DOORS AND WINDOWS ON THE OUTSIDE WALLS ──────────────────────────
    const wallsById = new Map((drawing?.walls || []).map(w => [String(w.id), w]));
    let skipped = 0;
    (drawing?.fenestrations || []).forEach(f => {
      const level = Number(f.levelId);
      if (level !== MAIN_FL && level !== UPPER_FL) { skipped += 1; return; }
      if (level === UPPER_FL && house.type !== 'twoStorey') { skipped += 1; return; }
      if (f.garage === true) { skipped += 1; return; }
      const wall = wallsById.get(String(f.wallId));
      if (!wall || !wall.start || !wall.end) { skipped += 1; return; }
      const run = wallRuns(wall);
      const mid = { x: wall.start.x + run.dx * Number(f.offset), z: wall.start.z + run.dz * Number(f.offset) };
      const at = onOutline(legs, mid);
      if (!at) { skipped += 1; return; }
      const width = Number(f.width);
      const head = Number(f.headHeight);
      if (f.type === 'door') {
        const fromFloor = Number(f.fromFloor) || 0;
        house.doors.push({ level, kind: f.doorType === 'int' ? 'int' : 'ext', widthFt: width, heightFt: head - fromFloor, wall: at.wall, atFt: at.atFt });
      } else {
        const sill = Number(f.sillHeight) || 0;
        house.windows.push({ level, widthFt: width, heightFt: head - sill, sillFt: sill, wall: at.wall, atFt: at.atFt, casement: f.casement || 'single' });
      }
    });
    // ── WHAT THIS VERSION LEAVES OUT, SAID ──────────────────────────────
    const count = (n, one, many) => (n ? `${n} ${n === 1 ? one : many}` : null);
    const onLegs = w => w && w.start && w.end && onOutline(legs, w.start) && onOutline(legs, w.end)
      && onOutline(legs, w.start).wall === onOutline(legs, w.end).wall;
    const inside = (drawing?.walls || []).filter(w => (Number(w.levelId) === MAIN_FL || Number(w.levelId) === UPPER_FL)
      && (w.view || 'plan') === 'plan' && !onLegs(w)).length;
    house.notWritten = [
      house.garage !== 'none' ? 'the garage' : null,
      count(inside, 'inside wall', 'inside walls'),
      count(skipped, 'door or window not on an outside wall', 'doors and windows not on an outside wall'),
      count(house.roof.ownPitchPieces || 0, 'roof piece with its own pitch', 'roof pieces with their own pitch'),
      count((drawing?.stairs || []).length, 'stair', 'stairs'),
      count((drawing?.fixtures || []).length, 'fixture', 'fixtures'),
      count((drawing?.roomTags || []).length, 'room tag', 'room tags'),
      count((drawing?.beams || []).length, 'beam', 'beams'),
      count((drawing?.columns || []).length, 'column', 'columns'),
    ].filter(Boolean);
    return { ok: true, house };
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
    const keep = {
      buildType: house.type,
      garagePlan: 'none',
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
    parse, write, fromDrawing, projectKeep, turtleRows, walkOutline, spin, turnOf, frontOfTurn, turnOfFront, FRONTS,
    onOutline, roofEdgeOver, legsOfRing, clockwiseFromFrontRight, cleanRing, houseOutlineOf, houseRoofsOf,
    feetOf, inchesOf, sizeOf, turtleDist,
  });
  window.DraftHouseText = api;
})();
}
