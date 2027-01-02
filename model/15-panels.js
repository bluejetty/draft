// MODEL.html's page script, part 15 of 22: the FIXTURE panel, WALL / FLOOR / LINE properties, GABLE END, fixture properties and OBJ / PROP, the ROOF panel, hand DIMENSIONS, the BEAM panel, AUTO PILES.
//
// Stage 2 of the split (Movie, 24 Oct: "how can we reduce the MODEL.html
// size in a nice organized way"): the one script the page carried, cut
// at its own section headings and moved here verbatim, in order. The
// parts load one after another as classic scripts and share one scope,
// as they did inside the page; the indent is the page's, kept so every
// line reads as it did there.

  // ── THE FIXTURE PANEL ────────────────────────────────────────────────────
  //
  // Sixteen catalogue entries under their own four headings, and the headings
  // are DERIVED from the catalogue (DraftFixtureKinds.GROUPS) rather than
  // listed here -- a kind added to fixture-kinds.js appears under its heading
  // without a second place to edit, which is the whole reason the catalogue
  // moved out of MODEL.dc.html.
  //
  // PICKING A KIND ARMS THE TOOL. A drafter who presses CABINET means to place
  // a cabinet; making them press FIXTURE afterwards would be a second step
  // that says nothing. This is the same reasoning as the build bar arming the
  // outline trace at :3875 -- the choice IS the arming.
  //
  // THE HELP LINE IS THE CATALOGUE'S OWN `note`, not a sentence written here,
  // so what the panel promises and what the tool does come from one string.
  const buildFixturePanel = () => {
    const slot = document.getElementById('tool-slot');
    const K = window.DraftFixtureKinds;
    if (!slot || !K) return;

    const help = document.createElement('div');
    help.className = 'sel-help';
    help.dataset.fixtureHelp = '';

    // ONTO THE BUILD TAB, from the table: these palettes are the catalogue
    // the FIXTURE tool places from, and FIXTURE is a BUILD key.
    const home = leftPane(paneForBlock('fixtures')) || slot;

    // ── THE SINK CHIP AND ITS POP-UP ───────────────────────────────────
    //
    // jb, 27 Nov 2026: "lets have one SINK button but when user scolls over
    // offers the 4 buttons (or more)" and "make the SINK CABINET the default
    // it they don't select any of the 4". The FLOOR key's pop-up (model/14)
    // is the pattern: hovering the chip shows the sinks beside it; it goes
    // when the pointer leaves the chip and the pop-up both, on Esc, or on a
    // press anywhere else. A press on the chip itself arms the SINK CABINET;
    // a tablet's press does that AND puts the pop-up up.
    // A LIT BUTTON PRESSED AGAIN GOES OFF (jb, 24 Dec 2026: "can't turn off
    // the built in"), back to SELECT, as the tool keys do. A chip with a
    // pop-up is lit for any of its kinds, so it puts any of them down.
    const fixturePutDown = ids => {
      if (selectPicking || activeTool !== 'fixture' || washroomPreset || kitchenPreset || !ids.includes(fixtureKindId)) return false;
      fixtureRunStart = null;
      setTool(RESTING_TOOL);
      syncFixturePanel();
      return true;
    };
    // A whole washroom or kitchen in hand likewise.
    const presetPutDown = id => {
      if (activeTool !== 'fixture' || (washroomPreset !== id && kitchenPreset !== id)) return false;
      washroomPreset = null;
      kitchenPreset = null;
      setTool(RESTING_TOOL);
      syncFixturePanel();
      return true;
    };
    const armFixtureKind = id => {
      if (selectPicking) { pickKind('fixture', id); return; }
      fixtureKindId = id;
      washroomPreset = null;
      kitchenPreset = null;
      fixtureRunStart = null;
      setTool('fixture');
      syncFixturePanel();
    };
    // ONE CHIP, ITS KINDS IN A POP-UP BESIDE IT: the SINK chip's way, kept
    // for the BUILT-INS chip too (jb, 29 Nov 2026), so the BUILD pane gains
    // no row. `ids[0]` is what a press on the chip itself arms.
    const fixturePopChip = ({ ids, popId, popKey, chipText, menuLabel, popLabels = {} }) => {
      const pop = document.createElement('div');
      pop.id = popId;
      pop.dataset[popKey] = '';
      pop.setAttribute('role', 'menu');
      pop.setAttribute('aria-label', menuLabel);
      pop.hidden = true;
      document.body.append(pop);
      let timer = null;
      let chipEl = null;
      const close = () => { clearTimeout(timer); pop.hidden = true; };
      const leave = () => { clearTimeout(timer); timer = setTimeout(close, 250); };
      const open = () => {
        clearTimeout(timer);
        if (!chipEl || chipEl.disabled || !chipEl.isConnected) return;
        pop.hidden = false;
        // BESIDE THE CHIP, toward the drawing, where it covers no other chip.
        const r = chipEl.getBoundingClientRect();
        const w = pop.offsetWidth, hh = pop.offsetHeight;
        const right = r.right + 4 + w <= window.innerWidth - 4;
        pop.style.left = `${Math.max(4, right ? r.right + 4 : r.left - w - 4)}px`;
        pop.style.top = `${Math.max(4, Math.min(r.top + r.height / 2 - hh / 2, window.innerHeight - hh - 4))}px`;
      };
      ids.forEach(id => {
        const kind = K.kindFor(id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.fixtureKind = id;
        btn.setAttribute('role', 'menuitem');
        btn.textContent = popLabels[id] || kind.label;
        btn.title = kind.note;
        btn.addEventListener('click', () => { close(); if (!fixturePutDown([id])) armFixtureKind(id); });
        pop.append(btn);
      });
      pop.addEventListener('pointerenter', () => clearTimeout(timer));
      pop.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') leave(); });
      window.addEventListener('pointerdown', e => {
        if (pop.hidden || pop.contains(e.target) || (chipEl && chipEl.contains(e.target))) return;
        close();
      }, true);
      window.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !pop.hidden) { close(); e.stopPropagation(); }
      }, true);
      const chip = () => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sel-chip';
        btn.dataset.fixturePop = chipText.toLowerCase();
        btn.setAttribute('aria-haspopup', 'menu');
        btn.textContent = chipText;
        btn.title = `${chipText} — press for a ${K.kindFor(ids[0]).label}, or hover for ${ids.map(id => K.kindFor(id).label).join(', ')}`;
        btn.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') open(); });
        btn.addEventListener('pointerleave', e => {
          if (e.pointerType === 'touch') return;
          if (e.relatedTarget instanceof Element && pop.contains(e.relatedTarget)) return;
          leave();
        });
        btn.addEventListener('pointerup', e => { if (e.pointerType === 'touch') setTimeout(open, 0); });
        btn.addEventListener('click', () => { if (!fixturePutDown(ids)) armFixtureKind(ids[0]); });
        chipEl = btn;
        return btn;
      };
      // THE CHIP IS LIT for whichever of its kinds is armed, and so is that
      // kind in its pop-up.
      const sync = on => {
        const armed = activeTool === 'fixture' && !washroomPreset && !kitchenPreset && ids.includes(fixtureKindId);
        slot.querySelectorAll(`[data-fixture-pop="${chipText.toLowerCase()}"]`).forEach(btn => {
          btn.setAttribute('aria-pressed', String(armed));
          btn.disabled = !on;
        });
        pop.querySelectorAll('[data-fixture-kind]').forEach(btn => {
          btn.setAttribute('aria-pressed', String(armed && btn.dataset.fixtureKind === fixtureKindId));
          btn.classList.toggle('lit', armed && btn.dataset.fixtureKind === fixtureKindId);
          btn.disabled = !on;
        });
        if (!on) close();
      };
      return { ids, chip, sync, laid: false };
    };
    const SINK_IDS = K.SINK_KIND_IDS || [];
    // THE BUILT-INS (jb, 29 Nov 2026): one BUILT-INS chip on the BEDROOM
    // row beside CLOSET, its pop-up the CLOSET SHELF (a press on the chip),
    // PANTRY SHELF, SIDE PANEL and ROD.
    const POP_CHIPS = [
      fixturePopChip({ ids: SINK_IDS, popId: 'sink-pop', popKey: 'sinkPop', chipText: 'SINK', menuLabel: 'Sinks' }),
      fixturePopChip({ ids: K.BUILT_IN_KIND_IDS || [], popId: 'built-in-pop', popKey: 'builtInPop',
        chipText: 'BUILT-INS', menuLabel: 'Built-ins' }),
      // THE VANITY (jb, 1 Dec 2026): a press arms the VANITY with its sink,
      // hover offers SINK or DRAWERS (the VANITY DRAWERS, no sink).
      fixturePopChip({ ids: K.VANITY_KIND_IDS || [], popId: 'vanity-pop', popKey: 'vanityPop',
        chipText: 'VANITY', menuLabel: 'Vanities', popLabels: K.VANITY_POP_LABELS || {} }),
    ].filter(p => p.ids.length);

    // THE BUILD KEY WITH THE TOILET ON IT IS A TOILET (model/14, its click).
    pressFixtureKey = () => { if (!fixturePutDown(['toilet'])) armFixtureKind('toilet'); };

    K.GROUPS.forEach(group => {
      const box = document.createElement('div');
      box.dataset.toolGroup = `fixture-${group.toLowerCase()}`;
      const title = document.createElement('div');
      title.dataset.toolGroupName = '';
      title.textContent = group;
      const row = document.createElement('div');
      row.className = 'sel-row';
      // THE ASSEMBLED ONES STAND BESIDE THE NAME (Movie, 14 Oct: "bring those
      // ASSEMBLED units for BATH and KITCHEN up beside the title (to the
      // right)"). A whole kitchen or washroom in one press is a different
      // kind of thing from the single cabinets and fixtures under it, and the
      // row it was buried in said nothing about that.
      //
      // THE CATALOGUE SAYS WHICH ARE WHICH -- `preset: true` in
      // fixture-kinds.js -- so a preset added there turns up here by itself,
      // and nothing in this file has to carry a list of their ids.
      const head = document.createElement('div');
      head.className = 'tool-group-head';
      const headRow = document.createElement('div');
      headRow.className = 'sel-row';
      headRow.dataset.assembledRow = group.toLowerCase();
      head.append(title, headRow);
      // THE OLD PAGE'S L PRESET IS NOT OFFERED HERE (Movie, 17 Oct: "i just
      // need the KITCHEN L1 don't worry about the othe L PReset one"). It
      // stays in the shared catalogue, where MODEL.dc.html still builds it;
      // this page only ever answered it with "not on this page yet".
      K.kindsInGroup(group).filter(kind => kind.preset !== true && kind.offered !== false).forEach(kind => {
        // THE SINKS ARE ONE CHIP, and so are the BUILT-INS: the first of
        // them met lays the chip, the rest are its pop-up's.
        const popChip = POP_CHIPS.find(p => p.ids.includes(kind.id));
        if (popChip) {
          if (!popChip.laid) { popChip.laid = true; row.append(popChip.chip()); }
          return;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `sel-chip${kind.preset ? ' assembled' : ''}`;
        btn.dataset.fixtureKind = kind.id;
        btn.textContent = kind.label;
        btn.title = kind.note;
        btn.addEventListener('click', () => {
          if (selectPicking) { pickKind('fixture', kind.id); return; }
          if (fixturePutDown([kind.id])) return;
          fixtureKindId = kind.id;
          washroomPreset = null;
          kitchenPreset = null;
          // A run half-made with one kind must not finish as another: the
          // second press would take the first press's `along` and file a
          // cabinet's width under a vanity. Same rule setTool applies to
          // drawStart, for the same reason.
          fixtureRunStart = null;
          setTool('fixture');
          syncFixturePanel();
        });
        (kind.preset ? headRow : row).append(btn);
      });
      box.append(head, row);
      home.append(box);
    });
    // THE DEFAULT WASHROOMS GO BESIDE THE BATH TITLE for the same reason the
    // kitchen's L PRESET does: a pick here is a whole ROOM, not a fixture
    // kind, held until Esc or another pick. They used to sit on the BATH row
    // beside VANITY, which put a washroom and a single sink in one line and
    // said nothing about the difference.
    const bathRow = home.querySelector('[data-assembled-row="bath"]');
    if (window.DraftWashroomPresets && bathRow) {
      window.DraftWashroomPresets.IDS.forEach(id => {
        const preset = window.DraftWashroomPresets.PRESETS[id];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sel-chip assembled';
        btn.dataset.washroom = id;
        btn.textContent = preset.name;
        btn.title = preset.corner
          ? `${preset.label} — press near the inside corner of a room already drawn: tub on one wall, `
            + 'toilet (36") and vanity on the other. TAB 6" longer and a 6" wider vanity (24" to 60"), '
            + 'SHIFT+TAB back, F swaps the walls, Esc puts it down. In open floor it drops free as one unit, no walls, to move into a room after.'
          : `${preset.label} — press to drop it; [ and ] turn it, F mirrors it, Esc puts it down. `
            + 'The tub end joins an exterior wall it is dropped against.';
        btn.addEventListener('click', () => {
          if (presetPutDown(id)) return;
          washroomPreset = id;
          kitchenPreset = null;
          fixtureRunStart = null;
          setTool('fixture');
          syncFixturePanel();
          if (preset.corner) sayOnStrip(washroomSizeWords());
        });
        bathRow.append(btn);
      });
    }
    // AND THE DEFAULT KITCHEN BESIDE THE KITCHEN TITLE (Movie, 17 Oct:
    // "KITCHEN L1"), with the old page's L PRESET chip: a pick is a whole
    // kitchen, held until Esc or another pick, pressed into a corner.
    const kitchenRow = home.querySelector('[data-assembled-row="kitchen"]');
    if (window.DraftKitchenPresets && kitchenRow) {
      window.DraftKitchenPresets.IDS.forEach(id => {
        const preset = window.DraftKitchenPresets.PRESETS[id];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sel-chip assembled';
        btn.dataset.kitchen = id;
        btn.textContent = preset.name;
        btn.title = `${preset.label} — press to drop it: into a corner two walls make, or with its own two walls anywhere else; [ ] turn it, F swaps the legs, Esc puts it down.`;
        btn.addEventListener('click', () => {
          if (presetPutDown(id)) return;
          kitchenPreset = id;
          washroomPreset = null;
          fixtureRunStart = null;
          setTool('fixture');
          syncFixturePanel();
        });
        kitchenRow.append(btn);
      });
    }
    home.append(help);

    syncFixturePanel = () => {
      // The roster answers, so this panel and the keypad cannot disagree
      // about whether FIXTURE is on offer.
      const on = window.DraftToolRoster?.availableOn('fixture') !== false;
      slot.querySelectorAll('[data-fixture-kind]').forEach(btn => {
        btn.setAttribute('aria-pressed',
          String(activeTool === 'fixture' && !washroomPreset && !kitchenPreset && btn.dataset.fixtureKind === fixtureKindId));
        btn.disabled = !on;
      });
      // A POP-UP CHIP IS LIT for whichever of its kinds is armed.
      POP_CHIPS.forEach(p => p.sync(on));
      slot.querySelectorAll('[data-washroom]').forEach(btn => {
        btn.setAttribute('aria-pressed',
          String(activeTool === 'fixture' && btn.dataset.washroom === washroomPreset));
        btn.disabled = !on;
      });
      slot.querySelectorAll('[data-kitchen]').forEach(btn => {
        btn.setAttribute('aria-pressed',
          String(activeTool === 'fixture' && btn.dataset.kitchen === kitchenPreset));
        btn.disabled = !on;
      });
      const kind = K.kindFor(fixtureKindId);
      help.textContent = activeTool === 'fixture' && washroomPreset && washroomIsCorner()
        ? washroomSizeWords()
        : activeTool === 'fixture' && washroomPreset
        ? `${window.DraftWashroomPresets.PRESETS[washroomPreset].label}: press to drop it — [ ] turn, F mirror, Esc to put it down.`
        : activeTool === 'fixture' && kitchenPreset
        ? `${window.DraftKitchenPresets.PRESETS[kitchenPreset].label}: press to drop it — into a corner two walls make, or with its own two walls anywhere else. [ ] turn, F swaps the legs, Esc to put it down.`
        : activeTool === 'fixture'
        ? (fixtureRunStart
          ? `Press the other end of the ${kind.label.toLowerCase()} run.`
          : kind.note)
        : '';
      refreshFixtureToolPanel();
    };
    syncFixturePanel();
  };

  const buildAssemblyPanel = () => {
    const slot = document.getElementById('tool-slot');
    if (!slot) return;
    const box = document.createElement('div');
    box.dataset.toolGroup = 'assembly';
    const title = document.createElement('div');
    title.dataset.toolGroupName = '';
    title.textContent = 'ASSEMBLY';

    const asmBtn = document.createElement('button');
    asmBtn.type = 'button';
    asmBtn.className = 'sel-chip asm-wide';
    asmBtn.dataset.assemblyStart = '';
    asmBtn.addEventListener('click', () => {
      if (!selection.length) return;
      assemblyDialogOpen = true;
      syncAssembly();
      slot.querySelector('[data-assembly-name]')?.focus();
    });

    const unBtn = document.createElement('button');
    unBtn.type = 'button';
    unBtn.className = 'sel-chip';
    unBtn.dataset.assemblyUngroup = '';
    unBtn.addEventListener('click', ungroupSelected);

    // LEVEL LOCK LIVES BESIDE ASSEMBLY, not in the LEVELS panel. The order
    // leaves the placement to me and this is the reason: a lock is made FROM
    // assemblies and it is the assembly the drafter has in his hand when he
    // wants one. The LEVELS panel knows about storeys, not about which
    // assembly on each storey is the same room -- putting the verb there would
    // mean picking the assemblies somewhere else and then walking to another
    // panel to join them.
    const lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.className = 'sel-chip';
    lockBtn.dataset.levelLock = '';
    lockBtn.addEventListener('click', () => {
      const chosen = selectedGroups();
      // A LOCK OF ONE IS NOT A LOCK and the MODULE refuses it -- this verb
      // hands it the list and believes the answer, rather than counting to two
      // here. Counting here is how the page grows a second, weaker rule that
      // disagrees with the loader the day one of them changes.
      const lock = lockGroupsAcrossLevels(chosen);
      if (!lock) {
        sayOnStrip('a level lock needs two assemblies — one has nothing to '
          + 'be held against');
        return;
      }
      syncAssembly();
      paint();
    });

    const breakBtn = document.createElement('button');
    breakBtn.type = 'button';
    breakBtn.className = 'sel-chip';
    breakBtn.dataset.levelLockBreak = '';
    breakBtn.addEventListener('click', () => {
      const lock = selectedGroups().map(levelLockFor).find(Boolean);
      if (lock && breakLevelLock(lock)) { syncAssembly(); paint(); }
    });

    // ANCHOR (Movie, 22 Oct): lit, a click on a corner of the held assembly
    // that a wall outside it shares turns it into an aqua anchor, or back.
    const anchorBtn = document.createElement('button');
    anchorBtn.type = 'button';
    anchorBtn.className = 'sel-chip';
    anchorBtn.dataset.assemblyAnchor = '';
    anchorBtn.textContent = 'ANCHOR';
    anchorBtn.title = 'ANCHOR — click a corner the assembly shares with another wall: one anchor, it follows that corner; two on a lined-up wall, it slides along it like a window';
    anchorBtn.addEventListener('click', () => {
      const group = selectedGroups()[0];
      anchorPicking = anchorPicking || !group ? null : group;
      anchorBtn.setAttribute('aria-pressed', String(!!anchorPicking));
      sayOnStrip(anchorPicking ? `ANCHOR: click a corner of ${group.name} that it shares with a wall outside it. Esc or ANCHOR again ends.` : '');
      paint();
    });
    const anchorSaid = group => {
      const n = anchorsOf(group).length;
      if (n === 0) return `${group.name} has no anchors.`;
      if (n === 1) return `${group.name} is anchored: it follows that corner when the corner moves.`;
      if (n === 2 && anchorSlide(group)) return `${group.name} slides along that wall like a window; the wall stretches to stay joined.`;
      return `${group.name} has ${n} anchors that are not two on one lined-up wall, so it does not slide -- MOVE still moves it.`;
    };
    window.addEventListener('pointerdown', event => {
      const group = anchorPicking;
      if (!group || event.target !== canvas || event.button !== 0) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      const r = canvas.getBoundingClientRect();
      const px = event.clientX - r.left, py = event.clientY - r.top;
      let best = null, bestD = 14;
      groupWalls(group).forEach(wall => ['start', 'end'].forEach(end => {
        const p = toS(wall[end]);
        const d = Math.hypot(p.x - px, p.y - py);
        if (d < bestD) { bestD = d; best = { wall, end, vtx: wall[end] }; }
      }));
      if (!best) { sayOnStrip(`No corner of ${group.name} there -- Esc or ANCHOR again ends.`); return; }
      if (!outsideWallsAt(group, best.vtx).length) {
        sayOnStrip('That corner is not shared with a wall outside the assembly, so there is nothing to anchor it to.');
        return;
      }
      const before = { ...group };
      const list = Array.isArray(group.anchors) ? group.anchors : [];
      const on = anchorsOf(group).find(a => a.vtx === best.vtx);
      group.anchors = on
        ? list.filter(a => !(String(a.wallId) === String(on.wallId) && (a.end === 'end' ? 'end' : 'start') === on.end))
        : [...list, { wallId: best.wall.id, end: best.end }];
      if (!group.anchors.length) delete group.anchors;
      undoStack.push({ kind: 'props', edits: [{ item: group, before }] });
      markDirty();
      sayOnStrip(anchorSaid(group));
      paint();
    }, true);
    window.addEventListener('keydown', event => {
      if (!anchorPicking || event.key !== 'Escape') return;
      anchorPicking = null;
      anchorBtn.setAttribute('aria-pressed', 'false');
      sayOnStrip('');
      paint();
    }, true);

    const help = document.createElement('div');
    help.className = 'sel-help';
    help.dataset.assemblyHelp = '';

    const dialog = document.createElement('div');
    dialog.dataset.assemblyDialog = '';
    dialog.hidden = true;
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.dataset.assemblyName = '';
    nameInput.placeholder = 'NAME';
    nameInput.addEventListener('input', e => { assemblyName = e.target.value; });
    nameInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); createAssembly(true); }
      // See the note above: Escape here CREATES, it does not cancel.
      if (e.key === 'Escape') { e.preventDefault(); createAssembly(false); }
      // The page's own Escape clears the selection, which would empty the
      // dialog out from under itself.
      e.stopPropagation();
    });
    const row = document.createElement('div');
    row.className = 'sel-row';
    const fixedBtn = document.createElement('button');
    fixedBtn.type = 'button';
    fixedBtn.className = 'sel-chip';
    fixedBtn.dataset.assemblyFixed = '';
    fixedBtn.textContent = 'FIXED';
    fixedBtn.addEventListener('click', () => createAssembly(true));
    const looseBtn = document.createElement('button');
    looseBtn.type = 'button';
    looseBtn.className = 'sel-chip';
    looseBtn.dataset.assemblyLoose = '';
    looseBtn.textContent = 'NOT FIXED';
    looseBtn.addEventListener('click', () => createAssembly(false));
    row.append(fixedBtn, looseBtn);
    dialog.append(nameInput, row);

    // ONE ROW FOR THE THREE VERBS THAT ACT ON AN ASSEMBLY THAT ALREADY
    // EXISTS. Not a tidy: two extra full-width rows grew the right panel until
    // it covered world (4,-3), and model-html-draw-delete caught it as "the
    // tap reached the right sidebar, not the canvas" -- the same shape as the
    // instrument strip overflowing at 1280, one tier down. The panel was
    // already at that edge and one row tipped it.
    //
    // UNGROUP keeps its own width when it is alone, because BREAK LOCK is
    // hidden until there is a lock to break.
    const actRow = document.createElement('div');
    actRow.className = 'sel-row';
    actRow.append(unBtn, lockBtn, breakBtn, anchorBtn);
    box.append(title, asmBtn, actRow, help, dialog);
    // ONTO THE DRAFTING TAB, from the table: these verbs act on what Select
    // got hold of, so they sit with the key that got it.
    (leftPane(paneForBlock('assembly')) || slot).append(box);

    syncAssembly = () => {
      const n = selection.length;
      const held = selectedGroups();
      const key = window.DraftToolRoster?.keyFor('select')
        ? window.DraftToolRoster.bindings() : {};
      const gKey = window.DraftKeyboard?.keyBindingLabel(key.group) || '';
      // The roster answers first, then the selection count.
      const on = window.DraftToolRoster?.panelOn('assembly') !== false;
      asmBtn.textContent = gKey ? `ASSEMBLY GROUP  [${gKey}]` : 'ASSEMBLY GROUP';
      asmBtn.disabled = !on || n === 0;
      // ASSEMBLY GROUP / ASSEMBLY BUST (Movie, 18 Oct): BREAK is the roof's
      // cut along its edges, so the assembly's own undoing has its own word.
      unBtn.textContent = 'ASSEMBLY BUST';
      unBtn.disabled = !on || held.length === 0;
      unBtn.hidden = held.length === 0;
      // THE LOCK VERBS ARE SYNCED HERE, in the same pass that owns these
      // buttons' state. Two places deciding one button's state is how they
      // drift -- the boneyard card cost an hour to exactly that.
      const lockedNow = held.map(levelLockFor).find(Boolean) || null;
      lockBtn.textContent = 'LEVEL LOCK';
      // OFFERED WITH ONE, AND REFUSED BY THE MODULE. Disabling this at
      // `held.length < 2` would be THE PAGE COUNTING TO TWO -- a second, weaker
      // copy of makeLock's rule, sitting where it can drift from the loader
      // that enforces the same thing. The gate proved it: with the count here,
      // a mutant replacing makeLock with the page's own maker SURVIVED,
      // because the button never fired and nothing ever asked the module.
      //
      // So the verb is live whenever an assembly is held, the module refuses a
      // lock of one, and the strip says why. A drafter finds out what a lock
      // needs by being told, rather than by a grey button that explains
      // nothing.
      lockBtn.disabled = !on || held.length === 0 || !!lockedNow;
      lockBtn.hidden = held.length === 0;
      // ANCHOR for one assembly held; put down when it is not.
      anchorBtn.hidden = !on || held.length !== 1;
      if (anchorPicking && (held.length !== 1 || held[0] !== anchorPicking)) anchorPicking = null;
      anchorBtn.setAttribute('aria-pressed', String(!!anchorPicking));
      breakBtn.textContent = lockedNow ? `BREAK ${lockedNow.name}` : 'BREAK LOCK';
      breakBtn.disabled = !on || !lockedNow;
      breakBtn.hidden = !lockedNow;
      // The old page's own two sentences (:23631-23633), and the red is its
      // own too: nothing selected is the state that stops the button working.
      help.textContent = !on
        ? 'Assemblies are not offered here.'
        : (n ? `${n} selected item${n === 1 ? '' : 's'} · make a named assembly.`
             : 'Select drawing items before assembling them.');
      help.toggleAttribute('data-engaged', !on || n === 0);
      dialog.hidden = !assemblyDialogOpen;
      if (!assemblyDialogOpen) nameInput.value = assemblyName = '';
    };
    syncAssembly();
  };

  buildFixturePanel();
  buildAssemblyPanel();
  selectionWatchers.push(() => syncAssembly());

  // ── THE STRUCTURE PROPERTIES PANEL ───────────────────────────────────────
  //
  // WHAT IT DOES NOT DO, said plainly rather than left to be discovered: it
  // does not make an existing column or beam clickable. This page's hit-test
  // knows walls, lines and floors; teaching it structure is the selection
  // system's job and not #392's. So the panel shows the item the drafter just
  // PLACED, which is the moment its properties are wanted and the moment
  // commitWall already selects its wall in.
  //
  // ONE VALUE PER ROW, AND THE VALUES ARE THE FORMAT'S. footing and mode are
  // enumerations drawing-format.js validates (:517 and :563); anything not on
  // those lists is silently replaced with the default on the next load, so the
  // panel offers exactly what the reader accepts and nothing else.
  // AUTO (jb, 27 Nov 2026): the deck post's footing by its deck's height,
  // a pile over 6 ft, an ELEPHANT FOOT under (model/08 autoFootingFor).
  const FOOTINGS = [['auto', 'AUTO'], ['pad36', 'PAD 36"'], ['pad42', 'PAD 42"'],
    ['pile8', 'PILE 8"'], ['pile10', 'PILE 10"'], ['pile12', 'PILE 12"'], ['efoot', 'ELEPHANT FOOT']];
  const BEAM_MODES = [['flush', 'FLUSH'], ['dropped', 'DROPPED']];

  // A STAIR'S WIDTH AS DRAWN: one number, or each leg's top to bottom when
  // a leg is wider beside the exterior wall (36/45).
  const stairWidthsSaid = (stair, layout) => {
    const SG = window.DraftStairGeometry;
    const base = Math.round((Number(stair.widthFt) || 3) * 12 * 2) / 2;
    if (!Array.isArray(stair.legWiden) || !stair.legWiden.some(Boolean)) return String(base);
    const ws = SG.stairPlanParts(stair, layout).runs.map(r => Math.round((Number(r.widthFt) || stair.widthFt) * 24) / 2);
    return ws.every(w => w === ws[0]) ? String(ws[0]) : ws.join('/');
  };
  const propRow = (label, options, current, pick) => {
    const row = document.createElement('div');
    row.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    const chips = document.createElement('div');
    chips.className = 'chip-row';
    chips.append(...options.map(([id, face]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sel-chip';
      btn.dataset.propValue = id;
      btn.textContent = face;
      btn.setAttribute('aria-pressed', String(id === current));
      btn.addEventListener('click', () => pick(id));
      return btn;
    }));
    row.append(name, chips);
    return row;
  };

  // A BUILDER RETURNS A NODE AND NOTHING ELSE. It used to call ModelProps.set
  // itself and return EARLY when the selection was not its own kind -- which
  // left whatever was in the box standing. See the router below.
  const columnPropsNode = item => {
    const box = document.createElement('div');
    // AUTO says what it chose: AUTO · EF or AUTO · PILE.
    const said = item.footingAuto ? ` · ${item.footing === 'efoot' ? 'EF' : 'PILE'}` : '';
    const picks = FOOTINGS.map(([id, face]) => [id, id === 'auto' ? face + said : face]);
    box.append(propRow('FOOTING', picks, item.footingAuto ? 'auto' : item.footing, id => {
      if (id === 'auto') {
        // Nothing over it to measure: AUTO has no answer, and says so.
        if (!autoFootingFor(item)) {
          sayOnStrip('AUTO needs a deck or roof over the post on the FOUNDATION plan.');
          return;
        }
        item.footingAuto = true;
        applyAutoFooting(item);
        markDirty();
        showSelectionProps();
        paint();
        return;
      }
      delete item.footingAuto;
      item.footing = id;
      // A pile has a fixed diameter, so a pad's custom size is meaningless
      // on one. The format drops padIn for piles anyway (:534); dropping it
      // here too keeps the page's record and the reader's identical.
      if (id.startsWith('pile')) delete item.padIn;
      else { delete item.capIn; delete item.capTallIn; delete item.capAboveIn; }
      markDirty();
      showSelectionProps();
      paint();
    }));
    appendPostRows(box, item);
    return box;
  };

  // ── POST SHAPE / WIDTH, PILE CAP, POST BASE ──────────────────────────────
  //
  // jb, 25 Nov 2026: "make more OBJ PROP options for the columns so can
  // change the width of the upper column and also make circle column also
  // available (DIA.) would be WIDTH ... i like to have square pile cap on the
  // top of the round pile from under grade to where the wood starts".
  // The defaults and the cap's limits are build-house.js postSpec's.
  const appendPostRows = (box, item) => {
    const B = window.DraftBuildHouse;
    if (!B || !B.postSpec) return;
    const spec = B.postSpec(item);
    const D = B.POST_DEFAULTS;
    const edit = change => {
      undoStack.push({ kind: 'props', edits: [{ item, before: { ...item } }] });
      change();
      markDirty();
      showSelectionProps();
      paint();
    };
    box.append(propRow('POST', [['square', 'SQUARE'], ['round', 'ROUND']], spec.shape, id => edit(() => {
      if (id === 'round') item.postShape = 'round'; else delete item.postShape;
    })));
    const picks = spec.shape === 'round' ? B.POST_ROUND_PICKS : B.POST_SQUARE_PICKS;
    const picked = (picks.find(p => Math.abs(p[2] - spec.sizeIn) < 0.01) || [])[0] || null;
    box.append(propRow(spec.shape === 'round' ? 'POST DIA.' : 'POST SIZE',
      picks.map(([id, face]) => [id, face]), picked, id => edit(() => {
        item.postIn = picks.find(p => p[0] === id)[2];
      })));
    box.append(numberField(spec.shape === 'round' ? 'DIA. IN' : 'WIDTH IN', spec.sizeIn, 1, 48, 0.5, v => {
      if (v !== null && Math.abs(v - spec.sizeIn) > 1e-9) edit(() => { item.postIn = v; });
      return B.postSpec(item).sizeIn;
    }, { fractions: true }));
    if (spec.pile) {
      box.append(propRow('PILE CAP', [['none', 'NONE'], ['cap', 'SQUARE CAP']], spec.cap ? 'cap' : 'none', id => edit(() => {
        if (id === 'cap') item.capIn = B.defaultCapIn(item);
        else { delete item.capIn; delete item.capTallIn; delete item.capAboveIn; }
      })));
      if (spec.cap) {
        const cap = spec.cap;
        box.append(numberField('CAP WIDTH IN', cap.sizeIn, 4, 96, 0.5, v => {
          if (v !== null && v !== cap.sizeIn) edit(() => { item.capIn = v; });
          return B.postSpec(item).cap.sizeIn;
        }, { fractions: true }));
        box.append(numberField('CAP HEIGHT IN', cap.tallIn, 12, 96, 0.5, v => {
          if (v !== null && v !== cap.tallIn) edit(() => { item.capTallIn = v; });
          return B.postSpec(item).cap.tallIn;
        }, { fractions: true }));
        const range = B.capAboveRange(cap.tallIn);
        box.append(numberField(`ABOVE GRADE IN (${range.least}-${range.most})`, cap.aboveIn, 0, 48, 0.5, v => {
          if (v !== null && v !== cap.aboveIn) edit(() => { item.capAboveIn = Math.max(range.least, Math.min(range.most, v)); });
          return B.postSpec(item).cap.aboveIn;
        }, { fractions: true }));
        const note = document.createElement('div');
        note.className = 'props-title';
        note.dataset.capBelow = '';
        note.textContent = `${B.postSpec(item).cap.belowIn}" BELOW GRADE (MIN ${D.capCoverMinIn}")`;
        box.append(note);
      }
    }
    box.append(propRow('POST BASE', [['none', 'NONE'], ['standoff', 'STANDOFF'], ['plate', 'STEEL PLATE']],
      spec.base ? spec.base.kind : 'none', id => edit(() => {
        if (id === 'none') delete item.postBase; else item.postBase = id;
      })));
  };

  const beamPropsNode = list => {
    const items = Array.isArray(list) ? list : [list];
    const box = document.createElement('div');
    const span = items.reduce((sum, item) => sum + Math.hypot(item.end.x - item.start.x, item.end.z - item.start.z), 0);
    box.append(propRow('BEAM', BEAM_MODES, agreedOn(items, item => item.mode), id => {
      items.forEach(item => { item.mode = id; });
      markDirty();
      showSelectionProps();
      paint();
    }));
    const len = document.createElement('div');
    len.dataset.propSpan = '';
    len.className = 'props-title';
    // The span is read from the geometry, never stored: a stored length and
    // a moved endpoint are two facts that can disagree, and the drafter
    // would believe the one on the panel.
    len.textContent = `SPAN ${feetLabel(span)}`;
    box.append(len);
    // THE ENGINEER'S MARK (Movie, 19 Oct: "make that TEXT editable so and
    // ENGINEER can change it to whatever they specify the floor or beams as
    // (STEEL, LAMINATED BEAMS etc)"). It labels the beam on the plan and the
    // sheets in place of FLUSH / DROPPED BEAM; blank puts that back.
    box.append(propText('MARK', agreedOn(items, item => item.mark || '') || '', text => {
      const edits = items.map(item => ({ item, before: { ...item } }));
      items.forEach(item => { if (text.trim()) item.mark = text.trim(); else delete item.mark; });
      undoStack.push({ kind: 'props', edits });
      markDirty();
      showSelectionProps();
      paint();
    }));
    return box;
  };

  // ── WALL PROPERTIES ───────────────────────────────────────────────────────
  //
  // Movie, 19 Sep: "if they select a specific wall or multiples they can
  // change the properties". A wall, or several -- NOT the old page's rule.
  // MODEL.dc.html has this editor only on an ASSEMBLY
  // (_selectedGroupForWallEditing), so changing one wall's type there means
  // bundling it into a named group first. Movie ruled otherwise for this
  // page. The RECORD it writes is the old page's, field for field
  // (_applyGroupWallSettings :18110-18118).
  //
  // WHY IT MATTERS MORE THAN IT LOOKS. A wall's height is copied in when it
  // is drawn, from the storey's default, and never looked at again -- on both
  // pages. Movie's rule for the default moving ("if the floor or ceiling is
  // the same height as the DEFAULT, if they change the PROJECT DEFAULT, also
  // change those heights to match") leaves behind exactly the walls somebody
  // had already adjusted, and he answered that himself: "(the user may need
  // to manually change the 'previously adjusted' height". This is the panel
  // he changes them with.
  // THE SAME WORDS AS THE WALL PANEL (WALL_SIDES): a label is the side the
  // wall body stands on, read along the wall's own start -> end; the value
  // is the face the stored line is. 'LEFT' here used to mean the line is the
  // left face -- a wall on the RIGHT -- which is the opposite of what the
  // same word means on the tool's panel. One vocabulary, or a drafter sets
  // LEFT twice and gets two walls.
  const REF_LINES = [['right', 'LEFT SIDE'], ['center', 'CENTERLINE'], ['left', 'RIGHT SIDE']];

  // A GUARDRAIL IS 42", and that is a HELD DEFAULT rather than a code rule --
  // the height one arrives at when it is first switched on, and Movie's to
  // change. 42 inches is 3'-6", which is what the field shows.
  //
  // AND IT IS A GUARDRAIL, NOT A HANDRAIL. Movie drew the line, 20 Sep: "it
  // should be clarified as GUARDRAIL (typical 42" height) / to be not
  // confused with HANDRAIL which would be 3' height an accompany min one
  // side of a staircase". Six inches apart and different jobs -- a guard
  // stops a fall, a hand rail is what you hold going down. The handrail is
  // NOT built, here or anywhere: it belongs to the stair, not to a wall
  // type, and naming this one properly is what keeps the next reader from
  // assuming it was.
  const GUARDRAIL_HEIGHT_FT = 42 / 12;

  // What the walls in hand AGREE on, or null. A LIT CHIP IS A CLAIM ABOUT
  // EVERY WALL IN THE SELECTION, so two walls of different types light
  // nothing rather than lighting the first one's -- the drafter would
  // otherwise read the panel as "these are all 2x6" and be wrong about one.
  const agreedOn = (walls, read) => {
    const first = read(walls[0]);
    return walls.every(wall => read(wall) === first) ? first : null;
  };

  // The same patch onto every item in hand. applyToWalls is this plus the
  // wall-type substitution, which is a wall's own business.
  const applyToItems = (items, patch) => {
    items.forEach(item => Object.assign(item, patch));
    markDirty();
    showSelectionProps();
    paint();
  };

  const applyToWalls = (walls, patchOrFn) => {
    const patch = typeof patchOrFn === 'function' ? {} : { ...patchOrFn };
    // ONE UNDO puts every wall in hand back.
    undoStack.push({ kind: 'props', edits: walls.map(item => ({ item, before: { ...item } })) });
    walls.forEach(wall => {
      const own = typeof patchOrFn === 'function' ? patchOrFn(wall) : patchOrFn;
      Object.assign(wall, own);
      // OFFSET 0 is no key at all (wall-types.js wallOffsetFt).
      if (own.offsetFt !== undefined && !Number(own.offsetFt)) delete wall.offsetFt;
      if (own.wallType !== undefined) patch.wallType = own.wallType;
      // A CUSTOM WIDTH GOES WITH ITS TYPE: a wall set back to a table type
      // keeps no width of its own (a made type brings its own, own.widthIn).
      if (own.wallType !== undefined && own.wallType !== 'custom' && own.widthIn === undefined) delete wall.widthIn;
      // Slices turned round belong to a made type only.
      if (own.wallType !== undefined && !window.DraftWallTypes.isUserWallTypeId(own.wallType)) delete wall.sliceFlip;
      // A DRAFTER'S CHANGE ENDS THE SUBSTITUTION (MODEL.dc.html:18114). The
      // loader records a wall whose retired type was mapped onto a current
      // one and the saver puts the ORIGINAL back; without this line a wall
      // somebody just set to RAIL would save as concrete_12 again. "Never
      // persist the substitute" turned into "never persist the drafter's
      // change" is the failure the fix itself creates if this is missed.
      if (patch.wallType !== undefined) substitutedWallTypes.delete(wall.id);
    });
    // A FACE MOVED: the flights locked to it follow, and say so.
    if (patch.wallType !== undefined || patch.refLine !== undefined || patch.offsetFt !== undefined) showStairFitNote(followStairLocks());
    markDirty();
    showSelectionProps();
    paint();
  };

  // ── CUSTOM WIDTH WALL (jb, 15 Nov 2026) ───────────────────────────────
  //
  // "add one more selection that allows the user to enter the WIDTH of the
  // wall and just make a basic wall that width". One more chip at the end of
  // the TYPE row; the width rides on the wall (`widthIn`), so each custom
  // wall can be its own width. Picking it starts at the width the wall
  // already is, so nothing jumps until a width is typed.
  const CUSTOM_CHIP = ['custom', 'Custom Width'];
  // CREATE WALL TYPE (jb, 16 Nov 2026) sits beside CUSTOM WIDTH: a press
  // opens the card (model/20-wall-type-card.js), and the type it makes goes
  // straight onto the walls in hand. Made types are chips like the rest.
  const CREATE_WALL_TYPE_CHIP = ['create-wall-type', '+ CREATE WALL TYPE'];
  // Made types wear blue and edit from their own ✎ (model/20, jb 16 Nov).
  // REGULAR WALLS, THEN FOUNDATION WALLS, each under its own small head
  // (jb, 16 Nov 2026). A TYPE row's chips are split by kind; chips that are
  // no wall type (MAIN, CUSTOM WIDTH, CREATE WALL TYPE) keep their place,
  // MAIN before the groups and the rest after. The chips themselves are the
  // same buttons, so every reader of [data-prop-value] still finds them.
  const groupWallTypeRow = row => {
    const WT = window.DraftWallTypes;
    const chips = row?.querySelector('.chip-row');
    if (!chips || !WT) return row;
    const isType = id => !!(WT.WALL_TYPES.some(t => t.id === id) || (WT.isUserWallTypeId && WT.isUserWallTypeId(id)));
    const isFdn = id => (WT.isFoundationWallType ? WT.isFoundationWallType(id) : WT.FOUNDATION_WALL_TYPE_IDS.includes(id));
    const all = [...chips.children];
    const idOf = el => el.dataset.propValue;
    const regular = all.filter(el => isType(idOf(el)) && !isFdn(idOf(el)));
    const fdn = all.filter(el => isType(idOf(el)) && isFdn(idOf(el)));
    if (!regular.length || !fdn.length) return row;
    const firstType = all.findIndex(el => isType(idOf(el)));
    const before = all.slice(0, firstType).filter(el => !isType(idOf(el)));
    const after = all.slice(firstType).filter(el => !isType(idOf(el)));
    const group = (key, text, els) => {
      const head = document.createElement('div');
      head.className = 'wall-type-group-head';
      head.dataset.wallTypeGroup = key;
      head.textContent = text;
      const line = document.createElement('div');
      line.className = 'chip-row';
      line.dataset.wallTypeGroupChips = key;
      line.append(...els);
      return [head, line];
    };
    const nodes = [];
    if (before.length) { const line = document.createElement('div'); line.className = 'chip-row'; line.append(...before); nodes.push(line); }
    nodes.push(...group('regular', 'REGULAR WALLS', regular), ...group('foundation', 'FOUNDATION WALLS', fdn));
    if (after.length) { const line = document.createElement('div'); line.className = 'chip-row'; line.append(...after); nodes.push(line); }
    const holder = document.createElement('div');
    holder.dataset.wallTypeGroups = '';
    holder.append(...nodes);
    chips.replaceWith(holder);
    return row;
  };
  const dressTypeRow = row => {
    groupWallTypeRow(row);
    return typeof dressMadeTypeChips === 'function' ? dressMadeTypeChips(row) : row;
  };
  const wallTypeChips = types => [...types.map(type => [type.id, type.label]), CUSTOM_CHIP, CREATE_WALL_TYPE_CHIP];
  const wallTypePatch = (walls, id) => (id === 'custom'
    ? wall => ({ wallType: 'custom', widthIn: window.DraftWallTypes.wallTypeOf(wall).totalIn })
    // A MADE TYPE: its width rides on the wall too, for a page not handed it.
    : window.DraftWallTypes.isUserWallTypeId(id)
      ? { wallType: id, widthIn: window.DraftWallTypes.wallTypeOf({ wallType: id }).totalIn }
      : { wallType: id });
  // THE KIND A CARD OPENED FROM THESE WALLS MAKES: foundation walls make a
  // foundation type, anything else a floor type.
  const wallTypeKindFor = walls => (walls.length && walls.every(wall => wall.view === 'foundation') ? 'foundation' : 'floor');
  // The press on CREATE WALL TYPE: the card, and the type it makes on `put`.
  const pressCreateWallType = (kind, put) => {
    if (typeof openWallTypeCard !== 'function') return;
    openWallTypeCard({ kind, onMade: put });
  };
  // A MADE TYPE IN HAND: EDIT TYPE reopens its card; FLIP SLICES turns the
  // slices round on these walls (a wall drawn the other way has its outside
  // on the other face).
  const madeTypeRow = walls => {
    const WT = window.DraftWallTypes;
    const id = agreedOn(walls, wall => wall.wallType || '');
    if (!id || !WT.isUserWallTypeId(id)) return null;
    // A STOCK TYPE (8" CONC + 2X6 BSMT) turns its slices round like a made
    // one, but is not the drawing's to edit.
    const stock = !!(WT.isStockWallType && WT.isStockWallType(id));
    const row = document.createElement('div');
    row.dataset.propRow = 'made type';
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = 'MADE TYPE';
    const chips = document.createElement('div');
    chips.className = 'chip-row';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'sel-chip made-type';
    edit.dataset.wallTypeEdit = id;
    edit.textContent = `EDIT ${WT.userWallTypeById(id)?.name || 'TYPE'}`;
    edit.addEventListener('click', () => {
      if (typeof openWallTypeCard === 'function') openWallTypeCard({ editId: id, kind: wallTypeKindFor(walls) });
    });
    const flip = document.createElement('button');
    flip.type = 'button';
    flip.className = 'sel-chip';
    flip.dataset.wallSliceFlip = '';
    flip.textContent = 'FLIP SLICES';
    flip.title = 'Turn the slices round: the outside goes to the other face';
    flip.setAttribute('aria-pressed', String(walls.every(wall => wall.sliceFlip === true)));
    flip.addEventListener('click', () => {
      const on = !walls.every(wall => wall.sliceFlip === true);
      undoStack.push({ kind: 'props', edits: walls.map(item => ({ item, before: { ...item } })) });
      walls.forEach(wall => { if (on) wall.sliceFlip = true; else delete wall.sliceFlip; });
      markDirty();
      showSelectionProps();
      paint();
    });
    if (stock) name.textContent = 'SLICES';
    chips.append(...(stock ? [flip] : [edit, flip]));
    row.append(name, chips);
    return row;
  };
  // A WIDTH IS INCHES: a bare 4 1/2 or 4.5 is inches here (a wall is never
  // feet thick), and 4 1/2", 0'-5", 115mm and 0.115m read as they do in
  // every other box.
  const parseWallWidth = text => {
    const F = window.DraftFormatters;
    const WT = window.DraftWallTypes;
    let raw = String(text || '').trim();
    if (!raw) return { error: 'Type a width, like 4 1/2" or 115mm.' };
    if (!/['"a-z]/i.test(raw)) raw += '"';
    const parsed = F.parseArchitecturalLength(raw);
    if (!parsed.ok) return { error: parsed.error };
    const inches = Math.round(parsed.inches * 16) / 16;
    if (WT.customWidthIn(inches) == null) {
      return { error: `A custom wall is ${F.formatInchesOnly(WT.CUSTOM_WALL_MIN_IN)} to ${F.formatInchesOnly(WT.CUSTOM_WALL_MAX_IN)} wide.` };
    }
    return { inches };
  };
  const wallWidthField = (label, inchesNow, commit) => {
    const F = window.DraftFormatters;
    const row = document.createElement('div');
    row.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'prop-field';
    input.dataset.wallWidthField = '';
    input.setAttribute('aria-label', label);
    const shown = () => (inchesNow == null ? '' : F.formatInchesOnly(inchesNow));
    input.value = shown();
    if (inchesNow == null) input.placeholder = '—';
    const apply = () => {
      if (input.value.trim() === shown()) return;
      if (inchesNow == null && !input.value.trim()) return;
      const got = parseWallWidth(input.value);
      if (got.error) { sayOnStrip(got.error); input.value = shown(); return; }
      const refusal = commit(got.inches);
      if (refusal) sayOnStrip(refusal);
      showSelectionProps();
    };
    input.addEventListener('blur', apply);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); input.blur(); }
    });
    row.append(name, input);
    return row;
  };

  // ── OFFSET FROM LINE (jb, 16 Nov 2026) ────────────────────────────────
  //
  // "have spot where the user can displace the wall from the line and change
  // it i will use 8" for mine", then "place the OFFSET text box in the OBJ
  // PROP of the WALL", with MAIN and SPECIAL CASE like the rest. The wall's
  // body stands this far off its drawn line, away from the line on the side
  // WALL SIDE puts it (wall-types.js wallLineShiftFt): a basement's insulated
  // stud wall traced along the foundation line sits 8" inside it instead of
  // on top of the concrete. A negative offset goes the other way.
  //
  // A BARE NUMBER IS INCHES, as in the WIDTH box beside it: an offset is an
  // inch-scale distance, and 8 meaning 8 FEET would throw a wall across the
  // basement. Feet still read with a foot mark (1'-4"), metres with m/mm.
  const parseWallOffset = text => {
    const F = window.DraftFormatters;
    const WT = window.DraftWallTypes;
    let raw = String(text || '').trim();
    if (!raw) return { inches: 0 };
    if (!/['"a-z]/i.test(raw)) raw += '"';
    const parsed = F.parseArchitecturalLength(raw);
    if (!parsed.ok) return { error: parsed.error };
    const inches = Math.round(parsed.inches * 16) / 16;
    if (Math.abs(inches) > WT.WALL_OFFSET_MAX_FT * 12) {
      return { error: `An offset is at most ${WT.WALL_OFFSET_MAX_FT}'-0" off the line.` };
    }
    return { inches };
  };
  const offsetText = feet => window.DraftFormatters.formatInchesOnly((Number(feet) || 0) * 12);
  // The OFFSET box. `feetNow` null = the walls in hand disagree. `commit`
  // takes feet and returns a refusal or null.
  const wallOffsetField = (label, feetNow, commit) => {
    const row = document.createElement('div');
    row.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'prop-field';
    input.dataset.wallOffsetField = '';
    input.setAttribute('aria-label', label);
    input.title = 'How far the wall stands off its drawn line, toward its WALL SIDE. 8 = 8". Negative goes the other way.';
    const shown = () => (feetNow == null ? '' : offsetText(feetNow));
    input.value = shown();
    if (feetNow == null) input.placeholder = '\u2014';
    const apply = () => {
      if (input.value.trim() === shown()) return;
      if (feetNow == null && !input.value.trim()) return;
      const got = parseWallOffset(input.value);
      if (got.error) { sayOnStrip(got.error); input.value = shown(); return; }
      const refusal = commit(got.inches / 12);
      if (refusal) sayOnStrip(refusal);
      showSelectionProps();
    };
    input.addEventListener('blur', apply);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); input.blur(); }
    });
    row.append(name, input);
    return row;
  };
  // offsetFt 0 is no key at all, so a wall off no line saves as it always did.
  const writeOffset = (wall, feet) => {
    if (Math.abs(Number(feet) || 0) > 1e-9) wall.offsetFt = Number(feet); else delete wall.offsetFt;
  };

  // ── MAIN WALLS AND THE SPECIAL CASE (jb, 15 Nov 2026) ─────────────────
  //
  // "for the WALL - OBJ / PROP can we add a MAIN, and SPECIAL CASES, same
  // idea as the roof. so i can change the wall height, type, without the
  // others changing. or if i go back to default it will take main
  // properties" -- and, offered per floor or per assembly, jb took per
  // assembly. So a wall in an assembly (Y) shows two sections:
  //   MAIN WALLS            TYPE, BASE, TOP for every wall of the assembly
  //                         that has not been given its own;
  //   THIS WALL (SPECIAL)   the picked wall's own, each reading MAIN until
  //                         it is set; MAIN (or the x) puts it back.
  // The assembly keeps MAIN in the `wallSettings` it has carried since the
  // first assembly; a wall lists what it keeps for itself in `own`. Every
  // wall still carries its own values, so nothing that paints a wall has to
  // know about either.
  //
  // A WALL THAT ALREADY DIFFERS FROM MAIN IS SPECIAL without an `own` -- an
  // assembly Y'd from walls of two heights must not flatten one of them the
  // first time MAIN is touched.
  const WALL_OWN_KEYS = ['wallType', 'baseHeight', 'topHeight', 'offsetFt'];
  const wallValue = (wall, key) => (key === 'wallType'
    ? { wallType: wall.wallType || 'stud_2x6',
      ...(window.DraftWallTypes.isCustomWall(wall) ? { widthIn: window.DraftWallTypes.wallTypeOf(wall).totalIn } : {}) }
    : Number(wall[key]) || 0);
  const sameWallValue = (key, a, b) => (key === 'wallType'
    ? a?.wallType === b?.wallType && (a?.wallType !== 'custom' || Math.abs((a.widthIn || 0) - (b.widthIn || 0)) < 1e-6)
    : Math.abs((a ?? 0) - (b ?? 0)) < 1e-6);
  const mostCommon = (kin, key) => {
    const seen = [];
    kin.forEach(wall => {
      const v = wallValue(wall, key);
      const hit = seen.find(s => sameWallValue(key, s.v, v));
      if (hit) hit.n += 1; else seen.push({ v, n: 1 });
    });
    return seen.sort((a, b) => b.n - a.n)[0]?.v ?? null;
  };
  const wallMainValue = (group, kin, key) => {
    const kept = group?.wallSettings;
    if (key === 'wallType' && kept?.wallType) {
      return { wallType: kept.wallType, ...(kept.wallType === 'custom'
        ? { widthIn: window.DraftWallTypes.customWidthIn(kept.widthIn) ?? window.DraftWallTypes.CUSTOM_WALL_DEFAULT_IN } : {}) };
    }
    if (key !== 'wallType' && Number.isFinite(Number(kept?.[key])) && kept?.[key] !== null) return Number(kept[key]);
    return mostCommon(kin, key);
  };
  const wallOwns = (wall, key, main) => (Array.isArray(wall.own) && wall.own.includes(key))
    || !sameWallValue(key, wallValue(wall, key), main);
  const setWallOwn = (wall, key, on) => {
    const list = (Array.isArray(wall.own) ? wall.own : []).filter(k => k !== key && WALL_OWN_KEYS.includes(k));
    if (on) list.push(key);
    if (list.length) wall.own = list; else delete wall.own;
  };
  // A SIDING BAND THAT REACHED THE OLD TOP GOES TO THE NEW ONE (jb, 30 Nov
  // 2026: "can we make so when a guy changes it it will automatically
  // correct that problem?"). A band ending within 6" under the old top, or
  // past it, is saved TO TOP; a wainscot stays (level-assembly
  // bandsFollowingTop). Its own edit is part of the same UNDO as the height,
  // because both are written onto the wall the undo record copied.
  const topWithBands = (wall, feet) => {
    const LA = window.DraftLevelAssembly;
    const moved = LA.bandsFollowingTop(wall, Number(wall.topHeight) || 0, feet,
      LA.sillDropFt(drawing?.levelAssemblies, wall.levelId, LA.lowestStoreyId(drawing?.walls)));
    return moved === wall ? { topHeight: feet } : { topHeight: feet, finishBands: moved.finishBands };
  };
  const writeWallValue = (wall, key, v) => {
    if (key === 'topHeight' && Number.isFinite(Number(v)) && Array.isArray(drawing?.walls) && drawing.walls.includes(wall)) {
      Object.assign(wall, topWithBands(wall, Number(v)));
      return;
    }
    if (key === 'wallType') {
      wall.wallType = v.wallType;
      if (v.widthIn != null && (v.wallType === 'custom' || window.DraftWallTypes.isUserWallTypeId(v.wallType))) wall.widthIn = v.widthIn;
      else delete wall.widthIn;
      if (!window.DraftWallTypes.isUserWallTypeId(v.wallType)) delete wall.sliceFlip;
      substitutedWallTypes.delete(wall.id);
    } else if (key === 'offsetFt') writeOffset(wall, v);
    else wall[key] = v;
  };
  // One UNDO, and nothing at all if any wall would end with its top at or
  // under its base.
  const editWalls = (list, change) => {
    const edits = list.map(item => ({ item, before: { ...item } }));
    list.forEach(change);
    const F = window.DraftFormatters;
    const bad = list.find(item => Array.isArray(drawing?.walls) && drawing.walls.includes(item)
      && !((Number(item.topHeight) || 0) > (Number(item.baseHeight) || 0)));
    if (bad) {
      edits.forEach(({ item, before }) => {
        Object.keys(item).forEach(key => { if (!(key in before)) delete item[key]; });
        Object.assign(item, before);
      });
      return `A wall from ${F.formatArchitecturalInches((Number(bad.baseHeight) || 0) * 12)} to `
        + `${F.formatArchitecturalInches((Number(bad.topHeight) || 0) * 12)} is not a wall.`;
    }
    undoStack.push({ kind: 'props', edits });
    showStairFitNote(followStairLocks());
    markDirty();
    showSelectionProps();
    paint();
    return null;
  };
  // A MAIN change: every wall that follows MAIN takes it, and the assembly
  // keeps it.
  const setWallMain = (group, kin, key, v) => {
    const main = wallMainValue(group, kin, key);
    const followers = kin.filter(wall => !wallOwns(wall, key, main));
    return editWalls([group, ...followers], item => {
      if (item === group) {
        const ws = { ...(group.wallSettings || {}) };
        if (key === 'wallType') {
          ws.wallType = v.wallType;
          if (v.wallType === 'custom') ws.widthIn = v.widthIn; else delete ws.widthIn;
        } else ws[key] = v;
        group.wallSettings = ws;
        return;
      }
      writeWallValue(item, key, v);
    });
  };
  // This wall's own value, or (v null) back to MAIN.
  const setWallSpecial = (group, kin, wall, key, v) => {
    const main = wallMainValue(group, kin, key);
    return editWalls([wall], item => {
      setWallOwn(item, key, v != null);
      writeWallValue(item, key, v == null ? main : v);
    });
  };
  const wallSectionHead = (text, key) => {
    const head = document.createElement('div');
    head.className = 'props-title';
    head.dataset.wallSection = key;
    head.style.marginTop = '8px';
    head.style.paddingTop = '4px';
    head.style.borderTop = '1px solid currentColor';
    head.style.fontWeight = '600';
    head.textContent = text;
    return head;
  };
  const wallMainNode = (group, kin, lone, types) => {
    const WT = window.DraftWallTypes;
    const F = window.DraftFormatters;
    const ftIn = feet => F.formatArchitecturalInches(feet * 12);
    const wrap = document.createElement('div');
    wrap.dataset.wallMain = '';
    const say = refusal => { if (refusal) sayOnStrip(refusal); };
    const mains = Object.fromEntries(WALL_OWN_KEYS.map(key => [key, wallMainValue(group, kin, key)]));
    const specials = key => kin.filter(wall => wallOwns(wall, key, mains[key])).length;
    const tail = key => (specials(key) ? ` (${specials(key)} SPECIAL)` : '');
    const typeValue = (id, from) => (id === 'custom'
      ? { wallType: 'custom', widthIn: from?.wallType === 'custom' ? from.widthIn : WT.wallTypeOf(from).totalIn }
      : WT.isUserWallTypeId(id) ? { wallType: id, widthIn: WT.wallTypeOf({ wallType: id }).totalIn }
      : { wallType: id });
    const titled = (row, text) => { row.firstChild.textContent = text; return row; };

    wrap.append(wallSectionHead(`MAIN WALLS — ${group.name || 'ASSEMBLY'} (${kin.length} WALLS)`, 'main'));
    const mainType = mains.wallType;
    wrap.append(titled(dressTypeRow(propRow('TYPE', wallTypeChips(types), mainType?.wallType ?? null,
      id => (id === CREATE_WALL_TYPE_CHIP[0]
        ? pressCreateWallType(wallTypeKindFor(kin), type => say(setWallMain(group, kin, 'wallType', typeValue(type.id, mainType))))
        : say(setWallMain(group, kin, 'wallType', typeValue(id, mainType)))))), `TYPE${tail('wallType')}`));
    const mainMade = WT.isUserWallTypeId(mainType?.wallType)
      ? madeTypeRow(kin.filter(wall => wall.wallType === mainType.wallType)) : null;
    if (mainMade) wrap.append(mainMade);
    if (mainType?.wallType === 'custom') {
      wrap.append(wallWidthField('WIDTH', mainType.widthIn,
        inches => setWallMain(group, kin, 'wallType', { wallType: 'custom', widthIn: inches })));
    }
    [['baseHeight', 'BASE'], ['topHeight', 'TOP']].forEach(([key, label]) => {
      wrap.append(titled(propField(label, mains[key],
        feet => setWallMain(group, kin, key, feet), showSelectionProps), `${label}${tail(key)}`));
    });
    // TO MAIN FL for the walls that follow MAIN (a SPECIAL CASE height is its own).
    const followers = kin.filter(wall => ['baseHeight', 'topHeight']
      .every(key => mains[key] != null && Math.abs((Number(wall[key]) || 0) - mains[key]) < 1 / 192));
    const mainToMain = followers.length ? wallToMainFlNode(followers) : null;
    if (mainToMain) wrap.append(mainToMain);
    wrap.append(titled(wallOffsetField('OFFSET', mains.offsetFt,
      feet => setWallMain(group, kin, 'offsetFt', feet)), `OFFSET${tail('offsetFt')}`));
    if (!lone) {
      const note = document.createElement('div');
      note.className = 'sel-help';
      note.textContent = 'Click one wall of the assembly to give it its own TYPE, BASE, TOP or OFFSET (SPECIAL CASE).';
      wrap.append(note);
      return wrap;
    }

    wrap.append(wallSectionHead('THIS WALL (SPECIAL CASE)', 'special'));
    const ownsType = wallOwns(lone, 'wallType', mainType);
    const loneType = wallValue(lone, 'wallType');
    const typeRow = propRow('TYPE', [['main', 'MAIN'], ...wallTypeChips(types)],
      ownsType ? loneType.wallType : 'main',
      id => {
        if (id === 'main') { say(setWallSpecial(group, kin, lone, 'wallType', null)); return; }
        if (id === CREATE_WALL_TYPE_CHIP[0]) {
          pressCreateWallType(wallTypeKindFor([lone]), type => say(setWallSpecial(group, kin, lone, 'wallType', typeValue(type.id, loneType))));
          return;
        }
        const v = typeValue(id, loneType);
        // A GUARDRAIL BRINGS ITS 42" WITH IT, as the toggle always has --
        // and that height is this wall's own too.
        if (id === 'guardrail' && Number(lone.topHeight) !== GUARDRAIL_HEIGHT_FT) {
          say(editWalls([lone], item => {
            setWallOwn(item, 'wallType', true); writeWallValue(item, 'wallType', v);
            setWallOwn(item, 'topHeight', true); item.topHeight = GUARDRAIL_HEIGHT_FT;
          }));
          return;
        }
        say(setWallSpecial(group, kin, lone, 'wallType', v));
      });
    typeRow.dataset.propRow = 'special type';
    wrap.append(dressTypeRow(typeRow));
    const loneMade = ownsType ? madeTypeRow([lone]) : null;
    if (loneMade) { loneMade.dataset.propRow = 'special made type'; wrap.append(loneMade); }
    if (ownsType && loneType.wallType === 'custom') {
      const width = wallWidthField('WIDTH', loneType.widthIn,
        inches => setWallSpecial(group, kin, lone, 'wallType', { wallType: 'custom', widthIn: inches }));
      width.dataset.propRow = 'special width';
      wrap.append(width);
    }
    [['baseHeight', 'BASE'], ['topHeight', 'TOP'], ['offsetFt', 'OFFSET']].forEach(([key, label]) => {
      const own = wallOwns(lone, key, mains[key]);
      // OFFSET reads a bare number as inches (parseWallOffset); BASE and TOP
      // as feet, as every height box does.
      const isOffset = key === 'offsetFt';
      const fmt = feet => (isOffset ? offsetText(feet) : ftIn(feet));
      const row = document.createElement('div');
      row.dataset.propRow = `special ${label.toLowerCase()}`;
      const name = document.createElement('div');
      name.className = 'props-title';
      name.textContent = label;
      const line = document.createElement('div');
      line.style.display = 'flex';
      line.style.gap = '4px';
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'prop-field';
      input.dataset.wallOwnField = key;
      input.setAttribute('aria-label', `${label}, this wall`);
      input.value = own ? fmt(Number(lone[key]) || 0) : '';
      input.placeholder = `MAIN (${fmt(mains[key] ?? 0)})`;
      const apply = () => {
        const text = input.value.trim();
        if (!text || /^main$/i.test(text)) {
          if (own) say(setWallSpecial(group, kin, lone, key, null));
          else showSelectionProps();
          return;
        }
        if (own && text === fmt(Number(lone[key]) || 0)) return;
        const parsed = isOffset
          ? (got => (got.error ? { ok: false, error: got.error } : { ok: true, inches: got.inches }))(parseWallOffset(text))
          : F.parseArchitecturalLength(text);
        if (!parsed.ok) { sayOnStrip(parsed.error); showSelectionProps(); return; }
        say(setWallSpecial(group, kin, lone, key, parsed.inches / 12));
      };
      input.addEventListener('blur', apply);
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); input.blur(); }
      });
      line.append(input);
      if (own) {
        const back = document.createElement('button');
        back.type = 'button';
        back.className = 'sel-chip';
        back.dataset.wallOwnClear = key;
        back.textContent = '✕';
        back.title = 'Back to MAIN WALLS';
        back.addEventListener('click', () => say(setWallSpecial(group, kin, lone, key, null)));
        line.append(back);
      }
      row.append(name, line);
      wrap.append(row);
    });
    const loneToMain = wallToMainFlNode([lone]);
    if (loneToMain) { loneToMain.dataset.propRow = 'special to main fl'; wrap.append(loneToMain); }
    return wrap;
  };

  // ── TO MAIN FL (jb, 21 Dec 2026) ────────────────────────────────────────
  // BASE and TOP stay measured from the wall's own floor; under them, on
  // every floor but MAIN, the same two heights off MAIN FL 0'-0" -- "TO MAIN
  // FL (10'-3 7/8") bottom, (19'-5") top", negative in the basement. The
  // datum each wall is measured from is the one the elevations and 3D build
  // it on (cut-view stackWallSpanFt): a storey's floor top, the basement
  // slab top for a basement wall, the bottom of the pour for a foundation
  // wall. Garage walls stand on their own concrete and eave walls are typed
  // off MAIN FL already, so neither gets the line.
  const wallMainFlDatumFt = (wall, stack, env, cache) => {
    if (!wall || wall.hoodOf != null || wall.pony) return null;
    const CV = window.DraftCutView;
    if (CV.garageOfWall && CV.garageOfWall(wall, env, cache)) return null;
    const fdn = stack.foundation;
    if ((wall.view || 'plan') === 'foundation') return fdn ? fdn.wallBottom : null;
    if (Number(wall.levelId) === 1) return fdn && Number.isFinite(fdn.slabTop) ? fdn.slabTop : null;
    const storey = (stack.floors || []).find(level => Number(level.id) === Number(wall.levelId));
    return storey ? storey.floorTop : null;
  };
  const wallToMainFlNode = walls => {
    let stack = null;
    let env = null;
    try {
      const CV = window.DraftCutView;
      env = CV && CV.sectionLevelStack ? cutEnv() : null;
      stack = env ? CV.sectionLevelStack(env) : null;
    } catch (error) {
      stack = null;
    }
    if (!stack) return null;
    const cache = {};
    const spans = walls.map(wall => {
      const datum = wallMainFlDatumFt(wall, stack, env, cache);
      return datum == null ? null : {
        datum,
        base: datum + (Number(wall.baseHeight) || 0),
        top: datum + (Number(wall.topHeight) || 0),
      };
    });
    // Only where every picked wall has a datum, and not on MAIN FL itself,
    // where the two figures would only say BASE and TOP again.
    if (spans.some(span => !span) || spans.every(span => Math.abs(span.datum) < 1 / 192)) return null;
    const F = window.DraftFormatters;
    const agreed = key => (spans.every(span => Math.abs(span[key] - spans[0][key]) < 1 / 192)
      ? F.formatArchitecturalInches(spans[0][key] * 12) : 'VARIES');
    const row = document.createElement('div');
    row.dataset.propRow = 'to main fl';
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = 'TO MAIN FL';
    const value = document.createElement('div');
    value.className = 'prop-readout';
    value.dataset.wallToMainFl = '';
    value.textContent = `(${agreed('base')}) BOTTOM, (${agreed('top')}) TOP`;
    row.append(name, value);
    return row;
  };

  const wallPropsNode = walls => {
    const WT = window.DraftWallTypes;
    const F = window.DraftFormatters;
    const ftIn = feet => F.formatArchitecturalInches(feet * 12);
    const box = document.createElement('div');

    // THE TYPES ON OFFER ARE THE CONTEXT'S, not the whole table. Foundation
    // assemblies and framed ones are disjoint lists (contextWallTypes), so
    // offering an 8" pour for a wall on the main floor is not a near miss, it
    // is a wall of the wrong kind. Read off the WALLS rather than the active
    // view, because the walls are what is being changed; a selection spanning
    // two views agrees on nothing and gets the whole table.
    const view = agreedOn(walls, wall => wall.view || 'plan');
    const types = contextWallTypes(view);

    // ── KIND FIRST: FULL WALL / PONY WALL / GUARDRAIL / HANDRAIL / MANUAL ──
    // (model/27). At the top so it is found, and for walls of a MAIN WALLS
    // group too (jb, 2 Dec 2026: "in OBJ PROP can i change a regular wall to
    // a HANDRAIL wall?" -- with two of the group's walls picked it was not
    // offered at all).
    box.append(...(window.ModelPonyWalls?.panelNodes(walls) || []));

    // ── ONE ASSEMBLY: MAIN WALLS + THIS WALL (SPECIAL CASE) ──────────────
    // jb, 15 Nov 2026 -- the roof's MAIN ROOF / SPECIAL CASE idea, per
    // assembly. See wallMainNode.
    const owner = groupOf({ type: 'wall', item: walls[0] });
    const kin = owner ? itemsOfGroup(owner).filter(e => e.type === 'wall').map(e => e.item) : [];
    if (kin.length > 1 && walls.every(wall => kin.includes(wall))) {
      const lone = walls.length === 1 ? walls[0]
        : (wallPicked && walls.includes(wallPicked) ? wallPicked : null);
      box.append(wallMainNode(owner, kin, lone, types));
      box.append(wallSectionHead(lone ? 'WALL SIDE (THIS WALL)' : 'WALL SIDE (ALL PICKED)', 'side'));
      const sideOf = lone ? [lone] : walls;
      box.append(propRow('WALL SIDE', REF_LINES,
        agreedOn(sideOf, wall => wall.refLine || 'center'),
        id => applyToWalls(sideOf, { refLine: id })));
      return box;
    }

    box.append(dressTypeRow(propRow('TYPE', wallTypeChips(types),
      agreedOn(walls, wall => wall.wallType || 'stud_2x6'),
      id => (id === CREATE_WALL_TYPE_CHIP[0]
        ? pressCreateWallType(wallTypeKindFor(walls), type => applyToWalls(walls, wallTypePatch(walls, type.id)))
        : applyToWalls(walls, wallTypePatch(walls, id))))));
    const made = madeTypeRow(walls);
    if (made) box.append(made);
    // CUSTOM WIDTH: the width box, only while every wall in hand is one.
    if (walls.every(wall => WT.isCustomWidthWall(wall))) {
      box.append(wallWidthField('WIDTH', agreedOn(walls, wall => WT.wallTypeOf(wall).totalIn), inches => {
        applyToWalls(walls, { wallType: 'custom', widthIn: inches });
        return null;
      }));
    }

    box.append(propRow('WALL SIDE', REF_LINES,
      agreedOn(walls, wall => wall.refLine || 'center'),
      id => applyToWalls(walls, { refLine: id })));
    box.append(wallOffsetField('OFFSET', agreedOn(walls, wall => window.DraftWallTypes.wallOffsetFt(wall)), feet => {
      applyToWalls(walls, { offsetFt: feet });
      return null;
    }));

    // A WALL STANDS ON ITS BASE. Refused per wall rather than against the
    // agreed pair, because a selection whose tops differ has no agreed pair
    // to check and would accept a base above one of them.
    const height = (which, label) => propField(label,
      agreedOn(walls, wall => Number(which === 'base' ? wall.baseHeight : wall.topHeight) || 0),
      feet => {
        const bad = walls.find(wall => {
          const base = which === 'base' ? feet : Number(wall.baseHeight) || 0;
          const top = which === 'base' ? Number(wall.topHeight) || 0 : feet;
          return !(top > base);
        });
        if (bad) {
          return `A wall from ${ftIn(which === 'base' ? feet : Number(bad.baseHeight) || 0)} `
            + `to ${ftIn(which === 'base' ? Number(bad.topHeight) || 0 : feet)} is not a wall.`;
        }
        if (which === 'base') applyToWalls(walls, { baseHeight: feet });
        // A siding band at the old top goes to the new one, same UNDO.
        else applyToWalls(walls, wall => topWithBands(wall, feet));
        return null;
      }, showSelectionProps);
    // A PONY WALL'S HEIGHTS ARE ITS OWN ROWS (model/27): the stair sets its
    // base and top, so BASE and TOP would edit numbers nothing draws from.
    if (!walls.every(wall => wall.pony)) {
      box.append(height('base', 'BASE'), height('top', 'TOP'));
      const toMain = wallToMainFlNode(walls);
      if (toMain) box.append(toMain);
    }
    // STEPPED FOUNDATION (jb, 21 Dec 2026; model/39-fdn-steps.js): STEP
    // LINES on a foundation wall, TOP DOWN / BOTTOM DOWN on a stepped piece.
    box.append(...(window.ModelFdnSteps?.panelNodes(walls) || []));
    // A SUITE'S HEIGHT IS SET WHERE IT IS PLACED, and PROPERTIES says so over
    // the stand-in it is drawn at (Movie, 20 Oct).
    const standIn = drawing?.suiteKind && walls.every(wall => Number(wall.levelId) < 0)
      ? SUITE_STAND_IN_FT[drawing.suiteKind] : null;
    if (standIn != null) {
      const note = document.createElement('div');
      note.className = 'sel-help';
      note.dataset.suiteHeightNote = '';
      note.textContent = `HEIGHT — SET WHEN PLACED: the suite fits the floor-to-ceiling height `
        + `of the floor it stands on (${ftIn(standIn)} shown here).`;
      box.append(note);
    }

    // ── GUARDRAIL ─────────────────────────────────────────────────────────
    //
    // Movie, 20 Sep, refining his own earlier "lets consider a 'RAIL' a wall
    // type": "RAIL will be an option for WALL properties it will be toggle
    // you can select turn on or off, and if you turn it on the height will
    // be adjusted to what you input in that part (rail section) of the
    // properties area", and "properties area for WALL". Then the name, same
    // day: "GUARDRAIL (typical 42" height) / to be not confused with
    // HANDRAIL which would be 3' height an accompany min one side of a
    // staircase".
    //
    // THE TOGGLE IS THE VERB; THE WALL TYPE IS THE RECORD. `wallType ===
    // 'guardrail'` is what makes a wall one -- a single stored fact, no key
    // of its own, nothing that can disagree with itself. A `rail: true` beside a
    // type would be two ways to say one thing, which is the drift this file
    // has paid for repeatedly; the toggle simply READS the type it already
    // writes, and the TYPE row above shows the same answer.
    //
    // TURNING IT OFF RETURNS THE WALL TO ITS CONTEXT'S DEFAULT rather than
    // to whatever it was before. Remembering the old type would be a second
    // stored fact for the sake of one undo, and Ctrl+Z is the page's answer
    // to that.
    const isRail = wall => (wall.wallType || '') === 'guardrail';
    const railOn = agreedOn(walls, isRail);
    box.append(propRow('GUARDRAIL', [['on', 'ON'], ['off', 'OFF']],
      railOn === null ? null : (railOn ? 'on' : 'off'),
      id => {
        if (id === 'off') {
          applyToWalls(walls, { wallType: contextWallType(view || 'plan') });
          return;
        }
        // THE HEIGHT COMES WITH IT. A wall switched to a guardrail and left
        // at nine feet is a nine-foot railing, which is not a thing -- so
        // the first switch brings 42" with it and the field below is how it
        // is changed. A wall already at that height keeps the number it has.
        applyToWalls(walls, { wallType: 'guardrail',
          ...(walls.every(wall => Number(wall.topHeight) === GUARDRAIL_HEIGHT_FT)
            ? {} : { topHeight: GUARDRAIL_HEIGHT_FT }) });
      }));

    // ONLY WHILE IT IS ON, because a guardrail height on a wall that is not
    // one is a field that edits something else under another name -- it
    // would be the TOP row again, wearing a word that does not apply.
    if (railOn) {
      box.append(propField('GUARDRAIL HEIGHT',
        agreedOn(walls, wall => Number(wall.topHeight) || 0),
        feet => {
          if (!(feet > 0)) return 'A guardrail needs a height greater than zero.';
          applyToWalls(walls, { topHeight: feet });
          return null;
        }, showSelectionProps));
    }
    // PONY WALL (jb, 2 Dec 2026), model/27: ON/OFF, and its top AUTO or MANUAL.
    box.append(...finishSettingsNodes(walls));
    return box;
  };

  // ── FINISH THICKNESS & TEXTURE (jb, 27 Nov 2026) ──────────────────────
  //
  // "add a section in the OBJ PROP to allow the user to change the thickness
  // and texture". The finishes the picked walls wear (as EXT. FINISH laid
  // them), each with its thickness and texture sizes -- the section EXT.
  // FINISH shows for the same wall (finish-settings-panel.js), writing the
  // same record. Laying a finish on a wall is still EXT. FINISH's job (jb,
  // 26 Nov: no finish editing on MODEL yet); this is the material's own
  // numbers, for the whole house. One 'props' step, so UNDO puts it back.
  const finishSettingsNodes = walls => {
    const P = window.DraftFinishSettingsPanel;
    const WT = window.DraftWallTypes;
    if (!P || !WT || !WT.finishesOnWall || !drawing) return [];
    const ids = [];
    walls.forEach(wall => {
      WT.finishesOnWall(wall).forEach(id => ids.push(id));
      if (wall.gableFinish) ids.push(wall.gableFinish);
      if (wall.heelFinish) ids.push(wall.heelFinish);
    });
    return [P.node({
      ids,
      settings: drawing.finishSettings || null,
      titleClass: 'props-title',
      inputClass: 'roof-field',
      buttonClass: 'sel-chip',
      say: text => sayOnStrip(text),
      onChange: (id, record) => {
        if (!drawing.finishSettings || typeof drawing.finishSettings !== 'object') {
          if (!record) return;
          drawing.finishSettings = {};
        }
        const before = { ...drawing.finishSettings };
        P.store(drawing, id, record);
        undoStack.push({ kind: 'props', edits: [{ item: drawing.finishSettings, before }] });
        markDirty();
        showSelectionProps();
        renderObjProp();
        paint();
      },
    })];
  };

  // ── FENESTRATION PROPERTIES ───────────────────────────────────────────
  //
  // Movie, 18 Sep, on the bungalow's windows and doors: he wanted them so he
  // could "change them if i need to afterwards". Stage 1 drew them, stage 2
  // placed, picked and slid them, and the parity row has said since: "Also
  // absent: typing a width, sill or head -- the properties panel STATES all
  // three so they are not discovered by placing one." This is that row.
  //
  // A WIDTH CHANGE IS A PLACEMENT AGAIN. An opening has to fit its wall with
  // bearing either side, and the rule for that is clampOpeningToWall --
  // already the rule a press follows. Re-asking it with the new width slides
  // the opening if it must and refuses when the wall cannot carry it at all,
  // which is the same two answers, in the same words, as placing one.
  const openingHostWall = opening =>
    openingWallsHere().find(wall => wall.id === opening.wallId) || null;

  // BOTH PROPERTY BOXES, after an opening's edit (jb, 28 Nov 2026: picked
  // EXT – SIDELIGHT in OBJ / PROP and no SIDELIGHT or LIGHT WIDTH came up --
  // only the left PROPERTIES box was rebuilt, so the floating card kept the
  // rows of the door it was before).
  // ── LEFT AND RIGHT, AS SEEN FROM OUTSIDE (jb, 11 Dec 2026) ───────────
  //
  // A sloped window's LEFT and RIGHT SHOULDER are named the way E1-E4 show
  // it: standing outside, looking at the wall. Which jamb that is comes off
  // the house outline (fen-labels exteriorNormalAt, the plan tag's own
  // answer); a wall with no outline steps away from the level's middle. An
  // interior wall with neither reads from the wall's start.
  const openingLeftEnd = opening => {
    const FL = window.DraftFenLabels;
    const wall = openingHostWall(opening);
    if (!wall || !FL || !FL.outsideLeftEnd) return 'start';
    let outline = null;
    try { outline = houseOutlineOn(opening.levelId); } catch (e) { outline = null; }
    return FL.outsideLeftEnd(wall, opening.offset, outline, openingWallsHere());
  };
  const refreshOpeningProps = () => {
    showSelectionProps();
    if (typeof renderObjProp === 'function') renderObjProp();
  };
  const openingPropsNode = openings => {
    const F = window.DraftFormatters;
    const G = window.DraftGeometry2D;
    const box = document.createElement('div');
    const typeOf = opening => (opening.type === 'door' ? 'door' : 'window');

    box.append(propRow('OPENING', OPENING_TYPES,
      agreedOn(openings, typeOf),
      id => {
        // A DOOR'S SILL IS ZERO BY CONSTRUCTION -- it stands on the floor --
        // which is the old page's rule at the point of writing the record
        // rather than a second number kept beside the first. So the switch
        // carries it, and the SILL row below goes away with it.
        //
        // AND A DOOR MADE A WINDOW GETS A WINDOW'S SILL (jb, 2 Dec 2026). It
        // used to keep the door's 0", so the tag read the whole door -- a
        // D36 became W 36 X 80 -- and the elevation, which then took 0" as
        // "unset", drew it at 3'-0". The head stays where the door's was and
        // the window is the app's own default height under it.
        const G2 = window.DraftGeometry2D;
        const windowTallFt = G2.DEFAULT_OPENING_HEAD_FT - G2.DEFAULT_WINDOW_SILL_FT;
        applyToOpenings(openings, opening => ({
          type: id, layer: id === 'door' ? 'A-DOOR' : 'A-GLAZ',
          ...(id === 'door' ? { sillHeight: 0 } : {}),
          ...(id === 'window' && opening.type === 'door'
            ? { sillHeight: Number(Math.max(0, (Number(opening.headHeight) || 0) - windowTallFt).toFixed(4)) }
            : {}),
        }));
      }));

    // ── AND SWITCHING ONE CHANGES ITS PANES, NOT ITS SIZE ──────────────────
    //
    // Movie, 22 Sep, asked whether picking DOUBLE CASEMENT should resize the
    // window it is picked on: *"no size should stay the same (they can change
    // it)"* -- and separately, for a window being placed, *"ya lets make that
    // size default for that type"*. Both, and they are only both true if a
    // size is a DEFAULT the type carries in rather than a rule it enforces
    // afterwards. So the tool panel loads 5'-6" x 3'-0" when a double is
    // picked to place; this row does not, because by here the drafter has a
    // window on the drawing and its width may be one he typed.
    //
    // It is the 7'-0" head ruling a third time: what moves is what nobody
    // chose, and nothing here was nobody's.
    if (agreedOn(openings, typeOf) === 'window') {
      box.append(propRow('CASEMENT', CASEMENT_CHIPS,
        agreedOn(openings, o => (CASEMENT_CHIPS.some(([id]) => id === o.casement) ? o.casement : 'single')),
        id => applyToOpenings(openings, () => ({ casement: id }))));
    }

    // A NEW WIDTH, CLAMPED TO EACH OPENING'S OWN WALL -- the WIDTH field's
    // rule, shared with the DOOR list and the GARDEN fields so all three
    // refuse a width the wall cannot carry the same way. `extra` adds to each
    // opening's patch (a type, a style, a head).
    const resizeOpenings = (feet, extra = () => ({})) => {
      if (!(feet > 0)) return 'An opening needs a width greater than zero.';
      const refused = [];
      const clamped = new Map();
      openings.forEach(opening => {
        const wall = openingHostWall(opening);
        if (!wall) { refused.push(opening); return; }
        const fit = G.clampOpeningToWall(wall, Number(opening.offset) || 0, feet,
          { walls: walls(), thicknessFt: openingThicknessFt() });
        if (!fit) { refused.push(opening); return; }
        clamped.set(opening, fit.offset);
      });
      if (refused.length) {
        const wall = openingHostWall(refused[0]);
        const said = `TOO BIG — that wall is too short to carry a ${sizeText(feet)} opening.`
          + (wall ? widestSaid(wall, sizeText) : '');
        brushWarn(said, { opening: refused[0] });
        return said;
      }
      applyToOpenings(openings, opening =>
        ({ width: feet, offset: clamped.get(opening), ...extra(opening) }));
      return null;
    };

    // ── THE DOOR: WHICH ONE, AND WHICH WAY IT OPENS (Movie, 1 Oct) ─────────
    //
    // The size rule is his: a new STYLE keeps the door's size, a new TYPE
    // takes the type's default -- so EXT TYP. to EXT FRENCH stays 36", and
    // EXT to INT goes to 30". Into or out of a garage door is a new type,
    // and the head goes with the size.
    if (agreedOn(openings, typeOf) === 'door') {
      const entryOf = o => G.doorCatalogEntry(o)?.id || null;
      const sameLook = (a, b) => !!a && !!b && JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
      const lookFor = (opening, next) => {
        if (next.look) return { look: { ...next.look } };
        const was = G.doorCatalogEntry(opening);
        return was && was.look && sameLook(opening.look, was.look) ? { look: undefined } : {};
      };
      const current = agreedOn(openings, entryOf);
      box.append(propSelect('DOOR', G.DOOR_CATALOG.map(e => [e.id, e.label]), current, id => {
        const next = G.DOOR_CATALOG.find(e => e.id === id);
        if (!next) return;
        const kind = opening => (next.type === 'garage'
          ? { garage: true, doorType: 'garage', doorStyle: 'overhead' }
          : { garage: false, doorType: next.type, doorStyle: next.style, doorLeaf: next.leaf || null,
            // An OPENING keeps its head; any other door has none.
            archHead: next.style === 'opening' && opening.archHead === 'round' ? 'round' : undefined,
            oppositeSwing: next.oppositeSwing === true ? true : undefined,
            // A door that comes in its own colours (the SLATE HALF GLASS) wears
            // them; picked away to one that does not, an untouched copy goes.
            ...lookFor(opening, next),
            ...(next.style === 'garden' ? { gardenWindowWidth: null } : {}) });
        const typeChanges = openings.some(o => G.doorCatalogEntry(o)?.type !== next.type);
        // INTO A SIDELIGHT, THE LEAF KEEPS ITS WIDTH (jb, 28 Nov 2026: a 3'-0"
        // door turned SIDELIGHT came out D22/14): the light is added beside
        // it, so a 36" door becomes 36" + 14".
        if (!typeChanges && next.style === 'sidelight' && openings.length === 1
          && openings[0].doorStyle !== 'sidelight') {
          const light = G.SIDELIGHT_DEFAULT_FT;
          const refusal = resizeOpenings((Number(openings[0].width) || 3) + light,
            o => ({ ...kind(o), sidelightSides: 'latch', sidelightWidth: light }));
          if (refusal) sayOnStrip(refusal);
          return;
        }
        if (!typeChanges) { applyToOpenings(openings, kind); return; }
        const head = next.defaultHeightFt || G.DEFAULT_OPENING_HEAD_FT;
        const refusal = resizeOpenings(next.defaultFt, o => ({ ...kind(o), headHeight: head }));
        if (refusal) sayOnStrip(refusal);
      }));
      if (openings.length === 1 && openings[0].doorStyle === 'garden') {
        const only = openings[0];
        const split = G.gardenSplitFt(only);
        box.append(propField('DOOR WIDTH', split.doorFt, feet => {
          if (!(feet > 0)) return 'The door needs a width greater than zero.';
          return resizeOpenings(feet + split.windowFt, () => ({ gardenWindowWidth: split.windowFt }));
        }, refreshOpeningProps, { inches: true }));
        box.append(propField('WINDOW WIDTH', split.windowFt, feet => {
          if (!(feet > 0)) return 'The window needs a width greater than zero.';
          return resizeOpenings(split.doorFt + feet, () => ({ gardenWindowWidth: feet }));
        }, refreshOpeningProps, { inches: true }));
      }
      // A SIDELIGHT'S SIDES AND ITS LIGHT (Movie, 24 Oct: "One or two,
      // picked", "36" door + 14" light"). The leaf keeps its width: a light
      // added or taken away widens or narrows the unit by its own width.
      if (openings.length === 1 && openings[0].doorStyle === 'sidelight') {
        const only = openings[0];
        const p = G.sidelightPanelsFt(only);
        const count = sides => (sides === 'both' ? 2 : 1);
        box.append(propSelect('SIDELIGHT', [['latch', 'LATCH SIDE'], ['hinge', 'HINGE SIDE'], ['both', 'BOTH SIDES']],
          p.sides, sides => {
            const refusal = resizeOpenings(p.doorFt + count(sides) * p.lightFt,
              () => ({ sidelightSides: sides, sidelightWidth: p.lightFt }));
            if (refusal) sayOnStrip(refusal);
          }));
        box.append(propField('DOOR WIDTH', p.doorFt, feet => {
          if (!(feet >= 1)) return 'The door needs a width of a foot or more.';
          return resizeOpenings(feet + count(p.sides) * p.lightFt, () => ({ sidelightWidth: p.lightFt, sidelightSides: p.sides }));
        }, refreshOpeningProps, { inches: true }));
        box.append(propField('LIGHT WIDTH', p.lightFt, feet => {
          if (!(feet > 0)) return 'The light needs a width greater than zero.';
          return resizeOpenings(p.doorFt + count(p.sides) * feet, () => ({ sidelightWidth: feet, sidelightSides: p.sides }));
        }, refreshOpeningProps, { inches: true }));
      }
      // AN OPENING'S HEAD (jb, 8 Dec 2026: "SQUARE arch, rounded arch").
      // ROUNDED is a half round, flatter on a wide opening (geometry-2d
      // openingArchRiseFt); the HEIGHT is its crown either way.
      if (openings.every(o => o.garage !== true && o.doorStyle === 'opening')) {
        box.append(propRow('ARCH', [['square', 'SQUARE'], ['round', 'ROUNDED']],
          agreedOn(openings, o => (o.archHead === 'round' ? 'round' : 'square')),
          id => applyToOpenings(openings, () => ({ archHead: id === 'round' ? 'round' : undefined }))));
      }
      // An OPENING has no leaf to hinge or swing.
      if (openings.every(o => o.garage !== true) && !openings.every(o => o.doorStyle === 'opening')) {
        box.append(doorHandRow(
          openings.every(o => o.hingeFlip === true),
          openings.every(o => o.swingFlip === true),
          which => applyToOpenings(openings, o => (which === 'hinge'
            ? { hingeFlip: o.hingeFlip !== true } : { swingFlip: o.swingFlip !== true }))));
        // 2D OPEN ANGLE (jb, 1 Dec 2026: "default 90 as they are" but
        // "allow to go down to 0 closed", and "lets go 175 fully open"). How
        // far the leaf is drawn open on plan; only doors that swing have one.
        const DF = window.DraftDrawingFormat;
        const SWINGS = ['single', 'french', 'garden', 'sidelight'];
        if (DF && DF.doorOpenAngleDeg && openings.every(o => SWINGS.includes(o.doorStyle || 'single'))) {
          const angle = agreedOn(openings, o => DF.doorOpenAngleDeg(o.openAngle));
          const row = document.createElement('div');
          row.dataset.propRow = '2d open angle';
          const name = document.createElement('div');
          name.className = 'props-title';
          name.textContent = '2D OPEN ANGLE';
          const input = document.createElement('input');
          input.type = 'text';
          input.className = 'prop-field';
          input.dataset.propField = '2d open angle';
          input.setAttribute('aria-label', '2D OPEN ANGLE');
          input.value = angle == null ? '' : `${angle}°`;
          if (angle == null) input.placeholder = '\u2014';
          const apply = () => {
            const text = input.value.trim().replace(/°|deg(rees)?/gi, '').trim();
            if (angle == null && !text) return;
            const n = Number(text);
            if (!text || !Number.isFinite(n) || n < 0 || n > DF.DOOR_OPEN_ANGLE_MAX) {
              sayOnStrip(`2D OPEN ANGLE is 0 (shut) to ${DF.DOOR_OPEN_ANGLE_MAX} (fully open); 90 is square to the wall.`);
              input.value = angle == null ? '' : `${angle}°`;
              return;
            }
            const deg = Math.round(n * 10) / 10;
            if (deg === angle) { input.value = `${deg}°`; return; }
            applyToOpenings(openings, () => ({
              openAngle: deg === DF.DOOR_OPEN_ANGLE_DEFAULT ? undefined : deg }));
          };
          input.addEventListener('blur', apply);
          input.addEventListener('keydown', event => {
            if (event.key === 'Enter') { event.preventDefault(); input.blur(); }
          });
          row.append(name, input);
          box.append(row);
        }
        // FROM FLOOR (jb, 1 Dec 2026, the side door over a dropped landing:
        // "the door needs to be down 14"" -- "default at floor level but can
        // move up and down"). The whole door moves, its head with it; minus
        // is down. Elevations, sections and 3D all stand it there.
        if (DF && DF.doorFromFloorFt) {
          const MAX = DF.DOOR_FROM_FLOOR_MAX_FT || 4;
          box.append(propField('FROM FLOOR', agreedOn(openings, o => DF.doorFromFloorFt(o)), feet => {
            if (!(Math.abs(feet) <= MAX + 1e-9)) {
              return `FROM FLOOR goes ${sizeText(MAX)} down (-) or up at most; 0 is on the floor.`;
            }
            applyToOpenings(openings, () => ({ fromFloor: Math.abs(feet) < 1 / 96 ? undefined : feet }));
            return null;
          }, refreshOpeningProps, { inches: true }));
        }
        // SHOW HEIGHT (Movie, 24 Oct: "doors only mark WIDTH, but allow them
        // to add X 80"): the mark says the height on this door even at the
        // standard 80". Off the height is said only when it is not 80".
        const shown = openings.every(o => o.showHeight === true);
        const row = document.createElement('div');
        row.dataset.propRow = 'show-height';
        const chips = document.createElement('div');
        chips.className = 'chip-row';
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'sel-chip';
        chip.dataset.doorShowHeight = '';
        chip.textContent = 'SHOW HEIGHT';
        chip.setAttribute('aria-pressed', String(shown));
        chip.addEventListener('click', () => applyToOpenings(openings, () => ({ showHeight: shown ? null : true })));
        chips.append(chip);
        row.append(chips);
        box.append(row);
      }
    }

    // ── A SLOPED TOP (jb, 11 Dec 2026) ──────────────────────────────────
    //
    // "OBJ PROP that allows the left and right 'shoulder' of window to have
    // different heights ... choose the slope as the roof slopes (5/12 4/12
    // 8/12 etc.) and allow the slope to LOCK and unlock so the user can
    // adjust one side height and the other will move automatically, or the
    // user can just pick both shoulder heights and the x/12 measurement will
    // be displayed (might end up being a decimal point in this case)".
    // Stored as geometry-2d windowRakeOf says: headHeight the high shoulder,
    // rakeLow the low one, rakeLowEnd which jamb along the wall is low.
    const allWindows = agreedOn(openings, typeOf) === 'window';
    const rakeOf = o => G.windowRakeOf(o);
    const allSloped = allWindows && openings.every(o => rakeOf(o));
    // The shoulders by the side seen from outside.
    const shouldersLR = o => {
      const s = G.windowShouldersFt(o);
      return openingLeftEnd(o) === 'start' ? { left: s.start, right: s.end } : { left: s.end, right: s.start };
    };
    const shoulderPatch = (o, left, right) => {
      const leftEnd = openingLeftEnd(o);
      const rightEnd = leftEnd === 'start' ? 'end' : 'start';
      const was = rakeOf(o);
      const lowEnd = Math.abs(left - right) < 1e-6 ? (was ? was.lowEnd : leftEnd) : left < right ? leftEnd : rightEnd;
      return { headHeight: Number(Math.max(left, right).toFixed(4)),
        rakeLow: Number(Math.min(left, right).toFixed(4)), rakeLowEnd: lowEnd };
    };
    // A shoulder must stand clear of the sill.
    const SHOULDER_CLEAR_FT = 1 / 12;
    const tooLow = (o, ft) => ft < (Number(o.sillHeight) || 0) + SHOULDER_CLEAR_FT - 1e-9;
    if (allWindows) {
      box.append(propRow('TOP', [['flat', 'FLAT'], ['sloped', 'SLOPED']],
        agreedOn(openings, o => (rakeOf(o) ? 'sloped' : 'flat')),
        id => applyToOpenings(openings, o => {
          if (id === 'flat') return { rakeLow: undefined, rakeLowEnd: undefined, rakeLock: undefined };
          if (rakeOf(o)) return {};
          // SLOPED starts at 4/12, the head where it was as the high
          // shoulder, rising to the RIGHT as seen from outside, LOCKED.
          const head = Number(o.headHeight) || 0, sill = Number(o.sillHeight) || 0;
          const low = Math.max(head - (Number(o.width) || 0) * 4 / 12, sill + Math.min(1, (head - sill) / 2));
          const leftEnd = openingLeftEnd(o);
          return { rakeLow: Number(low.toFixed(4)), rakeLowEnd: leftEnd, rakeLock: true };
        })));
    }
    if (allSloped) {
      const pitchNow = agreedOn(openings, o => Number(rakeOf(o).pitch.toFixed(4)));
      const locked = openings.every(o => o.rakeLock === true);
      // A SHOULDER: locked, the other one moves by the same rise; unlocked,
      // it stays and the slope is what the two make.
      const shoulderRow = side => propField(`${side.toUpperCase()} SHOULDER`,
        agreedOn(openings, o => Number(shouldersLR(o)[side].toFixed(4))),
        feet => {
          const patches = new Map();
          for (const o of openings) {
            const now = shouldersLR(o);
            const other = side === 'left' ? 'right' : 'left';
            const next = { ...now, [side]: feet };
            if (o.rakeLock === true) next[other] = feet + (now[other] - now[side]);
            const bad = [next.left, next.right].find(ft => tooLow(o, ft));
            if (bad != null) {
              return `A shoulder at ${sizeText(bad)} is not above the sill at ${sizeText(Number(o.sillHeight) || 0)}.`;
            }
            patches.set(o, shoulderPatch(o, next.left, next.right));
          }
          applyToOpenings(openings, o => patches.get(o));
          return null;
        }, refreshOpeningProps, { inches: true });
      box.append(shoulderRow('left'), shoulderRow('right'));
      // THE SLOPE, x/12: typed (a decimal is fine) or picked off the roof
      // list. The LOW shoulder stays put and the high one moves.
      const setPitch = p => {
        if (!(p >= 0) || !(p <= 48)) return 'SLOPE is a rise in 12, 0 to 48 -- type 5 or 5/12.';
        applyToOpenings(openings, o => {
          const r = rakeOf(o);
          const rise = (Number(o.width) || 0) * p / 12;
          return { headHeight: Number((r.lowFt + rise).toFixed(4)), rakeLow: Number(r.lowFt.toFixed(4)) };
        });
        return null;
      };
      const row = document.createElement('div');
      row.dataset.propRow = 'slope';
      const name = document.createElement('div');
      name.className = 'props-title';
      name.textContent = 'SLOPE';
      const line = document.createElement('div');
      line.className = 'chip-row';
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'prop-field';
      input.dataset.propField = 'slope';
      input.setAttribute('aria-label', 'SLOPE');
      const shownPitch = pitchNow == null ? '' : G.pitchText(pitchNow);
      input.value = shownPitch;
      if (pitchNow == null) input.placeholder = '—';
      input.addEventListener('blur', () => {
        const text = input.value.trim();
        if (text === shownPitch || (!text && pitchNow == null)) return;
        const m = text.match(/^(\d+(?:\.\d+)?)\s*(?:\/\s*12)?$/);
        const refusal = m ? setPitch(Number(m[1])) : 'SLOPE is a rise in 12 -- type 5 or 5/12.';
        if (refusal) { sayOnStrip(refusal); input.value = shownPitch; }
      });
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); input.blur(); }
      });
      const pick = document.createElement('select');
      pick.className = 'prop-field';
      pick.dataset.propSelect = 'slope pick';
      pick.setAttribute('aria-label', 'SLOPE PICK');
      [['', 'PICK'], ...G.WINDOW_RAKE_PITCHES.map(p => [String(p), `${p}/12`])].forEach(([id, face]) => {
        const option = document.createElement('option');
        option.value = id;
        option.textContent = face;
        pick.append(option);
      });
      pick.addEventListener('change', () => {
        if (!pick.value) return;
        const refusal = setPitch(Number(pick.value));
        if (refusal) sayOnStrip(refusal);
      });
      // LOCK: one shoulder moves the other, and a new WIDTH keeps the slope.
      const lock = document.createElement('button');
      lock.type = 'button';
      lock.className = 'sel-chip';
      lock.dataset.rakeLock = '';
      lock.textContent = locked ? 'LOCKED' : 'LOCK';
      lock.setAttribute('aria-pressed', String(locked));
      lock.addEventListener('click', () => applyToOpenings(openings, () => ({ rakeLock: locked ? undefined : true })));
      // One line: the slope, the roof's picks beside it, then LOCK.
      line.className = '';
      line.style.cssText = 'display:flex;gap:4px;align-items:center;';
      input.style.cssText = 'width:72px;flex:0 0 72px;';
      pick.style.cssText = 'flex:1 1 auto;min-width:0;width:auto;';
      line.append(input, pick, lock);
      row.append(name, line);
      box.append(row);
    }

    // A LOCKED SLOPE HOLDS THROUGH A NEW WIDTH: the low shoulder stays, the
    // high one moves. Unlocked, both shoulders stay and the slope changes.
    const keepSlope = (o, feet) => {
      const r = rakeOf(o);
      if (!r || o.rakeLock !== true) return {};
      return { headHeight: Number((r.lowFt + feet * r.pitch / 12).toFixed(4)) };
    };
    box.append(propField('WIDTH', agreedOn(openings, o => Number(o.width) || 0),
      feet => resizeOpenings(feet, o => keepSlope(o, feet)), refreshOpeningProps, { inches: true }));

    // HEIGHT BESIDE WIDTH (jb, 2 Dec 2026: "can we have WIDTH (already have
    // it) and HEIGHT (where the window will change based on the header the
    // bottom will move. (same for doors i guess too)"). Head minus sill, kept
    // in step with the two rows below. A WINDOW keeps its head and moves its
    // sill, the tag's own rule; a DOOR stands on its floor, so its bottom
    // cannot move and the height moves its head instead.
    box.append(propField('HEIGHT',
      agreedOn(openings, o => Number(((Number(o.headHeight) || 0) - (Number(o.sillHeight) || 0)).toFixed(4))),
      feet => {
        if (!(feet > 0)) return 'A height has to be more than nothing.';
        const sinks = openings.find(o => typeOf(o) === 'window' && (Number(o.headHeight) || 0) - feet < -1e-6);
        if (sinks) {
          return `${sizeText(feet)} tall would put the sill through the floor under the head at `
            + `${sizeText(Number(sinks.headHeight) || 0)}.`;
        }
        // A SLOPED window's height is its tall side; its low shoulder has to
        // stay above the sill that moves.
        const squeezed = openings.find(o => rakeOf(o) && rakeOf(o).lowFt < (Number(o.headHeight) || 0) - feet + SHOULDER_CLEAR_FT - 1e-9);
        if (squeezed) {
          return `${sizeText(feet)} tall would put the sill above the low shoulder at ${sizeText(rakeOf(squeezed).lowFt)}.`;
        }
        applyToOpenings(openings, o => (typeOf(o) === 'window'
          ? { sillHeight: Number(Math.max(0, (Number(o.headHeight) || 0) - feet).toFixed(4)) }
          : { headHeight: Number(((Number(o.sillHeight) || 0) + feet).toFixed(4)) }));
        return null;
      }, refreshOpeningProps, { inches: true }));

    // ONLY A WINDOW HAS ONE, for the reason above. A sill row on a door
    // would edit a number the record writes as zero whatever it said.
    if (agreedOn(openings, typeOf) === 'window') {
      box.append(propField('SILL', agreedOn(openings, o => Number(o.sillHeight) || 0),
        feet => {
          const pinched = openings.find(o => rakeOf(o) && feet > rakeOf(o).lowFt - SHOULDER_CLEAR_FT + 1e-9);
          if (pinched) {
            return `A sill at ${sizeText(feet)} is not below the low shoulder at ${sizeText(rakeOf(pinched).lowFt)}.`;
          }
          const bad = openings.find(o => feet >= (Number(o.headHeight) || 0));
          if (bad) {
            return `A sill at ${sizeText(feet)} is not `
              + `below the head at `
              + `${sizeText((Number(bad.headHeight) || 0))}.`;
          }
          applyToOpenings(openings, () => ({ sillHeight: feet }));
          return null;
        }, refreshOpeningProps, { inches: true }));
    }

    // A SLOPED window's head is its two shoulders, above.
    if (!openings.some(o => rakeOf(o))) box.append(propField('HEAD', agreedOn(openings, o => Number(o.headHeight) || 0),
      feet => {
        const bad = openings.find(o => feet <= (Number(o.sillHeight) || 0));
        if (bad) {
          return `A head at ${sizeText(feet)} is not `
            + `above the sill at `
            + `${sizeText((Number(bad.sillHeight) || 0))}.`;
        }
        applyToOpenings(openings, () => ({ headHeight: feet }));
        return null;
      }, refreshOpeningProps, { inches: true }));
    const looks = openingLookNode(openings);
    if (looks) box.append(looks);
    return box;
  };

  // ── FRAME, MULLION AND COLOUR: MAIN WINDOWS / MAIN DOORS + SPECIAL ─────
  //
  // jb, 28 Nov 2026: "an option for windows and doors to change the FRAME
  // material/color/thickness and also the MULLION material/color", and
  // "change all windows as one, all doors as one, and then also un'connect'
  // a 'special' door that needs different colors or specs". The walls' and
  // roofs' MAIN / SPECIAL CASE idea (wallMainNode): the drawing holds MAIN
  // WINDOWS and MAIN DOORS (drawing.openingLook), and SPECIAL gives the
  // picked opening(s) a whole record of their own (opening.look) that MAIN
  // no longer reaches; MAIN takes it away again. Garage doors are DOORS.
  // The 3D viewer and the elevations read it (drawing-format.js
  // resolveOpeningLook).
  const openingLookNode = openings => {
    const DF = window.DraftDrawingFormat;
    if (!DF || !DF.resolveOpeningLook || !drawing || !openings.length) return null;
    const kind = agreedOn(openings, o => (o.type === 'door' ? 'door' : 'window'));
    if (!kind) return null;
    const WORD = kind === 'door' ? 'DOORS' : 'WINDOWS';
    const all = (Array.isArray(drawing.fenestrations) ? drawing.fenestrations : [])
      .filter(o => (o.type === 'door' ? 'door' : 'window') === kind);
    const isSpecial = o => !!(o.look && typeof o.look === 'object');
    const mode = agreedOn(openings, o => (isSpecial(o) ? 'special' : 'main'));
    const wrap = document.createElement('div');
    wrap.dataset.openingLook = kind;
    const followers = all.filter(o => !isSpecial(o)).length;
    wrap.append(wallSectionHead(`FRAME & COLOUR — ${WORD}`, 'opening-look'));

    // MAIN OR SPECIAL: one undo for the switch.
    const undoOpenings = (list, change) => {
      const edits = list.map(item => ({ item, before: { ...item } }));
      list.forEach(change);
      undoStack.push({ kind: 'props', edits });
      markDirty(); refreshOpeningProps(); paint();
    };
    const linkRow = propRow('USES', [['main', `MAIN ${WORD}`], ['special', 'SPECIAL']], mode, id => {
      if (id === 'main') {
        undoOpenings(openings.filter(isSpecial), o => { delete o.look; });
        return;
      }
      // Disconnected AS IT LOOKS NOW: a copy of MAIN, which it then keeps.
      const main = DF.openingLookRecord(drawing.openingLook?.[kind], kind) || {};
      undoOpenings(openings.filter(o => !isSpecial(o)), o => { o.look = { ...main }; });
    });
    linkRow.dataset.propRow = 'opening look link';
    wrap.append(linkRow);
    if (mode == null) {
      const note = document.createElement('div');
      note.className = 'sel-help';
      note.textContent = `Some picked ${WORD.toLowerCase()} are SPECIAL and some follow MAIN. Pick MAIN or SPECIAL for all of them first.`;
      wrap.append(note);
      return wrap;
    }
    const note = document.createElement('div');
    note.className = 'sel-help';
    note.dataset.openingLookSays = mode;
    note.textContent = mode === 'main'
      ? `MAIN ${WORD}: a change here changes all ${followers} that follow MAIN.`
      : `SPECIAL: a change here changes only the ${openings.length} picked.`;
    wrap.append(note);

    // THE RECORD BEING EDITED: MAIN's, or each picked opening's own.
    const recordOf = o => (mode === 'main'
      ? (DF.openingLookRecord(drawing.openingLook?.[kind], kind) || {})
      : (DF.openingLookRecord(o.look, kind) || {}));
    const shownOf = key => agreedOn(openings, o => recordOf(o)[key] ?? null);
    const resolved = agreedOn(openings, o => JSON.stringify(DF.resolveOpeningLook(drawing.openingLook, o)));
    const look = resolved ? JSON.parse(resolved) : DF.resolveOpeningLook(drawing.openingLook, openings[0]);
    // key -> value (null clears it back to the default).
    const write = (key, v) => {
      const put = rec => {
        const next = { ...rec };
        if (v == null) delete next[key]; else next[key] = v;
        return next;
      };
      if (mode === 'main') {
        if (!drawing.openingLook || typeof drawing.openingLook !== 'object') drawing.openingLook = {};
        const item = drawing.openingLook;
        const before = { ...item };
        const next = put(DF.openingLookRecord(item[kind], kind) || {});
        if (Object.keys(next).length) item[kind] = next; else delete item[kind];
        undoStack.push({ kind: 'props', edits: [{ item, before }] });
        markDirty(); refreshOpeningProps(); paint();
        return;
      }
      undoOpenings(openings, o => { o.look = put(DF.openingLookRecord(o.look, kind) || {}); });
    };
    const UPPER = id => id.toUpperCase();
    wrap.append(propRow('FRAME', DF.OPENING_MATERIALS.map(id => [id, UPPER(id)]),
      agreedOn(openings, o => DF.resolveOpeningLook(drawing.openingLook, o).frameMaterial),
      id => write('frameMaterial', id)));
    wrap.append(colourRow('FRAME COLOUR', 'frameColor', shownOf('frameColor'), look.frameColour,
      [['material', 'MATERIAL']], write));
    // THE FRAME'S WIDTH, in inches as it reads from outside: 1" to 6".
    // A bare number is inches here, as in a wall's Custom Width.
    const frameField = wallWidthField('FRAME WIDTH',
      agreedOn(openings, o => DF.resolveOpeningLook(drawing.openingLook, o).frameIn), inches => {
        if (!(inches >= DF.OPENING_FRAME_IN.min - 1e-6 && inches <= DF.OPENING_FRAME_IN.max + 1e-6)) {
          return `A frame is ${DF.OPENING_FRAME_IN.min}" to ${DF.OPENING_FRAME_IN.max}" wide.`;
        }
        write('frameIn', Math.round(inches * 8) / 8);
        return null;
      });
    frameField.dataset.propRow = 'frame width';
    wrap.append(frameField);
    if (kind === 'window') {
      wrap.append(propRow('MULLION', [['same', 'SAME AS FRAME'], ...DF.OPENING_MATERIALS.map(id => [id, UPPER(id)])],
        agreedOn(openings, o => recordOf(o).mullionMaterial || 'same'), id => write('mullionMaterial', id === 'same' ? null : id)));
      wrap.append(colourRow('MULLION COLOUR', 'mullionColor', shownOf('mullionColor'), look.mullionColour,
        [['material', 'SAME']], write));
    } else {
      wrap.append(colourRow('DOOR COLOUR', 'slabColor', shownOf('slabColor'), look.slabColour,
        [['material', 'STANDARD']], write));
    }
    return wrap;
  };
  // A colour: the default chip (null), the five stock colours, and a picker
  // for anything else. `now` is the stored hex or null; `shows` what is in
  // force, for the picker.
  const colourRow = (label, key, now, shows, defaults, write) => {
    const DF = window.DraftDrawingFormat;
    const stock = DF.OPENING_COLOURS;
    const current = now == null ? 'material' : (stock.find(([, hex]) => hex === now)?.[0] || 'custom');
    const row = propRow(label, [...defaults, ...stock.map(([id]) => [id, id.toUpperCase()])], current, id => {
      if (id === 'material') write(key, null);
      else write(key, stock.find(([sid]) => sid === id)[1]);
    });
    const pick = document.createElement('input');
    pick.type = 'color';
    pick.dataset.openingColour = key;
    pick.title = `${label}: any colour`;
    pick.value = /^#[0-9a-f]{6}$/i.test(String(shows || '')) ? shows : '#ffffff';
    pick.setAttribute('aria-pressed', String(current === 'custom'));
    pick.addEventListener('change', () => write(key, pick.value.toLowerCase()));
    row.querySelector('.chip-row').append(pick);
    return row;
  };

  // PER ITEM, because two of these edits are not one patch: a width clamps to
  // each opening's own wall and lands at its own offset.
  const applyToOpenings = (openings, patchFor) => {
    openings.forEach(opening => Object.assign(opening, patchFor(opening)));
    markDirty();
    refreshOpeningProps();
    paint();
  };

  // ── FLOOR PROPERTIES ──────────────────────────────────────────────────
  //
  // THE THREE THE FLOOR TOOL NAMED AS ABSENT. Its own comment listed what it
  // left out -- "the typed-length ruler, arc edges, the slope and thickened-
  // edge properties, and the FLOOR JOISTS box" -- and two of those are here,
  // with the thickness that was derived at creation and never editable after.
  //
  // STRUCTURE IS READ, NOT WRITTEN. Whether a floor is framed or a slab is
  // layer-views.js's answer from where it LIVES (floorHomeView), not a
  // property of its own: a level with a foundation set files its floor there
  // whichever set it was drawn on, "because such a level's floor IS its
  // foundation". A picker here would let a drafter put a slab on a plan set
  // and make the two answers disagree.
  const floorPropsNode = floors => {
    const F = window.DraftFormatters;
    const box = document.createElement('div');

    const structure = agreedOn(floors, floor =>
      (floor.structure === 'slab' ? 'SLAB' : 'FRAMED'));
    const said = document.createElement('div');
    said.className = 'props-title';
    said.dataset.propStructure = '';
    said.textContent = structure === null ? 'MIXED' : structure;
    box.append(said);

    // ── DECK, A FLOOR TYPE OF ITS OWN (jb, 20 Nov 2026) ──────────────────
    //
    // "make a special floor type called DECK. make it default 9.25" joists
    // with 3/4" sheathing" -- and its top "2" approx" below the house floor,
    // the step down out of the door. A floor out past its storey's walls
    // is a DECK until the drafter says FLOOR (geometry-2d deckFloors); the
    // chip writes `deck` either way. Not offered on a slab.
    const G2 = window.DraftGeometry2D;
    let deckOnly = false;
    const framed = floors.every(floor => floor.structure !== 'slab'
      && (floor.view || 'floor') !== 'foundation' && floor.garage !== true);
    if (framed && G2 && G2.deckFloors) {
      const walls = drawing?.walls || [];
      const kind = agreedOn(floors, floor => (G2.isDeckFloor(floor, walls) ? 'deck' : 'floor'));
      box.append(propRow('TYPE', [['floor', 'FLOOR'], ['deck', 'DECK']], kind,
        id => applyToItems(floors, { deck: id === 'deck' })));
      if (kind === 'deck') {
        const spec = G2.deckSpec(floors[0]);
        const says = document.createElement('div');
        says.className = 'props-title';
        says.dataset.propDeckAssembly = '';
        says.textContent = `DECK ${F.formatInchesOnly(spec.joistIn)} ${spec.joistLabel}`
          + ` + ${F.formatInchesOnly(spec.sheathingIn)} SHTG`;
        box.append(says);
        // INCHES, like the slope below: a step of 2" is typed as 2.
        box.append(numberField('DECK DROP IN',
          agreedOn(floors, floor => G2.deckSpec(floor).dropIn) ?? G2.DECK.dropIn,
          0, 24, 0.25, value => {
            if (value === null) return agreedOn(floors, floor => G2.deckSpec(floor).dropIn) ?? G2.DECK.dropIn;
            applyToItems(floors, { deckDropIn: value });
            return value;
          }, { fractions: true }));
        // RAIL OPEN EDGES (jb, 30 Nov 2026), model/25.
        const railRow = window.ModelRailings?.deckRow(floors);
        if (railRow) box.append(railRow);
        // DECK SKIRT (jb, 2 Dec 2026), model/29: a 1 1/2" board under the
        // deck's open edges down to 2" over grade, ON / OFF per deck.
        const skirtRow = window.ModelDeckSkirt?.row(floors, { propRow, applyToItems });
        if (skirtRow) box.append(skirtRow);
        // WHAT IT WEARS (jb, 5 Dec 2026), model/29: walking surface and sides.
        (window.ModelDeckSkirt?.finishRows?.(floors, { propRow }) || []).forEach(row => box.append(row));
        deckOnly = true;
      }
    }

    // A DECK'S THICKNESS IS ITS TYPE'S, said above -- no thickness, edge or
    // fall to set on it.
    if (!deckOnly) {
      box.append(propField('THICKNESS',
        agreedOn(floors, floor => Number(floor.thickness) || 0),
        feet => {
          if (!(feet > 0)) return 'A floor needs a thickness greater than zero.';
          applyToItems(floors, { thickness: feet });
          return null;
        }, showSelectionProps));

      // Movie asked for this one by name on 18 Sep, in the same breath as the
      // roof: "i'd like the roof and thickened edge done".
      const thick = agreedOn(floors, floor => floor.thickenedEdge === true);
      box.append(propRow('THICKENED EDGE', [['on', 'ON'], ['off', 'OFF']],
        thick === null ? null : (thick ? 'on' : 'off'),
        id => applyToItems(floors, { thickenedEdge: id === 'on' })));

      // INCHES PER FOOT, which is how a garage slab's fall is drawn and how the
      // record already stores it. Not an architectural length: a slope is a
      // ratio, and putting it through the foot-and-inch parser would make
      // 1/4 read as a quarter of a foot.
      box.append(numberField('SLOPE IN/FT',
        agreedOn(floors, floor => Number(floor.slopeInPerFt) || 0) ?? 0,
        0, 3, 0.125, value => {
          if (value === null) return agreedOn(floors, floor => Number(floor.slopeInPerFt) || 0) ?? 0;
          applyToItems(floors, { slopeInPerFt: value });
          return value;
        }, { fractions: true }));
    }

    // READ FROM THE GEOMETRY, never stored -- a stored area and a dragged
    // corner are two facts that can disagree, and the drafter would believe
    // the one on the panel.
    const area = floors.reduce((sum, floor) => {
      const points = floor.points || [];
      return sum + Math.abs(points.reduce((acc, point, index) => {
        const next = points[(index + 1) % points.length];
        return acc + (point.x * next.z - next.x * point.z);
      }, 0)) / 2;
    }, 0);
    const size = document.createElement('div');
    size.dataset.propArea = '';
    size.className = 'props-title';
    size.textContent = `AREA ${Math.round(area)} SQ FT`;
    box.append(size);
    return box;
  };

  // ── LINE PROPERTIES ───────────────────────────────────────────────────
  //
  // A LINE CARRIES ALMOST NOTHING, and saying so is the panel. Its record is
  // two points, a level, a view and a layer -- no type, no width, no height.
  // What a drafter wants off it is the LENGTH, and that is read from the two
  // points rather than stored, for the reason the beam's SPAN is.
  //
  // AN EMPTY BOX WOULD BE THE WRONG ANSWER. It would read as "this page has
  // no properties for a line", which is not what is true: a line HAS no
  // properties to change, and those are different sentences.
  // A TEXT BOX, which propField is not: that one is a length, formatted and
  // parsed. This one keeps what was typed. It commits on Enter or on leaving
  // the box, and Escape puts the old text back.
  const propText = (label, value, commit) => {
    const row = document.createElement('div');
    row.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'prop-field';
    input.dataset.propText = label.toLowerCase();
    input.setAttribute('aria-label', label);
    input.value = value;
    let done = false;
    const apply = () => {
      if (done) return;
      done = true;
      if (input.value !== value) commit(input.value);
    };
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); apply(); input.blur(); }
      if (e.key === 'Escape') { done = true; input.value = value; input.blur(); }
    });
    input.addEventListener('blur', apply);
    row.append(name, input);
    return row;
  };

  // NAME on top, SIZE under it (Movie, 1 Oct). The size is in feet the way he
  // writes it -- 12X10, 12-6X10, 12-4 1/4X10 -- WIDTH by HEIGHT as the room
  // sits on the plan, and printed exactly as typed: "if they only put in 12
  // only show 12".
  const roomTagPropsNode = tag => {
    if (tag.stamp) return areaTagPropsNode(tag);
    const box = document.createElement('div');
    const edit = change => {
      undoStack.push(brushUndoStep([tag]));
      change();
      markDirty();
      showSelectionProps();
      paint();
    };
    box.append(propText('NAME', tag.name || '', text => {
      const name = text.replace(/\s+/g, ' ').trim().toUpperCase();
      // A NAMELESS TAG IS NO TAG: the format drops it on the next load. The
      // box goes back to the name it had rather than saving one that leaves.
      if (!name) { sayOnStrip('A ROOM TAG needs a name -- DELETE takes the tag away.'); showSelectionProps(); return; }
      edit(() => { tag.name = name; });
    }));
    box.append(propText('SIZE', tag.size || '', text => {
      const size = text.replace(/\s+/g, ' ').trim();
      edit(() => { if (size) tag.size = size; else delete tag.size; });
    }));
    const note = document.createElement('div');
    note.className = 'props-title';
    note.dataset.propNote = '';
    note.textContent = 'SIZE IN FEET, WIDTH X HEIGHT: 12X10, 12-6X10. DRAG THE TAG TO MOVE IT, INSIDE OR OUTSIDE ITS AREA; MOVE TAKES THE AREA WITH IT.';
    box.append(note);
    // ── THE ROOM'S SHAPE (Movie, 23 Oct) ─────────────────────────────────
    // Its measured AREA, the switch that shows it under the name, and the
    // FLOORING the shape lays when one is picked: "the FLOOR aspect doesn't
    // always need to be turned on, (it can just be turned off and the AREA
    // calculated, or the user can change the flooring type".
    const pts = roomShapeOf(tag);
    if (pts) {
      const FMT = window.DraftDrawingFormat;
      const area = document.createElement('div');
      area.className = 'props-title';
      area.dataset.propRoomArea = '';
      area.textContent = `AREA ${roomTagEnv().areaLabel(FMT.loopAreaSqFt(pts))}`;
      box.append(area);
      const chips = document.createElement('div');
      chips.className = 'chip-row';
      const show = document.createElement('button');
      show.type = 'button';
      show.className = 'sel-chip';
      show.dataset.roomAreaShown = '';
      show.textContent = 'SHOW AREA';
      show.setAttribute('aria-pressed', String(tag.areaShown !== false));
      show.addEventListener('click', () => edit(() => {
        if (tag.areaShown === false) delete tag.areaShown; else tag.areaShown = false;
      }));
      chips.append(show);
      // SHOW TAG: the name itself, off so only the floor shows (jb, 27 Nov
      // 2026: "allow either the tag or flooring or both be turned off").
      // NO FLOORING below is the other half; both off leaves the outline.
      const name = document.createElement('button');
      name.type = 'button';
      name.className = 'sel-chip';
      name.dataset.roomNameShown = '';
      name.textContent = 'SHOW TAG';
      name.setAttribute('aria-pressed', String(tag.nameShown !== false));
      name.addEventListener('click', () => edit(() => {
        if (tag.nameShown === false) delete tag.nameShown; else tag.nameShown = false;
      }));
      chips.append(name);
      box.append(chips);
      const floorRow = document.createElement('div');
      floorRow.className = 'chip-row';
      const finishes = [{ id: null, label: 'NO FLOORING' }, ...FMT.FLOORING_FINISHES];
      // THE TILE A WC LAYS ITSELF IS LIT AS TILE (jb, 24 Dec 2026: "it put in
      // flooring but in obj prop no flooring"): nothing is stored on the tag,
      // so the panel said NO FLOORING over a tiled floor.
      const laid = tag.flooring?.type
        || (!tag.bare && wcTileRooms().some(room => pointInRing(room.points, tag.at)) ? 'tile' : null);
      finishes.forEach(finish => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'sel-chip';
        chip.dataset.roomFlooring = finish.id || 'none';
        chip.textContent = finish.label;
        chip.setAttribute('aria-pressed', String(laid === finish.id));
        chip.addEventListener('click', () => edit(() => {
          // NO FLOORING IN A WC keeps the tile from laying itself back.
          delete tag.bare;
          // THE NEXT FLOORING (FLOOR key) lays this finish too.
          if (finish.id && typeof flooringDefault !== 'undefined') flooringDefault = finish.id;
          if (finish.id) tag.flooring = { type: finish.id }; else delete tag.flooring;
          if (!finish.id && wcTileRooms().some(room => pointInRing(room.points, tag.at))) tag.bare = true;
        }));
        floorRow.append(chip);
      });
      box.append(floorRow);
      const how = document.createElement('div');
      how.className = 'props-title';
      how.dataset.propNote = '';
      how.textContent = 'DRAG A CORNER ONTO A WALL NODE TO LINK IT. PRESS AN EDGE\u2019S MIDPOINT TO ADD A CORNER. DRAG AN EDGE ANYWHERE ELSE TO PUSH OR PULL IT SQUARE.';
      box.append(how);
    }
    box.append(roomTagLookNode(tag));
    // A ROOM TAG BECOMES A BUILDING AREA TAG (jb, 3 Dec 2026), model/08.
    const kit = lookKit();
    box.append(kit.title('TAG KIND'), kit.row(
      kit.chip({ roomTagKind: 'room' }, 'ROOM TAG', true, () => {}),
      kit.chip({ roomTagKind: 'area' }, 'BUILDING AREA TAG', false, () => writeRoomTagProps(tag, areaTagSwitch(tag, true)),
        'MAIN FL, 2ND FL and TOTAL AREA in one tag, kept together at any scale. The area shape goes (UNDO brings it back).')));
    return box;
  };

  // ── THE BUILDING AREA TAG'S PANEL (jb, 3 Dec 2026) ─────────────────────
  // "start with default MAIN FL, 2nd FLOOR and TOTAL AREA ... allow the user
  // to select the area as usual or optionally he can manually enter, and
  // maybe for Total add it up for the user". Each row: its NAME, where its
  // figure comes from (a level's FLOOR, a PICKed room tag or shape, TYPED
  // only, or the TOTAL of the rows above), and a box to type a figure over
  // it. + ROW for a 3RD FL and on. ARRANGE ("row of 3 or 4, column of 3 (or
  // 4) and GRID 2 column 2 row") and JUSTIFY (nine points) lay the block out.
  const areaTagPropsNode = tag => {
    const AS = window.DraftAreaStamp;
    const box = document.createElement('div');
    const kit = lookKit();
    const { title, chip, row } = kit;
    const stamp = (AS && AS.normalise(tag.stamp)) || { arrange: 'column', rows: [] };
    const write = next => writeRoomTagProps(tag, { stamp: next });
    const withRows = rows => write({ ...stamp, rows });
    const cells = AS ? AS.cells(tag, drawing, { metric: drawing?.units === 'metric', areaLabel: roomTagEnv().areaLabel }) : [];
    const levels = [...(drawing?.levels || [])].sort((a, b) => (Number(b.elev) || 0) - (Number(a.elev) || 0));
    const picks = AS ? AS.pickable(drawing) : [];
    const label = roomTagEnv().areaLabel;
    stamp.rows.forEach((r, i) => {
      const line = document.createElement('div');
      line.dataset.areaTagRow = String(i);
      line.style.cssText = 'border-top:1px solid var(--edge-panel);padding:4px 0 2px;margin-top:4px';
      const head = document.createElement('div');
      head.className = 'props-title';
      head.textContent = `ROW ${i + 1}${cells[i] ? ` \u2014 ${cells[i].value}` : ''}`;
      line.append(head);
      line.append(kit.field({ areaTagLabel: String(i) }, r.label, 'NAME, e.g. MAIN FL', input => {
        const rows = stamp.rows.map((x, j) => (j === i ? { ...x, label: input.value.replace(/\s+/g, ' ').trim().toUpperCase() } : x));
        withRows(rows);
      }));
      // WHERE THE FIGURE COMES FROM.
      const select = document.createElement('select');
      select.className = 'prop-field';
      select.dataset.areaTagSource = String(i);
      const option = (parent, value, text) => {
        const o = document.createElement('option');
        o.value = value; o.textContent = text;
        parent.append(o);
      };
      const group = text => { const g = document.createElement('optgroup'); g.label = text; select.append(g); return g; };
      const floors = group('FLOOR AREA OF A LEVEL');
      levels.forEach(level => {
        const sq = AS ? AS.levelSqFt(drawing, Number(level.id)) : null;
        option(floors, `floor:${level.id}`, `${level.name || `LEVEL ${level.id}`}${sq ? ` (${label(sq)})` : ' (NO FLOOR DRAWN)'}`);
      });
      if (picks.length) {
        const picked = group('PICK A ROOM TAG OR SHAPE AREA');
        picks.forEach(p => option(picked, `pick:${p.ref}`, `${p.name}${p.level ? ` \u00b7 ${p.level}` : ''} (${label(p.sqFt)})`));
      }
      const other = group('OTHER');
      option(other, 'typed', 'TYPED ONLY');
      option(other, 'total', 'TOTAL OF THE ROWS ABOVE');
      select.value = r.src === 'floor' ? `floor:${r.levelId}` : r.src === 'pick' ? `pick:${r.ref}` : r.src;
      if (select.selectedIndex < 0) select.value = 'typed';
      select.addEventListener('change', () => {
        const v = select.value;
        const base = { label: r.label, ...(r.text ? { text: r.text } : {}) };
        const next = v.startsWith('floor:') ? { ...base, src: 'floor', levelId: Number(v.slice(6)) }
          : v.startsWith('pick:') ? { ...base, src: 'pick', ref: v.slice(5) }
            : { ...base, src: v };
        withRows(stamp.rows.map((x, j) => (j === i ? next : x)));
      });
      line.append(select);
      line.append(kit.field({ areaTagText: String(i) }, r.text || '',
        r.src === 'total' ? 'TYPE A TOTAL, or leave blank to add up' : 'TYPE AN AREA, or leave blank to measure', input => {
          const text = input.value.replace(/\s+/g, ' ').trim();
          withRows(stamp.rows.map((x, j) => {
            if (j !== i) return x;
            const { text: _old, ...rest } = x;
            return text ? { ...rest, text } : rest;
          }));
        }));
      const tools = row(
        chip({ areaTagUp: String(i) }, '\u2191', false, () => {
          if (i === 0) return;
          const rows = [...stamp.rows];
          [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]];
          withRows(rows);
        }, 'Move this row up.'),
        chip({ areaTagDown: String(i) }, '\u2193', false, () => {
          if (i === stamp.rows.length - 1) return;
          const rows = [...stamp.rows];
          [rows[i + 1], rows[i]] = [rows[i], rows[i + 1]];
          withRows(rows);
        }, 'Move this row down.'),
        chip({ areaTagRemove: String(i) }, 'REMOVE', false, () => {
          if (stamp.rows.length <= 1) { sayOnStrip('A BUILDING AREA TAG keeps one row at least -- DELETE takes the tag away.'); return; }
          withRows(stamp.rows.filter((_, j) => j !== i));
        }, 'Take this row out of the tag.'));
      line.append(tools);
      box.append(line);
    });
    box.append(row(chip({ areaTagAdd: '' }, '+ ROW', false, () => {
      if (!AS || stamp.rows.length >= 12) return;
      const rows = [...stamp.rows];
      const at = rows.findIndex(x => x.src === 'total');
      rows.splice(at < 0 ? rows.length : at, 0, AS.nextRow(stamp, drawing?.levels || []));
      withRows(rows);
    }, 'Add a row above the TOTAL: the next floor up, or a row to type.')));
    box.append(title('ARRANGE'), row(...[['column', 'COLUMN'], ['row', 'ROW'], ['grid', 'GRID 2 WIDE'], ['l', 'L SHAPE']].map(([id, text]) =>
      chip({ areaTagArrange: id }, text, stamp.arrange === id, () => write({ ...stamp, arrange: id })))));
    box.append(roomTagJustifyNode(tag, kit, 'c'));
    const look = document.createElement('div');
    const rows = lookRows(look, kit, key => (tag[key] ?? null), patch => writeRoomTagProps(tag, patch), true,
      { prefix: 'roomTag', noPointer: true });
    rows.rotate();
    look.append(title('BOX'), row(
      chip({ roomTagOutline: '' }, 'BORDER', tag.outline === true, () => writeRoomTagProps(tag, { outline: tag.outline === true ? null : true }),
        'A line round the tag.'),
      chip({ roomTagFill: '' }, 'MASK', tag.fill === true, () => writeRoomTagProps(tag, { fill: tag.fill === true ? null : true }),
        'A paper-coloured wash behind the tag, so it reads over lines and hatch.')));
    box.append(look);
    box.append(title('TAG KIND'), row(
      chip({ roomTagKind: 'room' }, 'ROOM TAG', false, () => writeRoomTagProps(tag, areaTagSwitch(tag, false)),
        'Back to a plain ROOM TAG.'),
      chip({ roomTagKind: 'area' }, 'BUILDING AREA TAG', true, () => {})));
    return box;
  };
  // JUSTIFY (jb, 3 Dec 2026: "will it have 9 little directions for the
  // possible anchors (one in middle)"): which point of the tag's block sits
  // on its point, so on a sheet at another scale the block grows away from
  // it. A room tag with none sits as it always did.
  const roomTagJustifyNode = (tag, kit, fallback) => {
    const box = document.createElement('div');
    const now = tag.anchor || fallback;
    const grid = document.createElement('div');
    grid.className = 'chip-row';
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = 'repeat(3, 1fr)';
    NOTE_NODE_CHIPS.forEach(([id, text]) => {
      const b = kit.chip({ roomTagAnchor: id }, text, now === id, () => writeRoomTagProps(tag, { anchor: id }),
        'This point of the tag stays on the plan when the scale changes.');
      b.style.textAlign = 'center';
      grid.append(b);
    });
    box.append(kit.title('JUSTIFY'), grid);
    return box;
  };
  // ── THE TAG'S LOOK (jb, 11 Nov 2026) ──────────────────────────────────
  // "add all the 'obj/prop' stuff appropriate for the room tag that is
  // already used in annotation ... the connection line can be considered
  // the pointer line and please allow it to be turned on and off": the
  // NOTE panel's rows that fit a tag. POINTER / NO POINTER is the leader a
  // tag draws when its name sits outside its area; POINTER END, POINTER
  // LINE, TEXT SIZE, FONT, ROTATE and BOX read and write the same keys a
  // note carries. No NODE or JUSTIFY (the name is centred on its point) and
  // no CAPS (a room's name is always capitals). One 'props' undo per pick.
  const writeRoomTagProps = (tag, patch) => {
    // `points` is kept by reference: a corner's identity is its link to a
    // wall's node, and the undo must hand the same objects back.
    const before = { ...tag, at: { ...tag.at } };
    Object.entries(patch).forEach(([key, value]) => {
      if (value == null) delete tag[key]; else tag[key] = value;
    });
    undoStack.push({ kind: 'props', edits: [{ item: tag, before }] });
    markDirty();
    showSelectionProps();
    renderObjProp();
    paint();
  };
  const roomTagLookNode = tag => {
    const box = document.createElement('div');
    const kit = lookKit();
    const { title, chip, row } = kit;
    const read = key => (tag[key] ?? null);
    const write = patch => writeRoomTagProps(tag, patch);
    const end = tag.end || 'dot';
    const pointerOn = end !== 'none';
    const shaped = Boolean(roomShapeOf(tag));
    box.append(title('POINTER'), row(
      chip({ roomTagPointer: 'off' }, 'NO POINTER', !pointerOn, () => { if (pointerOn) write({ end: 'none' }); },
        'No line from the name to its area when the name sits outside it.'),
      chip({ roomTagPointer: 'on' }, 'POINTER', pointerOn, () => { if (!pointerOn) write({ end: null }); },
        shaped ? 'A line from the name to the nearest edge of its area, when the name sits outside it.'
          : 'This tag has no area shape yet, so there is nothing to point at.')));
    box.append(title('POINTER END'), row(
      ...[['line', 'STRAIGHT', 'A plain end on the pointer line.'],
        ['arrow', 'ARROW', 'An arrowhead where the pointer line meets the area.'],
        ['dot', 'DOT', 'A filled dot where the pointer line meets the area, as a tag always drew.']].map(([id, label, tip]) =>
        chip({ roomTagEnd: id }, label, pointerOn && end === id, () => write({ end: id === 'dot' ? null : id }), tip))));
    const rows = lookRows(box, kit, read, write, true, { prefix: 'roomTag' });
    box.append(roomTagJustifyNode(tag, kit, null));
    rows.rotate();
    box.append(title('BOX'), row(
      chip({ roomTagOutline: '' }, 'BORDER', tag.outline === true, () => write({ outline: tag.outline === true ? null : true }),
        'A line round the name.'),
      chip({ roomTagFill: '' }, 'MASK', tag.fill === true, () => write({ fill: tag.fill === true ? null : true }),
        'A paper-coloured wash behind the name, so it reads over lines and hatch.')));
    return box;
  };

  // ── A SHAPE'S PROPERTIES ──────────────────────────────────────────────
  //
  // Its area, whether it is the SECONDARY SUITE (Movie, 1 Oct), and since 6
  // Nov (jb) what it is FOR: "it will double as area measurement / room label
  // / flooring which can be turned on and off too", with "the shading of what
  // is inside the box", "different types of hatches" and "LINETYPE for the
  // exterior line". So: a LABEL (room / site), a SHOW AREA switch, the
  // flooring finishes the room tag already offers, the hatches render-2d.js
  // draws, and the four linetypes of line-styles.js. A change writes every
  // selected shape in one undo, and the hatch and linetype picked last are
  // the next shape's, remembered with the lights like a LINE's weight.
  const SHAPE_DEFAULT_KEY = 'shapeStyle';
  let shapeDefaults = (() => {
    const raw = stored[SHAPE_DEFAULT_KEY] || {};
    const R = window.DraftRender2D, LS = window.DraftLineStyles;
    return {
      hatch: R?.shapeHatchOf?.(raw.hatch) ? String(raw.hatch) : null,
      style: LS?.styleOf?.(raw.style) ? String(raw.style) : null,
      hatchColor: /^#[0-9a-f]{6}$/i.test(String(raw.hatchColor ?? '')) ? String(raw.hatchColor).toLowerCase() : null,
      lineWeight: LS?.weightOf?.(raw.lineWeight) ? Number(raw.lineWeight) : null,
      lineColor: /^#[0-9a-f]{6}$/i.test(String(raw.lineColor ?? '')) ? String(raw.lineColor).toLowerCase() : null,
    };
  })();
  // What a new shape is born with: nothing unless a chip was picked.
  const shapeStyleDefaults = () => ({
    ...(shapeDefaults.hatch ? { hatch: shapeDefaults.hatch } : {}),
    ...(shapeDefaults.style ? { style: shapeDefaults.style } : {}),
    ...(shapeDefaults.hatchColor ? { hatchColor: shapeDefaults.hatchColor } : {}),
    ...(shapeDefaults.lineWeight ? { lineWeight: shapeDefaults.lineWeight } : {}),
    ...(shapeDefaults.lineColor ? { lineColor: shapeDefaults.lineColor } : {}),
  });
  const keepShapeDefaults = () => {
    try {
      const keep = JSON.parse(localStorage.getItem(SKIN_KEY) || '{}');
      localStorage.setItem(SKIN_KEY, JSON.stringify({ ...keep, [SHAPE_DEFAULT_KEY]: shapeDefaults }));
    } catch { /* a browser refusing storage still keeps it for this tab */ }
  };
  // A patch's null DELETES the key, so an undo puts the record back to one
  // that never had it -- the 'props' step restores by keys, not values.
  const writeShapeProps = (list, patch) => {
    const edits = list.map(shape => ({ item: shape, before: { ...shape } }));
    list.forEach(shape => {
      Object.entries(patch).forEach(([key, value]) => {
        if (value == null) delete shape[key]; else shape[key] = value;
      });
      // THE LAYER FOLLOWS THE FLOORING, as the file reader decides it --
      // unless the shape is NO DRAFT, which is the line tool's never-printing
      // layer and wins (jb, 6 Nov). A patch of `layer: null` is DRAFT again.
      shape.layer = shape.layer === 'no-draft' ? 'no-draft' : (shape.flooring ? 'A-FL-FLOORING' : 'SHAPE');
    });
    undoStack.push({ kind: 'props', edits });
    if (['hatch', 'style', 'hatchColor', 'lineWeight', 'lineColor'].some(key => key in patch)) {
      shapeDefaults = { ...shapeDefaults,
        ...('hatch' in patch ? { hatch: patch.hatch ?? null } : {}),
        ...('style' in patch ? { style: patch.style ?? null } : {}),
        ...('hatchColor' in patch ? { hatchColor: patch.hatchColor ?? null } : {}),
        ...('lineWeight' in patch ? { lineWeight: patch.lineWeight ?? null } : {}),
        ...('lineColor' in patch ? { lineColor: patch.lineColor ?? null } : {}) };
      keepShapeDefaults();
    }
    markDirty();
    showSelectionProps();
    paint();
  };
  // THE BOWS COUNTED (jb, 11 Nov: arcs on a shape), by the one loop area
  // every painter reads (geometry-2d.js loopAreaSqFt).
  const shapeAreaSqFt = shape => (window.DraftGeometry2D?.loopAreaSqFt
    ? window.DraftGeometry2D.loopAreaSqFt(shape.points)
    : Math.abs(shape.points.reduce((sum, p, i) => {
      const q = shape.points[(i + 1) % shape.points.length];
      return sum + (p.x * q.z - q.x * p.z) / 2;
    }, 0)));
  // Whether the area is written on the sheet: SHOW AREA ticked, or a
  // flooring area that was never told otherwise (the label it has carried
  // since the flooring work, kept so no drawing changes under this).
  const shapeAreaShown = shape => shape.showArea === true || (!!shape.flooring && shape.showArea !== false);
  // ── A TRAY'S OR A VAULT'S PROPERTIES (jb, 29 Nov 2026) ─────────────────
  //
  // FLAT / TRAY / VAULT; a tray RAISED (built into the trusses, its rise)
  // or with DROP EDGES (a framed-down band round it, its width and drop);
  // a vault at HALF ROOF PITCH (scissor trusses) or FOLLOW ROOF. The
  // record is drawing-format.js ceilingOf's, written through it so a typed
  // figure is kept inside its limits. One undo for every shape picked.
  const writeCeilings = (list, change) => {
    const F = window.DraftDrawingFormat;
    const edits = list.map(shape => ({ item: shape, before: { ...shape } }));
    list.forEach(shape => {
      const next = change(shape.ceiling || null);
      const spec = next && F?.ceilingOf ? F.ceilingOf(next) : next;
      if (spec) shape.ceiling = spec; else delete shape.ceiling;
    });
    undoStack.push({ kind: 'props', edits });
    markDirty();
    showSelectionProps();
    paint();
  };
  // The words' own keys (moved / sized by hand), kept when FLAT / TRAY /
  // VAULT / BULKHEAD or the vault's slope changes.
  const ceilingTagOnly = now => {
    const out = {};
    ['tagX', 'tagZ', 'tagSize'].forEach(k => { if (now && now[k] != null) out[k] = now[k]; });
    return out;
  };
  // ITS TEXT: smaller / bigger by the dimension's steps, and TEXT BACK to
  // the middle at 100% (jb, 21 Dec 2026: "allow the user to change the
  // size of the text for TRAY CEILING ... in OBJ PROP").
  const ceilingTextRow = (shapes, title, same) => {
    const box = document.createElement('div');
    box.dataset.ceilingText = '';
    box.append(title('TEXT'));
    const row = document.createElement('div');
    row.className = 'chip-row';
    const sizeNow = same(s => Number(s.ceiling?.tagSize) > 0 ? Number(s.ceiling.tagSize) : 1) ?? 1;
    const step = by => {
      const at = DIM_TEXT_SIZES.indexOf(sizeNow);
      const near = at >= 0 ? at : DIM_TEXT_SIZES.reduce((best, v, i) =>
        Math.abs(v - sizeNow) < Math.abs(DIM_TEXT_SIZES[best] - sizeNow) ? i : best, 0);
      const i = Math.min(DIM_TEXT_SIZES.length - 1, Math.max(0, near + by));
      writeCeilings(shapes, now => ({ ...now, tagSize: DIM_TEXT_SIZES[i] }));
    };
    const button = (data, text, tip, off, act) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sel-chip'; b.textContent = text; b.title = tip; b.disabled = off;
      Object.entries(data).forEach(([k, v]) => { b.dataset[k] = v; });
      b.addEventListener('click', act);
      return b;
    };
    const shown = document.createElement('span');
    shown.className = 'sel-help';
    shown.dataset.ceilingTextSize = '';
    shown.textContent = `${Math.round(sizeNow * 100)}%`;
    shown.style.minWidth = '3.5em';
    shown.style.textAlign = 'center';
    const moved = shapes.some(s => s.ceiling && (s.ceiling.tagX || s.ceiling.tagZ || s.ceiling.tagSize));
    row.append(
      button({ ceilingTextStep: '-1' }, '\u2212', 'Smaller text', sizeNow <= DIM_TEXT_SIZES[0], () => step(-1)),
      shown,
      button({ ceilingTextStep: '1' }, '+', 'Bigger text', sizeNow >= DIM_TEXT_SIZES[DIM_TEXT_SIZES.length - 1], () => step(1)),
      button({ ceilingTextBack: '' }, 'TEXT BACK', 'Put the words back in the middle at 100%', !moved,
        () => writeCeilings(shapes, now => { const next = { ...now }; delete next.tagX; delete next.tagZ; delete next.tagSize; return next; })),
    );
    box.append(row);
    const hint = document.createElement('div');
    hint.className = 'sel-help';
    hint.textContent = 'DRAG THE WORDS ON THE CEILING OR ROOF PLAN TO MOVE THEM. LAYOUT AND PRINTS FOLLOW.';
    box.append(hint);
    return box;
  };
  const ceilingPropsNode = (shapes, title, chip) => {
    const wrap = document.createElement('div');
    wrap.dataset.ceilingProps = '';
    // One answer when every shape picked agrees, else none lit.
    const same = read => { const first = read(shapes[0]); return shapes.every(s => read(s) === first) ? first : undefined; };
    const kind = same(s => s.ceiling?.kind || 'flat');
    wrap.append(title('CEILING'));
    const kinds = document.createElement('div');
    kinds.className = 'chip-row';
    // BULKHEAD built down, HOLE the part of a bulkhead left at the ceiling
    // (jb, 30 Nov 2026: "TRAY up cavity / BULKHEAD down").
    [['flat', 'FLAT'], ['tray', 'TRAY'], ['vault', 'VAULT'], ['drop', 'BULKHEAD'], ['hole', 'HOLE']].forEach(([id, label]) => {
      kinds.append(chip({ shapeCeiling: id }, label, kind === id, () => {
        if (kind === id) return;
        writeCeilings(shapes, now => (id === 'flat' ? null : now?.kind === id ? now : { ...ceilingTagOnly(now), kind: id }));
      }));
    });
    wrap.append(kinds);
    // A FIGURE IN INCHES, written on Enter or on leaving the box.
    const inchBox = (data, label, value, key) => {
      const row = document.createElement('label');
      row.className = 'chip-row';
      row.style.alignItems = 'center';
      row.style.gap = '6px';
      const t = document.createElement('span');
      t.className = 'props-title';
      t.textContent = label;
      const input = document.createElement('input');
      input.type = 'number';
      input.className = 'prop-field';
      input.style.width = '64px';
      input.min = '1';
      input.step = '1';
      Object.entries(data).forEach(([k, v]) => { input.dataset[k] = v; });
      input.value = value == null ? '' : String(value);
      const unit = document.createElement('span');
      unit.textContent = 'IN';
      const commit = () => {
        const n = Number(input.value);
        if (!Number.isFinite(n) || n <= 0 || n === value) return;
        writeCeilings(shapes, now => ({ ...now, [key]: n }));
      };
      input.addEventListener('change', commit);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); input.blur(); } });
      row.append(t, input, unit);
      return row;
    };
    if (kind === 'tray') {
      const edges = same(s => s.ceiling.edges);
      const row = document.createElement('div');
      row.className = 'chip-row';
      [['raise', 'RAISE'], ['drop', 'DROP EDGES']].forEach(([id, label]) => {
        row.append(chip({ ceilingEdges: id }, label, edges === id, () => {
          if (edges !== id) writeCeilings(shapes, now => ({ kind: 'tray', ...(now?.kind === 'tray' ? now : {}), edges: id }));
        }));
      });
      wrap.append(row);
      if (edges === 'raise') wrap.append(inchBox({ ceilingRise: '' }, 'RAISED', same(s => s.ceiling.riseIn), 'riseIn'));
      if (edges === 'drop') {
        wrap.append(inchBox({ ceilingBand: '' }, 'BAND', same(s => s.ceiling.bandIn), 'bandIn'));
        wrap.append(inchBox({ ceilingDrop: '' }, 'DROPPED', same(s => s.ceiling.dropIn), 'dropIn'));
      }
    }
    if (kind === 'drop') wrap.append(inchBox({ ceilingDrop: '' }, 'DOWN', same(s => s.ceiling.dropIn), 'dropIn'));
    if (kind === 'vault') {
      const slope = same(s => s.ceiling.slope);
      const row = document.createElement('div');
      row.className = 'chip-row';
      [['half', 'HALF ROOF PITCH'], ['follow', 'FOLLOW ROOF']].forEach(([id, label]) => {
        row.append(chip({ ceilingSlope: id }, label, slope === id, () => {
          if (slope !== id) writeCeilings(shapes, now => ({ ...ceilingTagOnly(now), kind: 'vault', slope: id }));
        }));
      });
      wrap.append(row);
      const G = window.DraftGeometry2D;
      const solved = one => G?.ceilingShapes ? G.ceilingShapes({ shapes: [one], roofs: drawing?.roofs || [] })[0] : null;
      const c = shapes.length === 1 ? solved(shapes[0]) : null;
      if (c && c.pitch) {
        const note = document.createElement('div');
        note.className = 'props-title';
        note.dataset.ceilingPitch = '';
        note.textContent = `${Math.round(c.pitch * 4) / 4}/12 — ROOF ${Math.round(c.roofPitch * 4) / 4}/12`;
        wrap.append(note);
      }
    }
    if (kind && kind !== 'flat') wrap.append(ceilingTextRow(shapes, title, same));
    return wrap;
  };
  // HATCH COLOUR (jb, 20 Dec 2026: "a seperate PROP. for it so the color of
  // the hatch can be changes seperate from the hatch type"): the colour of a
  // patterned hatch's marks -- CONC, GRASS, DOTS, the finishes. A picker
  // that previews as it drags and writes one undo on release (as the LINE's
  // COLOUR does), and BLACK to hand the marks back to black ink.
  const hatchColourRow = (items, write, title) => {
    const frag = document.createDocumentFragment();
    frag.append(title('HATCH COLOUR'));
    const row = document.createElement('div');
    row.className = 'chip-row';
    const first = items[0]?.hatchColor ?? null;
    const now = items.every(it => (it.hatchColor ?? null) === first) ? first : undefined;
    const pick = document.createElement('input');
    pick.type = 'color';
    pick.dataset.shapeHatchColor = '';
    pick.value = now || '#000000';
    pick.title = 'Hatch colour';
    let preview = null;
    pick.addEventListener('input', () => {
      if (!preview) preview = items.map(it => [it, it.hatchColor ?? null]);
      items.forEach(it => { it.hatchColor = pick.value.toLowerCase(); });
      paint();
    });
    pick.addEventListener('change', () => {
      if (preview) { preview.forEach(([it, was]) => { if (was == null) delete it.hatchColor; else it.hatchColor = was; }); preview = null; }
      write({ hatchColor: pick.value.toLowerCase() === '#000000' ? null : pick.value.toLowerCase() });
    });
    row.append(pick);
    const black = document.createElement('button');
    black.type = 'button';
    black.className = 'sel-chip';
    black.dataset.shapeHatchColorBlack = '';
    black.textContent = 'BLACK';
    black.title = 'Black hatch marks';
    black.setAttribute('aria-pressed', String(now === null));
    black.classList.toggle('lit', now === null);
    black.addEventListener('click', () => write({ hatchColor: null }));
    row.append(black);
    frag.append(row);
    return frag;
  };
  // HATCH SCALE (jb, 20 Dec 2026: "lock the hatch scale (and allow that
  // scale to be changed in the OBJ PROP please)"): sizes every patterned
  // hatch -- 1 the plain size, 2 twice as big, 0.5 half. 0.1 to 20.
  const hatchScaleRow = (items, write) => {
    const R = window.DraftRender2D;
    if (!window.ModelGroundNumberField || !R?.shapeHatchScaleOf) return document.createDocumentFragment();
    // DIAGONAL is set by its lines' spacing, a length (jb, 27 Dec 2026).
    if (items.length && R.hatchSpacingIn && items.every(it => it.hatch === 'diagonal')) {
      const gap = R.hatchSpacingIn(items[0].hatchScale);
      const gapNow = items.every(it => R.hatchSpacingIn(it.hatchScale) === gap) ? gap : '';
      const box = window.ModelGroundNumberField('HATCH SPACING (IN)', gapNow, 0.6, 120, 0.5, v => {
        if (v === null) {
          sayOnStrip('HATCH SPACING runs from 5/8" to 10\'. Type inches, like 2 or 1 1/2, or feet, like 1\'-6".');
          return gapNow;
        }
        const scale = v / R.hatchSpacingIn(1);
        write({ hatchScale: scale === 1 ? null : scale });
        return v;
      }, { fractions: true });
      box.dataset.shapeHatchSpacing = '';
      return box;
    }
    const first = R.shapeHatchScaleOf(items[0]?.hatchScale);
    const now = items.every(it => R.shapeHatchScaleOf(it.hatchScale) === first) ? first : '';
    const field = window.ModelGroundNumberField('HATCH SCALE', now, 0.1, 20, 0.1, v => {
      if (v === null || !(v > 0)) {
        sayOnStrip('HATCH SCALE runs from 0.1 to 20 (1 is the plain size).');
        return now;
      }
      write({ hatchScale: v === 1 ? null : v });
      return v;
    });
    field.dataset.shapeHatchScale = '';
    return field;
  };
  // THE OUTLINE'S THICKNESS AND COLOUR (jb, 21 Dec 2026: "on the SHAPE
  // i'd like to be able to change the line thickness and color .. the
  // outline of the shape line"). LINE WEIGHT is the LINE's six weights,
  // each chip a stroke of its own thickness; no weight is the 1.5 px every
  // shape has drawn with, which is MEDIUM, so MEDIUM is lit for those.
  // LINE COLOUR is a picker that previews as it drags and writes one undo
  // on release, and DEFAULT hands the outline back to the page's own shape
  // colour (the skin's green on MODEL, the sheet's on LAYOUT).
  const SHAPE_PLAIN_WEIGHT = 3;
  const shapeOutlineRows = (items, write, title) => {
    const LS = window.DraftLineStyles;
    const frag = document.createDocumentFragment();
    if (!LS?.WEIGHTS) return frag;
    const weightOfIt = it => (LS.weightOf(it.lineWeight) ? Number(it.lineWeight) : SHAPE_PLAIN_WEIGHT);
    const weightNow = items.every(it => weightOfIt(it) === weightOfIt(items[0])) ? weightOfIt(items[0]) : undefined;
    frag.append(title('LINE WEIGHT'));
    const weights = document.createElement('div');
    weights.className = 'chip-row';
    LS.WEIGHTS.forEach(w => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sel-chip';
      b.dataset.shapeLineWeight = String(w.id);
      b.title = `${w.name} \u2014 ${w.px} px`;
      b.setAttribute('aria-pressed', String(weightNow === w.id));
      b.classList.toggle('lit', weightNow === w.id);
      const bar = document.createElement('span');
      bar.style.cssText = `display:inline-block;width:22px;height:${w.px}px;background:currentColor;vertical-align:middle;margin-right:5px;`;
      b.append(bar, document.createTextNode(w.name));
      b.addEventListener('click', () => write({ lineWeight: w.id === SHAPE_PLAIN_WEIGHT ? null : w.id }));
      weights.append(b);
    });
    frag.append(weights);
    frag.append(title('LINE COLOUR'));
    const row = document.createElement('div');
    row.className = 'chip-row';
    const first = items[0]?.lineColor ?? null;
    const now = items.every(it => (it.lineColor ?? null) === first) ? first : undefined;
    const pick = document.createElement('input');
    pick.type = 'color';
    pick.dataset.shapeLineColor = '';
    pick.value = now || '#000000';
    pick.title = 'Outline colour';
    let preview = null;
    pick.addEventListener('input', () => {
      if (!preview) preview = items.map(it => [it, it.lineColor ?? null]);
      items.forEach(it => { it.lineColor = pick.value.toLowerCase(); });
      paint();
    });
    pick.addEventListener('change', () => {
      if (preview) { preview.forEach(([it, was]) => { if (was == null) delete it.lineColor; else it.lineColor = was; }); preview = null; }
      write({ lineColor: pick.value.toLowerCase() });
    });
    row.append(pick);
    const plain = document.createElement('button');
    plain.type = 'button';
    plain.className = 'sel-chip';
    plain.dataset.shapeLineColorDefault = '';
    plain.textContent = 'DEFAULT';
    plain.title = 'The page\'s own shape colour';
    plain.setAttribute('aria-pressed', String(now === null));
    plain.classList.toggle('lit', now === null);
    plain.addEventListener('click', () => write({ lineColor: null }));
    row.append(plain);
    frag.append(row);
    return frag;
  };
  const shapePropsNode = shapes => {
    const R = window.DraftRender2D, LS = window.DraftLineStyles;
    const FMT = window.DraftDrawingFormat;
    const one = shapes.length === 1 ? shapes[0] : null;
    const same = read => (shapes.every(s => read(s) === read(shapes[0])) ? read(shapes[0]) : undefined);
    const title = text => {
      const t = document.createElement('div');
      t.className = 'props-title';
      t.textContent = text;
      return t;
    };
    const chip = (data, text, pressed, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sel-chip';
      Object.entries(data).forEach(([k, v]) => { b.dataset[k] = v; });
      b.textContent = text;
      b.setAttribute('aria-pressed', String(pressed === true));
      b.classList.toggle('lit', pressed === true);
      b.addEventListener('click', onClick);
      return b;
    };
    const box = document.createElement('div');
    const area = document.createElement('div');
    area.className = 'props-title';
    area.dataset.propSpan = '';
    const sqft = shapes.reduce((sum, shape) => sum + shapeAreaSqFt(shape), 0);
    area.textContent = `${one ? '' : 'TOTAL '}AREA ${Math.round(sqft).toLocaleString('en-US')} SQ FT`;
    box.append(area);
    // ON THE CEILING PLAN, WHAT THE AREA DOES TO THE CEILING (jb, 29 Nov
    // 2026: "FLAT, TRAYS, VAULTS").
    if (shapes.every(s => Number(s.levelId) === 6)) box.append(ceilingPropsNode(shapes, title, chip));
    // MAKE LINES (jb, 11 Nov: "option to turn a closed shape into lines"):
    // one line per edge, one assembly, the shape gone (shapeToLines).
    if (one && typeof shapeToLines === 'function') {
      const row = document.createElement('div');
      row.className = 'chip-row';
      const lines = document.createElement('button');
      lines.type = 'button';
      lines.className = 'sel-chip';
      lines.dataset.makeLines = '';
      lines.textContent = 'MAKE LINES';
      lines.title = 'Replace this shape with one line per edge, grouped as one assembly (UNDO puts the shape back)';
      lines.addEventListener('click', () => { shapeToLines(one); });
      row.append(lines);
      box.append(row);
    }
    // THE LABEL: a room's name, or a site area's. One shape at a time, since
    // two shapes with one name is two rooms called the same thing.
    if (one) {
      box.append(title('ROOM / SITE LABEL'));
      const label = document.createElement('input');
      label.type = 'text';
      label.className = 'prop-field';
      label.dataset.shapeLabel = '';
      label.placeholder = 'KITCHEN, LOT 12 …';
      label.maxLength = 60;
      label.value = one.label || '';
      const commit = () => {
        const text = label.value.trim().toUpperCase();
        if (text === (one.label || '')) return;
        writeShapeProps([one], { label: text || null });
      };
      label.addEventListener('change', commit);
      label.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); label.blur(); } });
      box.append(label);
    }
    const switches = document.createElement('div');
    switches.className = 'chip-row';
    const areaOn = same(shapeAreaShown);
    switches.append(chip({ shapeArea: '' }, 'SHOW AREA', areaOn === true, () => {
      writeShapeProps(shapes, { showArea: areaOn === true ? false : true });
    }));
    // DRAFT / NO DRAFT (jb, 6 Nov: "we should have a properties to SHOW or
    // NOT SHOW ... DRAFT or NO DRAFT ... maybe can use the existing layers").
    // It IS the existing layer: NO DRAFT puts the shape on the line tool's
    // NO-DRAFT layer, drawn here and never on a sheet; DRAFT hands it back to
    // the layer its flooring decides, which prints.
    const drafted = same(s => s.layer !== 'no-draft');
    switches.append(chip({ shapeDraft: 'draft' }, 'DRAFT', drafted === true, () => {
      if (drafted !== true) writeShapeProps(shapes, { layer: null });
    }));
    switches.append(chip({ shapeDraft: 'no-draft' }, 'NO DRAFT', drafted === false, () => {
      if (drafted !== false) writeShapeProps(shapes, { layer: 'no-draft' });
    }));
    if (one) {
      // A ticked shape's area is the SUITE line under its floor on the Real
      // Estate plan's FLOOR AREAS.
      switches.append(chip({ shapeSuite: '' }, 'SECONDARY SUITE', one.suite === true, () => {
        writeShapeProps([one], { suite: one.suite === true ? null : true });
      }));
    }
    box.append(switches);
    // FLOORING: the finishes a room tag offers, with NONE first.
    if (FMT?.FLOORING_FINISHES) {
      box.append(title('FLOORING'));
      const floorRow = document.createElement('div');
      floorRow.className = 'chip-row';
      const flooringNow = same(s => s.flooring?.type || null);
      [{ id: null, label: 'NO FLOORING' }, ...FMT.FLOORING_FINISHES].forEach(finish => {
        floorRow.append(chip({ shapeFlooring: finish.id || 'none' }, finish.label, flooringNow === finish.id, () => {
          // THE NEXT FLOORING SHAPE (FLOOR key, FLOORING) lays this one too.
          if (finish.id && typeof flooringDefault !== 'undefined') flooringDefault = finish.id;
          writeShapeProps(shapes, { flooring: finish.id ? { type: finish.id, thicknessIn: 3 / 8 } : null });
        }));
      });
      box.append(floorRow);
    }
    // HATCH: what fills the box. NONE is the wash every shape had before.
    if (R?.shapeHatches) {
      box.append(title('HATCH'));
      const hatchRow = document.createElement('div');
      hatchRow.className = 'chip-row';
      const hatchNow = same(s => (R.shapeHatchOf(s.hatch) ? s.hatch : null));
      [{ id: null, label: 'NONE' }, ...R.shapeHatches()].forEach(h => {
        hatchRow.append(chip({ shapeHatch: h.id || 'none' }, h.label, hatchNow === h.id, () => {
          writeShapeProps(shapes, { hatch: h.id });
        }));
      });
      box.append(hatchRow);
      box.append(hatchColourRow(shapes, patch => writeShapeProps(shapes, patch), title));
      box.append(hatchScaleRow(shapes, patch => writeShapeProps(shapes, patch)));
    }
    // LINETYPE: the outline's dash, from the four a LINE can wear. A shape
    // with none is DASHED, which is what it has always drawn as.
    if (LS?.STYLES) {
      box.append(title('LINETYPE'));
      const styleRow = document.createElement('div');
      styleRow.className = 'chip-row';
      const styleNow = same(s => (LS.styleOf(s.style) ? s.style : 'dashed'));
      LS.STYLES.forEach(st => {
        styleRow.append(chip({ shapeStyle: st.id }, st.name, styleNow === st.id, () => {
          writeShapeProps(shapes, { style: st.id });
        }));
      });
      box.append(styleRow);
    }
    box.append(shapeOutlineRows(shapes, patch => writeShapeProps(shapes, patch), title));
    return box;
  };

  // ── A SHAPE DRAWN OVER AN ELEVATION OR SECTION (jb, 14 Nov 2026) ─────
  //
  // The plan shape's HATCH and LINETYPE, nothing else: a room label, an area
  // and a flooring are things a plan says. WHITE is the mask -- the paper
  // laid over a wrong line so the right one can be drawn on top -- and has
  // no edge on the sheet. A pick here is the next shape's, as on the plan.
  // No linetype picked draws SOLID on a view (cut-view.js paintElevShape).
  const elevShapeDefaults = () => ({
    ...(shapeDefaults.hatch ? { hatch: shapeDefaults.hatch } : {}),
    ...(shapeDefaults.style ? { style: shapeDefaults.style } : {}),
    ...(shapeDefaults.hatchColor ? { hatchColor: shapeDefaults.hatchColor } : {}),
    ...(shapeDefaults.lineWeight ? { lineWeight: shapeDefaults.lineWeight } : {}),
    ...(shapeDefaults.lineColor ? { lineColor: shapeDefaults.lineColor } : {}),
  });
  // The look of the next shape alone, no drawn one touched.
  const setShapeDefaults = patch => {
    ['hatch', 'style', 'hatchColor', 'lineWeight', 'lineColor'].forEach(key => {
      if (key in patch) shapeDefaults = { ...shapeDefaults, [key]: patch[key] ?? null };
    });
    keepShapeDefaults();
  };
  const writeElevShapeProps = (mark, patch) => {
    const edits = [{ item: mark, before: { ...mark } }];
    Object.entries(patch).forEach(([key, value]) => {
      if (value == null) delete mark[key]; else mark[key] = value;
    });
    undoStack.push({ kind: 'props', edits });
    shapeDefaults = { ...shapeDefaults,
      ...('hatch' in patch ? { hatch: patch.hatch ?? null } : {}),
      ...('style' in patch ? { style: patch.style ?? null } : {}),
      ...('hatchColor' in patch ? { hatchColor: patch.hatchColor ?? null } : {}),
      ...('lineWeight' in patch ? { lineWeight: patch.lineWeight ?? null } : {}),
      ...('lineColor' in patch ? { lineColor: patch.lineColor ?? null } : {}) };
    keepShapeDefaults();
    markDirty();
    showElevMarkProps();
    paint();
  };
  // `next` is the SHAPE key's own panel (showShapeToolProps): `next.write`
  // takes the chips, `next.style` is what a shape with no linetype draws as.
  const elevShapePropsNode = (mark, next = null) => {
    const write = next ? next.write : patch => writeElevShapeProps(mark, patch);
    const R = window.DraftRender2D, LS = window.DraftLineStyles;
    const box = document.createElement('div');
    box.dataset.elevShapeProps = '';
    const title = text => {
      const t = document.createElement('div');
      t.className = 'props-title';
      t.textContent = text;
      return t;
    };
    const chip = (data, text, pressed, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sel-chip';
      Object.entries(data).forEach(([k, v]) => { b.dataset[k] = v; });
      b.textContent = text;
      b.setAttribute('aria-pressed', String(pressed === true));
      b.classList.toggle('lit', pressed === true);
      b.addEventListener('click', onClick);
      return b;
    };
    if (R?.shapeHatches) {
      box.append(title('HATCH'));
      const row = document.createElement('div');
      row.className = 'chip-row';
      const now = R.shapeHatchOf(mark.hatch) ? mark.hatch : null;
      [{ id: null, label: 'NONE' }, ...R.shapeHatches()].forEach(h => {
        row.append(chip({ shapeHatch: h.id || 'none' }, h.id === 'white' ? 'WHITE (MASK)' : h.label, now === h.id,
          () => write({ hatch: h.id })));
      });
      box.append(row);
      box.append(hatchColourRow([mark], write, title));
      // HATCH SCALE is a drawn shape's own, never the next one's.
      if (!next) box.append(hatchScaleRow([mark], write));
    }
    if (LS?.STYLES) {
      box.append(title('LINETYPE'));
      const row = document.createElement('div');
      row.className = 'chip-row';
      const now = LS.styleOf(mark.style) ? mark.style : (next?.style || 'solid');
      LS.STYLES.forEach(st => {
        row.append(chip({ shapeStyle: st.id }, st.name, now === st.id,
          () => write({ style: st.id })));
      });
      box.append(row);
    }
    if (mark.hatch !== 'white') box.append(shapeOutlineRows([mark], write, title));
    return box;
  };

  // ── A LINE'S WEIGHT, COLOUR AND STYLE (Movie, 19 Oct) ─────────────────
  //
  // "for the LINE -- it need some PROPERTIES that can change too. put in 5
  // line weights from thin to thick ... allow the user to select line color
  // from full spectrum as another property, and also if the line is DASHED
  // (stuff above), SOLID, DOT DASHED (property lines / beams), etc" -- and
  // "Add 4.5 XTRA-BOLD". Six weight chips drawn at their own thickness, four
  // style chips, a colour picker with the full spectrum behind it. A change
  // writes every selected line in one undo, and becomes the default for the
  // next line drawn, remembered per browser with the lights.
  const LINE_STYLE_KEY = 'lineStyle';
  let lineDefaults = (() => {
    const LS = window.DraftLineStyles;
    const raw = stored[LINE_STYLE_KEY] || {};
    return LS ? { weight: LS.weightId(raw.weight), style: LS.styleId(raw.style), color: LS.colorHex(raw.color) }
      : { weight: 2, style: 'solid', color: null };
  })();
  const lineStyleDefaults = () => ({
    weight: lineDefaults.weight, style: lineDefaults.style,
    ...(lineDefaults.color ? { color: lineDefaults.color } : {}),
  });
  const keepLineDefaults = () => {
    try {
      const keep = JSON.parse(localStorage.getItem(SKIN_KEY) || '{}');
      localStorage.setItem(SKIN_KEY, JSON.stringify({ ...keep, [LINE_STYLE_KEY]: lineDefaults }));
    } catch { /* a browser refusing storage still keeps it for this tab */ }
  };
  // The defaults on their own, for a pickup that changed no line.
  const setLineDefaults = patch => {
    lineDefaults = { ...lineDefaults, ...patch };
    keepLineDefaults();
  };
  const writeLineStyle = (lines, patch) => {
    const edits = lines.map(line => ({ item: line, before: { ...line } }));
    lines.forEach(line => {
      Object.entries(patch).forEach(([key, value]) => {
        if (value == null) delete line[key]; else line[key] = value;
      });
    });
    undoStack.push({ kind: 'props', edits });
    // Arrow ends belong to the lines picked, never the next line drawn; so
    // does CONSTRUCTION LINE, so a new line always shows on the sheets.
    const { arrows: _arrows, constructionLine: _construction, ...lasting } = patch;
    lineDefaults = { ...lineDefaults, ...lasting };
    keepLineDefaults();
    markDirty();
    paint();
  };
  // `opts.refresh` rebuilds the panels after a chip (the plan's selection
  // panel by default; a line held on an elevation rebuilds its own),
  // `opts.lengthOf` measures one line, `opts.note` is the foot line.
  // ── A JOIST CALLOUT'S WORDS AND SIDE (jb, 25 Nov 2026) ─────────────────
  // "allow the user to delete the default floor [text] and either add to
  // that floor text or delete it and change to what he wants". The words
  // start as the floor's (`defaultText`); RESET hands them back. TEXT ABOVE /
  // BELOW puts them on either side of the arrow. One UNDO a change.
  const writeJoistCallout = (lines, patch) => {
    const edits = lines.map(line => ({ item: line, before: { ...line, joist: { ...line.joist } } }));
    lines.forEach(line => { line.joist = { ...line.joist, ...patch }; });
    undoStack.push({ kind: 'props', edits });
    markDirty();
    paint();
  };
  const joistCalloutPropsNode = lines => {
    const box = document.createElement('div');
    const title = text => {
      const t = document.createElement('div');
      t.className = 'props-title';
      t.textContent = text;
      return t;
    };
    const len = Math.max(...lines.map(line => Math.hypot(line.end.x - line.start.x, line.end.z - line.start.z)));
    const span = title(`SPAN ${feetLabel(len)}`);
    span.dataset.propSpan = '';
    box.append(span);
    box.append(title('TEXT'));
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'prop-field';
    input.dataset.joistText = '';
    input.maxLength = 200;
    const same = lines.every(line => line.joist.text === lines[0].joist.text);
    input.value = same ? lines[0].joist.text : '';
    input.placeholder = same ? 'TYPE THE JOISTS, OR LEAVE IT BLANK' : '(DIFFERENT ON EACH)';
    const commit = () => {
      const text = input.value.replace(/\s+/g, ' ').trim();
      if (lines.every(line => line.joist.text === text)) return;
      writeJoistCallout(lines, { text });
      showSelectionProps();
    };
    input.addEventListener('change', commit);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); input.blur(); } });
    box.append(input);
    const row = document.createElement('div');
    row.className = 'chip-row';
    const chip = (data, text, pressed, onClick, tip) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sel-chip';
      Object.entries(data).forEach(([k, v]) => { b.dataset[k] = v; });
      b.textContent = text;
      b.title = tip;
      b.setAttribute('aria-pressed', String(pressed === true));
      b.classList.toggle('lit', pressed === true);
      b.addEventListener('click', onClick);
      return b;
    };
    const sideNow = lines.every(line => line.joist.side === lines[0].joist.side) ? lines[0].joist.side : null;
    ['above', 'below'].forEach(side => {
      row.append(chip({ joistSide: side }, `TEXT ${side.toUpperCase()}`, sideNow === side, () => {
        if (sideNow !== side) { writeJoistCallout(lines, { side }); showSelectionProps(); }
      }, side === 'above' ? 'The words on top of the arrow' : 'The words under the arrow'));
    });
    const isDefault = lines.every(line => line.joist.text === line.joist.defaultText);
    const reset = chip({ joistReset: '' }, 'RESET', false, () => {
      const edits = lines.map(line => ({ item: line, before: { ...line, joist: { ...line.joist } } }));
      lines.forEach(line => { line.joist = { ...line.joist, text: line.joist.defaultText }; });
      undoStack.push({ kind: 'props', edits });
      markDirty();
      paint();
      showSelectionProps();
    }, 'Back to the words the floor gave it');
    reset.disabled = isDefault;
    row.append(reset);
    box.append(row);
    const hint = title('DRAG IT ANYWHERE. ROTATE, COPY / PASTE AND DELETE LIKE ANY LINE.');
    hint.dataset.joistHint = '';
    box.append(hint);
    return box;
  };
  // `opts.next` is the LINE key's own panel (showLineToolProps): the same
  // chips setting the next line, with no length and no arrows to show, and
  // `opts.write` where a chip goes instead of onto drawn lines.
  const linePropsNode = (lines, opts = {}) => {
    const refresh = opts.refresh || (() => showSelectionProps());
    const write = opts.write || (patch => writeLineStyle(lines, patch));
    const LS = window.DraftLineStyles;
    const box = document.createElement('div');
    // AN ARC'S LENGTH IS ALONG THE CURVE, and it shows its RADIUS (jb, 11
    // Nov, arcs in the LINE run); a straight line measures its chord.
    const G = window.DraftGeometry2D;
    const arcOf = line => (line.bulge && G?.lineArc ? G.lineArc(line) : null);
    const total = lines.reduce((sum, line) => sum
      + (opts.lengthOf ? opts.lengthOf(line)
        : (arcOf(line)?.length ?? Math.hypot(line.end.x - line.start.x, line.end.z - line.start.z))), 0);
    const len = document.createElement('div');
    len.dataset.propSpan = '';
    len.className = 'props-title';
    len.textContent = `${lines.length > 1 ? 'TOTAL ' : ''}LENGTH ${feetLabel(total)}`;
    if (!opts.next) box.append(len);
    const radii = (opts.lengthOf ? [] : lines.map(arcOf)).filter(Boolean).map(a => a.r);
    if (radii.length) {
      const same = radii.every(r => Math.abs(r - radii[0]) < 1e-6);
      const rad = document.createElement('div');
      rad.dataset.propRadius = '';
      rad.className = 'props-title';
      rad.textContent = same ? `RADIUS ${feetLabel(radii[0])}` : `RADIUS ${feetLabel(Math.min(...radii))} TO ${feetLabel(Math.max(...radii))}`;
      box.append(rad);
    }
    // STRAIGHTEN (jb, 21 Dec 2026): a piece bent by its middle diamond, or
    // drawn as an arc, back to a straight line between its own two ends.
    if (!opts.lengthOf && typeof straightenLines === 'function' && lines.some(line => line.bulge)) {
      const row = document.createElement('div');
      row.className = 'chip-row';
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'sel-chip';
      chip.dataset.lineStraighten = '';
      chip.textContent = 'STRAIGHTEN';
      chip.title = 'Put the bent pieces back to straight lines between their ends (UNDO bends them again)';
      chip.addEventListener('click', () => { straightenLines(lines); });
      row.append(chip);
      box.append(row);
    }
    // MAKE SHAPE (jb, 11 Nov): lines that chain into one closed ring become
    // one AREA / SHAPE with the same outline, arcs and all (19-line-arcs.js
    // linesToShape). Greyed, with the reason, when they make no ring.
    if (!opts.lengthOf && typeof linesRingLoop === 'function' && lines.length >= 2) {
      const ring = linesRingLoop(lines);
      const row = document.createElement('div');
      row.className = 'chip-row';
      const make = document.createElement('button');
      make.type = 'button';
      make.className = 'sel-chip';
      make.dataset.makeShape = '';
      make.textContent = 'MAKE SHAPE';
      make.disabled = !ring.points;
      make.title = ring.points ? 'Replace these lines with one filled AREA / SHAPE of the same outline (UNDO puts the lines back)'
        : `These lines make no closed ring: ${ring.why}`;
      make.addEventListener('click', () => { linesToShape(lines); });
      row.append(make);
      box.append(row);
    }
    if (LS) {
      const same = key => (lines.every(l => (l[key] ?? null) === (lines[0][key] ?? null)) ? (lines[0][key] ?? null) : undefined);
      const weightNow = same('weight') === undefined ? undefined : LS.weightId(same('weight'));
      const styleNow = same('style') === undefined ? undefined : LS.styleId(same('style'));
      const colorNow = same('color');
      const title = text => {
        const t = document.createElement('div');
        t.className = 'props-title';
        t.textContent = text;
        return t;
      };
      // WEIGHT: six chips, each with a stroke of its own thickness.
      box.append(title('WEIGHT'));
      const weights = document.createElement('div');
      weights.className = 'chip-row';
      LS.WEIGHTS.forEach(w => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'sel-chip';
        chip.dataset.lineWeight = String(w.id);
        chip.title = `${w.name} \u2014 ${w.px} px`;
        chip.setAttribute('aria-pressed', String(weightNow === w.id));
        chip.classList.toggle('lit', weightNow === w.id);
        const bar = document.createElement('span');
        bar.style.cssText = `display:inline-block;width:22px;height:${w.px}px;background:currentColor;vertical-align:middle;margin-right:5px;`;
        chip.append(bar, document.createTextNode(w.name));
        chip.addEventListener('click', () => { write({ weight: w.id }); refresh(); });
        weights.append(chip);
      });
      box.append(weights);
      // STYLE: solid, dashed, dot dash, dotted.
      box.append(title('STYLE'));
      const styles = document.createElement('div');
      styles.className = 'chip-row';
      LS.STYLES.forEach(st => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'sel-chip';
        chip.dataset.lineStyle = st.id;
        chip.setAttribute('aria-pressed', String(styleNow === st.id));
        chip.classList.toggle('lit', styleNow === st.id);
        chip.textContent = st.name;
        chip.addEventListener('click', () => { write({ style: st.id }); refresh(); });
        styles.append(chip);
      });
      box.append(styles);
      // ARROWS (jb, 16 Nov: "put ARROWS on each one of the lines or just
      // one of the ends"). START is the end the line was drawn FROM (its
      // first click), END the end it was drawn TO -- never left or right,
      // which turn round with the line. Each chip shows its own line.
      if (LS.ARROWS && !opts.next) {
        const arrowsNow = (() => {
          const first = LS.arrowsId(lines[0].arrows);
          return lines.every(l => LS.arrowsId(l.arrows) === first) ? first : undefined;
        })();
        box.append(title('ARROWS'));
        const arrows = document.createElement('div');
        arrows.className = 'chip-row';
        const GLYPH = { none: '\u2014\u2014', start: '\u25c0\u2014', end: '\u2014\u25b6', both: '\u25c0\u25b6' };
        const TIP = {
          none: 'No arrowheads',
          start: 'Arrowhead on the START end: the end you clicked first',
          end: 'Arrowhead on the END end: the end you clicked last',
          both: 'Arrowheads on both ends',
        };
        LS.ARROWS.forEach(a => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'sel-chip';
          chip.dataset.lineArrows = a.id;
          chip.title = TIP[a.id];
          chip.setAttribute('aria-pressed', String(arrowsNow === a.id));
          chip.classList.toggle('lit', arrowsNow === a.id);
          chip.textContent = `${GLYPH[a.id]} ${a.name}`;
          chip.addEventListener('click', () => {
            writeLineStyle(lines, { arrows: a.id === 'none' ? null : a.id });
            refresh();
          });
          arrows.append(chip);
        });
        box.append(arrows);
        const hint = document.createElement('div');
        hint.className = 'props-title';
        hint.dataset.lineArrowsHint = '';
        hint.textContent = 'START = THE END YOU CLICKED FIRST. END = THE END YOU CLICKED LAST.';
        box.append(hint);
      }
      // LINE OR CONSTRUCTION LINE (jb, 14 Dec 2026: "SHOW ON CONST. LAYOUT /
      // DON'T SHOW ON CONST. LAYOUT ... or how about call it CONSTRUCTION
      // LINE (don't show) and then just LINE (show)"). A CONSTRUCTION LINE
      // draws in MODEL, lighter, and is left off every CONSTRUCTION LAYOUT
      // sheet, print and PDF (LAYOUT.html _seenAsPlan). A line held on
      // E1-E4 or a section has it too (jb, 21 Dec 2026: "i'd like them in
      // the sections and elevations too ... but not seen when printed").
      // Drawn red and orange in MODEL (line-styles.js strokeConstruction).
      {
        const kindNow = (() => {
          const first = lines[0].constructionLine === true;
          return lines.every(l => (l.constructionLine === true) === first) ? (first ? 'construction' : 'line') : undefined;
        })();
        box.append(title('ON CONSTRUCTION LAYOUT'));
        const kinds = document.createElement('div');
        kinds.className = 'chip-row';
        kinds.dataset.propRow = 'line-construction';
        [
          { id: 'line', name: 'LINE', tip: 'Shows on the CONSTRUCTION LAYOUT sheets, prints and PDFs' },
          { id: 'construction', name: 'CONSTRUCTION LINE', tip: 'Drawn here in MODEL only (red and orange): left off the CONSTRUCTION LAYOUT, REAL ESTATE PLAN, prints and PDFs' },
        ].forEach(k => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'sel-chip';
          chip.dataset.lineConstruction = k.id;
          chip.title = k.tip;
          chip.setAttribute('aria-pressed', String(kindNow === k.id));
          chip.classList.toggle('lit', kindNow === k.id);
          chip.textContent = k.name;
          chip.addEventListener('click', () => {
            write({ constructionLine: k.id === 'construction' ? true : null });
            refresh();
          });
          kinds.append(chip);
        });
        box.append(kinds);
      }
      // COLOUR: the full spectrum, and SKIN to hand the line back to the
      // page's own ink.
      box.append(title('COLOUR'));
      const colours = document.createElement('div');
      colours.className = 'chip-row';
      const pick = document.createElement('input');
      pick.type = 'color';
      pick.dataset.lineColor = '';
      pick.value = colorNow || '#ff0000';
      pick.title = 'Line colour';
      // THE PICKER PREVIEWS AS IT DRAGS AND WRITES ONCE ON RELEASE: every
      // 'input' paints the colour live without an undo step, and 'change'
      // puts the lines back to where they were and writes the one change,
      // so a single UNDO takes the whole pick back.
      let preview = null;
      pick.addEventListener('input', () => {
        if (!preview) preview = lines.map(line => [line, line.color ?? null]);
        lines.forEach(line => { line.color = LS.colorHex(pick.value); });
        paint();
      });
      pick.addEventListener('change', () => {
        if (preview) { preview.forEach(([line, was]) => { if (was == null) delete line.color; else line.color = was; }); preview = null; }
        write({ color: LS.colorHex(pick.value) });
        refresh();
      });
      colours.append(pick);
      const skinChip = document.createElement('button');
      skinChip.type = 'button';
      skinChip.className = 'sel-chip';
      skinChip.dataset.lineColorSkin = '';
      skinChip.setAttribute('aria-pressed', String(colorNow === null));
      skinChip.classList.toggle('lit', colorNow === null);
      skinChip.textContent = 'SKIN';
      skinChip.title = 'The page\'s own line ink';
      skinChip.addEventListener('click', () => { write({ color: null }); refresh(); });
      colours.append(skinChip);
      box.append(colours);
    }
    const note = document.createElement('div');
    note.dataset.propNote = '';
    note.className = 'props-title';
    note.textContent = opts.note || 'A LINE IS TWO POINTS. DRAG AN END TO CHANGE IT.';
    box.append(note);
    return box;
  };

  // A LINE HELD ON AN ELEVATION OR SECTION (jb, 19 Nov: "can we show the
  // LINE OBJ / PROP in the elevations too"): the plan line's panel on the
  // mark itself. The mark carries the same four fields (drawing-format
  // elevationMarks), cut-view paints them, and a chip is one UNDO as on the
  // plan. Its length is in the view's own feet.
  // ── A WINDOW OR DOOR SIZE TAG ON THE VIEW (jb, 4 Dec 2026) ─────────────
  //
  // "allow the user to change the scale of the text and move the text (if it
  // lands in bad spot)". One tag at a time (jb's pick on the card): TEXT
  // [-] N% [+] in the dims' own steps, and TEXT BACK to the middle of the
  // opening at the size it picks by itself. The record keeps `elevTag`
  // (drawing-format.js); cut-view.js drawSizeTag reads it on every view and
  // sheet.
  const writeElevTag = (f, change) => {
    const before = { ...f, ...(f.elevTag ? { elevTag: { ...f.elevTag } } : {}) };
    const tag = { ...(f.elevTag || {}) };
    change(tag);
    if (!(Math.abs(Number(tag.along) || 0) > 1e-6)) delete tag.along;
    if (!(Math.abs(Number(tag.up) || 0) > 1e-6)) delete tag.up;
    if (!(Number(tag.size) > 0) || Math.abs(tag.size - 1) < 1e-6) delete tag.size;
    if (Object.keys(tag).length) f.elevTag = tag; else delete f.elevTag;
    undoStack.push({ kind: 'props', edits: [{ item: f, before }] });
    markDirty();
    showElevMarkProps();
    paint();
  };
  const elevTagPropsNode = f => {
    const box = document.createElement('div');
    box.dataset.propPanel = 'elev-tag';
    const title = document.createElement('div');
    title.className = 'props-title';
    title.textContent = 'TEXT';
    box.append(title);
    const row = document.createElement('div');
    row.className = 'chip-row';
    row.dataset.propRow = 'elev-tag-text';
    const sizeNow = Number(f.elevTag?.size) > 0 ? Number(f.elevTag.size) : 1;
    const step = by => {
      const at = DIM_TEXT_SIZES.indexOf(sizeNow);
      const near = at >= 0 ? at : DIM_TEXT_SIZES.reduce((best, s, i) =>
        Math.abs(s - sizeNow) < Math.abs(DIM_TEXT_SIZES[best] - sizeNow) ? i : best, 0);
      const i = Math.min(DIM_TEXT_SIZES.length - 1, Math.max(0, near + by));
      // 100% IS AUTO: the 9 px tag, stepped down to 8 or 7 to fit.
      writeElevTag(f, tag => { tag.size = DIM_TEXT_SIZES[i]; });
    };
    const less = document.createElement('button');
    less.type = 'button'; less.className = 'sel-chip'; less.dataset.elevTagSize = '-1'; less.textContent = '\u2212';
    less.title = 'Smaller text';
    less.disabled = sizeNow <= DIM_TEXT_SIZES[0];
    less.addEventListener('click', () => step(-1));
    const shown = document.createElement('span');
    shown.className = 'sel-help';
    shown.dataset.elevTagSizeShown = '';
    shown.textContent = f.elevTag?.size ? `${Math.round(sizeNow * 100)}%` : '100%';
    shown.style.minWidth = '3.5em';
    shown.style.textAlign = 'center';
    const more = document.createElement('button');
    more.type = 'button'; more.className = 'sel-chip'; more.dataset.elevTagSize = '1'; more.textContent = '+';
    more.title = 'Bigger text';
    more.disabled = sizeNow >= DIM_TEXT_SIZES[DIM_TEXT_SIZES.length - 1];
    more.addEventListener('click', () => step(1));
    const back = document.createElement('button');
    back.type = 'button'; back.className = 'sel-chip'; back.dataset.elevTagBack = ''; back.textContent = 'TEXT BACK';
    back.title = 'Put the size back in the middle of the opening, at the size it picks by itself';
    back.disabled = !f.elevTag;
    back.addEventListener('click', () => writeElevTag(f, tag => { delete tag.along; delete tag.up; delete tag.size; }));
    row.append(less, shown, more, back);
    box.append(row);
    const hint = document.createElement('div');
    hint.className = 'sel-help';
    hint.dataset.propRow = 'elev-tag-hint';
    hint.textContent = f.elevTag && (f.elevTag.along || f.elevTag.up)
      ? 'MOVED BY HAND: DRAG IT AGAIN, OR TEXT BACK. LAYOUT AND PRINTS FOLLOW.'
      : 'DRAG THE SIZE TO MOVE IT. LAYOUT AND PRINTS FOLLOW.';
    box.append(hint);
    return box;
  };
  // WORDS TYPED RIGHT IN OBJ / PROP (jb, 14 Dec 2026: "in OBJ PROP for the
  // dimensions ... change the text or add to it (so i can make a HEADROOM
  // dimension on my own and HEEL dimensions too)"). The same box as the
  // double-click on the figure: it shows what the dim reads now; type words
  // before or after the figure (6'-10" HEADROOM), or new words outright;
  // blank is the measured figure again. ENTER (or leaving the box) keeps it,
  // Esc puts it back. `apply(value, template)` writes it, one UNDO step.
  const dimWordsField = ({ figure, template, apply, key }) => {
    const F = window.DraftFormatters;
    const shown = F.dimensionText(figure, template);
    const row = document.createElement('div');
    row.className = 'chip-row';
    row.dataset.propRow = `${key}-words-field`;
    const box = document.createElement('input');
    box.type = 'text';
    box.dataset.dimWordsField = key;
    box.value = shown;
    box.placeholder = figure;
    box.title = 'What the dimension reads. Add words before or after the figure (6\'-10" HEADROOM, 1\'-0" HEEL), or type new words. Clear it for the measured figure. ENTER keeps it, Esc puts it back.';
    box.style.cssText = 'flex:1 1 auto;min-width:0;width:100%;font:inherit;padding:3px 4px;';
    let settled = false;
    const keep = () => {
      if (settled) return;
      settled = true;
      if (box.value.trim() === shown.trim()) return;
      apply(box.value, F.dimensionTemplate(box.value, figure));
    };
    box.addEventListener('keydown', ev => {
      ev.stopPropagation();
      if (ev.key === 'Enter') { ev.preventDefault(); keep(); box.blur(); }
      if (ev.key === 'Escape') { ev.preventDefault(); box.value = shown; settled = true; box.blur(); }
    });
    box.addEventListener('blur', keep);
    row.append(box);
    return row;
  };
  // A DIMENSION HELD ON AN ELEVATION OR SECTION (jb, 12 Dec 2026): its
  // number drags on the view; TEXT BACK puts it in the middle of its line.
  // jb, 14 Dec 2026: its TEXT size [-] N% [+] as the plan's, and its WORDS
  // typed here as well as by double-clicking the number.
  const writeElevDim = (mark, change) => {
    undoStack.push({ kind: 'props', edits: [{ item: mark, before: { ...mark, ...(mark.textAt ? { textAt: { ...mark.textAt } } : {}) } }] });
    change(mark);
    markDirty();
    showElevMarkProps();
    paint();
  };
  // A HELD AUTOMATIC HEADROOM DIMENSION (jb, 14 Dec 2026: held, OBJ / PROP
  // still said PICK ANYTHING). It has no record of its own -- the section
  // draws it from the stair and what is over it -- so the panel says what it
  // reads, gives its COLOUR (kept on the cut) and DELETE. Its size is the view's
  // dimension size (cut-view viewDimTextPx).
  const elevHeadroomLookRows = (cut, key) => {
    const frag = document.createDocumentFragment();
    const LS = window.DraftLineStyles;
    const CV = window.DraftCutView;
    const SIZES = (CV && CV.HEADROOM_TEXT_SIZES) || [0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
    const lookNow = (CV && typeof CV.headroomLookOf === 'function' ? CV.headroomLookOf(cut, key) : null) || {};
    const writeLook = patch => {
      if (!cut.headroomLook || typeof cut.headroomLook !== 'object') cut.headroomLook = {};
      const map = cut.headroomLook;
      const next = { ...lookNow };
      Object.entries(patch).forEach(([k, v]) => { if (v == null || v === false) delete next[k]; else next[k] = v; });
      undoStack.push({ kind: 'props', edits: [{ item: map, before: { ...map } }] });
      if (Object.keys(next).length) map[key] = next; else delete map[key];
      markDirty();
      showElevMarkProps();
      paint();
    };
    const chip = (text, data, lit, title, onClick) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sel-chip';
      Object.entries(data).forEach(([k, v]) => { b.dataset[k] = v; });
      b.textContent = text;
      b.title = title;
      b.setAttribute('aria-pressed', String(Boolean(lit)));
      b.classList.toggle('lit', Boolean(lit));
      b.addEventListener('click', onClick);
      return b;
    };
    const title = text => {
      const t = document.createElement('div');
      t.className = 'props-title';
      t.textContent = text;
      return t;
    };
    // LINE: MATCH DIMS, AUTO, or one of the six weights.
    frag.append(title('LINE'));
    const lRow = document.createElement('div');
    lRow.className = 'chip-row';
    lRow.dataset.propRow = 'elev-headroom-line';
    lRow.append(chip('MATCH DIMS', { elevHeadroomMatchDims: '' }, lookNow.matchDims,
      'Draw this line and its ends the way the other dimensions on this view are drawn (follows the DIMS pick)',
      () => writeLook({ matchDims: !lookNow.matchDims, lineWeight: null })));
    lRow.append(chip('AUTO', { elevHeadroomLineAuto: '' }, !lookNow.matchDims && !lookNow.lineWeight,
      'The headroom line as it always was: 2 px on MODEL, 1 px on the sheets',
      () => writeLook({ matchDims: null, lineWeight: null })));
    (LS && LS.WEIGHTS ? LS.WEIGHTS : []).forEach(w => {
      const b = chip('', { elevHeadroomWeight: String(w.id) }, !lookNow.matchDims && lookNow.lineWeight === w.id,
        `${w.name} \u2014 ${w.px} px`, () => writeLook({ matchDims: null, lineWeight: w.id }));
      const bar = document.createElement('span');
      bar.style.cssText = `display:inline-block;width:22px;height:${w.px}px;background:currentColor;vertical-align:middle;margin-right:5px;`;
      b.append(bar, document.createTextNode(w.name));
      lRow.append(b);
    });
    frag.append(lRow);
    // TEXT: MATCH TEXT, or its own size against the dimension size.
    frag.append(title('TEXT'));
    const tRow = document.createElement('div');
    tRow.className = 'chip-row';
    tRow.dataset.propRow = 'elev-headroom-text';
    tRow.append(chip('MATCH TEXT', { elevHeadroomMatchText: '' }, lookNow.matchText,
      'Letter this figure the way the other dimensions on this view are lettered (follows the DIMS and TEXT picks)',
      () => writeLook({ matchText: !lookNow.matchText, textSize: null })));
    const sizeNow = lookNow.matchText ? 1 : (Number(lookNow.textSize) > 0 ? Number(lookNow.textSize) : 1);
    const step = by => {
      const at = SIZES.indexOf(sizeNow);
      const near = at >= 0 ? at : SIZES.indexOf(1);
      const v = SIZES[Math.min(SIZES.length - 1, Math.max(0, near + by))];
      writeLook({ matchText: null, textSize: v === 1 ? null : v });
    };
    const less = chip('\u2212', { elevHeadroomSize: '-1' }, false, 'Smaller text', () => step(-1));
    less.disabled = sizeNow <= SIZES[0];
    const shown = document.createElement('span');
    shown.className = 'sel-help';
    shown.dataset.elevHeadroomSizeShown = '';
    shown.textContent = `${Math.round(sizeNow * 100)}%`;
    shown.style.minWidth = '3.5em';
    shown.style.textAlign = 'center';
    const more = chip('+', { elevHeadroomSize: '1' }, false, 'Bigger text', () => step(1));
    more.disabled = sizeNow >= SIZES[SIZES.length - 1];
    // TEXT BACK: words dragged off their spot go back beside the line.
    const back = chip('TEXT BACK', { elevHeadroomTextBack: '' }, false,
      'Put the words back beside the headroom line', () => writeLook({ textAt: null }));
    back.disabled = !lookNow.textAt;
    tRow.append(less, shown, more, back);
    frag.append(tRow);
    return frag;
  };
  const elevHeadroomPropsNode = key => {
    const box = document.createElement('div');
    box.dataset.propRow = 'elev-headroom';
    let said = [];
    try { said = JSON.parse((typeof canvas !== 'undefined' && canvas.getAttribute('data-section-headroom')) || '[]'); } catch (_) { said = []; }
    const m = said.find(x => x && x.key === key);
    const reads = document.createElement('div');
    reads.className = 'sel-help';
    reads.dataset.elevHeadroomReads = '';
    const band = m ? { green: 'MEETS THE STANDARDS HEADROOM', yellow: 'UNDER THE STANDARDS HEADROOM', red: 'UNDER 1950 MM (6\'-4 3/4")' }[m.band] : '';
    reads.textContent = m ? `${feetLabel(m.h)} HEADROOM${band ? ` \u2014 ${band}` : ''}` : 'HEADROOM';
    box.append(reads);
    // ITS COLOUR (jb, 21 Dec 2026: "can i also select the GREEN HEADROOM
    // dim to change the color"): the cut keeps `headroomInk[key]`; AUTO goes
    // back to green / yellow / red by the reading. MODEL's screen only --
    // LAYOUT and prints stay black and white.
    const cut = typeof activeCut === 'function' ? activeCut() : null;
    if (cut) {
      const cTitle = document.createElement('div');
      cTitle.className = 'props-title';
      cTitle.textContent = 'COLOUR';
      box.append(cTitle);
      const CV = window.DraftCutView;
      const inkNow = CV && typeof CV.headroomInkOf === 'function' ? CV.headroomInkOf(cut, key) : null;
      const bandInk = m ? { green: '#1d9a3e', yellow: '#e0b000', red: '#d8262b' }[m.band] : null;
      const writeInk = value => {
        if (!cut.headroomInk || typeof cut.headroomInk !== 'object') cut.headroomInk = {};
        const map = cut.headroomInk;
        if ((map[key] ?? null) === (value ?? null)) return;
        undoStack.push({ kind: 'props', edits: [{ item: map, before: { ...map } }] });
        if (value == null) delete map[key]; else map[key] = value;
        markDirty();
        showElevMarkProps();
        paint();
      };
      const cRow = document.createElement('div');
      cRow.className = 'chip-row';
      const pick = document.createElement('input');
      pick.type = 'color';
      pick.dataset.elevHeadroomColor = '';
      pick.value = inkNow || bandInk || '#1d9a3e';
      pick.title = 'Colour of this headroom dimension on MODEL';
      let was;
      pick.addEventListener('input', () => {
        if (!cut.headroomInk || typeof cut.headroomInk !== 'object') cut.headroomInk = {};
        if (was === undefined) was = cut.headroomInk[key] ?? null;
        cut.headroomInk[key] = pick.value.toLowerCase();
        paint();
      });
      pick.addEventListener('change', () => {
        if (was !== undefined) { if (was == null) delete cut.headroomInk[key]; else cut.headroomInk[key] = was; was = undefined; }
        writeInk(pick.value.toLowerCase());
      });
      const auto = document.createElement('button');
      auto.type = 'button'; auto.className = 'sel-chip'; auto.dataset.elevHeadroomColorAuto = '';
      auto.textContent = 'AUTO';
      auto.title = 'Green / yellow / red by the reading';
      auto.setAttribute('aria-pressed', String(!inkNow));
      auto.classList.toggle('lit', !inkNow);
      auto.addEventListener('click', () => writeInk(null));
      cRow.append(pick, auto);
      box.append(cRow);
    }
    // ITS LINE AND TEXT (jb, 21 Dec 2026: "i need to be able to change the
    // thickness of the dimension line and text too. can we have another
    // choice to MATCH TEXT and MATCH DIMS to main dims"): the cut keeps
    // `headroomLook[key]`. MATCH DIMS draws the line as the view's own
    // dimensions are (the DIMS pick); MATCH TEXT letters the figure as they
    // are (the DIMS and TEXT picks). AUTO is the look it always had.
    if (cut) box.append(elevHeadroomLookRows(cut, key));
    const row = document.createElement('div');
    row.className = 'chip-row';
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'sel-chip'; del.dataset.elevHeadroomDelete = ''; del.textContent = 'DELETE';
    del.title = 'Take this headroom dimension off this section (UNDO brings it back)';
    del.addEventListener('click', () => { if (typeof deleteElevHeadroom === 'function') deleteElevHeadroom(); });
    row.append(del);
    box.append(row);
    const hint = document.createElement('div');
    hint.className = 'sel-help';
    hint.textContent = 'DRAWN BY THE SECTION FROM THE STAIR NOSING TO THE NEAREST CEILING OR BEAM CORNER. DELETE TAKES IT OFF THIS SECTION; UNDO BRINGS IT BACK.';
    box.append(hint);
    return box;
  };
  // TICKS AND LINES, each [-] N% [+] as TEXT (jb, 27 Dec 2026): the size of
  // the slashes or arrowheads, and the length of the two lines that point at
  // what is measured. `items` are plan dimensions or one view mark; `write`
  // is that kind's own, so each press is one UNDO.
  // TEXT, TICKS AND LINES TOGETHER ("or maybe change the text and dims at the
  // same time"): one press puts all three at the one size.
  const DIM_PARTS = Object.freeze([
    { key: 'all', keys: ['textSize', 'tickSize', 'lineLen'], title: 'ALL TOGETHER: TEXT, TICKS, LINES', less: 'Everything on it smaller', more: 'Everything on it bigger' },
    { key: 'tickSize', title: 'TICKS', less: 'Smaller ticks', more: 'Bigger ticks' },
    { key: 'lineLen', title: 'LINES', less: 'Shorter lines, from the end that points at the work', more: 'Longer lines, toward the work' },
  ]);
  const dimPartRows = (items, write) => {
    const sizes = [0.25, ...DIM_TEXT_SIZES];
    const box = document.createElement('div');
    DIM_PARTS.forEach(part => {
      const title = document.createElement('div');
      title.className = 'props-title';
      title.textContent = part.title;
      const row = document.createElement('div');
      row.className = 'chip-row';
      row.dataset.propRow = `dim-${part.key}`;
      const keys = part.keys || [part.key];
      const said = items.flatMap(item => keys.map(key => window.DraftRender2D.dimensionPart2D(item, key)));
      const now = said.every(v => v === said[0]) ? said[0] : null;
      const step = by => {
        const near = sizes.reduce((best, s, i) => (Math.abs(s - (now ?? 1)) < Math.abs(sizes[best] - (now ?? 1)) ? i : best), 0);
        const to = sizes[Math.min(sizes.length - 1, Math.max(0, near + by))];
        write(item => keys.forEach(key => { if (to === 1) delete item[key]; else item[key] = to; }));
      };
      const chip = (by, face, said, off) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'sel-chip'; b.textContent = face; b.title = said; b.disabled = off;
        b.dataset.dimPart = `${part.key}${by}`;
        b.addEventListener('click', () => step(by));
        return b;
      };
      const shown = document.createElement('span');
      shown.className = 'sel-help';
      shown.dataset.dimPartShown = part.key;
      shown.textContent = now == null ? 'DIFFER' : `${Math.round(now * 100)}%`;
      shown.style.minWidth = '3.5em';
      shown.style.textAlign = 'center';
      row.append(chip(-1, '\u2212', part.less, now != null && now <= sizes[0]), shown,
        chip(1, '+', part.more, now != null && now >= sizes[sizes.length - 1]));
      box.append(title, row);
    });
    return box;
  };
  const elevDimPropsNode = mark => {
    const box = document.createElement('div');
    box.dataset.propRow = 'elev-dim';
    const tTitle = document.createElement('div');
    tTitle.className = 'props-title';
    tTitle.textContent = 'TEXT';
    box.append(tTitle);
    const row = document.createElement('div');
    row.className = 'chip-row';
    row.dataset.propRow = 'elev-dim-text';
    const sizeNow = Number(mark.textSize) > 0 ? Number(mark.textSize) : 1;
    const sizeStep = by => {
      const at = DIM_TEXT_SIZES.indexOf(sizeNow);
      const near = at >= 0 ? at : DIM_TEXT_SIZES.reduce((best, s, i) =>
        Math.abs(s - sizeNow) < Math.abs(DIM_TEXT_SIZES[best] - sizeNow) ? i : best, 0);
      const i = Math.min(DIM_TEXT_SIZES.length - 1, Math.max(0, near + by));
      writeElevDim(mark, m => { if (DIM_TEXT_SIZES[i] === 1) delete m.textSize; else m.textSize = DIM_TEXT_SIZES[i]; });
    };
    const less = document.createElement('button');
    less.type = 'button'; less.className = 'sel-chip'; less.dataset.elevDimSize = '-1'; less.textContent = '−';
    less.title = 'Smaller text';
    less.disabled = sizeNow <= DIM_TEXT_SIZES[0];
    less.addEventListener('click', () => sizeStep(-1));
    const shownSize = document.createElement('span');
    shownSize.className = 'sel-help';
    shownSize.dataset.elevDimSizeShown = '';
    shownSize.textContent = `${Math.round(sizeNow * 100)}%`;
    shownSize.style.minWidth = '3.5em';
    shownSize.style.textAlign = 'center';
    const more = document.createElement('button');
    more.type = 'button'; more.className = 'sel-chip'; more.dataset.elevDimSize = '1'; more.textContent = '+';
    more.title = 'Bigger text';
    more.disabled = sizeNow >= DIM_TEXT_SIZES[DIM_TEXT_SIZES.length - 1];
    more.addEventListener('click', () => sizeStep(1));
    const back = document.createElement('button');
    back.type = 'button'; back.className = 'sel-chip'; back.dataset.elevDimBack = ''; back.textContent = 'TEXT BACK';
    back.title = 'Put the number back in the middle of its line';
    back.disabled = !mark.textAt;
    back.addEventListener('click', () => { if (mark.textAt) writeElevDim(mark, m => { delete m.textAt; }); });
    // FLIP: the number turned end for end, to read the same way as the
    // dimension beside it (jb, 14 Dec 2026).
    const flip = document.createElement('button');
    flip.type = 'button'; flip.className = 'sel-chip'; flip.dataset.elevDimFlip = ''; flip.textContent = 'FLIP TEXT';
    flip.title = 'Turn the number end for end, to read the same way as the dimension beside it';
    flip.setAttribute('aria-pressed', String(!!mark.textFlip));
    flip.addEventListener('click', () => writeElevDim(mark, m => { if (m.textFlip) delete m.textFlip; else m.textFlip = true; }));
    row.append(less, shownSize, more, back, flip);
    box.append(row);
    box.append(dimPartRows([mark], change => writeElevDim(mark, change)));
    // ITS WORDS (jb, 13 Dec 2026 double-click; 14 Dec typed right here).
    const wTitle = document.createElement('div');
    wTitle.className = 'props-title';
    wTitle.textContent = 'WORDS';
    box.append(wTitle);
    const plate = (typeof elevDimPlates !== 'undefined' ? elevDimPlates : []).find(p => p.id === String(mark.id));
    const figure = typeof plate?.figure === 'string' ? plate.figure
      : feetLabel(Math.hypot(mark.lb.u - mark.la.u, mark.lb.e - mark.la.e));
    box.append(dimWordsField({ figure, template: mark.text, key: 'elev-dim', apply: (value, template) => {
      if (!(drawing.elevationMarks || []).includes(mark)) return;
      setDimWords(mark, template, figure);
      showElevMarkProps();
      paint();
    } }));
    const wRow = document.createElement('div');
    wRow.className = 'chip-row';
    const plain = document.createElement('button');
    plain.type = 'button'; plain.className = 'sel-chip'; plain.dataset.elevDimWordsOff = ''; plain.textContent = 'MEASURED FIGURE';
    plain.title = 'Take the typed words off: the dimension reads its measured figure';
    plain.disabled = !(typeof mark.text === 'string' && mark.text.trim());
    plain.addEventListener('click', () => { if ('text' in mark) writeElevDim(mark, m => { delete m.text; }); });
    wRow.append(plain);
    box.append(wRow);
    const hint = document.createElement('div');
    hint.className = 'sel-help';
    hint.dataset.propRow = 'elev-dim-hint';
    hint.textContent = 'TYPE WORDS AFTER THE FIGURE (6\'-10" HEADROOM, 1\'-0" HEEL) AND PRESS ENTER, OR DOUBLE-CLICK THE NUMBER. DRAG THE NUMBER TO MOVE IT; DRAG THE LINE TO SLIDE THE ROW. DELETE REMOVES IT. LAYOUT AND PRINTS FOLLOW.';
    box.append(hint);
    return box;
  };
  // One mark, or several picked together (model/43).
  const elevLinePropsNode = (mark, note) => linePropsNode([].concat(mark), {
    refresh: () => showElevMarkProps(),
    lengthOf: m => Math.hypot(m.b.u - m.a.u, m.b.e - m.a.e),
    note: note || 'A LINE ON THE VIEW. DELETE REMOVES IT.',
  });

  // ── A STAIR'S SHAPE, ITS TURN, AND ITS WINDERS ──────────────────────────
  //
  // Movie, 15 Oct: "you wanted U/L shapes and winders". The format and the
  // geometry have carried all three since the stair went in --
  // drawing-format.js validates `shape`, `turn` and `winders`, and
  // stairShapeSplit / stairPlanParts build the landing and the second leg from
  // them -- and MODEL.dc.html has the picker. THIS page had no way to say so:
  // it wrote `winders: 0` and whatever shape the suggester chose, and a
  // selected stair had no panel at all.
  //
  // ON THE SELECTED STAIR, not as the next placement's default. The live page
  // places through AUTO STAIR, so a "next stair" setting would be a control
  // over a flight the drafter cannot see yet; the shape he wants is the shape
  // of the one in front of him. (Width and rail are still the tool's defaults,
  // untouched here.)
  const STAIR_TURNS = [['right', 'TURN RIGHT'], ['left', 'TURN LEFT']];
  // ── THE LITTLE STAIR, AND WHAT EACH BOX CHANGES (jb, 12 Dec 2026) ──────
  //
  // "a little drawing of the stair and show something lit up (maybe a
  // dimension line across the spot where the number will change ...) when
  // the user enters into a text box to change a width or length". The
  // stair is drawn from stairPlanParts -- the plan's own pieces -- the way
  // round it lies on the plan (north up, so the boxes' N-S / E-W read true).
  // Every dimension is drawn hidden; the box the cursor is in (or over)
  // lights its one, gold, with the box's own number on it.
  const STAIR_DIM_GOLD = '#f2b705';
  // (jb, 20 Dec 2026) "can we show dims like this on the stair sidebar
  // drawing so i can click which one i need to change". Every dimension
  // that has a box is drawn too, quiet blue, all at once, like a plan; a
  // pointer over one turns it gold and a click puts the cursor in its box.
  // `opts.keys` is the set of keys the panel has boxes for, `opts.valueOf`
  // a key's number now, `opts.pick` what a click does.
  const STAIR_DIM_QUIET = '#7fa3d1';
  // A closed ring moved in (toward its inside) by d feet, each corner the
  // meeting of its two edges moved in; null if it can't be made.
  const stairRingOffset = (pts, d) => {
    const n = pts.length;
    const area = pts.reduce((a, p, i) => { const q = pts[(i + 1) % n]; return a + p.x * q.z - q.x * p.z; }, 0);
    if (!n || Math.abs(area) < 1e-6) return null;
    const k = area > 0 ? 1 : -1;
    const edge = i => {
      const a = pts[i], b = pts[(i + 1) % n];
      const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / L * k, nz = (b.x - a.x) / L * k;
      return { a: { x: a.x + nx * d, z: a.z + nz * d }, dx: (b.x - a.x) / L, dz: (b.z - a.z) / L };
    };
    const out = [];
    for (let i = 0; i < n; i++) {
      const e1 = edge((i - 1 + n) % n), e2 = edge(i);
      const den = e1.dx * e2.dz - e1.dz * e2.dx;
      if (Math.abs(den) < 1e-9) { out.push(e2.a); continue; }
      const t = ((e2.a.x - e1.a.x) * e2.dz - (e2.a.z - e1.a.z) * e2.dx) / den;
      out.push({ x: e1.a.x + e1.dx * t, z: e1.a.z + e1.dz * t });
    }
    return out;
  };
  // The outside walls of the stair's storey for its picture: the house
  // outline there (the walls' exterior face) and how thick they are.
  const stairExtWalls = stair => {
    try {
      const B = window.DraftBuildingBodies, WT = window.DraftWallTypes, G = window.DraftGeometry2D;
      const outline = B && B.houseOutlineOn ? B.houseOutlineOn(drawing, stair.levelId) : null;
      const pts = outline && Array.isArray(outline.points) && outline.points.length >= 3 ? outline.points : null;
      if (!pts) return null;
      const on = q => pts.some((a, i) => G.pointToSegment(q, { start: a, end: pts[(i + 1) % pts.length] }).d < 1);
      const thick = (drawing.walls || [])
        .filter(w => Number(w.levelId) === Number(stair.levelId) && (w.view || 'plan') === 'plan' && w.start && w.end
          && on(w.start) && on(w.end) && on({ x: (w.start.x + w.end.x) / 2, z: (w.start.z + w.end.z) / 2 }))
        .map(w => (WT && WT.wallThicknessFt ? WT.wallThicknessFt(w) : 0))
        .filter(t => t > 0.2 && t < 2.5)
        .sort((a, b) => a - b);
      return { points: pts, thickFt: thick.length ? thick[Math.floor(thick.length / 2)] : 6.5 / 12 };
    } catch (_) { return null; }
  };
  const stairDisplayNode = (stair, layout, opts = {}) => {
    const hasKey = k => !opts.keys || opts.keys.has(k);
    const SG = window.DraftStairGeometry;
    const NS = 'http://www.w3.org/2000/svg';
    let parts = null;
    try { parts = SG.stairPlanParts(stair, layout); } catch (_) { parts = null; }
    if (!parts || !Array.isArray(parts.runs) || !parts.runs.length) return null;
    const runs = parts.runs;
    const legs = parts.shape === 'U' ? [runs[0], parts.middle, runs[1]] : runs.slice();
    const flights = [...runs, ...(parts.middle ? [parts.middle] : [])];
    const runCorners = r => {
      const n = { x: -r.dir.z, z: r.dir.x }, hw = r.widthFt / 2;
      const e = { x: r.start.x + r.dir.x * r.lenFt, z: r.start.z + r.dir.z * r.lenFt };
      return [
        { x: r.start.x + n.x * hw, z: r.start.z + n.z * hw }, { x: e.x + n.x * hw, z: e.z + n.z * hw },
        { x: e.x - n.x * hw, z: e.z - n.z * hw }, { x: r.start.x - n.x * hw, z: r.start.z - n.z * hw },
      ];
    };
    const landings = (parts.landings || []).filter(l => Array.isArray(l.poly) && l.poly.length >= 3);
    const all = [...flights.flatMap(runCorners), ...landings.flatMap(l => l.poly)];
    // The stair's own frame: u down the top flight, v across it.
    const top = runs[0];
    const du = { x: top.dir.x, z: top.dir.z }, dv = { x: -du.z, z: du.x };
    const U = q => q.x * du.x + q.z * du.z, V = q => q.x * dv.x + q.z * dv.z;
    const W = (u, v) => ({ x: du.x * u + dv.x * v, z: du.z * u + dv.z * v });
    const range = (pts, f) => { const vals = pts.map(f); return [Math.min(...vals), Math.max(...vals)]; };
    const [uMin, uMax] = range(all, U), [vMin, vMax] = range(all, V);
    const M = 1.4; // feet out from the stair for an outside dimension
    // The outside walls' inside face, and how far each side of the stair
    // stands from it (6 ft or less). A side with a wall that close has its
    // dimension strings stood out past the wall, not drawn over it.
    const wallsOn = opts.walls && Array.isArray(opts.walls.points) && opts.walls.points.length >= 3;
    const wallThick = wallsOn ? (opts.walls.thickFt || 0.5) : 0;
    const inn = wallsOn ? stairRingOffset(opts.walls.points, wallThick) : null;
    const hit = (from, dir) => {
      let best = Infinity;
      (inn || []).forEach((a, i) => {
        const b = inn[(i + 1) % inn.length];
        const ex = b.x - a.x, ez = b.z - a.z;
        const den = dir.x * ez - dir.z * ex;
        if (Math.abs(den) < 1e-9) return;
        const t = ((a.x - from.x) * ez - (a.z - from.z) * ex) / den;
        const s2 = ((a.x - from.x) * dir.z - (a.z - from.z) * dir.x) / den;
        if (t > 1e-3 && s2 >= -1e-6 && s2 <= 1 + 1e-6) best = Math.min(best, t);
      });
      return best;
    };
    const sides = [
      ['vMin', W((uMin + uMax) / 2, vMin), { x: -dv.x, z: -dv.z }], ['vMax', W((uMin + uMax) / 2, vMax), dv],
      ['uMin', W(uMin, (vMin + vMax) / 2), { x: -du.x, z: -du.z }], ['uMax', W(uMax, (vMin + vMax) / 2), du],
    ].map(([side, from, dir]) => ({ side, from, dir, gap: inn ? hit(from, dir) : Infinity }));
    const shift = side => { const g = sides.find(x => x.side === side).gap; return g < 6 ? g + wallThick : 0; };
    const oVmin = vMin - shift('vMin'), oVmax = vMax + shift('vMax');
    const oUmin = uMin - shift('uMin'), oUmax = uMax + shift('uMax');
    // The frame takes in the strings so stood out.
    all.push(W(oUmin, oVmin), W(oUmax, oVmax), W(oUmin, oVmax), W(oUmax, oVmin));

    // Plan space to the picture: x east, z south (down), fitted with room
    // for the outside dimensions and their figures.
    const [xMin, xMax] = range(all, q => q.x), [zMin, zMax] = range(all, q => q.z);
    const PAD = M * 2 + 1.3;
    const BW = 280, BH = 190;
    const scale = Math.min(BW / (xMax - xMin + PAD * 2), BH / (zMax - zMin + PAD * 2));
    const ox = (BW - (xMax - xMin) * scale) / 2, oz = (BH - (zMax - zMin) * scale) / 2;
    const P = q => [ox + (q.x - xMin) * scale, oz + (q.z - zMin) * scale];
    const el = (tag, attrs, parent) => {
      const e = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, String(v)));
      if (parent) parent.append(e);
      return e;
    };
    const svg = el('svg', { viewBox: `0 0 ${BW} ${BH}`, width: '100%', role: 'img',
      'aria-label': 'The stair, as drawn on the plan' });
    svg.style.cssText = `display:block;max-width:${BW}px;margin:0 auto`;
    svg.dataset.stairDisplay = '';
    svg.dataset.lit = '';
    const defs = el('defs', {}, svg);
    const glow = el('filter', { id: 'stair-dim-glow', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
    el('feGaussianBlur', { stdDeviation: 1.6, result: 'b' }, glow);
    const merge = el('feMerge', {}, glow);
    el('feMergeNode', { in: 'b' }, merge);
    el('feMergeNode', { in: 'SourceGraphic' }, merge);
    const ink = '#dfe6f0';
    const poly = (pts, attrs, parent) => el('polygon', { points: pts.map(q => P(q).join(',')).join(' '), ...attrs }, parent);
    const line = (a, b, attrs, parent) => {
      const [x1, y1] = P(a), [x2, y2] = P(b);
      return el('line', { x1, y1, x2, y2, ...attrs }, parent);
    };
    // THE HOUSE'S OUTSIDE WALLS (jb, 20 Dec 2026): "draw the ext wall line
    // on the sidebar stair - show the entire ext wall outline, but allow
    // the part that isn't near the stair to go out of frame". The storey's
    // house outline is the walls' exterior face; the inside face is that
    // ring offset in by the walls' thickness. The frame stays fitted to the
    // stair: what is farther off runs past the picture's edge.
    if (wallsOn) {
      const out = opts.walls.points;
      const ring = pts => pts.map((q, i) => `${i ? 'L' : 'M'}${P(q).join(' ')}`).join(' ') + 'Z';
      const g = el('g', { 'data-stair-ext-walls': '', 'pointer-events': 'none' }, svg);
      el('path', { d: `${ring(out)} ${inn ? ring(inn) : ''}`, 'fill-rule': 'evenodd',
        fill: 'rgba(143,155,176,0.28)', stroke: '#8f9bb0', 'stroke-width': 1.1 }, g);
    }
    // THE STAIR ITSELF, every piece tagged so a lit box can fill it.
    const pieceOf = new Map();
    const drawRun = (r, key) => {
      const g = el('g', { 'data-piece': key }, svg);
      poly(runCorners(r), { fill: 'none', stroke: ink, 'stroke-width': 1.3 }, g);
      const n = { x: -r.dir.z, z: r.dir.x }, hw = r.widthFt / 2;
      const t = Math.max(1, Number(r.treads) || 1);
      for (let i = 1; i < t; i++) {
        const c = { x: r.start.x + r.dir.x * r.lenFt * i / t, z: r.start.z + r.dir.z * r.lenFt * i / t };
        line({ x: c.x + n.x * hw, z: c.z + n.z * hw }, { x: c.x - n.x * hw, z: c.z - n.z * hw },
          { stroke: ink, 'stroke-width': 0.8 }, g);
      }
      pieceOf.set(key, g);
    };
    landings.forEach((l, i) => {
      const g = el('g', { 'data-piece': `ldg-${i}` }, svg);
      poly(l.poly, { fill: 'rgba(255,255,255,0.05)', stroke: ink, 'stroke-width': 1.3 }, g);
      pieceOf.set(`ldg-${i}`, g);
    });
    legs.forEach((r, i) => { if (r) drawRun(r, `leg-${i}`); });
    {
      const [x, y] = P({ x: top.start.x + du.x * 0.9, z: top.start.z + du.z * 0.9 });
      const t = el('text', { x, y: y + 3, fill: ink, 'font-size': 8, 'text-anchor': 'middle' }, svg);
      t.textContent = 'DN';
    }
    {
      const g = el('g', { transform: `translate(${BW - 12},14)` }, svg);
      el('path', { d: 'M0 -8 l4 10 h-8z', fill: '#9aa3b2' }, g);
      const t = el('text', { x: 0, y: 12, fill: '#9aa3b2', 'font-size': 7, 'text-anchor': 'middle' }, g);
      t.textContent = 'N';
    }

    // THE DIMENSIONS, all hidden until lit.
    const lit = el('g', { 'data-stair-dims': '', filter: 'url(#stair-dim-glow)', 'pointer-events': 'none' }, svg);
    const figure = (x, y, text, into = lit, colour = STAIR_DIM_GOLD) => {
      const quiet = into !== lit;
      const t = el('text', { x, y: y + (quiet ? 3 : 3.5), fill: colour, 'font-size': quiet ? 8 : 10, 'font-weight': 700,
        'text-anchor': 'middle', [quiet ? 'data-pick-figure' : 'data-dim-figure']: '' }, into);
      t.textContent = text;
      // The dark back sits behind the words, sized once they are drawn.
      const back = el('rect', { fill: '#14181f', rx: 2, 'data-figure-back': '' });
      into.insertBefore(back, t);
      try {
        const b = t.getBBox();
        if (b.width) { back.setAttribute('x', b.x - 3); back.setAttribute('y', b.y - 1); back.setAttribute('width', b.width + 6); back.setAttribute('height', b.height + 2); }
      } catch (_) { /* not laid out yet: the words still read */ }
    };
    const gold = { stroke: STAIR_DIM_GOLD, 'stroke-width': 2, 'stroke-linecap': 'round' };
    const quietInk = { stroke: STAIR_DIM_QUIET, 'stroke-width': 1, 'stroke-linecap': 'round' };
    const dim = (a, b, text, into = lit) => {
      if (Math.hypot(b.x - a.x, b.z - a.z) < 1e-4) return;
      const quiet = into !== lit;
      const ink2 = quiet ? quietInk : gold;
      const colour = quiet ? STAIR_DIM_QUIET : STAIR_DIM_GOLD;
      // A quiet one is easy to hit: a wide clear stroke under its line.
      if (quiet) line(a, b, { stroke: 'transparent', 'stroke-width': 9, 'data-pick-hit': '' }, into);
      line(a, b, ink2, into);
      const [x1, y1] = P(a), [x2, y2] = P(b);
      const L = Math.hypot(x2 - x1, y2 - y1) || 1;
      const T = quiet ? 3.5 : 5;
      const nx = -(y2 - y1) / L * T, ny = (x2 - x1) / L * T;
      const sx = (x2 - x1) / L * 3.5, sy = (y2 - y1) / L * 3.5;
      [[x1, y1], [x2, y2]].forEach(([x, y]) => {
        el('line', { x1: x - nx, y1: y - ny, x2: x + nx, y2: y + ny, ...ink2 }, into);
        el('line', { x1: x - sx - nx * 0.6, y1: y - sy - ny * 0.6, x2: x + sx + nx * 0.6, y2: y + sy + ny * 0.6, ...ink2 }, into);
      });
      // The figure beside the line, on the side away from the stair's middle.
      const [cx, cy] = P(W((uMin + uMax) / 2, (vMin + vMax) / 2));
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const away = (mx - cx) * nx + (my - cy) * ny >= 0 ? 1 : -1;
      const horiz = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
      // A quiet figure sits ON its line (its dark back breaks the line), so
      // strings a tier apart never lay one's figure over the next.
      const off = quiet ? 0 : 1;
      figure(mx + (horiz ? 0 : away * Math.sign(nx || 1) * 18 * off), my + (horiz ? away * Math.sign(ny || 1) * 9 * off : 0),
        text, into, colour);
    };
    const arrow = (r, text) => {
      const n = { x: -r.dir.z, z: r.dir.x }, hw = r.widthFt / 2 + 0.8;
      const c = { x: r.start.x + r.dir.x * r.lenFt * 0.55, z: r.start.z + r.dir.z * r.lenFt * 0.55 };
      const a = { x: c.x - n.x * hw, z: c.z - n.z * hw }, b = { x: c.x + n.x * hw, z: c.z + n.z * hw };
      line(a, b, gold, lit);
      const [x1, y1] = P(a), [x2, y2] = P(b);
      const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L;
      [[x1, y1, 1], [x2, y2, -1]].forEach(([x, y, k]) => el('path', {
        d: `M${x} ${y} L${x + k * ux * 7 - uy * 4} ${y + k * uy * 7 + ux * 4} L${x + k * ux * 7 + uy * 4} ${y + k * uy * 7 - ux * 4}Z`,
        fill: STAIR_DIM_GOLD }, lit));
      figure((x1 + x2) / 2, (y1 + y2) / 2 - 10, text);
    };
    const fillPiece = key => {
      const g = pieceOf.get(key);
      if (!g) return;
      g.querySelectorAll('polygon').forEach(p => p.setAttribute('fill', 'rgba(242,183,5,0.22)'));
      g.querySelectorAll('line').forEach(l => l.setAttribute('stroke', STAIR_DIM_GOLD));
    };
    const across = r => {
      const n = { x: -r.dir.z, z: r.dir.x }, hw = r.widthFt / 2;
      const c = { x: r.start.x + r.dir.x * r.lenFt * 0.5, z: r.start.z + r.dir.z * r.lenFt * 0.5 };
      return [{ x: c.x + n.x * hw, z: c.z + n.z * hw }, { x: c.x - n.x * hw, z: c.z - n.z * hw }];
    };
    // The part of a landing past a flight's sides, measured one way (u or v).
    const pastFlight = (l, r, f) => {
      const [a, b] = range(l.poly, f);
      const [c, d] = range(runCorners(r), f);
      if (b - d > 1e-4) return [d, b];
      if (c - a > 1e-4) return [a, c];
      return [d, d];
    };
    const atLanding = (l, f) => { const [a, b] = range(l.poly, f); return (a + b) / 2; };
    const say = v => `${v}"`;
    // What each key draws; `text` is the box's own number.
    const draw = (key, text) => {
      const k = String(key);
      // A size with a quiet dimension lights in the same place, gold.
      if (quietDraw.has(k) && !['split', 'between', 'risers'].includes(k)) { quietDraw.get(k)(lit, say(text)); return; }
      if (k === 'w-all') legs.forEach(r => { if (r) dim(...across(r), say(Math.round(r.widthFt * 12 * 8) / 8)); });
      else if (/^w-\d$/.test(k)) { const r = legs[Number(k.slice(2))]; if (r) dim(...across(r), say(text)); }
      else if (/^sh-\d$/.test(k)) { const r = legs[Number(k.slice(3))]; if (r) arrow(r, say(text)); }
      else if (k === 'risers') {
        legs.forEach((r, i) => { if (r) fillPiece(`leg-${i}`); });
        const [x, y] = P(W(uMin, vMax)); figure(Math.min(BW - 50, x + 40), Math.max(12, y - 8), text);
      } else if (k === 'split') {
        fillPiece('leg-0'); fillPiece(`leg-${legs.length - 1}`);
        const [x, y] = P(W(uMin, (vMin + vMax) / 2)); figure(x, Math.max(12, y - 12), text);
      } else if (k === 'between') {
        fillPiece('leg-1');
        const r = legs[1];
        if (r) { const [x, y] = P(r.start); figure(x, y - 12, text); }
      } else if (/^ldg-\d$/.test(k)) fillPiece(k);
      else if (k === 'land-u' && landings.length) {
        const [a, b] = range(landings.flatMap(l => l.poly), U);
        dim(W(a, oVmax + M), W(b, oVmax + M), say(text));
      } else if (k === 'land-v' && landings.length) {
        const [a, b] = range(landings.flatMap(l => l.poly), V);
        dim(W(oUmax + M, a), W(oUmax + M, b), say(text));
      } else if (k === 'lx-u' && landings[0] && runs[1]) {
        const [a, b] = pastFlight(landings[0], runs[1], U);
        fillPiece('ldg-0');
        const v = atLanding(landings[0], V);
        dim(W(a, v), W(b, v), say(text));
      } else if (k === 'lx-v' && landings[0]) {
        const [a, b] = pastFlight(landings[0], runs[0], V);
        fillPiece('ldg-0');
        const u = atLanding(landings[0], U);
        dim(W(u, a), W(u, b), say(text));
      } else if (k === 'upx' && landings[0]) {
        const [a, b] = pastFlight(landings[0], runs[0], V);
        fillPiece('ldg-0');
        const u = atLanding(landings[0], U);
        dim(W(u, a), W(u, b), say(text));
      } else if (k === 'ov-u') dim(W(uMin, oVmin - M), W(uMax, oVmin - M), say(text));
      else if (k === 'ov-v') dim(W(oUmax + M, vMin), W(oUmax + M, vMax), say(text));
    };
    // THE QUIET DIMENSIONS, one clickable group per box. Outside the stair
    // they stand in tiers like a plan's strings: the flights' runs and the
    // landings first, OVERALL past them.
    const picks = el('g', { 'data-stair-picks': '' });
    svg.insertBefore(picks, lit);
    const flightAlongU = r => Math.abs(r.dir.x * du.x + r.dir.z * du.z) > 0.7;
    const riserSay = r => `${Math.max(0, Number(r.treads) || 0) + 1}R`;
    const pickDims = [];
    const quietDraw = new Map();
    const addPick = (key, drawIt) => {
      if (!hasKey(key) || !opts.pick) return;
      const g = el('g', { 'data-stair-pick': key, class: 'stair-pick' }, picks);
      const t = el('title', {}, g);
      t.textContent = (opts.nameOf && opts.nameOf(key)) || key;
      drawIt(g);
      quietDraw.set(key, drawIt);
      g.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); opts.pick(key); });
      // Hover lights the same as pointing at the box: the hint names it.
      g.addEventListener('mouseenter', () => { if (opts.hover) opts.hover(key); });
      g.addEventListener('mouseleave', () => { if (opts.hover) opts.hover(null); });
      pickDims.push(g);
    };
    const val = k => (opts.valueOf ? opts.valueOf(k) : '') || '';
    const sayIn = k => { const v = val(k); return v === '' ? '' : say(v); };
    // The run of a flight along the stair's side, on its outside.
    const runDim = (r, key, tier, g) => {
      const n = { x: -r.dir.z, z: r.dir.x };
      const e = { x: r.start.x + r.dir.x * r.lenFt, z: r.start.z + r.dir.z * r.lenFt };
      const mid = W((uMin + uMax) / 2, (vMin + vMax) / 2);
      const c = { x: (r.start.x + e.x) / 2, z: (r.start.z + e.z) / 2 };
      const side = ((c.x - mid.x) * n.x + (c.z - mid.z) * n.z) >= 0 ? 1 : -1;
      // Out to the stair's own edge on that side, then a tier past it.
      let a, b;
      if (flightAlongU(r)) {
        const v = (V(c) + side * (n.x * dv.x + n.z * dv.z) >= V(mid) ? vMax : vMin);
        const sgn = v === vMax ? 1 : -1;
        const ov = v === vMax ? oVmax : oVmin;
        a = W(U(r.start), ov + sgn * M * tier); b = W(U(e), ov + sgn * M * tier);
      } else {
        const u = (U(c) >= (uMin + uMax) / 2 ? uMax : uMin);
        const sgn = u === uMax ? 1 : -1;
        const ou = u === uMax ? oUmax : oUmin;
        a = W(ou + sgn * M * tier, V(r.start)); b = W(ou + sgn * M * tier, V(e));
      }
      dim(a, b, riserSay(r), g);
    };
    if (parts.shape === 'U') {
      ['w-0', 'w-1', 'w-2'].forEach((k, i) => { const r = legs[i]; if (r) addPick(k, (g, t) => dim(...across(r), t ?? sayIn(k), g)); });
      if (runs[0]) addPick('split', g => { runDim(runs[0], 'split', 1, g); if (runs[1]) runDim(runs[1], 'split', 1, g); });
      if (parts.middle) addPick('between', g => runDim(parts.middle, 'between', 1, g));
      if (landings.length) {
        // LANDING LENGTH beside the bottom flight's run, one string along
        // that side; LANDING WIDTH past the middle flight's.
        const [a, b] = range(landings.flatMap(l => l.poly), U);
        const vSide = runs[1] && V(runs[1].start) >= (vMin + vMax) / 2 ? oVmax + M : oVmin - M;
        // (jb, 20 Dec 2026, marked up) on both sides: beside the top
        // flight's run too.
        const vOther = vSide > (vMin + vMax) / 2 ? oVmin - M : oVmax + M;
        addPick('land-u', (g, t) => {
          dim(W(a, vSide), W(b, vSide), t ?? sayIn('land-u'), g);
          dim(W(a, vOther), W(b, vOther), t ?? sayIn('land-u'), g);
        });
        // Each landing's own width, down the far end either side of the
        // middle flight's run: how the landing room splits, which UPPER
        // LANDING EXTRA sets (shown only when there is room to split; else
        // LANDING WIDTH is the box that changes them). Their figures are
        // the drawn inches.
        addPick(hasKey('upx') ? 'upx' : 'land-v', g => landings.forEach(l => {
          const [c, d] = range(l.poly, V);
          dim(W(oUmax + M, c), W(oUmax + M, d), say(Math.round((d - c) * 12 * 8) / 8), g);
        }));
        const [c, d] = range(landings.flatMap(l => l.poly), V);
        addPick('land-v', (g, t) => dim(W(oUmax + M * 2, c), W(oUmax + M * 2, d), t ?? sayIn('land-v'), g));
      }
      const ovSide = runs[1] && V(runs[1].start) >= (vMin + vMax) / 2 ? oVmin - M * 2 : oVmax + M * 2;
      addPick('ov-u', (g, t) => dim(W(uMin, ovSide), W(uMax, ovSide), t ?? sayIn('ov-u'), g));
      addPick('ov-v', (g, t) => dim(W(oUmin - M, vMin), W(oUmin - M, vMax), t ?? sayIn('ov-v'), g));
    } else if (parts.shape === 'L') {
      ['w-0', 'w-1'].forEach((k, i) => { const r = legs[i]; if (r) addPick(k, (g, t) => dim(...across(r), t ?? sayIn(k), g)); });
      addPick('split', g => { runs.forEach(r => runDim(r, 'split', 1, g)); });
      if (landings[0] && runs[1]) addPick('lx-u', (g, t) => {
        const [a, b] = pastFlight(landings[0], runs[1], U);
        dim(W(a, atLanding(landings[0], V)), W(b, atLanding(landings[0], V)), t ?? sayIn('lx-u'), g);
      });
      if (landings[0]) addPick('lx-v', (g, t) => {
        const [a, b] = pastFlight(landings[0], runs[0], V);
        dim(W(atLanding(landings[0], U), a), W(atLanding(landings[0], U), b), t ?? sayIn('lx-v'), g);
      });
      addPick('ov-u', (g, t) => dim(W(uMin, oVmin - M * 2), W(uMax, oVmin - M * 2), t ?? sayIn('ov-u'), g));
      addPick('ov-v', (g, t) => dim(W(oUmax + M * 2, vMin), W(oUmax + M * 2, vMax), t ?? sayIn('ov-v'), g));
    } else if (runs[0]) {
      addPick('w-all', (g, t) => dim(...across(runs[0]), t ?? sayIn('w-all'), g));
      addPick('risers', g => runDim(runs[0], 'risers', 1, g));
    }
    // STAIR TO WALL (jb's sketch, 20 Dec 2026): from each side of the stair
    // straight out to an outside wall within 6 ft. Where the panel has a
    // FROM WALL box for that side it is a clickable dimension to the house
    // outline (the wall's outside face, as the box measures); where it has
    // none, a grey gap to the inside face, read-only.
    // The boxes name v toward the turn (straight: v = the flight's left-
    // hand normal, as here); on a stair turning the other way, swap.
    const mid = r => r && (r.start ? { x: r.start.x + r.dir.x * r.lenFt / 2, z: r.start.z + r.dir.z * r.lenFt / 2 } : null);
    const turnSign = runs[1] ? Math.sign(V(mid(runs[1])) - V(mid(runs[0]))) || 1 : 1;
    const wallKey = side => `wall-${turnSign < 0 && side[0] === 'v' ? (side === 'vMin' ? 'vMax' : 'vMin') : side}`;
    if (inn) {
      const wallDims = el('g', { 'data-stair-wall-dims': '', 'pointer-events': 'none' });
      svg.insertBefore(wallDims, picks);
      const grey = '#aab3c2';
      sides.forEach(({ side, from, dir, gap: t }) => {
        if (!(t < 6) || t < 0.04) return;
        const key = wallKey(side);
        if (hasKey(key) && opts.pick && opts.keys) {
          const out = { x: from.x + dir.x * (t + wallThick), z: from.z + dir.z * (t + wallThick) };
          addPick(key, (g, txt) => dim(from, out, txt ?? sayIn(key), g));
          return;
        }
        const to = { x: from.x + dir.x * t, z: from.z + dir.z * t };
        const [x1, y1] = P(from), [x2, y2] = P(to);
        el('line', { x1, y1, x2, y2, stroke: grey, 'stroke-width': 1, 'stroke-dasharray': '3 2' }, wallDims);
        const L = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / L * 3.5, ny = (x2 - x1) / L * 3.5;
        [[x1, y1], [x2, y2]].forEach(([x, y]) => el('line', { x1: x - nx, y1: y - ny, x2: x + nx, y2: y + ny, stroke: grey, 'stroke-width': 1 }, wallDims));
        const fig = el('text', { x: (x1 + x2) / 2 + (Math.abs(nx) > Math.abs(ny) ? 0 : 0), y: (y1 + y2) / 2 + 3,
          fill: grey, 'font-size': 8, 'font-weight': 700, 'text-anchor': 'middle', 'data-wall-figure': '' }, wallDims);
        fig.textContent = say(Math.round(t * 12 * 8) / 8);
        const back = el('rect', { fill: '#14181f', rx: 2 });
        wallDims.insertBefore(back, fig);
      });
    }
    // The back behind each quiet figure, sized now the words are laid out.
    const sizeBacks = () => svg.querySelectorAll('[data-stair-picks] text, [data-stair-wall-dims] text').forEach(t => {
      const back = t.previousSibling;
      if (!back || back.tagName !== 'rect') return;
      try {
        const b = t.getBBox();
        if (b.width) { back.setAttribute('x', b.x - 2); back.setAttribute('y', b.y - 0.5); back.setAttribute('width', b.width + 4); back.setAttribute('height', b.height + 1); }
      } catch (_) { /* not laid out */ }
    });
    const reset = () => {
      lit.replaceChildren();
      pieceOf.forEach(g => {
        g.querySelectorAll('polygon').forEach(p => p.setAttribute('fill', g.dataset.piece.startsWith('ldg') ? 'rgba(255,255,255,0.05)' : 'none'));
        g.querySelectorAll('line').forEach(l => l.setAttribute('stroke', ink));
      });
    };
    const wrap = document.createElement('div');
    wrap.dataset.stairDisplayWrap = '';
    wrap.className = 'stair-display';
    const hint = document.createElement('div');
    hint.className = 'stair-display-hint';
    hint.dataset.stairDisplayHint = '';
    const IDLE = pickDims.length ? 'CLICK A DIMENSION TO CHANGE IT — OR POINT AT A BOX'
      : 'POINT AT A BOX — ITS DIMENSION LIGHTS UP HERE';
    hint.textContent = IDLE;
    wrap.append(svg, hint);
    // The figures' backs need the words laid out: once the picture is in
    // the page (the panel is built off-page).
    requestAnimationFrame(sizeBacks);
    return {
      node: wrap,
      sizeBacks,
      // Light `key` with `text`, named `name` under the picture; no key = idle.
      // The quiet one for that key steps aside while the gold one shows.
      light: (key, text, name) => {
        reset();
        svg.dataset.lit = key || '';
        pickDims.forEach(g => g.toggleAttribute('data-hidden', !!key && g.dataset.stairPick === String(key)));
        if (!key) { hint.textContent = IDLE; hint.removeAttribute('data-lit'); return; }
        draw(key, text);
        hint.textContent = name || '';
        hint.dataset.lit = '';
      },
    };
  };

  // ── THE STAIR PANEL, SORTED (jb, 12 Dec 2026) ─────────────────────────
  //
  // "arrange the OBJ prop so it makes more sense easier to understand what
  // changes what". The rows are built as they always were (their own
  // handlers, their own data-prop-row names); here they are put into
  // sections -- the shape, its FLIGHTS, its LANDINGS, OVERALL, and how it
  // LOOKS -- under the little stair, and each one that changes a size is
  // told which dimension to light there. An L or U's flights stand in a
  // grid, one line per flight, its WIDTH and SHIFT side by side (no ALL
  // line: each flight's width is typed on its own).
  const arrangeStairPanel = (box, stair, layout, split) => {
    const shape = split ? split.shape : 'straight';
    const kids = [...box.children];
    const byKey = new Map();
    kids.forEach(k => { if (k.dataset && k.dataset.propRow) byKey.set(k.dataset.propRow, k); });
    const used = new Set();
    const take = key => { const k = byKey.get(key); if (k && !used.has(k)) { used.add(k); return k; } return null; };
    const nameOf = row => (row && row.querySelector(':scope > .props-title')?.textContent) || '';
    const section = (title, rows) => {
      const live = rows.filter(Boolean);
      if (!live.length) return null;
      const sec = document.createElement('div');
      sec.className = 'stair-section';
      sec.dataset.stairSection = title;
      const head = document.createElement('div');
      head.className = 'stair-section-head';
      head.textContent = title;
      sec.append(head, ...live);
      return sec;
    };
    // Which dimension a row lights, and the number it shows.
    const tag = (row, key, name) => {
      if (!row) return row;
      row.dataset.stairDim = key;
      row.dataset.stairDimName = name || nameOf(row);
      return row;
    };
    const legNames = shape === 'U' ? ['TOP', 'MIDDLE', 'BOTTOM'] : ['TOP', 'BOTTOM'];

    const topRows = ['shape', 'lock', 'stack', 'turn'].map(take);
    tag(byKey.get('risers'), 'risers');
    tag(byKey.get('flights'), 'split', 'FLIGHTS (RISERS) — how many in the top and bottom flights');
    tag(byKey.get('steps between'), 'between');

    let flightRows;
    if (!split) {
      flightRows = [take('risers'), tag(take('width'), 'w-all', 'WIDTH (IN)'),
        take('fixed 1'), tag(take('shift 1'), 'sh-0'),
        tag(take('from wall left'), 'wall-vMax', 'LEFT FROM WALL — inches in from the outside face'),
        tag(take('from wall right'), 'wall-vMin', 'RIGHT FROM WALL — inches in from the outside face'),
        take('match stack')];
    } else {
      // THE GRID: one line per flight.
      const grid = document.createElement('div');
      grid.className = 'stair-flight-grid';
      grid.dataset.stairFlightGrid = '';
      const head = (text, cls) => { const d = document.createElement('div'); d.className = cls || 'props-title'; d.textContent = text; return d; };
      grid.append(head(''), head('WIDTH (IN)'), head('SHIFT (IN)'), head('FIXED'));
      // A row's box moved into a grid cell: the row element itself is the
      // cell (its data-prop-row and handlers kept), its name now the line's.
      const cell = (row, key, name) => {
        if (!row) return document.createElement('div');
        const title = row.querySelector(':scope > .props-title');
        const full = title ? title.textContent : name;
        if (title) title.remove();
        row.classList.add('stair-grid-cell');
        row.dataset.propName = full;
        tag(row, key, name || full);
        return row;
      };
      // No ALL line (jb, 21 Dec 2026: "when there are more than 1 flight can
      // we take that off the user can put each in induvidually"). It showed
      // one figure while the flights each read their own, so the WIDTH row
      // is dropped here and each flight is typed on its own line below.
      const widthAll = take('width');
      if (widthAll) widthAll.remove();
      const legCount = shape === 'U' ? 3 : 2;
      for (let leg = 0; leg < legCount; leg++) {
        const w = take(`flight width ${leg + 1}`);
        const s = take(`shift ${leg + 1}`);
        const fx = take(`fixed ${leg + 1}`);
        if (!w && !s) continue;
        const label = legNames[shape === 'U' ? leg : leg];
        const line = head(label, 'stair-grid-name');
        line.dataset.stairGridLeg = String(leg + 1);
        grid.append(line, cell(w, `w-${leg}`, `${label} FLIGHT WIDTH`), cell(s, `sh-${leg}`, `SHIFT ${label} FLIGHT — + / − slides it sideways`),
          cell(fx, `fx-${leg}`, `${label} FLIGHT — WALL or WELL edge stays put when its width changes`));
      }
      // FROM WALL under the grid, keyed by the side of the stair it measures
      // (u down the top flight, v across it toward the turn).
      const wallRows = [[0, 'wall-vMin'], [1, 'wall-uMax'], [2, 'wall-vMax']]
        .map(([k, key]) => tag(take(`from wall ${k}`), key, 'FROM WALL — inches in from the outside face'));
      flightRows = [take('risers'), take('flights'), take('steps between'), grid, ...wallRows];
    }

    const landingRows = [];
    if (split) {
      if (shape === 'L') {
        landingRows.push(tag(take('landing'), 'ldg-0'), take('upper landing height'), take('flight risers'),
          tag(take('landing u'), 'lx-u'), tag(take('landing v'), 'lx-v'));
      } else {
        landingRows.push(tag(take('upper landing'), 'ldg-0'), take('upper landing height'),
          tag(take('lower landing'), 'ldg-1'), take('lower landing height'), take('flight risers'),
          tag(take('landing length'), 'land-u'), tag(take('landing width'), 'land-v'),
          tag(take('upper landing extra'), 'upx'));
      }
    }
    const overallRows = [tag(take('overall length'), 'ov-u'), tag(take('overall width'), 'ov-v')];
    const lookRows = ['rail', 'riser boards', 'soffit', 'backing'].map(take);
    // Rows by the dimension they light, for the little stair's own figures.
    const byKeyDim = new Map();
    kids.forEach(k => { if (k.dataset && k.dataset.stairDim && !byKeyDim.has(k.dataset.stairDim)) byKeyDim.set(k.dataset.stairDim, k); });
    const textOfRow = row => {
      const input = row.querySelector('input[type="number"]');
      if (input) return input.value;
      const said = row.querySelector('[data-stair-step-said], [data-stair-risers-said]');
      return said ? said.textContent : '';
    };
    const rest = kids.filter(k => !used.has(k));

    const out = document.createElement('div');
    const rowFor = key => out.querySelector(`[data-stair-dim="${key}"]`);
    let showRow = () => {};
    const display = stairDisplayNode(stair, layout, {
      walls: stairExtWalls(stair),
      keys: new Set(kids.filter(k => k.dataset && k.dataset.stairDim).map(k => k.dataset.stairDim)),
      valueOf: key => { const r = byKeyDim.get(key); return r ? textOfRow(r) : ''; },
      nameOf: key => { const r = byKeyDim.get(key); return r ? r.dataset.stairDimName : ''; },
      // A click on a dimension: the cursor into its box, the number picked
      // so typing replaces it, the box brought into view.
      pick: key => {
        const r = rowFor(key);
        if (!r) return;
        const box = r.querySelector('input[type="number"], input:not([type]), input[type="text"], select, button');
        pickedAt = performance.now();
        r.scrollIntoView({ block: 'nearest' });
        if (box) {
          box.focus();
          if (typeof box.select === 'function' && box.tagName === 'INPUT') box.select();
        }
        r.classList.remove('stair-row-flash');
        void r.offsetWidth;
        r.classList.add('stair-row-flash');
      },
      hover: key => showRow(key ? rowFor(key) : null, key),
    });
    out.className = 'stair-props';
    if (display) out.append(display.node);
    out.append(...topRows.filter(Boolean));
    [section(split ? 'FLIGHTS' : 'FLIGHT', flightRows),
      section(shape === 'L' ? 'LANDING' : 'LANDINGS', landingRows),
      section('OVERALL', overallRows),
      section('LOOK', lookRows)].forEach(sec => { if (sec) out.append(sec); });
    out.append(...rest);
    if (!display) return out;

    // LIGHT THE ONE THE CURSOR IS IN, or over. A box being typed in keeps
    // its light while the pointer wanders; its figure follows the typing.
    const textOf = el => {
      const input = el.querySelector('input[type="number"]');
      if (input) return input.value;
      const said = el.querySelector('[data-stair-step-said], [data-stair-risers-said]');
      return said ? said.textContent : '';
    };
    let focused = null;
    const show = el => {
      if (!el) { display.light(null); return; }
      display.light(el.dataset.stairDim, textOf(el), el.dataset.stairDimName);
    };
    // Pointing at a quiet dimension lights it like pointing at its box;
    // leaving puts back the box being typed in. While the pointer is on
    // one, the rows' own hovers wait: a click scrolls its box into view,
    // and the row that slides under the pointer must not take the light.
    let onPick = null, pickedAt = 0;
    const rowsWait = () => onPick || performance.now() - pickedAt < 600;
    showRow = (el, key) => { onPick = key || null; show(el || focused); };
    out.addEventListener('focusin', ev => {
      const el = ev.target.closest && ev.target.closest('[data-stair-dim]');
      focused = el && out.contains(el) ? el : null;
      show(focused);
    });
    out.addEventListener('focusout', ev => {
      const next = ev.relatedTarget && ev.relatedTarget.closest && ev.relatedTarget.closest('[data-stair-dim]');
      if (!next) { focused = null; show(null); }
    });
    out.addEventListener('input', ev => {
      const el = ev.target.closest && ev.target.closest('[data-stair-dim]');
      if (el) show(el);
    });
    out.addEventListener('mouseover', ev => {
      if (rowsWait()) return;
      const el = ev.target.closest && ev.target.closest('[data-stair-dim]');
      if (el && out.contains(el)) show(el);
    });
    out.addEventListener('mouseleave', () => { onPick = null; show(focused); });
    out.addEventListener('mouseout', ev => {
      if (rowsWait()) return;
      const to = ev.relatedTarget && ev.relatedTarget.closest && ev.relatedTarget.closest('[data-stair-dim]');
      if (!to || !out.contains(to)) show(focused);
    });
    return out;
  };

  const stairPropsNode = stair => {
    const SG = window.DraftStairGeometry;
    const F = window.DraftFormatters;
    const box = document.createElement('div');
    const layout = SG.stairCurrentLayout(stair, stairLevels());

    // ── WHAT A SHAPE CHANGE COSTS THE WELL ────────────────────────────────
    //
    // Everything about an L or a U is derived from the record at paint time,
    // so the flight itself needs nothing but the word. THE HOLE DOES: it is a
    // stored ring, cut to the shape the stair had, and an L folds its second
    // leg out sideways from under it. stairOpeningFootprint already knows all
    // three shapes -- it is what cut the hole in the first place -- so the
    // well is RE-CUT here rather than left wrong or left to AUTO STAIR, which
    // never cuts a second hole for a stair that already has one.
    //
    // RE-CUT HERE, TRANSLATED BY THE DRAG, and the two are not in disagreement:
    // a drag keeps the hole's authored ring because a hole that merely moved
    // is still the right hole (its length comes from headroom and may have
    // been nudged), while a shape change invalidates the ring's own topology,
    // so there is nothing left to preserve. And it is still the DRAFTER
    // changing his own geometry -- Board #313 forbids the software doing it
    // unasked, which a hole re-cut on a press he just made is not.
    //
    // A SHARED WELL IS NOT RE-CUT, for the drag's reason: it is sized to two
    // flights and this is one of them. Said, not ignored.
    // CHANGE BOTH FLIGHTS ticked: the same change on every floor's flight
    // of the stack, in the same UNDO (stairEditMatched, model/12).
    const write = patch => {
      stairEditMatched(stair, () => writeOne(patch) !== false);
      if (stair.matchStack) {
        showSelectionProps();
        if (typeof renderObjProp === 'function') renderObjProp();
        paint();
      }
    };
    const writeOne = patch => {
      const before = { ...stair };
      // THE LOCK (jb, 29 Nov 2026): the held part as it stands now, so it
      // can be put back where it was (stairHoldAfter, model/12).
      const heldWas = stairHoldsPart(stair) ? stairHeldAt(stair) : null;
      Object.assign(stair, patch);
      // THE FORMAT'S OWN RULE, applied here rather than discovered on the next
      // load: `winders: shape === 'L' ? ... : 0`. A U carrying 2 winders would
      // read back as a U with none, so the page would be showing a choice the
      // file does not hold.
      // A U's second landing and the steps between are a U's alone.
      if (stair.shape === 'straight') stair.winders = 0;
      if (stair.shape !== 'U') { delete stair.lowerWinders; delete stair.midRisers; }
      if (!stair.lowerWinders) delete stair.lowerWinders;
      if (!stair.midRisers) delete stair.midRisers;
      // A LANDING OR THE BOTTOM held: the stair is put back so that part
      // stays put, BEFORE the well is cut, so the well is cut where the top
      // now is.
      const held = stairHoldAfter(stair, heldWas);
      // Touched by hand, so no longer the suggester's placement -- the drag's
      // reason, and the same `auto` contract.
      stair.auto = false;
      const edits = [{ item: stair, before }];
      const said = [];
      const well = stairWellOf(stair);
      if (well.hole && well.hole.handShaped) {
        // SHAPED BY HAND (model/11 stairWellHole): the drafter's edges stand.
        said.push('its opening kept as you shaped it');
      } else if (well.hole) {
        const points = stairOpeningFootprint(stair);
        if (points && points.length >= 3) {
          // THE OLD RING IS KEPT BY REFERENCE in `before` and a NEW array is
          // written, never the old one edited -- or the undo copy would hold
          // the points the edit produced.
          edits.push({ item: well.hole, before: { ...well.hole } });
          well.hole.points = points.map(pt => ({ x: pt.x, z: pt.z }));
          said.push(held.by ? `${stairHoldName(stair)} held, the top and its well moved` : 'its well re-cut');
          if (wellOffItsFloor(well.hole)) said.push('and now running off its floor');
        } else {
          said.push('its well left as it was — no footprint could be cut for this shape');
        }
      } else if (well.shared) {
        said.push('the shared well left as it is — two flights climb through it');
      }
      if (held.by && !well.hole) said.push(`${stairHoldName(stair)} held, the top moved`);
      // A FLIGHT TOO SHORT TO TURN STILL DRAWS STRAIGHT, and that is
      // stairShapeSplit's rule (`layout.treads < 3` returns null), not a
      // refusal invented here. The word is stored either way -- a stair that
      // gains rise later turns then -- so the sentence is the only place the
      // drafter can learn why the picture did not change.
      if (stair.shape !== 'straight' && layout.treads < 3) {
        said.push(`this flight has ${layout.treads} tread${layout.treads === 1 ? '' : 's'}`
          + ' — a turn needs 3, so it still draws straight');
      }
      undoStack.push({ kind: 'props', edits });
      markDirty();
      const nowSplit = SG.stairShapeSplit(stair, layout);
      sayOnStrip(`STAIR ${stair.shape === 'straight' ? 'STRAIGHT'
        : `${stair.shape} turning ${stair.turn}`}`
        + (nowSplit ? ` · UPPER FLIGHT ${nowSplit.t1 + 1}, LOWER ${nowSplit.t2 + 1} risers` : '')
        + (nowSplit?.shape === 'U' && !nowSplit.merged
          ? ` · ${nowSplit.midRisers} step${nowSplit.midRisers === 1 ? '' : 's'} between the landings` : '')
        + `${stair.winders ? ` with ${stair.winders} winders` : ''}`
        + `${stair.lowerWinders ? ` (lower landing ${stair.lowerWinders})` : ''}`
        + `${said.length ? ` · ${said.join(' · ')}` : ''}.`);
      showSelectionProps();
      // OBJ / PROP shows the same rows (jb's FLIGHTS and LANDING sections
      // live in both), so it is drawn again with the panel.
      if (typeof renderObjProp === 'function') renderObjProp();
      paint();
    };

    // A LANDING SET TO ITS OWN HEIGHT, or back to even (null). Tried first:
    // a share over the most takes one riser more, in the stretch that needs
    // it (up to two); a height that leaves a share under the least, or one
    // still over the most, is refused and said.
    const setLandingDrop = (which, dropIn) => {
      const own = { ...(stair.landDropIn || {}) };
      if (dropIn == null) delete own[which]; else own[which] = Math.round(dropIn * 64) / 64;
      const patch = { landDropIn: Object.keys(own).length ? own : null };
      const maxIn = SG.stairStandards(stair).maxRiserIn;
      const name = which === 'lower' ? 'LOWER LANDING' : 'LANDING';
      let added = 0;
      for (let tries = 0; tries < 3; tries++) {
        const trial = { ...stair, ...patch };
        const lay = SG.stairCurrentLayout(trial, stairLevels());
        const sp = SG.stairShapeSplit(trial, lay);
        const per = sp ? SG.stairFlightRisers(sp, lay) : null;
        if (!per) break;
        if (dropIn != null && !per.fixed.includes(which)) {
          sayOnStrip(`STAIR -- ${name} ${F.formatArchitecturalInches(dropIn)} down leaves a flight's risers under the ${F.formatInchesOnly(SG.stairStandards(stair).minRiserIn)} least. Not set.`);
          if (typeof renderObjProp === 'function') renderObjProp();
          return;
        }
        let worst = -1;
        per.riserIn.forEach((r, i) => { if (r > maxIn + 1e-6 && (worst < 0 || r > per.riserIn[worst])) worst = i; });
        if (worst < 0) break;
        const range = SG.stairRiserRange(lay.riseFt, stair);
        if (!range || lay.risers + 1 > range.most || added >= 2) {
          sayOnStrip(`STAIR -- ${name} ${F.formatArchitecturalInches(dropIn)} down makes risers of ${F.formatInchesOnly(per.riserIn[worst])}, over the ${F.formatInchesOnly(maxIn)} most. Not set.`);
          if (typeof renderObjProp === 'function') renderObjProp();
          return;
        }
        // ONE RISER MORE where it is needed: the top flight takes it there;
        // a U's middle flight between two set landings; else the bottom one.
        patch.riserCount = lay.risers + 1;
        const last = per.riserIn.length - 1;
        if (worst === 0) patch.splitTreads = sp.t1 + 1;
        else if (worst < last && sp.shape === 'U' && !sp.merged && per.fixed[worst]) {
          patch.midRisers = sp.midRisers + 1; patch.splitTreads = sp.t1;
        } else patch.splitTreads = sp.t1;
        added += 1;
      }
      write(patch);
      const lay = SG.stairCurrentLayout(stair, stairLevels());
      const sp = SG.stairShapeSplit(stair, lay);
      const per = sp ? SG.stairFlightRisers(sp, lay) : null;
      const told = per ? per.riserIn.map((r, i) => `${per.risers[i]} @ ${F.formatInchesOnly(r)}`).join(', ') : '';
      sayOnStrip(`STAIR ${name} ${dropIn == null ? 'back to even risers' : `${F.formatArchitecturalInches(dropIn)} down from the floor`}`
        + (added ? ` -- ${added} riser${added === 1 ? '' : 's'} added` : '')
        + (told ? ` · risers ${told}` : '') + '. UNDO puts it back.');
    };

    // PRIVATE OR PUBLIC (jb, 26 Dec 2026: "user can just pick PRIVATE or
    // PUBLIC"): which of STANDARDS' two sets this stair is laid out by.
    const useRow = propRow('USE', [['private', 'PRIVATE'], ['public', 'PUBLIC']], SG.stairUseOf(stair), id => {
      setStairUse(stair, id);
      showSelectionProps();
      if (typeof renderObjProp === 'function') renderObjProp();
    });
    useRow.title = 'PRIVATE: a house, one suite, their garage. PUBLIC: every other stair -- a care home, an exit two suites share. STANDARDS, STAIRS has both sets of numbers.';
    box.append(useRow);
    const shapeRow = propRow('SHAPE',
      SG.STAIR_SHAPE_OPTIONS.map(option => [option.id, option.label]),
      stair.shape || 'straight',
      id => { if (id !== 'L') stairWindersOpen = false; write({ shape: id }); });
    // THE HIDDEN DOOR: double-click L to reveal the winder row (the old page's
    // own gesture). A single click on L still just makes it an L -- revealing
    // on the first click would advertise winders, which the whole arrangement
    // exists not to do.
    const lChip = shapeRow.querySelector('[data-prop-value="L"]');
    if (lChip) {
      lChip.title = 'L — two runs over a landing. Double-click for winders.';
      lChip.addEventListener('dblclick', () => {
        stairWindersOpen = true;
        if (stair.shape !== 'L') write({ shape: 'L' });
        else showSelectionProps();
      });
    }
    box.append(shapeRow);

    // ── LOCK: WHICH PART STAYS PUT (jb, 29 Nov 2026) ──────────────────────
    //
    // "a lock for top and bottom in OBJ PROP", then "lock landings LOWER /
    // UPPER": ONE pick -- TOP (the default, jb: "make top default but allow
    // user to change it"), a landing, or BOTTOM. The rest of the stair takes
    // up a change around the part picked (setStairHoldEnd, model/12). An L
    // has one landing, LANDING; a straight flight none.
    {
      const shapeNow = stair.shape || 'straight';
      const picks = [['top', 'TOP']];
      if (shapeNow === 'L') picks.push(['upper', 'LANDING']);
      if (shapeNow === 'U') picks.push(['upper', 'UPPER LANDING'], ['lower', 'LOWER LANDING']);
      picks.push(['bottom', 'BOTTOM']);
      const hold = stairHoldOf(stair);
      const lit = picks.some(([id]) => id === hold) ? hold : 'top';
      const row = propRow('LOCK', picks, lit, id => {
        setStairHoldEnd(stair, id);
        showSelectionProps();
        if (typeof renderObjProp === 'function') renderObjProp();
      });
      row.title = 'The part of the stair that stays put when its flights, landings, steps between or risers change.';
      box.append(row);
    }
    // STACK LINKED / UNLINKED (jb, 29 Nov 2026: "UNLOCK them position wise
    // so i can move one set and adjust everything and then re-LOCK them
    // together"). Only on a flight with a stair stacked over or under it.
    if (stair.stackFree === true || stairStackMates(stair).length) {
      const row = propRow('STACK', [['linked', 'LINKED'], ['free', 'UNLINKED']],
        stairStackLinked(stair) ? 'linked' : 'free', id => {
          setStairStackLinked(stair, id === 'linked');
          showSelectionProps();
          if (typeof renderObjProp === 'function') renderObjProp();
        });
      row.title = 'LINKED: the stairs on the other floors move with this one. UNLINKED: each moves alone (CHANGE BOTH FLIGHTS off) -- line them up, then LINK again.';
      box.append(row);
    }

    // THE TURN ONLY MEANS SOMETHING ONCE THERE IS ONE. A straight flight has
    // no handed version, so the row is not offered on one -- the old page's
    // `stairTurnVisible` rule.
    if ((stair.shape || 'straight') !== 'straight') {
      box.append(propRow('TURN', STAIR_TURNS, stair.turn === 'left' ? 'left' : 'right',
        id => write({ turn: id })));
    }
    // ── ITS FLIGHTS AND ITS LANDINGS (jb, 14 Nov 2026) ─────────────────────
    //
    // "for the U SHaped and L shaped we should add a section in the
    // prop/oject so that the user can add more stairs to the upper portion
    // (delete from lower) or vice versa" -- FLIGHTS moves one tread across
    // the turn (the record's `splitTreads`, the top flight's count); the
    // risers never change. "also ad a section for LOWER STAIR LANDING and
    // UPPER STAIR LANDING ... and then allow the use to put 2 or 3 winders per
    // landing" -- an L's one landing, a U's two. "on U shaped the wide landing
    // should be considered 2 landings (put them level at first ...)" and
    // "allow stairs between the upper and lower landings too" -- STEPS
    // BETWEEN, risers parting the two (0 level); a step added comes off the
    // upper flight, and FLIGHTS puts it back where the drafter wants it.
    // OPEN, NOT BEHIND THE OLD DOUBLE-CLICK: jb asked for the sections.
    // CHANGE BOTH FLIGHTS (jb, 25 Nov 2026): "beside UPPER 10 - LOWER 2 on
    // the right put a box". Ticked, an edit here is matched on the flights
    // stacked over and under this one, and ticking it lines them up with
    // this one now (setStairMatchStack, model/12). A straight flight has no
    // FLIGHTS row, so the box stands on a row of its own there.
    const matchBox = () => {
      const label = document.createElement('label');
      label.dataset.stairMatch = '';
      label.className = 'props-title';
      label.style.cssText = 'display:inline-flex;align-items:center;gap:4px;margin-left:8px;cursor:pointer;white-space:nowrap';
      label.title = 'Ticked: a change to this stair is made to the stacked stairs on the other floors too, landings lined up. Unticked: this stair only.';
      const tick = document.createElement('input');
      tick.type = 'checkbox';
      tick.checked = stair.matchStack === true;
      tick.addEventListener('change', () => {
        setStairMatchStack(stair, tick.checked);
        showSelectionProps();
        if (typeof renderObjProp === 'function') renderObjProp();
      });
      label.append(tick, document.createTextNode('CHANGE BOTH FLIGHTS'));
      return label;
    };
    const split = SG.stairShapeSplit(stair, layout);
    if (!split) {
      const row = document.createElement('div');
      row.dataset.propRow = 'match stack';
      row.append(matchBox());
      box.append(row);
    }
    if (split) {
      const stepper =(label, key, said, less, more) => {
        const row = document.createElement('div');
        row.dataset.propRow = key;
        const name = document.createElement('div');
        name.className = 'props-title';
        name.textContent = label;
        const chips = document.createElement('div');
        chips.className = 'chip-row';
        const btn = (face, act, dir) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'sel-chip';
          b.textContent = face;
          b.dataset.stairStep = `${key}-${dir}`;
          b.disabled = !act;
          if (act) b.addEventListener('click', act);
          return b;
        };
        const text = document.createElement('span');
        text.dataset.stairStepSaid = key;
        text.textContent = said;
        chips.append(btn('\u2212', less, 'less'), text, btn('+', more, 'more'));
        row.append(name, chips);
        return row;
      };
      const avail = split.t1 + split.t2;
      // FLIGHTS: + takes a tread from the lower flight into the upper.
      // COUNTED IN RISERS -- NOSINGS (jb, 1 Dec 2026: "tread is basically
      // number of nosings"): a flight of n risers has n - 1 treads, so UPPER
      // 1 is the floor's nosing and the landing one rise down, no tread.
      box.append(stepper('FLIGHTS (RISERS)', 'flights', `UPPER ${split.t1 + 1} \u00b7 LOWER ${split.t2 + 1}`,
        split.t1 > 0 ? () => write({ splitTreads: split.t1 - 1 }) : null,
        split.t2 > 1 ? () => write({ splitTreads: split.t1 + 1 }) : null));
      box.lastElementChild.querySelector('.chip-row').append(matchBox());
      // A landing's chips. What the rise can afford is the geometry's to say
      // (stairShapeSplit), so the lit chip is the split's, not the record's.
      const landingChips = (label, field, value) => box.append(propRow(label,
        SG.STAIR_WINDER_OPTIONS.map(count => [count, count === 0 ? 'FLAT' : `${count} WINDERS`]),
        value, count => write({ [field]: count })));
      // ── A LANDING'S HEIGHT, UP OR DOWN A LITTLE (jb, 13 Dec 2026) ─────────
      //
      // "need in the stair ob prop to change the landing heights up and down
      // slightly" -- for a landing whose 2x8s must sit flush with the sill
      // plate. The height is how far the landing's top stands below the top
      // floor (`landDropIn`, by landing); set, it holds, and the risers above
      // and below it share their rise evenly (stairFlightRisers): "one flight
      // might have different heights, try to keep 2 flights the same if you
      // can, but top one will need to be different". A share over the 7 7/8"
      // most takes one riser more ("an extra stair if the change is
      // significant"), put in the flights that need it.
      const SSx = window.DraftStairSection;
      const unfoldNow = SSx && SSx.stairUnfold ? SSx.stairUnfold(layout, split) : null;
      const flatsNow = unfoldNow ? unfoldNow.flats : [];
      const landingHeightRow = (which, label) => {
        const flat = flatsNow.find(f => (f.which || 'upper') === which);
        if (!flat) return;
        const dropNow = Math.round(-flat.e * 12 * 64) / 64;
        const row = document.createElement('div');
        row.dataset.propRow = `${which} landing height`;
        const name = document.createElement('div');
        name.className = 'props-title';
        name.textContent = `${label} HEIGHT (DOWN FROM FLOOR)`;
        const chips = document.createElement('div');
        chips.className = 'chip-row';
        const btn = (face, by, key, tip) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'sel-chip';
          b.textContent = face;
          b.title = tip;
          b.dataset.stairLandingHeight = `${which}-${key}`;
          b.addEventListener('click', () => setLandingDrop(which, by == null ? null : dropNow + by));
          return b;
        };
        const inch = document.createElement('input');
        inch.type = 'number';
        inch.dataset.stairLandingDrop = which;
        inch.step = '0.125';
        inch.min = '1';
        inch.value = String(dropNow);
        inch.style.width = '64px';
        inch.title = 'Inches from the top floor down to the top of this landing.';
        inch.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') inch.blur(); });
        inch.addEventListener('change', () => {
          const v = Math.round(Number(inch.value) * 64) / 64;
          if (!(v > 0)) { if (typeof renderObjProp === 'function') renderObjProp(); return; }
          if (Math.abs(v - dropNow) > 1e-6) setLandingDrop(which, v);
        });
        const unit = document.createElement('span');
        unit.textContent = flat.held ? '" SET' : '" EVEN';
        unit.dataset.stairLandingHeld = flat.held ? 'yes' : 'no';
        chips.append(btn('\u25b2', -0.125, 'up', 'Up 1/8"'), inch, unit, btn('\u25bc', 0.125, 'down', 'Down 1/8"'));
        if (flat.held) chips.append(btn('EVEN', null, 'even', 'Back to even risers'));
        row.append(name, chips);
        box.append(row);
      };
      // Each flight's risers, as they stand: red over the most.
      const flightRisersRow = () => {
        if (!flatsNow.length || !unfoldNow) return;
        const fl = unfoldNow.flights;
        const names = fl.length === 3 ? ['TOP', 'MIDDLE', 'BOTTOM'] : ['TOP', 'BOTTOM'];
        const row = document.createElement('div');
        row.dataset.propRow = 'flight risers';
        const name = document.createElement('div');
        name.className = 'props-title';
        name.textContent = 'RISERS BY FLIGHT';
        const said = document.createElement('div');
        said.className = 'chip-row';
        said.dataset.stairFlightRisers = fl.map(f => f.riserIn.toFixed(4)).join(',');
        const maxIn = SG.stairStandards(stair).maxRiserIn;
        fl.forEach((f, i) => {
          const t = document.createElement('span');
          t.textContent = `${names[i] || ''} ${f.risers} @ ${window.DraftFormatters.formatInchesOnly(f.riserIn)}${i < fl.length - 1 ? ' \u00b7 ' : ''}`;
          if (f.riserIn > maxIn + 1e-6) { t.style.color = '#c0392b'; t.title = `Over the ${window.DraftFormatters.formatInchesOnly(maxIn)} most`; }
          said.append(t);
        });
        row.append(name, said);
        box.append(row);
      };
      if (split.shape === 'L') {
        landingChips('LANDING', 'winders', split.winders);
        landingHeightRow('upper', 'LANDING');
        flightRisersRow();
      } else {
        landingChips('UPPER LANDING', 'winders', split.winders);
        landingHeightRow('upper', split.merged ? 'LANDING' : 'UPPER LANDING');
        // THE STEPS BETWEEN: one more comes off the upper flight; one fewer
        // goes back to it. The most is what leaves each flight a tread.
        const mid = split.midRisers;
        box.append(stepper('STEPS BETWEEN LANDINGS', 'steps between', mid === 0 ? 'LEVEL' : `${mid} RISER${mid === 1 ? '' : 'S'}`,
          mid > 0 ? () => write({ midRisers: mid - 1, splitTreads: split.t1 + 1 }) : null,
          avail > 2 ? () => write({ midRisers: mid + 1, splitTreads: Math.max(0, split.t1 - 1) }) : null));
        landingChips('LOWER LANDING', 'lowerWinders', split.lowerWinders);
        if (!split.merged) landingHeightRow('lower', 'LOWER LANDING');
        flightRisersRow();
      }

      // THE LANDING'S SIZE (jb, 24 Nov 2026). An L: "the landing 3\" wider
      // than the stairs ... allow the user to change 3\" to wider for each
      // edge of the landing ... or less wide ... each side to change
      // differently" -- two inch boxes, named by the way they run in plan.
      // A U: "allow the user to change the width and length of the U
      // landing" -- LENGTH its depth along the flights (landExtraU), WIDTH
      // across both flights and the space between them (uGapIn).
      const F = SG.stairLegFrame(stair, split);
      const dx0 = stair.end.x - stair.start.x, dz0 = stair.end.z - stair.start.z;
      const along = Math.abs(dx0) >= Math.abs(dz0) ? 'E\u2013W' : 'N\u2013S';
      const across = along === 'E\u2013W' ? 'N\u2013S' : 'E\u2013W';
      const extraNow = k => SG.stairLandExtraIn(stair[k]);
      const inchRow = (label, key, value, unitText, lo, hi, onSet) => {
        const row = document.createElement('div');
        row.dataset.propRow = key;
        const name = document.createElement('div');
        name.className = 'props-title';
        name.textContent = label;
        const chips = document.createElement('div');
        chips.className = 'chip-row';
        const inch = document.createElement('input');
        inch.type = 'number';
        inch.dataset.stairLanding = key;
        inch.min = String(lo);
        inch.max = String(hi);
        inch.step = '0.5';
        inch.value = String(Math.round(value * 8) / 8);
        inch.style.width = '60px';
        inch.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') inch.blur(); });
        inch.addEventListener('change', () => {
          const v = Math.round(Number(inch.value) * 8) / 8;
          if (!(v >= lo && v <= hi)) { sayOnStrip(`${label} -- ${lo}" to ${hi}".`); renderObjProp(); return; }
          onSet(v);
        });
        const unit = document.createElement('span');
        unit.textContent = unitText;
        chips.append(inch, unit);
        row.append(name, chips);
        return row;
      };
      if (split.shape === 'L') {
        box.append(inchRow(`LANDING ${along}`, 'landing u', extraNow('landExtraU'), '" PAST STAIRS', 0, 48,
          v => write({ landExtraU: v })));
        box.append(inchRow(`LANDING ${across}`, 'landing v', extraNow('landExtraV'), '" PAST STAIRS', 0, 48,
          v => write({ landExtraV: v })));
      } else {
        const lenIn = F.landU * 12;
        const baseLen = lenIn - extraNow('landExtraU');
        box.append(inchRow(`LANDING LENGTH (${along})`, 'landing length', lenIn, '"',
          Math.ceil(baseLen), Math.floor(baseLen + 48), v => write({ landExtraU: Math.max(0, Math.round((v - baseLen) * 8) / 8) })));
        // Read off the flights as drawn before any SHIFT: a slid flight's
        // stretch is not the landing's width to keep.
        const F0 = SG.stairLegFrame({ ...stair, flightShift: null }, split);
        const widIn = (F0.hi3 - F0.lo1) * 12;
        const flightsIn = widIn - split.sepFt * 12;
        box.append(inchRow(`LANDING WIDTH (${across})`, 'landing width', widIn, '"',
          Math.ceil(flightsIn), Math.floor(flightsIn + SG.STAIR_U_GAP_MAX_IN),
          // A new width puts the middle flight back centred between the
          // landings (jb, 4 Dec 2026: "move the stair flight centralized
          // between the landings"); UPPER LANDING EXTRA can still set it off.
          v => write({ uGapIn: Math.max(0, Math.round((v - flightsIn) * 8) / 8), upperLandExtraIn: null })));
        // THE SPARE BETWEEN THE LANDINGS (jb, 1 Dec 2026: "extra should go
        // to the top and bottom landings even it out or allow the user to
        // adjust that"): what the middle flight does not take, half to each
        // landing unless set here -- the upper landing's share, the rest to
        // the lower.
        if (F.spareIn > 1e-6) {
          const spare = Math.round(F.spareIn * 8) / 8;
          box.append(inchRow('UPPER LANDING EXTRA', 'upper landing extra', F.upperExtraIn, `" OF ${spare}" (REST TO LOWER)`,
            0, Math.floor(spare * 8) / 8, v => write({ upperLandExtraIn: v })));
        }
      }
      // THE STAIR OVERALL (jb, 4 Dec 2026: "maybe we need some dimension
      // WIDTH OVERALL ... for L and U SHAPE ... in the OBJ PROP"): outer edge
      // to outer edge of everything drawn -- flights, landings, middle flight
      // -- along the top flight (LENGTH) and across it (WIDTH). Typing a size
      // grows or shrinks the landing to it; the flights keep their treads.
      // LENGTH is the landing's length (landExtraU); WIDTH is an L's landing
      // toward the turn (landExtraV) or a U's space between its flights
      // (uGapIn, the middle flight put back centred).
      {
        const len0 = Math.hypot(dx0, dz0) || 1;
        const du = { x: dx0 / len0, z: dz0 / len0 }, dv = { x: -du.z, z: du.x };
        const overallOf = st => {
          const p = SG.stairPlanParts(st, layout);
          const pts = [];
          [...p.runs, ...(p.middle ? [p.middle] : [])].forEach(r => {
            const n = { x: -r.dir.z, z: r.dir.x }, hw = r.widthFt / 2;
            const e = { x: r.start.x + r.dir.x * r.lenFt, z: r.start.z + r.dir.z * r.lenFt };
            [r.start, e].forEach(q => pts.push({ x: q.x + n.x * hw, z: q.z + n.z * hw }, { x: q.x - n.x * hw, z: q.z - n.z * hw }));
          });
          (p.landings || []).forEach(l => pts.push(...l.poly));
          const span = d => { const v = pts.map(q => q.x * d.x + q.z * d.z); return (Math.max(...v) - Math.min(...v)) * 12; };
          return { u: span(du), v: span(dv) };
        };
        const now = overallOf(stair);
        const r8 = v => Math.round(v * 8) / 8;
        const exU = extraNow('landExtraU');
        box.append(inchRow(`LENGTH OVERALL (${along})`, 'overall length', now.u, '"',
          Math.ceil(now.u - exU), Math.floor(now.u + 48 - exU),
          v => write({ landExtraU: Math.max(0, Math.min(48, r8(exU + v - now.u))) })));
        if (split.shape === 'L') {
          const exV = extraNow('landExtraV');
          box.append(inchRow(`WIDTH OVERALL (${across})`, 'overall width', now.v, '"',
            Math.ceil(now.v - exV), Math.floor(now.v + 48 - exV),
            v => write({ landExtraV: Math.max(0, Math.min(48, r8(exV + v - now.v))) })));
        } else {
          // What is not the space between the flights stays as drawn (both
          // flights, any SHIFT).
          // The narrowest is the middle flight's own run between them.
          const fixedIn = now.v - split.sepFt * 12;
          const lo = fixedIn + (split.midTreads > 0 ? split.sepFt * 12 - F.spareIn : 0);
          box.append(inchRow(`WIDTH OVERALL (${across})`, 'overall width', now.v, '"',
            Math.ceil(lo), Math.floor(lo + SG.STAIR_U_GAP_MAX_IN),
            v => write({ uGapIn: Math.max(0, Math.min(SG.STAIR_U_GAP_MAX_IN, r8(v - fixedIn))), upperLandExtraIn: null })));
        }
      }
    }

    // ── EACH FLIGHT SLID SIDEWAYS (jb, 29 Nov 2026) ────────────────────────
    //
    // "maybe have an adjustment for each stair to right and to left and i
    // can adjust on site as needed" ... "might need it for each flight". One
    // inch box per flight, plus to the right looking up it -- the compass
    // beside it says which way plus goes on the plan (setStairFlightShift).
    {
      const legsNow = stairLegWalks(stair);
      const flights = !split ? [[0, 'SHIFT FLIGHT']]
        : split.shape === 'L' ? [[0, 'SHIFT TOP FLIGHT'], [1, 'SHIFT BOTTOM FLIGHT']]
        : [[0, 'SHIFT TOP FLIGHT'], ...(split.midTreads > 0 ? [[1, 'SHIFT MIDDLE FLIGHT']] : []),
          [2, 'SHIFT BOTTOM FLIGHT']];
      flights.forEach(([leg, label]) => {
        const walk = legsNow[leg];
        if (!walk) return;
        const rh = rightHand(walk.dir);
        const plus = compassOf({ x: -rh.x, z: -rh.z }), minus = compassOf(rh);
        const row = document.createElement('div');
        row.dataset.propRow = `shift ${leg + 1}`;
        const name = document.createElement('div');
        name.className = 'props-title';
        name.textContent = label;
        const chips = document.createElement('div');
        chips.className = 'chip-row';
        const inch = document.createElement('input');
        inch.type = 'number';
        inch.dataset.stairShift = String(leg + 1);
        inch.min = String(-SG.STAIR_FLIGHT_SHIFT_MAX_IN);
        inch.max = String(SG.STAIR_FLIGHT_SHIFT_MAX_IN);
        inch.step = '0.5';
        inch.value = String(SG.stairFlightShiftIn(stair, leg));
        inch.style.width = '60px';
        inch.title = 'Slides this flight sideways, in inches: plus to the right looking up it, minus to the left. The landing stretches to keep it.';
        inch.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') inch.blur(); });
        inch.addEventListener('change', () => {
          setStairFlightShift(stair, leg, inch.value);
          showSelectionProps();
          if (typeof renderObjProp === 'function') renderObjProp();
        });
        const unit = document.createElement('span');
        unit.textContent = `" (+ ${plus} \u00b7 \u2212 ${minus})`;
        chips.append(inch, unit);
        row.append(name, chips);
        box.append(row);
      });
    }

    // ── WHICH EDGE HOLDS WHEN A FLIGHT'S WIDTH CHANGES (jb, 20 Dec 2026) ─
    //
    // "fix the side by the WALL so that the inner edge will move, but
    // sometimes the edge may need to move on other side". One pick per
    // flight: WALL / WELL on an L or U (WALL unless set; one chip that
    // flips), AUTO / LEFT / RIGHT looking up on a straight flight
    // (setStairFlightFix).
    {
      const flights = !split ? [[0, 'FIXED SIDE']]
        : split.shape === 'L' ? [[0, 'FIXED SIDE TOP'], [1, 'FIXED SIDE BOTTOM']]
        : [[0, 'FIXED SIDE TOP'], [1, 'FIXED SIDE MIDDLE'], [2, 'FIXED SIDE BOTTOM']];
      const options = [['auto', 'AUTO'], ['left', 'LEFT'], ['right', 'RIGHT']];
      const after = () => { showSelectionProps(); if (typeof renderObjProp === 'function') renderObjProp(); };
      flights.forEach(([leg, label]) => {
        const now = SG.stairFlightFix(stair, leg, !split);
        let row;
        if (split) {
          // One chip in the FLIGHTS grid's narrow FIXED column, saying the
          // side that holds; a press flips it to the other.
          row = document.createElement('div');
          const name = document.createElement('div');
          name.className = 'props-title';
          name.textContent = label;
          const chips = document.createElement('div');
          chips.className = 'chip-row';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'sel-chip';
          btn.dataset.propValue = now;
          btn.dataset.stairFix = String(leg + 1);
          btn.setAttribute('aria-pressed', 'true');
          btn.textContent = now === 'well' ? 'WELL' : 'WALL';
          btn.addEventListener('click', () => { setStairFlightFix(stair, leg, now === 'well' ? 'wall' : 'well'); after(); });
          chips.append(btn);
          row.append(name, chips);
        } else {
          row = propRow(label, options, now, id => { setStairFlightFix(stair, leg, id); after(); });
          row.querySelectorAll('button').forEach(b => { b.dataset.stairFix = `${leg + 1}:${b.dataset.propValue}`; });
        }
        row.dataset.propRow = `fixed ${leg + 1}`;
        row.title = !split
          ? 'Which edge stays put when the width changes: LEFT or RIGHT looking up, or AUTO (a side on a wall holds, else both ways).'
          : 'Which edge stays put when this flight gets wider or narrower: WALL keeps the outside edge and moves the inner one; WELL keeps the inside edge and moves the wall one. Press to switch.';
        box.append(row);
      });
    }

    // ── FROM THE OUTSIDE WALL (jb, 20 Dec 2026) ────────────────────────
    //
    // "the distance from the ext wall edge line to the edge of the stairs
    // (would be 5.5" on 2nd fl stairs) and more in the basement (... 14"
    // total) but i might need to adjust it". One box per flight whose wall
    // side has the house's outside face within 6 ft, reading the inches
    // there now; typed, the flight slides to it (setStairWallGap). The chip
    // beside it sets the usual figure for this floor.
    {
      const F = window.DraftFormatters;
      const after = () => { showSelectionProps(); if (typeof renderObjProp === 'function') renderObjProp(); };
      stairWallSides(stair).forEach(side => {
        const row = document.createElement('div');
        row.dataset.propRow = `from wall ${side.key}`;
        const name = document.createElement('div');
        name.className = 'props-title';
        name.textContent = `${side.label} FROM WALL (IN)`;
        const chips = document.createElement('div');
        chips.className = 'chip-row';
        const inch = document.createElement('input');
        inch.type = 'number';
        inch.dataset.stairWallGap = String(side.key);
        inch.min = '0';
        inch.step = '0.5';
        inch.value = String(side.gapIn);
        inch.style.width = '60px';
        inch.title = 'Inches from the outside face of the outside wall to this flight\'s edge. Type a number and the flight slides to it.';
        inch.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') inch.blur(); });
        inch.addEventListener('change', () => { setStairWallGap(stair, side.key, inch.value); after(); });
        const stdBtn = document.createElement('button');
        stdBtn.type = 'button';
        stdBtn.className = 'sel-chip';
        stdBtn.dataset.stairWallStd = String(side.key);
        stdBtn.textContent = F.formatInchesOnly(side.std);
        stdBtn.title = side.std > 6 ? 'Basement: 8" concrete + 1/2" air + 5 1/2" wall' : '2x6 wall: 5 1/2"';
        stdBtn.setAttribute('aria-pressed', String(Math.abs(side.gapIn - side.std) < 1e-3));
        stdBtn.addEventListener('click', () => { setStairWallGap(stair, side.key, side.std); after(); });
        chips.append(inch, stdBtn);
        row.append(name, chips);
        box.append(row);
      });
    }

    // ITS WIDTH, ONE RISER MORE OR LESS, AND ITS RAIL (Movie, 25 Oct: "One
    // PROPERTIES i'd like added is WIDTH", "ADD or SUBTRACT stair tread",
    // inside the riser limits). Through editStair, so the well is cut again
    // and the framing laid again with them; the panel and OBJ / PROP redrawn.
    const redraw = () => { showSelectionProps(); renderObjProp(); };
    const width = document.createElement('div');
    width.dataset.propRow = 'width';
    const wName = document.createElement('div');
    wName.className = 'props-title';
    wName.textContent = 'WIDTH (IN)';
    const wInput = document.createElement('input');
    wInput.type = 'number';
    wInput.dataset.stairWidth = '';
    wInput.min = String(stairMinWidthIn(stair));
    wInput.step = '1';
    wInput.value = String(Math.round((Number(stair.widthFt) || 3) * 12 * 8) / 8);
    wInput.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') wInput.blur(); });
    wInput.addEventListener('change', () => { setStairWidth(stair, wInput.value); redraw(); });
    width.append(wName, wInput);
    // EACH FLIGHT'S OWN WIDTH (jb, 12 Dec 2026: "i need to change the middle
    // (39) stairs to increase the width but don't see an option to change
    // it" ... "need one for the top too"). An L or U gets one box per flight
    // under WIDTH (IN), reading what the plan's figure on that flight says
    // (a flight drawn wider beside an exterior wall counts), and changing
    // that flight alone -- the same as a double-click on the figure
    // (setStairFlightWidth); WIDTH (IN) still sets them all.
    const flightWidthRows = [];
    if (split) {
      const parts = SG.stairPlanParts(stair, layout);
      const runs = parts?.runs || [];
      const drawn = split.shape === 'U' ? [runs[0], parts?.middle, runs[1]] : [runs[0], runs[1]];
      const flights = split.shape === 'L' ? [[0, 'TOP FLIGHT WIDTH'], [1, 'BOTTOM FLIGHT WIDTH']]
        : [[0, 'TOP FLIGHT WIDTH'], ...(parts?.middle ? [[1, 'MIDDLE FLIGHT WIDTH']] : []), [2, 'BOTTOM FLIGHT WIDTH']];
      flights.forEach(([leg, label]) => {
        const ownIn = SG.stairFlightWidthFt(stair, leg) * 12;
        const run = drawn[leg];
        const seenIn = run && Number(run.widthFt) > 0 ? Number(run.widthFt) * 12 : ownIn;
        const extra = seenIn - ownIn;
        const row = document.createElement('div');
        row.dataset.propRow = `flight width ${leg + 1}`;
        const name = document.createElement('div');
        name.className = 'props-title';
        name.textContent = label;
        const inch = document.createElement('input');
        inch.type = 'number';
        inch.dataset.stairFlightWidth = String(leg + 1);
        inch.min = String(stairMinWidthIn(stair) + Math.max(0, extra));
        inch.step = '1';
        inch.value = String(Math.round(seenIn * 8) / 8);
        inch.title = 'This flight alone, in inches, as its figure on the plan reads. The other flights stay where they are.';
        inch.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') inch.blur(); });
        inch.addEventListener('change', () => {
          const v = Number(inch.value);
          if (Number.isFinite(v) && Math.abs(v - seenIn) > 1e-6) setStairFlightWidth(stair, leg, v - extra);
          redraw();
        });
        row.append(name, inch);
        flightWidthRows.push(row);
      });
    }
    const risers = document.createElement('div');
    risers.dataset.propRow = 'risers';
    const rName = document.createElement('div');
    rName.className = 'props-title';
    rName.textContent = 'RISERS';
    const rRow = document.createElement('div');
    rRow.className = 'chip-row';
    const step = (face, by, key) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sel-chip';
      btn.textContent = face;
      btn.dataset.stairRisers = key;
      btn.addEventListener('click', () => { stepStairRisers(stair, by); redraw(); });
      return btn;
    };
    const count = document.createElement('span');
    count.dataset.stairRisersSaid = '';
    count.textContent = `${layout.risers} @ ${F.formatInchesOnly(layout.riserIn)} \u00b7 RUN ${F.formatArchitecturalInches(layout.runFt * 12)}`;
    rRow.append(step('\u2212', -1, 'less'), count, step('+', 1, 'more'));
    risers.append(rName, rRow);
    box.append(width, ...flightWidthRows, risers, propRow('RAIL', [['left', 'LEFT'], ['right', 'RIGHT'], ['both', 'BOTH'], ['none', 'NONE']],
      stair.rail || 'left', id => {
        stairEditMatched(stair, () => editStair(stair, st => { st.rail = id; return null; }));
        redraw();
      }));
    // THE FRONT AND THE UNDERSIDE (jb, 28 Nov 2026). The front: "a 1/2
    // board on the front of the steps to cover the hole" -- the riser board,
    // on unless taken off ("the kickplate on front or no plate"); stored only
    // when off. The underside: "just make underside / closed or show
    // stringers"; CLOSED is a 1/2" board on the slope, wood or "GYP (painted
    // white)" -- the stair SOFFIT, the switch's name (jb, 28 Nov). Both ON by default ("leave both of those ON and they can turn
    // them off"), the backing wood ("DEFAULT WOOD for backing"), so only
    // 'open' or 'gyp' is stored. Seen in 3D.
    const editLook = change => {
      stairEditMatched(stair, () => editStair(stair, st => { change(st); return null; }));
      redraw();
    };
    box.append(propRow('RISER BOARDS', [['on', 'ON'], ['off', 'NONE']],
      stair.riserBoards === false ? 'off' : 'on', id => editLook(st => {
        if (id === 'off') st.riserBoards = false; else delete st.riserBoards;
      })));
    const closed = stair.underside !== 'open';
    box.append(propRow('SOFFIT', [['closed', 'CLOSED'], ['open', 'SHOW STRINGERS']],
      closed ? 'closed' : 'open', id => editLook(st => {
        if (id === 'open') st.underside = 'open';
        else if (st.underside === 'open') delete st.underside;
      })));
    if (closed) {
      box.append(propRow('BACKING', [['wood', '1/2" WOOD'], ['gyp', '1/2" GYP (WHITE)']],
        stair.underside === 'gyp' ? 'gyp' : 'wood', id => editLook(st => {
          if (id === 'gyp') st.underside = 'gyp'; else delete st.underside;
        })));
    }

    // ── UPPER FLIGHTS WIDER BESIDE AN EXTERIOR WALL (jb, 23 Nov 2026) ──────
    //
    // "increase the upper floors by 9\" rather than reducing basement", one
    // row per leg ("a 2nd for the 2nd leg (for L and U) and 3rd leg (for U
    // only)"), each with its side, LEFT or RIGHT "when walking DOWN" that leg
    // -- the compass beside it, so the chip says which wall. Shown on any
    // flight of a stack that goes down to the basement; written to that
    // basement flight, which keeps its width, and carried to every flight
    // above it (setStairExtLeg).
    const base = stairBasementFlightOf(stair);
    if (base) {
      const head = document.createElement('div');
      head.className = 'props-title';
      head.dataset.stairExtHead = '';
      head.textContent = 'EXT. WALL (UPPER FLOORS WIDER)';
      box.append(head);
      const legs = stairExtLegsOf(base);
      const count = Math.max(1, Math.min(3, stairLegWalks(base).length));
      for (let i = 0; i < count; i++) {
        const e = legs[i];
        const row = propRow(`LEG ${i + 1}`, [['off', 'OFF'],
          ['left', `LEFT (${stairLegSideCompass(base, i, 'left')})`],
          ['right', `RIGHT (${stairLegSideCompass(base, i, 'right')})`]], e.side,
        id => { setStairExtLeg(stair, { leg: i, side: id }); redraw(); });
        row.dataset.propRow = `ext leg ${i + 1}`;
        const inch = document.createElement('input');
        inch.type = 'number';
        inch.dataset.stairExtIn = String(i + 1);
        inch.min = '0';
        inch.max = '24';
        inch.step = '0.5';
        // THE BOX SAYS WHAT THE PLAN DRAWS (jb, 25 Nov 2026: "it said it was
        // 9\" but it actually wasn't adjusted on the plan. it was 0"): an OFF
        // leg widens nothing, so it reads 0, not the 9" a side chip would
        // put on. Typing inches into it turns the wall side on at that much.
        inch.value = String(e.side === 'off' ? 0 : e.in);
        inch.title = 'Inches the flights above are wider than the basement flight, on the side picked (0 while OFF; a side chip puts on 9")';
        inch.style.width = '52px';
        inch.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') inch.blur(); });
        inch.addEventListener('change', () => {
          const v = Math.round(Number(inch.value) * 8) / 8;
          if (!(v >= 0 && v <= 24)) { sayOnStrip('EXT. WALL -- 0" to 24".'); redraw(); return; }
          setStairExtLeg(stair, { leg: i, in: v });
          redraw();
        });
        const unit = document.createElement('span');
        unit.textContent = '" WIDER';
        (row.querySelector('.chip-row') || row).append(inch, unit);
        box.append(row);
      }
    }

    // THE FLIGHT AS IT IS, in the painter's own words (drawStairs2D writes
    // `DN — {risers}R @ {riser}`), so the panel and the plan cannot disagree.
    // SHORT, and the length is load-bearing -- see the BEAM panel's note.
    const note = document.createElement('div');
    note.className = 'props-title';
    note.dataset.stairLayout = '';
    note.textContent = `${layout.risers}R @ ${F.formatInchesOnly(layout.riserIn)}`
      + ` · ${layout.treads} TREADS · ${stairWidthsSaid(stair, layout)}" WIDE`;
    box.append(note);
    return arrangeStairPanel(box, stair, layout, split);
  };

  // ── PROPERTIES BELONG TO WHAT IS SELECTED ─────────────────────────────────
  //
  // Movie, 19 Sep: "There should be a PROPERTIES box with in this case WALL
  // PROPERTIES, but there should also a PROPERTIES for ROOF, FLOOR, FENST,
  // LINE, etc (all objects)". This table is where the rest land.
  //
  // ONE ROUTER, SO THE BOX CANNOT DESCRIBE SOMETHING THAT IS NOT SELECTED.
  // showStructureProps was a watcher that returned early when the selection
  // was not a column or a beam AND LEFT THE OLD PANEL STANDING: place a
  // column, then press a wall, and COLUMN properties sat there with the
  // column long since deselected -- a panel whose edits went to a thing the
  // drafter could not see selected. Returning early is exactly how a panel
  // and its subject come apart, so no builder is allowed to decide for
  // itself whether to leave the box alone.
  // ── A SELECTED ROOF: ITS EDGES, THEIR OVERHANGS, ITS PITCH ─────────────
  //
  // Movie, 18 Oct, on North Point: "main roof overhang at 8ft except at the
  // front jog out, the side overhangs are only 2ft and at the left edge its
  // no overhang, diag edge 2-5.5"". One number for the whole roof cannot say
  // that, so a roof that is selected shows its EDGES: click one of them (or
  // step with the arrows) and the panel shows that edge's kind and overhang.
  //
  // EVERY OVERHANG IS WORKED FROM THE WALL LINE, NOT THE EAVE. The record's
  // `footprint` keeps the line the eaves hang from; an older roof gets one
  // worked back from its eave and its overhangs the first time an edge is
  // typed. Offsetting the EAVE instead goes wrong exactly where Movie needs
  // it: the jog-out's front brought onto the main eave line leaves the jog's
  // two sides with no length, and an edge of no length has no direction to be
  // pushed back out along.
  //
  // AND A ROOF SHAPED BY HAND STOPS FOLLOWING THE PROJECT PAGE (`follows:
  // 'none'`): a changed overhang there would otherwise put 8' back on the
  // edge he just made flush.
  let roofEdgeIdx = null;
  // WHERE ON THE EDGE it was clicked, for a CROSS GABLE put there. Null when
  // the edge was reached by the arrows: the gable then goes at its middle.
  let roofEdgeClick = null;
  const roofEdgeNear = (roof, worldPt) => {
    const G = window.DraftGeometry2D;
    const pts = roof?.points || [];
    let best = null, bestD = SELECT_GRAB_PX / view.scale;
    pts.forEach((pt, index) => {
      const next = pts[(index + 1) % pts.length];
      if (Math.hypot(next.x - pt.x, next.z - pt.z) < 1e-6) return;
      const { d } = G.pointToSegment(worldPt, { start: pt, end: next });
      if (d < bestD) { bestD = d; best = index; }
    });
    return best;
  };
  const roofOverhangs = roof => {
    const per = Array.isArray(roof.edgeOverhang) && roof.edgeOverhang.length === roof.points.length;
    const fallback = Number(roof.overhang) || 0;
    return roof.points.map((_, i) => {
      const v = per ? Number(roof.edgeOverhang[i]) : NaN;
      return Number.isFinite(v) ? v : fallback;
    });
  };
  const ringArea = ring => ring.reduce((sum, pt, i) => {
    const next = ring[(i + 1) % ring.length];
    return sum + (pt.x * next.z - next.x * pt.z);
  }, 0) / 2;
  // The kept wall line if it still hangs the eave where the eave is (some
  // other edit may have moved the roof since), else one worked back from the
  // eave -- which needs every edge to still have a length.
  const roofFootprint = roof => {
    const G = window.DraftGeometry2D;
    const pts = roof.points.map(pt => ({ x: pt.x, z: pt.z }));
    const was = roofOverhangs(roof);
    const kept = Array.isArray(roof.footprint) && roof.footprint.length === pts.length
      ? roof.footprint.map(pt => ({ x: pt.x, z: pt.z })) : null;
    if (kept) {
      const hung = G.offsetOutlineVariable(kept, was);
      if (hung.every((pt, i) => Math.hypot(pt.x - pts[i].x, pt.z - pts[i].z) < 0.01)) return kept;
    }
    if (pts.some((pt, i) => {
      const next = pts[(i + 1) % pts.length];
      return Math.hypot(next.x - pt.x, next.z - pt.z) < 1e-6;
    })) return null;
    return G.offsetOutlineVariable(pts, was.map(v => -v));
  };
  const setRoofOverhangs = (roof, want) => {
    const G = window.DraftGeometry2D;
    const max = window.DraftDrawingFormat.ROOF_OVERHANG_MAX_FT;
    if (want.some(v => !(v >= 0) || v > max)) {
      return `A roof overhang runs from 0 to ${max}'.`;
    }
    const footprint = roofFootprint(roof);
    if (!footprint) return 'This roof has an edge of no length, so the wall line under it cannot be found.';
    const eave = G.offsetOutlineVariable(footprint, want);
    if (eave.some(pt => !Number.isFinite(pt.x) || !Number.isFinite(pt.z))
      || Math.sign(ringArea(eave)) !== Math.sign(ringArea(footprint))) {
      return 'That overhang folds the roof over itself.';
    }
    roof.footprint = footprint.map(pt => ({ x: pt.x, y: 0, z: pt.z }));
    roof.points = eave.map((pt, i) => ({ ...roof.points[i], x: pt.x, z: pt.z }));
    roof.edgeOverhang = want.slice();
    roof.follows = 'none';
    return null;
  };
  // A RAISED HEEL, per edge, in inches; a roof with none raised keeps no list.
  const setRoofHeel = (roof, index, inches) => {
    const n = roof.points.length;
    const now = Array.isArray(roof.edgeHeelIn) && roof.edgeHeelIn.length === n
      ? roof.edgeHeelIn.map(v => Number(v) || 0) : roof.points.map(() => 0);
    const next = now.map((v, i) => (i === index ? inches : v));
    if (next.some(v => v > 0)) roof.edgeHeelIn = next; else delete roof.edgeHeelIn;
    return null;
  };
  // ── THE ROOF'S OWN WALLS: GABLE WALLS AND SIDE WALLS (jb, 29 Nov 2026) ──
  //
  // "can we make the 'line drawn' gable on the roof plan a real editable
  // 'gable wall'" -- "and the side walls too - for when the heel is raised
  // (and also when not raised they will just have a 0 height)".
  //
  // They are kept WITH THEIR ROOF EDGE, not as wall records: the elevations,
  // sections and 3D already stand a gable wall on the edge's wall line (the
  // edge in by `edgeOverhang`) and climb a side wall by its RAISE HEEL, so
  // the edge's numbers ARE the walls and every view keeps agreeing.
  //
  // A GABLE WALL MOVES, THE ROOF EDGE STAYS (jb's pick). Its SET BACK is
  // that edge's overhang taken from the roof edge inward, so the rake keeps
  // its place and the overhang grows or shrinks to match -- the other way
  // round from OVERHANG, THIS EDGE, which keeps the wall and moves the eave.
  const setGableSetBack = (roof, index, ft) => {
    const G = window.DraftGeometry2D;
    const max = window.DraftDrawingFormat.ROOF_OVERHANG_MAX_FT;
    if (!(ft >= 0) || ft > max) return `A gable wall sets back 0 to ${max}' from the roof edge.`;
    const pts = roof.points.map(pt => ({ x: pt.x, z: pt.z }));
    if (pts.some((pt, i) => {
      const next = pts[(i + 1) % pts.length];
      return Math.hypot(next.x - pt.x, next.z - pt.z) < 1e-6;
    })) return 'This roof has an edge of no length, so its wall line cannot be found.';
    const want = roofOverhangs(roof).map((v, i) => (i === index ? ft : v));
    const footprint = G.offsetOutlineVariable(pts, want.map(v => -v));
    if (footprint.some(pt => !Number.isFinite(pt.x) || !Number.isFinite(pt.z))
      || Math.sign(ringArea(footprint)) !== Math.sign(ringArea(pts))
      || Math.abs(ringArea(footprint)) < 1e-6) {
      return 'That set back runs the gable wall past the other side of the roof.';
    }
    roof.footprint = footprint.map(pt => ({ x: pt.x, y: 0, z: pt.z }));
    roof.edgeOverhang = want;
    roof.follows = 'none';
    return null;
  };
  // ── OUT PAST THE ROOF EDGE, THE EDGE COMES WITH IT (jb, 30 Nov 2026) ──
  //
  // "so i can align it with below, or move it out if i need too" -- and,
  // asked whether the roof edge should follow a gable wall dragged out past
  // it or stop it, jb: "go as you have it" (the edge comes out). A set back
  // under 0 is how far OUT: the gable edge is slid square to itself that
  // far, the edges either side run on along their own lines to meet it, and
  // the wall stands on the new edge with no overhang. 0 and up is
  // setGableSetBack as it was.
  const GABLE_OUT_MAX_FT = 10;
  const setGableWallAt = (roof, index, ft) => {
    if (!Number.isFinite(ft)) return 'Type how far the gable wall sets back from the roof edge.';
    if (ft >= 0) return setGableSetBack(roof, index, ft);
    if (-ft > GABLE_OUT_MAX_FT + 1e-9) return `A gable wall comes out ${GABLE_OUT_MAX_FT}' past its roof edge at most.`;
    const pts = roof.points;
    const n = pts.length;
    if (n < 3) return 'This roof has too few corners to move an edge.';
    const a = pts[index], b = pts[(index + 1) % n];
    const p0 = pts[(index - 1 + n) % n], p3 = pts[(index + 2) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (!(len > 1e-6)) return 'This roof has an edge of no length, so its wall line cannot be found.';
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
    const sign = ringArea(pts) > 0 ? 1 : -1;
    // OUT OF THE ROOF: the right of a ring of positive area in x/z.
    const ox = uz * sign, oz = -ux * sign;
    const by = -ft;
    // Where the slid edge's line meets the line through q along (dx, dz).
    const meet = (q, dx, dz) => {
      const den = dx * uz - dz * ux;
      if (Math.abs(den) < 1e-6 * Math.hypot(dx, dz)) return null;
      const sx = a.x + ox * by, sz = a.z + oz * by;
      const t = ((sx - q.x) * uz - (sz - q.z) * ux) / den;
      return { x: q.x + dx * t, z: q.z + dz * t };
    };
    const na = meet(a, a.x - p0.x, a.z - p0.z);
    const nb = meet(b, p3.x - b.x, p3.z - b.z);
    if (!na || !nb) return 'This gable runs on in line with the next edge, so it cannot come out past it here.';
    const next = pts.map((pt, i) => (i === index ? { ...pt, x: na.x, z: na.z }
      : i === (index + 1) % n ? { ...pt, x: nb.x, z: nb.z } : pt));
    const was = roof.points;
    roof.points = next;
    const refusal = setGableSetBack(roof, index, 0);
    if (refusal) { roof.points = was; return refusal; }
    return null;
  };
  // Does edge i run on in line with the edge before or after it?
  const roofEdgeInLineNext = (pts, i) => {
    const n = pts.length;
    const dirOf = k => { const a = pts[((k % n) + n) % n], b = pts[(((k + 1) % n) + n) % n]; const l = Math.hypot(b.x - a.x, b.z - a.z); return l > 1e-9 ? { x: (b.x - a.x) / l, z: (b.z - a.z) / l } : null; };
    const me = dirOf(i);
    if (!me) return false;
    return [i - 1, i + 1].some(k => { const o = dirOf(k); return o && Math.abs(me.x * o.z - me.z * o.x) < 1e-6 && me.x * o.x + me.z * o.z > 0; });
  };
  // A roof edge's wall line: the edge in by its own overhang (the same ring
  // the roof plan's inner gable stroke is drawn on).
  const roofWallLine = (roof, index) => {
    const G = window.DraftGeometry2D;
    const pts = roof?.points || [];
    const n = pts.length;
    if (n < 3 || index == null || index >= n) return null;
    const overs = G.roofWallOvers ? G.roofWallOvers(roof, roofOverhangs(roof)) : roofOverhangs(roof);
    const ring = overs.some(v => v > 0) ? G.offsetOutlineVariable(pts.map(pt => ({ x: pt.x, z: pt.z })), overs.map(v => -v)) : pts;
    let a = ring[index], b = ring[(index + 1) % n];
    // A bust piece beside an in-line piece set back to a different depth:
    // each stands square on its own line (no slant back to meet the other).
    if (G.roofEdgeWallLine && roofEdgeInLineNext(pts, index)) {
      const own = G.roofEdgeWallLine(pts, overs, index);
      if (own) { a = own.a; b = own.b; }
    }
    if (!a || !b || ![a.x, a.z, b.x, b.z].every(Number.isFinite)) return null;
    return { a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, over: overs[index] };
  };
  // A click near a GABLE wall line set back from its edge picks that wall
  // (an edge with no overhang is its own wall line, so the edge pick has it).
  let roofWallPicked = false;
  const roofWallNear = (roof, worldPt) => {
    const G = window.DraftGeometry2D;
    let best = null, bestD = SELECT_GRAB_PX / view.scale;
    (roof?.points || []).forEach((_, index) => {
      if (roofEdgeKind(roof.edges?.[index]) !== 'gable') return;
      const line = roofWallLine(roof, index);
      if (!line || !(line.over > 1e-6)) return;
      const { d } = G.pointToSegment(worldPt, { start: line.a, end: line.b });
      if (d < bestD) { bestD = d; best = index; }
    });
    return best;
  };
  // ── THE GABLE WALL'S DRAG (model/16 moveDrag kind 'gablewall') ─────────
  // The press: on the wall line of the picked roof's picked GABLE edge.
  // THE GABLE WALL AS THE ROOF PLAN DRAWS IT (jb, 30 Nov 2026: "it doesn't
  // appear on the plan as it does in the 3D i want the ones on the plan to
  // be the one on the 3D so i can edit it on the plan and the 3D will
  // change"): the 3D's own gable slab (viewer/house-mesh.js GABLE_THICK_FT,
  // 5 1/2") stood on the edge's wall line and run inward. Every GABLE edge
  // of every roof on the ROOF plan; { roof, index, a, b, quad } in world ft.
  const GABLE_WALL_THICK_FT = 5.5 / 12;
  // GABLE WALL ON / OFF for one edge (roof.edgeOpen, geometry-2d
  // roofGableOpen). The list is dropped once nothing is open.
  const setRoofGableOpen = (roof, index, open) => {
    const n = (roof.points || []).length;
    const list = Array.isArray(roof.edgeOpen) && roof.edgeOpen.length === n
      ? roof.edgeOpen.map(v => v === true) : roof.points.map(() => false);
    list[index] = !!open;
    if (list.some(Boolean)) roof.edgeOpen = list; else delete roof.edgeOpen;
  };
  // ── A GABLE WALL BUST INTO PIECES (jb, 4 Dec 2026) ─────────────────────
  //
  // "i'd like to be able to 'break' the gable wall and move it around and
  // change the 'bottom height' of the gable wall" -- "or BUST might be the
  // proper word". BUST GABLE WALL (OBJ / PROP) is BREAK held on the roof: a
  // click on the band puts a node on the roof edge there, and each piece is
  // a gable edge of its own. Picks jb took ("go"): a piece pushed OUT brings
  // only its own part of the roof edge with it (the roof jogs, as a broken
  // roof edge MOVEd does -- model/09 roofJogInline); BOTTOM HEIGHT from MAIN
  // FL 0'-0"; THICKNESS per piece. The returns either side of a moved piece
  // are gable edges too, and wear the piece's bottom and thickness.
  const gableEdgeDir = (pts, k) => {
    const n = pts.length, a = pts[(k + n) % n], b = pts[(k + 1 + n) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    return len > 1e-9 ? { x: (b.x - a.x) / len, z: (b.z - a.z) / len, len } : null;
  };
  const gableParallel = (u, v) => !!u && !!v && Math.abs(u.x * v.z - u.z * v.x) < 1e-3;
  // The gable returns of piece `index`: a gable neighbour that steps off
  // the piece's line to an edge running parallel to it again.
  const gablePieceReturns = (roof, index) => {
    const pts = roof?.points || [];
    const n = pts.length;
    if (n < 4) return [];
    const u = gableEdgeDir(pts, index);
    const out = [];
    [[-1, -2], [1, 2]].forEach(([near, far]) => {
      const k = (index + near + n) % n;
      if (roofEdgeKind(roof.edges?.[k]) !== 'gable') return;
      const v = gableEdgeDir(pts, k);
      if (!v || gableParallel(u, v)) return;
      if (gableParallel(u, gableEdgeDir(pts, index + far))) out.push(k);
    });
    return out;
  };
  // A PIECE: a gable edge with a gable neighbour in line with it (the other
  // half of the bust), or a return already stepped off.
  const gablePieceBusted = (roof, index) => {
    const pts = roof?.points || [];
    const n = pts.length;
    if (n < 4 || roofEdgeKind(roof.edges?.[index]) !== 'gable') return false;
    const u = gableEdgeDir(pts, index);
    const inline = [-1, 1].some(step => {
      const k = (index + step + n) % n;
      return roofEdgeKind(roof.edges?.[k]) === 'gable' && gableParallel(u, gableEdgeDir(pts, k));
    });
    return inline || gablePieceReturns(roof, index).length > 0;
  };
  // ONE PIECE SLID `inFt` INTO THE ROOF (minus = out), its part of the roof
  // edge with it and its overhang kept. Returns { index } (the piece's index
  // now) or a refusal. Every list is copied first, so the drag's `before`
  // is never spliced under it.
  const slideGablePiece = (roof, index, inFt) => {
    roof.points = roof.points.map(p => ({ ...p }));
    roof.edges = roof.points.map((_, k) => roofEdgeKind(roof.edges?.[k]));
    roof.edgeOverhang = roofOverhangs(roof).slice();
    const n0 = roof.points.length;
    ['edgeHeelIn', 'edgeOpen'].forEach(key => {
      if (Array.isArray(roof[key])) roof[key] = roof[key].length === n0 ? roof[key].slice() : undefined;
      if (roof[key] === undefined) delete roof[key];
    });
    if (Array.isArray(roof.edgeGableWall)) {
      if (roof.edgeGableWall.length === n0) roof.edgeGableWall = roof.edgeGableWall.map(e => (e ? { ...e } : null));
      else delete roof.edgeGableWall;
    }
    if (Array.isArray(roof.edgeTrim)) {
      if (roof.edgeTrim.length === n0) roof.edgeTrim = roof.edgeTrim.map(e => (e ? JSON.parse(JSON.stringify(e)) : null));
      else delete roof.edgeTrim;
    }
    const foot = roofFootprint(roof);
    if (foot && foot.length === n0) roof.footprint = foot.map(p => ({ ...p }));
    else delete roof.footprint;
    if (Math.abs(inFt) < 1e-6) return { index };
    let i = roofJogInline(roof, index);
    const sign = ringArea(roof.points) > 0 ? 1 : -1;
    const slid = slideEdge(roof.points, i, inFt * sign);
    const was = roof.points;
    roof.points = slid.map((p, k) => ({ ...was[k], x: p.x, z: p.z }));
    // Back in line: a return of no length goes (the bust node stays).
    const first = roof.points[i];
    dropEmptyGableReturns(roof);
    const iNow = roof.points.indexOf(first);
    if (iNow < 0) return 'That runs the gable wall piece onto its own corner.';
    i = iNow;
    // The returns the jog made, or that were there: the piece's own wall.
    const gw = roofGableWallOf(roof, i);
    if (gw) gablePieceReturns(roof, i).forEach(k => setRoofGableWall(roof, k, gw));
    const refusal = setGableSetBack(roof, i, roofOverhangs(roof)[i]);
    if (refusal) return refusal;
    if (Math.sign(ringArea(roof.points)) !== sign) return 'That runs the gable wall piece past the other side of the roof.';
    return { index: i };
  };
  // A return pulled back to no length when its piece comes back in line.
  const dropEmptyGableReturns = roof => {
    for (let guard = 0; guard < 50 && roof.points.length > 3; guard += 1) {
      const n = roof.points.length;
      const k = roof.points.findIndex((p, j) => {
        const q = roof.points[(j + 1) % n];
        return Math.hypot(q.x - p.x, q.z - p.z) < 1e-4;
      });
      if (k < 0) return;
      // Edge k has no length: point k goes (it sits on point k + 1), and
      // edge k with it -- edge k - 1 now runs to the very same spot.
      roof.points.splice(k, 1);
      ['edges', 'edgeOverhang', 'edgeHeelIn', 'edgeOpen', 'edgeGableWall', 'edgeTrim'].forEach(key => {
        if (Array.isArray(roof[key]) && roof[key].length === n) roof[key] = roof[key].filter((_, m) => m !== k);
      });
      if (Array.isArray(roof.footprint) && roof.footprint.length === n) roof.footprint = roof.footprint.filter((_, m) => m !== k);
    }
  };
  // The piece's bottom / thickness record (geometry-2d roofGableWallOf),
  // set or cleared key by key; the list goes once nothing is set.
  const roofGableWallOf = (roof, k) => window.DraftGeometry2D.roofGableWallOf(roof, k);
  const setRoofGableWall = (roof, index, patch) => {
    const n = (roof.points || []).length;
    const list = Array.isArray(roof.edgeGableWall) && roof.edgeGableWall.length === n
      ? roof.edgeGableWall.map(e => (e ? { ...e } : null)) : roof.points.map(() => null);
    const e = { ...(list[index] || {}), ...patch };
    Object.keys(e).forEach(key => { if (e[key] == null) delete e[key]; });
    list[index] = Object.keys(e).length ? e : null;
    if (list.some(Boolean)) roof.edgeGableWall = list; else delete roof.edgeGableWall;
  };
  // ── EAVE WALL/BEAM (jb, 4 Dec 2026) ──────────────────────────────────────
  // "i want the gable to go all 3 edges (even flat one" -- a wall under an
  // EAVE edge, as a gable edge has: ON / OFF (off to start, so no house
  // changes), SET BACK FROM ROOF EDGE (the roof stays), BUST, BOTTOM HEIGHT,
  // THICKNESS. Its top is the roof. jb named it ("EAVE WALL/BEAM because it
  // will be easy for a user to visuallize where it would be located"; a beam
  // may be built into it).
  const EAVE_WALL_LABEL = 'EAVE WALL/BEAM';
  // WHERE A ROOF'S PLATE STANDS, feet off MAIN FL 0'-0" (the elevations'
  // datum): the reference a wall's DROP BELOW ROOF is measured down from.
  const roofPlateElevFt = roof => {
    try {
      const CV = window.DraftCutView;
      const env = CV ? cutEnv() : null;
      const stack = env && CV.sectionLevelStack ? CV.sectionLevelStack(env) : null;
      const v = stack && CV.roofBaseElev ? Number(CV.roofBaseElev(roof, stack, env)) : NaN;
      return Number.isFinite(v) ? v : null;
    } catch (error) {
      return null;
    }
  };
  // A WALL BOTTOM THAT MAKES SENSE (jb, 4 Dec 2026: typed "-12" meaning
  // inches; the box reads feet, and -12'-0" stood the wall 12 ft under the
  // floor). No lower than 4 ft under MAIN FL 0'-0".
  const WALL_BOTTOM_MIN_FT = -4;
  const wallBottomRefusal = ft => {
    if (!Number.isFinite(ft)) return 'Type a height, like 8\'-1".';
    if (ft < WALL_BOTTOM_MIN_FT) return 'A wall bottom goes no lower than 4\'-0" under MAIN FL 0\'-0".';
    if (ft > 80) return 'A wall bottom goes up to 80\' off MAIN FL 0\'-0".';
    return null;
  };
  // THE BOTTOM OF THE FASCIA IS 0'-0" (jb, 4 Dec 2026: "can we make it 0-0
  // for the bottom of fascia and then if i go -12" it would drop -12" from
  // bottom of fascia"). The box reads INCHES off the fascia's bottom (-12 =
  // a foot below it; feet typed as -1' read the same); the wall keeps its
  // bottom as before, feet off MAIN FL 0'-0", so a house saved with one
  // looks the same. An eave's own fascia; a gable's, the roof's lowest eave
  // fascia (the rake board's low end). Blank = at the plate.
  const roofFasciaBottomFt = (roof, index) => {
    const CV = window.DraftCutView;
    const plate = roofPlateElevFt(roof);
    if (plate == null || !CV) return null;
    const fasciaIn = Number(roof.fascia) > 0 ? Number(roof.fascia) : CV.STANDARDS.ROOF_FASCIA_IN;
    const eave = plate + CV.STANDARDS.ROOF_FASCIA_IN / 12 + (CV.roofHeelShiftFt ? CV.roofHeelShiftFt(roof) : 0);
    const pitch = Number(roof.pitch) || 0;
    const overs = roofOverhangs(roof);
    const n = roof.points.length;
    const heel = Array.isArray(roof.edgeHeelIn) && roof.edgeHeelIn.length === n ? roof.edgeHeelIn : null;
    const at = k => eave + (heel ? (Number(heel[k]) || 0) / 12 : 0) - Math.max(0, overs[k] || 0) * pitch / 12 - fasciaIn / 12;
    if (roofEdgeKind(roof.edges?.[index]) === 'eave') return at(index);
    const eaves = roof.points.map((_, k) => k).filter(k => roofEdgeKind(roof.edges?.[k]) === 'eave');
    return eaves.length ? Math.min(...eaves.map(at)) : at(index);
  };
  const wallFasciaBottomField = (lone, index, put, what, again) => {
    const G2 = window.DraftGeometry2D;
    const F = window.DraftFormatters;
    const zero = roofFasciaBottomFt(lone, index);
    const shownIn = () => {
      const b = G2.roofGableBottomFt(lone, index);
      return b == null || zero == null ? null : Math.round((b - zero) * 12 * 1000) / 1000;
    };
    const row = numberField('BOTTOM (FROM BOTTOM OF FASCIA 0\'-0"), IN', shownIn() ?? 0, -480, 480, 0.25, v => {
      if (zero == null) { sayOnStrip('This roof stands on no wall of the drawing, so it has no fascia height to go from.'); return shownIn() ?? 0; }
      if (v === null) { sayOnStrip('Type inches off the bottom of the fascia: -12 drops the wall a foot below it.'); return shownIn() ?? 0; }
      const ft = Math.round((zero + v / 12) * 1e6) / 1e6;
      const why = wallBottomRefusal(ft);
      if (why) { sayOnStrip(why); return shownIn() ?? 0; }
      editRoofs([lone], roof => { put(roof, ft); roof.follows = 'none'; return null; });
      sayOnStrip(`${what} bottom ${v < 0 ? F.formatInchesOnly(-v) + ' below' : v > 0 ? F.formatInchesOnly(v) + ' above' : 'at'} the bottom of the fascia (${ft < 0 ? '-' : '+'}${F.formatArchitecturalInches(Math.abs(ft) * 12)} off MAIN FL 0'-0") -- it runs up to the roof.`);
      again();
      return v;
    }, { fractions: true });
    const input = row.querySelector('input');
    if (input && shownIn() == null) { input.value = ''; input.placeholder = 'AT THE PLATE'; }
    return row;
  };
  // THE SOFFIT'S HEIGHT (jb, 4 Dec 2026: "maybe we should allow user to drop
  // or lift the soffit in the same way" -- "leave that 0,0 at bot of fascia
  // ref location"). Per roof: every soffit under it (an eave's overhang, a
  // porch ceiling) at this many inches off the bottom of its fascia, + up,
  // - down. Blank puts each back where it stood (an eave's at the fascia's
  // foot, a porch ceiling there too -- jb, 5 Dec 2026: "bottom of fascia (as
  // starting point default)").
  const roofSoffitField = (targets, again) => {
    const G2 = window.DraftGeometry2D;
    const F = window.DraftFormatters;
    const now = () => {
      const v = targets.map(r => G2.roofSoffitLiftFt(r));
      return v.every(x => x === v[0]) && v[0] != null ? Math.round(v[0] * 12 * 1000) / 1000 : null;
    };
    const row = numberField('INSIDE SOFFIT (FROM BOTTOM OF FASCIA 0\'-0"), IN', now() ?? 0, -48, 48, 0.25, v => {
      if (v === null && !String(row.querySelector('input').value).trim()) {
        editRoofs(targets, roof => { delete roof.soffitIn; return null; });
        sayOnStrip('INSIDE SOFFIT back to the bottom of the fascia.');
        again();
        return 0;
      }
      if (v === null || !(v >= -48 && v <= 48)) { sayOnStrip('The inside soffit moves from 48" below the bottom of the fascia to 48" above it.'); return now() ?? 0; }
      editRoofs(targets, roof => { roof.soffitIn = Math.round(v * 1000) / 1000; return null; });
      sayOnStrip(`INSIDE SOFFIT ${v < 0 ? F.formatInchesOnly(-v) + ' below' : v > 0 ? F.formatInchesOnly(v) + ' above' : 'at'} the bottom of the fascia: the porch ceiling inside the walls. The soffits under the overhangs stay at the fascia bottom.`);
      again();
      return v;
    }, { fractions: true });
    row.dataset.roofSoffit = '1';
    const input = row.querySelector('input');
    if (input && now() == null) {
      const v = targets.map(r => G2.roofSoffitLiftFt(r) || 0);
      if (v.some(x => x !== v[0])) { input.value = ''; input.placeholder = 'VARIES'; }
      else input.value = String(Math.round(v[0] * 12 * 1000) / 1000);
    }
    return row;
  };
  // ON PLAN (jb, 14 Dec 2026: "i need a method to show the some gables on
  // the elevation but not on the floor plan" -- "some i'd like to not show
  // on both" -- "and some to show on both"). Apart from the wall's own
  // ON / OFF (built: elevations, sections, 3D), whether its band is drawn on
  // the ROOF and CEILING plans and printed on the ROOF PLAN sheet. Kept on
  // the edge's edgeGableWall record as `plan`; geometry-2d roofWallOnPlan.
  const wallOnPlanRow = (lone, index, again) => {
    const shown = !!window.DraftGeometry2D.roofWallOnPlan(lone, index);
    const row = propRow('ON PLAN', [['on', 'ON'], ['off', 'OFF']], shown ? 'on' : 'off', id => {
      if ((id === 'on') === shown) return;
      editRoofs([lone], roof => { setRoofGableWall(roof, index, { plan: id === 'on' }); return null; });
      sayOnStrip(id === 'on' ? 'ON PLAN -- this wall is drawn on the ROOF and CEILING plans and the ROOF PLAN sheet.'
        : 'OFF PLAN -- left off the ROOF and CEILING plans and the ROOF PLAN sheet (dashed here to pick it); elevations keep it.');
      again();
    });
    row.title = 'Draw this wall on the ROOF and CEILING plans and the ROOF PLAN sheet';
    return row;
  };
  // ── PARAPET (jb, 2 Jan 2027: "parapets and drains also a good idea") ────
  // A wall up past the roof at this edge, or at every edge at once. Its
  // outside is the wall under it carried on up, so putting one on takes that
  // edge's overhang to nothing. geometry-2d roofParapets.
  const parapetRows = (box, lone, index, again) => {
    const G2 = window.DraftGeometry2D;
    const F = window.DraftFormatters;
    const can = (roof, i) => ['eave', 'gable'].includes(roofEdgeKind(roof.edges?.[i]));
    const high = G2.roofParapetIn(lone, index);
    const turn = (which, inches) => {
      const refusal = editRoofs([lone], roof => {
        const hit = roof.points.map((_, i) => can(roof, i) && (which == null || i === which));
        if (inches) {
          const overs = roofOverhangs(roof);
          if (overs.some((v, i) => hit[i] && v > 1e-9)) {
            const no = setRoofOverhangs(roof, overs.map((v, i) => (hit[i] ? 0 : v)));
            if (no) return no;
          }
        }
        hit.forEach((yes, i) => { if (yes) setRoofGableWall(roof, i, { parapet: inches || null }); });
        if (!roof.points.some((_, i) => G2.roofParapetIn(roof, i))) delete roof.capColor;
        roof.follows = 'none';
        return null;
      });
      sayOnStrip(refusal || (inches
        ? `PARAPET ${F.formatArchitecturalInches(inches)} above the roof ${which == null ? 'on every edge' : 'on this edge'} -- the wall carries on up, with a cap flashing.`
        : `PARAPET OFF ${which == null ? 'on every edge' : 'on this edge'}.`));
      again();
    };
    const row = propRow('PARAPET', [['on', 'ON'], ['off', 'OFF']], high ? 'on' : 'off', id => {
      if ((id === 'on') === !!high) return;
      turn(index, id === 'on' ? G2.PARAPET_IN : 0);
    });
    row.dataset.parapet = '';
    row.title = 'The wall under this edge carries on up past the roof, level all round';
    box.append(row);
    if (!high) return;
    const tall = propField('PARAPET HEIGHT ABOVE ROOF', high / 12, ft => {
      const v = Math.round(ft * 12 * 1000) / 1000;
      if (!(v >= 1 && v <= G2.PARAPET_MAX_IN)) return `A parapet stands from 1" to ${G2.PARAPET_MAX_IN / 12}' above the roof.`;
      editRoofs([lone], roof => { setRoofGableWall(roof, index, { parapet: v }); return null; });
      return null;
    }, again);
    tall.dataset.parapetHeight = '';
    tall.title = 'Above the highest the roof comes to along its parapets';
    box.append(tall);
    const chips = document.createElement('div');
    chips.className = 'props-row';
    [['ALL EDGES', 'parapetAll', high, 'This parapet on every edge of the roof'], ['NONE', 'parapetNone', 0, 'Take the parapet off every edge']].forEach(([word, key, v, title]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sel-chip'; b.dataset[key] = ''; b.textContent = word; b.title = title;
      b.addEventListener('click', () => turn(null, v));
      chips.append(b);
    });
    box.append(chips);
    const colours = window.DraftWallTypes ? window.DraftWallTypes.fasciaColoursFor('pfm') : [];
    if (colours.length) {
      const now = lone.capColor || '';
      const pick = propRow('CAP FLASHING', colours.map(([name, hex]) => [hex, name.toUpperCase()]),
        now || (window.DraftWallTypes.fasciaColourOf ? window.DraftWallTypes.fasciaColourOf(lone) : '#ffffff'), hex => {
          editRoofs([lone], roof => { roof.capColor = hex; return null; });
          again();
        });
      pick.dataset.parapetCap = '';
      box.append(pick);
    }
  };
  const eaveWallRows = (box, lone, index, again) => {
    const G2 = window.DraftGeometry2D;
    const F = window.DraftFormatters;
    const on = !!G2.roofEaveWallOn(lone, index);
    box.append(propRow(EAVE_WALL_LABEL, [['on', 'ON'], ['off', 'OFF']], on ? 'on' : 'off', id => {
      if ((id === 'on') === on) return;
      editRoofs([lone], roof => { setRoofGableWall(roof, index, { on: id === 'on' ? true : null }); roof.follows = 'none'; return null; });
      sayOnStrip(id === 'on' ? `${EAVE_WALL_LABEL} ON -- a wall under this eave, up to the roof. Set its BOTTOM HEIGHT and SET BACK.`
        : `${EAVE_WALL_LABEL} OFF -- no wall under this eave.`);
      again();
    }));
    if (!on) return;
    box.append(wallOnPlanRow(lone, index, again));
    box.append(propField('SET BACK FROM ROOF EDGE', G2.roofEaveWallBackFt(lone, index), ft => {
      if (!(ft >= 0 && ft <= 20)) return `An ${EAVE_WALL_LABEL} sets back from 0" to 20' in from the roof edge.`;
      editRoofs([lone], roof => { setRoofGableWall(roof, index, { back: ft > 1e-9 ? Math.round(ft * 1e6) / 1e6 : null }); return null; });
      sayOnStrip(ft > 0 ? `${EAVE_WALL_LABEL} set back ${F.formatArchitecturalInches(ft * 12)} -- the roof edge stays, the eave overhangs it.`
        : `${EAVE_WALL_LABEL} out at the roof edge.`);
      return null;
    }, again));
    const bust = document.createElement('button');
    bust.type = 'button';
    bust.className = 'sel-chip';
    bust.dataset.gableWallBust = '';
    bust.textContent = 'BUST ' + EAVE_WALL_LABEL;
    bust.title = 'Click on the wall to break it into pieces there -- as many as you like; ENTER ends it. Then set each piece on its own.';
    bust.addEventListener('click', () => { if (typeof pressBreak === 'function') pressBreak(); });
    box.append(bust);
    const bottom = G2.roofGableBottomFt(lone, index);
    box.append(wallFasciaBottomField(lone, index, (roof, ft) => { setRoofGableWall(roof, index, { bottom: ft }); return null; }, EAVE_WALL_LABEL, again));
    if (bottom != null) {
      const plate = document.createElement('button');
      plate.type = 'button';
      plate.className = 'sel-chip';
      plate.dataset.gableWallAtPlate = '';
      plate.textContent = 'RESET BOTTOM';
      plate.addEventListener('click', () => {
        editRoofs([lone], roof => { setRoofGableWall(roof, index, { bottom: null }); return null; });
        sayOnStrip(`${EAVE_WALL_LABEL} starts at the plate again.`);
        again();
      });
      box.append(plate);
    }
    box.append(numberField('THICKNESS, IN', G2.roofGableThickFt(lone, index) * 12, 1, 48, 0.25, v => {
      if (v === null || !(v >= 1 && v <= 48)) {
        sayOnStrip('A wall is 1" to 48" thick.');
        return G2.roofGableThickFt(lone, index) * 12;
      }
      if (Math.abs(v - G2.roofGableThickFt(lone, index) * 12) < 1e-9) return v;
      editRoofs([lone], roof => { setRoofGableWall(roof, index, { thick: Math.abs(v - 5.5) < 1e-9 ? null : v }); return null; });
      sayOnStrip(`${EAVE_WALL_LABEL} ${inchText(v)} thick -- from its outside face in.`);
      again();
      return v;
    }, { fractions: true }));
  };
  // ── SEVERAL WALLS PICKED AT ONCE (jb, 4 Dec 2026) ─────────────────────
  // "can we allow the user to select mulplt gables by holding the SHIFT key
  // while selevtin". SHIFT + click on a GABLE WALL or EAVE WALL/BEAM band
  // adds it to the pick (or takes it off); every picked band lights up and
  // OBJ / PROP sets them all at once, one UNDO. A plain click picks one again.
  let wallPicks = [];
  let wallPicksFor = null;
  const wallPicksValid = () => wallPicks.length > 0 && wallPicksFor === selection
    && wallPicks.every(p => (p.roof.points || []).length > p.index);
  const roofWallBandPicked = band => wallPicksValid() && wallPicks.some(p => p.roof === band.roof && p.index === band.index);
  const wallPickShift = at => {
    if (!(filterAllows('roof') || filterAllows('wall')) || !gableWallRoofs().length) return false;
    const band = gableWallBandAt(at);
    if (!band) return false;
    let picks = wallPicksValid() ? wallPicks.slice() : [];
    if (!picks.length && selection.length === 1 && selection[0].type === 'roof' && roofEdgeIdx != null) {
      const held = selection[0].item;
      if (gableWallBands([held]).some(b => b.index === roofEdgeIdx)) picks.push({ roof: held, index: roofEdgeIdx });
    }
    const k = picks.findIndex(p => p.roof === band.roof && p.index === band.index);
    if (k >= 0) picks.splice(k, 1); else picks.push({ roof: band.roof, index: band.index });
    const roofsPicked = [...new Set(picks.map(p => p.roof))];
    setSelection(roofsPicked.map(item => ({ type: 'roof', item })));
    wallPicks = picks;
    wallPicksFor = selection;
    roofEdgeIdx = picks.length ? picks[picks.length - 1].index : null;
    roofEdgeClick = null;
    roofWallPicked = picks.length > 0;
    sayOnStrip(picks.length > 1 ? `${picks.length} WALLS PICKED -- OBJ / PROP sets them all together. SHIFT + click adds or takes one off.`
      : picks.length ? 'WALL picked -- SHIFT + click another to pick more.' : 'No wall picked.');
    showSelectionProps();
    renderObjProp();
    paint();
    return true;
  };
  // OBJ / PROP for the picked walls: what every one of them takes.
  const multiWallNode = again => {
    const G2 = window.DraftGeometry2D;
    const F = window.DraftFormatters;
    const picks = wallPicks.slice();
    const box = document.createElement('div');
    const head = document.createElement('div');
    head.className = 'props-title';
    head.dataset.wallPicks = String(picks.length);
    head.textContent = `${picks.length} WALLS PICKED`;
    box.append(head);
    const isEave = p => roofEdgeKind(p.roof.edges?.[p.index]) === 'eave';
    const same = list => (list.every(v => v === list[0]) ? list[0] : null);
    const roofsOf = [...new Set(picks.map(p => p.roof))];
    // Each roof once, its picked walls changed together; one undo for all.
    const editPicks = fn => {
      const refusal = editRoofs(roofsOf, roof => {
        for (const p of picks.filter(q => q.roof === roof)) {
          const why = fn(roof, p);
          if (why) return why;
        }
        roof.follows = 'none';
        return null;
      });
      if (refusal) sayOnStrip(refusal);
      return refusal;
    };
    const onNow = p => (isEave(p) ? !!G2.roofEaveWallOn(p.roof, p.index) : !G2.roofGableOpen(p.roof, p.index));
    const allOn = same(picks.map(onNow));
    box.append(propRow('WALL', [['on', 'ON'], ['off', 'OFF']], allOn == null ? null : allOn ? 'on' : 'off', id => {
      editPicks((roof, p) => {
        if (isEave(p)) setRoofGableWall(roof, p.index, { on: id === 'on' ? true : null });
        else setRoofGableOpen(roof, p.index, id === 'off');
        return null;
      });
      sayOnStrip(`${picks.length} WALLS ${id === 'on' ? 'ON' : 'OFF'}.`);
      again();
    }));
    {
      const name = box.lastChild && box.lastChild.querySelector('.props-title');
      if (name) name.textContent = 'ON ELEVATION';
    }
    // ON PLAN for every picked wall at once (jb, 14 Dec 2026).
    const allPlan = same(picks.map(p => !!G2.roofWallOnPlan(p.roof, p.index)));
    box.append(propRow('ON PLAN', [['on', 'ON'], ['off', 'OFF']], allPlan == null ? null : allPlan ? 'on' : 'off', id => {
      editPicks((roof, p) => { setRoofGableWall(roof, p.index, { plan: id === 'on' }); return null; });
      sayOnStrip(`${picks.length} WALLS ${id === 'on' ? 'ON' : 'OFF'} PLAN.`);
      again();
    }));
    const backOf = p => (isEave(p) ? G2.roofEaveWallBackFt(p.roof, p.index) : roofOverhangs(p.roof)[p.index]);
    box.append(propField('SET BACK FROM ROOF EDGE', same(picks.map(backOf)), ft => {
      if (!(ft >= 0 && ft <= 20)) return 'Picked walls set back from 0" to 20\' in from the roof edge.';
      const refusal = editPicks((roof, p) => {
        if (isEave(p)) { setRoofGableWall(roof, p.index, { back: ft > 1e-9 ? Math.round(ft * 1e6) / 1e6 : null }); return null; }
        return setGableWallAt(roof, p.index, ft);
      });
      if (!refusal) sayOnStrip(`${picks.length} WALLS set back ${F.formatArchitecturalInches(ft * 12)} -- the roof edges stay.`);
      return refusal;
    }, again));
    // BOTTOM, inches off each wall's own fascia bottom.
    const shownOf = p => {
      const b = G2.roofGableBottomFt(p.roof, p.index);
      const z = roofFasciaBottomFt(p.roof, p.index);
      return b == null || z == null ? null : Math.round((b - z) * 12 * 1000) / 1000;
    };
    const shown = picks.map(shownOf);
    const common = shown.every(v => v != null && Math.abs(v - shown[0]) < 1e-6) ? shown[0] : null;
    const bottomRow = numberField('BOTTOM (FROM BOTTOM OF FASCIA 0\'-0"), IN', common ?? 0, -480, 480, 0.25, v => {
      if (v === null) { sayOnStrip('Type inches off the bottom of the fascia: -12 drops the walls a foot below it.'); return common ?? 0; }
      const refusal = editPicks((roof, p) => {
        const z = roofFasciaBottomFt(roof, p.index);
        if (z == null) return 'A picked roof stands on no wall of the drawing, so it has no fascia height to go from.';
        const ft = Math.round((z + v / 12) * 1e6) / 1e6;
        const why = wallBottomRefusal(ft);
        if (why) return why;
        if (isEave(p)) setRoofGableWall(roof, p.index, { bottom: ft });
        else setGablePiece(roof, p.index, { bottom: ft });
        return null;
      });
      if (!refusal) sayOnStrip(`${picks.length} WALLS: bottom ${v < 0 ? F.formatInchesOnly(-v) + ' below' : v > 0 ? F.formatInchesOnly(v) + ' above' : 'at'} the bottom of the fascia -- they run up to the roof.`);
      again();
      return v;
    }, { fractions: true });
    if (common == null) {
      const inp = bottomRow.querySelector('input');
      if (inp) { inp.value = ''; inp.placeholder = shown.every(v => v == null) ? 'AT THE PLATE' : 'VARIES'; }
    }
    box.append(bottomRow);
    if (shown.some(v => v != null)) {
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'sel-chip';
      reset.dataset.gableWallAtPlate = '';
      reset.textContent = 'RESET BOTTOM';
      reset.addEventListener('click', () => {
        editPicks((roof, p) => { if (isEave(p)) setRoofGableWall(roof, p.index, { bottom: null }); else setGablePiece(roof, p.index, { bottom: null }); return null; });
        sayOnStrip(`${picks.length} WALLS start at the plate again.`);
        again();
      });
      box.append(reset);
    }
    const thickNow = same(picks.map(p => Math.round(G2.roofGableThickFt(p.roof, p.index) * 12 * 1000) / 1000));
    const thickRow = numberField('THICKNESS, IN', thickNow ?? 5.5, 1, 48, 0.25, v => {
      if (v === null || !(v >= 1 && v <= 48)) { sayOnStrip('A wall is 1" to 48" thick.'); return thickNow ?? 5.5; }
      editPicks((roof, p) => {
        const patch = { thick: Math.abs(v - 5.5) < 1e-9 ? null : v };
        if (isEave(p)) setRoofGableWall(roof, p.index, patch); else setGablePiece(roof, p.index, patch);
        return null;
      });
      sayOnStrip(`${picks.length} WALLS ${inchText(v)} thick.`);
      again();
      return v;
    }, { fractions: true });
    if (thickNow == null) { const inp = thickRow.querySelector('input'); if (inp) { inp.value = ''; inp.placeholder = 'VARIES'; } }
    box.append(thickRow);
    // The SOFFIT of every roof the picked walls belong to.
    box.append(roofSoffitField(roofsOf, again));
    return box;
  };
  // BOTTOM / THICKNESS for a piece and its returns, one edit.
  const setGablePiece = (roof, index, patch) => {
    [index, ...gablePieceReturns(roof, index)].forEach(k => setRoofGableWall(roof, k, patch));
    roof.follows = 'none';
    return null;
  };
  // ── A ROOF EDGE OR GABLE WALL SLID SQUARE CATCHES (jb, 4 Dec 2026) ─────
  //
  // "i'd like the nodes to snap when i try to move the gable". The slide
  // feels what a shape's edge feels (loopEdgeSeek: a node or corner within
  // its length, a parallel face), and ALSO the roof's own other edges in line
  // with it -- the other pieces of a bust gable, which the magnet leaves out
  // as the roof's own -- so a piece pulled back lands in line with them,
  // from as near as the roof's edge stop catches.
  // `seek` = { before: { points }, index, magnet }; `dist` across along the
  // edge's left normal; `{ dist, lit }` or null.
  const roofEdgeSeek = (seek, dist, hand) => {
    let got = loopEdgeSeek(seek, dist, hand);
    const pts = seek.before?.points || [], i = seek.index, n = pts.length;
    const a = pts[i], b = pts[(i + 1) % n];
    if (!a || !b) return got;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (!(len > 1e-6)) return got;
    const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len }, nn = { x: -u.z, z: u.x };
    const ownAt = d => ({ a: { x: a.x + nn.x * d, z: a.z + nn.z * d }, b: { x: b.x + nn.x * d, z: b.z + nn.z * d } });
    let gotGap = got ? Math.abs(got.dist - dist) : Infinity;
    pts.forEach((p, k) => {
      if (k === i) return;
      const q = pts[(k + 1) % n];
      const ex = q.x - p.x, ez = q.z - p.z, el = Math.hypot(ex, ez);
      if (!(el > 1e-6) || Math.abs(u.x * ez - u.z * ex) / el > 1e-3) return;
      const at = (p.x - a.x) * nn.x + (p.z - a.z) * nn.z;
      const gap = at - dist;
      if (Math.abs(at) < 1e-6) return;   // where it stood: no catch
      // The roof's own lines catch as its edge stop does (the one snap
      // rule's 3" on the plan, by SNAP STRENGTH), not from a face's reach.
      if (Math.abs(gap) > ROOF_EDGE_STOP_IN / 12 * snapStrength() || Math.abs(gap) >= gotGap) return;
      gotGap = Math.abs(gap);
      const own = ownAt(at);
      got = { dist: at, lit: { seg: { a: { x: p.x, z: p.z }, b: { x: q.x, z: q.z } }, own,
        pt: { x: (own.a.x + own.b.x) / 2, y: 0, z: (own.a.z + own.b.z) / 2 } } };
    });
    return got;
  };
  // One set of bands for MODEL and the LAYOUT ROOF PLAN sheet alike
  // (geometry-2d roofGableWallBands), each carrying its roof here.
  const gableWallBands = (list = roofs()) => list.flatMap(roof =>
    window.DraftGeometry2D.roofGableWallBands(roof).map(band => ({ roof, ...band })));
  // A press on a gable wall band (or within grab of its line), nearest first.
  // The roofs whose gable walls this plan shows: the ROOF plan's own, and
  // on the CEILING plan the ROOF level's (jb, 30 Nov 2026: "maybe the
  // 'gables on the ceiling and roof plan can act like WALLS").
  const gableWallRoofs = () => {
    const lv = Number(activeLevelId());
    if (lv === ROOF_LEVEL_ID) return roofs();
    const LV = window.DraftLayerViews;
    if (LV && lv === LV.CEILING_LEVEL_ID) {
      return (drawing?.roofs || []).filter(roof => Number(roof?.levelId) === ROOF_LEVEL_ID);
    }
    return [];
  };
  const gableWallBandAt = worldPt => {
    const G = window.DraftGeometry2D;
    const reach = SELECT_GRAB_PX / view.scale;
    let best = null;
    gableWallBands(gableWallRoofs()).forEach(band => {
      const mid = { a: { x: (band.quad[0].x + band.quad[3].x) / 2, z: (band.quad[0].z + band.quad[3].z) / 2 },
        b: { x: (band.quad[1].x + band.quad[2].x) / 2, z: (band.quad[1].z + band.quad[2].z) / 2 } };
      const { d } = G.pointToSegment(worldPt, { start: mid.a, end: mid.b });
      if (d <= reach + GABLE_WALL_THICK_FT / 2 && (!best || d < best.d)) best = { ...band, d };
    });
    return best;
  };
  const gableWallGrab = worldPt => {
    const G = window.DraftGeometry2D;
    let lone = selection.length === 1 && selection[0].type === 'roof' ? selection[0].item : null;
    let index = roofEdgeIdx;
    let line = lone && index != null && (roofEdgeKind(lone.edges?.[index]) === 'gable' || G.roofEaveWallOn(lone, index)) ? roofWallLine(lone, index) : null;
    const near = line ? G.pointToSegment(worldPt, { start: line.a, end: line.b }).d <= SELECT_GRAB_PX / view.scale : false;
    if (!near) {
      // ONE PRESS PICKS IT: no roof to pick first, no edge after.
      // A GABLE WALL IS A ROOF'S AND A WALL, so either filter lets it through.
      if (!(filterAllows('roof') || filterAllows('wall')) || !gableWallRoofs().length) return null;
      const band = gableWallBandAt(worldPt);
      if (!band) return null;
      lone = band.roof; index = band.index; line = roofWallLine(lone, index);
      wallPicks = [];
      roofEdgeIdx = index;
      roofEdgeClick = null;
      roofWallPicked = true;
      setSelection([{ type: 'roof', item: lone }]);
      sayOnStrip(G.roofEaveWallOn(lone, index)
        ? `${EAVE_WALL_LABEL} picked -- drag it in or out from the roof edge; the roof stays. OBJ / PROP has SET BACK, BOTTOM HEIGHT and THICKNESS.`
        : 'GABLE WALL picked -- drag it in or out; it catches the outside face of the wall below. OBJ / PROP has SET BACK and ON THE WALL BELOW.');
    }
    if (!line) return null;
    const pts = lone.points.map(pt => ({ x: pt.x, z: pt.z }));
    const eave = !!G.roofEaveWallOn(lone, index);
    const overs = G.roofWallOvers ? G.roofWallOvers(lone, roofOverhangs(lone)) : roofOverhangs(lone);
    // (an edge just picked here: a ring, fresh)
    const ring = overs.some(v => v > 0) ? G.offsetOutlineVariable(pts, overs.map(v => -v)) : pts;
    return {
      roof: lone, index, before: { ...lone }, from: overs[index] || 0, eave,
      piece: eave ? false : gablePieceBusted(lone, index),
      line, sign: ringArea(pts) > 0 ? 1 : -1,
      seek: { before: { points: ring }, index, magnet: null },
    };
  };
  // ── A GABLE END'S OVERHANG, DRAGGED (jb, 30 Nov 2026) ───────────────────
  // "on the gable end of a roof can i select the END so that i could
  // increase or reduce the overhang easily (like when i select a wall in
  // the middle and then can move it paralel real easy". A press on the
  // middle of a GABLE edge's own line (clear of its two nodes, and on the
  // outside of the gable wall when the two share the line) picks that END
  // and a drag slides it square to itself: the overhang there grows or
  // shrinks and the gable wall stays (setRoofOverhangs, as OVERHANG does).
  const roofEndAt = worldPt => {
    if (!(filterAllows('roof') || filterAllows('wall')) || Number(activeLevelId()) !== ROOF_LEVEL_ID) return null;
    const reach = SELECT_GRAB_PX / view.scale;
    const clearOfNode = (SELECT_GRAB_PX * 1.5) / view.scale;
    let best = null;
    roofs().forEach(roof => {
      const pts = roof?.points || [];
      const n = pts.length;
      if (n < 3) return;
      const sign = ringArea(pts) > 0 ? 1 : -1;
      const overs = roofOverhangs(roof);
      pts.forEach((a, i) => {
        if (roofEdgeKind(roof.edges?.[i]) !== 'gable') return;
        const b = pts[(i + 1) % n];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (!(len > 1e-6)) return;
        const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
        const t = (worldPt.x - a.x) * ux + (worldPt.z - a.z) * uz;
        if (t < clearOfNode || t > len - clearOfNode) return;
        // Into the roof is +.
        const s = ((worldPt.x - a.x) * -uz + (worldPt.z - a.z) * ux) * sign;
        const flush = !((overs[i] || 0) > 1e-6);
        // FLUSH, the wall's band owns the inside of the line; the END is the
        // line itself and the outside of it.
        const hit = flush ? (s >= -reach && s <= 2 / view.scale) : Math.abs(s) <= reach;
        if (hit && (!best || Math.abs(s) < best.d)) {
          best = { roof, index: i, d: Math.abs(s), sign, out: { x: uz * sign, z: -ux * sign } };
        }
      });
    });
    return best;
  };
  const roofEndGrab = worldPt => {
    const best = roofEndAt(worldPt);
    if (!best) return null;
    const { roof, index } = best;
    roofEdgeIdx = index;
    roofEdgeClick = null;
    roofWallPicked = false;
    setSelection([{ type: 'roof', item: roof }]);
    sayOnStrip('GABLE END picked -- drag it out or in to change this overhang; the gable wall stays where it is.');
    return { roof, index, before: { ...roof }, from: roofOverhangs(roof)[index] || 0, out: best.out, sign: best.sign,
      seek: { before: { points: roof.points.map(pt => ({ x: pt.x, z: pt.z })) }, index, magnet: null } };
  };
  // Put the END at an overhang, from where the drag began. null = refused.
  const roofEndPut = (md, want) => {
    const roof = md.roof;
    Object.keys(roof).forEach(key => { if (!(key in md.before)) delete roof[key]; });
    Object.assign(roof, md.before);
    if (want == null) return null;
    return setRoofOverhangs(roof, roofOverhangs(roof).map((v, i) => (i === md.index ? want : v)));
  };
  const roofEndDragTo = (md, raw) => {
    const max = window.DraftDrawingFormat.ROOF_OVERHANG_MAX_FT;
    let by = (raw.x - md.grab.x) * md.out.x + (raw.z - md.grab.z) * md.out.z;
    // IT SNAPS (jb, 30 Nov 2026: "and then i can snap to the edge"): the
    // END's line catches a wall face, a roof edge or a node in reach, as a
    // shape's edge does (loopEdgeSeek, which slides along the left normal --
    // out of the roof is the left on a ring of negative area).
    const caught = snapLive() ? loopEdgeSeek(md.seek, -md.sign * by, raw) : null;
    md.magnet = md.seek.magnet;
    md.lit = caught ? caught.lit : null;
    md.cursor = raw;
    if (caught) by = -md.sign * caught.dist;
    // ELSE BY THE INCH: an overhang is set in inches (1'-6", 2'-0").
    let want = caught ? md.from + by : Math.round((md.from + by) * 12) / 12;
    want = Math.round(Math.min(max, Math.max(0, want)) * 1e6) / 1e6;
    const refusal = roofEndPut(md, want);
    if (refusal) {
      roofEndPut(md, md.over ?? null);
      sayOnStrip(refusal);
      return;
    }
    md.over = want;
    sayOnStrip(`GABLE END OVERHANG ${window.DraftFormatters.formatArchitecturalInches(want * 12)} -- the gable wall stays.`
      + (caught ? ' Caught.' : ' Type a length for an exact distance after you let go.'));
  };
  const roofEndDragEnd = md => {
    if (!md.active || md.over == null || Math.abs(md.over - md.from) < 1e-6) {
      roofEndPut(md, null);
      return;
    }
    const step = { kind: 'props', edits: [{ item: md.roof, before: md.before }] };
    undoStack.push(step);
    markDirty();
    roofEdgeIdx = md.index;
    roofWallPicked = false;
    // A TYPED LENGTH MAKES IT EXACT (jb: "or enter a distance to add or
    // subtract from it"): the distance from where the END was, the way the
    // drag went (moveByTyped, model/14).
    moveTyped = { drag: true, before: md.before, step, roofEnd: md, dir: md.over >= md.from ? 1 : -1,
      dx: Math.abs(md.over - md.from), dz: 0 };
    stripRefresh();
    sayOnStrip(`GABLE END OVERHANG ${window.DraftFormatters.formatArchitecturalInches(md.over * 12)} -- the gable wall stays. Type a length for an exact distance; UNDO puts it back.`);
    finishTypedMidDrag();
    showSelectionProps();
    renderObjProp();
  };
  // THE TYPED LENGTH: `feet` from where the END began, out or in as the drag
  // went; a minus sign turns it round. The drag's own undo entry stands.
  const roofEndByTyped = (m, feet) => {
    const md = m.roofEnd;
    const want = Math.round((md.from + m.dir * feet) * 1e6) / 1e6;
    const refusal = want < -1e-9 ? 'An overhang runs from 0 up.' : roofEndPut(md, Math.max(0, want));
    if (refusal) {
      roofEndPut(md, md.over);
      sayOnStrip(refusal);
      return;
    }
    md.over = Math.max(0, want);
    m.dx = Math.abs(md.over - md.from);
    lengthBox.blur();
    markDirty();
    sayOnStrip(`GABLE END OVERHANG ${window.DraftFormatters.formatArchitecturalInches(md.over * 12)} (${m.dir * feet >= 0 ? 'out' : 'in'} ${feetLabel(Math.abs(feet))}) -- UNDO puts it back.`);
    showSelectionProps();
    renderObjProp();
    paint();
  };
  const gableWallPut = (md, setback) => {
    const roof = md.roof;
    Object.keys(roof).forEach(key => { if (!(key in md.before)) delete roof[key]; });
    Object.assign(roof, md.before);
    md.indexNow = md.index;
    if (setback == null) return null;
    // AN EAVE WALL/BEAM slides under its eave; the roof edge stays.
    if (md.eave) {
      if (setback < -1e-6) return `An ${EAVE_WALL_LABEL} stands at the roof edge or in under it.`;
      if (setback > 20) return `An ${EAVE_WALL_LABEL} sets back up to 20' from the roof edge.`;
      roof.edgeGableWall = Array.isArray(roof.edgeGableWall) ? roof.edgeGableWall.map(e => (e ? { ...e } : null)) : roof.edgeGableWall;
      setRoofGableWall(roof, md.index, { back: setback > 1e-9 ? setback : null });
      return null;
    }
    // A BUST PIECE takes its own part of the roof edge with it, in or out.
    if (md.piece) {
      const got = slideGablePiece(roof, md.index, setback - md.from);
      if (typeof got === 'string') {
        Object.keys(roof).forEach(key => { if (!(key in md.before)) delete roof[key]; });
        Object.assign(roof, md.before);
        return got;
      }
      md.indexNow = got.index;
      return null;
    }
    return setGableWallAt(roof, md.index, setback);
  };
  const gableWallSays = (ft, md = null) => {
    const F = window.DraftFormatters;
    if (md?.eave) return ft > 1e-6 ? `${EAVE_WALL_LABEL} set back ${F.formatArchitecturalInches(ft * 12)} from the roof edge -- the eave overhangs it.`
      : `${EAVE_WALL_LABEL} out at the roof edge.`;
    if (md?.piece) {
      const by = ft - md.from;
      return by < -1e-6 ? `GABLE WALL PIECE ${F.formatArchitecturalInches(-by * 12)} OUT -- its part of the roof edge comes with it.`
        : by > 1e-6 ? `GABLE WALL PIECE ${F.formatArchitecturalInches(by * 12)} IN -- its part of the roof edge goes with it.`
          : 'GABLE WALL PIECE back in line.';
    }
    return ft < -1e-6 ? `GABLE WALL ${F.formatArchitecturalInches(-ft * 12)} OUT past where the roof edge was -- the edge comes with it.`
      : ft > 1e-6 ? `GABLE WALL set back ${F.formatArchitecturalInches(ft * 12)} from the roof edge -- the rake overhangs it.`
        : 'GABLE WALL out at the roof edge.';
  };
  const gableWallDragTo = (md, raw) => {
    const { a, b } = md.line;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const n = { x: -(b.z - a.z) / len, z: (b.x - a.x) / len };
    let dist = (raw.x - md.grab.x) * n.x + (raw.z - md.grab.z) * n.z;
    // THE CATCH BEATS THE FOOT, as on every drag: the faces of the walls
    // below (the outside face is the one jb lines up on), the roof's own
    // edge, a node; nothing in reach, the SET BACK goes by the foot with the
    // 1 FT light lit, else by the quarter inch.
    const caught = snapLive() ? roofEdgeSeek(md.seek, dist, raw) : null;
    md.magnet = md.seek.magnet;
    let setback;
    if (caught) setback = md.from + caught.dist * md.sign;
    else {
      setback = md.from + dist * md.sign;
      setback = footOn ? quantiseFeet(setback) : Math.round(setback * 48) / 48;
    }
    setback = Math.round(setback * 1e6) / 1e6;
    md.lit = caught ? caught.lit : null;
    md.cursor = raw;
    const refusal = gableWallPut(md, setback);
    if (refusal) {
      gableWallPut(md, md.setback ?? null);
      sayOnStrip(refusal);
      return;
    }
    md.setback = setback;
    if (md.piece) roofEdgeIdx = md.indexNow ?? md.index;
    sayOnStrip(gableWallSays(setback, md) + (caught?.lit?.seg ? ' Caught a wall face below.' : ''));
  };
  const gableWallDragEnd = md => {
    if (!md.active || md.setback == null || Math.abs(md.setback - md.from) < 1e-6) {
      gableWallPut(md, null);
      return;
    }
    if (md.piece) {
      const n = md.roof.points.length;
      const at = md.roof.points[md.indexNow ?? md.index];
      dropEmptyGableReturns(md.roof);
      // Its index again, by its first corner, after any return went.
      const k = md.roof.points.indexOf(at);
      md.indexNow = k >= 0 ? k : Math.min(md.indexNow ?? md.index, md.roof.points.length - 1);
      void n;
    }
    const step = { kind: 'props', edits: [{ item: md.roof, before: md.before }] };
    undoStack.push(step);
    markDirty();
    roofEdgeIdx = md.indexNow ?? md.index;
    roofWallPicked = md.piece ? true : md.setback > 1e-6;
    // A TYPED LENGTH MAKES IT EXACT (jb, 4 Dec 2026: "engage the length
    // box by pressing 'R'"), as a dragged GABLE END's does: the distance from
    // where the wall was, the way the drag went (moveByTyped, model/14).
    moveTyped = { drag: true, before: md.before, step, gableWall: md, dir: md.setback >= md.from ? 1 : -1,
      dx: Math.abs(md.setback - md.from), dz: 0 };
    stripRefresh();
    sayOnStrip(`${gableWallSays(md.setback, md)} Type a length for an exact distance; UNDO puts it back.`);
    finishTypedMidDrag();
    showSelectionProps();
    renderObjProp();
  };
  // THE TYPED LENGTH for a dragged gable wall: `feet` from where it began,
  // in or out as the drag went; a minus sign turns it round. The drag's own
  // undo entry stands.
  const gableWallByTyped = (m, feet) => {
    const md = m.gableWall;
    const want = Math.round((md.from + m.dir * feet) * 1e6) / 1e6;
    const refusal = gableWallPut(md, want);
    if (refusal) {
      gableWallPut(md, md.setback);
      sayOnStrip(refusal);
      return;
    }
    if (md.piece) dropEmptyGableReturns(md.roof);
    md.setback = want;
    m.dx = Math.abs(want - md.from);
    roofEdgeIdx = md.indexNow ?? md.index;
    lengthBox.blur();
    markDirty();
    sayOnStrip(`${gableWallSays(want, md)} (${m.dir * feet >= 0 ? 'in' : 'out'} ${feetLabel(Math.abs(feet))}) -- UNDO puts it back.`);
    showSelectionProps();
    renderObjProp();
    paint();
  };
  // The plan walls a roof wall line stands on: parallel, within 7" of the
  // line, and overlapping it, on the highest storey that has any.
  const wallsUnderRoofLine = line => {
    if (!line) return [];
    const lx = line.b.x - line.a.x, lz = line.b.z - line.a.z;
    const len = Math.hypot(lx, lz);
    if (!(len > 1e-6)) return [];
    const ux = lx / len, uz = lz / len;
    const levels = drawing?.levels || [];
    const found = (drawing?.walls || []).filter(wall => {
      if (!wall?.start || !wall?.end || (wall.view || 'plan') !== 'plan') return false;
      const wx = wall.end.x - wall.start.x, wz = wall.end.z - wall.start.z;
      const wl = Math.hypot(wx, wz);
      if (!(wl > 1e-6) || Math.abs((wx * uz - wz * ux) / wl) > 0.02) return false;
      const off = pt => Math.abs((pt.x - line.a.x) * uz - (pt.z - line.a.z) * ux);
      if (off(wall.start) > 0.6 || off(wall.end) > 0.6) return false;
      const t = pt => (pt.x - line.a.x) * ux + (pt.z - line.a.z) * uz;
      const lo = Math.min(t(wall.start), t(wall.end)), hi = Math.max(t(wall.start), t(wall.end));
      return Math.min(hi, len) - Math.max(lo, 0) > 0.25;
    });
    if (!found.length) return [];
    const rank = wall => {
      const i = levels.findIndex(l => Number(l.id) === Number(wall.levelId));
      return i < 0 ? Infinity : i;
    };
    const top = Math.min(...found.map(rank));
    return found.filter(wall => rank(wall) === top);
  };
  // ON THE WALL BELOW: the nearest wall under the roof that runs along this
  // gable, inward from its edge -- the set back that stands the gable on it
  // (jb's TIMBER: the porch roof's gable out at the deck's edge, the 2nd
  // floor wall two feet back).
  const gableSetBackOntoWall = (roof, index) => {
    const pts = roof?.points || [];
    const n = pts.length;
    const a = pts[index], b = pts[(index + 1) % n];
    if (!a || !b) return null;
    const lx = b.x - a.x, lz = b.z - a.z;
    const len = Math.hypot(lx, lz);
    if (!(len > 1e-6)) return null;
    const ux = lx / len, uz = lz / len;
    const sign = ringArea(pts) > 0 ? 1 : -1;
    // Into the roof: the left of a ring of positive area in x/z.
    const inx = -uz * sign, inz = ux * sign;
    const inside = p => {
      let hit = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const pi = pts[i], pj = pts[j];
        if ((pi.z > p.z) !== (pj.z > p.z)
          && p.x < (pj.x - pi.x) * (p.z - pi.z) / (pj.z - pi.z) + pi.x) hit = !hit;
      }
      return hit;
    };
    const max = window.DraftDrawingFormat.ROOF_OVERHANG_MAX_FT;
    let best = null;
    (drawing?.walls || []).forEach(wall => {
      if (!wall?.start || !wall?.end || (wall.view || 'plan') !== 'plan') return;
      const wx = wall.end.x - wall.start.x, wz = wall.end.z - wall.start.z;
      const wl = Math.hypot(wx, wz);
      if (!(wl > 1e-6) || Math.abs((wx * uz - wz * ux) / wl) > 0.02) return;
      // ON ITS OUTSIDE FACE (jb, 30 Nov 2026: "line up on the outside face"
      // so the siding runs straight up): the nearer of the wall's two faces
      // to the roof edge, not the line it was drawn on.
      const G = window.DraftGeometry2D;
      const faces = G?.wallFaceLines ? G.wallFaceLines([wall], openingThicknessFt()) : [];
      const ds = (faces.length ? faces.map(f => f.a) : [wall.start])
        .map(pt => (pt.x - a.x) * inx + (pt.z - a.z) * inz);
      const d = Math.min(...ds);
      // A FACE JUST OUTSIDE THE EDGE COUNTS TOO (the edge then comes out to
      // it, setGableWallAt), as long as the wall itself is under the roof.
      if (d < -GABLE_OUT_MAX_FT || d > max) return;
      const t = pt => (pt.x - a.x) * ux + (pt.z - a.z) * uz;
      const lo = Math.min(t(wall.start), t(wall.end)), hi = Math.max(t(wall.start), t(wall.end));
      if (Math.min(hi, len) - Math.max(lo, 0) < Math.min(len * 0.5, 2)) return;
      // UNDER THE ROOF: the wall's inner face is in from the edge, and a
      // spot halfway to it, beside the wall's middle, is inside the roof.
      const deep = Math.max(...ds);
      if (!(deep > 0.05)) return;
      const tm = (Math.max(lo, 0) + Math.min(hi, len)) / 2;
      const probe = { x: a.x + ux * tm + inx * deep / 2, z: a.z + uz * tm + inz * deep / 2 };
      if (!inside(probe)) return;
      if (best == null || Math.abs(d) < Math.abs(best)) best = d;
    });
    return best == null ? null : Math.round(best * 96) / 96;
  };
  // What a roof wall wears, read off the walls under it: GABLE finish for a
  // gable wall, HEEL BAND finish for a side wall ('' = same as the wall).
  const roofWallFinishRow = (roof, index, key) => {
    const WT = window.DraftWallTypes;
    const row = document.createElement('div');
    row.dataset.propRow = 'roof wall finish';
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = 'FINISH';
    row.append(name);
    const under = wallsUnderRoofLine(roofWallLine(roof, index));
    if (!under.length || !WT || !Array.isArray(WT.EXTERIOR_FINISHES)) {
      const note = document.createElement('div');
      note.className = 'props-title';
      note.dataset.roofWallNoWall = '';
      note.textContent = key === 'gableFinish'
        ? 'NO WALL UNDER THIS GABLE -- SET IT BACK ONTO ONE TO GIVE IT A FINISH'
        : 'NO WALL UNDER THIS EDGE';
      row.append(note);
      return row;
    }
    const select = document.createElement('select');
    select.className = 'prop-field';
    select.dataset.roofWallFinish = key;
    const same = document.createElement('option');
    same.value = '';
    same.textContent = 'Same as the wall';
    select.append(same, ...WT.EXTERIOR_FINISHES.map(f => {
      const o = document.createElement('option');
      o.value = f.id;
      o.textContent = f.label;
      return o;
    }));
    const now = under.map(w => w[key] || '');
    select.value = now.every(v => v === now[0]) ? now[0] : '';
    select.addEventListener('change', () => {
      const edits = under.map(item => ({ item, before: { ...item } }));
      under.forEach(w => { if (select.value) w[key] = select.value; else delete w[key]; });
      undoStack.push({ kind: 'props', edits });
      markDirty();
      paint();
    });
    row.append(select);
    return row;
  };
  // ONE UNDO PER EDIT, however many roofs it touched, and nothing at all if
  // any one of them refuses -- a half-applied edit across an assembly would
  // leave the drafter guessing which roofs took it.
  const editRoofs = (list, change) => {
    const edits = list.map(item => ({ item, before: { ...item } }));
    const refusal = list.map(change).find(Boolean);
    if (refusal) {
      edits.forEach(({ item, before }) => {
        Object.keys(item).forEach(key => { if (!(key in before)) delete item[key]; });
        Object.assign(item, before);
      });
      return refusal;
    }
    undoStack.push({ kind: 'props', edits });
    markDirty();
    paint();
    return null;
  };
  // ── GABLE END: THE END SQUARED ACROSS AND MADE A GABLE ────────────────
  //
  // Movie, 18 Oct: "change bother hips to GABLE on the left end of the plan".
  // His left end is not one edge: the end wall, the 45° chamfer at its corner
  // and the hips over both. The roof PDF runs the gable square across that
  // whole end, so this does too: from the picked edge it walks each way to
  // the first edge running ACROSS it -- the two long eaves -- and puts one
  // straight GABLE between them where the end reaches furthest out. Whatever
  // stood between (the chamfer, a short return) is swallowed by the roof.
  //
  // DONE ON THE WALL LINE, then hung again by the overhangs, so the gable's
  // own overhang is the picked edge's and every eave keeps its own.
  const squareEnd = (ring, index) => {
    const n = ring.length;
    const dir = k => {
      const a = ring[k % n], b = ring[(k + 1) % n];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      return len < 1e-9 ? null : { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
    };
    const d = dir(index);
    if (!d) return null;
    const across = k => { const e = dir(k); return e && Math.abs(e.x * d.x + e.z * d.z) < Math.sin(5 * Math.PI / 180); };
    const along = k => { const e = dir(k); return e && Math.abs(e.x * d.z - e.z * d.x) < Math.sin(5 * Math.PI / 180); };
    const len = k => { const a = ring[k % n], b = ring[(k + 1) % n]; return Math.hypot(b.x - a.x, b.z - a.z); };
    // A STEP IN THE END IS NOT A FLANK (jb, 13 Nov 2026: an end wall stepped
    // back a foot for its last ten feet; GABLE END stopped at the foot and
    // gabled only the long piece). An across edge of up to the gable-jog
    // limit followed by an edge running the end's own way is a jog in the
    // end: walk on past it to the eave that really runs the house's length.
    const jogFt = window.DraftGeometry2D?.ROOF_GABLE_JOG_FT ?? 6;
    const stepAt = (k, dirn) => len(k) <= jogFt + 1e-6 && along((k + dirn + n) % n);
    let l = null, r = null;
    for (let step = 1; step < n; step += 1) {
      const kl = (index - step + n) % n, kr = (index + step) % n;
      if (l == null && across(kl) && !stepAt(kl, -1)) l = kl;
      if (r == null && across(kr) && !stepAt(kr, 1)) r = kr;
    }
    if (l == null || r == null || l === r) return null;
    // Rotated so the eave BEFORE the end is edge 0 and the one after is `rr`.
    const rot = ring.map((_, k) => ring[(k + l) % n]);
    const rr = (r - l + n) % n;
    if (rr < 2) return null;
    // OUTWARD, across the picked edge: the normal that points away from the
    // middle of the ring.
    const mid = ring.reduce((m, pt) => ({ x: m.x + pt.x / n, z: m.z + pt.z / n }), { x: 0, z: 0 });
    const a0 = ring[index];
    let out = { x: d.z, z: -d.x };
    if ((a0.x - mid.x) * out.x + (a0.z - mid.z) * out.z < 0) out = { x: -out.x, z: -out.z };
    const reach = Math.max(...rot.slice(1, rr + 1).map(pt => pt.x * out.x + pt.z * out.z));
    const onEnd = (a, b) => {
      // Where the line a->b meets the end line {p : p.out = reach}.
      const da = a.x * out.x + a.z * out.z, db = b.x * out.x + b.z * out.z;
      if (Math.abs(db - da) < 1e-12) return null;
      const t = (reach - da) / (db - da);
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    };
    const A = onEnd(rot[0], rot[1]);
    const B = onEnd(rot[rr], rot[(rr + 1) % n]);
    if (!A || !B) return null;
    return { rot: l, rr, ring: [rot[0], A, B, ...rot.slice(rr + 1)] };
  };
  const gableEnd = (roof, index) => {
    const G = window.DraftGeometry2D;
    const n = roof.points.length;
    const footprint = roofFootprint(roof);
    if (!footprint) return 'This roof has an edge of no length, so the wall line under it cannot be found.';
    const done = squareEnd(footprint, index);
    if (!done) return 'GABLE END needs an eave running across each side of the end.';
    const keep = arr => { const rot = arr.map((_, k) => arr[(k + done.rot) % n]); return [rot[0], null, ...rot.slice(done.rr)]; };
    const overs = roofOverhangs(roof);
    const kinds = roof.points.map((_, k) => (roof.edges?.[k] === 'gable' ? 'gable' : 'eave'));
    const nextOvers = keep(overs); nextOvers[1] = overs[index];
    const nextKinds = keep(kinds); nextKinds[1] = 'gable';
    const jogKinds = G.gableJogKinds ? G.gableJogKinds(done.ring, nextKinds, { runPast: true }) : nextKinds;
    const eave = G.offsetOutlineVariable(done.ring, nextOvers);
    if (eave.some(pt => !Number.isFinite(pt.x) || !Number.isFinite(pt.z))
      || Math.sign(ringArea(eave)) !== Math.sign(ringArea(done.ring))) {
      return 'That end folds the roof over itself.';
    }
    const y = roof.points[0]?.y ?? 0;
    roof.footprint = done.ring.map(pt => ({ x: pt.x, y: 0, z: pt.z }));
    roof.points = eave.map(pt => ({ x: pt.x, y, z: pt.z }));
    roof.edges = jogKinds;
    roof.edgeOverhang = nextOvers;
    roof.follows = 'none';
    roofEdgeIdx = 1;
    return null;
  };
  let crossGableWidthFt = 40;
  let crossGablePitch = 4;
  // ── DORMER, THE BUILD TOOL (Movie, 18 Oct) ──────────────────────────────
  //
  // "can we make a DORMER command in the BUILD tab?" -- "we will start with
  // the full dormer with only front wall like on the NORTH POINT roof plan".
  // That dormer IS the cross gable above: a full gable down to the valleys,
  // its front wall on the outside wall line, roof cavity behind it. So the
  // tool is a way in to the same record -- DORMER armed, a click on an eave
  // puts one there at the panel's width and pitch, as many as he likes.
  //
  // THE TYPE ROW HAS ONE CHIP FOR NOW: "i will need to refine it because
  // there are different dormer looks and ways to build". Each new look is a
  // chip here and a shape in geometry-2d.
  const DORMER_TYPES = [['full-gable', 'FULL GABLE — FRONT WALL ONLY']];
  let dormerType = 'full-gable';
  let dormerPanelUp = false;
  const dormerSaid = () => `DORMER ${window.DraftFormatters.formatArchitecturalInches(crossGableWidthFt * 12)} wide at ${crossGablePitch}/12. UNDO takes it off.`;
  const showDormerProps = () => {
    const P = window.ModelProps;
    if (!P) return;
    const box = document.createElement('div');
    const types = document.createElement('div');
    types.className = 'chip-row';
    types.dataset.dormerTypes = '';
    DORMER_TYPES.forEach(([id, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sel-chip';
      btn.dataset.dormerType = id;
      btn.textContent = label;
      btn.setAttribute('aria-pressed', String(dormerType === id));
      btn.addEventListener('click', () => { dormerType = id; showDormerProps(); });
      types.append(btn);
    });
    box.append(types);
    box.append(propField('DORMER WIDTH', crossGableWidthFt, ft => {
      if (!(ft > 0)) return 'A dormer needs a width.';
      crossGableWidthFt = ft;
      return null;
    }, showDormerProps));
    box.append(numberField('DORMER PITCH', crossGablePitch, 1, 24, 0.5, v => {
      if (v !== null) crossGablePitch = v;
      return crossGablePitch;
    }));
    const note = document.createElement('div');
    note.className = 'props-title';
    note.dataset.dormerNote = '';
    note.textContent = 'CLICK AN EAVE OF THE ROOF WHERE THE DORMER GOES. ITS FRONT WALL STANDS ON THE WALL LINE BELOW.';
    box.append(note);
    P.set('DORMER', box);
    dormerPanelUp = true;
  };
  // THE EAVE NEAREST THE PRESS, on any roof this sheet paints (ROOF, or the
  // ROOF level's from SITE). A gable edge has no eave to stand a dormer on.
  const dormerPress = at => {
    let hit = null;
    pickRoofs().forEach(roof => {
      if (hit) return;
      const index = roofEdgeNear(roof, at);
      if (index != null) hit = { roof, index };
    });
    if (!hit) { sayOnStrip('DORMER — click ON an eave of the roof.'); return; }
    if (hit.roof.edges?.[hit.index] === 'gable') { sayOnStrip('DORMER — that edge is a GABLE; a dormer stands on an EAVE.'); return; }
    const refusal = editRoofs([hit.roof], roof => addCrossGable(roof, hit.index, at));
    sayOnStrip(refusal ? `DORMER — ${refusal}` : dormerSaid());
  };
  const addCrossGable = (roof, index, click) => {
    const G = window.DraftGeometry2D;
    const wall = G.roofWallLine(roof);
    if (!wall) return 'This roof has an edge of no length, so the wall line under it cannot be found.';
    const a = wall.ring[index], b = wall.ring[(index + 1) % wall.ring.length];
    const ex = b.x - a.x, ez = b.z - a.z, len2 = ex * ex + ez * ez;
    if (len2 < 1e-9) return 'That edge has no length.';
    const t = click ? Math.max(0, Math.min(1, ((click.x - a.x) * ex + (click.z - a.z) * ez) / len2)) : 0.5;
    const len = Math.sqrt(len2);
    if (crossGableWidthFt > len + 1e-6) return 'That dormer is wider than the wall under this edge.';
    // Kept on its wall: a width that would run off the end slides it back.
    const halfT = crossGableWidthFt / 2 / len;
    const tc = Math.max(halfT, Math.min(1 - halfT, t));
    roof.crossGables = [...(roof.crossGables || []), {
      at: { x: a.x + ex * tc, z: a.z + ez * tc }, widthFt: crossGableWidthFt, pitch: crossGablePitch }];
    roof.follows = 'none';
    return null;
  };
  // SLOPED (Movie, 18 Oct): the planes either side kept, cut off along this
  // edge (geometry-2d slopedVirtual) -- what a corner node DELETEd leaves.
  // JOINT (jb, 13 Nov 2026): the edge a busted roof's piece shares with the
  // piece next door, or one laid against a wall by hand -- no fascia, no
  // rake, no gable wall under it; the plane held as a gable holds it.
  const ROOF_EDGE_KINDS = [['eave', 'EAVE'], ['gable', 'GABLE'], ['sloped', 'SLOPED'], ['joint', 'JOINT']];
  const roofEdgeKind = k => (k === 'gable' || k === 'sloped' || k === 'joint' ? k : 'eave');
  // A ROOF IN AN ASSEMBLY WITH OTHER ROOFS (Movie, 18 Oct): "ASSEMBLY roof
  // peices that are similar so i can adjust the EAVE and PITCH for the
  // grouped roofs seperately but be able to edit the properties of all as one
  // within the ASSEMBLY".
  //
  // ── MAIN ROOF AND THE SPECIAL CASE (jb, 15 Nov 2026) ──────────────────
  //
  // "would it be possible for a connected together roof (not busted) be be
  // able to control the 'fascia on each roof area seperatly (and the other
  // stuff too) and then also have a 'MAIN ROOF section which would be what
  // it would be if that roof doesn't have a 'special' selection chosen". The
  // APPLY TO chips (the whole assembly, or THIS ROOF) became two sections:
  // MAIN ROOF reaches every piece that has not been given its own value,
  // and THIS PIECE (SPECIAL CASE) holds a piece's own. A piece lists the
  // settings it keeps for itself in `own`; the assembly keeps the MAIN
  // values in `roofMain`, so a MAIN change made while every piece is
  // special still lands on the next one put back to MAIN. Every piece still
  // carries its values in its own record, so nothing that paints a roof
  // has to know about either.
  const ROOF_OWN_KEYS = ['pitch', 'fascia', 'overhang', 'heel'];
  const roofOwns = (roof, key) => Array.isArray(roof?.own) && roof.own.includes(key);
  const setRoofOwn = (roof, key, on) => {
    const list = (Array.isArray(roof.own) ? roof.own : []).filter(k => k !== key && [...ROOF_OWN_KEYS, 'fasciaFinish'].includes(k));
    if (on) list.push(key);
    if (list.length) roof.own = list; else delete roof.own;
  };
  // ALL EDGES BUT THE JOINTS: a JOINT is the line a piece shares with the
  // piece next door, and an overhang there would pull the two apart.
  const roofOutsideEdge = (roof, i) => roofEdgeKind(roof.edges?.[i]) !== 'joint';
  const roofOverhangOf = roof => {
    const list = roofOverhangs(roof).filter((_, i) => roofOutsideEdge(roof, i));
    return list.length && list.every(v => Math.abs(v - list[0]) < 1e-9) ? list[0] : null;
  };
  // ── RAISE HEEL FOR THE WHOLE ROOF (jb, 28 Nov 2026) ─────────────────
  //
  // "in ROOF can i have a spot to adjust the ROOF HEEL for OBJ PROP" -- "i
  // need a higher heel for this roof - more air flow coming in from under
  // the 6" eaves". jb chose the AMOUNT ADDED: 0 is the roof as it stands
  // ("leave the bottom of soffit / top of ceiling the default HEEL / 0"),
  // plus lifts the whole roof, minus drops it ("no you can go below 0"),
  // never under the standard 5 1/2" heel at the wall line -- so the bottom is
  // the rise over the overhang, and 0 with none (drawing-format
  // roofHeelDropLimitIn). `roof.heelIn`; cut-view roofEaveElev carries it to
  // every painter. The per-edge RAISE HEEL (`edgeHeelIn`) still adds on top.
  const FMTD = () => window.DraftDrawingFormat;
  const roofRaiseOf = roof => (Number.isFinite(Number(roof?.heelIn)) ? Number(roof.heelIn) : 0);
  const ROOF_HEEL_MAX_IN = 48;
  const roofHeelRange = roofs => ({
    lo: -Math.min(...roofs.map(r => FMTD().roofHeelDropLimitIn(r))),
    hi: ROOF_HEEL_MAX_IN,
  });
  const inchText = v => (v < 0 ? '-' : '') + window.DraftFormatters.formatInchesOnly(Math.abs(v));
  const roofHeelHint = roofs => {
    const { lo, hi } = roofHeelRange(roofs);
    const hint = document.createElement('div');
    hint.className = 'sel-help';
    hint.dataset.roofHeelRange = '';
    hint.textContent = `${inchText(lo)} TO ${inchText(hi)} (0 = AS DRAWN; THE HEEL STAYS 5 1/2" OR MORE AT THE WALL)`;
    return hint;
  };
  const setRoofRaise = (roof, inches) => {
    const v = FMTD().clampRoofHeelIn(roof, inches);
    if (Math.abs(v - inches) > 1e-9) {
      return `This roof's heel goes from ${inchText(-FMTD().roofHeelDropLimitIn(roof))} to ${inchText(ROOF_HEEL_MAX_IN)}: lower and the top chord would meet the ceiling.`;
    }
    if (Math.abs(v) > 1e-9) roof.heelIn = v; else delete roof.heelIn;
    return null;
  };
  const ROOF_SETTING = {
    heel: {
      read: roofRaiseOf,
      write: setRoofRaise,
    },
    pitch: {
      read: roof => Number(roof.pitch) || 0,
      write: (roof, v) => { roof.pitch = v; roof.follows = 'none'; return null; },
    },
    fascia: {
      read: roof => window.DraftDrawingFormat.roofFasciaIn(roof.fascia),
      write: (roof, v) => { roof.fascia = v; roof.follows = 'none'; return null; },
    },
    overhang: {
      read: roofOverhangOf,
      write: (roof, v) => setRoofOverhangs(roof,
        roofOverhangs(roof).map((now, i) => (roofOutsideEdge(roof, i) ? v : now))),
    },
  };
  // What MAIN says: the assembly's own word, else any piece that follows it,
  // else the first piece.
  const roofMainValue = (group, kin, key) => {
    const kept = group?.roofMain?.[key];
    if (kept != null && Number.isFinite(Number(kept))) return Number(kept);
    const follower = kin.find(roof => !roofOwns(roof, key)) || kin[0];
    return follower ? ROOF_SETTING[key].read(follower) : null;
  };
  // A MAIN change: every piece that follows MAIN takes it, and the assembly
  // keeps it. One UNDO, and nothing if any piece refuses.
  const setRoofMain = (group, kin, key, v) => editRoofs([group, ...kin.filter(roof => !roofOwns(roof, key))], item => {
    if (item === group) { group.roofMain = { ...(group.roofMain || {}), [key]: v }; return null; }
    return ROOF_SETTING[key].write(item, v);
  });
  // A piece's own value, or (v null) back to MAIN.
  const setRoofSpecial = (group, kin, roof, key, v) => editRoofs([roof], item => {
    if (v == null) {
      setRoofOwn(item, key, false);
      const main = roofMainValue(group, kin, key);
      return main == null ? null : ROOF_SETTING[key].write(item, main);
    }
    setRoofOwn(item, key, true);
    return ROOF_SETTING[key].write(item, v);
  });
  // THE STOREYS A ROOF CAN SIT ON: the floors with walls on them, lowest
  // first -- not the foundation, the roof or the site.
  const roofStoreys = () => {
    const built = new Set((drawing?.walls || []).map(w => Number(w.levelId)));
    return (drawing?.levels || [])
      .filter(l => ![1, 6, ROOF_LEVEL_ID, SITE_LEVEL_ID].includes(Number(l.id)) && built.has(Number(l.id)))
      .map(l => ({ id: Number(l.id), name: l.name, elev: Number(l.elev) || 0 }))
      .sort((a, b) => a.elev - b.elev || a.id - b.id);
  };
  // Dropped onto storey `id`: it bears on that storey's walls and is drawn on
  // the storey above, as a lower roof drawn by hand is. Back on TOP FLOOR it
  // sits on the top storey, as the roof the build cut does.
  const setRoofSitsOn = (roof, id, storeys) => {
    if (id == null) {
      if (roof.drawnOn == null) return null;
      delete roof.drawnOn;
      roof.sourceLevelId = storeys[storeys.length - 1].id;
      return null;
    }
    const k = storeys.findIndex(l => l.id === id);
    const above = storeys[k + 1];
    if (k < 0 || !above) return 'That storey has nothing above it to drop the roof from.';
    roof.sourceLevelId = id;
    roof.drawnOn = above.id;
    roof.follows = 'none';
    return null;
  };
  // ── BUST ROOF (jb, 13 Nov 2026) ─────────────────────────────────────────
  //
  // "the autoroof is really cool for doing the quick house but unless it is
  // nearly perfect at the begining its hard to modify" -- "would it be
  // possible to BUST it in to peices". geometry-2d's roofPieces cuts a roof
  // into one roof per solved plane (hips, valleys and ridges become JOINT
  // edges); the pieces take the roof's place in the list, held together as
  // one assembly (NOT fixed, so a click picks one piece) so a MOVE from
  // inside still carries them as one and PITCH / OVERHANG still reach all
  // of them -- THIS ROOF on the panel picks one out. Busted
  // pieces are hand roofs (`follows: 'none'`): nothing rebuilds them. ONE
  // UNDO puts the whole roof back, grouping and all.
  const bustRoofs = list => {
    const G = window.DraftGeometry2D;
    const all = drawing?.roofs || [];
    const targets = list.filter(roof => all.includes(roof));
    if (!targets.length) { sayOnStrip('Pick a roof first, then BUST ROOF.'); return null; }
    const jobs = targets.map(roof => ({ roof, pieces: G.roofPieces(roof) })).filter(job => job.pieces.length >= 2);
    if (!jobs.length) {
      sayOnStrip(targets.length === 1 ? 'This roof is one plane already -- there is nothing to bust.'
        : 'Those roofs are one plane each already -- there is nothing to bust.');
      return null;
    }
    const groupsBefore = groups().slice();
    const made = [];
    const done = [];
    jobs.forEach(({ roof, pieces }) => {
      // An id no roof holds -- a hand-made file can carry 'roof-1' with the
      // counter never advanced past it.
      const freshId = () => {
        let id = newDrawingItemId('roof');
        while (all.some(r => String(r.id) === id)) id = newDrawingItemId('roof');
        return id;
      };
      const items = pieces.map(piece => ({ ...piece, id: freshId() }));
      const at = all.indexOf(roof);
      all.splice(at, 1, ...items);
      done.push({ roof, items });
      // The roof leaves whatever assembly held it; its pieces make their own.
      const n = nextGroupNumber();
      drawing.groups = groups()
        .map(group => ({ ...group,
          members: (group.members || []).filter(m => !(m.type === 'roof' && String(m.id) === String(roof.id))) }))
        .filter(group => group.members.length > 0);
      // NOT FIXED: a click picks one piece, which is the point of the bust;
      // a MOVE from inside any piece still carries the whole assembly (the
      // ROOF move's own rule), and PITCH / OVERHANG reach all of them.
      drawing.groups.push({ id: `group-${n}`, name: `ROOF PIECES ${n}`, fixed: false, stretchBehavior: 'item-geometry',
        members: items.map(item => ({ type: 'roof', id: item.id })), wallSettings: null });
      drawing.nextGroupId = n + 1;
      made.push(...items);
    });
    undoStack.push({ kind: 'assembly', undo: () => {
      done.slice().reverse().forEach(({ roof, items }) => {
        const list = drawing.roofs || [];
        const first = list.indexOf(items[0]);
        items.forEach(item => { const k = list.indexOf(item); if (k >= 0) list.splice(k, 1); });
        list.splice(first < 0 ? list.length : first, 0, roof);
      });
      drawing.groups = groupsBefore;
      syncAssembly();
    } });
    roofEdgeIdx = null;
    setSelection(made.map(item => ({ type: 'roof', item })));
    markDirty();
    paint();
    sayOnStrip(`ROOF busted into ${made.length} pieces, held as one assembly. `
      + 'Pick a piece: MAIN ROOF sets them all, THIS PIECE (SPECIAL CASE) its own; UNDO joins the roof back.');
    return made;
  };
  // ── A STEPPED GABLE END: TWO GABLES, OR ONE FLUSH ──────────────────────
  //
  // jb, 15 Nov 2026: "can you make it 2 seperate gables ?" -- the end of a
  // house that steps back a foot (or up to 6 ft) roofed the way he did it by
  // hand: the big gable across the whole house on the stepped-back line, and
  // a small lower gable over the part that sticks out (geometry-2d
  // gableJogPieces). A GABLE press that makes such a step splits the roof so;
  // the ROOF panel's ONE FLUSH GABLE puts the one gable across back (the big
  // piece keeps it as `flushOf`), and TWO GABLES splits a flush one. The
  // small piece knows its big one (`jogOf`); both ride one assembly.
  const jogPartners = roof => {
    const all = drawing?.roofs || [];
    const big = roof?.flushOf ? roof : all.find(r => roof?.jogOf != null && String(r.id) === String(roof.jogOf));
    if (!big || !big.flushOf) return null;
    const small = all.find(r => r.jogOf != null && String(r.jogOf) === String(big.id));
    return small ? { big, small } : null;
  };
  // Everything a stepped-end change touches, put back by one UNDO: the roof
  // records in place (selection keeps them), the list, the assemblies.
  const roofsSnapshot = involved => {
    const list = (drawing.roofs || []).slice();
    const copies = involved.map(r => [r, JSON.parse(JSON.stringify(r))]);
    const groupsBefore = groups().slice();
    return () => {
      copies.forEach(([r, c]) => { Object.keys(r).forEach(key => delete r[key]); Object.assign(r, c); });
      if (!drawing.roofs) drawing.roofs = [];
      drawing.roofs.splice(0, drawing.roofs.length, ...list);
      drawing.groups = groupsBefore;
      syncAssembly();
    };
  };
  const JOG_SAYS = {
    two: 'TWO GABLES: the big one across the house, a small one over the part that sticks out. '
      + 'ONE FLUSH GABLE on the ROOF panel (or UNDO) puts one gable across.',
    hipBump: 'GABLE across the house, the part that sticks out HIPPED back to the big gable wall. '
      + 'Press its front edge for TWO GABLES; UNDO puts it back.',
    gableBump: 'A small GABLE over the part that sticks out, running back into the hipped end with valleys. '
      + 'Press the stepped-back edge for TWO GABLES; UNDO puts it back.',
  };
  // The cut itself, no UNDO of its own: `kinds` are the roof's kinds with
  // the press in; `index` the edge pressed (null: any stepped end).
  const cutJogEnd = (roof, kinds, index = null, wantId = null) => {
    const G = window.DraftGeometry2D;
    const all = drawing?.roofs || [];
    const at = all.indexOf(roof);
    if (at < 0 || !G?.gableJogPieces) return null;
    const pieces = G.gableJogPieces({ ...roof, edges: kinds }, { index });
    if (!pieces) return null;
    const before = JSON.parse(JSON.stringify(roof));
    const { id: _id, flushOf: _f, jogOf: _j, ...flat } = before;
    void _id; void _f; void _j;
    // What the end was cut from, with the kinds that cut it: ONE FLUSH GABLE
    // puts it back, and a later press on a piece re-reads the pieces off it.
    const baseKinds = pieces.mode === 'two' ? G.gableJogKinds(roof.points, kinds) : kinds.slice();
    if (pieces.mode !== 'two') baseKinds[pieces.three[1]] = 'eave';
    const flush = { ...flat, edges: baseKinds };
    Object.keys(roof).forEach(key => { if (key !== 'id') delete roof[key]; });
    Object.assign(roof, pieces.big, { id: before.id, follows: 'none', flushOf: flush });
    // `wantId`: a re-cut hands the small piece its old id back (keepJogSmall).
    let smallId = wantId != null && !all.some(r => String(r.id) === String(wantId))
      ? String(wantId) : newDrawingItemId('roof');
    while (all.some(r => String(r.id) === smallId)) smallId = newDrawingItemId('roof');
    const small = { ...pieces.small, id: smallId, follows: 'none', jogOf: before.id };
    all.splice(at + 1, 0, small);
    const owner = groupOf({ type: 'roof', item: roof });
    if (owner) {
      drawing.groups = groups().map(group => (group === owner
        ? { ...group, members: [...(group.members || []), { type: 'roof', id: small.id }] } : group));
    } else {
      const n = nextGroupNumber();
      drawing.groups = [...groups(), { id: `group-${n}`, name: `ROOF PIECES ${n}`, fixed: false,
        stretchBehavior: 'item-geometry', members: [{ type: 'roof', id: roof.id }, { type: 'roof', id: small.id }],
        wallSettings: null }];
      drawing.nextGroupId = n + 1;
    }
    return { big: roof, small, mode: pieces.mode };
  };
  // And back to the one roof it was cut from, no UNDO of its own.
  const joinInPlace = (big, small) => {
    const all = drawing?.roofs || [];
    const at = all.indexOf(small);
    // What was set on the big piece since carries over: pitch, board, seat.
    const keep = {};
    ['pitch', 'fascia', 'fasciaFinish', 'fasciaColor', 'soffitFinish', 'sourceLevelId', 'drawnOn', 'levelId', 'layer'].forEach(key => {
      if (key in big) keep[key] = big[key];
    });
    const id = big.id;
    const flush = big.flushOf;
    Object.keys(big).forEach(key => { if (key !== 'id') delete big[key]; });
    Object.assign(big, flush, keep, { id, follows: 'none' });
    if (at >= 0) all.splice(at, 1);
    drawing.groups = groups()
      .map(group => ({ ...group, members: (group.members || [])
        .filter(m => !(m.type === 'roof' && String(m.id) === String(small.id))) }))
      .filter(group => group.members.length > 1
        || !group.members.every(m => m.type === 'roof'));
    return big;
  };
  const splitJogGable = (roof, kinds, index = null) => {
    const undo = roofsSnapshot([roof]);
    const made = cutJogEnd(roof, kinds, index);
    if (!made) return null;
    undoStack.push({ kind: 'assembly', undo });
    roofEdgeIdx = null;
    markDirty();
    paint();
    sayOnStrip(JOG_SAYS[made.mode]);
    return made;
  };
  const joinJogGable = roof => {
    const pair = jogPartners(roof);
    if (!pair) return null;
    const undo = roofsSnapshot([pair.big, pair.small]);
    const big = joinInPlace(pair.big, pair.small);
    undoStack.push({ kind: 'assembly', undo });
    roofEdgeIdx = null;
    setSelection([{ type: 'roof', item: big }]);
    markDirty();
    paint();
    sayOnStrip('ONE FLUSH GABLE across the stepped end. TWO GABLES on the ROOF panel (or UNDO) splits it again.');
    return big;
  };
  // Which pieces a cut pair is (two / hipBump / gableBump), off the roof it
  // was cut from.
  const jogModeOf = pair => {
    const G = window.DraftGeometry2D;
    const pieces = pair?.big?.flushOf && G?.gableJogPieces ? G.gableJogPieces(pair.big.flushOf) : null;
    return pieces ? pieces.mode : null;
  };
  // ── ONE PIECE OF A STEPPED END AT A TIME (jb, 15 Nov 2026) ─────────────
  //
  // "when i switch the hip to gable it changes BOTH hips to gables,
  // sometimes i'd like only one to be hip and the other to be gable". A
  // press (ROOF plan or the EDGE row) on the part that sticks out or the
  // stepped-back part of an end changes that part only, and the roof is cut
  // into the pieces that say so (geometry-2d gableJogPieces): both gables =
  // TWO GABLES, the stepped-back one only = the big gable across with the
  // part in front hipped back to its wall, the part in front only = a small
  // gable running back into the hipped end with valleys. On a cut pair, a
  // press on the edge that came from either part re-cuts it from the roof
  // it came from, both back to eaves joining it whole -- one UNDO each time.
  // Returns true when it took the press.
  //
  // ── THE SMALL PIECE STAYS HIS (jb, 26 Nov 2026) ───────────────────────
  //
  // "i'm trying to change the roof from hip to gable and then the front
  // gable gets deleted": the small gable over the part that sticks out was
  // a SPECIAL CASE piece (an 18" fascia of its own, its front pulled out
  // past the step), and the re-cut threw it away for a plain new one. A
  // re-cut piece now takes over the old one's id (cutJogEnd), what it keeps for itself
  // (`own`: pitch, fascia, overhang, fascia finish), its seat and layer, and
  // every corner he moved: a corner of the new piece standing where the
  // old cut put one goes where he took that one. MAIN ROOF's values on the
  // assembly ride along too.
  const keepJogSmall = (small, was, cutWas) => {
    if (!small || !was) return;
    ['sourceLevelId', 'drawnOn', 'layer', 'plateHeightFt', 'fasciaFinish', 'fasciaColor', 'soffitFinish'].forEach(key => {
      if (key in was) small[key] = was[key]; else delete small[key];
    });
    const own = (Array.isArray(was.own) ? was.own : []).filter(k => [...ROOF_OWN_KEYS, 'fasciaFinish'].includes(k));
    own.forEach(key => {
      if (!ROOF_SETTING[key]) return;
      const v = ROOF_SETTING[key].read(was);
      if (v != null && Number.isFinite(Number(v))) ROOF_SETTING[key].write(small, v);
    });
    if (own.length) small.own = own.slice(); else delete small.own;
    const from = Array.isArray(cutWas?.points) ? cutWas.points : [];
    const to = Array.isArray(was.points) ? was.points : [];
    if (from.length !== to.length || !Array.isArray(small.points)) return;
    const same = (p, q) => Math.hypot(p.x - q.x, p.z - q.z) < 1e-6;
    const moved = from.map((p, i) => [p, to[i]]).filter(([p, q]) => !same(p, q));
    if (!moved.length) return;
    small.points = small.points.map(p => {
      const hit = moved.find(([q]) => same(p, q));
      return hit ? { ...p, x: hit[1].x, z: hit[1].z } : p;
    });
  };
  const jogEndPress = (roof, index, now) => {
    const G = window.DraftGeometry2D;
    if (!G?.gableJogPieces || (now !== 'gable' && now !== 'eave')) return false;
    const solid = k => k === 'gable' || k === 'joint';
    const pair = jogPartners(roof);
    if (pair) {
      const base = pair.big.flushOf;
      const pieces = G.gableJogPieces(base);
      if (!pieces) return false;
      const from = roof === pair.big ? pieces.bigFrom : pieces.smallFrom;
      if (!Array.isArray(roof.points) || roof.points.length !== from.length) return false;
      const e = from[index];
      const [P, S, Q] = pieces.three;
      if (e !== P && e !== Q) return false;
      const kinds = base.points.map((_, k) => (base.edges?.[k] === 'gable' || base.edges?.[k] === 'joint' ? base.edges[k] : 'eave'));
      if (solid(kinds[e]) === (now === 'gable')) return false;
      kinds[e] = now;
      kinds[S] = solid(kinds[P]) && solid(kinds[Q]) ? 'gable' : 'eave';
      const undo = roofsSnapshot([pair.big, pair.small]);
      const was = JSON.parse(JSON.stringify(pair.small));
      const mainWas = groupOf({ type: 'roof', item: pair.big })?.roofMain;
      const big = joinInPlace(pair.big, pair.small);
      big.edges = kinds;
      const made = solid(kinds[P]) || solid(kinds[Q]) ? cutJogEnd(big, kinds, e, was.id) : null;
      if (made) {
        keepJogSmall(made.small, was, pieces.small);
        const owner = groupOf({ type: 'roof', item: big });
        if (owner && mainWas && !owner.roofMain) {
          drawing.groups = groups().map(group => (group === owner ? { ...group, roofMain: { ...mainWas } } : group));
        }
      }
      undoStack.push({ kind: 'assembly', undo });
      roofEdgeIdx = null;
      setSelection([{ type: 'roof', item: big }]);
      markDirty();
      paint();
      sayOnStrip(made ? JOG_SAYS[made.mode] : 'The stepped end HIPPED across again, one roof.');
      return true;
    }
    const kinds = roof.points.map((_, i) => (i === index ? now : roofEdgeKind(roof.edges?.[i])));
    if (!G.gableJogPieces({ ...roof, edges: kinds }, { index })) return false;
    return Boolean(splitJogGable(roof, kinds, index));
  };
  // THE TWO SECTIONS. MAIN ROOF's fields are the same boxes (same hooks) a
  // lone roof shows; THIS PIECE's read MAIN until a value is typed, and an
  // emptied box or its x puts the piece back on MAIN.
  const roofSectionHead = (text, key) => {
    const head = document.createElement('div');
    head.className = 'props-title';
    head.dataset.roofSection = key;
    head.style.marginTop = '8px';
    head.style.paddingTop = '4px';
    head.style.borderTop = '1px solid currentColor';
    head.style.fontWeight = '600';
    head.textContent = text;
    return head;
  };
  const roofMainNode = (group, kin, lone, again) => {
    const wrap = document.createElement('div');
    const F = window.DraftFormatters;
    const FMT = window.DraftDrawingFormat;
    const say = refusal => { if (refusal) sayOnStrip(refusal); };
    const specials = key => kin.filter(roof => roofOwns(roof, key)).length;
    const tail = key => (specials(key) ? ` (${specials(key)} SPECIAL)` : '');
    wrap.append(roofSectionHead(`MAIN ROOF \u2014 ${group.name} (${kin.length} PIECES)`, 'main'));
    const mainPitch = roofMainValue(group, kin, 'pitch');
    const pitchRow = numberField('PITCH', mainPitch, 0, 24, 0.5, v => {
      if (v !== null) say(setRoofMain(group, kin, 'pitch', v));
      again();
      return roofMainValue(group, kin, 'pitch');
    });
    pitchRow.firstChild.textContent += tail('pitch');
    const fasciaRow = numberField('FASCIA, IN', roofMainValue(group, kin, 'fascia'),
      FMT.ROOF_FASCIA_MIN_IN, FMT.ROOF_FASCIA_MAX_IN, 0.25, v => {
        if (v !== null) say(setRoofMain(group, kin, 'fascia', v));
        again();
        return roofMainValue(group, kin, 'fascia');
      }, { fractions: true });
    fasciaRow.firstChild.textContent += tail('fascia');
    const overRow = propField('OVERHANG, ALL EDGES', roofMainValue(group, kin, 'overhang'),
      ft => setRoofMain(group, kin, 'overhang', ft), again);
    overRow.firstChild.textContent += tail('overhang');
    const mainKin = kin.filter(roof => !roofOwns(roof, 'heel'));
    const mainRange = roofHeelRange(mainKin.length ? mainKin : kin);
    const heelRow = numberField('RAISE HEEL, IN', roofMainValue(group, kin, 'heel'), mainRange.lo, mainRange.hi, 0.25, v => {
      if (v === null) {
        sayOnStrip(`RAISE HEEL here runs from ${inchText(mainRange.lo)} to ${inchText(mainRange.hi)}.`);
        return roofMainValue(group, kin, 'heel');
      }
      say(setRoofMain(group, kin, 'heel', v));
      again();
      return roofMainValue(group, kin, 'heel');
    }, { fractions: true });
    heelRow.dataset.roofRaiseHeel = 'main';
    heelRow.firstChild.textContent += tail('heel');
    wrap.append(pitchRow, fasciaRow, overRow, heelRow, roofHeelHint(mainKin.length ? mainKin : kin));
    if (!lone) return wrap;
    wrap.append(roofSectionHead('THIS PIECE (SPECIAL CASE)', 'special'));
    const showOf = {
      pitch: v => String(v),
      fascia: v => String(v),
      overhang: v => (v == null ? '' : F.formatArchitecturalInches(v * 12)),
      heel: v => inchText(v).replace(/"$/, ''),
    };
    const parseOf = {
      pitch: text => {
        const v = Number(text);
        return Number.isFinite(v) && v >= 0 && v <= 24 ? { v } : { error: 'A pitch runs from 0 to 24.' };
      },
      fascia: text => {
        const v = Number(text);
        return Number.isFinite(v) && v >= FMT.ROOF_FASCIA_MIN_IN && v <= FMT.ROOF_FASCIA_MAX_IN ? { v }
          : { error: `A fascia runs from ${FMT.ROOF_FASCIA_MIN_IN}" to ${FMT.ROOF_FASCIA_MAX_IN}".` };
      },
      overhang: text => {
        const parsed = F.parseArchitecturalLength(text);
        return parsed.ok ? { v: parsed.inches / 12 } : { error: parsed.error };
      },
      heel: text => {
        const parsed = F.parseInches ? F.parseInches(text) : null;
        const v = parsed && parsed.ok ? parsed.inches : Number(text);
        return Number.isFinite(v) ? { v } : { error: 'Type the heel raise in inches, minus to drop it.' };
      },
    };
    [['pitch', 'PITCH'], ['fascia', 'FASCIA, IN'], ['overhang', 'OVERHANG, ALL EDGES'], ['heel', 'RAISE HEEL, IN']].forEach(([key, label]) => {
      const row = document.createElement('div');
      row.dataset.propRow = `special ${label.toLowerCase()}`;
      const name = document.createElement('div');
      name.className = 'props-title';
      name.textContent = label;
      const line = document.createElement('div');
      line.style.display = 'flex';
      line.style.gap = '4px';
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'prop-field';
      input.dataset.roofOwnField = key;
      input.setAttribute('aria-label', `${label}, this piece`);
      const own = roofOwns(lone, key);
      input.value = own ? showOf[key](ROOF_SETTING[key].read(lone)) : '';
      input.placeholder = 'MAIN';
      const apply = () => {
        const text = input.value.trim();
        if (!text || /^main$/i.test(text)) {
          if (own) say(setRoofSpecial(group, kin, lone, key, null));
          again();
          return;
        }
        if (own && text === showOf[key](ROOF_SETTING[key].read(lone))) return;
        const got = parseOf[key](text);
        if (got.error) { sayOnStrip(got.error); again(); return; }
        say(setRoofSpecial(group, kin, lone, key, got.v));
        again();
      };
      input.addEventListener('change', apply);
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); input.blur(); }
      });
      line.append(input);
      if (own) {
        const back = document.createElement('button');
        back.type = 'button';
        back.className = 'sel-chip';
        back.dataset.roofOwnClear = key;
        back.textContent = '\u2715';
        back.title = 'Back to MAIN ROOF';
        back.addEventListener('click', () => { say(setRoofSpecial(group, kin, lone, key, null)); again(); });
        line.append(back);
      }
      row.append(name, line);
      wrap.append(row);
    });
    return wrap;
  };
  const roofPropsNode = picked => {
    const box = document.createElement('div');
    const again = () => { if (selection.every(e => e.type === 'roof')) showSelectionProps(); };
    if (wallPicksValid() && wallPicks.length >= 2) return multiWallNode(again);
    const lone = picked.length === 1 ? picked[0] : null;
    // ONE JOINED ROOF: every roof picked rides the same assembly, and it
    // holds more than one roof. Then the panel is MAIN ROOF + SPECIAL CASE.
    const owner = picked.length ? groupOf({ type: 'roof', item: picked[0] }) : null;
    const kin = owner ? itemsOfGroup(owner).filter(e => e.type === 'roof').map(e => e.item) : [];
    const joined = kin.length > 1 && picked.every(roof => kin.includes(roof));
    const items = joined ? kin : picked;
    {
      const G = window.DraftGeometry2D;
      const canBust = G?.roofPieces ? picked.some(roof => G.roofPieces(roof).length >= 2) : false;
      const bust = document.createElement('button');
      bust.type = 'button';
      bust.className = 'sel-chip';
      bust.dataset.roofBust = '';
      bust.textContent = 'BUST ROOF';
      bust.disabled = !canBust;
      bust.title = canBust
        ? 'Cut this roof into one piece per plane (hips, valleys and ridges become JOINT edges) so each can be shaped on its own. Y does the same. UNDO joins it back.'
        : 'This roof is one plane already -- there is nothing to bust.';
      bust.addEventListener('click', () => { if (bustRoofs(picked)) again(); });
      box.append(bust);
      // TWO GABLES / ONE FLUSH GABLE on a stepped gable end (jb, 15 Nov).
      // Only between flush and two gables: a pair cut the other ways
      // (one part hipped) changes by its edges.
      const anyPair = lone ? jogPartners(lone) : null;
      const pair = anyPair && jogModeOf(anyPair) === 'two' ? anyPair : null;
      const canTwo = lone && !anyPair && G?.gableJogPieces ? G.gableJogPieces(lone)?.mode === 'two' : false;
      if (pair || canTwo) {
        const jog = document.createElement('button');
        jog.type = 'button';
        jog.className = 'sel-chip';
        jog.dataset.roofJogGable = pair ? 'flush' : 'two';
        jog.textContent = pair ? 'ONE FLUSH GABLE' : 'TWO GABLES';
        jog.title = pair
          ? 'Put one gable flush across the stepped end, as before the split.'
          : 'Split the stepped end into two gables: the big one across the house, a small one over the part that sticks out.';
        jog.addEventListener('click', () => {
          if (pair) { if (joinJogGable(lone)) again(); return; }
          const made = splitJogGable(lone, lone.edges);
          if (made) { setSelection([{ type: 'roof', item: made.big }]); again(); }
        });
        box.append(jog);
      }
    }
    if (joined) box.append(roofMainNode(owner, kin, lone, again));
    else {
      box.append(numberField('PITCH', lone ? lone.pitch : items[0].pitch, 0, 24, 0.5, v => {
        if (v !== null) {
          const refusal = editRoofs(items, roof => { roof.pitch = v; roof.follows = 'none'; return null; });
          if (refusal) sayOnStrip(refusal);
        }
        again();
        return items[0].pitch;
      }));
      // THE BOARD'S DEPTH, PER ROOF (jb, 13 Nov 2026, off the 1412 Empress
      // drawings: a 10" fascia on the front gable, the standard 5 1/2" on the
      // rest -- "i will need to add a OBJ / PROP where i can change the fascia
      // height of the induvidual roof peices"). Inches; the elevations and
      // sections hang this board under the eaves and rakes -- a deeper one
      // reaches further DOWN, the roof stays put (jb, 15 Nov). Like PITCH, a
      // typed board frees the roof from the PROJECT page.
      box.append(numberField('FASCIA, IN', window.DraftDrawingFormat.roofFasciaIn(items[0].fascia),
        window.DraftDrawingFormat.ROOF_FASCIA_MIN_IN, window.DraftDrawingFormat.ROOF_FASCIA_MAX_IN, 0.25, v => {
        if (v !== null) {
          const refusal = editRoofs(items, roof => { roof.fascia = v; roof.follows = 'none'; return null; });
          if (refusal) sayOnStrip(refusal);
        }
        again();
        return window.DraftDrawingFormat.roofFasciaIn(items[0].fascia);
      }, { fractions: true }));
      // RAISE HEEL, the whole roof (jb, 28 Nov 2026): + lifts, - drops.
      const loneRange = roofHeelRange(items);
      const raiseRow = numberField('RAISE HEEL, IN', roofRaiseOf(items[0]), loneRange.lo, loneRange.hi, 0.25, v => {
        if (v === null) {
          sayOnStrip(`RAISE HEEL here runs from ${inchText(loneRange.lo)} to ${inchText(loneRange.hi)}: lower and the top chord would meet the ceiling.`);
          return roofRaiseOf(items[0]);
        }
        if (Math.abs(v - roofRaiseOf(items[0])) > 1e-9) {
          const refusal = editRoofs(items, roof => setRoofRaise(roof, v));
          if (refusal) sayOnStrip(refusal);
          else sayOnStrip(v > 0 ? `ROOF raised ${inchText(v)}.` : v < 0 ? `ROOF dropped ${inchText(-v)}.` : 'ROOF back as drawn.');
        }
        again();
        return roofRaiseOf(items[0]);
      }, { fractions: true });
      raiseRow.dataset.roofRaiseHeel = 'lone';
      box.append(raiseRow, roofHeelHint(items));
    }
    // FASCIA MATERIAL, FASCIA COLOUR, SOFFIT MATERIAL (jb, 29-30 Nov 2026):
    // "the fascia of the roofs should be solid based on what the user
    // selects ... default color white and lets allow black and then a
    // colorbar", "can PFM be default materia with white and black and other
    // colors options as they are added", "allow user to change soffit
    // material (i need stucco for sure, get light and dark stucco)". Each
    // default (PFM, WHITE on a painted board, vented PFM soffit) is stored
    // as nothing. A joined roof's pieces all take them; EXT. FINISH has the
    // same choices.
    {
      const WTc = window.DraftWallTypes;
      const targets = joined ? kin : items;
      const selectRow = (label, key, list, nowId, defaultId) => {
        const row = document.createElement('div');
        row.dataset.propRow = label.toLowerCase();
        const name = document.createElement('div');
        name.className = 'props-title';
        name.textContent = label;
        const select = document.createElement('select');
        select.className = 'prop-field';
        select.dataset.roofMaterial = key;
        select.append(...list.map(f => {
          const o = document.createElement('option');
          o.value = f.id;
          o.textContent = f.label;
          return o;
        }));
        select.value = nowId;
        select.addEventListener('change', () => {
          const word = select.value === defaultId ? null : select.value;
          // A piece with its own (SPECIAL) fascia material keeps it.
          const to = key === 'fasciaFinish' && joined
            ? targets.filter(r => !(Array.isArray(r.own) && r.own.includes('fasciaFinish'))) : targets;
          const refusal = editRoofs(to.length ? to : targets, roof => { if (word) roof[key] = word; else delete roof[key]; return null; });
          if (refusal) sayOnStrip(refusal);
          again();
        });
        row.append(name, select);
        return row;
      };
      const materialId = WTc.fasciaFinishIdOf(items[0]);
      box.append(selectRow('FASCIA MATERIAL', 'fasciaFinish', WTc.FASCIA_FINISHES, materialId, WTc.DEFAULT_FASCIA_FINISH_ID));
      const painted = WTc.fasciaPainted(materialId);
      const nowHex = WTc.fasciaColourOf(items[0]);
      const stock = WTc.fasciaColoursFor(materialId);
      const allSame = targets.every(r => WTc.fasciaColourOf(r) === nowHex);
      const picked = targets.some(r => WTc.fasciaColourPickedOf(r));
      const current = !allSame ? null
        : (!painted && !picked ? 'material' : (stock.find(([, hex]) => hex === nowHex)?.[0] || 'custom'));
      const setColour = hex => {
        const word = hex === null || (painted && hex === WTc.DEFAULT_FASCIA_COLOUR) ? null : hex;
        const refusal = editRoofs(targets, roof => { if (word) roof.fasciaColor = word; else delete roof.fasciaColor; return null; });
        if (refusal) sayOnStrip(refusal);
        again();
      };
      // A board in a wall finish wears that finish's colour until one is
      // picked: AS FINISH puts it back.
      const chips = [...(painted ? [] : [['material', 'AS FINISH']]), ...stock.map(([id]) => [id, id.toUpperCase()])];
      const row = propRow('FASCIA COLOUR', chips, current,
        id => setColour(id === 'material' ? null : stock.find(([sid]) => sid === id)[1]));
      row.dataset.roofFasciaColour = '1';
      const pick = document.createElement('input');
      pick.type = 'color';
      pick.title = 'FASCIA COLOUR: any colour';
      pick.value = nowHex;
      pick.setAttribute('aria-pressed', String(current === 'custom'));
      pick.addEventListener('change', () => setColour(pick.value.toLowerCase()));
      row.querySelector('.chip-row').append(pick);
      box.append(row);
      box.append(selectRow('SOFFIT MATERIAL', 'soffitFinish', WTc.SOFFIT_FINISHES, WTc.soffitFinishIdOf(items[0]), WTc.DEFAULT_SOFFIT_FINISH_ID));
      box.append(roofSoffitField(targets, again));
      // BOARDS OF THEIR OWN (jb, 7 Dec 2026, 3D EXT FINISH: a fascia board
      // or a soffit picked on its own, kept on the roof's edgeTrim). Said
      // here, with one tap to put every board back on the roof's own.
      const ownBoards = targets.reduce((n, r) => n + (Array.isArray(r.edgeTrim)
        ? r.edgeTrim.reduce((m, e) => m + (!e ? 0
          : (Object.keys(e).some(k => k !== 'a' && k !== 'b') ? 1 : 0) + (e.a ? 1 : 0) + (e.b ? 1 : 0)), 0) : 0), 0);
      if (ownBoards) {
        const own = propRow(`OWN BOARDS (${ownBoards})`, [['clear', 'ALL LIKE THE ROOF']], null, () => {
          const refusal = editRoofs(targets, roof => { delete roof.edgeTrim; return null; });
          if (refusal) sayOnStrip(refusal);
          again();
        });
        own.dataset.roofOwnBoards = String(ownBoards);
        own.title = `${ownBoards} fascia / soffit board${ownBoards === 1 ? ' has its' : 's have their'} own material or colour (3D EXT FINISH)`;
        box.append(own);
      }
    }
    // SITS ON (Movie, 27 Oct: "cut the roof how it is now and drop it down to
    // match the one beside it" -- "we shouldn't drop it automatically but
    // allow the user to drop it somehow, in the properties menu maybe").
    // TOP FLOOR is the house roof on the full wall stack; a storey below it
    // makes this roof the lower roof a drafter draws on the storey above
    // (`drawnOn`), bearing on that storey's walls (cut-view roofBaseElev) and
    // shown on that floor plan as well as the ROOF plan.
    const storeys = roofStoreys();
    if (storeys.length > 1) {
      const top = storeys[storeys.length - 1];
      const sitsOn = r => (r.drawnOn != null && r.sourceLevelId != null
        && storeys.some(l => l.id === Number(r.sourceLevelId) && l !== top) ? String(r.sourceLevelId) : 'top');
      const now = items.map(sitsOn);
      box.append(propRow('SITS ON', [['top', 'TOP FLOOR'],
        ...storeys.slice(0, -1).reverse().map(l => [String(l.id), l.name])],
      now.every(v => v === now[0]) ? now[0] : null, id => {
        const refusal = editRoofs(items, roof => setRoofSitsOn(roof, id === 'top' ? null : Number(id), storeys));
        if (refusal) sayOnStrip(refusal);
        else sayOnStrip(id === 'top' ? 'ROOF on the TOP FLOOR walls again.'
          : `ROOF dropped to sit on ${storeys.find(l => l.id === Number(id)).name}'s walls -- it shows on the plan above it too.`);
        again();
      }));
    }
    // EVERY EDGE AT ONCE, which is where a drafter starts -- 8' all round --
    // before picking out the edges that differ.
    if (!joined) {
      const all = items.flatMap(roofOverhangs);
      const agree = all.every(v => Math.abs(v - all[0]) < 1e-9);
      box.append(propField('OVERHANG, ALL EDGES', agree ? all[0] : null,
        ft => editRoofs(items, roof => setRoofOverhangs(roof, roof.points.map(() => ft))), again));
    }
    // ON THE ROOF PLAN (jb, 2 Jan 2027): the roofing hatched, and the slope
    // arrows, down each slope or in to the drains (roof-vents.js).
    if (!joined && window.DraftRoofVents && window.DraftRoofVents.arrowsMode) {
      const hatched = items.map(r => r.planHatch === true);
      const hatch = propRow('ROOFING HATCH ON PLAN', [['off', 'OFF'], ['on', 'ON']],
        hatched.every(v => v === hatched[0]) ? (hatched[0] ? 'on' : 'off') : null, id => {
          editRoofs(items, roof => { if (id === 'on') roof.planHatch = true; else delete roof.planHatch; return null; });
          again();
        });
      hatch.dataset.roofPlanHatch = '';
      box.append(hatch);
      const modes = items.map(r => window.DraftRoofVents.arrowsMode(r, drawing.roofVents || []));
      const arrows = propRow('SLOPE ARROWS', [['off', 'OFF'], ['roof', 'DOWN THE ROOF'], ['drains', 'TO DRAINS']],
        modes.every(v => v === modes[0]) ? modes[0] : null, id => {
          editRoofs(items, roof => { roof.slopeArrows = id; return null; });
          again();
        });
      arrows.dataset.roofSlopeArrows = '';
      box.append(arrows);
    }
    if (lone) {
      const count = lone.points.length;
      if (roofEdgeIdx != null && roofEdgeIdx >= count) roofEdgeIdx = null;
      const head = document.createElement('div');
      head.className = 'chip-row';
      head.dataset.roofEdgeHead = '';
      const step = by => {
        roofEdgeIdx = roofEdgeIdx == null ? (by > 0 ? 0 : count - 1) : (roofEdgeIdx + by + count) % count;
        roofEdgeClick = null;
        roofWallPicked = false;
        again();
        paint();
      };
      const arrow = (face, by, key) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sel-chip';
        btn.dataset.roofEdgeStep = key;
        btn.textContent = face;
        btn.addEventListener('click', () => step(by));
        return btn;
      };
      const label = document.createElement('span');
      label.className = 'props-title';
      label.dataset.roofEdgeLabel = '';
      label.textContent = roofEdgeIdx == null ? 'CLICK AN EDGE OF THE ROOF'
        : `EDGE ${roofEdgeIdx + 1} OF ${count}`;
      head.append(arrow('◀', -1, 'prev'), label, arrow('▶', 1, 'next'));
      box.append(head);
      if (roofEdgeIdx != null) {
        const index = roofEdgeIdx;
        const kind = roofEdgeKind(lone.edges?.[index]);
        box.append(propRow('EDGE', ROOF_EDGE_KINDS, kind, id => {
          if (id === kind) return;
          if ((id === 'gable' || id === 'eave') && jogEndPress(lone, index, id)) { again(); return; }
          editRoofs([lone], roof => {
            const kinds = roof.points.map((_, i) => (i === index ? id
              : roofEdgeKind(roof.edges?.[i])));
            // A STEP BETWEEN TWO GABLES GOES WITH THEM (jb, 13 Nov 2026):
            // both pieces of a jogged end made GABLE, the foot between them
            // stayed an eave and the solver ran a plane off it the length
            // of the house. geometry-2d gableJogKinds, up to 6 ft.
            const G = window.DraftGeometry2D;
            roof.edges = G && G.gableJogKinds ? G.gableJogKinds(roof.points, kinds) : kinds;
            roof.follows = 'none';
            setRoofGableOpen(roof, index, false);   // a new gable starts with its wall
            return null;
          });
          again();
        }));
        if (kind === 'gable' || kind === 'eave') parapetRows(box, lone, index, again);
        // THE WALL ON THIS EDGE (jb, 29 Nov 2026): a gable wall or a side
        // wall, picked by its edge or by its own line on the roof plan.
        if (kind === 'gable' || kind === 'eave') {
          const head2 = document.createElement('div');
          head2.className = 'props-title';
          head2.dataset.roofWall = kind;
          head2.textContent = kind === 'gable' ? 'GABLE WALL' : EAVE_WALL_LABEL;
          box.append(head2);
        }
        if (kind === 'eave') eaveWallRows(box, lone, index, again);
        if (kind === 'gable') {
          // ON / OFF (jb, 30 Nov 2026: "yes on and off for those"): OFF
          // leaves the side open, the rake board with no wall under it.
          const isOpen = !!window.DraftGeometry2D.roofGableOpen(lone, index);
          const built = propRow('GABLE WALL', [['on', 'ON'], ['off', 'OFF']], isOpen ? 'off' : 'on', id => {
            if ((id === 'off') === isOpen) return;
            editRoofs([lone], roof => { setRoofGableOpen(roof, index, id === 'off'); return null; });
            sayOnStrip(id === 'off' ? 'GABLE WALL OFF ELEVATION -- this side is open, the rake board only (elevations, sections, 3D).'
              : 'GABLE WALL ON ELEVATION -- a wall fills under this side again (elevations, sections, 3D).');
            again();
          });
          // Shown as ON ELEVATION beside ON PLAN (jb, 14 Dec 2026); the row
          // keeps its old name underneath.
          const builtName = built.querySelector('.props-title');
          if (builtName) builtName.textContent = 'ON ELEVATION';
          built.title = 'Build this gable wall: elevations, sections and 3D';
          box.append(built);
          box.append(wallOnPlanRow(lone, index, again));
          box.append(propField('SET BACK FROM ROOF EDGE', roofOverhangs(lone)[index], ft => {
            const refusal = editRoofs([lone], roof => setGableWallAt(roof, index, ft));
            if (!refusal) sayOnStrip(ft > 0 ? `GABLE WALL set back ${window.DraftFormatters.formatArchitecturalInches(ft * 12)} -- the roof edge stays, the rake overhangs it.`
              : 'GABLE WALL out at the roof edge.');
            return refusal;
          }, again));
          const onto = gableSetBackOntoWall(lone, index);
          if (onto != null && Math.abs(onto - roofOverhangs(lone)[index]) > 1e-3) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'sel-chip';
            btn.dataset.roofWallOnto = '';
            btn.textContent = 'ON THE WALL BELOW';
            btn.title = onto < 0
              ? `Bring the gable wall and its roof edge out ${window.DraftFormatters.formatArchitecturalInches(-onto * 12)}, onto the outside face of the wall under the roof`
              : `Set the gable wall back ${window.DraftFormatters.formatArchitecturalInches(onto * 12)}, onto the outside face of the wall under the roof`;
            btn.addEventListener('click', () => {
              const refusal = editRoofs([lone], roof => setGableWallAt(roof, index, onto));
              sayOnStrip(refusal || (onto < 0
                ? `GABLE WALL out ${window.DraftFormatters.formatArchitecturalInches(-onto * 12)} with its roof edge, onto the outside face of the wall below.`
                : `GABLE WALL set back ${window.DraftFormatters.formatArchitecturalInches(onto * 12)}, onto the outside face of the wall below.`));
              again();
            });
            box.append(btn);
          }
          // BUST GABLE WALL (jb, 4 Dec 2026): BREAK held on this roof, a
          // click on the gable wall band puts a node there.
          const bust = document.createElement('button');
          bust.type = 'button';
          bust.className = 'sel-chip';
          bust.dataset.gableWallBust = '';
          bust.textContent = 'BUST GABLE WALL';
          bust.title = 'Click on the gable wall to break it into pieces there -- as many as you like; ENTER ends it. Then drag each piece in or out on its own.';
          bust.addEventListener('click', () => { if (typeof pressBreak === 'function') pressBreak(); });
          box.append(bust);
          // BOTTOM HEIGHT: where the wall starts, from MAIN FL 0'-0" (the
          // E1 level marks). Blank = at the plate, as every gable starts.
          const G2 = window.DraftGeometry2D;
          const bottom = G2.roofGableBottomFt(lone, index);
          box.append(wallFasciaBottomField(lone, index, (roof, ft) => setGablePiece(roof, index, { bottom: ft }), 'GABLE WALL', again));
          if (bottom != null) {
            const plate = document.createElement('button');
            plate.type = 'button';
            plate.className = 'sel-chip';
            plate.dataset.gableWallAtPlate = '';
            plate.textContent = 'RESET BOTTOM';
            plate.title = 'Start this gable wall at the plate again, as gables start';
            plate.addEventListener('click', () => {
              editRoofs([lone], roof => setGablePiece(roof, index, { bottom: null }));
              sayOnStrip('GABLE WALL starts at the plate again.');
              again();
            });
            box.append(plate);
          }
          box.append(numberField('THICKNESS, IN', G2.roofGableThickFt(lone, index) * 12, 1, 48, 0.25, v => {
            if (v === null || !(v >= 1 && v <= 48)) {
              sayOnStrip('A gable wall is 1" to 48" thick.');
              return G2.roofGableThickFt(lone, index) * 12;
            }
            if (Math.abs(v - G2.roofGableThickFt(lone, index) * 12) < 1e-9) return v;
            editRoofs([lone], roof => setGablePiece(roof, index, { thick: Math.abs(v - 5.5) < 1e-9 ? null : v }));
            sayOnStrip(`GABLE WALL ${inchText(v)} thick -- from its outside face in.`);
            again();
            return v;
          }, { fractions: true }));
          box.append(roofWallFinishRow(lone, index, 'gableFinish'));
        }
        if (kind === 'eave') {
          const raise = roofRaiseOf(lone);
          const edgeHeel = () => {
            const list = Array.isArray(lone.edgeHeelIn) && lone.edgeHeelIn.length === lone.points.length
              ? lone.edgeHeelIn : null;
            return list ? Number(list[index]) || 0 : 0;
          };
          const height = () => Math.max(0, raise + edgeHeel());
          box.append(numberField('SIDE WALL HEIGHT, IN', height(), 0, 48 + Math.max(0, raise), 0.25, v => {
            if (v === null) {
              sayOnStrip('A side wall runs from 0" up to its raised heel.');
              return height();
            }
            const edge = v - raise;
            if (edge < -1e-9) {
              sayOnStrip(`The whole roof is raised ${inchText(raise)} -- lower RAISE HEEL to bring this side under that.`);
              return height();
            }
            if (edge > ROOF_HEEL_MAX_IN) {
              sayOnStrip(`A side wall goes up to ${inchText(raise + ROOF_HEEL_MAX_IN)} on this roof.`);
              return height();
            }
            if (Math.abs(edge - edgeHeel()) < 1e-9) return v;
            editRoofs([lone], roof => setRoofHeel(roof, index, Math.max(0, edge)));
            sayOnStrip(v > 0 ? `SIDE WALL ${inchText(v)} high -- the eave rides up on it.` : 'SIDE WALL at 0" -- the eave sits on the plate.');
            again();
            return height();
          }, { fractions: true }));
          box.append(roofWallFinishRow(lone, index, 'heelFinish'));
        }
        box.append(propField('OVERHANG, THIS EDGE', roofOverhangs(lone)[index],
          ft => editRoofs([lone], roof => setRoofOverhangs(roof,
            roofOverhangs(roof).map((v, i) => (i === index ? ft : v)))), again));
        // RAISE HEEL (Movie, 28 Oct: "when i click a roof edge on the roof
        // plan i can increase the 'wall' below where the eave is"). Inches,
        // this eave only; the roof re-solves round it (geometry-2d
        // heelVirtual), so its ridge moves toward the raised side.
        if (kind === 'eave') {
          const heelNow = () => {
            const list = Array.isArray(lone.edgeHeelIn) && lone.edgeHeelIn.length === lone.points.length
              ? lone.edgeHeelIn : null;
            return list ? Number(list[index]) || 0 : 0;
          };
          box.append(numberField('RAISE HEEL, THIS EDGE, IN', heelNow(), 0, 48, 0.25, v => {
            if (v === null) {
              sayOnStrip('A raised heel runs from 0" to 48".');
              return heelNow();
            }
            if (Math.abs(v - heelNow()) < 1e-9) return v;
            editRoofs([lone], roof => setRoofHeel(roof, index, v));
            sayOnStrip(v > 0 ? `EAVE raised ${window.DraftFormatters.formatInchesOnly(v)} -- the ridge moves toward it.` : 'EAVE back on the plate.');
            again();
            return heelNow();
          }, { fractions: true }));
          const heelLine = document.createElement('div');
          heelLine.className = 'props-title';
          heelLine.dataset.roofEdgeHeel = '';
          heelLine.textContent = `HEEL, THIS EDGE ${window.DraftFormatters.formatArchitecturalInches(
            window.DraftDrawingFormat.roofHeelIn(window.DraftDrawingFormat.ROOF_FASCIA_IN, roofOverhangs(lone)[index], lone.pitch || 4)
            + heelNow())}`;
          box.append(heelLine);
        }
        const end = document.createElement('button');
        end.type = 'button';
        end.className = 'sel-chip';
        end.dataset.roofGableEnd = '';
        end.textContent = 'GABLE END';
        end.title = 'Square this end of the roof across and make it a gable';
        end.addEventListener('click', () => {
          const refusal = editRoofs([lone], roof => gableEnd(roof, index));
          if (refusal) sayOnStrip(refusal);
          again();
        });
        box.append(end);
        // CROSS GABLE on an EAVE (Movie, 18 Oct): "its a full gable that
        // extend down to meet the roof in the valley ... only a front wall
        // that is aligned with the ext perimter wall below". Centred where
        // the edge was clicked, on the wall line under it.
        if (kind === 'eave') {
          box.append(propField('DORMER WIDTH', crossGableWidthFt, ft => {
            if (!(ft > 0)) return 'A dormer needs a width.';
            crossGableWidthFt = ft;
            return null;
          }, again));
          box.append(numberField('DORMER PITCH', crossGablePitch, 1, 24, 0.5, v => {
            if (v !== null) crossGablePitch = v;
            return crossGablePitch;
          }));
          const add = document.createElement('button');
          add.type = 'button';
          add.className = 'sel-chip';
          add.dataset.roofCrossGable = '';
          add.textContent = 'ADD DORMER';
          add.addEventListener('click', () => {
            const refusal = editRoofs([lone], roof => addCrossGable(roof, index, roofEdgeClick));
            if (refusal) sayOnStrip(refusal);
            else sayOnStrip(dormerSaid());
            again();
          });
          box.append(add);
        }
      }
      // THE ROOF'S CROSS GABLES, each with REMOVE.
      (lone.crossGables || []).forEach((gable, gi) => {
        const row = document.createElement('div');
        row.className = 'chip-row';
        row.dataset.roofCrossGableRow = String(gi);
        const word = document.createElement('span');
        word.className = 'props-title';
        word.textContent = `DORMER ${gi + 1}: ${window.DraftFormatters.formatArchitecturalInches(gable.widthFt * 12)} @ ${gable.pitch}/12`;
        const gone = document.createElement('button');
        gone.type = 'button';
        gone.className = 'sel-chip';
        gone.dataset.roofCrossGableRemove = String(gi);
        gone.textContent = 'REMOVE';
        gone.addEventListener('click', () => {
          editRoofs([lone], roof => {
            roof.crossGables = (roof.crossGables || []).filter((_, k) => k !== gi);
            if (!roof.crossGables.length) delete roof.crossGables;
            return null;
          });
          again();
        });
        row.append(word, gone);
        box.append(row);
      });
    }
    return box;
  };

  // ── FIXTURE PROPERTIES (Movie, 20 Oct) ────────────────────────────────
  //
  // "click on the island and change the dimensions size". WIDTH and DEPTH
  // for any fixture in hand, and AISLE -- the clear run from the wall's
  // face -- for an island, typed like every other box; one UNDO per change.
  // An island narrowed pulls its pieces back inside its ends; its aisle
  // retyped takes them with it.
  const fixturePanelTitle = items => (items.every(f => window.DraftFixtureGeometry?.peninsulaOf?.(f)) ? 'PENINSULA'
    : items.every(f => f.kind === 'island') ? 'ISLAND'
    : items.every(f => f.kind === items[0].kind) ? fixtureLabel(items[0]) : 'FIXTURE');
  const commitFixtureEdits = pairs => {
    const edits = pairs.map(({ item }) => ({ item, before: { ...item } }));
    pairs.forEach(({ item, patch }) => Object.entries(patch).forEach(([key, value]) => {
      if (value == null) delete item[key]; else item[key] = value;
    }));
    undoStack.push({ kind: 'props', edits });
    markDirty();
    showSelectionProps();
    renderObjProp();
    paint();
  };
  const islandPiecePatches = (island, offset, width) => {
    const FG = window.DraftFixtureGeometry;
    const lo = offset - width / 2, hi = offset + width / 2;
    return FG.islandPieces(fixtures(), island).map(item => {
      const half = (Number(item.width) || 0) / 2;
      if (hi - lo < half * 2) return null;
      const at = Math.min(Math.max(Number(item.offset) || 0, lo + half), hi - half);
      return at === item.offset ? null : { item, patch: { offset: at } };
    }).filter(Boolean);
  };
  // ── THE BUILT-INS' OWN BOXES (jb, 29 Nov 2026) ───────────────────────
  //
  // "maybe you can make a nice one", "allow the user to add more shelves or
  // remove them and place the heights", "or reduce/increase depth". A PANTRY
  // or CLOSET SHELF lists its shelves top first, each with its HEIGHT (the
  // top of the board off the floor) and its own DEPTH -- blank is the
  // piece's DEPTH above -- and an x to take it out; + ADD SHELF puts one
  // 1'-6" over the top one. THICKNESS is the board. A CLOSET SHELF's ROD
  // goes ON or OFF, with its HEIGHT and how far OFF the WALL; a ROD has its
  // HEIGHT; a SIDE PANEL its HEIGHT. One UNDO per change.
  const SHELF_STEP_FT = 1.5;
  const builtInPropsNode = (items, field) => {
    const FG = window.DraftFixtureGeometry;
    const box = document.createElement('div');
    box.dataset.builtInProps = '';
    const parts = f => FG.builtInParts(f);
    const every = id => items.every(f => f.kind === id);
    const shelfKinds = items.every(f => f.kind === 'pantryshelf' || f.kind === 'closetshelf');
    const heightOk = feet => (feet > 0 ? null : 'A height needs to be above the floor.');
    if (shelfKinds || every('sidepanel')) {
      if (shelfKinds) {
        box.append(field('THICKNESS', f => parts(f).thick, feet => {
          if (!(feet > 0) || feet > 0.5) return 'A shelf board is thicker than zero and no more than 6".';
          commitFixtureEdits(items.map(f => ({ item: f, patch: { thick: Math.abs(feet - 0.75 / 12) < 1e-9 ? null : feet } })));
          return null;
        }));
      }
      if (every('sidepanel')) {
        box.append(field('HEIGHT', f => parts(f).panelH, feet => {
          const no = heightOk(feet);
          if (no) return no;
          commitFixtureEdits(items.map(f => ({ item: f, patch: { height: feet } })));
          return null;
        }));
      }
    }
    // THE SHELVES, one piece at a time: several pieces' shelves are not one
    // list to edit.
    if (shelfKinds && items.length === 1) {
      const f = items[0];
      const list = parts(f).shelves;
      const write = shelves => commitFixtureEdits([{ item: f, patch: { shelves: shelves
        .map(sh => (sh.own ? { h: sh.h, d: sh.d } : { h: sh.h })) } }]);
      const head = document.createElement('div');
      head.className = 'props-title';
      head.dataset.builtInShelvesHead = '';
      head.textContent = `SHELVES (${list.length})`;
      box.append(head);
      const table = document.createElement('div');
      table.className = 'built-in-shelves';
      table.dataset.builtInShelves = '';
      const metric = metricSizes();
      const shown = ft => (metric ? String(window.DraftFenLabels.mmTo(ft, 5))
        : window.DraftFormatters.formatArchitecturalInches(ft * 12));
      const parse = text => {
        const parsed = (metric && parseMetricSize(text)) || window.DraftFormatters.parseArchitecturalLength(text);
        return parsed && parsed.ok ? parsed.inches / 12 : null;
      };
      const input = (value, placeholder, aria, commit) => {
        const el = document.createElement('input');
        el.type = 'text';
        el.className = 'prop-field';
        el.value = value == null ? '' : shown(value);
        if (placeholder) el.placeholder = placeholder;
        el.setAttribute('aria-label', aria);
        const was = el.value;
        const apply = () => {
          if (el.value === was) return;
          const refusal = commit(el.value.trim());
          if (refusal) { sayOnStrip(refusal); el.value = was; }
        };
        el.addEventListener('blur', apply);
        el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
        return el;
      };
      [...list].map((sh, i) => ({ sh, i })).reverse().forEach(({ sh, i }) => {
        const row = document.createElement('div');
        row.className = 'built-in-shelf-row';
        row.dataset.builtInShelf = String(i);
        const name = document.createElement('span');
        name.className = 'props-title';
        name.textContent = `SHELF ${i + 1}`;
        const ht = input(sh.h, null, `SHELF ${i + 1} HEIGHT`, text => {
          const feet = parse(text);
          if (feet == null) return `${text} is not a height.`;
          const no = heightOk(feet);
          if (no) return no;
          write(list.map((o, k) => (k === i ? { ...o, h: feet } : o)));
          return null;
        });
        ht.dataset.builtInShelfHeight = String(i);
        const dp = input(sh.own ? sh.d : null, shown(parts(f).depth), `SHELF ${i + 1} DEPTH`, text => {
          if (!text) { write(list.map((o, k) => (k === i ? { ...o, own: false } : o))); return null; }
          const feet = parse(text);
          if (feet == null || !(feet > 0)) return `${text} is not a depth.`;
          if (feet > parts(f).depth + 1e-6) return `${sizeText(feet)} is deeper than the piece (${sizeText(parts(f).depth)}): make DEPTH deeper first.`;
          write(list.map((o, k) => (k === i ? { ...o, d: feet, own: Math.abs(feet - parts(f).depth) > 1e-6 } : o)));
          return null;
        });
        dp.dataset.builtInShelfDepth = String(i);
        const gone = document.createElement('button');
        gone.type = 'button';
        gone.className = 'sel-chip';
        gone.dataset.builtInShelfRemove = String(i);
        gone.textContent = '\u00d7';
        gone.title = `Take SHELF ${i + 1} out`;
        gone.disabled = list.length <= 1;
        if (list.length <= 1) gone.title = 'The last shelf: delete the piece to take it away';
        gone.addEventListener('click', () => {
          if (list.length <= 1) return;
          write(list.filter((_, k) => k !== i));
        });
        row.append(name, ht, dp, gone);
        table.append(row);
      });
      const cap = document.createElement('div');
      cap.className = 'built-in-shelf-row built-in-shelf-cap';
      ['', 'HEIGHT', 'DEPTH', ''].forEach(word => {
        const span = document.createElement('span');
        span.textContent = word;
        cap.append(span);
      });
      table.prepend(cap);
      box.append(table);
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'sel-chip';
      add.dataset.builtInShelfAdd = '';
      add.textContent = '+ ADD SHELF';
      add.title = 'A new shelf 1\'-6" over the top one';
      add.addEventListener('click', () => {
        const top = list.length ? list[list.length - 1].h : 1.5;
        write([...list, { h: top + SHELF_STEP_FT, d: parts(f).depth, own: false }]);
      });
      const addRow = document.createElement('div');
      addRow.className = 'chip-row';
      addRow.append(add);
      box.append(addRow);
    } else if (shelfKinds) {
      const note = document.createElement('div');
      note.className = 'props-title';
      note.textContent = 'SHELVES: pick one piece to edit its shelves';
      box.append(note);
    }
    // ITS SIDE PANELS (jb, 30 Nov 2026: "allow user to turn on or off the
    // side panels for each side" -- "Left & right"): LEFT and RIGHT as you
    // stand in front of it, each on or off; floor to the top shelf, the
    // piece's depth, the shelf's thickness.
    if (shelfKinds) {
      [['LEFT PANEL', 'panelL'], ['RIGHT PANEL', 'panelR']].forEach(([label, key]) => {
        const row = propRow(label, [['on', 'ON'], ['off', 'OFF']],
          agreedOn(items, f => (f[key] === true ? 'on' : 'off')), id => {
            commitFixtureEdits(items.map(f => ({ item: f, patch: { [key]: id === 'on' ? true : null } })));
          });
        row.dataset.builtInPanel = key === 'panelL' ? 'left' : 'right';
        box.append(row);
      });
    }
    // ITS WORDS ON THE PLAN (jb, 24 Dec 2026: "an option to turn on a text
    // ... and the user can change the text if he wants"): ON or OFF, and
    // while on a box with the words; emptied, it goes back to its own.
    if (shelfKinds) {
      const row = propRow('TEXT', [['on', 'ON'], ['off', 'OFF']],
        agreedOn(items, f => (FG.builtInText(f).on ? 'on' : 'off')), id => {
          commitFixtureEdits(items.map(f => ({ item: f,
            patch: { textOn: (id === 'on') === (f.kind === 'pantryshelf') ? null : id === 'on' } })));
        });
      row.dataset.builtInText = '';
      if (items.every(f => FG.builtInText(f).on)) {
        const now = agreedOn(items, f => FG.builtInText(f).words);
        const words = document.createElement('input');
        words.type = 'text';
        words.className = 'prop-field';
        words.dataset.builtInWords = '';
        words.setAttribute('aria-label', 'TEXT ON THE SHELF');
        words.maxLength = 40;
        words.value = now || '';
        if (!now) words.placeholder = 'VARIES';
        const was = words.value;
        words.addEventListener('blur', () => {
          const text = words.value.trim().toUpperCase();
          if (text === was) return;
          commitFixtureEdits(items.map(f => ({ item: f, patch: {
            text: text && text !== FG.builtInText({ ...f, text: null }).words ? text : null } })));
        });
        words.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); words.blur(); } });
        row.append(words);
      }
      box.append(row);
    }
    // MIDDLE SUPPORT (jb, 2 Dec 2026): 0 to 3 more 3/4" boards between the
    // ends, the space split evenly; a pantry's only.
    if (every('pantryshelf')) {
      const row = propRow('MIDDLE SUPPORT', ['0', '1', '2', '3'].map(n => [n, n]),
        agreedOn(items, f => String(parts(f).mids)), id => {
          const n = Number(id);
          commitFixtureEdits(items.map(f => ({ item: f, patch: { mids: n > 0 ? n : null } })));
        });
      row.dataset.builtInMids = '';
      box.append(row);
    }
    // THE ROD: a CLOSET SHELF's goes on or off; a ROD is all rod.
    if (every('closetshelf')) {
      box.append(propRow('ROD', [['on', 'ON'], ['off', 'OFF']],
        agreedOn(items, f => (f.rodOn === false ? 'off' : 'on')), id => {
          commitFixtureEdits(items.map(f => ({ item: f, patch: { rodOn: id === 'off' ? false : null } })));
        }));
    }
    if (every('rod') || (every('closetshelf') && items.every(f => f.rodOn !== false))) {
      box.append(field('ROD HEIGHT', f => parts(f).rod.h, feet => {
        const no = heightOk(feet);
        if (no) return no;
        commitFixtureEdits(items.map(f => ({ item: f, patch: { rodH: feet } })));
        return null;
      }));
    }
    if (every('closetshelf') && items.every(f => f.rodOn !== false)) {
      box.append(field('ROD OFF WALL', f => parts(f).rod.off, feet => {
        if (!(feet > 0)) return 'The rod hangs out from the wall: more than zero.';
        commitFixtureEdits(items.map(f => ({ item: f, patch: { rodOff: feet } })));
        return null;
      }));
    }
    return box;
  };
  const fixturePropsNode = items => {
    const FG = window.DraftFixtureGeometry;
    const box = document.createElement('div');
    const hostLen = f => {
      if (f.wallId == null) return Infinity;
      const host = fixtureWallsHere().find(w => String(w.id) === String(f.wallId));
      const frame = host && FG?.wallFrame(host);
      return frame ? frame.len : Infinity;
    };
    const field = (label, read, commit) =>
      propField(label, agreedOn(items, read), commit, showSelectionProps, { inches: true });
    // A BUILT-IN NAMES ITS SIZES FOR WHAT THEY ARE (jb, 29 Nov 2026): a
    // SIDE PANEL's width along the wall is its THICKNESS, a ROD's width is
    // its LENGTH and its depth how far OFF the WALL it hangs.
    const allKind = id => items.every(f => f.kind === id);
    const widthWord = allKind('sidepanel') ? 'THICKNESS' : allKind('rod') ? 'LENGTH' : 'WIDTH';
    const depthWord = allKind('rod') ? 'OFF WALL' : 'DEPTH';
    box.append(field(widthWord, f => Number(f.width) || 0, feet => {
      if (!(feet > 0)) return 'A fixture needs a width greater than zero.';
      if (items.some(f => feet > hostLen(f) - 0.02)) return `${sizeText(feet)} is longer than the wall it rides.`;
      // A PENINSULA keeps its corner end where it stands (jb, 8 Dec 2026):
      // the free end comes or goes.
      commitFixtureEdits(items.flatMap(f => {
        const pc = FG?.peninsulaOf ? FG.peninsulaOf(f) : 0;
        const offset = (Number(f.offset) || 0) + (pc ? -pc * (feet - (Number(f.width) || 0)) / 2 : 0);
        return [{ item: f, patch: { width: feet, ...(pc ? { offset } : {}) } },
          ...(f.kind === 'island' ? islandPiecePatches(f, offset, feet) : [])];
      }));
      return null;
    }));
    box.append(field(depthWord, f => Number(f.depth) || 0, feet => {
      if (!(feet > 0)) return 'A fixture needs a depth greater than zero.';
      // A shelf of its own depth deeper than the new DEPTH comes back to it:
      // DEPTH is the deepest the piece reaches, its outline on the plan.
      commitFixtureEdits(items.map(f => ({ item: f, patch: { depth: feet,
        ...(Array.isArray(f.shelves) && f.shelves.some(sh => Number(sh.d) > feet)
          ? { shelves: f.shelves.map(sh => (Number(sh.d) > feet ? { h: sh.h } : { ...sh })) } : {}) } })));
      return null;
    }));
    if (FG?.isBuiltIn && items.every(f => FG.isBuiltIn(f))) box.append(builtInPropsNode(items, field));
    // A SINK IN THE CABINET OR NOT (jb, 27 Nov 2026: "allow the user to
    // either ADD a sink to a CABINET or REMOVE a sink from a SINK CABINET").
    // The two are one piece with the sink on or off: the kind changes in
    // place, same width, depth and spot on the wall, one UNDO.
    const sinkOn = items.every(f => f.kind === 'sinkbase'), sinkOff = items.every(f => f.kind === 'cabinet');
    if (sinkOn || sinkOff) {
      const row = document.createElement('div');
      row.className = 'chip-row';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sel-chip';
      btn.dataset.sinkToggle = sinkOn ? 'remove' : 'add';
      btn.textContent = sinkOn ? 'REMOVE SINK' : 'ADD SINK';
      btn.title = sinkOn ? 'Take the sink out: this becomes a plain CABINET (UNDO puts it back)'
        : 'Drop a sink into this cabinet: it becomes a SINK CABINET (UNDO takes it out)';
      btn.addEventListener('click', () => commitFixtureEdits(items.map(f => ({ item: f,
        patch: sinkOn ? { kind: 'cabinet', bowls: null, sinkSize: null } : { kind: 'sinkbase' } }))));
      row.append(btn);
      box.append(row);
    }
    // WHICH SINK (jb, 27 Nov 2026: "allow them to change it later in OBJ
    // PROP"): any sink can be any other, in place -- same width, depth and
    // spot on the wall. Only the drop-in and the apron sink have BOWLS, so
    // the others shed theirs.
    const SINKS = window.DraftFixtureKinds?.SINK_KIND_IDS || [];
    if (SINKS.length && items.every(f => SINKS.includes(f.kind))) {
      box.append(propSelect('SINK TYPE', SINKS.map(id => [id, fixtureLabel({ kind: id })]),
        agreedOn(items, f => f.kind), id => {
          commitFixtureEdits(items.map(f => ({ item: f,
            patch: { kind: id, ...(id === 'sink' || id === 'sinkbase' ? {} : { bowls: null }), ...(id === 'sinkbase' ? {} : { sinkSize: null }) } })));
        }));
    }
    // A VANITY'S FRONT AND ITS SINK (jb, 1 Dec 2026: "in OBJ - PROP allow
    // them to switch to the drawers / and also allow them to turn on and off
    // the sink so they can have a cabinet with doors and no sink"). FRONT
    // swaps DOORS (the VANITY) and 4 DRAWERS (the VANITY DRAWERS) in place --
    // same width, depth and spot on the wall, the sink as it was; the SINK
    // chip takes the basin and tap off the top or puts them on. One UNDO each.
    const KV = window.DraftFixtureKinds;
    const VANITIES = KV?.VANITY_KIND_IDS || [];
    if (VANITIES.length && KV.vanityHasSink && items.every(f => VANITIES.includes(f.kind))) {
      box.append(propSelect('FRONT', [['vanity', 'DOORS'], ['vanitydrawers', '4 DRAWERS']],
        agreedOn(items, f => f.kind), id => {
          // The sink key only when it is not the new kind's own (no key is).
          commitFixtureEdits(items.map(f => {
            const sink = KV.vanityHasSink(f);
            return { item: f, patch: { kind: id, sink: sink === (id === 'vanity') ? null : sink } };
          }));
        }));
      const on = items.every(f => KV.vanityHasSink(f));
      const row = document.createElement('div');
      row.className = 'chip-row';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sel-chip';
      btn.dataset.vanitySink = on ? 'remove' : 'add';
      btn.textContent = on ? 'REMOVE SINK' : 'ADD SINK';
      btn.title = on ? 'Take the sink and tap off this vanity: a plain top (UNDO puts it back)'
        : 'Put a sink and tap in this vanity\'s top (UNDO takes it out)';
      btn.addEventListener('click', () => commitFixtureEdits(items.map(f => ({ item: f,
        patch: { sink: !on === (f.kind === 'vanity') ? null : !on } }))));
      row.append(btn);
      box.append(row);
    }
    // A SINK CABINET'S BOWLS (Movie, 24 Oct: "add double sink right bowl
    // option"): one bowl, two equal, or two with the bigger, 60/40, on the
    // right. The equal double is what a sink base always was.
    const R2 = window.DraftRender2D;
    if (R2 && items.every(f => f.kind === 'sinkbase' || f.kind === 'sink')) {
      box.append(propSelect('BOWLS', [['double', 'DOUBLE'], ['single', 'SINGLE'], ['right', 'DOUBLE, BIG RIGHT 60/40'], ['left', 'DOUBLE, BIG LEFT 60/40']],
        agreedOn(items, f => R2.sinkBowlsOf(f)), id => {
          commitFixtureEdits(items.map(f => ({ item: f, patch: { bowls: id } })));
        }));
    }
    // A SINK CABINET'S SINK SIZE (jb, 4 Dec 2026: "make the user able to
    // increase sink size or auto change it if they increase size but allow
    // them to switch to the small one in a large area"). AUTO grows with the
    // cabinet (no key); a size holds the rim at that width.
    const KS = window.DraftFixtureKinds;
    if (KS?.SINK_SIZES_IN && items.every(f => f.kind === 'sinkbase')) {
      box.append(propSelect('SINK SIZE', [['auto', 'AUTO (FOLLOWS WIDTH)'],
        ...KS.SINK_SIZES_IN.map(n => [String(n), n === KS.SINK_SIZES_IN[0] ? `SMALL ${n}"` : `${n}"`])],
        agreedOn(items, f => String(KS.sinkSizeIn(f) || 'auto')), id => {
          commitFixtureEdits(items.map(f => ({ item: f, patch: { sinkSize: id === 'auto' ? null : Number(id) } })));
        }));
    }
    // UPPERS ON OR OFF over each lower piece, as wide as it (Movie, 24 Oct:
    // "allow the lower cabinets to turn on or off upper cabinet that would
    // match the width. oh ya also above the fridge too"). ON until turned off.
    const KU = window.DraftFixtureKinds;
    if (KU?.takesUppers && items.every(f => KU.takesUppers(f))) {
      box.append(propSelect('UPPERS', [['on', 'ON'], ['off', 'OFF']],
        agreedOn(items, f => (f.uppers === false ? 'off' : 'on')), id => {
          commitFixtureEdits(items.map(f => ({ item: f, patch: { uppers: id === 'off' ? false : null } })));
        }));
    }
    // A FIREPLACE'S OPENING AND THRESHOLD (jb, 27 Nov 2026: "allow the user
    // to change the dimensions in the 'OBJ' PROP/ area"): the glass width
    // along the wall, held inside the box less its frame, and the hearth
    // strip's depth in front -- 0 takes it away.
    if (FG?.fireplaceParts && items.every(f => f.kind === 'fireplace')) {
      box.append(field('OPENING', f => FG.fireplaceParts(f).opening, feet => {
        if (!(feet > 0)) return 'The opening needs a width greater than zero.';
        const tight = items.find(f => feet > FG.fireplaceParts(f).maxOpening + 1e-6);
        if (tight) return `${sizeText(feet)} is wider than the fireplace less its frame (${sizeText(FG.fireplaceParts(tight).maxOpening)}).`;
        commitFixtureEdits(items.map(f => ({ item: f, patch: { opening: feet } })));
        return null;
      }));
      box.append(field('THRESHOLD', f => FG.fireplaceParts(f).hearth, feet => {
        if (!(feet >= 0)) return 'The threshold is the hearth depth in front: zero or more.';
        commitFixtureEdits(items.map(f => ({ item: f, patch: { hearth: feet } })));
        return null;
      }));
    }
    // WHICH SIDE IS ON THE WALL (jb, 27 Nov 2026: "once its placed also have
    // an option in the OBJ PROP to allow the user to repostion to R / L or
    // BACK when its already stuck"). A piece on a wall that can stand on
    // its side; one UNDO puts the old side back.
    if (FG?.canAttachSide && items.every(f => f.wallId != null && FG.canAttachSide(f))) {
      box.append(propRow('ATTACH TO', [['back', 'BACK'], ['left', 'L'], ['right', 'R']],
        agreedOn(items, f => FG.attachOf(f)), id => {
          if (setFixtureAttach(items, id)) renderObjProp();
        }));
    }
    if (items.every(f => f.kind === 'island')) {
      box.append(field('AISLE', f => Number(f.standoff) || 0, feet => {
        if (!(feet >= 0)) return 'The aisle is the clear run from the wall: zero or more.';
        const standoff = feet > 0 ? feet : null;
        commitFixtureEdits(items.flatMap(f => [{ item: f, patch: { standoff } },
          ...FG.islandPieces(fixtures(), f).map(item => ({ item, patch: { standoff } }))]));
        return null;
      }));
      // ITS COUNTER'S OVERHANG EACH SIDE (jb, 1 Dec 2026: "the ability to
      // change the OVERHANG of each end (all 4 ends)"): past the cabinet --
      // FRONT past the pony wall when it has one. FRONT is the seating side,
      // away from the counter the island faces; LEFT and RIGHT as seen
      // standing at the FRONT, as the views above. One UNDO each.
      if (FG.islandOverhang) {
        FG.ISLAND_SIDES.forEach(side => {
          box.append(field(`OVERHANG ${side.toUpperCase()}`, f => FG.islandOverhang(f)[side], feet => {
            if (!(feet >= 0)) return 'An overhang is how far the counter runs past the cabinet: zero or more.';
            if (feet > 4) return 'An overhang past 4\'-0" needs legs, not a cabinet.';
            commitFixtureEdits(items.map(f => ({ item: f, patch: { overhang: { ...FG.islandOverhang(f), [side]: feet } } })));
            return null;
          }));
        });
        // THE 2x4 PONY WALL behind the cabinet, under the seating side
        // (jb, 1 Dec 2026: "put in a 2x4 wall behind the cabinet").
        box.append(propRow('PONY WALL', [['on', 'ON'], ['off', 'OFF']],
          agreedOn(items, f => (f.kneeWall === true ? 'on' : 'off')), id => {
            commitFixtureEdits(items.map(f => ({ item: f, patch: { kneeWall: id === 'on' ? true : null } })));
          }));
        // A SINK IN IT (jb, 1 Dec 2026: "also need option to have SINK in
        // the Island. just a double drop in for now"), centred on the cabinet.
        // SINK ON / OFF, SET APART FROM THE PONY WALL'S ON / OFF above it
        // (jb, 9 Dec 2026, read the pony wall's ON as the sink's: "SINK is
        // ON but not showing"; then "can you remove the option for NONE
        // (they will just turn the sink off if they dont want it"): a gap
        // and a rule over it; ON is a DOUBLE DROP-IN, SINK TYPE lists the
        // real sinks only.
        const sinkRow = propRow('SINK', [['on', 'ON'], ['off', 'OFF']],
          agreedOn(items, f => (FG.islandSinkOf(f) ? 'on' : 'off')), id => {
            commitFixtureEdits(items.map(f => ({ item: f, patch: { sink: id === 'on' ? (FG.islandSinkOf(f) || 'double') : null } })));
          });
        sinkRow.style.marginTop = '10px';
        sinkRow.style.paddingTop = '8px';
        sinkRow.style.borderTop = '1px solid currentColor';
        box.append(sinkRow);
        if (items.every(f => FG.islandSinkOf(f))) {
          box.append(propSelect('SINK TYPE', [['double', 'DOUBLE DROP-IN']],
            agreedOn(items, f => FG.islandSinkOf(f)), id => {
              commitFixtureEdits(items.map(f => ({ item: f, patch: { sink: id } })));
            }));
        }
        // WHERE THE SINK SITS ALONG IT (jb, 2 Dec 2026: "to one end or the
        // other or back to center"): L and R as seen from the FRONT, as the
        // overhangs; each as far as the cabinet and any DW it holds allow.
        // Dragging the sink on the plan does the same by hand.
        if (FG.islandSinkSlide && items.every(f => FG.islandSinkOf(f))) {
          const sinkSpot = (f, id) => {
            if (id === 'centre') return FG.islandSinkSlide(fixtures(), f, 0, 0);
            const geo = FG.fixtureGeometry(fixtureWallsHere(), f);
            const lowIsLeft = FG.islandReach(f, geo).leftIsLow;
            return FG.islandSinkSlide(fixtures(), f, ((id === 'left') === lowIsLeft ? -1 : 1) * 1e3, 0);
          };
          const spotOf = f => {
            const shift = FG.islandSinkShift(f);
            return ['left', 'centre', 'right'].find(id => {
              const got = sinkSpot(f, id);
              return got && Math.abs(got.shift - shift) < 1e-4;
            }) || null;
          };
          box.append(propRow('SINK AT', [['left', 'L'], ['centre', 'CENTRE'], ['right', 'R']],
            agreedOn(items, spotOf), id => {
              commitFixtureEdits(items.map(f => {
                const got = sinkSpot(f, id);
                return { item: f, patch: { sinkShift: got && got.shift ? got.shift : null } };
              }));
            }));
          // A TYPED SPOT (jb, 9 Dec 2026: "HAVING HARD TIME REPOSITIONING the
          // sink in the peninsula"): the sink's centre line measured from a
          // cabinet end -- a peninsula's CORNER end, the one on the wall; an
          // island's L end, as seen from the FRONT like the overhangs. Held
          // inside the cabinet, off a DW, and no more than a foot into a
          // peninsula's corner; the strip says when it was held.
          const fromEnd = f => FG.islandSinkEnd(f, FG.fixtureGeometry(fixtureWallsHere(), f));
          const allPen = items.every(f => FG.peninsulaOf(f));
          const allIsl = items.every(f => !FG.peninsulaOf(f));
          if (allPen || allIsl) {
            box.append(field(allPen ? 'SINK CENTRE FROM CORNER END' : 'SINK CENTRE FROM L END', f => {
              const e = fromEnd(f);
              return Math.round((FG.islandSinkShift(f) - e.base) * e.sign * 1e6) / 1e6;
            }, feet => {
              if (!(feet >= 0)) return 'The sink centre is measured from the cabinet end: zero or more.';
              let held = null;
              const edits = items.map(f => {
                const e = fromEnd(f);
                const want = e.base + e.sign * feet;
                const got = FG.islandSinkSlide(fixtures(), f, want, 0);
                const shift = got ? got.shift : FG.islandSinkShift(f);
                if (Math.abs(shift - want) > 1 / 96) held = (shift - e.base) * e.sign;
                return { item: f, patch: { sinkShift: shift ? shift : null } };
              });
              commitFixtureEdits(edits);
              if (held != null) return `The sink only goes as far as ${sizeText(held)} from that end: it stays inside the cabinet${allPen ? ', no more than 1\'-0" into the corner,' : ''} and off any DW.`;
              return null;
            }));
          }
          // ITS SIZE (jb, 8 Dec 2026: "the sink i will need to change size"):
          // the SINK CABINET's sizes, AUTO 33" or what the cabinet takes.
          // The sink stays where it was, moved only as far as it must to
          // keep off a DW and inside the cabinet.
          box.append(propSelect('SINK SIZE', [['auto', 'AUTO (33")'],
            ...FG.ISLAND_SINK_SIZES_IN.map(n => [String(n), n === FG.ISLAND_SINK_SIZES_IN[0] ? `SMALL ${n}"` : `${n}"`])],
            agreedOn(items, f => String(FG.islandSinkSizeIn(f) || 'auto')), id => {
              commitFixtureEdits(items.map(f => {
                const sinkSize = id === 'auto' ? null : Number(id);
                const sized = { ...f, sinkSize: sinkSize == null ? undefined : sinkSize };
                const got = FG.islandSinkSlide(fixtures(), sized, FG.islandSinkShift(f), 0);
                return { item: f, patch: { sinkSize, sinkShift: got && got.shift ? got.shift : null } };
              }));
            }));
        }
        // A PENINSULA'S CORNER END (jb, 8 Dec 2026), L or R as seen from
        // the FRONT: flipped, the whole top mirrors about the cabinet's
        // middle -- the corner, the end overhangs, the sink and what the
        // peninsula holds -- so the DW stays on the outside of the sink.
        if (items.every(f => FG.peninsulaOf(f))) {
          const endOf = f => {
            const geo = FG.fixtureGeometry(fixtureWallsHere(), f);
            if (!geo) return null;
            return (FG.peninsulaOf(f) < 0) === FG.islandReach(f, geo).leftIsLow ? 'left' : 'right';
          };
          box.append(propRow('CORNER END', [['left', 'L'], ['right', 'R']], agreedOn(items, endOf), id => {
            const flip = items.filter(f => endOf(f) && endOf(f) !== id);
            if (!flip.length) return;
            commitFixtureEdits(flip.flatMap(f => {
              const o = FG.islandOverhang(f);
              const mid = Number(f.offset) || 0;
              const shift = Number(f.sinkShift);
              return [{ item: f, patch: { peninsula: -FG.peninsulaOf(f), overhang: { ...o, left: o.right, right: o.left },
                sinkShift: Number.isFinite(shift) && shift ? -shift : null } },
              ...FG.islandPieces(fixtures(), f).map(item => ({ item, patch: { offset: 2 * mid - Number(item.offset) } }))];
            }));
          }));
        }
      }
    }
    return box;
  };
  const SELECTION_PANELS = {
    roomtag: items => (items.length === 1
      ? { title: items[0].stamp ? 'BUILDING AREA TAG' : 'ROOM TAG', node: roomTagPropsNode(items[0]) } : null),
    // A SHAPE ON SITE CAN BE MADE THE PROPERTY LINE (jb, 29 Nov 2026), model/24.
    shape: items => {
      const node = shapePropsNode(items);
      if (items.length === 1 && Number(items[0].levelId) === SITE_LEVEL_ID && window.ModelGround) {
        node.prepend(window.ModelGround.propertyLineRow(items[0]));
      }
      return { title: 'SHAPE', node };
    },
    // THE GROUND (jb, 29 Nov 2026): SHAPE, HEIGHT - / +, DIRT, model/24.
    ground: () => (window.ModelGround ? { title: 'GROUND', node: window.ModelGround.panel() } : null),
    groundPoint: items => window.ModelGround?.pointPanel(items) || null,
    // AN OUTLINE ON SITE: the PROPERTY LINE chip, and nothing else -- an
    // outline on a storey is still a guide with no panel (below).
    outline: items => window.ModelGround?.outlinePanel(items) || null,
    wall: items => ({ title: 'WALL', node: wallPropsNode(items) }),
    fenestration: items => ({ title: 'OPENING', node: openingPropsNode(items) }),
    // A FIXTURE'S SIZE, and an island's aisle (Movie, 20 Oct).
    fixture: items => ({ title: fixturePanelTitle(items), node: fixturePropsNode(items) }),
    floor: items => ({ title: 'FLOOR', node: floorPropsNode(items) }),
    // A JOIST CALLOUT is a line with words (jb, 25 Nov 2026).
    line: items => (items.every(item => item.joist)
      ? { title: 'JOIST CALLOUT', node: joistCalloutPropsNode(items) }
      : { title: 'LINE', node: linePropsNode(items) }),
    // ONE AT A TIME. The shape of two flights at once is two questions --
    // which way each turns is about where each one sits -- and the pick chain
    // offers a stair singly anyway; a window-select of several is the only way
    // to hold two, and it is not a gesture that asks for this panel.
    stair: items => (items.length === 1
      ? { title: 'STAIR', node: stairPropsNode(items[0]) } : null),
    // ROOF IS HERE NOW: hitAt reaches roofs, and North Point's eaves need
    // an overhang per edge (Movie, 18 Oct). The roof TOOL's box is still
    // about the NEXT roof; this one is about the roofs in hand.
    roof: items => ({ title: 'ROOF', node: roofPropsNode(items) }),
    //
    // OUTLINE IS NOT HERE: it is a guide, and what a drafter changes
    // about one is its corners, which is a drag.
    column: items => (items.length === 1
      ? { title: 'COLUMN', node: columnPropsNode(items[0]) } : null),
    // A BEAM IS A ROW: AUTO BEAM lays one in pieces post to post, and a
    // click takes the whole row, so the panel answers for all of it.
    beam: items => (items.length ? { title: 'BEAM', node: beamPropsNode(items) } : null),
    // A RAILING (jb, 30 Nov 2026): GUARD / HANDRAIL, WOOD / METAL, heights,
    // balusters, posts and rails (model/25).
    railing: items => window.ModelRailings?.panel(items) || null,
    // A DECK STAIR (jb, 30 Nov 2026): width, risers, open / closed, the pad
    // and the ground under it (model/26).
    deckstair: items => window.ModelDeckStairs?.panel(items) || null,
    // A WINDOW WELL (jb, 2 Dec 2026): its sizes, fill, pipe and ground.
    windowwell: items => window.ModelWindowWells?.panel(items) || null,
    // A ROOF VENT (jb, 12 Dec 2026), model/34.
    roofvent: items => window.ModelRoofVents?.panel(items) || null,
    // A SIGN (jb, 17 Dec 2026): its words, font, sizes and colour (model/36).
    sign: items => window.ModelSigns?.panel(items) || null,
    // AN ELEVATOR (jb, 17 Dec 2026): its shaft, door, floors and pit (model/37).
    elevator: items => window.ModelElevators?.panel(items) || null,
    // AN ELECTRIC ITEM (jb, 6 Dec 2026): its symbol, side, wire (model/33).
    electric: items => window.ModelElectricHand?.panel(items) || null,
    // A NOTE'S LOOK (jb, 10 Nov): pointer, its line and end, text size and
    // font, node, justification, turn, box.
    note: items => (items.length ? { title: items.every(n => n.stairInfo) ? 'STAIR ANNOTATION' : 'NOTE', node: notePropsNode(items) } : null),
  };

  let selectionPanelUp = false;
  const showSelectionProps = () => {
    const P = window.ModelProps;
    if (!P) return;
    const kinds = [...new Set(selection.map(entry => entry.type))];
    const build = kinds.length === 1 ? SELECTION_PANELS[kinds[0]] : null;
    const panel = build ? build(selection.map(entry => entry.item)) : null;
    if (panel) {
      P.set(panel.title, panel.node);
      selectionPanelUp = true;
      return;
    }
    // MIXED SAYS SO. An empty box beside a selection of six things reads as
    // "this page has no properties for these", which is not what is true:
    // they are properties of different kinds and there is no one panel for
    // them. The sentence costs a line and answers the question the blank
    // would raise.
    if (kinds.length > 1) {
      const note = document.createElement('div');
      note.dataset.propsMixed = '';
      note.textContent = `${selection.length} THINGS OF ${kinds.length} KINDS. `
        + 'PROPERTIES SHOW WHEN THEY ARE ALL ONE KIND.';
      P.set('SELECTION', note);
      selectionPanelUp = true;
      return;
    }
    if (!selectionPanelUp) return;
    // THE PANEL COMES DOWN WITH ITS SUBJECT, and the box goes back to the
    // ARMED TOOL rather than simply empty -- a drafter who was setting a
    // roof's overhang, pressed a wall and pressed the sheet should find the
    // overhang where he left it.
    selectionPanelUp = false;
    P.clear();
    showToolProps(activeTool);
  };
  selectionWatchers.push(showSelectionProps);

  // ── OBJ / PROP (Movie, 24 Oct) ────────────────────────────────────────
  //
  // "i'd like to be able to click on the FIXTURES / CABINETS and items like
  // that in a different window ... then open up the window with the top and
  // side views and properties to change down below" -- "call that tab OBJ /
  // PROP". The tab hangs under the top bar over the right rail and opens and
  // shuts the window; a click on a fixture opens it on that piece. TOP is
  // the sheet's own painter in the window's frame; FRONT, LEFT and RIGHT are
  // the traced faces (objprop-views.js); the piece's PROPERTIES go under
  // them, the same fields the left pane shows.
  const objTab = document.getElementById('objprop-tab');
  const objWin = document.getElementById('objprop');
  let objOpen = false;
  const objPieces = () => selection.filter(entry => entry.type === 'fixture').map(entry => entry.item);
  // AND A STAIR (Movie, 25 Oct: "so it a guy clicks on the STAIRCASE it will
  // allow him to see the OBJ/PROP window with the STAIR info"): its PLAN and
  // its SECTION in the two top boxes, the stair workspace's own panes, and
  // its PROPERTIES under them. The two lower boxes are not a stair's.
  const objStair = () => (selection.length === 1 && selection[0].type === 'stair' ? selection[0].item : null);
  const seatObjProp = () => {
    if (!objTab || !objWin) return;
    const rail = document.getElementById('right-rail');
    const box = rail && !rail.hidden ? rail.getBoundingClientRect() : null;
    const right = box && box.width ? Math.max(0, window.innerWidth - box.right) : 48;
    objTab.style.right = `${right + 8}px`;
    objWin.style.right = `${right}px`;
    objWin.style.top = `${objTab.getBoundingClientRect().bottom || 60}px`;
  };
  const drawObjViews = items => {
    const V = window.DraftObjViews, R = window.DraftRender2D, FG = window.DraftFixtureGeometry;
    const fx = items[0] || null;
    objWin.querySelectorAll('[data-objprop-view]').forEach(cv => {
      const view = cv.dataset.objpropView;
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth || 140, h = cv.clientHeight || 110;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      const c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      if (!fx || !V || !R || !FG) return;
      const box = { x: 0, y: 0, w, h };
      if (view === 'top') {
        const env = { ...fixturePaintEnv(), textInk: 1 };
        const geo = env.fixtureGeometry(fx);
        if (!geo || !geo.frame) return;
        // A CORNER'S OTHER LEG reaches past its front to the leg's end
        // (jb, 4 Dec 2026): fitted whole, and drawn as the plan draws it --
        // the L under its counter.
        const corner = fx.kind === 'cornerbase' && geo.cornerAlong != null;
        const isl = fx.kind === 'island' && FG.islandReach ? FG.islandReach(fx, geo) : null;
        // A PENINSULA'S deck stands 4" past its back (jb, 8 Dec 2026).
        const reach = isl ? (geo.peninsula ? { ...isl, back: Math.max(isl.back, FG.PENINSULA_DECK_FT) } : isl)
          : corner ? { lo: 0, hi: 0, back: 0, front: Math.max(0, Math.abs(geo.legOff - geo.frontOff)) } : null;
        const { toS } = V.topFrame(geo, box, 0.25, reach);
        const wall = (drawing?.walls || []).find(wl => wl.id === fx.wallId);
        R.drawFixture2D(c, toS, fx, {}, wall, { ...env, meldCounters: corner });
        if (corner && R.drawCounters2D) R.drawCounters2D(c, toS, [fx], { ...env, meldCounters: true });
        if (env.hasUppers(fx) && R.drawUpperCabinets2D) R.drawUpperCabinets2D(c, toS, fx, wall, { ...env, meldCounters: false });
        return;
      }
      V.drawFace(c, V.faceOf(fx, view, window.DraftFixtureProfiles), box,
        { line: skin['draw-fixture'], ground: fixtureFill(), text: skin['ink-quiet'] || skin['draw-fixture'] });
    });
  };
  const drawObjStairViews = stair => {
    const S = window.DraftStairSection;
    objWin.querySelectorAll('[data-objprop-view]').forEach((cv, i) => {
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth || 140, h = cv.clientHeight || 110;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      const c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      if (!S || i > 1) return;
      S.drawWorkspace(c, w, h, stair, { ...stairWorkspaceEnv(i === 0 ? 'plan' : 'section'), compact: true });
    });
  };
  // A PRESS ON A STAIR'S SECTION OPENS IT LARGE (jb, 19 Nov): the level's
  // STAIR view, that stair, section pane filling the canvas. A press on the
  // big section returns to the split, as it always has.
  const openStairSection = stair => {
    if (!stair) return false;
    const levelId = Number(stair.levelId);
    const views = window.DraftLayerViews.layerViewsForLevelId(levelId);
    if (!views.some(view => view.id === 'stair')) return false;
    if (Number(activeLevelId()) !== levelId) goToLevel(levelId);
    goToView('stair');
    workspaceStairId = stair.id;
    stairPane = 'section';
    // The window is put away so the big section is not under it; the tab
    // stays, to bring it back.
    setObjOpen(false);
    paint();
    return true;
  };
  objWin?.querySelector('[data-objprop-view="front"]')?.addEventListener('click', () => {
    if (objWin.dataset.objpropKind !== 'stair') return;
    openStairSection(objStair());
  });
  // ── WHILE PLACING: THE NEXT ONE (jb, 2 Dec 2026) ───────────────────────
  // "when i'm placing objects walls doors etc. can we show the OBJ PROP of
  // what will be placed so i can change it if i need to as i go". With a
  // placing tool in hand and nothing picked, the window holds that tool's
  // own panel -- the one the PROPERTIES box shows, built a second time --
  // and a change there holds for every placement after it, never for what
  // is already down. Put the tool down and it goes back to what is picked.
  let objToolPanelUp = () => false;     // the tool panels' flags, set below
  const OBJ_PLACING_TOOLS = new Set(['roof', 'dormer', 'wall', 'fenestration', 'dimension',
    'beam', 'column', 'stair', 'annotation', 'fixture', 'line', 'shape']);
  // THE NEXT FIXTURE AS A RECORD, standing on a wall of its own (`host`, the
  // shape a piece keeps when its wall is deleted) so the TOP painter and the
  // traced faces draw it as they draw a placed one.
  const nextFixtureRecord = () => {
    if (washroomPreset || kitchenPreset) return null;
    const kind = fixtureKind();
    if (!kind || kind.preset) return null;
    const width = Number(kind.widthFt) || 2, depth = Number(kind.depthFt) || 2;
    const len = width + 2;
    return {
      id: 'objprop:next', kind: kind.id, layer: 'A-FIXT', levelId: activeLevelId(), view: 'plan',
      wallId: null, host: { id: 'objprop:next-wall', start: { x: 0, y: 0, z: 0 }, end: { x: len, y: 0, z: 0 } },
      offset: len / 2, width, depth, side: 1,
      ...newIslandKeys(kind.id), ...newBuiltInKeys(kind.id),
    };
  };
  // A PRESS ON THE NEXT BOX survives the rebuild the last box's commit
  // makes on its way out: the box pressed is found again by its name and
  // given the caret, so a drafter can type WIDTH, press DEPTH and type on.
  let objPressedField = null;
  objWin?.addEventListener('mousedown', event => {
    const f = event.target.closest?.('[data-prop-field],[data-prop-select]');
    objPressedField = !f ? null : f.dataset.propField != null
      ? `[data-prop-field="${f.dataset.propField}"]` : `[data-prop-select="${f.dataset.propSelect}"]`;
  }, true);
  const renderObjPlacing = (title, props) => {
    if (selectionPanelUp || !OBJ_PLACING_TOOLS.has(activeTool) || !objToolPanelUp()) return false;
    const caught = window.ModelProps.capture(() => showToolProps(activeTool));
    if (!caught.title && !caught.node) return false;
    objWin.dataset.objpropKind = `placing-${activeTool}`;
    const name = activeTool === 'fenestration' ? (fenestrationType === 'window' ? 'WINDOW' : 'DOOR')
      : (caught.title || String(activeTool).toUpperCase());
    title.textContent = `NEXT ${name} — SET IT BEFORE YOU PLACE`;
    props.replaceChildren(...(caught.node ? [caught.node] : []));
    // Found again once the rebuilds of this press have all run.
    if (objPressedField && !objWin.contains(document.activeElement)) {
      const key = objPressedField;
      setTimeout(() => {
        if (objPressedField !== key) return;
        objPressedField = null;
        const box = objWin.querySelector(`[data-objprop-props] ${key}`);
        if (box && !objWin.contains(document.activeElement)) box.focus();
      }, 0);
    }
    const next = activeTool === 'fixture' ? nextFixtureRecord() : null;
    const viewsBox = objWin.querySelector('.objprop-views');
    if (viewsBox) viewsBox.hidden = !next;
    if (next) {
      const caps = ['TOP', 'FRONT', 'LEFT', 'RIGHT'];
      objWin.querySelectorAll('figcaption').forEach((cap, i) => { cap.textContent = caps[i] || ''; });
      try { drawObjViews([next]); } catch (err) { /* a kind with no drawing yet shows blank boxes */ }
    }
    return true;
  };
  const renderObjProp = () => {
    if (!objWin || !objOpen) return;
    const titleBox = objWin.querySelector('[data-objprop-title]');
    const propsBox = objWin.querySelector('[data-objprop-props]');
    if (renderObjPlacing(titleBox, propsBox)) return;
    const items = objPieces();
    const title = objWin.querySelector('[data-objprop-title]');
    const props = objWin.querySelector('[data-objprop-props]');
    const stair = items.length ? null : objStair();
    objWin.dataset.objpropKind = stair ? 'stair' : 'fixture';
    const caps = stair ? ['PLAN', 'SECTION'] : ['TOP', 'FRONT', 'LEFT', 'RIGHT'];
    objWin.querySelectorAll('figcaption').forEach((cap, i) => { if (caps[i]) cap.textContent = caps[i]; });
    const sectionBox = objWin.querySelector('[data-objprop-view="front"]');
    if (sectionBox) sectionBox.title = stair ? 'CLICK TO OPEN THIS STAIR SECTION LARGE' : '';
    if (stair) {
      const stairViews = objWin.querySelector('.objprop-views');
      if (stairViews) stairViews.hidden = false;
      const SG = window.DraftStairGeometry, F = window.DraftFormatters;
      const layout = SG.stairCurrentLayout(stair, stairLevels());
      const floorWord = window.ModelStairInfo?.floorName ? window.ModelStairInfo.floorName(stair) : null;
      title.textContent = `${floorWord ? `${floorWord} STAIRS` : 'STAIR'} \u2014 ${layout.risers}R @ ${F.formatInchesOnly(layout.riserIn)} \u00b7 ${stairWidthsSaid(stair, layout)}" WIDE`;
      props.replaceChildren(stairPropsNode(stair));
      drawObjStairViews(stair);
      return;
    }
    const viewsBox = objWin.querySelector('.objprop-views');
    if (viewsBox) viewsBox.hidden = !items.length;
    if (items.length) {
      title.textContent = `${fixturePanelTitle(items)}${items.length > 1 ? ` \u00d7${items.length}` : ''}`;
      props.replaceChildren(fixturePropsNode(items));
      drawObjViews(items);
      return;
    }
    // EVERYTHING ELSE WITH PROPERTIES (Movie, 28 Oct: "can we show the
    // properties for AREA ROOM TAGs, and anything else that has PROPERTIES
    // in the OBJ / PROPERTIES box ... if there is no VIEWS like for the ROOM
    // TAG, just show the properties part and don't show the empty
    // viewports"): the same panel the left PROPERTIES box builds, built a
    // second time here so both work, and no view boxes.
    // A MARK HELD ON AN ELEVATION OR SECTION (jb, 19 Nov): its LINE or
    // SHAPE panel, the one the left PROPERTIES box shows.
    const held = typeof activeCut === 'function' && activeCut() && elevSelected
      ? (drawing?.elevationMarks || []).find(m => m.id === elevSelected) : null;
    // HELD RIGID INSULATION (jb, 28 Dec 2026: the strip said "held for OBJ /
    // PROP" and the box said PICK ANYTHING): layers, each and WHERE (model/40),
    // on a section and on the FOUNDATION plan.
    const rigid = window.ModelRigid;
    if (rigid && rigid.held() && rigid.here()) {
      objWin.dataset.objpropKind = 'rigid';
      title.textContent = 'RIGID INSULATION';
      props.replaceChildren(rigid.panel());
      return;
    }
    const heldTag = typeof activeCut === 'function' && activeCut() && elevTagSelected
      ? (drawing?.fenestrations || []).find(f => String(f.id) === String(elevTagSelected)) : null;
    if (heldTag) {
      objWin.dataset.objpropKind = 'elev-tag';
      title.textContent = heldTag.type === 'door' ? 'DOOR SIZE' : 'WINDOW SIZE';
      props.replaceChildren(elevTagPropsNode(heldTag));
      return;
    }
    if (typeof activeCut === 'function' && activeCut() && elevHeadroomHeld != null) {
      objWin.dataset.objpropKind = 'elev-headroom';
      title.textContent = 'HEADROOM DIMENSION';
      props.replaceChildren(elevHeadroomPropsNode(String(elevHeadroomHeld)));
      return;
    }
    const several = typeof activeCut === 'function' && activeCut() && typeof elevPicksPanel === 'function'
      ? elevPicksPanel() : null;
    if (several) {
      objWin.dataset.objpropKind = 'elev-several';
      title.textContent = several.title;
      props.replaceChildren(several.node);
      return;
    }
    if (held && held.kind === 'note' && typeof elevNotePropsNode === 'function') {
      objWin.dataset.objpropKind = 'elev-note';
      title.textContent = held.stairInfo ? 'STAIR ANNOTATION' : 'NOTE';
      props.replaceChildren(elevNotePropsNode(held));
      return;
    }
    // A HELD VIEW DIMENSION (jb, 14 Dec 2026: its number held, OBJ / PROP
    // still said PICK ANYTHING): its TEXT size, flip, and WORDS here too.
    if (held && held.kind === 'dim') {
      objWin.dataset.objpropKind = 'elev-dim';
      title.textContent = 'DIMENSION';
      props.replaceChildren(elevDimPropsNode(held));
      return;
    }
    if (held && (held.kind === 'line' || held.kind === 'shape')) {
      objWin.dataset.objpropKind = `elev-${held.kind}`;
      title.textContent = held.kind === 'line' ? 'LINE' : 'SHAPE';
      props.replaceChildren(held.kind === 'line' ? elevLinePropsNode(held) : elevShapePropsNode(held));
      return;
    }
    // NOTHING PICKED IN A DETAILS LIBRARY: the detail itself (model/21).
    const detailCard = !selection.length && typeof detailCardNode === 'function' && isDetailsFile()
      ? detailCardNode() : null;
    if (detailCard) {
      objWin.dataset.objpropKind = 'detail';
      title.textContent = `DETAIL \u2014 ${activeDetail().shelf.name}`;
      props.replaceChildren(detailCard);
      return;
    }
    const kinds = [...new Set(selection.map(entry => entry.type))];
    const picked = selection.map(entry => entry.item);
    const panel = kinds.length === 1 ? (SELECTION_PANELS[kinds[0]]?.(picked)
      || (kinds[0] === 'dimension' ? dimensionInfo(picked) : null)) : null;
    objWin.dataset.objpropKind = panel ? kinds[0] : 'none';
    // A KIND WITH NO PROPERTIES IS STILL NAMED (Movie, 6 Nov: "when it
    // cycles through selections you should be able to see the OBJ / PROP
    // area change"): a click-again that lands on an outline shows OUTLINE
    // here, not the same words as an empty hand.
    title.textContent = panel ? `${panel.title}${picked.length > 1 ? ` \u00d7${picked.length}` : ''}`
      : kinds.length > 1 ? `${selection.length} THINGS OF ${kinds.length} KINDS`
        : kinds.length === 1 ? `${hitSays(selection[0])}${picked.length > 1 ? ` \u00d7${picked.length}` : ''} \u2014 NOTHING TO SET`
          : 'PICK ANYTHING TO SEE ITS PROPERTIES';
    props.replaceChildren(...(panel ? [panel.node] : []));
  };
  // A DIMENSION'S FIGURES: what it measures, in the units it reads in.
  //
  // ── AND THE UNITS IT READS IN (jb, 10 Nov) ───────────────────────────
  //
  // "can we add a prop / obj - in dimensions so that the user can change the
  // measurement to nothing checked - would be go with current drawing imp
  // or metric selection. or they could select either IMPERIAL or METRIC or
  // third option IMPERIAL / METRIC would display both on the same line".
  // Three chips; the lit one pressed again goes dark, and nothing lit is the
  // drawing's own switch. The record carries `units` only while a chip is
  // lit (drawing-format writes nothing otherwise), so a drawing nobody
  // touched saves exactly as it did. Same undo step as every other
  // property ('props'), so UNDO takes the key off again.
  const writeDimensionUnits = (list, units) => {
    const edits = list.map(dim => ({ item: dim, before: { ...dim } }));
    list.forEach(dim => { if (units) dim.units = units; else delete dim.units; });
    undoStack.push({ kind: 'props', edits });
    markDirty();
    showSelectionProps();
    renderObjProp();
    paint();
  };
  // ITS FIGURE ROUNDED (jb, 24 Dec 2026), the same one step. `next` is given
  // the dimension's rounding as { size, way } (null when it has none) and
  // returns the new one, or null to read as measured.
  const dimensionRoundOf = dim => {
    if (!dim.round) return null;
    const [size, way] = dim.round.split('-');
    return { size, way };
  };
  const writeDimensionRound = (list, next) => {
    const edits = list.map(dim => ({ item: dim, before: { ...dim } }));
    list.forEach(dim => {
      const to = next(dimensionRoundOf(dim));
      if (to) dim.round = `${to.size}-${to.way}`; else delete dim.round;
    });
    undoStack.push({ kind: 'props', edits });
    markDirty();
    showSelectionProps();
    renderObjProp();
    paint();
  };
  // THE DIVIDE (jb, 10 Nov): how many equal pieces the dimension's snaps cut
  // it into. Two is the default and carries no key (drawing-format); one is
  // no snap along it at all. The record is what the snap and the painter
  // read (render-2d dimensionDividePoints2D), so the change shows at once.
  const DIMENSION_DIVIDE_MAX = 100;
  const dimensionDivideOf = dim => (Number.isInteger(Number(dim?.divide)) && Number(dim.divide) >= 1 ? Number(dim.divide) : 2);
  const writeDimensionDivide = (list, n) => {
    const pieces = Math.min(DIMENSION_DIVIDE_MAX, Math.max(1, Math.round(Number(n))));
    if (!Number.isFinite(pieces)) return;
    const edits = list.map(dim => ({ item: dim, before: { ...dim } }));
    list.forEach(dim => { if (pieces === 2) delete dim.divide; else dim.divide = pieces; });
    undoStack.push({ kind: 'props', edits });
    markDirty();
    showSelectionProps();
    renderObjProp();
    paint();
  };
  // A DIMENSION'S OWN TEXT SIZE and its hand-put spot (jb, 30 Nov 2026).
  // The sizes stepped through; 1 carries no key (drawing-format).
  const DIM_TEXT_SIZES = Object.freeze([0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 1.75, 2, 2.5, 3]);
  const dimensionTextSizeOf = dim => window.DraftRender2D.dimensionTextSize2D(dim);
  const writeDimensionText = (list, change) => {
    const edits = list.map(dim => ({ item: dim, before: { ...dim } }));
    list.forEach(change);
    undoStack.push({ kind: 'props', edits });
    markDirty();
    showSelectionProps();
    renderObjProp();
    paint();
  };
  const DIMENSION_UNIT_CHIPS = Object.freeze([
    { id: 'imperial', label: 'IMPERIAL' },
    { id: 'metric', label: 'METRIC' },
    { id: 'both', label: 'IMPERIAL / METRIC' },
  ]);
  // "DEFAULT nearest 1" rounding DOWN" (jb): what ROUND puts on.
  const DIMENSION_ROUND_DEFAULT = Object.freeze({ size: 'inch', way: 'down' });
  const DIMENSION_ROUND_SIZES = Object.freeze([
    { id: 'half', label: '1/2"' },
    { id: 'inch', label: '1"' },
    { id: 'six', label: '6"' },
    { id: 'foot', label: '1\'' },
  ]);
  const DIMENSION_ROUND_WAYS = Object.freeze([{ id: 'down', label: 'DOWN' }, { id: 'up', label: 'UP' }]);
  // `2'-0" TYP`: the longest start of it that reads as a length, and the
  // words after it. Null when it does not start with one.
  const lengthThenWords = text => {
    const parts = String(text || '').trim().split(/\s+/);
    for (let n = parts.length - 1; n > 0; n -= 1) {
      const read = readLength(parts.slice(0, n).join(' '));
      if (read.ok && read.inches > 0) return { inches: read.inches, words: parts.slice(n).join(' ').slice(0, 190) };
    }
    return null;
  };
  const dimensionInfo = dims => {
    const F = window.DraftFormatters;
    const box = document.createElement('div');
    dims.forEach(dim => {
      const row = document.createElement('div');
      row.dataset.propRow = 'measures';
      const ft = Math.hypot(dim.end.x - dim.start.x, dim.end.z - dim.start.z);
      row.textContent = `MEASURES ${F.formatDimension(ft, drawing?.units, dim.units)}`
        + (dim.auto ? ' \u00b7 AUTO' : ' \u00b7 HAND');
      // ROUNDED: what it reads said beside what it measures, so nobody takes
      // the round figure for the length.
      const reads = F.formatDimension(ft, drawing?.units, dim.units, dim.round);
      if (reads !== F.formatDimension(ft, drawing?.units, dim.units)) row.textContent += ` \u00b7 READS ${reads}`;
      box.append(row);
    });
    // TYPE THE FIGURE AND WHAT IT MEASURES MOVES (jb, 27 Nov 2026: "could
    // you allow the user to type in and change the dimension and move the
    // window to that new dimension. in the OBJ PROP"). One dimension only;
    // ENTER runs the same driveDimension the LENGTH box does, so the two
    // boxes can never disagree -- a window or door slides along its wall, its
    // own width resizes it, and anything else moves as the LENGTH box moves it.
    if (dims.length === 1) {
      const dim = dims[0];
      const ft = Math.hypot(dim.end.x - dim.start.x, dim.end.z - dim.start.z);
      const sTitle = document.createElement('div');
      sTitle.className = 'props-title';
      sTitle.textContent = 'SET TO';
      box.append(sTitle);
      const sRow = document.createElement('div');
      sRow.className = 'chip-row';
      const field = document.createElement('input');
      field.type = 'text';
      field.className = 'roof-field';
      field.dataset.dimSetTo = '';
      field.style.width = '8em';
      field.value = feetLabel(ft);
      field.title = 'Type a length (6, 6-0 1/2, 72", 1.83m) and press ENTER: the window, door or wall at one end moves to make it so';
      const go = () => {
        const parsed = readLength(field.value);
        if (!parsed.ok) {
          // A LENGTH AND WORDS (jb, 27 Dec 2026, 2'-0" TYP typed here): the
          // length sets it, when it is another one, and the words go on it.
          const split = lengthThenWords(field.value);
          if (!split) { sayOnStrip(`${parsed.error} For words alone, use WORDS below.`); return; }
          if (Math.abs(split.inches / 12 - ft) > 1 / 384 && !driveDimension(split.inches / 12, dim)) {
            field.value = feetLabel(ft);
            return;
          }
          setDimWords(dim, `<> ${split.words}`, planDimFigure(dim));
          showSelectionProps();
          renderObjProp();
          paint();
          return;
        }
        if (driveDimension(parsed.inches / 12, dim)) { showSelectionProps(); renderObjProp(); }
        else field.value = feetLabel(ft);
      };
      field.addEventListener('keydown', ev => {
        ev.stopPropagation();
        if (ev.key === 'Enter') { ev.preventDefault(); go(); }
        if (ev.key === 'Escape') { ev.preventDefault(); field.value = feetLabel(ft); field.blur(); }
      });
      const set = document.createElement('button');
      set.type = 'button';
      set.className = 'sel-chip';
      set.dataset.dimSetGo = '';
      set.textContent = 'SET';
      set.addEventListener('click', go);
      sRow.append(field, set);
      box.append(sRow);
      const sHint = document.createElement('div');
      sHint.className = 'sel-help';
      sHint.dataset.propRow = 'set-to-hint';
      sHint.textContent = 'THE WINDOW OR DOOR MOVES; THE WALL CORNER STAYS. WORDS AFTER THE LENGTH (2\'-0" TYP) GO ON THE DIMENSION';
      box.append(sHint);
    }
    const title = document.createElement('div');
    title.className = 'props-title';
    title.textContent = 'UNITS';
    box.append(title);
    const row = document.createElement('div');
    row.className = 'chip-row';
    // Several picked at once: a chip is lit only when every one agrees.
    const now = dims.every(d => (d.units || null) === (dims[0].units || null)) ? (dims[0].units || null) : undefined;
    DIMENSION_UNIT_CHIPS.forEach(choice => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sel-chip';
      b.dataset.dimUnits = choice.id;
      b.textContent = choice.label;
      const lit = now === choice.id;
      b.setAttribute('aria-pressed', String(lit));
      b.classList.toggle('lit', lit);
      b.title = lit ? 'Press again to follow the drawing\'s IMPERIAL / METRIC switch' : '';
      b.addEventListener('click', () => writeDimensionUnits(dims, lit ? null : choice.id));
      row.append(b);
    });
    box.append(row);
    const hint = document.createElement('div');
    hint.className = 'sel-help';
    hint.dataset.propRow = 'units-hint';
    hint.textContent = now === null ? `NOTHING LIT: FOLLOWS THE DRAWING (${drawing?.units === 'metric' ? 'METRIC' : 'IMPERIAL'})`
      : now === 'both' ? 'BOTH FIGURES ON ONE LINE' : now === undefined ? 'THE PICKED DIMENSIONS DIFFER' : 'THIS DIMENSION ONLY';
    box.append(hint);
    // ROUND: off reads as measured; pressed, the figure goes to the 1" DOWN,
    // and the size and the way are picked beside it (jb, 24 Dec 2026).
    const rTitle = document.createElement('div');
    rTitle.className = 'props-title';
    rTitle.textContent = 'ROUND';
    box.append(rTitle);
    const rounds = dims.map(dimensionRoundOf);
    const allMetric = dims.every(d => (d.units || (drawing?.units === 'metric' ? 'metric' : 'imperial')) === 'metric');
    const roundChip = (key, id, label, lit, title, next) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sel-chip';
      b.dataset[key] = id;
      b.textContent = label;
      b.setAttribute('aria-pressed', String(lit));
      b.classList.toggle('lit', lit);
      b.disabled = allMetric;
      b.title = title;
      b.addEventListener('click', () => writeDimensionRound(dims, next));
      return b;
    };
    const roundOn = rounds.every(Boolean);
    const rRow = document.createElement('div');
    rRow.className = 'chip-row';
    rRow.dataset.propRow = 'round';
    rRow.append(roundChip('dimRound', '', 'ROUND', roundOn,
      roundOn ? 'Press again to read as measured' : 'Round the figure to the 1" DOWN; the line stays where it is',
      was => (roundOn ? null : (was || DIMENSION_ROUND_DEFAULT))));
    DIMENSION_ROUND_SIZES.forEach(c => rRow.append(roundChip('dimRoundSize', c.id, c.label,
      rounds.every(r => r?.size === c.id), `Round to the ${c.label}`,
      was => ({ ...(was || DIMENSION_ROUND_DEFAULT), size: c.id }))));
    box.append(rRow);
    const wayRow = document.createElement('div');
    wayRow.className = 'chip-row';
    wayRow.dataset.propRow = 'round-way';
    DIMENSION_ROUND_WAYS.forEach(c => wayRow.append(roundChip('dimRoundWay', c.id, c.label,
      rounds.every(r => r?.way === c.id), `Round ${c.label}`,
      was => ({ ...(was || DIMENSION_ROUND_DEFAULT), way: c.id }))));
    box.append(wayRow);
    const rHint = document.createElement('div');
    rHint.className = 'sel-help';
    rHint.dataset.propRow = 'round-hint';
    rHint.textContent = allMetric ? 'FEET AND INCHES ONLY: METRES READ AS MEASURED'
      : dims.some(d => (d.round || null) !== (dims[0].round || null)) ? 'THE PICKED DIMENSIONS DIFFER'
        : roundOn ? 'THE FIGURE ONLY: NOTHING MOVES' : 'NOTHING LIT: READS AS MEASURED';
    box.append(rHint);
    // DIVIDE: [-] N [+] with the number typed or stepped.
    const dTitle = document.createElement('div');
    dTitle.className = 'props-title';
    dTitle.textContent = 'DIVIDE';
    box.append(dTitle);
    const dRow = document.createElement('div');
    dRow.className = 'chip-row';
    dRow.dataset.propRow = 'divide';
    const pieces = dims.every(d => dimensionDivideOf(d) === dimensionDivideOf(dims[0])) ? dimensionDivideOf(dims[0]) : null;
    const step = by => writeDimensionDivide(dims, (pieces ?? 2) + by);
    const less = document.createElement('button');
    less.type = 'button'; less.className = 'sel-chip'; less.dataset.dimDivideStep = '-1'; less.textContent = '−';
    less.disabled = (pieces ?? 2) <= 1;
    less.addEventListener('click', () => step(-1));
    const field = document.createElement('input');
    field.type = 'number'; field.className = 'roof-field'; field.dataset.dimDivide = ''; field.style.width = '4.5em';
    field.min = '1'; field.max = String(DIMENSION_DIVIDE_MAX); field.step = '1';
    field.value = pieces == null ? '' : String(pieces);
    field.placeholder = pieces == null ? 'DIFFER' : '';
    field.title = 'PIECES: the snaps stand at the equal divisions (2 = one midpoint snap, 1 = none)';
    field.addEventListener('change', () => {
      const raw = Number(field.value);
      if (!Number.isInteger(raw) || raw < 1 || raw > DIMENSION_DIVIDE_MAX) { field.value = pieces == null ? '' : String(pieces); return; }
      writeDimensionDivide(dims, raw);
    });
    const more = document.createElement('button');
    more.type = 'button'; more.className = 'sel-chip'; more.dataset.dimDivideStep = '1'; more.textContent = '+';
    more.disabled = (pieces ?? 2) >= DIMENSION_DIVIDE_MAX;
    more.addEventListener('click', () => step(1));
    dRow.append(less, field, more);
    box.append(dRow);
    const dHint = document.createElement('div');
    dHint.className = 'sel-help';
    dHint.dataset.propRow = 'divide-hint';
    dHint.textContent = pieces == null ? 'THE PICKED DIMENSIONS DIFFER'
      : pieces === 1 ? 'NO SNAP ALONG THIS DIMENSION'
        : pieces === 2 ? 'ONE MIDPOINT SNAP: THE CENTRELINE' : `${pieces} EQUAL PIECES: ${pieces - 1} SNAPS ALONG IT`;
    box.append(dHint);
    // TEXT: its size [-] N% [+], and TEXT BACK to its own spot on the line
    // (jb, 30 Nov 2026: "click on dim text that is in a bad spot and move
    // the text ... maybe change text scale in OBJ PROP").
    const tTitle = document.createElement('div');
    tTitle.className = 'props-title';
    tTitle.textContent = 'TEXT';
    box.append(tTitle);
    const tRow = document.createElement('div');
    tRow.className = 'chip-row';
    tRow.dataset.propRow = 'dim-text';
    const sizeNow = dims.every(d => dimensionTextSizeOf(d) === dimensionTextSizeOf(dims[0])) ? dimensionTextSizeOf(dims[0]) : null;
    const sizeStep = by => {
      const at = DIM_TEXT_SIZES.indexOf(sizeNow ?? 1);
      const i = Math.min(DIM_TEXT_SIZES.length - 1, Math.max(0, (at < 0 ? DIM_TEXT_SIZES.indexOf(1) : at) + by));
      writeDimensionText(dims, dim => { if (DIM_TEXT_SIZES[i] === 1) delete dim.textSize; else dim.textSize = DIM_TEXT_SIZES[i]; });
    };
    const tLess = document.createElement('button');
    tLess.type = 'button'; tLess.className = 'sel-chip'; tLess.dataset.dimTextSize = '-1'; tLess.textContent = '−';
    tLess.title = 'Smaller text';
    tLess.disabled = sizeNow != null && sizeNow <= DIM_TEXT_SIZES[0];
    tLess.addEventListener('click', () => sizeStep(-1));
    const tShow = document.createElement('span');
    tShow.className = 'sel-help';
    tShow.dataset.dimTextSizeShown = '';
    tShow.textContent = sizeNow == null ? 'DIFFER' : `${Math.round(sizeNow * 100)}%`;
    tShow.style.minWidth = '3.5em';
    tShow.style.textAlign = 'center';
    const tMore = document.createElement('button');
    tMore.type = 'button'; tMore.className = 'sel-chip'; tMore.dataset.dimTextSize = '1'; tMore.textContent = '+';
    tMore.title = 'Bigger text';
    tMore.disabled = sizeNow != null && sizeNow >= DIM_TEXT_SIZES[DIM_TEXT_SIZES.length - 1];
    tMore.addEventListener('click', () => sizeStep(1));
    const anyMoved = dims.some(d => d.textAt);
    const back = document.createElement('button');
    back.type = 'button'; back.className = 'sel-chip'; back.dataset.dimTextBack = ''; back.textContent = 'TEXT BACK';
    back.title = 'Put the text back on its line, where the dimension puts it by itself';
    back.disabled = !anyMoved;
    back.addEventListener('click', () => writeDimensionText(dims, dim => { delete dim.textAt; }));
    tRow.append(tLess, tShow, tMore, back);
    box.append(tRow);
    const tHint = document.createElement('div');
    tHint.className = 'sel-help';
    tHint.dataset.propRow = 'dim-text-hint';
    tHint.textContent = anyMoved ? 'MOVED BY HAND: DRAG THE TEXT AGAIN, OR TEXT BACK'
      : 'DRAG THE TEXT TO MOVE IT; A LEADER JOINS IT TO ITS LINE';
    box.append(tHint);
    box.append(dimPartRows(dims, change => writeDimensionText(dims, change)));
    // ITS WORDS (jb, 13 Dec 2026): typed by double-clicking the figure;
    // MEASURED FIGURE takes them off again.
    const anyWords = dims.some(d => typeof d.text === 'string' && d.text.trim());
    // ONE DIMENSION PICKED: its words typed right here too (jb, 14 Dec 2026),
    // the same as the double-click box -- a plain length still drives it.
    if (dims.length === 1) {
      const dim = dims[0];
      const wTitle = document.createElement('div');
      wTitle.className = 'props-title';
      wTitle.textContent = 'WORDS';
      box.append(wTitle);
      const figure = planDimFigure(dim);
      box.append(dimWordsField({ figure, template: dim.text, key: 'dim', apply: (value, template) => {
        if (!(drawing.dimensions || []).includes(dim)) return;
        if (template && !template.includes('<>')) {
          const parsed = readLength(value);
          if (parsed.ok) { driveDimension(parsed.inches / 12, dim); return; }
        }
        setDimWords(dim, template, figure);
        showSelectionProps();
        renderObjProp();
        paint();
      } }));
    }
    const wRow = document.createElement('div');
    wRow.className = 'chip-row';
    wRow.dataset.propRow = 'dim-words';
    const plain = document.createElement('button');
    plain.type = 'button'; plain.className = 'sel-chip'; plain.dataset.dimWordsOff = ''; plain.textContent = 'MEASURED FIGURE';
    plain.title = 'Take the typed words off: the dimension reads its measured figure';
    plain.disabled = !anyWords;
    plain.addEventListener('click', () => writeDimensionText(dims.filter(d => 'text' in d), dim => { delete dim.text; }));
    wRow.append(plain);
    box.append(wRow);
    const wHint = document.createElement('div');
    wHint.className = 'sel-help';
    wHint.dataset.propRow = 'dim-words-hint';
    wHint.textContent = anyWords ? 'WORDS TYPED ON IT: DOUBLE-CLICK THE FIGURE TO CHANGE THEM'
      : 'TYPE WORDS AFTER THE FIGURE ABOVE, OR DOUBLE-CLICK THE FIGURE (1\'-0" HEEL)';
    box.append(wHint);
    return { title: dims.length > 1 ? 'DIMENSIONS' : 'DIMENSION', node: box };
  };
  // EVERY WRITE TO THE PROPERTIES BOX rebuilds the window's copy, so a size
  // changed in either shows in both, and the tool going down takes it away.
  window.ModelProps.onChange(() => renderObjProp());
  const setObjOpen = on => {
    if (!objTab || !objWin) return;
    objOpen = !!on;
    objWin.hidden = !objOpen;
    objTab.setAttribute('aria-expanded', String(objOpen));
    objTab.textContent = `OBJ / PROP ${objOpen ? '\u25B4' : '\u25BE'}`;
    seatObjProp();
    renderObjProp();
  };
  if (objTab) {
    objTab.hidden = false;
    objTab.textContent = 'OBJ / PROP \u25BE';
    objTab.addEventListener('click', () => setObjOpen(!objOpen));
    window.addEventListener('resize', seatObjProp);
    seatObjProp();
  }
  // A CLICK ON A FIXTURE OPENS IT; anything else leaves the window as it is,
  // saying what to pick.
  selectionWatchers.push(() => {
    if ((objPieces().length || objStair()) && !objOpen) { setObjOpen(true); return; }
    renderObjProp();
  });

  // ── THE ROOF PANEL ────────────────────────────────────────────────────────
  //
  // The second way into this slot. COLUMN and BEAM above fill it from the
  // SELECTION -- they are properties OF a placed thing. ROOF's overhang and
  // pitch are properties of the NEXT roof, so they hang off the armed tool
  // and have to exist before anything is placed.
  //
  // The four presets are the order's, and they are feet because the record is
  // (drawing-format.js clamps overhang to 0..ROOF_OVERHANG_MAX_FT, ten feet
  // since North Point's 8' eave). The free entry is
  // the same range; a value outside it is not silently clamped here, because
  // a box that swallows 9 and shows 6 teaches the drafter that 9 was taken.
  const ROOF_OVERHANGS = [['0.5', "6\""], ['1', "1'"], ['1.5', "1'-6\""], ['2', "2'"]];
  let roofPanelUp = false;

  // A PLAIN NUMBER, not a foot-and-inch length. The roof's overhang and
  // pitch use it, and so does a floor's slope -- a slope is a RATIO, and
  // putting "1/4" through the architectural parser would read it as a
  // quarter of a FOOT.
  //
  // IT KEEPS data-roof-field, which is now a small lie about its name and a
  // deliberate one: two specs drive the roof's pitch through that attribute,
  // and renaming it to buy a tidier word would be changing a hook that works
  // in order to fix a comment. The name is what moved.
  //
  // { fractions: true } FOR THE INCH BOXES (jb, 22 Nov 2026: 4-5/8 typed in
  // DECK DROP IN was refused -- a number box takes no slash). A text box
  // then, read by DraftFormatters.parseInches (4, 4.625, 5/8, 4 5/8, 4-5/8,
  // 4-5/8") and shown back as 4 5/8. Decimals still go in as before.
  // The GROUND's DIRT box (model/24) is this box.
  window.ModelGroundNumberField = (...args) => numberField(...args);
  const numberField = (label, value, min, max, step, commit, opts = {}) => {
    const row = document.createElement('div');
    row.dataset.propRow = label.toLowerCase();
    const name = document.createElement('div');
    name.className = 'props-title';
    name.textContent = label;
    const input = document.createElement('input');
    const FMT = window.DraftFormatters;
    const fractions = opts.fractions === true && FMT && FMT.parseInches;
    input.className = 'roof-field';
    input.dataset.roofField = label.toLowerCase();
    if (fractions) {
      input.type = 'text';
      input.inputMode = 'decimal';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.dataset.fractions = '';
    } else {
      input.type = 'number';
      input.min = String(min); input.max = String(max); input.step = String(step);
    }
    const shown = v => {
      if (!fractions || v === '') return String(v);
      const n = Number(v);
      return Number.isFinite(n) ? FMT.formatInchesOnly(n).replace(/"$/, '') : String(v);
    };
    input.value = shown(value);
    const read = () => {
      if (!fractions) return Number(input.value);
      const parsed = FMT.parseInches(input.value);
      return parsed.ok ? parsed.inches : NaN;
    };
    const apply = () => {
      const raw = read();
      // REFUSE, DO NOT ROUND. Number('') is 0 and a blank box would otherwise
      // read as a zero overhang -- a roof cut flush to the wall, which is a
      // drawing nobody asked for and no message would explain.
      if (!Number.isFinite(raw) || raw < min || raw > max) {
        input.value = shown(commit(null));
        return;
      }
      input.value = shown(commit(raw));
    };
    input.addEventListener('change', apply);
    row.append(name, input);
    return row;
  };

  const showRoofProps = () => {
    const P = window.ModelProps;
    if (!P) return;
    const box = document.createElement('div');

    box.append(propRow('OVERHANG', ROOF_OVERHANGS, String(roofOverhangFt), id => {
      roofOverhangFt = Number(id);
      showRoofProps();
    }));
    box.append(numberField('OVERHANG FT', roofOverhangFt, 0,
      window.DraftDrawingFormat.ROOF_OVERHANG_MAX_FT, 0.25, v => {
      if (v !== null) roofOverhangFt = v;
      showRoofProps();
      return roofOverhangFt;
    }));
    box.append(numberField('PITCH', roofPitch, 0, 24, 1, v => {
      if (v !== null) roofPitch = v;
      showRoofProps();
      return roofPitch;
    }));

    // READ, NOT SET. The heel is fascia + rise and the drafter cannot type it
    // here: it has no field in the roof record at all, so a typed one would
    // have nowhere to go.
    const heel = document.createElement('div');
    heel.className = 'props-title';
    heel.dataset.roofHeel = '';
    heel.textContent = `HEEL ${window.DraftFormatters.formatArchitecturalInches(roofHeelIn())}`
      + ` (FASCIA ${window.DraftFormatters.formatArchitecturalInches(ROOF_FASCIA_IN)})`;
    box.append(heel);

    const build = document.createElement('button');
    build.type = 'button';
    build.className = 'sel-chip';
    build.dataset.roofBuild = '';
    build.textContent = 'BUILD FROM FOOTPRINT';
    // DISABLED, NOT HIDDEN -- the same rule the tool keys follow. A button
    // that vanishes when the level has no outline teaches the drafter that
    // ROOF does nothing here; one that is greyed says what is missing.
    const source = roofSourceOutline();
    build.disabled = !source;
    build.title = source
      ? 'Cut a roof from this level’s outline, offset by the overhang.'
      : 'No outline on this level yet — draw one first.';
    build.addEventListener('click', () => {
      if (buildRoofFromFootprint()) showRoofProps();
    });
    box.append(build);

    P.set('ROOF', box);
    roofPanelUp = true;
  };

  // ── THE DIMENSION PANEL: AUTO DIMS ──────────────────────────────────────
  //
  // Movie, 19 Sep: "we will need to get the autodimensioning from the
  // model.dc.html too". The bone press dimensions what it builds; this is the
  // other half -- the drafter asking for strings around what is already on the
  // sheet, which is MODEL.dc.html's own AUTO DIMS button in the DIMENSION
  // panel (:1387).
  //
  // AND IT SAYS WHAT THE TOOL CANNOT DO YET. Arming DIMENSION on this page
  // draws nothing: the gesture is not built. A panel offering only AUTO DIMS,
  // with no word about the rest, would leave a drafter pressing the canvas and
  // concluding the page is broken -- so the note says which half is here.
  let dimensionPanelUp = false;

  const pressAutoDims = () => {
    if (!drawing) return;
    const levelId = activeLevelId();
    // A LEVEL WITH NO LAYER VIEWS -- the ROOF -- files its strings under
    // 'plan', which is where the build puts them. Filed under no view, a
    // press stacked a second set over the build's instead of replacing it
    // (Movie's roof plan, 11 Oct: old per-roof strings under the new rows).
    const view = activeViewId() || 'plan';
    // WHERE THE STRINGS GO IS WHERE THE DRAFTER IS STANDING, which is the old
    // page's rule too -- it dims the active level and its active layer view.
    const result = placeAutoDims(levelId, view);
    if (result === -1) {
      sayOnStrip('AUTO DIMS needs walls or an outline with some size on this '
        + 'level first.');
      return;
    }
    const { placed, removed } = result;
    // NOTHING PLACED IS NOT NOTHING DONE. A re-run over a level whose strings
    // were already there sweeps and re-lays them, so the step is pushed on the
    // strength of either list -- an undo that skipped because `placed` was
    // empty would strand a sweep with no way back.
    if (placed.length || removed.length) {
      undoStack.push({
        kind: 'built',
        walls: [],
        outlines: [],
        list: null,
        items: placed.map(item => ({ list: drawing.dimensions, item })),
        restored: removed.length
          ? [{ list: drawing.dimensions, items: removed }] : [],
      });
      markDirty();
    }
    // THE LEVEL IS NAMED, because the strings land on the level the drafter is
    // standing on and he may well be looking at another one -- and it is named
    // the way every other reader of a level names it, through levelLabel.
    const level = (drawing.levels || [])
      .find(entry => Number(entry.id) === levelId);
    sayOnStrip(`AUTO DIMS placed ${placed.length} dimensions on `
      + `${levelLabel(levelId, level && level.name)} — re-run after edits to `
      + 'refresh them.');
    buildChrome();
    paint();
  };

  const showDimensionProps = () => {
    const P = window.ModelProps;
    if (!P) return;
    const box = document.createElement('div');

    const row = document.createElement('div');
    row.className = 'chip-row';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sel-chip';
    btn.dataset.autoDims = '';
    btn.textContent = 'AUTO DIMS';
    btn.addEventListener('click', pressAutoDims);
    row.append(btn);

    const note = document.createElement('div');
    note.className = 'props-title';
    note.dataset.dimensionNote = '';
    note.textContent = 'AUTO DIMS STRINGS THE ACTIVE LEVEL. BY HAND: CLICK POINTS, '
      + 'OR AIM AND PRESS R + A LENGTH FOR THE NEXT ONE; '
      + 'ENTER OR DOUBLE-CLICK ENDS THE STRING, THEN CLICK WHERE IT GOES.';

    // HORIZ / VERT / DIAG (Movie, 17 Oct: "D command ... VERT or HORIZ ...
    // DIAG"), the same three on the pop-up beside the sheet.
    const modes = document.createElement('div');
    modes.className = 'chip-row';
    modes.dataset.dimModes = '';
    DIM_MODES.forEach(([id, label]) => modes.append(dimModeButton(id, label)));

    box.append(modes, row, note);
    P.set('DIMENSION', box);
    dimensionPanelUp = true;
    syncDimModes();
  };

  // ── DIMENSIONS BY HAND (Movie, 17-18 Oct) ──────────────────────────────
  //
  // "i need to make the NORMAL style dimension ... D command ... VERT or
  // HORIZ ... DIAG" -- "aloow the user to make a line of dimensions and then
  // press enter or double click to end the string and the next click will
  // position the dimensions". Points are pressed one after another, snapped
  // the way a wall's are (a node, the cross lines, a corner); ENTER or a
  // double-click ends the string; the next press says how far off the points
  // the string stands. HORIZ measures across, VERT up and down, DIAG along
  // the first point to the last -- or along the locked ANGLE.
  //
  // THEY LOOK LIKE THE AUTO DIMS ("same as the autodims look"): the same
  // records, the same painter, on their own layer, A-DIMS-HAND, auto false --
  // so AUTO DIMS never sweeps them and the two switch apart.
  const DIM_MODES = [['h', 'HORIZ'], ['v', 'VERT'], ['d', 'DIAG']];
  const DIM_HAND_LAYER = 'A-DIMS-HAND';
  let dimMode = 'h';
  let dimPoints = [];
  let dimPlacing = false;
  const dimModeButton = (id, label) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sel-chip';
    btn.dataset.dimMode = id;
    btn.textContent = label;
    btn.addEventListener('click', () => { dimMode = id; syncDimModes(); paint(); });
    return btn;
  };
  const syncDimModes = () => {
    document.querySelectorAll('[data-dim-mode]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.dimMode === dimMode));
      btn.classList.toggle('lit', btn.dataset.dimMode === dimMode);
    });
  };
  // THE POP-UP: the three modes over the sheet while the tool is up, so the
  // drafter need not go back to PROPERTIES between strings.
  let dimPop = null;
  const syncDimPop = () => {
    // ON A VIEW TOO (jb, 14 Nov 2026): HORIZ / VERT / DIAG measure there.
    const up = activeTool === 'dimension';
    if (up && !dimPop) {
      dimPop = document.createElement('div');
      dimPop.id = 'dim-pop';
      dimPop.dataset.dimPop = '';
      DIM_MODES.forEach(([id, label]) => dimPop.append(dimModeButton(id, label)));
      canvas.parentElement.append(dimPop);
    }
    if (dimPop) dimPop.hidden = !up;
    if (up) syncDimModes();
  };
  // A point as the string takes it: on a node, on a cross line, on a corner,
  // or where it was pressed. TOY has no SNAP or TRACK; its corners still take.
  // THE DOT IN THE MIDDLE OF A DOOR OR WINDOW IS A DIMENSION POINT (Movie,
  // 20 Oct: "can you make that round dot in the middle SNAPABLE point ORANGE
  // for the dimensions to link onto and if i move that can the dimension
  // move with it"). Its centre on the wall's centreline -- `offset` is the
  // centre's distance from the host wall's start -- and it beats every other
  // catch in its reach, because the drafter aimed at it.
  const openingCentre = opening => {
    const wall = opening && (drawing?.walls || []).find(w => String(w.id) === String(opening.wallId));
    if (!wall?.start || !wall?.end) return null;
    const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
    if (!(len > 1e-9) || !Number.isFinite(Number(opening.offset))) return null;
    const t = Number(opening.offset) / len;
    return { x: wall.start.x + (wall.end.x - wall.start.x) * t, z: wall.start.z + (wall.end.z - wall.start.z) * t };
  };
  // THE WALLS WHOSE DOORS AND WINDOWS THIS PLAN DRAWS (jb, 3 Dec 2026:
  // "trying to SNAP the dim point to the window but no snap showing up" --
  // a window in the foundation wall, on the BASEMENT plan). The level's own
  // walls were the only ones asked, so a window the plan draws in a wall
  // from another view -- the foundation walls BASEMENT shows (model/01
  // openingWallsHere), a lit BG layer's walls -- took no dimension and lit
  // nothing. Every wall the plan draws an opening in is asked now, each once.
  const dimOpeningWalls = () => {
    const out = openingWallsHere();
    const seen = new Set(out.map(w => String(w.id)));
    bgWalls().forEach(w => {
      if (!w || seen.has(String(w.id))) return;
      seen.add(String(w.id));
      out.push(w);
    });
    return out;
  };
  const dimOpenings = () => openingsOn(dimOpeningWalls(), true)
    .filter(({ opening }) => (drawing?.fenestrations || []).includes(opening));
  // AND ITS JAMBS: where each side of the opening meets each face of the wall
  // -- the four corners a drafter dimensions a window or door to. Worked out
  // with no paint pad, so the point is on the face itself.
  const openingJambCorners = (opening, wall) => {
    const G = window.DraftGeometry2D;
    if (!G?.openingGeometry || !opening || !wall?.start || !wall?.end) return [];
    const geo = G.openingGeometry(opening, wall, { walls: openingHostSiblings(wall), thicknessFt: openingThicknessFt(), padFt: 0 });
    return geo?.corners || [];
  };
  const openingCentreAt = at => {
    if (!at) return null;
    const r = reachFt(NODE_REACH);
    let best = null;
    dimOpenings().forEach(({ opening }) => {
      const c = openingCentre(opening);
      const d = c && Math.hypot(c.x - at.x, c.z - at.z);
      if (c && d <= r && (!best || d < best.d)) best = { d, c, opening };
    });
    return best;
  };
  // The nearest jamb corner in a corner's reach, with the opening it is of.
  const openingJambAt = at => {
    if (!at) return null;
    const r = reachFt(CORNER_REACH);
    const byId = new Map((drawing?.walls || []).map(w => [String(w.id), w]));
    let best = null;
    dimOpenings().forEach(({ opening }) => {
      openingJambCorners(opening, byId.get(String(opening.wallId))).forEach((c, jamb) => {
        const d = Math.hypot(c.x - at.x, c.z - at.z);
        if (d <= r && (!best || d < best.d)) best = { d, c: { x: c.x, z: c.z }, opening, jamb };
      });
    });
    return best;
  };
  const dimPoint = at => {
    const ref = refPoint(at);
    if (ref) return { x: ref.x, z: ref.z };
    const dot = openingCentreAt(at);
    if (dot) return { x: dot.c.x, z: dot.c.z, ref: { openingId: String(dot.opening.id), x: dot.c.x, z: dot.c.z } };
    const jamb = openingJambAt(at);
    if (jamb) {
      return { x: jamb.c.x, z: jamb.c.z,
        ref: { openingId: String(jamb.opening.id), jamb: jamb.jamb, x: jamb.c.x, z: jamb.c.z } };
    }
    const snap = drawSnap(at);
    const p = snap.pt || cornerSnap(at, []) || at;
    return { x: p.x, z: p.z, ...(snap.pt || cornerSnap(at, []) ? dimLinkAt(p) : {}) };
  };
  // ONE CLICK IN THE MIDDLE OF A WALL TAKES BOTH ITS FACES (Movie, 25 Oct:
  // "when the use DOUBLE CLICKS on a wall, the dimension will choose BOTH
  // sides of the wall and show the dimension between (usually 3 1/2" or
  // 5 1/2")" -- then "how about if the user clicks in the middle of a wall it
  // does that ... one click not 2"). Inside the wall's body and clear of both
  // faces by a few pixels; a node, a corner or an opening's dot near the
  // click still wins, and a click on a face is that face alone. The two
  // points stand straight across the wall from the click.
  const DIM_FACE_CLEAR_PX = 3;
  const dimWallFacesAt = at => {
    if (refPoint(at) || openingCentreAt(at) || openingJambAt(at) || cornerSnap(at, [])) return null;
    const TE = window.DraftTrimExtend;
    if (!TE) return null;
    const clear = DIM_FACE_CLEAR_PX / view.scale;
    const thick = openingThicknessFt();
    for (const w of walls()) {
      if (!w.start || !w.end) continue;
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z;
      const len = Math.hypot(dx, dz);
      if (len < 1e-6) continue;
      const t = ((at.x - w.start.x) * dx + (at.z - w.start.z) * dz) / (len * len);
      if (t <= 0 || t >= 1) continue;
      const across = ((at.x - w.start.x) * -dz + (at.z - w.start.z) * dx) / len;
      const [lo, hi] = TE.faceOffsets(w, thick(w));
      if (!(across > lo + clear && across < hi - clear)) continue;
      const base = { x: w.start.x + dx * t, z: w.start.z + dz * t };
      const nx = -dz / len, nz = dx / len;
      // TIED TO THE WALL (Movie, 25 Oct: "when the WALL is selected in the
      // middle and both sides dimensioned can those dimensions 'STICK to the
      // wall"): both points remember the wall's start node, and followDimLinks
      // carries them along the string as that node moves -- a wall dragged
      // across takes its thickness dimension with it.
      const ref = { wallId: String(w.id), end: 'start', x: w.start.x, z: w.start.z };
      return { wall: w, thicknessFt: hi - lo,
        points: [{ x: base.x + nx * lo, z: base.z + nz * lo, ref: { ...ref } },
          { x: base.x + nx * hi, z: base.z + nz * hi, ref: { ...ref } }] };
    }
    return null;
  };
  // ── A HAND DIMENSION STAYS ON ITS NODE (Movie, 18 Oct: "i moved thenode
  // but the dim didn't follow the node it should be linked too") ──────────
  //
  // A point that landed on a node remembers the wall corner it is nearest
  // (the node itself, or a face corner of it): which wall, which end, and
  // where that corner stood. Each paint, a corner that has moved carries the
  // dimension's end with it ALONG the dimension's own run -- a HORIZ string
  // takes the corner's x and keeps its row, so a string never tilts. An UNDO
  // of the move puts the corner back and the end follows back.
  //
  // AND NOT ONLY A WALL'S (Movie, 9 Nov: "i'd also like the dimension to
  // move when the node they are connected to moves ... if that item is
  // MOVED the dimension should move and re-number to the new measurement").
  // Every node the snap offers is a corner a dimension can hold: a line's
  // ends, a lot's, floor's, roof's or shape's corners, a beam's ends and a
  // column's point, as well as a wall's corners and an opening's dot. The
  // ref says which kind, which item and which corner: `{ wallId, end }` and
  // `{ openingId }` as before, and `{ kind, id, end }` for the rest, where
  // `end` is 'start' or 'end' for a run, 'point' for a column, and the
  // corner's index for a loop.
  //
  // THE WHOLE ITEM MOVED TAKES THE WHOLE DIMENSION: when both ends ride and
  // both corners went the same way, the string goes with them and keeps its
  // standoff, which is what MOVE of a lot or a wall means. One corner moved
  // on its own slides its end along the run, as before.
  const DIM_LINK_FT = 1;
  // THE LISTS A REF CAN NAME, by kind, over the whole drawing: a dimension
  // follows its corner wherever the level switch is.
  const DIM_LINK_LISTS = { line: 'lines', outline: 'outlines', floor: 'floors', roof: 'roofs',
    shape: 'shapes', beam: 'beams', column: 'columns', hole: 'surfaceOpenings', fixture: 'fixtures' };
  // THE CORNERS ON THE LEVEL a point can take hold of, each with the ref
  // that names it -- only the level's own, as the snap offers them.
  const dimLinkTargets = () => {
    const out = [];
    const run = (kind, item) => ['start', 'end'].forEach(end => {
      const v = item[end];
      if (v) out.push({ v, ref: kind === 'wall' ? { wallId: String(item.id), end, x: v.x, z: v.z }
        : { kind, id: String(item.id), end, x: v.x, z: v.z } });
    });
    walls().forEach(w => run('wall', w));
    // ON THE CEILING PLAN, THE TOP FLOOR'S WALLS shown faded under it
    // (model/07 ceilingGhostWalls): a tray dimensioned off a wall moves
    // with the wall too.
    if (!walls().length) ceilingGhostWalls().forEach(w => run('wall', w));
    lines().forEach(l => { if (String(l.id || '')) run('line', l); });
    beams().forEach(b => run('beam', b));
    columns().forEach(c => { if (c.point) out.push({ v: c.point, ref: { kind: 'column', id: String(c.id), end: 'point', x: c.point.x, z: c.point.z } }); });
    const loop = (kind, item) => (item.points || []).forEach((p, i) => {
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z) && String(item.id || '')) {
        out.push({ v: p, ref: { kind, id: String(item.id), end: i, x: p.x, z: p.z } });
      }
    });
    floors().forEach(f => loop('floor', f));
    roofs().forEach(r => loop('roof', r));
    outlines().forEach(o => loop('outline', o));
    shapes().forEach(s => loop('shape', s));
    // A FLOOR OPENING'S CORNERS (jb, 2 Dec 2026), the ones this layout picks.
    pickHolesShown().forEach(h => loop('hole', h));
    // A TRAY'S OR A VAULT'S CORNERS where this plan draws them, and a
    // DROP EDGES band's (jb, 14 Dec 2026; model/07 ceilingLoopsShown): the
    // tray's own shape on the CEILING plan, its band's corners numbered on
    // from CEILING_BAND_END.
    ceilingLoopsShown().forEach(c => {
      if (!c.ceilingOf) return;
      c.points.forEach((p, i) => out.push({ v: p,
        ref: { kind: 'shape', id: c.ceilingOf, end: c.ceilingEnd + i, x: p.x, z: p.z } }));
    });
    // A CABINET'S CORNERS AND ITS COUNTER'S (jb, 8 Dec 2026), so the
    // dimension follows the piece when it is slid along its wall.
    if (activeTool === 'dimension') fixtureDimCorners().forEach(c => {
      if (c.fixture && String(c.fixture.id || '') && Number.isInteger(c.end)) {
        out.push({ v: c, ref: { kind: 'fixture', id: String(c.fixture.id), end: c.end, x: c.x, z: c.z } });
      }
    });
    return out;
  };
  // A CABINET'S CORNER IS TAKEN ONLY WHERE THE POINT IS ON IT (jb, 8 Dec
  // 2026: "when i move the cabinet the dimension didn't move can we make it
  // locked on"): a point on the side wall's face, a foot from the counter's
  // end, took hold of the counter and would have been dragged by it.
  const DIM_LINK_ON_FT = 1 / 192;
  const dimLinkAt = (p, within = DIM_LINK_FT) => {
    let best = null;
    dimLinkTargets().forEach(({ v, ref }) => {
      const d = Math.hypot(v.x - p.x, v.z - p.z);
      if (ref.kind === 'fixture' && d > DIM_LINK_ON_FT) return;
      // AND A FLOOR OPENING'S, the same (jb, 16 Dec 2026: "sometimes the dims
      // don't stick to the floor hole nodes"): a press that missed the corner
      // and caught a cross line or an edge two inches off took hold of the
      // corner a foot away anyway, so the dimension rode the hole two inches
      // short of it. On the corner, or not held by it.
      if (ref.kind === 'hole' && d > DIM_LINK_ON_FT) return;
      if (d <= within && (!best || d < best.d)) best = { d, ref };
    });
    return best ? { ref: best.ref } : {};
  };
  // WHERE A REF'S CORNER STANDS NOW, or null when the item it named is gone.
  const dimRefPoint = (ref, maps) => {
    if (!ref) return null;
    if (ref.openingId != null && Number.isInteger(ref.jamb)) {
      const opening = maps.fen.get(String(ref.openingId));
      return openingJambCorners(opening, opening && maps.walls.get(String(opening.wallId)))[ref.jamb] || null;
    }
    if (ref.openingId != null) return openingCentre(maps.fen.get(String(ref.openingId)));
    if (ref.wallId != null) return maps.walls.get(String(ref.wallId))?.[ref.end] || null;
    const key = DIM_LINK_LISTS[ref.kind];
    if (!key) return null;
    const item = (drawing[key] || []).find(it => String(it.id) === String(ref.id));
    if (!item) return null;
    // A PIECE'S CORNER is worked out, not stored. A corner the piece no
    // longer has (its counter cut by a stove set in) holds where it was:
    // only the piece gone takes the dimension with it.
    if (ref.kind === 'fixture') return fixtureCornerAt(item, ref.end) || { x: ref.x, z: ref.z };
    if (ref.end === 'point') return item.point || null;
    // A TRAY'S BAND CORNER is worked out from the tray: a band no longer
    // there (the tray RAISED instead) holds the end where it was.
    if (ref.kind === 'shape' && Number.isInteger(ref.end) && ref.end >= CEILING_BAND_END) {
      const mark = (window.DraftGeometry2D?.ceilingMarksFor?.(drawing, CEILING_PLAN_LEVEL_ID) || [])
        .find(m => String(m.id) === String(item.id));
      return mark?.band?.[ref.end - CEILING_BAND_END] || { x: ref.x, z: ref.z };
    }
    if (Number.isInteger(ref.end)) return (item.points || [])[ref.end] || null;
    return item[ref.end] || null;
  };
  const dimRefMaps = () => ({
    walls: new Map((drawing.walls || []).map(w => [String(w.id), w])),
    fen: new Map((drawing.fenestrations || []).map(f => [String(f.id), f])),
  });
  var followDimLinks = () => {
    const list = drawing?.dimensions;
    if (!Array.isArray(list) || !list.some(d => d.startRef || d.endRef)) return;
    const maps = dimRefMaps();
    // An end on an opening's dot reads the dot where the opening now is --
    // every paint, so it follows the door while the door is being slid.
    list.forEach(dim => {
      const len = Math.hypot(dim.end.x - dim.start.x, dim.end.z - dim.start.z);
      if (!(len > 1e-9)) return;
      const u = { x: (dim.end.x - dim.start.x) / len, z: (dim.end.z - dim.start.z) / len };
      const ends = [['startRef', 'start'], ['endRef', 'end']].map(([key, at]) => {
        const ref = dim[key];
        const v = ref && dimRefPoint(ref, maps);
        if (!v) return null;
        const dx = v.x - ref.x, dz = v.z - ref.z;
        if (Math.abs(dx) < 1e-9 && Math.abs(dz) < 1e-9) return null;
        return { ref, at, dx, dz };
      }).filter(Boolean);
      if (!ends.length) return;
      const same = ends.length === 2 && dim.startRef && dim.endRef
        && Math.abs(ends[0].dx - ends[1].dx) < 1e-6 && Math.abs(ends[0].dz - ends[1].dz) < 1e-6;
      // A WALL TURNED SQUARE TO THE DIMENSION ON IT (the full audit, 25 Dec
      // 2026): slid along its old line, the two ends met, and a dimension of
      // no length has no line to come back along -- it stayed a dot, UNDO or
      // not. There the dimension turns with what it measures. Where the two
      // corners meet, it waits as it was until they part.
      if (!same) {
        const slid = at => { const e = ends.find(x => x.at === at); return e ? e.dx * u.x + e.dz * u.z : 0; };
        if (Math.abs(len + slid('end') - slid('start')) < 1e-6) {
          const a = dim.startRef, b = dim.endRef;
          if (!a || !b) return;
          const now = r => { const e = ends.find(x => x.ref === r); return { x: r.x + (e ? e.dx : 0), z: r.z + (e ? e.dz : 0) }; };
          const a1 = now(a), b1 = now(b);
          if (Math.hypot(b1.x - a1.x, b1.z - a1.z) < 1e-6 || Math.hypot(b.x - a.x, b.z - a.z) < 1e-6) return;
          const turn = Math.atan2(b1.z - a1.z, b1.x - a1.x) - Math.atan2(b.z - a.z, b.x - a.x);
          const c = Math.cos(turn), s = Math.sin(turn);
          [['start', a, a1], ['end', b, b1]].forEach(([at, was, is]) => {
            const ox = dim[at].x - was.x, oz = dim[at].z - was.z;
            dim[at] = { ...dim[at], x: is.x + ox * c - oz * s, z: is.z + ox * s + oz * c };
            was.x = is.x; was.z = is.z;
          });
          return;
        }
      }
      ends.forEach(({ ref, at, dx, dz }) => {
        const along = dx * u.x + dz * u.z;
        dim[at] = same
          ? { ...dim[at], x: dim[at].x + dx, z: dim[at].z + dz }
          : { ...dim[at], x: dim[at].x + u.x * along, z: dim[at].z + u.z * along };
        ref.x += dx; ref.z += dz;
      });
    });
  };
  // THE DIMENSIONS THAT MEASURED TO WHAT IS GONE (Movie, 9 Nov: "if the item
  // being dimensioned in deleted the dimensions should also disappear" --
  // "delete rather than set free, keep it clean"). After a DELETE, every hand
  // dimension with an end on an item the drawing no longer holds comes off
  // with it, in the same UNDO. Auto strings are the level's own and re-lay.
  var sweepDimsOfTheGone = () => {
    const list = drawing?.dimensions;
    if (!Array.isArray(list)) return [];
    const maps = dimRefMaps();
    const removed = [];
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const dim = list[i];
      if (dim.auto === true) continue;
      // BUT NOT FOR A CABINET (jb, 11 Dec 2026: "leave it in the same spot,
      // the user can delete if they don't want it"): an end held on a piece
      // that went stays where it was, frozen -- followDimLinks finds no
      // corner and leaves it -- and an UNDO that brings the piece back
      // takes hold of it again, since the ref still names it.
      const gone = [dim.startRef, dim.endRef].some(ref => ref && ref.kind !== 'fixture' && !dimRefPoint(ref, maps));
      if (!gone) continue;
      removed.push({ list, index: i, item: list[i] });
      list.splice(i, 1);
    }
    return removed;
  };
  // DIMENSIONS DRAWN BEFORE THEY COULD HOLD ON (the files already saved): a
  // hand dimension's end standing square off a corner takes hold of it when
  // the file opens, so the lot he dimensioned last week follows too. A hand
  // string stands off what it measures, so its end is not ON the corner: the
  // corner is square across from the end (within a sixteenth along the run)
  // on the side the string measures -- drawDimension2D stands the line off
  // to the LEFT of start -> end, and dimString turns each piece to put that
  // side away from the points, so what it measures is on the RIGHT. The
  // nearest such corner across is the one. Only where the end has no ref and
  // the corner is on the dimension's own level.
  var relinkDimLinks = () => {
    const list = drawing?.dimensions;
    if (!Array.isArray(list)) return 0;
    let linked = 0;
    const within = 1 / 192;   // a sixteenth of an inch along the run
    const byLevel = new Map();
    list.forEach(dim => {
      if (dim.auto === true || (dim.startRef && dim.endRef)) return;
      const key = `${dim.levelId}|${dim.view || 'plan'}`;
      if (!byLevel.has(key)) byLevel.set(key, []);
      byLevel.get(key).push(dim);
    });
    if (!byLevel.size) return 0;
    const same = item => Number(item.levelId);
    const near = (p, dim, targets) => {
      const len = Math.hypot(dim.end.x - dim.start.x, dim.end.z - dim.start.z);
      if (!(len > 1e-9)) return null;
      const u = { x: (dim.end.x - dim.start.x) / len, z: (dim.end.z - dim.start.z) / len };
      const right = { x: u.z, z: -u.x };
      let best = null;
      targets.forEach(({ v, ref }) => {
        const along = (v.x - p.x) * u.x + (v.z - p.z) * u.z;
        const across = (v.x - p.x) * right.x + (v.z - p.z) * right.z;
        if (Math.abs(along) > within || across < -within) return;
        if (!best || across < best.across) best = { across, ref };
      });
      return best ? best.ref : null;
    };
    byLevel.forEach((dims, key) => {
      const levelId = Number(key.split('|')[0]);
      const targets = [];
      const run = (kind, item) => ['start', 'end'].forEach(end => {
        const v = item[end];
        if (v) targets.push({ v, ref: kind === 'wall' ? { wallId: String(item.id), end, x: v.x, z: v.z }
          : { kind, id: String(item.id), end, x: v.x, z: v.z } });
      });
      const loop = (kind, item) => (item.points || []).forEach((p, i) => {
        if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) targets.push({ v: p, ref: { kind, id: String(item.id), end: i, x: p.x, z: p.z } });
      });
      (drawing.walls || []).filter(w => same(w) === levelId).forEach(w => run('wall', w));
      (drawing.lines || []).filter(l => same(l) === levelId && String(l.id || '')).forEach(l => run('line', l));
      (drawing.beams || []).filter(b => same(b) === levelId).forEach(b => run('beam', b));
      (drawing.columns || []).filter(c => same(c) === levelId && c.point).forEach(c =>
        targets.push({ v: c.point, ref: { kind: 'column', id: String(c.id), end: 'point', x: c.point.x, z: c.point.z } }));
      [['floor', 'floors'], ['roof', 'roofs'], ['outline', 'outlines'], ['shape', 'shapes']].forEach(([kind, lk]) =>
        (drawing[lk] || []).filter(it => same(it) === levelId && String(it.id || '')).forEach(it => loop(kind, it)));
      // AND THE CABINETS' CORNERS (jb, 8 Dec 2026): a dimension drawn to a
      // cabinet before it could hold one takes hold when the file opens.
      if ((key.split('|')[1] || 'plan') === 'plan') {
        fixtureCornersOnLevel(levelId).forEach(c => targets.push({ v: c,
          ref: { kind: 'fixture', id: String(c.fixture.id), end: c.end, x: c.x, z: c.z } }));
      }
      dims.forEach(dim => {
        [['startRef', 'start'], ['endRef', 'end']].forEach(([rk, at]) => {
          if (dim[rk] || !dim[at]) return;
          const ref = near(dim[at], dim, targets);
          if (ref) { dim[rk] = { ...ref }; linked += 1; }
        });
      });
    });
    return linked;
  };
  const dimDirection = points => {
    if (dimMode === 'h') return { x: 1, z: 0 };
    if (dimMode === 'v') return { x: 0, z: 1 };
    const lock = angleLockDeg();
    if (lock != null) return { x: Math.cos(lock * Math.PI / 180), z: -Math.sin(lock * Math.PI / 180) };
    const a = points[0], b = points[points.length - 1];
    const len = a && b ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
    return len > 1e-6 ? { x: (b.x - a.x) / len, z: (b.z - a.z) / len } : null;
  };
  // THE STRING, STANDING THROUGH `at`: every point carried square on to the
  // line through `at` along the string's direction, and a dimension between
  // each pair. drawDimension2D stands its line off to the LEFT of start ->
  // end, so each piece is turned to put that side away from what it
  // measures, where the ink belongs.
  const dimString = (points, at) => {
    const u = points.length >= 2 ? dimDirection(points) : null;
    if (!u || !at) return [];
    const n = { x: -u.z, z: u.x };
    const o = points[0];
    const off = (at.x - o.x) * n.x + (at.z - o.z) * n.z;
    // IN WHATEVER ORDER THEY WERE PRESSED (Movie, 20 Oct: "i'd like it if it
    // doesn't matter what order they are placed, the closest together ones
    // will create a dimention between"): the points are taken in order ALONG
    // the string, so each piece measures between neighbours.
    const q = points.map(p => {
      const along = (p.x - o.x) * u.x + (p.z - o.z) * u.z;
      return { x: o.x + u.x * along + n.x * off, z: o.z + u.z * along + n.z * off, from: p, along };
    }).sort((p1, p2) => p1.along - p2.along);
    const out = [];
    for (let i = 0; i + 1 < q.length; i += 1) {
      const a = q[i], b = q[i + 1];
      if (Math.hypot(b.x - a.x, b.z - a.z) < 0.01) continue;
      const left = { x: -(b.z - a.z), z: b.x - a.x };
      const away = (a.x - a.from.x + b.x - b.from.x) * left.x + (a.z - a.from.z + b.z - b.from.z) * left.z;
      const [s0, s1] = away < 0 ? [b, a] : [a, b];
      out.push({ start: { x: s0.x, y: 0, z: s0.z }, end: { x: s1.x, y: 0, z: s1.z },
        ...(s0.from.ref ? { startRef: { ...s0.from.ref } } : {}), ...(s1.from.ref ? { endRef: { ...s1.from.ref } } : {}) });
    }
    return out;
  };
  // ANOTHER LINE OF THE SAME POINTS, AND ANOTHER (Movie, 20 Oct: "after the
  // first line is placed can you also allow the user to place a SECOND line in
  // another position and another until the user double clicks the mouse,
  // enter key or keyboard (click again after the last one twice) to stop").
  // Placing stays up after each line; ENTER, a double-click, or a click on
  // the line just placed puts the string down. The pieces he does not want
  // on the outer lines he deletes like any dimension.
  let dimLastLine = null;
  const finishDimString = () => {
    const placed = dimLastLine?.count || 0;
    dimPoints = [];
    dimPlacing = false;
    dimLastLine = null;
    sayOnStrip(placed ? 'DIMENSION — done. Press the next string\'s first point.' : 'DIMENSION — press the first point.');
    paint();
    return true;
  };
  // AN UNDO OF THE LINE JUST PLACED -- or anything done after it -- ends the
  // lines: the string is over once its last line is no longer the last thing
  // done, and the next press starts a fresh one.
  const dimLinesStale = () => {
    if (!dimLastLine || undoStack[undoStack.length - 1] === dimLastLine.step) return false;
    dimPoints = []; dimPlacing = false; dimLastLine = null;
    return true;
  };
  const endDimString = () => {
    dimLinesStale();
    if (dimPoints.length < 2) {
      sayOnStrip('DIMENSION — press two points at least, then SPACE, ENTER or the right button.');
      return false;
    }
    dimPlacing = true;
    sayOnStrip(`DIMENSION — ${dimPoints.length - 1} to place: click where the string goes.`);
    return true;
  };
  // ── THE SEQUENCE, AS MOVIE SET IT OUT (24 Oct) ────────────────────────
  //
  // "first press "D" to start the dimensiong ... choose a point and beging
  // making a line of dimensions by clicking left click on each point, when
  // i press RIGHT mouse, SPACE or ENTER the points are finished and we move
  // onto the LINE placement, once the line is in a good place the user
  // presses LEFT click to place line, and again another LEFT click at
  // another line location,,, when wish to finish press RIGHT CLICK, SPACE or
  // ENTER. at any time if they user would like to abort the DIMensionsing
  // process press ESC key to exit out without placing dimension".
  //
  // So LEFT only ever adds -- a point, or a line -- and only RIGHT, SPACE or
  // ENTER moves the string on. The double-click that used to end it, and the
  // click on the line just placed that used to finish it, are gone: a
  // drafter clicking two points quickly, or laying a second line close to
  // the first, was being told he had finished. A click exactly where the last
  // line already stands lays nothing: that line is there.
  // ON THE LINE JUST PLACED: within 2 px of it, across the string.
  const dimOnLastLine = at => {
    if (!dimLastLine) return false;
    const u = dimDirection(dimPoints);
    const n = u ? { x: -u.z, z: u.x } : null;
    const off = n ? (at.x - dimLastLine.at.x) * n.x + (at.z - dimLastLine.at.z) * n.z : Infinity;
    return Math.abs(off) * view.scale < 2;
  };
  const dimPress = at => {
    dimLinesStale();
    if (dimPlacing) {
      // A CLICK ON THE LINE JUST PLACED puts the string down: the same spot,
      // twice, is how he says he is done.
      if (dimOnLastLine(at)) return;
      const pieces = dimString(dimPoints, at);
      if (!pieces.length) { sayOnStrip('DIMENSION — those points measure nothing that way.'); return; }
      const { levelId } = onActiveLevel();
      const viewId = activeViewId() || 'plan';
      if (!Array.isArray(drawing.dimensions)) drawing.dimensions = [];
      const made = pieces.map(piece => {
        const record = { id: newDimensionId(), start: piece.start, end: piece.end, levelId, view: viewId,
          layer: DIM_HAND_LAYER, auto: false,
          ...(piece.startRef ? { startRef: piece.startRef } : {}), ...(piece.endRef ? { endRef: piece.endRef } : {}) };
        drawing.dimensions.push(record);
        return record;
      });
      const step = { kind: 'built', walls: [], outlines: [], list: null,
        items: made.map(item => ({ list: drawing.dimensions, item })) };
      undoStack.push(step);
      dimLastLine = { at: { x: at.x, z: at.z }, made, step, when: Date.now(), count: (dimLastLine?.count || 0) + 1 };
      // A LINE PLACED IS A LINE SEEN (Movie, 24 Oct: "the LEFT CLICK to place
      // the dimension line isn't working still" -- it was placing them, with
      // HAND DIMS switched off, so each one went down out of sight). Placing
      // one puts HAND DIMS back on, and says so.
      const wasHidden = dimsHidden.hand;
      if (wasHidden) {
        dimsHidden = { ...dimsHidden, hand: false };
        try { localStorage.setItem('model.dimsHidden', JSON.stringify(dimsHidden)); } catch (e) {}
      }
      sayOnStrip(`DIMENSION — ${made.length} placed${wasHidden ? ' (HAND DIMS was off — turned back on so you can see them)' : ''}. Click again for another line of the same points, or SPACE, ENTER or the right button to finish.`);
      markDirty();
      paint();
      return;
    }
    const faces = dimWallFacesAt(at);
    if (faces) {
      dimPoints.push(...faces.points);
      sayOnStrip(`DIMENSION — both faces of the wall (${window.DraftFormatters.formatArchitecturalInches(faces.thicknessFt * 12)}), `
        + `${dimPoints.length} points: the next, or SPACE, ENTER or the right button to end the string`);
      paint();
      return;
    }
    const p = dimPoint(at);
    const last = dimPoints[dimPoints.length - 1];
    // The second press of a double-click lands where the first did: it is
    // the end of the string, not another point.
    if (last && Math.hypot(p.x - last.x, p.z - last.z) < 1e-6) return;
    dimPoints.push(p);
    sayOnStrip(dimPoints.length === 1 ? 'DIMENSION — the next point'
      : `DIMENSION — ${dimPoints.length} points: the next, or SPACE, ENTER or the right button to end the string`);
    paint();
  };
  // ── THE NEXT POINT BY A TYPED LENGTH (jb, 14 Dec 2026) ────────────────
  //
  // "allow dims to be made in a second way by clicking on first location and
  // moving in the direction you want ... then press R or L and enter a length
  // i want the dim to extend and mark". R (or a digit) opens the LENGTH box
  // while a string is in hand, as it does for a wall run (L is the LINE key
  // since 11 Nov); ENTER puts the next point that far from the last one, the
  // way the hand points, and marks it. The string goes on as ever: more
  // points pressed or typed, then SPACE, ENTER or the right button ends it
  // and a click places the line.
  //
  // THE DIM READS WHAT WAS TYPED. HORIZ and VERT measure across and up, so
  // the typed point goes square along the axis the hand is nearer; on the
  // first leg of a string the mode follows the hand (HORIZ lit, aimed up the
  // sheet: VERT). DIAG goes along the hand, the T-SQUARE or the locked
  // ANGLE. Lined up on a node (Alt), the length is measured from the node.
  // A DECLARATION: the strip asks before this block has run.
  function dimTypable() {
    return activeTool === 'dimension' && dimPoints.length > 0 && !dimPlacing && !!cursorWorld;
  }
  const dimTypedPress = feet => {
    if (!dimTypable()) return false;
    dimLinesStale();
    if (!(feet > 0)) { sayOnStrip('DIMENSION — type a length over zero.'); return true; }
    const last = dimPoints[dimPoints.length - 1];
    const fromRef = refTyped(feet);
    let next = null;
    if (fromRef) {
      next = { x: fromRef.x, z: fromRef.z };
      dropRefLock();
    } else if (dimMode === 'd') {
      const aim = lockedPoint(last, cursorWorld) || squareTo(last, cursorWorld);
      const dx = aim.x - last.x, dz = aim.z - last.z, len = Math.hypot(dx, dz);
      if (len < 1e-6) { sayOnStrip('DIMENSION — point the way the length goes first, then type it.'); return true; }
      next = { x: last.x + dx / len * feet, z: last.z + dz / len * feet };
    } else {
      const dx = cursorWorld.x - last.x, dz = cursorWorld.z - last.z;
      const nearer = Math.abs(dx) >= Math.abs(dz) ? 'h' : 'v';
      if (nearer !== dimMode && dimPoints.length === 1) { dimMode = nearer; syncDimModes(); }
      const along = dimMode === 'h' ? dx : dz;
      if (Math.abs(along) < 1e-6) { sayOnStrip('DIMENSION — point the way the length goes first, then type it.'); return true; }
      const sign = Math.sign(along);
      next = dimMode === 'h' ? { x: last.x + sign * feet, z: last.z } : { x: last.x, z: last.z + sign * feet };
    }
    dimPoints.push({ x: next.x, z: next.z, typed: true });
    sayOnStrip(`DIMENSION — ${feetLabel(feet)} typed and marked, ${dimPoints.length} points: `
      + 'the next (click, or R and a length), or SPACE, ENTER or the right button to end the string');
    paint();
    return true;
  };
  // ONCE ENDS (Movie, 23 Oct): SPACE, ENTER or the right button. While the
  // points go down it ends them and the line placement begins; while the
  // lines are placed it finishes the string, with nothing taken back -- the
  // key or the button laid no line of its own. Esc alone abandons it
  // (cancelGestures).
  // NOT BEFORE A LINE IS DOWN (Movie, 23 Oct: "it doesn't produce the
  // dimension at the very end it just ESC's and nothing appears"): a second
  // SPACE, ENTER or right click straight after the one that ended the points
  // -- the habit of the twice rule this replaced -- used to finish the string
  // with no line, which only Esc should do. With no line laid it keeps the
  // string up and says where the click goes.
  const dimOnceEnds = () => {
    dimLinesStale();
    // ONLY A LEFT CLICK LAYS A LINE (Movie, 25 Oct: "on the last dimension
    // line when the user presses SPACE or ENTER to close it off. don't add
    // another dimension line ... just leave the LEFT CLICK produced dims").
    // The key or the button that ends the lines lays none of its own; the
    // earlier rule that laid one at the mouse first is gone.
    if (dimPlacing && !dimLastLine) {
      sayOnStrip(`DIMENSION — ${Math.max(dimPoints.length - 1, 1)} to place: click where the string goes (Esc abandons it).`);
      return true;
    }
    if (dimPlacing) return finishDimString();
    if (endDimString()) paint();
    return true;
  };
  // ESC KEEPS WHAT IS DOWN (Movie, 25 Oct: "i accidentally press it meaning
  // to end the chain but to keep it. can we change it so what has been
  // created so far is KEPT when ESC is pressed but if its only on the 1st
  // stage it will finish the command quickly"). It used to take back every
  // line of the string. Now the lines laid stay, and so do their UNDO steps;
  // points not yet laid as a line simply go (cancelGestures). Called by
  // cancelGestures; says so when there was something to keep.
  const dimKeep = () => {
    const placed = dimLastLine?.count || 0;
    dimLastLine = null;
    if (placed) sayOnStrip(`DIMENSION — done, ${placed} line${placed === 1 ? '' : 's'} kept. Press the next string's first point.`);
    return placed > 0;
  };
  // A TOOL CHANGE PUTS THE STRING DOWN and brings the pop-up up or down --
  // through the register's listeners, because setTool runs at load, before
  // this block has declared anything.
  toolListeners.push(next => {
    // DIMENSION TAKEN UP AGAIN while its lines are being placed is a fresh
    // start too: the lines are finished.
    if (next !== 'dimension' || dimLastLine) { dimPoints = []; dimPlacing = false; dimLastLine = null; }
    syncDimPop();
    seatNorthDock();
  });
  // THE STRING IN HAND, in the preview's ink: along the points while they
  // are being pressed (the cursor the next one), off them where the cursor
  // is once the string is ended.
  const paintDimPreview = () => {
    const R = window.DraftRender2D;
    if (!R || !cursorWorld || activeTool !== 'dimension') return;
    dimLinesStale();
    const pieces = dimPlacing ? dimString(dimPoints, cursorWorld)
      : dimPoints.length ? dimString(dimPoints.concat([dimPoint(cursorWorld)]), dimPoints[0]) : [];
    const env = dimensionEnv();
    pieces.forEach(piece => R.drawDimension2D(ctx, toS, piece, { preview: true }, env));
    // THE NODE IT WILL LOCK TO, LIT (Movie, 18 Oct: "light them NODES up for
    // the DIMENSION points so the user will know they are going to be locked
    // on the right spot"). Not while the string is being placed.
    // THE DOORS' AND WINDOWS' DOTS, ORANGE while the tool is up, so the
    // drafter sees they take a dimension; the one in reach gets the donut.
    const dot = !dimPlacing ? openingCentreAt(cursorWorld) : null;
    // A JAMB IN REACH takes the corner's donut, yellow like any corner that
    // acts like a node.
    const jamb = !dimPlacing && !dot ? openingJambAt(cursorWorld) : null;
    ctx.save();
    ctx.fillStyle = DONUT.orange.ink;
    ctx.shadowColor = DONUT.orange.glow;
    ctx.shadowBlur = 6;
    dimOpenings().forEach(({ opening }) => {
      const c = openingCentre(opening);
      if (!c) return;
      const s = toS(c);
      ctx.beginPath(); ctx.arc(s.x, s.y, 3, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
    if (dot) paintDonut(dot.c, 'orange');
    if (jamb) paintDonut(jamb.c, 'yellow');
    if (!dimPlacing && !dot && !jamb) {
      const snap = drawSnap(cursorWorld);
      const lit = snap.pt || cornerSnap(cursorWorld, []);
      if (lit) {
        const s = toS(lit);
        ctx.save();
        ctx.strokeStyle = skin['accent'] || '#e8a33d';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(s.x, s.y, 7, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.save();
    ctx.fillStyle = skin['draw-dim'];
    dimPoints.forEach(p => {
      const s = toS(p);
      ctx.beginPath(); ctx.arc(s.x, s.y, 3, 0, Math.PI * 2); ctx.fill();
    });
    // A TYPED POINT IS MARKED: a cross over its dot, where nothing on the
    // sheet stood to click on.
    ctx.strokeStyle = skin['accent'] || '#e8a33d';
    ctx.lineWidth = 2;
    dimPoints.filter(p => p.typed).forEach(p => {
      const s = toS(p);
      ctx.beginPath();
      ctx.moveTo(s.x - 6, s.y - 6); ctx.lineTo(s.x + 6, s.y + 6);
      ctx.moveTo(s.x + 6, s.y - 6); ctx.lineTo(s.x - 6, s.y + 6);
      ctx.stroke();
    });
    ctx.restore();
  };

  // ── THE ANNOTATION PANEL, AND A NOTE'S PROPERTIES ─────────────────────
  //
  // jb, 10 Nov: "i need to add some properties that can be changed for the
  // annotation. have to be able to turn on and off the pointer... and adjust
  // the line use and option to add an arrow on the end. and also need text
  // size and type ... and then a position of the 'node' centered left or
  // right right top bottom left etc and then also justification of text
  // left center right". One builder serves two panels: the ANNOTATION tool's
  // (what the NEXT note is born with -- the defaults, remembered per browser
  // beside the lights) and the picked note's (OBJ / PROP and the left
  // PROPERTIES box), which writes every picked note in one undo and makes
  // the pick the next note's default too, as a LINE's weight does.
  //
  // The fields ride on the note record (drawing-format.js, `look`):
  //   end       'arrow' | 'line' | 'dot' | 'none'   -- 'none' is POINTER off
  //   weight    1..6, style 'solid' | 'dashed' | ... -- the leader's ink
  //   heightFt  lettering height on the plan; none is the 12px screen note
  //   font      'hand' | 'dims' | 'plain' | 'serif' | 'mono'
  //   node      which point of the block the leader meets; 'auto' is the
  //             near side's middle, as every note before today
  //   align     'left' | 'center' | 'right'  -- the lines in the block
  //   rot       radians counter-clockwise about the text point
  //   outline / fill / caps   BORDER, MASK and CAPS
  const NOTE_DEFAULT_KEY = 'noteStyle';
  const NOTE_LOOK_KEYS = ['end', 'weight', 'style', 'heightFt', 'font', 'node', 'tie', 'align', 'rot', 'outline', 'fill', 'caps'];
  let noteDefaults = (() => {
    const raw = stored[NOTE_DEFAULT_KEY] || {};
    const out = { caps: true };
    NOTE_LOOK_KEYS.forEach(key => { if (raw[key] != null) out[key] = raw[key]; });
    delete out.end;   // the tool's own POINTER END chips hold the end (noteEnd)
    return out;
  })();
  // What a new note is born with: the look alone, never an end or a point.
  // CAPS always rides on a new note (true or false): the painter capitalises
  // by it, and a note without the switch is one from before it existed.
  const noteStyleDefaults = () => {
    const out = {};
    Object.entries(noteDefaults).forEach(([key, value]) => {
      if (key === 'end' || value == null) return;
      out[key] = value;
    });
    out.caps = noteDefaults.caps !== false;
    return out;
  };
  const keepNoteDefaults = () => {
    try {
      const keep = JSON.parse(localStorage.getItem(SKIN_KEY) || '{}');
      localStorage.setItem(SKIN_KEY, JSON.stringify({ ...keep, [NOTE_DEFAULT_KEY]: noteDefaults }));
    } catch { /* a browser refusing storage still keeps it for this tab */ }
  };
  const setNoteDefaults = patch => {
    Object.entries(patch).forEach(([key, value]) => {
      if (value == null) delete noteDefaults[key]; else noteDefaults[key] = value;
    });
    keepNoteDefaults();
  };
  // A patch's null DELETES the key, so an undo puts the record back to one
  // that never had it -- the 'props' step restores by keys, not values.
  const writeNoteProps = (list, patch) => {
    const edits = list.map(note => ({ item: note, before: { ...note, anchor: { ...note.anchor }, text: { ...note.text } } }));
    list.forEach(note => {
      Object.entries(patch).forEach(([key, value]) => {
        if (value == null) delete note[key]; else note[key] = value;
      });
    });
    undoStack.push({ kind: 'props', edits });
    const look = {};
    Object.keys(patch).forEach(key => { if (NOTE_LOOK_KEYS.includes(key) && key !== 'end') look[key] = patch[key]; });
    if (Object.keys(look).length) setNoteDefaults(look);
    markDirty();
    showSelectionProps();
    renderObjProp();
    paint();
  };
  // POINTER ON for a note that never had one: the anchor sits on the text
  // point, and the format drops a leader of no length, so it is set a few
  // feet off to the near side -- a handle the drafter drags to the thing.
  // The end a note had before NO POINTER, so POINTER brings the same one back.
  const notePointerWas = new WeakMap();
  const notePointerOn = (list, end) => {
    list.forEach(note => {
      const edit = { item: note, before: { ...note, anchor: { ...note.anchor }, text: { ...note.text } } };
      if (Math.hypot(note.text.x - note.anchor.x, note.text.z - note.anchor.z) < 0.01) {
        const off = Math.max(2, (Number(note.heightFt) || 0) * 4, 6 / Math.max(1, view.scale));
        note.anchor = { x: note.text.x - off, y: 0, z: note.text.z + off };
      }
      note.end = notePointerWas.get(note) || end;
      undoStack.push({ kind: 'props', edits: [edit] });
    });
    markDirty();
    showSelectionProps();
    renderObjProp();
    paint();
  };
  const NOTE_SIZE_CHIPS = Object.freeze({
    imperial: [[0.25, '3"'], [0.5, '6"'], [1, "1'"], [2, "2'"], [5, "5'"]],
    metric: [[0.1 / 0.3048, '100 MM'], [0.15 / 0.3048, '150 MM'], [0.3 / 0.3048, '300 MM'], [0.6 / 0.3048, '600 MM'], [1.5 / 0.3048, '1.5 M']],
  });
  const NOTE_NODE_CHIPS = Object.freeze([
    ['tl', 'TOP LEFT'], ['t', 'TOP'], ['tr', 'TOP RIGHT'],
    ['l', 'LEFT'], ['c', 'CENTER'], ['r', 'RIGHT'],
    ['bl', 'BOT LEFT'], ['b', 'BOTTOM'], ['br', 'BOT RIGHT'],
  ]);
  // THE CHIP KIT the look panels are built from (the NOTE panel's, and the
  // ROOM TAG panel's since 11 Nov): a titled row of chips and a typed field.
  const lookKit = () => {
    const title = text => {
      const t = document.createElement('div');
      t.className = 'props-title';
      t.textContent = text;
      return t;
    };
    const chip = (data, text, pressed, onClick, tip = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sel-chip';
      Object.entries(data).forEach(([k, v]) => { b.dataset[k] = v; });
      b.textContent = text;
      b.setAttribute('aria-pressed', String(pressed === true));
      if (tip) b.title = tip;
      b.addEventListener('click', onClick);
      return b;
    };
    const row = (...kids) => {
      const r = document.createElement('div');
      r.className = 'chip-row';
      r.append(...kids);
      return r;
    };
    const field = (data, value, placeholder, commit) => {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'prop-field';
      Object.entries(data).forEach(([k, v]) => { input.dataset[k] = v; });
      input.placeholder = placeholder;
      input.value = value;
      // Enter commits and blurs, and the blur's change must not commit the
      // same value again (two undo steps for one typing).
      let last = value;
      const once = () => { if (input.value === last) return; last = input.value; commit(input); };
      input.addEventListener('change', once);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); once(); input.blur(); } });
      return input;
    };
    return { title, chip, row, field };
  };
  // THE LETTERING ROWS SHARED BY NOTES AND ROOM TAGS: POINTER LINE (style
  // and weight), TEXT SIZE ON THE PLAN, FONT, ROTATE. `read(key)` is the
  // value the picked items agree on (undefined when they differ, null for
  // none); `write(patch)` lands it; `picked` is false on a tool's defaults
  // panel, where an unset key reads as its default rather than as "differ".
  const lookRows = (box, kit, read, write, picked, keys) => {
    const R = window.DraftRender2D, LS = window.DraftLineStyles, F = window.DraftFormatters;
    const { title, chip, row, field } = kit;
    const prefix = keys.prefix;
    const data = (name, value) => ({ [prefix + name]: value });
    if (LS && !keys.noPointer) {
      const styleNow = read('style') === undefined && picked ? undefined : (read('style') || 'solid');
      box.append(title('POINTER LINE'), row(...LS.STYLES.map(st =>
        chip(data('Style', st.id), st.name, styleNow === st.id, () => write({ style: st.id === 'solid' ? null : st.id })))));
      const weightNow = read('weight') === undefined && picked ? undefined : (read('weight') || LS.DEFAULT_WEIGHT);
      box.append(row(...LS.WEIGHTS.map(w =>
        chip(data('Weight', w.id), w.name, weightNow === w.id, () => write({ weight: w.id === LS.DEFAULT_WEIGHT ? null : w.id })))));
    }
    // TEXT SIZE: lettering height on the plan, or SCREEN -- the same px at any zoom.
    const metric = drawing?.units === 'metric';
    const sizeNow = read('heightFt');
    const sizeRow = row(chip(data('Size', 'screen'), 'SCREEN', sizeNow === null || (sizeNow === undefined && !picked), () => write({ heightFt: null }),
      'The same size at every zoom, and on every sheet.'));
    NOTE_SIZE_CHIPS[metric ? 'metric' : 'imperial'].forEach(([ft, label]) => {
      sizeRow.append(chip(data('Size', label), label, sizeNow !== undefined && sizeNow !== null && Math.abs(sizeNow - ft) < 1e-6,
        () => write({ heightFt: ft })));
    });
    const sizeField = field(data('SizeField', ''), sizeNow > 0 ? F.formatLength(sizeNow, drawing?.units) : '',
      metric ? 'HEIGHT, 0.3 for metres' : 'HEIGHT, 6" or 1\'-6"', input => {
        const typed = input.value.trim();
        if (!typed) { write({ heightFt: null }); return; }
        const parsed = F.parseLength(typed, drawing?.units);
        if (!parsed.ok || !(parsed.inches > 0)) { sayOnStrip(parsed.error || 'Type a height, like 6" or 1\'-6".'); return; }
        write({ heightFt: parsed.inches / 12 });
      });
    box.append(title('TEXT SIZE ON THE PLAN'), sizeRow, sizeField);
    // FONT.
    if (R?.noteFonts) {
      const fontNow = read('font') === undefined && picked ? undefined : (read('font') || 'hand');
      box.append(title('FONT'), row(...R.noteFonts().map(f =>
        chip(data('Font', f.id), f.name, fontNow === f.id, () => write({ font: f.id === 'hand' ? null : f.id })))));
    }
    return {
      // ROTATE: degrees counter-clockwise, chips for the two a drafter uses.
      rotate: () => {
        const rotNow = read('rot') === undefined && picked ? undefined : (read('rot') || 0);
        const deg = rotNow === undefined ? '' : String(Math.round((rotNow * 180 / Math.PI) * 10) / 10);
        const rotRow = row(...[[0, '0°'], [90, '90°']].map(([d, label]) =>
          chip(data('Rot', d), label, rotNow !== undefined && Math.abs(rotNow - d * Math.PI / 180) < 1e-6,
            () => write({ rot: d ? d * Math.PI / 180 : null }))));
        rotRow.append(field(data('RotField', ''), deg, 'DEGREES', input => {
          const d = Number(input.value.trim());
          if (!Number.isFinite(d)) { sayOnStrip('Type degrees, like 45 or -30.'); return; }
          write({ rot: d ? ((d % 360) * Math.PI / 180) : null });
        }));
        box.append(title('ROTATE'), rotRow);
      },
    };
  };
  // THE BUILDER. `read(key)` is the value every picked note agrees on
  // (undefined when they differ); `write(patch)` lands it. `notes` is the
  // picked list, or null for the tool's defaults panel.
  // `ops`, for a note that is not a plan note (one on an elevation or a
  // section, model/13): its own EDIT TEXT, POINTER on / off and END.
  const noteLookNode = (read, write, notes, ops = null) => {
    const box = document.createElement('div');
    const kit = lookKit();
    const { title, chip, row, field } = kit;
    const one = notes && notes.length === 1 ? notes[0] : null;
    // A STAIR ANNOTATION's own rows first (model/35).
    const stairRows = notes && window.ModelStairInfo ? window.ModelStairInfo.panelRows(notes, write) : null;
    if (stairRows) box.append(stairRows);
    // EDIT TEXT: the same box the tool opened, with the words already in it.
    if (one) {
      // The same box a double-click on the note opens (model/16).
      const edit = chip({ noteRetype: '' }, 'EDIT TEXT', false, () => (ops?.editText || editNoteText)(one),
        'Retype the note. Enter keeps it, Shift+Enter for a new line, Esc leaves it as it was.');
      box.append(title('TEXT'), row(edit));
    }
    // POINTER: on the tool, whether the next tap is the thing or the text;
    // on a picked note, whether it has a leader at all.
    const end = read('end');
    const pointerOn = notes ? (end === undefined ? undefined : end !== 'none') : notePointer;
    box.append(title('POINTER'), row(
      chip({ notePointer: 'off' }, 'NO POINTER', pointerOn === false, () => {
        if (notes) {
          if (pointerOn === false) return;
          if (ops?.pointerOff) { ops.pointerOff(notes); return; }
          notes.forEach(n => { if (n.end !== 'none') notePointerWas.set(n, n.end); });
          writeNoteProps(notes, { end: 'none' });
          return;
        }
        notePointer = false; elevPointerTip = null; planPointerTip = null; showNoteProps(); paint();
      }),
      chip({ notePointer: 'on' }, 'POINTER', pointerOn === true, () => {
        if (notes) { if (pointerOn !== true) (ops?.pointerOn || notePointerOn)(notes, noteEnd === 'none' ? 'arrow' : noteEnd); return; }
        notePointer = true; showNoteProps();
        sayOnStrip('POINTER — tap the thing to point at, then where the text goes.');
      })));
    // POINTER END: what the leader ends in.
    const endNow = notes ? end : noteEnd;
    box.append(title('POINTER END'), row(
      ...[['line', 'STRAIGHT', 'A plain end on the pointer line.'],
        ['arrow', 'ARROW', 'An arrowhead where the pointer line meets the thing.'],
        ['dot', 'DOT', 'A filled dot where the pointer line meets the thing.']].map(([id, label, tip]) =>
        chip({ noteEnd: id }, label, endNow === id, () => {
          if (notes) { (ops?.setEnd || (id2 => writeNoteProps(notes, { end: id2 })))(id); noteEnd = id; keepNoteDefaults(); return; }
          noteEnd = id; showNoteProps();
        }, tip))));
    const rows = lookRows(box, kit, read, write, Boolean(notes), { prefix: 'note' });
    // NODE: which point of the block the leader meets. AUTO is the near
    // side's middle, as every note before today.
    const nodeNow = read('node') === undefined && notes ? undefined : (read('node') || 'auto');
    const grid = document.createElement('div');
    grid.className = 'chip-row';
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = 'repeat(3, 1fr)';
    NOTE_NODE_CHIPS.forEach(([id, label]) => {
      const b = chip({ noteNode: id }, label, nodeNow === id, () => write({ node: id }));
      b.style.textAlign = 'center';
      grid.append(b);
    });
    box.append(title('NODE'), row(chip({ noteNode: 'auto' }, 'AUTO (NEAR SIDE)', nodeNow === 'auto', () => write({ node: null }))), grid);
    // POINTER JOINS (jb, 13 Dec 2026): where the leader meets the block,
    // apart from the NODE that places the block. AT NODE is every note
    // before today; the block never moves when this changes.
    if (!notes || notes.some(n => n.end !== 'none')) {
      const tieNow = read('tie') === undefined && notes ? undefined : (read('tie') || 'node');
      const tieGrid = document.createElement('div');
      tieGrid.className = 'chip-row';
      tieGrid.style.display = 'grid';
      tieGrid.style.gridTemplateColumns = 'repeat(3, 1fr)';
      NOTE_NODE_CHIPS.forEach(([id, label]) => {
        const b = chip({ noteTie: id }, label, tieNow === id, () => write({ tie: id }),
          'The pointer joins the text block here. The text stays where it is.');
        b.style.textAlign = 'center';
        tieGrid.append(b);
      });
      box.append(title('POINTER JOINS'), row(
        chip({ noteTie: 'node' }, 'AT NODE', tieNow === 'node', () => write({ tie: null }),
          'The pointer starts at the NODE point, as before.'),
        chip({ noteTie: 'auto' }, 'AUTO (NEAR SIDE)', tieNow === 'auto', () => write({ tie: 'auto' }),
          'The pointer starts at the middle of the side of the block that faces the tip.')), tieGrid);
    }
    // JUSTIFY: the lines inside the block.
    const alignNow = read('align') === undefined && notes ? undefined : (read('align') || 'left');
    box.append(title('JUSTIFY'), row(...[['left', 'LEFT'], ['center', 'CENTER'], ['right', 'RIGHT']].map(([id, label]) =>
      chip({ noteAlign: id }, label, alignNow === id, () => write({ align: id === 'left' ? null : id })))));
    rows.rotate();
    // BOX: a border round the block, a mask behind it, and CAPS.
    const outlineNow = read('outline') === true ? true : read('outline') === undefined && notes ? undefined : false;
    const fillNow = read('fill') === true ? true : read('fill') === undefined && notes ? undefined : false;
    const capsNow = notes ? read('caps') === undefined ? undefined : read('caps') === true : noteDefaults.caps !== false;
    box.append(title('BOX'), row(
      chip({ noteOutline: '' }, 'BORDER', outlineNow === true, () => write({ outline: outlineNow === true ? false : true }),
        'A line round the text block.'),
      chip({ noteCaps: '' }, 'CAPS', capsNow === true, () => write({ caps: capsNow === true ? false : true }),
        'Letter the note in capitals.'),
      // A BOX SIZED BY ITS HANDLES (jb, 21 Dec 2026) goes back to fitting
      // its words, lines breaking only where ENTER was pressed.
      ...(notes && notes.some(n => Number(n.wrapEm) > 0 || Number(n.boxHEm) > 0)
        ? [chip({ noteFit: '' }, 'FIT TO WORDS', false, () => write({ wrapEm: null, boxHEm: null }),
          'Drop the size you dragged the box to: it fits the words again.')] : [])));
    // INSIDE THE BOX (jb, 14 Dec 2026): TRANSPARENT, the default, or OPAQUE
    // WHITE -- solid paper that covers the lines behind the block. Was the
    // MASK chip (an 85% wash); a note with MASK on reads OPAQUE WHITE.
    box.append(title('INSIDE THE BOX'), row(
      chip({ noteFill: 'transparent' }, 'TRANSPARENT', fillNow === false, () => write({ fill: false }),
        'Nothing behind the text: the drawing shows through the box.'),
      chip({ noteFill: 'opaque' }, 'OPAQUE WHITE', fillNow === true, () => write({ fill: true, fillOpacity: 1 }),
        'Solid white inside the box, covering the lines behind it.')));
    return box;
  };
  const notePropsNode = notes => {
    const same = key => (notes.every(n => {
      const a = n[key] ?? null, b = notes[0][key] ?? null;
      return a === b;
    }) ? (notes[0][key] ?? null) : undefined);
    return noteLookNode(same, patch => writeNoteProps(notes, patch), notes);
  };
  // THE TOOL'S PANEL: the defaults for the next note.
  let notePanelUp = false;
  const showNoteProps = () => {
    const P = window.ModelProps;
    if (!P) return;
    const node = noteLookNode(key => (key in noteDefaults ? noteDefaults[key] : null),
      patch => { setNoteDefaults(patch); showNoteProps(); }, null);
    P.set('ANNOTATION', node);
    notePanelUp = true;
  };

  // ── THE BEAM PANEL ───────────────────────────────────────────────────────
  //
  // The armed-tool half of AUTO BEAM; the worker and the reasoning are up at
  // placeAutoBeam. Movie: "the AUTOBEAM/COLUMN should be available in the
  // build/ BEAM & COLUMN buttons".
  // ── THE FLOOR THE DRAFTER IS LOOKING AT IS THE ONE HE MEANS ─────────────
  //
  // And its beam lives on the level BELOW it. Standing on MAIN FL asks for the
  // beam that holds MAIN FL up, which is filed on FOUNDATION; standing on 2ND
  // FL asks for the one under 2ND FL, filed on MAIN FL. On FOUNDATION there is
  // no floor to look at, so it frames the storey above -- its own.
  //
  // THE FIRST VERSION HAD THIS THE OTHER WAY UP and the specs found it by
  // HANGING rather than failing: standing on MAIN FL it framed the floor
  // ABOVE, so on a drawing whose only outline is the main floor the button
  // went disabled and every `click()` waited out its timeout. Six tests, no
  // assertion message, just a run that never finished.
  //
  // It was also wrong for the drafter. AUTO BEAM on the main floor putting
  // structure on the 2ND FL layer is a surprise; asking for the beam under
  // the floor on screen is what the button looks like it does.
  // BY STOREY, like floorCarriedBy, and it has to be or the two disagree:
  // standing on the ENTRY landing of a MOD BILEVEL, the beam that holds it up
  // is the main floor's beam on FOUNDATION, not one filed against the landing
  // by the level below the landing -- which is FOUNDATION anyway. Asking this
  // by storey is what makes "the level that frames me" and "the floor that
  // level carries" the same relation read from its two ends.
  const framesFrom = levelId => {
    const LA = window.DraftLevelAssembly;
    const floors = window.DraftLayerViews.floorLevels(drawing?.levels || []);
    const at = floors.findIndex(level => Number(level.id) === Number(levelId));
    // Not a storey at all -- FOUNDATION, ROOF, SITE -- so it frames from where
    // it stands and floorCarriedBy decides whether that means anything.
    if (at < 0) return Number(levelId);
    // The last level below me that is NOT in my storey. Nothing below means
    // the lowest storey, and FOUNDATION frames that.
    const below = floors.slice(0, at).filter(level => !LA.sameStorey(level.id, levelId));
    return below.length ? Number(below[below.length - 1].id) : FOUNDATION_LEVEL_ID;
  };

  const pressAutoBeam = () => {
    const levelId = framesFrom(activeLevelId());
    const result = placeAutoBeam({ levelId });
    if (result === -1) {
      const carried = floorCarriedBy(levelId);
      sayOnStrip(!levelPresent(levelId)
        ? 'AUTO BEAM needs a level to file against.'
        : !carried
          ? 'AUTO BEAM frames the floor ABOVE — this level carries a roof, and '
            + 'the exterior walls do that job.'
          : 'AUTO BEAM needs an outline on ' + levelLabel(carried.id, carried.name)
            + ' — that is the floor this level would carry.');
      return;
    }
    // NOTHING PLACED IS NOT NOTHING DONE, the reason AUTO DIMS pushes on
    // either list: a re-run over a house that no longer needs a beam sweeps
    // the old one, and an undo skipped because `placed` was empty would
    // strand that sweep with no way back.
    if (result.placed.length || result.restored.length) {
      undoStack.push({
        kind: 'built',
        walls: [], outlines: [], list: null,
        items: result.placed,
        restored: result.restored,
      });
      markDirty();
    }
    // THE 19 FT ANSWER IS AN ANSWER, not a failure, and it is the one a
    // bungalow gets. MODEL.dc.html says it in a tour popup (:4364); the strip
    // is where this page says things.
    const level = (drawing.levels || [])
      .find(entry => Number(entry.id) === result.levelId);
    const many = n => (n === 1 ? '' : 's');
    // AND WHETHER THEY STAND ON ANYTHING. Movie's rule is that a column goes
    // over another column or over a solid wall; where nothing was in reach the
    // post still had to go in, and saying so is the difference between a frame
    // he can trust and one he has to re-check by eye.
    const hanging = result.unsupported
      ? ` ${result.unsupported} of them ${result.unsupported === 1 ? 'has' : 'have'} `
        + 'nothing under it — check what carries that load.'
      : '';
    sayOnStrip(result.beams
      ? `AUTO BEAM placed ${result.beams} beam${many(result.beams)} and `
        + `${result.columns} column${many(result.columns)} on `
        + `${levelLabel(result.levelId, level && level.name)} — re-run after `
        + 'outline edits to refresh them.' + hanging
      : 'Every span is under 19′ — no mid-span beam needed.');
    buildChrome();
    paint();
  };

  // ── AUTO PILES, the panel's other button ────────────────────────────────
  //
  // Movie, 25 Sep: "we should also add that into the COLUMN command". The
  // bone press pours a garage's piles as it builds it; this is the same
  // worker for a garage already on the sheet -- traced by hand, or built
  // before this landed and still standing on nothing.
  //
  // THE GARAGES A PILE CAN GO UNDER are the ones whose foundation is a GRADE
  // BEAM. A frost wall stands on a strip footing and a thickened edge is its
  // own, so neither wants piles -- writing them would draw concrete that is
  // not there, which is the rule raiseGarageConcrete's footing rings already
  // follow in the other direction.
  const gradeBeamGarages = () => {
    const storey = lowestFloorLevel();
    if (!storey) return [];
    return (drawing?.outlines || []).filter(outline =>
      Number(outline.levelId) === Number(storey.id)
      && outline.garage === true
      && (outline.points || []).length >= 3
      && garageFoundationOf(outline) === 'gradebeam');
  };

  const pressAutoPiles = () => {
    if (!drawing) return;
    const garages = gradeBeamGarages();
    if (!garages.length) {
      sayOnStrip('AUTO PILES needs a garage on a GRADE BEAM — a frost wall '
        + 'stands on its own footing and a thickened edge is its own.');
      return;
    }
    if (!levelPresent(FOUNDATION_LEVEL_ID)) {
      sayOnStrip('AUTO PILES files on FOUNDATION and this drawing has no '
        + 'FOUNDATION level.');
      return;
    }
    // RE-RUNNING REPLACES THE GENERATED PILES AND NOTHING ELSE, the rule AUTO
    // BEAM and AUTO DIMS both take. A pile the drafter placed or moved is his,
    // and so is a telepost -- which is why this asks for a PILE footing and
    // not merely for `auto`, the same discriminator that keeps AUTO BEAM's
    // sweep off these.
    const swept = [];
    drawing.columns = (drawing.columns || []).filter(column => {
      const mine = column.auto === true
        && Number(column.levelId) === FOUNDATION_LEVEL_ID
        && column.view === 'foundation'
        && String(column.footing || '').startsWith('pile');
      if (mine) swept.push(column);
      return !mine;
    });
    // THE HOUSE IS WHAT THE SHARED EDGE IS TESTED AGAINST, so an attached
    // garage takes no piles along the leg it shares -- there is no beam
    // there. A detached one has no house to share with and gets the whole
    // loop, which is the difference Movie flagged: "i don't think we had a
    // grade beam for the DETACHED at that point, but it could opertate in a
    // similar way".
    const house = houseFootprint();
    const against = house ? house.outline.points : null;
    const placed = [];
    garages.forEach(garage => {
      placed.push(...placeGaragePiles(garage.points, { against }).placed);
    });
    if (placed.length || swept.length) {
      undoStack.push({
        kind: 'built',
        walls: [], outlines: [], list: null,
        items: placed,
        restored: swept.length ? [{ list: drawing.columns, items: swept }] : [],
      });
      markDirty();
    }
    // THE MARKS ACTUALLY PLACED, not the one a constant used to name. Two
    // garages on one drawing can differ -- a room over one and not the other
    // -- and a line that claimed P2 for both would be the drawing's only
    // statement of a load the schedule reads differently.
    const marks = [...new Set(placed.map(p => p.item.pileMark))].sort();
    sayOnStrip(placed.length
      ? `AUTO PILES placed ${placed.length} pile${placed.length === 1 ? '' : 's'} `
        + `on FOUNDATION, ${marks.join('/')} at ${GARAGE_PILE_SPACING_FT}′ `
        + 'or less — re-run after outline edits to refresh them.'
      : 'That grade beam is too small to pile — check the garage outline.');
    buildChrome();
    paint();
  };

  let beamPanelUp = false;
  const showBeamProps = () => {
    const P = window.ModelProps;
    if (!P) return;
    const box = document.createElement('div');

    const row = document.createElement('div');
    row.className = 'chip-row';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sel-chip';
    btn.dataset.autoBeam = '';
    btn.textContent = 'AUTO BEAM + COLUMNS';
    // DISABLED, NOT HIDDEN -- the rule the ROOF panel's own button takes: one
    // that vanishes teaches the drafter that BEAM does nothing here, and one
    // that is greyed says what is missing.
    //
    // AND NOT GREYED FOR "no beam needed", which is a RESULT rather than a
    // missing prerequisite. A house under 19 ft gets the press and the
    // sentence, which is the same answer MODEL.dc.html's tour gives (:4364);
    // a button greyed on a bungalow would read as broken.
    const armedLevel = framesFrom(activeLevelId());
    const carried = floorCarriedBy(armedLevel);
    const found = carried ? houseFootprint(carried) : null;
    const ready = !!found && levelPresent(armedLevel);
    btn.disabled = !ready;
    btn.title = !carried
      ? 'This level carries a roof, not a floor — the exterior walls do that job.'
      : found
        ? `Frame ${levelLabel(carried.id, carried.name)} from below: the mid-span `
          + 'beam and the posts that carry it.'
        : `No outline on ${levelLabel(carried.id, carried.name)} yet — that is the `
          + 'floor this level would carry.';
    btn.addEventListener('click', () => { pressAutoBeam(); showBeamProps(); });
    row.append(btn);

    // AND THE PILES, in the same row because they answer the same question --
    // what holds this level up. Movie put AUTO PILES "into the COLUMN
    // command", which is this panel: COLUMN and BEAM share it.
    const piles = document.createElement('button');
    piles.type = 'button';
    piles.className = 'sel-chip';
    piles.dataset.autoPiles = '';
    piles.textContent = 'AUTO PILES';
    const garages = gradeBeamGarages();
    piles.disabled = !(garages.length && levelPresent(FOUNDATION_LEVEL_ID));
    piles.title = garages.length
      ? (levelPresent(FOUNDATION_LEVEL_ID)
        ? `Pour piles under the grade beam, one per corner and every `
          + `${GARAGE_PILE_SPACING_FT}′ or less — ${GARAGE_PILE_MARK_ONE_STOREY}, `
          + `or ${GARAGE_PILE_MARK_ROOM_OVER} where a floor sits over the garage.`
        : 'This drawing has no FOUNDATION level to file the piles on.')
      : 'No garage on a grade beam — a frost wall carries its own footing.';
    piles.addEventListener('click', () => { pressAutoPiles(); showBeamProps(); });
    row.append(piles);

    // SHORT, AND THE LENGTH IS LOAD-BEARING. #left-rail has a min-width and
    // NO max-width (shell-bars.css:901), so the rail is as wide as its widest
    // child -- and this note began as a two-line paragraph about the 19 ft
    // rule and the 12 ft posts. Measured: the rail went from its tool-column
    // width to 470px and covered the plan out to x = 476, where
    // model-structure-place.spec.js clicks to draw a beam by hand. Both of
    // its beam tests failed with `beams 0/0` and no page error, because the
    // presses were landing on the rail.
    //
    // The cap below is what ENDS that, so this is no longer the only thing
    // standing between a panel and the drawing -- but a panel is a place for
    // a label, not a paragraph, and the long one is gone on its own merits.
    const note = document.createElement('div');
    note.className = 'props-title';
    note.dataset.beamNote = '';
    note.textContent = 'FILES ON FOUNDATION';

    box.append(row, note);
    // THE CARRIED FLOOR'S JOIST CALLOUT, typed (Movie, 19 Oct: "make that
    // TEXT editable so and ENGINEER can change it"). It replaces the callout
    // in every bay of that floor -- on its layout here and on the sheets --
    // and blank gives back the one worked out from the joist.
    if (carried) {
      const asm = drawing.levelAssemblies?.[carried.id] || {};
      const computed = window.DraftBuildHouse?.joistCallout?.({
        ...window.DraftLevelAssembly.levelAssemblyFor(drawing.levelAssemblies, carried.id), joistCallout: null }) || '';
      const field = propText(`JOIST CALLOUT ${levelLabel(carried.id, carried.name)}`, asm.joistCallout || '', text => {
        drawing.levelAssemblies = drawing.levelAssemblies || {};
        const rec = drawing.levelAssemblies[carried.id] || (drawing.levelAssemblies[carried.id] = {});
        const before = { ...rec };
        if (text.trim()) rec.joistCallout = text.trim(); else delete rec.joistCallout;
        undoStack.push({ kind: 'props', edits: [{ item: rec, before }] });
        markDirty();
        showBeamProps();
        paint();
      });
      field.dataset.joistCallout = '';
      const input = field.querySelector('input');
      if (input) input.placeholder = computed;
      box.append(field);
    }
    P.set('BEAM & COLUMN', box);
    beamPanelUp = true;
  };


  // THE BUTTON IS NOT THE ONLY CALLER, the same split AUTO BEAM and AUTO DIMS
  // take: the bone press folds the stairs into the ONE undo step that covers
  // the whole build, so the worker owns no undo of its own.
  const pressAutoStairs = () => {
    const result = placeAutoStairs();
    if (result === -1) {
      sayOnStrip(window.DraftAutoStair
        ? 'AUTO STAIR needs a level that carries a floor.'
        : 'AUTO STAIR cannot run: auto-stair.js did not load.');
      return;
    }
    if (result.placed.length) {
      undoStack.push({
        kind: 'built',
        walls: [], outlines: [], list: null,
        items: result.placed,
        restored: [],
      });
      markDirty();
    }
    // WHAT IT DID, LEVEL BY LEVEL, because a stair is a decision rather than a
    // count -- the riser number, the shape it folded to and whether it stacked
    // are the three things a drafter checks first. The notes carry all three,
    // and a level that got nothing says why rather than going quiet.
    const said = [];
    if (result.stairs) {
      said.push(`AUTO STAIR placed ${result.stairs} `
        + `flight${result.stairs === 1 ? '' : 's'}`
        + (result.openings
          ? ` and cut ${result.openings} opening${result.openings === 1 ? '' : 's'}`
          : ''));
    }
    // A NUDGE IS REPORTED BECAUSE THE STAIR MOVED. The drafter asked for a
    // placement and got one somewhere else -- inches off a beam, or back
    // inside the wall -- and a silent shift is the drawing disagreeing with
    // the press that made it.
    if (result.nudges.length) said.push(`nudged ${result.nudges.join(', ')} clear`);
    if (result.refused.length) {
      said.push(`${result.refused.length} opening`
        + `${result.refused.length === 1 ? '' : 's'} NOT cut — ${result.refused.join('; ')}`);
    }
    sayOnStrip(said.length
      ? `${said.join(' · ')}. ${result.notes.join(' ')}`.trim()
      : (result.notes.length
        ? result.notes.join(' ')
        : 'Every floor already has its stair — delete one to have it suggested again.'));
    buildChrome();
    paint();
  };

  let stairPanelUp = false;
  const showStairProps = () => {
    const P = window.ModelProps;
    if (!P) return;
    const box = document.createElement('div');

    const row = document.createElement('div');
    row.className = 'chip-row';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sel-chip';
    btn.dataset.autoStair = '';
    btn.textContent = 'AUTO STAIR';
    // GREYED FOR A MISSING PREREQUISITE ONLY, which is the rule the BEAM
    // panel's button states: a button greyed on a house that simply already
    // has its stairs reads as broken. "Every floor already has one" is a
    // RESULT, so it gets the press and the sentence.
    //
    // THE PREREQUISITE IS AN OUTLINE ON SOME DESCENDING FLOOR. Without one
    // there is no ring to place inside and no rise to count, and the press
    // would be a no-op the drafter cannot see the reason for.
    const floors = stairFloorLevels();
    const placeable = floors.filter(level => {
      const descent = window.DraftStairGeometry.stairDescent(level.id, stairLevels());
      return !!houseOutlineOn(level.id) && !!descent && descent.riseFt > 0;
    });
    const ready = !!window.DraftAutoStair && placeable.length > 0;
    btn.disabled = !ready;
    btn.title = !window.DraftAutoStair
      ? 'auto-stair.js did not load — check the script order in the page head.'
      : placeable.length
        ? `Suggest a flight on ${placeable.map(level => levelLabel(level.id, level.name)).join(', ')}`
          + ' — bottom-up, each one stacked over the run below, and cut its opening.'
        : 'No floor with an outline to descend from yet — draw one and press again.';
    btn.addEventListener('click', () => { pressAutoStairs(); showStairProps(); });
    row.append(btn);

    // SHORT, AND THE LENGTH IS LOAD-BEARING -- see the BEAM panel's note. The
    // rail is as wide as its widest child, and a paragraph here covered the
    // plan out to x = 476 and swallowed the presses meant for the canvas.
    const note = document.createElement('div');
    note.className = 'props-title';
    note.dataset.stairNote = '';
    note.textContent = ready
      ? `${stairWidthFt * 12}" WIDE · ${stairRailSide.toUpperCase()} BAR`
      : 'NEEDS AN OUTLINE';

    box.append(row, note);
    P.set('STAIR', box);
    stairPanelUp = true;
  };

  // ── THE FIXTURE PANEL: THE NEXT PIECE'S SIZE (jb, 2 Dec 2026) ──────────
  //
  // "when i'm placing objects walls doors etc. can we show the OBJ PROP of
  // what will be placed so i can change it if i need to as i go". WIDTH and
  // DEPTH for the kind in hand, held per kind (fixtureNextSizes) for every
  // press after, until changed again or RESET. A run's width is its two
  // presses, so a run kind offers DEPTH only. A KITCHEN or WASHROOM set
  // drops its own pieces at their own sizes and says so.
  // ── THE LINE KEY'S PANEL: THE NEXT LINE'S LOOK (jb, 28 Dec 2026) ───────
  //
  // "when i pick LINE on the drafting menu in section, can the OJ/PROP come
  // up so i can adjust it prior to drawing the line ... if not we should
  // also do it in the other areas". The held line's own chips -- WEIGHT,
  // STYLE, LINE or CONSTRUCTION LINE, COLOUR -- on the plan and on every
  // view. LINE / CONSTRUCTION is this pick's; the D's keep what L starts as.
  // ARROWS stay a drawn line's own, never the next one's.
  let linePanelUp = false;
  const showLineToolProps = () => {
    const P = window.ModelProps;
    if (!P || !window.DraftLineStyles) return;
    const next = { ...lineStyleDefaults(), ...lineConstructionField() };
    const node = linePropsNode([next], {
      next: true,
      refresh: () => { showLineToolProps(); paint(); },
      lengthOf: () => 0,
      write: patch => {
        if ('constructionLine' in patch) { setLineConstruction(patch.constructionLine === true); return; }
        setLineDefaults(patch);
      },
      note: 'FOR THE NEXT LINES YOU DRAW. PICK ONE ALREADY DRAWN TO CHANGE IT.',
    });
    node.dataset.lineToolPanel = '';
    P.set('LINE', node);
    linePanelUp = true;
  };
  // AND THE SHAPE KEY'S (jb, 28 Dec 2026: "area obj prop not showing on the
  // floor plan"): HATCH, LINETYPE, LINE WEIGHT and COLOUR of the next shape.
  // FLOORING, TRAY, VAULT and BULKHEAD holes ride the SHAPE tool and are born
  // without that look, so they show no panel for it.
  let shapePanelUp = false;
  const nextShapeHasLook = () => typeof floorChoice === 'undefined' || !['tray', 'vault', 'hole', 'flooring'].includes(floorChoice);
  function dropShapeToolProps() {
    if (shapePanelUp && !selectionPanelUp && !nextShapeHasLook()) showToolProps(activeTool);
  }
  const showShapeToolProps = () => {
    const P = window.ModelProps;
    if (!P) return;
    const node = elevShapePropsNode({ ...shapeStyleDefaults() }, {
      style: activeCut() ? 'solid' : 'dashed',
      write: patch => { setShapeDefaults(patch); showShapeToolProps(); paint(); },
    });
    node.dataset.shapeToolPanel = '';
    const note = document.createElement('div');
    note.className = 'props-title';
    note.textContent = 'FOR THE NEXT SHAPES YOU DRAW. PICK ONE ALREADY DRAWN TO CHANGE IT.';
    node.append(note);
    P.set('SHAPE', node);
    shapePanelUp = true;
  };
  // The LINE key's pop-up and its D's say which kind too (model/19).
  const refreshLineToolProps = () => {
    if (linePanelUp && !selectionPanelUp && activeTool === 'line') showLineToolProps();
  };
  let fixturePanelUp = false;
  const showFixtureToolProps = () => {
    const P = window.ModelProps;
    const K = window.DraftFixtureKinds;
    if (!P || !K) return;
    const box = document.createElement('div');
    box.dataset.fixtureToolPanel = '';
    const say = text => {
      const help = document.createElement('div');
      help.className = 'sel-help';
      help.textContent = text;
      box.append(help);
    };
    if (washroomPreset || kitchenPreset) {
      const label = washroomPreset ? window.DraftWashroomPresets?.PRESETS[washroomPreset]?.label
        : window.DraftKitchenPresets?.PRESETS[kitchenPreset]?.label;
      say('A SET DROPS ITS OWN PIECES AT THEIR OWN SIZES. PICK ONE AFTER TO CHANGE IT.');
      P.set(`${label || 'SET'}`, box);
      fixturePanelUp = true;
      return;
    }
    const base = K.kindFor(fixtureKindId);
    const kind = fixtureKind();
    if (!base || !kind) { P.clear(); return; }
    const own = () => (fixtureNextSizes[base.id] ||= {});
    const tidy = () => {
      const o = fixtureNextSizes[base.id];
      if (!o) return;
      if (o.widthFt === base.widthFt) delete o.widthFt;
      if (o.depthFt === base.depthFt) delete o.depthFt;
      if (!Object.keys(o).length) delete fixtureNextSizes[base.id];
    };
    const widthWord = base.id === 'sidepanel' ? 'THICKNESS' : base.id === 'rod' ? 'LENGTH' : 'WIDTH';
    const depthWord = base.id === 'rod' ? 'OFF WALL' : 'DEPTH';
    if (base.run && !window.DraftFixtureGeometry?.isBuiltIn?.(base.id)) {
      say(`${widthWord}: SET BY YOUR TWO PRESSES ALONG THE WALL`);
    } else if (base.run) {
      say(`${widthWord}: SET BY YOUR TWO PRESSES`);
    } else {
      box.append(propField(widthWord, Number(kind.widthFt) || 0, feet => {
        if (!(feet > 0)) return 'A fixture needs a width greater than zero.';
        own().widthFt = feet; tidy();
        return null;
      }, showFixtureToolProps, { inches: true }));
    }
    box.append(propField(depthWord, Number(kind.depthFt) || 0, feet => {
      if (!(feet > 0)) return 'A fixture needs a depth greater than zero.';
      own().depthFt = feet; tidy();
      return null;
    }, showFixtureToolProps, { inches: true }));
    if (fixtureNextSizes[base.id]) {
      const row = document.createElement('div');
      row.className = 'chip-row';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sel-chip';
      btn.dataset.fixtureSizeReset = '';
      btn.textContent = 'RESET SIZE';
      btn.title = `Back to the ${base.label}'s own size for the next ones`;
      btn.addEventListener('click', () => { delete fixtureNextSizes[base.id]; showFixtureToolProps(); });
      row.append(btn);
      box.append(row);
    }
    say('FOR THE NEXT ONES YOU PLACE. PICK ONE ALREADY PLACED TO CHANGE IT.');
    P.set(base.label, box);
    fixturePanelUp = true;
  };
  // TAB STEPS THE NEXT SINK CABINET 6" WIDER (jb, 4 Dec 2026: "i like that
  // tab feature for dropping the room tags... for sink start at 24" and then
  // allow the user to tab 6" wider at a time", "4' max", "24" doors"), SHIFT+
  // TAB narrower, round from 48" back to 24" as the room tag names go round.
  // Held like a typed WIDTH (fixtureNextSizes): the ghost on the pointer and
  // every press after take it. A box being typed in keeps its Tab.
  window.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || activeTool !== 'fixture' || fixtureKindId !== 'sinkbase') return;
    if (washroomPreset || kitchenPreset) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable
      || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
    const K = window.DraftFixtureKinds;
    const steps = K?.SINK_TAB_WIDTHS_FT;
    if (!steps?.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const base = K.kindFor('sinkbase');
    const now = Number(fixtureKind()?.widthFt) || base.widthFt;
    let i;
    if (event.shiftKey) {
      i = steps.length - 1;
      for (let j = steps.length - 1; j >= 0; j -= 1) if (steps[j] < now - 1e-6) { i = j; break; }
      if (!(now > steps[0] + 1e-6)) i = steps.length - 1;
    } else {
      i = steps.findIndex(w => w > now + 1e-6);
      if (i < 0) i = 0;
    }
    const width = steps[i];
    const own = (fixtureNextSizes.sinkbase ||= {});
    if (width === base.widthFt) delete own.widthFt; else own.widthFt = width;
    if (!Object.keys(own).length) delete fixtureNextSizes.sinkbase;
    refreshFixtureToolPanel();
    paint();
    sayOnStrip(`SINK CABINET ${Math.round(width * 12)}" -- TAB / SHIFT+TAB for 6" wider or narrower (24" to 48"), then click it onto a wall.`);
  });
  // THE CHIPS AND A RUN'S FIRST PRESS re-sync the fixture panel; the size
  // box follows them, unless a picked thing's panel is the one on screen.
  refreshFixtureToolPanel = () => {
    if (fixturePanelUp && !selectionPanelUp && activeTool === 'fixture') showFixtureToolProps();
  };

  // ── A PANEL BUILT ON ONE LEVEL IS STALE ON THE NEXT ─────────────────────
  //
  // showBeamProps reads the active level to decide which floor it would frame
  // and whether it can, so its sentence and its greying belong to the level
  // it was built on. goToLevel rebuilt the chrome and repainted and left the
  // panel exactly as it was -- the button could sit disabled on a level where
  // it would work, or offer to frame a floor the drafter had just left.
  //
  // It did not matter until AUTO BEAM: ROOF, FENESTRATION and DIMENSION all
  // describe the NEXT thing placed rather than the level, so their panels read
  // the same everywhere.
  //
  // ONLY WHEN A TOOL PANEL IS THE ONE ON SCREEN. A selection panel describes a
  // thing, not a level, and rebuilding the tool's over the top of it would
  // take away what the drafter is reading.
  const refreshToolPropsOnLevel = () => {
    if (toolPanelUp()) showToolProps(activeTool);
  };
  // WHETHER THE BOX IS HOLDING THE ARMED TOOL'S PANEL, which is what OBJ /
  // PROP copies while nothing picked has taken it over.
  const toolPanelUp = () => roofPanelUp || openingPanelUp || dimensionPanelUp || beamPanelUp
    || stairPanelUp || notePanelUp || wallPanelUp || dormerPanelUp || fixturePanelUp || linePanelUp || shapePanelUp;
  objToolPanelUp = toolPanelUp;

  const showToolProps = tool => {
    if (tool === 'roof') { showRoofProps(); return; }
    if (tool === 'dormer') { showDormerProps(); return; }
    if (tool === 'wall') { showWallProps(); return; }
    if (tool === 'fenestration') { showOpeningProps(); return; }
    if (tool === 'dimension') { showDimensionProps(); return; }
    // COLUMN AND BEAM SHARE ONE PANEL, because AUTO BEAM places both and a
    // drafter reaching for either is reaching for the same button. Movie's
    // own placement -- "the AUTOBEAM/COLUMN should be available in the build/
    // BEAM & COLUMN buttons" -- rather than a tidy-up.
    if (tool === 'beam' || tool === 'column') { showBeamProps(); return; }
    if (tool === 'stair') { showStairProps(); return; }
    if (tool === 'annotation') { showNoteProps(); return; }
    if (tool === 'fixture') { showFixtureToolProps(); return; }
    if (tool === 'line') { showLineToolProps(); return; }
    if (tool === 'shape' && nextShapeHasLook()) { showShapeToolProps(); return; }
    // Only clear what this panel put there. A COLUMN's or a BEAM's own rows
    // belong to the SELECTION, which a tool change does not touch, and
    // clearing them here would blank a panel the drafter is reading.
    //
    // EACH PANEL CLEARS ITS OWN, and the two flags are not one flag: arming
    // ROOF from FENESTRATION has to take the opening rows down and put the
    // roof rows up, which a single `panelUp` would get right by luck and a
    // shared `clear()` before both branches would get wrong the moment a
    // third panel arrived that does not want clearing.
    if (roofPanelUp) { window.ModelProps.clear(); roofPanelUp = false; }
    if (openingPanelUp) { window.ModelProps.clear(); openingPanelUp = false; }
    if (wallPanelUp) { window.ModelProps.clear(); wallPanelUp = false; }
    if (dimensionPanelUp) { window.ModelProps.clear(); dimensionPanelUp = false; }
    if (beamPanelUp) { window.ModelProps.clear(); beamPanelUp = false; }
    if (stairPanelUp) { window.ModelProps.clear(); stairPanelUp = false; }
    if (notePanelUp) { window.ModelProps.clear(); notePanelUp = false; }
    if (dormerPanelUp) { window.ModelProps.clear(); dormerPanelUp = false; }
    if (fixturePanelUp) { window.ModelProps.clear(); fixturePanelUp = false; }
    if (linePanelUp) { window.ModelProps.clear(); linePanelUp = false; }
    if (shapePanelUp) { window.ModelProps.clear(); shapePanelUp = false; }
  };

  toolListeners.push(tool => {
    // ARMING A TOOL TAKES DOWN A PANEL THE SELECTION PUT UP, so the box
    // describes the thing the drafter just reached for. The three flags above
    // stay each panel's own -- that ruling holds -- and this is a fourth
    // owner, not a shared clear(): the selection's panel is the only one a
    // tool change must always take down, because the others ARE the tool.
    if (selectionPanelUp) { window.ModelProps.clear(); selectionPanelUp = false; }
    showToolProps(tool);
    // A PANEL RAISES ITS FLAG AFTER IT WRITES, so the window's copy is made
    // once the flag is up.
    renderObjProp();
  });
  deleteButton.addEventListener('click', pressDelete);
  if (undoButton) undoButton.addEventListener('click', () => { if (!modalUp()) pressUndo(); });
  // The storey arrows, guarded the same way: the sign covers this strip, so a
  // press that arrives while it is up did not come from a drafter who could
  // see the button.
  if (levelUpButton) levelUpButton.addEventListener('click', () => { if (!modalUp()) levelStep(LEVEL_UP); });
  if (levelDownButton) levelDownButton.addEventListener('click', () => { if (!modalUp()) levelStep(LEVEL_DOWN); });
  if (copyButton) copyButton.addEventListener('click', () => { if (activeCut()) elevCopy(); else copySelection(); paint(); });
  if (pasteButton) pasteButton.addEventListener('click', () => { if (activeCut()) elevPaste(); else pasteHeld(); });
  if (pasteLevelButton) pasteLevelButton.addEventListener('click', () => { pasteHeld({ thisLevel: true }); });

