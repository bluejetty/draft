  // ── SEVERAL MARKS ON A VIEW: PICK, JOIN, COPY (jb, 28 Dec 2026) ───────────
  //
  // "in the SECTION i can't pick multiple lines to Y ASSEBLY them as one, can
  // we do that too" -- "copy paste for lines also doesn't work in sections".
  // What is drawn over an elevation or a section (drawing.elevationMarks) was
  // held one at a time by `elevSelected`. That stays the one held; the others
  // picked with it are here, and every panel for ONE mark works as it did.
  //
  //   SHIFT + CLICK adds one or takes it out. A DRAG from empty view boxes
  //   them, the plan's two ways: left to right what is inside, right to left
  //   what it touches. Y (or CTRL+G) joins them, Y on a joined lot breaks it.
  //   CTRL+C / X / V and the foot's COPY / PASTE, on this view or another.
  //
  // A JOINED LOT is a `group` name on each of its marks, true within one view:
  // pressed anywhere, all of it is picked, dragged, copied and deleted.
  //
  // The others count only while the mark they were picked with is still the
  // one held, so any press that holds something else lets them all go.
  const elevPicked = { lead: null, others: [] };
  const elevClip = { cut: null, marks: [], pastes: 0 };
  let elevPackDrag = null;
  let elevBox = null;

  const elevHere = () => {
    const cut = drawing ? activeCut() : null;
    return cut ? (drawing.elevationMarks || []).filter(m => m.cut === cut.name) : [];
  };
  function elevPicks() {
    if (!elevSelected) return [];
    const ids = new Set([elevSelected, ...(elevPicked.lead === elevSelected ? elevPicked.others : [])]);
    return elevHere().filter(m => ids.has(m.id));
  }
  function elevPickIds() {
    const picks = elevPicks();
    return picks.length > 1 ? picks.map(m => m.id) : elevSelected;
  }
  // A mark and all that is joined to it.
  const elevUnit = m => (m.group ? elevHere().filter(x => x.group === m.group) : [m]);
  const elevWhole = marks => {
    const out = [];
    marks.forEach(m => elevUnit(m).forEach(x => { if (!out.includes(x)) out.push(x); }));
    return out;
  };
  const elevPicksSay = marks => {
    const n = marks.length;
    if (!n) return 'Nothing picked.';
    const joined = n > 1 && marks.every(m => m.group && m.group === marks[0].group);
    if (joined) return `ASSEMBLY of ${n} held \u2014 drag it to move it; Ctrl+C copies it; Y breaks it apart; Delete removes it.`;
    return n === 1 ? '1 picked \u2014 Shift+click adds more.'
      : `${n} picked \u2014 Y joins them as one; drag to move them; Ctrl+C copies them; Delete removes them.`;
  };
  function elevSetPicks(marks, say = true) {
    if (selection.length) setSelection([]);
    elevSelected = marks.length ? marks[0].id : null;
    elevPicked.lead = elevSelected;
    elevPicked.others = marks.slice(1).map(m => m.id);
    elevTagSelected = null;
    elevHeadroomHeld = null;
    if (say) sayOnStrip(elevPicksSay(marks));
    showElevMarkProps();
    paint();
  }
  const elevToggle = hit => {
    const unit = elevUnit(hit), picks = elevPicks();
    elevSetPicks(picks.includes(hit) ? picks.filter(m => !unit.includes(m))
      : picks.concat(unit.filter(m => !picks.includes(m))));
  };

  // ── the panel for several ────────────────────────────────────────────────
  // ALL LINES get the LINE panel, one press for the lot; anything else says
  // how many and what can be done with them.
  function elevPicksPanel() {
    const picks = elevPicks();
    if (picks.length < 2) return null;
    const joined = picks.every(m => m.group && m.group === picks[0].group);
    const words = `${joined ? 'Y BREAKS THEM APART' : 'Y JOINS THEM AS ONE'}. CTRL+C AND CTRL+V COPY. DELETE REMOVES THEM.`;
    if (picks.every(m => m.kind === 'line')) {
      return { title: `${joined ? 'ASSEMBLY \u2014 ' : ''}LINE \u00d7${picks.length}`, node: elevLinePropsNode(picks, words) };
    }
    const node = document.createElement('div');
    node.className = 'sel-help';
    node.dataset.elevPicksHelp = '';
    node.textContent = words;
    return { title: `${joined ? 'ASSEMBLY OF' : ''} ${picks.length} THINGS`.trim(), node };
  }

  // ── presses ──────────────────────────────────────────────────────────────
  // SHIFT, or ASSEMBLY up: every click adds or takes out, a drag boxes.
  function elevAddPress(cx, cy, e) {
    if (!(activeTool === 'assembly' || (activeTool === RESTING_TOOL && e.shiftKey))) return false;
    const hit = elevMarkAt(cx, cy);
    if (hit) { elevToggle(hit); return true; }
    return elevBoxStart(e, true);
  }
  // A PLAIN PRESS on a joined lot, or on one of several picked, takes them all.
  function elevPackPress(cx, cy, e) {
    const hit = elevMarkAt(cx, cy);
    if (!hit) return false;
    const unit = elevUnit(hit), picks = elevPicks();
    const pack = picks.length > 1 && picks.includes(hit) ? picks : unit;
    if (pack.length < 2) return false;
    const rect = canvas.getBoundingClientRect();
    const grab = elevAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!grab) return false;
    if (pack !== picks) elevSetPicks(pack);
    elevPackDrag = { grab, unit, sx: e.clientX, sy: e.clientY, moved: false,
      items: pack.map(m => ({ item: m, before: JSON.parse(JSON.stringify(m)) })) };
    return true;
  }
  const ELEV_POINTS = ['a', 'b', 'la', 'lb', 'at', 'tip'];
  const elevShift = (m, from, du, de) => {
    const to = p => ({ ...p, u: Math.round((p.u + du) * 1e6) / 1e6, e: Math.round((p.e + de) * 1e6) / 1e6 });
    ELEV_POINTS.forEach(key => { if (from[key]) m[key] = to(from[key]); });
    if (Array.isArray(from.points)) m.points = from.points.map(to);
  };

  // ── the box ──────────────────────────────────────────────────────────────
  function elevBoxStart(e, add = false) {
    if (!elevHere().length) return false;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    elevBox = { x0: x, y0: y, x1: x, y1: y, add, active: false };
    return true;
  }
  // A mark as the screen segments a box is tested against.
  const elevSegs = m => {
    const pair = (p, q) => [elevPx(p), elevPx(q)];
    if (m.kind === 'line') return [pair(m.a, m.b)];
    if (m.kind === 'dim') return [pair(m.la, m.lb), pair(m.a, m.la), pair(m.b, m.lb)];
    if (m.kind === 'shape') return m.points.map((p, i) => pair(p, m.points[(i + 1) % m.points.length]));
    const plate = elevNotePlates.find(p => p.id === m.id);
    const segs = plate ? plate.quad.map((p, i) => [p, plate.quad[(i + 1) % plate.quad.length]]) : [pair(m.at, m.at)];
    if (m.tip) segs.push(pair(m.at, m.tip));
    return segs;
  };
  const elevBoxCatch = box => {
    const x0 = Math.min(box.x0, box.x1), x1 = Math.max(box.x0, box.x1);
    const y0 = Math.min(box.y0, box.y1), y1 = Math.max(box.y0, box.y1);
    const inside = p => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
    // A segment clipped to the box: anything left of it means they touch.
    const touches = ([p, q]) => {
      let t0 = 0, t1 = 1;
      const dx = q.x - p.x, dy = q.y - p.y;
      return [[-dx, p.x - x0], [dx, x1 - p.x], [-dy, p.y - y0], [dy, y1 - p.y]].every(([d, room]) => {
        if (Math.abs(d) < 1e-9) return room >= 0;
        const t = room / d;
        if (d < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
        return t0 <= t1;
      });
    };
    const crossing = box.x1 < box.x0;
    return elevHere().filter(m => (crossing ? elevSegs(m).some(touches) : elevSegs(m).every(s => s.every(inside))));
  };
  function paintElevBox() {
    if (!elevBox || !elevBox.active) return;
    const { x0, y0, x1, y1 } = elevBox;
    const crossing = x1 < x0;
    const x = Math.min(x0, x1), y = Math.min(y0, y1);
    ctx.save();
    ctx.strokeStyle = crossing ? skin['draw-selected-cross'] : bandInk('click');
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 1;
    ctx.setLineDash(crossing ? [4, 3] : []);
    ctx.strokeRect(x, y, Math.abs(x1 - x0), Math.abs(y1 - y0));
    ctx.setLineDash([]);
    ctx.font = '600 13px "Barlow Condensed", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(crossing ? 'SELECT ALL IN AND PARTIALLY WITHIN BOX' : 'SELECT FULLY WITHIN BOX', x + 2, y - 3);
    ctx.restore();
  }

  window.addEventListener('pointermove', e => {
    if (elevBox) {
      const rect = canvas.getBoundingClientRect();
      elevBox.x1 = e.clientX - rect.left;
      elevBox.y1 = e.clientY - rect.top;
      if (!elevBox.active && Math.hypot(elevBox.x1 - elevBox.x0, elevBox.y1 - elevBox.y0) <= 4) return;
      elevBox.active = true;
      paint();
      return;
    }
    const d = elevPackDrag;
    if (!d || (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3)) return;
    const rect = canvas.getBoundingClientRect();
    const at = elevAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!at) return;
    d.moved = true;
    d.items.forEach(({ item, before }) => elevShift(item, before, at.u - d.grab.u, at.e - d.grab.e));
    paint();
  });
  const elevPackEnd = () => {
    if (elevBox) {
      const box = elevBox;
      elevBox = null;
      if (!box.active) { if (!box.add && elevPicks().length) elevSetPicks([], false); return; }
      const caught = elevWhole(elevBoxCatch(box));
      const kept = box.add ? elevPicks() : [];
      elevSetPicks(kept.concat(caught.filter(m => !kept.includes(m))));
      return;
    }
    const d = elevPackDrag;
    elevPackDrag = null;
    if (!d) return;
    // LET GO WHERE IT WAS PRESSED: a click, which picks what is under it alone.
    if (!d.moved) { if (d.unit.length !== elevPicks().length) elevSetPicks(d.unit); return; }
    undoStack.push({ kind: 'props', edits: d.items });
    markDirty();
    sayOnStrip(`${d.items.length} moved \u2014 UNDO puts them back.`);
    paint();
  };
  window.addEventListener('pointerup', elevPackEnd);
  window.addEventListener('pointercancel', elevPackEnd);

  // ── joined as one, and apart ─────────────────────────────────────────────
  const elevRegroup = (marks, name) => {
    const edits = marks.map(m => ({ item: m, before: { ...m } }));
    marks.forEach(m => { if (name) m.group = name; else delete m.group; });
    undoStack.push({ kind: 'props', edits });
    markDirty();
  };
  const elevFreeGroup = () => {
    let n = 1;
    while (elevMarks().some(m => m.group === `g${n}`)) n += 1;
    return `g${n}`;
  };
  function elevJoin() {
    const picks = elevPicks();
    if (picks.length < 2) { sayOnStrip('Pick two or more first (Shift+click, or a box), then Y joins them.'); return false; }
    elevRegroup(picks, elevFreeGroup());
    elevSetPicks(picks, false);
    sayOnStrip(`ASSEMBLY made: ${picks.length} move and copy as one. Y on it again breaks it apart.`);
    return true;
  }
  function elevApart() {
    const picks = elevPicks();
    if (picks.length < 2 || !picks.every(m => m.group)) return false;
    elevRegroup(picks, null);
    elevSetPicks(picks, false);
    sayOnStrip('ASSEMBLY broken apart: the pieces are single again. UNDO puts it back.');
    return true;
  }
  // Y WITH THINGS PICKED. With one or none it arms ASSEMBLY, as on the plan.
  const elevAssemblyKey = () => elevApart() || (elevPicks().length > 1 && elevJoin());

  function elevDeletePicks() {
    const picks = elevPicks();
    if (picks.length < 2) return false;
    const list = elevMarks();
    undoStack.push({ kind: 'batch', steps: picks.map(item => {
      const index = list.indexOf(item);
      list.splice(index, 1);
      return { kind: 'remove-item', list, index, item };
    }) });
    markDirty();
    elevSetPicks([], false);
    sayOnStrip(`${picks.length} deleted \u2014 UNDO puts them back.`);
    return true;
  }

  // ── copy, cut and paste ──────────────────────────────────────────────────
  function elevCopy() {
    const picks = elevPicks();
    if (!picks.length) return false;
    elevClip.cut = activeCut().name;
    elevClip.marks = JSON.parse(JSON.stringify(picks));
    elevClip.pastes = 0;
    sayOnStrip(`COPIED ${picks.length} \u2014 Ctrl+V or PASTE puts ${picks.length === 1 ? 'it' : 'them'} down, here or on another section or elevation.`);
    paint();
    return true;
  }
  const ELEV_PASTE_PX = 24;
  function elevPaste() {
    const cut = activeCut();
    if (!cut || !elevClip.marks.length || !elevFrame) return false;
    // BESIDE WHAT IT CAME FROM on the same view, or it would hide it; where it
    // stood on another view. Off the screen there, it lands in the middle.
    let du = 0, de = 0;
    if (cut.name === elevClip.cut) {
      elevClip.pastes += 1;
      const step = elevClip.pastes * ELEV_PASTE_PX / elevFrame.pxPerFt;
      du = step; de = -step;
    } else {
      const pts = elevClip.marks.flatMap(m => ELEV_POINTS.map(key => m[key]).concat(m.points || [])).filter(Boolean);
      const mid = key => (Math.min(...pts.map(p => p[key])) + Math.max(...pts.map(p => p[key]))) / 2;
      const rect = canvas.getBoundingClientRect();
      const at = elevPx({ u: mid('u'), e: mid('e') });
      if (at.x < 0 || at.y < 0 || at.x > rect.width || at.y > rect.height) {
        const c = elevAt(rect.width / 2, rect.height / 2);
        du = c.u - mid('u'); de = c.e - mid('e');
      }
    }
    const list = elevMarks();
    const names = new Map();
    const fresh = elevClip.marks.map(raw => {
      const m = { ...JSON.parse(JSON.stringify(raw)), id: newMarkId(), cut: cut.name };
      elevShift(m, raw, du, de);
      if (raw.group) {
        if (!names.has(raw.group)) names.set(raw.group, elevFreeGroup());
        m.group = names.get(raw.group);
      }
      list.push(m);
      return m;
    });
    undoStack.push({ kind: 'batch', steps: fresh.map(item => ({ kind: 'add-item', list, item })) });
    markDirty();
    elevSetPicks(fresh, false);
    sayOnStrip(`PASTED ${fresh.length} \u2014 drag ${fresh.length === 1 ? 'it' : 'them'} into place. UNDO takes ${fresh.length === 1 ? 'it' : 'them'} off.`);
    return true;
  }
  // CTRL + C, X, V AND A on a view. False leaves the key to the browser.
  function elevCtrlKey(k) {
    if (k === 'a') { if (!elevHere().length) return false; elevSetPicks(elevHere()); return true; }
    if (k === 'v') return elevPaste();
    if (!elevCopy()) return false;
    if (k === 'x') { if (!elevDeletePicks()) deleteElevMark(); }
    return true;
  }
