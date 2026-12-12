// MODEL.html's page script, part 33: HAND ELECTRIC -- place, pick, move,
// delete and wire the electric items by hand.
//
// jb, 6 Dec 2026: "maybe have a 2nd hand drawn like the dims so the user can
// delete autoelectric stuff he doesn't like and then hand draw' the other
// ones in". Step 3 of the AUTO ELECTRIC PLAN.
//
// On a floor's ELECTRIC card, beside AUTO ELECTRIC:
//
//   + ELECTRIC  pick a symbol, then click: a wall symbol (outlet, switch,
//               wall light, jacks ...) lands on the wall face nearest the
//               click, on the side clicked; a ceiling one (lights, fans,
//               SD, SD/CO) where clicked. It keeps placing until Esc.
//   WIRE        click a switch, then the lights it works: a click on a
//               light wires it, a second click unwires it. A light already
//               on another switch is wired to both (a three-way pair).
//
// With the SELECT arrow a click picks an item (DELETE takes it off), and a
// press and drag moves it: a wall item slides along its wall or onto another,
// a ceiling item goes where it is dropped. An AUTO item moved, rewired or
// changed becomes the drafter's own (HAND), so REGENERATE leaves it be.
//
// Loaded after part 32 and sharing the page's scope.

(() => {
  const EH_ES = () => window.DraftElectricSymbols;
  const EH_AE = () => window.DraftAutoElectric;
  const EH_FG = () => window.DraftFixtureGeometry;
  const EH_REACH_PX = 14;
  const EH_LIGHT_KINDS = new Set(['light', 'pot', 'chandelier', 'vent-fan', 'fan-light', 'fan', 'wall-light', 'undercab', 'vanity']);
  const EH_SWITCH_KINDS = new Set(['switch', 'switch3']);
  // The symbols the + ELECTRIC list offers, jb's legend first.
  const EH_PLACE_KINDS = ['outlet', 'stove-outlet', 'switch', 'switch3', 'light', 'pot', 'wall-light', 'undercab',
    'vanity', 'vent-fan', 'fan-light', 'fan', 'smoke', 'co-smoke', 'tel', 'cable', 'lan', 'jack', 'floor-ac', 'ceiling-ac'];

  let ehPlacing = null;   // a kind, while + ELECTRIC is armed
  let ehWiring = null;    // { switchId } while WIRE is armed ({} before a switch is picked)

  const ehAll = () => (drawing && Array.isArray(drawing.electricDevices) ? drawing.electricDevices : []);
  const ehOnCard = () => !!drawing && !(typeof boneyardActive !== 'undefined' && boneyardActive)
    && (activeViewId() || 'plan') === 'e-power' && !(typeof activeCut === 'function' && activeCut());
  const ehHostOf = kind => (EH_ES()?.KINDS?.[kind]?.host) || 'ceiling';
  const ehPxPerFt = () => (typeof view !== 'undefined' && view && view.scale > 0 ? view.scale : 20);
  const ehLevelWallsNow = () => EH_AE()?.levelParts(drawing, activeLevelId()).walls || [];

  // THE DRAWN ITEMS UNDER A POINT, nearest first, as the drawing's own
  // records (a pick and a delete hold those).
  const ehShownRaw = () => {
    const E = window.ModelElectric;
    if (!E || typeof E.shown !== 'function') return [];
    const byId = new Map(ehAll().filter(Boolean).map(d => [String(d.id), d]));
    return E.shown().map(d => ({ d, raw: byId.get(String(d.id)), at: E.place(d) })).filter(x => x.raw && x.at);
  };
  const ehAt = p => {
    if (!drawing) return null;
    const viewId = activeViewId() || 'plan';
    if (viewId !== 'e-power') return null;
    const reach = Math.max(EH_REACH_PX / ehPxPerFt(), 0.35);
    let best = null;
    ehShownRaw().forEach(x => {
      // A wall symbol stands just inside the face it is on.
      const n = x.at.n;
      const c = n ? { x: x.at.pt.x + n.x * 0.25, z: x.at.pt.z + n.z * 0.25 } : x.at.pt;
      const dist = Math.hypot(p.x - c.x, p.z - c.z);
      const r = Math.max(reach, (EH_ES()?.reachFt?.(x.d.kind) || 0.5));
      if (dist <= r && (!best || dist < best.dist)) best = { raw: x.raw, dist };
    });
    return best ? best.raw : null;
  };
  const ehFootprintOf = raw => {
    const x = ehShownRaw().find(s => s.raw === raw);
    if (!x) return null;
    const r = 0.3, c = x.at.pt;
    return [{ x: c.x - r, z: c.z - r }, { x: c.x + r, z: c.z - r }, { x: c.x + r, z: c.z + r }, { x: c.x - r, z: c.z + r }];
  };
  const ehList = () => (ehOnCard() ? ehShownRaw().map(x => x.raw) : []);
  const ehPicked = raw => selection.some(en => en.type === 'electric' && en.item === raw);

  // WHERE A WALL ITEM GOES FOR A POINT: the nearest wall face of this floor,
  // short walls too (a fireplace box's side, a 2x4 return): anything 6" or
  // longer. AUTO keeps to walls 1'-6" and up.
  const EH_MIN_WALL_FT = 0.5;
  const ehWallSpot = p => {
    const reach = Math.max(1.5, 24 / ehPxPerFt());
    return EH_AE()?.nearestFace(ehLevelWallsNow(), [], p, reach, { minLen: EH_MIN_WALL_FT }) || null;
  };
  const ehNewId = () => {
    const taken = new Set(ehAll().map(d => String(d && d.id)));
    let n = ehAll().length + 1, id;
    do { id = `eh${n}`; n += 1; } while (taken.has(id));
    return id;
  };
  // AN AUTO ITEM THE DRAFTER TOUCHES IS HIS.
  const ehMakeHand = raw => { delete raw.auto; };

  // ── + ELECTRIC: placing ──────────────────────────────────────────────────
  const ehArm = kind => {
    ehWiring = null;
    ehPlacing = EH_PLACE_KINDS.includes(kind) ? kind : null;
    if (ehPlacing) {
      const label = EH_ES()?.KINDS?.[ehPlacing]?.label || ehPlacing.toUpperCase();
      sayOnStrip(ehHostOf(ehPlacing) === 'wall'
        ? `${label}: click by a wall, on the side it goes. Esc when done.`
        : `${label}: click where it goes on the ceiling. Esc when done.`);
    }
    refreshHandChips();
  };
  const ehPlaceAt = p => {
    const kind = ehPlacing;
    const levelId = Number(activeLevelId());
    let rec;
    if (ehHostOf(kind) === 'wall') {
      const spot = ehWallSpot(p);
      if (!spot) { sayOnStrip('Put it by a wall: click nearer one.'); return true; }
      rec = { id: ehNewId(), levelId, kind, wallId: spot.wall.id, offset: Math.round(spot.along * 192) / 192, side: spot.side };
    } else {
      rec = { id: ehNewId(), levelId, kind, at: { x: Math.round(p.x * 192) / 192, y: 0, z: Math.round(p.z * 192) / 192 } };
    }
    if (!Array.isArray(drawing.electricDevices)) drawing.electricDevices = [];
    drawing.electricDevices.push(rec);
    undoStack.push({ kind: 'node', undo: () => {
      drawing.electricDevices = ehAll().filter(d => d !== rec);
      setSelection(selection.filter(en => en.item !== rec));
    } });
    markDirty();
    paint();
    return true;
  };

  // ── WIRE: a switch, then its lights ──────────────────────────────────────
  const ehArmWire = () => {
    ehPlacing = null;
    ehWiring = ehWiring ? null : {};
    if (ehWiring) sayOnStrip('WIRE: click a switch, then each light it works (click again to unwire). Esc when done.');
    refreshHandChips();
    paint();
  };
  const ehWireAt = p => {
    const raw = ehAt(p);
    if (!raw) return true;
    if (EH_SWITCH_KINDS.has(raw.kind)) {
      ehWiring = { switchId: String(raw.id) };
      sayOnStrip('WIRE: now click the lights this switch works.');
      paint();
      return true;
    }
    if (!ehWiring.switchId) { sayOnStrip('WIRE: click a switch first.'); return true; }
    if (!EH_LIGHT_KINDS.has(raw.kind)) { sayOnStrip('WIRE: only lights and fans take a switch wire.'); return true; }
    const sw = ehWiring.switchId;
    const before = JSON.parse(JSON.stringify(raw));
    const others = Array.isArray(raw.switchIds) ? raw.switchIds.map(String) : [];
    if (String(raw.switchId || '') === sw) {
      // Unwired from this switch; a second switch it had takes its place.
      if (others.length) { raw.switchId = others[0]; others.shift(); } else delete raw.switchId;
    } else if (others.includes(sw)) {
      others.splice(others.indexOf(sw), 1);
    } else if (raw.switchId && ehAll().some(d => d && String(d.id) === String(raw.switchId))) {
      others.push(sw);
    } else {
      raw.switchId = sw;
    }
    if (others.length) raw.switchIds = others; else delete raw.switchIds;
    ehMakeHand(raw);
    undoStack.push({ kind: 'props', edits: [{ item: raw, before }] });
    markDirty();
    paint();
    return true;
  };

  // A press on the sheet while one of the two is armed. True: taken.
  const ehPlacePress = p => {
    if (!ehOnCard()) { if (ehPlacing || ehWiring) ehCancel(); return false; }
    if (ehPlacing) return ehPlaceAt(p);
    if (ehWiring) return ehWireAt(p);
    return false;
  };
  const ehCancel = () => {
    const had = !!(ehPlacing || ehWiring);
    ehPlacing = null;
    ehWiring = null;
    if (had) { refreshHandChips(); paint(); }
    return had;
  };

  // ── MOVED BY A PRESS AND DRAG (picked first, with SELECT) ─────────────────
  const ehGrab = p => {
    if (!ehOnCard()) return null;
    const raw = ehAt(p);
    if (!raw || !ehPicked(raw)) return null;
    return { item: raw, before: JSON.parse(JSON.stringify(raw)) };
  };
  const ehDragTo = (md, p) => {
    const raw = md.item;
    if (ehHostOf(raw.kind) === 'wall') {
      const spot = ehWallSpot(p);
      if (!spot) return;
      raw.wallId = spot.wall.id;
      raw.offset = Math.round(spot.along * 192) / 192;
      raw.side = spot.side;
    } else {
      raw.at = { x: Math.round(p.x * 192) / 192, y: 0, z: Math.round(p.z * 192) / 192 };
    }
  };
  const ehDragEnd = md => {
    const raw = md.item;
    const moved = ['wallId', 'offset', 'side', 'at'].some(k => JSON.stringify(raw[k]) !== JSON.stringify(md.before[k]));
    if (!moved) return;
    ehMakeHand(raw);
    undoStack.push({ kind: 'props', edits: [{ item: raw, before: md.before }] });
    markDirty();
    if (typeof showSelectionProps === 'function') showSelectionProps();
  };

  // ── PICKED: a ring round each, and the wires of a picked switch lit ──────
  const ehPaintPicked = () => {
    if (!ctx || !ehOnCard()) return;
    const marks = ehShownRaw();
    const ring = (x, color) => {
      const s = toS(x.at.pt);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(10, 0.5 * ehPxPerFt()), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };
    marks.filter(x => ehPicked(x.raw)).forEach(x => ring(x, '#1e6fd9'));
    if (ehWiring && ehWiring.switchId) {
      marks.filter(x => String(x.raw.id) === ehWiring.switchId).forEach(x => ring(x, '#1e9e4a'));
    }
  };

  // ── OBJ / PROP ───────────────────────────────────────────────────────────
  const ehChip = (text, data, onClick, title) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sel-chip';
    b.textContent = text;
    Object.entries(data).forEach(([k, v]) => { b.dataset[k] = v; });
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };
  const ehHelp = text => { const d = document.createElement('div'); d.className = 'sel-help'; d.textContent = text; return d; };
  const ehEdit = (items, change) => {
    const edits = items.map(item => ({ item, before: JSON.parse(JSON.stringify(item)) }));
    items.forEach(item => { change(item); ehMakeHand(item); });
    undoStack.push({ kind: 'props', edits });
    markDirty();
    showSelectionProps();
    paint();
  };
  const ehPanel = items => {
    const list = items.filter(item => ehAll().includes(item));
    if (!list.length) return null;
    const box = document.createElement('div');
    box.dataset.electricPanel = '';
    const kinds = [...new Set(list.map(d => d.kind))];
    const label = k => EH_ES()?.KINDS?.[k]?.label || String(k).toUpperCase();
    // THE SYMBOL, swapped for another of the same host (an outlet for a
    // 220V, a light for a recessed one).
    if (kinds.length === 1) {
      const host = ehHostOf(kinds[0]);
      const pick = document.createElement('select');
      pick.className = 'sel-chip';
      pick.dataset.electricKind = '';
      EH_PLACE_KINDS.filter(k => ehHostOf(k) === host).forEach(k => {
        const o = document.createElement('option');
        o.value = k; o.textContent = label(k);
        pick.append(o);
      });
      pick.value = kinds[0];
      pick.addEventListener('change', () => ehEdit(list, d => { d.kind = pick.value; }));
      box.append(pick);
    }
    const autos = list.filter(d => d.auto === true).length;
    box.append(ehHelp(autos === list.length ? 'AUTO: REGENERATE lays it again. Move or change it and it is yours.'
      : autos ? `${autos} AUTO, ${list.length - autos} HAND.` : 'HAND: placed or changed by you; REGENERATE leaves it.'));
    const walls = list.filter(d => d.wallId != null);
    if (walls.length) {
      box.append(ehChip('OTHER SIDE', { electricFlip: '' }, () => ehEdit(walls, d => { d.side = d.side === -1 ? 1 : -1; }),
        'Put it on the other face of its wall'));
    }
    const wired = list.filter(d => d.switchId || d.switchIds);
    if (wired.length) {
      box.append(ehChip('UNWIRE', { electricUnwire: '' }, () => ehEdit(wired, d => { delete d.switchId; delete d.switchIds; }),
        'Take the switch wire off it'));
    }
    return { title: list.length > 1 ? `${list.length} ELECTRIC` : label(list[0].kind), node: box };
  };

  // ── THE CHIPS, after AUTO / HAND ELECTRIC (part 32) ──────────────────────
  let chipBox = null;
  const ehChipsFor = box => {
    if (!box || box.querySelector('[data-electric-place]')) return;
    chipBox = box;
    const pick = document.createElement('select');
    pick.className = 'sel-chip';
    pick.id = 'electric-place';
    pick.dataset.electricPlace = '';
    pick.title = '+ ELECTRIC -- pick a symbol, then click on the plan to place it (Esc when done)';
    const first = document.createElement('option');
    first.value = ''; first.textContent = '+ ELECTRIC';
    pick.append(first);
    EH_PLACE_KINDS.forEach(k => {
      const o = document.createElement('option');
      o.value = k; o.textContent = EH_ES()?.KINDS?.[k]?.label || k.toUpperCase();
      pick.append(o);
    });
    pick.addEventListener('change', () => { ehArm(pick.value || null); pick.blur(); });
    const wire = ehChip('WIRE', { electricWire: '' }, ehArmWire,
      'WIRE -- click a switch, then the lights it works; click a light again to unwire it (Esc when done)');
    box.append(pick, wire);
  };
  const refreshHandChips = (box = chipBox) => {
    if (!box) return;
    const here = ehOnCard();
    const pick = box.querySelector('[data-electric-place]');
    const wire = box.querySelector('[data-electric-wire]');
    if (pick) { pick.hidden = !here; pick.value = ehPlacing || ''; }
    if (wire) { wire.hidden = !here; wire.setAttribute('aria-pressed', String(!!ehWiring)); }
  };

  window.ModelElectricHand = Object.freeze({
    PLACE_KINDS: EH_PLACE_KINDS, arm: ehArm, armWire: ehArmWire, cancel: ehCancel, placePress: ehPlacePress,
    at: ehAt, list: ehList, footprintOf: ehFootprintOf,
    grab: ehGrab, dragTo: ehDragTo, dragEnd: ehDragEnd, paintPicked: ehPaintPicked, panel: ehPanel,
    chipsFor: ehChipsFor, refreshChips: refreshHandChips,
    placing: () => ehPlacing, wiring: () => (ehWiring ? { ...ehWiring } : null),
  });
  if (typeof paint === 'function') paint();
})();
