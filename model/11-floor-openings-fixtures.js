// MODEL.html's page script, part 11 of 22: the FLOOR tool, windows and doors, the wall panel, the washrooms, fixtures and kitchens, premade designs.
//
// Stage 2 of the split (Movie, 24 Oct: "how can we reduce the MODEL.html
// size in a nice organized way"): the one script the page carried, cut
// at its own section headings and moved here verbatim, in order. The
// parts load one after another as classic scripts and share one scope,
// as they did inside the page; the indent is the page's, kept so every
// line reads as it did there.

  // ── THE FLOOR TOOL: a closed loop, and what it saves as ──────────────────
  //
  // The parity row read "Draw a floor -- absent, must-have: it paints floors it
  // cannot create", which is this page's recurring shape: the painter arrived
  // with tier 1 and the gesture did not.
  //
  // THE SAME GESTURE AS THE OUTLINE, deliberately -- press corners, close on
  // the first. That is MODEL.dc.html's floor gesture too
  // (_handleFloorClick:11572), so a drafter who has learnt one has learnt
  // both. What is NOT shared is the state; see floorCorners.
  //
  // OUT OF SCOPE AND ABSENT RATHER THAN HALF-DONE: the typed-length ruler, arc
  // edges, the slope and thickened-edge properties, and the FLOOR JOISTS box.
  // Each is a panel of its own and none of them is the gesture.
  // A LOOP'S CORNER READS THE MAGNET AS A WALL'S POINT DOES (Movie, 19 Oct:
  // "the lines / walls / areas / floors/ roofs etc to all act in this way"):
  // a node in reach, else a face, else where it was pressed. TOY keeps its
  // raw press, as it keeps its own law everywhere.
  // THE LOOP'S LAST CORNER, PRESSED AGAIN, is the second click of a double
  // (closeLoop in 14-promotion-tools.js), not a corner on top of a corner.
  const loopTailIs = (corners, pt) => {
    const tail = corners[corners.length - 1];
    return !!tail && Math.abs(tail.x - pt.x) < 1e-6 && Math.abs(tail.z - pt.z) < 1e-6;
  };
  // THE T-SQUARE AND THE MAGNET ON A FLOOR'S CORNERS TOO (Movie, 23 Oct:
  // "the FLOORING , the T and NODES don't seem to work"): from the corner
  // before it, a loop's next corner is drawPoint's, as a wall run's next
  // point is -- squared, snapped along the square, by the foot when lit.
  const loopPoint = (at, corners = activeTool === 'floor' ? floorCorners : activeTool === 'shape' ? shapeCorners : []) => {
    const ref = refPoint(at);
    if (ref) return { x: ref.x, z: ref.z };
    const last = corners[corners.length - 1];
    if (last && !drawStart) {
      drawStart = { x: last.x, y: 0, z: last.z };
      try { const p = drawPoint(at); return { x: p.x, z: p.z }; } finally { drawStart = null; }
    }
    const corner = cornerSnap(at, []);
    if (corner) return { x: corner.x, z: corner.z };
    const snap = drawSnap(at);
    return snap.pt ? { x: snap.pt.x, z: snap.pt.z } : { x: at.x, z: at.z };
  };
  // A LOOP IN HAND TAKES A TYPED LENGTH for its next corner (typedLoopCorner).
  // Here, ahead of the strip that asks it and the box that answers it.
  // A DOUBLE-CLICK ON THE FIRST CORNER CLOSES ON ITS FIRST CLICK, and with the
  // tool staying up its second click would start the next loop right there.
  // So the press that lands back on the corner just closed, straight after,
  // is the double's second click, not a corner.
  const LOOP_REPRESS_MS = 500;
  let loopClosedAt = null;
  const markLoopClosed = first => { loopClosedAt = { x: first.x, z: first.z, when: Date.now() }; };
  const loopRepress = (corners, here) => {
    const was = loopClosedAt;
    loopClosedAt = null;
    return !!was && !corners.length && Date.now() - was.when < LOOP_REPRESS_MS
      && Math.hypot(here.x - was.x, here.z - was.z) <= OUTLINE_CLOSE_FT;
  };
  const loopCornersInHand = () => (activeTool === 'floor' ? floorCorners
    : activeTool === 'shape' ? shapeCorners : null);
  const loopTypable = () => !!(loopCornersInHand()?.length && cursorWorld);
  const floorPress = at => {
    const here = loopPoint(at);
    if (loopRepress(floorCorners, here)) return;
    // THREE CORNERS BEFORE CLOSING IS LEGAL and two is not, for the reason the
    // outline's own guard gives: two enclose no area. Below three, a press near
    // the first corner is a drafter putting a corner there.
    if (floorCorners.length >= 3) {
      const first = floorCorners[0];
      if (Math.hypot(here.x - first.x, here.z - first.z) <= OUTLINE_CLOSE_FT) {
        commitFloor();
        return;
      }
    }
    if (loopTailIs(floorCorners, here)) return;
    floorCorners.push(here);
    paint();
  };

  // ── A HOLE IN A FLOOR OR A ROOF ──────────────────────────────────────────
  //
  // jb, 28 Nov 2026, keeping the old page's free-form holes: pick a floor or
  // a roof, press E (FENESTRATION), and click the corners of any closed shape
  // inside it -- close on the first corner, or ENTER. The hole is its own
  // record in surfaceOpenings, filed to its host by id and on the host's
  // layer (A-FL or A-ROOF: jb, 1 Oct, "we won't need roof opening" layers),
  // and the host's own boundary is never touched. The painters already cut
  // a hosted opening out of the fill (render-2d surfaceOpeningsFor), as
  // they do a stair's well.
  //
  // THE FIRST CORNER MUST BE INSIDE THE HOST: a hole that starts off the
  // floor is a press in the wrong place, and is said so rather than taken.
  const holeHostLive = () => {
    if (!holeHost) return null;
    // THE GROUND (model/24): its one record, while it is on.
    if (holeHost.type === 'ground') {
      return drawing?.ground === holeHost.item && window.ModelGround?.shown() ? holeHost : null;
    }
    const list = holeHost.type === 'floor' ? drawing?.floors : drawing?.roofs;
    return Array.isArray(list) && list.includes(holeHost.item) ? holeHost : null;
  };
  const holeHostName = () => (holeHost?.type === 'roof' ? 'roof' : holeHost?.type === 'ground' ? 'ground' : 'floor');
  const insideHoleHost = pt => {
    const host = holeHostLive();
    if (host && host.type === 'ground') return !!window.ModelGround.at(pt);
    const pts = host?.item?.points;
    if (!Array.isArray(pts) || pts.length < 3) return false;
    const G = window.DraftGeometry2D;
    const ring = G?.flattenLoop ? G.flattenLoop(pts) : pts;
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const a = ring[i], b = ring[j];
      if ((a.z > pt.z) !== (b.z > pt.z) && pt.x < ((b.x - a.x) * (pt.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  const holePress = at => {
    if (!holeHostLive()) { holeHost = null; holeCorners = []; return false; }
    const here = loopPoint(at, holeCorners);
    if (loopRepress(holeCorners, here)) return true;
    // THE PRESS ITSELF, not where the magnet pulled it: a press off the
    // floor that the floor's own edge caught is still a press off the floor.
    if (!holeCorners.length && !insideHoleHost(at)) {
      sayOnStrip(`Click inside the selected ${holeHostName()} to start the opening.`);
      return true;
    }
    if (holeCorners.length >= 3) {
      const first = holeCorners[0];
      if (Math.hypot(here.x - first.x, here.z - first.z) <= OUTLINE_CLOSE_FT) {
        commitHole();
        return true;
      }
    }
    if (loopTailIs(holeCorners, here)) return true;
    holeCorners.push(here);
    paint();
    return true;
  };
  const commitHole = () => {
    const host = holeHostLive();
    const loop = holeCorners.slice();
    if (!host || loop.length < 3) return null;
    if (window.DraftGeometry2D.selfIntersects(loop)) {
      sayOnStrip('That opening crosses itself, so it encloses no area.');
      return null;
    }
    if (!Array.isArray(drawing.surfaceOpenings)) drawing.surfaceOpenings = [];
    const ground = host.type === 'ground';
    const opening = {
      id: newDrawingItemId('opening'),
      hostType: host.type,
      hostId: ground ? 'ground' : host.item.id,
      points: loop.map(pt => ({ x: pt.x, z: pt.z })),
      levelId: ground ? SITE_LEVEL_ID : host.item.levelId,
      layer: host.type === 'roof' ? 'A-ROOF' : ground ? 'GROUND' : 'A-FL',
    };
    drawing.surfaceOpenings.push(opening);
    undoStack.push({ kind: 'add-item', list: drawing.surfaceOpenings, item: opening });
    holeCorners = [];
    markLoopClosed(loop[0]);
    // THE TOOL STAYS UP on the same host, for the next hole in it.
    sayOnStrip(`Opening cut in the ${holeHostName()}. Click inside it for another, or SELECT to finish.`);
    markDirty();
    paint();
    return opening;
  };
  // A HOLE OF THE DRAFTER'S OWN, not a stair's well: those are cut and moved
  // with their stair, and stay its business.
  const handHole = hole => !!hole && hole.stairId == null && !(hole.stairIds || []).length
    && Array.isArray(hole.points) && hole.points.length >= 3;
  // THE HAND HOLES IN VIEW: those whose floor or roof is on screen.
  const handHolesShown = () => {
    const ids = { floor: new Set(floors().map(f => String(f.id))), roof: new Set(pickRoofs().map(r => String(r.id))),
      // THE GROUND'S, on SITE while it shows (model/24).
      ground: new Set(window.ModelGround?.shown() ? ['ground'] : []) };
    return (drawing?.surfaceOpenings || []).filter(hole => handHole(hole)
      && ids[hole.hostType]?.has(String(hole.hostId)));
  };
  // ── A STAIR'S WELL IS PICKED AND SHAPED BY HAND TOO (jb, 1 Dec 2026) ───
  //
  // "i can't grab and manually adjust the stair opening but will need to be
  // able too. so i can remove the 'edge peice'". The well the stair cut is
  // still its stair's (it moves with the flight, and a DELETE of the stair
  // takes it), but it is picked like a hole drawn by hand: a click inside it
  // on FLOOR LAYOUT, then its corners and edges dragged like a floor's. Once
  // shaped by hand it carries `handShaped`, and a change to the stair (its
  // width, its risers, a wall it is fitted to) no longer cuts it fresh over
  // the drafter's edits; a MOVE still carries it with the flight.
  const stairWellHole = hole => !!hole && hole.hostType === 'floor' && !handHole(hole)
    && Array.isArray(hole.points) && hole.points.length >= 3;
  // A STAIR'S WELL MOVED ON ITS OWN IS THE DRAFTER'S FROM THEN ON (jb, 16
  // Dec 2026: "the stair hole moved down previously, and i moved it back and
  // then i moved down again"). A corner or an edge dragged marks the well
  // `handShaped`; a MOVE of the whole well did not, so the next change to
  // the stair cut it fresh around the flight and it jumped back where the
  // stair said. `before` is the move's own vertex list; the step returned
  // (or null) rides the move's UNDO, which takes the mark off again. A well
  // whose stair moved with it is the stair's business (recutWells).
  const holdMovedWells = before => {
    const moved = new Set((before || []).map(b => b && b.vtx).filter(Boolean));
    if (!moved.size) return null;
    const edits = [];
    (drawing?.surfaceOpenings || []).forEach(hole => {
      if (!stairWellHole(hole) || hole.handShaped || !hole.points.some(p => moved.has(p))) return;
      const ids = [hole.stairId, ...(hole.stairIds || [])].map(Number);
      const own = (drawing.stairs || []).filter(st => ids.includes(Number(st.id)));
      if (own.some(st => moved.has(st.start) || moved.has(st.end))) return;
      edits.push({ item: hole, before: { ...hole } });
      hole.handShaped = true;
    });
    return edits.length ? { kind: 'props', edits } : null;
  };
  // WHAT THE STRIP SAYS when a floor opening now runs out through a wall:
  // the stretch with no floor under it, which every view draws as one tall
  // wall through the floor package (geometry-2d tallWallSpans).
  const tallWallNote = hole => {
    const G = window.DraftGeometry2D;
    if (!hole || hole.hostType !== 'floor' || !G?.tallWallSpansOn) return '';
    const ft = (drawing?.walls || []).filter(w => Number(w.levelId) === Number(hole.levelId)
      && (w.view || 'plan') === 'plan')
      .reduce((sum, w) => sum + G.tallWallSpansOn(w, null, drawing.floors || [], [hole])
        .reduce((t, sp) => t + sp.b - sp.a, 0), 0);
    return ft > 0 ? ` It runs out through the wall: ${feetLabel(ft)} of wall stands tall through the floor, with no floor under it.` : '';
  };
  const pickHolesShown = () => {
    const floorIds = new Set(floors().map(f => String(f.id)));
    return [...handHolesShown(), ...(drawing?.surfaceOpenings || []).filter(hole => stairWellHole(hole)
      && floorIds.has(String(hole.hostId)))];
  };

  // ── A FLOOR'S HOLES, BROUGHT FORWARD (jb, 17 Dec 2026) ──────────────────
  //
  // "if i click 2x double click on the floor can it light up the floor holes
  // and enlarge the nodes for the stair holes so a user can either select a
  // stair hole and move it or select a node in the stair hole and move it".
  // A double-click on a floor lights every hole cut in it -- a stair's well
  // or one cut by hand -- with the big corner squares and edge rings a
  // picked floor shows. While they are lit, a press on one of them is that
  // hole's before anything else's: its corner drags the corner, its edge
  // ring grows a corner, inside it picks it to move. A press anywhere else,
  // or Esc, puts them back.
  let holeFocus = null;
  const holesOfFloor = floor => (floor ? pickHolesShown().filter(hole => hole.hostType === 'floor'
    && String(hole.hostId) === String(floor.id)) : []);
  const focusedHoles = () => {
    if (holeFocus && !floors().includes(holeFocus)) holeFocus = null;
    return holeFocus ? holesOfFloor(holeFocus) : [];
  };
  // The double-click: a floor under the hand with holes in it. Returns true
  // when it took the click.
  const focusFloorHoles = at => {
    const floor = (typeof floorsAt === 'function' ? floorsAt(at) : [])[0] || null;
    const holes = holesOfFloor(floor);
    if (!floor) return false;
    if (!holes.length) { sayOnStrip('This floor has no holes cut in it.'); return true; }
    holeFocus = floor;
    const inside = holes.slice().reverse().find(hole => pointInRing(loopRing(hole.points), at)) || null;
    setSelection(inside ? [{ type: 'hole', item: inside }] : []);
    sayOnStrip(`${holes.length} HOLE${holes.length === 1 ? '' : 'S'} IN THIS FLOOR, LIT: press a hole's corner to drag it, `
      + 'its edge ring to add a corner, or inside it to pick it and move it. Esc puts them back.');
    paint();
    return true;
  };
  // A press while they are lit: on one of them, it is picked (and the press
  // carries on to its grips or its move); anywhere else, they go out.
  const holeFocusPress = at => {
    if (!holeFocus) return;
    const holes = focusedHoles();
    const hole = holes.find(h => roomHandleAt(h, at))
      || holes.slice().reverse().find(h => pointInRing(loopRing(h.points), at)) || null;
    if (!hole) { holeFocus = null; return; }
    if (!(selection.length === 1 && selection[0].item === hole)) setSelection([{ type: 'hole', item: hole }]);
  };
  const endHoleFocus = () => {
    if (!holeFocus) return false;
    holeFocus = null;
    paint();
    return true;
  };
  // Painted after the selection: every lit hole but the picked one (which
  // draws its own handles), tinted, with the big nodes.
  const paintHoleFocus = () => {
    const holes = focusedHoles();
    if (!holes.length) return;
    const h = LOOP_NODE_PX;
    ctx.save();
    ctx.strokeStyle = selectInk();
    holes.forEach(hole => {
      if (selection.some(en => en.item === hole) || !roomShapeOf(hole)) return;
      const screen = hole.points.map(toS);
      ctx.beginPath();
      screen.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = selectInk();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2;
      ctx.stroke();
      screen.forEach(p => {
        ctx.fillStyle = skin['surface-page'];
        ctx.fillRect(p.x - h / 2, p.y - h / 2, h, h);
        ctx.strokeRect(p.x - h / 2, p.y - h / 2, h, h);
      });
      ctx.lineWidth = 1.5;
      hole.points.forEach((p, i) => {
        const m = toS(loopEdgeMid(hole.points, i));
        ctx.beginPath();
        ctx.arc(m.x, m.y, h / 2 - 0.5, 0, Math.PI * 2);
        ctx.stroke();
      });
    });
    ctx.restore();
    if (canvas && canvas.setAttribute) canvas.setAttribute('data-hole-focus', String(holes.length));
  };

  // ── SHAPE ─────────────────────────────────────────────────────────────────
  // A closed outline of the drafter's own, corner by corner, closed on the
  // first corner -- the FLOOR gesture, saving a SHAPE. Movie, 1 Oct: a
  // secondary suite is measured by "outlining the location of the suite (make
  // a shape and use that shape for the area)". A crossed loop is refused, as
  // the outline and the floor refuse one.
  const shapePress = at => {
    const here = loopPoint(at);
    if (loopRepress(shapeCorners, here)) return;
    if (shapeCorners.length >= 3) {
      const first = shapeCorners[0];
      if (Math.hypot(here.x - first.x, here.z - first.z) <= OUTLINE_CLOSE_FT) {
        commitShape();
        return;
      }
    }
    if (loopTailIs(shapeCorners, here)) return;
    shapeCorners.push(here);
    paint();
  };

  // THE FLOOR KEY'S THREE CHOICES (jb, 27 Nov 2026: "on the FLOOR button
  // ... when a user scrolls over it it shows 3 choices - FLOOR - FLOORING -
  // and DECK"). The pop-up is model/14's; what each choice makes is here.
  //   'floor'    -- the FLOOR tool as it always was (deck or not decided by
  //                 geometry-2d deckFloors, `deck` unset).
  //   'deck'     -- the FLOOR tool, and each floor it closes is a DECK
  //                 (`deck: true`, the FLOOR panel's TYPE chip already lit).
  //   'flooring' -- the SHAPE tool's corners, and each loop it closes is a
  //                 ROOM TAG laying a floor finish (commitFlooring below).
  // Put down with its tool: model/14 sends it back to 'floor' when the tool
  // it rides on goes down.
  let floorChoice = 'floor';
  // THE FINISH FLOORING LAYS, the last one picked on a room tag's or a
  // shape's FLOORING row (model/15), TILE until one is.
  let flooringDefault = 'tile';

  // FLOORING IS A ROOM TAG DRAWN FROM ITS FLOOR SIDE (jb, 27 Nov 2026:
  // "keep room tag with flooring" -- "so the ROOM TAG command should also
  // make FLOORING too right?"). A room tag has carried a shape and a
  // flooring since 23 Oct ("the FLOOR shape and ROOM TAG shape can be the
  // same thing"), so this makes that one record: the loop drawn is its
  // shape, the finish is its flooring, its name sits in the middle. The
  // SHAPE tool's corners draw it (T-square, magnet, arcs, typed lengths);
  // an arc is laid flat, as a room tag's corners are points only.
  const commitFlooring = loop => {
    const G2 = window.DraftGeometry2D;
    const { levelId, viewId } = onActiveLevel();
    if (viewId != null && viewId !== 'plan') {
      sayOnStrip('FLOORING goes on the FLOOR PLAN (WALLS) view, with the room tags.');
      return null;
    }
    const flat = (G2.loopHasArcs && G2.loopHasArcs(loop) ? G2.flattenLoop(loop) : loop)
      .map(p => ({ x: p.x, z: p.z }));
    // ITS NAME AT THE MIDDLE: the centroid of the ring, or the corners'
    // average for a sliver whose area rounds to nothing.
    let a2 = 0, cx = 0, cz = 0;
    flat.forEach((p, i) => {
      const q = flat[(i + 1) % flat.length];
      const k = p.x * q.z - q.x * p.z;
      a2 += k; cx += (p.x + q.x) * k; cz += (p.z + q.z) * k;
    });
    const at = Math.abs(a2) > 1e-9
      ? { x: cx / (3 * a2), z: cz / (3 * a2) }
      : { x: flat.reduce((t, p) => t + p.x, 0) / flat.length, z: flat.reduce((t, p) => t + p.z, 0) / flat.length };
    drawing.roomTags = drawing.roomTags || [];
    // THE ID AS placeRoomTag (model/08) takes one: whole, past every one used.
    const ids = drawing.roomTags.map(t => Number(t.id)).filter(Number.isInteger);
    const id = Math.max(0, ...ids, (Number(drawing.nextRoomTagId) || 1) - 1) + 1;
    drawing.nextRoomTagId = id + 1;
    const tag = addItem(drawing.roomTags, {
      id, at, levelId, view: 'plan',
      name: 'ROOM', areaShown: false, areaSqFt: 0, underMin: false, stamped: true, layer: ROOM_TAG_LAYER,
      points: flat,
      flooring: { type: flooringDefault },
    });
    shapeCorners = [];
    markLoopClosed(loop[0]);
    // SELECTED, so its panel -- the room's name and the FLOORING row -- is
    // up; the tool stays up for the next room's floor.
    selectPlaced('roomtag', tag);
    sayOnStrip(`${flooringDefault.toUpperCase()} flooring drawn — change the finish or the room's name on its panel.`);
    paint();
    return tag;
  };

  // ── THE FLOOR THAT LAID ITSELF, PICKED (jb, 24 Dec 2026) ──────────────
  // "the flooring should lay itself but then be editable later by the user,
  // he should be able to select it". A WC's tile is found, not stored
  // (render-2d wcTileRooms), so there was nothing to pick. A click on it now
  // takes it up as FLOORING -- the room tag commitFlooring makes, its name
  // off -- with its corners, edges and panel. PUT DOWN UNTOUCHED IT GOES
  // BACK to laying itself: a look at the floor is no change to the drawing,
  // so taking it up is no UNDO step and does not mark it unsaved.
  let tileInHand = null;             // { tag, was, nextId }
  const wcTileAt = worldPt => (roomTagsShown()
    ? wcTileRooms().find(room => pointInRing(room.points, worldPt)) || null : null);
  const flooringAt = worldPt => (roomTagsShown()
    ? roomTags().slice().reverse().filter(tag => (tag.flooring || tag.bare) && roomShapeOf(tag) && pointInRing(tag.points, worldPt)) : []);
  // ONLY WHERE THE RING TURNS: a corner lying along a wall is a cut the room
  // tracer made at a tee, not a corner to drag.
  const turningPoints = pts => {
    const n = pts.length;
    const out = pts.filter((p, i) => {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      const cross = (p.x - a.x) * (b.z - p.z) - (p.z - a.z) * (b.x - p.x);
      return Math.abs(cross) > 1e-3 * Math.hypot(p.x - a.x, p.z - a.z) * Math.hypot(b.x - p.x, b.z - p.z);
    });
    return out.length >= 3 ? out : pts;
  };
  const tileSays = tag => JSON.stringify([tag.name, tag.at, tag.nameShown, tag.areaShown, tag.flooring, tag.bare, tag.size,
    tag.rot, tag.font, tag.heightFt, tag.anchor, tag.end, tag.outline, tag.fill, tag.weight, tag.style, tag.stamp,
    (tag.points || []).map(p => [Math.round(p.x * 1e6), Math.round(p.z * 1e6)])]);
  const takeUpTile = room => {
    const { levelId } = onActiveLevel();
    drawing.roomTags = drawing.roomTags || [];
    const nextId = drawing.nextRoomTagId;
    const ids = drawing.roomTags.map(t => Number(t.id)).filter(Number.isInteger);
    const id = Math.max(0, ...ids, (Number(nextId) || 1) - 1) + 1;
    const points = turningPoints(room.points).map(p => {
      const tie = roomLinkAt(p);
      return { x: p.x, z: p.z, ...(tie ? { link: tie } : {}) };
    });
    const xs = points.map(p => p.x), zs = points.map(p => p.z);
    const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 };
    const tag = {
      id, at: pointInRing(points, mid) ? mid : { x: points[0].x, z: points[0].z }, levelId, view: 'plan',
      name: 'WC', nameShown: false, areaShown: false, areaSqFt: 0, underMin: false, stamped: true, layer: ROOM_TAG_LAYER,
      points, flooring: { type: 'tile' },
    };
    drawing.nextRoomTagId = id + 1;
    drawing.roomTags.push(tag);
    tileInHand = { tag, was: tileSays(tag), nextId };
    setSelection([{ type: 'roomtag', item: tag }]);
    sayOnStrip('WC FLOORING picked \u2014 drag a corner or an edge to change it; its finish is on its panel.');
    return tag;
  };
  // PUT DOWN: unchanged, it lays itself again; changed, it is the drafter's.
  const settleTile = () => {
    if (!tileInHand) return;
    const { tag, was, nextId } = tileInHand;
    if (selection.some(entry => entry.item === tag)) return;
    tileInHand = null;
    const list = drawing?.roomTags || [];
    const i = list.indexOf(tag);
    if (i < 0 || tileSays(tag) !== was) return;
    // An UNDO step still holds it: changed and changed back by hand.
    if (undoStack.some(step => (step.edits || []).some(e => e.item === tag))) return;
    list.splice(i, 1);
    if (nextId === undefined) delete drawing.nextRoomTagId; else drawing.nextRoomTagId = nextId;
  };
  selectionWatchers.push(settleTile);
  // LOOKED AT AND NOT CHANGED: a save, or a version, leaves it out, so no
  // file carries a floor nobody touched.
  const tileOnlyLookedAt = tag => !!tileInHand && tileInHand.tag === tag && tileSays(tag) === tileInHand.was;

  // A TRAY OR A VAULT IS A SHAPE ON THE CEILING PLAN (jb, 29 Nov 2026:
  // "FLAT, TRAYS, VAULTS"), carrying its `ceiling` record
  // (drawing-format.js ceilingOf): a tray RAISED 12", a vault at half the
  // roof's pitch, jb's defaults -- DROP EDGES and FOLLOW ROOF are on its
  // panel. Drawn anywhere but the CEILING plan it is refused, since it
  // would be a ceiling filed to a floor.
  const commitCeiling = (loop, kind) => {
    const { levelId } = onActiveLevel();
    if (Number(levelId) !== 6) {
      sayOnStrip(`${kind === 'vault' ? 'VAULTS' : kind === 'hole' ? 'BULKHEADS' : 'TRAYS'} go on the CEILING plan — press CEILING to go there.`);
      return null;
    }
    const F = window.DraftDrawingFormat;
    drawing.shapes = drawing.shapes || [];
    const shape = addItem(drawing.shapes, {
      id: newDrawingItemId('shape'),
      points: loop,
      levelId,
      sourceLevelId: null,
      flooring: null,
      layer: 'SHAPE',
      ceiling: F?.ceilingOf ? F.ceilingOf({ kind }) : (kind === 'vault' ? { kind, slope: 'half' } : { kind, edges: 'raise', riseIn: 12 }),
    });
    shapeCorners = [];
    markLoopClosed(loop[0]);
    selectPlaced('shape', shape);
    sayOnStrip(kind === 'hole'
      ? 'HOLE cut in the bulkhead, at the ceiling height. Drag it to move it; press for the next one.'
      : kind === 'vault'
      ? 'VAULT drawn, at half the roof\u2019s pitch. FOLLOW ROOF is on its panel; press for the next one.'
      : 'TRAY drawn, RAISED 12". DROP EDGES and the heights are on its panel; press for the next one.');
    markDirty();
    paint();
    return shape;
  };

  // THE LOOP MAY BE HANDED IN (19-line-arcs.js: a CIRCLE, or corners whose
  // closing edge was just bent); its corners may carry a `bulge`, the arc
  // leaving each, and the crossing test reads the arcs flattened.
  const commitShape = (given = null) => {
    const loop = (given || shapeCorners).slice();
    if (loop.length < 3) return null;
    if (window.DraftGeometry2D.selfIntersects(window.DraftGeometry2D.flattenLoop(loop))) {
      sayOnStrip(floorChoice === 'flooring' ? 'That flooring crosses itself, so it encloses no area.'
        : 'That shape crosses itself, so it encloses no area.');
      return null;
    }
    if (floorChoice === 'flooring') return commitFlooring(loop);
    // THE PROPERTY LINE drawn with these corners (model/24).
    if (window.ModelGround?.takesShapeLoop()) return window.ModelGround.commitLot(loop);
    if (floorChoice === 'tray' || floorChoice === 'vault' || floorChoice === 'hole') return commitCeiling(loop, floorChoice);
    const { levelId, viewId } = onActiveLevel();
    drawing.shapes = drawing.shapes || [];
    const shape = addItem(drawing.shapes, {
      id: newDrawingItemId('shape'),
      points: loop,
      levelId,
      ...shapeViewField(levelId, viewId),
      sourceLevelId: null,
      flooring: null,
      layer: 'SHAPE',
      // THE HATCH AND LINETYPE PICKED LAST, as a LINE takes its weight.
      ...(typeof shapeStyleDefaults === 'function' ? shapeStyleDefaults() : {}),
    });
    shapeCorners = [];
    markLoopClosed(loop[0]);
    // SELECTED, so its PROPERTIES -- the SECONDARY SUITE tick -- are up.
    // AND THE TOOL STAYS UP (Movie, 25 Oct: "i think tools stay on rather than
    // go to select"), as WALL's and LINE's do: the next press starts the next.
    selectPlaced('shape', shape);
    sayOnStrip('SHAPE closed. Tick SECONDARY SUITE in PROPERTIES if this is the suite, or press for the next shape.');
    return shape;
  };

  // WHAT A FLOOR RECORD IS, in one place. The gesture below and the premade
  // build both make one, and a second copy of these seven fields is how a
  // drawn floor and a built one come to disagree about what a floor IS.
  //
  // A CONCRETE SLAB IS AS THICK AS ITS LEVEL POURS; a framed floor is its
  // assembly's own depth. Both are MODEL.dc.html:11641's rule read from the
  // modules it reads them from -- this page has no floor-thickness setting of
  // its own, and inventing one here would be a third number for a thing that
  // has just stopped having three. assemblyFor IS this page's one
  // level-assembly lookup, and its own comment says why there is exactly one.
  const floorRecord = (loop, levelId, homeView, { garage = false } = {}) => {
    const LA = window.DraftLevelAssembly;
    const slab = homeView === 'foundation';
    return {
      id: newDrawingItemId('floor'),
      points: loop.map(point => ({ x: point.x, y: 0, z: point.z })),
      levelId,
      view: homeView,
      structure: slab ? 'slab' : 'floor',
      garage,
      slopeInPerFt: 0,
      thickness: slab
        ? assemblyFor(levelId).slabThicknessIn / 12
        : LA.DEFAULT_FLOOR_THICKNESS_IN / 12,
      thickenedEdge: false,
      assembly: { ...LA.DEFAULT_FLOOR_ASSEMBLY },
    };
  };

  const commitFloor = (given = null) => {
    const loop = (given || floorCorners).slice();
    if (loop.length < 3) return null;
    // A CROSSED LOOP ENCLOSES NO AREA -- the same refusal the outline makes
    // on this page, through the same module. The pending corners are KEPT on a
    // refusal so the drafter can move the last one rather than retrace the room.
    //
    // AND THIS IS AN ADDITION, NOT PARITY, which is worth saying plainly: the
    // old page's _finishFloor checks the corner COUNT and nothing else, so a
    // bowtie drawn there commits and renders as two triangles with a fill that
    // fights itself. The outline tool here already refuses one, and a page
    // where the same gesture is legal for a guide and illegal for structure
    // would be teaching two rules for one motion.
    if (window.DraftGeometry2D.selfIntersects(window.DraftGeometry2D.flattenLoop(loop))) {
      sayOnStrip('That floor crosses itself, so it encloses no area.');
      return null;
    }
    const LV = window.DraftLayerViews;
    const LA = window.DraftLevelAssembly;
    const { levelId, viewId } = onActiveLevel();
    // WHERE IT SAVES IS NOT WHERE IT WAS DRAWN, and layer-views.js owns that
    // rule. The surprising half is the second clause: a level that HAS a
    // foundation set puts its floor there whichever set the drafter was
    // looking at, because such a level's floor IS its foundation.
    const homeView = LV.floorHomeView(viewId, levelId);
    const slab = homeView === 'foundation';
    const floor = floorRecord(loop, levelId, homeView);
    // DECK off the FLOOR key: the drafter said so, whatever the walls say.
    // Never on a slab, as the FLOOR panel's TYPE chip is never offered there.
    const deck = floorChoice === 'deck' && !slab;
    if (deck) floor.deck = true;
    if (!Array.isArray(drawing.floors)) drawing.floors = [];
    drawing.floors.push(floor);
    undoStack.push({ kind: 'add-item', list: drawing.floors, item: floor });
    floorCorners = [];
    markLoopClosed(loop[0]);
    // THE TOOL STAYS UP for the next floor (Movie, 25 Oct), as SHAPE's does.
    // THE MESSAGE HAS TO SAY WHERE IT WENT WHEN IT WENT SOMEWHERE ELSE.
    // floorHomeView's second clause files a floor drawn on FOUNDATION's WALLS
    // plan onto the FOUNDATION set, which is right -- and from the drafter's
    // seat it means the slab they just closed is nowhere on the sheet in front
    // of them. The old page softens that with a courtesy set (_courtesyFloorIds)
    // that keeps such a floor on screen until the layer set changes; this page
    // has no courtesy set and is not being given one on this rung, so it OWES
    // the drafter the sentence instead. A silent vanish is the one outcome
    // that reads as the tool having failed.
    const homeLabel = (LV.layerViewsForLevelId(levelId)
      .find(view => view.id === homeView) || {}).label || homeView;
    sayOnStrip(homeView === viewId
      ? (slab ? 'Slab drawn — it saves to S-SLAB.' : deck ? 'Deck drawn.' : 'Floor drawn.')
      : `${slab ? 'Slab' : 'Floor'} drawn — it belongs to ${homeLabel}, `
        + 'so it is not on this layer set.');
    markDirty();
    paint();
    return floor;
  };

  // ── PLACING A WINDOW OR A DOOR ───────────────────────────────────────────
  //
  // Movie, 18 Sep, asking for the bungalow's openings: "please windows and
  // doors into the bungalow and i'll change them if i need to afterwards".
  // The design's eleven arrived that day and this page had no way to change
  // them -- no gesture to add one, move one or take one out. This is the first
  // of the three.
  //
  // ONE PRESS ON A WALL, which is the old page's own gesture
  // (_handleFenestrationClick:15180) and the only one a finger can make
  // without a keyboard. The press picks the nearest wall within reach and the
  // opening lands centred on the point pressed, then slides to fit.
  //
  // THE TOOL STAYS ARMED. A house has a dozen windows and resting after each
  // would cost a trip to the tool column between every one -- the old page
  // stays armed for the same reason. This is the opposite choice from FLOOR
  // and OUTLINE, and the difference is that those two gestures END: a closed
  // loop is finished, an opening is one press and the next press is the next
  // window.
  //
  // OUT OF SCOPE HERE AND EACH ITS OWN THING, exactly as the old page's
  // handler splits them: stair openings (its `stairs` type), boneyard marks on
  // a master outline, and shaped holes cut into a floor or a roof.
  const FENESTRATION_PICK_PX = 18;   // MODEL.dc.html:2198's own pick distance

  // DOOR FIRST, because the old page's state opens on 'door' (:2912) and a
  // drafter switching pages should not find the tool set to something else.
  let fenestrationType = 'door';
  // WHICH CASEMENT THE NEXT WINDOW WILL BE. Movie, 22 Sep: *"the first one
  // SINGLE CASEMENT, this one DOUBLE CASEMENT"*. A door has none, so this is
  // read only while a window is the thing being placed.
  let fenestrationCasement = 'single';
  // WHICH DOOR THE NEXT DOOR WILL BE (Movie, 1 Oct): one entry of
  // geometry-2d's DOOR_CATALOG -- a type and a style together -- and which
  // way it opens. A GARDEN's window share is held beside it.
  let fenestrationDoor = 'ext-single';
  let doorHingeFlip = false;
  let doorSwingFlip = false;
  let gardenWindowFt = null;
  // A SIDELIGHT door's sides and light, picked BEFORE it is placed (jb, 28
  // Nov: "i think the DOOR SIDELIGHT only have one sidelight (not 2)" -- BOTH
  // SIDES was only offered once the door was down and picked).
  let sidelightSidesPick = 'latch';
  // An OPENING's head, picked before it is placed (jb, 8 Dec 2026).
  let openingArchPick = 'square';
  let sidelightLightFt = null;
  let openingPanelUp = false;
  let wallPanelUp = false;

  // ── WHAT THE NEXT OPENING WILL MEASURE ──────────────────────────────────
  //
  // A WIDTH PER TYPE, one sill, one head -- the old page's own shape
  // (:2925-2930). A door and a window are different sizes of thing, and a
  // drafter who sets a 5 ft window does not mean his next door to be 5 ft
  // wide. The sill and head belong to the WALL rather than to the opening, so
  // they are single numbers.
  //
  // SESSION STATE, NOT THE DRAWING'S. The old page keeps these in component
  // state and writes none of them to the file -- drawing-format.js has no
  // rule for any of them. A page that persisted them would invent a key the
  // other page ignores, and every save would differ from the last for no edit
  // the drafter made.
  //
  // THE DEFAULTS COME FROM geometry-2d.js, which is where the openings the
  // BONE deals get theirs. Typed here and hardcoded there, a drafter's 5 ft
  // window and a bone press would disagree about what a window is.
  const openingSizes = {
    door: window.DraftGeometry2D.DEFAULT_DOOR_WIDTH_FT,
    window: window.DraftGeometry2D.DEFAULT_WINDOW_WIDTH_FT,
  };
  // ── A WINDOW HEADS AT 7'-0", A DOOR AT 6'-8" ────────────────────────────
  //
  // Movie, 21 Sep: *"on windows the top of the window should be default
  // located 7ft high from the current level floor level (if the window changes
  // size the bottom changes)"*.
  //
  // PER TYPE, exactly as the WIDTH already is above: one shared head meant a
  // door drawn after a window inherited the window's, which was harmless while
  // both defaulted to 6'-8" and stops being so now that they differ.
  //
  // AND THE SILL FOLLOWS THE HEAD. It is 2'-10" now, not 2'-6" -- the same
  // 4'-2" window the app has always drawn, hung four inches higher. Derived
  // rather than typed, so the size stays one number in geometry-2d.js.
  const openingHeads = {
    door: window.DraftGeometry2D.DEFAULT_OPENING_HEAD_FT,
    window: window.DraftGeometry2D.DEFAULT_WINDOW_HEAD_FT,
  };
  const OPENING_WINDOW_HEIGHT_FT = window.DraftGeometry2D.DEFAULT_OPENING_HEAD_FT
    - window.DraftGeometry2D.DEFAULT_WINDOW_SILL_FT;
  let openingSill = Math.max(0,
    window.DraftGeometry2D.DEFAULT_WINDOW_HEAD_FT - OPENING_WINDOW_HEIGHT_FT);

  const openingWidthFt = (type = fenestrationType) =>
    openingSizes[type === 'window' ? 'window' : 'door'];

  // A SILL BELONGS TO A WINDOW. A door's is zero by construction -- it stands
  // on the floor -- which is the old page's rule at the point of writing the
  // record rather than a second number kept beside the first.
  const openingSillFt = (type = fenestrationType) => (type === 'door' ? 0 : openingSill);
  const openingHeadFt = (type = fenestrationType) =>
    openingHeads[type === 'window' ? 'window' : 'door'];

  const OPENING_TYPES = Object.freeze([['door', 'DOOR'], ['window', 'WINDOW']]);
  // THE FACES ARE SHORT AND THE ROW SAYS CASEMENT, so the two read together as
  // "CASEMENT: SINGLE | DOUBLE" in a rail that is 277px at its widest. The
  // VOCABULARY behind them is drawing-format.js's -- these are only what the
  // drafter sees.
  const CASEMENT_CHIPS = Object.freeze([['single', 'SINGLE'], ['double', 'DOUBLE'], ['triple', 'TRIPLE']]);

  // A TYPED DIMENSION, parsed by the app's own reader. formatters.js's
  // parseArchitecturalLength takes 3, 3', 3-6, 3'-6", 42" and the rest, and
  // answers {ok, inches} or {ok:false, error} -- so the field never has to
  // know what a valid dimension looks like, which is the whole reason that
  // parser is shared.
  //
  // COMMITTED ON BLUR AND ON ENTER, REVERTED ON A REFUSAL. A field left
  // holding text the page did not accept is a field lying about the state:
  // the next opening would come out the old size while the box said
  // otherwise. So a bad entry says why on the strip and the box goes back to
  // the number actually in force.
  // ── A DOOR OR WINDOW SIZE ON A METRIC DRAWING IS MILLIMETRES ───────────
  //
  // Movie, 1 Oct: *"is it possible to adjust the window and door / fixture
  // dimensions to metric / back to imperial?"* -- *"when the METRIC button
  // hit"*. The size boxes show 915 where they showed 3'-0", and a BARE NUMBER
  // typed into one means millimetres, the way a bare number means inches on
  // an imperial drawing. `m` reads metres; anything else -- 3'-0", 36" --
  // still goes to the imperial reader, so a drafter who thinks in feet is
  // never refused.
  //
  // Only the boxes that take inches on an imperial drawing (`inches: true`:
  // the door and window boxes). A wall or a floor keeps its feet.
  const metricSizes = () => drawing?.units === 'metric' && !!window.DraftFenLabels;
  const sizeText = ft => (metricSizes()
    ? `${window.DraftFenLabels.mmTo(ft, 5)} mm`
    : window.DraftFormatters.formatArchitecturalInches(ft * 12));
  const parseMetricSize = text => {
    const m = String(text ?? '').trim().match(/^(\d+(?:\.\d+)?)\s*(mm|m)?$/i);
    if (!m) return null;
    const mm = Number(m[1]) * (m[2] && m[2].toLowerCase() === 'm' ? 1000 : 1);
    if (!(mm > 0)) return { ok: false, error: `${text} is not a size.` };
    return { ok: true, inches: mm / 25.4 };
  };

  const propField = (label, valueFt, commit, redraw, { inches = false } = {}) => {
    const F = window.DraftFormatters;
    const metric = inches && metricSizes();
    const row = document.createElement('div');
    row.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'prop-field';
    input.dataset.propField = label.toLowerCase();
    // NULL IS "THEY DO NOT AGREE", which only a selection of several can be.
    // An empty box with a dash behind it says so; showing the first one's
    // number would be a claim about all of them, and typing over it is how
    // the drafter says "all of these, this".
    const shown = () => (valueFt == null ? ''
      : metric ? String(window.DraftFenLabels.mmTo(valueFt, 5))
        : F.formatArchitecturalInches(valueFt * 12));
    input.value = shown();
    if (valueFt == null) input.placeholder = '\u2014';
    input.setAttribute('aria-label', label);
    const apply = () => {
      // A disagreeing field left untouched is not an edit. Without this an
      // empty box would go through the parser on every blur and refuse,
      // putting an error on the strip for a drafter who typed nothing.
      if (valueFt == null && !input.value.trim()) return;
      // FEET FIRST, THE SAME AS EVERY OTHER BOX (Movie, 20 Oct: "make it the
      // same format as th other ones where it 1-6 or 0-18 would be the same.
      // (would need to type feet first before inches)"). Since 1 Oct a bare
      // number in a door or window box had been inches; it is feet again, so
      // 3 is 3'-0" here as in the LENGTH box, and 1-6, 0-18, 3' and 36" read
      // as they always did.
      //
      // A METRIC BOX LEFT AS IT WAS SHOWN IS NOT AN EDIT. It shows the size
      // to the nearest 5 mm, so committing it back would move a 36" window to
      // 915 mm -- 36.02" -- on every blur, a change nobody made.
      if (metric && input.value.trim() === shown()) return;
      // NOR IS AN IMPERIAL ONE (jb, 2 Dec 2026, OBJ / PROP while placing): a
      // box left as shown, blurred by a press on the NEXT box, used to commit
      // its own number back and rebuild the panel -- taking away the box just
      // pressed, so what was typed next went nowhere.
      if (valueFt != null && input.value.trim() === shown()) return;
      const parsed = (metric && parseMetricSize(input.value))
        || F.parseArchitecturalLength(input.value);
      if (!parsed.ok) {
        sayOnStrip(parsed.error);
        input.value = shown();
        return;
      }
      const refusal = commit(parsed.inches / 12);
      if (refusal) sayOnStrip(refusal);
      // REDRAWN FROM THE STATE EITHER WAY, so the box shows what is in force
      // rather than what was typed -- 3.5 comes back as 3'-6".
      redraw();
    };
    input.addEventListener('blur', apply);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); input.blur(); }
    });
    row.append(name, input);
    return row;
  };

  // The opening panel's own fields, which is what the above WAS until walls
  // needed the same row. Only the redraw differs: this panel knows its name.
  const openingField = (label, valueFt, commit) =>
    propField(label, valueFt, commit, showOpeningProps, { inches: true });

  // A LIST AS A DROPDOWN, for when the choices outgrow a row of chips -- the
  // door list is ten long and the rail is 277px.
  const propSelect = (label, options, current, pick) => {
    const row = document.createElement('div');
    row.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    const select = document.createElement('select');
    select.className = 'prop-field';
    select.dataset.propSelect = label.toLowerCase();
    select.setAttribute('aria-label', label);
    options.forEach(([id, face]) => {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = face;
      if (id === current) option.selected = true;
      select.append(option);
    });
    if (current == null) select.selectedIndex = -1;
    select.addEventListener('change', () => pick(select.value));
    row.append(name, select);
    return row;
  };

  // A catalog entry's sizes as chips. A garage door's carry a height, so
  // its faces read the way Movie marks one, in feet: 8W × 8H, 16W × 7H.
  // Every other door's are inches. No unit mark on either (Movie, 1 Oct: "the
  // user will understand what it represents without seeing the unit").
  const doorSizeKey = (entry, widthFt, headFt) => (entry.type === 'garage'
    ? `${widthFt}x${headFt}` : String(Math.round(widthFt * 12)));
  //
  // ON A METRIC DRAWING THE FACES ARE MILLIMETRES, the same numbers the tag
  // will print (fen-labels.js rounds both): 915, 4880W × 2440H. The KEYS stay
  // in the catalog's own units, since they name an entry and not a reading.
  const doorSizeChips = entry => {
    const FL = window.DraftFenLabels;
    const metric = drawing?.units === 'metric' && FL;
    return entry.sizes.map(size => (entry.type === 'garage'
      ? [`${size.widthFt}x${size.heightFt}`, metric
        ? `${FL.mmTo(size.widthFt, 10)}W × ${FL.mmTo(size.heightFt, 10)}H`
        : `${size.widthFt}W × ${size.heightFt}H`]
      : [String(Math.round(size * 12)),
        metric ? String(FL.mmTo(size, 5)) : String(Math.round(size * 12))]));
  };
  const doorSizeFromKey = (entry, key) => {
    if (entry.type === 'garage') {
      const size = entry.sizes.find(sz => `${sz.widthFt}x${sz.heightFt}` === key);
      return size ? { widthFt: size.widthFt, heightFt: size.heightFt } : null;
    }
    const inches = Number(key);
    return Number.isFinite(inches) && inches > 0 ? { widthFt: inches / 12 } : null;
  };

  // FLIP HINGE and FLIP SWING (Movie, 1 Oct: "switch door swing on the side
  // vs other side and then also outside vs inswing"). Two presses, four ways
  // a door can hang; the chip is lit while its flip is on.
  const doorHandRow = (hingeFlip, swingFlip, flip) => {
    const row = document.createElement('div');
    row.dataset.propRow = 'hand';
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = 'OPENS';
    const chips = document.createElement('div');
    chips.className = 'chip-row';
    [['hinge', 'FLIP HINGE', hingeFlip], ['swing', 'FLIP SWING', swingFlip]].forEach(([id, face, on]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sel-chip';
      btn.dataset.doorFlip = id;
      btn.textContent = face;
      btn.setAttribute('aria-pressed', String(on));
      btn.addEventListener('click', () => flip(id));
      chips.append(btn);
    });
    row.append(name, chips);
    return row;
  };

  // What a placed door carries of its kind: the brush's, when it is dusting
  // one, else the DOOR list's.
  const doorRecordFields = dusting => {
    if (dusting) {
      return {
        doorType: dusting.doorType ?? null,
        doorStyle: dusting.doorStyle || 'single',
        doorLeaf: dusting.doorLeaf && dusting.doorLeaf !== 'panel' ? dusting.doorLeaf : null,
        ...(dusting.doorStyle === 'garden' ? { gardenWindowWidth: dusting.gardenWindowWidth ?? null } : {}),
        ...(dusting.doorStyle === 'sidelight' ? { sidelightWidth: dusting.sidelightWidth ?? null,
          sidelightSides: dusting.sidelightSides || 'latch' } : {}),
        ...(dusting.doorStyle === 'opening' && dusting.archHead === 'round' ? { archHead: 'round' } : {}),
        ...(dusting.doorStyle === 'french' && dusting.oppositeSwing === true ? { oppositeSwing: true } : {}),
        hingeFlip: dusting.hingeFlip === true,
        swingFlip: dusting.swingFlip === true,
      };
    }
    const entry = window.DraftGeometry2D.DOOR_CATALOG.find(e => e.id === fenestrationDoor);
    if (!entry || entry.type === 'garage') return entry ? { garage: true } : {};
    return {
      doorType: entry.type,
      doorStyle: entry.style,
      doorLeaf: entry.leaf || null,
      ...(entry.look ? { look: { ...entry.look } } : {}),
      ...(entry.style === 'garden' ? { gardenWindowWidth: gardenWindowFt } : {}),
      ...(entry.style === 'sidelight' ? (() => {
        const p = window.DraftGeometry2D.sidelightPanelsFt({ width: openingSizes.door,
          sidelightWidth: sidelightLightFt, sidelightSides: sidelightSidesPick });
        return { sidelightWidth: p.lightFt, sidelightSides: p.sides };
      })() : {}),
      ...(entry.style === 'opening' && openingArchPick === 'round' ? { archHead: 'round' } : {}),
      ...(entry.oppositeSwing ? { oppositeSwing: true } : {}),
      hingeFlip: doorHingeFlip,
      swingFlip: doorSwingFlip,
    };
  };

  // ── THE WALL PANEL: WHICH SIDE OF THE LINE THE WALL GOES ─────────────
  //
  // Movie, 16 Oct: "allow the user to select the 'LEFT SIDE' CENTERLINE or
  // 'RIGHT SIDE' for placement of the actual wall, based on where the LINE
  // is positioned".
  //
  // HIS WORDS NAME THE BODY'S SIDE, read along the direction of travel (first
  // press to second): LEFT SIDE puts the wall on the drafter's left of the
  // line he draws. The record's `refLine` names the FACE the line is -- 'left'
  // means the line is the wall's left face, so the body lies to the RIGHT.
  // The two vocabularies are the same fact from opposite ends, and this table
  // is the one place they meet: a label here is a side, a value is a face.
  // The selection panel's row speaks the same words (REF_LINES) so a drafter
  // never meets both senses.
  //
  // STICKY, AND THE DRAWING'S: the pick is written to drawing.wallRefLine,
  // which every drawn wall reads (wallShape) and the save keeps. The ghost
  // body in hand follows it at once, through the same wallShape.
  const WALL_SIDES = [['right', 'LEFT SIDE'], ['center', 'CENTERLINE'], ['left', 'RIGHT SIDE']];
  // THE WALL TYPE, PICKED BEFORE DRAWING (Movie, 18 Oct: "under the WALL title
  // can we put the TYPE of WALL - 2x4, 2X6, 2X8, 11.25" (6"CORE) ICF 13.25
  // (8"CORE) ICF, 8" CONC" -- "so i can select a wall type / thickness before
  // drawing"). Sticky, and the drawing's, like the side: every wall drawn
  // after takes it.
  var WALL_PANEL_TYPES = [['stud_2x4', '2X4'], ['stud_2x6', '2X6'], ['stud_2x8', '2X8'],
    ['icf', '11 1/4" ICF (6" CORE)'], ['icf_13', '13 1/4" ICF (8" CORE)'], ['concrete_8', '8" CONC'],
    // jb, 16 Nov 2026: 8" concrete on the FOUNDATION plan, plus a 1/2" air
    // space and 2x6 batt wall on the BASEMENT plan (wall-types.js STOCK).
    ['wt_stock_conc8_bsmt', '8" CONC + 2X6 BSMT']];
  const wallSideNow = () => wallShape({}).refLine;
  const showWallProps = () => {
    const P = window.ModelProps;
    if (!P) return;
    const box = document.createElement('div');
    // THE TYPES THIS DRAWING MADE, and CREATE WALL TYPE (jb, 16 Nov 2026):
    // a type made here is the one the next wall is drawn in.
    const WTp = window.DraftWallTypes;
    const onFdn = typeof activeViewId === 'function' && activeViewId() === 'foundation';
    const made = (WTp.userWallTypesOf ? WTp.userWallTypesOf(drawing) : [])
      .filter(type => (type.kind === 'foundation') === onFdn)
      .map(type => [type.id, type.label]);
    const useType = id => {
      drawing.activeWallType = id;
      markDirty();
      showWallProps();
      paint();
    };
    // REGULAR WALLS FIRST, then FOUNDATION WALLS (jb, 16 Nov 2026): a made
    // type joins its own group.
    const isFdnId = id => (WTp.isFoundationWallType ? WTp.isFoundationWallType(id) : WTp.FOUNDATION_WALL_TYPE_IDS.includes(id));
    const offered = [...WALL_PANEL_TYPES, ...made];
    const typeRow = propRow('WALL TYPE', [...offered.filter(([id]) => !isFdnId(id)),
      ...offered.filter(([id]) => isFdnId(id)), ['create-wall-type', '+ CREATE WALL TYPE']],
      wallShape({}).wallType, id => {
        if (id === 'create-wall-type') {
          if (typeof openWallTypeCard === 'function') {
            openWallTypeCard({ kind: onFdn ? 'foundation' : 'floor', onMade: type => useType(type.id) });
          }
          return;
        }
        useType(id);
      });
    if (typeof groupWallTypeRow === 'function') groupWallTypeRow(typeRow);
    // Made types wear blue and edit from their own ✎ (model/20).
    if (typeof dressMadeTypeChips === 'function') dressMadeTypeChips(typeRow, () => { if (wallPanelUp) showWallProps(); });
    box.append(typeRow);
    box.append(propRow('WALL SIDE', WALL_SIDES, wallSideNow(), id => {
      drawing.wallRefLine = id;
      markDirty();
      showWallProps();
      paint();
    }));
    const note = document.createElement('div');
    note.className = 'props-title';
    note.dataset.wallSideNote = '';
    note.textContent = 'Which side of the line you draw the wall stands on, '
      + 'looking from the first press to the second. Along an inside face or an '
      + 'opening edge the wall takes the room side by itself.';
    box.append(note);
    P.set('WALL', box);
    wallPanelUp = true;
  };

  const showOpeningProps = () => {
    const P = window.ModelProps;
    if (!P) return;
    const F = window.DraftFormatters;
    const box = document.createElement('div');
    box.append(propRow('OPENING', OPENING_TYPES, fenestrationType, id => {
      fenestrationType = id;
      showOpeningProps();
    }));

    // ── PICKING A CASEMENT LOADS THE SIZE THAT TYPE COMES AT ───────────────
    //
    // Movie, 22 Sep: *"no size should stay the same (they can change it) ...
    // ya lets make that size default for that type"*. So this is the moment
    // the default applies -- on the way IN to placing one -- and the WIDTH and
    // SILL fields below still type straight over it afterwards.
    //
    // THE SILL IS DERIVED FROM THE HEAD, never carried. A double casement is
    // 3'-0" tall and heads at 7'-0" like every other window, so its sill is
    // 4'-0" BECAUSE of those two and not as a third number. That is the 21 Sep
    // ruling: the head is the datum and the bottom is what moves.
    if (fenestrationType === 'window') {
      box.append(propRow('CASEMENT', CASEMENT_CHIPS, fenestrationCasement, id => {
        fenestrationCasement = id;
        const size = window.DraftGeometry2D.casementSizeFt(id);
        openingSizes.window = size.widthFt;
        openingSill = Math.max(0, openingHeads.window - size.heightFt);
        showOpeningProps();
      }));
    }

    // ── THE DOOR: ONE LIST, THEN A SIZE, THEN WHICH WAY IT OPENS ──────────
    //
    // Movie, 1 Oct: "they won't need seperate categories when selecting the
    // door ... they can all be on big list", and the size rule -- "if the
    // STYLE changes the size should remain the same, if the TYPE changes the
    // size should go to default".
    if (fenestrationType === 'door') {
      const G = window.DraftGeometry2D;
      const entry = G.DOOR_CATALOG.find(e => e.id === fenestrationDoor) || G.DOOR_CATALOG[0];
      box.append(propSelect('DOOR', G.DOOR_CATALOG.map(e => [e.id, e.label]), entry.id, id => {
        const next = G.DOOR_CATALOG.find(e => e.id === id);
        if (!next) return;
        if (next.type !== entry.type) {
          openingSizes.door = next.defaultFt;
          openingHeads.door = next.defaultHeightFt || G.DEFAULT_OPENING_HEAD_FT;
        }
        // Into a SIDELIGHT the leaf keeps its width and the light goes beside it.
        if (next.style === 'sidelight' && entry.style !== 'sidelight' && next.type === entry.type) {
          sidelightLightFt = G.SIDELIGHT_DEFAULT_FT;
          openingSizes.door += (sidelightSidesPick === 'both' ? 2 : 1) * G.SIDELIGHT_DEFAULT_FT;
        }
        fenestrationDoor = id;
        gardenWindowFt = null;
        showOpeningProps();
      }));
      box.append(propRow('SIZE', doorSizeChips(entry), doorSizeKey(entry, openingSizes.door, openingHeads.door), key => {
        const size = doorSizeFromKey(entry, key);
        if (!size) return;
        openingSizes.door = size.widthFt;
        if (size.heightFt) openingHeads.door = size.heightFt;
        gardenWindowFt = null;
        showOpeningProps();
      }));
      if (entry.style === 'garden') {
        const split = G.gardenSplitFt({ width: openingSizes.door, gardenWindowWidth: gardenWindowFt });
        box.append(openingField('DOOR WIDTH', split.doorFt, feet => {
          if (!(feet > 0)) return 'The door needs a width greater than zero.';
          gardenWindowFt = split.windowFt;
          openingSizes.door = feet + split.windowFt;
          return null;
        }));
        box.append(openingField('WINDOW WIDTH', split.windowFt, feet => {
          if (!(feet > 0)) return 'The window needs a width greater than zero.';
          gardenWindowFt = feet;
          openingSizes.door = split.doorFt + feet;
          return null;
        }));
      }
      // SIDELIGHT: one side or BOTH, and the leaf and light widths, here
      // before it is placed, the same three the placed door's PROPERTIES has.
      // The leaf keeps its width as lights are added or taken away.
      if (entry.style === 'sidelight') {
        const p = G.sidelightPanelsFt({ width: openingSizes.door, sidelightWidth: sidelightLightFt,
          sidelightSides: sidelightSidesPick });
        const count = sides => (sides === 'both' ? 2 : 1);
        box.append(propSelect('SIDELIGHT', [['latch', 'LATCH SIDE'], ['hinge', 'HINGE SIDE'], ['both', 'BOTH SIDES']],
          p.sides, sides => {
            sidelightSidesPick = sides;
            sidelightLightFt = p.lightFt;
            openingSizes.door = p.doorFt + count(sides) * p.lightFt;
            showOpeningProps();
          }));
        box.append(openingField('DOOR WIDTH', p.doorFt, feet => {
          if (!(feet >= 1)) return 'The door needs a width of a foot or more.';
          sidelightLightFt = p.lightFt;
          openingSizes.door = feet + count(p.sides) * p.lightFt;
          return null;
        }));
        box.append(openingField('LIGHT WIDTH', p.lightFt, feet => {
          if (!(feet > 0)) return 'The light needs a width greater than zero.';
          sidelightLightFt = feet;
          openingSizes.door = p.doorFt + count(p.sides) * feet;
          return null;
        }));
      }
      if (entry.style === 'opening') {
        box.append(propRow('ARCH', [['square', 'SQUARE'], ['round', 'ROUNDED']], openingArchPick, id => {
          openingArchPick = id === 'round' ? 'round' : 'square';
          showOpeningProps();
        }));
      }
      if (entry.type !== 'garage' && entry.style !== 'opening') {
        box.append(doorHandRow(doorHingeFlip, doorSwingFlip, which => {
          if (which === 'hinge') doorHingeFlip = !doorHingeFlip;
          else doorSwingFlip = !doorSwingFlip;
          showOpeningProps();
        }));
      }
    }

    // WIDTH IS PER TYPE, so the field edits the one the drafter is holding.
    box.append(openingField('WIDTH', openingWidthFt(), feet => {
      if (!(feet > 0)) return 'An opening needs a width greater than zero.';
      openingSizes[fenestrationType === 'window' ? 'window' : 'door'] = feet;
      return null;
    }));

    // NO SILL FIELD ON A DOOR, because a door has no sill to set -- it stands
    // on the floor. Offering a box that the record then ignores would be the
    // panel telling the drafter something about the page that is not true.
    if (fenestrationType === 'window') {
      box.append(openingField('SILL', openingSill, feet => {
        if (feet < 0) return 'A sill cannot be below the floor.';
        if (feet >= openingHeadFt()) {
          return `A sill at ${sizeText(feet)} is not `
            + `below the head at ${sizeText(openingHeadFt())}.`;
        }
        openingSill = feet;
        return null;
      }));
    }

    box.append(openingField('HEAD', openingHeadFt(), feet => {
      // THE HEAD MUST STAND ABOVE THE SILL IT IS PAIRED WITH, and the pairing
      // is per type: a door's sill is zero whatever the window's is, so the
      // comparison asks openingSillFt rather than the stored window number.
      const sill = openingSillFt();
      if (!(feet > sill)) {
        return `A head at ${sizeText(feet)} is not `
          + `above the sill at ${sizeText(sill)}.`;
      }
      openingHeads[fenestrationType === 'window' ? 'window' : 'door'] = feet;
      return null;
    }));

    // WHAT THE NEXT PRESS WILL MAKE, spelled out -- kept now that the numbers
    // are typeable, because the fields show three values separately and this
    // is the one line that says what they add up to.
    const note = document.createElement('div');
    note.className = 'props-title';
    note.dataset.openingNote = '';
    const doorName = fenestrationType === 'door'
      ? `${(window.DraftGeometry2D.DOOR_CATALOG.find(e => e.id === fenestrationDoor) || {}).label || 'DOOR'} ` : '';
    note.textContent = `${doorName}${sizeText(openingWidthFt())} WIDE, `
      + `SILL ${sizeText(openingSillFt())}, `
      + `HEAD ${sizeText(openingHeadFt())}`;
    box.append(note);
    P.set('FENESTRATION', box);
    openingPanelUp = true;
  };

  // The wall nearest the press, with how far along it the press landed.
  // SEPARATE FROM wallAt(), which uses the SELECT grab distance: this one is
  // the old page's 18px fenestration pick, and the two numbers are different
  // there for a reason -- an opening is aimed at a wall FACE, a selection at a
  // wall LINE.
  const wallForOpening = worldPt => {
    const G = window.DraftGeometry2D;
    const thresh = FENESTRATION_PICK_PX / view.scale;
    let best = null, bestD = thresh;
    walls().forEach(wall => {
      if (!wall.start || !wall.end) return;
      const { d, t } = G.pointToSegment(worldPt, wall);
      if (d < bestD) { bestD = d; best = { wall, t }; }
    });
    return best;
  };

  // ── THE FIXTURE TOOL ─────────────────────────────────────────────────────
  //
  // WHY THIS PAGE DID NOT HAVE ONE, and it is not that nobody got to it. The
  // page has DRAWN fixtures since fixture-geometry.js landed and carries them
  // through save untouched, so a kitchen drawn on MODEL.dc.html opens here
  // correctly and simply cannot be added to. That is a quiet gap: nothing
  // looks broken, the drawing is right, and the tool key was already on the
  // column -- enabled on the drafting board, arming `activeTool = 'fixture'`
  // -- with no gesture reading it. Pressing it did nothing at all.
  //
  // FIT-OUT is what forced it. A kitchen is roughly seven fixtures and a
  // cabinet is one, so a CABINET cannot be an assembly until a cabinet can be
  // placed. See RD-DOCUMENTS/ORDER-tiers-of-assembly.md.
  //
  // NOTHING BELOW IS NEW MATHS. The old page's _fixturePlacement composed two
  // private helpers (_distToLineSeg, _wallFrame); both are shared modules now,
  // so this is `pointToSegment` and `wallFrame` called in order. The catalogue
  // is fixture-kinds.js, which is the old page's array moved rather than
  // retyped.
  const FIXTURE_PICK_PX = 30;          // MODEL.dc.html:2200, the same grab zone
  // ONE LAYER FOR ALL OF IT: cabinets and vanities ride A-FIXT with the sink
  // in them, since a thing cannot sit on two layers
  // (Movie, 1 Oct: "maybe we only need A-FIXT and the CASE stuff can go in there").
  const FIXTURE_LAYER = 'A-FIXT';

  // Which catalogue entry the tool is holding, and -- for the three kinds that
  // take two clicks -- where the first one landed.
  let fixtureKindId = 'cabinet';
  let fixtureRunStart = null;          // { wallId, along, side }
  let syncFixturePanel = () => {};
  let pressFixtureKey = null;          // set with the fixture chips (model/15)

  // ── THE NEXT ONE'S SIZE, PER KIND (jb, 2 Dec 2026: "show the OBJ PROP of
  // what will be placed so i can change it if i need to as i go") ──────────
  // A WIDTH or DEPTH typed into the FIXTURE tool's panel before a press is
  // held here for that kind and every press after it takes it, until it is
  // changed again, RESET, or the page reloads -- session state, like the
  // door and window sizes above, never written to the file. Pieces already
  // placed are not touched: picking one is how that one changes.
  const fixtureNextSizes = {};
  let refreshFixtureToolPanel = () => {};
  const fixtureKind = () => {
    const kind = window.DraftFixtureKinds.kindFor(fixtureKindId);
    const own = kind && fixtureNextSizes[kind.id];
    return own ? { ...kind, ...own } : kind;
  };

  // THE WALL UNDER THE PRESS, plus where along it and WHICH FACE.
  //
  // `side` is the half of the wall the cursor is on, measured across the
  // wall's own frame rather than in world space -- so it stays correct for a
  // wall drawn right-to-left, and for a `refLine` that puts the centreline off
  // the middle. The old page compared against the frame's mid-offset for
  // exactly that reason and this keeps the comparison rather than simplifying
  // it to a sign test, which would be wrong for a left- or right-referenced
  // wall.
  // THE REACH IS THE FIXTURE'S OWN DEPTH as well as the grab zone (Movie,
  // 19 Oct: "i can't insert WASHER or DRYER"). A drafter presses where the
  // machine will STAND, which for a 27" washer is over a foot off the wall's
  // centreline -- and at the zoom a room is drawn at, 30px is about a foot and
  // a half, so the press read as "near no wall" however close to the wall it
  // looked. `reachFt` is measured from the centreline: the depth plus half a
  // thick wall.
  const fixturePlacement = (worldPt, reachFt = 0) => {
    const G = window.DraftGeometry2D;
    const FG = window.DraftFixtureGeometry;
    if (!G || !FG) return null;
    const thresh = Math.max(FIXTURE_PICK_PX / view.scale, reachFt);
    let best = null, bestD = thresh;
    fixtureWallsHere().forEach(wall => {
      if (!wall.start || !wall.end) return;
      const { d, t } = G.pointToSegment(worldPt, wall);
      if (d < bestD) { bestD = d; best = { wall, t }; }
    });
    if (!best) return null;
    const frame = FG.wallFrame(best.wall);
    if (!frame) return null;
    const relX = worldPt.x - best.wall.start.x;
    const relZ = worldPt.z - best.wall.start.z;
    const across = relX * frame.nx + relZ * frame.nz;
    return {
      wall: best.wall,
      frame,
      along: best.t * frame.len,
      side: across >= (frame.startOff + frame.endOff) / 2 ? 1 : -1,
    };
  };

  // ONE BUILDER, so a run and a single click cannot file two different record
  // shapes -- the lesson placeOpening states one screen up, and the reason the
  // brush's press goes through it rather than minting its own.
  //
  // THE HOST WALL'S LEVEL AND VIEW, for placeOpening's reason: a fixture sits
  // against a wall and belongs wherever that wall is drawn. Filing it under
  // whatever the drafter happens to have open would hide it from its own wall.
  //
  // `layer` is written here even though drawing-format.js can derive it from
  // the kind, because this page has no serializer between the push and the
  // file: a record that is only right after a reload is a file that is wrong
  // until then.
  // THE HALF INCH OFF A CROSSING WALL (fixture-geometry settleWallGaps):
  // every piece, or run of pieces, an end of which meets a crossing wall
  // slides to stand exactly WALL_GAP_FT off its face. What moved, as 'props'
  // undo edits for the caller to fold into its own step.
  const settleFixtureGaps = () => {
    const FG = window.DraftFixtureGeometry;
    if (!FG?.settleWallGaps || !drawing) return [];
    return FG.settleWallGaps(drawing.walls || [], drawing.fixtures || []).map(({ fixture, offset }) => {
      const before = { ...fixture };
      fixture.offset = offset;
      return { item: fixture, before };
    });
  };
  // THE TOILET'S 36" BOX (jb, 5 Dec 2026: "you can grow them to 36""): each
  // toilet narrower than that grows about its middle as far as what stands
  // beside it allows (fixture-geometry growToilets). `only` limits it to
  // those records. Returns the 'props' edits.
  const growToiletBoxes = (only = null) => {
    const FG = window.DraftFixtureGeometry;
    if (!FG?.growToilets || !drawing) return [];
    const list = drawing.fixtures || [];
    return FG.growToilets(drawing.walls || [], list)
      .filter(({ fixture }) => !only || only.includes(fixture))
      .map(({ fixture, width }) => {
        const before = { ...fixture };
        fixture.width = width;
        return { item: fixture, before };
      });
  };
  // ── A FIREPLACE AND AN OPENING DO NOT SHARE A STRETCH OF WALL ──────────
  //
  // jb, 28 Nov 2026, from the audit of the fireplace: one pressed on to the
  // window wall right where a W 30 X 42 was went down, and the plan blanked
  // the window out under it (the set-in fireplace knocks its wall out) while
  // the elevation still showed it. "All three, one PR each" -- the fireplace
  // is refused there with a note, whichever of the two comes second: the
  // fireplace pressed or slid on to an opening, or a door or window pressed
  // on to a fireplace. Both are kept by their middle (`offset`) and width
  // along the same wall.
  const overlapAlong = (a, b) => Math.abs((Number(a.offset) || 0) - (Number(b.offset) || 0))
    < ((Number(a.width) || 0) + (Number(b.width) || 0)) / 2 - 1e-6;
  const openingsUnderFireplace = fp => (fp && fp.kind === 'fireplace' && fp.wallId != null
    ? (drawing.fenestrations || []).filter(o => o && String(o.wallId) === String(fp.wallId) && overlapAlong(o, fp))
    : []);
  const fireplacesOverOpening = (wallId, offset, width) => (drawing.fixtures || []).filter(f => f
    && f.kind === 'fireplace' && f.wallId != null && String(f.wallId) === String(wallId) && overlapAlong(f, { offset, width }));
  const openingWords = o => `${o.type === 'door' ? 'door' : 'window'}`
    + ` (${window.DraftFormatters.formatArchitecturalInches((Number(o.width) || 0) * 12)} wide)`;
  // A NEW ISLAND'S COUNTER AND PONY WALL (jb, 1 Dec 2026): 1" overhang
  // back and ends, the 2x4 behind the cabinet, 13 1/2" past it -- 42" deep.
  const newIslandKeys = id => (id !== 'island' ? {} : {
    overhang: { ...window.DraftFixtureGeometry.ISLAND_DEFAULT_OVERHANG }, kneeWall: true });
  // A NEW PANTRY SHELF STANDS ON ITS OWN 3/4" SIDES (jb, 2 Dec 2026: "put
  // in 3/4" sides that go down to the floor at the end permenantly (even
  // when its up against the wall", then "put the sides in by default but
  // allow the user to remove them"). Both on when it goes in, even at a
  // wall -- they carry the shelves -- and LEFT / RIGHT PANEL in OBJ / PROP
  // take either off. Pantries already drawn keep what they had.
  const newBuiltInKeys = id => (id !== 'pantryshelf' ? {} : { panelL: true, panelR: true });
  const addFixture = (kind, wall, props) => {
    const record = {
      id: newDrawingItemId('fixture'),
      wallId: wall.id,
      levelId: wall.levelId,
      view: wall.view || 'plan',
      kind: kind.id,
      layer: FIXTURE_LAYER,
      depth: kind.depthFt,
      ...newIslandKeys(kind.id),
      ...newBuiltInKeys(kind.id),
      ...props,
    };
    if (!Array.isArray(drawing.fixtures)) drawing.fixtures = [];
    drawing.fixtures.push(record);
    undoStack.push({ kind: 'add-item', list: drawing.fixtures, item: record });
    // PRESSED INTO A CORNER, IT STANDS ITS HALF INCH OFF THE OTHER WALL. Its
    // own move is part of the add; any other piece its run carried is a
    // second step, which the add's UNDO follows.
    const moved = settleFixtureGaps().filter(e => e.item !== record);
    if (moved.length) undoStack.push({ kind: 'props', edits: moved });
    sayOnStrip(`${kind.label} placed on ${record.layer} — it rides the wall it sits against.`);
    markDirty();
    paint();
    return record;
  };

  // A run is TWO presses along ONE FACE of ONE wall, and the pair sets the
  // width. Moving to another wall or round to the other face does not fail --
  // it RESTARTS, because a drafter who has changed wall has plainly changed
  // their mind, and an error there would make them press twice to do what one
  // press says.
  // CASEWORK LANDS ON THE HALF FOOT while the 1 FT light is lit, measured
  // from the NEARER corner of the wall the cabinet backs onto, so a run can
  // always sit flush in a corner whatever the wall's length. Movie, 16 Oct:
  // "for the CABINETS we allow those to shift extra to 6" scale so we could
  // have 1ft, 18" 24" 30" 36" 42" 48"". Both presses on the grain means the
  // width is on it too. Casework only (a closet is its own table), and the
  // light off places the press where the hand put it.
  const caseworkAlong = (kind, placement) => {
    if (!footOn || !kind.casework) return placement.along;
    const len = placement.frame.len;
    const datum = placement.along <= len / 2 ? 0 : len;
    // At 1" the light is finer than the half foot, and casework goes with it.
    const grain = Math.min(0.5, footStepFt());
    const onGrain = datum + Math.round((placement.along - datum) / grain) * grain;
    return Math.max(0, Math.min(len, onGrain));
  };
  // ── A SHELF OR ROD IN A SMALL CLOSET (jb, 1 Dec 2026: "i'm having a hard
  // time getting the shelf and rods in this closet, can you adjust the rules
  // make it easier to place") ─────────────────────────────────────────────
  // In a closet two or three feet deep every press is near two or three
  // walls, and the first press, taken alone, often took a side wall: the
  // second press then read as a new wall (the run restarted) or as a few
  // inches along the side wall ("Runs need at least 6""). So the SECOND
  // press of a shelf or rod decides the wall from BOTH presses: the wall
  // the line between them runs along (within 30 degrees), both presses in
  // front of the same face and within the piece's reach, the nearest such
  // wall. Each press goes square on to it, even a little past its end, and
  // builtInRunEnds then takes the ends to the side walls' faces.
  // { start, placement } for fixtureRunPress, or null to read the press as before.
  const RUN_ALONG_COS = Math.cos(Math.PI / 6);
  const builtInRunPlacement = (p0, p1, reach) => {
    const FG = window.DraftFixtureGeometry;
    const dx = p1.x - p0.x, dz = p1.z - p0.z;
    const L = Math.hypot(dx, dz);
    if (L < 0.25) return null;
    let best = null;
    fixtureWallsHere().forEach(wall => {
      if (!wall.start || !wall.end) return;
      const frame = FG.wallFrame(wall);
      if (!frame) return;
      if (Math.abs(dx * frame.ux + dz * frame.uz) / L < RUN_ALONG_COS) return;
      const local = p => ({
        along: (p.x - wall.start.x) * frame.ux + (p.z - wall.start.z) * frame.uz,
        across: (p.x - wall.start.x) * frame.nx + (p.z - wall.start.z) * frame.nz,
      });
      const a = local(p0), b = local(p1);
      const mid = (frame.startOff + frame.endOff) / 2;
      const side = a.across >= mid ? 1 : -1;
      if ((b.across >= mid ? 1 : -1) !== side) return;
      const face = side === 1 ? frame.endOff : frame.startOff;
      const offA = side * (a.across - face), offB = side * (b.across - face);
      if (offA < -0.05 || offB < -0.05 || offA > reach || offB > reach) return;
      const OVER = 1;
      if (Math.max(a.along, b.along) < -OVER || Math.min(a.along, b.along) > frame.len + OVER) return;
      if (Math.min(a.along, b.along) < -OVER && Math.max(a.along, b.along) > frame.len + OVER) return;
      const score = offA + offB;
      if (!best || score < best.score) best = { score, wall, frame, a, b, side };
    });
    if (!best) return null;
    const clamp = v => Math.max(0, Math.min(best.frame.len, v));
    return {
      start: { wallId: best.wall.id, along: clamp(best.a.along), side: best.side, pt: p0 },
      placement: { wall: best.wall, frame: best.frame, along: clamp(best.b.along), side: best.side },
    };
  };
  const fixtureRunPress = (kind, placement, pt = null) => {
    const start = fixtureRunStart;
    const along = caseworkAlong(kind, placement);
    if (!start || start.wallId !== placement.wall.id || start.side !== placement.side) {
      fixtureRunStart = { wallId: placement.wall.id, along, side: placement.side, pt };
      sayOnStrip(start
        ? `New ${start.wallId !== placement.wall.id ? 'wall' : 'face'} — the `
          + `${kind.label.toLowerCase()} run restarted: press the other end.`
        : `Press the other end of the ${kind.label.toLowerCase()} run along the wall.`);
      paint();
      return null;
    }
    const width = Math.abs(along - start.along);
    // THE CLOSET ASKS THE DOOR TABLE, not a number chosen here. closets.js
    // picks from the DD/D ladder and answers nothing below a D18, so "too
    // narrow" is its verdict rather than this page's guess at one.
    if (kind.id === 'closet' && !window.DraftClosets.doorFor(width)) {
      sayOnStrip('Too narrow for a closet — the smallest door is a D18: press the other end farther along.');
      return null;
    }
    if (width < 0.5) {
      sayOnStrip('Runs need at least 6" — press the other end farther along the wall.');
      return null;
    }
    fixtureRunStart = null;
    // A BUILT-IN'S ENDS RUN TO THE SIDE WALLS within a foot of them (jb, 29
    // Nov 2026): fixture-geometry.js builtInRunEnds.
    const FGb = window.DraftFixtureGeometry;
    if (FGb?.isBuiltIn?.(kind.id) && FGb.builtInRunEnds) {
      const [lo, hi] = FGb.builtInRunEnds(fixtureWallsHere(), placement.wall,
        Math.min(along, start.along), Math.max(along, start.along), undefined, start.side);
      return addFixture(kind, placement.wall, { offset: (lo + hi) / 2, width: hi - lo, side: start.side });
    }
    return addFixture(kind, placement.wall, {
      offset: (along + start.along) / 2, width, side: start.side,
    });
  };

  // ── THE DEFAULT WASHROOMS (Movie, 9 Oct) ──────────────────────────────────
  //
  // "make some 'default' washrooms i can select and add to the plan": WC 1
  // and WC 2 (once BATH A and B), Movie's own, and the North Point suites'
  // WC BF1 to BF5 with their closets and laundry (washroom-presets.js holds
  // what they are). Picked on the FIXTURE tool's BATH row, the whole room
  // follows the cursor -- [ and ] turn it a quarter, F mirrors it, Esc puts
  // it down -- and a press drops it: its walls, its doors, the tub, toilet
  // and vanity, the tile coming with them because a toilet stands in the room.
  //
  // THE TUB END JOINS THE HOUSE. Within 18" of the exterior wall it slides
  // flush and draws no wall of its own there -- the tub sits on the house's
  // wall ("when the bathroom is against the exterior wall it should join up
  // like this"); anywhere else that end is a 3 1/2" partition.
  //
  // ONE ASSEMBLY, ONE UNDO. The room's walls are filed as an assembly named
  // for the bath, so it moves as one; UNGROUP breaks it into pieces to edit
  // and ASSEMBLY puts a new arrangement back together (Movie: "BREAK the
  // kitchen into pieces, add new pieces or delete pieces and ASSEMBLY the
  // kitchen in new configuration"). Fixtures and the door ride their walls.
  let washroomPreset = null;           // a washroom-presets.js id, or null
  let washroomTurn = 0;                // degrees, quarter turns
  let washroomFlip = false;

  // The exterior is the house outline's walls: a wall with both ends on it.
  // A storey with no outline yet falls back to the thick walls, which is what
  // an exterior is on every house this page builds.
  const washroomExteriorWalls = () => {
    const FG = window.DraftFixtureGeometry;
    const G = window.DraftGeometry2D;
    const { levelId } = onActiveLevel();
    const outline = window.DraftBuildingBodies?.houseOutlineOn(drawing, levelId);
    const pts = outline && Array.isArray(outline.points) ? outline.points : null;
    const onOutline = pt => pts && pts.some((a, i) => {
      const b = pts[(i + 1) % pts.length];
      return G.pointToSegment(pt, { start: a, end: b }).d < 0.6;
    });
    return walls().filter(wall => {
      if (!wall.start || !wall.end) return false;
      if (pts) return onOutline(wall.start) && onOutline(wall.end);
      return (FG.wallFrame(wall)?.totalFt || 0) >= 5.4 / 12;
    });
  };

  // WC 1 AND WC 2 GO INTO A CORNER OF WALLS ALREADY DRAWN (jb, 5 Dec 2026),
  // fixtures and the 2x6 only (washroom-presets.js placeInCorner). TAB makes
  // the bathroom 6" longer and its vanity 6" wider, 24" up to 60"; SHIFT+TAB
  // the other way. The size picked stays for the next one.
  let washroomVanityIn = 24;
  const washroomIsCorner = () => !!window.DraftWashroomPresets?.isCorner?.(washroomPreset);
  const washroomCornerPlacement = at => {
    const WP = window.DraftWashroomPresets;
    const KP = window.DraftKitchenPresets;
    const FG = window.DraftFixtureGeometry;
    if (!WP || !KP || !FG || !washroomPreset || !at) return null;
    // Hosted on this plan's own walls; on the BASEMENT the foundation walls
    // under them still stop the room (fixtureWallsHere).
    const corner = KP.findCorner(walls(), at, FG);
    if (!corner) return null;
    return WP.placeInCorner(washroomPreset, corner, {
      flip: washroomFlip, vanityIn: washroomVanityIn, walls: fixtureWallsHere(), FG,
    });
  };
  // IN OPEN FLOOR, THE SAME PIECES AS ONE UNIT, NO WALLS (jb, 9 Dec 2026:
  // "don't put the walls in just let me place the WC1 /WC2 as a UNIT and
  // then i will move it to the area with walls and adjust the size if
  // needed"). Laid out against two stand-in walls meeting at a corner, the
  // cursor at the bath's middle and [ ] turning it; the pieces are then
  // filed free on the floor (no wall) and WC 1's 2x6 as a wall of its own.
  const washroomFreePlacement = at => {
    const WP = window.DraftWashroomPresets;
    const KP = window.DraftKitchenPresets;
    const FG = window.DraftFixtureGeometry;
    if (!WP || !KP || !FG || !washroomPreset || !at) return null;
    const { levelId, viewId } = onActiveLevel();
    const t = (washroomTurn * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
    const P = (x, z) => ({ x: at.x + c * x - s * z, y: 0, z: at.z + s * x + c * z });
    // The bath's size (F swaps which way is which), with the corner at its
    // top right and the cursor in its middle.
    const longFt = (30.5 + 36 + washroomVanityIn) / 12;
    const acrossFt = ((WP.PRESETS[washroomPreset].corner.chase ? 5.5 : 0) + 60.5) / 12;
    const [wide, deep] = washroomFlip ? [longFt, acrossFt] : [acrossFt, longFt];
    const cx = wide / 2, cz = -deep / 2;
    const corner = P(cx, cz);
    const L = 14;
    const stand = (key, end, refLine) => ({
      id: `washroom-free-${key}`, start: corner, end, levelId, view: wallHomeView(viewId),
      wallType: 'stud_2x4', refLine,
    });
    const standIns = [stand('top', P(cx - L, cz), 'left'), stand('side', P(cx, cz + L), 'right')];
    const found = KP.findCorner(standIns, P(cx - 1, cz + 1), FG);
    if (!found) return null;
    const room = WP.placeInCorner(washroomPreset, found, {
      flip: washroomFlip, vanityIn: washroomVanityIn, walls: standIns, FG,
    });
    return room && !room.refused ? { ...room, free: true, standIns } : null;
  };
  const washroomSizeWords = () => {
    const WP = window.DraftWashroomPresets;
    const name = WP?.PRESETS[washroomPreset]?.name || 'WC';
    const fmt = window.DraftFormatters?.formatArchitecturalInches;
    const long = 30.5 + 36 + washroomVanityIn;
    return `${name}: ${washroomVanityIn}" vanity, ${fmt ? fmt(long) : `${long}"`} long`
      + ' — press in a corner of the room: tub on one wall, toilet and vanity on the other'
      + ' (in open floor it drops free as one unit to move in after). TAB 6" longer, SHIFT+TAB shorter,'
      + ' F swaps the walls, [ ] turn, Esc to put it down.';
  };
  const stepWashroomVanity = step => {
    const WP = window.DraftWashroomPresets;
    const sizes = WP?.vanitySizes ? WP.vanitySizes() : [24, 30, 36, 42, 48, 54, 60];
    const i = sizes.indexOf(washroomVanityIn);
    const n = sizes.length;
    washroomVanityIn = sizes[(((i < 0 ? 0 : i) + step) % n + n) % n];
    sayOnStrip(washroomSizeWords());
  };

  const washroomPlacement = at => {
    const WP = window.DraftWashroomPresets;
    const FG = window.DraftFixtureGeometry;
    if (!WP || !FG || !washroomPreset || !at) return null;
    // WC 1 / WC 2: INTO A CORNER, OR FREE AS ONE UNIT IN OPEN FLOOR (jb,
    // 9 Dec 2026: "the WC1 and WC2 aren't placing").
    if (washroomIsCorner()) return washroomCornerPlacement(at) || washroomFreePlacement(at);
    const pose = { at: { x: at.x, z: at.z }, angleDeg: washroomTurn, flip: washroomFlip };
    const snap = WP.snapToExterior(washroomPreset, pose, washroomExteriorWalls(),
      wall => FG.wallFrame(wall));
    return WP.place(washroomPreset, { ...pose, ...(snap ? { at: snap.at, ext: snap.ext } : {}) });
  };

  // THE MINI REGISTRATION POINT a kitchen or a bath carries (Movie, 28 Oct:
  // "the intersection at the corner of the kitchen would be the 'mini'
  // registration point so a user can position the placement in the larger
  // model precisely"). Kept as a distance along one of its own walls, so it
  // rides every move, turn and stretch of that wall without a second copy
  // of the point to fall out of step.
  const registrationOn = (ownWalls, pt) => {
    if (!pt) return null;
    for (const wall of ownWalls || []) {
      const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z, len = Math.hypot(dx, dz);
      if (len < 1e-9) continue;
      const along = ((pt.x - wall.start.x) * dx + (pt.z - wall.start.z) * dz) / len;
      const off = Math.abs((pt.x - wall.start.x) * dz - (pt.z - wall.start.z) * dx) / len;
      if (off < 1e-6 && along > -1e-6 && along < len + 1e-6) {
        return { registration: { wallId: wall.id, along: Math.max(0, Math.min(len, along)) } };
      }
    }
    return null;
  };
  const registrationPoint = group => {
    const reg = group && group.registration;
    const wall = reg && walls().find(w => String(w.id) === String(reg.wallId));
    if (!wall || !wall.start || !wall.end) return null;
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z, len = Math.hypot(dx, dz);
    if (len < 1e-9) return null;
    const t = Math.max(0, Math.min(len, Number(reg.along) || 0)) / len;
    return { x: wall.start.x + dx * t, z: wall.start.z + dz * t };
  };

  // ── WC 1 / WC 2 INTO THE CORNER: the 2x6 (WC 1), tub, toilet, vanity and
  // the room's tag, one assembly of the pieces, one UNDO.
  const dropCornerWashroom = at => {
    const room = washroomPlacement(at);
    const WP = window.DraftWashroomPresets;
    const name = WP?.PRESETS[washroomPreset]?.name || 'WC';
    if (!room) { sayOnStrip(`${name} does not fit there.`); return null; }
    if (room.refused) { sayOnStrip(room.refused); return null; }
    const { levelId, viewId } = onActiveLevel();
    const mark = undoStack.length;
    const chase = room.chase
      ? commitWall(room.chase.start, room.chase.end, { refLine: 'center', wallType: room.chase.wallType })
      : null;
    undoStack.length = mark;
    if (!Array.isArray(drawing.fixtures)) drawing.fixtures = [];
    const made = room.fixtures.map(f => {
      const record = {
        id: newDrawingItemId('fixture'),
        wallId: f.wall.id,
        levelId: f.wall.levelId,
        view: f.wall.view || 'plan',
        kind: f.kind,
        layer: FIXTURE_LAYER,
        offset: f.offset,
        width: f.width,
        depth: f.depth,
        side: f.side,
        ...(f.kind === 'tub' ? { endWallId: (f.endWall === 'chase' ? chase : f.endWall).id, dir: f.dir } : {}),
      };
      drawing.fixtures.push(record);
      return record;
    });
    // FREE ON THE FLOOR, when it was laid against stand-ins: each piece on a
    // line of its own where its stand-in stood, the tub turned free the way
    // a tub pulled out of its alcove is (freeTubAt).
    if (room.free) {
      const FG = window.DraftFixtureGeometry;
      const lines = room.standIns.concat(chase ? [chase] : []);
      made.forEach(record => {
        const stand = room.standIns.find(w => w.id === record.wallId);
        if (!stand) return;
        if (record.kind === 'tub') {
          const frame = FG.wallFrame(stand);
          const geo = FG.tubGeometry(lines, record, stand, frame);
          if (!geo) return;
          const near = frame.at(geo.faucetAlong, geo.backOff);
          const far = frame.at(geo.faucetAlong + geo.dir * geo.tubLen, geo.backOff);
          const k = geo.corners;
          freeTubAt(record, geo.center, unitOf(far, near), unitOf(midOf(k[0], k[1]), midOf(k[2], k[3])));
          return;
        }
        record.wallId = null;
        record.host = { id: `free:${record.id}`,
          start: { x: stand.start.x, y: 0, z: stand.start.z }, end: { x: stand.end.x, y: 0, z: stand.end.z },
          wallType: stand.wallType, refLine: stand.refLine };
      });
    }
    const n = nextGroupNumber();
    const group = {
      id: `group-${n}`,
      name: room.name,
      // FREE IN OPEN FLOOR it is FIXED, so one press takes the whole unit to
      // carry into the room (jb, 9 Dec 2026: "let me place the WC1 /WC2 as a
      // UNIT and then o will move it"). In a corner the pieces stay loose.
      fixed: !!room.free,
      stretchBehavior: room.free ? 'rigid' : 'item-geometry',
      // No mini registration point: like a kitchen in a corner, it is placed
      // by the room's own corner.
      members: (chase ? [{ type: 'wall', id: chase.id }] : [])
        .concat(made.map(item => ({ type: 'fixture', id: item.id }))),
    };
    drawing.groups = groups();
    drawing.groups.push(group);
    drawing.nextGroupId = 1 + n;
    // THE ROOM'S TAG, tiled, its corners linked to the walls they stand at
    // ("we can keep the tag i think").
    drawing.roomTags = drawing.roomTags || [];
    const tagIds = drawing.roomTags.map(t => Number(t.id)).filter(Number.isInteger);
    const tagId = Math.max(0, ...tagIds, (Number(drawing.nextRoomTagId) || 1) - 1) + 1;
    drawing.nextRoomTagId = tagId + 1;
    const inside = room.inside.map(p => {
      const tie = roomLinkAt({ x: p.x, z: p.z });
      return { x: p.x, z: p.z, ...(tie ? { link: tie } : {}) };
    });
    // Free in open floor it takes no tag: the room it goes into has its own.
    const tag = inside.length >= 3 && !room.free ? addItem(drawing.roomTags, {
      id: tagId, at: { x: room.centre.x, z: room.centre.z }, levelId, view: 'plan',
      name: room.name, areaShown: false, areaSqFt: 0, underMin: false, stamped: true, layer: ROOM_TAG_LAYER,
      points: inside, flooring: { type: 'tile' },
    }) : null;
    const gapped = settleFixtureGaps().filter(e => !made.includes(e.item));
    undoStack.push({
      kind: 'built', walls: chase ? [chase] : [], outlines: [], list: null,
      items: made.map(item => ({ list: drawing.fixtures, item }))
        .concat([{ list: drawing.groups, item: group }])
        .concat(tag ? [{ list: drawing.roomTags, item: tag }] : []),
    });
    if (gapped.length) undoStack.push({ kind: 'props', edits: gapped });
    sayOnStrip(`${room.name} placed with a ${room.vanityIn}" vanity${room.free ? ', free on the floor' : ''}`
      + ' — one assembly: ASSEMBLY BUST to break it into pieces. One UNDO takes it all.');
    markDirty();
    paint();
    return { walls: chase ? [chase] : [], fixtures: made, doors: [], group, tag, levelId, viewId };
  };

  const dropWashroom = at => {
    if (washroomIsCorner()) return dropCornerWashroom(at);
    const room = washroomPlacement(at);
    if (!room) return null;
    const { levelId, viewId } = onActiveLevel();
    const mark = undoStack.length;
    const byKey = {};
    const made = room.walls.map(w => {
      const wall = commitWall(w.start, w.end, { refLine: w.refLine || 'center', wallType: w.wallType });
      byKey[w.key] = wall;
      return wall;
    });
    const hostOf = key => (key === 'ext' ? room.ext : byKey[key]);
    if (!Array.isArray(drawing.fixtures)) drawing.fixtures = [];
    const fixtures = room.fixtures.map(f => {
      const host = hostOf(f.host);
      if (!host) return null;
      const record = {
        id: newDrawingItemId('fixture'),
        wallId: host.id,
        levelId: host.levelId,
        view: host.view || 'plan',
        kind: f.kind,
        layer: FIXTURE_LAYER,
        offset: f.offset,
        width: f.width,
        depth: f.depth,
        side: f.side,
        ...(f.kind === 'tub' ? { endWallId: byKey[f.endWall].id, dir: f.dir } : {}),
      };
      drawing.fixtures.push(record);
      return record;
    }).filter(Boolean);
    // ITS TOILET TAKES THE 36" BOX where the room has it (jb, 5 Dec 2026).
    growToiletBoxes(fixtures);
    // EVERY DOOR THE ROOM HAS, in its own style: the WC's, the closet's
    // beyond it, the laundry's two leaves, BF1's pocket.
    if (!Array.isArray(drawing.fenestrations)) drawing.fenestrations = [];
    const doors = room.doors.map(d => {
      const doorHost = hostOf(d.host);
      const door = {
        id: newDrawingItemId('fenestration'),
        wallId: doorHost.id,
        levelId: doorHost.levelId,
        view: doorHost.view || 'plan',
        type: 'door',
        layer: 'A-DOOR',
        offset: d.offset,
        width: d.width,
        sillHeight: openingSillFt('door'),
        headHeight: openingHeadFt('door'),
        casement: null,
        doorType: 'int',
        doorStyle: d.style || 'single',
        hingeFlip: d.hingeFlip,
        swingFlip: d.swingFlip,
        auto: false,
      };
      drawing.fenestrations.push(door);
      return door;
    });
    // THE ASSEMBLY: its walls, named for the bath. What rides them -- the
    // fixtures, the door -- moves with them without being members.
    const n = nextGroupNumber();
    const group = {
      id: `group-${n}`,
      name: room.name,
      fixed: false,
      stretchBehavior: 'item-geometry',
      ...(registrationOn(made, room.registration) || {}),
      members: made.map(wall => ({ type: 'wall', id: wall.id })),
      wallSettings: {
        wallType: made[0].wallType, baseHeight: made[0].baseHeight,
        topHeight: made[0].topHeight, refLine: made[0].refLine,
      },
    };
    drawing.groups = groups();
    drawing.groups.push(group);
    drawing.nextGroupId = 1 + n;
    // THE ROOM'S TAG, shaped to its inside faces and tiled (Movie, 23 Oct:
    // "maybe when the bathroom is dropped in they will be linked"). Its
    // corners are the inside corners, linked by their offset off the nodes
    // the centre-line walls meet at.
    drawing.roomTags = drawing.roomTags || [];
    const tagIds = drawing.roomTags.map(t => Number(t.id)).filter(Number.isInteger);
    const tagId = Math.max(0, ...tagIds, (Number(drawing.nextRoomTagId) || 1) - 1) + 1;
    drawing.nextRoomTagId = tagId + 1;
    // EACH INSIDE CORNER LINKED to the nearest wall end -- the WC's own
    // walls', or the house wall it stands against -- so the floor follows
    // the room (Movie: "when the bathroom is dropped in they will be linked").
    const inside = (room.inside || []).map(p => {
      const link = roomLinkAt({ x: p.x, z: p.z });
      return { x: p.x, z: p.z, ...(link ? { link } : {}) };
    });
    const tag = inside.length >= 3 ? addItem(drawing.roomTags, {
      id: tagId, at: { x: room.centre.x, z: room.centre.z }, levelId, view: 'plan',
      name: room.name, areaShown: false, areaSqFt: 0, underMin: false, stamped: true, layer: ROOM_TAG_LAYER,
      points: inside, flooring: { type: 'tile' },
    }) : null;
    // ONE STEP BACK TAKES THE ROOM: the walls' own 'add' steps give way to a
    // single 'built' carrying everything the press made.
    undoStack.length = mark;
    // ITS PIECES STAND THEIR HALF INCH OFF THE WALLS THEY RUN INTO.
    const gapped = settleFixtureGaps().filter(e => !fixtures.includes(e.item));
    undoStack.push({
      kind: 'built', walls: made, outlines: [], list: null,
      openings: doors,
      items: fixtures.map(item => ({ list: drawing.fixtures, item }))
        .concat([{ list: drawing.groups, item: group }])
        .concat(tag ? [{ list: drawing.roomTags, item: tag }] : []),
    });
    if (gapped.length) undoStack.push({ kind: 'props', edits: gapped });
    sayOnStrip(`${room.name} placed${room.ext ? ' against the exterior wall' : ''} — `
      + 'one assembly: ASSEMBLY BUST to break it into pieces.');
    markDirty();
    paint();
    return { walls: made, fixtures, doors, door: doors[0], group, levelId, viewId };
  };

  // ── THE DEFAULT KITCHEN (Movie, 17 Oct) ───────────────────────────────────
  //
  // "can you make a WC and KITCHENS that are like on this plan ... call it
  // ... KITCHEN L1": the studio suite's corner L (kitchen-presets.js holds
  // what it is). Picked beside the KITCHEN title, it shows as a faint kitchen
  // in whichever corner is within reach of the cursor -- F swaps the legs,
  // Esc puts it down -- and a press files its six pieces as ordinary
  // fixtures on the corner's two walls, one undo for the lot.
  //
  // NO WALLS AND NO ASSEMBLY, unlike the washrooms: a kitchen stands against
  // walls already there, and its pieces are the drafter's to slide one by one
  // afterwards, which is what Movie asked of the old page's L PRESET too.
  let kitchenPreset = null;            // a kitchen-presets.js id, or null
  let kitchenFlip = false;
  let kitchenTurn = 0;                 // degrees, quarter turns -- open floor only

  // WHERE THE KITCHEN IN HAND WOULD GO. A corner of two walls within reach
  // takes it, as before; anywhere else it brings its own two walls (Movie,
  // 17 Oct: "not working yet like the WCs which work good"), turned by [ and
  // ], so the ghost is always under the cursor and a press always drops it.
  // `own` carries those walls when it brings them.
  const kitchenPlacement = at => {
    const KP = window.DraftKitchenPresets;
    const FG = window.DraftFixtureGeometry;
    const K = window.DraftFixtureKinds;
    if (!KP || !FG || !K || !kitchenPreset || !at) return null;
    const depthOf = kind => K.kindFor(kind).depthFt;
    const corner = KP.findCorner(fixtureWallsHere(), at, FG);
    if (corner) return KP.place(kitchenPreset, corner, { flip: kitchenFlip, depthOf });
    const { levelId, viewId } = onActiveLevel();
    const own = KP.ownWalls(kitchenPreset, at, kitchenTurn, kitchenFlip);
    own.walls.forEach(w => { w.levelId = levelId; w.view = wallHomeView(viewId); w.id = `kitchen-${w.key}`; });
    const theirs = KP.findCorner(own.walls, own.inside, FG);
    const kitchen = theirs && KP.place(kitchenPreset, theirs, { flip: kitchenFlip, depthOf });
    return kitchen && !kitchen.refused ? { ...kitchen, own: own.walls, registration: own.registration } : null;
  };

  const dropKitchen = at => {
    const kitchen = kitchenPlacement(at);
    if (!kitchen) { sayOnStrip('That kitchen does not fit there.'); return null; }
    if (kitchen.refused) { sayOnStrip(kitchen.refused); return null; }
    if (!Array.isArray(drawing.fixtures)) drawing.fixtures = [];
    // ITS OWN WALLS FIRST, when it brought them: filed as ordinary 2x4s
    // through commitWall, the shared corner pooled into one point so it
    // mitres, and the pieces re-hosted from the stand-ins to the real walls.
    const mark = undoStack.length;
    const builtWalls = (kitchen.own || []).map(w => ({
      stand: w, wall: commitWall(w.start, w.end, { refLine: w.refLine || 'center', wallType: w.wallType }),
    }));
    undoStack.length = mark;
    const hostOf = wall => (builtWalls.find(b => b.stand === wall) || { wall }).wall;
    const made = kitchen.fixtures.map(f => {
      const host = hostOf(f.wall);
      const record = {
        id: newDrawingItemId('fixture'),
        wallId: host.id,
        levelId: host.levelId,
        view: host.view || 'plan',
        kind: f.kind,
        layer: FIXTURE_LAYER,
        offset: f.offset,
        width: f.width,
        depth: f.depth,
        side: f.side,
        // AN ISLAND OR PENINSULA floats off the wall it rides, its sink and
        // dishwasher with it.
        ...(f.standoff ? { standoff: f.standoff } : {}),
      };
      drawing.fixtures.push(record);
      return record;
    });
    // ONE ASSEMBLY (Movie, 17 Oct: "each of the preselected items should be
    // all ASSEMBLY (Grouped as one item) but that can be broken apart into
    // smaller item ASSEMBLIES like Cabinet / Toilet / Stove"): its pieces,
    // and its own walls when it brought them -- then rigid, so a wall of it
    // dragged takes the whole kitchen, as a washroom's does. UNGROUP leaves
    // the pieces.
    const ownWalls = builtWalls.map(b => b.wall);
    const n = nextGroupNumber();
    const group = {
      id: `group-${n}`,
      name: kitchen.name,
      fixed: ownWalls.length > 0,
      stretchBehavior: ownWalls.length ? 'rigid' : 'item-geometry',
      preset: { kind: 'kitchen', id: kitchen.id, flip: kitchenFlip, angleDeg: kitchenTurn },
      ...(registrationOn(ownWalls, kitchen.registration) || {}),
      members: ownWalls.map(wall => ({ type: 'wall', id: wall.id }))
        .concat(made.map(item => ({ type: 'fixture', id: item.id }))),
    };
    drawing.groups = groups();
    drawing.groups.push(group);
    drawing.nextGroupId = 1 + n;
    // ITS PIECES STAND THEIR HALF INCH OFF THE WALLS THEY RUN INTO.
    const gapped = settleFixtureGaps().filter(e => !made.includes(e.item));
    if (gapped.length) undoStack.push({ kind: 'props', edits: gapped });
    // ONE STEP BACK TAKES THE KITCHEN, its walls and its assembly with it.
    undoStack.push({
      kind: 'built', walls: ownWalls, outlines: [], list: null,
      items: made.map(item => ({ list: drawing.fixtures, item }))
        .concat([{ list: drawing.groups, item: group }]),
    });
    sayOnStrip(`${kitchen.name} placed ${ownWalls.length ? 'with its own two walls' : 'in the corner'} \u2014 `
      + 'one assembly: ASSEMBLY BUST to break it into pieces. One UNDO takes it all.');
    markDirty();
    paint();
    return { fixtures: made, walls: ownWalls, group };
  };

  // WHAT THIS DOES NOT DO YET, said rather than left to be discovered: the TUB
  // takes two WALLS (back, then faucet end) and the kitchen L PRESET drops
  // seven fixtures at once. Both are their own gesture on the old page and
  // neither is ported here. They are refused BY NAME below, so pressing one
  // says what is missing instead of placing the wrong thing or nothing.
  // ── A FIXTURE'S SLIDE, AN ISLAND'S MOVE (Movie, 20 Oct) ───────────────
  //
  // "i'd like to be able to move sink / dw in island back an forth / and
  // they shouldn't overlap like in the photo ... also would like to move
  // the island independantly from the wall and other cabinets". A piece
  // slides along its wall -- inside its island when it has one -- and stops
  // at a run mate, so the sink and the dishwasher touch and never overlap;
  // an island goes anywhere, along its wall and off it, its pieces riding.
  // The host wall is kept: an island is still a fixture OF a wall, its
  // aisle (standoff) now whatever the drag leaves. One 'props' step for the
  // lot on the release.
  const fixtureLabel = fixture => (window.DraftFixtureGeometry?.peninsulaOf?.(fixture) ? 'PENINSULA' : null) || String(window.DraftFixtureKinds?.kindFor(fixture.kind)?.label
    || fixture.kind || 'FIXTURE').toUpperCase();
  // A FIXTURE KEPT WHEN ITS WALL WENT moves free, its kept line with it, and
  // let go against a wall it goes onto that wall (freeFixtureLand).
  const hostCopy = h => ({ ...h, start: { ...h.start }, end: { ...h.end } });
  const fixtureMoveBegin = (fixture, at) => {
    const FG = window.DraftFixtureGeometry;
    // A PIECE A FREE ISLAND HOLDS (a DW in a peninsula) slides along the
    // island's line like one on a wall, inside the island and off its sink
    // (jb, 9 Dec 2026: it used to move its own copy of the line, so the
    // sink no longer knew where it stood and stopped 5" short of it).
    const heldFree = fixture.wallId == null && fixture.host && fixture.kind !== 'island'
      && FG.islandHolding(fixtures(), fixture);
    if (fixture.wallId == null && fixture.host && !heldFree) {
      const all = fixtures();
      const riders = fixture.kind === 'island' ? FG.islandPieces(all, fixture) : [];
      const moving = [fixture, ...riders];
      return {
        fixture, free: true, grabWorld: { x: at.x, z: at.z }, island: null,
        hostsWas: new Map(moving.map(item => [item, hostCopy(item.host)])),
        riders: riders.map(item => ({ item, offset: Number(item.offset) || 0 })),
        edits: moving.map(item => ({ item, before: { ...item } })),
        moved: false,
      };
    }
    const host = heldFree ? heldFree.host : fixtureWallsHere().find(wall => String(wall.id) === String(fixture.wallId));
    const frame = host && FG?.wallFrame(host);
    if (!frame) return null;
    const local = p => ({
      along: (p.x - host.start.x) * frame.ux + (p.z - host.start.z) * frame.uz,
      across: (p.x - host.start.x) * frame.nx + (p.z - host.start.z) * frame.nz,
    });
    const all = fixtures();
    const island = fixture.kind === 'island' ? null : FG.islandHolding(all, fixture);
    const riders = fixture.kind === 'island' ? FG.islandPieces(all, fixture) : [];
    // HELD BY ITS CENTRE TAB (jb, 28 Nov 2026): a press within a few pixels
    // of the tab takes the piece by its middle, and the slide then puts that
    // middle on a node -- a dimension's midpoint, to centre it in the wall.
    const tab = FG.CENTRE_TAB_KINDS?.includes(fixture.kind) ? FG.centreTab(fixtureWallsHere(), fixture) : null;
    const centreGrab = !!tab && Math.hypot(at.x - tab.x, at.z - tab.z) <= CENTRE_TAB_PX / view.scale;
    // HELD BY AN END (jb, 30 Nov 2026), a shelf or rod: that end goes where
    // the hand takes it, along the wall, and the other stays put.
    const endHeld = builtInEndAt(at);
    const endDrag = endHeld && endHeld.fixture === fixture ? builtInEndBegin(fixture, endHeld.end, host, frame) : null;
    return {
      centreGrab, endDrag,
      fixture, host, frame, local, grab: local(at), grabWorld: { x: at.x, z: at.z }, island,
      was: { offset: Number(fixture.offset) || 0, standoff: Number(fixture.standoff) || 0 },
      riders: riders.map(item => ({ item, offset: Number(item.offset) || 0 })),
      edits: [fixture, ...riders, ...(endDrag ? endDrag.mates.map(m => m.item) : [])].map(item => ({ item, before: { ...item } })),
      moved: false,
    };
  };
  // ── AN END OF A SHELF OR ROD, DRAGGED LIKE A WALL (jb, 30 Nov 2026) ─────
  //
  // "CAN WE MAKE THE ENDs of the closet shelf/rod so i can click on it like
  // a wall and extend or reduce the shelf to meet the wall (or where user
  // chooses)" -- "like click on the edge than move it paralell like moving a
  // wall" -- "the length will increase of decrease of both the rod and the
  // shelf". The held end follows the hand along the wall; the far end stays
  // where it is, so WIDTH and the centre change together. A shelf or rod on
  // the same wall whose same end stood there too (within an inch) rides the
  // end, so a shelf and its rod stay one length. SNAP lit, the end catches a
  // crossing wall's face and a node (a dimension's point, a wall end) by the
  // one snap rule; however far the hand goes, it never runs into a wall --
  // it stops at the face. Never under 6".
  const BUILT_IN_END_MATE_FT = 1 / 12;
  const BUILT_IN_MIN_FT = 0.5;
  const builtInEndBegin = (fixture, end, host, frame) => {
    const FG = window.DraftFixtureGeometry;
    const span = f => {
      const w = FG.alongWidth(f);
      return [Number(f.offset) - w / 2, Number(f.offset) + w / 2];
    };
    const [lo, hi] = span(fixture);
    const at = end === 'lo' ? lo : hi;
    const fixed = end === 'lo' ? hi : lo;
    const mates = fixtures().filter(o => o !== fixture && FG.BUILT_IN_END_KINDS.includes(o.kind)
      && String(o.wallId) === String(fixture.wallId) && String(o.levelId) === String(fixture.levelId)
      && Math.abs(span(o)[end === 'lo' ? 0 : 1] - at) <= BUILT_IN_END_MATE_FT)
      .map(item => ({ item, fixed: span(item)[end === 'lo' ? 1 : 0] }));
    return { end, at, fixed, mates, walls: FG.crossFaces(fixtureWallsHere(), host, fixture.side === -1 ? -1 : 1), len: frame.len };
  };
  // ITS CORNERS CATCH (jb, 30 Nov 2026: "i think i need snapnodes to work on
  // the closer corners and the wall corners once i try to move it to line
  // up"). A shelf, rod or side panel slid along its wall puts an end on a
  // crossing wall's face, or a corner -- back or front, either end -- on a
  // node: a wall's end or face corner, a dimension's point. The one snap
  // rule's node reach; the nearest catch wins. { offset, lit } or null.
  const builtInCornerCatch = (md, offset, half) => {
    const FG = window.DraftFixtureGeometry;
    if (!FG.isBuiltIn(md.fixture) || !snapLive()) return null;
    const geo = FG.fixtureGeometry(fixtureWallsHere(), md.fixture);
    if (!geo?.frame) return null;
    const reach = reachFt('node');
    let best = null;
    const take = (shift, pt) => {
      if (Math.abs(shift) <= reach && (!best || Math.abs(shift) < Math.abs(best.shift))) best = { shift, pt };
    };
    [offset - half, offset + half].forEach(along => {
      md.endWalls = md.endWalls || FG.crossFaces(fixtureWallsHere(), md.host, md.fixture.side === -1 ? -1 : 1);
      md.endWalls.forEach(([f0, f1]) => [f0, f1].forEach(face => take(face - along, md.frame.at(face, geo.backOff))));
      [geo.backOff, geo.frontOff].forEach(off => {
        const pt = md.frame.at(along, off);
        const node = typeof snapNodeAt === 'function' ? snapNodeAt(pt) : null;
        if (node) take(md.local(node).along - along, node);
      });
    });
    return best ? { offset: offset + best.shift, lit: { pt: { x: best.pt.x, y: 0, z: best.pt.z }, node: true } } : null;
  };
  const FG_OVER = () => window.DraftFixtureGeometry.BUILT_IN_OVER_FT || 0;
  const builtInEndTo = (md, raw) => {
    const ed = md.endDrag;
    const dir = ed.end === 'lo' ? -1 : 1;           // the way the end grows
    let want = ed.at + (md.local(raw).along - md.grab.along);
    md.lit = null;
    md.joint = null;
    if (snapLive()) {
      // A WALL'S FACE: the near face of each crossing wall, facing the piece.
      let best = null;
      const reach = reachFt('node');
      ed.walls.forEach(([f0, f1]) => {
        const face = dir > 0 ? f0 : f1;
        const d = Math.abs(face - want);
        if (d <= reach && (!best || d < best.d)) best = { d, along: face, face: true };
      });
      // A NODE under the hand, or by either corner of the end in hand.
      const geo = window.DraftFixtureGeometry.fixtureGeometry(fixtureWallsHere(), md.fixture);
      const spots = [{ pt: raw, along: md.local(raw).along }];
      if (geo) [geo.backOff, geo.frontOff].forEach(off => spots.push({ pt: md.frame.at(want, off), along: want }));
      spots.forEach(spot => {
        const node = typeof snapNodeAt === 'function' ? snapNodeAt(spot.pt) : null;
        if (!node) return;
        const along = md.local(node).along;
        const d = Math.abs(spot.along - along);
        if (!best || d < best.d) best = { d, along, pt: node };
      });
      if (best) {
        want = best.along;
        const p = best.pt || md.frame.at(best.along, md.local(raw).across);
        md.lit = { pt: { x: p.x, y: 0, z: p.z }, node: true, along: best.along };
      }
    }
    // NEVER INTO A WALL: the first wall body between the far end and the
    // hand stops it at its face. And never past the host wall's own ends.
    ed.walls.forEach(([f0, f1]) => {
      if (dir > 0 && f1 > ed.fixed + 0.01 && want > f0) want = Math.min(want, Math.max(f0, ed.fixed));
      if (dir < 0 && f0 < ed.fixed - 0.01 && want < f1) want = Math.max(want, Math.min(f1, ed.fixed));
    });
    want = Math.min(Math.max(want, -FG_OVER()), ed.len + FG_OVER());
    if (dir > 0) want = Math.max(want, ed.fixed + BUILT_IN_MIN_FT);
    else want = Math.min(want, ed.fixed - BUILT_IN_MIN_FT);
    if (md.lit && Math.abs(want - md.lit.along) > 1e-6) md.lit = null;
    const put = (item, fixed) => {
      const a = Math.min(fixed, want), b = Math.max(fixed, want);
      if (b - a < BUILT_IN_MIN_FT) return;
      item.width = b - a;
      item.offset = (a + b) / 2;
    };
    put(md.fixture, ed.fixed);
    ed.mates.forEach(m => put(m.item, m.fixed));
  };
  // ITS SIDE GOES TO A NEIGHBOUR'S SIDE within an inch (Movie, 24 Oct: "can
  // you make the edges (not the 1/2" extra but the main edge of the cabinet)
  // to snap to the SIDE of the other CABINET when its within 1 inch"): the
  // pieces' own widths, never the half inch a wall stands them off. SNAP lit,
  // off TOY, as every other catch.
  // `md.joint` keeps where the two meet, along the run, for the ring.
  const SIDE_SNAP_FT = 1 / 12;
  const CENTRE_TAB_PX = 10;
  // WHERE A PIECE HELD BY ITS CENTRE TAB CATCHES: the node under the hand --
  // a dimension's midpoint or DIVIDE point, a wall end -- within a node's
  // reach, SNAP lit. Its centre goes along the wall to that node.
  const centreTabCatch = (md, raw) => {
    if (!md.centreGrab || !snapLive() || typeof snapNodeAt !== 'function') return null;
    const node = snapNodeAt(raw);
    return node && node.fixture !== md.fixture ? { node, along: md.local(node).along } : null;
  };
  // ── ITS MIDDLE CATCHES THE MIDDLE OF THE SPACE (jb, 24 Dec 2026) ───────
  //
  // "i'l like the outside edges to even out -  seems like they like to STICK
  // to the side wall but can we allow them to not stick". The side walls
  // caught from a node's reach, 3" at that zoom, and the vanity had 1" to
  // spare each side: there was no spot left where it was not caught. Now the
  // middle of the space (FG.centreSpace) is a catch too. Between two walls
  // with less to spare than the reach, the middle comes first, and pushing
  // on past it still takes the piece to either wall; anywhere else the
  // nearer catch wins. Beside a neighbour it is offered only when there is
  // more than the half inch rule would close up again on release.
  const middleCatch = (md, target, others) => {
    const FG = window.DraftFixtureGeometry;
    if (!snapLive() || md.island) return null;
    const space = FG.centreSpace(fixtureWallsHere(), fixtures(), md.fixture, target);
    if (!space || (!space.walls && space.spare < FG.GAP_SNAP_FT)) return null;
    const reach = reachFt('node'), d = Math.abs(target - space.mid);
    const tight = space.walls && space.spare <= reach;
    if (d > (tight ? reach : Math.min(reach, space.spare / 2))) return null;
    if (!tight && others.some(at => at != null && Math.abs(at - target) < d)) return null;
    return { offset: space.mid };
  };
  const middleLit = md => {
    const geo = window.DraftFixtureGeometry.fixtureGeometry(fixtureWallsHere(), md.fixture);
    const p = geo && md.frame.at(geo.along, geo.frontOff);
    return p ? { pt: { x: p.x, y: 0, z: p.z }, node: true } : null;
  };
  // BESIDE A STOVE the side lands on the stove's half-inch line instead
  // (FG.sideGapBetween): tight against it is no catch at all. Further out
  // than the inch, the line's half-inch node catches it (wallPieceCornerCatch).
  const sideSnap = (fixture, target, half, md = {}) => {
    md.joint = null;
    if (!snapLive()) return target;
    const FG = window.DraftFixtureGeometry;
    let best = target, bestD = SIDE_SNAP_FT + 1e-9;
    FG.runMates(fixtures(), fixture).filter(o => o.kind !== 'island').forEach(o => {
      const ow = FG.alongWidth(o);
      const o0 = Number(o.offset) - ow / 2, o1 = Number(o.offset) + ow / 2;
      const gap = FG.sideGapBetween(fixture, o);
      [[o1 + gap + half, o1 + gap], [o0 - gap - half, o0 - gap]].forEach(([t, edge]) => {
        const d = Math.abs(t - target);
        if (d < bestD) { bestD = d; best = t; md.joint = edge; }
      });
    });
    return best;
  };
  // THE ORANGE RING ON A FIXTURE THAT CAUGHT (Movie, 26 Oct, the one snap
  // rule: a small orange ring when a fixture snaps): on the joint's front
  // corner, where the two sides meet. Null when nothing caught, or the
  // slide was stopped short of the catch.
  const fixtureLit = (md, caughtAt) => {
    if (md.joint == null || Math.abs(Number(md.fixture.offset) - caughtAt) > 1e-6) return null;
    const geo = window.DraftFixtureGeometry.fixtureGeometry(fixtureWallsHere(), md.fixture);
    if (!geo) return null;
    const p = md.frame.at(md.joint, geo.frontOff);
    return { pt: { x: p.x, y: 0, z: p.z }, node: true };
  };
  // ── CORNERS CATCH CORNERS AS FIXTURES MOVE (jb, 1 Dec 2026) ───────────
  //
  // "i'm trying to move cabinets and corner snaps don't seem to work when i
  // try too". A piece moved caught only a run mate's side on its own wall,
  // and an island caught nothing. Now the pieces in hand offer their corners
  // -- the box's, and an island's counter, overhang and all -- and the
  // nearest of them within the one snap rule's node reach goes onto: another
  // fixture's corner (its counter's too), a half-inch corner, a wall's end
  // or face corner, a dimension's point. Along its wall only for a piece on
  // a wall; any way for an island or a free piece, held to the T-SQUARE's
  // axis when that is lit. A run mate's side (sideSnap) still comes first.
  const fixtureCatchCorners = item => {
    const FG = window.DraftFixtureGeometry;
    const geo = FG?.fixtureGeometry(fixtureWallsHere(), item);
    if (!geo?.corners) return [];
    const ring = item.kind === 'island' ? FG.islandCounterRing(item, geo) : null;
    // A CORNER's other leg too, so its end is a corner others catch.
    const leg = item.kind === 'cornerbase' && geo.decks ? geo.decks[0] : null;
    return [...geo.corners, ...(ring || []), ...(leg || [])].map(p => ({ x: p.x, z: p.z }));
  };
  // WHAT THEY MAY CATCH, read once as the drag starts: nothing that moves
  // with them (an island's own pieces included).
  const fixtureCornerTargets = moving => {
    const FG = window.DraftFixtureGeometry;
    const all = fixtures();
    const away = new Set(moving);
    moving.filter(f => f.kind === 'island').forEach(f => FG.islandPieces(all, f).forEach(p => away.add(p)));
    return [
      ...all.filter(f => !away.has(f) && f.kind !== 'toilet').flatMap(fixtureCatchCorners),
      ...nodeEnds({ faces: false }).filter(v => !(v.fixture && away.has(v.fixture))),
      ...actLikeNodes(),
    ].filter(v => Number.isFinite(v?.x) && Number.isFinite(v?.z));
  };
  // THE SHIFT that puts the nearest corner on its catch, along `axis` (a
  // unit) when given; with the orange ring's spot. null: nothing in reach.
  const fixtureCornerCatch = (pieces, targets, axis = null) => {
    if (!snapLive()) return null;
    const reach = reachFt('node');
    if (!(reach > 0)) return null;
    let best = null;
    pieces.flatMap(fixtureCatchCorners).forEach(c => targets.forEach(t => {
      const d = Math.hypot(t.x - c.x, t.z - c.z);
      if (d <= reach && (!best || d < best.d)) best = { d, sx: t.x - c.x, sz: t.z - c.z, pt: t };
    }));
    if (!best) return null;
    let { sx, sz } = best;
    if (axis) { const k = sx * axis.x + sz * axis.z; sx = axis.x * k; sz = axis.z * k; }
    return { dx: sx, dz: sz, lit: { pt: { x: best.pt.x, y: 0, z: best.pt.z }, node: true } };
  };
  // THE CORNER SEATS AGAINST BOTH WALLS (jb, 2 Dec 2026: "the back of the
  // CORNER cab isn't seeming to find the ext sidewall ... it will need to
  // BLEND the counter with the counter beside it"). A CORNER slid along its
  // wall: its corner end to the side wall's face, the half inch off it. Any
  // other counter piece slid along a wall: its end to a CORNER's leg there.
  // Within FG.CORNER_CATCH_FT, SNAP lit; the orange ring where they meet.
  const cornerSeatCatch = (fixture, offset) => {
    const FG = window.DraftFixtureGeometry;
    if (!snapLive() || !FG?.cornerEndCatch) return null;
    const hit = fixture.kind === 'cornerbase'
      ? FG.cornerEndCatch(fixtureWallsHere(), fixture, offset)
      : FG.cornerLegCatch(fixtureWallsHere(), fixtures(), fixture, offset);
    return hit ? { offset: hit.offset, lit: { pt: hit.pt, node: true } } : null;
  };
  // A PIECE ON ITS WALL at `offset`: the offset its corner catch takes it to.
  const wallPieceCornerCatch = (md, offset) => {
    const { fixture, frame } = md;
    const was = fixture.offset;
    fixture.offset = offset;
    const caught = fixtureCornerCatch([fixture], (md.cornerTargets ||= fixtureCornerTargets([fixture])),
      { x: frame.ux, z: frame.uz });
    fixture.offset = was;
    return caught ? { offset: offset + caught.dx * frame.ux + caught.dz * frame.uz, lit: caught.lit } : null;
  };
  // THE T-SQUARE'S AXIS for a catch on a drag of (dx, dz) squared to it.
  const squareAxisOf = (dx, dz) => (!tsquareLive() ? null : Math.abs(dx) >= Math.abs(dz) ? { x: 1, z: 0 } : { x: 0, z: 1 });
  // ── PULLED OFF ITS WALL (jb, 27 Nov 2026) ──────────────────────────────
  //
  // "the cabinets stick to the wall but a user can pull it away from the
  // wall with an EXAGGERATED pull away it will become unstuck and the user
  // can position on the floor or choose a new wall to 'stick too'". A piece
  // still slides along its wall however the hand wanders off it; only a pull
  // of PULL_FREE_FT square off the wall lets it go. From there it is a free
  // piece for the rest of the drag -- standing on a line of its own where
  // its wall stood, as a piece kept when its wall went does -- and the
  // release puts it on whatever wall its back is let go against
  // (freeFixtureLand), the one it came off included, or leaves it free on
  // the floor. Its `before` has no `host`, so one UNDO puts it back on its
  // wall whole. Not a piece inside an island (it lives in the island), and
  // not a tub held in its alcove (its own branch above).
  const PULL_FREE_FT = 3;
  const pullFixtureFree = md => {
    const { fixture, host } = md;
    if (!host?.start || !host?.end || md.island) return false;
    fixture.offset = md.was.offset;
    fixture.host = { id: `free:${fixture.id}`,
      start: { x: host.start.x, y: 0, z: host.start.z }, end: { x: host.end.x, y: 0, z: host.end.z },
      wallType: host.wallType, refLine: host.refLine || 'center' };
    fixture.wallId = null;
    md.free = true;
    md.pulled = true;
    md.lit = null;
    md.joint = null;
    md.hostsWas = new Map([[fixture, hostCopy(fixture.host)]]);
    md.riders = [];
    sayOnStrip(`${fixtureLabel(fixture)} pulled off its wall -- let go on the floor to leave it free, `
      + 'or against a wall to stick it there.');
    return true;
  };
  const setStandoff = (item, standoff) => { if (standoff > 0) item.standoff = standoff; else delete item.standoff; };
  // PAST ITS WALL'S END on to the next (jb, 24 Dec 2026): a corner piece and a
  // shelf, rod or side panel keep their middles on their own wall.
  const slidesPast = f => f.kind !== 'cornerbase' && f.kind !== 'tub' && !window.DraftFixtureGeometry.isBuiltIn(f);
  const nextWallBlocks = (fixture, host, frame, runs) => {
    const FG = window.DraftFixtureGeometry;
    return FG.flushRun(fixtureWallsHere(), host, fixture.side).parts.flatMap(part => fixtures()
      .filter(o => o !== fixture && String(o.wallId) === String(part.wall.id) && (o.side === -1 ? -1 : 1) === part.side
        && o.kind !== 'island' && o.kind !== 'tub' && !runs(o))
      .flatMap(o => {
        // Where it is DRAWN, which its own wall's ends may have a say in.
        const ring = FG.fixtureGeometry(fixtureWallsHere(), o)?.corners;
        if (!ring) return [];
        const at = ring.map(p => (p.x - host.start.x) * frame.ux + (p.z - host.start.z) * frame.uz);
        return [[Math.min(...at), Math.max(...at)]];
      }));
  };
  // LET GO WITH ITS MIDDLE PAST ITS WALL'S END, it is the next wall's piece.
  const rehostSlid = fixture => {
    const to = slidesPast(fixture) ? window.DraftFixtureGeometry.rehostAlong(fixtureWallsHere(), fixture) : null;
    if (!to) return;
    fixture.wallId = to.wallId;
    fixture.offset = to.offset;
    fixture.side = to.side;
    // Run the other way, a sink slid off centre stays where it is.
    if (to.reversed && Number(fixture.sinkShift)) fixture.sinkShift = -Number(fixture.sinkShift);
  };
  const fixtureMoveTo = (md, raw) => {
    const FG = window.DraftFixtureGeometry;
    const K = window.DraftFixtureKinds;
    if (md.free) {
      let dx = raw.x - md.grabWorld.x, dz = raw.z - md.grabWorld.z;
      if (tsquareLive()) { if (Math.abs(dx) >= Math.abs(dz)) dz = 0; else dx = 0; }
      // A PIECE LEAVES ITS RUN when it moves on its own; an island takes its
      // pieces. A new line object each time, so the undo's before keeps the old.
      const own = md.fixture.kind === 'island' || !md.riders.length ? null : `free:${md.fixture.id}`;
      const place = () => md.hostsWas.forEach((was, item) => {
        item.host = { ...was, ...(own && item === md.fixture ? { id: own } : {}),
          start: { x: was.start.x + dx, y: 0, z: was.start.z + dz },
          end: { x: was.end.x + dx, y: 0, z: was.end.z + dz } };
      });
      place();
      // ITS CORNERS CATCH (fixtureCornerCatch).
      const caught = md.endDrag ? null : fixtureCornerCatch([md.fixture],
        (md.cornerTargets ||= fixtureCornerTargets([md.fixture])), squareAxisOf(dx, dz));
      md.lit = caught ? caught.lit : null;
      if (caught) { dx += caught.dx; dz += caught.dz; place(); }
      md.moved = Math.hypot(dx, dz) > 1e-6;
      return;
    }
    const { fixture, frame } = md;
    const here = md.local(raw);
    let dAlong = here.along - md.grab.along, dAcross = here.across - md.grab.across;
    const half = Math.min(FG.alongWidth(fixture), frame.len) / 2;
    if (md.endDrag) {
      builtInEndTo(md, raw);
    } else if (fixture.kind === 'island') {
      // ANYWHERE: along the wall and off it, held square by the T-SQUARE as
      // the MOVE verb is -- the larger travel wins.
      if (tsquareLive()) { if (Math.abs(dAlong) >= Math.abs(dAcross)) dAcross = 0; else dAlong = 0; }
      let offset = Math.min(Math.max(md.was.offset + dAlong, half + 0.01), Math.max(frame.len - half - 0.01, half + 0.01));
      const side = fixture.side === -1 ? -1 : 1;
      let standoff = Math.max(0, md.was.standoff + side * dAcross);
      fixture.offset = offset;
      setStandoff(fixture, standoff);
      // ITS CORNERS CATCH, the counter's with the cabinet's (fixtureCornerCatch):
      // the shift split into along its wall and its aisle.
      const axis = !tsquareLive() ? null : dAcross === 0 ? { x: frame.ux, z: frame.uz } : { x: frame.nx, z: frame.nz };
      const caught = fixtureCornerCatch([fixture], (md.cornerTargets ||= fixtureCornerTargets([fixture])), axis);
      md.lit = caught ? caught.lit : null;
      if (caught) {
        const kA = caught.dx * frame.ux + caught.dz * frame.uz, kC = caught.dx * frame.nx + caught.dz * frame.nz;
        offset = Math.min(Math.max(offset + kA, half + 0.01), Math.max(frame.len - half - 0.01, half + 0.01));
        standoff = Math.max(0, standoff + side * kC);
        fixture.offset = offset;
        setStandoff(fixture, standoff);
      }
      md.riders.forEach(r => { r.item.offset = r.offset + (offset - md.was.offset); setStandoff(r.item, standoff); });
    } else if (fixture.kind === 'tub' && fixture.endWallId && Math.abs(dAcross) > PULL_FREE_FT && pullTubFree(md)) {
      fixtureMoveTo(md, raw);
      return;
    } else if (fixture.kind === 'tub' && fixture.endWallId) {
      const geo = FG.tubGeometry(fixtureWallsHere(), fixture, md.host, frame);
      if (geo) fixture.offset = Math.min(Math.max(geo.dir * (here.along - geo.face) - geo.tubLen / 2, 0), geo.gap);
    } else if (md.centreGrab && centreTabCatch(md, raw)) {
      // ITS CENTRE ON THE NODE, along its wall, however far off the wall the
      // node lies -- a dimension drawn out in the room does not pull it free.
      const { node, along } = centreTabCatch(md, raw);
      const isl = md.island;
      const at = FG.slideClamp(along, half,
        isl ? [Number(isl.offset) - Number(isl.width) / 2, Number(isl.offset) + Number(isl.width) / 2] : [0, frame.len], []);
      if (at != null) fixture.offset = at;
      md.joint = null;
      md.lit = at != null && Math.abs(at - along) < 1e-6 ? { pt: { x: node.x, y: 0, z: node.z }, node: true } : null;
    } else if (Math.abs(dAcross) > PULL_FREE_FT && pullFixtureFree(md)) {
      fixtureMoveTo(md, raw);
      return;
    } else {
      // ALONG ITS WALL ONLY, inside its island when it has one, and never
      // over a run mate. A counter run (cabinet, vanity) is what pieces sit
      // in, so it neither blocks nor is blocked.
      const runs = item => !!K?.kindFor(item.kind)?.run;
      // On its wall: end to end, and on to the corner's face past an end
      // where its wall's face runs on (FG.pieceEnds).
      const bounds = md.island
        ? [Number(md.island.offset) - Number(md.island.width) / 2, Number(md.island.offset) + Number(md.island.width) / 2]
        : fixture.wallId != null ? FG.pieceSlideEnds(fixtureWallsHere(), fixture, { past: slidesPast(fixture) }) : [0, frame.len];
      const blocks = runs(fixture) ? []
        : FG.runMates(fixtures(), fixture).filter(o => o.kind !== 'island' && !runs(o))
          .map(o => [Number(o.offset) - FG.alongWidth(o) / 2, Number(o.offset) + FG.alongWidth(o) / 2]);
      // NOR OVER ONE ON THE NEXT WALL its face carries on to (FG.flushRun).
      if (!runs(fixture) && fixture.wallId != null && !md.island) blocks.push(...nextWallBlocks(fixture, md.host, frame, runs));
      // NOR OVER ITS ISLAND'S OWN SINK (jb, 2 Dec 2026).
      const islandSink = md.island && !runs(fixture) ? FG.islandSinkSpan(md.island) : null;
      if (islandSink) blocks.push(islandSink);
      const sided = sideSnap(fixture, md.was.offset + dAlong, half, md);
      // A CORNER'S END GOES TO ITS SIDE WALL, a piece's end to a CORNER's leg
      // on the crossing wall, like a magnet (cornerSeatCatch); then corners.
      const corner = md.joint != null ? null : cornerSeatCatch(fixture, sided) || builtInCornerCatch(md, sided, half)
        || (FG.isBuiltIn(fixture) ? null : wallPieceCornerCatch(md, sided));
      const middle = middleCatch(md, md.was.offset + dAlong, [md.joint != null ? sided : null, corner?.offset]);
      if (middle) md.joint = null;
      const caught = middle ? middle.offset : corner ? corner.offset : sided;
      const at = FG.slideClamp(caught, half, bounds, blocks);
      if (at != null) fixture.offset = at;
      md.lit = fixtureLit(md, caught);
      if (corner && Math.abs(fixture.offset - caught) < 1e-6) md.lit = corner.lit;
      if (middle) md.lit = Math.abs(fixture.offset - caught) < 1e-6 ? middleLit(md) : null;
    }
    md.moved = md.edits.some(({ item, before }) => item.offset !== before.offset || item.width !== before.width
      || (Number(item.standoff) || 0) !== (Number(before.standoff) || 0));
  };
  // ── THE TUB'S TAP END GOES TO A WALL, LIKE A MAGNET (jb, 29 Nov 2026) ──
  //
  // "i tried to drop the tub in but it is rotating sidways for some reason"
  // -- "the back part with the tap should go to a wall magentically". A tub
  // let go turned no quarter to put its back on whichever wall an edge met
  // first, and its tap end stayed wherever it fell. Now, let go:
  //   - its END against a wall and its long side along another that crosses
  //     it (a corner): the tap end goes to that end wall, the back to the
  //     other, the way the tub is held -- an alcove tub, as TUB pressed by a
  //     corner makes;
  //   - its long side against a wall: its back goes there and its tap end
  //     slides to the nearest crossing wall within CORNER_REACH_FT;
  //   - only its END against a wall: it turns end for end if it must, so the
  //     tap end is the one against that wall, and stays free on the floor.
  // Nothing near: as any piece (freeFixtureLand below).
  const unitOf = (a, b) => {
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: (b.x - a.x) / l, z: (b.z - a.z) / l };
  };
  const midOf = (a, b) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  // THE CROSSING WALL NEAREST `along` on a tub's back wall, within reach --
  // the wall its tap end goes to. Shared with TUB pressed by a corner.
  // THE WALLS A FIXTURE HERE MEETS: this plan's own, and on the BASEMENT the
  // foundation walls it draws under them (jb, 4 Dec 2026: the CORNER flipped
  // in the basement, where the room's corner was a concrete wall).
  const fixtureWallsHere = () => walls().concat(basementGhostWalls());
  const tubEndWallNear = (wall, frame, along, toward = 0) => {
    const FG = window.DraftFixtureGeometry;
    let best = null;
    fixtureWallsHere().forEach(other => {
      if (other === wall || !other.start || !other.end) return;
      if (!FG.onSameFloor(wall, other)) return;
      const hit = FG.wallCross(wall, frame, other);
      if (!hit || hit.s < -0.05 || hit.s > 1.05) return;
      const d = Math.abs(hit.along - along);
      if (toward && (hit.along - along) * toward <= 0) return;
      if (d <= CORNER_REACH_FT && (!best || d < best.d)) best = { other, d, dir: hit.along <= along ? 1 : -1 };
    });
    return best;
  };
  // A FREE TUB on a line of its own: its middle at `centre`, its tap end the
  // way `toward` points (the tap is drawn at the far end of a plain tub's
  // line), its front the way `front` points.
  const freeTubAt = (tub, centre, toward, front) => {
    const FG = window.DraftFixtureGeometry;
    const L = Number(tub.width) || 5;
    const host = { id: `free:${tub.id}`, wallType: 'stud_2x4', refLine: 'center',
      start: { x: centre.x - toward.x * L, y: 0, z: centre.z - toward.z * L },
      end: { x: centre.x + toward.x * L, y: 0, z: centre.z + toward.z * L } };
    tub.wallId = null;
    tub.host = host;
    tub.offset = L;
    delete tub.endWallId; delete tub.dir; delete tub.standoff; delete tub.tapStart;
    for (const side of [1, -1]) {
      tub.side = side;
      const g = FG.fixtureGeometry([], tub);
      const back = midOf(g.corners[0], g.corners[1]);
      if ((g.center.x - back.x) * front.x + (g.center.z - back.z) * front.z > 0) break;
    }
    const g = FG.fixtureGeometry([], tub);
    const dx = centre.x - g.center.x, dz = centre.z - g.center.z;
    host.start = { x: host.start.x + dx, y: 0, z: host.start.z + dz };
    host.end = { x: host.end.x + dx, y: 0, z: host.end.z + dz };
  };
  const tubLand = (md, geo) => {
    const FG = window.DraftFixtureGeometry;
    const G = window.DraftGeometry2D;
    const tub = md.fixture;
    const c = geo.corners;
    if (!c || c.length < 4) return null;
    const u = unitOf(c[0], c[1]);                  // head to tap, along the tub
    const backMid = midOf(c[0], c[1]), frontMid = midOf(c[2], c[3]);
    const front = unitOf(backMid, frontMid);
    // The tap end by the tub's own drawing: an alcove tub's tap stands at
    // its faucetAlong, a plain one's at the far end of its line.
    const ends = [midOf(c[1], c[2]), midOf(c[3], c[0])];
    if (geo.faucetAlong != null && Math.abs(geo.faucetAlong - (geo.tubAlongStart ?? geo.alongStart)) < Math.abs(geo.faucetAlong - (geo.tubAlongEnd ?? geo.alongEnd))) ends.reverse();
    const faceGap = (pt, wall, frame) => {
      const { d } = G.pointToSegment(pt, wall);
      return Math.max(0, d - Math.max(Math.abs(frame.startOff), Math.abs(frame.endOff)));
    };
    // EVERY WALL AN END OR A LONG SIDE IS LET GO AGAINST, nearest first: a
    // stub too short to hold the tub is passed over for the next.
    const Es = [], Bs = [];
    fixtureWallsHere().forEach(wall => {
      const frame = wall.start && wall.end && FG.wallFrame(wall);
      if (!frame) return;
      const k = Math.abs(frame.ux * u.x + frame.uz * u.z);
      if (k < 0.26) {
        // ITS TAP END ONLY: a tub is never turned end for end to put the
        // tap on a wall its head was let go by (jb, 9 Dec 2026).
        const hits = [{ wall, frame, d: faceGap(ends[0], wall, frame), tapEnd: true }]
          .filter(e => e.d <= FREE_LAND_FT);
        if (hits.length) Es.push(hits[0]);
      }
      if (k > 0.97) {
        // ITS BACK ONLY: brought up front first, it is not turned round.
        const d = faceGap(backMid, wall, frame);
        if (d <= FREE_LAND_FT) Bs.push({ wall, frame, d });
      }
    });
    Es.sort((a, b) => a.d - b.d);
    Bs.sort((a, b) => a.d - b.d);
    // ITS BACK ON `wall`, its tap end against `end` (or the nearest crossing
    // wall when none is given): an alcove tub, if the alcove takes it.
    const onCorner = (wall, frame, end) => {
      const rx = geo.center.x - wall.start.x, rz = geo.center.z - wall.start.z;
      const along = rx * frame.ux + rz * frame.uz;
      const across = rx * frame.nx + rz * frame.nz;
      const side = across >= (frame.startOff + frame.endOff) / 2 ? 1 : -1;
      let endWall = end, dir;
      if (endWall) {
        const hit = FG.wallCross(wall, frame, endWall);
        if (!hit || hit.s < -0.2 || hit.s > 1.2) return false;
        dir = along >= hit.along ? 1 : -1;
      } else {
        // THE CROSSING WALL AT ITS TAP END, never one at its head.
        const tap = ends[0];
        const tapAlong = (tap.x - wall.start.x) * frame.ux + (tap.z - wall.start.z) * frame.uz;
        const near = tubEndWallNear(wall, frame, along, tapAlong >= along ? 1 : -1);
        if (!near) return false;
        endWall = near.other;
        dir = near.dir;
      }
      const record = { kind: 'tub', offset: 0, width: tub.width, depth: tub.depth, side, endWallId: endWall.id, dir };
      if (!FG.tubGeometry(fixtureWallsHere(), record, wall, frame)) return false;
      tub.wallId = wall.id;
      tub.offset = 0;
      tub.side = side;
      tub.endWallId = endWall.id;
      tub.dir = dir;
      delete tub.host; delete tub.standoff; delete tub.attach;
      return true;
    };
    for (const E of Es) for (const B of Bs) if (onCorner(B.wall, B.frame, E.wall)) return { wall: B.wall, how: 'corner' };
    for (const B of Bs) if (onCorner(B.wall, B.frame, null)) return { wall: B.wall, how: 'corner' };
    const E = Es[0];
    if (E && !Bs.length) {
      // FREE, ITS TAP END ON THE WALL: turned end for end if the head met it,
      // then up against the wall's face, its half inch off.
      // TOWARD ITS TAP END as it is drawn (a tub FLIPped has it at the start).
      freeTubAt(tub, geo.center, unitOf(geo.center, ends[0]), front);
      const g = FG.fixtureGeometry([], tub);
      const tap = midOf(g.corners[1], g.corners[2]);
      const f = E.frame, n = { x: f.nx, z: f.nz };
      const at = p => (p.x - E.wall.start.x) * n.x + (p.z - E.wall.start.z) * n.z;
      const sign = at(g.center) >= (f.startOff + f.endOff) / 2 ? 1 : -1;
      const face = sign > 0 ? Math.max(f.startOff, f.endOff) : Math.min(f.startOff, f.endOff);
      const move = face + sign * FG.wallGapOf(tub) - at(tap);
      const h = tub.host;
      h.start = { x: h.start.x + n.x * move, y: 0, z: h.start.z + n.z * move };
      h.end = { x: h.end.x + n.x * move, y: 0, z: h.end.z + n.z * move };
      return { wall: null, how: 'end' };
    }
    return null;
  };
  // AN ALCOVE TUB PULLED OUT OF ITS ALCOVE: as any piece pulled off its wall
  // (pullFixtureFree), a free tub on a line of its own, its tap end kept.
  const tubOutOfCorner = (fixture, host, frame) => {
    const FG = window.DraftFixtureGeometry;
    const geo = FG.tubGeometry(fixtureWallsHere(), fixture, host, frame);
    if (!geo) return false;
    const c = geo.corners;
    const near = frame.at(geo.faucetAlong, geo.backOff);
    const far = frame.at(geo.faucetAlong + geo.dir * geo.tubLen, geo.backOff);
    fixture.width = Math.max(Number(fixture.width) || 0, 0.5);
    freeTubAt(fixture, geo.center, unitOf(far, near), unitOf(midOf(c[0], c[1]), midOf(c[2], c[3])));
    fixture.levelId = fixture.levelId ?? host.levelId;
    return true;
  };
  const pullTubFree = md => {
    const { fixture, host, frame } = md;
    if (!tubOutOfCorner(fixture, host, frame)) return false;
    md.free = true;
    md.pulled = true;
    md.lit = null;
    md.joint = null;
    md.hostsWas = new Map([[fixture, hostCopy(fixture.host)]]);
    md.riders = [];
    sayOnStrip('TUB pulled out of its corner -- let it go with its tap end against a wall to stick it there.');
    return true;
  };
  // LET GO AGAINST A WALL, A KEPT FIXTURE GOES ONTO IT: the wall its back
  // face lands on (within 9"), its middle along that wall, the side it stands
  // on -- the WALL OFF projection. An island's pieces go with it.
  const FREE_LAND_FT = 0.75;
  // SQUARE ENOUGH to call a wall parallel to a piece's back or side: about
  // 2 degrees (|cos| within this of 0 or 1).
  const HELD_SQUARE = 0.035;
  // THE WAY A PIECE FACES in the room: its front, a unit vector -- a piece on
  // its back's wall faces off it to its side, one on its side faces along it.
  const pieceFront = geo => {
    if (!geo?.frame) return null;
    if (geo.piece?.frame) return { x: geo.piece.frame.nx, z: geo.piece.frame.nz };
    const s = geo.side === -1 ? -1 : 1;
    return { x: geo.frame.nx * s, z: geo.frame.nz * s };
  };
  // ── A PENINSULA LET GO BY A WALL (jb, 8 Dec 2026) ─────────────────────
  //
  // Its corner end within PENINSULA_SEAT_FT of the room face of a wall it
  // runs square into slides on to that face; then its deck's face within
  // PENINSULA_SEAT_FT of the end of a cabinet run (or stove) on that face
  // slides along to it, so the counters meet. It keeps the way it was
  // turned. Its line, and the lines of the pieces it holds, move together.
  // What it caught: 'wall', 'run' or null.
  const PENINSULA_SEAT_FT = 1.5;
  const seatPeninsula = (pen, riders = []) => {
    const FG = window.DraftFixtureGeometry;
    let geo = FG.fixtureGeometry(drawing.walls || [], pen);
    if (!geo?.peninsula || !pen.host) return null;
    const shift = (dx, dz) => [pen, ...riders].forEach(item => {
      if (!item.host) return;
      item.host = { ...item.host, start: { x: item.host.start.x + dx, y: 0, z: item.host.start.z + dz },
        end: { x: item.host.end.x + dx, y: 0, z: item.host.end.z + dz } };
    });
    const pc = geo.peninsula.corner;
    const out = { x: geo.frame.ux * pc, z: geo.frame.uz * pc };
    const mid = (geo.backOff + geo.frontOff) / 2;
    const end = geo.frame.at(geo.peninsula.cornerAlong, mid);
    let best = null;
    fixtureWallsHere().forEach(wall => {
      const f = wall.start && wall.end && FG.wallFrame(wall);
      if (!f) return;
      // SQUARE INTO IT: the peninsula's line across the wall.
      const dot = out.x * f.nx + out.z * f.nz;
      if (Math.abs(dot) < 0.95) return;
      const rx = end.x - wall.start.x, rz = end.z - wall.start.z;
      const along = rx * f.ux + rz * f.uz, across = rx * f.nx + rz * f.nz;
      if (along < -0.5 || along > f.len + 0.5) return;
      // The face on the room side: the side the cabinet stands on.
      const side = dot > 0 ? -1 : 1;
      const face = side > 0 ? f.endOff : f.startOff;
      const gap = (across - face) * side;
      if (gap < -(f.endOff - f.startOff) - 0.05 || gap > PENINSULA_SEAT_FT) return;
      if (!best || Math.abs(gap) < Math.abs(best.gap)) best = { wall, f, side, gap };
    });
    if (!best) return null;
    const { wall, f, side, gap } = best;
    shift(-f.nx * side * gap, -f.nz * side * gap);
    geo = FG.fixtureGeometry(drawing.walls || [], pen);
    // THE DECK'S FACE ON THE NEAREST RUN END on that face of that wall.
    const deck = geo.frame.at(geo.peninsula.innerAlong, geo.peninsula.deckOff);
    const deckAlong = (deck.x - wall.start.x) * f.ux + (deck.z - wall.start.z) * f.uz;
    let run = null;
    fixtures().forEach(o => {
      if (String(o.wallId) !== String(wall.id) || (o.side === -1 ? -1 : 1) !== side
        || Number(o.standoff) > 0 || !PENINSULA_RUN_KINDS.includes(o.kind)) return;
      const g = FG.fixtureGeometry(drawing.walls || [], o);
      if (!g || g.piece) return;
      [g.alongStart, g.alongEnd].forEach(a => {
        const d = a - deckAlong;
        if (Math.abs(d) <= PENINSULA_SEAT_FT && (!run || Math.abs(d) < Math.abs(run))) run = d;
      });
    });
    if (run != null) shift(f.ux * run, f.uz * run);
    return run != null ? 'run' : 'wall';
  };
  const freeFixtureLand = md => {
    const FG = window.DraftFixtureGeometry;
    const G = window.DraftGeometry2D;
    const geo = FG.fixtureGeometry(drawing.walls, md.fixture);
    if (!geo || !G) return null;
    md.tubLanded = null;
    md.peninsulaSeat = null;
    // A PENINSULA NEVER LIES DOWN ALONG A WALL (jb, 8 Dec 2026: "the
    // peninsulat should attach at the 2ft edge to the cabinet but it is
    // flipping sideways and attaching to the wall"): it stays free, as it
    // was turned, and seats its corner end on the wall it is let go by.
    if (FG.peninsulaOf && FG.peninsulaOf(md.fixture)) {
      md.peninsulaSeat = seatPeninsula(md.fixture, md.riders.map(r => r.item));
      return null;
    }
    if (md.fixture.kind === 'tub' && !md.riders.length) {
      const landed = tubLand(md, geo);
      if (landed) { md.tubLanded = landed; return landed.wall; }
    }
    // IT KEEPS THE WAY IT IS TURNED (jb, 9 Dec 2026: "the sink keeps
    // flipping to the wrong wall. can we make it so that the sink doesn't
    // rotate and grab walls unless the user uses the rotate command. keep
    // the objects in the rotation they are placed until the user changes
    // it"). It used to take whichever of its four sides was nearest a wall
    // and turn to put its back there -- in a corner an inch decided it, and
    // a vanity let go by the top wall turned a quarter onto the side wall.
    // Now it is never turned. It goes onto a wall only when:
    //   - its BACK is against it, the wall running the way the back does;
    //   - or, with no wall at its back, a SIDE is (ATTACH L or R), the
    //     piece standing as it is.
    // Its front against a wall, or a wall crossing it, leaves it free.
    // ROTATE (or ATTACH in OBJ / PROP) is how a piece is turned.
    const c = geo.corners;
    const F = pieceFront(geo);
    if (!F || !c || c.length < 4) return null;
    const ctr = geo.center;
    const sideOk = !md.riders.length && !!FG.canAttachSide?.(md.fixture);
    // ITS FOUR EDGES, each named by the way it faces.
    const edges = [0, 1, 2, 3].map(i => {
      const a = c[i], b = c[(i + 1) % 4];
      const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      const ol = Math.hypot(m.x - ctr.x, m.z - ctr.z) || 1;
      const o = { x: (m.x - ctr.x) / ol, z: (m.z - ctr.z) / ol };
      const k = o.x * F.x + o.z * F.z;
      return { m, len: Math.hypot(b.x - a.x, b.z - a.z), facing: k < -0.9 ? 'back' : k > 0.9 ? 'front' : 'side' };
    }).filter(e => e.facing === 'back' || (e.facing === 'side' && sideOk));
    // NOT A WALL TOO SHORT TO CARRY IT (jb, 29 Nov 2026: a 5' TUB let go
    // against a 2'-6" stub went on it, hung past both its ends, and the file
    // refused it on the next open -- the tub was gone). Such a wall is passed
    // over, so the piece stays free.
    const near = wall => {
      const frame = wall?.start && wall.end && FG.wallFrame(wall);
      if (!frame) return null;
      // RUNNING THE WAY THAT EDGE DOES: square to its front for the back,
      // with it for a side.
      const k = Math.abs(frame.ux * F.x + frame.uz * F.z);
      let best = null;
      edges.forEach(edge => {
        if (edge.facing === 'back' ? k > HELD_SQUARE : k < 1 - HELD_SQUARE) return;
        if (frame.len + 1e-6 < edge.len) return;
        // THE FACE, not the centre line: half the wall's thickness counts.
        const off = G.pointToSegment(edge.m, wall).d;
        const d = Math.max(0, off - Math.max(Math.abs(frame.startOff), Math.abs(frame.endOff)));
        // THE BACK FIRST, whenever a wall is in reach of it: a side wall an
        // inch nearer in a corner does not take it (jb's WC 1 vanity).
        const rank = d + (edge.facing === 'side' ? 10 : 0);
        if (d <= FREE_LAND_FT && (!best || rank < best.rank)) best = { wall, frame, d, rank, facing: edge.facing };
      });
      return best;
    };
    // THE WALL IT CAME OFF FIRST, when its back is still against it (a
    // block moved along its wall), so a crossing wall at its end does not
    // take it.
    let best = md.prefer && fixtureWallsHere().includes(md.prefer) ? near(md.prefer) : null;
    if (best && best.facing !== 'back') best = null;
    if (!best) fixtureWallsHere().forEach(wall => {
      const hit = near(wall);
      if (hit && (!best || hit.rank < best.rank)) best = hit;
    });
    if (!best) return null;
    const { wall, frame } = best;
    // RUN THE OTHER WAY from the line it stood on, a piece's own ends swap
    // names along the new wall: its CORNER leg, a tub's tap, an island's
    // sink slid off centre stay where they are in the room.
    const was = geo.frame;
    const reversed = !!was && best.facing === 'back' && (was.ux * frame.ux + was.uz * frame.uz) < 0;
    const legWas = md.fixture.kind === 'cornerbase' && geo.cornerAlong != null
      ? geo.frame.at(geo.cornerAlong, (geo.backOff + geo.frontOff) / 2) : null;
    [md.fixture, ...md.riders.map(r => r.item)].forEach(item => {
      const g = FG.fixtureGeometry(drawing.walls, item);
      if (!g?.center) return;
      const rx = g.center.x - wall.start.x, rz = g.center.z - wall.start.z;
      const along = rx * frame.ux + rz * frame.uz;
      const across = rx * frame.nx + rz * frame.nz;
      item.wallId = wall.id;
      item.offset = Math.max(0, Math.min(frame.len, along));
      item.side = across >= (frame.startOff + frame.endOff) / 2 ? 1 : -1;
      delete item.host;
      // AGAINST THE FACE: an island keeps the aisle it stood off at.
      if (item.kind !== 'island' && !md.riders.some(r => r.item === item)) delete item.standoff;
      if (item === md.fixture && best.facing === 'side') {
        // ITS FRONT STAYS WHERE IT LOOKED: along the wall one way or the
        // other, so the side against the wall is its left or its right.
        const toward = (F.x * frame.ux + F.z * frame.uz) >= 0 ? 1 : -1;
        item.attach = toward === item.side ? 'right' : 'left';
      } else if (item === md.fixture) delete item.attach;
      if (reversed) {
        if (item.kind === 'tub' && item.endWallId == null) {
          if (item.tapStart === true) delete item.tapStart; else item.tapStart = true;
        }
        if (Number.isFinite(Number(item.sinkShift)) && item.sinkShift != null) item.sinkShift = -Number(item.sinkShift);
      }
    });
    if (md.fixture.kind === 'cornerbase' && !md.riders.length) seatCornerOnWall(md.fixture, legWas);
    return wall;
  };
  // ── PICKED FIXTURES MOVE AS ONE BLOCK (jb, 1 Dec 2026) ────────────────
  //
  // "i'd like to be able to select these 2 items and them move them as a
  // group" -- "if i could select them and move as a block but keep them
  // 'UNASSEMBLED' i'd like that". Two or more fixtures in hand -- picked
  // with Shift or a box, or joined with Y (Movie, 25 Oct) -- go together
  // under MOVE and under a SELECT drag on one of them, and stay separate
  // pieces. On one wall they slide along it as one, their gaps kept, held
  // inside it, and their outer sides catch a neighbour's within an inch
  // (sideSnap). Pulled PULL_FREE_FT square off the wall -- a lone piece's
  // rule -- the whole block comes off and goes where the hand takes it; let
  // go, each piece goes onto a wall its back lands against (its own first),
  // or stands free. Pieces on different walls, or already free, go as one
  // rigid block from the press. An island takes its pieces; a piece inside
  // an island goes with its island only. One UNDO puts the lot back.
  //
  // THE CARRY: a set of fixtures lifted off their walls onto lines of their
  // own (as pullFixtureFree lifts one), moved by a travel, landed again. Also
  // what a selection MOVE or an assembly's drag uses for the fixtures it
  // holds whose wall is not moving with it (jb, 1 Dec 2026: "even when its
  // assembles just the wall seems to move and the cabinets stay where they
  // are").
  const fixtureCarryBegin = items => {
    const FG = window.DraftFixtureGeometry;
    const all = fixtures();
    // NOT A TUB HELD IN ITS ALCOVE by an end wall: it comes out of its
    // corner on its own drag only (pullTubFree).
    const lead = items.filter(f => f && !(f.kind === 'tub' && f.endWallId)
      && (f.kind === 'island' || !items.includes(FG.islandHolding(all, f))));
    if (!lead.length) return null;
    const riders = new Map(lead.map(f => [f, f.kind === 'island' ? FG.islandPieces(all, f) : []]));
    const moving = [...new Set(lead.flatMap(f => [f, ...riders.get(f)]))];
    // ONE LINE PER WALL THEY CAME OFF, so pieces of one run stay a run.
    const lineOf = new Map();
    const hosts = new Map();
    for (const f of lead) {
      const wall = f.wallId != null ? fixtureWallsHere().find(w => String(w.id) === String(f.wallId)) : null;
      const host = wall ? wall : f.host;
      if (!host?.start || !host?.end) return null;
      const key = wall ? `w:${wall.id}` : `h:${f.host.id}`;
      if (!lineOf.has(key)) lineOf.set(key, `free:${f.id}`);
      const line = { id: f.kind === 'island' ? `free:${f.id}` : lineOf.get(key),
        start: { x: host.start.x, y: 0, z: host.start.z }, end: { x: host.end.x, y: 0, z: host.end.z },
        wallType: host.wallType, refLine: host.refLine || 'center' };
      [f, ...riders.get(f)].forEach(item => hosts.set(item, { line, wall }));
    }
    return { lead, riders, moving, hosts, edits: moving.map(item => ({ item, before: { ...item } })), lifted: false };
  };
  const fixtureCarryTo = (c, dx, dz) => {
    c.edits.forEach(({ item, before }) => { item.offset = before.offset; });
    c.hosts.forEach(({ line }, item) => {
      item.wallId = null;
      item.host = { ...line, start: { x: line.start.x + dx, y: 0, z: line.start.z + dz },
        end: { x: line.end.x + dx, y: 0, z: line.end.z + dz } };
    });
    c.lifted = true;
  };
  const fixtureCarryRevert = c => {
    c.edits.forEach(({ item, before }) => {
      Object.keys(item).forEach(k => { if (!(k in before)) delete item[k]; });
      Object.assign(item, before);
    });
    c.lifted = false;
  };
  // ── ROTATE TURNS A PIECE ON A WALL (jb, 9 Dec 2026) ──────────────────
  //
  // "keep the objects in the rotation they are placed until the user
  // changes it" -- so ROTATE is how a piece is turned, and it no longer
  // refuses one on a wall. Picked pieces whose wall is not turning with
  // them come off it first, onto lines of their own where they stood (as
  // a pull off the wall lifts them; an alcove tub out of its corner), and
  // turn about their middle as free pieces do. They stand free after it:
  // let go against a wall, each goes onto it as it is now turned. An
  // island takes its pieces; a piece inside an island alone stays put.
  // { edits, items }: the 'props' edits that put them back on their walls
  // (first in the turn's UNDO), and every piece now on a line of its own.
  const fixtureTurnLift = entries => {
    const FG = window.DraftFixtureGeometry;
    if (!FG) return null;
    const turning = new Set(entries.filter(e => e.type === 'wall').map(e => String(e.item.id)));
    const all = fixtures();
    const list = entries.filter(e => e.type === 'fixture' && e.item.wallId != null && !turning.has(String(e.item.wallId)))
      .map(e => e.item).filter(f => !FG.islandHolding(all, f));
    if (!list.length) return null;
    const edits = [], items = [];
    list.filter(f => f.kind === 'tub' && f.endWallId).forEach(f => {
      const wall = fixtureWallsHere().find(w => String(w.id) === String(f.wallId));
      const frame = wall && FG.wallFrame(wall);
      const before = { ...f };
      if (frame && tubOutOfCorner(f, wall, frame)) { edits.push({ item: f, before }); items.push(f); }
    });
    const rest = list.filter(f => !(f.kind === 'tub' && f.endWallId));
    const carry = rest.length ? fixtureCarryBegin(rest) : null;
    if (carry) {
      fixtureCarryTo(carry, 0, 0);
      edits.push(...carry.edits);
      items.push(...carry.moving);
    }
    return items.length ? { edits, items } : null;
  };
  // LET GO: each lead piece onto the wall it came off if its back is still
  // against it, else any wall freeFixtureLand finds, else free. The words.
  const fixtureCarryLand = c => {
    let onWall = 0;
    c.lead.forEach(f => {
      const md = { fixture: f, riders: c.riders.get(f).map(item => ({ item })), prefer: c.hosts.get(f)?.wall || null };
      if (freeFixtureLand(md)) onWall += 1;
    });
    return { onWall, free: c.lead.length - onWall };
  };
  // A CARRY LET GO after a move of other things too: landed, its run's half
  // inches settled, and the 'props' step that puts it back -- for the
  // caller to fold into its own, so one UNDO takes the lot. null if nothing
  // was lifted.
  const fixtureCarryFinish = c => {
    if (!c?.lifted) return null;
    const landed = fixtureCarryLand(c);
    const edits = [...c.edits];
    settleFixtureGaps().forEach(e => { if (!edits.some(x => x.item === e.item)) edits.push(e); });
    return { step: { kind: 'props', edits }, landed };
  };
  // WHAT IN THE HAND IS A BLOCK: two or more fixtures and nothing else, or a
  // Y assembly of fixtures only that the hand is on.
  const fixtureBlockPieces = () => {
    if (!selection.length || selection.some(entry => entry.type !== 'fixture')) return null;
    const FG = window.DraftFixtureGeometry;
    const all = fixtures();
    let picked = selection.map(entry => entry.item);
    const owner = groupOf(selection[0]);
    if (owner && selection.every(entry => groupOf(entry) === owner)
      && !(owner.members || []).some(m => m.type !== 'fixture')) {
      picked = all.filter(f => owner.members.some(m => String(m.id) === String(f.id)));
    }
    const pieces = picked.filter(f => f.kind === 'island' || !picked.includes(FG.islandHolding(all, f)));
    return pieces.length >= 2 ? pieces : null;
  };
  const fixtureSetSlide = at => {
    const pieces = fixtureBlockPieces();
    if (!pieces) return null;
    const carry = fixtureCarryBegin(pieces);
    if (!carry) return null;
    const hostId = pieces[0].wallId;
    const oneWall = hostId != null && pieces.every(p => String(p.wallId) === String(hostId) && p.kind !== 'island');
    const wall = oneWall ? fixtureWallsHere().find(wl => String(wl.id) === String(hostId)) : null;
    const frame = wall && window.DraftFixtureGeometry?.wallFrame(wall);
    return { kind: 'fixtures', at, pieces, frame: frame || null, free: !frame, carry,
      was: pieces.map(p => Number(p.offset) || 0), edits: carry.edits, moved: false };
  };
  // Each piece's ends on the block's one wall (FG.pieceEnds), read once.
  const fixtureBlockEnds = d => (d.ends ||= d.pieces.map(p => {
    const FG = window.DraftFixtureGeometry;
    return FG.hostOf(fixtureWallsHere(), p) ? FG.pieceSlideEnds(fixtureWallsHere(), p) : [0, d.frame.len];
  }));
  const fixtureSetTo = (d, raw) => {
    const { frame, pieces, was } = d;
    let dx = raw.x - d.at.x, dz = raw.z - d.at.z;
    if (!d.free && Math.abs(dx * frame.nx + dz * frame.nz) > PULL_FREE_FT) {
      // PULLED OFF THE WALL, all of them at once.
      d.free = true;
      d.lit = null;
      sayOnStrip(`${pieces.length} pieces pulled off their wall -- let go against a wall to stick them there, `
        + 'or on the floor to leave them free.');
    }
    if (d.free) {
      if (tsquareLive()) { if (Math.abs(dx) >= Math.abs(dz)) dz = 0; else dx = 0; }
      if (footOn) { dx = quantiseFeet(dx); dz = quantiseFeet(dz); }
      fixtureCarryTo(d.carry, dx, dz);
      // ITS CORNERS CATCH (fixtureCornerCatch).
      const caught = fixtureCornerCatch(d.carry.lead, (d.cornerTargets ||= fixtureCornerTargets(d.carry.moving)), squareAxisOf(dx, dz));
      d.lit = caught ? caught.lit : null;
      if (caught) { dx += caught.dx; dz += caught.dz; fixtureCarryTo(d.carry, dx, dz); }
      d.moved = Math.hypot(dx, dz) > 1e-6;
      d.dx = dx; d.dz = dz;
      return;
    }
    let dAlong = dx * frame.ux + dz * frame.uz;
    // THE SIDES CATCH: the nearest of any piece's sides to a neighbour's
    // side outside the set, within an inch.
    d.lit = null;
    if (snapLive()) {
      let best = null, bestD = SIDE_SNAP_FT + 1e-9;
      pieces.forEach((p, i) => {
        const half = window.DraftFixtureGeometry.alongWidth(p) / 2;
        window.DraftFixtureGeometry.runMates(fixtures(), p)
          .filter(o => o.kind !== 'island' && !pieces.includes(o)).forEach(o => {
            const oh = window.DraftFixtureGeometry.alongWidth(o) / 2;
            const o0 = Number(o.offset) - oh, o1 = Number(o.offset) + oh;
            // Beside a stove, its half-inch line (sideSnap).
            const gap = window.DraftFixtureGeometry.sideGapBetween(p, o);
            [o1 + gap + half, o0 - gap - half].forEach(t => {
              const shift = t - was[i];
              if (Math.abs(shift - dAlong) < bestD) { bestD = Math.abs(shift - dAlong); best = shift; }
            });
          });
      });
      if (best != null) dAlong = best;
      // ELSE A CORNER, along the wall (fixtureCornerCatch).
      else {
        pieces.forEach((p, i) => { p.offset = was[i] + dAlong; });
        const caught = fixtureCornerCatch(pieces, (d.cornerTargets ||= fixtureCornerTargets(d.carry.moving)), { x: frame.ux, z: frame.uz });
        if (caught) { dAlong += caught.dx * frame.ux + caught.dz * frame.uz; d.lit = caught.lit; }
      }
    }
    // INSIDE THE WALL, all of them -- on to a corner's face past an end
    // where the wall's face runs on (FG.pieceEnds).
    const ends = fixtureBlockEnds(d);
    const lo = Math.max(...pieces.map((p, i) => ends[i][0] + window.DraftFixtureGeometry.alongWidth(p) / 2 - was[i]));
    const hi = Math.min(...pieces.map((p, i) => ends[i][1] - window.DraftFixtureGeometry.alongWidth(p) / 2 - was[i]));
    dAlong = Math.min(Math.max(dAlong, lo), Math.max(hi, lo));
    pieces.forEach((p, i) => { p.offset = was[i] + dAlong; });
    d.moved = Math.abs(dAlong) > 1e-9;
    d.along = dAlong;
  };
  // THE BLOCK'S MOVE, MADE EXACT (jb, 2 Dec 2026: "i'm trying to select
  // these 2 items and move them over 0.5\" but it zooms out full screen
  // before i finish"). The box was shut after a block move, so the 0 of
  // 0.5 reached the page's 0-TO-FIT. Now the drag gives the way, the box
  // the distance, as it does for a wall or a door: the drag's own step is
  // taken back by the caller and the pieces set that far from where they
  // started -- along their wall, held inside it, no side or corner catch to
  // pull a half inch onto a neighbour; or, a block already off its wall, the
  // same way it went, and let go as a release would. One UNDO takes it back.
  // Returns the words for the strip.
  const fixtureSetByTyped = (d, feet) => {
    const { pieces, was } = d;
    const n = pieces.length;
    let words, settled = [];
    if (!d.free) {
      const FG = window.DraftFixtureGeometry;
      const sign = Math.sign(d.along || 0) || 1;
      const ends = fixtureBlockEnds(d);
      const lo = Math.max(...pieces.map((p, i) => ends[i][0] + FG.alongWidth(p) / 2 - was[i]));
      const hi = Math.min(...pieces.map((p, i) => ends[i][1] - FG.alongWidth(p) / 2 - was[i]));
      const dAlong = Math.min(Math.max(sign * feet, lo), Math.max(hi, lo));
      pieces.forEach((p, i) => { p.offset = was[i] + dAlong; });
      d.along = dAlong;
      // THE HALF INCH OFF A CROSSING WALL STILL HOLDS (settleWallGaps): a
      // run that already fills its wall, a half inch off each end, has
      // nowhere to go, and the strip says so rather than "slid".
      settled = settleFixtureGaps();
      const went = Math.abs((Number(pieces[0].offset) || 0) - was[0]);
      if (went < 1e-6) {
        settled.forEach(({ item, before }) => { item.offset = before.offset; });
        d.edits.forEach(({ item, before }) => { item.offset = before.offset; });
        return `${n} pieces have no room to go ${feetLabel(feet)} that way -- their run already stands `
          + 'the half inch off the wall it meets. Nothing moved.';
      }
      words = Math.abs(went - feet) > 1e-6
        ? `${n} pieces slid ${feetLabel(went)} along their wall -- as far as it lets them, the half inch off the wall kept. UNDO puts them back.`
        : `${n} pieces slid ${feetLabel(feet)} along their wall together. UNDO puts them back.`;
    } else {
      const len = Math.hypot(d.dx || 0, d.dz || 0);
      const dx = d.dx / len * feet, dz = d.dz / len * feet;
      fixtureCarryTo(d.carry, dx, dz);
      d.dx = dx; d.dz = dz;
      const landed = fixtureCarryLand(d.carry);
      words = !landed.free ? `${n} pieces moved ${feetLabel(feet)} together, on ${landed.onWall === 1 ? 'a wall' : 'their walls'}. UNDO puts them back.`
        : `${n} pieces moved ${feetLabel(feet)} together${landed.onWall ? `: ${landed.onWall} on a wall, ${landed.free} standing free` : ', standing free'}. UNDO puts them back.`;
    }
    const edits = [...d.edits];
    [...settled, ...settleFixtureGaps()].forEach(e => { if (!edits.some(x => x.item === e.item)) edits.push(e); });
    undoStack.push({ kind: 'props', edits });
    markDirty();
    return words;
  };
  // LET GO, from MOVE or a SELECT drag: one 'props' step for every piece.
  // True when it wrote an UNDO step.
  const fixtureSetRelease = d => {
    if (!d.moved) {
      fixtureCarryRevert(d.carry);
      return false;
    }
    let landed = null;
    if (d.free) landed = fixtureCarryLand(d.carry);
    const edits = [...d.edits];
    const settled = settleFixtureGaps();
    // SETTLED BACK WHERE IT BEGAN: a run a half inch off a crossing wall
    // that the drag took toward it (or one that fills its wall) is put
    // back by the half inch rule, and "slid" would be a lie.
    if (!d.free && d.pieces.every((p, i) => Math.abs((Number(p.offset) || 0) - d.was[i]) < 1e-6)) {
      settled.forEach(({ item, before }) => { item.offset = before.offset; });
      fixtureCarryRevert(d.carry);
      sayOnStrip(`${d.pieces.length} pieces stay put -- the run stands the half inch off the wall it meets. `
        + 'Type a length to slide it an exact distance.');
      return false;
    }
    settled.forEach(e => { if (!edits.some(x => x.item === e.item)) edits.push(e); });
    undoStack.push({ kind: 'props', edits });
    markDirty();
    const n = d.pieces.length;
    sayOnStrip(!landed ? `${n} pieces slid along their wall together. UNDO puts them back.`
      : !landed.free ? `${n} pieces moved together, on ${landed.onWall === 1 ? 'a wall' : 'their walls'}. UNDO puts them back.`
        : !landed.onWall ? `${n} pieces moved together, standing free -- let them go against a wall to put them on it. UNDO puts them back.`
          : `${n} pieces moved together: ${landed.onWall} on a wall, ${landed.free} standing free. UNDO puts them back.`);
    return true;
  };
  // THE FIXTURES A SELECTION MOVE CARRIES BESIDE ITS POINTS: those in hand
  // whose wall is not in hand too (a piece on a moving wall rides it).
  const selectionFixtureCarry = entries => {
    const moving = new Set(entries.filter(e => e.type === 'wall').map(e => String(e.item.id)));
    const loose = entries.filter(e => e.type === 'fixture' && !(e.item.wallId != null && moving.has(String(e.item.wallId))))
      .map(e => e.item);
    return loose.length ? fixtureCarryBegin(loose) : null;
  };
  // A FIXTURE LET GO, from the SELECT drag or the MOVE verb alike.
  // ONE GESTURE, ONE UNDO: a 'props' step restores each record in place,
  // the island's aisle key coming or going with it. AND LET GO BY A
  // CROSSING WALL, IT STANDS ITS HALF INCH OFF IT (settleFixtureGaps), in
  // the same step.
  const fixtureMoveRelease = md => {
    const gapIn = () => settleFixtureGaps().forEach(e => {
      if (!md.edits.some(x => x.item === e.item)) md.edits.push(e);
    });
    // THE WALL ENDS IT CARRIED come back with it on UNDO, in one step.
    const withLinks = step => (md.links?.length
      ? { kind: 'batch', steps: [step, { kind: 'move', before: md.links.map(({ vtx, x, z, offX, offZ }) => ({ vtx, x, z, offX, offZ })) }] }
      : step);
    // SLID ON TO A DOOR OR WINDOW, A FIREPLACE GOES BACK where it was.
    const covered = md.moved && !md.free ? openingsUnderFireplace(md.fixture) : [];
    if (covered.length) {
      md.edits.forEach(({ item, before }) => {
        Object.keys(item).forEach(k => { if (!(k in before)) delete item[k]; });
        Object.assign(item, before);
      });
      (md.links || []).forEach(({ vtx, x, z }) => { if (vtx) { vtx.x = x; vtx.z = z; } });
      sayOnStrip(`${fixtureLabel(md.fixture)} would cover the ${openingWords(covered[0])} -- put back where it was.`);
      return;
    }
    // LET GO BY THE OTHER LAUNDRY PIECE, it goes beside it, its back on the
    // same wall (laundryLand), from a free drag or a slide along another wall.
    const laundry = md.moved && !md.endDrag ? laundryLand(md.fixture, md) : null;
    if (laundry) {
      gapIn();
      undoStack.push(withLinks({ kind: 'props', edits: [...md.edits] }));
      markDirty();
      sayOnStrip(`${fixtureLabel(md.fixture)} moved beside the ${fixtureLabel(laundry.mate)}, its back on the same wall`
        + `${laundry.mateOffset != null ? ` -- the ${fixtureLabel(laundry.mate)} slid over to make room` : ''}. UNDO puts it back.`);
      return;
    }
    if (md.moved && !md.free) { if (!md.island && !md.endDrag) rehostSlid(md.fixture); gapIn(); carryFixtureLinks(md); }
    if (md.moved && md.free) {
      const onto = freeFixtureLand(md);
      gapIn();
      carryFixtureLinks(md);
      undoStack.push(withLinks({ kind: 'props', edits: [...md.edits] }));
      markDirty();
      const tubWords = { corner: 'TUB is in that corner now, its tap end against the wall. UNDO puts it back.',
        end: 'TUB has its tap end against that wall, standing free. UNDO puts it back.' };
      if (md.tubLanded) sayOnStrip(tubWords[md.tubLanded.how]);
      else if (md.peninsulaSeat) {
        sayOnStrip(`PENINSULA's corner end is against the wall${md.peninsulaSeat === 'run' ? ', its corner on the cabinets there' : ''}. UNDO puts it back.`);
      }
      else if (onto && md.fixture.kind === 'cornerbase') {
        sayOnStrip(`${fixtureLabel(md.fixture)} is on that wall now, its corner end toward the nearest wall it meets. UNDO puts it back.`);
      } else {
        // NO ATTACH TO B / L / R ASKED (jb, 9 Dec 2026): the way it is held
        // says which of its sides is on the wall. OBJ / PROP's ATTACH row
        // still turns it on purpose.
        const by = md.fixture.attach === 'left' ? 'its left side' : md.fixture.attach === 'right' ? 'its right side' : 'its back';
        sayOnStrip(onto ? `${fixtureLabel(md.fixture)} is on that wall now, ${by} to it, turned as it was. UNDO puts it back.`
          : `${fixtureLabel(md.fixture)} moved, on no wall, turned as it was -- let it go with its back (or a side) `
            + 'against a wall to put it on it; ROTATE turns it. UNDO puts it back.');
      }
    } else if (md.moved) {
      undoStack.push(withLinks({ kind: 'props', edits: md.edits }));
      markDirty();
      // ITS WIDTH IN OBJ / PROP READS THE LENGTH THE DRAG LEFT (jb, 1 Dec
      // 2026: the panel still said 3'-6 1/8" after an end was dragged).
      if (md.endDrag) { showSelectionProps(); renderObjProp(); }
      sayOnStrip(md.endDrag
        ? `${fixtureLabel(md.fixture)} ${md.endDrag.mates.length ? `and its ${md.endDrag.mates.map(m => fixtureLabel(m.item)).join(' and ')} ` : ''}`
          + `now ${sizeText(md.fixture.width)} long. UNDO puts it back.`
        : md.fixture.kind === 'island'
        ? `ISLAND moved${md.riders.length ? ', its pieces with it' : ''}. UNDO puts it back.`
        : `${fixtureLabel(md.fixture)} slid ${md.island ? 'inside its island' : 'along its wall'}. UNDO puts it back.`);
    }
  };
  // ── THE ISLAND SINK SLID BY HAND (jb, 2 Dec 2026) ─────────────────────
  //
  // "grab the sink within the island and move it side to side (to one end
  // or the other or back to center etc". jb chose: pick the island first,
  // then a press on its sink slides the sink along it (the island stays
  // put); a press anywhere else on the top still moves the island. It
  // catches at the centre, at either end (3" in from the cabinet's end)
  // and flush against a DW the island holds (FG.islandSinkSlide).
  const ISLAND_SINK_CATCH_PX = 12;
  const islandSinkAt = at => {
    const FG = window.DraftFixtureGeometry;
    if (!FG?.islandSinkRing || selection.length !== 1) return null;
    const island = selection[0].item;
    if (!island || island.kind !== 'island' || !FG.islandSinkOf(island)) return null;
    const geo = FG.fixtureGeometry(fixtureWallsHere(), island);
    const ring = geo && FG.islandSinkRing(island, geo);
    return ring && pointInRing(ring, at) ? { island, geo } : null;
  };
  const islandSinkBegin = (grab, at) => {
    const f = grab.geo.frame;
    const o = f.at(0, 0);
    const along = p => (p.x - o.x) * f.ux + (p.z - o.z) * f.uz;
    return {
      kind: 'islandsink', island: grab.island, geo: grab.geo, along, grabAlong: along(at),
      was: window.DraftFixtureGeometry.islandSinkShift(grab.island),
      before: { ...grab.island }, caught: null, moved: false,
    };
  };
  const islandSinkTo = (md, raw) => {
    const FG = window.DraftFixtureGeometry;
    const want = md.was + md.along(raw) - md.grabAlong;
    const catchFt = Math.max(1 / 12, ISLAND_SINK_CATCH_PX / view.scale);
    const got = FG.islandSinkSlide(fixtures(), md.island, want, catchFt);
    if (!got) return;
    if (got.shift) md.island.sinkShift = got.shift;
    else delete md.island.sinkShift;
    md.caught = got.caught;
    md.moved = Math.abs(got.shift - md.was) > 1e-6;
    // THE DISTANCE AS IT GOES (jb, 9 Dec 2026: "HAVING HARD TIME
    // REPOSITIONING the sink"), the same figure OBJ / PROP's typed box takes.
    const end = FG.islandSinkEnd(md.island, md.geo);
    sayOnStrip(`SINK centre ${sizeText(Math.max(0, (got.shift - end.base) * end.sign))} from the ${end.word}`
      + ` -- type it in OBJ / PROP (SINK CENTRE FROM ${end.word}) for an exact spot.`);
  };
  const islandSinkRelease = md => {
    if (!md.moved) return;
    undoStack.push({ kind: 'props', edits: [{ item: md.island, before: md.before }] });
    markDirty();
    const FG = window.DraftFixtureGeometry;
    const shift = FG.islandSinkShift(md.island);
    const where = md.caught === 'centre' || !shift ? 'centred in the island'
      : md.caught === 'end' ? 'at the end of the island'
        : md.caught === 'piece' ? 'tight against the DW'
          : `${sizeText(Math.abs(shift))} off centre`;
    sayOnStrip(`SINK ${where}. UNDO puts it back.`);
  };
  // ── ATTACH TO BACK / LEFT / RIGHT (jb, 27 Nov 2026) ─────────────────────
  //
  // "when it attached to the wall can we have a popup that says ATTACH TO
  // BACK / LEFT / RIGHT" -- "and if they press thru button mouse click or
  // space enter it will take BACK as default" -- "they will need to press R
  // or L to choose side" -- "or press the onscreen button in the popup".
  // Shown by the piece when it goes onto a wall: pressed onto one, or let go
  // against one. B, L or R, or a button, answers; Space, Enter, Escape or a
  // press anywhere else is BACK. Any other key is BACK too, and goes on to do
  // what it does. A side changed is its own 'props' step, after the one that
  // put the piece on the wall.
  const attachCard = document.getElementById('attach-ask');
  let attachPending = null;
  const ATTACH_WORD = { back: 'its BACK', left: 'its LEFT side', right: 'its RIGHT side' };
  // THE SIDE A PIECE STANDS AGAINST ITS WALL BY, as one undo step; its run
  // settles its half inches round it in the same step.
  const setFixtureAttach = (items, attach) => {
    const FG = window.DraftFixtureGeometry;
    const list = items.filter(f => f && FG.canAttachSide(f) && FG.attachOf(f) !== attach);
    if (!list.length) return false;
    const edits = list.map(item => ({ item, before: { ...item } }));
    list.forEach(item => { if (attach === 'back') delete item.attach; else item.attach = attach; });
    settleFixtureGaps().forEach(e => { if (!edits.some(x => x.item === e.item)) edits.push(e); });
    undoStack.push({ kind: 'props', edits });
    markDirty();
    showSelectionProps();
    paint();
    return true;
  };
  const closeAttach = choice => {
    const fixture = attachPending;
    attachPending = null;
    if (attachCard) attachCard.hidden = true;
    if (!fixture || !(drawing?.fixtures || []).includes(fixture)) return;
    if (setFixtureAttach([fixture], choice)) {
      sayOnStrip(`${fixtureLabel(fixture)} is on its wall by ${ATTACH_WORD[choice]}. UNDO puts it back.`);
    }
  };
  const offerAttach = fixture => {
    const FG = window.DraftFixtureGeometry;
    if (!attachCard || !fixture || fixture.wallId == null || !FG?.canAttachSide(fixture)) return;
    if (attachPending) closeAttach('back');
    attachPending = fixture;
    const what = attachCard.querySelector('[data-attach-what]');
    if (what) what.textContent = fixtureLabel(fixture);
    attachCard.querySelectorAll('[data-attach]').forEach(b => b.setAttribute('aria-pressed',
      String(b.dataset.attach === FG.attachOf(fixture))));
    attachCard.hidden = false;
    // BY THE PIECE: just under its middle on the sheet, kept on screen.
    const geo = FG.fixtureGeometry(drawing.walls || [], fixture);
    const rect = canvas.getBoundingClientRect();
    const p = geo?.center ? toS(geo.center) : { x: rect.width / 2, y: rect.height / 2 };
    const w = attachCard.offsetWidth || 260, h = attachCard.offsetHeight || 90;
    const x = Math.min(Math.max(rect.left + p.x - w / 2, 8), window.innerWidth - w - 8);
    const y = Math.min(Math.max(rect.top + p.y + 28, 8), window.innerHeight - h - 8);
    attachCard.style.left = `${Math.round(x)}px`;
    attachCard.style.top = `${Math.round(y)}px`;
  };
  if (attachCard) {
    attachCard.querySelectorAll('[data-attach]').forEach(b => b.addEventListener('click', event => {
      event.stopPropagation();
      closeAttach(b.dataset.attach);
    }));
    window.addEventListener('keydown', event => {
      if (!attachPending) return;
      const key = String(event.key || '').toLowerCase();
      const pick = { b: 'back', l: 'left', r: 'right', ' ': 'back', enter: 'back', escape: 'back' }[key];
      if (event.ctrlKey || event.metaKey || event.altKey || !pick) { closeAttach('back'); return; }
      event.preventDefault();
      event.stopImmediatePropagation();
      closeAttach(pick);
    }, true);
    window.addEventListener('pointerdown', event => {
      if (!attachPending || attachCard.contains(event.target)) return;
      closeAttach('back');
    }, true);
  }
  // ── A DRYER BESIDE THE WASHER (jb, 10 Dec 2026) ─────────────────────
  //
  // "if a user places a dryer right beside a washer can the program position
  // them same direction beside each other and lock the back to same wall".
  // A washer or dryer pressed, or let go, by the other stands tight beside
  // it on its wall and face (fixture-geometry laundryPairFor), not on the
  // nearer side wall of a tight closet turned a quarter over it.
  const laundryPairAt = (piece, at) => {
    const FG = window.DraftFixtureGeometry;
    if (!FG?.laundryPairFor || !FG.LAUNDRY_KINDS.has(piece.kind)) return null;
    return FG.laundryPairFor(fixtureWallsHere(), fixtures(), piece, at);
  };
  const laundryPairWords = (label, pair) => `${label} placed beside the ${fixtureLabel(pair.mate)}, its back on the same wall`
    + `${pair.mateOffset != null ? ` -- the ${fixtureLabel(pair.mate)} slid over to make room` : ''}. UNDO takes it out.`;
  const laundryPress = (kind, pair) => {
    const mark = undoStack.length;
    if (pair.mateOffset != null) {
      const before = { ...pair.mate };
      pair.mate.offset = pair.mateOffset;
      undoStack.push({ kind: 'props', edits: [{ item: pair.mate, before }] });
    }
    const placed = addFixture(kind, pair.wall, {
      offset: pair.offset, width: kind.widthFt, side: pair.side,
      ...(pair.standoff > 0 ? { standoff: pair.standoff } : {}),
    });
    if (undoStack.length - mark > 1) undoStack.push({ kind: 'batch', steps: undoStack.splice(mark) });
    sayOnStrip(laundryPairWords(kind.label, pair));
    return placed;
  };
  // LET GO BY THE OTHER ONE, from a drag: true when it went beside it. The
  // record is changed in place; the caller's 'props' step holds its before.
  const laundryLand = (fixture, md) => {
    const FG = window.DraftFixtureGeometry;
    if (!FG?.laundryPairFor || !FG.LAUNDRY_KINDS.has(fixture.kind) || md.riders?.length) return null;
    const geo = FG.fixtureGeometry(fixtureWallsHere(), fixture);
    if (!geo?.center) return null;
    const pair = laundryPairAt({ kind: fixture.kind, width: FG.alongWidth(fixture), self: fixture }, geo.center);
    if (!pair) return null;
    // ALREADY BESIDE IT on its wall: nothing to do.
    if (String(fixture.wallId) === String(pair.mate.wallId) && (fixture.side === -1 ? -1 : 1) === pair.side
      && FG.attachOf(fixture) === 'back' && pair.mateOffset == null
      && Math.abs((Number(fixture.offset) || 0) - pair.offset) < 1e-6) return null;
    // SLID ALONG A WALL, it only goes over when it came down ON the other
    // one: a dryer slid along the side wall of an L clear of the washer is
    // where it was meant to be.
    if (!md.free) {
      const box = g => {
        const xs = g.corners.map(p => p.x), zs = g.corners.map(p => p.z);
        return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      };
      const mg = FG.fixtureGeometry(fixtureWallsHere(), pair.mate);
      if (!mg?.corners) return null;
      const [ax0, ax1, az0, az1] = box(geo), [bx0, bx1, bz0, bz1] = box(mg);
      const over = Math.min(ax1, bx1) - Math.max(ax0, bx0) > 1e-3 && Math.min(az1, bz1) - Math.max(az0, bz0) > 1e-3;
      if (!over) return null;
    }
    if (pair.mateOffset != null && !md.edits.some(e => e.item === pair.mate)) md.edits.push({ item: pair.mate, before: { ...pair.mate } });
    if (pair.mateOffset != null) pair.mate.offset = pair.mateOffset;
    fixture.wallId = pair.wall.id;
    fixture.levelId = pair.wall.levelId;
    fixture.view = pair.wall.view || 'plan';
    fixture.side = pair.side;
    fixture.offset = pair.offset;
    delete fixture.host;
    delete fixture.attach;
    if (pair.standoff > 0) fixture.standoff = pair.standoff; else delete fixture.standoff;
    return pair;
  };
  const fixturePress = at => {
    if (washroomPreset) return dropWashroom(at);
    if (kitchenPreset) return dropKitchen(at);
    const kind = fixtureKind();
    // THE TUB CLICKS ON LIKE THE SHOWER (Movie, 28 Oct: "I CAN'T INSERT a
    // TUB ... shower i can insert but can't do a tub"): its back to the wall
    // pressed, and into the corner when pressed by one.
    if (kind.preset === true) {
      sayOnStrip(`${kind.label} is not on this page yet — it takes a gesture of its own.`);
      return null;
    }
    // A DW PRESSED ON AN ISLAND GOES INTO IT (jb, 2 Dec 2026), not loose
    // on top of it: islandDishPress.
    if (kind.id === 'dish') {
      const island = islandUnder(at);
      if (island) return islandDishPress(kind, island, at);
    }
    if (kind.id === 'peninsula') return peninsulaPress(kind, at);
    // A BUILT-IN's run reaches as far as the piece does (jb, 29 Nov 2026):
    // a shelf is pressed where it will be, a foot or so off the wall.
    const reachAll = !kind.run || window.DraftFixtureGeometry?.isBuiltIn?.(kind.id);
    const placement = fixturePlacement(at, reachAll ? (Number(kind.depthFt) || 0) + 0.5 : 0);
    // AWAY FROM EVERY WALL, IT DROPS FREE WHERE IT IS PRESSED (Movie, 24
    // Oct: "i can't place the INDUVIDUAL items of the kitchen items manually
    // yet - like STOVE / CABINET / or FRIDGE etc. i'l like to be able to
    // place all those so i can arrange the kitchens"): centred on the press,
    // its back to the top of the sheet, standing on a line of its own as a
    // fixture kept when its wall went does. Dragged against a wall and let
    // go, it goes onto that wall (freeFixtureLand).
    // A SHELF OR ROD'S SECOND PRESS: the wall both presses run along.
    const runBoth = kind.run && fixtureRunStart?.pt && window.DraftFixtureGeometry?.isBuiltIn?.(kind.id)
      ? builtInRunPlacement(fixtureRunStart.pt, at, (Number(kind.depthFt) || 0) + 0.5) : null;
    if (runBoth) {
      fixtureRunStart = runBoth.start;
      return fixtureRunPress(kind, runBoth.placement);
    }
    // BY A WASHER OR DRYER, beside it on its wall (laundryPairAt).
    const pair = laundryPairAt({ kind: kind.id, width: Number(kind.widthFt) || 0 }, at);
    if (pair) return laundryPress(kind, pair);
    if (!placement) return freeFixturePress(kind, at);
    if (kind.run) return fixtureRunPress(kind, placement, at);
    // CLAMPED, NOT REFUSED, when the press lands near a corner. Null means the
    // wall cannot carry the width at all, which is a different answer and gets
    // a different sentence.
    //
    // THE FULL OPENING BEARING RESERVE, because that is what the old page does
    // -- _clampOpeningToWall (:15085) hands geometry-2d.js `walls` and
    // `thicknessFt` for a fixture exactly as it does for a window, so a
    // single-click cabinet is held off a corner by whatever carries that end
    // plus the header bearing. `thicknessFt` is NOT optional: the shared
    // function throws without it rather than quietly reserving the free-post
    // figure at every end.
    //
    // WHETHER A CABINET SHOULD RESERVE HEADER BEARING AT ALL is a fair
    // question and it is NOT settled here -- a base cabinet really does run
    // into the corner, and a window's header really does need wood to sit on.
    // This is a PORT, so it matches. Two things worth knowing before anyone
    // changes it: the old page is already inconsistent about it, because a
    // cabinet RUN (below) never goes through this clamp and so may reach the
    // corner; and changing it is a product decision, which is Movie's.
    if (kind.id === 'cornerbase') return cornerPress(kind, placement);
    if (kind.id === 'tub') {
      const tub = tubPress(kind, placement);
      if (tub) return tub;
    }
    const G = window.DraftGeometry2D;
    // PRESSED BY A CORNER, IT GOES INTO IT, its half inch off the crossing
    // wall (Movie, 23 Oct: "the corner at the extra 1/2" point will be the
    // important point i need to attached to the corner of wall") -- not held
    // off by the header bearing a window takes. Not a toilet.
    const FGs = window.DraftFixtureGeometry;
    const intoCorner = FGs?.wallGapOf?.({ kind: kind.id })
      ? FGs.snapToWallGap(drawing.walls || [], placement.wall, placement.along, kind.widthFt) : null;
    const clamped = intoCorner != null ? { offset: intoCorner } : G.clampOpeningToWall(placement.wall, placement.along, kind.widthFt, {
      walls: fixtureWallsHere(),
      thicknessFt: openingThicknessFt(),
    });
    if (!clamped) {
      sayOnStrip(`That wall is too short for the ${kind.label.toLowerCase()}.`);
      return null;
    }
    // A KITCHEN PIECE PRESSED BESIDE ANOTHER lands flush against it, so the
    // joint melds (render-2d snapCounterOffset; Movie, 9 Oct) -- or against
    // the end of a CORNER's leg on the other wall.
    const offset = snapToCornerLeg(placement, window.DraftRender2D.snapCounterOffset(fixtures(), {
      kind: kind.id, wallId: placement.wall.id, side: placement.side,
      offset: clamped.offset, width: kind.widthFt,
    }), kind);
    const covered = openingsUnderFireplace({ kind: kind.id, wallId: placement.wall.id, offset, width: kind.widthFt });
    if (covered.length) {
      sayOnStrip(`The ${kind.label} would cover the ${openingWords(covered[0])} on that wall -- press it clear of the opening.`);
      return null;
    }
    const placed = addFixture(kind, placement.wall, {
      offset, width: kind.widthFt, side: placement.side,
    });
    offerAttach(placed);
    return placed;
  };

  // ── A DW PRESSED ONTO AN ISLAND (jb, 2 Dec 2026) ──────────────────────
  //
  // "having a hard time placing a dishwasher. can we make it so a user can
  // place it into a 2' wide area on the island (2ft default)". Pressed
  // anywhere on an island's counter, the DW used to drop loose on top of
  // it, back to the top of the sheet, over the sink. Now it goes INTO the
  // island: on the island's own line, the same distance off it, so the
  // island holds it (fixture-geometry islandHolding) -- its door on the
  // island's door side, under the island's counter, riding every move of
  // the island. Where it lands, and the sink sliding over to make room
  // ("good idea to slide the sink"), is fixture-geometry islandBayFor;
  // no room even then is a note, never a wider island ("don't increase the
  // width, if it doesn't fit give them a note"). One UNDO takes it all.
  const islandUnder = at => {
    const FG = window.DraftFixtureGeometry;
    const inside = (p, ring) => {
      let hit = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
        const a = ring[i], b = ring[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) hit = !hit;
      }
      return hit;
    };
    return fixtures().find(f => {
      if (f.kind !== 'island') return false;
      const ring = FG.islandCounterRing(f, FG.fixtureGeometry(drawing.walls || [], f));
      return !!ring && inside(at, ring);
    }) || null;
  };
  const islandDishPress = (kind, island, at) => {
    const FG = window.DraftFixtureGeometry;
    const geo = FG.fixtureGeometry(drawing.walls || [], island);
    if (!geo) return null;
    const width = Number(kind.widthFt) || 2;
    // THE PRESS ALONG THE ISLAND'S LINE, in the record's offset terms.
    const f = geo.frame;
    const pressAlong = (at.x - f.at(0, 0).x) * f.ux + (at.z - f.at(0, 0).z) * f.uz;
    const target = Number(island.offset) + (pressAlong - geo.along);
    const bay = FG.islandBayFor(fixtures(), island, target, width);
    if (!bay) {
      sayOnStrip(`No room for a ${sizeText(width)} DW in this island${FG.islandSinkOf(island) ? ', even with the sink slid over' : ''}`
        + ' -- make the island longer in OBJ / PROP, or take a piece out of it.');
      return null;
    }
    const record = {
      id: newDrawingItemId('fixture'),
      wallId: island.wallId,
      ...(island.wallId == null && island.host ? { host: hostCopy(island.host) } : {}),
      levelId: island.levelId,
      view: island.view || 'plan',
      kind: kind.id,
      layer: FIXTURE_LAYER,
      offset: bay.offset,
      width,
      depth: kind.depthFt,
      side: island.side === -1 ? -1 : 1,
      ...(Number(island.standoff) ? { standoff: Number(island.standoff) } : {}),
    };
    if (!Array.isArray(drawing.fixtures)) drawing.fixtures = [];
    const mark = undoStack.length;
    if (bay.sinkShift != null) {
      const before = { ...island };
      island.sinkShift = bay.sinkShift;
      undoStack.push({ kind: 'props', edits: [{ item: island, before }] });
    }
    drawing.fixtures.push(record);
    undoStack.push({ kind: 'add-item', list: drawing.fixtures, item: record });
    if (undoStack.length - mark > 1) undoStack.push({ kind: 'batch', steps: undoStack.splice(mark) });
    sayOnStrip(`DW placed in the island${bay.sinkShift != null ? ', the sink slid over beside it' : ''}`
      + ' -- drag it to slide it along inside the island. UNDO takes it out.');
    markDirty();
    paint();
    return record;
  };

  // ── A PENINSULA PRESSED BY A WALL (jb, 8 Dec 2026) ────────────────────
  //
  // "put a 'corner' on the sink side on one end so it will 'attach' to the
  // cabinets along the wall or the edge of the stove could also be in that
  // position". Pressed within PENINSULA_REACH_FT of a wall it runs straight
  // out from that wall's face, its corner end against it, on a line of its
  // own (a free island's): its 4" corner deck turned to the end of the
  // cabinet run (or stove) on that wall nearest the press, within
  // PENINSULA_RUN_REACH_FT, the deck's face flush on that end -- or, with
  // none near, centred on the press, its deck toward the wall's end. Away
  // from every wall it drops free, centred on the press. The record is an
  // ISLAND's with `peninsula` (fixture-geometry peninsulaOf): no overhang
  // at the corner end, a double sink. One UNDO takes it out.
  const PENINSULA_REACH_FT = 3, PENINSULA_RUN_REACH_FT = 4;
  const PENINSULA_RUN_KINDS = ['cabinet', 'sinkbase', 'drawerbase', 'doorbase', 'cornerbase', 'dish', 'stove', 'sink', 'fridge', 'fridge30', 'tallcab'];
  const peninsulaPress = (kind, at) => {
    const FG = window.DraftFixtureGeometry;
    const width = Number(kind.widthFt) || 8;
    const id = newDrawingItemId('fixture');
    const placement = fixturePlacement(at, PENINSULA_REACH_FT);
    const dot = (a, b) => a.x * b.x + a.z * b.z;
    // u: out from the wall into the room; g: from the cabinet to its deck.
    let u = { x: 0, z: 1 }, g = { x: 1, z: 0 }, base = { x: at.x, z: at.z - width / 2 }, runEnd = null;
    let levelId = onActiveLevel().levelId;
    let words = 'placed free -- drag it to a wall';
    if (placement) {
      const { wall, frame, along, side } = placement;
      const faceOff = side === -1 ? frame.startOff : frame.endOff;
      const p = frame.at(along, faceOff);
      base = { x: p.x, z: p.z };
      u = { x: frame.nx * side, z: frame.nz * side };
      levelId = wall.levelId;
      // THE NEAREST END of a run standing on that face of that wall.
      let best = null;
      fixtures().forEach(o => {
        if (String(o.wallId) !== String(wall.id) || (o.side === -1 ? -1 : 1) !== side
          || Number(o.standoff) > 0 || !PENINSULA_RUN_KINDS.includes(o.kind)) return;
        const geo = FG.fixtureGeometry(drawing.walls || [], o);
        if (!geo || geo.piece) return;
        [[geo.alongEnd, 1], [geo.alongStart, -1]].forEach(([end, out]) => {
          const d = (along - end) * out;
          if (d < -0.25 || d > PENINSULA_RUN_REACH_FT) return;
          if (!best || Math.abs(d) < Math.abs(best.d)) best = { d, end, out };
        });
      });
      if (best) {
        const e = frame.at(best.end, faceOff);
        runEnd = { x: e.x, z: e.z };
        // The deck faces back at the run: against the end's outward way.
        g = { x: -frame.ux * best.out, z: -frame.uz * best.out };
        words = 'placed against the cabinets there';
      } else {
        const toEnd = along <= frame.len / 2 ? -1 : 1;
        g = { x: frame.ux * toEnd, z: frame.uz * toEnd };
        words = 'placed out from the wall';
      }
    }
    // ITS LINE runs along u, with room to spare each way for a WIDTH typed
    // longer (a piece is held inside its line); the cabinet's corner end
    // (its low end, peninsula -1) on the base.
    const SPARE = 20;
    const host = { id: `free:${id}`, start: { x: base.x - u.x * SPARE, y: 0, z: base.z - u.z * SPARE },
      end: { x: base.x + u.x * (width + SPARE), y: 0, z: base.z + u.z * (width + SPARE) },
      wallType: 'stud_2x4', refLine: 'center', levelId, view: 'plan' };
    // Its door side (back) faces g: back is -side along the line's normal.
    const n = { x: -u.z, z: u.x };
    const side = dot(n, g) > 0 ? -1 : 1;
    const record = { id, wallId: null, host, levelId, view: 'plan', kind: 'island', layer: FIXTURE_LAYER,
      offset: SPARE + width / 2, width, depth: kind.depthFt, side, ...newIslandKeys('island'), sink: 'double', peninsula: -1 };
    let geo = FG.fixtureGeometry(drawing.walls || [], record);
    if (!geo || !geo.peninsula) return null;
    // NO OVERHANG AT THE CORNER END: it stands against the wall.
    const cornerIsLeft = FG.islandLeftIsLow(geo);
    record.overhang = { ...record.overhang, [cornerIsLeft ? 'left' : 'right']: 0 };
    // ACROSS: the deck's face on the run's end, or the cabinet centred on
    // the press.
    const deckFace = geo.frame.at(geo.peninsula.innerAlong, geo.peninsula.deckOff);
    const target = runEnd || (placement ? at : null);
    const shift = target ? dot({ x: target.x - (runEnd ? deckFace.x : geo.center.x), z: target.z - (runEnd ? deckFace.z : geo.center.z) }, g) : 0;
    const move = { x: g.x * shift, z: g.z * shift };
    if (!placement) {
      const c = geo.center;
      move.x = at.x - c.x; move.z = at.z - c.z;
    }
    host.start = { x: host.start.x + move.x, y: 0, z: host.start.z + move.z };
    host.end = { x: host.end.x + move.x, y: 0, z: host.end.z + move.z };
    if (!Array.isArray(drawing.fixtures)) drawing.fixtures = [];
    drawing.fixtures.push(record);
    undoStack.push({ kind: 'add-item', list: drawing.fixtures, item: record });
    sayOnStrip(`PENINSULA ${words} -- CORNER END, the sink and its overhang are in OBJ / PROP; pick it and drag the sink to slide it.`);
    markDirty();
    paint();
    return record;
  };

  // ── A COUNTER PIECE PRESSED BESIDE A LOOSE ONE (jb, 2 Dec 2026) ───────
  //
  // "if they place it where there is no island it will get a countertop
  // that blends to the adjacent cabinets". On a wall a piece pressed beside
  // another already lands flush and the counter runs over both
  // (snapCounterOffset). Away from every wall a press beside a loose
  // cabinet run -- in line with it, within FREE_RUN_REACH_FT of an end --
  // now joins that run the same way: on its line, flush against the end
  // nearer the press, so the counter melds. Null: nothing loose to join.
  const FREE_RUN_REACH_FT = 2.5;
  const COUNTER_RUN_KINDS = ['cabinet', 'sinkbase', 'drawerbase', 'doorbase', 'cornerbase', 'dish', 'stove'];
  const freeRunJoin = (kind, at) => {
    const FG = window.DraftFixtureGeometry;
    if (!COUNTER_RUN_KINDS.includes(kind.id)) return null;
    const width = Number(kind.widthFt) || 1;
    const half = width / 2;
    let best = null;
    fixtures().forEach(o => {
      if (o.wallId != null || !o.host || !COUNTER_RUN_KINDS.includes(o.kind) || FG.islandHolding(fixtures(), o)) return;
      const geo = FG.fixtureGeometry(drawing.walls || [], o);
      if (!geo || !geo.frame || geo.piece) return;
      const f = geo.frame, o0 = f.at(0, 0);
      const along = (at.x - o0.x) * f.ux + (at.z - o0.z) * f.uz;
      const across = (at.x - o0.x) * f.nx + (at.z - o0.z) * f.nz;
      const c0 = Math.min(geo.backOff, geo.frontOff) - 0.25, c1 = Math.max(geo.backOff, geo.frontOff) + 0.25;
      if (across < c0 || across > c1) return;
      const past = along > geo.alongEnd ? along - geo.alongEnd : along < geo.alongStart ? geo.alongStart - along : -1;
      if (past < 0 || past > FREE_RUN_REACH_FT) return;
      const offset = Number(o.offset) + (along > geo.alongEnd ? 1 : -1) * (FG.alongWidth(o) / 2 + half);
      const mates = FG.runMates(fixtures(), o).concat([o]);
      if (mates.some(m => Math.min(offset + half, Number(m.offset) + FG.alongWidth(m) / 2)
        - Math.max(offset - half, Number(m.offset) - FG.alongWidth(m) / 2) > 1e-6)) return;
      if (!best || past < best.past) best = { past, o, offset };
    });
    if (!best) return null;
    const o = best.o;
    const record = { id: newDrawingItemId('fixture'), wallId: null, host: hostCopy(o.host), levelId: o.levelId, view: 'plan',
      kind: kind.id, layer: FIXTURE_LAYER, offset: best.offset, width, depth: kind.depthFt, side: o.side === -1 ? -1 : 1,
      ...(Number(o.standoff) ? { standoff: Number(o.standoff) } : {}) };
    if (!Array.isArray(drawing.fixtures)) drawing.fixtures = [];
    drawing.fixtures.push(record);
    undoStack.push({ kind: 'add-item', list: drawing.fixtures, item: record });
    sayOnStrip(`${kind.label} placed flush beside the ${fixtureLabel(o)} -- one counter over both.`);
    markDirty();
    paint();
    return record;
  };
  const freeFixturePress = (kind, at) => {
    const FG = window.DraftFixtureGeometry;
    const joined = freeRunJoin(kind, at);
    if (joined) return joined;
    const active = onActiveLevel();
    const width = Number(kind.widthFt) || 1;
    const id = newDrawingItemId('fixture');
    // A FIXTURE IS A FLOOR PLAN PIECE, whichever layer view it was pressed
    // on (drawing-format.js reads every one back as 'plan').
    const host = { id: `free:${id}`, start: { x: at.x - width, y: 0, z: at.z }, end: { x: at.x + width, y: 0, z: at.z },
      wallType: 'stud_2x4', refLine: 'center', levelId: active.levelId, view: 'plan' };
    const record = { id, wallId: null, host, levelId: active.levelId, view: 'plan',
      kind: kind.id, layer: FIXTURE_LAYER, offset: width, width, depth: kind.depthFt, side: 1, ...newIslandKeys(kind.id), ...newBuiltInKeys(kind.id) };
    // CENTRED ON THE PRESS: its line moved by however far the piece's middle
    // stands off it.
    const geo = FG.fixtureGeometry(drawing.walls || [], record);
    if (geo?.center) {
      const dx = at.x - geo.center.x, dz = at.z - geo.center.z;
      host.start = { x: host.start.x + dx, y: 0, z: host.start.z + dz };
      host.end = { x: host.end.x + dx, y: 0, z: host.end.z + dz };
    }
    if (!Array.isArray(drawing.fixtures)) drawing.fixtures = [];
    drawing.fixtures.push(record);
    undoStack.push({ kind: 'add-item', list: drawing.fixtures, item: record });
    sayOnStrip(`${kind.label} placed free -- drag it against a wall to put it on that wall.`);
    markDirty();
    paint();
    return record;
  };

  // THE CORNER, PRESSED INTO A CORNER (Movie, 21 Oct): the crossing wall's
  // face nearest the press, within 4 ft, is the corner, and the piece sits
  // tight in it -- no header bearing held off this end, it is a cabinet in
  // the corner. Its `corner` says which of its ends stands there.
  const CORNER_REACH_FT = 4;
  // A TUB PRESSED BY A CORNER fills that end of the alcove the way a WC
  // preset's tub does: the crossing wall nearest the press, within
  // CORNER_REACH_FT, is its faucet-end wall, and it stands its half inch off
  // it (fixture-geometry's tubGeometry). Nothing near: the plain click.
  const tubPress = (kind, placement) => {
    const FG = window.DraftFixtureGeometry;
    const { wall, frame, along } = placement;
    const best = tubEndWallNear(wall, frame, along);
    if (!best) return null;
    const record = { offset: 0, width: kind.widthFt, side: placement.side, endWallId: best.other.id, dir: best.dir };
    if (!FG.tubGeometry(fixtureWallsHere(), { ...record, kind: 'tub', depth: kind.depthFt }, wall, frame)) return null;
    return addFixture(kind, wall, record);
  };
  // THE CROSSING WALL'S FACE NEAREST `along` on this wall, feet along it,
  // or null with none within CORNER_REACH_FT.
  const cornerFaceNear = (wall, frame, along) => {
    const FG = window.DraftFixtureGeometry;
    let face = null;
    fixtureWallsHere().forEach(other => {
      if (other === wall || !other.start || !other.end) return;
      if (!FG.onSameFloor(wall, other)) return;
      const hit = FG.wallCross(wall, frame, other);
      if (!hit || hit.s < -0.05 || hit.s > 1.05) return;
      // ITS FACE NEAREST THE PRESS: the one looking into the room pressed in.
      FG.facesAlong(frame, other, hit.along).forEach(f => {
        if (f < -0.05 || f > frame.len + 0.05 || Math.abs(along - f) > CORNER_REACH_FT) return;
        if (face == null || Math.abs(along - f) < Math.abs(along - face)) face = f;
      });
    });
    return face;
  };
  // A CORNER LET GO AGAINST A WALL (jb, 4 Dec 2026: "the corner isn't
  // fitting into the corner its flipping itself"): a free piece's corner end
  // was said along its own free line, so on a wall running the other way
  // the leg landed at the wrong end, out of the room corner. It turns its
  // corner end to the nearest crossing wall's face and sits tight against
  // it, as a press into the corner puts it; with no crossing wall near, its
  // leg stays on the end of it where it was.
  const seatCornerOnWall = (fixture, legWas) => {
    const FG = window.DraftFixtureGeometry;
    const wall = fixtureWallsHere().find(w => w.id === fixture.wallId);
    const frame = wall && FG.wallFrame(wall);
    if (!frame) return;
    const half = (Number(fixture.width) || 0) / 2;
    const along = Number(fixture.offset) || 0;
    // ITS LEG STAYS AT THE END IT WAS (jb, 9 Dec 2026: pieces keep the way
    // they are turned): the corner end is never swapped to meet a wall at
    // the other end; it only slides tight to a wall its own corner end meets.
    if (legWas) {
      const t = (legWas.x - wall.start.x) * frame.ux + (legWas.z - wall.start.z) * frame.uz;
      fixture.corner = t >= along ? 1 : -1;
    }
    const face = cornerFaceNear(wall, frame, along);
    if (face != null) {
      const turn = face > along ? 1 : -1;
      const offset = face - turn * half;
      if ((!legWas || turn === fixture.corner) && offset - half >= -0.01 && offset + half <= frame.len + 0.01) {
        fixture.corner = turn;
        fixture.offset = offset;
      }
    }
  };
  const cornerPress = (kind, placement) => {
    const { wall, frame, along } = placement;
    const face = cornerFaceNear(wall, frame, along);
    if (face == null) {
      sayOnStrip('Press the CORNER near where two walls meet -- it sits tight in the corner.');
      return null;
    }
    const corner = along < face ? 1 : -1;
    const offset = face - corner * kind.widthFt / 2;
    if (offset - kind.widthFt / 2 < -0.01 || offset + kind.widthFt / 2 > frame.len + 0.01) {
      sayOnStrip('That wall is too short for the corner.');
      return null;
    }
    return addFixture(kind, wall, { offset, width: kind.widthFt, side: placement.side, corner });
  };
  // A PIECE PRESSED BY A CORNER'S LEG ON THE OTHER WALL lands against its end,
  // so the counter turns the corner whole: the leg's end edge, 28" out, is
  // where the next drawers or doors start. Within 6", as a joint snaps.
  const snapToCornerLeg = (placement, offset, kind) => {
    const FG = window.DraftFixtureGeometry;
    const half = kind.widthFt / 2;
    let best = offset, gap = 0.5;
    fixtures().forEach(fx => {
      if (fx.kind !== 'cornerbase' || String(fx.wallId) === String(placement.wall.id)) return;
      const geo = FG.fixtureGeometry(drawing.walls, fx);
      if (!geo || geo.cornerAlong == null) return;
      const m = geo.frame.at((geo.cornerAlong + geo.legAlong) / 2, geo.legOff);
      const { frame, wall } = placement;
      const rx = m.x - wall.start.x, rz = m.z - wall.start.z;
      const t = rx * frame.ux + rz * frame.uz;
      const across = rx * frame.nx + rz * frame.nz;
      const faceOff = placement.side === -1 ? frame.startOff : frame.endOff;
      // ON THIS FACE: the leg's middle stands half its depth off it.
      if (Math.abs(placement.side * (across - faceOff) - fx.depth / 2) > 0.3) return;
      [t + half, t - half].forEach(at => {
        if (Math.abs(at - offset) < gap) { best = at; gap = Math.abs(at - offset); }
      });
    });
    return best;
  };

  // A half-finished run belongs to the tool being put down, the way drawStart
  // and beamStart do -- see setTool. Carrying it across would let a cabinet run
  // started under FIXTURE finish under a later press.
  toolListeners.push(next => {
    if (next !== 'fixture') { fixtureRunStart = null; washroomPreset = null; kitchenPreset = null; }
    syncFixturePanel();
  });

  // ── RIGHT IN THE MIDDLE (jb, 24 Dec 2026: "then i can plop a door right in
  // the middle easy"). DOOR or WINDOW up, the middle of every wall longer
  // than 2' shows; a press near it along the wall puts the opening's centre
  // on it. SNAP off or Ctrl held, the opening goes where the hand is.
  const MID_PRESS_PX = 16, MID_PRESS_FT = 0.5;
  // NOT WHERE A DOOR OR WINDOW ALREADY STANDS: the ring would sit on top of it
  // (and on the brush's TOO BIG glow), and nothing more fits there. And not
  // under a brush that is not holding an opening: its press places nothing.
  const midIsTaken = w => {
    const half = Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z) / 2;
    return (drawing.fenestrations || []).some(f => f.wallId === w.id
      && Math.abs((Number(f.offset) || 0) - half) <= (Number(f.width) || 0) / 2);
  };
  const openingMidsShow = () => activeTool === 'fenestration' && !holeHost && snapLive()
    && (!brushOn || brushLoad?.kind === 'fenestration');
  const openingMidAt = at => {
    if (!at || !openingMidsShow()) return null;
    const best = wallForOpening(at);
    const mid = best && !midIsTaken(best.wall) && midNodeOf(best.wall);
    if (!mid) return null;
    const { start, end } = best.wall;
    const off = Math.abs(best.t - 0.5) * Math.hypot(end.x - start.x, end.z - start.z);
    return off <= Math.min(MID_PRESS_PX / view.scale, MID_PRESS_FT) ? { wall: best.wall, pt: mid } : null;
  };
  const paintOpeningMids = () => {
    if (!openingMidsShow()) { canvas.removeAttribute('data-opening-mid'); return; }
    ctx.save();
    ctx.strokeStyle = skin['draw-selected'] || '#2f6fd6';
    ctx.lineWidth = 1.5;
    walls().filter(w => !midIsTaken(w)).map(midNodeOf).filter(Boolean).forEach(m => {
      const p = toS(m);
      ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.restore();
    const lit = openingMidAt(cursorWorld);
    if (lit) { paintDonut(lit.pt, 'orange'); canvas.setAttribute('data-opening-mid', String(lit.wall.id)); }
    else canvas.removeAttribute('data-opening-mid');
  };
  const placeOpening = at => {
    const G = window.DraftGeometry2D;
    const best = wallForOpening(at);
    if (!best) {
      sayOnStrip('Press a wall to put an opening in it.');
      return null;
    }
    // ── WHAT IS BEING PLACED: THE BRUSH'S, OR THE TOOL'S ────────────────
    //
    // Movie, 20 Sep: "if you select FENSTRATION you should be able to put new
    // windows into a WALL", and "so if there is a window in the drafting
    // brush cursor area it will change it, but if a wall it will place a
    // window or door". A brush holding an opening turns a press on bare wall
    // into a placement of THAT opening -- the target decides the verb, and
    // there is no mode to pick.
    //
    // ONE BUILDER, TWO CALLERS. The brush's press comes through here rather
    // than minting its own record: this function already finds the wall,
    // clamps to it, refuses a wall too short in the app's own words, files the
    // record on the HOST'S level and view, and pushes the undo step. A second
    // builder beside it would agree today and drift the first time either
    // moved -- which is the drift dealOpenings was pulled out of raiseLoop to
    // stop, one rung ago, in this same file.
    const dusting = brushHas('fenestration') ? brushLoad.props : null;
    const type = (dusting ? dusting.type : fenestrationType) === 'window'
      ? 'window' : 'door';
    const width = dusting ? Number(dusting.width) || 0 : openingWidthFt(type);
    const wall = best.wall;
    const length = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
    // CLAMPED, NOT REFUSED, when the press lands near a corner: the opening
    // slides along until its bearing fits. clampOpeningToWall returns null
    // only when the wall cannot carry the width AT ALL, which is a different
    // answer and gets a different sentence.
    const clamped = G.clampOpeningToWall(wall, openingMidAt(at) ? length / 2 : best.t * length, width, {
      walls: walls(),
      thicknessFt: openingThicknessFt(),
    });
    if (!clamped) {
      // AND HOW BIG IT CAN GO (jb, 2 Dec 2026, a door refused on a short
      // stretch by the stair): the same sentence a resize already ends with.
      brushWarn(`TOO BIG — that wall is too short to carry a ${sizeText(width)} opening.`
        + widestSaid(wall, sizeText), { wall });
      return null;
    }
    if (fireplacesOverOpening(wall.id, clamped.offset, width).length) {
      brushWarn(`A FIREPLACE is set into that stretch of wall -- put the ${type} clear of it.`, { wall });
      return null;
    }
    const record = {
      id: newDrawingItemId('fenestration'),
      wallId: wall.id,
      levelId: wall.levelId,
      // THE HOST WALL'S VIEW, not the drafter's. An opening is cut into a
      // wall and belongs wherever that wall is drawn; filing it under the
      // layer set that happened to be open would hide it from its own wall.
      view: wall.view || 'plan',
      type,
      // drawing-format.js derives the layer from the type on load, so this
      // cannot come out wrong -- but this page has no serializer between the
      // push and the file, and a record that is only right AFTER a reload is
      // a file that is wrong until then.
      layer: type === 'door' ? 'A-DOOR' : 'A-GLAZ',
      offset: clamped.offset,
      width,
      sillHeight: dusting ? Number(dusting.sillHeight) || 0 : openingSillFt(type),
      headHeight: dusting ? Number(dusting.headHeight) || 0 : openingHeadFt(type),
      // A CASEMENT RIDES THE BRUSH, like the garage flag below it, and belongs
      // to a window alone -- drawing-format.js writes null on a door, and a
      // key that means nothing about the thing it is written on is worse than
      // no key. A brush loaded before this existed carries none, and falls to
      // whatever the tool is holding.
      casement: type !== 'window' ? null
        : ((dusting && dusting.casement) || fenestrationCasement),
      // AN OVERHEAD DOOR STAYS ONE THROUGH THE BRUSH. `garage` is what makes
      // it one, and it is written only when the brush is carrying it -- a
      // `garage: false` on every hand-placed window would be a key the old
      // page never wrote, in every file this page saves.
      ...(dusting && dusting.garage === true ? { garage: true } : {}),
      // A SLOPED TOP rides the brush too (jb, 11 Dec 2026).
      ...(type === 'window' && dusting && Number.isFinite(Number(dusting.rakeLow)) && dusting.rakeLow !== null
        ? { rakeLow: Number(dusting.rakeLow), rakeLowEnd: dusting.rakeLowEnd === 'end' ? 'end' : 'start',
          ...(dusting.rakeLock === true ? { rakeLock: true } : {}) } : {}),
      // THE DOOR'S TYPE, STYLE AND HAND, from the brush when it carries them
      // and from the DOOR list when it does not. A garage door is the
      // `garage` flag; the reader names its type and style from that.
      ...(type === 'door' ? doorRecordFields(dusting) : {}),
      // NOT THE BONE'S. auto-windows.js re-deals what it dealt; one the
      // drafter placed by hand is his from the moment it lands.
      auto: false,
    };
    if (!Array.isArray(drawing.fenestrations)) drawing.fenestrations = [];
    drawing.fenestrations.push(record);
    undoStack.push({ kind: 'add-item', list: drawing.fenestrations, item: record });
    sayOnStrip(`${type === 'door' ? 'Door' : 'Window'} placed on `
      + `${record.layer}.`);
    markDirty();
    paint();
    return record;
  };

  // THE ARMING, through the seam :3875 declared for exactly this. A house type
  // press records the type (that half already worked) and now arms the trace,
  // which is what _pressBuildType has always done in one motion.
  window.ModelBuild.onChoose(picked => { if (picked) armOutline(picked); });
  window.ModelBuild.onOutline(picked => armOutline(picked, { fromLink: true }));

  // ── HANGING A DESIGN'S OPENINGS ON THE WALLS IT JUST RAISED ──────────────
  //
  // ONE HOME, because there are now two builders. This lived inside raiseLoop,
  // which is how a premade bungalow gets its windows; the ordered detached
  // garage raises its four walls itself -- it mints its own outline, with its
  // own `detached: true` and the foundation the drafter picked off the tile --
  // and a second copy of the record shape here is how a `layer` or a `garage`
  // flag comes to be written two different ways by one page.
  //
  // THE EDGE INDEX IS LOOKED UP, NOT COUNTED. `wallsByEdge` is sparse on
  // purpose: an attached garage skips the edges it shares with the house, and
  // houseWallRuns drops degenerate ones. By position, the bungalow's man-door
  // would move onto the wall beside the one it belongs to and still LOOK like
  // a door on a garage. An opening keyed to an edge that raised no wall is
  // dropped rather than written against the wrong one.
  const dealOpenings = (openings, wallsByEdge, levelId) => {
    if (!Array.isArray(drawing.fenestrations)) drawing.fenestrations = [];
    return (openings || []).map(spec => {
      const wall = wallsByEdge[spec.edge];
      if (!wall) return null;
      const record = {
        id: newDrawingItemId('fenestration'),
        wallId: wall.id,
        levelId,
        // THE HOST WALL'S VIEW, not the drafter's -- an opening is cut into a
        // wall and belongs wherever that wall is drawn.
        view: wall.view || 'plan',
        type: spec.type,
        // drawing-format.js:230 derives this from the type on load, so it
        // cannot come out wrong -- but this page has no serializer between the
        // push and the file, and a record that is only right AFTER a reload is
        // a file that is wrong until then.
        layer: spec.type === 'door' ? 'A-DOOR' : 'A-GLAZ',
        offset: spec.offsetFt,
        width: spec.widthFt,
        sillHeight: spec.sillFt,
        headHeight: spec.headFt,
        // THE DESIGN SAYS WHICH CASEMENT, every time -- premade-plans.js puts
        // 'single' on an ordinary window rather than leaving the key off, so
        // there is nothing for this page to decide.
        casement: spec.casement,
        garage: spec.garage === true,
        // NOT THE BONE'S. auto-windows.js re-deals what it dealt; a design's
        // own openings are the design's, and a re-deal leaves them alone.
        auto: false,
      };
      drawing.fenestrations.push(record);
      return record;
    }).filter(Boolean);
  };

  // ── THE PREMADE DESIGN THE BOARD OFFERED ─────────────────────────────────
  //
  // Movie, 18 Sep: "we shouldn't put it in the drivethru window yet, i'd just
  // like to offer them premade designs in there at the beginning". So the
  // window's bone builds the building in the picture the drafter pressed --
  // the trace handover below is what a tile with no design yet still gets.
  //
  // THE DESIGN IS NOT DECIDED HERE. premade-plans.js holds the numbers and the
  // reasoning behind every one of them, with a harness on the arithmetic;
  // this reads points and commits them, exactly as the ordered garage reads
  // garage-site.js. A page that carried the dimensions itself would be the
  // second home of a rule, and the day the bungalow changes width the two
  // would disagree quietly.
  //
  // TWO BODIES, ONE PRESS. The bungalow with a garage raises a house loop and
  // an ATTACHED garage loop -- `garage: true` and `detached: false`, which is
  // what building-bodies.js reads to tell the attached one from the detached
  // one (:37). An attached garage is part of the house it hangs off, so it
  // does not spend the detached garage's slot.
  const raiseLoop = (points, levelId,
    { garage = false, openings = [], against = null, stackOn = null,
      viewId = 'plan', wallType = null, withOutline = true,
      baseHeight, topHeight, body } = {}) => {
    const BH = window.DraftBuildHouse;
    const G = window.DraftGeometry2D;
    const outline = {
      id: newDrawingItemId('outline'),
      masterId: null,
      levelId,
      garage,
      // SAID ON THE RECORD rather than left to the absence of a key.
      // building-bodies.js reads `detached === true`, so a missing key would
      // answer the same today -- and would stop answering the moment anything
      // asks the question the other way round.
      detached: garage ? false : undefined,
      points: points.map(point => ({ x: point.x, y: 0, z: point.z })),
      overriddenSrcIds: [],
    };
    if (outline.detached === undefined) delete outline.detached;
    // ONE OUTLINE PER BODY, NOT ONE PER RING. The foundation walls under a
    // house are the same loop raised again in concrete, and an outline for
    // them would be a second footprint for one building -- which BUILD HOUSE
    // reads as "this level already has a house" and every count of outlines
    // reads as two buildings.
    if (withOutline) drawing.outlines.push(outline);
    const refLine = BH.outlineInteriorRef(points);
    // ── THE WALLS THIS BODY ACTUALLY OWNS ────────────────────────────────
    //
    // AN ATTACHED GARAGE DOES NOT RAISE THE WALLS IT SHARES WITH THE HOUSE.
    // Movie, 18 Sep, with the wall marked in green on a screenshot: "the
    // garage has an extra wall that is not needed. the garage walls should
    // link into the house (look at how the DC version did it)". The DC
    // version is one line of _buildGarageWalls -- skip an edge that lies on
    // the house outline -- and that test is now geometry-2d.js's edgeOnLoop,
    // read from there by both pages rather than written twice.
    //
    // TWO EDGES GO ON THIS BUNGALOW, not the one that was visible. The 20 ft
    // along the house's front wall is the one in the screenshot; the 1 ft TIE
    // down the house's right wall is the same mistake a foot long, and it is
    // the one nobody would have reported. Both are a second wall standing in
    // the same place as a house wall: doubled linework on the plan, a doubled
    // stud count off it, and two walls to drag when the house moves.
    //
    // THE FOOTPRINT KEEPS ALL SIX CORNERS. Only the WALLS are skipped -- the
    // outline above is the garage's shape, and the slab, the roof and the
    // grade beam are all cut from it. Trimming the loop to the walls raised
    // would leave the garage open along the house.
    const sharedWith = against ? G.loopSegments(against) : null;
    // THE LEVEL AND VIEW THIS BODY IS FOR, handed to every wall rather than
    // left to the active one. See commitWall's own note: this function took a
    // levelId, put it on the outline, and let the walls file themselves
    // wherever the drafter happened to be standing.
    const on = { levelId, view: viewId, wallType, baseHeight, topHeight, body };
    // BY EDGE NUMBER, not by position. The openings below are keyed to the
    // plan's edges, and both the skip above and houseWallRuns' own degenerate
    // skip take runs OUT of the list -- so a wall's place in an array stopped
    // meaning its edge the moment either could fire.
    // ── STACKED ON THE WALL BELOW ────────────────────────────────────────
    //
    // Movie, 9 Oct, on the MOD BILEVEL's roof plan: "2nd floor walls should
    // line up with main floor walls in that area". Where an edge of this loop
    // runs along a wall line of a loop below (`stackOn`) and that loop lies
    // on the OTHER side, the wall takes the lower wall's side of the line, so
    // its body stands on the wall under it instead of a thickness beside it.
    const lowerLoops = (stackOn || []).filter(l => Array.isArray(l) && l.length >= 3);
    const insideLoop = (loop, p) => {
      let hit = false;
      for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
        const a = loop[i], b = loop[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) hit = !hit;
      }
      return hit;
    };
    const refFor = run => {
      if (!lowerLoops.length) return refLine;
      const dx = run.end.x - run.start.x, dz = run.end.z - run.start.z;
      const len = Math.hypot(dx, dz);
      if (!(len > 1e-6)) return refLine;
      const mid = { x: (run.start.x + run.end.x) / 2, z: (run.start.z + run.end.z) / 2 };
      const onLine = lowerLoops.some(loop => loop.some((a, i) =>
        G.pointToSegment(mid, { start: a, end: loop[(i + 1) % loop.length] }).d < 0.01));
      if (!onLine) return refLine;
      // 'left' puts the body on the (-dz, dx) side of start -> end.
      const outward = refLine === 'left' ? -1 : 1;
      const probe = { x: mid.x - outward * 0.25 * dz / len, z: mid.z + outward * 0.25 * dx / len };
      return lowerLoops.some(loop => insideLoop(loop, probe))
        ? (refLine === 'left' ? 'right' : 'left') : refLine;
    };
    const wallsByEdge = [];
    BH.houseWallRuns(points).forEach(run => {
      if (sharedWith && G.edgeOnLoop(run.start, run.end, sharedWith)) return;
      wallsByEdge[run.edge] = commitWall(run.start, run.end,
        { refLine: refFor(run), ...on });
    });
    const walls = wallsByEdge.filter(Boolean);

    // ── AND THE WINDOWS AND DOORS THE DESIGN CALLS FOR ─────────────────────
    //
    // Movie, 18 Sep: "i'd like the windows to be in set positions for each
    // house in the drivethru menu, but for the 'AUTOHOUSE' when they draw the
    // outline and create the house that one could have the fenestrations auto
    // generated". So these come from the PLAN, fixed, and auto-windows.js is
    // the other thing entirely -- the records carry `auto: false` so a re-deal
    // leaves the design's own openings alone.
    //
    // AND THE DEALING ITSELF IS SHARED, because the ordered detached garage
    // hangs its own two doors and a window the same way -- see dealOpenings,
    // which is also where the reasoning about `wallsByEdge` being a LOOKUP
    // rather than a position now lives. Passed here as a sparse array on
    // purpose: the shared edges above raised no wall, and an opening keyed to
    // one of those is dropped rather than written against its neighbour.
    const made = dealOpenings(openings, wallsByEdge, levelId);
    return { outline: withOutline ? outline : null, walls, openings: made };
  };

  // ── THE WHOLE BUILDING, NOT ONE STOREY OF IT ─────────────────────────────
  //
  // Movie, 18 Sep, looking at a bungalow he had just ordered: "the current
  // houses are missing foundation and roof you only did the main level so far
  // it looks like". Exactly so. buildPremadePlan raised ONE ring of exterior
  // stud walls and its windows and called that a house.
  //
  // MODEL.dc.html:14632 `_buildHouse` IS THE REFERENCE, and Movie's ruling on
  // it is "it worked decent in that version not perfect but real nice". From
  // one bone press it raises walls and a floor on every floor level, then
  // FOUNDATION's concrete walls, its slab and its strip footings, then the
  // roof. That order is kept below, and each piece reads its numbers from the
  // same modules the old page reads them from.
  //
  // AND IT IS WHY THE ELEVATIONS WERE BLANK, which is the same fact from the
  // other end. drawElevationView looks each wall's level up in the floor stack
  // and returns false when it collects no faces; a house with no foundation,
  // no floor and no roof, whose one ring of walls was filed on FOUNDATION
  // because that is where the drafter was standing, has nothing to stand up.
  // The page then printed "the cut line crosses no walls" four times.
  // ROOF_LEVEL_ID is already declared above for the seating chart, and the
  // roof below lands on that same 7 -- MODEL.dc.html's own number, which
  // _buildHouseRoof uses both to find the roof footprint and to refuse
  // building a second house roof (`roof.levelId === 7`).
  const FOUNDATION_LEVEL_ID = 1;

