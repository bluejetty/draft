// ── RIGID INSULATION ON A SECTION (jb, 22 Dec 2026) ─────────────────────
//
// "i need to add 2 layers of 1.5" rigid insulation under the basement slab
// and would like to show it on the section ... the ext footing will need 2
// layers of 2" rigid ... 4ft out from the footing sloped slightly so if water
// drains down to it, it will drain away from the footing ... sometimes the ext
// of the foundation wall will need a layer of two of rigid ... the under slab
// rigid is gaped at the exterior by 4ft from the foundation wall (on inside)
// so that heat from the house will warm the footing."
//
// "can we add another button that will not be active unless in a section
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
// (rigidInsulationRecords); this file is the key, its pop-up and the panel.
//
// THE KEY sits in BUILD after WINDOW WELL, and is down (faded) everywhere but
// a SECTION -- an elevation has no foundation cut to hang it on. Hovering it
// opens UNDER SLAB / FOOTING / FOUNDATION WALL; a choice adds that kind with
// its usual stack (or holds the one already there) and opens OBJ / PROP.
// A press on a board in the section holds it, DELETE takes it off, UNDO
// brings any change back.
(() => {
  const CV = () => window.DraftCutView || {};
  const KINDS = ['underslab', 'footing', 'wall'];
  const LABELS = { underslab: 'UNDER SLAB', footing: 'FOOTING', wall: 'FOUNDATION WALL' };
  const DEFAULTS = {
    underslab: { layers: 2, layerIn: 1.5, gapFt: 0 },
    footing: { layers: 2, layerIn: 2, reachFt: 4, slopeInPerFt: 0.5 },
    wall: { layers: 1, layerIn: 2 },
  };
  const GAP_FT = 4;
  const EACH_IN = [0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4];
  let held = null;

  const isSection = () => {
    if (!drawing || typeof activeCut !== 'function') return false;
    const cut = activeCut();
    return !!cut && (drawing.cuts || []).includes(cut);
  };
  const list = () => {
    if (!Array.isArray(drawing.rigidInsulation)) drawing.rigidInsulation = [];
    return drawing.rigidInsulation;
  };
  const raw = kind => (Array.isArray(drawing?.rigidInsulation) ? drawing.rigidInsulation : [])
    .find(r => r && r.kind === kind) || null;
  // What the section draws: the record through cut-view's own normaliser, so
  // the panel can never show a number the drawing is not using.
  const shown = kind => {
    const r = raw(kind);
    if (!r) return null;
    const norm = CV().rigidInsulationRecords ? CV().rigidInsulationRecords([r])[0] : null;
    return norm || { ...DEFAULTS[kind], ...r };
  };
  const inches = n => {
    const F = window.DraftFormatters;
    return F && F.formatInchesOnly ? F.formatInchesOnly(n) : `${n}"`;
  };

  // ── THE KEY ────────────────────────────────────────────────────────────
  const KEY = '[data-rigid-key]';
  const keyEl = () => document.querySelector(KEY);
  const ensureKey = () => {
    let key = keyEl();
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
  const TITLE_ON = 'RIGID INSULATION \u2014 under the slab, off the footing or up the foundation wall. Hover to choose.';
  const TITLE_OFF = 'RIGID INSULATION \u2014 open a SECTION to add it.';
  const sync = () => {
    const key = ensureKey();
    const on = isSection();
    if (!on && held) held = null;
    if (key) {
      if (key.disabled === on) key.disabled = !on;
      const t = on ? TITLE_ON : TITLE_OFF;
      if (key.title !== t) key.title = t;
      const lit = String(!!(on && held));
      if (key.getAttribute('aria-pressed') !== lit) key.setAttribute('aria-pressed', lit);
    }
    if (!on) closePop();
  };

  // ── THE POP-UP, as ROOF's (model/34) ───────────────────────────────────
  const pop = document.createElement('div');
  pop.id = 'rigid-pop';
  pop.dataset.rigidPop = '';
  pop.setAttribute('role', 'menu');
  pop.setAttribute('aria-label', 'under slab, footing or foundation wall');
  pop.hidden = true;
  KINDS.forEach(kind => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'menuitem');
    btn.dataset.rigidPopChoice = kind;
    const icons = window.DraftToolIcons;
    btn.title = icons ? icons.title(LABELS[kind], '', `rigid${kind}`) : LABELS[kind];
    btn.innerHTML = icons ? icons.svg(`rigid${kind}`) : '';
    const name = document.createElement('span');
    name.textContent = LABELS[kind];
    btn.append(name);
    btn.addEventListener('click', () => { closePop(); add(kind); });
    pop.append(btn);
  });
  document.body.append(pop);
  let popTimer = null;
  function closePop() { clearTimeout(popTimer); if (!pop.hidden) pop.hidden = true; }
  const openPop = () => {
    clearTimeout(popTimer);
    const key = keyEl();
    if (!key || key.disabled || !drawing) return;
    pop.querySelectorAll('[data-rigid-pop-choice]').forEach(btn => {
      btn.classList.toggle('lit', !!raw(btn.dataset.rigidPopChoice));
    });
    pop.hidden = false;
    const r = key.getBoundingClientRect();
    const w = pop.offsetWidth, hh = pop.offsetHeight;
    const right = r.right + 4 + w <= window.innerWidth - 4;
    pop.style.left = `${Math.max(4, right ? r.right + 4 : r.left - w - 4)}px`;
    pop.style.top = `${Math.max(4, Math.min(r.top + r.height / 2 - hh / 2, window.innerHeight - hh - 4))}px`;
  };
  const leavePop = () => { clearTimeout(popTimer); popTimer = setTimeout(closePop, 250); };
  pop.addEventListener('pointerenter', () => clearTimeout(popTimer));
  pop.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') leavePop(); });
  const overKey = t => (t instanceof Element && t.closest(KEY)) || null;
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch' || !overKey(e.target)) return;
    if (overKey(e.relatedTarget) && !pop.hidden) return;
    openPop();
  });
  document.addEventListener('pointerout', e => {
    if (e.pointerType === 'touch' || !overKey(e.target)) return;
    if (e.relatedTarget instanceof Element && (overKey(e.relatedTarget) || pop.contains(e.relatedTarget))) return;
    leavePop();
  });
  // NOT A TOOL: the key arms nothing, so a press (or a tablet's tap, there
  // being no hover) opens the choices.
  document.addEventListener('click', e => { if (overKey(e.target)) openPop(); });
  window.addEventListener('pointerdown', e => {
    if (pop.hidden || pop.contains(e.target) || overKey(e.target)) return;
    closePop();
  }, true);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !pop.hidden) { closePop(); e.stopPropagation(); }
  }, true);

  // ── HOLDING ────────────────────────────────────────────────────────────
  const showProps = () => { if (typeof showElevMarkProps === 'function') showElevMarkProps(); };
  const hold = kind => {
    held = kind;
    if (typeof elevSelected !== 'undefined') elevSelected = null;
    if (typeof elevTagSelected !== 'undefined') elevTagSelected = null;
    if (typeof elevHeadroomHeld !== 'undefined') elevHeadroomHeld = null;
    if (selection.length) setSelection([]);
    showProps();
    sync();
    paint();
  };
  const release = () => {
    if (!held) return false;
    held = null;
    showProps();
    sync();
    return true;
  };
  function add(kind) {
    if (!KINDS.includes(kind) || !isSection()) return;
    if (!raw(kind)) {
      const item = { id: `rigid-${kind}`, kind, ...DEFAULTS[kind] };
      list().push(item);
      undoStack.push({ kind: 'add-item', list: list(), item });
      markDirty();
      sayOnStrip(`RIGID INSULATION \u2014 ${LABELS[kind]} added. Layers and thickness in OBJ / PROP; DELETE takes it off.`);
    } else {
      sayOnStrip(`RIGID INSULATION \u2014 ${LABELS[kind]} is already on; held for OBJ / PROP.`);
    }
    hold(kind);
  }
  // A PRESS ON A BOARD in the section (model/13's resting press).
  const press = (cx, cy) => {
    const plates = typeof elevRigidPlates !== 'undefined' ? elevRigidPlates : [];
    for (let i = plates.length - 1; i >= 0; i -= 1) {
      const p = plates[i];
      if (cx >= p.x - 2 && cx <= p.x + p.w + 2 && cy >= p.y - 2 && cy <= p.y + p.h + 2) {
        hold(p.kind);
        sayOnStrip(`RIGID INSULATION \u2014 ${LABELS[p.kind]} held. OBJ / PROP sets it; DELETE takes it off.`);
        return true;
      }
    }
    if (release()) paint();
    return false;
  };
  const remove = () => {
    const kind = held;
    held = null;
    const all = Array.isArray(drawing?.rigidInsulation) ? drawing.rigidInsulation : [];
    const index = all.findIndex(r => r && r.kind === kind);
    if (index >= 0) {
      const [item] = all.splice(index, 1);
      undoStack.push({ kind: 'remove-item', list: all, index, item });
      markDirty();
      sayOnStrip(`RIGID INSULATION \u2014 ${LABELS[kind]} taken off. UNDO brings it back.`);
    }
    showProps();
    sync();
    paint();
  };
  const edit = (kind, patch) => {
    const r = raw(kind);
    if (!r) return;
    const before = { ...r };
    const changed = Object.keys(patch).some(k => r[k] !== patch[k]);
    if (!changed) return;
    Object.assign(r, patch);
    undoStack.push({ kind: 'props', edits: [{ item: r, before }] });
    markDirty();
    paint();
    showProps();
  };

  // ── OBJ / PROP ─────────────────────────────────────────────────────────
  const row = (label, ...kids) => {
    const box = document.createElement('div');
    box.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    box.append(name, ...kids);
    return box;
  };
  const chip = (text, data, onClick, title) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sel-chip';
    b.textContent = text;
    Object.assign(b.dataset, data);
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };
  const numberField = (data, value, label, commit) => {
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
  const panel = () => {
    const kind = held;
    const r = kind && shown(kind);
    const box = document.createElement('div');
    box.dataset.rigidProps = kind || '';
    if (!r) return box;
    const head = document.createElement('div');
    head.className = 'props-title';
    head.dataset.rigidKindName = '';
    head.textContent = LABELS[kind];
    box.append(head);
    // LAYERS, − and +.
    const count = document.createElement('span');
    count.className = 'prop-field';
    count.dataset.rigidLayers = '';
    count.textContent = String(r.layers);
    const layerRow = document.createElement('div');
    layerRow.className = 'chip-row';
    layerRow.append(
      chip('\u2212', { rigidLayersDown: '' }, () => edit(kind, { layers: Math.max(1, r.layers - 1) }), 'One layer fewer'),
      count,
      chip('+', { rigidLayersUp: '' }, () => edit(kind, { layers: Math.min(6, r.layers + 1) }), 'One layer more'));
    box.append(row('LAYERS', layerRow));
    // EACH LAYER: the usual boards, or any inch figure typed.
    const each = document.createElement('select');
    each.className = 'prop-field';
    each.dataset.rigidEach = '';
    const sizes = EACH_IN.includes(r.layerIn) ? EACH_IN : [...EACH_IN, r.layerIn].sort((a, b) => a - b);
    sizes.forEach(n => {
      const o = document.createElement('option');
      o.value = String(n);
      o.textContent = inches(n);
      each.append(o);
    });
    each.value = String(r.layerIn);
    each.addEventListener('change', () => edit(kind, { layerIn: Number(each.value) }));
    const typed = numberField({ rigidEachTyped: '' }, r.layerIn, 'Each layer, inches', n => {
      edit(kind, { layerIn: Math.min(6, Math.max(0.25, Math.round(n * 16) / 16)) });
    });
    typed.title = 'Or type the engineer\'s thickness in inches';
    typed.style.width = '4.5em';
    const eachRow = document.createElement('div');
    eachRow.className = 'chip-row';
    eachRow.append(each, typed);
    box.append(row('EACH LAYER', eachRow));
    const total = document.createElement('div');
    total.className = 'prop-field';
    total.dataset.rigidTotal = '';
    total.textContent = inches(r.layers * r.layerIn);
    box.append(row('TOTAL', total));
    if (kind === 'underslab') {
      const on = r.gapFt > 0;
      box.append(row(`${GAP_FT}'-0" GAP AT THE WALLS`, chip(on ? 'ON' : 'OFF', { rigidGap: on ? 'on' : 'off' },
        () => edit(kind, { gapFt: on ? 0 : GAP_FT }),
        'Stop the boards 4 ft in from the foundation wall, so the house warms the footing. The FOUNDATION plan shows the line dotted.')));
      if (on) box.lastChild.querySelector('button').classList.add('lit');
    }
    if (kind === 'footing') {
      box.append(row('OUT FROM FOOTING (FT)', numberField({ rigidReach: '' }, r.reachFt, 'Out from the footing, feet',
        n => edit(kind, { reachFt: Math.min(12, Math.max(0.5, n)) }))));
      box.append(row('SLOPE (IN / FT)', numberField({ rigidSlope: '' }, r.slopeInPerFt, 'Slope away, inches per foot',
        n => edit(kind, { slopeInPerFt: Math.min(3, Math.max(0, n)) }))));
    }
    const delRow = document.createElement('div');
    delRow.className = 'chip-row';
    delRow.append(chip('DELETE', { rigidDelete: '' }, remove, 'Take this insulation off (UNDO brings it back)'));
    box.append(delRow);
    const hint = document.createElement('div');
    hint.className = 'sel-help';
    hint.textContent = kind === 'underslab'
      ? 'UNDER THE WHOLE SLAB, SO EVERY SECTION SHOWS IT. WITH THE GAP ON, THE FOUNDATION PLAN SHOWS WHERE IT STOPS AS A DOTTED LINE.'
      : kind === 'footing'
        ? 'A WING OFF THE OUTSIDE OF THE FOOTING, SLOPED DOWN AND AWAY SO WATER RUNS OFF IT.'
        : 'UP THE OUTSIDE FACE OF THE FOUNDATION WALL, FOOTING TO TOP OF CONCRETE.';
    box.append(hint);
    return box;
  };

  window.ModelRigid = Object.freeze({
    held: () => held,
    press,
    release,
    remove,
    add,
    panel,
    sync,
    open: openPop,
    close: closePop,
  });
  sync();
})();
