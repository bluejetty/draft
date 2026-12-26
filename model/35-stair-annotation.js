// ── STAIR ANNOTATION (jb, 14 Dec 2026) ──────────────────────────────────
//
// "in the STAIR button for SUBBUTTONS can you add a STAIR ANNOTATION - that
// will be in this format, but will only need whichever flights are used
// ... can you automatically put all the numbers in as per the actual stairs
// in the plan ... make it so the user can place it like an annotation ...
// i will need to place the STAIR INFO annotation on to the SECTION plans
// primarily". The format is the stair note off jb's own drawing set:
//
//   2ND FL STAIRS                       (underlined)
//   16 TOTAL RISERS
//   5 UPPER FLIGHT RISERS 7 5/8"
//   11 LOWER FLIGHT RISERS 7 5/8"
//
//   BASEMENT STAIRS
//   14 TOTAL RISERS AT 7 5/8"
//
//   11" TREADS RUN AT 10 1/2" W 1/2" NOSING
//   3'-0" HEIGHT HANDRAIL ON ONE SIDE
//
//   3'-6" HEIGHT GUARDRAIL OR PONY WALL AROUND OPENING OF STAIRS. IF RAIL
//   WITH SPINDLES IS USED MAX 4" SPACING BETWEEN SPINDLES
//
// THE NOTE IS AN ORDINARY NOTE -- a plan note (drawing.notes) or a note on
// an elevation or section (drawing.elevationMarks) -- carrying `stairInfo`
// { deck, handrail, guard }. Its words are worked out from the stairs again
// on every paint (refresh), so it follows the stairs; LAYOUT and the prints
// read the words it was last given, which are saved with it. EDIT TEXT
// takes `stairInfo` off: from then on it is the drafter's own note.
//
// One stair block per stair, top floor first. A straight flight is one line
// (TOTAL RISERS AT); a stair with landings lists every flight it has, top
// down, each with its own riser (set landings can make them differ). DECK
// STAIRS are left out unless the note's DECK STAIRS chip is on.
(() => {
  const SG = () => window.DraftStairGeometry;
  const SS = () => window.DraftStairSection;
  const SI_FMT = () => window.DraftFormatters;
  const siInch = v => SI_FMT().formatInchesOnly(v);
  const siFtIn = v => SI_FMT().formatArchitecturalInches(v);
  // The heights the note states. Rails are drawn at these (model/25: stair
  // handrail 3'-0" over the nosings, guards 3'-6").
  const HANDRAIL_IN = 36;
  const GUARD_IN = 42;
  const SPINDLE_GAP_IN = 4;
  const DEFAULT_OPTS = Object.freeze({ deck: false, handrail: true, guard: true });
  const optsOf = note => ({ ...DEFAULT_OPTS, ...((note && typeof note.stairInfo === 'object' && note.stairInfo) || {}) });

  const FLIGHT_NAMES = n => (n === 2 ? ['UPPER', 'LOWER']
    : n === 3 ? ['UPPER', 'MIDDLE', 'LOWER']
      : Array.from({ length: n }, (_, i) => (i === 0 ? 'UPPER' : i === n - 1 ? 'LOWER' : `${['', '2ND', '3RD', '4TH', '5TH'][i] || `${i + 1}TH`}`)));

  // WHICH FLOOR A STAIR SERVES (jb, 21 Dec 2026): "name the main fl to
  // basement stairs BASEMENT STAIRS and the main floor to 2nd floor 2ND FL
  // STAIRS.. if there is a 3rd floor or 4th floor etc it would continue like
  // that 3RD FL STAIRS for 2nd to 3rd floor". A stair is drawn on the floor
  // it climbs to and descends to the one below (stair-geometry stairDescent),
  // so the lowest floor's stair is the BASEMENT's, the next floor up's is
  // 2ND FL, then 3RD FL ... counted up the floors, whatever the levels are
  // named. A split house's half-levels do not stack one on the next, and a
  // room over a garage is not a storey of the house: those keep the name of
  // their own level. Returns the word before STAIRS, e.g. '2ND FL'.
  const ORDINAL = n => {
    const t = n % 100;
    const suffix = t >= 11 && t <= 13 ? 'TH' : ({ 1: 'ST', 2: 'ND', 3: 'RD' }[n % 10] || 'TH');
    return `${n}${suffix}`;
  };
  const stairFloorName = (stair, levels = (typeof stairLevels === 'function' ? stairLevels() : null)) => {
    if (!stair || !levels) return 'MAIN FL';
    const level = (drawing?.levels || []).find(l => Number(l.id) === Number(stair.levelId));
    const own = String(level?.name || 'MAIN FL').toUpperCase();
    let descent = null;
    try { descent = SG().stairDescent(stair.levelId, levels); } catch (_) { descent = null; }
    if (descent && /basement slab/i.test(String(descent.landing || ''))) return 'BASEMENT';
    const LA = window.DraftLevelAssembly;
    if (LA?.isSplitType && LA.isSplitType(drawing?.buildType)) return own;
    const idx = (levels.floors || []).findIndex(l => Number(l.id) === Number(stair.levelId));
    // A stair whose fall is not one storey of the house (a garage slab, a
    // level off the floor stack) keeps its own level's name.
    if (idx < 1 || (descent && !/subfloor/i.test(String(descent.landing || '')))) return own;
    return `${ORDINAL(idx + 1)} FL`;
  };

  // One stair, as the note says it: its title and its lines.
  const stairBlock = stair => {
    const levels = typeof stairLevels === 'function' ? stairLevels() : null;
    if (!levels) return null;
    let layout = null, split = null, flights = null;
    try {
      layout = SG().stairCurrentLayout(stair, levels);
      split = SG().stairShapeSplit(stair, layout);
      if (split) {
        const unfold = SS()?.stairUnfold ? SS().stairUnfold(layout, split) : null;
        flights = unfold && unfold.flights && unfold.flights.length > 1
          ? unfold.flights.map(f => ({ risers: f.risers, riserIn: Number.isFinite(f.riserIn) ? f.riserIn : layout.riserIn }))
          : null;
      }
    } catch (_) { return null; }
    if (!layout || !(layout.risers > 0)) return null;
    const title = stairFloorName(stair, levels);
    const total = flights ? flights.reduce((a, f) => a + f.risers, 0) : layout.risers;
    const lines = [];
    if (!flights) {
      lines.push(`${total} TOTAL RISERS AT ${siInch(layout.riserIn)}`);
    } else {
      lines.push(`${total} TOTAL RISERS`);
      const names = FLIGHT_NAMES(flights.length);
      flights.forEach((f, i) => lines.push(`${f.risers} ${names[i]} FLIGHT RISERS ${siInch(f.riserIn)}`));
    }
    return { title, lines, rail: stair.rail || 'left', use: SG().stairUseOf(stair), order: (levels.floors || []).findIndex(l => Number(l.id) === Number(stair.levelId)) };
  };

  // A deck stair: its own risers off its deck (model/26 layoutOf).
  const deckBlock = stair => {
    const DS = window.ModelDeckStairs;
    const lay = DS && typeof DS.layoutOf === 'function' ? DS.layoutOf(stair) : null;
    if (!lay || !(lay.risers > 0)) return null;
    return { title: 'DECK', lines: [`${lay.risers} TOTAL RISERS AT ${siInch(lay.riserIn)}`] };
  };

  // THE WORDS, and the underline under each title (the note's `fmt`, as
  // Ctrl+U would leave it). Returns { body, fmt }.
  const stairInfoText = (opts = DEFAULT_OPTS) => {
    const o = { ...DEFAULT_OPTS, ...opts };
    const stairs = (drawing?.stairs || []).filter(s => s && s.start && s.end);
    const blocks = stairs.map(stairBlock).filter(Boolean)
      // TOP FLOOR FIRST, as jb's set has them.
      .sort((a, b) => b.order - a.order);
    const deck = o.deck ? ((window.ModelDeckStairs?.all?.() || []).map(deckBlock).filter(Boolean)) : [];
    const all = [...blocks, ...deck];
    // Two stairs off one floor are numbered.
    const seen = {};
    all.forEach(b => { seen[b.title] = (seen[b.title] || 0) + 1; });
    const count = {};
    const paras = [];
    const fmt = [];
    let at = 0;
    const push = text => { paras.push(text); at += text.length + 1; };
    all.forEach((b, i) => {
      count[b.title] = (count[b.title] || 0) + 1;
      const heading = `${b.title} STAIRS${seen[b.title] > 1 ? ` ${count[b.title]}` : ''}`;
      if (i) push('');
      fmt.push([at, at + heading.length, 'u']);
      push(heading);
      b.lines.forEach(push);
    });
    if (!all.length) push('NO STAIRS DRAWN YET');
    // PRIVATE AND PUBLIC TREADS DIFFER (jb, 26 Dec 2026): a line for each
    // kind drawn, named when both are.
    const uses = ['private', 'public'].filter(use => blocks.some(b => b.use === use));
    if (!uses.length) uses.push('private');
    push('');
    uses.forEach(use => {
      const tread = SG().stairTreadDepthIn(use), run = SG().stairStandards(use).treadRunIn;
      const nosing = tread - run;
      push(`${uses.length > 1 ? `${use.toUpperCase()}: ` : ''}${siInch(tread)} TREADS RUN AT ${siInch(run)}${nosing > 1e-6 ? ` W ${siInch(nosing)} NOSING` : ''}`);
    });
    if (o.handrail) {
      const both = blocks.length && blocks.every(b => b.rail === 'both');
      push(`${siFtIn(HANDRAIL_IN)} HEIGHT HANDRAIL ON ${both ? 'BOTH SIDES' : 'ONE SIDE'}`);
    }
    if (o.guard) {
      push('');
      const guardIn = uses.includes('public') ? Math.max(GUARD_IN, SG().stairStandards('public').guardIn) : GUARD_IN;
      push(`${siFtIn(guardIn)} HEIGHT GUARDRAIL OR PONY WALL AROUND OPENING OF STAIRS.`);
      push(`IF RAIL WITH SPINDLES IS USED MAX ${siInch(SPINDLE_GAP_IN)} SPACING BETWEEN SPINDLES`);
    }
    return { body: paras.join('\n'), fmt };
  };

  const sameFmt = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);
  // THE WORDS AGAIN, on every stair note that still follows the stairs. No
  // undo step and no dirty mark: the words are the stairs', not an edit, and
  // they go out with the next save.
  const refreshOne = note => {
    if (!note || !note.stairInfo) return false;
    const { body, fmt } = stairInfoText(optsOf(note));
    if (note.body === body && sameFmt(note.fmt, fmt)) return false;
    note.body = body;
    if (fmt.length) note.fmt = fmt; else delete note.fmt;
    // An elevation note's one-line `text` is what an old reader shows.
    if ('kind' in note) note.text = (body.split('\n')[0] || 'STAIRS').toUpperCase();
    return true;
  };
  const refreshAll = () => {
    if (!drawing) return;
    (drawing.notes || []).forEach(refreshOne);
    (drawing.elevationMarks || []).forEach(m => { if (m.kind === 'note') refreshOne(m); });
  };

  // ── ARMED ON THE ANNOTATION TOOL ──────────────────────────────────────
  // STAIR ANNOTATION is the ANNOTATION tool with the words already written:
  // the same tap / POINTER / drag places it, on a plan or on a view, and no
  // text box opens. One note, then the tool is a plain ANNOTATION again.
  let infoArmed = false;
  const arm = () => {
    infoArmed = true;
    if (activeTool !== 'annotation') setTool('annotation');
    infoArmed = true;
    sayOnStrip('STAIR ANNOTATION — tap where the stair notes go (or press on the thing and drag for a pointer). Works on plans and on sections.');
    paint();
  };
  const isArmed = () => infoArmed && activeTool === 'annotation';
  // What the placing code asks: the words and the record's extra keys, once.
  const take = () => {
    if (!isArmed()) return null;
    infoArmed = false;
    const opts = { ...DEFAULT_OPTS };
    const { body, fmt } = stairInfoText(opts);
    return { body, fmt, stairInfo: opts };
  };
  toolListeners.push(next => { if (next !== 'annotation') infoArmed = false; });

  // ── THE STAIR KEY'S POP-UP: STAIR and STAIR ANNOTATION ────────────────
  // The DECK STAIR key's pop-up again (model/26). A plain press on the key is
  // STAIR as it always was; on a tablet a press opens the pop-up too.
  const POP_KEY = '[data-tool-key="stair"]';
  const CHOICES = [
    { id: 'stair', label: 'STAIR', title: 'place a stair',
      icon: '<path d="M2 6h6v4h4v4h4v4h5"></path>' },
    { id: 'info', label: 'STAIR ANNOTATION', title: 'a note with every stair\'s risers, treads and rails, filled in from the stairs',
      icon: '<path d="M2 18h4v-4h4v-4h4"></path><path d="M14 4h8M14 8h8M16 12h6" stroke-width="1.4"></path>' },
  ];
  const stairPop = document.createElement('div');
  stairPop.id = 'stair-pop';
  stairPop.dataset.stairPop = '';
  stairPop.setAttribute('role', 'menu');
  stairPop.setAttribute('aria-label', 'Stair or stair annotation');
  stairPop.hidden = true;
  CHOICES.forEach(m => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'menuitem');
    btn.dataset.stairPopChoice = m.id;
    btn.title = `${m.label} — ${m.title}`;
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" '
      + `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${m.icon}</svg>`;
    const name = document.createElement('span');
    name.textContent = m.label;
    btn.append(name);
    stairPop.append(btn);
  });
  document.body.append(stairPop);
  let timer = null;
  const markStairPop = () => stairPop.querySelectorAll('[data-stair-pop-choice]').forEach(btn => {
    const id = btn.dataset.stairPopChoice;
    btn.classList.toggle('lit', id === 'info' ? isArmed() : activeTool === 'stair');
  });
  const closeStairPop = () => { clearTimeout(timer); if (!stairPop.hidden) stairPop.hidden = true; };
  const openStairPop = key => {
    clearTimeout(timer);
    if (!key || key.disabled || !drawing) return;
    markStairPop();
    stairPop.hidden = false;
    const r = key.getBoundingClientRect();
    const w = stairPop.offsetWidth, hh = stairPop.offsetHeight;
    const right = r.right + 4 + w <= window.innerWidth - 4;
    stairPop.style.left = `${Math.max(4, right ? r.right + 4 : r.left - w - 4)}px`;
    stairPop.style.top = `${Math.max(4, Math.min(r.top + r.height / 2 - hh / 2, window.innerHeight - hh - 4))}px`;
  };
  const leaveStairPop = () => { clearTimeout(timer); timer = setTimeout(closeStairPop, 250); };
  const pickStairPop = id => {
    closeStairPop();
    if (id === 'info') { arm(); return; }
    if (activeTool !== 'stair') setTool('stair');
    paint();
  };
  stairPop.querySelectorAll('[data-stair-pop-choice]').forEach(btn => {
    btn.addEventListener('click', () => pickStairPop(btn.dataset.stairPopChoice));
  });
  stairPop.addEventListener('pointerenter', () => clearTimeout(timer));
  stairPop.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') leaveStairPop(); });
  const overKey = t => (t instanceof Element && t.closest(POP_KEY)) || null;
  document.addEventListener('pointerover', e => {
    const key = overKey(e.target);
    if (e.pointerType === 'touch' || !key) return;
    if (overKey(e.relatedTarget) === key && !stairPop.hidden) return;
    openStairPop(key);
  });
  document.addEventListener('pointerout', e => {
    if (e.pointerType === 'touch' || !overKey(e.target)) return;
    if (e.relatedTarget instanceof Element && (overKey(e.relatedTarget) === overKey(e.target) || stairPop.contains(e.relatedTarget))) return;
    leaveStairPop();
  });
  document.addEventListener('pointerup', e => {
    const key = overKey(e.target);
    if (!key) return;
    if (e.pointerType === 'touch') setTimeout(() => openStairPop(key), 0); else closeStairPop();
  });
  window.addEventListener('pointerdown', e => {
    if (stairPop.hidden || stairPop.contains(e.target) || overKey(e.target)) return;
    closeStairPop();
  }, true);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !stairPop.hidden) { closeStairPop(); e.stopPropagation(); } }, true);

  // ── ITS OWN ROWS IN OBJ / PROP, above the note's look ─────────────────
  // `write(patch)` lands a patch on the picked note(s) (plan or view).
  const panelRows = (notes, write) => {
    const list = (notes || []).filter(n => n && n.stairInfo);
    if (!list.length) return null;
    const box = document.createElement('div');
    box.dataset.stairInfoProps = '';
    const title = document.createElement('div');
    title.className = 'props-title';
    title.textContent = 'STAIR ANNOTATION';
    const say = document.createElement('div');
    say.style.cssText = 'font-size:11px;opacity:.75;margin:2px 0 4px;';
    say.textContent = 'Filled in from the stairs and kept up to date. EDIT TEXT makes it your own note (it stops following).';
    const row = document.createElement('div');
    row.className = 'chip-row';
    const o = optsOf(list[0]);
    [['deck', 'DECK STAIRS', 'Add the deck stairs too.'],
      ['handrail', 'HANDRAIL LINE', 'The handrail height line.'],
      ['guard', 'GUARDRAIL LINES', 'The guardrail / pony wall lines.']].forEach(([key, label, tip]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sel-chip';
      b.dataset.stairInfoOpt = key;
      b.textContent = label;
      b.title = tip;
      b.setAttribute('aria-pressed', String(o[key] === true));
      b.addEventListener('click', () => {
        const next = { ...o, [key]: !o[key] };
        const { body, fmt } = stairInfoText(next);
        write({ stairInfo: next, body, fmt: fmt.length ? fmt : null });
      });
      row.append(b);
    });
    box.append(title, say, row);
    return box;
  };

  window.ModelStairInfo = Object.freeze({ text: stairInfoText, floorName: stairFloorName, refresh: refreshAll, refreshOne, arm, isArmed, take, panelRows, optsOf });
})();
