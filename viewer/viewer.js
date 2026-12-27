// THE VIEWER PAGE -- open a file, build the house, pick a painter, turn it.
//
// Opens a .draft (the drawing as SAVE writes it) or a SAVE AS ZIP (the
// drafter's own zip reader, zip-bundle.js, finds the drawing inside).
// Builds the faces once (house-mesh.js) and hands them to whichever painter
// this browser can run: WebGL when it can, plain canvas when it cannot, and
// the PAINTER chips let you force either one.
//
// window.DraftViewer is the page's handle, for the spec and for later phases
// (EXPORT writes `state.shown`, what is on screen).
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  // THE CUT IS SOLID BLACK (jb, 29 Nov 2026: "maybe all the cut surface we
  // could just go BLACK ... don't worry about showing the seperate foundation
  // and wood walls"): every wall, floor and footing a SECTION opens reads as
  // poché, not as an empty grey box.
  const LOOK = { background: '#dfe6ee', ambient: 0.42, edges: true, textures: true, section: false, cutColour: '#000000', style: 'colour' };
  const PAINTER_KEY = 'draft-viewer-painter';

  const state = {
    name: null,
    faces: [],
    counts: null,
    camera: null,
    painterWanted: 'auto',   // 'auto' | 'webgl' | 'plain'
    painter: null,
    webglOk: false,
    frames: 0,
    lastDrawn: 0,
    brand: 'RUFF 3D',
    groups: [],          // [{ id, name }] the level chips, lowest first
    hidden: new Set(),   // group ids switched off
    cut: { axis: 'off', at: 0.5, flip: false },
    shown: [],           // the faces the painter has now (levels and cut applied)
    // WHAT IS ON SCREEN (hologram-panel.js, mirror-view.js, jb 3 Dec 2026):
    // `whole` is the house as built; `solo` one suite built on its own (SHOW
    // ONLY) in its place; either is mirrored by REVERSE into `faces`.
    // `holoOff` holds the holograms (face.hologram ids) switched off.
    whole: null,
    solo: null,
    mirror: { z: 1 },
    holoOff: new Set(),
    // THE LENS (lens.js, jb 29 Nov 2026): how wide the camera sees, in
    // degrees top to bottom, one for turning the house round and one for
    // WALK. These are the lenses the viewer always had, so nothing changes
    // until the LENS slider is moved.
    lens: { orbit: 40, walk: 65 },
  };

  // THE NAME FOLLOWS THE SKIN (jb, 26 Nov 2026: "ROUGH 3D / RUFF 3D"). The
  // same pick MODEL makes: ?theme= first, then the skin the drafter chose
  // (localStorage 'draft-skin'), then the door the visit came in by.
  function brandName() {
    const P = window.DraftPalette;
    const themes = P ? P.THEMES : ['ruff', 'rough'];
    let theme = new URLSearchParams(location.search).get('theme');
    if (!themes.includes(theme)) {
      try { theme = (JSON.parse(localStorage.getItem('draft-skin') || 'null') || {}).theme; } catch (e) { theme = null; }
    }
    if (!themes.includes(theme)) theme = P ? P.homeTheme() : 'ruff';
    return { theme, name: theme === 'rough' ? 'ROUGH 3D' : 'RUFF 3D' };
  }

  const readPref = () => { try { return localStorage.getItem(PAINTER_KEY); } catch (e) { return null; } };
  const writePref = v => { try { localStorage.setItem(PAINTER_KEY, v); } catch (e) { /* private window */ } };

  function setStatus(text, warn) {
    const el = $('status');
    el.textContent = text;
    el.classList.toggle('warn', !!warn);
    // Something went wrong: nothing is on its way any more.
    if (warn) waiting(false);
  }

  // ── PAINTERS ───────────────────────────────────────────────────────────
  function choosePainter() {
    const want = state.painterWanted;
    // FREEHAND is drawn on the picture, stroke by stroke: the plain painter
    // only (render-style.js), whatever PAINTER says.
    const RS = window.DraftRenderStyle;
    const plainOnly = !!(RS && RS.of(LOOK.style).plainOnly);
    const useWebgl = !plainOnly && (want === 'webgl' || want === 'auto') && state.webglOk;
    const kind = useWebgl ? 'webgl' : 'plain';
    if (state.painter && state.painter.kind === kind) return;
    if (state.painter) state.painter.dispose();
    state.painter = null;
    $('gl').hidden = kind !== 'webgl';
    $('plain').hidden = kind !== 'plain';
    if (kind === 'webgl') {
      try {
        state.painter = window.DraftPaintWebGL.create($('gl'));
      } catch (e) {
        // The test said yes and the context still failed: say so, and
        // fall back rather than show nothing.
        state.webglOk = false;
        $('gl').hidden = true; $('plain').hidden = false;
        state.painter = window.DraftPaintCanvas.create($('plain'));
      }
    } else {
      state.painter = window.DraftPaintCanvas.create($('plain'));
    }
    if (state.faces.length) state.painter.setFaces(state.shown);
    showPainterChips();
  }

  function showPainterChips() {
    document.querySelectorAll('[data-painter]').forEach(btn => {
      btn.classList.toggle('lit', btn.dataset.painter === state.painterWanted);
      if (btn.dataset.painter === 'webgl') btn.disabled = !state.webglOk;
    });
    const using = state.painter ? state.painter.kind : null;
    const RS = window.DraftRenderStyle;
    $('painter-note').textContent = using === 'webgl' ? 'WEBGL'
      : !state.webglOk ? 'PLAIN (no WebGL on this computer)'
      : RS && RS.of(LOOK.style).plainOnly && state.painterWanted !== 'plain' ? `PLAIN (${RS.of(LOOK.style).label} draws plain)` : 'PLAIN';
    document.body.dataset.painter = using || '';
  }

  let queued = false;
  function redraw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (!state.painter || !state.camera) return;
      // WHILE WALKING (walk.js) the plain painter draws a half-size picture,
      // stretched to the window, and the full one once you stop.
      let size;
      if (state.lowRes && state.painter.kind === 'plain') {
        const c = $('plain'), dpr = window.devicePixelRatio || 1;
        size = { W: Math.max(1, Math.round(c.clientWidth * dpr * 0.5)), H: Math.max(1, Math.round(c.clientHeight * dpr * 0.5)) };
      }
      // THE BRUSH STYLES (VAN GOGH, MONET) take a moment to paint: while
      // the house is being turned they draw without the brush, and paint
      // it in once the house is still.
      let look = LOOK;
      const RSx = window.DraftRenderStyle;
      if (RSx && (RSx.of(LOOK.style).brush || RSx.of(LOOK.style).views) && state.painter.kind === 'plain') {
        const now = performance.now();
        const moving = now - (state.lastAsk || 0) < 350;
        state.lastAsk = now;
        if (moving) {
          look = { ...LOOK, quick: true };
          clearTimeout(state.settle);
          state.settle = setTimeout(() => { state.lastAsk = 0; redraw(); }, 350);
        }
      }
      keepAboveGround();
      // Which way the house faces, for things set round it (DALI's figures).
      LOOK.frontYaw = frontYaw();
      state.lastDrawn = state.painter.render(state.camera, look, size);
      state.frames += 1;
      // The spot is remembered for next time (spot-memory.js).
      if (!EMBED && window.DraftViewerSpots) window.DraftViewerSpots.seen(state.camera);
      if (EMBED) toParent({ type: 'draft-viewer-camera', camera: state.camera });
      document.body.dataset.frames = String(state.frames);
      window.dispatchEvent(new Event('draft-viewer-drawn'));
    });
  }

  // ── LEVELS AND THE SECTION CUT ─────────────────────────────────────────
  //
  // Neither changes the house: they choose which of its faces go to the
  // painter. A level chip leaves a whole level out (house-mesh.js tags each
  // face with its level); the SECTION cuts every face at one plane and keeps
  // one side, and the painter shows what the cut opens up in the cut colour.
  // The LEVELS chips are gone from the page (jb, 28 Nov 2026: SECTION's
  // PLAN cut does the same job with fewer buttons); `state.hidden` stays so
  // a level can still be left out by code, and is empty on every load.
  function showLevelChips() {
    const box = $('levels');
    if (!box) return;
    box.textContent = '';
    state.groups.forEach(g => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.level = g.id;
      b.textContent = g.name;
      b.title = `Show or hide ${g.name}`;
      b.classList.toggle('lit', !state.hidden.has(g.id));
      b.addEventListener('click', () => {
        if (state.hidden.has(g.id)) state.hidden.delete(g.id); else state.hidden.add(g.id);
        b.classList.toggle('lit', !state.hidden.has(g.id));
        applyView();
      });
      box.appendChild(b);
    });
  }

  // The cut plane: keep the side of `axis` at or below `value` (or above,
  // flipped). x and z cut upright, y takes the top off like a plan.
  function cutPlane() {
    const c = state.cut;
    if (c.axis === 'off' || !state.bounds) return null;
    const lo = state.bounds.lo[c.axis], hi = state.bounds.hi[c.axis];
    // PLAN's slider runs from the slab to the ridge; a little in from each
    // end on the others so the far end still cuts something.
    const value = lo + (hi - lo) * c.at;
    return { axis: c.axis, value, keepBelow: !c.flip };
  }

  // Sutherland-Hodgman against one axis-aligned plane, keeping each kept
  // edge's seam flag; an edge made along the cut is a real edge (it outlines
  // the section).
  function clipFace(f, plane) {
    const { axis, value, keepBelow } = plane;
    const inside = p => (keepBelow ? p[axis] <= value + 1e-9 : p[axis] >= value - 1e-9);
    const pts = f.pts, n = pts.length;
    if (pts.every(inside)) return f;
    if (!pts.some(inside)) return null;
    const out = [], seams = [];
    const cross = (p, q) => {
      const t = (value - p[axis]) / (q[axis] - p[axis]);
      return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t };
    };
    for (let i = 0; i < n; i += 1) {
      const p = pts[i], q = pts[(i + 1) % n];
      const seam = !!(f.seams && f.seams[i]);
      const pin = inside(p), qin = inside(q);
      if (pin) {
        out.push(p); seams.push(seam);
        if (!qin) { out.push(cross(p, q)); seams.push(false); }
      } else if (qin) {
        out.push(cross(p, q)); seams.push(seam);
      }
    }
    if (out.length < 3) return null;
    const g = { ...f, pts: out };
    if (seams.some(Boolean)) g.seams = seams; else delete g.seams;
    return g;
  }

  // Grade, where SCENE cuts the house off at the ground; null otherwise.
  // The ARTIST painters that paint the SCENE in their own style cut at
  // grade too (render-style.js `scene`).
  function sceneGrade() {
    const RSg = window.DraftRenderStyle;
    const on = LOOK.backdrop === 'scene' || !!(RSg && RSg.of(LOOK.style).scene);
    return on && state.dirt && Number.isFinite(state.dirt.top) ? state.dirt.top - 0.01 : null;
  }

  // SCENE keeps the eye above the grass (jb: "don't allow the user to
  // rotate under for that one"): the turn stops a foot over grade. The
  // other backgrounds turn all the way round. WALK is left alone.
  function keepAboveGround() {
    const g = sceneGrade();
    if (g == null || !state.camera || document.body.dataset.walking === '1') return;
    const c = state.camera, minY = g + 1;
    const eye = window.DraftViewerCamera.eyeOf(c);
    if (eye.y >= minY) return;
    const s = (minY - c.target.y) / c.dist;
    if (s >= 1) return;
    state.camera = { ...c, pitch: Math.asin(Math.max(-1, s)) * 180 / Math.PI };
  }

  // The faces to show for a background: `grassAt` is grade when SCENE
  // stands the house in the ground (sceneGrade()), else null. The 3D page's
  // REAL ESTATE sheet asks for its own (a window in SCENE while the viewer
  // is on WHITE, or the other way round).
  function shownFor(grassAt) {
    let plane = cutPlane();
    // SCENE's PLAN cut stops at the grass: the house stands in the ground,
    // so a cut lower down would open a gap between the grass and the cut
    // walls. Down there it looks into the basement from grade.
    if (plane && grassAt != null && plane.axis === 'y' && plane.keepBelow && plane.value < grassAt + 0.02) plane = { ...plane, value: grassAt + 0.02 };
    const off = state.holoOff;
    let list = state.faces.filter(f => (!f.group || !state.hidden.has(f.group)) && !(f.hologram && off.has(f.hologram)));
    // SCENE (backdrop.js, jb 6 Dec 2026: "for the one with the trees and
    // grass can we not show anything under the 'site' surface"): the house
    // stands in the ground. The dirt is not drawn; a see-through skirt round
    // the ground's edge hides what is below grade from outside (house-mesh.js
    // sceneRim), and the grass hides the rest from above. What is down in
    // the house's hole and its WINDOW WELLS is seen (jb, 6 Dec 2026: "the
    // window well has the green in it should show the hole with the
    // gravel"; the basement read as grass when the floors were cut off).
    // The holes cut by hand keep their dirt sides.
    const buried = grassAt;
    let rim = [];
    if (buried != null && state.dirt && !state.hidden.has('ground')) {
      let lo = state.dirt.bottom;
      list.forEach(f => f.pts.forEach(q => { if (q.y < lo) lo = q.y; }));
      rim = window.DraftMirrorView.mirrorFaces(window.DraftHouseMesh.sceneRim(state.dirt, lo - 1), mirrorCentre(), 1, state.mirror.z);
    }
    if (plane) list = list.map(f => clipFace(f, plane)).filter(Boolean);
    // EXPORT still writes the whole house as cut, below grade too: SCENE is
    // only how it is shown.
    const exportable = list;
    if (buried != null) {
      list = list.filter(f => f.kind !== 'dirt' || f.hole);
      list.push(...(plane ? rim.map(f => clipFace(f, plane)).filter(Boolean) : rim));
    }
    // The dirt under the grass is a solid: its cut face is brown and
    // hatched, not the poché of a wall (house-mesh.js dirtCaps). It is cut
    // unmirrored and mirrored after (mirror-view.js).
    if (plane && (buried == null || plane.axis !== 'y') && state.dirt && !state.hidden.has('ground')) {
      const M = window.DraftMirrorView, c = mirrorCentre(), sz = state.mirror.z;
      list.push(...M.mirrorFaces(window.DraftHouseMesh.dirtCaps(state.dirt, M.unmirrorPlane(plane, c, 1, sz)), c, 1, sz));
    }
    return { list, exportable, plane };
  }

  function applyView() {
    const grassAt = sceneGrade();
    state.sceneOn = grassAt != null;
    const { list, exportable, plane } = shownFor(grassAt);
    state.exportable = exportable;
    state.shown = list;
    LOOK.section = !!plane;
    if (state.painter) state.painter.setFaces(list);
    document.body.dataset.shown = String(list.length);
    $('export-open').disabled = !list.length;
    $('print-open').disabled = !list.length;
    if ($('photo-open')) $('photo-open').disabled = !list.length;
    window.dispatchEvent(new Event('draft-viewer-shown'));
    if (!$('print').hidden) showPrintPanel();
    redraw();
  }

  // The middle of the box the house stands in: REVERSE mirrors
  // about it, so the box itself does not move.
  function mirrorCentre() {
    const b = state.bounds;
    return b ? { x: (b.lo.x + b.hi.x) / 2, z: (b.lo.z + b.hi.z) / 2 } : { x: 0, z: 0 };
  }

  // The faces to show: the whole house or the one suite, as mirrored. The
  // painters, the cut and WALK all read `state.faces` and `state.bounds`.
  function useFaces() {
    const base = state.solo || state.whole;
    if (!base) return;
    state.bounds = base.bounds;
    state.dirt = base.dirt || null;
    // A face `off` is built but not shown: the infill a railing does not
    // have now (house-mesh.js buildRailings), there for the EXT FINISH swap.
    const shown = base.faces.some(f => f.off) ? base.faces.filter(f => !f.off) : base.faces;
    state.faces = window.DraftMirrorView.mirrorFaces(shown, mirrorCentre(), 1, state.mirror.z);
    applyView();
  }

  function showMirrorChips() {
    $('mirror-reverse').classList.toggle('lit', state.mirror.z < 0);
    document.body.dataset.mirror = state.mirror.z < 0 ? 'reverse' : '';
  }

  // REVERSE: the plan front for back on the screen. The left-for-right
  // FLIP that sat beside it was taken off (jb, 6 Dec 2026: "isn't needed").
  function mirror() {
    state.mirror.z = -state.mirror.z;
    showMirrorChips();
    useFaces();
  }

  function showCutChips() {
    document.querySelectorAll('[data-cut]').forEach(b => b.classList.toggle('lit', b.dataset.cut === state.cut.axis));
    $('cut-at').disabled = state.cut.axis === 'off';
    $('cut-flip').disabled = state.cut.axis === 'off';
    $('cut-flip').classList.toggle('lit', state.cut.flip);
  }

  // ── PLEASE WAIT ────────────────────────────────────────────────────────
  // jb, 26 Dec 2026, with a 29-suite building on its way and the page still
  // asking for a file: "so they realize that it will be coming soon and don't
  // close it out". Up from the ask until the house is on the screen, or until
  // the status line says what went wrong.
  const WAIT_TEXT = 'Please wait, the plan is loading...';
  const LONG_WAIT_MS = 45000;
  let longWait = 0;
  function waiting(on) {
    clearTimeout(longWait);
    if (!on) { delete document.body.dataset.loading; return; }
    $('loading-text').textContent = WAIT_TEXT;
    document.body.dataset.loading = '1';
    longWait = setTimeout(() => {
      $('loading-text').textContent = 'Still loading. If nothing shows up, close this tab and open the plan again.';
    }, LONG_WAIT_MS);
  }
  // Building the house holds the page still, so the message has to be on the
  // screen first. A tab in the background paints nothing: the clock lets it on.
  const painted = () => new Promise(done => {
    setTimeout(done, 250);
    requestAnimationFrame(() => setTimeout(done, 0));
  });

  // ── OPENING A FILE ─────────────────────────────────────────────────────
  async function readDrawing(file) {
    const Z = window.DraftZipBundle;
    if (Z && await Z.looksLikeZip(file)) {
      const bundle = await Z.readBundle(file);
      return { saved: JSON.parse(await bundle.drawingFile.text()), name: bundle.drawingFile.name, zip: true };
    }
    const saved = JSON.parse(await file.text());
    // A locked copy (locked-copy.js): the house as built, no drawing to read.
    const L = window.DraftLockedCopy;
    if (L && L.isLocked(saved)) return { locked: saved, name: file.name, zip: false };
    return { saved, name: file.name, zip: false };
  }

  // pre: a locked copy's view (locked-copy.js openView): the house already
  // built, with `saved` only its plan turn and project name.
  function loadDrawing(saved, name, pre) {
    const t0 = performance.now();
    const built = pre ? pre.built : window.DraftHouseMesh.build(saved);
    state.saved = saved;
    state.printBuilt = pre ? pre.print || null : null;
    state.lockedFile = pre ? pre.file || null : null;
    state.whole = { faces: built.faces, bounds: built.bounds, dirt: built.dirt || null };
    state.solo = null;
    state.mirror = { z: 1 };
    state.holoOff = new Set();
    state.faces = built.faces.some(f => f.off) ? built.faces.filter(f => !f.off) : built.faces;
    state.counts = built.counts;
    state.stack = built.stack;
    state.name = name || 'drawing';
    state.bounds = built.bounds;
    window.DraftViewerCamera.setReach(built.bounds);
    state.dirt = built.dirt || null;
    state.groups = built.groups || [];
    // Back where this house was last turned round to (spot-memory.js), or
    // the whole house in the window.
    const kept = !EMBED && window.DraftViewerSpots ? window.DraftViewerSpots.drone(state) : null;
    state.camera = kept ? withLens(kept) : home(false);
    state.hidden = new Set();
    showLevelChips();
    showMirrorChips();
    applyView();
    window.dispatchEvent(new Event('draft-viewer-loaded'));
    $('drop-hint').hidden = state.faces.length > 0;
    waiting(false);
    document.title = `${state.name} - ${state.brand}`;
    const c = built.counts;
    const extra = [[c.windows, 'windows'], [c.doors, 'doors'], [c.stairs, 'stairs'], [c.decks, 'decks'], [c.beams, 'beams'], [c.posts, 'posts'], [c.railings, 'railings'], [c.fixtures, 'fixtures'], [c.holograms, 'holograms']]
      .filter(([n]) => n > 0).map(([n, w]) => `, ${n} ${n === 1 ? w.replace(/s$/, '') : w}`).join('');
    setStatus(`${state.name}: ${c.walls} walls, ${c.foundationWalls} foundation walls, ${c.floors} floors, ${c.roofs} roofs, ${c.gables} gable ends${extra}`
      + ` (${Math.round(performance.now() - t0)} ms)`, !state.faces.length);
    document.body.dataset.loaded = String(state.faces.length);
    redraw();
    // SIGNS (signs.js, jb 17 Dec 2026): their fonts load on first use, so a
    // house with lettering is built once without it and again, in place,
    // when the fonts are in -- the camera left where it is.
    const SG = window.DraftSigns;
    if (!pre && SG && Array.isArray(saved.signs) && saved.signs.length && SG.missing(saved.signs).length) {
      SG.load(saved.signs).then(() => {
        if (state.saved !== saved) return;
        const again = window.DraftHouseMesh.build(saved);
        state.whole = { faces: again.faces, bounds: again.bounds, dirt: again.dirt || null };
        state.counts = again.counts;
        state.groups = again.groups || [];
        useFaces();
        document.body.dataset.loaded = String(state.faces.length);
        document.body.dataset.signsLoaded = String(again.counts.signs || 0);
      });
    } else if (SG) document.body.dataset.signsLoaded = String(built.counts.signs || 0);
    return built;
  }

  async function openFile(file) {
    if (!file) return null;
    setStatus(`Opening ${file.name}...`);
    waiting(true);
    try {
      const { saved, name, locked } = await readDrawing(file);
      await painted();
      if (locked) {
        const view = await window.DraftLockedCopy.openView(locked);
        return loadDrawing({ planTurn: view.planTurn, projectInfo: view.projectInfo || {} }, name,
          { built: view.built, print: view.print, file: locked });
      }
      return loadDrawing(saved, name);
    } catch (e) {
      setStatus(`Could not open ${file.name}: ${e && e.message ? e.message : e}`, true);
      document.body.dataset.loaded = 'error';
      return null;
    }
  }

  // ── MOUSE, WHEEL, KEYS, TOUCH ──────────────────────────────────────────
  function wireControls(stage) {
    const C = window.DraftViewerCamera;
    let drag = null;
    // The EXPORT panel floats over the stage: presses on it are its own.
    // So is the view-button bar on a sheet (?embed=1), the NOTEPAD, its
    // tab, the bone at the foot, and the WALK thumb pad.
    const onPanel = e => !!(e.target.closest && e.target.closest('.panel, #embed-bar, #pad, #pad-tab, #bone-foot, #walk, #walk-reset, #walk-pad'));
    stage.addEventListener('contextmenu', e => { if (!onPanel(e)) e.preventDefault(); });
    stage.addEventListener('pointerdown', e => {
      if (!state.camera || onPanel(e)) return;
      stage.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.button === 1 || e.shiftKey || e.ctrlKey };
    });
    stage.addEventListener('pointermove', e => {
      if (!drag || !state.camera) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      state.camera = drag.pan ? C.pan(state.camera, dx, dy, stage.clientHeight)
        : C.orbit(onHouse(state.camera, 0.35), -dx * 0.4, dy * 0.3);
      redraw();
    });
    const end = () => { drag = null; };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    stage.addEventListener('wheel', e => {
      if (!state.camera || onPanel(e)) return;
      e.preventDefault();
      // Wheels that count in lines or pages (Firefox) evened out to pixels.
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      zoomToward(e.clientX, e.clientY, Math.exp(dy * 0.0015));
    }, { passive: false });
    // The spot under the cursor stays put as the drone flies in or out
    // (jb, 3 Dec 2026), like the 2D editor. Off the house, the spot is at
    // the turn pivot's depth.
    function zoomToward(x, y, factor) {
      const r = stage.getBoundingClientRect();
      if (!r.height) { state.camera = C.zoom(state.camera, factor); redraw(); return; }
      const ox = x - (r.left + r.width / 2), oy = y - (r.top + r.height / 2);
      const depth = C.rayDepth(state.camera, state.shown, ox, oy, r.height);
      state.camera = C.zoomAt(state.camera, factor, ox, oy, r.height, depth);
      redraw();
    }
    window.addEventListener('keydown', e => {
      if (!state.camera || e.target.closest('input,select,textarea')) return;
      const step = 15;   // degrees a press, like the 3D ISO arrows
      const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
      if (moves[e.key]) {
        state.camera = C.orbit(onHouse(state.camera, 1), moves[e.key][0], moves[e.key][1]);
      } else if (e.key === '+' || e.key === '=') state.camera = C.zoom(state.camera, 0.85);
      else if (e.key === '-') state.camera = C.zoom(state.camera, 1 / 0.85);
      else if (e.key === 'f' || e.key === 'F' || e.key === 'Home') fit();
      else return;
      e.preventDefault();
      redraw();
    });
    // Two fingers pinch to zoom; pointer events already give one-finger orbit.
    let pinch = null;
    stage.addEventListener('touchstart', e => {
      if (e.touches.length === 2) {
        drag = null;
        pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      }
    }, { passive: true });
    stage.addEventListener('touchmove', e => {
      if (e.touches.length !== 2 || !pinch || !state.camera) return;
      const [a, b] = e.touches;
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      // About the spot between the two fingers, as the wheel is about the cursor.
      zoomToward((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2, pinch / Math.max(d, 1));
      pinch = d;
    }, { passive: true });
    stage.addEventListener('touchend', () => { pinch = null; });
  }

  // THE DRONE TURNS ROUND THE MIDDLE OF THE HOUSE (jb, 4 Dec 2026: "when
  // moving the drone around the camera location of focus could be the very
  // middle of the house so it stays in the middle when they spin it"). A
  // slide or a wheel zoom moves the turn pivot off the house; the next turn
  // glides it back. The drone stays where it is and turns its nose, a
  // share `k` of the way each mouse move (1 = all at once, for the arrow
  // keys), so the house slides smoothly to the middle as the turn starts.
  // Zoomed in close (the eye inside the house's own size, e.g. on a door
  // after a wheel zoom), the turn stays round that spot, as before.
  let middleOf = { faces: null, at: null };
  function houseMiddle() {
    if (middleOf.faces === state.faces) return middleOf.at;
    let lo = { x: Infinity, y: Infinity, z: Infinity }, hi = { x: -Infinity, y: -Infinity, z: -Infinity };
    const grow = f => f.pts.forEach(p => {
      lo = { x: Math.min(lo.x, p.x), y: Math.min(lo.y, p.y), z: Math.min(lo.z, p.z) };
      hi = { x: Math.max(hi.x, p.x), y: Math.max(hi.y, p.y), z: Math.max(hi.z, p.z) };
    });
    // The house itself: not the grass, nor the holograms beside it (a
    // file of holograms only turns round all of them).
    const own = state.faces.filter(f => f.group !== 'ground' && !f.hologram);
    (own.length ? own : state.faces.filter(f => f.group !== 'ground')).forEach(grow);
    let at = null;
    if (Number.isFinite(lo.x)) {
      // The middle height of the house as it stands out of the ground, not
      // pulled down by footings buried under the grass.
      const grade = state.dirt && Number.isFinite(state.dirt.top) ? state.dirt.top : lo.y;
      const bottom = Math.min(Math.max(lo.y, grade), hi.y);
      at = { x: (lo.x + hi.x) / 2, y: (bottom + hi.y) / 2, z: (lo.z + hi.z) / 2,
        reach: Math.hypot(hi.x - lo.x, hi.y - bottom, hi.z - lo.z) / 2 };
    }
    middleOf = { faces: state.faces, at };
    return at;
  }
  function onHouse(c, k) {
    const m = houseMiddle();
    if (!m || !c) return c;
    const C = window.DraftViewerCamera;
    const e = C.eyeOf(c);
    if (Math.hypot(e.x - m.x, e.y - m.y, e.z - m.z) < m.reach * 1.2) return c;   // close up
    const t = c.target;
    const off = Math.hypot(t.x - m.x, t.y - m.y, t.z - m.z);
    if (off < 0.01) return c;
    const f = k >= 1 || off < 0.05 ? 1 : k;
    return C.aimAt(c, { x: t.x + (m.x - t.x) * f, y: t.y + (m.y - t.y) * f, z: t.z + (m.z - t.z) * f });
  }

  // `view` (optional) { turn, pitch, fill }: another angle than the house's
  // own start, as SHOW ONLY looks down into a suite.
  function fit(view) {
    if (!state.faces.length) return;
    let lo = { x: Infinity, y: Infinity, z: Infinity }, hi = { x: -Infinity, y: -Infinity, z: -Infinity };
    // On the house: the GROUND (grass and dirt) is a margin round it, not part of it.
    state.faces.filter(f => f.group !== 'ground').forEach(f => f.pts.forEach(p => {
      lo = { x: Math.min(lo.x, p.x), y: Math.min(lo.y, p.y), z: Math.min(lo.z, p.z) };
      hi = { x: Math.max(hi.x, p.x), y: Math.max(hi.y, p.y), z: Math.max(hi.z, p.z) };
    }));
    // From the same front-and-a-bit-of-the-side angle the house opens at.
    state.camera = startCamera({ lo, hi }, stageAspect(), view);
    redraw();
  }

  // Where a house starts: the whole of it (grass and all) in the window,
  // as it first opens. RESET (spot-memory.js) comes back here. Like a real
  // estate photo (jb, 3 Dec 2026): the front (E1, whichever way the house
  // is turned) to the camera with a bit of the right-hand side showing,
  // the drone a little above eye height looking slightly down.
  const START = Object.freeze({ turn: 25, pitch: 12, fill: 0.8 });
  function startCamera(bounds = state.bounds, aspect = stageAspect(), view = START) {
    if (!bounds) return state.camera;
    const v = { ...START, ...(view || {}) };
    const base = { target: { x: 0, y: 0, z: 0 }, yaw: (frontYaw() + v.turn + 360) % 360, pitch: v.pitch, dist: 100, fov: 40 };
    return withLens(window.DraftViewerCamera.frame(base, bounds, aspect, v.fill));
  }
  function home(draw = true) {
    if (!state.bounds) return state.camera;
    state.camera = startCamera();
    if (draw) redraw();
    return state.camera;
  }

  // The camera FIT and a newly opened house get, at the LENS chosen: pulled
  // in or out so the house fills the window the same at any lens (at the
  // NORMAL lens exactly the camera it always was).
  function withLens(cam) {
    const fov = state.lens.orbit;
    if (!(fov > 0) || fov === cam.fov) return cam;
    const t = d => Math.tan(d * Math.PI / 360);
    return { ...cam, fov, dist: cam.dist * t(cam.fov) / t(fov) };
  }

  // ── EXPORT ─────────────────────────────────────────────────────────────
  //
  // 1 bone a file (jb, 25 Nov 2026), taken once the file is written: a
  // cancelled save picker costs nothing, and at 0 bones the press is refused
  // in words. What goes in the file is what is on screen (state.shown), so
  // a level switched off or a section cut exports that way.
  const UNIT_KEY = 'draft-viewer-unit';
  const exportCost = () => {
    const W = window.DraftBoneWallet;
    return W && W.COSTS.export3d ? W.COSTS.export3d : 1;
  };
  const bonesWord = n => (window.DraftBoneWallet ? window.DraftBoneWallet.bonesWord(n) : `${n} bone${n === 1 ? '' : 's'}`);
  const held = () => (window.DraftBoneWallet ? window.DraftBoneWallet.read().balance : 0);

  function exportUnit() {
    let u = null;
    try { u = localStorage.getItem(UNIT_KEY); } catch (e) { u = null; }
    return window.DraftExportWriters.UNITS[u] ? u : 'ft';
  }

  function showExportToll(said) {
    const el = $('export-toll');
    const cost = exportCost(), have = held();
    const short = have < cost;
    el.textContent = said || (short
      ? `An export costs ${bonesWord(cost)} and you have ${have}. A free bone drips in every hour. Turning the house round is free.`
      : `Each file costs ${bonesWord(cost)} (you have ${have}).`);
    el.classList.toggle('warn', short && !said);
  }

  function showExportPanel() {
    const X = window.DraftExportWriters;
    const unit = exportUnit();
    document.querySelectorAll('[data-unit]').forEach(b => b.classList.toggle('lit', b.dataset.unit === unit));
    const box = $('export-formats');
    box.textContent = '';
    X.FORMATS.forEach(f => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.export = f.id;
      const label = document.createElement('b');
      label.textContent = f.label;
      const note = document.createElement('span');
      note.textContent = f.metresOnly || unit === 'm' ? f.note : `${f.note}, ${X.UNITS[unit].label.toLowerCase()}`;
      b.append(label, note);
      b.addEventListener('click', () => exportFile(f.id));
      box.appendChild(b);
    });
    showExportToll();
  }

  // Write the blob where the person says (the save picker), or into the
  // downloads folder where the browser has no picker. Resolves false when
  // the picker was cancelled.
  async function writeOut(file) {
    if (window.showSaveFilePicker) {
      let handle;
      try {
        const ext = file.name.slice(file.name.lastIndexOf('.'));
        handle = await window.showSaveFilePicker({
          suggestedName: file.name,
          types: [{ description: `${ext.slice(1).toUpperCase()} file`, accept: { [file.mime || 'application/octet-stream']: [ext] } }],
        });
      } catch (e) {
        if (e && e.name === 'AbortError') return false;
        throw e;
      }
      const w = await handle.createWritable();
      await w.write(file.blob);
      await w.close();
      return true;
    }
    const url = URL.createObjectURL(file.blob);
    const a = document.createElement('a');
    a.href = url; a.download = file.name; a.hidden = true;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }

  let exporting = false;
  async function exportFile(id) {
    if (exporting || !state.shown.length) return null;
    const W = window.DraftBoneWallet;
    const cost = exportCost();
    if (!W || held() < cost) { showExportToll(); return null; }
    const format = window.DraftExportWriters.FORMATS.find(f => f.id === id);
    const unit = format.metresOnly ? 'm' : exportUnit();
    const base = String(state.name || 'house').replace(/\.(draft|json|zip)$/i, '').replace(/[\\/:*?"<>|]+/g, '-') || 'house';
    exporting = true;
    try {
      showExportToll(`Writing the ${format.label}...`);
      const file = await window.DraftExportWriters.exportAs(id, state.exportable || state.shown, base, unit);
      const written = await writeOut(file);
      if (!written) { showExportToll(`${format.label} not saved: the save was cancelled, no bone taken. Each file costs ${bonesWord(cost)} (you have ${held()}).`); return null; }
      W.spend(cost);
      window.dispatchEvent(new CustomEvent('draft-bones-changed'));
      showExportToll(`Saved ${file.name} (${bonesWord(cost)}, ${held()} left).`);
      document.body.dataset.exported = file.name;
      return file;
    } catch (e) {
      showExportToll(`Could not write the ${format.label}: ${e && e.message ? e.message : e}. No bone taken.`);
      return null;
    } finally {
      exporting = false;
    }
  }

  function wireExport() {
    $('export-open').addEventListener('click', () => {
      const panel = $('export');
      closeOthers('export');
      panel.hidden = !panel.hidden;
      $('export-open').classList.toggle('lit', !panel.hidden);
      if (!panel.hidden) showExportPanel();
    });
    $('export-close').addEventListener('click', () => closePanel('export'));
    document.querySelectorAll('[data-unit]').forEach(b => b.addEventListener('click', () => {
      try { localStorage.setItem(UNIT_KEY, b.dataset.unit); } catch (e) { /* private window */ }
      showExportPanel();
    }));
    // A bone spent in a drafter tab, or dripped in, shows here too.
    window.addEventListener('storage', e => { if (e.key === 'draft-bone-wallet' && !$('export').hidden) showExportToll(); });
    window.addEventListener('draft-bones-changed', () => { if (!$('export').hidden && !exporting) showExportToll(); });
    // REALISTIC's photos (backdrop.js) come after the first picture: paint again.
    window.addEventListener('draft-backdrop-photo', () => redraw());
  }

  // ── PRINT MODEL ────────────────────────────────────────────────────────
  //
  // Phase 6 (jb, 26 Nov 2026: "go Sir !!"). The panel builds the print house
  // (print-model.js) at the scale picked, lists each piece's size on the bed,
  // and writes a 3MF or STL for 5 bones (bone-wallet.js COSTS), taken once the file is written, the
  // same rule as EXPORT. What prints is the levels switched on.
  const PRINT_KEY = 'draft-viewer-print';
  const printCost = () => {
    const W = window.DraftBoneWallet;
    return W && W.COSTS.printModel ? W.COSTS.printModel : 5;
  };
  function printPrefs() {
    let got = {};
    try { got = JSON.parse(localStorage.getItem(PRINT_KEY) || '{}') || {}; } catch (e) { got = {}; }
    const P = window.DraftPrintModel;
    return {
      scale: P.SCALES.some(sc => sc.id === got.scale) ? got.scale : '96',
      split: got.split === 'one' ? 'one' : 'lift',
      format: got.format === 'stl' ? 'stl' : '3mf',
    };
  }
  function setPrintPref(key, value) {
    const next = { ...printPrefs(), [key]: value };
    try { localStorage.setItem(PRINT_KEY, JSON.stringify(next)); } catch (e) { /* private window */ }
  }

  function closePanel(id) {
    if (!$(id)) return;
    if (id === 'drafter-ask' && askWaiting) { const r = askWaiting; askWaiting = null; r(null); }
    $(id).hidden = true;
    if ($(`${id}-open`)) $(`${id}-open`).classList.remove('lit');
  }
  // One panel at a time over the stage: EXPORT, PRINT MODEL, TAKE PHOTO,
  // PROJECTS and the bone's card all sit in the same corner.
  const PANELS = ['export', 'print', 'photo', 'projects', 'spend', 'files', 'holos', 'extfin', 'drafter-ask'];
  function closeOthers(keep) {
    PANELS.filter(id => id !== keep).forEach(closePanel);
  }

  const sizeWords = ([w, d, h]) => {
    const mm = [w, d, h].map(v => Math.round(v)).join(' × ');
    const inch = [w, d, h].map(v => (v / 25.4).toFixed(1)).join(' × ');
    return `${mm} mm (${inch} in)`;
  };

  // The pieces as they stand for the chips picked: built fresh each time,
  // so a level switched off drops out of the list.
  function printPlan() {
    const P = window.DraftPrintModel, pref = printPrefs();
    const scale = P.SCALES.find(sc => sc.id === pref.scale);
    const pre = state.printBuilt && state.printBuilt[scale.id];
    const placed = pre ? P.place(P.pieces(pre, state.hidden, pref.split), scale.ratio)
      : state.printBuilt ? []
        : state.saved ? P.prepare(state.saved, { ratio: scale.ratio, split: pref.split, hidden: state.hidden }) : [];
    return { pref, scale, placed };
  }

  function showPrintToll(said) {
    const el = $('print-toll');
    const cost = printCost(), have = held();
    const short = have < cost;
    el.textContent = said || (short
      ? `A print file costs ${bonesWord(cost)} and you have ${have}. A free bone drips in every hour. Turning the house round is free.`
      : `Costs ${bonesWord(cost)} (you have ${have}).`);
    el.classList.toggle('warn', short && !said);
  }

  function showPrintPanel() {
    const P = window.DraftPrintModel;
    const { pref, scale, placed } = printPlan();
    const box = $('print-scales');
    box.textContent = '';
    P.SCALES.forEach(sc => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.scale = sc.id;
      b.textContent = sc.label;
      b.classList.toggle('lit', sc.id === pref.scale);
      b.addEventListener('click', () => { setPrintPref('scale', sc.id); showPrintPanel(); });
      box.appendChild(b);
    });
    document.querySelectorAll('[data-split]').forEach(b => b.classList.toggle('lit', b.dataset.split === pref.split));
    document.querySelectorAll('[data-print-format]').forEach(b => b.classList.toggle('lit', b.dataset.printFormat === pref.format));
    const list = $('print-pieces');
    list.textContent = '';
    placed.forEach(pc => {
      const li = document.createElement('li');
      li.dataset.piece = pc.id;
      li.textContent = `${pc.name}: ${sizeWords(pc.size)}`;
      li.classList.toggle('big', !pc.fits);
      list.appendChild(li);
    });
    const big = placed.filter(pc => !pc.fits);
    const fit = $('print-fit');
    fit.textContent = !placed.length ? 'Nothing to print: switch a level on.'
      : big.length ? `${big.map(pc => pc.name).join(', ')} ${big.length === 1 ? 'is' : 'are'} bigger than a ${P.BED_MM} mm bed. Pick a smaller scale${pref.split === 'one' ? ' or LIFT-OFF' : ''}, or split it in the slicer.`
        : `At ${scale.label} every piece fits a ${P.BED_MM} mm bed.`;
    fit.classList.toggle('warn', !placed.length || big.length > 0);
    $('print-go').disabled = !placed.length;
    showPrintToll();
    state.printPlaced = placed;
  }

  let printing = false;
  async function savePrint() {
    if (printing || !state.saved) return null;
    const W = window.DraftBoneWallet;
    const cost = printCost();
    if (!W || held() < cost) { showPrintToll(); return null; }
    const { pref, placed } = printPlan();
    if (!placed.length) return null;
    const base = String(state.name || 'house').replace(/\.(draft|json|zip)$/i, '').replace(/[\\/:*?"<>|]+/g, '-') || 'house';
    printing = true;
    try {
      showPrintToll('Writing the print file...');
      const file = await window.DraftPrintModel.write(placed, base, pref.format);
      const written = await writeOut(file);
      if (!written) { showPrintToll(`Not saved: the save was cancelled, no bone taken. Costs ${bonesWord(cost)} (you have ${held()}).`); return null; }
      W.spend(cost);
      window.dispatchEvent(new CustomEvent('draft-bones-changed'));
      showPrintToll(`Saved ${file.name} (${bonesWord(cost)}, ${held()} left).`);
      document.body.dataset.printed = file.name;
      return file;
    } catch (e) {
      showPrintToll(`Could not write the print file: ${e && e.message ? e.message : e}. No bone taken.`);
      return null;
    } finally {
      printing = false;
    }
  }

  // ── SAVE .DRAFT, LOCKED (locked-copy.js; jb, 3 Dec 2026: "if they save
  // from that location they get the LOCKED version") ─────────────────────
  // Shown only while the drafter's code is on the NOTES pad. Writes the house
  // as a .draft under its own name: it opens on this page as the 3D house
  // (and PRINT MODEL), and opens for editing only where that code is on the
  // pad. Free. A locked copy open here saves as it is.
  // Checking the pad takes a moment per line, so two checks can overlap
  // (a file loading while the pad is typed on): only the latest one shows.
  let lockAsked = 0;
  async function showLockSave() {
    const L = window.DraftLockedCopy, b = $('lock-save');
    if (!L || !b) return null;
    const mine = ++lockAsked;
    let code = null;
    try { code = await L.padCode(); } catch (e) { code = null; }
    if (mine !== lockAsked) return code;
    b.hidden = !code;
    b.disabled = !(state.faces && state.faces.length);
    return code;
  }

  // THE DRAFTER, from SETTINGS (PROJECT INFO's FROM SETTINGS boxes): the
  // locked copy carries name and email for the customer's EMAIL TO DRAFTER.
  function drafterNow() {
    const PM = window.DraftProfileManager, D = window.DraftDrafter;
    const raw = (PM && PM.getActive('settings') && PM.getActive('settings').content
      && PM.getActive('settings').content.model && PM.getActive('settings').content.model.drafter) || {};
    return D ? D.normaliseDrafter(raw) : { name: String(raw.name || ''), email: String(raw.email || '') };
  }
  function keepDrafterEmail(email) {
    const PM = window.DraftProfileManager, D = window.DraftDrafter;
    if (!PM || !D) return;
    const active = PM.getActive('settings');
    const drafter = D.normaliseDrafter({ ...drafterNow(), email });
    PM.saveActive(PM.createPackage('settings', active && active.name, { model: { drafter } }));
  }
  const validEmail = t => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(t || '').trim());

  // No drafter email yet: ask once. Resolves the email, '' for SKIP, or
  // null when the panel was closed.
  let askWaiting = null;
  function askDrafterEmail() {
    const panel = $('drafter-ask');
    if (!panel) return Promise.resolve('');
    if (askWaiting) askWaiting(null);
    closeOthers('drafter-ask');
    panel.hidden = false;
    $('drafter-ask-said').textContent = '';
    $('drafter-ask-email').value = '';
    $('drafter-ask-email').focus();
    return new Promise(resolve => { askWaiting = resolve; });
  }
  function wireDrafterAsk() {
    const panel = $('drafter-ask');
    if (!panel) return;
    const done = value => {
      const r = askWaiting;
      askWaiting = null;
      panel.hidden = true;
      if (r) r(value);
    };
    $('drafter-ask-email').addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') $('drafter-ask-go').click();
    });
    $('drafter-ask-go').addEventListener('click', () => {
      const email = $('drafter-ask-email').value.trim();
      if (!validEmail(email)) {
        $('drafter-ask-said').textContent = 'Type an email like you@example.com, or SKIP.';
        $('drafter-ask-said').classList.add('warn');
        return;
      }
      keepDrafterEmail(email);
      done(email);
    });
    $('drafter-ask-skip').addEventListener('click', () => done(''));
  }

  // The customer copy of the house open here, as text: the open copy as it
  // is, or the drawing locked with the pad code. null when there is no code
  // or the drafter-email ask was closed.
  async function lockedText() {
    const L = window.DraftLockedCopy, M = window.DraftHouseMesh, P = window.DraftPrintModel;
    const code = await showLockSave();
    if (!code) return null;
    if (state.lockedFile) return JSON.stringify(state.lockedFile);
    const drafter = drafterNow();
    if (!validEmail(drafter.email)) {
      setStatus('Your email for EMAIL TO DRAFTER?');
      const email = await askDrafterEmail();
      if (email == null) { setStatus('Not saved.'); return null; }
      drafter.email = email;
    }
    setStatus('Making the customer copy...');
    const built = M.build(state.saved);
    const print = {};
    P.SCALES.forEach(sc => { print[sc.id] = M.build(state.saved, { print: { minFt: P.minFtAt(sc.ratio) } }); });
    // THE REAL ESTATE PLAN PAGES, drawn now and kept in the copy (the copy
    // has no drawing to draw them from later). None, or a failure: the
    // copy is made without them and the 3D page shows no plan button.
    const R = window.DraftViewerRealEstate;
    let sheets = [];
    if (R) {
      setStatus('Drawing the REAL ESTATE PLAN pages...');
      try { sheets = await R.bake(state.saved); } catch (e) { sheets = []; }
      setStatus('Making the customer copy...');
    }
    return L.lock({ saved: state.saved, built, print, code, drafter: { name: drafter.name, email: drafter.email }, sheets });
  }

  let locking = false;
  async function saveLocked() {
    if (locking || !(state.faces && state.faces.length)) return null;
    locking = true;
    try {
      const text = await lockedText();
      if (text == null) return null;
      const base = String(state.name || 'house').replace(/\.(draft|json|zip)$/i, '').replace(/[\\/:*?"<>|]+/g, '-') || 'house';
      const file = { name: `${base}.draft`, mime: 'application/json', blob: new Blob([text], { type: 'application/json' }) };
      if (!await writeOut(file)) { setStatus('Not saved: the save was cancelled.'); return null; }
      setStatus(`Saved ${file.name} (locked: opens here in 3D, opens for editing only with your pad code).`);
      document.body.dataset.lockSaved = file.name;
      return file;
    } catch (e) {
      setStatus(`Could not save the .draft: ${e && e.message ? e.message : e}`, true);
      return null;
    } finally {
      locking = false;
    }
  }

  function wireLockSave() {
    const b = $('lock-save');
    if (!b) return;
    b.addEventListener('click', saveLocked);
    wireDrafterAsk();
    window.addEventListener('draft-viewer-loaded', showLockSave);
    window.addEventListener('draft-pad-changed', showLockSave);   // and the owner signing in or out
    let wait = null;
    document.addEventListener('input', e => {
      if (!(e.target && e.target.closest && e.target.closest('#pad'))) return;
      clearTimeout(wait);
      wait = setTimeout(showLockSave, 500);
    });
    showLockSave();
  }

  function wirePrint() {
    $('print-open').addEventListener('click', () => {
      const panel = $('print');
      closeOthers('print');
      panel.hidden = !panel.hidden;
      $('print-open').classList.toggle('lit', !panel.hidden);
      if (!panel.hidden) showPrintPanel();
    });
    $('print-close').addEventListener('click', () => closePanel('print'));
    document.querySelectorAll('[data-split]').forEach(b => b.addEventListener('click', () => { setPrintPref('split', b.dataset.split); showPrintPanel(); }));
    document.querySelectorAll('[data-print-format]').forEach(b => b.addEventListener('click', () => { setPrintPref('format', b.dataset.printFormat); showPrintPanel(); }));
    $('print-go').addEventListener('click', savePrint);
    window.addEventListener('storage', e => { if (e.key === 'draft-bone-wallet' && !$('print').hidden) showPrintToll(); });
    window.addEventListener('draft-bones-changed', () => { if (!$('print').hidden && !printing) showPrintToll(); });
  }

  // ── EMBEDDED ON A SHEET (?embed=1) ─────────────────────────────────────
  //
  // jb, 27 Nov 2026: a 3D window on the REAL ESTATE PLAN (made by itself)
  // and on CONSTRUCTION LAYOUT (added by the drafter), with the camera his
  // to turn. The sheet pages are 2D and load none of this: view3d-host.js
  // opens this page in a frame and talks to it by message, same site only.
  //   in   draft-viewer-drawing  { drawing, name, camera?, preset? }
  //   in   draft-viewer-preset   { preset }
  //   in   draft-viewer-edit     { on }       the view buttons and DONE show
  //   in   draft-viewer-picture  { id, w, h, camera?, preset?, look?, shift? }
  //   out  draft-viewer-ready, draft-viewer-loaded { camera },
  //        draft-viewer-camera { camera }, draft-viewer-done { camera },
  //        draft-viewer-picture { id, png, camera }
  const EMBED = new URLSearchParams(location.search).get('embed') === '1';
  const PRESETS = Object.freeze({
    'front-left': { turn: -35, pitch: 20 },
    'front': { turn: 0, pitch: 8 },
    'front-right': { turn: 35, pitch: 20 },
    'side': { turn: 90, pitch: 8 },
    'back': { turn: 180 + 35, pitch: 20 },
    'top': { turn: 0, pitch: 89 },
  });
  // The yaw that looks at E1, the front, square on. E1 follows the house
  // turn round the plan (cut-marks.js): south, west, north, east for a turn
  // of 0, 1, 2, 3 -- and yaw 0 has the eye to the south (+z).
  function frontYaw() {
    const turn = ((Math.round(Number(state.saved && state.saved.planTurn) || 0) % 4) + 4) % 4;
    return [0, 270, 180, 90][turn];
  }
  function presetCamera(name, aspect) {
    const p = PRESETS[name] || PRESETS['front-left'];
    const base = { target: { x: 0, y: 0, z: 0 }, yaw: (frontYaw() + p.turn + 360) % 360, pitch: p.pitch, dist: 100, fov: 40 };
    return state.bounds ? window.DraftViewerCamera.frame(base, state.bounds, aspect) : base;
  }
  const stageAspect = () => {
    const st = $('stage');
    return st && st.clientHeight ? st.clientWidth / st.clientHeight : 4 / 3;
  };
  const toParent = msg => {
    if (!EMBED || window.parent === window) return;
    try { window.parent.postMessage(msg, location.origin); } catch (e) { /* the sheet went away */ }
  };
  const goodCamera = c => !!(c && c.target && [c.target.x, c.target.y, c.target.z, c.yaw, c.pitch, c.dist, c.fov].every(Number.isFinite));

  // A picture of the house for a sheet: the plain painter, off screen, at
  // the size asked, on white paper with the edges inked. `shift` {x, y}
  // slides the house across the picture, in parts of its width and height
  // (jb, 3 Dec 2026: the REAL ESTATE PLAN's slid 3D view) for this picture
  // only -- the camera handed back is unslid.
  // opts.canvas: the canvas itself back instead of a PNG (the customer's
  // REAL ESTATE PLAN draws it straight onto its sheet, realestate-sheet.js).
  function picture(w, h, camera, preset, look, shift, opts) {
    const W = Math.max(16, Math.min(4096, Math.round(w))), H = Math.max(16, Math.min(4096, Math.round(h)));
    const cam = goodCamera(camera) ? camera : presetCamera(preset || 'front-left', W / H);
    // shift.x/y: the camera panned (its eye moves too, so the house is seen
    // a little more from the side). shift.lx/ly: A LENS SHIFT (jb, 5 Dec
    // 2026, SHIFT held: "shift the 3d view over without rotating the image")
    // -- the eye stays put and the picture is the W x H window of the same
    // view whose middle sits off by that much, the TAKE PHOTO frame's own
    // off-centre window in the painter.
    const sx = Number(shift && shift.x) || 0, sy = Number(shift && shift.y) || 0;
    const lx = Number(shift && shift.lx) || 0, ly = Number(shift && shift.ly) || 0;
    const shot = sx || sy ? window.DraftViewerCamera.pan(cam, sx * W, sy * H, H) : cam;
    const size = lx || ly ? { W, H, full: { W, H, x: -lx * W, y: -ly * H } } : { W, H };
    const canvas = document.createElement('canvas');
    const painter = window.DraftPaintCanvas.create(canvas);
    // A SHEET WINDOW'S OWN LOOK (jb, 6 Dec 2026: "when i click on the 3D
    // view to change it lets allow all the styles to change cartoon, rainy,
    // realistic, artists etc"): its style, background and weather, whatever
    // the viewer itself is showing. SCENE stands the house in the ground.
    const want = { ...LOOK, background: '#ffffff', edges: true, ambient: 0.5, flash: null, ...(look || {}) };
    const RSp = window.DraftRenderStyle, BDp = window.DraftBackdrop;
    const sceneWanted = want.backdrop === 'scene' || !!(RSp && RSp.of(want.style).scene);
    const grade = state.dirt && Number.isFinite(state.dirt.top) ? state.dirt.top - 0.01 : null;
    const faces = !look || !(look.style || look.backdrop) || (sceneWanted && grade != null) === !!state.sceneOn
      ? state.shown : shownFor(sceneWanted ? grade : null).list;
    painter.setFaces(faces);
    const paintIt = () => painter.render(shot, want, size);
    if (look && look.weather && BDp && BDp.withWeather) BDp.withWeather(look.weather, paintIt);
    else paintIt();
    if (opts && opts.canvas) return { canvas, camera: cam };
    return { png: canvas.toDataURL('image/png'), camera: cam };
  }

  function listenForHost() {
    document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => {
      state.camera = presetCamera(b.dataset.preset, stageAspect());
      redraw();
    }));
    $('embed-done').addEventListener('click', () => toParent({ type: 'draft-viewer-done', camera: state.camera }));
    window.addEventListener('message', e => {
      if (e.origin !== location.origin || e.source !== window.parent || !e.data) return;
      const m = e.data;
      try {
        if (m.type === 'draft-viewer-drawing') {
          loadDrawing(m.drawing, m.name || 'drawing');
          state.camera = goodCamera(m.camera) ? m.camera : presetCamera(m.preset || 'front-left', stageAspect());
          redraw();
          toParent({ type: 'draft-viewer-loaded', camera: state.camera, faces: state.faces.length });
        } else if (m.type === 'draft-viewer-preset') {
          state.camera = presetCamera(m.preset, stageAspect());
          redraw();
        } else if (m.type === 'draft-viewer-edit') {
          const was = document.body.dataset.editing === '1';
          document.body.dataset.editing = m.on ? '1' : '';
          $('embed-bar').hidden = !m.on;
          // Switched off by the sheet (a click off the frame): the camera
          // as it is now, which the trailing redraw reports may not have yet.
          if (was && !m.on) toParent({ type: 'draft-viewer-done', camera: state.camera });
        } else if (m.type === 'draft-viewer-picture') {
          const out = picture(m.w, m.h, m.camera, m.preset, m.look, m.shift);
          toParent({ type: 'draft-viewer-picture', id: m.id, png: out.png, camera: out.camera });
        }
      } catch (err) {
        toParent({ type: 'draft-viewer-error', id: m.id, message: String(err && err.message ? err.message : err) });
      }
    });
    toParent({ type: 'draft-viewer-ready' });
  }

  // ── BOOT ───────────────────────────────────────────────────────────────
  function boot() {
    const brand = brandName();
    state.brand = brand.name;
    $('brand').textContent = brand.name;
    document.title = brand.name;
    document.body.dataset.theme = brand.theme;
    state.webglOk = window.DraftPaintWebGL.available();
    const pref = readPref();
    if (pref === 'auto' || pref === 'webgl' || pref === 'plain') state.painterWanted = pref;
    // ?painter=plain forces the plain canvas (the spec, and anyone testing
    // what jb's PC sees).
    const q = new URLSearchParams(location.search).get('painter');
    if (q === 'plain' || q === 'webgl' || q === 'auto') state.painterWanted = q;
    choosePainter();

    const stage = $('stage');
    wireControls(stage);
    new ResizeObserver(redraw).observe(stage);

    $('open').addEventListener('click', () => $('file').click());
    $('file').addEventListener('change', e => { openFile(e.target.files[0]); e.target.value = ''; });
    $('fit').addEventListener('click', fit);
    $('mirror-reverse').addEventListener('click', () => mirror());
    $('edges').addEventListener('click', () => {
      LOOK.edges = !LOOK.edges;
      $('edges').classList.toggle('lit', LOOK.edges);
      redraw();
    });
    // RENDERING STYLE (render-style.js, jb 5 Dec 2026): remembered for the
    // next visit; ?style= picks one for this visit.
    const RS = window.DraftRenderStyle;
    if (RS && $('style-group')) {
      const q = new URLSearchParams(location.search).get('style');
      // A sheet's picture (EMBED) keeps COLOUR unless the sheet asks.
      LOOK.style = RS.STYLES[q] ? q : EMBED ? 'colour' : RS.read();
      // ARTIST (jb, 6 Dec 2026) is lit, with the artist's name on it,
      // whenever one of its painters is the style.
      const artistWrap = $('artist-wrap'), artistBtn = $('style-artist');
      const showStyle = () => {
        document.querySelectorAll('[data-style]').forEach(b => b.classList.toggle('lit', b.dataset.style === LOOK.style));
        if (artistBtn) {
          const st = RS.of(LOOK.style);
          artistBtn.classList.toggle('lit', !!st.artist);
          $('artist-pick').textContent = st.artist ? st.label : '';
        }
      };
      showStyle();
      // A tap opens or closes the list (an iPad has no hover); a tap
      // anywhere else closes it.
      const openArtist = on => {
        if (!artistWrap) return;
        artistWrap.classList.toggle('open', on);
        artistBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
      };
      if (artistBtn) {
        artistBtn.addEventListener('click', e => { e.stopPropagation(); openArtist(!artistWrap.classList.contains('open')); });
        document.addEventListener('pointerdown', e => { if (!artistWrap.contains(e.target)) openArtist(false); });
      }
      document.querySelectorAll('[data-style]').forEach(b => b.addEventListener('click', () => {
        LOOK.style = b.dataset.style;
        RS.write(LOOK.style);
        openArtist(false);
        showStyle();
        choosePainter();
        showPainterChips();
        redraw();
      }));
      if (RS.of(LOOK.style).plainOnly) choosePainter();
    }
    // THE BACKGROUND (backdrop.js, jb 6 Dec 2026): WHITE unless chosen;
    // remembered; ?bg= picks one for a visit. A sheet's picture (EMBED)
    // keeps its own white paper.
    const BD = window.DraftBackdrop;
    if (BD && $('backdrop-group') && !EMBED) {
      const q = new URLSearchParams(location.search).get('bg');
      const pick = id => {
        LOOK.backdrop = BD.of(id).id;
        LOOK.background = BD.of(id).colour;
        document.body.dataset.backdrop = LOOK.backdrop;
        document.querySelectorAll('button[data-backdrop]').forEach(b => b.classList.toggle('lit', b.dataset.backdrop === LOOK.backdrop));
      };
      // EACH STYLE HAS ITS OWN BACKGROUND (jb, 6 Dec 2026): SCENE for
      // COLOUR, REALISTIC, CARTOON and HOPPER, SLATE for WHITE MODEL, WHITE
      // for the rest, unless one was picked by hand while in that style.
      const RSb = window.DraftRenderStyle;
      const styleKey = st => BD.KEY + ':' + st;
      const readFor = st => {
        try { const v = localStorage.getItem(styleKey(st)); if (BD.BACKDROPS[v]) return v; } catch (e) { /* private window */ }
        const d = RSb && RSb.of(st).bg;
        return BD.BACKDROPS[d] ? d : BD.DEFAULT;
      };
      // Into or out of SCENE: what is below grade comes and goes.
      const settle = () => { if ((sceneGrade() != null) !== !!state.sceneOn) applyView(); else redraw(); };
      pick(BD.BACKDROPS[q] ? q : readFor(LOOK.style));
      document.querySelectorAll('button[data-backdrop]').forEach(b => b.addEventListener('click', () => {
        pick(b.dataset.backdrop);
        try { localStorage.setItem(styleKey(LOOK.style), LOOK.backdrop); } catch (e) { /* private window */ }
        settle();
      }));
      // A painter with his own sky and ground (the ARTIST styles) takes no
      // BACKGROUND: its buttons rest while he paints.
      const ownBack = () => {
        const st = RSb ? RSb.of(LOOK.style) : {};
        const own = !!(st.brush || st.ownSky);
        document.querySelectorAll('button[data-backdrop]').forEach(b => { b.disabled = own; });
      };
      ownBack();
      // GRASS (jb, 6 Dec 2026: "maybe in the REALISTIC model they can
      // change the grass"): shown while REALISTIC stands on SCENE.
      const gg = $('grass-group');
      if (gg && BD.GRASSES) {
        BD.GRASSES.forEach(g => {
          const b = document.createElement('button');
          b.type = 'button'; b.dataset.grass = g.id; b.textContent = g.label; b.title = g.label + ' lawn';
          b.addEventListener('click', () => { BD.setGrass(g.id); showGrass(); redraw(); });
          gg.appendChild(b);
        });
      }
      // WEATHER (jb, 6 Dec 2026: "RAINY / FRESH SNOW"), beside it.
      const wg = $('weather-group');
      if (wg && BD.WEATHERS) {
        BD.WEATHERS.forEach(w => {
          const b = document.createElement('button');
          b.type = 'button'; b.dataset.weather = w.id; b.textContent = w.label; b.title = w.label;
          b.addEventListener('click', () => { BD.setWeather(w.id); showGrass(); redraw(); });
          wg.appendChild(b);
        });
      }
      const showGrass = () => {
        if (!gg) return;
        const on = !!(RSb && RSb.of(LOOK.style).photo && LOOK.backdrop === 'scene');
        gg.hidden = !on; $('grass-label').hidden = !on;
        gg.querySelectorAll('button').forEach(b => b.classList.toggle('lit', b.dataset.grass === BD.grass()));
        if (wg) {
          wg.hidden = !on; $('weather-label').hidden = !on;
          if ($('sound')) $('sound').hidden = !(on && BD.weather() === 'rain');
          wg.querySelectorAll('button').forEach(b => b.classList.toggle('lit', b.dataset.weather === BD.weather()));
        }
      };
      showGrass();
      document.querySelectorAll('button[data-backdrop]').forEach(b => b.addEventListener('click', showGrass));
      // LIGHTNING in RAINY (jb, 6 Dec 2026: "not that often and use a
      // different each time ... more than 12 seconds"): a strike every 12
      // to 30 seconds, a new bolt each time, flickering twice; then "maybe
      // a couple 10 seconds apart": now and then a quick one follows.
      let strikes = 0, quick = 0;
      // THUNDER (jb, 6 Dec 2026: "lets do it for fun, let have sound toggled
      // ON"): made on the spot (no sound files), later and softer the
      // further off the strike. Browsers keep sound shut until the first
      // click or tap, so it starts then.
      const SOUND_KEY = 'draft-viewer-sound';
      let soundOn = true, audio = null;
      try { soundOn = localStorage.getItem(SOUND_KEY) !== 'off'; } catch (e) { /* private window */ }
      const wake = () => {
        if (audio || !(window.AudioContext || window.webkitAudioContext)) return;
        try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; }
      };
      window.addEventListener('pointerdown', wake, { once: true, capture: true });
      window.addEventListener('keydown', wake, { once: true, capture: true });
      const thunder = near => {
        if (!soundOn || !audio) return;
        if (audio.state === 'suspended') audio.resume();
        const sr = audio.sampleRate, len = 3.5 + 3 * (1 - near), N = Math.floor(sr * len);
        const buf = audio.createBuffer(1, N, sr), d = buf.getChannelData(0);
        // brown noise, with slow swells for the rolling rumble
        let last = 0;
        const swells = [0, 0.4 + Math.random() * 0.8, 1.2 + Math.random() * 1.5, 2.4 + Math.random() * 2];
        for (let i = 0; i < N; i += 1) {
          const t = i / sr;
          last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
          let env = Math.exp(-t / (0.9 + 1.4 * (1 - near)));
          swells.forEach((s0, k) => { if (k && t > s0) env += 0.5 * Math.exp(-(t - s0) / 0.7) * (1 - Math.exp(-(t - s0) / 0.08)); });
          const attack = 1 - Math.exp(-t / (0.01 + 0.25 * (1 - near)));
          d[i] = last * 3.5 * env * attack;
        }
        const src = audio.createBufferSource(), lp = audio.createBiquadFilter(), g = audio.createGain();
        src.buffer = buf;
        lp.type = 'lowpass'; lp.frequency.value = 140 + 700 * near * near;
        g.gain.value = 0.25 + 0.95 * near * near;
        src.connect(lp); lp.connect(g); g.connect(audio.destination);
        src.start(audio.currentTime + 0.25 + 5 * (1 - near));
      };
      state.thunder = thunder;   // for the tests
      const sb = $('sound');
      const showSound = () => { if (sb) { sb.textContent = soundOn ? 'SOUND ON' : 'SOUND OFF'; sb.classList.toggle('lit', soundOn); } };
      if (sb) sb.addEventListener('click', () => {
        soundOn = !soundOn;
        try { localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off'); } catch (e) { /* private window */ }
        wake(); showSound();
      });
      showSound();
      const storm = () => {
        setTimeout(() => {
          const on = RSb && RSb.of(LOOK.style).photo && LOOK.backdrop === 'scene' && BD.weatherShown() === 'rain'
            && !document.hidden && state.painter && state.painter.kind === 'plain' && !state.lowRes;
          if (on) {
            const seed = 1 + (Math.random() * 1e9 | 0), near = Math.random(), at = Math.random();
            strikes += 1;
            const set = f => { LOOK.flash = f; redraw(); };
            set({ seed, near, at, glow: 1 });
            setTimeout(() => set(null), 110);
            setTimeout(() => set({ seed, near, at, glow: 0.7 }), 220);
            setTimeout(() => set(null), 330);
            thunder(near);
          }
          storm();
        }, quick-- > 0 ? 8000 + Math.random() * 4000 : (Math.random() < 0.3 ? (quick = 1 + (Math.random() < 0.4 ? 1 : 0), 15000) : 14000 + Math.random() * 18000));
      };
      storm();
      document.querySelectorAll('[data-style]').forEach(b => b.addEventListener('click', () => {
        pick(readFor(LOOK.style));
        ownBack();
        showGrass();
        settle();
      }));
    }
    // THE FINISHES' TEXTURES (jb, 27 Nov 2026): on by default, off here for
    // the whole view (each finish can be turned off for good in its
    // THICKNESS & TEXTURE section on EXT. FINISH / OBJ / PROP).
    if ($('textures')) $('textures').addEventListener('click', () => {
      LOOK.textures = !LOOK.textures;
      $('textures').classList.toggle('lit', LOOK.textures);
      redraw();
    });
    document.querySelectorAll('[data-cut]').forEach(btn => btn.addEventListener('click', () => {
      state.cut.axis = btn.dataset.cut;
      state.cut.flip = false;
      // A plan cut starts at about window height on the lowest storey; an
      // upright one through the middle.
      state.cut.at = state.cut.axis === 'y' ? planCutStart() : 0.5;
      $('cut-at').value = String(Math.round(state.cut.at * 1000));
      showCutChips();
      applyView();
    }));
    $('cut-at').addEventListener('input', e => {
      state.cut.at = Number(e.target.value) / 1000;
      applyView();
    });
    $('cut-flip').addEventListener('click', () => {
      state.cut.flip = !state.cut.flip;
      showCutChips();
      applyView();
    });
    document.querySelectorAll('[data-painter]').forEach(btn => btn.addEventListener('click', () => {
      state.painterWanted = btn.dataset.painter;
      writePref(state.painterWanted);
      choosePainter();
      redraw();
    }));
    ['dragenter', 'dragover'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); stage.classList.add('dropping'); }));
    ['dragleave', 'drop'].forEach(t => stage.addEventListener(t, () => stage.classList.remove('dropping')));
    stage.addEventListener('drop', e => {
      e.preventDefault();
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) openFile(file);
    });
    setStatus('Open a .draft or a SAVE AS ZIP to see the house.');
    wireExport();
    wirePrint();
    wireLockSave();
    if (EMBED) {
      document.body.dataset.embed = '1';
      // On a sheet the house stands on the paper: white, edges inked, as
      // the picture the sheet keeps is drawn.
      LOOK.background = '#ffffff';
      LOOK.edges = true;
      LOOK.ambient = 0.5;
      listenForHost();
    } else {
      listenForDrafter();
      listenForHandOff();
    }
    document.body.dataset.ready = '1';
  }

  // Where PLAN starts: 4 ft over the lowest storey's floor, as a plan cuts.
  function planCutStart() {
    if (!state.bounds) return 0.5;
    const lo = state.bounds.lo.y, hi = state.bounds.hi.y;
    const floors = state.stack ? state.stack.floors.map(l => l.floorTop) : [];
    const at = floors.length ? Math.min(...floors) + 4 : lo + (hi - lo) * 0.5;
    return Math.max(0, Math.min(1, (at - lo) / Math.max(hi - lo, 1e-6)));
  }

  // ── OPEN IN 3D, FROM THE DRAFTER ───────────────────────────────────────
  //
  // MODEL's OPEN IN 3D chip opens this page as a new tab (?from=drafter)
  // and hands it the drawing as it stands, unsaved edits and all. This page
  // says it is ready; the drafter answers with the drawing. Same site only,
  // both ways. Nothing here is loaded by MODEL: it only opens a tab.
  // A LOCKED COPY OPENED IN ROUGH-DRAFTER WITHOUT THE CODE comes here
  // (?from=file), carried in this tab's session store (locked-copy.js).
  function listenForHandOff() {
    if (new URLSearchParams(location.search).get('from') !== 'file') return;
    const L = window.DraftLockedCopy;
    const got = L && L.takeHandOff();
    if (got) openFile(new File([got.text], got.name, { type: 'application/json' }));
    else waiting(false);
  }

  function listenForDrafter() {
    const from = new URLSearchParams(location.search).get('from');
    if (from !== 'drafter') return;
    window.addEventListener('message', async e => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'draft-viewer-drawing') return;
      waiting(true);
      try {
        await painted();
        loadDrawing(e.data.drawing, e.data.name || 'drawing');
        // SAVE ONLINE in ROUGH-DRAFTER sent it (?share=NAME): its customer
        // copy goes up beside the drawing (projects.js shareCopy).
        const share = new URLSearchParams(location.search).get('share');
        if (share && window.DraftViewerProjects) {
          state.project = share;
          window.DraftViewerProjects.shareCopy(share);
        }
      } catch (err) {
        setStatus(`Could not build the drawing: ${err && err.message ? err.message : err}`, true);
        document.body.dataset.loaded = 'error';
      }
    });
    const opener = window.opener;
    if (opener && !opener.closed) {
      setStatus('Bringing the drawing over from the drafter...');
      waiting(true);
      try { opener.postMessage({ type: 'draft-viewer-ready' }, location.origin); } catch (e) { /* the drafter went away */ }
    } else {
      setStatus('Open a .draft or a SAVE AS ZIP to see the house. (The drafter tab that opened this one is gone.)');
      waiting(false);
    }
  }

  window.DraftViewer = { state, LOOK, openFile, loadDrawing, fit, home, startCamera, houseMiddle, redraw, applyView, useFaces, mirror, exportFile, savePrint, saveLocked, lockedText, showLockSave, drafterNow, validEmail, presetCamera, frontYaw, picture, writeOut, closePanel, closeOthers, setStatus, waiting };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
