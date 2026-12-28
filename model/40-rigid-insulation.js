// ── RIGID INSULATION ON A SECTION (jb, 22 Dec 2026) ─────────────────────
//
// "i need to rigidAdd 2 layers of 1.5" rigid insulation under the basement slab
// and would like to show it on the section ... the ext footing will need 2
// layers of 2" rigid ... 4ft out from the footing sloped slightly so if water
// drains down to it, it will drain away from the footing ... sometimes the ext
// of the foundation wall will need a layer of two of rigid ... the under slab
// rigid is gaped at the exterior by 4ft from the foundation wall (on inside)
// so that heat from the house will warm the footing."
//
// "can we rigidAdd another button that will not be active unless in a section
// (make it faded when its not active and normal lines when we are in a
// section.) and have the button so when it is scrolled over they can choose
// which type of insulation they would like - underslab / footing / foundation
// wall.. and in obj prop area allow the user to choose number of layers and
// thickness of each piece and total thickness as well as for the under slab
// will need the option for 4' gap from foundation wall"
//
// THE RECORDS ARE THE DRAWING'S, NOT THE SECTION'S: `drawing.rigidInsulation`,
// at most one of each kind. Insulation under a slab is under the whole slab,
// so every section through the foundation shows it, and the FOUNDATION plan
// draws the under-slab gap as a dotted line (footing-outline.js
// rigidGapLines). cut-view.js normalises and paints them
// (rigidInsulationRecords); this file is the key, its pop-up and the rigidPanel.
//
// THE RIGID_KEY sits in BUILD after WINDOW WELL, and is down (faded) everywhere but
// a SECTION and the FOUNDATION plan (jb, 28 Dec 2026: "we should allow that on
// the FOUNDATION plan too") -- an elevation has no foundation cut to hang it on. Hovering it
// opens UNDER SLAB / FOOTING / FOUNDATION WALL; a choice adds that kind with
// its usual stack (or holds the one already there) and opens OBJ / PROP.
// A rigidPress on a board in the section holds it, DELETE takes it off, UNDO
// brings any change back.
(() => {
  const RIGID_CV = () => window.DraftCutView || {};
  const RIGID_KINDS = ['underslab', 'footing', 'wall'];
  const RIGID_LABELS = { underslab: 'UNDER SLAB', footing: 'FOOTING', wall: 'FOUNDATION WALL' };
  const RIGID_DEFAULTS = {
    underslab: { layers: 2, layerIn: 1.5, gapFt: 0 },
    footing: { layers: 2, layerIn: 2, reachFt: 4, slopeInPerFt: 0.5 },
    wall: { layers: 1, layerIn: 2 },
  };
  const RIGID_GAP_FT = 4;
  const RIGID_EACH_IN = [0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4];
  let rigidHeld = null;

  const rigidIsSection = () => {
    if (!drawing || typeof activeCut !== 'function') return false;
    const cut = activeCut();
    return !!cut && (drawing.cuts || []).includes(cut);
  };
  const rigidIsFoundation = () => !!drawing && !rigidIsSection()
    && typeof activeViewId === 'function' && activeViewId() === 'foundation';
  const rigidIsHere = () => rigidIsSection() || rigidIsFoundation();
  const rigidList = () => {
    if (!Array.isArray(drawing.rigidInsulation)) drawing.rigidInsulation = [];
    return drawing.rigidInsulation;
  };
  const rigidRaw = kind => (Array.isArray(drawing?.rigidInsulation) ? drawing.rigidInsulation : [])
    .find(r => r && r.kind === kind) || null;
  // What the section draws: the record through cut-view's own normaliser, so
  // the rigidPanel can never show a number the drawing is not using.
  const rigidShown = kind => {
    const r = rigidRaw(kind);
    if (!r) return null;
    const norm = RIGID_CV().rigidInsulationRecords ? RIGID_CV().rigidInsulationRecords([r])[0] : null;
    return norm || { ...RIGID_DEFAULTS[kind], ...r };
  };
  const rigidInches = n => {
    const F = window.DraftFormatters;
    return F && F.formatInchesOnly ? F.formatInchesOnly(n) : `${n}"`;
  };

  // ── THE RIGID_KEY ────────────────────────────────────────────────────────────
  const RIGID_KEY = '[data-rigid-key]';
  const rigidKeyEl = () => document.querySelector(RIGID_KEY);
  const rigidEnsureKey = () => {
    let key = rigidKeyEl();
    if (key) return key;
    const well = document.querySelector('[data-tool-key="windowwell"]');
    if (!well) return null;
    key = document.createElement('button');
    key.type = 'button';
    key.className = 'tool-key';
    key.dataset.rigidKey = '';
    key.setAttribute('aria-pressed', 'false');
    key.setAttribute('aria-haspopup', 'menu');
    const letter = document.createElement('span');
    letter.dataset.toolLetter = '';
    const icon = document.createElement('span');
    icon.dataset.toolIcon = '';
    icon.innerHTML = window.DraftToolIcons ? window.DraftToolIcons.svg('rigid') : '';
    const label = document.createElement('span');
    label.dataset.toolName = '';
    label.textContent = 'RIGID';
    key.append(letter, icon, label);
    well.after(key);
    return key;
  };
  const RIGID_TITLE_ON = 'RIGID INSULATION \u2014 under the slab, off the footing or up the foundation wall. Hover to choose.';
  const RIGID_TITLE_OFF = 'RIGID INSULATION \u2014 open a SECTION or the FOUNDATION plan to add it.';
  const rigidSync = () => {
    const key = rigidEnsureKey();
    const on = rigidIsHere();
    if (!on && rigidHeld) rigidHeld = null;
    // ON THE PLAN, picking anything else lets it go, so DELETE is the pick's.
    if (rigidHeld && selection.length && rigidIsFoundation()) rigidHeld = null;
    if (key) {
      if (key.disabled === on) key.disabled = !on;
      const t = on ? RIGID_TITLE_ON : RIGID_TITLE_OFF;
      if (key.title !== t) key.title = t;
      const lit = String(!!(on && rigidHeld));
      if (key.getAttribute('aria-pressed') !== lit) key.setAttribute('aria-pressed', lit);
    }
    if (!on) closeRigidPop();
  };

  // ── THE POP-UP, as ROOF's (model/34) ───────────────────────────────────
  const rigidPopEl = document.createElement('div');
  rigidPopEl.id = 'rigid-pop';
  rigidPopEl.dataset.rigidPop = '';
  rigidPopEl.setAttribute('role', 'menu');
  rigidPopEl.setAttribute('aria-label', 'under slab, footing or foundation wall');
  rigidPopEl.hidden = true;
  RIGID_KINDS.forEach(kind => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'menuitem');
    btn.dataset.rigidPopChoice = kind;
    const icons = window.DraftToolIcons;
    btn.title = icons ? icons.title(RIGID_LABELS[kind], '', `rigid${kind}`) : RIGID_LABELS[kind];
    btn.innerHTML = icons ? icons.svg(`rigid${kind}`) : '';
    const name = document.createElement('span');
    name.textContent = RIGID_LABELS[kind];
    btn.append(name);
    btn.addEventListener('click', () => { closeRigidPop(); rigidAdd(kind); });
    rigidPopEl.append(btn);
  });
  document.body.append(rigidPopEl);
  let rigidPopTimer = null;
  function closeRigidPop() { clearTimeout(rigidPopTimer); if (!rigidPopEl.hidden) rigidPopEl.hidden = true; }
  const openRigidPop = () => {
    clearTimeout(rigidPopTimer);
    const key = rigidKeyEl();
    if (!key || key.disabled || !drawing) return;
    rigidPopEl.querySelectorAll('[data-rigid-pop-choice]').forEach(btn => {
      btn.classList.toggle('lit', !!rigidRaw(btn.dataset.rigidPopChoice));
    });
    rigidPopEl.hidden = false;
    const r = key.getBoundingClientRect();
    const w = rigidPopEl.offsetWidth, hh = rigidPopEl.offsetHeight;
    const right = r.right + 4 + w <= window.innerWidth - 4;
    rigidPopEl.style.left = `${Math.max(4, right ? r.right + 4 : r.left - w - 4)}px`;
    rigidPopEl.style.top = `${Math.max(4, Math.min(r.top + r.height / 2 - hh / 2, window.innerHeight - hh - 4))}px`;
  };
  const leaveRigidPop = () => { clearTimeout(rigidPopTimer); rigidPopTimer = setTimeout(closeRigidPop, 250); };
  rigidPopEl.addEventListener('pointerenter', () => clearTimeout(rigidPopTimer));
  rigidPopEl.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') leaveRigidPop(); });
  const overRigidKey = t => (t instanceof Element && t.closest(RIGID_KEY)) || null;
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch' || !overRigidKey(e.target)) return;
    if (overRigidKey(e.relatedTarget) && !rigidPopEl.hidden) return;
    openRigidPop();
  });
  document.addEventListener('pointerout', e => {
    if (e.pointerType === 'touch' || !overRigidKey(e.target)) return;
    if (e.relatedTarget instanceof Element && (overRigidKey(e.relatedTarget) || rigidPopEl.contains(e.relatedTarget))) return;
    leaveRigidPop();
  });
  // NOT A TOOL: the key arms nothing, so a rigidPress (or a tablet's tap, there
  // being no hover) opens the choices.
  document.addEventListener('click', e => { if (overRigidKey(e.target)) openRigidPop(); });
  window.addEventListener('pointerdown', e => {
    if (rigidPopEl.hidden || rigidPopEl.contains(e.target) || overRigidKey(e.target)) return;
    closeRigidPop();
  }, true);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !rigidPopEl.hidden) { closeRigidPop(); e.stopPropagation(); }
  }, true);

  // ── HOLDING ────────────────────────────────────────────────────────────
  const rigidShowProps = () => { if (typeof showElevMarkProps === 'function') showElevMarkProps(); };
  const rigidHold = kind => {
    rigidHeld = kind;
    if (typeof elevSelected !== 'undefined') elevSelected = null;
    if (typeof elevTagSelected !== 'undefined') elevTagSelected = null;
    if (typeof elevHeadroomHeld !== 'undefined') elevHeadroomHeld = null;
    if (selection.length) setSelection([]);
    rigidShowProps();
    rigidSync();
    paint();
  };
  const rigidRelease = () => {
    if (!rigidHeld) return false;
    rigidHeld = null;
    rigidShowProps();
    rigidSync();
    return true;
  };
  function rigidAdd(kind) {
    if (!RIGID_KINDS.includes(kind) || !rigidIsHere()) return;
    if (!rigidRaw(kind)) {
      const item = { id: `rigid-${kind}`, kind, ...RIGID_DEFAULTS[kind] };
      rigidList().push(item);
      undoStack.push({ kind: 'add-item', list: rigidList(), item });
      markDirty();
      sayOnStrip(`RIGID INSULATION \u2014 ${RIGID_LABELS[kind]} added. Layers and thickness in OBJ / PROP; DELETE takes it off.`);
    } else {
      sayOnStrip(`RIGID INSULATION \u2014 ${RIGID_LABELS[kind]} is already on; held for OBJ / PROP.`);
    }
    rigidHold(kind);
  }
  // A PRESS ON A BOARD in the section (model/13's resting rigidPress).
  const rigidPress = (cx, cy) => {
    const plates = typeof elevRigidPlates !== 'undefined' ? elevRigidPlates : [];
    for (let i = plates.length - 1; i >= 0; i -= 1) {
      const p = plates[i];
      if (cx >= p.x - 2 && cx <= p.x + p.w + 2 && cy >= p.y - 2 && cy <= p.y + p.h + 2) {
        rigidHold(p.kind);
        sayOnStrip(`RIGID INSULATION \u2014 ${RIGID_LABELS[p.kind]} held. OBJ / PROP sets it; DELETE takes it off.`);
        return true;
      }
    }
    if (rigidRelease()) paint();
    return false;
  };
  // ON THE FOUNDATION PLAN there is no board to press, so a press on the
  // drawing lets it go; the RIGID key holds it again.
  document.addEventListener('pointerdown', e => {
    if (rigidHeld && e.button === 0 && e.target === canvas && rigidIsFoundation()) { rigidRelease(); paint(); }
  }, true);
  const rigidRemove = () => {
    const kind = rigidHeld;
    rigidHeld = null;
    const all = Array.isArray(drawing?.rigidInsulation) ? drawing.rigidInsulation : [];
    const index = all.findIndex(r => r && r.kind === kind);
    if (index >= 0) {
      const [item] = all.splice(index, 1);
      undoStack.push({ kind: 'remove-item', list: all, index, item });
      markDirty();
      sayOnStrip(`RIGID INSULATION \u2014 ${RIGID_LABELS[kind]} taken off. UNDO brings it back.`);
    }
    rigidShowProps();
    rigidSync();
    paint();
  };
  const rigidEdit = (kind, patch) => {
    const r = rigidRaw(kind);
    if (!r) return;
    const before = { ...r };
    const changed = Object.keys(patch).some(k => r[k] !== patch[k]);
    if (!changed) return;
    Object.assign(r, patch);
    undoStack.push({ kind: 'props', edits: [{ item: r, before }] });
    markDirty();
    paint();
    rigidShowProps();
  };

  // ── OBJ / PROP ─────────────────────────────────────────────────────────
  const rigidRow = (label, ...kids) => {
    const box = document.createElement('div');
    box.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    box.append(name, ...kids);
    return box;
  };
  const rigidChip = (text, data, onClick, title) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sel-chip';
    b.textContent = text;
    Object.assign(b.dataset, data);
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };
  const rigidNumberField = (data, value, label, commit) => {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'prop-field';
    input.inputMode = 'decimal';
    Object.assign(input.dataset, data);
    input.setAttribute('aria-label', label);
    input.value = String(value);
    const apply = () => {
      const n = Number(String(input.value).replace(/["'\s]|in|ft/gi, ''));
      if (!Number.isFinite(n)) { input.value = String(value); return; }
      commit(n);
    };
    input.addEventListener('blur', apply);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    return input;
  };
  const rigidPanel = () => {
    const kind = rigidHeld;
    const r = kind && rigidShown(kind);
    const box = document.createElement('div');
    box.dataset.rigidProps = kind || '';
    if (!r) return box;
    const head = document.createElement('div');
    head.className = 'props-title';
    head.dataset.rigidKindName = '';
    head.textContent = RIGID_LABELS[kind];
    box.append(head);
    // LAYERS, − and +.
    const count = document.createElement('span');
    count.className = 'prop-field';
    count.dataset.rigidLayers = '';
    count.textContent = String(r.layers);
    const layerRow = document.createElement('div');
    layerRow.className = 'chip-row';
    layerRow.append(
      rigidChip('\u2212', { rigidLayersDown: '' }, () => rigidEdit(kind, { layers: Math.max(1, r.layers - 1) }), 'One layer fewer'),
      count,
      rigidChip('+', { rigidLayersUp: '' }, () => rigidEdit(kind, { layers: Math.min(6, r.layers + 1) }), 'One layer more'));
    box.append(rigidRow('LAYERS', layerRow));
    // EACH LAYER: the usual boards, or any inch figure typed.
    const each = document.createElement('select');
    each.className = 'prop-field';
    each.dataset.rigidEach = '';
    const sizes = RIGID_EACH_IN.includes(r.layerIn) ? RIGID_EACH_IN : [...RIGID_EACH_IN, r.layerIn].sort((a, b) => a - b);
    sizes.forEach(n => {
      const o = document.createElement('option');
      o.value = String(n);
      o.textContent = rigidInches(n);
      each.append(o);
    });
    each.value = String(r.layerIn);
    each.addEventListener('change', () => rigidEdit(kind, { layerIn: Number(each.value) }));
    const typed = rigidNumberField({ rigidEachTyped: '' }, r.layerIn, 'Each layer, inches', n => {
      rigidEdit(kind, { layerIn: Math.min(6, Math.max(0.25, Math.round(n * 16) / 16)) });
    });
    typed.title = 'Or type the engineer\'s thickness in inches';
    typed.style.width = '4.5em';
    const eachRow = document.createElement('div');
    eachRow.className = 'chip-row';
    eachRow.append(each, typed);
    box.append(rigidRow('EACH LAYER', eachRow));
    const total = document.createElement('div');
    total.className = 'prop-field';
    total.dataset.rigidTotal = '';
    total.textContent = rigidInches(r.layers * r.layerIn);
    box.append(rigidRow('TOTAL', total));
    if (kind === 'underslab') {
      // WHERE IT GOES, one of three (jb, 28 Dec 2026: "can we make a 3rd
      // option ... shown 4ft from the int perimeter wall and just the crushed
      // stone in the middle").
      const where = r.stripFt > 0 ? 'strip' : r.gapFt > 0 ? 'gap' : 'full';
      const setWhere = to => {
        const patch = { gapFt: to === 'gap' ? RIGID_GAP_FT : 0 };
        // Only a drawing that has had a strip carries the figure.
        if (to === 'strip') patch.stripFt = RIGID_GAP_FT;
        else if (r.stripFt > 0) patch.stripFt = 0;
        rigidEdit(kind, patch);
      };
      const whereRow = document.createElement('div');
      whereRow.className = 'chip-row';
      [['full', 'WHOLE SLAB', 'Boards under the whole slab.'],
        ['strip', `OUTER ${RIGID_GAP_FT}'-0" ONLY`, 'Boards only in the 4 ft inside the foundation wall, crushed stone in the middle. The FOUNDATION plan shows where they stop as a dotted line.'],
        ['gap', `ALL BUT OUTER ${RIGID_GAP_FT}'-0"`, 'Stop the boards 4 ft in from the foundation wall, so the house warms the footing. The FOUNDATION plan shows the line dotted.'],
      ].forEach(([id, text, title]) => {
        const chip = rigidChip(text, { rigidWhere: id }, () => setWhere(id), title);
        chip.setAttribute('aria-pressed', String(where === id));
        chip.classList.toggle('lit', where === id);
        whereRow.append(chip);
      });
      box.append(rigidRow('WHERE', whereRow));
    }
    if (kind === 'footing') {
      box.append(rigidRow('OUT FROM FOOTING (FT)', rigidNumberField({ rigidReach: '' }, r.reachFt, 'Out from the footing, feet',
        n => rigidEdit(kind, { reachFt: Math.min(12, Math.max(0.5, n)) }))));
      box.append(rigidRow('SLOPE (IN / FT)', rigidNumberField({ rigidSlope: '' }, r.slopeInPerFt, 'Slope away, rigidInches per foot',
        n => rigidEdit(kind, { slopeInPerFt: Math.min(3, Math.max(0, n)) }))));
    }
    const delRow = document.createElement('div');
    delRow.className = 'chip-row';
    delRow.append(rigidChip('DELETE', { rigidDelete: '' }, rigidRemove, 'Take this insulation off (UNDO brings it back)'));
    box.append(delRow);
    const hint = document.createElement('div');
    hint.className = 'sel-help';
    hint.textContent = kind === 'underslab'
      ? 'EVERY SECTION SHOWS IT. WHERE IT STOPS SHORT OF THE WHOLE SLAB, THE FOUNDATION PLAN SHOWS THE EDGE AS A DOTTED LINE.'
      : kind === 'footing'
        ? 'A WING OFF THE OUTSIDE OF THE FOOTING, SLOPED DOWN AND AWAY SO WATER RUNS OFF IT. THE FOUNDATION PLAN SHOWS ITS EDGE AS A DOTTED LINE.'
        : 'UP THE OUTSIDE FACE OF THE FOUNDATION WALL, FOOTING TO TOP OF CONCRETE. IT SHOWS ON THE SECTIONS.';
    box.append(hint);
    return box;
  };

  window.ModelRigid = Object.freeze({
    held: () => rigidHeld,
    here: rigidIsHere,
    press: rigidPress,
    release: rigidRelease,
    remove: rigidRemove,
    add: rigidAdd,
    panel: rigidPanel,
    sync: rigidSync,
    open: openRigidPop,
    close: closeRigidPop,
  });
  rigidSync();
})();
