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
    // TEXT LOCKED (jb, 4 Dec 2026, model/03 textInk): the words at the DIM /
    // TEXT scale with the rest of the plan's text; FREE, 11px as always.
    const k = typeof textInk === 'function' ? textInk(c) : 1;
    c.font = `700 ${11 * k}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    warn.forEach(({ a, b }) => {
      const p = toS(a), q = toS(b);
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke();
      const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      c.save();
      c.lineWidth = 3 * Math.min(1, k);
      c.setLineDash([]);
      c.strokeStyle = skin['surface-page'] || '#ffffff';
      c.strokeText('GUARD NEEDED', mx, my - 9 * k);
      c.fillText('GUARD NEEDED', mx, my - 9 * k);
      c.restore();
    });
    c.restore();
  };
  // RAIL OPEN EDGES: a WOOD GUARD along each open edge of the deck, one
  // UNDO for all of them.
  // The guards themselves, not yet in the drawing (DECK WITH STAIR, model/26,
  // puts them in with its deck under one UNDO).
  const openEdgeGuards = deck => {
    const levelId = Number(deck.levelId);
    return openEdges(levelId, deck).map(([a, b]) => ({ id: newDrawingItemId('railing'), levelId, view: 'floor',
      start: { x: a.x, z: a.z }, end: { x: b.x, z: b.z }, kind: 'guard', style: 'wood' }));
  };
  const railOpenEdges = deck => {
    const made = openEdgeGuards(deck);
    if (!made.length) { sayOnStrip('Every edge of this deck has a railing or the house along it.'); return []; }
    drawing.railings = Array.isArray(drawing.railings) ? drawing.railings : [];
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
    // INFILL AND COLOUR (jb, 5 Dec 2026: "a 'glass' panel (instead of
    // bullusters)" with "the rail color changing availble too"). BALUSTERS
    // is stored as nothing; the colour's DEFAULT is the style's own.
    if (kind !== 'handrail') {
      const infill = agreed(rails, r => RL().spec(r).infill);
      box.append(railRow('INFILL', chips(
        railChip('BALUSTERS', { railingInfill: 'balusters' }, infill === 'balusters', () => setField(rails, 'infill', null),
          'Balusters between the rails, 4" o.c.'),
        railChip('GLASS', { railingInfill: 'glass' }, infill === 'glass', () => setField(rails, 'infill', 'glass'),
          'A clear glass panel between each pair of posts, the posts and both rails kept'))));
    }
    const DF = window.DraftDeckFinishes;
    if (DF) {
      const picked = agreed(rails, r => (typeof r.color === 'string' ? r.color.toLowerCase() : null));
      const pickColour = hex => setField(rails, 'color', hex ? String(hex).toLowerCase() : null);
      const bar = document.createElement('input');
      bar.type = 'color';
      bar.className = 'sel-colour';
      bar.title = 'Any colour';
      bar.dataset.railingColourBar = '';
      bar.value = agreed(rails, r => RL().spec(r).color) || (style === 'metal' ? '#222224' : '#b0926c');
      bar.addEventListener('change', () => pickColour(bar.value));
      box.append(railRow('COLOUR', chips(
        railChip('DEFAULT', { railingColour: '' }, picked === null, () => pickColour(null),
          'The style\'s own: deck wood, black steel, or black aluminium on glass'),
        ...DF.RAIL_COLOURS.map(([name, hex]) => railChip(name, { railingColour: hex }, picked === hex, () => pickColour(hex))),
        bar)));
      box.append(railHelp('POSTS, RAILS AND BALUSTERS. SHOWS IN 3D.'));
    }
    box.append(inchBox('TOP RAIL, IN', rails, 'heightIn', 'height'));
    box.append(railHelp(`TOP OF THE TOP RAIL OVER THE DECK OR FLOOR (${feetInches(RL().COMMON.heightIn)} DEFAULT).`));
    box.append(inchBox('ON STAIRS, IN', rails, 'stairHeightIn', 'stairHeight'));
    box.append(railHelp(`OVER THE STAIR NOSINGS, SLOPING WITH THE FLIGHT (${feetInches(RL().COMMON.stairHeightIn)} DEFAULT). A HANDRAIL IS THIS HIGH ALL ALONG.`));
    if (kind !== 'handrail') {
      box.append(inchBox('BOTTOM RAIL, IN', rails, 'bottomRailIn', 'bottomRail'));
      box.append(railHelp(`TOP OF THE BOTTOM RAIL OVER THE SURFACE (${inch(RL().COMMON.bottomRailIn)} DEFAULT).`));
      // BALUSTERS (none on a GLASS railing)
      const glassy = agreed(rails, r => RL().spec(r).infill) === 'glass';
      const bShape = agreed(rails, r => RL().spec(r).balusterShape);
      const bSize = agreed(rails, r => RL().spec(r).balusterIn);
      const sizes = RL().BALUSTER_SIZES[style || 'wood'];
      if (!glassy) box.append(railRow('BALUSTERS', chips(
        railChip('SQUARE', { railingBalusterShape: 'square' }, bShape === 'square', () => setField(rails, 'balusterShape', 'square')),
        railChip('ROUND', { railingBalusterShape: 'round' }, bShape === 'round', () => setField(rails, 'balusterShape', 'round')),
        ...sizes.map(v => railChip(inch(v), { railingBalusterSize: String(v) }, bSize === v, () => setField(rails, 'balusterIn', v))))));
      if (!glassy) {
        box.append(inchBox('BALUSTER, IN', rails, 'balusterIn', 'baluster'));
        box.append(inchBox('SPACING O.C., IN', rails, 'balusterOcIn', 'balusterOc'));
        const clear = specs.length ? Math.max(0, specs[0].balusterOcIn - specs[0].balusterIn) : 0;
        box.append(railHelp(`${inch(clear)} CLEAR BETWEEN BALUSTERS (4" MAX). THEY ARE CENTRED BETWEEN THE POSTS.`, 'railingClear'));
      } else {
        box.append(railHelp(`3/8" GLASS BETWEEN THE POSTS, 1" OFF EACH POST, FROM THE BOTTOM RAIL TO THE TOP RAIL.`, 'railingGlass'));
      }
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

  // ── RESIZING A DECK BY ITS GUARDS (jb, 3 Dec 2026) ──────────────────────
  //
  // "i need to change the deck size.. can we make the guarlails able to
  // slinde paralell like the walls do so i can resize easy ?" -- and on the
  // card, the posts and EF pads under the edge ride along. Then, testing:
  // "the posts don't 'stick together'" and "can't pick the node and make it
  // longer".
  //
  // TWO GESTURES on a picked railing (model/16 arms them):
  //
  //   ITS BODY, pressed and dragged: the run slides SQUARE TO ITSELF. On a
  //   deck's edge it is the DECK EDGE that slides (model/16's own 'roomedge'
  //   push, catches and all), and everything standing on that edge comes with
  //   it -- every railing along it, its deck stairs, the posts and EF pads
  //   within a foot of it. Off a deck, the run alone. Either way the railings
  //   whose ends meet the moved line stretch along their own lines to stay
  //   joined. The joist arrow, GUARD NEEDED and the skirt are read from the
  //   deck, so they follow by themselves.
  //
  //   ITS END, pressed and dragged: that end goes where the hand takes it
  //   (the drawing snaps; with the T-square, along the run by the foot), and
  //   the ends of other railings on the same spot go with it, so the corner
  //   stays one corner with one post.
  //
  // A deck's edge pushed with the DECK picked carries the same load.
  // One gesture, one UNDO.
  const JOIN_FT = 0.3;          // ends this close are one corner
  const ON_EDGE_FT = 0.75;      // a railing this close along a deck edge is on it
  const POST_REACH_FT = 1;      // a post under the rim joist (deckPostOf's foot)
  const END_GRAB_PX = 10;
  const railUnitOf = (a, b) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    return len > 1e-9 ? { x: (b.x - a.x) / len, z: (b.z - a.z) / len, len } : null;
  };
  const parallel = (u, v) => Math.abs(u.x * v.z - u.z * v.x) < 0.02;
  // THE DECK EDGE A RAILING RUNS ALONG, or null.
  const deckEdgeOf = r => {
    const ru = railUnitOf(r.start, r.end);
    if (!ru) return null;
    for (const deck of decksOn(r.levelId)) {
      const pts = deck.points, n = pts.length;
      for (let i = 0; i < n; i += 1) {
        const a = pts[i], b = pts[(i + 1) % n], eu = railUnitOf(a, b);
        if (!eu || !parallel(ru, eu)) continue;
        if (distSeg(r.start, a, b) <= ON_EDGE_FT && distSeg(r.end, a, b) <= ON_EDGE_FT) return { deck, index: i };
      }
    }
    return null;
  };
  // WHAT A LINE a -> b CARRIES when it slides along its left normal: the
  // railings on it (`movers` and any other along it), the railings meeting
  // it (stretched), and -- for a deck edge -- its stairs and posts.
  const carryFor = ({ levelId, a, b, movers = [], deck = null }) => {
    const u = railUnitOf(a, b);
    if (!u) return null;
    const n = { x: -u.z, z: u.x };
    const along = p => (p.x - a.x) * u.x + (p.z - a.z) * u.z;
    const nearLine = (p, reach) => distSeg(p, a, b) <= reach;
    const rails = all().filter(r => r && r.start && r.end && Number(r.levelId) === Number(levelId));
    const moving = new Set(movers);
    if (deck) rails.forEach(r => {
      const ru = railUnitOf(r.start, r.end);
      if (ru && parallel(ru, u) && nearLine(r.start, ON_EDGE_FT) && nearLine(r.end, ON_EDGE_FT)) moving.add(r);
    });
    const ends = [...moving].flatMap(r => [r.start, r.end]);
    const stretch = [];
    rails.filter(r => !moving.has(r)).forEach(r => {
      const ru = railUnitOf(r.start, r.end);
      if (!ru || parallel(ru, u)) return;
      const touches = p => nearLine(p, JOIN_FT) || ends.some(q => Math.hypot(q.x - p.x, q.z - p.z) <= JOIN_FT);
      const end = touches(r.end) ? 'end' : touches(r.start) ? 'start' : null;
      if (end) stretch.push({ item: r, end, before: { ...r } });
    });
    const stairs = !deck ? [] : (window.ModelDeckStairs?.all?.() || []).filter(st => st && st.start
      && Number(st.levelId) === Number(levelId)
      && ((st.deckId != null && String(st.deckId) === String(deck.id) && nearLine(st.start, ON_EDGE_FT))
        || (st.deckId == null && nearLine(st.start, ON_EDGE_FT))));
    const posts = !deck ? [] : (drawing?.columns || []).filter(c => c && c.point
      && distSeg(c.point, a, b) <= POST_REACH_FT
      && along(c.point) >= -POST_REACH_FT && along(c.point) <= u.len + POST_REACH_FT
      && (typeof deckPostOf !== 'function' || deckPostOf(c, levelId)));
    // THE JOIST ARROW picked up as a line of the drafter's own (its `joist`
    // seed names this deck): when it runs across the edge, its end nearer
    // the edge follows, so it still spans the deck.
    const joists = !deck ? [] : (drawing?.lines || []).filter(l => l && l.start && l.end && l.joist
      && String(l.joist.seed) === `deck:${deck.id}`).flatMap(l => {
      const lu = railUnitOf(l.start, l.end);
      if (!lu || Math.abs(lu.x * n.x + lu.z * n.z) < 0.98) return [];
      const end = distSeg(l.end, a, b) <= distSeg(l.start, a, b) ? 'end' : 'start';
      return [{ item: l, end, before: { ...l } }];
    });
    return {
      n, u, a, b, joists,
      movers: [...moving].map(item => ({ item, before: { ...item } })),
      stretch,
      stairs: stairs.map(item => ({ item, before: { ...item } })),
      posts: posts.map(item => ({ item, before: { ...item } })),
      d: 0,
    };
  };
  // THE LOAD SET AT d FROM WHERE IT STOOD -- never from the last event. A
  // railing that would shrink past nothing refuses the whole step (false).
  const MIN_RAIL_FT = 0.25;
  const carryTo = (carry, d) => {
    if (!carry) return true;
    const { n, a } = carry;
    const shift = p => ({ x: p.x + n.x * d, z: p.z + n.z * d });
    const plan = [];
    for (const s of carry.stretch) {
      const fixed = s.end === 'end' ? s.before.start : s.before.end;
      const moved = s.end === 'end' ? s.before.end : s.before.start;
      const w = railUnitOf(fixed, moved);
      if (!w) return false;
      const wn = w.x * n.x + w.z * n.z;
      if (Math.abs(wn) < 1e-6) return false;
      // fixed + w*t lies on the slid line: (fixed + w t - a - n d) . n = 0
      const t = (d + (a.x - fixed.x) * n.x + (a.z - fixed.z) * n.z) / wn;
      if (t < MIN_RAIL_FT) return false;
      plan.push({ s, p: { x: fixed.x + w.x * t, z: fixed.z + w.z * t }, grew: t - w.len });
    }
    carry.movers.forEach(({ item, before }) => { item.start = shift(before.start); item.end = shift(before.end); });
    plan.forEach(({ s, p, grew }) => {
      const r = s.item;
      r[s.end] = p;
      // HAND POSTS keep their places on the ground: measured from the start,
      // so a start that moved shifts them by what the run grew there.
      if (s.end === 'start' && Array.isArray(s.before.posts)) r.posts = s.before.posts.map(t => Math.round((t + grew) * 10000) / 10000);
    });
    carry.stairs.forEach(({ item, before }) => { item.start = shift(before.start); });
    carry.joists.forEach(({ item, end, before }) => { item[end] = { ...before[end], ...shift(before[end]) }; });
    carry.posts.forEach(({ item, before }) => { item.point = { ...before.point, ...shift(before.point) }; });
    carry.d = d;
    return true;
  };
  const carryEdits = carry => (carry ? [...carry.movers, ...carry.stretch, ...carry.stairs, ...carry.posts, ...carry.joists]
    .map(({ item, before }) => ({ item, before })) : []);
  // WHAT RIDES ALONG is no catch for the edge it rides on.
  const carryPoints = carry => (carry ? [
    ...carry.movers.flatMap(({ before }) => [before.start, before.end]),
    ...carry.stretch.map(({ end, before }) => before[end]),
    ...carry.stairs.map(({ before }) => before.start),
    ...carry.posts.map(({ before }) => before.point)] : []);
  const carryBack = carry => { if (carry) carryTo(carry, 0); };
  const carrySays = carry => {
    if (!carry) return '';
    const bits = [];
    const rails = carry.movers.length + carry.stretch.length;
    if (rails) bits.push(`${rails} railing${rails === 1 ? '' : 's'}`);
    if (carry.stairs.length) bits.push(`${carry.stairs.length === 1 ? 'the deck stair' : `${carry.stairs.length} deck stairs`}`);
    if (carry.posts.length) bits.push(`${carry.posts.length} post${carry.posts.length === 1 ? '' : 's'}`);
    return bits.length ? ` (${bits.join(', ')} with it)` : '';
  };
  // A DECK'S EDGE PUSHED WITH THE DECK PICKED (model/16 'roomedge'): its load.
  const deckEdgeCarry = (floor, index) => {
    if (!floor || !Array.isArray(floor.points) || !decksOn(floor.levelId).includes(floor)) return null;
    const pts = floor.points, a = pts[index], b = pts[(index + 1) % pts.length];
    if (!a || !b) return null;
    const carry = carryFor({ levelId: floor.levelId, a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, deck: floor });
    return carry && (carry.movers.length || carry.stretch.length || carry.stairs.length || carry.posts.length || carry.joists.length) ? carry : null;
  };

  // THE ONE PICKED RAILING, or null.
  const pickedRail = () => (selection.length === 1 && isRailing(selection[0].item) && list().includes(selection[0].item)
    ? selection[0].item : null);
  // ITS END under the hand: { railing, end } -- beats the post standing there.
  const endGrab = pt => {
    const r = pickedRail();
    if (!r || postMode) return null;
    const p = toS(pt);
    const hit = ['start', 'end'].map(end => ({ end, q: toS(r[end]) }))
      .map(h => ({ ...h, d: Math.hypot(h.q.x - p.x, h.q.y - p.y) }))
      .filter(h => h.d <= END_GRAB_PX).sort((x, y) => x.d - y.d)[0];
    if (!hit) return null;
    const at = r[hit.end];
    const mates = all().filter(o => o !== r && o.start && o.end && Number(o.levelId) === Number(r.levelId))
      .flatMap(o => ['start', 'end'].filter(e => Math.hypot(o[e].x - at.x, o[e].z - at.z) <= JOIN_FT).map(e => ({ item: o, end: e })))
      .filter((m, i, arr) => arr.findIndex(x => x.item === m.item) === i);
    return { railing: r, end: hit.end, from: { x: at.x, z: at.z },
      edits: [r, ...mates.map(m => m.item)].map(item => ({ item, before: { ...item } })), mates };
  };
  // ALT HELD (jb, 8 Dec 2026: "press and hold the ALT key to 'disconnect'
  // the rail from the next rail", to open a gap for stairs): the end lets
  // go of the railings joined there and moves alone; they stay put. Once
  // ALT is seen in a drag it holds to the end of that drag.
  const endDragTo = (md, raw, alt = false) => {
    const r = md.railing;
    if (alt && md.mates.length && !md.alone) {
      md.alone = true;
      md.edits.slice(1).forEach(({ item, before }) => Object.assign(item, before));
      sayOnStrip(`ALT: this RAILING end lets go of the ${md.mates.length === 1 ? 'railing' : `${md.mates.length} railings`} joined there and moves alone.`);
    } else if (!md.hinted && md.mates.length && !md.alone) {
      md.hinted = true;
      sayOnStrip(`The ${md.mates.length === 1 ? 'railing joined here follows' : `${md.mates.length} railings joined here follow`}`
        + ' \u2014 hold ALT while dragging to move this end alone (opens a gap, e.g. for stairs).');
    }
    const fixed = md.end === 'end' ? md.edits[0].before.start : md.edits[0].before.end;
    let p = { x: raw.x, z: raw.z };
    let caught = null;
    try { caught = typeof drawSnap === 'function' ? drawSnap(raw) : null; } catch (e) { caught = null; }
    if (caught && (caught.node || caught.face) && caught.pt) p = { x: caught.pt.x, z: caught.pt.z };
    else if (typeof tsquareLive === 'function' && tsquareLive()) {
      // ALONG ITS OWN RUN, by the foot with the light lit.
      const w = railUnitOf(fixed, md.from);
      if (w) {
        let t = (raw.x - fixed.x) * w.x + (raw.z - fixed.z) * w.z;
        if (typeof footOn !== 'undefined' && footOn && typeof quantiseFeet === 'function') t = quantiseFeet(t);
        p = { x: fixed.x + w.x * t, z: fixed.z + w.z * t };
      }
    }
    if (Math.hypot(p.x - fixed.x, p.z - fixed.z) < MIN_RAIL_FT) return;
    r[md.end] = p;
    if (!md.alone) md.mates.forEach(m => { m.item[m.end] = { x: p.x, z: p.z }; });
    md.moved = Math.hypot(p.x - md.from.x, p.z - md.from.z) > 1e-6;
  };
  const endDragEnd = md => {
    if (!md.moved) { md.edits.forEach(({ item, before }) => Object.assign(item, before)); return; }
    undoStack.push({ kind: 'props', edits: md.edits });
    markDirty();
    const n = md.mates.length;
    sayOnStrip(`RAILING end moved${md.alone ? ' alone' : ''} — now ${feetInches(RL().lengthOf(md.railing) * 12)} long`
      + (!n ? '' : md.alone ? `, ${n === 1 ? 'the railing that was joined there stays put' : `the ${n} railings that were joined there stay put`}`
        : `, ${n === 1 ? 'the railing joined there follows' : `the ${n} railings joined there follow`} (hold ALT while dragging to move it alone)`)
      + '. UNDO puts it back.');
    railRefreshPanels();
  };
  // ITS BODY under the hand: a deck edge to push ('deck') or the run alone.
  const slideGrab = pt => {
    const r = pickedRail();
    if (!r || postMode) return null;
    if (railAt(pt) !== r) return null;
    const on = deckEdgeOf(r);
    if (on) {
      const pts = on.deck.points, a = pts[on.index], b = pts[(on.index + 1) % pts.length];
      const carry = carryFor({ levelId: r.levelId, a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, movers: [r], deck: on.deck });
      return carry ? { deck: on.deck, index: on.index, carry } : null;
    }
    const carry = carryFor({ levelId: r.levelId, a: { ...r.start }, b: { ...r.end }, movers: [r] });
    return carry ? { railing: r, carry } : null;
  };
  // THE RUN ALONE (no deck under it), model/16 'railslide'.
  const slideTo = (md, raw) => {
    const { n } = md.carry;
    let d = (raw.x - md.grab.x) * n.x + (raw.z - md.grab.z) * n.z;
    if (typeof footOn !== 'undefined' && footOn && typeof quantiseFeet === 'function') d = quantiseFeet(d);
    if (carryTo(md.carry, d)) md.moved = Math.abs(d) > 1e-9;
  };
  const slideEnd = md => {
    if (!md.moved) { carryBack(md.carry); return; }
    undoStack.push({ kind: 'props', edits: carryEdits(md.carry) });
    markDirty();
    sayOnStrip(`RAILING slid ${feetInches(Math.abs(md.carry.d) * 12)}${carrySays(md.carry)}. UNDO puts it back.`);
    railRefreshPanels();
  };

  window.ModelRailings = Object.freeze({
    list, all, isRailing, commit, paint: paintRailings, at: railAt, panel: railPanel, deckRow, railOpenEdges, openEdgeGuards,
    guardWarnings, openEdges, postsOf, postPress, postGrab, postDragTo, postDragEnd, cancelPostMode,
    postMode: () => postMode, viewOk,
    endGrab, endDragTo, endDragEnd, slideGrab, slideTo, slideEnd, deckEdgeCarry, carryTo, carryEdits, carryPoints, carryBack, carrySays,
  });
  if (typeof paint === 'function') paint();
})();
