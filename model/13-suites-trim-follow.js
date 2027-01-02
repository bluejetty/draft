// MODEL.html's page script, part 13 of 22: suites on the boneyard, + CUT, TRIM / EXTEND, the sheet following the cursor, MOVE and DELETE, suite floors, turning the house, undo for a dust.
//
// Stage 2 of the split (Movie, 24 Oct: "how can we reduce the MODEL.html
// size in a nice organized way"): the one script the page carried, cut
// at its own section headings and moved here verbatim, in order. The
// parts load one after another as classic scripts and share one scope,
// as they did inside the page; the indent is the page's, kept so every
// line reads as it did there.

  // ── A SUITE IS STARTED ON THE BONEYARD ────────────────────────────────────
  //
  // Movie, 20 Oct: "both those 'SUITES will be built in the BONE'YARD" --
  // the minus level, "like normal MODEL space" -- "and will be to place as
  // HOLOGRAM in another DRAFT file". Nothing is built: the order opens the
  // boneyard on a drawing that knows it is a suite, and the drafter draws
  // it there, one floor. Its heights are the floor's it is placed on, so it
  // is not charged as a build and does not go through the grow.
  //
  // A SHEET THAT ALREADY HOLDS A DRAWING asks to save and start fresh, NEW's
  // way, keeping the PROJECT page's numbers.
  const suiteLabel = kind => (kind === 'commercial' ? 'COMMERCIAL SUITE' : 'RESIDENTIAL SUITE');
  const startSuite = kind => {
    const begin = () => {
      drawing.suiteKind = window.DraftDrawingFormat.suiteKind(kind);
      goToBoneyard();
      setSign(false);
      chosenEntryId = null;
      chosenSizeId = null;
      openFamilyId = null;
      syncBuildBar();
      markDirty();
      sayOnStrip(`${suiteLabel(kind)} — draw it here on the BONEYARD, one floor. SAVE AS to keep it, `
        + 'then INSERT it as a hologram on a floor of a house .draft.');
    };
    const drawn = (drawing?.walls || []).length > 0 || window.DraftBuildingBodies.hasBuilding(drawing);
    if (!drawn) { begin(); return; }
    askToSave(`This plan already has a drawing. Save it, then start a new ${suiteLabel(kind)}?`, async () => {
      if (!(await adoptAndShow(blankDrawingFile(projectNumbersOf(drawing))))) return;
      recordFresh('new');
      begin();
    });
  };
  window.ModelBuild.onOrder(order => {
    if (order?.entry?.suite) startSuite(order.entry.suite);
  });

  // ── THE CUT TOOL: a section line and the way it looks ─────────────────────
  //
  // The parity row said "SECTIONS list -- listed and deletable, not cuttable",
  // and the panel said so out loud: "This page has no cut tool -- sections are
  // cut in LAYOUT." Both are true until this block, and neither is after it.
  //
  // THREE PRESSES, WHICH IS THE OLD PAGE'S GESTURE (MODEL.dc.html:22284):
  // where the cut starts, where it ends, and which side the drafter wants to
  // look from. The third press is the one that carries meaning a plan cannot
  // show -- see geometry-2d.js's cutDirVec, and the harness beside it.
  //
  // NO PHASE VARIABLE. The old page keeps `cutPhase: 'idle'|'placing'|
  // 'choosing'` beside the two points, which is a second fact about the same
  // state and free to disagree with it. Here the points ARE the phase: no
  // start is "place the start", a start alone is "place the end", both is
  // "choose the side". A state that cannot be out of step with itself.
  let cutStart = null;
  let cutEnd = null;

  // ARMED THROUGH THE REGISTER, like every key in the column. Movie, 5 Oct:
  // "can we add the 'CUT' command to the draftng menu and give it LETTER
  // command" -- "ya use C". So CUT is a DRAW / EDIT key with the C its
  // binding always named, and + CUT in the SECTIONS head is the same press.
  // Whichever way it is armed (or put down), the cut's own half-placed
  // points go, so a line started under CUT never finishes under another tool.
  toolListeners.push(next => {
    cutStart = null;
    cutEnd = null;
    if (next === 'cut') sayOnStrip('CUT — press where the section line starts.');
  });
  // ── + CUT TAKES YOU SOMEWHERE YOU CAN CUT ──────────────────────────────
  //
  // Movie, 14 Oct: "i also noticed if i'm on ELEVATION or some others and i
  // press +CUT or the SECTION viewport with +CUT in it, nothing happens, if
  // they user presses either +CUT or command +CUT can you take the user to
  // the MAIN FLOOR PLAN and allow them to make the cut".
  //
  // A CUT IS DRAWN ON A PLAN -- two presses for the ends of the line and a
  // third for the side to look from, all in plan feet. But + CUT can be
  // pressed from ANYWHERE: the SECTIONS head stands in the rail on every
  // view, and an empty S seat offers the same press. On an elevation the tool
  // armed and then had nothing to land on, so the button read as broken --
  // which is the worst kind of nothing, because a drafter cannot tell a dead
  // control from one he has not understood.
  //
  // THE MAIN FLOOR IS WHERE A SECTION IS CUT FROM, which is his answer and
  // the right one: it is the floor carrying the stairs, the openings and the
  // walls a section is usually taken through.
  //
  // UNLESS THE DRAWING HAS NO MAIN FLOOR. A detached garage is drawn on its
  // own levels and may never have one, so the level is only changed when it
  // is really there. Otherwise the VIEW alone is dropped, which still lands
  // the drafter on a plan he can cut -- the one belonging to the level he was
  // already standing on.
  const armCut = () => {
    if (activeCut()) {
      const hasMain = (drawing?.levels || []).some(l => Number(l.id) === MAIN_FLOOR_LEVEL_ID);
      // goToLevel DROPS THE CUT VIEW ITSELF: a cut id is not one of a level's
      // layer views, so arriving anywhere clears `?view=cut:E4` on the way in.
      // That is why this does not clear it by hand as well -- two places
      // setting one parameter is how they come to disagree.
      if (hasMain) goToLevel(MAIN_FLOOR_LEVEL_ID);
      else { params.delete('view'); syncUrl(); buildChrome(); }
    }
    setTool('cut');
    paint();
  };

  // ── LINES AND NOTES ON AN ELEVATION ────────────────────────────────────
  //
  // Movie, 5 Oct: "i'd like to be able to also draw lines and add annotations
  // to the elevations" -- asked how a note should look, "Both": plain text,
  // or with a leader arrow; and on the LAYOUT sheets too.
  //
  // IN THE VIEW'S OWN FEET. cut-view.js hands back its frame on every paint
  // (elevFrame), so a press is read as `u` along the view and `e` the
  // elevation -- the numbers the mark is stored and painted by, whatever the
  // zoom or the sheet scale.
  //
  //   LINE        press, press: a line; it carries on from its end like the
  //               plan's LINE, and Escape puts it down. The T-square holds it
  //               level or plumb.
  //   ANNOTATION  tap where the text goes; or PRESS ON THE THING AND DRAG to
  //               where the text goes, for a leader arrow -- a drag works on
  //               the iPad, where a modifier key would not. Then type it and
  //               press Enter.
  //   SELECT      a tap on a mark holds it; Delete removes it. Undo takes back
  //               either.
  const elevAt = (cx, cy) => (elevFrame ? {
    u: elevFrame.uMin + (cx - elevFrame.x0) / elevFrame.pxPerFt,
    e: elevFrame.yTop - (cy - elevFrame.y0) / elevFrame.pxPerFt,
  } : null);
  const elevPx = p => ({ x: elevFrame.x0 + (p.u - elevFrame.uMin) * elevFrame.pxPerFt,
    y: elevFrame.y0 + (elevFrame.yTop - p.e) * elevFrame.pxPerFt });
  const elevMarks = () => {
    if (!Array.isArray(drawing.elevationMarks)) drawing.elevationMarks = [];
    return drawing.elevationMarks;
  };
  const newMarkId = () => {
    let n = elevMarks().length + 1;
    while (elevMarks().some(m => m.id === `mark-${n}`)) n += 1;
    return `mark-${n}`;
  };
  const addElevMark = mark => {
    elevMarks().push(mark);
    undoStack.push({ kind: 'add-item', list: elevMarks(), item: mark });
    markDirty();
  };
  const squared = (a, b) => {
    if (!tsquareLive()) return b;
    return Math.abs(b.u - a.u) >= Math.abs(b.e - a.e) ? { u: b.u, e: a.e } : { u: a.u, e: b.e };
  };
  // The size tag under a point on screen (the last paint's boxes, cut-view
  // drawSizeTag), 2 px of slack round it; the last drawn wins.
  const elevTagAt = (cx, cy) => {
    for (let i = elevTagPlates.length - 1; i >= 0; i -= 1) {
      const p = elevTagPlates[i];
      if (cx >= p.x - 2 && cx <= p.x + p.w + 2 && cy >= p.y - 2 && cy <= p.y + p.h + 2) return p;
    }
    return null;
  };
  // The stair under a point on a section: the boxes the last paint handed
  // back (one per flight or landing), 2 px of slack; the last drawn wins.
  const elevStairAt = (cx, cy) => {
    for (let i = elevStairPlates.length - 1; i >= 0; i -= 1) {
      const p = elevStairPlates[i];
      if (cx >= p.x - 2 && cx <= p.x + p.w + 2 && cy >= p.y - 2 && cy <= p.y + p.h + 2) {
        const stair = (drawing?.stairs || []).find(st => String(st.id) === p.id);
        if (stair) return stair;
      }
    }
    return null;
  };
  // THE DRAG OF A HELD SIZE TAG: 3 px before it moves, so a click only
  // picks; one 'props' undo step for the whole drag.
  window.addEventListener('pointermove', e => {
    const d = elevTagDrag;
    if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true;
    const tag = { ...(d.f.elevTag || {}) };
    tag.along = d.along + dx / d.pxPerFt / d.du;
    tag.up = d.up - dy / d.pxPerFt;
    d.f.elevTag = tag;
    paint();
  });
  const elevTagDragEnd = () => {
    const d = elevTagDrag;
    elevTagDrag = null;
    if (!d || !d.moved) return;
    const tag = { ...(d.f.elevTag || {}) };
    if (!(Math.abs(Number(tag.along) || 0) > 1e-6)) delete tag.along;
    if (!(Math.abs(Number(tag.up) || 0) > 1e-6)) delete tag.up;
    if (Object.keys(tag).length) d.f.elevTag = tag; else delete d.f.elevTag;
    undoStack.push({ kind: 'props', edits: [{ item: d.f, before: d.before }] });
    markDirty();
    showElevMarkProps();
    paint();
  };
  window.addEventListener('pointerup', elevTagDragEnd);
  window.addEventListener('pointercancel', elevTagDragEnd);
  // ── SLIDING A DIMENSION ROW ON THE VIEW (jb, 12 Dec 2026) ────────────
  //
  // "can we allow to MOVE the dims on the elevations/sections". The plan's
  // rule (model/16 'dimrow'): a held dimension drags its whole row -- every
  // piece of the string standing on the same line -- square to the line, in
  // 3" steps, so the string stays straight and the extension lines still run
  // to the points it measures. Never along itself: what it measures stays.
  // 3 px before it moves, so a click only picks; one 'props' undo step.
  const elevDimNormal = m => {
    const du = m.lb.u - m.la.u, de = m.lb.e - m.la.e;
    const len = Math.hypot(du, de) || 1;
    return { u: -de / len, e: du / len };
  };
  const elevDimRow = grabbed => {
    const n = elevDimNormal(grabbed);
    const at = p => p.u * n.u + p.e * n.e;
    const line = at(grabbed.la);
    return (drawing.elevationMarks || []).filter(m => m.kind === 'dim' && m.cut === grabbed.cut
      && m.la && m.lb && (m === grabbed || (() => {
        const k = elevDimNormal(m);
        return Math.abs(k.u * n.e - k.e * n.u) < 1e-6
          && Math.abs(at(m.la) - line) < 0.01 && Math.abs(at(m.lb) - line) < 0.01;
      })()));
  };
  const elevDimDragStart = (m, e) => {
    const rect = canvas.getBoundingClientRect();
    const grab = elevAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!grab) return;
    elevDimDrag = { grab, normal: elevDimNormal(m), sx: e.clientX, sy: e.clientY, moved: false, by: 0,
      row: elevDimRow(m).map(item => ({ item, before: { ...item }, la: { ...item.la }, lb: { ...item.lb } })) };
  };
  window.addEventListener('pointermove', e => {
    const d = elevDimDrag;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return;
    const rect = canvas.getBoundingClientRect();
    const raw = elevAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!raw) return;
    d.moved = true;
    const n = d.normal;
    const by = Math.round(((raw.u - d.grab.u) * n.u + (raw.e - d.grab.e) * n.e) * 4) / 4;
    const clean = v => Math.round(v * 1e6) / 1e6;
    const off = p => ({ u: clean(p.u + n.u * by), e: clean(p.e + n.e * by) });
    d.row.forEach(({ item, la, lb }) => { item.la = off(la); item.lb = off(lb); });
    d.by = by;
    paint();
  });
  const elevDimDragEnd = () => {
    const d = elevDimDrag;
    elevDimDrag = null;
    if (!d || !d.moved || !d.by) return;
    undoStack.push({ kind: 'props', edits: d.row.map(({ item, before }) => ({ item, before })) });
    markDirty();
    sayOnStrip(d.row.length > 1 ? `Dimension row moved (${d.row.length} pieces) \u2014 UNDO puts it back.`
      : 'Dimension moved \u2014 UNDO puts it back.');
    paint();
  };
  window.addEventListener('pointerup', elevDimDragEnd);
  window.addEventListener('pointercancel', elevDimDragEnd);
  // ── MOVING A LINE OR SHAPE ON THE VIEW (jb, 21 Dec 2026) ─────────────
  //
  // "i'm trying to move this short line, i can select it, but not seem to
  // move it". Lines and shapes drawn over a view were pick + Delete only. A
  // press on one with SELECT now drags the whole mark with the hand, every
  // corner by the same amount, so it keeps its length and turn. 3 px before
  // it moves, so a click only picks; one 'props' undo step.
  let elevMarkDrag = null;
  // A LINE'S END, PRESSED, MOVES THAT END ALONE (jb, 22 Dec 2026: "might need
  // to adjust the line but there is no node at the end of the construction
  // line"). The held line shows a node at each end (cut-view.js); a press
  // within this many px of one takes the end, and it catches what the hand
  // catches -- a node, a crossing, a line -- as a line being drawn does.
  const ELEV_END_GRIP_PX = 9;
  // ONLY ON A LINE ALREADY HELD, whose nodes are showing, and only nearer an
  // end than a third of the way along: a short line pressed in its middle
  // still moves whole (elevation-line-move.spec.js).
  const elevLineEndAt = (m, cx, cy) => {
    if (!m || m.kind !== 'line' || !m.a || !m.b) return null;
    const pa = elevPx(m.a), pb = elevPx(m.b);
    const reach = Math.min(ELEV_END_GRIP_PX, Math.hypot(pb.x - pa.x, pb.y - pa.y) / 3);
    const da = Math.hypot(pa.x - cx, pa.y - cy);
    const db = Math.hypot(pb.x - cx, pb.y - cy);
    if (Math.min(da, db) > reach) return null;
    return da <= db ? 'a' : 'b';
  };
  const elevMarkDragStart = (m, e, wasHeld = false) => {
    const rect = canvas.getBoundingClientRect();
    const grab = elevAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!grab) return;
    const copy = p => ({ ...p });
    elevMarkDrag = { m, grab, sx: e.clientX, sy: e.clientY, moved: false,
      end: wasHeld ? elevLineEndAt(m, e.clientX - rect.left, e.clientY - rect.top) : null,
      a: m.a ? copy(m.a) : null, b: m.b ? copy(m.b) : null, points: (m.points || []).map(copy),
      before: { ...m, ...(m.a ? { a: copy(m.a) } : {}), ...(m.b ? { b: copy(m.b) } : {}),
        ...(m.points ? { points: m.points.map(copy) } : {}) } };
  };
  window.addEventListener('pointermove', e => {
    const d = elevMarkDrag;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return;
    const rect = canvas.getBoundingClientRect();
    const raw = elevAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!raw) return;
    d.moved = true;
    const du = raw.u - d.grab.u, de = raw.e - d.grab.e;
    const clean = v => Math.round(v * 1e6) / 1e6;
    const off = p => ({ ...p, u: clean(p.u + du), e: clean(p.e + de) });
    if (d.m.kind === 'line' && d.end) {
      // The other end is where the square is held from; the line's own
      // nodes are kept out of the catch (elevMarkPieces), or the end would
      // catch itself and never leave.
      const other = d.end === 'a' ? d.b : d.a;
      const at = elevPoint(raw, other);
      d.m[d.end] = { ...d[d.end], u: clean(at.u), e: clean(at.e) };
    } else if (d.m.kind === 'line') { d.m.a = off(d.a); d.m.b = off(d.b); }
    else d.m.points = d.points.map(off);
    paint();
  });
  const elevMarkDragEnd = () => {
    const d = elevMarkDrag;
    elevMarkDrag = null;
    if (!d || !d.moved) return;
    undoStack.push({ kind: 'props', edits: [{ item: d.m, before: d.before }] });
    markDirty();
    elevSnapLit = null;
    sayOnStrip((d.m.kind === 'line' ? (d.end ? 'Line end' : 'Line') : 'Shape') + ' moved \u2014 UNDO puts it back.');
    paint();
  };
  window.addEventListener('pointerup', elevMarkDragEnd);
  window.addEventListener('pointercancel', elevMarkDragEnd);
  // ── CARRYING A DIMENSION'S FIGURE ON THE VIEW (jb, 12 Dec 2026) ───────
  //
  // "i meant able to move the NUMBER for the dimension (the 1 1/2" sill
  // dimension gets covered by the other dimension i want to move it over".
  // A press on a figure holds that one dimension and drags its number alone;
  // its line and what it measures stay. `textAt` is feet along the line (la
  // to lb) and square to it from the line's middle, so LAYOUT and prints put
  // it in the same spot. 3 px before it moves; one 'props' undo step.
  const elevDimFigureAt = (cx, cy) => {
    for (let i = elevDimPlates.length - 1; i >= 0; i -= 1) {
      const p = elevDimPlates[i];
      if (cx >= p.x - 2 && cx <= p.x + p.w + 2 && cy >= p.y - 2 && cy <= p.y + p.h + 2) return p;
    }
    return null;
  };
  // WORDS ON A VIEW DIMENSION (jb, 13 Dec 2026: "double click the dims and
  // change what is say or add to it (i want to add HEEL after this
  // dimension)"). A double-click on a dim's number or line opens the same
  // box as the plan's (dimWordsBox, model/16); the view has nothing to
  // drive, so a typed figure with no words is fixed words too.
  canvas.addEventListener('dblclick', e => {
    if (!drawing || !activeCut() || activeTool !== RESTING_TOOL) return;
    const rect = canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
    const plate = elevDimFigureAt(cx, cy);
    const m = plate ? (drawing.elevationMarks || []).find(x => String(x.id) === plate.id) : elevMarkAt(cx, cy);
    if (!m || m.kind !== 'dim') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    elevDimTextDrag = null;
    elevDimDrag = null;
    elevSelected = m.id;
    showElevMarkProps();
    paint();
    const shownPlate = plate || elevDimPlates.find(p => p.id === String(m.id));
    const figure = typeof shownPlate?.figure === 'string' ? shownPlate.figure
      : feetLabel(Math.hypot(m.lb.u - m.la.u, m.lb.e - m.la.e));
    dimWordsBox({ clientX: e.clientX, clientY: e.clientY, figure, template: m.text, onDone: (value, template) => {
      if (!(drawing.elevationMarks || []).includes(m)) return;
      setDimWords(m, template, figure);
      showElevMarkProps();
    } });
  });
  const elevDimTextDragStart = (m, e) => {
    const rect = canvas.getBoundingClientRect();
    const grab = elevAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!grab) return;
    elevDimTextDrag = { m, grab, sx: e.clientX, sy: e.clientY, moved: false,
      along: Number(m.textAt?.along) || 0, off: Number(m.textAt?.off) || 0,
      before: { ...m, ...(m.textAt ? { textAt: { ...m.textAt } } : {}) } };
  };
  window.addEventListener('pointermove', e => {
    const d = elevDimTextDrag;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return;
    const rect = canvas.getBoundingClientRect();
    const raw = elevAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!raw) return;
    d.moved = true;
    const m = d.m;
    const fl = Math.hypot(m.lb.u - m.la.u, m.lb.e - m.la.e) || 1;
    const du = (m.lb.u - m.la.u) / fl, de = (m.lb.e - m.la.e) / fl;
    const vu = raw.u - d.grab.u, ve = raw.e - d.grab.e;
    const clean = v => Math.round(v * 1e4) / 1e4;
    m.textAt = { along: clean(d.along + vu * du + ve * de), off: clean(d.off - vu * de + ve * du) };
    paint();
  });
  const elevDimTextDragEnd = () => {
    const d = elevDimTextDrag;
    elevDimTextDrag = null;
    if (!d || !d.moved) return;
    if (!(Math.abs(d.m.textAt?.along || 0) > 1e-6 || Math.abs(d.m.textAt?.off || 0) > 1e-6)) delete d.m.textAt;
    undoStack.push({ kind: 'props', edits: [{ item: d.m, before: d.before }] });
    markDirty();
    sayOnStrip('Dimension number moved \u2014 TEXT BACK in OBJ / PROP puts it on its line again; UNDO puts it back.');
    showElevMarkProps();
    paint();
  };
  window.addEventListener('pointerup', elevDimTextDragEnd);
  window.addEventListener('pointercancel', elevDimTextDragEnd);
  // ── CARRYING A HEADROOM DIMENSION'S WORDS (jb, 21 Dec 2026) ──────────
  //
  // "can we allow the user to select the dimension text on that top autodim
  // so the user cn move it around a bit". The section draws the headroom
  // dimension itself, so where its words stand is kept on the cut, with its
  // other picks: `headroomLook[key].textAt = { up, side }`, feet from their
  // own spot (cut-view paintStairHeadroom). 3 px before they move; one
  // 'props' undo step on the map.
  let elevHeadroomTextDrag = null;
  const elevHeadroomTextDragStart = (plate, e) => {
    const cut = activeCut();
    if (!cut) return;
    if (!cut.headroomLook || typeof cut.headroomLook !== 'object') cut.headroomLook = {};
    const map = cut.headroomLook;
    const CV = window.DraftCutView;
    const look = (CV && typeof CV.headroomLookOf === 'function' ? CV.headroomLookOf(cut, plate.key) : null) || {};
    elevHeadroomTextDrag = { map, key: plate.key, look, sx: e.clientX, sy: e.clientY, moved: false,
      pxPerFt: Number(plate.pxPerFt) > 0 ? Number(plate.pxPerFt) : 1,
      up: Number(look.textAt?.up) || 0, side: Number(look.textAt?.side) || 0, before: { ...map } };
  };
  window.addEventListener('pointermove', e => {
    const d = elevHeadroomTextDrag;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return;
    d.moved = true;
    const clean = v => Math.round(v * 1e4) / 1e4;
    const up = clean(d.up - (e.clientY - d.sy) / d.pxPerFt), side = clean(d.side + (e.clientX - d.sx) / d.pxPerFt);
    const next = { ...d.look };
    if (Math.abs(up) > 1e-6 || Math.abs(side) > 1e-6) next.textAt = { up, side }; else delete next.textAt;
    if (Object.keys(next).length) d.map[d.key] = next; else delete d.map[d.key];
    paint();
  });
  const elevHeadroomTextDragEnd = () => {
    const d = elevHeadroomTextDrag;
    elevHeadroomTextDrag = null;
    if (!d || !d.moved) return;
    undoStack.push({ kind: 'props', edits: [{ item: d.map, before: d.before }] });
    markDirty();
    sayOnStrip('Headroom words moved \u2014 TEXT BACK in OBJ / PROP puts them by the line again; UNDO puts them back.');
    showElevMarkProps();
    paint();
  };
  window.addEventListener('pointerup', elevHeadroomTextDragEnd);
  window.addEventListener('pointercancel', elevHeadroomTextDragEnd);
  // ── TAKING OUT THE POINT BETWEEN TWO DIMENSIONS (jb, 13 Dec 2026) ─────
  //
  // "remove that node between then so the dim will be 8-1.5" total". As on
  // a plan: a press right on the tick where two pieces of one row meet holds
  // that point; DELETE takes it out and the two pieces become one, measuring
  // from the far end of one to the far end of the other. One UNDO.
  const ELEV_DIM_NODE_PX = 6;
  const elevDimNodeAt = (cx, cy) => {
    const cut = activeCut();
    if (!cut || !elevFrame) return null;
    const dims = (drawing.elevationMarks || []).filter(m => m.kind === 'dim' && m.cut === cut.name && m.la && m.lb);
    const same = (p, q) => Math.hypot(p.u - q.u, p.e - q.e) < 0.01;
    let best = null, bestD = ELEV_DIM_NODE_PX;
    dims.forEach((m, i) => {
      const row = elevDimRow(m);
      dims.slice(i + 1).filter(o => row.includes(o)).forEach(o => {
        [m.la, m.lb].forEach(p => {
          if (!same(p, o.la) && !same(p, o.lb)) return;
          const s = elevPx(p);
          const d = Math.hypot(s.x - cx, s.y - cy);
          if (d < bestD) { bestD = d; best = { ids: [m.id, o.id], at: { u: p.u, e: p.e } }; }
        });
      });
    });
    return best;
  };
  const paintElevDimNode = () => {
    if (!elevDimNode || !elevFrame || !activeCut()) return;
    const p = elevPx(elevDimNode.at);
    ctx.save();
    ctx.strokeStyle = skin['draw-selected'] || '#2f6fd6';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  };
  const joinElevDims = () => {
    const node = elevDimNode;
    elevDimNode = null;
    const list = elevMarks();
    const pair = node && node.ids.map(id => list.find(m => m.id === id));
    if (!pair || !pair[0] || !pair[1]) { paint(); return false; }
    const same = (p, q) => Math.hypot(p.u - q.u, p.e - q.e) < 0.01;
    // Each piece's FAR end: its line end away from the point, and the point
    // that end measures (la goes with a, lb with b).
    const far = m => (same(m.la, node.at) ? { l: m.lb, p: m.b } : { l: m.la, p: m.a });
    const one = far(pair[0]), two = far(pair[1]);
    const joined = { id: newMarkId(), cut: pair[0].cut, kind: 'dim',
      a: { ...one.p }, b: { ...two.p }, la: { ...one.l }, lb: { ...two.l },
      // Both at one TEXT, TICKS or LINES size: the joined one keeps it.
      ...Object.fromEntries(['textSize', 'tickSize', 'lineLen']
        .filter(key => pair[0][key] && pair[0][key] === pair[1][key]).map(key => [key, pair[0][key]])),
      ...(pair[0].textFlip && pair[1].textFlip ? { textFlip: true } : {}) };
    const removed = pair.map(item => ({ item, index: list.indexOf(item) }));
    removed.slice().sort((p, q) => q.index - p.index).forEach(({ index }) => list.splice(index, 1));
    list.splice(Math.min(...removed.map(r => r.index)), 0, joined);
    undoStack.push({ kind: 'replace-items', list, added: [joined], removed });
    elevSelected = joined.id;
    markDirty();
    sayOnStrip('Point taken out \u2014 the two dimensions are one now. UNDO puts the point back.');
    showElevMarkProps();
    paint();
    return true;
  };
  // The mark under a point on screen, nearest first, within 8 px.
  const elevMarkAt = (cx, cy) => {
    const cut = activeCut();
    if (!cut || !elevFrame) return null;
    let best = null, bestD = 8, insideShape = null;
    (drawing.elevationMarks || []).filter(m => m.cut === cut.name).forEach(m => {
      let d = Infinity;
      const segD = (p, q) => {
        const a = elevPx(p), b = elevPx(q);
        return window.DraftGeometry2D.pointToSegment({ x: cx, z: cy },
          { start: { x: a.x, z: a.y }, end: { x: b.x, z: b.y } }).d;
      };
      if (m.kind === 'line') {
        d = segD(m.a, m.b);
      } else if (m.kind === 'dim') {
        d = Math.min(segD(m.la, m.lb), segD(m.a, m.la), segD(m.b, m.lb));
      } else if (m.kind === 'shape') {
        // ITS EDGE TAKES THE PRESS FIRST; inside it, only when nothing drawn
        // over it is nearer -- a mask lies under the fix painted on top.
        const pts = m.points || [];
        pts.forEach((p, i) => { d = Math.min(d, segD(p, pts[(i + 1) % pts.length])); });
        {
          const at = elevAt(cx, cy);
          let inside = false;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
            const pi = pts[i], pj = pts[j];
            if ((pi.e > at.e) !== (pj.e > at.e)
              && at.u < (pj.u - pi.u) * (at.e - pi.e) / (pj.e - pi.e) + pi.u) inside = !inside;
          }
          if (inside) insideShape = m;
        }
      } else if (m.kind === 'note' && elevNotePlates.some(p => p.id === m.id)) {
        // A BOXED NOTE: its block as the painter drew it, and its pointer.
        const p = elevNotePlates.find(q => q.id === m.id);
        let inside = false;
        for (let i = 0, j = p.quad.length - 1; i < p.quad.length; j = i, i += 1) {
          const a = p.quad[i], b = p.quad[j];
          if ((a.y > cy) !== (b.y > cy) && cx < (b.x - a.x) * (cy - a.y) / (b.y - a.y) + a.x) inside = !inside;
        }
        if (inside) d = 0;
        if (p.tip) {
          d = Math.min(d, window.DraftGeometry2D.pointToSegment({ x: cx, z: cy },
            { start: { x: p.from.x, z: p.from.y }, end: { x: p.tip.x, z: p.tip.y } }).d);
        }
      } else {
        const t = elevPx(m.at);
        const w = Math.max(30, String(m.text || '').length * 7);
        if (cx >= t.x - 4 && cx <= t.x + w && Math.abs(cy - t.y) <= 10) d = 0;
        if (m.tip) {
          const p = elevPx(m.tip);
          d = Math.min(d, window.DraftGeometry2D.pointToSegment({ x: cx, z: cy },
            { start: { x: t.x, z: t.y }, end: { x: p.x, z: p.y } }).d);
        }
      }
      if (d < bestD) { bestD = d; best = m; }
    });
    return best || insideShape;
  };
  // ── THE SNAP ON A VIEW (jb, 14 Nov 2026) ────────────────────────────
  //
  // "on the sections and elevations can we have 'node snap' on the corners
  // intersections etc". The view keeps no records, so the catch reads what
  // the painter drew (elev-snap.js, recorded on every paint of the view) and
  // the drafter's own marks from their records: a NODE (an end or corner)
  // first, then a CROSSING of two drawn lines, then a point ON one. Reaches
  // are the plan's one rule (reachFt), in this view's pixels; Ctrl held and
  // SNAP off catch nothing. Hatch -- siding courses, stone, shingles -- is
  // not caught (jb's plan, 14 Nov).
  const elevReachFt = kind => {
    if (!elevFrame || !(elevFrame.pxPerFt > 0) || !snapLive()) return -1;
    const ft = (SNAP_REACH_IN[kind] || SNAP_REACH_IN.node) / 12 * snapStrength();
    const px = Math.min(SNAP_CEILING_PX, Math.max(snapFloorPx(kind, elevFrame.pxPerFt), ft * elevFrame.pxPerFt));
    return px / elevFrame.pxPerFt;
  };
  const elevMarkPieces = () => {
    const cut = activeCut();
    const segs = [], nodes = [];
    const dragging = elevMarkDrag && elevMarkDrag.end ? elevMarkDrag.m : null;
    (drawing?.elevationMarks || []).filter(m => cut && m.cut === cut.name && m !== dragging).forEach(m => {
      if (m.kind === 'line') { segs.push({ a: m.a, b: m.b }); nodes.push(m.a, m.b); }
      if (m.kind === 'shape') {
        m.points.forEach((p, i) => { segs.push({ a: p, b: m.points[(i + 1) % m.points.length] }); nodes.push(p); });
      }
      if (m.kind === 'dim') { segs.push({ a: m.la, b: m.lb }); nodes.push(m.a, m.b, m.la, m.lb); }
      if (m.kind === 'note' && m.tip) nodes.push(m.tip);
    });
    // AND WHAT IS IN HAND: the corners already pressed catch the next one.
    elevShapePts.forEach(p => nodes.push(p));
    elevDimPts.forEach(p => nodes.push(p));
    if (elevLineStart) nodes.push(elevLineStart);
    return { segs, nodes };
  };
  const elevInkFeet = () => {
    if (!elevInk) return [];
    if (!elevInk.feet) elevInk.feet = window.DraftElevSnap.segmentsInFeet(elevInk.frame, elevInk.segs);
    return elevInk.feet;
  };
  // `square` is the point the T-square holds the hand to, when it does: a
  // node or crossing still wins over it, a point on a line does not.
  const elevCatch = (raw, square) => {
    if (!raw || !window.DraftElevSnap) return null;
    const own = elevMarkPieces();
    const nodes = elevInk && elevInk.nodes ? own.nodes.concat(elevInk.nodes) : own.nodes;
    return window.DraftElevSnap.catchAt(elevInkFeet().concat(own.segs), nodes, raw,
      { node: elevReachFt('node'), corner: elevReachFt('corner'), line: square ? -1 : elevReachFt('line') });
  };
  // THE POINT A PRESS TAKES: what the hand has caught, else the square.
  const elevPoint = (raw, from) => {
    const square = from && (activeTool === 'line' || activeTool === 'shape') && tsquareLive();
    const lit = elevCatch(raw, square);
    elevSnapLit = lit;
    if (lit) return { ...lit.at };
    return square ? squared(from, raw) : raw;
  };
  // ── THE LINE OR SHAPE EDGE IN HAND ON A VIEW, AND ITS TYPED LENGTH ──────
  //
  // jb, 27 Dec 2026: "i'm trying to draw a line in the section but it isn't
  // brining up the length box when i click R". The strip only knew the
  // plan's runs. Null off a view, or with nothing started on one.
  const elevRun = () => {
    if (!drawing || !activeCut() || !elevCursor) return null;
    const from = activeTool === 'line' ? elevLineStart
      : activeTool === 'shape' ? elevShapePts[elevShapePts.length - 1] : null;
    return from ? { from, to: elevCursor } : null;
  };
  const elevLineTo = here => {
    // THE NEXT LINE'S WEIGHT, STYLE AND COLOUR, as on the plan (model/15
    // lineStyleDefaults): what the LINE panel last set.
    addElevMark({ id: newMarkId(), cut: activeCut().name, kind: 'line',
      a: { ...elevLineStart }, b: here,
      ...(typeof lineStyleDefaults === 'function' ? lineStyleDefaults() : {}),
      // The LINE key's CONSTRUCTION row (19-line-arcs.js, jb 21 Dec 2026).
      ...(typeof lineConstructionField === 'function' ? lineConstructionField() : {}) });
    elevLineStart = here;
  };
  // That far from the start, the way the hand points. False with the hand
  // still on the start: no direction to measure along.
  const elevTypedRun = feet => {
    const run = elevRun();
    if (!run) return false;
    const du = run.to.u - run.from.u, de = run.to.e - run.from.e, len = Math.hypot(du, de);
    if (len < 1e-6) return false;
    const end = { u: run.from.u + du / len * feet, e: run.from.e + de / len * feet };
    if (activeTool === 'line') elevLineTo(end); else elevShapePts.push(end);
    elevSnapLit = null;
    return true;
  };
  const elevDrawTool = () => ['line', 'shape', 'dimension', 'annotation', 'snapshot'].includes(activeTool);
  const paintElevSnap = () => {
    if (!elevSnapLit || !elevFrame || !(elevDrawTool() || (elevMarkDrag && elevMarkDrag.end))) return;
    const tier = elevSnapLit.kind === 'node' ? 'orange' : elevSnapLit.kind === 'corner' ? 'yellow' : 'neon';
    const c = DONUT[tier] || DONUT.orange;
    const p = elevPx(elevSnapLit.at);
    ctx.save();
    ctx.shadowColor = c.glow;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = c.ink;
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // For the specs: what the hand has, in the view's feet.
    canvas.dataset.elevSnap = JSON.stringify({ kind: elevSnapLit.kind,
      at: [Number(elevSnapLit.at.u.toFixed(4)), Number(elevSnapLit.at.e.toFixed(4))] });
  };

  // ── A DIMENSION STRING ON THE VIEW ──────────────────────────────────
  //
  // The plan's gesture: points pressed one after another (snapped), ENTER,
  // Space, a right click or a double-click ends the string, and the next
  // press says where the string stands. HORIZ measures across the view,
  // VERT up and down it (the heights a drafter checks on an elevation), DIAG
  // along the first point to the last. The points are taken in order ALONG
  // the string whatever order they were pressed, as on the plan.
  const elevDimString = (points, at) => {
    if (points.length < 2 || !at) return [];
    let dir = dimMode === 'h' ? { u: 1, e: 0 } : dimMode === 'v' ? { u: 0, e: 1 } : null;
    if (!dir) {
      const a = points[0], b = points[points.length - 1];
      const len = Math.hypot(b.u - a.u, b.e - a.e);
      if (!(len > 1e-6)) return [];
      dir = { u: (b.u - a.u) / len, e: (b.e - a.e) / len };
    }
    const n = { u: -dir.e, e: dir.u };
    const o = points[0];
    const off = (at.u - o.u) * n.u + (at.e - o.e) * n.e;
    const q = points.map(p => {
      const along = (p.u - o.u) * dir.u + (p.e - o.e) * dir.e;
      return { u: o.u + dir.u * along + n.u * off, e: o.e + dir.e * along + n.e * off, from: p, along };
    }).sort((p1, p2) => p1.along - p2.along);
    const out = [];
    for (let i = 0; i + 1 < q.length; i += 1) {
      const a = q[i], b = q[i + 1];
      if (Math.hypot(b.u - a.u, b.e - a.e) < 0.01) continue;
      out.push({ kind: 'dim', a: { u: a.from.u, e: a.from.e }, b: { u: b.from.u, e: b.from.e },
        la: { u: a.u, e: a.e }, lb: { u: b.u, e: b.e } });
    }
    return out;
  };
  // WHAT THE VIEW SHOWS OF THE GESTURE IN HAND (read by the paint).
  const elevPreview = () => {
    if (!drawing || !activeCut() || !elevCursor) return null;
    if (activeTool === 'shape' && elevShapePts.length) {
      return { kind: 'shape', points: [...elevShapePts, elevCursor] };
    }
    if (activeTool === 'dimension' && elevDimPts.length) {
      if (elevDimPlacing) return elevDimString(elevDimPts, elevCursor);
      const pts = [...elevDimPts, elevCursor];
      return pts.slice(1).map((p, i) => ({ kind: 'line', a: pts[i], b: p }));
    }
    // DETAIL SNAPSHOT'S BOX, from the corner pressed to the hand: four
    // dashed lines, the same preview a line in hand gets.
    if (activeTool === 'snapshot' && elevSnapStart) {
      const a = elevSnapStart, b = elevCursor;
      const c = [a, { u: b.u, e: a.e }, b, { u: a.u, e: b.e }];
      return c.map((p, i) => ({ kind: 'line', a: p, b: c[(i + 1) % 4] }));
    }
    return null;
  };
  // ENTER, SPACE, A RIGHT CLICK OR A DOUBLE-CLICK on a view: the line run
  // ends, the shape closes, the string's points are done. True if it did.
  const elevFinish = () => {
    if (!drawing || !activeCut()) return false;
    if (activeTool === 'line' && elevLineStart) {
      elevLineStart = null;
      elevSnapLit = null;
      sayOnStrip('LINE on the elevation — press where it starts.');
      stripRefresh();
      return true;
    }
    if (activeTool === 'shape' && elevShapePts.length) {
      elevCloseShape();
      stripRefresh();
      return true;
    }
    if (activeTool === 'dimension' && elevDimPts.length && !elevDimPlacing) {
      if (elevDimPts.length < 2) { sayOnStrip('DIMENSION — one more point first.'); return true; }
      elevDimPlacing = true;
      sayOnStrip('DIMENSION — press where the string stands.');
      return true;
    }
    // A BOX IN HAND IS PUT DOWN, and the camera stays up for the next one.
    if (activeTool === 'snapshot' && elevSnapStart) {
      elevSnapStart = null;
      elevSnapPress = null;
      sayOnStrip(SNAPSHOT_READY);
      return true;
    }
    return false;
  };
  const elevCloseShape = () => {
    const pts = elevShapePts;
    elevShapePts = [];
    elevSnapLit = null;
    if (pts.length < 3) { sayOnStrip('SHAPE — three corners or more; nothing made.'); return; }
    const mark = { id: newMarkId(), cut: activeCut().name, kind: 'shape',
      points: pts.map(p => ({ u: p.u, e: p.e })), ...elevShapeDefaults() };
    addElevMark(mark);
    sayOnStrip('SHAPE made — SELECT it for its HATCH (WHITE masks what is under it) and LINETYPE.');
  };

  // ── DETAIL SNAPSHOT: the camera (detail-snapshot.js) ────────────────────
  //
  // jb, 20 Nov 2026: "make a 'square' area and take a 'snapshot' of the
  // elevation or section" -- "copies the lines over so they can be edited".
  //
  // PRESS A CORNER AND DRAG TO THE OTHER, OR PRESS BOTH. A drag is what he
  // asked for and what a camera's frame is; two presses is what LINE and
  // SHAPE beside it do, and the only one of the two that works when the
  // other corner is off the screen and the view has to be panned to reach it.
  //
  // THE PICTURE IS THE VIEW PAINTED AGAIN, into a recorder, in the frame the
  // screen was just painted in -- the same painter, the same model, the same
  // marks, so what is filed is what was under the box. Not the screen's own
  // paint: that one carries the skin's inks, the box in hand and the mark
  // held blue, and none of those are the drawing.
  //
  // IT COSTS NOTHING AND CHANGES NOTHING. A snapshot is not a mark on this
  // drawing -- nothing is added to it, nothing goes on the undo stack, and
  // the file is not made dirty. It goes to the snapshot tray, which the
  // details library reads.
  const SNAPSHOT_READY = 'DETAIL SNAPSHOT — press one corner of the box and drag to the other.';
  const snapshotLength = ft => window.DraftFormatters.formatArchitecturalInches(ft * 12);
  const elevSnapshotTake = (a, b) => {
    const DS = window.DraftDetailSnapshot;
    const cut = activeCut();
    elevSnapStart = null;
    elevSnapPress = null;
    const frame = elevFrame ? { ...elevFrame } : null;
    const box = DS && cut && frame ? DS.boxOf(a, b, frame) : null;
    if (!DS || !DS.bigEnough(box)) {
      sayOnStrip(`DETAIL SNAPSHOT — that box is under ${DS ? DS.MIN_FT * 12 : 6} inches a side. Press a corner and drag wider.`);
      paint();
      return;
    }
    // AT THE CAMERA'S OWN SCALE, not the screen's (detail-snapshot.js, "a
    // clean line, and a true one"): the frame it hands back is the screen's
    // with every pixel multiplied, and the margins and the lettering are
    // multiplied with it so the sheet is the same sheet, finer.
    const rails = furnitureMargins();
    const taken = DS.capture({ frame, box, width: cssW, height: cssH,
      paint: (rec, at) => window.DraftCutView.drawCutView(cutEnv(), rec, at.width, at.height, cut,
        { margins: rails ? Object.fromEntries(Object.entries(rails).map(([side, v]) => [side, v * at.scale])) : rails,
          frame: at.frame, inkScale: at.scale, markScreen: true }) });
    if (!taken || !taken.entities.length) {
      sayOnStrip('DETAIL SNAPSHOT — nothing is drawn inside that box. Nothing taken.');
      paint();
      return;
    }
    const when = new Date();
    const rec = DS.record({
      id: `snap-${when.getTime().toString(36)}`, taken, cutName: cut.name,
      kind: autoElevationCuts().some(c => c.name === cut.name) ? 'elevation' : 'section',
      when: when.toISOString(),
    });
    sayOnStrip(`DETAIL SNAPSHOT taken of ${cut.name} — ${snapshotLength(rec.widthFt)} x ${snapshotLength(rec.heightFt)}, `
      + `${rec.lines} lines. Saving it to the snapshot tray…`);
    paint();
    DS.save(rec).then(tray => {
      // PUBLISHED FOR THE SPECS, and said plainly: until the details library
      // can pick one up, the strip is the only place a drafter is told.
      canvas.dataset.detailSnapshots = String(tray.length);
      canvas.dataset.detailSnapshotLast = rec.id;
      sayOnStrip(`DETAIL SNAPSHOT taken of ${cut.name} — ${snapshotLength(rec.widthFt)} x ${snapshotLength(rec.heightFt)}, `
        + `${rec.lines} lines. In the snapshot tray (${tray.length}) — SNAPSHOTS in a DETAILS LIBRARY makes a detail of it. Box another, or ESC.`);
    }).catch(err => {
      sayOnStrip('DETAIL SNAPSHOT could not be saved — this browser refused the storage. Nothing was kept.');
      if (window.DraftErrorReport) window.DraftErrorReport.note(`snapshot save failed: ${err && err.message}`);
    });
  };
  // THE BUTTON COMES UP after a drag: that is the other corner. After a tap
  // it is nothing -- the box waits for the second press.
  const elevSnapLift = e => {
    const press = elevSnapPress;
    elevSnapPress = null;
    if (!press || !elevSnapStart || activeTool !== 'snapshot') return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) <= 8) return;
    const rect = canvas.getBoundingClientRect();
    const lift = elevAt(e.clientX - rect.left, e.clientY - rect.top);
    if (lift) elevSnapshotTake(elevSnapStart, lift);
  };

  // Where segment p0-p1 crosses q0-q1: `t` along p (any value), `s` along q.
  const elevCross = (p0, p1, q0, q1) => {
    const rx = p1.u - p0.u, ry = p1.e - p0.e, sx = q1.u - q0.u, sy = q1.e - q0.e;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) return null;
    const qx = q0.u - p0.u, qy = q0.e - p0.e;
    return { t: (qx * sy - qy * sx) / den, s: (qx * ry - qy * rx) / den };
  };
  // Every piece that can cut `m`: the other marks' lines and shape edges, the
  // dimension lines, and what the painter drew of the building.
  const elevCutters = m => {
    const cut = activeCut();
    const out = [];
    (drawing?.elevationMarks || []).filter(x => cut && x.cut === cut.name && x !== m).forEach(x => {
      if (x.kind === 'line' && x.a && x.b) out.push({ a: x.a, b: x.b });
      if (x.kind === 'shape') (x.points || []).forEach((p, i, pts) => out.push({ a: p, b: pts[(i + 1) % pts.length] }));
      if (x.kind === 'dim' && x.la && x.lb) out.push({ a: x.la, b: x.lb });
    });
    return out.concat(elevInkFeet());
  };
  const elevTrimPress = (cx, cy, raw, e) => {
    const mode = (activeTool === 'extend') !== !!(e && e.shiftKey) ? 'extend' : 'trim';
    const hit = elevMarkAt(cx, cy);
    if (!hit || hit.kind !== 'line' || !hit.a || !hit.b) {
      sayOnStrip(mode === 'trim' ? 'TRIM \u2014 press on the piece of a line to take away.'
        : 'EXTEND \u2014 press near the end of a line to run it on to the next line it meets.');
      return;
    }
    const m = hit, A = m.a, B = m.b;
    const len2 = (B.u - A.u) ** 2 + (B.e - A.e) ** 2;
    if (!(len2 > 1e-9)) return;
    const tp = ((raw.u - A.u) * (B.u - A.u) + (raw.e - A.e) * (B.e - A.e)) / len2;
    const at = t => ({ u: Math.round((A.u + (B.u - A.u) * t) * 1e6) / 1e6, e: Math.round((A.e + (B.e - A.e) * t) * 1e6) / 1e6 });
    const EPS = 1e-4, S_EPS = 1e-6;
    const hits = elevCutters(m).map(q => elevCross(A, B, q.a, q.b))
      .filter(x => x && x.s >= -S_EPS && x.s <= 1 + S_EPS).map(x => x.t);
    const before = { ...m, a: { ...A }, b: { ...B } };
    if (mode === 'extend') {
      const end = tp >= 0.5 ? 'b' : 'a';
      const ahead = end === 'b' ? hits.filter(t => t > 1 + EPS) : hits.filter(t => t < -EPS);
      if (!ahead.length) { sayOnStrip('EXTEND \u2014 nothing ahead of that end for the line to meet.'); return; }
      const t = end === 'b' ? Math.min(...ahead) : Math.max(...ahead);
      m[end] = at(t);
      undoStack.push({ kind: 'props', edits: [{ item: m, before }] });
      markDirty();
      sayOnStrip('EXTEND \u2014 line run on to the next line it meets. UNDO puts it back.');
      paint();
      return;
    }
    const inside = hits.filter(t => t > EPS && t < 1 - EPS);
    const lo = Math.max(0, ...inside.filter(t => t < tp));
    const hi = Math.min(1, ...inside.filter(t => t > tp));
    if (lo <= EPS && hi >= 1 - EPS) {
      sayOnStrip('TRIM \u2014 nothing crosses this line, so there is no piece to take away. Delete removes the whole line.');
      return;
    }
    if (elevSelected === m.id) elevSelected = null;
    if (lo <= EPS) {
      m.a = at(hi);
      undoStack.push({ kind: 'props', edits: [{ item: m, before }] });
    } else if (hi >= 1 - EPS) {
      m.b = at(lo);
      undoStack.push({ kind: 'props', edits: [{ item: m, before }] });
    } else {
      // THE MIDDLE PIECE GOES: the line becomes two, each keeping its own
      // end's arrow.
      const arrows = m.arrows;
      const keepStart = arrows === 'start' || arrows === 'both';
      const keepEnd = arrows === 'end' || arrows === 'both';
      const second = { ...m, id: newMarkId(), a: at(hi), b: { ...B } };
      if (keepEnd) second.arrows = 'end'; else delete second.arrows;
      m.b = at(lo);
      if (keepStart) m.arrows = 'start'; else delete m.arrows;
      elevMarks().push(second);
      undoStack.push({ kind: 'batch', steps: [{ kind: 'props', edits: [{ item: m, before }] },
        { kind: 'add-item', list: elevMarks(), item: second }] });
    }
    markDirty();
    showElevMarkProps();
    sayOnStrip('TRIM \u2014 piece taken away. UNDO puts it back; Shift+press extends.');
    paint();
  };
  const elevPress = (e, rect) => {
    const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
    const raw = elevAt(cx, cy);
    if (!raw) return false;
    // A PHOTO IN HAND takes the press, whatever tool is up.
    if (typeof elevPhotoPress === 'function' && elevPhotoPress(e)) return true;
    const cut = activeCut();
    // SIGN ON AN ELEVATION (jb, 17 Dec 2026: "we should allow them to do
    // this command in an elevation"), model/36: the press is the middle of
    // the letters, on the wall face seen there.
    if (activeTool === 'sign') { window.ModelSigns?.placeOnElevation(raw, cut); return true; }
    // A SIGN PRESSED with the SELECT arrow: picked, and dragged along its
    // wall and up and down (jb, 17 Dec 2026: "allow it to be selected and
    // moved on the plan and elevation views both").
    if (activeTool === RESTING_TOOL && !e.shiftKey && window.ModelSigns?.elevPress(e, raw, cut)) return true;
    // SEVERAL AT ONCE (jb, 28 Dec 2026), model/43: SHIFT or ASSEMBLY adds.
    if (elevAddPress(cx, cy, e)) return true;
    if (activeTool === 'snapshot') {
      if (!elevSnapStart) {
        elevSnapStart = raw;
        elevSnapPress = { x: e.clientX, y: e.clientY };
        elevCursor = raw;
        sayOnStrip('DETAIL SNAPSHOT — drag to the opposite corner, or press it. ESC or right click drops the box.');
        paint();
        return true;
      }
      elevSnapshotTake(elevSnapStart, raw);
      return true;
    }
    // TRIM AND EXTEND ON A VIEW (jb, 22 Dec 2026: "the Q / cut line / doesn't
    // seem to work on the construction lines"): on the drafter's own lines,
    // construction lines among them, cut by every other line drawn over the
    // view and by the building's own ink. ALWAYS TAKEN HERE: falling through
    // would trim the hidden plan through its camera.
    if (activeTool === 'trim' || activeTool === 'extend') { elevTrimPress(cx, cy, raw, e); return true; }
    if (activeTool === 'line') {
      const here = elevPoint(raw, elevLineStart);
      if (!elevLineStart) {
        elevLineStart = here;
        elevCursor = here;
        sayOnStrip('LINE on the elevation — press where it ends, or R types its length. ENTER or right click to finish.');
        stripRefresh();
        paint();
        return true;
      }
      if (Math.hypot(here.u - elevLineStart.u, here.e - elevLineStart.e) < 0.05) return true;
      elevLineTo(here);
      stripRefresh();
      paint();
      return true;
    }
    if (activeTool === 'shape') {
      const here = elevPoint(raw, elevShapePts[elevShapePts.length - 1] || null);
      const first = elevShapePts[0];
      // BACK ON THE FIRST CORNER closes it, as on the plan.
      if (first && elevShapePts.length >= 3
        && Math.hypot(here.u - first.u, here.e - first.e) * elevFrame.pxPerFt <= 8) {
        elevCloseShape();
        paint();
        return true;
      }
      const last = elevShapePts[elevShapePts.length - 1];
      if (last && Math.hypot(here.u - last.u, here.e - last.e) < 0.02) return true;
      elevShapePts.push(here);
      elevCursor = here;
      stripRefresh();
      sayOnStrip(elevShapePts.length < 3
        ? 'SHAPE on the elevation — press the next corner.'
        : 'SHAPE — next corner, or ENTER / right click / the first corner to close it.');
      paint();
      return true;
    }
    if (activeTool === 'dimension') {
      if (elevDimPlacing) {
        const pieces = elevDimString(elevDimPts, raw);
        elevDimPts = [];
        elevDimPlacing = false;
        elevSnapLit = null;
        pieces.forEach(piece => addElevMark({ id: newMarkId(), cut: cut.name, ...piece }));
        sayOnStrip(pieces.length ? `DIMENSION — ${pieces.length} placed. Press the next string's first point.`
          : 'DIMENSION — nothing to measure along that way.');
        paint();
        return true;
      }
      const here = elevPoint(raw, null);
      const last = elevDimPts[elevDimPts.length - 1];
      if (last && Math.hypot(here.u - last.u, here.e - last.e) < 0.01) return true;
      elevDimPts.push(here);
      elevCursor = here;
      sayOnStrip(elevDimPts.length < 2 ? 'DIMENSION — press the next point.'
        : 'DIMENSION — the next point, or ENTER / right click to end the string.');
      paint();
      return true;
    }
    if (activeTool === 'annotation') {
      elevNotePress = { at: elevPoint(raw, null), x: e.clientX, y: e.clientY };
      return true;
    }
    if (activeTool === RESTING_TOOL) {
      // RIGID INSULATION's boards (model/40): a press on one holds it for
      // OBJ / PROP; a press anywhere else lets it go and carries on.
      if (window.ModelRigid && window.ModelRigid.press(cx, cy)) return true;
      // A STAIR'S HEADROOM DIMENSION (jb, 14 Dec 2026: "allow the user to
      // delete that dimension"): a press on it holds it, DELETE takes it off
      // this section, UNDO brings it back.
      const room = elevHeadroomAt(cx, cy);
      if (room) {
        elevSelected = null;
        if (elevTagSelected) elevTagSelected = null;
        if (selection.length) setSelection([]);
        elevHeadroomHeld = room.key;
        // ITS WORDS, pressed, drag on their own (jb, 21 Dec 2026).
        if (room.text) elevHeadroomTextDragStart(room, e);
        sayOnStrip(room.text
          ? 'Headroom dimension held \u2014 drag the words to move them; TEXT BACK in OBJ / PROP puts them back; DELETE takes it off this section.'
          : 'Headroom dimension held \u2014 DELETE takes it off this section; UNDO brings it back.');
        showElevMarkProps();
        paint();
        return true;
      }
      if (elevHeadroomHeld) { elevHeadroomHeld = null; showElevMarkProps(); paint(); }
      // A WINDOW OR DOOR SIZE FIRST (jb, 4 Dec 2026): its box is tight round
      // the figures, so a press in it means the size. The press picks it and
      // a drag from there moves it -- in the view's feet, so LAYOUT and
      // prints follow.
      const plate = elevTagAt(cx, cy);
      if (plate) {
        const f = (drawing.fenestrations || []).find(x => String(x.id) === plate.id);
        if (f) {
          elevSelected = null;
          if (selection.length) setSelection([]);
          const already = elevTagSelected === plate.id;
          elevTagSelected = plate.id;
          elevTagDrag = { f, sx: e.clientX, sy: e.clientY, along: Number(f.elevTag?.along) || 0,
            up: Number(f.elevTag?.up) || 0, du: plate.du || 1, pxPerFt: plate.pxPerFt || elevFrame.pxPerFt,
            before: { ...f, ...(f.elevTag ? { elevTag: { ...f.elevTag } } : {}) }, moved: false };
          if (!already) {
            sayOnStrip(`${f.type === 'door' ? 'Door' : 'Window'} size held \u2014 drag it to move it; `
              + 'TEXT size in OBJ / PROP.');
            showElevMarkProps();
          }
          paint();
          return true;
        }
      }
      if (elevTagSelected) { elevTagSelected = null; showElevMarkProps(); paint(); }
      // A JOINED LOT, or one of several picked, goes as one (model/43).
      if (elevPackPress(cx, cy, e)) { elevDimNode = null; return true; }
      // THE POINT WHERE TWO DIMENSIONS MEET, right on its tick (jb, 13 Dec
      // 2026): held for DELETE to take out.
      const node = elevDimNodeAt(cx, cy);
      const hadNode = elevDimNode;
      elevDimNode = node;
      if (hadNode && !node) paint();
      if (node) {
        elevSelected = null;
        sayOnStrip('Dimension point held \u2014 DELETE takes it out and joins the two dimensions into one.');
        showElevMarkProps();
        paint();
        return true;
      }
      // A DIMENSION'S NUMBER NEXT: pressed, it holds that dimension and a
      // drag carries the number alone (jb, 12 Dec 2026).
      const figure = elevDimFigureAt(cx, cy);
      const figMark = figure && (drawing.elevationMarks || []).find(x => String(x.id) === figure.id);
      if (figMark && figMark.kind === 'dim') {
        elevSelected = figMark.id;
        elevDimTextDragStart(figMark, e);
        sayOnStrip('Dimension number held \u2014 drag it to move the number; drag the line to slide the row; Delete removes it.');
        showElevMarkProps();
        paint();
        return true;
      }
      // THE HELD NOTE'S SIZE HANDLES (jb, 21 Dec 2026), as on a plan note.
      const sizing = elevNoteSizeStart(cx, cy, e);
      if (sizing) return true;
      // ITS POINTER'S END, a little way round it as on a plan note.
      const heldTip = elevHeldNoteTip();
      if (heldTip && Math.hypot(heldTip.x - cx, heldTip.y - cy) <= NOTE_TIP_GRAB_PX) {
        elevNoteDragStart(elevHeldNotePlate().m, e);
        return true;
      }
      const hit = elevMarkAt(cx, cy);
      // A STAIR ON A SECTION (jb, 13 Dec 2026: "can we select the stairs in
      // the elevation/sections and then press the OBJ PROP and change
      // stuff"). A hand mark drawn over it still wins; under that, a press
      // on a flight or landing holds that stair just as a click on the plan
      // does, so OBJ / PROP and the PROPERTIES box show its own panel and
      // every change there redraws the section.
      const stairHit = !hit ? elevStairAt(cx, cy) : null;
      if (stairHit) {
        if (elevSelected) elevSelected = null;
        if (!(selection.length === 1 && selection[0].item === stairHit)) {
          setSelection([{ type: 'stair', item: stairHit }]);
          sayOnStrip('Stair held \u2014 change it in OBJ / PROP; the section redraws as you go.');
        }
        paint();
        return true;
      }
      if (selection.length && !hit) { setSelection([]); paint(); }
      if (!hit) {
        if (elevSelected) { elevSelected = null; showElevMarkProps(); paint(); }
        return false;
      }
      if (selection.length) setSelection([]);
      const wasHeld = elevSelected === hit.id;
      elevSelected = hit.id;
      if (hit.kind === 'dim') elevDimDragStart(hit, e);
      if (hit.kind === 'note') elevNoteDragStart(hit, e);
      if (hit.kind === 'line' || hit.kind === 'shape') elevMarkDragStart(hit, e, wasHeld);
      sayOnStrip(hit.kind === 'dim' ? 'Dimension held — drag it to slide its row in or out; Delete removes it.'
        : hit.kind === 'note' ? 'Note held — drag it (or its pointer\'s tip) to move it, double-click to retype; OBJ / PROP for its box; Delete removes it.'
          : { line: 'Line', shape: 'Shape' }[hit.kind] + ' held — drag it to move it; Delete removes it.');
      showElevMarkProps();
      paint();
      return true;
    }
    return false;
  };
  const elevMove = e => {
    const rect = canvas.getBoundingClientRect();
    const raw = elevAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!raw) return;
    if (activeTool === 'line') elevCursor = elevPoint(raw, elevLineStart);
    else if (activeTool === 'shape') elevCursor = elevPoint(raw, elevShapePts[elevShapePts.length - 1] || null);
    else if (activeTool === 'dimension') {
      if (elevDimPlacing) { elevSnapLit = null; elevCursor = raw; } else elevCursor = elevPoint(raw, null);
    } else if (activeTool === 'annotation') elevCursor = elevPoint(raw, null);
    else { elevSnapLit = null; elevCursor = raw; }
    if (!elevSnapLit) delete canvas.dataset.elevSnap;
    if (elevRun()) stripRefresh();
    paint();
  };
  // THE PANEL FOR A HELD SHAPE: its HATCH and LINETYPE (model/15).
  const showElevMarkProps = () => {
    // HELD RIGID INSULATION: layers, each, total, gap / reach / slope (model/40).
    if (window.ModelRigid && window.ModelRigid.held() && window.ModelRigid.here() && window.ModelProps) {
      window.ModelProps.set('RIGID INSULATION', window.ModelRigid.panel());
      selectionPanelUp = true;
      if (typeof renderObjProp === 'function') renderObjProp();
      return;
    }
    const tagF = elevTagSelected && activeCut()
      && (drawing?.fenestrations || []).find(x => String(x.id) === String(elevTagSelected));
    if (tagF && typeof elevTagPropsNode === 'function' && window.ModelProps) {
      window.ModelProps.set(tagF.type === 'door' ? 'DOOR SIZE' : 'WINDOW SIZE', elevTagPropsNode(tagF));
      selectionPanelUp = true;
      if (typeof renderObjProp === 'function') renderObjProp();
      return;
    }
    // A HELD HEADROOM DIMENSION: what it reads, and DELETE (model/15).
    if (elevHeadroomHeld != null && activeCut() && typeof elevHeadroomPropsNode === 'function' && window.ModelProps) {
      window.ModelProps.set('HEADROOM DIMENSION', elevHeadroomPropsNode(String(elevHeadroomHeld)));
      selectionPanelUp = true;
      if (typeof renderObjProp === 'function') renderObjProp();
      return;
    }
    const several = activeCut() ? elevPicksPanel() : null;
    if (several && window.ModelProps) {
      window.ModelProps.set(several.title, several.node);
      selectionPanelUp = true;
      if (typeof renderObjProp === 'function') renderObjProp();
      return;
    }
    const m = elevSelected && (drawing?.elevationMarks || []).find(x => x.id === elevSelected);
    if (m && m.kind === 'shape' && typeof elevShapePropsNode === 'function' && window.ModelProps) {
      window.ModelProps.set('SHAPE', elevShapePropsNode(m));
      selectionPanelUp = true;
      if (typeof renderObjProp === 'function') renderObjProp();
      return;
    }
    // A HELD DIMENSION: TEXT BACK puts a moved number on its line again.
    if (m && m.kind === 'dim' && typeof elevDimPropsNode === 'function' && window.ModelProps) {
      window.ModelProps.set('DIMENSION', elevDimPropsNode(m));
      selectionPanelUp = true;
      if (typeof renderObjProp === 'function') renderObjProp();
      return;
    }
    // A HELD NOTE GETS THE PLAN NOTE'S PANEL (jb, 14 Dec 2026).
    if (m && m.kind === 'note' && window.ModelProps) {
      window.ModelProps.set('NOTE', elevNotePropsNode(m));
      selectionPanelUp = true;
      if (typeof renderObjProp === 'function') renderObjProp();
      return;
    }
    // A HELD LINE GETS THE PLAN LINE'S PANEL (jb, 19 Nov): WEIGHT, STYLE,
    // ARROWS, COLOUR, here and in OBJ / PROP.
    if (m && m.kind === 'line' && typeof elevLinePropsNode === 'function' && window.ModelProps) {
      window.ModelProps.set('LINE', elevLinePropsNode(m));
      selectionPanelUp = true;
      if (typeof renderObjProp === 'function') renderObjProp();
      return;
    }
    if (typeof showSelectionProps === 'function') showSelectionProps();
    if (typeof renderObjProp === 'function') renderObjProp();
  };
  const elevNoteLift = e => {
    const press = elevNotePress;
    elevNotePress = null;
    const rect = canvas.getBoundingClientRect();
    const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8;
    const lift = elevAt(e.clientX - rect.left, e.clientY - rect.top) || press.at;
    // POINTER'S FIRST TAP is the thing pointed at; the text waits for the next.
    if (notePointer && !moved && !elevPointerTip) {
      elevPointerTip = press.at;
      elevCursor = press.at;
      sayOnStrip('POINTER — now tap where the text goes.');
      paint();
      return;
    }
    // A DRAG IS A LEADER: pressed on the thing, lifted where the text goes.
    // POINTER's second tap is the same thing in two presses.
    const pointed = elevPointerTip;
    elevPointerTip = null;
    const at = pointed ? press.at : (moved ? lift : press.at);
    const tip = pointed || (moved ? press.at : null);
    // BORN BOXED (jb, 14 Dec 2026): a note on a view is the plan note now --
    // several lines, Ctrl+B / I / U, and the NOTE panel's last-picked look
    // (size, BORDER, INSIDE ...). `text` keeps its first line for an old reader.
    const place = (body, fmt = [], extra = {}) => {
      const look = typeof noteStyleDefaults === 'function' ? noteStyleDefaults() : { caps: true };
      const first = String(body.split('\n').find(line => line.trim()) || body).trim().slice(0, 200);
      const mark = { id: newMarkId(), cut: activeCut().name, kind: 'note', at,
        text: look.caps === false ? first : first.toUpperCase(),
        body, ...(tip ? { tip, end: noteEnd === 'none' ? 'arrow' : noteEnd } : {}),
        ...look, ...(fmt.length ? { fmt } : {}), ...extra };
      addElevMark(mark);
      // A STAIR ANNOTATION is held at once, for its BORDER / INSIDE; a plain
      // note leaves the ANNOTATION panel up for the next one, as before.
      if (extra.stairInfo) { elevSelected = mark.id; showElevMarkProps(); }
      return mark;
    };
    // STAIR ANNOTATION (model/35): the words are the stairs', no box opens.
    const stairInfo = window.ModelStairInfo?.take();
    if (stairInfo) {
      // A tall block: tapped, it hangs from its top left corner.
      place(stairInfo.body, stairInfo.fmt, { stairInfo: stairInfo.stairInfo, ...(tip ? {} : { node: 'tl' }) });
      sayOnStrip('STAIR ANNOTATION placed — it follows the stairs. OBJ / PROP sets its border, inside and lines.');
      paint();
      return;
    }
    askNoteText(e.clientX, e.clientY, (body, fmt) => {
      paint();
      if (!body || !body.trim()) return;
      place(body, fmt || []);
      paint();
    }, { lines: true, caps: false });
  };
  // ── A NOTE ON A VIEW, HELD (jb, 14 Dec 2026) ───────────────────────────
  // The plan note's OBJ / PROP (noteLookNode, model/15) on a view's note, a
  // drag to move it (its block, or its pointer's tip), and EDIT TEXT / a
  // double-click to retype it. A one-line note from before becomes a boxed
  // one the first time a property is set on it.
  const elevNoteBoxed = m => typeof m?.body === 'string' && m.body !== '';
  const elevNoteBefore = m => JSON.parse(JSON.stringify(m));
  const elevNoteToBox = m => { if (!elevNoteBoxed(m)) { m.body = String(m.text || ''); if (typeof m.caps !== 'boolean') m.caps = true; } };
  const ELEV_NOTE_LOOK = ['weight', 'style', 'heightFt', 'font', 'node', 'tie', 'align', 'rot', 'outline', 'fill', 'caps'];
  const writeElevNoteProps = (list, patch) => {
    const edits = list.map(m => ({ item: m, before: elevNoteBefore(m) }));
    list.forEach(m => {
      elevNoteToBox(m);
      Object.entries(patch).forEach(([key, value]) => {
        if (key === 'fillOpacity') return;
        if (value == null || (key === 'fill' && value === false) || (key === 'outline' && value === false)) delete m[key];
        else m[key] = value;
      });
    });
    undoStack.push({ kind: 'props', edits });
    const look = {};
    Object.keys(patch).forEach(key => { if (ELEV_NOTE_LOOK.includes(key)) look[key] = patch[key]; });
    if (Object.keys(look).length && typeof setNoteDefaults === 'function') setNoteDefaults(look);
    markDirty();
    showElevMarkProps();
    paint();
  };
  const elevNoteText = m => {
    const plate = elevNotePlates.find(p => p.id === m.id);
    const rect = canvas.getBoundingClientRect();
    let left, top, width = 180;
    if (plate) {
      const xs = plate.quad.map(q => q.x), ys = plate.quad.map(q => q.y);
      left = Math.min(...xs); top = Math.min(...ys); width = Math.max(180, Math.max(...xs) - left);
    } else { const t = elevPx(m.at); left = t.x; top = t.y - 10; }
    const box = noteRichBox({ body: elevNoteBoxed(m) ? m.body : String(m.text || ''), fmt: m.fmt,
      caps: m.caps !== false });
    box.dataset.noteEdit = '';
    box.dataset.elevNoteEdit = '';
    Object.assign(box.style, { position: 'fixed', left: `${rect.left + left}px`, top: `${rect.top + top}px`,
      minWidth: `${width}px`, zIndex: 50 });
    let settled = false;
    let dropChip = null;
    const settle = keep => {
      if (settled) return;
      settled = true;
      dropChip?.();
      const { text: typed, fmt: marks } = noteRichValue(box);
      const body = typeof m.caps === 'boolean' || elevNoteBoxed(m) ? typed : typed.toUpperCase();
      const fmt = noteFmtFor(marks, typed, body);
      box.remove();
      const sameFmt = JSON.stringify(fmt) === JSON.stringify(Array.isArray(m.fmt) ? m.fmt : []);
      if (!keep || !body.trim() || (elevNoteBoxed(m) && body === m.body && sameFmt)) return;
      undoStack.push({ kind: 'props', edits: [{ item: m, before: elevNoteBefore(m) }] });
      elevNoteToBox(m);
      m.body = body;
      const first = String(body.split('\n').find(line => line.trim()) || body).trim().slice(0, 200);
      m.text = m.caps === false ? first : first.toUpperCase();
      if (fmt.length) m.fmt = fmt; else delete m.fmt;
      // Retyped, a STAIR ANNOTATION is the drafter's own note (model/35).
      delete m.stairInfo;
      markDirty();
      showElevMarkProps();
      paint();
    };
    box.addEventListener('keydown', ev => {
      ev.stopPropagation();
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); settle(true); return; }
      if (ev.key === 'Escape') { ev.preventDefault(); settle(false); return; }
      noteRichKey(ev);
    });
    box.addEventListener('blur', () => settle(true));
    document.body.appendChild(box);
    dropChip = noteCloseChip(box, () => settle(true));
    box.focus();
    selectAllIn(box);
  };
  const elevNoteOps = m => ({
    editText: () => elevNoteText(m),
    pointerOff: list => writeElevNoteProps(list, { tip: null, end: null }),
    pointerOn: (list, end) => {
      const edits = list.map(n => ({ item: n, before: elevNoteBefore(n) }));
      const off = 40 / Math.max(1, elevFrame?.pxPerFt || 10);
      list.forEach(n => { elevNoteToBox(n); n.tip = { u: n.at.u - off, e: n.at.e - off }; n.end = end; });
      undoStack.push({ kind: 'props', edits });
      markDirty(); showElevMarkProps(); paint();
    },
    setEnd: id => writeElevNoteProps([m], m.tip ? { end: id } : {}),
  });
  const elevNotePropsNode = m => {
    const read = key => {
      if (key === 'end') return m.tip ? (m.end || 'arrow') : 'none';
      if (key === 'caps') return m.caps !== false;
      if (key === 'outline' || key === 'fill') return m[key] === true;
      return m[key] ?? null;
    };
    return noteLookNode(read, patch => writeElevNoteProps([m], patch), [m], elevNoteOps(m));
  };
  // A press on a held note's block or pointer, and its drag.
  let elevNoteDrag = null;
  // A HELD VIEW NOTE'S BOX SIZED BY ITS HANDLES (jb, 21 Dec 2026): the plan
  // note's handles and rule (model/01 noteSizeTo), the text point in u/e.
  const elevHeldNotePlate = () => {
    if (!elevSelected || (typeof elevPicks === 'function' && elevPicks().length > 1)) return null;
    const m = (drawing?.elevationMarks || []).find(x => x.id === elevSelected);
    const plate = m && m.kind === 'note' ? elevNotePlates.find(p => p.id === m.id) : null;
    return plate && plate.box ? { m, plate } : null;
  };
  // Its pointer's end on the glass, for the handle there and its grab.
  const elevHeldNoteTip = () => {
    const held = elevHeldNotePlate();
    return held && held.m.tip ? elevPx(held.m.tip) : null;
  };
  const elevNoteSizeHandles = () => {
    const held = elevHeldNotePlate();
    return held ? noteSizeHandlesOf(held.plate.box) : null;
  };
  const elevNoteSizeEnv = d => ({
    t0: elevPx(d.at),
    boxOf: () => {
      const R = window.DraftRender2D;
      const m = d.m;
      const text = elevPx(m.at), anchor = m.tip ? elevPx(m.tip) : text;
      return R.noteBoxScreen2D(ctx, anchor, text, { ...m, end: m.tip ? (m.end || 'arrow') : 'none' },
        d.plate.pxPerFt, d.plate.inkScale);
    },
    setText: ts => {
      const p = elevAt(ts.x, ts.y);
      if (p) d.m.at = { u: Math.round(p.u * 1e6) / 1e6, e: Math.round(p.e * 1e6) / 1e6 };
    },
  });
  const elevNoteSizeStart = (cx, cy, e) => {
    const held = elevHeldNotePlate();
    const handle = held ? noteSizeHandleOn(noteSizeHandlesOf(held.plate.box), { x: cx, y: cy }) : null;
    if (!handle) return false;
    elevNoteToBox(held.m);
    elevNoteDrag = { m: held.m, part: 'size', note: held.m, handle, box: held.plate.box, plate: held.plate,
      at: { ...held.m.at }, before: elevNoteBefore(held.m), sx: e.clientX, sy: e.clientY, moved: false };
    return true;
  };
  const elevNoteDragStart = (m, e) => {
    const rect = canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
    const grab = elevAt(cx, cy);
    if (!grab) return;
    const tip = m.tip ? elevPx(m.tip) : null;
    const part = tip && Math.hypot(tip.x - cx, tip.y - cy) <= NOTE_TIP_GRAB_PX ? 'tip' : 'text';
    elevNoteDrag = { m, part, grab, at: { ...m.at }, tip: m.tip ? { ...m.tip } : null, before: elevNoteBefore(m),
      sx: e.clientX, sy: e.clientY, moved: false };
  };
  window.addEventListener('pointermove', e => {
    const d = elevNoteDrag;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return;
    const rect = canvas.getBoundingClientRect();
    const raw = elevAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!raw) return;
    d.moved = true;
    if (d.part === 'size') {
      noteSizeTo(d, { x: e.clientX - rect.left, y: e.clientY - rect.top }, elevNoteSizeEnv(d));
      paint();
      return;
    }
    const du = raw.u - d.grab.u, de = raw.e - d.grab.e;
    const clean = v => Math.round(v * 1e6) / 1e6;
    if (d.part === 'tip') { const p = elevPoint(raw, null); d.m.tip = { u: clean(p.u), e: clean(p.e) }; }
    else d.m.at = { u: clean(d.at.u + du), e: clean(d.at.e + de) };
    paint();
  });
  const elevNoteDragEnd = () => {
    const d = elevNoteDrag;
    elevNoteDrag = null;
    if (!d || !d.moved) return;
    undoStack.push({ kind: 'props', edits: [{ item: d.m, before: d.before }] });
    markDirty();
    sayOnStrip(d.part === 'size' ? 'Note box sized \u2014 the words wrap to its width; FIT TO WORDS in OBJ / PROP undoes it.'
      : d.part === 'tip' ? 'Pointer moved \u2014 UNDO puts it back.' : 'Note moved \u2014 UNDO puts it back.');
    if (d.part === 'size') showElevMarkProps();
    paint();
  };
  window.addEventListener('pointerup', elevNoteDragEnd);
  window.addEventListener('pointercancel', elevNoteDragEnd);
  canvas.addEventListener('dblclick', e => {
    if (!drawing || !activeCut() || activeTool !== RESTING_TOOL) return;
    const rect = canvas.getBoundingClientRect();
    const m = elevMarkAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!m || m.kind !== 'note') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    elevNoteDrag = null;
    elevSelected = m.id;
    showElevMarkProps();
    elevNoteText(m);
  });
  // A CLOSE CHIP UNDER A NOTE'S TEXT BOX (jb, 14 Dec 2026: "i want to make
  // a NEW LINE by pressing enter but it closes the text box" -- "maybe a
  // little CLOSE box bottom right" -- "under the text box"). In a box that
  // takes several lines ENTER is a new line, like any text box; the words
  // are kept by CLOSE, by a click anywhere away from the box, or by
  // Ctrl+Enter, and Escape drops the change. The chip sits under the box's
  // bottom-right corner and follows it as the box grows. A press on it
  // keeps the focus in the box (no blur), so the click alone closes.
  // Returns the chip's remover, for the box's own settle to call.
  const noteCloseChip = (box, close) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.textContent = 'CLOSE';
    chip.dataset.noteClose = '';
    chip.title = 'Keep the words and close the box (or click away; Esc drops the change)';
    Object.assign(chip.style, { position: 'fixed', zIndex: 51, padding: '2px 10px',
      font: "600 12px 'Barlow Condensed', system-ui, sans-serif", letterSpacing: '0.06em',
      color: '#fff', background: '#1f3b5c', border: '1px solid #9fb6d0', borderRadius: '3px',
      cursor: 'pointer' });
    const place = () => {
      if (!chip.isConnected) return;
      const r = box.getBoundingClientRect();
      chip.style.left = `${Math.max(0, r.right - chip.offsetWidth)}px`;
      chip.style.top = `${r.bottom + 3}px`;
    };
    chip.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); });
    chip.addEventListener('mousedown', ev => { ev.preventDefault(); ev.stopPropagation(); });
    chip.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); close(); });
    document.body.appendChild(chip);
    place();
    box.addEventListener('input', place);
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null;
    watch?.observe(box);
    return () => { watch?.disconnect(); chip.remove(); };
  };
  // ── A NOTE'S WORDS WITH BOLD, ITALIC AND UNDERLINE ─────────────────────
  // jb, 14 Dec 2026: "i'd like to underline titles in the text boxes
  // annotations can we allow CTL-U to work, might as well get CTL-B for bold
  // and CTL I for italic too" -- shown in the box as typed (his pick). The
  // plan's note box is an editable block rather than a textarea, so it can
  // show them: select words, Ctrl+B / Ctrl+I / Ctrl+U turns each on or off
  // (and the browser's own Ctrl+B / I / U -- bookmarks, view source -- never
  // fire while it is open). ENTER is a new line; a paste comes in as plain
  // words. What it holds reads back as the body plus `fmt`, a list of
  // [start, end, flags] (b / i / u) over it, which the painter draws
  // (render-2d noteRuns) and the format keeps.
  const ensureNoteRichStyle = () => {
    if (document.getElementById('note-rich-style')) return;
    const style = document.createElement('style');
    style.id = 'note-rich-style';
    style.textContent = '[data-note-rich] b, [data-note-rich] strong { font-weight: 800; }'
      + ' [data-note-rich]:empty::before { content: attr(data-placeholder); opacity: 0.55; }';
    document.head.appendChild(style);
  };
  const noteRichBox = ({ body = '', fmt = null, caps = false, placeholder = '' } = {}) => {
    ensureNoteRichStyle();
    const box = document.createElement('div');
    box.contentEditable = 'true';
    // SPELL CHECK ON (jb, 18 Dec 2026: "a spell check for my roughdrafter
    // program too ... for the annotations and specification"): the browser's
    // own red underline, in the box only -- a placed note on the plan is
    // painted, and never shows it.
    box.spellcheck = true;
    box.dataset.noteRich = '';
    box.setAttribute('role', 'textbox');
    box.setAttribute('aria-multiline', 'true');
    if (placeholder) box.dataset.placeholder = placeholder;
    // 500, not the page's 600: the browser counts 600 as bold already, and
    // Ctrl+B would take bold OFF rather than put it on.
    Object.assign(box.style, { font: "500 14px 'Barlow Condensed', system-ui, sans-serif", padding: '2px 6px',
      whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxWidth: '60vw', maxHeight: '50vh', overflow: 'auto',
      minHeight: '2.6em', lineHeight: '1.25', background: 'Field', color: 'FieldText',
      border: '1px solid #8a8a8a', borderRadius: '2px', outline: 'none', boxSizing: 'border-box',
      textTransform: caps ? 'uppercase' : 'none', cursor: 'text' });
    // The words as they stand, with their marks.
    const R = window.DraftRender2D;
    const lines = R?.noteRuns ? R.noteRuns({ body, fmt })
      : String(body).split('\n').map(text => [{ text, b: false, i: false, u: false }]);
    if (String(body)) {
      lines.forEach((runs, n) => {
        if (n) box.appendChild(document.createElement('br'));
        runs.forEach(run => {
          let node = document.createTextNode(run.text);
          [['u', run.u], ['i', run.i], ['b', run.b]].forEach(([tag, on]) => {
            if (!on) return;
            const el = document.createElement(tag);
            el.appendChild(node);
            node = el;
          });
          box.appendChild(node);
        });
      });
    }
    box.addEventListener('paste', ev => {
      ev.preventDefault();
      const text = ev.clipboardData?.getData('text/plain') || '';
      if (text) document.execCommand('insertText', false, text.replace(/\r\n?/g, '\n'));
    });
    box.addEventListener('drop', ev => ev.preventDefault());
    return box;
  };
  // The box's own keys: ENTER a new line, Ctrl+B / I / U the marks. True
  // when the key was the box's.
  const noteRichKey = ev => {
    const mod = (ev.ctrlKey || ev.metaKey) && !ev.altKey;
    const key = String(ev.key || '').toLowerCase();
    if (mod && ['b', 'i', 'u'].includes(key)) {
      ev.preventDefault();
      try { document.execCommand('styleWithCSS', false, false); } catch { /* not every browser */ }
      document.execCommand({ b: 'bold', i: 'italic', u: 'underline' }[key]);
      return true;
    }
    if (ev.key === 'Enter' && !mod) {
      ev.preventDefault();
      document.execCommand('insertLineBreak');
      return true;
    }
    return false;
  };
  // What the box holds: each character with its marks, read off the tags
  // and inline styles the browser wrote (the innermost says last).
  const noteRichChars = box => {
    const chars = [];
    const walk = (node, flags) => {
      if (node.nodeType === 3) {
        for (const c of node.nodeValue) chars.push([c === ' ' ? ' ' : c, flags]);
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      if (tag === 'BR') { chars.push(['\n', '']); return; }
      let b = flags.includes('b'), i = flags.includes('i'), u = flags.includes('u');
      if (node !== box) {
        // A browser that writes lines as blocks: each block starts a line.
        if (/^(DIV|P|LI)$/.test(tag) && chars.length && chars[chars.length - 1][0] !== '\n') chars.push(['\n', '']);
        if (tag === 'B' || tag === 'STRONG') b = true;
        if (tag === 'I' || tag === 'EM') i = true;
        if (tag === 'U') u = true;
        const css = node.style;
        if (css?.fontWeight) b = css.fontWeight === 'bold' || css.fontWeight === 'bolder' || Number(css.fontWeight) >= 700;
        if (css?.fontStyle) i = css.fontStyle === 'italic' || css.fontStyle === 'oblique';
        const line = css?.textDecorationLine || css?.textDecoration;
        if (line) u = /underline/.test(line);
      }
      const next = `${b ? 'b' : ''}${i ? 'i' : ''}${u ? 'u' : ''}`;
      node.childNodes.forEach(child => walk(child, next));
    };
    walk(box, '');
    return chars;
  };
  // The words and their marks, trimmed as a note always was: each line's
  // end (and its start too with `trimStart`), blank lines at either end,
  // and the first line's start. The marks follow the trim.
  const noteRichValue = (box, { trimStart = false } = {}) => {
    const lines = [[]];
    noteRichChars(box).forEach(ch => (ch[0] === '\n' ? lines.push([]) : lines[lines.length - 1].push(ch)));
    const blank = ch => /\s/.test(ch[0]);
    const cut = lines.map(line => {
      let a = 0, z = line.length;
      if (trimStart) while (a < z && blank(line[a])) a += 1;
      while (z > a && blank(line[z - 1])) z -= 1;
      return line.slice(a, z);
    });
    while (cut.length && !cut[0].length) cut.shift();
    while (cut.length && !cut[cut.length - 1].length) cut.pop();
    if (cut.length) {
      let a = 0;
      while (a < cut[0].length && blank(cut[0][a])) a += 1;
      cut[0] = cut[0].slice(a);
    }
    const flat = [];
    cut.forEach((line, n) => { if (n) flat.push(['\n', '']); flat.push(...line); });
    const text = flat.map(ch => ch[0]).join('');
    const fmt = [];
    let from = 0, on = '';
    for (let k = 0; k <= flat.length; k += 1) {
      const f = k < flat.length && flat[k][0] !== '\n' ? flat[k][1] : '';
      if (f !== on) {
        if (on) fmt.push([from, k, on]);
        from = k;
        on = f;
      }
    }
    return { text, fmt };
  };
  // Marks that still fit words whose case was changed (a capital that
  // changes a word's length drops them rather than shift them).
  const noteFmtFor = (fmt, before, after) => (fmt.length && before.length === after.length ? fmt : []);
  const selectAllIn = box => {
    const range = document.createRange();
    range.selectNodeContents(box);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  };
  const caretToEnd = box => {
    const range = document.createRange();
    range.selectNodeContents(box);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  };
  // A small box where the note goes; Enter keeps it, Escape drops it.
  // With `lines` (a plan note), ENTER starts a new line and the words are
  // placed by the CLOSE chip under the box, a click away or Ctrl+Enter
  // (noteCloseChip); Shift+Enter is a new line too, as it was.
  // `initial` is the words already there (EDIT TEXT on a placed note);
  // `caps` false keeps the case as typed (the NOTE panel's CAPS chip off).
  // With `lines` (a plan note) it is the rich box (noteRichBox): BOLD /
  // ITALIC / UNDERLINE on Ctrl+B / I / U, and `done` gets the marks too.
  const askNoteText = (clientX, clientY, done, { lines = false, initial = '', caps = true } = {}) => {
    const box = lines
      ? noteRichBox({ body: initial, caps: false,
        placeholder: 'NOTE — Enter for a new line, Ctrl+B / I / U, CLOSE or click away to place' })
      : document.createElement('input');
    if (!lines) {
      box.type = 'text';
      if (initial) box.value = initial;
      box.placeholder = 'NOTE — Enter to place';
      Object.assign(box.style, { font: "600 14px 'Barlow Condensed', system-ui, sans-serif", padding: '2px 6px' });
    }
    box.dataset.elevNote = '';
    Object.assign(box.style, { position: 'fixed', left: `${clientX}px`, top: `${clientY - 14}px`,
      zIndex: 50, minWidth: lines ? '260px' : '180px' });
    let settled = false;
    let dropChip = null;
    const settle = keep => {
      if (settled) return;
      settled = true;
      let typed = '', fmt = [];
      if (keep && lines) ({ text: typed, fmt } = noteRichValue(box, { trimStart: true }));
      else if (keep) typed = box.value.split('\n').map(line => line.trim()).join('\n').trim();
      const text = caps ? typed.toUpperCase() : typed;
      dropChip?.();
      box.remove();
      done(text, noteFmtFor(fmt, typed, text));
    };
    box.addEventListener('keydown', ev => {
      ev.stopPropagation();
      // A one-line box (an elevation note) places on ENTER; a several-line
      // box takes ENTER as a new line and places on Ctrl/Cmd+ENTER.
      if (ev.key === 'Enter' && (!lines || ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); settle(true); return; }
      if (ev.key === 'Escape') { ev.preventDefault(); settle(false); return; }
      if (lines) noteRichKey(ev);
    });
    box.addEventListener('blur', () => settle(true));
    document.body.appendChild(box);
    if (lines) dropChip = noteCloseChip(box, () => settle(true));
    // AT ONCE, not on the next tick: the drafter starts typing the moment the
    // box shows, and a key that lands before it has focus goes to the page --
    // where S, C, K and the rest are tool letters.
    box.focus();
    if (lines) caretToEnd(box);
  };
  // The headroom dimension under a point (the last paint's boxes, cut-view
  // paintStairHeadroom), 2 px of slack; the last drawn wins.
  const elevHeadroomAt = (cx, cy) => {
    for (let i = elevHeadroomPlates.length - 1; i >= 0; i -= 1) {
      const p = elevHeadroomPlates[i];
      if (cx >= p.x - 2 && cx <= p.x + p.w + 2 && cy >= p.y - 2 && cy <= p.y + p.h + 2) return p;
    }
    return null;
  };
  // DELETE on a held headroom dimension: the section keeps its key in
  // `headroomOff` and draws it no more. One undo step.
  const deleteElevHeadroom = () => {
    const cut = activeCut();
    const key = elevHeadroomHeld;
    elevHeadroomHeld = null;
    if (!cut || key == null) return;
    if (!Array.isArray(cut.headroomOff)) cut.headroomOff = [];
    if (!cut.headroomOff.includes(key)) {
      cut.headroomOff.push(key);
      undoStack.push({ kind: 'add-item', list: cut.headroomOff, item: key });
      markDirty();
      sayOnStrip('Headroom dimension taken off this section \u2014 UNDO brings it back.');
    }
    showElevMarkProps();
    paint();
  };
  const deleteElevMark = () => {
    if (elevDeletePicks()) return;
    const list = elevMarks();
    const index = list.findIndex(m => m.id === elevSelected);
    elevSelected = null;
    if (index < 0) return;
    const [item] = list.splice(index, 1);
    undoStack.push({ kind: 'remove-item', list, index, item });
    markDirty();
    showElevMarkProps();
    // SAID, so the strip no longer reads "DELETE REMOVES IT" over a mark
    // that is already gone (jb, 14 Dec 2026: dims "can be deleted properly").
    const what = { dim: 'Dimension', line: 'Line', note: 'Note', shape: 'Shape' }[item?.kind] || 'It';
    sayOnStrip(`${what} deleted \u2014 UNDO puts it back.`);
    paint();
  };
  toolListeners.push(next => {
    elevSnapStart = null;
    elevSnapPress = null;
    // THE CAMERA SAYS WHERE IT WORKS. On a plan it arms and does nothing,
    // which without a word reads as a broken key.
    if (next === 'snapshot') {
      sayOnStrip(drawing && activeCut() ? SNAPSHOT_READY
        : 'DETAIL SNAPSHOT works on an elevation or a section — open one (E1 to E4, or a CUT) and box the part to take.');
    }
    elevLineStart = null;
    elevNotePress = null;
    elevPointerTip = null;
    elevShapePts = [];
    elevDimPts = [];
    elevDimPlacing = false;
    elevDimNode = null;
    elevSnapLit = null;
    if (drawing && activeCut()) {
      if (next === 'line') sayOnStrip('LINE on the elevation — press where it starts.');
      if (next === 'shape') sayOnStrip('SHAPE on the elevation — press the first corner. Corners catch the drawing\'s nodes.');
      if (next === 'dimension') sayOnStrip('DIMENSION on the elevation — press the points (HORIZ / VERT / DIAG), ENTER, then where the string stands.');
      if (next === 'annotation') sayOnStrip('NOTE — tap where the text goes, or press on the thing and drag to the text for a pointer. POINTER in the panel: tap the thing, then the text.');
    }
  });

  // ── NOTES ON THE PLAN ──────────────────────────────────────────────────
  //
  // jb, 10 Nov: "when i am drawing the site plan i want to make a annotation
  // with the plan info (i put it in the rm tag) i tried the ANNOTATION and it
  // didn't draw and arrow or make a text box" -- "it act like just a grab and
  // move the screen function". The tool above worked on an elevation alone;
  // on a plan the press fell through to the pan. The plan's notes
  // (drawing.notes: anchor, text point, body) already move, select, delete
  // and print on LAYOUT's sheets, so this is the gesture that makes one:
  //
  //   TAP            a text box where the tap was, no leader.
  //   POINTER on     tap the thing, then tap where the text goes.
  //   PRESS AND DRAG from the thing to where the text goes -- a leader
  //                  either way, ending as POINTER END says.
  //
  // Then the words: a box that takes several lines (Shift+Enter, for a plan
  // heading like his), Enter places it, Escape drops it. The first tap of a
  // pointer catches a node within reach, so a leader lands on the lot's
  // corner rather than a foot off it. ROOF and SITE hold everything, and a
  // note there is stored as 'plan' -- the format drops a note with no view.
  let planNotePress = null;   // { at, x, y } -- a note press not yet lifted
  let planPointerTip = null;  // world point -- POINTER's first tap, waiting for the text
  const planNoteInHand = () => activeTool === 'annotation' && !!planPointerTip;
  const noteNodeOrHere = at => {
    const node = typeof snapNodeAt === 'function' ? snapNodeAt(at) : null;
    return node ? { x: node.x, z: node.z } : { x: at.x, z: at.z };
  };
  const notePress = (at, e) => {
    // The press is claimed: a canvas press moves focus by default, AFTER the
    // handler, and that default would blur the text box the lift opens.
    e.preventDefault();
    planNotePress = { at: { x: at.x, z: at.z }, x: e.clientX, y: e.clientY };
  };
  const addPlanNote = (anchor, text, body, end, fmt = [], extra = {}) => {
    const { levelId } = onActiveLevel();
    drawing.notes = drawing.notes || [];
    const id = drawing.notes.reduce((top, n) => Math.max(top, Number(n.id) || 0), 0) + 1;
    // Born with the NOTE panel's last-picked look (model/15, noteStyleDefaults).
    return selectPlaced('note', addItem(drawing.notes, {
      id, anchor: { x: anchor.x, y: 0, z: anchor.z }, text: { x: text.x, y: 0, z: text.z },
      levelId, view: activeViewId() || 'plan', body, end,
      fill: false, fillOpacity: 0.85, outline: false, bullnose: 0, layer: 'A-ANNO-NOTE',
      ...(typeof noteStyleDefaults === 'function' ? noteStyleDefaults() : {}),
      ...(fmt.length ? { fmt } : {}),
      ...extra,
    }));
  };
  const planNoteLift = e => {
    const press = planNotePress;
    planNotePress = null;
    const rect = canvas.getBoundingClientRect();
    const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8;
    const lift = toWorld(e.clientX - rect.left, e.clientY - rect.top);
    if (notePointer && !moved && !planPointerTip) {
      planPointerTip = noteNodeOrHere(press.at);
      sayOnStrip('POINTER — now tap where the text goes.');
      paint();
      return;
    }
    const pointed = planPointerTip;
    planPointerTip = null;
    const text = pointed ? press.at : (moved ? lift : press.at);
    const anchor = pointed || (moved ? noteNodeOrHere(press.at) : press.at);
    const leader = !!pointed || moved;
    // A leader of no length is a note with none: the format drops the other.
    const end = leader && Math.hypot(text.x - anchor.x, text.z - anchor.z) >= 0.01 ? noteEnd : 'none';
    // STAIR ANNOTATION (model/35): the words are the stairs', no box opens.
    const stairInfo = window.ModelStairInfo?.take();
    if (stairInfo) {
      addPlanNote(end === 'none' ? text : anchor, text, stairInfo.body, end, stairInfo.fmt,
        { stairInfo: stairInfo.stairInfo, ...(end === 'none' ? { node: 'tl' } : {}) });
      sayOnStrip('STAIR ANNOTATION placed — it follows the stairs. OBJ / PROP sets its border, inside and lines.');
      paint();
      return;
    }
    askNoteText(e.clientX, e.clientY, (body, fmt) => {
      paint();
      if (!body) return;
      addPlanNote(end === 'none' ? text : anchor, text, body, end, fmt);
      sayOnStrip('NOTE placed — tap for another, or press S for SELECT.');
      // Stored as typed: CAPS is the note's own switch (its `caps`), and the
      // painter letters it in capitals while that is on.
    }, { lines: true, caps: false });
  };
  const paintPlanNotePreview = () => {
    if (!planNoteInHand() || !cursorWorld) return;
    const R = window.DraftRender2D;
    if (!R) return;
    R.drawNoteScreen2D(ctx, toS(planPointerTip), toS(cursorWorld),
      { body: '…', end: noteEnd, ...(typeof noteStyleDefaults === 'function' ? noteStyleDefaults() : {}) },
      { preview: true, pxPerFt: view.scale }, { color: skin['draw-note'], fillColor: skin['surface-page'] });
  };
  toolListeners.push(() => { planNotePress = null; planPointerTip = null; });

  // ── TRIM AND EXTEND, THE AUTOCAD WAY ────────────────────────────────────
  //
  // Movie, 17 Oct, after the two-press TRIM would not take his exterior wall:
  // "id like to be able to select both items and them seltec the TRIM or
  // press the TRIM command and then select the part i want to cut (i'd select
  // the int wall on the side i want to cut off) or if i had selected 2 lines
  // it would use all suraces for cutting except the one i select the part i
  // select gets the cut ... is gone" -- "cuts on either side if there is
  // another selected line crossing over". And EXTEND, which had a key and no
  // gesture: "extend the end to another selected lin" -- "if the int wall is
  // 2 ft from the ext wall i select both that int wall an that ext wall and
  // then click the int wall at the end closest to the ext wall and it will
  // extend to attach to the wall".
  //
  // THE CUTTING EDGES ARE THE SELECTION, every wall and line in it but the
  // one pressed; with nothing selected, every wall and line on the level.
  // ONE PRESS: TRIM takes away the piece under it, between the nearest
  // crossing on each side (or to the segment's end); EXTEND runs the nearer
  // end on to the nearest edge ahead of it. SHIFT swaps the two for that
  // press -- "could trim and extend operate at the same time" -- because one
  // tool guessing which was meant would sometimes delete a wall the drafter
  // wanted. Both stay armed; each press is one UNDO; Escape puts them down.
  //
  // A CUT STOPS AT A WALL'S FACE, not its stored line (trim-extend.js says
  // why): an exterior wall's line is its outside face, and the old TRIM ran a
  // partition through the wall to it. Near the other wall's own end the two
  // still make a CORNER, both ends on one pooled point where their stored
  // lines meet, which mitres -- the old TRIM's rule, kept.
  //
  // A DOOR OR WINDOW ON A PIECE TAKEN AWAY slides on to what is left if it
  // fits, and is deleted if it does not (Movie: "move the doors and windows
  // in on the wall if they fit, if there comes too many doors and windows
  // widthwise, delete them"). The strip names what went.
  const TRIM_CORNER_FT = 1.5;
  // SHIFT, HELD, for the preview: the press reads its own event.
  let trimShift = false;
  window.addEventListener('keydown', e => {
    if (e.key === 'Shift' && !trimShift) { trimShift = true; if (activeTool === 'trim' || activeTool === 'extend') paint(); }
  });
  window.addEventListener('keyup', e => {
    if (e.key === 'Shift' && trimShift) { trimShift = false; if (activeTool === 'trim' || activeTool === 'extend') paint(); }
  });
  toolListeners.push(next => {
    if (next !== 'trim' && next !== 'extend') return;
    const edges = trimCuttersPicked().length;
    const from = edges ? `the ${edges} selected` : 'every wall and line';
    sayOnStrip(next === 'trim'
      ? `TRIM — press the piece to take away; it cuts at ${from}. Shift+press extends.`
      : `EXTEND — press near the end to run on; it runs to ${from}. Shift+press trims.`);
  });
  const trimLines = () => new Set(lines());
  // THE SELECTED WALLS AND LINES ON THIS LEVEL -- the cutting edges, when
  // there are any.
  // A HOLOGRAM'S WALLS CUT TOO (Movie, 25 Oct: "looks like the TRIM won't
  // work against a HOLOGRAM wall"): where they stand on this level, as edges
  // only. A hologram is locked, so nothing of it is ever trimmed or moved,
  // and a wall cut at one stops at its face rather than cornering with it.
  const trimHoloWalls = picked => (picked
    ? selection.filter(e => e.type === 'hologram').map(e => e.item)
    : holograms()).flatMap(hologramWallsHere);
  const trimCuttersPicked = () => {
    const here = new Set([...walls(), ...lines()]);
    return [...selection.filter(e => (e.type === 'wall' || e.type === 'line') && here.has(e.item)).map(e => e.item),
      ...trimHoloWalls(true)];
  };
  const trimThickness = () => {
    const isLine = trimLines();
    const wallFt = openingThicknessFt();
    return seg => (isLine.has(seg) ? 0 : wallFt(seg));
  };
  // THE SEGMENT UNDER THE PRESS, BY ITS BODY. wallAt measures to the stored
  // line, and an exterior wall's line is its outside face -- so a press in
  // the middle of a thick wall, zoomed in, missed it. A press anywhere on a
  // wall's body takes the wall; a line still takes the grab band either side.
  const trimSegAt = at => {
    const TE = window.DraftTrimExtend;
    const thick = trimThickness();
    const grab = SELECT_GRAB_PX / view.scale;
    let best = null;
    [...walls(), ...lines()].forEach(seg => {
      if (!seg.start || !seg.end) return;
      const dx = seg.end.x - seg.start.x, dz = seg.end.z - seg.start.z;
      const len = Math.hypot(dx, dz);
      if (len < 1e-6) return;
      const t = ((at.x - seg.start.x) * dx + (at.z - seg.start.z) * dz) / (len * len);
      if (t * len < -grab || (t - 1) * len > grab) return;
      const across = ((at.x - seg.start.x) * -dz + (at.z - seg.start.z) * dx) / len;
      const [lo, hi] = TE.faceOffsets(seg, thick(seg));
      const off = across < lo ? lo - across : across > hi ? across - hi : 0;
      if (off > grab || (best && off >= best.off)) return;
      best = { seg, off, t: Math.max(0, Math.min(1, t)) };
    });
    return best;
  };
  const trimPointAt = (seg, t) => ({
    x: seg.start.x + (seg.end.x - seg.start.x) * t,
    z: seg.start.z + (seg.end.z - seg.start.z) * t,
  });
  // WHAT A PRESS HERE WOULD DO, asked by the press and by the preview alike so
  // the two cannot disagree. null, or { seg, mode, ... } with a `why` when
  // there is nothing to do.
  const trimPlan = (at, mode) => {
    const TE = window.DraftTrimExtend;
    const hit = trimSegAt(at);
    if (!hit) return null;
    const seg = hit.seg;
    const thick = trimThickness();
    const picked = trimCuttersPicked().filter(c => c !== seg);
    const cutters = picked.length ? picked : [...walls(), ...lines(), ...trimHoloWalls(false)].filter(c => c !== seg);
    // EXTEND REACHES A LITTLE FURTHER: to an edge whose own end stops short
    // of the line by up to TRIM_CORNER_FT, the two meeting in a corner there
    // -- the L that does not quite close, which is what extending is for.
    const reachFt = mode === 'extend' ? TRIM_CORNER_FT : thick(seg) / 2 + 1e-3;
    const spans = TE.spans(seg, cutters, { thicknessFt: thick, reachFt });
    if (mode === 'trim') {
      const piece = TE.trimPiece(spans, hit.t);
      return piece ? { seg, mode, ...piece } : { seg, mode, why: 'nothing crosses it there' };
    }
    const end = hit.t < 0.5 ? 'start' : 'end';
    const to = TE.extendTo(spans, end);
    return to ? { seg, mode, end, t: to.t, cutter: to.cutter } : { seg, mode, end, why: 'nothing ahead of that end' };
  };
  // A CORNER, NOT A TEE, where the meeting point is within TRIM_CORNER_FT of
  // the other segment's own end (or past it): both ends go to where the two
  // stored lines meet, one pooled point, and the join mitres. Same kind only
  // -- a wall does not corner with a line.
  const trimCornerWith = (seg, cutter) => {
    if (!cutter || trimLines().has(seg) !== trimLines().has(cutter)) return null;
    // NEVER A HOLOGRAM'S WALL: it is not this drawing's to move.
    if (!walls().includes(cutter) && !lines().includes(cutter)) return null;
    const r = { x: seg.end.x - seg.start.x, z: seg.end.z - seg.start.z };
    const q = { x: cutter.end.x - cutter.start.x, z: cutter.end.z - cutter.start.z };
    const den = r.x * q.z - r.z * q.x;
    if (Math.abs(den) < 1e-9) return null;
    const w = { x: cutter.start.x - seg.start.x, z: cutter.start.z - seg.start.z };
    const u = (w.x * r.z - w.z * r.x) / den;
    const lenQ = Math.hypot(q.x, q.z);
    const toEnd = Math.min(Math.abs(u), Math.abs(1 - u)) * lenQ;
    if (!(u <= 0 || u >= 1 || toEnd <= TRIM_CORNER_FT)) return null;
    const t = (w.x * q.z - w.z * q.x) / den;
    return { at: trimPointAt(seg, t), cutterEnd: u < 0.5 ? 'start' : 'end' };
  };
  // One end of a wall or line on to a point: a corner of its own from the
  // pool (the old one may be shared), and the openings measured from a start
  // that moved take the move with them.
  const trimMoveEnd = (seg, end, to, changes) => {
    const G = window.DraftGeometry2D;
    const was = seg[end];
    if (Math.abs(was.x - to.x) < 1e-9 && Math.abs(was.z - to.z) < 1e-9) return;
    const v = G.mergeVertex(vertexPool, { x: to.x, y: was.y, z: to.z },
      was._draftLevelId, was._draftViewId, was._draftBody || 'house');
    const shifts = [];
    let restore = null;
    if (end === 'start') {
      const dirx = seg.end.x - was.x, dirz = seg.end.z - was.z;
      const dl = Math.hypot(dirx, dirz) || 1;
      const moved = ((v.x - was.x) * dirx + (v.z - was.z) * dirz) / dl;
      (drawing.fenestrations || []).forEach(o => {
        if (!o || o.wallId !== seg.id) return;
        shifts.push({ opening: o, was: o.offset });
        o.offset = (Number(o.offset) || 0) - moved;
      });
      // AND THE FIXTURES, DEVICES AND SPECIAL SHAPES (jb, 28 Nov 2026):
      // measured from the same start, so they take the same move and stay
      // where they stood (shiftWallHosted, model/10).
      restore = shiftWallHosted(seg, moved, { skipOpenings: true });
    }
    seg[end] = v;
    changes.push({ wall: seg, end, was, shifts, ...(restore ? { restore } : {}) });
  };
  // THE OPENINGS ON A WALL THAT CHANGED LENGTH, put back where they fit. The
  // ones that sat clear of the cut go first and keep their places; the ones
  // the cut took the wall from under follow, nearest the kept wall first, each
  // brought in by the bearing rule (clampOpeningToWall) and kept only if it
  // then overlaps nothing already placed.
  const trimRefitOpenings = (wall, movedIds, edits, removed) => {
    const G = window.DraftGeometry2D;
    const on = (drawing.fenestrations || []).filter(o => o && o.wallId === wall.id);
    const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
    const mid = len / 2;
    on.sort((a, b) => (movedIds.has(a) - movedIds.has(b))
      || (movedIds.has(a) ? Math.abs(a.offset - mid) - Math.abs(b.offset - mid) : 0));
    const placed = [];
    const gone = [];
    on.forEach(o => {
      const w = Number(o.width) || 0;
      const fit = G.clampOpeningToWall(wall, Number(o.offset) || 0, w,
        { walls: walls(), thicknessFt: openingThicknessFt() });
      const lo = fit && fit.offset - w / 2, hi = fit && fit.offset + w / 2;
      if (!fit || placed.some(p => lo < p.hi - 1e-6 && p.lo < hi - 1e-6)) {
        gone.push(o);
        return;
      }
      placed.push({ lo, hi });
      if (Math.abs(fit.offset - o.offset) > 1e-9) {
        if (!edits.has(o)) edits.set(o, { opening: o, offset: o.offset, wallId: o.wallId });
        o.offset = fit.offset;
      }
    });
    gone.forEach(o => {
      const at = drawing.fenestrations.indexOf(o);
      if (at >= 0) drawing.fenestrations.splice(at, 1);
      removed.push({ list: drawing.fenestrations, item: o });
    });
    return gone;
  };
  // ── EXTEND A ROOF EDGE (Movie, 28 Oct) ──────────────────────────────────
  //
  // "could i make the EXTEND command work (i also tried to select the top of
  // wall outline but i can't select it" -- "extend the roof to the edge of
  // the wall" -- "the edge of the roof that i select" -- "than i could line up
  // the rest of the roof off of that". EXTEND pressed on a roof's edge slides
  // that whole edge straight out, square to itself, to the nearest edge ahead
  // that runs the same way across it: a wall's face (the wall tops the ROOF
  // plan draws, a hologram's walls), a line, or another roof's edge -- the
  // selected walls and lines only, when there are any. It is MOVE's edge
  // slide (slideEdge), so the overhang goes with it. One UNDO.
  const ROOF_EXTEND_PARALLEL = 0.02;
  const roofExtendTargets = roof => {
    const G = window.DraftGeometry2D;
    const thick = openingThicknessFt();
    const picked = selection.filter(e => e.type === 'wall' || e.type === 'line').map(e => e.item);
    const seg = s => ({ a: { x: s.start.x, z: s.start.z }, b: { x: s.end.x, z: s.end.z } });
    if (picked.length) {
      const pickedWalls = picked.filter(w => walls().includes(w));
      return [...G.wallFaceLines(pickedWalls, thick), ...picked.filter(l => !pickedWalls.includes(l)).map(seg)];
    }
    let standing = walls();
    if (!standing.length && activeLevelId() === ROOF_LEVEL_ID && G.roofPlanWalls && drawing) {
      standing = G.roofPlanWalls({ walls: drawing.walls || [], outlines: drawing.outlines || [],
        floors: drawing.floors || [], levels: drawing.levels || [] });
    }
    const holo = holograms().flatMap(hologramWallsHere);
    const others = roofs().filter(r => r !== roof).flatMap(r => r.points.map((p, i) =>
      ({ a: p, b: r.points[(i + 1) % r.points.length] })));
    return [...G.wallFaceLines([...standing, ...holo], thick), ...lines().map(seg), ...others];
  };
  // How far edge i of the roof slides along slideEdge's normal to land on the
  // nearest target ahead, or null.
  const roofExtendDist = (roof, i) => {
    const pts = roof.points, n = pts.length, a = pts[i], b = pts[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-6) return null;
    const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len }, nn = { x: -u.z, z: u.x };
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const out = pointInRing(pts, { x: mid.x + nn.x * 0.01, z: mid.z + nn.z * 0.01 }) ? -1 : 1;
    let best = null;
    roofExtendTargets(roof).forEach(t => {
      const tx = t.b.x - t.a.x, tz = t.b.z - t.a.z, tl = Math.hypot(tx, tz);
      if (tl < 1e-6 || Math.abs(u.x * tz - u.z * tx) / tl > ROOF_EXTEND_PARALLEL) return;
      const d = (t.a.x - a.x) * nn.x + (t.a.z - a.z) * nn.z;
      if (d * out <= 1e-4) return;
      const s0 = (t.a.x - a.x) * u.x + (t.a.z - a.z) * u.z, s1 = (t.b.x - a.x) * u.x + (t.b.z - a.z) * u.z;
      if (Math.min(len, Math.max(s0, s1)) - Math.max(0, Math.min(s0, s1)) <= 1e-4) return;
      if (best == null || Math.abs(d) < Math.abs(best)) best = d;
    });
    return best;
  };
  const roofExtendAt = at => {
    if (!filterAllows('roof')) return null;
    for (const roof of roofs()) {
      const i = roofEdgeNear(roof, at);
      if (i != null) return { roof, i };
    }
    return null;
  };
  const roofExtendPress = hit => {
    const { roof, i } = hit;
    const dist = roofExtendDist(roof, i);
    if (dist == null) {
      sayOnStrip('EXTEND — nothing runs across ahead of that roof edge. Select the wall it should reach, then press the edge.');
      return;
    }
    const before = roofBefore(roof);
    normaliseForMove(roof);
    roof.points = slideEdge(roof.points, i, dist);
    if (roof.footprint) roof.footprint = slideEdge(roof.footprint, i, dist);
    tidyRoof(roof, [i, (i + 1) % roof.points.length]);
    undoStack.push({ kind: 'props', edits: [{ item: roof, before }] });
    markDirty();
    sayOnStrip(`ROOF EDGE EXTENDED ${window.DraftFormatters.formatArchitecturalInches(Math.abs(dist) * 12)} to the edge ahead. Press another edge, or UNDO puts it back.`);
    paint();
  };
  const trimPress = (at, e, tool) => {
    const mode = (tool === 'extend') !== !!(e && e.shiftKey) ? 'extend' : 'trim';
    // A ROOF EDGE UNDER THE PRESS, EXTENDING: the roof's own slide.
    const roofHit = mode === 'extend' && !trimSegAt(at) ? roofExtendAt(at) : null;
    if (roofHit) { roofExtendPress(roofHit); return; }
    const plan = trimPlan(at, mode);
    if (!plan) {
      sayOnStrip(mode === 'trim' ? 'TRIM — press on the piece of a wall or line to take away.'
        : 'EXTEND — press near the end of a wall or line, or on a roof edge.');
      return;
    }
    if (plan.why) {
      sayOnStrip(mode === 'trim'
        ? 'Nothing crosses it there — press a piece between two edges, or select the edges to cut at.'
        : 'Nothing ahead of that end to run on to — select the wall it should reach.');
      return;
    }
    const seg = plan.seg;
    const isLine = trimLines().has(seg);
    const changes = [], added = [], removed = [];
    const edits = new Map();
    const handOvers = [];
    // Snapshot every opening on the wall before anything moves, so UNDO puts
    // each back on the wall and at the offset it had.
    (drawing.fenestrations || []).forEach(o => {
      if (o && o.wallId === seg.id) edits.set(o, { opening: o, offset: o.offset, wallId: o.wallId });
    });
    const len = Math.hypot(seg.end.x - seg.start.x, seg.end.z - seg.start.z);
    const moved = new Set();
    let said;
    if (mode === 'extend') {
      const corner = trimCornerWith(seg, plan.cutter);
      if (corner) {
        trimMoveEnd(seg, plan.end, corner.at, changes);
        trimMoveEnd(plan.cutter, corner.cutterEnd, seg[plan.end], changes);
      } else {
        trimMoveEnd(seg, plan.end, trimPointAt(seg, plan.t), changes);
      }
      said = corner ? 'Extended to a corner.' : 'Extended.';
    } else if (plan.kind === 'middle') {
      // THE MIDDLE GOES, AND THE WALL IS TWO. The far piece is a new record,
      // the same wall in every property, holding the old end's corner; the
      // near piece keeps the record and its id.
      const G = window.DraftGeometry2D;
      const cut2 = trimPointAt(seg, plan.to);
      const list = isLine ? drawing.lines : drawing.walls;
      const ref = seg.end;
      const tail = { ...seg, id: newDrawingItemId(isLine ? 'line' : 'wall'),
        start: G.mergeVertex(vertexPool, { x: cut2.x, y: ref.y, z: cut2.z },
          ref._draftLevelId, ref._draftViewId, ref._draftBody || 'house'),
        end: seg.end };
      list.push(tail);
      added.push({ list, item: tail });
      const fromFt = plan.from * len, toFt = plan.to * len;
      (drawing.fenestrations || []).forEach(o => {
        if (!o || o.wallId !== seg.id) return;
        const c = Number(o.offset) || 0;
        const toTail = c >= toFt || (c > fromFt && c - fromFt >= toFt - c);
        if (c > fromFt && c < toFt) moved.add(o);
        if (toTail) { o.wallId = tail.id; o.offset = c - toFt; }
      });
      // The fixtures, devices and SPECIAL shapes by the same rule (jb, 28
      // Nov 2026): a SPECIAL is cut at both edges of the gap.
      if (!isLine) handOvers.push(handWallOver(seg, tail, fromFt, toFt, { skipOpenings: true }));
      trimMoveEnd(seg, 'end', trimPointAt(seg, plan.from), changes);
      said = 'Trimmed out — two pieces left.';
    } else {
      const end = plan.kind === 'start' ? 'start' : 'end';
      const tKeep = plan.kind === 'start' ? plan.to : plan.from;
      const cutter = plan.kind === 'start' ? plan.ahead : plan.behind;
      const fromFt = plan.from * len, toFt = plan.to * len;
      (drawing.fenestrations || []).forEach(o => {
        const c = o && o.wallId === seg.id ? Number(o.offset) || 0 : NaN;
        if (c > fromFt - 1e-9 && c < toFt + 1e-9) moved.add(o);
      });
      // A CORNER ONLY WHEN BOTH ARE ASKED FOR (Movie, 18 Oct: "when i trim i
      // don't want to trim both ends only the one i touch (pink one)" -- "to
      // trim a corner i'd like the user to need to select both ends to trim,
      // if they only select one only trim the one they touch at the location
      // the other line crosses"). The edge it is cut at has to be SELECTED
      // for the two to meet in a corner; otherwise only the pink piece goes
      // and the other runs on through.
      const corner = trimCuttersPicked().includes(cutter) ? trimCornerWith(seg, cutter) : null;
      if (corner) {
        trimMoveEnd(seg, end, corner.at, changes);
        trimMoveEnd(cutter, corner.cutterEnd, seg[end], changes);
      } else {
        trimMoveEnd(seg, end, trimPointAt(seg, tKeep), changes);
      }
      said = corner ? 'Trimmed to a corner.' : 'Trimmed.';
    }
    const gone = isLine ? [] : [
      ...trimRefitOpenings(seg, moved, edits, removed),
      ...added.filter(a => a.list === drawing.walls).flatMap(a => trimRefitOpenings(a.item, moved, edits, removed)),
    ];
    const retired = retirePoolCorners(changes.map(c => c.was));
    if (!changes.length && !added.length) { sayOnStrip('Already there — nothing to change.'); paint(); return; }
    undoStack.push({ kind: 'trim', changes, retired, added, removed,
      openings: [...edits.values()], ...(handOvers.length ? { handOvers } : {}) });
    markDirty();
    const names = gone.map(o => `the ${window.DraftFormatters.formatArchitecturalInches((Number(o.width) || 0) * 12)} `
      + (o.type === 'door' ? 'door' : 'window'));
    sayOnStrip(gone.length
      ? `${said} ${names.join(' and ')} did not fit and ${gone.length > 1 ? 'were' : 'was'} removed.`
      : `${said} Press the next one.`);
    paint();
  };

  const cutPress = at => {
    const here = { x: at.x, z: at.z };
    if (!cutStart) {
      cutStart = here;
      sayOnStrip('Now press the other end of the section line.');
      paint();
      return;
    }
    if (!cutEnd) {
      // THE T-SQUARE HOLDS THE CUT TOO (Movie, 6 Oct: "the T - doesn't work on
      // the CUT line (but i'd like it too) - T-SQUARE 90 degrees"): level or
      // plumb from its first press, the way a wall run is.
      Object.assign(here, squareTo(cutStart, here));
      // THE OLD PAGE'S OWN GUARD, and it is not a nicety: a cut with no length
      // has no perpendicular, so it has no direction to store. Refusing the
      // second press leaves the drafter placing it again rather than making a
      // record that can never say which way it looks.
      if (Math.hypot(here.x - cutStart.x, here.z - cutStart.z) < 0.001) return;
      cutEnd = here;
      sayOnStrip('Now press the side you want the section to look FROM.');
      paint();
      return;
    }
    commitCut(here);
  };

  const commitCut = at => {
    const G = window.DraftGeometry2D;
    const dirVec = G.cutDirVec(cutStart, cutEnd, at);
    if (!dirVec) return;
    if (!Array.isArray(drawing.cuts)) drawing.cuts = [];
    const stored = drawing.cuts;
    // THE ID IS DERIVED FROM THE CUTS THEMSELVES rather than kept in a
    // counter. The old page stores `nextCutId` in the file and then, on load,
    // ignores it in favour of max(1, ...cuts.map(id + 1)) anyway
    // (MODEL.dc.html:5623) -- so the counter is a value the loader already
    // refuses to trust. Deriving it here means the two pages cannot disagree
    // about the next number, and there is no key to leave stale.
    //
    // drawing-format.js reads a cut id with Number.isInteger (:79), so this is
    // the one id on this page that is a NUMBER: newDrawingItemId mints
    // strings, and a string here would be dropped on load without a word.
    const id = Math.max(1, ...stored.map(cut => Number(cut.id) + 1));
    // S1, S2 ... after the standard E1-E4 elevations, taking the first free
    // number rather than the count: deleting S2 of three should let the next
    // cut be S2 again rather than mint an S4 beside an existing one.
    // freeSectionNames (model/05) is the same rule the rail's empty seats
    // are labelled by, so the seat pressed and the cut made agree.
    const [freeName] = freeSectionNames(1);
    const levelId = activeLevelId();
    const level = (drawing.levels || []).find(lvl => Number(lvl.id) === Number(levelId));
    const cut = {
      id,
      name: freeName,
      startPt: { x: cutStart.x, z: cutStart.z },
      endPt: { x: cutEnd.x, z: cutEnd.z },
      dirVec: { x: dirVec.x, z: dirVec.z },
      // The old page stores `this._drawElev`, which _applyLevelElevation sets
      // to the active level's own elev (:9860). Same number, read from the
      // level rather than from a field that shadows it.
      elev: Number(level?.elev) || 0,
      levelId,
    };
    stored.push(cut);
    // THE EXISTING GENERIC UNDO ENTRY, which captures the LIST as well as the
    // item -- so this needed no new branch. It is also why the push above is
    // in place rather than `drawing.cuts = [...stored, cut]`: a new array
    // would leave undo holding the old one and taking the cut out of a list
    // nothing reads.
    undoStack.push({ kind: 'add-item', list: stored, item: cut });
    cutStart = null;
    cutEnd = null;
    activeTool = RESTING_TOOL;
    sayOnStrip(`${cut.name} cut.`);
    markDirty();
    buildChrome();
    paint();
    return cut;
  };

  // ── the instrument strip ──────────────────────────────────────────────────
  // MODEL.dc.html:1963's bottom panel, rebuilt on this page's terms. Movie,
  // 13 Sep: "we also still need the bottom bar which should look like lights
  // for [an] instrument panel like on the Model.dc.html version. the length
  // T-square, ruler and other stuff are down there we need. and the skin
  // switcher can be there too."
  //
  // FOUR INSTRUMENTS ARE REAL AND SIX ARE DORMANT, and the strip says which
  // is which rather than offering ten buttons where four work. The dormant
  // six hold their seats (see the stylesheet's note on spacing) with a title
  // that names them as unbuilt -- the same refusal as the panel's disabled 3D
  // chair, which is the house rule: a control that lies about what the page
  // can do is worse than a gap.
  const strip = document.getElementById('strip');
  const stripMessage = document.getElementById('strip-message');
  // What the page is SAYING, as against what it is reporting. Cleared by the
  // next press that does something, so a refusal never sits over a gesture
  // that has since succeeded.
  let stripNotice = '';
  // BOTH HALVES GO THROUGH A FUNCTION THAT REPAINTS. Saying it and clearing it
  // are the same operation with different text, and the bug both times was the
  // repaint: first stripRefresh overwrote a notice that had been set, then a
  // notice was cleared and the strip kept showing it because nothing repainted
  // until an unrelated pointermove happened along. A message has two halves --
  // it must appear and it must STOP -- and a bare assignment does neither on
  // its own.
  const sayOnStrip = text => { stripNotice = text; stripRefresh(); };
  const clearNotice = () => { if (stripNotice) sayOnStrip(''); };
  const lenOut = document.getElementById('strip-len');
  const angOut = document.getElementById('strip-ang');
  const protractorOut = document.getElementById('strip-protractor-angle');
  const rulerChip = strip.querySelector('[data-mode-ruler]');
  const tsquareChip = strip.querySelector('[data-mode-tsquare]');
  const protractorChip = strip.querySelector('[data-mode-protractor]');
  const protractorStepChip = strip.querySelector('[data-protractor-step]');
  const angleWord = strip.querySelector('[data-angle-word]');
  const scaleChip = strip.querySelector('[data-mode-scale]');
  const snapChip = strip.querySelector('[data-mode-snap]');
  const trackChip = strip.querySelector('[data-mode-track]');
  // IN THE BOTTOM BAR since 1 Oct, not the top strip -- so asked of the
  // document rather than of the strip.
  const rotateChip = document.querySelector('[data-mode-rotate]');
  const brushChip = strip.querySelector('[data-mode-brush]');
  const brushLoadOut = strip.querySelector('[data-brush-load]');
  const lengthBox = document.getElementById('frozen-length');
  const angleBox = document.getElementById('frozen-angle');

  const F = window.DraftFormatters;
  // IN THE DRAWING'S UNIT (Movie, 6 Nov: "i switched to METRIC but the length
  // box is still IMPERIAL"): every reading the box, the strip and the cursor
  // tag print, and every length typed into the box, goes through this pair,
  // so METRIC turns all of them at once. formatters.js says what a bare
  // number means on each side of the switch.
  const feetLabel = ft => F.formatLength(ft, drawing?.units);
  const readLength = value => F.parseLength(value, drawing?.units);
  // Compass bearing off the +X axis, the reading a protractor gives: 0-180
  // either way rather than 0-360, because a wall drawn left has the same
  // angle as the same wall drawn right and a drafter reading 183° would
  // reasonably think it was out of square.
  const angleLabel = (from, to) => {
    const deg = Math.atan2(-(to.z - from.z), to.x - from.x) * 180 / Math.PI;
    const folded = deg <= -90 ? deg + 180 : (deg > 90 ? deg - 180 : deg);
    return `${folded.toFixed(1)}°`;
  };

  // WHAT THE T-SQUARE ACTUALLY DOES. The longer leg wins, so the run follows
  // the direction the hand is already going rather than jumping axes under
  // the cursor.
  // TOY SQUARES BECAUSE THE BOARD SAYS SO, not because an instrument is up.
  // §1: "Four directions only, +X/-X/+Z/-Z from the start point", and TOY has
  // no instruments for a drafter to switch on -- §6 takes the tools away. So
  // the T-square is one reason to square and the board is another, and a run
  // is held square if EITHER holds.
  //
  // Acceptance #4 is what keeps this honest in the other direction: in
  // DRAFTING with the T-square down, nothing squares and the same gesture
  // commits the same off-axis wall it commits today. TOY must not leak.
  const squaring = () => tsquareLive();

  const squareTo = (from, at) => {
    if (!squaring() || !from) return at;
    return Math.abs(at.x - from.x) >= Math.abs(at.z - from.z)
      ? { x: at.x, z: from.z } : { x: from.x, z: at.z };
  };

  // WHICH COORDINATE THE SQUARE FIXED, or null when nothing is squaring. The
  // caller needs this and cannot get it by comparing points: a run that is
  // already axis-aligned comes back from squareTo unchanged, and "unchanged"
  // then means both "not squaring" and "squaring, already square".
  const squaredAxis = (from, at) => {
    if (!squaring() || !from) return null;
    return Math.abs(at.x - from.x) >= Math.abs(at.z - from.z) ? 'z' : 'x';
  };

  // The run the instruments are reading: the wall being drawn if there is
  // one, otherwise the ruler's measure. Null when the drafter is doing
  // neither, and the readouts go blank rather than holding a stale number --
  // a length that stays on screen after the gesture ends is the one thing a
  // drafter should never be able to misread.
  const runInHand = () => {
    // On a view, up is up: `e` runs the other way from the plan's z.
    const onView = elevRun();
    if (onView) return { from: { x: onView.from.u, z: -onView.from.e }, to: { x: onView.to.u, z: -onView.to.e } };
    if (!cursorWorld) return null;
    // drawPoint, NOT squareTo, AND THAT IS A BUG FIX RATHER THAN A TIDY-UP.
    // squareTo only squares; drawPoint is what the commit calls, and in TOY it
    // also lands the run on the whole foot. Reading the cursor through the
    // weaker of the two made the strip say 5.4 ft over a wall that committed
    // at 5. §1: the readout must be "the same number commitWall will receive,
    // not the cursor measured separately -- two readings of one distance
    // drift, and the drafter believes the one he can see." This has been
    // wrong on the TOY board since §1 landed.
    if (drawStart && drawsRun()) return { from: drawStart, to: drawPoint(cursorWorld) };
    // THE OUTLINE READS THE SAME WAY: the edge the next press will put down.
    if (activeTool === 'outline' && outlineCorners.length) {
      return { from: outlineTail(), to: outlinePoint(cursorWorld) };
    }
    // FLOOR AND SHAPE TOO, for the strip's readout only (Movie, 12 Oct: "area
    // and shapes like roof and floor too"): the edge from the last corner to
    // the cursor. Their LENGTH box takes typing since 25 Oct (typedLoopCorner).
    // AND THE SINGLE SLOPE ROOF'S EDGE IN HAND, which the box can type.
    if (shedRun()) return shedRun();
    const corners = activeTool === 'floor' ? floorCorners : activeTool === 'shape' ? shapeCorners : null;
    if (corners && corners.length) return { from: corners[corners.length - 1], to: loopPoint(cursorWorld) };
    if (rulerFrom) return { from: rulerFrom, to: cursorWorld };
    return null;
  };

  // ── WHEN THE SHEET HAS TO FOLLOW THE CURSOR ──────────────────────────────
  //
  // A HALF-FINISHED GESTURE, ANY OF THEM. Five tools draw a mark that reads
  // the cursor -- the wall's band, the cut's line and arrow, the floor's and
  // the outline's trace, the ruler's measure -- and until now NONE of them
  // tracked it. They were painted, correctly, inside paint(), and paint() is
  // not what runs on a pointermove: the hover branch repaints only when the
  // hovered CORNER changes, which is a deliberate rule with its own note and a
  // real reason -- *"a pointermove fires on every pixel and this branch is the
  // page's hot path"*. So all five previews were frozen at whatever the last
  // unrelated repaint had left, and Movie found the one where that shows
  // worst: a live length beside the cursor with no line under it, because the
  // label is DOM and syncDrawLength DOES run on every move.
  //
  // SO THE HOT-PATH RULE STANDS AND GAINS AN EXCEPTION, rather than being
  // dropped. A repaint per move while a gesture is in hand is what a drag
  // already costs here -- the pan does it, the corner drag does it, the
  // opening slide does it -- and a wall in hand is the same kind of moment.
  // What the rule protects is the OTHER case, a drafter sweeping the sheet
  // hunting for a handle, and that is untouched: no gesture in hand, no
  // repaint.
  //
  // NAMED ONCE, FOR ALL FIVE, because it is the same gate. `drawStart &&
  // activeTool === 'wall'` would be the same amount of code and would leave
  // the other four frozen -- which is how this survived four tools that had a
  // band before the wall did.
  const previewTracksCursor = () => (drawsRun() && !!drawStart)
    || (activeTool === 'cut' && !!cutStart)
    || (activeTool === 'floor' && floorCorners.length > 0)
    || (activeTool === 'shape' && shapeCorners.length > 0)
    || (typeof loopArcTypable === 'function' && loopArcTypable())
    || (activeTool === 'roof' && !!shedRoof)
    || (activeTool === 'outline' && outlineCorners.length > 0)
    // The house's rays light under the cursor before the garage's first corner.
    || (activeTool === 'outline' && outlineGarage && !!tracedOrder && traceStillThere(tracedHouse))
    || (rulerOn && !!rulerFrom)
    || (activeTool === 'fixture' && (!!washroomPreset || !!kitchenPreset))
    // DIMENSION from its first point too: the node it will lock to lights up.
    || activeTool === 'dimension'
    // STRETCH's box follows the cursor from its first corner, and the ghost
    // from the base point.
    || (activeTool === 'stretch' && !!stretchState.a)
    // A STAIR FROM ITS FIRST STEP, at its real length.
    || (activeTool === 'stair' && !!stairHand.at)
    // A DECK STAIR's ghost on the deck edge under the hand (model/26).
    || activeTool === 'deckstair'
    // A WINDOW WELL's ghost by the wall under the hand (model/28).
    || activeTool === 'windowwell'
    // A ROOF VENT lights the ridge under the hand (model/34).
    || activeTool === 'roofvent'
    // A ROOF DRAIN or SCUPPER under the hand, before it goes down (model/34).
    || activeTool === 'roofdrain' || activeTool === 'roofscupper'
    // A SIGN's footprint on the wall face under the hand (model/36).
    || activeTool === 'sign'
    // An ELEVATOR's outside under the hand (model/37).
    || activeTool === 'elevator'
    // A POINTER's leader, from the thing tapped to wherever the text will go.
    || planNoteInHand()
    // OFFSET, MIRROR, ROTATE, FILLET from their first press (model/18): the
    // ghost and the guide follow the hand.
    || (typeof draftCommandsBusy === 'function' && draftCommandsBusy());

  // THE LENGTH ON THE DRAWING, beside the one on the strip. Both read
  // runInHand, so both read what commitWall will receive -- §1 asks for the
  // on-screen number and the committed number to be ASSERTED EQUAL, and the
  // only way to keep that true is for there to be one number.
  //
  // PLACEMENT IS THE WHOLE DIFFERENCE BETWEEN THE TWO POINTERS. §1: "by the
  // cursor on PC, clear of the finger on touch". On a touch screen the thing
  // being read is exactly the thing the hand is covering, so it goes well
  // above the contact point and centred on it; a mouse has nothing to hide
  // behind it, so it sits low and to the right where a cursor label belongs.
  const drawLenEl = document.getElementById('draw-len');
  let pointerScreen = null;
  const syncDrawLength = () => {
    if (!drawLenEl) return;
    const run = drawsRun() && drawStart ? runInHand() : null;
    if (!run || !pointerScreen) { drawLenEl.hidden = true; return; }
    drawLenEl.hidden = false;
    drawLenEl.textContent =
      feetLabel(Math.hypot(run.to.x - run.from.x, run.to.z - run.from.z));
    const touch = pointerScreen.type === 'touch';
    drawLenEl.style.left = `${pointerScreen.x + (touch ? 0 : 14)}px`;
    drawLenEl.style.top = `${pointerScreen.y + (touch ? -54 : 16)}px`;
    drawLenEl.style.transform = touch ? 'translateX(-50%)' : 'none';
  };

  // FOUR READS OF `drawArmed` BECAME READS OF THE REGISTER. #398 wrote this
  // strip against the armed boolean; the tool register replaced that boolean
  // with a tool id, and the merge that brought the two together was clean --
  // the strip and the column live in different parts of the file. The same
  // shape as deleteLevel's `setArmed(false)` earlier today, from the other
  // side: git has nothing to say when one branch deletes a name another branch
  // starts using.
  // THE LENGTH HINT COMES UP WITH THE FIRST POINT AND GOES WITH THE NEXT.
  // Up on the refresh that first finds a line in hand; down on the next press
  // on the sheet (that press is the second point), on the first key typed into
  // the box, or when the line is put down. A chain of walls shows it once.
  const lengthHint = document.getElementById('length-hint');
  // TURNED OFF FOR GOOD from its own checkbox, kept in this browser like the
  // TRACE switch: a reading habit of the drafter's, not a fact of the drawing.
  const LENGTH_HINT_OFF_KEY = 'draft.lengthHint.off';
  const lengthHintOff = () => {
    try { return localStorage.getItem(LENGTH_HINT_OFF_KEY) === '1'; } catch { return false; }
  };
  lengthHint?.querySelector('[data-length-hint-off]')?.addEventListener('change', e => {
    try { localStorage.setItem(LENGTH_HINT_OFF_KEY, e.target.checked ? '1' : '0'); } catch { /* private mode */ }
    if (e.target.checked) lengthHint.hidden = true;
  });
  let hintWasLive = false;
  const placeLengthHint = () => {
    const box = lengthBox.getBoundingClientRect();
    lengthHint.style.left = `${box.left + box.width / 2}px`;
    lengthHint.style.top = `${box.bottom + 12}px`;
  };
  const syncLengthHint = live => {
    if (!lengthHint) return;
    if (live && !hintWasLive && !lengthHintOff()) { lengthHint.hidden = false; placeLengthHint(); }
    if (!live) lengthHint.hidden = true;
    hintWasLive = live;
  };
  const dropLengthHint = () => { if (lengthHint) lengthHint.hidden = true; };
  canvas.addEventListener('pointerdown', dropLengthHint, true);
  lengthBox.addEventListener('keydown', dropLengthHint);
  window.addEventListener('resize', () => { if (lengthHint && !lengthHint.hidden) placeLengthHint(); });

  function stripRefresh() {
    syncNorthHands();
    const run = runInHand();
    const dist = run ? Math.hypot(run.to.x - run.from.x, run.to.z - run.from.z) : null;
    lenOut.textContent = dist === null ? '' : feetLabel(dist);
    angOut.textContent = run ? angleLabel(run.from, run.to) : '';
    protractorOut.textContent = run ? angleLabel(run.from, run.to) : '—';
    rulerChip.classList.toggle('lit', rulerOn);
    tsquareChip.classList.toggle('lit', tsquareLive());
    // THE BOARD IS NOT ASKED (Movie, 15 Oct). The chip was dark on TOY because
    // the instrument was refused there; it is offered now, and a chip that
    // took the press and stayed dark would be the worst of both.
    protractorChip.classList.toggle('lit', protractorOn);
    if (protractorStepChip) {
      protractorStepChip.textContent = `${protractorStep}°`;
      protractorStepChip.classList.toggle('lit', protractorOn);
    }
    angleWord?.classList.toggle('lit', angleOn);
    angleWord?.setAttribute('aria-pressed', String(angleOn));
    angleBox.classList.toggle('locked', angleLockDeg() != null);
    scaleChip.classList.toggle('lit', footOn);
    scaleChip.querySelectorAll('[data-foot-glyph]').forEach(g => {
      g.style.display = Number(g.getAttribute('data-foot-glyph')) === footStepIn ? '' : 'none';
    });
    scaleChip.title = `ROUND TO ${FOOT_STEP_SAYS[footStepIn]} — every point and every drag lands on the nearest ${
      FOOT_STEP_WORDS[footStepIn]}. Press for on / off; hover for 1", 6" or 1'-0"`;
    snapChip?.classList.toggle('lit', snapOn);
    snapChip?.classList.toggle('held-off', snapHeldOff);
    trackChip?.classList.toggle('lit', trackOn);
    snapChip?.setAttribute('aria-pressed', String(snapOn));
    trackChip?.setAttribute('aria-pressed', String(trackOn));
    // LIT MEANS LOADED, not merely armed, and that is the whole reason this
    // tool needs no mode indicator anywhere else: an armed-but-empty brush
    // does nothing to the drawing, and a loaded one says what it will do.
    brushChip.classList.toggle('lit', !!brushLoad);
    brushChip.classList.toggle('armed', brushOn);
    applyBrushCursor();
    const said = brushSays();
    brushLoadOut.textContent = said.short;
    brushChip.title = brushLoad
      ? `DRAFTING BRUSH — holding ${said.long}. Press another of the same kind `
        + 'to give them to it. Escape puts it down.'
      : 'DRAFTING BRUSH — press a thing to pick its properties up, then press '
        + 'another of the same kind to give them to it';
    // THE LENGTH BOX IS LIVE ONLY WHILE A WALL IS IN HAND, because that is
    // the only moment a typed length has an anchor and a direction to be
    // measured along. Enabled at any other time it would take a number and
    // have nowhere to put it.
    // AND AFTER A MOVE, for the distance it went (moveTyped); and with one
    // dimension selected, for its length (driveDimension).
    const moveReady = moveTypedReady();
    // STRETCH from its base point: the box reads how far the cursor pulls.
    const stretchReady = !moveReady && stretchTypable();
    const dimReady = !moveReady && !stretchReady && dimTypedReady();
    // A LENGTH TYPED WITH THE BUTTON STILL DOWN (typedMidDrag) keeps the box
    // open until the release finishes it: a refresh in between shut it and
    // emptied it, and the release then moved by the hand alone.
    const moveTypable = moveReady || dimReady || stretchReady || typedMidDrag;
    let typable = !!(((drawsRun() && drawStart)
      || (activeTool === 'outline' && outlineCorners.length)) && cursorWorld) || moveTypable
      || !!shedRun() || loopTypable();
    // AND A DIMENSION STRING IN HAND takes the next point's length (model/15).
    if (!typable && typeof dimTypable === 'function' && dimTypable()) typable = true;
    // AND A LINE OR SHAPE EDGE IN HAND ON A SECTION OR ELEVATION (elevRun).
    const onView = !!elevRun();
    if (onView) typable = true;
    if (lengthBox.disabled === typable) {
      lengthBox.disabled = !typable;
      if (!typable) lengthBox.value = '';
    }
    // THE ANGLE BOX TAKES A NUMBER WHENEVER A RUN TOOL IS UP, run in hand or
    // not: typing it commits nothing now, it is kept for the protractor
    // (commitTypedAngle). Not on TOY, which has no instruments. While a
    // number is kept the box shows it; otherwise it reads the run, as before.
    // TYPABLE ON TOY TOO, since 15 Oct. It was shut there because TOY squares
    // everything and a box that took 37 and ignored it is a lie -- but the
    // answer now is that 37 is taken and MOVES THE BOARD, which is the
    // drafter's own instruction. A box he cannot type in is the "they all go
    // dim" he was complaining about.
    const angleTypable = drawsRun() || ['outline', 'floor', 'shape'].includes(activeTool);
    if (angleBox.disabled === angleTypable) {
      angleBox.disabled = !angleTypable;
      if (!angleTypable) angleBox.value = '';
    }
    if (angleTypable && document.activeElement !== angleBox) {
      angleBox.value = typedAngle != null ? `${typedAngle}°`
        : (run && typable ? angleLabel(run.from, run.to) : '');
    }
    // While the drafter is typing, the box is his; the live length would
    // overwrite the digits mid-word.
    // THE BOX GLOWS ORANGE WHILE A LINE IS IN HAND (Movie, 12 Oct: "brighten
    // up the LENGTH BOX so the users attention is brought to it ... make it
    // orange ... around the outside, but leave the inner part darker so the
    // white number text can easily be seen"): every run, the outline's edges,
    // and the floor's and shape's -- whatever is being drawn whose length
    // changes as the hand moves.
    const cornerEdge = (activeTool === 'floor' && floorCorners.length > 0)
      || (activeTool === 'shape' && shapeCorners.length > 0)
      || (typeof loopArcTypable === 'function' && loopArcTypable());
    const live = onView || (!!cursorWorld && (typable || cornerEdge));
    syncLengthHint(live);
    lengthBox.classList.toggle('live', live);
    if (live && document.activeElement !== lengthBox) {
      lengthBox.value = dist === null ? '' : feetLabel(dist);
    } else if (!live && !typable && lengthBox.value) {
      lengthBox.value = '';
    }
    if (onView) {
      // The edge's own length, set above.
    } else if (dimReady && document.activeElement !== lengthBox) {
      const dim = selection[0].item;
      lengthBox.value = feetLabel(Math.hypot(dim.end.x - dim.start.x, dim.end.z - dim.start.z));
    } else if (stretchReady && document.activeElement !== lengthBox) {
      const to = stretchDestination(cursorWorld);
      lengthBox.value = feetLabel(Math.hypot(to.x - stretchState.base.x, to.z - stretchState.base.z));
    } else if (moveReady && document.activeElement !== lengthBox) {
      lengthBox.value = feetLabel(moveTyped.opening
        ? Math.abs(moveTyped.opening.offset - moveTyped.was)
        : Math.hypot(moveTyped.dx, moveTyped.dz));
    }
    // A NOTICE OUTLIVES ONE REFRESH, and it has to. Both the refusal and the
    // cancel wrote straight to stripMessage and were erased microseconds later
    // by this line -- the page said the true thing and then said the routine
    // thing over the top of it, which on screen is the page saying nothing.
    // Found by the check asserting the message was VISIBLE rather than that
    // the code had set it, which is the difference between the two halves of
    // every failure today.
    const routine = stripNotice || (rulerOn
      ? (rulerFrom ? 'ruler — second point' : 'ruler — first point')
      : (typeof lineArcStrip === 'function' && lineArcStrip()) || (drawsRun() ? `${activeTool} — ${drawStart ? 'second point · ENTER, SPACE, the right button or a double-click ends the run · ESC abandons it' : 'first point'}`
        + (angleLockDeg() != null ? ` · ANGLE LOCKED ${angleLockDeg()}°` : '')
        : (activeTool === 'outline'
          ? (outlineCorners.length ? 'outline — next corner' : 'outline — first corner') : '')));
    stripMessage.textContent = snapHeldOff ? `SNAP OFF (CTRL)${routine ? ` · ${routine}` : ''}` : routine;
    // Last, and from here rather than from the pointer handlers, so the label
    // goes out the moment the run does -- every path that ends a run already
    // calls stripRefresh, and a length still on screen after the gesture is
    // over is the one thing a drafter should never be able to misread.
    syncDrawLength();
  }

  const rulerPress = at => {
    if (!rulerFrom) { rulerFrom = { x: at.x, z: at.z }; }
    else { rulerFrom = null; }
    cursorWorld = at;
    stripRefresh();
    paint();
  };

  rulerChip.addEventListener('click', () => {
    rulerOn = !rulerOn;
    rulerFrom = null;
    canvas.style.cursor = rulerOn ? 'crosshair' : (drawsRun() ? 'crosshair' : '');
    stripRefresh();
    paint();
  });
  tsquareChip.addEventListener('click', () => {
    // ONE INSTRUMENT HOLDS THE RUN AT A TIME: "when the protractor is lit
    // the T square should be UNLIT", and the other way round -- and the ANGLE.
    lightInstrument(tsquareOn ? null : 'tsquare');
    rememberTsquare();
    clearNotice();
    stripRefresh();
    paint();
  });
  protractorChip.addEventListener('click', () => {
    // NO LONGER REFUSED ON TOY (Movie, 15 Oct); it turns nothing there, where
    // every run is square already. Lit, it holds the run to its steps.
    lightInstrument(protractorOn ? null : 'protractor');
    if (protractorOn) sayOnStrip(`PROTRACTOR lit — the run turns in ${protractorStep}° steps; press ${protractorStep}° to change it`);
    else clearNotice();
    stripRefresh();
    paint();
  });
  // 45 OR 30, AND THE PRESS LIGHTS THE PROTRACTOR: changing its step is
  // asking to draw with it.
  protractorStepChip?.addEventListener('click', () => {
    protractorStep = protractorStep === 45 ? 30 : 45;
    keepLight('protractorStep', protractorStep);
    lightInstrument('protractor');
    sayOnStrip(`PROTRACTOR lit — the run turns in ${protractorStep}° steps`);
    stripRefresh();
    paint();
  });
  // THE ANGLE WORD: lit, the run holds the typed angle. With nothing typed
  // yet it asks for one.
  angleWord?.addEventListener('click', () => {
    lightInstrument(angleOn ? null : 'angle');
    if (angleOn && typedAngle == null) {
      sayOnStrip('ANGLE lit — type an angle (0 east, 90 north) and press Enter');
      if (!angleBox.disabled) angleBox.focus();
    } else if (angleOn) sayOnStrip(`ANGLE LOCKED ${typedAngle}°`);
    else clearNotice();
    stripRefresh();
    paint();
  });

  // THE SAME CONTROL AS THE T-SQUARE, with one line more: the store. The
  // order says to follow that neighbour exactly, and this does -- toggle,
  // refresh, paint -- but the T-SQUARE keeps nothing across a reload and
  // acceptance 3 requires that this does.
  // SNAP AND TRACK: on and off, kept beside the 1' light.
  const keepLight = (key, on) => {
    try {
      const keep = JSON.parse(localStorage.getItem(SKIN_KEY) || '{}');
      localStorage.setItem(SKIN_KEY, JSON.stringify({ ...keep, [key]: on }));
    } catch { /* a browser refusing storage still gets the light, for this tab */ }
  };
  snapChip?.addEventListener('click', () => {
    snapOn = !snapOn; keepLight('snapLight', snapOn);
    sayOnStrip(`SNAP ${snapOn ? 'on — a point near a node lands on it' : 'off'}`);
    stripRefresh(); paint();
  });
  // ── CTRL HELD = NO SNAPPING (Movie, 26 Oct) ───────────────────────────
  //
  // "can it be SHIFT? or CTL ?" -- Ctrl, only while it is down: drawing,
  // dimensions, corner drags, MOVE and suites all put the point exactly
  // where the hand is (reachFt reaches nothing), and letting go snaps
  // again at once, mid-drag included. The T-square, protractor, foot and
  // typed lengths are not snaps and keep working. The SNAP chip dims and
  // the strip says so; the chip's own on/off is not touched. A Ctrl+letter
  // shortcut holds it off for the moment the key is down, which is nothing.
  // The pointer's own ctrlKey is read too, so a key let go while the page
  // had no focus cannot leave the snap off.
  const holdSnapOff = held => {
    if (snapHeldOff === held) return;
    snapHeldOff = held;
    stripRefresh();
    // REPAINTED ONLY WHEN A CATCH IS SHOWING, the one thing Ctrl changes on
    // the sheet: a repaint on every Ctrl went out between the keys of a
    // Ctrl+Z and drew the sheet as it stood before the undo.
    if (['data-snap-magnet', 'data-snap-node', 'data-move-grab'].some(a => canvas.hasAttribute(a))) paint();
  };
  window.addEventListener('keydown', e => { if (e.key === 'Control') holdSnapOff(true); }, true);
  window.addEventListener('keyup', e => { if (e.key === 'Control') holdSnapOff(false); }, true);
  window.addEventListener('blur', () => holdSnapOff(false));
  // ── SHIFT HELD = SQUARE (Movie, 27 Oct) ──────────────────────────────
  //
  // ARCHICAD's Shift: drawing, MOVE, COPY, a corner or a wall dragged, all
  // held at 90 degrees while it is down, and free again when it comes up,
  // mid-drag included. With the T-square latched (T, or the chip) Shift
  // frees instead. Read off the pointer too, as CTRL is, so a key let go
  // while the page had no focus cannot leave the run held.
  const holdSquare = held => {
    if (shiftSquare === held) return;
    shiftSquare = held;
    stripRefresh();
    if (cursorWorld) paint();
  };
  window.addEventListener('keydown', e => { if (e.key === 'Shift') holdSquare(true); }, true);
  window.addEventListener('keyup', e => { if (e.key === 'Shift') holdSquare(false); }, true);
  window.addEventListener('blur', () => holdSquare(false));
  ['pointerdown', 'pointermove'].forEach(type =>
    window.addEventListener(type, e => holdSquare(!!e.shiftKey), true));
  ['pointerdown', 'pointermove'].forEach(type =>
    window.addEventListener(type, e => holdSnapOff(!!e.ctrlKey), true));
  trackChip?.addEventListener('click', () => {
    trackOn = !trackOn; keepLight('trackLight', trackOn);
    sayOnStrip(`TRACK ${trackOn ? 'on — the cross lines square to a node, and a point near one lands on it' : 'off'}`);
    stripRefresh(); paint();
  });
  // THE TWO LIGHTS ARE REMEMBERED PER BROWSER, in SKIN_KEY with the theme,
  // the way SNAP and TRACK are (keepLight above).
  const rememberLight = keepLight;
  const rememberTsquare = () => rememberLight('tsquare', tsquareOn);
  scaleChip.addEventListener('click', () => {
    footOn = !footOn;
    rememberLight('footLight', footOn);
    stripRefresh();
    paint();
  });
  // THE STEP'S POP-UP (jb, 24 Dec 2026): hover the tile and 1", 6" and 1'-0"
  // drop under it, the one in use lit. A pick turns the light on: he picked
  // it to use it. It goes the way the house chip's pop-up does.
  const footPop = document.getElementById('foot-pop');
  let footPopTimer = null;
  const closeFootPop = () => { clearTimeout(footPopTimer); if (footPop) footPop.hidden = true; };
  const openFootPop = () => {
    clearTimeout(footPopTimer);
    if (!footPop) return;
    footPop.querySelectorAll('[data-foot-step]').forEach(btn => {
      const on = Number(btn.dataset.footStep) === footStepIn;
      btn.classList.toggle('lit', on);
      btn.setAttribute('aria-checked', String(on));
    });
    footPop.hidden = false;
    const r = scaleChip.getBoundingClientRect(), w = footPop.offsetWidth;
    footPop.style.left = `${Math.max(4, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 4))}px`;
    footPop.style.top = `${r.bottom + 4}px`;
  };
  if (footPop) {
    const leave = e => {
      if (e.pointerType === 'touch') return;
      clearTimeout(footPopTimer);
      footPopTimer = setTimeout(closeFootPop, 250);
    };
    scaleChip.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') openFootPop(); });
    scaleChip.addEventListener('pointerleave', leave);
    scaleChip.addEventListener('contextmenu', e => { e.preventDefault(); openFootPop(); });
    footPop.addEventListener('pointerenter', () => clearTimeout(footPopTimer));
    footPop.addEventListener('pointerleave', leave);
    footPop.querySelectorAll('[data-foot-step]').forEach(btn => btn.addEventListener('click', () => {
      footStepIn = Number(btn.dataset.footStep);
      footOn = true;
      rememberLight('footStepIn', footStepIn);
      rememberLight('footLight', true);
      closeFootPop();
      stripRefresh();
      paint();
    }));
    window.addEventListener('pointerdown', e => {
      if (!footPop.hidden && !footPop.contains(e.target) && !scaleChip.contains(e.target)) closeFootPop();
    }, true);
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !footPop.hidden) { closeFootPop(); e.stopPropagation(); }
    }, true);
  }

  // ── TRACE: A PHOTO OR A PDF UNDER THE PLAN ────────────────────────────────
  //
  // Movie, 7 Oct: "make it an INSTRUMENT PANEL. when you press it it turn ON
  // and if there is images already loaded it will show them, click it again
  // and it turns off the images turn off. when it is turned on, popup should
  // ask the user if they would like to upload another image" -- and "the
  // previous version model.dc.html could scale PDF plans if there was info",
  // "also can do that identify line length scal for non pdf stuff".
  //
  // THE INSERT IS MODEL.dc.html's, through the same pdf-scan.js: what the
  // file is, the scale printed on the page (picked up, or typed), a width for
  // a photo, and CALIBRATE -- two clicks on a line you know and its real
  // length. The binary goes to the shared store's 'underlays' bucket and the
  // drawing keeps the placement, so either page draws what the other placed.
  // THE UNDERLAY CHIP AND ITS MENU (jb, 13 Nov). PHOTO and HOLOGRAM are
  // lines of the menu now, keeping their ids and data-mode names, so they
  // are found on the document rather than on the strip.
  const underlayChip = strip.querySelector('[data-mode-underlay]');
  const underlayAsk = document.getElementById('underlay-ask');
  const underlayMenu = document.getElementById('underlay-menu');
  const underlayFile = document.querySelector('[data-underlay-file]');
  const traceDxfAsk = document.getElementById('trace-dxf-ask');
  const traceDxfFile = document.querySelector('[data-trace-dxf-file]');
  const traceChip = document.querySelector('[data-mode-trace]');
  const traceAsk = document.getElementById('trace-ask');
  const traceCard = document.getElementById('trace-insert');
  const traceFile = document.querySelector('[data-trace-file]');
  const tq = sel => traceCard.querySelector(sel);
  const TRACE_OPACITY = 0.4;
  let traceScan = null;      // the file being inspected (pdf-scan's record)
  let traceDropAt = null;    // where a dropped file was let go, in feet (23 Oct)
  let tracePage = 1;
  let traceCalOn = false;

  const traceLevelName = () => {
    // ON AN ELEVATION OR A SECTION the photos are that view's (jb, 7 Dec 2026).
    const cut = activeCut();
    if (cut) return cut.name;
    const level = (drawing?.levels || []).find(l => Number(l.id) === activeLevelId());
    return level ? levelLabel(level.id, level.name) : 'this level';
  };
  const underlaySections = () => (underlayAsk ? [...underlayAsk.querySelectorAll('[data-underlay-section]')] : []);
  const underlayCardUp = () => underlaySections().some(section => !section.hidden);
  // LIT WHILE ANYTHING IS UNDER THE LEVEL: photos on, or a hologram loaded.
  // Pressed while its card is up.
  function setUnderlayChip() {
    if (!underlayChip) return;
    underlayChip.classList.toggle('lit', traceOn || holograms().length > 0);
    underlayChip.setAttribute('aria-pressed', underlayCardUp() ? 'true' : 'false');
  }
  const setTraceChip = () => {
    if (traceChip) {
      traceChip.classList.toggle('lit', traceOn);
      traceChip.setAttribute('aria-pressed', traceOn ? 'true' : 'false');
    }
    setUnderlayChip();
  };
  setTraceChip();
  const setTraceOn = on => {
    traceOn = on;
    try { localStorage.setItem('draft.trace.on', on ? '1' : '0'); } catch { /* this tab only */ }
    setTraceChip();
    if (on) loadUnderlayImages();
    paint();
    updateReadout();
  };
  const dropTraceScan = () => {
    if (traceScan?.previewUrl) URL.revokeObjectURL(traceScan.previewUrl);
    if (traceScan?.pdfDoc) traceScan.pdfDoc.destroy().catch(() => {});
    traceScan = null;
  };
  const closeTraceCard = () => { dropTraceScan(); traceCard.hidden = true; paint(); };

  // THE CARD, redrawn from the scan record whenever anything on it changes.
  const traceHasScale = () => Boolean(traceScan?.kind === 'pdf' && traceScan.selectedScale && traceScan.pageDims);
  const showTraceCard = (status = '') => {
    traceCard.hidden = false;
    tq('[data-trace-level]').textContent = traceLevelName();
    tq('[data-trace-status]').textContent = status;
    const ready = Boolean(traceScan && !status);
    tq('[data-trace-body]').hidden = !ready;
    tq('[data-trace-go]').hidden = !ready;
    // A DXF ASKS ONCE, HERE (Movie, 9 Oct): locked to trace over, or the
    // drafter's own lines to edit. Changing that later is a fresh load.
    const isDxf = traceScan?.kind === 'dxf';
    tq('[data-trace-go]').textContent = isDxf ? 'NON-EDITABLE' : 'INSERT';
    tq('[data-trace-editable]').hidden = !ready || !isDxf;
    tq('[data-trace-other]').hidden = !traceScan && !status;
    // THE DOOR TO THE CONVERTER, only on the DWG verdict below: the card used
    // to name "the DXF page" with nothing to press (jb, 13 Nov: "i tried both
    // DWG and DXF both didn't work").
    tq('[data-trace-dxf-page]').hidden = true;
    if (!ready) return;
    const scan = traceScan;
    tq('[data-trace-preview]').src = scan.previewUrl;
    tq('[data-trace-verdict]').textContent = scan.kind === 'dxf'
      ? 'DXF \u2014 ITS OWN LINES, FULL SIZE'
      : scan.kind === 'pdf'
        ? (scan.isVector ? 'PDF \u2014 DRAWN LINES, KEPT AS THE PDF' : 'PDF \u2014 A SCANNED PAGE, KEPT AS AN IMAGE')
        : 'PHOTO / IMAGE';
    tq('[data-trace-pages]').hidden = !(scan.kind === 'pdf' && scan.pageCount > 1);
    tq('[data-trace-page]').textContent = `${tracePage} / ${scan.pageCount || 1}`;
    // SCALE: the ones printed on the page as chips, the pick in the box. A
    // photo has no paper to be at a scale, so it gets a WIDTH instead.
    tq('[data-trace-scale-row]').hidden = scan.kind !== 'pdf';
    const found = scan.kind === 'pdf' ? (scan.scalesByPage[tracePage] || []) : [];
    const chips = tq('[data-trace-scales]');
    chips.textContent = '';
    found.forEach(scale => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = scale.raw;
      chip.dataset.traceScaleChip = '';
      chip.setAttribute('aria-pressed', scan.selectedScale?.raw === scale.raw ? 'true' : 'false');
      chip.addEventListener('click', () => {
        scan.selectedScale = scale;
        tq('[data-trace-scale]').value = scale.raw;
        tq('[data-trace-scale-error]').textContent = '';
        showTraceCard();
      });
      chips.appendChild(chip);
    });
    tq('[data-trace-width-row]').hidden = traceHasScale() || scan.kind === 'dxf';
    const widthLabel = tq('[data-trace-width-label]');
    if (widthLabel) widthLabel.textContent = activeCut() ? `WIDTH ON ${activeCut().name}` : 'WIDTH ON PLAN';
    // A DXF IS FULL SIZE: no scale, no width, no CALIBRATE -- only which
    // unit its numbers are in, read off the file when it says.
    tq('[data-trace-calibrate]').hidden = scan.kind === 'dxf';
    tq('[data-trace-units-row]').hidden = scan.kind !== 'dxf';
    if (scan.kind === 'dxf') {
      const unitBox = tq('[data-trace-units]');
      unitBox.textContent = '';
      Object.entries(window.DraftDxfReader.UNITS).forEach(([key, unit]) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.textContent = unit.label;
        chip.dataset.traceUnit = key;
        chip.setAttribute('aria-pressed', scan.dxfUnits === key ? 'true' : 'false');
        chip.addEventListener('click', () => { scan.dxfUnits = key; showTraceCard(); });
        unitBox.appendChild(chip);
      });
      const size = traceDxfSize(scan);
      const said = scan.geo.units ? 'the file says so' : 'the file does not say \u2014 check the size';
      const ftIn = feet => F.formatArchitecturalInches(feet * 12);
      tq('[data-trace-size]').textContent = `${ftIn(size.widthFt)} \u00d7 ${ftIn(size.heightFt)} (${said}). `
        + `${scan.geo.layers.length} layer${scan.geo.layers.length === 1 ? '' : 's'}.`;
      // THE LAYERS, picked before either button: what is lit comes in, as
      // lines to trace over or as lines to edit.
      const layerBox = tq('[data-trace-card-layers]');
      layerBox.textContent = '';
      scan.geo.layers.filter(l => l.count > 0).forEach(layer => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.textContent = layer.name;
        chip.dataset.traceCardLayer = layer.name;
        const shown = !scan.hiddenLayers.includes(layer.name);
        chip.setAttribute('aria-pressed', shown ? 'true' : 'false');
        chip.title = `${layer.count} piece${layer.count === 1 ? '' : 's'}`;
        chip.addEventListener('click', () => {
          scan.hiddenLayers = shown ? [...scan.hiddenLayers, layer.name]
            : scan.hiddenLayers.filter(n => n !== layer.name);
          scan.previewUrl = traceDxfPreview(scan.geo, scan.hiddenLayers);
          showTraceCard();
        });
        layerBox.appendChild(chip);
      });
      const textBox = tq('[data-trace-card-text]');
      textBox.textContent = '';
      textBox.appendChild(traceTextList(scan.geo));
    }
    tq('[data-trace-calibrate]').setAttribute('aria-pressed', traceCalOn ? 'true' : 'false');
    tq('[data-trace-cal]').hidden = !traceCalOn;
    const marks = scan.calMarks || [];
    tq('[data-trace-cal-hint]').textContent = marks.length < 2
      ? 'Click the two ends of a line you know on the picture \u2014 a dimensioned wall, a door, a scale bar.'
      : 'Now type the real length between the two marks and press APPLY.';
    const markBox = tq('[data-trace-marks]');
    markBox.textContent = '';
    if (traceCalOn) {
      marks.forEach(mark => {
        const dot = document.createElement('div');
        dot.className = 'trace-mark';
        dot.style.left = `${(mark.fx * 100).toFixed(2)}%`;
        dot.style.top = `${(mark.fy * 100).toFixed(2)}%`;
        markBox.appendChild(dot);
      });
    }
  };

  // A DXF's size on the plan: its box, in the unit picked for it.
  const traceDxfSize = scan => {
    const b = scan.geo.bounds;
    const unitFt = window.DraftDxfReader.UNITS[scan.dxfUnits].ft;
    return {
      widthFt: Math.max(0.01, (b.maxX - b.minX) * unitFt),
      heightFt: Math.max(0.01, (b.maxY - b.minY) * unitFt),
    };
  };
  // The card's picture of a DXF: its lines, fitted, in its own colours, on
  // the preview's white.
  const traceDxfPreview = (geo, hidden = geo.layers.filter(l => l.off).map(l => l.name)) => {
    const canvas = document.createElement('canvas');
    canvas.width = 480; canvas.height = 320;
    const c2 = canvas.getContext('2d');
    const b = geo.bounds;
    const k = Math.min((canvas.width - 16) / Math.max(1e-9, b.maxX - b.minX),
      (canvas.height - 16) / Math.max(1e-9, b.maxY - b.minY));
    const ox = (canvas.width - (b.maxX - b.minX) * k) / 2, oy = (canvas.height - (b.maxY - b.minY) * k) / 2;
    c2.lineWidth = 1;
    geo.paths.forEach(p => {
      if (hidden.includes(p.layer)) return;
      // The preview is on white paper, so the file's "white on black"
      // colour 7 is the day ink here, whatever the page is.
      c2.strokeStyle = p.color || '#1d1f20';
      c2.beginPath();
      for (let i = 0; i < p.pts.length; i += 2) {
        const x = ox + (p.pts[i] - b.minX) * k, y = canvas.height - oy - (p.pts[i + 1] - b.minY) * k;
        if (i === 0) c2.moveTo(x, y); else c2.lineTo(x, y);
      }
      if (p.closed) c2.closePath();
      c2.stroke();
    });
    return canvas.toDataURL('image/png');
  };

  const inspectTraceFile = async file => {
    dropTraceScan();
    traceCalOn = false;
    tracePage = 1;
    tq('[data-trace-scale]').value = '';
    tq('[data-trace-width]').value = '';
    ['[data-trace-scale-error]', '[data-trace-width-error]', '[data-trace-cal-error]']
      .forEach(sel => { tq(sel).textContent = ''; });
    tq('[data-trace-cal-length]').value = '';
    showTraceCard(`READING ${file.name}\u2026`);
    if (/\.dwg$/i.test(file.name)) {
      // THE CONVERTER IS ONE PAGE OVER (Movie, 11 Oct: roughdrafter.com/DXF),
      // a separate program that hands its DXF back here through ?trace=handoff.
      showTraceCard(`${file.name} is a DWG \u2014 turn it into a DXF on the DXF page, then pick that. The page can hand the DXF straight back here.`);
      tq('[data-trace-dxf-page]').hidden = false;
      return;
    }
    if (/\.dxf$/i.test(file.name)) {
      let geo;
      try {
        geo = window.DraftDxfReader.parse(await file.text());
      } catch (error) {
        showTraceCard(`Could not read ${file.name}: ${error?.message || 'not a DXF this can read'}.`);
        return;
      }
      // Unitless files are mostly architectural ones drawn in inches.
      traceScan = { file, kind: 'dxf', geo, dxfUnits: geo.units || 'in',
        hiddenLayers: geo.layers.filter(l => l.off).map(l => l.name),
        previewUrl: traceDxfPreview(geo), calMarks: [] };
      showTraceCard();
      return;
    }
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const scan = {
      file, kind: isPdf ? 'pdf' : 'image', pageCount: 1, scalesByPage: {}, selectedScale: null,
      previewUrl: '', pageDims: null, imgWidth: 0, imgHeight: 0, isVector: false,
      tier: '', textChars: 0, convertedBlob: null, pdfDoc: null, calMarks: [],
    };
    try {
      if (isPdf) {
        await ensurePdfJs();
        await window.DraftPdfScan.inspectPdf(scan);
      } else {
        await window.DraftPdfScan.inspectImage(scan);
      }
    } catch (error) {
      showTraceCard(`Could not read ${file.name}: ${error?.message || 'not a file this can trace'}.`);
      return;
    }
    traceScan = scan;
    scan.selectedScale = (scan.scalesByPage[1] || [])[0] || null;
    tq('[data-trace-scale]').value = scan.selectedScale ? scan.selectedScale.raw : '';
    showTraceCard();
  };

  const turnTracePage = async delta => {
    const scan = traceScan;
    if (!scan || scan.kind !== 'pdf') return;
    const page = Math.min(scan.pageCount, Math.max(1, tracePage + delta));
    if (page === tracePage) return;
    showTraceCard(`READING PAGE ${page}\u2026`);
    try {
      await window.DraftPdfScan.inspectPdfPage(scan, page);
    } catch {
      showTraceCard(`Could not read page ${page}.`);
      return;
    }
    tracePage = page;
    scan.calMarks = [];
    scan.selectedScale = (scan.scalesByPage[page] || [])[0] || null;
    tq('[data-trace-scale]').value = scan.selectedScale ? scan.selectedScale.raw : '';
    showTraceCard();
  };

  const insertTrace = async () => {
    const scan = traceScan;
    if (!scan || !drawing) return;
    if (scan.kind === 'dxf') { insertTraceDxf(scan); return; }
    let size;
    if (traceHasScale()) {
      size = window.DraftPdfScan.worldSizeFromScan({ kind: scan.kind, pageDims: scan.pageDims,
        imgWidth: scan.imgWidth, imgHeight: scan.imgHeight, selectedScale: scan.selectedScale, typedWidthFt: 0 });
    } else {
      const typed = tq('[data-trace-width]').value.trim() || `40'`;
      const parsed = F.parseArchitecturalLength(typed);
      if (!parsed.ok || !(parsed.inches > 0)) {
        tq('[data-trace-width-error]').textContent = parsed.ok ? 'The width must be more than zero.' : parsed.error;
        return;
      }
      size = window.DraftPdfScan.worldSizeFromScan({ kind: scan.kind, pageDims: scan.pageDims,
        imgWidth: scan.imgWidth, imgHeight: scan.imgHeight, selectedScale: null, typedWidthFt: parsed.inches / 12 });
    }
    // UNDER AN ELEVATION OR A SECTION (jb, 7 Dec 2026): always the picture
    // (a PDF page as its image), kept with the view's name and placed in its
    // feet, in the middle of what is on screen.
    const cut = activeCut();
    if (cut) { await insertElevationPhoto(scan, size, cut); return; }
    const keepVector = scan.kind === 'pdf' && scan.isVector;
    const id = newDrawingItemId('underlay');
    try {
      await window.SharedFileStore.saveNamedFile(keepVector
        ? new File([scan.file], id, { type: 'application/pdf' })
        : new File([scan.convertedBlob], id, { type: 'image/webp' }), 'underlays');
    } catch {
      showTraceCard('Could not keep the file in this browser\u2019s storage.');
      return;
    }
    const scale = traceHasScale() ? scan.selectedScale : null;
    const underlay = {
      id, levelId: activeLevelId(), kind: keepVector ? 'pdf' : 'image', name: scan.file.name,
      page: scan.kind === 'pdf' ? tracePage : 1,
      // Dropped where the drafter is looking -- or, since 23 Oct, where the
      // hand let the file go on the sheet.
      x: traceDropAt ? traceDropAt.x : view.cx, z: traceDropAt ? traceDropAt.z : view.cz,
      widthFt: size.widthFt, heightFt: size.heightFt,
      opacity: TRACE_OPACITY,
      scaleRaw: scale ? scale.raw : null, scaleRatio: scale ? scale.ratio : null,
      scaleUnit: scale ? scale.unit : null, layer: 'UNDERLAY',
    };
    if (!Array.isArray(drawing.underlays)) drawing.underlays = [];
    underlayImages.set(id, scan.pageCanvas);
    closeTraceCard();
    if (!traceOn) setTraceOn(true);
    addItem(drawing.underlays, underlay);
    updateReadout();
    sayOnStrip(`${underlay.name} is under ${traceLevelName()} to trace over.`);
  };

  const insertElevationPhoto = async (scan, size, cut) => {
    const id = newDrawingItemId('underlay');
    try {
      await window.SharedFileStore.saveNamedFile(new File([scan.convertedBlob], id, { type: 'image/webp' }), 'underlays');
    } catch {
      showTraceCard('Could not keep the file in this browser\u2019s storage.');
      return;
    }
    const middle = (() => {
      const r = canvas.getBoundingClientRect();
      return elevAt(r.width / 2, r.height / 2) || { u: 0, e: 0 };
    })();
    const underlay = {
      id, cut: cut.name, kind: 'image', name: scan.file.name,
      page: scan.kind === 'pdf' ? tracePage : 1,
      u: middle.u, e: middle.e,
      widthFt: size.widthFt, heightFt: size.heightFt,
      // A BACKGROUND IS SEEN WHOLE: behind the house at full strength.
      opacity: 1, over: false, layer: 'UNDERLAY',
    };
    if (!Array.isArray(drawing.underlays)) drawing.underlays = [];
    underlayImages.set(id, scan.pageCanvas);
    closeTraceCard();
    if (!traceOn) setTraceOn(true);
    addItem(drawing.underlays, underlay);
    updateReadout();
    elevPhotoMoving = { underlay, drag: null };
    paint();
    sayOnStrip(`${underlay.name} is behind ${cut.name} \u2014 drag it into place, Esc to leave it. `
      + 'The PHOTO card sizes it, fades it and puts it in front.');
  };

  // ── A PHOTO UNDER A VIEW IN HAND (jb, 7 Dec 2026) ─────────────────────
  //
  // MOVE on its row (or a fresh INSERT) holds it; a drag anywhere on the
  // view slides it in the view's feet, one UNDO for the drag. Esc, or the
  // drag ending, lets it go.
  let elevPhotoMoving = null;   // { underlay, drag: { sx, sy, u, e, before, pxPerFt } | null }
  function elevPhotoHeldId() { return elevPhotoMoving ? elevPhotoMoving.underlay.id : null; }
  const elevPhotoPress = e => {
    if (!elevPhotoMoving || !elevFrame) return false;
    const u = elevPhotoMoving.underlay;
    elevPhotoMoving.drag = { sx: e.clientX, sy: e.clientY, u: u.u, e: u.e, before: { ...u },
      pxPerFt: elevFrame.pxPerFt, moved: false };
    return true;
  };
  window.addEventListener('pointermove', e => {
    const d = elevPhotoMoving?.drag;
    if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true;
    elevPhotoMoving.underlay.u = d.u + dx / d.pxPerFt;
    elevPhotoMoving.underlay.e = d.e - dy / d.pxPerFt;
    paint();
  });
  const elevPhotoLift = () => {
    const m = elevPhotoMoving;
    if (!m?.drag) return;
    const d = m.drag;
    elevPhotoMoving = null;
    if (d.moved) {
      undoStack.push({ kind: 'props', edits: [{ item: m.underlay, before: d.before }] });
      markDirty();
      sayOnStrip(`${m.underlay.name || 'The photo'} moved \u2014 UNDO puts it back.`);
    }
    paint();
  };
  window.addEventListener('pointerup', elevPhotoLift);
  window.addEventListener('pointercancel', elevPhotoLift);
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !elevPhotoMoving || elevPhotoMoving.drag) return;
    elevPhotoMoving = null;
    paint();
  }, true);
  // One change to a photo's record, as one UNDO step.
  const editPhoto = (underlay, patch) => {
    const before = { ...underlay };
    Object.assign(underlay, patch);
    undoStack.push({ kind: 'props', edits: [{ item: underlay, before }] });
    markDirty();
    paint();
    openTraceAsk();
  };
  // THE ROW'S OWN CONTROLS FOR A VIEW'S PHOTO: WIDTH (typed, the height
  // follows the picture), FADE (100, 70, 40 %), and IN FRONT / BEHIND.
  const elevPhotoControls = underlay => {
    const box = document.createElement('div');
    box.className = 'trace-row trace-photo-sizes';
    box.dataset.tracePhotoControls = underlay.id;
    const label = document.createElement('span');
    label.textContent = 'WIDTH';
    const width = document.createElement('input');
    width.type = 'text';
    width.size = 7;
    width.dataset.tracePhotoWidth = underlay.id;
    width.value = F.formatArchitecturalInches(underlay.widthFt * 12);
    width.title = 'Type the width the photo stands at on this view; the height follows';
    width.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key !== 'Enter') return;
      const parsed = F.parseArchitecturalLength(width.value.trim());
      if (!parsed.ok || !(parsed.inches > 0)) { sayOnStrip(parsed.ok ? 'The width must be more than zero.' : parsed.error); return; }
      const widthFt = parsed.inches / 12;
      editPhoto(underlay, { widthFt, heightFt: underlay.heightFt * (widthFt / underlay.widthFt) });
    });
    const fade = document.createElement('button');
    fade.type = 'button';
    const pct = Math.round((Number(underlay.opacity) || 1) * 100);
    fade.textContent = `FADE ${pct}%`;
    fade.dataset.tracePhotoFade = underlay.id;
    fade.title = 'How strong the photo shows: 100, 70 or 40 %';
    fade.addEventListener('click', () => {
      const next = pct > 85 ? 0.7 : pct > 55 ? 0.4 : 1;
      editPhoto(underlay, { opacity: next });
    });
    const front = document.createElement('button');
    front.type = 'button';
    front.textContent = underlay.over ? 'IN FRONT' : 'BEHIND';
    front.dataset.tracePhotoFront = underlay.id;
    front.title = 'BEHIND the house (a background), or IN FRONT of it to trace over';
    front.addEventListener('click', () => editPhoto(underlay, { over: !underlay.over }));
    box.append(label, width, fade, front);
    return box;
  };

  // A DXF'S WORDS, TO COPY OUT (Movie, 9 Oct: "can i 'copy' the text from
  // the DXF and past it in my format?"). On the plan they are drawn, so they
  // cannot be selected; here each is plain text with a COPY, once each in
  // the order the file has them, for a room tag, a note, anything typed.
  const copyText = async text => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // No clipboard permission (an older browser, a frame): the old way.
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); } catch { /* nothing more to try */ }
      area.remove();
    }
    sayOnStrip(`Copied \u201c${text.length > 40 ? `${text.slice(0, 40)}\u2026` : text}\u201d.`);
  };
  const traceTextList = geo => {
    const words = [...new Set((geo.texts || []).map(t => t.lines.join(' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean))];
    const box = document.createElement('details');
    box.className = 'trace-text';
    box.dataset.traceText = '';
    const head = document.createElement('summary');
    head.textContent = words.length ? `TEXT IN THE FILE (${words.length}) \u2014 COPY ANY OF IT` : 'NO TEXT IN THE FILE';
    box.appendChild(head);
    if (!words.length) return box;
    const list = document.createElement('div');
    list.className = 'trace-text-list';
    words.forEach(word => {
      const row = document.createElement('div');
      row.className = 'trace-text-row';
      const span = document.createElement('span');
      span.textContent = word;
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.textContent = 'COPY';
      copy.dataset.traceCopy = word;
      copy.addEventListener('click', () => copyText(word));
      row.append(span, copy);
      list.appendChild(row);
    });
    const all = document.createElement('button');
    all.type = 'button';
    all.textContent = 'COPY ALL';
    all.dataset.traceCopyAll = '';
    all.className = 'trace-wide';
    all.addEventListener('click', () => copyText(words.join('\n')));
    box.append(list, all);
    return box;
  };

  // EDITABLE: THE DXF AS THE DRAFTER'S OWN LINES. Every piece on a lit layer
  // becomes a LINE on this level -- arcs as curved lines, cut at 45 degrees
  // so each one bends true -- placed exactly where NON-EDITABLE would have
  // laid it: centred where the drafter is looking, full size, file up.
  // They keep the file's layer names and go in as ONE ASSEMBLY named for
  // the file, so the whole drawing moves as one; UNGROUP to work on single
  // lines. One UNDO takes them all out. The file's text comes in as NOTES
  // in the same assembly, lettered at the file's own height and turn (Movie,
  // 10 Oct); it is on the card to copy as well.
  const TRACE_DXF_ASK_OVER = 5000;
  const insertTraceDxfEditable = async scan => {
    let geo;
    try {
      geo = window.DraftDxfReader.parse(await scan.file.text(), { segments: true });
    } catch (error) {
      showTraceCard(`Could not read ${scan.file.name}: ${error?.message || 'not a DXF this can read'}.`);
      return;
    }
    const hidden = new Set(scan.hiddenLayers);
    const pieces = geo.segments.filter(pc => !hidden.has(pc.layer));
    // THE FILE'S TEXT COMES IN AS NOTES (Movie, 10 Oct), at its own height
    // and turn, so it sits where it sat among the lines and zooms with them.
    const words = (geo.texts || []).filter(t => !hidden.has(t.layer)
      && t.lines.join('').trim() && Number(t.h) > 0);
    if (!pieces.length && !words.length) {
      tq('[data-trace-status]').textContent = 'Every layer with lines on it is off \u2014 light one to bring it in.';
      return;
    }
    // A BIG FILE SAYS SO FIRST: the count, and a second press to go ahead.
    if (pieces.length > TRACE_DXF_ASK_OVER && scan.bigOk !== pieces.length) {
      scan.bigOk = pieces.length;
      tq('[data-trace-status]').textContent = `That is ${pieces.length.toLocaleString()} lines, which can slow `
        + 'the plan \u2014 switch off layers you do not need, or press EDITABLE again to bring them all in.';
      return;
    }
    const b = geo.bounds;
    const unitFt = window.DraftDxfReader.UNITS[scan.dxfUnits].ft;
    const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
    const at = { x: view.cx, z: view.cz };
    const toWorld = ([x, y]) => ({ x: at.x + (x - cx) * unitFt, z: at.z - (y - cy) * unitFt });
    const { levelId, viewId } = onActiveLevel();
    const lineView = lineHomeView(viewId);
    drawing.lines = drawing.lines || [];
    const made = window.DraftDxfReader.piecesToLines(pieces, toWorld).map(seg => ({
      id: newDrawingItemId('line'),
      start: seg.start, end: seg.end,
      levelId, view: lineView,
      layer: seg.layer,
      importedFrom: scan.file.name,
      ...(seg.bulge ? { bulge: seg.bulge } : {}),
      // THE FILE'S OWN COLOUR, where it gave one (a DXF's lines are coloured
      // by entity or by layer; the reader resolves both).
      ...(window.DraftLineStyles?.colorHex(seg.color) ? { color: window.DraftLineStyles.colorHex(seg.color) } : {}),
    }));
    made.forEach(line => drawing.lines.push(line));
    drawing.notes = drawing.notes || [];
    // A note's id is a whole number (the format insists), after the highest.
    let noteId = drawing.notes.reduce((top, n) => Math.max(top, Number(n.id) || 0), 0);
    const lettered = words.map(t => {
      const p = toWorld([t.x, t.y]);
      return {
        id: (noteId += 1), anchor: p, text: { ...p }, levelId, view: lineView,
        body: t.lines.map(line => line.trimEnd()).join('\n').trim(), end: 'none',
        fill: false, fillOpacity: 0.85, outline: false, bullnose: 0,
        heightFt: t.h * unitFt, rot: Number(t.rot) || 0,
        align: t.align || 'left', baseline: t.baseline || 'alphabetic',
        layer: 'A-ANNO-NOTE',
      };
    });
    lettered.forEach(note => drawing.notes.push(note));
    const items = [...made.map(item => ({ list: drawing.lines, item })),
      ...lettered.map(item => ({ list: drawing.notes, item }))];
    let group = null;
    if (made.length + lettered.length >= 2) {
      const n = nextGroupNumber();
      group = {
        id: `group-${n}`,
        name: scan.file.name.replace(/\.dxf$/i, ''),
        fixed: false,
        stretchBehavior: 'item-geometry',
        members: [...made.map(line => ({ type: 'line', id: line.id })),
          ...lettered.map(note => ({ type: 'note', id: note.id }))],
      };
      drawing.groups = groups();
      drawing.groups.push(group);
      drawing.nextGroupId = 1 + n;
      items.push({ list: drawing.groups, item: group });
    }
    undoStack.push({ kind: 'built', walls: [], outlines: [], list: null, openings: [], items });
    closeTraceCard();
    markDirty();
    if (group) setSelection(itemsOfGroup(group));
    paint();
    updateReadout();
    const notesSaid = lettered.length
      ? ` and ${lettered.length.toLocaleString()} note${lettered.length === 1 ? '' : 's'}` : '';
    sayOnStrip(`${made.length.toLocaleString()} line${made.length === 1 ? '' : 's'}${notesSaid} from ${scan.file.name} on `
      + `${traceLevelName()}${group ? ', as one group \u2014 drag it into place, ASSEMBLY BUST to edit single pieces' : ''}.`);
  };

  // THE DXF IS KEPT AS THE FILE, and drawn from it: its lines are never
  // turned into a picture. It lands centred where the drafter is looking,
  // full size, with the layers the file itself has off left off.
  const insertTraceDxf = async scan => {
    const id = newDrawingItemId('underlay');
    try {
      await window.SharedFileStore.saveNamedFile(new File([scan.file], id, { type: 'application/dxf' }), 'underlays');
    } catch {
      showTraceCard('Could not keep the file in this browser\u2019s storage.');
      return;
    }
    const size = traceDxfSize(scan);
    const underlay = {
      id, levelId: activeLevelId(), kind: 'dxf', name: scan.file.name, page: 1,
      x: view.cx, z: view.cz, widthFt: size.widthFt, heightFt: size.heightFt,
      // Lines one pixel wide want more than a photo's 40%.
      opacity: 0.8,
      scaleRaw: null, scaleRatio: null, scaleUnit: null, layer: 'UNDERLAY',
      dxfUnits: scan.dxfUnits,
      hiddenLayers: [...scan.hiddenLayers],
    };
    if (!Array.isArray(drawing.underlays)) drawing.underlays = [];
    underlayImages.set(id, { dxf: true, ...scan.geo });
    closeTraceCard();
    if (!traceOn) setTraceOn(true);
    addItem(drawing.underlays, underlay);
    updateReadout();
    sayOnStrip(`${underlay.name} is under ${traceLevelName()} at full size \u2014 MOVE it to where it belongs.`);
  };

  if (traceChip) {
    // PHOTO, from the menu: the photos come on and the PHOTO section opens
    // alone. HIDE PHOTOS on that section is what turns them off (the chip
    // toggled until 13 Nov, when it became one line of the UNDERLAY menu).
    traceChip.addEventListener('click', () => openUnderlayCard('photo'));
  }
  // ── MOVE AND DELETE (Movie, 7 Oct) ──────────────────────────────────────
  //
  // The ask card lists the level's images, each with MOVE and DELETE. MOVE
  // hands the next drag on the plan to that image -- press anywhere, drag,
  // let go -- and Esc puts it back. Both are one UNDO each. DELETE keeps the
  // stored file, so UNDO brings the picture back as it was.
  let traceMoving = null;   // { underlay, from, before }
  // A DXF's LAYERS, one chip each, lit while it shows: a press switches the
  // layer off or on, one UNDO each. Only the layers that draw something.
  const traceLayerChips = underlay => {
    const box = document.createElement('div');
    box.className = 'trace-chips';
    box.dataset.traceLayers = underlay.id;
    const geo = underlayImages.get(underlay.id);
    if (!geo?.dxf) {
      box.textContent = 'Layers show once the file has loaded.';
      return box;
    }
    geo.layers.filter(l => l.count > 0).forEach(layer => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = layer.name;
      chip.dataset.traceLayer = layer.name;
      const shown = !(underlay.hiddenLayers || []).includes(layer.name);
      chip.setAttribute('aria-pressed', shown ? 'true' : 'false');
      chip.title = `${layer.count} piece${layer.count === 1 ? '' : 's'} \u2014 press to ${shown ? 'hide' : 'show'}`;
      chip.addEventListener('click', () => {
        const before = { ...underlay };
        const was = underlay.hiddenLayers || [];
        underlay.hiddenLayers = shown ? [...was, layer.name] : was.filter(n => n !== layer.name);
        undoStack.push({ kind: 'props', edits: [{ item: underlay, before }] });
        markDirty();
        paint();
        openTraceAsk();
      });
      box.appendChild(chip);
    });
    return box;
  };
  const openTraceAsk = () => {
    const mine = underlays();
    const n = mine.length;
    traceAsk.querySelector('[data-trace-count]').textContent = n
      ? `${n} image${n === 1 ? '' : 's'} on ${traceLevelName()}.`
      : `No images on ${traceLevelName()} yet.`;
    const list = traceAsk.querySelector('[data-trace-list]');
    list.textContent = '';
    mine.forEach(underlay => {
      const row = document.createElement('div');
      row.className = 'trace-row';
      row.dataset.traceRow = underlay.id;
      const name = document.createElement('span');
      name.textContent = underlay.name || underlay.id;
      const move = document.createElement('button');
      move.type = 'button';
      move.textContent = 'MOVE';
      move.dataset.traceMove = underlay.id;
      move.addEventListener('click', () => {
        traceAsk.hidden = true;
        if (underlay.cut) {
          elevPhotoMoving = { underlay, drag: null };
          sayOnStrip(`Drag ${underlay.name || 'the photo'} to where it belongs \u2014 Esc to leave it.`);
          paint();
          return;
        }
        traceMoving = { underlay, from: null, before: null };
        sayOnStrip(`Drag ${underlay.name || 'the image'} to where it belongs \u2014 ROTATE turns it, Esc to leave it.`);
        // Painted now, so the picture glows in hand and ROTATE is in the foot.
        paint();
      });
      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = 'DELETE';
      del.dataset.traceDelete = underlay.id;
      del.addEventListener('click', () => {
        const at = drawing.underlays.indexOf(underlay);
        if (at < 0) return;
        drawing.underlays.splice(at, 1);
        undoStack.push({ kind: 'remove-item', list: drawing.underlays, index: at, item: underlay });
        markDirty();
        paint();
        updateReadout();
        sayOnStrip(`${underlay.name || 'The image'} is off ${traceLevelName()} \u2014 UNDO brings it back.`);
        openTraceAsk();
      });
      // ROTATE (Movie, 18 Oct: "in the photo popup area can we also add
      // 'ROTATE'"): a quarter turn clockwise each press, about its middle.
      const turn = document.createElement('button');
      turn.type = 'button';
      turn.textContent = 'ROTATE';
      turn.dataset.traceRotate = underlay.id;
      turn.title = 'A quarter turn clockwise';
      turn.addEventListener('click', () => {
        if (turnPhoto(underlay, 1)) sayOnStrip(`${underlay.name || 'The image'} turned a quarter. UNDO turns it back.`);
      });
      // A VIEW'S PHOTO STANDS UPRIGHT: no ROTATE, and its own sizes below.
      row.append(name, move, turn, del);
      if (underlay.cut) turn.remove();
      list.appendChild(row);
      if (underlay.cut) list.appendChild(elevPhotoControls(underlay));
      if (underlay.kind === 'dxf') {
        list.appendChild(traceLayerChips(underlay));
        // And its words to copy, once the file has loaded.
        const geo = underlayImages.get(underlay.id);
        if (geo?.dxf) list.appendChild(traceTextList(geo));
      }
    });
    traceAsk.hidden = false;
    setHologramChip();
  };

  // ── HOLOGRAMS ON THE CARD (Movie, 8 Oct) ─────────────────────────────────
  //
  // BRING IN reads a .draft and keeps a COPY of it on this drawing; it lands
  // exactly where its own file has it, so two drawings started on the same
  // gold target line up with nothing to do. MOVE is the image MOVE above
  // (drag, Esc to leave it) with [ and ] turning it 15 degrees a press, 1
  // with Shift; the arrows turn it a quarter. REFRESH picks the newer file
  // and keeps where it sits. Every one of them is one UNDO.
  const hologramFile = document.querySelector('[data-hologram-file]');
  const hologramAsk = document.getElementById('hologram-ask');
  const hologramChip = document.querySelector('[data-mode-hologram]');
  // ── THE HOLOGRAM SHEET FILLS THE DRAFTING AREA (jb, 18 Dec 2026: "can we
  // have a 'scroll down' on the right side so i can scroll down the hologram
  // list" and "can it open so the top of the hologram sheet is close to the
  // top of the page, but not covering the rows of buttons (only the
  // drafting area)"). On a short window the sheet opened part way down and
  // ran off the bottom, the list's scroll bar with it. While the HOLOGRAM
  // section shows, the card stands in the drafting area -- under the top
  // strip, over the house strip, between the side rails -- from its top,
  // and the list takes the height that is left, scrolling inside it.
  const underlayAskEl = document.getElementById('underlay-ask');
  const fitHologramSheet = () => {
    if (!underlayAskEl || !hologramAsk) return;
    const on = !hologramAsk.hidden;
    underlayAskEl.classList.toggle('hologram-sheet', on);
    if (!on) { ['top', 'bottom', 'left', 'right'].forEach(k => { underlayAskEl.style[k] = ''; }); return; }
    const rectOf = id => {
      const el = document.getElementById(id);
      if (!el || el.hidden) return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? r : null;
    };
    const W = window.innerWidth, Hh = window.innerHeight;
    const strip = rectOf('strip'), house = rectOf('house-strip');
    const leftRail = rectOf('left-rail'), rightRail = rectOf('right-rail');
    // The view chips (3D, turn, landscape, fill) stand in a column beside
    // the left rail; the sheet stays clear of them.
    const chips = ['strip-3d', 'strip-rotate', 'strip-landscape', 'strip-fill'].map(rectOf).filter(r => r && r.left < W / 2);
    const chipRight = chips.length ? Math.max(...chips.map(r => r.right)) + 4 : 0;
    const top = Math.max(0, strip ? strip.bottom : 0);
    const bottom = Math.max(0, Hh - (house ? house.top : Hh));
    // The rail tabs stand at the very edges whether a rail is open or not.
    const left = Math.max(32, leftRail ? leftRail.right : 0, chipRight);
    const right = Math.max(32, rightRail ? W - rightRail.left : 0);
    // Too narrow between the rails for the sheet: let it go over them.
    const roomy = W - left - right >= 420;
    underlayAskEl.style.top = `${Math.round(top)}px`;
    underlayAskEl.style.bottom = `${Math.round(bottom)}px`;
    underlayAskEl.style.left = roomy ? `${Math.round(left)}px` : '0px';
    underlayAskEl.style.right = roomy ? `${Math.round(right)}px` : '0px';
  };
  if (hologramAsk && window.MutationObserver) {
    new MutationObserver(fitHologramSheet).observe(hologramAsk, { attributes: true, attributeFilter: ['hidden'] });
  }
  window.addEventListener('resize', () => { if (hologramAsk && !hologramAsk.hidden) fitHologramSheet(); });
  // CLOSE TAKES THE WHOLE CARD DOWN, every section: the card is one thing
  // to the drafter even when it shows one kind.
  const closeUnderlayCard = () => {
    underlaySections().forEach(section => { section.hidden = true; });
    setHologramChip();
    setUnderlayChip();
  };
  const closeHologramCards = closeUnderlayCard;
  function setHologramChip() {
    if (hologramChip) {
      hologramChip.classList.toggle('lit', holograms().length > 0);
      hologramChip.setAttribute('aria-pressed', hologramAsk && !hologramAsk.hidden ? 'true' : 'false');
    }
    setUnderlayChip();
  }
  // THE CARD, by kind: 'all' from a press on the chip, one kind from a line
  // of its menu (jb, 13 Nov: "if they just click it it will offer them to
  // open all items, if they select one certain type only show them that
  // type to open"). PHOTO turns the photos on as the old chip did, so what
  // the list names is also on the sheet.
  const openUnderlayCard = kind => {
    if (!drawing || !underlayAsk) return;
    closeUnderlayCard();
    // 'underlay' (the pop-up's UNDERLAY, jb 25 Nov): the head with OPEN ANY
    // FILE, PHOTO and TRACE -- everything but the holograms.
    const all = kind === 'all';
    const under = kind === 'underlay';
    if (all || under || kind === 'photo') {
      if (!traceOn) setTraceOn(true);
      openTraceAsk();
    }
    if ((all || under || kind === 'dxf') && traceDxfAsk) {
      traceDxfAsk.querySelector('[data-trace-dxf-level]').textContent = traceLevelName();
      traceDxfAsk.hidden = false;
    }
    if ((all || kind === 'hologram') && hologramAsk) {
      hologramAsk.hidden = false;
      renderHologramList();
    }
    const head = underlayAsk.querySelector('[data-underlay-head]');
    if (head) {
      head.querySelector('[data-underlay-level]').textContent = traceLevelName();
      head.hidden = !(all || under);
    }
    setHologramChip();
  };
  const closeUnderlayMenu = () => { if (underlayMenu && !underlayMenu.hidden) underlayMenu.hidden = true; };
  const openUnderlayMenu = (clientX, clientY) => {
    if (!underlayMenu || !drawing) return;
    underlayMenu.hidden = false;
    const w = underlayMenu.offsetWidth, hh = underlayMenu.offsetHeight;
    underlayMenu.style.left = `${Math.max(4, Math.min(clientX, window.innerWidth - w - 4))}px`;
    underlayMenu.style.top = `${Math.max(4, Math.min(clientY, window.innerHeight - hh - 4))}px`;
  };
  // THE POP-UP (jb, 25 Nov): hover the chip -- or press it, for a tablet --
  // and two icon buttons drop under it, UNDERLAY (photo, PDF, DXF / DWG) and
  // HOLOGRAM. It goes when the pointer leaves the chip and the pop-up both,
  // on Esc, or on a press anywhere else.
  const underlayPop = document.getElementById('underlay-pop');
  let underlayPopTimer = null;
  const closeUnderlayPop = () => {
    clearTimeout(underlayPopTimer);
    if (underlayPop && !underlayPop.hidden) underlayPop.hidden = true;
  };
  const openUnderlayPop = () => {
    clearTimeout(underlayPopTimer);
    if (!underlayPop || !underlayChip || !drawing) return;
    closeUnderlayMenu();
    underlayPop.querySelector('[data-underlay-pop-underlay]')?.classList.toggle('lit', traceOn);
    underlayPop.querySelector('[data-underlay-pop-hologram]')?.classList.toggle('lit', holograms().length > 0);
    underlayPop.hidden = false;
    const r = underlayChip.getBoundingClientRect();
    const w = underlayPop.offsetWidth;
    underlayPop.style.left = `${Math.max(4, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 4))}px`;
    underlayPop.style.top = `${r.bottom + 4}px`;
  };
  const leaveUnderlayPop = () => {
    clearTimeout(underlayPopTimer);
    underlayPopTimer = setTimeout(closeUnderlayPop, 250);
  };
  if (underlayChip) {
    // A PRESS: the pop-up (a tablet has no hover), or the card down again if
    // it is up.
    underlayChip.addEventListener('click', () => {
      if (!drawing) return;
      closeUnderlayMenu();
      if (underlayCardUp()) { closeUnderlayPop(); closeUnderlayCard(); paint(); return; }
      openUnderlayPop();
    });
    underlayChip.addEventListener('pointerenter', e => {
      if (e.pointerType === 'touch' || underlayCardUp() || (underlayMenu && !underlayMenu.hidden)) return;
      openUnderlayPop();
    });
    underlayChip.addEventListener('pointerleave', leaveUnderlayPop);
    if (underlayPop) {
      underlayPop.addEventListener('pointerenter', () => clearTimeout(underlayPopTimer));
      underlayPop.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') leaveUnderlayPop(); });
      underlayPop.querySelector('[data-underlay-pop-underlay]')?.addEventListener('click', () => {
        closeUnderlayPop();
        openUnderlayCard('underlay');
      });
      underlayPop.querySelector('[data-underlay-pop-hologram]')?.addEventListener('click', () => {
        closeUnderlayPop();
        openUnderlayCard('hologram');
      });
      window.addEventListener('pointerdown', e => {
        if (underlayPop.hidden || underlayPop.contains(e.target) || underlayChip.contains(e.target)) return;
        closeUnderlayPop();
      }, true);
      window.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !underlayPop.hidden) { closeUnderlayPop(); e.stopPropagation(); }
      }, true);
    }
    // A RIGHT-CLICK: the three lines, under the chip.
    underlayChip.addEventListener('contextmenu', e => {
      e.preventDefault();
      closeUnderlayPop();
      if (underlayMenu && !underlayMenu.hidden) { closeUnderlayMenu(); return; }
      const r = underlayChip.getBoundingClientRect();
      openUnderlayMenu(r.left, r.bottom + 2);
    });
    window.addEventListener('pointerdown', e => {
      if (!underlayMenu || underlayMenu.hidden || underlayMenu.contains(e.target) || e.target === underlayChip) return;
      closeUnderlayMenu();
    }, true);
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && underlayMenu && !underlayMenu.hidden) { closeUnderlayMenu(); e.stopPropagation(); }
    }, true);
    underlayMenu?.querySelectorAll('[role="menuitem"]').forEach(item => item.addEventListener('click', closeUnderlayMenu));
  }
  const dxfItem = document.querySelector('[data-mode-dxf]');
  if (dxfItem) dxfItem.addEventListener('click', () => openUnderlayCard('dxf'));
  // THE CONVERTER IS ONE PAGE OVER and comes back through ?trace=handoff, so
  // the drawing is asked about first like any other way off the page.
  const goToDxfPage = () => leaveSaving('opening the DXF page', () => {
    location.href = new URL('DXF/', location.href).href;
  });
  if (hologramChip && hologramAsk) {
    hologramChip.addEventListener('click', () => openUnderlayCard('hologram'));
    hologramAsk.querySelector('[data-hologram-close]').addEventListener('click', closeHologramCards);
  }
  if (underlayAsk) {
    underlayAsk.querySelector('[data-underlay-close]')?.addEventListener('click', () => { closeUnderlayCard(); paint(); });
    // OPEN ANY FILE: the kind is read off the name. A .draft is a hologram,
    // a DXF or DWG goes to the TRACE card, anything else is a photo or PDF.
    underlayAsk.querySelector('[data-underlay-any]')?.addEventListener('click', () => {
      closeUnderlayCard();
      if (underlayFile) underlayFile.click();
    });
    traceDxfAsk?.querySelector('[data-trace-dxf-upload]')?.addEventListener('click', () => {
      closeUnderlayCard();
      if (traceDxfFile) traceDxfFile.click();
    });
    traceDxfAsk?.querySelector('[data-trace-dxf-page-ask]')?.addEventListener('click', () => { closeUnderlayCard(); goToDxfPage(); });
    traceDxfAsk?.querySelector('[data-trace-dxf-later]')?.addEventListener('click', () => { closeUnderlayCard(); paint(); });
  }
  const isHologramFile = file => /\.(draft|json)$/i.test(file.name) || file.type === 'application/json';
  if (underlayFile) {
    underlayFile.addEventListener('change', () => {
      const file = underlayFile.files && underlayFile.files[0];
      underlayFile.value = '';
      if (!file || !drawing) return;
      if (isHologramFile(file)) { takeHologramFile(file, null); return; }
      traceDropAt = null;
      inspectTraceFile(file);
    });
  }
  if (traceDxfFile) {
    traceDxfFile.addEventListener('change', () => {
      const file = traceDxfFile.files && traceDxfFile.files[0];
      traceDxfFile.value = '';
      traceDropAt = null;
      if (file) inspectTraceFile(file);
    });
  }
  // A DOUBLE-CLICK ON A HOLOGRAM OPENS ITS CARD (Movie, 18 Oct: "when a user
  // double clicks on a HOLOGRAM can you bring up this menu for him make it
  // easier"). Only where nothing of this drawing's own is under the pointer,
  // so a double-click on a wall drawn over the hologram is still the wall's.
  // "On" the hologram is within its placed walls' box on this level.
  const hologramUnder = world => holograms().find(holo => {
    if (holo.hidden || !H()) return false;
    const walls = H().placed(holo, (H().parts(holo).existing.walls || [])
      .filter(w => w?.levelId === activeLevelId()));
    const pts = walls.flatMap(w => [w.start, w.end]).filter(p => Number.isFinite(p?.x));
    if (!pts.length) return false;
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
    return world.x >= Math.min(...xs) - 0.5 && world.x <= Math.max(...xs) + 0.5
      && world.z >= Math.min(...zs) - 0.5 && world.z <= Math.max(...zs) + 0.5;
  }) || null;
  canvas.addEventListener('dblclick', e => {
    if (!drawing || !hologramAsk || activeTool !== RESTING_TOOL || activeCut()) return;
    const r = canvas.getBoundingClientRect();
    const world = toWorld(e.clientX - r.left, e.clientY - r.top);
    const own = hitAt(world);
    if ((own && own.type !== 'hologram') || !hologramUnder(world)) return;
    e.preventDefault();
    traceAsk.hidden = true;
    hologramAsk.hidden = false;
    renderHologramList();
  });
  let hologramRefreshing = null;   // the hologram REFRESH is replacing
  const hologramNoun = holo => holo.name || 'The hologram';
  const hologramPivot = source => {
    const xs = [], zs = [];
    (Array.isArray(source?.walls) ? source.walls : []).forEach(wall => {
      [wall?.start, wall?.end].forEach(pt => {
        if (Number.isFinite(pt?.x) && Number.isFinite(pt?.z)) { xs.push(pt.x); zs.push(pt.z); }
      });
    });
    if (!xs.length) return { x: 0, z: 0 };
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 };
  };
  const hologramEdit = (holo, change, message) => {
    // A whole copy, for the same reason as MOVE's: 'props' UNDO keeps only
    // the keys its copy has.
    const before = { ...holo };
    Object.assign(holo, change);
    undoStack.push(foldSuiteRedim({ kind: 'props', edits: [{ item: holo, before }] }));
    markDirty();
    paint();
    if (message) sayOnStrip(message);
  };
  const turnHologram = (holo, degrees) => {
    const angleDeg = ((((Number(holo.angleDeg) || 0) + degrees) % 360) + 360) % 360;
    hologramEdit(holo, { angleDeg }, `${hologramNoun(holo)} turned to ${Math.round(angleDeg)}\u00b0.`);
  };
  // ── A SUITE FLOOR TO FLOOR (Movie, 18 Oct: "we might want the same suite
  // on different floors" -- "make the ability to copy the suite floor to
  // floor easily and match up") ─────────────────────────────────────────
  //
  // THE FLOORS ARE THE WHOLE STOREYS, lowest first: not the SITE, the ROOF
  // or the FOUNDATION, and not a half level. A suite's own floors land on
  // the shell's in order from the one it is put on, so a two-storey suite
  // put on 2ND FL takes 2ND and 3RD. Where it stands on the plan does not
  // change -- lined up on one floor is lined up on the next.
  const SUITE_NOT_FLOORS = new Set([1, 2, 4, 6, 7, 8]);   // 6: the CEILING plan
  const floorsOf = levels => (Array.isArray(levels) ? levels : [])
    .filter(l => l && !SUITE_NOT_FLOORS.has(Number(l.id)))
    .slice().sort((a, b) => (Number(a.elev) || 0) - (Number(b.elev) || 0));
  // THE SUITE'S FLOORS ARE THE ONES WITH WALLS: a suite file started from
  // the usual template carries an empty 2ND FL, and counting it would make
  // every one-floor suite a two-storey one with no room at the top.
  const suiteFloors = holo => floorsOf(holo.source?.levels).filter(l =>
    (holo.source?.walls || []).some(w => Number(w?.levelId) === Number(l.id)));
  // ── THE GENERIC HOLOGRAM (jb, 10 Nov 2026: "how about instead of 'suite
  // we call it a 'HOLOGRAM' ... they can create whatever they want and place
  // it whereever they want 'generic version'") ──────────────────────────
  //
  // A shelf saved as a HOLOGRAM (drawing-format.js SHELF_KINDS) is none of
  // a suite's business: its drawing stays filed on its shelf (a negative
  // level id) and comes in on WHICHEVER LEVEL THE DRAFTER IS STANDING ON --
  // the SITE plan, the ROOF, a floor -- through the same `levelMap` a suite
  // moves floor to floor by. Its "floors" are every level of this drawing,
  // lowest first, so FLOOR ▲▼ and COPY ▲▼ walk the whole ladder.
  // A PROPERTY LINE AND NO WALLS: the site plan brought in, called that.
  const isSitePlanHolo = holo => !(holo?.source?.walls || []).length
    && (holo?.source?.outlines || []).some(o => o?.site === true);
  const isGenericHolo = holo => Boolean(window.DraftDrawingFormat.isGenericHologramFile?.(holo?.source));
  const allLevelsOf = levels => (Array.isArray(levels) ? levels : []).filter(l => l && Number.isFinite(Number(l.id)))
    .slice().sort((a, b) => (Number(a.elev) || 0) - (Number(b.elev) || 0));
  // THE LEVELS ITS OWN FILE DRAWS ON: the shelves (and any level) carrying
  // an item, lowest id first, so a one-shelf file is one level.
  const genericOwnLevels = holo => {
    const src = holo?.source || {};
    const ids = new Set();
    Object.keys(src).forEach(key => {
      const list = src[key];
      if (key === 'levels' || key === 'holograms' || !Array.isArray(list)) return;
      list.forEach(item => { if (item && typeof item === 'object' && Number.isFinite(Number(item.levelId))) ids.add(Number(item.levelId)); });
    });
    return [...ids].sort((a, b) => a - b).map(id => ({ id, name: `LEVEL ${id}` }));
  };
  // WHAT A HOLOGRAM'S OWN LEVELS ARE, AND WHICH OF THIS DRAWING'S THEY MAY
  // STAND ON: a suite's floors on the house's floors, a generic one's shelf
  // on any level.
  const ownLevelsOf = holo => (isGenericHolo(holo) ? genericOwnLevels(holo) : suiteFloors(holo));
  const shellLevelsOf = holo => (isGenericHolo(holo) ? allLevelsOf(drawing?.levels) : floorsOf(drawing?.levels));
  // Which of the shell's floors the suite's lowest floor is on, by index.
  const suiteFloorAt = holo => {
    const own = ownLevelsOf(holo);
    const shell = shellLevelsOf(holo);
    if (!own.length) return -1;
    const first = Number(own[0].id);
    const on = holo.levelMap && Object.prototype.hasOwnProperty.call(holo.levelMap, String(first))
      ? holo.levelMap[String(first)] : first;
    return shell.findIndex(l => Number(l.id) === Number(on));
  };
  // The map that puts the suite's lowest floor on the shell's floor `at`;
  // null when a floor of it would land past the top (or under the bottom).
  const suiteMapFor = (holo, at) => {
    const own = ownLevelsOf(holo);
    const shell = shellLevelsOf(holo);
    if (!own.length || at < 0 || at + own.length > shell.length) return null;
    const map = {};
    own.forEach((l, i) => { map[Number(l.id)] = Number(shell[at + i].id); });
    return map;
  };
  const sameMap = (holo, map) => Object.keys(map).every(k => Number(k) === map[k]);
  // A SUITE DRAWN ON THE BONEYARD COMES IN STANDING ON A FLOOR (Movie, 20
  // Oct: "built in the BONE'YARD" and placed "as HOLOGRAM in another DRAFT
  // file"). Its walls are on a shelf -- a negative level id, which no floor
  // of any drawing carries -- so what it drew there is moved onto its own
  // lowest floor (MAIN FL in the usual template), and from there the
  // hologram's floor mapping puts it on whichever floor of the house it is
  // stood on. Only a file that says it is a suite; anything else parks
  // work on its shelves that is not meant to come with it.
  // AND A DRAWING WITH NOTHING BUT SHELVES -- walls only on the BONEYARD,
  // none on a floor -- is the same thing saved before SAVE AS SUITE existed
  // (Movie, 20 Oct: "i saved the 2BD on the SHELF and when i brought it in as
  // a HOLOGRAM - it loaded it into the SHELF").
  const onlyOnShelves = parsed => {
    const list = Array.isArray(parsed?.walls) ? parsed.walls : [];
    return list.length > 0 && list.every(w => Number(w?.levelId) < 0);
  };
  const suiteOnFloor = parsed => {
    const F = window.DraftDrawingFormat;
    // A GENERIC HOLOGRAM STAYS ON ITS SHELF: bringInHologram maps the shelf
    // to the level the drafter stands on instead.
    if (F.isGenericHologramFile?.(parsed)) return parsed;
    if (!F.suiteKind(parsed?.suiteKind) && !onlyOnShelves(parsed)) return parsed;
    const floor = floorsOf(parsed.levels)[0];
    const target = floor ? Number(floor.id) : 3;
    const out = { ...parsed, levels: floor ? parsed.levels
      : [...(Array.isArray(parsed.levels) ? parsed.levels : []), { id: 3, name: 'MAIN FL', elev: 0 }] };
    const KEEP = new Set(['levels', 'holograms', 'boneyardOutlines', 'boneyardShelves']);
    Object.keys(parsed).forEach(key => {
      const list = parsed[key];
      if (KEEP.has(key) || !Array.isArray(list)) return;
      if (!list.some(item => item && Number(item.levelId) < 0)) return;
      out[key] = list.map(item => (item && Number(item.levelId) < 0 ? { ...item, levelId: target } : item));
    });
    return out;
  };
  // A SUITE DROPS ONTO THE REGISTRATION POSITION (Movie, 22 Oct: "once they
  // drop it onto a plan it will drop into the registration position and the
  // user can move it to the correct location they want it in"). Its file's
  // gold target -- cut-marks' siteDatum over its lowest floor, the corner the
  // shelf's target sat on -- lands on this plan's gold target. Only a file
  // saved as a suite: a PHASE plan is drawn on the house's own grid already,
  // and stays where its file has it. The x and z that do it, or null when
  // either target is missing.
  const suiteRegistration = holo => {
    const F = window.DraftDrawingFormat, CM = window.DraftCutMarks, WT = window.DraftWallTypes;
    if (!F.suiteKind(holo?.source?.suiteKind) || !CM?.siteDatum) return null;
    const target = gridDatum();
    const floor = suiteFloors(holo)[0];
    if (!target || !floor) return null;
    const thicknessFt = w => (WT?.isCustomWall(w) ? WT.wallTypeOf(w).totalIn
      : (WT?.WALL_TYPES.find(t => t.id === w.wallType)?.totalIn || 0)) / 12;
    const walls = (holo.source.walls || []).filter(w => w && Number(w.levelId) === Number(floor.id))
      .map(w => ({ ...w, levelId: 3 }));
    const own = CM.siteDatum(walls, { turn: holo.source.planTurn || 0, thicknessFt });
    if (!own) return null;
    const at = F.hologramPoint({ ...holo, x: 0, z: 0 }, own);
    return { x: target.x - at.x, z: target.z - at.z };
  };
  const suiteFloorName = holo => {
    const at = suiteFloorAt(holo);
    const l = shellLevelsOf(holo)[at];
    return l ? levelLabel(l.id, l.name) : (isGenericHolo(holo) ? 'no level here' : 'no floor here');
  };
  // FLOOR ▲▼: this one to the next floor up or down.
  const moveSuiteFloor = (holo, step) => {
    const at = suiteFloorAt(holo);
    const map = suiteMapFor(holo, (at < 0 ? 0 : at) + step);
    if (!map) { sayOnStrip(`${hologramNoun(holo)} has no ${isGenericHolo(holo) ? 'level' : 'floor'} ${step > 0 ? 'above' : 'below'} to go to in this drawing.`); return; }
    const before = { ...holo };
    if (sameMap(holo, map)) delete holo.levelMap; else holo.levelMap = map;
    undoStack.push(foldSuiteRedim({ kind: 'props', edits: [{ item: holo, before }] }));
    markDirty();
    paint();
    sayOnStrip(`${hologramNoun(holo)} is on ${suiteFloorName(holo)} \u2014 where it stands on the plan is unchanged.`);
  };
  // COPY ▲▼: another of it on the floor above or below, right over it.
  const copySuiteFloor = (holo, step) => {
    const at = suiteFloorAt(holo);
    const map = suiteMapFor(holo, (at < 0 ? 0 : at) + step);
    if (!map) { sayOnStrip(`There is no ${isGenericHolo(holo) ? 'level' : 'floor'} ${step > 0 ? 'above' : 'below'} ${hologramNoun(holo)} in this drawing to copy it to.`); return; }
    const { demo, levelMap, ...rest } = holo;
    let id = newDrawingItemId('hologram');
    while (holograms().some(h => h.id === id)) id = newDrawingItemId('hologram');
    const copy = { ...rest, id, ...(sameMap(holo, map) ? {} : { levelMap: map }) };
    addItem(drawing.holograms, copy);
    paint();
    sayOnStrip(`A copy of ${hologramNoun(holo)} is on ${suiteFloorName(copy)}, right over this one \u2014 UNDO takes it off.`);
  };
  // + ADD ANOTHER ... HOLOGRAM TO PLAN: one more copy of the file, made from
  // the last copy in the list, ten feet over so the two do not sit on top of
  // each other, on the level being looked at when the file has a level
  // there (else where the last copy stands), and picked.
  const ADD_ANOTHER_STEP_FT = 10;
  const addAnotherHologram = copies => {
    const last = copies[copies.length - 1];
    if (!last || !drawing) return;
    const { demo, levelMap, ...rest } = last;
    let id = newDrawingItemId('hologram');
    while (holograms().some(h => h.id === id)) id = newDrawingItemId('hologram');
    const copy = { ...rest, id, x: (Number(last.x) || 0) + ADD_ANOTHER_STEP_FT };
    if (last.mode === 'suite' || isGenericHolo(last)) {
      const here = shellLevelsOf(last).findIndex(l => Number(l.id) === Number(activeLevelId()));
      const map = (here >= 0 && suiteMapFor(last, here)) || levelMap;
      if (map && !sameMap(last, map)) copy.levelMap = map;
    }
    drawing.holograms = drawing.holograms || [];
    addItem(drawing.holograms, copy);
    hologramOpenId = copy.id;
    setSelection([{ type: 'hologram', item: copy }]);
    paint();
    sayOnStrip(`#${copies.length + 1} of ${hologramNoun(last)} is on the plan${copy.levelMap || last.mode === 'suite' || isGenericHolo(last) ? ` on ${suiteFloorName(copy)}` : ''}, ${ADD_ANOTHER_STEP_FT} ft over from #${copies.length} \u2014 MOVE puts it where you want; UNDO takes it off.`);
    renderHologramList();
  };
  // ITS DRAWING ON A NEW SHELF: its lowest floor's walls, doors, windows,
  // fixtures and the rest, pasted the way PASTE puts a copy down (fresh ids,
  // each opening on its wall's copy), on a shelf named for the file.
  const editOnShelf = holo => {
    const src = holo?.source;
    if (!drawing || !src) return;
    // ALREADY ON ONE since the file was opened (hologram-shelves.js).
    const own = holo.id && window.DraftHologramShelves?.linkFor(holoShelves, holo);
    if (own) {
      enterShelf(own.shelfId);
      sayOnStrip(`${own.name} is on its shelf to change. SAVE SHELF updates every copy in this plan.`);
      return;
    }
    const floor = floorsOf(src.levels)[0];
    const floorId = floor ? Number(floor.id) : null;
    const TYPE_OF = { walls: 'wall', lines: 'line', floors: 'floor', fenestrations: 'fenestration',
      fixtures: 'fixture', roomTags: 'roomtag', notes: 'note', columns: 'column', beams: 'beam',
      shapes: 'shape', outlines: 'outline' };
    const items = Object.entries(TYPE_OF).flatMap(([key, type]) => (Array.isArray(src[key]) ? src[key] : [])
      .filter(item => item && (floorId == null || Number(item.levelId) === floorId))
      .map(item => ({ type, raw: JSON.parse(JSON.stringify(item)) })));
    if (!items.length) { sayOnStrip(`${hologramNoun(holo)} has nothing on its floor to put on a shelf.`); return; }
    addShelf();
    drawing.boneyardShelves = shelves();
    const shelf = drawing.boneyardShelves.find(sh => Number(sh.id) === activeShelfId());
    if (shelf) shelf.name = String(holo.name || 'SUITE').toUpperCase();
    const was = held;
    held = items;
    pasteHeld();
    held = was;
    buildChrome();
    paint();
    sayOnStrip(`${hologramNoun(holo)} is on the shelf ${shelf?.name || ''} to change. SAVE SHELF writes it back out; REFRESH on its card updates every copy.`);
  };
  // THE PICKER IS MADE AT THE PRESS AND NEVER PUT IN THE PAGE: the page's
  // own controls stay the ones the gesture census counts.
  function openShelfSuite() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.draft,.json,application/json';
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file || !drawing) return;
      const source = await readHologramFile(file);
      if (source) editOnShelf({ name: file.name.replace(/\.[^.]+$/, ''), source });
    });
    input.click();
  }
  const mirrorHologram = holo => {
    const flip = holo.flip !== true;
    hologramEdit(holo, { flip }, flip
      ? `${hologramNoun(holo)} is mirrored \u2014 MIRROR again, or UNDO, turns it back.`
      : `${hologramNoun(holo)} is the right way round again.`);
  };
  // THE LIST IS DRAWN INTO THE HOLOGRAM CHIP'S OWN CARD, and only there
  // now (Movie, 26 Oct: "can the IMAGE Loading area ONLY show images (not
  // holograms)"); the PHOTO card is pictures only.
  function renderHologramList() {
    if (hologramAsk && !hologramAsk.hidden) renderHologramListInto(hologramAsk);
    setHologramChip();
  }
  // THE LIST FOLLOWS THE PLAN: a hologram picked there lights its row (and
  // brings it into view), and a COPY / PASTE or DELETE there shows in the
  // list -- whenever a card with the list is up.
  selectionWatchers.push(() => {
    const up = hologramAsk && !hologramAsk.hidden;
    if (!up) return;
    renderHologramList();
    const litRow = document.querySelector('.hologram-copy[data-lit]');
    if (litRow?.scrollIntoView) litRow.scrollIntoView({ block: 'nearest' });
  });
  // ── THE HOLOGRAMS' LAYERS (Movie, 26 Oct) ───────────────────────────────
  //
  // One main set every hologram wears, as the titleblock is one for every
  // sheet; a TYPE (a file, one colour) or ONE COPY may be let go of it with
  // OWN SET and given its own -- "delink it from the main LAYER SET and set
  // up a 'special set' for a particual 'SUITE/SHELF/TYPE COLOR' or also ...
  // 1 specific suite". The five groups first; ADVANCED lists every layer.
  // TEXT OFF is the press he asked for: "bring in the suites and turn off
  // most or all of the text and dimension layers" (a suite never drew its
  // dimension strings; hologram.js LAYER_GROUPS).
  let hologramLayerTarget = 'main';
  // TIDIED ONCE, then the same object: every press edits what the paint and
  // the save read, not a copy made a moment before.
  const tidiedLayerSets = new WeakSet();
  const hologramLayerStore = () => {
    const F = window.DraftDrawingFormat;
    if (!drawing.hologramLayers || !tidiedLayerSets.has(drawing.hologramLayers)) {
      drawing.hologramLayers = F.hologramLayers ? F.hologramLayers(drawing.hologramLayers) : { off: [], files: {}, advanced: false };
      tidiedLayerSets.add(drawing.hologramLayers);
    }
    return drawing.hologramLayers;
  };
  // What the target edits: `{ off, own, set(off), setOwn(on) }`.
  const hologramLayerEdit = (target, all) => {
    const store = hologramLayerStore();
    const [kind, key] = target.split(':');
    if (kind === 'type') {
      const own = Object.prototype.hasOwnProperty.call(store.files, key);
      return { own, off: own ? store.files[key] : store.off,
        set: off => { store.files[key] = off; },
        setOwn: on => { if (on) store.files[key] = [...store.off]; else delete store.files[key]; } };
    }
    if (kind === 'copy') {
      const holo = all.find(h => String(h.id) === key);
      if (!holo) return null;
      const own = holo.layersOwn === true;
      return { own, off: own ? (holo.layersOff || []) : H().layerSetFor(holo, drawing).off,
        set: off => { holo.layersOff = off; },
        setOwn: on => {
          if (on) { holo.layersOff = [...H().layerSetFor(holo, drawing).off]; holo.layersOwn = true; } else { delete holo.layersOwn; delete holo.layersOff; }
        } };
    }
    return { own: true, main: true, off: store.off, set: off => { store.off = off; }, setOwn: () => {} };
  };
  const hologramLayersChanged = () => { markDirty(); paint(); renderHologramList(); };
  const hologramLayersBlock = all => {
    const block = document.createElement('div');
    block.className = 'trace-row hologram-show hologram-layers';
    block.dataset.hologramLayers = '';
    const store = hologramLayerStore();
    // THE TARGET: the main set, a type, or one copy.
    const pickTarget = document.createElement('select');
    pickTarget.dataset.hologramLayerTarget = '';
    pickTarget.setAttribute('aria-label', 'Which holograms these layers are for');
    const add = (value, label) => {
      const o = document.createElement('option');
      o.value = value; o.textContent = label;
      pickTarget.appendChild(o);
    };
    add('main', 'LAYERS — ALL HOLOGRAMS');
    const files = [...new Set(all.map(h => H().fileOf(h)))];
    files.forEach(f => add(`type:${f}`, `TYPE ${f}${Object.prototype.hasOwnProperty.call(store.files, f) ? ' (own set)' : ''}`));
    files.forEach(f => all.filter(h => H().fileOf(h) === f).forEach((h, i) =>
      add(`copy:${h.id}`, `${f} #${i + 1}${h.layersOwn === true ? ' (own set)' : ''}`)));
    if (![...pickTarget.options].some(o => o.value === hologramLayerTarget)) hologramLayerTarget = 'main';
    pickTarget.value = hologramLayerTarget;
    pickTarget.addEventListener('change', () => { hologramLayerTarget = pickTarget.value; renderHologramList(); });
    block.appendChild(pickTarget);
    const edit = hologramLayerEdit(hologramLayerTarget, all);
    if (!edit) return block;
    // OWN SET: let go of the main set (a type) or of its type's (one copy).
    if (!edit.main) {
      const own = document.createElement('label');
      own.className = 'hologram-own-set';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = edit.own;
      box.dataset.hologramLayerOwn = '';
      box.addEventListener('change', () => { edit.setOwn(box.checked); hologramLayersChanged(); });
      own.append(box, hologramLayerTarget.startsWith('type:') ? ' THIS TYPE ONLY' : ' THIS ONE ONLY');
      block.appendChild(own);
    }
    const off = new Set(edit.off);
    const toggle = (layers, on) => {
      const next = new Set(off);
      layers.forEach(id => (on ? next.delete(id) : next.add(id)));
      edit.set([...next]);
      hologramLayersChanged();
    };
    const buttons = document.createElement('div');
    buttons.className = 'hologram-layer-buttons';
    // ADVANCED: every word as one switch, then each drafting layer by name.
    const groups = store.advanced
      ? [{ id: H().WORDS, label: 'ALL WORDS', layers: [H().WORDS] },
        ...window.DraftLayerStandards.DEFAULT_LAYER_STANDARDS.flatMap(g => g.layers)
          .map(l => ({ id: l.id, label: l.name || l.id, layers: [l.id] }))]
      : H().LAYER_GROUPS;
    groups.forEach(group => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = group.label;
      b.dataset.hologramLayer = group.id;
      const on = group.layers.some(id => !off.has(id));
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.disabled = !edit.own;
      b.addEventListener('click', () => toggle(group.layers, !on));
      buttons.appendChild(b);
    });
    block.appendChild(buttons);
    const tools = document.createElement('div');
    tools.className = 'hologram-layer-buttons';
    const tool = (label, data, fn, disabled = false) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label; b.dataset[data] = '';
      b.disabled = disabled;
      b.addEventListener('click', fn);
      tools.appendChild(b);
    };
    tool('TEXT OFF', 'hologramLayersQuiet', () => toggle(H().TEXT_OFF, false), !edit.own);
    tool('ALL ON', 'hologramLayersAll', () => { edit.set([]); hologramLayersChanged(); }, !edit.own);
    tool(store.advanced ? 'FEWER LAYERS' : 'ADVANCED', 'hologramLayersAdvanced', () => {
      store.advanced = !store.advanced;
      hologramLayersChanged();
    });
    block.appendChild(tools);
    return block;
  };
  // WHICH FILES' INSIDE LISTS ARE OPEN, by file.
  const hologramInsideOpen = new Set();
  // AND THE COPY WHOSE BUTTONS A PRESS LAST USED, kept open while nothing is picked.
  let hologramOpenId = null;
  function renderHologramListInto(card) {
    const all = holograms();
    const suites = all.filter(holo => holo.mode === 'suite').length;
    const shells = all.filter(holo => holo.mode === 'shell').length;
    const kinds = [suites ? `${suites} SUITE${suites === 1 ? '' : 'S'}` : '', shells ? `${shells} SHELL${shells === 1 ? '' : 'S'}` : ''].filter(Boolean).join(', ');
    const clashCount = H()?.clashes ? H().clashes(drawing).length : 0;
    card.querySelector('[data-hologram-count]').textContent = (all.length
      ? `${all.length} hologram${all.length === 1 ? '' : 's'}`
        + (kinds ? ` (${kinds})` : '')
        + ' \u2014 another drawing shown under this one, never edited here.'
      : 'No hologram. Bring in a .draft to show it here (an existing house, or a SUITE).')
      + (clashCount ? ` \u26a0 ${clashCount} window clash${clashCount === 1 ? '' : 'es'} on the shell walls.` : '');
    const list = card.querySelector('[data-hologram-list]');
    list.textContent = '';
    // THE THREE SWITCHES, once there is a hologram to switch.
    if (all.length) {
      const row = document.createElement('div');
      row.className = 'trace-row hologram-show';
      [['existing', 'EXISTING'], ['demo', 'DEMO'], ['new', 'NEW']].forEach(([key, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.dataset.hologramView = key;
        b.setAttribute('aria-pressed', hologramShow[key] ? 'true' : 'false');
        b.addEventListener('click', () => { setHologramShow(key, !hologramShow[key]); renderHologramList(); });
        row.appendChild(b);
      });
      list.appendChild(row);
      list.appendChild(hologramLayersBlock(all));
    }
    // ONE CARD PER FILE, A NUMBERED ROW PER COPY (Movie, 20 Oct: "can we do
    // 1 per file (and 1 color per file) and then a list within that of each
    // copy, with a number assigned and when they click it or scroll past it
    // it will light up and its' suite will also light up"). The card wears
    // the file's colour; a row lit is its hologram lit on the plan, and a
    // hologram picked on the plan lights its row.
    const files = new Map();
    all.forEach(holo => {
      const key = H().fileOf(holo);
      if (!files.has(key)) files.set(key, []);
      files.get(key).push(holo);
    });
    files.forEach((copies, key) => {
      const first = copies[0];
      const fileCard = document.createElement('div');
      fileCard.className = 'hologram-file';
      fileCard.dataset.hologramFileCard = key;
      const colour = H().colourOf(first, drawing);
      fileCard.style.setProperty('--holo-ink', colour.ink);
      const head = document.createElement('div');
      head.className = 'trace-row hologram-file-head';
      const swatch = document.createElement('span');
      swatch.dataset.hologramSwatch = colour.ink;
      const name = document.createElement('span');
      name.dataset.hologramName = '';
      // A SUITE FILE SAYS WHICH KIND IT IS, on its card (Movie, 20 Oct).
      const kind = window.DraftDrawingFormat.suiteKind(first.source?.suiteKind);
      name.textContent = kind ? `${suiteLabel(kind)} · ${first.name || first.id}`
        : isGenericHolo(first) ? `HOLOGRAM · ${first.name || first.id}` : (first.name || first.id);
      const count = document.createElement('span');
      count.dataset.hologramCopies = String(copies.length);
      count.textContent = copies.length === 1 ? '1 copy' : `${copies.length} copies`;
      // REFRESH IS THE FILE'S: every copy takes the newer one.
      const refresh = document.createElement('button');
      refresh.type = 'button';
      refresh.textContent = 'REFRESH';
      refresh.dataset.hologramRefresh = first.id;
      refresh.title = 'Pick the newer copy of its .draft; every copy of the same file takes it';
      refresh.addEventListener('click', () => { hologramRefreshing = first; hologramFile.multiple = false; hologramFile.click(); });
      // EDIT ON SHELF (Movie, 20 Oct: "they can also use that area to modify
      // the SUITES for the existing SHELL"): the file's own drawing put on a
      // new shelf here to change, then SAVE AS SUITE and REFRESH.
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'EDIT ON SHELF';
      edit.dataset.hologramEditShelf = first.id;
      edit.title = 'Put a copy of its drawing on a new BONEYARD shelf to change; SAVE SHELF, then REFRESH';
      edit.addEventListener('click', () => { closeHologramCards(); editOnShelf(first); });
      // ALIGN, THE FILE'S OWN (Movie, 28 Oct: "will need to be in each
      // hologram card actually"): every copy of this file slid so its site
      // plan's green registration mark sits on the drawing's -- whatever the
      // REGISTRATION box's type list says. Only a file with a site plan.
      const align = document.createElement('button');
      align.type = 'button';
      align.textContent = 'ALIGN';
      align.dataset.hologramAlign = key;
      align.title = 'Line this file\'s site plan green registration mark up on the drawing\'s';
      align.hidden = !window.DraftLotSizes?.siteOutlineOf(first.source?.outlines);
      align.addEventListener('click', () => { alignHolograms(holo => H().fileOf(holo) === key); renderHologramList(); });
      const off = document.createElement('button');
      off.type = 'button';
      off.textContent = copies.length === 1 ? 'DELETE' : 'DELETE ALL';
      off.dataset.hologramDeleteAll = key;
      off.title = 'Take every copy of this file off the plan, and its shelf; UNDO brings them back';
      off.addEventListener('click', async () => { await takeFileOff(key); renderHologramList(); });
      head.append(swatch, name, count, align, edit, refresh);
      fileCard.appendChild(head);
      const whereRow = hologramWhereRow(copies);
      whereRow.appendChild(off);
      fileCard.appendChild(whereRow);
      // ITS OWN HOLOGRAMS, ON AND OFF (Movie, 21 Oct: "a little button to
      // show a list of the HOLOGRAMS within a HOLOGRAM and a checkbox beside
      // all of them and allow the user to turn on and off the other
      // holograms within a file"; "also a button ... where ALL its attached
      // HOLOGRAMS can be NOT SHOWN / SHOWN"). Set on every copy of the file,
      // which share the one drawing.
      const inside = Array.isArray(first.source?.holograms) ? first.source.holograms : [];
      if (inside.length) {
        const offOf = holo => new Set((holo.hiddenInside || []).map(String));
        const setOff = next => {
          const edits = copies.map(holo => ({ item: holo, before: { ...holo } }));
          copies.forEach(holo => { if (next.size) holo.hiddenInside = [...next]; else delete holo.hiddenInside; });
          undoStack.push({ kind: 'props', edits });
          markDirty();
          paint();
          renderHologramList();
        };
        const off = offOf(first);
        const allOff = inside.every(child => off.has(String(child.id)));
        const insideRow = document.createElement('div');
        insideRow.className = 'trace-row hologram-inside-head';
        const open = hologramInsideOpen.has(key);
        const list = document.createElement('button');
        list.type = 'button';
        list.dataset.hologramInside = key;
        list.textContent = `INSIDE (${inside.length - [...off].filter(id => inside.some(c => String(c.id) === id)).length}/${inside.length}) ${open ? '\u25b4' : '\u25be'}`;
        list.title = 'The holograms inside this file: tick to show, untick to hide';
        list.setAttribute('aria-expanded', open ? 'true' : 'false');
        list.addEventListener('click', () => {
          if (hologramInsideOpen.has(key)) hologramInsideOpen.delete(key); else hologramInsideOpen.add(key);
          renderHologramList();
        });
        const every = document.createElement('button');
        every.type = 'button';
        every.dataset.hologramInsideAll = key;
        every.textContent = allOff ? 'SHOW ALL INSIDE' : 'HIDE ALL INSIDE';
        every.addEventListener('click', () => setOff(allOff ? new Set() : new Set(inside.map(c => String(c.id)))));
        insideRow.append(list, every);
        fileCard.appendChild(insideRow);
        if (open) {
          inside.forEach(child => {
            const r = document.createElement('label');
            r.className = 'trace-row hologram-inside';
            r.dataset.hologramInsideRow = String(child.id);
            const tick = document.createElement('input');
            tick.type = 'checkbox';
            tick.checked = !off.has(String(child.id));
            tick.addEventListener('change', () => {
              const next = offOf(first);
              if (tick.checked) next.delete(String(child.id)); else next.add(String(child.id));
              setOff(next);
            });
            const word = document.createElement('span');
            const kindOf = window.DraftDrawingFormat.suiteKind(child.source?.suiteKind);
            word.textContent = kindOf ? `${suiteLabel(kindOf)} \u00b7 ${child.name || child.id}` : (child.name || child.id);
            r.append(tick, word);
            fileCard.appendChild(r);
          });
        }
      }
      copies.forEach((holo, index) => {
      const row = document.createElement('div');
      row.className = 'trace-row hologram-copy';
      row.dataset.hologramRow = holo.id;
      const number = document.createElement('span');
      number.dataset.hologramNumber = String(index + 1);
      number.textContent = `#${index + 1}`;
      const lit = selection.some(entry => entry.type === 'hologram' && entry.item === holo);
      if (lit) row.dataset.lit = '';
      // ITS BUTTONS ONLY WHEN IT IS THE ONE PICKED -- or the only copy there
      // is, which has nothing to be picked from.
      const open = lit || all.length === 1 || (hologramOpenId === holo.id && !selection.some(e => e.type === 'hologram'));
      if (open) row.dataset.hologramOpen = '';
      // WHERE IT STANDS, on the line itself: its floor, and HIDDEN if so.
      const where = document.createElement('span');
      where.dataset.hologramWhere = '';
      where.textContent = [holo.mode === 'suite' || isGenericHolo(holo) ? suiteFloorName(holo)
        : holo.mode === 'shell' ? 'SHELL' : isSitePlanHolo(holo) ? 'SITE PLAN' : 'HOLOGRAM', holo.hidden ? 'HIDDEN' : '']
        .filter(Boolean).join(' \u00b7 ');
      // LIT BY A PASS OF THE POINTER (scrolling past it) and PICKED BY A
      // CLICK on the row, which is the same as picking it on the plan.
      row.addEventListener('mouseenter', () => { hologramHover = holo; paint(); });
      row.addEventListener('mouseleave', () => { if (hologramHover === holo) { hologramHover = null; paint(); } });
      row.addEventListener('click', event => {
        if (event.target.closest('button')) return;
        hologramOpenId = holo.id;
        setSelection([{ type: 'hologram', item: holo }]);
        paint();
      });
      const button = (label, key, title, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.dataset[key] = holo.id;
        if (title) b.title = title;
        // A PRESS KEEPS ITS BUTTONS OPEN, after a COPY has made it one of
        // several -- without picking it on the plan, which would glow it.
        b.addEventListener('click', event => {
          hologramOpenId = holo.id;
          onClick(event);
        });
        return b;
      };
      const suite = holo.mode === 'suite';
      // HOLOGRAM / SUITE (Movie, 18 Oct): a SUITE is drawn in the normal
      // colours and only ever moved, turned, mirrored, copied or deleted
      // here; its insides are its own .draft's. No DEMO on a suite.
      // AND A SHELL (jb, 27 Dec 2026): a whole building in the normal colours,
      // on its own heights and foundation. The one it is now is lit.
      const nowKind = suite ? 'suite' : holo.mode === 'shell' ? 'shell' : 'hologram';
      const modes = [
        ['hologram', 'HOLOGRAM', 'An existing building: its file\'s colour, its own heights, walls can be marked DEMO',
          'is a HOLOGRAM \u2014 in its file\'s colour, on its own heights.'],
        ['suite', 'SUITE', 'A unit inside this building: normal colours, this building\'s heights, its windows cut into the shell walls it lines up with',
          'is a SUITE \u2014 normal colours, moved and copied whole; edit it in its own file and REFRESH.'],
        ['shell', 'SHELL', 'A whole building: normal colours, its own heights and its own foundation in the ground',
          'is a SHELL \u2014 normal colours, on its own heights and foundation; edit it in its own file and REFRESH.'],
      ].map(([kind, label, title, says]) => {
        const b = button(label, 'hologramMode', title, () => {
          if (kind === nowKind) return;
          const before = { ...holo };
          if (kind === 'hologram') delete holo.mode; else holo.mode = kind;
          undoStack.push(foldSuiteRedim({ kind: 'props', edits: [{ item: holo, before }] }));
          markDirty();
          paint();
          sayOnStrip(`${hologramNoun(holo)} ${says}`);
          renderHologramList();
        });
        b.dataset.kind = kind;
        b.setAttribute('aria-pressed', kind === nowKind ? 'true' : 'false');
        return b;
      });
      const tools = document.createElement('div');
      tools.className = 'hologram-tools';
      row.append(number, where);
      if (open) row.append(tools);
      tools.append(...modes,
        button(holo.hidden ? 'SHOW' : 'HIDE', 'hologramShow', '', () => {
          hologramEdit(holo, { hidden: !holo.hidden });
          renderHologramList();
        }),
        ...(suite || holo.mode === 'shell' ? [] : [button(hologramDemoCount(holo) ? `DEMO (${hologramDemoCount(holo)})` : 'DEMO', 'hologramDemo',
          'Click its walls, doors, windows and fixtures to mark them coming out', () => {
            closeHologramCards();
            hologramPicking = holo;
            hologramPartMode = false;
            hologramPartStart = null;
            if (!hologramShow.demo) setHologramShow('demo', true);
            sayOnStrip(`Click ${hologramNoun(holo)}'s walls, doors, windows or fixtures to mark them DEMO \u2014 click again to keep one, Esc when done.`);
            paint();
          }),
        button('DEMO PART', 'hologramDemoPart', 'Click two points on one of its walls to cut that piece out', () => {
          closeHologramCards();
          hologramPicking = holo;
          hologramPartMode = true;
          hologramPartStart = null;
          if (!hologramShow.demo) setHologramShow('demo', true);
          sayOnStrip(`Click one end, then the other, of the piece of ${hologramNoun(holo)}'s wall coming out \u2014 click inside a piece to keep it, Esc when done.`);
          paint();
        })]),
        button('MOVE', 'hologramMove', 'Drag it; [ and ] turn it, F mirrors it, Esc leaves it', () => {
          closeHologramCards();
          traceMoving = { underlay: holo, from: null, before: null, hologram: true };
          sayOnStrip(traceMoveWord(traceMoving));
        }),
        // FLOOR and COPY floor to floor, on a SUITE -- and LEVEL to LEVEL,
        // the whole ladder, on a generic HOLOGRAM (isGenericHolo).
        ...(suite || isGenericHolo(holo) ? (() => {
          const generic = isGenericHolo(holo);
          const word = generic ? 'LEVEL' : 'FLOOR';
          const low = generic ? 'level' : 'floor';
          const floor = document.createElement('span');
          floor.dataset.hologramFloor = holo.id;
          floor.textContent = suiteFloorName(holo);
          return [floor,
            button(`${word} \u25b2`, 'hologramFloorUp', `Move it to the ${low} above, where it stands`, () => { moveSuiteFloor(holo, 1); renderHologramList(); }),
            button(`${word} \u25bc`, 'hologramFloorDown', `Move it to the ${low} below, where it stands`, () => { moveSuiteFloor(holo, -1); renderHologramList(); }),
            button('COPY \u25b2', 'hologramCopyUp', `Another of it on the ${low} above, lined up over this one`, () => { copySuiteFloor(holo, 1); renderHologramList(); }),
            button('COPY \u25bc', 'hologramCopyDown', `Another of it on the ${low} below, lined up under this one`, () => { copySuiteFloor(holo, -1); renderHologramList(); })];
        })() : []),
        button('\u27f2', 'hologramLeft', 'Turn a quarter to the left', () => { turnHologram(holo, -90); renderHologramList(); }),
        button('\u27f3', 'hologramRight', 'Turn a quarter to the right', () => { turnHologram(holo, 90); renderHologramList(); }),
        // MIRROR (Movie, 17 Oct, placing his suites): the same file turned
        // over across its own axis, so a handed suite is one file, not two.
        button('MIRROR', 'hologramMirror', 'Turn it over across its own axis (F while it is in hand)', () => {
          mirrorHologram(holo);
          renderHologramList();
        }),
        // COPY: another of the same file, in hand to place, the way BRING IN
        // arrives. One suite file, four suites. The copy shares the file's
        // text, so a REFRESH of either refreshes both.
        button('COPY', 'hologramCopy', 'Another of the same file, in hand to place', () => {
          const { demo, ...rest } = holo;
          // An id no hologram on this drawing has: a file brought in from
          // elsewhere may carry ids the counter here has never seen.
          let id = newDrawingItemId('hologram');
          while (holograms().some(h => h.id === id)) id = newDrawingItemId('hologram');
          const copy = { ...rest, id };
          addItem(drawing.holograms, copy);
          closeHologramCards();
          traceMoving = { underlay: copy, from: null, before: null, hologram: true };
          sayOnStrip(`A copy of ${hologramNoun(holo)} is in \u2014 ${traceMoveWord(traceMoving)}`);
          paint();
        }),
        button('DELETE', 'hologramDelete', '', () => {
          const at = drawing.holograms.indexOf(holo);
          if (at < 0) return;
          drawing.holograms.splice(at, 1);
          undoStack.push(foldSuiteRedim({ kind: 'remove-item', list: drawing.holograms, index: at, item: holo }));
          markDirty();
          paint();
          sayOnStrip(`${hologramNoun(holo)} is gone \u2014 UNDO brings it back.`);
          renderHologramList();
        }));
      fileCard.appendChild(row);
      });
      // THE LAST ROW OF EVERY FILE'S LIST IS A SLOT (jb, 10 Nov: "in the
      // #3 position can we put a slot that has a + ADD ANOTHER footprint
      // HOLOGRAM TO PLAN"): the next number, and a press puts one more copy
      // of the file on the plan -- no drag to place, it lands a step over
      // from the last copy, on the level being looked at, lit so its row's
      // buttons are open. UNDO takes it off.
      const slot = document.createElement('div');
      slot.className = 'trace-row hologram-copy hologram-add-slot';
      slot.dataset.hologramAddSlot = key;
      const next = document.createElement('span');
      next.dataset.hologramNext = String(copies.length + 1);
      next.textContent = `#${copies.length + 1}`;
      const add = document.createElement('button');
      add.type = 'button';
      add.dataset.hologramAdd = key;
      add.textContent = `+ ADD ANOTHER ${first.name || first.id} HOLOGRAM TO PLAN`;
      add.title = `One more ${first.name || first.id} on the plan, a step over from #${copies.length}, on the level you are looking at`;
      add.addEventListener('click', () => addAnotherHologram(copies));
      slot.append(next, add);
      fileCard.appendChild(slot);
      list.appendChild(fileCard);
    });
  }
  const readHologramFile = async file => {
    const F = window.DraftDrawingFormat;
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      sayOnStrip(`${file.name} is not a drawing this page can read.`);
      return null;
    }
    // A .draft SAVED WITH ITS UNDERLAY PICTURES PACKED IN (Movie, 25 Oct)
    // brings its drawing, not them: a hologram is kept whole inside this
    // drawing, and megabytes of someone else's tracing photos would ride in
    // every save.
    if (parsed && typeof parsed === 'object') delete parsed.underlayFiles;
    const check = F.checkEnvelope(parsed);
    if (!check.ok) {
      sayOnStrip(check.reason === 'version'
        ? `${file.name} was saved by a newer Draft than this page.`
        : `${file.name} is not a drawing this page can read.`);
      return null;
    }
    return suiteOnFloor(parsed);
  };
  hologramFile.addEventListener('change', () => {
    const picked = [...(hologramFile.files || [])];
    const file = picked[0];
    hologramFile.value = '';
    const refreshing = hologramRefreshing;
    hologramRefreshing = null;
    if (!file || !drawing) return;
    if (picked.length > 1 && !refreshing) { takeHologramFiles(picked); return; }
    takeHologramFile(file, refreshing);
  });
  // ── WHICH FILE IT IS ────────────────────────────────────────────────────
  //
  // jb, 18 Dec 2026: "in the hologram page can we show what the filename is
  // that the hologram is grabbing the saved shelf / suite draft file from".
  // Recorded when it comes in or is REFRESHED (fileName), or the shelf it was
  // dragged off (fromShelf). Not its folder: a browser hands a page the file
  // and its name, never the path it was picked from -- and jb: "if it can't
  // be automatically save (folder name) just leave that part out".
  const hologramWhereRow = copies => {
    const first = copies[0];
    const row = document.createElement('div');
    row.className = 'trace-row hologram-where';
    const file = document.createElement('span');
    file.dataset.hologramFileName = first.fileName || '';
    if (first.fileName) file.textContent = `FILE: ${first.fileName}`;
    else if (first.fromShelf) file.textContent = `FROM THE ${first.fromShelf} SHELF`;
    else {
      file.textContent = 'FILE NOT RECORDED \u2014 REFRESH from its .draft to record it';
      file.classList.add('hologram-where-unknown');
    }
    file.title = 'The .draft this hologram was brought in or last REFRESHED from';
    row.appendChild(file);
    return row;
  };
  // ── EVERY COPY OF ONE FILE OFF THE PLAN (jb, 24 Dec 2026) ──────────────
  // "delete all of one certain TYPE of hologram and take them all out of the
  // drawing" -- "so i can see that it is gone before i bring in another one".
  // DELETE ALL on the file's card, or on the question a shelf's X asks. Its
  // shelf goes with it (reshelveHolograms, model/16), but for one changed and
  // not saved, which is his work and stays. UNDO brings the lot back.
  const copiesOfFile = name => holograms().filter(h => H().fileOf(h) === name);
  const takeFileOff = async name => {
    const gone = copiesOfFile(name);
    if (!gone.length) return 0;
    const before = drawing.holograms.slice();
    const list = drawing.holograms;
    const shelved = Boolean(window.DraftHologramShelves?.linksNamed(holoShelves, name).length);
    for (let i = list.length - 1; i >= 0; i -= 1) if (gone.includes(list[i])) list.splice(i, 1);
    if (gone.includes(traceMoving?.underlay)) traceMoving = null;
    if (gone.includes(hologramHover)) hologramHover = null;
    setSelection(selection.filter(entry => !gone.includes(entry.item)));
    undoStack.push({ kind: 'node', undo: () => { list.splice(0, list.length, ...before); } });
    markDirty();
    paint();
    if (shelved) await reshelveHolograms(name);
    const kept = window.DraftHologramShelves?.shelvesLike?.(shelves(), name).length;
    sayOnStrip(`${name}: ${gone.length === 1 ? 'its 1 copy is' : `all ${gone.length} copies are`} off the plan${
      shelved && !kept ? ', and its shelf' : ''} \u2014 UNDO brings ${gone.length === 1 ? 'it' : 'them'} back.${
      shelved && kept ? ' A shelf by its name stays: it is your own, or has changes not saved.' : ''}`);
    return gone.length;
  };
  // ONE READER FOR BOTH DOORS: the HOLOGRAM section's BRING IN and the
  // UNDERLAY card's OPEN ANY FILE (13 Nov) hand their .draft here.
  async function takeHologramFile(file, refreshing) {
    const parsed = await readHologramFile(file);
    if (!parsed) return;
    const F = window.DraftDrawingFormat;
    const name = file.name.replace(/\.[^.]+$/, '');
    if (refreshing) {
      // A FOOTPRINT REFRESHES AS A FOOTPRINT, and a site plan placed by its
      // footprint is placed again by the footprint as it now stands.
      const boiled = siteFootprintFor(parsed, name, file.name);
      if (boiled) parsed = boiled.source;
      const bySite = siteByFootprint(parsed, { x: Number(refreshing.pivotX) || 0, z: Number(refreshing.pivotZ) || 0 });
      const [fresh] = F.holograms([{ ...refreshing, source: parsed }]);
      if (!fresh) return;
      // EVERY COPY OF THE SAME FILE TAKES THE NEWER ONE (Movie, 17 Oct:
      // "change as a block"): the copies are named for the file they came
      // from, so the name is what says they are one block. Each keeps where
      // it sits and what it has marked DEMO; one UNDO takes them all back.
      const copies = holograms().filter(h => h.name === refreshing.name);
      const shelved = Boolean(window.DraftHologramShelves?.linksNamed(holoShelves, refreshing.name).length);
      const edits = copies.map(h => {
        const before = { ...h };
        // ...and now says which file that was, the one just picked.
        Object.assign(h, { source: fresh.source, name, fileName: file.name }, bySite ? bySite.place : {});
        delete h.fromShelf;
        return { item: h, before };
      });
      undoStack.push(foldSuiteRedim({ kind: 'props', edits }));
      markDirty();
      paint();
      // AND ITS SHELF, if this plan gave it one (reshelveHolograms, model/16).
      if (shelved && await reshelveHolograms(name)) renderHologramList();
      sayOnStrip(copies.length > 1
        ? `${name} is refreshed on all ${copies.length} copies \u2014 each stays where it sat.`
        : `${name} is refreshed \u2014 it stays where it sat.`);
      return;
    }
    const older = copiesOfFile(name).length;
    const made = bringInHologram(parsed, name, { fileName: file.name });
    if (!made) { sayOnStrip(`${file.name} is not a drawing this page can read.`); return; }
    // ITS SHELF IS THE FILE JUST BROUGHT IN (jb, 24 Dec 2026: "when i ... want
    // to bring it it doesn't update it"): the copies deleted, the shelf still
    // held the older drawing. Made again, and the copy still in hand.
    if (made.holo.mode === 'suite' && await reshelveHolograms(name)) {
      const inHand = holograms().find(h => h.id === made.holo.id);
      if (inHand && !made.placedBySite) {
        traceMoving = { underlay: inHand, from: null, before: null, hologram: true };
        sayOnStrip(`${name} is in${made.registeredAt ? ' on the gold target' : ''} \u2014 ${traceMoveWord(traceMoving)}`);
        paint();
      }
    }
    if (older) sayOnStrip(`${name} is in. The ${older === 1 ? 'copy' : `${older} copies`} already here ${older === 1 ? 'keeps its' : 'keep their'} own drawing \u2014 REFRESH on the HOLOGRAM card puts the newest file in all of them.`);
  }
  // ── SEVERAL FILES AT ONCE (jb, 24 Dec 2026) ────────────────────────────
  //
  // "can we allow the user to bring in multiple holograms at a time by
  // pressing SHIFT or CTL when he is selecting his files". Every suite lands
  // on the gold target, so several would sit on top of each other: the first
  // lands where it would alone, each next one HOLOGRAM_ROW_GAP_FT to the
  // right of the one before. None is left in hand -- there is no saying
  // which -- so each is dragged from the row to its place. One UNDO takes
  // the lot back off. A file that cannot be read is named, the rest come in.
  const HOLOGRAM_ROW_GAP_FT = 4;
  const takeHologramFiles = async files => {
    const read = [], bad = [];
    for (const file of files) {
      const source = await readHologramFile(file);
      if (source) read.push({ file, source }); else bad.push(file.name);
    }
    if (!drawing) return;
    const mark = undoStack.length;
    const names = [], suites = [];
    let right = null;
    read.forEach(({ file, source }) => {
      const name = file.name.replace(/\.[^.]+$/, '');
      const made = bringInHologram(source, name, { fileName: file.name });
      if (!made) { bad.push(file.name); return; }
      const { holo } = made;
      names.push(name);
      if (holo.mode === 'suite' && !suites.includes(name)) suites.push(name);
      if (made.placedBySite) return;
      const xs = () => hologramCorners(holo).map(p => p.x).filter(Number.isFinite);
      const own = xs();
      if (right != null) holo.x += own.length ? right + HOLOGRAM_ROW_GAP_FT - Math.min(...own) : right - holo.x + ADD_ANOTHER_STEP_FT;
      right = own.length ? Math.max(...xs()) : holo.x;
    });
    traceMoving = null;
    foldUndo(mark);
    // Their shelves, as one brought in alone gets its own.
    for (const name of suites) await reshelveHolograms(name);
    paint();
    renderHologramList();
    const missed = bad.length ? ` Not a drawing this page can read: ${bad.join(', ')}.` : '';
    if (names.length) sayOnStrip(`${names.length} ${names.length === 1 ? 'hologram is' : 'holograms are'} in${names.length > 1 ? ', side by side' : ''}: ${names.join(', ')}. Drag each one where it belongs.${missed}`);
    else sayOnStrip(missed.trim());
  };
  // A PARSED FILE INTO A HOLOGRAM IN HAND -- the upload's own tail, shared
  // since 23 Oct with a shelf square dragged onto the plan. Null when the
  // file is not a drawing.
  // `from` is where it came from: { fileName } off a file, { fromShelf } off
  // a shelf square (see the FILE line on its card).
  // A BUILDING ON A SITE PLAN IS ITS FOOTPRINT (jb, 18 Dec 2026: "for when
  // the site plan loads the compiled plan we only need the outline ... very
  // simplified and easy to manipulate"). site-footprint.js boils a drawing
  // with floors down to its ground floor's outline and its lot; null when
  // this is not a site plan or the file has no floors to boil.
  const siteFootprintFor = (parsed, name, fileName) => {
    const SF = window.DraftSiteFootprint;
    if (!SF || drawing?.standalone !== 'site' || !SF.hasFloors(parsed)) return null;
    return SF.footprintSource(parsed, { name, fileName });
  };
  // AND THE SITE PLAN ON THE BUILDING, placed by that footprint (jb: "can
  // the compiled plan get rid of showing the outline but use the outline to
  // position itself properly"): the opposite of where the footprint stands in
  // the site plan, and the footprint switched off inside it. Null when this
  // drawing's footprint is not in it.
  const siteByFootprint = (parsed, pivot) => {
    const SF = window.DraftSiteFootprint;
    if (!SF || drawing?.standalone === 'site' || parsed?.standalone !== 'site') return null;
    const own = SF.ownFootprintIn(parsed, drawing);
    if (!own) return null;
    const hiddenInside = [String(own.id)];
    return { place: { ...SF.inverseOf(own, pivot), hiddenInside }, own };
  };
  const bringInHologram = (parsed, name, from = {}) => {
    const F = window.DraftDrawingFormat;
    const boiled = siteFootprintFor(parsed, name, from.fileName);
    if (boiled) parsed = boiled.source;
    const pivot = boiled ? boiled.pivot : hologramPivot(parsed);
    // A NEW FILE TAKES THE FIRST COLOUR NO FILE HERE HAS; the same file
    // brought in again is that file, and wears its colour.
    const sameFile = holograms().some(h => H()?.fileOf(h) === name);
    // A SUITE FILE COMES IN AS A SUITE (jb, 18 Dec 2026: "when i bring in a
    // new HOLOGRAM can the default for it be SUITE not HOLOGRAM (with the
    // black lines not the colored lines)"): a file saved as a RESIDENTIAL or
    // COMMERCIAL SUITE arrives drawn in the normal colours. A plain drawing --
    // an existing house brought in to mark DEMO on -- stays the blue
    // HOLOGRAM. Either way the card's SUITE / HOLOGRAM button changes it.
    // A BUILDING BROUGHT INTO A PLAN WITH NO WALLS OF ITS OWN IS A SHELL (jb,
    // 27 Dec 2026, the compiled plan): it has its own foundation and floors,
    // and nothing here for it to be "existing" beside.
    const has = (list, on) => (Array.isArray(list) ? list : []).some(w => w && (w.view || 'plan') === 'plan' && on(Number(w.levelId)));
    const isBuilding = has(parsed?.walls, id => id === 1) && has(parsed?.walls, id => id > 1)
      && !has(drawing?.walls, id => id >= 0);
    const asSuite = F.suiteKind(parsed?.suiteKind) ? { mode: 'suite' } : isBuilding ? { mode: 'shell' } : {};
    const [holo] = F.holograms([{ id: newDrawingItemId('hologram'), name, source: parsed, ...from, ...asSuite,
      x: 0, z: 0, angleDeg: 0, pivotX: pivot.x, pivotZ: pivot.z,
      ...(!sameFile && H()?.nextColour ? { colour: H().nextColour(drawing) } : {}) }]);
    if (!holo) return null;
    const bySite = siteByFootprint(parsed, pivot);
    if (bySite) {
      Object.assign(holo, bySite.place);
      if (!Array.isArray(drawing.holograms)) drawing.holograms = [];
      if (window.DraftWallTypes?.adoptDrawing) window.DraftWallTypes.adoptDrawing(holo.source);
      addItem(drawing.holograms, holo);
      traceAsk.hidden = true;
      sayOnStrip(`${name} is in, placed by ${bySite.own.name || 'this building'}'s footprint in it \u2014 the footprint is hidden here. REFRESH it after the site plan changes.`);
      paint();
      return { holo, registeredAt: null, placedBySite: true };
    }
    // ON THE FLOOR THE DRAFTER IS STANDING ON (Movie, 20 Oct: "can we load
    // them in the CURRENT PLAN LEVEL.. so if i'm in MAIN FLOOR PLAN - it
    // would align into that floor, or 2nd floor --- same thing"). Its lowest
    // floor goes on this one; on the BONEYARD, or with no room above for all
    // its floors, it stands where its own file has it.
    // A GENERIC HOLOGRAM (isGenericHolo) lands on ANY level stood on, the
    // SITE and the ROOF included; a suite on one of the house's floors.
    const here = boneyardActive ? -1 : shellLevelsOf(holo).findIndex(l => Number(l.id) === Number(activeLevelId()));
    const map = here >= 0 ? suiteMapFor(holo, here) : null;
    if (map && !sameMap(holo, map)) holo.levelMap = map;
    const registeredAt = suiteRegistration(holo);
    if (registeredAt) { holo.x = registeredAt.x; holo.z = registeredAt.z; }
    if (!Array.isArray(drawing.holograms)) drawing.holograms = [];
    // ITS FILE'S MADE WALL TYPES, so its walls draw their slices here too.
    if (window.DraftWallTypes?.adoptDrawing) window.DraftWallTypes.adoptDrawing(holo.source);
    addItem(drawing.holograms, holo);
    // ONE BROUGHT IN IS SEEN: the SUITES switch back on if it was OFF.
    if (suitesSeen === 'off') setSuitesSeen('full');
    // ── AND IT ARRIVES IN HAND ────────────────────────────────────────────
    //
    // Movie, 14 Oct: "i need a better way to place the hologram too".
    //
    // IT USED TO LAND WHERE ITS OWN FILE HAD IT and say so, which is right
    // about the arithmetic and wrong about the job: the two drawings were set
    // up on different days, so "where its own file has it" is almost never
    // where it belongs on this one. The drafter then had to go and find the
    // card, open it, and press MOVE before they could put it anywhere.
    //
    // SO THE PRESS THAT BRINGS IT IN IS THE PRESS THAT PLACES IT. The same
    // MOVE the card arms, armed here: drag it where it belongs, [ and ] turn
    // it, Esc to leave it where the file had it. The card is still the way
    // back to it later.
    traceAsk.hidden = true;
    // A SUITE COMES IN ON THE REGISTRATION POSITION (see suiteRegistration),
    // still in hand, so the drag starts from there; Esc leaves it on it.
    traceMoving = { underlay: holo, from: null, before: null, hologram: true };
    sayOnStrip(`${name} is in${registeredAt ? ' on the gold target' : ''} \u2014 ${traceMoveWord(traceMoving)}`);
    paint();
    return { holo, registeredAt };
  };
  // The card's BRING IN .DRAFT, and + ADD SHELF beside the shelf squares.
  function pickHologramFiles() {
    closeHologramCards();
    hologramRefreshing = null;
    hologramFile.multiple = true;
    hologramFile.click();
  }
  hologramAsk?.querySelector('[data-hologram-ask-upload]')?.addEventListener('click', pickHologramFiles);
  // ── MARKING DEMO ON THE PLAN ─────────────────────────────────────────────
  //
  // While a hologram is being marked, a press on the plan finds the thing of
  // its under the cursor -- a door or window first, then a fixture, then the
  // wall -- and flips it in or out of DEMO. One UNDO each. Esc stops.
  let hologramPicking = null;
  const hologramDemoCount = holo => window.DraftDrawingFormat.HOLOGRAM_DEMO_KINDS
    .reduce((n, kind) => n + (holo.demo?.[kind]?.length || 0), holo.demo?.pieces?.length || 0);
  // DEMO PART: two clicks on one hologram wall cut out the run between them.
  // A click inside a run already cut puts it back. Feet along the wall from
  // its start, to the inch.
  const hologramWallAt = (holo, world) => {
    const F = window.DraftDrawingFormat;
    const local = F.hologramLocal(holo, world);
    const viewId = activeViewId();
    const source = holo.source || {};
    const shapes = hologramShapes(holo, { walls: source.walls || [], fenestrations: [], fixtures: [] },
      activeLevelId(), HOLOGRAM_VIEWS.has(viewId) ? viewId : 'plan');
    const slack = 6 / view.scale;
    let best = null;
    shapes.forEach(shape => {
      const [a, b] = shape.line;
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
      if (!(len > 0)) return;
      const t = Math.max(0, Math.min(1, ((local.x - a.x) * dx + (local.z - a.z) * dz) / (len * len)));
      const off = Math.hypot(local.x - a.x - t * dx, local.z - a.z - t * dz);
      if (off <= shape.reach + slack && (!best || off < best.off)) {
        best = { wallId: shape.id, along: Math.round(t * len * 12) / 12, len, off };
      }
    });
    return best;
  };
  const hologramPartPress = (holo, world) => {
    const hit = hologramWallAt(holo, world);
    if (!hit) { sayOnStrip(`No wall of ${hologramNoun(holo)}'s there \u2014 Esc when done.`); return; }
    const pieces = holo.demo?.pieces || [];
    const inside = pieces.findIndex(p => p.wallId === hit.wallId && hit.along > p.from && hit.along < p.to);
    const withPieces = next => {
      const demo = { ...(holo.demo || {}) };
      if (next.length) demo.pieces = next; else delete demo.pieces;
      return Object.keys(demo).length ? demo : undefined;
    };
    if (!hologramPartStart && inside >= 0) {
      hologramEdit(holo, { demo: withPieces(pieces.filter((p, i) => i !== inside)) },
        'That piece of wall stays \u2014 Esc when done.');
      return;
    }
    if (!hologramPartStart || hologramPartStart.wallId !== hit.wallId) {
      hologramPartStart = { wallId: hit.wallId, along: hit.along, at: world };
      sayOnStrip('Now click the other end of the piece coming out \u2014 on the same wall.');
      paint();
      return;
    }
    const from = Math.min(hologramPartStart.along, hit.along);
    const to = Math.max(hologramPartStart.along, hit.along);
    hologramPartStart = null;
    if (!(to - from > 1e-6)) { sayOnStrip('Click the other end of the piece, not the same spot.'); paint(); return; }
    const F = window.DraftFormatters || {};
    const size = F.formatArchitecturalInches ? F.formatArchitecturalInches((to - from) * 12) : `${(to - from).toFixed(2)}'`;
    hologramEdit(holo, { demo: withPieces([...pieces, { wallId: hit.wallId, from, to }]) },
      `${size} of wall is DEMO \u2014 click another, or Esc when done.`);
  };
  function setHologramShow(key, on) {
    hologramShow[key] = on;
    try { localStorage.setItem(HOLOGRAM_SHOW_KEY, JSON.stringify(hologramShow)); } catch { /* this tab only */ }
    paint();
  }
  const hologramPick = (holo, world) => {
    const F = window.DraftDrawingFormat;
    const local = F.hologramLocal(holo, world);
    const source = holo.source || {};
    const all = { walls: source.walls || [], fenestrations: source.fenestrations || [],
      fixtures: source.fixtures || [] };
    const viewId = activeViewId();
    const shapes = hologramShapes(holo, all, activeLevelId(), HOLOGRAM_VIEWS.has(viewId) ? viewId : 'plan');
    const slack = 6 / view.scale;
    const toSegment = (p, a, b) => {
      const dx = b.x - a.x, dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
    };
    const inside = (p, pts) => pts.reduce((hit, a, i) => {
      const b = pts[(i + 1) % pts.length];
      return ((a.z > p.z) !== (b.z > p.z)) && (p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) ? !hit : hit;
    }, false);
    const hits = shape => (shape.line
      ? toSegment(local, shape.line[0], shape.line[1]) <= shape.reach + slack
      : inside(local, shape.corners));
    return ['fenestrations', 'fixtures', 'walls']
      .map(kind => shapes.find(shape => shape.kind === kind && hits(shape)))
      .find(Boolean) || null;
  };
  const NOUN = { walls: 'wall', fenestrations: 'door or window', fixtures: 'fixture' };
  const toggleHologramDemo = (holo, shape) => {
    const demo = Object.fromEntries(Object.entries(holo.demo || {}).map(([k, v]) => [k, [...v]]));
    const list = demo[shape.kind] || [];
    const at = list.indexOf(shape.id);
    if (at >= 0) list.splice(at, 1); else list.push(shape.id);
    if (list.length) demo[shape.kind] = list; else delete demo[shape.kind];
    hologramEdit(holo, { demo: Object.keys(demo).length ? demo : undefined },
      at >= 0 ? `That ${NOUN[shape.kind]} stays \u2014 Esc when done.`
        : `That ${NOUN[shape.kind]} is DEMO \u2014 dashed, and out of the existing plan. Esc when done.`);
  };
  let swallowPickClick = false;
  window.addEventListener('pointerdown', event => {
    if (!hologramPicking || event.target !== canvas || event.button !== 0) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    swallowPickClick = true;
    const holo = hologramPicking;
    if (!holograms().includes(holo)) { hologramPicking = null; return; }
    if (hologramPartMode) { hologramPartPress(holo, tracePoint(event)); return; }
    const shape = hologramPick(holo, tracePoint(event));
    if (shape) toggleHologramDemo(holo, shape);
    else sayOnStrip(`Nothing of ${hologramNoun(holo)}'s there on this level \u2014 Esc when done.`);
  }, true);
  window.addEventListener('click', event => {
    if (!swallowPickClick) return;
    swallowPickClick = false;
    if (event.target === canvas) { event.stopImmediatePropagation(); event.preventDefault(); }
  }, true);
  window.addEventListener('keydown', event => {
    if (!hologramPicking || event.key !== 'Escape') return;
    event.stopImmediatePropagation();
    hologramPicking = null;
    hologramPartMode = false;
    hologramPartStart = null;
    sayOnStrip('');
    paint();
  }, true);

  // THE WASHROOM IN HAND: [ and ] turn it a quarter, F mirrors it, Esc
  // puts it down. Not while a field has the keys. THE KITCHEN IN HAND takes
  // F and Esc the same way -- the corner it is pressed into sets its turn.
  window.addEventListener('keydown', event => {
    if (activeTool !== 'fixture' || (!washroomPreset && !kitchenPreset)) return;
    if (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
    const turn = { BracketLeft: -90, BracketRight: 90 }[event.code];
    // WC 1 / WC 2 IN A CORNER: TAB a 6" longer room and wider vanity (jb,
    // 5 Dec 2026), SHIFT+TAB back; the corner sets which way it faces.
    if (event.key === 'Tab' && washroomPreset && washroomIsCorner()) {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      stepWashroomVanity(event.shiftKey ? -1 : 1);
    } else if (turn && washroomPreset) washroomTurn = ((washroomTurn + turn) % 360 + 360) % 360;
    else if (turn && kitchenPreset) kitchenTurn = ((kitchenTurn + turn) % 360 + 360) % 360;
    else if (event.code === 'KeyF' && washroomPreset) washroomFlip = !washroomFlip;
    else if (event.code === 'KeyF') kitchenFlip = !kitchenFlip;
    else if (event.key === 'Escape') { washroomPreset = null; kitchenPreset = null; syncFixturePanel(); }
    else return;
    event.stopImmediatePropagation();
    event.preventDefault();
    paint();
  }, true);

  // TURNING WHILE IT IS IN HAND: [ and ] like the neighborhood program, and
  // F turns it over, the way F mirrors a washroom in hand.
  window.addEventListener('keydown', event => {
    // By CODE, not key: Shift turns [ into { on the keyboards this is used on.
    const turn = { BracketLeft: -1, BracketRight: 1 }[event.code];
    const mirror = event.code === 'KeyF';
    if (!traceMoving?.hologram || (!turn && !mirror)) return;
    if (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (mirror) { mirrorHologram(traceMoving.underlay); return; }
    const step = (event.shiftKey ? 1 : 15) * turn;
    turnHologram(traceMoving.underlay, step);
  }, true);
  // THE DRAG. Registered on the window in the capture phase so it runs ahead
  // of every tool's own press, and only while a MOVE is armed.
  const endTraceMove = commit => {
    const m = traceMoving;
    traceMoving = null;
    if (!m) return;
    // A SHELF SQUARE'S SUITE: the drop IS its arrival, so there is no move
    // step over the add -- one UNDO takes it off again -- and an Esc takes
    // it straight back off the sheet rather than leaving it where the drag
    // began.
    if (m.shelfDrop) {
      if (!commit) {
        const at = (drawing?.holograms || []).indexOf(m.underlay);
        if (at >= 0) drawing.holograms.splice(at, 1);
        const top = undoStack[undoStack.length - 1];
        if (top?.kind === 'add-item' && top.item === m.underlay) undoRedim(undoStack.pop());
        markDirty();
      } else {
        const top = undoStack[undoStack.length - 1];
        if (top?.item === m.underlay) foldSuiteRedim(top);
      }
      sayOnStrip(commit ? `${hologramNoun(m.underlay)} is down \u2014 UNDO takes it off; its card has MOVE, turn and MIRROR.` : '');
      paint();
      return;
    }
    if (m.before && !commit) Object.assign(m.underlay, m.before);
    if (m.before && !commit) (m.riders || []).forEach(r => Object.assign(r.item, r.before));
    if (m.before && commit && (m.before.x !== m.underlay.x || m.before.z !== m.underlay.z)) {
      // THE RIDERS GO INTO THE SAME STEP: one UNDO puts the assembly back.
      undoStack.push(foldSuiteRedim({ kind: 'props', edits: [{ item: m.underlay, before: m.before },
        ...(m.riders || []).map(r => ({ item: r.item, before: r.before }))] }));
      markDirty();
    }
    sayOnStrip('');
    paint();
  };
  // WHAT THE STRIP SAYS WHILE SOMETHING IS IN HAND. One sentence, said when
  // the mode is armed and again whenever a click leaves it armed -- a mode a
  // drafter cannot see is a mode they will assume is over.
  const traceMoveWord = m => (m?.hologram
    ? `Drag ${hologramNoun(m.underlay)} to where it belongs \u2014 [ and ] turn it, F mirrors it, Esc to leave it.`
    : 'Drag the picture to where it belongs \u2014 Esc to leave it.')
    + (squaring() ? ' The T-SQUARE holds the move to one axis.' : '');
  const tracePoint = event => {
    const r = canvas.getBoundingClientRect();
    return toWorld(event.clientX - r.left, event.clientY - r.top);
  };
  // WHERE THE HAND'S RUN ENDS under the lit instruments: squared first, then
  // on the foot (no floor on the length -- see the pointermove below).
  const traceMovedPoint = (from, at) => {
    const squaredAt = squareTo(from, at);
    return onTheFoot_if() ? onTheFoot(from, squaredAt, 0) : squaredAt;
  };
  // A PRESS ON A SUITE'S END LINE PICKS THE SUITE UP (Movie, 25 Oct: "so a
  // user can see them easily and grab onto the line directly easily"), with
  // SELECT up -- a drawing tool keeps its press. The listener just below
  // then starts the drag from this same press; a press that moves nothing
  // puts it straight back down.
  const SUITE_LINE_GRAB_PX = 7;
  const suiteLineAt = event => {
    if (!H()?.suiteEndLines || !drawing) return null;
    const r = canvas.getBoundingClientRect();
    const p = { x: event.clientX - r.left, y: event.clientY - r.top };
    let best = null;
    holograms().filter(holo => !holoOut(holo)).forEach(holo => H().suiteEndLines(holo, activeLevelId()).forEach(L => {
      const a = toS(L.ea), b = toS(L.eb);
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
      if (d <= SUITE_LINE_GRAB_PX && (!best || d < best.d)) best = { d, holo };
    }));
    return best?.holo || null;
  };
  // THE CORNER A PRESS WOULD TAKE, cyan under SELECT before any press: a
  // repaint only when the corner under the hand changes.
  let suiteHoverKey = '';
  canvas.addEventListener('pointermove', event => {
    // Armed from the card's MOVE with nothing pressed yet: that suite's
    // corners only. Otherwise under SELECT: any suite's. Read from the
    // event itself -- this may run before the page's own cursor has moved.
    const armed = traceMoving?.hologram && !traceMoving.from;
    if (traceMoving ? !armed : activeTool !== RESTING_TOOL) return;
    const at = tracePoint(event);
    // A SELECTED FLIGHT'S CORNER rings cyan the same way (stairCornerAt).
    const g = armed ? suiteGrabAt(traceMoving.underlay, at)
      : holograms().filter(h => !holoOut(h)).map(h => suiteGrabAt(h, at)).find(Boolean)
        || selection.filter(e => e.type === 'stair').map(e => stairCornerAt(e.item, at)).find(Boolean)
        // A picked note's pointer end the same.
        || (pickedNotePartAt(at) === 'tip' ? pickedPointerNote().anchor : null);
    const key = g ? `${g.x},${g.z}` : '';
    if (key !== suiteHoverKey) { suiteHoverKey = key; requestAnimationFrame(() => paint()); }
  });
  window.addEventListener('pointerdown', event => {
    if (traceMoving || event.target !== canvas || event.button !== 0) return;
    if (activeTool !== RESTING_TOOL) return;
    // MOVE WITH SEVERAL THINGS PICKED takes them all (model/09 moveGrabAt):
    // this drag would carry the one suite off and leave the rest behind.
    if (moveState?.on && selection.length > 1) return;
    const at = tracePoint(event);
    const holo = suiteLineAt(event) || holograms().filter(h => !holoOut(h)).find(h => suiteGrabAt(h, at));
    if (!holo) return;
    traceMoving = { underlay: holo, from: null, before: null, hologram: true, grabbed: true };
    sayOnStrip(traceMoveWord(traceMoving));
  }, true);
  // A SUITE IS HELD BY ITS CORNER (Movie, 26 Oct, the grab rule: "whole-
  // thing drags grab the nearest own corner within reach"): a press within
  // a node's reach of one of its four corners takes that corner exactly,
  // cyan under the hand before the press; the corner then lands exactly on
  // a house node or face corner it is brought to (suitePointLock), before
  // the end lines and the shell are asked -- a point beats a line. A press
  // away from the corners holds the suite loosely, as before.
  // BY THE END OF ITS COLOURED LINE since 26 Dec 2026, not the corner itself
  // (suiteLineTips): anywhere in the tip's ring takes it, and the corner that
  // tip belongs to is what lands on the house.
  const SUITE_TIP_GRAB_PX = 9;
  const suiteGrabAt = (holo, at) => {
    if (!holo || !at) return null;
    const r = Math.max(reachFt(NODE_REACH), SUITE_TIP_GRAB_PX / view.scale);
    let best = null;
    suiteLineTips(holo).forEach(t => {
      const d = Math.hypot(t.point.x - at.x, t.point.z - at.z);
      if (d <= r && (!best || d < best.d)) best = { d, p: { x: t.point.x, z: t.point.z, corner: t.corner } };
    });
    return best ? best.p : null;
  };
  // THE CORNER IN HAND ON A HOUSE NODE OR FACE CORNER, `{ dx, dz, lit }`, or
  // null. The house's points only: suite meets suite by the end lines.
  const suitePointLock = m => {
    if (!m.grab || !snapLive()) return null;
    const own = m.grab.corner || m.grab;
    const at = { x: own.x + (m.underlay.x - m.before.x), z: own.z + (m.underlay.z - m.before.z) };
    m.magnet ||= { nodes: nodeEnds({ faces: false }), corners: actLikeNodes(), segs: [] };
    const hit = pointCatch(at, m.magnet);
    return hit ? { dx: hit.land.x - at.x, dz: hit.land.z - at.z, lit: hit } : null;
  };
  window.addEventListener('pointerdown', event => {
    if (!traceMoving || event.target !== canvas || event.button !== 0) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    traceMoving.from = tracePoint(event);
    // A PICTURE IS HELD BY THE POINT PRESSED ON IT (Movie, 26 Oct: the
    // REGISTRATION TARGET a node "so i can position the property site plan
    // properly"): that point lands exactly on a node it is brought to.
    traceMoving.grab = traceMoving.hologram ? suiteGrabAt(traceMoving.underlay, traceMoving.from)
      : { x: traceMoving.from.x, z: traceMoving.from.z };
    if (traceMoving.grab) traceMoving.from = { ...traceMoving.from, x: traceMoving.grab.x, z: traceMoving.grab.z };
    traceMoving.magnet = null;
    // A WHOLE COPY, because UNDO's 'props' step restores the record to exactly
    // its copy and drops any key the copy lacks -- an { x, z } here undid a
    // MOVE by deleting the picture's id, level and kind with it.
    traceMoving.before = { ...traceMoving.underlay };
    // ITS ASSEMBLY RIDES (jb, 11 Nov 2026: Y'd holograms "stick together
    // when i move them"): the other holograms of a FIXED assembly this one
    // is in go by the same delta, with their own copies for UNDO.
    traceMoving.riders = hologramRiders(traceMoving.underlay);
  }, true);
  const hologramRiders = holo => {
    const owner = holo ? groupOf({ type: 'hologram', item: holo }) : null;
    if (!owner || owner.fixed !== true) return [];
    return itemsOfGroup(owner).filter(e => e.type === 'hologram' && e.item !== holo)
      .map(e => {
        e.item.x = Number(e.item.x) || 0; e.item.z = Number(e.item.z) || 0;
        return { item: e.item, before: { ...e.item } };
      });
  };
  window.addEventListener('pointermove', event => {
    const m = traceMoving;
    if (!m || !m.from) return;
    event.stopImmediatePropagation();
    const at = tracePoint(event);
    // THE MOVE READS THE SAME INSTRUMENTS AS A DRAWN RUN (Movie, 19 Oct:
    // "when i MOVE the hologram --- when the T SQUARE is engaged it should
    // only move in 90's from its original position"). The drag is a run from
    // the press to the hand: the T-SQUARE holds it to one axis, so the thing
    // in hand goes straight across or straight up from where it stood, and
    // the FOOT LIGHT lands that run on the whole foot -- squareTo then
    // onTheFoot, drawPoint's own order, with no floor on the length, because
    // a nudge of four inches with the light lit should round back to where it
    // started (model-html-point-drag-instruments has the same rule for a
    // dragged corner). TOY lights both, as it does for everything else.
    const to = traceMovedPoint(m.from, at);
    m.underlay.x = m.before.x + (to.x - m.from.x);
    m.underlay.z = m.before.z + (to.z - m.from.z);
    // A SUITE SNAPS ONTO THE SHELL (Movie, 18 Oct: "when they go close to
    // lining them up it snaps to make it easy for them"): within 3" of a
    // shell wall's faces lining up with its own (the one snapping rule,
    // reachFt('suite'), Movie 26 Oct: "both at 3""), it slides the rest.
    // ITS END LINES MEET THE NEXT SUITE'S (Movie, 25 Oct, the rings
    // replaced by a line on each end: "should line up to become one line").
    // Across the lines only: along them the suite stays free to jog in or
    // out, which the shell wall's snap just below settles -- "lock into the
    // ext wall to ext wall (to show the windows and doors)".
    m.pointLock = suitePointLock(m);
    if (m.pointLock) {
      const held = squaredAxis(m.from, at);
      m.underlay.x += held === 'x' ? 0 : m.pointLock.dx;
      m.underlay.z += held === 'z' ? 0 : m.pointLock.dz;
    }
    m.lineLock = null;
    if (m.hologram && !m.pointLock && H()?.suiteLineSnap) {
      const lock = H().suiteLineSnap(m.underlay, holograms().filter(o => o !== m.underlay && !holoOut(o)),
        activeLevelId(), suiteLineReachFt());
      if (lock) {
        const held = squaredAxis(m.from, at);
        m.underlay.x += held === 'x' ? 0 : lock.dx;
        m.underlay.z += held === 'z' ? 0 : lock.dz;
        m.lineLock = lock;
      }
    }
    if (m.hologram && m.underlay.mode === 'suite' && !m.pointLock && H()?.suiteSnap) {
      const slide = H().suiteSnap(drawing, m.underlay, activeLevelId(), reachFt('suite'));
      // A LINE THAT HAS IT KEEPS IT: the shell's slide is taken along the
      // line only, never back across what the line just lined up.
      if (m.lineLock) {
        const n = m.lineLock.mine.n;
        const across = slide.x * n.x + slide.z * n.z;
        slide.x -= n.x * across;
        slide.z -= n.z * across;
      }
      // AND NOT OFF THE SQUARE: with the T-SQUARE down the slide may only
      // take the suite further along the axis the hand is moving on. A slide
      // on the held axis would be the snap moving what the square forbade.
      const held = squaredAxis(m.from, at);
      m.underlay.x += held === 'x' ? 0 : slide.x;
      m.underlay.z += held === 'z' ? 0 : slide.z;
    }
    // A BLUE HOLOGRAM NEVER SNAPS -- only a SUITE does -- so where a suite
    // would have caught, the strip says how to make it one (Movie, 18 Oct:
    // "the suite wall isn't SNAPPING or GLOWING to show they line up ... and
    // the window holes too").
    if (m.hologram && m.underlay.mode !== 'suite' && H()?.suiteNear
      && H().suiteNear(drawing, { ...m.underlay, mode: 'suite' }, activeLevelId(), reachFt('suite')).length) {
      sayOnStrip('This hologram is blue, so it does not snap. Set it to SUITE on the HOLOGRAM card: it snaps, its lined-up walls glow, and its windows cut the shell wall.');
    }
    // THE ASSEMBLY'S OTHER HOLOGRAMS LAND WHERE THE SNAPS LEFT THIS ONE.
    (m.riders || []).forEach(r => {
      r.item.x = r.before.x + (m.underlay.x - m.before.x);
      r.item.z = r.before.z + (m.underlay.z - m.before.z);
    });
    // ONE PAINT A FRAME (Movie, 26 Oct, his 22-suite file: the drag fell
    // behind the hand). A mouse sends more moves than the screen shows; each
    // move above has already put the suite where it goes, and the next frame
    // paints wherever the last one left it.
    if (!traceMovePaint) traceMovePaint = requestAnimationFrame(() => { traceMovePaint = 0; paint(); });
  }, true);
  let traceMovePaint = 0;
  // The click the browser sends after the drag is the drag's own, not a
  // press for whatever tool is up -- swallowed once.
  let swallowTraceClick = false;
  // ── A CLICK IS NOT A MOVE, AND MUST NOT END ONE ──────────────────────
  //
  // Movie, 14 Oct: "i need a better way to place the hologram too. and 'MOVE'
  // it later, doesn't seem to be able to move."
  //
  // MEASURED, THREE WAYS. MOVE then drag works; MOVE with a tool armed works;
  // MOVE, a CLICK, then a drag does nothing at all -- and that is the one a
  // drafter actually does, because a press-and-release on the spot is how
  // anyone checks that a mode took. The press armed the drag, the release
  // ended it having moved nothing, and the mode was over before the real drag
  // started. Nothing said so: the strip had already been cleared.
  //
  // SO A RELEASE THAT MOVED NOTHING PUTS THE DRAG DOWN AND KEEPS THE MODE.
  // Only a release that actually moved the thing commits and finishes; Escape
  // still leaves, as it always did, and the strip says so again.
  const TRACE_MOVE_MIN_FT = 0.01;
  window.addEventListener('pointerup', event => {
    if (!traceMoving || !traceMoving.from) return;
    event.stopImmediatePropagation();
    swallowTraceClick = true;
    const m = traceMoving;
    const moved = m.before && (Math.abs(m.underlay.x - m.before.x) > TRACE_MOVE_MIN_FT
      || Math.abs(m.underlay.z - m.before.z) > TRACE_MOVE_MIN_FT);
    if (moved) { endTraceMove(true); return; }
    if (m.grabbed) { endTraceMove(false); return; }
    m.from = null;
    m.before = null;
    m.grab = null;
    m.pointLock = null;
    sayOnStrip(traceMoveWord(m));
  }, true);
  window.addEventListener('click', event => {
    if (!swallowTraceClick) return;
    swallowTraceClick = false;
    if (event.target === canvas) { event.stopImmediatePropagation(); event.preventDefault(); }
  }, true);
  window.addEventListener('keydown', event => {
    if (traceMoving && event.key === 'Escape') {
      event.stopImmediatePropagation();
      endTraceMove(false);
    }
  }, true);

  // Closed through paint(), which is what shows UNDO again once no card is up.
  traceAsk.querySelector('[data-trace-later]').addEventListener('click', () => { closeUnderlayCard(); paint(); });
  // HIDE PHOTOS (13 Nov): what the second press on the old PHOTO chip did.
  traceAsk.querySelector('[data-trace-off]').addEventListener('click', () => { closeUnderlayCard(); setTraceOn(false); });
  traceAsk.querySelector('[data-trace-upload]').addEventListener('click', () => {
    closeUnderlayCard();
    traceFile.click();
  });
  traceFile.addEventListener('change', () => {
    const file = traceFile.files && traceFile.files[0];
    traceFile.value = '';
    traceDropAt = null;
    if (file) inspectTraceFile(file);
  });
  // ── A FILE DROPPED ON THE SHEET (Movie, 23 Oct) ───────────────────────
  //
  // "if a user is in their file with pdfs or image and want to DRAG and DROP
  // on onto the model space area, can we allow them to bring it in as a
  // background image/pdf?" The drop is the picker's press: the file the hand
  // lets go of over the sheet goes to inspectTraceFile, which asks the scale
  // and inserts it under the level the way BRING IN does -- and it lands
  // centred where it was let go (traceDropAt), not where the view happens to
  // be looking. A PDF, a photo, a DXF (the picker's own kinds); anything
  // else, the strip says what the sheet takes.
  //
  // THE WHOLE WINDOW REFUSES THE BROWSER'S OWN DROP: left to itself a
  // browser opens a dropped file in place of the page, and a file let go an
  // inch off the sheet, on a panel, would throw the drawing away.
  const DROP_FILE_KINDS = /\.(pdf|png|jpe?g|webp|gif|bmp|dxf|dwg)$/i;
  const dropCarriesFiles = event => Array.from(event.dataTransfer?.types || []).includes('Files');
  const overSheet = event => event.target === canvas && !!drawing;
  window.addEventListener('dragover', event => {
    if (!dropCarriesFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = overSheet(event) ? 'copy' : 'none';
    canvas.classList.toggle('drop-here', overSheet(event));
  });
  window.addEventListener('dragleave', event => {
    if (event.target === canvas) canvas.classList.remove('drop-here');
  });
  window.addEventListener('drop', event => {
    if (!dropCarriesFiles(event)) return;
    event.preventDefault();
    canvas.classList.remove('drop-here');
    if (!overSheet(event)) return;
    const files = Array.from(event.dataTransfer.files || []);
    const file = files.find(f => DROP_FILE_KINDS.test(f.name) || /^(image\/|application\/pdf$)/.test(f.type));
    if (!file) {
      sayOnStrip('The sheet takes a PDF, a photo (PNG, JPG, WEBP, GIF, BMP) or a DXF to trace over; a .draft comes in through OPEN or BRING IN.');
      return;
    }
    traceDropAt = tracePoint(event);
    inspectTraceFile(file);
    if (files.length > 1) sayOnStrip(`${file.name} first \u2014 one file at a time.`);
  });
  tq('[data-trace-cancel]').addEventListener('click', closeTraceCard);
  tq('[data-trace-other]').addEventListener('click', () => traceFile.click());
  // The converter is one page over and comes back through ?trace=handoff, so
  // the drawing is asked about first like any other way off the page.
  tq('[data-trace-dxf-page]').addEventListener('click', () => { closeTraceCard(); goToDxfPage(); });
  tq('[data-trace-go]').addEventListener('click', () => { insertTrace(); });
  tq('[data-trace-editable]').addEventListener('click', () => {
    if (traceScan?.kind === 'dxf') insertTraceDxfEditable(traceScan);
  });
  tq('[data-trace-prev]').addEventListener('click', () => turnTracePage(-1));
  tq('[data-trace-next]').addEventListener('click', () => turnTracePage(1));
  tq('[data-trace-scale]').addEventListener('input', event => {
    if (!traceScan) return;
    const typed = event.target.value.trim();
    const parsed = typed ? window.DraftPdfScan.parseScaleEntry(typed) : null;
    traceScan.selectedScale = parsed;
    tq('[data-trace-scale-error]').textContent = typed && !parsed
      ? 'Use a scale like 1/4" = 1\'-0" or 1:100.' : '';
    tq('[data-trace-width-row]').hidden = traceHasScale();
  });
  tq('[data-trace-width]').addEventListener('input', () => { tq('[data-trace-width-error]').textContent = ''; });
  tq('[data-trace-calibrate]').addEventListener('click', () => {
    if (!traceScan) return;
    traceCalOn = !traceCalOn;
    traceScan.calMarks = [];
    tq('[data-trace-cal-error]').textContent = '';
    showTraceCard();
  });
  // CALIBRATE's marks go on the preview itself: a third click starts over.
  tq('[data-trace-preview]').addEventListener('click', event => {
    if (!traceScan || !traceCalOn) return;
    const box = event.currentTarget.getBoundingClientRect();
    // object-fit: contain -- the picture may not fill its box, so the marks
    // are measured against where it is actually drawn.
    const img = event.currentTarget;
    const ratio = Math.min(box.width / (img.naturalWidth || box.width), box.height / (img.naturalHeight || box.height));
    const w = (img.naturalWidth || box.width) * ratio, h = (img.naturalHeight || box.height) * ratio;
    const left = box.left + (box.width - w) / 2, top = box.top + (box.height - h) / 2;
    const fx = (event.clientX - left) / w, fy = (event.clientY - top) / h;
    if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return;
    const marks = traceScan.calMarks || [];
    traceScan.calMarks = marks.length >= 2 ? [{ fx, fy }] : [...marks, { fx, fy }];
    showTraceCard();
  });
  tq('[data-trace-cal-apply]').addEventListener('click', () => {
    const scan = traceScan;
    if (!scan || (scan.calMarks || []).length !== 2) {
      tq('[data-trace-cal-error]').textContent = 'Click both ends of the line on the picture first.';
      return;
    }
    const parsed = F.parseArchitecturalLength(tq('[data-trace-cal-length]').value);
    if (!parsed.ok || !(parsed.inches > 0)) {
      tq('[data-trace-cal-error]').textContent = parsed.ok ? 'The length must be more than zero.' : parsed.error;
      return;
    }
    const result = window.DraftPdfScan.calibrateScale({
      marks: scan.calMarks, canvasWidth: scan.pageCanvas.width, canvasHeight: scan.pageCanvas.height,
      kind: scan.kind, pageDims: scan.pageDims, realInches: parsed.inches,
    });
    if (!result.ok) { tq('[data-trace-cal-error]').textContent = result.error; return; }
    if (result.scale) {
      scan.selectedScale = result.scale;
      tq('[data-trace-scale]').value = result.scale.raw;
    } else {
      tq('[data-trace-width]').value = F.formatArchitecturalInches(result.widthFt * 12);
    }
    traceCalOn = false;
    scan.calMarks = [];
    showTraceCard();
  });

  // ── TURN THE HOUSE A QUARTER ──────────────────────────────────────────────
  //
  // Movie, 27 Sep: *"make it rotate the actual model space so the E1 E2 etc
  // all rotate. make the rotations 90degrees don't allow in between"*, and the
  // clarification that settles what it means: *"the front view E1 will stay as
  // the same view but the house and the E1-E4 lines will rotate"*.
  //
  // THE ARITHMETIC IS NOT HERE. plan-rotate.js turns every record that carries
  // a plan coordinate and counts the turn; cut-marks walks each elevation a
  // seat along so E1 keeps its own wall. Both are checked offline, where a
  // record type nobody remembered to turn fails a walk of the drawing rather
  // than waiting to be noticed on a screenshot.
  //
  // A NEW RECORD, NOT AN EDIT IN PLACE, which is the module's own bargain --
  // so the assignment is what makes it real, and everything downstream reads
  // `drawing` through a function rather than holding the array it was handed.
  //
  // AND IT RE-FITS. The house is a different shape on the paper afterwards --
  // that is the whole point of the press, "depending on length of house so it
  // fits on the layout pages nicer" -- so leaving the camera where it was
  // would put a house that now runs the other way half off the sheet.
  const northButton = document.querySelector('[data-north-button]');
  if (northButton) {
    northButton.addEventListener('click', () => {
      if (!drawing || !window.DraftNorth) return;
      window.DraftNorth.openPopup(northButton, northOf(), next => {
        drawing.layout = { ...(drawing.layout || {}), north: next };
        markDirty();
        paint();
      });
    });
  }

  // ZOOM TO FILL (Movie, 23 Oct). Nothing drawn, nothing to fill: the strip
  // says so and the view stays.
  const fillChip = document.querySelector('[data-zoom-fill]');
  if (fillChip) {
    fillChip.addEventListener('click', () => {
      if (!drawing) return;
      if (zoomToFill()) { paint(); return; }
      sayOnStrip('ZOOM TO FILL: nothing drawn on this level to fill the sheet with.');
    });
  }

  // OPEN IN 3D (jb, 26 Nov 2026: "should we do more Rough3D" / "ok lets do
  // it"). The 3D viewer is its own program in viewer/, and this page never
  // loads any of it (tests/viewer.spec.js holds that): the chip opens the
  // viewer in a new tab, which says it is ready, and is answered with the
  // drawing as it stands -- unsaved edits too, since nothing is written.
  // Same site only, both ways. Viewing costs nothing; exports will.
  // The finish fields a wall keeps (the same list as viewer/save-to-drawing.js
  // WALL_FIELDS; this page loads nothing from viewer/). Returns the undo, or
  // null when the patch is not one.
  const FINISH_PATCH_FIELDS = ['finish', 'finishColor', 'finishNo', 'finishBands', 'finishSpecials',
    'gableFinish', 'gableColor', 'gableFinishNo', 'heelFinish', 'heelColor', 'heelFinishNo',
    'sideFinishes', 'sideColors', 'sideFinishNos', 'panelLayout'];
  function applyFinishPatch(d, patch) {
    if (!patch || typeof patch !== 'object' || !Array.isArray(patch.walls)) return null;
    const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
    const was = { list: copy(d.finishList), walls: [], roofs: [], records: [], look: null };
    patch.walls.forEach(entry => {
      const wall = (d.walls || []).find(w => w && String(w.id) === String(entry && entry.id));
      if (!wall || !entry.fields || typeof entry.fields !== 'object') return;
      const old = {};
      FINISH_PATCH_FIELDS.forEach(k => { old[k] = copy(wall[k]); });
      was.walls.push({ wall, old });
      FINISH_PATCH_FIELDS.forEach(k => {
        const v = entry.fields[k];
        if (v == null) delete wall[k]; else wall[k] = copy(v);
      });
    });
    (Array.isArray(patch.roofs) ? patch.roofs : []).forEach(entry => {
      const roof = (d.roofs || []).find(r => r && String(r.id) === String(entry && entry.id));
      if (!roof) return;
      was.roofs.push({ roof, old: copy(roof.crossGables) });
      if (entry.crossGables == null) delete roof.crossGables; else roof.crossGables = copy(entry.crossGables);
    });
    if (Array.isArray(patch.finishList)) d.finishList = copy(patch.finishList);
    // The other records it writes (roofs' fascia / soffit / roof colours,
    // decks, railings, a door's own look), field by field, and MAIN
    // WINDOWS / MAIN DOORS.
    const OTHER_FIELDS = { roofs: ['fasciaFinish', 'fasciaColor', 'soffitFinish', 'soffitColor', 'roofColor', 'edgeTrim'], floors: ['deckTop', 'deckTopColor', 'deckSide', 'deckSideColor'],
      railings: ['infill', 'color'], fenestrations: ['look'] };
    (Array.isArray(patch.records) ? patch.records : []).forEach(entry => {
      const keys = entry && OTHER_FIELDS[entry.list];
      const rec = keys ? (d[entry.list] || []).find(r => r && String(r.id) === String(entry.id)) : null;
      if (!rec || !entry.fields || typeof entry.fields !== 'object') return;
      const old = {};
      keys.forEach(k => { if (k in entry.fields) old[k] = copy(rec[k]); });
      was.records.push({ rec, old });
      Object.keys(old).forEach(k => { const v = entry.fields[k]; if (v == null) delete rec[k]; else rec[k] = copy(v); });
    });
    if ('openingLook' in patch) {
      was.look = { had: true, old: copy(d.openingLook) };
      if (patch.openingLook == null) delete d.openingLook; else d.openingLook = copy(patch.openingLook);
    }
    return () => {
      was.records.forEach(({ rec, old }) => Object.keys(old).forEach(k => { if (old[k] === undefined) delete rec[k]; else rec[k] = old[k]; }));
      if (was.look) { if (was.look.old === undefined) delete d.openingLook; else d.openingLook = was.look.old; }
      was.walls.forEach(({ wall, old }) => FINISH_PATCH_FIELDS.forEach(k => { if (old[k] === undefined) delete wall[k]; else wall[k] = old[k]; }));
      was.roofs.forEach(({ roof, old }) => { if (old === undefined) delete roof.crossGables; else roof.crossGables = old; });
      if (was.list === undefined) delete d.finishList; else d.finishList = was.list;
      markDirty();
    };
  }

  const open3dChip = document.querySelector('[data-open-3d]');
  if (open3dChip) {
    open3dChip.addEventListener('click', () => {
      if (!drawing) return;
      const tab = window.open('./viewer/index.html?from=drafter', '_blank');
      if (!tab) { sayOnStrip('OPEN IN 3D: the browser blocked the new tab. Allow pop-ups for this site and press it again.'); return; }
      const send = event => {
        if (event.source !== tab || event.origin !== location.origin
          || !event.data || event.data.type !== 'draft-viewer-ready') return;
        window.removeEventListener('message', send);
        try {
          tab.postMessage({ type: 'draft-viewer-drawing', name: document.title || 'drawing',
            drawing: serializeDrawing({ trim: false }) }, location.origin);
        } catch (error) {
          sayOnStrip('OPEN IN 3D: the drawing could not be handed over.');
        }
      };
      window.addEventListener('message', send);
      // Gone after a minute either way: a tab that never says ready is not
      // waited on for ever.
      setTimeout(() => window.removeEventListener('message', send), 60000);
      // SAVE TO DRAWING (jb, 6 Dec 2026): that tab's EXT FINISH picks come
      // back as each changed wall's finish fields, each changed roof's
      // dormer gables and the FINISH list (viewer/save-to-drawing.js
      // patchOf). Put in place on the records themselves, one UNDO step.
      const hearFinishes = event => {
        if (event.source !== tab || event.origin !== location.origin || !event.data
          || event.data.type !== 'draft-viewer-save-finishes') return;
        const answer = ok => {
          try {
            tab.postMessage({ type: 'draft-viewer-finishes-saved', id: event.data.id, ok,
              drawing: ok ? serializeDrawing({ trim: false }) : null }, location.origin);
          } catch (error) { /* the tab went away */ }
        };
        const undo = drawing ? applyFinishPatch(drawing, event.data.patch) : null;
        if (!undo) { answer(false); return; }
        undoStack.push({ kind: 'node', undo });
        markDirty();
        paint();
        const n = (event.data.patch.walls || []).length;
        sayOnStrip(`SAVE TO DRAWING: 3D finishes put into the drawing (${n} wall${n === 1 ? '' : 's'}). UNDO takes them back; SAVE to keep them.`);
        answer(true);
      };
      window.addEventListener('message', hearFinishes);
      const watch = setInterval(() => {
        if (tab.closed) { clearInterval(watch); window.removeEventListener('message', hearFinishes); }
      }, 5000);
      sayOnStrip('OPEN IN 3D: the house opens in a new tab.');
    });
  }

  // OPEN LANDSCAPE (jb, 27 Nov 2026: "an area where the house stays as it is
  // and the user can manipulate the landscape for the lot grading"). The
  // grading program is its own folder, landscape/, and this page loads none
  // of it (tests/landscape.spec.js holds that). The chip opens it in a new
  // tab, answers its "ready" with the drawing as it stands, and takes back
  // the one thing that program writes: the drawing's `landscape` block,
  // which this page never reads and carries through every save on the
  // spread in serializeDrawing. Only from the tab this chip opened.
  const openLandscapeChip = document.querySelector('[data-open-landscape]');
  if (openLandscapeChip) {
    openLandscapeChip.addEventListener('click', () => {
      if (!drawing) return;
      const tab = window.open('./landscape/index.html?from=drafter', '_blank');
      if (!tab) { sayOnStrip('OPEN LANDSCAPE: the browser blocked the new tab. Allow pop-ups for this site and press it again.'); return; }
      const hear = event => {
        if (event.source !== tab || event.origin !== location.origin || !event.data) return;
        if (event.data.type === 'draft-landscape-ready') {
          try {
            tab.postMessage({ type: 'draft-landscape-drawing', name: document.title || 'drawing',
              drawing: serializeDrawing({ trim: false }) }, location.origin);
          } catch (error) {
            sayOnStrip('OPEN LANDSCAPE: the drawing could not be handed over.');
          }
        } else if (event.data.type === 'draft-landscape-update') {
          const land = event.data.landscape;
          if (!land || typeof land !== 'object' || !drawing) return;
          drawing.landscape = JSON.parse(JSON.stringify(land));
          markDirty();
        }
      };
      window.addEventListener('message', hear);
      // Stop listening once the landscape tab is closed.
      const watch = setInterval(() => {
        if (tab.closed) { clearInterval(watch); window.removeEventListener('message', hear); }
      }, 5000);
      sayOnStrip('OPEN LANDSCAPE: the lot opens in a new tab. Its grading comes back here: SAVE to keep it.');
    });
  }

  if (rotateChip) {
    rotateChip.addEventListener('click', () => {
      if (!drawing) return;
      const ROT = window.DraftPlanRotate;
      if (!ROT) { sayOnStrip('Rotation is not loaded on this page.'); return; }
      const was = drawing;
      drawing = ROT.rotateDrawing(drawing, 1);
      // A SUITE'S SHELF STAYS AS ITS SUITE IS DRAWN (hologram-shelves.js): the
      // plan turns, and a turned shelf would read as every suite redrawn.
      if (holoShelves) {
        const owners = new Set(holoShelves.list.map(link => -link.shelfId));
        LEVEL_OWNED_COLLECTIONS.forEach(key => {
          if (Array.isArray(was[key])) drawing[key] = drawing[key].map((item, i) => (owners.has(Number(item?.levelId)) ? was[key][i] : item));
        });
      }
      // markDirty FIRST, because it bumps the model epoch and the elevation
      // marks are cached on it -- fit() asks for those marks, and asking
      // before the bump would frame the house against the ring it had in its
      // old orientation.
      markDirty();
      fit();
      buildChrome();
      paint();
      sayOnStrip(`Turned a quarter \u2014 ${(drawing.planTurn || 0) * 90}\u00b0 from where it was drawn.`);
    });
  }

  // ── THE DRAFTING BRUSH ────────────────────────────────────────────────────
  //
  // Movie, 20 Sep: "brush will copy the propeties of the object type - LINE /
  // WALL / FLOOR / DIMENSIONS etc. and will copy the EXACT PROPERTIES over to
  // a 'matching' object TYPE - a WALL will only change another WALL for
  // example." Then, on what a loaded brush does next: "if they change to WALL
  // command and start drawing a wall those 'selected' drafting brush
  // properties will remain", and "if you select FENSTRATION you should be
  // able to put new windows into a WALL".
  //
  // Designed with him on 5 Sep and written down then as
  // RD-DOCUMENTS/SPEC-drafting-brush.md, which left two questions open and
  // marked them "Needs Movie". Both are answered above and the answers are
  // what this is built to.
  //
  // ── THE RULE THAT SETTLES EVERY EDGE CASE ───────────────────────────────
  //
  // THE BRUSH CARRIES WHAT A THING IS, NEVER WHERE IT IS. Type, size, head
  // height, sill height -- yes. Which wall, which storey, how far along, which
  // points -- never. Dust is a finish lifted off a surface; it is not the
  // surface. Every list below is that sentence applied once, and the keys
  // left OUT of them are the substance of it.
  const BRUSH_PROPS = {
    // The four the WALL panel edits. GUARDRAIL is not here because it is not
    // stored: `wallType === 'guardrail'` IS the guardrail, so it travels
    // inside wallType and cannot arrive disagreeing with itself.
    wall: ['wallType', 'refLine', 'baseHeight', 'topHeight'],
    // `garage` rides along although no panel edits it: it is what makes an
    // overhead door an overhead door, and Movie's own example is dusting one.
    // `offset` and `wallId` are the two that must NEVER travel -- they are
    // where it is.
    fenestration: ['type', 'layer', 'width', 'sillHeight', 'headHeight', 'garage', 'casement',
      'doorType', 'doorStyle', 'gardenWindowWidth', 'sidelightWidth', 'sidelightSides', 'hingeFlip', 'swingFlip', 'showHeight', 'openAngle', 'fromFloor', 'archHead', 'oppositeSwing',
      'rakeLow', 'rakeLowEnd', 'rakeLock'],
    // NOT `structure`. Whether a floor is framed or a slab is read from the
    // layer set it lives on (layer-views.js's floorHomeView), so copying it
    // would make a floor's own two answers disagree -- and `points` is its
    // shape, which is where it is.
    floor: ['thickness', 'thickenedEdge', 'slopeInPerFt'],
    // A line is two points, a level, a view and a layer. Three of those five
    // are where it is; the layer is the whole of what it is.
    // A LINE'S LOOK TOO (Movie, 20 Oct): the brush carries what the LINE
    // tool draws with, so a pickup can become the tool's own defaults.
    line: ['layer', 'weight', 'style', 'color'],
  };

  // WHAT THE BRUSH CANNOT REACH, AND WHY, said here rather than discovered.
  // Movie named DIMENSIONS among the kinds. hitAt's chain is fenestration,
  // wall, line, outline, floor -- a dimension cannot be pressed on this page
  // at all, so a dimension entry above would be a promise with nothing behind
  // it. Columns and beams are the same story from the other end: they are
  // selected by being PLACED and never found again by a press. OUTLINE is in
  // the chain and is deliberately absent: an outline is a guide, and what a
  // drafter changes about one is its corners.
  // `brushOn` and `brushLoad` are declared with the strip's other state, up
  // beside rulerOn and footOn -- stripRefresh reads both, and a `let` down
  // here would sit in the temporal dead zone for every call made before this
  // line runs. The comments that belong to them are here, where the tool is.
  //
  // brushOn -- the chip: presses lift and dust instead of select
  // THE LOAD OUTLIVES THE CHIP, which is Movie's second sentence and not an
  // accident of scope: "if they change to WALL command and start drawing a
  // wall those 'selected' drafting brush properties will remain". Arming a
  // drawing tool puts the brush's PRESS down -- otherwise there would be no
  // way to draw -- and keeps what it is holding, so the next wall comes out
  // wearing it. One thing held, two ways to spend it.
  // brushLoad -- { kind, props } or null

  const brushHas = kind => brushLoad && brushLoad.kind === kind;

  // The properties a drawing tool should use, or nothing. Handed to the
  // COMMIT rather than read inside it: commitWall is also how a premade house
  // and an ordered garage raise their walls, and a loaded brush must not
  // change what the bone builds.
  const brushOptions = kind => (brushHas(kind) ? { ...brushLoad.props } : {});

  const brushPick = (item, kind) => {
    const out = {};
    (BRUSH_PROPS[kind] || []).forEach(key => {
      if (item[key] !== undefined) out[key] = item[key];
    });
    // A DOOR DRAWN BEFORE DOOR STYLES carries none of their keys, and a brush
    // that lifted nothing would leave a FRENCH door it dusts still FRENCH.
    // What an old door IS is a plain single hung the default way, so that is
    // what it lends.
    if (kind === 'fenestration' && item.type === 'door' && item.garage !== true) {
      if (out.doorStyle === undefined) out.doorStyle = 'single';
      if (out.hingeFlip === undefined) out.hingeFlip = false;
      if (out.swingFlip === undefined) out.swingFlip = false;
    }
    return out;
  };

  // WHAT THE CHIP SAYS IT IS HOLDING. Short enough for the strip; the whole
  // of it goes in the title, where there is room.
  // ── WHAT A THING IS CALLED, SAID ONCE ────────────────────────────────
  //
  // The brush chip and the hover readout both have to name the same objects,
  // and two namers is two vocabularies that drift: the chip would say GARAGE
  // DOOR 8'-0" while the thing under the cursor read DOOR, and a drafter
  // comparing them would be right to think they were different objects.
  //
  // So the SHORT form lives here and both read it. The brush's `long` stays
  // its own, because it describes a LOAD -- what would be stamped -- and that
  // is a different sentence from naming what is under the pointer.
  const shortName = (kind, p) => {
    const F = window.DraftFormatters;
    const ftIn = feet => F.formatArchitecturalInches((Number(feet) || 0) * 12);
    if (!p) return '';
    if (kind === 'wall') return `WALL ${ftIn(p.topHeight)}`;
    if (kind === 'fenestration') {
      // Movie, 13 Oct, naming the thing rather than the kind: not DOOR/WIN but
      // "GARAGE DOOR 16'-0"". A garage door says so -- which is the one he
      // could not pick out of a wall it sits in.
      const name = p.garage === true ? 'GARAGE DOOR'
        : (p.type === 'door' ? 'DOOR' : 'WINDOW');
      return `${name} ${ftIn(p.width)}`;
    }
    if (kind === 'floor') return `FLOOR ${ftIn(p.thickness)}`;
    if (kind === 'line') return `LINE ${p.layer || ''}`.trim();
    return '';
  };

  const brushSays = () => {
    if (!brushLoad) return { short: '', long: '' };
    const F = window.DraftFormatters;
    const ftIn = feet => F.formatArchitecturalInches((Number(feet) || 0) * 12);
    const p = brushLoad.props;
    if (brushLoad.kind === 'wall') {
      const type = window.DraftWallTypes.WALL_TYPES
        .find(t => t.id === (p.wallType || 'stud_2x6'));
      return { short: shortName('wall', p),
        long: `${type ? type.label : p.wallType} — ${ftIn(p.baseHeight)} to `
          + `${ftIn(p.topHeight)}, ${p.refLine} reference` };
    }
    if (brushLoad.kind === 'fenestration') {
      const name = p.garage === true ? 'GARAGE DOOR'
        : (p.type === 'door' ? 'DOOR' : 'WINDOW');
      return { short: shortName('fenestration', p),
        long: `${name} ${ftIn(p.width)} wide, head ${ftIn(p.headHeight)}`
          + (p.type === 'door' ? '' : `, sill ${ftIn(p.sillHeight)}`) };
    }
    if (brushLoad.kind === 'floor') {
      return { short: shortName('floor', p),
        long: `FLOOR ${ftIn(p.thickness)} thick`
          + (p.thickenedEdge ? ', thickened edge' : '')
          + (p.slopeInPerFt ? `, falling ${p.slopeInPerFt}"/ft` : '') };
    }
    return { short: shortName('line', p), long: `LINE on ${p.layer}` };
  };

  // A KIND IN THE WORDS THE DRAFTER SEES, for the refusals. 'fenestration' is
  // the record's word and nobody else's.
  const BRUSH_KIND_SAID = { wall: 'WALL', fenestration: 'OPENING',
    floor: 'FLOOR', line: 'LINE', outline: 'OUTLINE' };

  // ── UNDO FOR A DUST ───────────────────────────────────────────────────────
  //
  // THE PANELS DO NOT PUSH ONE AND THIS DOES, which is a difference worth
  // stating rather than leaving to be found. A panel edit is slow and
  // deliberate: a drafter opens a field, types, and sees the number he typed.
  // A brush is a repeated press -- ten things in five seconds -- so a
  // misplaced one is not a rare event, it is the ordinary cost of using the
  // tool at speed. The step below is the seam the panels should join when
  // somebody gives them one; it is deliberately shaped for any property edit
  // and not for the brush.
  const brushUndoStep = items => ({
    kind: 'props',
    edits: items.map(item => ({ item, before: { ...item } })),
  });

  const brushDust = (hit) => {
    const F = window.DraftFormatters;
    const G = window.DraftGeometry2D;
    const item = hit.item;
    // ── AN OPENING IS PLACED AGAIN, NOT JUST OVERWRITTEN ────────────────
    //
    // Movie, 20 Sep, on dusting a small window with a garage door: "DOES NOT
    // become a garage door - popup says 'TOO BIG' and won't be accepted the
    // same window will remain it won't change PROPERTIES". Which is the fit
    // rule, and it is his own from 5 Sep: "maybe don't allow to place in that
    // case". So the width goes through clampOpeningToWall -- the same rule a
    // press follows and the same rule the WIDTH field follows -- and a wall
    // that cannot carry it keeps the opening it has, untouched.
    //
    // REFUSED, NOT SLID. A typed width may slide the opening along to make
    // room, because the drafter asked for that width at that opening. A dusted
    // one may not: he asked for THESE PROPERTIES, and quietly moving the
    // window he aimed at would be the brush editing where a thing is.
    if (hit.type === 'fenestration') {
      const wall = openingHostWall(item);
      const width = Number(brushLoad.props.width) || 0;
      const fit = wall && G.clampOpeningToWall(wall, Number(item.offset) || 0, width,
        { walls: openingHostSiblings(wall), thicknessFt: openingThicknessFt() });
      if (!fit || Math.abs(fit.offset - (Number(item.offset) || 0)) > 1e-6) {
        brushWarn(`TOO BIG — that wall cannot carry a `
          + `${F.formatArchitecturalInches(width * 12)} opening there. Nothing changed.`, { opening: item });
        return;
      }
    }
    undoStack.push(brushUndoStep([item]));
    Object.assign(item, brushLoad.props);
    // A WALL'S SUBSTITUTION ENDS WITH A DRAFTER'S CHANGE, and a dust is one.
    // Without this a wall just brushed to RAIL would save as concrete_12
    // again -- see applyToWalls, whose rule this is.
    if (hit.type === 'wall') substitutedWallTypes.delete(item.id);
    markDirty();
    showSelectionProps();
    paint();
    sayOnStrip(`${BRUSH_KIND_SAID[hit.type]} takes the brush's properties.`);
  };

  // A PICKUP BECOMES THE TOOL'S DEFAULTS (Movie, 20 Oct): "when the user
  // picks up the PROPERTIES - also change the PROPERTIES to match in the
  // 'item' FENS / WALL / LINE area to match most recent BRUSH pickup of
  // properties for each type, so when the user goes back to use that item,
  // it will be the type they 'picked up' with the brush". The brush's load
  // already drives the next press while it is held; this writes the same
  // properties where each tool keeps its own, so the panel shows them and
  // the tool draws with them after the brush is put down.
  const brushSetsDefaults = (kind, props) => {
    const G = window.DraftGeometry2D;
    const num = value => (Number.isFinite(Number(value)) ? Number(value) : null);
    if (kind === 'fenestration') {
      const type = props.type === 'window' ? 'window' : 'door';
      fenestrationType = type;
      if (num(props.width) > 0) openingSizes[type] = num(props.width);
      if (num(props.headHeight) > 0) openingHeads[type] = num(props.headHeight);
      if (type === 'window') {
        if (num(props.sillHeight) != null) openingSill = Math.max(0, num(props.sillHeight));
        if (props.casement && CASEMENT_CHIPS.some(([id]) => id === props.casement)) fenestrationCasement = props.casement;
      } else {
        const entry = props.garage === true
          ? G.DOOR_CATALOG.find(e => e.type === 'garage')
          : (G.doorCatalogEntry({ ...props, type: 'door' })
            || G.DOOR_CATALOG.find(e => e.type === props.doorType && e.style === (props.doorStyle || 'single')));
        if (entry) fenestrationDoor = entry.id;
        doorHingeFlip = props.hingeFlip === true;
        doorSwingFlip = props.swingFlip === true;
        gardenWindowFt = props.doorStyle === 'garden' ? (num(props.gardenWindowWidth) ?? null) : null;
        if (props.doorStyle === 'opening') openingArchPick = props.archHead === 'round' ? 'round' : 'square';
      }
      if (openingPanelUp) showOpeningProps();
      return;
    }
    if (kind === 'wall') {
      const WT = window.DraftWallTypes;
      if (WT?.WALL_TYPES.some(t => t.id === props.wallType)) drawing.activeWallType = props.wallType;
      if (['left', 'center', 'right'].includes(props.refLine)) drawing.wallRefLine = props.refLine;
      if (num(props.baseHeight) != null) drawing.wallBaseHeight = num(props.baseHeight);
      if (num(props.topHeight) > 0) drawing.wallTopHeight = num(props.topHeight);
      markDirty();
      if (wallPanelUp) showWallProps();
      return;
    }
    if (kind === 'line') {
      const LS = window.DraftLineStyles;
      const patch = {};
      if (LS?.WEIGHTS.some(w => w.id === props.weight)) patch.weight = props.weight;
      if (LS?.STYLES.some(st => st.id === props.style)) patch.style = props.style;
      if (typeof props.color === 'string' && props.color) patch.color = props.color;
      if (Object.keys(patch).length) setLineDefaults(patch);
    }
  };

  // ── WITHIN A FOOT OF AN OPENING'S DOT, IT IS THE OPENING ──────────────
  //
  // Movie, 20 Oct: "i'm trying to GRAB properties from a int FRENCH door and
  // trying to copy those to a 36 INT normal door, but not working" -- the
  // strip said THE BRUSH IS HOLDING WALL PROPERTIES: his first press had
  // landed on the wall beside the door, since an opening only answered a
  // press inside its own gap. His rule: "if the user is within 1ft of the DOT
  // for fenstration radius 2ft dia can they pickup the DOOR properties (not
  // other items lit wall etc)". The dot is the opening's centre grab point.
  // Asked first, and only by a brush that is empty or holding an opening --
  // a brush holding a wall still means the wall.
  const BRUSH_DOT_FT = 1;
  const openingByDot = worldPt => {
    let best = null, bestD = BRUSH_DOT_FT;
    openingsOn(walls()).forEach(({ opening, geometry }) => {
      const d = Math.hypot(geometry.center.x - worldPt.x, geometry.center.z - worldPt.z);
      if (d <= bestD) { bestD = d; best = opening; }
    });
    return best;
  };
  const brushHitAt = at => {
    if (!brushLoad || brushLoad.kind === 'fenestration') {
      const opening = openingByDot(at);
      if (opening) return { type: 'fenestration', item: opening };
    }
    return hitAt(at);
  };

  const brushPress = at => {
    brushWarnClear();
    const hit = brushHitAt(at);
    // ── NOTHING UNDER THE PRESS ──────────────────────────────────────────
    if (!hit) {
      sayOnStrip(brushLoad
        ? 'Nothing there. Press something of the same kind to give it these properties.'
        : 'Press a wall, an opening, a floor or a line to pick up its properties.');
      return;
    }
    const kind = hit.type;
    // ── EMPTY: THE PRESS LIFTS ───────────────────────────────────────────
    if (!brushLoad) {
      if (!BRUSH_PROPS[kind]) {
        sayOnStrip(`The brush has nothing to lift off ${BRUSH_KIND_SAID[kind] || 'that'}.`);
        return;
      }
      brushLoad = { kind, props: brushPick(hit.item, kind) };
      brushSetsDefaults(kind, brushLoad.props);
      // AN OPENING LIFTED ARMS FENESTRATION (Movie, 20 Oct: "once the user
      // uses the BRUSH to get PROPERTIES can you also change the user to
      // the TOOL necessary to use the properties / item, in this case into
      // the BUILD DOOR command with those properties so the user can click
      // on a wall or additionally to paste the properties of that door to
      // another existing door"). The tool comes up wearing the load -- its
      // OPENING row says DOOR or WINDOW as the load does -- and under it a
      // press on bare wall puts one in (placeOpening reads the brush) and a
      // press on an opening gives it these properties (the dispatch below
      // asks the brush first). A WALL lifted keeps the brush up instead:
      // "a WALL will only change another WALL", and the next press is that.
      const arms = kind === 'fenestration' && window.DraftToolRoster?.availableOn('fenestration');
      if (arms) {
        fenestrationType = brushLoad.props.type === 'window' ? 'window' : 'door';
        setTool('fenestration');
      }
      stripRefresh();
      paint();
      sayOnStrip(arms
        ? `Brush loaded: ${brushSays().long}. FENESTRATION is armed with it: press a wall to put one in, or press a door or window to give it these properties. Escape puts the brush down.`
        : `Brush loaded: ${brushSays().long}. Escape puts it down.`);
      return;
    }
    // ── LOADED: A MATCHING KIND TAKES THEM ───────────────────────────────
    //
    // Movie: "a WALL will only change another WALL for example." The refusal
    // names both sides, because "wrong kind" without saying which two is a
    // sentence the drafter has to work out from what he can see.
    if (kind === brushLoad.kind) { brushDust(hit); return; }
    // ── AND A BARE WALL UNDER A LOADED OPENING GETS A NEW ONE ────────────
    //
    // Movie, 20 Sep: "if you select FENSTRATION you should be able to put new
    // windows into a WALL". The target decides the verb -- press an opening
    // and it becomes this one, press the wall between two and a new one lands
    // there -- so there is no mode to pick and nothing to remember.
    //
    // THROUGH placeOpening, NOT A SECOND BUILDER. It already finds the wall,
    // clamps to it, refuses a wall too short in the app's own words, files the
    // record on the host's level and view, and pushes the undo step. A second
    // one here would agree with it today and stop agreeing the first time
    // either moved.
    if (brushLoad.kind === 'fenestration' && kind === 'wall') {
      placeOpening(at);
      return;
    }
    sayOnStrip(`The brush is holding ${BRUSH_KIND_SAID[brushLoad.kind]} `
      + `properties. That is a ${BRUSH_KIND_SAID[kind] || 'different kind of thing'}.`);
  };

