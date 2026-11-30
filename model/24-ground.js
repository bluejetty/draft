// MODEL.html's page script, part 24: THE GROUND and THE PROPERTY LINE, on SITE.
//
// jb, 29 Nov 2026: "for the house i have a grass and dirt, but i never
// actually drew it... i should make an actual GROUND / GRASS object maybe
// like floor? i'd like it to fill in the site area and leave a hole for the
// house location" -- "then i can move it up and down as a block" -- and "we
// should designate a special SITE PLAN line so that its easy to determine".
//
// THE GROUND (ground.js holds the record and its rules). Every house has
// one: on SITE it is the light green inside the PROPERTY LINE, with the
// house left open. A press on the green picks it; its panel (PROPERTIES
// and OBJ / PROP) sets:
//   SHAPE      PROPERTY LINE (follows the lot) or OWN SHAPE (its corners
//              then drag, and its edges push and pull, as a floor's do)
//   HEIGHT, IN the whole ground up or down from the house's grade, - / +
//   DIRT, FT   how deep the dirt under the grass runs
// FENESTRATION (E) with the GROUND picked cuts a hole in it by hand (a pond,
// a patio), as it does in a floor. DELETE takes the ground off; the GROUND
// chip beside HOUSE FOOTPRINT shows it again. ROUGH 3D, WALK and its
// sections draw the grass and dirt from it.
//
// THE PROPERTY LINE is the outline that says it is the lot (`site: true`).
// The PROPERTY LINE chip on SITE (and SITE PLAN's DRAW IT MYSELF) draws one
// corner by corner with the SHAPE tool's corners; it takes the old lot's
// place. A shape or an outline already on SITE becomes the property line
// with the PROPERTY LINE chip on its panel, and back to a shape with it.
//
// ELEVATION POINTS (jb, 29 Nov 2026, part 2): + ELEVATION POINT on the
// ground's panel, then a click on a corner of the ground (it catches) or
// anywhere on the grass drops one, at the height the ground already has
// there, so nothing moves until its height is changed. It shows as a cross
// with its height beside it; a press on it picks it (HEIGHT, IN with - / +
// or typed, from the house's grade), a picked one drags, DELETE removes it.
// The grass is flat triangles between them, flat at the house (ground.js
// surface). The block HEIGHT carries every point with it.
//
// Loaded after part 23 and sharing the page's scope: drawing, selection,
// activeLevelId, SITE_LEVEL_ID, undoStack, markDirty, paint, setTool,
// setSelection, sayOnStrip, showSelectionProps, toS, ctx, canvas, skin.

