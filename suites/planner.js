// SUITE PLANNER, the page: open a building, draw its floors, light up types.
//
// jb, 17 Dec 2026 (see suite-plan.js for the whole ask). Stage 1 of three:
// the floors one above the other, the suite types with their counts and
// colours, FULL SCREEN on one floor, OPEN / SAVE .DRAFT and OPEN IN 3D.
// Moving suites (stage 2) and dropping them in from the menu (stage 3) come
// next; nothing on this page changes the drawing yet.
//
// "MAKE THIS ONE REALLY SIMPLISTIC ... SO IT OPERATES QUICKLY AND WON'T STALL
// OR BE CHOPPY" (jb). So: everything about the drawing is worked out ONCE,
// when the file opens (DraftSuitePlan.read) -- the floors, every suite's
// rectangle and wall blocks, the counts. A frame only fills those shapes, and
// a frame is only drawn when something changed, at most once per screen
// refresh. Nothing is drawn for a suite off the screen.
(() => {
  const SP = window.DraftSuitePlan;
  const $ = id => document.getElementById(id);

  // ONE COLOUR PER TYPE, lit. Picked to stay apart from each other and from
  // the black of the shell; a type keeps its colour while the file is open.
  const TYPE_COLOURS = ['#e8590c', '#2f9e44', '#7048e8', '#1098ad', '#d6336c', '#c08000', '#1971c2', '#5c940d', '#ae3ec9', '#0b7285'];
  const PLAIN = { fill: '#f4f6f8', wall: '#8a96a3', edge: '#9aa5b1' };
  const SHELL_INK = '#111';

  const state = {
    saved: null, name: '', plan: null,
    lit: new Set(),           // suite types lit up
    colour: new Map(),        // type -> colour
    one: null,                // the floor in FULL SCREEN, or null for all
    cam: { x: 0, z: 0, ppf: 4 },
    panes: [],                // { levelId, name, el, canvas, ctx }
    frameQueued: false,
    flash: null,              // { levelId, box, until } -- a FIND
    sel: new Set(),           // suite ids picked
    drag: null,               // { ids, axis, range, t } while a slide is under way
    undo: [],                 // { kind: 'move', places } | { kind: 'remove', removed }
    unsaved: false,
    shellBoxes: new Map(),    // levelId -> the shell's wall blocks, as boxes
    areaArmed: null,          // an area name waiting for a tap on a floor
    areaSel: null,            // the note id of the area picked
    areaDrag: null,           // { id, levelId, at } while an area is dragged
    selLevel: null,           // the floor the picked suite was tapped on
    copied: null,             // { id, levelId, type } -- COPY's suite
    pasteArmed: false,        // PASTE pressed, waiting for a tap on a floor
  };
  const SELECT_INK = '#f0b429';
  const LOCK_INK = '#3d4753';

  const setStatus = (text, warn = false) => {
    const el = $('status');
    el.textContent = text;
    el.classList.toggle('warn', Boolean(warn));
  };

  // ── DRAWING ──────────────────────────────────────────────────────────────

  const redraw = () => {
    if (state.frameQueued) return;
    state.frameQueued = true;
    requestAnimationFrame(() => { state.frameQueued = false; paintAll(); });
  };

  const sizeCanvas = pane => {
    const dpr = window.devicePixelRatio || 1;
    const box = pane.el.getBoundingClientRect();
    const w = Math.max(1, Math.round(box.width * dpr)), h = Math.max(1, Math.round(box.height * dpr));
    if (pane.canvas.width !== w || pane.canvas.height !== h) { pane.canvas.width = w; pane.canvas.height = h; }
    return { w: box.width, h: box.height, dpr };
  };

  // Plan feet to the pane's CSS pixels: x across, z down, as MODEL draws it.
  const toS = (pane, p) => ({
    x: pane.w / 2 + (p.x - state.cam.x) * state.cam.ppf,
    y: pane.h / 2 + (p.z - state.cam.z) * state.cam.ppf,
  });
  const toPlan = (pane, sx, sy) => ({
    x: state.cam.x + (sx - pane.w / 2) / state.cam.ppf,
    z: state.cam.z + (sy - pane.h / 2) / state.cam.ppf,
  });

  const NO_SHIFT = { x: 0, z: 0 };
  const polyPath = (ctx, pane, poly, d = NO_SHIFT) => {
    poly.forEach((p, i) => {
      const s = toS(pane, { x: p.x + d.x, z: p.z + d.z });
      if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y);
    });
    ctx.closePath();
  };
  // A suite being slid is drawn where the slide has it; the drawing itself
  // only changes when the slide is let go.
  const shiftOf = p => (!state.drag || !state.drag.ids.includes(p.id) ? NO_SHIFT
    : state.drag.free ? { x: state.drag.dx, z: state.drag.dz }
      : { x: state.drag.axis.x * state.drag.t, z: state.drag.axis.z * state.drag.t });
  const shiftedBox = p => {
    const d = shiftOf(p);
    return { x0: p.box.x0 + d.x, x1: p.box.x1 + d.x, z0: p.box.z0 + d.z, z1: p.box.z1 + d.z };
  };

  const paintPane = pane => {
    const { w, h, dpr } = sizeCanvas(pane);
    pane.w = w; pane.h = h;
    const ctx = pane.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    const plan = state.plan;
    if (!plan) return;
    const view = { ...toPlan(pane, 0, 0), x1: toPlan(pane, w, h).x, z1: toPlan(pane, w, h).z };
    const onScreen = b => b.x1 >= view.x && b.x0 <= view.x1 && b.z1 >= view.z && b.z0 <= view.z1;
    const pieces = plan.pieces.filter(p => p.levelId === pane.levelId && onScreen(shiftedBox(p)));
    const moving = p => Boolean(state.drag && state.drag.ids.includes(p.id));

    // The suites: plain first, then the lit ones, then whatever is being slid,
    // on top of everything.
    const draw = (list, lit) => {
      list.forEach(p => {
        const c = lit ? state.colour.get(p.type) : null;
        ctx.beginPath();
        polyPath(ctx, pane, p.rect, shiftOf(p));
        ctx.fillStyle = lit ? `${c}38` : PLAIN.fill;
        ctx.fill();
      });
      // Each type's walls in one fill: one path per colour, not per wall.
      const byColour = new Map();
      list.forEach(p => {
        const c = lit ? state.colour.get(p.type) : PLAIN.wall;
        if (!byColour.has(c)) byColour.set(c, []);
        byColour.get(c).push(p);
      });
      byColour.forEach((ps, c) => {
        ctx.beginPath();
        ps.forEach(p => { const d = shiftOf(p); p.bodies.forEach(poly => polyPath(ctx, pane, poly, d)); });
        ctx.fillStyle = c;
        ctx.fill('nonzero');
      });
      list.forEach(p => {
        ctx.beginPath();
        polyPath(ctx, pane, p.rect, shiftOf(p));
        ctx.lineWidth = lit ? 2 : 1;
        ctx.strokeStyle = lit ? state.colour.get(p.type) : PLAIN.edge;
        ctx.stroke();
      });
    };
    const still = pieces.filter(p => !moving(p));
    draw(still.filter(p => !state.lit.has(p.type)), false);
    draw(still.filter(p => state.lit.has(p.type)), true);
    draw(pieces.filter(p => moving(p) && !state.lit.has(p.type)), false);
    draw(pieces.filter(p => moving(p) && state.lit.has(p.type)), true);

    // The shell's walls, black, over the suites: a suite's outside wall
    // lines up with the shell's and the shell is what is built.
    ctx.beginPath();
    (pane.shell || []).forEach(poly => polyPath(ctx, pane, poly));
    ctx.fillStyle = SHELL_INK;
    ctx.fill('nonzero');

    // The picked suites: a thick yellow edge, ROUGH 3D's lit colour.
    pieces.filter(p => state.sel.has(p.id)).forEach(p => {
      ctx.beginPath();
      polyPath(ctx, pane, p.rect, shiftOf(p));
      ctx.lineWidth = 4;
      ctx.strokeStyle = SELECT_INK;
      ctx.stroke();
    });

    // The names, where a suite is big enough on screen to hold one.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    pieces.forEach(p => {
      const sb = shiftedBox(p);
      const a = toS(pane, { x: sb.x0, z: sb.z0 }), b = toS(pane, { x: sb.x1, z: sb.z1 });
      const across = Math.min(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      if (across < 26) return;
      const px = Math.max(11, Math.min(22, across / 4));
      const lit = state.lit.has(p.type);
      ctx.font = `${lit ? 700 : 600} ${px}px "Barlow Condensed", system-ui, sans-serif`;
      ctx.fillStyle = lit ? state.colour.get(p.type) : '#5b6673';
      ctx.fillText(p.type, (a.x + b.x) / 2, (a.y + b.y) / 2);
    });

    // A LOCKED suite: a small padlock in its corner.
    pieces.filter(p => p.locked).forEach(p => {
      const sb = shiftedBox(p);
      const a = toS(pane, { x: sb.x1, z: sb.z0 }), b = toS(pane, { x: sb.x0, z: sb.z1 });
      const x = Math.max(a.x, b.x) - 14, y = Math.min(a.y, b.y) + 8;
      if (Math.abs(a.x - b.x) < 30 || Math.abs(a.y - b.y) < 30) return;
      ctx.beginPath();
      ctx.arc(x + 4, y + 5, 3.2, Math.PI, 0);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = LOCK_INK;
      ctx.stroke();
      ctx.fillStyle = LOCK_INK;
      ctx.fillRect(x, y + 5, 8, 7);
    });

    // A BUILDING's name (a PHASE brought in whole) over its walls' top edge.
    ctx.font = '700 15px "Barlow Condensed", system-ui, sans-serif';
    ctx.textBaseline = 'bottom';
    (pane.buildings || []).forEach(bd => {
      if (!onScreen(bd.box)) return;
      const a = toS(pane, { x: bd.box.x0, z: bd.box.z0 }), b = toS(pane, { x: bd.box.x1, z: bd.box.z1 });
      const locked = state.plan.buildings.find(x => x.id === bd.id);
      ctx.fillStyle = '#3d4753';
      ctx.fillText(`${bd.name}${locked && (locked.locked || locked.lockedAbove) ? ' · LOCKED' : ''}`, (a.x + b.x) / 2, Math.min(a.y, b.y) - 4);
    });
    ctx.textBaseline = 'middle';

    // A stacked suite: a red count on it, so the copy nobody can see is seen.
    (pane.stacked || []).forEach(g => {
      const p = plan.pieces.find(q => q.id === g.ids[0] && q.levelId === pane.levelId);
      if (!p || !onScreen(p.box)) return;
      const c = toS(pane, { x: (p.box.x0 + p.box.x1) / 2, z: (p.box.z0 + p.box.z1) / 2 });
      ctx.beginPath();
      ctx.arc(c.x, c.y + 20, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#d63230';
      ctx.fill();
      ctx.font = '700 13px "Barlow Condensed", system-ui, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(`×${g.count}`, c.x, c.y + 20);
    });

    // THE AREAS, over everything: a dark label for each this program placed,
    // a pale one for a note the drafter wrote (shown, not touched). Their
    // boxes are kept for the press that picks or drags one.
    pane.areaHits = [];
    const areas = SP.areasOf(state.saved, [pane.levelId]);
    const px = Math.max(11, Math.min(18, state.cam.ppf * 1.4));
    ctx.font = `700 ${px}px "Barlow Condensed", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    areas.forEach(a => {
      const where = state.areaDrag && state.areaDrag.id === a.id ? state.areaDrag.at : a.at;
      const s = toS(pane, where);
      const w = ctx.measureText(a.body).width + px * 1.2, h = px * 1.7;
      const box = { x0: s.x - w / 2, y0: s.y - h / 2, x1: s.x + w / 2, y1: s.y + h / 2 };
      if (box.x1 < 0 || box.x0 > pane.w || box.y1 < 0 || box.y0 > pane.h) return;
      ctx.beginPath();
      ctx.rect(box.x0, box.y0, w, h);
      ctx.fillStyle = a.mine ? 'rgba(15,42,74,0.92)' : 'rgba(255,255,255,0.92)';
      ctx.fill();
      ctx.lineWidth = state.areaSel === a.id ? 4 : 1;
      ctx.strokeStyle = state.areaSel === a.id ? SELECT_INK : (a.mine ? '#0b1f38' : '#9aa5b1');
      ctx.stroke();
      ctx.fillStyle = a.mine ? '#f2f5f9' : '#34506f';
      ctx.fillText(a.body, s.x, s.y + 1);
      pane.areaHits.push({ id: a.id, mine: a.mine, box });
    });

    // FIND: a yellow ring round what was asked for, for a moment.
    if (state.flash && state.flash.levelId === pane.levelId && performance.now() < state.flash.until) {
      const a = toS(pane, { x: state.flash.box.x0, z: state.flash.box.z0 });
      const b = toS(pane, { x: state.flash.box.x1, z: state.flash.box.z1 });
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#f0b429';
      ctx.strokeRect(a.x - 6, a.y - 6, b.x - a.x + 12, b.y - a.y + 12);
    }
  };

  const paintAll = () => {
    state.panes.forEach(pane => {
      if (state.one != null && pane.levelId !== state.one) return;
      paintPane(pane);
    });
    document.body.dataset.painted = String((Number(document.body.dataset.painted) || 0) + 1);
  };

  // ── THE CAMERA, shared by every floor so they line up one over another ──

  const visiblePane = () => state.panes.find(p => state.one == null || p.levelId === state.one);

  const fit = () => {
    const ext = state.plan?.extents;
    const pane = visiblePane();
    if (!ext || !pane) return;
    const box = pane.el.getBoundingClientRect();
    const pad = 24;
    const w = Math.max(1, ext.x1 - ext.x0), h = Math.max(1, ext.z1 - ext.z0);
    state.cam.ppf = Math.max(0.05, Math.min((box.width - pad * 2) / w, (box.height - pad * 2 - 30) / h));
    state.cam.x = (ext.x0 + ext.x1) / 2;
    state.cam.z = (ext.z0 + ext.z1) / 2 - 15 / state.cam.ppf;
    redraw();
  };

  const zoomAt = (pane, sx, sy, k) => {
    const before = toPlan(pane, sx, sy);
    state.cam.ppf = Math.max(0.05, Math.min(400, state.cam.ppf * k));
    const after = toPlan(pane, sx, sy);
    state.cam.x += before.x - after.x;
    state.cam.z += before.z - after.z;
    redraw();
  };

  // The suite under a point on a floor: the last drawn, so the top one of a
  // stack.
  const suiteAt = (pane, at) => {
    if (!state.plan) return null;
    const p = toPlan(pane, at.x, at.y);
    const hits = state.plan.pieces.filter(q => q.levelId === pane.levelId
      && p.x >= q.box.x0 && p.x <= q.box.x1 && p.z >= q.box.z0 && p.z <= q.box.z1);
    return hits[hits.length - 1] || null;
  };

  // Press on a suite and drag: it slides along its wall (stage 2). Press on
  // the floor and drag: the view moves. Two fingers pinch. A press that does
  // not move picks: a suite on its own, with SHIFT (or CTRL) one more; the
  // empty floor picks nothing.
  const DRAG_PX = 4;
  const wirePane = pane => {
    const pts = new Map();
    let pinch = null;
    let press = null;     // { at, hit, add, moved }
    const local = e => {
      const r = pane.canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    pane.canvas.addEventListener('contextmenu', e => e.preventDefault());
    pane.canvas.addEventListener('pointerdown', e => {
      pane.canvas.setPointerCapture(e.pointerId);
      const at = local(e);
      pts.set(e.pointerId, at);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
        if (state.drag) { state.drag = null; redraw(); }
        press = null;
        return;
      }
      // Only the main button (or a finger) slides a suite or an area; the
      // others pan. An area is on top of the suites, so it is asked first.
      const area = e.button === 0 && !state.areaArmed ? areaAt(pane, at) : null;
      const hit = e.button === 0 && !area && !state.areaArmed && !state.pasteArmed ? suiteAt(pane, at) : null;
      press = { at, hit, area, add: e.shiftKey || e.ctrlKey || e.metaKey, moved: false };
    });
    pane.canvas.addEventListener('pointermove', e => {
      const was = pts.get(e.pointerId);
      const now = local(e);
      if (!was) { hover(pane, now); return; }
      pts.set(e.pointerId, now);
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch.d > 0) zoomAt(pane, (a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch.d);
        pinch.d = d;
        return;
      }
      if (press && !press.moved) {
        if (Math.hypot(now.x - press.at.x, now.y - press.at.y) < DRAG_PX) return;
        press.moved = true;
        if (press.area && press.area.mine) {
          pickArea(press.area.id);
          state.areaDrag = { id: press.area.id, levelId: pane.levelId, at: null };
        } else if (press.hit && !press.add && !startSlide(press.hit)) press.dead = true;
      }
      if (press && press.dead) return;
      if (state.areaDrag) {
        // An area goes where it is put, anywhere on its floor, on the half inch.
        const p = toPlan(pane, now.x, now.y);
        state.areaDrag.at = { x: Math.round(p.x * 24) / 24, z: Math.round(p.z * 24) / 24 };
        redraw();
        return;
      }
      if (state.drag) {
        const dx = (now.x - press.at.x) / state.cam.ppf, dz = (now.y - press.at.y) / state.cam.ppf;
        const a = state.drag.axis;
        // PULLED OFF THE WALL (jb: "bring it outside the suite and just place
        // it floating in air so they can move stuff around"): more than
        // LOOSE_FT across the wall and it comes loose, to go anywhere.
        if (!state.drag.free && Math.abs(dx * -a.z + dz * a.x) > LOOSE_FT) state.drag.free = true;
        if (state.drag.free) {
          state.drag.dx = Math.round(dx * 24) / 24;
          state.drag.dz = Math.round(dz * 24) / 24;
          state.drag.pane = pane;
          setStatus('Loose — let go near an exterior wall to put it on that wall (it turns to face it), or anywhere else to park it.');
          redraw();
          return;
        }
        state.drag.t = SP.settleSlide(dx * a.x + dz * a.z, state.drag.range);
        setStatus(slideSaid());
        redraw();
        return;
      }
      state.cam.x -= (now.x - was.x) / state.cam.ppf;
      state.cam.z -= (now.y - was.y) / state.cam.ppf;
      redraw();
    });
    const up = e => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (!press || pts.size) return;
      const p = press;
      press = null;
      if (state.areaDrag) { endAreaDrag(); return; }
      if (state.drag) { endSlide(); return; }
      if (p.moved) return;
      // A tap with an area name waiting: it goes here.
      if (state.areaArmed) { placeArea(pane, p.at); return; }
      // A tap with PASTE waiting: the copy goes here.
      if (state.pasteArmed) { putDown(pane, p.at, state.copied); return; }
      if (p.area) { pickArea(p.area.mine ? p.area.id : null); if (!p.area.mine) setStatus('That note is your drafter\'s: it is shown, not moved.'); return; }
      // A tap: pick.
      pickArea(null);
      if (!p.hit) { if (!p.add) pick([]); return; }
      state.selLevel = pane.levelId;
      if (p.add) pick(state.sel.has(p.hit.id) ? [...state.sel].filter(id => id !== p.hit.id) : [...state.sel, p.hit.id]);
      else pick([p.hit.id]);
    };
    pane.canvas.addEventListener('pointerup', up);
    pane.canvas.addEventListener('pointercancel', e => {
      if (state.drag) { state.drag = null; redraw(); }
      if (state.areaDrag) { state.areaDrag = null; redraw(); }
      press = null;
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
    });
    pane.canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const at = local(e);
      zoomAt(pane, at.x, at.y, Math.pow(1.0015, -e.deltaY));
    }, { passive: false });
  };

  // Pointing at a suite names it.
  let lastHover = null;
  const hover = (pane, at) => {
    if (!state.plan) return;
    const p = toPlan(pane, at.x, at.y);
    const hit = state.plan.pieces.find(q => q.levelId === pane.levelId
      && p.x >= q.box.x0 && p.x <= q.box.x1 && p.z >= q.box.z0 && p.z <= q.box.z1);
    const key = hit ? `${hit.id}@${hit.levelId}` : null;
    if (key === lastHover) return;
    lastHover = key;
    if (hit) setStatus(`${hit.type}${hit.inside ? ` in ${hit.inside}` : ''} on ${pane.name} — ${feetIn(hit.widthFt)} × ${feetIn(hit.depthFt)}${hit.locked ? ' · LOCKED' : ''}`);
    else setStatus(summary());
  };
  const feetIn = ft => {
    const inches = Math.round(ft * 12 * 2) / 2;
    return `${Math.floor(inches / 12)}'-${(inches % 12).toString().replace(/\.5$/, '½')}"`;
  };

  // ── PICKING AND SLIDING (stage 2) ────────────────────────────────────────

  const pieceById = id => state.plan.pieces.find(p => p.id === id);

  // WHAT A LOCKED SUITE REFUSES: everything that moves it (jb: "LOCK that
  // phase one suites in so they can't be moved by the user"). One inside a
  // BUILDING (a PHASE in a compiled plan) does all a suite of this file does
  // (jb, 18 Dec 2026: "rest it outside the building ... move it to the other
  // side and (autoflip it)"), worked in that building's own file
  // (suite-plan.js scopeOf).
  const lockedWhy = p => (p.lockedOwn ? `${p.type} is locked — press LOCK again to unlock it.`
    : `${p.type} is in ${p.inside || 'a building'}, which is locked — unlock it under BUILDINGS.`);
  const refuse = (ids, what) => {
    for (const id of ids) {
      const p = pieceById(id);
      if (!p) continue;
      if (p.locked) return lockedWhy(p);
    }
    return null;
  };

  const pick = ids => {
    state.sel = new Set(ids.map(String));
    if (ids.length && state.areaSel != null) { state.areaSel = null; syncAreas(); }
    syncMove();
    redraw();
  };

  const syncMove = () => {
    const n = state.sel.size;
    const first = n ? pieceById([...state.sel][0]) : null;
    $('sel-said').textContent = !state.plan ? 'Open a building to move its suites.'
      : !n ? 'Tap a suite to pick it, then drag it to slide it along the wall.'
        : n === 1 && first?.locked ? `${first.type} picked — LOCKED, it stays where it is.`
        : n === 1 ? `${first?.type || 'Suite'}${first?.inside ? ` in ${first.inside}` : ''} picked — drag it to slide it along the wall.`
          : `${n} suites picked — drag one to slide them together.`;
    $('joined').disabled = !n;
    $('unpick').disabled = !n;
    $('undo').disabled = !state.undo.length;
    $('copy').disabled = n !== 1;
    $('flip').disabled = n !== 1;
    $('lock').disabled = !n;
    $('delete-suite').disabled = !n;
    const picked = [...state.sel].map(pieceById).filter(Boolean);
    $('lock').textContent = picked.length && picked.every(p => p.lockedOwn) ? 'UNLOCK' : 'LOCK';
    $('lock').classList.toggle('lit', picked.length > 0 && picked.every(p => p.locked));
    $('paste').disabled = !state.copied;
    $('paste').classList.toggle('lit', state.pasteArmed);
    $('save').classList.toggle('lit', state.unsaved);
    syncChangeTo();
  };

  // ── COPY, PASTE, DROP FROM THE MENU, CHANGE TO ──────────────────────────
  //
  // jb: "select a hologram and then COPY and PASTE it in new location";
  // "click and drag a hologram from the side menu and drop it into the
  // plan"; "change a suite from one type of hologram to a different kind".
  // All three put a suite down the one way (suite-plan.js settle): lined up
  // on the nearest exterior wall, slid to the nearest spot where it overlaps
  // nothing, clicked to a neighbour within 2 ft. Each is one UNDO.

  // A suite of each type to copy from: the first of it on any floor.
  const templateOf = type => state.plan.pieces.find(p => p.type === type && !p.nested) || state.plan.pieces.find(p => p.type === type) || null;

  const copyPicked = () => {
    if (state.sel.size !== 1) return;
    const id = [...state.sel][0];
    const piece = state.plan.pieces.find(p => p.id === id && (state.selLevel == null || p.levelId === state.selLevel))
      || pieceById(id);
    if (!piece) return;
    // A locked suite copies: the copy is free.
    state.copied = { id, levelId: piece.levelId, type: piece.type };
    syncMove();
    setStatus(`${piece.type} copied. Press PASTE (Ctrl+V), then tap the floor where the copy goes.`);
  };
  const armPaste = on => {
    state.pasteArmed = Boolean(on && state.copied);
    if (state.pasteArmed) { state.areaArmed = null; syncAreas(); }
    syncMove();
    if (state.pasteArmed) setStatus(`Tap the floor where the ${state.copied.type} goes — it lines up on the nearest exterior wall. (Esc to stop.)`);
  };
  // Put a copy of `what` ({ id, levelId, type }) down on a floor at a point.
  const putDown = (pane, at, what) => {
    state.pasteArmed = false;
    if (!what) { syncMove(); return; }
    const p = toPlan(pane, at.x, at.y);
    const r = SP.placeCopy(state.saved, what.id, what.levelId, pane.levelId, { x: p.x, z: p.z });
    if (!r.ok) {
      syncMove();
      setStatus(`The ${what.type} could not go there: ${r.why}. Try nearer an exterior wall.`, true);
      return;
    }
    state.undo.push({ kind: 'added', id: r.id });
    state.selLevel = pane.levelId;
    state.sel = new Set([r.id]);
    changed();
    setStatus(`${what.type} put down on ${pane.name}, lined up on the wall. Drag it to slide it; UNDO takes it away.`);
  };

  // CHANGE TO: a chip for every other type, while one suite is picked.
  const syncChangeTo = () => {
    const host = $('change-to');
    if (!host) return;
    host.textContent = '';
    const pickedOne = state.plan && state.sel.size === 1 ? pieceById([...state.sel][0]) : null;
    const one = pickedOne && !pickedOne.locked ? pickedOne : null;
    host.hidden = !one;
    if (!one) return;
    const label = document.createElement('span');
    label.className = 'ct-label';
    label.textContent = `CHANGE THIS ${one.type} TO`;
    host.appendChild(label);
    state.plan.types.filter(t => t.type !== one.type).forEach(t => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.changeTo = t.type;
      b.textContent = t.type;
      b.style.borderLeft = `4px solid ${state.colour.get(t.type) || '#888'}`;
      b.addEventListener('click', () => changePickedTo(t.type));
      host.appendChild(b);
    });
  };
  const changePickedTo = type => {
    const id = [...state.sel][0];
    const piece = state.plan.pieces.find(p => p.id === id && (state.selLevel == null || p.levelId === state.selLevel)) || pieceById(id);
    const tpl = templateOf(type);
    if (!piece || !tpl) return;
    const why = refuse([id], 'change');
    if (why) { setStatus(why, true); return; }
    const r = SP.changeType(state.saved, id, tpl.id, piece.levelId);
    if (!r.ok) { setStatus(`It could not become a ${type}: ${r.why}.`, true); return; }
    state.undo.push({ kind: 'holo', id, before: r.before });
    changed();
    setStatus(`${piece.type} changed to ${type}, lined up on the wall. UNDO changes it back.`);
  };

  // DRAG FROM THE MENU: press a type and pull it onto a floor. A press that
  // does not move is still a tap, and lights the type up as before.
  let menuDrag = null;
  const ghost = () => {
    let g = document.getElementById('type-ghost');
    if (!g) {
      g = document.createElement('div');
      g.id = 'type-ghost';
      document.body.appendChild(g);
    }
    return g;
  };
  const startMenuDrag = (e, type) => { lastMenuDrag = null; menuDrag = { type, x: e.clientX, y: e.clientY, moved: false, id: e.pointerId }; };
  window.addEventListener('pointermove', e => {
    if (!menuDrag || e.pointerId !== menuDrag.id) return;
    if (!menuDrag.moved && Math.hypot(e.clientX - menuDrag.x, e.clientY - menuDrag.y) < 6) return;
    menuDrag.moved = true;
    const g = ghost();
    g.textContent = menuDrag.type;
    g.style.borderColor = state.colour.get(menuDrag.type) || '#888';
    g.style.left = `${e.clientX + 12}px`;
    g.style.top = `${e.clientY + 12}px`;
    g.hidden = false;
    document.body.classList.add('dragging-type');
  });
  window.addEventListener('pointerup', e => {
    if (!menuDrag || e.pointerId !== menuDrag.id) return;
    const d = menuDrag;
    menuDrag = null;
    document.body.classList.remove('dragging-type');
    const g = document.getElementById('type-ghost');
    if (g) g.hidden = true;
    if (!d.moved) return;
    d.swallowClick = true;
    lastMenuDrag = d;
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const el = under && under.closest('.floor');
    const pane = el && state.panes.find(p => p.el === el);
    const tpl = templateOf(d.type);
    if (!pane || !tpl) { setStatus(`Drop the ${d.type} on a floor.`); return; }
    const r = pane.canvas.getBoundingClientRect();
    putDown(pane, { x: e.clientX - r.left, y: e.clientY - r.top }, { id: tpl.id, levelId: tpl.levelId, type: d.type });
  });
  let lastMenuDrag = null;

  // A slide moves everything picked when the suite pressed is one of them,
  // or just that suite when it is not; along the wall of the one pressed.
  const startSlide = hit => {
    if (!state.sel.has(hit.id)) pick([hit.id]);
    const ids = [...state.sel];
    const why = refuse(ids, 'move');
    if (why) { setStatus(why, true); return false; }
    const range = SP.slideRange(state.plan.pieces, state.shellBoxes, ids, hit.axis);
    state.drag = { ids, axis: hit.axis, range, t: 0 };
    return true;
  };

  const DIRS = a => (Math.abs(a.x) >= Math.abs(a.z) ? ['left', 'right'] : ['up', 'down']);
  const slideSaid = () => {
    const d = state.drag;
    if (!d) return '';
    const n = d.ids.length;
    const what = n === 1 ? (pieceById(d.ids[0])?.type || 'Suite') : `${n} suites`;
    if (Math.abs(d.t) < 1e-6) return `${what}: not moved.`;
    const [back, fwd] = DIRS(d.axis);
    const sign = Math.sign(d.axis.x || d.axis.z) * Math.sign(d.t);
    const against = (d.t > 0 && Math.abs(d.t - d.range.hi) < 1e-6) || (d.t < 0 && Math.abs(d.t - d.range.lo) < 1e-6);
    return `${what}: ${feetIn(Math.abs(d.t))} ${sign > 0 ? fwd : back}${against ? ' — clicked against its neighbour' : ''}`;
  };

  const endSlide = () => {
    const d = state.drag;
    if (d && d.free) { endLoose(d); return; }
    const said = slideSaid();
    state.drag = null;
    if (!d || Math.abs(d.t) < 1e-6) { setStatus(summary()); redraw(); return; }
    state.undo.push({ kind: 'move', places: SP.placesOf(state.saved, d.ids) });
    SP.slideSuites(state.saved, d.ids, d.axis, d.t);
    changed();
    setStatus(said);
  };
  // LET GO OF A LOOSE SUITE. Near an exterior wall (within LAND_FT), it goes
  // on that wall, turned to face it if it has to (jb: "DRAG it to the other
  // side and then flip it so it fits into the exterior wall"), in the
  // nearest room, clicked to a neighbour. Anywhere else it is PARKED where
  // it was let go -- outside the building, or inside if it overlaps no
  // suite -- to be put on a wall later.
  const LOOSE_FT = 4;
  const LAND_FT = 6;
  const endLoose = d => {
    state.drag = null;
    if (Math.hypot(d.dx, d.dz) < 1e-6) { redraw(); return; }
    state.undo.push({ kind: 'move', places: SP.placesOf(state.saved, d.ids) });
    d.ids.forEach(id => SP.moveBy(state.saved, id, { x: d.dx, z: d.dz }));
    const level = d.pane ? d.pane.levelId : null;
    let said = '';
    if (d.ids.length === 1 && level != null) {
      const r = SP.settle(state.saved, d.ids[0], level, null, { turn: true, reachFt: LAND_FT });
      if (r.ok) said = `${pieceById(d.ids[0])?.type || 'Suite'} put on the wall there, lined up.`;
    }
    if (!said) {
      // Parked: refused only where it would sit on another suite.
      const plan = SP.read(state.saved);
      const clash = plan.overlaps.some(o => d.ids.includes(o.a) || d.ids.includes(o.b))
        || plan.stacked.some(g => g.ids.some(id => d.ids.includes(id)));
      if (clash) {
        SP.putPlaces(state.saved, state.undo.pop().places);
        setStatus('It cannot be parked on another suite. Let go in a clear spot, or near an exterior wall.', true);
        redraw();
        return;
      }
      said = `${d.ids.length === 1 ? (pieceById(d.ids[0])?.type || 'Suite') : `${d.ids.length} suites`} parked. Drag it near an exterior wall to put it on.`;
    }
    changed();
    setStatus(said);
  };
  const flipPicked = () => {
    if (state.sel.size !== 1) return;
    const id = [...state.sel][0];
    const piece = state.plan.pieces.find(p => p.id === id && (state.selLevel == null || p.levelId === state.selLevel)) || pieceById(id);
    if (!piece) return;
    const why = refuse([id], 'flip');
    if (why) { setStatus(why, true); return; }
    const r = SP.flipSuite(state.saved, id, piece.levelId);
    if (!r.ok) { setStatus(`It cannot be flipped there: ${r.why}.`, true); return; }
    state.undo.push({ kind: 'move', places: [{ id, ...r.before }] });
    changed();
    setStatus(`${piece.type} flipped side to side, still on its wall. UNDO flips it back.`);
  };
  // LOCK / UNLOCK the picked suites, one UNDO.
  const lockPicked = () => {
    const picked = [...state.sel].map(pieceById).filter(Boolean);
    if (!picked.length) return;
    // Every one locked by itself: unlock them. Otherwise lock the ones not
    // locked yet (one locked by its building can only be freed there).
    const unlock = picked.every(p => p.lockedOwn);
    const ids = [...new Set(picked.filter(p => unlock || !p.locked).map(p => p.id))];
    if (!ids.length) { setStatus(lockedWhy(picked[0]), true); return; }
    state.undo.push({ kind: 'lock', was: ids.map(id => ({ id, on: Boolean(pieceById(id)?.lockedOwn) })) });
    ids.forEach(id => SP.setLocked(state.saved, id, !unlock));
    changed();
    const n = ids.length;
    setStatus(`${n === 1 ? picked[0].type : `${n} suites`} ${unlock ? 'unlocked — free to move again' : 'locked — it stays where it is'}. UNDO takes it back.`);
  };
  const lockBuilding = b => {
    state.undo.push({ kind: 'lock', was: [{ id: b.id, on: b.locked }] });
    SP.setLocked(state.saved, b.id, !b.locked);
    changed();
    setStatus(`${b.name} ${b.locked ? 'unlocked: its suites slide again' : `locked: its ${b.suites} suite${b.suites === 1 ? '' : 's'} stay where they are`}. UNDO takes it back.`);
  };
  const buildBuildings = () => {
    const list = $('buildings');
    list.textContent = '';
    const bs = state.plan.buildings || [];
    $('buildings-group').hidden = !bs.length;
    bs.forEach(b => {
      const li = document.createElement('li');
      li.dataset.building = b.id;
      const span = document.createElement('span');
      span.textContent = b.name;
      const small = document.createElement('small');
      small.textContent = `${b.suites} suite${b.suites === 1 ? '' : 's'} inside${b.locked || b.lockedAbove ? ' · LOCKED' : ''}`;
      span.appendChild(small);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = b.locked ? 'UNLOCK' : 'LOCK';
      btn.classList.toggle('lit', b.locked);
      btn.disabled = b.lockedAbove;
      btn.title = b.lockedAbove ? 'The building this is in is locked' : `${b.locked ? 'Free' : 'Lock'} every suite in ${b.name}`;
      btn.addEventListener('click', () => lockBuilding(b));
      li.append(span, btn);
      list.appendChild(li);
    });
  };
  const changed = () => {
    state.unsaved = true;
    refresh();
  };

  // After any change to the drawing: work it all out again (a tenth of a
  // second at most, and only on letting go), keep the view, the lit types and
  // what is picked.
  const refresh = () => {
    remember();
    state.plan = SP.read(state.saved);
    state.panes.forEach(p => { p.stacked = state.plan.stacked.filter(g => g.levelId === p.levelId); });
    const ids = new Set(state.plan.pieces.map(p => p.id));
    state.sel = new Set([...state.sel].filter(id => ids.has(id)));
    buildTypes();
    buildBuildings();
    buildChecks();
    syncMove();
    redraw();
  };

  const selectJoined = () => {
    const all = new Set();
    state.sel.forEach(id => SP.joinedTo(state.plan.pieces, id).forEach(j => all.add(j)));
    pick([...all]);
    setStatus(`${all.size} suite${all.size === 1 ? '' : 's'} joined — drag one to slide them together.`);
  };

  const undo = () => {
    const step = state.undo.pop();
    if (!step) return;
    if (step.kind === 'move') SP.putPlaces(state.saved, step.places);
    else if (step.kind === 'remove') SP.restoreSuites(state.saved, step.removed);
    else if (step.kind === 'lock') step.was.forEach(w => SP.setLocked(state.saved, w.id, w.on));
    else if (step.kind === 'added') SP.removeHolo(state.saved, step.id);
    else if (step.kind === 'holo') SP.replaceHolo(state.saved, step.id, step.before); else if (step.kind === 'notes') {
      state.saved.notes = step.notes;
      if (!state.saved.notes.some(n => n && n.id === state.areaSel)) state.areaSel = null;
      syncAreas();
    }
    state.unsaved = true;
    refresh();
    setStatus('Undone.');
  };

  // DELETE (jb, 18 Dec 2026: "allow the user to select a suite/hologram and
  // then press DELETE or BACKSPACE to delete the hologram"): the picked
  // suites come out of the file -- out of their phase's copy, inside one --
  // and one UNDO puts them all back. A locked one stays.
  const deleteSuites = () => {
    const ids = [...state.sel];
    if (!ids.length) return;
    const why = refuse(ids, 'delete');
    if (why) { setStatus(why, true); return; }
    const picked = ids.map(pieceById).filter(Boolean);
    const removed = SP.removeSuites(state.saved, ids);
    if (!removed.length) return;
    state.undo.push({ kind: 'remove', removed });
    state.sel = new Set();
    changed();
    const what = removed.length === 1 ? (picked[0]?.type || 'Suite') : `${removed.length} suites`;
    setStatus(`${what} deleted. UNDO (Ctrl+Z) puts ${removed.length === 1 ? 'it' : 'them'} back.`);
  };

  // REMOVE EXTRAS on a stacked group: the copies under the first come out.
  const removeExtras = group => {
    const removed = SP.removeSuites(state.saved, group.ids.slice(1));
    if (!removed.length) return;
    state.undo.push({ kind: 'remove', removed });
    changed();
    setStatus(`Removed ${removed.length} hidden ${group.type}${removed.length === 1 ? '' : 's'} from ${levelName(group.levelId)}. UNDO puts ${removed.length === 1 ? 'it' : 'them'} back.`);
  };

  // ── AREAS: the special rooms marked on the floors ─────────────────────────

  const areaAt = (pane, at) => {
    const hits = (pane.areaHits || []).filter(h => at.x >= h.box.x0 && at.x <= h.box.x1 && at.y >= h.box.y0 && at.y <= h.box.y1);
    return hits[hits.length - 1] || null;
  };
  // An area change is undone by putting the notes back as they were.
  const notesBefore = () => ({ kind: 'notes', notes: JSON.parse(JSON.stringify(state.saved.notes || [])) });

  const armArea = name => {
    state.areaArmed = name ? SP.cleanAreaName(name) : null;
    if (state.areaArmed) { pick([]); pickArea(null); }
    syncAreas();
    setStatus(state.areaArmed ? `Tap the floor where the ${state.areaArmed} goes. (Esc to stop.)` : summary());
  };
  const placeArea = (pane, at) => {
    const name = state.areaArmed;
    const p = toPlan(pane, at.x, at.y);
    const step = notesBefore();
    const note = SP.addArea(state.saved, pane.levelId, { x: Math.round(p.x * 24) / 24, z: Math.round(p.z * 24) / 24 }, name);
    state.areaArmed = null;
    if (!note) { syncAreas(); return; }
    state.undo.push(step);
    state.unsaved = true; remember();
    state.areaSel = note.id;
    syncAreas();
    syncMove();
    redraw();
    setStatus(`${name} marked on ${pane.name}. Drag it to move it; RENAME or DELETE it in AREAS.`);
  };
  const pickArea = id => {
    state.areaSel = id;
    if (id != null && state.sel.size) { state.sel = new Set(); syncMove(); }
    syncAreas();
    redraw();
  };
  const endAreaDrag = () => {
    const d = state.areaDrag;
    state.areaDrag = null;
    if (!d || !d.at) { redraw(); return; }
    const step = notesBefore();
    if (SP.moveArea(state.saved, d.id, d.at)) {
      state.undo.push(step);
      state.unsaved = true; remember();
      syncMove();
    }
    redraw();
  };
  const renamePicked = () => {
    const note = (state.saved.notes || []).find(n => n && n.id === state.areaSel);
    if (!note) return;
    const name = window.prompt('Name this area', note.body);
    if (name == null || !SP.cleanAreaName(name)) return;
    const step = notesBefore();
    if (SP.renameArea(state.saved, note.id, name)) {
      state.undo.push(step);
      state.unsaved = true; remember();
      syncMove();
      redraw();
    }
  };
  const deletePicked = () => {
    if (state.areaSel == null) return;
    const step = notesBefore();
    if (SP.deleteArea(state.saved, state.areaSel)) {
      state.undo.push(step);
      state.unsaved = true; remember();
      state.areaSel = null;
      syncAreas();
      syncMove();
      redraw();
      setStatus('Area deleted. UNDO puts it back.');
    }
  };

  const buildAreaNames = () => {
    const host = $('area-names');
    host.textContent = '';
    [...SP.AREA_NAMES, 'OTHER…'].forEach(name => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'area-name';
      b.dataset.name = name;
      b.textContent = name;
      b.title = name === 'OTHER…' ? 'Type your own name for the area, then tap the floor' : `Mark a ${name}: press, then tap the floor`;
      b.addEventListener('click', () => {
        if (!state.saved) return;
        if (state.areaArmed && (state.areaArmed === name || name === 'OTHER…' && !SP.AREA_NAMES.includes(state.areaArmed))) { armArea(null); return; }
        if (name === 'OTHER…') {
          const typed = window.prompt('Name the area (it is written on the plan for your drafter)', '');
          if (typed && SP.cleanAreaName(typed)) armArea(typed);
          return;
        }
        armArea(name);
      });
      host.appendChild(b);
    });
  };
  const syncAreas = () => {
    document.querySelectorAll('#area-names .area-name').forEach(b => {
      const n = b.dataset.name;
      b.classList.toggle('lit', Boolean(state.areaArmed) && (n === state.areaArmed || (n === 'OTHER…' && !SP.AREA_NAMES.includes(state.areaArmed))));
      b.disabled = !state.saved;
    });
    $('area-rename').disabled = state.areaSel == null;
    $('area-delete').disabled = state.areaSel == null;
  };

  // ── THE FLOORS ───────────────────────────────────────────────────────────

  const buildPanes = () => {
    const host = $('floors');
    host.textContent = '';
    state.panes = (state.plan?.storeys || []).map(s => {
      const el = document.createElement('section');
      el.className = 'floor';
      el.dataset.level = String(s.id);
      const canvas = document.createElement('canvas');
      const name = document.createElement('div');
      name.className = 'floor-name';
      name.textContent = s.name;
      const full = document.createElement('button');
      full.type = 'button';
      full.className = 'floor-full';
      full.textContent = 'FULL SCREEN';
      full.title = `Show ${s.name} alone, to zoom in further`;
      full.addEventListener('click', () => showOne(state.one === s.id ? null : s.id));
      el.append(canvas, name, full);
      host.appendChild(el);
      const pane = { levelId: s.id, name: s.name, el, canvas, ctx: canvas.getContext('2d'), full,
        shell: SP.shellBodies(state.saved, s.id),
        buildings: SP.buildingsOn(state.saved, s.id).map(({ id, name, box }) => ({ id, name, box })),
        stacked: state.plan.stacked.filter(g => g.levelId === s.id) };
      wirePane(pane);
      return pane;
    });
    // The VIEW group: ALL FLOORS, then a button per floor.
    const btns = $('floor-btns');
    btns.textContent = '';
    state.panes.forEach(pane => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.level = String(pane.levelId);
      b.textContent = pane.name;
      b.title = `${pane.name} alone, full screen`;
      b.addEventListener('click', () => showOne(pane.levelId));
      btns.appendChild(b);
    });
  };

  // FULL SCREEN on one floor, or back to all of them. The camera stays where
  // it was, so a floor zoomed in on keeps its spot.
  const showOne = levelId => {
    state.one = levelId;
    if (levelId == null) delete document.body.dataset.one;
    else document.body.dataset.one = String(levelId);
    state.panes.forEach(p => {
      p.el.classList.toggle('only', p.levelId === levelId);
      p.full.textContent = p.levelId === levelId ? 'ALL FLOORS' : 'FULL SCREEN';
    });
    $('both').classList.toggle('lit', levelId == null);
    document.querySelectorAll('#floor-btns button').forEach(b => b.classList.toggle('lit', Number(b.dataset.level) === levelId));
    redraw();
  };

  // ── THE MENU ─────────────────────────────────────────────────────────────

  const levelName = id => state.plan.storeys.find(s => s.id === id)?.name || `LEVEL ${id}`;

  const buildTypes = () => {
    const host = $('types');
    host.textContent = '';
    const types = state.plan.types;
    if (!types.length) {
      const p = document.createElement('p');
      p.id = 'types-empty';
      p.textContent = 'This file has no suites in it yet.';
      host.appendChild(p);
    }
    types.forEach((t, i) => {
      if (!state.colour.has(t.type)) state.colour.set(t.type, TYPE_COLOURS[i % TYPE_COLOURS.length]);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'type';
      b.dataset.type = t.type;
      b.style.setProperty('--c', state.colour.get(t.type));
      b.title = `Light up every ${t.type}`;
      const floors = state.plan.storeys.filter(s => t.perLevel[s.id])
        .map(s => `${s.name} ${t.perLevel[s.id]}`).join(' · ');
      b.innerHTML = '<span class="sw"></span><span class="nm"></span><span class="ct"></span><span class="fl"></span>';
      b.querySelector('.nm').textContent = t.type;
      b.querySelector('.ct').textContent = `×${t.count}`;
      b.querySelector('.fl').textContent = floors;
      b.addEventListener('pointerdown', e => { if (e.button === 0) startMenuDrag(e, t.type); });
      b.addEventListener('click', () => {
        if (lastMenuDrag && lastMenuDrag.swallowClick) { lastMenuDrag = null; return; }
        if (state.lit.has(t.type)) state.lit.delete(t.type); else state.lit.add(t.type);
        syncTypes();
        redraw();
      });
      host.appendChild(b);
    });
    syncTypes();
  };
  const syncTypes = () => {
    document.querySelectorAll('#types .type').forEach(b => b.classList.toggle('lit', state.lit.has(b.dataset.type)));
  };

  const buildChecks = () => {
    const list = $('checks');
    list.textContent = '';
    const find = (levelId, ids) => {
      const ps = state.plan.pieces.filter(p => p.levelId === levelId && ids.includes(p.id));
      if (!ps.length) return;
      const box = {
        x0: Math.min(...ps.map(p => p.box.x0)), x1: Math.max(...ps.map(p => p.box.x1)),
        z0: Math.min(...ps.map(p => p.box.z0)), z1: Math.max(...ps.map(p => p.box.z1)),
      };
      if (state.one != null && state.one !== levelId) showOne(levelId);
      const pane = visiblePane();
      const r = pane.el.getBoundingClientRect();
      state.cam.ppf = Math.max(0.05, Math.min(r.width / (box.x1 - box.x0 + 40), r.height / (box.z1 - box.z0 + 40)));
      state.cam.x = (box.x0 + box.x1) / 2;
      state.cam.z = (box.z0 + box.z1) / 2;
      state.flash = { levelId, box, until: performance.now() + 2500 };
      redraw();
      setTimeout(redraw, 2600);
    };
    const add = (text, levelId, ids, extra) => {
      const li = document.createElement('li');
      const span = document.createElement('span');
      span.textContent = text;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'FIND';
      b.addEventListener('click', () => find(levelId, ids));
      li.append(span, b);
      if (extra) li.appendChild(extra);
      list.appendChild(li);
    };
    state.plan.stacked.forEach(g => {
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'remove-extras';
      rm.textContent = 'REMOVE EXTRAS';
      rm.title = `Take the ${g.count - 1} hidden ${g.type}${g.count > 2 ? 's' : ''} out, keeping the one on top (UNDO puts them back)`;
      rm.addEventListener('click', () => removeExtras(g));
      // Locked, the copies stay.
      const fixed = g.ids.some(id => { const q = pieceById(id); return q && q.locked; });
      add(`${g.count} × ${g.type} stacked in one spot on ${levelName(g.levelId)}`, g.levelId, g.ids, fixed ? null : rm);
    });
    // A SUITE OFF ITS WALL, with LINE UP to put it on (UNDO takes it back).
    state.plan.offWall.forEach(o => {
      const fix = document.createElement('button');
      fix.type = 'button';
      fix.className = 'line-up';
      fix.textContent = 'LINE UP';
      fix.title = `Move this ${o.type} onto the exterior wall, its outside face on the shell's`;
      fix.addEventListener('click', () => {
        state.undo.push({ kind: 'move', places: SP.placesOf(state.saved, [o.id]) });
        SP.lineUp(state.saved, o);
        changed();
        setStatus(`${o.type} lined up with the exterior wall on ${levelName(o.levelId)}. UNDO puts it back.`);
      });
      add(`${o.type} sits ${feetIn(o.inches / 12)} off the exterior wall on ${levelName(o.levelId)}`, o.levelId, [o.id], fix);
    });
    state.plan.overlaps.forEach(o => {
      const a = state.plan.pieces.find(p => p.id === o.a), b = state.plan.pieces.find(p => p.id === o.b);
      add(`${a.type} overlaps ${b.type} on ${levelName(o.levelId)}`, o.levelId, [o.a, o.b]);
    });
    $('checks-ok').hidden = list.children.length > 0;
  };

  const summary = () => {
    if (!state.plan) return '';
    const n = new Set(state.plan.pieces.map(p => p.id)).size;
    return `${n} suite${n === 1 ? '' : 's'} on ${state.plan.storeys.length} floor${state.plan.storeys.length === 1 ? '' : 's'}.`;
  };

  // ── OPEN ─────────────────────────────────────────────────────────────────

  const readFile = async file => {
    const Z = window.DraftZipBundle;
    if (Z && await Z.looksLikeZip(file)) {
      const got = await Z.readBundle(file);
      return { saved: JSON.parse(await got.drawingFile.text()), name: got.drawingFile.name };
    }
    return { saved: JSON.parse(await file.text()), name: file.name };
  };

  // ── THE FILE STAYS OPEN THROUGH A RELOAD ─────────────────────────────────
  //
  // jb, 18 Dec 2026: "when i press F5 the file that is loaded is removed and
  // goes to empty with no file loaded... can we make it so it stays in the
  // browser unless the user opens a new one, or maybe close it out by
  // different method" -- "or both". The open drawing, its name and whether it
  // has changes not saved to a file are kept in this browser (IndexedDB, its
  // own little database: a compiled plan is several MB, past what
  // localStorage holds), written after every change. A reload opens it again;
  // OPEN FILE replaces it; CLOSE forgets it. UNDO's history is not kept.
  const MEMORY_DB = 'draft-suite-planner';
  const memoryDb = () => new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('no IndexedDB')); return; }
    const req = indexedDB.open(MEMORY_DB, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('open'); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('blocked'));
  });
  const memoryDo = async (mode, run) => {
    const db = await memoryDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('open', mode);
        const req = run(tx.objectStore('open'));
        tx.oncomplete = () => resolve(req && req.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  };
  let rememberTimer = null;
  state.remembered = false;
  const rememberNow = async () => {
    clearTimeout(rememberTimer);
    rememberTimer = null;
    if (!state.saved) return;
    try {
      await memoryDo('readwrite', st => st.put({ name: state.name, saved: state.saved, unsaved: state.unsaved, source: state.source || null, at: Date.now() }, 'last'));
      state.remembered = true;
    } catch (err) { state.remembered = false; }
    document.body.dataset.plannerRemembered = String(Date.now());
  };
  const remember = () => { clearTimeout(rememberTimer); rememberTimer = setTimeout(rememberNow, 250); };
  const forget = async () => {
    clearTimeout(rememberTimer);
    rememberTimer = null;
    try { await memoryDo('readwrite', st => st.delete('last')); } catch (err) { /* nothing kept */ }
  };
  const recall = async () => {
    try { return await memoryDo('readonly', st => st.get('last')); } catch (err) { return null; }
  };

  const openFile = async file => {
    if (!file) return;
    setStatus(`Opening ${file.name}…`);
    let got;
    try { got = await readFile(file); } catch (err) {
      setStatus(`${file.name} is not a drawing this can open.`, true);
      return;
    }
    if (SP.isLockedCopy(got.saved)) {
      setStatus(`${file.name} is a locked copy, made for looking at in 3D. Ask your drafter for the building's .draft to plan the suites.`, true);
      return;
    }
    if (!got.saved || !Array.isArray(got.saved.levels)) {
      setStatus(`${file.name} is not a drawing this can open.`, true);
      return;
    }
    loadDrawing(got.saved, got.name);
  };

  const loadDrawing = (saved, name, opts = {}) => {
    state.saved = saved;
    state.source = opts.source || null;   // 'online:NAME' when it came from a link
    state.name = /\.(draft|json)$/i.test(name) ? name.replace(/\.(draft|json)$/i, '.draft') : `${name}.draft`;
    state.plan = SP.read(saved);
    state.lit = new Set();
    state.colour = new Map();
    state.flash = null;
    state.sel = new Set();
    state.drag = null;
    state.undo = [];
    state.unsaved = false;
    state.areaArmed = null;
    state.areaSel = null;
    state.areaDrag = null;
    state.selLevel = null;
    state.copied = null;
    state.pasteArmed = false;
    state.shellBoxes = SP.shellBoxes(saved, state.plan.storeys.map(s => s.id));
    $('file-name').textContent = state.name.toUpperCase();
    document.title = `SUITE PLANNER — ${state.name}`;
    buildPanes();
    buildTypes();
    buildBuildings();
    buildChecks();
    syncMove();
    syncAreas();
    showOne(null);
    ['save', 'open-3d', 'fit', 'both', 'light-all', 'light-none'].forEach(id => { $(id).disabled = false; });
    $('drop-hint').hidden = true;
    $('help').hidden = false;
    if (!state.plan.storeys.length) setStatus('This file has no floors with walls or suites to show.', true);
    else setStatus(summary());
    $('close').disabled = false;
    if (opts.unsaved) { state.unsaved = true; syncMove(); }
    if (typeof syncOnline === 'function') syncOnline();
    remember();
    requestAnimationFrame(() => { fit(); document.body.dataset.plannerLoaded = '1'; });
  };

  // CLOSE: the file put away, and forgotten by this browser. Changes not
  // saved to a file are asked about first.
  const closeFile = async () => {
    if (!state.saved) return;
    if (state.unsaved && !window.confirm(`${state.name.toUpperCase()} has changes not saved to a file. Close it anyway? (SAVE .DRAFT keeps them.)`)) return;
    state.unsaved = false;
    await forget();
    // Opened from a link: the page without it, or the link would open it again.
    if (location.search) location.replace(location.pathname); else location.reload();
  };

  // ── SAVE .DRAFT, OPEN IN 3D ──────────────────────────────────────────────

  // The drawing goes out as it came in, but for what this page changes: a
  // suite's place (x, z), and suites taken out by REMOVE EXTRAS.
  const saved = () => { state.unsaved = false; syncMove(); remember(); };
  const save = async () => {
    if (!state.saved) return;
    const text = JSON.stringify(state.saved);
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({ suggestedName: state.name,
          types: [{ description: 'Rough Drafter drawing', accept: { 'application/json': ['.draft'] } }] });
        const w = await handle.createWritable();
        await w.write(text);
        await w.close();
        saved();
        setStatus(`Saved ${handle.name}. Send it to your drafter.`);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = state.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    saved();
    setStatus(`Saved ${state.name} to your downloads. Send it to your drafter.`);
  };

  // The 3D viewer's own hand-over, the one MODEL's OPEN IN 3D uses: open the
  // tab, wait for it to say ready, send the drawing as it stands now.
  const open3d = () => {
    if (!state.saved) return;
    const tab = window.open('../viewer/index.html?from=drafter', '_blank');
    if (!tab) { setStatus('The browser blocked the 3D tab. Allow pop-ups for this site and press OPEN IN 3D again.', true); return; }
    const send = e => {
      if (e.source !== tab || e.origin !== location.origin || !e.data) return;
      if (e.data.type === 'draft-viewer-ready') {
        try {
          tab.postMessage({ type: 'draft-viewer-drawing', name: state.name, drawing: state.saved }, location.origin);
        } catch (err) { setStatus('The building could not be handed to the 3D tab.', true); }
      } else if (e.data.type === 'draft-viewer-save-finishes') {
        // EXT FINISH's SAVE TO DRAWING is the drafter's: answered no at once.
        try { tab.postMessage({ type: 'draft-viewer-finishes-saved', id: e.data.id, ok: false, drawing: null }, location.origin); } catch (err) { /* gone */ }
      }
    };
    window.addEventListener('message', send);
    const watch = setInterval(() => {
      if (tab.closed) { clearInterval(watch); window.removeEventListener('message', send); }
    }, 5000);
    setStatus('The building opens in 3D in a new tab.');
  };

  // ── WIRING ───────────────────────────────────────────────────────────────

  $('open').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', e => { openFile(e.target.files[0]); e.target.value = ''; });
  // SAVE .DRAFT ASKS WHERE while 3DBONES is on the pad: the binder (lit) or
  // this computer -- the binder card below. Without the code, as it was.
  $('save').addEventListener('click', () => {
    if (window.DraftBinder && typeof ownerTools === 'function' && ownerTools()) showBinderCard(true);
    else save();
  });
  $('open-3d').addEventListener('click', open3d);
  $('fit').addEventListener('click', fit);
  $('both').addEventListener('click', () => showOne(null));
  $('light-all').addEventListener('click', () => { state.plan.types.forEach(t => state.lit.add(t.type)); syncTypes(); redraw(); });
  $('light-none').addEventListener('click', () => { state.lit.clear(); syncTypes(); redraw(); });

  const stage = $('stage');
  ['dragenter', 'dragover'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); stage.classList.add('dropping'); }));
  stage.addEventListener('dragleave', () => stage.classList.remove('dropping'));
  stage.addEventListener('drop', e => {
    e.preventDefault();
    stage.classList.remove('dropping');
    openFile(e.dataTransfer?.files?.[0]);
  });

  $('joined').addEventListener('click', selectJoined);
  $('copy').addEventListener('click', copyPicked);
  $('flip').addEventListener('click', flipPicked);
  $('lock').addEventListener('click', lockPicked);
  $('paste').addEventListener('click', () => armPaste(!state.pasteArmed));
  $('unpick').addEventListener('click', () => pick([]));
  $('undo').addEventListener('click', undo);
  $('area-rename').addEventListener('click', renamePicked);
  $('area-delete').addEventListener('click', deletePicked);
  $('delete-suite').addEventListener('click', deleteSuites);
  buildAreaNames();
  syncAreas();

  window.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); undo(); }
    else if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C') && state.sel.size === 1) { e.preventDefault(); copyPicked(); }
    else if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V') && state.copied) { e.preventDefault(); armPaste(true); }
    else if (e.key === 'f' || e.key === 'F') fit();
    else if ((e.key === 'Delete' || e.key === 'Backspace') && state.areaSel != null) { e.preventDefault(); deletePicked(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && state.sel.size) { e.preventDefault(); deleteSuites(); }
    else if (e.key === 'Escape') {
      if (state.pasteArmed) { armPaste(false); setStatus(summary()); }
      else if (state.areaArmed) armArea(null);
      else if (state.drag) { state.drag = null; setStatus(summary()); redraw(); }
      else if (state.areaSel != null) pickArea(null);
      else if (state.sel.size) pick([]);
      else if (state.one != null) showOne(null);
    }
  });
  window.addEventListener('resize', redraw);
  // Moved suites not saved: the browser asks before the page goes -- only
  // when this browser could not keep them (a reload opens them again), or a
  // change is still waiting to be written.
  window.addEventListener('beforeunload', e => {
    if (!state.unsaved || (state.remembered && !rememberTimer)) return;
    e.preventDefault();
    e.returnValue = '';
  });


  // ── ONLINE: SAVE IT FOR A LINK, AND OPEN ONE ─────────────────────────────
  //
  // jb, 18 Dec 2026: "allow me to put in a password so i can save the NORTH
  // file online and i can just give shawn a link that he can open and the
  // file will already be saved for him... and then he can save it to his
  // computer or change it and save that one to his computer".
  //
  // The same online folder MODEL's SAVE ONLINE and the viewer's PROJECTS use
  // (workers/projects/worker.mjs), under the same upload password, which this
  // site remembers in one place for all three. ONLINE only shows while
  // 3DBONES is on lines 1 to 5 of the NOTES pad's page 1 (bone-wallet.js
  // padHas) -- that only shows the button; the password is the lock. The
  // link is this page with ?p=NAME: anyone opens it, no password; what they
  // change stays theirs (this browser, SAVE .DRAFT).
  const PROJECTS_API = 'https://roughdrafter-projects.bluejetty.workers.dev';
  const KEY_STORE = 'draft-viewer-projects-key';
  const ONLINE_NAME = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
  const cleanOnlineName = raw => { const n = String(raw || '').trim().toLowerCase(); return ONLINE_NAME.test(n) ? n : null; };
  const onlineNameFrom = text => String(text || '').replace(/\.(draft|json|zip)$/i, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64).replace(/-+$/, '');
  const padHasCode = code => {
    try {
      return String(localStorage.getItem('draft.notepad') || '').split('\n').slice(0, 5)
        .map(l => l.trim().toUpperCase()).includes(code);
    } catch (e) { return false; }
  };
  // The owner signed in on this site (account.js, which this page does not
  // load: it only looks at what is kept), or for now 3DBONES on the pad.
  const ownerTools = () => {
    try {
      const mine = JSON.parse(localStorage.getItem('draft-account') || 'null');
      const own = JSON.parse(localStorage.getItem('draft-account-owner') || 'null');
      if (mine && own && mine.email && own.email === mine.email) return true;
    } catch (e) { /* the pad, then */ }
    return padHasCode('3DBONES');
  };
  const savedKey = () => { try { return localStorage.getItem(KEY_STORE); } catch (e) { return null; } };
  const linkFor = name => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}?p=${name}`;
  const onlineSaid = (text, warn = false) => { $('online-said').textContent = text; $('online-said').classList.toggle('warn', warn); };
  const syncOnline = () => {
    const on = ownerTools();
    $('online').hidden = !on;
    if (!on) $('online-card').hidden = true;
    $('online').disabled = !state.saved;
  };
  const showOnlineCard = on => {
    $('online-card').hidden = !on;
    $('online').classList.toggle('lit', on);
    if (!on) return;
    const was = state.source && state.source.startsWith('online:') ? state.source.slice(7) : null;
    $('online-name').value = was || onlineNameFrom(state.name);
    $('online-pw-row').hidden = Boolean(savedKey());
    $('online-link').hidden = true;
    onlineSaid(savedKey() ? 'Your upload password is remembered on this computer.' : 'Your upload password, the one MODEL and the 3D viewer use.');
  };
  const showLink = name => {
    const url = linkFor(name);
    $('online-link').querySelector('span').textContent = url;
    $('online-link').hidden = false;
  };
  const saveOnline = async () => {
    if (!state.saved) return;
    const name = cleanOnlineName($('online-name').value);
    if (!name) { onlineSaid('A name of small letters, numbers and dashes, like north-point.', true); return; }
    const typed = $('online-pw').value;
    const pw = savedKey() || typed;
    if (!pw) { $('online-pw-row').hidden = false; onlineSaid('Type your upload password.', true); return; }
    $('online-save').disabled = true;
    onlineSaid('Saving online…');
    let res;
    try {
      res = await fetch(`${PROJECTS_API}/p/${encodeURIComponent(name)}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${pw}`, 'X-File-Name': state.name.toUpperCase(), 'X-Saved-From': 'suites' },
        body: JSON.stringify(state.saved),
      });
    } catch (err) {
      $('online-save').disabled = false;
      onlineSaid(`The online folder could not be reached from ${location.host}. Saving online works from roughdrafter.com/suites/ (or add this site to the Worker, workers/projects/README.md).`, true);
      return;
    }
    $('online-save').disabled = false;
    // A wrong password starts a wait at the Worker (25 s, then 5 s more
    // for each wrong one after); it says how long, and so does this.
    let wait = 0;
    if (res.status === 401 || res.status === 429) { try { wait = Number((await res.clone().json()).waitSeconds) || 0; } catch (e) { /* not JSON */ } }
    if (res.status === 429) { onlineSaid(`Too many wrong passwords: wait ${wait} seconds, then try again.`, true); return; }
    if (res.status === 401) {
      try { localStorage.removeItem(KEY_STORE); } catch (e) { /* private window */ }
      $('online-pw-row').hidden = false;
      $('online-pw').value = '';
      onlineSaid(`That password was not right.${wait ? ` Wait ${wait} seconds before the next try.` : ''}`, true);
      return;
    }
    if (!res.ok) {
      let why = '';
      try { why = (await res.json()).error || ''; } catch (e) { /* not JSON */ }
      onlineSaid(`It did not save online${why ? `: ${why}` : '.'}`, true);
      return;
    }
    if (typed && $('online-remember').checked) { try { localStorage.setItem(KEY_STORE, typed); } catch (e) { /* private window */ } }
    $('online-pw-row').hidden = true;
    $('online-pw').value = '';
    state.source = `online:${name}`;
    remember();
    showLink(name);
    onlineSaid(`Saved online as ${name}. Saving again replaces it; the link opens the latest.`);
    setStatus(`${state.name.toUpperCase()} saved online. Send the link: anyone with it opens this plan.`);
  };
  const openOnline = async name => {
    setStatus(`Opening ${name.toUpperCase()} from your drafter's link…`);
    let res;
    try {
      const k = savedKey();
      res = await fetch(`${PROJECTS_API}/p/${encodeURIComponent(name)}`, { cache: 'no-cache', headers: k ? { Authorization: `Bearer ${k}` } : {} });
    } catch (err) {
      setStatus('The plan could not be fetched. Check your internet connection and open the link again.', true);
      return;
    }
    if (res.status === 404) { setStatus(`There is no plan online called ${name}. Check the link with your drafter.`, true); return; }
    if (!res.ok) { setStatus('The plan could not be fetched. Open the link again in a minute.', true); return; }
    const blob = await res.blob();
    const fileName = res.headers.get('X-File-Name') || `${name}.draft`;
    await openFile(new File([blob], fileName));
    if (!state.saved) return;
    state.source = `online:${name}`;
    remember();
    setStatus(`${state.name.toUpperCase()} opened from your drafter's link. Move suites as you like; SAVE .DRAFT keeps your own copy on this computer.`);
  };
  $('online').addEventListener('click', () => showOnlineCard($('online-card').hidden));
  $('online-save').addEventListener('click', saveOnline);
  $('online-name').addEventListener('keydown', e => { if (e.key === 'Enter') saveOnline(); });
  $('online-pw').addEventListener('keydown', e => { if (e.key === 'Enter') saveOnline(); });
  $('online-copy').addEventListener('click', async () => {
    const url = $('online-link').querySelector('span').textContent;
    try { await navigator.clipboard.writeText(url); $('online-copy').textContent = 'COPIED'; } catch (e) { $('online-copy').textContent = 'SELECT AND COPY'; }
    setTimeout(() => { $('online-copy').textContent = 'COPY LINK'; }, 1600);
  });
  window.addEventListener('draft-pad-changed', syncOnline);
  window.addEventListener('storage', syncOnline);

  setStatus('Open the building\'s .draft to see its suites.');
  syncMove();
  syncOnline();

  // ── ROUGH-BINDER (jb, 18 Dec 2026) ───────────────────────────────────
  //
  // "SAVE TO BINDER from MODEL and the Suite Planner, so a drawing with
  // holograms saves into the binder without leaving the drawing." The same
  // calls as MODEL (binder/binder-api.js) and the same note on the drawing,
  // saved.binder = { job, fileName, v }: a plan opened from the binder, or
  // saved into it once, goes back there as its next version. Every save is a
  // new version; nothing in the binder is saved over. Only while 3DBONES is
  // on the pad (jb: "only me for now"); the lock is the upload password.
  const BD = window.DraftBinder;
  let binderSession = '';
  const binderKey = () => binderSession || (BD ? BD.savedKey() : '');
  const binderLink = () => (state.saved && state.saved.binder && state.saved.binder.job ? state.saved.binder : null);
  const binderSaid = (text, warn = false) => { $('binder-said').textContent = text; $('binder-said').classList.toggle('warn', warn); };
  const syncBinder = () => {
    const on = !!BD && ownerTools();
    $('binder').hidden = !on;
    if (!on) $('binder-card').hidden = true;
  };
  const binderPageLink = () => {
    const job = BD.cleanJob($('binder-job').value);
    $('binder-page').hidden = !job;
    if (job) $('binder-page').href = BD.binderPageUrl(job);
  };
  const showBinderCard = on => {
    $('binder-card').hidden = !on;
    $('binder').classList.toggle('lit', on);
    if (!on) return;
    const link = binderLink();
    $('binder-job').value = (link && link.job) || BD.lastJob() || '';
    $('binder-file').value = (link && link.fileName) || (state.saved ? state.name : '');
    $('binder-pw-row').hidden = Boolean(binderKey());
    $('binder-save-anyway').hidden = true;
    ['binder-save', 'binder-computer'].forEach(id => { $(id).disabled = !state.saved; });
    binderSaid(state.saved ? (link ? `This plan is ${link.fileName} in ${link.job.toUpperCase()}'s binder (v${link.v || '?'}). SAVE TO BINDER saves the next version.` : 'Type the job, then SAVE TO BINDER. Every save is a new version.')
      : 'Open a plan from the list below, or OPEN FILE.');
    binderPageLink();
    (state.saved ? $('binder-save') : $('binder-job')).focus();
    binderList();
  };
  const takeBinderPw = () => {
    const typed = $('binder-pw').value;
    if (!typed) return;
    binderSession = typed;
    if ($('binder-remember').checked) BD.rememberKey(typed);
    $('binder-pw').value = '';
    $('binder-pw-row').hidden = true;
  };
  const binderRefused = r => {
    binderSession = '';
    if (r.status === 401) BD.rememberKey('');
    $('binder-pw-row').hidden = false;
    binderSaid(r.error, true);
  };
  const binderList = async () => {
    const ul = $('binder-list');
    ul.textContent = '';
    const job = BD.cleanJob($('binder-job').value);
    if (!job || !binderKey()) return;
    const r = await BD.list(job, binderKey());
    if (!r.ok) { if (r.status === 401 || r.status === 429) binderRefused(r); else binderSaid(r.error, true); return; }
    (r.data.files || []).forEach(f => {
      const li = document.createElement('li');
      li.dataset.binderRow = f.key;
      const nm = document.createElement('span');
      nm.textContent = f.fileName + (f.locked ? ' (locked)' : '');
      const when = document.createElement('small');
      when.textContent = `v${f.versions[0].v} \u00b7 ${new Date(f.versions[0].savedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
      const pick = document.createElement('select');
      f.versions.forEach(v => { const o = document.createElement('option'); o.value = String(v.v); o.textContent = `v${v.v}`; pick.appendChild(o); });
      const open = document.createElement('button');
      open.type = 'button';
      open.textContent = 'OPEN';
      open.dataset.binderOpen = f.key;
      open.addEventListener('click', () => openFromBinder(job, f.key, Number(pick.value), f.fileName));
      li.append(nm, when, pick, open);
      ul.appendChild(li);
    });
    if (!(r.data.files || []).length) {
      const li = document.createElement('li');
      li.textContent = 'Nothing in this binder yet.';
      ul.appendChild(li);
    }
  };
  const saveToBinder = async (overwrite = false) => {
    if (!state.saved) return;
    takeBinderPw();
    if (!binderKey()) { $('binder-pw-row').hidden = false; binderSaid('Type your upload password, then SAVE TO BINDER again.', true); return; }
    const job = BD.cleanJob($('binder-job').value);
    const fileName = BD.cleanFileName($('binder-file').value);
    if (!job) { binderSaid('Type the job: the binder\'s name, e.g. north-point.', true); $('binder-job').focus(); return; }
    if (!fileName) { binderSaid('Type the file name, e.g. PHASE1.draft.', true); $('binder-file').focus(); return; }
    const link = binderLink();
    const basedOn = link && link.job === job && BD.fileKeyOf(link.fileName) === BD.fileKeyOf(fileName) ? Number(link.v) || null : null;
    $('binder-save').disabled = true;
    $('binder-save-anyway').hidden = true;
    binderSaid('Saving to the binder…');
    // The copy sent carries the link without its version number, so the same
    // plan saved twice reads as the same and makes no new version.
    const text = JSON.stringify({ ...state.saved, binder: { job, fileName } });
    const r = await BD.save({ job, fileName, text, key: binderKey(), from: 'suites', basedOn, overwrite, uses: BD.usesOf(state.saved) });
    $('binder-save').disabled = false;
    if (!r.ok) {
      if (r.status === 401 || r.status === 429) { binderRefused(r); return; }
      if (r.status === 409 && r.data && r.data.newer) {
        binderSaid(`${r.error} Open v${r.data.latest} below to work on it, or SAVE ANYWAY to make this the newest.`, true);
        $('binder-save-anyway').hidden = false;
        return;
      }
      binderSaid(r.status === 423 ? `${fileName} is LOCKED in the binder (a finished file). Unlock it on the binder page to save a new version.` : r.error, true);
      return;
    }
    state.saved.binder = { job, fileName, v: r.data.v };
    state.name = fileName;
    $('file-name').textContent = state.name.toUpperCase();
    BD.rememberJob(job);
    saved();
    document.body.dataset.binderSaved = `${job}/${BD.fileKeyOf(fileName)}/v${r.data.v}`;
    const words = r.data.unchanged
      ? `${fileName} is the same as v${r.data.v} in ${job.toUpperCase()}'s binder: no new version needed.`
      : `${fileName} saved to ${job.toUpperCase()}'s binder as v${r.data.v}.`;
    binderSaid(words);
    setStatus(words);
    binderPageLink();
    binderList();
  };
  const openFromBinder = async (job, fileKey, v, fileName) => {
    if (state.unsaved && !window.confirm(`${state.name.toUpperCase()} has changes not saved yet. Open ${fileName} anyway?`)) return;
    binderSaid(`Opening ${fileName} v${v}…`);
    const r = await BD.fetchVersion(job, fileKey, v, binderKey());
    if (!r.ok) { binderSaid(`Could not open ${fileName}: ${r.error}`, true); return; }
    let saved;
    try { saved = JSON.parse(r.text); } catch (e) { binderSaid(`${fileName} is not a drawing this can open.`, true); return; }
    if (!saved || !Array.isArray(saved.levels)) { binderSaid(`${fileName} is not a drawing this can open.`, true); return; }
    saved.binder = { job, fileName: r.fileName, v: r.v };
    loadDrawing(saved, r.fileName, { source: `binder:${job}` });
    BD.rememberJob(job);
    document.body.dataset.openedBinder = `${job}/${fileKey}/v${r.v}`;
    showBinderCard(false);
    setStatus(`${r.fileName} v${r.v} opened from ${job.toUpperCase()}'s binder. SAVE .DRAFT > SAVE TO BINDER saves the next version.`);
  };
  if (BD) {
    $('binder').addEventListener('click', () => showBinderCard($('binder-card').hidden));
    $('binder-save').addEventListener('click', () => saveToBinder(false));
    $('binder-save-anyway').addEventListener('click', () => saveToBinder(true));
    $('binder-computer').addEventListener('click', () => { showBinderCard(false); save(); });
    $('binder-list-go').addEventListener('click', () => { takeBinderPw(); binderList(); });
    $('binder-job').addEventListener('change', () => { binderPageLink(); binderList(); });
    ['binder-job', 'binder-file', 'binder-pw'].forEach(id => $(id).addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); saveToBinder(false); } else if (e.key === 'Escape') showBinderCard(false);
    }));
    window.addEventListener('draft-pad-changed', syncBinder);
    window.addEventListener('storage', syncBinder);
    syncBinder();
  }
  $('close').addEventListener('click', closeFile);
  // A LINK (?p=NAME) opens that plan -- except where this browser holds the
  // same plan with changes not yet saved to a file: those are kept, not
  // wiped by the drafter's copy.
  const linkName = (() => { try { return cleanOnlineName(new URLSearchParams(location.search).get('p')); } catch (e) { return null; } })();
  const ready = recall().then(async last => {
    const kept = last && last.saved && Array.isArray(last.saved.levels) ? last : null;
    if (linkName) {
      if (kept && kept.source === `online:${linkName}` && kept.unsaved) {
        loadDrawing(kept.saved, kept.name || `${linkName}.draft`, { unsaved: true, source: kept.source });
        setStatus(`${state.name.toUpperCase()}: your changes from last time are kept (not yet saved to a file — SAVE .DRAFT keeps them). To start again from your drafter's latest, press CLOSE, then open the link again.`);
        return;
      }
      await openOnline(linkName);
      return;
    }
    if (kept && !state.saved) {
      loadDrawing(kept.saved, kept.name || 'BUILDING.draft', { unsaved: kept.unsaved === true, source: kept.source || null });
      setStatus(`${state.name.toUpperCase()} opened again from last time${kept.unsaved ? ', with your changes not yet saved to a file — SAVE .DRAFT keeps them' : ''}. CLOSE puts it away.`);
    }
  }).finally(() => { syncOnline(); document.body.dataset.plannerRecalled = '1'; });
  window.DraftSuitePlanner = { state, openFile, loadDrawing, closeFile, ready, fit, showOne, redraw, pick, undo, toS: (levelId, p) => {
    const pane = state.panes.find(q => q.levelId === levelId);
    return pane ? toS(pane, p) : null;
  } };
  document.body.dataset.plannerReady = '1';
})();
