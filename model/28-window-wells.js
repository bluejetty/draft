// MODEL.html's page script, part 28: WINDOW WELL, the BUILD command.
//
// jb, 2 Dec 2026: "i will need to place 'WINDOW WELLS' on the Basement plan
// and Foundation plan, and sections if they cut through. can we make it
// outside deck material make a 1.5" x 1.5" box that is open at the
// house/window side against the house and other 2 dimensions make them
// 3ftx3ft ... allow user to adjust the side". His answers, asked: 1 1/2"
// walls on three sides, "about 2" above grade"; "the top of the gravel fill
// layer at the bottom is 4" to the bottom of the window"; "yes add snaps
// please but allow user to adjust location and sizings"; elevations and 3D
// too. And "can we draw that pipe around the outside of the footing too":
// the footing drain tile, dashed round the footing on the FOUNDATION plan.
//
// window-wells.js holds what a well is and every number; cut-view.js
// windowWellBuilds lays each out against its window and footing; this part
// is the tool, the plan, the panel and the drag.
//
// PLACED with one click by a foundation wall, on level 1's BASEMENT or
// FOUNDATION plan: the well goes on the wall's OUTSIDE face, its middle at
// the click -- or at a window's middle, when the click is over a window
// (the snap). Picked, a press on it slides it along the wall (onto another
// wall too), catching window middles as it goes. OBJ / PROP sets its width,
// how far out, its top over the ground, the fill and the pipe.
//
// Loaded after part 27 and sharing the page's scope.

