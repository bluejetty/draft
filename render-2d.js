// 2D overlay painters extracted pure from the Model Space: canvas context,
// world→screen transform, the thing to draw, and an env object naming every
// outside dependency — no component state, no THREE, no DOM beyond the ctx.
// Draw order stays with the caller; these paint exactly one thing each.
if (!window.DraftRender2D) {
(() => {
  function drawWallSeg2D(ctx, toS, seg, preview, joins, mode, env) {
    // The wall's own two colours, resolved once. Fallbacks are the literals
    // this painter hardcoded before the roles existed, which are exactly the
    // DAY values -- so a caller that supplies no colours keeps the look it
    // has today rather than painting undefined (transparent black).
    //
    // Why it mattered: on the night skin the edge literal '#1d1f20' IS the
    // page colour. Contrast 1.00. Every end cap crossing bare paper was drawn
    // in invisible ink, and the wall read as a bare white slab.
    //
    // Material fills (concrete, insulation) are deliberately NOT skinned. They
    // are a legend, not a theme: a concrete wall has to read as concrete on
    // both skins, so those keep their own colours.
    const wallColors    = env.colors || {};
    const wallFill      = wallColors.wall            || '#ffffff';
    const wallFillPrev  = wallColors.wallPreview     || 'rgba(255,255,255,0.8)';
    const wallEdge      = wallColors.wallEdge        || '#1d1f20';
    const wallEdgePrev  = wallColors.wallEdgePreview || 'rgba(29,31,32,0.45)';
    // SOLID WALLS, for a Real Estate plan (Movie, 1 Oct: "the walls should be
    // SOLID FILL on the REAL ESTATE PLANS ... Construction plans only lines
    // and not filled walls"). Every layer is filled with the edge ink, and no
    // material pattern is drawn: a listing reads walls as black, not as studs
    // and concrete.
    const solidWalls    = env.solid === true;
    const wtDef = (window.DraftWallTypes && window.DraftWallTypes.isCustomWall(seg) ? window.DraftWallTypes.wallTypeOf(seg) : (env.wallTypes.find(w => w.id === (seg.wallType || 'stud_2x6')) || env.wallTypes[1]));
    const totalFt = wtDef.totalIn / 12;
    const half = totalFt / 2;

    // Reference-line offset: where does the drawn line sit on the wall assembly?
    // 'left'   → drawn line = exterior left face;  wall body fills to the right (+perp)
    // 'right'  → drawn line = exterior right face; wall body fills to the left (−perp)
    // 'center' → drawn line = centreline; fills symmetrically on both sides
    const refLine  = seg.refLine || 'center';
    // OFFSET FROM LINE (wall-types.js wallLineShiftFt) pushes the body off it.
    const startOff = (refLine === 'left' ? 0 : refLine === 'right' ? -totalFt : -half) + (window.DraftWallTypes && window.DraftWallTypes.wallLineShiftFt ? window.DraftWallTypes.wallLineShiftFt(seg) : 0);
    const endOff   = startOff + totalFt;

    const dx = seg.end.x - seg.start.x, dz = seg.end.z - seg.start.z;
    const len = Math.sqrt(dx*dx + dz*dz);
    if (len < 0.001) return;

    const nx = -dz / len, nz = dx / len; // perp normal
    const wp = (pt, across) => ({ x: pt.x + nx*across, z: pt.z + nz*across });

    const alpha = preview ? 0.45 : 1;

    const wallMetrics = wall => {
      const def = (window.DraftWallTypes && window.DraftWallTypes.isCustomWall(wall) ? window.DraftWallTypes.wallTypeOf(wall) : (env.wallTypes.find(w => w.id === (wall.wallType || 'stud_2x6')) || env.wallTypes[1]));
      const total = def.totalIn / 12;
      const mid = total / 2;
      const ref = wall.refLine || 'center';
      const first = (ref === 'left' ? 0 : ref === 'right' ? -total : -mid) + (window.DraftWallTypes && window.DraftWallTypes.wallLineShiftFt ? window.DraftWallTypes.wallLineShiftFt(wall) : 0);
      // THE FACES THIS PLAN SHOWS (jb, 19 Nov 2026: "when i added the T in
      // the foundation it cut out some of the wall"). A foundation type with
      // slices hidden on this plan (the stock 8" CONC + 2X6 BSMT shows only
      // its concrete on FOUNDATION) keeps their room, so a wall teed into it
      // has to stop at the face that is DRAWN, not at the hidden lining's
      // face 6" short of it.
      let shownFirst = first, shownLast = first + total;
      const planKind = env.slicePlan || null;
      const WT = window.DraftWallTypes;
      if (planKind && WT?.sliceShows && Array.isArray(def.layers)) {
        const layers = wall.sliceFlip === true && def.user ? [...def.layers].reverse() : def.layers;
        let at = first, lo = null, hi = null;
        layers.forEach(layer => {
          const to = at + layer.in / 12;
          if (WT.sliceShows(layer, planKind)) { if (lo == null) lo = at; hi = to; }
          at = to;
        });
        if (lo != null) { shownFirst = lo; shownLast = hi; }
      }
      return { total, first, last: first + total, shownFirst, shownLast };
    };
    // `flip` IS FOR TWO WALLS THAT BOTH START, OR BOTH END, AT THE CORNER
    // (Movie, 20 Oct: "i trimed it and also tried to just attach the nodes and
    // when it blends the corner it wraps it funny it should be a 90 black line
    // corner on each corner not how it looks folded over"). A face's `first`
    // and `last` are measured off each wall's own start-to-end normal, so the
    // faces line up only when one wall runs INTO the corner and the other runs
    // OUT of it -- the chain a drafter draws. Trim a corner, or join two loose
    // ends, and both can point away from it (or both into it): then this wall's
    // first face meets the other's LAST, and pairing them first-to-first folds
    // the corner over itself.
    const otherOffset = (across, other, flip = false) => {
      const metric = wallMetrics(other);
      // Match every layer edge from its nearest physical face, not from the
      // authored reference line. This carries an ICF's layer edge correctly
      // between left-, centre-, and right-referenced walls of any thickness.
      const distFromFirst = across - startOff;
      const distFromLast = endOff - across;
      const mapped = flip
        ? (distFromFirst <= distFromLast ? metric.last - distFromFirst : metric.first + distFromLast)
        : (distFromFirst <= distFromLast ? metric.first + distFromFirst : metric.last - distFromLast);
      return Math.max(metric.first, Math.min(metric.last, mapped));
    };
    const pointOnWall = (wall, at, across) => {
      const dxWall = wall.end.x - wall.start.x, dzWall = wall.end.z - wall.start.z;
      const wallLen = Math.sqrt(dxWall * dxWall + dzWall * dzWall);
      if (wallLen < 0.001) return null;
      const nxWall = -dzWall / wallLen, nzWall = dxWall / wallLen;
      const vertex = at === 'start' ? wall.start : wall.end;
      return { x: vertex.x + nxWall * across, z: vertex.z + nzWall * across };
    };
    const lineIntersection = (origin, dxA, dzA, otherOrigin, dxB, dzB) => {
      const den = dxA * dzB - dzA * dxB;
      if (Math.abs(den) < 0.001) return null;
      const rx = otherOrigin.x - origin.x, rz = otherOrigin.z - origin.z;
      const t = (rx * dzB - rz * dxB) / den;
      return { x: origin.x + t * dxA, z: origin.z + t * dzA };
    };

    // Return a clipped endpoint and whether the join is genuinely resolved.
    // A cap is only suppressed when this returns true for both assembly faces.
    const joinPoint = (pt, across) => {
      const fallback = wp(pt, across);
      if (!joins || !joins.has(pt)) return { point: fallback, resolved: false };
      const join = joins.get(pt);
      if (!join || join.type === 'none') return { point: fallback, resolved: false };

      const at = pt === seg.start ? 'start' : pt === seg.end ? 'end' : null;
      if (!at) return { point: fallback, resolved: false };

      const dxOut = (at === 'start' ? seg.end.x - seg.start.x : seg.start.x - seg.end.x);
      const dzOut = (at === 'start' ? seg.end.z - seg.start.z : seg.start.z - seg.end.z);
      const outLen = Math.sqrt(dxOut * dxOut + dzOut * dzOut);
      if (outLen < 0.001) return { point: fallback, resolved: false };
      const currentOrigin = wp(pt, across);

      if (join.type === 'tee') {
        if (join.host.some(entry => entry.seg === seg)) {
          return { point: fallback, resolved: true };
        }
        if (join.stem.seg !== seg) return { point: fallback, resolved: false };
        const host = join.host[0];
        const hdx = host.seg.end.x - host.seg.start.x, hdz = host.seg.end.z - host.seg.start.z;
        const hLen = Math.sqrt(hdx * hdx + hdz * hdz);
        if (hLen < 0.001) return { point: fallback, resolved: false };
        const hNormalX = -hdz / hLen, hNormalZ = hdx / hLen;
        const hostMetric = wallMetrics(host.seg);
        const stemSide = hNormalX * dxOut / outLen + hNormalZ * dzOut / outLen;
        const hostAcross = stemSide >= 0 ? hostMetric.shownLast : hostMetric.shownFirst;
        const hostOrigin = pointOnWall(host.seg, host.at, hostAcross);
        const ix = hostOrigin && lineIntersection(currentOrigin, dxOut, dzOut, hostOrigin, hdx, hdz);
        // A STEM A HAIR OFF ITS HOST (jb, 14 Dec 2026: two dark lines right
        // across every plan that nothing picks): a wall ending on another at
        // a fraction of a degree met the host's face hundreds of feet away,
        // and its faces were drawn all the way there. Held to the miter's
        // own limit: past it the stem keeps its square end.
        const teeLimit = Math.max(totalFt, hostMetric.total) * 8;
        return ix && Math.hypot(ix.x - pt.x, ix.z - pt.z) <= teeLimit
          ? { point: ix, resolved: true } : { point: fallback, resolved: false };
      }
      if (join.type === 'continuation' || join.type === 'multi') {
        // Continuous hosts and cross intersections do not have an exposed
        // cap. Their boundary lines remain square/continuous at the vertex.
        return { point: fallback, resolved: true };
      }

      const otherEntry = join.entries.find(entry => entry.seg !== seg);
      if (!otherEntry) return { point: fallback, resolved: false };
      const other = otherEntry.seg;
      const otherAt = otherEntry.at;
      const odxOut = (otherAt === 'start' ? other.end.x - other.start.x : other.start.x - other.end.x);
      const odzOut = (otherAt === 'start' ? other.end.z - other.start.z : other.start.z - other.end.z);
      const otherOrigin = pointOnWall(other, otherAt, otherOffset(across, other, otherAt === at));
      const ix = otherOrigin && lineIntersection(currentOrigin, dxOut, dzOut, otherOrigin, odxOut, odzOut);
      if (!ix) return { point: fallback, resolved: false };
      const miterLen = Math.sqrt((ix.x - pt.x) ** 2 + (ix.z - pt.z) ** 2);
      const limit = Math.max(totalFt, wallMetrics(other).total) * 8;
      return miterLen <= limit ? { point: ix, resolved: true } : { point: fallback, resolved: false };
    };
    const joinTransitions = pt => {
      if (!joins || !joins.has(pt)) return [];
      const join = joins.get(pt);
      const at = pt === seg.start ? 'start' : pt === seg.end ? 'end' : null;
      if (!at || !join) return [];
      let peer = null;
      if (join.type === 'continuation') {
        peer = join.entries.find(entry => entry.seg !== seg) || null;
      } else if (join.type === 'tee' && join.host.some(entry => entry.seg === seg)) {
        peer = join.host.find(entry => entry.seg !== seg) || null;
      }
      if (!peer) return [];

      // When continuous host profiles differ, leave only the exposed face
      // transition visible. A full cap would cut straight through the other
      // wall; no transition at all leaves the wider profile open.
      const peerMetric = wallMetrics(peer.seg);
      const peerDx = peer.seg.end.x - peer.seg.start.x;
      const peerDz = peer.seg.end.z - peer.seg.start.z;
      const peerLen = Math.hypot(peerDx, peerDz);
      if (peerLen < 0.001) return [];
      const peerNormalX = -peerDz / peerLen, peerNormalZ = peerDx / peerLen;
      const samePhysicalNormal = nx * peerNormalX + nz * peerNormalZ >= 0;
      // A collinear continuation may be authored in either direction. Match
      // faces by their physical normal, not by the local start/end label, so
      // equal wall profiles stay seamless when one segment is drawn backwards.
      const pairs = samePhysicalNormal
        ? [[startOff, peerMetric.first], [endOff, peerMetric.last]]
        : [[startOff, peerMetric.last], [endOff, peerMetric.first]];
      return pairs.flatMap(([ownAcross, peerAcross]) => {
        const own = wp(pt, ownAcross);
        const other = pointOnWall(peer.seg, peer.at, peerAcross);
        if (!other || Math.hypot(own.x - other.x, own.z - other.z) < 0.0001) return [];
        return [{ own, other }];
      });
    };

    // ── THE SLICES THIS PLAN SHOWS (jb, 16 Nov 2026) ──────────────────────
    // A made type lists its layers outside to inside; `sliceFlip` turns them
    // round on a wall drawn the other way. A foundation type hides slices
    // per plan (env.slicePlan 'fdn' on FOUNDATION, 'bsmt' on BASEMENT): the
    // hidden ones keep their room, so what shows stands where it always does.
    const WTs = window.DraftWallTypes;
    const ordered = seg.sliceFlip === true && wtDef.user ? [...wtDef.layers].reverse() : wtDef.layers;
    const slicePlan = env.slicePlan || null;
    const sliceOn = layer => !slicePlan || !WTs?.sliceShows || WTs.sliceShows(layer, slicePlan);
    const bands = [];
    ordered.reduce((at, layer) => {
      bands.push({ layer, from: at, to: at + layer.in / 12, on: sliceOn(layer) });
      return at + layer.in / 12;
    }, startOff);
    const shownBands = bands.filter(band => band.on);
    if (!shownBands.length) return;
    const shownFrom = shownBands[0].from, shownTo = shownBands[shownBands.length - 1].to;

    // Draw each layer fill
    let offset = startOff;
    ordered.forEach(layer => {
      const layerFt = layer.in / 12;
      const nextOff = offset + layerFt;
      if (!sliceOn(layer)) { offset = nextOff; return; }

      const p0 = toS(joinPoint(seg.start, offset).point), p1 = toS(joinPoint(seg.end,   offset).point);
      const p2 = toS(joinPoint(seg.end,   nextOff).point),p3 = toS(joinPoint(seg.start, nextOff).point);

      if (mode !== 'stroke') {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(p0.x,p0.y); ctx.lineTo(p1.x,p1.y);
        ctx.lineTo(p2.x,p2.y); ctx.lineTo(p3.x,p3.y);
        ctx.closePath();

        const madeHatch = !solidWalls && !['stud', 'concrete', 'insulation'].includes(layer.fill)
          ? shapeHatchOf(layer.fill) : null;
        if (solidWalls) {
          ctx.fillStyle = wallEdge;
          ctx.fill();
        } else if (madeHatch) {
          // A MADE SLICE'S HATCH OR SHADE: a SHAPE hatch, painted the way a
          // shape paints it, inside the slice.
          const quad = [p0, p1, p2, p3];
          ctx.fillStyle = madeHatch.fill || (preview ? wallFillPrev : wallFill);
          ctx.fill();
          if (madeHatch.dots) dotScreen(ctx, quad);
          if (madeHatch.finish) finishScreen(ctx, toS, quad, madeHatch.finish);
        } else if (layer.fill === 'stud') {
          ctx.fillStyle = preview ? wallFillPrev : wallFill;
          ctx.fill();
        } else if (layer.fill === 'concrete') {
          ctx.fillStyle = `rgba(182,182,182,${alpha})`;
          ctx.fill();
          ctx.clip();
          ctx.strokeStyle = `rgba(90,90,90,${alpha * 0.45})`;
          ctx.lineWidth = 0.7;
          const xs = [p0.x,p1.x,p2.x,p3.x], ys = [p0.y,p1.y,p2.y,p3.y];
          const x0 = Math.min(...xs)-6, x1 = Math.max(...xs)+6;
          const y0 = Math.min(...ys)-6, y1 = Math.max(...ys)+6;
          const span = Math.max(x1-x0, y1-y0)+12;
          const step = 5;
          ctx.beginPath();
          for (let i = -span; i < span*2; i += step) {
            ctx.moveTo(x0+i, y0); ctx.lineTo(x0+i-(y1-y0), y1); // NE
            ctx.moveTo(x0+i, y1); ctx.lineTo(x0+i+(y1-y0), y0); // NW
          }
          ctx.stroke();
        } else if (layer.fill === 'insulation') {
          ctx.fillStyle = `rgba(205,228,248,${alpha})`;
          ctx.fill();
          ctx.clip();
          ctx.strokeStyle = `rgba(70,130,200,${alpha * 0.4})`;
          ctx.lineWidth = 0.7;
          const xs = [p0.x,p1.x,p2.x,p3.x], ys = [p0.y,p1.y,p2.y,p3.y];
          const x0 = Math.min(...xs)-6, y0 = Math.min(...ys)-6, y1 = Math.max(...ys)+6;
          const span = Math.max(Math.max(...xs)-x0, y1-y0)+12;
          const step = 5;
          ctx.beginPath();
          for (let i = -span; i < span*2; i += step) {
            ctx.moveTo(x0+i, y0); ctx.lineTo(x0+i-(y1-y0), y1);
          }
          ctx.stroke();
        }

        ctx.restore();
      }
      offset = nextOff;
    });

    if (mode === 'fill') return;

    // ── WHERE ANOTHER WALL MELDS INTO THIS ONE, ITS FACE LINE BREAKS ──────
    //
    // Movie, 5 Oct: "when the trim happens i'd like the walls to 'meld'
    // together", and "2 interior wall that cross or meet at corner should
    // meld". A partition teed into this wall leaves no line across its own
    // mouth -- the face on ITS side stops at the partition's two faces -- and
    // where two walls cross (a multi of four pieces, see geometry-2d's
    // meldPieces) every line of this piece stops at the other wall's faces,
    // so the crossing reads as one open junction.
    //
    // As distances along this piece from its START, per boundary offset.
    const segDir = { x: dx / len, z: dz / len };
    const gapsFor = across => {
      const gaps = [];
      [seg.start, seg.end].forEach(pt => {
        if (!joins || !joins.has(pt)) return;
        const join = joins.get(pt);
        const atStart = pt === seg.start;
        // Away from this vertex, along this piece.
        const away = atStart ? segDir : { x: -segDir.x, z: -segDir.z };
        let crossers = [];
        if (join.type === 'tee' && join.host.some(entry => entry.seg === seg)) {
          const stem = join.stem;
          const out = { x: (stem.at === 'start' ? stem.seg.end.x - stem.seg.start.x : stem.seg.start.x - stem.seg.end.x),
            z: (stem.at === 'start' ? stem.seg.end.z - stem.seg.start.z : stem.seg.start.z - stem.seg.end.z) };
          const side = nx * out.x + nz * out.z;
          // Only the face on the stem's own side opens: the face this plan
          // DRAWS on that side (shownTo / shownFrom), past any hidden slice.
          const face = side >= 0 ? shownTo : shownFrom;
          if (Math.abs(across - face) > 1e-6) return;
          crossers = [stem];
        } else if (join.type === 'multi') {
          crossers = join.entries.filter(entry => entry.seg !== seg && (() => {
            const ox = entry.seg.end.x - entry.seg.start.x, oz = entry.seg.end.z - entry.seg.start.z;
            return Math.abs(segDir.x * oz - segDir.z * ox) / (Math.hypot(ox, oz) || 1) > 0.01;
          })());
        } else {
          return;
        }
        if (!crossers.length) return;
        const origin = wp(pt, across);
        let reach = 0;
        crossers.forEach(entry => {
          const o = entry.seg;
          const odx = o.end.x - o.start.x, odz = o.end.z - o.start.z;
          const oLen = Math.hypot(odx, odz);
          if (oLen < 0.001) return;
          const onx = -odz / oLen, onz = odx / oLen;
          const m = wallMetrics(o);
          [m.shownFirst, m.shownLast].forEach(oAcross => {
            const oOrigin = { x: pt.x + onx * oAcross, z: pt.z + onz * oAcross };
            const ix = lineIntersection(origin, away.x, away.z, oOrigin, odx, odz);
            if (!ix) return;
            const d = (ix.x - origin.x) * away.x + (ix.z - origin.z) * away.z;
            if (d > reach) reach = d;
          });
        });
        if (reach <= 0) return;
        gaps.push(atStart ? [-Infinity, reach] : [len - reach, Infinity]);
      });
      return gaps;
    };
    // One boundary line, end to end, less its gaps.
    const strokeFace = across => {
      const A = joinPoint(seg.start, across).point, B = joinPoint(seg.end, across).point;
      const gaps = gapsFor(across);
      const sOf = p => (p.x - seg.start.x) * segDir.x + (p.z - seg.start.z) * segDir.z;
      const sA = sOf(A), sB = sOf(B);
      let runs = [[sA, sB]];
      gaps.forEach(([g0, g1]) => {
        runs = runs.flatMap(([r0, r1]) => [[r0, Math.min(r1, g0)], [Math.max(r0, g1), r1]])
          .filter(([r0, r1]) => r1 - r0 > 1e-4);
      });
      const at = sv => ({ x: A.x + (B.x - A.x) * (sv - sA) / ((sB - sA) || 1),
        z: A.z + (B.z - A.z) * (sv - sA) / ((sB - sA) || 1) });
      runs.forEach(([r0, r1]) => {
        const a = toS(at(r0)), b = toS(at(r1));
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      });
    };

    // Boundary lines (all layer edges + end caps)
    ctx.strokeStyle = preview ? wallEdgePrev : wallEdge;
    ctx.lineWidth   = preview ? 1 : 1.5;
    // A face between two slices is drawn when either side of it shows.
    bands.forEach((band, i) => {
      if (!band.on) return;
      if (i === 0 || !bands[i - 1].on) strokeFace(band.from);
      strokeFace(band.to);
    });
    // End caps stop at a shared vertex. The mitered layer boundaries above
    // continue through the join and form the architectural corner instead.
    [seg.start, seg.end].forEach(pt => {
      const transitions = joinTransitions(pt);
      if (transitions.length) {
        transitions.forEach(({ own, other }) => {
          const a = toS(own), b = toS(other);
          ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
        });
        return;
      }
      const isJoined = joinPoint(pt, shownFrom).resolved && joinPoint(pt, shownTo).resolved;
      if (isJoined) return;
      const a = toS(wp(pt, shownFrom)), b = toS(wp(pt, shownTo));
      ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
    });

    // Centreline endpoint dots -- an editing mark, not drawing content
    // (jb, 3 Dec 2026: "lets not show those, just for editing not on
    // printin"). A LAYOUT sheet, its print and its PDF pass isPrinting.
    if (!preview && !env.isPrinting) {
      ctx.fillStyle = wallEdge;
      const DOT_R = 2.5;
      [seg.start, seg.end].forEach(pt => {
        // A melded piece's cut is not a corner anybody drew (meldPieces).
        if (seg.meldOf && pt !== seg.meldOf.start && pt !== seg.meldOf.end) return;
        const s = toS(pt);
        ctx.beginPath(); ctx.arc(s.x,s.y,DOT_R,0,Math.PI*2); ctx.fill();
      });
    }
  }

  // A hex at an alpha. The roof's wash and its GABLE / EAVE tags used to be
  // three separate literals -- #7a4a21, rgba(122,74,33,0.07), rgba(122,74,33,0.7)
  // -- which is one colour written three ways, and the decimal spelling is
  // invisible to a search for the hex. Deriving them means the roof cannot end
  // up outlined in one brown and washed in another, and it means a palette
  // change reaches all three.
  function atAlpha(hex, alpha) {
    const h = String(hex || '').trim();
    if (h[0] !== '#' || h.length !== 7) return h;   // already rgba, or a caller's own value
    const n = parseInt(h.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }

  // ─── A label that runs ALONG a line ──────────────────────────────────────
  // A tag on a linear thing -- a beam, a window in plan, a window in
  // elevation -- reads with the thing, not across it. Written flat at the
  // midpoint, a label on a north-south beam lies straight across the beam and
  // buries the very line it names; that is what bluejetty saw ("marked
  // crossing through the beam / that's no good").
  //
  // Three rules, and the second is the one that is easy to forget:
  //
  //  1. ROTATE to the line's own angle, so the text is parallel with it.
  //  2. FLIP the angle into [-90deg, +90deg) so the text still reads
  //     left-to-right. Rotating to the raw angle draws a beam running right
  //     to left upside down, which is worse than flat.
  //  3. OFFSET perpendicular, so the text sits BESIDE the line rather than on
  //     it. In the flipped frame cos(angle) >= 0, so local -y always carries
  //     up the screen: one sign puts every label on the same side of its
  //     line, which is what makes a plan full of them read as a set.
  //
  // The caller gives ctx a/b in SCREEN space -- this helper does no
  // projecting, because the two things that use it (a beam's span, a window's
  // wall run) already have their ends projected for the line they just drew,
  // and re-projecting would be a second chance to disagree with it.
  // RETURNS WHERE IT PUT THE TEXT -- `{ cx, cy, angle }` in the ctx's own
  // coordinates, or null when it drew nothing. A tag that can be CLICKED needs
  // a hit box, and the placement is already worked out in here; handing it
  // back keeps one answer in one home. A caller that wants a box measures its
  // own string, because measuring costs a `measureText` per label and most
  // callers here never take a click.
  // A painter's ink scale: the sheet zoom over its print zoom on LAYOUT and
  // REAL ESTATE, MODEL's TEXT LOCK multiplier, 1 when absent.
  const inkOf = env => (env && Number.isFinite(env.inkScale) && env.inkScale > 0 ? env.inkScale : 1);
  // THE WORDS SIZED ON THEIR OWN (jb, 25 Dec 2026: "i might need to adjust the
  // sizes of text for drawings"): a sheet viewport's TEXT SIZE, on top of the
  // ink scale and on the lettering alone. 1 when absent.
  const textScaleOf = env => (env && Number.isFinite(env.textScale) && env.textScale > 0 ? env.textScale : 1);
  function labelAlongLine2D(ctx, a, b, text, options = {}) {
    if (!text) return null;
    const {
      font = null,        // left alone when null: the caller's ctx font stands
      color = null,
      offset = 5,         // px perpendicular; 0 sits the text on the line
      background = null,  // a colour draws a plate behind the text
      pad = 3,
      baseline = offset === 0 ? 'middle' : 'bottom',
      scale = 1,          // the plate's pixel sizes, for a caller in paper units
    } = options;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    let textAngle = angle;
    while (textAngle >= Math.PI / 2) textAngle -= Math.PI;
    while (textAngle < -Math.PI / 2) textAngle += Math.PI;
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    ctx.save();
    if (font) ctx.font = font;
    ctx.translate(cx, cy);
    ctx.rotate(textAngle);
    if (background) {
      const width = ctx.measureText(text).width;
      ctx.fillStyle = background;
      ctx.fillRect(-width / 2 - pad * scale, -offset - 8 * scale, width + pad * 2 * scale, 15 * scale);
    }
    if (color) ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = baseline;
    ctx.fillText(text, 0, -offset);
    ctx.restore();
    return { cx, cy, angle: textAngle };
  }

  // The complement of a set of welded stretches along one edge, in edge
  // parameter: what is LEFT to stroke. Overlaps and an unsorted list are both
  // survivable -- geometry hands these over merged, but a painter that quietly
  // drew an edge twice because two welds touched would be a bug no screenshot
  // would show.
  function drawnSpans(welds) {
    if (!Array.isArray(welds) || !welds.length) return [[0, 1]];
    const spans = [];
    let at = 0;
    // ENDS PUT IN ORDER FIRST. Sorting by `from` and walking is only sound if
    // each weld runs forwards; handed [0.9, 0.2] the walk treats 0.2 as the
    // end, sets the pen back behind itself and DRAWS the welded stretch --
    // the seam returns, and drawn twice over at that. geometry hands these
    // over in order, so this is about what the helper PROMISES, which the
    // comment above already claimed and the code did not keep.
    welds.map(([from, to]) => (to >= from ? [from, to] : [to, from]))
      .sort((p, q) => p[0] - q[0]).forEach(([from, to]) => {
        if (from - at > 1e-9) spans.push([at, from]);
        if (to > at) at = to;
      });
    if (1 - at > 1e-9) spans.push([at, 1]);
    return spans;
  }

  function drawRoof2D(ctx, toS, roof, options = {}, env) {
    const pts = roof.points.map(pt => toS(pt));
    if (pts.length < 3) return;
    const referenceColor = options.referenceColor;
    // Openings cut from this roof render as holes in the fill (even-odd).
    const holes = (roof.id
      ? env.surfaceOpeningsFor('roof', roof.id).map(opening => opening.points.map(pt => toS(pt)))
      : [])
      // AND WHAT IS CUT OUT OF IT where a higher roof's walls stop it
      // (geometry-2d's cutRoofFaces): the same hole, drawn the same way.
      .concat((Array.isArray(roof.cuts) ? roof.cuts : []).filter(cut => !cut?.jog)
        .map(cut => (cut.points || []).map(pt => toS(pt))).filter(loop => loop.length >= 3));
    // ── A SMALL GABLE'S TAIL IS A HOLE WITH NO EDGE OF ITS OWN ───────────
    //
    // jb, 15 Nov 2026: the triangle where a small gable runs back over the
    // hip it meets (geometry-2d jogTailOf, `jog: true`) "can be removed".
    // Taken out of this sheet's wash, but not stroked: its two sides are the
    // valleys the small piece already draws as guides, and its base is this
    // roof's own eave running on under the small gable -- left out of the
    // footprint stroke below, solid or dotted.
    const jogLoops = (Array.isArray(roof.cuts) ? roof.cuts : []).filter(cut => cut?.jog)
      .map(cut => (cut.points || []).map(pt => ({ x: Number(pt.x), z: Number(pt.z) })))
      .filter(loop => loop.length >= 3 && loop.every(pt => Number.isFinite(pt.x) && Number.isFinite(pt.z)));
    const jogHoles = jogLoops.map(loop => loop.map(pt => toS(pt)));
    // The stretch [t0, t1] of footprint edge i lying along a jog loop's edge.
    const jogSpans = roof.points.map((a, i) => {
      const b = roof.points[(i + 1) % roof.points.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz;
      if (len2 < 1e-12) return [];
      const len = Math.sqrt(len2);
      const spans = [];
      jogLoops.forEach(loop => loop.forEach((p, j) => {
        const q = loop[(j + 1) % loop.length];
        const off = pt => Math.abs(dx * (pt.z - a.z) - dz * (pt.x - a.x)) / len;
        if (off(p) > 1e-3 || off(q) > 1e-3) return;
        const t = pt => ((pt.x - a.x) * dx + (pt.z - a.z) * dz) / len2;
        const t0 = Math.max(0, Math.min(t(p), t(q))), t1 = Math.min(1, Math.max(t(p), t(q)));
        if (t1 - t0 > 1e-6) spans.push([t0, t1]);
      }));
      return spans;
    });
    ctx.save();
    // ── AND NOTHING OF IT INSIDE A HIGHER STOREY'S WALLS ─────────────────
    //
    // Movie, 5 Oct, on the ROOF PLAN: the main roof stops at the OUTSIDE face
    // of the 2nd floor walls and "should not go to the inside of the ext
    // walls". The caller hands those outlines (geometry-2d roofBearing); the
    // sheet, its edges and its hips are all clipped away inside them.
    const exclude = (Array.isArray(options.exclude) ? options.exclude : [])
      .map(loop => loop.map(pt => toS(pt))).filter(loop => loop.length >= 3);
    if (exclude.length) {
      const big = 1e6;
      ctx.beginPath();
      ctx.moveTo(-big, -big); ctx.lineTo(big, -big); ctx.lineTo(big, big); ctx.lineTo(-big, big);
      ctx.closePath();
      exclude.forEach(loop => {
        loop.forEach((pt, index) => (index ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
        ctx.closePath();
      });
      ctx.clip('evenodd');
    }
    const traceSheet = () => {
      ctx.beginPath();
      pts.forEach((pt, index) => (index ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
      ctx.closePath();
      [...holes, ...jogHoles].forEach(hole => {
        hole.forEach((pt, index) => (index ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
        ctx.closePath();
      });
    };
    // ITS ROOFING'S HATCH (jb, 2 Jan 2027), under every line, and out of its
    // holes. The page hands the painter (roof-vents.js drawHatch).
    if (env.roofHatch && roof.planHatch === true && !referenceColor) {
      ctx.save();
      traceSheet();
      ctx.clip('evenodd');
      env.roofHatch(ctx, toS, roof);
      ctx.restore();
    }
    traceSheet();
    // draw-roof carries the outline; the wash is the same colour at 0.07.
    // The fallbacks are the DAY values, matching drawOrigin2D's convention --
    // a page that forgets the key gets a sane drawing rather than none, and
    // the harness is what proves the env value is actually read.
    const roofColor = (env.colors && env.colors.roof) || '#7a4a21';
    if (!referenceColor) { ctx.fillStyle = atAlpha(roofColor, 0.07); ctx.fill('evenodd'); }
    ctx.strokeStyle = referenceColor || roofColor;
    ctx.lineWidth = referenceColor ? 1.25 : (options.selected ? 3.5 : 2);
    // ── AND THE FOOTPRINT STROKES ONLY WHERE IT IS REALLY AN EDGE ──────
    //
    // Movie, 24 Sep: *"your updated roof has an extra line in it, that should
    // be all one connected roof"*. Two roofs meeting in one plane make one
    // sheet, and the line the plan drew between them was the garage's rear
    // edge and the tie piece's, stroked over each other along z=20.
    //
    // `roofWeldSpans` says which stretches of which edges are interior to the
    // combined sheet; the painter's business is only to leave them out. A
    // page that cannot answer -- it has no other roofs to compare against --
    // omits the key and gets the single closed stroke it always got, which is
    // why the unwelded case below is the ORIGINAL call and not a rebuild of
    // it: nothing that was right is allowed to change shape on the way past.
    const welds = (env.roofWelds && !referenceColor) ? env.roofWelds(roof) : null;
    // ── AND WHAT RUNS UNDER A HIGHER ROOF IS LEFT OUT HERE AND DOTTED BELOW ──
    //
    // Movie, 16 Oct: "show it as dotted line (under the upper roof overhang)
    // make it clear they are 2 different roofs that way". geometry-2d's
    // roofHiddenSpans names the stretches of this roof's edges that lie
    // under another roof's sheet; they come out of the solid stroke the same
    // way a weld does, and go back on dotted once the solid line is down.
    const hidden = (env.roofHidden && !referenceColor) ? env.roofHidden(roof) : null;
    const hiddenOk = Array.isArray(hidden) && hidden.length === pts.length
      && hidden.some(list => Array.isArray(list) && list.length);
    // AND A JOINT IS NOT AN EDGE OF THE SHEET (jb, 13 Nov 2026): it is the
    // hip, valley or ridge a busted roof's piece shares with the next piece,
    // so it leaves the solid stroke and is drawn below as the guide it was.
    const joints = pts.map((_, index) => (roof.edges?.[index] === 'joint' ? [[0, 1]] : []));
    const omitted = pts.map((_, index) => [
      ...((Array.isArray(welds) && welds.length === pts.length && Array.isArray(welds[index])) ? welds[index] : []),
      ...((hiddenOk && Array.isArray(hidden[index])) ? hidden[index] : []),
      ...joints[index],
      ...jogSpans[index],
    ]);
    const welded = omitted.some(list => list.length) || jogHoles.length > 0;
    if (!welded) {
      ctx.stroke();
    } else {
      // The holes keep their whole outline -- an opening is a hole in this
      // sheet, never a weld to another one -- and the footprint comes apart.
      ctx.beginPath();
      holes.forEach(hole => {
        hole.forEach((pt, index) => (index ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
        ctx.closePath();
      });
      // WALKED AS ONE POLYLINE, not an edge at a time. Two full edges meeting
      // at a corner have to stay one sub-path or the join opens a notch the
      // width of the pen; carrying the pen forward when the next span starts
      // where the last one stopped keeps every corner mitred exactly as
      // closePath used to.
      const runs = [];
      for (let index = 0; index < pts.length; index++) {
        const a = pts[index], b = pts[(index + 1) % pts.length];
        drawnSpans(omitted[index]).forEach(([t0, t1]) => runs.push({
          from: { x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 },
          to: { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 },
        }));
      }
      // ── STARTED AFTER A GAP, NOT AT CORNER ZERO ──────────────────────
      //
      // A run that wraps past the ring's first point is ONE run, and walking
      // from index 0 cuts it in half there: two sub-paths meeting butt to
      // butt, which at a 2 px pen is a notch in the corner. It is not a
      // corner case either -- the garage stub's weld sits at the FAR end of
      // its first edge, so the run wraps all the way round through exactly
      // that point and the notch lands on the roof's own outside corner.
      // Rotating to begin where the outline is already broken makes every
      // join the pen carries through a real one.
      const joined = (p, q) => Math.abs(p.x - q.x) < 0.01 && Math.abs(p.y - q.y) < 0.01;
      const start = runs.findIndex((run, i) =>
        !joined(runs[(i + runs.length - 1) % runs.length].to, run.from));
      let pen = null;
      for (let i = 0; i < runs.length; i++) {
        const run = runs[(Math.max(start, 0) + i) % runs.length];
        if (!pen || !joined(pen, run.from)) ctx.moveTo(run.from.x, run.from.y);
        ctx.lineTo(run.to.x, run.to.y);
        pen = run.to;
      }
      ctx.stroke();
    }
    if (hiddenOk) {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let index = 0; index < pts.length; index++) {
        const a = pts[index], b = pts[(index + 1) % pts.length];
        // Less what lies along a small gable's tail: not this sheet's edge.
        const dotted = (hidden[index] || []).flatMap(([h0, h1]) => jogSpans[index].reduce((parts, [c0, c1]) =>
          parts.flatMap(([u0, u1]) => [[u0, Math.min(u1, c0)], [Math.max(u0, c1), u1]].filter(([v0, v1]) => v1 - v0 > 1e-6)),
        [[Math.min(h0, h1), Math.max(h0, h1)]]));
        dotted.forEach(([t0, t1]) => {
          ctx.moveTo(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0);
          ctx.lineTo(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1);
        });
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.lineWidth = referenceColor ? 1.25 : 2;
    // Gable edges read as a double line: the footprint edge is the rake
    // (overhang included) and the inner stroke is the exterior face of the
    // gable wall — the footprint pulled back in by the overhang, which lands
    // on the building outline the roof grew from.
    //
    // ── BY THE EDGE'S OWN OVERHANG, NOT THE ROOF'S ───────────────────────
    //
    // `overhang` is one number for the whole roof, and until the tie piece
    // every roof this page built deserved that: a gable was always FLUSH --
    // gable AND no overhang, one fact -- so the ring came in by the same
    // distance all the way round. The tie piece is the first with both kinds
    // at once, two flush gables into the house and garage and one RAKE
    // standing in open air, and offsetting it uniformly is not merely
    // imprecise, it INVERTS: a 6 x 3 footprint pulled in two feet on every
    // side is 2 x -1, measured signed area +36 -> -4, and the plan drew that
    // fold as a 2 x 1 box scribbled across the junction. Three lines that are
    // not anything in the building.
    //
    // So the inset is per edge, from the array `raiseRoofOver` already builds
    // and now keeps. Measured: the tie's rake line lands (16,19)->(20,19),
    // which IS the garage's rear wall `(16,19)->(20,19)`, and its two flush
    // gables take zero and draw no second line at all -- correct, because a
    // flush gable's footprint edge already IS the wall face.
    const overhangFt = Number(roof.overhang) || 0;
    // ONE TEST, ASKED ONCE. Validating the array and choosing the offset call
    // were two separate conditions for about ten minutes, and a SHORT array
    // then satisfied the branch while failing the validation: the painter
    // took the per-edge call and handed it the uniform fallback. Measured on
    // a two-entry array against a four-corner roof -- the wall ring came back
    // offset the wrong way. One name, used twice, cannot drift.
    const perEdge = (Array.isArray(roof.edgeOverhang)
      && roof.edgeOverhang.length === pts.length && env.offsetOutlineVariable)
      ? roof.edgeOverhang.map(value => Math.max(0, Number(value) || 0))
      : null;
    const insets = perEdge || pts.map(() => overhangFt);
    const hasGable = (roof.edges || []).some(kind => kind === 'gable');
    const world = roof.points.map(pt => ({ x: pt.x, z: pt.z }));
    // An older file has no per-edge array, and it takes the ORIGINAL uniform
    // call -- same reason as the stroke above: what was right stays untouched.
    const wallWorld = !hasGable || !insets.some(value => value > 0) ? null
      : (perEdge
        ? env.offsetOutlineVariable(world, perEdge.map(value => -value))
        : env.offsetOutline(world, -overhangFt));
    const wallRing = wallWorld ? wallWorld.map(pt => toS(pt)) : null;
    // WHERE THE GABLE WALL STANDS OVER A LOWER ROOF it is a hidden wall,
    // grey and dashed (jb, 15 Nov 2026): the big gable over the small one's
    // tuck on a stepped end. geometry-2d gableWallOverSpans.
    const wallOver = (wallWorld && env.roofWallOver && !referenceColor)
      ? env.roofWallOver(roof, wallWorld) : null;
    const count = pts.length;
    for (let index = 0; index < count; index++) {
      const a = pts[index], b = pts[(index + 1) % count];
      const isGable = roof.edges[index] === 'gable';
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      // A FLUSH GABLE HAS NO SECOND LINE. Its footprint edge already IS the
      // wall face -- nothing hangs past it -- so the inset ring lands back on
      // the edge just drawn and the stroke is a duplicate. Measured on the
      // garage stub: its rear gable took (-4,20)->(20,20), on top of the
      // footprint it shares, where the uniform offset used to put it two feet
      // into the house at z=22 and poke a 2 ft stub past the house's corner.
      // GABLE WALL OFF (jb, 4 Dec 2026: "don't print the dotted gables"):
      // no wall stands there, so no wall line on a sheet; only the drafter's
      // own plan shows it, dashed, to pick and switch back on.
      const G2 = typeof window !== 'undefined' ? window.DraftGeometry2D : null;
      // ON PLAN OFF (jb, 14 Dec 2026): no wall line either, though the wall
      // stands on the elevations (geometry-2d roofWallOnPlan).
      const wallOff = isGable && G2 && (G2.roofWallOnPlan ? !G2.roofWallOnPlan(roof, index)
        : G2.roofGableOpen ? !!G2.roofGableOpen(roof, index) : false);
      if (isGable && !wallOff && wallRing && insets[index] > 0) {
        const wa = wallRing[index], wb = wallRing[(index + 1) % count];
        const over = Array.isArray(wallOver) && Array.isArray(wallOver[index]) ? wallOver[index] : [];
        const at = t => ({ x: wa.x + (wb.x - wa.x) * t, y: wa.y + (wb.y - wa.y) * t });
        // The solid stretches: the line less what stands over another roof.
        const solid = [];
        let from = 0;
        over.forEach(([t0, t1]) => { if (t0 > from) solid.push([from, t0]); from = Math.max(from, t1); });
        if (from < 1) solid.push([from, 1]);
        ctx.beginPath();
        solid.forEach(([t0, t1]) => { const p = at(t0), q = at(t1); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); });
        ctx.lineWidth = referenceColor ? 1 : 1.25;
        ctx.stroke();
        if (over.length) {
          ctx.save();
          ctx.strokeStyle = (env.colors && env.colors.roofHiddenWall) || 'rgba(128,128,128,0.9)';
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          over.forEach(([t0, t1]) => { const p = at(t0), q = at(t1); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); });
          ctx.stroke();
          ctx.restore();
        }
      }
      if (options.tagging && !referenceColor) {
        ctx.font = '10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const isJoint = roof.edges[index] === 'joint';
        ctx.fillStyle = isGable ? roofColor : atAlpha(roofColor, 0.7);
        ctx.fillText(isGable ? 'GABLE' : (isJoint ? 'JOINT' : 'EAVE'), (a.x + b.x) / 2 - dy / len * 12, (a.y + b.y) / 2 + dx / len * 12);
      }
    }
    // Generated ridge / hip / valley guides.
    // The guides are their own role, not an alpha of the roof: they must stay
    // quieter than the footprint on both skins, and palette.js pins that.
    ctx.strokeStyle = referenceColor || (env.colors && env.colors.roofGuide) || '#a3703f';
    ctx.lineWidth = referenceColor ? 1 : 1.5;
    ctx.setLineDash([8, 5]);
    // Not across a cut: a page that can say where the cut leaves a guide
    // (geometry-2d's cutRoofSegment) hands it in; one that cannot draws it whole.
    env.roofSkeleton(roof)
      .flatMap(seg => (env.cutRoofSegment ? env.cutRoofSegment(seg, roof) : [seg])).forEach(seg => {
      const a = toS(seg.a), b = toS(seg.b);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    });
    // A piece's JOINT edges, as the guides they were before the bust.
    pts.forEach((a, index) => {
      if (!joints[index].length) return;
      const b = pts[(index + 1) % pts.length];
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    });
    // CROSS GABLES (Movie, 18 Oct): the ridge and the two valleys as guides,
    // and the front wall on the wall line solid, as the roof PDF draws them.
    if (env.crossGableLines) {
      env.crossGableLines(roof).forEach(seg => {
        const a = toS(seg.a), b = toS(seg.b);
        ctx.save();
        if (seg.kind === 'wall') { ctx.setLineDash([]); ctx.strokeStyle = referenceColor || roofColor; }
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.restore();
      });
    }
    ctx.setLineDash([]);
    if (!env.isPrinting && !referenceColor) {
      // The corner handles. Same role as the outline they sit on -- this was
      // a sixth literal, and it is the one my own count missed, because the
      // grep that found the others was piped through `head`.
      ctx.fillStyle = roofColor;
      pts.forEach(pt => {
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2); ctx.fill();
      });
      holes.forEach(hole => hole.forEach(pt => {
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 2, 0, Math.PI * 2); ctx.fill();
      }));
    }
    ctx.restore();
  }

  // ── THE TOPS OF THE WALLS A ROOF STANDS ON ──────────────────────────────
  //
  // Movie, 5 Oct: "on the roof plan can you show the tops of the walls that
  // the roofs are sitting on (should be 5.5\" walls on both levels)" -- thin
  // and solid. Each wall's two faces, from its own reference line and the
  // thickness the caller resolves (the wall type's, 5 1/2" for a 2x6).
  function drawWallTops2D(ctx, toS, walls, options = {}, env = {}) {
    if (!Array.isArray(walls) || !walls.length) return;
    const thicknessFt = typeof options.thicknessFt === 'function' ? options.thicknessFt : () => 5.5 / 12;
    const faces = typeof env.wallFaceOffsets === 'function' ? env.wallFaceOffsets
      : (wall, t) => ({ startOff: 0, endOff: t });
    // Each wall's two faces as lines: a point on each end, the direction,
    // and the offset vector from the wall line.
    const lines = walls.map(wall => {
      const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
      const len = Math.hypot(dx, dz);
      if (!(len > 1e-6)) return null;
      const d = { x: dx / len, z: dz / len };
      const n = { x: -d.z, z: d.x };
      const { startOff, endOff } = faces(wall, thicknessFt(wall));
      return {
        wall, d,
        faces: [startOff, endOff].map(off => ({
          v: { x: n.x * off, z: n.z * off },
          a: { x: wall.start.x + n.x * off, z: wall.start.z + n.z * off },
          b: { x: wall.end.x + n.x * off, z: wall.end.z + n.z * off },
        })),
      };
    }).filter(Boolean);
    // THE CORNERS MELD (Movie, 7 Oct: "the corners on the house interior
    // lines don't 'meld'"). Where exactly one other wall turns off at an end,
    // each face runs on to meet the neighbour's face on the SAME side of the
    // corner -- the inside face to the inside face, the outside to the
    // outside -- instead of stopping square at its own end. Matched by
    // place, since a saved file holds no shared corner objects.
    const near = (p, q) => Math.hypot(p.x - q.x, p.z - q.z) < 0.05;
    const meet = (p, d, q, e) => {
      const cross = d.x * e.z - d.z * e.x;
      if (Math.abs(cross) < 1e-6) return null;
      const t = ((q.x - p.x) * e.z - (q.z - p.z) * e.x) / cross;
      return { x: p.x + d.x * t, z: p.z + d.z * t };
    };
    const parallel = (p, q) => Math.abs(p.d.x * q.d.z - p.d.z * q.d.x) <= 1e-3;
    // A JOIN STAYS AT THE JOINT (jb, 14 Dec 2026: "these 2 dark lines
    // appeared on the site plan and i can't delete it"). Two walls a hair off
    // parallel -- one drawn over or into another at a fraction of a degree --
    // are not "parallel" above, so their faces were run on to where they
    // cross, which can be hundreds of feet away: two long dark lines right
    // across the plan, belonging to no wall that can be picked. A face only
    // runs on as far as a real corner could carry it, a few wall thicknesses
    // from the joint; past that it ends square at its own end.
    const reach = line => Math.max(2, 4 * line.faces.reduce((m, f) => Math.max(m, Math.hypot(f.v.x, f.v.z)), 0));
    const nearJoint = (hit, at, a, b) => hit
      && Math.hypot(hit.x - at.x, hit.z - at.z) <= Math.max(reach(a), reach(b));
    const onSeg = (p, l) => {
      const ax = l.wall.start.x, az = l.wall.start.z;
      const len = Math.hypot(l.wall.end.x - ax, l.wall.end.z - az);
      const t = (p.x - ax) * l.d.x + (p.z - az) * l.d.z;
      const off = Math.abs((p.x - ax) * l.d.z - (p.z - az) * l.d.x);
      return off < 0.05 && t > 0.05 && t < len - 0.05;
    };
    // Every face of `line` ends on one face line of `host`: the host face
    // nearest the stem, so the stem stops against the wall it runs into.
    const butt = (line, endKey, host, away) => {
      const face = host.faces.slice().sort((f, g) =>
        (g.v.x * away.x + g.v.z * away.z) - (f.v.x * away.x + f.v.z * away.z))[0];
      const at = line.wall[endKey];
      line.faces.forEach(f => {
        const hit = meet(f.a, line.d, face.a, host.d);
        if (nearJoint(hit, at, line, host)) f[endKey === 'start' ? 'a' : 'b'] = hit;
      });
    };
    lines.forEach(line => {
      ['start', 'end'].forEach(endKey => {
        const at = line.wall[endKey];
        const sign = endKey === 'start' ? 1 : -1;
        const mine = { x: line.d.x * sign, z: line.d.z * sign };
        const sharing = lines.filter(o => o !== line && (near(o.wall.start, at) || near(o.wall.end, at)));
        // A WALL RUNNING STRAIGHT ON through the corner is the through-wall
        // of a tee: its faces carry on and the other wall stops against it.
        if (sharing.some(o => parallel(o, line))) return;
        const turning = sharing.filter(o => !parallel(o, line));
        if (!turning.length) {
          // Ending on another wall's middle: a tee against that wall.
          const host = lines.find(o => o !== line && !parallel(o, line) && onSeg(at, o));
          if (host) butt(line, endKey, host, mine);
          return;
        }
        if (turning.length === 2 && parallel(turning[0], turning[1])) {
          butt(line, endKey, turning[0], mine);
          return;
        }
        if (turning.length !== 1) return;
        // AN L: each face meets the neighbour's face on the SAME side of the
        // corner -- inside to inside, outside to outside.
        const other = turning[0];
        const theirs = near(other.wall.start, at) ? other.d : { x: -other.d.x, z: -other.d.z };
        const rank = (fs, toward) => fs.slice()
          .sort((f, g) => (f.v.x * toward.x + f.v.z * toward.z) - (g.v.x * toward.x + g.v.z * toward.z));
        const mineSorted = rank(line.faces, theirs);
        const theirSorted = rank(other.faces, mine);
        mineSorted.forEach((face, i) => {
          const twin = theirSorted[i];
          const hit = meet(face.a, line.d, twin.a, other.d);
          if (nearJoint(hit, at, line, other)) face[endKey === 'start' ? 'a' : 'b'] = hit;
        });
      });
    });
    ctx.save();
    ctx.strokeStyle = options.color || (env.colors && env.colors.wallTop) || '#1d1f20';
    ctx.lineWidth = options.lineWidth || 1;
    ctx.setLineDash([]);
    ctx.beginPath();
    lines.forEach(line => line.faces.forEach(face => {
      const a = toS(face.a), b = toS(face.b);
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    }));
    ctx.stroke();
    ctx.restore();
  }

  // ── WHAT FILLS A SHAPE (jb, 6 Nov) ────────────────────────────────────
  //
  // "we need to be able to control the shading of what is inside the box and
  // we should also allow different types of hatches ... for now put in hatch
  // types black, grey, light grey, white, transparent. we will add EARTH
  // hatch later. do a newspaper type dot shading hatch with about 25%
  // shading." A shape with no `hatch` keeps the wash it has always had, so
  // every shape drawn before today reads as it did.
  //
  // THE FILLS ARE INK, NOT SKIN. Black is black on the night page too: like a
  // concrete wall's fill, a hatch is a legend the drafter chose, and a legend
  // that changed with the lights would say one thing on screen and another
  // on paper. WHITE is opaque for the same reason -- it is the fill that
  // blanks what is under it, which is what a drafter reaches for it for.
  // Exported as a FUNCTION, like every other name on the module's surface:
  // the harness measures each export by emptying its body, and a table has
  // no body to empty.
  function shapeHatches() {
    return SHAPE_HATCHES;
  }
  const SHAPE_HATCHES = Object.freeze([
    Object.freeze({ id: 'black',       label: 'BLACK',       fill: '#000000' }),
    Object.freeze({ id: 'grey',        label: 'GREY',        fill: '#808080' }),
    Object.freeze({ id: 'lightgrey',   label: 'LIGHT GREY',  fill: '#c8c8c8' }),
    Object.freeze({ id: 'white',       label: 'WHITE',       fill: '#ffffff' }),
    Object.freeze({ id: 'transparent', label: 'TRANSPARENT', fill: null }),
    Object.freeze({ id: 'dots',        label: 'DOTS 25%',    fill: null, dots: true }),
    // AND THE EXTERIOR FINISHES (jb, 6 Nov: "we have the exterior elevations
    // hatching those can go into the 'area' hatches too"): the eight of
    // wall-types.js that put a mark on the sheet, drawn by finish-patterns.js
    // exactly as an elevation draws them. Stucco is left out because stucco
    // draws nothing, and a chip that changes nothing is a broken chip.
    Object.freeze({ id: 'siding_h',    label: 'H. SIDING',   fill: null, finish: 'siding_h' }),
    Object.freeze({ id: 'siding_v_bb', label: 'V. SIDING',   fill: null, finish: 'siding_v_bb' }),
    Object.freeze({ id: 'shake',       label: 'CEDAR SHAKE', fill: null, finish: 'shake' }),
    Object.freeze({ id: 'ledgestone',  label: 'LEDGESTONE',  fill: null, finish: 'ledgestone' }),
    Object.freeze({ id: 'ashlar',      label: 'ASHLAR',      fill: null, finish: 'ashlar' }),
    Object.freeze({ id: 'roundstone',  label: 'ROUNDSTONE',  fill: null, finish: 'roundstone' }),
    Object.freeze({ id: 'fieldstone',  label: 'FIELDSTONE',  fill: null, finish: 'fieldstone' }),
    Object.freeze({ id: 'brick',       label: 'BRICK',       fill: null, finish: 'brick' }),
    // CONCRETE AND GRASS (jb, 20 Dec 2026: "for SHAPE can we add CONC hatch
    // ... it has triangle and little lines" -- read off his 142 MAZ section
    // sheet, the foundation wall: dots scattered through it and small open
    // triangles turned every which way; and "add both GRASS and CONCRETE
    // hatch ... it should show little clumps of about 3 blades of grass").
    // No grass hatch was in his PDFs, so GRASS is clumps of three blades.
    Object.freeze({ id: 'conc',        label: 'CONC',        fill: null, scatter: 'conc' }),
    Object.freeze({ id: 'grass',       label: 'GRASS',       fill: null, scatter: 'grass' }),
    // DIAGONAL LINES (jb, 27 Dec 2026: "a 'hatch' type with diagonal lines
    // spaced and allow one of the obj prop to change the spaceing").
    Object.freeze({ id: 'diagonal',    label: 'DIAGONAL',    fill: null, lines: true }),
    // STEEL SIDING / ROOFING (jb, 2 Jan 2027), as the elevations draw it.
    Object.freeze({ id: 'steel_v',     label: 'STEEL',       fill: null, finish: 'steel_v' }),
  ]);
  function shapeHatchOf(id) {
    return SHAPE_HATCHES.find(h => h.id === String(id ?? '')) || null;
  }

  // AN EXTERIOR FINISH LAID FLAT IN THE PLAN: the shape's bounding box is
  // the "wall face", clipped to the shape, at the plan's own scale, in black
  // ink. Both modules are read at draw time, so a page that loads neither
  // (the Real Estate plan) draws the wash and nothing throws.
  const finishScreen = (ctx, toS, screenPoints, finishId, ink = DOT_INK, scale = 1) => {
    const FP = window.DraftFinishPatterns, WT = window.DraftWallTypes;
    const finish = FP && WT && WT.finishById ? WT.finishById(finishId) : null;
    if (!finish || finish.id !== finishId) return;
    const o = toS({ x: 0, y: 0, z: 0 }), u = toS({ x: 1, y: 0, z: 0 });
    // HATCH SCALE (jb, 27 Dec 2026: "i need to be able to change the hatch
    // scales"): the finish is laid as if the drawing were that much bigger.
    const pxPerFt = Math.hypot(u.x - o.x, u.y - o.y) * shapeHatchScaleOf(scale);
    if (!(pxPerFt > 0)) return;
    const xs = screenPoints.map(p => p.x), ys = screenPoints.map(p => p.y);
    const box = { x0: Math.min(...xs), x1: Math.max(...xs), yTop: Math.min(...ys), yBottom: Math.max(...ys), pxPerFt };
    ctx.save();
    ctx.clip();
    FP.drawFinish(ctx, box, finish, { line: ink });
    ctx.restore();
  };

  // THE HATCH'S OWN COLOUR (jb, 20 Dec 2026: "a seperate PROP. for it so
  // the color of the hatch can be changes seperate from the hatch type"). A
  // shape's `hatchColor` inks the marks of a patterned hatch -- the dots,
  // CONC, GRASS and the finishes. The solid fills are colours by name and
  // keep them. Absent or not a #rrggbb, the marks are black as before.
  function shapeHatchInk(color) {
    const hex = String(color ?? '').trim();
    return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : DOT_INK;
  }

  // CONC AND GRASS ARE SCATTERED, not ruled: each cell of a screen grid
  // (hung off the shape's first corner, like the dots, so a pan carries the
  // marks with the shape) throws its own marks from a number made of its
  // column and row. The same cell always throws the same marks, so a repaint
  // never shimmers, and no two neighbours match, so no tile repeat shows.
  // SIZED IN THE DRAWING'S FEET, not on the screen (jb, 20 Dec 2026: "the
  // sidewalk conc hatch is changing scale in the construction plan as i zoom
  // in can we lock the hatch scale (and allow that scale to be changed in
  // the OBJ PROP please)"): a CONC cell is 1'-0" and a GRASS cell 1'-3" at
  // HATCH SCALE 1, so the marks zoom with the drawing and print at the size
  // they show on the sheet. Every mark is drawn to its cell; zoomed so far
  // out a cell would be under 5 px, the cell doubles until it is not, so the
  // hatch never closes to a blot.
  const cellRandom = (col, row) => {
    let seed = (Math.imul(col | 0, 73856093) ^ Math.imul(row | 0, 19349663) ^ 0x5bd1e995) >>> 0;
    return () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const CONC_CELL_FT = 1;
  const GRASS_CELL_FT = 1.25;
  const HATCH_SCALE_RANGE = Object.freeze([0.1, 20]);
  // A HATCH SCALE as typed, or 1.
  function shapeHatchScaleOf(raw) {
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.max(HATCH_SCALE_RANGE[0], Math.min(HATCH_SCALE_RANGE[1], n)) : 1;
  }
  const MIN_CELL_PX = 5;
  const cellPxOf = (cellFt, pxPerFt, scale) => {
    let px = cellFt * shapeHatchScaleOf(scale) * pxPerFt;
    if (!(px > 0) || !Number.isFinite(px)) return 0;
    while (px < MIN_CELL_PX) px *= 2;
    return px;
  };
  // Each visible cell of the screen, with its own random stream and corner.
  const eachScreenCell = (ctx, screenPoints, pitch, visit) => {
    const xs = screenPoints.map(p => p.x), ys = screenPoints.map(p => p.y);
    const glassW = ctx.canvas ? ctx.canvas.width : Infinity;
    const glassH = ctx.canvas ? ctx.canvas.height : Infinity;
    const x0 = Math.max(Math.min(...xs), -pitch), x1 = Math.min(Math.max(...xs), glassW + pitch);
    const y0 = Math.max(Math.min(...ys), -pitch), y1 = Math.min(Math.max(...ys), glassH + pitch);
    if (x1 <= x0 || y1 <= y0) return;
    const ax = screenPoints[0].x, ay = screenPoints[0].y;
    const r0 = Math.floor((y0 - ay) / pitch) - 1, r1 = Math.ceil((y1 - ay) / pitch);
    const c0 = Math.floor((x0 - ax) / pitch) - 1, c1 = Math.ceil((x1 - ax) / pitch);
    for (let row = r0; row <= r1; row += 1) {
      for (let col = c0; col <= c1; col += 1) {
        visit(ax + col * pitch, ay + row * pitch, cellRandom(col, row));
      }
    }
  };
  // The marks' line: a pixel at the size they were drawn to (a 16 px cell),
  // thinner or heavier as the cell is, inside half to two pixels.
  const markLine = (cell, drawnAt) => Math.max(0.5, Math.min(2, cell / drawnAt));
  // CONCRETE, as on jb's MAZ sheet: two dots a cell (r 5-7.5% of it), and in
  // about one cell in six a small OPEN triangle, 3/8 to 1/2 of a cell a side,
  // turned any way -- the PDF's triangle is about four dots across -- and in
  // about one in ten a short stroke, jb's "little lines".
  const concScreen = (ctx, screenPoints, ink, cell) => {
    if (!(cell > 0)) return;
    const u = cell / 16;
    const dots = new Path2D(), strokes = new Path2D();
    eachScreenCell(ctx, screenPoints, cell, (cx, cy, rnd) => {
      for (let k = 0; k < 2; k += 1) {
        const x = cx + rnd() * cell, y = cy + rnd() * cell, r = Math.max(0.5, (0.8 + rnd() * 0.4) * u);
        dots.moveTo(x + r, y);
        dots.arc(x, y, r, 0, Math.PI * 2);
      }
      if (rnd() < 0.17) {
        const x = cx + rnd() * cell, y = cy + rnd() * cell;
        const side = (6 + rnd() * 2) * u, turn = rnd() * Math.PI * 2, rad = side / Math.sqrt(3);
        for (let k = 0; k <= 3; k += 1) {
          const a = turn + (k % 3) * (Math.PI * 2 / 3);
          const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
          if (k) strokes.lineTo(px, py); else strokes.moveTo(px, py);
        }
      }
      if (rnd() < 0.1) {
        const x = cx + rnd() * cell, y = cy + rnd() * cell;
        const len = (3 + rnd() * 2) * u, turn = rnd() * Math.PI;
        strokes.moveTo(x - Math.cos(turn) * len / 2, y - Math.sin(turn) * len / 2);
        strokes.lineTo(x + Math.cos(turn) * len / 2, y + Math.sin(turn) * len / 2);
      }
    });
    ctx.save();
    ctx.clip();
    ctx.fillStyle = ink;
    ctx.fill(dots);
    ctx.strokeStyle = ink;
    ctx.lineWidth = markLine(cell, 16);
    ctx.lineJoin = 'round';
    ctx.setLineDash([]);
    ctx.stroke(strokes);
    ctx.restore();
  };
  // GRASS: a tuft of three blades in every cell, its foot thrown round the
  // cell -- jb's "little clumps of about 3 blades". The feet stand a little
  // apart and the outer two bow outward as they rise, so a tuft reads as
  // grass and not as an arrowhead: a middle blade a third to near half a
  // cell, near upright, and one either side about three quarters of it.
  const grassScreen = (ctx, screenPoints, ink, cell) => {
    if (!(cell > 0)) return;
    const u = cell / 18;
    const blades = new Path2D();
    eachScreenCell(ctx, screenPoints, cell, (cx, cy, rnd) => {
      const x = cx + (0.15 + rnd() * 0.7) * cell, y = cy + (0.45 + rnd() * 0.5) * cell;
      const tilt = (rnd() - 0.5) * 0.25;
      const middle = (6 + rnd() * 2) * u;
      [[-1, 0.75], [0, 1], [1, 0.75]].forEach(([side, share]) => {
        const len = middle * share * (0.9 + rnd() * 0.2);
        const foot = x + side * 1.6 * u;
        const lean = tilt + side * (0.45 + rnd() * 0.15);
        const tipX = foot + Math.sin(lean) * len, tipY = y - Math.cos(lean) * len;
        // Bent: the blade leaves the ground near upright and leans at the tip.
        blades.moveTo(foot, y);
        blades.quadraticCurveTo(foot + Math.sin(tilt) * len * 0.5, y - len * 0.6, tipX, tipY);
      });
    });
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = ink;
    ctx.lineWidth = markLine(cell, 18);
    ctx.lineCap = 'round';
    ctx.setLineDash([]);
    ctx.stroke(blades);
    ctx.restore();
  };
  const SCATTER_CELL_FT = Object.freeze({ conc: CONC_CELL_FT, grass: GRASS_CELL_FT });
  // The drawing's px per foot under toS, and the scattered hatch drawn at it.
  const pxPerFtOf = toS => {
    const o = toS({ x: 0, y: 0, z: 0 }), u = toS({ x: 1, y: 0, z: 0 });
    return Math.hypot(u.x - o.x, u.y - o.y);
  };
  const scatterIn = (ctx, toS, screenPoints, id, ink, scale) => {
    const cell = cellPxOf(SCATTER_CELL_FT[id], pxPerFtOf(toS), scale);
    SCATTER_SCREENS[id](ctx, screenPoints, ink, cell);
  };
  const SCATTER_SCREENS = Object.freeze({ conc: concScreen, grass: grassScreen });
  // DIAGONAL: 45 degree lines, HATCH SPACING apart square across, in the
  // drawing's own feet and inches. The spacing is kept as the hatch's scale
  // over 6", so it rides wherever `hatchScale` does. Hung off the drawing's
  // origin, so two shapes side by side hatch as one. Each line is CUT at the
  // shape's edge rather than clipped, so a DXF, whose clip is a box, gets
  // the shape's own lines too.
  const DIAGONAL_SPACING_IN = 6;
  function hatchSpacingIn(scale) {
    return shapeHatchScaleOf(scale) * DIAGONAL_SPACING_IN;
  }
  const lineScreen = (ctx, toS, screenPoints, ink, scale) => {
    const gap = cellPxOf(DIAGONAL_SPACING_IN / 12, pxPerFtOf(toS), scale);
    if (!(gap > 0)) return;
    const step = gap * Math.SQRT2;
    const o = toS({ x: 0, y: 0, z: 0 });
    // Along a line x + y holds still (`sum`); `at` is the place along it.
    const ring = screenPoints.map(p => ({ sum: p.x + p.y - o.x - o.y, at: p.x - p.y }));
    const glass = ctx.canvas ? [-o.x - o.y, ctx.canvas.width + ctx.canvas.height - o.x - o.y] : [-Infinity, Infinity];
    const first = Math.ceil(Math.max(Math.min(...ring.map(p => p.sum)), glass[0]) / step);
    const last = Math.floor(Math.min(Math.max(...ring.map(p => p.sum)), glass[1]) / step);
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.beginPath();
    for (let n = first; n <= last; n += 1) {
      const sum = n * step;
      const cuts = [];
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        if ((a.sum <= sum) !== (b.sum <= sum)) cuts.push(a.at + (b.at - a.at) * (sum - a.sum) / (b.sum - a.sum));
      });
      cuts.sort((p, q) => p - q);
      const whole = sum + o.x + o.y;
      for (let k = 0; k + 1 < cuts.length; k += 2) {
        ctx.moveTo((whole + cuts[k]) / 2, (whole - cuts[k]) / 2);
        ctx.lineTo((whole + cuts[k + 1]) / 2, (whole - cuts[k + 1]) / 2);
      }
    }
    ctx.stroke();
    ctx.restore();
  };
  // THE NEWSPAPER SCREEN: black dots on a staggered grid, 6 px apart on the
  // SCREEN whatever the zoom, so the tone reads as a tone at every scale
  // rather than closing to a wash when zoomed out or opening to polka dots
  // when zoomed in. The radius is what makes a quarter of the area ink:
  // pi r^2 = 0.25 * 6^2, r = 1.69 (tests/shape-hatch.spec.js reads the mean
  // tone off the glass to hold it there). The grid hangs off the shape's
  // first corner so a pan carries the dots with the shape instead of
  // sliding the shape under a screen fixed to the glass. HATCH SCALE sizes
  // dot and pitch together, so the tone stays a quarter; never under half,
  // where the dots would close to a wash.
  const DOT_PITCH_PX = 6;
  const DOT_RADIUS_PX = Math.sqrt(0.25 * DOT_PITCH_PX * DOT_PITCH_PX / Math.PI);
  const DOT_INK = '#000000';
  const dotScreen = (ctx, screenPoints, ink = DOT_INK, scale = 1) => {
    const grow = Math.max(0.5, shapeHatchScaleOf(scale));
    const pitch = DOT_PITCH_PX * grow, radius = DOT_RADIUS_PX * grow;
    const xs = screenPoints.map(p => p.x), ys = screenPoints.map(p => p.y);
    // Clipped to the glass as well as the shape: a shape zoomed far in is
    // acres of off-screen dots nobody sees.
    const glassW = ctx.canvas ? ctx.canvas.width : Infinity;
    const glassH = ctx.canvas ? ctx.canvas.height : Infinity;
    const x0 = Math.max(Math.min(...xs), -pitch), x1 = Math.min(Math.max(...xs), glassW + pitch);
    const y0 = Math.max(Math.min(...ys), -pitch), y1 = Math.min(Math.max(...ys), glassH + pitch);
    if (x1 <= x0 || y1 <= y0) return;
    const ax = screenPoints[0].x, ay = screenPoints[0].y;
    const startRow = Math.floor((y0 - ay) / pitch);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (let row = startRow; ay + row * pitch <= y1; row += 1) {
      const y = ay + row * pitch;
      const shift = (row % 2) ? pitch / 2 : 0;
      const startCol = Math.floor((x0 - ax - shift) / pitch);
      for (let col = startCol; ax + shift + col * pitch <= x1; col += 1) {
        const x = ax + shift + col * pitch;
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, Math.PI * 2);
      }
    }
    ctx.fill();
    ctx.restore();
  };

  // A LIBRARY DETAIL'S TITLE under its frame: the bubble, the name on its
  // line, the scale and the lines typed under it. Every size is paper inches
  // times `inchPx`, so LAYOUT and MODEL letter it alike (jb, 27 Dec 2026:
  // "make it so the text on the bottom doesn't change when i zoom in and out
  // ... it shows the size that will be shown on the layout"). `sheet` splits
  // the bubble; MODEL, which has no sheet, leaves it out. `x` and `right` are
  // the frame's dashed sides: the bubble's LEFT edge is on the left one and the
  // line stops at the right one, so the title is as wide as the frame (jb, 28
  // Dec 2026: "i said RIGHT but i meant LEFT side of the circle"). Gives back
  // the box it filled.
  const DETAIL_TITLE_IN = Object.freeze({ bubble: 0.24, gap: 0.12, name: 0.14, small: 0.112 });
  function drawDetailTitle2D(ctx, { x, right, bottom, inchPx, ink, number, sheet, name, card, scaleText }) {
    const T = DETAIL_TITLE_IN;
    const r = T.bubble * inchPx, cx = x + r, cy = bottom + T.gap * inchPx + r;
    const left = cx + r + 0.06 * inchPx;
    const end = Math.max(right, cx + r + 1.6 * inchPx);
    const split = sheet !== undefined && sheet !== null;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = Math.max(0.75, inchPx / 96 * 1.2);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(split ? cx - r : cx + r, cy);
    ctx.lineTo(end, cy);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${r * 0.8}px 'Barlow Condensed', sans-serif`;
    ctx.fillText(String(number), cx, split ? cy - r * 0.45 : cy);
    if (split) ctx.fillText(String(sheet), cx, cy + r * 0.48);
    // THE NAME ON THE LINE, the scale and its lines under it.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.font = `600 ${T.name * inchPx}px 'Barlow Condensed', sans-serif`;
    // Only what is typed: no (TYP.) of our own on the end (jb, 28 Dec 2026:
    // "i will add it in if i need the word 'TYP'").
    ctx.fillText(name, left, cy - 0.03 * inchPx);
    ctx.textBaseline = 'top';
    ctx.font = `400 ${T.small * inchPx}px 'Barlow Condensed', sans-serif`;
    const F = window.DraftDrawingFormat;
    const rows = F && F.detailTitleRows
      ? F.detailTitleRows(card, scaleText, text => ctx.measureText(text).width, end - left) : [scaleText];
    rows.forEach((row, i) => ctx.fillText(row, left, cy + (0.03 + i * T.name) * inchPx));
    ctx.restore();
    return { x0: x, x1: end, y0: cy - r, y1: Math.max(cy + r, cy + (0.03 + rows.length * T.name) * inchPx) };
  }

  // A SHAPE HATCH FOR ANY PAINTER that fills a ring of its own with one (jb,
  // 20 Dec 2026: the deck stair's concrete pad wears CONC, "transparent with
  // the hatch marks light grey", and "i can also adjust that hatch myself").
  // Fills the path the caller has just traced -- solid, dots, a finish, CONC
  // or GRASS, exactly as a SHAPE does -- with `ink` for the marks. False for
  // an id it does not know, so the caller draws nothing.
  function shapeHatchFill2D(ctx, toS, screenPoints, id, ink, scale) {
    const hatch = shapeHatchOf(id);
    if (!hatch || !Array.isArray(screenPoints) || screenPoints.length < 3) return false;
    const mark = shapeHatchInk(ink);
    if (hatch.fill) { ctx.fillStyle = hatch.fill; ctx.fill(); }
    if (hatch.dots) dotScreen(ctx, screenPoints, mark, scale);
    if (hatch.finish) finishScreen(ctx, toS, screenPoints, hatch.finish, mark, scale);
    if (hatch.scatter) scatterIn(ctx, toS, screenPoints, hatch.scatter, mark, scale);
    if (hatch.lines) lineScreen(ctx, toS, screenPoints, mark, scale);
    return true;
  }

  // THE OUTLINE'S LINETYPE (jb, 6 Nov: "LINETYPE for the exterior line. offer
  // all the linetypes we have already"): the four of line-styles.js. A shape
  // with no `style` -- every one from before today -- keeps the 7,4 dash it
  // has always worn, and DASHED means that same dash, so picking the chip
  // that is already lit changes nothing on the sheet.
  const SHAPE_DASH = Object.freeze([7, 4]);
  function shapeDashOf(style) {
    const id = String(style ?? 'dashed');
    if (id === 'dashed') return SHAPE_DASH;
    const LS = window.DraftLineStyles;
    const found = LS && LS.styleOf(id);
    return found ? found.dash : SHAPE_DASH;
  }

  function drawShape2D(ctx, toS, shape, options = {}, env) {
    const points = shape?.points || [];
    if (points.length < 2) return;
    const { preview = false } = options;
    const screenPoints = points.map(toS);
    const hatch = preview ? null : shapeHatchOf(shape.hatch);
    // AN EDGE MAY BE AN ARC (jb, 11 Nov): a corner's `bulge` bends the edge
    // leaving it, traced with the same arc a bent line draws. The hatch
    // screens and the label sit on the flattened ring, so a bow past the
    // corners is screened and the name of a circle is at its centre.
    const G = typeof window !== 'undefined' ? window.DraftGeometry2D : null;
    const arced = !!(G && G.loopHasArcs && G.loopHasArcs(points));
    const flatPoints = arced ? G.flattenLoop(points).map(toS) : screenPoints;
    // THE PATH IS TRACED TWICE when a hatch is drawn: a hatch begins paths
    // of its own, and save/restore does not bring the shape's back, so the
    // outline stroked after a dot screen would ring every dot and leave the
    // shape itself unstroked. The second trace is what the stroke below
    // strokes.
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(screenPoints[0].x, screenPoints[0].y);
      if (arced) {
        const count = points.length >= 3 ? points.length : points.length - 1;
        for (let index = 0; index < count; index += 1) {
          const seg = G.loopSegment(points, index);
          traceSegTo2D(ctx, toS, seg, env, screenPoints[(index + 1) % points.length]);
        }
      } else {
        screenPoints.slice(1).forEach(point => ctx.lineTo(point.x, point.y));
      }
      if (points.length >= 3) ctx.closePath();
    };
    ctx.save();
    trace();
    if (points.length >= 3) {
      // Derived from the skin's own shape colour, like the roof's wash. These
      // three were rgba(63,143,122,...) -- #3f8f7a, which is draw-shape's
      // NIGHT value -- while the committed stroke below already read
      // env.shapeColor. So on the day page a shape was previewed in the night
      // green and changed colour the moment it was committed: 4.27 becoming
      // 5.56 against the same ground, visible as a shift rather than a fault.
      if (!hatch) {
        ctx.fillStyle = atAlpha(env.shapeColor, preview ? 0.06 : 0.09);
        ctx.fill();
      } else if (hatch.fill) {
        ctx.fillStyle = hatch.fill;
        ctx.fill();
      }
      const ink = shapeHatchInk(shape.hatchColor);
      if (hatch && hatch.dots) { dotScreen(ctx, flatPoints, ink, shape.hatchScale); trace(); }
      if (hatch && hatch.finish) { finishScreen(ctx, toS, flatPoints, hatch.finish, ink, shape.hatchScale); trace(); }
      if (hatch && hatch.scatter) { scatterIn(ctx, toS, flatPoints, hatch.scatter, ink, shape.hatchScale); trace(); }
      if (hatch && hatch.lines) { lineScreen(ctx, toS, flatPoints, ink, shape.hatchScale); trace(); }
    }
    // ITS OUTLINE'S OWN WEIGHT AND COLOUR (jb, 21 Dec 2026), when picked:
    // a weight from line-styles.js's six, the dash grown with it so a BOLD
    // dashed edge keeps its rhythm; a #rrggbb ink. Neither picked is the
    // 1.5 px outline in the page's shape colour every shape has drawn with.
    const LS = typeof window !== 'undefined' ? window.DraftLineStyles : null;
    const weight = !preview && LS && LS.weightOf ? LS.weightOf(shape.lineWeight) : null;
    const lineInk = !preview && /^#[0-9a-f]{6}$/i.test(String(shape.lineColor ?? '')) ? shape.lineColor : null;
    const width = weight ? weight.px : 1.5;
    ctx.strokeStyle = preview ? atAlpha(env.shapeColor, 0.72) : (lineInk || env.shapeColor);
    ctx.lineWidth = width;
    const dash = preview ? SHAPE_DASH : shapeDashOf(shape.style);
    ctx.setLineDash(width > 1.5 ? dash.map(d => d * width / 1.5) : dash);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!preview && !env.isPrinting) {
      ctx.fillStyle = env.shapeColor;
      screenPoints.forEach(point => ctx.fillRect(point.x - 2.5, point.y - 2.5, 5, 5));
    }
    // WHAT THE SHAPE SAYS ABOUT ITSELF, centred: its room / site label on
    // one line, and under it the flooring finish and the measured area (jb,
    // 6 Nov). The area is written when SHOW AREA is on -- and, as it has
    // been since the flooring work, on a flooring area that was never told
    // otherwise. Each line gets its own backing so it reads over any hatch,
    // black included.
    if (!preview && points.length >= 3) {
      const type = shape.flooring && (env.flooringTypes || []).find(entry => entry.id === shape.flooring.type);
      const areaOn = shape.showArea === true || (!!shape.flooring && shape.showArea !== false);
      const name = String(shape.label || '').trim();
      const area = arced && G.loopAreaSqFt ? G.loopAreaSqFt(points) : env.outlineAreaSqFt(points);
      const detail = [type?.label, areaOn && env.areaLabel ? env.areaLabel(area) : null]
        .filter(Boolean).join(' · ');
      // On a sheet the lettering holds its printed size (jb, 19 Nov), by the
      // sheet's `inkScale` as the dimensions do; 1 at print and on MODEL.
      const ink = inkOf(env) * textScaleOf(env);
      const lines = [
        ...(name ? [{ text: name, font: `700 ${12 * ink}px 'Barlow Condensed', system-ui, sans-serif`, high: 16 * ink }] : []),
        ...(detail ? [{ text: detail, font: `600 ${11 * ink}px 'Barlow Condensed', system-ui, sans-serif`, high: 15 * ink }] : []),
      ];
      if (lines.length) {
        const cx = flatPoints.reduce((sum, pt) => sum + pt.x, 0) / flatPoints.length;
        const cy = flatPoints.reduce((sum, pt) => sum + pt.y, 0) / flatPoints.length;
        const total = lines.reduce((sum, line) => sum + line.high, 0);
        let y = cy - total / 2;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        lines.forEach(line => {
          ctx.font = line.font;
          const textWidth = ctx.measureText(line.text).width;
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.fillRect(cx - textWidth / 2 - 3 * ink, y, textWidth + 6 * ink, line.high);
          ctx.fillStyle = env.shapeColor;
          ctx.fillText(line.text, cx, y + line.high / 2);
          y += line.high;
        });
      }
    }
    ctx.restore();
  }

  // A BEAM IS ONE SPAN BETWEEN TWO SUPPORTS, flush or dropped
  // (MODEL.dc.html:2402). The old page draws it as a 3px line, dashed when
  // dropped, with the mode written above the midpoint — this is that drawing,
  // moved into the module so the cut views and LAYOUT's sheets can reach it
  // too. A painter that lives in one page is the five-copies mistake again.
  //
  // COLOUR COMES FROM env, NOT FROM HERE. The old page's #7a4a21 is 2.23 on
  // this page's night ground, under the 3.0 non-text floor, and hardcoding it
  // would repeat the fault draw-roof was moved off for.
  //
  // pxPerFt IS DERIVED FROM toS rather than passed. A caller that computed it
  // differently from the transform it also passed would draw a beam whose
  // label sits somewhere the beam is not, and the two would drift silently.
  const COLUMN_SIZE_IN = 3;   // 3"ø adjustable steel telepost, MODEL.dc.html:2431

  // ── `below`: THE SAME BEAM, SEEN FROM THE FLOOR IT HOLDS UP ──────────────
  //
  // Movie, 13 Oct: "the main floor support beam should show on the MAIN FLOOR
  // (layout) and the foundation plan". It is ONE beam. It is filed on the
  // level that frames the floor, and the floor's own sheet shows it as
  // context -- the way each plan already draws the openings in the floor
  // above it -- rather than a second record on the second sheet for an edit
  // to one of them to drift away from.
  //
  // LIGHTER, AND IT SAYS SO. At full weight a beam line on a floor layout
  // reads as a beam IN that floor, which is a different thing to build.
  //
  // IT STILL PRINTS. The sheet that goes out showing the beam under the floor
  // is the whole request, so this is alpha and not a no-print rule; the label
  // is the only part printing drops, as it is for every beam.
  // THE JOIST CALLOUT, ONE PER BAY (Movie, 16 Oct, on the 2ND FL FLOOR
  // LAYOUT): an arrowed span line perpendicular to the beam in every bay,
  // with the short form beside it ("ENGINEERED OWJ 19-1/4""). `callout` is
  // build-house joistBays' answer plus its `label`: { axis, label, bays:
  // [{ at, from, to }] }, `at` on the beam axis and from/to on the joist
  // axis. The ink is the structure's own (env.joistColor, else the column
  // ink); the label drops on a printing pass the way the beam tag does.
  const JOIST_ARROW_PX = 11;
  const JOIST_ARROW_SPREAD = 0.45;   // radians either side of the shaft, about 26 degrees
  function drawJoistSpans2D(ctx, toS, callout, options = {}, env) {
    if (!callout || !Array.isArray(callout.bays) || !callout.bays.length) return;
    const { below = false } = options;
    const colour = env.joistColor || env.columnColor;
    ctx.save();
    ctx.strokeStyle = colour;
    ctx.fillStyle = colour;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    if (below) ctx.globalAlpha = 0.45;
    // OPEN V HEADS, bigger than the old 5px filled ones and smaller than
    // jb's markup (jb, 25 Nov 2026: "make the arrows bigger than yours but
    // mine are too big, and should be black lines"). Two strokes, no fill,
    // in the column ink (black on the day skin).
    const size = JOIST_ARROW_PX;
    const spread = JOIST_ARROW_SPREAD;
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const arrow = (point, angle) => {
      ctx.beginPath();
      ctx.moveTo(point.x + size * Math.cos(angle + Math.PI - spread), point.y + size * Math.sin(angle + Math.PI - spread));
      ctx.lineTo(point.x, point.y);
      ctx.lineTo(point.x + size * Math.cos(angle + Math.PI + spread), point.y + size * Math.sin(angle + Math.PI + spread));
      ctx.stroke();
    };
    callout.bays.forEach(bay => {
      const p1 = callout.axis === 'x' ? { x: bay.from, z: bay.at } : { x: bay.at, z: bay.from };
      const p2 = callout.axis === 'x' ? { x: bay.to, z: bay.at } : { x: bay.at, z: bay.to };
      const a = toS({ ...p1, y: 0 }), b = toS({ ...p2, y: 0 });
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      // THE ARROWHEADS POINT OUT, at the bearings the joists land on.
      arrow(a, angle + Math.PI);
      arrow(b, angle);
      if (callout.label && !env.isPrinting) {
        labelAlongLine2D(ctx, a, b, callout.label, { font: env.labelFont, color: colour, offset: 5 });
      }
      // A BAY PAST WHAT ITS JOIST REACHES says so on the other side of its
      // arrow (build-house overSpanBays).
      if (bay.warn && !env.isPrinting) {
        labelAlongLine2D(ctx, a, b, bay.warn, { font: env.labelFont, color: colour, offset: -5, baseline: 'top' });
      }
    });
    ctx.restore();
  }

  // ── ONE JOIST CALLOUT: AN ARROW AND ITS TEXT (jb, 25 Nov 2026) ─────────
  // "put the text on top or bottom of the line", one per floor area / deck,
  // movable, editable. `callout` is { start, end, text, side } in plan feet
  // ('above' or 'below' the line as it reads; above when unsaid): the shaft
  // bearing to bearing, an open V at each end (drawJoistSpans2D's heads), and
  // the text along it. `options.color` overrides the structure ink (a LINE
  // record's own colour), `options.inkScale` scales the heads and the
  // lettering on a sheet, `options.headScale` shrinks the heads' arm length
  // on top of that (and nothing else), `options.noText` leaves the words
  // off. Answers the screen ends { a, b } for a page's click, or null.
  function drawJoistCallout2D(ctx, toS, callout, env = {}, options = {}) {
    if (!callout?.start || !callout?.end) return null;
    const a = toS({ x: callout.start.x, y: 0, z: callout.start.z });
    const b = toS({ x: callout.end.x, y: 0, z: callout.end.z });
    if (Math.hypot(b.x - a.x, b.y - a.y) < 1) return null;
    const ink = Number.isFinite(options.inkScale) && options.inkScale > 0 ? options.inkScale : 1;
    const colour = options.color || env.joistColor || env.columnColor || '#1d1f20';
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const headScale = Number.isFinite(options.headScale) && options.headScale > 0 ? options.headScale : 1;
    const size = JOIST_ARROW_PX * ink * headScale;
    ctx.save();
    ctx.strokeStyle = colour;
    ctx.fillStyle = colour;
    ctx.lineWidth = 1.25 * ink;
    if (ctx.setLineDash) ctx.setLineDash([]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    const head = (tip, dir) => {
      ctx.beginPath();
      ctx.moveTo(tip.x + size * Math.cos(dir + Math.PI - JOIST_ARROW_SPREAD), tip.y + size * Math.sin(dir + Math.PI - JOIST_ARROW_SPREAD));
      ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(tip.x + size * Math.cos(dir + Math.PI + JOIST_ARROW_SPREAD), tip.y + size * Math.sin(dir + Math.PI + JOIST_ARROW_SPREAD));
      ctx.stroke();
    };
    head(a, angle + Math.PI);
    head(b, angle);
    const text = String(callout.text ?? '').replace(/\s+/g, ' ').trim();
    if (text && !options.noText) {
      const below = callout.side === 'below';
      const px = Math.round(9 * ink * 100) / 100;
      labelAlongLine2D(ctx, a, b, text, {
        font: ink === 1 && env.labelFont ? env.labelFont : `600 ${px}px 'Barlow Condensed', system-ui, sans-serif`,
        color: colour, offset: (below ? -5 : 5) * ink, baseline: below ? 'top' : 'bottom' });
    }
    // THE ENGINEERING MARK of a bay past its joist's reach, on the other side.
    const warn = String(callout.warn ?? '').trim();
    if (warn && !options.noText) {
      const textBelow = callout.side === 'below';
      const markPx = Math.round(9 * ink * 100) / 100;
      labelAlongLine2D(ctx, a, b, warn, {
        font: ink === 1 && env.labelFont ? env.labelFont : `600 ${markPx}px 'Barlow Condensed', system-ui, sans-serif`,
        color: colour, offset: (textBelow ? 5 : -5) * ink, baseline: textBelow ? 'bottom' : 'top' });
    }
    ctx.restore();
    return { a, b };
  }
  // The callout under a screen point (within `tol` px of its shaft), or null.
  // TIGHT, 4 px: a callout stands inside the floor it calls out, and a press
  // meant for the floor beside its shaft must still reach the floor.
  function joistCalloutAt(hits, sx, sy, tol = 4) {
    let best = null, bestD = Infinity;
    (Array.isArray(hits) ? hits : []).forEach(hit => {
      const { a, b } = hit;
      const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
      if (!len2) return;
      const t = Math.max(0, Math.min(1, ((sx - a.x) * dx + (sy - a.y) * dy) / len2));
      const d = Math.hypot(sx - (a.x + t * dx), sy - (a.y + t * dy));
      if (d <= tol && d < bestD) { bestD = d; best = hit; }
    });
    return best;
  }

  // WHICH SIDE OF EACH BEAM ITS TAG GOES, AND WHETHER IT GETS ONE (Movie, 16
  // Oct, on the 2ND FL FLOOR LAYOUT: the FLUSH/DROPPED BEAM note and the
  // beam's string on OPPOSITE sides of the beam, and one note for a beam laid
  // in pieces). Answers a Map of beam id -> +1 / -1 (the side across the
  // beam, in plan units: +z under a level beam, +x right of an upright one)
  // or 0 for a piece that says nothing because another piece on its line
  // already does.
  //
  // THE STRING IS READ FROM THE DIMENSIONS, not re-derived: a column row
  // (`layer`, A-DIMS-COLS by default) running parallel to the beam, overlapping
  // it along, within `nearFt` across. Its side is the string's side; the tag
  // takes the other. With no string the tag keeps its old side, -across.
  //
  // ONE TAG PER LINE: pieces that share a line (within ON_LINE_FT across,
  // the same axis) tag the longest piece only. The string spans the whole
  // line, so the longest piece's middle is where a reader looks.
  function beamTagSides(beams, dimensions, options = {}) {
    const { layer = 'A-DIMS-COLS', nearFt = 4 } = options;
    const ON_LINE_FT = 0.5;
    const sides = new Map();
    const list = (Array.isArray(beams) ? beams : []).filter(beam => beam?.start && beam?.end);
    const rows = (Array.isArray(dimensions) ? dimensions : [])
      .filter(dim => dim?.start && dim?.end && (dim.layer || null) === layer);
    const axisOf = item => (Math.abs(item.end.x - item.start.x) >= Math.abs(item.end.z - item.start.z)
      ? { along: 'x', across: 'z' } : { along: 'z', across: 'x' });
    const lines = [];
    list.forEach(beam => {
      const { along, across } = axisOf(beam);
      const fixed = (beam.start[across] + beam.end[across]) / 2;
      const lo = Math.min(beam.start[along], beam.end[along]);
      const hi = Math.max(beam.start[along], beam.end[along]);
      let line = lines.find(other => other.along === along && Math.abs(other.fixed - fixed) <= ON_LINE_FT);
      if (!line) { line = { along, across, fixed, lo, hi, pieces: [] }; lines.push(line); }
      line.lo = Math.min(line.lo, lo); line.hi = Math.max(line.hi, hi);
      line.pieces.push({ beam, length: hi - lo });
    });
    lines.forEach(line => {
      const { along, across } = line;
      // THE STRING'S SIDE, if a column row rides this line.
      let stringSide = 0;
      rows.forEach(dim => {
        const axis = axisOf(dim);
        if (axis.along !== along) return;
        const at = (dim.start[across] + dim.end[across]) / 2;
        const dLo = Math.min(dim.start[along], dim.end[along]);
        const dHi = Math.max(dim.start[along], dim.end[along]);
        if (Math.min(dHi, line.hi) - Math.max(dLo, line.lo) <= 0) return;
        const off = at - line.fixed;
        if (Math.abs(off) <= ON_LINE_FT || Math.abs(off) > nearFt) return;
        if (stringSide === 0 || Math.abs(off) < Math.abs(stringSide)) stringSide = off;
      });
      const side = stringSide === 0 ? -1 : (stringSide > 0 ? -1 : 1);
      const longest = line.pieces.reduce((best, piece) => (piece.length > best.length ? piece : best));
      line.pieces.forEach(piece => sides.set(piece.beam.id, piece === longest ? side : 0));
    });
    return sides;
  }

  // THE OVERHEAD CONVENTION (Movie, 16 Oct, MAIN FL PLAN sheet 7): "anything
  // above the cut is drawn lighter weight with a dash-dot line -- the beam in
  // the floor system above (or dropped) on the floor it is over (columns
  // already shown); upper kitchen cabinets; ... Beams dash-dot; cantilevers,
  // overhangs and uppers dashed." One alpha for everything over the cut, two
  // dash patterns: dash-dot for a beam, dashed for the rest.
  const OVERHEAD_ALPHA = 0.5;
  // jb, 19 Nov 2026: "it should be bolder with longer dashes and thicker
  // dots ... maybe squared off dots". A dot as long as the line is wide,
  // with butt caps, is a square.
  const BEAM_ABOVE_WIDTH = 3;
  const OVERHEAD_DASH_DOT = Object.freeze([20, 7, BEAM_ABOVE_WIDTH, 7]);
  const OVERHEAD_DASH = Object.freeze([6, 4]);
  // jb, 19 Nov 2026: "the thickness of the line is nice on the foundation
  // plan" -- the 3px a beam on its own plan always had, now everywhere.
  const BEAM_WIDTH = 3;
  const BEAM_DASH_DOT = Object.freeze([28, 9, BEAM_WIDTH, 9]);
  // THE DOOR BUCKS ON A GARAGE'S FOUNDATION PLAN (Movie, 16 Oct): each one a
  // door's width plus 2" a side across the concrete, read off door-bucks.js.
  // The concrete's hatch is knocked out to the paper (env.paperColor), the
  // slab pours through in its own light blue (env.slabFill), the two ends
  // across the wall and the outside face are drawn in the wall's ink, and
  // the inside face -- below the slab -- lighter (env.belowAlpha).
  function drawDoorBucks2D(ctx, toS, bucks, env = {}) {
    if (!Array.isArray(bucks) || !bucks.length) return;
    const ink = env.wallInk || '#1d1f20';
    bucks.forEach(buck => {
      const at = (along, across) => toS({
        x: buck.centre.x + buck.along.x * along + buck.across.x * across,
        y: 0,
        z: buck.centre.z + buck.along.z * along + buck.across.z * across,
      });
      const c = [at(-buck.halfLen, buck.startOff), at(buck.halfLen, buck.startOff),
        at(buck.halfLen, buck.endOff), at(-buck.halfLen, buck.endOff)];
      const line = (a, b) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
      ctx.save();
      ctx.setLineDash([]);
      ctx.beginPath();
      c.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      if (env.paperColor) { ctx.fillStyle = env.paperColor; ctx.fill(); }
      if (env.slabFill) { ctx.fillStyle = env.slabFill; ctx.fill(); }
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      // THE ENDS, across the wall: where the concrete stops.
      line(c[0], c[3]);
      line(c[1], c[2]);
      // THE OUTSIDE FACE in ink; THE INSIDE FACE, below the slab, lighter.
      const insideIsEnd = buck.insideFace !== 'start';
      line(insideIsEnd ? c[0] : c[3], insideIsEnd ? c[1] : c[2]);
      ctx.globalAlpha *= Number.isFinite(env.belowAlpha) ? env.belowAlpha : 0.4;
      line(insideIsEnd ? c[3] : c[0], insideIsEnd ? c[2] : c[1]);
      ctx.restore();
    });
  }

  function drawBeam2D(ctx, toS, beam, options = {}, env) {
    if (!beam?.start || !beam?.end) return;
    // `tag`: undefined keeps the old label, -across on every beam; 0 or
    // false draws none; +1 / -1 puts it on that side (beamTagSides).
    // `below`: the beam under this floor, drawn on the floor layout it holds
    // up. `above`: the beam in the floor system OVER this plan, dash-dot and
    // lighter whatever its mode -- it is above the cut, which is what the
    // dash-dot says; FLUSH or DROPPED is the label's to tell.
    const { preview = false, below = false, above = false, tag } = options;
    const a = toS(beam.start);
    const b = toS(beam.end);
    ctx.save();
    ctx.strokeStyle = env.beamColor;
    ctx.lineWidth = above ? BEAM_ABOVE_WIDTH : BEAM_WIDTH;
    ctx.lineCap = 'butt';
    // EVERY BEAM IS DASH-DOT (jb, 19 Nov 2026: "make the beam dash-dot"),
    // flush or dropped alike -- the span tags say which (drawBeamSpanTags2D).
    // Over the cut it keeps the lighter overhead pattern; a beam on its own
    // plan takes a longer one, sized for the heavier line.
    ctx.setLineDash(above ? [...OVERHEAD_DASH_DOT] : [...BEAM_DASH_DOT]);
    if (preview) ctx.globalAlpha = 0.72;
    if (below) ctx.globalAlpha = 0.45;
    if (above) ctx.globalAlpha = OVERHEAD_ALPHA;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const silent = tag === 0 || tag === false || tag === null;
    if (!preview && !env.isPrinting && !silent) {
      // ALONG the beam, not across it. See labelAlongLine2D. THE SIDE: the
      // helper writes at -offset, which is the -across side of the beam in
      // plan units (above a level beam, left of an upright one -- the label
      // is turned to read from the bottom or the right). A +across tag is
      // the same text at +offset, hung from its top so it still clears the
      // line.
      const flip = tag === 1 || tag === '+';
      // THE GAP TO THE LINE ZOOMS WITH THE WORDS (jb, 17 Dec 2026: "the text
      // for FLUSH BEAM etc changes size as i zoom in and out"). The letters
      // already took the sheet's ink scale; the 5px gap did not, so zooming in
      // walked the name onto the line and zooming out floated it off. 1 on
      // paper and in MODEL's FREE text, so neither moves.
      const gap = 5 * inkOf(env);
      // A MARK the engineer typed names the beam instead (Movie, 19 Oct).
      // A FLUSH beam in a known deck is the engineered LVL that frames it
      // (jb, 16 Nov 2026: "should say ENGD LVL FLUSH BEAM", the 14" belongs
      // on the floor joists' callout). The caller knows the deck through
      // build-house beamDepthLabel -- handed per beam, or asked of the env
      // (a LAYOUT sheet's); the depth itself is the joists', not printed.
      // A span-tagged line is named as an LVL in the deck whatever the mode of
      // the piece carrying the name, so a flip of one span cannot rename it.
      const asked = options.spanTags === true ? { ...beam, mode: 'flush' } : beam;
      const depthLabel = options.depthLabel != null ? options.depthLabel
        : (typeof env.beamDepthLabel === 'function' ? env.beamDepthLabel(asked) : null);
      // WITH SPAN TAGS (options.spanTags, jb 19 Nov 2026) each span between
      // columns says FLUSH or DROPPED for itself, so the line's name leaves
      // the word out rather than contradict a span that differs.
      const spanTagged = options.spanTags === true;
      const named = typeof beam.mark === 'string' && beam.mark.trim() ? beam.mark.trim()
        : spanTagged ? (depthLabel ? 'ENGD LVL BEAM' : 'BEAM')
          : (beam.mode === 'dropped' ? 'DROPPED BEAM'
            : (depthLabel ? 'ENGD LVL FLUSH BEAM' : 'FLUSH BEAM'));
      // AND A BEAM BESIDE A BAY PAST THE TABLE CARRIES THE MARK TOO, on its
      // other side -- unless the engineer has named the beam already.
      if (options.warn && !(typeof beam.mark === 'string' && beam.mark.trim())) {
        labelAlongLine2D(ctx, a, b, options.warn,
          { font: env.labelFont, color: env.beamColor, offset: flip ? gap : -gap, baseline: flip ? 'bottom' : 'top' });
      }
      labelAlongLine2D(ctx, a, b,
        // NO "BELOW" (jb, 25 Nov 2026: "don't show BELOW, just ENGINEERED
        // LVL"): the lighter line already says it is under this floor.
        named + (above ? ' ABOVE' : ''),
        { font: env.labelFont, color: env.beamColor, offset: flip ? -gap : gap,
          baseline: flip ? 'top' : 'bottom' });
    }
    ctx.restore();
  }

  // ── FLUSH OR DROPPED, SPAN BY SPAN (jb, 19 Nov 2026) ───────────────────
  // "put flush or dropped on each section between columns and allow user to
  // click on flush or dropped to change it". A SPAN is a piece of beam from
  // one stop to the next, a stop being the piece's own ends and every column
  // standing on it (within SPAN_COLUMN_ON_FT, the pick's COLUMN_ON_BEAM_FT).
  // Pure: beams and columns in, spans in plan feet out, each with the piece
  // it lies on and that piece's mode.
  const SPAN_COLUMN_ON_FT = 0.25;
  const SPAN_MIN_FT = 0.25;
  function beamSpans(beams, columns) {
    const out = [];
    const posts = (Array.isArray(columns) ? columns : []).filter(c => c?.point);
    (Array.isArray(beams) ? beams : []).forEach(beam => {
      if (!beam?.start || !beam?.end) return;
      const dx = beam.end.x - beam.start.x, dz = beam.end.z - beam.start.z;
      const len = Math.hypot(dx, dz);
      if (len < SPAN_MIN_FT) return;
      const ux = dx / len, uz = dz / len;
      const stops = [0, len];
      // Every column standing on the line, ends included: a run of tags
      // never carries on past one (beamSpanRuns).
      const postAt = [];
      posts.forEach(c => {
        const px = c.point.x - beam.start.x, pz = c.point.z - beam.start.z;
        const t = px * ux + pz * uz;
        const off = Math.abs(px * -uz + pz * ux);
        if (off > SPAN_COLUMN_ON_FT || t < -SPAN_MIN_FT || t > len + SPAN_MIN_FT) return;
        postAt.push(t);
        if (t > SPAN_MIN_FT && t < len - SPAN_MIN_FT) stops.push(t);
      });
      const hasPost = t => postAt.some(p => Math.abs(p - t) <= SPAN_MIN_FT);
      stops.sort((a, b) => a - b);
      const at = t => ({ x: beam.start.x + ux * t, y: beam.start.y || 0, z: beam.start.z + uz * t });
      for (let i = 1; i < stops.length; i += 1) {
        if (stops[i] - stops[i - 1] < SPAN_MIN_FT) continue;
        out.push({ beam, from: stops[i - 1], to: stops[i], start: at(stops[i - 1]), end: at(stops[i]),
          mode: beam.mode === 'dropped' ? 'dropped' : 'flush',
          postAtStart: hasPost(stops[i - 1]), postAtEnd: hasPost(stops[i]) });
      }
    });
    return out;
  }

  // ONE TAG PER BEAM, NOT PER SPAN (jb, 25 Nov 2026: "only needs FLUSH /
  // DROPPED once per beam"). Spans on one line (same axis, within 0.5' across)
  // that touch end to end and share a mode run together into one tag at the
  // run's middle; a span whose mode differs from its neighbours keeps its own.
  // BUT NEVER ACROSS A COLUMN (jb, 14 Dec 2026: "can we split so the flush
  // dropped can be marked btween columns (2 seperate beams)"): a column on the
  // line ends the run, so each span between columns has its own tag and a
  // click flips that span alone. Pieces joined with no column between still
  // read as one.
  // A run of one is the span itself. A longer run is { beam, start, end, mode,
  // spans }, `spans` the pieces' spans it covers, which a click flips together.
  const RUN_TOUCH_FT = 0.05;
  function beamSpanRuns(spans) {
    const list = (Array.isArray(spans) ? spans : []).filter(span => span?.start && span?.end);
    const lines = [];
    list.forEach(span => {
      const along = Math.abs(span.end.x - span.start.x) >= Math.abs(span.end.z - span.start.z) ? 'x' : 'z';
      const across = along === 'x' ? 'z' : 'x';
      const fixed = (span.start[across] + span.end[across]) / 2;
      let line = lines.find(other => other.along === along && Math.abs(other.fixed - fixed) <= 0.5);
      if (!line) { line = { along, fixed, items: [] }; lines.push(line); }
      line.items.push({ span, lo: Math.min(span.start[along], span.end[along]), hi: Math.max(span.start[along], span.end[along]) });
    });
    const out = [];
    lines.forEach(line => {
      line.items.sort((a, b) => a.lo - b.lo);
      // A column at this point of the line, at either end of the span.
      const atPost = (span, v) => (span.postAtStart && Math.abs(span.start[line.along] - v) <= RUN_TOUCH_FT)
        || (span.postAtEnd && Math.abs(span.end[line.along] - v) <= RUN_TOUCH_FT);
      let run = null;
      const close = () => {
        if (!run) return;
        if (run.items.length === 1) { out.push(run.items[0].span); return; }
        const first = run.items[0].span;
        const at = v => (line.along === 'x' ? { x: v, y: first.start.y || 0, z: line.fixed } : { x: line.fixed, y: first.start.y || 0, z: v });
        out.push({ beam: first.beam, start: at(run.lo), end: at(run.hi), mode: first.mode,
          spans: run.items.map(item => item.span) });
      };
      line.items.forEach(item => {
        const column = run && (run.items.some(prior => atPost(prior.span, run.hi)) || atPost(item.span, item.lo));
        if (run && !column && item.span.mode === run.mode && Math.abs(item.lo - run.hi) <= RUN_TOUCH_FT) {
          run.items.push(item); run.hi = Math.max(run.hi, item.hi); return;
        }
        close();
        run = { mode: item.span.mode, lo: item.lo, hi: item.hi, items: [item] };
      });
      close();
    });
    return out;
  }

  // THE SPAN TAGS, each at its span's middle on the side of the line AWAY
  // from the line's name (beamTagSides' `tags`: the name's side for the
  // piece that carries it; every piece of that line takes the same side).
  // Answers what it drew in screen px, for the page's click: { span, cx, cy,
  // angle, halfW, y0, y1 } in the text's own turned frame.
  function drawBeamSpanTags2D(ctx, toS, spans, options = {}, env = {}) {
    const list = beamSpanRuns(spans);
    const tags = options.tags instanceof Map ? options.tags : new Map();
    const { above = false, below = false } = options;
    const hits = [];
    if (!list.length || env.isPrinting) return hits;
    // The name's side per line: a piece whose tag is +1 / -1 says it for
    // every piece collinear with it.
    const lineKey = beam => {
      const along = Math.abs(beam.end.x - beam.start.x) >= Math.abs(beam.end.z - beam.start.z) ? 'x' : 'z';
      const across = along === 'x' ? 'z' : 'x';
      return { along, fixed: (beam.start[across] + beam.end[across]) / 2 };
    };
    const named = [];
    tags.forEach((side, id) => {
      if (side !== 1 && side !== -1 && side !== '+' && side !== '-') return;
      const beam = list.find(span => span.beam.id === id)?.beam;
      if (beam) named.push({ ...lineKey(beam), flip: side === 1 || side === '+' });
    });
    // At the sheet's ink scale, gap and hit box with the letters (see drawBeam2D).
    const k = inkOf(env);
    const fontPx = 9 * k;
    ctx.save();
    if (env.labelFont) ctx.font = env.labelFont;
    // Over the cut lighter, under this floor lighter still: the line's own.
    ctx.globalAlpha = above ? OVERHEAD_ALPHA : (below ? 0.45 : ctx.globalAlpha);
    list.forEach(span => {
      const key = lineKey(span.beam);
      const name = named.find(n => n.along === key.along && Math.abs(n.fixed - key.fixed) <= 0.5);
      const flip = name ? name.flip : false;
      const a = toS(span.start), b = toS(span.end);
      const text = span.mode === 'dropped' ? 'DROPPED' : 'FLUSH';
      // Opposite the name: the name sits at -offset 5 (or +5 flipped).
      const offset = (flip ? 5 : -5) * k;
      const placed = labelAlongLine2D(ctx, a, b, text, { color: env.beamColor, offset,
        baseline: flip ? 'bottom' : 'top' });
      if (!placed) return;
      const pad = 3 * k;
      const halfW = ctx.measureText(text).width / 2 + pad;
      const y0 = flip ? -offset - fontPx - pad : -offset - pad;
      const y1 = flip ? -offset + pad : -offset + fontPx + pad;
      hits.push({ span, text, cx: placed.cx, cy: placed.cy, angle: placed.angle, halfW, y0, y1 });
    });
    ctx.restore();
    return hits;
  }
  // The span tag under a screen point, or null.
  function spanTagAt(hits, sx, sy) {
    let best = null, bestD = Infinity;
    (Array.isArray(hits) ? hits : []).forEach(hit => {
      const dx = sx - hit.cx, dy = sy - hit.cy;
      const c = Math.cos(-hit.angle), s = Math.sin(-hit.angle);
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) > hit.halfW || ly < hit.y0 || ly > hit.y1) return;
      const d = Math.hypot(lx, ly - (hit.y0 + hit.y1) / 2);
      if (d < bestD) { bestD = d; best = hit; }
    });
    return best;
  }

  // ── BEAM POCKETS (jb, 19 Nov 2026) ─────────────────────────────────────
  // "we need BEAM POCKETS at each end where it sits in the conc wall. make
  // them 4" in the conc and 8" wide on the plan." Worked out by
  // beam-pockets.js; painted here as a notch knocked out of the concrete's
  // hatch to the paper, its three cut edges in the wall's ink.
  function drawBeamPockets2D(ctx, toS, pockets, env = {}) {
    if (!Array.isArray(pockets) || !pockets.length) return;
    const ink = env.wallInk || '#1d1f20';
    pockets.forEach(pocket => {
      const c = (pocket.corners || []).map(p => toS({ x: p.x, y: 0, z: p.z }));
      if (c.length !== 4) return;
      ctx.save();
      ctx.setLineDash([]);
      ctx.beginPath();
      c.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      // Paper first, then the slab poured into the notch, as a buck takes it.
      [env.paperColor, env.slabFill].filter(Boolean).forEach(fill => { ctx.fillStyle = fill; ctx.fill(); });
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      // corners: [face lo, back lo, back hi, face hi] -- the face side is
      // open to the basement, so only the two sides and the back are drawn.
      ctx.beginPath();
      ctx.moveTo(c[0].x, c[0].y); ctx.lineTo(c[1].x, c[1].y);
      ctx.lineTo(c[2].x, c[2].y); ctx.lineTo(c[3].x, c[3].y);
      ctx.stroke();
      ctx.restore();
    });
  }

  // THE UPPER CABINETS OVER A KITCHEN PIECE, dashed and lighter (the overhead
  // convention above): a 12" deep box off the wall face, the full width of
  // the piece under it. Which kinds carry uppers is fixture-kinds.js's
  // answer (`uppers`), asked by the caller; this paints the one it is handed
  // through the same fixtureGeometry the piece itself was drawn by, so the
  // uppers sit exactly over it on either face of the wall.
  const UPPER_CABINET_DEPTH_FT = 1;
  // THE CABINET OVER A FRIDGE IS DEEPER (Movie, 24 Oct: "the fridge upper
  // cabinet should be 18" deep (rather than typical 12 ")").
  const FRIDGE_UPPER_DEPTH_FT = 1.5;
  const upperDepthFt = fixture => (fixture && (fixture.kind === 'fridge' || fixture.kind === 'fridge30')
    ? FRIDGE_UPPER_DEPTH_FT : UPPER_CABINET_DEPTH_FT);
  function drawUpperCabinets2D(ctx, toS, fixture, wall, env) {
    // MELDED, drawCounters2D draws every run of uppers as one.
    if (env.meldCounters === true) return;
    const geo = env.fixtureGeometry(fixture, wall);
    if (!geo || geo.tub) return;
    if (geo.piece) return;
    const dirC = geo.frontOff >= geo.backOff ? 1 : -1;
    const depth = Math.min(upperDepthFt(fixture), Math.abs(geo.frontOff - geo.backOff));
    const front = geo.backOff + dirC * depth;
    const P = (along, across) => toS(geo.frame.at(along, across));
    const c = [P(geo.alongStart, geo.backOff), P(geo.alongEnd, geo.backOff),
      P(geo.alongEnd, front), P(geo.alongStart, front)];
    ctx.save();
    ctx.strokeStyle = env.FIXTURE_COLOR;
    ctx.lineWidth = 1;
    ctx.globalAlpha *= OVERHEAD_ALPHA;
    ctx.setLineDash([...OVERHEAD_DASH]);
    ctx.beginPath();
    c.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // WHAT HANGS OVER THIS PLAN FROM THE STOREY ABOVE AND THE ROOF: the
  // cantilever of the floor above and the roof overhang (overhead-lines.js
  // works out which parts), dashed and lighter in the wall-edge ink. Plain
  // segments in plan feet; nothing is closed, because a cantilever is the
  // part of a loop that sticks out, not the loop.
  function drawOverheadLines2D(ctx, toS, segments, env = {}) {
    const list = Array.isArray(segments) ? segments : [];
    if (!list.length) return;
    ctx.save();
    ctx.strokeStyle = env.ink || '#1d1f20';
    ctx.lineWidth = 1;
    ctx.setLineDash([...OVERHEAD_DASH]);
    ctx.globalAlpha *= OVERHEAD_ALPHA;
    ctx.beginPath();
    list.forEach(seg => {
      if (!seg?.start || !seg?.end) return;
      const a = toS(seg.start), b = toS(seg.end);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // A TELEPOST IS A SQUARE, A PILE IS A CIRCLE, and both carry the cross that
  // marks their centre — the cross is what a drafter aligns to, so it extends
  // past the body and is drawn even when the body is not.
  //
  // The footing is resolved BY THE CALLER and passed in, the way drawFixture2D
  // takes its host wall: which footing a column has is the page's rule, not the
  // painter's, and a painter that guessed would answer differently from the
  // page that owns the answer.
  function drawColumn2D(ctx, toS, column, options = {}, env) {
    if (!column?.point) return;
    const { footing = null, centreOnly = false, preview = false, below = false,
      sizeIn: ownSizeIn = null, mark = null } = options;
    // A REAL RECORD RESOLVES ITS OWN POST when the caller has not, so every
    // sheet that paints columns (MODEL, LAYOUT, the composed plans) draws
    // the same post without each learning the rule.
    const BH = typeof window !== 'undefined' ? window.DraftBuildHouse : null;
    const post = options.post
      || (column.id != null && BH && typeof BH.postSpec === 'function' ? BH.postSpec(column) : null);
    const origin = toS({ x: 0, y: column.point.y || 0, z: 0 });
    const unit = toS({ x: 1, y: column.point.y || 0, z: 0 });
    const pxPerFt = Math.max(0.001, Math.hypot(unit.x - origin.x, unit.y - origin.y));
    const c = toS(column.point);
    const pile = footing?.pile === true;
    // A post on a pile (cut-view.js pilePosts) is a 6x6, not a telepost.
    // `post` (build-house.js postSpec, resolved by the caller) gives the
    // post's own shape and width, and a pile's square cap (jb, 25 Nov 2026).
    const sizeIn = pile ? (footing.sizeIn || 6) : (post?.sizeIn || ownSizeIn || COLUMN_SIZE_IN);
    const half = Math.max(2.5, (sizeIn / 12) * pxPerFt / 2);
    const round = pile || post?.shape === 'round';
    const cap = pile && post?.cap ? post.cap : null;
    const capHalf = cap ? Math.max(half + 1, (cap.sizeIn / 12) * pxPerFt / 2) : 0;
    const postHalf = cap ? Math.max(1.5, (post.sizeIn / 12) * pxPerFt / 2) : 0;
    // AN ELEPHANT FOOT (build-house.js 'efoot'): its precast square seen from
    // above, the post standing in it, and EF beside it.
    const efoot = footing?.efoot === true;
    const efHalf = efoot ? Math.max(half + 1, ((footing.sizeIn || 12) / 12) * pxPerFt / 2) : 0;

    ctx.save();
    ctx.strokeStyle = env.columnColor;
    ctx.lineWidth = 1.5;
    if (preview) ctx.globalAlpha = 0.72;
    // THE POSTS COME WITH THE BEAM. A beam drawn on the floor it carries with
    // nothing holding it up is half a drawing, so `below` reaches the posts
    // too and at the same weight -- see drawBeam2D.
    if (below) ctx.globalAlpha = 0.45;
    if (!centreOnly && cap) {
      // THE CAP IS WHAT YOU SEE FROM ABOVE: its square solid, the round pile
      // under it dashed, and the post standing on it.
      ctx.beginPath();
      ctx.rect(c.x - capHalf, c.y - capHalf, capHalf * 2, capHalf * 2);
      ctx.stroke();
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, half, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      if (post.shape === 'round') ctx.arc(c.x, c.y, postHalf, 0, Math.PI * 2);
      else ctx.rect(c.x - postHalf, c.y - postHalf, postHalf * 2, postHalf * 2);
      ctx.stroke();
    } else if (!centreOnly) {
      ctx.beginPath();
      if (round) ctx.arc(c.x, c.y, half, 0, Math.PI * 2);
      else ctx.rect(c.x - half, c.y - half, half * 2, half * 2);
      ctx.stroke();
    }
    if (!centreOnly && efoot) {
      ctx.beginPath();
      ctx.rect(c.x - efHalf, c.y - efHalf, efHalf * 2, efHalf * 2);
      ctx.stroke();
    }
    const cross = Math.max(half, capHalf, efHalf) + 4;
    ctx.beginPath();
    ctx.moveTo(c.x - cross, c.y); ctx.lineTo(c.x + cross, c.y);
    ctx.moveTo(c.x, c.y - cross); ctx.lineTo(c.x, c.y + cross);
    ctx.stroke();
    // THE SCHEDULE MARK IF THE CALLER HAS ONE, the diameter if it has not.
    // Movie, 15 Oct: "rather than noting the piles "12" PILE" just make each
    // pile "P1"" -- what a pile carries is a question about the outlines over
    // it, which is the page's to answer and not the painter's, so the mark
    // comes in beside the footing exactly as the footing does. The diameter
    // has not gone anywhere: it is the schedule's row, which is where a mark
    // is a mark OF something.
    const tag = pile ? (mark || footing.label) : efoot ? footing.label : null;
    if (tag && !preview && !env.isPrinting) {
      ctx.fillStyle = env.columnColor;
      ctx.font = env.labelFont;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(tag, c.x, c.y + Math.max(half, capHalf, efHalf) + 3);
    }
    ctx.restore();
  }

  // ── THE PAD UNDER A COLUMN, AND WHAT A DASHED RECTANGLE MEANS ────────────
  //
  // Movie, 25 Sep, on a built foundation showing its beam and three teleposts
  // and nothing beneath them: "we have beam and columns, but no footing, we
  // will need footings below the columns ... i think it had them already
  // 36\"x36\"x8\"dp". MODEL.dc.html:8403 drew exactly this and it never came
  // across.
  //
  // DASHED BECAUSE IT IS BURIED. Every other rectangle on the FOUNDATION plan
  // is concrete you can see from above; a pad is under the slab, and the dash
  // is the drawing saying so. Same reason the thickened-edge perimeter below
  // is dashed (cut-view.js:1670) rather than a different weight of solid.
  //
  // THE GROUP IS RESOLVED BY THE CALLER, like drawColumn2D's footing: which
  // pads pour together is build-house.js's rule, and a painter that clustered
  // for itself would answer differently from the page that owns the answer.
  function drawPadGroup2D(ctx, toS, group, options = {}, env) {
    if (!group || !Number.isFinite(group.minX) || !Number.isFinite(group.minZ)) return;
    const { label = '' } = options;
    const a = toS({ x: group.minX, y: 0, z: group.minZ });
    const b = toS({ x: group.maxX, y: 0, z: group.maxZ });
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    ctx.save();
    ctx.strokeStyle = env.columnColor;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
    if (label && !env.isPrinting) {
      ctx.fillStyle = env.columnColor;
      ctx.font = env.labelFont;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(label, x + w / 2, y + h + 3);
    }
    ctx.restore();
  }

  // ── WHAT IS OPEN IN THE FLOOR ABOVE ──────────────────────────────────────
  //
  // Movie, 25 Sep: "the stair, also on the foundation plan (on on floor plans
  // where the floor has an opening above uses a line with short dashes and
  // gaps with a med-lightweight pen draw where the openings in the floor ABOVE
  // are located".
  //
  // SHORT DASHES AND A LIGHTER PEN, and the two together are the convention
  // rather than either alone: the dash says "not on this level" and the weight
  // says "above, not below". The pad rectangle above is dashed too but drawn
  // at full weight, because a footing is a thing this plan is FOR; an opening
  // overhead is context.
  //
  // SHORTER THAN THE PAD'S DASH ON PURPOSE. A 5/4 dash and a 3/3 dash at the
  // same weight read as one line type at plan scale, and a drafter looking for
  // the difference between "buried footing" and "hole overhead" would not find
  // it.
  // A TRAY OR A VAULT ON A PLAN (jb, 29 Nov 2026: "show the dotted lines
  // for 'tray ceilings' or 'vaulted ceilings' on the roof plan and the 2nd
  // floor plan"). Each mark is geometry-2d's ceilingMarksFor: the outline
  // (dotted on the top floor and ROOF plans, solid on the CEILING plan),
  // a dropped tray's band dashed outside it, and its two-line tag in the
  // middle -- TRAY CEILING / RAISED 1'-0", VAULTED CEILING / 3/12 SCISSOR.
  // The tag holds its printed size on a sheet by `inkScale`, as a shape's
  // label does.
  // RETURNS EACH TAG'S BOX ON SCREEN ({ id, x0, y0, x1, y1 }), as the room
  // tag's painter does, so the page can pick and drag the words (jb, 21 Dec
  // 2026). A mark's `size` scales its lettering (OBJ / PROP TEXT).
  function drawCeilingMarks2D(ctx, toS, marks, options = {}, env = {}) {
    const list = (marks || []).filter(m => Array.isArray(m?.ring) && m.ring.length >= 3);
    const hits = [];
    if (!list.length) return hits;
    const ink = Number.isFinite(env.inkScale) && env.inkScale > 0 ? env.inkScale : 1;
    const colour = env.ceilingColor || env.shapeColor || '#3a3a3a';
    const ring = pts => {
      ctx.beginPath();
      pts.forEach((pt, i) => {
        const p = toS({ x: pt.x, y: 0, z: pt.z });
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.stroke();
    };
    ctx.save();
    ctx.strokeStyle = colour;
    list.forEach(m => {
      ctx.lineWidth = 1.2;
      ctx.setLineDash(m.dotted ? [1.5 * ink, 3 * ink] : []);
      ring(m.ring);
      if (m.band && m.band.length >= 3) {
        ctx.lineWidth = 1;
        ctx.setLineDash([6 * ink, 3 * ink]);
        ring(m.band);
      }
      ctx.setLineDash([]);
      if (options.tags === false || !Array.isArray(m.lines) || !m.lines.length) return;
      const c = toS({ x: m.at.x, y: 0, z: m.at.z });
      const k = ink * textScaleOf(env) * (Number(m.size) > 0 ? Number(m.size) : 1);
      const lines = m.lines.map((text, i) => ({ text,
        font: `${i ? 600 : 700} ${(i ? 10 : 11) * k}px 'Barlow Condensed', system-ui, sans-serif`,
        high: (i ? 13 : 14) * k }));
      let y = c.y - lines.reduce((t, l) => t + l.high, 0) / 2;
      const hit = { id: m.id, x0: c.x, y0: y, x1: c.x, y1: y };
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach(line => {
        ctx.font = line.font;
        const w = ctx.measureText(line.text).width;
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillRect(c.x - w / 2 - 2 * k, y, w + 4 * k, line.high);
        ctx.fillStyle = colour;
        ctx.fillText(line.text, c.x, y + line.high / 2);
        hit.x0 = Math.min(hit.x0, c.x - w / 2 - 2 * k);
        hit.x1 = Math.max(hit.x1, c.x + w / 2 + 2 * k);
        y += line.high;
      });
      hit.y1 = y;
      hits.push(hit);
    });
    ctx.restore();
    return hits;
  }

  function drawOpeningAbove2D(ctx, toS, points, options = {}, env) {
    const pts = (points || []).filter(pt => Number.isFinite(pt?.x) && Number.isFinite(pt?.z));
    if (pts.length < 3) return;
    const { alpha = 0.75 } = options;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = env.openingAboveColor || env.columnColor;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    pts.forEach((pt, index) => {
      const p = toS({ x: pt.x, y: 0, z: pt.z });
      if (index === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // A ROOM TAG: its name, optionally the area under it, and a quiet UNDER MIN
  // flag when the room fails the office's ROOM MINIMUMS table.
  //
  // THE PAINTER RETURNS ITS HIT BOX RATHER THAN RECORDING ONE. MODEL.dc.html's
  // version pushed onto `this._roomTagHits` as it drew, which is what kept it
  // local: a painter that writes to the page it is painting for cannot be
  // handed to a second page. The label's box is a fact ABOUT the paint, so it
  // comes back as a return value and the editor decides whether to remember
  // it. A sheet throws it away.
  //
  // WHICH TAGS SHOW AN AREA IS THE CALLER'S POLICY, not this function's --
  // MODEL.dc.html shows them on the main floor only, when the drafter has
  // asked for areas at all. So `env.areaFor` returns a string or nothing, and
  // this draws whatever it is given.
  // THE LINES UNDER THE NAME: the size as the drafter typed it (the caller's
  // `areaFor`), and the AREA the room's own shape measures (Movie, 23 Oct:
  // "a AREA marking under the ROOM TAG that can be toggled on and off") --
  // a shaped tag's, unless its switch is off. Shared with the page's pick
  // box so the box always covers what is drawn.
  function roomTagLines(tag, env) {
    const lines = [];
    const size = (env.areaFor && env.areaFor(tag)) || '';
    if (size) lines.push(size);
    const area = roomTagAreaLabel(tag, env);
    if (area) lines.push(area);
    return lines;
  }
  // The leader's two ends, in screen px: `to` is the nearest point of the
  // loop's edge to the tag, `from` is where the line leaves the text's box
  // (a 3 px margin round the name and its lines). Null while the tag's point
  // is inside its own loop, or when the tag has no loop.
  function roomTagLeader(tag, toS, box) {
    const pts = Array.isArray(tag.points) ? tag.points : [];
    if (pts.length < 3 || !tag.at || pointInLoop(tag.at, pts)) return null;
    let best = null;
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz;
      const t = len2 ? Math.max(0, Math.min(1, ((tag.at.x - a.x) * dx + (tag.at.z - a.z) * dz) / len2)) : 0;
      const q = { x: a.x + dx * t, z: a.z + dz * t };
      const d = Math.hypot(tag.at.x - q.x, tag.at.z - q.z);
      if (!best || d < best.d) best = { d, q };
    });
    const to = toS({ x: best.q.x, y: 0, z: best.q.z });
    const pad = 3;
    const left = box.x - box.w / 2 - pad, right = box.x + box.w / 2 + pad;
    const top = box.y - pad, bottom = box.y + box.h + pad;
    const cx = box.x, cy = (top + bottom) / 2;
    const vx = to.x - cx, vy = to.y - cy;
    if (Math.abs(vx) < 1e-6 && Math.abs(vy) < 1e-6) return null;
    // Where the ray from the box's centre to the loop leaves the box.
    let k = Infinity;
    if (vx > 0) k = Math.min(k, (right - cx) / vx); else if (vx < 0) k = Math.min(k, (left - cx) / vx);
    if (vy > 0) k = Math.min(k, (bottom - cy) / vy); else if (vy < 0) k = Math.min(k, (top - cy) / vy);
    if (!(k < 1)) return null; // the loop's edge is under the text already
    return { from: { x: cx + vx * k, y: cy + vy * k }, to };
  }
  function roomTagAreaLabel(tag, env) {
    if (!Array.isArray(tag.points) || tag.points.length < 3 || tag.areaShown === false) return '';
    const sqFt = loopArea(tag.points);
    if (!(sqFt > 0)) return '';
    return env.areaLabel ? env.areaLabel(sqFt) : `${Math.round(sqFt).toLocaleString('en-US')} SQ FT`;
  }
  const loopArea = points => Math.abs(points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length];
    return sum + (p.x * q.z - q.x * p.z) / 2;
  }, 0));

  // ── A ROOM TAG'S LOOK (jb, 11 Nov 2026) ────────────────────────────────
  // "add all the 'obj/prop' stuff appropriate for the room tag that is
  // already used in annotation": the tag carries the note's look fields --
  // heightFt (TEXT SIZE: lettered that many feet tall, so it zooms with the
  // drawing; absent = 13px at any zoom), font, rot (radians CCW), outline
  // (BORDER), fill (MASK), and for its leader `end` ('dot' as always, 'arrow',
  // 'line', or 'none' = NO POINTER) with the LINE's weight and style. The
  // name stays centred on its point and the AREA line under it, so there is
  // no node or justification to set.
  const TAG_NAME_PX = 13, TAG_SUB_PX = 10, TAG_NAME_H = 14, TAG_SUB_H = 11;
  const tagFontCss = (tag, px, sub) => {
    const f = noteFontOf(tag?.font);
    const weight = f.id === 'hand' ? (sub ? 500 : 600) : f.weight;
    return `${weight} ${px}px ${f.family}`;
  };
  // THE METRICS, shared by the painter and the editor's pick box so the box
  // always covers what is drawn: font sizes, the line step, the block's
  // corners about the point before any turn, and the turned quad on screen.
  // ── AN AREA STAMP'S ROWS (jb, 3 Dec 2026) ───────────────────────────
  // A room tag carrying `stamp` draws its rows, each a name over its
  // figure in the tag's own two letterings, laid out INSIDE the one block:
  // a COLUMN, a ROW, or a GRID two wide. The block is pinned to the tag's
  // point by its JUSTIFY point (one of nine), so at any scale the rows keep
  // their spacing and the block grows away from that point. The rows' words
  // come from the page (`env.stampCells`, area-stamp.js).
  const STAMP_GAP_X = 16, STAMP_GAP_Y = 5;
  const STAMP_ANCHOR_X = { tl: 0, l: 0, bl: 0, t: 0.5, c: 0.5, b: 0.5, tr: 1, r: 1, br: 1 };
  const STAMP_ANCHOR_Y = { tl: 0, t: 0, tr: 0, l: 0.5, c: 0.5, r: 0.5, bl: 1, b: 1, br: 1 };
  function stampLayout(ctx, tag, env, namePx, subPx, nameH, subH, k) {
    const cells = (env && typeof env.stampCells === 'function' ? env.stampCells(tag) : null) || [];
    if (!cells.length) cells.push({ label: 'AREAS', value: '\u2014', total: false });
    const arrange = ['row', 'grid', 'l'].includes(tag.stamp.arrange) ? tag.stamp.arrange : 'column';
    // EACH CELL'S COLUMN AND LINE. The L (jb, 4 Dec 2026: "1st row 1st
    // colum : 2nd FL, 2nd row 1st colum, MAIN FL, 2nd col. TOTAL AREA"):
    // the floors stacked as the house stacks them, top floor first, and the
    // TOTAL beside the lowest floor. More than one total climbs the right
    // column from the bottom.
    let slots;
    if (arrange === 'l') {
      const floors = cells.map((c, i) => i).filter(i => !cells[i].total).reverse();
      const totals = cells.map((c, i) => i).filter(i => cells[i].total);
      const lines = Math.max(1, floors.length, totals.length);
      slots = new Array(cells.length);
      floors.forEach((i, n) => { slots[i] = { c: 0, r: lines - floors.length + n }; });
      totals.forEach((i, n) => { slots[i] = { c: floors.length ? 1 : 0, r: lines - totals.length + n }; });
    } else {
      const per = arrange === 'row' ? cells.length : arrange === 'grid' ? Math.min(2, cells.length) : 1;
      slots = cells.map((c, i) => ({ c: i % per, r: Math.floor(i / per) }));
    }
    const cols = Math.max(...slots.map(s => s.c)) + 1;
    const rows = Math.max(...slots.map(s => s.r)) + 1;
    ctx.save();
    const widths = cells.map(cell => {
      ctx.font = tagFontCss(tag, namePx, false);
      let w = ctx.measureText(String(cell.label || '')).width;
      ctx.font = tagFontCss(tag, subPx, true);
      w = Math.max(w, ctx.measureText(String(cell.value || '')).width);
      return w;
    });
    ctx.restore();
    const colW = Array.from({ length: cols }, (_, c) => Math.max(0, ...widths.filter((_, i) => slots[i].c === c)));
    const gapX = STAMP_GAP_X * k, gapY = STAMP_GAP_Y * k;
    const cellH = nameH + 1 + subH;
    const W = colW.reduce((a, b) => a + b, 0) + gapX * (cols - 1);
    const H = rows * cellH + gapY * (rows - 1);
    const anchor = Object.prototype.hasOwnProperty.call(STAMP_ANCHOR_X, tag.anchor) ? tag.anchor : 'c';
    const x0 = -W * STAMP_ANCHOR_X[anchor], y0 = -H * STAMP_ANCHOR_Y[anchor];
    const placed = cells.map((cell, i) => {
      const { c, r } = slots[i];
      const left = x0 + colW.slice(0, c).reduce((a, b) => a + b, 0) + gapX * c;
      return { ...cell, cx: left + colW[c] / 2, ty: y0 + r * (cellH + gapY) };
    });
    return { cells: placed, x0, y0, W, H, cellH, arrange };
  }
  function roomTagMetrics(ctx, s, tag, env, pxPerFt) {
    if (tag && tag.stamp) {
      const world = Number(tag.heightFt) > 0 && Number(pxPerFt) > 0;
      const ink = env && Number.isFinite(env.inkScale) && env.inkScale > 0 ? env.inkScale : 1;
      const namePx = (world ? Number(tag.heightFt) * pxPerFt * NOTE_EM_PER_CAP : TAG_NAME_PX * ink) * textScaleOf(env);
      const k = namePx / TAG_NAME_PX;
      const subPx = TAG_SUB_PX * k, nameH = TAG_NAME_H * k, subH = TAG_SUB_H * k;
      const stamp = stampLayout(ctx, tag, env, namePx, subPx, nameH, subH, k);
      const angle = -(Number(tag.rot) || 0);
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const pad = 3 * k;
      const L = stamp.x0 - pad, R = stamp.x0 + stamp.W + pad, T = stamp.y0 - pad, B = stamp.y0 + stamp.H + pad;
      const quad = [[L, T], [R, T], [R, B], [L, B]]
        .map(([x, y]) => ({ x: s.x + x * cos - y * sin, y: s.y + x * sin + y * cos }));
      const xs = quad.map(p => p.x), ys = quad.map(p => p.y);
      return { label: '', lines: [], area: false, world, namePx, subPx, nameH, subH, w: stamp.W,
        top: stamp.y0, bottom: stamp.y0 + stamp.H, x0: stamp.x0, angle, pad, quad, stamp,
        left: Math.min(...xs), right: Math.max(...xs), topY: Math.min(...ys), bottomY: Math.max(...ys) };
    }
    const label = String(tag.name || '') + (env.suffixFor ? env.suffixFor(tag) : '');
    const lines = roomTagLines(tag, env);
    const world = Number(tag.heightFt) > 0 && Number(pxPerFt) > 0;
    // A SCREEN tag on a sheet holds its printed size, as a SCREEN note does
    // (jb, 19 Nov): the sheet's `inkScale`, 1 at print and on MODEL.
    const ink = env && Number.isFinite(env.inkScale) && env.inkScale > 0 ? env.inkScale : 1;
    const namePx = (world ? Number(tag.heightFt) * pxPerFt * NOTE_EM_PER_CAP : TAG_NAME_PX * ink) * textScaleOf(env);
    const k = namePx / TAG_NAME_PX;
    const subPx = TAG_SUB_PX * k, nameH = TAG_NAME_H * k, subH = TAG_SUB_H * k;
    ctx.save();
    ctx.font = tagFontCss(tag, namePx, false);
    let w = ctx.measureText(label).width;
    ctx.font = tagFontCss(tag, subPx, true);
    lines.forEach(line => { w = Math.max(w, ctx.measureText(String(line)).width); });
    ctx.restore();
    const area = lines.length > 0;
    const top0 = area ? -nameH : -nameH / 2;
    const bottom0 = area ? 1 + subH * lines.length : nameH / 2;
    // JUSTIFY (jb, 3 Dec 2026): the block slid so its chosen point of nine
    // sits on the tag's point. No anchor leaves it where it always was.
    const anchored = Object.prototype.hasOwnProperty.call(STAMP_ANCHOR_X, tag.anchor);
    const ox = anchored ? -(-w / 2 + w * STAMP_ANCHOR_X[tag.anchor]) : 0;
    const oy = anchored ? -(top0 + (bottom0 - top0) * STAMP_ANCHOR_Y[tag.anchor]) : 0;
    const top = top0 + oy, bottom = bottom0 + oy, x0 = -w / 2 + ox;
    const angle = -(Number(tag.rot) || 0);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const pad = 3 * k;
    const quad = [[x0 - pad, top - pad], [x0 + w + pad, top - pad], [x0 + w + pad, bottom + pad], [x0 - pad, bottom + pad]]
      .map(([x, y]) => ({ x: s.x + x * cos - y * sin, y: s.y + x * sin + y * cos }));
    const xs = quad.map(p => p.x), ys = quad.map(p => p.y);
    return { label, lines, area, world, namePx, subPx, nameH, subH, w, top, bottom, x0, ox, oy, angle, pad, quad,
      left: Math.min(...xs), right: Math.max(...xs), topY: Math.min(...ys), bottomY: Math.max(...ys) };
  }
  // The box on screen a tag covers (a turned tag's bounding box), for a page
  // to hit-test by.
  function roomTagBox2D(ctx, toS, tag, env, pxPerFt) {
    const m = roomTagMetrics(ctx, toS(tag.at), tag, env, pxPerFt);
    return { left: m.left, right: m.right, top: m.topY, bottom: m.bottomY };
  }

  function drawRoomTag2D(ctx, toS, tag, options, env) {
    const s = toS(tag.at);
    const m = roomTagMetrics(ctx, s, tag, env, options && options.pxPerFt);
    const { label, lines, area } = m;
    ctx.save();
    const k = env && Number.isFinite(env.inkScale) && env.inkScale > 0 ? env.inkScale : 1;
    // ── THE NAME OUTSIDE ITS AREA GETS A LEADER (jb, 10 Nov 2026) ──────────
    // "allow the 'room tag' to be in a position on the outside of the 'area
    // measurement'": a tag dragged clear of its shape stays a label of that
    // shape, so a line runs from the near edge of the text to the nearest
    // point of the loop's edge. Inside the loop there is nothing to say.
    // NO POINTER (end 'none') leaves it off; the end is a dot as it always
    // was, or an arrowhead, or nothing (STRAIGHT).
    const end = tag.end || 'dot';
    const leader = end === 'none' ? null
      : roomTagLeader(tag, toS, { x: (m.left + m.right) / 2, y: m.topY, w: m.right - m.left, h: m.bottomY - m.topY });
    if (leader) {
      const ink = noteLeaderInk(tag, env);
      ctx.strokeStyle = env.color;
      ctx.fillStyle = env.color;
      ctx.lineWidth = (tag.weight != null || tag.style != null) ? ink.lineWidth : 0.75 * k;
      ctx.setLineDash(ink.dash);
      ctx.beginPath();
      ctx.moveTo(leader.from.x, leader.from.y);
      ctx.lineTo(leader.to.x, leader.to.y);
      ctx.stroke();
      ctx.setLineDash([]);
      if (end === 'dot') {
        ctx.beginPath();
        ctx.arc(leader.to.x, leader.to.y, 1.5 * k, 0, Math.PI * 2);
        ctx.fill();
      } else if (end === 'arrow') {
        const head = Math.max(6 * k, m.namePx * 0.6);
        const a = Math.atan2(leader.to.y - leader.from.y, leader.to.x - leader.from.x);
        ctx.beginPath();
        ctx.moveTo(leader.to.x, leader.to.y);
        ctx.lineTo(leader.to.x - head * Math.cos(a - 0.3), leader.to.y - head * Math.sin(a - 0.3));
        ctx.lineTo(leader.to.x - head * Math.cos(a + 0.3), leader.to.y - head * Math.sin(a + 0.3));
        ctx.closePath();
        ctx.fill();
      }
    }
    // THE BLOCK, turned about its point.
    ctx.translate(s.x, s.y);
    if (m.angle) ctx.rotate(m.angle);
    if (tag.fill || tag.outline) {
      const bx = m.x0 - m.pad, by = m.top - m.pad, bw = m.w + 2 * m.pad, bh = m.bottom - m.top + 2 * m.pad;
      ctx.beginPath();
      ctx.rect(bx, by, bw, bh);
      if (tag.fill && env.fillColor) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = env.fillColor;
        ctx.fill();
        ctx.restore();
      }
      if (tag.outline) {
        ctx.strokeStyle = env.color;
        ctx.lineWidth = 1 * k;
        ctx.setLineDash([]);
        ctx.stroke();
      }
    }
    if (m.stamp) {
      // EACH ROW: its name, and its figure under it in the smaller letter.
      ctx.textAlign = 'center';
      ctx.fillStyle = env.color;
      m.stamp.cells.forEach(cell => {
        ctx.textBaseline = 'top';
        ctx.font = tagFontCss(tag, m.namePx, false);
        if (m.namePx >= 2) ctx.fillText(String(cell.label || ''), cell.cx, cell.ty);
        ctx.font = tagFontCss(tag, m.subPx, true);
        if (m.subPx >= 2) ctx.fillText(String(cell.value || ''), cell.cx, cell.ty + m.nameH + 1);
      });
      ctx.restore();
      return { tag, x: s.x, y: s.y, w: m.w, left: m.left, right: m.right, top: m.topY, bottom: m.bottomY };
    }
    if (m.ox || m.oy) ctx.translate(m.ox, m.oy);
    ctx.textAlign = 'center';
    ctx.fillStyle = env.color;
    ctx.font = tagFontCss(tag, m.namePx, false);
    ctx.textBaseline = area ? 'bottom' : 'middle';
    const y = area ? -1 : 0;
    if (m.namePx >= 2) ctx.fillText(label, 0, y);
    let subY = 1;
    lines.forEach(line => {
      ctx.font = tagFontCss(tag, m.subPx, true);
      ctx.textBaseline = 'top';
      if (m.subPx >= 2) ctx.fillText(line, 0, subY);
      subY += m.subH;
    });
    // SCREEN ONLY. A compliance nag belongs to the drafter, not to the sheet
    // that goes to site -- so it is suppressed when printing, exactly as it
    // was on the page this came from.
    if (tag.underMin && !env.isPrinting) {
      ctx.font = '600 9px "Barlow Condensed", system-ui, sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(176,64,80,0.85)';
      ctx.fillText('UNDER MIN', 0, area ? subY : 8);
      ctx.fillStyle = env.color;
    }
    ctx.restore();
    // The box it painted, for an editor to keep: the name's baseline point
    // and width as before, and the turned block's bounds.
    return { tag, x: s.x, y: s.y + y, w: m.w, left: m.left, right: m.right, top: m.topY, bottom: m.bottomY };
  }

  // ── THE BATH FIXTURES, TRACED FROM MOVIE'S OWN DRAWINGS ──────────────────
  //
  // Movie, 9 Oct: "improve the WC items (toilet, sink, bathtub)", and the DXFs
  // to draw them from (1._Story.DXF, the two main baths). These are those
  // outlines, flattened to polylines, in INCHES: `along` the host wall first,
  // then `out` from the wall face. The toilet and basin are centred on 0
  // along; the tub runs 0..60 from its head to its drain end and 0..32 out
  // (Movie's ArchiCAD tub is 32" deep -- it is drawn into whatever depth the
  // tub has, 30" by default: "can you reduce that tub to 30" x 60"").
  //
  // DRAWN AT THEIR OWN SIZE, not stretched to the record: a toilet is 18"
  // wide whatever clearance it was placed with, and a basin sits in a 6' run
  // the same size it sits in a V30. Only a record SMALLER than the symbol
  // scales it down, so nothing is ever drawn past its own box.
  const TUB_BASIN = [
    [58,23,58,9,57.9,7.7,57.6,6.5,57.2,5.4,56.5,4.4,55.8,3.6,54.9,3,54,2.7,53,2.6,12.5,2.6,10.7,2.8,8.9,3.4,7.2,4.4,5.8,5.7,4.5,7.4,3.4,9.3,2.6,11.4,2.2,13.7,2,16,2.2,18.3,2.6,20.6,3.4,22.7,4.5,24.6,5.8,26.3,7.2,27.6,8.9,28.6,10.7,29.2,12.5,29.4,53,29.4,54,29.3,54.9,28.9,55.8,28.4,56.5,27.6,57.2,26.6,57.6,25.5,57.9,24.3,58,23],
  ];
  const TUB_DRAIN = [
    [51.5,14.9,52,15.1,52.3,15.7,52.3,16.3,52,16.9,51.5,17.1,51,16.9,50.7,16.3,50.7,15.7,51,15.1,51.5,14.9],
  ];
  const TOILET = [
    [-7.3,17.9,-7,16.2,-6.5,14.5,-5.9,12.9,-5,11.4,5,11.4,5.9,12.9,6.5,14.5,7,16.2,7.3,17.9],
    [4.6,11.4,5.5,12.9,6.2,14.5,6.7,16.2,7,17.9,7.1,19.6,6.9,21.2,6.5,22.8,5.8,24.3,4.8,25.8,3.4,26.9,1.8,27.6,0,27.8,-1.8,27.6,-3.4,26.9,-4.8,25.8,-5.8,24.3,-6.5,22.8,-6.9,21.2,-7.1,19.6,-7,17.9,-6.7,16.2,-6.2,14.5,-5.5,12.9,-4.6,11.4],
    [7.4,9.4,6.4,9.4,7.3,17.9,7.4,19.6,7.2,21.2,6.8,22.9,6.1,24.4,5.1,26,3.6,27.1,1.9,27.9,0,28.1,-1.9,27.9,-3.6,27.1,-5,26,-6.1,24.4,-6.8,22.9,-7.2,21.2,-7.4,19.6,-7.3,17.9,-6.4,9.4,-7.3,9.4,-8.2,9,-8.8,8.2,-9,7.3,-8.9,6,-8.7,4.7,-8.3,3.4,-7.7,2.1,7.7,2.1,8.3,3.4,8.7,4.7,8.9,6,9,7.3,8.8,8.2,8.2,9,7.4,9.4],
    [0,4.9,-0.4,5,-0.6,5.5,-0.4,5.9,0,6,0.4,5.9,0.6,5.5,0.4,5,0,4.9],
    [-6.4,9.4,-3.2,8.9,0,8.8,3.2,8.9,6.4,9.4],
  ];
  const BASIN = [
    [0,4.1,2.2,4.3,4.4,4.7,6.4,5.4,8.1,6.3,9.6,7.4,10.7,8.7,11.5,10.1,11.8,11.6,11.7,13.1,11.1,14.6,10.2,15.9,8.9,17.2,7.3,18.2,5.4,19,3.3,19.6,1.1,19.8,-1.1,19.8,-3.3,19.6,-5.4,19,-7.3,18.2,-8.9,17.2,-10.2,15.9,-11.2,14.6,-11.7,13.1,-11.8,11.6,-11.5,10.1,-10.7,8.7,-9.6,7.4,-8.1,6.3,-6.4,5.4,-4.4,4.7,-2.2,4.3,0,4.1],
    [0,5.1,2.2,5.2,4.3,5.7,6.2,6.3,7.8,7.2,9.2,8.3,10.1,9.6,10.7,10.9,10.8,12.3,10.5,13.7,9.7,15,8.6,16.2,7.1,17.2,5.2,18,3.2,18.6,1.1,18.9,-1.1,18.9,-3.2,18.6,-5.3,18,-7.1,17.2,-8.6,16.2,-9.7,15,-10.5,13.7,-10.8,12.3,-10.7,10.9,-10.2,9.6,-9.2,8.3,-7.8,7.2,-6.2,6.3,-4.3,5.7,-2.2,5.2,0,5.1],
    [-0.5,2.9,-0.5,9.7,-0.4,9.9,0,10,0.4,9.9,0.5,9.7,0.5,2.9,0.4,2.6,0,2.4,-0.4,2.6,-0.5,2.9],
    [4.3,2.4,3.9,2.5,3.8,2.9,3.9,3.4,4.3,3.5,4.7,3.4,4.9,2.9,4.7,2.5,4.3,2.4],
    [5.4,3.1,5.3,3.5,5,3.8,4.7,4,4.3,4,3.9,3.9,3.5,3.7,3.3,3.4,3.2,2.9,3.3,2.5,3.5,2.2,3.9,2,4.3,1.9,4.7,1.9,5,2.1,5.3,2.4,5.4,2.8],
    [4.9,2.9,5.7,2.8,6.6,2.9,6.6,3,6.1,3,4.9,3],
    [-0.5,3.8,-0.9,3.3,-1,2.7,-0.6,2.1,0,1.9,0.6,2.1,1,2.7,0.9,3.3,0.5,3.8],
    [-4.3,2.4,-4.7,2.5,-4.9,2.9,-4.7,3.4,-4.3,3.5,-3.9,3.4,-3.8,2.9,-3.9,2.5,-4.3,2.4],
    [-5.4,2.8,-5.3,2.4,-5,2.1,-4.7,1.9,-4.3,1.9,-3.9,2,-3.5,2.2,-3.3,2.5,-3.2,2.9,-3.3,3.4,-3.5,3.7,-3.9,3.9,-4.3,4,-4.7,4,-5,3.8,-5.3,3.5,-5.4,3.1],
    [-4.9,3,-6.2,3,-6.6,2.9,-5.7,2.8,-4.9,2.9],
  ];
  const TOILET_W_IN = 18, TOILET_D_IN = 28.1;
  const BASIN_W_IN = 24, BASIN_D_IN = 24;
  const TUB_L_IN = 60, TUB_D_IN = 32;
  // Movie's vanity carries a backsplash line, not a counter nosing: the top is
  // the cabinet box and the line is 3/4" off the wall.
  const BACKSPLASH_IN = 0.8;

  // THE PIECES A COUNTER RUNS OVER, which meld where they touch.
  const COUNTER_KINDS = Object.freeze(['cabinet', 'sinkbase', 'drawerbase', 'doorbase', 'cornerbase', 'dish', 'stove']);
  const JOINT_FT = 0.05;

  // Which ends of this counter piece stand against another one: the same
  // wall, the same face, an end within 5/8" of this one's. Null when the
  // env names no neighbours to look at -- a painter handed only the fixture
  // draws it whole, as before.
  // ON THE SAME HOST: one wall, or one kept wall line (a fixture kept when
  // its wall was deleted carries `host`; two kept off the same wall share it).
  const sameHost = (a, b) => (a.wallId != null || b.wallId != null
    ? a.wallId != null && a.wallId === b.wallId
    : !!a.host && !!b.host && String(a.host.id) === String(b.host.id));
  // THE SAME DISTANCE OFF IT: a piece in an island across the aisle stands
  // on the counter's own wall line too, but is no neighbour of the counter's
  // pieces (jb, 2 Dec 2026: a DW pressed beside a cabinet caught the end of
  // the DW in the island instead).
  const sameStandoff = (a, b) => Math.abs((Number(a.standoff) || 0) - (Number(b.standoff) || 0)) < 0.01;
  function counterJoints(fixture, geo, a0, a1, env) {
    const others = Array.isArray(env.fixtures) ? env.fixtures : null;
    if (!others || typeof env.fixtureGeometry !== 'function') return null;
    let start = false, end = false;
    others.forEach(other => {
      if (other === fixture || !COUNTER_KINDS.includes(other.kind)) return;
      if (!sameHost(other, fixture) || (other.side === -1 ? -1 : 1) !== (fixture.side === -1 ? -1 : 1)) return;
      if (!sameStandoff(other, fixture)) return;
      const g = env.fixtureGeometry(other);
      if (!g) return;
      if (Math.abs(g.alongEnd - a0) < JOINT_FT) start = true;
      if (Math.abs(g.alongStart - a1) < JOINT_FT) end = true;
    });
    return start || end ? { start, end } : null;
  }

  // WHERE A COUNTER PIECE PRESSED NEAR ANOTHER LANDS: flush against it, so
  // the two meld, when one of its ends comes within 6" of a neighbour's on
  // the same face of the same wall -- a press is never that exact, and a
  // piece 1/2" off its neighbour reads as two counters. Never into one: a
  // slide that would overlap another piece is not taken. Records only,
  // `offset` the centre along the host wall as every fixture keeps it.
  const COUNTER_SNAP_FT = 0.5;
  function snapCounterOffset(fixtures, piece, snapFt = COUNTER_SNAP_FT) {
    if (!COUNTER_KINDS.includes(piece.kind)) return piece.offset;
    const side = piece.side === -1 ? -1 : 1;
    const half = piece.width / 2;
    const near = (fixtures || []).filter(o => o && o !== piece && COUNTER_KINDS.includes(o.kind)
      && sameHost(o, piece) && (o.side === -1 ? -1 : 1) === side && sameStandoff(o, piece));
    const overlaps = at => near.some(o => Math.min(at + half, o.offset + o.width / 2)
      - Math.max(at - half, o.offset - o.width / 2) > JOINT_FT);
    let best = piece.offset, gap = snapFt;
    near.forEach(o => {
      [o.offset + o.width / 2 + half, o.offset - o.width / 2 - half].forEach(at => {
        const d = Math.abs(at - piece.offset);
        if (d < gap && !overlaps(at)) { best = at; gap = d; }
      });
    });
    return best;
  }

  // ── ONE COUNTER (Movie, 21 Oct) ─────────────────────────────────────────
  //
  // "when you draw the counter can make it all join up (and not hang in to
  // the wall... and make the cabinet lines very lightweight but visible, meld
  // the COUNTER". Each piece under a countertop gives its counter's ring --
  // its box and the overhang past the front, all round for an island, both
  // legs for the CORNER -- and the outline of all of them together is drawn
  // at full weight; the boxes underneath go light. The counter runs over the
  // dishwasher and the sink base and stops at the stove and the fridge.
  const MELD_KINDS = Object.freeze(['cabinet', 'sinkbase', 'drawerbase', 'doorbase', 'cornerbase', 'dish', 'island']);
  const MELD_EPS_FT = 0.03;
  // AN ISLAND'S COUNTER past its cabinet (fixture-geometry.js islandReach);
  // the old half inch all round where that module is not loaded.
  const islandReachOf = (fixture, geo) => {
    const FG = typeof window !== 'undefined' ? window.DraftFixtureGeometry : null;
    if (FG && FG.islandReach) return FG.islandReach(fixture, geo);
    const o = 0.5 / 12;
    return { lo: o, hi: o, back: o, front: o, wall: 0 };
  };
  const insideRing = (p, ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const a = ring[i], b = ring[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  // THE EDGES OF A UNION, without building it: every edge of every ring, cut
  // where any other ring or blocker crosses or touches it, and a piece kept
  // only where one side is covered and the other is not. An edge shared by
  // two pieces (a joint) is covered both sides and goes; so is one against a
  // wall (a blocker), and one running into a wall -- nothing hangs into it.
  function outlineSegments(rings, blockers = []) {
    const all = rings.concat(blockers);
    const covered = p => all.some(r => insideRing(p, r));
    const out = [];
    rings.forEach(ring => ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
      if (len < 1e-6) return;
      const ts = [0, 1];
      all.forEach(other => other.forEach((c, k) => {
        const d = other[(k + 1) % other.length];
        const ex = d.x - c.x, ez = d.z - c.z;
        const den = dx * ez - dz * ex;
        if (Math.abs(den) > 1e-12) {
          const t = ((c.x - a.x) * ez - (c.z - a.z) * ex) / den;
          const u = ((c.x - a.x) * dz - (c.z - a.z) * dx) / den;
          if (t > 0 && t < 1 && u >= -1e-9 && u <= 1 + 1e-9) ts.push(t);
        }
        const tv = ((c.x - a.x) * dx + (c.z - a.z) * dz) / (len * len);
        if (tv > 0 && tv < 1 && Math.hypot(a.x + dx * tv - c.x, a.z + dz * tv - c.z) < 1e-4) ts.push(tv);
      }));
      ts.sort((x, y) => x - y);
      const nx = (-dz / len) * MELD_EPS_FT, nz = (dx / len) * MELD_EPS_FT;
      for (let k = 0; k < ts.length - 1; k += 1) {
        const t0 = ts[k], t1 = ts[k + 1];
        // A SLIVER where two ends all but meet is nobody's edge.
        if ((t1 - t0) * len < MELD_EPS_FT / 4) continue;
        const tm = (t0 + t1) / 2;
        const m = { x: a.x + dx * tm, z: a.z + dz * tm };
        if (covered({ x: m.x + nx, z: m.z + nz }) !== covered({ x: m.x - nx, z: m.z - nz })) {
          out.push([{ x: a.x + dx * t0, z: a.z + dz * t0 }, { x: a.x + dx * t1, z: a.z + dz * t1 }]);
        }
      }
    }));
    return out;
  }
  const geoRect = (geo, a0, a1, c0, c1) => [geo.frame.at(a0, c0), geo.frame.at(a1, c0), geo.frame.at(a1, c1), geo.frame.at(a0, c1)];
  // NO COUNTERTOP OVER A STOVE OR A FRIDGE (Movie, 24 Oct: "at stove and
  // fridge no countertop"), nor a pantry or a full-height cabinet: where one
  // stands on the same face of the same wall, a counter piece's top stops at
  // its sides. The spans along the wall, as [lo, hi].
  const NO_COUNTER_KINDS = Object.freeze(['stove', 'fridge', 'fridge30', 'pantry', 'tallcab']);
  const without = (lo, hi, cuts) => {
    let parts = [[lo, hi]];
    (cuts || []).forEach(([c0, c1]) => {
      parts = parts.flatMap(([a, b]) => (c1 <= a || c0 >= b ? [[a, b]]
        : [[a, Math.min(b, c0)], [Math.max(a, c1), b]].filter(([x, y]) => y - x > MELD_EPS_FT)));
    });
    return parts;
  };
  // ── THE JOINTS UNDER ONE TOP, DOTTED (jb, 2 Dec 2026: "can we show dotted
  // lines where the seperation of cabinets under countertop (not solid)") ──
  //
  // Where two pieces stand side by side under one top -- kitchen cabinets
  // under the counter, vanities and VANITY DRAWERS under theirs -- the line
  // between them is the box below the top, hidden: drawn in the light dotted
  // under-counter line the dishwasher and the island cabinet wear. An end
  // standing against a stove, a fridge or a full-height cabinet, or against
  // nothing, keeps its line. Found by footprint, not by wall, so the CORNER
  // cabinet's leg meeting the run on the other wall is a joint too.
  const UNDER_TOP_KINDS = Object.freeze(['cabinet', 'sinkbase', 'drawerbase', 'doorbase', 'cornerbase', 'dish', 'island',
    'vanity', 'vanitydrawers']);
  const UNDER_TOP_REACH_FT = 1 / 12;
  function underTopRings(fixture, env) {
    const others = Array.isArray(env.fixtures) ? env.fixtures : null;
    if (!others || typeof env.fixtureGeometry !== 'function') return [];
    return others.flatMap(o => {
      if (!o || o === fixture || !UNDER_TOP_KINDS.includes(o.kind)) return [];
      if (fixture.levelId != null && o.levelId != null && String(o.levelId) !== String(fixture.levelId)) return [];
      const g = asPiece(env.fixtureGeometry(o));
      if (!g || g.tub || !g.frame) return [];
      return MELD_KINDS.includes(o.kind) ? counterRings(o, g, 0)
        : [geoRect(g, g.alongStart, g.alongEnd, g.backOff, g.frontOff)];
    });
  }
  // Does the end at `along` -- `out` the way off the piece, -1 or 1 -- stand
  // against another piece under a top? Tried an inch past it, `across` in.
  const endUnderTop = (geo, along, out, across, rings) => rings.length > 0
    && rings.some(r => insideRing(geo.frame.at(along + out * UNDER_TOP_REACH_FT, across), r));
  // A PIECE'S COUNTER, as rings in plan feet: none for a piece not under one.
  function counterRings(fixture, geo, overhang, cuts = []) {
    if (!geo || geo.tub || !MELD_KINDS.includes(fixture.kind)) return [];
    const dir = geo.frontOff >= geo.backOff ? 1 : -1;
    const o = overhang || 0;
    if (fixture.kind === 'island') {
      // ITS OWN OVERHANG EACH SIDE, the pony wall under the front (jb, 1 Dec
      // 2026; fixture-geometry.js islandReach).
      const r = islandReachOf(fixture, geo);
      // A PENINSULA'S top turns its corner over the deck (jb, 8 Dec 2026).
      const FG = window.DraftFixtureGeometry;
      if (geo.peninsula && FG && FG.islandCounterRects) return FG.islandCounterRects(fixture, geo).map(([a, b, c, d]) => geoRect(geo, a, b, c, d));
      return [geoRect(geo, geo.alongStart - r.lo, geo.alongEnd + r.hi, geo.backOff - dir * r.back, geo.frontOff + dir * r.front)];
    }
    const front = geo.frontOff + dir * o;
    // THE COUNTER STILL MEETS THE WALL: the cabinet stands its half inch
    // off it (wallGapOf), the top does not.
    const back = geo.faceOff != null ? geo.faceOff : geo.backOff;
    if (fixture.kind === 'cornerbase' && geo.cornerAlong != null) {
      // AND INTO THE CORNER: its corner end stands the half inch off the
      // other wall, the top runs on to that wall's face.
      const c = geo.cornerAlong > geo.legAlong ? 1 : -1;
      const wallEnd = geo.cornerAlong + c * (geo.wallGap || 0);
      const far = c > 0 ? geo.alongStart : geo.alongEnd;
      return [geoRect(geo, Math.min(far, wallEnd), Math.max(far, wallEnd), back, front),
        geoRect(geo, wallEnd, geo.legAlong - c * o, back, geo.legOff)];
    }
    return without(geo.alongStart, geo.alongEnd, cuts).map(([a0, a1]) => geoRect(geo, a0, a1, back, front));
  }
  // THE UPPERS OVER A PIECE: 12" off the wall (18" over a fridge), both
  // legs for the CORNER -- cut round every piece standing in a cabinet run,
  // which hangs its own or none by its UPPERS switch (Movie, 24 Oct: "allow
  // the lower cabinets to turn on or off upper cabinet that would match the
  // width").
  function upperRings(fixture, geo, cuts = []) {
    if (!geo || geo.tub) return [];
    const dir = geo.frontOff >= geo.backOff ? 1 : -1;
    const deep = Math.min(upperDepthFt(fixture), Math.abs(geo.frontOff - geo.backOff));
    const rings = without(geo.alongStart, geo.alongEnd, cuts)
      .map(([a0, a1]) => geoRect(geo, a0, a1, geo.backOff, geo.backOff + dir * deep));
    if (fixture.kind === 'cornerbase' && geo.cornerAlong != null) {
      const c = geo.cornerAlong > geo.legAlong ? 1 : -1;
      rings.push(geoRect(geo, geo.cornerAlong, geo.cornerAlong - c * deep, geo.backOff, geo.legOff));
    }
    return rings;
  }
  // THE UPPERS OVER ONE PIECE, as spans along its wall: what drawCounters2D
  // hangs over it -- for the width mark each run of uppers carries (Movie,
  // 24 Oct). Every piece standing in a cabinet run says its own uppers'
  // width, or has none, so the run's are cut round it rather than said
  // twice over it.
  const sameRun = (o, fixture) => sameHost(o, fixture)
    && (o.side === -1 ? -1 : 1) === (fixture.side === -1 ? -1 : 1)
    && Math.abs((Number(o.standoff) || 0) - (Number(fixture.standoff) || 0)) < 0.01;
  const spansOnRun = (fixture, fixtures, kinds, env) =>
    (fixtures || []).filter(o => o && o !== fixture && kinds.includes(o.kind) && sameRun(o, fixture))
      .map(o => env.fixtureGeometry(o)).filter(Boolean).map(g => [g.alongStart, g.alongEnd]);
  // WHAT CUTS A PIECE'S UPPERS: for a cabinet run, every other piece
  // standing in it; a piece on its own is cut by nothing.
  const upperCutsOn = (fixture, fixtures, env) => (fixture.kind !== 'cabinet' ? []
    : (fixtures || []).filter(o => o && o !== fixture && o.kind !== 'cabinet' && o.kind !== 'island' && sameRun(o, fixture))
      .map(o => env.fixtureGeometry(o)).filter(Boolean).map(g => [g.alongStart, g.alongEnd]));
  function upperSpans2D(fixture, fixtures, env) {
    if (!fixture || typeof env.hasUppers !== 'function' || !env.hasUppers(fixture)) return [];
    const geo = env.fixtureGeometry(fixture);
    if (!geo || geo.tub) return [];
    return without(geo.alongStart, geo.alongEnd, upperCutsOn(fixture, fixtures, env));
  }
  // WHERE THE UPPERS' FRONT LINE RUNS over a piece, across its wall: 12"
  // off the back (18" over a fridge), or the piece's own depth if shallower.
  function upperFrontOff2D(geo, fixture = null) {
    const dir = geo.frontOff >= geo.backOff ? 1 : -1;
    return geo.backOff + dir * Math.min(upperDepthFt(fixture), Math.abs(geo.frontOff - geo.backOff));
  }
  // A BASE PIECE'S RUNS UNDER THE COUNTER: the piece less a stove, fridge,
  // pantry or full-height cabinet standing in it -- each run says its width.
  function counterSpans2D(fixture, fixtures, env) {
    const geo = fixture && env.fixtureGeometry(fixture);
    if (!geo || geo.tub) return [];
    return without(geo.alongStart, geo.alongEnd,
      spansOnRun(fixture, fixtures, NO_COUNTER_KINDS.filter(k => k !== fixture.kind), env));
  }
  // THE WALLS A COUNTER STANDS AGAINST, as rings: what nothing hangs into.
  const wallRings = (walls, levelId, wallFrame) => (walls || [])
    .filter(w => w && w.start && w.end && String(w.levelId) === String(levelId) && (w.view || 'plan') === 'plan')
    .map(w => { const f = wallFrame(w); return f ? [f.at(0, f.startOff), f.at(f.len, f.startOff), f.at(f.len, f.endOff), f.at(0, f.endOff)] : null; })
    .filter(Boolean);
  // EVERY COUNTER AND EVERY RUN OF UPPERS ON THESE FIXTURES, each level by
  // itself: the counters at full weight, the uppers dashed and light.
  function drawCounters2D(ctx, toS, fixtures, env) {
    if (typeof env.fixtureGeometry !== 'function' || typeof env.wallFrame !== 'function') return;
    const byLevel = new Map();
    (fixtures || []).forEach(fx => {
      if (!fx) return;
      const key = String(fx.levelId);
      if (!byLevel.has(key)) byLevel.set(key, []);
      byLevel.get(key).push(fx);
    });
    const stroke = (segs, dashed) => {
      if (!segs.length) return;
      ctx.save();
      ctx.strokeStyle = env.FIXTURE_COLOR;
      if (dashed) { ctx.lineWidth = 1; ctx.globalAlpha *= OVERHEAD_ALPHA; ctx.setLineDash([...OVERHEAD_DASH]); } else ctx.lineWidth = 1.2;
      ctx.beginPath();
      segs.forEach(([a, b]) => { const A = toS(a), B = toS(b); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); });
      ctx.stroke();
      if (dashed) ctx.setLineDash([]);
      ctx.restore();
    };
    byLevel.forEach((list, levelId) => {
      const blockers = wallRings(env.walls, levelId, env.wallFrame);
      const counters = [], uppers = [];
      list.forEach(fx => {
        const one = pieceCounter(fx, list, env);
        if (!one) return;
        counters.push(...one.rings);
        if (typeof env.hasUppers === 'function' && env.hasUppers(fx)) uppers.push(...upperRings(fx, one.geo, upperCutsOn(fx, list, env)));
      });
      stroke(outlineSegments(counters, blockers), false);
      stroke(outlineSegments(uppers, blockers), true);
    });
  }
  // ONE PIECE'S COUNTER RINGS among the pieces on its level, as
  // drawCounters2D draws them: cut round a stove or fridge on its run. Null
  // for a piece an island holds (a DW in it, jb 2 Dec 2026): it stands under
  // the island's counter, with no top of its own and no uppers.
  function pieceCounter(fx, list, env) {
    const FGh = typeof window !== 'undefined' ? window.DraftFixtureGeometry : null;
    if (FGh && FGh.islandHolding && FGh.islandHolding(list, fx)) return null;
    const wallGeo = env.fixtureGeometry(fx);
    const geo = asPiece(wallGeo);
    const cuts = wallGeo && wallGeo.piece ? [] : list.filter(o => NO_COUNTER_KINDS.includes(o.kind) && sameHost(o, fx)
      && (o.side === -1 ? -1 : 1) === (fx.side === -1 ? -1 : 1))
      .map(o => env.fixtureGeometry(o)).filter(Boolean).map(g => [g.alongStart, g.alongEnd]);
    return { geo, rings: counterRings(fx, geo, env.COUNTER_OVERHANG_FT, cuts) };
  }
  const sameLevelAs = (fx, list) => (list || []).filter(o => o && String(o.levelId) === String(fx.levelId));
  // ONE PIECE'S COUNTER CORNERS, every ring's in order (four a ring): what a
  // dimension held on a counter corner reads again after the piece moves.
  function counterCornersOf2D(fixture, fixtures, env) {
    if (!fixture || typeof env.fixtureGeometry !== 'function') return [];
    const one = pieceCounter(fixture, sameLevelAs(fixture, fixtures), env);
    return one ? one.rings.flatMap(r => r.map(p => ({ x: p.x, z: p.z }))) : [];
  }
  // THE CORNERS OF THE COUNTER AS DRAWN (jb, 8 Dec 2026: "can you make the
  // corners of the cabinets (and peninsula ... so i can snap a dimension to
  // it"): where the melded outline drawCounters2D strokes turns, or stops
  // against a wall -- never where two pieces' tops simply run on in line.
  // Each with the piece and the corner of its own rings it is, where it is
  // one, so a dimension on it can follow the piece.
  function counterCorners2D(fixtures, env) {
    if (typeof env.fixtureGeometry !== 'function' || typeof env.wallFrame !== 'function') return [];
    const byLevel = new Map();
    (fixtures || []).forEach(fx => {
      if (!fx) return;
      const key = String(fx.levelId);
      if (!byLevel.has(key)) byLevel.set(key, []);
      byLevel.get(key).push(fx);
    });
    const out = [];
    const EPS = 1e-4;
    byLevel.forEach((list, levelId) => {
      const owned = [];
      const rings = [];
      list.forEach(fx => {
        const one = pieceCounter(fx, list, env);
        if (!one) return;
        let k = 0;
        one.rings.forEach(ring => {
          rings.push(ring);
          ring.forEach(p => { owned.push({ p, fixture: fx, index: k }); k += 1; });
        });
      });
      if (!rings.length) return;
      const segs = outlineSegments(rings, wallRings(env.walls, levelId, env.wallFrame));
      const ends = [];
      segs.forEach(([a, b]) => {
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 1e-6) return;
        const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
        [[a, u], [b, { x: -u.x, z: -u.z }]].forEach(([p, d]) => {
          let e = ends.find(o => Math.abs(o.x - p.x) < EPS && Math.abs(o.z - p.z) < EPS);
          if (!e) { e = { x: p.x, z: p.z, dirs: [] }; ends.push(e); }
          e.dirs.push(d);
        });
      });
      ends.forEach(e => {
        // Two edges going straight on through it are one edge.
        if (e.dirs.length === 2 && Math.abs(e.dirs[0].x + e.dirs[1].x) < 1e-6 && Math.abs(e.dirs[0].z + e.dirs[1].z) < 1e-6) return;
        const own = owned.find(o => Math.abs(o.p.x - e.x) < EPS && Math.abs(o.p.z - e.z) < EPS);
        out.push({ x: e.x, z: e.z, fixture: own ? own.fixture : null, index: own ? own.index : null });
      });
    });
    return out;
  }

  // HOW FAR IN FROM A PIECE'S FRONT LINE a word along it stands, past half
  // its own letters' height.
  const FRONT_MARK_IN_PX = 4;
  // A PIECE'S WORD TURNED WITH IT (jb, 4 Dec 2026: "can the REF. on the
  // frige and the 3 SHELFS text go the direction of the ref front and the
  // shelf length so they match the other stuff and fit nicer"): written
  // along the piece's front at `c`, kept upright as every size mark is
  // (labelAlongLine2D's turn: never upside down, a run up the page reads
  // from the bottom). ctx.font, fill and textAlign/Baseline are the caller's.
  function wordAlongPiece2D(ctx, P, a0, a1, across, text, c) {
    const s = P(a0, across), e = P(a1, across);
    let angle = Math.atan2(e.y - s.y, e.x - s.x);
    while (angle >= Math.PI / 2) angle -= Math.PI;
    while (angle < -Math.PI / 2) angle += Math.PI;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(angle);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  // THE FRIDGE'S REF, along its front: just inside the front line, the
  // half of its letters' height in, at the middle -- or past the width mark
  // that stands at the front LEFT (FRONT_LEFT_MARKED_KINDS) when the middle
  // would sit on it, or in the box's middle when the front has no room.
  const WORD_HALF_HIGH_PX = 5;
  function refMarkAt(ctx, P, a0, a1, cFrontIn, cBack, word, centre) {
    const lo = P(a0, cFrontIn), hi = P(a1, cFrontIn);
    const mid = centre;
    const f = { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2 };
    const dx = mid.x - f.x, dy = mid.y - f.y, len = Math.hypot(dx, dy);
    if (len < 1) return { at: mid };
    const ux = dx / len, uy = dy / len;
    const step = Math.min(len, FRONT_MARK_IN_PX + WORD_HALF_HIGH_PX);
    const runPx = Math.hypot(hi.x - lo.x, hi.y - lo.y);
    const half = ctx.measureText(word).width / 2;
    const markEnd = ctx.measureText(String(Math.round((a1 - a0) * 12))).width + 8 + 3;
    const leftLow = viewerLeftIsLow(P, a0, a1, cBack, cFrontIn);
    // Pixels from the drafter's left corner to the word's middle.
    let fromLeft = runPx / 2;
    if (fromLeft - half < markEnd) fromLeft = markEnd + half;
    if (fromLeft + half > runPx - 3) return { at: mid };
    const t = (leftLow ? fromLeft : runPx - fromLeft) / (runPx || 1);
    return { at: { x: lo.x + (hi.x - lo.x) * t + ux * step, y: lo.y + (hi.y - lo.y) * t + uy * step } };
  }
  // THE PEDESTAL SINKS, drawn with no box (Movie, 24 Oct).
  const PEDESTAL_KINDS = Object.freeze(['pedestal', 'pedestal30']);
  // HOW FAR IN FROM ITS FRONT the FULL HT CAB says FULL HT.: a 9px line
  // inside the width figure, which sits 7px in (02-holograms-tags.js
  // SIZE_MARK_IN_PX).
  const FULL_HT_MARK_IN_PX = 18;
  // ── WHICH WAY IS THE DRAFTER'S LEFT, STANDING AT A PIECE ──────────────
  //
  // Facing the wall from the room, in SCREEN space -- the page may turn the
  // plan, and left is what the drafter sees. `P(along, across)` is the
  // piece's own screen placer. True when their left is the low-along end.
  function viewerLeftIsLow(P, a0, a1, cBack, cFront) {
    const lo = P(a0, cFront), hi = P(a1, cFront), back = P(a0, cBack);
    const dx = back.x - lo.x, dy = back.y - lo.y;
    // Screen y runs down, so the left of a heading (dx, dy) is (dy, -dx).
    return (dy * (hi.x - lo.x) - dx * (hi.y - lo.y)) < 0;
  }
  // A SINK BASE'S BOWLS, as spans along the wall, and which bowl carries the
  // mark (Movie, 24 Oct: "kitchen sinks number left bowl (right if bigger) or
  // centre if single"). 'single' is one bowl; 'right' a double with the
  // bigger, 60/40, on the drafter's right; 'left' the same on the left (a
  // 'right' FLIPPED, jb 1 Dec 2026); anything else the equal double.
  // A SINK's bowls when it does not say: one up to 26 1/2", two past it --
  // how the drop-in SINK has always drawn. A SINK BASE is two unless told.
  function sinkBowlsOf(fixture) {
    return fixture.bowls
      || (fixture.kind === 'sink' && (Number(fixture.width) || 0) <= 2.2 ? 'single' : 'double');
  }
  // `inset` set, the bowls fill the piece to that margin (the SINK APRON);
  // unset, they are the SINK CABINET's, inside a drop-in sink centred on the
  // cabinet (jb, 27 Nov 2026: "a smaller sink size that will be dropped into
  // a CABINET"): 33" wide for a double, 25" for a single, never closer than
  // 3" to the cabinet's ends -- so a 36" cabinet takes a 30" double and the
  // box always shows round it -- the bowls 1 1/2" inside its rim and 2"
  // apart. `rim` is the sink's own span along the wall.
  const SINK_RIM_DOUBLE_FT = 33 / 12, SINK_RIM_SINGLE_FT = 25 / 12;
  const SINK_RIM_DEPTH_FT = 22 / 12, SINK_LIP_FT = 1.5 / 12, SINK_DIVIDER_FT = 2 / 12, SINK_END_FT = 3 / 12;
  // `rimFt` a SINK SIZE set by hand (fixture-kinds sinkSizeIn), in place of
  // the 33" / 25" a sink cabinet's AUTO grows up to.
  // The file keeps only the four sizes (drawing-format.js SINK_SIZES_IN).
  function sinkRimFtOf(fixture) {
    const n = fixture?.kind === 'sinkbase' ? Number(fixture.sinkSize) : 0;
    return n > 0 ? n / 12 : undefined;
  }
  function sinkBowlSpans(a0, a1, bowls, leftIsLow, inset, rimFt) {
    if (inset != null) {
      const lo = a0 + inset, hi = a1 - inset, w = hi - lo;
      if (bowls === 'single') return { spans: [[lo, hi]], mark: 0 };
      const cut = lo + w * (bowls === 'right' ? (leftIsLow ? 0.4 : 0.6) : bowls === 'left' ? (leftIsLow ? 0.6 : 0.4) : 0.5);
      return { spans: [[lo, cut - 0.05], [cut + 0.05, hi]],
        mark: bowls === 'right' ? (leftIsLow ? 1 : 0) : (leftIsLow ? 0 : 1) };
    }
    const mid = (a0 + a1) / 2;
    const rimW = Math.max(0.5, Math.min(rimFt || (bowls === 'single' ? SINK_RIM_SINGLE_FT : SINK_RIM_DOUBLE_FT), (a1 - a0) - 2 * SINK_END_FT));
    const rim = [mid - rimW / 2, mid + rimW / 2];
    const lo = rim[0] + SINK_LIP_FT, hi = rim[1] - SINK_LIP_FT, w = hi - lo;
    if (bowls === 'single') return { spans: [[lo, hi]], mark: 0, rim };
    const gap = Math.min(SINK_DIVIDER_FT, w / 6) / 2;
    const cut = lo + w * (bowls === 'right' ? (leftIsLow ? 0.4 : 0.6) : bowls === 'left' ? (leftIsLow ? 0.6 : 0.4) : 0.5);
    return { spans: [[lo, cut - gap], [cut + gap, hi]],
      mark: bowls === 'right' ? (leftIsLow ? 1 : 0) : (leftIsLow ? 0 : 1), rim };
  }

  // ── THE FIXTURES' AND CABINETS' SIZE MARKS, ONE PLACEMENT FOR BOTH ─────
  //
  // MODEL drew these from 23 Oct (02-holograms-tags.js) and the CONSTRUCTION
  // LAYOUT sheet drew none -- doors and windows tagged, the tub and the
  // vanities bare (jb, 3 Dec 2026: "put the numbers for the vanities and
  // cabinets and tub etc"). The placement moved here so the sheet and the
  // model space cannot answer differently about where a mark goes.
  //
  //   SHOWER, STALL  depth X width, just inside the pan's curb
  //   TUB            depth X width, inside it, near the open side
  //   VANITY         its width, inside it, at the front left
  //   PEDESTAL       depth X width, just off its front edge
  //   CABINETS       the width of each run under the counter, inside the front
  //   SINK CABINET   the width, in the bowl
  //   WASHER, DRYER, DISHWASHER, FRIDGE  the width, inside the front edge,
  //                  as a cabinet's (jb, 4 Dec 2026: "just the washer and
  //                  dryer how about not toilet shelfs etc", then "dishwasher
  //                  and refrigerator can have size"). Toilets and closet
  //                  shelves say nothing.
  //   UPPERS         each run's width behind their dashed line, lighter
  //
  // opts: { fixtures, fixtureGeometry(fx), hasUppers(fx), say(ft), ink,
  //         showFixtures, showCabinets, onMark({ what, fixture, label, placed }) }
  // ctx.font is the caller's.
  const APPLIANCE_MARKED_KINDS = Object.freeze(['washer', 'dryer', 'dish', 'fridge', 'fridge30']);
  // MARKED AT THE FRONT LEFT, clear of the middle: the vanity's sink, and
  // the fridge's REF, which a centred mark sat on.
  const FRONT_LEFT_MARKED_KINDS = Object.freeze(['vanity', 'vanitydrawers', 'fridge', 'fridge30']);
  const SIZE_MARKED_KINDS = new Set(['shower', 'stall', 'tub', 'vanity', 'vanitydrawers', 'pedestal', 'pedestal30', ...APPLIANCE_MARKED_KINDS]);
  // jb, 27 Nov: "we don't need the depth of the vanity the width should be
  // good enough". The depth stays on OBJ / PROP.
  const WIDTH_ONLY_MARKED_KINDS = new Set(['vanity', 'vanitydrawers', ...APPLIANCE_MARKED_KINDS]);
  const CABINET_MARKED_KINDS = new Set(['cabinet', 'drawerbase', 'doorbase', 'cornerbase', 'tallcab']);
  const SIZE_MARK_OFF_PX = 11;
  const SIZE_MARK_IN_PX = 7;
  const SHOWER_CURB_FT = 0.15;
  const UPPER_MARK_ALPHA = 0.55;
  const MARKED_RUN_MIN_FT = 6 / 12;
  // Whether a kind's mark says its width alone -- what MODEL's typed size
  // reads back as one number.
  function isWidthOnlyMarked(kind) {
    return WIDTH_ONLY_MARKED_KINDS.has(kind);
  }
  function drawFixtureSizeMarks2D(ctx, toS, opts = {}) {
    const list = opts.fixtures || [];
    const say = opts.say || (ft => String(Math.round(ft * 12)));
    const ink = opts.ink || '#1d1f20';
    const showFixtures = opts.showFixtures !== false;
    const showCabinets = opts.showCabinets !== false;
    const onMark = typeof opts.onMark === 'function' ? opts.onMark : () => {};
    // THE SHEET'S INK SCALE: the offsets below are screen pixels for a 9px
    // mark, and a sheet letters in paper units, so they grow with its ink.
    const k = Number(opts.scale) > 0 ? Number(opts.scale) : 1;
    const IN_PX = SIZE_MARK_IN_PX * k, OFF_PX = SIZE_MARK_OFF_PX * k;
    if (!showFixtures && !showCabinets) return;
    const env = { fixtureGeometry: opts.fixtureGeometry, hasUppers: opts.hasUppers || (() => false) };
    const lineAt = (geo, along0, along1, across, px) => {
      const a = toS(geo.frame.at(along0, across)), b = toS(geo.frame.at(along1, across));
      const c = toS(geo.center);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const nl = Math.hypot(c.x - mx, c.y - my) || 1;
      const nx = (c.x - mx) / nl * px, ny = (c.y - my) / nl * px;
      return [{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }];
    };
    // the uppers' mark goes behind their dashed line, toward the wall
    // (Movie, 24 Oct).
    const lineToward = (geo, along0, along1, across, toward, px) => {
      const a = toS(geo.frame.at(along0, across)), b = toS(geo.frame.at(along1, across));
      const t = toS(geo.frame.at(along0, toward));
      const nl = Math.hypot(t.x - a.x, t.y - a.y) || 1;
      const nx = (t.x - a.x) / nl * px, ny = (t.y - a.y) / nl * px;
      return [{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }];
    };
    const draw = ([a, b], label, what, fixture) => {
      const placed = labelAlongLine2D(ctx, a, b, label, { offset: 0, color: ink });
      if (placed) onMark({ what, fixture, label, placed });
      return placed;
    };
    list.forEach(fx => {
      // AN APPLIANCE ATTACHED BY ITS SIDE (a fridge in its nook) is marked by
      // its own axes, as it is drawn, so the width sits at ITS front.
      const raw = env.fixtureGeometry(fx);
      const geo = APPLIANCE_MARKED_KINDS.includes(fx.kind) ? asPiece(raw) : raw;
      if (!geo || !geo.frame) return;
      const a0 = geo.tub ? geo.tubAlongStart : geo.alongStart;
      const a1 = geo.tub ? geo.tubAlongEnd : geo.alongEnd;
      // ITS OWN WIDTH, however it stands. A piece attached by its side has its
      // DEPTH along the wall, so a run along the wall said a 36X72 shower was
      // 36X36, whatever was typed on it (jb, 24 Dec 2026: "can we make the
      // numbers change to match the actual size").
      const wide = raw.piece ? raw.piece.width : a1 - a0;
      const P = (along, across) => toS(geo.frame.at(along, across));
      if (showFixtures && SIZE_MARKED_KINDS.has(fx.kind)) {
        // AN APPLIANCE'S MARK ONLY SAYS, as a cabinet's does: MODEL's press
        // on it would open a size box over a small piece's whole footprint
        // when zoomed out, and the press meant to pick it never arrives.
        const what = APPLIANCE_MARKED_KINDS.includes(fx.kind) ? 'appliance' : 'fixture';
        const label = WIDTH_ONLY_MARKED_KINDS.has(fx.kind)
          ? say(wide) : `${say(fx.depth)}X${say(wide)}`;
        if (fx.kind === 'tub' || (APPLIANCE_MARKED_KINDS.includes(fx.kind) && !FRONT_LEFT_MARKED_KINDS.includes(fx.kind))) {
          draw(lineAt(geo, a0, a1, geo.frontOff, IN_PX), label, what, fx);
        } else if (FRONT_LEFT_MARKED_KINDS.includes(fx.kind)) {
          // THE FRONT LEFT: a run along the front from the drafter's left
          // corner, as long as the mark and a little, with the mark on it.
          const leftLow = viewerLeftIsLow(P, a0, a1, geo.backOff, geo.frontOff);
          const [lo, hi] = lineAt(geo, a0, a1, geo.frontOff, IN_PX);
          const [from, to] = leftLow ? [lo, hi] : [hi, lo];
          const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
          const reach = Math.min(len, ctx.measureText(label).width + 8 * k);
          const end = { x: from.x + (to.x - from.x) / len * reach, y: from.y + (to.y - from.y) / len * reach };
          draw([from, end], label, what, fx);
        } else if (fx.kind === 'shower' || fx.kind === 'stall') {
          // INSIDE THE LIP (Movie, 25 Oct), just in from the pan's curb.
          const curb = geo.frontOff - (fx.side === -1 ? -1 : 1) * SHOWER_CURB_FT;
          draw(lineAt(geo, a0, a1, curb, IN_PX), label, what, fx);
        } else {
          draw(lineAt(geo, a0, a1, geo.frontOff, -OFF_PX), label, what, fx);
        }
      }
      if (!showCabinets) return;
      if (CABINET_MARKED_KINDS.has(fx.kind)) {
        // EACH RUN UNDER THE COUNTER, a stove standing in it cut out.
        counterSpans2D(fx, list, env).forEach(([c0, c1]) => {
          if (c1 - c0 >= MARKED_RUN_MIN_FT) draw(lineAt(geo, c0, c1, geo.frontOff, IN_PX),
            say(raw.piece && c1 - c0 > a1 - a0 - 1e-6 ? wide : c1 - c0), 'cabinet', fx);
        });
      } else if (fx.kind === 'sinkbase' || fx.kind === 'sink') {
        const leftLow = viewerLeftIsLow(P, a0, a1, geo.backOff, geo.frontOff);
        const bowls = sinkBowlSpans(a0, a1, sinkBowlsOf(fx), leftLow, fx.kind === 'sink' ? 0.15 : undefined, sinkRimFtOf(fx));
        const [b0, b1] = bowls.spans[bowls.mark];
        draw(lineAt(geo, b0, b1, (geo.backOff + geo.frontOff) / 2, 0), say(wide), 'sink', fx);
      }
      // THE UPPERS OVER IT, each run its own width, lighter.
      const spans = upperSpans2D(fx, list, env);
      if (spans.length) {
        const front = upperFrontOff2D(geo, fx);
        ctx.save();
        ctx.globalAlpha *= UPPER_MARK_ALPHA;
        spans.forEach(([u0, u1]) => {
          if (u1 - u0 >= MARKED_RUN_MIN_FT) draw(lineToward(geo, u0, u1, front, geo.backOff, IN_PX), say(u1 - u0), 'upper', fx);
        });
        ctx.restore();
      }
    });
  }

  // A PIECE ATTACHED BY ITS SIDE (fixture-geometry's sideGeometry) is drawn
  // by its own axes, so its symbol faces its front and not the wall.
  const asPiece = geo => (geo && geo.piece ? { ...geo, ...geo.piece } : geo);
  // ── THE BUILT-INS ON PLAN (jb, 28-29 Nov 2026) ───────────────────────
  //
  // As jb's mock-up drew them, approved 29 Nov ("sure light wood good"):
  //   a SHELF     its outline in a thin line and a light wood fill; a shelf
  //               shallower than the rest a thin line at its own depth
  //   a SIDE PANEL  the 3/4" board, wood filled, outlined
  //   a ROD       a LIGHT DASHED line along the wall at its distance off it
  //               (jb: "rail should be drawn dashed line", "also lighter line")
  // A PANTRY SHELF says how many shelves it holds, once the plan is near
  // enough to read it; a CLOSET SHELF says nothing (jb, 1 Dec 2026).
  const WOOD_FILL = 'rgba(214, 178, 122, 0.42)';
  const WOOD_PANEL_FILL = 'rgba(201, 150, 90, 0.85)';
  // TEXT LOCKED TO THE SHEET (jb, 4 Dec 2026): MODEL's DIM / TEXT SCALE
  // pick, LOCKED, letters the fixture words and the stair's UP / DN at the
  // size they print at that scale, so they grow and shrink with the plan.
  // `env.textInk` is that page's multiplier on the 9px print size; absent
  // (every sheet, and MODEL with text FREE) it is 1 and nothing changes.
  const textInkOf = env => (env && Number.isFinite(env.textInk) && env.textInk > 0 ? env.textInk : 1);
  function drawBuiltIn2D(ctx, fixture, env, { P, rect, a0, a1, cBack, cFront, pxPerFt }) {
    const parts = window.DraftFixtureGeometry.builtInParts(fixture);
    if (!parts) return;
    const dir = cFront >= cBack ? 1 : -1;
    const at = off => cBack + dir * off;
    const seg = (pa, pb) => { ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke(); };
    ctx.save();
    ctx.strokeStyle = env.FIXTURE_COLOR;
    if (parts.kind === 'sidepanel') {
      rect(a0, a1, cBack, cFront);
      ctx.fillStyle = WOOD_PANEL_FILL; ctx.fill();
      ctx.lineWidth = 0.8; ctx.stroke();
    } else if (parts.shelves.length) {
      const deepest = Math.max(...parts.shelves.map(sh => sh.d));
      rect(a0, a1, cBack, at(deepest));
      ctx.fillStyle = WOOD_FILL; ctx.fill();
      ctx.lineWidth = 0.8; ctx.stroke();
      ctx.save();
      ctx.lineWidth = 0.5; ctx.globalAlpha *= 0.55;
      [...new Set(parts.shelves.map(sh => sh.d).filter(d => d < deepest - 1e-6))]
        .forEach(d => seg(P(a0, at(d)), P(a1, at(d))));
      ctx.restore();
      // ITS SIDE PANELS (jb, 30 Nov 2026), each the board at its end, the
      // piece's depth deep, filled as a SIDE PANEL is.
      const ends = window.DraftFixtureGeometry.builtInPanelEnds(fixture);
      const t = Math.min(parts.thick, (a1 - a0) / 2);
      [[ends.lo, a0, a0 + t], [ends.hi, a1 - t, a1]].forEach(([on, b0, b1]) => {
        if (!on) return;
        rect(b0, b1, cBack, at(parts.depth));
        ctx.fillStyle = WOOD_PANEL_FILL; ctx.fill();
        ctx.lineWidth = 0.8; ctx.stroke();
      });
      // ITS MIDDLE SUPPORTS (jb, 2 Dec 2026), drawn as its side panels are.
      window.DraftFixtureGeometry.builtInMiddleSpans(a0, a1, t, ends.lo ? t : 0, ends.hi ? t : 0, parts.mids || 0)
        .forEach(([b0, b1]) => {
          rect(b0, b1, cBack, at(parts.depth));
          ctx.fillStyle = WOOD_PANEL_FILL; ctx.fill();
          ctx.lineWidth = 0.8; ctx.stroke();
        });
    }
    if (parts.rod) {
      const inset = Math.min(2 / 12, (a1 - a0) / 4);
      ctx.save();
      ctx.lineWidth = 0.8; ctx.globalAlpha *= 0.6; ctx.setLineDash([6, 4]);
      seg(P(a0 + inset, at(parts.rod.off)), P(a1 - inset, at(parts.rod.off)));
      ctx.restore();
    }
    // A CLOSET SHELF CARRIES NO WORDS (jb, 1 Dec 2026: "the shef and rod
    // doesn't need the 'SHELF AND ROD' text"): its wood and dashed rod say
    // it -- until its TEXT is turned on in OBJ / PROP (jb, 24 Dec 2026).
    const said = window.DraftFixtureGeometry.builtInText(fixture);
    const word = said.on ? said.words : null;
    // TURNED ON BY HAND, it shows wherever it fits the shelf's length: a
    // sheet at 1/8" is under the size the pantry's own count waits for.
    const asked = fixture.textOn === true || said.own;
    ctx.font = `600 ${9 * textInkOf(env)}px 'Barlow Condensed', system-ui, sans-serif`;
    const fits = !!word && (asked ? ctx.measureText(word).width <= (a1 - a0) * pxPerFt - 4
      : pxPerFt > 14 && (a1 - a0) * pxPerFt > 50);
    if (fits) {
      const depth = parts.shelves.length ? Math.max(...parts.shelves.map(sh => sh.d)) : 0;
      // CENTRED IN THE SHELF ("centered in the shelf running paralel with the
      // shelf length"); with a rod under it, in the wider side of the rod's
      // dashed line, so the two never cross.
      const rodAt = parts.rod && parts.rod.off < depth ? parts.rod.off : null;
      const off = rodAt == null ? depth / 2 : rodAt >= depth - rodAt ? rodAt / 2 : (rodAt + depth) / 2;
      // In the middle bay, off any MIDDLE SUPPORT standing at the centre.
      const FGw = window.DraftFixtureGeometry;
      const endsW = FGw.builtInPanelEnds(fixture);
      const tw = Math.min(parts.thick, (a1 - a0) / 2);
      const bays = parts.mids ? FGw.builtInBays(a0, a1, tw, endsW.lo ? tw : 0, endsW.hi ? tw : 0, parts.mids) : [[a0, a1]];
      const bay = bays[Math.floor((bays.length - 1) / 2)];
      const c = P((bay[0] + bay[1]) / 2, at(Math.max(off, 0.25)));
      ctx.fillStyle = env.FIXTURE_COLOR;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // ALONG THE SHELF'S LENGTH (jb, 4 Dec 2026), as its size marks run.
      wordAlongPiece2D(ctx, P, a0, a1, cFront, word, c);
    }
    ctx.restore();
  }

  function drawFixture2D(ctx, toS, fixture, options, wall, env) {
    const geo = asPiece(env.fixtureGeometry(fixture, wall));
    if (!geo) return;
    const P = (along, across) => toS(geo.frame.at(along, across));
    const poly = pts => {
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
    };
    const rect = (a0, a1, c0, c1) => poly([P(a0, c0), P(a1, c0), P(a1, c1), P(a0, c1)]);
    const oval = (alongC, acrossC, ra, rc) => {
      ctx.beginPath();
      for (let i = 0; i <= 20; i += 1) {
        const t = (i / 20) * Math.PI * 2;
        const p = P(alongC + Math.cos(t) * ra, acrossC + Math.sin(t) * rc);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
    };
    // A box with its corners rounded to `r` feet, for the drop-in sink.
    const roundRect = (b0, b1, c0, c1, r) => {
      const ra = Math.min(r, (b1 - b0) / 2), rc = Math.min(r, (c1 - c0) / 2);
      const corners = [[b1 - ra, c1 - rc, 0], [b0 + ra, c1 - rc, 0.5], [b0 + ra, c0 + rc, 1], [b1 - ra, c0 + rc, 1.5]];
      ctx.beginPath();
      corners.forEach(([ca, cc, t0]) => {
        for (let i = 0; i <= 6; i += 1) {
          const t = (t0 + i / 12) * Math.PI;
          const p = P(ca + Math.cos(t) * ra, cc + Math.sin(t) * rc);
          ctx.lineTo(p.x, p.y);
        }
      });
      ctx.closePath();
    };
    const sa = P(0, 0), sb = P(1, 0);
    const pxPerFt = Math.hypot(sb.x - sa.x, sb.y - sa.y);
    const a0 = geo.tub ? geo.tubAlongStart : geo.alongStart;
    const a1 = geo.tub ? geo.tubAlongEnd : geo.alongEnd;
    const cBack = geo.backOff, cFront = geo.frontOff;
    const cMin = Math.min(cBack, cFront), cMax = Math.max(cBack, cFront);
    const mid = (cBack + cFront) / 2;
    const inset = 0.15;
    ctx.save();
    ctx.globalAlpha = options.preview ? 0.55 : 1;
    ctx.strokeStyle = env.FIXTURE_COLOR;
    // THE BODY FILL, AND WHY IT IS NOT A LITERAL ANY MORE. It was
    // 'rgba(255,255,255,0.65)' -- a translucent white, so the wall hatch shows
    // faintly through a sink. Correct on a light page and only on a light
    // page: MODEL.html's night skin paints its ground #1d1f20 and its fixture
    // linework #e7e5e2, so a white blob under near-white lines is the fixture
    // erased. Same defect as the leader note painted in the colour of the page
    // (#302), one layer further in, and it is invisible from MODEL.dc.html
    // because that page has one ground and no second one to be wrong against.
    //
    // NO FALLBACK, deliberately. A `|| 'rgba(255,255,255,0.65)'` here would
    // let a caller keep the literal by saying nothing, which is the drift this
    // change exists to remove -- both boards now name the fill they want.
    ctx.fillStyle = env.fixtureFill;
    ctx.lineWidth = 1.2;
    const kind = fixture.kind;
    // A traced symbol: each polyline [along, out, along, out, ...] in inches,
    // placed by `along` (inches -> feet along the wall) and `out` (inches off
    // the back, toward the room).
    const dirC = cFront >= cBack ? 1 : -1;
    // WHAT STANDS UNDER A COUNTER, DOTTED (jb, 1 Dec 2026: "show a dotted
    // line where the lower cabinet edge [is]" -- "pony wall underneath
    // dotted lines"): `trace` lays the path, this strokes it.
    // A PENINSULA'S 4" CORNER DECK (fixture-geometry peninsulaOf), a sub-
    // path added to whatever `underCounter` is tracing.
    const peninsulaDeck = () => {
      const d = geo.peninsula;
      if (!d) return;
      const pts = [P(d.cornerAlong, cBack), P(d.innerAlong, cBack), P(d.innerAlong, d.deckOff), P(d.cornerAlong, d.deckOff)];
      ctx.moveTo(pts[0].x, pts[0].y);
      pts.slice(1).forEach(p => ctx.lineTo(p.x, p.y));
      ctx.closePath();
    };
    const underCounter = trace => {
      ctx.save();
      ctx.lineWidth = 0.9;
      ctx.setLineDash([3, 2.5]);
      trace();
      ctx.stroke();
      ctx.restore();
    };
    // A DOUBLE DROP-IN SINK centred on [b0, b1] along and [c0, c1] across:
    // the rim, the bowls inside it and a drain in each (the SINK CABINET's).
    const dropInSink = (b0, b1, c0, c1, bowls, rimFt) => {
      const left = viewerLeftIsLow(P, b0, b1, cBack, cFront);
      const sink = sinkBowlSpans(b0, b1, bowls, left, undefined, rimFt);
      const m = (c0 + c1) / 2;
      const rimD = Math.max(0.3, Math.min(SINK_RIM_DEPTH_FT, Math.abs(c1 - c0) - 2 / 12));
      const r0 = m - rimD / 2, r1 = m + rimD / 2;
      roundRect(sink.rim[0], sink.rim[1], r0, r1, 1.5 / 12); ctx.stroke();
      sink.spans.forEach(([s0, s1]) => {
        const q0 = r0 + SINK_LIP_FT, q1 = r1 - SINK_LIP_FT;
        roundRect(s0, s1, q0, q1, 2 / 12); ctx.stroke();
        // The drain toward the back, clear of the size mark at the middle.
        oval((s0 + s1) / 2, (q0 + q1) / 2 - dirC * (q1 - q0) * 0.25, 1.75 / 12, 1.75 / 12); ctx.stroke();
      });
    };
    const tracePath = (flat, along, out) => {
      ctx.beginPath();
      for (let i = 0; i < flat.length; i += 2) {
        const p = P(along(flat[i]), cBack + dirC * out(flat[i + 1]));
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
    };
    // THE TOILET HAS NO BOX: the bowl and tank are its outline, so the record's
    // clearance rectangle is never drawn round it.
    //
    // WHERE TWO COUNTER PIECES TOUCH they read as one counter (Movie, 9 Oct:
    // "a lightweight line at the joint to distinguish"): the end standing
    // against another counter piece on the same face of the same wall is
    // drawn light, the rest of the box at full weight.
    // MELDED (env.meldCounters): a piece under the counter is its box filled
    // and stroked light, and drawCounters2D draws the counter over the lot.
    // THE FULL HEIGHT CABINET SITS IN THE RUN LIKE A LOWER CABINET (jb, 2 Dec
    // 2026: "should look like the lower cabinet but without the upper dotted
    // line", "same size so it lines up with the lower cabinet"): its box
    // light, as a melded piece's, and its outline drawn below from the wall
    // face to the counters' front edge, so its front runs on in line with
    // theirs. Its own outline, not the counter's, so the joint to the
    // cabinet beside it still reads.
    const fullHt = kind === 'tallcab' && env.meldCounters === true;
    const melded = fullHt || (env.meldCounters === true && MELD_KINDS.includes(kind));
    // Each end of a piece under a top: 'under' against another piece under
    // the same top (dotted), 'light' against a counter piece on the old
    // board's light joint, false a free end.
    const isVanity = kind === 'vanity' || kind === 'vanitydrawers';
    const across0 = cBack + (cFront - cBack) * 0.25;
    let joined = null;
    if (!melded && !geo.piece && COUNTER_KINDS.includes(kind)) {
      const j = counterJoints(fixture, geo, a0, a1, env);
      joined = j && { start: j.start && 'light', end: j.end && 'light' };
    } else if (isVanity && !geo.piece && geo.frame) {
      const rings = underTopRings(fixture, env);
      const start = endUnderTop(geo, a0, -1, across0, rings) && 'under';
      const end = endUnderTop(geo, a1, 1, across0, rings) && 'under';
      joined = start || end ? { start, end } : null;
    }
    if (melded) {
      const c = kind === 'cornerbase' && geo.cornerAlong != null ? (geo.cornerAlong > geo.legAlong ? 1 : -1) : 0;
      const far = c > 0 ? a0 : a1;
      if (c) {
        poly([P(geo.cornerAlong, cBack), P(far, cBack), P(far, cFront), P(geo.legAlong, cFront),
          P(geo.legAlong, geo.legOff), P(geo.cornerAlong, geo.legOff)]);
      } else rect(a0, a1, cBack, cFront);
      ctx.fill();
      // AN ISLAND'S CABINET IS UNDER ITS COUNTER: dotted (jb, 1 Dec 2026).
      if (kind === 'island') underCounter(() => { rect(a0, a1, cBack, cFront); peninsulaDeck(); });
      else if (fullHt || !geo.frame) { ctx.save(); ctx.lineWidth = 0.5; ctx.globalAlpha *= 0.45; ctx.stroke(); ctx.restore(); }
      else {
        // The box light, as before, but an end against another piece under
        // the counter dotted (jb, 2 Dec 2026).
        const rings = underTopRings(fixture, env);
        const edges = c
          ? [[[geo.cornerAlong, cBack], [far, cBack], false],
            [[far, cBack], [far, cFront], endUnderTop(geo, far, far === a0 ? -1 : 1, across0, rings)],
            [[far, cFront], [geo.legAlong, cFront], false],
            [[geo.legAlong, cFront], [geo.legAlong, geo.legOff],
              endUnderTop(geo, geo.legAlong, -c, (cFront + geo.legOff) / 2, rings)],
            [[geo.legAlong, geo.legOff], [geo.cornerAlong, geo.legOff], false],
            [[geo.cornerAlong, geo.legOff], [geo.cornerAlong, cBack], false]]
          : [[[a0, cBack], [a1, cBack], false], [[a1, cBack], [a1, cFront], endUnderTop(geo, a1, 1, across0, rings)],
            [[a1, cFront], [a0, cFront], false], [[a0, cFront], [a0, cBack], endUnderTop(geo, a0, -1, across0, rings)]];
        const trace = list => {
          ctx.beginPath();
          list.forEach(([p, q]) => { const A = P(p[0], p[1]), B = P(q[0], q[1]); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); });
        };
        ctx.save(); ctx.lineWidth = 0.5; ctx.globalAlpha *= 0.45;
        trace(edges.filter(e => !e[2])); ctx.stroke(); ctx.restore();
        const dotted = edges.filter(e => e[2]);
        if (dotted.length) underCounter(() => trace(dotted));
      }
    } else if (kind === 'island') {
      // Drawn whole below: the counter, then what stands under it.
    } else if (kind !== 'toilet' && !PEDESTAL_KINDS.includes(kind) && !joined && !window.DraftFixtureGeometry?.isBuiltIn?.(fixture)) {
      // A FIREPLACE SET INTO ITS WALL opens the wall where it passes: the
      // paper, opaque, first, so the wall's faces and hatch stop at its sides.
      if (kind === 'fireplace' && geo.recess > 0 && env.paperColor) {
        rect(a0, a1, cBack, cFront);
        ctx.save(); ctx.fillStyle = env.paperColor; ctx.fill(); ctx.restore();
      }
      rect(a0, a1, cBack, cFront); ctx.fill(); ctx.stroke();
    }
    if (joined) {
      rect(a0, a1, cBack, cFront); ctx.fill();
      const seg = (p, q) => { const A = P(p[0], p[1]), B = P(q[0], q[1]); ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke(); };
      seg([a0, cBack], [a1, cBack]); seg([a0, cFront], [a1, cFront]);
      [[a0, joined.start], [a1, joined.end]].forEach(([a, how]) => {
        if (how === 'under') { underCounter(() => { const A = P(a, cBack), B = P(a, cFront); ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); }); return; }
        ctx.save();
        if (how) { ctx.lineWidth = 0.5; ctx.globalAlpha *= 0.45; }
        seg([a, cBack], [a, cFront]);
        ctx.restore();
      });
    }
    // THE HALF INCH, AS A LIGHT LINE (Movie, 23 Oct: "the 1/2" just draw a
    // lighter ling 1/2" from the edge"): round the back and the two sides,
    // never the front; a side another piece stands against on the same face
    // draws none, since a run stays tight. Its back corners are the ones that
    // meet the wall's corner.
    const wallGap = geo.wallGap || 0;
    if (wallGap > 0 && geo.faceOff != null) {
      const abuts = at => Array.isArray(env.fixtures) && env.fixtures.some(other => {
        if (other === fixture || !other || !sameHost(other, fixture)) return false;
        if ((other.side === -1 ? -1 : 1) !== (fixture.side === -1 ? -1 : 1)) return false;
        const g = env.fixtureGeometry(other);
        return !!g && (Math.abs(g.alongEnd - at) < JOINT_FT || Math.abs(g.alongStart - at) < JOINT_FT);
      });
      const m0 = a0 - wallGap, m1 = a1 + wallGap;
      ctx.save();
      ctx.lineWidth = 0.6;
      ctx.globalAlpha *= 0.4;
      ctx.beginPath();
      const L = (p, q) => { const A = P(p[0], p[1]), B = P(q[0], q[1]); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); };
      const left = abuts(a0) ? a0 : m0, right = abuts(a1) ? a1 : m1;
      L([left, geo.faceOff], [right, geo.faceOff]);
      if (left === m0) L([m0, geo.faceOff], [m0, cFront]);
      if (right === m1) L([m1, geo.faceOff], [m1, cFront]);
      ctx.stroke();
      ctx.restore();
    }
    if (kind === 'vanity' || kind === 'vanitydrawers') {
      // THE VANITY, doors or drawers (jb, 1 Dec 2026), its backsplash line
      // and, when it has its sink, the basin -- none on a plain top.
      const widthIn = (a1 - a0) * 12, depthIn = (cMax - cMin) * 12;
      const back = P(a0, cBack + dirC * BACKSPLASH_IN / 12), backEnd = P(a1, cBack + dirC * BACKSPLASH_IN / 12);
      ctx.beginPath(); ctx.moveTo(back.x, back.y); ctx.lineTo(backEnd.x, backEnd.y); ctx.stroke();
      const K = typeof window !== 'undefined' ? window.DraftFixtureKinds : null;
      if (K && K.vanityHasSink ? K.vanityHasSink(fixture) : kind === 'vanity') {
        const s = Math.min(1, depthIn / BASIN_D_IN, widthIn / (BASIN_W_IN + 4));
        const centre = (a0 + a1) / 2;
        const lift = (depthIn - BASIN_D_IN * s) / 2;
        BASIN.forEach(flat => { tracePath(flat, x => centre + x * s / 12, o => (lift + o * s) / 12); ctx.stroke(); });
      }
    } else if (PEDESTAL_KINDS.includes(kind)) {
      // THE PEDESTAL SINK: no cabinet, so no box -- a ledge along the back,
      // the basin's rim round the front, the bowl inside it and the drain.
      const centre = (a0 + a1) / 2, w = a1 - a0, d = cMax - cMin;
      const ledge = Math.min(0.33, d * 0.2);
      rect(a0, a1, cBack, cBack + dirC * ledge); ctx.fill(); ctx.stroke();
      const rimC = cBack + dirC * (ledge + (d - ledge) / 2);
      oval(centre, rimC, w / 2, (d - ledge) / 2); ctx.fill(); ctx.stroke();
      oval(centre, rimC, Math.max(0.15, w / 2 - 0.25), Math.max(0.15, (d - ledge) / 2 - 0.2)); ctx.stroke();
      oval(centre, rimC, 0.06, 0.06); ctx.stroke();
    } else if (kind === 'toilet') {
      const s = Math.min(1, (a1 - a0) * 12 / TOILET_W_IN, (cMax - cMin) * 12 / TOILET_D_IN);
      const centre = (a0 + a1) / 2;
      const along = x => centre + x * s / 12, out = o => o * s / 12;
      // The silhouette (tank and bowl, closed) takes the body fill.
      tracePath(TOILET[2], along, out); ctx.closePath(); ctx.fill();
      TOILET.forEach(flat => { tracePath(flat, along, out); ctx.stroke(); });
    } else if (kind === 'cabinet' || kind === 'drawerbase' || kind === 'doorbase' || kind === 'sinkbase' || kind === 'cornerbase') {
      // Countertop edge — a parallel line just past the cabinet face; the
      // melded counter draws its own.
      if (!melded) {
        const counter = cFront + (cFront >= cBack ? 1 : -1) * env.COUNTER_OVERHANG_FT;
        const ca = P(a0, counter), cb = P(a1, counter);
        ctx.beginPath(); ctx.moveTo(ca.x, ca.y); ctx.lineTo(cb.x, cb.y); ctx.stroke();
      }
      if (kind === 'sinkbase') {
        // THE DROP-IN SINK: its rim -- the hole in the counter -- centred on
        // the cabinet, the bowls inside it (an equal double unless the piece
        // says one bowl or the bigger on the right, sinkBowlSpans), and a
        // drain in each. The cabinet's own box and counter line stay round it.
        dropInSink(a0, a1, cMin, cMax, sinkBowlsOf(fixture), sinkRimFtOf(fixture));
      }
    } else if (kind === 'tallcab') {
      // NO CROSS ANY MORE (jb, 2 Dec 2026): a plain box like the lower
      // cabinet, the words FULL HT. saying what it is.
      if (fullHt) {
        // Both sides and the front, the front at the counters' overhang; the
        // back is the wall's face, which nothing draws over.
        const back = geo.faceOff != null ? geo.faceOff : cBack;
        const front = cFront + dirC * (env.COUNTER_OVERHANG_FT || 0);
        ctx.beginPath();
        [P(a0, back), P(a0, front), P(a1, front), P(a1, back)]
          .forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      }
      // "FULL HT." CENTRED ABOVE THE WIDTH (jb, 2 Dec 2026): along the front,
      // a line further in than the width figure the plan says just inside
      // it, and upright whichever way the piece turns.
      if (pxPerFt > 6) {
        const f0 = P(a0, cFront), f1 = P(a1, cFront), c = toS(geo.center);
        const mx = (f0.x + f1.x) / 2, my = (f0.y + f1.y) / 2;
        const len = Math.hypot(c.x - mx, c.y - my) || 1;
        const step = Math.min(len, FULL_HT_MARK_IN_PX);
        const nx = (c.x - mx) / len * step, ny = (c.y - my) / len * step;
        labelAlongLine2D(ctx, { x: f0.x + nx, y: f0.y + ny }, { x: f1.x + nx, y: f1.y + ny }, 'FULL HT.', {
          offset: 0, color: env.markColor || env.FIXTURE_COLOR, font: `600 ${9 * textInkOf(env)}px 'Barlow Condensed', system-ui, sans-serif`,
        });
      }
    } else if (kind === 'sink') {
      const left = viewerLeftIsLow(P, a0, a1, cBack, cFront);
      sinkBowlSpans(a0, a1, sinkBowlsOf(fixture), left, inset).spans.forEach(([b0, b1]) => {
        rect(b0, b1, cMin + inset, cMax - inset); ctx.stroke();
      });
    } else if (kind === 'laundrysink') {
      // THE LAUNDRY TUB: one deep bowl inside its rim, a ledge at the back
      // for the faucet, and the drain.
      const lip = Math.min(2 / 12, (a1 - a0) / 6), back = Math.min(3.5 / 12, (cMax - cMin) / 4);
      const b0 = a0 + lip, b1 = a1 - lip;
      const c0 = cBack + dirC * back, c1 = cFront - dirC * lip;
      roundRect(b0, b1, Math.min(c0, c1), Math.max(c0, c1), 2.5 / 12); ctx.stroke();
      oval((b0 + b1) / 2, (c0 + c1) / 2, 1.75 / 12, 1.75 / 12); ctx.stroke();
    } else if (kind === 'mopsink') {
      // THE MOP SINK: a basin at the floor inside its curb, the floor of it
      // falling to the drain -- drawn as the lines from its corners in.
      const curb = Math.min(3 / 12, (a1 - a0) / 5, (cMax - cMin) / 5);
      const b0 = a0 + curb, b1 = a1 - curb, c0 = cMin + curb, c1 = cMax - curb;
      rect(b0, b1, c0, c1); ctx.stroke();
      const ac = (b0 + b1) / 2, cc = (c0 + c1) / 2, r = 1.75 / 12;
      oval(ac, cc, r, r); ctx.stroke();
      ctx.beginPath();
      [[b0, c0], [b1, c0], [b1, c1], [b0, c1]].forEach(([ea, ec]) => {
        const len = Math.hypot(ac - ea, cc - ec) || 1;
        const p = P(ea, ec), q = P(ac - (ac - ea) * r / len, cc - (cc - ec) * r / len);
        ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
      });
      ctx.stroke();
    } else if (kind === 'stove') {
      const w = a1 - a0, d = cMax - cMin;
      [[0.28, 0.3], [0.72, 0.3], [0.28, 0.7], [0.72, 0.7]].forEach(([fa, fc]) => {
        oval(a0 + w * fa, cMin + d * fc, 0.28, 0.28);
        ctx.stroke();
      });
    } else if (kind === 'fridge' || kind === 'fridge30' || kind === 'washer' || kind === 'dryer' || kind === 'dish') {
      // THE DISHWASHER IS UNDER THE COUNTERTOP (jb, 2 Dec 2026: "make the DW
      // outline not as dark, (thinner line) and also dashed to show its
      // UNDER the countertop"): its box in the light dotted line of what
      // stands under a counter, as the island cabinet and pony wall are.
      if (kind === 'dish') underCounter(() => rect(a0 + inset, a1 - inset, cMin + inset, cMax - inset));
      else { rect(a0 + inset, a1 - inset, cMin + inset, cMax - inset); ctx.stroke(); }
      if (pxPerFt > 6) {
        let c = toS(geo.center);
        ctx.fillStyle = env.FIXTURE_COLOR;
        ctx.font = `600 ${9 * textInkOf(env)}px 'Barlow Condensed', system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const name = kind === 'fridge' || kind === 'fridge30' ? 'REF' : kind === 'washer' ? 'W' : kind === 'dryer' ? 'D' : 'DW';
        // THE FRIDGE'S MARK AT ITS FRONT (Movie, 24 Oct: "can the fridge
        // size mark be brought to the front edge of the fridge"): just
        // inside the box's inner front line, clear of the uppers' line and
        // their mark -- and, since 4 Dec, written along that front.
        if (name === 'REF') c = refMarkAt(ctx, P, a0, a1, cFront > cBack ? cFront - inset : cFront + inset, cBack, name, c).at;
        wordAlongPiece2D(ctx, P, a0, a1, cFront, name, c);
      }
    } else if (kind === 'fireplace') {
      // THE GAS FIREPLACE (jb, 27 Nov 2026), on plan as a construction set
      // draws a GAS FP: the box (filled above) against the wall, the frame
      // round the opening at the front, the glass across it as a double
      // line, the firebox tapering back from the glass, and the threshold
      // strip on the floor in front of the box. Sizes: fireplaceParts.
      const FG = window.DraftFixtureGeometry;
      const parts = FG?.fireplaceParts ? FG.fireplaceParts({ ...fixture, width: a1 - a0, depth: cMax - cMin }) : null;
      if (parts) {
        const centre = (a0 + a1) / 2, half = parts.opening / 2;
        const oL = centre - half, oR = centre + half;
        const at = off => cBack + dirC * off;
        const d = cMax - cMin;
        // The frame: one band across the front, the opening plus its
        // surround each side.
        rect(oL - parts.frame, oR + parts.frame, at(d - parts.frameDepth), cFront); ctx.stroke();
        // The glass, just behind the frame: two close lines across the opening.
        const glass = d - parts.frameDepth;
        const g0 = P(oL, at(glass)), g1 = P(oR, at(glass));
        const g2 = P(oL, at(glass - 0.5 / 12)), g3 = P(oR, at(glass - 0.5 / 12));
        ctx.beginPath(); ctx.moveTo(g0.x, g0.y); ctx.lineTo(g1.x, g1.y);
        ctx.moveTo(g2.x, g2.y); ctx.lineTo(g3.x, g3.y); ctx.stroke();
        // The firebox: its back wall half the opening, splayed sides out to
        // the glass.
        const fb = parts.fireboxBack / 2;
        poly([P(oL, at(glass - 0.5 / 12)), P(centre - fb, at(parts.backInset)),
          P(centre + fb, at(parts.backInset)), P(oR, at(glass - 0.5 / 12))]);
        ctx.stroke();
        // The threshold: a hearth strip on the floor in front, none at 0.
        if (parts.hearth > 0) {
          const hw = parts.hearthWidth / 2;
          rect(centre - hw, centre + hw, cFront, cFront + dirC * parts.hearth); ctx.fill(); ctx.stroke();
        }
        // THE WALL OVER IT (jb, 28 Nov 2026: "show the 2x4 wall lines as
        // dotted lines where it passes the fireplace (maybe the outter line
        // should be solid inner dotted" -- "overlap the 'fireplace'" -- "show
        // all the fireplace lines in the wall too"): set into its wall, the
        // unit keeps every one of its own lines, and the wall's two faces run
        // across it -- the room face solid, the face inside the box dotted.
        if (geo.recess > 0 && geo.frame && geo.faceOff != null) {
          const inner = fixture.side === -1 ? geo.frame.endOff : geo.frame.startOff;
          const seg = (c, dash) => {
            const A = P(a0, c), B = P(a1, c);
            ctx.save(); ctx.setLineDash(dash);
            ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
            ctx.restore();
          };
          seg(geo.faceOff, []);
          seg(inner, [4, 3]);
        }
        if (pxPerFt > 6) {
          const c = toS(geo.frame.at(centre, at(d / 2)));
          ctx.fillStyle = env.FIXTURE_COLOR;
          ctx.font = `600 ${9 * textInkOf(env)}px 'Barlow Condensed', system-ui, sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          wordAlongPiece2D(ctx, P, a0, a1, cFront, 'GAS FP', c);
        }
      }
    } else if (kind === 'island') {
      // Freestanding island: its countertop overhangs EVERY side, so the
      // counter edge runs all the way round the box -- which is also what
      // tells it from a cabinet's box and single counter edge. NO NAME ON
      // IT (Movie, 20 Oct: "don't need the ISLAND mark on the island (no
      // title) its obvious to a person looking of what it is"): the sink and
      // the dishwasher it holds say what it is.
      //
      // ITS OWN OVERHANG EACH SIDE (jb, 1 Dec 2026), the counter solid and
      // what stands under it dotted: the cabinet, and the 2x4 PONY WALL
      // against its front when it has one. A double drop-in SINK, centred
      // on the cabinet, when it has one.
      const r = islandReachOf(fixture, geo);
      if (!melded) {
        // A PENINSULA'S TOP is an L round its corner deck (jb, 8 Dec 2026).
        const ring = geo.peninsula && window.DraftFixtureGeometry?.islandCounterRing
          ? window.DraftFixtureGeometry.islandCounterRing(fixture, geo) : null;
        if (ring) poly(ring.map(toS));
        else rect(a0 - r.lo, a1 + r.hi, cBack - dirC * r.back, cFront + dirC * r.front);
        ctx.fill(); ctx.stroke();
        underCounter(() => { rect(a0, a1, cBack, cFront); peninsulaDeck(); });
      }
      if (r.wall > 0) {
        // THE PONY WALL READS AS A WALL (jb, 1 Dec 2026: "should be an
        // actual pony wall"): hatched like a cut wall, light, inside its
        // dotted faces, the cabinet's back against it.
        const pts = [P(a0, cFront), P(a1, cFront), P(a1, cFront + dirC * r.wall), P(a0, cFront + dirC * r.wall)];
        ctx.save();
        rect(a0, a1, cFront, cFront + dirC * r.wall);
        ctx.clip();
        const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        const step = Math.max(3, Math.min(8, pxPerFt * r.wall / 2));
        ctx.lineWidth = 0.6;
        ctx.globalAlpha *= 0.55;
        ctx.beginPath();
        for (let k = x0 - (y1 - y0); k < x1; k += step) { ctx.moveTo(k, y1); ctx.lineTo(k + (y1 - y0), y0); }
        ctx.stroke();
        ctx.restore();
        underCounter(() => rect(a0, a1, cFront, cFront + dirC * r.wall));
      }
      const FGs = window.DraftFixtureGeometry;
      const sinkKind = FGs && FGs.islandSinkOf ? FGs.islandSinkOf(fixture) : null;
      // SLID OVER FOR A DW (jb, 2 Dec 2026): fixture-geometry islandSinkShift.
      const sinkShift = sinkKind && FGs.islandSinkShift ? FGs.islandSinkShift(fixture) : 0;
      if (sinkKind) dropInSink(a0 + sinkShift, a1 + sinkShift, cMin, cMax, sinkKind, FGs.islandSinkRimFt ? FGs.islandSinkRimFt(fixture) : undefined);
    } else if (kind === 'pantry') {
      // Corner walk-in pantry: shelves dashed along the back, and the classic
      // 45° angled door across the open front corner — the end away from the
      // crossing wall that closes the corner.
      const dir = cFront >= cBack ? 1 : -1;
      const nearCross = along => (geo.wall ? env.walls.some(other => {
        if (other === geo.wall) return false;
        if (other.levelId !== geo.wall.levelId || (other.view || 'plan') !== (geo.wall.view || 'plan')) return false;
        const hit = env.wallCross(geo.wall, geo.frame, other);
        return hit && hit.s > -0.05 && hit.s < 1.05
          && Math.abs(hit.along - along) < ((env.wallFrame(other)?.totalFt || 0) / 2) + 0.3;
      }) : false);
      const openAtEnd = nearCross(a0) || !nearCross(a1);
      const cut = Math.min(2.5, (a1 - a0) * 0.6);
      const doorA = openAtEnd ? a1 - cut : a0 + cut;
      const openA = openAtEnd ? a1 : a0;
      const d0 = P(doorA, cFront), d1 = P(openA, cFront - dir * cut);
      ctx.beginPath(); ctx.moveTo(d0.x, d0.y); ctx.lineTo(d1.x, d1.y); ctx.stroke();
      ctx.save(); ctx.setLineDash([4, 3]);
      const s0 = P(a0 + 0.15, cBack + dir * 1), s1 = P(a1 - 0.15, cBack + dir * 1);
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke();
      ctx.restore();
      if (pxPerFt > 6) {
        const c = toS(geo.center);
        ctx.fillStyle = env.FIXTURE_COLOR;
        ctx.font = `600 ${9 * textInkOf(env)}px 'Barlow Condensed', system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        wordAlongPiece2D(ctx, P, a0, a1, cFront, 'PANTRY', c);
      }
    } else if (window.DraftFixtureGeometry?.isBuiltIn?.(fixture)) {
      drawBuiltIn2D(ctx, fixture, env, { P, rect, a0, a1, cBack, cFront, pxPerFt });
    } else if (kind === 'closet') {
      // A small room off the host wall: 2x4 side walls (skipped where the run
      // end snugs into an existing crossing wall), a 2x4 front wall carrying a
      // door from the DD/D ladder, then rod / shelf / clothes inside.
      const dir = cFront >= cBack ? 1 : -1;
      const wallFt = env.CLOSET_WALL_FT;
      const nearCross = along => (geo.wall ? env.walls.some(other => {
        if (other === geo.wall) return false;
        if (other.levelId !== geo.wall.levelId || (other.view || 'plan') !== (geo.wall.view || 'plan')) return false;
        const hit = env.wallCross(geo.wall, geo.frame, other);
        return hit && hit.s > -0.05 && hit.s < 1.05
          && Math.abs(hit.along - along) < ((env.wallFrame(other)?.totalFt || 0) / 2) + 0.1;
      }) : false);
      const skip0 = nearCross(a0), skip1 = nearCross(a1);
      const in0 = a0 + (skip0 ? 0 : wallFt);
      const in1 = a1 - (skip1 ? 0 : wallFt);
      if (!skip0) { rect(a0, a0 + wallFt, cBack, cFront); ctx.stroke(); }
      if (!skip1) { rect(a1 - wallFt, a1, cBack, cFront); ctx.stroke(); }
      const frontIn = cFront - dir * wallFt;
      // The door is sized from the closet's OWN width, not from what is left
      // between its side walls: Movie's trim is 4" each side on the outside
      // face and the inside face does not care. So a run snugged into a
      // crossing wall -- which skips a side wall and widens the inside -- gets
      // the same door as one that is not, which is what "follows the closet
      // width" means.
      const door = env.closetDoorFor(a1 - a0);
      const doorC = (in0 + in1) / 2;
      if (door) {
        const g0 = doorC - door.widthFt / 2, g1 = doorC + door.widthFt / 2;
        if (g0 > in0 + 0.02) { rect(in0, g0, frontIn, cFront); ctx.stroke(); }
        if (g1 < in1 - 0.02) { rect(g1, in1, frontIn, cFront); ctx.stroke(); }
        const j0 = P(g0, frontIn), j1 = P(g0, cFront), k0 = P(g1, frontIn), k1 = P(g1, cFront);
        ctx.beginPath(); ctx.moveTo(j0.x, j0.y); ctx.lineTo(j1.x, j1.y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(k0.x, k0.y); ctx.lineTo(k1.x, k1.y); ctx.stroke();
      } else {
        rect(in0, in1, frontIn, cFront); ctx.stroke();
      }
      // Rod at 1'-0" off the back wall, shelf edge dashed at 1'-6", and the
      // clothes as 1'-10" hanger-direction strokes centered on the rod.
      const rodC = cBack + dir * env.CLOSET_ROD_FT;
      const r0 = P(in0 + 0.1, rodC), r1 = P(in1 - 0.1, rodC);
      ctx.beginPath(); ctx.moveTo(r0.x, r0.y); ctx.lineTo(r1.x, r1.y); ctx.stroke();
      const shelfC = cBack + dir * env.CLOSET_SHELF_FT;
      ctx.save(); ctx.setLineDash([4, 3]);
      const s0 = P(in0 + 0.1, shelfC), s1 = P(in1 - 0.1, shelfC);
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke();
      ctx.restore();
      const c0 = rodC - dir * (env.CLOSET_CLOTHES_FT / 2), c1 = rodC + dir * (env.CLOSET_CLOTHES_FT / 2);
      for (let a = in0 + 0.45; a < in1 - 0.35; a += 0.6) {
        const h0 = P(a, c0), h1 = P(a, c1);
        ctx.beginPath(); ctx.moveTo(h0.x, h0.y); ctx.lineTo(h1.x, h1.y); ctx.stroke();
      }
      if (door && pxPerFt > 6) {
        const t = P(doorC, cFront + dir * 0.45);
        ctx.fillStyle = env.FIXTURE_COLOR;
        ctx.font = `600 ${9 * textInkOf(env)}px 'Barlow Condensed', system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        wordAlongPiece2D(ctx, P, a0, a1, cFront, door.label, t);
      }
    } else if (kind === 'shower' || kind === 'stall') {
      // Shower pan: inset curb, diagonals to a centered drain.
      const p0 = a0 + inset, p1 = a1 - inset, q0 = cMin + inset, q1 = cMax - inset;
      rect(p0, p1, q0, q1); ctx.stroke();
      const da = (a0 + a1) / 2, dc = mid, r = 0.18;
      [[p0, q0], [p1, q0], [p1, q1], [p0, q1]].forEach(([fa, fc]) => {
        const dirA = fa < da ? 1 : -1, dirC = fc < dc ? 1 : -1;
        const from = P(fa, fc);
        const to = P(da - dirA * r * 0.7, dc - dirC * r * 0.7);
        ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
      });
      oval(da, dc, r, r); ctx.stroke();
    } else if (kind === 'toilet') {
      // Tank against the wall, bowl beyond it.
      const tank = cBack + (cFront >= cBack ? 1 : -1) * 0.6;
      rect(a0 + 0.05, a1 - 0.05, cBack, tank); ctx.stroke();
      oval((a0 + a1) / 2, (tank + cFront) / 2,
        Math.max(Math.min((a1 - a0) / 2 - 0.15, 0.62), 0.2), Math.max(Math.abs(cFront - tank) / 2 - 0.05, 0.2));
      ctx.stroke();
    } else if (kind === 'tub') {
      // Movie's basin, round at the head and square at the drain, stretched
      // to the tub as placed; the drain sits at the faucet end.
      const faucetAtStart = geo.faucetAlong != null
        && Math.abs(geo.faucetAlong - a0) < Math.abs(geo.faucetAlong - a1);
      const perIn = (a1 - a0) / TUB_L_IN;
      const along = faucetAtStart ? (x => a1 - x * perIn) : (x => a0 + x * perIn);
      const out = o => o * (cMax - cMin) / TUB_D_IN;
      if (a1 - a0 > 1) {
        TUB_BASIN.forEach(flat => { tracePath(flat, along, out); ctx.stroke(); });
        TUB_DRAIN.forEach(flat => { tracePath(flat, along, out); ctx.stroke(); });
      }
      // Deck strips fill any leftover alcove.
      (geo.decks || []).forEach(deck => {
        const pts = deck.map(toS);
        poly(pts); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[2].x, pts[2].y); ctx.stroke();
      });
    }
    if (options.selected) {
      // ROUND THE HALF INCH, not the body (Movie, 24 Oct: "the BLUE line
      // should go to the outside of the 1/2" faint line when its selected"):
      // the gap is part of what was placed.
      const g = geo.faceOff != null ? (geo.wallGap || 0) : 0;
      ctx.strokeStyle = '#5980a6'; ctx.lineWidth = 2;
      rect(a0 - g, a1 + g, g > 0 ? geo.faceOff : cBack, cFront); ctx.stroke();
    }
    ctx.restore();
  }


  // ── THE WC FLOOR: 1'-0" TILE, LIGHT JOINTS ───────────────────────────────
  //
  // Movie, 9 Oct: "the floor in the WC should be 1ft tile, and lighter line at
  // joints". A WC is a room the walls close (geometry-2d's roomLoops) with a
  // toilet, tub, shower or stall standing in it -- the fixture says what the
  // room is, so a bathroom drawn by hand tiles the same as one dropped in.
  //
  // PAINTED BEFORE THE WALLS. A room loop runs down the wall centrelines, so
  // the grid is clipped to it and the walls' own fill covers the half of each
  // wall it crosses: the joints stop at the finished face without this
  // painter knowing a wall thickness.
  //
  // SQUARE TO THE ROOM, laid from a corner of its longest side, the way a
  // tiler starts -- a grid on the world axes would cross a turned bathroom on
  // the diagonal.
  const WET_FIXTURE_KINDS = Object.freeze(['toilet', 'tub', 'shower', 'stall']);
  const TILE_FT = 1;

  const pointSegDist = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
  };

  const pointInLoop = (pt, points) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
      const a = points[i], b = points[j];
      if ((a.z > pt.z) !== (b.z > pt.z)
        && pt.x < ((b.x - a.x) * (pt.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };

  // ── A ROOM TAG'S SHAPE, AND THE FLOORING IT STANDS AS ─────────────────
  //
  // Movie, 23 Oct: "the FLOOR shape and ROOM TAG shape can be the same thing,
  // but the FLOOR aspect doesn't always need to be turned on" -- "to
  // calculate estimates for flooring i'd turn it on 'the flooring' so i can
  // adjust the shape to get accurate estimates". So a shaped tag draws its
  // loop faintly, a desk mark that never prints; with `flooring` on it draws
  // the finish inside the loop and a thin edge round it, and that prints:
  // tile as the WC tiler lays it (a 1 ft grid squared to the room's longest
  // side, from the room's own corner, since the loop IS the finished face),
  // hardwood and laminate as boards along that side, carpet as a wash.
  const PLANK_FT = 0.25;
  function drawRoomShape2D(ctx, toS, tag, options = {}, env) {
    const pts = Array.isArray(tag.points) ? tag.points : [];
    if (pts.length < 3) return;
    const finish = tag.flooring && tag.flooring.type;
    if (!finish && env.isPrinting) return;
    const screen = pts.map(p => toS({ x: p.x, y: 0, z: p.z }));
    const colour = env.flooringColor || env.color;
    // THE LOOP AS A PATH, traced twice where a finish is laid: once to clip
    // the joints to, and again to stroke the edge -- the joints' own path
    // replaces the first, and a path is not part of what save/restore keeps.
    const trace = () => {
      ctx.beginPath();
      screen.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
    };
    ctx.save();
    trace();
    if (finish) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = atAlpha(colour, finish === 'carpet' ? 0.10 : 0.04);
      ctx.fill();
      const a = toS({ x: 0, y: 0, z: 0 }), b = toS({ x: 1, y: 0, z: 0 });
      const pxPerFt = Math.hypot(b.x - a.x, b.y - a.y);
      const step = finish === 'tile' ? TILE_FT : PLANK_FT;
      // The scale gate the tiler keeps: joints closer than 4 px are a wash.
      if (finish !== 'carpet' && step * pxPerFt >= 4) {
        const k = squareSideOf(pts);
        const o = pts[k], q = pts[(k + 1) % pts.length];
        const longest = Math.hypot(q.x - o.x, q.z - o.z) || 1;
        const ux = (q.x - o.x) / longest, uz = (q.z - o.z) / longest;
        const vx = -uz, vz = ux;
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        pts.forEach(p => {
          const u = (p.x - o.x) * ux + (p.z - o.z) * uz, v = (p.x - o.x) * vx + (p.z - o.z) * vz;
          u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
        });
        const W = (u, v) => toS({ x: o.x + ux * u + vx * v, y: 0, z: o.z + uz * u + vz * v });
        ctx.strokeStyle = atAlpha(colour, 0.5);
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        // Boards run along the long side: joints across it only for tile.
        if (finish === 'tile') {
          for (let u = Math.ceil(u0 / step) * step; u <= u1; u += step) {
            const s0 = W(u, v0), e0 = W(u, v1); ctx.moveTo(s0.x, s0.y); ctx.lineTo(e0.x, e0.y);
          }
        }
        for (let v = Math.ceil(v0 / step) * step; v <= v1; v += step) {
          const s0 = W(u0, v), e0 = W(u1, v); ctx.moveTo(s0.x, s0.y); ctx.lineTo(e0.x, e0.y);
        }
        ctx.stroke();
      }
      ctx.restore();
      trace();
      ctx.strokeStyle = atAlpha(colour, 0.8);
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.stroke();
    } else {
      ctx.strokeStyle = atAlpha(colour, 0.45);
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  // Which loops are wet rooms. Pure, and exported so a test can ask it.
  // `roomLoops` is geometry-2d's, handed in rather than reached for so this
  // module keeps no load-order dependency of its own.
  function wetRoomLoops(walls, fixtures, fixtureGeometry, roomLoops) {
    if (typeof roomLoops !== 'function' || !Array.isArray(walls) || !walls.length) return [];
    const wet = (fixtures || []).filter(fx => WET_FIXTURE_KINDS.includes(fx.kind));
    if (!wet.length) return [];
    const loops = roomLoops(walls.map(wall => ({ start: wall.start, end: wall.end })));
    const byId = new Map(walls.map(wall => [wall.id, wall]));
    const picked = new Set();
    wet.forEach(fx => {
      const geo = fixtureGeometry(fx, byId.get(fx.wallId) || undefined);
      if (!geo || !geo.center) return;
      // The SMALLEST loop round the fixture: the bathroom, not the house.
      let best = null;
      loops.forEach(loop => {
        if (pointInLoop(geo.center, loop.points) && (!best || loop.area < best.area)) best = loop;
      });
      if (best) picked.add(best);
    });
    return [...picked];
  }

  // ── EVERY WC IN 1 FT TILE (jb, 11 Dec 2026: "can we always place the 1ft
  // white tile in all the WCs" -- "yes also in floor plans please") ──────
  // The rooms to tile, as room shapes laying TILE, for drawRoomShape2D (the
  // plan and the sheets) and the 3D viewer alike, so a joint on the plan is
  // the joint in 3D. A WC is a room the walls close with a toilet, tub,
  // shower or stall in it, or one whose room tag says WC / BATH / ENSUITE /
  // POWDER. A WC tag with a shape of its own is the room's finished face and
  // is tiled to that shape (a basement's inside walls stop at the foundation
  // face and close no loop). A tag or shape laying flooring of its own is
  // the drafter's choice and keeps its room. A toilet out in the open finds
  // only the house round it: a loop over 300 sq ft is not a WC. Nothing is
  // saved. Pure: every lookup is handed in.
  //   walls: the level's walls (centrelines); fixtures: the level's;
  //   fixtureGeometry(fx) -> { center }; roomLoops: geometry-2d's;
  //   tags: the level's room tags; shapes: the level's shapes.
  const WC_ROOM_NAME = /\b(W\.?C|BATH|BATHROOM|ENSUITE|ENS|POWDER)(?![A-Z])/i;
  const WC_MAX_SQFT = 300;
  function wcTileRooms({ walls, fixtures, fixtureGeometry, roomLoops, tags, shapes } = {}) {
    const ok = p => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.z));
    const ringOf = pts => (Array.isArray(pts) && pts.length >= 3 && pts.every(ok)
      ? pts.map(p => ({ x: Number(p.x), z: Number(p.z) })) : null);
    const middle = pts => ({ x: pts.reduce((a, p) => a + p.x, 0) / pts.length, z: pts.reduce((a, p) => a + p.z, 0) / pts.length });
    const allTags = Array.isArray(tags) ? tags.filter(Boolean) : [];
    const own = [...allTags, ...(Array.isArray(shapes) ? shapes.filter(Boolean) : [])]
      .filter(t => ((t.flooring && t.flooring.type) || t.bare === true) && ringOf(t.points))
      .flatMap(t => [t.at, middle(ringOf(t.points))].filter(ok));
    let loops = [];
    const lined = (Array.isArray(walls) ? walls : []).filter(w => w && ok(w.start) && ok(w.end));
    if (typeof roomLoops === 'function' && lined.length) {
      try { loops = roomLoops(lined.map(w => ({ start: w.start, end: w.end }))) || []; } catch (e) { loops = []; }
    }
    const smallestRound = p => (ok(p) ? loops.filter(l => pointInLoop(p, l.points)).sort((a, b) => a.area - b.area)[0] || null : null);
    const wet = new Set();
    const shaped = [];
    (Array.isArray(fixtures) ? fixtures : []).filter(fx => fx && WET_FIXTURE_KINDS.includes(fx.kind)).forEach(fx => {
      let geo = null;
      try { geo = typeof fixtureGeometry === 'function' ? fixtureGeometry(fx) : null; } catch (e) { geo = null; }
      const l = geo && geo.center ? smallestRound(geo.center) : null;
      if (l) wet.add(l);
    });
    allTags.filter(t => WC_ROOM_NAME.test(String(t.name || ''))).forEach(t => {
      const ring = ringOf(t.points);
      if (ring && t.bare === true) return;
      if (ring && !(t.flooring && t.flooring.type)) { shaped.push(ring); return; }
      const l = smallestRound(t.at);
      if (l) wet.add(l);
    });
    // A wall loop a shaped WC tag stands in is tiled by the tag's shape.
    shaped.forEach(ring => { const l = smallestRound(middle(ring)); if (l) wet.delete(l); });
    const rooms = [];
    wet.forEach(loop => {
      if (!(loop.area <= WC_MAX_SQFT)) return;
      if (own.some(p => pointInLoop(p, loop.points))) return;
      // ON ITS WALLS, not on the welds between them (geometry-2d loopOnWalls).
      const ring = window.DraftGeometry2D?.loopOnWalls?.(loop) || loop.points;
      rooms.push({ points: ring.map(p => ({ x: p.x, z: p.z })), flooring: { type: 'tile' }, wcTile: true });
    });
    shaped.forEach(ring => rooms.push({ points: ring, flooring: { type: 'tile' }, wcTile: true }));
    return rooms;
  }

  // WHICH SIDE THE TILE IS SQUARE TO. Movie, 20 Oct: "i noticed the
  // flooring in the washroom changed to not being straight after i rotated 90
  // degrees" -- "its lik 87". The grid used to take the loop's single longest
  // edge, and a loop's corners are WELDED wall ends: a wall stopping a few
  // inches short of its neighbour leaves one edge a hair off square, and a
  // hair longer than the true wall beside it. Which of two near-equal sides
  // won came down to the last digit, and the turn moved that digit.
  //
  // SO THE ROOM VOTES. Each edge's direction, folded to a quarter turn, is
  // scored by the length of every edge running the same way (within half a
  // degree): the four square sides of a bathroom out-vote the one crooked
  // weld however long it is. Of the winners the longest edge is the one the
  // tiler starts from, as before.
  const SQUARE_TOL = Math.PI / 360;
  function squareSideOf(pts) {
    const n = pts.length;
    const sides = pts.map((p, i) => {
      const q = pts[(i + 1) % n];
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      const quarter = Math.PI / 2;
      const a = ((Math.atan2(q.z - p.z, q.x - p.x) % quarter) + quarter) % quarter;
      return { i, len, a };
    });
    const apart = (a, b) => { const d = Math.abs(a - b) % (Math.PI / 2); return Math.min(d, Math.PI / 2 - d); };
    let best = null;
    sides.forEach(side => {
      const vote = sides.reduce((sum, other) => sum + (apart(side.a, other.a) <= SQUARE_TOL ? other.len : 0), 0);
      if (!best || vote > best.vote + 1e-6 || (Math.abs(vote - best.vote) <= 1e-6 && side.len > best.len)) {
        best = { ...side, vote };
      }
    });
    return best ? best.i : 0;
  }

  function drawWetFloors2D(ctx, toS, env) {
    const loops = wetRoomLoops(env.walls, env.fixtures, env.fixtureGeometry,
      env.roomLoops || window.DraftGeometry2D?.roomLoops);
    if (!loops.length) return;
    const a = toS({ x: 0, y: 0, z: 0 }), b = toS({ x: TILE_FT, y: 0, z: 0 });
    // The scale gate: joints closer than 4 px are a grey wash, not tile.
    if (Math.hypot(b.x - a.x, b.y - a.y) < 4) return;
    // A ROOM WHOSE TAG LAYS ITS OWN FLOORING is not tiled twice: the tag's
    // point is in the loop, and its shape says what the floor is.
    const own = (env.flooredAt || []).filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.z));
    loops.forEach(loop => {
      const pts = loop.points;
      if (own.some(p => pointInLoop(p, pts))) return;
      const k = squareSideOf(pts);
      const longest = Math.hypot(pts[(k + 1) % pts.length].x - pts[k].x, pts[(k + 1) % pts.length].z - pts[k].z);
      const o = pts[k], q = pts[(k + 1) % pts.length];
      const ux = (q.x - o.x) / longest, uz = (q.z - o.z) / longest;
      const vx = -uz, vz = ux;
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      pts.forEach(p => {
        const u = (p.x - o.x) * ux + (p.z - o.z) * uz, v = (p.x - o.x) * vx + (p.z - o.z) * vz;
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
      });
      const W = (u, v) => toS({ x: o.x + ux * u + vx * v, y: 0, z: o.z + uz * u + vz * v });
      // FROM THE FINISHED FACE, not the centreline: the first joint is a full
      // tile off the wall, as Movie's plans lay it. Half of each corner wall's
      // thickness, the room side of the corner.
      const halfOf = (p, r) => {
        const m = { x: (p.x + r.x) / 2, z: (p.z + r.z) / 2 };
        let best = null, bestD = Infinity;
        (env.walls || []).forEach(wall => {
          const d = pointSegDist(m, wall.start, wall.end);
          if (d < bestD) { bestD = d; best = wall; }
        });
        const frame = best && env.wallFrame ? env.wallFrame(best) : null;
        return frame ? frame.totalFt / 2 : 0;
      };
      const prev = pts[(k - 1 + pts.length) % pts.length];
      const uStart = halfOf(prev, o) * (u1 > -u0 ? 1 : -1);
      const vStart = halfOf(o, q) * (v1 > -v0 ? 1 : -1);
      ctx.save();
      ctx.beginPath();
      pts.forEach((p, i) => { const s = toS({ x: p.x, y: 0, z: p.z }); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); });
      ctx.closePath();
      ctx.clip();
      ctx.strokeStyle = env.tileColor;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let u = uStart + Math.ceil((u0 - uStart) / TILE_FT) * TILE_FT; u <= u1; u += TILE_FT) {
        const s = W(u, v0), e = W(u, v1); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y);
      }
      for (let v = vStart + Math.ceil((v0 - vStart) / TILE_FT) * TILE_FT; v <= v1; v += TILE_FT) {
        const s = W(u0, v), e = W(u1, v); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y);
      }
      ctx.stroke();
      ctx.restore();
    });
  }

  // ─── Chrome: what sits under and around the drawing ───────────────────────
  // Three painters with no geometry of their own — the scanned underlay, the
  // measuring grid, and the datum marker. They move first because they read
  // the least: between them the env is nine plain values, no model objects.

  // Underlays sit beneath everything drawn: over the grid, under geometry.
  // Only the active level's, and never on a print — a scan is a tracing aid,
  // not part of the drawing.
  function drawUnderlays2D(ctx, toS, env) {
    if (env.isPrinting) return;
    const underlays = env.underlays || [];
    if (!underlays.length || !env.activeLevel) return;
    for (const underlay of underlays) {
      if (underlay.levelId !== env.activeLevel.id) continue;
      const image = env.imageFor(underlay.id);
      if (!image) continue;
      if (image.dxf) { drawDxfUnderlay(ctx, toS, underlay, image, env); continue; }
      const halfW = underlay.widthFt / 2, halfH = underlay.heightFt / 2;
      const a = toS({ x: underlay.x - halfW, y: 0, z: underlay.z - halfH });
      const b = toS({ x: underlay.x + halfW, y: 0, z: underlay.z + halfH });
      const width = Math.abs(b.x - a.x), height = Math.abs(b.y - a.y);
      if (width < 1 || height < 1) continue;
      // TURNED WITH THE HOUSE: `turn` quarter turns clockwise, and on an odd
      // one the footprint's sides were swapped, so the picture itself is drawn
      // the other way round inside it.
      const turn = ((Number(underlay.turn) || 0) % 4 + 4) % 4;
      const [w, h] = turn % 2 ? [height, width] : [width, height];
      ctx.save();
      ctx.globalAlpha = underlay.opacity;
      if (!turn) {
        ctx.drawImage(image, Math.min(a.x, b.x), Math.min(a.y, b.y), width, height);
      } else {
        ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
        ctx.rotate(turn * Math.PI / 2);
        ctx.drawImage(image, -w / 2, -h / 2, w, h);
      }
      ctx.restore();
    }
  }

  // A DXF UNDER THE PLAN: the file's own lines, drawn as lines at whatever
  // zoom -- never a picture of them -- in the colours the file gives them,
  // with the file's colour 7 ("white on black, black on white") in the
  // page's own ink. Placed the way a picture is: centred at x, z, the
  // file's top at the top, turned with the house, `unitFt` feet to a file
  // unit. The layers the drafter switched off (`hiddenLayers`) are skipped,
  // and so is anything off the screen or too small to see.
  const DXF_UNIT_FT = { in: 1 / 12, ft: 1, mm: 1 / 304.8, cm: 1 / 30.48, m: 1 / 0.3048 };
  function drawDxfUnderlay(ctx, toS, underlay, geo, env) {
    const unitFt = DXF_UNIT_FT[underlay.dxfUnits] || DXF_UNIT_FT.in;
    const c = toS({ x: underlay.x, y: 0, z: underlay.z });
    const e = toS({ x: underlay.x + 1, y: 0, z: underlay.z });
    const pxPerUnit = Math.hypot(e.x - c.x, e.y - c.y) * unitFt;
    if (!(pxPerUnit > 0)) return;
    const b = geo.bounds;
    const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
    const turn = ((Number(underlay.turn) || 0) % 4 + 4) % 4;
    const hidden = new Set(underlay.hiddenLayers || []);
    const ink = env.dxfInk || '#888888';
    ctx.save();
    ctx.globalAlpha = underlay.opacity;
    ctx.translate(c.x, c.y);
    if (turn) ctx.rotate((turn * Math.PI) / 2);
    ctx.lineWidth = 1;
    ctx.lineJoin = 'round';
    const X = x => (x - cx) * pxPerUnit, Y = y => -(y - cy) * pxPerUnit;
    // THE SCREEN'S OWN BOX, carried back into the file's units through the
    // canvas's whole transform -- device pixels, the page's scale, this
    // translate and turn alike -- so a piece off the screen is never drawn.
    // A context with no transform to read draws everything.
    let view = null;
    const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
    if (t && typeof t.inverse === 'function' && ctx.canvas) {
      const inv = t.inverse();
      const W = ctx.canvas.width, Hh = ctx.canvas.height;
      const xs = [], ys = [];
      [[0, 0], [W, 0], [0, Hh], [W, Hh]].forEach(([dx, dy]) => {
        const lx = inv.a * dx + inv.c * dy + inv.e, ly = inv.b * dx + inv.d * dy + inv.f;
        xs.push(lx / pxPerUnit + cx); ys.push(-ly / pxPerUnit + cy);
      });
      view = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    }
    const onScreen = box => !view
      || (box[2] >= view[0] && box[0] <= view[2] && box[3] >= view[1] && box[1] <= view[3]);
    // One stroke per colour, so a file of ten thousand lines is a handful of
    // strokes rather than ten thousand.
    const byColor = new Map();
    geo.paths.forEach(p => {
      if (hidden.has(p.layer) || !onScreen(p.box)) return;
      if ((p.box[2] - p.box[0]) * pxPerUnit < 0.3 && (p.box[3] - p.box[1]) * pxPerUnit < 0.3) return;
      const color = p.color || ink;
      if (!byColor.has(color)) byColor.set(color, []);
      byColor.get(color).push(p);
    });
    byColor.forEach((list, color) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      list.forEach(p => {
        ctx.moveTo(X(p.pts[0]), Y(p.pts[1]));
        for (let i = 2; i < p.pts.length; i += 2) ctx.lineTo(X(p.pts[i]), Y(p.pts[i + 1]));
        if (p.closed) ctx.closePath();
      });
      ctx.stroke();
    });
    // Text too small to read is not drawn at all.
    geo.texts.forEach(t => {
      const px = t.h * pxPerUnit;
      if (hidden.has(t.layer) || px < 4) return;
      ctx.save();
      ctx.translate(X(t.x), Y(t.y));
      if (t.rot) ctx.rotate(-t.rot);
      ctx.fillStyle = t.color || ink;
      ctx.font = `${px.toFixed(1)}px 'Barlow Condensed', system-ui, sans-serif`;
      ctx.textAlign = t.align;
      ctx.textBaseline = t.baseline;
      // Lines go down the page from the first; a block anchored at its
      // middle or bottom moves up by the lines below its first.
      const step = px * 1.25;
      const lift = t.baseline === 'bottom' ? (t.lines.length - 1) * step
        : t.baseline === 'middle' ? ((t.lines.length - 1) * step) / 2 : 0;
      t.lines.forEach((line, i) => ctx.fillText(line, 0, i * step - lift));
      ctx.restore();
    });
    ctx.restore();
  }

  // No datum, no grid: an untouched model space has nothing to measure from,
  // and a grid drawn from the world's 0,0 would be measuring from a point
  // that means nothing to this drawing. The look is unchanged once there is
  // one — only what it counts from moves.
  //
  // Top view only; the caller decides that and passes no datum otherwise.
  function drawGrid2D(ctx, w, h, env) {
    const datum = env.datum;
    if (!datum) return;
    const halfH = env.halfH;
    const halfW = halfH * (w / h);
    const camX = env.camX || 0;
    const camZ = env.camZ || 0;

    // World → screen (top-down ortho, up=(0,0,-1) so +Z = down on screen)
    const sx = wx => (wx - camX + halfW) / (2 * halfW) * w;
    const sy = wz => (wz - camZ + halfH) / (2 * halfH) * h;

    const drawGridLines = (unit, color, lineWidth) => {
      ctx.beginPath();
      ctx.strokeStyle = color; ctx.lineWidth = lineWidth;
      const x0 = datum.x + Math.ceil((camX - halfW - datum.x) / unit) * unit;
      const z0 = datum.z + Math.ceil((camZ - halfH - datum.z) / unit) * unit;
      for (let x = x0; x <= camX + halfW + unit; x += unit) {
        ctx.moveTo(sx(x), 0); ctx.lineTo(sx(x), h);
      }
      for (let z = z0; z <= camZ + halfH + unit; z += unit) {
        ctx.moveTo(0, sy(z)); ctx.lineTo(w, sy(z));
      }
      ctx.stroke();
    };

    // Colour comes from the caller, like drawShape2D's env.shapeColor two
    // functions above. The greys were hardcoded here before the move; leaving
    // them hardcoded would have baked page styling into the shared module and
    // cost another pass through this file when the grid is skinned.
    const zoomed = halfH < 50;
    if (zoomed) drawGridLines(1,   env.gridFine,   0.5);  // 1ft fine
    drawGridLines(10,  env.gridMajor,  0.5);               // 10ft major / fine
    if (!zoomed) drawGridLines(100, env.gridCoarse, 0.75); // 100ft when zoomed out
  }

  // The datum is the drawing's, not the world's, so the target stands on the
  // first node placed rather than on 0,0 — and on nothing at all before one
  // exists. It moves to the SITE level when that plan can draw the house
  // (board NEW-5 part 3); until then it stays visible here, because the
  // origin still has hold of the cursor and an unseen snap target is worse
  // than a marker sitting on a node the drafter placed themselves.
  //
  // The point goes to toS as a plain object rather than a THREE.Vector3: toS
  // reads x / y || 0 / z off whatever it is given and builds its own vector,
  // so the two are identical and the painter carries no THREE dependency.
  function drawOrigin2D(ctx, toS, env) {
    const datum = env.datum;
    if (!datum) return;
    const o = toS({ x: datum.x, y: env.elev || 0, z: datum.z });
    ctx.save();
    // The marker's green was hardcoded here, which made it the one painter a
    // skinned page could not re-colour. Measured on the skins, that literal
    // scores 2.94 over the night floor wash -- under the 3.0 non-text floor,
    // and a datum is the drafter's FIRST CLICK, so it lands on the building
    // far more often than on bare page.
    //
    // The fallback is not a placeholder hiding a gap: MODEL.dc.html passes no
    // colours at all (it has no skins and its ground is always light), so the
    // fallback IS that page's datum colour, and it is kept equal to the DAY
    // skin's value for exactly that reason.
    //
    // WHICH MEANS IT MOVES WHEN THE DAY VALUE MOVES. Movie, 17 Sep: the green
    // target goes gold. Left at #557a46 this would have turned the datum gold
    // on MODEL.html and left it green on the other board -- one mark, two
    // colours, which is the drift the shared painter exists to prevent. If
    // palette.js's day draw-origin changes again, this changes with it.
    ctx.strokeStyle = (env.colors && env.colors.origin) || '#966b0b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(o.x, o.y, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(o.x - 12, o.y); ctx.lineTo(o.x + 12, o.y);
    ctx.moveTo(o.x, o.y - 12); ctx.lineTo(o.x, o.y + 12);
    ctx.stroke();
    ctx.restore();
  }


  // ─── The stair in plan ────────────────────────────────────────────────────
  // Stringers, tread lines, handrail bars, the landing square with its winder
  // fan, the U gap, and the downhill walk-line arrow with its DN label.
  //
  // Everything about the stair's geometry arrives already computed:
  // env.layoutFor gives the riser/tread layout and env.partsFor turns that
  // into runs, rails, landing, gap and walk line. This paints those parts; it
  // does not work out where they go.
  // A stair under the floor being drawn, at the weight the storey below's
  // ghost takes (layout-plan GHOST_BELOW_ALPHA is 0.3; a stair is finer).
  const STAIR_BELOW_ALPHA = 0.45;

  // A screen segment cut to a polygon: the pieces inside it, or with
  // `invert` the pieces outside. Crossings with every edge split the
  // segment; each piece is kept by where its midpoint falls.
  function clipSegToRegion2D(ax, ay, bx, by, poly, invert) {
    const dx = bx - ax, dy = by - ay;
    const ts = [0, 1];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const ex = q.x - p.x, ey = q.y - p.y;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((p.x - ax) * ey - (p.y - ay) * ex) / den;
      const s = ((p.x - ax) * dy - (p.y - ay) * dx) / den;
      if (t > 0 && t < 1 && s >= 0 && s <= 1) ts.push(t);
    }
    ts.sort((m, n) => m - n);
    const inside = (x, y) => {
      let hit = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j];
        if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) hit = !hit;
      }
      return hit;
    };
    const out = [];
    for (let i = 0; i + 1 < ts.length; i++) {
      const t0 = ts[i], t1 = ts[i + 1];
      if (t1 - t0 < 1e-9) continue;
      const tm = (t0 + t1) / 2;
      if (inside(ax + dx * tm, ay + dy * tm) === !!invert) continue;
      const p = { x: ax + dx * t0, y: ay + dy * t0 }, q = { x: ax + dx * t1, y: ay + dy * t1 };
      const prev = out[out.length - 1];
      if (prev && Math.abs(prev[1].x - p.x) < 1e-9 && Math.abs(prev[1].y - p.y) < 1e-9) prev[1] = q;
      else out.push([p, q]);
    }
    return out;
  }

  // A screen segment cut to what a floor over it leaves seen (jb, 1 Dec
  // 2026; stair-geometry stairCoversOn): the pieces off every `floors` ring,
  // or in a `holes` ring. A piece on an opening's edge -- a stringer drawn
  // right along the well -- counts as in the opening, so it stays.
  const COVER_EDGE_PX = 0.75;
  function pointInRing2D(ring, x, y) {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
  }
  function nearRingEdge2D(ring, x, y, tol) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
      const t = L2 > 1e-12 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L2)) : 0;
      if (Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t)) <= tol) return true;
    }
    return false;
  }
  function coverSeen2D(cover, x, y) {
    if (!cover) return true;
    if (cover.holes.some(ring => pointInRing2D(ring, x, y) || nearRingEdge2D(ring, x, y, COVER_EDGE_PX))) return true;
    return !cover.floors.some(ring => pointInRing2D(ring, x, y));
  }
  function clipSegToCover2D(ax, ay, bx, by, cover) {
    if (!cover) return [[{ x: ax, y: ay }, { x: bx, y: by }]];
    const dx = bx - ax, dy = by - ay;
    const ts = [0, 1];
    [...cover.floors, ...cover.holes].forEach(ring => {
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i], q = ring[(i + 1) % ring.length];
        const ex = q.x - p.x, ey = q.y - p.y;
        const den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-12) continue;
        const t = ((p.x - ax) * ey - (p.y - ay) * ex) / den;
        const u = ((p.x - ax) * dy - (p.y - ay) * dx) / den;
        if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
      }
    });
    ts.sort((m, n) => m - n);
    const out = [];
    for (let i = 0; i + 1 < ts.length; i++) {
      const t0 = ts[i], t1 = ts[i + 1];
      if (t1 - t0 < 1e-9) continue;
      const tm = (t0 + t1) / 2;
      if (!coverSeen2D(cover, ax + dx * tm, ay + dy * tm)) continue;
      const p = { x: ax + dx * t0, y: ay + dy * t0 }, q = { x: ax + dx * t1, y: ay + dy * t1 };
      const prev = out[out.length - 1];
      if (prev && Math.abs(prev[1].x - p.x) < 1e-9 && Math.abs(prev[1].y - p.y) < 1e-9) prev[1] = q;
      else out.push([p, q]);
    }
    return out;
  }

  // The walk line cut back from its labelled end -- the top for DN, the foot
  // for UP -- so the word sits clear of it. Only the end segment is cut, and
  // only when it is long enough to keep some of itself; a short one is left.
  function trimWalkEnd2D(walk, fromFoot, px) {
    if (!(px > 0) || walk.length < 2) return walk;
    const out = walk.slice();
    const i = fromFoot ? out.length - 1 : 0;
    const j = fromFoot ? out.length - 2 : 1;
    const p = out[i], q = out[j];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    if (len <= px + 4) return walk;
    const t = px / len;
    out[i] = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    return out;
  }

  function drawStairs2D(ctx, toS, env) {
    const std = env.layer;
    if (!std.visible || (env.isPrinting && !std.printable)) return;
    const stairs = env.stairs;
    if (!stairs.length) return;
    const font = `600 ${9 * textInkOf(env)}px 'Barlow Condensed', system-ui, sans-serif`;
    const elev = env.elev || 0;
    const origin = toS({ x: 0, y: elev, z: 0 });
    const unit = toS({ x: 1, y: elev, z: 0 });
    const pxPerFt = Math.max(0.001, Math.hypot(unit.x - origin.x, unit.y - origin.y));
    stairs.forEach(stair => {
      const layout = env.layoutFor(stair);
      const parts = env.partsFor(stair, layout);
      const y = stair.start.y || 0;
      const pt = p => toS({ x: p.x, y, z: p.z });
      const half = Math.max(2, (stair.widthFt / 2) * pxPerFt);
      // HOW THIS FLOOR SHOWS THE STAIR (Movie, 16 Oct; stair-geometry
      // stairRoleOn): 'own' goes DN from here, 'lands' comes UP to here,
      // 'below' is a stair entirely under this floor -- drawn lighter, with
      // no walk line and no tag, which belong to the floors it serves.
      const role = typeof env.roleFor === 'function' ? (env.roleFor(stair) || 'own') : 'own';
      // THE BREAK (jb, 16 Nov 2026; stair-geometry stairBreaksOn): a flight
      // DN stacked under a flight UP shows only its top to the Z, the one UP
      // only its foot from it. Clipped here, line by line, rather than with
      // a canvas clip -- the DXF and PDF writers clip to a box at most.
      const brk = typeof env.breakFor === 'function' ? env.breakFor(stair) : null;
      const region = brk ? brk.region.map(pt) : null;
      // THE FLOOR OVER IT (jb, 1 Dec 2026; stair-geometry stairCoversOn):
      // what lies under this level's floor, off its openings, is hidden.
      const coverW = typeof env.coverFor === 'function' ? env.coverFor(stair) : null;
      const cover = coverW ? {
        floors: coverW.floors.map(ring => ring.map(pt)),
        holes: coverW.holes.map(ring => ring.map(pt)),
      } : null;
      const line = (ax, ay, bx, by) => {
        const pieces = region
          ? clipSegToRegion2D(ax, ay, bx, by, region, brk.invert)
          : [[{ x: ax, y: ay }, { x: bx, y: by }]];
        pieces.forEach(([p0, q0]) => {
          clipSegToCover2D(p0.x, p0.y, q0.x, q0.y, cover).forEach(([p, q]) => {
            // A crumb left at the floor's edge is not a line.
            if (cover && Math.hypot(q.x - p.x, q.y - p.y) < 1.5) return;
            ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
          });
        });
      };
      const path = (points, closed) => {
        const n = points.length;
        for (let i = 0; i + 1 < n + (closed ? 1 : 0); i++) {
          const p = points[i], q = points[(i + 1) % n];
          line(p.x, p.y, q.x, q.y);
        }
      };
      ctx.save();
      if (role === 'below') ctx.globalAlpha *= STAIR_BELOW_ALPHA;
      ctx.strokeStyle = env.stairColor;
      ctx.fillStyle = env.stairColor;
      // A U's MIDDLE FLIGHT, between its two landings, draws as a run of its
      // own -- as wide as the landing it crosses.
      [...parts.runs, ...(parts.middle ? [parts.middle] : [])].forEach(run => {
        const half = Math.max(2, ((Number(run.widthFt) || stair.widthFt) / 2) * pxPerFt);
        const a = pt(run.start);
        const b = pt({ x: run.start.x + run.dir.x * run.lenFt, z: run.start.z + run.dir.z * run.lenFt });
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 1) return;
        const ux = dx / len, uy = dy / len;
        const px = -uy, py = ux; // right side walking down, in screen space
        ctx.lineWidth = 1.5;
        // Stringers
        ctx.beginPath();
        line(a.x - px * half, a.y - py * half, b.x - px * half, b.y - py * half);
        line(a.x + px * half, a.y + py * half, b.x + px * half, b.y + py * half);
        ctx.stroke();
        // Tread lines at every run increment, top nosing included
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i <= run.treads; i++) {
          const t = (i * (layout.treadRunIn || env.treadRunIn) / 12) * pxPerFt;
          const cx = a.x + ux * t, cy = a.y + uy * t;
          line(cx - px * half, cy - py * half, cx + px * half, cy + py * half);
        }
        ctx.stroke();
      });
      // NO HANDRAIL ON THE PLAN (jb, 21 Dec 2026): "take the RAIL off the
      // floor plan (but leave it on the sections) it kindof is confusing on
      // the floor plan". The bars are still worked out (stair-geometry
      // parts.rails, stairPlanWallFit) for the sections, which draw them;
      // the plan paints none. `fit` stays for the landing outlines below:
      // A LANDING THAT RUNS TO THE WALL (jb, 4 Dec 2026) has no floor line
      // along the wall, and the edges meeting the wall run on to its face.
      const fit = typeof env.wallFitFor === 'function' ? env.wallFitFor(stair, parts) : null;
      // Landing square, with winder division lines fanning from the inside
      // corner when the landing converts to 2 or 3 winders.
      // A U's TWO landings (jb, 14 Nov 2026) draw square by square, so the
      // line where they meet is on the plan -- a riser when they part.
      const landings = parts.landings && parts.landings.length ? parts.landings
        : parts.landing ? [parts.landing] : [];
      landings.forEach((landing, k) => {
        // On the floor it lands on (the basement under TIMBER's entry) the
        // sides run on across the wall to its outside edge (jb, 21 Dec 2026).
        const outlines = fit && (role === 'lands' && fit.outlinesOut ? fit.outlinesOut : fit.outlines);
        const outline = outlines ? outlines[k] : null;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (outline) outline.forEach(([a, b]) => path([pt(a), pt(b)], false));
        else path(landing.poly.map(pt), true);
        ctx.stroke();
        ctx.lineWidth = 1;
        (landing.winderLines || []).forEach(wl => {
          const a = pt(wl[0]), b = pt(wl[1]);
          ctx.beginPath(); line(a.x, a.y, b.x, b.y); ctx.stroke();
        });
      });
      // The U gap line: the rail or wall the 4.5" between the runs is for.
      if (parts.gap && !(brk && brk.hideGap)) {
        const a = pt(parts.gap[0]), b = pt(parts.gap[1]);
        ctx.lineWidth = 2.5;
        ctx.beginPath(); line(a.x, a.y, b.x, b.y); ctx.stroke();
      }
      // The Z itself, once for the pair.
      if (brk && brk.drawLine && role !== 'below') {
        const z = brk.line.map(pt);
        ctx.lineWidth = 1;
        ctx.beginPath();
        z.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      }
      // A STAIR UNDER THIS FLOOR CARRIES NO WALK LINE AND NO TAG.
      if (role === 'below') { ctx.restore(); return; }
      // Walk-line arrow and a bare DN or UP -- downhill on the floor the
      // stair leaves, and UP, the arrow turned round, on the floor it lands
      // on.
      //
      // JUST THE WORD (jb, 25 Nov 2026: "don't show the text number and
      // heights dimension, they can get that on the stair section. just show
      // DN in the middle at the top of the stairs, or UP in the middle at the
      // bottom of the stairs ... centered within the stair width, parallel
      // to the tread"). The walk line stops short of the word so the two
      // never cross.
      //
      // ON THE FLOOR ITSELF (jb, 21 Dec 2026: "move the DN to the very top
      // tread (the floor level tread)" ... "move the UP to the main floor
      // level (before the first step)", the basement's UP too). The floor a
      // stair leaves is its top tread, so DN stands on it half a tread back
      // from the top nosing, and UP on the floor half a tread out from the
      // foot. Each flight's width figure keeps the tread next to the word:
      // the first tread down at a top, the last one at a foot.
      const up = role === 'lands';
      const tag = (() => {
        const runs = parts.runs || [];
        // DN off the top of the stair: the top flight's start is the floor's
        // nosing even when that flight has no tread (jb, 1 Dec 2026: UPPER
        // 1); failing a top flight, the first flight down that has one.
        const run = up ? runs[runs.length - 1]
          : (runs[0] && runs[0].start && runs[0].dir ? runs[0]
            : [parts.middle, runs[1]].find(r => r && r.lenFt > 0));
        if (!run || !run.start || !run.dir || (up && !(run.lenFt > 0))) return null;
        const step = (layout.treadRunIn || env.treadRunIn || 10) / 12;
        // Along the flight from its top, in feet: half a tread back up onto
        // the floor, or half a tread past the foot, out on the floor.
        const along = up ? run.lenFt + step / 2 : -step / 2;
        const c = { x: run.start.x + run.dir.x * along, z: run.start.z + run.dir.z * along };
        const w = (Number(run.widthFt) || stair.widthFt || 3) / 2;
        const side = { x: -run.dir.z * w, z: run.dir.x * w };
        // The walk line stops short of the width figure's tread, next to
        // the word.
        return {
          a: pt({ x: c.x - side.x, z: c.z - side.z }),
          b: pt({ x: c.x + side.x, z: c.z + side.z }),
          clearPx: step * pxPerFt,
        };
      })();
      const showTag = !!tag && (!env.isPrinting || std.printable);
      let walk = (brk && brk.walk && brk.walk.length >= 2 ? brk.walk : parts.walk).map(pt);
      if (showTag) walk = trimWalkEnd2D(walk, up, tag.clearPx);
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (cover) {
        // Under the floor the walk line goes too.
        for (let i = 0; i + 1 < walk.length; i++) {
          clipSegToCover2D(walk[i].x, walk[i].y, walk[i + 1].x, walk[i + 1].y, cover).forEach(([p, q]) => {
            ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
          });
        }
      } else {
        walk.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      }
      ctx.stroke();
      const wa = up ? walk[1] : walk[walk.length - 2];
      const wb = up ? walk[0] : walk[walk.length - 1];
      const wd = Math.hypot(wb.x - wa.x, wb.y - wa.y) || 1;
      const wux = (wb.x - wa.x) / wd, wuy = (wb.y - wa.y) / wd;
      const wpx = -wuy, wpy = wux;
      // The arrowhead only where its point is seen.
      if (coverSeen2D(cover, wb.x, wb.y)) {
        ctx.beginPath();
        ctx.moveTo(wb.x - wux * 8 - wpx * 4, wb.y - wuy * 8 - wpy * 4); ctx.lineTo(wb.x, wb.y);
        ctx.lineTo(wb.x - wux * 8 + wpx * 4, wb.y - wuy * 8 + wpy * 4);
        ctx.stroke();
      }
      // The word stands on this floor, off the stair, so the floor's cover
      // never hides it.
      if (showTag) {
        labelAlongLine2D(ctx, tag.a, tag.b, up ? 'UP' : 'DN', { font, offset: 0 });
      }
      ctx.restore();
    });
  }


  // ─── A stair's width on each flight ───────────────────────────────────────
  // (Movie, 25 Oct: "add a STAIR WIDTH mark (36 / 42 / etc at the top of the
  // stairs on the 2nd tread ... with the bottom of text positioned over the
  // 1st nosing"; jb, 1 Dec 2026: on the way UP too, beside UP and on the first
  // step of each flight after a turn; jb, 4 Dec 2026: "show the widths on each
  // stair (flight)", on the CONSTRUCTION LAYOUT sheets as on MODEL.)
  //
  // The figure is the flight's own drawn width in inches, centred across the
  // flight in one tread, its foot on that tread's nosing and upright to the
  // flight. Going DN: the first tread down of every flight with a tread. A
  // stair landing here (UP): the last tread at its foot, UP standing on the
  // floor past it, and the first step up of each flight above it. A broken
  // UP stair's top, past the Z, is not drawn, so it gets no figure; nor does
  // a tread the Z or the floor over it hides. Returns what it drew, in screen space, for MODEL's double-click.
  //
  // env: shown [{ stair, role }], layoutFor, partsFor, treadRunIn, stairColor,
  //      breakFor, coverFor, paperColor (the plate under the figure).
  function drawStairWidthMarks2D(ctx, toS, env) {
    const marks = [];
    const shown = (env.shown || []).filter(entry => entry && entry.stair && entry.role !== 'below');
    if (!shown.length) return marks;
    const color = env.stairColor || '#5d4a8a';
    shown.forEach(({ stair, role }) => {
      const layout = env.layoutFor(stair);
      // The stair's own run: PRIVATE and PUBLIC differ (jb, 26 Dec 2026).
      const step = (Number(layout && layout.treadRunIn) || Number(env.treadRunIn) || 10) / 12;
      const parts = env.partsFor(stair, layout);
      const runs = (parts && parts.runs) || [];
      if (!runs.length) return;
      const y = stair.start && stair.start.y ? stair.start.y : 0;
      const pt = p => toS({ x: p.x, y, z: p.z });
      const brk = typeof env.breakFor === 'function' ? env.breakFor(stair) : null;
      const region = brk && brk.region ? brk.region.map(pt) : null;
      const coverW = typeof env.coverFor === 'function' ? env.coverFor(stair) : null;
      const cover = coverW ? {
        floors: coverW.floors.map(ring => ring.map(pt)),
        holes: coverW.holes.map(ring => ring.map(pt)),
      } : null;
      // One figure in the tread from `from` to `to` feet down `run`, its
      // foot on the nosing at `to`.
      const mark = (run, from, to, leg, plate = true) => {
        const a = pt({ x: run.start.x + run.dir.x * from, z: run.start.z + run.dir.z * from });
        const b = pt({ x: run.start.x + run.dir.x * to, z: run.start.z + run.dir.z * to });
        const dsx = b.x - a.x, dsy = b.y - a.y;
        const len = Math.hypot(dsx, dsy);
        if (len < 4) return;
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        // NOT ON THE PART A Z CUTS AWAY.
        if (region && clipSegToRegion2D(mid.x - 0.5, mid.y, mid.x + 0.5, mid.y, region, brk.invert).length === 0) return;
        const ux = dsx / len, uy = dsy / len;
        // UP FOR THE TEXT IS BACK UP THE FLIGHT, so its foot rests on the
        // nosing; turned over to stay readable, it hangs from the nosing.
        let angle = Math.atan2(-ux, uy);
        let baseline = 'alphabetic';
        if (Math.abs(angle) > Math.PI / 2 + 1e-6) { angle += angle > 0 ? -Math.PI : Math.PI; baseline = 'top'; }
        const widthIn = Math.round((Number(run.widthFt) || Number(stair.widthFt) || 3) * 12);
        const text = String(widthIn);
        const px = Math.max(7, Math.min(16, len * 0.7));
        const at = { x: b.x - ux, y: b.y - uy };
        ctx.save();
        ctx.font = `600 ${px}px 'Barlow Condensed', system-ui, sans-serif`;
        const w = ctx.measureText(text).width;
        ctx.restore();
        // NOR ANY OF IT UNDER THE FLOOR OVER IT: the figure's four corners
        // all in the opening.
        if (cover) {
          const cap = px * 0.74;
          const cos = Math.cos(angle), sin = Math.sin(angle);
          const ys = baseline === 'top' ? [0, cap] : [-cap, 0];
          const seen = [-w / 2, w / 2].every(tx => ys.every(ty => coverSeen2D(cover,
            at.x + tx * cos - ty * sin, at.y + tx * sin + ty * cos)));
          if (!seen) return;
        }
        ctx.save();
        ctx.translate(at.x, at.y);
        ctx.rotate(angle);
        ctx.font = `600 ${px}px 'Barlow Condensed', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = baseline;
        // THE WALK LINE STOPS FOR IT: a flight's middle is where the walk
        // runs, so the figure sits on a plate of the paper's colour -- its
        // own height only, leaving the nosing it rests on.
        if (plate && env.paperColor) {
          const cap = px * 0.74;
          ctx.fillStyle = env.paperColor;
          ctx.fillRect(-w / 2 - 2, baseline === 'top' ? 0.5 : -cap, w + 4, cap - 0.5);
        }
        ctx.fillStyle = color;
        ctx.fillText(text, 0, 0);
        ctx.restore();
        marks.push({ stair, x: mid.x, y: mid.y, w: w + 6, h: len, angle, leg, widthIn });
      };
      const hasTread = run => run && run.lenFt >= step - 1e-6;
      if (role === 'lands') {
        // THE WAY UP: beside UP at the foot, then the first step up of each
        // flight above, in the order they are climbed.
        const foot = runs[runs.length - 1];
        const footLeg = parts.shape === 'U' ? 2 : parts.shape === 'L' ? 1 : 0;
        // In the last tread, UP being on the floor past it (jb, 21 Dec
        // 2026); the walk line already stops short of it, so no plate.
        if (hasTread(foot)) mark(foot, foot.lenFt - step, foot.lenFt, footLeg, false);
        const above = [...(parts.middle ? [[parts.middle, 1]] : []), ...runs.slice(0, -1).reverse().map(r => [r, 0])];
        above.forEach(([run, leg]) => { if (hasTread(run)) mark(run, run.lenFt - step, run.lenFt, leg); });
        return;
      }
      // THE WAY DOWN: the first tread of every flight, top to bottom.
      const flights = [[runs[0], 0], ...(parts.middle ? [[parts.middle, 1]] : []),
        ...runs.slice(1).map(r => [r, parts.shape === 'U' ? 2 : 1])];
      // The first one shares DN's flight, where the walk line stops short.
      flights.filter(([run]) => hasTread(run)).forEach(([run, leg], i) => mark(run, 0, step, leg, i > 0));
    });
    return marks;
  }

  // THE DECK HATCH: thin 45 degree lines one foot apart on the drawing
  // (doubled until they sit at least 5 px apart, so a zoomed-out plan does not
  // go grey), in the floor's edge ink at low strength, clipped to the deck
  // with its holes. Called with the deck's outline as the current path; it
  // leaves that path in place for the edge stroke that follows.
  function drawDeckHatch2D(ctx, toS, screenPoints, env) {
    const o = toS({ x: 0, y: 0, z: 0 }), e = toS({ x: 1, y: 0, z: 0 });
    const pxPerFt = Math.hypot(e.x - o.x, e.y - o.y);
    const xs = screenPoints.map(p => p.x), ys = screenPoints.map(p => p.y);
    deckHatch2D(ctx, { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) },
      pxPerFt, env.colors.stroke);
  }

  // THE DECK HATCH ITSELF, one rule for the plan and the section (jb, 12 Dec
  // 2026: "can you make the deck fill on the sections match the fill from the
  // plan"). Clipped to the path the caller has just laid (even-odd, so holes
  // stay bare), over the screen box given: 45 degree lines 1 ft apart,
  // doubled until at least 5 px, in the stroke colour at 35%.
  function deckHatch2D(ctx, box, pxPerFt, color) {
    if (!(pxPerFt > 0)) return;
    let gap = pxPerFt;
    while (gap < 5) gap *= 2;
    const { minX, maxX, minY, maxY } = box;
    ctx.save();
    ctx.clip('evenodd');
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = Math.max(0.5, Math.min(1, pxPerFt / 40));
    ctx.setLineDash([]);
    const hatch = new (typeof Path2D !== 'undefined' ? Path2D : Object)();
    const usePath = typeof hatch.moveTo === 'function';
    if (!usePath) ctx.beginPath();
    const target = usePath ? hatch : ctx;
    // Lines x - y = c, stepped along c from the box's low corner to its high.
    const start = Math.floor((minX - maxY) / gap) * gap;
    for (let c = start; c <= maxX - minY + gap; c += gap) {
      target.moveTo(c + minY, minY);
      target.lineTo(c + maxY, maxY);
    }
    if (usePath) ctx.stroke(hatch); else ctx.stroke();
    ctx.restore();
  }

  // ─── The floor slab in plan ───────────────────────────────────────────────
  // Outline, fill, corner handles, and — for a garage slab — the dashed
  // thickened-edge ring and the pour/slope note. Openings cut from the floor
  // are holes in the fill, drawn even-odd rather than subtracted, so a hole
  // reads as a hole at any zoom.
  //
  // Three modes share one path: a reference floor (another level shown
  // faintly beneath), a preview while drawing, and the committed slab.
  function drawFloor2D(ctx, toS, floor, options = {}, env) {
    const points = floor?.points || [];
    if (points.length < 2) return;
    const { preview = false, referenceColor = null, selected = false } = options;
    const screenPoints = points.map(toS);
    // Openings cut from this floor render as holes in the fill (even-odd).
    const holes = floor?.id
      ? env.surfaceOpeningsFor('floor', floor.id).map(opening => opening.points.map(toS))
      : [];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(screenPoints[0].x, screenPoints[0].y);
    // A FLOOR'S EDGE MAY BE AN ARC TOO (jb, 11 Nov: "should FLOOR get the
    // arcs too? yes"), by the same corner `bulge` a shape's takes.
    const G = typeof window !== 'undefined' ? window.DraftGeometry2D : null;
    if (G && G.loopHasArcs && G.loopHasArcs(points)) {
      const count = points.length >= 3 ? points.length : points.length - 1;
      for (let index = 0; index < count; index += 1) {
        traceSegTo2D(ctx, toS, G.loopSegment(points, index), env, screenPoints[(index + 1) % points.length]);
      }
    } else {
      screenPoints.slice(1).forEach(point => ctx.lineTo(point.x, point.y));
    }

    if (referenceColor) {
      if (points.length >= 3) {
        ctx.closePath();
        holes.forEach(hole => {
          ctx.moveTo(hole[0].x, hole[0].y);
          hole.slice(1).forEach(point => ctx.lineTo(point.x, point.y));
          ctx.closePath();
        });
        ctx.fillStyle = referenceColor.replace(/[\d.]+\)$/, '0.08)');
        ctx.fill('evenodd');
      }
      ctx.strokeStyle = referenceColor;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    // A DECK IS NOT THE HOUSE'S FLOOR (jb, 11 Dec 2026: "for the DECK
    // floors can we not show the inner shading or maybe just show some diag
    // hatch but really light so we can distinguish easy between the floor
    // and decks"). The house floor keeps its wash; a deck gets no wash, only
    // a faint 45 degree hatch (env.deckLook 'hatch', the default) or nothing
    // at all ('none'). Whether a floor is a deck is the caller's to say
    // (env.isDeck, geometry-2d's deckFloors rule), since only it has the walls.
    const deck = !preview && points.length >= 3 && typeof env.isDeck === 'function' && env.isDeck(floor);
    if (points.length >= 3) {
      ctx.closePath();
      holes.forEach(hole => {
        ctx.moveTo(hole[0].x, hole[0].y);
        hole.slice(1).forEach(point => ctx.lineTo(point.x, point.y));
        ctx.closePath();
      });
      if (!deck) {
        ctx.fillStyle = preview ? env.colors.fillPreview : env.colors.fill;
        ctx.fill('evenodd');
      } else if (env.deckLook !== 'none') {
        drawDeckHatch2D(ctx, toS, screenPoints, env);
      }
    }
    ctx.strokeStyle = selected ? env.colors.selected : (preview ? env.colors.strokePreview : env.colors.stroke);
    ctx.lineWidth = selected ? 3 : 1.5;
    if (preview) ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    // THE CORNER GRIPS ARE THE EDITOR'S; a printed sheet says cornerMarks: false.
    if (!preview && env.cornerMarks !== false) {
      ctx.fillStyle = selected ? env.colors.selected : env.colors.stroke;
      screenPoints.forEach(point => ctx.fillRect(point.x - 2.5, point.y - 2.5, 5, 5));
      holes.forEach(hole => hole.forEach(point => ctx.fillRect(point.x - 2, point.y - 2, 4, 4)));
    }
    // A garage slab carries its pour + slope note so the plan reads the spec.
    // A thickened-edge slab also shows a dashed inset ring where the 1'-0"
    // perimeter edge and its 45° taper give way to the 4" field.
    if (floor?.garage && points.length >= 3) {
      if (floor.thickenedEdge === true) {
        const inset = env.offsetOutline(
          points.map(pt => ({ x: pt.x, z: pt.z })),
          -((env.garageEdgeDepthIn + env.garageEdgeTaperRunIn) / 12),
        ).map(toS);
        if (inset.length >= 3) {
          ctx.beginPath();
          ctx.moveTo(inset[0].x, inset[0].y);
          inset.slice(1).forEach(point => ctx.lineTo(point.x, point.y));
          ctx.closePath();
          ctx.strokeStyle = selected ? env.colors.selected : env.colors.stroke;
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      const centroid = screenPoints.reduce(
        (sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }),
        { x: 0, y: 0 },
      );
      ctx.fillStyle = env.colors.stroke;
      ctx.font = "600 9px 'Barlow Condensed', system-ui, sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const slope = Number(floor.slopeInPerFt) || 0;
      const pour = env.formatInchesOnly(Math.round((floor.thickness || env.garageSlabThicknessIn / 12) * 12));
      const note = floor.thickenedEdge === true
        ? `${pour} THICKENED-EDGE SLAB — LEVEL, 1'-0" EDGE, 45° TAPER`
        : slope ? `${pour} GARAGE SLAB — SLOPE ${slope === 1 / 8 ? '1/8' : slope}"/FT TO DOOR` : `${pour} GARAGE SLAB`;
      ctx.fillText(
        note,
        centroid.x / screenPoints.length,
        centroid.y / screenPoints.length + 6,
      );
    }
    ctx.restore();
  }


  // ─── A boneyard mark on an outline edge ───────────────────────────────────
  // The door / window / gable-bump stamp a drafter drops on an outline edge
  // before the house exists: a heavy bar the width of the opening, a tick at
  // each end, and a letter naming what it is. The colour arrives as an
  // argument because the caller varies it by state, not by kind.
  function drawBoneyardMark2D(ctx, toS, outline, mark, hex, env) {
    const at = env.geometryFor(outline, mark);
    if (!at) return;
    const half = mark.widthFt / 2;
    const a = toS({ x: at.center.x - at.ux * half, z: at.center.z - at.uz * half });
    const b = toS({ x: at.center.x + at.ux * half, z: at.center.z + at.uz * half });
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    ctx.save();
    ctx.strokeStyle = hex;
    ctx.fillStyle = hex;
    ctx.setLineDash([]);
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.lineWidth = 1.5;
    [a, b].forEach(p => {
      ctx.beginPath();
      ctx.moveTo(p.x - nx * 6, p.y - ny * 6);
      ctx.lineTo(p.x + nx * 6, p.y + ny * 6);
      ctx.stroke();
    });
    const c = toS(at.center);
    ctx.font = '600 10px "Barlow Condensed", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(mark.type === 'door' ? 'D' : mark.type === 'gable-bump' ? 'G' : 'W', c.x + nx * 11, c.y + ny * 11);
    ctx.restore();
  }


  // ─── A dimension string ───────────────────────────────────────────────────
  // Extension lines, the dimension line between them, an arrowhead at each
  // end, and the measurement on a knocked-out label.
  //
  // The label arrives already formatted: env.label decides feet-and-inches or
  // metres, because which units a drawing reads in is the page's business,
  // not the painter's.
  // THE POINTS A DIMENSION'S SNAPS STAND ON (jb, 10 Nov: "place a 'midpoint
  // snap' on the dimension line so i can dimension something and then find
  // the centerline ... DEFAULT (2 PIECES) can change to 3, 4, 5, or whatever
  // number and it will split the line into that many peices and place the
  // 'midpoint' snaps at those locations (like a divde type of measurement
  // function)"). `divide` pieces, so divide - 1 points, in model feet on the
  // MEASURED span -- start to end, the centreline of the thing dimensioned
  // -- not on the drawn line that stands 19px off it. No key is two pieces:
  // the one midpoint. One piece is none. The painter and the snap read the
  // same list, so what the ticks mark is what the hand catches.
  function dimensionDividePoints2D(dimension) {
    if (!dimension || !dimension.start || !dimension.end) return [];
    const n = Number.isInteger(Number(dimension.divide)) && Number(dimension.divide) >= 1
      ? Number(dimension.divide) : 2;
    const out = [];
    for (let i = 1; i < n; i += 1) {
      const t = i / n;
      out.push({ x: dimension.start.x + (dimension.end.x - dimension.start.x) * t, y: 0,
        z: dimension.start.z + (dimension.end.z - dimension.start.z) * t });
    }
    return out;
  }

  // ── DIM STYLE (jb, 19-20 Dec 2026) ──────────────────────────────────
  //
  // "leave the original rough drafter dimensions as they are, but also make
  // it so they can switch ALL the dimension styles at once, and the line and
  // ticks could be matched to look like these ones" -- his ArchiCAD sheets
  // (project files archicad-dim-style/). One switch on the drawing,
  // `drawing.dimStyle`: absent or 'rough' is the old look (filled
  // arrowheads in the dimension ink), 'archicad' is thin grey dimension and
  // extension lines, short heavier 45-degree slashes in black at each end,
  // extension lines run a little past the line, plain Barlow figures sitting
  // just above it, and whole feet written short (13', but 6'-8 1/2").
  const dimStyleIsArchicad = env => Boolean(env && env.dimStyle === 'archicad');
  // jb, 20 Dec 2026: "my drawing only shortens the dimension if it is full
  // feet ... if 1/2" or 1/4" was on the dimension that would also be added".
  function archicadFigure2D(text) {
    return typeof text === 'string' ? text.replace(/(\d)'-0"/g, "$1'") : text;
  }
  // THE SLASH: at 45 degrees to the line, turned the way the figure reads,
  // so a level string's slashes run bottom-left to top-right and an upright
  // string's (read from the right) top-left to bottom-right, as on his sheet.
  function drawDimTick2D(ctx, p, lineAngle, half) {
    let a = lineAngle;
    while (a > Math.PI / 2 + 1e-9) a -= Math.PI;
    while (a <= -Math.PI / 2 + 1e-9) a += Math.PI;
    const d = a - Math.PI / 4;
    const ux = Math.cos(d) * half, uy = Math.sin(d) * half;
    ctx.beginPath();
    ctx.moveTo(p.x - ux, p.y - uy);
    ctx.lineTo(p.x + ux, p.y + uy);
    ctx.stroke();
  }
  // The look's sizes, in the painter's own pixel units (times its k).
  const ARCHICAD_DIM = Object.freeze({
    lineWidth: 0.75, lineAlpha: 0.55, tickWidth: 1.8, tickHalf: 4.5, past: 3,
    font: "'Barlow', Arial, sans-serif", weight: 400, lift: 6.5,
  });

  // The sizes, for the elevation and section painter (cut-view) to share.
  function archicadDim2D() {
    return ARCHICAD_DIM;
  }

  function drawDimension2D(ctx, toS, dimension, options = {}, env) {
    let a = toS(dimension.start);
    let b = toS(dimension.end);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    // THE INK IS IN PAPER UNITS ON A SHEET (Movie, 11 Oct: "on the
    // construction plans the DIMENSIONS shouldn't change size when i zoom in
    // and out"). Every size below is a pixel figure written for the screen,
    // and a sheet zoomed out kept them at that size while the drawing shrank
    // under them. `env.inkScale` is the sheet zoom over its print zoom: 1 at
    // print and DXF (72 to the inch), so what leaves the building is
    // unchanged, and the desk view scales the ticks and figures with the
    // paper they are printed on. Model Space passes nothing and stays 1.
    const k = env && Number.isFinite(env.inkScale) && env.inkScale > 0 ? env.inkScale : 1;
    if (length < 1 * k) return;
    const nx = -dy / length;
    const ny = dx / length;
    const offset = (options.preview ? 14 : 19) * k;
    // ON A SHEET THE LINE IS WHERE IT IS STORED (`env.atLine`). The screen
    // stands the line a fixed 19 px off its record, which a sheet cannot
    // afford: its frame is sized to the records and clips at its edge, so the
    // outer rows of every stack fell off the paper (Movie's roof plan, 11
    // Oct). The ticks reach back toward the building instead of out.
    const atLine = env && env.atLine === true;
    const da = atLine ? { x:a.x, y:a.y } : { x:a.x + nx * offset, y:a.y + ny * offset };
    const db = atLine ? { x:b.x, y:b.y } : { x:b.x + nx * offset, y:b.y + ny * offset };
    if (atLine) {
      a = { x:a.x - nx * offset, y:a.y - ny * offset };
      b = { x:b.x - nx * offset, y:b.y - ny * offset };
    }
    const value = Math.hypot(dimension.end.x - dimension.start.x, dimension.end.z - dimension.start.z);
    // THE RECORD GOES WITH THE FIGURE (jb, 10 Nov): a dimension may read in
    // its own units, and the label function is the page's -- it gets the
    // record to read `units` off. Envs that take one argument are unchanged.
    // WORDS ON IT (jb, 13 Dec 2026): `text`, `<>` the measured figure.
    const figure = env.label(value, dimension);
    const words = typeof dimension.text === 'string' && dimension.text.trim() ? dimension.text : '';
    const arch = dimStyleIsArchicad(env);
    const wordsLabel = words ? words.split('<>').join(figure) : figure;
    const label = arch ? archicadFigure2D(wordsLabel) : wordsLabel;
    const color = options.preview ? env.colors.preview : options.selected ? env.colors.selected : env.colors.stroke;
    // ARCHICAD draws in the sheet's black (`colors.ink`), its lines grey.
    const ink = arch && !options.preview && !options.selected && env.colors.ink ? env.colors.ink : color;
    // Its own TICKS size, and its pointing lines' LENGTH: each line keeps the
    // end on the dimension line, and the end toward the work moves.
    const tickK = dimensionPart2D(dimension, 'tickSize'), lineK = dimensionPart2D(dimension, 'lineLen');
    const arrow = (point, angle) => {
      const size = 5 * k * tickK;
      ctx.beginPath();
      ctx.moveTo(point.x, point.y);
      ctx.lineTo(point.x + size * Math.cos(angle + 2.65), point.y + size * Math.sin(angle + 2.65));
      ctx.lineTo(point.x + size * Math.cos(angle - 2.65), point.y + size * Math.sin(angle - 2.65));
      ctx.closePath();
      ctx.fill();
    };
    ctx.save();
    // A PICKED DIMENSION IS THE SAME LINES IN BLUE (jb, 27 Dec 2026: "when it
    // is selected it doens't make that thick blue line, make it maybe a blue
    // line, but don't change thickness"): no halo, no weight of its own.
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = (arch ? ARCHICAD_DIM.lineWidth : 1) * k;
    const baseAlpha = ctx.globalAlpha;
    if (arch && !options.selected) ctx.globalAlpha = baseAlpha * ARCHICAD_DIM.lineAlpha;
    // THE EXTENSION LINES STAND OFF WHAT THEY MEASURE (Movie, 17-18 Oct:
    // hand dimensions "same as the autodims look", and both with the small
    // gap a drafter leaves between the object and its extension line, so the
    // dimension never reads as part of the wall). A line shorter than the gap
    // draws nothing rather than turning round.
    const gap = 3 * k;
    const startOff = (from, to) => {
      const len = Math.hypot(to.x - from.x, to.y - from.y);
      if (len <= gap) return null;
      return { x: from.x + (to.x - from.x) / len * gap, y: from.y + (to.y - from.y) / len * gap };
    };
    const footOf = (foot, d) => (lineK === 1 ? foot : { x: d.x + (foot.x - d.x) * lineK, y: d.y + (foot.y - d.y) * lineK });
    const ea = startOff(footOf(a, da), da), eb = startOff(footOf(b, db), db);
    // ARCHICAD's extension lines run a little past the dimension line.
    const pastOf = (e, d) => {
      if (!arch || !e) return d;
      const l = Math.hypot(d.x - e.x, d.y - e.y) || 1;
      const p = ARCHICAD_DIM.past * k;
      return { x: d.x + (d.x - e.x) / l * p, y: d.y + (d.y - e.y) / l * p };
    };
    ctx.beginPath();
    if (ea) { const q = pastOf(ea, da); ctx.moveTo(ea.x, ea.y); ctx.lineTo(q.x, q.y); }
    if (eb) { const q = pastOf(eb, db); ctx.moveTo(eb.x, eb.y); ctx.lineTo(q.x, q.y); }
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(da.x, da.y); ctx.lineTo(db.x, db.y);
    ctx.stroke();
    ctx.globalAlpha = baseAlpha;
    const angle = Math.atan2(db.y - da.y, db.x - da.x);
    if (arch) {
      ctx.lineWidth = ARCHICAD_DIM.tickWidth * k * tickK;
      drawDimTick2D(ctx, da, angle, ARCHICAD_DIM.tickHalf * k * tickK);
      drawDimTick2D(ctx, db, angle, ARCHICAD_DIM.tickHalf * k * tickK);
      ctx.lineWidth = ARCHICAD_DIM.lineWidth * k;
    } else {
      arrow(da, angle);
      arrow(db, angle + Math.PI);
    }
    // THE DIVIDE'S MARKS, where the page asks for them (`env.divideTicks`,
    // Model Space only; a sheet, a print, a PDF and a DXF carry none): a
    // short tick across the dimension line at each division, and a small
    // hollow ring on the measured span where the snap itself stands. The
    // middle tick of a two-piece dimension sits under the figure's plate and
    // is hidden by it; the ring on the span still shows where the catch is.
    if (env && env.divideTicks === true) {
      const marks = dimensionDividePoints2D(dimension);
      if (marks.length) {
        const tick = 4 * k * tickK, ring = 2.5 * k * tickK;
        ctx.lineWidth = 1 * k;
        marks.forEach(m => {
          const s = toS(m);
          const on = atLine ? s : { x: s.x + nx * offset, y: s.y + ny * offset };
          ctx.beginPath();
          ctx.moveTo(on.x - nx * tick, on.y - ny * tick);
          ctx.lineTo(on.x + nx * tick, on.y + ny * tick);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(s.x, s.y, ring, 0, Math.PI * 2);
          ctx.stroke();
        });
        ctx.lineWidth = (arch ? ARCHICAD_DIM.lineWidth : 1) * k;
      }
    }
    // Aligned text: the label runs along the dimension line, normalized so it
    // reads from the bottom or the right edge of the sheet, never the left --
    // the same rule the beam tags follow, so it is the helper's job now.
    // ── A FIGURE TOO BIG FOR ITS OWN RUN ─────────────────────────────────
    //
    // Movie, 29 Sep: "the wall thicknesses can be displayed with text side
    // 1/2 of the wall to wall normal dimensions (3.5" / 5.5")".
    //
    // MEASURED, NOT CLASSIFIED. The rule is not "is this a wall thickness":
    // this painter has no idea what a dimension measures, and A-DIMS-INT is
    // not the only layer that can hand it a tight run. It is "does the figure
    // fit between its own arrowheads". A 5 1/2" run at plan scale is a few
    // pixels wide, and an 11px label laid across it sprawls over the
    // dimensions either side -- which is how a stack of wall faces turns to
    // mush, and why he asked.
    //
    // STEPPED DOWN ONCE, NOT SHRUNK TO FIT. One smaller size stays readable.
    // A figure scaled down until it fitted a hairline run would be legible to
    // nobody, and would hide the crowding rather than ease it. A run too
    // tight even for the small size still PRINTS: an overflowing figure tells
    // a drafter to change his scale, a missing one tells him nothing and
    // looks deliberate.
    //
    // THREE QUARTERS, NOT HALF (Movie, 12 Oct, on the interior figures:
    // "right now its about 50%" -- "make it about 75% the size of other
    // dims"). It began at half, on his 29 Sep wording "the wall thicknesses
    // can be displayed with text side 1/2 of the wall to wall normal
    // dimensions", and half read smaller on the sheet than he wanted. THE
    // RULE IS UNCHANGED -- measured, not classified, stepped down once -- and
    // only how far it steps moved.
    //
    // 8px IS THREE QUARTERS OF ELEVEN ROUNDED TO A WHOLE PIXEL. 8.25 is what
    // the arithmetic gives and what browsers hint unevenly; a quarter pixel
    // is not worth a figure that renders differently on two machines.
    //
    // THE ARROWHEADS OWN THE ENDS. `arrow` draws at size 5 from each end, so
    // the room a figure actually has is the run less both of them.
    //
    // THE FIGURE CAN BE SIZED ON ITS OWN (Movie, 25 Oct: "the dimension text
    // is pretty small" -- "see the background drawing, it would be nice if
    // the dimension text was approx that size", sized off "the LAYOUT VIEW
    // for that LAYER/LEVEL"). `env.textScale` multiplies the figures, their
    // plate and their outboard step, and nothing else: the arrowheads, the
    // stand-off and the line the pick reads stay where they were. MODEL
    // hands it the printed height at the level's sheet scale over the 11px
    // figure; a sheet passes nothing and is unchanged.
    // AND EACH DIMENSION MAY CARRY ITS OWN TEXT SIZE on top (jb, 30 Nov
    // 2026: "maybe change text scale in OBJ PROP"): `textSize`, 1 when absent.
    const own = dimensionTextSize2D(dimension);
    const t = (env && Number.isFinite(env.textScale) && env.textScale > 0 ? env.textScale : 1) * own;
    const FULL_FONT = arch ? `${ARCHICAD_DIM.weight} ${11 * k * t}px ${ARCHICAD_DIM.font}`
      : `600 ${11 * k * t}px 'Barlow Condensed', system-ui, sans-serif`;
    const TIGHT_FONT = arch ? `${ARCHICAD_DIM.weight} ${8 * k * t}px ${ARCHICAD_DIM.font}`
      : `600 ${8 * k * t}px 'Barlow Condensed', system-ui, sans-serif`;
    ctx.font = FULL_FONT;
    const room = length - 12 * k;
    const labelFont = ctx.measureText(label).width > room ? TIGHT_FONT : FULL_FONT;
    // ── A STEPPED-DOWN FIGURE ALSO STEPS OUTBOARD ────────────────────────
    //
    // Movie, 13 Oct, with two marked-up screenshots: "for the 'smaller' sized
    // dimensions INT WALL, roof overhang etc. can you position the text
    // over/under the line (put it FURTHER from the house - on the side AWAY
    // from the house".
    //
    // A figure with room sits ON its line, on a knocked-out plate, which is
    // how a dimension is drawn and is not what he is asking about. A figure
    // that did not fit was ALSO sitting on its line — a small number in the
    // middle of a short run, with its plate eating the line and the
    // arrowheads either side of it. Stepping it down made it legible; it did
    // not give it anywhere to be.
    //
    // OUTBOARD IS THE SIDE THE LINE ITSELF STANDS OFF TOWARD. `n` is the
    // direction this painter already moves the dimension line away from what
    // it measures (and, on a sheet, the direction the ticks reach back FROM),
    // so the figure steps further the same way for the same reason the line
    // did. No new idea of where the house is: the one the painter already
    // acts on, used once more.
    //
    // THE LINE IS MOVED, NOT THE HELPER'S OFFSET. labelAlongLine2D flips its
    // text into reading order, which flips which screen direction its own
    // `offset` carries — so a fixed offset lands a figure outboard on one
    // wall and inboard on the wall opposite. Handing it a line already in the
    // right place leaves the flip rule where it lives, in the helper, with
    // one answer rather than two.
    //
    // 10px CLEARS THE PLATE. The plate is drawn from 8 above the text centre
    // to 7 below it, so a push of 7 would rest it exactly on the line it is
    // supposed to leave; 10 puts a 3px gap under it. In paper units like
    // everything else here, so it holds its distance on a zoomed sheet.
    const tight = labelFont === TIGHT_FONT;
    // ── AND ONE THAT STILL DOES NOT FIT STEPS OUT A SECOND ROW ───────────
    //
    // jb, 25 Nov 2026, dimensioning a 2' bump on the ROOF plan zoomed right
    // in: a 15/16" piece beside a 1'-11 3/8" one, and the two figures lay on
    // top of each other ("the dim label overlaps huge"). Zoomed in that far
    // BOTH figures are stepped down and outboard, to the same row, and the
    // short piece's figure is many times wider than its own run, so it
    // sprawled across its neighbour's. A stepped-down figure that still
    // overflows its run stands one plate further out: the tight row's plate
    // runs 2..17 off the line, so a row 16 further (26) puts this one's 3px
    // clear beyond it. A figure that fits stays where the 13 Oct rule put it.
    // The figure is measured at the full size above; the stepped-down one is
    // the same text at 8/11 of it.
    const overflows = tight && ctx.measureText(label).width * 8 / 11 > room;
    // ── BUT ONLY WHEN SOMETHING IS ACTUALLY IN THE WAY ───────────────────
    //
    // jb, 27 Nov 2026, on TIMBERHOUSE's main floor: "the SMALLER 5 1/2"
    // 3 1/2" etc dimensions go too far up or too far down away from the
    // dimension". The second row above went to EVERY figure that overflowed
    // -- which is every wall thickness at plan scale -- so a 5 1/2" figure
    // with nothing beside it stood a whole row out, level with the next
    // string, and read as part of that string instead of its own.
    //
    // SO THE SECOND ROW IS EARNED. An overflowing figure tries the tight row
    // first, right against its line, and steps out a row only if its plate
    // there would land on a plate already drawn this paint (the 25 Nov
    // 15/16" beside its 1'-11 3/8"). The caller hands a fresh `placedPlates`
    // array per paint; a caller that hands none gets the close row.
    const plates = env && Array.isArray(env.placedPlates) ? env.placedPlates : null;
    const angleT = (() => {
      let a = Math.atan2(db.y - da.y, db.x - da.x);
      while (a >= Math.PI / 2) a -= Math.PI;
      while (a < -Math.PI / 2) a += Math.PI;
      return a;
    })();
    ctx.font = labelFont;
    const plateW = ctx.measureText(label).width + 6 * k * t;
    const plateH = 15 * k * t;
    // The plate as an axis-aligned box on screen, its centre `push` out.
    const plateAt = push => {
      const cx = (da.x + db.x) / 2 + nx * push, cy = (da.y + db.y) / 2 + ny * push;
      const c = Math.abs(Math.cos(angleT)), s = Math.abs(Math.sin(angleT));
      const hw = (plateW * c + plateH * s) / 2, hh = (plateW * s + plateH * c) / 2;
      return { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh };
    };
    const hits = box => plates && plates.some(o =>
      box.x0 < o.x1 - 0.5 && o.x0 < box.x1 - 0.5 && box.y0 < o.y1 - 0.5 && o.y0 < box.y1 - 0.5);
    // At most three rows out; if every one is taken (a busy corner where the
    // next string's figures sit) the close row is the least wrong place.
    let push = tight ? 10 * k * t : 0;
    if (overflows && hits(plateAt(push))) {
      const free = [1, 2, 3].map(row => push + row * 16 * k * t).find(p => !hits(plateAt(p)));
      if (free !== undefined) push = free;
    }
    // ── TEXT PUT BY HAND (jb, 30 Nov 2026: "click on dim text that is in a
    // bad spot and move the text to a better location") ─────────────────
    //
    // `textAt: { along, off }` is in plan feet from the middle of the DRAWN
    // line: along it toward its end, and square to it on the side the line
    // stands off toward. Relative to the line, so the figure rides with its
    // dimension when the walls under it move, and lands the same distance
    // off the line on a sheet, where the line is drawn at its record. The
    // automatic rows above are skipped: where he put it is where it goes.
    const midS = { x: (da.x + db.x) / 2, y: (da.y + db.y) / 2 };
    const moved = dimensionTextAt2D(dimension);
    let centre;
    if (moved) {
      const f = dimensionTextFrame2D(toS, dimension);
      centre = f ? {
        x: midS.x + f.alongS.x * moved.along + f.offS.x * moved.off,
        y: midS.y + f.alongS.y * moved.along + f.offS.y * moved.off,
      } : null;
    }
    // ARCHICAD: a figure with room sits just ABOVE its line, as it reads,
    // with no plate knocked out of the line.
    const above = arch && !moved && !tight;
    if (!centre && above) {
      const lift = ARCHICAD_DIM.lift * k * t;
      centre = { x: midS.x + Math.sin(angleT) * lift, y: midS.y - Math.cos(angleT) * lift };
    }
    if (!centre) centre = { x: midS.x + nx * push, y: midS.y + ny * push };
    const box = (() => {
      const c = Math.abs(Math.cos(angleT)), s = Math.abs(Math.sin(angleT));
      const hw = (plateW * c + plateH * s) / 2, hh = (plateW * s + plateH * c) / 2;
      return { x0: centre.x - hw, x1: centre.x + hw, y0: centre.y - hh, y1: centre.y + hh };
    })();
    if (plates) plates.push(box);
    // WHERE EVERY FIGURE ENDED UP, for a page that picks by the text (MODEL
    // hands a fresh array per paint): its middle, its slant and half its
    // plate along and across the text.
    if (env && Array.isArray(env.textPlates)) {
      env.textPlates.push({ dimension, figure, cx: centre.x, cy: centre.y, angle: angleT,
        hw: plateW / 2, hh: plateH / 2, lineMid: midS });
    }
    // A LEADER BACK TO ITS LINE when the figure no longer sits on it: from
    // the nearest point of the dimension line to the edge of the plate, so
    // a figure carried clear of a crowded string still says which piece it
    // reads. Thin, in the dimension's own colour, with a dot on the line.
    if (moved) {
      const lx = db.x - da.x, ly = db.y - da.y, ll = lx * lx + ly * ly || 1;
      const u = Math.max(0, Math.min(1, ((centre.x - da.x) * lx + (centre.y - da.y) * ly) / ll));
      const q = { x: da.x + lx * u, y: da.y + ly * u };
      const vx = q.x - centre.x, vy = q.y - centre.y;
      const ca = Math.cos(angleT), sa = Math.sin(angleT);
      const along = vx * ca + vy * sa, across = -vx * sa + vy * ca;
      const hw = plateW / 2, hh = plateH / 2;
      const reach = Math.min(Math.abs(along) > 1e-9 ? hw / Math.abs(along) : Infinity,
        Math.abs(across) > 1e-9 ? hh / Math.abs(across) : Infinity);
      if (reach < 1 && Math.hypot(vx, vy) * (1 - reach) > 3 * k) {
        ctx.lineWidth = 1 * k;
        ctx.beginPath();
        ctx.moveTo(centre.x + vx * reach, centre.y + vy * reach);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(q.x, q.y, 1.6 * k, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const ux = Math.cos(angleT), uy = Math.sin(angleT);
    labelAlongLine2D(ctx,
      { x: centre.x - ux, y: centre.y - uy },
      { x: centre.x + ux, y: centre.y + uy },
      label, {
        font: labelFont,
        color: ink, background: above ? null : env.colors.labelBack, offset: 0, scale: k * t,
      });
    ctx.restore();
  }

  // A DIMENSION'S HAND-PUT TEXT, or null: two finite numbers in plan feet.
  function dimensionTextAt2D(dimension) {
    const at = dimension && dimension.textAt;
    if (!at || !Number.isFinite(Number(at.along)) || !Number.isFinite(Number(at.off))) return null;
    return { along: Number(at.along), off: Number(at.off) };
  }
  // ITS OWN TEXT SIZE, 1 when it has none. Kept to a quarter .. four times.
  function dimensionTextSize2D(dimension) {
    const n = Number(dimension && dimension.textSize);
    return Number.isFinite(n) && n >= 0.25 && n <= 4 ? n : 1;
  }
  // ITS TICKS' SIZE AND ITS POINTING LINES' LENGTH (jb, 27 Dec 2026: "change
  // the little 'tick' marks and the length of the lines ... like how i can
  // change the text from 75% to 50%"): `tickSize` and `lineLen`, on a plan
  // dimension and a view's alike, 1 when absent.
  function dimensionPart2D(dimension, key) {
    const n = Number(dimension && dimension[key]);
    return Number.isFinite(n) && n >= 0.25 && n <= 4 ? n : 1;
  }
  // THE TWO PLAN DIRECTIONS textAt is measured in, and what one foot of each
  // is on screen through this toS: along the record start to end, and
  // square to it on the side the drawn line stands off toward. Null for a
  // dimension too short to have a direction.
  function dimensionTextFrame2D(toS, dimension) {
    const dx = dimension.end.x - dimension.start.x, dz = dimension.end.z - dimension.start.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-9) return null;
    const U = { x: dx / len, z: dz / len };
    let N = { x: -U.z, z: U.x };
    const m = { x: (dimension.start.x + dimension.end.x) / 2, y: 0, z: (dimension.start.z + dimension.end.z) / 2 };
    const sm = toS(m);
    const step = v => { const p = toS({ x: m.x + v.x, y: 0, z: m.z + v.z }); return { x: p.x - sm.x, y: p.y - sm.y }; };
    const a = toS(dimension.start), b = toS(dimension.end);
    const sl = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const n = { x: -(b.y - a.y) / sl, y: (b.x - a.x) / sl };
    let offS = step(N);
    if (offS.x * n.x + offS.y * n.y < 0) { N = { x: -N.x, z: -N.z }; offS = { x: -offS.x, y: -offS.y }; }
    return { U, N, alongS: step(U), offS };
  }


  // ─── Outlines, their marks, and the trace in progress ─────────────────────
  // Committed outlines dashed in the edit-scope colours -- RED on the
  // BONEYARD where an edit moves every level, BLUE on a floor level where it
  // stays local, and one shade over for garages -- plus their fenestration
  // marks, the ghost mark under the cursor, and the rubber band while a new
  // outline is being traced.
  //
  // The last of those reads live interaction state (snapPt, outlineDrawing,
  // outlinePoints, activeTool). A caller working from a SAVED drawing has
  // none of it: pass outlineDrawing false and snapPt null and those branches
  // simply do not fire, leaving the committed outlines. That is why the
  // painter is not split in two -- the preview half costs a caller nothing
  // to ignore.
  function drawOutlines2D(ctx, toS, env) {
    if (env.isPrinting) return;
    // Scope colours: RED on the BONEYARD, where an edit moves every level;
    // BLUE on a floor level, where an edit stays local — the app's red/blue
    // all-levels language. Garage outlines speak the same language one shade
    // over: ORANGE on the BONEYARD, PURPLE on the levels.
    const hex = env.boneyardActive ? env.colors.boneyard : env.colors.level;
    const garageHex = env.boneyardActive ? env.colors.garageBoneyard : env.colors.garageLevel;
    const outlines = env.boneyardActive ? env.boneyardOutlines : env.outlines;
    const showHandles = env.showHandles;
    ctx.save();
    ctx.lineWidth = 2;
    outlines.forEach(outline => {
      if (outline.points.length < 2) return;
      const selected = env.isSelected(outline);
      // THE LOT IS DRAWN AS A PROPERTY LINE, not as a trace (Movie, 14 Oct):
      // "can we make the SITE OUTLINE for the property THICK BLACK LINES on
      // the layout for contruction plan and on the NIGHT make them bright
      // thick white and make the long DASH and THICK DOT - LONG DASH - THICK
      // DOT repeated over and over".
      //
      // IT IS STILL AN OUTLINE, which is the reason this is a branch here
      // rather than a painter of its own: the lot is dragged, its corners are
      // handled and it is selected exactly like any other, and a second
      // painter would be a second set of all of that to keep in step. Only
      // the ink, the weight and the pattern differ.
      //
      // THE SAME PATTERN THE SHEET DRAWS (layout-plan.js's SITE_LINE_DASH):
      // a zero-length dash under a round cap is how a canvas makes a dot, and
      // the gaps are written long because the cap adds half the width back to
      // each end.
      const isSite = outline.site === true;
      const colour = isSite ? (env.colors.siteLine || hex)
        : outline.garage ? garageHex : hex;
      ctx.strokeStyle = colour;
      ctx.fillStyle = colour;
      ctx.lineCap = isSite ? 'round' : 'butt';
      ctx.lineWidth = isSite ? (selected ? 4.5 : 3) : (selected ? 3.5 : 2);
      ctx.setLineDash(isSite ? [14, 8, 0, 8] : [9, 5]);
      ctx.beginPath();
      const count = env.segmentCount(outline);
      for (let index = 0; index < count; index++) {
        const seg = env.segment(outline, index);
        const a = toS(seg.start), b = toS(seg.end);
        if (!index) ctx.moveTo(a.x, a.y);
        traceSegTo2D(ctx, toS, seg, env, b);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineCap = 'butt';
      // NO PURPLE "GARAGE" WORD (jb, 9 Dec 2026: "take of the PURPLE garage
      // mark - i think its old version"). It sat at the trace's corner
      // average, outside an L garage, and never printed. The garage is named
      // by a real ROOM TAG with its area now (model/08 settleGarageTags).
      if (showHandles) {
        outline.points.forEach(point => {
          const s = toS(point);
          ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
        });
      }
      // Fenestration marks live on masters only, so they show on the BONEYARD.
      (outline.marks || []).forEach(mark => drawBoneyardMark2D(ctx, toS, outline, mark, colour, env));
    });
    // The FENESTRATION tool on the BONEYARD ghosts the mark it would place
    // on the master edge under the cursor.
    if (env.boneyardActive && env.activeTool === 'fenestration'
        && env.fenestrationType !== 'stairs' && env.snapPt) {
      const placement = env.markPlacement(env.snapPt);
      if (placement && !placement.error) {
        const ghost = {
          edgeId: placement.edgeId,
          offsetFt: placement.offsetFt,
          widthFt: placement.widthFt,
          type: env.fenestrationType === 'window' ? 'window' : 'door',
        };
        ctx.globalAlpha = 0.55;
        drawBoneyardMark2D(ctx, toS, placement.outline, ghost, hex, env);
        ctx.globalAlpha = 1;
      }
    }
    // In-progress preview: placed corners plus a rubber band to the cursor,
    // with a close ring on the start point once the outline can close.
    if (env.outlineDrawing && env.outlinePoints.length) {
      // The live trace wears its top-bar button's colour so the drafter
      // always knows what they are drawing: HOUSE red, ATTACHED garage
      // blue, DETACHED garage purple. Committed outlines fall back to the
      // red/blue edit-scope language above.
      const drawHex = env.outlineGarage === 'attached' ? env.colors.traceAttached
        : env.outlineGarage === 'detached' ? env.colors.garageLevel
        : env.colors.traceHouse;
      ctx.strokeStyle = drawHex;
      ctx.fillStyle = drawHex;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      env.outlinePoints.forEach((point, index) => {
        const s = toS(point);
        if (index) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y);
      });
      const cursor = env.frozenEnd
        ? env.frozenEnd : env.snapPt;
      if (cursor) { const s = toS(cursor); ctx.lineTo(s.x, s.y); }
      ctx.stroke();
      ctx.setLineDash([]);
      env.outlinePoints.forEach(point => {
        const s = toS(point);
        ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
      });
      // An ATTACHED garage run finishes on its LAST point (double-click /
      // Enter there); a DETACHED garage and a house outline close back on
      // the START point, so those only ring the start.
      const rings = [];
      if (env.outlinePoints.length >= 3 && env.outlineStart) rings.push(env.outlineStart);
      if (env.outlineGarage === 'attached' && env.outlinePoints.length >= 4) {
        rings.push(env.outlinePoints[env.outlinePoints.length - 1]);
      }
      rings.forEach(ring => {
        const sc = toS(ring);
        ctx.beginPath(); ctx.arc(sc.x, sc.y, 7.5, 0, Math.PI * 2);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
    }
    ctx.restore();
  }


  // ─── A segment's path, straight or bulged ─────────────────────────────────
  // Traces and strokes one segment. A bulged segment curves through its
  // control point; a straight one is a line to its end.
  //
  // This is a PRIMITIVE, not a painter: it owns the path and nothing else.
  // Colour, width, line cap and endpoint decoration stay with the caller,
  // because the three callers in MODEL disagree on every one of them -- a
  // reference segment is thin in the caller's colour with round dots, a
  // committed line is LINE_COLOR with dots, a selected segment is a thick
  // round-capped halo with square handles. The bulge maths is the only part
  // they share, and it is the only part here.
  function strokeSegPath2D(ctx, toS, seg, env) {
    const a = toS(seg.start), b = toS(seg.end);
    ctx.beginPath(); ctx.moveTo(a.x, a.y);
    traceSegTo2D(ctx, toS, seg, env, b);
    ctx.stroke();
  }
  // THE BEND, ON AN OPEN PATH: a circular arc where the geometry module can
  // give one (jb, 11 Nov), else the quadratic through env.controlPoint, else
  // straight. The path is already at the segment's start.
  function traceSegTo2D(ctx, toS, seg, env, b) {
    const end = b || toS(seg.end);
    if (seg.bulge) {
      const G = typeof window !== 'undefined' ? window.DraftGeometry2D : null;
      const arc = G && G.screenArc ? G.screenArc(seg, toS) : null;
      if (arc) { ctx.arc(arc.x, arc.y, arc.r, arc.a0, arc.a1, arc.anticlockwise); return; }
      if (env && env.controlPoint) {
        const c = toS(env.controlPoint(seg));
        ctx.quadraticCurveTo(c.x, c.y, end.x, end.y);
        return;
      }
    }
    ctx.lineTo(end.x, end.y);
  }


  // ARROW ENDS ON A DRAWN LINE (jb, 16 Nov: "put ARROWS on each one of the
  // lines or just one of the ends"). `line.arrows` is 'start' (the end the
  // line was drawn FROM), 'end' (the end it was drawn TO) or 'both'. A filled
  // head, solid whatever the line's dash, pointing out along the line --
  // along the arc's own tangent on a bent line. The caller has set
  // fillStyle; the line's stroke is left as it was. A small filled mark is
  // what the DXF recorder keeps as a SOLID, so SAVE DXF carries the heads.
  function drawLineArrows2D(ctx, toS, line, options = {}) {
    const which = String(line?.arrows ?? '');
    if (!['start', 'end', 'both'].includes(which) || !line.start || !line.end) return;
    const LS = typeof window !== 'undefined' ? window.DraftLineStyles : null;
    const G = typeof window !== 'undefined' ? window.DraftGeometry2D : null;
    const inkScale = Number.isFinite(options.inkScale) && options.inkScale > 0 ? options.inkScale : 1;
    const head = LS && LS.arrowHeadPx ? LS.arrowHeadPx(line, { inkScale }) : 11 * inkScale;
    const bent = line.bulge && G && G.pointOnLineSeg;
    // The screen direction the line arrives at `tip` from: a hair back
    // along the arc on a bent line, the other end on a straight one.
    const head2D = (tip, from) => {
      const dx = tip.x - from.x, dy = tip.y - from.y;
      if (Math.hypot(dx, dy) < 1e-9) return;
      const angle = Math.atan2(dy, dx);
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(tip.x - head * Math.cos(angle - 0.3), tip.y - head * Math.sin(angle - 0.3));
      ctx.lineTo(tip.x - head * Math.cos(angle + 0.3), tip.y - head * Math.sin(angle + 0.3));
      ctx.closePath();
      ctx.fill();
    };
    const a = toS(line.start), b = toS(line.end);
    ctx.save();
    if (ctx.setLineDash) ctx.setLineDash([]);
    if (which === 'start' || which === 'both') head2D(a, bent ? toS(G.pointOnLineSeg(line, 0.002)) : b);
    if (which === 'end' || which === 'both') head2D(b, bent ? toS(G.pointOnLineSeg(line, 0.998)) : a);
    ctx.restore();
  }

  // ─── A leader note ────────────────────────────────────────────────────────
  // The text block, its leader to the anchor, an optional arrowhead, and an
  // optional filled / outlined box with a bullnose radius. The block grows
  // away from the anchor so the leader always meets its near edge.
  //
  // Note that anchor and text arrive in SCREEN space, not world -- the caller
  // has already projected them, because a note on the stair workspace is
  // placed in pane coordinates rather than on the plan. So this painter needs
  // no toS and reads nothing from the model: two colours are its whole env.
  // It was callable from any page all along; only its location said otherwise.
  // THE TEXT BLOCK'S BOX, in screen px -- the one place its size is worked
  // out, so the painter and a page's hit test agree on it to the pixel.
  //
  // ONE BOX FOR EVERY NOTE (jb, 10 Nov: "add some properties that can be
  // changed for the annotation"). A note's TEXT POINT is the node the leader
  // meets; `node` says which point of the block that is -- a corner, a side's
  // middle or the centre -- and AUTO (every note drawn before today) is the
  // middle of the side nearer the anchor, so the block grows away from it.
  // `align` sets the lines inside the block, `rot` (radians, counter-
  // clockwise as the DXF has it) turns the whole block about its text point,
  // `font` picks the lettering and `caps` upper-cases it.
  //
  // TEXT AT ITS REAL SIZE (Movie, 10 Oct, for DXF text brought in as notes:
  // "1"; jb, 10 Nov, as the TEXT SIZE chips). A note with `heightFt` is
  // lettered that many feet tall on the plan, so it zooms with the drawing
  // as CAD text does. It needs the plan's px per foot to size it; without one
  // -- or without a height -- it is the fixed screen note, 12px at any zoom.
  // A DXF note set by `baseline` and no `node` keeps the file's own placing:
  // no padding, hung from its point as the file said.
  const NOTE_FONTS = Object.freeze([
    Object.freeze({ id: 'hand', name: 'HAND', weight: 600, family: "'Barlow Condensed', system-ui, sans-serif" }),
    // THE DIMENSIONS' OWN LETTERING (jb, 27 Dec 2026: "the thinner kind of text
    // like the dims"), FINE-SLASH's (ARCHICAD_DIM), whichever style is on.
    Object.freeze({ id: 'dims', name: 'DIMS', weight: 400, family: "'Barlow', system-ui, sans-serif" }),
    Object.freeze({ id: 'plain', name: 'PLAIN', weight: 400, family: "Arial, Helvetica, system-ui, sans-serif" }),
    Object.freeze({ id: 'serif', name: 'SERIF', weight: 400, family: "Georgia, 'Times New Roman', serif" }),
    Object.freeze({ id: 'mono', name: 'MONO', weight: 400, family: "'Courier New', Courier, monospace" }),
  ]);
  const NOTE_NODES = Object.freeze(['auto', 'tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br']);
  const NOTE_ENDS = Object.freeze(['arrow', 'line', 'dot', 'none']);
  // THE TABLES, handed out through functions: the harness mutates top-level
  // painters by name, and a function is what it can empty.
  function noteFonts() {
    return NOTE_FONTS;
  }
  function noteNodes() {
    return NOTE_NODES;
  }
  function noteEnds() {
    return NOTE_ENDS;
  }
  function noteFontOf(id) {
    return NOTE_FONTS.find(f => f.id === String(id)) || NOTE_FONTS[0];
  }
  const noteFontCss = (note, px) => { const f = noteFontOf(note?.font); return `${f.weight} ${px}px ${f.family}`; };
  const NOTE_PAD_X = 6, NOTE_LINE_H = 14, NOTE_SCREEN_PX = 12;
  // DXF height is the capital's height; the font's em is about 1.4 of that.
  const NOTE_EM_PER_CAP = 1.4;
  const noteShown = note => {
    const body = String(note?.body || '');
    return note?.caps === true ? body.toUpperCase() : body;
  };
  // Each line of the block as [start, end) over the shown words: one per
  // ENTER, and more where a SIZED box wraps them (noteWrapRanges).
  const noteBreakRanges = shown => {
    const out = [];
    let s = 0;
    for (let i = 0; i <= shown.length; i += 1) {
      if (i === shown.length || shown[i] === '\n') { out.push([s, i]); s = i + 1; }
    }
    return out;
  };
  const noteLines = (note, ranges) => {
    const shown = noteShown(note);
    return (ranges || noteBreakRanges(shown)).map(([a, b]) => shown.slice(a, b));
  };
  // BOLD, ITALIC AND UNDERLINE ON PART OF A NOTE (jb, 14 Dec 2026: "i'd like
  // to underline titles in the text boxes annotations can we allow CTL-U to
  // work, might as well get CTL-B for bold and CTL I for italic too").
  // `fmt` is a list of [start, end, flags] over the body as stored, flags a
  // string of b / i / u. A note with none draws exactly as it always did.
  // noteRuns gives each line as its runs: { text, b, i, u }.
  const noteHasFmt = note => Array.isArray(note?.fmt) && note.fmt.length > 0;
  const noteFlags = note => {
    const body = String(note?.body || '');
    const shown = noteShown(note);
    // Capitals that change a word's length (rare) lose the marks, not the words.
    const marks = noteHasFmt(note) && shown.length === body.length ? note.fmt : [];
    const flags = new Array(shown.length).fill('');
    marks.forEach(mark => {
      if (!Array.isArray(mark)) return;
      const [s, e, f] = mark;
      const s0 = Math.max(0, Math.floor(Number(s) || 0)), e0 = Math.min(shown.length, Math.floor(Number(e) || 0));
      const want = String(f || '');
      for (let i = s0; i < e0; i += 1) {
        flags[i] = ['b', 'i', 'u'].filter(k => flags[i].includes(k) || want.includes(k)).join('');
      }
    });
    return flags;
  };
  const runsOf = (shown, flags, a, b) => {
    const line = [];
    let run = null;
    for (let i = a; i < b; i += 1) {
      if (!run || run.flags !== flags[i]) {
        if (run) line.push(run);
        run = { text: '', flags: flags[i], b: flags[i].includes('b'), i: flags[i].includes('i'), u: flags[i].includes('u') };
      }
      run.text += shown[i];
    }
    if (run) line.push(run);
    return line;
  };
  function noteRuns(note, ranges) {
    const shown = noteShown(note);
    const flags = noteFlags(note);
    return (ranges || noteBreakRanges(shown)).map(([a, b]) => runsOf(shown, flags, a, b));
  }
  // A SIZED NOTE BOX (jb, 21 Dec 2026: "can we make the annotation note boxes
  // so i can adjust the size of the box after its placed"). `wrapEm` is the
  // width inside the box in letters' ems (the font's size), so the box keeps
  // its shape at any zoom, sheet scale or TEXT SIZE; the words wrap at the
  // spaces to fit it, as a CAD paragraph does, and a word longer than the box
  // breaks where it must. `boxHEm` is the room inside, top to bottom, and is
  // never less than the words take. A note with neither fits its words.
  const noteWrapEm = note => { const v = Number(note?.wrapEm); return v > 0 ? Math.max(1, v) : 0; };
  const noteBoxHEm = note => { const v = Number(note?.boxHEm); return v > 0 ? v : 0; };
  function noteWrapRanges(shown, maxW, measure) {
    const out = [];
    noteBreakRanges(shown).forEach(([a, b]) => {
      let s = a;
      while (s < b) {
        if (measure(s, b) <= maxW) { out.push([s, b]); return; }
        // The last space that still fits; else as many letters as fit.
        let cut = -1;
        for (let i = s + 1; i < b; i += 1) {
          if (shown[i] === ' ' && measure(s, i) <= maxW) cut = i;
          else if (shown[i] === ' ') break;
        }
        if (cut > s) {
          out.push([s, cut]);
          s = cut;
          while (s < b && shown[s] === ' ') s += 1;
          continue;
        }
        let e = s + 1;
        while (e < b && measure(s, e + 1) <= maxW) e += 1;
        out.push([s, e]);
        s = e;
      }
      if (a === b) out.push([a, b]);
    });
    return out;
  }
  const noteRunFontCss = (note, px, run) => {
    const f = noteFontOf(note?.font);
    const weight = run && run.b ? Math.max(700, f.weight + 200) : f.weight;
    return `${run && run.i ? 'italic ' : ''}${weight} ${px}px ${f.family}`;
  };
  const noteRunsWidth = (ctx, note, px, runs) => runs.reduce((sum, run) => {
    ctx.font = noteRunFontCss(note, px, run);
    return sum + ctx.measureText(run.text).width;
  }, 0);
  // Where the block's top-left sits from the text point, by node.
  const noteNodeOffset = (node, width, height, anchor, text) => {
    const col = { l: 0, c: -width / 2, r: -width };
    const row = { t: 0, m: -height / 2, b: -height };
    switch (node) {
      case 'tl': return [col.l, row.t]; case 't': return [col.c, row.t]; case 'tr': return [col.r, row.t];
      case 'l': return [col.l, row.m]; case 'c': return [col.c, row.m]; case 'r': return [col.r, row.m];
      case 'bl': return [col.l, row.b]; case 'b': return [col.c, row.b]; case 'br': return [col.r, row.b];
      default: return [text.x >= anchor.x ? col.l : col.r, row.m];
    }
  };
  //
  // A SCREEN NOTE ON A SHEET IS LOCKED TO ITS PRINTED SIZE (jb, 19 Nov: "when
  // i zoom in and out the annotation and rm size text changes size. it should
  // be locked to the size it will print"). `inkScale` is the sheet's zoom over
  // its print zoom, as the dimensions take it: 1 at print, PDF and DXF and on
  // MODEL (which passes none), so a SCREEN note prints at the 12px it always
  // did and the desk view grows and shrinks it with the paper.
  function noteBoxScreen2D(ctx, anchor, text, note, pxPerFt, inkScale, textScale = 1) {
    const k = Number.isFinite(inkScale) && inkScale > 0 ? inkScale : 1;
    const world = Number(note.heightFt) > 0 && Number(pxPerFt) > 0;
    const fontPx = (world ? Number(note.heightFt) * pxPerFt * NOTE_EM_PER_CAP : NOTE_SCREEN_PX * k) * textScale;
    // A DXF note set by its baseline keeps the file's bare block.
    const dxf = !NOTE_NODES.includes(note.node) && typeof note.baseline === 'string' && world;
    const lineH = world ? fontPx * 1.2 : NOTE_LINE_H * k * textScale;
    const padX = dxf ? 0 : world ? fontPx * 0.4 : NOTE_PAD_X * k * textScale;
    const padY = dxf ? 0 : world ? fontPx * 0.25 : 4 * k * textScale;
    const fmt = noteHasFmt(note);
    const wrapEm = dxf ? 0 : noteWrapEm(note);
    ctx.save();
    ctx.font = noteFontCss(note, fontPx);
    let ranges = null;
    if (wrapEm) {
      const shown = noteShown(note);
      const flags = fmt ? noteFlags(note) : null;
      const measure = (a, b) => (flags
        ? noteRunsWidth(ctx, note, fontPx, runsOf(shown, flags, a, b))
        : (ctx.font = noteFontCss(note, fontPx), ctx.measureText(shown.slice(a, b)).width));
      ranges = noteWrapRanges(shown, wrapEm * fontPx + 0.5, measure);
      ctx.font = noteFontCss(note, fontPx);
    }
    const lines = noteLines(note, ranges);
    const runs = fmt ? noteRuns(note, ranges) : null;
    const widths = runs ? runs.map(line => noteRunsWidth(ctx, note, fontPx, line))
      : lines.map(line => ctx.measureText(line).width);
    ctx.restore();
    const width = (wrapEm ? wrapEm * fontPx : Math.max(world ? 0 : 24 * k, ...widths)) + padX * 2;
    const boxHEm = dxf ? 0 : noteBoxHEm(note);
    const height = Math.max(lines.length * lineH, boxHEm * fontPx) + padY * 2;
    const align = ['center', 'right'].includes(note.align) ? note.align : 'left';
    let x0, y0;
    if (dxf) {
      x0 = align === 'center' ? -width / 2 : align === 'right' ? -width : 0;
      y0 = note.baseline === 'top' ? 0
        : note.baseline === 'middle' ? -height / 2
          : note.baseline === 'bottom' ? -height
            : -height + fontPx * 0.25;
    } else {
      [x0, y0] = noteNodeOffset(note.node, width, height, anchor, text);
    }
    const angle = -(Number(note.rot) || 0);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const quad = [[x0, y0], [x0 + width, y0], [x0 + width, y0 + height], [x0, y0 + height]]
      .map(([x, y]) => ({ x: text.x + x * cos - y * sin, y: text.y + x * sin + y * cos }));
    const xs = quad.map(p => p.x), ys = quad.map(p => p.y);
    const left = Math.min(...xs), top = Math.min(...ys);
    // WHERE THE POINTER JOINS THE BLOCK (jb, 13 Dec 2026: "the justification
    // for the text placement also located the pointer end near the text. can
    // we have a seperate justification for where the pointer is attached").
    // A note with no `tie` keeps the leader on its text point, as before; a
    // tie names a point of the block (or AUTO, the middle of the side that
    // faces the tip), and the block itself stays where its NODE put it.
    let leaderFrom = { x: text.x, y: text.y };
    if (!dxf && NOTE_NODES.includes(note.tie)) {
      let tie = note.tie;
      if (tie === 'auto') {
        // The tip in the block's own (unturned) frame.
        const vx = anchor.x - text.x, vy = anchor.y - text.y;
        const ax = vx * cos + vy * sin, ay = -vx * sin + vy * cos;
        tie = ax < x0 ? 'l' : ax > x0 + width ? 'r' : ay < y0 ? 't' : 'b';
      }
      const lx = /l$/.test(tie) ? x0 : /r$/.test(tie) ? x0 + width : x0 + width / 2;
      const ly = /^t/.test(tie) ? y0 : /^b/.test(tie) ? y0 + height : y0 + height / 2;
      leaderFrom = { x: text.x + lx * cos - ly * sin, y: text.y + lx * sin + ly * cos };
    }
    return { ...(world ? { world: true } : {}), dxf, left, top, right: Math.max(...xs), bottom: Math.max(...ys),
      width: Math.max(...xs) - left, height: Math.max(...ys) - top,
      boxW: width, boxH: height, lines, ...(runs ? { runs, widths } : {}),
      fontPx, lineH, padX, padY, align, x0, y0, angle, quad, leaderFrom, ...(wrapEm || boxHEm ? { sized: true } : {}) };
  }
  // THE LEADER'S INK: a note may carry a LINE's weight and style (line-
  // styles.js); one without draws the hairline it always did.
  const noteLeaderInk = (note, env) => {
    const LS = typeof window !== 'undefined' ? window.DraftLineStyles : null;
    const k = env && Number.isFinite(env.inkScale) && env.inkScale > 0 ? env.inkScale : 1;
    if (LS && (note.weight != null || note.style != null)) {
      const s = LS.strokeFor({ weight: note.weight ?? 2, style: note.style ?? 'solid' }, { inkScale: k });
      return { lineWidth: s.lineWidth, dash: s.dash };
    }
    return { lineWidth: 1 * k, dash: [] };
  };
  function drawNoteScreen2D(ctx, anchor, text, note, options = {}, env) {
    const preview = options.preview === true;
    const alpha = preview ? 0.6 : 1;
    const k = env && Number.isFinite(env.inkScale) && env.inkScale > 0 ? env.inkScale : 1;
    const box = noteBoxScreen2D(ctx, anchor, text, note, options.pxPerFt, k, textScaleOf(env));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = env.color;
    ctx.fillStyle = env.color;
    const ink = noteLeaderInk(note, env);
    ctx.lineWidth = ink.lineWidth;
    const head = box.world ? Math.max(6, box.fontPx * 0.75) : 9 * k;
    // THE LEADER, from the text point (the node) -- or the point of the
    // block its POINTER JOINS names -- to the anchor.
    const from = box.leaderFrom;
    if (note.end !== 'none') {
      ctx.setLineDash(preview ? [5, 4] : ink.dash);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(anchor.x, anchor.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (note.end === 'arrow') {
      const angle = Math.atan2(anchor.y - from.y, anchor.x - from.x);
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(anchor.x - head * Math.cos(angle - 0.3), anchor.y - head * Math.sin(angle - 0.3));
      ctx.lineTo(anchor.x - head * Math.cos(angle + 0.3), anchor.y - head * Math.sin(angle + 0.3));
      ctx.closePath();
      ctx.fill();
    } else if (note.end === 'dot') {
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, Math.max(2 * k, head / 3), 0, Math.PI * 2);
      ctx.fill();
    }
    // THE BLOCK, turned about its text point. An unturned block is drawn
    // in screen px straight off, so the box a page hit-tests by is the box
    // the painter draws, to the pixel.
    let x0 = box.x0, y0 = box.y0;
    if (box.angle) { ctx.translate(text.x, text.y); ctx.rotate(box.angle); } else { x0 += text.x; y0 += text.y; }
    ctx.lineWidth = 1 * k;
    const { boxW, boxH, lineH, padX, padY, lines } = box;
    if (note.fill || note.outline) {
      const radius = Math.min(Math.max(0, Number(note.bullnose) || 0), boxH / 2, boxW / 2);
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x0, y0, boxW, boxH, radius);
      else ctx.rect(x0, y0, boxW, boxH);
      if (note.fill) {
        ctx.save();
        // OPAQUE WHITE (jb, 14 Dec 2026: "makes within the box OPAUQE WHITE
        // or TRANSPARENT ... so the user can block out background lines").
        // Solid paper: the old 85% MASK let the lines behind show through,
        // and every MASK note reads as OPAQUE WHITE now.
        ctx.globalAlpha = alpha;
        ctx.fillStyle = env.fillColor;
        ctx.fill();
        ctx.restore();
      }
      if (note.outline) ctx.stroke();
    }
    // Too small to read is not drawn: a DXF zoomed far out holds thousands.
    if (box.fontPx >= 2) {
      ctx.fillStyle = env.color;
      ctx.font = noteFontCss(note, box.fontPx);
      ctx.textAlign = box.align;
      const x = box.align === 'left' ? x0 + padX : box.align === 'right' ? x0 + boxW - padX : x0 + boxW / 2;
      if (box.runs) {
        // Run by run, each in its own face, set from the line's own start.
        ctx.textAlign = 'left';
        ctx.textBaseline = box.dxf ? 'top' : 'middle';
        ctx.lineWidth = Math.max(0.75 * k, box.fontPx * 0.07);
        box.runs.forEach((runs, i) => {
          const w = box.widths[i] || 0;
          let rx = box.align === 'left' ? x : box.align === 'right' ? x - w : x - w / 2;
          const ry = box.dxf ? y0 + i * lineH : y0 + padY + lineH * i + lineH / 2;
          // The underline sits just under the letters' foot.
          const uy = box.dxf ? ry + box.fontPx * 0.86 : ry + box.fontPx * 0.4;
          runs.forEach(run => {
            ctx.font = noteRunFontCss(note, box.fontPx, run);
            const rw = ctx.measureText(run.text).width;
            ctx.fillText(run.text, rx, ry);
            if (run.u && run.text.trim()) {
              ctx.beginPath();
              ctx.moveTo(rx, uy);
              ctx.lineTo(rx + rw, uy);
              ctx.stroke();
            }
            rx += rw;
          });
        });
      } else if (box.dxf) {
        ctx.textBaseline = 'top';
        lines.forEach((line, i) => ctx.fillText(line, x, y0 + i * lineH));
      } else {
        ctx.textBaseline = 'middle';
        lines.forEach((line, i) => ctx.fillText(line, x, y0 + padY + lineH * i + lineH / 2));
      }
    }
    ctx.restore();
  }


  // ─── Notes on the stair workspace ─────────────────────────────────────────
  // The committed notes for this stair, the anchor being placed, and the one
  // being typed. Positions come from the frame's pane projections, because a
  // stair note lives in pane coordinates -- section or plan -- rather than on
  // the drawing.
  //
  // paintNote is drawNoteScreen2D directly: inside the module a painter calls
  // its neighbour rather than going back out through the page.
  function drawStairNotes2D(ctx, frame, env) {
    const paintNote = (a, t, n, o) => drawNoteScreen2D(ctx, a, t, n, o || {}, {
      color: env.noteColor, fillColor: env.noteFillColor,
    });
    env.notes
      .filter(note => note.view === 'stair' && note.levelId === frame.stair.levelId)
      .forEach(note => {
        const pane = note.pane === 'plan' ? 'plan' : 'section';
        if (!frame.rects[pane]) return;
        paintNote(frame.paneScreen(pane, note.anchor), frame.paneScreen(pane, note.text), note);
      });
    const anchor = env.anchor;
    if (anchor && anchor.view === 'stair' && frame.rects[anchor.pane]) {
      const a = frame.paneScreen(anchor.pane, anchor.pt);
      const hover = env.hover;
      if (hover && frame.paneAt(hover.x, hover.y) === anchor.pane
        && Math.hypot(hover.x - a.x, hover.y - a.y) > 1) {
        paintNote(a, hover, env.previewStyle('…'), { preview: true });
      } else {
        ctx.save();
        ctx.strokeStyle = env.noteColor;
        ctx.beginPath(); ctx.arc(a.x, a.y, 4, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }
    const pending = env.pending;
    if (pending && pending.view === 'stair' && frame.rects[pending.pane] && env.noteEditor) {
      paintNote(
        frame.paneScreen(pending.pane, pending.anchor),
        frame.paneScreen(pending.pane, pending.text),
        env.previewStyle(env.noteDraft.trim() || '…'),
        { preview: true },
      );
    }
  }

  // ─── The drafter's cuts ───────────────────────────────────────────────────
  // A cut is a section line: a dashed run across the plan with a labelled
  // bubble at each end wearing a filled triangle that points the way the view
  // looks. TWO painters, not one, and the reason is paint order rather than
  // taste — on the page these two are separated by the elevation-mark grab
  // handles, so fusing them here would lift the in-progress preview above the
  // handles in z-order. The caller keeps them in its own order.
  //
  // What did NOT come with them: the hit regions. The page function these were
  // lifted out of also cleared and rebuilt _eMarkHandleHits and _toyTabHits on
  // the same traversal, which is component state and cannot live in a module
  // whose contract is "no component state, no THREE, no DOM beyond the ctx".
  // Building hit regions is not painting; they are separable concerns that
  // happen to want the same geometry.
  const cutSnap = v => Math.round(v - 0.5) + 0.5;

  // Hairlines land on the half-pixel grid so the dashes stay crisp at any
  // canvas size instead of antialiasing into two washed-out rows.
  function cutDashedSeg(ctx, toS, start, end) {
    const a = toS(start), b = toS(end);
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.moveTo(cutSnap(a.x), cutSnap(a.y));
    ctx.lineTo(cutSnap(b.x), cutSnap(b.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Direction choice previews as the mark itself: a small blank bubble wearing
  // the tucked triangle, one per side, each pointing the way that side's view
  // would look. The cursor's side glows.
  function cutChoiceMark(ctx, toS, mid, dir, hot) {
    const mS = toS(mid);
    const dS = toS({ x: mid.x + dir.x, y: mid.y, z: mid.z + dir.z });
    let vx = dS.x - mS.x, vy = dS.y - mS.y;
    const vLen = Math.hypot(vx, vy) || 1;
    vx /= vLen; vy /= vLen;
    const ux = -vy, uy = vx;
    const R = 6, ink = hot ? '#ff3366' : '#994466';
    const cx = mS.x + vx * 18, cy = mS.y + vy * 18;
    const reach = R + 6, wing = R + 4, back = 2;
    ctx.beginPath();
    ctx.moveTo(cx + vx * reach, cy + vy * reach);
    ctx.lineTo(cx - ux * wing - vx * back, cy - uy * wing - vy * back);
    ctx.lineTo(cx + ux * wing - vx * back, cy + uy * wing - vy * back);
    ctx.closePath();
    ctx.fillStyle = ink; ctx.fill();
    ctx.strokeStyle = ink;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.stroke();
  }

  // The committed cuts: every standard elevation plus every cut the drafter
  // has placed. env.lineSpan runs a hand-placed cut clear across the plan --
  // a section line never dies halfway through the house -- while the standard
  // elevations already sit in the gap outside the walls and keep their ends.
  function drawCutMarks2D(ctx, toS, env) {
    const bubbleMark = cut => {
      const y = cut.elev + 0.02;
      let start = { x: cut.startPt.x, y, z: cut.startPt.z };
      let end = { x: cut.endPt.x, y, z: cut.endPt.z };
      // A hand-placed cut draws as an infinite line: it runs clear across the
      // plan whatever the drafter drew — never dying halfway through the
      // house — and stops in the gap between the walls and the first
      // dimension string, landing the bubbles there. The standard elevations
      // already sit in that gap, so they keep their drawn ends.
      if (!cut.auto) {
        const span = env.lineSpan(start, end);
        start = span.start;
        end = span.end;
      }
      cutDashedSeg(ctx, toS, start, end);

      const a = toS(start), b = toS(end);
      const lineLen = Math.hypot(b.x - a.x, b.y - a.y);
      if (lineLen < 2) return;
      const ux = (b.x - a.x) / lineLen, uy = (b.y - a.y) / lineLen;
      // The viewer stands on +dirVec, so the sight line is the opposite way.
      const mid = { x: (start.x + end.x) / 2, y, z: (start.z + end.z) / 2 };
      const mS = toS(mid);
      const vS = toS({ x: mid.x - cut.dirVec.x, y, z: mid.z - cut.dirVec.z });
      let vx = vS.x - mS.x, vy = vS.y - mS.y;
      const vLen = Math.hypot(vx, vy) || 1;
      vx /= vLen; vy /= vLen;

      const R = 8, ink = ctx.strokeStyle;
      [[a, -1], [b, 1]].forEach(([p, side]) => {
        const cx = p.x + ux * side * (R + 2), cy = p.y + uy * side * (R + 2);
        if (env.bubbleStyle === 'tucked') {
          // Triangle first, tucked behind the circle — but wide enough that
          // all three points clear the rim: the apex shows in the view
          // direction and both back corners poke out either side, so the
          // whole triangle reads instead of a lone spike.
          const reach = R + 8, wing = R + 6, back = 2;
          ctx.beginPath();
          ctx.moveTo(cx + vx * reach, cy + vy * reach);
          ctx.lineTo(cx - ux * wing - vx * back, cy - uy * wing - vy * back);
          ctx.lineTo(cx + ux * wing - vx * back, cy + uy * wing - vy * back);
          ctx.closePath();
          ctx.fillStyle = ink; ctx.fill();
        }
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
        // The bubble's interior, and it was a literal white. Correct on a light
        // page and only there: MODEL.html's night ground is #1d1f20, so a white
        // disc under #d4788f lettering is a hole punched in the drawing. Same
        // defect as the fixture body fill, and found the same way -- by
        // brace-matching this function rather than trusting a one-colour audit,
        // which had cleared cut marks as "one hardcode" twice.
        ctx.fillStyle = env.bubbleFill; ctx.fill();
        ctx.stroke();
        if (env.bubbleStyle === 'proud') {
          const tx = cx + vx * R, ty = cy + vy * R;
          ctx.beginPath();
          ctx.moveTo(tx + vx * 8, ty + vy * 8);
          ctx.lineTo(tx - vy * 5.5, ty + vx * 5.5);
          ctx.lineTo(tx + vy * 5.5, ty - vx * 5.5);
          ctx.closePath();
          ctx.fillStyle = ink; ctx.fill();
        }
        // The circle never grows: long names shrink their letters to fit.
        const label = cut.name || '';
        let fontPx = 10;
        ctx.font = `600 ${fontPx}px "Barlow Condensed", system-ui, sans-serif`;
        const maxW = (R - 1.5) * 2;
        const w = ctx.measureText(label).width;
        if (w > maxW) {
          fontPx = Math.max(5, Math.floor(fontPx * maxW / w * 10) / 10);
          ctx.font = `600 ${fontPx}px "Barlow Condensed", system-ui, sans-serif`;
        }
        ctx.fillStyle = ink;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, cx, cy + 0.5);
      });
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    };
    ctx.save();
    ctx.lineWidth = 1;
    // THE CUT INK, now the page's rather than the painter's. #b04060 IS the day
    // value of palette.js's draw-cut, so the light page does not move; night
    // gets #d4788f, which is the whole point.
    //
    // NO FALLBACK on either colour, deliberately. A `|| '#b04060'` would let a
    // caller keep the literal by saying nothing, which is the drift this
    // removes. Note `const ink = ctx.strokeStyle` above reads back whatever is
    // set here, so this one assignment carries the triangles and the lettering
    // too -- do not add a third env key for them.
    ctx.strokeStyle = env.cutColor;
    ctx.fillStyle = env.cutColor;
    [...env.autoCuts, ...env.cuts].forEach(bubbleMark);
    ctx.restore();
  }

  // The cut being placed: the rubber-band line, and once both ends are down,
  // the two direction bubbles the drafter picks between.
  function drawCutPreview2D(ctx, toS, env) {
    ctx.save();
    const phase = env.phase;
    if (phase !== 'idle' && env.cutStart) {
      const y = (env.drawElev || 0) + 0.05;
      const start = { x: env.cutStart.x, y, z: env.cutStart.z };
      const pending = phase === 'placing' ? env.snapPt : env.cutEnd;
      if (pending) {
        const end = { x: pending.x, y, z: pending.z };
        ctx.strokeStyle = '#994466';
        ctx.fillStyle = '#994466';
        cutDashedSeg(ctx, toS, start, end);
        if (phase === 'choosing' && env.dirLeft && env.dirRight) {
          const mid = { x: (start.x + end.x) / 2, y, z: (start.z + end.z) / 2 };
          cutChoiceMark(ctx, toS, mid, env.dirLeft,  env.hoverSide === 'left');
          cutChoiceMark(ctx, toS, mid, env.dirRight, env.hoverSide === 'right');
        }
      }
    }
    ctx.restore();
  }

  // ── AN OPENING IN A WALL, in plan ────────────────────────────────────────
  //
  // Lifted from MODEL.dc.html:7646 unchanged in what it draws. It lived on the
  // page and the page is not the only thing that draws plans: the cut views
  // and LAYOUT's sheets want the same window, and a painter that lives in one
  // page is the five-copies mistake this module exists against.
  //
  // THE GEOMETRY IS RESOLVED BY THE CALLER and passed in, the way drawColumn2D
  // takes its footing. Which corners an opening has is geometry-2d.js's answer
  // (openingGeometry), and it needs the host wall, its thickness rule and the
  // page's pixel size -- three things a painter has no business knowing. A
  // painter that fetched them would answer differently from the page that owns
  // the answer.
  //
  // THE TWO COLOURS COME FROM env, with the old page's literals as fallbacks.
  // Its gap fill is #fafafa, chosen to match the renderer's clear colour so
  // the hole reads as paper -- which is exactly right on a page with one skin
  // and exactly wrong on a page with a night ground, where a near-white gap is
  // a bright hole punched through a dark wall. Same fault drawRoof2D was moved
  // off. MODEL.dc.html has no night skin, keeps the literals through these
  // fallbacks, and is untouched.
  // The door styles this painter draws; anything else is drawn as a single.
  // Not exported -- coverage() in the render harness treats every export as
  // a painter. proto/door-style-harness.js holds it to drawing-format.js's.
  const DOOR_STYLES_DRAWN = Object.freeze(['single', 'french', 'pocket', 'barn', 'slide', 'bypass', 'garden', 'sidelight', 'opening']);
  // A GARDEN's door leaf, out of its whole width: the stored window share
  // when it leaves the leaf room, half otherwise -- drawing-format.js's rule.
  const gardenDoorFt = (opening, total) => {
    const stored = Number(opening.gardenWindowWidth);
    const windowFt = Number.isFinite(stored) && stored > 0 && stored < total - 1 / 12 ? stored : total / 2;
    return total - windowFt;
  };

  // A SIDELIGHT's panels from the hinge jamb, geometry-2d's sidelightPanelsFt
  // rule copied here because this painter loads with nothing else (as the
  // garden's share above is). door-style-harness holds the two together.
  const sidelightPanelsFt = opening => {
    const total = Number(opening.width) || 0;
    const sides = ['latch', 'hinge', 'both'].includes(opening.sidelightSides) ? opening.sidelightSides : 'latch';
    const n = sides === 'both' ? 2 : 1;
    const fits = l => l > 0 && total - n * l >= 1;
    const stored = Number(opening.sidelightWidth);
    const lightFt = fits(stored) ? stored : fits(14 / 12) ? 14 / 12 : total / 4;
    const doorFt = total - n * lightFt;
    return sides === 'latch' ? [['door', 0, doorFt], ['light', doorFt, total]]
      : sides === 'hinge' ? [['light', 0, lightFt], ['door', lightFt, total]]
        : [['light', 0, lightFt], ['door', lightFt, lightFt + doorFt], ['light', lightFt + doorFt, total]];
  };

  // ── A WINDOW IN A FOUNDATION WALL, PLAN BY PLAN (jb, 2 Dec 2026) ───────
  //
  // "how they are drawn on the foundation plan is how they should look in
  // the basement plan. in the foundation plan just put a hole in the
  // foundation wall where the window is located don't show the frame."
  //
  // So on FOUNDATION (env.slicePlan 'fdn') a window is a HOLE: the gap and
  // its two jambs, no glass and no frame; on BASEMENT it is the whole window.
  // Either way the hole spans only the slices that plan DRAWS -- the stock
  // 8" CONC + 2X6 BSMT shows its concrete alone on FOUNDATION, and a hole cut
  // across its hidden lining would draw jambs on bare floor.
  const shownBandGeometry = (geoInfo, env) => {
    const WT = typeof window !== 'undefined' ? window.DraftWallTypes : null;
    const wall = geoInfo.wall;
    if (!env.slicePlan || !wall || !WT?.isCustomWall || !WT.sliceShows || !WT.isCustomWall(wall)) return geoInfo;
    const def = WT.wallTypeOf(wall);
    if (!def || !Array.isArray(def.layers) || !def.layers.length) return geoInfo;
    const layers = wall.sliceFlip === true && def.user ? [...def.layers].reverse() : def.layers;
    let at = 0, lo = null, hi = null;
    layers.forEach(layer => {
      const to = at + layer.in / 12;
      if (WT.sliceShows(layer, env.slicePlan)) { if (lo == null) lo = at; hi = to; }
      at = to;
    });
    const total = at;
    if (lo == null || (lo < 1e-6 && hi > total - 1e-6)) return geoInfo;
    const trim = ([a, b]) => {
      const run = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const ux = (b.x - a.x) / run, uz = (b.z - a.z) / run;
      const pad = Math.max(0, (run - total) / 2);
      const P = d => ({ ...a, x: a.x + ux * d, z: a.z + uz * d });
      return [P(lo), P(hi + 2 * pad)];
    };
    const jambs = geoInfo.jambs.map(trim);
    const across = (lo + hi) / 2 + Math.max(0, (Math.hypot(geoInfo.jambs[0][1].x - geoInfo.jambs[0][0].x,
      geoInfo.jambs[0][1].z - geoInfo.jambs[0][0].z) - total) / 2);
    const mid = ([a, b]) => {
      const run = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { ...a, x: a.x + (b.x - a.x) / run * across, z: a.z + (b.z - a.z) / run * across };
    };
    const glazing = [mid(geoInfo.jambs[0]), mid(geoInfo.jambs[1])];
    // The faces of the slices this plan shows, pad left off.
    const faceAt = d => geoInfo.jambs.map(([a, b]) => {
      const run = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const pad = Math.max(0, (run - total) / 2);
      return { ...a, x: a.x + (b.x - a.x) / run * (pad + d), z: a.z + (b.z - a.z) / run * (pad + d) };
    });
    return {
      ...geoInfo,
      faces: [faceAt(lo), faceAt(hi)],
      corners: [jambs[0][0], jambs[1][0], jambs[1][1], jambs[0][1]],
      jambs,
      glazing,
      center: { ...geoInfo.center, x: (glazing[0].x + glazing[1].x) / 2, z: (glazing[0].z + glazing[1].z) / 2 },
    };
  };

  // A window always; a door only when it is an outside one -- typed EXT,
  // or, for a door drawn before doors had a type, hung in an outside wall
  // (one whose drawn line is a face, refLine left / right).
  const showsWallBelow = (opening, geoInfo) => {
    if (!opening) return false;
    if (opening.type === 'window') return true;
    if (opening.type !== 'door' || opening.garage === true || opening.doorType === 'garage') return false;
    if (opening.doorStyle === 'opening') return false;
    if (opening.doorType === 'ext') return true;
    if (opening.doorType === 'int') return false;
    const ref = geoInfo && geoInfo.wall && geoInfo.wall.refLine;
    return ref === 'left' || ref === 'right';
  };

  function drawOpening2D(ctx, toS, opening, options = {}, env = {}) {
    if (!options.geometry) return;
    const geoInfo = opening.type === 'window' ? shownBandGeometry(options.geometry, env) : options.geometry;
    // A WINDOW ON THE FOUNDATION PLAN IS ONLY ITS HOLE (jb, 2 Dec 2026).
    const holeOnly = opening.type === 'window' && env.slicePlan === 'fdn'
      && (geoInfo.wall?.view || 'plan') === 'foundation';
    const { preview = false, selected = false } = options;
    const ink = env.openingColor || '#1d1f20';
    const gap = env.openingGapColor || '#fafafa';
    const selectColor = env.selectColor || '#5980a6';
    const pts = geoInfo.corners.map(toS);
    ctx.save();
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    // MULTIPLIED, not set: a caller fading the whole pass (MODEL's paired
    // half-level, at half strength) must fade the openings with it.
    ctx.globalAlpha *= preview ? 0.75 : 1;
    ctx.fillStyle = gap;
    ctx.fill();
    ctx.strokeStyle = preview ? atAlpha(ink, 0.5) : ink;
    ctx.lineWidth = 1.5;
    geoInfo.jambs.forEach(([a, b]) => {
      const sa = toS(a), sb = toS(b);
      ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); ctx.stroke();
    });
    // ── THE WALL BELOW, SEEN ACROSS THE OPENING (jb, 12 Dec 2026) ────────
    //
    // "on the windows and ext doors can we show the wall lines below (the
    // ext and int lines, can make them gray or lighterweight" -- "about
    // 5.5" apart parallel", "more in the basement". The plan is cut above
    // the sill, so the wall under a window is seen, not cut: its two faces
    // run across the hole at the wall's own thickness, in a thin grey line
    // that reads as BELOW and never fights the window. An outside door's
    // threshold is drawn the same. An inside door is a gap to the floor and
    // gets none; a garage door neither (the slab runs through). A cased
    // OPENING keeps its own dashed header lines instead.
    if (showsWallBelow(opening, geoInfo)) {
      const faces = geoInfo.faces || [[geoInfo.corners[0], geoInfo.corners[1]],
        [geoInfo.corners[3], geoInfo.corners[2]]];
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.globalAlpha *= 0.55;   // grey on any skin, whatever form its ink takes
      ctx.lineWidth = 0.75;
      faces.forEach(([a, b]) => {
        const sa = toS(a), sb = toS(b);
        ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); ctx.stroke();
      });
      ctx.restore();
    }
    // A basement window set to the depth of the wall over it (jb, 3 Dec
    // 2026): its panes and frame blocks in that wall's plane, the rest of
    // the concrete the open return round it.
    const unit = opening.type === 'window' && options.geometry.unit ? options.geometry.unit : null;
    const [gwa, gwb] = unit ? unit.glazing : geoInfo.glazing;
    const glazeRun = Math.hypot(gwb.x - gwa.x, gwb.z - gwa.z) || 1;
    const gux = (gwb.x - gwa.x) / glazeRun, guz = (gwb.z - gwa.z) / glazeRun;
    const gnx = -guz, gnz = gux;
    if (opening.type === 'window' && !holeOnly) {
      // Double-glazed unit: two panes 1/2" apart on the wall centreline, with
      // 2"-wide frame blocks at each jamb reaching 1/2" past both wall faces.
      ctx.lineWidth = 1.25;
      [0.375 / 12, -0.375 / 12].forEach(off => {
        const a = toS({ x: gwa.x + gnx * off, z: gwa.z + gnz * off });
        const b = toS({ x: gwb.x + gnx * off, z: gwb.z + gnz * off });
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      });
      const halfDepth = unit ? unit.halfDepth : Math.max(...geoInfo.corners.map(corner =>
        Math.abs((corner.x - geoInfo.center.x) * gnx + (corner.z - geoInfo.center.z) * gnz)));
      const poke = halfDepth + 0.5 / 12;
      const frameAlong = 2 / 12;
      [[gwa, 1], [gwb, -1]].forEach(([end, sgn]) => {
        const quad = [
          { x: end.x + gnx * poke, z: end.z + gnz * poke },
          { x: end.x - gnx * poke, z: end.z - gnz * poke },
          { x: end.x + gux * sgn * frameAlong - gnx * poke, z: end.z + guz * sgn * frameAlong - gnz * poke },
          { x: end.x + gux * sgn * frameAlong + gnx * poke, z: end.z + guz * sgn * frameAlong + gnz * poke },
        ].map(toS);
        ctx.beginPath();
        ctx.moveTo(quad[0].x, quad[0].y); ctx.lineTo(quad[1].x, quad[1].y);
        ctx.lineTo(quad[2].x, quad[2].y); ctx.lineTo(quad[3].x, quad[3].y);
        ctx.closePath(); ctx.stroke();
      });
      // ── A DOUBLE OR TRIPLE CASEMENT SHOWS ITS MULLIONS ON PLAN TOO ──────
      //
      // jb, 27 Nov 2026: "the DOUBLE option isn't working". The elevation
      // barred a double from the start but the plan drew every window the
      // same, so picking DOUBLE on a plan changed nothing a drafter could
      // see. Each mullion is a 2" frame block like the jamb blocks, at the
      // pane divisions (the half for a double, the thirds for a triple),
      // filled first so the panes read as stopping at it.
      const panes = opening.casement === 'triple' ? 3 : opening.casement === 'double' ? 2 : 1;
      if (panes > 1 && glazeRun > frameAlong * (2 + 1.5 * panes)) {
        for (let k = 1; k < panes; k += 1) {
          const s = glazeRun * k / panes;
          const quad = [[-1, 1], [-1, -1], [1, -1], [1, 1]].map(([a, t]) => toS({
            x: gwa.x + gux * (s + a * frameAlong / 2) + gnx * poke * t,
            z: gwa.z + guz * (s + a * frameAlong / 2) + gnz * poke * t,
          }));
          ctx.beginPath();
          quad.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.closePath();
          ctx.fillStyle = gap;
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    if (opening.type === 'door' && !opening.garage) {
      // ── THE DOOR, BY STYLE (Movie, 1 Oct) ─────────────────────────────
      //
      // EVERY STYLE IS DRAWN IN ONE FRAME: A is the hinge jamb, u runs from
      // it to the latch jamb, n is the side the leaf swings to, and
      // P(s, t) = A + u*s + n*t in world feet. With neither flip set, A is
      // the jamb nearer the wall's start and n is the left of the wall's
      // direction -- exactly where the single door has always been drawn,
      // so an old drawing looks as it did. FLIP HINGE swaps the jambs,
      // FLIP SWING swaps the side; the pocket, the barn track and a GARDEN's
      // leaf all follow the hinge, as Movie asked.
      //
      // THE STYLE LIST IS THIS FILE'S OWN, because this painter loads with
      // nothing else on the page (proto/render-2d-harness.js runs it bare).
      // proto/door-style-harness.js holds it to drawing-format.js's.
      const style = DOOR_STYLES_DRAWN.includes(opening.doorStyle) ? opening.doorStyle : 'single';
      const flipH = opening.hingeFlip === true;
      const flipS = opening.swingFlip === true ? -1 : 1;
      const A = flipH ? gwb : gwa;
      const ux = flipH ? -gux : gux, uz = flipH ? -guz : guz;
      const nx = gnx * flipS, nz = gnz * flipS;
      const W = glazeRun;
      const IN = 1 / 12;
      const P = (sAlong, tAcross) => toS({
        x: A.x + ux * sAlong + nx * tAcross, z: A.z + uz * sAlong + nz * tAcross,
      });
      const h = Math.max(...geoInfo.corners.map(corner =>
        Math.abs((corner.x - geoInfo.center.x) * gnx + (corner.z - geoInfo.center.z) * gnz)));
      const line = (a, b) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
      const box = (s0, s1, t0, t1) => {
        const q = [P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1)];
        ctx.beginPath(); q.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath(); ctx.stroke();
      };
      // A leaf standing open off a hinge at s = sHinge, `len` long, toward
      // +s (dir 1) or -s (dir -1), and the quarter arc back to where it
      // closes. The single door is exactly this call with (0, W, 1).
      // 2D OPEN ANGLE (jb, 1 Dec 2026): 90 is square to the wall, as every
      // door has always been drawn; 0 is shut in the opening; 175 is as far
      // as it goes, nearly back flat on the wall.
      const openRaw = Number(opening.openAngle);
      const openDeg = opening.openAngle == null || opening.openAngle === '' || !Number.isFinite(openRaw)
        ? 90 : Math.min(175, Math.max(0, openRaw));
      const openRad = openDeg * Math.PI / 180;
      const swing = (sHinge, len, dir, side = 1) => {
        const hinge = P(sHinge, 0);
        const tip = openDeg === 90 ? P(sHinge, side * len)
          : P(sHinge + dir * len * Math.cos(openRad), side * len * Math.sin(openRad));
        const latch = P(sHinge + dir * len, 0);
        ctx.lineWidth = 1.5;
        line(hinge, tip);
        const r = Math.hypot(tip.x - hinge.x, tip.y - hinge.y);
        const a0 = Math.atan2(tip.y - hinge.y, tip.x - hinge.x);
        const a1 = Math.atan2(latch.y - hinge.y, latch.x - hinge.x);
        let sweep = a1 - a0;
        while (sweep > Math.PI) sweep -= 2 * Math.PI;
        while (sweep < -Math.PI) sweep += 2 * Math.PI;
        if (!(openDeg > 0)) return;
        ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.arc(hinge.x, hinge.y, r, a0, a0 + sweep, sweep < 0); ctx.stroke();
      };
      // A jamb frame block, `along` deep into the opening from s = sAt.
      const frame = (sAt, along) => box(sAt, sAt + along, -(h + 0.5 * IN), h + 0.5 * IN);
      if (style === 'opening') {
        // AN OPENING (jb, 8 Dec 2026): no leaf and no swing, only the hole
        // and its header over it -- dashed across both wall faces, as a
        // cased opening is drafted. Square or rounded, the plan is the same.
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        line(P(0, -h), P(W, -h));
        line(P(0, h), P(W, h));
        ctx.setLineDash([]);
      } else if (style === 'french') {
        // Two leaves, each hung at its own jamb, meeting in the middle.
        // OPPOSITE SWING (jb, 26 Dec 2026): the far leaf goes the other
        // way, so whichever side you come from, the leaf on your right
        // swings away from you -- the way a corridor's pair has to.
        swing(0, W / 2, 1);
        swing(W, W / 2, -1, opening.oppositeSwing === true ? -1 : 1);
      } else if (style === 'pocket') {
        // The pocket: a dashed cavity inside the wall, one door's width past
        // the hinge jamb. The slab is drawn half way out of it.
        const c = Math.min(h * 0.6, 1 * IN);
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        box(-W, 0, -c, c);
        ctx.setLineDash([]);
        ctx.lineWidth = 1.5;
        box(-W / 2, W / 2, -0.6875 * IN, 0.6875 * IN);
      } else if (style === 'barn') {
        // The track rides the swing face past the hinge jamb, and the leaf
        // hangs on it parked open beside the opening.
        ctx.lineWidth = 1.25;
        line(P(-W - 2 * IN, h + 2.75 * IN), P(W + 2 * IN, h + 2.75 * IN));
        ctx.lineWidth = 1.5;
        box(-W - 2 * IN, 2 * IN, h + 0.75 * IN, h + 2.25 * IN);
      } else if (style === 'slide') {
        // A patio slider: framed, two glass panels overlapping at the
        // middle, the one at the hinge jamb the one that slides.
        ctx.lineWidth = 1.25;
        frame(0, 2 * IN);
        frame(W - 2 * IN, 2 * IN);
        const half = W / 2 + 1 * IN;
        box(2 * IN, half, -1.75 * IN, -0.5 * IN);
        box(W - half, W - 2 * IN, 0.5 * IN, 1.75 * IN);
      } else if (style === 'bypass') {
        // A closet bypass: two slabs on two tracks, overlapping an inch.
        ctx.lineWidth = 1.5;
        const half = W / 2 + 0.5 * IN;
        box(0, half, -1.5625 * IN, -0.1875 * IN);
        box(W - half, W, 0.1875 * IN, 1.5625 * IN);
      } else if (style === 'garden') {
        // One unit: a door leaf at the hinge jamb and a fixed window beside
        // it. The door wears the wider frame, the window the thinner one
        // and more glass.
        const doorFt = gardenDoorFt(opening, W);
        swing(0, doorFt, 1);
        ctx.lineWidth = 1.25;
        frame(0, 2 * IN);
        frame(doorFt - 0.75 * IN, 1.5 * IN);
        frame(W - 1 * IN, 1 * IN);
        [0.375 * IN, -0.375 * IN].forEach(t => line(P(doorFt + 0.75 * IN, t), P(W - 1 * IN, t)));
      } else if (style === 'sidelight') {
        // THE LEAF AND ITS LIGHTS (Movie, 24 Oct: "like a window beside the
        // leaf"): the leaf swings in its own span, hung at its hinge-side
        // edge; each light is fixed glass -- two panes, the window's own --
        // with a jamb block between it and the leaf.
        ctx.lineWidth = 1.25;
        frame(0, 2 * IN);
        frame(W - 2 * IN, 2 * IN);
        sidelightPanelsFt(opening).forEach(([kind, s0, s1]) => {
          if (kind === 'door') { swing(s0, s1 - s0, 1); ctx.lineWidth = 1.25; return; }
          [0.375 * IN, -0.375 * IN].forEach(t => line(P(s0 + 0.75 * IN, t), P(s1 - 0.75 * IN, t)));
          if (s0 > 0.01) frame(s0 - 0.75 * IN, 1.5 * IN);
          if (s1 < W - 0.01) frame(s1 - 0.75 * IN, 1.5 * IN);
        });
      } else {
        swing(0, W, 1);
      }
    }
    if (!env.isPrinting) {
      // Centre grab point -- the dimension / snap anchor.
      const c = toS(geoInfo.center);
      ctx.fillStyle = preview ? atAlpha(selectColor, 0.85) : ink;
      ctx.beginPath(); ctx.arc(c.x, c.y, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    if (selected) {
      ctx.strokeStyle = selectColor; ctx.lineWidth = 2;
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
  }

  // ── MASONRY ON THE PLAN (jb, 27 Nov 2026) ──────────────────────────────
  //
  // A plan is cut about four feet up, and what it cuts through outside an
  // outside wall is the cladding. Siding and stucco are half an inch, which no
  // plan scale shows and no drafter draws; brick and stone are two to five
  // inches and are drawn, as a second line outside the wall with the space
  // between hatched. So: any finish 2" or thicker that the wall wears at the
  // cut height (its base or a band reaching it), from the wall's outside
  // face outward, its own thickness (the house's, wall-types.js finishById).
  //
  // THE OUTSIDE IS THE REFERENCE LINE: an outside wall keeps its drawn line
  // on its exterior face (refLine 'left' / 'right'); a centre-line partition
  // wears none. At an OUTSIDE corner the veneer runs on past the wall's end by
  // its own thickness so the two meet square; at an inside corner it stops.
  const VENEER_MIN_IN = 2;
  const PLAN_CUT_FT = 4;
  const PLAN_SILL_FT = -1.1;   // under the floor package, where the cladding starts
  function drawFinishVeneer2D(ctx, toS, walls, env, openings) {
    const WT = window.DraftWallTypes;
    if (!WT || !WT.finishAtFt || !Array.isArray(walls)) return;
    const list = walls.filter(w => w && w.start && w.end && (w.view || 'plan') === 'plan'
      && (w.refLine === 'left' || w.refLine === 'right'));
    if (!list.length) return;
    const colors = (env && env.colors) || {};
    const edge = colors.wallEdge || '#1d1f20';
    const same = (a, b) => Math.abs(a.x - b.x) < 1e-3 && Math.abs(a.z - b.z) < 1e-3;
    list.forEach(wall => {
      const top = Number(wall.topHeight) > 0 ? Number(wall.topHeight) : 8;
      const lines = { sill: PLAN_SILL_FT, plate: top, head: top };
      if (PLAN_CUT_FT >= top) return;
      const f = WT.finishAtFt(wall, PLAN_CUT_FT, lines);
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      if (!(len > 0.01)) return;
      // A band that does not reach this part of the wall (its side insets)
      // is not cut here; the cut is taken at the wall's middle.
      let id = f.id;
      if (f.band && WT.bandSpan) {
        const sp = WT.bandSpan(f.band, 0, len);
        if (!sp || sp.lo > 0.01 || sp.hi < len - 0.01) id = wall.finish || WT.DEFAULT_FINISH_ID;
      }
      const finish = WT.finishById(id);
      const thIn = Number(finish.thicknessIn) || 0;
      if (thIn < VENEER_MIN_IN) return;
      const th = thIn / 12;
      const ux = (wall.end.x - wall.start.x) / len, uz = (wall.end.z - wall.start.z) / len;
      const nx = -uz, nz = ux;
      const shift = WT.wallLineShiftFt ? WT.wallLineShiftFt(wall) : 0;
      // The body runs +n from a 'left' line and -n from a 'right' one; the
      // veneer runs the other way from the face.
      const out = wall.refLine === 'left' ? -1 : 1;
      const face = shift;   // the line, moved with the body if offset
      const body = -out;
      const outsideCornerAt = end => {
        const far = list.concat(walls).find(o => o !== wall && o && o.start && o.end
          && o.levelId === wall.levelId && (o.view || 'plan') === (wall.view || 'plan')
          && (same(o.start, end) || same(o.end, end)));
        if (!far) return false;
        const other = same(far.start, end) ? far.end : far.start;
        const along = (other.x - end.x) * nx + (other.z - end.z) * nz;
        return along * body > 0.05;   // it turns towards the body: an outside corner
      };
      const extA = outsideCornerAt(wall.start) ? th : 0;
      const extB = outsideCornerAt(wall.end) ? th : 0;
      const at = (t, off) => toS({ x: wall.start.x + ux * t + nx * off, z: wall.start.z + uz * t + nz * off });
      const o0 = face, o1 = face + out * th;
      // CUT AT EVERY DOOR AND WINDOW in the wall, the way the wall is.
      const holes = (Array.isArray(openings) ? openings : [])
        .filter(o => o && o.wallId === wall.id && Number(o.width) > 0)
        .map(o => [Number(o.offset) - Number(o.width) / 2, Number(o.offset) + Number(o.width) / 2])
        .sort((x, y) => x[0] - y[0]);
      const pieces = [];
      let t = -extA;
      holes.forEach(([h0, h1]) => { if (h0 > t + 0.01) pieces.push([t, h0]); t = Math.max(t, h1); });
      if (len + extB > t + 0.01) pieces.push([t, len + extB]);
      pieces.forEach(([ta, tb]) => {
        const pts = [at(ta, o0), at(tb, o0), at(tb, o1), at(ta, o1)];
        ctx.save();
        ctx.beginPath();
        pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.closePath();
        ctx.fillStyle = colors.wall || '#ffffff';
        ctx.fill();
        ctx.save();
        ctx.clip();
        // Masonry's section hatch: close diagonals.
        const xs = pts.map(q => q.x), ys = pts.map(q => q.y);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        ctx.strokeStyle = edge; ctx.globalAlpha = 0.45; ctx.lineWidth = 0.6;
        ctx.beginPath();
        for (let k = x0 - (y1 - y0); k < x1; k += 4) { ctx.moveTo(k, y1); ctx.lineTo(k + (y1 - y0), y0); }
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = edge; ctx.lineWidth = 1;
        ctx.beginPath();
        // The outer line and the two ends; the inner line is the wall's own.
        ctx.moveTo(pts[0].x, pts[0].y);
        [3, 2, 1].forEach(i => ctx.lineTo(pts[i].x, pts[i].y));
        ctx.stroke();
        ctx.restore();
      });
    });
  }

  // ── A PONY WALL ON THE PLAN (jb, 2 Dec 2026) ──────────────────────────
  // "lets make it a more gray line slightly grey and maybe thinner line
  // too": a low wall, under the plan's cut, drawn as its outline only, in a
  // lighter grey and a thinner line than a wall -- and BLUE along the
  // stretches past the floor line ("changes color at the point where it
  // passes the 'FLOOR LEVEL'"). `pieces` are { t0, t1, blue } in feet along
  // the wall (pony-walls.js planPieces); none given is the whole wall, grey.
  // Each piece is filled with the paper first: the wall stands there.
  function drawPonyWall2D(ctx, toS, wall, opts = {}) {
    const { pieces = null, thicknessFt = 3.5 / 12, grey = '#8c8f93', blue = '#2f7fd8', paper = null, lineWidth = 1 } = opts;
    if (!wall || !wall.start || !wall.end) return;
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.001) return;
    const ux = dx / len, uz = dz / len, nx = -uz, nz = ux;
    const G = window.DraftGeometry2D;
    const faces = G && G.wallFaceOffsets ? G.wallFaceOffsets(wall, thicknessFt)
      : { startOff: -thicknessFt / 2, endOff: thicknessFt / 2 };
    const at = (t, off) => toS({ x: wall.start.x + ux * t + nx * off, y: 0, z: wall.start.z + uz * t + nz * off });
    const list = Array.isArray(pieces) ? pieces : [{ t0: 0, t1: len, blue: false }];
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineWidth = lineWidth;
    list.forEach(piece => {
      const t0 = Math.max(0, piece.t0), t1 = Math.min(len, piece.t1);
      if (!(t1 - t0 > 1e-4)) return;
      const q = [at(t0, faces.startOff), at(t1, faces.startOff), at(t1, faces.endOff), at(t0, faces.endOff)];
      ctx.beginPath();
      q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      if (paper) { ctx.fillStyle = paper; ctx.fill(); }
      ctx.strokeStyle = piece.blue ? blue : grey;
      ctx.stroke();
    });
    ctx.restore();
  }

  window.DraftRender2D = Object.freeze({
    drawFixtureSizeMarks2D,
    isWidthOnlyMarked,
    drawFinishVeneer2D,
    snapCounterOffset,
    drawCounters2D,
    counterCorners2D,
    counterCornersOf2D,
    drawWallSeg2D,
    drawPonyWall2D,
    drawRoof2D,
    drawWallTops2D,
    drawShape2D,
    shapeHatches,
    shapeHatchOf,
    shapeHatchInk,
    shapeHatchScaleOf,
    hatchSpacingIn,
    shapeHatchFill2D,
    drawDetailTitle2D,
    shapeDashOf,
    drawFixture2D,
    drawWetFloors2D,
    wetRoomLoops,
    wcTileRooms,
    drawRoomShape2D,
    roomTagLines,
    roomTagLeader,
    roomTagMetrics,
    roomTagBox2D,
    squareSideOf,
    drawRoomTag2D,
    drawUnderlays2D,
    drawGrid2D,
    drawOrigin2D,
    drawStairs2D,
    drawStairWidthMarks2D,
    clipSegToRegion2D,
    clipSegToCover2D,
    coverSeen2D,
    drawFloor2D,
    deckHatch2D,
    drawBoneyardMark2D,
    drawDimension2D,
    archicadFigure2D,
    drawDimTick2D,
    archicadDim2D,
    dimensionDividePoints2D,
    dimensionTextAt2D,
    dimensionTextSize2D,
    dimensionPart2D,
    dimensionTextFrame2D,
    drawOutlines2D,
    strokeSegPath2D,
    traceSegTo2D,
    drawLineArrows2D,
    labelAlongLine2D,
    viewerLeftIsLow,
    sinkBowlSpans,
    sinkBowlsOf,
    sinkRimFtOf,
    upperFrontOff2D,
    upperSpans2D,
    counterSpans2D,
    drawNoteScreen2D,
    noteBoxScreen2D,
    noteFonts, noteNodes, noteEnds, noteFontOf, noteRuns, noteWrapRanges,
    drawStairNotes2D,
    drawCutMarks2D,
    drawCutPreview2D,
    drawBeam2D,
    drawUpperCabinets2D,
    drawOverheadLines2D,
    drawDoorBucks2D,
    drawJoistSpans2D,
    drawJoistCallout2D,
    joistCalloutAt,
    beamTagSides,
    beamSpans,
    beamSpanRuns,
    drawBeamSpanTags2D,
    spanTagAt,
    drawBeamPockets2D,
    drawColumn2D,
    drawPadGroup2D,
    drawOpeningAbove2D,
    drawCeilingMarks2D,
    drawOpening2D,
  });
})();
}
