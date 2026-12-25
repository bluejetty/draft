// ── LEAVE A COPY BEHIND: K WHILE DRAGGING (jb, 24 Dec 2026) ───────────────
//
// "in archicad if i press C (copy i can MOVE and item and leave one behind in
// the original position. maybe we can do the same thing but a different
// command". COPY's own key (K), tapped with a move still in hand: the button
// coming up puts a copy where it was let go and the original back where it
// stood. Tapped again it is a plain move. CTRL was the first pick and cannot
// be it: held in a drag it is SNAP OFF, SHIFT is the T-square, ALT lets a
// corner go.
//
// THE MOVE IS LET FINISH FIRST, by whichever release owns it, so every snap,
// typed length (R) and catch lands it as it always does. What stands there is
// then taken, the move undone, and the copies laid: one UNDO takes them back,
// and nothing joined to the original is ever pulled out of place.
(() => {
  const SELECT_KINDS = ['wall', 'group', 'items', 'fixture', 'fixtures', 'opening',
    'elevator', 'sign', 'windowwell', 'deckstair', 'holebody'];
  const MOVE_KINDS = ['selection', 'fixture', 'fixtures', 'opening', 'sign', 'windowwell', 'deckstair'];
  let leaving = false;
  let cursorWas = '';

  const inHand = () => {
    if (typeof moveDrag !== 'undefined' && moveDrag && moveDrag.active && SELECT_KINDS.includes(moveDrag.kind)) return moveDrag;
    const d = typeof moveState !== 'undefined' && moveState ? moveState.drag : null;
    return d && MOVE_KINDS.includes(d.kind) ? d : null;
  };
  const setLeaving = on => {
    if (leaving === on) return;
    leaving = on;
    if (on) { cursorWas = canvas.style.cursor; canvas.style.cursor = 'copy'; }
    else canvas.style.cursor = cursorWas;
  };
  // WHAT IS PICKED, AND WHAT STANDS ON ITS WALLS: a move carries the doors,
  // windows and fixtures, so its copy has them too.
  const taken = d => {
    const out = selection.length ? selection.slice()
      : d.opening ? [{ type: 'fenestration', item: d.opening }]
        : d.fixture ? [{ type: 'fixture', item: d.fixture }] : [];
    const has = item => out.some(entry => entry.item === item);
    const on = new Set(out.filter(entry => entry.type === 'wall').map(entry => String(entry.item.id)));
    if (on.size) {
      (drawing.fenestrations || []).forEach(item => {
        if (on.has(String(item.wallId)) && !has(item)) out.push({ type: 'fenestration', item });
      });
      (drawing.fixtures || []).forEach(item => {
        if (item.wallId != null && on.has(String(item.wallId)) && !has(item)) out.push({ type: 'fixture', item });
      });
    }
    return out;
  };
  // THE COPY OF AN ASSEMBLY IS AN ASSEMBLY, when every piece of it came.
  const regroup = pairs => {
    const made = new Map(pairs.map(p => [`${p.type}:${p.from}`, p.item.id]));
    const whole = groups().filter(g => (g.members || []).length
      && g.members.every(m => made.has(`${m.type}:${m.id}`)));
    if (!whole.length) return;
    const before = groups().slice();
    whole.forEach(g => {
      const n = nextGroupNumber();
      drawing.groups.push({ ...JSON.parse(JSON.stringify(g)), id: `group-${n}`,
        members: g.members.map(m => ({ type: m.type, id: made.get(`${m.type}:${m.id}`) })) });
      drawing.nextGroupId = n + 1;
    });
    undoStack.push(assemblyUndoStep(before));
  };
  const leave = (d, markStep) => {
    const since = () => undoStack.length && undoStack[undoStack.length - 1] !== markStep;
    if (!since()) return;                       // it never moved
    const entries = taken(d);
    const lent = held;
    const picked = selection.slice();
    selection.splice(0, selection.length, ...entries);
    const n = copySelection();
    const copies = held;
    held = lent;
    selection.splice(0, selection.length, ...picked);
    if (!n) return;                             // COPY said why; it stays a move
    // THE FOOTPRINT'S QUESTION is about a wall that left; this one did not.
    if (footprintCard && !footprintCard.hidden) { footprintPending = null; footprintCard.hidden = true; }
    while (since()) undoOnce();
    moveTyped = null;
    const mark = undoStack.length;
    const pairs = [];
    held = copies;
    const laid = pasteHeld({ nudge: false, stay: true, pairs });
    held = lent;
    if (laid) regroup(pairs);
    if (undoStack.length - mark > 1) undoStack.push({ kind: 'batch', steps: undoStack.splice(mark) });
    syncAssembly();
    stripRefresh();
    sayOnStrip(laid ? 'COPIED: the original stayed where it was, and the copy is picked. UNDO takes the copy away.'
      : 'Nothing in the selection can be copied, so it was left where it was.');
    paint();
  };

  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') { setLeaving(false); return; }
    const kb = window.DraftKeyboard;
    const key = window.DraftToolRoster?.bindings().copy;
    if (!kb || !key || event.repeat || modalUp() || !inHand() || !kb.eventMatchesBinding(event, key)) return;
    if (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    setLeaving(!leaving);
    sayOnStrip(leaving ? `COPY: let go and the original stays where it was. ${key} again for a plain move.`
      : 'MOVE: a plain move again, no copy.');
  }, true);
  window.addEventListener('pointerdown', () => setLeaving(false), true);
  window.addEventListener('pointercancel', () => setLeaving(false), true);
  window.addEventListener('pointerup', () => {
    if (!leaving) return;
    setLeaving(false);
    const d = inHand();
    if (!d || !drawing) return;
    const markStep = undoStack[undoStack.length - 1];
    setTimeout(() => leave(d, markStep), 0);    // after the release that owns the drag
  }, true);
})();
