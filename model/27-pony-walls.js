// MODEL.html's page script, part 27: PONY WALL.
//
// jb, 2 Dec 2026, of the wall beside the stair on TIMBER: "i'm trying to
// think of a way i could cut it so that the height if the wall is determined
// based on the stair slope (like the railing with 3' above the nosings ...
// and then at top flat at 3'6 for the OPENING" -- "call it PONY WALL" -- "it
// could be a 2nd button when you scroll over WALL". pony-walls.js holds what
// one is and every number; cut-view.js stands it up on the sections and
// elevations (ponyWallProfiles); this part is the WALL key's pop-up, the
// plan and the OBJ / PROP rows.
//
// A PONY WALL IS A WALL: the WALL tool draws it (same presses, chaining,
// snaps, T-square, typed lengths), and it moves, stretches, copies and
// deletes as every wall does. What it adds is `pony` on the record and a
// 3'-6" `topHeight`. Its own wall type is a 2x4 to start; the TYPE row
// changes it.
//
// THE PLAN (jb: "a more gray line slightly grey and maybe thinner line
// too"): a thin grey outline, no fill pattern -- it is under the plan's cut.
// BLUE where it is past the floor line ("changes color at the point where it
// passes the 'FLOOR LEVEL' so we know which parts of the rail are on higher
// floor and then opposite below"): on its own floor the stretch beside the
// flight going down that stands on the floor below; on that lower floor's
// plan the stretch rising up through the floor above. Drawn once on the
// upper floor, it shows on both ("the HANDRAIL will be on both levels").
//
// Loaded after part 26 and sharing the page's scope: drawing, selection,
// onActiveLevel, walls, toS, ctx, canvas, skin, undoStack, markDirty, paint,
// sayOnStrip, showSelectionProps, renderObjProp, cutEnv, toolListeners,
// activeTool, setTool, modelEpoch, wallTopDefault.

