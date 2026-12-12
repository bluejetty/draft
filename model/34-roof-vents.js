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
  const rvGrab = p => {
    const vent = ventAt(p);
    if (!vent || !rvPicked(vent)) return null;
    return { vent, before: JSON.parse(JSON.stringify(vent)), off: { x: p.x - vent.point.x, z: p.z - vent.point.z } };
  };
  const rvDragTo = (md, p) => {
    const live = typeof snapLive === 'function' && snapLive();
    const node = live && typeof snapNodeAt === 'function' ? snapNodeAt(p) : null;
    const at = node ? { x: node.x, z: node.z } : { x: p.x - md.off.x, z: p.z - md.off.z };
    md.lit = node ? { pt: { x: node.x, y: 0, z: node.z }, node: true } : null;
    md.vent.point = { x: Math.round(at.x * 192) / 192, z: Math.round(at.z * 192) / 192 };
  };
  const rvDragEnd = md => {
    if (JSON.stringify(md.vent) === JSON.stringify(md.before)) return;
    undoStack.push({ kind: 'props', edits: [{ item: md.vent, before: md.before }] });
    markDirty();
    sayOnStrip('ROOF VENT moved.');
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
    layout: rvLayout, viewOk: rvViewOk,
  });
  if (typeof paint === 'function') paint();
})();
