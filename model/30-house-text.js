// MODEL.html's page script, part 30: HOUSE TEXT on the NOTES pad.
//
// jb, 4 Dec 2026: "a text file description (with the dimensions in the text)
// that outlines how to build the house ... drop into the NOTEPAD area and get
// the program to build the house based on the text file" -- "like a text file
// description of the house that we could copy and recreate the house".
//
// Two keys at the foot of the NOTES pad:
//   HOUSE TO TEXT    writes the open house onto a NOTES page (an empty one,
//                    or the one showing when it is empty).
//   BUILD FROM TEXT  reads the page showing. Every line is checked first; a
//                    text with a mistake builds nothing and lists each one
//                    by line under the pad. A clean text starts a NEW
//                    drawing (NEW's own save question first), sets the
//                    PROJECT numbers, walks the outline as a TURTLE HOUSE --
//                    which builds the autohouse on the close, as it always
//                    has -- and the GARAGE OUTLINE as a second walk, the
//                    garage loop -- then sets the gables and puts the doors
//                    and windows where the text says.
//
// house-text.js holds the text's rules (pure, proto/house-text-harness.js).
// Loaded after part 29 and sharing the page's scope: drawing, newDrawing,
// restorePickFromFile, turtlePages, turtleDraw, editRoofs, sayOnStrip ...