(() => {
  const P = () => window.DraftPonyWalls;
  const ponyFmt = () => window.DraftFormatters;
  const PONY_TYPE = () => P()?.DEFAULTS?.typeId || 'stud_2x4';

  const allPony = () => (drawing?.walls || []).filter(w => w && w.pony && w.start && w.end);
  const isPony = w => !!(w && w.pony);

  // ── EVERY PONY WALL STOOD UP, once per edit ─────────────────────────────
  // cut-view.js's own answer, so the plan, the sections and the elevations
  // read one profile. Keyed on the epoch and on where the pony walls are, so
  // a wall dragged before the edit lands still follows.
  let cache = { key: null, list: [], stack: null };
  const profiles = () => {
    const list = allPony();
    if (!list.length || !window.DraftCutView?.ponyWallProfiles || !P()) return { list: [], stack: null };
    const key = `${typeof modelEpoch !== 'undefined' ? modelEpoch : 0}|${list.map(w => [w.id, w.levelId, w.start.x, w.start.z,
      w.end.x, w.end.z, w.wallType, w.refLine, JSON.stringify(w.pony)].join(',')).join(';')}`;
    if (cache.key === key) return cache;
    let out = [], stack = null;
    try {
      const env = cutEnv();
      stack = window.DraftCutView.sectionLevelStack(env);
      out = window.DraftCutView.ponyWallProfiles(env, stack);
    } catch (e) { out = []; }
    cache = { key, list: out, stack };
    return cache;
  };
  const profileOf = wall => profiles().list.find(pw => pw.wall === wall) || null;

  // A LEVEL'S FLOOR AND THE FLOOR OVER IT, in the section's feet.
  const ponyFloorsOf = (stack, levelId) => {
    if (!stack) return null;
    const level = stack.floors.find(l => Number(l.id) === Number(levelId))
      || (Number(levelId) === 1 && stack.foundation && Number.isFinite(stack.foundation.slabTop)
        ? { id: 1, floorTop: stack.foundation.slabTop } : null);
    if (!level) return null;
    const above = stack.floors.filter(l => l.floorTop > level.floorTop + 0.5)
      .reduce((lo, l) => (!lo || l.floorTop < lo.floorTop ? l : lo), null);
    return { floorFt: level.floorTop, aboveFt: above ? above.floorTop : Infinity };
  };

  // ── THE PLAN ────────────────────────────────────────────────────────────
  const GREY = () => skin['draw-pony'] || '#8c8f93';
  const BLUE = () => skin['draw-pony-under'] || '#2f7fd8';
  const thickFt = w => {
    const WT = window.DraftWallTypes;
    let inches = 3.5;
    try { inches = Number(WT?.wallTypeOf?.(w)?.totalIn) || 3.5; } catch (e) { inches = 3.5; }
    return inches / 12;
  };
  // What this plan shows: each pony wall standing on it (its own level),
  // and each one from another level passing up through its floor.
  // WALLS PLAN ONLY (jb, 13 Dec 2026: "can you remove the stair' wall/rail
  // from the floor layout"): the FLOOR LAYOUT shows joists, beams and the
  // stair opening, not the handrail wall beside the flight.
  const shownHere = () => {
    const f = onActiveLevel();
    if (!drawing || f.viewId !== 'plan') return [];
    const levelId = Number(f.levelId);
    const own = new Set(walls().filter(isPony));
    const { list, stack } = profiles();
    const floors = ponyFloorsOf(stack, levelId);
    const out = [];
    allPony().forEach(wall => {
      const mine = Number(wall.levelId) === levelId;
      if (mine && !own.has(wall)) return;
      const pw = list.find(p => p.wall === wall);
      if (!pw || !floors) {
        if (mine) out.push({ wall, pieces: null, own: true });
        return;
      }
      const pieces = P().planPieces(pw.profile, { ...floors, own: mine });
      if (pieces.length) out.push({ wall, pieces, own: mine });
    });
    return out;
  };
  const paintPonyWalls = c => {
    const target = c || ctx;
    const R = window.DraftRender2D;
    const here = shownHere();
    if (R?.drawPonyWall2D) {
      here.forEach(({ wall, pieces }) => R.drawPonyWall2D(target, toS, wall, { pieces, thicknessFt: thickFt(wall),
        grey: GREY(), blue: BLUE(), paper: skin['surface-page'] || '#ffffff', lineWidth: 1 }));
    }
    if (canvas && canvas.setAttribute) {
      canvas.setAttribute('data-pony-plan', JSON.stringify(here.map(({ wall, pieces, own }) => ({ id: wall.id, own,
        pieces: (pieces || []).map(p => ({ t0: Number(p.t0.toFixed(3)), t1: Number(p.t1.toFixed(3)), blue: p.blue })) }))));
    }
  };

  // ── THE WALL KEY'S POP-UP: WALL, PONY WALL, GUARDRAIL, HANDRAIL ─────────
  // The FLOOR key's pop-up is the pattern (model/14): hovering shows it, it
  // goes when the pointer leaves the key and the pop-up both, on Esc, or on a
  // press anywhere else; on a tablet a press on the key puts it up.
  // The three short walls ride the WALL tool: the walls it draws carry
  // `pony`, its `top` the kind (jb, 2 Dec 2026: "should we have GUARDRAIL and
  // HANDRAIL options for walls (as well as PONY WALLS which could be just a
  // short wall they can place anywhere"). Pop-up choice -> pony.top.
  const KIND_OF_CHOICE = { pony: 'pony', guard: 'guard', handrail: 'auto' };
  const CHOICE_OF_KIND = { pony: 'pony', guard: 'guard', auto: 'handrail' };
  let armedKind = null;
  const KIND_SAYS = {
    pony: 'PONY WALL — a short wall anywhere, level at 3\'-0" over its floor. OBJ / PROP sets its height.',
    guard: 'GUARDRAIL — a half wall level at 3\'-6" over its floor, stair or no stair.',
    auto: 'HANDRAIL — draw it beside the stair: its top follows the nosings at 3\'-0" '
      + '(down to the floor below beside a flight going down), level at 3\'-6" past the stair.',
  };
  const ponyArmed = () => !!armedKind;
  const armed = () => (armedKind && activeTool === 'wall' ? armedKind : null);
  const pop = document.getElementById('wall-pop');
  const wallKey = () => document.querySelector('[data-tool-key="wall"]');
  let popTimer = null;
  const markChoice = () => {
    const key = wallKey();
    const now = armed() ? CHOICE_OF_KIND[armed()] : 'wall';
    if (key) { if (armed()) key.dataset.wallChoice = now; else delete key.dataset.wallChoice; }
    pop?.querySelectorAll('[data-wall-pop-choice]').forEach(btn => {
      btn.classList.toggle('lit', activeTool === 'wall' && btn.dataset.wallPopChoice === now);
    });
  };
  toolListeners.push(next => {
    if (next !== 'wall') armedKind = null;
    markChoice();
  });
  const closePop = () => { clearTimeout(popTimer); if (pop && !pop.hidden) pop.hidden = true; };
  const openPop = () => {
    clearTimeout(popTimer);
    const key = wallKey();
    if (!pop || !key || key.disabled || !drawing) return;
    markChoice();
    pop.hidden = false;
    const r = key.getBoundingClientRect();
    const w = pop.offsetWidth, hh = pop.offsetHeight;
    const right = r.right + 4 + w <= window.innerWidth - 4;
    pop.style.left = `${Math.max(4, right ? r.right + 4 : r.left - w - 4)}px`;
    pop.style.top = `${Math.max(4, Math.min(r.top + r.height / 2 - hh / 2, window.innerHeight - hh - 4))}px`;
  };
  const leavePop = () => { clearTimeout(popTimer); popTimer = setTimeout(closePop, 250); };
  // A CHOICE ARMS THE WALL TOOL -- never toggles it down.
  const pickChoice = choice => {
    closePop();
    if (typeof detailsToolRefused === 'function' && detailsToolRefused('wall')) {
      sayOnStrip('WALL is not in a DETAILS LIBRARY — details are drawn with the DRAW / EDIT keys.');
      return;
    }
    if (activeTool !== 'wall') setTool('wall');
    armedKind = KIND_OF_CHOICE[choice] || null;
    markChoice();
    sayOnStrip(KIND_SAYS[armedKind] || 'WALL — click the corners, ENTER or a right click to end.');
    paint();
  };
  if (pop) {
    pop.querySelectorAll('[data-wall-pop-choice]').forEach(btn => {
      btn.addEventListener('click', () => pickChoice(btn.dataset.wallPopChoice));
    });
    pop.addEventListener('pointerenter', () => clearTimeout(popTimer));
    pop.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') leavePop(); });
    const overKey = e => e.target instanceof Element && e.target.closest('[data-tool-key="wall"]');
    document.addEventListener('pointerover', e => {
      if (e.pointerType === 'touch' || !overKey(e)) return;
      if (e.relatedTarget instanceof Element && overKey({ target: e.relatedTarget })) return;
      openPop();
    });
    document.addEventListener('pointerout', e => {
      if (e.pointerType === 'touch' || !overKey(e)) return;
      if (e.relatedTarget instanceof Element && (overKey({ target: e.relatedTarget }) || pop.contains(e.relatedTarget))) return;
      leavePop();
    });
    // A PRESS ON THE KEY IS PLAIN WALL (or SELECT again), as it always was.
    document.addEventListener('pointerup', e => {
      if (!overKey(e)) return;
      if (e.pointerType === 'touch') setTimeout(openPop, 0); else closePop();
    });
    document.addEventListener('click', e => {
      if (overKey(e)) { armedKind = null; setTimeout(markChoice, 0); }
    }, true);
    window.addEventListener('pointerdown', e => {
      if (pop.hidden || pop.contains(e.target) || overKey(e)) return;
      closePop();
    }, true);
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !pop.hidden) { closePop(); e.stopPropagation(); }
    }, true);
  }

  // ── A WALL DRAWN WHILE PONY WALL IS UP ──────────────────────────────────
  // model/08 commitDrawnPiece hands each new wall here. Its height and type
  // are its own (`own`), so a MAIN WALLS change to the storey leaves it be.
  const makePony = (wall, kind = 'auto') => {
    wall.pony = kind && kind !== 'auto' ? { top: kind } : {};
    wall.topHeight = P() ? P().plainTopFt(wall) : 3.5;
    wall.wallType = PONY_TYPE();
    delete wall.widthIn;
    const own = new Set(Array.isArray(wall.own) ? wall.own : []);
    own.add('topHeight'); own.add('wallType');
    wall.own = [...own];
    return wall;
  };
  const decorate = wall => (armed() && wall ? makePony(wall, armed()) : wall);

  // ── OBJ / PROP ──────────────────────────────────────────────────────────
  const refresh = () => {
    showSelectionProps();
    if (typeof renderObjProp === 'function') renderObjProp();
    paint();
  };
  const ponyEdit = (walls, change, said) => {
    undoStack.push({ kind: 'props', edits: walls.map(item => ({ item, before: { ...item } })) });
    walls.forEach(change);
    markDirty();
    if (said) sayOnStrip(said);
    refresh();
  };
  // A NEW pony object every edit, so UNDO's copy of the old one stays the old one.
  const setPony = (walls, patch, said) => ponyEdit(walls, w => {
    const next = { ...(w.pony || {}), ...patch };
    Object.keys(next).forEach(k => { if (next[k] == null) delete next[k]; });
    w.pony = next;
    w.topHeight = P().plainTopFt(w);
  }, said);
  const ponyRow = (label, ...kids) => {
    const r = document.createElement('div');
    r.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    r.append(name, ...kids);
    return r;
  };
  const ponyChip = (text, data, pressed, onClick, title) => {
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
  const ponyChips = (...kids) => { const d = document.createElement('div'); d.className = 'chip-row'; d.append(...kids); return d; };
  const ponyHelp = (text, data) => {
    const d = document.createElement('div');
    d.className = 'sel-help';
    if (data) d.dataset[data] = '';
    d.textContent = text;
    return d;
  };
  const ponyAgreed = (items, f) => { const v = f(items[0]); return items.every(i => f(i) === v) ? v : null; };
  const ftIn = inches => {
    const F = ponyFmt();
    const s = F?.formatArchitecturalInches ? F.formatArchitecturalInches(Math.abs(inches)) : `${Math.abs(inches)}"`;
    return inches < 0 ? `-${s}` : s;
  };
  // A HEIGHT BOX: feet first like every other box (3-6, 42", -2'), a minus
  // for under the floor. Refused outside its span.
  const heightBox = (label, inches, [lo, hi], commit, data) => {
    const r = document.createElement('div');
    r.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'prop-field';
    input.dataset.ponyField = data;
    input.setAttribute('aria-label', label);
    const shown = () => (inches == null ? '' : ftIn(inches));
    input.value = shown();
    if (inches == null) input.placeholder = '—';
    const apply = () => {
      const raw = input.value.trim();
      if (!raw || raw === shown()) { input.value = shown(); return; }
      const neg = /^-/.test(raw);
      const parsed = ponyFmt()?.parseArchitecturalLength ? ponyFmt().parseArchitecturalLength(raw.replace(/^-\s*/, '')) : { ok: false };
      const v = parsed.ok ? (neg ? -parsed.inches : parsed.inches) : NaN;
      if (!Number.isFinite(v) || v < lo || v > hi) {
        sayOnStrip(parsed.ok ? `${label} runs from ${ftIn(lo)} to ${ftIn(hi)}.` : (parsed.error || `${label}: type a height like 3-6.`));
        input.value = shown();
        return;
      }
      commit(v);
    };
    input.addEventListener('blur', apply);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    r.append(name, input);
    return r;
  };
  // A SLOPE BOX, inches of rise per foot along the wall (from START to END).
  const slopeBox = (walls, s) => {
    const len = walls.length === 1 ? P().lengthOf(walls[0]) : null;
    const now = len ? (s.endIn - s.startIn) / len : null;
    const r = document.createElement('div');
    r.dataset.propRow = 'slope';
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = 'SLOPE, IN PER FT';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'prop-field';
    input.dataset.ponyField = 'slope';
    input.setAttribute('aria-label', 'SLOPE, IN PER FT');
    const shown = () => (now == null ? '' : String(Math.round(now * 1000) / 1000));
    input.value = shown();
    if (now == null) { input.placeholder = '—'; input.disabled = true; input.title = 'Pick one pony wall to set its slope.'; }
    input.addEventListener('blur', () => {
      if (now == null || input.value.trim() === shown()) return;
      const v = Number(input.value);
      if (!Number.isFinite(v) || Math.abs(v) > 24) { sayOnStrip('SLOPE is inches of rise per foot, -24 to 24.'); input.value = shown(); return; }
      const [lo, hi] = P().LIMITS.endIn;
      const end = Math.max(lo, Math.min(hi, s.startIn + v * len));
      setPony(walls, { endIn: Math.round(end * 1000) / 1000 }, `PONY WALL — slope ${v}" per foot from its START.`);
    });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    r.append(name, input);
    return r;
  };
  // What AUTO makes of a wall's two ends, over its own floor: MANUAL starts
  // from there, so nothing jumps until a number is typed.
  const autoEnds = wall => {
    const pw = profileOf(wall);
    if (!pw || !pw.profile.points.length) return { startIn: P().DEFAULTS.guardIn, endIn: P().DEFAULTS.guardIn };
    const floor = pw.level.floorTop;
    const pts = pw.profile.points;
    const round = ft => Math.round((ft - floor) * 12 * 8) / 8;
    return { startIn: round(pts[0].top), endIn: round(pts[pts.length - 1].top) };
  };
  const panelNodes = items => {
    const walls = (items || []).filter(w => w && w.start && w.end);
    if (!walls.length || !P()) return [];
    const out = [];
    const on = ponyAgreed(walls, isPony);
    const specs = walls.map(w => (isPony(w) ? P().spec(w) : null));
    const top = on === true ? ponyAgreed(specs, s => s.top) : null;
    // ONE ROW, WHAT THE WALL IS: a full wall, or one of the short ones.
    const toKind = kind => {
      const change = walls.filter(w => !isPony(w) || P().spec(w).top !== kind);
      if (!change.length) return;
      ponyEdit(change, w => {
        if (!isPony(w)) makePony(w, kind === 'manual' ? 'auto' : kind);
        const extra = kind === 'manual' ? autoEnds(w) : {};
        const next = { ...(w.pony || {}), ...extra };
        if (kind === 'auto') delete next.top; else next.top = kind;
        w.pony = next;
        w.topHeight = P().plainTopFt(w);
      }, KIND_SAYS[kind] || 'MANUAL — set the START and END heights (or the SLOPE) below.');
    };
    const kindChip = (kind, title) => ponyChip(P().NAMES[kind], { ponyTop: kind }, top === kind, () => toKind(kind), title);
    out.push(ponyRow('KIND', ponyChips(
      ponyChip('FULL WALL', { ponyWall: 'off' }, on === false, () => {
        const ponies = walls.filter(isPony);
        if (!ponies.length) return;
        ponyEdit(ponies, w => {
          delete w.pony;
          w.topHeight = typeof wallTopDefault === 'function' ? wallTopDefault(w.levelId, w.view || 'plan') : 8;
          if (Array.isArray(w.own)) {
            w.own = w.own.filter(k => k !== 'topHeight');
            if (!w.own.length) delete w.own;
          }
        }, 'A full wall again, at its storey\'s height.');
      }, 'A full-height wall'),
      kindChip('pony', 'A short wall anywhere, level at the height you set (3\'-0" to start)'),
      kindChip('guard', 'A half wall level at 3\'-6" over its floor, stair or no stair'),
      kindChip('auto', 'Beside a stair 3\'-0" over the nosings, sloping with the flight; 3\'-6" level past it'),
      kindChip('manual', 'Set the start and end heights (the slope) by hand'))));
    if (on !== true) return out;
    const L = P().LIMITS;
    if (top === 'guard') {
      out.push(heightBox('HEIGHT', ponyAgreed(specs, s => s.guardIn), L.guardIn,
        v => setPony(walls, { guardIn: v }, `GUARDRAIL — ${ftIn(v)} over its floor.`), 'guard'));
      out.push(ponyHelp(`LEVEL OVER ITS OWN FLOOR, STAIR OR NO STAIR (${ftIn(P().DEFAULTS.guardIn)} GUARDRAIL DEFAULT).`));
    } else if (top === 'pony') {
      out.push(heightBox('HEIGHT', ponyAgreed(specs, s => s.ponyIn), L.ponyIn,
        v => setPony(walls, { ponyIn: v }, `PONY WALL — ${ftIn(v)} over its floor.`), 'pony'));
      out.push(ponyHelp(`A SHORT WALL, LEVEL OVER ITS OWN FLOOR (${ftIn(P().DEFAULTS.ponyIn)} TO START).`));
    } else if (top === 'auto') {
      out.push(heightBox('ON STAIRS', ponyAgreed(specs, s => s.stairIn), L.stairIn,
        v => setPony(walls, { stairIn: v }, `HANDRAIL — ${ftIn(v)} over the nosings beside the stair.`), 'stair'));
      out.push(ponyHelp(`TOP OVER THE STAIR NOSINGS, SLOPING WITH THE FLIGHT (${ftIn(P().DEFAULTS.stairIn)} HANDRAIL DEFAULT).`));
      out.push(heightBox('LEVEL', ponyAgreed(specs, s => s.guardIn), L.guardIn,
        v => setPony(walls, { guardIn: v }, `HANDRAIL — ${ftIn(v)} over the floor at the opening and away from the stair.`), 'guard'));
      out.push(ponyHelp(`TOP OVER ITS FLOOR AT THE OPENING AND ANYWHERE NOT BESIDE A STAIR (${ftIn(P().DEFAULTS.guardIn)} GUARDRAIL DEFAULT).`));
    } else if (top === 'manual') {
      out.push(heightBox('START', ponyAgreed(specs, s => s.startIn), L.startIn,
        v => setPony(walls, { startIn: v }, `PONY WALL — ${ftIn(v)} at its START.`), 'start'));
      out.push(heightBox('END', ponyAgreed(specs, s => s.endIn), L.endIn,
        v => setPony(walls, { endIn: v }, `PONY WALL — ${ftIn(v)} at its END.`), 'end'));
      if (walls.length === 1) out.push(slopeBox(walls, specs[0]));
      out.push(ponyHelp('HEIGHTS OVER ITS OWN FLOOR, STRAIGHT FROM START TO END. UNDER THE FLOOR IS MINUS (-2\'): THAT STRETCH STANDS ON THE FLOOR BELOW. SLOPE 0 IS A LEVEL GUARD.'));
    }
    // HOW IT STANDS NOW.
    if (walls.length === 1) {
      const pw = profileOf(walls[0]);
      if (pw) {
        const floor = pw.level.floorTop;
        const stair = pw.profile.points.some(p => p.stair);
        const drop = pw.profile.minBase < floor - 0.01;
        out.push(ponyHelp(`${stair ? 'BESIDE A STAIR. ' : 'NO STAIR BESIDE IT. '}TOP ${ftIn(Math.round((pw.profile.points[0].top - floor) * 96) / 8)}`
          + ` AT ITS START, ${ftIn(Math.round((pw.profile.points[pw.profile.points.length - 1].top - floor) * 96) / 8)} AT ITS END (OVER ITS FLOOR).`
          + `${drop ? ' BESIDE THE FLIGHT IT STANDS ON THE FLOOR BELOW (BLUE ON THIS PLAN).' : ''}`, 'ponyNow'));
      }
    }
    return out;
  };

  window.ModelPonyWalls = Object.freeze({
    all: allPony, isPony, paint: paintPonyWalls, profiles, profileOf, panelNodes, decorate, makePony,
    armed, pick: pickChoice, shownHere, ponyArmed,
  });
})();
