// DECK FINISHES -- what a deck's walking surface and its sides are made of
// and painted, and the colours a railing may take.
//
// jb, 5 Dec 2026: "for the ext railings i was thinking that would be a nice
// thing to allow the real estate agent, contractors to change the colors,
// and type ... also should have ablility to change the side surfaces of a ext
// deck and also the walking surface changeable color/surface".
//
// ON THE DECK'S FLOOR RECORD, only what was picked (the record rule: a deck
// nobody has touched carries no key and is the wood it always was):
//
//   deckTop        'composite' | 'vinyl'           (unset: 'wood')
//   deckTopColor   '#rrggbb'                       (unset: the material's first)
//   deckSide       'composite' | 'painted'         (unset: 'wood')
//   deckSideColor  '#rrggbb'                       (unset: the material's first)
//
// THE SIDES are the deck's own edge (its rim) and the DECK SKIRT under it;
// a deck stair's stringers and risers go with them, its treads with the top.
// Colours and surfaces show in 3D. The elevations are ink.
//
// PURE: no DOM. MODEL's OBJ / PROP, the EXT. FINISH page and the 3D page all
// read the lists from here, so the three offer the same choices.
if (!window.DraftDeckFinishes) {
(() => {
  // The deck wood the house has always been drawn in (viewer COLOURS.deck).
  const DECK_WOOD = '#b09674';
  const WOODS = Object.freeze([['NATURAL', DECK_WOOD], ['CEDAR', '#a8734a'], ['BROWN', '#7a5a3c'], ['WEATHERED', '#9a958c'], ['WHITE', '#f4f2ec'], ['SLATE', '#4a5058'], ['BLACK', '#2b2d30']]);
  const COMPOSITES = Object.freeze([['GREY', '#8d8a84'], ['DRIFTWOOD', '#b3a38c'], ['WALNUT', '#6f5238'], ['CHARCOAL', '#4a4a48'], ['WHITE', '#f4f2ec'], ['SLATE', '#4a5058'], ['BLACK', '#2b2d30']]);
  const VINYLS = Object.freeze([['GREY', '#9a9a96'], ['SAND', '#c9b996'], ['SLATE', '#5f6a6a'], ['WHITE', '#e4e2dc'], ['BLACK', '#2b2d30']]);
  const PAINTS = Object.freeze([['WHITE', '#f4f2ec'], ['GREY', '#9a9ea2'], ['SLATE', '#4a5058'], ['BLACK', '#2b2d30']]);

  // THE WALKING SURFACE. `boards`: laid in boards (the 3D shows the gaps).
  const TOPS = Object.freeze([
    Object.freeze({ id: 'wood', label: 'WOOD', colours: WOODS, boards: true }),
    Object.freeze({ id: 'composite', label: 'COMPOSITE', colours: COMPOSITES, boards: true }),
    Object.freeze({ id: 'vinyl', label: 'VINYL MEMBRANE', colours: VINYLS, boards: false }),
  ]);
  // THE SIDES: the rim and the skirt.
  const SIDES = Object.freeze([
    Object.freeze({ id: 'wood', label: 'WOOD', colours: WOODS }),
    Object.freeze({ id: 'composite', label: 'COMPOSITE FASCIA', colours: COMPOSITES }),
    Object.freeze({ id: 'painted', label: 'PAINTED', colours: PAINTS }),
  ]);
  // A RAILING'S COLOURS. DEFAULT is the railing's own (railings.js spec).
  const RAIL_COLOURS = Object.freeze([['WHITE', '#f4f2ec'], ['BLACK', '#2b2d30'], ['BRONZE', '#5a4632'],
    ['GREY', '#8a8f94'], ['CEDAR', '#a8734a'], ['NATURAL', '#b0926c']]);

  // A deck board: 5 1/2" wide, 1/4" apart.
  const BOARDS = Object.freeze({ boardIn: 5.5, gapIn: 0.25 });
  // The 3D texture the boards wear (viewer/finish-texture.js 'deckboards').
  const BOARDS_FINISH = Object.freeze({ id: 'deck_boards', name: 'DECK BOARDS', pattern: 'deckboards',
    params: Object.freeze([{ key: 'boardIn', in: BOARDS.boardIn }, { key: 'gapIn', in: BOARDS.gapIn }]) });

  const hexColour = v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : null);
  const topById = id => TOPS.find(t => t.id === id) || TOPS[0];
  const sideById = id => SIDES.find(t => t.id === id) || SIDES[0];

  // WHAT A DECK WEARS, every answer filled in.
  const topOf = deck => {
    const m = topById(deck && deck.deckTop);
    return { id: m.id, label: m.label, boards: m.boards, colour: hexColour(deck && deck.deckTopColor) || m.colours[0][1] };
  };
  const sideOf = deck => {
    const m = sideById(deck && deck.deckSide);
    return { id: m.id, label: m.label, colour: hexColour(deck && deck.deckSideColor) || m.colours[0][1] };
  };
  // THE PATCH that sets a material (and drops a colour it does not offer,
  // so a grey composite turned back to wood is natural wood, not grey wood),
  // or a colour. Nulls are "take the key off".
  const topPatch = (deck, { id, colour } = {}) => {
    const out = {};
    const m = id != null ? topById(id) : topById(deck && deck.deckTop);
    if (id != null) out.deckTop = m.id === 'wood' ? null : m.id;
    const keep = colour !== undefined ? hexColour(colour) : hexColour(deck && deck.deckTopColor);
    const offered = keep && m.colours.some(([, h]) => h === keep);
    if (colour !== undefined) out.deckTopColor = keep && keep !== m.colours[0][1] ? keep : null;
    else if (id != null && keep && !offered) out.deckTopColor = null;
    return out;
  };
  const sidePatch = (deck, { id, colour } = {}) => {
    const out = {};
    const m = id != null ? sideById(id) : sideById(deck && deck.deckSide);
    if (id != null) out.deckSide = m.id === 'wood' ? null : m.id;
    const keep = colour !== undefined ? hexColour(colour) : hexColour(deck && deck.deckSideColor);
    const offered = keep && m.colours.some(([, h]) => h === keep);
    if (colour !== undefined) out.deckSideColor = keep && keep !== m.colours[0][1] ? keep : null;
    else if (id != null && keep && !offered) out.deckSideColor = null;
    return out;
  };
  // A record's fields as the file keeps them (drawing-format.js).
  const clean = raw => {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    if (TOPS.some(t => t.id === raw.deckTop) && raw.deckTop !== 'wood') out.deckTop = raw.deckTop;
    if (hexColour(raw.deckTopColor)) out.deckTopColor = hexColour(raw.deckTopColor);
    if (SIDES.some(t => t.id === raw.deckSide) && raw.deckSide !== 'wood') out.deckSide = raw.deckSide;
    if (hexColour(raw.deckSideColor)) out.deckSideColor = hexColour(raw.deckSideColor);
    return out;
  };

  // THE RAILINGS OF A DECK: guards on its storey with an end on or inside
  // its edge (within `tolFt`) -- a guard down a deck stair off it starts on
  // its edge, so it counts.
  const distSeg = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
  };
  const inside = (p, pts) => {
    let inn = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
      const a = pts[i], b = pts[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inn = !inn;
    }
    return inn;
  };
  const onDeck = (p, deck, tolFt) => {
    const pts = deck && Array.isArray(deck.points) ? deck.points : [];
    if (pts.length < 3) return false;
    return inside(p, pts) || pts.some((a, i) => distSeg(p, a, pts[(i + 1) % pts.length]) <= tolFt);
  };
  const railingsOfDeck = (deck, railings, { tolFt = 0.75 } = {}) => {
    if (!deck) return [];
    return (railings || []).filter(r => r && r.start && r.end && Number(r.levelId) === Number(deck.levelId)
      && r.kind !== 'handrail' && (onDeck(r.start, deck, tolFt) || onDeck(r.end, deck, tolFt)));
  };

  window.DraftDeckFinishes = Object.freeze({
    DECK_WOOD, TOPS, SIDES, RAIL_COLOURS, BOARDS, BOARDS_FINISH,
    hexColour, topById, sideById, topOf, sideOf, topPatch, sidePatch, clean, railingsOfDeck, onDeck,
  });
})();
}
