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
    dirty: false,
    flash: null,              // { levelId, box, until } -- a FIND
  };

  const setStatus = (text, warn = false) => {
    const el = $('status');
    el.textContent = text;
    el.classList.toggle('warn', Boolean(warn));
  };

  // ── DRAWING ──────────────────────────────────────────────────────────────

  const redraw = () => {
    if (state.dirty) return;
    state.dirty = true;
    requestAnimationFrame(() => { state.dirty = false; paintAll(); });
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

  const polyPath = (ctx, pane, poly) => {
    poly.forEach((p, i) => {
      const s = toS(pane, p);
      if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y);
    });
    ctx.closePath();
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
    const pieces = plan.pieces.filter(p => p.levelId === pane.levelId && onScreen(p.box));

    // The suites: plain first, then the lit ones over them.
    const draw = (list, lit) => {
      list.forEach(p => {
        const c = lit ? state.colour.get(p.type) : null;
        ctx.beginPath();
        polyPath(ctx, pane, p.rect);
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
        ps.forEach(p => p.bodies.forEach(poly => polyPath(ctx, pane, poly)));
        ctx.fillStyle = c;
        ctx.fill('nonzero');
      });
      list.forEach(p => {
        ctx.beginPath();
        polyPath(ctx, pane, p.rect);
        ctx.lineWidth = lit ? 2 : 1;
        ctx.strokeStyle = lit ? state.colour.get(p.type) : PLAIN.edge;
        ctx.stroke();
      });
    };
    draw(pieces.filter(p => !state.lit.has(p.type)), false);
    draw(pieces.filter(p => state.lit.has(p.type)), true);

    // The shell's walls, black, over the suites: a suite's outside wall
    // lines up with the shell's and the shell is what is built.
    ctx.beginPath();
    (pane.shell || []).forEach(poly => polyPath(ctx, pane, poly));
    ctx.fillStyle = SHELL_INK;
    ctx.fill('nonzero');

    // The names, where a suite is big enough on screen to hold one.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    pieces.forEach(p => {
      const a = toS(pane, { x: p.box.x0, z: p.box.z0 }), b = toS(pane, { x: p.box.x1, z: p.box.z1 });
      const across = Math.min(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      if (across < 26) return;
      const px = Math.max(11, Math.min(22, across / 4));
      const lit = state.lit.has(p.type);
      ctx.font = `${lit ? 700 : 600} ${px}px "Barlow Condensed", system-ui, sans-serif`;
      ctx.fillStyle = lit ? state.colour.get(p.type) : '#5b6673';
      ctx.fillText(p.type, (a.x + b.x) / 2, (a.y + b.y) / 2);
    });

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

  // Drag to move around, one finger or any mouse button; two fingers pinch.
  const wirePane = pane => {
    const pts = new Map();
    let pinch = null;
    const local = e => {
      const r = pane.canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    pane.canvas.addEventListener('contextmenu', e => e.preventDefault());
    pane.canvas.addEventListener('pointerdown', e => {
      pane.canvas.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, local(e));
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
      }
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
      state.cam.x -= (now.x - was.x) / state.cam.ppf;
      state.cam.z -= (now.y - was.y) / state.cam.ppf;
      redraw();
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
    pane.canvas.addEventListener('pointerup', up);
    pane.canvas.addEventListener('pointercancel', up);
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
    if (hit) setStatus(`${hit.type} on ${pane.name} — ${feetIn(hit.widthFt)} × ${feetIn(hit.depthFt)}`);
    else setStatus(summary());
  };
  const feetIn = ft => {
    const inches = Math.round(ft * 12 * 2) / 2;
    return `${Math.floor(inches / 12)}'-${(inches % 12).toString().replace(/\.5$/, '½')}"`;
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
      b.addEventListener('click', () => {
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
    const add = (text, levelId, ids) => {
      const li = document.createElement('li');
      const span = document.createElement('span');
      span.textContent = text;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'FIND';
      b.addEventListener('click', () => find(levelId, ids));
      li.append(span, b);
      list.appendChild(li);
    };
    state.plan.stacked.forEach(g => add(`${g.count} × ${g.type} stacked in one spot on ${levelName(g.levelId)}`, g.levelId, g.ids));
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

  const loadDrawing = (saved, name) => {
    state.saved = saved;
    state.name = /\.(draft|json)$/i.test(name) ? name.replace(/\.json$/i, '.draft') : `${name}.draft`;
    state.plan = SP.read(saved);
    state.lit = new Set();
    state.colour = new Map();
    state.flash = null;
    $('file-name').textContent = state.name.toUpperCase();
    document.title = `SUITE PLANNER — ${state.name}`;
    buildPanes();
    buildTypes();
    buildChecks();
    showOne(null);
    ['save', 'open-3d', 'fit', 'both', 'light-all', 'light-none'].forEach(id => { $(id).disabled = false; });
    $('drop-hint').hidden = true;
    $('help').hidden = false;
    if (!state.plan.storeys.length) setStatus('This file has no floors with walls or suites to show.', true);
    else setStatus(summary());
    requestAnimationFrame(() => { fit(); document.body.dataset.plannerLoaded = '1'; });
  };

  // ── SAVE .DRAFT, OPEN IN 3D ──────────────────────────────────────────────

  // The drawing goes out as it came in: this page changes nothing in it yet,
  // and later only a suite's place (x, z, angleDeg, flip, levelMap).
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
  $('save').addEventListener('click', save);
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

  window.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'f' || e.key === 'F') fit();
    else if (e.key === 'Escape' && state.one != null) showOne(null);
  });
  window.addEventListener('resize', redraw);

  setStatus('Open the building\'s .draft to see its suites.');
  window.DraftSuitePlanner = { state, openFile, loadDrawing, fit, showOne, redraw };
  document.body.dataset.plannerReady = '1';
})();
