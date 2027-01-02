  // ── + ADD FLOORS (jb, 2 Jan 2027) ─────────────────────────────────────────
  //
  // "if i did this i could allow them to '+add floors' and ask how many so
  // they could add 50 extra floors on top" -- "make it able to draw one floor
  // and copy all the way up". The card on the LEVELS line's + ADD:
  //
  //   COPY FLOOR BELOW  the top floor with walls on it, as many times as
  //                     asked: walls, doors and windows, rooms, fixtures,
  //                     stairs and their wells. The roof goes to the new top.
  //   LEAVE EMPTY       what + ADD did before, as many times as asked.
  //
  // EACH COPY IS A FLOOR OF ITS OWN: changing one changes no other.
  const addFloorsCard = document.getElementById('add-floors');
  const addFloorsPart = name => addFloorsCard.querySelector(`[data-add-floors-${name}]`);
  const addFloorsCount = () => Math.min(window.DraftFloorCopy.MAX_FLOORS,
    Math.max(1, Math.round(Number(addFloorsPart('count').value)) || 1));
  // `3RD FL` on a building of MAIN and 2ND. Numbered past a name in use.
  const nextFloorNames = count => {
    const FC = window.DraftFloorCopy;
    const used = new Set((drawing.levels || []).map(l => String(l.name || '').toUpperCase()));
    const names = [];
    for (let n = FC.storeys(drawing).length + 1; names.length < count; n += 1) {
      const name = `${FC.ordinal(n)} FL`;
      if (!used.has(name)) names.push(name);
    }
    return names;
  };
  // ONE FLOOR CAN BE NAMED; several take their numbers.
  const syncAddFloors = () => {
    const many = addFloorsCount() > 1;
    addFloorsPart('name-row').hidden = many;
    const from = window.DraftFloorCopy.sourceOf(drawing);
    addFloorsPart('copy').textContent = from ? `COPY ${from.name} UP` : 'COPY FLOOR BELOW';
    addFloorsPart('copy').disabled = !from;
    addFloorsPart('say').textContent = from
      ? `COPY puts all of ${from.name} on each new floor and the roof on top. Each one is its own floor after that.`
      : 'There is no floor with walls to copy yet.';
  };
  function openAddFloors() {
    if (!drawing || !addFloorsCard) return;
    addFloorsPart('count').value = '1';
    addFloorsPart('name').value = nextFloorNames(1)[0];
    addFloorsPart('elev').value = String(floorAbove().elev);
    syncAddFloors();
    addFloorsCard.hidden = false;
    setTimeout(() => { addFloorsPart('count').focus(); addFloorsPart('count').select(); }, 0);
  }
  const closeAddFloors = () => { addFloorsCard.hidden = true; };
  // What the card asks for, or null (and why, on the strip).
  const readAddFloors = () => {
    const count = addFloorsCount();
    const typed = addFloorsPart('elev').value.trim();
    const elev = typed === '' ? floorAbove().elev : Number(typed);
    if (!Number.isFinite(elev)) { sayOnStrip('ADD FLOORS -- the height is a number of feet, like 18.2.'); return null; }
    const own = addFloorsPart('name').value.toUpperCase().trim();
    const names = count === 1 && own ? [own] : nextFloorNames(count);
    return { count, elev, names };
  };

  const addFloorsEmpty = () => {
    const ask = readAddFloors();
    if (!ask) return;
    closeAddFloors();
    const { stepFt } = floorAbove();
    ask.names.forEach((name, i) => addEmptyLevel(name, Math.round((ask.elev + i * stepFt) * 10000) / 10000));
    markDirty();
    buildChrome();
    paint();
    sayOnStrip(`${ask.names.join(', ')} added, empty.`);
  };

  // READ BACK AS A FILE IS, the way a step through the versions is (model/16):
  // the corners, rooms and links of the new floors are then made by the one
  // reader there is. UNDO steps back a version.
  const addFloorsCopied = async () => {
    const ask = readAddFloors();
    if (!ask || versions.muted) return false;
    closeAddFloors();
    const { stepFt } = floorAbove();
    historyTake();
    const made = window.DraftFloorCopy.addFloors(serializeDrawing({ trim: false }),
      { count: ask.count, stepFt, copy: true, names: ask.names, firstElev: ask.elev });
    if (!made) { sayOnStrip('ADD FLOORS -- no floor with walls to copy.'); return false; }
    setTool(RESTING_TOOL);
    versions.muted = true;
    try {
      if (!await adoptFile(new File([JSON.stringify(made.drawing)], 'floors.json', { type: 'application/json' }))) return false;
      // THE STRINGS LAID FRESH over a copied main floor: the garage and the
      // doors out stayed below, and their dimensions are not this floor's.
      if (made.ground) {
        made.ids.forEach(id => {
          if ((drawing.dimensions || []).some(d => d.auto && Number(d.levelId) === id)) placeAutoDims(id, 'plan');
        });
      }
      params.set('level', String(made.ids[0]));
      params.delete('view');
      syncUrl();
      bumpModelEpoch();
      paint();
      syncShell();
      syncBuildBar();
      buildChrome();
      loadUnderlayImages();
    } finally { versions.muted = false; }
    markDirty();
    renderHistory();
    // `3RD FL to 12TH FL`, not ten names in a row.
    const nameOf = id => (drawing.levels || []).find(l => Number(l.id) === id)?.name || '';
    sayOnStrip(`${nameOf(made.from)} copied to ${nameOf(made.ids[0])}${made.ids.length > 1
      ? ` ${made.ids.length > 2 ? 'to' : 'and'} ${nameOf(made.ids[made.ids.length - 1])}` : ''}, and the roof is on top.${made.ground
      ? ' The garage, decks and doors out stay on the ground.' : ''} UNDO takes it back.`);
    return true;
  };

  if (addFloorsCard) {
    addFloorsPart('count').addEventListener('input', syncAddFloors);
    addFloorsPart('copy').addEventListener('click', addFloorsCopied);
    addFloorsPart('empty').addEventListener('click', addFloorsEmpty);
    addFloorsPart('cancel').addEventListener('click', closeAddFloors);
    addFloorsCard.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') closeAddFloors();
    });
  }
