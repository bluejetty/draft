// EXT FINISH ON THE 3D PAGE (jb, 3 Dec 2026: "in that 3D program i'd like to
// expand it with a EXT FINISH type area where the user can change the
// finishes either ALL a certain type change or change induvidual peices";
// "make this EXT FINISH area even slicker than the one we have ... super
// simple for the user"; "also ipad friendly").
//
// For someone who has never used the program: open EXT FINISH, tap a part of
// the outside of the house, it lights up and is named in words (FRONT GABLE,
// ROOF · LEFT), then tap a material and a colour. THIS PIECE changes the one
// part, ALL changes every part of the same kind (ALL H. SIDING). UNDO steps
// back, RESET TO ORIGINAL puts the house back as it was drawn.
//
// It changes the faces on screen only (the house as built, viewer/house-mesh.js
// faces): `finish` and `colour` of the faces of the piece. Works the same on a
// locked copy (locked-copy.js), which has no drawing, only the built house.
//
// PIECES are worked out from the faces once a house is open:
//   walls   the finish skins (kind finish) and gable ends: one piece per wall
//           plane, level and finish as drawn. The small faces round a window
//           or at a corner go with the plane they sit against.
//   roof    one piece per roof plane.
//   doors   one piece per door; fascia, soffit and window frames one piece each.
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const V = () => window.DraftViewer;
  const WT = () => window.DraftWallTypes;

  const hex = rgb => `#${rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
  const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  // WHAT A CUSTOMER CAN PICK. Wall materials are the drafter's own finishes
  // (wall-types.js); each comes with eight colours.
  const LIGHTS = ['#f4f2ec', '#d4d7da', '#e8dcc2', '#9aa79a', '#5f7487', '#4a5058', '#7a3b2e', '#2b2d30'];
  const MATERIALS = [
    { id: 'siding_h', label: 'SIDING', colours: LIGHTS },
    { id: 'siding_v_bb', label: 'BOARD & BATTEN', colours: LIGHTS },
    { id: 'shake', label: 'SHAKE', colours: ['#a88864', '#8a6a4a', '#6f5238', '#c2a27a', '#9a9a92', '#5f6a6a', '#4a5058', '#2b2d30'] },
    { id: 'stucco', label: 'STUCCO', colours: ['#f4f2ec', '#e8e2d4', '#e8dcc2', '#d4d7da', '#b8b2a6', '#9aa79a', '#807e7a', '#5a5650'] },
    { id: 'brick', label: 'BRICK', colours: ['#9c4a34', '#7a3b2e', '#b5694a', '#8a5a44', '#c9b79c', '#6b6b6b', '#4a3a34', '#d8cfc4'] },
    { id: 'ledgestone', label: 'STONE', colours: ['#70767c', '#80858a', '#9b9387', '#b8ad9b', '#5e5a52', '#8c7d6a', '#a7a29a', '#4e5256'] },
  ];
  const TRIM = ['#f4f2ec', '#d4d7da', '#e8dcc2', '#4a5058', '#2b2d30', '#5f7487', '#7a3b2e', '#3f5a4a'];
  const COLOURS = {
    roof: ['#4a5058', '#2b2d30', '#5a4a3e', '#6b6b6b', '#7a3b2e', '#3f5a4a', '#8a8f94', '#a07850'],
    fascia: TRIM, soffit: TRIM, frame: TRIM,
    door: ['#4a5058', '#2b2d30', '#7a3b2e', '#3f5a4a', '#5f7487', '#f4f2ec', '#a88864', '#c9a227'],
  };
  // The look of each material tile (CSS), so the tiles read at a glance.
  const TILE = {
    siding_h: 'repeating-linear-gradient(0deg,#cfd3d6 0 7px,#b9bec2 7px 8px)',
    siding_v_bb: 'repeating-linear-gradient(90deg,#d6d9dc 0 12px,#b9bec2 12px 15px)',
    shake: 'repeating-linear-gradient(90deg,#8a6a4a 0 8px,#6f5238 8px 9px)',
    stucco: 'radial-gradient(#e9e2d4 1px,#d9d0bd 2px) 0 0/5px 5px',
    brick: 'repeating-linear-gradient(0deg,#9c4a34 0 9px,#d8cfc4 9px 11px)',
    ledgestone: 'repeating-linear-gradient(0deg,#80858a 0 4px,#5e5a52 4px 5px,#9b9387 5px 9px,#5e5a52 9px 10px)',
  };
  const CAT = { finish: 'wall', gable: 'wall', roof: 'roof', fascia: 'fascia', soffit: 'soffit', door: 'door', frame: 'frame' };
  const ONE_PIECE = { fascia: 'FASCIA', soffit: 'SOFFIT', frame: 'WINDOW FRAMES' };

  let pieces = [];          // { id, cat, name, fids:[...], finish0 }
  let pieceOf = new Map();  // fid -> piece
  let original = new Map(); // fid -> { finish, colour, tex }
  let undo = [];
  let picked = null;
  let all = false;

  // ── GEOMETRY ────────────────────────────────────────────────────────────
  function normalOf(pts) {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      nx += (p.y - q.y) * (p.z + q.z); ny += (p.z - q.z) * (p.x + q.x); nz += (p.x - q.x) * (p.y + q.y);
    }
    const area = Math.hypot(nx, ny, nz) / 2;
    const l = area * 2 || 1;
    return { x: nx / l, y: ny / l, z: nz / l, area };
  }
  const centroid = pts => {
    const c = { x: 0, y: 0, z: 0 };
    pts.forEach(p => { c.x += p.x; c.y += p.y; c.z += p.z; });
    return { x: c.x / pts.length, y: c.y / pts.length, z: c.z / pts.length };
  };
  // A gable end can carry its finish as `wears` only.
  const finishId = f => (typeof f.finish === 'string' ? f.finish : typeof f.wears === 'string' ? f.wears : null);

  // Which side of the house a direction faces, from the front (frontYaw:
  // the camera's yaw standing in front; yaw 0 sits at +z).
  function sideOf(n) {
    if (Math.hypot(n.x, n.z) < 0.2) return null;
    const yaw = (Math.atan2(n.x, n.z) * 180 / Math.PI + 360) % 360;
    const rel = (yaw - V().frontYaw() + 360 + 45) % 360;
    return ['FRONT', 'RIGHT', 'BACK', 'LEFT'][Math.floor(rel / 90)];
  }

  // ── PIECES ──────────────────────────────────────────────────────────────
  function build() {
    const v = V(), st = v.state;
    pieces = []; pieceOf = new Map(); original = new Map(); undo = []; picked = null; all = false;
    const base = st.whole && st.whole.faces;
    if (!base) return;
    const b = st.whole.bounds || st.bounds;
    const mid = b ? { x: (b.lo.x + b.hi.x) / 2, y: (b.lo.y + b.hi.y) / 2, z: (b.lo.z + b.hi.z) / 2 } : { x: 0, y: 0, z: 0 };
    const levelName = new Map((st.groups || []).map(g => [g.id, g.name]));
    const byKey = new Map();
    const add = (key, make, f) => {
      if (!byKey.has(key)) { const p = { id: pieces.length, fids: [], ...make() }; byKey.set(key, p); pieces.push(p); }
      const p = byKey.get(key);
      p.fids.push(f.fid);
      pieceOf.set(f.fid, p);
    };
    // The planes walls and roofs are made of, from their big faces; the
    // small faces (window reveals, ends, edges) join the nearest of them.
    const planar = [];
    base.forEach((f, i) => {
      f.fid = i;
      const cat = CAT[f.kind];
      if (!cat || !f.pts || f.pts.length < 3) return;
      if (f.kind === 'door' && !f.swing) return;
      original.set(i, { finish: f.finish, colour: f.colour ? f.colour.slice() : null, tex: f.tex });
      if (ONE_PIECE[cat]) { add(cat, () => ({ cat, name: ONE_PIECE[cat] }), f); return; }
      if (cat === 'door') {
        const d = f.swing.door || f.swing;
        const key = `door|${[d.ax, d.az, d.bx, d.bz].map(x => Math.round((x || 0) * 10)).join(',')}`;
        const n = { x: f.swing.nx || 0, y: 0, z: f.swing.nz || 0 };
        add(key, () => ({ cat, name: `${sideOf(n) || ''} DOOR`.trim() }), f);
        return;
      }
      const n = normalOf(f.pts), c = centroid(f.pts);
      // Outward: away from the middle of the house (roofs: upward).
      if (cat === 'roof' ? n.y < 0 : (n.x * (c.x - mid.x) + n.z * (c.z - mid.z)) < 0) { n.x = -n.x; n.y = -n.y; n.z = -n.z; }
      planar.push({ f, cat, n, c, d: n.x * c.x + n.y * c.y + n.z * c.z });
    });
    const planes = [];
    const keyOf = (q, n, d) => [q.cat, q.cat === 'wall' ? q.f.group || '' : '', q.cat === 'wall' ? finishId(q.f) || q.f.kind : '',
      q.cat === 'wall' && q.f.kind === 'gable' ? 'g' : '', Math.round(n.x * 20), Math.round(n.y * 20), Math.round(n.z * 20),
      Math.round(d * 4)].join('|');
    const sameFamily = (q, pl) => pl.cat === q.cat && (q.cat !== 'wall'
      || (pl.group === (q.f.group || '') && pl.finish === (finishId(q.f) || q.f.kind) && pl.gable === (q.f.kind === 'gable')));
    planar.filter(q => q.n.area >= 1 && (q.cat === 'roof' || Math.abs(q.n.y) < 0.3)).forEach(q => {
      const key = keyOf(q, q.n, q.d);
      if (!planes.some(pl => pl.key === key)) {
        planes.push({ key, cat: q.cat, n: q.n, d: q.d, group: q.f.group || '', finish: finishId(q.f) || q.f.kind, gable: q.f.kind === 'gable' });
      }
    });
    const nameOf = pl => {
      const side = sideOf(pl.n);
      if (pl.cat === 'roof') return side ? `ROOF · ${side}` : 'ROOF · FLAT';
      if (pl.gable) return `${side || ''} GABLE`.trim();
      const level = levelName.get(pl.group);
      return `${side || ''} WALL${level ? ` · ${level}` : ''}`.trim();
    };
    planar.forEach(q => {
      let best = null, gap = Infinity;
      planes.forEach(pl => {
        if (!sameFamily(q, pl)) return;
        const g = Math.abs(pl.n.x * q.c.x + pl.n.y * q.c.y + pl.n.z * q.c.z - pl.d);
        const turn = 1 - (pl.n.x * q.n.x + pl.n.y * q.n.y + pl.n.z * q.n.z);
        const score = g + turn * 0.05;
        if (score < gap) { gap = score; best = pl; }
      });
      if (best && gap < 0.75) add(best.key, () => ({ cat: best.cat, name: nameOf(best), finish0: best.finish }), q.f);
      else if (q.n.area >= 0.05 && (q.cat === 'roof' || Math.abs(q.n.y) < 0.5)) {
        const key = keyOf(q, q.n, q.d);
        add(key, () => ({ cat: q.cat, finish0: finishId(q.f) || q.f.kind,
          name: nameOf({ cat: q.cat, n: q.n, gable: q.f.kind === 'gable', group: q.f.group || '' }) }), q.f);
      }
    });
    // Two parts with one name: the wall's finish as drawn says which, then
    // a number.
    const tally = () => { const m = new Map(); pieces.forEach(p => m.set(p.name, (m.get(p.name) || 0) + 1)); return m; };
    let seen = tally();
    pieces.forEach(p => {
      if (seen.get(p.name) > 1 && p.cat === 'wall' && p.finish0 && p.finish0 !== 'gable') p.name = `${p.name} · ${finishLabel(p.finish0)}`;
    });
    seen = tally();
    const count = new Map();
    pieces.forEach(p => {
      if (seen.get(p.name) < 2) return;
      count.set(p.name, (count.get(p.name) || 0) + 1);
      p.name = `${p.name} ${count.get(p.name)}`;
    });
    $('extfin-open').disabled = !pieces.length;
    // A customer's own saved picks (a copy they saved or sent back): on
    // again, over the house as drawn, so RESET still goes back to that.
    const mine = st.lockedFile && st.lockedFile.customer;
    if (mine && Array.isArray(mine.edits)) {
      mine.edits.forEach(e => {
        const f = e && Number.isInteger(e.fid) ? base[e.fid] : null;
        if (!f || !original.has(e.fid)) return;
        const p = pieceOf.get(e.fid);
        if (typeof e.finish === 'string' && p && p.cat === 'wall' && materialOf(e.finish) && e.finish !== finishId(f)) {
          f.finish = e.finish; f.tex = texFor(f);
        }
        if (typeof e.colour === 'string' && /^#[0-9a-f]{6}$/i.test(e.colour)) f.colour = rgbOf(e.colour);
      });
      v.useFaces();
    }
    document.body.dataset.extfinChanges = String(edits().length);
  }

  const faceOf = fid => V().state.whole.faces[fid];
  const nowFinish = p => finishId(faceOf(p.fids[0])) || null;
  const nowColour = p => hex(faceOf(p.fids[0]).colour || [200, 200, 200]);
  const materialOf = id => MATERIALS.find(m => m.id === id) || null;
  const finishLabel = id => {
    const m = materialOf(id);
    if (m) return m.label;
    const f = id && WT() && WT().finishById ? WT().finishById(id) : null;
    return f && f.label ? String(f.label).toUpperCase() : 'FINISH';
  };
  // The parts ALL reaches: walls of the same finish as it stands now, or
  // every part of the kind.
  function family(p) {
    if (p.cat !== 'wall') return pieces.filter(q => q.cat === p.cat);
    const id = nowFinish(p);
    return pieces.filter(q => q.cat === 'wall' && nowFinish(q) === id);
  }
  const targets = () => (picked ? (all ? family(picked) : [picked]) : []);

  // ── CHANGING ────────────────────────────────────────────────────────────
  function texFor(f) {
    if (f.tex) return f.tex;
    const n = normalOf(f.pts);
    const l = Math.hypot(n.x, n.z);
    if (l < 0.5) return f.tex;
    return { ax: { x: -n.z / l, z: n.x / l }, ox: f.pts[0].x, oz: f.pts[0].z };
  }

  function apply(change) {
    const list = targets();
    if (!list.length) return;
    const step = [];
    list.forEach(p => p.fids.forEach(fid => {
      const f = faceOf(fid);
      step.push({ fid, finish: f.finish, colour: f.colour && f.colour.slice(), tex: f.tex });
      if (change.finish && p.cat === 'wall') { f.finish = change.finish; f.tex = texFor(f); }
      if (change.colour) f.colour = rgbOf(change.colour);
    }));
    undo.push(step);
    changed();
  }

  function restore(step) {
    step.forEach(s => {
      const f = faceOf(s.fid);
      f.finish = s.finish; f.colour = s.colour ? s.colour.slice() : s.colour; f.tex = s.tex;
      if (f.tex === undefined) delete f.tex;
      if (f.finish === undefined) delete f.finish;
    });
  }

  function undoOne() {
    const step = undo.pop();
    if (!step) return;
    restore(step);
    changed();
  }

  function resetAll() {
    const step = [];
    original.forEach((o, fid) => step.push({ fid, ...o }));
    restore(step);
    undo = [];
    changed();
  }

  // The faces were changed in place: the painters take them again.
  function changed() {
    V().useFaces();
    paint();
    document.body.dataset.extfinChanges = String(edits().length);
    window.dispatchEvent(new Event('draft-viewer-finishes'));
  }

  // What differs from the house as drawn, face by face (for saving later).
  function edits() {
    const out = [];
    original.forEach((o, fid) => {
      const f = faceOf(fid);
      const c0 = o.colour ? hex(o.colour) : '', c1 = f.colour ? hex(f.colour) : '';
      if (f.finish !== o.finish || c0 !== c1) out.push({ fid, finish: finishId(f), colour: c1 });
    });
    return out;
  }

  // The same, part by part and in words, for the drafter: which part, as
  // drawn, and as picked.
  const words = (p, finish, colour) => `${p.cat === 'wall' && finish ? `${finishLabel(finish).toLowerCase()} · ` : ''}${colour}`;
  function changes() {
    const moved = new Set(edits().map(e => e.fid));
    return pieces.filter(p => p.fids.some(fid => moved.has(fid))).map(p => {
      const fid = p.fids.find(x => moved.has(x));
      const o = original.get(fid), f = faceOf(fid);
      return {
        piece: p.name,
        was: words(p, typeof o.finish === 'string' ? o.finish : typeof f.wears === 'string' ? f.wears : null, o.colour ? hex(o.colour) : ''),
        now: words(p, finishId(f), f.colour ? hex(f.colour) : ''),
      };
    });
  }

  // ── YOUR CHOICES: SAVE MY CHOICES and EMAIL TO DRAFTER ─────────────────
  // (jb, 3 Dec 2026: "when they change stuff can you make it so they can
  // SAVE what they changes and send me the file - less work for me"; the
  // button reads EMAIL TO DRAFTER; "use that email or ask them to enter an
  // email if there isn't one".) Only on a house a drafter saved for a
  // customer (locked-copy.js): the same file under the same name, with the
  // picks in its `customer` part. Free. The drafter opens it in
  // ROUGH-DRAFTER with the pad code and is shown the list.
  const lockedNow = () => V().state.lockedFile || null;
  const drafterOf = file => {
    const keptTo = file && file.customer && typeof file.customer.drafterEmail === 'string' ? file.customer.drafterEmail : '';
    const d = (viewOf && viewOf.drafter) || {};
    return { name: String(d.name || ''), email: keptTo || String(d.email || '') };
  };
  let viewOf = null;   // the open copy's drafter, read from its view
  async function readDrafter() {
    viewOf = null;
    const file = lockedNow();
    if (!file || !window.DraftLockedCopy) return;
    try { const view = await window.DraftLockedCopy.openView(file); viewOf = { drafter: view.drafter || {} }; } catch (e) { viewOf = null; }
    showMine();
  }

  function withChoices(extra = {}) {
    const file = lockedNow();
    const was = file.customer || {};
    const customer = {
      edits: edits(),
      changes: changes(),
      at: new Date().toISOString(),
      from: typeof extra.from === 'string' ? extra.from : (was.from || ''),
      drafterEmail: typeof extra.drafterEmail === 'string' ? extra.drafterEmail : (was.drafterEmail || ''),
    };
    const next = { ...file, customer };
    V().state.lockedFile = next;
    return next;
  }
  const fileName = () => `${String(V().state.name || 'house').replace(/\.(draft|json|zip)$/i, '').replace(/[\\/:*?"<>|]+/g, '-') || 'house'}.draft`;
  const blobOf = obj => new Blob([JSON.stringify(obj)], { type: 'application/json' });

  function say(text, warn) {
    const el = $('extfin-said');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('warn', !!warn);
  }

  let busy = false;
  async function saveMine() {
    if (busy || !lockedNow()) return null;
    busy = true;
    try {
      const obj = withChoices();
      const file = { name: fileName(), mime: 'application/json', blob: blobOf(obj) };
      if (!await V().writeOut(file)) { say('Not saved.'); return null; }
      say(`Saved ${file.name} with your choices.`);
      document.body.dataset.choicesSaved = file.name;
      return file;
    } catch (e) {
      say(`Could not save: ${e && e.message ? e.message : e}`, true);
      return null;
    } finally {
      busy = false;
    }
  }

  function showSend(show) {
    const box = $('extfin-send');
    if (!box) return;
    box.hidden = !show;
    $('extfin-email').classList.toggle('lit', show);
    if (show) {
      const d = drafterOf(lockedNow());
      $('extfin-to').value = d.email;
      const was = lockedNow() && lockedNow().customer;
      if (was && was.from && !$('extfin-from').value) $('extfin-from').value = was.from;
      say(d.email ? `Goes to ${d.name ? `${d.name}, ` : ''}${d.email}.` : 'Type the drafter\'s email.');
      (d.email ? $('extfin-from') : $('extfin-to')).focus();
    }
  }

  async function sendMine() {
    if (busy || !lockedNow()) return false;
    const B = window.DraftBackupEmail;
    const to = $('extfin-to').value.trim(), from = $('extfin-from').value.trim();
    if (!V().validEmail(to)) { say('Type the drafter\'s email, like name@example.com.', true); $('extfin-to').focus(); return false; }
    if (!B) { say('Email is not available here. SAVE MY CHOICES and send the file yourself.', true); return false; }
    busy = true;
    $('extfin-send-go').disabled = true;
    try {
      // An address the customer typed stays in their copy (jb: "record the
      // DRAFTER EMAIL"); the drafter's own is in the view already.
      const drawn = String((viewOf && viewOf.drafter && viewOf.drafter.email) || '');
      const obj = withChoices({ from, drafterEmail: to.toLowerCase() === drawn.toLowerCase() ? '' : to });
      await B.sendFile({ to, name: fileName(), blob: blobOf(obj), progress: t => say(t) });
      document.body.dataset.choicesSent = to;
      showSend(false);
      say(`Sent to ${to}. Thank you!`);
      return true;
    } catch (e) {
      say(`Could not send: ${e && e.message ? e.message : e}. SAVE MY CHOICES keeps them on this computer.`, true);
      return false;
    } finally {
      busy = false;
      $('extfin-send-go').disabled = false;
    }
  }

  function showMine() {
    const box = $('extfin-mine');
    if (!box) return;
    box.hidden = !lockedNow();
  }

  // ── PICKING ─────────────────────────────────────────────────────────────
  function pickAt(clientX, clientY) {
    const v = V(), st = v.state;
    const stage = $('stage'), r = stage.getBoundingClientRect();
    if (!st.camera || !r.height) return null;
    const hit = window.DraftViewerCamera.rayHit(st.camera, st.shown, clientX - (r.left + r.width / 2), clientY - (r.top + r.height / 2), r.height);
    const p = hit && hit.face && hit.face.fid != null ? pieceOf.get(hit.face.fid) : null;
    select(p || null);
    return p || null;
  }

  function select(p) {
    picked = p;
    if (p && p.cat !== 'wall' && p.cat !== 'roof') all = false;
    paint();
    V().redraw();
  }

  // ── THE LIGHT ON THE PICKED PART ────────────────────────────────────────
  function drawHighlight() {
    const cv = $('extfin-hl');
    if (!cv) return;
    const st = V().state, stage = $('stage');
    const W = stage.clientWidth, H = stage.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    if (!picked || $('extfin').hidden || !st.camera) return;
    const lit = new Set(targets().flatMap(p => p.fids));
    const b = window.DraftViewerCamera.basis(st.camera);
    const focal = (H / 2) / Math.tan(st.camera.fov * Math.PI / 360);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = 'rgba(240,180,41,0.14)';
    g.strokeStyle = '#f0b429';
    g.lineWidth = 3;
    g.lineJoin = 'round';
    (st.shown || []).forEach(f => {
      if (f.fid == null || !lit.has(f.fid)) return;
      const q = f.pts.map(p => b.toCamera(p));
      if (q.some(p => p.z < 0.1)) return;
      g.beginPath();
      q.forEach((p, i) => {
        const x = W / 2 + p.x / p.z * focal, y = H / 2 - p.y / p.z * focal;
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      });
      g.closePath();
      g.fill();
      g.stroke();
    });
  }

  // ── THE PANEL ───────────────────────────────────────────────────────────
  function button(text, cls, onClick, title) {
    const b = document.createElement('button');
    b.type = 'button';
    if (cls) b.className = cls;
    b.textContent = text;
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  }

  function paint() {
    const panel = $('extfin');
    if (!panel || panel.hidden) { drawHighlight(); return; }
    const has = !!picked;
    $('extfin-hint').hidden = has;
    $('extfin-body').hidden = !has;
    $('extfin-undo').disabled = !undo.length;
    $('extfin-reset').disabled = !edits().length;
    if (has) {
      const fin = nowFinish(picked);
      $('extfin-name').textContent = picked.name;
      $('extfin-now').textContent = `Now: ${picked.cat === 'wall' ? `${finishLabel(fin).toLowerCase()} · ` : ''}${nowColour(picked)}`;
      const fam = family(picked);
      const one = $('extfin-one'), many = $('extfin-all');
      one.classList.toggle('on', !all);
      many.classList.toggle('on', all);
      many.textContent = picked.cat === 'wall' ? `ALL ${finishLabel(fin)} (${fam.length})`
        : picked.cat === 'roof' ? `WHOLE ROOF (${fam.length})` : picked.cat === 'door' ? `ALL DOORS (${fam.length})` : 'ALL';
      $('extfin-seg').hidden = fam.length < 2;
      // Materials: walls only.
      const mats = $('extfin-mats');
      mats.textContent = '';
      $('extfin-mats-head').hidden = picked.cat !== 'wall';
      mats.hidden = picked.cat !== 'wall';
      if (picked.cat === 'wall') {
        MATERIALS.forEach(m => {
          const b = button(m.label, `mat${m.id === fin ? ' on' : ''}`, () => {
            const keep = m.colours.includes(nowColour(picked));
            apply({ finish: m.id, colour: keep ? null : m.colours[0] });
          }, `${m.label}: change to ${m.label.toLowerCase()}`);
          b.dataset.material = m.id;
          b.style.background = TILE[m.id];
          mats.appendChild(b);
        });
      }
      const sw = $('extfin-colours');
      sw.textContent = '';
      const list = picked.cat === 'wall' ? (materialOf(fin) || MATERIALS[0]).colours : COLOURS[picked.cat] || TRIM;
      const now = nowColour(picked);
      list.forEach(c => {
        const b = button('', `sw${c === now ? ' on' : ''}`, () => apply({ colour: c }), c);
        b.style.background = c;
        b.dataset.colour = c;
        b.setAttribute('aria-label', c);
        sw.appendChild(b);
      });
    }
    drawHighlight();
  }

  function open(show) {
    const panel = $('extfin');
    const want = show == null ? panel.hidden : show;
    if (want) V().closeOthers('extfin');
    panel.hidden = !want;
    $('extfin-open').classList.toggle('lit', want);
    document.body.dataset.extfin = want ? '1' : '';
    paint();
    V().redraw();
  }

  function wire() {
    $('extfin-open').addEventListener('click', () => open());
    $('extfin-close').addEventListener('click', () => open(false));
    $('extfin-one').addEventListener('click', () => { all = false; paint(); });
    $('extfin-all').addEventListener('click', () => { all = true; paint(); });
    $('extfin-undo').addEventListener('click', undoOne);
    $('extfin-reset').addEventListener('click', resetAll);
    // A TAP on the house picks (a drag still turns it).
    const stage = $('stage');
    let down = null;
    stage.addEventListener('pointerdown', e => {
      down = $('extfin').hidden || (e.target.closest && e.target.closest('.panel, #pad, #pad-tab, #bone-foot, #walk-pad')) ? null
        : { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
    });
    stage.addEventListener('pointerup', e => {
      const d = down;
      down = null;
      if (!d || d.id !== e.pointerId || Date.now() - d.t > 600 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
      pickAt(e.clientX, e.clientY);
    });
    window.addEventListener('draft-viewer-loaded', () => {
      build();
      say('');
      if ($('extfin-send')) showSend(false);
      showMine();
      readDrafter();
      paint();
    });
    if ($('extfin-mine')) {
      $('extfin-save').addEventListener('click', saveMine);
      $('extfin-email').addEventListener('click', () => showSend($('extfin-send').hidden));
      $('extfin-send-back').addEventListener('click', () => { showSend(false); say(''); });
      $('extfin-send-go').addEventListener('click', sendMine);
      ['extfin-to', 'extfin-from'].forEach(id => $(id).addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') sendMine();
      }));
    }
    window.addEventListener('draft-viewer-drawn', drawHighlight);
    window.addEventListener('resize', drawHighlight);
  }

  wire();
  window.DraftViewerExtFinish = Object.freeze({
    open, pickAt, select: id => select(pieces[id] || null), apply, undo: undoOne, reset: resetAll, edits, changes,
    saveMine, sendMine, drafter: () => drafterOf(lockedNow()),
    setAll: on => { all = !!on; paint(); },
    pieces: () => pieces.map(p => ({ id: p.id, cat: p.cat, name: p.name, faces: p.fids.length, finish: nowFinish(p), colour: nowColour(p) })),
    picked: () => (picked ? picked.id : null),
    MATERIALS, COLOURS,
  });
})();
