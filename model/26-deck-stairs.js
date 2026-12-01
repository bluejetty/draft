// MODEL.html's page script, part 26: DECK STAIR, the BUILD command.
//
// jb, 30 Nov 2026: "i'm going to need a 'special' set of stairs for the
// exterior that i can put on the edge of the deck, can we make it default
// 42" wide and on the 'ground' place a 4x4 conc pad that sits 1" above grade
// that the edge of the stair stringers can rest and the owner can step onto
// the concrete slab at bottom. the steps should be 6" min to 7.5" max rise.
// run same as int stairs. make the material default the deck wood colour" --
// "just straight one for now" -- "length will depend on height from top of
// deck to grade level (top of placed conc pad)".
//
// deck-stairs.js holds what a deck stair is and every number; this part is
// the tool, the plan, the dsPanel and the drag.
//
// PLACED with one click on a deck's edge, on the storey's FLOOR LAYOUT (or
// its walls plan, where the deck's outline shows): the stair locks to the
// nearest edge, its middle at the click, and runs straight out from the deck,
// square to the edge, down to its pad. An edge against the house is refused.
// Picked, a press on it drags it along the edge -- or round onto another edge
// of the deck. OBJ / PROP sets the width, the risers (+ / -, AUTO), OPEN or
// CLOSED risers, the pad and the ground at the pad.
//
// THE GROUND AT THE PAD is the GROUND's own height there (model/24: its
// HEIGHT, or the slope between its ELEVATION POINTS), kept on the record as
// `gradeIn` so the elevations, sections and 3D -- which have no ground of
// their own to ask -- build the same stair. It follows the ground and the
// stair's own length as they change, until the drafter types a height.
//
// Loaded after part 24 and sharing the page's scope: drawing, selection,
// onActiveLevel, activeLevelId, toS, ctx, canvas, skin, undoStack, markDirty,
// paint, setSelection, setTool, sayOnStrip, showSelectionProps, renderObjProp,
// cutEnv, newDrawingItemId, toolListeners, activeTool, cursorWorld,
// modelEpoch, boneyardActive, RESTING_TOOL, selectInk.

