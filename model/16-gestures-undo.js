// MODEL.html's page script, part 16 of 22: pan and zoom, the SHIFT tap, half-finished gestures, a note's words, UNDO / REDO.
//
// Stage 2 of the split (Movie, 24 Oct: "how can we reduce the MODEL.html
// size in a nice organized way"): the one script the page carried, cut
// at its own section headings and moved here verbatim, in order. The
// parts load one after another as classic scripts and share one scope,
// as they did inside the page; the indent is the page's, kept so every
// line reads as it did there.

  // ── pan and zoom ──────────────────────────────────────────────────────────
  let dragging = null;
  // One drag for both gestures: `kind` says whether the press took a corner or
  // the wall's body, and `before` is the list of pooled vertices it will move
  // with the numbers they started with.
  let moveDrag = null;
  // ── HOW FAR A DRAG HAS GONE, IN THE LENGTH BOX (Movie, 24 Oct) ─────────
  //
  // "when i 'strech' stuff can the LENGTH box show the measured number of
  // how far i am moving the STRETCH from the origin point". Every drag that
  // moves something -- a wall's body or corner, an assembly, a selection
  // under MOVE, an opening sliding, a note, a stair -- reads its distance
  // from where the press took it while the button is down. The corners
  // say what they actually moved (a wall's body only goes square to
  // itself); the rest, how far the hand is from the press.
  //
  // READ IN PAINT, after the drag's own handler has moved what it moves, so
  // the number is this move's and not the last one's.
  const liveDragFt = () => {
    const d = moveDrag;
    if (d && d.active) {
      if (d.kind === 'opening' && d.opening) return Math.abs((Number(d.opening.offset) || 0) - (Number(d.was) || 0));
      if (d.kind === 'gablewall') return Math.abs((d.setback ?? d.from) - d.from);
      if (d.kind === 'roofend') return Math.abs((d.over ?? d.from) - d.from);
      const first = Array.isArray(d.before) && d.before.find(b => b && b.vtx);
      if (first) return Math.hypot(first.vtx.x - first.x, first.vtx.z - first.z);
      if (d.grab && cursorWorld) return Math.hypot(cursorWorld.x - d.grab.x, cursorWorld.z - d.grab.z);
    }
    const m = moveState && moveState.drag;
    if (m && m.moved) {
      if (m.kind === 'opening' && m.opening) return Math.abs((Number(m.opening.offset) || 0) - (Number(m.was) || 0));
      if (m.at && cursorWorld) return Math.hypot(cursorWorld.x - m.at.x, cursorWorld.z - m.at.z);
    }
    return null;
  };
  // ── A LONE SHIFT TAP BREAKS A CORNER (Movie, 24 Oct) ─────────────────
  //
  // "we should add the disconnect option for corners, but not with a popup
  // ... if the user selects a corner node ... will break the nodes and the
  // user will control one of the lines (if they selected the node and
  // selected one of the line at the beginning it will give them control of
  // that line, but if they only selected a node it will randomly give them
  // control of one", and then "choose NODE (and line if desired) and then
  // press SHIFT --- just shift once".
  //
  // ONCE, ON ITS OWN: SHIFT pressed and let go with no press, no other key
  // and no drag between. SHIFT+click still adds to a selection, SHIFT held
  // through a wall drag still lets its corners go, and SHIFT with a drawing
  // tool up still lines up on a node -- none of those is a lone tap, or
  // under SELECT.
  //
  // The corner under the hand is broken: the picked wall's end there comes
  // free and follows the hand until a click puts it down (one UNDO joins it
  // again); Esc joins it back at once.
  let shiftTap = null;
  window.addEventListener('keydown', e => {
    if (e.key === 'Shift' && !e.repeat) shiftTap = { clean: true };
    else if (shiftTap) shiftTap.clean = false;
  }, true);
  window.addEventListener('pointerdown', () => { if (shiftTap) shiftTap.clean = false; }, true);
  window.addEventListener('keyup', e => {
    if (e.key !== 'Shift') return;
    const tap = shiftTap;
    shiftTap = null;
    if (tap?.clean) breakCornerByShift();
  }, true);
  // THE CORNER AND THE WALL THAT COMES FREE: the picked wall's end under the
  // hand; with no wall picked, any wall's end there, the first that shares it.
  const cornerToBreak = () => {
    if (!cursorWorld) return null;
    const reach = CORNER_GRAB_PX / view.scale;
    const near = v => v && Math.hypot(v.x - cursorWorld.x, v.z - cursorWorld.z) <= reach;
    const picked = selectedSegment();
    if (picked && walls().includes(picked)) {
      const v = [picked.start, picked.end].find(near);
      return v ? { run: picked, v } : null;
    }
    let best = null;
    walls().forEach(w => [w.start, w.end].forEach(v => {
      if (!near(v)) return;
      const d = Math.hypot(v.x - cursorWorld.x, v.z - cursorWorld.z);
      if (!best || d < best.d) best = { run: w, v, d };
    }));
    return best;
  };
  const breakCornerByShift = () => {
    if (activeTool !== RESTING_TOOL || moveDrag || modalUp()) return;
    const hit = cornerToBreak();
    if (!hit) return;
    const { run, v } = hit;
    if (![...walls(), ...lines()].some(r => r !== run && (r.start === v || r.end === v))) {
      sayOnStrip('Nothing else meets at that corner -- there is nothing to break.');
      return;
    }
    // detachCorner frees the PICKED wall's end; picked here so it is this one.
    setSelection([{ type: 'wall', item: run }]);
    const before = [{ vtx: v, x: v.x, z: v.z, offX: v.offX, offZ: v.offZ }];
    const at = { x: v.x, y: 0, z: v.z };
    moveDrag = { kind: 'corner', body: run, grab: at, before, follow: [],
      sx: pointerScreen?.x ?? 0, sy: pointerScreen?.y ?? 0, active: true, carry: true };
    detachCorner(moveDrag, v);
    sayOnStrip('Corner broken -- this wall\'s end follows the hand; click to put it down, Esc joins it back.');
    paint();
  };
  // THE CLICK THAT PUTS THE CARRIED END DOWN is nothing else: its press is
  // kept from the page, and its release ends the drag as any release does.
  canvas.addEventListener('pointerdown', e => {
    if (!moveDrag?.carry) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    moveDrag.carry = false;
  }, true);
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !moveDrag?.carry) return;
    e.stopImmediatePropagation();
    const md = moveDrag;
    moveDrag = null;
    const { shared, fresh } = md.loose;
    fresh.forEach((f, i) => {
      if (md.body.start === f.vtx) md.body.start = shared[i].vtx;
      if (md.body.end === f.vtx) md.body.end = shared[i].vtx;
      const k = vertexPool.indexOf(f.vtx);
      if (k >= 0) vertexPool.splice(k, 1);
    });
    sayOnStrip('Corner joined again.');
    paint();
  }, true);
  syncDragLength = () => {
    const ft = liveDragFt();
    if (ft == null || document.activeElement === lengthBox) return;
    lengthBox.value = feetLabel(ft);
    lengthBox.classList.add('live');
  };

  // ── EVERY HALF-FINISHED GESTURE, PUT DOWN ────────────────────────────
  //
  // Movie, 27 Sep: *"do we have control over anything that happens when the
  // right mouse button is clicked, could we make it do more things i don't
  // think i've used the right click yet"*. He had not used it because it had
  // nothing to use: this page had no contextmenu handler at all, so the right
  // button PLACED A WALL POINT -- pointerdown never asked which button -- and
  // opened the browser's own menu over the drawing at the same time.
  //
  // THE OLD PAGE ALREADY RULED WHAT IT SHOULD DO. MODEL.dc.html:11320's
  // _onRightClick cancels the window selection, the extend, the wall, the
  // line, the floor, the outline and the cut, and clears NO selection. That
  // is the verb this page gets.
  //
  // AND WRITING IT DOWN FOUND THAT ESCAPE HAD BEEN LYING. Escape's own note
  // says it "puts down every other half-taken gesture on this page", and it
  // clears three of them -- the wall's anchor, the ruler's measure and the
  // unfinished bone. The CUT's first press, the BEAM's anchor, the FLOOR's
  // trace and the OUTLINE's trace all survived it, because the only thing
  // that ever cleared those was a TOOL CHANGE (the toolListener at :9018). So
  // a drafter four corners into a floor pressed Escape, saw nothing happen,
  // and pressed it again.
  //
  // ONE LIST, TWO CALLERS, which is what makes the claim checkable: Escape
  // and the right button cannot come to different opinions about what a
  // half-finished gesture is.
  //
  // LIVE DRAGS ARE NOT IN IT. bandDrag, moveDrag and wallPress are pointer
  // captures that end on their own pointerup; dropping one from under the
  // capture would leave the browser holding a pointer this page had
  // forgotten about. A gesture here is one that PERSISTS BETWEEN PRESSES.
  const cancelGestures = () => {
    const had = !!(drawStart || rulerFrom || cutStart || beamStart || elevLineStart
      || elevSnapStart || elevShapePts.length || elevDimPts.length
      || outlineCorners.length || floorCorners.length || shapeCorners.length || holeCorners.length || dimPoints.length
      || stretchState.a || stairHand.at || draftCommandsBusy());
    if (typeof lineArcCancel === 'function') lineArcCancel();
    // ELEVATION POINTS being dropped (model/24) stop.
    if (window.ModelGround) window.ModelGround.cancelPlacing();
    // + ELECTRIC placing or WIRE (model/33) stops.
    window.ModelElectricHand?.cancel();
    if (window.ModelRailings) window.ModelRailings.cancelPostMode();
    draftCommandsCancel();
    drawStart = null;
    stretchState = { a: null, b: null, base: null };
    if (dimPlacing) dimKeep();
    // A STAIR IN HAND goes; the tool stays up for the next first step.
    if (stairHand.at) { stairHand.at = null; syncStairPick(); }
    dimPoints = [];
    dimPlacing = false;
    rulerFrom = null;
    beamStart = null;
    cutStart = null;
    cutEnd = null;
    elevLineStart = null;
    elevSnapStart = null;
    elevSnapPress = null;
    elevNotePress = null;
    elevPointerTip = null;
    elevShapePts = [];
    elevDimPts = [];
    elevDimPlacing = false;
    elevSnapLit = null;
    planNotePress = null;
    planPointerTip = null;
    outlineCorners = [];
    floorCorners = [];
    shapeCorners = [];
    holeCorners = [];
    outlineFamily = null;
    return had;
  };

  // THE RIGHT BUTTON PUTS THE GESTURE DOWN, and takes the browser's menu with
  // it. preventDefault unconditionally -- a menu over the sheet is wrong even
  // when there is nothing to cancel -- but the repaint only when something
  // actually changed, because a full canvas redraw for a press that did
  // nothing is the cost the hover branch's note is about.
  // THE CANCEL NOW RIDES THE RIGHT BUTTON'S RELEASE (endDrag), so a right DRAG
  // can pan without putting the gesture down. The menu is still refused here.
  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
  });

  // ── PANNING WITHOUT THE LEFT BUTTON (Movie, 4 Oct) ─────────────────────
  //
  // A left drag on empty sheet now draws the selection box, so the pan moves:
  // the RIGHT button drags the sheet (a right click that does not travel
  // still puts the gesture down, as it always has), and on a touch screen
  // TWO FINGERS drag it. `touchPts` is every finger on the glass.
  const touchPts = new Map();
  let twoPan = null;
  const touchMid = () => {
    const pts = [...touchPts.values()];
    return { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
  };
  const startPan = (x, y, extra = {}) => ({ sx: x, sy: y, cx: view.cx, cz: view.cz, moved: 0,
    // On an elevation a pan moves the painter's frame, not the plan's view.
    elev: drawing && activeCut() && elevFrame ? { ...elevFrame } : null,
    ...extra });
  const panElev = (pan, dx, dy) => {
    if (!pan.elev) return false;
    const cutNow = activeCut();
    if (!cutNow) return false;
    elevPin = { pxPerFt: pan.elev.pxPerFt, uMin: pan.elev.uMin, yTop: pan.elev.yTop,
      x0: pan.elev.x0 + dx, y0: pan.elev.y0 + dy };
    elevPinFor = String(cutNow.id || cutNow.name);
    paint();
    return true;
  };
  // THE STAIR WORKSPACE TAKES A PRESS AS ENLARGE / SPLIT, and nothing else:
  // it is a drawing to read, not a sheet to draw on.
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !stairWorkspaceOn() || modalUp()) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (stairPane !== 'split') stairPane = 'split';
    else {
      const r = canvas.getBoundingClientRect();
      const box = stairWorkspaceBox();
      stairPane = window.DraftStairSection.paneAtY(e.clientY - r.top - box.y, box.h);
    }
    paint();
  });
  // THE ROOM'S END WALL TAKES THE PRESS FIRST, while there is one to move.
  // Registered before the tools' own listeners so a press on the line is
  // never also a selection box or a pan.
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || activeCut() || modalUp()) return;
    const pick = roomPick();
    if (!pick) return;
    const r = canvas.getBoundingClientRect();
    if (!nearRoomLine(pick, e.clientX - r.left, e.clientY - r.top)) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    roomDrag = { pointerId: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
    paint();
  });
  canvas.addEventListener('pointermove', e => {
    if (!roomDrag || e.pointerId !== roomDrag.pointerId) return;
    e.stopImmediatePropagation();
    const pick = roomPick();
    if (!pick) { roomDrag = null; return; }
    const r = canvas.getBoundingClientRect();
    const w = toBuilderFrame(toWorld(e.clientX - r.left, e.clientY - r.top));
    const { a, inward, range } = pick.over;
    const t = (w.x - a.x) * inward.x + (w.z - a.z) * inward.z;
    const next = Math.max(range.lo, Math.min(range.hi, Math.round(t)));
    if (next !== pick.over.depthFt) {
      roomOverFt = next;
      sayOnStrip(`${roomPickWords(roomPick().over)}. Press the bone to build.`);
    }
    paint();
  });
  const endRoomDrag = e => {
    if (!roomDrag || e.pointerId !== roomDrag.pointerId) return;
    e.stopImmediatePropagation();
    roomDrag = null;
    paint();
  };
  // SHIFT ADDS OR REMOVES, which is what the mode help line promises and the
  // only way to build a selection of more than one by clicking. A shift-click
  // on something already selected takes it OUT -- the old page's own toggle,
  // and the reason the help says "adds or removes" rather than "adds"; a
  // shift-click on it again puts it back.
  // ASSEMBLING, EVERY CLICK IS A SHIFT-CLICK: the set is being built, and a
  // click that threw it away would make the drafter start over.
  // A shift-click on empty space keeps the selection. Clearing it would make
  // an inaccurate shift-click destroy the set a drafter just built.
  function shiftToggle(hit) {
    if (!hit) return;
    const at = selection.findIndex(entry => entry.item === hit.item);
    // ASSEMBLING TAKES A WHOLE ASSEMBLY AT A CLICK: a WC picked by one of its
    // walls goes in entire, rather than that one wall being pulled out of the
    // WC into the new unit.
    const owner = activeTool === 'assembly' ? groupOf(hit) : null;
    const whole = owner ? itemsOfGroup(owner) : withGroup(hit);
    setSelection(at >= 0
      ? selection.filter(entry => !whole.some(w => w.item === entry.item))
      : selection.concat(whole.filter(w => !selection.some(entry => entry.item === w.item))));
  }

  canvas.addEventListener('pointerup', endRoomDrag);
  canvas.addEventListener('pointercancel', endRoomDrag);
  // ── EDITING A NOTE'S WORDS ─────────────────────────────────────────────
  // A double-click on a note opens its words in a box laid over the note
  // itself (Movie, 10 Oct). ENTER starts a new line (jb, 14 Dec 2026); the
  // CLOSE chip under the box, a click away or Ctrl+Enter keeps, Escape puts
  // it back (noteCloseChip). One edit, one undo. A note
  // emptied out keeps its old words: the format has no note without any.
  const editNoteText = note => {
    const rect = canvas.getBoundingClientRect();
    const b = noteBox(note);
    // The rich box (noteRichBox): Ctrl+B / I / U mark the picked words.
    const box = noteRichBox({ body: note.body, fmt: note.fmt, caps: note.caps !== false });
    box.dataset.noteEdit = '';
    Object.assign(box.style, { position: 'fixed', left: `${rect.left + b.left}px`,
      top: `${rect.top + b.top}px`, minWidth: `${Math.max(180, b.width)}px`, zIndex: 50 });
    let settled = false;
    let dropChip = null;
    const settle = keep => {
      if (settled) return;
      settled = true;
      dropChip?.();
      // A note with a CAPS switch (the NOTE panel) stores the words as
      // typed and the painter capitalises; one from before the switch is
      // capitalised here, as it always was.
      const { text: typed, fmt: marks } = noteRichValue(box);
      const body = typeof note.caps === 'boolean' ? typed : typed.toUpperCase();
      const fmt = noteFmtFor(marks, typed, body);
      box.remove();
      const sameFmt = JSON.stringify(fmt) === JSON.stringify(Array.isArray(note.fmt) ? note.fmt : []);
      if (!keep || !body || (body === note.body && sameFmt)) return;
      undoStack.push(brushUndoStep([note]));
      note.body = body;
      if (fmt.length) note.fmt = fmt;
      else delete note.fmt;
      // A STAIR ANNOTATION retyped is the drafter's own note from now on
      // (model/35): its words stop following the stairs. UNDO brings it back.
      delete note.stairInfo;
      markDirty();
      paint();
    };
    box.addEventListener('keydown', ev => {
      ev.stopPropagation();
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); settle(true); return; }
      if (ev.key === 'Escape') { ev.preventDefault(); settle(false); return; }
      noteRichKey(ev);
    });
    box.addEventListener('blur', () => settle(true));
    document.body.appendChild(box);
    dropChip = noteCloseChip(box, () => settle(true));
    box.focus();
    selectAllIn(box);
  };
  // A STAIR'S WIDTH, CHANGED ON THE PLAN (Movie, 25 Oct: "allow the user to
  // change that number on the plan to change the width too"): a double-click
  // on the mark opens a box on it; ENTER sets the width, Esc leaves it.
  const stairWidthMarkAt = (sx, sy) => stairWidthMarks.find(m => {
    const dx = sx - m.x, dy = sy - m.y;
    const c = Math.cos(-m.angle), s2 = Math.sin(-m.angle);
    const lx = dx * c - dy * s2, ly = dx * s2 + dy * c;
    return Math.abs(lx) <= m.w / 2 + 2 && Math.abs(ly) <= m.h / 2 + 2;
  }) || null;
  const editStairWidthAt = (mark, clientX, clientY) => {
    const box = document.createElement('input');
    box.type = 'number';
    box.id = 'stair-width-edit';
    box.dataset.stairWidthEdit = '';
    box.min = '36';
    box.step = '1';
    // The mark says the first leg as drawn, wider beside an exterior wall
    // (legWiden); the box edits the flight's own width under it.
    // EACH FLIGHT ITS OWN (jb, 1 Dec 2026: "when i change middle landing
    // width the bottom changes, should stay as is"): the figure's flight
    // alone changes; the others stay where they are.
    const leg = Number.isInteger(mark.leg) ? mark.leg : 0;
    const extra = Number.isFinite(mark.extraIn) ? mark.extraIn : (Number(mark.stair.legWiden?.[0]?.in) || 0);
    const ownIn = window.DraftStairGeometry.stairFlightWidthFt(mark.stair, leg) * 12;
    box.value = String(Math.round(ownIn + extra));
    box.style.cssText = `position:fixed;left:${clientX - 30}px;top:${clientY - 12}px;width:60px;z-index:60;`;
    let done = false;
    const settle = keep => {
      if (done) return;
      done = true;
      const value = box.value;
      box.remove();
      if (keep && Math.abs(Number(value) - Math.round(ownIn + extra)) > 1e-6) {
        setStairFlightWidth(mark.stair, leg, Number(value) - extra);
        showSelectionProps();
        renderObjProp();
      }
      paint();
    };
    box.addEventListener('keydown', ev => {
      ev.stopPropagation();
      if (ev.key === 'Enter') { ev.preventDefault(); settle(true); }
      if (ev.key === 'Escape') { ev.preventDefault(); settle(false); }
    });
    box.addEventListener('blur', () => settle(false));
    document.body.appendChild(box);
    box.focus();
    box.select();
  };
  canvas.addEventListener('dblclick', e => {
    if (!drawing || activeTool !== RESTING_TOOL || activeCut() || stairWorkspaceOn()) return;
    const r = canvas.getBoundingClientRect();
    const mark = stairWidthMarkAt(e.clientX - r.left, e.clientY - r.top);
    if (!mark) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    editStairWidthAt(mark, e.clientX, e.clientY);
  });
  // A DIMENSION'S FIGURE, TYPED ON THE PLAN (jb, 27 Nov 2026: "if the user
  // clicks directly on the dimension text it would be cool to change it
  // directly there too"). A double-click on a dimension opens a box over the
  // figure; ENTER runs driveDimension -- the same as the LENGTH box and OBJ /
  // PROP's SET TO -- as a click away does; Esc leaves it. A double-click, not a
  // click: one click picks the dimension, and a second on the same spot
  // steps down to what is under it, so the dimension is taken back first.
  // WORDS ON A DIMENSION, IN THE SAME BOX (jb, 13 Dec 2026: "double click
  // the dims and change what is say or add to it (i want to add HEEL after
  // this dimension)"). The box opens with what the dimension says now and
  // the caret at its end. ENTER:
  //   - the figure still in it with words around it -> `text` '<> HEEL':
  //     the words stay on and the figure still follows the length;
  //   - blank (or just <>) -> back to the plain measured figure;
  //   - a plain length on a plan dimension -> driveDimension, as before;
  //   - anything else -> fixed words in place of the figure.
  // One 'props' UNDO step. `dimWordsBox` is shared with the elevations and
  // sections (model/13), whose hand dims take words the same way.
  const dimWordsBox = ({ clientX, clientY, figure, template, onDone }) => {
    document.getElementById('dim-figure-edit')?.remove();
    const F = window.DraftFormatters;
    const shown = F.dimensionText(figure, template);
    const box = document.createElement('input');
    box.type = 'text';
    box.id = 'dim-figure-edit';
    box.dataset.dimFigureEdit = '';
    box.value = shown;
    box.title = 'Add words before or after the figure (1\'-0" HEEL), type a new figure, or clear it for the measured figure. ENTER or a click away keeps it, Esc leaves it.';
    const w = Math.max(150, Math.min(360, shown.length * 9 + 60));
    box.style.cssText = `position:fixed;left:${clientX - w / 2}px;top:${clientY - 14}px;width:${w}px;z-index:60;`
      + 'font:inherit;text-align:center;padding:3px 4px;';
    let done = false;
    const settle = keep => {
      if (done) return;
      done = true;
      const value = box.value;
      box.remove();
      if (keep && value.trim() !== shown.trim()) onDone(value, F.dimensionTemplate(value, figure));
      showSelectionProps();
      renderObjProp();
      stripRefresh();
      paint();
    };
    box.addEventListener('keydown', ev => {
      ev.stopPropagation();
      if (ev.key === 'Enter') { ev.preventDefault(); settle(true); }
      if (ev.key === 'Escape') { ev.preventDefault(); settle(false); }
    });
    // A CLICK AWAY KEEPS WHAT WAS TYPED (jb, 28 Dec 2026: "if i change it
    // directly on the plan, the text goes back to just what the dimension
    // says"), as OBJ / PROP's WORDS box does. Only Esc leaves it.
    box.addEventListener('blur', () => settle(true));
    document.body.appendChild(box);
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
    return box;
  };
  // Put words on a record (plan dimension or view dim mark), one UNDO step.
  const setDimWords = (item, template, figure) => {
    const had = typeof item.text === 'string' && item.text.trim() ? item.text : '';
    if (had === template) return;
    undoStack.push({ kind: 'props', edits: [{ item, before: { ...item } }] });
    if (template) item.text = template; else delete item.text;
    markDirty();
    sayOnStrip(template ? `Dimension reads ${window.DraftFormatters.dimensionText(figure, template)}`
      + (template.includes('<>') ? ' (the figure still follows the length).' : ' (fixed words).')
      + ' Double-click and clear it for the measured figure.'
      : 'Dimension back to its measured figure.');
  };
  // A SLID ROW CATCHES A BG ROW'S LINE (jb, 14 Dec 2026: the 2ND FL lit as
  // BG behind the MAIN FL, "so i can line up the dimensions floor to
  // floor"). Every BG string parallel to the row is a line it can land on;
  // the nearest within the one snap rule's node reach (2" on the plan, 4 px
  // floor, 16 px cap) wins, and Ctrl held turns it off as it does every
  // catch. Returns the travel that puts the row on that line, or null.
  const bgDimRowCatch = (md, travel) => {
    if (typeof bgDimensions !== 'function' || !snapLive() || !md.row.length) return null;
    const reach = reachFt('node');
    if (!(reach > 0)) return null;
    const n = md.normal;
    const at = p => p.x * n.x + p.z * n.z;
    const from = at(md.row[0].start);
    let best = null, bestD = reach;
    bgDimensions().forEach(d => {
      const m = dimNormal(d);
      if (Math.abs(m.x * n.z - m.z * n.x) > 1e-6) return;
      const to = at(d.start) - from;
      const off = Math.abs(to - travel);
      if (off <= bestD) { bestD = off; best = to; }
    });
    return best == null ? null : Math.round(best * 1e6) / 1e6;
  };
  // The figure as the plan painted it (units and all), else as it would be.
  const planDimFigure = dim => {
    const plate = dimTextPlates.find(p => p.dimension === dim && typeof p.figure === 'string');
    if (plate) return plate.figure;
    const was = Math.hypot(dim.end.x - dim.start.x, dim.end.z - dim.start.z);
    return window.DraftFormatters.formatDimension(was, drawing?.units, dim.units, dim.round);
  };
  const editDimensionAt = (dim, clientX, clientY) => {
    const figure = planDimFigure(dim);
    dimWordsBox({ clientX, clientY, figure, template: dim.text, onDone: (value, template) => {
      if (!(drawing.dimensions || []).includes(dim)) return;
      // A PLAIN LENGTH still slides the window (dim-set-to, 27 Nov 2026).
      if (template && !template.includes('<>')) {
        const parsed = readLength(value);
        if (parsed.ok) { driveDimension(parsed.inches / 12, dim); return; }
      }
      setDimWords(dim, template, figure);
    } });
  };
  canvas.addEventListener('dblclick', e => {
    if (!drawing || activeTool !== RESTING_TOOL || activeCut() || stairWorkspaceOn()) return;
    if (!filterAllows('dimension')) return;
    const rect = canvas.getBoundingClientRect();
    const world = toWorld(e.clientX - rect.left, e.clientY - rect.top);
    const dim = dimTextAt(world)?.dimension || dimensionAt(world);
    if (!dim) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    moveDrag = null;
    setSelection([{ type: 'dimension', item: dim }]);
    paint();
    editDimensionAt(dim, e.clientX, e.clientY);
  });
  canvas.addEventListener('dblclick', e => {
    if (!drawing || activeTool !== RESTING_TOOL || activeCut() || stairWorkspaceOn()) return;
    const rect = canvas.getBoundingClientRect();
    const note = noteAt(toWorld(e.clientX - rect.left, e.clientY - rect.top));
    if (!note) return;
    e.preventDefault();
    moveDrag = null;
    setSelection([{ type: 'note', item: note }]);
    paint();
    editNoteText(note);
  });
  // A DOUBLE-CLICK ON A FLOOR BRINGS ITS HOLES FORWARD (jb, 17 Dec 2026),
  // model/11 focusFloorHoles. After a dimension's figure and a note, which
  // have their own double-clicks; never inside a hole already lit.
  canvas.addEventListener('dblclick', e => {
    if (!drawing || activeTool !== RESTING_TOOL || activeCut() || stairWorkspaceOn() || e.defaultPrevented) return;
    if (!filterAllows('floor') && !filterAllows('hole')) return;
    const rect = canvas.getBoundingClientRect();
    const world = toWorld(e.clientX - rect.left, e.clientY - rect.top);
    if (noteAt(world)) return;
    if (focusFloorHoles(world)) e.preventDefault();
  });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) endHoleFocus();
  });
  // ── WHAT A CLICK WOULD TAKE, BESIDE THE CURSOR (Movie, 13 Oct) ───────
  //
  // "can we make a little text area come up along side the cursor when it
  // rolls over items so the user can identify what it would select if they
  // clicked at that time". He was trying to pick a garage door out of the wall
  // it sits in, with a dimension string and a room tag over the same few
  // pixels, and the page only told him afterwards -- "NOTHING THERE. PRESS
  // SOMETHING OF THE SAME KIND".
  //
  // IT ASKS hitAt, THE FUNCTION THE CLICK ITSELF ASKS. Not a second hit test:
  // hitAt carries the precedence (a tag beats the floor it names, a vertex
  // beats the segments through it) AND the OBJECT TYPE filters, through
  // filterAllows. So the label cannot disagree with what a press would
  // actually give -- which is the whole of its usefulness.
  //
  // AND THAT MAKES IT A READ-OUT OF THE FILTERS TOO, which is Movie's own
  // case: with DOOR/WIN switched off, hovering the garage door names the WALL
  // behind it. He asked which of the two it should say and the answer is this
  // one -- a label naming a door that a click cannot take would be the page
  // lying about the outcome, and he would be no wiser about why.
  //
  // NAMED BY shortName, the brush chip's own words, so the thing he is about
  // to copy properties from reads the same in both places.
  const hoverName = document.getElementById('hover-name');
  // The types hitAt can return, each said as the thing rather than the kind.
  // Defensive about fields: a label is not worth a thrown error over a record
  // written before one of them existed.
  const hitSays = hit => {
    if (!hit || !hit.item) return '';
    const F = window.DraftFormatters;
    const ftIn = feet => F.formatArchitecturalInches((Number(feet) || 0) * 12);
    const it = hit.item;
    if (hit.type === 'wctile') return 'WC FLOORING';
    const shared = shortName(hit.type, it);
    if (shared) return shared;
    if (hit.type === 'hologram') return `${it.mode === 'suite' ? 'SUITE' : it.mode === 'shell' ? 'SHELL' : 'HOLOGRAM'} ${it.name || ''}`.trim();
    if (hit.type === 'roomtag') return `ROOM TAG ${String(it.text || it.name || '').trim()}`.trim();
    if (hit.type === 'note') {
      const words = String(it.text?.body || it.body || it.text || '').trim().split(/\s+/);
      return `NOTE ${words.slice(0, 3).join(' ')}${words.length > 3 ? '\u2026' : ''}`.trim();
    }
    if (hit.type === 'fixture') return `FIXTURE ${String(it.kind || it.fixture || '').toUpperCase()}`.trim();
    if (hit.type === 'dimension') {
      if (hit.point) return 'DIM POINT';
      const dx = (it.end?.x ?? 0) - (it.start?.x ?? 0);
      const dz = (it.end?.z ?? 0) - (it.start?.z ?? 0);
      return `DIM ${ftIn(Math.hypot(dx, dz))}`;
    }
    if (hit.type === 'cut') return `SECTION ${it.name || it.id} -- DELETE takes it off (UNDO brings it back)`;
    if (hit.type === 'stair') return 'STAIR';
    if (hit.type === 'deckstair') return 'DECK STAIR -- press and drag along the deck (the square at its top carries it by its middle)';
    if (hit.type === 'electric') return 'ELECTRIC -- press and drag to move it (a wall one slides along the walls); DELETE takes it off';
    if (hit.type === 'windowwell') return 'WINDOW WELL -- press and drag along the wall (it catches a window\'s middle)';
    if (hit.type === 'sign') return 'SIGN -- press and drag along the wall; OBJ / PROP has its words and font';
    if (hit.type === 'roofvent' && it.kind === 'scupper') return 'SCUPPER -- press and drag it along the roof edge; DELETE takes it off';
    if (hit.type === 'roofvent') return `${it.kind === 'drain' ? 'ROOF DRAIN' : 'ROOF VENT'} -- press and drag to move it; DELETE takes it off`;
    if (hit.type === 'elevator') return 'ELEVATOR -- press and drag to move it; OBJ / PROP has its sizes, door and floors';
    if (hit.type === 'shape') return 'SHAPE';
    if (hit.type === 'hole') return 'OPENING';
    if (hit.type === 'ground') return 'GROUND';
    if (hit.type === 'groundPoint') return 'ELEVATION POINT';
    if (hit.type === 'outline') return it.garage ? 'OUTLINE (GARAGE)' : 'OUTLINE';
    if (hit.type === 'roof') return `ROOF ${it.pitch ?? '?'}:12`;
    return String(hit.type || '').toUpperCase();
  };
  // A GESTURE IN HAND OWNS THE POINTER. Naming what is under the cursor while
  // the drafter is dragging something is noise about a press he is not about
  // to make -- and during a MOVE the thing under the cursor is what he is
  // carrying.
  //
  // THE LIST IS THIS BRANCH'S. The MOVE command (claude/move-command) adds a
  // `moveCmd` of its own, and whichever of the two lands second should add it
  // here -- while a selection is following the cursor the thing under it is
  // what the drafter is CARRYING, which is the one case where naming it would
  // be actively wrong. Named here rather than left to be noticed.
  const hoverBusy = () => Boolean(moveDrag || bandDrag || itemBox
    || dragging || twoPan || roomDrag || drawStart || rulerOn || brushOn
    || activeCut() || modalUp());
  const hideHoverName = () => { if (hoverName && !hoverName.hidden) hoverName.hidden = true; };
  canvas.addEventListener('pointermove', e => {
    if (!hoverName) return;
    if (e.pointerType === 'touch' || hoverBusy() || !drawing) { hideHoverName(); return; }
    const rect = canvas.getBoundingClientRect();
    const overAt = toWorld(e.clientX - rect.left, e.clientY - rect.top);
    // A GABLE WALL SAYS WHAT A PRESS ON IT DOES (jb, 30 Nov 2026: "the
    // gables are there but can't select or move them").
    const endOver = activeTool === RESTING_TOOL && typeof roofEndAt === 'function' ? roofEndAt(overAt) : null;
    const gableOver = !endOver && activeTool === RESTING_TOOL && typeof gableWallBandAt === 'function'
      && gableWallRoofs().length && !window.ModelRoofVents?.at(overAt) ? gableWallBandAt(overAt) : null;
    canvas.classList.toggle('over-gable-wall', Boolean(gableOver || endOver));
    // A PICKED LOOP'S GRIP SAYS IT IS THE ONE A PRESS TAKES (jb, 14 Dec
    // 2026), not the line or beam lying under it (loopGripUnder, model/10).
    const grip = !endOver && !gableOver && loopGripUnder(overAt) ? roomHandleAt(selection[0].item, overAt) : null;
    const says = endOver ? 'GABLE END -- drag out or in to change the overhang'
      : gableOver ? 'GABLE WALL -- press and drag in or out'
      : grip ? (grip.kind === 'corner' ? 'CORNER -- press and drag to move it' : 'NEW CORNER -- press and drag to add one')
      : hitSays(hitsAt(overAt, true, activeTool === RESTING_TOOL)[0]);
    if (!says) { hideHoverName(); return; }
    hoverName.textContent = says;
    // BESIDE THE CURSOR, not under it, and flipped near the right edge so the
    // label never runs off the window it is meant to be read in.
    const pad = 14;
    hoverName.hidden = false;
    const w = hoverName.offsetWidth;
    const x = e.clientX + pad + w > window.innerWidth ? e.clientX - pad - w : e.clientX + pad;
    hoverName.style.left = `${Math.max(2, x)}px`;
    hoverName.style.top = `${Math.max(2, e.clientY + pad)}px`;
  });
  canvas.addEventListener('pointerleave', hideHoverName);
  canvas.addEventListener('pointerdown', hideHoverName);
  // A PRESS ON A CEILING TAG (paintCeilingMarks' boxes, model/01): picks the
  // tray, vault or bulkhead it names and arms a drag of its words (the
  // 'ceilingtag' kind below). CEILING and ROOF plans only -- the floor plan
  // shows a tray dotted with no words.
  const ceilingTagPress = (e, rect, at) => {
    if (!drawing || !filterAllows('shape')) return false;
    const lv = Number(activeLevelId());
    if (lv !== CEILING_PLAN_LEVEL_ID && lv !== 7) return false;
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const hit = (ceilingTagHits || []).slice().reverse()
      .find(h => x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1);
    if (!hit) return false;
    const shape = (drawing.shapes || []).find(s => s && String(s.id) === String(hit.id)
      && Number(s.levelId) === CEILING_PLAN_LEVEL_ID && s.ceiling);
    if (!shape) return false;
    if (!(selection.length === 1 && selection[0].item === shape)) {
      setSelection([{ type: 'shape', item: shape }]);
      showSelectionProps();
    }
    moveDrag = { kind: 'ceilingtag', shape, before: { ...shape }, ceiling: shape.ceiling, grab: at,
      sx: e.clientX, sy: e.clientY, active: false, moved: false };
    canvas.setPointerCapture(e.pointerId);
    paint();
    return true;
  };

  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') {
      touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // THE SECOND FINGER TAKES THE GESTURE: whatever the first began (a box,
      // a pan, a grab not yet armed) is dropped, and the two pan together.
      if (touchPts.size === 2) {
        bandDrag = null;
        itemBox = null;
        moveDrag = null;
        dragging = null;
        const m = touchMid();
        twoPan = startPan(m.x, m.y);
        canvas.setPointerCapture(e.pointerId);
        paint();
        return;
      }
      if (touchPts.size > 2) return;
    }
    if (e.button === 2) {
      dragging = startPan(e.clientX, e.clientY, { pan: true });
      canvas.classList.add('dragging');
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // THE LEFT BUTTON DRAWS. Nothing asked which button until now, so a
    // right-click placed a wall point on its way to opening a menu, and a
    // middle-click did whatever the left one would have. The contextmenu
    // handler above is the right button's verb; this is what stops it having
    // a second one.
    if (e.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    // AN ELEVATION ON SCREEN takes its own presses: LINE, ANNOTATION, and
    // Select on a mark. Anything else falls through as it always did.
    if (drawing && activeCut() && elevPress(e, rect)) return;
    // AND SELECT ON A VIEW GRABS NOTHING OF THE PLAN (jb, 2 Dec 2026). Every
    // grab below -- an opening's slide, a corner, a wall body, the item box --
    // reads the press through the hidden plan's camera, so on a section it
    // took and moved plan things nobody could see. The press pans instead,
    // and a click lets go of any plan item still in hand, so OBJ/PROP never
    // edits something the view does not show.
    if (drawing && activeCut() && (activeTool === RESTING_TOOL || activeTool === 'assembly')) {
      if (selection.length) { setSelection([]); paint(); }
      // ...UNLESS THERE IS SOMETHING DRAWN ON IT TO CATCH: then the drag is
      // the plan's box (model/43) and the right button pans, as on the plan.
      if (elevBoxStart(e)) { canvas.setPointerCapture(e.pointerId); return; }
      dragging = startPan(e.clientX, e.clientY);
      canvas.classList.add('dragging');
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    const at = toWorld(e.clientX - rect.left, e.clientY - rect.top);
    // THE RULER TAKES THE PRESS BEFORE ANYTHING ELSE, because it is the one
    // instrument that must be usable ON TOP of whatever is being drawn: a
    // drafter measures between two corners of a wall he is halfway through
    // placing. It writes nothing to the drawing -- two presses and a number
    // on the strip -- so taking the press costs him no geometry.
    if (rulerOn) { rulerPress(at); return; }
    // THE TURTLE'S START POINT (DRAW AT POINT on the NOTES pad, 10 Nov):
    // armed, the next press is where the path starts, and nothing else.
    if (turtlePickArmed) { turtlePickAt(at); return; }
    // AND THE BRUSH TAKES IT NEXT, for the ruler's own reason turned round:
    // it is an instrument whose entire gesture is a press on something that
    // is already drawn, so letting select or pan see the press first would
    // leave it nothing to act on. It goes AFTER the ruler because the ruler
    // writes nothing at all and this writes properties.
    if (brushOn) { brushPress(at); return; }
    // ARMED TAKES THE PRESS WHOLE, before the corner/body hit test and before
    // panning. Otherwise the first tap of a wall that starts on an existing
    // corner would be read as grabbing that corner, and the drafter would drag
    // the building instead of drawing against it.
    // #392's two placement tools, kept from main, and §1's wall gesture kept
    // from this branch. The conflict was only that both rewrote this dispatch:
    // main added COLUMN and BEAM beside a one-line wall case, and §1 replaced
    // that one line with the press/lift split. Neither claim is about the other.
    if (activeTool === 'column') { placeColumn(at); return; }
    if (activeTool === 'beam') { beamPress(at); return; }
    if (activeTool === 'roof') { if (shedRoof) { loopPress(at); return; } roofPress(at); return; }
    if (activeTool === 'dormer') { dormerPress(at); return; }
    // AN ARC OR A CIRCLE ON A SHAPE OR FLOOR (19-line-arcs.js) takes the
    // press first when its mode is up; STRAIGHT leaves it to loopPress.
    if (typeof loopArcPress === 'function' && loopArcPress(at)) return;
    if (activeTool === 'outline' || activeTool === 'floor' || activeTool === 'shape') { loopPress(at); return; }
    if (activeTool === 'fenestration') {
      // THE BRUSH'S LOAD GOES ONTO AN OPENING PRESSED, not beside it (Movie,
      // 20 Oct: "paste the properties of that door to another existing door
      // which the user would like to change"); bare wall takes a new one.
      if (holeHost && holePress(at)) return;
      brushWarnClear();
      if (brushHas('fenestration')) {
        const hit = brushHitAt(at);
        if (hit?.type === 'fenestration') { brushDust(hit); return; }
      }
      placeOpening(at);
      return;
    }
    if (activeTool === 'fixture') { fixturePress(at); return; }
    // preventDefault, or the press's own focus change lands after the handler
    // and takes the NAME box's focus straight back off it.
    if (activeTool === 'roomtag') { e.preventDefault(); placeRoomTag(at); return; }
    // BUILDING AREA TAG (jb, 3 Dec 2026), model/08: one press, one stamp.
    if (activeTool === 'areatag') { placeAreaTag(at); return; }
    // ANNOTATION on a plan (jb, 10 Nov): tap, POINTER tap-tap, or press and
    // drag; the lift decides which (planNoteLift). Before drawsRun and the
    // pan, which is where this press went until now.
    if (activeTool === 'annotation') { notePress(at, e); return; }
    // STAIR, BY HAND (Movie, 25 Oct): the first step, then the way it runs
    // (stairHandPress). AUTO STAIR stays in its properties panel.
    if (activeTool === 'stair') { stairHandPress(at); return; }
    // DECK STAIR (jb, 30 Nov 2026), model/26: one click on a deck's edge.
    if (activeTool === 'deckstair') { window.ModelDeckStairs?.place(at); return; }
    // WINDOW WELL (jb, 2 Dec 2026), model/28: one click by a foundation wall.
    if (activeTool === 'windowwell') { window.ModelWindowWells?.place(at); return; }
    // ROOF VENT (jb, 12 Dec 2026), model/34: one click on a ridge.
    if (activeTool === 'roofvent') { window.ModelRoofVents?.place(at); return; }
    if (activeTool === 'roofdrain' || activeTool === 'roofscupper') { window.ModelRoofVents?.placeDrain(at, activeTool === 'roofdrain' ? 'drain' : 'scupper'); return; }
    // SIGN (jb, 17 Dec 2026), model/36: one click beside a wall.
    if (activeTool === 'sign') { window.ModelSigns?.place(at); return; }
    // ELEVATOR (jb, 17 Dec 2026), model/37: one click, the shaft's middle.
    if (activeTool === 'elevator') { window.ModelElevators?.place(at); return; }
    if (activeTool === 'cut') { cutPress(at); return; }
    if (activeTool === 'stretch') { stretchPress(at); return; }
    // THE CLASSIC EDITS (18-draft-commands.js): OFFSET, MIRROR, ROTATE
    // about a base point, FILLET, ARRAY.
    if (DRAFT_CMD_TOOLS.includes(activeTool)) { draftCommandPress(at); return; }
    if (activeTool === 'dimension') { dimPress(at); return; }
    if (activeTool === 'trim' || activeTool === 'extend') { trimPress(at, e, activeTool); return; }
    if (drawsRun()) {
      // §1: "either drag, or press again and drag -- both must work". The lift
      // needs two facts this press knows and pointerup does not: where the
      // finger went down, and whether this press OPENED the run. Without the
      // second, the PC click-click's second press would commit on the down and
      // then again on the up.
      wallPress = { x: e.clientX, y: e.clientY, opened: !drawStart,
        touch: e.pointerType === 'touch' || e.pointerType === 'pen' };
      // THE POINTER TYPE DECIDES WHICH HANDLER FIRES THE SHARED COMMIT, and
      // that split is §1's, not an invention: "for PC the line creation will
      // be normal pc method ... Touch gets the press-drag-lift."
      //
      // A MOUSE COMMITS ON THE DOWN -- click to set, move, click to place, and
      // the closing click must land the wall at the point clicked.
      //
      // A FINGER NEVER COMMITS ON THE DOWN. §1 requires press-again-and-drag
      // to reach the same wall as press-drag-lift; if the second touch
      // committed where it landed, the drag after it would be ignored and the
      // wall would end at the moment the finger arrived rather than where it
      // left. The lift below closes every touch run.
      if (wallPress.touch && drawStart) { paint(); return; }
      // AN ARC'S THROUGH POINT OR A CIRCLE'S PRESS (19-line-arcs.js) is the
      // LINE run's own business before drawPress sees it.
      if (typeof lineArcPress === 'function' && lineArcPress(at)) { wallPress = null; return; }
      drawPress(at);
      return;
    }
    // ── A PICKED LOOP'S GRIPS WIN THE PRESS (jb, 14 Dec 2026: "i have a real
    // hard time (sometime works sometime doesnt) to click on the interior
    // stair hole nodes"). The corner and midpoint grips of the ONE picked
    // room / shape / floor / hole / ground used to be asked late, after a
    // beam's FLUSH / DROPPED tag, a beam end, a joist callout, a railing, a
    // dimension and the rest had each had first go -- and a stair well sits
    // right under the beam and its dims, so the press flipped a span or
    // took something else about half the time. A grip only shows on what is
    // already picked, so the drafter has said which thing he means: it is
    // asked first now, ahead of all of those (pickedLoopKind / loopHandlePress).
    const pickedLoopKind = () => (selection.length === 1 && ['roomtag', 'shape', 'floor'].includes(selection[0].type)
      && filterAllows(selection[0].type) && roomShapeOf(selection[0].item) ? selection[0].type
      // AND A HOLE CUT BY HAND (model/11 commitHole), the floor's handles.
      : selection.length === 1 && selection[0].type === 'hole' && roomShapeOf(selection[0].item) ? 'hole'
      // AND THE GROUND WITH ITS OWN SHAPE (jb, 29 Nov 2026), model/24.
      : selection.length === 1 && selection[0].type === 'ground' && roomShapeOf(selection[0].item) ? 'ground' : null);
    const loopHandlePress = () => {
      const loopKind = pickedLoopKind();
      const shapedTag = loopKind ? selection[0].item : null;
      const handle = shapedTag ? roomHandleAt(shapedTag, at) : null;
      if (!handle) return false;
      const onNode = loopKind === 'roomtag' && handle.kind === 'corner'
        ? wallsOnCorner(shapedTag.points[handle.index]) : [];
      if (onNode.length) {
        // ALT HELD DE-LINKS AND DRAGS AT ONCE (jb, 7 Dec 2026: "IF I PRESS
        // And hold the ALT it will delink right?"), no card: the corner
        // drag below carries the floor's own copy of the point.
        if (e.altKey) {
          delinkRoomCorner(shapedTag, handle.index);
          sayOnStrip('ALT: the corner is free of the wall \u2014 only the floor moves. UNDO links it back.');
        } else if (roomCornerAskOff()) {
          // THE CARD TURNED OFF: the plain drag is MOVE WALL AND FLOOR, the
          // wall's own corner drag on the node the floor's corner hangs on.
          const pt = shapedTag.points[handle.index];
          const wall = onNode[0];
          const node = wall.start === pt || wall.end === pt ? pt : wall[pt.link?.end] || null;
          if (node) {
            setSelection([{ type: 'wall', item: wall }]);
            const before = [{ vtx: node, x: node.x, z: node.z, offX: node.offX, offZ: node.offZ }];
            moveDrag = { kind: 'corner', body: null, grab: { x: node.x, y: 0, z: node.z }, before,
              follow: anchorFollowers(before, null).concat(assemblyRiders(node, before[0])),
              sx: e.clientX, sy: e.clientY, active: false };
            canvas.setPointerCapture(e.pointerId);
            showSelectionProps();
            paint();
            return true;
          }
        } else {
          askRoomCorner(shapedTag, handle.index);
          return true;
        }
      }
      const pts = shapedTag.points;
      const before = { ...shapedTag, points: pts.slice() };
      let points = pts.slice();
      let index = handle.index;
      if (handle.kind === 'mid') {
        const q = pts[index], r = pts[(index + 1) % pts.length];
        if (q.bulge) {
          // AN ARC CUT AT ITS MIDDLE (jb, 11 Nov): two arcs of the same
          // circle, the corner grown on the arc, the corner before it
          // keeping its bend over the first half only.
          const cut = window.DraftGeometry2D.splitSegAtMid({ start: q, end: r, bulge: q.bulge });
          points[index] = { ...q, bulge: cut.bulge };
          points.splice(index + 1, 0, { x: cut.mid.x, z: cut.mid.z, bulge: cut.bulge });
        } else {
          points.splice(index + 1, 0, { x: (q.x + r.x) / 2, z: (q.z + r.z) / 2 });
        }
        index += 1;
        shapedTag.points = points;
      }
      moveDrag = {
        kind: 'roomcorner', loopKind, tag: shapedTag, before, points, index,
        grab: at, sx: e.clientX, sy: e.clientY, active: false, moved: false,
      };
      canvas.setPointerCapture(e.pointerId);
      paint();
      return true;
    };
    // A FLOOR'S HOLES BROUGHT FORWARD (model/11): a press on one of them
    // picks it, and its grips or its move take the press below.
    if (activeTool === RESTING_TOOL && !e.shiftKey) holeFocusPress(at);
    if (activeTool === RESTING_TOOL && !e.shiftKey && loopHandlePress()) return;
    // A TRAY'S, VAULT'S OR BULKHEAD'S WORDS (jb, 21 Dec 2026: "i'd like to be
    // able to select and move over the TRAY ceiling text, currently i can't
    // seem to grab or move it"): on the CEILING and ROOF plans a press on the
    // tag picks its shape (OBJ / PROP, TEXT size there) and a drag carries
    // the words alone; the shape stays put. tagX / tagZ on its ceiling
    // record (drawing-format ceilingTagKeys).
    if (activeTool === RESTING_TOOL && !e.shiftKey && ceilingTagPress(e, rect, at)) return;
    // A PICKED HOLE DRAGS WHOLE (jb, 17 Dec 2026: "so a user can either
    // select a stair hole and move it or select a node in the stair hole and
    // move it"): pressed inside, off its grips and its edges (an edge pushes),
    // it goes with the hand. It used to open a selection box there; MOVE was
    // the only way to shift it.
    if (activeTool === RESTING_TOOL && !e.shiftKey && selection.length === 1 && selection[0].type === 'hole'
      && roomShapeOf(selection[0].item) && pointInRing(loopRing(selection[0].item.points), at)
      && !roomEdgeNear(selection[0].item, at)) {
      const hole = selection[0].item;
      moveDrag = { kind: 'holebody', hole, before: { ...hole, points: hole.points.slice() }, grab: at,
        sx: e.clientX, sy: e.clientY, active: false, moved: false };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // A FLUSH / DROPPED TAG TAKES THE PRESS (jb, 19 Nov 2026): it flips its
    // span (flipBeamSpanAt, model/08) ahead of the pick, the box and the pan.
    if (activeTool === RESTING_TOOL && !e.shiftKey
      && flipBeamSpanAt(e.clientX - rect.left, e.clientY - rect.top)) return;
    // A BEAM'S END ON THE CONCRETE turns its pocket on or off (jb, 14 Dec
    // 2026; toggleBeamPocketAt, model/08), FOUNDATION view only.
    if (activeTool === RESTING_TOOL && !e.shiftKey
      && toggleBeamPocketAt(e.clientX - rect.left, e.clientY - rect.top)) return;
    // A JOIST CALLOUT DRAWN FROM THE FLOOR IS PICKED UP FIRST (jb, 25 Nov
    // 2026): filed as a line of the drafter's own (adoptJoistCalloutAt,
    // model/08), and the press carries on to pick and drag it.
    if (activeTool === RESTING_TOOL && !e.shiftKey) adoptJoistCalloutAt(e.clientX - rect.left, e.clientY - rect.top);
    // A PICKED BEAM ROW'S END SQUARE TAKES THE PRESS (jb, 25 Nov 2026):
    // that end alone, never the wall corner under it (beamEndAt, model/09).
    // Under SELECT and with MOVE lit alike.
    // ELEVATION POINTS (jb, 29 Nov 2026), model/24: while + ELEVATION POINT
    // is lit a press drops one; a press on a picked one drags it.
    // + POST / - POST on a RAILING (jb, 30 Nov 2026), model/25: the press
    // is the post's; a press on a picked railing's post drags it along.
    if (activeTool === RESTING_TOOL && !e.shiftKey && window.ModelRailings) {
      if (window.ModelRailings.postPress(at)) { paint(); return; }
      // ITS END first (jb, 3 Dec 2026: "can't pick the node and make it
      // longer"): the end handle beats the end post standing on it.
      const railEnd = window.ModelRailings.endGrab(at);
      if (railEnd) {
        moveDrag = { kind: 'railend', ...railEnd, grab: at, sx: e.clientX, sy: e.clientY, active: false, moved: false, altDown: !!e.altKey };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      const post = window.ModelRailings.postGrab(at);
      if (post) {
        moveDrag = { kind: 'railpost', ...post, grab: at, sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      // ITS BODY (jb, 3 Dec 2026: "make the guarlails able to slinde
      // paralell like the walls do so i can resize easy"): on a deck's edge
      // the DECK EDGE is pushed, its railings, stair and posts riding along
      // (the 'roomedge' drag below, carry in hand); off a deck the run alone.
      const slide = window.ModelRailings.slideGrab(at);
      if (slide && slide.deck) {
        const deck = slide.deck;
        moveDrag = {
          kind: 'roomedge', loopKind: 'floor', tag: deck, before: { ...deck, points: deck.points.slice() },
          points: deck.points.slice(), index: slide.index, carry: slide.carry, byRail: true,
          grab: at, sx: e.clientX, sy: e.clientY, active: false, moved: false,
        };
        moveDrag.magnet = magnetExcluding([...deck.points, ...window.ModelRailings.carryPoints(slide.carry)]);
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      if (slide) {
        moveDrag = { kind: 'railslide', ...slide, grab: at, sx: e.clientX, sy: e.clientY, active: false, moved: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    // A PICKED DECK STAIR (jb, 30 Nov 2026), model/26: a press on it slides
    // it along its deck's edges.
    if (activeTool === RESTING_TOOL && !e.shiftKey && window.ModelDeckStairs) {
      const held = window.ModelDeckStairs.grab(at);
      if (held) {
        moveDrag = { kind: 'deckstair', ...held, grab: at, sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    // A PICKED WINDOW WELL (jb, 2 Dec 2026), model/28: slid along its wall.
    if (activeTool === RESTING_TOOL && !e.shiftKey && window.ModelWindowWells) {
      const held = window.ModelWindowWells.grab(at);
      if (held) {
        moveDrag = { kind: 'windowwell', ...held, grab: at, sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    // A PICKED SIGN (jb, 17 Dec 2026), model/36: slid along its wall.
    if (activeTool === RESTING_TOOL && !e.shiftKey && window.ModelSigns) {
      const held = window.ModelSigns.grab(at);
      if (held) {
        moveDrag = { kind: 'sign', ...held, grab: at, sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    // A PICKED ELEVATOR (jb, 17 Dec 2026), model/37: dragged anywhere.
    if (activeTool === RESTING_TOOL && !e.shiftKey && window.ModelElevators) {
      const held = window.ModelElevators.grab(at);
      if (held) {
        moveDrag = { kind: 'elevator', ...held, grab: at, sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    // A PICKED ROOF VENT (jb, 12 Dec 2026), model/34: dragged anywhere.
    if (activeTool === RESTING_TOOL && !e.shiftKey && window.ModelRoofVents) {
      const held = window.ModelRoofVents.grab(at);
      if (held) {
        moveDrag = { kind: 'roofvent', ...held, grab: at, sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    // + ELECTRIC / WIRE (model/33) take the press; a picked electric item is
    // pressed and dragged.
    if (activeTool === RESTING_TOOL && !e.shiftKey && window.ModelElectricHand) {
      if (window.ModelElectricHand.placePress(at)) return;
      const held = window.ModelElectricHand.grab(at);
      if (held) {
        moveDrag = { kind: 'electric', ...held, grab: at, sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      // A DASHED WIRE pressed: pulled into a new curve (jb, 12 Dec 2026).
      const wire = window.ModelElectricHand.wireGrab?.(at);
      if (wire) {
        moveDrag = { kind: 'electricwire', ...wire, grab: at, sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    if (activeTool === RESTING_TOOL && !e.shiftKey && window.ModelGround) {
      if (window.ModelGround.placePress(at)) return;
      const spot = window.ModelGround.pointGrab(at);
      if (spot) {
        moveDrag = { kind: 'groundpt', ...spot, grab: at, sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    // ── A GABLE WALL DRAGGED IN OR OUT ON THE ROOF PLAN (jb, 30 Nov 2026) ──
    // "i'd like to be able to edit the 'gablewall' on the roof plan ... so
    // i can align it with below, or move it out if i need too". A press on
    // the wall line of the picked roof's picked GABLE edge slides that wall
    // square to itself: in, the roof edge stays and the rake overhangs it;
    // out past the edge, the edge comes with it (setGableWallAt, model/15).
    // It catches the faces of the walls below as it goes (loopEdgeSeek).
    // SHIFT + CLICK ON A GABLE / EAVE WALL BAND adds it to the pick (jb, 4
    // Dec 2026: "select mulplt gables by holding the SHIFT key").
    if (activeTool === RESTING_TOOL && e.shiftKey && typeof wallPickShift === 'function' && wallPickShift(at)) return;
    // A ROOF NODE UNDER THE HAND IS A NODE (jb, 10 Dec 2026): a busted
    // piece's gable of no overhang has its band right on its corners, and
    // the band took the click meant for the node (BREAK, then the node
    // picked for BREAK ROOF, picked the gable wall instead).
    // Only a press right on the node, or nearer the node than the band's
    // own line: the middle of a short gable's band stays the band's.
    const onRoofNode = (() => {
      if (activeTool !== RESTING_TOOL || e.shiftKey || typeof roofNodeNear !== 'function') return false;
      // Nor does the band take a click on a SCUPPER through it (jb, 2 Jan 2027).
      if (window.ModelRoofVents?.at(at)) return true;
      const node = roofNodeNear(at);
      if (!node) return false;
      if (node.d * view.scale <= 6) return true;
      const band = typeof gableWallBandAt === 'function' ? gableWallBandAt(at) : null;
      return !band || node.d < band.d;
    })();
    if (activeTool === RESTING_TOOL && !e.shiftKey && !onRoofNode) {
      // THE GABLE END FIRST, THEN ITS WALL (jb, 30 Nov 2026): the roof's own
      // edge line slides the overhang, the band inside it the wall.
      const end = roofEndGrab(at);
      if (end) {
        moveDrag = { kind: 'roofend', ...end, grab: at, sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        paint();
        return;
      }
    }
    if (activeTool === RESTING_TOOL && !e.shiftKey && !onRoofNode) {
      const grab = gableWallGrab(at);
      if (grab) {
        moveDrag = { kind: 'gablewall', ...grab, grab: at, sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    if (activeTool === RESTING_TOOL && !e.shiftKey) {
      const end = beamEndAt(at);
      if (end) {
        moveDrag = { kind: 'beamend', ...end, grab: at, before: [{ vtx: end.pt, x: end.pt.x, z: end.pt.z }],
          sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    // A WINDOW MODE TAKES THE PRESS BEFORE THE PAN, and before the corner and
    // body tests too. Otherwise a box begun on a selected wall would grab that
    // wall instead, and the drafter would drag the building across the sheet
    // while trying to draw a box round it.
    if (activeTool === RESTING_TOOL && selectionMode !== 'click') {
      bandDrag = { from: at, to: at, sx: e.clientX, sy: e.clientY,
        active: false, shift: e.shiftKey };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // ── A WINDOW'S SIZE TAG TAKES THE PRESS ──────────────────────────────
    //
    // BEFORE THE CORNER AND THE BODY, and it costs them nothing: the tag is
    // painted OUTSIDE the wall, stepped off by the assembly's own half
    // thickness plus a gap, so the patch it claims is sheet that no corner,
    // opening or wall body occupies. It is also the last ink laid over that
    // patch, and on this sheet what is on top is what was painted last -- so
    // taking the press first is the pick agreeing with the picture.
    const sizeTag = windowTagAt(e.clientX - rect.left, e.clientY - rect.top);
    if (sizeTag) {
      // THE PRESS IS CLAIMED, and this line is the whole feature. A press on
      // a canvas moves focus by default, and that default lands AFTER the
      // handler -- so the box was created, focused, and then blurred out of
      // existence by the same press that asked for it. It appeared and left
      // within one frame, which reads exactly like a click that did nothing.
      e.preventDefault();
      editWindowSize(sizeTag);
      return;
    }
    // VERTEX BEFORE BODY — the old page's own precedence (_findVertexHit at
    // MODEL.dc.html:16791, then _findLineHit at :16799). A press near a corner
    // is a corner press even though it is also on the wall.
    // ── MOVING A ROOM TAG ────────────────────────────────────────────────
    // A SELECTED tag goes where it is dragged (Movie, 1 Oct: "the user should
    // be able to select it and move it"); the first click selects, as an
    // opening's does. Before the corner: a tag is painted over everything.
    // ── SLIDING A DIMENSION ROW IN OR OUT ────────────────────────────────
    // A SELECTED dimension takes its whole row with it, square to the line,
    // so the string stays straight and lined up (Movie, 6 Oct). The first
    // click selects, as a tag's does.
    // ── CARRYING A DIMENSION'S FIGURE (jb, 30 Nov 2026) ──────────────────
    // "click on dim text that is in a bad spot and move the text to a better
    // location". The first click on a figure picks its dimension (the pick
    // chain's dimTextAt); a press on the figure of a dimension already
    // picked arms a drag of the text alone -- as a room tag's is -- and let
    // go without travelling it is the click again. The dimension's line and
    // what it measures stay put; `textAt` says where the figure now stands
    // from the middle of its line (render-2d dimensionTextFrame2D).
    const figure = filterAllows('dimension') && !e.shiftKey ? dimTextAt(at) : null;
    if (figure && hitAt(at)?.item === figure.dimension
      && selection.some(entry => entry.item === figure.dimension && !entry.point)) {
      const R = window.DraftRender2D;
      const frame = R.dimensionTextFrame2D(toS, figure.dimension);
      if (frame) {
        const solve = (vx, vy) => {
          const det = frame.alongS.x * frame.offS.y - frame.alongS.y * frame.offS.x;
          if (Math.abs(det) < 1e-12) return { along: 0, off: 0 };
          return { along: (vx * frame.offS.y - vy * frame.offS.x) / det,
            off: (frame.alongS.x * vy - frame.alongS.y * vx) / det };
        };
        const had = R.dimensionTextAt2D(figure.dimension);
        moveDrag = {
          kind: 'dimtext', dim: figure.dimension, before: { ...figure.dimension }, solve,
          base: had || solve(figure.cx - figure.lineMid.x, figure.cy - figure.lineMid.y),
          grabS: toS(at), sx: e.clientX, sy: e.clientY, active: false,
        };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    const dimGrab = filterAllows('dimension') ? dimensionAt(at) : null;
    if (dimGrab && selection.some(entry => entry.item === dimGrab)) {
      const row = dimRow(dimGrab);
      moveDrag = {
        kind: 'dimrow', normal: dimNormal(dimGrab), grab: at,
        row: row.map(item => ({ item, before: { ...item }, start: { ...item.start }, end: { ...item.end } })),
        sx: e.clientX, sy: e.clientY, active: false,
      };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // ── MOVING A NOTE ──────────────────────────────────────────────────────
    // A selected note drags by its text, and the leader's tip stays on what
    // it points at -- the way a drafter moves a note clear of the linework.
    // Grabbed at the tip, only the tip moves, to point at something else. A
    // note with no leader moves whole.
    // ── MOVING LINES AND NOTES TOGETHER ─────────────────────────────────────
    // Several lines and notes selected -- an EDITABLE DXF just loaded, or a
    // window round some linework -- drag as one piece from any of them
    // (Movie, 10 Oct: a group "moves as one piece, notes included"). Walls
    // keep their own corner and body drags, so a selection with a wall in it
    // is not armed here.
    // A CORNER OF A PICKED ASSEMBLY BEATS THE PIECE DRAG: a lot of lines
    // held whole offers its corners now (assemblyCornerAt), and the press on
    // one is a corner drag, not the lot sliding.
    // A PICKED NOTE'S SIZE HANDLE (noteSizeHandles, model/01): the box is
    // made wider, narrower or taller, the words wrapping to its width.
    if (selection.length === 1 && selection[0].type === 'note') {
      const sized = selection[0].item;
      const handle = noteSizeHandleAt(sized, toS(at));
      if (handle) {
        moveDrag = {
          kind: 'notesize', note: sized, before: { ...sized }, handle, box: noteBox(sized),
          text: { ...sized.text }, sx: e.clientX, sy: e.clientY, active: false,
        };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    const movable = selection.length > 1
      && selection.every(entry => MOVE_TOGETHER.has(entry.type))
      && !cornerAt(at);
    if (movable) {
      const grabbed = noteAt(at) || lineAt(at);
      if (grabbed && selection.some(entry => entry.item === grabbed)) {
        moveDrag = {
          kind: 'items', grab: at, sx: e.clientX, sy: e.clientY, active: false,
          items: selection.map(({ type, item }) => ({ type, item, before: { ...item } })),
        };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    // The picked note answers before another lying over it.
    const heldPart = pickedNotePartAt(at);
    const noteGrab = heldPart ? pickedPointerNote() : noteAt(at);
    if (noteGrab && selection.some(entry => entry.item === noteGrab)) {
      const part = noteGrab.end === 'none' ? 'whole' : heldPart || 'text';
      moveDrag = {
        kind: 'note', note: noteGrab, before: { ...noteGrab }, part,
        grab: at, anchor: { ...noteGrab.anchor }, text: { ...noteGrab.text },
        sx: e.clientX, sy: e.clientY, active: false,
      };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // ── A ROOM SHAPE'S CORNER (Movie, 23 Oct) ──────────────────────────
    // On the one picked tag: a corner drags; a corner that is a wall's node
    // asks first (the card); an edge's midpoint grows a corner and drags it.
    // AND A PICKED SHAPE'S OR FLOOR'S (Movie, 25 Oct: dragging corners, as a
    // wall's ends drag): the same handles, the same drag. Their corners are
    // plain points, never a wall's node or a link -- the format keeps a
    // floor's and a shape's corners as numbers.
    const loopKind = pickedLoopKind();
    const shapedTag = loopKind ? selection[0].item : null;
    if (loopHandlePress()) return;
    // ── A SHAPE'S OR FLOOR'S EDGE PUSHED OR PULLED (jb, 10 Nov 2026) ────
    // "grab the left side or right side and either move it in a foot or
    // out a foot, and allow for creation of a new wall that joins them and
    // is perpendicular to them". A press on a picked shape's or floor's
    // EDGE, clear of its handles, slides that edge square to itself: the
    // edges either side stretch along their own lines, and one that runs
    // in line with it (the other half of a BREAK) gets a JOG corner
    // instead of a tilt. slideLoopEdge has the rule.
    // AND A ROOM TAG'S FLOOR AREA (jb, 30 Nov 2026: "if i grab near middle
    // (but not on the seperation notch) push and pull it parellel", "like
    // the walls"). Its corners may be a wall's own node or linked to a
    // wall's corner; the two the push carries off become plain points (the
    // others keep their links), and one set down on a node or a wall's
    // corner takes it again on the release (roomEdgeRelink).
    const edgeHeld = shapedTag ? roomEdgeAt(shapedTag, at) : null;
    if (edgeHeld != null) {
      moveDrag = {
        kind: 'roomedge', loopKind, tag: shapedTag, before: { ...shapedTag, points: shapedTag.points.slice() },
        points: shapedTag.points.slice(), index: edgeHeld,
        grab: at, sx: e.clientX, sy: e.clientY, active: false, moved: false,
      };
      // A ROOM'S RING SHARES WALL NODES: keeping those in the magnet's
      // "own" list would take the walls standing on them out of reach.
      if (loopKind === 'roomtag') moveDrag.magnet = magnetExcluding(shapedTag.points.filter(p => !wallsOnCorner(p).length));
      // A DECK'S EDGE CARRIES ITS LOAD (jb, 3 Dec 2026), model/25.
      if (loopKind === 'floor' && window.ModelRailings?.deckEdgeCarry) moveDrag.carry = window.ModelRailings.deckEdgeCarry(shapedTag, edgeHeld);
      if (moveDrag.carry) moveDrag.magnet = magnetExcluding([...shapedTag.points, ...window.ModelRailings.carryPoints(moveDrag.carry)]);
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    const tagGrab = roomTagAt(at);
    if (tagGrab && selection.some(entry => entry.item === tagGrab)) {
      moveDrag = {
        kind: 'roomtag', tag: tagGrab, before: { ...tagGrab },
        grab: at, from: { ...tagGrab.at },
        sx: e.clientX, sy: e.clientY, active: false,
      };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // ── MOVING A STAIR ────────────────────────────────────────────────────
    //
    // Movie, 15 Oct: "Stairs locked -- no move or drag". They were: a stair
    // could be picked and deleted and that was the whole of it, so a flight
    // the suggester parked down the middle of the house could only be taken
    // out and re-suggested into the same place.
    //
    // A FLIGHT IS TWO POINTS AND IT TRAVELS AS ONE. start is the top nosing
    // and end fixes the downhill direction, so moving both by the same delta
    // keeps the run, the bearing, the shape and the turn -- a stair that is
    // moved is the same stair somewhere else, which is what a drag means.
    //
    // WITH THE OTHER SELECTED-OBJECT DRAGS, BEFORE THE CORNER, which is this
    // page's own order for them (dimrow, note and roomtag all sit above it):
    // the branch is reachable ONLY for a stair already selected, so a press on
    // a chosen flight tearing a wall corner out from under it would be the
    // page answering a gesture nobody made. The pick chain's own precedence
    // (wall and line BEFORE stair) is untouched -- it decides what the first
    // click selects, and nothing can be dragged here that it did not choose.
    // OR BY ITS CORNER, a selected flight's corner within a node's reach,
    // which may stand a hair outside it.
    const stairByCorner = filterAllows('stair')
      ? selection.filter(entry => entry.type === 'stair').map(entry => entry.item).find(st => stairCornerAt(st, at)) : null;
    const stairGrab = filterAllows('stair') ? (stairByCorner || stairAt(at)) : null;
    if (stairGrab && selection.some(entry => entry.item === stairGrab)) {
      const well = stairWellOf(stairGrab);
      const corner = stairCornerAt(stairGrab, at);
      moveDrag = {
        kind: 'stair', stair: stairGrab, before: { ...stairGrab },
        grab: corner ? { x: corner.x, z: corner.z } : at, corner,
        start: { ...stairGrab.start }, end: { ...stairGrab.end },
        well: well.hole, wellBefore: well.hole ? { ...well.hole } : null,
        wellPoints: well.hole ? well.hole.points.map(pt => ({ x: pt.x, z: pt.z })) : null,
        shared: well.shared,
        framing: stairFramingOf(stairGrab),
        sx: e.clientX, sy: e.clientY, active: false,
      };
      moveDrag.framingBefore = [...moveDrag.framing.beams, ...moveDrag.framing.columns].map(item => ({ item, before: { ...item } }));
      // ITS STACK RIDES ALONG (jb, 14 Nov 2026: "the multi-level stairs
      // LOCKED together, so that the stairs move as one peice"): every
      // flight on another floor it overlaps, each with its own well and
      // framing, by the grabbed flight's delta. ALT on the press: alone.
      // STACK UNLINKED (stackFree): alone too.
      moveDrag.mates = (e.altKey || stairGrab.stackFree === true ? []
        : stairStackOf(stairGrab).filter(mate => mate.stackFree !== true)).map(mate => {
        const w = stairWellOf(mate);
        const f = stairFramingOf(mate);
        return {
          stair: mate, before: { ...mate }, start: { ...mate.start }, end: { ...mate.end },
          well: w.hole, wellBefore: w.hole ? { ...w.hole } : null,
          wellPoints: w.hole ? w.hole.points.map(pt => ({ x: pt.x, z: pt.z })) : null,
          framingBefore: [...f.beams, ...f.columns].map(item => ({ item, before: { ...item } })),
        };
      });
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // AN END OF A PICKED SHELF OR ROD beats the wall corner it stands by:
    // the press is on the piece's own grip (builtInEndAt).
    const endGrip = builtInEndAt(at);
    const corner = endGrip ? null : cornerAt(at);
    // ── SLIDING AN OPENING ALONG ITS WALL ────────────────────────────────
    //
    // The third of the three Movie asked for: "i'll change them if i need to
    // afterwards". Place, take out, and now MOVE -- which is what "change"
    // most often means about a window that is a foot off.
    //
    // AFTER THE CORNER AND BEFORE THE WALL BODY, which is the same order the
    // pick chain keeps: a vertex beats what runs through it, and an opening
    // beats the wall it is cut into. In practice a corner and an opening
    // cannot be in the same place -- the bearing reserve keeps an opening off
    // both ends of its wall -- so the corner half is a rule stated rather
    // than a conflict resolved.
    const slide = corner || endGrip ? null : openingBodyAt(at);
    if (slide) {
      const host = openingWallsHere().find(wall => String(wall.id) === String(slide.wallId));
      if (host) {
        moveDrag = {
          kind: 'opening', opening: slide, host, grab: { x: at.x, z: at.z },
          // THE OFFSET IT STARTED AT, for the undo. One number, because that
          // is the whole of what a slide changes: an opening is a width and
          // an offset along a wall, and nothing else about it moves.
          was: slide.offset,
          prior: openingSlideWas(slide),
          live: liveRedimBegin(),
          sx: e.clientX, sy: e.clientY, active: false,
        };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    // ── SLIDING A FIXTURE, MOVING AN ISLAND (Movie, 20 Oct) ──────────────
    // After the opening, before the wall body, for the opening's reason: a
    // fixture already in the selection is a grab, and it beats the wall it
    // stands against. fixtureMoveBegin / fixtureMoveTo say what moves.
    // THE SINK OF A PICKED ISLAND slides along it (jb, 2 Dec 2026), the
    // island staying put: islandSinkAt / islandSinkTo in model/11.
    const sinkGrab = endGrip || corner || slide ? null : islandSinkAt(at);
    if (sinkGrab) {
      moveDrag = { ...islandSinkBegin(sinkGrab, at), sx: e.clientX, sy: e.clientY, active: false };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    const fixtureGrab = endGrip ? endGrip.fixture : corner || slide ? null : fixtureBodyAt(at);
    // TWO OR MORE FIXTURES IN HAND GO TOGETHER (jb, 1 Dec 2026), the one
    // under the hand among them -- the MOVE verb's block (fixtureSetSlide).
    // Not by a shelf's end (that end alone) nor its centre tab.
    const block = fixtureGrab && !endGrip && selection.some(entry => entry.item === fixtureGrab) ? fixtureSetSlide(at) : null;
    if (block && block.carry.moving.includes(fixtureGrab)) {
      moveDrag = { ...block, sx: e.clientX, sy: e.clientY, active: false };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (fixtureGrab) {
      const held = fixtureMoveBegin(fixtureGrab, at);
      if (held) {
        moveDrag = { kind: 'fixture', ...held, links: fixtureLinks(held.fixture), sx: e.clientX, sy: e.clientY, active: false };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    const body = corner ? null : segmentBodyAt(at);
    if (corner || body) {
      // A grabbed corner or wall takes the gesture whole: no pan starts, so
      // the sheet cannot slide out from under geometry being placed.
      // A RIGID ASSEMBLY MOVES WHOLE, and until now this page wrote that it
      // was rigid and then ignored it. createAssembly stamps `fixed` and
      // `stretchBehavior: 'rigid'` (:6573) and NOTHING READ EITHER -- so a
      // drafter who ticked "stays rigid" got a group whose walls still moved
      // one at a time, and the tick did nothing at all.
      //
      // This is the gesture the level-lock port needs: MODEL.dc.html gates the
      // lock on `sd.rigid && sd.group` (:7059), a drag armed only when a node
      // of a rigid assembly is grabbed (:11142). Without it applyLevelLockDelta
      // would be a function with no caller, which the order forbids for the
      // same reason the propagation port had to arrive with its drag.
      //
      // A CORNER PRESS STILL TAKES THE CORNER. Reshaping one node of a rigid
      // assembly is a different question from moving it, and it is not this
      // order's to answer -- MODEL.dc.html refuses that press outright
      // (:10956) and this page has never refused it. Left as it was rather
      // than changed in passing.
      const rigidGroup = (!corner && body)
        ? groups().find(g => g?.fixed === true
            && (g.members || []).some(m => m.type === 'wall'
              && String(m.id) === String(body.id)))
        : null;
      if (rigidGroup) {
        // EVERY POINT ONCE, through the module, for the reason uniquePoints
        // exists: a corner shared by two walls of this assembly is one object,
        // and moving it twice tears the assembly at its own corners.
        const pts = window.DraftLevelLock.uniquePoints(
          itemsOfGroupAnywhere(rigidGroup));
        moveDrag = {
          kind: 'group', body, group: rigidGroup, grab: at, slide: anchorSlide(rigidGroup),
          // ITS FIXTURES GO WITH IT (jb, 1 Dec 2026: "just the wall seems to
          // move and the cabinets stay where they are"): a piece on one of
          // its walls rides that wall; any other is carried as a block.
          carry: selectionFixtureCarry([
            ...itemsOfGroupAnywhere(rigidGroup).filter(item => (drawing.walls || []).includes(item)).map(item => ({ type: 'wall', item })),
            ...fixtures().filter(f => (rigidGroup.members || []).some(m => m.type === 'fixture' && String(m.id) === String(f.id)))
              .map(item => ({ type: 'fixture', item }))]),
          before: pts.map(v => ({ vtx: v, x: v.x, z: v.z, offX: v.offX, offZ: v.offZ })),
          // THE SIBLINGS GO IN THE UNDO SNAPSHOT TOO, taken here at arm time
          // while nothing has moved yet. Undo restores from `before`, and a
          // snapshot holding only the assembly the drafter grabbed would put
          // that one back and leave every floor the lock carried sitting where
          // the drag left it -- one Ctrl+Z, two buildings, no longer locked to
          // each other in fact while the file still says they are.
          lockBefore: levelLockSiblings(rigidGroup).flatMap(sib =>
            window.DraftLevelLock.uniquePoints(itemsOfGroupAnywhere(sib))
              .map(v => ({ vtx: v, x: v.x, z: v.z, offX: v.offX, offZ: v.offZ }))),
          sx: e.clientX, sy: e.clientY, active: false,
        };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      const ends = corner ? [corner] : movingEnds(body);
      const before = ends.map(v => ({ vtx: v, x: v.x, z: v.z, offX: v.offX, offZ: v.offZ }));
      moveDrag = {
        kind: corner ? 'corner' : 'wall',
        // The wall itself, not just its moving ends: §3's constraint call
        // needs the run to know which way perpendicular is.
        body,
        grab: at,
        before,
        // A ONE-ANCHOR ASSEMBLY ON A CORNER IN HAND rides it (anchorFollowers),
        // AND SO DO THE CORNERS SHARING ITS SPOT inside a picked assembly.
        follow: anchorFollowers(before, corner ? null : body)
          .concat(corner ? assemblyRiders(corner, before[0]) : []),
        sx: e.clientX, sy: e.clientY, active: false,
      };
      // ALT ONLY (Movie, 26 Oct): CTRL held is snapping off now.
      if (corner && e.altKey) detachCorner(moveDrag, corner);
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    // THE RING GOES WITH THE CLASSES. This runs when a press takes the
    // gesture: a highlight left burning under a wall being dragged says "you
    // could grab this" about a corner already in hand.
    canvas.classList.remove('over-corner', 'over-wall');
    if (hoverCorner) { hoverCorner = null; paint(); }
    dragging = startPan(e.clientX, e.clientY);
    // WITH SELECT IN HAND THE DRAG IS A BOX, not a pan (Movie, 4 Oct). A press
    // that never travels is still the click below; the box arms at the same
    // 4px a corner drag does.
    if (activeTool === RESTING_TOOL || activeTool === 'assembly') {
      itemBox = { from: at, to: at, active: false };
      dragging.box = itemBox;
    } else {
      canvas.classList.add('dragging');
    }
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    // ON A VIEW, a drawing tool follows the hand: the line or shape in
    // hand, the string, and the snap's ring before the first press.
    // A HOVER WITH NO BUTTON DOWN IS ALL THE VIEW'S: the plan's hover below
    // would only paint the same view again.
    if (drawing && activeCut() && (elevLineStart || elevPointerTip || elevDrawTool())) {
      elevMove(e);
      if (!e.buttons && e.pointerType !== 'touch') return;
    }
    if (e.pointerType === 'touch' && touchPts.has(e.pointerId)) {
      touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (twoPan && touchPts.size >= 2) {
        const m = touchMid();
        if (panElev(twoPan, m.x - twoPan.sx, m.y - twoPan.sy)) return;
        view.cx = twoPan.cx - (m.x - twoPan.sx) / view.scale;
        view.cz = twoPan.cz - (m.y - twoPan.sy) / view.scale;
        paint();
        return;
      }
    }
    if (twoPan) return;
    if (bandDrag) {
      // The same 4px arm the corner drag uses: under that it is a click, and a
      // one-pixel box that selects nothing is indistinguishable from a tap
      // that missed.
      if (!bandDrag.active
        && Math.hypot(e.clientX - bandDrag.sx, e.clientY - bandDrag.sy) > DRAG_ARM_PX) {
        bandDrag.active = true;
      }
      const rect = canvas.getBoundingClientRect();
      bandDrag.to = toWorld(e.clientX - rect.left, e.clientY - rect.top);
      boxAllHeld = allLevelsHeld(e);
      if (bandDrag.active) paint();
      return;
    }
    if (moveDrag) {
      const md = moveDrag;
      if (!md.active && Math.hypot(e.clientX - md.sx, e.clientY - md.sy) > DRAG_ARM_PX) {
        md.active = true;
        // A PRESS ON A PICKED LINE PIECE'S MIDDLE DIAMOND that turns into a
        // drag bends that piece (model/19); a plain click there still picks,
        // as any click on the line does.
        const bend = lineBendPress && lineBendPress.sx === md.sx && lineBendPress.sy === md.sy ? lineBendPress.line : null;
        if (bend && (md.kind === 'wall' || md.kind === 'items' || md.kind === 'group')) {
          moveDrag = { ...lineBendBegin(bend), grab: md.grab, sx: md.sx, sy: md.sy, active: true };
          lineBendPress = null;
          const rect = canvas.getBoundingClientRect();
          const raw = toWorld(e.clientX - rect.left, e.clientY - rect.top);
          lineBendDragTo(moveDrag, raw);
          cursorWorld = raw;
          paint();
          return;
        }
        // §4: unshare any corner this wall shares with a COLLINEAR neighbour,
        // before the first delta lands, so the connector grows with the drag
        // instead of appearing at the end of it.
      }
      if (md.active) {
        const rect = canvas.getBoundingClientRect();
        const raw = toWorld(e.clientX - rect.left, e.clientY - rect.top);
        if (md.kind === 'groundpt') { window.ModelGround.pointDragTo(md, raw); paint(); return; }
        if (md.kind === 'railpost') { window.ModelRailings.postDragTo(md, raw); paint(); return; }
        if (md.kind === 'railend') { window.ModelRailings.endDragTo(md, raw, !!e.altKey || md.altDown); cursorWorld = raw; paint(); return; }
        if (md.kind === 'railslide') { window.ModelRailings.slideTo(md, raw); cursorWorld = raw; paint(); return; }
        if (md.kind === 'deckstair') { window.ModelDeckStairs.dragTo(md, raw); paint(); return; }
        if (md.kind === 'windowwell') { window.ModelWindowWells.dragTo(md, raw); paint(); return; }
        if (md.kind === 'roofvent') { window.ModelRoofVents.dragTo(md, raw); paint(); return; }
        if (md.kind === 'elevator') { window.ModelElevators.dragTo(md, raw); paint(); return; }
        if (md.kind === 'sign') { window.ModelSigns.dragTo(md, raw); paint(); return; }
        if (md.kind === 'electric') { window.ModelElectricHand.dragTo(md, raw); paint(); return; }
        if (md.kind === 'electricwire') { window.ModelElectricHand.wireDragTo(md, raw); paint(); return; }
        if (md.kind === 'linebend') { lineBendDragTo(md, raw); cursorWorld = raw; paint(); return; }
        if (md.kind === 'ceilingtag') {
          // Half an inch of travel; a new record each event, so the undo
          // step's `before` keeps the old one.
          const dx = Math.round((raw.x - md.grab.x) * 24) / 24, dz = Math.round((raw.z - md.grab.z) * 24) / 24;
          md.shape.ceiling = { ...md.ceiling, tagX: (Number(md.ceiling.tagX) || 0) + dx, tagZ: (Number(md.ceiling.tagZ) || 0) + dz };
          md.moved = !!(dx || dz);
          paint();
          return;
        }
        if (md.kind === 'gablewall') { gableWallDragTo(md, raw); cursorWorld = raw; paint(); return; }
        if (md.kind === 'roofend') { roofEndDragTo(md, raw); cursorWorld = raw; paint(); return; }
        if (md.kind === 'beamend') {
          md.cursor = raw;
          beamEndDragTo(md, raw);
          paint();
          return;
        }
        if (md.kind === 'dimtext') {
          const here = toS(raw);
          const by = md.solve(here.x - md.grabS.x, here.y - md.grabS.y);
          const clean = v => Math.round(v * 1e4) / 1e4;
          md.dim.textAt = { along: clean(md.base.along + by.along), off: clean(md.base.off + by.off) };
          paint();
          return;
        }
        if (md.kind === 'dimrow') {
          // SQUARE TO THE LINE ONLY, in 3" steps: the row slides nearer or
          // farther and never along itself. New points each event, as the
          // tag's are, so the undo step keeps the ones it started with.
          const n = md.normal;
          const travel = (raw.x - md.grab.x) * n.x + (raw.z - md.grab.z) * n.z;
          // ONTO A BG ROW'S LINE when one is in reach (jb, 14 Dec 2026: "line
          // up the dimensions floor to floor"), else the 3" step.
          const caught = bgDimRowCatch(md, travel);
          const by = caught != null ? caught : Math.round(travel * 4) / 4;
          md.caughtBg = caught != null;
          md.row.forEach(({ item, start, end }) => {
            item.start = { ...start, x: start.x + n.x * by, z: start.z + n.z * by };
            item.end = { ...end, x: end.x + n.x * by, z: end.z + n.z * by };
          });
          md.by = by;
          paint();
          return;
        }
        if (md.kind === 'items') {
          // New points each event from the ones each item started with, so
          // the undo step's copies keep the points they were taken with.
          let dx = raw.x - md.grab.x, dz = raw.z - md.grab.z;
          // BY THE FOOT with the 1' light lit, as an assembly goes.
          if (footOn) { dx = quantiseFeet(dx); dz = quantiseFeet(dz); }
          const by = p => ({ ...p, x: p.x + dx, z: p.z + dz });
          md.items.forEach(({ type, item, before }) => {
            if (type === 'line') { item.start = by(before.start); item.end = by(before.end); }
            if (type === 'note') { item.anchor = by(before.anchor); item.text = by(before.text); }
          });
          md.moved = Math.abs(dx) > 1e-9 || Math.abs(dz) > 1e-9;
          paint();
          return;
        }
        if (md.kind === 'notesize') {
          noteSizeTo(md, toS(raw), planNoteSizeEnv(md));
          md.moved = true;
          paint();
          return;
        }
        if (md.kind === 'note') {
          // New points each event, as for a tag: the undo step holds the old.
          const dx = raw.x - md.grab.x, dz = raw.z - md.grab.z;
          const by = p => ({ x: p.x + dx, z: p.z + dz });
          if (md.part !== 'tip') md.note.text = by(md.text);
          if (md.part !== 'text') md.note.anchor = by(md.anchor);
          paint();
          return;
        }
        if (md.kind === 'holebody') {
          // The whole hole with the hand, on the half inch of travel.
          const dx = Math.round((raw.x - md.grab.x) * 24) / 24, dz = Math.round((raw.z - md.grab.z) * 24) / 24;
          md.hole.points = md.before.points.map(p => ({ ...p, x: p.x + dx, z: p.z + dz }));
          md.moved = Math.abs(dx) + Math.abs(dz) > 0;
          paint();
          return;
        }
        if (md.kind === 'roomcorner') {
          // THE INSTRUMENTS READ ON A LOOP CORNER'S DRAG AS ON A WALL'S (jb,
          // 10 Nov 2026: "when placing the AREA / SHAPE i'd like to be able
          // to use the node snap and T Square functions, they don't seem to
          // work for placing or changing the nodes"). Placing went through
          // loopPoint -> drawPoint and had them; a corner DRAGGED caught a
          // wall's node or face corner and nothing else -- not a line's end,
          // not another shape's corner, not a fixture's, no cross line, no
          // square -- and rounded its coordinates, not its travel, by the
          // foot. So this is the wall corner's own order (md.kind ===
          // 'corner' below), through the same helpers: square from where the
          // corner started, then the magnet (axis-projected while squaring),
          // then the cross lines, then the foot when nothing caught.
          // THE MAGNET IS EVERYTHING ON THE LEVEL BUT THE CORNER IN HAND
          // (magnetExcluding: by reference and by position, worked out once
          // per drag), so the corner cannot catch itself and stick.
          const held = md.points[md.index];
          const from = (md.from ||= { x: held.x, z: held.z });
          const wanted = tsquareLive() ? squareTo(from, raw) : raw;
          const fixed = tsquareLive() ? squaredAxis(from, raw) : null;
          const magnet = snapLive() ? (md.magnet ||= magnetExcluding([held])) : null;
          // THE NEARER OF A NODE AND A FACE CORNER WINS (Movie, 25 Oct: "i
          // had a hard time getting the flooring area shape to locate
          // exactly onto the inside corner"): strongerPoint's rule, asked
          // before any node-first catch, so a wall's centre node two inches
          // off never beats the inside corner the hand is on. Nothing in
          // reach, the square's axis takes the faces it crosses and a free
          // hand takes the nearest face, as a wall's node does.
          const catchAt = p => (magnet ? strongerPoint(p, magnet.nodes, magnet.corners) : null);
          const point = catchAt(wanted);
          const hit = point
            ? { pt: fixed === 'z' ? { x: point.v.x, y: 0, z: wanted.z } : fixed === 'x' ? { x: wanted.x, y: 0, z: point.v.z }
              : { x: point.v.x, y: 0, z: point.v.z }, corner: point.v, node: !!point.node }
            : fixed ? axisMagnet(wanted, fixed, held, magnet)
              : (f => (f ? { pt: { x: f.pt.x, y: 0, z: f.pt.z }, seg: f.seg } : null))(magnet ? nearestFace(magnet.segs, wanted) : null);
          md.lit = hit;
          md.cursor = raw;
          // THE WAY THE HAND POINTS, squared, unsnapped and unrounded: a
          // length typed with R (loopCornerTyped) goes this way from where
          // the corner started, even while the foot holds the corner home.
          md.aim = { x: wanted.x, z: wanted.z };
          cursorWorld = raw;
          const snapped = hit?.pt || null;
          const tracked = !snapped && !fixed
            ? trackSnap(wanted, [held], (md.rays ||= (m => [...m.nodes, ...m.corners])(magnetExcluding([held])))) : null;
          // MIN 0 FEET, the dragged corner's rule: a nudge rounds back home.
          const footed = footOn ? onTheFoot(from, { x: wanted.x, z: wanted.z }, 0) : wanted;
          const landed = snapped || (tracked
            ? { x: tracked.rays.some(r => r.axis === 'x') ? tracked.pt.x : footed.x,
              z: tracked.rays.some(r => r.axis === 'z') ? tracked.pt.z : footed.z }
            : footed);
          // A ROOM TAG'S CORNER ON A WALL'S NODE TAKES THE NODE AS ITSELF --
          // the node's own object, which is what links the corner to it --
          // and on a face corner (the inside corner of two walls, say) takes
          // it at its offset from the nearest wall end, so the floor follows
          // that wall too. THE NEARER OF THE TWO WINS (Movie, 25 Oct: "i had
          // a hard time getting the flooring area shape to locate exactly
          // onto the inside corner"), which is strongerPoint's rule.
          const corner = hit?.corner || null;
          const wallNode = corner && hit.node && walls().some(w => w.start === corner || w.end === corner) ? corner : null;
          let pt;
          if (md.loopKind === 'roomtag' && wallNode) pt = wallNode;
          else if (md.loopKind === 'roomtag' && corner && !hit.node) {
            const link = roomLinkAt(corner);
            pt = { x: corner.x, z: corner.z, ...(link ? { link } : {}) };
          } else pt = { x: landed.x, z: landed.z };
          // A SHAPE'S OR FLOOR'S CORNER TAKES THE NUMBERS ONLY: no node, no link.
          if (md.loopKind !== 'roomtag') pt = md.loopKind === 'floor' ? { x: pt.x, y: 0, z: pt.z } : { x: pt.x, z: pt.z };
          // A CORNER TAKEN ONTO ITS NEIGHBOUR MERGES WITH IT (jb, 2 Dec 2026:
          // "if i place one node on top of another it deletes the lines
          // between those 2 nodes makes it one node"). The neighbours are
          // not in the magnet (a loop's own corners are not snap targets),
          // so the hand within a grip's reach of one is put right on it,
          // lit, and the release (below) lets the corner go.
          {
            const n = md.points.length;
            const near = n > 3 ? [md.points[(md.index + n - 1) % n], md.points[(md.index + 1) % n]]
              .find(q => Math.hypot(q.x - raw.x, q.z - raw.z) <= CORNER_GRAB_PX / view.scale) : null;
            if (near) {
              pt = md.loopKind === 'floor' ? { x: near.x, y: 0, z: near.z }
                : md.loopKind === 'roomtag' ? (near.link || walls().some(w => w.start === near || w.end === near) ? near : { x: near.x, z: near.z })
                  : { x: near.x, z: near.z };
              md.lit = { pt: { x: near.x, y: 0, z: near.z }, corner: near, node: true };
            }
          }
          md.points = md.points.map((p, i) => (i === md.index ? pt : p));
          md.tag.points = md.points;
          md.moved = true;
          paint();
          return;
        }
        if (md.kind === 'roomedge') {
          // SQUARE TO ITSELF, by the foot with the light lit, from the ring
          // as it stood -- never slid again from the last event.
          const pts = md.before.points, i = md.index, n = pts.length;
          const a = pts[i], b = pts[(i + 1) % n];
          const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
          const nn = { x: -(b.z - a.z) / len, z: (b.x - a.x) / len };
          let dist = (raw.x - md.grab.x) * nn.x + (raw.z - md.grab.z) * nn.z;
          // THE CATCH BEATS THE FOOT, as it does on every drag (jb, 11 Nov
          // 2026: "want to snap to a node on the other one"): the slid
          // edge's line takes a node, a corner or a parallel face in reach
          // (loopEdgeSeek), with SNAP lit and Ctrl up; nothing in reach, the
          // foot rounds the travel as it did.
          const caught = snapLive() ? loopEdgeSeek(md, dist, raw) : null;
          if (caught) dist = caught.dist;
          else if (footOn) dist = quantiseFeet(dist);
          md.lit = caught ? caught.lit : null;
          md.cursor = raw;
          const mk = md.loopKind === 'floor' ? p => ({ x: p.x, y: 0, z: p.z }) : p => ({ x: p.x, z: p.z });
          // A DECK'S LOAD (jb, 3 Dec 2026), model/25: its railings, stair
          // and posts ride the edge; a railing that would shrink to nothing
          // holds the edge where it last was.
          if (md.carry && !window.ModelRailings.carryTo(md.carry, dist)) { paint(); return; }
          md.points = slideLoopEdge(pts, i, dist, mk);
          md.tag.points = md.points;
          md.moved = Math.abs(dist) > 1e-9;
          md.dist = dist;
          cursorWorld = raw;
          paint();
          return;
        }
        if (md.kind === 'roomtag') {
          // A NEW POINT EACH EVENT, never the old one edited: the undo step
          // holds the point the tag started at, and it must stay that point.
          const dx = raw.x - md.grab.x, dz = raw.z - md.grab.z;
          md.tag.at = { x: md.from.x + dx, z: md.from.z + dz };
          // THE NAME MOVES ALONE, inside its shape (Movie, 23 Oct: "allow the
          // ROOM TAG to be moved around within the 'flooring' area without
          // changing the flooring") and OUTSIDE it too (jb, 10 Nov 2026:
          // "allow the 'room tag' to be in a position on the outside of the
          // 'area measurement'"). The shape never follows the name; a tag
          // set down outside its loop draws a leader back to it, and the
          // MOVE verb is what takes name and shape together.
          paint();
          return;
        }
        if (md.kind === 'stair') {
          // NEW POINTS EACH EVENT, measured from where each one started and
          // never edited in place -- the undo step holds the objects the drag
          // began with, which is the discipline every branch above keeps and
          // the only thing that makes one Ctrl+Z put the flight back.
          //
          // BY THE DELTA, absolutely from the grab, for the wall branch's
          // reason: both points travel exactly the same distance rather than
          // the same distance to within the drift of a hundred events -- and a
          // flight whose two ends drift apart is a flight whose run and
          // bearing have quietly changed.
          let dx = raw.x - md.grab.x, dz = raw.z - md.grab.z;
          // WITH THE FOOT LIGHT LIT THE FOOT IS THE SNAP, per axis, exactly as
          // the wall drag does it -- quantiseFeet reached rather than rounding
          // written here again.
          if (footOn) { dx = quantiseFeet(dx); dz = quantiseFeet(dz); }
          md.stair.start = { x: md.start.x + dx, z: md.start.z + dz };
          md.stair.end = { x: md.end.x + dx, z: md.end.z + dz };
          // HELD BY A CORNER, that corner lands exactly on a node, a face
          // corner or a line it is brought to -- a point before the faces.
          md.lit = null;
          if (snapLive()) {
            md.outline ||= stairOutlineOf({ ...md.stair, start: md.start, end: md.end });
            md.magnet ||= magnetExcluding(md.outline.corners);
            let caught = null;
            if (md.corner) {
              const held = { x: md.corner.x + dx, z: md.corner.z + dz };
              const hit = pointCatch(held, md.magnet);
              if (hit) caught = { dx: dx + hit.land.x - held.x, dz: dz + hit.land.z - held.z, lit: hit };
            }
            // ANY OTHER CORNER, OR AN EDGE, onto a node, a T's corner or a
            // wall's face (jb, 15 Nov 2026), whatever shape the flight is.
            caught ||= stairSeek([md.outline], dx, dz, md.magnet);
            if (caught) {
              dx = caught.dx;
              dz = caught.dz;
              md.lit = caught.lit;
              md.stair.start = { x: md.start.x + dx, z: md.start.z + dz };
              md.stair.end = { x: md.end.x + dx, z: md.end.z + dz };
            }
          }
          // AND ON TO A WALL'S INSIDE FACE when its side comes within reach
          // (Movie, 18 Oct), the well going the same way.
          const snap = md.lit ? null : stairFaceSnap(md.stair);
          if (snap) {
            dx += snap.frame.n.x * snap.shift;
            dz += snap.frame.n.z * snap.shift;
            md.stair.start = { x: md.start.x + dx, z: md.start.z + dz };
            md.stair.end = { x: md.end.x + dx, z: md.end.z + dz };
          }
          // NO STOP AT THE HOUSE LINE for a REDUCE BASEMENT flight any more
          // (jb, 23 Nov 2026): it fought the corner snap -- a corner brought
          // to a wall's corner was pulled 6" off it, or an L shoved out of
          // the house -- and jb ruled "remove the 'basement rule'".
          // THE WELL TRAVELS WITH THE FLIGHT, by the same delta rather than
          // re-cut from the moved stair: the hole's LENGTH comes from headroom
          // and may have been nudged or drawn wider than the run, and re-
          // deriving it would silently replace the drafter's hole with the
          // suggester's. A NEW ARRAY each event, for the reason above -- the
          // undo copy holds the array the drag started with.
          if (md.well) {
            md.well.points = md.wellPoints.map(pt => ({ x: pt.x + dx, z: pt.z + dz }));
          }
          // ITS FRAMING BY THE SAME DELTA, from where each piece started.
          const frameBy = list => list.forEach(({ item, before }) => {
            const by = p => ({ ...p, x: p.x + dx, z: p.z + dz });
            if (item.point) item.point = by(before.point);
            else { item.start = by(before.start); item.end = by(before.end); }
          });
          frameBy(md.framingBefore);
          // AND ITS STACK, each flight on the other floors by the same delta
          // the grabbed one finally took (snaps and all), so they stay over
          // one another exactly.
          (md.mates || []).forEach(m => {
            m.stair.start = { x: m.start.x + dx, z: m.start.z + dz };
            m.stair.end = { x: m.end.x + dx, z: m.end.z + dz };
            if (m.well) m.well.points = m.wellPoints.map(pt => ({ x: pt.x + dx, z: pt.z + dz }));
            frameBy(m.framingBefore);
          });
          md.moved = Math.abs(dx) > 1e-9 || Math.abs(dz) > 1e-9;
          paint();
          return;
        }
        if (md.kind === 'fixture') { fixtureMoveTo(md, raw); carryFixtureLinks(md); paint(); return; }
        if (md.kind === 'islandsink') { islandSinkTo(md, raw); paint(); return; }
        if (md.kind === 'fixtures') { fixtureSetTo(md, raw); paint(); return; }
        if (md.kind === 'opening') {
          const G = window.DraftGeometry2D;
          // PAST A JOINT IN A STRAIGHT WALL, onto the next piece (jb, 29 Nov
          // 2026; openingHostFor): the hand's spot on the wall's line decides.
          // With the 1' light lit it goes by whole steps from the press
          // (openingSlidePoint), not to the hand.
          const line = footOn ? openingSlideLine(md) : null;
          const stepped = line ? openingSlidePoint(md, (raw.x - md.grab.x) * line.u.x + (raw.z - md.grab.z) * line.u.z) : null;
          { const f = openingSlideFrame(md.host); if (f) openingHostFor(md, stepped || f.at(f.along(raw))); }
          const wall = md.host;
          const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
          const length = Math.hypot(dx, dz);
          // ALONG THE WALL, AND ONLY ALONG IT. The pointer is projected onto
          // the wall's own axis, so the opening tracks the finger down the
          // wall and ignores everything across it -- which is the only motion
          // an opening HAS. A drag that read the raw point would need the
          // drafter to trace a 6" strip to move a window three feet.
          const along = ((raw.x - wall.start.x) * dx + (raw.z - wall.start.z) * dz)
            / (length * length) * length;
          // AND IT CATCHES as it slides (jb, 29 Nov 2026: "when i start to
          // move the door the SNAPS stop working"; openingSlideSeek) -- a
          // catch is already inside the clamp.
          md.cursor = raw;
          const caught = openingSlideSeek(md, along, raw);
          md.lit = caught ? caught.lit : null;
          // CLAMPED EVERY EVENT, not checked at the end. The clamp is what
          // keeps the bearing under the lintel, and an opening allowed to run
          // off the end and be pulled back on release would be a drawing that
          // was briefly impossible -- and would stay impossible if the drag
          // ended off-canvas.
          const clamped = caught ? { offset: caught.offset } : G.clampOpeningToWall(wall, stepped ? openingSlideFrame(wall).along(stepped) : along, md.opening.width, {
            walls: openingHostSiblings(wall),
            thicknessFt: openingThicknessFt(),
          });
          if (clamped && clamped.offset !== md.opening.offset) {
            md.opening.offset = clamped.offset;
            liveRedimStep(md.live);
          }
          paint();
          return;
        }
        if (md.kind === 'group') {
          // THE ASSEMBLY MOVES BY THE DELTA, measured absolutely from the
          // grab for the same reason the wall branch below does it: every
          // point travels exactly the same distance, rather than the same
          // distance to within the float drift of a hundred pointermove
          // events. Each point is written from its OWN start, so the assembly
          // keeps its shape no matter how many events the drag took.
          let dx = raw.x - md.grab.x, dz = raw.z - md.grab.z;
          // HELD SQUARE BY THE T-SQUARE, the MOVE verb's rule: the larger
          // travel wins.
          // TWO ANCHORS ON A LINE: along it only, like a window (anchorSlide).
          if (md.slide) ({ dx, dz } = slideDelta(md.slide, dx, dz));
          else if (tsquareLive()) { if (Math.abs(dx) >= Math.abs(dz)) dz = 0; else dx = 0; }
          // AND BY THE FOOT with the 1' light lit, the MOVE verb's rule
          // (Movie, 20 Oct: "make it work for when i moved grouped stuff too").
          if (footOn && !md.slide) { dx = quantiseFeet(dx); dz = quantiseFeet(dz); }
          md.before.forEach(b => { b.vtx.x = b.x + dx; b.vtx.z = b.z + dz; });
          md.before.forEach(b => relinkVertex(b.vtx));
          if (md.carry) fixtureCarryTo(md.carry, dx, dz);
          // THE LOCKED SIBLINGS DO NOT MOVE HERE. They move ONCE, on the
          // release, by the drag's TOTAL displacement -- which is what
          // MODEL.dc.html does (:7059, inside the pointerup handler at :6973,
          // with `sd.anchor.x - sd.starts.get(sd.anchor).x`).
          //
          // Worth naming, because the call site reads like a move handler and
          // was read as one: the delta DC passes is the total from the drag's
          // start, so calling it per pointermove would translate the siblings
          // by the whole distance again on every event and run them away
          // exponentially. Release is not a style choice there, it is what
          // that delta means.
          paint();
          return;
        }
        if (md.kind === 'corner') {
          // The corner goes TO the cursor, not by the cursor's delta — the old
          // page's node drag writes the point through (MODEL.dc.html:10848),
          // so a corner grabbed off-centre still lands under the pointer.
          //
          // ── THE INSTRUMENTS READ ON A POINT DRAG TOO ──────────────────────
          //
          // Movie: "dragging a point ignores the T-square and 1' snap". It did,
          // and only here: a run being DRAWN goes through drawPoint, which
          // squares it, projects the corner snap onto the axis and rounds the
          // whole foot. A point being DRAGGED went through cornerSnap and
          // nothing else, so the same two lit instruments governed where a
          // corner could be PUT and said nothing about where it could be
          // MOVED -- a drafter who squared a wall to draw it could pull it off
          // square a minute later with the T-square still down.
          //
          // SO THIS IS drawPoint's OWN ORDER, with the corner's starting place
          // as the `from` that a drawn run takes from drawStart. Reached
          // through the same three helpers rather than re-derived: square,
          // then the snap (axis-projected while squaring, so the squared
          // coordinate is kept exactly), then the foot if no real corner was
          // caught.
          //
          // THE SNAP STILL BEATS THE FOOT, which is drawPoint's rule and its
          // reason: "a snap that lands on a real corner is the one case where
          // the foot gives way -- the corner is where the geometry actually
          // joins". A corner caught and then rounded off again would be a snap
          // the drafter saw take and then saw let go.
          //
          // WITH NEITHER INSTRUMENT LIT THIS IS WHAT IT ALWAYS WAS: `wanted` is
          // `raw`, `fixed` is null, and the line below is
          // cornerSnap(raw, vtx) || raw.
          //
          // THE LIT INSTRUMENTS, NOT squaring() AND onTheFoot_if(). Those two
          // answer "is this run being held square / rounded", and BOTH carry
          // `board === 'toy'` as well as the switch -- which is right for a
          // run being DRAWN, where TOY's four directions are the board's own
          // rule. A corner DRAG on TOY has never been squared: toy-constraints
          // governs what moves there, and model-html-save.spec.js's bone-built
          // fixture drags a corner 90 across and 50 down and expects both to
          // land. Squaring that by the board would be this fix leaking into
          // TOY -- the same leak in the other direction that §3's gate is
          // written against -- so the gate here is the drafter's switch and
          // nothing else. Whether TOY should square a dragged corner is a
          // question for the board, not for this bug.
          const grabbed = md.before[0];
          const from = { x: grabbed.x, z: grabbed.z };
          const wanted = tsquareLive() ? squareTo(from, raw) : raw;
          const fixed = tsquareLive() ? squaredAxis(from, raw) : null;
          // THE MAGNET ON A DRAG TOO, with SNAP lit off TOY: the corners and
          // faces of every wall the node does not belong to.
          const magnet = snapLive() ? (md.magnet ||= dragMagnet(grabbed.vtx)) : null;
          const hit = fixed
            ? axisMagnet(wanted, fixed, grabbed.vtx, magnet)
            : dragMagnetAt(wanted, grabbed.vtx, magnet);
          md.lit = hit;
          md.cursor = raw;
          // THE CURSOR READS THROUGH THE DRAG: the pointermove below this
          // branch never runs while an end is held, so the rays' "in line
          // with the hand" (litRays) read a cursor left where the press was.
          cursorWorld = raw;
          const snapped = hit?.pt || null;
          // THE CROSS LINES PULL TOO (Movie, 22 Oct), when no node or face has
          // caught and the square is not holding an axis: the end lands on
          // the line through whichever corner it is in line with -- the
          // inside corner of the room it is being trimmed to, as often as
          // not -- off the magnet's own corners (trackingNodes), never the
          // dragged wall's own, which travel with the hand.
          const tracked = !snapped && !fixed
            ? trackSnap(wanted, [], (md.rays ||= dragMagnet(grabbed.vtx).corners)) : null;
          // MIN 0 FEET, not the drawn run's 1: a nudge of less than half a foot
          // rounds back to where the corner started, and a corner that stayed
          // put is the honest answer to a hand that barely moved.
          // THE CROSS LINE KEEPS ONLY THE AXIS IT WON; the foot still rounds
          // the other (the body drag's own rule: "the catch keeps the across
          // it won; the along is rounded"), so a 2.4 ft pull along a line
          // some corner shares still lands on the foot.
          const footed = footOn ? onTheFoot(from, { x: wanted.x, z: wanted.z }, 0) : wanted;
          const landed = snapped || (tracked
            ? { x: tracked.rays.some(r => r.axis === 'x') ? tracked.pt.x : footed.x,
              z: tracked.rays.some(r => r.axis === 'z') ? tracked.pt.z : footed.z }
            : footed);
          // AND WITHIN AN INCH OF A LINE THE RUN CROSSES, THE END IS ON IT
          // (inchJoin): a catch that beats the foot, as every catch does.
          const joined = inchJoin(grabbed.vtx, landed, (md.segs ||= dragMagnet(grabbed.vtx).segs));
          const pt = joined ? joined.pt : landed;
          grabbed.vtx.x = pt.x;
          grabbed.vtx.z = pt.z;
          // ON A FIXTURE'S HALF-INCH CORNER, THE WALL'S FACE GOES THERE, a
          // loose far end stepping across with it -- from where it stood when
          // the drag began, so a hand that moves off the corner puts it back.
          // THE WALL IS THE ONE THIS END BELONGS TO: a press on a corner arms
          // with no body, so it is found -- and only when there is one wall.
          const own = md.body && walls().includes(md.body) ? md.body
            : (() => { const at = walls().filter(w => w.start === grabbed.vtx || w.end === grabbed.vtx); return at.length === 1 ? at[0] : null; })();
          if (own) {
            const other = own.start === grabbed.vtx ? own.end : own.start;
            if (md.faceFrom === undefined) {
              md.faceFrom = looseEnd(other, own) ? { x: other.x, z: other.z } : null;
              if (md.faceFrom) md.faceBefore = [{ vtx: other, x: other.x, z: other.z, offX: other.offX, offZ: other.offZ }];
            }
            const shift = faceOntoGap(own, grabbed.vtx, { otherFrom: md.faceFrom });
            if (!shift && md.faceFrom) { other.x = md.faceFrom.x; other.z = md.faceFrom.z; relinkVertex(other); }
          }
          // THE DOORS AND WINDOWS ON THE WALLS THIS END BELONGS TO STAY PUT.
          keepOpeningsPut(md, grabbed);
        } else {
          // A WALL MOVES BY THE DELTA, and the delta is measured from where
          // the press landed to where the cursor is now — never accumulated
          // move to move. Absolute is what makes "both ends travelled the same
          // distance" exactly true, rather than true to within the float drift
          // of a hundred pointermove events.
          let dx = raw.x - md.grab.x, dz = raw.z - md.grab.z;
          // ALT HELD: the wall goes on its own, its corners let go. (SHIFT
          // until 27 Oct; Shift holds the drag square now, as ARCHICAD's does,
          // and Alt is the corner's own key -- Alt-drag detaches a corner.)
          if (!md.jog) setWallLoose(md, e.altKey);
          // THE T-SQUARE HOLDS A MOVED WALL SQUARE (Movie, 18 Oct: "i like how
          // the walls move, but when the T is on they should stay moving 90
          // degrees it is free moving right now but the T is on"). The wall
          // slides across its own run only, so the walls meeting its ends
          // stretch along their own lines and stay at 90.
          if (tsquareLive() && md.body?.start && md.body?.end) {
            const ux = md.body.end.x - md.body.start.x, uz = md.body.end.z - md.body.start.z;
            const len = Math.hypot(ux, uz);
            if (len > 1e-6) {
              const nx = -uz / len, nz = ux / len, across = dx * nx + dz * nz;
              dx = nx * across; dz = nz * across;
            }
            // AND A NEIGHBOUR IN LINE WITH IT GETS A JOG, not a tilt (jb,
            // 10 Nov 2026: push / pull one half of a BREAK). See jogInline.
            if (!md.loose) jogInline(md);
          }
          // THE FACES SEEK, after the ends' own corner snap and before the
          // foot: a face that catches beats the foot, the corner drag's own
          // rule ("a snap that lands on a real corner is the one case where
          // the foot gives way").
          const ends = !footOn ? wallSnapDelta(md.before, dx, dz) : null;
          const seek = !ends && snapLive() ? wallFaceSeek(md, dx, dz) : null;
          md.lit = seek ? seek.lit : null;
          md.cursor = raw;
          if (ends) { dx = ends.dx; dz = ends.dz; }
          else if (seek) {
            dx = seek.dx; dz = seek.dz;
            // AND THE OTHER AXIS STILL LANDS ON THE FOOT (Movie, 20 Oct: "the
            // 1' thing works when i change the wall lengths though i just
            // noticed but not moving walls side to side"). A face catches
            // ACROSS the run and the travel ALONG it is the hand's -- and in
            // a house a parallel face nearly always catches, so with the
            // light lit the wall slid wherever the hand stopped along its
            // run. The catch keeps the across it won; the along is rounded.
            if (footOn) { const q = footAlongRun(md.body, dx, dz); dx = q.dx; dz = q.dz; }
          }
          else if (footOn) {
            // THE FOOT LIGHT'S DRAG. The light rounds DISTANCE. That is the
            // whole of it.
            //
            // PER AXIS, because a free drag has two components and the wall
            // must land a whole foot in each. Quantising the MAGNITUDE and
            // keeping the bearing would move an axis-aligned wall a whole
            // foot -- the same answer -- but leave a diagonal drag's ends on
            // no foot at all, which is the opposite of what the light says.
            //
            // It replaces wallSnapDelta rather than running after it: with the
            // light lit the foot IS the snap, and rounding a corner snap
            // afterwards would pull the wall back off the corner it had just
            // caught.
            dx = quantiseFeet(dx); dz = quantiseFeet(dz);
          }
          md.before.forEach(b => { b.vtx.x = b.x + dx; b.vtx.z = b.z + dz; });
        }
        // Live, on every move, exactly where the old page relinks — not once
        // on release. The two agree at the end of a completed drag; they part
        // company on a drag the browser cancels mid-gesture, and matching the
        // old page is the point.
        followAnchors(md.follow);
        md.before.forEach(b => relinkVertex(b.vtx));
        (md.follow || []).forEach(f => relinkVertex(f.vtx));
        jogRingsFollow(md);
        paint();
      }
      return;
    }
    if (!dragging) {
      // HOVER HINT. The handles are 8px squares and the grab zone is 30, so
      // without this there is nothing on screen telling a drafter where the
      // corner tool starts and the pan ends — and now the same for the body of
      // a selected wall, whose grab zone has no marks on it at all.
      const rect = canvas.getBoundingClientRect();
      const at = toWorld(e.clientX - rect.left, e.clientY - rect.top);
      // The instruments read the cursor, which is what makes them
      // instruments: length and angle are live while the run is in hand and
      // blank when it is not, exactly as the old strip behaves.
      // LET GO OF SHIFT, THE FIRST REAL MOVE FREES THE CURSOR (refPoint);
      // UNLOCKED, THE NODE UNDER IT IS THE ONE SHIFT WILL LINE UP ON.
      if (refLock?.released && cursorWorld && Math.hypot(at.x - refLock.at.x, at.z - refLock.at.z) * view.scale > 6) dropRefLock();
      if (!refLock && REF_TOOLS.has(activeTool)) {
        const node = snapNodeAt(at);
        if (node) refHover = { x: node.x, z: node.z };
      }
      cursorWorld = at;
      pointerScreen = { x: e.clientX, y: e.clientY, type: e.pointerType };
      stripRefresh();
      const corner = cornerAt(at);
      canvas.classList.toggle('over-corner', !!corner || loopGripUnder(at) || !!lineBendGripAt(at, corner));
      canvas.classList.toggle('over-wall', !corner && !!segmentBodyAt(at));
      // REPAINT ONLY WHEN THE ANSWER CHANGES, and identity is what decides:
      // cornerAt hands back the POOLED VERTEX OBJECT, so `!==` is "a different
      // corner", not "different numbers". A pointermove fires on every pixel
      // and this branch is the page's hot path -- repainting on each one would
      // put a full canvas redraw behind a mouse sweep across the sheet, which
      // is the cost the rail's one-seat-per-frame rule exists to avoid.
      //
      // Entering a corner, leaving it, and crossing straight from one to its
      // neighbour are all the same test, which is why it is one line.
      if (corner !== hoverCorner) { hoverCorner = corner; litCornerChanged(); paint(); }
      // AND A PICKED LOOP'S CORNER GRIP UNDER THE HAND LIGHTS (litLoopCorner).
      else if (litCornerChanged()) paint();
      // AND THE ONE EXCEPTION TO THE RULE ABOVE -- see previewTracksCursor.
      // `else`, so a move that crossed a corner boundary paints ONCE: the
      // branch above has already done it.
      else if (previewTracksCursor()) paint();
      // AND WHEN THE SNAP UNDER THE CURSOR CHANGES, with no run in hand yet:
      // the orange donut has to come and go over a node before the first
      // press, and nothing else repaints there.
      // AND FLOOR / SHAPE before their first corner (jb, 19 Nov 2026: the
      // wall corners catch "for lines area etc too floor"): the ring shows
      // where the first press will land, as a line's does.
      else if (drawsRun() || activeTool === 'outline' || activeTool === 'floor' || activeTool === 'shape'
        || (typeof draftPickFrom === 'function' && draftPickFrom())) {
        const snap = drawSnap(at);
        const key = snap.pt ? `${snap.pt.x},${snap.pt.z},${snap.node ? 'n' : snap.bullseye ? 'b' : 'r'}` : '';
        if (key !== lastSnapKey) { lastSnapKey = key; paint(); }
      }
      // AND DOOR / WINDOW, when the middle under the hand changes (model/11).
      else if (activeTool === 'fenestration' && (openingMidAt(at)?.wall.id ?? '') !== (canvas.getAttribute('data-opening-mid') ?? '')) paint();
      // AND WITH MOVE ARMED, when what the hand would catch changes, or the
      // hand has gone a few pixels -- the faint glow around it follows at
      // that grain, not per pixel.
      else if (moveState?.on && !moveState.drag && selection.length) {
        const lit = moveHover()?.lit;
        const key = lit ? `${lit.pt.x},${lit.pt.z},${tierOf(lit)}` : '';
        const far = !moveHoverAt || Math.hypot(at.x - moveHoverAt.x, at.z - moveHoverAt.z) * view.scale > 6;
        if (key !== lastSnapKey || far) { lastSnapKey = key; moveHoverAt = at; paint(); }
      }
      return;
    }
    dragging.moved = Math.max(dragging.moved,
      Math.hypot(e.clientX - dragging.sx, e.clientY - dragging.sy));
    if (dragging.box) {
      const rect = canvas.getBoundingClientRect();
      dragging.box.to = toWorld(e.clientX - rect.left, e.clientY - rect.top);
      boxAllHeld = allLevelsHeld(e);
      if (dragging.moved > DRAG_ARM_PX) dragging.box.active = true;
      if (dragging.box.active) paint();
      return;
    }
    if (panElev(dragging, e.clientX - dragging.sx, e.clientY - dragging.sy)) return;
    view.cx = dragging.cx - (e.clientX - dragging.sx) / view.scale;
    view.cz = dragging.cz - (e.clientY - dragging.sy) / view.scale;
    paint();
  });
  const endDrag = e => {
    if (e && e.pointerType === 'touch') {
      touchPts.delete(e.pointerId);
      if (twoPan) {
        if (touchPts.size < 2) twoPan = null;
        if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        return;
      }
    }
    if (bandDrag) {
      const band = bandDrag;
      bandDrag = null;
      if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      const allHeld = allLevelsHeld(e);
      boxAllHeld = false;
      if (band.active) {
        // THE RECTANGLE choice on the SELECT key's pop-up (jb, 5 Dec 2026)
        // is the WINDOW mode with the plain box's own CAD rule: left to
        // right takes what it encloses, right to left what it crosses too,
        // and a box over a roof's nodes and nothing whole picks those nodes.
        const rect = selectionMode === 'window';
        const crossing = rect && boxIsCrossing(band);
        const raw = allHeld ? boxCatch(band.from, band.to, { crossing, all: true })
          : crossing ? boxCatch(band.from, band.to, { crossing: true })
          : enclosedBy(band.from, band.to);
        const nodes = rect && !raw.length && !allHeld ? roofNodesInBox(band.from, band.to) : null;
        if (nodes) {
          pickRoofNodes(nodes.roof, nodes.list);
          paint();
          return;
        }
        // Deduped by item. withGroup is the identity today (see its note), so
        // this is a straight copy -- kept as the shape it will need if the
        // whole-assembly question above is ever answered yes.
        const caught = [];
        raw.forEach(entry => withGroup(entry).forEach(w => {
          if (!caught.some(c => c.item === w.item)) caught.push(w);
        }));
        // SHIFT ADDS TO WHAT IS THERE, exactly as it does for a click, and the
        // old page's own `!shiftHeld` replace flag. Without it a drafter can
        // build a selection by clicking but not by boxing, which is the
        // inconsistency that makes a tool feel broken rather than limited.
        setSelection(band.shift || e?.shiftKey
          ? selection.concat(caught.filter(c =>
            !selection.some(entry => entry.item === c.item)))
          : caught);
        if (allHeld) sayAllLevelsCaught(caught.length);
      } else {
        // A press that never armed is a click, and a click still selects --
        // the old page runs _handleSelectClick for "a clean click (no drag) in
        // select mode" whichever window mode is armed.
        const rect = canvas.getBoundingClientRect();
        const hit = hitAt(toWorld(e.clientX - rect.left, e.clientY - rect.top));
        setSelection(hit ? [hit] : []);
      }
      paint();
      return;
    }
    if (moveDrag) {
      const md = moveDrag;
      if (md.kind === 'gablewall') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        gableWallDragEnd(md);
        paint();
        return;
      }
      if (md.kind === 'roofend') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        roofEndDragEnd(md);
        paint();
        return;
      }
      // A RAILING'S END or THE RUN SLID ALONE (model/25).
      if (md.kind === 'railend' || md.kind === 'railslide') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (md.kind === 'railend') window.ModelRailings.endDragEnd(md);
        else window.ModelRailings.slideEnd(md);
        paint();
        return;
      }
      // A CEILING TAG'S WORDS moved, or only pressed (the pick stands).
      if (md.kind === 'ceilingtag') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (md.moved) {
          const F = window.DraftDrawingFormat;
          if (F?.ceilingOf) md.shape.ceiling = F.ceilingOf(md.shape.ceiling) || md.shape.ceiling;
          undoStack.push({ kind: 'props', edits: [{ item: md.shape, before: md.before }] });
          markDirty();
          sayOnStrip('Ceiling text moved \u2014 TEXT BACK on OBJ / PROP puts it in the middle again. UNDO puts it back.');
          showSelectionProps();
        } else md.shape.ceiling = md.ceiling;
        paint();
        return;
      }
      // A RAILING'S POST (model/25): dragged along it, or only pressed.
      if (md.kind === 'railpost') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (md.active) window.ModelRailings.postDragEnd(md);
        paint();
        return;
      }
      // A DECK STAIR slid along its deck (model/26), or only pressed.
      if (md.kind === 'deckstair') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (md.active) window.ModelDeckStairs.dragEnd(md);
        paint();
        return;
      }
      // AN ELECTRIC ITEM moved (model/33), or only pressed.
      if (md.kind === 'electric') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (md.active) window.ModelElectricHand.dragEnd(md);
        paint();
        return;
      }
      // A LINE PIECE BENT BY ITS MIDDLE (model/19), or only pressed.
      if (md.kind === 'linebend') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (md.active) lineBendEnd(md);
        paint();
        return;
      }
      // AN ELECTRIC WIRE pulled into a new curve (model/33), or only pressed.
      if (md.kind === 'electricwire') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (md.active) window.ModelElectricHand.wireDragEnd(md);
        paint();
        return;
      }
      // An ELEVATOR moved (model/37), or only pressed.
      if (md.kind === 'elevator') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (md.active) window.ModelElevators.dragEnd(md);
        paint();
        return;
      }
      // A ROOF VENT moved (model/34), or only pressed.
      if (md.kind === 'roofvent') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (md.active) window.ModelRoofVents.dragEnd(md);
        paint();
        return;
      }
      // A SIGN slid along its wall (model/36), or only pressed.
      if (md.kind === 'sign') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (md.active) window.ModelSigns.dragEnd(md);
        paint();
        return;
      }
      // A WINDOW WELL slid along its wall (model/28), or only pressed.
      if (md.kind === 'windowwell') {
        moveDrag = null;
        if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        if (md.active) window.ModelWindowWells.dragEnd(md);
        paint();
        return;
      }
      // A grab that never armed moved nothing, so there is nothing to undo —
      // and a snapshot pushed for it would make one Ctrl+Z do nothing visible.
      if (md.active) {
        // Both halves of a locked move go into ONE history entry: the drafter
        // made one gesture, so one Ctrl+Z undoes all of it. See lockBefore.
        if (md.kind === 'groundpt') {
          window.ModelGround.pointDragEnd(md);
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          paint();
          return;
        }
        if (md.kind === 'beamend') {
          // ONE UNDO puts the end back; a typed length after it puts it
          // exactly that far from where it was (dragByTyped), as a node's.
          const a = md.before[0];
          const ddx = md.pt.x - a.x, ddz = md.pt.z - a.z;
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          if (Math.hypot(ddx, ddz) > 1e-6) {
            // A ROW SHORTENED BY HAND IS THE DRAFTER'S: AUTO BEAM leaves it.
            md.run.forEach(b => { b.auto = false; });
            const step = { kind: 'move', before: md.before };
            undoStack.push(step);
            markDirty();
            moveTyped = { drag: true, before: md.before, dx: ddx, dz: ddz, step };
            stripRefresh();
            const span = Math.abs(md.g.hi - md.g.lo) + ((md.pt.x - a.x) * md.g.u.x + (md.pt.z - a.z) * md.g.u.z) * (md.side === 'hi' ? 1 : -1);
            sayOnStrip(`Beam end moved ${feetLabel(Math.hypot(ddx, ddz))} -- row ${feetLabel(span)} long. Type a length for an exact distance; UNDO puts it back.`);
            finishTypedMidDrag();
          }
          paint();
          return;
        }
        if (md.kind === 'dimtext') {
          // ONE GESTURE, ONE UNDO: the figure goes back where it stood.
          undoStack.push({ kind: 'props', edits: [{ item: md.dim, before: md.before }] });
          markDirty();
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          sayOnStrip('Dimension text moved. TEXT BACK in OBJ / PROP puts it on its line again; UNDO puts it back.');
          showSelectionProps();
          if (typeof renderObjProp === 'function') renderObjProp();
          paint();
          return;
        }
        if (md.kind === 'dimrow') {
          // ONE GESTURE, ONE UNDO for the whole row. And the move is written
          // on each record (`moved`: where the row was first put, and how far
          // it has come) so AUTO DIMS, run again, puts the row back where the
          // drafter left it (Movie, 6 Oct: "Keep my moves").
          if (md.by) {
            // ON THE AXIS THE ROW STANDS ACROSS: a row along x is placed by
            // its z, and the other way about. `from` is where it was first
            // put -- kept through later moves -- and `by` how far it now is.
            const n = md.normal;
            const axis = Math.abs(n.z) >= Math.abs(n.x) ? 'z' : 'x';
            const clean = v => Math.round(v * 1e6) / 1e6;
            md.row.forEach(({ item, start }) => {
              const from = Number.isFinite(item.moved?.from) && item.moved?.axis === axis
                ? item.moved.from : start[axis];
              item.moved = { axis, from: clean(from), by: clean(item.start[axis] - from) };
            });
            undoStack.push({ kind: 'props', edits: md.row.map(({ item, before }) => ({ item, before })) });
            markDirty();
            if (md.caughtBg) sayOnStrip('Dimension row lined up with the background floor\'s row. UNDO puts it back.');
          }
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          paint();
          return;
        }
        if (md.kind === 'items') {
          if (md.moved) {
            undoStack.push({ kind: 'props', edits: md.items.map(({ item, before }) => ({ item, before })) });
            markDirty();
          }
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          paint();
          return;
        }
        if (md.kind === 'notesize') {
          if (md.moved) {
            undoStack.push({ kind: 'props', edits: [{ item: md.note, before: md.before }] });
            markDirty();
            sayOnStrip('Note box sized \u2014 the words wrap to its width. FIT TO WORDS on the NOTE panel undoes the size.');
            // The NOTE panel gains its FIT TO WORDS chip.
            showSelectionProps();
            renderObjProp();
          }
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          paint();
          return;
        }
        if (md.kind === 'note') {
          const n = md.note;
          if (n.anchor.x !== md.anchor.x || n.anchor.z !== md.anchor.z
            || n.text.x !== md.text.x || n.text.z !== md.text.z) {
            undoStack.push({ kind: 'props', edits: [{ item: n, before: md.before }] });
            markDirty();
          }
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          paint();
          return;
        }
        if (md.kind === 'holebody') {
          const hole = md.hole;
          if (md.moved) {
            // A stair's well moved on its own is the drafter's now, as a
            // MOVE of it is (model/11 holdMovedWells), so a change to the
            // stair does not cut it back where it was.
            if (stairWellHole(hole)) hole.handShaped = true;
            undoStack.push({ kind: 'props', edits: [{ item: hole, before: md.before }] });
            markDirty();
            const d = { x: hole.points[0].x - md.before.points[0].x, z: hole.points[0].z - md.before.points[0].z };
            sayOnStrip(`The opening moved ${feetLabel(Math.hypot(d.x, d.z))}. UNDO puts it back.${tallWallNote(hole)}`);
          } else {
            hole.points = md.before.points;
          }
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          showSelectionProps();
          paint();
          return;
        }
        if (md.kind === 'roomcorner') {
          const tag = md.tag;
          // A LENGTH TYPED WITH THE BUTTON STILL DOWN (jb, 21 Dec 2026: "when
          // i pick a corner of the floor hole, i'd like to move the point over
          // 1/4" but when i press R ... it doesn't go that distance it just
          // drops when the mouse is located"): the corner goes the typed
          // distance from where it started, the way the hand pointed, and
          // not where the hand let go.
          const typedNow = typedMidDrag && String(lengthBox.value).trim() !== '' ? loopCornerTyped(md, lengthBox.value) : null;
          if (typedMidDrag) { typedMidDrag = false; lengthBox.value = ''; lengthBox.blur(); }
          const typedSaid = typedNow?.said || '';
          if (md.moved) {
            // A CORNER DROPPED ON ITS NEIGHBOUR IS LET GO: three must stay.
            const pts = md.points.slice();
            const i = md.index;
            const same = (a, b) => a === b || (Math.abs(a.x - b.x) < 0.05 && Math.abs(a.z - b.z) < 0.05);
            const next = pts[(i + 1) % pts.length], prev = pts[(i - 1 + pts.length) % pts.length];
            const merged = pts.length > 3 && (same(pts[i], next) || same(pts[i], prev));
            if (merged) pts.splice(i, 1);
            const crossed = window.DraftGeometry2D.selfIntersects(pts);
            const split = crossed && md.loopKind !== 'hole' && md.loopKind !== 'ground' ? splitCrossedLoopItem(tag, md.loopKind, pts, md.before) : null;
            if (split) {
              markDirty();
              setSelection(split.map(item => ({ type: md.loopKind, item })));
              sayOnStrip(`Corner dragged across the ${md.loopKind === 'floor' ? 'floor' : 'shape'}, so it is now ${split.length} ${md.loopKind === 'floor' ? 'floors' : 'shapes'}`
                + ` (${split.map(piece => roomTagEnv().areaLabel(window.DraftDrawingFormat.loopAreaSqFt(piece.points))).join(' and ')}). UNDO joins them back.`);
            } else if (crossed) {
              tag.points = md.before.points;
              sayOnStrip('That corner would make the shape cross itself, so it goes back.');
            } else {
              tag.points = pts;
              if (md.loopKind === 'hole' && stairWellHole(tag)) tag.handShaped = true;
              const linked = md.loopKind === 'roomtag' && pts.includes(md.points[i]) && wallsOnCorner(md.points[i]).length > 0;
              const byFace = linked && !!md.points[i].link;
              const step = { kind: 'props', edits: [{ item: tag, before: md.before }] };
              undoStack.push(step);
              markDirty();
              // A LENGTH TYPED AFTER THE RELEASE makes it exact too (R, then
              // the length, then ENTER): from where the corner started, the
              // way the drag went (model/14 moveByTyped -> loopCornerByTyped).
              const from = md.from || md.before.points[md.index] || null;
              const aim = typedNow?.aim || md.aim;
              const way = from && aim ? { x: aim.x - from.x, z: aim.z - from.z } : null;
              moveTyped = !merged && !typedNow && from && way && Math.hypot(way.x, way.z) > 1e-6 && i < pts.length
                ? { drag: true, loopCorner: { tag, index: i, from: { x: from.x, z: from.z }, way, loopKind: md.loopKind }, before: md.before, step }
                : null;
              if (moveTyped) stripRefresh();
              if (typedSaid) sayOnStrip(`${typedSaid}${md.loopKind === 'hole' ? tallWallNote(tag) : ''} UNDO puts it back.`);
              else sayOnStrip(merged && !linked
                ? `Corner merged into the one beside it \u2014 ${pts.length} corners left. UNDO puts it back.${md.loopKind === 'hole' ? tallWallNote(tag) : ''}`
                : linked
                ? `Corner linked to the wall\u2019s ${byFace ? 'corner' : 'node'} \u2014 the floor follows the wall now. UNDO frees it.`
                : `${md.loopKind === 'roomtag' ? (tag.name || 'ROOM') : md.loopKind === 'floor' ? 'The floor' : md.loopKind === 'hole' ? 'The opening' : md.loopKind === 'ground' ? 'The ground' : 'The shape'} is ${roomTagEnv().areaLabel(window.DraftDrawingFormat.loopAreaSqFt(pts))}.${md.loopKind === 'hole' ? tallWallNote(tag) : ''}`);
            }
          } else {
            tag.points = md.before.points;
          }
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          showSelectionProps();
          paint();
          return;
        }
        if (md.kind === 'roomedge') {
          const tag = md.tag;
          if (md.moved) {
            const pts = md.loopKind === 'roomtag' ? roomEdgeRelink(md, tidyLoop(md.points)) : tidyLoop(md.points);
            const crossed = window.DraftGeometry2D.selfIntersects(pts);
            // PULLED ACROSS ITSELF, IT IS TWO (jb, 14 Nov 2026, ArchiCAD's
            // way): the lobes become their own shapes or floors, both picked.
            const split = crossed && md.loopKind !== 'ground' && !md.carry ? splitCrossedLoopItem(tag, md.loopKind, pts, md.before) : null;
            if (split) {
              markDirty();
              setSelection(split.map(item => ({ type: md.loopKind, item })));
              sayOnStrip(`Edge ${md.dist > 0 ? 'pushed' : 'pulled'} across the ${md.loopKind === 'floor' ? 'floor' : 'shape'}, so it is now ${split.length} ${md.loopKind === 'floor' ? 'floors' : 'shapes'}`
                + ` (${split.map(piece => roomTagEnv().areaLabel(window.DraftDrawingFormat.loopAreaSqFt(piece.points))).join(' and ')}). UNDO joins them back.`);
            } else if (crossed) {
              tag.points = md.before.points;
              if (md.carry) window.ModelRailings.carryBack(md.carry);
              sayOnStrip('That push would make the shape cross itself, so it goes back.');
            } else {
              tag.points = pts;
              if (md.loopKind === 'hole' && stairWellHole(tag)) tag.handShaped = true;
              undoStack.push({ kind: 'props', edits: [{ item: tag, before: md.before }, ...(md.carry ? window.ModelRailings.carryEdits(md.carry) : [])] });
              markDirty();
              const jogged = pts.length > md.before.points.length;
              sayOnStrip(`${md.byRail ? 'Deck edge' : 'Edge'} ${md.dist > 0 ? 'pushed' : 'pulled'} ${feetLabel(Math.abs(md.dist))}${jogged ? ', a jog made at the break' : ''}${md.carry ? window.ModelRailings.carrySays(md.carry) : ''} — `
                + `${md.loopKind === 'roomtag' ? (tag.name || 'the room') : md.loopKind === 'floor' ? 'the floor' : md.loopKind === 'ground' ? 'the ground' : md.loopKind === 'hole' ? 'the opening' : 'the shape'} is ${roomTagEnv().areaLabel(window.DraftDrawingFormat.loopAreaSqFt(pts))}. UNDO puts it back.${md.loopKind === 'hole' ? tallWallNote(tag) : ''}`);
            }
          } else {
            tag.points = md.before.points;
            // A PRESS ON THE EDGE THAT NEVER TRAVELLED IS THE CLICK AGAIN
            // (jb, 11 Nov 2026: "if one shape is overtop i wasn't able to
            // press twice to select the 2nd (below) item"): the edge press
            // armed this drag ahead of the pick, and its release stepped to
            // nothing -- so a shape whose edge the hand was on could never
            // give way to the one under it. The same step the other in-hand
            // presses take (pickUnder), Shift and ASSEMBLY keeping the top one.
            if (e && !e.shiftKey && activeTool !== 'assembly') {
              const rect = canvas.getBoundingClientRect();
              const under = pickUnder(e.clientX - rect.left, e.clientY - rect.top);
              if (under.hit && (under.again || !selection.some(entry => entry.item === under.hit.item))) {
                wallPicked = under.hit.type === 'wall' ? under.hit.item : null;
                setSelection(withGroup(under.hit));
                sayPickUnder(under);
              }
            }
          }
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          showSelectionProps();
          paint();
          return;
        }
        if (md.kind === 'roomtag') {
          // The 'props' step puts the record back IN PLACE, the point with it.
          if (md.tag.at.x !== md.from.x || md.tag.at.z !== md.from.z) {
            undoStack.push({ kind: 'props', edits: [{ item: md.tag, before: md.before }] });
            markDirty();
          }
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          paint();
          return;
        }
        if (md.kind === 'stair') {
          if (md.moved) {
            // ONE GESTURE, ONE UNDO, the well in the same step: the drafter
            // made one drag, so one Ctrl+Z puts the flight and its hole back
            // together. A 'props' step restores records in place, which is
            // what a stair needs -- it has no vertices of its own for a
            // 'move' step to walk.
            const edits = [{ item: md.stair, before: md.before }];
            if (md.well) edits.push({ item: md.well, before: md.wellBefore });
            edits.push(...md.framingBefore);
            // LOCKED to the faces its sides now lie on, or to none.
            const lock = stairLockNow(md.stair);
            if (lock) md.stair.lock = lock; else delete md.stair.lock;
            // TOUCHED BY HAND, SO NO LONGER THE SUGGESTER'S. The format says
            // `auto` tags "a placement the auto-stair rule suggested (cleared
            // the moment the drafter touches it)" -- and a drag is the plainest
            // touch there is. In the undo step, so Ctrl+Z gives it back.
            md.stair.auto = false;
            // AND FRAMED AGAIN WHERE IT LANDED (reframeStair): the framing
            // rode along for the drag so the drafter sees it go with him, and
            // is laid fresh on the drop -- a stair slid into a room of its own
            // can need a side beam it did not, or no longer need one it had.
            // ITS STACK IN THE SAME STEP, each mate locked, touched and
            // framed again where it landed as the grabbed one is.
            const mates = md.mates || [];
            mates.forEach(m => {
              edits.push({ item: m.stair, before: m.before });
              if (m.well) edits.push({ item: m.well, before: m.wellBefore });
              edits.push(...m.framingBefore);
              const mLock = stairLockNow(m.stair);
              if (mLock) m.stair.lock = mLock; else delete m.stair.lock;
              m.stair.auto = false;
            });
            const reframed = [reframeStair(md.stair), ...mates.map(m => reframeStair(m.stair))];
            const slid = { kind: 'props', edits };
            const reSteps = reframed.flatMap(r => r.steps);
            undoStack.push(reSteps.length ? { kind: 'batch', steps: [slid, ...reSteps] } : slid);
            markDirty();
            // WHAT MOVED AND WHAT DID NOT, in one sentence. The two things a
            // drafter cannot see from the plan are a well left behind because
            // it is shared, and a well that has travelled off the floor it was
            // cut from -- so both are said rather than left to be discovered.
            const said = [md.well ? 'STAIR and its well moved' : 'STAIR moved'];
            if (md.shared) said.push('the shared well stayed put — two flights climb through it');
            if (md.well && wellOffItsFloor(md.well)) said.push('the well now runs off its floor');
            if (mates.length) said.push(stairStackSaid(mates.map(m => m.stair)));
            sayOnStrip(`${said.join(' · ')}.${stairFramingSaid(reframed)}`);
          }
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          paint();
          return;
        }
        if (md.kind === 'fixtures') {
          const typed = typedMidDrag ? lengthBox.value : null;
          const pushed = fixtureSetRelease(md);
          // A TYPED LENGTH MAY FINISH IT, as it does a SELECT drag of a wall.
          moveTyped = md.moved ? { drag: true, fixtures: md, pushed, step: undoStack[undoStack.length - 1] } : null;
          if (typed != null) { lengthBox.disabled = false; lengthBox.value = typed; }
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          setSelection([...selection]);
          finishTypedMidDrag();
          paint();
          return;
        }
        if (md.kind === 'islandsink') {
          islandSinkRelease(md);
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          // OBJ / PROP shows where it now sits: SINK AT and the typed box.
          showSelectionProps();
          paint();
          return;
        }
        if (md.kind === 'fixture') {
          fixtureMoveRelease(md);
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          paint();
          return;
        }
        if (md.kind === 'opening') {
          // ONE GESTURE, ONE UNDO, and the step carries the one number that
          // changed. A 'move' step restores VERTICES and an opening has none
          // of its own; pushing one here would hand undo a `before` list it
          // would walk as vertex snapshots and throw on.
          //
          // AND IT IS PUSHED ONLY IF THE OPENING ACTUALLY MOVED. A drag armed
          // past 4px whose clamp refused every event -- a window already hard
          // against its bearing, pulled further -- changed nothing, and an
          // undo step for it would cost the drafter a Ctrl+Z that appears to
          // do nothing.
          if (md.opening.offset !== md.was || md.opening.wallId !== md.prior.wasWallId) {
            // AND THE STRINGS THAT MEASURE IT: auto-dims strings the openings'
            // own centres, so a window slid along its wall leaves its jamb
            // dimensions reading where it used to be. One gesture, one undo,
            // so the re-laid strings ride this step rather than a second one.
            // AND ITS WALL, when it crossed a joint onto the next piece.
            undoStack.push(liveRedimFold({ kind: 'move-opening', opening: md.opening, was: md.was, ...md.prior }, md.live));
            markDirty();
          }
          moveDrag = null;
          if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          paint();
          return;
        }
        // A JOG PUSHED BACK FLUSH GOES NOW, before the step is cut, so the
        // step's `before` names the node again and not a retired corner.
        const jogs = settleJogs(md);
        const tidy = tidyZeroPieces(md);
        const moveStep = { kind: 'move',
          before: [...md.before, ...(md.lockBefore || []), ...(md.follow || []), ...(md.faceBefore || [])],
          // THE JOG RIDES THE MOVE'S STEP: one UNDO takes both.
          ...(jogs ? { jog: jogs } : {}), ...(tidy ? { tidy } : {}),
          // A WALL LET GO WITH SHIFT takes its old corners back on UNDO.
          ...(md.loose ? { loose: { wall: md.body, shared: md.loose.shared.map(b => b.vtx), fresh: md.loose.fresh.map(f => f.vtx) } } : {}) };
        // AN END DRAGGED SETTLES ITS WALLS' OPENINGS (settleOpeningsPut): the
        // steps ride the move's as one batch, so one UNDO puts it all back.
        const settledOpenings = md.kind === 'corner' ? settleOpeningsPut(md) : [];
        // AN ASSEMBLY'S CARRIED FIXTURES land, in the same step.
        const carried = md.kind === 'group' ? fixtureCarryFinish(md.carry) : null;
        if (carried) settledOpenings.push(carried.step);
        // A STAIR'S WELL MOVED ON ITS OWN keeps where it was put (model/11).
        const heldWells = holdMovedWells(md.before);
        if (heldWells) settledOpenings.push(heldWells);
        undoStack.push(settledOpenings.length ? { kind: 'batch', steps: [moveStep, ...settledOpenings] } : moveStep);
        markDirty();
        // §5: the bone moved, so what the storey above covers has changed and
        // the roofs under it are stale. Recomputed on the RELEASE, not on
        // every pointermove -- a roof record per mouse event would be hundreds
        // across one drag.
        // THE LOCKED SIBLINGS MOVE NOW, once, by the whole distance the
        // assembly travelled -- measured from the snapshot taken when the drag
        // armed, which is the same total MODEL.dc.html reads off its anchor.
        //
        // On the RELEASE for the same reason §4's propagation and §5's roofs
        // are: a drag is hundreds of pointermove events and each one would
        // otherwise re-walk every point of every sibling assembly.
        if (md.kind === 'group' && md.group && md.before.length) {
          const a = md.before[0];
          applyLevelLockDelta(md.group, a.vtx.x - a.x, a.vtx.z - a.z);
        }
        // §4: A MASTER POINT MOVED, so every level that follows it moves now.
        // On the RELEASE rather than each pointermove, for §5's reason: the
        // riders are hundreds of records and a drag is hundreds of events.
        //
        // Guarded by "was this actually a master's point", not by "are we on
        // the boneyard": the two are the same today and would part the day
        // anything else can edit a master, and the wrong one of them would go
        // on looking correct.
        if (md.kind === 'corner') {
          const owner = (drawing?.boneyardOutlines || [])
            .find(m => (m.points || []).includes(md.before[0].vtx));
          if (owner) propagateMasterOutline(owner);
        }
        // ── AND THE STRINGS THAT MEASURE IT ────────────────────────────────
        //
        // LAST, after the lock's siblings have travelled, the bone has
        // followed and a master's riders have been propagated -- every one of
        // those moves geometry a string may be measuring, and a re-lay before
        // them would measure the drawing half way through the gesture.
        //
        // THE STEP IS FILLED IN AFTER IT WAS PUSHED, which is the one odd line
        // here and is deliberate: the push has to stay where it is so the
        // move is undone in the right order against anything the propagation
        // pushed, and nothing reads a step until an undo pops it.
        //
        // §6: AND IF THE WALL LEFT ITS FOOTPRINT, THE RE-LAY WAITS FOR THE
        // ANSWER. The card decides whether the footprint moved with the wall,
        // moved the whole building, or stayed -- three different buildings to
        // measure -- so stringing before it is answered would string a
        // drawing that does not exist yet. settleFootprint folds this same
        // step when it lands.
        const offered = !md.jog && !tidy && offerFootprintChoice(md, moveStep);
        if (!offered) foldRedim(moveStep);
        // A TYPED LENGTH MAY FINISH IT, as it does a MOVE (moveTyped): a line
        // or wall dragged by its body, an assembly, or an end NODE (Movie,
        // 20 Oct: "when i grab an enpoint NODE, i'd like to move it over 1/16"
        // by typing into the length box"). Not a drag that let go with SHIFT,
        // carried locked siblings, moved a boneyard master's corner (its
        // riders were propagated on the release), or is waiting on the
        // footprint card: each of those did more than move points.
        const a = md.before?.[0];
        const ddx = a ? a.vtx.x - a.x : 0, ddz = a ? a.vtx.z - a.z : 0;
        const master = md.kind === 'corner'
          && (drawing?.boneyardOutlines || []).some(m => (m.points || []).includes(a?.vtx));
        // AN ASSEMBLY TOO: lockBefore is an array on every rigid-group drag,
        // empty when no level lock carries siblings, and `!md.lockBefore`
        // refused the typed length to every one of them -- which is why L
        // mid-drag under SELECT moved nothing until 20 Oct.
        // NOR ONE THAT CARRIED FIXTURES, which landed where it let go.
        // THE STEP IT WATCHES IS THE ONE ON THE STACK: an end whose wall's
        // doors and windows stayed put, or a wall over a stair's well, went
        // on as a batch, and naming the move inside it read as "something
        // else was done since" -- the typed 2' was dropped and the node stood
        // where the cursor let go (jb, 24 Dec 2026). A jog in a batch has no
        // typed answer yet.
        const top = undoStack[undoStack.length - 1];
        moveTyped = !offered && !md.loose && !(md.lockBefore && md.lockBefore.length) && !master
          && !carried && !(jogs && top !== moveStep)
          && (md.kind === 'wall' || md.kind === 'group' || md.kind === 'corner') && Math.hypot(ddx, ddz) > 1e-6
          ? { drag: true, before: md.before, dx: ddx, dz: ddz, step: top, ends: md.kind === 'corner' ? md : null } : null;
        if (moveTyped) stripRefresh();
        finishTypedMidDrag();
      } else if (e && e.shiftKey && activeTool !== 'assembly') {
        // A SHIFT-PRESS ON WHAT IS ALREADY IN HAND, let go where it was, IS
        // THE SHIFT-CLICK, and it TAKES THAT PIECE OUT (jb, 10 Nov 2026:
        // box-select the lines, then "hold SHIFT while clicking on items that
        // will be un grouped from the package"). Several lines in hand arm a
        // move-together drag on the press, a wall arms its body drag, and
        // until now the release of one that never travelled did nothing --
        // so the removal the help line promises was the one shift-click that
        // failed, and only on a selection worth trimming.
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
        const shiftHit = hitAt(toWorld(sx, sy));
        // SHIFT ON THE WHOLE DIMENSION LINE IN HAND TAKES ONE LEG (jb, 21
        // Dec 2026): dimRowPick; anything else is the shift toggle.
        const leg = (md.kind === 'dimrow' || md.kind === 'dimtext') ? dimRowPick(shiftHit, sx, sy, true) : null;
        if (leg) {
          setSelection(leg.pick);
          sayOnStrip(leg.says);
          showSelectionProps();
        } else shiftToggle(shiftHit);
        paint();
      } else if (e && !e.shiftKey && activeTool !== 'assembly') {
        // A PRESS ON WHAT IS ALREADY IN HAND, let go where it was, IS THE
        // CLICK AGAIN: it takes the next thing under it (pickUnder).
        const rect = canvas.getBoundingClientRect();
        // A DIMENSION CLICKED IN HAND (jb, 21 Dec 2026: a click takes the
        // whole chain, SHIFT one leg). dimRowPick says what this click does
        // to a dimension in hand; null leaves it to the click again below.
        if (md.kind === 'dimrow' || md.kind === 'dimtext') {
          const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
          const next = dimRowPick(hitAt(toWorld(sx, sy)), sx, sy);
          if (next) {
            moveDrag = null;
            if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
            setSelection(next.pick);
            sayOnStrip(next.says);
            showSelectionProps();
            paint();
            return;
          }
        }
        // A HANDLE TAPPED FIRST KEEPS ITS WALL, as it always did: only a press
        // again on the same spot steps off a corner handle.
        const under = pickUnder(e.clientX - rect.left, e.clientY - rect.top);
        const handle = md.kind === 'corner' || md.kind === 'roomcorner';
        // A CLICK AGAIN ALWAYS STEPS, even onto a piece the hand already
        // holds (the next line of the same assembly): the selection is the
        // same, the strip says which piece the cycle is on, and the one
        // after it is reachable.
        if ((under.again || !handle) && under.hit
          && (under.again || !selection.some(entry => entry.item === under.hit.item))) {
          wallPicked = under.hit.type === 'wall' ? under.hit.item : null;
          // A DIMENSION OF ANOTHER LINE stepped onto takes its chain.
          const chain = !selection.some(entry => entry.item === under.hit.item) ? dimChainPick(under.hit) : null;
          setSelection(chain || withGroup(under.hit));
          if (chain && under.of < 2) sayOnStrip(dimChainSays(chain.length)); else sayPickUnder(under);
          paint();
        }
      }
      moveDrag = null;
      if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      return;
    }
    if (!dragging) return;
    // THE RIGHT BUTTON PANS; one that did not travel is the right CLICK, which
    // puts the gesture in hand down, as it did before the pan moved here.
    if (dragging.pan) {
      // ON THE LINE TOOL THE RIGHT CLICK IS A MENU (jb, 11 Nov): STRAIGHT,
      // ARC, 3-POINT ARC, CIRCLE, and CLOSE / FINISH / CANCEL for the run
      // in hand (19-line-arcs.js). Everywhere else it is still ENTER.
      const menuUp = dragging.moved <= 4 && typeof lineRunMenu === 'function' && !!e && lineRunMenu(e.clientX, e.clientY);
      if (dragging.moved <= 4 && !menuUp) {
        // THE RIGHT CLICK IS ENTER (jb, 9 Nov, "how AUTOCAD did it"): it
        // FINISHES what is in hand -- the run, the loop, the string, the
        // step -- and at an empty prompt repeats the last tool. It used to
        // cancel (Movie, 27 Sep); Esc alone does that now. See the ENTER
        // rule in 14-promotion-tools.js.
        if (finishOrRepeat()) { stripRefresh(); paint(); }
      }
      dragging = null;
      canvas.classList.remove('dragging');
      if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      return;
    }
    // THE BOX: left to right takes what it encloses, right to left what it
    // crosses too; Shift adds to the selection, as a Shift-click does.
    if (dragging.box && dragging.box.active) {
      const box = dragging.box;
      itemBox = null;
      dragging = null;
      if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      const allHeld = allLevelsHeld(e);
      boxAllHeld = false;
      const caught = [];
      boxCatch(box.from, box.to, { crossing: boxIsCrossing(box), all: allHeld })
        .forEach(entry => withGroup(entry).forEach(w => {
          if (!caught.some(c => c.item === w.item)) caught.push(w);
        }));
      // A BOX OVER A ROOF'S NODES, AND NOTHING WHOLE, PICKS THOSE NODES
      // (Movie, 18 Oct: "if the user makes a right sweeping rectangle select
      // over roof nodes it will select the nodes and allow the user to either
      // delete all, move all, or reselect one node in the square").
      const nodes = !caught.length && !allHeld ? roofNodesInBox(box.from, box.to) : null;
      if (nodes) {
        pickRoofNodes(nodes.roof, nodes.list);
        paint();
        return;
      }
      setSelection(e && (e.shiftKey || activeTool === 'assembly')
        ? selection.concat(caught.filter(c => !selection.some(entry => entry.item === c.item)))
        : caught);
      if (allHeld) sayAllLevelsCaught(caught.length);
      paint();
      return;
    }
    itemBox = null;
    // A CLICK SELECTS, A DRAG PANS, and the difference is 4px of travel. Every
    // pointerdown starts a pan here -- it has since tier 1 -- so selection
    // cannot take pointerdown without taking panning with it. Deciding on
    // RELEASE, by how far the pointer actually went, leaves the pan untouched:
    // a drafter who moved the sheet gets no selection, and one who tapped a
    // wall gets no pan they can see.
    if (dragging.moved <= 4 && e) {
      const rect = canvas.getBoundingClientRect();
      // A PLAIN CLICK AGAIN ON THE SAME SPOT TAKES THE NEXT THING UNDER IT
      // (pickUnder); a shift-click or an ASSEMBLY click keeps the top one.
      const plainClick = !e.shiftKey && activeTool !== 'assembly';
      const under = plainClick ? pickUnder(e.clientX - rect.left, e.clientY - rect.top, activeTool === RESTING_TOOL) : null;
      const hit = plainClick ? under.hit : hitAt(toWorld(e.clientX - rect.left, e.clientY - rect.top));
      // SHIFT ADDS OR REMOVES, which is what the mode help line promises and
      // the only way to build a selection of more than one by clicking. A
      // shift-click on something already selected takes it OUT -- the old
      // page's own toggle, and the reason the help says "adds or removes"
      // rather than "adds".
      // ASSEMBLING, EVERY CLICK IS A SHIFT-CLICK: the set is being built,
      // and a click that threw it away would make the drafter start over.
      const shiftNode = e.shiftKey && moveState?.node
        ? roofNodeNear(toWorld(e.clientX - rect.left, e.clientY - rect.top)) : null;
      if (shiftNode && shiftNode.roof === moveState.node.roof) {
        const list = moveState.node.list.includes(shiftNode.i)
          ? moveState.node.list.filter(i => i !== shiftNode.i) : [...moveState.node.list, shiftNode.i];
        if (list.length) pickRoofNodes(shiftNode.roof, list); else moveState.node = null;
        syncBreakVerb();
      } else if (e.shiftKey || activeTool === 'assembly') {
        shiftToggle(hit);
      } else {
        // An empty click clears, which is the other half of select: without it
        // the drafter has no way to put a selection down.
        //
        // A CLICK ON A ROOF'S EDGE PICKS THE EDGE as well as the roof, and a
        // roof already in hand answers a click just OUTSIDE its eave too --
        // the edge is a line, and half of the grab around it is off the roof.
        const world = toWorld(e.clientX - rect.left, e.clientY - rect.top);
        // A CLICK CLOSE TO A ROOF NODE PICKS THAT NODE (Movie, 18 Oct: "or
        // even just click close to a ROOF node"), ahead of the roof and of
        // whatever is under it.
        const nodeHit = roofNodeNear(world);
        if (nodeHit) {
          pickRoofNodes(nodeHit.roof, [nodeHit.i]);
          paint();
          dragging = null;
          canvas.classList.remove('dragging');
          if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          return;
        }
        if (moveState?.node) moveState.node = null;
        const held = selection.length === 1 && selection[0].type === 'roof' ? selection[0].item : null;
        const roofHit = hit?.type === 'roof' ? hit.item
          : (!hit && held && (roofEdgeNear(held, world) != null || roofWallNear(held, world) != null) ? held : null);
        roofEdgeIdx = roofHit ? roofEdgeNear(roofHit, world) : null;
        // A GABLE WALL SET BACK FROM ITS EDGE is picked by its own line (jb,
        // 29 Nov 2026: the "line drawn" gable made a real gable wall).
        const roofWallIdx = roofHit && roofEdgeIdx == null ? roofWallNear(roofHit, world) : null;
        roofWallPicked = roofWallIdx != null;
        if (roofWallPicked) roofEdgeIdx = roofWallIdx;
        roofEdgeClick = roofEdgeIdx != null ? world : null;
        // The wall a click landed on, for WALL OFF: a click on a WC wall now
        // picks the whole WC, and the verb still needs to know which wall.
        wallPicked = hit?.type === 'wall' ? hit.item : null;
        // THE TILE A WC LAID ITSELF is taken up as flooring (model/11).
        if (hit?.type === 'wctile') lastPick.item = takeUpTile(hit.item);
        else {
        // A CLICK ON A DIMENSION TAKES ITS WHOLE CHAIN (jb, 21 Dec 2026);
        // SHIFT-click takes one leg (the shiftToggle above).
        const chain = roofHit && !hit ? null : dimChainPick(hit);
        setSelection(roofHit && !hit ? [{ type: 'roof', item: roofHit }] : (chain || withGroup(hit)));
        if (chain && under && under.of < 2) sayOnStrip(dimChainSays(chain.length));
        else if (under) sayPickUnder(under);
        }
      }
      paint();
    }
    dragging = null;
    canvas.classList.remove('dragging');
    if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  };
  // THE LIFT PLACES THE LINE. Movie, 13 Sep: "when the pointer lifts place the
  // line". Registered before endDrag and separate from it: a wall press
  // returns out of pointerdown before any pan or band drag is armed, so this
  // has no state to share with that one and nothing to unwind.
  //
  // IT CALLS drawPress -- THE SAME COMMIT BOTH GESTURES USE. §1 is explicit
  // that press-drag-lift and PC click-click "are the same wall by the time it
  // reaches commitWall; that is acceptance #2, and it is the reason the commit
  // must not live in either handler."
  canvas.addEventListener('pointerup', e => {
    const press = wallPress;
    wallPress = null;
    if (!press || !drawStart || !drawsRun()) return;
    // A LIFT THAT DID NOT TRAVEL, ON A PRESS THAT OPENED THE RUN, IS A TAP --
    // the first half of a gesture, whichever pointer is doing it. Committing
    // here would turn every PC click into a zero-length wall attempt, and
    // would stop a finger from tapping once to set a start.
    //
    // A press that did NOT open the run is a closing press, and on touch it
    // closes on the lift however far it travelled: that is both
    // press-again-and-drag and a plain two-tap, and neither has any other
    // handler left to commit it. On a mouse the down already committed, so
    // there is nothing here to do.
    // A MOUSE NEVER PLACES A WALL ON THE LIFT (Movie, 17 Oct: "there is a
    // click drag drop function for drawing a wall --- ITS NOT GOOD ... if it
    // is needed for IPAD it can be put for IPAD / Mobile only, but not on PC
    // or Linux" -- "the click drag wall can be easy to make mistakes"). On a
    // PC a wall is click, choose direction and length, click again or ENTER;
    // a press that slips a few pixels is not a wall. A finger or a pen keeps
    // press-drag-lift.
    if (!press.touch) return;
    const travelled = Math.hypot(e.clientX - press.x, e.clientY - press.y) >= DRAG_ARM_PX;
    if (press.opened && !travelled) return;
    const rect = canvas.getBoundingClientRect();
    const lifted = toWorld(e.clientX - rect.left, e.clientY - rect.top);
    if (typeof lineArcPress === 'function' && lineArcPress(lifted)) return;
    if (typeof loopArcPress === 'function' && loopArcPress(lifted)) return;
    drawPress(lifted);
  });
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointerup', e => { if (elevNotePress) elevNoteLift(e); });
  canvas.addEventListener('pointerup', e => { if (elevSnapPress) elevSnapLift(e); });
  canvas.addEventListener('pointerup', e => { if (planNotePress) planNoteLift(e); });
  canvas.addEventListener('pointercancel', endDrag);

  // ── ZOOM BACK AND ON (Movie, 27 Oct, the ARCHICAD keys he ticked) ────
  //
  // Ctrl+[ goes back to the view before the last zoom or fit, Ctrl+] on
  // again, ARCHICAD's Previous / Next Zoom. A wheel burst is one zoom: the
  // view is noted when a burst begins, not on every notch.
  const viewBack = [];
  const viewAhead = [];
  let viewNotedAt = 0;
  const VIEW_BURST_MS = 600;
  const viewNow = () => ({ cx: view.cx, cz: view.cz, scale: view.scale });
  const noteView = (discrete = false) => {
    const now = Date.now();
    if (discrete || now - viewNotedAt > VIEW_BURST_MS) {
      viewBack.push(viewNow());
      if (viewBack.length > 50) viewBack.shift();
      viewAhead.length = 0;
    }
    // A FIT IS ITS OWN STEP, and the wheel after it starts a new burst.
    viewNotedAt = discrete ? 0 : now;
  };
  const stepView = (from, to) => {
    if (!from.length) return;
    to.push(viewNow());
    Object.assign(view, from.pop());
    viewNotedAt = 0;
    paint();
  };

  // ARROWS NUDGE WHAT IS PICKED: an inch a press, a foot with Ctrl held --
  // the MOVE drag's own machinery (selectionMoveSet), so walls drag their
  // neighbours' corners, assemblies keep their shape and one UNDO takes each
  // press back. Up is up the sheet.
  const NUDGE_FT = 1 / 12;
  // DOORS, WINDOWS AND WHAT STANDS ON A WALL SLIDE ALONG IT (jb, 25 Dec 2026:
  // the arrows left them where they were). An arrow pointing along the wall
  // moves it the full step that way, a slanted wall's too; one pointing
  // across it does nothing and says so. EXACTLY the step: no catch, or a
  // piece touching its neighbour would be pulled back at every press.
  const nudgeAlong = (u, dx, dz) => {
    const step = Math.hypot(dx, dz), dot = dx * u.x + dz * u.z;
    return Math.abs(dot) > step * 0.5 ? Math.sign(dot) * step : 0;
  };
  const nudgeOpenings = (dx, dz) => {
    const G = window.DraftGeometry2D;
    const items = selection.map(entry => entry.item);
    const plans = [];
    for (const o of items) {
      const host = (drawing.walls || []).find(w => String(w.id) === String(o.wallId));
      const frame = host && openingSlideFrame(host);
      const k = frame ? nudgeAlong(frame.u, dx, dz) : 0;
      if (k) plans.push({ o, host, want: Number(o.offset) + k });
    }
    if (!plans.length) { sayOnStrip('A door or window slides along its wall only -- use the arrows that point along it.'); return; }
    // ALL OF THEM OR NONE, so a set keeps its spacing.
    for (const p of plans) {
      const c = G.clampOpeningToWall(p.host, p.want, p.o.width, { walls: openingHostSiblings(p.host), thicknessFt: openingThicknessFt() });
      if (!c || Math.abs(c.offset - p.want) > 1e-4) { sayOnStrip(`The ${openingNoun(p.o)} is as far as its wall carries it that way.`); return; }
      const clash = (drawing.fenestrations || []).find(x => !items.includes(x) && openingClashAt(p.o, p.want, Number(p.o.width) || 0) === x);
      if (clash) { sayOnStrip(`The ${openingNoun(p.o)} would run into the ${openingNoun(clash)} beside it.`); return; }
    }
    const steps = plans.map(({ o, want }) => {
      const step = { kind: 'move-opening', opening: o, was: o.offset, ...openingSlideWas(o) };
      o.offset = want;
      return step;
    });
    foldRedim(steps[steps.length - 1]);
    undoStack.push(steps.length > 1 ? { kind: 'batch', steps } : steps[0]);
    markDirty();
    sayOnStrip(`Slid ${feetLabel(Math.hypot(dx, dz))} along ${plans.length > 1 ? 'their walls' : 'its wall'}. UNDO puts ${plans.length > 1 ? 'them' : 'it'} back.`);
  };
  // False for pieces that stand free: those go any way, as a line does.
  const nudgeFixtures = (dx, dz) => {
    const items = selection.map(entry => entry.item);
    const FG = window.DraftFixtureGeometry;
    if (!items.some(f => f.wallId != null || (f.kind !== 'island' && FG.islandHolding(fixtures(), f)))) return false;
    const far = { x: 1e4, z: 1e4 };          // no tab, no end: the piece itself
    const tub = items.find(f => f.kind === 'tub' && f.endWallId);
    if (tub) { sayOnStrip('That TUB is held in its corner -- drag it out of it first.'); return true; }
    const one = items.length === 1 ? fixtureMoveBegin(items[0], far) : null;
    const block = one ? null : fixtureSetSlide(far);
    const frame = one ? one.frame : block?.frame;
    if (!frame) {
      sayOnStrip('Pieces on different walls do not slide together -- pick the ones on one wall.');
      return true;
    }
    const u = { x: frame.ux, z: frame.uz };
    const island = one && one.fixture.kind === 'island';
    const k = nudgeAlong(u, dx, dz);
    if (!k && !island) {
      sayOnStrip(`${one ? `${fixtureLabel(one.fixture)} slides along its wall` : 'They slide along their wall'} only -- use the arrows that point along it.`);
      return true;
    }
    const to = island ? { x: far.x + dx, z: far.z + dz } : { x: far.x + u.x * k, z: far.z + u.z * k };
    const heldOff = snapHeldOff, foot = footOn;
    const edits = (one || block).edits;
    snapHeldOff = true; footOn = false;
    try { if (one) fixtureMoveTo(one, to); else fixtureSetTo(block, to); } finally { snapHeldOff = heldOff; footOn = foot; }
    const back = () => edits.forEach(({ item, before }) => {
      Object.keys(item).forEach(key => { if (!(key in before)) delete item[key]; });
      Object.assign(item, before);
    });
    const covered = items.flatMap(f => openingsUnderFireplace(f));
    if (covered.length) { back(); sayOnStrip(`The FIREPLACE would cover the ${openingWords(covered[0])}.`); return true; }
    // NEVER HOPPED OVER ITS NEIGHBOUR to the free wall past it.
    const hopped = one && !island && Math.abs(Number(one.fixture.offset) - one.was.offset) > Math.abs(k) + 1e-6;
    if (hopped || !(one || block).moved || (!one && Math.abs(block.along) < 1e-6)) {
      back();
      sayOnStrip(`${one ? fixtureLabel(one.fixture) : 'They'} can't go further that way -- something stands there, or the wall ends.`);
      return true;
    }
    if (one && !one.island && !island) rehostSlid(one.fixture);
    undoStack.push({ kind: 'props', edits });
    markDirty();
    sayOnStrip(`Slid ${feetLabel(Math.hypot(dx, dz))}${island ? '' : one && one.island ? ' inside its island' : ` along ${one ? 'its' : 'their'} wall`}. UNDO puts ${one ? 'it' : 'them'} back.`);
    return true;
  };
  const nudgeSelection = (dx, dz) => {
    if (!selection.length) return false;
    const all = type => selection.every(entry => entry.type === type);
    if (all('fenestration')) { nudgeOpenings(dx, dz); setSelection([...selection]); paint(); return true; }
    if (all('fixture') && nudgeFixtures(dx, dz)) { setSelection([...selection]); paint(); return true; }
    // A DECK STAIR slides along its deck's edge (model/26).
    if (selection.length === 1 && selection[0].type === 'deckstair' && window.ModelDeckStairs) {
      if (!window.ModelDeckStairs.nudge(selection[0].item, dx, dz)) sayOnStrip('DECK STAIR: it slides along its deck edge only, and that edge ends there.');
      paint();
      return true;
    }
    // A SIGN slides along its wall (model/36).
    if (selection.length === 1 && selection[0].type === 'sign' && window.ModelSigns) {
      if (!window.ModelSigns.nudge(selection[0].item, dx, dz)) sayOnStrip('SIGN: it slides along its wall only, and the wall ends there.');
      paint();
      return true;
    }
    // A WINDOW WELL slides along its wall (model/28).
    if (selection.length === 1 && selection[0].type === 'windowwell' && window.ModelWindowWells) {
      if (!window.ModelWindowWells.nudge(selection[0].item, dx, dz)) sayOnStrip('WINDOW WELL: it slides along its wall only, and the wall ends there.');
      paint();
      return true;
    }
    const set = selectionMoveSet();
    if (!set.before.length) {
      set.detached.forEach(x => { x.wall[x.key] = x.orig; });
      sayOnStrip('The arrows do not move that -- drag it instead.');
      return true;
    }
    if (set.slide) ({ dx, dz } = slideDelta(set.slide, dx, dz));
    if (set.column?.pinned) {
      set.detached.forEach(x => { x.wall[x.key] = x.orig; });
      sayOnStrip(set.column.say);
      return true;
    }
    if (set.across) ({ dx, dz } = alongLine(set, dx, dz));
    if (set.column?.across && Math.hypot(dx, dz) < 1e-9) {
      set.detached.forEach(x => { x.wall[x.key] = x.orig; });
      sayOnStrip('The column is at the end of its beam -- it slides along the beam only (ALT-drag with MOVE takes it off).');
      return true;
    }
    set.before.forEach(b => { b.vtx.x = b.x + dx; b.vtx.z = b.z + dz; });
    if (set.run) reclipRun(set.run, set.runFree);
    set.wells.forEach(w => { w.hole.points = w.points.map(p => ({ ...p, x: p.x + dx, z: p.z + dz })); });
    set.points.forEach(relinkVertex);
    const moveStep = { kind: 'rotate', before: set.before, detached: set.detached, wells: set.wells };
    const settled = settleSelectionMove(set);
    foldRedim(moveStep);
    const steps = [moveStep, ...settled.steps];
    undoStack.push(steps.length > 1 ? { kind: 'batch', steps } : moveStep);
    markDirty();
    setSelection([...selection]);
    sayOnStrip(`Nudged ${feetLabel(Math.hypot(dx, dz))}.${settled.said} UNDO puts it back.`);
    paint();
    return true;
  };

  // ONE PAINT A FRAME WHILE THE WHEEL TURNS (jb, 26 Dec 2026: "the zoom isn't
  // very smooth anymore and goes out way too far or in too far"): notches
  // queued behind a slow paint kept zooming after the hand had stopped. The
  // first in a frame paints, the rest join the next one; the suites stretch,
  // and are drawn sharp a few a frame once the wheel rests.
  const WHEEL_REST_MS = 140;
  const SHARPEN_MS = 20;
  let wheelFrame = 0, wheelOwes = false, wheelRest = 0;
  const wheelPaint = () => {
    zoomSoft = { budgetMs: 0, spent: 0, pending: false };
    window.clearTimeout(wheelRest);
    wheelRest = window.setTimeout(sharpen, WHEEL_REST_MS);
    if (wheelFrame) { wheelOwes = true; return; }
    wheelFrame = requestAnimationFrame(() => {
      wheelFrame = 0;
      if (wheelOwes) { wheelOwes = false; paint(); }
    });
    paint();
  };
  const sharpen = () => {
    if (!zoomSoft) return;
    zoomSoft = { budgetMs: SHARPEN_MS, spent: 0, pending: false };
    paint();
    if (zoomSoft.pending) wheelRest = window.setTimeout(sharpen, 0);
    else zoomSoft = null;
  };
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    // Zoom about the cursor: the world point under it must not move.
    const before = toWorld(sx, sy);
    const factor = Math.exp(-e.deltaY * 0.0015);
    // ON AN ELEVATION the wheel zooms the painter's frame about the cursor
    // (elevPin), from the fit down to half of it and in to 800 px a foot,
    // the plan's own ceiling.
    const cutNow = drawing ? activeCut() : null;
    if (cutNow && elevFrame) {
      const at = elevAt(sx, sy);
      const floor = elevFitPx ? elevFitPx * 0.5 : 0.25;
      const px = Math.max(floor, Math.min(elevFrame.pxPerFt * factor, 800));
      elevPin = {
        pxPerFt: px, uMin: elevFrame.uMin, yTop: elevFrame.yTop,
        x0: sx - (at.u - elevFrame.uMin) * px,
        y0: sy - (elevFrame.yTop - at.e) * px,
      };
      elevPinFor = String(cutNow.id || cutNow.name);
      paint();
      return;
    }
    // IN TO 800 PX A FOOT (Movie, 20 Oct: "would it be possible to go about
    // 4X even further zoom"): a sixteenth of an inch is four pixels there,
    // which is what a 1/16" nudge needs to be seen. 200 was the old stop, and
    // it stays the ceiling for 0-to-fit, so a tiny drawing still opens framed
    // rather than magnified.
    noteView();
    view.scale = Math.max(0.25, Math.min(view.scale * factor, 800));
    const after = toWorld(sx, sy);
    view.cx += before.x - after.x;
    view.cz += before.z - after.z;
    wheelPaint();
  }, { passive: false });

  window.addEventListener('keydown', e => {
    // TYPING IS NOT A COMMAND. A key pressed in a box on this page -- a
    // property, a name -- belongs to that box: Backspace in the WIDTH field
    // used to reach DELETE below and take the selected window away, and a 0
    // typed into a size refitted the sheet. The tool letters already keep out
    // of boxes (the column's own handler); these keys now do too.
    const typing = e.target instanceof HTMLElement
      && (e.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName));
    if (typing) return;
    // NOT WHILE SOMETHING IS IN HAND: a fit mid-drag sends what is held
    // off to wherever the hand now points on the refitted sheet (jb, 2 Dec
    // 2026: a vanity block flung up past the E2 marks).
    const heldNow = !!((moveDrag && moveDrag.active) || moveState?.drag);
    if (e.key === '0' && !heldNow) { noteView(true); fit(); paint(); }
    // THE VIEW KEYS (Movie, 27 Oct, ARCHICAD's): Ctrl+' fits as 0 does,
    // Ctrl+[ / Ctrl+] step back and on through the zooms, Shift+F2 / Ctrl+F2
    // (and Page Up / Page Down) go up and down a level, F3 opens the 3D
    // WIREFRAME as its chip does.
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === "'") {
      e.preventDefault(); noteView(true); fit(); paint(); return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === '[' || e.key === ']')) {
      e.preventDefault();
      if (e.key === '[') stepView(viewBack, viewAhead); else stepView(viewAhead, viewBack);
      return;
    }
    const levelKey = e.key === 'PageUp' || (e.key === 'F2' && e.shiftKey) ? LEVEL_UP
      : e.key === 'PageDown' || (e.key === 'F2' && e.ctrlKey) ? LEVEL_DOWN : null;
    if (levelKey !== null) {
      if (!drawing || modalUp()) return;
      e.preventDefault();
      levelStep(levelKey);
      return;
    }
    if (e.key === 'F3' && !e.ctrlKey && !e.altKey && !e.shiftKey) {
      const wire = document.querySelector('[data-page="boneyard"]');
      if (wire) { e.preventDefault(); wire.click(); }
      return;
    }
    // THE ARROWS NUDGE (above), in SELECT with something picked and no
    // gesture in hand; an inch, or a foot with Ctrl.
    const arrow = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (arrow && !e.altKey && !e.shiftKey && drawing && !modalUp() && !drawStart && !moveDrag
      && activeTool === RESTING_TOOL && !activeCut()) {
      const step = e.ctrlKey || e.metaKey ? 1 : NUDGE_FT;
      if (nudgeSelection(arrow[0] * step, arrow[1] * step)) e.preventDefault();
      return;
    }
    // CTRL+A SELECTS ALL (selectAll, above). A plain A is the SHAPE key.
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a') {
      if (!drawing || modalUp()) return;
      if (activeCut()) { if (elevCtrlKey('a')) e.preventDefault(); return; }
      e.preventDefault();
      selectAll();
      return;
    }
    // CTRL+C COPIES AND CTRL+V PASTES (Movie, 25 Oct: "when the bottom bar has
    // COPY ... can we do CTL-C for copy and CTL-P for past"): the foot's COPY
    // and PASTE, the same verbs. V, not P -- Ctrl+P is the browser's print.
    // A plain C is still CUT; eventMatchesBinding keeps the two apart.
    // AND CTRL+X CUTS (Movie, 27 Oct: "COPY or CUT would be even better"):
    // the copy taken, then the DELETE, so one UNDO puts it back where it was.
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && ['c', 'v', 'x'].includes(e.key.toLowerCase())) {
      if (!drawing || modalUp()) return;
      const k = e.key.toLowerCase();
      // ON A VIEW, what is drawn over it (model/43).
      if (activeCut()) { if (elevCtrlKey(k)) e.preventDefault(); return; }
      // NOTHING PICKED, the browser's own copy stands (text on the page).
      if (k !== 'v' && !selection.length) return;
      e.preventDefault();
      if (k === 'c') { copySelection(); paint(); }
      else if (k === 'x') {
        const n = copySelection();
        if (n) {
          deleteSelection();
          sayOnStrip(`CUT ${n === 1 ? 'it' : `${n} items`} -- go to the level it belongs on and Ctrl+V to paste it there.`);
        }
        paint();
      } else pasteHeld();
      return;
    }
    // ESCAPE IS THE OLD PAGE'S ESCAPE, measured rather than invented.
    // MODEL.dc.html:22165-22172 does two things in ONE press: it cancels every
    // in-progress gesture (_cancelWall among a dozen siblings) AND clears the
    // selection. It does NOT put the tool down — activeTool survives, so the
    // drafter who was drawing walls is still drawing walls.
    //
    // A ladder was tried here first — pending start, then the mode, then the
    // selection, one press each — and it is wrong twice over: it takes two
    // presses to reach the selection, and it disarms a tool the old page
    // keeps. A drafter who learns Escape on one page would lose their tool on
    // the other. The DRAW button is how this page puts the tool down, because
    // it is the affordance a drafter with no keyboard can reach.
    if (e.key === 'Escape') {
      if (roomCornerCard && !roomCornerCard.hidden) { settleRoomCorner(null); return; }
      // THE BRUSH GETS THE FIRST STEP, and only when it is holding something.
      // Loaded becomes empty; the tool stays up, which is the one thing the
      // chip cannot do -- pressing that turns the brush off altogether. An
      // empty brush is not an in-progress gesture, so it does not eat the
      // press that a drafter meant for his selection.
      if (brushWarned || (brushWarnBox && !brushWarnBox.hidden)) { brushWarnClear(); return; }
      if (brushLoad) { brushDrop(); return; }
      // THROUGH THE SHARED LIST, which is what turned this line from a claim
      // into a fact. It used to be `drawStart = null` plus the ruler, under a
      // note promising every half-taken gesture on the page -- and the cut,
      // the beam, the floor and the outline were not in it.
      cancelGestures();
      // ESC WITH NOTHING SELECTED RELEASES THE FILTER, which is the release
      // the filter help line promises in writing (:22418-22419). With
      // something selected Esc clears the selection first, so a drafter never
      // loses both in one press.
      if (!selection.length && selectFilter !== 'all') setSelectFilter('all');
      if (!selection.length && selectPicking) setSelectPicking(false);
      elevSelected = null;
      elevHeadroomHeld = null;
      if (window.ModelRigid) window.ModelRigid.release();
      if (elevTagSelected) { elevTagSelected = null; if (typeof showElevMarkProps === 'function') showElevMarkProps(); }
      setSelection([]);
      stripRefresh();
      paint();
      return;
    }
    // THE KEY AND THE BUTTON ARE THE SAME VERB (§7a). They were two
    // implementations of one sentence, and the button's was the narrower of
    // the two: a drafter who rubber-banded a wall and a floor could delete
    // the wall and watch the floor stay. Both now call pressDelete, so
    // neither can learn something the other does not.
    // ALT + DELETE TAKES ONE CORNER OUT OF A LOOP (jb, 2 Dec 2026: "when i
    // press on a node to select to move it, press ATL DELETE and delete it").
    if (e.altKey && (e.key === 'Delete' || e.key === 'Backspace') && deleteLoopCorner()) {
      e.preventDefault();
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (activeCut() && elevDimNode) { e.preventDefault(); joinElevDims(); return; }
      if (activeCut() && elevHeadroomHeld != null) { e.preventDefault(); deleteElevHeadroom(); return; }
      if (window.ModelRigid && window.ModelRigid.held() && window.ModelRigid.here()) { e.preventDefault(); window.ModelRigid.remove(); return; }
      if (activeCut() && elevSelected) { e.preventDefault(); deleteElevMark(); return; }
      if (!selection.length) return;
      e.preventDefault();
      pressDelete();
      return;
    }
    // THE KEY AND THE BUTTON ARE THE SAME VERB, as DELETE's are: both call
    // undoOnce, so neither can learn something the other does not.
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
      if (!undoStack.length && !pendingCornerList()) {
        // NOTHING FINE-GRAINED LEFT -- after a jump, or on a drawing just
        // opened -- so the key steps back through the versions instead.
        if (versions.cursor > 0) { e.preventDefault(); historyStep(-1); }
        return;
      }
      e.preventDefault();
      pressUndo();
      return;
    }
    // REDO (Movie, 20 Oct): Ctrl+Shift+Z steps forward through the versions
    // -- the entries a jump back left ahead of the cursor. CTRL+SHIFT+Z ONLY
    // since 27 Oct ("Ctrl+Shift+Z for redo, like archicad - make ours the
    // same please"); Ctrl+Y groups now, as Ctrl+G does.
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z') {
      if (versions.cursor < versions.entries.length - 1) { e.preventDefault(); historyStep(1); }
    }
  });

  // ── UNDO / REDO: THE HISTORY TAB (Movie, 20 Oct) ───────────────────────
  //
  // "i need a better UNDO/REDO functionality in model space. can we put a
  // UNDO / REDO tab under the NOTES / CALC. and in there have the last 100
  // UNDO ... and then 100 REDO ... list with the DATE/TIME style stamps ...
  // click on each one and see what the changes are and it will change the
  // model to that version whichever they end up on, or if they want the
  // current version they select the CURRENT". Per session, not in the file
  // ("do it per session"), and a jump puts the WHOLE drawing back.
  //
  // HOW. Every edit ends in markDirty, so markDirty asks for a version and
  // the version is taken once the gesture's turn is over: the drawing as a
  // save would write it, kept as a string. Each entry says when, and what
  // changed -- the counts that moved, else the kinds whose contents did.
  // The CURSOR is the entry on the sheet: the entries before it are the
  // UNDO side, the ones after it the REDO side; CURRENT is the newest. A
  // jump adopts the entry's drawing through the door a file comes in by
  // (adoptFile, muted so it is not itself a version) and moves the cursor;
  // an edit made standing on an older entry drops the entries after it,
  // as Photoshop's history does. Ctrl+Z keeps the fine-grained undo while
  // there is one and steps back here when there is none; Ctrl+Shift+Z
  // steps forward.
  const HISTORY_BACK = 100;
  const HISTORY_BYTES = 80 * 1024 * 1024;
  const HISTORY_COUNTED = [['walls', 'wall'], ['lines', 'line'], ['fenestrations', 'opening'],
    ['dimensions', 'dimension'], ['floors', 'floor'], ['roofs', 'roof'], ['fixtures', 'fixture'],
    ['notes', 'note'], ['stairs', 'stair'], ['columns', 'column'], ['beams', 'beam'],
    ['shapes', 'shape'], ['outlines', 'outline'], ['roomTags', 'room tag'], ['groups', 'assembly'],
    ['levels', 'level'], ['holograms', 'hologram'], ['underlays', 'picture'],
    ['cuts', 'section'], ['surfaceOpenings', 'floor hole'], ['elevators', 'elevator'], ['signs', 'sign'],
    ['railings', 'railing'], ['deckStairs', 'deck stair'], ['windowWells', 'window well'],
    ['roofVents', 'roof vent'], ['electricDevices', 'electric symbol']];
  // NAMED versions, NOT history: window.history is the URL bar's, and a
  // local by that name shadowed it (syncUrl's replaceState went missing).
  const versions = { entries: [], cursor: -1, muted: false, pending: false, undoing: false };
  const historyHash = text => {
    let h = 2166136261;
    for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  const historyShape = saved => {
    const counts = {}, sigs = {};
    HISTORY_COUNTED.forEach(([key]) => {
      const list = Array.isArray(saved[key]) ? saved[key] : [];
      counts[key] = list.length;
      sigs[key] = historyHash(JSON.stringify(list));
    });
    return { counts, sigs };
  };
  const historyLabel = (prev, next) => {
    if (!prev) return 'OPENED';
    const noun = (word, n) => `${n} ${word}${n === 1 ? '' : 's'}`;
    const moved = HISTORY_COUNTED.filter(([key]) => next.counts[key] !== prev.counts[key])
      .map(([key, word]) => {
        const d = next.counts[key] - prev.counts[key];
        return `${d > 0 ? '+' : '\u2212'}${noun(word, Math.abs(d))}`;
      });
    if (moved.length) return moved.join(', ');
    const changed = HISTORY_COUNTED.filter(([key]) => next.sigs[key] !== prev.sigs[key]).map(([, word]) => `${word}s`);
    return changed.length ? `changed ${changed.join(', ')}` : 'settings';
  };
  const historyTime = at => {
    const d = new Date(at);
    const two = n => String(n).padStart(2, '0');
    return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
  };
  const historyList = document.querySelector('[data-history-list]');
  const historyCountEl = document.querySelector('[data-history-count]');
  const renderHistory = () => {
    if (!historyList) return;
    historyList.textContent = '';
    const n = versions.entries.length;
    if (historyCountEl) {
      historyCountEl.textContent = n
        ? `${versions.cursor} BACK \u00B7 ${n - 1 - versions.cursor} FORWARD` : '';
    }
    for (let i = n - 1; i >= 0; i -= 1) {
      const entry = versions.entries[i];
      const row = document.createElement('div');
      row.className = 'hp-row';
      row.dataset.historyRow = String(i);
      row.setAttribute('role', 'option');
      row.tabIndex = 0;
      row.setAttribute('aria-selected', String(i === versions.cursor));
      if (i > versions.cursor) row.dataset.side = 'redo';
      else if (i < versions.cursor) row.dataset.side = 'undo';
      const when = document.createElement('span');
      when.className = 'hp-when';
      when.textContent = historyTime(entry.at);
      const what = document.createElement('span');
      what.className = 'hp-what';
      what.textContent = i === n - 1 ? `CURRENT \u00B7 ${entry.label}` : entry.label;
      row.append(when, what);
      row.addEventListener('click', () => { historyJump(i); });
      row.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); historyJump(i); }
      });
      historyList.append(row);
    }
  };
  // AN UNDO STEPS BACK THROUGH THE VERSIONS (the full audit, 25 Dec 2026).
  // Each Ctrl+Z was noted as an edit of its own, a new version at the front,
  // so nothing was ever left ahead of the cursor and Ctrl+Shift+Z did nothing
  // after it. Now the cursor goes back to the version the undo landed on, what
  // was undone stays ahead of it, and REDO puts it on the sheet again. An undo
  // that lands on none of the last few is put in just behind what it undid.
  // The same drawing: whatever order its lists stand in (an UNDO puts a swept
  // string back at the end), whatever the next ids would be, and to a hair (a
  // shelf's suite, settled again, comes back a millionth of a foot over).
  const historySame = json => {
    const saved = JSON.parse(json, (key, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 + 0 : v));
    Object.keys(saved).forEach(key => { if (/^next\w*Id$/.test(key)) delete saved[key]; });
    Object.keys(saved).forEach(key => {
      if (Array.isArray(saved[key])) saved[key] = saved[key].map(item => JSON.stringify(item)).sort();
    });
    return JSON.stringify(saved);
  };
  const HISTORY_UNDO_LOOK = 4;
  const historyUndone = (json, saved) => {
    const now = historySame(json);
    for (let k = versions.cursor - 1; k >= Math.max(0, versions.cursor - HISTORY_UNDO_LOOK); k -= 1) {
      if (historySame(versions.entries[k].json) !== now) continue;
      // Kept as it now reads, so a dirty mark after it is no edit.
      versions.entries[k].json = json;
      versions.cursor = k;
      renderHistory();
      return;
    }
    const shape = historyShape(saved);
    versions.entries.splice(versions.cursor, 0, { at: Date.now(), json, ...shape,
      label: historyLabel(versions.entries[versions.cursor - 1] || null, shape) });
    if (versions.entries.length > HISTORY_BACK + 1 && versions.cursor > 0) { versions.entries.shift(); versions.cursor -= 1; }
    renderHistory();
  };
  const pressUndo = () => {
    if (undoStack.length && !pendingCornerList()) {
      // An edit still waiting for its version gets it before it is undone.
      if (versions.pending) historyTake();
      versions.undoing = true;
    }
    return undoOnce();
  };
  const historyTake = () => {
    versions.pending = false;
    const undoing = versions.undoing;
    versions.undoing = false;
    if (!drawing || versions.muted) return;
    const saved = serializeDrawing({ trim: false });
    const json = JSON.stringify(saved);
    const at = versions.entries[versions.cursor] || null;
    // NOTHING CHANGED, NO VERSION: a dirty mark with nothing behind it.
    if (at && at.json === json) return;
    if (undoing && at) { historyUndone(json, saved); return; }
    const shape = historyShape(saved);
    // AN EDIT ON AN OLDER VERSION DROPS THE VERSIONS AFTER IT.
    versions.entries.length = versions.cursor + 1;
    versions.entries.push({ at: Date.now(), json, ...shape, label: historyLabel(at, shape) });
    while (versions.entries.length > HISTORY_BACK + 1) versions.entries.shift();
    let bytes = versions.entries.reduce((sum, e) => sum + e.json.length, 0);
    while (bytes > HISTORY_BYTES && versions.entries.length > 2) bytes -= versions.entries.shift().json.length;
    versions.cursor = versions.entries.length - 1;
    renderHistory();
  };
  // markDirty's hook: one version per gesture, taken when its turn is over.
  const historyNoteEdit = () => {
    if (versions.muted || versions.pending) return;
    versions.pending = true;
    window.setTimeout(historyTake, 0);
  };
  // A NEW DRAWING, A NEW HISTORY (adoptFile's hook): close the file and the
  // history goes, as Photoshop's does. A jump adopts too, muted, and keeps.
  const historyReset = () => {
    if (versions.muted) return;
    versions.entries.length = 0;
    versions.cursor = -1;
    renderHistory();
    historyNoteEdit();
  };
  const historyJump = async index => {
    const entry = versions.entries[index];
    if (!entry || index === versions.cursor || versions.muted) return false;
    versions.muted = true;
    try {
      const ok = await adoptFile(new File([entry.json], 'history.json', { type: 'application/json' }));
      if (!ok) return false;
      versions.cursor = index;
      bumpModelEpoch();
      paint();
      syncShell();
      syncBuildBar();
      buildChrome();
      loadUnderlayImages();
      // UNSAVED: what is on the sheet is not what the store holds.
      markDirty();
    } finally { versions.muted = false; }
    renderHistory();
    const tip = index === versions.entries.length - 1;
    sayOnStrip(tip ? 'CURRENT version back on the sheet.'
      : `The version from ${historyTime(entry.at)} is on the sheet. Draw on it and the versions after it go; CURRENT puts the newest back.`);
    return true;
  };
  const historyStep = by => historyJump(versions.cursor + by);
  // ── THE SHELVES MADE AGAIN FROM THE PLAN (jb, 24 Dec 2026) ─────────────
  // "when i REFRESH it should replace the wider previous 1BDphase2 hologram
  // with the new one ... it looks like the update happened on the actual plan,
  // but the suite file still looks like the old wider one". A suite's shelf is
  // made as the file is read, so the plan is read again as it now stands, the
  // way a step through the versions does. A shelf he had changed and not saved
  // no longer has its suite in the plan, so it stays, as his own shelf. One he
  // had closed stays closed, but for `name`'s: that is the one he refreshed.
  // UNDO after it steps back a version.
  const reshelveHolograms = async name => {
    const HS = window.DraftHologramShelves;
    if (!HS || !drawing || versions.muted) return false;
    // THE FIRST SUITE OF A PLAN GETS ITS SHELF TOO (jb, 26 Dec 2026, + ADD
    // SHELF): a drawing opened with none had no shelves made, so its first
    // one showed no square until the file was opened again. A drawing whose
    // suites take no shelves (a site plan, a suite itself) is left alone.
    if (!holoShelves && !HS.expand(serializeDrawing({ trim: false })).links) return false;
    const up = new Set(shelves().map(sh => Number(sh.id)));
    const fresh = new Set(HS.linksNamed(holoShelves, name));
    const closed = new Set((holoShelves?.list || []).filter(link => !up.has(link.shelfId) && !fresh.has(link)).map(link => link.path));
    historyTake();
    const json = JSON.stringify(serializeDrawing({ trim: false }));
    versions.muted = true;
    try {
      if (!await adoptFile(new File([json], 'reshelve.json', { type: 'application/json' }))) return false;
      (holoShelves?.list || []).filter(link => closed.has(link.path)).forEach(link => {
        LEVEL_OWNED_COLLECTIONS.forEach(field => {
          if (Array.isArray(drawing[field])) drawing[field] = drawing[field].filter(item => item?.levelId !== -link.shelfId);
        });
        drawing.boneyardShelves = shelves().filter(sh => Number(sh.id) !== link.shelfId);
      });
      bumpModelEpoch();
      paint();
      syncShell();
      syncBuildBar();
      buildChrome();
      loadUnderlayImages();
      markDirty();
    } finally { versions.muted = false; }
    renderHistory();
    return true;
  };

  // ONE UNDO, whichever control did the pressing. Until audit C4 the only
  // control was Ctrl+Z, and an iPad has no Ctrl key: a drafter there had no
  // way back from any edit at all.
  //
  // A CORNER IN HAND COMES OFF FIRST. Movie, 4 Oct, tracing an outline: "made
  // an accidental placement and wanted to [undo], but nothing happens. can we
  // make the UNDO feature go back one line in the outline creation". The
  // corners of an outline, floor or shape being traced are not on the undo
  // stack -- nothing is saved until the loop closes -- so the stack had
  // nothing to give back. Undo now takes the last corner off the trace; with
  // no trace in hand it undoes the last saved edit, as it always did.
  // THE STRINGS A GESTURE RE-LAID, PUT BACK. A move that re-dimensioned the
  // level carries both lists on its own step -- what it added and what it
  // swept to add them -- so the one Ctrl+Z that puts the wall back puts the
  // old strings back with it. 'built' has the same two loops with a selection
  // sweep interleaved; these two are all a move step needs.
  const undoRedim = step => {
    (step.items || []).forEach(({ list, item }) => {
      const at = list.indexOf(item);
      if (at >= 0) list.splice(at, 1);
    });
    (step.restored || []).forEach(({ list, items }) => {
      items.forEach(item => { if (!list.includes(item)) list.push(item); });
    });
    // §6: AND THE FREEZE COMES OFF. A cantilever takes its corner off the
    // master, and a corner left overridden after its overhang has been undone
    // is a point that silently stops following the bone -- invisible on the
    // plan, and only found later when a master edit moves every corner but
    // that one.
    (step.overrides || []).forEach(({ list, id }) => {
      const at = list.indexOf(id);
      if (at >= 0) list.splice(at, 1);
    });
  };

  const undoOnce = () => {
    const corners = pendingCornerList();
    if (corners) {
      corners.pop();
      sayOnStrip(corners.length ? 'last corner taken back' : 'first corner taken back');
      paint();
      return true;
    }
    const step = undoStack.pop();
    if (!step) return false;
    // The beam question is about the house as it stands; an UNDO puts it away.
    if (beamAskBox && !beamAskBox.hidden) beamAskBox.hidden = true;
    // A BATCH is several steps one gesture took: they go back last first.
    if (step.kind === 'batch') {
      undoStack.push(...step.steps);
      step.steps.forEach(() => undoOnce());
      return true;
    }
    // ONE PRESS IS ONE UNDO whether the press moved one corner or a wall's
    // two, drew a wall, or deleted one: the entry is whatever that gesture
    // captured, so a wall goes back in one keystroke rather than two.
    if (step.kind === 'replace-items') {
      step.added.forEach(item => { const at = step.list.indexOf(item); if (at >= 0) step.list.splice(at, 1); });
      step.removed.slice().sort((p, q) => p.index - q.index).forEach(({ item, index }) => step.list.splice(index, 0, item));
      setSelection([]);
    } else if (step.kind === 'rotate') {
      // The auto strings a MOVE, ROTATE, FLIP or STRETCH re-laid come off,
      // and the ones it swept go back.
      undoRedim(step);
      step.before.forEach(b => {
        b.vtx.x = b.x;
        b.vtx.z = b.z;
        if (b.offX !== undefined) { b.vtx.offX = b.offX; b.vtx.offZ = b.offZ; }
        // A ROOM CORNER'S LINK, as it was before the turn or the flip.
        if (b.link) b.vtx.link = b.link;
      });
      (step.arcs || []).forEach(a => { a.at.bulge = a.bulge; });
      step.detached.forEach(d => { d.wall[d.key] = d.orig; });
      (step.wells || []).forEach(w => { w.hole.points = w.points; });
    } else if (step.kind === 'move') {
      undoRedim(step);
      // THE JOG GOES FIRST: the end back on its node, the piece and the
      // corner gone, the ring as it was. Then the points go back.
      undoTidy(step);
      undoJogs(step);
      if (step.loose) {
        const { wall, shared, fresh } = step.loose;
        fresh.forEach((v, i) => {
          if (wall.start === v) wall.start = shared[i];
          if (wall.end === v) wall.end = shared[i];
          const at = vertexPool.indexOf(v);
          if (at >= 0) vertexPool.splice(at, 1);
        });
      }
      step.before.forEach(b => {
        b.vtx.x = b.x;
        b.vtx.z = b.z;
        // The offsets go BACK to what they were, not to a re-measure. Undo that
        // recomputed them would leave the corner at its old position carrying a
        // new offset — a different drawing from the one before the drag, and one
        // whose difference nothing on screen would show.
        if (b.offX !== undefined) { b.vtx.offX = b.offX; b.vtx.offZ = b.offZ; }
      });
      // §6: AND THE MASTER IS ASKED AGAIN. A whole-building move was carried
      // by a propagation rather than by a list of points, so it is undone by
      // the same propagation: the master and every offset are back to what
      // they were on the line above, and asking again rebuilds precisely the
      // drawing that was there -- however many riders the propagation grows
      // later, which a snapshot taken today would not have known about.
      (step.repropagate || []).forEach(master => propagateMasterOutline(master));
    } else if (step.kind === 'trim') {
      // Each end back on the corner it had, the openings back where they sat,
      // and any corner the trim retired back in the pool -- in reverse, so a
      // corner trim's second end unwinds before its first.
      step.changes.slice().reverse().forEach(c => {
        c.wall[c.end] = c.was;
        c.shifts.forEach(sh => { sh.opening.offset = sh.was; });
        if (typeof c.restore === 'function') c.restore();
      });
      (step.retired || []).forEach(corner => {
        if (!vertexPool.includes(corner)) vertexPool.push(corner);
      });
      // AND WHAT THE AUTOCAD TRIM ADDS: the far piece of a wall cut in two
      // goes, the openings it deleted come back, and every opening on the
      // wall returns to the wall and the offset it had.
      (step.added || []).forEach(a => {
        const at = a.list.indexOf(a.item);
        if (at >= 0) a.list.splice(at, 1);
      });
      if ((step.added || []).length) retirePoolCorners(step.added.map(a => a.item.start));
      (step.removed || []).forEach(r => { if (!r.list.includes(r.item)) r.list.push(r.item); });
      (step.openings || []).forEach(o => { o.opening.offset = o.offset; o.opening.wallId = o.wallId; });
      (step.handOvers || []).slice().reverse().forEach(undo => undo());
    } else if (step.kind === 'move-opening') {
      undoRedim(step);
      // The record is mutated in place, so undo puts the one number back
      // rather than restoring a copy -- a copy would detach the opening
      // every other reader already holds by reference.
      step.opening.offset = step.was;
      // AND ITS WALL, when the slide crossed a joint onto the next piece.
      if (step.wasWallId !== undefined && step.opening.wallId !== step.wasWallId) {
        step.opening.wallId = step.wasWallId;
        step.opening.hingeFlip = step.wasHinge;
        step.opening.swingFlip = step.wasSwing;
      }
    } else if (step.kind === 'size-opening') {
      // A typed size moves two numbers, and both go back together: undoing
      // the width alone would leave the window the height it was retyped to
      // and read as a half-finished undo.
      step.opening.width = step.wasWidth;
      step.opening.sillHeight = step.wasSill;
      // A SLOPED window's low shoulder, retyped with it (jb, 11 Dec 2026).
      if ('wasLow' in step) step.opening.rakeLow = step.wasLow;
    } else if (step.kind === 'edge-tag') {
      // The roof's own edges array is mutated in place, so undo puts the one
      // word back rather than restoring a copy of the roof -- a copy would
      // detach the record every other reader already holds by reference.
      step.roof.edges[step.index] = step.was;
    } else if (step.kind === 'node' || step.kind === 'assembly') {
      // A BREAK's node, or an assembly made or busted: the step carries its
      // own way back.
      step.undo();
    } else if (step.kind === 'add-item') {
      undoRedim(step);   // the strings a suite re-laid (foldSuiteRedim)
      // Structure placement. The list is captured in the step, so this works
      // for columns and beams without knowing which it is holding.
      const at = step.list.indexOf(step.item);
      if (at >= 0) step.list.splice(at, 1);
    } else if (step.kind === 'props') {
      undoRedim(step);
      // A DUST GOES BACK. The step holds each item and a copy of it as it
      // was, and the record is mutated IN PLACE rather than swapped for the
      // copy -- the selection, the properties panel and every painter hold
      // these by reference, and handing back a new object would leave all
      // of them pointing at the one that is no longer in the drawing.
      //
      // KEYS THE BRUSH ADDED ARE REMOVED, not left at their old value:
      // `garage` arrives on a window that never had one, and assigning the
      // `before` copy over the top would leave it standing. What was not
      // there before must not be there after.
      step.edits.forEach(({ item, before }) => {
        Object.keys(item).forEach(key => {
          if (!(key in before)) delete item[key];
        });
        Object.assign(item, before);
      });
      showSelectionProps();
      // OBJ / PROP shows the piece in hand too: an undone ADD SINK must not
      // leave the window calling it a SINK CABINET.
      if (typeof renderObjProp === 'function') renderObjProp();
    } else if (step.kind === 'remove-items') {
      // Put back in the reverse of the order they came out, so every index
      // recorded at removal is the right one again when it is used.
      step.removed.slice().reverse().forEach(({ list, index, item }) => {
        list.splice(Math.min(index, list.length), 0, item);
      });
    } else if (step.kind === 'reorder') {
      // TO FRONT / TO BACK: each list back in the order it had, in place,
      // so every reference to the list stays good.
      step.lists.forEach(({ list, before }) => list.splice(0, list.length, ...before));
      (step.bands || []).forEach(({ item, before }) => setDrawOrder(item, before));
    } else if (step.kind === 'remove-item') {
      undoRedim(step);
      // The mirror of 'add-item', and the same trick: the list is captured
      // in the step, so one branch puts a line, floor, outline, column or
      // beam back without knowing which it is holding.
      step.list.splice(Math.min(step.index, step.list.length), 0, step.item);
    } else if (step.kind === 'built') {
      // A WHOLE ORDER GOES BACK AT ONCE, walls and the loop that names
      // them, and the corners it minted are retired with them -- the
      // same reason single-wall undo retires its own.
      step.walls.forEach(wall => {
        const at = drawing.walls.indexOf(wall);
        if (at >= 0) drawing.walls.splice(at, 1);
      });
      setSelection(selection.filter(entry => !step.walls.includes(entry.item)));
      retirePoolCorners(step.walls.flatMap(wall => [wall.start, wall.end]));
      // THE LOOPS GO BACK ONLY IF THE ORDER MADE THEM. An ordered garage and
      // a premade bungalow mint their own and take them back with the walls;
      // a house raised from a loop the DRAFTER traced leaves that loop
      // standing -- he drew it, the bone only built on it, and an undo that
      // swallowed his trace would take back a gesture he never asked to
      // undo. So a build that owns nothing carries an empty list.
      (step.outlines || []).forEach(outline => {
        const outlineAt = step.list ? step.list.indexOf(outline) : -1;
        if (outlineAt >= 0) step.list.splice(outlineAt, 1);
      });
      // The openings the order hung on those walls go with them.
      (step.openings || []).forEach(record => {
        const at = (drawing.fenestrations || []).indexOf(record);
        if (at >= 0) drawing.fenestrations.splice(at, 1);
      });
      // AND THE REST OF THE BUILDING: the storey's floor, the slab, the
      // footing lines and the roof. Each carries the list it went into, so
      // this branch needs to know nothing about what any of them IS.
      (step.items || []).forEach(({ list, item }) => {
        const at = list.indexOf(item);
        if (at >= 0) list.splice(at, 1);
      });
      // And none of it stays selected: a line a DXF brought in, gone again,
      // is not a selection.
      const gone = new Set((step.items || []).map(({ item }) => item));
      if (gone.size) setSelection(selection.filter(entry => !gone.has(entry.item)));
      // AND WHAT THE PRESS TOOK OUT GOES BACK IN. Removing what a press
      // added is only half an undo when the press also replaced something:
      // AUTO DIMS sweeps a level's previous auto strings before laying
      // fresh ones, and without this the drafter would end with neither.
      (step.restored || []).forEach(({ list, items }) => {
        items.forEach(item => { if (!list.includes(item)) list.push(item); });
      });
    } else if (step.kind === 'add') {
      if (typeof step.handOver === 'function') step.handOver();
      const at = drawing.walls.indexOf(step.wall);
      if (at >= 0) drawing.walls.splice(at, 1);
      setSelection(selection.filter(entry => entry.item !== step.wall));
      // AND RETIRE THE CORNERS IT INTRODUCED, or the pool keeps a phantom
      // the next drawn wall snaps to — a corner belonging to a wall that no
      // longer exists, invisible and magnetic.
      retirePoolCorners([step.wall.start, step.wall.end]);
    } else if (step.kind === 'remove') {
      drawing.walls.splice(Math.min(step.index, drawing.walls.length), 0, step.wall);
      // The dependents come back BY VALUE into the same raw arrays the
      // cascade took them out of. They were never normalised on the way in
      // (this page rides them through on the ...parsed spread), so putting
      // the same objects back is the only restoration that is exact.
      step.deps.forEach(d => { if (Array.isArray(d.list)) d.list.splice(Math.min(d.index, d.list.length), 0, d.item); });
      // AND THE FIXTURES IT KEPT GO BACK ON IT.
      (step.freed || []).forEach(({ item, before }) => {
        Object.keys(item).forEach(key => { if (!(key in before)) delete item[key]; });
        Object.assign(item, before);
      });
      // AND THE CORNERS GO BACK IN THE POOL. The restored wall already holds
      // these objects — identity on the wall survives the round trip — but
      // the pool is what the NEXT drawn endpoint searches. Leave them out
      // and a wall drawn onto the restored free end mints a fresh object at
      // the same coordinates instead of joining: every number right, the
      // drawing right, and the mitre silently gone. That is the same class
      // as the pooling mutation this rung's specs already caught, arriving
      // through undo instead of through create.
      (step.retired || []).forEach(corner => {
        if (!vertexPool.includes(corner)) vertexPool.push(corner);
      });
    }
    // AN UNDO IS AN EDIT TOO. The drawing on screen no longer matches the
    // file — going back to where you started is only free if you never
    // saved the trip out.
    markDirty();
    // AND THE RAILS ARE PART OF THE DRAWING ON SCREEN. Until the CUT tool
    // there was no undoable thing with a row of its own — a wall, a column
    // and a beam all live on the canvas, so paint() alone put the page
    // back. A section has a row in SECTIONS, and undo without this line
    // took the cut out of the record and left its row sitting there: press
    // it and the page looks for a cut that is gone. The rebuild is the same
    // one every commit already runs, and it is a no-op for the kinds that
    // touch nothing but the canvas.
    buildChrome();
    paint();
    return true;
  };
  window.addEventListener('resize', resize);

  // ── AND A RAIL THAT CHANGES SHAPE IS A STALE DRAWING ──────────────────────
  //
  // The elevation painter is handed the furniture's MEASURED boxes
  // (furnitureMargins, above), so what it draws is only right for the
  // furniture that was on screen when it ran. Boot is where that bites: the
  // first paint happens before the shell has laid the rails out, so it
  // measured nothing and
  // `?view=cut:E4&left=1&right=1` opened on an elevation drawn at full width
  // with both panels sitting on it. Measured at 1366px: building 128..1277,
  // under a left rail ending at 221 and a right one starting at 1040. Toggling
  // a rail repainted it at 251..1009 -- clear of both -- which is what said the
  // arithmetic was right and only its timing was wrong.
  //
  // AN OBSERVER RATHER THAN ONE MORE paint() AFTER BOOT, because the widths
  // move for more reasons than opening and closing: the right rail is
  // shrink-to-fit under its 277px bound, so switching panes inside it resizes
  // it with nothing toggled at all. The rule this states is the general one --
  // when the furniture over the canvas changes shape, what was painted under
  // it is out of date.
  if (window.ResizeObserver) {
    // AGAINST THE PAINT, NOT AGAINST THE LAST FIRE. An observer fires once per
    // element the moment it is attached, so a version of this that skipped its
    // own first callback was betting that the rails are not laid out yet when
    // it runs -- and if that bet ever lost, it would swallow the one fire that
    // fixes the boot paint and bring the whole defect back. Comparing against
    // what the drawing on screen was PAINTED for needs no such bet: a fire
    // that agrees with it repaints nothing whenever it happens, and one that
    // disagrees repaints however early it comes.
    const railsChanged = new ResizeObserver(() => {
      // Only a cut view reads the rails; a plan is painted the same at any
      // rail width, so this has nothing to say about it.
      if (!drawing || !activeCut()) return;
      if (railKey(furnitureMargins()) === paintedForRails) return;
      paint();
    });
    // AND THE FOOT BAR WITH THEM. It is the same claim on the canvas and the
    // same staleness: the bar is laid out after the first paint too, and its
    // height moves with `env(safe-area-inset-bottom)` -- which is zero on a
    // desktop and not on the iPad this page is drawn on.
    ['#left-rail', '#right-rail', '#house-strip'].forEach(sel => {
      const rail = document.querySelector(sel);
      if (rail) railsChanged.observe(rail);
    });
  }

