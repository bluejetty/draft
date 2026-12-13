// MODEL.html's page script, part 34: ROOF VENT, the BUILD command.
//
// jb, 12 Dec 2026: "a BUILD feature that will be used on the roofs only when
// in use when the user clicks on a roof peak, will distibute 1ft square roof
// vents along the ridge on either side ... spaced evenly ... 1 ft from the
// ridge and min 1ft from the ext wall (int. line) and allow the user to
// delete and move them afterwards". His answers, shown the plan: a plain
// 1'-0" square ("not the inner square"), no dimensions, hip ends 1'-0" in
// from the ridge's end, spacing 5'-0" to 10'-0". roof-vents.js holds the
// rules and the even spacing; this part is the tool, the plan and the drag.
//
// ON THE ROOF PLAN ONLY. A click by a ridge lays its two rows; a click on a
// ridge that has vents already lays that ridge's set fresh (UNDO puts the old
// ones back). Picked with the SELECT arrow, a vent is dragged anywhere, slid
// by the arrows or MOVE, and DELETE takes it off.
//
// Loaded after part 33 and sharing the page's scope.

(() => {
  const RVX = () => window.DraftRoofVents;
  const RV_G = () => window.DraftGeometry2D;
  const RV_REACH_PX = 14;

  const rvAll = () => (drawing && Array.isArray(drawing.roofVents) ? drawing.roofVents : []);
  const isVent = item => rvAll().includes(item);
  const rvOffBoard = () => !drawing || (typeof boneyardActive !== 'undefined' && boneyardActive);
  const rvViewOk = () => !rvOffBoard() && activeLevelId() === ROOF_LEVEL_ID;
  const rvList = () => (rvViewOk() ? rvAll().filter(v => Number(v.levelId) === ROOF_LEVEL_ID) : []);

  const rvPxPerFt = () => {
    const a = toS({ x: 0, y: 0, z: 0 }), b = toS({ x: 1, y: 0, z: 0 });
    return Math.hypot(b.x - a.x, b.y - a.y) || 1;
  };

  // ── THE RIDGES ON THE ROOF PLAN ─────────────────────────────────────────
  const kindOf = roof => i => {
    const k = roof.edges && roof.edges[i];
    return k === 'joint' ? 'joint' : (k === 'gable' ? 'gable' : 'eave');
  };
  const rvRidges = () => {
    const G = RV_G();
    const seen = new Map();
    roofs().forEach(roof => {
      if ((roof.points || []).length < 3) return;
      let arcs = [];
      try { arcs = G.roofSkeleton(roof); } catch (e) { arcs = []; }
      RVX().ridgesOf(roof, arcs, kindOf(roof)).forEach(r => {
        const key = RVX().ridgeKey(r);
        const was = seen.get(key);
        // One ridge two busted pieces share: a hip's end on either counts.
        if (was) { was.aOnEdge = was.aOnEdge && r.aOnEdge; was.bOnEdge = was.bOnEdge && r.bOnEdge; return; }
        seen.set(key, { ...r, key, roof });
      });
    });
    return [...seen.values()];
  };
  const ridgeAt = at => {
    const reach = RV_REACH_PX / rvPxPerFt();
    let best = null, bestD = Infinity;
    rvRidges().forEach(r => {
      const d = RVX().distToRidge(r, at);
      if (d <= reach && d < bestD) { best = r; bestD = d; }
    });
    return best;
  };

  // THE WALLS THE ROOF STANDS ON, both faces of each, as the roof plan draws
  // them (geometry-2d roofPlanWalls; model/01 paints them the same way).
  const wallFaces = () => {
    const G = RV_G();
    if (!G.roofPlanWalls) return [];
    const tops = G.roofPlanWalls({ walls: drawing.walls || [], outlines: drawing.outlines || [],
      floors: drawing.floors || [], levels: drawing.levels || [] });
    const thick = openingThicknessFt();
    return tops.flatMap(w => {
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, len = Math.hypot(dx, dz);
      if (!(len > 1e-6)) return [];
      const n = { x: -dz / len, z: dx / len };
      const t = Number(thick(w)) || 0.5;
      const { startOff, endOff } = G.wallFaceOffsets(w, t);
      return [startOff, endOff].map(o => ({
        a: { x: w.start.x + n.x * o, z: w.start.z + n.z * o },
        b: { x: w.end.x + n.x * o, z: w.end.z + n.z * o },
      }));
    });
  };
  const rvInRing = (pts, p) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  // The vents one ridge takes; a centre off every roof (a row past a busted
  // piece with no neighbour) is left out.
  const rvLayout = ridge => {
    const shown = roofs().filter(r => (r.points || []).length >= 3);
    return RVX().layout(ridge, { faces: wallFaces(), outline: ridge.roof.points })
      .filter(v => shown.some(r => rvInRing(r.points, v.point)));
  };

  // ── PLACING ─────────────────────────────────────────────────────────────
  const rvFtIn = v => (window.DraftFormatters?.formatArchitecturalInches
    ? window.DraftFormatters.formatArchitecturalInches(Math.round(v * 12 * 16) / 16) : `${v.toFixed(2)}'`);
  const rvPlace = at => {
    if (!rvViewOk()) { sayOnStrip('ROOF VENT goes on the ROOF plan, along a ridge.'); return; }
    const ridge = ridgeAt(at);
    if (!ridge) { sayOnStrip('ROOF VENT: click on a ridge (the level line along the top of a roof), not a hip or valley.'); return; }
    const laid = rvLayout(ridge);
    if (!laid.length) { sayOnStrip('ROOF VENT: that ridge is too short for a vent 1\'-0" in from its ends and walls.'); return; }
    drawing.roofVents = Array.isArray(drawing.roofVents) ? drawing.roofVents : [];
    const list = drawing.roofVents;
    const removed = list.map((item, index) => ({ item, index })).filter(({ item }) => item.ridge === ridge.key);
    removed.slice().reverse().forEach(({ index }) => list.splice(index, 1));
    const added = laid.map(v => ({
      id: newDrawingItemId('roofvent'), levelId: ROOF_LEVEL_ID,
      point: v.point, rot: v.rot, ...(ridge.roof.id ? { roofId: String(ridge.roof.id) } : {}), ridge: ridge.key,
    }));
    list.push(...added);
    undoStack.push({ kind: 'replace-items', list, added, removed });
    markDirty();
    const perSide = laid.filter(v => v.side === 1).length;
    const xs = laid.filter(v => v.side === 1).map(v => v.point);
    const gap = xs.length > 1 ? Math.hypot(xs[1].x - xs[0].x, xs[1].z - xs[0].z) : 0;
    sayOnStrip(`ROOF VENT: ${perSide} a side${gap ? ` @ ${rvFtIn(gap)}` : ''}${removed.length ? ' (laid fresh, UNDO puts the old ones back)' : ''}. Pick one to drag it or DELETE it.`);
    paint();
  };
  toolListeners.push(next => {
    if (next !== 'roofvent') return;
    if (!rvViewOk()) {
      sayOnStrip('ROOF VENT goes on the ROOF plan -- go to it first.');
      setTimeout(() => { if (activeTool === 'roofvent') setTool(RESTING_TOOL); }, 0);
      return;
    }
    sayOnStrip('ROOF VENT: click a ridge. 1\'-0" vents each side, 1\'-0" off it, evenly 5\'-0" to 10\'-0" apart, 1\'-0" in from the walls.');
  });

  // ── THE PLAN ────────────────────────────────────────────────────────────
  const rvPath = (c, pts) => {
    c.beginPath();
    pts.map(p => toS({ x: p.x, y: 0, z: p.z })).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
  };
  const rvPicked = v => selection.some(en => en.item === v);
  const rvPaintAll = c => {
    if (!drawing) return;
    const says = [];
    if (rvViewOk()) {
      const ink = skin['draw-wall-edge'] || skin['ink-primary'] || '#222';
      rvList().forEach(v => {
        const ring = RVX().corners(v);
        c.save();
        rvPath(c, ring);
        c.fillStyle = skin['surface-page'] || '#ffffff';
        c.fill();
        c.strokeStyle = ink;
        c.lineWidth = 1.25;
        c.stroke();
        if (rvPicked(v)) {
          c.strokeStyle = typeof selectInk === 'function' ? selectInk() : (skin['draw-selected'] || '#d4500a');
          c.globalAlpha = 0.55;
          c.lineWidth = 5;
          c.lineJoin = 'round';
          rvPath(c, ring);
          c.stroke();
        }
        c.restore();
        says.push({ id: v.id, x: v.point.x, z: v.point.z, ridge: v.ridge || null });
      });
      // THE RIDGE UNDER THE HAND lights while the tool is up.
      if (activeTool === 'roofvent' && typeof cursorWorld !== 'undefined' && cursorWorld) {
        const r = ridgeAt(cursorWorld);
        if (r) {
          const a = toS({ x: r.a.x, y: 0, z: r.a.z }), b = toS({ x: r.b.x, y: 0, z: r.b.z });
          c.save();
          c.strokeStyle = skin['draw-selected'] || '#d4500a';
          c.globalAlpha = 0.6;
          c.lineWidth = 4;
          c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
          c.globalAlpha = 0.35;
          c.lineWidth = 1;
          c.setLineDash([4, 3]);
          rvLayout(r).forEach(v => { rvPath(c, RVX().corners(v)); c.stroke(); });
          c.restore();
        }
      }
    }
    if (canvas && canvas.setAttribute) canvas.setAttribute('data-roof-vents', JSON.stringify(says));
  };

  // ── PICKING ─────────────────────────────────────────────────────────────
  const rvFootprintOf = v => RVX().corners(v);
  // A little more than the square itself, so a 1'-0" vent is easy to catch.
  const ventAt = p => {
    const pad = 4 / rvPxPerFt();
    return rvList().slice().reverse().find(v => {
      const a = -(Number(v.rot) || 0), dx = p.x - v.point.x, dz = p.z - v.point.z;
      const lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a);
      return Math.abs(lx) <= 0.5 + pad && Math.abs(lz) <= 0.5 + pad;
    }) || null;
  };

  // ── DRAGGED ─────────────────────────────────────────────────────────────
  // SEVERAL PICKED MOVE TOGETHER (jb, 13 Dec 2026, a COPY of several pasted
  // and dragged where they go, as the electric symbols do): the one pressed
  // goes under the pointer, the others keep their distance from it.
  const rvRound = v => Math.round(v * 192) / 192;
  const rvGrab = p => {
    const vent = ventAt(p);
    if (!vent || !rvPicked(vent)) return null;
    const others = selection.filter(en => en.type === 'roofvent' && en.item !== vent && isVent(en.item) && en.item.point)
      .map(en => ({ item: en.item, before: JSON.parse(JSON.stringify(en.item)), from: { ...en.item.point } }));
    return { vent, before: JSON.parse(JSON.stringify(vent)), from: { ...vent.point },
      off: { x: p.x - vent.point.x, z: p.z - vent.point.z }, others };
  };
  const rvDragTo = (md, p) => {
    const live = typeof snapLive === 'function' && snapLive();
    const node = live && typeof snapNodeAt === 'function' ? snapNodeAt(p) : null;
    const at = node ? { x: node.x, z: node.z } : { x: p.x - md.off.x, z: p.z - md.off.z };
    md.lit = node ? { pt: { x: node.x, y: 0, z: node.z }, node: true } : null;
    md.vent.point = { x: rvRound(at.x), z: rvRound(at.z) };
    const from = md.from || md.before.point;
    const dx = md.vent.point.x - from.x, dz = md.vent.point.z - from.z;
    (md.others || []).forEach(o => { o.item.point = { x: rvRound(o.from.x + dx), z: rvRound(o.from.z + dz) }; });
  };
  const rvDragEnd = md => {
    const edits = [{ item: md.vent, before: md.before }, ...(md.others || [])]
      .filter(({ item, before }) => JSON.stringify(item) !== JSON.stringify(before))
      .map(({ item, before }) => ({ item, before }));
    if (!edits.length) return;
    undoStack.push({ kind: 'props', edits });
    markDirty();
    sayOnStrip(edits.length > 1 ? `${edits.length} ROOF VENTS moved.` : 'ROOF VENT moved.');
  };

  // ── COPY AND PASTE (jb, 13 Dec 2026: "also can i copy a 'roof vent and
  // paste (like how the elec stuff is pasted) so i can place them wherever
  // else i need them") ─────────────────────────────────────────────────────
  // pasteHeld (model/08) hands each copy here. It lands on the ROOF plan
  // only, 2'-0" over from the one copied, along its own row, so it is not
  // laid on the original; from there it is dragged where it goes. It is the
  // drafter's own: no ridge key, so ROOF VENT clicked again on that ridge
  // lays the ridge's set fresh without taking the pasted one off.
  const RV_PASTE_STEP_FT = 2;
  const rvPasted = (copy, raw, { nudge = true, levelId } = {}) => {
    if (Number(levelId) !== ROOF_LEVEL_ID || !raw || !raw.point) return false;
    copy.levelId = ROOF_LEVEL_ID;
    delete copy.ridge;
    const a = Number(raw.rot) || 0;
    const by = nudge ? RV_PASTE_STEP_FT : 0;
    copy.point = { x: rvRound(raw.point.x + Math.cos(a) * by), z: rvRound(raw.point.z + Math.sin(a) * by) };
    return true;
  };

  // ── THE PANEL ───────────────────────────────────────────────────────────
  const rvPanel = items => {
    const vents = items.filter(isVent);
    if (!vents.length) return null;
    const box = document.createElement('div');
    box.dataset.roofVentPanel = '';
    const d = document.createElement('div');
    d.className = 'sel-help';
    d.textContent = '1\'-0" x 1\'-0" ROOF VENT. DRAG TO MOVE, DELETE TO TAKE OFF. ROOF VENT AGAIN ON THE RIDGE LAYS ITS SET FRESH.';
    box.append(d);
    return { title: vents.length > 1 ? `${vents.length} ROOF VENTS` : 'ROOF VENT', node: box };
  };

  window.ModelRoofVents = Object.freeze({
    all: rvAll, list: rvList, isVent, place: rvPlace, paint: rvPaintAll, at: ventAt, panel: rvPanel,
    grab: rvGrab, dragTo: rvDragTo, dragEnd: rvDragEnd, footprintOf: rvFootprintOf, ridges: rvRidges, ridgeAt,
    layout: rvLayout, viewOk: rvViewOk, pasted: rvPasted,
  });

  // ── THE ROOF KEY'S POP-UP (jb, 13 Dec 2026: "can we put the roof vent
  // button as a subbutton of the roof button, make 2 subbuttons 1 for roof
  // and 1 for the vents (will probably add more later") ─────────────────────
  // ROOF VENT lost its own key on the BUILD pane: hovering the ROOF key shows
  // ROOF and ROOF VENT beside it, the ROOM TAG key's pop-up again (model/14).
  // A plain press on the key, or O, is ROOF as it always was; on a tablet a
  // press opens the pop-up as well. The ROOF key stays lit while any of its
  // choices is up.
  //
  // MORE GO IN THIS LIST: one line, a tool id from tool-roster.js (put it in
  // no group there, so it has no key of its own) and the pop-up builds its
  // button from tool-icons.js's face and sentence for that id.
  const ROOF_POP_CHOICES = Object.freeze([
    Object.freeze({ tool: 'roof', label: 'ROOF' }),
    Object.freeze({ tool: 'roofvent', label: 'ROOF VENT' }),
  ]);
  const ROOF_POP_KEY = '[data-tool-key="roof"]';
  const roofPop = document.createElement('div');
  roofPop.id = 'roof-pop';
  roofPop.dataset.roofPop = '';
  roofPop.setAttribute('role', 'menu');
  roofPop.setAttribute('aria-label', ROOF_POP_CHOICES.map(c => c.label.toLowerCase()).join(' or '));
  roofPop.hidden = true;
  const roofPopTitle = c => {
    const icons = window.DraftToolIcons, roster = window.DraftToolRoster;
    let key = '';
    try { key = roster ? roster.keyFor(c.tool, roster.bindings()) : ''; } catch (e) { key = ''; }
    return icons ? icons.title(c.label, key, c.tool) : c.label;
  };
  ROOF_POP_CHOICES.forEach(c => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'menuitem');
    btn.dataset.roofPopChoice = c.tool;
    btn.title = roofPopTitle(c);
    btn.innerHTML = window.DraftToolIcons ? window.DraftToolIcons.svg(c.tool) : '';
    const name = document.createElement('span');
    name.textContent = c.label;
    btn.append(name);
    roofPop.append(btn);
  });
  document.body.append(roofPop);
  const roofKey = () => document.querySelector(ROOF_POP_KEY);
  const roofPopTools = new Set(ROOF_POP_CHOICES.map(c => c.tool));
  let roofPopTimer = null;
  const markRoofChoice = () => {
    const key = roofKey();
    if (key && activeTool !== 'roof' && roofPopTools.has(activeTool)) {
      key.setAttribute('aria-pressed', 'true');
      key.dataset.roofChoice = activeTool;
    } else if (key) delete key.dataset.roofChoice;
    roofPop.querySelectorAll('[data-roof-pop-choice]').forEach(btn => {
      btn.classList.toggle('lit', btn.dataset.roofPopChoice === activeTool);
    });
  };
  toolListeners.push(() => setTimeout(markRoofChoice, 0));
  const closeRoofPop = () => { clearTimeout(roofPopTimer); if (!roofPop.hidden) roofPop.hidden = true; };
  const openRoofPop = () => {
    clearTimeout(roofPopTimer);
    const key = roofKey();
    if (!key || key.disabled || !drawing) return;
    markRoofChoice();
    roofPop.hidden = false;
    const r = key.getBoundingClientRect();
    const w = roofPop.offsetWidth, hh = roofPop.offsetHeight;
    const right = r.right + 4 + w <= window.innerWidth - 4;
    roofPop.style.left = `${Math.max(4, right ? r.right + 4 : r.left - w - 4)}px`;
    roofPop.style.top = `${Math.max(4, Math.min(r.top + r.height / 2 - hh / 2, window.innerHeight - hh - 4))}px`;
  };
  const leaveRoofPop = () => { clearTimeout(roofPopTimer); roofPopTimer = setTimeout(closeRoofPop, 250); };
  // A CHOICE ARMS ITS TOOL -- never toggles it down.
  const pickRoofChoice = tool => {
    closeRoofPop();
    if (!roofPopTools.has(tool)) return;
    if (typeof detailsToolRefused === 'function' && detailsToolRefused(tool)) {
      sayOnStrip(`${toolName(tool).toUpperCase()} is not in a DETAILS LIBRARY \u2014 details are drawn with the DRAW / EDIT keys.`);
      return;
    }
    if (activeTool !== tool) setTool(tool); else markRoofChoice();
  };
  roofPop.querySelectorAll('[data-roof-pop-choice]').forEach(btn => {
    btn.addEventListener('click', () => pickRoofChoice(btn.dataset.roofPopChoice));
  });
  roofPop.addEventListener('pointerenter', () => clearTimeout(roofPopTimer));
  roofPop.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') leaveRoofPop(); });
  const overRoofKey = e => (e.target instanceof Element && e.target.closest(ROOF_POP_KEY)) || null;
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch' || !overRoofKey(e)) return;
    if (e.relatedTarget instanceof Element && overRoofKey({ target: e.relatedTarget }) && !roofPop.hidden) return;
    openRoofPop();
  });
  document.addEventListener('pointerout', e => {
    if (e.pointerType === 'touch' || !overRoofKey(e)) return;
    if (e.relatedTarget instanceof Element
      && (overRoofKey({ target: e.relatedTarget }) || roofPop.contains(e.relatedTarget))) return;
    leaveRoofPop();
  });
  // A PRESS ON THE KEY IS THE PLAIN ROOF, as it always was; a tablet's
  // press opens the pop-up as well, there being no hover.
  document.addEventListener('pointerup', e => {
    if (!overRoofKey(e)) return;
    if (e.pointerType === 'touch') setTimeout(openRoofPop, 0); else closeRoofPop();
  });
  window.addEventListener('pointerdown', e => {
    if (roofPop.hidden || roofPop.contains(e.target) || overRoofKey(e)) return;
    closeRoofPop();
  }, true);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !roofPop.hidden) { closeRoofPop(); e.stopPropagation(); } }, true);
  window.ModelRoofPop = Object.freeze({ choices: ROOF_POP_CHOICES, open: openRoofPop, close: closeRoofPop });
  if (typeof paint === 'function') paint();
})();
