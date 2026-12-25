// MODEL.html's page script, part 36: SIGN, the BUILD command.
//
// jb, 17 Dec 2026, looking at an old drive-thru's renderings with its name
// raised on the front: "oh ya the 3D lettering... i should create those for
// ROUGH DRAFTER too". Fonts to be easy to add later ("once its made would it
// be easy to add more fonts"), and "pick some fairly standard basic looking
// ones that would be good for signage". signs.js holds what a sign is, the
// fonts and the letters' outlines; the 3D viewer stands them up
// (viewer/house-mesh.js buildSigns). This part is the tool, the plan, the
// panel and the drag.
//
// PLACED with one click by a wall on a floor plan: the sign goes on the face
// clicked, its middle at the click, reading "SIGN" 18" tall, its foot 8'-0"
// over the floor. OBJ / PROP opens on it to type the words and pick the
// font, the letters' height and depth, how high it hangs, how far off the
// wall and its colour. Picked, a press on it slides it along the wall (onto
// another wall too); the arrows nudge it; DELETE takes it off.
//
// ON THE PLAN it is its footprint -- the text's width along the face, its
// depth out -- with the words written small beside it, the way they read.
//
// Loaded after part 35 and sharing the page's scope.

(() => {
  const SGX = () => window.DraftSigns;
  const SG_REACH_PX = 40;

  // ── WHERE SIGNS LIVE ────────────────────────────────────────────────────
  const sgAll = () => (drawing && Array.isArray(drawing.signs) ? drawing.signs : []);
  const isSign = item => sgAll().includes(item);
  const sgOffBoard = () => !drawing || (typeof boneyardActive !== 'undefined' && boneyardActive);
  // A floor's walls plan (any storey, the basement's too); not the ROOF.
  const sgViewOk = () => {
    if (sgOffBoard()) return false;
    const on = onActiveLevel();
    return on.viewId === 'plan' && Number(on.levelId) !== ROOF_LEVEL_ID;
  };
  const sgWalls = () => {
    if (!drawing) return [];
    const on = onActiveLevel();
    return (drawing.walls || []).filter(w => w && w.start && w.end && !w.endCapOf
      && Number(w.levelId) === Number(on.levelId) && (w.view || 'plan') === 'plan');
  };
  const sgWallOf = sign => (drawing?.walls || []).find(w => w && String(w.id) === String(sign.wallId)) || null;
  const sgList = () => {
    if (!sgViewOk()) return [];
    const lv = Number(onActiveLevel().levelId);
    return sgAll().filter(s => s && Number(s.levelId) === lv && sgWallOf(s));
  };

  // THE FONTS LOAD ON FIRST USE (signs.js): until they are in, a sign's
  // width is a guess; the plan is painted again when they arrive.
  let sgLoading = false;
  const sgFontsIn = () => {
    const list = SGX().signsOf(drawing);
    if (!list.length || sgLoading || !SGX().missing(list).length) return;
    sgLoading = true;
    SGX().load(list).then(() => { sgLoading = false; if (typeof paint === 'function') paint(); });
  };

  const sgPxPerFt = () => {
    const a = toS({ x: 0, y: 0, z: 0 }), b = toS({ x: 1, y: 0, z: 0 });
    return Math.hypot(b.x - a.x, b.y - a.y) || 1;
  };
  const sgHitAt = at => SGX().onWall(sgWalls(), at, { reachFt: SG_REACH_PX / sgPxPerFt() });
  const sgFeetInches = v => (window.DraftFormatters?.formatArchitecturalInches
    ? window.DraftFormatters.formatArchitecturalInches(Math.round(v * 16) / 16) : `${v}"`);

  // ── PLACING ─────────────────────────────────────────────────────────────
  const sgPlace = at => {
    if (!sgViewOk()) { sayOnStrip('SIGN goes on a floor plan, against a wall.'); return; }
    const hit = sgHitAt(at);
    if (!hit) { sayOnStrip('SIGN: click beside a wall, on the side the sign faces.'); return; }
    drawing.signs = Array.isArray(drawing.signs) ? drawing.signs : [];
    const sign = { id: newDrawingItemId('sign'), levelId: Number(onActiveLevel().levelId), wallId: hit.wall.id,
      alongFt: Math.round(hit.alongFt * 192) / 192, side: hit.side };
    drawing.signs.push(sign);
    undoStack.push({ kind: 'add-item', list: drawing.signs, item: sign });
    markDirty();
    sgFontsIn();
    setTool(RESTING_TOOL);
    setSelection([{ type: 'sign', item: sign }]);
    sayOnStrip('SIGN placed. Type its words in OBJ / PROP; drag it along the wall. It stands up in ROUGH 3D.');
    if (typeof showSelectionProps === 'function') showSelectionProps();
    paint();
  };
  // ON AN ELEVATION (jb, 17 Dec 2026: "we should allow them to do this
  // command in an elevation"): a press on a wall face seen there hangs the
  // sign on that face, its letters centred on the press -- across, and up
  // and down. cut-view.js elevationWallAt says which face the press is on,
  // from the same list the elevation was painted from.
  const sgOnElevation = () => !sgOffBoard() && typeof activeCut === 'function' && !!activeCut();
  const sgPlaceOnElevation = (raw, cut) => {
    let hit = null;
    try { hit = window.DraftCutView.elevationWallAt(cutEnv(), cut, raw.u, raw.e); } catch (e) { hit = null; }
    if (!hit) { sayOnStrip('SIGN: press on a wall seen on this elevation, where the middle of the letters goes.'); return; }
    drawing.signs = Array.isArray(drawing.signs) ? drawing.signs : [];
    const D = SGX().DEFAULTS;
    const baseIn = Math.round(((raw.e - hit.floorTop) * 12 - D.heightIn / 2) * 4) / 4;
    const sign = { id: newDrawingItemId('sign'), levelId: hit.levelId, wallId: hit.wall.id,
      alongFt: Math.round(hit.alongFt * 192) / 192, side: hit.side };
    if (baseIn !== D.baseIn) sign.baseIn = Math.max(SGX().LIMITS.baseIn[0], Math.min(SGX().LIMITS.baseIn[1], baseIn));
    drawing.signs.push(sign);
    undoStack.push({ kind: 'add-item', list: drawing.signs, item: sign });
    markDirty();
    sgFontsIn();
    setTool(RESTING_TOOL);
    setSelection([{ type: 'sign', item: sign }]);
    sayOnStrip(`SIGN placed, its foot ${sgFeetInches(SGX().valueOf(sign, 'baseIn'))} over the floor. Type its words in OBJ / PROP.`);
    if (typeof showSelectionProps === 'function') showSelectionProps();
    paint();
  };
  // ── PICKED AND DRAGGED ON AN ELEVATION ──────────────────────────────────
  // jb, 17 Dec 2026: "allow it to be selected and moved on the plan and
  // elevation views both". Its box on the elevation -- the letters' width
  // across, foot to capitals' top -- in the view's feet (u along, e up),
  // worked out the way cut-view.js draws it. A press inside picks it; a
  // drag slides it along its wall (onto no other) and up and down: across
  // is alongFt, up is baseIn. One UNDO step for the drag.
  const sgElevBox = (sign, cut) => {
    const wall = sgWallOf(sign), F = wall && SGX().frame(sign, wall);
    const CV = window.DraftCutView;
    if (!F || !cut || !cut.dirVec || !CV) return null;
    const dir = cut.dirVec;
    if (F.out.x * dir.x + F.out.z * dir.z < 0.05) return null;
    let stack = null;
    try { stack = CV.sectionLevelStack(cutEnv()); } catch (e) { stack = null; }
    const level = (stack?.floors || []).find(l => Number(l.id) === Number(sign.levelId));
    const floorTop = level ? level.floorTop
      : (Number(sign.levelId) === 1 && stack?.foundation ? stack.foundation.slabTop : null);
    if (!Number.isFinite(floorTop)) return null;
    const ax = CV.cutAxis(cut);
    const d = SGX().valueOf(sign, 'depthIn') / 12, half = SGX().widthFt(sign) / 2;
    const u = p => p.x * ax.x + p.z * ax.z;
    const ua = u(F.at(-half, d)), ub = u(F.at(half, d));
    const foot = floorTop + SGX().valueOf(sign, 'baseIn') / 12;
    // How far across the view one foot along its wall moves it.
    const fr = F.wallFrame;
    return { lo: Math.min(ua, ub), hi: Math.max(ua, ub), foot, top: foot + SGX().valueOf(sign, 'heightIn') / 12,
      floorTop, du: fr ? fr.u.x * ax.x + fr.u.z * ax.z : 0 };
  };
  const sgElevList = () => {
    const cut = sgOnElevation() ? activeCut() : null;
    return cut ? sgAll().filter(s => sgWallOf(s)) : [];
  };
  const sgElevSignAt = (raw, cut) => {
    const pad = elevFrame && elevFrame.pxPerFt > 0 ? 4 / elevFrame.pxPerFt : 0.2;
    return sgElevList().slice().reverse().find(s => {
      const b = sgElevBox(s, cut);
      return b && raw.u >= b.lo - pad && raw.u <= b.hi + pad && raw.e >= b.foot - pad && raw.e <= b.top + pad;
    }) || null;
  };
  let sgElevDrag = null;
  const sgElevPress = (e, raw, cut) => {
    const sign = sgElevSignAt(raw, cut);
    if (!sign) return false;
    setSelection([{ type: 'sign', item: sign }]);
    if (typeof showSelectionProps === 'function') showSelectionProps();
    const b = sgElevBox(sign, cut);
    sgElevDrag = { sign, cut, before: JSON.parse(JSON.stringify(sign)), from: raw,
      along: Number(sign.alongFt) || 0, baseIn: SGX().valueOf(sign, 'baseIn'), du: b ? b.du : 0,
      sx: e.clientX, sy: e.clientY, moved: false };
    sayOnStrip('SIGN -- drag it along the wall or up and down; DELETE takes it off.');
    paint();
    return true;
  };
  window.addEventListener('pointermove', e => {
    const d = sgElevDrag;
    if (!d || !elevFrame || !canvas) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return;
    d.moved = true;
    const rect = canvas.getBoundingClientRect();
    const u = elevFrame.uMin + (e.clientX - rect.left - elevFrame.x0) / elevFrame.pxPerFt;
    const ev = elevFrame.yTop - (e.clientY - rect.top - elevFrame.y0) / elevFrame.pxPerFt;
    const wall = sgWallOf(d.sign), fr = wall && window.DraftWindowWells ? window.DraftWindowWells.wallFrame(wall) : null;
    if (fr && Math.abs(d.du) > 1e-6) {
      const along = d.along + (u - d.from.u) / d.du;
      d.sign.alongFt = Math.round(Math.max(0, Math.min(fr.len, along)) * 192) / 192;
    }
    const L = SGX().LIMITS.baseIn;
    const base = Math.round((d.baseIn + (ev - d.from.e) * 12) * 4) / 4;
    d.sign.baseIn = Math.max(L[0], Math.min(L[1], base));
    if (d.sign.baseIn === SGX().DEFAULTS.baseIn) delete d.sign.baseIn;
    paint();
  });
  window.addEventListener('pointerup', () => {
    const d = sgElevDrag;
    sgElevDrag = null;
    if (!d || !d.moved || JSON.stringify(d.sign) === JSON.stringify(d.before)) return;
    undoStack.push({ kind: 'props', edits: [{ item: d.sign, before: d.before }] });
    markDirty();
    sayOnStrip(`SIGN moved: its foot ${sgFeetInches(SGX().valueOf(d.sign, 'baseIn'))} over the floor.`);
    sgRefresh();
    paint();
  });
  const sgPaintElevation = c => {
    if (!elevFrame || !sgOnElevation()) return;
    const cut = activeCut();
    const px = (u, ev) => ({ x: elevFrame.x0 + (u - elevFrame.uMin) * elevFrame.pxPerFt, y: elevFrame.y0 + (elevFrame.yTop - ev) * elevFrame.pxPerFt });
    sgElevList().filter(sgPicked).forEach(s => {
      const b = sgElevBox(s, cut);
      if (!b) return;
      const a = px(b.lo, b.top), z = px(b.hi, b.foot);
      c.save();
      c.strokeStyle = typeof selectInk === 'function' ? selectInk() : (skin['draw-selected'] || '#d4500a');
      c.globalAlpha = 0.7;
      c.lineWidth = 2;
      c.setLineDash([5, 3]);
      c.strokeRect(a.x - 3, a.y - 3, z.x - a.x + 6, z.y - a.y + 6);
      c.restore();
    });
  };

  toolListeners.push(next => {
    if (next !== 'sign') return;
    if (sgOnElevation()) {
      sgFontsIn();
      sayOnStrip('SIGN: press on a wall face on this elevation, where the middle of the letters goes.');
      return;
    }
    if (!sgViewOk()) {
      sayOnStrip('SIGN goes on a floor plan or an elevation -- go to one first.');
      setTimeout(() => { if (activeTool === 'sign') setTool(RESTING_TOOL); }, 0);
      return;
    }
    sgFontsIn();
    sayOnStrip('SIGN: click beside a wall, on the side the letters face. Its middle goes at the click.');
  });

  // ── THE PLAN ────────────────────────────────────────────────────────────
  const sgPath = (c, pts) => {
    c.beginPath();
    pts.map(p => toS({ x: p.x, y: 0, z: p.z })).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
  };
  const sgPicked = s => selection.some(en => en.item === s);
  // The words written beside its footprint, along the face, upright.
  const sgLabel = (c, sign, wall, ink) => {
    const F = SGX().frame(sign, wall);
    if (!F) return;
    const d = SGX().valueOf(sign, 'depthIn') / 12;
    const at = toS({ ...F.at(0, d), y: 0 });
    const r0 = toS({ x: F.o.x, y: 0, z: F.o.z }), r1 = toS({ ...F.at(1, 0), y: 0 });
    let ang = Math.atan2(r1.y - r0.y, r1.x - r0.x);
    if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
    const o0 = toS({ ...F.at(0, 0), y: 0 }), o1 = toS({ ...F.at(0, 1), y: 0 });
    const ox = o1.x - o0.x, oy = o1.y - o0.y, ol = Math.hypot(ox, oy) || 1;
    c.save();
    c.translate(at.x + ox / ol * 9, at.y + oy / ol * 9);
    c.rotate(ang);
    c.font = '600 10px "Barlow Condensed", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = ink;
    c.fillText(SGX().valueOf(sign, 'text') || ' ', 0, 0);
    c.restore();
  };
  const sgPaintAll = c => {
    if (!drawing) return;
    const says = [];
    if (sgViewOk()) {
      sgFontsIn();
      const ink = skin['draw-wall-edge'] || skin['ink-primary'] || '#222';
      sgList().forEach(sign => {
        const wall = sgWallOf(sign);
        const ring = SGX().footprint(sign, wall);
        if (!ring) return;
        c.save();
        sgPath(c, ring);
        c.fillStyle = SGX().valueOf(sign, 'colour');
        c.fill();
        c.strokeStyle = ink;
        c.lineWidth = 1.5;
        c.stroke();
        if (sgPicked(sign)) {
          c.strokeStyle = typeof selectInk === 'function' ? selectInk() : (skin['draw-selected'] || '#d4500a');
          c.globalAlpha = 0.55;
          c.lineWidth = 6;
          c.lineJoin = 'round';
          sgPath(c, ring);
          c.stroke();
        }
        c.restore();
        sgLabel(c, sign, wall, ink);
        const r = v => Number(v.toFixed(4));
        says.push({ id: sign.id, wallId: sign.wallId, alongFt: r(Number(sign.alongFt)), side: sign.side,
          text: SGX().valueOf(sign, 'text'), font: SGX().valueOf(sign, 'font'), widthFt: r(SGX().widthFt(sign)),
          footprint: ring.map(p => ({ x: r(p.x), z: r(p.z) })) });
      });
      // THE WALL FACE UNDER THE HAND while the tool is up: where it would go.
      if (activeTool === 'sign' && typeof cursorWorld !== 'undefined' && cursorWorld) {
        const hit = sgHitAt(cursorWorld);
        if (hit) {
          const ghost = { id: 'ghost', levelId: 0, wallId: hit.wall.id, alongFt: hit.alongFt, side: hit.side };
          const ring = SGX().footprint(ghost, hit.wall);
          if (ring) {
            c.save();
            c.strokeStyle = skin['draw-selected'] || '#d4500a';
            c.globalAlpha = 0.6;
            c.lineWidth = 2;
            c.setLineDash([4, 3]);
            sgPath(c, ring);
            c.stroke();
            c.restore();
          }
        }
      }
    }
    if (canvas && canvas.setAttribute) canvas.setAttribute('data-signs', JSON.stringify(says));
  };

  // ── PICKING ─────────────────────────────────────────────────────────────
  const sgInRing = (pts, p) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  const sgFootprintOf = sign => {
    const wall = sgWallOf(sign);
    return wall ? SGX().footprint(sign, wall) : null;
  };
  // A sign is only a couple of inches deep: it is caught by a box a few
  // pixels bigger all round, so it can be clicked at any zoom.
  const sgSignAt = p => {
    const pad = 6 / sgPxPerFt();
    return sgList().slice().reverse().find(sign => {
      const wall = sgWallOf(sign), F = wall && SGX().frame(sign, wall);
      if (!F) return false;
      const dx = p.x - F.o.x, dz = p.z - F.o.z;
      const u = dx * F.right.x + dz * F.right.z, t = dx * F.out.x + dz * F.out.z;
      const h = SGX().widthFt(sign) / 2, d = SGX().valueOf(sign, 'depthIn') / 12;
      return Math.abs(u) <= h + pad && t >= -pad && t <= d + pad;
    }) || null;
  };

  // ── DRAGGED ALONG THE WALLS ─────────────────────────────────────────────
  const sgGrab = p => {
    const sign = sgSignAt(p);
    if (!sign || !sgPicked(sign)) return null;
    const wall = sgWallOf(sign), F = SGX().frame(sign, wall);
    return { sign, before: JSON.parse(JSON.stringify(sign)), off: { x: p.x - F.face.x, z: p.z - F.face.z } };
  };
  const sgMoveGrab = (sign, p) => {
    const held = sgGrab(p);
    if (held && held.sign === sign) return held;
    const wall = sgWallOf(sign), F = wall && SGX().frame(sign, wall);
    return { sign, before: JSON.parse(JSON.stringify(sign)), off: F ? { x: p.x - F.face.x, z: p.z - F.face.z } : { x: 0, z: 0 } };
  };
  const sgDragTo = (md, p) => {
    const at = { x: p.x - md.off.x, z: p.z - md.off.z };
    // Its side stays as it was unless the hand crosses the wall.
    const hit = SGX().onWall(sgWalls(), { x: p.x, z: p.z }, { reachFt: SG_REACH_PX / sgPxPerFt() });
    if (!hit) return;
    const fr = hit.wall && window.DraftWindowWells ? window.DraftWindowWells.wallFrame(hit.wall) : null;
    const along = fr ? (at.x - hit.wall.start.x) * fr.u.x + (at.z - hit.wall.start.z) * fr.u.z : hit.alongFt;
    md.sign.wallId = hit.wall.id;
    md.sign.alongFt = Math.round(Math.max(0, Math.min(fr ? fr.len : hit.alongFt, along)) * 192) / 192;
    md.sign.side = hit.side;
  };
  const sgDragEnd = md => {
    if (JSON.stringify(md.sign) === JSON.stringify(md.before)) return;
    undoStack.push({ kind: 'props', edits: [{ item: md.sign, before: md.before }] });
    markDirty();
    sayOnStrip('SIGN moved.');
    sgRefresh();
  };
  const sgNudge = (sign, dx, dz) => {
    const wall = sgWallOf(sign);
    const fr = wall && window.DraftWindowWells ? window.DraftWindowWells.wallFrame(wall) : null;
    if (!fr) return false;
    const before = JSON.parse(JSON.stringify(sign));
    const along = Number(sign.alongFt) + dx * fr.u.x + dz * fr.u.z;
    sign.alongFt = Math.round(Math.max(0, Math.min(fr.len, along)) * 192) / 192;
    const moved = JSON.stringify(sign) !== JSON.stringify(before);
    if (moved) {
      undoStack.push({ kind: 'props', edits: [{ item: sign, before }] });
      markDirty();
      sgRefresh();
    }
    return moved;
  };

  // ── EDITS ───────────────────────────────────────────────────────────────
  const sgRefresh = () => {
    if (typeof showSelectionProps === 'function') showSelectionProps();
    if (typeof renderObjProp === 'function') renderObjProp();
  };
  const sgEdit = (items, change, said) => {
    const edits = items.map(item => ({ item, before: JSON.parse(JSON.stringify(item)) }));
    items.forEach(change);
    // Kept as signs.js keeps them: only what differs from its DEFAULTS.
    items.forEach(item => {
      const kept = SGX().clean(item);
      if (!kept) return;
      Object.keys(item).forEach(k => { if (!(k in kept)) delete item[k]; });
      Object.assign(item, kept);
    });
    undoStack.push({ kind: 'props', edits });
    markDirty();
    sgFontsIn();
    if (said) sayOnStrip(said);
    sgRefresh();
    paint();
  };

  // ── THE PANEL ───────────────────────────────────────────────────────────
  const sgAgreed = (items, f) => { const v = f(items[0]); return items.every(i => f(i) === v) ? v : null; };
  const sgField = (label, items, key, step, data) => {
    const L = SGX().LIMITS;
    const read = s => SGX().valueOf(s, key);
    const f = window.ModelGroundNumberField(label, sgAgreed(items, read) ?? '', L[key][0], L[key][1], step, v => {
      if (v === null) {
        sayOnStrip(`${label.replace(/, IN$/, '')} runs from ${L[key][0]}" to ${L[key][1]}".`);
        return sgAgreed(items, read) ?? '';
      }
      sgEdit(items, s => { s[key] = v; });
      return v;
    }, { fractions: true });
    f.dataset.signField = data;
    return f;
  };
  const sgRowTitle = text => { const d = document.createElement('div'); d.className = 'props-title'; d.textContent = text; return d; };
  const sgPanel = items => {
    const signs = items.filter(isSign);
    if (!signs.length) return null;
    const box = document.createElement('div');
    box.dataset.signPanel = '';
    // THE WORDS
    const textRow = document.createElement('div');
    textRow.dataset.propRow = 'sign text';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'roof-field';
    input.maxLength = SGX().MAX_TEXT;
    input.dataset.signField = 'text';
    input.value = sgAgreed(signs, s => SGX().valueOf(s, 'text')) ?? '';
    input.placeholder = signs.length > 1 ? '(several)' : '';
    const commit = () => {
      const v = input.value.replace(/[\r\n\t]+/g, ' ').trim();
      if (!v) { input.value = sgAgreed(signs, s => SGX().valueOf(s, 'text')) ?? ''; sayOnStrip('SIGN: type at least one letter.'); return; }
      if (signs.every(s => SGX().valueOf(s, 'text') === v)) return;
      sgEdit(signs, s => { s.text = v; }, `SIGN reads "${v}".`);
    };
    input.addEventListener('change', commit);
    input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { commit(); input.blur(); } });
    textRow.append(sgRowTitle('WORDS'), input);
    box.append(textRow);
    // THE FONT
    const fontRow = document.createElement('div');
    fontRow.className = 'chip-row';
    fontRow.dataset.signFonts = '';
    const now = sgAgreed(signs, s => SGX().valueOf(s, 'font'));
    SGX().FONTS.forEach(f => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sel-chip';
      b.textContent = f.label;
      b.dataset.signFont = f.key;
      b.setAttribute('aria-pressed', String(now === f.key));
      b.addEventListener('click', () => sgEdit(signs, s => { s.font = f.key; }, `SIGN in ${f.label}.`));
      fontRow.append(b);
    });
    box.append(sgRowTitle('FONT'), fontRow);
    box.append(sgField('LETTER HEIGHT, IN', signs, 'heightIn', 0.5, 'height'));
    box.append(sgField('LETTER DEPTH, IN', signs, 'depthIn', 0.25, 'depth'));
    box.append(sgField('BOTTOM ABOVE FLOOR, IN', signs, 'baseIn', 1, 'base'));
    box.append(sgField('OFF THE WALL, IN', signs, 'offIn', 0.25, 'off'));
    // THE COLOUR
    const colRow = document.createElement('div');
    colRow.dataset.propRow = 'sign colour';
    const col = document.createElement('input');
    col.type = 'color';
    col.dataset.signField = 'colour';
    col.value = sgAgreed(signs, s => SGX().valueOf(s, 'colour')) || SGX().DEFAULTS.colour;
    col.addEventListener('change', () => sgEdit(signs, s => { s.colour = col.value.toLowerCase(); }, 'SIGN colour changed.'));
    colRow.append(sgRowTitle('COLOUR'), col);
    box.append(colRow);
    if (signs.length === 1) {
      const help = document.createElement('div');
      help.className = 'sel-help';
      help.dataset.signSays = '';
      help.textContent = `${sgFeetInches(SGX().widthFt(signs[0]) * 12)} ACROSS. CAPITALS ${sgFeetInches(SGX().valueOf(signs[0], 'heightIn'))} TALL, `
        + `FOOT ${sgFeetInches(SGX().valueOf(signs[0], 'baseIn'))} OVER THE FLOOR. DRAG IT ALONG THE WALL; SEE IT IN ROUGH 3D.`;
      box.append(help);
    }
    return { title: signs.length > 1 ? `${signs.length} SIGNS` : 'SIGN', node: box };
  };

  window.ModelSigns = Object.freeze({
    all: sgAll, list: sgList, isSign, place: sgPlace, paint: sgPaintAll, at: sgSignAt, panel: sgPanel,
    grab: sgGrab, moveGrab: sgMoveGrab, nudge: sgNudge, dragTo: sgDragTo, dragEnd: sgDragEnd,
    footprintOf: sgFootprintOf, viewOk: sgViewOk, hitAt: sgHitAt,
    placeOnElevation: sgPlaceOnElevation, fontsIn: sgFontsIn,
    elevPress: sgElevPress, paintElevation: sgPaintElevation, elevBox: sgElevBox,
  });
  if (typeof paint === 'function') paint();
})();