(() => {
  const HT = () => window.DraftHouseText;
  const saveBtn = document.querySelector('[data-house-text-write]');
  const buildBtn = document.querySelector('[data-house-text-build]');
  const errorBox = document.querySelector('[data-house-text-errors]');
  if (!saveBtn || !buildBtn || !errorBox) return;

  const tagsBtn = document.querySelector('[data-house-text-tags]');

  // ── WALL NUMBERS ON THE PLAN (jb, 5 Dec 2026: "sure") ───────────────────
  //
  // Each wall's name as HOUSE TO TEXT writes it -- 1, 2 ... round the
  // outline, A1, B1 ... inside -- so a line of the text can be found on the
  // plan. A mistake BUILD FROM TEXT lists lights the walls its line names in
  // red, and turns the numbers on to show them.
  let tagsOn = false;
  let red = new Set();
  let tagCache = { key: null, tags: [] };
  // Own colours, not the skin's: the NIGHT skin's accent is already red.
  const TAG_RED = '#d32f2f';
  const TAG_BLUE = '#2b6cb0';
  const tagKey = () => {
    if (!drawing) return 'none';
    let sum = 0;
    (drawing.walls || []).forEach(w => { if (w.start && w.end) sum += w.start.x * 3 + w.start.z * 5 + w.end.x * 7 + w.end.z * 11 + Number(w.levelId); });
    (drawing.outlines || []).forEach(o => (o.points || []).forEach(p => { sum += p.x * 13 + p.z * 17; }));
    return `${(drawing.walls || []).length}:${(drawing.outlines || []).length}:${Number(drawing.planTurn) || 0}:${sum.toFixed(4)}`;
  };
  const tagsNow = () => {
    const key = tagKey();
    if (tagCache.key !== key) {
      let tags = [];
      try { const read = HT().fromDrawing(drawing); tags = read.ok ? read.tags : []; } catch (err) { tags = []; }
      tagCache = { key, tags };
    }
    return tagCache.tags;
  };
  const paintTags = () => {
    if (!tagsOn || !drawing) return;
    const level = Number(activeLevelId());
    const tags = tagsNow().filter(t => (t.outside ? (level === MAIN_FL || level === UPPER_FL || level === 1) && t.level === (level === UPPER_FL ? UPPER_FL : MAIN_FL) : t.level === level));
    if (!tags.length) return;
    ctx.save();
    ctx.font = '600 11px "Barlow Condensed", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    tags.forEach(t => {
      const s = toS(t.at);
      const x = s.x + (t.out ? t.out.x * 16 : 0), y = s.y + (t.out ? t.out.z * 16 : 0);
      const lit = red.has(`${t.level}:${t.name}`);
      const w = Math.max(18, ctx.measureText(t.name).width + 8);
      const h = lit ? 9 : 8;
      const ww = lit ? w + 4 : w;
      ctx.fillStyle = lit ? TAG_RED : TAG_BLUE;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - ww / 2, y - h, ww, h * 2, 4); else ctx.rect(x - ww / 2, y - h, ww, h * 2);
      ctx.fill();
      if (lit) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.fillStyle = '#ffffff';
      ctx.fillText(t.name, x, y + 0.5);
    });
    ctx.restore();
  };
  const setTags = on => {
    tagsOn = on;
    if (tagsBtn) tagsBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    paint();
  };
  if (tagsBtn) tagsBtn.addEventListener('click', () => setTags(!tagsOn));
  // THE WALLS A LINE OF THE TEXT NAMES: an outline row is its own wall;
  // WALL n, WALL A2, OFF A3 and ON 2 4 name others; an inside row is its
  // own name too. Walls on a 2ND FL line are the 2ND FL's.
  const SECT = ['OUTLINE', 'HEIGHTS', 'ROOF', 'GARAGE OUTLINE', 'DOORS', 'WINDOWS', 'FIXTURES', 'DECKS', 'STAIRS', 'INSIDE WALLS', 'FREE WALLS'];
  const wallsNamedBy = (text, lineNos) => {
    const lit = new Set();
    const want = new Set(lineNos);
    let section = null, row = 0, grow = 0;
    String(text || '').replace(/\r/g, '').split('\n').forEach((raw, i) => {
      const line = raw.replace(/\([^)]*\)/g, ' ').replace(/#.*$/, '').replace(/\s+/g, ' ').trim();
      const up = line.toUpperCase();
      if (SECT.includes(up)) { section = up; return; }
      if (!line) return;
      if (section === 'OUTLINE') row += 1;
      const gLeg = section === 'GARAGE OUTLINE' && !/^(ON|WALL|WALLS|PITCH|OVERHANG)\b/.test(up);
      if (gLeg) grow += 1;
      if (!want.has(i + 1)) return;
      const level = /^2ND\b/.test(up) ? UPPER_FL : MAIN_FL;
      const both = n => { lit.add(`${MAIN_FL}:${n}`); lit.add(`${UPPER_FL}:${n}`); };
      const name = n => (/^\d+$/.test(n) ? both(n) : lit.add(`${level}:${n.split('.')[0]}`));
      if (section === 'OUTLINE') { both(String(row)); return; }
      if (section === 'GARAGE OUTLINE' && gLeg) {
        lit.add(`${MAIN_FL}:G${grow}`); lit.add(`${UPPER_FL}:G${grow}`);
        return;
      }
      if (section === 'DECKS') {
        const own = up.replace(/^(2ND FL|2ND FLOOR|2ND|MAIN FL|MAIN FLOOR|MAIN)\s+/, '').match(/^(D\d+)\b/);
        if (own) for (let k = 1; k <= 24; k += 1) both(`${own[1]}.${k}`);
      }
      if (section === 'INSIDE WALLS' || section === 'FREE WALLS') {
        const own = up.replace(/^(2ND FL|2ND FLOOR|2ND|MAIN FL|MAIN FLOOR|MAIN)\s+/, '').match(/^([A-Z]\d+)\b/);
        if (own) lit.add(`${level}:${own[1]}`);
      }
      (up.match(/\bWALL\s+(\d+|[A-Z]\d+(?:\.\d+)?)/g) || []).forEach(m => name(m.replace(/^WALL\s+/, '')));
      (up.match(/\bOFF\s+([A-Z]\d+)/g) || []).forEach(m => name(m.replace(/^OFF\s+/, '')));
      const on = up.match(/\bON\s+([\d\s,&]+)$/);
      if (on) on[1].split(/[\s,&]+/).filter(Boolean).forEach(n => both(n));
    });
    return lit;
  };

  const showErrors = (list, text) => {
    errorBox.textContent = '';
    red = new Set();
    if (!list || !list.length) { errorBox.hidden = true; if (tagsOn) paint(); return; }
    red = wallsNamedBy(text, list.map(e => e.line).filter(Boolean));
    const shown = red.size && tagsNow().some(t => red.has(`${t.level}:${t.name}`));
    if (shown && !tagsOn) setTags(true); else paint();
    const head = document.createElement('div');
    head.className = 'np-house-errors-head';
    head.textContent = `BUILD FROM TEXT: ${list.length} MISTAKE${list.length === 1 ? '' : 'S'}, NOTHING BUILT${shown ? ' -- THE WALLS THEY NAME ARE RED ON THE PLAN' : ''}`;
    errorBox.append(head);
    list.slice(0, 12).forEach(e => {
      const row = document.createElement('div');
      row.dataset.houseTextError = String(e.line || 0);
      row.textContent = e.line ? `LINE ${e.line}: ${e.why}` : e.why;
      errorBox.append(row);
    });
    if (list.length > 12) {
      const more = document.createElement('div');
      more.textContent = `... and ${list.length - 12} more`;
      errorBox.append(more);
    }
    errorBox.hidden = false;
  };

  // ── HOUSE TO TEXT ──────────────────────────────────────────────────────
  // ONTO THE PAGE SHOWING IF IT IS EMPTY, else the first empty page; with all
  // five written it asks before writing over the one showing.
  saveBtn.addEventListener('click', () => {
    showErrors(null);
    if (!drawing) return;
    const read = HT().fromDrawing(drawing);
    if (!read.ok) { sayOnStrip(`HOUSE TO TEXT: ${read.why}`); return; }
    const text = HT().write(read.house);
    let page = notesPages[notesPage] ? notesPages.findIndex(t => !t) : notesPage;
    if (page < 0) {
      if (!window.confirm(`All five NOTES pages have writing on them. Write the house over page ${notesPage + 1}?`)) return;
      page = notesPage;
    }
    notesPages[page] = text.slice(0, NOTES_MAX);
    notesTurnTo(page);
    notesChanged();
    syncPageKeys();
    const left = read.house.notWritten.length ? ` Not in the text yet: ${read.house.notWritten.join(', ')}.` : '';
    sayOnStrip(`HOUSE TO TEXT: written on NOTES page ${page + 1}.${left}`);
  });

  // ── BUILD FROM TEXT ────────────────────────────────────────────────────
  const MAIN_FL = 3, UPPER_FL = 5, BASEMENT = 1;
  const HTG = () => window.DraftGeometry2D;
  // THE WALLS A FLOOR'S LINES HANG ON: its plan's own walls, and on the
  // BASEMENT the foundation walls too -- they are its outside walls.
  const onFloorPlan = (wall, levelId) => {
    const v = wall.view || 'plan';
    return v === 'plan' || (Number(levelId) === BASEMENT && v === 'foundation');
  };
  // THE FLOORS THE TEXT SPEAKS FOR: the main floor, the 2nd on a 2 STOREY,
  // the BASEMENT when any of these lines is on it.
  const textFloorsOf = (house, list) => [
    ...(house.type === 'twoStorey' ? [MAIN_FL, UPPER_FL] : [MAIN_FL]),
    ...((list || []).some(o => o.level === BASEMENT) ? [BASEMENT] : []),
  ];
  // THE WALL ON THIS FLOOR THAT HOLDS THIS POINT OF AN OUTLINE WALL, and how
  // far along it the point is.
  const hostAt = (levelId, leg, p, widthFt) => {
    const dx = leg.to.x - leg.from.x, dz = leg.to.z - leg.from.z;
    const len = Math.hypot(dx, dz);
    let best = null;
    (drawing.walls || []).forEach(wall => {
      if (Number(wall.levelId) !== levelId || !onFloorPlan(wall, levelId) || !wall.start || !wall.end) return;
      const wx = wall.end.x - wall.start.x, wz = wall.end.z - wall.start.z;
      const wl = Math.hypot(wx, wz);
      if (!(wl > 1e-6) || Math.abs(wx * dz - wz * dx) / (wl * len) > 1e-3) return;
      const t = ((p.x - wall.start.x) * wx + (p.z - wall.start.z) * wz) / wl;
      const off = Math.abs((p.x - wall.start.x) * wz - (p.z - wall.start.z) * wx) / wl;
      if (off > 0.25 || t - widthFt / 2 < -1e-6 || t + widthFt / 2 > wl + 1e-6) return;
      if (!best || off < best.off) best = { wall, offset: t, off };
    });
    return best;
  };
  // THE TEXT'S INSIDE WALLS, in place of the autohouse's own: drawn as the
  // drafter's own are (model/07 commitWall), middle line, PROJECT heights.
  // Returns where each named wall stands, for the doors hung on them.
  // ON THE 2ND FLOOR, ITS OWN OUTLINE'S WALLS when the text gives it one
  // (`legs.up`); everywhere else the main floor's.
  const legsOn = (legs, level) => (Number(level) === UPPER_FL && legs.up ? legs.up : legs);
  const basementWallFt = () => {
    const LA = window.DraftLevelAssembly;
    const ft = LA.levelAssemblyFor(drawing.levelAssemblies, BASEMENT).wallHeightFt - LA.SILL_PLATE_IN / 12;
    return Math.round(ft * 1e6) / 1e6;
  };
  const placeInside = (house, legs, gLegs = null) => {
    if (!Array.isArray(house.inside)) return { placed: new Map(), missed: [] };
    const levels = textFloorsOf(house, house.inside);
    const outside = w => HT().legOfWall(legsOn(legs, w.levelId), w) != null || carriesLeg(legsOn(legs, w.levelId), w);
    // THE ROOM OVER THE GARAGE KEEPS ITS WALLS -- its end wall across the
    // garage too, which is on no garage wall: every wall on an outline of
    // its own level is an outside wall.
    const ringLegs = level => (drawing.outlines || []).filter(o => Number(o.levelId) === level && Array.isArray(o.points))
      .flatMap(o => o.points.map((p, i) => ({ from: p, to: o.points[(i + 1) % o.points.length] })));
    const onRing = w => HT().legOfWall(ringLegs(Number(w.levelId)), w) != null;
    (drawing.walls || []).filter(w => levels.includes(Number(w.levelId)) && (w.view || 'plan') === 'plan'
      && w.body !== 'garage' && !outside(w) && !(gLegs && HT().legOfWall(gLegs, w) != null) && !onRing(w)).forEach(w => deleteWall(w));
    const WTk = window.DraftWallTypes;
    const extThickFt = (n, level) => {
      const g = typeof n === 'string' ? Number(n.slice(1)) : null;
      const w = (drawing.walls || []).find(x => Number(x.levelId) === level && (x.view || 'plan') === (level === BASEMENT ? 'foundation' : 'plan')
        && (g == null ? HT().legOfWall(legsOn(legs, level), x) === n : !!gLegs && HT().legOfWall(gLegs, x) === g));
      return w && WTk?.wallThicknessFt ? WTk.wallThicknessFt(w) : 5.5 / 12;
    };
    const { placed, missed } = HT().insideLines(house, legs, extThickFt, gLegs, legs.up || null);
    placed.forEach(p => p.pts.slice(1).forEach((b, k) => {
      commitWall({ x: p.pts[k].x, y: 0, z: p.pts[k].z }, { x: b.x, y: 0, z: b.z },
        { refLine: 'center', levelId: p.level, view: 'plan', wallType: p.wallType,
          // ON THE BASEMENT, as tall as the foundation's pour, not the flat
          // 8'-0" a hand-drawn basement wall gets.
          ...(p.level === BASEMENT ? { topHeight: basementWallFt() } : {}) });
    }));
    return { placed, missed: missed.map(r => r.line) };
  };
  // A WALL RUN ON THROUGH TWO OUTLINE WALLS IN ONE LINE (the app joins
  // them into one wall) is still an outline wall.
  const carriesLeg = (list, w) => HT().carriesLeg(list || [], w);
  const placeOpenings = (house, legs, inside = new Map(), gLegs = null, hLegs = null) => {
    if (house.doors == null && house.windows == null) return [];
    // THE AUTOHOUSE'S OWN COME OFF the outside walls the text speaks for, so
    // the text's are the only ones there -- the garage's walls too, when the
    // text has a garage: its overhead doors are in the text's DOORS.
    const basement = [...(house.doors || []), ...(house.windows || [])].some(o => o.level === BASEMENT);
    const onOutside = new Set((drawing.walls || []).filter(w => (Number(w.levelId) === MAIN_FL || Number(w.levelId) === UPPER_FL
      || (basement && Number(w.levelId) === BASEMENT && (w.view || 'plan') === 'foundation'))
      && (HT().legOfWall(legsOn(legs, w.levelId), w) != null || carriesLeg(legsOn(legs, w.levelId), w) || (gLegs && (w.body === 'garage' || HT().legOfWall(gLegs, w) != null))))
      .map(w => String(w.id)));
    drawing.fenestrations = (drawing.fenestrations || []).filter(f => (!gLegs && f.garage === true) || !onOutside.has(String(f.wallId)));
    const missed = [];
    const put = (o, type) => {
      let leg = legsOn(legs, o.level)[o.wall - 1];
      if (o.gWall) {
        const own = o.gNo === 2 ? hLegs : gLegs;
        leg = own && own[o.gWall - 1];
        if (!leg) { missed.push(o.line); return; }
      }
      if (o.inside) {
        const w = inside.get(`${o.level}:${o.inside}`);
        if (!w || !w.pts[o.leg]) { missed.push(o.line); return; }
        leg = { from: w.pts[o.leg - 1], to: w.pts[o.leg] };
      }
      const len = Math.hypot(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
      const u = o.atFt / len;
      const p = { x: leg.from.x + (leg.to.x - leg.from.x) * u, z: leg.from.z + (leg.to.z - leg.from.z) * u };
      const host = hostAt(o.level, leg, p, o.widthFt);
      if (!host) { missed.push(o.line); return; }
      const sill = type === 'door' ? 0 : o.sillFt;
      const overhead = type === 'door' && o.kind === 'overhead';
      drawing.fenestrations.push({
        id: newDrawingItemId('fenestration'),
        wallId: host.wall.id,
        levelId: o.level,
        view: host.wall.view || 'plan',
        type,
        layer: type === 'door' ? 'A-DOOR' : 'A-GLAZ',
        offset: host.offset,
        width: o.widthFt,
        sillHeight: sill,
        headHeight: sill + o.heightFt,
        casement: type === 'window' ? (o.casement || 'single') : null,
        // SLOPED 48" LEFT (jb, 11 Dec 2026): the low shoulder, on the jamb
        // that is on that side seen from outside.
        ...(type === 'window' && o.sloped ? (() => {
          const FL = window.DraftFenLabels;
          let outline = null;
          try { outline = houseOutlineOn(o.level); } catch (e) { outline = null; }
          const leftEnd = FL && FL.outsideLeftEnd ? FL.outsideLeftEnd(host.wall, host.offset, outline,
            (drawing.walls || []).filter(w => Number(w.levelId) === Number(o.level))) : 'start';
          const rightEnd = leftEnd === 'start' ? 'end' : 'start';
          return { rakeLow: sill + Math.min(o.sloped.lowFt, o.heightFt), rakeLowEnd: o.sloped.side === 'left' ? leftEnd : rightEnd };
        })() : {}),
        garage: overhead,
        ...(overhead ? { doorType: 'garage', doorStyle: 'overhead' }
          : type === 'door' ? { doorType: o.kind === 'int' ? 'int' : 'ext', doorStyle: o.style || 'single' } : {}),
        auto: false,
      });
    };
    (house.doors || []).forEach(o => put(o, 'door'));
    (house.windows || []).forEach(o => put(o, 'window'));
    return missed;
  };
  // THE BASEMENT GARAGE BAYS (jb, 11 Dec 2026: the ground floor parking of a
  // house up on piers): each a GARAGE room tag on the BASEMENT (WALLS) plan,
  // its box off the outside wall's face, AT along the wall, WIDE along it
  // and DEEP into the house. The doors are the text's own OVERHEAD lines.
  const placeBasementGarages = (house, legs) => {
    (house.basementGarages || []).forEach(g => {
      const leg = legs[g.wall - 1];
      if (!leg) return;
      const ring = legs.map(l => l.from);
      const len = Math.hypot(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
      const u = { x: (leg.to.x - leg.from.x) / len, z: (leg.to.z - leg.from.z) / len };
      let n = { x: -u.z, z: u.x };
      const mid = { x: leg.from.x + u.x * (g.atFt + g.wideFt / 2), z: leg.from.z + u.z * (g.atFt + g.wideFt / 2) };
      if (!ringHas(ring, { x: mid.x + n.x * 0.75, z: mid.z + n.z * 0.75 })) n = { x: -n.x, z: -n.z };
      const a = { x: leg.from.x + u.x * g.atFt, z: leg.from.z + u.z * g.atFt };
      const b = { x: a.x + u.x * g.wideFt, z: a.z + u.z * g.wideFt };
      const r = v => Math.round(v * 1e6) / 1e6;
      const box = [a, b, { x: b.x + n.x * g.deepFt, z: b.z + n.z * g.deepFt }, { x: a.x + n.x * g.deepFt, z: a.z + n.z * g.deepFt }]
        .map(p => ({ x: r(p.x), z: r(p.z) }));
      drawing.roomTags = drawing.roomTags || [];
      const ids = drawing.roomTags.map(t => Number(t.id)).filter(Number.isInteger);
      const id = Math.max(0, ...ids, (Number(drawing.nextRoomTagId) || 1) - 1) + 1;
      drawing.nextRoomTagId = id + 1;
      drawing.roomTags.push({
        id, levelId: BASEMENT, view: 'plan', name: 'GARAGE',
        at: { x: r((box[0].x + box[2].x) / 2), z: r((box[0].z + box[2].z) / 2) },
        areaSqFt: g.wideFt * g.deepFt, underMin: false, stamped: true, layer: ROOM_TAG_LAYER,
        points: box, basementGarage: g.name,
      });
    });
  };
  // THE TEXT'S FIXTURES, in place of any the build put in: each on the wall
  // that holds its middle, on the face toward the room -- an outside or
  // garage wall's inside, an inside wall's FACING side -- as the FIXTURE
  // tool records one (model/11 addFixture), and a new island's counter and
  // pony wall unless the text says otherwise.
  const placeFixtures = (house, legs, inside = new Map(), gLegs = null) => {
    if (!Array.isArray(house.fixtures)) return [];
    const levels = textFloorsOf(house, house.fixtures);
    drawing.fixtures = (drawing.fixtures || []).filter(f => !levels.includes(Number(f.levelId)));
    const missed = [];
    house.fixtures.forEach(o => {
      const ring = legsOn(legs, o.level).map(l => l.from);
      let leg = legsOn(legs, o.level)[o.wall - 1];
      let into = null;
      if (o.gWall) leg = gLegs && gLegs[o.gWall - 1];
      if (o.inside) {
        const w = inside.get(`${o.level}:${o.inside}`);
        leg = w && w.pts[o.leg] ? { from: w.pts[o.leg - 1], to: w.pts[o.leg] } : null;
        const fc = window.DraftTurtlePath.parseDirection(o.facing || '');
        if (fc && fc.kind !== 'turn') into = { x: Math.cos(fc.deg * Math.PI / 180), z: -Math.sin(fc.deg * Math.PI / 180) };
      }
      if (!leg) { missed.push(o.line); return; }
      const len = Math.hypot(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
      const u = { x: (leg.to.x - leg.from.x) / len, z: (leg.to.z - leg.from.z) / len };
      const p = { x: leg.from.x + u.x * o.atFt, z: leg.from.z + u.z * o.atFt };
      const host = hostAt(o.level, leg, p, 0);
      if (!host) { missed.push(o.line); return; }
      if (!into) {
        // Into the house off an outside wall; off a garage wall, into the
        // garage.
        const n = { x: -u.z, z: u.x };
        const probe = { x: p.x + n.x * 0.75, z: p.z + n.z * 0.75 };
        into = o.gWall ? garageInto(gLegs, p, n) : (ringHas(ring, probe) ? n : { x: -n.x, z: -n.z });
      }
      const w = host.wall;
      const wl = Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z);
      const wn = { x: -(w.end.z - w.start.z) / wl, z: (w.end.x - w.start.x) / wl };
      const side = wn.x * into.x + wn.z * into.z >= 0 ? 1 : -1;
      const island = o.kind === 'island';
      const def = window.DraftFixtureGeometry?.ISLAND_DEFAULT_OVERHANG;
      drawing.fixtures.push({
        id: newDrawingItemId('fixture'),
        wallId: w.id,
        levelId: o.level,
        view: w.view || 'plan',
        kind: o.kind,
        layer: 'A-FIXT',
        offset: host.offset,
        width: o.widthFt,
        depth: o.depthFt,
        side,
        ...(island && o.offFt > 0 ? { standoff: o.offFt } : {}),
        ...(island ? { overhang: { ...(def || {}), ...(o.overhang || {}) }, ...(o.kneeWall === false ? {} : { kneeWall: true }),
          ...(o.islandSink === 'double' ? { sink: 'double' } : {}) } : {}),
        ...(o.kind === 'pantryshelf' ? { panelL: true, panelR: true } : {}),
        ...(o.attach ? { attach: o.attach } : {}),
        ...(o.uppers === false ? { uppers: false } : {}),
        ...(o.bowls ? { bowls: o.bowls } : {}),
        ...(o.sinkSize ? { sinkSize: o.sinkSize } : {}),
        ...(typeof o.sink === 'boolean' ? { sink: o.sink } : {}),
        ...(o.kind === 'cornerbase' ? { corner: o.corner === -1 ? -1 : 1 } : {}),
        ...(o.tapStart ? { tapStart: true } : {}),
      });
    });
    return missed;
  };
  const ringHas = (ring, p) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  // Off a garage wall, the side its own ring is on: the garage walls and the
  // run home along the house.
  const garageInto = (gLegs, p, n) => {
    const pts = gLegs.map(l => l.from).concat([gLegs[gLegs.length - 1].to]);
    const probe = { x: p.x + n.x * 0.75, z: p.z + n.z * 0.75 };
    return ringHas(pts, probe) ? n : { x: -n.x, z: -n.z };
  };
  // THE DECKS: each a DECK floor on its storey, the shape of its ring; its
  // stairs square off the edge they leave, out from the deck; then its
  // railings -- ON OPEN EDGES the deck panel's own RAIL OPEN EDGES, after
  // the stairs so it leaves them open.
  const placeDecks = parsed => {
    const missed = [];
    (parsed.decks || []).forEach(({ deck: d, ring, legs: dLegs }) => {
      const floor = floorRecord(ring.map(p => ({ x: p.x, z: p.z })), d.level, 'floor');
      if (!floor) { missed.push(d.line); return; }
      floor.deck = true;
      if (d.dropIn != null) floor.deckDropIn = d.dropIn;
      if (d.skirt) floor.deckSkirt = true;
      // ITS FINISHES, the deck panel's own patches (deck-finishes.js); a
      // colour the material does not offer is its first.
      const DF = window.DraftDeckFinishes;
      const colourOf = (list, f) => {
        const m = (list || []).find(t => t.id === f.id);
        const c = m && f.colour ? m.colours.find(([nm]) => nm === f.colour) : null;
        return c ? c[1] : null;
      };
      if (DF && d.top) Object.entries(DF.topPatch(floor, { id: d.top.id, colour: colourOf(DF.TOPS, d.top) }))
        .forEach(([k, v]) => { if (v == null) delete floor[k]; else floor[k] = v; });
      if (DF && d.sides) Object.entries(DF.sidePatch(floor, { id: d.sides.id, colour: colourOf(DF.SIDES, d.sides) }))
        .forEach(([k, v]) => { if (v == null) delete floor[k]; else floor[k] = v; });
      drawing.floors = Array.isArray(drawing.floors) ? drawing.floors : [];
      drawing.floors.push(floor);
      const along = (k, t) => {
        const leg = dLegs[k - 1];
        const len = Math.hypot(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
        const u = { x: (leg.to.x - leg.from.x) / len, z: (leg.to.z - leg.from.z) / len };
        let n = { x: u.z, z: -u.x };
        const p = { x: leg.from.x + u.x * t, z: leg.from.z + u.z * t };
        if (ringHas(ring, { x: p.x + n.x * 0.25, z: p.z + n.z * 0.25 })) n = { x: -n.x, z: -n.z };
        return { p, u, n, len };
      };
      // ITS POSTS: a post on the deck's storey, 3" in from the edge (half a
      // 6" post), carrying up to the storey over it, and a pile under it
      // sized from the deck's height (the FOUNDATION plan's AUTO footing).
      drawing.columns = Array.isArray(drawing.columns) ? drawing.columns : [];
      (d.posts || []).forEach(o => {
        if (!dLegs[o.edge - 1]) { missed.push(o.line); return; }
        const { p, n } = along(o.edge, o.atFt);
        const at = { x: p.x - n.x * 0.25, y: 0, z: p.z - n.z * 0.25 };
        drawing.columns.push({ id: newStructureId(drawing.columns), point: { ...at }, levelId: d.level, view: 'plan', footing: 'pad36' });
        if (d.level === MAIN_FL) {
          const pile = { id: newStructureId(drawing.columns), point: { ...at }, levelId: FOUNDATION_LEVEL_ID, view: 'foundation', footing: 'pad36', footingAuto: true };
          drawing.columns.push(pile);
          try { applyAutoFooting(pile); } catch (e) { /* AUTO answers again on paint */ }
        }
      });
      drawing.deckStairs = Array.isArray(drawing.deckStairs) ? drawing.deckStairs : [];
      d.stairs.forEach(s => {
        if (!dLegs[s.edge - 1]) { missed.push(s.line); return; }
        const { p, n } = along(s.edge, s.atFt);
        const stair = { id: newDrawingItemId('deckstair'), levelId: d.level, deckId: floor.id,
          start: { x: p.x, z: p.z }, dir: { x: n.x, z: n.z }, widthIn: s.widthIn || 42,
          ...(s.closed ? { risers: 'closed' } : {}) };
        drawing.deckStairs.push(stair);
        try { window.ModelDeckStairs?.settleGrade?.(stair); } catch (e) { /* the ground is read again on paint */ }
        if (s.rails) window.ModelDeckStairs?.railSides?.(stair);
      });
      drawing.railings = Array.isArray(drawing.railings) ? drawing.railings : [];
      const dress = (r, o) => {
        if (o.style) r.style = o.style;
        if (o.glass) r.infill = 'glass';
        if (o.solid) r.infill = 'solid';
        if (o.heightIn != null) r.heightIn = o.heightIn;
        return r;
      };
      d.railings.forEach(o => {
        if (o.open) {
          const made = window.ModelRailings?.railOpenEdges?.(floor) || [];
          if (!made.length) missed.push(o.line);
          made.forEach(r => dress(r, o));
          return;
        }
        o.edges.forEach(k => {
          if (!dLegs[k - 1]) { missed.push(o.line); return; }
          const { len } = along(k, 0);
          const a = along(k, o.fromFt != null ? o.fromFt : 0).p, b = along(k, o.toFt != null ? Math.min(o.toFt, len) : len).p;
          drawing.railings.push(dress({ id: newDrawingItemId('railing'), levelId: d.level, view: 'floor',
            start: { x: a.x, z: a.z }, end: { x: b.x, z: b.z }, kind: 'guard', style: 'wood' }, o));
        });
      });
    });
    return missed;
  };
  // THE STAIRS AS THE TEXT HAS THEM, in place of the autohouse's: its own
  // stairs and their floor holes go, each text stair is placed from its top
  // down the way it says, and the holes are cut again for them (model/12
  // buildStairOpenings, the build's own pass).
  const placeStairs = (house, legs) => {
    if (!Array.isArray(house.stairs)) return [];
    const SG = window.DraftStairGeometry;
    const gone = new Set((drawing.stairs || []).map(st => st.id));
    drawing.stairs = [];
    drawing.surfaceOpenings = (drawing.surfaceOpenings || []).filter(o => !gone.has(o.stairId)
      && !(o.stairIds || []).some(id => gone.has(id)));
    const missed = [];
    house.stairs.forEach(st => {
      const descent = SG.stairDescent(st.level, stairLevels());
      if (!descent || !(descent.riseFt > 0)) { missed.push(st.line); return; }
      const layout = SG.stairLayout(descent.riseFt, st.risers || null, st);
      const on = legsOn(legs, st.level);
      const leg = on[st.wall - 1];
      const len = Math.hypot(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
      const u = { x: (leg.to.x - leg.from.x) / len, z: (leg.to.z - leg.from.z) / len };
      let n = { x: -u.z, z: u.x };
      const mid = { x: (leg.from.x + leg.to.x) / 2, z: (leg.from.z + leg.to.z) / 2 };
      if (!ringHas(on.map(l => l.from), { x: mid.x + n.x * 0.05, z: mid.z + n.z * 0.05 })) n = { x: -n.x, z: -n.z };
      const start = { x: leg.from.x + u.x * st.atFt + n.x * st.inFt, y: 0, z: leg.from.z + u.z * st.atFt + n.z * st.inFt };
      const d = window.DraftTurtlePath.parseDirection(st.down);
      const r = d.deg * Math.PI / 180;
      const shape = { start, end: { x: start.x + Math.cos(r), z: start.z - Math.sin(r) }, shape: st.shape };
      drawing.stairs.push({
        id: newStructureId(drawing.stairs),
        start,
        end: stairEndPoint(shape, layout),
        levelId: st.level,
        view: 'plan',
        widthFt: st.widthFt || 3,
        riseFt: layout.riseFt,
        risers: layout.risers,
        treadRunIn: layout.treadRunIn,
        ...(layout.use ? { use: layout.use } : {}),
        rail: st.rail || 'left',
        shape: st.shape,
        turn: st.turn || 'right',
        winders: st.shape === 'straight' ? 0 : (st.winders || 0),
        ...(st.risers ? { riserCount: st.risers } : {}),
      });
    });
    // EACH ONE'S HOLE, WHERE THE TEXT PUT IT: the build's own pass nudges a
    // stair off a beam or a wall, and a text that says where its stair goes
    // is not second-guessed -- the hole is cut round the stair as written.
    const G = window.DraftGeometry2D;
    drawing.surfaceOpenings = drawing.surfaceOpenings || [];
    drawing.stairs.forEach(stair => {
      const points = stairOpeningFootprint(stair);
      if (!points || points.length < 3) return;
      const floor = (drawing.floors || []).find(f => Number(f.levelId) === Number(stair.levelId)
        && f.structure !== 'slab' && f.deck !== true && (f.points || []).length >= 3 && G.ringInsideRing(points, f.points));
      if (!floor) return;
      drawing.surfaceOpenings.push({ id: newDrawingItemId('opening'), hostType: 'floor', hostId: floor.id,
        points: points.map(pt => ({ x: pt.x, z: pt.z })), levelId: stair.levelId, stairId: stair.id });
    });
    return missed;
  };
  // GABLE ON the walls the text names, a hip on every other: the ROOF panel's
  // own EDGE row change (model/15), edge by edge over the outline walls.
  // A LOW ROOF'S EDGE THAT DIES INTO THE 2ND FLOOR'S WALL (reshapeUpper)
  // is no main floor wall's eave or gable, however near one it runs.
  const diesIntoUpper = (legs, roof, i) => !!legs.up && roofEdgeKind(roof.edges?.[i]) === 'gable'
    && Array.isArray(roof.edgeOverhang) && Number(roof.edgeOverhang[i]) === 0;
  // A GABLE ON PART OF A STRAIGHT SIDE: two walls in one line, one named
  // and one not (a duplex's side gable running on into the back wing's
  // eave), are one roof edge as raised. That edge is cut where the walls
  // meet, so each wall has an edge of its own to gable or not.
  const splitAtStraightJoints = (want, legs) => {
    const n = legs.length;
    const joints = [];
    legs.forEach((leg, i) => {
      const prev = legs[(i + n - 1) % n];
      const ax = prev.to.x - prev.from.x, az = prev.to.z - prev.from.z;
      const bx = leg.to.x - leg.from.x, bz = leg.to.z - leg.from.z;
      const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      if (!(la > 1e-6 && lb > 1e-6)) return;
      if (Math.abs(ax * bz - az * bx) / (la * lb) > 1e-6 || (ax * bx + az * bz) <= 0) return;
      if (want.has(((i + n - 1) % n) + 1) === want.has(i + 1)) return;
      joints.push({ x: leg.from.x, z: leg.from.z });
    });
    if (!joints.length) return;
    HT().houseRoofsOf(drawing).forEach(roof => {
      if (legs.up && Number(roof.drawnOn) === UPPER_FL) return;
      const cuts = [];
      joints.forEach(j => {
        const m = roof.points.length;
        const line = Array.isArray(roof.footprint) && roof.footprint.length === m ? roof.footprint : roof.points;
        for (let i = 0; i < m; i += 1) {
          const a = line[i], b = line[(i + 1) % m];
          const ex = b.x - a.x, ez = b.z - a.z;
          const len = Math.hypot(ex, ez);
          if (!(len > 1e-6)) continue;
          const t = ((j.x - a.x) * ex + (j.z - a.z) * ez) / (len * len);
          const off = Math.abs((j.x - a.x) * ez - (j.z - a.z) * ex) / len;
          if (t <= 1e-3 || t >= 1 - 1e-3 || off > 3) continue;
          cuts.push({ j, edge: i });
          break;
        }
      });
      if (!cuts.length) return;
      editRoofs([roof], r => {
        cuts.forEach(({ j }) => {
          const m = r.points.length;
          const hasFoot = Array.isArray(r.footprint) && r.footprint.length === m;
          const line = hasFoot ? r.footprint : r.points;
          for (let i = 0; i < m; i += 1) {
            const a = line[i], b = line[(i + 1) % m];
            const ex = b.x - a.x, ez = b.z - a.z;
            const len = Math.hypot(ex, ez);
            if (!(len > 1e-6)) continue;
            const t = ((j.x - a.x) * ex + (j.z - a.z) * ez) / (len * len);
            const off = Math.abs((j.x - a.x) * ez - (j.z - a.z) * ex) / len;
            if (t <= 1e-3 || t >= 1 - 1e-3 || off > 3) continue;
            // The eave point across from the joint: square off the eave edge.
            const p = r.points[i], q = r.points[(i + 1) % m];
            const px = q.x - p.x, pz = q.z - p.z;
            const pl2 = px * px + pz * pz;
            const s = pl2 > 1e-12 ? ((j.x - p.x) * px + (j.z - p.z) * pz) / pl2 : t;
            const at = { ...p, x: p.x + px * s, z: p.z + pz * s };
            r.points.splice(i + 1, 0, at);
            ['edges', 'edgeOverhang', 'edgeHeelIn', 'edgeOpen', 'edgeGableWall'].forEach(key => {
              if (Array.isArray(r[key]) && r[key].length === m) {
                const v = r[key][i];
                r[key].splice(i + 1, 0, v && typeof v === 'object' ? { ...v } : v);
              }
            });
            if (hasFoot) r.footprint.splice(i + 1, 0, { ...a, x: a.x + ex * t, z: a.z + ez * t });
            break;
          }
        });
        return null;
      });
    });
  };
  const setGables = (house, legs) => {
    if (!Array.isArray(house.roof.gables)) return [];
    const want = new Set(house.roof.gables);
    const found = new Set();
    splitAtStraightJoints(want, legs);
    HT().houseRoofsOf(drawing).forEach(roof => {
      // A LOW ROOF past the 2nd floor has its kinds from its own LOW ROOF
      // line (a shed's rakes), not from the main roof's GABLE ON.
      if (legs.up && Number(roof.drawnOn) === UPPER_FL) return;
      const n = roof.points.length;
      const now = roof.points.map((_, i) => roofEdgeKind(roof.edges?.[i]));
      const kinds = roof.points.map((p, i) => {
        const k = now[i];
        if (k !== 'gable' && k !== 'eave') return k;
        if (diesIntoUpper(legs, roof, i)) return k;
        const over = HT().roofEdgeOver(legs, p, roof.points[(i + 1) % n]);
        if (!over) return k;
        if (want.has(over.wall)) { found.add(over.wall); return 'gable'; }
        return 'eave';
      });
      if (kinds.every((k, i) => k === now[i])) return;
      editRoofs([roof], r => {
        r.edges = HTG() && HTG().gableJogKinds ? HTG().gableJogKinds(r.points, kinds) : kinds;
        r.follows = 'none';
        kinds.forEach((k, i) => { if (k === 'gable' && now[i] !== 'gable') setRoofGableOpen(r, i, false); });
        return null;
      });
    });
    return [...want].filter(k => !found.has(k));
  };
  // EACH WALL'S EAVE AS THE TEXT HAS IT: the roof's OVERHANG on an eave,
  // its SIDE OVERHANG on a gable, and a wall named after ON its own -- set
  // the ROOF panel's way (model/15 setRoofOverhangs), from the wall line.
  // The same for a RAISE HEEL named after ON.
  const setEaves = (house, legs) => {
    const r = house.roof || {};
    const ownOver = new Map((r.wallOverhangFt || []).map(o => [o.wall, o.value]));
    const ownHeel = new Map((r.wallHeelIn || []).map(o => [o.wall, o.value]));
    const missed = [];
    HT().houseRoofsOf(drawing).forEach(roof => {
      const n = roof.points.length;
      const line = Array.isArray(roof.footprint) && roof.footprint.length === n ? roof.footprint : roof.points;
      const now = roofOverhangs(roof);
      const want = now.slice();
      const heel = [];
      line.forEach((p, i) => {
        const k = roofEdgeKind(roof.edges?.[i]);
        if (k !== 'gable' && k !== 'eave') return;
        if (diesIntoUpper(legs, roof, i)) return;
        const over = HT().roofEdgeOver(legs, p, line[(i + 1) % n]);
        if (!over) return;
        if (ownOver.has(over.wall)) want[i] = ownOver.get(over.wall);
        else if (k === 'gable' && r.sideOverhangFt != null) want[i] = r.sideOverhangFt;
        else if (k === 'eave' && r.overhangFt != null) want[i] = r.overhangFt;
        if (ownHeel.has(over.wall)) heel.push([i, ownHeel.get(over.wall)]);
      });
      if (want.every((v, i) => Math.abs(v - now[i]) < 1e-6) && !heel.length) return;
      editRoofs([roof], rf => {
        const why = want.every((v, i) => Math.abs(v - now[i]) < 1e-6) ? null : setRoofOverhangs(rf, want);
        if (why) { missed.push(why); return why; }
        heel.forEach(([i, v]) => setRoofHeel(rf, i, v));
        rf.follows = 'none';
        return null;
      });
    });
    return missed;
  };
  const relayAutoDims = levels => levels.forEach(id => {
    if ((drawing.dimensions || []).some(d => d.auto === true && Number(d.levelId) === id)) regenerateAutoDims(id, 'plan');
  });

  // ── THE 2ND FLOOR'S OWN OUTLINE (jb, 7 Dec 2026) ──────────────────────
  //
  // The autohouse stands its 2nd floor on the main floor's ring; the text's
  // 2ND FL OUTLINE puts it where the drawings have it -- over the garage,
  // out past the front, short of a 1-storey part. Its outside walls, floor
  // and outline take that ring, and the roofs are raised again: one over
  // the 2nd floor, and low ones over what of the main floor and the garage
  // stands past it, each dying into the 2nd floor's walls.
  const reshapeUpper = (parsed, legs) => {
    const up = parsed.upper;
    if (!up) return [];
    const ring = up.points.map(p => ({ x: p.x, z: p.z }));
    const houseRing = legs.map(l => l.from);
    const gRing = parsed.garage ? parsed.garage.ring : null;
    const onOld = w => HT().legOfWall(legs, w) != null || (gRing && HT().legOfWall(gRing.map((p, i) => ({ from: p, to: gRing[(i + 1) % gRing.length] })), w) != null);
    const outer = (drawing.walls || []).filter(w => Number(w.levelId) === UPPER_FL && (w.view || 'plan') === 'plan' && onOld(w));
    const like = outer.find(w => HT().legOfWall(legs, w) != null) || outer[0] || null;
    outer.forEach(w => deleteWall(w));
    // THE SAME SIDE OF THE LINE AS THE MAIN FLOOR'S: the ring is walked the
    // way the outline is, or the wall's body goes the other side of it.
    const area = r => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + (p.x * q.z - q.x * p.z); }, 0);
    const same = Math.sign(area(ring)) === Math.sign(area(houseRing));
    const ref = like?.refLine || 'left';
    const flip = { left: 'right', right: 'left' };
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      commitWall({ x: p.x, y: 0, z: p.z }, { x: q.x, y: 0, z: q.z }, {
        refLine: same ? ref : (flip[ref] || ref), levelId: UPPER_FL, view: 'plan',
        wallType: like?.wallType, baseHeight: like?.baseHeight, topHeight: like?.topHeight,
      });
    });
    const pts = ring.map(p => ({ x: p.x, y: 0, z: p.z }));
    // ONE OUTLINE AND ONE FLOOR ON THE 2ND FLOOR, the room over a garage
    // included: the ring says all of it.
    const upOutlines = (drawing.outlines || []).filter(o => Number(o.levelId) === UPPER_FL && o.garage !== true);
    if (upOutlines.length) {
      upOutlines[0].points = pts.map(p => ({ ...p }));
      drawing.outlines = drawing.outlines.filter(o => !upOutlines.slice(1).includes(o));
    }
    const upFloors = (drawing.floors || []).filter(f => Number(f.levelId) === UPPER_FL && (f.view || 'floor') === 'floor' && f.deck !== true);
    if (upFloors.length) {
      upFloors[0].points = pts.map(p => ({ ...p }));
      drawing.floors = drawing.floors.filter(f => !upFloors.slice(1).includes(f));
    }
    // THE ROOFS, RAISED AGAIN over the new shape.
    const gableWalls = new Set((drawing.walls || []).filter(w => w.gableWallOf != null).map(w => w));
    gableWalls.forEach(w => deleteWall(w));
    drawing.roofs = (drawing.roofs || []).filter(r => Number(r.levelId) !== ROOF_LEVEL_ID);
    const missed = [];
    const buildType = drawing.buildType;
    const collect = () => {};
    // THE 2ND FLOOR'S ROOF BEARS ON THE 2ND FLOOR: said, so the ROOF plan
    // does not take it for the main roof and cut it away inside the main
    // floor's outline (jb, 7 Dec 2026: "the roof has a blank spot").
    raiseRoofOver(ring, { buildType, collect, sourceLevelId: UPPER_FL, seamBodies: [ring], wings: false });
    const G2 = window.DraftGeometry2D;
    const onRing = (r, p, q) => {
      const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
      return r.some((a, i) => G2.pointToSegment(mid, { start: a, end: r[(i + 1) % r.length] }).d < 0.05);
    };
    const lowSpecs = (parsed.house.roof && parsed.house.roof.lowRoofs) || [];
    // A PORCH ROOF RUNS ON OVER IT: the main floor past the 2nd floor that
    // a porch roof covers takes no low roof of its own.
    const porchRings = (parsed.porches || []).map(o => o.ring);
    const underPorch = piece => {
      const c = piece.reduce((a, p) => ({ x: a.x + p.x / piece.length, z: a.z + p.z / piece.length }), { x: 0, z: 0 });
      return porchRings.some(r => ringHas(r, c));
    };
    (HT().ringMinus(houseRing, ring) || []).forEach(piece => {
      if (underPorch(piece)) return;
      // THE TEXT'S LOW ROOF for this piece: the one whose wall lies on it.
      const spec = lowSpecs.find(o => {
        const l = legs[o.wall - 1];
        return l ? onRing(piece, l.from, l.to) : false;
      }) || null;
      const made = [];
      let opts = { buildType, collect: r => made.push(r), sourceLevelId: MAIN_FL, against: ring, seamBodies: [ring, piece] };
      // A SHED off the 2nd floor's wall: that side flush and high, the far
      // side the eave, the two between rakes.
      if (spec && spec.kind === 'shed') {
        const n = piece.length;
        const flushes = piece.map((p, i) => i).filter(i => onRing(ring, piece[i], piece[(i + 1) % n]));
        if (flushes.length === 1) {
          const f = flushes[0];
          const across = (p, q) => Math.abs(q.x - p.x) > Math.abs(q.z - p.z);
          const fx = across(piece[f], piece[(f + 1) % n]);
          const rakes = piece.map((p, i) => i).filter(i => i !== f && across(piece[i], piece[(i + 1) % n]) !== fx);
          opts = { ...opts, flush: flushes, rake: rakes, wings: false };
        }
      }
      const own = raiseRoofOver(piece, opts);
      if (!own) { missed.push('main floor'); return; }
      made.push(own);
      // DROPPED ONTO THE MAIN FLOOR: drawn on the 2nd, bearing on MAIN FL
      // (cut-view roofBaseElev), with its own pitch. ITS WALLS TALLER THAN
      // THE STOREY'S are a raised heel all round but the side it dies
      // into: the elevations and 3D climb the wall finish up to it.
      const mainFt = Number.isFinite(Number(parsed.house.heights?.mainWallFt)) ? Number(parsed.house.heights.mainWallFt)
        : window.DraftLevelAssembly.levelAssemblyFor(drawing.levelAssemblies, MAIN_FL).wallHeightFt;
      const heelIn = spec && spec.wallFt != null ? Math.max(0, Math.round((spec.wallFt - mainFt) * 12 * 16) / 16) : 0;
      made.map(r => (r && r.item) || r).filter(Boolean).forEach(r => {
        r.drawnOn = UPPER_FL;
        if (spec && spec.pitch != null) r.pitch = spec.pitch;
        if (heelIn > 0) {
          r.edgeHeelIn = r.points.map((p, i) => (onRing(ring, p, r.points[(i + 1) % r.points.length])
            || (Array.isArray(r.edgeOverhang) && Number(r.edgeOverhang[i]) === 0) ? 0 : heelIn));
        }
      });
    });
    if (gRing) {
      const gTop = Math.max(0, ...(drawing.walls || []).filter(w => Number(w.levelId) === MAIN_FL && w.body === 'garage').map(w => Number(w.topHeight) || 0));
      (HT().ringMinus(gRing, ring) || []).forEach(piece => {
        if (!raiseRoofOver(piece, { buildType, collect, garage: true, sourceLevelId: MAIN_FL,
          plateHeightFt: gTop > 0 ? gTop : null, against: [ring, houseRing], seamBodies: [ring, houseRing, piece] })) missed.push('garage');
      });
    }
    // A LOW ROOF'S SIDE THAT DIES INTO THE 2ND FLOOR'S WALL has that wall
    // over it: no gable wall of its own under it (jb, 7 Dec 2026: "the side
    // of this roof where it hits the 2nd floor wall something funny there"
    // -- where the 2nd floor stands out over an open porch the gable wall
    // hung under the roof's end in the air).
    (drawing.roofs || []).filter(r => Number(r.levelId) === ROOF_LEVEL_ID && Number(r.sourceLevelId) !== UPPER_FL).forEach(r => {
      const n = (r.points || []).length;
      r.points.forEach((p, i) => {
        if (roofEdgeKind(r.edges?.[i]) !== 'gable' || !(Array.isArray(r.edgeOverhang) && Number(r.edgeOverhang[i]) === 0)) return;
        if (onRing(ring, p, r.points[(i + 1) % n])) setRoofGableOpen(r, i, true);
      });
    });
    return missed;
  };
  // ── THE PORCH ROOFS (jb, 11 Dec 2026: "the lower roofs ... should go
  // out and rest on the columns") ─────────────────────────────────────
  //
  // Each over the ground house-text.js porchRing worked out: the deck edge
  // back to the wall it dies into. Its sides on that wall are flush, its
  // deck edge the eave (or, GABLE, the gable end), and for a SHED the two
  // ends are rakes. It bears on the main floor's walls and is drawn on the
  // 2nd floor's plan like a LOW ROOF; its own pitch and overhang.
  const raisePorchRoofs = parsed => {
    const missed = [];
    const G2 = window.DraftGeometry2D;
    const areaOf = r => Math.abs(r.reduce((t, p, i) => { const q = r[(i + 1) % r.length]; return t + p.x * q.z - q.x * p.z; }, 0)) / 2;
    const all = parsed.porches || [];
    all.forEach(({ spec, ring: piece, against, deckLegs }) => {
      const n = piece.length;
      const leg = (deckLegs || [])[spec.edge - 1];
      const onRing = (r, i) => {
        const p = piece[i], q = piece[(i + 1) % n];
        const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
        return r.some((a, j) => G2.pointToSegment(mid, { start: a, end: r[(j + 1) % r.length] }).d < 0.05);
      };
      const onHouse = i => onRing(against, i);
      // TWO PORCH ROOFS SIDE BY SIDE (a deck's two edges, each roofed): the
      // smaller dies into the bigger, its end there flush, so the two do
      // not lap a foot of overhang over each other.
      const bigger = all.filter(o => o.ring !== piece && areaOf(o.ring) > areaOf(piece) + 1e-6).map(o => o.ring);
      const flush = piece.map((p, i) => i).filter(i => onHouse(i) || bigger.some(r => onRing(r, i)));
      // THE DECK EDGE: the side lying on the deck's named edge line (the
      // ring's own numbering, whatever ringMinus started it at).
      const onDeckLine = i => {
        if (!leg) return false;
        const p = piece[i], q = piece[(i + 1) % n];
        const ex = leg.to.x - leg.from.x, ez = leg.to.z - leg.from.z, el = Math.hypot(ex, ez) || 1;
        const off = r => Math.abs((r.x - leg.from.x) * ez - (r.z - leg.from.z) * ex) / el;
        return off(p) < 0.02 && off(q) < 0.02;
      };
      const edgeIx = Math.max(0, piece.findIndex((p, i) => onDeckLine(i)));
      const across = i => {
        const p = piece[i], q = piece[(i + 1) % n], a = piece[edgeIx], b = piece[(edgeIx + 1) % n];
        return Math.abs((q.x - p.x) * (b.z - a.z) - (q.z - p.z) * (b.x - a.x)) > 1e-6;
      };
      const ends = piece.map((p, i) => i).filter(i => !flush.includes(i) && i !== edgeIx && across(i));
      const rake = spec.kind === 'shed' ? ends : spec.kind === 'gable' ? [edgeIx] : [];
      const made = [];
      const own = raiseRoofOver(piece, { buildType: drawing.buildType, collect: r => made.push(r), sourceLevelId: MAIN_FL,
        against, seamBodies: [piece], flush, rake, wings: false });
      if (!own) { missed.push(spec.line); return; }
      made.push(own);
      made.map(r => (r && r.item) || r).filter(Boolean).forEach(r => {
        r.drawnOn = parsed.upper || parsed.house.type === 'twoStorey' ? UPPER_FL : r.drawnOn;
        r.porch = { deck: spec.deck, edge: spec.edge, kind: spec.kind,
          ...(spec.pitch != null ? { pitch: spec.pitch } : {}), ...(spec.overhangFt != null ? { overhangFt: spec.overhangFt } : {}),
          ...(spec.fromFt != null ? { fromFt: spec.fromFt, toFt: spec.toFt } : {}) };
        if (spec.pitch != null) r.pitch = spec.pitch;
        if (spec.overhangFt != null) {
          const now = roofOverhangs(r);
          const want = now.map((v, i) => (Number(v) === 0 ? 0 : spec.overhangFt));
          if (want.some((v, i) => Math.abs(v - now[i]) > 1e-6)) {
            const why = setRoofOverhangs(r, want);
            if (why) missed.push(spec.line);
          }
        }
        // OPEN UNDER ITS ENDS: a porch roof stands on its columns, so no
        // gable wall fills under a rake (only the sides on the house close).
        const pts = r.points || [];
        const open = pts.map((p, i) => {
          const q = pts[(i + 1) % pts.length];
          const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
          return !against.some((a, j) => G2.pointToSegment(mid, { start: a, end: against[(j + 1) % against.length] }).d < 0.05);
        });
        if (open.some(Boolean)) r.edgeOpen = open;
        r.follows = 'none';
      });
    });
    return missed;
  };
  // ── THE CANOPIES (jb, 11 Dec 2026: "the little low slope roof missing
  // over that bottom middle door") ─────────────────────────────────────
  //
  // Each over the ground house-text.js canopyRing worked out, off its wall:
  // that side flush on the wall, the far side the eave (GABLE: the gable
  // end), a SHED's two ends rakes, left open (nothing stands under them).
  // It bears at its own HEIGHT over its floor (cut-view roofBaseElev
  // bearAtFt), not on a storey's walls, and its overhang is none unless
  // the text gives one: DEEP is the whole roof.
  const raiseCanopies = parsed => {
    const missed = [];
    const G2 = window.DraftGeometry2D;
    (parsed.canopies || []).forEach(({ spec, ring, against }) => {
      // canopyRing lays it wall side first, then out round to the far side.
      const flush = [0];
      const rake = spec.kind === 'shed' ? [1, 3] : spec.kind === 'gable' ? [2] : [];
      const made = [];
      const own = raiseRoofOver(ring, { buildType: drawing.buildType, collect: r => made.push(r), sourceLevelId: spec.level,
        against, seamBodies: [ring], flush, rake, wings: false });
      if (!own) { missed.push(spec.line); return; }
      made.push(own);
      made.map(r => (r && r.item) || r).filter(Boolean).forEach(r => {
        r.bearAtFt = spec.heightFt;
        r.canopy = { level: spec.level, wall: spec.wall, atFt: spec.atFt, wideFt: spec.wideFt, deepFt: spec.deepFt, heightFt: spec.heightFt, kind: spec.kind,
          ...(spec.pitch != null ? { pitch: spec.pitch } : {}), ...(spec.overhangFt != null ? { overhangFt: spec.overhangFt } : {}) };
        if (spec.level === 1) r.drawnOn = MAIN_FL;
        else if (spec.level === MAIN_FL && (parsed.upper || parsed.house.type === 'twoStorey')) r.drawnOn = UPPER_FL;
        if (spec.pitch != null) r.pitch = spec.pitch;
        const now = roofOverhangs(r);
        const want = now.map(v => (Number(v) === 0 ? 0 : (spec.overhangFt != null ? spec.overhangFt : 0)));
        if (want.some((v, i) => Math.abs(v - now[i]) > 1e-6) && setRoofOverhangs(r, want)) missed.push(spec.line);
        const pts = r.points || [];
        const open = pts.map((p, i) => {
          const q = pts[(i + 1) % pts.length];
          const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
          return !against.some((a, j) => G2.pointToSegment(mid, { start: a, end: against[(j + 1) % against.length] }).d < 0.05);
        });
        if (open.some(Boolean)) r.edgeOpen = open;
        r.follows = 'none';
      });
    });
    return missed;
  };
  // ── THE ROOF CHECK (jb, 11 Dec 2026: "describe the roof in multiple ways
  // so we can get it closer ... or have 2nd check") ─────────────────────
  //
  // The heights the text read off the elevations, measured on the house
  // just raised: the ridge is the highest point of the highest house roof
  // (not a garage's, porch's or canopy's), the plate the top of the walls
  // that roof bears on, the floors the storey stack's. A RIDGE with no
  // PITCH in the ROOF section sets the pitch first, the whole X/12 that
  // brings the built ridge nearest (jb, 4 Dec 2026: a pitch is always a
  // whole X/12). Each height more than 2" off is said, with how far.
  const ROOF_CHECK_SLACK_FT = 2 / 12;
  const roofCheck = parsed => {
    const list = parsed.house.roofCheck || [];
    if (!list.length) return { said: [], pitch: null };
    const CV = window.DraftCutView;
    const G2 = window.DraftGeometry2D;
    const house = () => (drawing.roofs || []).filter(r => !r.porch && !r.canopy && !r.garage
      && Number(r.levelId) === ROOF_LEVEL_ID && Array.isArray(r.points) && r.points.length >= 3);
    const measure = () => {
      const env = cutEnv();
      const stack = CV.sectionLevelStack(env);
      let best = null;
      house().forEach(r => {
        let rise = 0;
        try {
          const faces = G2.roofFaces(r, G2.roofSkeleton(r));
          faces.forEach(f => f.points.forEach(p => { rise = Math.max(rise, G2.roofFaceRise(f, p, Number(r.pitch) || 4)); }));
        } catch (e) { return; }
        const eave = CV.roofEaveElev(r, stack, env);
        if (!best || eave + rise > best.top) best = { roof: r, eave, rise, top: eave + rise, plate: CV.roofBaseElev(r, stack, env) };
      });
      return { stack, best };
    };
    let pitchSet = null;
    const ridge = list.find(c => c.what === 'ridge');
    let { stack, best } = measure();
    const basementFloor = () => (stack.foundation && Number.isFinite(stack.foundation.slabTop) ? stack.foundation.slabTop : null);
    const wantOf = c => (c.overBasement ? (basementFloor() == null ? null : basementFloor() + c.ft) : c.ft);
    if (ridge && parsed.house.roof.pitch == null && best && best.rise > 1e-6) {
      const want = wantOf(ridge);
      const pitch = Number(best.roof.pitch) || 4;
      const next = Math.min(24, Math.max(1, Math.round(pitch * (want - best.eave) / best.rise)));
      if (want != null && next !== pitch) {
        house().filter(r => r.follows === 'house' || Math.abs((Number(r.pitch) || 4) - pitch) < 1e-6).forEach(r => { r.pitch = next; });
        drawing.roofPitch = next;
        ({ stack, best } = measure());
      }
      pitchSet = next;
    }
    const at = what => {
      if (what === 'ridge') return best ? best.top : null;
      if (what === 'plate') return best ? best.plate : null;
      const id = what === 'upperFloor' ? UPPER_FL : MAIN_FL;
      const f = stack.floors.find(l => Number(l.id) === id);
      return f ? f.floorTop : null;
    };
    const fmt = ft => window.DraftFormatters.formatArchitecturalInches(Math.round(ft * 12 * 4) / 4);
    const word = { ridge: 'RIDGE', plate: 'PLATE', upperFloor: '2ND FL', mainFloor: 'MAIN FL' };
    const said = [];
    list.forEach(c => {
      const built = at(c.what), want = wantOf(c);
      if (built == null || want == null) { said.push(`${word[c.what]} could not be measured`); return; }
      const off = built - want;
      if (Math.abs(off) <= ROOF_CHECK_SLACK_FT + 1e-6) return;
      const shown = c.overBasement ? built - basementFloor() : built;
      said.push(`${word[c.what]} builds ${fmt(shown)}, the text says ${fmt(c.ft)} (${fmt(Math.abs(off))} ${off > 0 ? 'high' : 'low'})`);
    });
    return { said, pitch: pitchSet };
  };
  // ── THE SECOND GARAGE (jb, 8 Dec 2026: the CLAY DUPLEX, a double garage
  // for each unit) ─────────────────────────────────────────────────────
  //
  // The autohouse hangs one garage on the house; the text's second is
  // raised here the way buildPremadePlan raises the first: its own walls at
  // the first garage's height (none along the house), and its own concrete.
  // Its doors go on with the rest of the text's (placeOpenings, WALL H1 ...).
  const MAIN_GARAGE_TOP = () => Math.max(0, ...(drawing.walls || [])
    .filter(w => Number(w.levelId) === MAIN_FL && w.body === 'garage').map(w => Number(w.topHeight) || 0));
  const raiseGarage2 = (parsed, legs) => {
    const g2 = parsed.garage2;
    if (!g2) return [];
    const ring = g2.ring.map(p => ({ x: p.x, z: p.z }));
    const houseRing = legs.map(l => l.from);
    const top = MAIN_GARAGE_TOP();
    const body = raiseLoop(ring, MAIN_FL, { garage: true, body: 'garage', openings: [], against: houseRing,
      ...(top > 0 ? { topHeight: top } : {}) });
    if (!body || !body.outline) return ['second garage'];
    // WHICH GARAGE IT IS, for HOUSE TO TEXT: the second, written as H walls.
    body.outline.garageNo = 2;
    raiseGarageConcrete(ring, body.outline, { against: houseRing });
    return [];
  };
  // ── EACH GARAGE ITS OWN ROOF (jb, 8 Dec 2026: "the roof needs work") ───
  //
  // A bungalow's one garage is roofed with the house as one roof; two
  // garages, or a garage the text gables, are each roofed on their own,
  // dying flush into the house as the 2 STOREY's dropped garage does
  // (traced-plans squareJoin + flushEdge), and the house roof is the house
  // alone. GABLE ON in a garage's section gables its roof edge over the
  // walls named; the rest are hips.
  // A GARAGE'S ROOF IS A BOX: as wide as the garage's own walls and as deep
  // as its front, its back on the house wall the garage meets across its
  // width (the longest stretch of the run home that lies across, not along,
  // the way to the house). Returned with that back edge first, the edge
  // raised flush into the house.
  const garageRoofBox = (ring, gLegs, houseRing) => {
    const own = gLegs.flatMap(l => [l.from, l.to]);
    const xs = own.map(p => p.x), zs = own.map(p => p.z);
    const box = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    const mid = r => ({ x: r.reduce((a, p) => a + p.x, 0) / r.length, z: r.reduce((a, p) => a + p.z, 0) / r.length });
    const gm = mid(ring), hm = mid(houseRing);
    const alongX = Math.abs(hm.z - gm.z) >= Math.abs(hm.x - gm.x);
    // The run home: the ring's edges that are none of the garage's own walls.
    const isOwn = (a, b) => gLegs.some(l => Math.hypot(l.from.x - a.x, l.from.z - a.z) < 1e-3 && Math.hypot(l.to.x - b.x, l.to.z - b.z) < 1e-3);
    let best = null;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      if (isOwn(a, b)) return;
      const across = alongX ? Math.abs(a.z - b.z) < 1e-6 : Math.abs(a.x - b.x) < 1e-6;
      if (!across) return;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (!best || len > best.len) best = { len, at: alongX ? a.z : a.x };
    });
    if (alongX) {
      const back = best ? best.at : (hm.z < gm.z ? box.z0 : box.z1);
      const front = hm.z < gm.z ? box.z1 : box.z0;
      const [zb, zf] = [back, front];
      // back edge first, walked the way the ring is
      const pts = [{ x: box.x0, z: zb }, { x: box.x1, z: zb }, { x: box.x1, z: zf }, { x: box.x0, z: zf }];
      return orientLike(pts, ring);
    }
    const back = best ? best.at : (hm.x < gm.x ? box.x0 : box.x1);
    const front = hm.x < gm.x ? box.x1 : box.x0;
    const pts = [{ x: back, z: box.z0 }, { x: back, z: box.z1 }, { x: front, z: box.z1 }, { x: front, z: box.z0 }];
    return orientLike(pts, ring);
  };
  // The same way round as `like`, keeping the first edge first.
  const orientLike = (pts, like) => {
    const area = r => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + (p.x * q.z - q.x * p.z); }, 0);
    if (Math.sign(area(pts)) === Math.sign(area(like))) return pts;
    // reversed, with the back edge (pts[0]-pts[1]) still first: [1, 0, 3, 2]
    return [pts[1], pts[0], pts[3], pts[2]];
  };
  // THE TEXT'S GABLES ON A GARAGE ROOF: the end against the house stays as
  // raised (flush, no overhang); every other edge is the text's, a gable
  // over a wall named, else a hip.
  const gableGarageRoof = (roof, gl, gables) => {
    if (!roof || !gables.length) return;
    const n = roof.points.length;
    const now = roof.points.map((_, i) => roofEdgeKind(roof.edges?.[i]));
    const kinds = roof.points.map((p, i) => {
      if (now[i] !== 'eave' && now[i] !== 'gable') return now[i];
      if (now[i] === 'gable' && Array.isArray(roof.edgeOverhang) && Number(roof.edgeOverhang[i]) === 0) return now[i];
      return HT().wallsUnderEdge(gl, p, roof.points[(i + 1) % n]).some(w => gables.includes(w)) ? 'gable' : 'eave';
    });
    if (kinds.every((kk, i) => kk === now[i])) return;
    editRoofs([roof], r => {
      r.edges = kinds;
      r.follows = 'none';
      kinds.forEach((kk, i) => { if (kk === 'gable' && now[i] !== 'gable') setRoofGableOpen(r, i, false); });
      return null;
    });
  };
  const reroofGarages = (parsed, legs) => {
    const rings = [parsed.garage, parsed.garage2].filter(Boolean);
    const specs = [parsed.house.garageOutline, parsed.house.garage2Outline];
    const gablesOf = k => (specs[k] && Array.isArray(specs[k].gables) ? specs[k].gables : []);
    if (parsed.upper || !rings.length) return [];
    if (!parsed.garage2 && !gablesOf(0).length) return [];
    if (!levelPresent(ROOF_LEVEL_ID) || !autoRoofOn()) return [];
    // A GARAGE ALREADY ROOFED ON ITS OWN (a 2 STOREY's dropped garage) only
    // takes the text's gables; it is not raised again.
    const own = (drawing.roofs || []).filter(r => Number(r.levelId) === ROOF_LEVEL_ID && r.garage === true
      && Array.isArray(r.points) && r.points.length >= 3);
    if (!parsed.garage2 && own.length) {
      const ring = rings[0].ring;
      const mid = ring.reduce((m, p) => ({ x: m.x + p.x / ring.length, z: m.z + p.z / ring.length }), { x: 0, z: 0 });
      const roof = own.find(r => window.DraftGeometry2D.pointInLoop(mid, r.points)) || own[0];
      gableGarageRoof(roof, rings[0].legs, gablesOf(0));
      return [];
    }
    const houseRing = legs.map(l => ({ x: l.from.x, z: l.from.z }));
    (drawing.walls || []).filter(w => w.gableWallOf != null).forEach(w => deleteWall(w));
    drawing.roofs = (drawing.roofs || []).filter(r => Number(r.levelId) !== ROOF_LEVEL_ID);
    const buildType = drawing.buildType;
    const collect = () => {};
    const gRings = rings.map(g => g.ring.map(p => ({ x: p.x, z: p.z })));
    const missed = [];
    // THE HOUSE ROOF IS ONE ROOF, its wings in it: a wing narrower than the
    // block is not split off as a roof of its own, so both ends of a
    // duplex's block come out alike, each gabled or hipped as the text says.
    if (!raiseRoofOver(houseRing, { buildType, collect, seamBodies: [houseRing, ...gRings], wings: false })) missed.push('house');
    const top = MAIN_GARAGE_TOP();
    gRings.forEach((ring, k) => {
      const piece = garageRoofBox(ring, rings[k].legs, houseRing);
      const made = raiseRoofOver(piece, { buildType, garage: true, collect, sourceLevelId: MAIN_FL,
        plateHeightFt: top > 0 ? top : null, flush: [0], wings: false,
        against: houseRing, seamBodies: [houseRing, ring] });
      if (!made) { missed.push(k ? 'second garage' : 'garage'); return; }
      gableGarageRoof(made.item || made, rings[k].legs, gablesOf(k));
    });
    return missed;
  };
  // THE FLOOR BEAMS AS THE TEXT HAS THEM (jb, 7 Dec 2026: the beam "across
  // the whole house" and the short ones by the stairs), in place of what the
  // build framed the 2nd floor with. A MAIN FL beam is filed where the
  // build's own rows over the main floor are (model/12 placeAutoBeam with
  // the main floor: its 'floor' view, drawn ABOVE on the main floor plan
  // with the posts under it): those rows and their posts go, and so does the
  // 2nd floor stair's side framing (model/12 stairFrameFiling files it on
  // the 2nd floor's own 'floor' view), the text's beams being that floor's
  // framing. Each text beam is laid from its wall the way it runs, its posts
  // under it.
  const placeBeams = (house, legs) => {
    if (!Array.isArray(house.floorBeams) || !house.floorBeams.length) return;
    const over = item => Number(item.levelId) === MAIN_FL && item.view === 'floor';
    const stairSide = item => Number(item.levelId) === UPPER_FL && item.view === 'floor';
    drawing.beams = (drawing.beams || []).filter(b => !over(b) && !(stairSide(b) && b.stairId != null));
    drawing.columns = (drawing.columns || []).filter(c => !over(c) && !stairSide(c));
    const main = legs.map(l => ({ from: l.from, to: l.to }));
    house.floorBeams.forEach(b => {
      const { start, end, d } = HT().beamEnds(main, b);
      drawing.beams.push({ id: newStructureId(drawing.beams), start: { x: start.x, y: 0, z: start.z }, end: { x: end.x, y: 0, z: end.z },
        levelId: MAIN_FL, view: 'floor', mode: b.mode === 'dropped' ? 'dropped' : 'flush', auto: false });
      (b.posts || []).forEach(t => {
        const point = { x: start.x + d.x * t, y: 0, z: start.z + d.z * t };
        // ONE POST WHERE TWO BEAMS MEET, not one each.
        if (drawing.columns.some(c => over(c) && Math.hypot(c.point.x - point.x, c.point.z - point.z) < 0.05)) return;
        drawing.columns.push({ id: newStructureId(drawing.columns), point, levelId: MAIN_FL, view: 'floor', footing: 'pad36', auto: false });
      });
    });
  };
  const raise = parsed => {
    const house = parsed.house;
    // THE TYPE ON THE FILE IS THE ORDER (model/04 restorePickFromFile), so
    // the walk below is the whole order, as a TURTLE HOUSE walk always is.
    // A pick left in hand by the last build is let go first, or the file's
    // type would not be read (restorePickFromFile keeps a pick in hand).
    chosenEntryId = null;
    chosenSizeId = null;
    if (!restorePickFromFile()) {
      sayOnStrip('BUILD FROM TEXT: the type could not be picked for this house, nothing built.');
      return;
    }
    // THE FRONT FACES WHERE THE TEXT SAYS: the plan's turn is the
    // autohouse's front (model/07 builtFrontDown). Nothing is drawn yet, so
    // the turn is only the drawing's word for it.
    drawing.planTurn = HT().turnOfFront(house.front);
    // THE WAY THE FLOOR BEAMS RUN, when the text says (model/12 placeAutoBeam
    // hands it to midSpanBeams); left out, the long way.
    if (house.beams === 'x' || house.beams === 'z') drawing.beamAxis = house.beams;
    else delete drawing.beamAxis;
    // ONTO A TURTLE PAGE WITH NOTHING ON IT, so a table in hand is kept.
    const free = turtlePages.findIndex(p => !p.record && !p.rows.length);
    if (free >= 0 && free !== turtlePage) turtleTurnTo(free);
    turtleSetCur({ rows: HT().turtleRows(house), kind: 'house', record: null });
    turtleKeep();
    turtleRender();
    turtleDraw({ x: 0, z: 0 });
    // THE GARAGE IS THE SECOND WALK, as a garage traced after the house is
    // (model/04 turtleMake: the type on the file hangs a garage, the house
    // is down, so this loop is the garage), on a turtle page of its own; the
    // autohouse goes up when it closes.
    const g = parsed.garage;
    if (g) {
      const next = turtlePages.findIndex((p, i) => i !== turtlePage && !p.record && !p.rows.length);
      if (next >= 0) turtleTurnTo(next);
      turtleSetCur({ rows: g.rows.map(r => ({ ...r })), kind: 'house', record: null });
      // HOW DEEP THE ROOM OVER IT IS (model/10 roomOverFt, the end wall a
      // drafter drags), when the text says.
      if (house.garage === 'attachedRoomOver' && house.garageOutline?.roomFt != null) roomOverFt = house.garageOutline.roomFt;
      turtleKeep();
      turtleRender();
      turtleDraw({ x: g.start.x, z: g.start.z });
      // GARAGE HIGHER THAN THE HOUSE (model/10 withGarageAlign) is answered
      // by the text: a WALL HEIGHT it gives is kept, else the garage lines
      // up with the house ceiling, the card's first answer.
      const card = document.querySelector('[data-garage-align]');
      if (card && !card.hidden) {
        const keep = house.garageOutline && house.garageOutline.wallFt != null;
        card.querySelector(keep ? '[data-garage-align-no]' : '[data-garage-align-yes]')?.click();
      }
    }
    const built = (drawing.walls || []).some(w => Number(w.levelId) === MAIN_FL);
    if (!built) return;
    const legs = parsed.walk.legs.map(leg => ({ from: leg.from, to: leg.to }));
    const gLegs = g ? g.legs.map(leg => ({ from: leg.from, to: leg.to })) : null;
    const hLegs = parsed.garage2 ? parsed.garage2.legs.map(leg => ({ from: leg.from, to: leg.to })) : null;
    const g2Miss = raiseGarage2(parsed, legs);
    if (parsed.upper) legs.up = parsed.upper.legs.map(leg => ({ from: leg.from, to: leg.to }));
    const roofMiss = [...reshapeUpper(parsed, legs), ...reroofGarages(parsed, legs)];
    const noGable = setGables(house, legs);
    const eaveMiss = setEaves(house, legs);
    const inside = placeInside(house, legs, gLegs);
    const missed = placeOpenings(house, legs, inside.placed, gLegs, hLegs);
    const fixMiss = placeFixtures(house, legs, inside.placed, gLegs);
    placeBasementGarages(house, legs);
    const deckMiss = placeDecks(parsed);
    const porchMiss = raisePorchRoofs(parsed);
    const canopyMiss = raiseCanopies(parsed);
    const stairMiss = placeStairs(house, legs);
    placeBeams(house, legs);
    const checked = roofCheck(parsed);
    relayAutoDims(house.type === 'twoStorey' ? [MAIN_FL, UPPER_FL] : [MAIN_FL]);
    markDirty();
    paint();
    const said = [`BUILD FROM TEXT: ${house.name || 'the house'} built.`];
    if (noGable.length) said.push(`No roof edge over wall ${noGable.join(', ')} to make a gable.`);
    if (eaveMiss.length) said.push(`Roof: ${eaveMiss[0]}`);
    if (g2Miss.length) said.push('The second garage could not be raised.');
    if (roofMiss.length) said.push(`No roof could be raised over the ${roofMiss[0]}${parsed.upper ? ' past the 2nd floor' : ''}.`);
    if (inside.missed.length) said.push(`No place to stand the inside wall on line ${inside.missed.join(', ')}.`);
    if (missed.length) said.push(`No wall to take the opening on line ${missed.join(', ')}.`);
    if (fixMiss.length) said.push(`No wall to take the fixture on line ${fixMiss.join(', ')}.`);
    if (stairMiss.length) said.push(`No floor below for the stair on line ${stairMiss.join(', ')}.`);
    if (porchMiss.length) said.push(`No porch roof could be raised on line ${porchMiss.join(', ')}.`);
    if (canopyMiss.length) said.push(`No canopy could be raised on line ${canopyMiss.join(', ')}.`);
    if (deckMiss.length) said.push(`Could not lay the deck piece on line ${[...new Set(deckMiss)].join(', ')}.`);
    if (checked.pitch != null) said.push(`PITCH ${checked.pitch}/12 worked out from the RIDGE.`);
    if (checked.said.length) said.push(`ROOF CHECK: ${checked.said.join('; ')}.`);
    else if ((house.roofCheck || []).length) said.push('ROOF CHECK: every height within 2".');
    sayOnStrip(said.join(' '));
  };

  // A NEW DRAWING, NEW's own question first when there is a drawing to
  // lose: the house on the sheet is not built over. The text just typed
  // is no reason to ask -- the pad keeps its pages through NEW. One door
  // for the pad's key and the drive-thru's TEXT TO BUILD window.
  const buildParsed = (parsed, onCancel = null) => newDrawing({ keep: HT().projectKeep(parsed.house),
    then: () => raise(parsed), ask: drawingHasWork(), onCancel });

  buildBtn.addEventListener('click', () => {
    const parsed = HT().parse(notesPages[notesPage] || '');
    showErrors(parsed.ok ? null : parsed.errors, notesPages[notesPage] || '');
    if (!parsed.ok) {
      sayOnStrip(`BUILD FROM TEXT: ${parsed.errors.length} mistake${parsed.errors.length === 1 ? '' : 's'} in the text, nothing built. The list is under the pad.`);
      return;
    }
    buildParsed(parsed);
  });

  // ── TEXT TO BUILD, THE DRIVE-THRU'S PASTE WINDOW ───────────────────────
  //
  // jb, 10 Dec 2026: "add to the right of CLASSIC DRAFTING. another button
  // TEXT TO BUILD and then give a fresh window to past text with a button on
  // the bottom BUILD.. and also in the area for TEXT TO BUILD give them a
  // button to press that will give them a TEXT FILE they can use with their
  // photographs / plans and explain what they should do". The same reader
  // and the same build as BUILD FROM TEXT: a text with mistakes builds
  // nothing and the list stays in this window to copy back to the AI; a
  // clean one puts the board down and builds in a NEW drawing, with the
  // text kept on an empty NOTES page so the pad's keys (WALL NUMBERS, BUILD
  // FROM TEXT) work on it after.
  const tb = document.querySelector('[data-text-build]');
  const tbText = tb?.querySelector('[data-text-build-text]');
  const tbErrors = tb?.querySelector('[data-text-build-errors]');
  const AI_FILE = './house-text-ai/ROUGH-DRAFTER-HOUSE-TEXT-INSTRUCTIONS.txt';
  const AI_FILE_NAME = 'ROUGH-DRAFTER-HOUSE-TEXT-INSTRUCTIONS.txt';
  const tbShowErrors = list => {
    if (!tbErrors) return;
    tbErrors.textContent = '';
    if (!list || !list.length) { tbErrors.hidden = true; return; }
    const head = document.createElement('div');
    head.className = 'text-build-errors-head';
    head.textContent = `${list.length} MISTAKE${list.length === 1 ? '' : 'S'}, NOTHING BUILT. Copy this list back to the AI and ask it to fix them:`;
    tbErrors.append(head);
    // EVERY ONE, not the pad's first twelve: the whole list goes back to the
    // AI in one copy.
    list.forEach(e => {
      const row = document.createElement('div');
      row.dataset.textBuildError = String(e.line || 0);
      row.textContent = e.line ? `LINE ${e.line}: ${e.why}` : e.why;
      tbErrors.append(row);
    });
    tbErrors.hidden = false;
  };
  const openTextBuild = () => {
    if (!tb) return;
    tb.hidden = false;
    tbText?.focus();
  };
  const closeTextBuild = () => { if (tb) tb.hidden = true; };
  // ONTO AN EMPTY NOTES PAGE, never over writing: with all five written the
  // text is not kept, and the build goes on all the same.
  const keepOnNotes = text => {
    const page = notesPages.findIndex(t => !t);
    if (page < 0) return;
    notesPages[page] = text.slice(0, NOTES_MAX);
    notesTurnTo(page);
    notesChanged();
    syncPageKeys();
  };
  if (tb && tbText) {
    tb.querySelector('[data-text-build-close]')?.addEventListener('click', closeTextBuild);
    tb.querySelector('[data-text-build-clear]')?.addEventListener('click', () => {
      tbText.value = '';
      tbShowErrors(null);
      tbText.focus();
    });
    tb.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeTextBuild();
    });
    // THE FILE COMES FRESH, not out of the browser's cache: it changes when
    // the house text grows, and a stale copy teaches the AI old words.
    tb.querySelector('[data-text-build-file]')?.addEventListener('click', async () => {
      const hand = (href, revoke) => {
        const a = document.createElement('a');
        a.href = href;
        a.download = AI_FILE_NAME;
        document.body.append(a);
        a.click();
        a.remove();
        if (revoke) window.setTimeout(() => URL.revokeObjectURL(href), 4000);
      };
      try {
        const res = await fetch(AI_FILE, { cache: 'no-cache' });
        if (!res.ok) throw new Error(String(res.status));
        const text = await res.text();
        hand(URL.createObjectURL(new Blob([text], { type: 'text/plain' })), true);
      } catch (err) {
        hand(AI_FILE, false);
      }
    });
    tb.querySelector('[data-text-build-go]')?.addEventListener('click', () => {
      const text = tbText.value || '';
      const parsed = HT().parse(text);
      tbShowErrors(parsed.ok ? null : parsed.errors);
      if (!parsed.ok) { tbErrors?.scrollIntoView({ block: 'nearest' }); return; }
      closeTextBuild();
      if (typeof setSign === 'function') setSign(false);
      keepOnNotes(text);
      buildParsed(parsed, openTextBuild);
    });
  }

  // ON THE NOTES TAB ONLY, as CLEAR is: CALC and TURTLE have their own pages.
  const sync = () => {
    const notes = padShowing === 'notes';
    saveBtn.hidden = !notes;
    buildBtn.hidden = !notes;
    if (tagsBtn) tagsBtn.hidden = !notes;
    if (!notes) errorBox.hidden = true;
  };
  document.querySelectorAll('[data-pad-tab]').forEach(b => b.addEventListener('click', sync));
  sync();

  window.ModelHouseText = Object.freeze({ showErrors, paintTags, setTags, wallsNamedBy, tagsNow, openTextBuild, closeTextBuild });
})();
