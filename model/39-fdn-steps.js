// MODEL.html's page script, part 39: STEPPED FOUNDATION WALLS.
//
// jb, 21 Dec 2026: "later i will need to add stepped down foundation wall
// for walkout siteplan"; "i will want to mark on the foundation where the
// steps down will be myself so i can be precise where they are located";
// "sometimes the top will stay at the regular foundation height before
// dropping so the top and bottom of the stepped foundation walls will need
// to have two entry options one for each in properties"; "a typical step
// down is 2ft down (every 4ft min. usually every 4ft) but sometimes only go
// 1ft down or 1'6 etc."
//
// And where: "if there is a 2ft corner form peice and then a 4ft straight
// form peice we should suggest to the user where good locations for the
// steps will be (maybe a red line at that location going across the top of
// the foudnation wall that the user can click on on or other side of the
// line to specify which direction it will step (up or down)" -- "allow the
// user to shift these 'red lines' ... maybe have it available to move by a
// foot easily, or another method if they need to move it by inches" --
// "usually concrete formwork is better by the ft". His pick: 4"x4" inside
// corners and 2'-0" panels, the first step 3'-0" back from the outside
// corner and every 4'-0" after.
//
// HOW IT WORKS. Pick a foundation wall on FOUNDATION; OBJ / PROP has STEP
// LINES. Pressed, red lines cross the straight run the wall is part of at
// every form joint (1'-0", 3'-0", 5'-0" ... from each corner), bright where
// a step is suggested (3'-0", 7'-0", 11'-0" ...), faint elsewhere. Click
// just to one side of a line: the wall is cut there (if it is not already)
// and THAT side's top steps 2'-0" under the other side's. A cut already made
// is a dark handle: drag it along the wall and it moves a foot at a time
// (Shift held, free). Each piece then has TOP DOWN and BOTTOM DOWN in
// OBJ / PROP, typed to the inch. ENTER, Esc or the chip again ends it.
//
// footing-outline.js holds what a stepped wall is (STEPPED FOUNDATION): the
// run, the joints, the drops, the step marks the plan and the sheet write.
//
// Loaded after part 38 and sharing the page's scope: drawing, selection,
// setSelection, canvas, ctx, toS, toWorld, view, skin, undoStack,
// markDirty, paint, sayOnStrip, showSelectionProps, activeViewId,
// activeLevelId, breakBoneAt, shiftWallHosted, boneGainsPoint,
// retirePoolCorners.

