// MODEL.html's page script, part 25: RAILING, the BUILD command.
//
// jb, 30 Nov 2026: "i will need another - BUILD command - RAILING. on the
// deck the guardrails around any deck more than 2ft above grade needs a
// guardrail" -- bottom rail 6" up, top rail 3'-6", 1 1/2" balusters at 4"
// o.c., POSTS 3 1/2, 5 1/2, 7 1/4 or round; on a stair 3'-0" over the
// nosings; inside the house 1" round black metal balusters, flat 2" rails and
// 2 1/2" steel posts; a stair between two walls just a handrail.
// railings.js holds what a railing is and every number; this part is the
// tool, the plan, the panel and the deck's warning.
//
// DRAWN like a WALL or a LINE (drawsRun, model/09): the same presses,
// chaining, T-square, snaps and typed lengths, on a storey's walls plan or
// its FLOOR LAYOUT. Each piece of a run is one railing. It picks what it is
// from where it is drawn: WOOD out on a deck, METAL inside the house; along
// a stair, a HANDRAIL where a wall stands beside it, else a GUARD. OBJ / PROP
// changes any of it.
//
// POSTS: AUTO -- one at each end (none where the end meets a wall) and as
// few between as keep them POST MAX apart -- until the drafter adds, drags or
// takes one away; then the run keeps its own (`posts`, feet along it). A
// picked railing shows its posts as handles: drag one along the run. + POST
// and - POST on the panel arm a click on the run; AUTO puts them back.
//
// A DECK MORE THAN 2 FT ABOVE GRADE with an edge no railing runs along and no
// house wall closes is marked GUARD NEEDED on its edge (house grade, the
// elevations' own). Its FLOOR panel offers RAIL OPEN EDGES, which runs a
// guard along each one.
//
// Loaded after part 24 and sharing the page's scope: drawing, selection,
// onActiveLevel, toS, ctx, canvas, skin, view, undoStack, markDirty, paint,
// setSelection, sayOnStrip, showSelectionProps, renderObjProp, cutEnv,
// newDrawingItemId, toolListeners, activeTool, stairLevels, modelEpoch.

