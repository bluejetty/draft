// THE OBJ / PROP WINDOW'S VIEWS OF ONE PIECE (Movie, 24 Oct): "i'd like to
// be able to click on the FIXTURES / CABINETS and items like that in a
// different window ... then open up the window with the top and side views
// and properties to change down below" -- "call that tab OBJ / PROP".
//
// TOP is the plan symbol, drawn by the page's own painter through `topFrame`
// so the window and the sheet cannot draw a piece two ways. FRONT, LEFT and
// RIGHT are Movie's own traced faces (fixture-profiles.js, the ones a section
// stands in a room), fitted to the piece's real width and depth the way
// cut-view.js fits them: a stretching face scaled, a CABINET run tiled in
// 24" bays. A kind with no traced face draws its plain box at its size.
//
// Standing at the piece facing it, its LEFT is on your left. Seen from that
// side its front is on the viewer's left and the wall on the right; from the
// RIGHT the wall is on the left. A side face's `a` runs out from the wall.
//
// Pure: no page state, so the harness can hold it.
if (!window.DraftObjViews) {
(() => {
  // HOW TALL A PIECE STANDS when it has no traced face to say so.
  const PLAIN_HEIGHT_IN = Object.freeze({ fridge: 70, fridge30: 66, tallcab: 82.75, pantry: 84, closet: 84,
    shower: 80, stall: 80, tub: 20, toilet: 30, washer: 38, dryer: 38, fireplace: 40 });
  const plainHeightIn = kind => PLAIN_HEIGHT_IN[kind] || 36;

  // ONE FACE, IN INCHES: x across the face from 0 to its width, h up from the
  // floor. `view` is 'front', 'left' or 'right'.
  function faceOf(fixture, view, FP) {
    const widthIn = (Number(fixture?.width) || 0) * 12;
    const depthIn = (Number(fixture?.depth) || 0) * 12;
    const spanIn = view === 'front' ? widthIn : depthIn;
    // A BUILT-IN (jb, 29 Nov 2026) draws its own face at its own size: its
    // shelves at their heights, the rod, the side panel's board.
    const FGb = typeof window !== 'undefined' ? window.DraftFixtureGeometry : null;
    const built = FGb?.builtInFace ? FGb.builtInFace(fixture, view === 'front' ? 'front' : 'side') : null;
    if (built) {
      const at = view === 'front' ? (a => spanIn / 2 + a) : view === 'right' ? (a => a) : (a => spanIn - a);
      const each = flats => flats.map(flat => flat.map((v, i) => (i % 2 === 0 ? at(v) : v)));
      const polys = each(built.polys);
      const heightIn = Math.max(1, ...polys.flatMap(flat => flat.filter((v, i) => i % 2 === 1)));
      return { widthIn: spanIn, heightIn, sil: each(built.sil), polys, traced: true };
    }
    // A CORNER (jb, 4 Dec 2026) is an L, its leg 28" off the wall: the side
    // away from its corner end shows the other leg's face and this one's
    // end panel, the corner end the plain side of the leg. From the LEFT you
    // look toward +along, where corner 1 has its corner end.
    if (fixture?.kind === 'cornerbase' && FP?.cornerFace) {
      const c = fixture.corner === -1 ? -1 : 1;
      const which = view === 'front' ? 'front' : (view === 'left') === (c > 0) ? 'open' : 'closed';
      const p = FP.cornerFace(fixture, which);
      const span = p.w;
      const at = view === 'front' ? (a => span / 2 + a) : view === 'right' ? (a => a) : (a => span - a);
      const each = flats => flats.map(flat => flat.map((v, i) => (i % 2 === 0 ? at(v) : v)));
      const polys = each(p.polys);
      const heightIn = Math.max(1, ...polys.flatMap(flat => flat.filter((v, i) => i % 2 === 1)));
      return { widthIn: span, heightIn, sil: each(p.sil), polys, traced: true };
    }
    const profile = FP && (FP.profileOf ? FP.profileOf(fixture, view === 'front' ? 'front' : 'side')
      : FP.profileFor(fixture?.kind, view === 'front' ? 'front' : 'side'));
    // THE FIREPLACE'S FRONT (jb, 27 Nov 2026): its box, the frame round the
    // opening, the glass in it, and the threshold strip on the floor -- the
    // OPENING and THRESHOLD the drafter typed below, so the window shows
    // what they changed. fixture-geometry.js fireplaceParts sizes them.
    const FG = typeof window !== 'undefined' ? window.DraftFixtureGeometry : null;
    if (fixture?.kind === 'fireplace' && view === 'front' && FG?.fireplaceParts) {
      const parts = FG.fireplaceParts(fixture);
      const h = plainHeightIn('fireplace');
      const mid = spanIn / 2, op = parts.opening * 12 / 2, fr = parts.frame * 12;
      const rectIn = (x0, x1, y0, y1) => [x0, y0, x1, y0, x1, y1, x0, y1, x0, y0];
      const box = rectIn(0, spanIn, 0, h);
      const frame = rectIn(mid - op - fr, mid + op + fr, 6, h - 4);
      const glass = rectIn(mid - op, mid + op, 6 + fr, h - 4 - fr);
      const polys = [box, frame, glass];
      if (parts.hearth > 0) {
        const hw = parts.hearthWidth * 12 / 2;
        polys.push(rectIn(mid - hw, mid + hw, 0, 1.5));
      }
      return { widthIn: spanIn, heightIn: h, sil: [box], polys, traced: false };
    }
    // AN ISLAND'S COUNTER (jb, 1 Dec 2026): the top past the cabinet by its
    // own overhang each side, the cabinet (toe kick toward its back, where
    // its doors are) and the 2x4 PONY WALL against its front under it. Seen
    // from the FRONT, the pony wall when it has one, else the cabinet.
    if (fixture?.kind === 'island' && FG?.islandOverhang) {
      const oh = FG.islandOverhang(fixture), wall = FG.islandWallFt(fixture) * 12;
      const top = 36, body = 34.5, kick = 4, kickBack = 3;
      const rectIn = (x0, x1, y0, y1) => [x0, y0, x1, y0, x1, y1, x0, y1, x0, y0];
      const L = oh.left * 12, R = oh.right * 12, B = oh.back * 12, Fr = oh.front * 12;
      let span, polys;
      if (view === 'front') {
        span = L + widthIn + R;
        polys = [rectIn(0, span, body, top), rectIn(L, L + widthIn, wall > 0 ? 0 : kick, body)];
        if (!(wall > 0)) polys.push(rectIn(L, L + widthIn, 0, kick));
      } else {
        // A PENINSULA'S 4" corner deck stands past its back, the top flush
        // over it (jb, 8 Dec 2026; fixture-geometry peninsulaOf).
        const deck = FG.peninsulaOf && FG.peninsulaOf(fixture) ? FG.PENINSULA_DECK_FT * 12 : 0;
        const Bx = Math.max(B, deck);
        span = Bx + depthIn + wall + Fr;
        // x from the back (the wall it stands off) for RIGHT, mirrored for LEFT.
        const at = view === 'right' ? (x => x) : (x => span - x);
        const r = (x0, x1, y0, y1) => { const p = at(x0), q = at(x1); return rectIn(Math.min(p, q), Math.max(p, q), y0, y1); };
        polys = [r(0, span, body, top), r(Bx, Bx + depthIn, kick, body), r(Bx + kickBack, Bx + depthIn, 0, kick)];
        if (deck > 0) polys.push(r(Bx - deck, Bx, kick, body), r(Bx - deck + kickBack, Bx, 0, kick));
        if (wall > 0) polys.push(r(Bx + depthIn, Bx + depthIn + wall, 0, body));
      }
      return { widthIn: span, heightIn: top, sil: polys, polys, traced: false };
    }
    if (!profile) {
      const h = plainHeightIn(fixture?.kind);
      const box = [0, 0, spanIn, 0, spanIn, h, 0, h, 0, 0];
      return { widthIn: spanIn, heightIn: h, sil: [box], polys: [box], traced: false };
    }
    const stretch = FP.stretches(fixture.kind);
    const map = [];
    if (view === 'front') {
      const tile = FP.tileIn ? FP.tileIn(fixture.kind) : null;
      const n = tile ? Math.max(1, Math.round(widthIn / tile)) : 1;
      const bayIn = widthIn / n;
      const k = stretch ? bayIn / profile.w : 1;
      // DOORS IN PAIRS MEET IN THE MIDDLE (jb, 27 Nov: "on the DOUBLE
      // CABINET the 2 door handles should meet in the middle"): the traced
      // door base has its handle on the right, so every second bay is drawn
      // mirrored and its handle lands on its left, against its neighbour's.
      for (let i = 0; i < n; i += 1) {
        const m = i % 2 === 1 ? -k : k;
        map.push(a => (i + 0.5) * bayIn + a * m);
      }
    } else {
      const k = stretch ? depthIn / profile.w : 1;
      // From the RIGHT the wall is on the left; from the LEFT, mirrored.
      map.push(view === 'right' ? (a => a * k) : (a => depthIn - a * k));
    }
    const each = flats => map.flatMap(at => flats.map(flat => {
      const out = [];
      for (let i = 0; i < flat.length; i += 2) out.push(at(flat[i]), flat[i + 1]);
      return out;
    }));
    const polys = each(profile.polys || []);
    const heightIn = Math.max(1, ...polys.flatMap(flat => flat.filter((v, i) => i % 2 === 1)));
    return { widthIn: spanIn, heightIn, sil: each(profile.sil || []), polys, traced: true };
  }

  // DRAWN IN A BOX on the window: fitted whole with a margin, the floor line
  // under it, its width under that and its height beside it in inches.
  const MARGIN_PX = 14;
  function drawFace(ctx, face, box, ink) {
    const w = Math.max(face.widthIn, 1), h = Math.max(face.heightIn, 1);
    const s = Math.min((box.w - MARGIN_PX * 2) / w, (box.h - MARGIN_PX * 2) / h);
    const x0 = box.x + (box.w - w * s) / 2, y0 = box.y + (box.h + h * s) / 2;
    const X = a => x0 + a * s, Y = v => y0 - v * s;
    const trace = flats => {
      ctx.beginPath();
      flats.forEach(flat => {
        for (let i = 0; i < flat.length; i += 2) {
          if (i === 0) ctx.moveTo(X(flat[i]), Y(flat[i + 1])); else ctx.lineTo(X(flat[i]), Y(flat[i + 1]));
        }
      });
    };
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = ink.line;
    ctx.fillStyle = ink.ground;
    trace(face.sil); ctx.fill();
    trace(face.polys); ctx.stroke();
    // THE FLOOR it stands on.
    ctx.beginPath(); ctx.moveTo(box.x + 4, Y(0)); ctx.lineTo(box.x + box.w - 4, Y(0)); ctx.stroke();
    ctx.fillStyle = ink.text;
    ctx.font = "600 9px 'Barlow Condensed', system-ui, sans-serif";
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(`${Math.round(face.widthIn)}`, X(w / 2), Y(0) + 2);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.round(face.heightIn)}`, X(w) + 3, Y(h / 2));
    ctx.restore();
    return { s, x0, y0 };
  }

  // THE TOP VIEW'S MAPPING: world to the box, the piece's own wall along the
  // top of it and its front toward the bottom, fitted whole. `geo` is
  // fixture-geometry's; the page paints through the returned toS.
  // `reach` (an island's counter past its cabinet, fixture-geometry.js
  // islandReach) widens the fit so the whole top shows.
  function topFrame(geo, box, padFt = 0.25, reach = null) {
    const f = geo.frame;
    const o = f.at(0, 0);
    const dir = geo.frontOff >= geo.backOff ? 1 : -1;
    const r = reach || { lo: 0, hi: 0, back: 0, front: 0 };
    const a0 = geo.alongStart - padFt - r.lo, a1 = geo.alongEnd + padFt + r.hi;
    const c0 = geo.backOff - dir * (r.back + (reach ? padFt : 0)), c1 = geo.frontOff + dir * (padFt + r.front);
    const lenA = Math.max(a1 - a0, 0.1), lenC = Math.max(Math.abs(c1 - c0), 0.1);
    const s = Math.min((box.w - MARGIN_PX * 2) / lenA, (box.h - MARGIN_PX * 2) / lenC);
    const x0 = box.x + (box.w - lenA * s) / 2, y0 = box.y + (box.h - lenC * s) / 2;
    const toS = p => {
      const rx = p.x - o.x, rz = p.z - o.z;
      const along = rx * f.ux + rz * f.uz, across = rx * f.nx + rz * f.nz;
      return { x: x0 + (along - a0) * s, y: y0 + (across - c0) * dir * s };
    };
    return { toS, s };
  }

  window.DraftObjViews = Object.freeze({ faceOf, drawFace, topFrame, plainHeightIn });
})();
}
