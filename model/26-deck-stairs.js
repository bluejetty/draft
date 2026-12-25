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
    const warn = lay.warn === 'short' ? ` (under the code's ${dsInch(DSX().DEFAULTS.codeMinRiserIn)} -- no count of risers fits this rise between ${dsInch(DSX().DEFAULTS.codeMinRiserIn)} and ${dsInch(DSX().DEFAULTS.maxRiserIn)})` : '';
    return `${lay.risers} riser${lay.risers > 1 ? 's' : ''} of ${dsInch(lay.riserIn)}${warn}${runs}`;
  };
  const place = at => {
    if (preset.armed && dsViewOk()) return placePreset(at);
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
    // THE PAD: the SHAPE's CONC hatch -- dots and small open triangles --
    // on no fill, the marks light grey (jb, 20 Dec 2026: "make the conc pad
    // for the deck stairs to have the conc hatch" -- "transparent with the
    // hatch marks light grey"). The outline keeps the stair's own ink.
    pathOf(c, parts.pad);
    if (ghost) {
      c.fillStyle = 'rgba(212,80,10,0.08)';
      c.fill();
    }
    c.strokeStyle = colour;
    c.lineWidth = full ? 1.25 : 1;
    c.stroke();
    // PAD HATCH / PAD HATCH COLOUR on OBJ / PROP change it; NONE leaves
    // the outline alone.
    const R2 = window.DraftRender2D;
    const padHatch = stair.padHatch || DSX().DEFAULTS.padHatch;
    if (!ghost && padHatch !== 'none' && R2 && typeof R2.shapeHatchFill2D === 'function') {
      c.save();
      pathOf(c, parts.pad);
      R2.shapeHatchFill2D(c, toS, parts.pad.map(toS), padHatch, stair.padHatchColor || DSX().DEFAULTS.padHatchColor,
        stair.padHatchScale);
      c.restore();
      pathOf(c, parts.pad);
      c.setLineDash([]);
      c.strokeStyle = colour;
      c.lineWidth = full ? 1.25 : 1;
      c.stroke();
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
  // THE DECKS ON SITE (jb, 20 Dec 2026: "can we show the deck lines in a
  // similar way as the outdoor stairs are shown on the site plan", then
  // "can you just make the inner deck area transparent like the stairs
  // are"). Every deck in the file, any storey: its outline only, in an ink
  // that reads on DAY and NIGHT, the grass showing through. Painted from
  // model/03 under the roof footprint, so an eave over the deck hides its
  // edge the way a roof plan would; the stair paints later, over it.
  const dsSiteDecks = () => {
    const levels = [...new Set((drawing?.floors || []).filter(f => f && f.levelId != null)
      .map(f => Number(f.levelId)))].filter(id => id !== SITE_LEVEL_ID);
    return levels.flatMap(id => dsDecksOn(id));
  };
  const paintSiteDecks = c => {
    if (!drawing || !onSiteDS()) return;
    const decks = dsSiteDecks();
    // The wall-edge ink: near black on DAY as the stair's is, light on NIGHT
    // where the stair's fixed dark ink would vanish on the dark page.
    const ink = skin['draw-wall-edge'] || dsInk();
    decks.forEach(deck => {
      const pts = dsFlat(deck.points);
      if (!Array.isArray(pts) || pts.length < 3) return;
      c.save();
      c.setLineDash([]);
      pathOf(c, pts);
      c.strokeStyle = ink;
      c.lineWidth = 1;
      c.stroke();
      c.restore();
    });
    try { document.getElementById('plan')?.setAttribute('data-site-decks', String(decks.length)); } catch (e) {}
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
    if (preset.armed) paintPresetGhost(c);
    else if (activeTool === 'deckstair' && typeof cursorWorld !== 'undefined' && cursorWorld) {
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
    // PAD HATCH + PAD HATCH COLOUR (jb, 20 Dec 2026: "i can also adjust
    // that hatch myself"): the SHAPE hatches, CONC in light grey unless
    // picked. Picking the default takes the key off the record.
    const R2 = window.DraftRender2D;
    if (R2?.shapeHatches) {
      const hatchNow = dsAgreed(stairs, s => s.padHatch || D.padHatch);
      box.append(dsRow('PAD HATCH', dsChips(
        ...[{ id: 'none', label: 'NONE' }, ...R2.shapeHatches()].map(h => dsChip(h.label, { deckStairPadHatch: h.id }, hatchNow === h.id,
          () => dsEdit(stairs, s => { if (h.id === D.padHatch) delete s.padHatch; else s.padHatch = h.id; })))),
      ));
      const colourNow = dsAgreed(stairs, s => s.padHatchColor || D.padHatchColor);
      const pick = document.createElement('input');
      pick.type = 'color';
      pick.dataset.deckStairPadHatchColor = '';
      pick.value = colourNow || D.padHatchColor;
      pick.title = 'Pad hatch colour';
      let preview = null;
      pick.addEventListener('input', () => {
        if (!preview) preview = stairs.map(s => [s, s.padHatchColor ?? null]);
        stairs.forEach(s => { s.padHatchColor = pick.value.toLowerCase(); });
        paint();
      });
      pick.addEventListener('change', () => {
        if (preview) { preview.forEach(([s, was]) => { if (was == null) delete s.padHatchColor; else s.padHatchColor = was; }); preview = null; }
        const v = pick.value.toLowerCase();
        dsEdit(stairs, s => { if (v === D.padHatchColor) delete s.padHatchColor; else s.padHatchColor = v; });
      });
      box.append(dsRow('PAD HATCH COLOUR', dsChips(pick,
        dsChip('LIGHT GREY', { deckStairPadHatchColorReset: '' }, colourNow === D.padHatchColor,
          () => dsEdit(stairs, s => { delete s.padHatchColor; }), 'The pad\'s light grey hatch marks'))));
      // PAD HATCH SCALE (jb, 20 Dec 2026: "lock the hatch scale (and allow
      // that scale to be changed in the OBJ PROP)"): the CONC / GRASS marks'
      // size on the drawing, 1 the plain size.
      box.append(dsField('PAD HATCH SCALE', stairs, s => R2.shapeHatchScaleOf(s.padHatchScale), 0.1, 20, 0.1,
        (s, v) => { if (v === 1) delete s.padHatchScale; else s.padHatchScale = v; }, 'padHatchScale'));
    }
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
      if (lay.warn === 'short') box.append(dsHelp(`NO COUNT OF RISERS KEEPS THIS RISE BETWEEN ${dsInch(D.codeMinRiserIn)} AND ${dsInch(D.maxRiserIn)}: `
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
  // The two guards, not yet in the drawing (DECK WITH STAIR puts them in
  // with its deck under one UNDO); none for a stair with no treads.
  const sideGuards = stair => {
    const lay = layoutOf(stair);
    if (!lay || !(lay.treads > 0)) return [];
    const F = DSX().frame(stair), half = DSX().widthFt(stair) / 2;
    const levelId = Number(stair.levelId);
    return [-half, half].map(v => {
      const a = F.at(-DSX().BACKER_IN / 12, v), b = F.at(lay.runFt, v);
      return { id: newDrawingItemId('railing'), levelId, view: 'floor',
        start: { x: a.x, z: a.z }, end: { x: b.x, z: b.z }, kind: 'guard', style: 'wood' };
    });
  };
  const railSides = stair => {
    const made = sideGuards(stair);
    if (!made.length) { sayOnStrip('This deck stair has no treads to rail.'); return []; }
    drawing.railings = Array.isArray(drawing.railings) ? drawing.railings : [];
    made.forEach(r => drawing.railings.push(r));
    undoStack.push({ kind: 'batch', steps: made.map(item => ({ kind: 'add-item', list: drawing.railings, item })) });
    markDirty();
    sayOnStrip('DECK STAIR: a wood guard down each side. UNDO takes both off.');
    dsRefresh();
    paint();
    return made;
  };

  // ── DECK WITH STAIR (jb, 8 Dec 2026) ────────────────────────────────────
  // "can we have a scroll over for STAIR, and in there have a DECK with
  // STAIR and conc pad at bottom with the rails already drawn (if its more
  // that 2ft height to floor level from grade) and then the user can place it
  // easily and manipulate the location and size to what he needs" -- "how
  // about 4ftx4ft" -- "easy to expand size" -- "deck stair i think" (the
  // pop-up on this key) -- "put in a beam and 2 columns with elephant foot or
  // pile if more than 6ft height from grade to deck surface".
  //
  // One click by an outside wall puts down, as the drafter's own pieces:
  //   a 4'-0" x 4'-0" DECK against the wall's outside face, centred on the
  //     click along the wall;
  //   a DECK STAIR off its far edge (TAB / SHIFT+TAB turns it to the right
  //     or left side before the click), with its pad;
  //   over 2 ft deck top to grade: a WOOD GUARD on each open edge beside the
  //     stair and RAIL BOTH SIDES down the stair;
  //   a BEAM across the deck 1'-0" in from the far edge, a COLUMN under each
  //     end, filed where a column pressed on the layout files (model/08
  //     columnHome), on an ELEPHANT FOOT -- a PILE over 6 ft deck top to grade.
  // One UNDO takes the lot. The deck comes out picked, so its edges push and
  // pull at once; rails, posts and stair ride along (model/25 carry).
  const PRESET = Object.freeze({ widthFt: 4, depthFt: 4, beamInFt: 1, postInFt: 0.5, pileOverFt: 6, reachPx: 90, reachFt: 6 });
  const PRESET_SIDES = Object.freeze(['front', 'right', 'left']);
  // ── BALCONY (jb, 25 Dec 2026) ───────────────────────────────────────────
  // "i should do the balconies ... the ext deck i guess will do that hey, but
  // with no stairs on most of them" -- "will need piles under those due to
  // height". DECK WITH STAIR less its stair, a guard on every open edge, the
  // beam and its two posts on piles the same way. A suite's is wider than a
  // landing, and a building has a row of them, so TAB steps through sizes and
  // the size stays for the next one.
  const BALCONY_SIZES = Object.freeze([[10, 5], [12, 5], [12, 6], [6, 4], [8, 5]].map(([w, d]) => Object.freeze({ widthFt: w, depthFt: d })));
  // CANTILEVER (jb, the same day: "maybe they could be build as cantilevers in
  // thise situation if they are only 4 ft out , or maybe 5"): no beam, posts
  // or piles; the floor's joists carry it. 4 ft out first, 5 ft the most.
  const CANTILEVER_SIZES = Object.freeze([[10, 4], [12, 4], [10, 5], [12, 5], [6, 4], [8, 4]].map(([w, d]) => Object.freeze({ widthFt: w, depthFt: d })));
  const preset = { armed: false, side: 0, balcony: false, cantilever: false, size: 0 };
  const balconySizes = () => (preset.cantilever ? CANTILEVER_SIZES : BALCONY_SIZES);
  const presetSize = () => (preset.balcony ? balconySizes()[preset.size] : PRESET);
  const presetSizeSays = () => `${presetSize().widthFt}'-0" x ${presetSize().depthFt}'-0"`;
  const snap2 = v => Math.round(v * 6) / 6;  // 2" on plan, the one snap rule
  const presetLevelWalls = levelId => dsLevelWalls(levelId).filter(w => Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z) > 0.5);
  const presetInHouse = (levelId, p) => {
    const G = GX();
    if (!G?.roomLoops) return false;
    let loops = [];
    try { loops = G.roomLoops(dsLevelWalls(levelId)).map(l => l.points); } catch (e) { loops = []; }
    return loops.some(pts => {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[i], b = pts[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
      }
      return inside;
    });
  };
  // THE PIECES THE CURSOR WOULD PUT DOWN, worked out from the nearest wall:
  // { levelId, points (the deck), stair, beam: [a, b], posts: [p, q] } or
  // null with no outside wall near.
  const presetAt = at => {
    if (!at || !dsViewOk()) return null;
    const levelId = Number(onActiveLevel().levelId);
    if (presetInHouse(levelId, at)) return null;
    const reach = Math.max(PRESET.reachFt, PRESET.reachPx / dsPxPerFt());
    let best = null;
    presetLevelWalls(levelId).forEach(w => {
      const d = dsDistSeg(at, w.start, w.end);
      if (d <= reach && (!best || d < best.d)) best = { w, d };
    });
    if (!best) return null;
    const w = best.w;
    const len = Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z);
    const u = { x: (w.end.x - w.start.x) / len, z: (w.end.z - w.start.z) / len };
    const n = { x: -u.z, z: u.x };
    const side = (at.x - w.start.x) * n.x + (at.z - w.start.z) * n.z >= 0 ? 1 : -1;
    let off = side * 0.25;
    try {
      const t = typeof openingThicknessFt === 'function' ? openingThicknessFt()(w) : 0.5;
      const f = GX().wallFaceOffsets(w, t);
      off = side > 0 ? f.endOff : f.startOff;
    } catch (e) { /* the centre line's quarter foot */ }
    const o = { x: n.x * side, z: n.z * side };  // out from the house
    const along = snap2((at.x - w.start.x) * u.x + (at.z - w.start.z) * u.z);
    const half = presetSize().widthFt / 2, D = presetSize().depthFt;
    const face = s => ({ x: w.start.x + u.x * s + n.x * off, z: w.start.z + u.z * s + n.z * off });
    const out = (p, k) => ({ x: p.x + o.x * k, z: p.z + o.z * k });
    const b0 = face(along - half), b1 = face(along + half);
    const f0 = out(b0, D), f1 = out(b1, D);
    const points = [b0, b1, f1, f0];
    // THE STAIR'S EDGE: FRONT (the far edge), or one of the sides as seen
    // looking out from the house -- RIGHT is the u + half side when the
    // house is behind the drafter.
    const which = PRESET_SIDES[((preset.side % 3) + 3) % 3];
    const mid = (p, q) => ({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 });
    const turn = side > 0 ? -1 : 1;  // u seen from outside, standing on the deck facing out
    let start, dir;
    if (which === 'front') { start = mid(f0, f1); dir = o; }
    else if ((which === 'right') === (turn > 0)) { start = mid(b1, f1); dir = u; }
    else { start = mid(b0, f0); dir = { x: -u.x, z: -u.z }; }
    const stair = { id: 'ghost', levelId, deckId: null, start, dir: { x: dir.x, z: dir.z }, widthIn: DSX().DEFAULTS.widthIn };
    const beamAt = D - PRESET.beamInFt;
    const beam = [out(b0, beamAt), out(b1, beamAt)];
    const posts = [out(face(along - half + PRESET.postInFt), beamAt), out(face(along + half - PRESET.postInFt), beamAt)];
    return { levelId, points, stair, which, beam, posts };
  };
  // DECK TOP OVER GRADE, as the railings ask it (model/25 deckHeights).
  const presetHeightFt = stair => {
    const h = heightsOf(stair);
    return h ? h.deckTopFt - h.houseGradeFt : null;
  };
  const paintPresetGhost = c => {
    if (!preset.armed || activeTool !== 'deckstair' || typeof cursorWorld === 'undefined' || !cursorWorld) return;
    const g = presetAt(cursorWorld);
    if (canvas && canvas.setAttribute) canvas.setAttribute('data-deck-preset-ghost', g ? (preset.balcony ? 'balcony' : g.which) : '');
    if (!g) return;
    const colour = skin['draw-selected'] || '#d4500a';
    c.save();
    c.setLineDash([6, 4]);
    pathOf(c, g.points);
    c.fillStyle = 'rgba(212,80,10,0.06)';
    c.fill();
    c.strokeStyle = colour;
    c.lineWidth = 1.5;
    c.stroke();
    c.lineWidth = 1;
    const cantilever = preset.balcony && preset.cantilever;
    if (!cantilever) dsLine(c, g.beam[0], g.beam[1]);
    c.setLineDash([]);
    if (!cantilever) g.posts.forEach(p => { const s = toS(p); c.strokeRect(s.x - 4, s.y - 4, 8, 8); });
    c.restore();
    if (preset.balcony) return;
    settleGrade(g.stair);
    const lay = layoutOf(g.stair);
    if (lay) dsPaintOne(c, g.stair, lay, 'ghost');
  };
  const presetSay = () => (preset.balcony && preset.cantilever
    ? `CANTILEVER BALCONY: click by an outside wall the floor's joists run out through -- ${presetSizeSays()} (TAB / SHIFT+TAB changes the size), a guard round it, nothing under it.`
    : preset.balcony ? `BALCONY: click by an outside wall -- ${presetSizeSays()} (TAB / SHIFT+TAB changes the size), `
    + 'a guard round its open edges, a beam and 2 posts under it, on PILES when it is over 6\'-0" above grade.'
    : `DECK WITH STAIR: click by an outside wall -- a 4'-0" x 4'-0" deck, its stair off the ${PRESET_SIDES[((preset.side % 3) + 3) % 3].toUpperCase()} `
    + '(TAB / SHIFT+TAB turns it), a beam and 2 posts under it; rails when it is over 2\'-0" above grade.');
  const armPreset = (balcony = false, cantilever = false) => {
    if (activeTool !== 'deckstair') setTool('deckstair');
    if (activeTool !== 'deckstair') return false;
    preset.armed = true;
    if (preset.cantilever !== cantilever) preset.size = 0;
    preset.balcony = balcony;
    preset.cantilever = cantilever;
    sayOnStrip(presetSay());
    paint();
    return true;
  };
  const placePreset = at => {
    const g = presetAt(at);
    if (!g) {
      sayOnStrip(`${preset.balcony ? 'BALCONY' : 'DECK WITH STAIR'}: click OUTSIDE the house, near the outside wall it goes against.`);
      return null;
    }
    const steps = [];
    const put = (key, item) => {
      if (!Array.isArray(drawing[key])) drawing[key] = [];
      drawing[key].push(item);
      steps.push({ kind: 'add-item', list: drawing[key], item });
      return item;
    };
    // THE DECK: a FLOOR the drafter said is a DECK (model/11 floorRecord).
    const deck = typeof floorRecord === 'function'
      ? floorRecord(g.points, g.levelId, 'floor')
      : { id: newDrawingItemId('floor'), points: g.points.map(p => ({ x: p.x, y: 0, z: p.z })), levelId: g.levelId, view: 'floor', structure: 'floor' };
    deck.deck = true;
    const cantilever = preset.balcony && preset.cantilever;
    if (cantilever) deck.cantilever = true;
    put('floors', deck);
    // THE STAIR AND ITS PAD.
    // A BALCONY has none; the one it would have had still measures its height.
    const balcony = preset.balcony;
    const stairAt = { id: balcony ? 'ghost' : newDrawingItemId('deckstair'), levelId: g.levelId, deckId: deck.id ?? null,
      start: { x: g.stair.start.x, z: g.stair.start.z }, dir: { x: g.stair.dir.x, z: g.stair.dir.z }, widthIn: g.stair.widthIn };
    const stair = balcony ? null : put('deckStairs', stairAt);
    if (typeof bumpModelEpoch === 'function') bumpModelEpoch();
    settleGrade(stairAt);
    const heightFt = presetHeightFt(stairAt);
    // THE RAILS, over 2 ft.
    const RLX = window.DraftRailings, MR = window.ModelRailings;
    const guardOver = RLX?.GUARD_OVER_FT ?? 2;
    const railed = Number.isFinite(heightFt) && heightFt > guardOver + 1e-6;
    let rails = [];
    if (railed) {
      rails = [...(MR?.openEdgeGuards ? MR.openEdgeGuards(deck) : []), ...(stair ? sideGuards(stair) : [])];
      rails.forEach(r => put('railings', r));
    }
    // THE BEAM where a beam under this layout files (model/08 columnHome:
    // FOUNDATION under the lowest storey, else the walls plan under); ITS TWO
    // POSTS always on FOUNDATION, standing on the ground out here whatever
    // storey the deck is on, as tall as the deck over them (cut-view
    // pilePosts).
    const fdnId = typeof FOUNDATION_LEVEL_ID !== 'undefined' ? FOUNDATION_LEVEL_ID : 1;
    const home = typeof columnHome === 'function' ? columnHome(g.levelId, 'floor') : { levelId: fdnId, view: 'foundation' };
    const pile = Number.isFinite(heightFt) && heightFt > PRESET.pileOverFt + 1e-6;
    const nextId = key => (typeof newStructureId === 'function' ? newStructureId(drawing[key] || [])
      : 1 + Math.max(0, ...(drawing[key] || []).map(i => Number(i.id)).filter(Number.isInteger)));
    if (!cantilever) put('beams', { id: nextId('beams'), start: { x: g.beam[0].x, y: 0, z: g.beam[0].z }, end: { x: g.beam[1].x, y: 0, z: g.beam[1].z },
      levelId: home.levelId, view: home.view, mode: 'flush' });
    if (!cantilever) g.posts.forEach(p => put('columns', { id: nextId('columns'), point: { x: p.x, y: 0, z: p.z },
      levelId: fdnId, view: 'foundation', footing: pile ? 'pile10' : 'efoot' }));
    undoStack.push({ kind: 'batch', steps });
    markDirty();
    preset.armed = false;
    setTool(RESTING_TOOL);
    setSelection([{ type: 'floor', item: deck }]);
    if (typeof showSelectionProps === 'function') showSelectionProps();
    const ft = v => FMTX().formatArchitecturalInches(v * 12);
    const hSays = Number.isFinite(heightFt) ? `${ft(Math.round(heightFt * 48) / 48)} above grade` : 'height unknown';
    sayOnStrip(cantilever ? `CANTILEVER BALCONY — ${presetSizeSays()}, ${hSays}: ${railed ? 'rails on its open edges, ' : ''}no beam or posts. The floor's joists run out through the wall to hold it: the ENGINEER sizes them. UNDO takes it all.`
      : `${balcony ? `BALCONY — ${presetSizeSays()}, ${hSays}: ` : `DECK WITH STAIR — 4'-0" x 4'-0" deck, ${hSays}: stair off the ${g.which.toUpperCase()}, `}`
      + `${railed ? `rails on its open edges${balcony ? '' : ' and down the stair'}` : 'no rails (2\'-0" or less above grade)'}, `
      + `a beam and 2 posts on ${pile ? 'PILES' : 'ELEPHANT FEET'}. Drag the deck's edges to size it; UNDO takes it all.`);
    paint();
    return { deck, stair, rails, heightFt };
  };
  // ARMED FROM THE POP-UP ONLY: a plain press on the key, or any other tool,
  // is the plain DECK STAIR again.
  toolListeners.push(next => { if (next !== 'deckstair' || preset.armed) preset.armed = false; });
  window.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || !preset.armed || activeTool !== 'deckstair') return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const t = e.target;
    if (t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const by = e.shiftKey ? -1 : 1;
    if (preset.balcony) preset.size = (preset.size + by + balconySizes().length) % balconySizes().length;
    else preset.side += by;
    sayOnStrip(presetSay());
    paint();
  }, true);

  // ── THE DECK STAIR KEY'S POP-UP (jb, 8 Dec 2026: "can we have a scroll
  // over for STAIR" -- "deck stair i think") ─────────────────────────────
  // The LINE and SHAPE keys' pop-up again (model/19): hovering the DECK
  // STAIR key shows DECK STAIR (the key's own tool) and DECK WITH STAIR. A
  // plain press on the key is DECK STAIR as it always was. On a tablet a
  // press on the key opens it too.
  const DS_POP_KEY = '[data-tool-key="deckstair"]';
  const DS_POP_CHOICES = [
    { id: 'stair', label: 'DECK STAIR', title: 'a stair down off the edge of a deck you drew',
      icon: '<path d="M2 6h6v4h4v4h4v4h3"></path><path d="M14 21h8" stroke-width="2.4"></path>' },
    { id: 'deck', label: 'DECK WITH STAIR', title: 'a 4\'-0" x 4\'-0" deck by a wall, its stair, pad, rails, beam and posts',
      icon: '<rect x="2" y="3" width="11" height="9"></rect><path d="M5 12v4h4v4h4"></path><path d="M11 21h8" stroke-width="2.4"></path><path d="M2 3v9M13 3v9" stroke-width="2.2"></path>' },
    { id: 'balcony', label: 'BALCONY', title: 'a deck with no stair: rails round it, a beam and 2 posts on piles',
      icon: '<path d="M2 11h20M3 4h18M3 4v7M7.5 4v7M12 4v7M16.5 4v7M21 4v7"></path><path d="M5 11v10M19 11v10" stroke-width="2.2"></path>' },
    { id: 'cantilever', label: 'CANTILEVER BALCONY', title: 'a balcony the floor\'s joists hold, with no posts: rails round it',
      icon: '<path d="M3 2v20" stroke-width="2.6"></path><path d="M3 13h18v-2H3M8 4h13M8 4v7M12.3 4v7M16.6 4v7M21 4v7"></path>' },
  ];
  const dsPop = document.createElement('div');
  dsPop.id = 'deckstair-pop';
  dsPop.dataset.deckstairPop = '';
  dsPop.setAttribute('role', 'menu');
  dsPop.setAttribute('aria-label', 'Deck stair, deck with stair or balcony');
  dsPop.hidden = true;
  DS_POP_CHOICES.forEach(m => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'menuitem');
    btn.dataset.deckstairPopChoice = m.id;
    btn.title = `${m.label} — ${m.title}`;
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" '
      + `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${m.icon}</svg>`;
    const name = document.createElement('span');
    name.textContent = m.label;
    btn.append(name);
    dsPop.append(btn);
  });
  document.body.append(dsPop);
  let dsPopTimer = null;
  const markDsChoice = () => dsPop.querySelectorAll('[data-deckstair-pop-choice]').forEach(btn => {
    const on = activeTool === 'deckstair' && btn.dataset.deckstairPopChoice === (!preset.armed ? 'stair' : !preset.balcony ? 'deck' : preset.cantilever ? 'cantilever' : 'balcony');
    btn.classList.toggle('lit', on);
  });
  const closeDsPop = () => { clearTimeout(dsPopTimer); if (!dsPop.hidden) dsPop.hidden = true; };
  const openDsPop = key => {
    clearTimeout(dsPopTimer);
    if (!key || key.disabled || !drawing) return;
    markDsChoice();
    dsPop.hidden = false;
    const r = key.getBoundingClientRect();
    const w = dsPop.offsetWidth, hh = dsPop.offsetHeight;
    const right = r.right + 4 + w <= window.innerWidth - 4;
    dsPop.style.left = `${Math.max(4, right ? r.right + 4 : r.left - w - 4)}px`;
    dsPop.style.top = `${Math.max(4, Math.min(r.top + r.height / 2 - hh / 2, window.innerHeight - hh - 4))}px`;
  };
  const leaveDsPop = () => { clearTimeout(dsPopTimer); dsPopTimer = setTimeout(closeDsPop, 250); };
  const pickDsChoice = id => {
    closeDsPop();
    if (id !== 'stair') { armPreset(id !== 'deck', id === 'cantilever'); return; }
    preset.armed = false;
    if (activeTool !== 'deckstair') setTool('deckstair');
    else sayOnStrip('DECK STAIR: click the edge of a deck where the stair comes down. It runs straight out, 42" wide, to a 4\'-0" x 4\'-0" concrete pad.');
    paint();
  };
  dsPop.querySelectorAll('[data-deckstair-pop-choice]').forEach(btn => {
    btn.addEventListener('click', () => pickDsChoice(btn.dataset.deckstairPopChoice));
  });
  dsPop.addEventListener('pointerenter', () => clearTimeout(dsPopTimer));
  dsPop.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') leaveDsPop(); });
  const overDsKey = t => (t instanceof Element && t.closest(DS_POP_KEY)) || null;
  document.addEventListener('pointerover', e => {
    const key = overDsKey(e.target);
    if (e.pointerType === 'touch' || !key) return;
    if (overDsKey(e.relatedTarget) === key && !dsPop.hidden) return;
    openDsPop(key);
  });
  document.addEventListener('pointerout', e => {
    if (e.pointerType === 'touch' || !overDsKey(e.target)) return;
    if (e.relatedTarget instanceof Element && (overDsKey(e.relatedTarget) === overDsKey(e.target) || dsPop.contains(e.relatedTarget))) return;
    leaveDsPop();
  });
  document.addEventListener('pointerup', e => {
    const key = overDsKey(e.target);
    if (!key) return;
    if (e.pointerType === 'touch') setTimeout(() => openDsPop(key), 0); else closeDsPop();
  });
  window.addEventListener('pointerdown', e => {
    if (dsPop.hidden || dsPop.contains(e.target) || overDsKey(e.target)) return;
    closeDsPop();
  }, true);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !dsPop.hidden) { closeDsPop(); e.stopPropagation(); } }, true);

  window.ModelDeckStairs = Object.freeze({
    all: dsAll, list: dsList, isDeckStair, place, paint: paintAll, paintSiteDecks, at: deckStairAt, panel: dsPanel, grab: dsGrab, moveGrab, nudge, dragTo, dragEnd,
    layoutOf, settleGrade, decksOn: dsDecksOn, viewOk: dsViewOk, footprintOf, nosingLinesOn, gapsOn, railSides,
    snapNodes, snapPointsOf, armPreset, placePreset, presetAt, presetArmed: () => preset.armed,
  });
  if (typeof paint === 'function') paint();
})();
