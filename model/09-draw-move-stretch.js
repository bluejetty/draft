// MODEL.html's page script, part 9 of 22: the draw gesture, ROTATE / FLIP, RESCALE, WALL OFF, the selection move, STRETCH, BREAK ROOF, TOY's grain.
//
// Stage 2 of the split (Movie, 24 Oct: "how can we reduce the MODEL.html
// size in a nice organized way"): the one script the page carried, cut
// at its own section headings and moved here verbatim, in order. The
// parts load one after another as classic scripts and share one scope,
// as they did inside the page; the indent is the page's, kept so every
// line reads as it did there.

  // ── the draw gesture ──────────────────────────────────────────────────────
  // TWO PRESSES, one wall. The first sets a start and the second commits, so
  // the gesture works with a finger, a pen or a mouse without a drag — the old
  // page's wall tool is press-press too (its chain committer is the same shape
  // repeated).
  //
  // ARMED IS A MODE, and it is visible: the WALL key in the tool column
  // carries the accent while the next tap will draw. A mode nobody can see is
  // how a drafter loses a pan and gets a wall.
  //
  // DRAW WALL, THE BUTTON, IS GONE (§7). It was the chrome bar's own arming
  // control and the tool column's WALL key was the second one; two buttons
  // for one register is the drift this pass exists to end, and the key is the
  // survivor because the other sixteen tools are already only there.
  const deleteButton = document.getElementById('delete');
  const undoButton = document.getElementById('model-undo');
  // THE STOREY ARROWS, which this page unhides because this page has levels.
  // shell-bars.js ships them hidden, and NAMELESS: four pages step the trio
  // now and they step four different lists -- sheets on Construction Layout,
  // house types on PROJECT, sections on SPECS -- so the words belong to
  // whichever page mounted them. These are MODEL's.
  const levelUpButton = document.getElementById('trio-up');
  const levelDownButton = document.getElementById('trio-down');
  if (levelUpButton) levelUpButton.title = 'Go up to the next level';
  if (levelDownButton) levelDownButton.title = 'Go down to the next level';
  const copyButton = document.getElementById('copy');
  const pasteButton = document.getElementById('paste');
  const pasteLevelButton = document.getElementById('paste-level');

  // WHAT IS HELD. Not the selection, and not a reference to it: raw snapshots
  // taken at COPY, so an edit or a delete between the copy and the paste
  // cannot reach back into what the drafter took.
  let held = [];

  // WHAT COUNTS AS A MODAL. Each of these covers the whole viewport at
  // z-index 7 and asks a question that has to be answered first; the foot
  // strip sits at 6, under all of them. The drive-thru sign is not built and
  // will be the fifth entry in this list rather than a new mechanism.
  const MODAL_IDS = ['build-choice', 'file-guard', 'save-as', 'garage-lesson', 'corner-join', 'garage-align',
    'trace-ask', 'trace-insert', 'footprint-ask', 'stair-fit', 'electric-ask'];
  const modalUp = () => MODAL_IDS.some(id => {
    const node = document.getElementById(id);
    return !!node && !node.hidden;
  });

  // ── ROTATE ──────────────────────────────────────────────────────────────
  //
  // Movie, 18 Oct: "i just realized i also need a ROTATE command (for items
  // that are selected like the stiarcase which i'd like to rotate 90)" -- and
  // for a placed WC or kitchen, and the PHOTO: "in the photo popup area can
  // we also add 'ROTATE'". Down in the foot with DELETE and COPY, and while
  // it is up its own small row stands OVER them ("i like how those little
  // commands cover the other ones when they are active").
  //
  // WHAT TURNS: every point the selection owns, ONCE, about the middle of
  // them all -- a wall's two ends, a floor's or a roof's ring (and the wall
  // line the roof hangs from), a stair's start and end, a tag or a note.
  // Doors, windows and fixtures ride their walls by an offset, so they turn
  // with them and are never touched here.
  //
  // A CORNER SHARED WITH SOMETHING LEFT BEHIND IS LET GO first: a WC joined
  // to the house wall would otherwise drag the house wall round with it. The
  // WC's wall gets its own copy of that corner, and UNDO hands the shared one
  // back along with every number.
  //
  // CLOCKWISE ON THE SCREEN: x runs right and z runs down the sheet, so a
  // positive angle in the (x, z) turn below is clockwise as the drafter sees
  // it. A PHOTO has no free angle -- it is drawn a quarter turn at a time --
  // so its turn is rounded to quarters.
  var rotateState = { open: false };
  const rotateButton = document.getElementById('model-rotate');
  const rotateBar = document.getElementById('rotate-bar');
  const rotatePointsOf = ({ type, item }) => {
    if (!item) return [];
    // A FREE FIXTURE TURNS ON ITS OWN LINE (Movie, 25 Oct: "i tried to rotate
    // it ... didn't work"): standing on no wall, it has nothing to turn with.
    if (type === 'fixture' && item.wallId == null && item.host?.start && item.host?.end) return [item.host.start, item.host.end];
    if (type === 'fixture' || type === 'fenestration') return [];
    // A DECK STAIR rides its deck's edge (model/26): dragged along it, never
    // turned or carried by a move of its own.
    if (type === 'deckstair') return [];
    // A WINDOW WELL rides its foundation wall (model/28) the same way.
    if (type === 'windowwell') return [];
    // A SIGN hangs on its wall (model/36) the same way.
    if (type === 'sign') return [];
    // A ROOF VENT is its centre (model/34): MOVE, the arrows and ROTATE carry it.
    if (type === 'roofvent') return item.point ? [item.point] : [];
    // AN ELEVATOR is its middle (model/37): MOVE, the arrows and ROTATE carry it.
    if (type === 'elevator') return item.at ? [item.at] : [];
    // AN ELECTRIC ITEM rides its wall (model/33); one on the ceiling is its
    // spot, and goes with the set and the arrows.
    if (type === 'electric') return item.wallId == null && item.at ? [item.at] : [];
    if (type === 'roomtag') return [item.at, ...(roomShapeOf(item) || [])].filter(Boolean);
    if (type === 'note') return [item.anchor, item.text].filter(Boolean);
    if (type === 'column') return item.point ? [item.point] : [];
    if (Array.isArray(item.points)) {
      return [...item.points, ...(type === 'roof' && Array.isArray(item.footprint) ? item.footprint : [])];
    }
    return [item.start, item.end].filter(Boolean);
  };
  // Asked from paint(), which can run before the trace code below has set
  // `traceMoving` up -- so a picture is in hand only once that exists.
  const photoInHand = () => {
    try { return traceMoving?.underlay && !traceMoving.hologram ? traceMoving.underlay : null; } catch { return null; }
  };
  // THE PHOTO PICKED ON THE SHEET (Movie, 23 Oct), when it is the whole of
  // the selection: ROTATE turns it, MOVE takes it in hand, RESCALE sizes it.
  const selectedPhoto = () => (selection.length === 1 && selection[0].type === 'underlay' ? selection[0].item : null);
  const turnPhoto = (underlay, quarters) => {
    const q = ((Math.round(quarters) % 4) + 4) % 4;
    if (!q) return false;
    const before = { ...underlay };
    underlay.turn = (((Number(underlay.turn) || 0) + q) % 4 + 4) % 4;
    if (!underlay.turn) delete underlay.turn;
    if (q % 2) { const w = underlay.widthFt; underlay.widthFt = underlay.heightFt; underlay.heightFt = w; }
    undoStack.push({ kind: 'props', edits: [{ item: underlay, before }] });
    markDirty();
    paint();
    return true;
  };
  // ── THE SET A TURN OR A FLIP WORKS ON ──────────────────────────────────
  //
  // A FIXED ASSEMBLY TURNS WHOLE (Movie: "the full WC to move and rotate
  // ... as one unit"): one wall of a WC picked is the WC picked, the same
  // as a drag of it takes the lot. CORNERS SHARED WITH WALLS THAT STAY ARE
  // LET GO: the WC's wall gets its own copy of that corner, and UNDO hands
  // the shared one back. Then every point the set owns, once.
  // A STAIR TURNS WITH ITS STACK (jb, 14 Nov 2026), the flights on the
  // other floors it stands over or under -- unless `alone`: a copy just made
  // (MIRROR / ROTATE keeping the original, ARRAY) overlaps the ORIGINAL's
  // stack, which is not its own and stays.
  const turnSet = ({ alone = false } = {}) => {
    const picked = selection.slice();
    selection.forEach(entry => {
      const owner = groupOf(entry);
      if (!owner || owner.fixed !== true) return;
      itemsOfGroup(owner).forEach(w => { if (!picked.some(e => e.item === w.item)) picked.push(w); });
    });
    const entries = alone ? picked : withStairStacks(picked);
    const chosen = new Set(entries.map(entry => entry.item));
    const keep = (drawing.walls || []).filter(wall => !chosen.has(wall));
    const held = new Set(keep.flatMap(wall => [wall.start, wall.end]));
    const detached = [];
    const linked = [];
    entries.forEach(({ type, item }) => {
      if (type === 'roomtag' && roomShapeOf(item)) {
        // A ROOM SHAPE'S LINKED CORNERS LIKEWISE: the shape turns on its
        // own copies, and the wall's node stays where the wall is.
        // A CORNER WHOSE WALL TURNS WITH IT KEEPS ITS LINK (Movie, 25 Oct:
        // "the bathroom floor acting weird"): a whole WC turned or flipped
        // lost every tie between its floor and its walls, so the floor stood
        // still the next time a wall of it was moved. Kept, its offset off
        // the wall's end is turned with it (`linked`, for the caller).
        item.points.forEach((pt, index) => {
          if (!held.has(pt) && !pt.link) return;
          if (pt.link && !held.has(pt) && chosen.has(linkWall(pt))) { linked.push(pt); return; }
          detached.push({ wall: item.points, key: index, orig: pt });
          item.points[index] = { x: pt.x, z: pt.z };
        });
        return;
      }
      if (type !== 'wall') return;
      ['start', 'end'].forEach(key => {
        if (!held.has(item[key])) return;
        detached.push({ wall: item, key, orig: item[key] });
        item[key] = { ...item[key] };
      });
    });
    const points = [...new Set(entries.flatMap(rotatePointsOf))]
      .filter(pt => Number.isFinite(pt?.x) && Number.isFinite(pt?.z));
    return { entries, detached, points, linked };
  };
  // A STAIR'S FRAMING RIDES THE TURN, the points of it the set does not
  // already own.
  const turnFraming = (entries, points) => entries.filter(entry => entry.type === 'stair').flatMap(({ item }) => {
    const f = stairFramingOf(item);
    return [...f.beams.flatMap(b => [b.start, b.end]), ...f.columns.map(c => c.point)];
  }).filter(pt => !points.includes(pt));
  // A STAIR'S WELL IS CUT AGAIN WHERE IT NOW STANDS (Movie, 18 Oct: "when
  // i rotated the main floor stairs the foundation outline didn't show
  // rotated" -- "floor layout too"). Re-cut, not turned with it: a well
  // already left behind by an earlier turn comes back around its flight.
  // A NEW ring is written so the undo keeps the old one. A shared well (two
  // flights through one hole) stays, as a drag leaves it.
  // A WELL SHAPED BY HAND (handShaped) IS NOT CUT AGAIN, which would throw
  // the drafter's edits away: it goes round, or over, with its flight by
  // the same `carry` the flight's own points took.
  const recutWells = (entries, carry) => {
    const wells = [];
    entries.filter(entry => entry.type === 'stair').forEach(({ item }) => {
      const hole = stairWellOf(item).hole;
      if (hole && hole.handShaped && typeof carry === 'function') {
        wells.push({ hole, points: hole.points });
        hole.points = hole.points.map(pt => { const q = { ...pt }; carry(q); return q; });
        return;
      }
      const ring = hole && stairOpeningFootprint(item);
      if (!ring || ring.length < 3) return;
      wells.push({ hole, points: hole.points });
      hole.points = ring.map(pt => ({ x: pt.x, z: pt.z }));
    });
    return wells;
  };
  // AN ELEVATOR TURNS AND FLIPS WITH THE SET (jb, 24 Dec 2026: "the elevator
  // is resistance to FLIP, or ROTATE"): its middle went round and the shaft
  // stood as it was. `vec` is the turn or the mirror of a direction. The
  // property edits, for the caller's UNDO. A shaft stands on the quarters.
  const carryElevators = (entries, vec) => entries.filter(e => e.type === 'elevator').flatMap(({ item }) => {
    const EL = window.DraftElevators;
    const to = EL.carried(item, vec);
    if (to.turn === (Number(item.turn) || 0) && to.doorSide === EL.valueOf(item, 'doorSide')) return [];
    const before = { ...item };
    if (to.turn) item.turn = to.turn; else delete item.turn;
    if (to.doorSide === EL.DEFAULTS.doorSide) delete item.doorSide; else item.doorSide = to.doorSide;
    return [{ item, before }];
  });
  const rotateSelection = degrees => {
    const photo = photoInHand() || selectedPhoto();
    if (photo) {
      if (turnPhoto(photo, degrees / 90)) sayOnStrip(`${photo.name || 'The picture'} turned. UNDO turns it back.`);
      return;
    }
    if (!selection.length || !Number.isFinite(degrees) || Math.abs(degrees % 360) < 1e-9) return;
    const { entries, detached, points, linked } = turnSet();
    const holos = entries.filter(e => e.type === 'hologram').map(e => e.item);
    // A PIECE ON A WALL COMES OFF IT AND TURNS (jb, 9 Dec 2026: only ROTATE
    // turns a fixture): fixtureTurnLift puts it on a line of its own first.
    const lift = fixtureTurnLift(entries);
    const liftedLines = lift ? lift.items.flatMap(f => [f.host.start, f.host.end]) : [];
    liftedLines.forEach(pt => { if (!points.includes(pt)) points.push(pt); });
    if (!points.length && !holos.length) {
      detached.forEach(d => { d.wall[d.key] = d.orig; });
      sayOnStrip('Nothing in the selection can be turned on its own -- doors and windows turn with their walls.');
      return;
    }
    // ABOUT ITS MIDDLE: a free fixture's body counts, not only the line it
    // stands on, so a lone one turns in place.
    const freeOnes = entries.filter(e => e.type === 'fixture' && e.item.wallId == null && e.item.host).map(e => e.item);
    const freeLines = new Set([...freeOnes.flatMap(f => [f.host.start, f.host.end]), ...liftedLines]);
    const freeBodies = freeOnes.flatMap(f => window.DraftFixtureGeometry?.fixtureGeometry(drawing.walls || [], f)?.corners || []);
    const spread = [...points.filter(pt => !freeLines.has(pt)), ...holos.flatMap(hologramSpread), ...freeBodies];
    const xs = spread.map(pt => pt.x), zs = spread.map(pt => pt.z);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const a = degrees * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const before = points.map(vtx => ({ vtx, x: vtx.x, z: vtx.z,
      ...(vtx.offX !== undefined ? { offX: vtx.offX, offZ: vtx.offZ } : {}) }));
    const turnPoint = pt => {
      const dx = pt.x - cx, dz = pt.z - cz;
      pt.x = cx + dx * cos - dz * sin;
      pt.z = cz + dx * sin + dz * cos;
    };
    points.forEach(turnPoint);
    // A KEPT LINK'S OFFSET TURNS BY AS MUCH, its old one kept for the UNDO.
    linked.forEach(pt => {
      const was = before.find(b => b.vtx === pt);
      if (was) was.link = { ...pt.link };
      const { dx, dz } = pt.link;
      pt.link = { ...pt.link, dx: dx * cos - dz * sin, dz: dx * sin + dz * cos };
    });
    // ITS FRAMING TURNS WITH IT, about the same middle -- and is then laid
    // again below where there is a house to measure it against.
    const framing = turnFraming(entries, points);
    framing.forEach(vtx => before.push({ vtx, x: vtx.x, z: vtx.z }));
    framing.forEach(turnPoint);
    const wells = recutWells(entries, turnPoint);
    points.forEach(relinkVertex);
    // AND ITS FRAMING IS LAID AGAIN (reframeStair), not left as it turned: a
    // run turned to lie with the joists needs no side beam, and one turned
    // end for end has its open side where the wall was. One UNDO takes the
    // turn and the new framing back together.
    const turn = { kind: 'rotate', before, detached, wells };
    // A HOLOGRAM TURNS ABOUT THE SAME MIDDLE: its placed pivot goes round,
    // and it turns on it by as much.
    const holoEdits = holos.map(holo => {
      const was = { ...holo };
      const p = hologramPivotPlaced(holo);
      turnPoint(p);
      holo.x = p.x - (Number(holo.pivotX) || 0);
      holo.z = p.z - (Number(holo.pivotZ) || 0);
      holo.angleDeg = ((((Number(holo.angleDeg) || 0) + degrees) % 360) + 360) % 360;
      return { item: holo, before: was };
    });
    holoEdits.push(...carryElevators(entries, ({ dx, dz }) => ({ dx: dx * cos - dz * sin, dz: dx * sin + dz * cos })));
    const reframed = entries.filter(entry => entry.type === 'stair').map(({ item }) => reframeStair(item));
    const heldWells = holdMovedWells(before);
    const steps = [...(holoEdits.length ? [{ kind: 'props', edits: holoEdits }] : []), ...reframed.flatMap(r => r.steps),
      ...(heldWells ? [heldWells] : [])];
    foldRedim(turn);   // the auto strings re-laid round what turned (redimAfterMove)
    // THE LIFT GOES BACK LAST, after the turn is undone (a batch undoes
    // last first), so the pieces are back on their walls as they stood.
    const head = lift ? [{ kind: 'props', edits: lift.edits }] : [];
    undoStack.push(steps.length || head.length ? { kind: 'batch', steps: [...head, turn, ...steps] } : turn);
    markDirty();
    paint();
    if (lift || entries.some(e => e.type === 'elevator')) { showSelectionProps(); renderObjProp(); }
    const offQuarter = entries.some(e => e.type === 'elevator') && Math.abs(degrees / 90 - Math.round(degrees / 90)) > 1e-6;
    const shown = Math.round(((degrees % 360) + 360) % 360 * 100) / 100;
    sayOnStrip(`Turned ${shown}° clockwise about its middle.${stairFramingSaid(reframed)}`
      + `${lift ? ' Off its wall, standing free -- let it go with its back (or a side) against a wall to put it there.' : ''}`
      + `${offQuarter ? ' An ELEVATOR stands square: it took the nearest quarter turn.' : ''}`
      + ' UNDO turns it back.');
  };

  // ── FLIP (Movie, 20 Oct) ─────────────────────────────────────────────
  //
  // "i need another option down there for FLIP beside rotate and move". A
  // mirror of what is selected about its own middle -- left for right
  // (across x) or top for bottom (across z) -- with ROTATE's own rules: a
  // FIXED assembly flips whole, a corner shared with a wall that stays is
  // let go first, a stair's well is cut again and its framing laid again,
  // and one UNDO takes it all back.
  //
  // A MIRROR REVERSES THE HAND. A wall's direction still runs start to end,
  // and the end is where its mirror image is -- but the side that was its
  // left is now its right (the hologram's own MIRROR, placed(), has the same
  // three swaps). So a wall drawn by its left or right line swaps lines, a
  // fixture crosses to the other face, a door swings the other way, and a
  // stair that turned left turns right. A door's hinge is measured from the
  // wall's start, which mirrored with it, so it keeps its jamb.
  // ── A FIXTURE ON A WALL FLIPS IN PLACE (jb, 1 Dec 2026) ──────────────
  //
  // "can i make it so the FLIP works ... on the tub i mean ... other cabinets
  // too probably and fixtures etc". A piece on a wall has no points of its
  // own -- it rides the wall by an offset -- so the mirror above found
  // nothing and refused. jb's ruling, by the button pressed:
  //   ALONG ITS WALL (L/R on a wall across the sheet, U/D on one up it): it
  //     stays put and swaps its hand -- a tub's tap and drain go to the other
  //     end (taking the wall there as its tap wall when there is one), a
  //     CORNER's leg goes to the other end, and several picked on one wall
  //     swap places end for end.
  //   ACROSS ITS WALL: it goes to the wall's other face, into the next room.
  // Either way a mirror reverses the hand, so ATTACH LEFT / RIGHT, an
  // island's LEFT / RIGHT overhang and a 60/40 sink's big bowl swap names.
  // Returns the props edits for one UNDO, and how many went each way. An
  // alcove tub whose other face has no alcove stands there as a plain tub.
  // A MIRROR REVERSES THE HAND: what a piece calls its left is now its right.
  const swapHand = f => {
    if (f.attach === 'left' || f.attach === 'right') f.attach = f.attach === 'left' ? 'right' : 'left';
    if (f.bowls === 'right' || f.bowls === 'left') f.bowls = f.bowls === 'right' ? 'left' : 'right';
    const o = f.overhang;
    if (o && typeof o === 'object' && (o.left != null || o.right != null)) {
      const next = { ...o };
      delete next.left; delete next.right;
      if (o.right != null) next.left = o.right;
      if (o.left != null) next.right = o.left;
      f.overhang = next;
    }
  };
  const flipWallFixtures = (list, axis) => {
    const FG = window.DraftFixtureGeometry;
    const edits = [];
    let along = 0, across = 0;
    if (!FG || !list.length) return { edits, along, across };
    const all = drawing.walls || [];
    const keep = f => { if (!edits.some(e => e.item === f)) edits.push({ item: f, before: { ...f } }); };
    const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.05;
    // AN ALCOVE TUB'S TAP TO THE OTHER END: the wall standing at its far
    // end becomes its tap wall, the tub where it was; with none there it
    // stands as a plain tub on its wall, its tap at that end.
    const tubEndSwap = (f, wall, frame) => {
      if (f.endWallId == null) {
        if (f.tapStart === true) delete f.tapStart; else f.tapStart = true;
        return;
      }
      const geo = FG.tubGeometry(all, f, wall, frame);
      if (!geo) return;
      const centre = geo.center;
      // A WALL RIGHT AT ITS HEAD, not one across the room past a long deck.
      const tol = FG.wallGapOf(f) + 0.1;
      const head = geo.faucetAlong + geo.dir * geo.tubLen;
      const ends = all.filter(other => other !== wall && String(other.id) !== String(f.endWallId)
        && other.start && other.end
        && String(other.levelId) === String(wall.levelId) && (other.view || 'plan') === (wall.view || 'plan'))
        .map(other => {
          const hit = FG.wallCross(wall, frame, other);
          if (!hit || hit.s < -0.05 || hit.s > 1.05) return null;
          const d = Math.min(...FG.facesAlong(frame, other, hit.along).map(a => Math.abs(a - head)));
          return d <= tol ? { other, d } : null;
        }).filter(Boolean).sort((a, b) => a.d - b.d);
      for (const { other } of ends) {
        const tryRec = { ...f, endWallId: other.id, dir: geo.dir === -1 ? 1 : -1, offset: Math.max(0, geo.gap - geo.slide) };
        const g = FG.tubGeometry(all, tryRec, wall, frame);
        if (g && near(g.center, centre)) { Object.assign(f, { endWallId: tryRec.endWallId, dir: tryRec.dir, offset: tryRec.offset }); return; }
      }
      // NO WALL AT THAT END: a plain tub of the length it stood, its tap
      // at the end that was its head.
      const tapAlong = head;
      delete f.endWallId; delete f.dir;
      f.width = geo.tubLen;
      f.offset = geo.along;
      if (tapAlong < geo.along) f.tapStart = true; else delete f.tapStart;
    };
    const byWall = new Map();
    list.forEach(f => {
      const key = String(f.wallId);
      if (!byWall.has(key)) byWall.set(key, []);
      byWall.get(key).push(f);
    });
    byWall.forEach(pieces => {
      const wall = all.find(w => String(w.id) === String(pieces[0].wallId));
      const frame = wall && FG.wallFrame(wall);
      if (!frame) return;
      const runsAlong = axis === 'x' ? Math.abs(frame.ux) >= Math.abs(frame.uz) : Math.abs(frame.uz) > Math.abs(frame.ux);
      if (runsAlong) {
        // END FOR END about the middle of what is picked on this wall; an
        // alcove tub keeps its alcove and swaps its tap end where it stands.
        const geos = pieces.map(f => ({ f, g: FG.fixtureGeometry(all, f, wall) })).filter(x => x.g);
        const movers = geos.filter(({ f }) => !(f.kind === 'tub' && f.endWallId != null));
        const lo = Math.min(...movers.map(({ g }) => g.alongStart)), hi = Math.max(...movers.map(({ g }) => g.alongEnd));
        geos.forEach(({ f, g }) => {
          keep(f);
          if (f.kind === 'tub') tubEndSwap(f, wall, frame);
          if (movers.some(m => m.f === f) && movers.length > 1) f.offset = Math.max(0, lo + hi - g.along);
          if (f.kind === 'cornerbase') f.corner = f.corner === -1 ? 1 : -1;
          swapHand(f);
          along += 1;
        });
      } else {
        // TO THE WALL'S OTHER FACE, where it stood along it.
        pieces.forEach(f => {
          keep(f);
          f.side = f.side === -1 ? 1 : -1;   // to the other face
          swapHand(f);
          if (f.kind === 'tub' && f.endWallId != null && !FG.tubGeometry(all, f, wall, frame)) {
            // The other face has no alcove for it: a plain tub there.
            const was = edits.find(e => e.item === f).before;
            const g = FG.tubGeometry(all, was, wall, frame);
            if (g) {
              const tapAlong = g.faucetAlong;
              delete f.endWallId; delete f.dir;
              f.width = g.tubLen;
              f.offset = g.along;
              if (tapAlong < g.along) f.tapStart = true; else delete f.tapStart;
            }
          }
          across += 1;
        });
      }
    });
    return { edits, along, across };
  };
  // THE PICKED PIECE'S PANEL AND OBJ / PROP VIEWS drawn again: a tub's TOP
  // view shows its drain where the flip put it.
  const flipRedrawProps = () => {
    if (typeof showSelectionProps === 'function') showSelectionProps();
    if (typeof renderObjProp === 'function') renderObjProp();
  };
  // AN ARC MIRRORED BENDS THE OTHER WAY (the full audit, 25 Dec 2026). A
  // `bulge` is measured to the LEFT of start -> end, and left is right in a
  // mirror: a flipped arc moved its ends and kept its bulge, so it bowed in
  // where it had bowed out. Lines, and the arc edges of a shape, a floor or an
  // outline (a corner carries the bulge of the edge leaving it). The step
  // keeps what each one was (undoOnce, model/16).
  const turnArcsOver = (entries, points) => [...new Set([...entries.map(e => e.item), ...points])]
    .filter(o => o && Number(o.bulge))
    .map(at => { const bulge = at.bulge; at.bulge = -bulge; return { at, bulge }; });
  // THE MIDDLE OF A HOLOGRAM WITH NOTHING ON THIS LEVEL is its own pivot: with
  // no corner to read, the middle was no number and the hologram was lost.
  const hologramSpread = holo => { const c = hologramCorners(holo); return c.length ? c : [hologramPivotPlaced(holo)]; };
  // WHAT HANGS ON A MIRRORED WALL BY ITS SIDE crosses with it: a sign, a
  // window well, a wall electric symbol. Left as it was, a sign outside the
  // house was inside once the house was flipped.
  const crossHung = wallIds => ['signs', 'windowWells', 'electricDevices']
    .flatMap(key => (drawing[key] || []).filter(i => i.wallId != null && wallIds.has(String(i.wallId))))
    .map(item => { const before = { ...item }; item.side = Number(item.side) < 0 ? 1 : -1; return { item, before }; });
  var flipState = { open: false };
  const flipButton = document.getElementById('model-flip');
  const flipBar = document.getElementById('flip-bar');
  const flipSelection = axis => {
    if (!selection.length || (axis !== 'x' && axis !== 'z')) return;
    const { entries, detached, points, linked } = turnSet();
    const holos = entries.filter(e => e.type === 'hologram').map(e => e.item);
    // THE PIECES ON WALLS THAT STAY, flipped in place (flipWallFixtures);
    // one on a wall that flips crosses with it, below.
    const turningWalls = new Set(entries.filter(e => e.type === 'wall').map(e => String(e.item.id)));
    const onWalls = [...new Set(entries.filter(e => e.type === 'fixture' && e.item.wallId != null
      && !turningWalls.has(String(e.item.wallId))).map(e => e.item))];
    if (!points.length && !holos.length) {
      detached.forEach(d => { d.wall[d.key] = d.orig; });
      const done = flipWallFixtures(onWalls, axis);
      if (!done.edits.length) {
        sayOnStrip('Nothing in the selection can be flipped on its own -- doors and windows flip with their walls.');
        return;
      }
      undoStack.push({ kind: 'props', edits: done.edits });
      markDirty();
      paint();
      flipRedrawProps();
      sayOnStrip(`${done.along ? 'Flipped end for end where it stands' : 'Flipped to the other face of its wall'}`
        + `${done.along && done.across ? ' (and the rest to the other face of their walls)' : ''}. UNDO flips it back.`);
      return;
    }
    // A FREE FIXTURE MIRRORS ABOUT ITS BODY, as it turns about it.
    const freeOnes = entries.filter(e => e.type === 'fixture' && e.item.wallId == null && e.item.host).map(e => e.item);
    const freeLines = new Set(freeOnes.flatMap(f => [f.host.start, f.host.end]));
    const freeBodies = freeOnes.flatMap(f => window.DraftFixtureGeometry?.fixtureGeometry(drawing.walls || [], f)?.corners || []);
    const vals = [...points.filter(pt => !freeLines.has(pt)), ...holos.flatMap(hologramSpread), ...freeBodies].map(pt => pt[axis]);
    const mid = (Math.min(...vals) + Math.max(...vals)) / 2;
    const before = points.map(vtx => ({ vtx, x: vtx.x, z: vtx.z,
      ...(vtx.offX !== undefined ? { offX: vtx.offX, offZ: vtx.offZ } : {}) }));
    const mirror = pt => { pt[axis] = 2 * mid - pt[axis]; };
    points.forEach(mirror);
    const arcs = turnArcsOver(entries, points);
    // A KEPT LINK'S OFFSET MIRRORS TOO.
    linked.forEach(pt => {
      const was = before.find(b => b.vtx === pt);
      if (was) was.link = { ...pt.link };
      pt.link = { ...pt.link, [axis === 'x' ? 'dx' : 'dz']: -pt.link[axis === 'x' ? 'dx' : 'dz'] };
    });
    const framing = turnFraming(entries, points);
    framing.forEach(vtx => before.push({ vtx, x: vtx.x, z: vtx.z }));
    framing.forEach(mirror);
    const wells = recutWells(entries, mirror);
    points.forEach(relinkVertex);
    // THE SIDES SWAP.
    const edits = [];
    const flippedWalls = entries.filter(e => e.type === 'wall').map(e => e.item);
    const wallIds = new Set(flippedWalls.map(w => String(w.id)));
    flippedWalls.forEach(w => {
      // A CENTERLINE wall set OFF its line (offsetFt) has no side to swap,
      // so its offset turns round instead: the mirror keeps the body where
      // the mirror image puts it.
      if (w.refLine !== 'left' && w.refLine !== 'right') {
        if (!window.DraftWallTypes.wallOffsetFt(w)) return;
        edits.push({ item: w, before: { ...w } });
        w.offsetFt = -window.DraftWallTypes.wallOffsetFt(w);
        return;
      }
      edits.push({ item: w, before: { ...w } });
      w.refLine = w.refLine === 'left' ? 'right' : 'left';
    });
    (drawing.fixtures || []).filter(f => wallIds.has(String(f.wallId)) || freeOnes.includes(f)).forEach(f => {
      edits.push({ item: f, before: { ...f } });
      f.side = f.side === -1 ? 1 : -1;
      swapHand(f);
    });
    (drawing.fenestrations || []).filter(o => wallIds.has(String(o.wallId)) && o.type === 'door').forEach(o => {
      edits.push({ item: o, before: { ...o } });
      o.swingFlip = o.swingFlip !== true;
    });
    edits.push(...crossHung(wallIds));
    edits.push(...carryElevators(entries, ({ dx, dz }) => (axis === 'x' ? { dx: -dx, dz } : { dx, dz: -dz })));
    // THE PIECES ON WALLS THAT STAY flip where they stand.
    edits.push(...flipWallFixtures(onWalls, axis).edits);
    entries.filter(e => e.type === 'stair').forEach(({ item }) => {
      if (item.turn !== 'left' && item.turn !== 'right') return;
      edits.push({ item, before: { ...item } });
      item.turn = item.turn === 'left' ? 'right' : 'left';
    });
    // A HOLOGRAM IS TURNED OVER: its placed pivot mirrors across the middle,
    // it is mirrored, and its turn runs the other way -- left for right is
    // -angle, top for bottom is 180 - angle (a mirror across z is one across
    // x and a half turn).
    holos.forEach(holo => {
      edits.push({ item: holo, before: { ...holo } });
      const p = hologramPivotPlaced(holo);
      mirror(p);
      holo.x = p.x - (Number(holo.pivotX) || 0);
      holo.z = p.z - (Number(holo.pivotZ) || 0);
      if (holo.flip === true) delete holo.flip; else holo.flip = true;
      const a = Number(holo.angleDeg) || 0;
      holo.angleDeg = ((((axis === 'x' ? -a : 180 - a) % 360) + 360) % 360);
    });
    // THE SAME UNDO RECORD AS A TURN: the points back, the corners joined.
    const flipped = { kind: 'rotate', before, detached, wells, arcs };
    const reframed = entries.filter(e => e.type === 'stair').map(({ item }) => reframeStair(item));
    const heldWells = holdMovedWells(before);
    const steps = [flipped, ...(edits.length ? [{ kind: 'props', edits }] : []), ...reframed.flatMap(r => r.steps),
      ...(heldWells ? [heldWells] : [])];
    foldRedim(flipped);
    undoStack.push(steps.length > 1 ? { kind: 'batch', steps } : flipped);
    markDirty();
    paint();
    flipRedrawProps();
    sayOnStrip(`Flipped ${axis === 'x' ? 'left for right' : 'top for bottom'} about its middle.${stairFramingSaid(reframed)} UNDO flips it back.`);
  };
  const setFlipOpen = open => { flipState.open = !!open; paint(); };
  // ITS LETTER ON THE BUTTON'S TIP, read from the drafter's own keys.
  flipButton?.addEventListener('pointerenter', () => {
    const key = window.DraftKeyboard?.keyBindingLabel(window.DraftToolRoster?.bindings().flip || '') || '';
    flipButton.title = `Mirror what is selected about its middle${key ? ` (${key})` : ''}`;
  });
  const flipByKey = () => {
    if (flipState.open) { setFlipOpen(false); return; }
    if (!drawing || modalUp() || activeCut()) return;
    if (!selection.length) { sayOnStrip('FLIP: pick what to flip first \u2014 click it, or box it \u2014 then press the key again.'); return; }
    // Only where its button stands, not in the middle of another command.
    if (rotateState?.open) rotateState.open = false;
    if (orderState?.open) orderState.open = false;
    paint();
    if (!flipButton || flipButton.hidden) return;
    setFlipOpen(true);
  };
  // ── ORDER: TO FRONT / TO BACK (Movie, 6 Nov) ─────────────────────────
  //
  // "we should have a feature to bring a item, or group 'to the top' so it
  // is seen over other items or lines etc". Every painter walks its list in
  // order, so the record at the end of its list is the one on top of the
  // picture -- and segsAt picks the later record first where two are at the
  // same distance, so the one on top is the one a click takes. TO FRONT
  // moves what is held to the end of its list, TO BACK to the start; a
  // whole assembly goes together, in the order it had.
  //
  // WITHIN ITS OWN KIND, EXCEPT A LINE OR A SHAPE. Floors paint under
  // shapes, shapes under lines, lines under walls, walls under fixtures: the
  // drawing's convention (paint(), 03-plan-paint.js). A LINE OR A SHAPE
  // LEAVES ITS SLOT (jb, 27 Dec 2026: TO FRONT left a line hidden behind the
  // foundation wall it crossed): `drawOrder` 'top' or 'bottom' on the record
  // paints it over the walls, stairs and fixtures (the beams, dimensions
  // and notes stay readable on it) or under the lot, here and on the sheets
  // (plan-composition.js), and NORMAL takes it off.
  //
  // ONE VERB IN THE FOOT, its row over the others while it is up, as FLIP's
  // is: two more verbs at the full padding would not fit the 1280 foot that
  // model-html-flip measures (crowded, the verbs draw in).
  const ORDER_LISTS = { ...SELECTION_LISTS, wall: 'walls' };
  var orderState = { open: false };
  const orderButton = document.getElementById('model-order');
  const orderBar = document.getElementById('order-bar');
  const BAND_TYPES = ['line', 'shape'];
  const setDrawOrder = (item, band) => { if (band) item.drawOrder = band; else delete item.drawOrder; };
  // `where`: 'top', 'bottom', or '' for NORMAL, which moves no list.
  const reorderSelection = where => {
    if (!selection.length) return;
    const toFront = where === 'top';
    const byList = new Map();
    selection.forEach(entry => {
      const key = ORDER_LISTS[entry.type];
      const list = key ? drawing?.[key] : null;
      if (!Array.isArray(list) || !list.includes(entry.item)) return;
      if (!byList.has(list)) byList.set(list, []);
      byList.get(list).push(entry.item);
    });
    if (!byList.size) { sayOnStrip('Nothing in the selection has a draw order to change.'); return; }
    const lists = [];
    if (where) byList.forEach((items, list) => {
      const before = list.slice();
      const moving = before.filter(item => items.includes(item));
      const staying = before.filter(item => !items.includes(item));
      const after = toFront ? [...staying, ...moving] : [...moving, ...staying];
      if (after.every((item, i) => item === before[i])) return;
      list.splice(0, list.length, ...after);
      lists.push({ list, before });
    });
    const banded = selection.filter(entry => BAND_TYPES.includes(entry.type));
    const bands = banded.filter(entry => (entry.item.drawOrder || '') !== where)
      .map(entry => ({ item: entry.item, before: entry.item.drawOrder || '' }));
    bands.forEach(({ item }) => setDrawOrder(item, where));
    const n = selection.length;
    const what = n === 1 ? hitSays(selection[0]) : `${n} things`;
    if (!lists.length && !bands.length) {
      sayOnStrip(!where ? `${what} is already in its usual place.`
        : `${what} is already at the ${toFront ? 'front' : 'back'}${banded.length === n ? '' : ' of its kind'}.`);
      return;
    }
    undoStack.push({ kind: 'reorder', lists, bands });
    markDirty();
    paint();
    if (!where) { sayOnStrip(`${what} back in its usual place. UNDO puts it back.`); return; }
    // WHAT WENT WHERE: a line or a shape over or under everything, the rest
    // among their own kind only -- said, so a wall sent back does not look
    // like a button that did nothing.
    const kinds = new Set(selection.filter(entry => !BAND_TYPES.includes(entry.type)).map(entry => entry.type));
    const over = toFront ? 'over' : 'under';
    const all = toFront ? 'over the walls and fixtures' : 'under everything';
    const reach = !kinds.size ? all
      : `${over} the other ${kinds.size === 1 ? `${[...kinds][0]}s` : 'things of its kinds'} only`
        + `${banded.length ? `, the lines and shapes ${all}` : ''}`;
    sayOnStrip(`${what} ${toFront ? 'to the front' : 'to the back'}: painted ${reach}. UNDO puts it back.`);
  };
  const setOrderOpen = open => { orderState.open = !!open; paint(); };
  function syncOrderVerbs() {
    if (!orderButton || !orderBar) return;
    const able = selection.length && !activeCut() && !modalUp()
      && selection.some(entry => Array.isArray(drawing?.[ORDER_LISTS[entry.type]]));
    if (!able) orderState.open = false;
    orderButton.hidden = !able || orderState.open || !!flipState?.open || !!rotateState?.open || !!rescaleState?.open;
    orderBar.hidden = !orderState.open;
    // NORMAL only where there is a line or a shape to put back.
    const normal = orderBar.querySelector('[data-order-normal]');
    if (normal) normal.hidden = !selection.some(entry => BAND_TYPES.includes(entry.type));
    // OVER THE OTHER VERBS while it is up, as FLIP's row is.
    if (orderState.open) {
      [deleteButton, undoButton, copyButton, pasteButton, pasteLevelButton].forEach(b => { if (b) b.hidden = true; }); // ORDER's row
    }
  }
  if (orderButton) orderButton.addEventListener('click', () => setOrderOpen(true));
  if (orderBar) {
    orderBar.querySelector('[data-order-front]')?.addEventListener('click', () => reorderSelection('top'));
    orderBar.querySelector('[data-order-back]')?.addEventListener('click', () => reorderSelection('bottom'));
    orderBar.querySelector('[data-order-normal]')?.addEventListener('click', () => reorderSelection(''));
    orderBar.querySelector('[data-order-done]')?.addEventListener('click', () => setOrderOpen(false));
  }
  function syncFlipVerbs() {
    if (!flipState || !flipButton || !flipBar) return;
    const able = selection.length && !activeCut() && !modalUp();
    if (!able) flipState.open = false;
    flipButton.hidden = !able || flipState.open || !!rotateState?.open || !!orderState?.open;
    flipBar.hidden = !flipState.open;
    // OVER THE OTHER VERBS while it is up, as ROTATE's row is.
    if (flipState.open) {
      [deleteButton, undoButton, copyButton, pasteButton, pasteLevelButton].forEach(b => { if (b) b.hidden = true; }); // FLIP's row
    }
  }
  // ── RESCALE (Movie, 23 Oct) ─────────────────────────────────────────────
  //
  // "can we allow the user to click on the bg photo and 'resize' it with a
  // resize button in bottom left menu area" -- "RESCALE might be a better
  // term to use" -- "allow them to change it with proportions locked and
  // also without proportions locked".
  //
  // With a photo picked and RESCALE up, eight handles stand on its edge.
  // A CORNER keeps the proportions: it scales about the opposite corner,
  // which stays put. A SIDE stretches that one way only, the opposite side
  // staying put. Never under half a foot. One UNDO per drag.
  var rescaleState = { open: false, drag: null };
  const rescaleButton = document.getElementById('model-rescale');
  const rescaleBar = document.getElementById('rescale-bar');
  const RESCALE_HANDLE_PX = 7, RESCALE_GRAB_PX = 12, RESCALE_MIN_FT = 0.5;
  // The eight, in feet: corners first, then the sides' middles.
  const rescaleHandles = u => {
    const r = underlayRect(u);
    if (!r) return [];
    const cx = (r.left + r.right) / 2, cz = (r.top + r.bottom) / 2;
    return [
      { id: 'nw', x: r.left, z: r.top, corner: true }, { id: 'ne', x: r.right, z: r.top, corner: true },
      { id: 'se', x: r.right, z: r.bottom, corner: true }, { id: 'sw', x: r.left, z: r.bottom, corner: true },
      { id: 'n', x: cx, z: r.top }, { id: 'e', x: r.right, z: cz }, { id: 's', x: cx, z: r.bottom }, { id: 'w', x: r.left, z: cz },
    ];
  };
  const setRescaleOpen = open => {
    rescaleState.open = !!open && !!selectedPhoto();
    if (!rescaleState.open) rescaleState.drag = null;
    stripRefresh();
    paint();
  };
  function syncRescaleVerbs() {
    if (!rescaleState || !rescaleButton || !rescaleBar) return;
    const able = !!selectedPhoto() && !activeCut() && !modalUp();
    if (!able) { rescaleState.open = false; rescaleState.drag = null; }
    rescaleButton.hidden = !able || rescaleState.open || !!rotateState?.open || !!flipState?.open || !!orderState?.open;
    rescaleBar.hidden = !rescaleState.open;
    if (rescaleState.open) {
      [deleteButton, undoButton, copyButton, pasteButton, pasteLevelButton, rotateButton, flipButton, moveButton].forEach(b => { if (b) b.hidden = true; });
    }
  }
  if (rescaleButton) rescaleButton.addEventListener('click', () => setRescaleOpen(true));
  rescaleBar?.querySelector('[data-rescale-done]')?.addEventListener('click', () => setRescaleOpen(false));
  // THE HANDLES, painted over the picture while RESCALE is up.
  const paintRescaleHandles = () => {
    const photo = rescaleState.open ? selectedPhoto() : null;
    if (!photo) return;
    ctx.save();
    ctx.fillStyle = selectHandle();
    ctx.strokeStyle = skin['surface-page'] || '#000';
    ctx.lineWidth = 1.5;
    rescaleHandles(photo).forEach(hd => {
      const p = toS({ x: hd.x, y: 0, z: hd.z });
      const half = hd.corner ? RESCALE_HANDLE_PX / 2 + 1 : RESCALE_HANDLE_PX / 2;
      ctx.beginPath();
      ctx.rect(p.x - half, p.y - half, half * 2, half * 2);
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();
  };
  // THE DRAG. On the window in the capture phase, ahead of the sheet's own
  // press, and only while RESCALE is up and the press lands on a handle.
  const rescaleHandleAt = (photo, sx, sy) => rescaleHandles(photo).find(hd => {
    const p = toS({ x: hd.x, y: 0, z: hd.z });
    return Math.hypot(p.x - sx, p.y - sy) <= RESCALE_GRAB_PX;
  }) || null;
  const rescaleTo = (drag, at) => {
    const { before: b0, handle } = drag;
    const r0 = { left: b0.x - b0.widthFt / 2, right: b0.x + b0.widthFt / 2, top: b0.z - b0.heightFt / 2, bottom: b0.z + b0.heightFt / 2 };
    const u = drag.underlay;
    if (handle.corner) {
      // ABOUT THE OPPOSITE CORNER, by one factor: how far along the diagonal
      // from that corner the hand has gone.
      const ax = handle.id.includes('w') ? r0.right : r0.left, az = handle.id.includes('n') ? r0.bottom : r0.top;
      const dx = handle.x - ax, dz = handle.z - az;
      const len2 = dx * dx + dz * dz;
      if (len2 < 1e-9) return;
      const minF = RESCALE_MIN_FT / Math.max(Math.min(b0.widthFt, b0.heightFt), 1e-6);
      const f = Math.max(minF, ((at.x - ax) * dx + (at.z - az) * dz) / len2);
      u.widthFt = b0.widthFt * f;
      u.heightFt = b0.heightFt * f;
      u.x = ax + (dx * f) / 2;
      u.z = az + (dz * f) / 2;
      return;
    }
    // A SIDE: that edge to the hand, the opposite edge where it was.
    if (handle.id === 'e') { const w = Math.max(RESCALE_MIN_FT, at.x - r0.left); u.widthFt = w; u.x = r0.left + w / 2; }
    if (handle.id === 'w') { const w = Math.max(RESCALE_MIN_FT, r0.right - at.x); u.widthFt = w; u.x = r0.right - w / 2; }
    if (handle.id === 's') { const h = Math.max(RESCALE_MIN_FT, at.z - r0.top); u.heightFt = h; u.z = r0.top + h / 2; }
    if (handle.id === 'n') { const h = Math.max(RESCALE_MIN_FT, r0.bottom - at.z); u.heightFt = h; u.z = r0.bottom - h / 2; }
  };
  window.addEventListener('pointerdown', event => {
    if (!rescaleState.open || event.target !== canvas || event.button !== 0) return;
    const photo = selectedPhoto();
    if (!photo) return;
    const rect = canvas.getBoundingClientRect();
    const handle = rescaleHandleAt(photo, event.clientX - rect.left, event.clientY - rect.top);
    if (!handle) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    rescaleState.drag = { underlay: photo, handle, before: { ...photo } };
  }, true);
  window.addEventListener('pointermove', event => {
    const drag = rescaleState.drag;
    if (!drag) return;
    event.stopImmediatePropagation();
    const rect = canvas.getBoundingClientRect();
    rescaleTo(drag, toWorld(event.clientX - rect.left, event.clientY - rect.top));
    paint();
  }, true);
  window.addEventListener('pointerup', event => {
    const drag = rescaleState.drag;
    if (!drag) return;
    event.stopImmediatePropagation();
    rescaleState.drag = null;
    const u = drag.underlay, b = drag.before;
    if (u.widthFt !== b.widthFt || u.heightFt !== b.heightFt || u.x !== b.x || u.z !== b.z) {
      undoStack.push({ kind: 'props', edits: [{ item: u, before: b }] });
      markDirty();
      const F = window.DraftFormatters;
      const label = ft => (F?.formatArchitecturalInches ? F.formatArchitecturalInches(ft * 12) : `${ft.toFixed(2)} ft`);
      sayOnStrip(`${u.name || 'The image'} is ${label(u.widthFt)} by ${label(u.heightFt)}. UNDO puts it back; DONE puts RESCALE down.`);
    }
    paint();
  }, true);
  window.addEventListener('keydown', event => {
    if (rescaleState.open && event.key === 'Escape') { event.stopImmediatePropagation(); setRescaleOpen(false); }
  }, true);
  if (flipButton) flipButton.addEventListener('click', () => setFlipOpen(true));
  if (flipBar) {
    flipBar.querySelectorAll('[data-flip-axis]').forEach(btn => btn.addEventListener('click', () =>
      flipSelection(btn.dataset.flipAxis)));
    flipBar.querySelector('[data-flip-done]')?.addEventListener('click', () => setFlipOpen(false));
  }
  const setRotateOpen = open => {
    rotateState.open = !!open;
    if (rotateBar) {
      const box = rotateBar.querySelector('[data-rotate-angle]');
      if (box && open) box.value = '';
    }
    paint();
  };
  function syncRotateVerbs() {
    if (!rotateState || !rotateButton || !rotateBar) return;
    const able = (selection.length || photoInHand()) && !activeCut() && !modalUp();
    if (!able) rotateState.open = false;
    rotateButton.hidden = !able || rotateState.open || !!flipState?.open || !!orderState?.open;
    rotateBar.hidden = !rotateState.open;
    // OVER THE OTHER VERBS while it is up.
    if (rotateState.open) {
      [deleteButton, undoButton, copyButton, pasteButton, pasteLevelButton].forEach(b => { if (b) b.hidden = true; });
    }
  }
  if (rotateButton) rotateButton.addEventListener('click', () => setRotateOpen(true));
  if (rotateBar) {
    rotateBar.querySelectorAll('[data-rotate-by]').forEach(btn => btn.addEventListener('click', () =>
      rotateSelection(Number(btn.dataset.rotateBy))));
    rotateBar.querySelector('[data-rotate-done]')?.addEventListener('click', () => setRotateOpen(false));
    const box = rotateBar.querySelector('[data-rotate-angle]');
    box?.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === 'Escape') { setRotateOpen(false); return; }
      if (event.key !== 'Enter') return;
      event.preventDefault();
      const deg = Number(String(box.value).replace(/[^\d.+-]/g, ''));
      if (!Number.isFinite(deg) || box.value.trim() === '') { sayOnStrip('Type the turn in degrees, clockwise -- 90, 45, -30.'); return; }
      rotateSelection(deg);
      box.value = '';
    });
  }

  // ── BREAK ───────────────────────────────────────────────────────────────
  //
  // Movie, 18 Oct, option 2 for North Point's roof: "'BREAK' the roof and
  // deleted the 2 hip peices and move the GABLE part all the wal over to
  // cover the existing roof" -- and "can you place the BREAK command down
  // near where UNDO COPY DELETE commands show up ... when the roof or other
  // ASSEMBLIES are selected".
  //
  // A ROOF: BREAK, then a click on one of its edges and a click on another,
  // and it is two roofs cut along the line between. The cut is a GABLE on
  // both sides, flush (0 overhang), so the ridge runs straight to it and no
  // hip appears there; delete the piece not wanted and push the other's cut
  // edge out with OVERHANG, THIS EDGE.
  //
  // AN ASSEMBLY: BREAK breaks it into its pieces -- UNGROUP, said the way he
  // says it ("BREAK the kitchen into pieces").
  const breakButton = document.getElementById('model-break');
  // BREAK ADDS A NODE (Movie, 18 Oct: "the BREAK can be used for making break
  // in line wall, edge o f shape roof floor etc" -- "adding a new node" -- and
  // on a roof, "just ad a node to the edge of the roof, this way a user can
  // ask to 'gable between 2 nodes"). One item held, BREAK pressed: every click
  // on it puts a node there, until ENTER, Esc or BREAK again. A wall or a line
  // becomes two joined at the node; a roof, shape or floor gains a corner on
  // that edge, and the two halves are edges of their own.
  var breakState = { held: null, pieces: [] };
  const BREAKABLE = ['roof', 'wall', 'line', 'shape', 'floor'];
  // A PIECE OF A FIXED ASSEMBLY IS THE ASSEMBLY: BUST it first. A piece of
  // a NOT FIXED one (ROOF PIECES: a click picks one piece) is held on its
  // own and BREAKS on its own (jb, 14 Nov 2026: "when i select a peice, i'd
  // like to click on an edge and break it so i can move that point").
  const breakHeld = () => (selection.length === 1 && BREAKABLE.includes(selection[0].type)
    && !selectedGroups().some(group => group.fixed === true) ? selection[0] : null);
  function syncBreakVerb() {
    if (!breakState || !breakButton) return;
    const one = breakHeld();
    const able = !activeCut() && !modalUp() && (!!one || selectedGroups().length > 0);
    if (!able || (breakState.held && one?.item !== breakState.held.item)) breakState.held = null;
    breakButton.hidden = !able || !!rotateState?.open || !!flipState?.open || !!orderState?.open;
    breakButton.setAttribute('aria-pressed', String(!!breakState.held));
    // AN ITEM IS BROKEN, AN ASSEMBLY IS BUST (Movie, 18 Oct: "ASSEMBLY BREAK
    // is different from ROOF EDGE BREAK" -- "lets go ASSEMBLY GROUP /
    // ASSEMBLY BUST"). One button, the word for what it will do.
    // TWO ROOF NODES PICKED, IT IS BREAK ROOF (Movie, 18 Oct: "a 3rd command
    // 'BREAK ROOF at NODE' where the user could split the roof and make
    // different properties or move one of them").
    const splits = moveState?.node?.list?.length === 2;
    breakButton.textContent = splits ? 'BREAK ROOF' : one ? 'BREAK' : 'BUST';
    breakButton.title = splits ? 'BREAK ROOF — split the roof in two between the two picked nodes'
      : one ? 'BREAK — click the item to add a node there'
        : 'ASSEMBLY BUST — break the assembly into its pieces';
  }
  // ── WALL OFF (Movie, 18 Oct) ──────────────────────────────────────────
  //
  // "on the WC and the KITCHENS. when a user clicks on a wall and is offered
  // the BREAK or MOVE it, can you also offer to TURN OFF that wall (on one or
  // two sides would be easier to use the HOUSE wall rather than the 'WC wall"
  // -- "the ones behind the shower and sink too, but each plan will be
  // different".
  //
  // THE HOUSE WALL IT BACKS ON TO SERVES INSTEAD. A fixture hangs on its wall
  // by an offset along it, so taking the WC's wall away bare would take the
  // toilet with it: each fixture, door and window on it moves onto the house
  // wall at the same place, against the house wall's face; the WC's walls
  // that met it run on to that face; then the WC wall goes. One UNDO.
  var wallPicked = null;
  var wallOffButton = document.getElementById('model-wall-off');
  const WALL_OFF_GAP_FT = 1;
  // The house wall a wall stands against: parallel, on its floor, the two
  // facing faces within a foot, running along most of it. Nearest wins.
  const wallOffHost = wall => {
    const G = window.DraftGeometry2D;
    const thick = openingThicknessFt();
    const frame = w => {
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, len = Math.hypot(dx, dz);
      if (!(len > 1e-6)) return null;
      const u = { x: dx / len, z: dz / len }, n = { x: -u.z, z: u.x };
      const { startOff, endOff } = G.wallFaceOffsets(w, thick(w));
      return { w, u, n, len, s: w.start, faces: [startOff, endOff] };
    };
    const me = frame(wall);
    if (!me) return null;
    let best = null;
    (drawing.walls || []).forEach(other => {
      if (other === wall || other.levelId !== wall.levelId || (other.view || 'plan') !== (wall.view || 'plan')) return;
      const f = frame(other);
      if (!f || Math.abs(me.u.x * f.u.z - me.u.z * f.u.x) > 1e-3) return;
      const across = (me.s.x - f.s.x) * f.n.x + (me.s.z - f.s.z) * f.n.z;
      const turn = me.n.x * f.n.x + me.n.z * f.n.z;
      const mine = me.faces.map(o => across + o * turn);
      const side = (Math.min(...mine) + Math.max(...mine)) / 2 >= (f.faces[0] + f.faces[1]) / 2 ? 1 : -1;
      const hostFace = side > 0 ? Math.max(...f.faces) : Math.min(...f.faces);
      const myFace = side > 0 ? Math.min(...mine) : Math.max(...mine);
      const gap = side * (myFace - hostFace);
      if (gap < -1e-3 || gap > WALL_OFF_GAP_FT) return;
      const a = (me.s.x - f.s.x) * f.u.x + (me.s.z - f.s.z) * f.u.z;
      const b = a + me.len * (me.u.x * f.u.x + me.u.z * f.u.z);
      const overlap = Math.min(Math.max(a, b), f.len) - Math.max(Math.min(a, b), 0);
      if (overlap < me.len * 0.5) return;
      if (!best || gap < best.gap) best = { host: other, f, me, hostFace, gap };
    });
    return best;
  };
  function syncWallOffVerb() {
    if (!wallOffButton) return;
    const wall = wallPicked && selection.some(e => e.item === wallPicked) && walls().includes(wallPicked) ? wallPicked : null;
    const able = !activeCut() && !modalUp() && !!wall && !!wallOffHost(wall);
    wallOffButton.hidden = !able || !!rotateState?.open || !!flipState?.open || !!orderState?.open;
  }
  const wallOff = () => {
    const wall = wallPicked;
    const found = wall && wallOffHost(wall);
    if (!found) return;
    const { host, f } = found;
    const FG = window.DraftFixtureGeometry;
    const onHost = p => ({ t: (p.x - f.s.x) * f.u.x + (p.z - f.s.z) * f.u.z, across: (p.x - f.s.x) * f.n.x + (p.z - f.s.z) * f.n.z });
    const ou = found.me.u;
    const reversed = ou.x * f.u.x + ou.z * f.u.z < 0;
    const edits = [];
    const keep = item => edits.push({ item, before: { ...item } });
    // THE FIXTURES, where they stand, onto the house wall.
    (drawing.fixtures || []).forEach(fx => {
      if (fx.endWallId === wall.id) { keep(fx); fx.endWallId = host.id; }
      if (fx.wallId !== wall.id) return;
      if (!edits.some(e => e.item === fx)) keep(fx);
      const g = FG && FG.fixtureGeometry(drawing.walls, fx, wall);
      if (fx.kind === 'tub') {
        fx.wallId = host.id;
        if (reversed) fx.dir = fx.dir === -1 ? 1 : -1;
        if (g?.center) fx.side = onHost(g.center).across >= 0 ? 1 : -1;
        return;
      }
      if (!g?.center) return;
      const at = onHost(g.center);
      fx.wallId = host.id;
      fx.offset = Math.max(0, at.t);
      fx.side = at.across >= 0 ? 1 : -1;
    });
    // THE DOORS AND WINDOWS, their middles across.
    (drawing.fenestrations || []).forEach(o => {
      if (o.wallId !== wall.id) return;
      keep(o);
      const mid = { x: wall.start.x + ou.x * o.offset, z: wall.start.z + ou.z * o.offset };
      o.wallId = host.id;
      o.offset = Math.max(0, onHost(mid).t);
      if (reversed) {
        if (o.type === 'door') o.hingeFlip = o.hingeFlip !== true;
        o.swingFlip = o.swingFlip !== true;
      }
    });
    // THE WALLS THAT MET IT RUN ON TO THE HOUSE WALL'S FACE.
    const moved = [];
    [wall.start, wall.end].forEach(v => {
      const other = (drawing.walls || []).find(w => w !== wall && w !== host && (w.start === v || w.end === v));
      if (!other) return;
      const far = other.start === v ? other.end : other.start;
      const dir = { x: v.x - far.x, z: v.z - far.z };
      const denom = dir.x * f.n.x + dir.z * f.n.z;
      if (Math.abs(denom) < 1e-9) return;
      const k = (found.hostFace - ((far.x - f.s.x) * f.n.x + (far.z - f.s.z) * f.n.z)) / denom;
      moved.push({ vtx: v, x: v.x, z: v.z });
      v.x = far.x + dir.x * k;
      v.z = far.z + dir.z * k;
      relinkVertex(v);
    });
    const index = drawing.walls.indexOf(wall);
    drawing.walls.splice(index, 1);
    const groupsBefore = (drawing.groups || []).map(g => ({ g, members: g.members }));
    (drawing.groups || []).forEach(g => { g.members = (g.members || []).filter(m => !(m.type === 'wall' && m.id === wall.id)); });
    undoStack.push({ kind: 'node', undo: () => {
      drawing.walls.splice(index, 0, wall);
      edits.forEach(({ item, before }) => { Object.keys(item).forEach(k => delete item[k]); Object.assign(item, before); });
      moved.forEach(m => { m.vtx.x = m.x; m.vtx.z = m.z; relinkVertex(m.vtx); });
      groupsBefore.forEach(({ g, members }) => { g.members = members; });
    } });
    wallPicked = null;
    markDirty();
    setSelection(selection.filter(e => e.item !== wall));
    sayOnStrip('WALL OFF: the house wall serves -- what hung on that wall moved onto it. UNDO puts the wall back.');
    paint();
  };
  if (wallOffButton) wallOffButton.addEventListener('click', wallOff);

  // THE NEAREST POINT ON THE HELD ITEM: its one run for a wall or a line, its
  // ring's edges for the rest. A node on a corner already there is no node.
  const breakAt = (held, world) => {
    const G = window.DraftGeometry2D;
    const open = held.type === 'wall' || held.type === 'line';
    const pts = open ? [held.item.start, held.item.end] : (held.item.points || []);
    const edges = open ? 1 : pts.length;
    let best = null, bestD = (SELECT_GRAB_PX * 1.5) / view.scale;
    for (let index = 0; index < edges; index += 1) {
      const pt = pts[index], next = pts[(index + 1) % pts.length];
      if (!pt || !next || Math.hypot(next.x - pt.x, next.z - pt.z) < 1e-6) continue;
      const { d } = G.pointToSegment(world, { start: pt, end: next });
      if (d >= bestD) continue;
      const ex = next.x - pt.x, ez = next.z - pt.z;
      const t = ((world.x - pt.x) * ex + (world.z - pt.z) * ez) / (ex * ex + ez * ez);
      const len = Math.hypot(ex, ez);
      if (t * len < 0.01 || (1 - t) * len < 0.01) continue;
      bestD = d;
      best = { index, t, p: { x: pt.x + ex * t, z: pt.z + ez * t } };
    }
    return best;
  };
  // A ROOF'S NODE: the eave gains the point, both halves keep the edge's kind
  // and overhang, and the wall line it hangs from gains the point square
  // across from it -- each overhang is worked square off its own wall edge.
  const roofGainsNode = (roof, at) => {
    const i = at.index, n = roof.points.length;
    const y = roof.points[0]?.y ?? 0;
    const kinds = roof.points.map((_, k) => roofEdgeKind(roof.edges?.[k]));
    const overs = roofOverhangs(roof);
    const foot = roofFootprint(roof);
    roof.points = [...roof.points.slice(0, i + 1), { x: at.p.x, y, z: at.p.z }, ...roof.points.slice(i + 1)];
    roof.edges = [...kinds.slice(0, i + 1), kinds[i], ...kinds.slice(i + 1)];
    roof.edgeOverhang = [...overs.slice(0, i + 1), overs[i], ...overs.slice(i + 1)];
    // A RAISED HEEL goes on along both halves of the edge it was on.
    if (Array.isArray(roof.edgeHeelIn) && roof.edgeHeelIn.length === n) {
      const heel = roof.edgeHeelIn;
      roof.edgeHeelIn = [...heel.slice(0, i + 1), heel[i], ...heel.slice(i + 1)];
    }
    // GABLE WALL OFF holds along both halves too.
    if (Array.isArray(roof.edgeOpen) && roof.edgeOpen.length === n) {
      const open = roof.edgeOpen;
      roof.edgeOpen = [...open.slice(0, i + 1), open[i], ...open.slice(i + 1)];
    }
    // A GABLE WALL PIECE'S BOTTOM AND THICKNESS go with both halves.
    if (Array.isArray(roof.edgeGableWall) && roof.edgeGableWall.length === n) {
      const gw = roof.edgeGableWall;
      roof.edgeGableWall = [...gw.slice(0, i + 1), gw[i] ? { ...gw[i] } : null, ...gw.slice(i + 1)];
    }
    // A FASCIA / SOFFIT PER BOARD (edgeTrim) goes with both halves.
    if (Array.isArray(roof.edgeTrim) && roof.edgeTrim.length === n) {
      const tr = roof.edgeTrim;
      roof.edgeTrim = [...tr.slice(0, i + 1), tr[i] ? JSON.parse(JSON.stringify(tr[i])) : null, ...tr.slice(i + 1)];
    }
    if (foot && foot.length === n) {
      const a = foot[i], b = foot[(i + 1) % n];
      const ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez;
      const t = l2 > 0 ? ((at.p.x - a.x) * ex + (at.p.z - a.z) * ez) / l2 : 0.5;
      roof.footprint = [...foot.slice(0, i + 1), { x: a.x + ex * t, y, z: a.z + ez * t }, ...foot.slice(i + 1)];
    }
  };
  const breakNodeAt = (held, at) => {
    const item = held.item;
    if (held.type === 'wall') {
      // THE BONE'S OWN BREAK, and the bone ring gains the point with it.
      const end = item.end;
      const before = [...(drawing.outlines || []), ...(drawing.boneyardOutlines || [])]
        .map(o => ({ o, points: (o.points || []).map(pt => ({ ...pt })) }));
      const tail = breakBoneAt(item, at.p);
      // What rode the wall past the break went onto the new piece; UNDO
      // brings it back before the piece goes.
      const handOver = undoStack.pop()?.handOver;
      breakState.pieces.push({ type: 'wall', item: tail });
      undoStack.push({ kind: 'node', undo: () => {
        if (typeof handOver === 'function') handOver();
        const k = drawing.walls.indexOf(tail);
        if (k >= 0) drawing.walls.splice(k, 1);
        item.end = end;
        before.forEach(b => { b.o.points = b.points; });
        retirePoolCorners([tail.start]);
      } });
      return;
    }
    if (held.type === 'line') {
      const end = item.end;
      const mid = poolVertex(at.p, item.levelId, item.view);
      const tail = { ...item, id: newDrawingItemId('line'), start: mid, end };
      item.end = mid;
      const k = drawing.lines.indexOf(item);
      drawing.lines.splice(k < 0 ? drawing.lines.length : k + 1, 0, tail);
      breakState.pieces.push({ type: 'line', item: tail });
      undoStack.push({ kind: 'node', undo: () => {
        const j = drawing.lines.indexOf(tail);
        if (j >= 0) drawing.lines.splice(j, 1);
        item.end = end;
        retirePoolCorners([mid]);
      } });
      markDirty();
      return;
    }
    const before = { ...item };
    if (held.type === 'roof') roofGainsNode(item, at);
    else {
      const y = item.points[0]?.y ?? 0;
      item.points = [...item.points.slice(0, at.index + 1), { x: at.p.x, y, z: at.p.z },
        ...item.points.slice(at.index + 1)];
    }
    undoStack.push({ kind: 'props', edits: [{ item, before }] });
    markDirty();
  };
  const endBreak = () => {
    if (!breakState.held) return false;
    breakState.held = null;
    syncBreakVerb();
    sayOnStrip('');
    paint();
    return true;
  };
  const pressBreak = () => {
    if (moveState?.node?.list?.length === 2) { splitRoofAtNodes(); return; }
    const one = breakHeld();
    if (one) {
      if (breakState.held) { endBreak(); return; }
      breakState.held = one;
      breakState.pieces = [one];
      syncBreakVerb();
      sayOnStrip('BREAK: click on it to add a node there -- as many as you like. ENTER, Esc or BREAK again ends it.');
      paint();
      return;
    }
    const n = selectedGroups().length;
    if (!n) return;
    ungroupSelected();
    sayOnStrip(`ASSEMBLY BUST: broken into pieces, ${n === 1 ? 'the assembly is' : `${n} assemblies are`} gone and the pieces stay selected.`);
    paint();
  };
  if (breakButton) breakButton.addEventListener('click', pressBreak);
  // EACH CLICK A NODE, ahead of every tool's own press while BREAK is up.
  canvas.addEventListener('pointerdown', event => {
    if (!breakState.held || event.button !== 0) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    const r = canvas.getBoundingClientRect();
    const world = toWorld(event.clientX - r.left, event.clientY - r.top);
    // A WALL OR LINE BROKEN IS TWO, and a click on either half breaks it
    // again: every piece made since BREAK was pressed is still in the running.
    let piece = breakState.pieces.find(entry => breakAt(entry, world));
    let at = piece && breakAt(piece, world);
    // ON A GABLE WALL BAND (jb, 4 Dec 2026, BUST GABLE WALL): the band
    // stands in from the roof edge by the overhang, on the ROOF plan or the
    // CEILING plan; the node goes on the roof edge square across from it.
    if (!at) {
      const band = typeof gableWallBandAt === 'function' ? gableWallBandAt(world) : null;
      const held = band && breakState.pieces.find(entry => entry.type === 'roof' && entry.item === band.roof);
      if (held) {
        const pts = band.roof.points, n = pts.length;
        const a = pts[band.index], b = pts[(band.index + 1) % n];
        const ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez;
        const t = l2 > 0 ? ((world.x - a.x) * ex + (world.z - a.z) * ez) / l2 : -1;
        const len = Math.sqrt(l2);
        if (t * len >= 0.01 && (1 - t) * len >= 0.01) {
          piece = held;
          at = { index: band.index, t, p: { x: a.x + ex * t, z: a.z + ez * t } };
        }
      }
    }
    if (!at) { sayOnStrip('BREAK: click ON it, away from a corner already there.'); return; }
    breakNodeAt(piece, at);
    sayOnStrip('BREAK: node added. Another, or ENTER / Esc to end.');
    setSelection([...selection]);
    paint();
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !breakState.held) return;
    if (event.target?.closest?.('input, textarea, select')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    endBreak();
  }, true);

  // ── MOVE, FOR A ROOF (Movie, 18 Oct) ─────────────────────────────────────
  //
  // "id like to be able to grab the edge of a roof, and then have opion down
  // below with BREAK COPY etc that says MOVE ... if i grab the jog backed edge
  // on the right side of the jog and chose MOVE and then pushed it over all
  // the way to the left so there is no roof left it would just smooth out the
  // roof to the main eave (but would ignore the walls ...)" -- "if they grab
  // the peice more upward ... the ROOF EDGE and then drag it down to where the
  // main roof edge is and line them up" -- "option also to SELECT just the
  // NODE and i could either DELETE it or MOVE it" -- "keep the PLANE / SLOPE
  // of roof FIXED". A roof has one pitch, so its planes keep their slope
  // whatever its outline does.
  //
  // MOVE pressed, a press on the roof decides what is in hand:
  //   a NODE    -- drag it, or let go where it was and it is PICKED: DELETE
  //                takes it out, its two edges joining;
  //   an EDGE   -- it slides square to itself, the edges either side
  //                stretching along their own lines;
  //   inside    -- the whole roof moves, and every roof in its assembly.
  // THE WALL LINE GOES WITH THE EAVE, so each edge keeps its overhang. The
  // walls themselves are not touched. A point the move leaves on top of
  // another, or doubled back, or on a straight run, is cleaned away -- only
  // round what moved, so a BREAK node elsewhere is kept.
  const moveButton = document.getElementById('model-move');
  var moveState = { on: false, roof: null, node: null, drag: null };
  // THE LAST MOVE, kept for a typed length (Movie, 19 Oct: "i would like to
  // move exactly 12'1 down (at 90 with T on) but it won't allow me to enter a
  // LENGTH"). The drag gives the direction, the box the distance: drag it
  // roughly where it goes, type 12'1, ENTER, and it lands exactly that far
  // along the line the drag took. Good only while that move is still the
  // last thing done -- `step` is its undo entry, and anything pushed after it
  // means the drawing has moved on.
  var moveTyped = null;
  // A LENGTH TYPED WHILE THE BUTTON IS STILL DOWN (Movie, 20 Oct): "i move
  // it in the direction i want to move ... then i press 'R' or 'L' and it
  // takes me into the text box to type the length, and i press enter or the
  // mouse button or the space bar to finish the length and make the MOVE".
  // R opens the box mid-drag (the handler by the digit opener; L was taken
  // off it 11 Nov 2026, it is the LINE key); this remembers that it did, so
  // the release knows to finish the length.
  var typedMidDrag = false;
  // A DRAG UNDER SELECT IS FINISHED THE SAME WAY (Movie, 20 Oct: "when i
  // move the line it doesn't allow me to enter the LENGTH textbox to allow it
  // to go a certain distance from initial point") -- `drag` marks one, and it
  // needs no MOVE lit. Never while a run is being drawn: then the box is the
  // run's length, as it always was.
  const moveTypedReady = () => !!(moveTyped
    && (moveTyped.drag ? !moveDrag || moveDrag.before === moveTyped.before : moveState.on && !moveState.drag)
    && !(drawsRun() && drawStart) && !(activeTool === 'outline' && outlineCorners.length)
    && undoStack[undoStack.length - 1] === moveTyped.step);
  // THE RELEASE FINISHES A LENGTH TYPED MID-DRAG: the drag gave the line,
  // the box the distance, and the button coming up is the ENTER. Called by
  // every release that arms moveTyped, after it has.
  const finishTypedMidDrag = () => {
    if (!typedMidDrag) return;
    typedMidDrag = false;
    if (moveTypedReady() && String(lengthBox.value).trim()) { moveByTyped(); return; }
    lengthBox.blur();
    stripRefresh();
  };
  const moveRoofHeld = () => {
    if (selection.length && selection.every(entry => entry.type === 'roof')) return selection[0].item;
    return null;
  };
  function syncMoveVerb() {
    if (!moveState || !moveButton) return;
    const roof = moveRoofHeld();
    // ANY SELECTION MOVES (Movie, 18 Oct, a WC picked whole: "need to be
    // able to MOVE the SELECTED items too, not able too move the WC when all
    // selected like this"). A roof on its own keeps its edge and node MOVE.
    const able = !activeCut() && !modalUp() && selection.length > 0;
    if (!able || (moveState.on && roof !== moveState.roof && !moveState.drag)) {
      moveState.on = false; moveState.roof = null; moveState.node = null;
    }
    if (moveState.node && roof !== moveState.node.roof) moveState.node = null;
    moveButton.hidden = !able || !!rotateState?.open || !!flipState?.open || !!rescaleState?.open || !!orderState?.open;
    moveButton.setAttribute('aria-pressed', String(!!moveState.on));
    document.querySelectorAll('[data-tool-key="move"]').forEach(btn =>
      btn.setAttribute('aria-pressed', String(!!moveState.on)));
  }
  const roofRings = roof => {
    const n = roof.points.length;
    const foot = roofFootprint(roof);
    return { foot: foot && foot.length === n ? foot.map(p => ({ x: p.x, z: p.z })) : null };
  };
  const lineMeet = (p, u, q, v) => {
    const cross = u.x * v.z - u.z * v.x;
    if (Math.abs(cross) < 1e-9) return null;
    const t = ((q.x - p.x) * v.z - (q.z - p.z) * v.x) / cross;
    return { x: p.x + u.x * t, z: p.z + u.z * t };
  };
  // ONE RING'S EDGE i SLID BY d ALONG ITS LEFT NORMAL: its ends go to where
  // the slid line meets the neighbours' lines (or straight across, where a
  // neighbour runs on in line with it).
  const slideEdge = (pts, i, d) => {
    const n = pts.length, a = pts[i], b = pts[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-9) return pts;
    const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len }, nn = { x: -u.z, z: u.x };
    const a2 = { x: a.x + nn.x * d, z: a.z + nn.z * d };
    const prev = pts[(i - 1 + n) % n], next = pts[(i + 2) % n];
    const along = (p, q) => { const l = Math.hypot(q.x - p.x, q.z - p.z) || 1; return { x: (q.x - p.x) / l, z: (q.z - p.z) / l }; };
    const na = lineMeet(a2, u, prev, along(prev, a)) || a2;
    const b2 = { x: b.x + nn.x * d, z: b.z + nn.z * d };
    const nb = lineMeet(b2, u, next, along(next, b)) || b2;
    const out = pts.slice();
    out[i] = { ...a, x: na.x, z: na.z };
    out[(i + 1) % n] = { ...b, x: nb.x, z: nb.z };
    return out;
  };
  // THE JOG CORNERS, for an edge whose neighbour runs in line with it: a
  // copy of the corner goes in beside it, every parallel array gaining the
  // moved edge's own entry (its kind, overhang and heel -- jb: "share the
  // same properties"), so the edge of no length between them is the jog
  // once the slide carries the copy across. Returns the edge's index now.
  const roofJogInline = (roof, i) => {
    const inline = (p, q, u) => { const l = Math.hypot(q.x - p.x, q.z - p.z); return l > 1e-9 && Math.abs((u.x * (q.z - p.z) - u.z * (q.x - p.x)) / l) < 1e-3; };
    const gain = (at, pt, from) => {
      roof.points.splice(at, 0, { ...roof.points[pt] });
      roof.edges.splice(at, 0, roof.edges[from]);
      roof.edgeOverhang.splice(at, 0, roof.edgeOverhang[from]);
      if (Array.isArray(roof.edgeHeelIn)) roof.edgeHeelIn.splice(at, 0, roof.edgeHeelIn[from]);
      if (Array.isArray(roof.edgeOpen)) roof.edgeOpen.splice(at, 0, roof.edgeOpen[from]);
      if (Array.isArray(roof.edgeGableWall)) roof.edgeGableWall.splice(at, 0, roof.edgeGableWall[from] ? { ...roof.edgeGableWall[from] } : null);
      if (Array.isArray(roof.edgeTrim)) roof.edgeTrim.splice(at, 0, roof.edgeTrim[from] ? JSON.parse(JSON.stringify(roof.edgeTrim[from])) : null);
      if (roof.footprint) roof.footprint.splice(at, 0, { ...roof.footprint[pt] });
    };
    let n = roof.points.length;
    const a = roof.points[i], c = roof.points[(i + 1) % n];
    const len = Math.hypot(c.x - a.x, c.z - a.z);
    if (len < 1e-9 || n < 3) return i;
    const u = { x: (c.x - a.x) / len, z: (c.z - a.z) / len };
    let edge = i;
    if (inline(roof.points[(i - 1 + n) % n], a, u)) {
      // prev, a, [a'], c: the moved edge is a' -> c, index i + 1; the jog
      // a -> a' takes the moved edge's entries.
      gain(i + 1, i, i);
      edge = i + 1;
      n += 1;
    }
    const j = (edge + 1) % n;
    if (inline(roof.points[j], roof.points[(j + 1) % n], u)) {
      // a', [c'], c, next: the jog c' -> c at index j takes the moved edge's.
      gain(j, j, edge);
    }
    return edge;
  };
  // THE TIDY: round the points in `near` (indices), take away one that sits
  // on its neighbour, doubles back, or runs straight on between two edges of
  // one kind -- the same index from every parallel array.
  const tidyRoof = (roof, near) => {
    let watch = new Set(near.map(i => roof.points[i]));
    const drop = i => {
      const n = roof.points.length;
      [roof.points[(i - 1 + n) % n], roof.points[(i + 1) % n]].forEach(p => watch.add(p));
      roof.points.splice(i, 1);
      roof.edges.splice(i, 1);
      roof.edgeOverhang.splice(i, 1);
      if (Array.isArray(roof.edgeHeelIn)) roof.edgeHeelIn = roof.edgeHeelIn.filter((_, k) => k !== i);
      if (Array.isArray(roof.edgeOpen)) roof.edgeOpen = roof.edgeOpen.filter((_, k) => k !== i);
      if (Array.isArray(roof.edgeGableWall)) roof.edgeGableWall = roof.edgeGableWall.filter((_, k) => k !== i);
      if (Array.isArray(roof.edgeTrim)) roof.edgeTrim = roof.edgeTrim.filter((_, k) => k !== i);
      if (roof.footprint) roof.footprint.splice(i, 1);
    };
    for (let guard = 0; guard < 200 && roof.points.length > 3; guard += 1) {
      const n = roof.points.length;
      let hit = -1;
      for (let i = 0; i < n && hit < 0; i += 1) {
        if (!watch.has(roof.points[i])) continue;
        const p = roof.points[(i - 1 + n) % n], c = roof.points[i], q = roof.points[(i + 1) % n];
        if (Math.hypot(q.x - c.x, q.z - c.z) < 1e-4) { hit = i; break; }
        const ax = c.x - p.x, az = c.z - p.z, bx = q.x - c.x, bz = q.z - c.z;
        const straight = Math.abs(ax * bz - az * bx) < 1e-6 * Math.max(1, Math.hypot(ax, az) * Math.hypot(bx, bz));
        if (!straight) continue;
        const back = ax * bx + az * bz < 0;
        const sameKind = roof.edges[(i - 1 + n) % n] === roof.edges[i];
        if (back || sameKind) hit = i;
      }
      if (hit < 0) break;
      drop(hit);
    }
  };
  // A ROOF PULLED ACROSS ITSELF IS TWO ROOFS (jb, 14 Nov 2026, seen on a
  // roof piece: the broken edge pulled over the far edge made "an inverted
  // shape"; ArchiCAD "would split it into 2 shapes when i finish the
  // command"). The crossing ring is cut at the crossing (splitCrossedLoop)
  // and each lobe is a roof of its own: each edge keeps its kind, overhang
  // and heel from the edge it lies along, the pitch, fascia and finish are
  // the one roof's, a dormer goes with the lobe it stands on, and the wall
  // line is worked out again from the overhangs (no footprint carried, as
  // BREAK ROOF does). The pieces take the roof's place in the list and in
  // any assembly; the roof itself is left as it stood before the drag, so
  // ONE UNDO puts it back whole. Null when the ring does not cross.
  const splitCrossedRoof = (roof, before) => {
    const G = window.DraftGeometry2D;
    const list = drawing?.roofs;
    if (!G?.splitCrossedLoop || !Array.isArray(list) || !list.includes(roof)) return null;
    const lobes = G.splitCrossedLoop(roof.points);
    if (!lobes || lobes.length < 2) return null;
    const n = roof.points.length;
    const y = roof.points[0]?.y ?? 0;
    const kinds = roof.points.map((_, k) => roofEdgeKind(roof.edges?.[k]));
    const overs = roofOverhangs(roof);
    const heels = Array.isArray(roof.edgeHeelIn) && roof.edgeHeelIn.length === n ? roof.edgeHeelIn : null;
    const opens = Array.isArray(roof.edgeOpen) && roof.edgeOpen.length === n ? roof.edgeOpen : null;
    const gws = Array.isArray(roof.edgeGableWall) && roof.edgeGableWall.length === n ? roof.edgeGableWall : null;
    const trims = Array.isArray(roof.edgeTrim) && roof.edgeTrim.length === n ? roof.edgeTrim : null;
    const gables = Array.isArray(roof.crossGables) ? roof.crossGables : [];
    const freshId = () => {
      let id = newDrawingItemId('roof');
      while (list.some(r => String(r.id) === id)) id = newDrawingItemId('roof');
      return id;
    };
    const base = JSON.parse(JSON.stringify(before));
    delete base.footprint;
    delete base.crossGables;
    const pieces = lobes.map(lobe => {
      const piece = { ...base, id: freshId(), follows: 'none',
        points: lobe.map(e => (e.made ? { x: e.pt.x, y, z: e.pt.z } : { ...e.pt })),
        edges: lobe.map(e => kinds[e.edge]),
        edgeOverhang: lobe.map(e => overs[e.edge]) };
      if (heels) piece.edgeHeelIn = lobe.map(e => heels[e.edge]);
      if (opens && lobe.some(e => opens[e.edge] === true)) piece.edgeOpen = lobe.map(e => opens[e.edge] === true);
      if (gws && lobe.some(e => gws[e.edge])) piece.edgeGableWall = lobe.map(e => (gws[e.edge] ? { ...gws[e.edge] } : null));
      else delete piece.edgeGableWall;
      if (trims && lobe.some(e => trims[e.edge])) piece.edgeTrim = lobe.map(e => (trims[e.edge] ? JSON.parse(JSON.stringify(trims[e.edge])) : null));
      else delete piece.edgeTrim;
      const own = gables.filter(g => g?.at && pointInRing(piece.points, g.at));
      if (own.length) piece.crossGables = own.map(g => ({ ...g, at: { ...g.at } }));
      return piece;
    });
    Object.keys(roof).forEach(key => { if (!(key in before)) delete roof[key]; });
    Object.assign(roof, before);
    const at = list.indexOf(roof);
    list.splice(at, 1, ...pieces);
    const groupsBefore = groups().slice();
    drawing.groups = groups().map(group => ({ ...group,
      members: (group.members || []).flatMap(m => (m.type === 'roof' && String(m.id) === String(roof.id)
        ? pieces.map(piece => ({ type: 'roof', id: piece.id })) : [m])) }));
    undoStack.push({ kind: 'assembly', undo: () => {
      const first = list.indexOf(pieces[0]);
      pieces.forEach(piece => { const k = list.indexOf(piece); if (k >= 0) list.splice(k, 1); });
      list.splice(first < 0 ? list.length : first, 0, roof);
      drawing.groups = groupsBefore;
      syncAssembly();
    } });
    return pieces;
  };
  const roofNodeAt = (roof, at, px = SELECT_GRAB_PX) => {
    const reach = px / view.scale;
    let best = null;
    roof.points.forEach((p, i) => {
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      if (d <= reach && (!best || d < best.d)) best = { i, d };
    });
    return best ? best.i : null;
  };
  const roofBefore = roof => ({ ...roof, points: roof.points.map(p => ({ ...p })),
    edges: roof.edges.slice(), edgeOverhang: roofOverhangs(roof).slice(),
    ...(Array.isArray(roof.edgeHeelIn) ? { edgeHeelIn: roof.edgeHeelIn.slice() } : {}),
    ...(Array.isArray(roof.edgeOpen) ? { edgeOpen: roof.edgeOpen.slice() } : {}),
    ...(Array.isArray(roof.edgeGableWall) ? { edgeGableWall: roof.edgeGableWall.map(e => (e ? { ...e } : null)) } : {}),
    ...(Array.isArray(roof.edgeTrim) ? { edgeTrim: roof.edgeTrim.map(e => (e ? JSON.parse(JSON.stringify(e)) : null)) } : {}),
    ...(roof.footprint ? { footprint: roof.footprint.map(p => ({ ...p })) } : {}),
    ...(roof.crossGables ? { crossGables: roof.crossGables.map(g => ({ ...g, at: { ...g.at } })) } : {}) });
  const normaliseForMove = roof => {
    roof.edges = roof.points.map((_, k) => roofEdgeKind(roof.edges?.[k]));
    roof.edgeOverhang = roofOverhangs(roof).slice();
    const { foot } = roofRings(roof);
    if (foot) roof.footprint = foot.map(p => ({ x: p.x, y: roof.points[0]?.y ?? 0, z: p.z }));
    roof.follows = 'none';
  };
  const endMove = () => {
    moveState.on = false; moveState.node = null; moveState.drag = null;
    syncMoveVerb();
    sayOnStrip('');
    paint();
  };
  const pressMove = () => {
    if (moveState.on) { endMove(); return; }
    // A PHOTO PICKED ON THE SHEET GOES IN HAND, the card's own MOVE.
    const photo = selectedPhoto();
    if (photo) {
      setRescaleOpen(false);
      traceMoving = { underlay: photo, from: null, before: null };
      sayOnStrip(`Drag ${photo.name || 'the image'} to where it belongs \u2014 ROTATE turns it, Esc to leave it.`);
      paint();
      return;
    }
    const roof = moveRoofHeld();
    if (!roof) {
      if (!selection.length) return;
      moveState.on = true; moveState.roof = null; moveState.node = null;
      syncMoveVerb();
      sayOnStrip('MOVE: drag anywhere to move what is selected -- the doors, windows and fixtures on its walls go with them. K while dragging leaves a copy behind. Esc or MOVE again ends.');
      paint();
      return;
    }
    moveState.on = true; moveState.roof = roof;
    if (moveState.node?.roof !== roof) moveState.node = null;
    syncMoveVerb();
    sayOnStrip('MOVE: drag an EDGE in or out, drag a NODE (or click one and DELETE it), or drag inside the roof to move it all. Esc or MOVE again ends.');
    paint();
  };
  const deleteRoofNode = () => {
    const { roof, list } = moveState.node || {};
    if (!roof || !list?.length) return;
    if (roof.points.length - list.length < 3) { sayOnStrip('A roof needs three corners at least.'); return; }
    const before = roofBefore(roof);
    normaliseForMove(roof);
    // A CORNER TAKEN OUT LEAVES A SLOPED EDGE (Movie, 18 Oct: "that corner
    // node i would delete to cut off the corner and match the 45 (it would be
    // a sloped eave)"): the planes stay, cut along the new edge. A node on a
    // straight run just goes. Several picked go highest index first, so the
    // ones still to go keep their places.
    list.slice().sort((a, b) => b - a).forEach(i => {
      const n0 = roof.points.length;
      const p0 = roof.points[(i - 1 + n0) % n0], c0 = roof.points[i], q0 = roof.points[(i + 1) % n0];
      const turn = Math.abs((c0.x - p0.x) * (q0.z - c0.z) - (c0.z - p0.z) * (q0.x - c0.x));
      if (turn > 1e-6) roof.edges[(i - 1 + n0) % n0] = 'sloped';
      roof.points.splice(i, 1);
      roof.edges.splice(i, 1);
      roof.edgeOverhang.splice(i, 1);
      if (Array.isArray(roof.edgeHeelIn)) roof.edgeHeelIn = roof.edgeHeelIn.filter((_, k) => k !== i);
      if (Array.isArray(roof.edgeOpen)) roof.edgeOpen = roof.edgeOpen.filter((_, k) => k !== i);
      if (Array.isArray(roof.edgeGableWall)) roof.edgeGableWall = roof.edgeGableWall.filter((_, k) => k !== i);
      if (Array.isArray(roof.edgeTrim)) roof.edgeTrim = roof.edgeTrim.filter((_, k) => k !== i);
      if (roof.footprint) roof.footprint.splice(i, 1);
    });
    undoStack.push({ kind: 'props', edits: [{ item: roof, before }] });
    moveState.node = null;
    markDirty();
    setSelection([...selection]);
    sayOnStrip(`${list.length === 1 ? 'Node' : `${list.length} nodes`} taken out: a cut corner is SLOPED -- the roof planes kept, cut along it. UNDO puts it back.`);
    paint();
  };
  if (moveButton) moveButton.addEventListener('click', pressMove);
  // ── WHAT A MOVE OF THE SELECTION CARRIES ─────────────────────────────
  //
  // ROTATE's own set, the same reasons: a FIXED assembly goes whole when any
  // of it is picked; a corner shared with a wall that stays is let go, so the
  // walls left behind keep their place; doors, windows and fixtures ride
  // their walls by offset; a stair's framing goes with it and its well is
  // carried. Every point once.
  // A MOVED ROW SPANS WALL TO WALL AGAIN: its line is run out both ways to
  // the footprint of the floor it carries, so sliding it across an L or a jog
  // lengthens it to the walls it now meets -- or shortens it, though never
  // past the first post-to-post joint, so no piece of it is driven to
  // nothing. A row that has left every footprint keeps the length it had.
  // A ROW'S END THAT STANDS SHORT OF THE WALLS STAYS SHORT (jb, 25 Nov
  // 2026: "i'd like to bring it in about 3'6 for the stair it doesn't need to
  // go all the way to the foundation"). Which of the row's two ends (lo / hi
  // along its first piece) sits inside the floor it carries, clear of every
  // edge of it by more than 3" -- read before a slide, so reclipRun leaves
  // that end where the drafter put it and runs only the other to the wall.
  const runEndsFree = run => {
    const beam = run?.[0];
    if (!beam?.start || !beam?.end) return null;
    const ux = beam.end.x - beam.start.x, uz = beam.end.z - beam.start.z, len = Math.hypot(ux, uz);
    if (len < 1e-6) return null;
    const u = { x: ux / len, z: uz / len }, o = beam.start;
    const ends = run.flatMap(b => [b.start, b.end]);
    const params = ends.map(p => (p.x - o.x) * u.x + (p.z - o.z) * u.z);
    const lo = ends[params.indexOf(Math.min(...params))], hi = ends[params.indexOf(Math.max(...params))];
    const rings = storeyBodiesOver(Number(beam.levelId)).map(b => b.outline?.points || [])
      .filter(ring => ring.length >= 3);
    const edgeGap = (ring, p) => Math.min(...ring.map((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const ex = b.x - a.x, ez = b.z - a.z, el = ex * ex + ez * ez;
      const t = el < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.z - a.z) * ez) / el));
      return Math.hypot(p.x - a.x - ex * t, p.z - a.z - ez * t);
    }));
    const free = p => rings.some(ring => pointInRing(ring, p) && edgeGap(ring, p) > 0.25);
    return { lo: free(lo), hi: free(hi) };
  };
  // A ROW ALONG ITS OWN LINE: `o` its first piece's start, `u` the way it
  // runs, each piece end's distance along it (`params`), the row's two ends
  // (`lo`, `hi`), its post-to-post joints, and where the walls of the floor
  // it carries stop it each way (`wallLo`, `wallHi`; null off every floor).
  const runGeometry = run => {
    const beam = run[0];
    const ux = beam.end.x - beam.start.x, uz = beam.end.z - beam.start.z, len = Math.hypot(ux, uz);
    if (len < 1e-6) return null;
    const u = { x: ux / len, z: uz / len };
    // A COPY: the start may be an end that is about to be set.
    const o = { x: beam.start.x, z: beam.start.z };
    const at = p => (p.x - o.x) * u.x + (p.z - o.z) * u.z;
    const ends = run.flatMap(b => [b.start, b.end]);
    const params = ends.map(at);
    const lo = Math.min(...params), hi = Math.max(...params);
    const joints = [...new Set(params.map(p => Math.round(p * 1000) / 1000))]
      .filter(p => p > lo + 1e-3 && p < hi - 1e-3);
    const out = { u, o, ends, params, lo, hi, joints, wallLo: null, wallHi: null };
    const rings = storeyBodiesOver(Number(beam.levelId)).map(b => b.outline?.points || [])
      .filter(ring => ring.length >= 3);
    // FROM A POINT OF THE ROW THAT IS OVER THE FLOOR: its middle first, then
    // out along it, so a row whose middle sits right on a wall of a jog still
    // finds the floor it crosses.
    let from = null, ring = null;
    [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9].some(t => {
      const p = lo + (hi - lo) * t;
      const pt = { x: o.x + u.x * p, z: o.z + u.z * p };
      const hit = rings.find(r => pointInRing(r, pt));
      if (hit) { from = { pt, p }; ring = hit; }
      return !!hit;
    });
    if (!ring) return out;
    const reach = sign => {
      let best = Infinity;
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const ex = b.x - a.x, ez = b.z - a.z;
        const dx = sign * u.x, dz = sign * u.z;
        const den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-12) return;
        const t = ((a.x - from.pt.x) * ez - (a.z - from.pt.z) * ex) / den;
        const s = ((a.x - from.pt.x) * dz - (a.z - from.pt.z) * dx) / den;
        if (t > 1e-9 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.min(best, t);
      });
      return best;
    };
    const back = reach(-1), fwd = reach(1);
    if (Number.isFinite(back) && Number.isFinite(fwd)) { out.wallLo = from.p - back; out.wallHi = from.p + fwd; }
    return out;
  };
  // Sets a row's end point to `to` along its line, keeping it on the line.
  const setAlongRun = (g, pt, to) => {
    const across = (pt.x - g.o.x) * -g.u.z + (pt.z - g.o.z) * g.u.x;
    pt.x = g.o.x + g.u.x * to - g.u.z * across;
    pt.z = g.o.z + g.u.z * to + g.u.x * across;
  };
  const reclipRun = (run, free = null) => {
    const g = runGeometry(run);
    if (!g || g.wallLo == null) return;
    const { params, lo, hi, joints } = g;
    const newLo = Math.min(g.wallLo, joints.length ? joints[0] - 0.5 : hi - 0.5);
    const newHi = Math.max(g.wallHi, joints.length ? joints[joints.length - 1] + 0.5 : lo + 0.5);
    g.ends.forEach((pt, i) => {
      const p = params[i];
      const to = Math.abs(p - lo) < 1e-6 ? (free?.lo ? null : newLo)
        : Math.abs(p - hi) < 1e-6 ? (free?.hi ? null : newHi) : null;
      if (to != null) setAlongRun(g, pt, to);
    });
  };
  // ── A PICKED ROW'S END PULLS IN OFF THE WALL (jb, 25 Nov 2026) ───────────
  //
  // "i'm having a hard time disconnecting the beam from the foundation
  // wall.. i'd like to bring it in about 3'6 for the stair it doesn't need to
  // go all the way to the foundation" -- "maybe once the beam is selected
  // the beam nodes seperate from any nodes which may be in the same
  // location". With a row picked its two ends wear squares, and a press on
  // one takes THAT END ONLY, never the wall corner under it: it slides along
  // the row's line, out no further than the wall and in no further than 6"
  // short of the next post-to-post joint, and catches a node lined up across
  // from it (a stair opening's corner) as the slide does. A typed length
  // after the drag puts it exactly that far from where it was.
  const pickedBeamRow = () => {
    if (!selection.length || !selection.every(e => e.type === 'beam')) return null;
    const run = beamRun(selection[0].item);
    if (!selection.every(e => run.includes(e.item))) return null;
    const g = runGeometry(run);
    if (!g) return null;
    const endAt = p => g.ends[g.params.findIndex(q => Math.abs(q - p) < 1e-6)];
    return { run, g, lo: endAt(g.lo), hi: endAt(g.hi) };
  };
  const BEAM_END_GRAB_PX = 12;
  const beamEndAt = at => {
    const row = pickedBeamRow();
    if (!row) return null;
    const here = toS(at);
    const near = pt => { const s = toS(pt); return Math.hypot(s.x - here.x, s.y - here.y); };
    const pick = ['lo', 'hi'].map(side => ({ side, d: near(row[side]) }))
      .filter(c => c.d <= BEAM_END_GRAB_PX).sort((a, b) => a.d - b.d)[0];
    if (!pick) return null;
    const { g } = row, side = pick.side;
    const inner = side === 'lo'
      ? (g.joints.length ? g.joints[0] : g.hi) - 0.5
      : (g.joints.length ? g.joints[g.joints.length - 1] : g.lo) + 0.5;
    const outer = side === 'lo' ? (g.wallLo ?? g.lo) : (g.wallHi ?? g.hi);
    const pt = row[side];
    return { run: row.run, g, side, pt, from: side === 'lo' ? g.lo : g.hi,
      across: (pt.x - g.o.x) * -g.u.z + (pt.z - g.o.z) * g.u.x,
      min: Math.min(inner, outer), max: Math.max(inner, outer) };
  };
  // Where the grabbed end goes for the hand at `raw`: along the row only,
  // between its limits, caught by a node lined up across from it. Sets
  // md.lit for the ring.
  const beamEndDragTo = (md, raw) => {
    const { g } = md;
    let p = md.from + (raw.x - md.grab.x) * g.u.x + (raw.z - md.grab.z) * g.u.z;
    md.lit = null;
    if (snapLive()) {
      md.magnet ||= beamSlideMagnet(md.run.flatMap(b => [b.start, b.end]));
      const slack = 10;
      let best = null;
      md.magnet.nodes.forEach(v => {
        const rx = v.x - g.o.x, rz = v.z - g.o.z;
        const off = Math.abs(rx * -g.u.z + rz * g.u.x - md.across);
        if (off > slack) return;
        const gap = rx * g.u.x + rz * g.u.z - p;
        const share = catchShare(Math.abs(gap), NODE_REACH);
        if (share < Infinity && (!best || share < best.share)) best = { share, gap, v };
      });
      if (best) {
        p += best.gap;
        md.lit = { pt: { x: best.v.x, y: 0, z: best.v.z }, corner: best.v, node: true };
      }
    }
    p = Math.max(md.min, Math.min(md.max, p));
    setAlongRun(g, md.pt, p);
  };
  // ── THE FLOOR STEPS UP WHEN A MOVED BEAM LENGTHENS ITS SPAN ──────────────
  //
  // Movie, 19 Oct: "allow the user to INCREASE the thickness of the floor if
  // the span is increased past acceptable span, and would be 31 feet max space
  // for OWJ, they can span further, but the floor will stay at the same
  // thickness (24" 23.25" plus 3/4" sheathin)" -- and asked whether the
  // deeper floor raises the house: "yes the whole house will need to increase
  // height ... to maintain floor to ceiling heights which should be
  // maintained, if it is a crawl space under the main floor (if it is less
  // than 8ft height foundation) THAT ceiling height can be decreased".
  //
  // So after a beam row is moved or deleted, each OWJ floor it carries is
  // measured bay by bay, and one whose longest bay is past what its joist
  // reaches takes the shallowest row of build-house's own table that does --
  // 16" o.c. first, 12" the last resort, never past 23-1/4". The storey stack
  // is built from these numbers, so every storey above rises by the
  // difference and keeps its ceiling; over a crawl space the pour gives the
  // difference up instead, so the floor deepens down into it. Past the table
  // the floor stays at 23-1/4" @ 12" and the bay is marked (paintJoistCallouts).
  //
  // A floor is never stepped DOWN here: a beam moved to shorten a span leaves
  // the depth the drafter or an earlier step chose. Answers the 'props' edits
  // it made, for the gesture's own undo, and a line for the strip.
  const CRAWL_SPACE_POUR_FT = 8;
  const stepUpJoists = framingLevelId => {
    const B = window.DraftBuildHouse, LA = window.DraftLevelAssembly;
    if (!drawing || !B?.joistBays || !B?.owjFor || !LA) return { edits: [], said: [] };
    const beamsHere = (drawing.beams || []).filter(b => Number(b.levelId) === Number(framingLevelId) && b.start && b.end);
    const spanOf = new Map();
    storeyBodiesOver(Number(framingLevelId)).forEach(({ outline, storeyId }) => {
      const bays = B.joistBays(outline.points.map(p => ({ x: p.x, z: p.z })), { beams: beamsHere });
      if (bays) spanOf.set(storeyId, Math.max(spanOf.get(storeyId) || 0, bays.spanFt));
    });
    const edits = [], said = [];
    const tableSpan = (depthIn, ocIn) => (B.OWJ_SPANS || [])
      .find(row => Math.abs(row.depthIn - depthIn) < 1e-6)?.spanFt?.[ocIn];
    spanOf.forEach((span, storeyId) => {
      const asm = LA.levelAssemblyFor(drawing.levelAssemblies, storeyId);
      if (asm.joistType !== 'owj') return;
      const reach = tableSpan(asm.joistDepthIn, asm.joistSpacingIn);
      if (Number.isFinite(reach) && span <= reach + 1e-6) return;
      const want = B.owjFor(span, { minDepthIn: asm.joistDepthIn });
      if (Math.abs(want.depthIn - asm.joistDepthIn) < 1e-6 && Math.abs(want.ocIn - asm.joistSpacingIn) < 1e-6) return;
      drawing.levelAssemblies = drawing.levelAssemblies || {};
      const rec = drawing.levelAssemblies[storeyId] || (drawing.levelAssemblies[storeyId] = {});
      edits.push({ item: rec, before: { ...rec } });
      const deeperFt = (want.depthIn - asm.joistDepthIn) / 12;
      rec.joistType = 'owj';
      rec.joistDepthIn = want.depthIn;
      rec.joistSpacingIn = want.ocIn;
      // THE CRAWL SPACE TAKES IT, not the house: the floor carried straight
      // off a foundation poured under 8 ft deepens down into the crawl, so
      // the footing stays where it was. A BALLOON / LEDGER floor adds no
      // depth to begin with and has nothing to give.
      let crawl = false;
      if (Number(framingLevelId) === FOUNDATION_LEVEL_ID && deeperFt > 0 && asm.framing !== 'balloon') {
        const fdn = LA.levelAssemblyFor(drawing.levelAssemblies, FOUNDATION_LEVEL_ID);
        if (fdn.wallHeightFt - LA.SILL_PLATE_IN / 12 < CRAWL_SPACE_POUR_FT - 1e-6) {
          const fRec = drawing.levelAssemblies[FOUNDATION_LEVEL_ID]
            || (drawing.levelAssemblies[FOUNDATION_LEVEL_ID] = {});
          edits.push({ item: fRec, before: { ...fRec } });
          fRec.wallHeightFt = fdn.wallHeightFt - deeperFt;
          crawl = true;
        }
      }
      const level = (drawing.levels || []).find(l => Number(l.id) === Number(storeyId));
      said.push(`${level?.name || 'FLOOR'} OWJ ${B.inchesLabel(want.depthIn)} @ ${want.ocIn}" O.C. for the ${feetLabel(span)} span`
        + (want.fits ? '' : ' -- PAST THE TABLE: REQUIRES ENGINEERING')
        + (deeperFt > 0 ? (crawl ? '; the crawl space gives up the depth' : '; the house above rises to keep its ceilings') : ''));
    });
    return { edits, said };
  };
  // The selection with every FIXED assembly it touches held whole.
  // And every picked stair's stack (jb, 14 Nov 2026: stairs on the floors
  // above and below that it overlaps move with it).
  const selectionEntries = () => {
    const entries = selection.slice();
    selection.forEach(entry => {
      const unit = groupOf(entry);
      if (unit?.fixed !== true) return;
      itemsOfGroup(unit).forEach(w => { if (!entries.some(e => e.item === w.item)) entries.push(w); });
    });
    return withStairStacks(entries);
  };
  // Every point those entries carry: read by the move, and by the hover
  // glow before it, which must not detach anything.
  const carriedPoints = entries => {
    const chosen = new Set(entries.map(entry => entry.item));
    return [...new Set([
      ...entries.flatMap(rotatePointsOf),
      ...entries.filter(e => e.type === 'roof').flatMap(({ item }) => (item.crossGables || []).map(g => g.at)),
      ...entries.filter(e => e.type === 'stair').flatMap(({ item }) => {
        const f = stairFramingOf(item);
        return [...f.beams.flatMap(b => [b.start, b.end]), ...f.columns.map(c => c.point)];
      }),
      // A BEAM'S POSTS RIDE WITH IT (Movie, 19 Oct: "move the BEAM manually
      // so that all the columns follow"), the ones a beam staying behind
      // also stands on excepted.
      ...entries.filter(e => e.type === 'beam').flatMap(({ item }) =>
        columnsOnBeam(item, (drawing.beams || []).filter(b => !chosen.has(b))).map(c => c.point)),
    ])].filter(pt => Number.isFinite(pt?.x) && Number.isFinite(pt?.z));
  };
  // THE POINT A MOVE TAKES HOLD OF (Movie, 25 Oct: "i'd like to pick the
  // point where i scroll over, the 'node or intersection' is given a
  // CIRCLE, if there is a CIRCLE and i click the circle it click on the
  // exact intersection or node and allow me to place that node EXACTLY onto
  // another intersection or node in the same way" -- after "i'd like to
  // snap the inside corner of the WC and move it to the inside corner where
  // the 2x6 wall meets the 2x4 wall ... i get it off a little each time").
  // A press used to take hold wherever it fell, a few inches off the corner
  // he aimed at, and the move carried that miss to the corner it landed on;
  // and the WC's inside FACE corners were never among the points a move
  // seeks with. Now: every point the selection carries, and the face corners
  // of its walls -- inside and outside -- within a node's reach of the hand
  // (2", 4 to 30 px: the one snapping rule, Movie 26 Oct); the press takes
  // that exact point, and the hand's catch then lands it exactly on the node
  // or face corner it is dropped on.
  const moveGrabPoints = () => {
    const entries = selectionEntries();
    const pts = carriedPoints(entries).map(v => ({ x: v.x, z: v.z, node: true }));
    // A HOLOGRAM IS TAKEN BY ITS CORNERS -- on SITE, its lot's (Movie, 28 Oct).
    // A SUITE BY THE ENDS OF ITS COLOURED LINES (jb, 26 Dec 2026), clear of
    // its own walls; what they land is the corner (suiteLineTips).
    entries.filter(e => e.type === 'hologram').forEach(({ item }) => {
      const tips = suiteLineTips(item);
      if (tips.length) tips.forEach(t => pts.push({ x: t.point.x, z: t.point.z, node: true, corner: t.corner }));
      else hologramCorners(item).forEach(v => pts.push({ x: v.x, z: v.z, node: true }));
    });
    // A STAIR BY ITS OUTLINE'S CORNERS, any shape (jb, 15 Nov 2026).
    entries.filter(e => e.type === 'stair').forEach(({ item }) => stairCorners(item)
      .forEach(v => pts.push({ x: v.x, z: v.z, node: true })));
    // AN ELEVATOR BY ITS SHAFT'S CORNERS, outside or in (jb, 24 Dec 2026).
    entries.filter(e => e.type === 'elevator').forEach(({ item }) => window.ModelElevators.corners(item)
      .forEach(v => pts.push({ x: v.x, z: v.z, node: true })));
    const G = window.DraftGeometry2D;
    const ws = entries.filter(e => e.type === 'wall').map(e => e.item);
    if (G?.wallFaceCorners && ws.length) {
      G.wallFaceCorners(ws, openingThicknessFt()).forEach(c => pts.push({ x: c.x, z: c.z, node: false }));
    }
    return pts;
  };
  const moveGrabAt = at => {
    // A picked pointer note's ends are not the whole note's grab.
    if (!at || !selection.length || pickedPointerNote()) return null;
    const node = reachFt(NODE_REACH), tip = Math.max(node, SUITE_TIP_GRAB_PX / view.scale);
    let best = null;
    moveGrabPoints().forEach(p => {
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      const r = p.corner ? tip : node;
      // PLAIN NEAREST; a node beats a face corner only at the same distance.
      if (d <= r && (!best || d < best.d - 1e-9 || (Math.abs(d - best.d) < 1e-9 && p.node && !best.p.node))) best = { d, p };
    });
    return best ? best.p : null;
  };
  // ── A COLUMN RIDES ITS BEAM (jb, 25 Nov 2026) ─────────────────────────
  //
  // "when a guy drags a column can you force it to follow the beam, and
  // also move any footings, or columns above or below that column". The
  // plan jb said go to:
  //   - a column on a beam slides ALONG that beam only, between its ends;
  //   - a beam that STOPS on the column has that end ride with it, so the
  //     beam grows or shortens (never under a foot);
  //   - a column under two beams that cross (a corner, a tee) stays put --
  //     ALT on the press drags it free, as ALT drags any column free;
  //   - with LEVEL LOCK on (the default, drawing.beamLock), every column
  //     within 3" of the same spot on the other levels and views goes the
  //     same distance -- the FOUNDATION one, so its pad, too -- and the
  //     beams that stop on those go with them the same way;
  //   - one UNDO puts all of it back (the move's own step holds every
  //     point it carried).
  // Only when the selection is columns and nothing else; a column moved
  // along with walls or a beam moves as it always did.
  const COLUMN_STACK_FT = 0.25;
  const BEAM_MIN_FT = 1;
  const columnSlideOf = entries => {
    if (!entries.length || !entries.every(e => e.type === 'column' && e.item?.point)) return null;
    const picked = entries.map(e => e.item);
    const free = stairStackAlone; // ALT held on the press
    const G = window.DraftGeometry2D;
    const allBeams = (drawing?.beams || []).filter(b => b.start && b.end);
    const sameSheet = (b, c) => Number(b.levelId) === Number(c.levelId) && (b.view || 'plan') === (c.view || 'plan');
    const hostsOf = c => allBeams.filter(b => sameSheet(b, c) && G.pointToSegment(c.point, b).d <= COLUMN_ON_BEAM_FT);
    const dirOf = b => {
      const ux = b.end.x - b.start.x, uz = b.end.z - b.start.z, len = Math.hypot(ux, uz);
      return len > 1e-6 ? { x: ux / len, z: uz / len } : null;
    };
    const parallel = (a, b) => Math.abs(a.x * b.z - a.z * b.x) < 1e-3;
    // THE STACK: the same spot on every other level and view, while locked.
    const stack = [];
    if (drawing?.beamLock !== false) {
      // ONE POST PER SHEET: where a picked column already stands on o's
      // level and view, o is not the stack's -- it is the one the pick was
      // laid on. A pasted stack lands on its original; dragged off, the
      // copies go and the originals stay (jb, 25 Nov 2026).
      const sheetOf = c => `${Number(c.levelId)}|${c.view || 'plan'}`;
      const pickedSheets = new Set(picked.map(sheetOf));
      picked.forEach(c => (drawing.columns || []).forEach(o => {
        if (!o.point || picked.includes(o) || stack.includes(o)) return;
        if (pickedSheets.has(sheetOf(o))) return;
        if (Math.hypot(o.point.x - c.point.x, o.point.z - c.point.z) <= COLUMN_STACK_FT) stack.push(o);
      }));
    }
    const out = { stack, points: stack.map(c => c.point), across: null, range: null, pinned: false, levels: [] };
    if (free) return out;
    // ONE WAY FOR THEM ALL, or no slide: every picked column on a beam, and
    // every one of those beams on the same line direction.
    let u = null, loose = false;
    for (const c of picked) {
      const hosts = hostsOf(c);
      if (!hosts.length) { loose = true; continue; }
      for (const b of hosts) {
        const d = dirOf(b);
        if (!d) continue;
        if (!u) u = d;
        else if (!parallel(u, d)) { out.pinned = true; break; }
      }
      if (out.pinned) break;
    }
    if (out.pinned) {
      out.across = { x: 0, z: 0 };
      out.say = `This column carries ${picked.length === 1 ? '2 beams' : 'beams both ways'} -- hold ALT as you press to drag it free.`;
      return out;
    }
    if (!u || loose) return out; // not on a beam: free, as before
    out.across = u;
    let lo = -Infinity, hi = Infinity;
    const at = p => p.x * u.x + p.z * u.z;
    const carried = new Set();
    [...picked, ...stack].forEach(c => {
      const p = at(c.point);
      allBeams.filter(b => sameSheet(b, c) && G.pointToSegment(c.point, b).d <= COLUMN_ON_BEAM_FT).forEach(b => {
        const d = dirOf(b);
        if (!d || !parallel(u, d)) return;
        const near = q => Math.hypot(q.x - c.point.x, q.z - c.point.z) <= COLUMN_STACK_FT;
        const rides = near(b.start) ? 'start' : near(b.end) ? 'end' : null;
        if (rides) {
          // THE END RIDES; the beam keeps a foot at least.
          carried.add(b[rides]);
          const other = at(b[rides === 'start' ? 'end' : 'start']);
          if (other < p) lo = Math.max(lo, other + BEAM_MIN_FT - p);
          else hi = Math.min(hi, other - BEAM_MIN_FT - p);
          if (!out.levels.includes(Number(b.levelId))) out.levels.push(Number(b.levelId));
        } else if (picked.includes(c)) {
          // ON IT MID-SPAN: it stays between the beam's ends.
          const a = at(b.start), z = at(b.end);
          lo = Math.max(lo, Math.min(a, z) - p);
          hi = Math.min(hi, Math.max(a, z) - p);
        }
      });
    });
    out.points.push(...carried);
    out.range = { lo: Math.min(lo, 0), hi: Math.max(hi, 0) };
    return out;
  };
  // A MOVE HELD TO A LINE: a beam row across itself, a column along its
  // beam (clamped to the beam's ends), a pinned column not at all.
  const alongLine = (set, dx, dz) => {
    const u = set?.across;
    if (!u) return { dx, dz };
    let k = dx * u.x + dz * u.z;
    if (set.range) k = Math.max(set.range.lo, Math.min(set.range.hi, k));
    return { dx: u.x * k, dz: u.z * k };
  };
  const selectionMoveSet = () => {
    const entries = selectionEntries();
    const chosen = new Set(entries.map(entry => entry.item));
    const keep = (drawing.walls || []).filter(wall => !chosen.has(wall));
    const held = new Set(keep.flatMap(wall => [wall.start, wall.end]));
    // ONE ASSEMBLY ON ITS WINDOW TRACK (anchorSlide): its two anchors stay on
    // the outside walls, which stretch, and the move runs along the track.
    const owners = [...new Set(entries.map(entry => groupOf(entry)))];
    const slide = owners.length === 1 && owners[0] ? anchorSlide(owners[0]) : null;
    const pinned = new Set(slide ? anchorsOf(owners[0]).map(a => a.vtx) : []);
    const detached = [];
    entries.forEach(({ type, item }) => {
      if (type === 'roomtag' && roomShapeOf(item)) {
        // A ROOM SHAPE MOVED OFF WALLS THAT STAY LETS GO OF THEM (Movie, 25
        // Oct: "the bathroom floor acting weird"), as a turn does: a corner
        // linked to a wall left behind was pulled back to it on the next
        // paint while its unlinked neighbours went, and the WC's floor tore
        // into a band. A corner on a wall that moves too keeps its link.
        item.points.forEach((pt, index) => {
          if (!pt.link || chosen.has(linkWall(pt))) return;
          detached.push({ wall: item.points, key: index, orig: pt });
          item.points[index] = { x: pt.x, z: pt.z };
        });
        return;
      }
      if (type !== 'wall') return;
      ['start', 'end'].forEach(key => {
        if (!held.has(item[key]) || pinned.has(item[key])) return;
        const orig = item[key];
        detached.push({ wall: item, key, orig });
        item[key] = { ...orig };
      });
    });
    const colSlide = columnSlideOf(entries);
    const points = [...new Set([...carriedPoints(entries), ...(colSlide ? colSlide.points : [])])]
      .filter(pt => Number.isFinite(pt?.x) && Number.isFinite(pt?.z));
    // A LONE BEAM SLIDES ACROSS ITSELF ONLY -- "move beams up or down (in
    // this situation but if positioned the other direction from side to
    // side)" -- and its ends find the walls again wherever it lands.
    const lone = entries.length && entries.every(e => e.type === 'beam')
      && entries.every(e => beamRun(entries[0].item).includes(e.item)) ? entries[0].item : null;
    const across = lone && lone.start && lone.end ? (() => {
      const ux = lone.end.x - lone.start.x, uz = lone.end.z - lone.start.z, len = Math.hypot(ux, uz);
      return len > 1e-6 ? { x: -uz / len, z: ux / len } : null;
    })() : null;
    // THE ROW'S LINE AS IT STANDS AT THE PRESS, for beamSlideSeek: a point
    // on it, its run and across units, and how far along it the pieces go.
    const beamLine = across ? (() => {
      const s = { x: lone.start.x, z: lone.start.z }, u = { x: across.z, z: -across.x };
      const ts = entries.flatMap(e => [e.item.start, e.item.end]).filter(Boolean)
        .map(p => (p.x - s.x) * u.x + (p.z - s.z) * u.z);
      return { s, u, n: across, lo: Math.min(...ts), hi: Math.max(...ts) };
    })() : null;
    const wells = entries.filter(e => e.type === 'stair').map(({ item }) => stairWellOf(item))
      .filter(w => w.hole && !w.shared).map(w => ({ hole: w.hole, points: w.hole.points }));
    return { points, detached, wells, run: across ? entries.map(e => e.item) : null,
      across: across || colSlide?.across || null, range: colSlide?.range || null, slide, beamLine,
      runFree: across ? runEndsFree(entries.map(e => e.item)) : null,
      column: colSlide,
      stairs: entries.filter(e => e.type === 'stair').map(e => e.item),
      // ITS OUTLINE AS IT STOOD, for stairSeek: corners and edges onto
      // nodes, T corners and wall faces (jb, 15 Nov 2026).
      // AND AN ELEVATOR'S (jb, 24 Dec 2026), the same way.
      stairOutlines: [...entries.filter(e => e.type === 'stair').map(e => stairOutlineOf(e.item)),
        ...entries.filter(e => e.type === 'elevator').map(e => window.ModelElevators.outline(e.item))],
      holos: entries.filter(e => e.type === 'hologram').map(e => e.item),
      // THE FIXTURES IN HAND WHOSE WALL STAYS go with it as a block (jb, 1
      // Dec 2026), lifted off their walls and landed again on the release.
      fixtureCarry: selectionFixtureCarry(entries),
      before: [...points.map(vtx => ({ vtx, x: vtx.x, z: vtx.z,
        ...(vtx.offX !== undefined ? { offX: vtx.offX, offZ: vtx.offZ } : {}) })),
        // A HOLOGRAM MOVES BY ITS OWN x AND z -- its offset on this drawing,
        // not a point on it -- so it rides the move and its undo, and the
        // magnet, which reads this list for corners to catch, passes it by.
        ...entries.filter(e => e.type === 'hologram').map(({ item }) => {
          item.x = Number(item.x) || 0; item.z = Number(item.z) || 0;
          return { vtx: item, x: item.x, z: item.z, holo: true };
        })] };
  };
  // WHAT A MOVE'S RELEASE WORKS OUT AGAIN for where the pieces now are: a
  // moved beam row re-asks its floor's span (stepUpJoists -- the deeper floor
  // and the move are one gesture and go back with one UNDO), and a moved
  // stair is framed again where it landed (reframeStair). The undo steps for
  // both, after the move's own, and the strip's word on them. Shared by the
  // drag's release and by a typed length that finishes it.
  const settleSelectionMove = set => {
    // A COLUMN THAT CARRIED A BEAM'S END re-asks that floor's span too.
    const runLevel = set.run ? set.run[0].levelId : set.column?.levels?.length ? set.column.levels[0] : null;
    const stepped = runLevel != null ? stepUpJoists(runLevel) : { edits: [], said: [] };
    const carrying = set.run && !set.run.some(beam => beam.stairId);
    const reframed = [...(set.stairs || []).map(reframeStair),
      ...(carrying ? reframeStairsOn([Number(set.run[0].levelId)], set.stairs || []) : [])];
    const framedSaid = stairFramingSaid(reframed);
    // A STAIR'S WELL MOVED ON ITS OWN keeps where it was put (model/11).
    const heldWells = holdMovedWells(set.before);
    return {
      steps: [...(stepped.edits.length ? [{ kind: 'props', edits: stepped.edits }] : []),
        ...reframed.flatMap(r => r.steps), ...(heldWells ? [heldWells] : [])],
      said: `${stepped.said.length ? ` ${stepped.said.join('. ')}.` : ''}${framedSaid}`,
    };
  };
  // ── STRETCH (Movie, 20 Oct) ──────────────────────────────────────────
  //
  // "use it with the RECTAGULAR SELECT, so if they choose STRETCH
  // automatically also glow the SELECT button and bring up the rectagle
  // select ... let him just press for each corner" -- then "click on the edge
  // node of the existing suite and pull it up to te line, and all the
  // ASSEMBLED units with even a small part withint the rectabgle should be
  // FULLY dragged along 'in tact'". And his answers: doors and windows on a
  // stretched wall "keep em put", measured from the end that stays; a suite
  // hologram the box touches moves whole.
  //
  // FOUR PRESSES: two corners of a crossing box, a base point, and where the
  // base point goes (the magnet, the T-square and a typed length all work on
  // that last one, as on a wall). Then:
  //   - every point INSIDE the box moves, once -- a wall corner is one point
  //     shared by the walls that meet there, so the walls crossing the box
  //     edge stretch and the ones wholly inside move;
  //   - an ASSEMBLY any part of which the box touches moves whole, and so do
  //     a stair, a column, a tag and a note;
  //   - a SUITE hologram the box touches moves whole;
  //   - a door, window or fixture on a stretched wall keeps its distance from
  //     the end that stays -- one inside the box rides the end that moves;
  //   - one UNDO puts it all back.
  const STRETCH_WHOLE = new Set(['stair', 'column', 'roomtag', 'note']);
  const stretchBox = () => {
    const { a, b } = stretchState;
    if (!a || !b) return null;
    return { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z) };
  };
  const inBox = (box, pt) => !!pt && pt.x >= box.minX && pt.x <= box.maxX && pt.z >= box.minZ && pt.z <= box.maxZ;
  // A SHAPE THE BOX TOUCHES: a corner inside, or an edge across one of its own.
  const boxTouches = (box, parts, open) => {
    const corners = [{ x: box.minX, z: box.minZ }, { x: box.maxX, z: box.minZ }, { x: box.maxX, z: box.maxZ }, { x: box.minX, z: box.maxZ }];
    const d = (u, v, w) => (v.x - u.x) * (w.z - u.z) - (v.z - u.z) * (w.x - u.x);
    const cross = (p, q, r, t) => ((d(r, t, p) > 0) !== (d(r, t, q) > 0)) && ((d(p, q, r) > 0) !== (d(p, q, t) > 0));
    return parts.some(pts => {
      const ring = (pts || []).filter(Boolean);
      if (ring.some(p => inBox(box, p))) return true;
      const n = open ? ring.length - 1 : ring.length;
      for (let i = 0; i < n; i += 1) {
        const u = ring[i], v = ring[(i + 1) % ring.length];
        if (corners.some((r, k) => cross(u, v, r, corners[(k + 1) % 4]))) return true;
      }
      return false;
    });
  };
  // WHAT A BOX WILL MOVE, worked out without moving anything -- read by the
  // ghost while the destination is chosen and by the stretch itself.
  const stretchPlan = box => {
    const was = selectFilter;
    let shapesHere;
    try { selectFilter = 'all'; shapesHere = boxShapes(false); } finally { selectFilter = was; }
    const points = new Set();
    const whole = new Set();
    const addAll = entry => rotatePointsOf(entry).forEach(p => points.add(p));
    const doneGroups = new Set();
    shapesHere.forEach(({ type, item, parts, open }) => {
      if (type === 'fenestration' || type === 'fixture') return;
      const entry = { type, item };
      const unit = groupOf(entry);
      if (unit) {
        if (doneGroups.has(unit)) return;
        const members = itemsOfGroup(unit);
        const touched = members.some(m => {
          const shape = shapesHere.find(sh => sh.item === m.item);
          return shape && boxTouches(box, shape.parts, shape.open);
        });
        if (!touched) return;
        doneGroups.add(unit);
        members.forEach(m => { whole.add(m.item); addAll(m); });
        return;
      }
      if (STRETCH_WHOLE.has(type)) {
        if (boxTouches(box, parts, open)) { whole.add(item); addAll(entry); }
        return;
      }
      rotatePointsOf(entry).forEach(p => { if (inBox(box, p)) points.add(p); });
    });
    // A HAND DIMENSION's ends inside the box go with what they measure.
    dimensions().filter(dim => dim.auto !== true).forEach(dim => {
      [dim.start, dim.end].forEach(p => { if (p && inBox(box, p)) points.add(p); });
    });
    const valid = [...points].filter(pt => Number.isFinite(pt?.x) && Number.isFinite(pt?.z));
    const holos = holograms().filter(holo => !holoOut(holo) && H()
      && boxTouches(box, H().placed(holo, H().parts(holo).existing.walls || [])
        .filter(w => w?.start && w?.end && Number(w.levelId) === Number(activeLevelId()))
        .map(w => [w.start, w.end]), true));
    return { points: new Set(valid), whole, holos };
  };
  // Where the base point goes: the magnet's catch, then square to the base
  // under the T-square.
  const stretchDestination = at => {
    const base = stretchState.base;
    let to = drawSnap(at).pt || at;
    if (base && tsquareLive()) {
      to = Math.abs(to.x - base.x) >= Math.abs(to.z - base.z) ? { x: to.x, z: base.z } : { x: base.x, z: to.z };
    }
    return { x: to.x, z: to.z };
  };
  // A DOOR, WINDOW OR FIXTURE ON A WALL ONE END OF WHICH MOVED keeps its
  // distance from the end it belongs to: the end that stays, or the end that
  // moves when the opening itself is inside the box.
  const stretchOffsets = (box, points, dx, dz) => {
    const edits = [];
    const G = window.DraftGeometry2D;
    (drawing.walls || []).forEach(wall => {
      const sMoves = points.has(wall.start), eMoves = points.has(wall.end);
      if (sMoves === eMoves) return;
      const oldLen = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      const s2 = sMoves ? { x: wall.start.x + dx, z: wall.start.z + dz } : wall.start;
      const e2 = eMoves ? { x: wall.end.x + dx, z: wall.end.z + dz } : wall.end;
      const newLen = Math.hypot(e2.x - s2.x, e2.z - s2.z);
      const centreOf = offset => ({ x: wall.start.x + (wall.end.x - wall.start.x) * (offset / (oldLen || 1)),
        z: wall.start.z + (wall.end.z - wall.start.z) * (offset / (oldLen || 1)) });
      const onIt = [...(drawing.fenestrations || []), ...(drawing.fixtures || [])]
        .filter(o => String(o.wallId) === String(wall.id) && Number.isFinite(Number(o.offset)));
      onIt.forEach(o => {
        const offset = Number(o.offset);
        const rides = inBox(box, centreOf(offset)) ? (sMoves ? 'start' : 'end') : (sMoves ? 'end' : 'start');
        const next = rides === 'end' ? newLen - (oldLen - offset) : offset;
        if (Math.abs(next - offset) > 1e-9) edits.push({ item: o, before: { ...o }, offset: next });
      });
    });
    return edits;
  };
  const stretchApply = (dx, dz) => {
    const box = stretchBox();
    stretchState = { a: null, b: null, base: null };
    if (!box || Math.hypot(dx, dz) < 1e-6) { paint(); return; }
    const plan = stretchPlan(box);
    if (!plan.points.size && !plan.holos.length) {
      sayOnStrip('STRETCH: nothing in that box to stretch.');
      setTool(RESTING_TOOL);
      paint();
      return;
    }
    const offsets = stretchOffsets(box, plan.points, dx, dz);
    const points = [...plan.points];
    const before = points.map(vtx => ({ vtx, x: vtx.x, z: vtx.z,
      ...(vtx.offX !== undefined ? { offX: vtx.offX, offZ: vtx.offZ } : {}) }));
    const stairsMoved = (drawing.stairs || []).filter(st => plan.whole.has(st));
    const wells = stairsMoved.map(stairWellOf).filter(w => w.hole && !w.shared)
      .map(w => ({ hole: w.hole, points: w.hole.points }));
    points.forEach(p => { p.x += dx; p.z += dz; });
    wells.forEach(w => { w.hole.points = w.points.map(p => ({ ...p, x: p.x + dx, z: p.z + dz })); });
    points.forEach(relinkVertex);
    const props = [];
    offsets.forEach(({ item, before: was, offset }) => { props.push({ item, before: was }); item.offset = offset; });
    plan.holos.forEach(holo => {
      props.push({ item: holo, before: { ...holo } });
      holo.x = (Number(holo.x) || 0) + dx;
      holo.z = (Number(holo.z) || 0) + dz;
    });
    const settled = settleSelectionMove({ run: null, stairs: stairsMoved });
    const stretchStep = foldRedim({ kind: 'rotate', before, detached: [], wells });
    const heldWells = holdMovedWells(before);
    const steps = [stretchStep,
      ...(props.length ? [{ kind: 'props', edits: props }] : []), ...settled.steps, ...(heldWells ? [heldWells] : [])];
    undoStack.push(steps.length > 1 ? { kind: 'batch', steps } : steps[0]);
    markDirty();
    setTool(RESTING_TOOL);
    const stretched = (drawing.walls || []).filter(w => plan.points.has(w.start) !== plan.points.has(w.end)).length;
    const parts = [stretched && `${stretched} wall${stretched === 1 ? '' : 's'} stretched`,
      plan.holos.length && `${plan.holos.length} suite${plan.holos.length === 1 ? '' : 's'} moved`].filter(Boolean);
    sayOnStrip(`STRETCHED ${feetLabel(Math.hypot(dx, dz))}${parts.length ? ` -- ${parts.join(', ')}` : ''}.${settled.said} UNDO puts it back.`);
    paint();
  };
  // The press, in its four steps.
  const stretchPress = at => {
    const st = stretchState;
    if (!st.a) {
      stretchState = { a: { x: at.x, z: at.z }, b: null, base: null };
      sayOnStrip('STRETCH: now press the opposite corner of the box.');
    } else if (!st.b) {
      if (Math.abs(at.x - st.a.x) * view.scale < 4 || Math.abs(at.z - st.a.z) * view.scale < 4) {
        sayOnStrip('STRETCH: that box has no size -- press the opposite corner.');
        return;
      }
      st.b = { x: at.x, z: at.z };
      const plan = stretchPlan(stretchBox());
      sayOnStrip(plan.points.size || plan.holos.length
        ? 'STRETCH: press the BASE POINT -- a corner it should pull by.'
        : 'STRETCH: nothing in that box yet. Press the base point anyway, or Esc to start over.');
    } else if (!st.base) {
      const p = drawSnap(at).pt || at;
      st.base = { x: p.x, z: p.z };
      sayOnStrip('STRETCH: press where it goes -- or type a length and ENTER. Esc starts over.');
    } else {
      const to = stretchDestination(at);
      stretchApply(to.x - st.base.x, to.z - st.base.z);
      return;
    }
    stripRefresh();
    paint();
  };
  // A TYPED LENGTH FINISHES IT, along the way the cursor points from the base.
  function stretchTypable() {
    return activeTool === 'stretch' && !!stretchState?.base && !!cursorWorld;
  }
  const stretchByTyped = () => {
    const parsed = readLength(lengthBox.value);
    if (!parsed.ok) { sayOnStrip(parsed.error); return; }
    const base = stretchState.base;
    const to = stretchDestination(cursorWorld);
    const ux = to.x - base.x, uz = to.z - base.z, len = Math.hypot(ux, uz);
    if (len < 1e-9) { sayOnStrip('STRETCH: point the cursor the way it goes, then type the length.'); return; }
    const feet = parsed.inches / 12;
    lengthBox.value = '';
    lengthBox.blur();
    stretchApply(ux / len * feet, uz / len * feet);
  };
  // A HOLOGRAM LIT FROM ITS LIST ROW, as one picked is lit, a little lighter.
  function paintHologramHover() {
    if (!hologramHover || !holograms().includes(hologramHover)) return;
    ctx.save();
    ctx.strokeStyle = selectInk();
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    hologramWallsHere(hologramHover).forEach(w => {
      const a = toS(w.start), b = toS(w.end);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    });
    ctx.restore();
  }
  // THE BOX, THE BASE POINT AND A GHOST OF WHERE IT ALL GOES.
  function paintStretch() {
    if (activeTool !== 'stretch' || !stretchState?.a) return;
    const st = stretchState;
    const far = st.b || cursorWorld;
    if (!far) return;
    ctx.save();
    const a = toS(st.a), b = toS(far);
    ctx.strokeStyle = skin['draw-selected-cross'];
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    ctx.setLineDash([]);
    if (st.b) {
      const box = stretchBox();
      const plan = stretchPlan(box);
      const to = st.base && cursorWorld ? stretchDestination(cursorWorld) : null;
      const dx = to ? to.x - st.base.x : 0, dz = to ? to.z - st.base.z : 0;
      const at = p => toS({ x: p.x + (plan.points.has(p) ? dx : 0), y: 0, z: p.z + (plan.points.has(p) ? dz : 0) });
      ctx.strokeStyle = skin['draw-selected'];
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.8;
      // WHAT MOVES, lit; and once the base is down, where it lands.
      [...walls(), ...lines(), ...beams()].forEach(seg => {
        if (!seg.start || !seg.end || !(plan.points.has(seg.start) || plan.points.has(seg.end))) return;
        const s1 = at(seg.start), e1 = at(seg.end);
        ctx.beginPath(); ctx.moveTo(s1.x, s1.y); ctx.lineTo(e1.x, e1.y); ctx.stroke();
      });
      ctx.globalAlpha = 1;
      if (st.base) {
        const bs = toS(st.base);
        ctx.fillStyle = skin['draw-selected'];
        ctx.beginPath(); ctx.arc(bs.x, bs.y, 4, 0, Math.PI * 2); ctx.fill();
        if (to) {
          const ts = toS(to);
          ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.moveTo(bs.x, bs.y); ctx.lineTo(ts.x, ts.y); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  canvas.addEventListener('pointerdown', event => {
    if (!moveState.on || event.button !== 0) return;
    const roof = moveState.roof;
    if (!roof) {
      if (!selection.length) return;
      const r = canvas.getBoundingClientRect();
      const at = toWorld(event.clientX - r.left, event.clientY - r.top);
      // A PICKED BEAM ROW'S END SQUARE is the SELECT press's (model/16,
      // beamEndAt): that end alone, MOVE lit or not.
      if (beamEndAt(at)) return;
      // SO IS A PICKED NOTE WITH A POINTER, pressed on the note (jb, 27 Dec
      // 2026: "it moves the line and text as one unit"): its words move the
      // words, its pointer's end moves the end. A press off it moves it whole.
      if (pickedNotePartAt(at)) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      // A DOOR OR WINDOW SLIDES ALONG ITS WALL (Movie, 19 Oct: "i'm trying
      // to select and then MOVE the door to SLIDE it on the wall, but it isn't
      // moving"). An opening is a width and an offset along its host, with no
      // points of its own for the selection move to carry -- so MOVE drives
      // the same slide the SELECT drag does, by the press's travel along the
      // wall, wherever on the sheet the press began.
      const lone = selection.length === 1 && selection[0].type === 'fenestration' ? selection[0].item : null;
      const host = lone && openingWallsHere().find(wall => String(wall.id) === String(lone.wallId));
      if (host) {
        moveState.drag = { kind: 'opening', at, opening: lone, host, was: lone.offset, prior: openingSlideWas(lone), moved: false,
          live: liveRedimBegin() };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      // A FIXTURE SLIDES AS ITS SELECT DRAG SLIDES IT (Movie, 24 Oct: "i
      // can't MOVE the cabinets sideways"). A piece on a wall stands on no
      // points of its own, so the selection move carried nothing and said
      // "Moved." -- MOVE now drives fixtureMoveBegin / fixtureMoveTo by the
      // press's travel, wherever on the sheet the press began.
      // TWO OR MORE IN HAND GO TOGETHER (jb, 1 Dec 2026: "select them and
      // move as a block but keep them 'UNASSEMBLED'"), picked or joined with
      // Y: along their wall as one, gaps kept, or off it as a block
      // (fixtureSetSlide).
      // A DECK STAIR RIDES ITS DECK'S EDGES (model/26): MOVE slides it along
      // them as its SELECT drag does -- it has no points for the selection
      // move to carry, so MOVE said "Moved." and it stood still (jb, 1 Dec
      // 2026: "i don't think i can move these stairs back and forth").
      const deckStair = selection.length === 1 && selection[0].type === 'deckstair' && window.ModelDeckStairs
        ? selection[0].item : null;
      if (deckStair) {
        moveState.drag = { kind: 'deckstair', at, md: { kind: 'deckstair', ...window.ModelDeckStairs.moveGrab(deckStair, at) }, moved: false };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      // A WINDOW WELL rides its foundation wall the same way (model/28).
      const well = selection.length === 1 && selection[0].type === 'windowwell' && window.ModelWindowWells
        ? selection[0].item : null;
      if (well) {
        moveState.drag = { kind: 'windowwell', at, md: { kind: 'windowwell', ...window.ModelWindowWells.moveGrab(well, at) }, moved: false };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      // A SIGN slides along its wall the same way (model/36).
      const sign = selection.length === 1 && selection[0].type === 'sign' && window.ModelSigns
        ? selection[0].item : null;
      if (sign) {
        moveState.drag = { kind: 'sign', at, md: { kind: 'sign', ...window.ModelSigns.moveGrab(sign, at) }, moved: false };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      const set = fixtureSetSlide(at);
      if (set) {
        moveState.drag = set;
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      const piece = selection.length === 1 && selection[0].type === 'fixture' ? selection[0].item : null;
      const held = piece && fixtureMoveBegin(piece, at);
      if (held) {
        moveState.drag = { kind: 'fixture', at, md: { kind: 'fixture', ...held, links: fixtureLinks(piece) }, moved: false };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      const grab = moveGrabAt(at);
      // ALT on the press moves a stair without its stack (jb, 14 Nov 2026).
      stairStackAlone = !!event.altKey;
      let stackSet;
      try { stackSet = selectionMoveSet(); } finally { stairStackAlone = false; }
      if (stackSet.column?.say) sayOnStrip(stackSet.column.say);
      moveState.drag = { kind: 'selection', at: grab ? { x: grab.x, z: grab.z } : at, grab: grab || null, press: at,
        ...(grab?.corner ? { catchAt: grab.corner } : {}),
        set: stackSet, moved: false };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    event.stopImmediatePropagation();
    event.preventDefault();
    const r = canvas.getBoundingClientRect();
    const at = toWorld(event.clientX - r.left, event.clientY - r.top);
    const node = roofNodeAt(roof, at);
    const edge = node == null ? roofEdgeNear(roof, at) : null;
    const owner = groupOf({ type: 'roof', item: roof });
    const whole = owner ? itemsOfGroup(owner).filter(e => e.type === 'roof').map(e => e.item) : [roof];
    const inside = node == null && edge == null && whole.some(rf => pointInRing(rf.points, at));
    if (node == null && edge == null && !inside) { moveState.node = null; paint(); return; }
    const targets = inside ? whole : [roof];
    targets.forEach(normaliseForMove);
    const carried = node != null && moveState.node?.roof === roof && moveState.node.list.length > 1
      && moveState.node.list.includes(node);
    // SHARED CORNERS RIDE (jb, 13 Nov 2026): a busted roof's pieces meet at
    // their hips and ridges, so a corner dragged on one piece takes the same
    // corner of every other piece in its assembly along, and the roof stays
    // in one sheet. Riders are the pieces' own indices; the main piece's
    // corner is `node` and decides where they all go.
    // ALT HELD LETS THE CORNER GO (jb, 14 Nov 2026: "when nodes are on the
    // same location they get linked, i made a way to seperate them") -- the
    // same key that lets a wall's corner go (model/10 detachCorner): this
    // piece's corner moves alone, the pieces next door keep theirs.
    const alone = !!event.altKey;
    const riders = (node != null && !carried && owner && !alone)
      ? whole.filter(rf => rf !== roof).flatMap(rf => {
        const own = roof.points[node];
        return rf.points.map((p, i) => (Math.hypot(p.x - own.x, p.z - own.z) < 1e-3 ? { roof: rf, i } : null)).filter(Boolean);
      })
      : [];
    // ALT ON A SHARED TOP CORNER, DRAGGED DOWN THE SLOPE, PULLS THE PIECE
    // BACK LEVEL (roofPullBackGrab); dragged any other way it is the corner
    // moved alone, as before. The first move decides (pointermove).
    const pull = node != null && alone && !carried && owner ? roofPullBackGrab(roof, node, whole) : null;
    riders.forEach(r => { if (!targets.includes(r.roof)) { normaliseForMove(r.roof); targets.push(r.roof); } });
    moveState.drag = { kind: carried ? 'nodes' : node != null ? 'node' : edge != null ? 'edge' : 'roof', at, node, edge, targets,
      riders, alone: node != null && alone && !!owner, befores: targets.map(roofBefore), moved: false,
      ...(pull ? { pull } : {}) };
    if (node != null && alone && owner) sayOnStrip('Corner let go -- this piece\'s corner moves alone; the pieces next door keep theirs. UNDO puts it back.');
    canvas.setPointerCapture(event.pointerId);
  }, true);
  canvas.addEventListener('pointermove', event => {
    const d = moveState?.drag;
    if (!d) return;
    event.stopImmediatePropagation();
    const r = canvas.getBoundingClientRect();
    const at = toWorld(event.clientX - r.left, event.clientY - r.top);
    let dx = at.x - d.at.x, dz = at.z - d.at.z;
    if (!d.moved && Math.hypot(dx, dz) * view.scale < 3) return;
    d.moved = true;
    d.cursor = at;
    if (d.kind === 'node' && d.pull) {
      // DOWN THE SLOPE (towards the eave, more than along it) pulls back;
      // across or up, the corner moves alone.
      const { nI, u } = d.pull;
      const down = -(dx * nI.x + dz * nI.z), side = Math.abs(dx * u.x + dz * u.z);
      if (down > side) {
        d.kind = 'pullback';
        sayOnStrip('PULL BACK: this piece comes away from the pieces next door and its top is cut level where you let go. It catches its wall line and a deck edge.');
      } else d.pull = null;
    }
    if (d.kind === 'pullback') {
      roofPullBackTo(d, at);
      paint();
      return;
    }
    if (d.kind === 'opening') {
      // ALONG THE WALL ONLY, and clamped every event -- the SELECT drag's
      // reasons, the same bearing kept under the lintel.
      // FROM WHERE IT STOOD AT THE PRESS, along the wall's line, so a slide
      // across a joint onto the next piece (openingHostFor) keeps going.
      const f0 = openingSlideLine(d);
      const k = dx * f0.u.x + dz * f0.u.z;
      // By whole steps with the 1' light lit (openingSlidePoint).
      const stepped = openingSlidePoint(d, k);
      openingHostFor(d, stepped);
      const wall = d.host;
      const along = openingSlideFrame(wall).along({ x: f0.o.x + f0.u.x * k, z: f0.o.z + f0.u.z * k });
      // AND IT CATCHES as it slides (jb, 29 Nov 2026; openingSlideSeek).
      const caught = openingSlideSeek(d, along, at);
      d.lit = caught ? caught.lit : null;
      const clamped = caught ? { offset: caught.offset } : window.DraftGeometry2D.clampOpeningToWall(wall, openingSlideFrame(wall).along(stepped), d.opening.width, {
        walls: openingHostSiblings(wall), thicknessFt: openingThicknessFt(),
      });
      if (clamped && clamped.offset !== d.opening.offset) {
        d.opening.offset = clamped.offset;
        liveRedimStep(d.live);
      }
      paint();
      return;
    }
    if (d.kind === 'deckstair') {
      window.ModelDeckStairs.dragTo(d.md, at);
      d.lit = d.md.lit;
      paint();
      return;
    }
    if (d.kind === 'windowwell') {
      window.ModelWindowWells.dragTo(d.md, at);
      d.lit = d.md.lit;
      paint();
      return;
    }
    if (d.kind === 'sign') {
      window.ModelSigns.dragTo(d.md, at);
      paint();
      return;
    }
    if (d.kind === 'fixtures') {
      fixtureSetTo(d, at);
      paint();
      return;
    }
    if (d.kind === 'fixture') {
      fixtureMoveTo(d.md, at);
      carryFixtureLinks(d.md);
      paint();
      return;
    }
    if (d.kind === 'selection' && d.set.slide) {
      ({ dx, dz } = slideDelta(d.set.slide, dx, dz));
      d.set.before.forEach(b => { b.vtx.x = b.x + dx; b.vtx.z = b.z + dz; });
      d.dx = dx; d.dz = dz;
      paint();
      return;
    }
    if (d.kind === 'selection') {
      // A BEAM ROW SLIDES ACROSS ITSELF and takes no magnet (Movie, 19 Oct:
      // the beams are placed and moved by hand); every other selection
      // SEEKS by every point it carries (SNAP lit, off TOY).
      if (d.set.across) ({ dx, dz } = alongLine(d.set, dx, dz));
      // A BEAM ROW SLID ACROSS ITSELF CATCHES A NODE (jb, 25 Nov 2026: the
      // stair opening's corner, then a typed 2" push for 4" of bearing).
      // The line lines up through the node; it still goes across only.
      if (d.set.beamLine) {
        d.lit = null;
        if (snapLive()) {
          d.magnet ||= beamSlideMagnet(d.set.points);
          const n = d.set.beamLine.n;
          const hit = beamSlideSeek(d.set.beamLine, dx * n.x + dz * n.z, d.magnet);
          if (hit) { dx = n.x * hit.k; dz = n.z * hit.k; d.lit = hit.lit; }
        }
      }
      // THE T-SQUARE HOLDS IT SQUARE (Movie, 19 Oct: "i'm trying to move this
      // ASSEMBLY of WALLS and the T SQUARE isn't keeping it at 90 degrees it
      // is freemoving"). The hand's larger travel wins and the other is
      // dropped -- BEFORE the magnet, so the axis is picked from the raw
      // travel and no catch can flip it mid-drag; the catches are then
      // measured along that axis (moveSeek), and a free move reads them in
      // both.
      let axis = null;
      if (tsquareLive() && !d.set.across) {
        if (Math.abs(at.x - d.at.x) >= Math.abs(at.z - d.at.z)) { dz = 0; axis = 'x'; } else { dx = 0; axis = 'z'; }
      }
      // REMEMBERED FOR A TYPED LENGTH (jb, 11 Nov 2026): the release reads
      // the hand's raw travel for the way a typed distance goes, and that
      // travel must be squared the way the drag was, or 20'-4" typed after
      // a straight drag went off along the hand's slant.
      d.axis = axis;
      // BY THE FOOT WITH THE 1' LIGHT LIT (Movie, 20 Oct: "when i MOVE a group
      // of items and i use the '1'' key (beside T SQUARE - which works) the
      // '1'' key doesn't make it go 'by the foot'"). Each axis rounded to a
      // whole foot, as a dragged wall or stair is -- after the T-square, so
      // the axis is the hand's, and before the magnet, so a catch still wins.
      if (footOn && !d.set.across) { dx = quantiseFeet(dx); dz = quantiseFeet(dz); }
      if (!d.set.across && snapLive()) {
        d.magnet ||= magnetExcluding(d.set.points);
        const seek = moveSeek(d, dx, dz, axis) || stairSeek(d.set.stairOutlines, dx, dz, d.magnet, axis);
        d.lit = seek?.lit || null;
        if (seek) { dx = seek.dx; dz = seek.dz; }
      }
      d.set.before.forEach(b => { b.vtx.x = b.x + dx; b.vtx.z = b.z + dz; });
      // A SUITE'S COLOURED LINES CATCH UNDER MOVE TOO (jb, 26 Dec 2026), as
      // they do when the line itself is dragged (model/13): the nearest of
      // the suites in hand, and the whole set goes by its slide.
      d.lineLock = suiteLinesUnderMove(d);
      if (d.lineLock) {
        dx += axis === 'z' ? 0 : d.lineLock.dx;
        dz += axis === 'x' ? 0 : d.lineLock.dz;
        d.set.before.forEach(b => { b.vtx.x = b.x + dx; b.vtx.z = b.z + dz; });
      }
      if (d.set.fixtureCarry) fixtureCarryTo(d.set.fixtureCarry, dx, dz);
      d.dx = dx; d.dz = dz;
      if (d.set.run) reclipRun(d.set.run, d.set.runFree);
      d.set.wells.forEach(w => { w.hole.points = w.points.map(p => ({ ...p, x: p.x + dx, z: p.z + dz })); });
      paint();
      return;
    }
    // THE T-SQUARE HOLDS A ROOF'S MOVE SQUARE (Movie, 28 Oct: "the T isn't
    // engaging for when i move the roof"): a whole roof, its picked nodes or
    // one corner go straight across or straight along, whichever the hand is
    // nearer, as a wall's drag does -- and a catch only slides it along.
    const squareMove = tsquareLive() && (d.kind === 'roof' || d.kind === 'nodes' || d.kind === 'node');
    const across = Math.abs(dx) >= Math.abs(dz);
    if (squareMove) { if (across) dz = 0; else dx = 0; }
    // A WHOLE ROOF SEEKS by its corners, the way a selection does.
    if (d.kind === 'roof' && snapLive()) {
      const carried = d.targets.flatMap(r => [...r.points, ...(r.footprint || [])]);
      const seek = pointsSeek(d.befores.flatMap(b => b.points), dx, dz, (d.magnet ||= magnetExcluding(carried)));
      d.lit = seek?.lit || null;
      if (seek) { dx = seek.dx; dz = seek.dz; }
      if (squareMove) { if (across) dz = 0; else dx = 0; }
    }
    d.targets.forEach((roof, k) => {
      const b = d.befores[k];
      roof.points = b.points.map(p => ({ ...p }));
      if (b.footprint) roof.footprint = b.footprint.map(p => ({ ...p }));
      roof.edges = b.edges.slice(); roof.edgeOverhang = b.edgeOverhang.slice();
      if (Array.isArray(b.edgeHeelIn)) roof.edgeHeelIn = b.edgeHeelIn.slice();
      if (Array.isArray(b.edgeOpen)) roof.edgeOpen = b.edgeOpen.slice();
      if (Array.isArray(b.edgeGableWall)) roof.edgeGableWall = b.edgeGableWall.map(e => (e ? { ...e } : null));
      if (Array.isArray(b.edgeTrim)) roof.edgeTrim = b.edgeTrim.map(e => (e ? JSON.parse(JSON.stringify(e)) : null));
      if (d.kind === 'roof') {
        const by = p => ({ ...p, x: p.x + dx, z: p.z + dz });
        roof.points = roof.points.map(by);
        if (roof.footprint) roof.footprint = roof.footprint.map(by);
        if (b.crossGables) roof.crossGables = b.crossGables.map(g => ({ ...g, at: by(g.at) }));
      } else if (d.kind === 'nodes') {
        moveState.node.list.forEach(k => {
          roof.points[k] = { ...roof.points[k], x: b.points[k].x + dx, z: b.points[k].z + dz };
          if (roof.footprint) roof.footprint[k] = { ...roof.footprint[k], x: b.footprint[k].x + dx, z: b.footprint[k].z + dz };
        });
      } else if (d.kind === 'node' && roof !== d.targets[0]) {
        // A RIDER: the same corner of a piece next door, put where the
        // corner in hand went.
        (d.riders || []).filter(r => r.roof === roof).forEach(r => {
          if (!d.to) return;
          const sx = d.to.x - b.points[r.i].x, sz = d.to.z - b.points[r.i].z;
          roof.points[r.i] = { ...roof.points[r.i], x: d.to.x, z: d.to.z };
          if (roof.footprint) roof.footprint[r.i] = { ...roof.footprint[r.i], x: roof.footprint[r.i].x + sx, z: roof.footprint[r.i].z + sz };
        });
      } else if (d.kind === 'node') {
        // A ROOF'S CORNER IN HAND reads the three tiers and the cross lines,
        // never itself: its own place is kept out of the magnet.
        const own = b.points[d.node];
        const magnet = snapLive() ? (d.magnet ||= magnetExcluding([own])) : null;
        let to;
        // 1 FT (the foot light), as a wall's or a shape's corner takes it:
        // with nothing caught, the corner lands a whole foot from where it
        // started (model/16 roomcorner, PR #959). A snap always wins.
        const footed = pt => (footOn ? onTheFoot(own, { x: pt.x, z: pt.z }, 0) : pt);
        if (squareMove) {
          // Square to where it started; what it catches sets the free
          // coordinate only, and the ring is drawn where it lands.
          const aim = { x: own.x + dx, y: 0, z: own.z + dz };
          const hit = magnet ? axisMagnet(aim, across ? 'z' : 'x', [own], magnet) : null;
          d.lit = hit || null;
          to = hit ? { x: hit.pt.x, z: hit.pt.z } : (f => ({ x: f.x, z: f.z }))(footed(aim));
        } else {
          const hit = magnet ? dragMagnetAt(at, own, magnet) : null;
          d.lit = hit || null;
          const snap = hit?.pt || trackSnap(at, [own])?.pt || null;
          to = snap ? { x: snap.x, z: snap.z } : (f => ({ x: f.x, z: f.z }))(footed(at));
        }
        const sx = to.x - b.points[d.node].x, sz = to.z - b.points[d.node].z;
        d.to = to;
        roof.points[d.node] = { ...roof.points[d.node], x: to.x, z: to.z };
        if (roof.footprint) roof.footprint[d.node] = { ...roof.footprint[d.node], x: roof.footprint[d.node].x + sx, z: roof.footprint[d.node].z + sz };
      } else {
        // A NEIGHBOUR IN LINE WITH THE EDGE (the other half of a BREAK) gets
        // a JOG, not a tilt (jb, 10 Nov 2026): roofJogInline puts a corner
        // of no length beside the node, and the slide below carries it
        // straight across, square to both. Flush again, the tidy drops it.
        const i = roofJogInline(roof, d.edge), n = roof.points.length, a = roof.points[i], c = roof.points[(i + 1) % n];
        d.edgeNow = i;
        const len = Math.hypot(c.x - a.x, c.z - a.z) || 1;
        const nn = { x: -(c.z - a.z) / len, z: (c.x - a.x) / len };
        let dist = dx * nn.x + dz * nn.z;
        // IT CATCHES (jb, 4 Dec 2026: "i'd like the nodes to snap when i try
        // to move the gable"): a node or corner within the edge's length, a
        // parallel face, or the roof's own edges in line (the other pieces of
        // a bust gable) -- model/15 roofEdgeSeek.
        d.lit = null;
        if (snapLive() && typeof roofEdgeSeek === 'function') {
          d.seek ||= { before: { points: d.befores[0].points.map(p => ({ x: p.x, z: p.z })) }, index: d.edge, magnet: null };
          const caught = roofEdgeSeek(d.seek, dist, at);
          d.magnet = d.seek.magnet;
          if (caught) { dist = caught.dist; d.lit = caught.lit; }
        }
        // IT STOPS ON THE CORNER (Movie, 18 Oct: "if the user pulls it past
        // the corner can you cut it at the corner rather than making new roof
        // on the other side" -- "it was hard to get right on the corner point
        // there was a little extra roof on either one side or the other").
        // Where an edge either side would shrink to nothing -- the slid line
        // through its far corner -- the slide stops, and catches it from 3"
        // short (the one snap rule, Movie 26 Oct: the roof's edge stop kept
        // at 3", inches on the plan, scaled by SNAP STRENGTH, nothing with
        // SNAP off or CTRL held); the tidy on the release then drops the
        // corner. Past the corner it stops whatever the snap: that is no catch.
        const stops = [roof.points[(i - 1 + n) % n], roof.points[(i + 2) % n]]
          .map(p => (p.x - a.x) * nn.x + (p.z - a.z) * nn.z)
          .filter(cd => Math.abs(cd) > 1e-6 && Math.sign(cd) === Math.sign(dist || cd));
        const catchFt = snapLive() ? ROOF_EDGE_STOP_IN / 12 * snapStrength() : 0;
        stops.sort((p, q) => Math.abs(p) - Math.abs(q));
        const stop = stops[0];
        // A BROKEN HALF IS NOT HELD AT THE CORNER (jb, 14 Nov 2026): pulled
        // across and over the far edge it crosses the roof, and the release
        // cuts the roof in two there (splitCrossedRoof), ArchiCAD's way. The
        // 3" catch still lands it flush when the hand is near.
        const half = n > d.befores[0].points.length;
        if (stop != null && ((!half && Math.abs(dist) > Math.abs(stop)) || Math.abs(dist - stop) < catchFt)) dist = stop;
        roof.points = slideEdge(roof.points, i, dist);
        if (roof.footprint) roof.footprint = slideEdge(roof.footprint, i, dist);
        d.dist = dist;
      }
    });
    paint();
  }, true);
  canvas.addEventListener('pointerup', event => {
    const d = moveState?.drag;
    if (!d) return;
    event.stopImmediatePropagation();
    moveState.drag = null;
    if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (d.kind === 'opening') {
      // One slide, one UNDO, with the strings that measure it re-laid in the
      // same step; nothing pushed when the clamp held it where it was.
      if (d.opening.offset !== d.was || d.opening.wallId !== d.prior.wasWallId) {
        undoStack.push(liveRedimFold({ kind: 'move-opening', opening: d.opening, was: d.was, ...d.prior }, d.live));
        // AND A TYPED DISTANCE MAY FINISH IT, as it does a wall (moveTyped):
        // the slide gives the way along the wall, the box how far.
        // Not once it has crossed onto the next piece: the typed distance
        // is measured on the wall it started on.
        const hopped = d.opening.wallId !== d.prior.wasWallId;
        if (!hopped) moveTyped = { opening: d.opening, host: d.host, was: d.was,
          dir: Math.sign(d.opening.offset - d.was), step: undoStack[undoStack.length - 1] };
        markDirty();
        sayOnStrip(hopped ? 'Slid along its wall onto the next piece. UNDO puts it back.'
          : 'Slid along its wall. Type a distance for an exact one, or UNDO puts it back.');
      }
      finishTypedMidDrag();
      paint();
      return;
    }
    if (d.kind === 'deckstair') {
      if (d.moved) window.ModelDeckStairs.dragEnd(d.md);
      finishTypedMidDrag();
      paint();
      return;
    }
    if (d.kind === 'windowwell') {
      if (d.moved) window.ModelWindowWells.dragEnd(d.md);
      finishTypedMidDrag();
      paint();
      return;
    }
    if (d.kind === 'sign') {
      if (d.moved) window.ModelSigns.dragEnd(d.md);
      finishTypedMidDrag();
      paint();
      return;
    }
    if (d.kind === 'fixtures') {
      // A length typed mid-drag outlives the release's own strip refresh.
      const typed = typedMidDrag ? lengthBox.value : null;
      const pushed = fixtureSetRelease(d);
      // A TYPED LENGTH MAY FINISH IT -- see moveTyped and fixtureSetByTyped
      // -- even when the half inch put it back: the drag still gave the way.
      moveTyped = d.moved ? { fixtures: d, pushed, step: undoStack[undoStack.length - 1] } : null;
      if (typed != null) { lengthBox.disabled = false; lengthBox.value = typed; }
      setSelection([...selection]);
      finishTypedMidDrag();
      paint();
      return;
    }
    if (d.kind === 'fixture') {
      fixtureMoveRelease(d.md);
      setSelection([...selection]);
      paint();
      return;
    }
    if (d.kind === 'selection') {
      if (!d.moved) {
        d.set.detached.forEach(x => { x.wall[x.key] = x.orig; });
        if (d.set.fixtureCarry) fixtureCarryRevert(d.set.fixtureCarry);
        finishTypedMidDrag(); paint(); return;
      }
      if (d.set.column?.pinned) {
        d.set.before.forEach(b => { b.vtx.x = b.x; b.vtx.z = b.z; });
        if (d.set.fixtureCarry) fixtureCarryRevert(d.set.fixtureCarry);
        d.set.detached.forEach(x => { x.wall[x.key] = x.orig; });
        sayOnStrip(d.set.column.say);
        finishTypedMidDrag(); paint(); return;
      }
      // SUITES MOVED ON THEIR OWN LINE UP WITH THE SHELL when let go near it,
      // as one does in hand (hologram.js suiteSnap) -- all of them by the
      // first suite's slide, so the set keeps its spacing.
      const holos = d.set.holos || [];
      const suite = !d.set.points.length && holos.find(holo => holo.mode === 'suite');
      if (suite && H()?.suiteSnap) {
        const slide = H().suiteSnap(drawing, suite, activeLevelId(), reachFt('suite'));
        // Never back across what a line just lined up.
        if (d.lineLock) {
          const n = d.lineLock.mine.n, across = slide.x * n.x + slide.z * n.z;
          slide.x -= n.x * across; slide.z -= n.z * across;
        }
        if (slide.x || slide.z) {
          holos.forEach(holo => { holo.x += slide.x; holo.z += slide.z; });
          d.dx = (d.dx || 0) + slide.x; d.dz = (d.dz || 0) + slide.z;
        }
      }
      d.set.points.forEach(relinkVertex);
      const moveStep = { kind: 'rotate', before: d.set.before, detached: d.set.detached, wells: d.set.wells };
      const carried = fixtureCarryFinish(d.set.fixtureCarry);
      const settled = settleSelectionMove(d.set);
      // THE AUTO STRINGS GO WITH IT (jb, 30 Nov 2026: "when i moved the walls
      // the dimensions didn't follow them"): a SELECT drag re-laid them, MOVE
      // did not, so they stood over where the walls had been.
      foldRedim(moveStep);
      const steps = [moveStep, ...(carried ? [carried.step] : []), ...settled.steps];
      undoStack.push(steps.length > 1 ? { kind: 'batch', steps } : moveStep);
      // A TYPED LENGTH MAY FINISH IT -- see moveTyped.
      // THE WAY A TYPED LENGTH GOES is the hand's own travel, press to
      // release: with a corner taken exactly (moveGrabAt) the drag's start
      // stood a little off the press, and that small jump would tilt a
      // straight drag into a slant.
      // AND THAT TRAVEL IS HELD THE WAY THE DRAG WAS HELD (jb, 11 Nov 2026,
      // a SUITE hologram on SITE, T-SQUARE lit, R 20-4: "i want it to move
      // over at 90 degree angle STRAIGHT (which is how it moves when i'm
      // adjusting it), but when i press enter or click it follows the angle
      // of my cursor location"). The ghost went square along d.axis; the
      // raw press-to-release travel did not, so the typed distance went off
      // on the slant. Squared to the drag's axis, or along a beam row's
      // across line, so the typed move lands where the drag was pointing.
      let way = d.grab && d.press && d.cursor
        ? { x: d.cursor.x - d.press.x, z: d.cursor.z - d.press.z } : null;
      if (way && d.axis) way = d.axis === 'x' ? { x: way.x, z: 0 } : { x: 0, z: way.z };
      if (way && d.set.across) {
        const k = way.x * d.set.across.x + way.z * d.set.across.z;
        way = { x: d.set.across.x * k, z: d.set.across.z * k };
      }
      moveTyped = Math.hypot(d.dx || 0, d.dz || 0) > 1e-6
        ? { set: d.set, dx: d.dx, dz: d.dz, ...(way && Math.hypot(way.x, way.z) > 1e-6 ? { way } : {}),
          moveStep, step: undoStack[undoStack.length - 1] } : null;
      markDirty();
      setSelection([...selection]);
      sayOnStrip(settled.said
        ? `Moved.${settled.said} UNDO puts it all back.` : 'Moved. UNDO puts it back.');
      finishTypedMidDrag();
      paint();
      return;
    }
    if (!d.moved) {
      // A NODE CLICKED AND LET GO WHERE IT WAS IS PICKED, for DELETE.
      d.targets.forEach((roof, k) => Object.assign(roof, d.befores[k]));
      moveState.node = d.node != null ? { roof: d.targets[0], list: [d.node] } : null;
      if (moveState.node) sayOnStrip('NODE picked: DELETE takes it out, or drag it to move it.');
      paint();
      return;
    }
    if (d.kind !== 'roof') {
      const roof = d.targets[0], n = roof.points.length;
      const near = d.kind === 'nodes' ? moveState.node.list.slice()
        : d.kind === 'pullback' ? roof.points.map((_, k) => k)
          : d.kind === 'node' ? [d.node] : [d.edgeNow ?? d.edge, ((d.edgeNow ?? d.edge) + 1) % n];
      tidyRoof(roof, near);
      // PULLED ACROSS ITSELF, IT IS TWO ROOFS (jb, 14 Nov 2026): the lobes
      // picked, their own UNDO step in place of the move's.
      const split = splitCrossedRoof(roof, d.befores[0]);
      if (split) {
        moveState.node = null;
        roofEdgeIdx = null;
        markDirty();
        setSelection(split.map(item => ({ type: 'roof', item })));
        sayOnStrip(`${d.kind === 'edge' ? 'Edge' : 'Node'} moved across the roof, so it is now ${split.length} roofs. UNDO joins them back.`);
        paint();
        return;
      }
    }
    const step = { kind: 'props', edits: d.targets.map((item, k) => ({ item, before: d.befores[k] })) };
    undoStack.push(step);
    moveState.node = null;
    markDirty();
    setSelection([...selection]);
    // A TYPED LENGTH MAKES AN EDGE'S MOVE EXACT (jb, 4 Dec 2026: "engage
    // the length box by pressing 'R'"): from where the edge stood, the way
    // the drag went (roofEdgeByTyped).
    if (d.kind === 'edge' && d.targets.length === 1 && Math.abs(d.dist || 0) > 1e-9) {
      moveTyped = { roofEdge: { roof: d.targets[0], before: d.befores[0], edge: d.edge }, step,
        dir: Math.sign(d.dist), dx: Math.abs(d.dist), dz: 0 };
      stripRefresh();
    }
    finishTypedMidDrag();
    sayOnStrip(d.kind === 'roof' ? 'Roof moved. UNDO puts it back.'
      : d.kind === 'pullback' ? 'Piece pulled back: its top is cut level there, the pieces next door keep theirs. UNDO puts it back.'
      : d.kind === 'node' && d.alone ? 'Corner moved alone; the pieces next door keep theirs. UNDO puts it back.'
        : d.kind === 'node' || d.kind === 'nodes' ? 'Node moved; the roof keeps its pitch. UNDO puts it back.'
          : 'Edge moved; its overhang kept. UNDO puts it back.');
    paint();
  }, true);
  // The coloured line a suite under MOVE has caught, or null. Suites alone:
  // with walls in hand too, the walls' own catches have the say.
  const suiteLinesUnderMove = d => {
    const held = d.set.holos || [];
    if (!held.length || d.set.points.length || !snapLive() || !H()?.suiteLineSnap) return null;
    const others = holograms().filter(o => !holoOut(o) && !held.includes(o));
    if (!others.length) return null;
    return held.map(holo => H().suiteLineSnap(holo, others, activeLevelId(), suiteLineReachFt())).filter(Boolean)
      .reduce((best, lock) => (!best || Math.abs(lock.d) < Math.abs(best.d) ? lock : best), null);
  };
  // THE TYPED LENGTH for a roof edge MOVEd: the edge slid `feet` from where
  // it stood, the way the drag went (a minus turns it round), into the
  // drag's own undo entry.
  const roofEdgeByTyped = (m, feet) => {
    const { roof, before, edge } = m.roofEdge;
    if (!Number.isFinite(feet) || Math.abs(feet) < 1e-9) { sayOnStrip('Type a length over zero.'); return; }
    Object.keys(roof).forEach(key => { if (!(key in before)) delete roof[key]; });
    Object.assign(roof, roofBefore(before));
    const i = roofJogInline(roof, edge);
    const dist = m.dir * feet;
    roof.points = slideEdge(roof.points, i, dist);
    if (roof.footprint) roof.footprint = slideEdge(roof.footprint, i, dist);
    tidyRoof(roof, [i, (i + 1) % roof.points.length]);
    m.dx = Math.abs(feet);
    lengthBox.blur();
    markDirty();
    setSelection([...selection]);
    sayOnStrip(`Edge moved ${feetLabel(Math.abs(feet))}; its overhang kept. UNDO puts it back.`);
    paint();
  };
  // ESC NEEDS NO LISTENER OF ITS OWN: the page's Escape puts the roof down,
  // and MOVE goes down with it (syncMoveVerb), as BREAK does.
  function paintRoofMoveNode() {
    const pick = moveState?.node;
    if (!pick) return;
    ctx.save();
    ctx.strokeStyle = skin['accent'] || '#e8a33d';
    ctx.fillStyle = skin['accent'] || '#e8a33d';
    ctx.lineWidth = 2;
    pick.list.forEach(i => {
      if (!pick.roof.points[i]) return;
      const s = toS(pick.roof.points[i]);
      ctx.globalAlpha = 0.45; ctx.fillRect(s.x - 6, s.y - 6, 12, 12);
      ctx.globalAlpha = 1; ctx.strokeRect(s.x - 6, s.y - 6, 12, 12);
    });
    ctx.restore();
  }
  // ESC NEEDS NO LISTENER OF ITS OWN: the page's Escape puts the selection
  // down, and a BREAK with no roof held goes down with it (syncBreakVerb).

  // ── A ROOF'S NODES PICKED WITHOUT MOVE (Movie, 18 Oct) ────────────────
  //
  // "could we do that right sweep rectangle over a node, or even just click
  // close to a ROOF node" -- "select just the NODE so it lights up and the
  // rest of the roof doesn't" -- "and then offer thing to do with that node
  // - MOVE, DELETE". The roof is held so the foot offers its verbs; the
  // nodes are what they act on: DELETE takes them out, MOVE then a drag on
  // one carries them all, a click on one picks just it; two picked and
  // BREAK ROOF splits the roof between them.
  const ROOF_NODE_CATCH_PX = 14;
  const ROOF_EDGE_STOP_IN = 3;
  // ── BREAK ROOF: TWO ROOFS FROM ONE, ALONG THE LINE BETWEEN TWO NODES ──
  //
  // Each piece keeps its own run of the outline, its edges' kinds and
  // overhangs, and every other property; the cut is a flush GABLE on both,
  // so where the cut crosses a ridge each piece's ridge runs straight out to
  // it and the two still meet. A dormer goes with the piece it stands on.
  // The wall line is worked out again from the overhangs. One UNDO.
  function splitRoofAtNodes() {
    const { roof, list } = moveState.node || {};
    if (!roof || list?.length !== 2) return;
    const n = roof.points.length;
    const [i, j] = list.slice().sort((a, b) => a - b);
    if (j - i < 2 || n - (j - i) < 2) {
      sayOnStrip('BREAK ROOF — those two nodes share an edge. Pick two across the roof.');
      return;
    }
    const G = window.DraftGeometry2D;
    const pi = roof.points[i], pj = roof.points[j];
    const mid = { x: (pi.x + pj.x) / 2, z: (pi.z + pj.z) / 2 };
    const crosses = roof.points.some((a, k) => {
      const k2 = (k + 1) % n;
      if ([k, k2].includes(i) || [k, k2].includes(j)) return false;
      const b = roof.points[k2];
      const d = (u, v, w) => (v.x - u.x) * (w.z - u.z) - (v.z - u.z) * (w.x - u.x);
      return (d(pi, pj, a) > 0) !== (d(pi, pj, b) > 0) && (d(a, b, pi) > 0) !== (d(a, b, pj) > 0);
    });
    if (crosses || !pointInRing(roof.points, mid) || !G) {
      sayOnStrip('BREAK ROOF — the line between those nodes leaves the roof. Pick two that see each other across it.');
      return;
    }
    const before = roofBefore(roof);
    normaliseForMove(roof);
    const piece = idx => ({
      points: idx.map(k => ({ ...roof.points[k] })),
      edges: idx.map((k, m) => (m === idx.length - 1 ? 'gable' : roof.edges[k])),
      edgeOverhang: idx.map((k, m) => (m === idx.length - 1 ? 0 : roof.edgeOverhang[k])),
    });
    const run = (from, to) => { const out = []; for (let k = from; ; k = (k + 1) % n) { out.push(k); if (k === to) break; } return out; };
    const a = piece(run(i, j)), b = piece(run(j, i));
    const gables = Array.isArray(roof.crossGables) ? roof.crossGables : [];
    const onA = gables.filter(g => pointInRing(a.points, g.at));
    const onB = gables.filter(g => !onA.includes(g));
    let id = newDrawingItemId('roof');
    while (drawing.roofs.some(r => r.id === id)) id = newDrawingItemId('roof');
    const other = { ...JSON.parse(JSON.stringify(before)), ...b, id };
    delete other.footprint;
    if (onB.length) other.crossGables = onB.map(g => ({ ...g, at: { ...g.at } })); else delete other.crossGables;
    Object.assign(roof, a);
    delete roof.footprint;
    if (onA.length) roof.crossGables = onA; else delete roof.crossGables;
    const list0 = drawing.roofs;
    list0.splice(list0.indexOf(roof) + 1, 0, other);
    undoStack.push({ kind: 'node', undo: () => {
      Object.keys(roof).forEach(key => { if (!(key in before)) delete roof[key]; });
      Object.assign(roof, before);
      const at = list0.indexOf(other);
      if (at >= 0) list0.splice(at, 1);
    } });
    moveState.node = null;
    markDirty();
    setSelection([{ type: 'roof', item: roof }]);
    sayOnStrip('ROOF BROKEN in two between the nodes: each piece has its own PITCH and overhangs now and MOVEs on its own. UNDO joins them.');
    paint();
  }

  // ── A BUSTED PIECE'S PEAK, PULLED BACK LEVEL (jb, 10 Dec 2026) ─────────
  //
  // "i busted this roof and want to move the inner part of the roof so it
  // doesn't cover the deck area" -- "i want to be able to pick the corners
  // up at the peak so i can seperate the roof parts and manipulate them".
  // A piece of a bust is ONE plane off its ONE eave, so a level line across
  // it runs parallel to that eave. ALT on a corner the piece shares with its
  // neighbours at the top (a peak, a hip or ridge end: neither of its edges
  // the eave), or on its own top corner, DRAGGED DOWN THE SLOPE takes the
  // piece away from them and pulls its top back: the piece is cut level
  // where the hand is, the eave side kept, the cut a GABLE of no overhang
  // (as BREAK ROOF's cut is). Pulled to the piece's own wall line, a deck's
  // edge above or a wall face, it catches. Dragged across or up the slope
  // it is the corner moved alone (jb, 14 Nov 2026), as it always was. The
  // pieces next door keep their corners either way.
  const PULL_CATCH_PX = 12;
  const roofPullBackGrab = (roof, node, whole) => {
    const pts = roof.points || [], n = pts.length;
    if (n < 3 || node == null) return null;
    const eaves = pts.map((_, k) => k).filter(k => roofEdgeKind(roof.edges?.[k]) === 'eave');
    if (eaves.length !== 1) return null;
    const ei = eaves[0];
    if (node === ei || node === (ei + 1) % n) return null;
    const own = pts[node];
    const shared = whole.some(rf => rf !== roof && (rf.points || []).some(p => Math.hypot(p.x - own.x, p.z - own.z) < 1e-3));
    const e0 = pts[ei], e1 = pts[(ei + 1) % n];
    const len = Math.hypot(e1.x - e0.x, e1.z - e0.z);
    if (!(len > 1e-6)) return null;
    const u = { x: (e1.x - e0.x) / len, z: (e1.z - e0.z) / len };
    let nI = { x: -u.z, z: u.x };
    const ht = p => (p.x - e0.x) * nI.x + (p.z - e0.z) * nI.z;
    if (ht(own) < 0) nI = { x: -nI.x, z: -nI.z };
    const h0 = ht(own);
    if (!(h0 > 0.05)) return null;
    // SHARED WITH A PIECE NEXT DOOR, or the piece's top corner (the last
    // piece of a hip, its neighbours already pulled back): a node added
    // part way up by BREAK still moves on its own.
    if (!shared && h0 < Math.max(...pts.map(ht)) - 1e-6) return null;
    return { ei, e0, u, nI, h0, len };
  };
  // THE PIECE CUT LEVEL AT HEIGHT h (feet in from its eave, on the plan):
  // what stands at or below it kept, each kept edge with its own kind and
  // overhang, the cut a GABLE.
  const roofCutLevel = (roof, before, pull, h) => {
    const pts = before.points, n = pts.length;
    const { e0, nI } = pull;
    const ht = p => (p.x - e0.x) * nI.x + (p.z - e0.z) * nI.z;
    const out = [];
    for (let k = 0; k < n; k += 1) {
      const c = pts[k], q = pts[(k + 1) % n];
      const hc = ht(c), hq = ht(q);
      const cin = hc <= h + 1e-9, qin = hq <= h + 1e-9;
      if (cin) out.push({ p: c, k });
      if (cin !== qin) {
        const t = (h - hc) / (hq - hc);
        const I = { ...c, x: c.x + (q.x - c.x) * t, z: c.z + (q.z - c.z) * t };
        out.push({ p: I, k: cin ? -1 : k });
      }
    }
    if (out.length < 3) return false;
    const pick = (list, k, cut) => (k < 0 ? cut : list[k]);
    roof.points = out.map(o => ({ ...o.p }));
    roof.edges = out.map(o => (o.k < 0 ? 'gable' : before.edges[o.k]));
    roof.edgeOverhang = out.map(o => (o.k < 0 ? 0 : before.edgeOverhang[o.k]));
    if (Array.isArray(before.edgeHeelIn)) roof.edgeHeelIn = out.map(o => pick(before.edgeHeelIn, o.k, 0));
    if (Array.isArray(before.edgeOpen)) roof.edgeOpen = out.map(o => pick(before.edgeOpen, o.k, false));
    if (Array.isArray(before.edgeGableWall)) roof.edgeGableWall = out.map(o => (o.k < 0 || !before.edgeGableWall[o.k] ? null : { ...before.edgeGableWall[o.k] }));
    if (Array.isArray(before.edgeTrim)) roof.edgeTrim = out.map(o => (o.k < 0 || !before.edgeTrim[o.k] ? null : JSON.parse(JSON.stringify(before.edgeTrim[o.k]))));
    delete roof.footprint;
    return true;
  };
  // WHERE THE LEVEL LINE CATCHES: the piece's own wall line (its eave in by
  // its overhang), a DECK's edge on any level, and the faces and nodes the
  // magnet holds (loopEdgeSeek, the line slid square to itself).
  const roofPullSeek = (d, h, hand) => {
    const { e0, u, nI, h0, len } = d.pull;
    const ht = p => (p.x - e0.x) * nI.x + (p.z - e0.z) * nI.z;
    const al = p => (p.x - e0.x) * u.x + (p.z - e0.z) * u.z;
    const lineAt = hh => ({ a: { x: e0.x + nI.x * hh, z: e0.z + nI.z * hh },
      b: { x: e0.x + nI.x * hh + u.x * len, z: e0.z + nI.z * hh + u.z * len } });
    const reach = PULL_CATCH_PX / view.scale * snapStrength();
    let best = null;
    const offer = (hh, seg) => {
      if (!(hh > 0.05 && hh < h0 - 1e-3)) return;
      const gap = Math.abs(hh - h);
      if (gap > reach || (best && gap >= best.gap)) return;
      const own = lineAt(hh);
      best = { gap, h: hh, lit: { seg: seg || own, own, pt: { x: (own.a.x + own.b.x) / 2, y: 0, z: (own.a.z + own.b.z) / 2 } } };
    };
    const over = Number(d.befores[0].edgeOverhang?.[d.pull.ei]) || 0;
    if (over > 0) offer(over);
    const parallel = (a, b) => {
      const ex = b.x - a.x, ez = b.z - a.z, el = Math.hypot(ex, ez);
      return el > 1e-6 && Math.abs(u.x * ez - u.z * ex) / el < 1e-3;
    };
    const within = (a, b) => Math.max(al(a), al(b)) > -1e-3 && Math.min(al(a), al(b)) < len + 1e-3;
    (drawing?.floors || []).filter(f => f && f.deck === true && Array.isArray(f.points)).forEach(f => {
      f.points.forEach((a, k) => {
        const b = f.points[(k + 1) % f.points.length];
        if (parallel(a, b) && within(a, b)) offer(ht(a), { a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z } });
      });
    });
    if (typeof loopEdgeSeek === 'function') {
      const base = lineAt(h0);
      const nL = { x: -u.z, z: u.x };
      const sgn = (nL.x * nI.x + nL.z * nI.z) > 0 ? 1 : -1;
      d.seek ||= { before: { points: [base.a, base.b] }, index: 0, magnet: null };
      const got = loopEdgeSeek(d.seek, (h - h0) * sgn, hand);
      d.magnet = d.seek.magnet;
      if (got && Number.isFinite(got.dist)) {
        const hh = h0 + got.dist * sgn;
        if (hh > 0.05 && hh < h0 - 1e-3 && (!best || Math.abs(hh - h) < best.gap)) best = { gap: Math.abs(hh - h), h: hh, lit: got.lit };
      }
    }
    return best;
  };
  const roofPullBackTo = (d, at) => {
    const roof = d.targets[0], before = d.befores[0];
    const { e0, nI, h0 } = d.pull;
    let h = (at.x - e0.x) * nI.x + (at.z - e0.z) * nI.z;
    h = Math.max(0.1, Math.min(h0 - 0.01, h));
    d.lit = null;
    if (snapLive()) {
      const caught = roofPullSeek(d, h, at);
      if (caught) { h = caught.h; d.lit = caught.lit; }
    }
    if (roofCutLevel(roof, before, d.pull, h)) d.h = h;
  };
  function roofNodeNear(world) {
    if (!filterAllows('roof')) return null;
    // THE PIECE IN HAND FIRST (jb, 10 Dec 2026): a busted roof's pieces share
    // their peak and hips, so a click there was taken by whichever piece
    // came first in the list. The picked piece's own corner wins.
    const held = selection.length === 1 && selection[0].type === 'roof' ? selection[0].item : null;
    if (held && pickRoofs().includes(held)) {
      const i = roofNodeAt(held, world, ROOF_NODE_CATCH_PX);
      if (i != null) return { roof: held, i, d: Math.hypot(held.points[i].x - world.x, held.points[i].z - world.z) };
    }
    let best = null;
    pickRoofs().forEach(roof => {
      const i = roofNodeAt(roof, world, ROOF_NODE_CATCH_PX);
      if (i == null) return;
      const d = Math.hypot(roof.points[i].x - world.x, roof.points[i].z - world.z);
      if (!best || d < best.d) best = { roof, i, d };
    });
    return best;
  }
  function roofNodesInBox(a, b) {
    if (!filterAllows('roof')) return null;
    const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x);
    const minZ = Math.min(a.z, b.z), maxZ = Math.max(a.z, b.z);
    let best = null;
    pickRoofs().forEach(roof => {
      const list = (roof.points || []).map((p, i) => (p.x >= minX && p.x <= maxX && p.z >= minZ && p.z <= maxZ ? i : -1))
        .filter(i => i >= 0);
      if (list.length && list.length < roof.points.length && (!best || list.length > best.list.length)) best = { roof, list };
    });
    return best;
  }
  function pickRoofNodes(roof, list) {
    roofEdgeIdx = null;
    if (!(selection.length === 1 && selection[0].item === roof)) setSelection([{ type: 'roof', item: roof }]);
    moveState.node = { roof, list: list.slice() };
    syncBreakVerb();
    sayOnStrip(list.length === 1
      ? 'NODE picked: DELETE takes it out, or MOVE and drag it. SHIFT-click another node to pick two and BREAK ROOF between them.'
      : `${list.length} NODES picked: DELETE takes them out, MOVE and drag one to move them all, click one to pick just it`
        + (list.length === 2 ? ', or BREAK ROOF to split the roof between them.' : '.'));
  }

  // ONE DELETE PRESS, whichever control did the pressing. The button and the
  // two keys were separate implementations of the same sentence and only one
  // of them was ever taught anything new.
  const pressDelete = () => {
    if (activeCut() || modalUp()) return 0;
    if (moveState?.node) { deleteRoofNode(); return 1; }
    const gone = deleteSelection();
    if (gone) paint();
    return gone;
  };
  // ── the tool register ─────────────────────────────────────────────────────
  // ONE VARIABLE HOLDS WHICH TOOL IS ARMED, and it holds a tool id, never a
  // boolean. This was `let drawArmed = false` — correct while WALL was the only
  // tool on the page, and the wrong shape the moment a second one exists. A
  // seventeen-key column hung off its own state beside a live boolean gives the
  // page two ideas of what is armed; a drafter would then press SELECT, see the
  // column agree, and still commit a wall on the next tap, because the boolean
  // never heard about it. That is the same two-sources-of-truth failure this
  // page's own shell comment warns about for the active level, one panel over.
  //
  // SELECT IS THE RESTING TOOL, not "nothing armed". The old page has no
  // no-tool state (its Select is `standardTool('Select', …)`, one of the four),
  // and a column with no key lit looks exactly like a column that stopped
  // working. Pressing the armed key puts it back to select.
  //
  // WHAT THIS DOES NOT DO: it does not know how any tool behaves. Every gesture
  // still reads the register and decides for itself; the register only says
  // which one gets the press.
  const RESTING_TOOL = 'select';
  let activeTool = RESTING_TOOL;
  let drawStart = null;
  // THE PROTRACTOR IS AN INSTRUMENT NOW, lit or unlit like the T-square.
  // Movie, 5 Oct: "can we press the protractor and enter a number into the
  // ANGLE textbox and force the line to travel in that angle" -- "for LINE
  // WALLS and other similar commands (Outline)" -- then "allow them to enter
  // an angle but don't engage unless they light up the protractor" and "when
  // the protractor is lit the T square should be UNLIT".
  //
  // SO TWO FACTS: the angle the drafter typed (Enter in the ANGLE box keeps
  // it, and commits nothing), and whether the protractor is lit. Only both
  // together hold the run to that bearing; the hand then sets the length.
  let protractorOn = false;
  let typedAngle = null;
  // AND SINCE 17 OCT THEY ARE THREE INSTRUMENTS, one lit at a time. Movie:
  // "for the PROTACTOR - the user should be able to set it to 45 / or 30
  // degrees ... and then if they click on it its kindof like the T - but the
  // T is just for 90 degrees" -- "if they click the Protractor the T turns
  // off. if they click ANGLE it uses the ANGLE textbox and the typed angle is
  // used the ANGLE word is lit up and glow around the text box" -- "if they
  // enter and ANGLE eg 33 - it should take them that angle with their line
  // and lock it at that angle unless they enter a new angle or retouch the T
  // or the PROTRACTOR" -- "or if they go back to angle text box and delete
  // the number it will go back to swinigng free". So the PROTRACTOR turns the
  // run in steps of its own (protractorStep) and the ANGLE word is what locks
  // to the typed number.
  let angleOn = false;
  // NOT ON TOY. Movie: "i guess this should only be allowed if not in TOY
  // mode" -- TOY holds every run to the four axes already, and §6 takes the
  // instruments away.
  // THE BOARD IS NOT ASKED ANY MORE: a TOY drawing can only be holding an
  // angle a foot and a right angle can make, because anything else promoted
  // it on the way in. So the lock is the protractor's and the number's.
  const angleLockDeg = () => (angleOn && typedAngle != null
    ? typedAngle : null);
  // ONE LIT AT A TIME: whichever the drafter touched last holds the run.
  const lightInstrument = which => {
    tsquareOn = which === 'tsquare';
    protractorOn = which === 'protractor';
    angleOn = which === 'angle';
  };
  // The point along the locked bearing nearest the hand, either way along it
  // (the protractor folds a bearing to -90..90, so the hand picks the end, as
  // the typed angle always has). `step` rounds the bearing to the nearest
  // multiple of it: a quarter turn for a tool that only draws square, an
  // eighth for the outline on DRAFTING.
  const lockedPoint = (from, at, { step = null } = {}) => {
    const lock = angleLockDeg();
    if (lock == null || !from || !at) return null;
    const deg = step ? Math.round(lock / step) * step : lock;
    const rad = deg * Math.PI / 180;
    const [ux, uz] = step ? eighthTurn(deg) : [Math.cos(rad), -Math.sin(rad)];
    const t = (at.x - from.x) * ux + (at.z - from.z) * uz;
    return { x: from.x + ux * t, y: 0, z: from.z + uz * t };
  };
  // WALL AND LINE ARE ONE GESTURE. Movie, 5 Oct: "make the line act like the
  // WALL everything the same WALL works good". Same presses, same chaining,
  // same instruments and typed boxes; only the record each piece writes
  // differs (commitDrawn).
  // AND RAILING (jb, 30 Nov 2026): drawn corner to corner like a wall, each
  // piece one railing (model/25).
  const drawsRun = () => activeTool === 'wall' || activeTool === 'line' || activeTool === 'railing';
  // Where the wall gesture's pointer went down, and whether that press opened
  // the run. Read by the pointerup that places the line; see its comment.
  let wallPress = null;
  const toolListeners = [];
  // ROOM TAG armed: the strip names the first tag and says Tab steps it
  // (model/08 roomTagToolArmed).
  toolListeners.push(next => { if (next === 'roomtag') roomTagToolArmed(); });
  toolListeners.push(next => {
    if (next === 'areatag') sayOnStrip('BUILDING AREA TAG: click to place MAIN FL, 2ND FL and TOTAL AREA in one tag.');
  });
  // ROOF ON A STOREY ASKS WHICH ROOF TO DRAW (Movie, 21 Oct: "when i click
  // on the ROOF command now, nothing really happens, instead, lets make a
  // POPUP"). Any other tool puts a half-drawn one down.
  toolListeners.push(next => {
    if (next !== 'roof') {
      if (roofPickCard) roofPickCard.hidden = true;
      shedRoof = null;
      return;
    }
    // AND ON THE ROOF PLAN (jb, 13 Nov 2026), where only the ROOF PIECE
    // can be drawn: the single slope and gable roofs bear on the walls of
    // the storey below the one they are drawn on, and the ROOF plan has none.
    const onRoofPlan = !boneyardActive && activeLevelId() === ROOF_LEVEL_ID;
    if (roofPickCard && (storeyHere() || onRoofPlan)) {
      roofPickCard.querySelectorAll('[data-roof-kind="shed"], [data-roof-kind="gable"]')
        .forEach(button => { button.hidden = !storeyHere(); });
      const note = roofPickCard.querySelector('[data-roof-pick-note]');
      if (note) {
        note.textContent = storeyHere() ? 'Drawn here, it sits on the walls of the storey below.'
          : 'A ROOF PIECE or HIP ROOF drawn here sits on the top storey: a piece is one plane, its EAVE named after the outline; a hip is drawn on the wall line and gets the overhang.';
      }
      roofPickCard.hidden = false;
    }
  });
  const setTool = id => {
    const roster = window.DraftToolRoster;
    // An unknown id would silently arm nothing and read as "select is on",
    // which is a broken state that looks like a working one.
    //
    // §6, "no other tools": THE REGISTER ASKS THE SAME FUNCTION THE KEYPAD
    // ASKS. Greying a key is presentation and presentation can be got round --
    // a keyboard shortcut, a restored session, a tool that arms itself when a
    // gesture finishes. Refusing here is what makes the board a rule rather
    // than a look, and it falls back to the resting tool for the same reason
    // an unknown id does: there is no such thing as no tool.
    const next = roster && roster.availableOn(id) ? id : RESTING_TOOL;
    activeTool = next;
    // A LINE ON THE REPORT'S TRAIL (error-report.js): which tool was armed
    // is the first thing a fault report is read for.
    if (window.DraftErrorReport) window.DraftErrorReport.note(`tool ${next}`);
    // THE BRUSH'S PRESS GOES DOWN AND ITS LOAD STAYS UP. Movie, 20 Sep: "if
    // they change to WALL command and start drawing a wall those 'selected'
    // drafting brush properties will remain". The brush takes pointerdown
    // whole, so a tool armed under it could never be reached -- but clearing
    // what it is holding here would delete the very thing that sentence asks
    // to survive. Two facts, and only one of them is about the tool.
    if (next !== RESTING_TOOL) brushOn = false;
    // A PLACING TOOL PUTS MOVE DOWN (jb, 2 Dec 2026: pantry shelves "aren't
    // placing"). MOVE stays lit while something is picked, and its press
    // came before the tool's, so a CORNER cabinet slid with MOVE and then
    // BUILT-INS armed ate every press on the wall: the cabinet's MOVE took
    // them and no shelf went in. Arming any tool but SELECT ends the MOVE.
    if (next !== RESTING_TOOL && moveState?.on) endMove();
    // Any half-finished gesture belongs to the tool being put down. Carrying an
    // anchor across a tool change is how a chain commits into the next tool's
    // first tap -- and the beam's anchor is a second one of exactly the same
    // kind, so it goes the same way. Leaving it would let a beam started under
    // BEAM finish under COLUMN.
    drawStart = null;
    beamStart = null;
    stretchState = { a: null, b: null, base: null };
    canvas.style.cursor = next === RESTING_TOOL ? '' : 'crosshair';
    // The instrument strip is a third reader of the same fact, added by #398
    // against the boolean this replaced. It reads the register now like
    // everything else does.
    stripRefresh();
    toolListeners.forEach(fn => fn(next));
  };

  // A drawn endpoint snaps to an existing corner exactly as a dragged one
  // does, and for the same reason: landing ON a corner is what makes the join
  // mitre. Nothing is moving during a draw, so nothing is excluded.
  //
  // THE T-SQUARE GOES FIRST AND THE CORNER SNAP MAY ONLY SLIDE ALONG IT. A
  // snap that pulled the run off square would make the instrument a
  // suggestion, and an instrument a drafter cannot trust is worse than no
  // instrument.
  //
  // THIS COMMENT USED TO SAY THAT AND THE CODE DID NOT DO IT. It cited
  // "squareTo's second half"; squareTo has no second half, and cornerSnap was
  // an unrestricted nearest-vertex search. Measured in
  // proto/tsquare-snap-override.js: with the T-square lit, a bait corner
  // 0.06 ft off the axis and inside the 0.129 ft radius pulled the endpoint
  // onto itself -- (0,0) -> (4, 0.06) where squaring gives (4, 0). A comment
  // describing behaviour the code does not have is worse than no comment: it
  // is the reason nobody looked.
  // WHOLE FEET IN TOY, ON THE NUMBER THAT REACHES commitWall. §1 says that in
  // those words, and it is the whole of the difference between a constraint
  // and a display convention: rounding the readout would show 12'-0" over a
  // wall the file records as 12.037, and the drafter would find out later,
  // from a dimension string that disagrees with the plan it measures.
  //
  // MEASURED FROM THE START, NOT ROUNDED IN PLACE. The run's LENGTH is what
  // lands on the foot, so the far end moves to make it so; rounding the
  // endpoint's coordinates instead would give whole-foot positions and a
  // fractional length whenever the start was itself fractional -- which it is,
  // on any drawing that existed before TOY.
  //
  // AND IT ROUNDS AFTER THE SNAP, so a corner the snap legitimately reached is
  // not then nudged off it. A snap that lands on a real corner is the one case
  // where the foot gives way: the corner is where the geometry actually joins.
  // THE FOOT IS ROUNDED FOR TWO REASONS AND THE SWITCH REACHES ONE OF THEM.
  // Read this beside `squaring()` -- same shape, same reason. `||` is what
  // makes the rule one rule: nothing is rounded unless the light is lit, and
  // the light is lit until the drafter turns it off.
  //
  // AND IT ROUNDS DISTANCE ONLY. onTheFoot takes the run's LENGTH to the
  // nearest foot along the direction the hand gave it; it does not square.
  // The T-SQUARE is a different instrument and this is not a second one.
  const onTheFoot_if = () => footOn;

  // `minFeet` IS A DRAWING RULE, NOT A ROUNDING RULE, which is why it is a
  // parameter rather than the constant it used to be. A run being DRAWN is at
  // least a foot long: round it to nothing and the press commits a wall of no
  // length, which the reader drops. A point being DRAGGED has no such floor --
  // a corner nudged four inches with the light lit SHOULD round back to where
  // it started and stay there, and forcing it a whole foot would make the
  // light a thing that moves geometry the hand did not.
  // The least a drawn run can be is one step: a foot, 6" or 1" (footStepIn).
  const onTheFoot = (from, pt, minFeet = footStepFt()) => {
    if (!from) return pt;
    const dx = pt.x - from.x, dz = pt.z - from.z;
    // One of these is zero under the square, so this is the run's length.
    const len = Math.hypot(dx, dz);
    if (len < 1e-9) return pt;
    const feet = Math.max(minFeet, quantiseFeet(len));
    return { x: from.x + (dx / len) * feet, y: 0, z: from.z + (dz / len) * feet };
  };


