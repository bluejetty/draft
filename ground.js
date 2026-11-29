// THE GROUND (jb, 29 Nov 2026): "for the house i have a grass and dirt, but
// i never actually drew it... i should make an actual GROUND / GRASS object
// maybe like floor? i'd like it to fill in the site area and leave a hole
// for the house location" -- and "then i can move it up and down as a block
// or pick points at corners or on the surface to add elevation points".
//
// ONE PER DRAWING, kept on the file as `drawing.ground`. A drawing with no
// `ground` at all HAS one: it is made for every house, on SITE, filling the
// PROPERTY LINE. The record is written only once the drafter changes it:
//
//   ground: {
//     off:      true            -- DELETED. The 3D has no grass at all.
//     points:   [{x, z}, ...]   -- ITS OWN SHAPE (OBJ/PROP OWN SHAPE). Left
//                                  out, it follows the property line.
//     heightIn: 0               -- the whole ground up (+) or down (-) from
//                                  the house's grade, in inches.
//     dirtFt:   3               -- the dirt under the grass, in feet.
//   }
//
// HOLES the drafter cuts by hand are surfaceOpenings with hostType 'ground'
// (a pond, a patio), as a floor's are. The house's own hole is never stored:
// it is wherever the foundation stands, so it follows the walls.
//
// ELEVATION POINTS ARE NEXT (jb, "later"): each corner of `points`, and
// spots on the surface, will carry their own height and the grass will
// tilt between them. Nothing here reads a point's height yet; a file that
// carries one keeps it (MODEL saves the record as it stands).
//
// Loaded by MODEL.html (paint, pick, OBJ/PROP) and by the ROUGH 3D viewer
// (the grass and dirt), so both read the same ground.
(function () {
  'use strict';

  const SITE_LEVEL_ID = 8;
  const DIRT_FT = 3;
  const DIRT_MIN_FT = 0.5;
  const DIRT_MAX_FT = 20;
  const HEIGHT_MAX_IN = 20 * 12;
  // With no property line drawn: the ground reaches this far past the house.
  const MARGIN_FT = 15;

  const num = v => (Number.isFinite(Number(v)) ? Number(v) : null);
  const isPoint = p => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.z));
  const flat = pts => {
    const G = window.DraftGeometry2D;
    const ring = (G && G.flattenLoop ? G.flattenLoop(pts) : pts) || [];
    return ring.filter(isPoint).map(p => ({ x: Number(p.x), z: Number(p.z) }));
  };

  // THE PROPERTY LINE: the one outline that says it is the lot (`site:
  // true`), the reader lot-sizes.js siteOutlineOf uses -- or, when this file
  // shows a SITE PLAN hologram's lot instead (REGISTRATION's boxes,
  // hologram.js siteLots: a hologram's lot shows while this file has none of
  // its own), that lot where the hologram stands (jb, 29 Nov 2026: a site
  // drawn on its own and brought in as a hologram). Then it is
  // { points, hologram: its id }, not an outline of this file.
  function ownLot(saved) {
    return (Array.isArray(saved && saved.outlines) ? saved.outlines : [])
      .find(o => o && o.site === true && Array.isArray(o.points) && o.points.length >= 3) || null;
  }
  function propertyLine(saved) {
    const own = ownLot(saved);
    const H = window.DraftHologram;
    if (H && H.siteLots && Array.isArray(saved && saved.holograms) && saved.holograms.length) {
      try {
        const lots = H.siteLots(saved);
        const pick = lots.find(l => l.shown && (l.key === 'own' || (Array.isArray(l.points) && l.points.length >= 3)));
        if (pick) return pick.key === 'own' ? own : { points: pick.points, hologram: pick.key, name: pick.name };
        if (lots.length) return null;
      } catch (e) { /* a hologram that will not read leaves this file's own lot */ }
    }
    return own;
  }

  function record(saved) {
    const g = saved && saved.ground;
    return g && typeof g === 'object' ? g : null;
  }
  const isOff = saved => record(saved)?.off === true;
  const hasOwnShape = saved => {
    const g = record(saved);
    return !!g && Array.isArray(g.points) && g.points.filter(isPoint).length >= 3;
  };
  const heightIn = saved => {
    const v = num(record(saved)?.heightIn);
    return v === null ? 0 : Math.max(-HEIGHT_MAX_IN, Math.min(HEIGHT_MAX_IN, v));
  };
  const dirtFt = saved => {
    const v = num(record(saved)?.dirtFt);
    return v === null || v <= 0 ? DIRT_FT : Math.max(DIRT_MIN_FT, Math.min(DIRT_MAX_FT, v));
  };

  // THE GROUND'S EDGE as a plan ring: its own shape, else the property line,
  // else null (the 3D falls back to MARGIN_FT round the house). Deleted, null.
  function ring(saved) {
    if (isOff(saved)) return null;
    if (hasOwnShape(saved)) return flat(record(saved).points);
    const lot = propertyLine(saved);
    return lot ? flat(lot.points) : null;
  }
  // Where the edge comes from, in the words OBJ/PROP shows.
  function source(saved) {
    if (hasOwnShape(saved)) return 'own';
    const lot = propertyLine(saved);
    return lot ? (lot.hologram ? 'hologram' : 'lot') : 'house';
  }

  // THE HOLES CUT BY HAND (hostType 'ground'), as plan rings.
  function handHoles(saved) {
    return (Array.isArray(saved && saved.surfaceOpenings) ? saved.surfaceOpenings : [])
      .filter(h => h && h.hostType === 'ground' && Array.isArray(h.points) && h.points.length >= 3)
      .map(h => flat(h.points)).filter(r => r.length >= 3);
  }

  // A box MARGIN_FT round a plan box, as a ring: the ground with no lot.
  function marginRing(box) {
    return [{ x: box.minX - MARGIN_FT, z: box.minZ - MARGIN_FT }, { x: box.maxX + MARGIN_FT, z: box.minZ - MARGIN_FT },
      { x: box.maxX + MARGIN_FT, z: box.maxZ + MARGIN_FT }, { x: box.minX - MARGIN_FT, z: box.maxZ + MARGIN_FT }];
  }

  // A press at a plan point: inside the ring and in none of the holes.
  function inside(r, pt) {
    if (!r || r.length < 3) return false;
    let isIn = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1) {
      const a = r[i], b = r[j];
      if ((a.z > pt.z) !== (b.z > pt.z) && pt.x < ((b.x - a.x) * (pt.z - a.z)) / (b.z - a.z) + a.x) isIn = !isIn;
    }
    return isIn;
  }

  window.DraftGround = Object.freeze({
    SITE_LEVEL_ID, DIRT_FT, DIRT_MIN_FT, DIRT_MAX_FT, HEIGHT_MAX_IN, MARGIN_FT,
    propertyLine, record, isOff, hasOwnShape, heightIn, dirtFt, ring, source, handHoles, marginRing, inside,
  });
})();
