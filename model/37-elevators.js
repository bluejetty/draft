// MODEL.html's page script, part 37: ELEVATOR, the BUILD command.
//
// jb, 17 Dec 2026, on North Point (see elevators.js for the whole ask): "we
// need a special BUILD button for it, and allow the users to change
// properties"; "most of how we design the elevator should be within the OBJ
// PROP"; "similar to how the stairs are designed (nobody actually draws
// anything its just based on its properties)". elevators.js holds what an
// elevator is and how a plan draws it; this part is the tool, the plan on
// MODEL's own canvas, the pick, the drag and the panel.
//
// PLACED with one click on a floor plan: the middle of the shaft goes at the
// click, on the half inch, with the Sask Shines sizes, serving this floor
// and the one above. OBJ / PROP sets the rest. It is a point (`at`), so
// MOVE, the arrows and ROTATE carry it as they carry a roof vent; TURN in the
// panel turns it a quarter about its middle. Picked, a press on it drags it.
//
// It is drawn on every floor it serves and, dashed, its pit on the floor
// under them; it can be picked on any of those.
//
// Loaded after part 36 and sharing the page's scope.

(() => {
  const ELX = () => window.DraftElevators;
  const EL_REACH_PX = 6;

  // ── WHERE ELEVATORS LIVE ────────────────────────────────────────────────
  const elvAll = () => (drawing && Array.isArray(drawing.elevators) ? drawing.elevators : []);
  const isElev = item => elvAll().includes(item);
  const elvOffBoard = () => !drawing || (typeof boneyardActive !== 'undefined' && boneyardActive);
  // A storey's plan: not the SITE, not the ROOF, not the boneyard.
  const elvViewOk = () => {
    if (elvOffBoard()) return false;
    const on = onActiveLevel();
    const id = Number(on.levelId);
    return on.viewId === 'plan' && id > 0 && id !== ROOF_LEVEL_ID && id !== SITE_LEVEL_ID;
  };
  const elvLevelNow = () => Number(onActiveLevel().levelId);
  // The elevators with something on this level: their shaft, or their pit.
  const elvList = () => {
    if (!elvViewOk()) return [];
    const lv = elvLevelNow();
    return elvAll().filter(e => e && e.at && ELX().roleOn(e, lv, drawing.levels));
  };
  const elvPxPerFt = () => {
    const a = toS({ x: 0, y: 0, z: 0 }), b = toS({ x: 1, y: 0, z: 0 });
    return Math.hypot(b.x - a.x, b.y - a.y) || 1;
  };
  const elvRound = v => Math.round(v * 24) / 24;
  const elvFt = inches => ELX().inchesText(inches);

  // ── PLACING ─────────────────────────────────────────────────────────────
  const elvPlace = at => {
    if (!elvViewOk()) { sayOnStrip('ELEVATOR goes on a floor plan -- its lowest floor.'); return; }
    drawing.elevators = Array.isArray(drawing.elevators) ? drawing.elevators : [];
    const elev = { id: newDrawingItemId('elevator'), levelId: elvLevelNow(), at: { x: elvRound(at.x), z: elvRound(at.z) } };
    drawing.elevators.push(elev);
    undoStack.push({ kind: 'add-item', list: drawing.elevators, item: elev });
    markDirty();
    setTool(RESTING_TOOL);
    setSelection([{ type: 'elevator', item: elev }]);
    const floors = ELX().floorsOf(elev, drawing.levels).length;
    sayOnStrip(`ELEVATOR placed: ${ELX().describe(elev)}, serving ${floors} floor${floors === 1 ? '' : 's'} from this one up. `
      + 'Set its sizes in OBJ / PROP; drag it where it goes.');
    elvRefresh();
    paint();
  };
  toolListeners.push(next => {
    if (next !== 'elevator') return;
    if (!elvViewOk()) {
      sayOnStrip('ELEVATOR goes on a floor plan -- go to its lowest floor first.');
      setTimeout(() => { if (activeTool === 'elevator') setTool(RESTING_TOOL); }, 0);
      return;
    }
    sayOnStrip('ELEVATOR: click where the middle of the shaft goes, on its lowest floor. 6\'-2" x 7\'-5" inside to start; change it in OBJ / PROP.');
  });

  // ── THE PLAN ────────────────────────────────────────────────────────────
  const elvPicked = e => selection.some(en => en.item === e);
  const elvPaintAll = c => {
    if (!drawing) return;
    const says = [];
    if (elvViewOk()) {
      const ink = skin['draw-wall-edge'] || skin['ink-primary'] || '#222';
      const pick = typeof selectInk === 'function' ? selectInk() : (skin['draw-selected'] || '#d4500a');
      const lv = elvLevelNow();
      c.__paperColor = skin['surface-page'] || '#ffffff';
      elvList().forEach(elev => {
        ELX().paintPlan(c, toS, elev, { levelId: lv, levels: drawing.levels, ink, picked: elvPicked(elev) ? pick : null });
        const r = v => Number(v.toFixed(4));
        says.push({ id: elev.id, role: ELX().roleOn(elev, lv, drawing.levels), at: { x: r(elev.at.x), z: r(elev.at.z) },
          floors: ELX().floorsOf(elev, drawing.levels), outside: ELX().outside(elev).map(p => ({ x: r(p.x), z: r(p.z) })) });
      });
      delete c.__paperColor;
      // WHERE IT WOULD GO while the tool is up: its outside, dashed.
      if (activeTool === 'elevator' && typeof cursorWorld !== 'undefined' && cursorWorld) {
        const ghost = { id: 'ghost', levelId: lv, at: { x: elvRound(cursorWorld.x), z: elvRound(cursorWorld.z) } };
        c.save();
        c.strokeStyle = skin['draw-selected'] || '#d4500a';
        c.globalAlpha = 0.6;
        c.lineWidth = 2;
        c.setLineDash([4, 3]);
        c.beginPath();
        ELX().outside(ghost).map(p => toS({ x: p.x, y: 0, z: p.z })).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
        c.closePath();
        c.stroke();
        c.restore();
      }
    }
    if (canvas && canvas.setAttribute) canvas.setAttribute('data-elevators', JSON.stringify(says));
  };

  // ── PICKING ─────────────────────────────────────────────────────────────
  // On a floor it serves, its outside; on the floor under it, its pad.
  const elvRingOn = (elev, lv = elvLevelNow()) => (ELX().roleOn(elev, lv, drawing.levels) === 'pit'
    ? ELX().pitRings(elev).pad : ELX().outside(elev));
  const elvFootprintOf = elev => elvRingOn(elev);
  const elvAt = p => {
    const pad = EL_REACH_PX / elvPxPerFt();
    const lv = elvLevelNow();
    return elvList().slice().reverse().find(elev => (ELX().roleOn(elev, lv, drawing.levels) === 'pit'
      ? ELX().inRing(ELX().pitRings(elev).pad, p) : ELX().hit(elev, p, pad))) || null;
  };

  // ── ITS CORNERS ARE NODES ───────────────────────────────────────────────
  // jb, 24 Dec 2026, on North Point: it "doesn't appear to allow NODES to
  // appear on the corners of the" elevator. The shaft's outside and inside
  // corners (on the pit's floor, the pad's), for every tool, each carrying
  // the middle it belongs to so a shaft in hand never catches on itself
  // (model/07 magnetExcluding). And its outline as a stair's is read, corners
  // and outside edges, for stairSeek.
  const elvCorners = (elev, lv = elvLevelNow()) => (ELX().roleOn(elev, lv, drawing.levels) === 'pit'
    ? ELX().pitRings(elev).pad : [...ELX().outside(elev), ...ELX().inside(elev)]).map(p => ({ x: p.x, z: p.z }));
  const elvSnapNodes = () => elvList().flatMap(elev => elvCorners(elev).map(p => ({ x: p.x, y: 0, z: p.z, elevatorAt: elev.at })));
  const elvOutline = elev => {
    const ring = elvRingOn(elev);
    return { corners: elvCorners(elev), edges: ring.map((a, i) => {
      const b = ring[(i + 1) % ring.length], len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
      return { a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, u, n: { x: -u.z, z: u.x }, len };
    }) };
  };

  // ── DRAGGED ─────────────────────────────────────────────────────────────
  // The one pressed goes with the pointer; other elevators picked with it
  // keep their distance from it.
  const elvGrab = p => {
    const elev = elvAt(p);
    if (!elev || !elvPicked(elev)) return null;
    const others = selection.filter(en => en.type === 'elevator' && en.item !== elev && isElev(en.item))
      .map(en => ({ item: en.item, before: JSON.parse(JSON.stringify(en.item)), from: { ...en.item.at } }));
    return { elev, before: JSON.parse(JSON.stringify(elev)), from: { ...elev.at },
      off: { x: p.x - elev.at.x, z: p.z - elev.at.z }, others,
      outline: elvOutline(elev), magnet: magnetExcluding([elev.at, ...others.map(o => o.item.at)]) };
  };
  const elvDragTo = (md, p) => {
    // By the 1' light's steps when it is lit, else on the half inch; then a
    // corner on a node, or a side on a wall's face, wins, as for a stair.
    let dx = p.x - md.off.x - md.from.x, dz = p.z - md.off.z - md.from.z;
    if (footOn) { dx = quantiseFeet(dx); dz = quantiseFeet(dz); }
    else { dx = elvRound(md.from.x + dx) - md.from.x; dz = elvRound(md.from.z + dz) - md.from.z; }
    const seek = snapLive() ? stairSeek([md.outline], dx, dz, md.magnet) : null;
    md.lit = seek?.lit || null;
    if (seek) { dx = seek.dx; dz = seek.dz; }
    md.elev.at = { x: md.from.x + dx, z: md.from.z + dz };
    (md.others || []).forEach(o => { o.item.at = { x: o.from.x + dx, z: o.from.z + dz }; });
  };
  const elvDragEnd = md => {
    const edits = [{ item: md.elev, before: md.before }, ...(md.others || [])]
      .filter(({ item, before }) => JSON.stringify(item) !== JSON.stringify(before))
      .map(({ item, before }) => ({ item, before }));
    if (!edits.length) return;
    undoStack.push({ kind: 'props', edits });
    markDirty();
    sayOnStrip(edits.length > 1 ? `${edits.length} ELEVATORS moved.` : 'ELEVATOR moved.');
  };

  // ── EDITS ───────────────────────────────────────────────────────────────
  const elvRefresh = () => {
    if (typeof showSelectionProps === 'function') showSelectionProps();
    if (typeof renderObjProp === 'function') renderObjProp();
  };
  // Every edit is one UNDO step, and the record keeps only what differs
  // from the DEFAULTS, as elevators.js clean keeps it.
  const elvEdit = (items, change, said) => {
    const edits = items.map(item => ({ item, before: JSON.parse(JSON.stringify(item)) }));
    items.forEach(change);
    items.forEach(item => {
      const kept = ELX().clean(item);
      if (!kept) return;
      Object.keys(item).forEach(k => { if (!(k in kept)) delete item[k]; });
      Object.assign(item, kept);
    });
    undoStack.push({ kind: 'props', edits });
    markDirty();
    if (said) sayOnStrip(said);
    elvRefresh();
    paint();
  };

  // ── THE PANEL ───────────────────────────────────────────────────────────
  const elvAgreed = (items, f) => { const v = f(items[0]); return items.every(i => f(i) === v) ? v : null; };
  const elvField = (label, items, key, step, data) => {
    const L = ELX().LIMITS;
    const read = e => ELX().valueOf(e, key);
    const f = window.ModelGroundNumberField(label, elvAgreed(items, read) ?? '', L[key][0], L[key][1], step, v => {
      if (v === null) {
        sayOnStrip(`${label.replace(/, IN$/, '')} runs from ${L[key][0]} to ${L[key][1]}.`);
        return elvAgreed(items, read) ?? '';
      }
      elvEdit(items, e => { e[key] = v; });
      return v;
    }, { fractions: key !== 'floors' });
    f.dataset.elevatorField = data;
    return f;
  };
  const elvTitle = text => { const d = document.createElement('div'); d.className = 'props-title'; d.textContent = text; return d; };
  const elvChips = (items, list, read, write, data) => {
    const row = document.createElement('div');
    row.className = 'chip-row';
    row.dataset.elevatorChips = data;
    const now = elvAgreed(items, read);
    list.forEach(([value, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sel-chip';
      b.textContent = label;
      b.dataset.elevatorChip = String(value);
      b.setAttribute('aria-pressed', String(now === value));
      b.addEventListener('click', () => write(value));
      row.append(b);
    });
    return row;
  };
  const elvPanel = items => {
    const elevs = items.filter(isElev);
    if (!elevs.length) return null;
    const box = document.createElement('div');
    box.dataset.elevatorPanel = '';
    box.append(elvTitle('THE SHAFT, INSIDE'));
    box.append(elvField('INSIDE WIDTH, IN', elevs, 'insideWIn', 0.5, 'width'));
    box.append(elvField('INSIDE DEPTH, IN', elevs, 'insideDIn', 0.5, 'depth'));
    box.append(elvField('WALL THICKNESS, IN', elevs, 'wallIn', 0.25, 'wall'));
    box.append(elvTitle('THE DOOR'));
    box.append(elvChips(elevs, [['front', 'FRONT'], ['back', 'BACK'], ['left', 'LEFT'], ['right', 'RIGHT']],
      e => ELX().valueOf(e, 'doorSide'), v => elvEdit(elevs, e => { e.doorSide = v; }, `ELEVATOR door on the ${v.toUpperCase()}.`), 'door side'));
    box.append(elvField('DOOR WIDTH, IN', elevs, 'doorWIn', 0.5, 'door'));
    box.append(elvTitle('FLOORS'));
    box.append(elvField('FLOORS SERVED', elevs, 'floors', 1, 'floors'));
    // TURN: a quarter about its middle.
    const turnRow = document.createElement('div');
    turnRow.className = 'chip-row';
    const turn = document.createElement('button');
    turn.type = 'button';
    turn.className = 'sel-chip';
    turn.textContent = 'TURN 90°';
    turn.dataset.elevatorTurn = '';
    turn.addEventListener('click', () => elvEdit(elevs, e => { e.turn = ((Number(e.turn) || 0) + 1) % 4; }, 'ELEVATOR turned a quarter.'));
    turnRow.append(turn);
    box.append(turnRow);
    box.append(elvTitle('THE PIT, UNDER THE LOWEST FLOOR'));
    box.append(elvField('PIT DROP, IN', elevs, 'pitIn', 0.5, 'pit'));
    box.append(elvField('PAD FOOTING DEPTH, IN', elevs, 'padIn', 0.5, 'pad'));
    box.append(elvField('PIT WALL, IN', elevs, 'pitWallIn', 0.5, 'pit wall'));
    box.append(elvField('PAD PAST THE PIT WALL, IN', elevs, 'padLipIn', 0.5, 'pad lip'));
    if (elevs.length === 1) {
      const e = elevs[0];
      const floors = ELX().floorsOf(e, drawing.levels);
      const names = floors.map(id => (drawing.levels || []).find(l => Number(l.id) === id)?.name || `LEVEL ${id}`);
      const help = document.createElement('div');
      help.className = 'sel-help';
      help.dataset.elevatorSays = '';
      const t = ELX().valueOf(e, 'wallIn') * 2;
      help.textContent = `${ELX().describe(e).toUpperCase()}. OUTSIDE ${elvFt(ELX().valueOf(e, 'insideWIn') + t)} x ${elvFt(ELX().valueOf(e, 'insideDIn') + t)}. `
        + `SERVES ${names.join(', ')}. DRAG IT TO MOVE IT; THE ARROWS NUDGE IT.`;
      box.append(help);
    }
    return { title: elevs.length > 1 ? `${elevs.length} ELEVATORS` : 'ELEVATOR', node: box };
  };

  window.ModelElevators = Object.freeze({
    all: elvAll, list: elvList, isElev, place: elvPlace, paint: elvPaintAll, at: elvAt, panel: elvPanel,
    grab: elvGrab, dragTo: elvDragTo, dragEnd: elvDragEnd, footprintOf: elvFootprintOf, viewOk: elvViewOk,
    snapNodes: elvSnapNodes, corners: elvCorners, outline: elvOutline,
  });
  if (typeof paint === 'function') paint();
})();
