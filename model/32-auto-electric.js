// MODEL.html's page script, part 32: THE AUTO ELECTRIC BUTTON.
//
// jb, 6 Dec 2026: "there should be a button or somthing to produce the
// 'electric plan' and maybe have a 2nd hand drawn like the dims so the user
// can delete autoelectric stuff he doesn't like and then hand draw' the other
// ones in" -- and "yes go for auto electric". Step 2 of the four.
//
// On a floor's ELECTRIC card, beside the dims chips:
//
//   AUTO ELECTRIC  with none laid yet, lays the whole house (every floor with
//                  an ELECTRIC card); after that, shows or hides the auto items.
//   HAND ELECTRIC  shows or hides the drafter's own.
//   REGENERATE     takes this floor's auto items off and lays them fresh --
//                  the hand ones stay. UNDO puts the old ones back.
//
// Before laying, the rooms nobody tagged are listed -- what each was taken
// for (BATH from its toilet, KITCHEN from its range ...) or that nothing told
// -- with LAY ANYWAY or TAG ROOMS FIRST (jb: "can't do it until the rooms are
// labeled probably hey or look like what they should").
//
// auto-electric.js holds the rules; this part stores what it lays.

(() => {
  const AE = () => window.DraftAutoElectric;
  const HIDDEN_KEY = 'model.electricHidden';
  let electricHidden = { auto: false, hand: false };
  try { electricHidden = { ...electricHidden, ...JSON.parse(localStorage.getItem(HIDDEN_KEY) || '{}') }; } catch (e) {}
  const saveHidden = () => { try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(electricHidden)); } catch (e) {} };

  const aeAll = () => (drawing && Array.isArray(drawing.electricDevices) ? drawing.electricDevices : []);
  const autoOn = levelId => aeAll().some(d => d && d.auto === true
    && (levelId == null || Number(d.levelId) === Number(levelId)));
  const onElectric = () => !!drawing && !(typeof boneyardActive !== 'undefined' && boneyardActive)
    && (activeViewId() || 'plan') === 'e-power';

  // LAY: take the auto items off the given floors, lay them fresh, one UNDO.
  const lay = levelIds => {
    if (!drawing || !AE()) return null;
    const before = aeAll().slice();
    const ids = new Set(levelIds.map(Number));
    drawing.electricDevices = before.filter(d => !(d && d.auto === true && ids.has(Number(d.levelId))));
    const added = [];
    const floors = [];
    levelIds.forEach(levelId => {
      const r = AE().layLevel(drawing, levelId);
      if (r.devices.length) floors.push(levelId);
      r.devices.forEach(d => { drawing.electricDevices.push(d); added.push(d); });
    });
    undoStack.push({ kind: 'node', undo: () => { drawing.electricDevices = before; } });
    electricHidden = { ...electricHidden, auto: false };
    saveHidden();
    markDirty();
    return { added, floors };
  };

  // WHAT THE RULES MAKE OF EACH ROOM, before anything is laid.
  const survey = levelIds => levelIds.flatMap(levelId => {
    const r = AE().layLevel(drawing, levelId);
    return r.rooms.map(room => ({ ...room, levelId }));
  });

  // ── THE CARD: the untagged rooms, then LAY ANYWAY or TAG ROOMS FIRST ──────
  let card = null, pending = null;
  const ensureCard = () => {
    if (card) return card;
    card = document.createElement('div');
    card.id = 'electric-ask';
    card.dataset.electricAsk = '';
    card.hidden = true;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Rooms not tagged');
    card.innerHTML = '<div class="promote-card"><p><b>SOME ROOMS ARE NOT TAGGED</b><br>'
      + 'AUTO ELECTRIC went by what is drawn in them:</p><ul data-electric-rooms></ul>'
      + '<div class="promote-row"><button type="button" data-electric-lay>LAY ANYWAY</button>'
      + '<button type="button" data-electric-tag>TAG ROOMS FIRST</button></div></div>';
    card.querySelector('[data-electric-lay]').addEventListener('click', () => settle(true));
    card.querySelector('[data-electric-tag]').addEventListener('click', () => settle(false));
    card.addEventListener('keydown', e => { if (e.key === 'Escape') settle(false); });
    document.body.append(card);
    return card;
  };
  const settle = go => {
    const levels = pending;
    pending = null;
    if (card) card.hidden = true;
    if (!levels) return;
    if (go) finish(levels);
    else sayOnStrip('Tag the rooms (ROOM TAG), then press AUTO ELECTRIC again.');
  };
  const floorName = levelId => {
    const level = (drawing.levels || []).find(l => Number(l.id) === Number(levelId));
    return typeof levelLabel === 'function' ? levelLabel(levelId, level?.name) : (level?.name || '');
  };
  const finish = levels => {
    const r = lay(levels);
    if (!r) return;
    sayOnStrip(r.added.length
      ? `AUTO ELECTRIC laid ${r.added.length} item${r.added.length === 1 ? '' : 's'} on ${r.floors.length} floor${r.floors.length === 1 ? '' : 's'}. Move or delete what you don't want; REGENERATE redoes a floor's auto items, UNDO takes them off.`
      : 'AUTO ELECTRIC found no rooms: it needs walls that close round the rooms.');
    paint();
  };
  // Ask first when a room was guessed or nothing told; else lay straight off.
  const start = levels => {
    if (!drawing || !AE()) return;
    const rooms = survey(levels).filter(room => room.how !== 'tag');
    if (!rooms.length) { finish(levels); return; }
    const c = ensureCard();
    const list = c.querySelector('[data-electric-rooms]');
    list.replaceChildren(...rooms.map(room => {
      const li = document.createElement('li');
      const what = room.how === 'unknown'
        ? 'NOT SURE: a light, a switch and outlets'
        : `taken for ${AE().ROOM_LABEL[room.type] || room.type.toUpperCase()}`;
      li.textContent = `${floorName(room.levelId)}: ${room.area} SQ FT room, ${what}`;
      return li;
    }));
    pending = levels;
    c.hidden = false;
    setTimeout(() => c.querySelector('[data-electric-lay]')?.focus(), 0);
  };
  const pressAuto = () => {
    if (!drawing || !AE()) return;
    if (!autoOn(null)) { start(AE().electricLevels(drawing)); return; }
    electricHidden = { ...electricHidden, auto: !electricHidden.auto };
    saveHidden();
    paint();
  };
  const pressHand = () => {
    electricHidden = { ...electricHidden, hand: !electricHidden.hand };
    saveHidden();
    paint();
  };
  const pressRegen = () => {
    if (!drawing) return;
    start([Number(activeLevelId())]);
  };

  // ── THE CHIPS, in the dims chips' box (model/03 seatDimsShow) ────────────
  const aeChip = (text, key, onClick, title) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sel-chip';
    b.textContent = text;
    b.dataset.electricChip = key;
    b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };
  const aeChipsFor = box => {
    if (!box || box.querySelector('[data-electric-chip]')) return;
    box.append(
      aeChip('AUTO ELECTRIC', 'auto', pressAuto, 'AUTO ELECTRIC -- lay the electric plan for the whole house from its rooms; after that, show or hide the auto items'),
      aeChip('HAND ELECTRIC', 'hand', pressHand, 'HAND ELECTRIC -- show or hide the items you placed yourself'),
      aeChip('REGENERATE', 'regen', pressRegen, 'REGENERATE AUTO ELECTRIC -- take this floor’s auto items off and lay them again (yours stay; UNDO puts them back)'));
  };
  const aeRefreshChips = box => {
    if (!box) return false;
    aeChipsFor(box);
    const here = onElectric();
    const level = Number(activeLevelId());
    const hasHand = aeAll().some(d => d && d.auto !== true && Number(d.levelId) === level);
    box.querySelectorAll('[data-electric-chip]').forEach(b => {
      const key = b.dataset.electricChip;
      b.hidden = !here || (key === 'hand' && !hasHand) || (key === 'regen' && !autoOn(level));
      if (key === 'auto') b.setAttribute('aria-pressed', String(autoOn(null) && !electricHidden.auto));
      if (key === 'hand') b.setAttribute('aria-pressed', String(!electricHidden.hand));
    });
    // + ELECTRIC and WIRE (part 33) after them.
    window.ModelElectricHand?.chipsFor(box);
    window.ModelElectricHand?.refreshChips(box);
    return here;
  };

  window.ModelAutoElectric = Object.freeze({
    chipsFor: aeChipsFor, refreshChips: aeRefreshChips, lay, survey, start, settle,
    hidden: () => ({ ...electricHidden }),
    pressAuto, pressHand, pressRegen,
  });
  if (typeof paint === 'function') paint();
})();
