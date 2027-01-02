// MODEL.html's page script, part 8 of 22: STRUCTURE, ROOF, one DELETE.
//
// Stage 2 of the split (Movie, 24 Oct: "how can we reduce the MODEL.html
// size in a nice organized way"): the one script the page carried, cut
// at its own section headings and moved here verbatim, in order. The
// parts load one after another as classic scripts and share one scope,
// as they did inside the page; the indent is the page's, kept so every
// line reads as it did there.

  // ── STRUCTURE: PLACING A COLUMN AND A BEAM ───────────────────────────────
  //
  // AN INTEGER ID, AND NOT newDrawingItemId. This is the whole trap in #392's
  // other half. That helper returns the STRING `column-7`, which is what
  // commitWall uses and what the wall reader accepts -- but drawing-format.js
  // reads a column's id at :512 and a beam's at :549 with `Number(id)` and
  // drops the record when it is not an integer. Measured before any of this
  // was written:
  //
  //   F.columns([{ id: 'column-7', point, levelId: 3, view: 'plan' }])  ->  []
  //   F.columns([{ id: 7,          point, levelId: 3, view: 'plan' }])  ->  [ ... ]
  //
  // So the obvious implementation puts a column on the canvas, saves a file
  // that reads correctly, and loses it on the next load with no error at
  // either end. Highest-plus-one rather than a counter, because the format
  // dedupes on id: a repeat drops every record after the first, equally
  // silently.
  const newStructureId = list => {
    let max = 0;
    for (const item of (list || [])) {
      const n = Number(item?.id);
      if (Number.isInteger(n) && n > max) max = n;
    }
    return max + 1;
  };

  // A SECOND UNDO KIND RATHER THAN A WIDER FIRST ONE. The existing 'add' step
  // is wall-shaped -- `drawing.walls.indexOf(step.wall)` -- so pushing a column
  // through it would pop a step, find nothing, and silently spend the
  // drafter's undo. Widening that branch would touch wall undo, which is
  // merged and covered; this leaves it alone.
  const addItem = (list, item) => {
    list.push(item);
    // A SUITE brings the auto strings round to its walls (model/12).
    undoStack.push(foldSuiteRedim({ kind: 'add-item', list, item }));
    markDirty();
    paint();
    return item;
  };

  // ── AUTO: A DECK POST'S FOOTING BY ITS DECK'S HEIGHT ─────────────────
  //
  // jb, 27 Nov 2026: "deck posts over 6ft from grade need pile and under 6ft
  // only need 'elephant foot' ... make those default but allow the user to
  // change the foundation support type". A column on the FOUNDATION plan
  // with a deck (or roof) over it is placed AUTO: its footing is a 10" pile
  // over 6 ft from grade to what it holds, an elephant foot at 6 ft or under
  // (build-house.js autoFooting). It stays AUTO -- answered again after every
  // edit, so raising the deck turns its feet into piles -- until another
  // FOOTING is picked on its panel. Nothing is placed for the drafter.
  const autoFootingFor = column => {
    const CV = window.DraftCutView, B = window.DraftBuildHouse;
    if (!CV || !CV.heldOver || !B || !B.autoFooting || !column?.point) return null;
    if ((column.view || 'plan') !== 'foundation') return null;
    try {
      const env = cutEnv();
      const h = CV.heldOver(env, CV.sectionLevelStack(env), column.point);
      return Number.isFinite(h) ? B.autoFooting(h) : null;
    } catch (e) { return null; }
  };
  const applyAutoFooting = column => {
    const id = autoFootingFor(column);
    if (!id || id === column.footing) return false;
    column.footing = id;
    if (id.startsWith('pile')) delete column.padIn;
    else { delete column.capIn; delete column.capTallIn; delete column.capAboveIn; }
    return true;
  };
  let autoFootingsQueued = false;
  const queueAutoFootings = () => {
    if (autoFootingsQueued || !(drawing?.columns || []).some(c => c && c.footingAuto)) return;
    autoFootingsQueued = true;
    setTimeout(() => {
      autoFootingsQueued = false;
      const changed = (drawing?.columns || []).filter(c => c && c.footingAuto).map(applyAutoFooting).some(Boolean);
      if (changed) paint();
    }, 60);
  };

  // A COLUMN PLACED ON A FLOOR LAYOUT HOLDS THAT FLOOR UP (jb, 30 Nov 2026:
  // "trying to place a elephant foot with a short column under the deck at
  // front and back but the post and elephant foot aren't materializing").
  // The wall rule filed it on this level's WALLS plan, a post standing on
  // this floor and carrying the storey above -- drawn there, never on the
  // layout where it was pressed, and nowhere near the deck. A post under a
  // floor stands on the level that frames it (framesFrom, the same level
  // whose posts the layout draws lighter as `posts-below`): on the
  // FOUNDATION plan under the lowest storey, where AUTO answers pile or
  // elephant foot from the deck's height, else on the walls plan under.
  const columnHome = (levelId, viewId) => {
    if (viewId === 'floor' && typeof framesFrom === 'function') {
      const from = framesFrom(levelId);
      if (from != null && Number(from) !== Number(levelId)) {
        return { levelId: Number(from), view: Number(from) === FOUNDATION_LEVEL_ID ? 'foundation' : 'plan' };
      }
    }
    return { levelId, view: wallHomeView(viewId) };
  };

  const placeColumn = at => {
    const { levelId: activeId, viewId } = onActiveLevel();
    drawing.columns = drawing.columns || [];
    const { levelId, view } = columnHome(activeId, viewId);
    const probe = { point: { x: at.x, y: 0, z: at.z }, view };
    const auto = autoFootingFor(probe);
    return selectPlaced('column', addItem(drawing.columns, {
      id: newStructureId(drawing.columns),
      point: { x: at.x, y: 0, z: at.z },
      levelId,
      // A column answers to the same home-view rule a wall does: everything on
      // this page reads 'plan' except floors. Placed on the FOUNDATION plan it
      // belongs to the foundation, not to a default.
      view,
      // The format's own default, named here rather than left out, so the
      // record this page writes and the record the reader rebuilds are the
      // same object rather than one filled in behind the page's back. Under
      // a deck, AUTO's answer instead.
      footing: auto || 'pad36',
      ...(auto ? { footingAuto: true } : {}),
    }));
  };

  // ROOM TAG: one press puts a tag down, selected, with its NAME box ready to
  // type over. The tool stays armed, so a drafter walks the plan room by room.
  const placeRoomTag = at => {
    const { levelId, viewId } = onActiveLevel();
    if (viewId != null && viewId !== 'plan') {
      sayOnStrip('ROOM TAGS go on the FLOOR PLAN (WALLS) view.');
      return null;
    }
    drawing.roomTags = drawing.roomTags || [];
    // A WHOLE-NUMBER ID, which the format requires, and past every one used:
    // the counter the old page keeps and the highest id in the file both.
    const ids = drawing.roomTags.map(t => Number(t.id)).filter(Number.isInteger);
    const id = Math.max(0, ...ids, (Number(drawing.nextRoomTagId) || 1) - 1) + 1;
    drawing.nextRoomTagId = id + 1;
    // WITH A SMALL SQUARE FOR ITS SHAPE (Movie, 23 Oct): its corners drag
    // out to the walls, or stay a square for a drafter who wants only a name.
    // ITS NAME FROM THE TAB LIST (jb, 30 Nov 2026): BEDROOM n unless Tab
    // picked another before the press. AREA OFF (jb, 30 Nov 2026: "AREA OFF
    // by default - just show the room name"); SHOW AREA turns it on.
    const index = roomTagPick.armed ? roomTagPick.index : 0;
    const tagName = roomTagOffer(index);
    const tag = selectPlaced('roomtag', addItem(drawing.roomTags, {
      id, at: { x: at.x, z: at.z }, levelId, view: 'plan',
      name: tagName, areaShown: false, areaSqFt: 0, underMin: false, stamped: true, layer: ROOM_TAG_LAYER,
      points: roomSquare(at),
    }));
    roomTagPick.index = index;
    roomTagPick.armed = false;
    roomTagPick.tag = tag;
    roomTagPick.name = tagName;
    // THE PICK BOX MOVES TO THE NEW TAG at once, not at the next repaint.
    paint();
    const name = document.querySelector('[data-prop-text="name"]');
    if (name) { name.focus(); name.select(); }
    sayOnStrip(`${tagName} placed -- TAB / SHIFT+TAB for the next name, or type one.`);
    return tag;
  };

  // ── TAB STEPS THE ROOM TAG'S NAME (jb, 30 Nov 2026) ────────────────────
  // "can i have a few room names change by pressing tab when i'm placing
  // it ... BEDROOM (1), WC (1), KITCHEN, LIVING RM, DINING RM, ENTRY,
  // GARAGE, UTIL., MECH." BEDROOM and WC carry the next number free in the
  // WHOLE HOUSE, every level: BEDROOM 1 placed, the next offered is BEDROOM
  // 2 (and a BEDROOM 2 deleted is offered again). A WC 1 / WC 2 washroom
  // dropped from BUILD is a tag named WC 1 / WC 2 too, so it counts. WC BF1
  // and the like do not.
  //
  // Tab with the tag just dropped still picked (and its name not typed
  // over) renames THAT tag; Tab before the press picks the name the next
  // press puts down. Every press after a placed tag starts at BEDROOM again.
  // Shift+Tab steps back. The list wraps.
  const ROOM_TAG_NAMES = Object.freeze([
    { base: 'BEDROOM', numbered: true }, { base: 'WC', numbered: true },
    { base: 'KITCHEN' }, { base: 'LIVING RM' }, { base: 'DINING RM' },
    { base: 'ENTRY' }, { base: 'GARAGE' }, { base: 'UTIL.' }, { base: 'MECH.' },
  ]);
  const roomTagPick = { index: 0, armed: false, tag: null, name: null };
  const roomTagOffer = (index, skip = null) => {
    const entry = ROOM_TAG_NAMES[((index % ROOM_TAG_NAMES.length) + ROOM_TAG_NAMES.length) % ROOM_TAG_NAMES.length];
    if (!entry.numbered) return entry.base;
    const ladder = new RegExp(`^${entry.base} ?(\\d+)$`);
    const taken = new Set((drawing.roomTags || [])
      .filter(t => t !== skip)
      .map(t => ladder.exec(String(t.name || '').replace(/\s+/g, ' ').trim().toUpperCase()))
      .filter(Boolean).map(m => Number(m[1])));
    let n = 1;
    while (taken.has(n)) n += 1;
    return `${entry.base} ${n}`;
  };
  const roomTagJustPlaced = () => {
    const tag = roomTagPick.tag;
    return tag && selection.length === 1 && selection[0].item === tag
      && (drawing.roomTags || []).includes(tag) && tag.name === roomTagPick.name ? tag : null;
  };
  // ── BUILDING AREA TAG (jb, 3 Dec 2026) ──────────────────────────────
  // "instead of 3 seperate stamps make one stamp with 3 items so when the
  // scale changes they stay positioned properly": a room tag carrying
  // `stamp` (area-stamp.js), its rows MAIN FL, 2ND FL and TOTAL AREA to
  // start. No area shape: it labels the building, it measures no room.
  // Reached from the ROOM TAG key's pop-out (model/14), and a ROOM TAG's
  // panel turns one into the other (model/15).
  const AREA_TAG_NAME = 'BUILDING AREAS';
  const areaTagStamp = () => (window.DraftAreaStamp
    ? window.DraftAreaStamp.starting(drawing.levels || [])
    : { arrange: 'column', rows: [{ label: 'TOTAL AREA', src: 'total' }] });
  const placeAreaTag = at => {
    const { levelId, viewId } = onActiveLevel();
    if (viewId != null && viewId !== 'plan') {
      sayOnStrip('A BUILDING AREA TAG goes on the FLOOR PLAN (WALLS) view.');
      return null;
    }
    drawing.roomTags = drawing.roomTags || [];
    const ids = drawing.roomTags.map(t => Number(t.id)).filter(Number.isInteger);
    const id = Math.max(0, ...ids, (Number(drawing.nextRoomTagId) || 1) - 1) + 1;
    drawing.nextRoomTagId = id + 1;
    const tag = selectPlaced('roomtag', addItem(drawing.roomTags, {
      id, at: { x: at.x, z: at.z }, levelId, view: 'plan',
      name: AREA_TAG_NAME, areaSqFt: 0, underMin: false, stamped: true, layer: ROOM_TAG_LAYER,
      stamp: areaTagStamp(),
    }));
    paint();
    sayOnStrip('BUILDING AREA TAG placed -- its rows, ARRANGE and JUSTIFY are in OBJ / PROP.');
    return tag;
  };
  // A ROOM TAG BECOMES ONE, AND BACK (jb, 3 Dec 2026: "maybe make it
  // possible to switch a ROOM TAG to a BUILDING TAG"). A stamp measures no
  // room, so the tag's area shape and size line go (UNDO brings them back);
  // turned back it is a plain tag with the small square a new one starts with.
  // The patch for writeRoomTagProps (model/15).
  const areaTagSwitch = (tag, on) => (on
    ? { stamp: areaTagStamp(), points: null, size: null, areaShown: null, nameShown: null, flooring: null }
    : { stamp: null, name: tag.name === AREA_TAG_NAME ? 'ROOM' : tag.name, points: roomSquare(tag.at), areaShown: false });
  // ── EVERY GARAGE GETS A GARAGE ROOM TAG WITH ITS AREA (jb, 9 Dec 2026) ──
  // "can we take of the PURPLE garage mark - i think its old version. can
  // we place a new GARAGE tag showing the AREA". The purple word was drawn
  // by the outline painter at the garage trace's corner average (render-2d
  // drawOutlines2D), which on an L garage could land outside the garage,
  // and it never printed. In its place: a real ROOM TAG named GARAGE, its
  // shape the garage's loop (the outline, out to the wall faces and along
  // the house wall, the same loop areas.js measures the garage slab by),
  // AREA ON, so it is picked, moved, renamed and printed like any tag.
  //
  // ONCE PER GARAGE. The outline remembers it was tagged (`garageTag`), so
  // a drafter who deletes the tag is not handed it back on the next edit or
  // the next open. The tag remembers its garage (`garageOf`): a garage
  // build taken back with UNDO takes its tag with it, and a garage that
  // comes back gets a fresh one. An old file with a garage gets its tag on
  // open; one already carrying a GARAGE tag inside the garage keeps that.
  const GARAGE_TAG_NAME = 'GARAGE';
  const garageTagsGone = new Set();
  // The spot inside the loop farthest from its edges, so the name sits in
  // the middle of an L garage and never outside it.
  const ringEdgeGap = (ring, pt) => ring.reduce((best, a, i) => {
    const b = ring[(i + 1) % ring.length];
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.z - a.z) * dz) / len2)) : 0;
    return Math.min(best, Math.hypot(pt.x - (a.x + t * dx), pt.z - (a.z + t * dz)));
  }, Infinity);
  const garageTagSpot = ring => {
    const xs = ring.map(p => p.x), zs = ring.map(p => p.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const edgeGap = pt => ringEdgeGap(ring, pt);
    const N = 40;
    let best = null;
    for (let i = 1; i < N; i += 1) {
      for (let j = 1; j < N; j += 1) {
        const pt = { x: x0 + ((x1 - x0) * i) / N, z: z0 + ((z1 - z0) * j) / N };
        if (!pointInRing(ring, pt)) continue;
        const gap = edgeGap(pt);
        if (!best || gap > best.gap + 1e-9) best = { pt, gap };
      }
    }
    if (!best) return null;
    // To the inch, so the saved file reads cleanly.
    return { x: Math.round(best.pt.x * 12) / 12, z: Math.round(best.pt.z * 12) / 12 };
  };
  const garageLoop = outline => {
    const G = window.DraftGeometry2D;
    const pts = (outline.points || []).some(p => Number(p.bulge))
      && G?.flattenLoop ? G.flattenLoop(outline.points) : (outline.points || []);
    return pts.map(p => ({ x: Number(p.x), z: Number(p.z) }))
      .filter(p => Number.isFinite(p.x) && Number.isFinite(p.z));
  };
  // ONLY A GARAGE THAT IS BUILT, ON ITS OWN STOREY. A trace waiting for the
  // bone is copied onto every level (SITE, ROOF, FOUNDATION and all), and
  // the purple word was painted on each copy; the tag goes only where the
  // garage stands as walls on a floor plan -- a plan wall along or inside
  // its loop.
  const GARAGE_TAG_SKIP_LEVELS = new Set([1, 6, 7, 8]); // FOUNDATION, CEILING, ROOF, SITE
  const garageBuiltOn = (ring, levelId) => !GARAGE_TAG_SKIP_LEVELS.has(levelId)
    && (drawing.walls || []).some(wall => {
      if (!wall || Number(wall.levelId) !== levelId || (wall.view && wall.view !== 'plan')) return false;
      const a = wall.start, b = wall.end;
      if (!a || !b) return false;
      const mid = { x: (Number(a.x) + Number(b.x)) / 2, z: (Number(a.z) + Number(b.z)) / 2 };
      return pointInRing(ring, mid) || ringEdgeGap(ring, mid) < 1;
    });
  // Returns true when it changed the drawing.
  const settleGarageTags = () => {
    if (!drawing || drawing.standalone || drawing.suiteKind || drawing.shelfKind) return false;
    drawing.roomTags = drawing.roomTags || [];
    const outlines = (drawing.outlines || []).filter(o => o && o.garage === true && o.site !== true);
    const ids = new Set(outlines.map(o => String(o.id)));
    let changed = false;
    // A TAG WHOSE GARAGE IS GONE goes with it.
    for (let i = drawing.roomTags.length - 1; i >= 0; i -= 1) {
      const tag = drawing.roomTags[i];
      if (tag?.garageOf && !ids.has(String(tag.garageOf))) {
        garageTagsGone.add(String(tag.garageOf));
        drawing.roomTags.splice(i, 1);
        changed = true;
      }
    }
    outlines.forEach(outline => {
      const key = String(outline.id || '');
      if (!key) return;
      const own = drawing.roomTags.some(t => String(t?.garageOf || '') === key);
      if (own) { if (!outline.garageTag) { outline.garageTag = true; changed = true; } return; }
      // TAGGED BEFORE and the tag deleted by the drafter: left alone -- unless
      // it went because its garage did, and the garage is back.
      if (outline.garageTag && !garageTagsGone.has(key)) return;
      garageTagsGone.delete(key);
      const ring = garageLoop(outline);
      if (ring.length < 3 || !garageBuiltOn(ring, Number(outline.levelId))) return;
      outline.garageTag = true;
      changed = true;
      // A GARAGE TAG THE DRAFTER ALREADY PUT IN IT is the one it keeps.
      const levelId = Number(outline.levelId);
      const theirs = drawing.roomTags.some(t => t && !t.stamp && Number(t.levelId) === levelId
        && /GARAGE/.test(String(t.name || '').toUpperCase()) && t.at && pointInRing(ring, t.at));
      if (theirs) return;
      const at = garageTagSpot(ring);
      if (!at) return;
      const tagIds = drawing.roomTags.map(t => Number(t.id)).filter(Number.isInteger);
      const id = Math.max(0, ...tagIds, (Number(drawing.nextRoomTagId) || 1) - 1) + 1;
      drawing.nextRoomTagId = id + 1;
      drawing.roomTags.push({
        id, at, levelId, view: 'plan',
        name: GARAGE_TAG_NAME, areaSqFt: Math.abs(ring.reduce((sum, p, i) => {
          const q = ring[(i + 1) % ring.length];
          return sum + (p.x * q.z - q.x * p.z) / 2;
        }, 0)), underMin: false, stamped: true, layer: ROOM_TAG_LAYER,
        points: ring, garageOf: key,
      });
    });
    return changed;
  };
  let garageTagsQueued = false;
  const queueGarageTags = () => {
    if (garageTagsQueued) return;
    garageTagsQueued = true;
    setTimeout(() => {
      garageTagsQueued = false;
      if (settleGarageTags()) paint();
    }, 0);
  };

  // THE STRIP SAYS IT when the tool is armed (model/09 toolListeners).
  const roomTagToolArmed = () => {
    roomTagPick.armed = false;
    roomTagPick.tag = null;
    sayOnStrip(`ROOM TAG: click to place ${roomTagOffer(0)} -- TAB / SHIFT+TAB change the name.`);
  };
  window.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || activeTool !== 'roomtag') return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const target = event.target;
    const nameBox = target instanceof HTMLElement && target.matches('[data-prop-text="name"]') ? target : null;
    const typing = target instanceof HTMLElement
      && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
    const tag = roomTagJustPlaced();
    // A NAME BEING TYPED, or any other box, keeps Tab as the browser's.
    if (typing && !(nameBox && tag && nameBox.value.trim().toUpperCase() === tag.name)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const step = event.shiftKey ? -1 : 1;
    const len = ROOM_TAG_NAMES.length;
    roomTagPick.index = (((roomTagPick.index + step) % len) + len) % len;
    if (tag) {
      tag.name = roomTagOffer(roomTagPick.index, tag);
      roomTagPick.name = tag.name;
      markDirty();
      showSelectionProps();
      paint();
      const box = document.querySelector('[data-prop-text="name"]');
      if (box) { box.focus(); box.select(); }
      sayOnStrip(`${tag.name} -- TAB / SHIFT+TAB for the next name, or type one.`);
      return;
    }
    if (!roomTagPick.armed) { roomTagPick.armed = true; if (step > 0) roomTagPick.index = 1; else roomTagPick.index = len - 1; }
    sayOnStrip(`ROOM TAG: click to place ${roomTagOffer(roomTagPick.index)} -- TAB / SHIFT+TAB change the name.`);
  }, true);

  // WHAT WAS JUST PLACED IS WHAT IS SELECTED, exactly as commitWall does for a
  // wall. It is also what gives the properties panel something to show: this
  // page cannot hit-test a column, so the placement is the only moment the
  // selection can arrive.
  const selectPlaced = (type, item) => {
    setSelection([{ type, item }]);
    return item;
  };

  let beamStart = null;
  const beamPress = at => {
    if (!beamStart) { beamStart = { x: at.x, y: 0, z: at.z }; paint(); return null; }
    const end = { x: at.x, y: 0, z: at.z };
    // A BEAM OF NO LENGTH IS NOT A BEAM, and the reader agrees: the format
    // drops anything under 0.001 (drawing-format.js:553). Writing one would
    // put a record in the file that vanishes on load -- the same silent loss
    // as a string id, by a different route. Treat the second press as a
    // correction, exactly as drawPress does for a wall.
    if (Math.hypot(end.x - beamStart.x, end.z - beamStart.z) < 0.001) {
      beamStart = end; paint(); return null;
    }
    // A BEAM DRAWN ON A FLOOR LAYOUT HOLDS THAT FLOOR UP (jb, 12 Dec 2026),
    // as a column placed there does: filed on the level that frames it
    // (columnHome), so it shows on this layout, in bold, where it was drawn.
    const { levelId: activeId, viewId } = onActiveLevel();
    const { levelId, view } = columnHome(activeId, viewId);
    drawing.beams = drawing.beams || [];
    const beam = addItem(drawing.beams, {
      id: newStructureId(drawing.beams),
      start: beamStart,
      end,
      levelId,
      view,
      // Named for the same reason footing is: the record this page writes and
      // the record the reader rebuilds should be the same object, not one
      // filled in behind the page's back.
      mode: 'flush',
    });
    // No chaining: a beam is one span between two supports, not a run. The
    // next beam starts where the drafter next presses.
    beamStart = null;
    return selectPlaced('beam', beam);
  };

  // ── LINE: THE WALL'S GESTURE, A LINE'S RECORD ─────────────────────────────
  //
  // Movie, 1 Oct, gave LINE two presses and one line; 5 Oct: "make the line
  // act like the WALL everything the same". So LINE now goes through
  // drawPress with the wall -- chaining, T-square, foot, corner snap, tracking
  // rays, LENGTH and ANGLE -- and only this decides what a piece writes. The
  // ends are POOLED like every other line's, so a line drawn onto a line's
  // corner shares it, and layer `draft` is what the reader gives any line
  // whose layer it does not know.
  // A STRING IS ONE ASSEMBLY (Movie, 28 Oct: "when i initially draw a
  // 'string' of lines, id like those string to be grouped initially, user
  // would need to BUST it" -- "when you draw a string of 3 lines they should
  // be assembled right after you draw them. you would need to bust them, and
  // then you could re ASSEMBLY Y them" -- lines and walls both). Every piece
  // of a chain is kept here; when the chain ends -- ENTER, a double-click,
  // ESC, another tool, or a fresh first point -- two or more become one
  // assembly, as ASSEMBLY (Y) + ENTER makes one. ASSEMBLY BUST splits it.
  let drawnChain = [];
  sealDrawnChain = () => {
    const chain = drawnChain;
    if (chain.length && drawStart && drawStart === chain[chain.length - 1].item.end) return;
    drawnChain = [];
    const live = chain.filter(entry => (entry.type === 'line' ? drawing?.lines : drawing?.walls)?.includes(entry.item));
    if (live.length < 2 || live.some(entry => groupOf(entry))) return;
    const n = Number(drawing.nextGroupId) > 0 ? Number(drawing.nextGroupId) : groups().length + 1;
    const allLines = live.every(entry => entry.type === 'line');
    const firstWall = live.find(entry => entry.type === 'wall')?.item;
    drawing.groups = drawing.groups || [];
    const group = {
      id: `group-${n}`,
      name: `${allLines ? 'LINES' : 'WALLS'} ${n}`,
      fixed: true,
      stretchBehavior: 'rigid',
      members: live.map(entry => ({ type: entry.type, id: entry.item.id })),
      wallSettings: firstWall ? { wallType: firstWall.wallType, baseHeight: firstWall.baseHeight,
        topHeight: firstWall.topHeight, refLine: firstWall.refLine } : null,
    };
    drawing.groups.push(group);
    drawing.nextGroupId = n + 1;
    if (selection.some(entry => live.some(l => l.item === entry.item))) setSelection(itemsOfGroup(group));
    markDirty();
  };
  const commitDrawn = (from, to) => {
    const made = commitDrawnPiece(from, to);
    if (drawnChain.length && from !== drawnChain[drawnChain.length - 1].item.end) {
      const was = drawStart; drawStart = null; sealDrawnChain(); drawStart = was;
    }
    drawnChain.push(made);
    return made;
  };
  const commitDrawnPiece = (from, to) => {
    if (activeTool === 'railing' && window.ModelRailings) return window.ModelRailings.commit(from, to);
    if (activeTool !== 'line') {
      // PONY WALL (jb, 2 Dec 2026), model/27: the WALL tool's second choice.
      const wall = commitWall(from, to, brushOptions('wall'));
      return { type: 'wall', item: window.ModelPonyWalls ? window.ModelPonyWalls.decorate(wall) : wall };
    }
    const { levelId, viewId } = onActiveLevel();
    const lineView = lineHomeView(viewId);
    drawing.lines = drawing.lines || [];
    const line = addItem(drawing.lines, {
      id: newDrawingItemId('line'),
      start: poolVertex({ x: from.x, z: from.z }, levelId, lineView),
      end: poolVertex({ x: to.x, z: to.z }, levelId, lineView),
      levelId,
      view: lineView,
      layer: 'draft',
      // AN ARC PIECE (jb, 11 Nov): the run's ARC / 3-POINT ARC mode says how
      // much this piece bends (19-line-arcs.js); straight is 0.
      bulge: typeof lineRunBulge === 'function' ? lineRunBulge(from, to) : 0,
      // THE LAST STYLE CHOSEN STICKS (Movie, 19 Oct): the next line drawn
      // takes the weight, colour and style the panel last set.
      ...lineStyleDefaults(),
      // The LINE key's CONSTRUCTION row (19-line-arcs.js, jb 21 Dec 2026).
      ...(typeof lineConstructionField === 'function' ? lineConstructionField() : {}),
    });
    return { type: 'line', item: line };
  };

  // ── ROOF: THE FOOTPRINT IS THE GESTURE ────────────────────────────────────
  //
  // Parity with MODEL.dc.html:16704 `_buildRoofFromShape` -- the from-a-shape
  // rework, board #31 -- and with nothing else. The old page has a SECOND way
  // in: click an edge, click the side the body runs toward, drop a square
  // (:16584 `_handleRoofClick`, phases 'edge' / 'direction' / 'overhang').
  // That path is deliberately not ported. It is a second control on one piece
  // of state, which is the drift this page was rebuilt to end, and the order
  // is explicit: no new entry path.
  //
  // WHAT IS WRITTEN IS drawing-format.js:490's record, key for key. Every
  // field below is one that validator already rebuilds, so the roof this
  // gesture writes and the roof the reader restores are the same object.
  //
  // POINTS ARE PLAIN, NOT POOLED. Walls pool their endpoints through
  // poolVertex(pt, levelId, viewId), but that pool is keyed by VIEW and a roof
  // has none -- roofs take the level-only rule (see roofs(), :2221). A roof
  // corner filed under a view roofs do not have is a corner nothing can find
  // again. The old page pools because its node drag hit-tests roof vertices;
  // this page has no such gesture, so pooling here would add state with no
  // way to reach it.
  //
  // 5.5 IS NOT A CHOICE THE PANEL MAKES, AND NOT A NUMBER THIS PAGE OWNS.
  // drawing-format.js writes `fascia` unconditionally on load, so a
  // drafter-set one would be dropped on the next open -- store-vs-derive, the
  // bug class task #28 named. The panel DERIVES the heel and stores nothing,
  // and it takes the fascia from the module that decides what a roof record
  // is rather than keeping a second 5.5 here to drift from it.
  const ROOF_FASCIA_IN = window.DraftDrawingFormat.ROOF_FASCIA_IN;
  const ROOF_EDGE_GRAB_PX = 12;
  let roofOverhangFt = 2;   // drawing-format.js:503's own default
  let roofPitch = 4;        //  ..and :504's

  // THE HEEL IS NOT RE-DERIVED HERE. drawing-format.js owns
  // `fasciaIn + overhangFt * pitch` beside the fascia it starts from, and
  // proto/section-table-harness.js:204 measures it (5.5, 2, 4 -> 13.5);
  // project-page.js delegates to the same function. A second copy in this file
  // would be a second answer the moment either moved.
  //
  // IT IS READ FROM A MODULE THIS PAGE ALREADY LOADS. Getting it from
  // project-page.js instead cost nothing at the panel and 1855 lines at the
  // door, and tests/model-html-tier1.spec.js:244 -- the guard on what this
  // page is allowed to depend on -- went red for exactly that reason.
  const roofHeelIn = () =>
    window.DraftDrawingFormat.roofHeelIn(ROOF_FASCIA_IN, roofOverhangFt, roofPitch);

  // The footprint the roof is cut from: the level's outline, offset OUT by the
  // overhang. Last one wins, as the old page takes the last shape (:16718).
  const roofSourceOutline = () => {
    const list = outlines().filter(o => (o.points || []).length >= 3);
    return list.length ? list[list.length - 1] : null;
  };

  const buildRoofFromFootprint = () => {
    const { levelId } = onActiveLevel();
    const source = roofSourceOutline();
    if (levelId == null || !source) return null;
    const pts = window.DraftGeometry2D.offsetOutline(
      source.points.map(pt => ({ x: pt.x, z: pt.z })), roofOverhangFt);
    // An offset that collapses the loop is not a roof. Writing the degenerate
    // one would put a record in the file that drawing-format.js:494 drops on
    // load -- present on screen, gone after a reload, which is the silent loss
    // beamPress refuses for the same reason.
    if (!Array.isArray(pts) || pts.length < 3) return null;
    drawing.roofs = drawing.roofs || [];
    return addItem(drawing.roofs, {
      id: newDrawingItemId('roof'),
      points: pts.map(pt => ({ x: pt.x, z: pt.z })),
      levelId,
      sourceLevelId: source.levelId ?? null,
      sourceShapeId: source.id || null,
      edges: pts.map(() => 'eave'),
      overhang: roofOverhangFt,
      pitch: roofPitch,
      fascia: ROOF_FASCIA_IN,
      layer: 'A-ROOF',
    });
  };

  // Nearest roof EDGE to a world point, threshold converted at the current
  // zoom exactly as wallAt does, so the grab stays 12px on screen at any
  // scale. Mirrors MODEL.dc.html:_findRoofEdgeAt, whose threshold is the same
  // conversion written through the frustum instead of view.scale.
  const roofEdgeAt = worldPt => {
    const G = window.DraftGeometry2D;
    const thresh = ROOF_EDGE_GRAB_PX / view.scale;
    let best = null, bestD = thresh;
    roofs().forEach(roof => {
      const pts = roof.points || [];
      pts.forEach((pt, index) => {
        const next = pts[(index + 1) % pts.length];
        const { d } = G.pointToSegment(worldPt, { start: pt, end: next });
        if (d < bestD) { bestD = d; best = { roof, index }; }
      });
    });
    return best;
  };

  // A GABLE IS PLACED BY FLIPPING AN EDGE, NOT BY DRAWING ONE (the BONE note's
  // ruled pick-target model). The press does nothing at all when it lands off
  // every edge -- it does not start a roof, because there is only one way to
  // start one and it is the panel's button.
  const roofPress = at => {
    const hit = roofEdgeAt(at);
    if (!hit) return null;
    // A JOINT is where two pieces of a busted roof meet (or an edge laid
    // against a wall): not an end to flip. The panel's EDGE row changes it.
    if (hit.roof.edges[hit.index] === 'joint') {
      sayOnStrip('That edge is a JOINT where this piece meets the next. Change it on the EDGE row in PROPERTIES.');
      return hit;
    }
    const was = hit.roof.edges[hit.index] === 'gable' ? 'gable' : 'eave';
    const now = was === 'gable' ? 'eave' : 'gable';
    // ONE PIECE OF A STEPPED END AT A TIME (jb, 15 Nov 2026; model/15
    // jogEndPress): the roof is cut into the pieces the press asks for --
    // two gables, or one part hipped -- with its own UNDO.
    if (typeof jogEndPress === 'function' && jogEndPress(hit.roof, hit.index, now)) return hit;
    hit.roof.edges[hit.index] = now;
    // A FOURTH UNDO KIND rather than a wider existing one, for the reason
    // addItem's comment gives: 'add-item' pops a record OUT of a list, and a
    // tag flip adds nothing. Undoing one through that branch would splice a
    // whole roof away for a one-word change.
    undoStack.push({ kind: 'edge-tag', roof: hit.roof, index: hit.index, was });
    markDirty();
    paint();
    return hit;
  };

  // ── A SINGLE SLOPE ROOF, DRAWN BY HAND (Movie, 21 Oct) ───────────────────
  //
  // "lets make a POPUP and we can put different ROOF options in there fo
  // SPECIAL roofs" -- "option 1 - simple 1 slope roof". Drawn on a storey
  // (his PHASE 2: the 10 ft of main floor beside PHASE 1, the 2nd floor set
  // back from it), in three steps: "first ... the edge line ... where of the
  // ext wall bearing line ... a line that follows the main floor ext wall";
  // then "the DIRECTION OF SLOPE - mark the EAVE side"; then "the ROOF shape"
  // -- "the user will need to draw their eave overhang, shape of the roof
  // (looking down from above)". The pitch is the PROJECT's to start ("they
  // can change it"). It sits on the storey BELOW the one it is drawn on, and
  // shows on that one and on the ROOF plan (`drawnOn`).
  // `var`: the painter reads it from the first paint, before this line runs.
  // A GABLE ROOF (Movie, 22 Oct: "a 2-sided ... gable roof with 2 edges
  // specified (opposite edges PEAK will be in the middle and eaves on
  // outside (the 2nd 'eave direction' q from the 1 slope would be answered
  // when they place 2nd edge"; "for this one ASK overhang (and pitch)") is the
  // same steps' `kind: 'gable'`: a second bearing line c-d where the shed
  // marks its slope, then the questions instead of an outline.
  var shedRoof = null;   // { kind, stage: 'bearing'|'slope'|'shape'|'bearing2'|'ask', a, b, c, d, down, corners }
  const roofPickCard = document.querySelector('[data-roof-pick]');
  const storeyHere = () => !boneyardActive
    && floorsOf(drawing?.levels).some(l => Number(l.id) === Number(activeLevelId()));
  // THE STOREY IT BEARS ON: the one under this, or this one on the lowest.
  const shedBearsOn = () => {
    const list = floorsOf(drawing?.levels);
    const i = list.findIndex(l => Number(l.id) === Number(activeLevelId()));
    return i > 0 ? Number(list[i - 1].id) : Number(activeLevelId());
  };
  const shedWallsBelow = () => (drawing?.walls || []).filter(w => Number(w.levelId) === shedBearsOn()
    && (w.view || 'plan') !== 'foundation' && w.start && w.end);
  // THE BEARING LINE SNAPS TO THE WALLS UNDER IT: an end in reach, else the
  // nearest point along one, else the page's own snap.
  const shedSnap = at => {
    const G = window.DraftGeometry2D;
    const reach = SELECT_GRAB_PX / view.scale;
    let best = null, bestD = reach;
    shedWallsBelow().forEach(w => [w.start, w.end].forEach(p => {
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      if (d < bestD) { bestD = d; best = { x: p.x, z: p.z }; }
    }));
    if (best) return best;
    bestD = reach;
    shedWallsBelow().forEach(w => {
      const { d, point } = G.pointToSegment(at, w);
      if (d < bestD && point) { bestD = d; best = { x: point.x, z: point.z }; }
    });
    return best || loopPoint(at);
  };
  // THE T-SQUARE HOLDS, as it does for a wall (Movie, 21 Oct: "i need the T
  // SQUARE to work for when i draw the roof lower wall bearing line"): the
  // bearing line's far end squared to its first, and each corner of the
  // outline squared to the one before. The snap goes first and the square
  // may only slide it along the axis, the wall's own order.
  const shedPoint = (s, at) => {
    if (s.stage === 'bearing') return s.a ? squareTo(s.a, shedSnap(at)) : shedSnap(at);
    if (s.stage === 'bearing2') return s.c ? squareTo(s.c, shedSnap(at)) : shedSnap(at);
    const last = s.corners[s.corners.length - 1];
    return last ? squareTo(last, loopPoint(at)) : loopPoint(at);
  };
  // THE EDGE IN HAND, for the LENGTH box (Movie, 21 Oct: "i need the LENGTH
  // input box to work when I press "R" or "L" or just go into the box and
  // start typeing"): the bearing line from its first point, or the outline
  // from its last corner, to where the next press would land.
  function shedRun() {
    const s = shedRoof;
    if (!s || activeTool !== 'roof' || !cursorWorld) return null;
    const from = s.stage === 'bearing' ? s.a : s.stage === 'bearing2' ? s.c
      : s.stage === 'shape' ? s.corners[s.corners.length - 1] : null;
    return from ? { from, to: shedPoint(s, cursorWorld) } : null;
  }
  // A TYPED LENGTH PUTS THE POINT DOWN that far along the way the cursor
  // points (squared, if the T-square is lit), as a press would.
  function shedByTyped(feet) {
    const s = shedRoof, run = shedRun();
    if (!run) return false;
    const dx = run.to.x - run.from.x, dz = run.to.z - run.from.z, len = Math.hypot(dx, dz);
    if (len < 1e-6) { sayOnStrip('Point the cursor the way it goes first.'); return true; }
    const p = { x: run.from.x + dx / len * feet, z: run.from.z + dz / len * feet };
    if (s.stage === 'bearing') {
      s.b = p;
      shedFirstLineDone(s);
    } else if (s.stage === 'bearing2') {
      gableSecondLine(s, p);
    } else {
      s.corners.push(p);
    }
    paint();
    return true;
  }
  const SHED_SAYS = {
    bearing: 'SHED ROOF 1/3: click two points along the wall the roof sits on.',
    slope: 'SHED ROOF 2/3: click the EAVE side -- the way the roof slopes down.',
    shape: 'SHED ROOF 3/3: click the roof’s outline from above, overhang and all; close on the first corner or ENTER.',
  };
  const GABLE_SAYS = {
    bearing: 'GABLE ROOF 1/3: click two points along the wall one eave sits on.',
    bearing2: 'GABLE ROOF 2/3: click two points along the opposite wall -- the other eave. The peak runs between them.',
    ask: 'GABLE ROOF 3/3: the overhangs and the pitch, then MAKE ROOF.',
  };
  // ── A ROOF PIECE, DRAWN BY HAND (jb, 13 Nov 2026) ───────────────────────
  //
  // The HAND ROOF's own tool, beside the two special roofs: with AUTO ROOF
  // off (or a busted roof to finish by hand) the drafter draws each plane as
  // a piece. The outline from above, overhang and all, as the single slope
  // roof's is; then ONE PRESS NAMES THE EAVE EDGE (the low side) and the
  // rest start as GABLE -- except an edge laid along another roof's edge,
  // which is a JOINT, so pieces drawn side by side join like a busted roof.
  // Pitch, overhang and fascia are the PROJECT's to start and the ROOF
  // panel's after; the piece is a hand roof from birth (`follows: 'none'`).
  // On a storey it sits on the storey below and shows on both plans, as the
  // single slope roof does; on the ROOF plan it sits on the top storey.
  const PIECE_SAYS = {
    shape: 'ROOF PIECE 1/2: click the piece’s outline from above, overhang and all; close on the first corner or ENTER.',
    eave: 'ROOF PIECE 2/2: click the EAVE edge -- the low side the piece slopes down to.',
  };
  const startPieceRoof = () => {
    if (roofPickCard) roofPickCard.hidden = true;
    shedRoof = { kind: 'piece', stage: 'shape', a: null, b: null, down: null, corners: [], ring: null };
    sayOnStrip(PIECE_SAYS.shape);
    paint();
  };
  // ── A HIP ROOF OFF THE WALL LINE (jb, 13 Nov 2026) ────────────────────────
  //
  // "can i make one where i draw an outline and it will make a hip/pyramid
  // style roof from it" -- "i'd like to draw the line on the ext wall and
  // make the roof create the desired overhang". The outline is clicked ON
  // THE EXTERIOR WALL LINE; the tool pushes it out by the PROJECT's overhang
  // (the SIDE OVERHANG on a gable end) and every edge starts as an EAVE, so
  // the solver raises the hip, or the pyramid, by itself. Then any edge
  // pressed is a GABLE end (pressed again, an eave again); ENTER, SPACE or
  // the right click finish. The wall ring is kept as the footprint.
  const HIP_SAYS = {
    shape: 'HIP ROOF 1/2: click the outline ON the exterior wall line, or click a SHAPE or a ring of LINES to take it whole; close on the first corner or ENTER. The overhang is added for you.',
    gables: 'HIP ROOF 2/2: click any edge that is a GABLE end (click again for an eave). ENTER or right-click finishes.',
  };
  const startHipRoof = () => {
    if (roofPickCard) roofPickCard.hidden = true;
    shedRoof = { kind: 'hip', stage: 'shape', a: null, b: null, down: null, corners: [], ring: null, wallRing: null, gables: new Set() };
    sayOnStrip(HIP_SAYS.shape);
    paint();
  };
  // THE RING THE HIP STANDS AT: the wall ring pushed out per edge, a gable
  // end by the side overhang, an eave by the main one.
  const hipOvers = s => {
    const { overhangFt, sideOverhangFt } = window.DraftLevelAssembly.projectRoofFor(drawing, 'house', drawing.buildType);
    const eave = Number((overhangFt > 0 ? overhangFt : 0).toFixed(4));
    const gable = Number((sideOverhangFt > 0 ? sideOverhangFt : 0).toFixed(4));
    return s.wallRing.map((p, i) => (s.gables.has(i) ? gable : eave));
  };
  const hipRing = s => {
    const G = window.DraftGeometry2D;
    const out = G.offsetOutlineVariable(s.wallRing, hipOvers(s));
    const ok = out.length === s.wallRing.length && out.every(p => Number.isFinite(p.x) && Number.isFinite(p.z));
    return ok ? out.map(p => ({ x: p.x, z: p.z })) : s.wallRing.map(p => ({ x: p.x, z: p.z }));
  };
  function hipOutlineDone(s) {
    const G = window.DraftGeometry2D;
    const ring = s.corners.map(p => ({ x: p.x, z: p.z }));
    if (ring.length < 3) { sayOnStrip('A hip roof needs at least three corners.'); return null; }
    if (G.selfIntersects(ring)) { sayOnStrip('That outline crosses itself, so it encloses no roof.'); return null; }
    s.wallRing = ring;
    s.ring = hipRing(s);
    s.stage = 'gables';
    sayOnStrip(HIP_SAYS.gables);
    paint();
    return s;
  }
  // A PRESS ON AN EDGE FLIPS IT between eave and gable end; the ring moves
  // with it, since the two overhangs can differ.
  const hipGablePress = at => {
    const s = shedRoof;
    const index = pieceEdgeAt(s.ring, at) ?? pieceEdgeAt(s.wallRing, at);
    if (index == null) { sayOnStrip('Click ON an edge to make it a GABLE end, or ENTER to finish the hip roof.'); return; }
    if (s.gables.has(index)) s.gables.delete(index); else s.gables.add(index);
    s.ring = hipRing(s);
    const n = s.gables.size;
    sayOnStrip(`${n ? `${n} GABLE end${n > 1 ? 's' : ''}` : 'Every edge an eave'} -- ENTER or right-click finishes, or click another edge.`);
    paint();
  };
  // ── A HIP ROOF OFF A PICKED SHAPE (jb, 8 Dec 2026) ──────────────────────
  //
  // "can we make it so the user can pick a line shape that the user wants the
  // roof to take dimensions of". At HIP ROOF 1/2 the first press, ON the edge
  // of a SHAPE or of a ring of LINES meeting end to end (or inside a SHAPE),
  // takes that loop's corners whole as the WALL line: the overhang is added
  // as for a clicked outline and the tool goes on to 2/2. The shape or the
  // lines stay where they are (jb: "allow the user to do what he needs to
  // with it"). A press anywhere else starts a clicked outline as before.
  const HIP_LOOP_JOIN_FT = 1 / 48;
  // CORNERS ONLY: a point standing in a straight run (a line split in two)
  // is no corner of the roof, and a doubled point is none either.
  const hipLoopCorners = pts => {
    let ring = pts.map(p => ({ x: Number(p.x), z: Number(p.z) }))
      .filter(p => Number.isFinite(p.x) && Number.isFinite(p.z));
    for (let pass = 0; pass < 2 && ring.length > 3; pass += 1) {
      ring = ring.filter((p, i) => {
        const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length];
        if (Math.hypot(p.x - a.x, p.z - a.z) < HIP_LOOP_JOIN_FT) return false;
        const ax = p.x - a.x, az = p.z - a.z, bx = b.x - p.x, bz = b.z - p.z;
        const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
        if (!la || !lb) return false;
        return Math.abs(ax * bz - az * bx) / (la * lb) > 1e-3 || (ax * bx + az * bz) < 0;
      });
    }
    return ring.length >= 3 ? ring : null;
  };
  const hipLoopArea = ring => ring.reduce((sum, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return sum + p.x * q.z - q.x * p.z;
  }, 0) / 2;
  // THE RING OF LINES THROUGH ONE LINE: its ends gathered into corners, the
  // spurs pruned, then the faces on either side walked, each time turning
  // the tightest way; the smaller closed face that is not the outside wins.
  const hipLineLoop = picked => {
    const list = lines().filter(l => l?.start && l?.end);
    const nodes = [];
    const nodeOf = p => {
      let k = nodes.findIndex(n => Math.hypot(n.x - p.x, n.z - p.z) <= HIP_LOOP_JOIN_FT);
      if (k < 0) { nodes.push({ x: Number(p.x), z: Number(p.z), adj: new Set() }); k = nodes.length - 1; }
      return k;
    };
    const edges = [];
    list.forEach(l => {
      const a = nodeOf(l.start), b = nodeOf(l.end);
      if (a === b) return;
      edges.push({ a, b, line: l });
      nodes[a].adj.add(b); nodes[b].adj.add(a);
    });
    const pickedEdge = edges.find(e => e.line === picked);
    if (!pickedEdge) return null;
    // SPURS OFF: a dead end belongs to no ring.
    let pruned = true;
    while (pruned) {
      pruned = false;
      nodes.forEach((n, k) => {
        if (n.adj.size === 1) { const [m] = n.adj; nodes[m].adj.delete(k); n.adj.clear(); pruned = true; }
      });
    }
    if (!nodes[pickedEdge.a].adj.has(pickedEdge.b)) return null;
    const walk = (from, to) => {
      const ring = [from];
      let u = from, v = to;
      for (let step = 0; step <= nodes.length + 1; step += 1) {
        if (v === from) return ring;
        ring.push(v);
        const back = Math.atan2(nodes[u].z - nodes[v].z, nodes[u].x - nodes[v].x);
        let best = null, bestTurn = Infinity;
        nodes[v].adj.forEach(w => {
          if (w === u) return;
          let turn = Math.atan2(nodes[w].z - nodes[v].z, nodes[w].x - nodes[v].x) - back;
          while (turn <= 0) turn += Math.PI * 2;
          while (turn > Math.PI * 2) turn -= Math.PI * 2;
          if (turn < bestTurn) { bestTurn = turn; best = w; }
        });
        if (best == null) return null;
        u = v; v = best;
      }
      return null;
    };
    const faces = [walk(pickedEdge.a, pickedEdge.b), walk(pickedEdge.b, pickedEdge.a)]
      .filter(Boolean).map(ids => ids.map(k => ({ x: nodes[k].x, z: nodes[k].z })))
      .filter(r => r.length >= 3 && new Set(r.map(p => `${p.x},${p.z}`)).size === r.length);
    if (!faces.length) return null;
    // Turning the tightest way the same way round, the inside faces all wind
    // one way and the outside the other: keep the inside ones.
    const inside = faces.filter(r => hipLoopArea(r) < 0);
    const pool = inside.length ? inside : (faces.length === 1 ? faces : []);
    pool.sort((p, q) => Math.abs(hipLoopArea(p)) - Math.abs(hipLoopArea(q)));
    return pool[0] || null;
  };
  const hipPickedLoop = at => {
    const G = window.DraftGeometry2D;
    const reach = SELECT_GRAB_PX / view.scale;
    const ringOf = sh => (sh.points || []).map(p => ({ x: Number(p.x), z: Number(p.z) }));
    const onEdge = ring => ring.some((p, i) => G.pointToSegment(at, { start: p, end: ring[(i + 1) % ring.length] }).d <= reach);
    const shapeList = shapes().filter(sh => Array.isArray(sh?.points) && sh.points.length >= 3);
    // ON A SHAPE'S EDGE first, then ON A LINE, then INSIDE a shape (the
    // smallest holding the press).
    const edgeShape = shapeList.find(sh => onEdge(ringOf(sh)));
    if (edgeShape) return { ring: hipLoopCorners(ringOf(edgeShape)), from: 'SHAPE' };
    let nearLine = null, nearD = reach;
    lines().forEach(l => {
      if (!l?.start || !l?.end) return;
      const { d } = G.pointToSegment(at, l);
      if (d <= nearD) { nearD = d; nearLine = l; }
    });
    if (nearLine) {
      const loop = hipLineLoop(nearLine);
      if (loop) return { ring: hipLoopCorners(loop), from: 'LINES' };
    }
    const holding = shapeList.map(ringOf).filter(r => G.pointInLoop?.(at, r))
      .sort((p, q) => Math.abs(hipLoopArea(p)) - Math.abs(hipLoopArea(q)));
    if (holding.length) return { ring: hipLoopCorners(holding[0]), from: 'SHAPE' };
    return null;
  };
  const hipTakeLoop = (s, at) => {
    const picked = hipPickedLoop(at);
    if (!picked || !picked.ring) return false;
    s.corners = picked.ring;
    if (!hipOutlineDone(s)) { s.corners = []; return true; }
    s.fromLoop = picked.from;
    sayOnStrip(`HIP ROOF on the picked ${picked.from} as the wall line, ${picked.ring.length} corners, overhang added. `
      + HIP_SAYS.gables.replace('HIP ROOF 2/2: c', 'C'));
    return true;
  };
  const commitHipRoof = s => {
    const ring = s.ring;
    const { overhangFt, pitch } = window.DraftLevelAssembly.projectRoofFor(drawing, 'house', drawing.buildType);
    const pressed = s.wallRing.map((p, i) => (s.gables.has(i) ? 'gable' : 'eave'));
    // A step between two pressed gables goes gable with them (geometry-2d
    // gableJogKinds). One part of a stepped end pressed alone stays alone
    // (jb, 15 Nov 2026): the roof is cut into its pieces once it is down.
    const edges = window.DraftGeometry2D?.gableJogKinds ? window.DraftGeometry2D.gableJogKinds(s.wallRing, pressed) : pressed;
    const overs = hipOvers(s);
    // Where it sits and bears: the piece's own rules (pieceBearsOn, and
    // drawn on the storey it was drawn on, none from the ROOF plan).
    const hipDrawnOn = storeyHere() ? { drawnOn: Number(activeLevelId()) } : {};
    drawing.roofs = drawing.roofs || [];
    const roof = addItem(drawing.roofs, {
      id: newDrawingItemId('roof'),
      points: ring.map(p => ({ x: p.x, y: 0, z: p.z })),
      levelId: ROOF_LEVEL_ID,
      sourceLevelId: pieceBearsOn(),
      ...hipDrawnOn,
      sourceShapeId: null,
      edges,
      overhang: Number((overhangFt > 0 ? overhangFt : 0).toFixed(4)),
      edgeOverhang: overs,
      footprint: s.wallRing.map(p => ({ x: p.x, y: 0, z: p.z })),
      pitch,
      fascia: ROOF_FASCIA_IN,
      garage: false,
      follows: 'none',
      layer: 'A-ROOF',
    });
    shedRoof = null;
    markDirty();
    setTool(RESTING_TOOL);
    const mixed = window.DraftGeometry2D?.gableJogPieces ? window.DraftGeometry2D.gableJogPieces(roof) : null;
    if (mixed && mixed.mode !== 'two' && typeof splitJogGable === 'function') {
      const made = splitJogGable(roof, roof.edges.slice());
      selectPlaced('roof', made ? made.big : roof);
      if (made) return roof;
    } else selectPlaced('roof', roof);
    const gables = edges.filter(e => e === 'gable').length;
    sayOnStrip(`HIP ROOF made at ${pitch}/12${gables ? `, ${gables} GABLE end${gables > 1 ? 's' : ''}` : ', every edge an eave'}. `
      + 'Change its pitch, overhangs or edges in PROPERTIES.');
    return roof;
  };
  const startShedRoof = () => {
    if (roofPickCard) roofPickCard.hidden = true;
    shedRoof = { kind: 'shed', stage: 'bearing', a: null, b: null, down: null, corners: [] };
    sayOnStrip(SHED_SAYS.bearing);
    paint();
  };
  const startGableRoof = () => {
    if (roofPickCard) roofPickCard.hidden = true;
    shedRoof = { kind: 'gable', stage: 'bearing', a: null, b: null, c: null, d: null, down: null, corners: [] };
    sayOnStrip(GABLE_SAYS.bearing);
    paint();
  };
  const gableAsk = document.querySelector('[data-gable-ask]');
  const endShedRoof = () => { shedRoof = null; if (gableAsk) gableAsk.hidden = true; paint(); };
  // THE FIRST LINE DOWN: the shed asks its slope next, the gable its other wall.
  function shedFirstLineDone(s) {
    s.stage = s.kind === 'gable' ? 'bearing2' : 'slope';
    sayOnStrip(s.kind === 'gable' ? GABLE_SAYS.bearing2 : SHED_SAYS.slope);
  }
  // THE SECOND LINE: parallel to the first and apart from it, or refused.
  function gableSecondLine(s, p) {
    const ax = s.b.x - s.a.x, az = s.b.z - s.a.z, al = Math.hypot(ax, az);
    const cx = p.x - s.c.x, cz = p.z - s.c.z, cl = Math.hypot(cx, cz);
    if (Math.abs(ax * cz - az * cx) / (al * cl) > Math.sin(5 * Math.PI / 180)) {
      sayOnStrip('The two eave lines must run the same way -- click two points along the opposite wall.');
      s.c = null;
      return;
    }
    const across = Math.abs(((s.c.x - s.a.x) * -az + (s.c.z - s.a.z) * ax) / al);
    if (across < 2) {
      sayOnStrip('That is the same wall -- click the wall across from the first.');
      s.c = null;
      return;
    }
    s.d = p;
    s.stage = 'ask';
    sayOnStrip(GABLE_SAYS.ask);
    if (gableAsk) {
      const ft = window.DraftFormatters.formatArchitecturalInches;
      const project = window.DraftLevelAssembly.projectRoofFor(drawing, 'house', drawing.buildType);
      gableAsk.querySelector('[data-gable-eave]').value = ft(project.overhangFt * 12);
      gableAsk.querySelector('[data-gable-pitch]').value = String(project.pitch);
      gableAsk.hidden = false;
      gableAsk.querySelector('[data-gable-eave]').focus();
      gableAsk.querySelector('[data-gable-eave]').select();
    }
  }
  // DOWNHILL: the unit normal of the bearing line on the side pressed.
  const shedDownAt = (s, at) => {
    const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, len = Math.hypot(dx, dz);
    let n = { x: -dz / len, z: dx / len };
    if ((at.x - s.a.x) * n.x + (at.z - s.a.z) * n.z < 0) n = { x: -n.x, z: -n.z };
    return n;
  };
  const shedPress = at => {
    const s = shedRoof;
    if (s.stage === 'ask') return;
    if (s.stage === 'eave') { pieceEavePress(at); return; }
    if (s.stage === 'gables') { hipGablePress(at); return; }
    if (s.stage === 'bearing') {
      const p = shedPoint(s, at);
      if (!s.a) { s.a = p; paint(); return; }
      if (Math.hypot(p.x - s.a.x, p.z - s.a.z) < 0.5) { sayOnStrip('Click the far end of the wall, not the same point.'); return; }
      s.b = p;
      shedFirstLineDone(s);
      paint();
      return;
    }
    if (s.stage === 'bearing2') {
      const p = shedPoint(s, at);
      if (!s.c) { s.c = p; paint(); return; }
      if (Math.hypot(p.x - s.c.x, p.z - s.c.z) < 0.5) { sayOnStrip('Click the far end of the wall, not the same point.'); return; }
      gableSecondLine(s, p);
      paint();
      return;
    }
    if (s.stage === 'slope') {
      s.down = shedDownAt(s, at);
      s.stage = 'shape';
      sayOnStrip(SHED_SAYS.shape);
      paint();
      return;
    }
    if (s.kind === 'hip' && !s.corners.length && hipTakeLoop(s, at)) return;
    const raw = loopPoint(at);
    if (s.corners.length >= 3) {
      const first = s.corners[0];
      if (Math.hypot(raw.x - first.x, raw.z - first.z) <= OUTLINE_CLOSE_FT) { commitShedRoof(); return; }
    }
    const here = shedPoint(s, at);
    // A PRESS ON THE LAST CORNER IS NO CORNER: the second click of a double
    // lands where its first did (see closeLoop in 14-promotion-tools.js).
    if (loopTailIs(s.corners, here)) return;
    s.corners.push(here);
    paint();
  };
  // EACH EDGE OF THE OUTLINE, read against the bearing line: one running
  // along it on the downhill side (or on it) is the EAVE, its overhang the
  // distance out from the wall; one along it uphill stands against the taller
  // wall, a gable cut FLUSH; the rest are the sloping ends, RAKES, overhanging
  // the end wall under them where one runs within 4 ft, else flush.
  //
  // ONE SLOPE, ONE EAVE (jb, 30 Nov 2026: "but it has a peak - the peak
  // should be at the wall ?(only one half)"). He clicked the HOUSE wall the
  // porch roof leans on as its line, so the outline's back edge lay ON the
  // line and its front edge 13 ft downhill, and both read as eaves -- a
  // ridge down the middle. Only the edge farthest downhill is the eave; any
  // other edge along the line is the high side, flush against the wall.
  // Where the line was the HIGH side, the eave hangs past the nearest wall
  // under it running along it within 4 ft, else sits flush (an open porch).
  const shedEdges = (ring, s) => {
    const G = window.DraftGeometry2D;
    const ax = s.b.x - s.a.x, az = s.b.z - s.a.z, al = Math.hypot(ax, az);
    const along = { x: ax / al, z: az / al };
    const below = shedWallsBelow();
    const parallelOff = (p, q) => {
      const ex = q.x - p.x, ez = q.z - p.z, el = Math.hypot(ex, ez) || 1;
      if (Math.abs((ex / el) * along.z - (ez / el) * along.x) >= Math.sin(10 * Math.PI / 180)) return null;
      return (((p.x + q.x) / 2) - s.a.x) * s.down.x + (((p.z + q.z) / 2) - s.a.z) * s.down.z;
    };
    const offs = ring.map((p, i) => parallelOff(p, ring[(i + 1) % ring.length]));
    const downhill = offs.filter(o => o !== null && o >= -0.5);
    const lowest = downhill.length ? Math.max(...downhill) : 0;
    const highSide = lowest > 2 && downhill.some(o => o <= 0.5);
    const eaveOver = (p, q) => {
      if (!highSide) return null;
      const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
      let over = 0, bestD = 4;
      below.forEach(w => {
        const wx = w.end.x - w.start.x, wz = w.end.z - w.start.z, wl = Math.hypot(wx, wz) || 1;
        if (Math.abs((wx / wl) * along.z - (wz / wl) * along.x) > Math.sin(10 * Math.PI / 180)) return;
        const { d, t } = G.pointToSegment(mid, w);
        const foot = { x: w.start.x + wx * t, z: w.start.z + wz * t };
        if (!Number.isFinite(d) || (mid.x - foot.x) * s.down.x + (mid.z - foot.z) * s.down.z < -0.01) return;
        if (d < bestD) { bestD = d; over = d; }
      });
      return over;
    };
    return ring.map((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const ex = q.x - p.x, ez = q.z - p.z, el = Math.hypot(ex, ez) || 1;
      const u = { x: ex / el, z: ez / el };
      const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
      const off = offs[i];
      if (off !== null) {
        if (off < -0.5 || off < lowest - 0.5) return { kind: 'gable', over: 0 };
        const over = eaveOver(p, q);
        return { kind: 'eave', over: over === null ? Math.max(0, off) : over };
      }
      let over = 0, bestD = 4;
      below.forEach(w => {
        const wx = w.end.x - w.start.x, wz = w.end.z - w.start.z, wl = Math.hypot(wx, wz) || 1;
        if (Math.abs((wx / wl) * u.z - (wz / wl) * u.x) > Math.sin(10 * Math.PI / 180)) return;
        const { d } = G.pointToSegment(mid, w);
        if (d < bestD) { bestD = d; over = d; }
      });
      return { kind: 'gable', over, rake: true };
    });
  };
  const commitShedRoof = () => {
    const G = window.DraftGeometry2D;
    const s = shedRoof;
    if (s.kind === 'piece') return pieceOutlineDone(s);
    if (s.kind === 'hip') return s.stage === 'gables' ? commitHipRoof(s) : hipOutlineDone(s);
    const ring = s.corners.map(p => ({ x: p.x, z: p.z }));
    if (ring.length < 3) { sayOnStrip('A roof needs at least three corners.'); return null; }
    if (G.selfIntersects(ring)) { sayOnStrip('That outline crosses itself, so it encloses no roof.'); return null; }
    const read = shedEdges(ring, s);
    if (!read.some(e => e.kind === 'eave')) {
      sayOnStrip('No edge of that outline runs along the eave side. Draw the eave along the wall line.');
      return null;
    }
    const overs = read.map(e => Number(e.over.toFixed(4)));
    const foot = G.offsetOutlineVariable(ring, overs.map(v => -v));
    const footOk = foot.length === ring.length && foot.every(p => Number.isFinite(p.x) && Number.isFinite(p.z));
    const eave = read.find(e => e.kind === 'eave');
    const { pitch } = window.DraftLevelAssembly.projectRoofFor(drawing, 'house', drawing.buildType);
    drawing.roofs = drawing.roofs || [];
    const roof = addItem(drawing.roofs, {
      id: newDrawingItemId('roof'),
      points: ring.map(p => ({ x: p.x, y: 0, z: p.z })),
      levelId: ROOF_LEVEL_ID,
      sourceLevelId: shedBearsOn(),
      drawnOn: Number(activeLevelId()),
      sourceShapeId: null,
      edges: read.map(e => e.kind),
      // THE SLOPED SIDES START OPEN (jb, 30 Nov 2026: "can we make the
      // standalone roofs not have the autogables for SHED roof"): no gable
      // wall under a rake until GABLE WALL ON is picked for it. The high
      // side against the taller wall keeps its wall.
      ...(read.some(e => e.rake) ? { edgeOpen: read.map(e => !!e.rake) } : {}),
      overhang: Number(eave.over.toFixed(4)),
      edgeOverhang: overs,
      ...(footOk ? { footprint: foot.map(p => ({ x: p.x, y: 0, z: p.z })) } : {}),
      pitch,
      fascia: ROOF_FASCIA_IN,
      garage: false,
      follows: 'none',
      layer: 'A-ROOF',
    });
    shedRoof = null;
    markDirty();
    setTool(RESTING_TOOL);
    selectPlaced('roof', roof);
    sayOnStrip(`SHED ROOF made at ${pitch}/12. Change its pitch or overhangs in PROPERTIES.`);
    return roof;
  };
  // THE GABLE ROOF ITSELF: each eave out past its own line by the eave
  // overhang, and its ends WHERE THE LINES END (Movie, 22 Oct: "maybe the
  // first draw of it place the edges of the roof where the user places the
  // ends of his EDGE marks"; "and then allow him to change its shape
  // afterwards" -- it is an ordinary roof from then on, its nodes and edges
  // the ROOF tool's to move). The long edges are EAVES, the ends GABLES
  // flush at the marks, so the peak runs down the middle between them.
  const commitGableRoof = () => {
    const G = window.DraftGeometry2D, F = window.DraftFormatters;
    const s = shedRoof;
    if (!s || s.kind !== 'gable' || !s.d) return null;
    const read = sel => F.parseArchitecturalLength(gableAsk.querySelector(sel).value);
    const eaveIn = read('[data-gable-eave]');
    const pitch = Number(gableAsk.querySelector('[data-gable-pitch]').value);
    if (!eaveIn.ok || eaveIn.inches < 0 || eaveIn.inches > 120) {
      sayOnStrip('Type the overhang as a length up to 10 ft, like 2\' or 1\'-6".');
      return null;
    }
    if (!Number.isFinite(pitch) || pitch <= 0 || pitch > 24) {
      sayOnStrip('Type the pitch as the rise in 12, like 6.');
      return null;
    }
    const eave = eaveIn.inches / 12;
    const ax = s.b.x - s.a.x, az = s.b.z - s.a.z, al = Math.hypot(ax, az);
    const u = { x: ax / al, z: az / al };
    let n = { x: -u.z, z: u.x };
    if ((s.c.x - s.a.x) * n.x + (s.c.z - s.a.z) * n.z < 0) n = { x: -n.x, z: -n.z };
    const t = p => (p.x - s.a.x) * u.x + (p.z - s.a.z) * u.z;
    // EACH END OF THE FIRST LINE MEETS THE END OF THE SECOND ON ITS SIDE.
    const [c, d] = t(s.c) <= t(s.d) ? [s.c, s.d] : [s.d, s.c];
    const out = (p, k) => ({ x: p.x + n.x * k, z: p.z + n.z * k });
    // ONE EAVE, AN END, THE OTHER EAVE, THE OTHER END.
    const ring = [out(s.a, -eave), out(s.b, -eave), out(d, eave), out(c, eave)];
    const edges = ['eave', 'gable', 'eave', 'gable'];
    const overs = edges.map(e => Number((e === 'eave' ? eave : 0).toFixed(4)));
    const foot = G.offsetOutlineVariable(ring, overs.map(v => -v));
    const footOk = foot.length === ring.length && foot.every(p => Number.isFinite(p.x) && Number.isFinite(p.z));
    drawing.roofs = drawing.roofs || [];
    const roof = addItem(drawing.roofs, {
      id: newDrawingItemId('roof'),
      points: ring.map(p => ({ x: p.x, y: 0, z: p.z })),
      levelId: ROOF_LEVEL_ID,
      sourceLevelId: shedBearsOn(),
      drawnOn: Number(activeLevelId()),
      sourceShapeId: null,
      edges,
      overhang: Number(eave.toFixed(4)),
      edgeOverhang: overs,
      ...(footOk ? { footprint: foot.map(p => ({ x: p.x, y: 0, z: p.z })) } : {}),
      pitch,
      fascia: ROOF_FASCIA_IN,
      garage: false,
      follows: 'none',
      layer: 'A-ROOF',
    });
    shedRoof = null;
    gableAsk.hidden = true;
    markDirty();
    setTool(RESTING_TOOL);
    selectPlaced('roof', roof);
    sayOnStrip(`GABLE ROOF made at ${pitch}/12. Change its pitch or overhangs in PROPERTIES.`);
    return roof;
  };
  gableAsk?.querySelector('[data-gable-make]')?.addEventListener('click', () => commitGableRoof());
  gableAsk?.querySelector('[data-gable-cancel]')?.addEventListener('click', () => {
    endShedRoof();
    sayOnStrip('GABLE ROOF put down.');
  });
  gableAsk?.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); commitGableRoof(); }
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); endShedRoof(); sayOnStrip('GABLE ROOF put down.'); }
  });
  // THE PIECE'S OUTLINE CLOSED: it is held as a ring and the eave is asked.
  function pieceOutlineDone(s) {
    const G = window.DraftGeometry2D;
    const ring = s.corners.map(p => ({ x: p.x, z: p.z }));
    if (ring.length < 3) { sayOnStrip('A roof piece needs at least three corners.'); return null; }
    if (G.selfIntersects(ring)) { sayOnStrip('That outline crosses itself, so it encloses no roof.'); return null; }
    s.ring = ring;
    s.stage = 'eave';
    sayOnStrip(PIECE_SAYS.eave);
    paint();
    return s;
  }
  // THE EDGE OF THE RING UNDER A POINT, within the grab reach, else null.
  const pieceEdgeAt = (ring, at) => {
    const G = window.DraftGeometry2D;
    let best = null, bestD = SELECT_GRAB_PX / view.scale;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const { d } = G.pointToSegment(at, { start: p, end: q });
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  };
  const pieceEavePress = at => {
    const s = shedRoof;
    const index = pieceEdgeAt(s.ring, at);
    if (index == null) { sayOnStrip('Click ON one edge of the outline -- the EAVE, where the piece slopes down to.'); return; }
    commitPieceRoof(s, index);
  };
  // AN EDGE LAID ALONG ANOTHER ROOF'S EDGE IS A JOINT: both its ends within
  // a tenth of a foot of that edge.
  const pieceEdgeOnOtherRoof = (p, q) => {
    const G = window.DraftGeometry2D;
    return (drawing?.roofs || []).some(roof => (roof.points || []).some((a, k) => {
      const b = roof.points[(k + 1) % roof.points.length];
      const seg = { start: { x: a.x, z: a.z }, end: { x: b.x, z: b.z } };
      return G.pointToSegment(p, seg).d < 0.1 && G.pointToSegment(q, seg).d < 0.1;
    }));
  };
  // THE STOREY THE PIECE BEARS ON: under the storey it is drawn on, or the
  // top storey from the ROOF plan.
  const pieceBearsOn = () => {
    if (storeyHere()) return shedBearsOn();
    const storeys = typeof roofStoreys === 'function' ? roofStoreys() : [];
    return storeys.length ? storeys[storeys.length - 1].id : shedBearsOn();
  };
  const commitPieceRoof = (s, eaveIndex) => {
    const G = window.DraftGeometry2D;
    const ring = s.ring;
    const { overhangFt, pitch } = window.DraftLevelAssembly.projectRoofFor(drawing, 'house', drawing.buildType);
    const edges = ring.map((p, i) => {
      if (i === eaveIndex) return 'eave';
      return pieceEdgeOnOtherRoof(p, ring[(i + 1) % ring.length]) ? 'joint' : 'gable';
    });
    const over = Number((overhangFt > 0 ? overhangFt : 0).toFixed(4));
    const overs = edges.map(e => (e === 'joint' ? 0 : over));
    const foot = G.offsetOutlineVariable(ring, overs.map(v => -v));
    const footOk = foot.length === ring.length && foot.every(p => Number.isFinite(p.x) && Number.isFinite(p.z));
    const onStorey = storeyHere();
    drawing.roofs = drawing.roofs || [];
    const roof = addItem(drawing.roofs, {
      id: newDrawingItemId('roof'),
      points: ring.map(p => ({ x: p.x, y: 0, z: p.z })),
      levelId: ROOF_LEVEL_ID,
      sourceLevelId: pieceBearsOn(),
      ...(onStorey ? { drawnOn: Number(activeLevelId()) } : {}),
      sourceShapeId: null,
      edges,
      overhang: over,
      edgeOverhang: overs,
      ...(footOk ? { footprint: foot.map(p => ({ x: p.x, y: 0, z: p.z })) } : {}),
      pitch,
      fascia: ROOF_FASCIA_IN,
      garage: false,
      follows: 'none',
      layer: 'A-ROOF',
    });
    shedRoof = null;
    markDirty();
    setTool(RESTING_TOOL);
    selectPlaced('roof', roof);
    const joints = edges.filter(e => e === 'joint').length;
    sayOnStrip(`ROOF PIECE made at ${pitch}/12${joints ? `, ${joints} JOINT edge${joints > 1 ? 's' : ''} on the roof beside it` : ''}. `
      + 'Change its pitch, overhangs or edges in PROPERTIES.');
    return roof;
  };
  // THE STEPS IN HAND: the walls it can bear on, faint; the bearing line;
  // the slope arrow; the outline with a band to the cursor.
  function paintShedRoof() {
    const s = shedRoof;
    if (!s || activeTool !== 'roof') return;
    ctx.save();
    ctx.strokeStyle = skin['draw-note'];
    ctx.fillStyle = skin['draw-note'];
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 3;
    shedWallsBelow().forEach(w => {
      const a = toS(w.start), b = toS(w.end);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2;
    const tip = s.stage === 'bearing' && s.a && cursorWorld ? shedPoint(s, cursorWorld) : s.b;
    if (s.a && tip) {
      const a = toS(s.a), b = toS(tip);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // THE GABLE'S OTHER EAVE LINE.
    const tip2 = s.stage === 'bearing2' && s.c && cursorWorld ? shedPoint(s, cursorWorld) : s.d;
    if (s.c && tip2) {
      const c = toS(s.c), d = toS(tip2);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
    }
    const down = s.down || (s.stage === 'slope' && cursorWorld ? shedDownAt(s, cursorWorld) : null);
    if (s.a && s.b && down) {
      const m = { x: (s.a.x + s.b.x) / 2, z: (s.a.z + s.b.z) / 2 };
      const len = 30 / view.scale;
      const t = { x: m.x + down.x * len, z: m.z + down.z * len };
      const pm = toS(m), pt = toS(t);
      ctx.beginPath(); ctx.moveTo(pm.x, pm.y); ctx.lineTo(pt.x, pt.y); ctx.stroke();
      const ang = Math.atan2(pt.y - pm.y, pt.x - pm.x);
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - 9 * Math.cos(ang - 0.45), pt.y - 9 * Math.sin(ang - 0.45));
      ctx.lineTo(pt.x - 9 * Math.cos(ang + 0.45), pt.y - 9 * Math.sin(ang + 0.45));
      ctx.closePath(); ctx.fill();
    }
    if (s.stage === 'gables' && s.ring) {
      // THE WALL RING FAINT, THE ROOF RING OUT FROM IT; a gable end drawn
      // heavy, and the edge under the cursor heavier still.
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      s.wallRing.forEach((pt, i) => { const p = toS(pt); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
      ctx.closePath(); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      s.ring.forEach((pt, i) => { const p = toS(pt); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
      ctx.closePath(); ctx.stroke();
      const hot = cursorWorld ? (pieceEdgeAt(s.ring, cursorWorld) ?? pieceEdgeAt(s.wallRing, cursorWorld)) : null;
      s.ring.forEach((pt, i) => {
        if (!s.gables.has(i) && i !== hot) return;
        const a = toS(pt), b = toS(s.ring[(i + 1) % s.ring.length]);
        ctx.lineWidth = i === hot ? 6 : 4;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      });
      ctx.lineWidth = 2;
      ctx.restore();
      return;
    }
    if (s.stage === 'eave' && s.ring) {
      // THE RING CLOSED, and the edge under the cursor thick: the one a
      // press would name the EAVE.
      ctx.beginPath();
      s.ring.forEach((pt, i) => { const p = toS(pt); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
      ctx.closePath(); ctx.stroke();
      const hot = cursorWorld ? pieceEdgeAt(s.ring, cursorWorld) : null;
      if (hot != null) {
        const a = toS(s.ring[hot]), b = toS(s.ring[(hot + 1) % s.ring.length]);
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.lineWidth = 2;
      }
      ctx.restore();
      return;
    }
    if (s.corners.length) {
      const trace = cursorWorld ? s.corners.concat([shedPoint(s, cursorWorld)]) : s.corners;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      trace.forEach((pt, i) => { const p = toS(pt); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
      ctx.stroke();
      ctx.setLineDash([]);
      if (s.corners.length >= 3) {
        const f = toS(s.corners[0]);
        ctx.beginPath(); ctx.arc(f.x, f.y, 7, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
  }
  roofPickCard?.querySelector('[data-roof-kind="shed"]')?.addEventListener('click', startShedRoof);
  roofPickCard?.querySelector('[data-roof-kind="gable"]')?.addEventListener('click', startGableRoof);
  roofPickCard?.querySelector('[data-roof-kind="piece"]')?.addEventListener('click', startPieceRoof);
  roofPickCard?.querySelector('[data-roof-kind="hip"]')?.addEventListener('click', startHipRoof);
  // A PRESS ON THE PLAN IS AN ANSWER TOO: the ROOF tool's own edge flip, not
  // a hand-drawn roof, so the question goes away.
  canvas.addEventListener('pointerdown', () => {
    if (roofPickCard && !roofPickCard.hidden && !shedRoof) roofPickCard.hidden = true;
  }, true);
  roofPickCard?.querySelector('[data-roof-pick-cancel]')?.addEventListener('click', () => {
    roofPickCard.hidden = true;
  });
  // ESCAPE STEPS OUT, the popup with it. ENTER, SPACE and the right click
  // are FINISH (14-promotion-tools.js): they close the outline on its first
  // corner, as a double-click does.
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && roofPickCard && !roofPickCard.hidden) { roofPickCard.hidden = true; return; }
    if (!shedRoof) return;
    // TYPING IN A BOX IS THE BOX'S.
    if (event.target instanceof HTMLInputElement) return;
    if (event.key === 'Escape') {
      const kind = shedRoof.kind;
      endShedRoof();
      sayOnStrip(kind === 'gable' ? 'GABLE ROOF put down.' : kind === 'piece' ? 'ROOF PIECE put down.'
        : kind === 'hip' ? 'HIP ROOF put down.' : 'SHED ROOF put down.');
    }
  }, true);

  // DELETE CASCADES, IT DOES NOT REFUSE — MODEL.dc.html:22225-22251 does, and
  // the round-trip proof is about the two pages agreeing on what delete MEANS.
  // A refusal here would also need a message surface this page does not have
  // for a drafter with no keyboard.
  //
  // Three referent classes, all riding through on the ...parsed spread and
  // none of them validated on load — format.fenestrations and format.fixtures
  // check levelId, type, width and offset and NEVER that the host wall exists
  // (drawing-format.js:184-200, :229-245). So an orphan is invisible and
  // persistent: it survives every save, paints nowhere, and returns the moment
  // something is given its host's id.
  const deleteWall = wall => {
    const index = drawing.walls.indexOf(wall);
    if (index < 0) return null;
    drawing.walls.splice(index, 1);
    const gone = wall.id;
    const deps = [];
    const cut = (list, doomed) => {
      if (!Array.isArray(list)) return;
      for (let i = list.length - 1; i >= 0; i--) {
        if (!doomed(list[i])) continue;
        deps.push({ list, index: i, item: list[i] });
        list.splice(i, 1);
      }
    };
    // A door or window whose host is gone.
    cut(drawing.fenestrations, f => f && f.wallId === gone);
    // A FIXTURE IS KEPT, WHERE IT STANDS (Movie, 21 Oct: "leave the item and
    // i can either leave it in position or move to attach to a wall in new
    // location"): it keeps the line this wall stood on as its `host`, and a
    // tub that loses an alcove wall is a plain tub of the length it had.
    // Each change is a before for the undo.
    const freed = [];
    const FGk = window.DraftFixtureGeometry;
    (drawing.fixtures || []).forEach(fx => {
      if (!fx || (fx.wallId !== gone && fx.endWallId !== gone)) return;
      // MEASURED AS IT STOOD, the wall still in the list.
      const geo = FGk && FGk.fixtureGeometry([...drawing.walls, wall], fx);
      freed.push({ item: fx, before: { ...fx } });
      if (geo && geo.tub) {
        fx.width = Number(geo.tubLen.toFixed(4));
        fx.offset = Number(geo.along.toFixed(4));
      }
      if (fx.kind === 'tub') { delete fx.endWallId; delete fx.dir; }
      if (fx.wallId === gone) {
        fx.host = { id: `free:${gone}`, start: { x: wall.start.x, y: 0, z: wall.start.z },
          end: { x: wall.end.x, y: 0, z: wall.end.z }, wallType: wall.wallType, refLine: wall.refLine || 'center' };
        fx.wallId = null;
      }
    });
    // AND THE REFUSED ONES, or refusing a record makes it IMMORTAL. Since the
    // load block started normalising fixtures (tier 3j), a fixture the format
    // turns down is held in `refusedItems` and put back by withRefused() on
    // save -- which is right, because declining to act on a drafter's geometry
    // must not delete it. But a delete cascade IS this page acting on the
    // wall, and a refused fixture the cascade cannot reach outlives the wall
    // it hung on: invisible, unpaintable, and back in the file after every
    // save. That is the orphan this test names, arriving by a new road.
    //
    // Through `cut` rather than a filter, so the removal joins `deps` and undo
    // restores it with everything else the wall took.
    cut(refusedItems.fixtures, entry => entry && entry.item
      && (entry.item.wallId === gone || entry.item.endWallId === gone));
    // AND GROUPS, which neither the order nor the review named. The old page
    // runs _cleanupGroups() beside the cascade; groups reference members by
    // {type, id}, so a group left holding a dead wall id adopts the next wall
    // to be given it. Members go; a group emptied to fewer than two members
    // is not a group, so it goes too.
    if (Array.isArray(drawing.groups)) {
      drawing.groups.forEach(group => {
        cut(group && group.members, m => m && m.type === 'wall' && String(m.id) === gone);
      });
      cut(drawing.groups, g => g && Array.isArray(g.members) && g.members.length < 2);
    }
    // deps were collected newest-first per list; undo re-inserts in reverse so
    // each splice lands at the index it was taken from.
    deps.reverse();
    const retired = retirePoolCorners([wall.start, wall.end]);
    setSelection(selection.filter(entry => entry.item !== wall));
    undoStack.push({ kind: 'remove', wall, index, deps, retired, freed });
    markDirty();
    return wall;
  };

  // ── one DELETE, for everything selected (§7a) ─────────────────────────────
  // THE VERB IS WIDENED, `selectedWall()` IS NOT. That helper answers "is a
  // single wall selected", which is what the length box and the wall gestures
  // ask it; widening it to mean "the selected thing" would quietly hand those
  // callers a floor. So the narrow question stays narrow and the deleting
  // happens out here, over the selection itself.
  //
  // AND THE WALL CASCADE IS CALLED, NOT REIMPLEMENTED. deleteWall carries the
  // fenestrations, fixtures, group members and pooled corners with it; a
  // second removal path that only spliced drawing.walls would leave every one
  // of those behind, which is the exact orphan class its own comment
  // describes.
  const SELECTION_LISTS = Object.freeze({
    line: 'lines',
    floor: 'floors',
    outline: 'outlines',
    column: 'columns',
    beam: 'beams',
    // A RAILING (jb, 30 Nov 2026), model/25: DELETE, COPY and PASTE as a beam's.
    railing: 'railings',
    // DELETE COMES FREE WITH THE ENTRY. deleteEntry splices out of whatever
    // list this names and pushes the undo step, so an opening needs no branch
    // of its own -- and the cascade the other way already worked: deleteWall
    // takes its openings with it.
    fenestration: 'fenestrations',
    // AND WHAT SELECT REACHES NOW (1 Oct): a closet or any fixture, a roof,
    // and a stair -- whose floor hole goes with it, below.
    fixture: 'fixtures',
    roof: 'roofs',
    stair: 'stairs',
    roomtag: 'roomTags',
    // A NOTE (Movie, 10 Oct): deletes and undoes like a tag.
    note: 'notes',
    // A HOLOGRAM (Movie, 20 Oct): picked, copied, deleted like an assembly.
    hologram: 'holograms',
    shape: 'shapes',
    // A PHOTO ON THE SHEET (Movie, 23 Oct): picked where it lies, deleted
    // like the rest (the card's own DELETE does the same).
    underlay: 'underlays',
    // A DIMENSION, picked off its line (Movie, 6 Oct: "with the DIMENSION
    // lines, can they be selectable so i can move some if there is a better
    // position"). It deletes like the rest; it is not copied.
    dimension: 'dimensions',
    // A HOLE CUT IN A FLOOR OR ROOF BY HAND (model/11 commitHole): picked
    // from inside it, deleted alone. Not copied: it is bound to its host.
    hole: 'surfaceOpenings',
    // A DECK STAIR (jb, 30 Nov 2026), model/26: deleted like the rest.
    deckstair: 'deckStairs',
    // A WINDOW WELL (jb, 2 Dec 2026), model/28.
    windowwell: 'windowWells',
    // A ROOF VENT (jb, 12 Dec 2026), model/34.
    roofvent: 'roofVents',
    // A SIGN (jb, 17 Dec 2026), model/36.
    sign: 'signs',
    // AN ELEVATOR (jb, 17 Dec 2026), model/37.
    elevator: 'elevators',
    // AN ELECTRIC ITEM (jb, 6 Dec 2026), model/33.
    electric: 'electricDevices',
  });

  // HELD BY COPY ONLY WHERE A PASTE CAN LAND IT. A fixture rides a wall by
  // id and a stair owns the hole cut for it in the floor, so a pasted copy
  // of either would come down bound to things on the level it left. They
  // delete and undo like the rest; they are not carried.
  // A FIXTURE IS CARRIED NOW (Movie, 20 Oct, the suites drawn on MAIN FL:
  // "can i select ALL on the floor and then paste ALL in the boneyard"): it
  // is bound to its wall by id, and the paste re-points it at the wall's
  // copy, as it does a door or a window -- see pasteHeld. One whose wall is
  // not in the paste stays behind.
  // A ROOM TAG COPIES NOW (jb, 2 Dec 2026: "COPY .. and then move to 2nd
  // floor for example and PASTE the room tag in the same location with the
  // area thing that i can adjust as i need to on the next floor and then i
  // will change the room tag title"). It was left out because its id is a
  // whole number the format insists on and a paste re-ids with a string;
  // the paste now gives it the next whole number, as the TAG tool does.
  // A NOTE COPIES NOW (jb, 19 Nov: "i'm trying to COPY and PASTE the
  // annotation. when i press COPY, no PASTE button appears"): its id is a
  // whole number like a dimension's, so the paste gives it the next one up.
  // A DIMENSION IS CARRIED NOW (Movie, 20 Oct: "i'd also like to be able to
  // copy and paste and existing dimension line a little further outward or
  // inward so i can delete some of the dimensions on it for new dimension
  // line"): its id is a whole number too, so the paste gives it one of its own
  // (newDimensionId) rather than the string every other copy takes.
  // A STAIR COPIES (Movie, 25 Oct: "Should Ctrl+C / Ctrl+V copy stairs too? yes"),
  // its well and open side cut and framed again where the copy lands.
  // A ROOF COPIES TOO (Movie, 27 Oct: "COPY or CUT would be even better the
  // peice they would like to take down 1 storey and then go down one story
  // and paste it on that story, and the properties change if he does it").
  // Where it lands is pasteHeld's: on the ROOF plan it is the top roof, on a
  // storey it is that storey's lower roof (SITS ON the storey under it).
  // ELEVATORS, SIGNS, WINDOW WELLS, DECK STAIRS AND HAND-CUT HOLES COPY (jb,
  // 25 Dec 2026). Where each lands is ModelPasteHosted's (model/42).
  const NOT_COPIED = new Set([]);
  // A ROOF VENT COPIES (jb, 13 Dec 2026: "can i copy a 'roof vent and
  // paste (like how the elec stuff is pasted)"); it was left out as laid by
  // its ridge. Where it lands is ModelRoofVents.pasted's (model/34): on the
  // ROOF plan, 2 ft over, the drafter's own.
  // AN ELECTRIC ITEM COPIES (jb, 12 Dec 2026: "can i make the electric
  // symbols so i can COPY and then PASTE in a new location"); it rode its
  // wall by id and was left out until then. Where it lands is
  // ModelElectricHand.pasted's (model/33): 2 ft over, the drafter's own.

  // DELETE A POINT, NOT THE LINE (Movie, 20 Oct): "rather than the dimension
  // line disappearing only that 'point' will no longer be measured and the
  // measurements will change to measure the now longer 2 points that still
  // exist ... if an end 'point' is deleted from a dimension line, the entire
  // line to the next point will be deleted".
  //
  // A hand string is one record per piece, the pieces sharing their points
  // (dimString), so a point in the middle of the string is where two
  // records meet: the one picked is stretched to the neighbour's far end,
  // takes the neighbour's far ref (a corner or an opening it was put on, so
  // it keeps following that), and the neighbour goes. A point at the end of
  // the string meets nothing: its piece goes, and the string now ends at
  // the next point. One UNDO puts the two pieces back as they were.
  const dimPointsMeet = (a, b) => !!a && !!b && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.z - b.z) < 0.01;
  const deleteDimPoint = (dim, point) => {
    const list = drawing?.dimensions;
    if (!Array.isArray(list) || !list.includes(dim) || !dim[point]) return false;
    const at = dim[point];
    const next = dimRow(dim).find(d => d !== dim && !d.auto
      && (dimPointsMeet(d.start, at) || dimPointsMeet(d.end, at))) || null;
    if (!next) {
      const index = list.indexOf(dim);
      list.splice(index, 1);
      undoStack.push({ kind: 'remove-item', list, index, item: dim });
    } else {
      // Two steps -- the stretch and the removal -- and deleteSelection
      // batches whatever a DELETE pushed, so they are one UNDO from there.
      const farEnd = dimPointsMeet(next.start, at) ? 'end' : 'start';
      const far = next[farEnd], farRef = next[`${farEnd}Ref`];
      const before = { ...dim };
      dim[point] = { ...dim[point], x: far.x, z: far.z };
      const refKey = `${point}Ref`;
      if (farRef) dim[refKey] = { ...farRef }; else delete dim[refKey];
      undoStack.push({ kind: 'props', edits: [{ item: dim, before }] });
      const index = list.indexOf(next);
      list.splice(index, 1);
      undoStack.push({ kind: 'remove-item', list, index, item: next });
    }
    markDirty();
    return true;
  };
  const deleteEntry = entry => {
    if (!entry || !drawing) return false;
    if (entry.type === 'dimension' && entry.point) {
      return entry.item.auto ? deleteAutoDimPoint(entry.item, entry.point) : deleteDimPoint(entry.item, entry.point);
    }
    if (entry.type === 'wall') return !!deleteWall(entry.item);
    // THE GROUND goes off, its record kept for the GROUND chip (model/24).
    if (entry.type === 'ground') return !!window.ModelGround?.remove();
    if (entry.type === 'groundPoint') return !!window.ModelGround?.removePoint(entry.item);
    // A STAIR TAKES ITS STAIRWELL WITH IT. AUTO STAIR cuts a surface opening
    // in the floor above and tags it with the stair's id; deleting the stair
    // alone would leave a hole in the floor that nothing explains. One undo
    // step for both, so one press puts the stair and its hole back together.
    if (entry.type === 'stair') {
      const removed = [];
      const take = (list, item) => {
        const index = list.indexOf(item);
        if (index < 0) return;
        list.splice(index, 1);
        removed.push({ list, index, item });
      };
      take(drawing.stairs || [], entry.item);
      if (!removed.length) return false;
      const holes = drawing.surfaceOpenings || [];
      holes.filter(hole => hole.stairId === entry.item.id
        || (hole.stairIds || []).includes(entry.item.id)).forEach(hole => take(holes, hole));
      undoStack.push({ kind: 'remove-items', removed });
      markDirty();
      return true;
    }
    // A BEAM TAKES ITS POSTS WITH IT (Movie, 19 Oct: "i will also want to
    // probably DELETE one line of beams"). A row of teleposts with nothing to
    // hold up is not structure; one undo puts the row back whole. A post the
    // drafter placed off the beam, or one another beam still stands on, stays.
    if (entry.type === 'beam') {
      const removed = [];
      const take = (list, item) => {
        const index = list.indexOf(item);
        if (index < 0) return;
        list.splice(index, 1);
        removed.push({ list, index, item });
      };
      const posts = columnsOnBeam(entry.item,
        (drawing.beams || []).filter(b => !selection.some(e => e.item === b)));
      take(drawing.beams || [], entry.item);
      if (!removed.length) return false;
      posts.forEach(post => take(drawing.columns || [], post));
      undoStack.push({ kind: 'remove-items', removed });
      markDirty();
      return true;
    }
    // THE FOOTPRINT, DELETED FROM SITE, TAKES ITS ROOF WITH IT (Movie, 6
    // Nov: "this GREY BOX appears and i can't seem to delete it"). The site
    // plan paints the building as its roof plan over the ground storey's
    // outline, so a press inside the grey box picks that outline
    // (siteBodyAt) -- and taking the outline alone would leave the roof
    // standing on nothing, still shaded, still the grey box he pressed
    // DELETE on. Every ROOF-level roof over that body goes in the same press
    // and comes back with the same UNDO. The walls on the storeys stay:
    // they are not painted here, and a house he DID draw is his to take
    // down floor by floor.
    if (entry.type === 'outline' && activeLevelId() === SITE_LEVEL_ID
      && Number(entry.item.levelId) !== SITE_LEVEL_ID) {
      const removed = [];
      const take = (list, item) => {
        const index = list.indexOf(item);
        if (index < 0) return;
        list.splice(index, 1);
        removed.push({ list, index, item });
      };
      const over = (drawing.roofs || []).filter(roof => Number(roof.levelId) === ROOF_LEVEL_ID
        && (roof.points || []).length >= 3 && ringsOverlap(roof.points, entry.item.points || []));
      take(drawing.outlines || [], entry.item);
      if (!removed.length) return false;
      over.forEach(roof => take(drawing.roofs || [], roof));
      undoStack.push({ kind: 'remove-items', removed });
      markDirty();
      const storey = (drawing.levels || []).find(l => Number(l.id) === Number(entry.item.levelId));
      sayOnStrip(`The footprint is off the site${over.length ? ' and its roof with it' : ''}`
        + `${storey ? ` \u2014 any walls on ${storey.name} still stand` : ''}. UNDO puts it back.`);
      return true;
    }
    // A FLOOR OR ROOF TAKES THE HOLES CUT IN IT BY HAND: a hole in nothing
    // is nothing. Each is its own undo step, batched with the host's by
    // deleteSelection, so one UNDO puts the host and its holes back.
    if (entry.type === 'floor' || entry.type === 'roof') {
      const holes = drawing.surfaceOpenings || [];
      holes.filter(hole => handHole(hole) && hole.hostType === entry.type
        && String(hole.hostId) === String(entry.item.id)).forEach(hole => {
        const index = holes.indexOf(hole);
        holes.splice(index, 1);
        undoStack.push({ kind: 'remove-item', list: holes, index, item: hole });
      });
    }
    if (entry.type === 'roof') return deleteRoofPiece(entry.item);
    const key = SELECTION_LISTS[entry.type];
    const list = key ? drawing[key] : null;
    if (!Array.isArray(list)) return false;
    const index = list.indexOf(entry.item);
    if (index < 0) return false;
    list.splice(index, 1);
    const gone = { kind: 'remove-item', list, index, item: entry.item };
    undoStack.push(entry.type === 'hologram' ? foldSuiteRedim(gone) : gone);
    markDirty();
    return true;
  };
  // ── A DELETED ROOF LEAVES NOTHING BEHIND ────────────────────────────
  //
  // jb, 13 Nov 2026, after busting a hip and deleting its front slope:
  // "when i deleted the front roof it appears something is still left
  // behind". Two things were. The assembly (ROOF PIECES) still listed the
  // dead id, so the group held a member that no longer existed; and the
  // neighbours' JOINT edges along the deleted slope -- the hips it shared
  // -- were joints to nothing, which the elevations drew as bare hip lines
  // across a hole. A JOINT is an edge SHARED with the next piece; with that
  // piece gone the edge is the piece's own end, and the painter's word for
  // an end that is not an eave is GABLE: a rake along it, the wall under it
  // filled up to it. One UNDO puts the piece, the group and the edges back.
  const deleteRoofPiece = roof => {
    const list = drawing.roofs || [];
    const index = list.indexOf(roof);
    if (index < 0) return false;
    list.splice(index, 1);
    const groups = Array.isArray(drawing.groups) ? drawing.groups : [];
    const groupsBefore = groups.map(g => ({ g, members: g.members }));
    const groupsWere = groups.slice();
    groups.forEach(g => { g.members = (g.members || []).filter(m => !(m && m.type === 'roof' && String(m.id) === String(roof.id))); });
    for (let i = groups.length - 1; i >= 0; i -= 1) {
      if (!groups[i] || !Array.isArray(groups[i].members) || groups[i].members.length < 2) groups.splice(i, 1);
    }
    const edits = orphanedJointsToGable(roof);
    undoStack.push({ kind: 'node', undo: () => {
      list.splice(Math.min(index, list.length), 0, roof);
      groups.splice(0, groups.length, ...groupsWere);
      groupsBefore.forEach(({ g, members }) => { g.members = members; });
      edits.forEach(({ item, before }) => { Object.keys(item).forEach(k => delete item[k]); Object.assign(item, before); });
    } });
    markDirty();
    if (edits.length) {
      const n = edits.reduce((sum, e) => sum + e.turned, 0);
      sayOnStrip(`Roof piece deleted; ${n === 1 ? 'the JOINT edge beside it is' : `${n} JOINT edges beside it are`} GABLE now. UNDO puts it all back.`);
    }
    return true;
  };
  // THE EDGES THAT SHARED THE DELETED PIECE: a neighbour's JOINT whose both
  // ends lie along one of the gone piece's edges (the bust's own test for a
  // shared edge, pieceEdgeOnOtherRoof, read against one roof).
  const orphanedJointsToGable = gone => {
    const G = window.DraftGeometry2D;
    const ring = Array.isArray(gone?.points) ? gone.points : [];
    if (ring.length < 2 || !G?.pointToSegment) return [];
    const alongGone = (p, q) => ring.some((a, k) => {
      const b = ring[(k + 1) % ring.length];
      const seg = { start: { x: a.x, z: a.z }, end: { x: b.x, z: b.z } };
      return G.pointToSegment(p, seg).d < 0.1 && G.pointToSegment(q, seg).d < 0.1;
    });
    const edits = [];
    (drawing.roofs || []).forEach(other => {
      if (other === gone || !Array.isArray(other.edges) || !Array.isArray(other.points)) return;
      const edges = other.edges.slice();
      let turned = 0;
      other.points.forEach((p, i) => {
        if (edges[i] !== 'joint') return;
        if (alongGone(p, other.points[(i + 1) % other.points.length])) { edges[i] = 'gable'; turned += 1; }
      });
      if (!turned) return;
      const before = { ...other, edges: other.edges };
      other.edges = edges;
      edits.push({ item: other, before, turned });
    });
    return edits;
  };
  // TWO RINGS SHARE GROUND when either holds a point of the other, or
  // their boxes cross: a roof over a body is one or the other, and a roof
  // beside it (a detached garage's) is neither.
  const ringsOverlap = (a, b) => {
    if (a.some(pt => pointInRing(b, pt)) || b.some(pt => pointInRing(a, pt))) return true;
    const box = pts => ({
      minX: Math.min(...pts.map(p => p.x)), maxX: Math.max(...pts.map(p => p.x)),
      minZ: Math.min(...pts.map(p => p.z)), maxZ: Math.max(...pts.map(p => p.z)),
    });
    const ba = box(a), bb = box(b);
    return ba.minX < bb.maxX && bb.minX < ba.maxX && ba.minZ < bb.maxZ && bb.minZ < ba.maxZ;
  };

  // ── COPY AND PASTE, ACROSS WORKSPACES ──────────────────────────────────────
  // Movie, 14 Sep: "copy and paste stuff in there that won't show on the plan
  // (to save for later / reference)".
  //
  // WHAT MAKES THIS NEW rather than a port. DC's copy is one gesture inside
  // one workspace -- capture a rectangle, give a base point, give a
  // destination, done -- and Movie's ask OUTLIVES the gesture: take it here,
  // put it down over there, possibly after looking at three other shelves.
  // So COPY takes a snapshot and PASTE reads that snapshot, and the two are
  // joined by `held` rather than by one uninterrupted drag.
  //
  // RAW SNAPSHOTS, taken at COPY. Holding references to the live items would
  // let an edit -- or a DELETE -- between the copy and the paste reach back
  // into what the drafter thought he had taken.
  // A BEAM COPIES WITH WHAT IT IS (Movie, 20 Oct: "i COPYed the BEAM - when
  // this happens the COLUMNS ... and pad footing for the whole building
  // should get coppied and pasted" -- a second row under the main floor's TJI
  // in the middle of each suite). The whole row across the building, every
  // piece of it, and every post standing on it, each post with its pad.
  const copiedEntries = () => {
    const out = selection.slice();
    const has = item => out.some(entry => entry.item === item);
    selection.filter(entry => entry.type === 'beam').forEach(({ item }) => {
      beamRun(item).forEach(piece => {
        if (!has(piece)) out.push({ type: 'beam', item: piece });
        columnsOnBeam(piece).forEach(post => { if (!has(post)) out.push({ type: 'column', item: post }); });
      });
    });
    // A COLUMN COPIES WITH ITS WHOLE STACK (jb, 25 Nov 2026: "if i copy and
    // paste a column we should copy an paste all columns in its location on
    // other floors and also the pad footing or pile which supports it below
    // ... the user can delete peices he doesn't need"). Every column within
    // 3" of a picked one, on every level and view -- the FOUNDATION one is
    // the pad or the pile -- always, LEVEL LOCK or not. Each piece of the
    // stack keeps its own level and view where it lands (stackedCopy), so
    // the copy stands as the original did, floor over floor over footing.
    selection.filter(entry => entry.type === 'column' && entry.item?.point).forEach(({ item }) => {
      const mates = (drawing.columns || []).filter(o => o !== item && o.point
        && Math.hypot(o.point.x - item.point.x, o.point.z - item.point.z) <= COLUMN_STACK_FT);
      if (!mates.length) return;
      const unit = stackedCopy.size ? Math.max(...stackedCopy.values()) + 1 : 1;
      stackedCopy.set(item, -unit); // negative: the piece that was picked
      mates.forEach(o => {
        if (!stackedCopy.has(o)) stackedCopy.set(o, unit);
        if (!has(o)) out.push({ type: 'column', item: o });
      });
    });
    return out;
  };
  // item -> its unit's number; the picked piece holds the number negated.
  const stackedCopy = new Map();
  const copySelection = () => {
    if (!drawing || !selection.length) return 0;
    stackedCopy.clear();
    held = copiedEntries()
      .filter(entry => entry.type === 'wall'
        || (SELECTION_LISTS[entry.type] && !NOT_COPIED.has(entry.type) && window.ModelPasteHosted.copies(entry)))
      .map(entry => ({ type: entry.type, raw: JSON.parse(JSON.stringify(entry.item)),
        ...(stackedCopy.has(entry.item) ? { stacked: Math.abs(stackedCopy.get(entry.item)),
          ...(stackedCopy.get(entry.item) < 0 ? { pickedPiece: true } : {}) } : {}) }));
    // NOTHING TAKEN SAYS SO, rather than a COPY that looks pressed and a
    // PASTE that never comes.
    if (!held.length) {
      sayOnStrip(selection.some(entry => entry.type === 'hole')
        ? 'NOTHING COPIED -- that hole is its stair\u2019s; copy the stair and it cuts its own.'
        : 'NOTHING COPIED -- what is picked does not copy; draw a new one.');
      return 0;
    }
    const posts = held.filter(h => h.type === 'column').length;
    const stackPosts = held.filter(h => h.stacked).length;
    if (stackPosts && !held.some(h => h.type === 'beam')) {
      sayOnStrip(`COPIED ${stackPosts} columns -- the whole stack, every floor and the footing under it. PASTE ALL LEVELS puts it all down, PASTE THIS LEVEL just the one on the plan showing; then MOVE it.`);
    }
    if (held.some(h => h.type === 'beam')) {
      sayOnStrip(`COPIED the beam row${posts ? ` and its ${posts} post${posts === 1 ? '' : 's'} with their pads` : ''}. PASTE, then MOVE it where the new row goes.`);
    }
    return held.length;
  };

  // `nudge: false` LANDS EVERY COPY EXACTLY ON ITS ORIGINAL -- for MIRROR
  // and ARRAY (18-draft-commands.js), which move the copies themselves and
  // would otherwise carry the paste's 2 ft dimension step and the stair's
  // sideways step along into the mirror image or the grid.
  // PASTE THIS LEVEL (jb, 25 Nov 2026: "copy everything and then paste it
  // all or just the level they are on"). Of each copied column stack, only
  // the piece on the plan showing -- the same level and view, else the same
  // level -- lands, on its floor; a stack with no piece here lands the piece
  // that was picked, on this plan, as a lone column would. Everything else
  // held pastes as PASTE does.
  const heldHasStack = () => held.some(h => h.stacked);
  const thisLevelOnly = (list, owner, viewNow) => {
    const units = new Map();
    list.forEach(h => { if (h.stacked) (units.get(h.stacked) || units.set(h.stacked, []).get(h.stacked)).push(h); });
    const keep = new Set();
    units.forEach(pieces => {
      const onLevel = pieces.filter(h => Number(h.raw.levelId) === Number(owner));
      const home = viewNow ? wallHomeView(viewNow) : 'plan';
      const here = onLevel.find(h => (h.raw.view || 'plan') === home) || onLevel[0];
      if (here) keep.add(here);
      else {
        const picked = pieces.find(h => h.pickedPiece) || pieces[0];
        const { stacked: _s, pickedPiece: _p, ...lone } = picked;
        keep.add(lone);
      }
    });
    return list.flatMap(h => {
      if (!h.stacked) return [h];
      if (keep.has(h)) return [h];
      const lone = [...keep].find(k => !k.stacked && k.raw === h.raw);
      return lone ? [lone] : [];
    });
  };
  // A PASTED ROOM TAG (jb, 2 Dec 2026). A new tag of its own: a whole-number
  // id past every one used (as placeRoomTag gives), on the plan the paste is
  // made on, where the first one stood -- name, size, area shape, the tag
  // wherever it was dragged, pointer, flooring and lettering all as copied.
  // Its ties to the tag it came from go (companionOf, claimedNo).
  // ITS CORNERS ON THE NEW FLOOR. A corner tied to a wall the paste brought
  // along is tied to that wall's copy. Otherwise a wall end standing on this
  // plan exactly where the corner -- or the wall end it was tied to -- stood
  // takes it, as a file reopened ties a corner to a node; and a corner with
  // nothing there is left free where it stood, for the drafter to drag to
  // this floor's walls. Pasted on its own floor it lands on its own walls.
  const PASTE_TAG_NODE_FT = 0.01;
  const pastedRoomTag = (copy, raw, wallIds) => {
    const ids = (drawing.roomTags || []).map(t => Number(t.id)).filter(Number.isInteger);
    copy.id = Math.max(0, ...ids, (Number(drawing.nextRoomTagId) || 1) - 1) + 1;
    drawing.nextRoomTagId = copy.id + 1;
    copy.view = 'plan';
    delete copy.companionOf;
    delete copy.claimedNo;
    if (!Array.isArray(copy.points)) return;
    const here = walls();
    const nodeAt = p => {
      for (const w of here) {
        for (const end of ['start', 'end']) {
          const v = w[end];
          if (v && Math.hypot(v.x - p.x, v.z - p.z) < PASTE_TAG_NODE_FT) return { wall: w, end, v };
        }
      }
      return null;
    };
    copy.points = copy.points.map(pt => {
      const free = { x: pt.x, z: pt.z };
      const l = pt.link;
      if (l && wallIds.has(String(l.wallId))) return { ...free, link: { ...l, wallId: wallIds.get(String(l.wallId)) } };
      if (l && here.some(w => String(w.id) === String(l.wallId))) return { ...free, link: { ...l } };
      const node = nodeAt(pt);
      if (node) return node.v;
      if (!l) return free;
      const was = nodeAt({ x: pt.x - l.dx, z: pt.z - l.dz });
      if (was) return { ...free, link: { wallId: String(was.wall.id), end: was.end, dx: l.dx, dz: l.dz } };
      return free;
    });
  };

  // `stay` LEAVES A PIECE COPIED WITHOUT ITS WALL ON THAT WALL, and `pairs`
  // is told which copy came from which (model/41 leave a copy behind).
  const pasteHeld = ({ nudge = true, thisLevel = false, stay = false, pairs = null } = {}) => {
    if (!drawing || !held.length) return 0;
    const owner = activeLevelId();
    const landed = [];
    // THE WALLS LAND FIRST, AND WHAT HANGS ON THEM FOLLOWS (Movie, 20 Oct:
    // the suites copied down to the boneyard came without their windows).
    // A door, a window or a fixture names its wall by id; the wall's copy
    // takes a new id, so the copy of what hangs on it is re-pointed at that,
    // or it would stand on the wall it left, on a level it is no longer on,
    // and show nowhere. One whose wall is not in the paste is not pasted.
    const wallIds = new Map();
    const onWall = type => type === 'fenestration' || type === 'fixture';
    // A WALL PASTED ON THE PLAN BEING LOOKED AT (jb, 19 Nov 2026). Copied on
    // MAIN FL and pasted with the FOUNDATION plan up, a wall kept its 'plan'
    // view and was filed on the foundation level's BASEMENT (WALLS) plan: on
    // FOUNDATION nothing showed, so PASTE was pressed again, and again --
    // jb's file held nine copies of each 1FT stub stacked on BASEMENT (WALLS),
    // invisible from where they were pasted. A wall lands in the home view of
    // the plan the paste is made on (wallHomeView), as one drawn there does.
    const viewNow = typeof activeViewId === 'function' ? activeViewId() : null;
    const pasteWallView = Number(owner) > 0 && viewNow ? wallHomeView(viewNow) : null;
    // AND NEVER A SECOND WALL EXACTLY ON ONE ALREADY THERE (jb: "yes please
    // skip that"). The first paste on the level it was copied from lands on
    // its own original and is the usual PASTE-then-MOVE, so the source does
    // not count; a copy landing on any OTHER wall of the same plan, end for
    // end, same type, is the stack -- skipped, and what hangs on it with it.
    const SAME_SPOT_FT = 0.01;
    const samePt = (a, b) => Math.hypot((a?.x || 0) - (b?.x || 0), (a?.z || 0) - (b?.z || 0)) < SAME_SPOT_FT;
    const stacksOn = (copy, sourceId) => (drawing.walls || []).some(w => String(w.id) !== String(sourceId)
      && Number(w.levelId) === Number(copy.levelId) && (w.view || 'plan') === (copy.view || 'plan')
      && (w.wallType || '') === (copy.wallType || '')
      && ((samePt(w.start, copy.start) && samePt(w.end, copy.end)) || (samePt(w.start, copy.end) && samePt(w.end, copy.start))));
    let stacked = 0;
    let stackedStructure = 0;
    const pasting = thisLevel ? thisLevelOnly(held, owner, viewNow) : held;
    // And what hangs on a floor, a deck or a wall comes last (model/42).
    const PH = window.ModelPasteHosted;
    const ordered = [...pasting.filter(h => h.type === 'wall'), ...pasting.filter(h => h.type !== 'wall' && !PH.holds(h.type)),
      ...pasting.filter(h => PH.holds(h.type))];
    const hostIds = new Map();
    const hostedNowhere = [];
    // ELECTRIC COPIES STEP 2 FT OVER (model/33) -- unless walls come in the
    // same paste: those land on their originals, and what is on them with
    // them.
    const electricStep = nudge && !pasting.some(h => h.type === 'wall');
    const electricPairs = [];
    let electricNowhere = 0;
    let roofVentNowhere = 0;
    let roofVentsPasted = 0;
    let roofMarkWord = 'roof vent';
    ordered.forEach(({ type, raw, stacked: inStack }) => {
      const key = type === 'wall' ? 'walls' : SELECTION_LISTS[type];
      if (!key) return;
      // A FREE FIXTURE (its wall deleted, Movie: "leave the item") has no
      // wall to wait for: it comes with its own wall line.
      const free = type === 'fixture' && raw.wallId == null && raw.host;
      if (onWall(type) && !free) {
        if (stay) {
          [raw.wallId, raw.endWallId].forEach(id => {
            if (id != null && !wallIds.has(String(id)) && (drawing.walls || []).some(w => String(w.id) === String(id))) wallIds.set(String(id), id);
          });
        }
        if (!wallIds.has(String(raw.wallId))) return;
        if (raw.endWallId != null && !wallIds.has(String(raw.endWallId))) return;
      }
      // EVERY LINK TO WHERE IT CAME FROM IS CUT, and each strip is its own
      // rule rather than one tidy-up:
      //
      //   id        REALLOCATED, always. "Never paste an item carrying the id
      //             it had on the level it came from" -- #392 paid for one id
      //             bug already and a duplicate id is the same family.
      //   levelId   THE ACTIVE WORKSPACE, which is what makes this a paste
      //             ONTO a shelf: a level's id, or -shelfId on a shelf.
      //   groupId   DROPPED, though MEASURED IT IS ALREADY A NO-OP HERE and
      //             that is worth saying rather than implying a guard that is
      //             not doing the work. The order's rule is "do not let a
      //             pasted wall join a group that lives on another level", and
      //             on this page membership is not on the item: a group holds
      //             `members: [{type, id}]` and the wall normaliser keeps no
      //             groupId. Reallocating the id is therefore what actually
      //             enforces the rule -- no member row names the copy. The
      //             strip stays for anything that does carry one.
      //   srcId     DROPPED, with offX/offZ. Those link a corner to a
      //             boneyard master so propagation can find it; a pasted copy
      //             is new geometry, not a second face of the master, and
      //             leaving the link would have the master drag the parked
      //             copy around.
      const { id: _id, groupId: _g, ...rest } = raw;
      const copy = { ...rest, id: newDrawingItemId(type), levelId: owner };
      // A STACKED COLUMN STAYS ON ITS OWN FLOOR: the 2ND FL post on 2ND FL,
      // the pad on FOUNDATION, whatever plan the paste is made on.
      if (type === 'column' && inStack) copy.levelId = raw.levelId;
      // ANY OTHER BEAM OR COLUMN IS FILED ON THE PLAN SHOWING, as the BEAM or
      // COLUMN tool would file one drawn there (jb, 26 Nov 2026: "if i copy a
      // beam and columns from basement i'd like to be able to paste them
      // (with adjusted heights for the appropriate floor) ... onto the new
      // level main fl and 2nd floor" -- "beam and columns or just beam or
      // just column or columns"). Copied on FOUNDATION and pasted on 2ND FL a
      // beam kept view 'foundation' on level 2ND FL, a sheet nothing draws,
      // so it showed nowhere. Its level and view are the plan's now, and its
      // height is that floor's, read from the level as a drawn one's is.
      // Pasted back on its own level it keeps the view it had, as before.
      // On a FLOOR LAYOUT the plan showing is the floor it holds up (jb, 12
      // Dec 2026): filed on the level that frames it, as the tools do.
      else if ((type === 'beam' || type === 'column') && viewNow === 'floor') {
        const home = columnHome(owner, 'floor');
        if (Number(raw.levelId) !== home.levelId || !heldUnderLayout(raw,
          { levelId: home.levelId, view: home.levelId === FOUNDATION_LEVEL_ID ? 'foundation' : 'floor' })) {
          copy.levelId = home.levelId;
          copy.view = home.view;
        } else copy.levelId = raw.levelId;
      }
      else if ((type === 'beam' || type === 'column') && pasteWallView
        && Number(raw.levelId) !== Number(owner)) copy.view = pasteWallView;
      // A WHOLE-NUMBER ID, as the BEAM and COLUMN tools give (newStructureId
      // above): the `beam-159` newDrawingItemId gave is not one the file
      // reads, so a pasted beam and its posts drew until the next load and
      // were gone from the plans after it (jb, 27 Nov 2026, TIMBERHOUSE:
      // the main floor's beam and posts showed on the WIREFRAME only). And
      // never a second one exactly on one already filed there, the source
      // aside -- jb's file held each post three times over.
      if (type === 'beam' || type === 'column') {
        copy.id = newStructureId(drawing[key] || []);
        const near = (a, b) => samePt(a, b);
        const twin = (drawing[key] || []).some(other => String(other.id) !== String(raw.id)
          && Number(other.levelId) === Number(copy.levelId) && (other.view || 'plan') === (copy.view || 'plan')
          && (type === 'column' ? near(other.point, copy.point)
            : (near(other.start, copy.start) && near(other.end, copy.end))
              || (near(other.start, copy.end) && near(other.end, copy.start))));
        if (twin) { stackedStructure += 1; return; }
      }
      // A HOLOGRAM IS THE SAME FILE AGAIN, as its card's COPY makes it: where
      // it stood, on no level of this drawing's (its own levels say where it
      // stands), with none of the first one's DEMO marks.
      if (type === 'hologram') {
        delete copy.levelId;
        delete copy.demo;
        while (holograms().some(h => h.id === copy.id)) copy.id = newDrawingItemId('hologram');
      }
      // A ROOF LANDS IN THE SAME PLACE, ON THE ROOF LEVEL, sitting on the
      // storey the paste was made on the plan above (setRoofSitsOn): pasted
      // on 2ND FL it is a lower roof over MAIN FL, drawn on both plans;
      // pasted on the ROOF plan it is a roof on the top storey again.
      if (type === 'roof') {
        copy.levelId = ROOF_LEVEL_ID;
        const storeys = roofStoreys();
        const k = storeys.findIndex(l => l.id === Number(owner));
        delete copy.drawnOn;
        if (k > 0) setRoofSitsOn(copy, storeys[k - 1].id, storeys);
        else if (storeys.length) copy.sourceLevelId = storeys[storeys.length - 1].id;
        // THE SMALL PIECE OF A STEPPED END PAIRS WITH ITS BIG ONE ONCE (jb,
        // 26 Nov 2026: "when i paste it the main roof seems to disappear").
        // The copy kept `jogOf`, so the big roof had two small pieces, read
        // the copy's valley tail as a hole out of the gable end it had been
        // re-cut to, and lost its planes. A pasted piece stays paired only
        // when the big one is still there and has no small piece of its own
        // (a CUT piece pasted back); any other paste is a roof of its own.
        if (copy.jogOf != null) {
          const all = drawing.roofs || [];
          const bigOne = all.find(r => String(r.id) === String(copy.jogOf));
          const taken = all.some(r => r.jogOf != null && String(r.jogOf) === String(copy.jogOf));
          if (!bigOne || !bigOne.flushOf || taken) delete copy.jogOf;
        }
      }
      if (type === 'wall') {
        if (pasteWallView) copy.view = pasteWallView;
        if (stacksOn(copy, raw.id)) { stacked += 1; return; }
        wallIds.set(String(raw.id), copy.id);
      }
      if (free) {
        // ITS OWN LINE, shared with the free pieces pasted beside it but not
        // with the ones it was copied from -- they are not run mates.
        const was = `host:${raw.host.id}`;
        if (!wallIds.has(was)) wallIds.set(was, `free:${copy.id}`);
        copy.host = { ...raw.host, id: wallIds.get(was) };
      } else if (onWall(type)) {
        copy.wallId = wallIds.get(String(raw.wallId));
        if (raw.endWallId != null) copy.endWallId = wallIds.get(String(raw.endWallId));
      }
      // A PASTED DIMENSION IS THE DRAFTER'S: a whole-number id, on the hand
      // layer, not auto -- an AUTO DIMS re-lay would otherwise sweep the copy
      // he put down to keep -- and no slid-row record of the string it left.
      if (type === 'dimension') {
        copy.id = newDimensionId();
        copy.auto = false;
        copy.layer = DIM_HAND_LAYER;
        delete copy.moved;
        // AND 2 FT FURTHER OUT, on the side its line already stands off: a
        // copy laid exactly on the original would be the same row, and
        // sliding one would carry both. From here he slides it in or out.
        const dx = copy.end.x - copy.start.x, dz = copy.end.z - copy.start.z;
        const len = Math.hypot(dx, dz) || 1;
        const out = nudge ? { x: -dz / len * 2, z: dx / len * 2 } : { x: 0, z: 0 };
        copy.start = { ...copy.start, x: copy.start.x + out.x, z: copy.start.z + out.z };
        copy.end = { ...copy.end, x: copy.end.x + out.x, z: copy.end.z + out.z };
      }
      // A PASTED AREA goes on the plan the paste is made on, as a drawn one.
      if (type === 'shape') {
        delete copy.view;
        Object.assign(copy, shapeViewField(copy.levelId, viewNow));
      }
      // A PASTED NOTE: a whole-number id after the highest (the format reads
      // no other), where the first one stood -- PASTE, then MOVE it, as with
      // a line -- and on the plan the paste is made on.
      if (type === 'note') {
        copy.id = (drawing.notes || []).reduce((top, n) => Math.max(top, Number(n.id) || 0), 0) + 1;
        if (!copy.view) copy.view = 'plan';
      }
      // A STAIR'S COPY: a whole-number id (the format reads no other), on the
      // floor it came down from, the drafter's rather than AUTO STAIR's, and
      // one stair's width and a foot to its right -- laid on the original its
      // well would be the same hole.
      if (type === 'stair') {
        copy.id = newStructureId(drawing.stairs || []);
        copy.levelId = raw.levelId;
        delete copy.auto;
        const dx = copy.end.x - copy.start.x, dz = copy.end.z - copy.start.z;
        const len = Math.hypot(dx, dz) || 1;
        const by = nudge ? (Number(copy.widthFt) || 3) + 1 : 0;
        const side = { x: -dz / len * by, z: dx / len * by };
        copy.start = { ...copy.start, x: copy.start.x + side.x, z: copy.start.z + side.z };
        copy.end = { ...copy.end, x: copy.end.x + side.x, z: copy.end.z + side.z };
      }
      ['start', 'end', 'point', 'anchor', 'text'].forEach(field => {
        if (!copy[field] || typeof copy[field] !== 'object') return;
        const { srcId: _s, offX: _ox, offZ: _oz, ...pt } = copy[field];
        copy[field] = { ...pt };
      });
      if (Array.isArray(copy.points)) {
        copy.points = copy.points.map(pt => {
          const { srcId: _s, offX: _ox, offZ: _oz, ...keep } = pt || {};
          return { ...keep };
        });
      }
      if (type === 'roomtag') pastedRoomTag(copy, raw, wallIds);
      if (type === 'electric') {
        const EH = window.ModelElectricHand;
        if (!EH || !(Number(owner) > 0)
          || !EH.pasted(copy, raw, { wallIds, nudge: electricStep, levelId: owner })) { electricNowhere += 1; return; }
        electricPairs.push({ raw, copy });
      }
      if (type === 'roofvent') {
        const RVM = window.ModelRoofVents;
        if (!RVM || !RVM.pasted(copy, raw, { nudge, levelId: owner })) { roofVentNowhere += 1; return; }
        roofVentsPasted += 1;
        if (copy.kind) roofMarkWord = copy.kind === 'scupper' ? 'scupper' : 'roof drain';
      }
      if (PH.holds(type) && !PH.land(copy, raw, { type, wallIds, hostIds, exact: !nudge, turned: !nudge && !stay })) {
        hostedNowhere.push(type);
        return;
      }
      if (type === 'floor' || type === 'roof') hostIds.set(String(raw.id), copy.id);
      drawing[key] = drawing[key] || [];
      drawing[key].push(copy);
      landed.push({ type, item: copy });
      pairs?.push({ type, from: raw.id, item: copy });
    });
    if (roofVentNowhere) {
      sayOnStrip(`${roofVentNowhere === 1 ? 'The roof vent was' : `${roofVentNowhere} roof vents were`} not pasted -- a ROOF VENT pastes on the ROOF plan. Go to it, then PASTE.`);
    } else if (roofVentsPasted && nudge) {
      sayOnStrip(`PASTED ${roofVentsPasted} ${roofMarkWord}${roofVentsPasted === 1 ? '' : 's'} 2 ft over -- drag ${roofVentsPasted === 1 ? 'it' : 'one and the rest follow'} where ${roofVentsPasted === 1 ? 'it goes' : 'they go'}.`);
    }
    if (electricPairs.length) window.ModelElectricHand.pastedWires(electricPairs);
    if (electricNowhere) {
      sayOnStrip(`${electricNowhere === 1 ? 'One electric symbol was' : `${electricNowhere} electric symbols were`} not pasted -- no wall on this floor where it stood. Use + ELECTRIC for it.`);
    } else if (electricPairs.length && (typeof activeViewId === 'function' ? activeViewId() : 'plan') !== 'e-power') {
      sayOnStrip(`PASTED ${electricPairs.length} electric symbol${electricPairs.length === 1 ? '' : 's'} on this floor's ELECTRIC plan.`);
    } else if (electricPairs.length) {
      sayOnStrip(`PASTED ${electricPairs.length} electric symbol${electricPairs.length === 1 ? '' : 's'} 2 ft over -- drag ${electricPairs.length === 1 ? 'it' : 'one and the rest follow'} where ${electricPairs.length === 1 ? 'it goes' : 'they go'}.`);
    }
    if (stacked) {
      sayOnStrip(`${stacked === 1 ? 'That wall is' : `${stacked} walls are`} already there \u2014 not pasted on top again. MOVE the copy you have, then PASTE.`);
    }
    if (stackedStructure) {
      sayOnStrip(`${stackedStructure === 1 ? 'That beam or column is' : `${stackedStructure} beams or columns are`} already there \u2014 not pasted on top again.`);
    }
    const hostedLanded = landed.filter(e => PH.holds(e.type)).map(e => e.type);
    if (hostedNowhere.length && nudge) sayOnStrip(PH.nowhere(hostedNowhere));
    else if (nudge && hostedLanded.length && hostedLanded.length === landed.length) sayOnStrip(PH.landed(hostedLanded));
    if (!landed.length) return 0;
    // A PASTED STAIR'S WELL AND OPEN SIDE, as a placed one's: only the copies,
    // every stair already there is served.
    const pastedStairs = landed.filter(e => e.type === 'stair').map(e => e.item);
    const stairBuilt = [];
    if (pastedStairs.length) {
      const served = new Set((drawing.stairs || []).filter(st => !pastedStairs.includes(st)).map(st => st.id));
      stairBuilt.push(...buildStairOpenings(served).placed, ...placeStairSideFraming(pastedStairs).placed);
    }
    // ONE UNDO TAKES THE PASTE BACK, every piece of it.
    undoStack.push({ kind: 'built', walls: landed.filter(e => e.type === 'wall').map(e => e.item),
      outlines: [], openings: [],
      items: [...landed.filter(e => e.type !== 'wall').map(({ type, item }) => ({ list: drawing[SELECTION_LISTS[type]], item })), ...stairBuilt] });
    markDirty();
    // SELECTED WHERE IT LANDED, so the drafter can see what he just put down
    // and move it without hunting for it.
    setSelection(landed);
    if (nudge) showPasted(landed);
    paint();
    return landed.length;
  };

  // A PASTE BIGGER THAN THE SCREEN IS SHOWN (jb, 25 Nov 2026: "when the paste
  // happens can it autozoom to show the object if it isn't within the
  // screen" -- site lines copied from another file landed, but ran off the
  // sheet, so the paste looked like it had done nothing). Every point the
  // copies stand on is checked against the open band of the sheet; all in
  // view, the view is left alone. Any out, the view centres on the paste and
  // zooms OUT just enough to hold it with a tenth spare each side -- never
  // in, so a small paste in the middle of a zoomed-out sheet keeps the sheet.
  // Not for MIRROR / ARRAY (nudge off): they move the copies themselves.
  const PASTE_SHOW_PAD = 0.10;
  const pastedPoints = landed => {
    const pts = [];
    const push = p => { if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) pts.push(p); };
    landed.forEach(({ item }) => {
      ['start', 'end', 'point', 'anchor', 'text', 'at'].forEach(f => push(item[f]));
      (item.points || []).forEach(push);
    });
    return pts;
  };
  const showPasted = landed => {
    const pts = pastedPoints(landed);
    if (!pts.length || !(cssW > 0) || !(cssH > 0)) return false;
    const ins = chromeInsets();
    const inView = pts.every(p => {
      const s = toS(p);
      return s.x >= 0 && s.x <= cssW && s.y >= ins.top && s.y <= cssH - ins.bottom;
    });
    if (inView) return false;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    pts.forEach(p => {
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
    });
    const openH = Math.max(cssH - ins.top - ins.bottom, 1);
    const spanX = Math.max(maxX - minX, 1), spanZ = Math.max(maxZ - minZ, 1);
    const fits = Math.min(cssW / (spanX * (1 + 2 * PASTE_SHOW_PAD)), openH / (spanZ * (1 + 2 * PASTE_SHOW_PAD)));
    view.scale = Math.max(0.25, Math.min(view.scale, fits));
    view.cx = (minX + maxX) / 2;
    view.cz = (minZ + maxZ) / 2 - (ins.top - ins.bottom) / 2 / view.scale;
    return true;
  };

  // A COPY OF THE SELECTION FIRST. deleteWall calls setSelection, which
  // rebuilds the array being walked; iterating the live one deletes every
  // second thing and reports success.
  const deleteSelection = () => {
    if (!drawing || !selection.length) return 0;
    const pressMark = undoStack.length;
    // A PICKED SECTION LINE (jb, 15 Dec 2026): the section goes, with what
    // is drawn on it and its LAYOUT viewports (removeSection, model/05).
    // No question here: DELETE on a picked thing never asks, and UNDO
    // brings it back.
    const cutPicks = selection.filter(entry => entry.type === 'cut');
    if (cutPicks.length) {
      const names = [];
      cutPicks.forEach(({ item }) => { if (removeSection(item)) names.push(item.name || item.id); });
      setSelection(selection.filter(entry => entry.type !== 'cut'));
      if (names.length) {
        sayOnStrip(`Section${names.length > 1 ? 's' : ''} ${names.join(', ')} deleted. UNDO brings ${names.length > 1 ? 'them' : 'it'} back.`);
        buildChrome();
      }
      if (!selection.length) {
        if (undoStack.length - pressMark > 1) undoStack.push({ kind: 'batch', steps: undoStack.splice(pressMark) });
        return names.length;
      }
    }
    // AN AUTO STRING TAKES ITS ROW OFF THAT SIDE (Movie, 26 Oct: "when the
    // line is deleted i'd like the other lines to re-adjust") -- see
    // changeAutoRows. Every row a picked piece belongs to goes in one press,
    // and the level is laid again without them.
    // A STRING WITH NO SIDE TO TAKE OFF -- nothing on its level to stand
    // beside -- is deleted as a hand dim is, rather than dropped from the
    // pick with nothing done.
    const rowPicks = selection.filter(entry => entry.type === 'dimension' && !entry.point
      && isAutoRow(entry.item) && !!autoDimSide(entry.item));
    // ONE PIECE PICKED IS ONE PIECE OFF (jb, 25 Nov 2026: "i just want to
    // delete the 3'-0 but it deleted the whole string and the dim on the line
    // beneath it"). A row whose every piece is picked -- a box round it, or
    // a lone piece that is the whole row -- still comes off whole and the
    // rows outside step in; a row with only some of its pieces picked loses
    // just those, and stands where it stood. "The whole row" is every string
    // of that layer on that side, whichever line each is on (see below).
    // A BEAM'S POSTS STRING (A-DIMS-COLS) IS LAID AGAIN BY ITS SHEET, so a
    // piece of it plainly taken out of the list came straight back at the
    // next lay (jb, 14 Dec 2026: "make sure they ... can be deleted
    // properly"). Each picked piece is filed off the sheet the drafter is
    // on -- the one that lays it, a floor layout's being filed with the
    // structure under it -- and stays off; ONE UNDO puts it back.
    const colPicks = selection.filter(entry => entry.type === 'dimension' && !entry.point
      && entry.item?.auto === true && entry.item.layer === 'A-DIMS-COLS'
      && typeof deleteAutoDimPieces === 'function');
    if (colPicks.length) {
      const lv = Number(activeLevelId()), vw = activeViewId() || 'plan';
      const taken = deleteAutoDimPieces(lv, vw, colPicks.map(entry => entry.item));
      if (taken) {
        setSelection(selection.filter(entry => !colPicks.includes(entry)));
        sayOnStrip(`${taken === 1 ? 'That piece is' : `${taken} pieces are`} off. REGENERATE by AUTO DIMS puts ${taken === 1 ? 'it' : 'them'} back; UNDO too.`);
        if (!selection.length) return taken;
      }
    }
    if (rowPicks.length) {
      const byLevel = new Map();
      const rowLine = d => {
        const side = autoDimSide(d);
        const fixed = side === 'N' || side === 'S' ? d.start.z : d.start.x;
        return `${side}|${d.layer}|${Math.round(fixed * 1000)}`;
      };
      rowPicks.forEach(({ item }) => {
        const key = autoRowsKey(item.levelId, item.view);
        if (!byLevel.has(key)) byLevel.set(key, { levelId: Number(item.levelId), view: item.view || 'plan', lines: new Map() });
        const lines = byLevel.get(key).lines;
        const line = rowLine(item);
        if (!lines.has(line)) lines.set(line, []);
        lines.get(line).push(item);
      });
      let rowsTaken = 0, piecesTaken = 0;
      byLevel.forEach(({ levelId, view, lines }) => {
        const rows = new Set(), pieces = [];
        // A ROW OFF IS EVERY STRING OF THAT LAYER ON THAT SIDE (rowsOff is
        // kept by side and layer), so it comes off only when every one of
        // them is picked. A lone piece on its own line -- the 4'-0" of a roof
        // stack's second CORNERS string (jb, 14 Dec 2026: "when i delete this
        // dimension a few others also get deleted too") -- is one piece off,
        // and the first string stays.
        const rowOf = d => `${autoDimSide(d)}:${d.layer}`;
        const byRow = new Map();
        lines.forEach(picked => picked.forEach(d => {
          if (!byRow.has(rowOf(d))) byRow.set(rowOf(d), []);
          byRow.get(rowOf(d)).push(d);
        }));
        byRow.forEach((picked, row) => {
          const whole = (drawing.dimensions || []).filter(d => isAutoRow(d)
            && Number(d.levelId) === levelId && (d.view || 'plan') === view && autoDimSide(d) && rowOf(d) === row);
          if (whole.every(d => picked.includes(d))) rows.add(row);
          else pieces.push(...picked);
        });
        if (rows.size) { changeAutoRows(levelId, view, off => [...off, ...rows]); rowsTaken += rows.size; }
        if (pieces.length) piecesTaken += deleteAutoDimPieces(levelId, view, pieces);
      });
      if (undoStack.length - pressMark > 1) undoStack.push({ kind: 'batch', steps: undoStack.splice(pressMark) });
      setSelection(selection.filter(entry => !rowPicks.includes(entry)));
      const said = [];
      if (piecesTaken) said.push(`${piecesTaken === 1 ? 'That piece is' : `${piecesTaken} pieces are`} off \u2014 the row stays`);
      if (rowsTaken) said.push(`${rowsTaken === 1 ? 'that row is' : `${rowsTaken} rows are`} off \u2014 the rows outside moved in (ROWS by AUTO DIMS puts ${rowsTaken === 1 ? 'it' : 'them'} back)`);
      const line = said.join('; ');
      sayOnStrip(`${line.charAt(0).toUpperCase()}${line.slice(1)}. UNDO puts ${rowsTaken + piecesTaken === 1 ? 'it' : 'them'} back.`);
      const n = rowsTaken + piecesTaken;
      if (!selection.length) return n;
    }
    // A FIXED ASSEMBLY'S FIXTURES STAY WHEN ITS WALLS GO (Movie, 23 Oct:
    // "the shower seems to be deleted if i delete this back wall, can we do
    // the same thing we did with the toilet so the wall can be deleted"). A
    // press on one wall picks the whole WC, walls and fixtures; DELETE takes
    // the walls, and their cascade leaves each fixture standing where it was
    // (deleteWall's `host`), as it does for a wall deleted on its own. A
    // fixture is deleted when it is picked on its own.
    const stays = entry => {
      if (entry.type !== 'fixture') return false;
      const owner = groupOf(entry);
      return !!owner && owner.fixed === true
        && selection.some(e => e.type === 'wall' && groupOf(e) === owner);
    };
    const staying = selection.filter(stays);
    const doomed = selection.filter(entry => !stays(entry));
    let gone = 0;
    const mark = pressMark;
    doomed.forEach(entry => { if (deleteEntry(entry)) gone += 1; });
    if (!gone) return rowPicks.length ? 1 : 0;
    if (staying.length) {
      sayOnStrip(`${staying.length === 1 ? 'The fixture stays' : `${staying.length} fixtures stay`} where ${staying.length === 1 ? 'it' : 'they'} stood \u2014 pick one on its own to delete it. UNDO puts the walls back.`);
    }
    // A DELETED ROW OF BEAM LENGTHENS THE BAYS EITHER SIDE OF IT, so its
    // floor is asked again -- see stepUpJoists -- in the same UNDO.
    const framing = [...new Set(doomed.filter(e => e.type === 'beam').map(e => Number(e.item.levelId)))];
    const stepped = framing.map(stepUpJoists);
    const stepEdits = stepped.flatMap(r => r.edits);
    if (stepEdits.length) {
      undoStack.push({ kind: 'props', edits: stepEdits });
      sayOnStrip(`${stepped.flatMap(r => r.said).join('. ')}. UNDO puts it back.`);
    }
    // AND THE STAIRS BESIDE A BEAM THAT WENT -- see reframeStairsOn. Every
    // beam counts: another stair measures its sides to this one's framing as
    // to any carrier. But not the stair whose OWN side beam went: deleting
    // that is the drafter's call (`spare`).
    const carriers = [...new Set(doomed.filter(e => e.type === 'beam')
      .map(e => Number(e.item.levelId)))];
    const spare = (drawing.stairs || []).filter(stair =>
      doomed.some(e => e.type === 'beam' && Number(e.item.stairId) === Number(stair.id)));
    const reframed = carriers.length ? reframeStairsOn(carriers, spare) : [];
    reframed.forEach(r => undoStack.push(...r.steps));
    const framedSaid = stairFramingSaid(reframed);
    if (framedSaid) sayOnStrip(`${framedSaid.trim()} UNDO puts it back.`);
    // AND THE HAND DIMENSIONS THAT MEASURED TO WHAT WENT (Movie, 9 Nov: "if
    // the item being dimensioned in deleted the dimensions should also
    // disappear" -- "delete rather than set free, keep it clean"): every one
    // with an end held on an item this press took, or on what went with it
    // (a wall's openings, a footprint's roof, a beam's posts), in the same
    // UNDO. See sweepDimsOfTheGone.
    const sweptDims = typeof sweepDimsOfTheGone === 'function' ? sweepDimsOfTheGone() : [];
    if (sweptDims.length) {
      undoStack.push({ kind: 'remove-items', removed: sweptDims });
      sayOnStrip(`${sweptDims.length === 1 ? 'Its dimension went' : `${sweptDims.length} dimensions went`} with it. UNDO puts them back.`);
    }
    // ONE DELETE, ONE UNDO: a row of beam is several pieces, and a click
    // takes them all, so the press that took them puts them back together.
    if (undoStack.length - mark > 1) undoStack.push({ kind: 'batch', steps: undoStack.splice(mark) });
    setSelection(selection.filter(entry => !doomed.includes(entry)));
    return gone;
  };


  // ── A JOIST CALLOUT PICKED UP (jb, 25 Nov 2026) ───────────────────────
  //
  // "allow the user to delete the default floor [text] and either add to
  // that floor text or delete it and change to what he wants, and allow the
  // user to move that configuration around to where he wants and copy and
  // paste it". The callouts the floors give (paintJoistCallouts, model/01)
  // are drawn, not filed. A Select press on one files it as a LINE of the
  // drafter's own carrying `joist` { seed, text, defaultText, side }, and
  // lists its seed in `joistCalloutsTaken` so the floor draws it no more --
  // which is also what keeps a deleted one gone. From there it is a line:
  // picked, dragged, turned, copied, pasted and deleted the way every line
  // is, its words and side on OBJ / PROP. The press goes on to the pick, so
  // the same press holds the new line. One UNDO puts the drawn one back.
  const adoptJoistCalloutAt = (sx, sy) => {
    const R = window.DraftRender2D;
    if (!drawing || !R?.joistCalloutAt || !filterAllows('line')) return null;
    const hit = R.joistCalloutAt(joistCalloutHits, sx, sy);
    if (!hit) return null;
    const { seed } = hit;
    const line = {
      id: newDrawingItemId('line'),
      levelId: Number(activeLevelId()),
      view: activeViewId(),
      layer: 'draft',
      start: { x: seed.start.x, y: 0, z: seed.start.z },
      end: { x: seed.end.x, y: 0, z: seed.end.z },
      bulge: 0,
      joist: { seed: seed.seed, text: seed.text, defaultText: seed.text, side: 'above', ...(seed.warn ? { warn: seed.warn } : {}) },
    };
    if (!Array.isArray(drawing.lines)) drawing.lines = [];
    if (!Array.isArray(drawing.joistCalloutsTaken)) drawing.joistCalloutsTaken = [];
    drawing.lines.push(line);
    const wasTaken = drawing.joistCalloutsTaken.includes(seed.seed);
    if (!wasTaken) drawing.joistCalloutsTaken.push(seed.seed);
    undoStack.push({ kind: 'node', undo: () => {
      const k = drawing.lines.indexOf(line);
      if (k >= 0) drawing.lines.splice(k, 1);
      if (!wasTaken) {
        const t = drawing.joistCalloutsTaken.indexOf(seed.seed);
        if (t >= 0) drawing.joistCalloutsTaken.splice(t, 1);
      }
      setSelection(selection.filter(entry => entry.item !== line));
    } });
    markDirty();
    paint();
    return line;
  };

  // ── A BEAM POCKET ON OR OFF (jb, 14 Dec 2026) ─────────────────────────
  //
  // "when the beam is FLUSH i don't need the beam pocket .. can i be to
  // click on the end of the beam over a foundation wall and turn on or off a
  // beam pocket. (you can draw it in for dropped beams)", and "sometimes
  // dropped beams won't need it if the foundation is for bilevel too, so we
  // should make it on/off able so the user can decide". On the FOUNDATION
  // view a Select press on a beam's end where it meets the concrete (the
  // pocket's 8" x 4" notch, or within POCKET_HIT_PX of it or of the end)
  // turns that end's pocket the other way: the beam's pocketStart /
  // pocketEnd, saved with it. One UNDO. A picked beam's end square is for
  // dragging the end (beamEndAt, model/09), so a picked row is left to it.
  const POCKET_HIT_PX = 10;
  const beamPocketAt = (sx, sy) => {
    if (!drawing || !filterAllows('beam')) return null;
    const picked = new Set(selection.filter(entry => entry.type === 'beam').map(entry => entry.item));
    let best = null;
    beamPocketsHere(true).forEach(pocket => {
      const beam = (drawing.beams || []).find(b => b.id === pocket.beamId);
      if (!beam || picked.has(beam)) return;
      const c = pocket.corners.map(pt => toS({ x: pt.x, y: 0, z: pt.z }));
      // Inside the notch, or near one of its edges, or near the beam's end.
      let inside = false;
      for (let i = 0, j = c.length - 1; i < c.length; j = i, i += 1) {
        if ((c[i].y > sy) !== (c[j].y > sy)
          && sx < (c[j].x - c[i].x) * (sy - c[i].y) / (c[j].y - c[i].y) + c[i].x) inside = !inside;
      }
      const segD = (a, b) => {
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((sx - a.x) * dx + (sy - a.y) * dy) / l2)) : 0;
        return Math.hypot(a.x + dx * t - sx, a.y + dy * t - sy);
      };
      const endS = toS(beam[pocket.end]);
      const d = inside ? 0 : Math.min(Math.hypot(endS.x - sx, endS.y - sy),
        ...c.map((p, i) => segD(p, c[(i + 1) % c.length])));
      if (d <= POCKET_HIT_PX && (!best || d < best.d)) best = { pocket, beam, d };
    });
    return best;
  };
  const toggleBeamPocketAt = (sx, sy) => {
    const BP = window.DraftBeamPockets;
    const hit = BP && beamPocketAt(sx, sy);
    if (!hit) return false;
    const { pocket, beam } = hit;
    const key = BP.END_KEY[pocket.end];
    const before = JSON.parse(JSON.stringify(beam));
    // ON is the default, so ON is no word at all; OFF is saved on the beam.
    const nowOn = !pocket.on;
    if (nowOn) delete beam[key]; else beam[key] = false;
    undoStack.push({ kind: 'props', edits: [{ item: beam, before }] });
    markDirty();
    sayOnStrip(`BEAM POCKET ${nowOn ? 'ON' : 'OFF'} at that end. Click the end again to turn it ${nowOn ? 'OFF' : 'ON'}, or UNDO.`);
    paint();
    return true;
  };

  // ── FLUSH OR DROPPED, ONE SPAN AT A TIME (jb, 19 Nov 2026) ─────────────
  //
  // "put flush or dropped on each section between columns and allow user to
  // click on flush or dropped to change it". A Select press on a span's tag
  // (beamSpanTagHits, painted by model/01) flips THAT span: the piece it lies
  // on is cut at the span's two stops when it runs past them, the span takes
  // the other mode, and touching pieces of the row that now agree are joined
  // again -- so a flip and a flip back leave one piece, as it was. The row and
  // its posts go auto: false (the line is his now, as a reshaped one is:
  // boneyard-beams handOver), so AUTO BEAM leaves it alone. One UNDO.
  const SPAN_JOIN_KEYS = ['mode', 'mark', 'stairId', 'layer', 'levelId', 'view'];
  const flipBeamSpanAt = (sx, sy) => {
    const R = window.DraftRender2D;
    if (!drawing || !R?.spanTagAt || !filterAllows('beam')) return false;
    const hit = R.spanTagAt(beamSpanTagHits, sx, sy);
    if (!hit) return false;
    // A RUN of spans (one tag for a whole beam, render-2d beamSpanRuns) flips
    // every piece under it: a run always covers whole pieces, since a piece
    // has one mode and its spans all run together.
    const run = Array.isArray(hit.span.spans) ? hit.span.spans : null;
    const { beam } = run ? run[0] : hit.span;
    const list = drawing.beams || [];
    if (!list.includes(beam)) return false;
    const runPieces = run ? [...new Set(run.map(span => span.beam))].filter(piece => list.includes(piece)) : null;
    const pieceLen = Math.hypot(beam.end.x - beam.start.x, beam.end.z - beam.start.z);
    const from = run ? 0 : hit.span.from;
    const to = run ? pieceLen : hit.span.to;
    const now = hit.span.mode === 'dropped' ? 'flush' : 'dropped';
    const listBefore = [...list];
    const edits = [];
    const touch = item => {
      if (!edits.some(edit => edit.item === item)) edits.push({ item, before: JSON.parse(JSON.stringify(item)) });
    };
    const len = Math.hypot(beam.end.x - beam.start.x, beam.end.z - beam.start.z);
    const ux = (beam.end.x - beam.start.x) / len, uz = (beam.end.z - beam.start.z) / len;
    const base = { x: beam.start.x, y: beam.start.y || 0, z: beam.start.z };
    const at = t => ({ x: base.x + ux * t, y: base.y, z: base.z + uz * t });
    const CUT_TOL = 0.01;
    touch(beam);
    let nextId = newStructureId(list);
    const extra = [];
    const piece = (a, b) => ({ ...JSON.parse(JSON.stringify(beam)), id: nextId++, start: at(a), end: at(b) });
    // A POCKET SAID ON OR OFF (pocketStart / pocketEnd) stays with the end
    // it was said for: a cut end is a new end and takes the default.
    if (from > CUT_TOL) { const p = piece(0, from); delete p.pocketEnd; extra.push(p); delete beam.pocketStart; }
    if (to < len - CUT_TOL) { const p = piece(to, len); delete p.pocketStart; extra.push(p); delete beam.pocketEnd; }
    // THE RECORD ITSELF BECOMES THE SPAN, so the selection and every painter
    // holding it still hold the piece that was pressed.
    beam.start = at(from);
    beam.end = at(to);
    beam.mode = now;
    (runPieces || []).forEach(piece => { if (piece !== beam) { touch(piece); piece.mode = now; } });
    list.splice(list.indexOf(beam) + 1, 0, ...extra);
    // JOIN WHAT NOW AGREES: walk the row along the line and run touching
    // pieces of the same kind together.
    const row = beamRun(beam);
    const o = { x: beam.start.x, z: beam.start.z };
    const s = p => (p.x - o.x) * ux + (p.z - o.z) * uz;
    const sorted = row.map(b => ({ b, lo: Math.min(s(b.start), s(b.end)), hi: Math.max(s(b.start), s(b.end)) }))
      .sort((a, b2) => a.lo - b2.lo);
    const same = (a, b) => SPAN_JOIN_KEYS.every(key => String(a[key] ?? '') === String(b[key] ?? ''));
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1], cur = sorted[i];
      if (Math.abs(cur.lo - prev.hi) > CUT_TOL || !same(prev.b, cur.b)) continue;
      // Keep whichever record is the pressed one; the other goes.
      const keep = cur.b === beam ? cur : prev;
      const gone = keep === cur ? prev : cur;
      touch(keep.b);
      const fwd = s(keep.b.end) >= s(keep.b.start);
      const lo = prev.lo, hi = cur.hi;
      // The joined piece's two outer ends keep what was said for them.
      const loSay = (s(prev.b.start) <= s(prev.b.end) ? prev.b.pocketStart : prev.b.pocketEnd);
      const hiSay = (s(cur.b.start) <= s(cur.b.end) ? cur.b.pocketEnd : cur.b.pocketStart);
      const p = t => ({ x: o.x + ux * t, y: keep.b.start.y || 0, z: o.z + uz * t });
      keep.b.start = p(fwd ? lo : hi);
      keep.b.end = p(fwd ? hi : lo);
      [['pocketStart', fwd ? loSay : hiSay], ['pocketEnd', fwd ? hiSay : loSay]].forEach(([key, say]) => {
        if (say === true || say === false) keep.b[key] = say; else delete keep.b[key];
      });
      const idx = list.indexOf(gone.b);
      if (idx >= 0) list.splice(idx, 1);
      keep.lo = lo; keep.hi = hi;
      sorted.splice(i - 1, 2, keep);
      i -= 1;
    }
    // HIS LINE NOW: the row and its posts leave AUTO BEAM's sweep.
    beamRun(beam).forEach(b => { if (b.auto !== false) { touch(b); b.auto = false; } });
    columnsOnBeam(beam).concat(...beamRun(beam).map(b => columnsOnBeam(b)))
      .forEach(c => { if (c.auto === true) { touch(c); c.auto = false; } });
    undoStack.push({ kind: 'batch', steps: [
      { kind: 'reorder', lists: [{ list, before: listBefore }] },
      { kind: 'props', edits },
    ] });
    markDirty();
    setSelection(selection.filter(entry => entry.type !== 'beam' || list.includes(entry.item)));
    sayOnStrip(`That ${run ? 'beam' : 'span'} is ${now === 'dropped' ? 'DROPPED' : 'FLUSH'} now. Click its tag again for ${now === 'dropped' ? 'FLUSH' : 'DROPPED'}, or UNDO.`);
    paint();
    return true;
  };