(() => {
  const FO = () => window.DraftFootingOutline;
  const stepFtIn = feet => {
    const F = window.DraftFormatters;
    const s = F?.formatArchitecturalInches ? F.formatArchitecturalInches(Math.abs(feet) * 12) : `${Math.abs(feet)}'`;
    return feet < 0 ? `-${s}` : s;
  };
  const state = { on: false, wall: null, drag: null, hover: null };
  const LINE_PX = 10;          // how near a press must be to a red line
  const HANDLE_PX = 9;         // ... or to a cut already made
  const MIN_PIECE_FT = 0.5;    // a joint dragged stops this short of the next
  const BEAM_DEPTH_FT = 2;     // a new grade beam piece: jb's 2'-0" minimum

  const isFdnWall = w => !!(w && w.start && w.end && (w.view || 'plan') === 'foundation'
    && w.body !== 'garage' && FO()?.isFooted?.({ ...w, fdnStep: true, fdnHung: false }));
  const regularTop = () => FO()?.regularPourFt(drawing?.levelAssemblies, 1) ?? 8;
  const live = w => !!(w && (drawing?.walls || []).includes(w));
  const runOf = w => (live(w) ? FO()?.stepRun(drawing.walls || [], w) : null);
  const onFoundation = () => typeof activeViewId === 'function' && activeViewId() === 'foundation';

  // ── STEP LINES ON / OFF ──────────────────────────────────────────────
  const syncChip = () => {
    document.querySelectorAll('[data-fdn-step-lines]').forEach(b => b.setAttribute('aria-pressed', String(state.on)));
    canvas.setAttribute('data-fdn-step-mode', state.on ? '1' : '0');
  };
  const startLines = wall => {
    if (!isFdnWall(wall)) return;
    state.on = true; state.wall = wall; state.drag = null; state.hover = null;
    syncChip();
    sayOnStrip('STEP LINES: click just to one side of a red line and that side steps down 2\'-0". Drag a dark handle to move a step a foot at a time. ENTER or Esc ends it.');
    paint();
  };
  const end = () => {
    if (!state.on) return false;
    state.on = false; state.wall = null; state.drag = null; state.hover = null;
    syncChip();
    sayOnStrip('');
    paint();
    return true;
  };

  // ── WHAT IS UNDER THE PRESS ──────────────────────────────────────────
  // The run, where along it (t from the run's start) and how far off its
  // line, in feet; null when the press is off the wall and its footing.
  const probe = world => {
    const run = runOf(state.wall);
    if (!run) return null;
    const s = run.sOf(world);
    const off = (world.x - run.origin.x) * run.n.x + (world.z - run.origin.z) * run.n.z;
    const reachFt = 2 + LINE_PX / (view.scale || 1);
    if (Math.abs(off) > reachFt || s < run.s0 - 0.5 || s > run.s1 + 0.5) return { run, t: s - run.s0, off: false };
    return { run, t: s - run.s0, off: true };
  };
  const joints = run => run.pieces.slice(0, -1).map((p, i) => ({ t: p.b - run.s0, a: p, b: run.pieces[i + 1] }));
  const nearestJoint = (run, t) => {
    const tol = HANDLE_PX / (view.scale || 1);
    let best = null;
    joints(run).forEach(j => { if (Math.abs(j.t - t) <= tol && (!best || Math.abs(j.t - t) < Math.abs(best.t - t))) best = j; });
    return best;
  };
  const nearestLine = (run, t) => {
    const tol = LINE_PX / (view.scale || 1);
    let best = null;
    FO().stepLines(run).forEach(l => { if (Math.abs(l.t - t) <= tol && (!best || Math.abs(l.t - t) < Math.abs(best.t - t))) best = l; });
    return best;
  };
  // The piece of the run covering t (feet from the run's start).
  const pieceAt = (run, t) => run.pieces.find(p => p.a - run.s0 < t && p.b - run.s0 > t) || null;

  // ── A STEP AT A LINE ─────────────────────────────────────────────────
  // Cut at the line unless a joint is already there, then the piece on the
  // clicked side tops out 2'-0" under the piece on the other side (or under
  // the regular pour at a run's end). Clicked again it stays 2'-0" under;
  // clicked on the other side, the step turns round. One UNDO.
  const stepAt = (run, lineT, side) => {
    const before = run.pieces.map(p => ({ w: p.wall, top: p.wall.topHeight, base: p.wall.baseHeight, step: p.wall.fdnStep }));
    const outlines = [...(drawing.outlines || []), ...(drawing.boneyardOutlines || [])]
      .map(o => ({ o, points: (o.points || []).map(pt => ({ ...pt })) }));
    const cut = pieceAt(run, lineT);
    let tail = null, end0 = null, handOver = null, cutWall = null;
    if (cut && lineT - (cut.a - run.s0) > 0.05 && (cut.b - run.s0) - lineT > 0.05) {
      cutWall = cut.wall;
      end0 = cutWall.end;
      tail = breakBoneAt(cutWall, run.point(run.s0 + lineT));
      // breakBoneAt's own UNDO is folded into this one.
      handOver = undoStack.pop()?.handOver;
    }
    const now = FO().stepRun(drawing.walls || [], state.wall && live(state.wall) ? state.wall : cutWall);
    if (!now) return null;
    now.pieces.forEach(p => { p.wall.fdnStep = true; });
    const mine = pieceAt(now, lineT + side * 0.05);
    const other = pieceAt(now, lineT - side * 0.05);
    if (!mine) return null;
    const reg = regularTop();
    const otherTop = other ? Math.min(Number(other.wall.topHeight) || reg, reg) : reg;
    const base = Number(mine.wall.baseHeight) || 0;
    mine.wall.topHeight = Math.max(base + 1, otherTop - FO().STEP_FORM.dropFt);
    undoStack.push({ kind: 'node', undo: () => {
      before.forEach(b => {
        b.w.topHeight = b.top; b.w.baseHeight = b.base;
        if (b.step) b.w.fdnStep = true; else delete b.w.fdnStep;
      });
      if (tail) {
        if (typeof handOver === 'function') handOver();
        const k = drawing.walls.indexOf(tail);
        if (k >= 0) drawing.walls.splice(k, 1);
        cutWall.end = end0;
        outlines.forEach(b => { b.o.points = b.points; });
        retirePoolCorners([tail.start]);
      }
    } });
    markDirty();
    return mine.wall;
  };

  // ── A JOINT DRAGGED ALONG THE WALL ───────────────────────────────────
  // The two pieces share the corner (breakBoneAt's pool vertex), so moving
  // it moves both; what rides the far piece keeps its place.
  const sharedVertex = j => {
    const a = j.a.wall, b = j.b.wall;
    for (const v of [a.start, a.end]) if (v === b.start || v === b.end) return v;
    return null;
  };
  const dragJointTo = (world, free) => {
    const d = state.drag;
    const run = d.run;
    let t = run.sOf(world) - run.s0;
    if (!free) t = d.t0 + Math.round(t - d.t0);       // a foot at a time
    t = Math.max(d.lo + MIN_PIECE_FT, Math.min(d.hi - MIN_PIECE_FT, t));
    const p = run.point(run.s0 + t);
    d.vertex.x = p.x; d.vertex.z = p.z;
    d.t = t;
  };
  const finishDrag = () => {
    const d = state.drag;
    state.drag = null;
    if (!d) return;
    const moved = d.t - d.t0;
    if (Math.abs(moved) < 1e-6) { paint(); return; }
    // What hangs on a piece is measured from its start: a piece whose start
    // is the moved corner has its windows and finishes measured again, so
    // they stay where they stood.
    const hostUndos = [d.near, d.far].filter(w => w && w.start === d.vertex && typeof shiftWallHosted === 'function')
      .map(w => {
        const len = Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z) || 1;
        const dir = ((w.end.x - w.start.x) * d.run.u.x + (w.end.z - w.start.z) * d.run.u.z) / len;
        return shiftWallHosted(w, moved * dir);
      });
    const from = { x: d.x0, z: d.z0 }, v = d.vertex;
    undoStack.push({ kind: 'node', undo: () => {
      v.x = from.x; v.z = from.z;
      hostUndos.forEach(u => { if (typeof u === 'function') u(); });
    } });
    markDirty();
    sayOnStrip(`STEP moved to ${stepFtIn(Math.min(d.t, d.run.len - d.t))} from the corner. UNDO puts it back.`);
    setSelection([...selection]);
    paint();
  };

  // ── PRESSES WHILE STEP LINES ARE UP ──────────────────────────────────
  canvas.addEventListener('pointerdown', event => {
    if (!state.on || event.button !== 0) return;
    if (!live(state.wall) || !onFoundation()) { end(); return; }
    const r = canvas.getBoundingClientRect();
    const world = toWorld(event.clientX - r.left, event.clientY - r.top);
    const hit = probe(world);
    if (!hit || !hit.off) { end(); return; }   // off the wall: the press is the page's
    event.stopImmediatePropagation();
    event.preventDefault();
    const { run, t } = hit;
    const joint = nearestJoint(run, t);
    if (joint) {
      const vertex = sharedVertex(joint);
      if (!vertex) return;
      const js = joints(run);
      const i = js.findIndex(j => Math.abs(j.t - joint.t) < 1e-6);
      const far = joint.b.wall;
      state.drag = { run, vertex, t0: joint.t, t: joint.t, x0: vertex.x, z0: vertex.z,
        lo: i > 0 ? js[i - 1].t : 0, hi: i < js.length - 1 ? js[i + 1].t : run.len,
        near: joint.a.wall, far };
      try { canvas.setPointerCapture(event.pointerId); } catch (e) { /* not captured */ }
      return;
    }
    const line = nearestLine(run, t);
    if (!line) { sayOnStrip('STEP LINES: click just to one side of a red line.'); return; }
    const side = t >= line.t ? 1 : -1;
    const piece = stepAt(run, line.t, side);
    if (!piece) return;
    state.wall = piece;
    setSelection([{ type: 'wall', item: piece }]);
    sayOnStrip(`STEP: this side down ${stepFtIn(FO().STEP_FORM.dropFt)} at ${stepFtIn(line.k)} from the corner. TOP DOWN / BOTTOM DOWN in OBJ / PROP set it exactly. UNDO takes it back.`);
    paint();
  }, true);
  canvas.addEventListener('pointermove', event => {
    if (!state.on) return;
    const r = canvas.getBoundingClientRect();
    const world = toWorld(event.clientX - r.left, event.clientY - r.top);
    if (state.drag) {
      event.stopImmediatePropagation();
      dragJointTo(world, event.shiftKey);
      paint();
      return;
    }
    const hit = probe(world);
    const was = JSON.stringify(state.hover);
    state.hover = null;
    if (hit && hit.off) {
      const joint = nearestJoint(hit.run, hit.t);
      const line = joint ? null : nearestLine(hit.run, hit.t);
      if (joint) state.hover = { joint: joint.t };
      else if (line) state.hover = { line: line.t, side: hit.t >= line.t ? 1 : -1 };
    }
    canvas.style.cursor = state.hover?.joint != null ? 'ew-resize' : state.hover ? 'pointer' : '';
    if (JSON.stringify(state.hover) !== was) paint();
  }, true);
  canvas.addEventListener('pointerup', event => {
    if (!state.on || !state.drag) return;
    event.stopImmediatePropagation();
    finishDrag();
  }, true);
  document.addEventListener('keydown', event => {
    if (!state.on) return;
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    if (event.target?.closest?.('input, textarea, select')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    end();
  }, true);

  // ── THE RED LINES ────────────────────────────────────────────────────
  const paintStepLines = c => {
    if (!state.on) return;
    if (!live(state.wall) || !onFoundation()) { state.on = false; syncChip(); return; }
    const run = runOf(state.wall);
    if (!run) return;
    const red = '#d0312d';
    const across = (t, outFt, inFt) => {
      const p = run.point(run.s0 + t);
      return [toS({ x: p.x + run.n.x * outFt, z: p.z + run.n.z * outFt }), toS({ x: p.x - run.n.x * inFt, z: p.z - run.n.z * inFt })];
    };
    c.save();
    // The side a click would step, washed.
    if (state.hover && state.hover.line != null) {
      const t = state.hover.line, side = state.hover.side;
      const js = joints(run).map(j => j.t);
      const stopAt = side > 0 ? Math.min(run.len, ...js.filter(x => x > t + 0.05)) : Math.max(0, ...js.filter(x => x < t - 0.05));
      const a = across(t, 1.6, 1.6), b = across(stopAt, 1.6, 1.6);
      c.fillStyle = 'rgba(208, 49, 45, 0.14)';
      c.beginPath();
      c.moveTo(a[0].x, a[0].y); c.lineTo(b[0].x, b[0].y); c.lineTo(b[1].x, b[1].y); c.lineTo(a[1].x, a[1].y);
      c.closePath(); c.fill();
    }
    FO().stepLines(run).forEach(l => {
      const [a, b] = across(l.t, 1.6, 1.6);
      const hot = state.hover && state.hover.line != null && Math.abs(state.hover.line - l.t) < 1e-6;
      c.strokeStyle = red;
      c.globalAlpha = l.suggested || hot ? 1 : 0.35;
      c.lineWidth = l.suggested || hot ? 2 : 1;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    });
    c.globalAlpha = 1;
    // The cuts already made: dark handles to drag.
    joints(run).forEach(j => {
      const [a, b] = across(j.t, 2, 2);
      const hot = state.hover && state.hover.joint != null && Math.abs(state.hover.joint - j.t) < 1e-6;
      c.strokeStyle = hot ? red : (skin['ink-primary'] || '#1d1f20');
      c.lineWidth = 3;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      [a, b].forEach(q => { c.fillStyle = c.strokeStyle; c.fillRect(q.x - 3, q.y - 3, 6, 6); });
    });
    if (state.drag) {
      const p = run.point(run.s0 + state.drag.t);
      const s = toS(p);
      const k = Math.min(state.drag.t, run.len - state.drag.t);
      c.font = "600 11px 'Barlow Condensed', system-ui, sans-serif";
      c.fillStyle = red;
      c.textAlign = 'left';
      c.fillText(`${stepFtIn(k)} FROM CORNER`, s.x + 10, s.y - 10);
    }
    c.restore();
    canvas.setAttribute('data-fdn-step-line-count', String(FO().stepLines(run).length));
  };

  // ── OBJ / PROP ───────────────────────────────────────────────────────
  const stepRow = (label, ...kids) => {
    const r = document.createElement('div');
    r.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    r.append(name, ...kids);
    return r;
  };
  const stepHelp = text => {
    const d = document.createElement('div');
    d.className = 'sel-help';
    d.textContent = text;
    return d;
  };
  // A height box: feet first like every other (2, 1-6, 18"), a minus for up.
  const dropBox = (label, valueFt, key, commit) => {
    const F = window.DraftFormatters;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'prop-field';
    input.dataset.fdnStepDrop = key;
    input.setAttribute('aria-label', label);
    const shown = () => stepFtIn(valueFt);
    input.value = shown();
    const apply = () => {
      if (input.value.trim() === shown()) return;
      const parsed = F.parseArchitecturalLength(input.value);
      if (!parsed.ok) { sayOnStrip(parsed.error); input.value = shown(); return; }
      const refusal = commit(parsed.inches / 12);
      if (refusal) { sayOnStrip(refusal); input.value = shown(); return; }
      showSelectionProps();
      paint();
    };
    input.addEventListener('blur', apply);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    return stepRow(label, input);
  };
  const stepPanelNodes = walls => {
    if (!Array.isArray(walls) || walls.length !== 1 || !isFdnWall(walls[0])) return [];
    const wall = walls[0];
    const out = [];
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'sel-chip';
    chip.textContent = 'STEP LINES';
    chip.dataset.fdnStepLines = '';
    chip.title = 'Red lines across this wall where the forms break: click to one side of one to step that side down';
    chip.setAttribute('aria-pressed', String(state.on && runOf(state.wall)?.pieces.some(p => p.wall === wall)));
    chip.addEventListener('click', () => { if (state.on) end(); else startLines(wall); });
    const chips = document.createElement('div');
    chips.className = 'chip-row';
    chips.append(chip);
    out.push(stepRow('STEPPED FDN', chips));
    // ANY FOUNDATION WALL TAKES THE BOXES (jb, 21 Dec 2026: "sometimes at
    // the back it will be stepped down all the way across"): a whole wall
    // drops without a step line, and becomes a step piece as it does.
    const reg = regularTop();
    const d = FO().pieceDrops(wall, reg);
    const hung = wall.fdnStep === true && wall.fdnHung === true;
    const asStep = patch => applyToWalls([wall], { fdnStep: true, ...patch });
    out.push(dropBox('TOP DOWN', d.top, 'top', feet => {
      const top = reg - feet;
      const base = Number(wall.baseHeight) || 0;
      // A grade beam keeps its depth: its bottom goes down with its top.
      if (hung) {
        const depth = (Number(wall.topHeight) || reg) - base;
        asStep({ topHeight: top, baseHeight: top - depth });
        return null;
      }
      if (!(top - base >= 1)) return `The top would be under a foot over its bottom (${stepFtIn(top - base)}).`;
      asStep({ topHeight: top });
      return null;
    }));
    if (hung) {
      const depth = (Number(wall.topHeight) || reg) - (Number(wall.baseHeight) || 0);
      out.push(dropBox('BEAM DEPTH', depth, 'depth', feet => {
        if (!(feet >= 1)) return 'A grade beam is at least a foot deep.';
        asStep({ baseHeight: (Number(wall.topHeight) || reg) - feet });
        return null;
      }));
    } else {
      out.push(dropBox('BOTTOM DOWN', d.bottom, 'bottom', feet => {
        const base = -feet;
        const top = Number(wall.topHeight) || reg;
        if (!(top - base >= 1)) return `The bottom would be under a foot below its top (${stepFtIn(top - base)}).`;
        asStep({ baseHeight: base });
        return null;
      }));
    }
    // GRADE BEAM ON PILES (jb, 21 Dec 2026: "a 2ft deep grade beam - min but
    // sometimes deeper.. with piles every so often"): the piece hangs, no
    // footing, 2'-0" deep under its top. The piles are placed as posts with
    // PILE footings, as on any grade beam.
    const beam = document.createElement('button');
    beam.type = 'button';
    beam.className = 'sel-chip';
    beam.textContent = 'GRADE BEAM ON PILES';
    beam.dataset.fdnGradeBeam = '';
    beam.setAttribute('aria-pressed', String(hung));
    beam.title = 'This piece hangs on piles with no footing (place the piles as posts with a PILE footing)';
    beam.addEventListener('click', () => {
      const top = Number(wall.topHeight) || reg;
      if (hung) {
        applyToWalls([wall], { fdnHung: undefined, baseHeight: 0 });
        delete wall.fdnHung;
      } else {
        asStep({ fdnHung: true, baseHeight: top - BEAM_DEPTH_FT });
      }
      showSelectionProps();
      paint();
    });
    const beamRow = document.createElement('div');
    beamRow.className = 'chip-row';
    beamRow.append(beam);
    out.push(stepRow('', beamRow));
    out.push(stepHelp(hung
      ? 'GRADE BEAM: HANGS ON THE PILES UNDER IT, NO FOOTING. TOP DOWN MOVES THE WHOLE BEAM. PLACE THE PILES AS POSTS WITH A PILE FOOTING.'
      : 'DOWN FROM THE REGULAR FOUNDATION: TOP OF CONCRETE AND BOTTOM (TOP OF FOOTING). A MINUS GOES UP. THE FOOTING STEPS WITH THE BOTTOM.'));
    return out;
  };

  window.ModelFdnSteps = Object.freeze({ panelNodes: stepPanelNodes, paint: paintStepLines, start: startLines, end, isOn: () => state.on,
    // For a spec: the run of a wall and its lines, as the tool sees them.
    runOf, lines: w => { const r = runOf(w); return r ? FO().stepLines(r) : []; }, stepAt: (w, t, side) => {
      const r = runOf(w); if (!r) return null;
      state.wall = w;
      return stepAt(r, t, side);
    } });
})();
