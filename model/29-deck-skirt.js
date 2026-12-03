// MODEL.html's page script, part 29: DECK SKIRT, on a deck's OBJ / PROP.
//
// jb, 2 Dec 2026: "for the 'DECK FLOOR' in OBJ PROP can we have a cover
// peice for the underside of the deck (maybe 1/2" in at the underside of the
// deck to create a small shadow to identify underside and then a flat peice
// sam color as the deck that goes to 2" above grade" -- "make it 1.5"
// similar to the window well" -- for a front deck "to look nice from
// street", less for the back: so ON / OFF per deck, OFF to start.
//
// deck-skirt.js holds what a skirt is and every number; the elevations,
// sections and 3D draw it (cut-view.js deckSkirtBuilds). This part is the
// OBJ / PROP row and THE GROUND UNDER IT: the GROUND's own height (model/24)
// at the lowest point along the skirt, kept on the deck as
// `deckSkirtGradeIn` so the views -- which have no ground of their own to
// ask -- stop it 2" over the grass. It follows the ground as it changes.
//
// Loaded after part 26 and sharing the page's scope: drawing, modelEpoch,
// applyToItems.

(() => {
  const SKX = () => window.DraftDeckSkirt;
  const SKG = () => window.DraftGeometry2D;

  const skDecksOf = () => {
    if (!drawing || !SKG() || !SKG().deckFloors) return [];
    try { return SKG().deckFloors(drawing.floors || [], drawing.walls || []); } catch (e) { return []; }
  };
  const skRunsOf = deck => {
    const levelId = Number(deck.levelId);
    const walls = (drawing?.walls || []).filter(w => w && w.start && w.end
      && Number(w.levelId) === levelId && (w.view || 'plan') === 'plan');
    const stairs = (drawing?.deckStairs || []).filter(s => s && Number(s.levelId) === levelId);
    return SKX().runs(deck, { walls, stairs });
  };
  const skGroundInAt = p => {
    const GM = window.ModelGround;
    if (GM && typeof GM.heightAt === 'function') {
      const v = GM.heightAt(p);
      if (Number.isFinite(v)) return v;
    }
    return 0;
  };
  // THE LOWEST GROUND ALONG THE SKIRT, so it never stands off the grass.
  const skSettle = deck => {
    if (!SKX() || !SKX().isOn(deck)) return false;
    const pts = SKX().samplePoints(skRunsOf(deck));
    if (!pts.length) return false;
    const g = Math.round(Math.min(...pts.map(skGroundInAt)) * 16) / 16;
    if (deck.deckSkirtGradeIn === g) return false;
    deck.deckSkirtGradeIn = g;
    return true;
  };
  let skSettledEpoch = -1;
  const skSettleAll = () => {
    const epoch = typeof modelEpoch !== 'undefined' ? modelEpoch : 0;
    if (skSettledEpoch === epoch) return;
    skSettledEpoch = epoch;
    skDecksOf().forEach(skSettle);
  };

  // ── OBJ / PROP: DECK SKIRT ON / OFF ─────────────────────────────────────
  // `propRow` and `applyToItems` are part 15's; it hands them in.
  const skRow = (floors, { propRow, applyToItems }) => {
    if (!SKX() || !floors.length) return null;
    const ons = floors.map(f => SKX().isOn(f));
    const said = ons.every(Boolean) ? 'on' : ons.some(Boolean) ? null : 'off';
    const box = propRow('DECK SKIRT', [['on', 'ON'], ['off', 'OFF']], said, id => {
      applyToItems(floors, { deckSkirt: id === 'on' });
      if (id === 'on') floors.forEach(skSettle);
    });
    if (box && box.dataset) box.dataset.propRow = 'deck-skirt';
    return box;
  };

  window.ModelDeckSkirt = Object.freeze({ settle: skSettle, settleAll: skSettleAll, paint: () => skSettleAll(), row: skRow, runsOf: skRunsOf });
})();