(() => {
  const GR = () => window.DraftGround;
  const onSite = () => !!drawing && !boneyardActive && Number(activeLevelId()) === SITE_LEVEL_ID;

  // THE RECORD IN HAND. A drawing that never touched its ground has none on
  // the file, and the pick needs one object to hold: it is made empty (every
  // default) the first time it is asked for.
  const record = () => {
    if (!drawing.ground || typeof drawing.ground !== 'object') drawing.ground = {};
    return drawing.ground;
  };

  // THE HOUSE ON THE SITE: the bodies the site plan paints (layout-plan.js
  // sitePlanParts), asked with HOUSE FOOTPRINT lifted -- a hidden footprint
  // is still a house standing in the ground.
  const bodies = () => {
    const LP = window.DraftLayoutPlan;
    if (!LP || !drawing) return [];
    const flat = b => (window.DraftGeometry2D?.flattenLoop ? window.DraftGeometry2D.flattenLoop(b.points) : b.points);
    const own = LP.sitePlanParts({ ...drawing, siteFootprint: true }).bodies.map(flat);
    // AND EVERY HOUSE HOLOGRAM'S, where it stands (jb, 29 Nov 2026: a site
    // brought in as a hologram beside a house hologram): its hole too.
    const H = window.DraftHologram;
    const held = [];
    if (H && Array.isArray(drawing.holograms) && drawing.holograms.length) {
      try {
        H.drawn(drawing).filter(holo => !H.isSuite(holo)).forEach(holo => {
          const moved = H.placed(holo, H.parts(holo).existing);
          LP.sitePlanParts({ ...moved, holograms: [], siteFootprint: true }).bodies.forEach(b => held.push(flat(b)));
        });
      } catch (e) { /* a hologram that will not read cuts no hole */ }
    }
    return [...own, ...held].filter(r => Array.isArray(r) && r.length >= 3);
  };
  // ITS EDGE: own shape, the property line, or (no lot drawn) 15' round the
  // house as the 3D has it. Null with nothing to stand round.
  const ring = () => {
    if (!drawing || GR().isOff(drawing)) return null;
    const drawn = GR().ring(drawing);
    if (drawn && drawn.length >= 3) return drawn;
    const pts = bodies().flat();
    if (!pts.length) return null;
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
    return GR().marginRing({ minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) });
  };
  const holes = () => [...bodies(), ...GR().handHoles(drawing)];
  const shown = () => onSite() && !!ring();

  // ── PAINT ───────────────────────────────────────────────────────────────
  // Light green under everything on SITE, the house and the hand holes left
  // open. Painted on its own sheet and laid down, so holes that overlap one
  // another (a garage on the house) still read as one opening.
  const GRASS_FILL = 'rgba(112, 168, 84, 0.22)';
  const GRASS_EDGE = 'rgba(92, 140, 64, 0.75)';
  let sheet = null;
  const tracePath = (c, r) => {
    r.forEach((p, i) => { const s = toS(p); if (i) c.lineTo(s.x, s.y); else c.moveTo(s.x, s.y); });
    c.closePath();
  };
  const paintGround = target => {
    if (!shown()) return;
    const r = ring();
    const c = target || ctx;
    sheet = sheet || document.createElement('canvas');
    if (sheet.width !== canvas.width || sheet.height !== canvas.height) { sheet.width = canvas.width; sheet.height = canvas.height; }
    const s = sheet.getContext('2d');
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.clearRect(0, 0, sheet.width, sheet.height);
    s.setTransform(c.getTransform());
    s.fillStyle = GRASS_FILL;
    s.beginPath(); tracePath(s, r); s.fill();
    s.globalCompositeOperation = 'destination-out';
    s.fillStyle = '#000';
    holes().forEach(h => { s.beginPath(); tracePath(s, h); s.fill(); });
    s.globalCompositeOperation = 'source-over';
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(sheet, 0, 0);
    c.restore();
    // The hand holes' edges, thin, so a pond reads as a cut.
    c.save();
    c.strokeStyle = GRASS_EDGE;
    c.lineWidth = 1;
    GR().handHoles(drawing).forEach(h => { c.beginPath(); tracePath(c, h); c.stroke(); });
    c.restore();
    paintPoints(c);
  };

  // ── ELEVATION POINTS ────────────────────────────────────────────────────
  const POINT_PX = 6;
  const POINT_HIT_PX = 9;
  const CATCH_PX = 12;
  const livePoints = () => (drawing && drawing.ground && Array.isArray(drawing.ground.elevationPoints)
    ? drawing.ground.elevationPoints : []);
  const heightSaid = v => {
    const a = Math.abs(v);
    const FMT = window.DraftFormatters;
    const body = a >= 12 && FMT.formatArchitecturalInches ? FMT.formatArchitecturalInches(a) : FMT.formatInchesOnly(a);
    return (v > 0 ? '+' : v < 0 ? '\u2212' : '') + body;
  };
  const isPicked = p => selection.some(en => en.item === p);
  const paintPoints = c => {
    const pts = livePoints();
    if (!pts.length) return;
    c.save();
    c.font = '600 11px system-ui, sans-serif';
    c.textBaseline = 'middle';
    pts.forEach(p => {
      const s = toS(p);
      const bold = isPicked(p);
      const r = bold ? POINT_PX + 2 : POINT_PX;
      const ink = bold ? (skin['draw-selected'] || '#d4500a') : (skin['draw-note'] || '#2a5a1e');
      c.strokeStyle = ink;
      c.lineWidth = bold ? 2.5 : 1.5;
      c.beginPath();
      c.moveTo(s.x - r, s.y); c.lineTo(s.x + r, s.y);
      c.moveTo(s.x, s.y - r); c.lineTo(s.x, s.y + r);
      c.stroke();
      c.beginPath(); c.arc(s.x, s.y, r * 0.55, 0, Math.PI * 2); c.stroke();
      const text = heightSaid(Number(p.heightIn) || 0);
      c.lineWidth = 3;
      c.strokeStyle = skin['surface-page'] || '#ffffff';
      c.strokeText(text, s.x + r + 3, s.y - r);
      c.fillStyle = ink;
      c.fillText(text, s.x + r + 3, s.y - r);
    });
    c.restore();
  };
  // Both points through toS, so the reach is in screen pixels.
  const pxApart = (a, b) => { const sa = toS(a), sb = toS(b); return Math.hypot(sa.x - sb.x, sa.y - sb.y); };
  const pointAt = pt => {
    if (!shown()) return null;
    let best = null, bestD = POINT_HIT_PX;
    livePoints().forEach(p => { const d = pxApart(p, pt); if (d <= bestD) { best = p; bestD = d; } });
    return best;
  };
  const isPoint = item => livePoints().includes(item);
  // A CORNER CATCHES the point: the ground's edge, then the house's.
  const caught = pt => {
    const corners = [...(ring() || []), ...bodies().flat()];
    let best = null, bestD = CATCH_PX;
    corners.forEach(q => { const d = pxApart(q, pt); if (d <= bestD) { best = q; bestD = d; } });
    return best ? { x: best.x, z: best.z } : { x: pt.x, z: pt.z };
  };
  const surfaceHere = () => GR().surface(drawing, ring(), bodies());
  // THE GROUND'S HEIGHT AT A SPOT, inches from house grade, unrounded: a
  // DECK STAIR's pad stands on it (model/26). No ground: house grade.
  const heightAt = pt => {
    if (!drawing || GR().isOff(drawing)) return 0;
    const tin = surfaceHere();
    return tin ? tin.heightAt(pt.x, pt.z) : GR().heightIn(drawing);
  };
  const heightHere = pt => {
    const tin = surfaceHere();
    const v = tin ? tin.heightAt(pt.x, pt.z) : GR().heightIn(drawing);
    return Math.round(v * 16) / 16;
  };

  // PLACING: + ELEVATION POINT arms it; each click on the ground drops one
  // and picks it, and the next click drops the next. Esc, or another tool,
  // ends it.
  let placing = false;
  toolListeners.push(() => { placing = false; });
  const armPoint = () => {
    if (!drawing || !shown()) return;
    placing = true;
    sayOnStrip('ELEVATION POINT: click a corner of the ground or a spot on the grass. Each starts at the height the ground has there. Esc when done.');
    refreshPanels();
  };
  const cancelPlacing = () => { placing = false; };
  const placePress = pt => {
    if (!placing || !shown()) return false;
    const at = caught(pt);
    const onEdge = (ring() || []).some(q => Math.hypot(q.x - at.x, q.z - at.z) < 1e-6);
    if (!onEdge && !GR().inside(ring(), at)) {
      sayOnStrip('That is off the ground: click a corner of the ground or a spot on the grass (Esc when done).');
      return true;
    }
    const near = livePoints().find(p => Math.hypot(p.x - at.x, p.z - at.z) < GR().SAME_SPOT_FT);
    if (near) {
      setSelection([{ type: 'groundPoint', item: near }]);
      sayOnStrip('There is a point there already — it is picked.');
      paint();
      return true;
    }
    const g = record();
    const point = { id: newDrawingItemId('gpt'), x: at.x, z: at.z, heightIn: heightHere(at) };
    const listBefore = Array.isArray(g.elevationPoints) ? g.elevationPoints.slice() : null;
    g.elevationPoints = [...(listBefore || []), point];
    undoStack.push({ kind: 'node', undo: () => {
      if (listBefore) g.elevationPoints = listBefore; else delete g.elevationPoints;
      setSelection(selection.filter(en => en.item !== point));
    } });
    setSelection([{ type: 'groundPoint', item: point }]);
    markDirty();
    sayOnStrip(`ELEVATION POINT at ${heightSaid(point.heightIn)} — set its HEIGHT on the panel, or click the next one (Esc when done).`);
    paint();
    return true;
  };
  const setPointHeight = (pts, v) => {
    const max = GR().HEIGHT_MAX_IN;
    const inches = Math.max(-max, Math.min(max, Math.round(v * 16) / 16));
    const edits = pts.map(p => ({ item: p, before: { ...p } }));
    pts.forEach(p => { p.heightIn = inches; });
    undoStack.push({ kind: 'props', edits });
    markDirty();
    sayOnStrip(`ELEVATION POINT${pts.length > 1 ? 'S' : ''} at ${heightSaid(inches)} from the house's grade.`);
    refreshPanels();
    paint();
  };
  const removePoint = point => {
    const g = drawing && drawing.ground;
    if (!g || !Array.isArray(g.elevationPoints) || !g.elevationPoints.includes(point)) return false;
    const listBefore = g.elevationPoints.slice();
    g.elevationPoints = g.elevationPoints.filter(p => p !== point);
    if (!g.elevationPoints.length) delete g.elevationPoints;
    undoStack.push({ kind: 'node', undo: () => { g.elevationPoints = listBefore; } });
    markDirty();
    return true;
  };
  // THE DRAG of a picked point (model/16 moveDrag kind 'groundpt').
  const pointGrab = pt => {
    const p = pointAt(pt);
    if (!p || !isPicked(p)) return null;
    return { point: p, before: { ...p } };
  };
  const pointDragTo = (md, raw) => {
    const at = caught(raw);
    md.point.x = at.x;
    md.point.z = at.z;
  };
  const pointDragEnd = md => {
    const p = md.point;
    if (p.x === md.before.x && p.z === md.before.z) return;
    undoStack.push({ kind: 'props', edits: [{ item: p, before: md.before }] });
    markDirty();
    sayOnStrip('ELEVATION POINT moved; it keeps its height. UNDO puts it back.');
  };

  // ── PICK ────────────────────────────────────────────────────────────────
  // On the green: inside its edge, outside the house and the hand holes.
  const at = pt => {
    if (!shown()) return null;
    if (!GR().inside(ring(), pt)) return null;
    if (holes().some(h => GR().inside(h, pt))) return null;
    return record();
  };
  const isGround = item => !!drawing && item === drawing.ground;

  // THE PICKED GROUND'S OUTLINE, when it follows the lot (an own shape
  // shows a floor's handles instead, model/06).
  const paintPicked = () => {
    const r = ring();
    if (!r) return;
    ctx.save();
    ctx.lineWidth = 3;
    ctx.beginPath(); tracePath(ctx, r); ctx.stroke();
    ctx.restore();
  };

  // ── EDITS, each one UNDO ────────────────────────────────────────────────
  const edit = (change, said, also = []) => {
    const g = record();
    const before = { ...g };
    change(g);
    undoStack.push({ kind: 'props', edits: [{ item: g, before }, ...also] });
    markDirty();
    if (said) sayOnStrip(said);
    refreshPanels();
    paint();
  };
  // BOTH PANELS: PROPERTIES on the left, and OBJ / PROP when it is open.
  const refreshPanels = () => {
    showSelectionProps();
    if (typeof renderObjProp === 'function') renderObjProp();
  };
  const inchSaid = v => (v < 0 ? '-' : '') + window.DraftFormatters.formatInchesOnly(Math.abs(v));
  const setHeight = v => {
    const max = GR().HEIGHT_MAX_IN;
    const inches = Math.max(-max, Math.min(max, Math.round(v * 16) / 16));
    const by = inches - GR().heightIn(drawing);
    // THE POINTS RIDE WITH THE BLOCK, each one UNDO with it.
    const carried = livePoints().map(p => ({ item: p, before: { ...p } }));
    livePoints().forEach(p => { p.heightIn = Math.max(-max, Math.min(max, (Number(p.heightIn) || 0) + by)); });
    edit(g => { if (inches) g.heightIn = inches; else delete g.heightIn; },
      inches > 0 ? `GROUND raised ${inchSaid(inches)} above the house's grade.`
        : inches < 0 ? `GROUND lowered ${inchSaid(-inches)} below the house's grade.` : 'GROUND back at the house’s grade.', carried);
  };
  const setDirt = v => edit(g => { if (Math.abs(v - GR().DIRT_FT) > 1e-9) g.dirtFt = v; else delete g.dirtFt; },
    `Dirt under the grass ${window.DraftFormatters.formatArchitecturalInches ? window.DraftFormatters.formatArchitecturalInches(v * 12) : `${v}'`} deep.`);
  const setShape = which => {
    if (which === 'own') {
      if (GR().hasOwnShape(drawing)) return;
      const r = ring();
      if (!r) return;
      edit(g => { g.points = r.map(p => ({ x: p.x, z: p.z })); },
        'GROUND has its own shape now — drag its corners, or push and pull an edge. PROPERTY LINE puts it back on the lot.');
    } else {
      if (!GR().hasOwnShape(drawing)) return;
      edit(g => { delete g.points; }, GR().propertyLine(drawing)
        ? 'GROUND follows the PROPERTY LINE again.' : 'GROUND is 15’ round the house again — there is no PROPERTY LINE drawn.');
    }
  };
  // DELETE: the ground off, its record kept so the GROUND chip brings it
  // back exactly as it was.
  const remove = () => {
    if (!drawing) return false;
    const g = record();
    if (g.off === true) return false;
    const before = { ...g };
    g.off = true;
    undoStack.push({ kind: 'props', edits: [{ item: g, before }] });
    markDirty();
    sayOnStrip('GROUND is off — no grass or dirt in ROUGH 3D. The GROUND chip beside HOUSE FOOTPRINT puts it back.');
    return true;
  };
  const toggleOff = () => {
    const g = record();
    const before = { ...g };
    if (g.off === true) delete g.off; else g.off = true;
    undoStack.push({ kind: 'props', edits: [{ item: g, before }] });
    if (g.off === true) setSelection(selection.filter(en => en.type !== 'ground'));
    markDirty();
    refreshPanels();
    sayOnStrip(g.off === true ? 'GROUND is off — press GROUND again to put it back.' : 'GROUND is back on the site.');
    paint();
  };

  // ── THE PANEL ─────────────────────────────────────────────────────────
  const row = (label, ...kids) => {
    const r = document.createElement('div');
    r.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    r.append(name, ...kids);
    return r;
  };
  const chip = (text, data, pressed, onClick, title) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sel-chip';
    b.textContent = text;
    Object.entries(data).forEach(([k, v]) => { b.dataset[k] = v; });
    if (pressed != null) b.setAttribute('aria-pressed', String(!!pressed));
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };
  const help = (text, data) => {
    const d = document.createElement('div');
    d.className = 'sel-help';
    if (data) d.dataset[data] = '';
    d.textContent = text;
    return d;
  };
  // A HEIGHT IN INCHES, - / + round a typed box. `key` names its data
  // attributes: 'ground' gives data-ground-height and data-ground-step.
  const heightField = (now, set, key, what) => {
    const FMT = window.DraftFormatters;
    const shown = v => (v < 0 ? '-' : '') + FMT.formatInchesOnly(Math.abs(v)).replace(/"$/, '');
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.className = 'roof-field';
    input.dataset[`${key}Height`] = '';
    input.style.width = '6em';
    input.style.textAlign = 'center';
    input.value = shown(now);
    input.addEventListener('change', () => {
      const raw = String(input.value).trim();
      const neg = raw.startsWith('-') || raw.startsWith('\u2212');
      const parsed = FMT.parseInches(neg ? raw.slice(1) : raw);
      const max = GR().HEIGHT_MAX_IN;
      if (!parsed.ok || parsed.inches > max) {
        sayOnStrip(`HEIGHT runs from -${max}" to ${max}" (0 = the house's grade).`);
        input.value = shown(now);
        return;
      }
      set(neg ? -parsed.inches : parsed.inches);
    });
    const steps = document.createElement('div');
    steps.className = 'chip-row';
    const down = chip('\u2212', { [`${key}Step`]: 'down' }, null, () => set(now - 1), `Lower the ${what} 1"`);
    const up = chip('+', { [`${key}Step`]: 'up' }, null, () => set(now + 1), `Raise the ${what} 1"`);
    [down, up].forEach(b => { b.style.minWidth = '2.4em'; b.style.fontSize = '16px'; });
    steps.style.alignItems = 'center';
    steps.append(down, input, up);
    return steps;
  };
  const pointChip = () => chip('+ ELEVATION POINT', { groundPointTool: '' }, placing, () => {
    if (placing) { placing = false; refreshPanels(); sayOnStrip('Done placing ELEVATION POINTS.'); } else armPoint();
  }, 'Drop elevation points on the ground: a corner of it, or any spot on the grass');
  // AN ELEVATION POINT'S PANEL (one or several picked).
  const pointPanel = items => {
    const pts = items.filter(isPoint);
    if (!pts.length) return null;
    const box = document.createElement('div');
    box.dataset.groundPointPanel = '';
    box.append(row('HEIGHT, IN', heightField(Number(pts[0].heightIn) || 0, v => setPointHeight(pts, v), 'groundPoint',
      pts.length > 1 ? 'points' : 'point')));
    box.append(help('FROM THE HOUSE’S GRADE (0). THE GRASS TILTS BETWEEN THE POINTS AND IS FLAT AT THE HOUSE. DRAG A PICKED POINT TO MOVE IT; DELETE REMOVES IT.', 'groundPointHelp'));
    box.append(row('MORE', pointChip()));
    return { title: pts.length > 1 ? `${pts.length} ELEVATION POINTS` : 'ELEVATION POINT', node: box };
  };
  const panel = () => {
    const box = document.createElement('div');
    box.dataset.groundPanel = '';
    const FMT = window.DraftFormatters;
    const src = GR().source(drawing);
    // SHAPE
    const chips = document.createElement('div');
    chips.className = 'chip-row';
    chips.append(
      chip('PROPERTY LINE', { groundShape: 'lot' }, src !== 'own', () => setShape('lot'),
        'The ground fills the PROPERTY LINE and follows it when the lot changes'),
      chip('OWN SHAPE', { groundShape: 'own' }, src === 'own', () => setShape('own'),
        'The ground takes its own corners, starting from the lot -- drag them, or push and pull an edge'));
    box.append(row('SHAPE', chips));
    if (src === 'hologram') box.append(help(`FOLLOWS THE PROPERTY LINE OF THE HOLOGRAM ${String(GR().propertyLine(drawing)?.name || '').toUpperCase()} (REGISTRATION CHOOSES WHICH SITE SHOWS).`, 'groundHologramLot'));
    if (src === 'house') box.append(help('NO PROPERTY LINE DRAWN: THE GROUND IS 15’ ROUND THE HOUSE. DRAW ONE WITH THE PROPERTY LINE CHIP.', 'groundNoLot'));
    // HEIGHT, - / +
    box.append(row('HEIGHT, IN', heightField(GR().heightIn(drawing), v => setHeight(v), 'ground', 'whole ground')));
    box.append(help(livePoints().length
      ? '0 = THE HOUSE’S GRADE. + RAISES THE WHOLE GROUND, − LOWERS IT, ITS ELEVATION POINTS WITH IT. ROUGH 3D, WALK AND ITS SECTIONS FOLLOW; THE ELEVATIONS KEEP THEIR GRADE LINE FOR NOW.'
      : '0 = THE HOUSE’S GRADE. + RAISES THE WHOLE GROUND, − LOWERS IT. ROUGH 3D, WALK AND ITS SECTIONS FOLLOW; THE ELEVATIONS KEEP THEIR GRADE LINE FOR NOW.', 'groundHeightHelp'));
    // ELEVATION POINTS
    box.append(row('ELEVATION POINTS', pointChip()));
    const np = livePoints().length;
    box.append(help(np
      ? `${np} POINT${np > 1 ? 'S' : ''}: THE GRASS TILTS BETWEEN THEM, FLAT AT THE HOUSE. PICK ONE TO SET ITS HEIGHT OR DRAG IT.`
      : 'CLICK A CORNER OF THE GROUND OR A SPOT ON THE GRASS, THEN SET ITS HEIGHT: THE GRASS TILTS BETWEEN THE POINTS, FLAT AT THE HOUSE.', 'groundPointsHelp'));
    // DIRT
    box.append(window.ModelGroundNumberField
      ? window.ModelGroundNumberField('DIRT, FT', GR().dirtFt(drawing), GR().DIRT_MIN_FT, GR().DIRT_MAX_FT, 0.5, v => {
        if (v === null) {
          sayOnStrip(`The dirt runs from ${GR().DIRT_MIN_FT}' to ${GR().DIRT_MAX_FT}' deep.`);
          return GR().dirtFt(drawing);
        }
        setDirt(v);
        return GR().dirtFt(drawing);
      })
      : help(`DIRT ${GR().dirtFt(drawing)}'`));
    const n = GR().handHoles(drawing).length;
    box.append(help(`${n ? `${n} HOLE${n > 1 ? 'S' : ''} CUT BY HAND. ` : ''}CUT A HOLE (A POND, A PATIO): FENESTRATION (E) WITH THE GROUND PICKED. DELETE TAKES THE GROUND OFF; THE GROUND CHIP PUTS IT BACK.`, 'groundHolesHelp'));
    return box;
  };

  // ── THE PROPERTY LINE ─────────────────────────────────────────────────
  // DRAWN: the SHAPE tool's corners (T-square, magnet, typed lengths, arcs),
  // and the loop it closes is the lot, taking the old one's place.
  let drawingLot = false;
  toolListeners.push(() => { drawingLot = false; });
  const armPropertyLine = () => {
    if (!drawing) return;
    if (Number(activeLevelId()) !== SITE_LEVEL_ID && typeof goToLevel === 'function') goToLevel(SITE_LEVEL_ID);
    setTool('shape');
    drawingLot = true;
    sayOnStrip('PROPERTY LINE: click each corner of the lot, and close on the first corner.');
  };
  const takesShapeLoop = () => drawingLot && onSite();
  // ONE A SITE: the new lot stands where the old one stood in the list.
  const lotSize = pts => {
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
    return { widthFt: Math.max(...xs) - Math.min(...xs), depthFt: Math.max(...zs) - Math.min(...zs), tier: null };
  };
  const makeLot = (loop, replacing) => {
    drawing.outlines = drawing.outlines || [];
    const lotBefore = drawing.lot ? { ...drawing.lot } : undefined;
    const outlinesBefore = drawing.outlines.slice();
    const lot = { id: newDrawingItemId('outline'), masterId: null, levelId: SITE_LEVEL_ID, garage: false, site: true,
      detached: false, foundation: null, points: loop.map(p => ({ x: p.x, y: 0, z: p.z, ...(p.bulge ? { bulge: p.bulge } : {}) })),
      overriddenSrcIds: [] };
    const was = window.DraftLotSizes.siteOutlineOf(drawing.outlines);
    const others = drawing.outlines.filter(o => o !== was && o !== replacing);
    const at = was ? drawing.outlines.indexOf(was) : others.length;
    drawing.outlines.splice(0, drawing.outlines.length, ...others);
    drawing.outlines.splice(Math.min(at, drawing.outlines.length), 0, lot);
    drawing.lot = lotSize(window.DraftGeometry2D.flattenLoop(lot.points));
    return { lot, undo: () => {
      drawing.outlines.splice(0, drawing.outlines.length, ...outlinesBefore);
      if (lotBefore) drawing.lot = lotBefore; else delete drawing.lot;
    } };
  };
  const commitLot = loop => {
    const { lot, undo } = makeLot(loop, null);
    undoStack.push({ kind: 'node', undo: () => { undo(); setSelection([]); } });
    shapeCorners = [];
    drawingLot = false;
    setTool('select');
    setSelection([{ type: 'outline', item: lot }]);
    markDirty();
    sayOnStrip('PROPERTY LINE drawn — the GROUND fills it. Drag its corners to adjust; UNDO takes it back.');
    paint();
    return lot;
  };
  // A SHAPE ON SITE MADE THE PROPERTY LINE, and the property line back to
  // a shape: one UNDO each way.
  const shapeToLot = shape => {
    const shapesBefore = (drawing.shapes || []).slice();
    const { lot, undo } = makeLot(shape.points, null);
    drawing.shapes = (drawing.shapes || []).filter(s => s !== shape);
    undoStack.push({ kind: 'node', undo: () => { undo(); drawing.shapes = shapesBefore; setSelection([]); } });
    setSelection([{ type: 'outline', item: lot }]);
    markDirty();
    sayOnStrip('That shape is the PROPERTY LINE now — the GROUND fills it.');
    paint();
  };
  const outlineToLot = outline => {
    const { lot, undo } = makeLot(outline.points, outline);
    undoStack.push({ kind: 'node', undo: () => { undo(); setSelection([]); } });
    setSelection([{ type: 'outline', item: lot }]);
    markDirty();
    sayOnStrip('That outline is the PROPERTY LINE now — the GROUND fills it.');
    paint();
  };
  const lotToShape = lot => {
    drawing.shapes = drawing.shapes || [];
    const outlinesBefore = (drawing.outlines || []).slice();
    const shapesBefore = drawing.shapes.slice();
    const lotBefore = drawing.lot ? { ...drawing.lot } : undefined;
    const shape = { id: newDrawingItemId('shape'), points: lot.points.map(p => ({ x: p.x, y: 0, z: p.z, ...(p.bulge ? { bulge: p.bulge } : {}) })),
      levelId: SITE_LEVEL_ID, sourceLevelId: null, flooring: null, layer: 'SHAPE',
      ...(typeof shapeStyleDefaults === 'function' ? shapeStyleDefaults() : {}) };
    drawing.outlines = (drawing.outlines || []).filter(o => o !== lot);
    drawing.shapes.push(shape);
    delete drawing.lot;
    undoStack.push({ kind: 'node', undo: () => {
      drawing.outlines = outlinesBefore; drawing.shapes = shapesBefore;
      if (lotBefore) drawing.lot = lotBefore;
      setSelection([]);
    } });
    setSelection([{ type: 'shape', item: shape }]);
    markDirty();
    sayOnStrip('That is a plain SHAPE now, not the PROPERTY LINE. The GROUND has no lot to fill until one is drawn.');
    paint();
  };
  // THE CHIP ON A SITE SHAPE'S OR OUTLINE'S PANEL.
  const propertyLineRow = item => {
    const isLot = item && item.site === true;
    const r = document.createElement('div');
    r.dataset.propRow = 'property line';
    r.append(chip('PROPERTY LINE', { propertyLine: '' }, isLot, () => {
      if (isLot) lotToShape(item);
      else if (Array.isArray(drawing.shapes) && drawing.shapes.includes(item)) shapeToLot(item);
      else outlineToLot(item);
    }, isLot ? 'Press to make this a plain shape again' : 'Press to make this the lot: the PROPERTY LINE the GROUND fills (one per site)'));
    return r;
  };
  const outlinePanel = items => {
    if (items.length !== 1 || !onSite() || Number(items[0].levelId) !== SITE_LEVEL_ID) return null;
    const box = document.createElement('div');
    box.append(propertyLineRow(items[0]));
    box.append(help(items[0].site === true
      ? 'THE LOT. DRAG ITS CORNERS TO ADJUST; THE GROUND FOLLOWS IT.'
      : 'AN OUTLINE ON THE SITE. PROPERTY LINE MAKES IT THE LOT.'));
    return { title: items[0].site === true ? 'PROPERTY LINE' : 'OUTLINE', node: box };
  };

  // ── THE CHIPS ON SITE, beside HOUSE FOOTPRINT (model/03) ────────────────
  const chipsFor = box => {
    if (box.querySelector('[data-ground-chip]')) return;
    const g = chip('GROUND', { groundChip: '' }, null, toggleOff,
      'GROUND -- the grass and dirt that fill the PROPERTY LINE (press it to take it off or put it back)');
    const p = chip('PROPERTY LINE', { propertyLineTool: '' }, null, armPropertyLine,
      'PROPERTY LINE -- draw the lot corner by corner; it takes the old lot’s place');
    box.append(g, p);
  };
  const refreshChips = box => {
    const g = box.querySelector('[data-ground-chip]');
    const p = box.querySelector('[data-property-line-tool]');
    const here = onSite();
    const any = here && !!(ring() || GR().isOff(drawing));
    if (g) { g.hidden = !any; g.setAttribute('aria-pressed', String(!!drawing && !GR().isOff(drawing))); }
    if (p) p.hidden = !here;
    return here;
  };

  window.ModelGround = Object.freeze({
    paint: paintGround, paintPicked, at, isGround, ring, record, remove, toggleOff, panel,
    pointAt, isPoint, armPoint, cancelPlacing, placePress, setPointHeight, removePoint, pointGrab, pointDragTo, pointDragEnd,
    pointPanel, placing: () => placing,
    setHeight, setDirt, setShape, armPropertyLine, takesShapeLoop, commitLot, propertyLineRow, outlinePanel,
    chipsFor, refreshChips, shown, heightAt,
  });
  // The dock's chips were built before this part loaded.
  const dock = document.querySelector('[data-site-footprint]')?.parentElement;
  if (dock) chipsFor(dock);
  if (typeof paint === 'function') paint();
})();