(() => {
  const DSX = () => window.DraftDeckStairs;
  const GX = () => window.DraftGeometry2D;
  const FMTX = () => window.DraftFormatters;
  const SITE_LEVEL_ID = 8;
  const PLACE_REACH_PX = 40;

  // ── WHERE DECK STAIRS LIVE ──────────────────────────────────────────────
  const dsAll = () => (drawing && Array.isArray(drawing.deckStairs) ? drawing.deckStairs : []);
  const isDeckStair = item => dsAll().includes(item);
  const offBoard = () => !drawing || (typeof boneyardActive !== 'undefined' && boneyardActive);
  const dsViewOk = () => {
    if (offBoard()) return false;
    const v = onActiveLevel().viewId;
    return v === 'plan' || v === 'floor';
  };
  const onSiteDS = () => !offBoard() && Number(activeLevelId()) === SITE_LEVEL_ID;
  // The ones this plan shows and picks: its own storey's.
  const dsList = () => {
    if (!dsViewOk()) return [];
    const id = Number(onActiveLevel().levelId);
    return dsAll().filter(s => Number(s.levelId) === id && s.start && s.dir);
  };

  // ── THE DECKS ───────────────────────────────────────────────────────────
  const dsFlat = pts => (GX()?.flattenLoop ? GX().flattenLoop(pts) : pts);
  const dsDecksOn = levelId => {
    const own = (drawing?.floors || []).filter(f => f && Number(f.levelId) === Number(levelId)
      && (f.view || 'floor') === 'floor' && Array.isArray(f.points) && f.points.length >= 3);
    return own.length && GX()?.deckFloors ? GX().deckFloors(own, drawing?.walls || []) : [];
  };
  const deckOf = stair => (drawing?.floors || []).find(f => f && stair.deckId != null && String(f.id) === String(stair.deckId)) || null;
  const dsLevelWalls = levelId => (drawing?.walls || []).filter(w => w && w.start && w.end
    && Number(w.levelId) === Number(levelId) && (w.view || 'plan') === 'plan');
  const dsDistSeg = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
  };
  // AN EDGE THE HOUSE CLOSES: its middle within 9" of a wall of the storey.
  const dsEdgeOnHouse = (levelId, a, b) => {
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    return dsLevelWalls(levelId).some(w => dsDistSeg(mid, w.start, w.end) <= 0.75);
  };

  // ── HEIGHTS ─────────────────────────────────────────────────────────────
  // The elevations' own level stack (cut-view.js sectionLevelStack), worked
  // out once per dsEdit of the drawing.
  let stackCache = { epoch: -1, stack: null };
  const levelStack = () => {
    const epoch = typeof modelEpoch !== 'undefined' ? modelEpoch : 0;
    if (stackCache.epoch === epoch && stackCache.stack) return stackCache.stack;
    let stack = null;
    try { stack = window.DraftCutView.sectionLevelStack(cutEnv()); } catch (e) { stack = null; }
    stackCache = { epoch, stack };
    return stack;
  };
  const heightsOf = stair => {
    const stack = levelStack();
    const level = stack?.floors?.find(l => Number(l.id) === Number(stair.levelId));
    if (!level) return null;
    const grade = Number.isFinite(stack.foundation?.grade) ? stack.foundation.grade : 0;
    return { deckTopFt: level.floorTop - GX().deckSpec(deckOf(stair)).dropFt, houseGradeFt: grade };
  };
  const layoutOf = stair => {
    const h = heightsOf(stair);
    return h ? DSX().layout(stair, h) : null;
  };

  // THE GROUND UNDER THE PAD, from the GROUND (model/24), laid out again
  // until the pad stops moving (its place depends on the stair's length,
  // which depends on the ground there). Hand-typed grades stay.
  const groundInAt = p => {
    const GM = window.ModelGround;
    if (GM && typeof GM.heightAt === 'function') {
      const v = GM.heightAt(p);
      if (Number.isFinite(v)) return v;
    }
    return 0;
  };
  const settleGrade = stair => {
    if (stair.gradeHand === true) return false;
    const before = stair.gradeIn;
    for (let i = 0; i < 5; i += 1) {
      const lay = layoutOf(stair);
      if (!lay) break;
      const pad = DSX().padSpan(stair, lay);
      const mid = DSX().frame(stair).at((pad.u0 + pad.u1) / 2, 0);
      const g = Math.round(groundInAt(mid) * 16) / 16;
      if (stair.gradeIn === g) break;
      stair.gradeIn = g;
    }
    return stair.gradeIn !== before;
  };
  let settledEpoch = -1;
  const settleAll = () => {
    const epoch = typeof modelEpoch !== 'undefined' ? modelEpoch : 0;
    if (settledEpoch === epoch) return;
    settledEpoch = epoch;
    dsAll().forEach(settleGrade);
  };

  // ── PLACING ─────────────────────────────────────────────────────────────
  const dsPxPerFt = () => {
    const a = toS({ x: 0, y: 0, z: 0 }), b = toS({ x: 1, y: 0, z: 0 });
    return Math.hypot(b.x - a.x, b.y - a.y) || 1;
  };
  // The nearest open deck edge to a point on this level, and the stair's
  // top on it. `widthIn` the stair's width.
  const edgeNear = (levelId, at, widthIn, reachFt) => {
    let best = null;
    dsDecksOn(levelId).forEach(deck => {
      const pts = dsFlat(deck.points);
      const hit = DSX().onEdge(pts, at, widthIn / 12, reachFt);
      if (!hit || (best && hit.dist >= best.dist)) return;
      best = { ...hit, deck, house: dsEdgeOnHouse(levelId, hit.a, hit.b) };
    });
    return best;
  };
  const riserSays = lay => {
    if (!lay) return '';
    const dsInch = v => FMTX().formatInchesOnly(Math.round(v * 16) / 16);
    if (lay.warn === 'low') return `The deck is only ${dsInch(lay.riseIn)} above the pad: no step needed.`;
    const runs = lay.treads ? `, ${lay.treads} tread${lay.treads > 1 ? 's' : ''} of ${dsInch(DSX().treadRunIn())}` : '';
    const warn = lay.warn === 'short' ? ` (under ${dsInch(DSX().DEFAULTS.minRiserIn)} -- no count of risers fits this rise between ${dsInch(DSX().DEFAULTS.minRiserIn)} and ${dsInch(DSX().DEFAULTS.maxRiserIn)})` : '';
    return `${lay.risers} riser${lay.risers > 1 ? 's' : ''} of ${dsInch(lay.riserIn)}${warn}${runs}`;
  };
  const place = at => {
    if (!dsViewOk()) {
      sayOnStrip('DECK STAIR goes on a storey\'s FLOOR LAYOUT, on the edge of a deck.');
      return;
    }
    const levelId = Number(onActiveLevel().levelId);
    if (!dsDecksOn(levelId).length) {
      sayOnStrip('DECK STAIR: there is no deck on this storey. Draw one with FLOOR on its FLOOR LAYOUT (out past the walls) first.');
      return;
    }
    const widthIn = DSX().DEFAULTS.widthIn;
    const hit = edgeNear(levelId, at, widthIn, PLACE_REACH_PX / dsPxPerFt());
    if (!hit) { sayOnStrip('DECK STAIR: click ON the edge of the deck, where the stair should come down.'); return; }
    if (hit.house) { sayOnStrip('DECK STAIR: that edge of the deck is against the house. Click an open edge.'); return; }
    drawing.deckStairs = Array.isArray(drawing.deckStairs) ? drawing.deckStairs : [];
    const stair = { id: newDrawingItemId('deckstair'), levelId, deckId: hit.deck.id ?? null,
      start: { x: hit.start.x, z: hit.start.z }, dir: { x: hit.dir.x, z: hit.dir.z }, widthIn };
    settleGrade(stair);
    drawing.deckStairs.push(stair);
    undoStack.push({ kind: 'add-item', list: drawing.deckStairs, item: stair });
    markDirty();
    setTool(RESTING_TOOL);
    setSelection([{ type: 'deckstair', item: stair }]);
    const lay = layoutOf(stair);
    sayOnStrip(`DECK STAIR — 42" wide, ${riserSays(lay)}, down to a 4'-0" x 4'-0" concrete pad. Drag it along the edge; OBJ / PROP changes it.`);
    if (typeof showSelectionProps === 'function') showSelectionProps();
    paint();
  };
  // ARMED: said, and where it cannot go, SELECT again.
  toolListeners.push(next => {
    if (next !== 'deckstair') return;
    if (!dsViewOk()) {
      sayOnStrip('DECK STAIR goes on a storey\'s FLOOR LAYOUT, on the edge of a deck -- go to one first.');
      setTimeout(() => { if (activeTool === 'deckstair') setTool(RESTING_TOOL); }, 0);
      return;
    }
    sayOnStrip('DECK STAIR: click the edge of a deck where the stair comes down. It runs straight out, 42" wide, to a 4\'-0" x 4\'-0" concrete pad.');
  });

  // ── THE PLAN ────────────────────────────────────────────────────────────
  const dsInk = () => skin['draw-dsLine'] || '#222';
  const stairPicked = s => selection.some(en => en.item === s);
  const pathOf = (c, pts, close = true) => {
    c.beginPath();
    pts.map(toS).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    if (close) c.closePath();
  };
  const dsLine = (c, a, b) => {
    const p = toS(a), q = toS(b);
    c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke();
  };
  // `mode`: 'full' on the FLOOR LAYOUT, 'thin' on the walls plan and SITE,
  // 'ghost' for the one following the cursor.
  const dsPaintOne = (c, stair, lay, mode) => {
    const parts = DSX().planParts(stair, lay);
    const full = mode === 'full', ghost = mode === 'ghost';
    const colour = ghost ? (skin['draw-selected'] || '#d4500a') : dsInk();
    c.save();
    c.setLineDash(ghost ? [6, 4] : []);
    // THE PAD: concrete, light grey with a scatter of dots.
    pathOf(c, parts.pad);
    c.fillStyle = ghost ? 'rgba(212,80,10,0.08)' : 'rgba(150,150,150,0.22)';
    c.fill();
    c.strokeStyle = colour;
    c.lineWidth = full ? 1.25 : 1;
    c.stroke();
    if (!ghost) {
      const F = DSX().frame(stair), pad = DSX().padSpan(stair, lay);
      c.fillStyle = colour;
      for (let u = pad.u0 + 0.4; u < pad.u1 - 0.2; u += 0.55) {
        for (let v = -pad.half + 0.3; v < pad.half - 0.2; v += 0.55) {
          const p = toS(F.at(u + ((Math.round(v * 7) % 3) * 0.08), v + ((Math.round(u * 5) % 3) * 0.07)));
          c.fillRect(p.x - 0.6, p.y - 0.6, 1.2, 1.2);
        }
      }
    }
    // THE FLIGHT: its outline, a dsLine at every riser.
    if (parts.outline) {
      pathOf(c, parts.outline);
      c.fillStyle = ghost ? 'rgba(212,80,10,0.06)' : (skin['surface-page'] || '#ffffff');
      c.fill();
      c.strokeStyle = colour;
      c.lineWidth = full ? 1.5 : 1;
      c.stroke();
      c.lineWidth = full ? 1 : 0.75;
      parts.risers.forEach(([a, b]) => dsLine(c, a, b));
      if (full) {
        // The board joint on each tread, faint.
        c.lineWidth = 0.5;
        c.globalAlpha = 0.5;
        parts.joints.forEach(([a, b]) => dsLine(c, a, b));
        c.globalAlpha = 1;
      }
    }
    // DN, down the middle to the pad.
    if (full || ghost) {
      const a = toS(parts.arrow.from), b = toS(parts.arrow.to);
      c.setLineDash([]);
      c.strokeStyle = colour;
      c.lineWidth = 1;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      const ang = Math.atan2(b.y - a.y, b.x - a.x), hd = 7;
      c.beginPath();
      c.moveTo(b.x, b.y);
      c.lineTo(b.x - hd * Math.cos(ang - 0.4), b.y - hd * Math.sin(ang - 0.4));
      c.moveTo(b.x, b.y);
      c.lineTo(b.x - hd * Math.cos(ang + 0.4), b.y - hd * Math.sin(ang + 0.4));
      c.stroke();
      c.fillStyle = colour;
      c.font = '700 10px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const label = lay.warn === 'low' ? 'NO STEP' : `DN ${lay.risers}R`;
      const lx = a.x + (b.x - a.x) * 0.25, ly = a.y + (b.y - a.y) * 0.25;
      c.lineWidth = 3;
      c.strokeStyle = skin['surface-page'] || '#ffffff';
      c.strokeText(label, lx, ly);
      c.fillText(label, lx, ly);
    }
    // A RISER NO COUNT KEEPS IN 6" TO 7 1/2": said in red beside it.
    if (full && (lay.warn === 'short' || lay.warn === 'high')) {
      const p = toS(DSX().frame(stair).at(0.4, DSX().widthFt(stair) / 2 + 0.6));
      c.fillStyle = '#d0281e';
      c.font = '700 10px system-ui, sans-serif';
      c.textAlign = 'left';
      c.fillText(`RISER ${FMTX().formatInchesOnly(Math.round(lay.riserIn * 16) / 16)}`, p.x, p.y);
    }
    c.restore();
  };
  const paintStairPicked = (c, stair, lay) => {
    const parts = DSX().planParts(stair, lay);
    c.save();
    c.strokeStyle = typeof selectInk === 'function' ? selectInk() : (skin['draw-selected'] || '#d4500a');
    c.globalAlpha = 0.55;
    c.lineWidth = 5;
    c.lineJoin = 'round';
    pathOf(c, parts.footprint);
    c.stroke();
    c.restore();
    // ITS CENTRE TAB (jb, 1 Dec 2026: "a centered 'grab' piece for the ext.
    // stairs so i can position it easily"): a small filled square at the
    // middle of the stair's top, on the deck's edge. Pressed, it carries the
    // stair by that middle, which catches nodes as it goes.
    const t = toS(stair.start);
    c.save();
    c.fillStyle = typeof selectInk === 'function' ? selectInk() : (skin['draw-selected'] || '#d4500a');
    c.fillRect(t.x - 5, t.y - 5, 10, 10);
    c.strokeStyle = skin['surface-page'] || '#ffffff';
    c.lineWidth = 1;
    c.strokeRect(t.x - 5, t.y - 5, 10, 10);
    c.restore();
  };
  // THE ONE THE CURSOR WOULD PLACE.
  const ghostAt = at => {
    if (!at || !dsViewOk()) return null;
    const levelId = Number(onActiveLevel().levelId);
    const hit = edgeNear(levelId, at, DSX().DEFAULTS.widthIn, PLACE_REACH_PX / dsPxPerFt());
    if (!hit || hit.house) return null;
    const stair = { id: 'ghost', levelId, deckId: hit.deck.id ?? null, start: hit.start, dir: hit.dir, widthIn: DSX().DEFAULTS.widthIn };
    settleGrade(stair);
    return stair;
  };
  const paintAll = c => {
    if (!drawing) return;
    settleAll();
    const says = [];
    const mode = !dsViewOk() ? (onSiteDS() ? 'thin' : null) : (onActiveLevel().viewId === 'floor' ? 'full' : 'thin');
    const shown = mode === 'thin' && onSiteDS() ? dsAll() : dsList();
    if (mode) {
      shown.forEach(stair => {
        const lay = layoutOf(stair);
        if (!lay) return;
        dsPaintOne(c, stair, lay, mode);
        if (stairPicked(stair)) paintStairPicked(c, stair, lay);
        says.push({ id: stair.id, risers: lay.risers, riserIn: Number(lay.riserIn.toFixed(4)), treads: lay.treads,
          runFt: Number(lay.runFt.toFixed(4)), riseIn: Number(lay.riseIn.toFixed(4)), gradeIn: stair.gradeIn ?? null, warn: lay.warn });
      });
    }
    if (activeTool === 'deckstair' && typeof cursorWorld !== 'undefined' && cursorWorld) {
      const g = ghostAt(cursorWorld);
      const lay = g && layoutOf(g);
      if (lay) dsPaintOne(c, g, lay, 'ghost');
    }
    if (canvas && canvas.setAttribute) canvas.setAttribute('data-deck-stairs', JSON.stringify(says));
  };

  // ── PICKING ─────────────────────────────────────────────────────────────
  const dsInRing = (pts, p) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  const footprintOf = stair => {
    const lay = layoutOf(stair);
    return lay ? DSX().planParts(stair, lay).footprint : null;
  };
  const deckStairAt = p => dsList().slice().reverse().find(stair => {
    const ring = footprintOf(stair);
    return ring && dsInRing(ring, p);
  }) || null;

  // ── DRAGGED ALONG THE DECK ──────────────────────────────────────────────
  // A press on a picked deck stair takes it; it slides along the deck's
  // edges, onto whichever open edge is nearest the hand.
  //
  // HELD BY A POINT OF ITS OWN (jb, 1 Dec 2026: "make sure the snaps will
  // work"): a press on the centre tab, or within a node's reach of one of
  // the stair's own snap points (its top corners on the deck, the flight's
  // foot, the pad's corners), takes it by exactly that point; the held
  // point then catches any node as it is carried -- a deck corner or the
  // middle of a deck edge, a wall end, a dimension's midpoint.
  const CENTRE_TAB_PX_DS = 10;
  const snapPointsOf = stair => {
    const lay = layoutOf(stair);
    if (!lay) return [];
    const F = DSX().frame(stair), h = DSX().widthFt(stair) / 2, B0 = DSX().BACKER_IN / 12;
    const parts = DSX().planParts(stair, lay);
    const pad = DSX().padSpan(stair, lay);
    const out = [{ x: stair.start.x, z: stair.start.z, centre: true }, F.at(-B0, -h), F.at(-B0, h)];
    if (lay.treads) out.push(F.at(parts.endFt, -h), F.at(parts.endFt, h));
    out.push(F.at(pad.u0, -pad.half), F.at(pad.u0, pad.half), F.at(pad.u1, -pad.half), F.at(pad.u1, pad.half),
      F.at((pad.u0 + pad.u1) / 2, 0));
    return out;
  };
  // Every deck stair's points on this storey, as nodes for every tool
  // (model/07 nodeEnds) -- but not the one in hand, which would catch
  // itself.
  const snapNodes = () => {
    if (!dsViewOk()) return [];
    const held = typeof moveDrag !== 'undefined' && moveDrag && moveDrag.kind === 'deckstair' ? moveDrag.stair : null;
    return dsList().filter(s => s !== held).flatMap(s => snapPointsOf(s).map(p => ({ x: p.x, z: p.z })));
  };
  // The decks' edge middles, a place to centre a stair.
  const deckEdgeMiddles = levelId => dsDecksOn(levelId).flatMap(deck => {
    const pts = dsFlat(deck.points);
    return pts.map((a, i) => {
      const b = pts[(i + 1) % pts.length];
      return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, a, b };
    }).filter(m => Math.hypot(m.b.x - m.a.x, m.b.z - m.a.z) > 0.25 && !dsEdgeOnHouse(levelId, m.a, m.b));
  });
  const dsGrab = p => {
    const stair = deckStairAt(p) || (selection.find(en => en.type === 'deckstair'
      && Math.hypot(p.x - en.item.start.x, p.z - en.item.start.z) <= CENTRE_TAB_PX_DS / dsPxPerFt())?.item ?? null);
    if (!stair || !stairPicked(stair)) return null;
    const tabFt = CENTRE_TAB_PX_DS / dsPxPerFt();
    const centre = Math.hypot(p.x - stair.start.x, p.z - stair.start.z) <= tabFt;
    let held = centre ? stair.start : null;
    if (!held && typeof snapLive === 'function' && snapLive() && typeof reachFt === 'function') {
      const r = reachFt('node');
      held = snapPointsOf(stair).map(q => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) }))
        .filter(o => o.d <= r).sort((a, b) => a.d - b.d)[0]?.q || null;
    }
    const at = held || p;
    return { stair, centre, before: JSON.parse(JSON.stringify(stair)), off: { x: at.x - stair.start.x, z: at.z - stair.start.z } };
  };
  // Where the held point goes: the node under the hand, SNAP lit.
  const heldCatch = (stair, p) => {
    if (typeof snapLive !== 'function' || !snapLive()) return null;
    const node = typeof snapNodeAt === 'function' ? snapNodeAt(p) : null;
    if (node) return node;
    const r = typeof reachFt === 'function' ? reachFt('node') : 2 / 12;
    return deckEdgeMiddles(Number(stair.levelId)).map(m => ({ m, d: Math.hypot(m.x - p.x, m.z - p.z) }))
      .filter(o => o.d <= r).sort((a, b) => a.d - b.d)[0]?.m || null;
  };
  // A MOVE PRESS anywhere on the sheet (model/09, jb 1 Dec 2026: "i don't
  // think i can move these stairs back and forth"): MOVE carried no points
  // of the stair's and said "Moved." over a stair that stood still. It takes
  // the stair as the SELECT press does -- by its centre or one of its own
  // points when the press is on one -- else by the press's travel.
  const moveGrab = (stair, p) => {
    const held = dsGrab(p);
    if (held && held.stair === stair) return held;
    return { stair, centre: false, before: JSON.parse(JSON.stringify(stair)), off: { x: p.x - stair.start.x, z: p.z - stair.start.z } };
  };
  // THE ARROWS slide it the same way, an inch or a foot along its edge.
  const nudge = (stair, dx, dz) => {
    const md = { stair, before: JSON.parse(JSON.stringify(stair)), off: { x: 0, z: 0 }, plain: true };
    dragTo(md, { x: stair.start.x + dx, z: stair.start.z + dz });
    const moved = JSON.stringify(stair) !== JSON.stringify(md.before);
    dragEnd(md);
    return moved;
  };
  const dragTo = (md, p) => {
    const stair = md.stair;
    const node = md.plain ? null : heldCatch(stair, p);
    md.caught = node ? { x: node.x, z: node.z } : null;
    // The orange ring on what caught it (model/10 paintSnapNode).
    md.lit = node ? { pt: { x: node.x, y: 0, z: node.z }, node: true } : null;
    const at = node || p;
    const want = { x: at.x - md.off.x, z: at.z - md.off.z };
    const hit = edgeNear(Number(stair.levelId), want, DSX().widthFt(stair) * 12, Infinity);
    if (!hit || hit.house) return;
    stair.start = { x: hit.start.x, z: hit.start.z };
    stair.dir = { x: hit.dir.x, z: hit.dir.z };
    stair.deckId = hit.deck.id ?? null;
    settleGrade(stair);
  };
  const dragEnd = md => {
    const stair = md.stair;
    if (JSON.stringify(stair) === JSON.stringify(md.before)) return;
    undoStack.push({ kind: 'props', edits: [{ item: stair, before: md.before }] });
    markDirty();
    sayOnStrip(`DECK STAIR moved along the deck: ${riserSays(layoutOf(stair))}.`);
    dsRefresh();
  };

  // ── EDITS ───────────────────────────────────────────────────────────────
  const dsRefresh = () => {
    if (typeof showSelectionProps === 'function') showSelectionProps();
    if (typeof renderObjProp === 'function') renderObjProp();
  };
  const dsEdit = (items, change, said) => {
    const edits = items.map(item => ({ item, before: JSON.parse(JSON.stringify(item)) }));
    items.forEach(change);
    items.forEach(settleGrade);
    undoStack.push({ kind: 'props', edits });
    markDirty();
    if (said) sayOnStrip(said);
    dsRefresh();
    paint();
  };
  // A WIDTH CHANGE KEEPS THE STAIR ON ITS EDGE: slid back in from the end
  // of the edge if it now runs past it.
  const reseat = stair => {
    const deck = deckOf(stair);
    if (!deck) return;
    const hit = DSX().onEdge(dsFlat(deck.points), stair.start, DSX().widthFt(stair), 0.25);
    if (hit) stair.start = { x: hit.start.x, z: hit.start.z };
  };

  // ── THE PANEL ───────────────────────────────────────────────────────────
  const dsRow = (label, ...kids) => {
    const r = document.createElement('div');
    r.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    r.append(name, ...kids);
    return r;
  };
  const dsChip = (text, data, pressed, onClick, title) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sel-dsChip';
    b.textContent = text;
    Object.entries(data).forEach(([k, v]) => { b.dataset[k] = v; });
    if (pressed != null) b.setAttribute('aria-pressed', String(!!pressed));
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };
  const dsChips = (...kids) => { const d = document.createElement('div'); d.className = 'chip-dsRow'; d.append(...kids); return d; };
  const dsHelp = (text, data) => {
    const d = document.createElement('div');
    d.className = 'sel-dsHelp';
    if (data) d.dataset[data] = '';
    d.textContent = text;
    return d;
  };
  const dsAgreed = (items, f) => { const v = f(items[0]); return items.every(i => f(i) === v) ? v : null; };
  const dsInch = v => FMTX().formatInchesOnly(Math.round(v * 16) / 16);
  const dsFeetInches = v => (FMTX().formatArchitecturalInches ? FMTX().formatArchitecturalInches(Math.round(v * 16) / 16) : dsInch(v));
  const dsField = (label, items, read, lo, hi, step, write, data, opts = {}) => {
    const now = dsAgreed(items, read);
    const f = window.ModelGroundNumberField(label, now ?? '', lo, hi, step, v => {
      if (v === null) {
        sayOnStrip(`${label.replace(/, (IN|FT)$/, '')} runs from ${lo} to ${hi}.`);
        return dsAgreed(items, read) ?? '';
      }
      dsEdit(items, s => write(s, v));
      return v;
    }, opts);
    f.dataset.deckStairField = data;
    return f;
  };
  const dsPanel = items => {
    const stairs = items.filter(isDeckStair);
    if (!stairs.length) return null;
    const box = document.createElement('div');
    box.dataset.deckStairPanel = '';
    const D = DSX().DEFAULTS, L = DSX().LIMITS;
    box.append(dsField('WIDTH, IN', stairs, s => DSX().widthFt(s) * 12, L.widthIn[0], L.widthIn[1], 0.5,
      (s, v) => { if (v === D.widthIn) delete s.widthIn; else s.widthIn = v; reseat(s); }, 'width', { fractions: true }));
    // RISERS: the count, + / -, inside 6" to 7 1/2"; AUTO the fewest.
    const lays = stairs.map(layoutOf);
    if (stairs.length === 1 && lays[0]) {
      const s = stairs[0], lay = lays[0];
      const set = n => dsEdit([s], st => { if (n === lay.range.fewest) delete st.riserCount; else st.riserCount = n; },
        `DECK STAIR: ${n} risers.`);
      box.append(dsRow('RISERS', dsChips(
        dsChip('-', { deckStairRisers: 'less' }, null, () => { if (lay.risers > lay.range.fewest) set(lay.risers - 1); else sayOnStrip(`Fewer than ${lay.risers} risers would be over ${dsInch(D.maxRiserIn)} each.`); },
          'One riser fewer (each taller, no more than 7 1/2")'),
        dsChip(`${lay.risers} @ ${dsInch(lay.riserIn)}`, { deckStairRiserCount: String(lay.risers) }, null, () => {}),
        dsChip('+', { deckStairRisers: 'more' }, null, () => { if (lay.risers < lay.range.most) set(lay.risers + 1); else sayOnStrip(`More than ${lay.risers} risers would be under ${dsInch(D.minRiserIn)} each.`); },
          'One riser more (each shorter, no less than 6")'),
        dsChip('AUTO', { deckStairRisers: 'auto' }, s.riserCount == null, () => { if (s.riserCount != null) set(lay.range.fewest); },
          'The fewest risers that keep each at or under 7 1/2"'),
      )));
    }
    const open = dsAgreed(stairs, s => (s.risers === 'closed' ? 'closed' : 'open'));
    box.append(dsRow('RISER BOARDS', dsChips(
      dsChip('OPEN', { deckStairRiserBoards: 'open' }, open === 'open', () => dsEdit(stairs, s => { delete s.risers; })),
      dsChip('CLOSED', { deckStairRiserBoards: 'closed' }, open === 'closed', () => dsEdit(stairs, s => { s.risers = 'closed'; })),
    )));
    box.append(dsField('PAD WIDTH, FT', stairs, s => DSX().padOf(s).setWidthFt, L.padWidthFt[0], L.padWidthFt[1], 0.25,
      (s, v) => { if (v === D.padWidthFt) delete s.padWidthFt; else s.padWidthFt = v; }, 'padWidth'));
    box.append(dsField('PAD LENGTH, FT', stairs, s => DSX().padOf(s).lengthFt, L.padLengthFt[0], L.padLengthFt[1], 0.25,
      (s, v) => { if (v === D.padLengthFt) delete s.padLengthFt; else s.padLengthFt = v; }, 'padLength'));
    box.append(dsField('PAD THICK, IN', stairs, s => DSX().padOf(s).thickFt * 12, L.padThickIn[0], L.padThickIn[1], 0.5,
      (s, v) => { if (v === D.padThickIn) delete s.padThickIn; else s.padThickIn = v; }, 'padThick', { fractions: true }));
    // THE GROUND AT THE PAD: the GROUND's, until typed.
    const hand = dsAgreed(stairs, s => s.gradeHand === true);
    box.append(dsField('GROUND AT PAD, IN', stairs, s => DSX().gradeInOf(s), L.gradeIn[0], L.gradeIn[1], 0.0625,
      (s, v) => { s.gradeIn = v; s.gradeHand = true; }, 'grade', { fractions: true }));
    box.append(dsChips(dsChip('FROM GROUND', { deckStairGradeAuto: '' }, hand === false,
      () => dsEdit(stairs, s => { delete s.gradeHand; }, 'DECK STAIR: the pad follows the GROUND again.'),
      'Take the ground height at the pad from the GROUND (its HEIGHT and ELEVATION POINTS)')));
    if (stairs.length === 1 && lays[0]) {
      const lay = lays[0], pad = DSX().padSpan(stairs[0], lay);
      box.append(dsHelp(`DECK TOP ${dsFeetInches(lay.riseIn)} ABOVE THE PAD (PAD 1" ABOVE GRADE). `
        + `${lay.treads} TREAD${lay.treads === 1 ? '' : 'S'} OF ${dsInch(DSX().treadRunIn())} + 1" NOSING, `
        + `RUN ${dsFeetInches(lay.runFt * 12)}. PAD ${dsFeetInches(pad.widthFt * 12)} x ${dsFeetInches(pad.lengthFt * 12)}.`, 'deckStairSays'));
      if (lay.warn === 'short') box.append(dsHelp(`NO COUNT OF RISERS KEEPS THIS RISE BETWEEN ${dsInch(D.minRiserIn)} AND ${dsInch(D.maxRiserIn)}: `
        + `EACH IS ${dsInch(lay.riserIn)}. RAISE OR LOWER THE PAD (GROUND AT PAD) TO FIX IT.`, 'deckStairWarn'));
      if (lay.warn === 'low') box.append(dsHelp(`THE DECK IS ONLY ${dsInch(lay.riseIn)} ABOVE THE PAD: NO STEP.`, 'deckStairWarn'));
    }
    if (stairs.length === 1) {
      box.append(dsChips(dsChip('RAIL BOTH SIDES', { deckStairRailSides: '' }, null, () => railSides(stairs[0]),
        'A wood guard down each side of the stair, 3\'-0" over the nosings (one UNDO)')));
    }
    return { title: stairs.length > 1 ? `${stairs.length} DECK STAIRS` : 'DECK STAIR', node: box };
  };

  // ── RAILINGS (model/25) ────────────────────────────────────────────────
  // The stairs' nosing lines on a level, heights from its own floor (0), so
  // a railing drawn down a stair's side slopes 3'-0" over its nosings.
  const nosingLinesOn = levelId => dsAll().filter(s => s && s.start && s.dir && Number(s.levelId) === Number(levelId))
    .map(s => {
      const h = heightsOf(s);
      const lay = h ? DSX().layout(s, h) : null;
      const line = lay ? DSX().nosingLine(s, lay) : null;
      const stack = levelStack();
      const level = stack?.floors?.find(l => Number(l.id) === Number(s.levelId));
      return line && level ? { ...line, headFt: line.headFt - level.floorTop } : null;
    }).filter(Boolean);
  // The stretches of a deck edge a to b (0..1 along it) the stairs take: no
  // guard is wanted across a stair's top.
  const gapsOn = (levelId, a, b) => dsAll().filter(s => s && s.start && s.dir && Number(s.levelId) === Number(levelId))
    .map(s => DSX().spanOn(s, a, b)).filter(Boolean);
  // RAIL BOTH SIDES: a WOOD GUARD down each side of the stair, the deck edge
  // to the last nosing, sloping over them; one UNDO for both.
  const railSides = stair => {
    const lay = layoutOf(stair);
    if (!lay || !(lay.treads > 0)) { sayOnStrip('This deck stair has no treads to rail.'); return []; }
    const F = DSX().frame(stair), half = DSX().widthFt(stair) / 2;
    drawing.railings = Array.isArray(drawing.railings) ? drawing.railings : [];
    const levelId = Number(stair.levelId);
    const made = [-half, half].map(v => {
      const a = F.at(-DSX().BACKER_IN / 12, v), b = F.at(lay.runFt, v);
      return { id: newDrawingItemId('railing'), levelId, view: 'floor',
        start: { x: a.x, z: a.z }, end: { x: b.x, z: b.z }, kind: 'guard', style: 'wood' };
    });
    made.forEach(r => drawing.railings.push(r));
    undoStack.push({ kind: 'batch', steps: made.map(item => ({ kind: 'add-item', list: drawing.railings, item })) });
    markDirty();
    sayOnStrip('DECK STAIR: a wood guard down each side. UNDO takes both off.');
    dsRefresh();
    paint();
    return made;
  };

  window.ModelDeckStairs = Object.freeze({
    all: dsAll, list: dsList, isDeckStair, place, paint: paintAll, at: deckStairAt, panel: dsPanel, grab: dsGrab, moveGrab, nudge, dragTo, dragEnd,
    layoutOf, settleGrade, decksOn: dsDecksOn, viewOk: dsViewOk, footprintOf, nosingLinesOn, gapsOn, railSides,
    snapNodes, snapPointsOf,
  });
  if (typeof paint === 'function') paint();
})();