(() => {
  const RL = () => window.DraftRailings;
  const G = () => window.DraftGeometry2D;
  const FMT = () => window.DraftFormatters;

  // ── WHERE RAILINGS LIVE ─────────────────────────────────────────────────
  // On a storey's walls plan and FLOOR LAYOUT (and the basement plan), both
  // showing every railing of the level.
  const viewOk = () => {
    if (!drawing || (typeof boneyardActive !== 'undefined' && boneyardActive)) return false;
    const v = onActiveLevel().viewId;
    return v === 'plan' || v === 'floor';
  };
  const all = () => (drawing && Array.isArray(drawing.railings) ? drawing.railings : []);
  const list = () => {
    if (!viewOk()) return [];
    const id = Number(onActiveLevel().levelId);
    return all().filter(r => Number(r.levelId) === id && r.start && r.end);
  };
  const isRailing = item => all().includes(item);

  // ── THE HOUSE AROUND IT ─────────────────────────────────────────────────
  const levelWalls = levelId => (drawing?.walls || []).filter(w => w && w.start && w.end
    && Number(w.levelId) === Number(levelId) && (w.view || 'plan') === 'plan');
  const halfThickFt = w => {
    const WT = window.DraftWallTypes;
    let inches = 5.5;
    try { inches = Number(WT?.wallTypeOf?.(w)?.totalIn) || 5.5; } catch (e) { inches = 5.5; }
    return inches / 24;
  };
  const distSeg = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
  };
  // A POINT AGAINST A WALL: within the wall's half thickness and `slackFt`.
  const onWall = (levelId, p, slackFt = 2 / 12) => levelWalls(levelId)
    .some(w => distSeg(p, w.start, w.end) <= halfThickFt(w) + slackFt);
  const endOnWall = r => end => onWall(r.levelId, end ? r.end : r.start);
  const postsOf = r => RL().postStations(r, { endOnWall: endOnWall(r) });
  // The posts stood up: a corner two guards meet at has one (the earlier
  // guard's), not one each.
  const standingOf = r => (RL().standingPosts ? RL().standingPosts(r, postsOf(r), RL().endSharedIn(r, all())) : postsOf(r));
  const insideHouse = (levelId, p) => {
    const walls = levelWalls(levelId);
    if (!walls.length || !G()?.roomLoops) return false;
    try { return G().roomLoops(walls).some(loop => G().pointInLoop(p, loop.points)); } catch (e) { return false; }
  };
  // THE STAIRS' NOSING LINES ON A LEVEL, heights from its own floor (0): a
  // stair going down from it and one coming up to it.
  const stairLinesOn = levelId => {
    const SG = window.DraftStairGeometry;
    if (!SG || typeof stairLevels !== 'function') return [];
    let levels;
    try { levels = stairLevels(); } catch (e) { return []; }
    const out = [];
    (drawing?.stairs || []).filter(st => st && st.start && st.end && st.widthFt > 0).forEach(stair => {
      const own = Number(stair.levelId) === Number(levelId);
      const lands = SG.stairLandingLevelId(stair.levelId, levels.floors) === Number(levelId);
      if (!own && !lands) return;
      try {
        const layout = SG.stairCurrentLayout(stair, levels);
        const topFt = own ? 0 : layout.riseFt;
        out.push(...RL().nosingLines(SG.stairPlanParts(stair, layout), {
          topFt, bottomFt: topFt - layout.riseFt, riserFt: layout.riserIn / 12, treadFt: SG.STAIR_TREAD_RUN_IN / 12, layout })
          .map(line => ({ ...line, own })));
      } catch (e) { /* a stair that will not lay out carries no rail */ }
    });
    // A DECK STAIR (model/26) going down from this storey's deck to its pad.
    try { out.push(...(window.ModelDeckStairs?.nosingLinesOn?.(levelId) || []).map(line => ({ ...line, own: false }))); } catch (e) { /* none */ }
    return out;
  };
  // `ownToo`: a stair going DOWN from this floor counts. A GUARD drawn
  // along one is the well's, level over this floor; a HANDRAIL along it, or
  // a guard along a flight coming UP to this floor, follows the nosings.
  const alongStair = (levelId, p, ownToo = true) => RL().nosingAt(stairLinesOn(levelId)
    .filter(line => ownToo || !line.own), p) != null;

  // ── DRAWING ONE ─────────────────────────────────────────────────────────
  // commitDrawnPiece (model/08) hands each piece of the run here.
  const commit = (from, to) => {
    const { levelId, viewId } = onActiveLevel();
    drawing.railings = Array.isArray(drawing.railings) ? drawing.railings : [];
    const start = { x: from.x, z: from.z }, end = { x: to.x, z: to.z };
    const mid = { x: (start.x + end.x) / 2, z: (start.z + end.z) / 2 };
    const style = insideHouse(levelId, mid) ? 'metal' : 'wood';
    const kind = alongStair(levelId, mid) && onWall(levelId, mid, 0.5) ? 'handrail' : 'guard';
    const stair = alongStair(levelId, mid, kind === 'handrail');
    const railing = { id: newDrawingItemId('railing'), levelId: Number(levelId), view: viewId === 'floor' ? 'floor' : 'plan',
      start, end, kind, style };
    drawing.railings.push(railing);
    undoStack.push({ kind: 'add-item', list: drawing.railings, item: railing });
    markDirty();
    sayOnStrip(`RAILING — ${kind === 'handrail' ? 'HANDRAIL' : 'GUARD'}, ${style === 'metal' ? 'METAL' : 'WOOD'}`
      + `${stair ? ', sloped 3\'-0" over the nosings' : ''}. Next corner, or ENTER to end. OBJ / PROP changes it.`);
    return { type: 'railing', item: railing };
  };
  // ARMED WHERE A RAILING CANNOT GO: said, and SELECT again.
  toolListeners.push(next => {
    if (next !== 'railing' || viewOk()) return;
    sayOnStrip('RAILING goes on a storey\'s FLOOR PLAN (WALLS) or its FLOOR LAYOUT — go to one of those first.');
    setTimeout(() => { if (activeTool === 'railing') setTool(RESTING_TOOL); }, 0);
  });

  // ── THE PLAN ────────────────────────────────────────────────────────────
  // The rail as two lines its width apart (a handrail its own 1 1/2"), the
  // posts solid. No balusters: at plan scale they are a smear, and the
  // elevations and sections draw every one.
  const MIN_RAIL_PX = 3;
  const railIsPicked = r => selection.some(en => en.item === r);
  const railInk = () => skin['draw-line'] || '#222';
  const frameOf = r => {
    const len = RL().lengthOf(r) || 1;
    const ux = (r.end.x - r.start.x) / len, uz = (r.end.z - r.start.z) / len;
    return { len, ux, uz, nx: -uz, nz: ux };
  };
  const paintOne = (c, r) => {
    const s = RL().spec(r);
    const f = frameOf(r);
    const a = toS(r.start), b = toS(r.end);
    const pxPerFt = Math.hypot(b.x - a.x, b.y - a.y) / f.len;
    const halfFt = Math.max((s.kind === 'handrail' ? s.handrailIn : s.railWIn) / 24, MIN_RAIL_PX / 2 / (pxPerFt || 1));
    const off = (p, k) => toS({ x: p.x + f.nx * k, z: p.z + f.nz * k });
    const corners = [off(r.start, halfFt), off(r.end, halfFt), off(r.end, -halfFt), off(r.start, -halfFt)];
    c.save();
    c.setLineDash([]);
    c.lineWidth = 1;
    c.strokeStyle = railInk();
    c.fillStyle = s.style === 'metal' ? 'rgba(40, 40, 40, 0.28)' : 'rgba(196, 160, 108, 0.45)';
    c.beginPath();
    corners.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
    c.fill();
    c.stroke();
    // THE POSTS, solid, turned with the run.
    c.fillStyle = s.style === 'metal' ? '#1d1d1d' : railInk();
    standingOf(r).forEach(t => {
      const p = RL().pointAt(r, t);
      const half = s.postIn / 24;
      if (s.postShape === 'round') {
        const q = toS(p), rr = Math.max(2, half * pxPerFt);
        c.beginPath(); c.arc(q.x, q.y, rr, 0, Math.PI * 2); c.fill();
        return;
      }
      const at = (du, dv) => toS({ x: p.x + f.ux * du + f.nx * dv, z: p.z + f.uz * du + f.nz * dv });
      const pts = [at(-half, -half), at(half, -half), at(half, half), at(-half, half)];
      c.beginPath();
      pts.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
      c.closePath();
      c.fill();
    });
    // A PICKED RUN'S POSTS ARE HANDLES (drag along it).
    if (railIsPicked(r) && selection.length === 1) {
      c.strokeStyle = skin['draw-selected'] || '#d4500a';
      c.lineWidth = 2;
      postsOf(r).forEach(t => {
        const q = toS(RL().pointAt(r, t));
        c.strokeRect(q.x - POST_GRAB_PX + 2, q.y - POST_GRAB_PX + 2, (POST_GRAB_PX - 2) * 2, (POST_GRAB_PX - 2) * 2);
      });
    }
    c.restore();
  };
  const paintRailings = c => {
    const target = c || ctx;
    const here = list();
    here.forEach(r => paintOne(target, r));
    paintGuardNeeded(target);
    if (canvas && canvas.setAttribute) {
      canvas.setAttribute('data-railings-plan', JSON.stringify(here.map(r => ({ id: r.id, kind: RL().spec(r).kind,
        style: RL().spec(r).style, posts: standingOf(r).map(t => Number(t.toFixed(4))) }))));
    }
  };

  // ── PICKING ─────────────────────────────────────────────────────────────
  // Within the rail's band or a few pixels of it.
  const PICK_PX = 6;
  const railAt = pt => {
    const here = list();
    let best = null, bestD = Infinity;
    here.forEach(r => {
      const a = toS(r.start), b = toS(r.end), p = toS(pt);
      const d = distSeg({ x: p.x, z: p.y }, { x: a.x, z: a.y }, { x: b.x, z: b.y });
      const s = RL().spec(r);
      const pxPerFt = Math.hypot(b.x - a.x, b.y - a.y) / (RL().lengthOf(r) || 1);
      const reach = Math.max(PICK_PX, (Math.max(s.railWIn, s.postIn) / 24) * pxPerFt + 2);
      if (d <= reach && d < bestD) { best = r; bestD = d; }
    });
    return best;
  };

  // ── POSTS BY HAND ───────────────────────────────────────────────────────
  const POST_GRAB_PX = 9;
  const postNear = (r, pt) => {
    const p = toS(pt);
    let best = null, bestD = POST_GRAB_PX;
    postsOf(r).forEach((t, i) => {
      const q = toS(RL().pointAt(r, t));
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d <= bestD) { best = { t, i }; bestD = d; }
    });
    return best;
  };
  const setPosts = (r, posts, said) => {
    const before = { ...r };
    if (posts == null) delete r.posts;
    else r.posts = posts.slice().sort((a, b) => a - b).map(t => Math.round(t * 10000) / 10000);
    undoStack.push({ kind: 'props', edits: [{ item: r, before }] });
    markDirty();
    if (said) sayOnStrip(said);
    railRefreshPanels();
    paint();
  };
  // + POST / - POST: the next click on the run (or its post) does it.
  let postMode = null;   // { kind: 'add' | 'remove', railing }
  toolListeners.push(() => { postMode = null; });
  const armPost = (kind, r) => {
    postMode = { kind, railing: r };
    sayOnStrip(kind === 'add' ? 'click on the RAILING where the new post goes (Esc to stop).'
      : 'click the POST to take away (Esc to stop).');
    railRefreshPanels();
  };
  const cancelPostMode = () => { if (postMode) { postMode = null; railRefreshPanels(); } };
  const postPress = pt => {
    if (!postMode) return false;
    const r = postMode.railing;
    if (!all().includes(r)) { postMode = null; return false; }
    if (postMode.kind === 'remove') {
      const hit = postNear(r, pt);
      if (!hit) { sayOnStrip('That is not one of its posts — click a post on the picked RAILING (Esc to stop).'); return true; }
      const now = postsOf(r).filter((_, i) => i !== hit.i);
      setPosts(r, now, `Post taken away — ${now.length} left. AUTO puts them back as they were drawn.`);
      return true;
    }
    if (RL().offRun(r, pt) > Math.max(1, 12 / (view.scale || 6))) {
      sayOnStrip('Click ON the picked RAILING where the post goes (Esc to stop).');
      return true;
    }
    const t = RL().tOf(r, pt);
    const now = [...postsOf(r), t];
    setPosts(r, now, `Post added — ${now.length} on this run. + POST again for another.`);
    postMode = null;
    railRefreshPanels();
    return true;
  };
  // THE DRAG (model/16 moveDrag kind 'railpost').
  const postGrab = pt => {
    if (selection.length !== 1 || !isRailing(selection[0].item)) return null;
    const r = selection[0].item;
    const hit = postNear(r, pt);
    if (!hit) return null;
    return { railing: r, index: hit.i, before: { ...r }, posts: postsOf(r) };
  };
  const postDragTo = (md, raw) => {
    const t = RL().tOf(md.railing, raw);
    const posts = md.posts.slice();
    posts[md.index] = t;
    md.railing.posts = posts.map(v => Math.round(v * 10000) / 10000);
  };
  const postDragEnd = md => {
    const r = md.railing;
    if (JSON.stringify(r.posts) === JSON.stringify(md.before.posts)) return;
    r.posts = r.posts.slice().sort((a, b) => a - b);
    undoStack.push({ kind: 'props', edits: [{ item: r, before: md.before }] });
    markDirty();
    sayOnStrip('POST moved along the RAILING; the balusters re-space. AUTO on its panel puts the posts back.');
    railRefreshPanels();
  };

  // ── THE DECK'S WARNING ──────────────────────────────────────────────────
  // How high each deck on this level stands over grade (the elevations'
  // own house grade), worked out once per edit of the drawing.
  let heightCache = { epoch: -1, level: null, heights: new Map() };
  const deckHeights = levelId => {
    const epoch = typeof modelEpoch !== 'undefined' ? modelEpoch : 0;
    if (heightCache.epoch === epoch && heightCache.level === levelId) return heightCache.heights;
    const heights = new Map();
    try {
      const CV = window.DraftCutView;
      const env = cutEnv();
      const stack = CV.sectionLevelStack(env);
      const level = stack.floors.find(l => Number(l.id) === Number(levelId));
      const grade = stack.foundation.grade;
      if (level && Number.isFinite(grade)) {
        decksOn(levelId).forEach(deck => {
          heights.set(deck, level.floorTop - G().deckSpec(deck).dropFt - grade);
        });
      }
    } catch (e) { /* no stack, no warning */ }
    heightCache = { epoch, level: levelId, heights };
    return heights;
  };
  const decksOn = levelId => {
    const own = (drawing?.floors || []).filter(f => f && Number(f.levelId) === Number(levelId)
      && (f.view || 'floor') === 'floor' && Array.isArray(f.points) && f.points.length >= 3);
    return own.length && G()?.deckFloors ? G().deckFloors(own, drawing?.walls || []) : [];
  };
  const edgesOf = deck => {
    const pts = G().flattenLoop ? G().flattenLoop(deck.points) : deck.points;
    return pts.map((a, i) => [a, pts[(i + 1) % pts.length]]).filter(([a, b]) => Math.hypot(b.x - a.x, b.z - a.z) > 0.25);
  };
  // AN EDGE THE HOUSE CLOSES: its middle against a wall of the storey.
  const edgeOnHouse = (levelId, a, b) => onWall(levelId, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, 0.75);
  // AN EDGE WITH A RAILING ALONG IT, anywhere along it: a run lying along
  // the edge (within 10 degrees of it) over some stretch of its inside -- a
  // run that only touches its corner does not count.
  const edgeRailed = (levelId, a, b) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / (len || 1), uz = (b.z - a.z) / (len || 1);
    const rails = all().filter(r => Number(r.levelId) === Number(levelId)).filter(r => {
      const f = frameOf(r);
      return Math.abs(f.ux * ux + f.uz * uz) >= Math.cos(Math.PI / 18);
    });
    const n = Math.max(2, Math.ceil(len * 2));
    for (let i = 1; i < n; i += 1) {
      const p = { x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n };
      if (rails.some(r => RL().offRun(r, p) <= 0.5 && distSeg(p, r.start, r.end) <= 0.5)) return true;
    }
    return false;
  };
  // An edge a DECK STAIR leaves from is open only either side of the stair.
  const besideStairs = (levelId, [a, b]) => {
    let gaps = [];
    try { gaps = window.ModelDeckStairs?.gapsOn?.(levelId, a, b) || []; } catch (e) { gaps = []; }
    if (!gaps.length) return [[a, b]];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const at = t => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    const pieces = [];
    let from = 0;
    gaps.sort((p, q) => p[0] - q[0]).forEach(([t0, t1]) => {
      if ((t0 - from) * len > 0.25) pieces.push([at(from), at(t0)]);
      from = Math.max(from, t1);
    });
    if ((1 - from) * len > 0.25) pieces.push([at(from), b]);
    return pieces;
  };
  const openEdges = (levelId, deck) => edgesOf(deck)
    .filter(([a, b]) => !edgeOnHouse(levelId, a, b))
    .flatMap(edge => besideStairs(levelId, edge))
    .filter(([a, b]) => !edgeRailed(levelId, a, b));
  const needsGuard = (levelId, deck) => (deckHeights(levelId).get(deck) ?? 0) > RL().GUARD_OVER_FT + 1e-6;
  const guardWarnings = () => {
    if (!viewOk()) return [];
    const levelId = Number(onActiveLevel().levelId);
    return decksOn(levelId).filter(deck => needsGuard(levelId, deck))
      .flatMap(deck => openEdges(levelId, deck).map(([a, b]) => ({ deck, a, b })));
  };
  const paintGuardNeeded = c => {
    const warn = guardWarnings();
    if (canvas && canvas.setAttribute) canvas.setAttribute('data-guard-needed', String(warn.length));
    if (!warn.length) return;
    c.save();
    c.strokeStyle = '#d0281e';
    c.fillStyle = '#d0281e';
    c.lineWidth = 2.5;
    c.setLineDash([7, 5]);
    c.font = '700 11px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    warn.forEach(({ a, b }) => {
      const p = toS(a), q = toS(b);
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke();
      const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      c.save();
      c.lineWidth = 3;
      c.setLineDash([]);
      c.strokeStyle = skin['surface-page'] || '#ffffff';
      c.strokeText('GUARD NEEDED', mx, my - 9);
      c.fillText('GUARD NEEDED', mx, my - 9);
      c.restore();
    });
    c.restore();
  };
  // RAIL OPEN EDGES: a WOOD GUARD along each open edge of the deck, one
  // UNDO for all of them.
  const railOpenEdges = deck => {
    const levelId = Number(deck.levelId);
    const edges = openEdges(levelId, deck);
    if (!edges.length) { sayOnStrip('Every edge of this deck has a railing or the house along it.'); return []; }
    drawing.railings = Array.isArray(drawing.railings) ? drawing.railings : [];
    const made = edges.map(([a, b]) => ({ id: newDrawingItemId('railing'), levelId, view: 'floor',
      start: { x: a.x, z: a.z }, end: { x: b.x, z: b.z }, kind: 'guard', style: 'wood' }));
    made.forEach(r => drawing.railings.push(r));
    undoStack.push({ kind: 'batch', steps: made.map(item => ({ kind: 'add-item', list: drawing.railings, item })) });
    markDirty();
    setSelection(made.map(item => ({ type: 'railing', item })));
    sayOnStrip(`${made.length} RAILING${made.length > 1 ? 'S' : ''} along the open edge${made.length > 1 ? 's' : ''} — `
      + 'a 3\'-6" WOOD guard. Leave a gap for the stair by breaking one, or DELETE the piece. UNDO takes them all back.');
    paint();
    return made;
  };
  // THE ROW ON A DECK'S FLOOR PANEL (model/15 floorPropsNode).
  const deckRow = floors => {
    const decks = floors.filter(f => decksOn(f.levelId).includes(f));
    if (!decks.length) return null;
    const box = document.createElement('div');
    box.dataset.propRow = 'railing';
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = 'RAILING';
    const chips = document.createElement('div');
    chips.className = 'chip-row';
    chips.append(railChip('RAIL OPEN EDGES', { railOpenEdges: '' }, null, () => decks.forEach(railOpenEdges),
      'Run a 3\'-6" guard along every edge of this deck that has no railing and no house wall'));
    box.append(name, chips);
    const high = decks.filter(d => needsGuard(Number(d.levelId), d));
    box.append(railHelp(high.length
      ? `MORE THAN ${RL().GUARD_OVER_FT}' ABOVE GRADE: A GUARD IS NEEDED ON EVERY OPEN EDGE (MARKED IN RED).`
      : `${RL().GUARD_OVER_FT}' OR LESS ABOVE GRADE: A GUARD IS NOT REQUIRED.`, 'deckGuardHelp'));
    return box;
  };

  // ── EDITS, each one UNDO ────────────────────────────────────────────────
  const railRefreshPanels = () => {
    showSelectionProps();
    if (typeof renderObjProp === 'function') renderObjProp();
  };
  const railEdit = (items, change, said) => {
    const edits = items.map(item => ({ item, before: { ...item } }));
    items.forEach(change);
    undoStack.push({ kind: 'props', edits });
    markDirty();
    if (said) sayOnStrip(said);
    railRefreshPanels();
    paint();
  };
  // A STYLE CHANGE TAKES THE NEW STYLE'S SIZES: the sizes typed for wood
  // would be wrong on steel.
  const STYLE_SIZES = ['balusterIn', 'balusterShape', 'postIn', 'postShape', 'railWIn', 'railTIn'];
  const setField = (items, key, value) => railEdit(items, r => {
    if (value == null) delete r[key]; else r[key] = value;
    if (key === 'style') STYLE_SIZES.forEach(k => delete r[k]);
  }, null);

  // ── THE PANEL ───────────────────────────────────────────────────────────
  const railRow = (label, ...kids) => {
    const r = document.createElement('div');
    r.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    r.append(name, ...kids);
    return r;
  };
  const railChip = (text, data, pressed, onClick, title) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sel-chip';
    b.textContent = text;
    Object.entries(data).forEach(([k, v]) => { b.dataset[k] = v; });
    if (pressed != null) b.setAttribute('aria-pressed', String(!!pressed));
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };
  const chips = (...kids) => { const d = document.createElement('div'); d.className = 'chip-row'; d.append(...kids); return d; };
  const railHelp = (text, data) => {
    const d = document.createElement('div');
    d.className = 'sel-help';
    if (data) d.dataset[data] = '';
    d.textContent = text;
    return d;
  };
  const agreed = (items, f) => { const v = f(items[0]); return items.every(i => f(i) === v) ? v : null; };
  const inch = v => FMT().formatInchesOnly(v);
  const feetInches = v => (FMT().formatArchitecturalInches ? FMT().formatArchitecturalInches(v) : inch(v));
  // AN INCH BOX: typed with fractions, refused outside its span.
  const inchBox = (label, items, key, data) => {
    const [lo, hi] = RL().LIMITS[key];
    const now = agreed(items, r => RL().spec(r)[key]);
    const field = window.ModelGroundNumberField(label, now ?? '', lo, hi, 0.125, v => {
      if (v === null) {
        sayOnStrip(`${label.replace(/, IN$/, '')} runs from ${inch(lo)} to ${inch(hi)}.`);
        return agreed(items, r => RL().spec(r)[key]) ?? '';
      }
      setField(items, key, v);
      return v;
    }, { fractions: true });
    field.dataset.railingField = data;
    return field;
  };
  const railPanel = items => {
    const rails = items.filter(isRailing);
    if (!rails.length) return null;
    const box = document.createElement('div');
    box.dataset.railingPanel = '';
    const specs = rails.map(r => RL().spec(r));
    const kind = agreed(rails, r => RL().spec(r).kind);
    const style = agreed(rails, r => RL().spec(r).style);
    box.append(railRow('TYPE', chips(
      railChip('GUARD', { railingKind: 'guard' }, kind === 'guard', () => setField(rails, 'kind', 'guard'),
        'Posts, a top and bottom rail and balusters'),
      railChip('HANDRAIL', { railingKind: 'handrail' }, kind === 'handrail', () => setField(rails, 'kind', 'handrail'),
        'Just a rail 3\'-0" over the nosings, on a wall: no posts, no balusters'))));
    box.append(railRow('STYLE', chips(
      railChip('WOOD', { railingStyle: 'wood' }, style === 'wood', () => setField(rails, 'style', 'wood'),
        'A deck\'s: 1 1/2" square balusters, 2x4 rails, wood posts'),
      railChip('METAL', { railingStyle: 'metal' }, style === 'metal', () => setField(rails, 'style', 'metal'),
        'Inside the house: 1" round black balusters, flat 2" rails, 2 1/2" steel posts'))));
    box.append(inchBox('TOP RAIL, IN', rails, 'heightIn', 'height'));
    box.append(railHelp(`TOP OF THE TOP RAIL OVER THE DECK OR FLOOR (${feetInches(RL().COMMON.heightIn)} DEFAULT).`));
    box.append(inchBox('ON STAIRS, IN', rails, 'stairHeightIn', 'stairHeight'));
    box.append(railHelp(`OVER THE STAIR NOSINGS, SLOPING WITH THE FLIGHT (${feetInches(RL().COMMON.stairHeightIn)} DEFAULT). A HANDRAIL IS THIS HIGH ALL ALONG.`));
    if (kind !== 'handrail') {
      box.append(inchBox('BOTTOM RAIL, IN', rails, 'bottomRailIn', 'bottomRail'));
      box.append(railHelp(`TOP OF THE BOTTOM RAIL OVER THE SURFACE (${inch(RL().COMMON.bottomRailIn)} DEFAULT).`));
      // BALUSTERS
      const bShape = agreed(rails, r => RL().spec(r).balusterShape);
      const bSize = agreed(rails, r => RL().spec(r).balusterIn);
      const sizes = RL().BALUSTER_SIZES[style || 'wood'];
      box.append(railRow('BALUSTERS', chips(
        railChip('SQUARE', { railingBalusterShape: 'square' }, bShape === 'square', () => setField(rails, 'balusterShape', 'square')),
        railChip('ROUND', { railingBalusterShape: 'round' }, bShape === 'round', () => setField(rails, 'balusterShape', 'round')),
        ...sizes.map(v => railChip(inch(v), { railingBalusterSize: String(v) }, bSize === v, () => setField(rails, 'balusterIn', v))))));
      box.append(inchBox('BALUSTER, IN', rails, 'balusterIn', 'baluster'));
      box.append(inchBox('SPACING O.C., IN', rails, 'balusterOcIn', 'balusterOc'));
      const clear = specs.length ? Math.max(0, specs[0].balusterOcIn - specs[0].balusterIn) : 0;
      box.append(railHelp(`${inch(clear)} CLEAR BETWEEN BALUSTERS (4" MAX). THEY ARE CENTRED BETWEEN THE POSTS.`, 'railingClear'));
      // POSTS
      const pShape = agreed(rails, r => RL().spec(r).postShape);
      const pSize = agreed(rails, r => RL().spec(r).postIn);
      box.append(railRow('POSTS', chips(
        railChip('SQUARE', { railingPostShape: 'square' }, pShape === 'square', () => setField(rails, 'postShape', 'square')),
        railChip('ROUND', { railingPostShape: 'round' }, pShape === 'round', () => setField(rails, 'postShape', 'round')),
        ...RL().POST_SIZES[style || 'wood'].map(v => railChip(inch(v), { railingPostSize: String(v) }, pSize === v,
          () => setField(rails, 'postIn', v))))));
      box.append(inchBox(pShape === 'round' ? 'POST DIA., IN' : 'POST, IN', rails, 'postIn', 'post'));
      const maxFt = agreed(rails, r => RL().spec(r).postMaxFt);
      const maxField = window.ModelGroundNumberField('POST MAX, FT', maxFt ?? '', RL().LIMITS.postMaxFt[0], RL().LIMITS.postMaxFt[1], 0.5, v => {
        if (v === null) { sayOnStrip(`POST MAX runs from ${RL().LIMITS.postMaxFt[0]}' to ${RL().LIMITS.postMaxFt[1]}'.`); return maxFt ?? ''; }
        setField(rails, 'postMaxFt', v);
        return v;
      });
      maxField.dataset.railingField = 'postMax';
      box.append(maxField);
      if (rails.length === 1) {
        const r = rails[0];
        const hand = Array.isArray(r.posts);
        box.append(railRow('PLACE POSTS', chips(
          railChip('AUTO', { railingPostsAuto: '' }, !hand, () => { if (hand) setPosts(r, null, 'POSTS back to AUTO: each end and evenly between.'); },
            'One at each end (none against a wall) and evenly between, no farther apart than POST MAX'),
          railChip('+ POST', { railingPostAdd: '' }, postMode?.kind === 'add', () => armPost('add', r), 'Click on the railing to add a post'),
          railChip('− POST', { railingPostRemove: '' }, postMode?.kind === 'remove', () => armPost('remove', r), 'Click a post to take it away'))));
        box.append(railHelp(`${standingOf(r).length} POSTS${hand ? ' PLACED BY HAND' : ' (AUTO)'}. DRAG A POST ALONG THE RAILING TO MOVE IT.`, 'railingPostsHelp'));
      }
      // RAILS
      box.append(inchBox('RAIL WIDTH, IN', rails, 'railWIn', 'railW'));
      box.append(inchBox('RAIL THICK, IN', rails, 'railTIn', 'railT'));
    } else {
      box.append(inchBox('RAIL, IN', rails, 'handrailIn', 'handrail'));
      box.append(railHelp('A HANDRAIL ON A WALL: NO POSTS, NO BALUSTERS. GUARD PUTS THEM BACK.'));
    }
    const lenFt = rails.reduce((sum, r) => sum + RL().lengthOf(r), 0);
    box.append(railHelp(`${rails.length > 1 ? `${rails.length} RAILINGS, ` : ''}${feetInches(lenFt * 12)} LONG.`, 'railingLength'));
    return { title: rails.length > 1 ? `${rails.length} RAILINGS` : (kind === 'handrail' ? 'HANDRAIL' : 'RAILING'), node: box };
  };

  window.ModelRailings = Object.freeze({
    list, all, isRailing, commit, paint: paintRailings, at: railAt, panel: railPanel, deckRow, railOpenEdges,
    guardWarnings, openEdges, postsOf, postPress, postGrab, postDragTo, postDragEnd, cancelPostMode,
    postMode: () => postMode, viewOk,
  });
  if (typeof paint === 'function') paint();
})();