(() => {
  const WWX = () => window.DraftWindowWells;
  const WW_FMTX = () => window.DraftFormatters;
  const WW_PLACE_REACH_PX = 60;
  const WW_CENTRE_TAB_PX = 10;

  // ── WHERE WINDOW WELLS LIVE ─────────────────────────────────────────────
  const wwAll = () => (drawing && Array.isArray(drawing.windowWells) ? drawing.windowWells : []);
  const isWell = item => wwAll().includes(item);
  const wwOffBoard = () => !drawing || (typeof boneyardActive !== 'undefined' && boneyardActive);
  // Level 1's BASEMENT (its walls plan) and FOUNDATION plans.
  const wwViewOk = () => {
    if (wwOffBoard()) return false;
    const on = onActiveLevel();
    return Number(on.levelId) === 1 && (on.viewId === 'plan' || on.viewId === 'foundation');
  };
  const wwList = () => (wwViewOk() ? wwAll().filter(w => w && w.wallId != null) : []);
  const fdnWalls = () => (drawing?.walls || []).filter(w => w && w.start && w.end && !w.endCapOf
    && Number(w.levelId) === 1 && (w.view || 'plan') === 'foundation');
  const wallOf = well => fdnWalls().find(w => String(w.id) === String(well.wallId)) || null;
  const fens = () => drawing?.fenestrations || [];

  // ── THE LAYOUT (cut-view.js windowWellBuilds) ───────────────────────────
  let wwStackCache = { epoch: -1, stack: null };
  const wwLevelStack = () => {
    const epoch = typeof modelEpoch !== 'undefined' ? modelEpoch : 0;
    if (wwStackCache.epoch === epoch && wwStackCache.stack) return wwStackCache.stack;
    let stack = null;
    try { stack = window.DraftCutView.sectionLevelStack(cutEnv()); } catch (e) { stack = null; }
    wwStackCache = { epoch, stack };
    return stack;
  };
  const buildsOf = list => {
    const stack = wwLevelStack();
    if (!stack || !list.length) return [];
    try {
      const env = cutEnv();
      return window.DraftCutView.windowWellBuilds({ ...env, windowWells: () => list }, stack);
    } catch (e) { return []; }
  };
  const buildOf = well => buildsOf([well])[0] || null;

  // THE GROUND AT THE WELL, from the GROUND (model/24), until typed.
  const wwSettleGrade = well => {
    if (well.gradeHand === true) return false;
    const wall = wallOf(well);
    const F = wall ? WWX().frame(well, wall) : null;
    if (!F) return false;
    const A = WWX().valueOf(well, 'outIn') / 12;
    const GM = window.ModelGround;
    const v = GM && typeof GM.heightAt === 'function' ? GM.heightAt(F.at(A / 2, 0)) : 0;
    const g = Number.isFinite(v) ? Math.round(v * 16) / 16 : 0;
    const before = well.gradeIn;
    if (g === 0) delete well.gradeIn; else well.gradeIn = g;
    return well.gradeIn !== before;
  };
  let wwSettledEpoch = -1;
  const wwSettleAll = () => {
    const epoch = typeof modelEpoch !== 'undefined' ? modelEpoch : 0;
    if (wwSettledEpoch === epoch) return;
    wwSettledEpoch = epoch;
    wwAll().forEach(wwSettleGrade);
  };

  // ── PLACING ─────────────────────────────────────────────────────────────
  const pxPerFt = () => {
    const a = toS({ x: 0, y: 0, z: 0 }), b = toS({ x: 1, y: 0, z: 0 });
    return Math.hypot(b.x - a.x, b.y - a.y) || 1;
  };
  const catchFt = () => (typeof reachFt === 'function' ? Math.max(reachFt('node'), 0.5) : 0.75);
  const wwHitAt = (at, opts = {}) => WWX().onWall(fdnWalls(), fens(), at, {
    reachFt: WW_PLACE_REACH_PX / pxPerFt(), catchFt: catchFt(), ...opts });
  const wwInch = v => WW_FMTX().formatInchesOnly(Math.round(v * 16) / 16);
  const wwFeetInches = v => (WW_FMTX().formatArchitecturalInches ? WW_FMTX().formatArchitecturalInches(Math.round(v * 16) / 16) : wwInch(v));
  const depthSays = b => {
    if (!b) return '';
    const lay = b.lay;
    const from = lay.hasWindow ? `rock fill 4" under the window` : 'no window over it: rock fill 3\'-0" under the ground';
    return `${wwFeetInches(lay.depthFt * 12)} deep (${from})`;
  };
  const wwPlace = at => {
    if (!wwViewOk()) {
      sayOnStrip('WINDOW WELL goes on the BASEMENT or FOUNDATION plan, outside a foundation wall.');
      return;
    }
    if (!fdnWalls().length) {
      sayOnStrip('WINDOW WELL: there is no foundation wall to stand it against.');
      return;
    }
    const hit = wwHitAt(at);
    if (!hit) { sayOnStrip('WINDOW WELL: click by the foundation wall, at the window it serves.'); return; }
    drawing.windowWells = Array.isArray(drawing.windowWells) ? drawing.windowWells : [];
    const well = { id: newDrawingItemId('windowwell'), levelId: 1, wallId: hit.wall.id,
      alongFt: Math.round(hit.alongFt * 192) / 192, side: hit.side };
    wwSettleGrade(well);
    drawing.windowWells.push(well);
    undoStack.push({ kind: 'add-item', list: drawing.windowWells, item: well });
    markDirty();
    setTool(RESTING_TOOL);
    setSelection([{ type: 'windowwell', item: well }]);
    const b = buildOf(well);
    sayOnStrip(`WINDOW WELL — 3'-0" x 3'-0", ${depthSays(b)}${hit.window ? ', centred on the window' : ''}. Drag it along the wall; OBJ / PROP changes it.`);
    if (typeof showSelectionProps === 'function') showSelectionProps();
    paint();
  };
  toolListeners.push(next => {
    if (next !== 'windowwell') return;
    if (!wwViewOk()) {
      sayOnStrip('WINDOW WELL goes on the BASEMENT or FOUNDATION plan -- go to one first.');
      setTimeout(() => { if (activeTool === 'windowwell') setTool(RESTING_TOOL); }, 0);
      return;
    }
    sayOnStrip('WINDOW WELL: click outside a foundation wall at the window. It catches the window\'s middle; 3\'-0" x 3\'-0", 1 1/2" wood walls.');
  });

  // ── THE PLAN ────────────────────────────────────────────────────────────
  const wwPathOf = (c, pts) => {
    c.beginPath();
    pts.map(toS).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
  };
  // `mode`: 'full', or 'ghost' for the one following the cursor.
  const wwPaintOne = (c, b, mode) => {
    const parts = b.plan, ghost = mode === 'ghost';
    const ink = ghost ? (skin['draw-selected'] || '#d4500a') : (skin['draw-wall-edge'] || skin['ink-primary'] || '#222');
    c.save();
    c.setLineDash(ghost ? [6, 4] : []);
    // THE ROCK FILL: light grey, stippled.
    wwPathOf(c, parts.inside);
    c.fillStyle = ghost ? 'rgba(212,80,10,0.06)' : 'rgba(150,150,150,0.16)';
    c.fill();
    if (!ghost) {
      const F = parts.frame, lay = b.lay;
      c.fillStyle = ink;
      c.globalAlpha = 0.55;
      const h = lay.W / 2 - lay.T;
      for (let a = 0.2; a < lay.A - lay.T - 0.08; a += 0.3) {
        for (let v = -h + 0.12; v < h - 0.08; v += 0.3) {
          const jitter = ((Math.round(a * 13 + v * 7) % 3) + 3) % 3;
          const p = toS(F.at(a + jitter * 0.05, v + jitter * 0.04));
          c.beginPath(); c.arc(p.x, p.y, 0.9 + jitter * 0.3, 0, Math.PI * 2); c.fill();
        }
      }
      c.globalAlpha = 1;
    }
    // THE THREE WOOD WALLS, the deck's wood.
    parts.walls.forEach(ring => {
      wwPathOf(c, ring);
      c.fillStyle = ghost ? 'rgba(212,80,10,0.12)' : 'rgba(176,150,116,0.75)';
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = 1;
      c.stroke();
    });
    // THE DRAIN under the fill, hidden: dashed.
    if (!ghost && Number.isFinite(b.lay.tileFt)) {
      const p = toS(parts.pipe.c), r = parts.pipe.r * pxPerFt();
      c.setLineDash([3, 2]);
      c.strokeStyle = ink;
      c.lineWidth = 0.9;
      c.beginPath(); c.arc(p.x, p.y, Math.max(2, r), 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
    }
    // ITS NAME, if it fits.
    if (!ghost && pxPerFt() > 14) {
      const F = parts.frame, m = toS(F.at((b.lay.A - b.lay.T) * 0.62, 0));
      c.font = '700 9px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = 3;
      c.strokeStyle = skin['surface-page'] || '#ffffff';
      c.strokeText('W.W.', m.x, m.y);
      c.fillStyle = ink;
      c.fillText('W.W.', m.x, m.y);
    }
    c.restore();
  };
  const picked = w => selection.some(en => en.item === w);
  const wwPaintPicked = (c, b) => {
    c.save();
    c.strokeStyle = typeof selectInk === 'function' ? selectInk() : (skin['draw-selected'] || '#d4500a');
    c.globalAlpha = 0.55;
    c.lineWidth = 5;
    c.lineJoin = 'round';
    wwPathOf(c, b.plan.footprint);
    c.stroke();
    c.restore();
    // ITS CENTRE TAB, on the wall's face at its middle: pressed, it carries
    // the well by that point.
    const t = toS(b.plan.frame.o);
    c.save();
    c.fillStyle = typeof selectInk === 'function' ? selectInk() : (skin['draw-selected'] || '#d4500a');
    c.fillRect(t.x - 5, t.y - 5, 10, 10);
    c.strokeStyle = skin['surface-page'] || '#ffffff';
    c.lineWidth = 1;
    c.strokeRect(t.x - 5, t.y - 5, 10, 10);
    c.restore();
  };
  // THE FOOTING DRAIN TILE round the outside of the footing, on FOUNDATION
  // (jb: "can we draw that pipe around the outside of the footing too"),
  // with the footing's own outline (S-FOOTING).
  const paintDrainTile = c => {
    const FO = window.DraftFootingOutline;
    const std = typeof layerStandardOf === 'function' ? layerStandardOf('S-FOOTING') : null;
    const on = !wwOffBoard() && Number(activeLevelId()) === 1 && onActiveLevel().viewId === 'foundation'
      && FO && FO.drainTileLines && !(std && std.visible === false);
    const segs = on ? FO.drainTileLines({ walls: drawing?.walls || [], levelId: 1,
      levelAssemblies: drawing?.levelAssemblies }, WWX().DEFAULTS.tileIn / 24) : [];
    if (canvas && canvas.setAttribute) canvas.setAttribute('data-drain-tile', String(segs.length));
    if (!segs.length) return;
    const ink = skin['draw-wall-edge'] || skin['ink-primary'] || '#222';
    c.save();
    c.strokeStyle = ink;
    c.globalAlpha = 0.8;
    c.lineWidth = 1;
    c.setLineDash([12, 3, 2, 3]);
    let longest = null;
    segs.forEach(sg => {
      const a = toS(sg.start), b = toS(sg.end);
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (!longest || len > longest.len) longest = { a, b, len };
    });
    c.setLineDash([]);
    // ONE NAME, along the longest run.
    if (longest && longest.len > 160) {
      const ang = Math.atan2(longest.b.y - longest.a.y, longest.b.x - longest.a.x);
      const up = ang > Math.PI / 2 || ang < -Math.PI / 2 ? ang + Math.PI : ang;
      c.translate((longest.a.x + longest.b.x) / 2, (longest.a.y + longest.b.y) / 2);
      c.rotate(up);
      c.font = '600 9px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'bottom';
      c.globalAlpha = 1;
      const label = `${wwInch(WWX().DEFAULTS.tileIn)} PERF. DRAIN TILE`;
      c.lineWidth = 3;
      c.strokeStyle = skin['surface-page'] || '#ffffff';
      c.strokeText(label, 0, -3);
      c.fillStyle = ink;
      c.fillText(label, 0, -3);
    }
    c.restore();
  };
  const wwGhostAt = at => {
    if (!at || !wwViewOk()) return null;
    const hit = wwHitAt(at);
    if (!hit) return null;
    const well = { id: 'ghost', levelId: 1, wallId: hit.wall.id, alongFt: hit.alongFt, side: hit.side };
    wwSettleGrade(well);
    return buildOf(well);
  };
  const wwPaintAll = c => {
    if (!drawing) return;
    paintDrainTile(c);
    const says = [];
    if (wwViewOk()) {
      wwSettleAll();
      buildsOf(wwList()).forEach(b => {
        wwPaintOne(c, b, 'full');
        if (picked(b.well)) wwPaintPicked(c, b);
        const L = b.lay, r = v => Number(v.toFixed(4));
        says.push({ id: b.well.id, wallId: b.well.wallId, alongFt: r(Number(b.well.alongFt)), side: b.well.side,
          window: b.window ? b.window.id ?? null : null, topFt: r(L.topFt), fillTopFt: r(L.fillTopFt), bottomFt: r(L.bottomFt),
          windowFootFt: L.windowFootFt == null ? null : r(L.windowFootFt), depthIn: r(L.depthFt * 12),
          tileFt: L.tileFt == null ? null : r(L.tileFt), warn: L.warn,
          outline: b.plan.outline.map(p => ({ x: r(p.x), z: r(p.z) })) });
      });
    }
    if (activeTool === 'windowwell' && typeof cursorWorld !== 'undefined' && cursorWorld) {
      const g = wwGhostAt(cursorWorld);
      if (g) wwPaintOne(c, g, 'ghost');
    }
    if (canvas && canvas.setAttribute) canvas.setAttribute('data-window-wells', JSON.stringify(says));
  };

  // ── PICKING ─────────────────────────────────────────────────────────────
  const inRing = (pts, p) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  const wwFootprintOf = well => {
    const wall = wallOf(well);
    if (!wall) return null;
    const lay = WWX().layout(well, {});
    return WWX().planParts(well, wall, lay)?.footprint || null;
  };
  const wellAt = p => wwList().slice().reverse().find(w => {
    const ring = wwFootprintOf(w);
    return ring && inRing(ring, p);
  }) || null;

  // ── SNAPS ───────────────────────────────────────────────────────────────
  // Its corners out from the wall and its middle on the wall's face, nodes
  // for every tool (model/07 nodeEnds) -- not the one in hand.
  const wwSnapPointsOf = well => {
    const wall = wallOf(well);
    if (!wall) return [];
    const lay = WWX().layout(well, {});
    const F = WWX().frame(well, wall);
    if (!F) return [];
    const h = lay.W / 2;
    return [{ ...F.o, centre: true }, F.at(0, -h), F.at(0, h), F.at(lay.A, -h), F.at(lay.A, h)].map(p => ({ x: p.x, z: p.z }));
  };
  const wwSnapNodes = () => {
    if (!wwViewOk()) return [];
    const held = typeof moveDrag !== 'undefined' && moveDrag && moveDrag.kind === 'windowwell' ? moveDrag.well : null;
    return wwList().filter(w => w !== held).flatMap(wwSnapPointsOf);
  };

  // ── DRAGGED ALONG THE WALL ──────────────────────────────────────────────
  // A press on a picked well takes it by where it was pressed (or by its
  // centre tab); it slides along the foundation walls, onto whichever is
  // nearest the hand, its middle catching a window's middle (jb: "add snaps
  // please") or any node, SNAP lit.
  const grab = p => {
    const tabFt = WW_CENTRE_TAB_PX / pxPerFt();
    const byTab = selection.find(en => en.type === 'windowwell' && isWell(en.item) && (() => {
      const wall = wallOf(en.item), F = wall && WWX().frame(en.item, wall);
      return F && Math.hypot(p.x - F.o.x, p.z - F.o.z) <= tabFt;
    })())?.item || null;
    const well = byTab || wellAt(p);
    if (!well || !picked(well)) return null;
    const wall = wallOf(well), F = WWX().frame(well, wall);
    const at = byTab ? F.o : p;
    return { well, centre: !!byTab, before: JSON.parse(JSON.stringify(well)), off: { x: at.x - F.o.x, z: at.z - F.o.z } };
  };
  const wwMoveGrab = (well, p) => {
    const held = grab(p);
    if (held && held.well === well) return held;
    const wall = wallOf(well), F = wall && WWX().frame(well, wall);
    return { well, centre: false, before: JSON.parse(JSON.stringify(well)), off: F ? { x: p.x - F.o.x, z: p.z - F.o.z } : { x: 0, z: 0 } };
  };
  const wwDragTo = (md, p) => {
    const well = md.well;
    const live = !md.plain && typeof snapLive === 'function' && snapLive();
    const node = live && typeof snapNodeAt === 'function' ? snapNodeAt(p) : null;
    const at = node ? { x: node.x - md.off.x, z: node.z - md.off.z } : { x: p.x - md.off.x, z: p.z - md.off.z };
    const hit = WWX().onWall(fdnWalls(), fens(), at, { catchFt: live && !node ? catchFt() : 0 });
    md.lit = node ? { pt: { x: node.x, y: 0, z: node.z }, node: true }
      : hit && hit.window ? (() => {
        const F = WWX().frame({ ...well, wallId: hit.wall.id, alongFt: hit.alongFt, side: hit.side }, hit.wall);
        return F ? { pt: { x: F.o.x, y: 0, z: F.o.z }, node: true } : null;
      })() : null;
    if (!hit) return;
    well.wallId = hit.wall.id;
    well.alongFt = Math.round(hit.alongFt * 192) / 192;
    well.side = hit.side;
    wwSettleGrade(well);
  };
  const wwDragEnd = md => {
    const well = md.well;
    if (JSON.stringify(well) === JSON.stringify(md.before)) return;
    undoStack.push({ kind: 'props', edits: [{ item: well, before: md.before }] });
    markDirty();
    sayOnStrip(`WINDOW WELL moved: ${depthSays(buildOf(well))}.`);
    wwRefresh();
  };
  // THE ARROWS slide it an inch or a foot along its wall.
  const wwNudge = (well, dx, dz) => {
    const wall = wallOf(well);
    if (!wall) return false;
    const fr = WWX().wallFrame(wall);
    const before = JSON.parse(JSON.stringify(well));
    const along = Number(well.alongFt) + dx * fr.u.x + dz * fr.u.z;
    well.alongFt = Math.round(Math.max(0, Math.min(fr.len, along)) * 192) / 192;
    wwSettleGrade(well);
    const moved = JSON.stringify(well) !== JSON.stringify(before);
    if (moved) {
      undoStack.push({ kind: 'props', edits: [{ item: well, before }] });
      markDirty();
      wwRefresh();
    }
    return moved;
  };

  // ── EDITS ───────────────────────────────────────────────────────────────
  const wwRefresh = () => {
    if (typeof showSelectionProps === 'function') showSelectionProps();
    if (typeof renderObjProp === 'function') renderObjProp();
  };
  const wwEdit = (items, change, said) => {
    const edits = items.map(item => ({ item, before: JSON.parse(JSON.stringify(item)) }));
    items.forEach(change);
    items.forEach(wwSettleGrade);
    undoStack.push({ kind: 'props', edits });
    markDirty();
    if (said) sayOnStrip(said);
    wwRefresh();
    paint();
  };

  // ── THE PANEL ───────────────────────────────────────────────────────────
  const wwRow = (...kids) => { const d = document.createElement('div'); d.className = 'chip-row'; d.append(...kids); return d; };
  const wwChip = (text, data, pressed, onClick, title) => {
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
  const wwHelp = (text, data) => {
    const d = document.createElement('div');
    d.className = 'sel-help';
    if (data) d.dataset[data] = '';
    d.textContent = text;
    return d;
  };
  const wwAgreed = (items, f) => { const v = f(items[0]); return items.every(i => f(i) === v) ? v : null; };
  const field = (label, items, key, step, data) => {
    const D = WWX().DEFAULTS, L = WWX().LIMITS;
    const read = w => WWX().valueOf(w, key);
    const now = wwAgreed(items, read);
    const f = window.ModelGroundNumberField(label, now ?? '', L[key][0], L[key][1], step, v => {
      if (v === null) {
        sayOnStrip(`${label.replace(/, IN$/, '')} runs from ${L[key][0]}" to ${L[key][1]}".`);
        return wwAgreed(items, read) ?? '';
      }
      wwEdit(items, w => { if (v === D[key]) delete w[key]; else w[key] = v; });
      return v;
    }, { fractions: true });
    f.dataset.windowWellField = data;
    return f;
  };
  const wwPanel = items => {
    const wells = items.filter(isWell);
    if (!wells.length) return null;
    const box = document.createElement('div');
    box.dataset.windowWellPanel = '';
    box.append(field('WIDTH, IN', wells, 'widthIn', 0.5, 'width'));
    box.append(field('OUT FROM WALL, IN', wells, 'outIn', 0.5, 'out'));
    box.append(field('TOP ABOVE GRADE, IN', wells, 'aboveGradeIn', 0.25, 'aboveGrade'));
    box.append(field('FILL BELOW WINDOW, IN', wells, 'toWindowIn', 0.25, 'toWindow'));
    box.append(field('ROCK FILL, IN', wells, 'fillIn', 0.25, 'fill'));
    box.append(field('DRAIN PIPE, IN', wells, 'pipeIn', 0.5, 'pipe'));
    // THE GROUND AT THE WELL: the GROUND's, until typed.
    const L = WWX().LIMITS;
    const hand = wwAgreed(wells, w => w.gradeHand === true);
    const g = window.ModelGroundNumberField('GROUND AT WELL, IN', wwAgreed(wells, w => Number(w.gradeIn) || 0) ?? '',
      L.gradeIn[0], L.gradeIn[1], 0.0625, v => {
        if (v === null) return wwAgreed(wells, w => Number(w.gradeIn) || 0) ?? '';
        wwEdit(wells, w => { w.gradeIn = v; w.gradeHand = true; });
        return v;
      }, { fractions: true });
    g.dataset.windowWellField = 'grade';
    box.append(g);
    box.append(wwRow(wwChip('FROM GROUND', { windowWellGradeAuto: '' }, hand === false,
      () => wwEdit(wells, w => { delete w.gradeHand; }, 'WINDOW WELL: the ground follows the GROUND again.'),
      'Take the ground height at the well from the GROUND (its HEIGHT and ELEVATION POINTS)')));
    if (wells.length === 1) {
      const b = buildOf(wells[0]);
      if (b) {
        const L2 = b.lay;
        box.append(wwHelp(`1 1/2" WOOD WALLS ${wwFeetInches(L2.W * 12)} x ${wwFeetInches(L2.A * 12)}, ${wwFeetInches(L2.depthFt * 12)} DEEP: `
          + `TOP ${wwInch(WWX().valueOf(wells[0], 'aboveGradeIn'))} OVER GRADE, ${wwInch(WWX().valueOf(wells[0], 'fillIn'))} GRANULAR ROCK FILL `
          + (L2.hasWindow ? `TOPPED ${wwInch(WWX().valueOf(wells[0], 'toWindowIn'))} UNDER THE WINDOW. ` : `(NO WINDOW OVER IT: FILL 3'-0" UNDER GRADE). `)
          + (Number.isFinite(L2.tileFt) ? `${wwInch(WWX().valueOf(wells[0], 'pipeIn'))} DRAIN DOWN TO THE ${wwInch(WWX().DEFAULTS.tileIn)} FOOTING TILE.` : ''),
        'windowWellSays'));
        if (L2.warn === 'shallow') box.append(wwHelp('THE WINDOW SITS ABOVE THE WELL\'S TOP: NO WELL NEEDED HERE.', 'windowWellWarn'));
        if (L2.warn === 'above') box.append(wwHelp('THE WINDOW IS ABOVE THE GROUND HERE.', 'windowWellWarn'));
      }
    }
    return { title: wells.length > 1 ? `${wells.length} WINDOW WELLS` : 'WINDOW WELL', node: box };
  };

  window.ModelWindowWells = Object.freeze({
    all: wwAll, list: wwList, isWell, place: wwPlace, paint: wwPaintAll, at: wellAt, panel: wwPanel, grab, moveGrab: wwMoveGrab,
    nudge: wwNudge, dragTo: wwDragTo, dragEnd: wwDragEnd, footprintOf: wwFootprintOf, snapNodes: wwSnapNodes,
    snapPointsOf: wwSnapPointsOf, viewOk: wwViewOk, buildOf, settleGrade: wwSettleGrade,
  });
  if (typeof paint === 'function') paint();
})();
