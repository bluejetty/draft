// Generated section / elevation painter (board #168): the semantic cut view
// shared by the Model Space and the LAYOUT sheets. A cut is a line through
// the plan with a dirVec naming the side the viewer stands on; the painter
// projects the level stack, the walls the cut crosses (sections) or every
// wall face the viewer sees (elevations), floor assemblies, foundation walls
// with footings and slab, garage grade beams / thickened-edge slabs, the
// roof planes with fascia, and the heavy grade line.
//
// Everything the painter reads from a drawing arrives through an explicit
// env — plain accessor functions over either the live Model Space state or
// a saved drawing's JSON — so the module owns no state of its own:
//   floorLevels()            → floor levels bottom-up [{ id, name }]
//   levelAssembly(levelId)   → normalised level assembly (wallHeightFt, ...)
//   levelFloorFt(levelId)    → floor assembly depth in feet
//   levelWallTopFt(levelId, view) → tallest wall top on the level/view
//   footingWidthIn(levelId)  → footing width under that level's walls
//   walls() / roofs() / floors() / fenestrations() → entity collections
//   garageOutlines(levelId)  → garage outlines on a level
//   garageFoundation(garage) → 'gradebeam' | 'thickened' | 'frostwall'
//   buildType()              → the drawing's build type, or null
//   edgeOnOutline(a, b, outline) → true when edge a→b lies on the outline
//   masterPointById(srcId)   → BONEYARD master point or null
//   gableCornerStyle()       → 'flat' | 'return' | 'porkchop' | 'boxed'
//   elevLabel(elev) / ftIn(feet) → formatted construction elevations
//   elevationDatum()         → true when labels read from the datum
if (!window.DraftCutView) {
(() => {
  const geo = () => window.DraftGeometry2D;
  // ONE "SAME POINT" RULE FOR THE WHOLE PAINTER. Two heights, two stations
  // along the cut or two plan points closer than this are the same point; a
  // length shorter than this is no length at all. It is a millionth of a foot:
  // big enough to swallow the rounding a sum of inches picks up in the
  // computer, far too small to swallow anything a drafter drew. The audit of
  // 27 Nov 2026 found the painter deciding "same point" with four different
  // numbers (0.01, 0.001, 1e-6 and 1e-9 ft, plus 1e-7), and a notch 5/8" off
  // a corner is exactly the size of mistake that mix lets through. Every one
  // of those checks now reads this value; all 40 proto houses paint exactly
  // the same strokes in every elevation and section before and after.
  //
  // WHAT IS DELIBERATELY NOT THIS RULE: a probe a hair inside a face to ask
  // what skin is there (lines.plate - 0.01), pixel-sized minimums on screen,
  // straight-line and facing tests that are not distances, and the looser
  // reaches that catch a near miss on purpose (0.05 ft and up, each with its
  // reason written beside it). Those are their own rules, not "same point".
  const SAME_POINT_FT = 1e-6;
  // A FOUNDATION WALL ON A STRIP FOOTING: its base at the footing, or a
  // piece of a stepped wall (jb, 21 Dec 2026), whose footing steps with its
  // base. Any other raised base is a grade beam hung off piles.
  const bearsOnFooting = wall => !(wall && wall.fdnStep === true && wall.fdnHung === true)
    && (!(Number(wall && wall.baseHeight) > SAME_POINT_FT) || !!(wall && wall.fdnStep === true));

  // A WINDOW'S SILL IS THE NUMBER ON ITS RECORD, 0" INCLUDED (jb, 2 Dec 2026:
  // "trying to change the window to 36 height but it isn't working"). The old
  // rule here read `sillHeight > 0 ? sillHeight : 3`, so a window sitting on
  // its floor -- a door switched to WINDOW keeps the door's 0" sill -- was
  // drawn at 3'-0" while the plan tag read the record. The plan said 36 X 80,
  // the elevation drew 36 x 44, and whichever one he typed into, the other
  // still looked wrong. drawing-format.js gives every loaded window a number,
  // so only a record that never had one falls back to the old 3'-0".
  const windowSillFt = (f, fallback = 3) => {
    const sill = f == null ? NaN : Number(f.sillHeight);
    if (f && f.type === 'window' && f.sillHeight != null && Number.isFinite(sill) && sill >= 0) return sill;
    return sill > 0 ? sill : fallback;
  };
  // The style a door is drawn in on an elevation: one of the styles below,
  // or a single for anything else -- a door drawn before styles existed has
  // always been a single.
  const ELEVATION_DOOR_STYLES = Object.freeze(['single', 'french', 'pocket', 'barn', 'slide', 'bypass', 'garden', 'sidelight', 'opening']);
  const elevationDoorStyle = f => (ELEVATION_DOOR_STYLES.includes(f.doorStyle) ? f.doorStyle : 'single');
  // AN OPENING (jb, 8 Dec 2026): a doorway with no door, so no threshold
  // under it, and its head SQUARE or ROUNDED (geometry-2d openingArchOf).
  const isDoorOpening = f => !!f && f.type === 'door' && f.garage !== true && f.doorStyle === 'opening';
  const openingArch = f => {
    const G2 = geo();
    return isDoorOpening(f) && G2 && G2.openingArchOf ? G2.openingArchOf(f) : 'square';
  };
  // The outline of an opening x0..x1 (px), foot yb up to crown yt (px, y
  // down), its head following the arch: a sub-path, closed.
  const openingOutlinePath = (ctx, f, x0, x1, yt, yb, pxPerFt) => {
    const G2 = geo();
    const arch = openingArch(f);
    const wFt = (x1 - x0) / pxPerFt, hFt = (yb - yt) / pxPerFt;
    const head = arch === 'round' && G2 && G2.openingArchProfileFt
      ? G2.openingArchProfileFt(wFt, hFt, 'round', 32) : [{ x: 0, y: hFt }, { x: wFt, y: hFt }];
    ctx.moveTo(x0, yb);
    head.forEach(p => ctx.lineTo(x0 + p.x * pxPerFt, yb - p.y * pxPerFt));
    ctx.lineTo(x1, yb);
    ctx.closePath();
  };
  // ── A WINDOW WITH A SLOPED TOP, ON AN ELEVATION (jb, 11 Dec 2026) ──────
  //
  // The opening from sill to its two shoulders (geometry-2d windowRakeOf),
  // filled, outlined; the frame's border and the glass inside it follow the
  // slope; mullions stand up to the glass's head; the size tag says both
  // heights. `at` is the elevation painter's own numbers for this window.
  const paintSlopedWindow = (ctx, f, at) => {
    const G2 = geo();
    const { ox, ow, uc, du, floor, bottom, level, look, coloured, pxPerFt, Y, C } = at;
    const INK = C.line;
    // The head, in elevation feet, at screen x.
    const xToU = x => {
      // X is linear in u; two samples give its inverse.
      const a = at.X(0), b = at.X(1);
      return (x - a) / (b - a);
    };
    const headAt = x => {
      const along = du !== 0 ? (xToU(x) - uc) / du : 0;
      return Math.min(floor + (Number(f.headHeight) || 0) - G2.windowHeadDropFt(f, along), level.wallTop);
    };
    const xl = ox, xr = ox + ow;
    const yl = Y(headAt(xl)), yr = Y(headAt(xr)), yb = Y(bottom);
    if (!(yb - Math.min(yl, yr) > 1)) return;
    const outline = () => {
      ctx.beginPath();
      ctx.moveTo(xl, yb); ctx.lineTo(xl, yl); ctx.lineTo(xr, yr); ctx.lineTo(xr, yb); ctx.closePath();
    };
    // The frame face inside the rough opening, and the glass inside that:
    // the sloped edge comes down by the inset measured square to it.
    const inset = ((look ? look.frameIn : 2) / 12) * pxPerFt;
    const slope = ow > 0 ? (yr - yl) / ow : 0;
    const down = inset * Math.sqrt(1 + slope * slope);
    const gl = xl + inset, gr = xr - inset, gb = yb - inset;
    const gTopAt = x => yl + (x - xl) * slope + down;
    const roomy = ow > inset * 3 && gb - Math.max(gTopAt(gl), gTopAt(gr)) > inset;
    const glass = () => {
      ctx.beginPath();
      ctx.moveTo(gl, gb); ctx.lineTo(gl, gTopAt(gl)); ctx.lineTo(gr, gTopAt(gr)); ctx.lineTo(gr, gb); ctx.closePath();
    };
    ctx.save();
    ctx.strokeStyle = INK; ctx.lineWidth = 1;
    ctx.fillStyle = coloured ? look.frameColour : C.recess;
    outline(); ctx.fill();
    if (coloured && roomy) { ctx.fillStyle = C.recess; glass(); ctx.fill(); }
    outline(); ctx.stroke();
    if (roomy) {
      glass(); ctx.stroke();
      const panes = f.casement === 'triple' ? 3 : f.casement === 'double' ? 2 : 1;
      const bar = (2 / 12) * pxPerFt;
      if (panes > 1 && ow > inset * 2 + bar * 1.5 * panes) {
        for (let k = 1; k < panes; k += 1) {
          const mx = xl + ow * k / panes;
          const a = mx - bar / 2, b = mx + bar / 2;
          if (coloured) {
            ctx.fillStyle = look.mullionColour;
            ctx.beginPath();
            ctx.moveTo(a, gb); ctx.lineTo(a, gTopAt(a)); ctx.lineTo(b, gTopAt(b)); ctx.lineTo(b, gb); ctx.closePath();
            ctx.fill();
          }
          ctx.beginPath();
          ctx.moveTo(a, gTopAt(a)); ctx.lineTo(a, gb);
          ctx.moveTo(b, gTopAt(b)); ctx.lineTo(b, gb);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
    // ITS SIZE: W 36 X 60/96, the glass's height at the low jamb and the
    // high one, in the middle of the glass under the low shoulder.
    const clipped = uc - at.half < at.uMin - SAME_POINT_FT || uc + at.half > at.uMax + SAME_POINT_FT;
    const FL = window.DraftFenLabels;
    if (clipped || !FL || !at.showFenTags) return;
    const label = FL.fenLabelForOpening(f, { units: at.env.units });
    if (!label) return;
    const lowE = Math.min(headAt(xl), headAt(xr));
    drawSizeTag(ctx, f, label, { x: ox + ow / 2, y: Y((lowE + bottom) / 2), roomPx: ow,
      tallPx: (lowE - bottom) * pxPerFt, du, pxPerFt }, at.opts, C);
  };
  // TEXT AT ITS PRINTED SIZE (Movie, 16 Oct: "can you put it at the exact size
  // that it will PRINT when the layout is PRINTED so the user can adjust it if
  // they need too"). Every font below is written in PAPER PIXELS -- 9px, 10px,
  // 13px at 72 to the inch -- and a sheet drawn at some other zoom has to
  // scale them or the lettering is the one thing on the page that is not to
  // scale. The plan painter has taken `inkScale` since 11 Oct for the same
  // reason ("the DIMENSIONS shouldn't change size when i zoom in and out");
  // this is the elevations and sections catching up.
  //
  // A MODULE VARIABLE RATHER THAN A PARAMETER, deliberately and narrowly: the
  // seven font sites sit in six different helpers, four of them outside
  // drawCutView's closure, and threading an argument through all of them is a
  // bigger change than the fix. A paint is synchronous and single-threaded, so
  // the value set at the top of drawCutView is the value every helper under it
  // reads. If this file is ever refactored, make it an argument.
  let TEXT_SCALE = 1;
  // A SHEET VIEWPORT'S TEXT SIZE (jb, 25 Dec 2026), as the plans take it: the
  // window and door sizes (0 = left off) and every other word, each a
  // multiplier on its printed size and 1 when the page gives none.
  let SIZES_K = 1, WORDS_K = 1;
  const textPx = px => px * TEXT_SCALE * WORDS_K;
  // A HOLOGRAM'S PASS IS A drawCutView INSIDE THIS ONE and sets all three for
  // itself; the view it is drawn in gets its own back after it.
  const keepingText = draw => {
    const was = [TEXT_SCALE, SIZES_K, WORDS_K];
    try { return draw(); } finally { [TEXT_SCALE, SIZES_K, WORDS_K] = was; }
  };
  // ── LEVEL READINGS THAT WOULD PRINT ON TOP OF EACH OTHER ──────────────
  //
  // Audit, 27 Nov 2026, the corner-garage house's E1: +10'-1 3/4" printed
  // over +9'-1 1/8", and 0'-0" over -1'-0 5/8". Two levels a foot apart are
  // nine or ten pixels apart at an elevation's fit, and a reading is about
  // that tall, so the two figures ran into one smudge.
  //
  // THE LINES STAY WHERE THE LEVELS ARE; ONLY THE FIGURES MOVE. Each group
  // of readings that would touch is spread to `gap` apart about the middle
  // of where they wanted to be, and spreading again until nothing touches
  // (a spread group can run into its neighbour). Returns the y each reading
  // is printed at, in the order handed in. Readings with room are untouched.
  const spreadReadings = (ys, gap) => {
    const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
    let groups = order.map(o => ({ items: [o], top: o.y }));
    for (let pass = 0; pass < ys.length + 1; pass += 1) {
      let merged = false;
      const next = [];
      groups.forEach(g => {
        const last = next[next.length - 1];
        if (last && g.top < last.top + last.items.length * gap - 0.01) {
          last.items.push(...g.items);
          const mean = last.items.reduce((sum, o) => sum + o.y, 0) / last.items.length;
          last.top = mean - (last.items.length - 1) * gap / 2;
          merged = true;
        } else next.push({ items: [...g.items], top: g.top });
      });
      groups = next;
      if (!merged) break;
    }
    const out = new Array(ys.length);
    groups.forEach(g => g.items.forEach((o, k) => { out[o.i] = g.top + k * gap; }));
    return out;
  };
  // Print the level readings down the left margin, right-aligned at
  // `marginL - 22`, spread so none prints over another. The same figure at
  // the same height twice (a wall top that is the next floor's top) prints
  // once. A reading moved off its line gets a short leader back to it.
  const printReadings = (ctx, readings, marginL, ink) => {
    if (!readings.length) return;
    const seen = new Set();
    const list = readings.filter(r => {
      const key = `${r.text}@${Math.round(r.y)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const px = textPx(9);
    const at = spreadReadings(list.map(r => r.y), px + 2);
    ctx.save();
    ctx.font = `600 ${px}px 'Barlow Condensed', system-ui, sans-serif`;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    list.forEach((r, i) => {
      if (Math.abs(at[i] - r.y) > 0.5) {
        ctx.strokeStyle = ink(0.25); ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(marginL - 21, at[i]); ctx.lineTo(marginL - 18, r.y);
        ctx.stroke();
      }
      ctx.fillStyle = ink(0.6);
      ctx.fillText(r.text, marginL - 22, at[i]);
    });
    ctx.restore();
  };
  let warnedNoPatterns = false;
  let warnedNoRoofPatterns = false;
  let warnedNoFootings = false;
  let warnedNoFenLabels = false;

  // A SIZE TAG SET IN THE LARGEST OF 9, 8 OR 7 PX THAT FITS THE OPENING, with
  // two pixels clear each side and a box at least 11 px tall. Leaves the font
  // set on `ctx` and says whether anything fitted; false means draw nothing.
  const fitTagText = (ctx, label, roomPx, tallPx) => {
    if (!(tallPx >= 11)) return false;
    for (const px of [9, 8, 7]) {
      ctx.font = `600 ${textPx(px)}px 'Barlow Condensed', system-ui, sans-serif`;
      if (ctx.measureText(label).width + 4 <= roomPx) return true;
    }
    return false;
  };
  // ── A SIZE TAG IS ALWAYS DRAWN, AND THE DRAFTER CAN MOVE IT (jb, 4 Dec 2026)
  //
  // "the back of the eleveation ... some windows had sizes but some which
  // were smaller sizes were missing. maybe place them but allow the user to
  // change the scale of the text and move the text (if it lands in bad
  // spot)". fitTagText's "better absent than wrong" left every small window
  // bare, and on a LAYOUT sheet -- where the tag is fixed at its print size --
  // every small window always. So: the largest of 9, 8, 7 px that fits, as
  // before; and when none does, 7 px anyway, on a paper backing so the frame
  // and glass lines do not run through it.
  //
  // THE RECORD'S OWN `elevTag` moves and sizes it: `along` feet along the
  // wall (start to end) and `up` feet, from the opening's middle; `size` a
  // multiple of the 9 px tag (0.25..4, OBJ / PROP's 50%..300%). Feet, so a
  // moved tag sits in the same place on MODEL, on a LAYOUT sheet and in print.
  // `du` is the view's u per foot along the wall, which carries the wall's
  // direction (and a mirrored view) into the move.
  //
  // `opts.tagPlates`, when the page hands one, gets each tag's box in canvas
  // px so a press can pick it; `opts.selectedTag` (an opening id) draws the
  // picked one in the select colour with a box round it.
  const elevTagOf = f => {
    const t = f && f.elevTag;
    if (!t || typeof t !== 'object') return { along: 0, up: 0, size: null };
    const along = Number(t.along), up = Number(t.up), size = Number(t.size);
    return { along: Number.isFinite(along) ? along : 0, up: Number.isFinite(up) ? up : 0,
      size: Number.isFinite(size) && size > 0 ? Math.min(4, Math.max(0.25, size)) : null };
  };
  const drawSizeTag = (...args) => {
    if (SIZES_K === 0) return;
    const words = WORDS_K;
    WORDS_K = SIZES_K;
    try { drawSizeTagAt(...args); } finally { WORDS_K = words; }
  };
  const drawSizeTagAt = (ctx, f, label, at, opts, C) => {
    if (!label) return;
    const tag = elevTagOf(f);
    const moved = Math.abs(tag.along) > 1e-6 || Math.abs(tag.up) > 1e-6;
    // ALWAYS ON ITS PAPER BACKING (jb, 15 Dec 2026, his TIMBER permit set):
    // a tag that fitted inside its opening went straight onto the glass, so
    // the mullions of a W 72 X 42 ran through the 4 and the 2, and on a
    // dark entry door the D14/36/14 was dark on dark. The backing used to
    // be only for a moved or a squeezed tag; every tag now sits on its own
    // little patch of paper, so frame lines stop at the words.
    let px = null;
    if (tag.size) { px = 9 * tag.size; } else if (!fitTagText(ctx, label, at.roomPx, at.tallPx)) {
      // The old rule first (it leaves the font it chose set on ctx); a tag
      // it cannot fit goes on at 7 px on a backing. EXCEPT ON A THUMBNAIL
      // OR A BIG BUILDING'S SMALL SCALE: with a foot under three quarters
      // of the 7 px tag's height (1/16", 1" = 20'; the rail's seats) the
      // backing is most of a window tall and wider than it, so the windows
      // print as their tags (NORTH POINT's PDF, 25 Dec 2026; the line was
      // half, which 1" = 20' just cleared). Those stay bare unless moved
      // by hand.
      if (!moved && !(at.pxPerFt >= textPx(7) * 0.75)) return;
      px = 7;
    }
    if (px != null) ctx.font = `600 ${textPx(px)}px 'Barlow Condensed', system-ui, sans-serif`;
    const x = at.x + (at.du || 1) * tag.along * at.pxPerFt;
    const y = at.y - tag.up * at.pxPerFt;
    const tw = ctx.measureText(label).width;
    const th = parseFloat((/([\d.]+)px/.exec(ctx.font) || [])[1]) || textPx(9);
    // The backing's margin goes with the text, so a sheet drawn in inches
    // (LAYOUT) gets the same look as the screen's pixels.
    const padX = th * 0.25, padY = th * 0.12;
    const box = { x: x - tw / 2 - padX, y: y - th / 2 - padY, w: tw + 2 * padX, h: th + 2 * padY };
    const hot = Boolean(opts && opts.selectedTag != null && f.id
      && String(opts.selectedTag) === String(f.id));
    ctx.save();
    ctx.setLineDash([]);
    ctx.fillStyle = C.ground;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    if (hot) {
      ctx.strokeStyle = (opts && opts.selectColor) || '#2f6fd6';
      ctx.lineWidth = th / 9;
      ctx.strokeRect(box.x, box.y, box.w, box.h);
    }
    ctx.fillStyle = hot ? ((opts && opts.selectColor) || '#2f6fd6') : C.line;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y);
    ctx.restore();
    if (opts && Array.isArray(opts.tagPlates) && f.id) {
      opts.tagPlates.push({ id: String(f.id), type: f.type, ...box,
        du: at.du || 1, pxPerFt: at.pxPerFt, along: tag.along, up: tag.up, size: tag.size });
    }
  };
  const { WALL_TYPES, DEFAULT_FINISH_ID, finishById, bandIsCapped,
    bandRange, bandSpan, fasciaFinishIdOf, finishAtFt } = window.DraftWallTypes;
  const { formatInchesOnly } = window.DraftFormatters;

  // Physical drafting standards, shared with the Model Space via STANDARDS.
  // Garage slab: 4" pour over the grade beam at the doors.
  const GARAGE_SLAB_THICKNESS_IN = 4;
  // HOW FAR A GARAGE SLAB FALLS, per foot of depth, toward the door. Movie,
  // 4 Sep: "slab 4\" conc slope 1/8\" down from back to the garage door
  // opening (front)". It sits beside the thickness because it is the same
  // slab's other number, and project-page.js:553 asked for exactly this:
  // "it belongs in cut-view.js STANDARDS with the beam and the sill -- but
  // PROJECT.html does not load cut-view yet, which is the deferred tidy-up".
  // Two of the three copies can stop being copies now; that page's load order
  // is the only thing still holding the third.
  const GARAGE_SLAB_SLOPE_IN_PER_FT = 1 / 8;
  // ── WHERE THE SLAB SITS, AND WHICH END THE NUMBER IS MEASURED AT ─────────
  //
  // Movie, 25 Sep: the curb is "approx. 8\" at garage door opening approx 4\"
  // or higher (if further than 32ft to back of garage) at back of garage",
  // and "past 32 ft the slab will continue at the slope of 1/8\" per foot" --
  // then "flatten it after 64'".
  //
  // THE DOOR IS THE ANCHOR, and the 64 ft is what proves it. 8\" of curb at
  // 1/8\" per foot reaches the top of concrete after exactly 64 ft, which is
  // the number he gave for where it flattens. Anchored at the BACK instead,
  // nothing lands on 64. His 8\"/4\" pair is one garage read at both ends: 32
  // ft of depth is 4\" of fall, so the two descriptions are the same slab.
  //
  // AND IT SETTLES AN AMBIGUITY THE REPOSITORY HAD ALREADY ADMITTED.
  // project-page.js:565 says the slope "had nothing to multiply ... so a
  // sloped slab was drawn at whatever station its author happened to be
  // thinking of, and nothing said which", and that file then anchors the BACK
  // at 4\" (:1584) and lets the door fall away -- which agrees with this only
  // at a 32 ft garage and drifts at every other depth.
  //
  // IT ALSO MAKES THE DOOR BUCK ARITHMETIC EXACT: a 12\" buck cut from the
  // top of a 32\" grade beam leaves 20\", and the slab overlapping the bottom
  // 4\" of it brings the opening back to the 24\" he calls the least
  // acceptable depth. That only works if the slab at the door is 8\" down.
  const GARAGE_SLAB_AT_DOOR_IN = 8;
  // Where the slope reaches the top of concrete and the curb runs out: 64 ft.
  // COMPOSED, never written as 64, so it follows if either number moves.
  const GARAGE_SLAB_FLAT_AT_FT = GARAGE_SLAB_AT_DOOR_IN / GARAGE_SLAB_SLOPE_IN_PER_FT;
  // How far the finished slab sits BELOW the top of concrete, this many feet
  // in from the garage door. Positive is down.
  //
  // THE CAP IS A FLOOR AT ZERO, not a refusal. Movie: "use the CAP rule
  // whenever the slope reaches top of concrete" and "flatten it after 64'
  // your right they can deal with it, they shouldn't need slope at that
  // point". So past the cap the slab is simply level with the concrete and
  // stays there -- it never climbs above it, which is what an uncapped rate
  // would do and what would put a garage floor over its own grade beam.
  //
  // A NEGATIVE DISTANCE IS THE DOOR. Nothing sits outside the garage, and
  // clamping is the honest answer to a caller asking about a point that is
  // not on the slab -- a silent negative curb would read as the slab rising
  // out through the door.
  const garageSlabBelowConcreteIn = (fromDoorFt = 0) => {
    const d = Number(fromDoorFt) > 0 ? Number(fromDoorFt) : 0;
    const fall = GARAGE_SLAB_AT_DOOR_IN - d * GARAGE_SLAB_SLOPE_IN_PER_FT;
    return fall > 0 ? fall : 0;
  };
  // Attached-garage grade beam stack: concrete + 1.5" sill plate, hung with
  // the top of concrete 1'-0" above grade — level with the top of the house
  // foundation wall at the default grade.
  const GARAGE_BEAM_PLATE_IN = 1.5;
  // The concrete half of that stack. It sat alone in MODEL.dc.html while its
  // own comment there described the pair -- 32" concrete + 1.5" sill plate =
  // 33.5" -- with the sill half already living here. Two halves of one
  // dimension in two files is how they drift; PROJECT.html had meanwhile
  // grown a third copy of the 32.
  const GARAGE_BEAM_CONCRETE_IN = 32;
  // GRADE: drawn 1'-0" below the top of the foundation wall — the
  // conservative LOW case, so the site fills UP to the drawn grade (real
  // grade usually sits 6"-8" below the foundation top). Garages hang off
  // grade, not the house: an attached beam tops out 1'-0" above it, a
  // detached grade beam 8".
  // 1'-2", NOT 1'-0". Movie moved this on 4 Sep -- project-page.js commit
  // e3593a0, "Grade drops to 1'-2" below the concrete, and 8" becomes only the
  // floor" -- and this file never got the move. It sat at 1'-0" from the 30 Aug
  // extraction until 5 Sep, so the section painter and the PROJECT page drew
  // grade 2" apart all week. Same face on both -- see the note above: this
  // file's "foundation top" IS the top of concrete, which is what
  // project-page.js's GRADE_BELOW_CONCRETE_IN measures from too.
  //
  // The reason for 1'-2", in Movie's words on 4 Sep: "if the house is higher
  // out of the ground it is easier to regrade afterwards... let's move it to
  // 1'-2" grade to top of concrete so they have 6" to slope around the
  // perimeter." The 8" legal minimum stays a separate number over there --
  // GRADE_MIN_BELOW_CONCRETE_IN -- because one is the line a drafter cannot
  // type past and this is where the drawing puts it.
  const GRADE_BELOW_FOUNDATION_TOP_FT = 14 / 12;
  // ── AND IT IS MEASURED FROM THE CONCRETE, WHICH IS NOT fdn.wallTop ──────
  //
  // The comment above has always said "top of concrete", and this file has
  // always subtracted it from fdn.wallTop -- which level-assembly.js says in
  // capitals is NOT that: FOUNDATION_WALL_TOP_FT "IS THE BEARING LINE, WHICH
  // IS NOT THE CONCRETE'S OWN HEIGHT ... pour + plate". So grade sat one sill
  // plate high and the house stood 1'-0 1/2" out of the ground instead of the
  // 1'-2" Movie specified on 4 Sep: "let's move it to 1'-2" grade to top of
  // concrete so they have 6" to slope around the perimeter."
  //
  // IT SHOWED UP AT THE GARAGE, not at the house. SPEC-garage-foundations.md
  // has every garage foundation topping out 1'-2" above grade -- board #296,
  // and the reason all three floors land at grade + 10" whichever one is
  // chosen. With grade a plate high, an attached grade beam came out at
  // 1'-0 1/2" and that invariant was quietly false. Movie, 25 Sep: "the
  // garage grade beam should be locked at the grade height".
  //
  // THE HOUSE'S PLATE, NOT THE GARAGE'S. GARAGE_BEAM_PLATE_IN is also 1 1/2"
  // and using it here would read as the garage setting the house's grade.
  // They are the same number for different reasons, and that coincidence is
  // what let one plate go missing in four places at once, so this asks the
  // module that owns the foundation's makeup.
  const houseSillPlateFt = () => window.DraftLevelAssembly.SILL_PLATE_IN / 12;
  // Grade from the house's BEARING line -- exported, because MODEL.html holds
  // `wallTop` rather than a foundation record and was computing this itself.
  function gradeFromBearing(wallTop) {
    return wallTop - houseSillPlateFt() - GRADE_BELOW_FOUNDATION_TOP_FT;
  }
  // 1'-2", MOVED WITH GRADE. This number exists to put the beam's top of
  // concrete LEVEL with the top of the house foundation wall -- the comment
  // above says so -- and it does that only while it equals
  // GRADE_BELOW_FOUNDATION_TOP_FT. When grade went to 1'-2" and this stayed at
  // 1'-0", the beam sank 2" below the house it is attached to and nothing
  // errored: the drawing just stopped matching its own stated intent.
  const GARAGE_BEAM_ABOVE_GRADE_FT = 14 / 12;
  // 1'-2" TOO, and no longer 8". Movie, 5 Sep: the 1'-2" is "for the grade beam
  // or frost wall", on "all 3 detached" -- so a detached beam tops out the same
  // height out of the ground as an attached one and as the house. The one
  // exception is the thickened edge, which cannot: it is only 1'-0" of concrete
  // deep, so a top 1'-2" above grade would leave the whole edge in the air.
  const DETACHED_BEAM_ABOVE_GRADE_IN = 14;
  // FROST WALL (Movie, 4 Sep): a garage on a concrete wall and strip footing
  // at the house's footing depth. Its top is set SILL TO SILL against the
  // house: level on a bilevel or modified bilevel, GARAGE_SILL_BELOW_HOUSE_FT
  // lower on a bungalow, a 2 storey, or an untyped drawing. Sill to sill and
  // not concrete to concrete, because the two agree only while both
  // attachments stand the same plate proud of the concrete. A detached frost
  // wall has no house sill to meet and tops out where its grade beam would.
  // project-page.js carries the same 2 under the same name; PROJECT.html
  // cannot reach STANDARDS.
  const GARAGE_SILL_BELOW_HOUSE_FT = 2;
  // Detached-garage thickened-edge slab: a LEVEL FLAT monolithic pour on
  // gravel — 4" field, 1'-0" deep perimeter edge, 45° taper from the edge
  // back up to the field.
  const GARAGE_EDGE_DEPTH_IN = 12;
  // ── AND EVERY GARAGE FLOOR LANDS 10" ABOVE GRADE ────────────────────────
  //
  // SPEC-garage-foundations.md, from Movie's numbers on 5 Sep and confirmed by
  // him again on 25 Sep: "10" is not a compromise, it is the number that keeps
  // the floor still. A grade beam tops out at grade + 14" with its slab 4"
  // under that, so its floor is grade + 10". A thickened edge IS its own top
  // of concrete. Both floors land at grade + 10", so changing a detached
  // garage's foundation moves the concrete and leaves the door where it was."
  //
  // THIS FILE HELD THAT INVARIANT IN ONE OF THREE PLACES. Measured on the
  // section before the fix, all three drawing the same garage floor:
  //
  //     frost wall      grade + 10"     frostWallTop - slab. Right.
  //     grade beam      grade + 19 1/2" the SILL PLATE top PLUS a slab --
  //                                     a concrete slab standing on the wood
  //                                     plate, and a 19 1/2" step off the
  //                                     driveway into the garage
  //     thickened edge  grade + 4"      the old number; project-page.js got
  //                                     DETACHED_SLAB_ABOVE_GRADE_IN = 10 in
  //                                     board #296 and this file never did
  //
  // So the door's own rule -- the one reason the 10" exists -- was false for
  // two of the three foundations it exists to keep level, and true for the
  // one nobody had touched. The three expressions are collapsed onto
  // garageSlabTop below; this constant is what project-page.js already calls
  // DETACHED_SLAB_ABOVE_GRADE_IN, pinned equal to it in the harness.
  const GARAGE_SLAB_ABOVE_GRADE_IN = 10;
  // HOW MUCH SKY THE DRAWING KEEPS ABOVE THE ROOF, and it is the only reason
  // this is a number rather than a 2 written twice.
  //
  // Movie, 25 Sep: "make the elevations smaller (add about 8 ft of extra
  // space above the roof (to even out the extra foundation space and make the
  // house a little smaller" ... "the house will end up looking smaller but
  // centered more".
  //
  // WHAT WENT OUT OF BALANCE WAS THE BOTTOM, NOT THE TOP. This was 2ft above
  // the ridge against 2ft below the footing, which was even while a footing
  // was the lowest thing drawn. It is not any more: a garage on a grade beam
  // carries piles, the house's own footings step, and the extent below grade
  // grew several feet without anything above the roof growing at all -- so
  // the house drew high in the frame with a long empty run of ground under
  // it. Giving the top the same order of room is what puts the building back
  // in the middle.
  //
  // AND IT IS THE FRAME THAT GROWS, NOT THE HOUSE THAT SHRINKS. pxPerFt is
  // the smaller of what the width allows and what the height allows, so eight
  // more feet of extent either costs nothing (a drawing already bounded by
  // its width) or scales the whole elevation down to fit -- which is the
  // "little smaller" he asked for, arrived at by asking for more paper rather
  // than by picking a zoom.
  const SKY_ABOVE_ROOF_FT = 10;
  // AND WHAT THE FOOTING SITS ON AT THE BOTTOM OF THE SHEET. Movie, 26 Sep:
  // "make it look like the footing is just about resting on one inch of dirt
  // and then the tint starts". Not a margin -- it is part of the drawing's
  // extent, so it is an inch of GROUND at whatever scale the elevation lands
  // at rather than a pixel count that means a different depth on every screen.
  // The two feet BELOW it are the pile shafts' run-off and are allowed out of
  // the frame; see the note at `yFit`.
  const GROUND_UNDER_FOOTING_FT = 1 / 12;
  const ROOF_FASCIA_IN = 5.5;
  // EACH ROOF WEARS ITS OWN BOARD (jb, 13 Nov 2026, off the 1412 Empress
  // drawings: a 10" fascia on the front gable, "STANDARD 5.5" FASCIA"
  // elsewhere -- "i will need to add a OBJ / PROP where i can change the
  // fascia height of the induvidual roof peices"). The record's `fascia` is
  // inches, written by drawing-format's roofFasciaIn; a roof without one, or
  // a harness fixture made by hand, wears the standard board.
  const roofFasciaFt = roof => (Number(roof?.fascia) > 0 ? Number(roof.fascia) : ROOF_FASCIA_IN) / 12;
  // THE FASCIA BOARD'S THICKNESS ON A SECTION (jb, 3 Dec 2026: "for sections
  // can we make the fascia board a 1/6", then "sounds good 3/4" fascia"). A
  // true 1x6 is 3/4" x 5 1/2"; the height is the roof's own `fascia` above,
  // this is the one number for how thick the cut board is drawn.
  const FASCIA_BOARD_THICK_IN = 0.75;

  // ── THE SEAM RULE ──────────────────────────────────────────────────────
  //
  // jb, 13 Nov 2026: a line is drawn between two surfaces only where they
  // differ -- "if wall is siding and fascia is PFM there should be a seam
  // still", and then the general form: "should be used for whenever 2
  // surface of the same finish meet on the same plane". So a stucco wall
  // standing flush under a stucco fascia, a storey over a storey in one
  // skin, a gable end over its own wall: one surface, no line. Siding under
  // PFM, stone under stucco: the line stays.
  //
  // THE WORDS COMPARED ARE THE RECORDS' BASE FINISHES. A wall's `finish`
  // (absent = stucco), a roof's `fasciaFinish` (absent = PFM, wall-types
  // fasciaFinishIdOf). A finish BAND part way up a wall is not read here: the
  // seams this rule governs are at the top and bottom of a surface, and a
  // band that reaches a wall's head is a wall wearing that finish there,
  // which is the one case this misses. Three readers, one comparison.
  const skinOf = wall => (wall && wall.finish) || DEFAULT_FINISH_ID;
  const fasciaSkinOf = roof => fasciaFinishIdOf(roof);
  // ONE BOARD'S OWN (jb, 7 Dec 2026, roof.edgeTrim from the 3D EXT FINISH):
  // the roof edge the drawn edge a..b lies along, and for a rake its side of
  // the peak (`a` climbs along the edge's direction), read through
  // wall-types roofAtEdge. Any other edge: the roof's own.
  const fasciaSkinAt = (roof, a, b, ea, eb) => {
    const W = window.DraftWallTypes;
    const pts = roof && roof.points;
    if (!W.hasEdgeTrim || !W.hasEdgeTrim(roof) || !Array.isArray(pts)) return fasciaSkinOf(roof);
    const n = pts.length;
    for (let k = 0; k < n; k += 1) {
      const p = pts[k], q = pts[(k + 1) % n];
      const dx = q.x - p.x, dz = q.z - p.z, L2 = dx * dx + dz * dz;
      if (!(L2 > 1e-9)) continue;
      const tOf = v => ((v.x - p.x) * dx + (v.z - p.z) * dz) / L2;
      const off = v => Math.abs((v.x - p.x) * dz - (v.z - p.z) * dx) / Math.sqrt(L2);
      if (off(a) > 0.05 || off(b) > 0.05) continue;
      const ta = tOf(a), tb = tOf(b);
      if (Math.min(ta, tb) < -0.01 || Math.max(ta, tb) > 1.01) continue;
      const side = (roof.edges && roof.edges[k]) === 'gable' && Math.abs(eb - ea) > 1e-3 ? ((eb - ea) * (tb - ta) > 0 ? 'a' : 'b') : null;
      return fasciaFinishIdOf(W.roofAtEdge(roof, k, side));
    }
    return fasciaSkinOf(roof);
  };
  // ── AND THE BANDS COUNT (jb, 26 Nov 2026) ──────────────────────────────
  //
  // jb clads with BANDS -- vinyl from the sill, 0 to whatever -- on walls
  // whose base is still the default stucco. Read off the base alone, the
  // rule above saw stucco everywhere: the floor strip between storeys stayed
  // bare white ("a gap in the vinyl siding at the floor level") and a stucco
  // fascia over the vinyl lost its foot line, so the board read as a gap
  // under the roof. So a seam asks what the wall WEARS AT THAT HEIGHT, bands
  // included -- the case the note above said it missed.
  //
  // A BAND THAT REACHES THE PLATE CARRIES ON TO THE HEAD. jb: siding "should
  // fill in" -- a gable triangle over a band that stops at the plate stayed
  // plain, and a drafter cannot be expected to know the gable's height to
  // type it. A band that covers the top of the wall is that wall's skin, and
  // the gable is that wall carried up; a gable that wants its own finish
  // gets its own band (anchored at PLATE, filled to the top), which is laid
  // after and wins.
  // WITHIN HALF A FOOT OF THE PLATE COUNTS AS REACHING IT: a band typed to
  // "about the wall height" lands an inch or two short of a plate that sits
  // at 8'-1 1/8" over a 1'-2" floor, and a wainscot that means to stop
  // short stops feet short, not inches.
  const CARRY_EPS_FT = 0.5;
  // A WALL WHOSE GABLE HAS ITS OWN FINISH (`gableFinish`, jb 26 Nov 2026)
  // keeps its bands to itself: the gable is a separate area.
  const gableFinishIdOf = wall => {
    const id = wall && typeof wall.gableFinish === 'string' ? wall.gableFinish : null;
    return id && finishById(id)?.id === id ? id : null;
  };
  const carriedBands = (wall, lines) => {
    const bands = Array.isArray(wall && wall.finishBands) ? wall.finishBands : [];
    if (!lines || !Number.isFinite(lines.plate) || !Number.isFinite(lines.head)) return bands;
    if (gableFinishIdOf(wall) && lines.head > lines.plate + 0.05) return bands;
    return bands.map(band => {
      if (!band || band.toTop) return band;
      const span = bandRange(band, lines);
      return span && span.lo < lines.plate - CARRY_EPS_FT && span.hi >= lines.plate - CARRY_EPS_FT
        ? { ...band, toTop: true } : band;
    });
  };
  // THE HEEL BAND'S OWN FINISH (`heelFinish`, jb 28 Nov 2026): under a
  // raised heel, the strip from the plate up to the soffit (`lines.heelTop`)
  // -- the band under an eave wall's fascia, the rectangle under a gable's
  // triangle. Absent, it is the same as the wall: the wall's bands carry up
  // as before, or, where the gable has a finish of its own, the strip wears
  // what the wall wears at its plate.
  const heelFinishIdOf = wall => {
    const id = wall && typeof wall.heelFinish === 'string' ? wall.heelFinish : null;
    return id && finishById(id)?.id === id ? id : null;
  };
  const heelTopOfLines = lines => (lines && Number.isFinite(lines.heelTop)
    && lines.heelTop > lines.plate + 0.01 ? lines.heelTop : (lines ? lines.plate : null));
  // WHAT "THE SAME AS THE WALL" MEANS UP THERE: what the wall wears at its
  // plate, a band that reaches the plate carried on -- as if the gable had
  // no finish of its own.
  const wallSkinAtPlate = (wall, lines) =>
    skinAtFt({ ...wall, gableFinish: null, heelFinish: null }, lines.plate - 0.01, lines);
  const skinAtFt = (wall, elev, lines) => {
    if (lines && elev >= lines.plate) {
      const heelTop = heelTopOfLines(lines);
      if (elev < heelTop) {
        const heelId = heelFinishIdOf(wall);
        if (heelId) return heelId;
        if (gableFinishIdOf(wall)) return wallSkinAtPlate(wall, lines);
      } else if (gableFinishIdOf(wall) && lines.head > heelTop + 0.05) return gableFinishIdOf(wall);
    }
    if (!finishAtFt || !lines) return skinOf(wall);
    return finishAtFt({ ...wall, finishBands: carriedBands(wall, lines) }, elev, lines).id
      || skinOf(wall);
  };
  const sameSkin = (a, b) => a === b;
  // HOW FAR OFF A WALL'S FACE AN EAVE STILL STANDS "FLUSH". A wall is
  // 5 1/2" to a foot thick and a roof outline sits on its reference line, so
  // an eave with no overhang is within one wall of the face; the shortest
  // overhang anyone types (a foot) is not.
  const FLUSH_FT = 0.6;
  // A FLUSH WALL'S HEAD IS UNDER THE BOARD when it reaches the board's foot
  // and stops at or below its top. It used to have to stop AT the foot, which
  // is where the board's foot sat while every fascia was 5 1/2" -- but a
  // deeper board grows DOWN over the wall (jb, 15 Nov), and the wall's head
  // stays at the roof's underside, a foot or more over the foot. jb, 16 Nov,
  // an 18" stucco board over a stucco gable: the seam stayed.
  const underBoard = (head, foot, board) => head > foot - 0.1 && head < foot + board + 0.15;
  // A truss chord in section: 3 1/2" measured ACROSS the member, so the
  // vertical drop under a sloped top chord grows with the pitch.
  const ROOF_CHORD_IN = 3.5;
  // The bottom chord's UPPER line over a raised tray (the lid's top and the
  // sides' outer faces): the ceiling profile [{ u, off }] with each plumb
  // step -- two points at one u -- moved `width` away from the raised side,
  // never past the run beside it or the chord's ends lo..hi. Only the raised
  // part counts (a dropped band hangs under the chord and keeps the plate).
  const framedSides = (prof, width, lo, hi) => {
    if (prof.length < 2) return prof;
    const out = prof.map(p => ({ ...p }));
    const up = p => Math.max(0, p.off);
    for (let i = 1; i < out.length; i++) {
      const a = prof[i - 1], b = prof[i];
      if (Math.abs(b.u - a.u) > 1e-6 || Math.abs(up(b) - up(a)) < 1e-6) continue;
      const dir = up(b) > up(a) ? -1 : 1;
      const prev = i >= 2 ? out[i - 2].u : lo, next = i + 1 < prof.length ? prof[i + 1].u : hi;
      const u = dir < 0 ? Math.max(a.u - width, prev, lo) : Math.min(a.u + width, next, hi);
      out[i - 1].u = u; out[i].u = u;
    }
    return out;
  };

  // ── HOW FAR AN ATTACHED GARAGE SITS BELOW THE HOUSE SILL ────────────────
  //
  // Movie gave this twice and the two agree. 4 Sep: a frost wall is set SILL
  // TO SILL against the house -- level on a bilevel or modified bilevel,
  // GARAGE_SILL_BELOW_HOUSE_FT lower otherwise. 25 Sep: "for typ of house the
  // default height of the garage sill will be different ... for bilevels it
  // should be level as default position", and a bungalow "will often be
  // dropped from house position by 2-4 ft".
  //
  // BUT A GRADE BEAM CANNOT TAKE THAT DROP, and that is arithmetic rather
  // than preference. Grade is GRADE_BELOW_FOUNDATION_TOP_FT (1'-2") under the
  // house sill. Drop a garage the full GARAGE_SILL_BELOW_HOUSE_FT and its top
  // of concrete lands 11 1/2" BELOW GRADE -- the slab it carries would be a
  // foot underground and the beam would have no face out of the ground at
  // all. A frost wall can be dropped because it runs to footing depth anyway
  // and the site backfills against it; a beam hanging off grade cannot.
  //
  // So the drop is asked of the FOUNDATION and not of the build type alone,
  // and a grade beam answers zero -- which is also exactly what Movie was
  // looking at on 25 Sep when he said "the garage sill and house sill line
  // up". Dropping a grade-beam garage means dropping the SITE with it, which
  // is board #44's phantom-house grade datum and is not this change.
  // ── `open` MEANS THE OUTLINE IS OPEN, NOT THAT THE GARAGE IS ────────────
  //
  // An ATTACHED garage's loop is left open along the wall it welds to the
  // house with -- harness-env's edgeOnOutline walks `points.length - 1` edges
  // for exactly that reason -- so `garage.open === true` reads "attached",
  // not "carport". It is the single most mis-readable field in this file:
  // written out as a bare `garage.open === true` in garageBearing it looks
  // like a building type, and a branch added under it for "the attached case"
  // is dead code, because the attached case already left through that line.
  //
  // So the predicate is named, once, and both callers ask it. A garage is
  // DETACHED when its loop closes AND it says it is detached; everything else
  // is attached and meets the house sill to sill.
  const isDetachedGarage = garage => garage.open !== true && garage.detached === true;

  // ── WHICH FOUNDATION A GARAGE HAS, ANSWERED ONCE ────────────────────────
  //
  // Movie, 16 Oct, reading the SECTIONS sheet of his two-storey detached
  // garage against MODEL: "the slab shows in model space but not on the
  // construction plan layout".
  //
  // TWO ENVS, TWO RULES. MODEL.html's garageFoundationOf read the outline,
  // then its BONEYARD master, then PROJECT's section-table row for this kind
  // of garage -- and the build writes the drafter's choice to that ROW, not
  // to the outline (raiseGarageConcrete). cut-view-env.js, which Construction
  // Layout paints through, read the outline and the master and stopped: a
  // frost-walled garage the table named answered 'gradebeam' there. The
  // frost-wall floor pass asks for 'frostwall' and the grade-beam pass asks
  // for walls raised off the ground, and a frost wall stands on it -- so
  // neither pass painted, and the sheet showed a garage with no floor while
  // MODEL, one tab over, showed the slab. Proved offline on
  // proto/repro-detached-2storey-frostwall.draft before this was written:
  // MODEL's rule, 1 slab fill on S1 and on S2; the sheet's rule, 0 on both.
  //
  // ONE FUNCTION, THREE CALLERS: MODEL.html, cut-view-env.js and the bench
  // (proto/harness-env.js) all ask this. `master` is the outline's BONEYARD
  // record when it has one; `sectionRow` answers PROJECT's row by its id.
  function garageFoundationKind(garage, { master = null, sectionRow = () => null } = {}) {
    const stored = garage?.foundation || master?.foundation;
    if (stored === 'thickened' || stored === 'frostwall' || stored === 'gradebeam') return stored;
    const detached = garage?.detached === true || master?.detached === true;
    const row = detached ? 'detachedGarage' : 'attachedGarage';
    const cell = sectionRow(row)?.garageFoundation;
    if (cell === 'frostwall') return 'frostwall';
    // A MONOLITHIC SLAB IS A DETACHED GARAGE'S CHOICE: an attached one meets
    // the house footing and takes a grade beam or a frost wall.
    if (cell === 'thickened' && detached) return 'thickened';
    return 'gradebeam';
  }

  // TAKES THE TYPE, NOT AN ENV, so the page that BUILDS the garage can ask
  // the same question the painter does. MODEL.html's raiseGarageConcrete held
  // its own copy of this rule and the copy had already drifted -- it applied
  // the drop unconditionally, with no split clause at all, so a frost-walled
  // bilevel was BUILT 2 ft down and DRAWN level. Exporting the rule is the
  // only version of this that cannot drift again.
  const SPLIT_TYPES = Object.freeze(['bilevel', 'modifiedBilevel']);
  function garageSillDropFt(buildType, mode) {
    if (mode !== 'frostwall') return 0;
    return SPLIT_TYPES.includes(buildType) ? 0 : GARAGE_SILL_BELOW_HOUSE_FT;
  }
  const envBuildType = env => (env && env.buildType ? env.buildType() : null);

  // HOW A FOUNDATION WALL HOLDS ITS FRAMING DOWN: PROJECT's FND ATTACHMENT
  // and LADDER DEPTH -- a split's own row, else the drawing's -- for the
  // house; the DETACHED GARAGE row for a detached garage; an attached garage
  // is drawn on a sill in PROJECT and so here. An ICF wall takes no ladder
  // (PROJECT: "the sill plate is the only option for the ICF walls").
  // Answers the ladder's depth in feet, or 0 for a sill. Shared by the
  // elevation's plate strip and the section's (jb, 26 Nov 2026).
  function foundationHoldDownFt(env, wall, garage) {
    const read = row => {
      if (!row || row.foundationAttachment !== 'ladder') return 0;
      const inches = Number(row.foundationLadderIn);
      return ([3.5, 5.5].includes(inches) ? inches : 3.5) / 12;
    };
    if (garage) {
      return garage.detached && env.sectionRow ? read(env.sectionRow('detachedGarage')) : 0;
    }
    if (String(wall?.wallType || '').startsWith('icf')) return 0;
    const top = env.foundationHoldDown ? env.foundationHoldDown() || {} : {};
    const split = SPLIT_TYPES.includes(envBuildType(env)) && env.sectionRow
      ? env.sectionRow(envBuildType(env)) || {} : {};
    return read({
      foundationAttachment: split.foundationAttachment ?? top.attachment,
      foundationLadderIn: split.foundationLadderIn ?? top.ladderIn,
    });
  }

  // ── WHERE AN ATTACHED GARAGE'S WALLS BEAR: THE TOP OF ITS SILL PLATE ────
  //
  // Movie, 25 Sep, looking at a built attached garage: "wait- the garage
  // bears at the house sill height" ... "the garage sill and house sill line
  // up" ... "the concrete starts below the 1.5" sill".
  //
  // THE DATUM IS THE HOUSE SILL, NOT GRADE -- and both attached paths in this
  // file already SAID so while neither DID it:
  //
  //   frostWallTop    "set SILL TO SILL against the house ... sill to sill
  //                    and NOT concrete to concrete" -- then returned the
  //                    garage's CONCRETE top set to the house's SILL top, and
  //                    the caller added the plate on top of that.
  //   the grade beam  GARAGE_BEAM_ABOVE_GRADE_FT exists "to put the beam's
  //                    top of concrete LEVEL with the top of the house
  //                    foundation wall" -- but fdn.wallTop IS THE BEARING
  //                    LINE (level-assembly.js, FOUNDATION_WALL_TOP_FT: "pour
  //                    + plate"), so grade + 1'-2" puts the beam's concrete on
  //                    the house's PLATE TOP rather than on its concrete.
  //
  // ONE DEFECT, ONE PLATE THICKNESS, WRITTEN TWICE -- and a third time in
  // MODEL.html's raiseGarageConcrete, which BUILDS what this file DRAWS off
  // the same `houseTop`. That is why nothing caught it: every site was wrong
  // by the same 1 1/2", so the drawing stayed self-consistent at the wrong
  // height. Measured on the bungalow before the fix: house sill 8'-1 1/2",
  // attached garage sill 8'-3" on BOTH foundation types -- the garage
  // standing exactly GARAGE_BEAM_PLATE_IN proud of the house it is bolted to.
  //
  // SO THE SILL TOP IS THE NUMBER, and the concrete is derived from it by
  // subtracting the plate -- the direction Movie gave ("the concrete starts
  // BELOW the 1.5" sill"), and the only direction that cannot drift: what
  // every garage wall stands on is now computed rather than inferred.
  function garageBearing(env, fdn, garage) {
    const mode = env.garageFoundation(garage);
    if (mode === 'frostwall') return frostWallTop(env, fdn, garage) + GARAGE_BEAM_PLATE_IN / 12;
    // ATTACHED: sill to sill with the house, less this foundation's drop.
    // Replaces `fdn.grade + GARAGE_BEAM_ABOVE_GRADE_FT + plate`, which reached
    // the same place by the wrong road -- grade is DERIVED from fdn.wallTop
    // (wallTop - 1'-2"), so climbing 1'-2" back out of it just returned the
    // bearing line, and the plate then stood the garage 1 1/2" over the house.
    if (!isDetachedGarage(garage)) return fdn.wallTop - garageSillDropFt(envBuildType(env), mode);
    // A thickened edge IS its own top of concrete, and its walls bear on it.
    if (mode === 'thickened') return fdn.grade + GARAGE_SLAB_ABOVE_GRADE_IN / 12;
    return fdn.grade + (DETACHED_BEAM_ABOVE_GRADE_IN + GARAGE_BEAM_PLATE_IN) / 12;
  }

  // ── A THICKENED EDGE GARAGE RIDES ON ITS SLAB ──────────────────────────
  //
  // jb, 5 Dec 2026: the slab "will depend on the GRADE, not on the main floor
  // level", "the grade will change alot thats how the garage should go up and
  // down", and "yes adjust the garage for the proper wall heights". A
  // detached thickened edge garage stands its walls on its own slab, so their
  // plate is the wall height ABOVE THE SLAB and the roof bears on that plate:
  // the whole garage moves with grade. Every other garage keeps its storey's
  // plate (an attached garage lines up with the house it is bolted to, and a
  // beam or frost wall garage can carry a storey over it).
  //
  // The lift is how far the slab stands under the first storey's floor; a
  // garage-height is then measured off `floorTop + lift`, which is the slab.
  // The top of a lone thickened edge garage's slab: what such a drawing
  // reads as 0'-0".
  const slabOnlyTopFt = stack => stack.foundation.grade + GARAGE_SLAB_ABOVE_GRADE_IN / 12;
  function garageLiftFt(env, stack, garage) {
    if (!garage || !stack || !stack.floors.length || !isDetachedGarage(garage)) return 0;
    if (typeof env.garageFoundation !== 'function' || env.garageFoundation(garage) !== 'thickened') return 0;
    const lift = garageBearing(env, stack.foundation, garage) - stack.floors[0].floorTop;
    return Number.isFinite(lift) ? lift : 0;
  }
  // The storey a lifted garage's walls stand in: every height of it moved by
  // the lift, so plate, floor and openings all read off the slab.
  function garageLevel(env, stack, level, garage) {
    const lift = garageLiftFt(env, stack, garage);
    if (!lift || !level) return level;
    return { ...level, floorTop: level.floorTop + lift, floorBottom: level.floorBottom + lift,
      wallTop: level.wallTop + lift };
  }
  // The garage outline a garage roof covers: by its source links where it
  // has them, else by where it stands.
  function garageUnderRoof(roof, env) {
    const linked = typeof env.garageOutlines === 'function' ? garageOfRoof(roof, env) : null;
    if (linked) return linked;
    if (linked === null || typeof env.garageOutlines !== 'function') return null;
    const pts = roof.points || [];
    if (pts.length < 3) return null;
    const mid = { x: pts.reduce((a, q) => a + q.x, 0) / pts.length,
      z: pts.reduce((a, q) => a + q.z, 0) / pts.length };
    const ids = (env.floorLevels() || []).map(level => level.id);
    for (const id of ids) {
      const hit = (env.garageOutlines(id) || []).find(g => pointInPolygon(mid, g.points || []));
      if (hit) return hit;
    }
    return null;
  }

  // Top of a garage's CONCRETE, whatever it stands on: one sill plate below
  // where its walls bear, except a thickened edge, which has no plate because
  // it has no wall under the slab -- the slab is the foundation.
  function garageConcreteTop(env, fdn, garage) {
    if (env.garageFoundation(garage) === 'thickened') return garageBearing(env, fdn, garage);
    return garageBearing(env, fdn, garage) - GARAGE_BEAM_PLATE_IN / 12;
  }

  // ── WHERE A FACE'S CLADDING STARTS ──────────────────────────────────────
  //
  // EXPORTED, BECAUSE THE PAINTER IS NOT THE ONLY THING THAT ASKS. EXT.
  // FINISH draws a dashed box round the face you pick, and it had its own
  // arithmetic for the bottom of that box: `level.floorTop + baseHeight`,
  // which is the FINISHED FLOOR -- a whole floor package above where the
  // cladding actually starts.
  //
  // MEASURED ON repro-garage-house, both storeys, E1:
  //
  //     MAIN FL   box 0.0000   paint -1.1771   out by 1'-2 1/8"
  //     2ND FL    box 9.1458   paint  8.0938   out by 1'-0 5/8"
  //
  // So the page drew the stucco in the right place and then drew a line
  // saying it had not. Movie read the line and reported the paint -- twice,
  // with screenshots -- and every measurement I made of the PAINT came back
  // correct, which is exactly how a wrong second mechanism hides.
  //
  // A claim two mechanisms both satisfy is a claim no check can hold. There
  // is one mechanism now, and `faceLines` below reads it too rather than
  // keeping a copy that agrees today.
  //
  //   SILL   where this storey's cladding starts. On the storey that bears
  //          on concrete that is the BOTTOM OF THE SILL PLATE -- Movie,
  //          27 Sep: *"the main floor and garage should go down to the
  //          bottom of sill plate and 2nd floor should go to main fl ceiling
  //          line"*. On a storey above there is no sill plate and the
  //          cladding runs down over the rim, so it is that floor's own
  //          underside -- which IS the ceiling line of the storey below.
  //
  // A GARAGE STANDS ON ITS OWN CONCRETE, so its cladding starts a plate below
  // its own floor wherever that floor is; a house storey does only when it is
  // the one on the foundation.
  function faceSillFt(env, face, stack) {
    const level = face.level;
    if (!face.garage) {
      return level.id === stack.floors[0].id
        ? level.floorBottom - houseSillPlateFt()
        : level.floorBottom;
    }
    return garageBearing(env, stack.foundation, face.garage)
      - GARAGE_BEAM_PLATE_IN / 12;
  }

  // THE FINISHED GARAGE FLOOR AS ONE LEVEL -- what a stair lands on, what a
  // door schedule quotes, and the one number three painters were each deriving
  // for themselves. See GARAGE_SLAB_ABOVE_GRADE_IN for what they each had.
  //
  // IT IS THE LEVEL, NOT THE SURFACE. The floor falls toward the door, so a
  // view that runs along the fall has to ask garageFloorAt below about a PLACE.
  // This is the datum that fall is quoted around, and the two agree where
  // `GARAGE_SLAB_THICKNESS_IN` of drop and the fall coincide -- 32 ft in -- and
  // everywhere at all on a thickened edge, which has no fall to quote.
  //
  // NO PAINTER READS THIS ANY MORE, and it is kept rather than deleted because
  // it is what SPEC-garage-foundations.md means by the garage floor: "Both
  // floors land at grade + 10", so changing a detached garage's foundation
  // moves the concrete and leaves the door where it was." That invariant is
  // held by the LEVEL and not by the surface, and the two readings of this
  // floor now disagree about it:
  //
  //     thickened edge   the pour IS the floor      grade + 10"
  //     detached beam    the pour is grade + 8",
  //                      the floor 8" under it      grade + 0"  at the door
  //
  // -- so on the top-of-concrete datum, swapping a detached garage's foundation
  // moves its door 10". THAT IS MOVIE'S CALL, not this file's: either a
  // thickened edge's own top slopes with the floor it is (and its walls bear on
  // a sloping line), or the fall is quoted around this level instead of around
  // the pour. Board #45 is about the buck, and re-datuming three foundation
  // types is not in it. Flagged rather than quietly picked.
  function garageSlabTop(env, fdn, garage) {
    const top = garageConcreteTop(env, fdn, garage);
    // The monolithic pour's top IS the floor; there is no slab poured onto it.
    if (env.garageFoundation(garage) === 'thickened') return top;
    return top - GARAGE_SLAB_THICKNESS_IN / 12;
  }

  // ── AND THE FLOOR AT A PLACE, MEASURED FROM THE TOP OF THE CONCRETE ─────
  //
  // Movie, 26 Sep, on being shown this floor quoted against grade: *"it
  // shouldn't be measured to 'grade' it should be measured from top of
  // concrete (1ft down from top of concrete)"*, and *"1 ft down default"*.
  //
  // THE SECTION DREW THE LEVEL ABOVE AND CALLED IT THE FLOOR, and one level is
  // the fall at 32 ft in and nowhere else. Read against grade it came to the
  // spec's 10", which is why nothing caught it -- the two readings of this one
  // floor cross at exactly one station, and that station is where the check
  // stood:
  //
  //     at the overhead door    8" below the pour     (the buck shows 8")
  //     27 ft in                4 5/8" below          (the buck shows 4 5/8")
  //     32 ft in                4" below              = grade + 10", the old
  //                                                     level answer
  //     past GARAGE_SLAB_FLAT_AT_FT   level with it   (no buck shows at all)
  //
  // ONE RULE, NOT TWO. The fall is the same expression the buck already
  // shows, so the floor cannot drift from the opening drawn at the door --
  // they are the same subtraction.
  //
  // THE LEVEL ABOVE IS NOT WRONG AND IS NOT REPLACED. `garageSlabTop` answers
  // the question a spec and a stair ask -- one number for the garage -- and
  // this answers the one a section asks, which is where the floor is HERE.
  function garageFloorAt(env, fdn, garage, pt) {
    const top = garageConcreteTop(env, fdn, garage);
    // The monolithic pour's top IS the floor; there is no slab poured onto it,
    // nothing above it to measure down from, and no buck formed out of it.
    if (env.garageFoundation(garage) === 'thickened') return top;
    // NO OVERHEAD DOOR, NO FALL TO MEASURE -- and that is not the same as no
    // slab. `garageDoorOpeningFt` answers zero without a datum, which is the
    // right answer about a BUCK (there is none to show) and the wrong one about
    // a FLOOR: it would lay the slab's top flush with the pour and lose the
    // four inches of it. Such a garage takes the level the spec names.
    if (!garageDoorDatum(env, garage)) return garageSlabTop(env, fdn, garage);
    return top - garageDoorOpeningFt(env, garage, pt);
  }

  // ── A DOOR BUCK IS ALWAYS A FOOT; WHAT SHOWS OF IT IS NOT ───────────────
  //
  // Movie, 26 Sep, settling it: "could we make the man door or a 2ndry garage
  // door (at back of garage - high point) to adjust the buck based on the slab
  // ... the slab will always pour over the 1ft door buck and fill in the extra
  // space". And earlier, on the overhead door: "the 1ft door buck - and 8"
  // garage door drops. (and 4" slab filling the 4" gap between door and door
  // buck - completing 24" height grade beam ... the door buck will appear on
  // the elevations as a 8" opening in the top of the concrete".
  //
  // SO THE VOID IS A CONSTANT AND THE FILL IS NOT. Twelve inches is formed out
  // of the top of the beam at every door, which leaves 20" of concrete under
  // it whatever else changes; the slab is then poured over the buck and fills
  // whatever depth is left. WHAT A DRAFTER SEES in the top of the concrete is
  // the part the slab did not fill, which is exactly the slab's own fall at
  // that door -- 8" at the overhead door, less further in, nothing at all past
  // GARAGE_SLAB_FLAT_AT_FT where the slab has climbed level with the pour.
  //
  // WHICH IS WHY THIS IS NOT A SECOND NUMBER PER DOOR KIND. Movie's other
  // figure -- "make it 10" - 4" slab (6")" for a man door -- is this rule at a
  // particular station and not a constant of its own: a 6" opening is where
  // the slab has risen two inches, 16 ft in. Measured on a drive-thru
  // twoStorey-garage, whose garage is 27 ft deep:
  //
  //     the overhead door      0.00 ft in   8"      slab fills 4" of the buck
  //     the man door at back  27.00 ft in   4 5/8"  slab fills 7 3/8"
  //
  // THE DATUM IS THE OVERHEAD DOOR'S OWN WALL, because that is what the slab
  // falls to. The model already says which door that is -- `garage: true` on
  // the fenestration, set by the builder -- so nothing here has to guess from
  // a width. A garage with no overhead door has no fall to measure and no
  // buck to show: its slab is level with the pour and a man door sits on it.
  const GARAGE_DOOR_BUCK_IN = 12;
  // WHAT AN EXTERIOR DOOR STANDS ON. Movie, 26 Sep: "we should put the
  // exterior 'mandoor's thresholds at 1/2" (to avoid the bottom line not
  // showing ...) and usually there is one on exterior doors". An overhead
  // door takes none -- it seals to the slab.
  const DOOR_THRESHOLD_IN = 0.5;
  // A door's FROM FLOOR (jb, 1 Dec 2026: the side door set 14" down for a
  // dropped landing): feet, up positive; the whole door moves. 0 for a
  // window, a garage door and every door that was never moved.
  const doorRiseFt = f => {
    const F = typeof window !== 'undefined' ? window.DraftDrawingFormat : null;
    return F && F.doorFromFloorFt ? F.doorFromFloorFt(f) : 0;
  };
  // ── AND THE BARE STRIP UNDER AN EXTERIOR DOOR ─────────────────────────
  //
  // Movie, 28 Sep, having just got the stone to run under his front door:
  // *"we should put a 6\" 'threshold' just blank spot where they can install
  // pfm drip edge under the door to the edge of the DECK - which i will be
  // adding to in front of the higher up exterior doors"*, and *"I will be
  // adding DECK and COVERED deck later"*.
  //
  // SO IT IS SIX INCHES OF NOTHING, hung off the door's own bottom, with a
  // line under it: prefinished metal goes there and the deck lands on it.
  // The cladding is painted first and this is laid back over it, which is
  // the same way the band under a water table is done a few hundred lines
  // down -- paint it, then take it away where something else belongs.
  // 4", NOT 6" (jb, 1 Dec 2026: "a 4" drip edge is bit enough for default",
  // "4" rather than 6" in general cases please").
  const DOOR_SILL_BARE_IN = 4;
  // WHAT THE TRIM ADDS EACH SIDE, AND THERE IS NO TRIM YET. He asked for the
  // strip to run *"the full with of DOOR + TRIM (if trim is added)"*, so the
  // width is one expression rather than a number written twice: nothing
  // today, and whatever the trim is the day it lands. Anything else that has
  // to follow a door's trim asks HERE instead of carrying its own copy --
  // two copies of a width is two widths, eventually.
  const doorTrimFt = fen => (Number(fen && fen.trimWidth) > 0 ? Number(fen.trimWidth) : 0);
  // The overhead door's wall, as an origin and a unit normal POINTING INTO THE
  // GARAGE, or null.
  //
  // INTO, and that is not a detail: a wall's +normal follows the order its ends
  // were drawn in, so on half the drawings it points at the driveway.
  // `garageSlabBelowConcreteIn` clamps a NEGATIVE distance for exactly that
  // reason -- "a silent negative curb would read as the slab rising out through
  // the door" -- and an unsigned distance defeats the clamp instead of feeding
  // it: a point 4" outside the door comes back as one 4" inside, and the floor
  // climbs back out of the building. It went unseen while the only callers
  // asked about door CENTRES, which sit on the wall at zero either way.
  //
  // MEASURED AGAINST THE BODY, so the sense is the garage's own and not the
  // wall's. `sameGarageBody` for the same reason it exists at the buck pass:
  // the outline is filed once per storey.
  // ASKED ONCE PER PAINT AND GARAGE. A section asks this for every floor
  // sample under the garage and every buck, and each ask walked every wall
  // and every opening -- a quarter of a whole section's paint on a 24-wall
  // house (CI's frame-budget spec, 15 Nov 2026). Keyed on the ENV: MODEL
  // builds a fresh one for every paint (cutEnv()), and the drawing cannot
  // change in the middle of one, so an edit always gets a fresh answer.
  const doorDatumCache = new WeakMap();
  function garageDoorDatum(env, garage) {
    if (!env || typeof env !== 'object' || !garage || typeof garage !== 'object') {
      return garageDoorDatumOf(env, garage);
    }
    let answers = doorDatumCache.get(env);
    if (!answers) doorDatumCache.set(env, (answers = new WeakMap()));
    if (!answers.has(garage)) answers.set(garage, garageDoorDatumOf(env, garage));
    return answers.get(garage);
  }
  function garageDoorDatumOf(env, garage) {
    const byId = new Map(env.walls().map(w => [w.id, w]));
    const cache = {};
    const overhead = env.fenestrations().find(f => f.garage === true
      && (f.type || f.kind) === 'door'
      && sameGarageBody(garageOfWall(byId.get(f.wallId), env, cache), garage));
    const wall = overhead && byId.get(overhead.wallId);
    if (!wall) return null;
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    if (!(len > SAME_POINT_FT)) return null;
    let nx = -dz / len, nz = dx / len;
    const pts = garage.points || [];
    if (pts.length) {
      const cx = pts.reduce((a, q) => a + q.x, 0) / pts.length;
      const cz = pts.reduce((a, q) => a + q.z, 0) / pts.length;
      if ((cx - wall.start.x) * nx + (cz - wall.start.z) * nz < 0) { nx = -nx; nz = -nz; }
    }
    return { at: wall.start, nx, nz };
  }
  // How far INTO the garage this plan point is, in feet, measured from the
  // overhead door's wall. Negative is outside it -- past the door, where the
  // buck is formed and the slab reaches. Zero where there is no overhead door
  // to measure from, which is the same answer as standing in the doorway and
  // is what leaves such a garage's floor level with its pour.
  function garageDepthFt(env, garage, pt) {
    const datum = garageDoorDatum(env, garage);
    if (!datum || !pt) return 0;
    return (pt.x - datum.at.x) * datum.nx + (pt.z - datum.at.z) * datum.nz;
  }
  // WHERE A DOOR IS IN PLAN -- its centre on the wall it is cut into. Both
  // views need it to ask the floor how far it has fallen there, and the
  // elevation worked it out inline from the same three numbers.
  function doorPoint(wall, f) {
    const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
    const t = len > SAME_POINT_FT ? f.offset / len : 0;
    return { x: wall.start.x + (wall.end.x - wall.start.x) * t,
      z: wall.start.z + (wall.end.z - wall.start.z) * t };
  }
  // ── A WINDOW THAT RUNS INTO THE WALL ABOVE OR BELOW (jb, 2 Dec 2026) ───
  //
  // "in this case i need to move the window up for the stairs and will go
  // into the upper adjacent wall surface, can we allow the window to cut an
  // opening for that adjacent wall in cases where the window moves onto 2
  // adjacent surfaces up or down." His answers, asked: any wall on another
  // level standing over the same spot counts, "add some tolerance for offset
  // walls"; it may reach as many walls as it crosses ("allow them to do that
  // if needed for 3 adjacent surfaces"); and the FLOOR BAND between the walls
  // stays, "the user will deal with it".
  //
  // ONE ANSWER FOR EVERY VIEW: where each wall stands (its floor -- what its
  // own openings' sill and head are measured from -- and its top), the same
  // numbers the 3D viewer builds the wall from. Garage walls keep to
  // themselves: they bear on their own concrete, a different datum.
  function stackWallSpanFt(env, stack, wall, cache) {
    if (!stack || !wall) return null;
    const fdn = stack.foundation;
    if ((wall.view || 'plan') === 'foundation') {
      if (!fdn || garageOfWall(wall, env, cache)) return null;
      const floor = fdn.wallBottom + (Number(wall.baseHeight) || 0);
      const topH = Number.isFinite(Number(wall.topHeight)) ? Number(wall.topHeight) : 8;
      return { floor, top: Math.min(fdn.wallBottom + topH, fdn.wallTop - houseSillPlateFt()) };
    }
    if (Number(wall.levelId) === 1) {
      if (!fdn || !Number.isFinite(fdn.slabTop)) return null;
      const topH = Number.isFinite(Number(wall.topHeight)) ? Number(wall.topHeight) : 8;
      return { floor: fdn.slabTop, top: Math.min(fdn.slabTop + topH, fdn.wallTop) };
    }
    const storey = (stack.floors || []).find(l => l.id === Number(wall.levelId));
    if (!storey || wall.hoodOf || wall.pony || garageOfWall(wall, env, cache)) return null;
    return { floor: storey.floorTop, top: storey.wallTop };
  }

  // EVERY PIECE OF EVERY WINDOW, by the wall it is in: a window's own wall
  // gets its own piece back (clipped to the wall, `head`/`sill` false where
  // the window runs on past it), and each wall it runs into gets a BORROWED
  // piece -- its offset along that wall, its width cut to that wall, its
  // sill and head measured from that wall's floor. `whole` is the window as
  // the record has it (sill and head off its own wall's floor).
  //
  // A wall counts when it runs the same way as the window's, its body is
  // within half the thinner wall's thickness of the window's wall's body
  // (offset walls: jb, "add some tolerance"), the window's width falls on
  // it, and its height span takes in some of the window's.
  // How deep a floor band between two stacked walls can be: a floor package
  // and its plates, with room to spare (a 16" joist + sheathing + plates is
  // under 2').
  const BAND_REACH_FT = 3;
  function stackedWindowPieces(env, stack) {
    const out = new Map();
    const fens = typeof env.fenestrations === 'function' ? env.fenestrations() || [] : [];
    const windows = fens.filter(f => f && f.type === 'window' && f.width > 0);
    if (!windows.length || !stack) return out;
    const WT = window.DraftWallTypes, G = window.DraftGeometry2D;
    const walls = (env.walls() || []).filter(w => w && w.start && w.end && !w.endCapOf);
    const cache = {};
    const thick = w => {
      try { const t = WT && WT.wallThicknessFt ? WT.wallThicknessFt(w) : 0; if (t > 0) return t; } catch (e) { /* fall through */ }
      return 5.5 / 12;
    };
    const info = new Map();
    const infoOf = w => {
      if (info.has(w)) return info.get(w);
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, len = Math.hypot(dx, dz);
      const t = thick(w);
      const faces = G && G.wallFaceOffsets ? G.wallFaceOffsets(w, t) : { startOff: -t / 2, endOff: t / 2 };
      const span = stackWallSpanFt(env, stack, w, cache);
      const it = len > SAME_POINT_FT ? { len, ux: dx / len, uz: dz / len, nx: -dz / len, nz: dx / len, t, faces, span } : null;
      info.set(w, it);
      return it;
    };
    const add = (wall, piece) => {
      const key = String(wall.id);
      if (!out.has(key)) out.set(key, []);
      out.get(key).push(piece);
    };
    const byId = new Map(walls.map(w => [String(w.id), w]));
    windows.forEach(f => {
      const host = byId.get(String(f.wallId));
      const hi = host && infoOf(host);
      if (!hi || !hi.span) return;
      const sill = windowSillFt(f);
      const head = f.headHeight > 0 ? f.headHeight : 6 + 10 / 12;
      const lo = hi.span.floor + sill, up = hi.span.floor + head;
      const pieces = [];
      // Its own wall's piece first.
      pieces.push({ wall: host, f, offset: f.offset, width: f.width, own: true, span: hi.span,
        sill: Math.max(sill, 0), head: Math.min(head, hi.span.top - hi.span.floor),
        hasSill: lo >= hi.span.floor - SAME_POINT_FT, hasHead: up <= hi.span.top + SAME_POINT_FT });
      if (up <= hi.span.top + SAME_POINT_FT && lo >= hi.span.floor - SAME_POINT_FT) return;
      // The window's centre and its body's middle line, in plan.
      const hostMid = (hi.faces.startOff + hi.faces.endOff) / 2;
      const c = { x: host.start.x + hi.ux * f.offset + hi.nx * hostMid, z: host.start.z + hi.uz * f.offset + hi.nz * hostMid };
      walls.forEach(w => {
        if (w === host) return;
        if (Number(w.levelId) === Number(host.levelId) && (w.view || 'plan') === (host.view || 'plan')) return;
        const wi = infoOf(w);
        if (!wi || !wi.span) return;
        if (Math.abs(wi.ux * hi.uz - wi.uz * hi.ux) > 0.02) return;      // not the same way
        // Across: the two bodies, within half the thinner wall of each other.
        const across = (c.x - w.start.x) * wi.nx + (c.z - w.start.z) * wi.nz;
        const wLo = wi.faces.startOff, wHi = wi.faces.endOff;
        const hostHalf = hi.t / 2;
        const gap = Math.max(wLo - (across + hostHalf), (across - hostHalf) - wHi, 0);
        if (gap > Math.min(hi.t, wi.t) / 2 + SAME_POINT_FT) return;
        // Along: the window's width on this wall, cut to it.
        const along = (c.x - w.start.x) * wi.ux + (c.z - w.start.z) * wi.uz;
        const a0 = Math.max(along - f.width / 2, 0), a1 = Math.min(along + f.width / 2, wi.len);
        if (a1 - a0 < 0.25) return;
        // Up: the part of the window this wall's height takes in. A wall
        // standing on the floor over the window's own wall reaches down
        // through that floor's band to the wall's top (jb, 2 Dec 2026: "i
        // moved the basement window down a bit, i think its only halfway
        // through the floor band"): a head in the band is this wall's piece,
        // its head below its own floor.
        const overBand = wi.span.floor >= hi.span.top - SAME_POINT_FT
          && wi.span.floor - hi.span.top < BAND_REACH_FT;
        const reach = overBand ? Math.min(wi.span.floor, hi.span.top) : wi.span.floor;
        const bot = Math.max(lo, reach), top = Math.min(up, wi.span.top);
        if (top - bot < (overBand ? SAME_POINT_FT : 0.05)) return;
        if (!overBand && top - Math.max(lo, wi.span.floor) < 0.05) return;
        pieces.push({ wall: w, f, offset: (a0 + a1) / 2, width: a1 - a0, own: false, span: wi.span,
          sill: bot - wi.span.floor, head: top - wi.span.floor,
          hasSill: lo >= wi.span.floor - SAME_POINT_FT, hasHead: up <= wi.span.top + SAME_POINT_FT });
      });
      // ── AND THROUGH THE FLOOR BETWEEN (jb, 2 Dec 2026, seeing it drawn
      // with the band left solid: "the floor level isn't creating the hole
      // for the adjacent wall with the window moving up") ──────────────────
      // A piece that runs on down past its wall's floor reaches on to the top
      // of the wall under it -- the rim, the floor band and the sill plate
      // between are cut with it. `bandSill` is that reach, measured from the
      // piece's own wall's floor (so below zero).
      pieces.sort((a, b) => a.span.floor - b.span.floor);
      pieces.forEach((p, i) => {
        if (p.hasSill || i === 0) return;
        const under = pieces[i - 1].span.top;
        if (under < p.span.floor - SAME_POINT_FT) p.bandSill = Math.max(lo, under) - p.span.floor;
      });
      pieces.forEach(p => add(p.wall, { ...p, whole: { sill, head, lo, up } }));
    });
    // Own pieces of windows that stay in their wall are left out of the map:
    // nothing about them changes, so a painter only consults this for walls
    // something crosses.
    out.forEach((list, key) => {
      const kept = list.filter(p => !p.own || !(p.hasHead && p.hasSill));
      if (kept.length) out.set(key, kept); else out.delete(key);
    });
    return out;
  }

  // ── A BASEMENT WINDOW IS AS DEEP AS THE WALL OVER IT (jb, 3 Dec 2026) ───
  // "always have it sized for 2x6 ext wall if the upper floor is 2x6 ... in
  // the basement too and frame around any extra depth needed ... have a
  // ledge where the top is (but the window will carry through to the 2x6 up
  // top and the glass will all line up)"; asked, "should be a flush window
  // that is same width as main floor wall all the way down, extra in the
  // basement framed out with a ledge", and a 2x4 wall over it gives a 2x4
  // deep window. A window in a FOUNDATION wall with a wall standing over it
  // on the storey above (the same tolerance as stackedWindowPieces) sits in
  // that wall's body, flush with both its faces; the rest of the concrete's
  // depth is the framed-out return round it, open to the basement.
  // By window id: { lo, hi } across its own wall (feet along the wall's
  // left-hand normal from its stored line, the measure wallFaceOffsets
  // gives), with the wall's own faces as wallLo / wallHi, and the wall over
  // it as `above`. Only where the wall over is thinner than the window's.
  // The plate a basement window sits on, on the concrete (jb, 12 Dec 2026).
  const WINDOW_SILL_PLATE_THICK_IN = 1.5;
  function windowDepthBands(env, stack) {
    const out = new Map();
    const fens = typeof env.fenestrations === 'function' ? env.fenestrations() || [] : [];
    const windows = fens.filter(f => f && f.type === 'window' && f.width > 0);
    if (!windows.length || !stack) return out;
    const WT = window.DraftWallTypes, G = window.DraftGeometry2D;
    const walls = (env.walls() || []).filter(w => w && w.start && w.end && !w.endCapOf);
    const cache = {};
    const geo = new Map();
    const geoOf = w => {
      if (geo.has(w)) return geo.get(w);
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, len = Math.hypot(dx, dz);
      let t = 0;
      try { t = WT && WT.wallThicknessFt ? WT.wallThicknessFt(w) : 0; } catch (e) { t = 0; }
      if (!(t > 0)) t = 5.5 / 12;
      const faces = G && G.wallFaceOffsets ? G.wallFaceOffsets(w, t) : { startOff: -t / 2, endOff: t / 2 };
      const it = len > SAME_POINT_FT ? { len, ux: dx / len, uz: dz / len, nx: -dz / len, nz: dx / len, t, faces,
        span: stackWallSpanFt(env, stack, w, cache) } : null;
      geo.set(w, it);
      return it;
    };
    const isBasement = w => (w.view || 'plan') === 'foundation' || Number(w.levelId) === 1;
    const byId = new Map(walls.map(w => [String(w.id), w]));
    windows.forEach(f => {
      const host = byId.get(String(f.wallId));
      if (!host || !isBasement(host)) return;
      const hi = geoOf(host);
      if (!hi || !hi.span) return;
      const hLo = Math.min(hi.faces.startOff, hi.faces.endOff), hHi = Math.max(hi.faces.startOff, hi.faces.endOff);
      const hostMid = (hLo + hHi) / 2;
      const c = { x: host.start.x + hi.ux * f.offset + hi.nx * hostMid, z: host.start.z + hi.uz * f.offset + hi.nz * hostMid };
      let best = null;
      walls.forEach(w => {
        if (w === host || isBasement(w) || w.hoodOf || w.pony) return;
        const wi = geoOf(w);
        if (!wi || !wi.span) return;
        if (Math.abs(wi.ux * hi.uz - wi.uz * hi.ux) > 0.02) return;
        // The storey right over the basement: its floor at the concrete's
        // top, give or take a floor band.
        if (wi.span.floor < hi.span.top - SAME_POINT_FT || wi.span.floor - hi.span.top > BAND_REACH_FT) return;
        // The window's middle falls on it, along.
        const along = (c.x - w.start.x) * wi.ux + (c.z - w.start.z) * wi.uz;
        if (along < -SAME_POINT_FT || along > wi.len + SAME_POINT_FT) return;
        // Its body, across the window's wall.
        const across = o => (w.start.x + wi.nx * o - host.start.x) * hi.nx + (w.start.z + wi.nz * o - host.start.z) * hi.nz;
        const a = across(wi.faces.startOff), b = across(wi.faces.endOff);
        const wLo = Math.min(a, b), wHi = Math.max(a, b);
        const gap = Math.max(hLo - wHi, wLo - hHi, 0);
        if (gap > Math.min(hi.t, wi.t) / 2 + SAME_POINT_FT) return;
        const lo = Math.max(wLo, hLo), hi2 = Math.min(wHi, hHi);
        if (!(hi2 - lo > 0.1)) return;
        const miss = Math.abs(((wLo + wHi) / 2) - ((hLo + hHi) / 2));
        if (!best || miss < best.miss) best = { lo, hi: hi2, miss, above: w };
      });
      if (!best || !(hHi - hLo - (best.hi - best.lo) > 0.05)) return;
      out.set(String(f.id), { lo: best.lo, hi: best.hi, wallLo: hLo, wallHi: hHi, above: best.above });
    });
    return out;
  }

  // How deep the buck shows in the top of the concrete at this plan point, in
  // FEET. Zero where the slab has caught up with the pour.
  function garageDoorOpeningFt(env, garage, pt) {
    if (!garageDoorDatum(env, garage) || !pt) return 0;
    // A thickened edge is one level pour with no buck formed in it: its doors
    // close onto the slab top (jb, 5 Dec 2026, E1 of a lone garage).
    if (typeof env.garageFoundation === 'function' && env.garageFoundation(garage) === 'thickened') return 0;
    return garageSlabBelowConcreteIn(garageDepthFt(env, garage, pt)) / 12;
  }

  // Top of a frost-wall garage's CONCRETE, on the section's foundation datum
  // -- one sill plate below where its walls bear. See garageBearing.
  function frostWallTop(env, fdn, garage) {
    if (isDetachedGarage(garage)) {
      return fdn.grade + DETACHED_BEAM_ABOVE_GRADE_IN / 12;
    }
    return fdn.wallTop - garageSillDropFt(envBuildType(env), 'frostwall')
      - GARAGE_BEAM_PLATE_IN / 12;
  }

  // ── THE FASCIA IS BANDED ONCE, OVER THE EAVE'S TRUE LENGTH ───────────────
  //
  // An eave gets its band from two passes. The SILHOUETTE bands each run it
  // finds; the FACE-EDGE pass then bands eaves from the real face polygons and
  // subtracts whatever the silhouette already drew, so the stretches the
  // silhouette could not see still get one.
  //
  // THE SILHOUETTE IS SAMPLED AND THE FACE EDGE IS EXACT, and that is the
  // whole bug. It walks the cut in 240 steps and probes 40 depths at each for
  // the tallest roof surface; near a roof's outer corner the roof is a sliver
  // in depth, every probe misses it, and the run simply stops early. Measured
  // on the bungalow's front elevation:
  //
  //     silhouette run   u0 -22        u1 46.25
  //     eave face edge   u0  22.947    u1 48      -> 46.25..48 survives
  //
  // Twenty-one inches of fascia, hanging off the end of an eave that had
  // already been banded to within two feet of there. Three runs in that one
  // elevation ended short -- by 1.75 ft, 1.0 ft and 0.167 ft -- and the
  // `> 0.2` filter downstream is why only some of them were ever visible:
  // 0.167 was dropped by luck and 1.75 was not.
  //
  // SO THE RUN IS GROWN TO WHAT IT APPROXIMATES, rather than the leftover
  // being filtered harder. A run that overlaps an eave edge is part of that
  // eave, and the eave's own ends are known exactly -- so the band is drawn
  // over them and the subtraction downstream then finds nothing left. Raising
  // the filter instead would trade the stub for a GAP, since the sampling
  // shortfall is real and the eave would simply stop early; and a tolerance
  // is what produced this in the first place.
  //
  // PURE, AND SEPARATE, so it can be checked. Everything around it is canvas
  // work that has to be looked at; this is arithmetic that can be measured.
  //
  // ── AND ONLY AS FAR AS THE SAMPLING COULD HAVE MISSED ────────────────────
  //
  // Movie, 29 Sep, on a BILEVEL + ATTACHED ROOM-OVER GARAGE: a line leaves the
  // top of the little lean-to, crosses the house face climbing slightly, and
  // stops in mid-wall meeting nothing at either end. It is this growth.
  //
  // On that E2 the lean-to tying the garage to the house is the tallest
  // surface for four feet and the HOUSE roof takes over after that, so the run
  // is u -7..-3.17. The garage's far eave is at the same plate and runs the
  // whole depth of the garage, u -7..21. Equal tops, overlapping intervals --
  // so a four-foot run was grown to twenty-eight, and the outline's closing
  // riser went in at u 21 with the slope run out to meet it. Twenty-four feet
  // of line across the middle of a wall.
  //
  // WHAT IS BEING CORRECTED IS A SAMPLING SHORTFALL, so the correction is
  // bounded by what the sampling can hide: a corner the probes stepped over,
  // a sample or two of u. A run ending where another surface RISES IN FRONT
  // of it is not short of anything -- it ends at an intersection, found to
  // within a step -- and the eave carrying on past that point belongs to the
  // part of the roof now behind something else. Reach is that bound; the
  // caller passes it in samples of its own cut, and the eave's exact end is
  // still what an end inside the bound is snapped to.
  //
  // No reach given means unbounded, which is how the pure checks state the
  // height and overlap rules in their own numbers.
  function extendRunsToEaves(runs, eaves, eps = 0.05, reach = Infinity) {
    if (!Array.isArray(runs) || !Array.isArray(eaves)) return runs;
    return runs.map(run => {
      let u0 = run.u0, u1 = run.u1;
      eaves.forEach(eave => {
        // SAME BAND, OR IT IS A DIFFERENT EAVE. A garage roof on its own plate
        // runs at another height through the same stretch of paper, and
        // growing one to the other's ends would stretch a band across a roof
        // it has nothing to do with.
        if (Math.abs(eave.top - run.top) > eps) return;
        // TOUCHING COUNTS AS OVERLAP. The sampling stops short, so the run's
        // end and the edge's start can be a sample apart rather than crossing.
        //
        // AND "A SAMPLE APART" MEANS A SAMPLE, not eps. jb, 27 Nov 2026, E3
        // of TIMBERHOUSE: a gable seen end on, 0" overhang, 18" fascia. The
        // side eave projects to a point at the wall's corner and the run
        // stopped 0.075 ft (one sample) short of it -- further than eps --
        // so the run was not grown and its closing riser hung the whole 18"
        // board 7/8" inside the corner, a second line beside the edge.
        // Half the reach is one sample of the caller's cut.
        const touch = Number.isFinite(reach) ? Math.max(eps, reach / 2) : eps;
        if (eave.u1 < u0 - touch || eave.u0 > u1 + touch) return;
        u0 = Math.min(u0, Math.max(eave.u0, run.u0 - reach));
        u1 = Math.max(u1, Math.min(eave.u1, run.u1 + reach));
      });
      return { ...run, u0, u1 };
    });
  }

  // ── A SPLIT STANDS ITS HALF-LEVELS WHERE PROJECT DOES ─────────────────
  //
  // Movie, 2 Oct: the premade BILEVEL takes its "floor heights and
  // thicknesses" from PROJECT, and "the BILEVEL needs a entry floor sitting on
  // the foundation wall". So on a BILEVEL or MOD BILEVEL that has an ENTRY:
  //
  //   ENTRY        on the SILL atop the 5'-0" pour; its joists and the wood
  //                fill wall beside them both reach MAIN's bearing line, so
  //                its wall is the fill less its own package (3'-4 3/4").
  //   MAIN FL      the datum, 0 -- as on every drawing. It is NOT the lowest
  //                floor here, which is the whole point of the change.
  //   OVER GARAGE  (MOD BILEVEL) the lower 2nd floor: its deck the typed
  //                deck-to-deck above ENTRY's, not a storey over MAIN.
  //
  // The numbers are PROJECT's own -- its section table row through
  // DraftLevelAssembly.splitValues -- and the arithmetic is its
  // buildWallSection's: fill = entry wall + entry package.
  //
  // Any other level (a 2ND FL the default stack carries) climbs from MAIN as
  // before. Returns null when the drawing is not a split with an ENTRY, and
  // the plain stack is used.
  const ENTRY_LEVEL_ID = 2;
  function splitFloorStack(env, floors) {
    const LA = window.DraftLevelAssembly;
    if (!LA || !LA.isSplitType || !LA.isSplitType(envBuildType(env))) return null;
    const ids = floors.map(level => Number(level.id));
    if (!ids.includes(2) || !ids.includes(3)) return null;
    const type = envBuildType(env);
    const split = LA.splitValues(type, env.sectionRow ? env.sectionRow(type) : null);
    const pkgFt = id => env.levelFloorFt(id);
    const main = env.levelAssembly(3);
    const mainPkgFt = split.mainJoistDepthIn || split.mainSheathingIn
      ? ((split.mainJoistDepthIn ?? main.joistDepthIn) + (split.mainSheathingIn ?? main.sheathingIn)) / 12
      : pkgFt(3);
    const place = {};
    place[3] = { floorTop: 0, floorBottom: -mainPkgFt, wallTop: storeyWallFt(env, 3, split.mainWallHeightFt, [window.DraftLevelAssembly.DEFAULT_WALL_TOP_FT]) };
    const entrySill = -mainPkgFt - split.woodFillHeightFt;
    place[2] = { floorBottom: entrySill, floorTop: entrySill + pkgFt(2), wallTop: -mainPkgFt };
    if (split.upper && ids.includes(4)) {
      const deck = place[2].floorTop + split.upperDeckAboveEntryFt;
      place[4] = { floorTop: deck, floorBottom: deck - pkgFt(4), wallTop: deck + storeyWallFt(env, 4, split.upperWallHeightFt, [window.DraftLevelAssembly.DEFAULT_WALL_TOP_FT]) };
    }
    // Everything else stacks on the last FULL storey below it in the list.
    let under = place[3];
    return floors.map(level => {
      const id = Number(level.id);
      const assembly = env.levelAssembly(id);
      let at = place[id];
      if (!at) {
        const floorTop = under.wallTop + pkgFt(id);
        at = { floorTop, floorBottom: floorTop - pkgFt(id), wallTop: floorTop + storeyWallFt(env, id, assembly.wallHeightFt) };
      }
      if (id !== 2 && id !== 4) under = at;
      return {
        id: level.id, name: level.name, ...at,
        joistDepthIn: assembly.joistDepthIn,
        // WHAT KIND OF JOIST, carried so the band can NAME it -- see the
        // note on the band's own label in drawSection. Both stack builders
        // carry it, because a split is where a garage deck most often sits
        // beside a house deck and the two are not the same joist.
        joistType: assembly.joistType,
        sheathingIn: assembly.sheathingIn,
      };
    });
  }

  // ── A STOREY'S HEIGHT IS ITS WALLS' (jb, 28 Nov 2026) ──────────────────
  //
  // PROJECT's wall height is the fallback, not the answer: the storey stands
  // as tall as most of the wall length drawn on it (level-assembly.js
  // storeyWallHeightFt says which walls count, and why 8'-0" reads as
  // PROJECT). Walls on a garage's outline are the garage's, at its own
  // plate, and are left out here the way garageOfWall leaves them out of
  // every other house question -- an untagged old garage must not outvote
  // the house.
  function storeyWallFt(env, levelId, projectFt, alsoProject) {
    const LA = window.DraftLevelAssembly;
    if (!LA || !LA.storeyWallHeightFt || typeof env.walls !== 'function') return projectFt;
    const cache = {};
    const onLevel = (env.walls() || []).filter(wall => Number(wall.levelId) === Number(levelId));
    const garageOf = wall => (typeof env.garageOutlines === 'function' ? garageOfWall(wall, env, cache) : null);
    const walls = onLevel.filter(wall => !garageOf(wall));
    // A STOREY THAT IS ONLY A DETACHED GARAGE IS AS TALL AS THE GARAGE (jb,
    // 10 Dec 2026: the E3 level line read the house's +8'-1 1/8" over a
    // garage typed to 11'-1 1/8"). With no house wall standing on the storey
    // the garage's own walls -- its bay, or the room over it -- say how tall
    // it is, so the level line, the room's floor and the stair follow them.
    const standing = wall => (wall.view || 'plan') === 'plan' && wall.hoodOf == null
      && !((Number(wall.baseHeight) || 0) > 0.01) && Number(wall.topHeight) >= 5;
    if (!walls.some(wall => standing(wall) && wall.body !== 'garage')) {
      const detached = onLevel.filter(wall => {
        const garage = garageOf(wall);
        return garage && isDetachedGarage(garage) && standing(wall);
      }).map(wall => ({ ...wall, body: undefined }));
      if (detached.length) return LA.storeyWallHeightFt(detached, levelId, projectFt, alsoProject);
    }
    return LA.storeyWallHeightFt(walls, levelId, projectFt, alsoProject);
  }

  function sectionLevelStack(env) {
    const floors = env.floorLevels();
    if (!floors.length) return null;
    let floorTop = 0;
    const splitStack = splitFloorStack(env, floors);
    const split = splitStack ? window.DraftLevelAssembly.splitValues(envBuildType(env),
      env.sectionRow ? env.sectionRow(envBuildType(env)) : null) : null;
    const stack = splitStack || floors.map((level, index) => {
      if (index > 0) {
        floorTop += storeyWallFt(env, floors[index - 1].id, env.levelAssembly(floors[index - 1].id).wallHeightFt)
          + env.levelFloorFt(level.id);
      }
      const assembly = env.levelAssembly(level.id);
      return {
        id: level.id, name: level.name,
        floorTop,
        floorBottom: floorTop - env.levelFloorFt(level.id),
        wallTop: floorTop + storeyWallFt(env, level.id, assembly.wallHeightFt),
        joistDepthIn: assembly.joistDepthIn,
        joistType: assembly.joistType,
        sheathingIn: assembly.sheathingIn,
      };
    });
    // The lowest DECK, which on a split is ENTRY and not the first in the list.
    const lowest = stack.reduce((low, level) => (level.floorBottom < low.floorBottom ? level : low), stack[0]);
    const foundationAssembly = env.levelAssembly(1);
    const wallTop = lowest.floorBottom;
    // ── THE PLATE COMES OFF BEFORE THE POUR DOES ─────────────────────────
    //
    // Movie, 25 Sep, on E4 of a 1 STOREY + GARAGE: "the 'main floor' is still
    // on top of the garage in the elevation" ... "to me it looks like the
    // edge of the main floor line that is showing through".
    //
    // WHAT HE WAS LOOKING AT WAS THE GARAGE'S OWN TOP OF CONCRETE, standing
    // exactly where the house's floor package ends -- both at -1.0521 on that
    // build, equal to four decimals -- so the two surfaces met with no step
    // and read as one main-floor band running the width of the sheet.
    //
    // `wallTop` IS THE BEARING LINE: it is the lowest floor's underside, which
    // is the top of the sill plate, and gradeFromBearing below is named for
    // taking it. `levelWallTopFt` is NOT the same kind of number -- it reads
    // the foundation WALLS, and the builder writes those at the POUR, 8'-0".
    // level-assembly.js says the difference in capitals: FOUNDATION_WALL_TOP_FT
    // "IS THE BEARING LINE, WHICH IS NOT THE CONCRETE'S OWN HEIGHT ... pour +
    // plate", 8'-1 1/2" against 8'-0" (Movie, 7 Sep: "default is 8\" conc wall
    // with 1.5\"").
    //
    // SUBTRACTING THE POUR FROM THE BEARING LINE LEFT THE BASE ONE PLATE
    // HIGH, and every face measured from it drew a plate too tall -- topping
    // out at the bearing line instead of at the concrete. On the house that
    // is invisible: the rim band sits directly on it. On the garage there is
    // nothing above it, so the line shows.
    //
    // THE CHAIN CLOSES ONCE THE PLATE COMES OFF FIRST. Measured on his build,
    // before and after:
    //
    //     wallTop (bearing)        -1.0521
    //       less plate  1 1/2"     -1.1771   top of concrete
    //       less pour   8'-0"      -9.1771   bottom of concrete  (was -9.0521)
    //
    //     every foundation face's top   -1.0521  ->  -1.1771
    //     grade + GARAGE_BEAM_ABOVE_GRADE_FT    =   -1.1771
    //     the house out of the ground   15 1/2"  ->  14"
    //
    // -- which is the rule the builder already follows and the painter was
    // drawing 1 1/2" away from. The garage's concrete now tops out a plate
    // BELOW the house's floor bottom, so the junction carries a step instead
    // of a line that reads as the main floor carrying over the garage.
    //
    // THE FOOTINGS MOVE WITH IT, because footingBottom is measured from this
    // base. That is the correction, not a side effect: the wall is a plate
    // taller than the painter had it, so its underside is a plate deeper.
    // A SPLIT POURS ITS OWN WALL: PROJECT's 5'-0", with the rest of the
    // basement made up in wood above the sill.
    const wallBottom = wallTop - houseSillPlateFt()
      - (split ? split.fdnWallHeightFt : env.levelWallTopFt(1, 'foundation'));
    // ── A ROOF BEARS ON THE WALLS THAT HOLD IT UP ────────────────────────
    //
    // `bearing` was the top of the TOPMOST FLOOR LEVEL IN THE STACK, and the
    // stack comes from floorLevels(), which keeps a level because it has a
    // floor layer view -- never because anything was built there. The default
    // stack always carries 2ND FL, so every ONE-STOREY house on both pages
    // drew its roof a whole storey above the walls under it.
    //
    // Measured on Movie's own bungalow, kept as the harness fixture: the
    // house roof bore at 17.240 and the garage roof -- which carries its own
    // plate and was therefore right -- at 8.094, with ZERO walls on the level
    // the house roof was standing on. He reported it as "the roof is real
    // messed on this one"; it was the roof standing on nothing.
    //
    // IT WENT UNSEEN FOR WANT OF SOMETHING CORRECT BESIDE IT. Until the
    // garage got a roof there was no second one in the elevation to disagree
    // with, and one floating roof alone reads as how the thing draws.
    //
    // THE TOPMOST OCCUPIED STOREY, then -- and occupancy is asked of the
    // walls rather than of the level list, because the level list is the
    // thing that was wrong. env.walls() is already in this env's contract, so
    // nothing new is required of the three pages that build one.
    //
    // A NO-OP WHEREVER THE TOP FLOOR IS OCCUPIED, which is what makes it safe
    // in the one file that draws every elevation and section on both pages:
    // `standing` ends at the same level `stack` does, so the number does not
    // move. With NO level occupied it falls back to the old answer rather
    // than to the ground -- an empty drawing has no walls to bear on and a
    // bearing at zero would put its roof through the floor.
    const built = new Set((env.walls() || []).map(wall => Number(wall.levelId)));
    const standing = stack.filter(level => built.has(Number(level.id)));
    // The TALLEST standing storey: on a split the list does not climb in
    // order, so the last one is not always the top.
    const tallest = list => list.reduce((top, level) => (level.wallTop > top.wallTop ? level : top), list[0]);
    // A SPLIT'S HOUSE ROOF LANDS ON MAIN FL'S CEILING. The storey over its
    // garage is roofed on its own level (see roofBaseElev), so the house roof
    // does not ride up to it -- PROJECT's own section says the same: "a stack
    // that stops at MAIN FL lands the eave on MAIN FL's ceiling".
    const splitMain = splitStack && stack.find(level => Number(level.id) === 3);
    const bearer = splitMain || (standing.length ? tallest(standing) : tallest(stack));
    // The split row's slab and footing where it typed them, as PROJECT reads.
    const slabIn = split?.slabThicknessIn ?? foundationAssembly.slabThicknessIn;
    const footingIn = split?.footingDepthIn ?? foundationAssembly.footingDepthIn;
    // ── A DRAWING WITH NO HOUSE UNDER IT HAS NO BASEMENT TO SHOW ─────────
    //
    // jb, 4 Dec 2026, on a lone detached THICKENED EDGE garage: S2 listed
    // -9'-0 1/4" and -9'-11 1/4", the HOUSE's slab and footing, and sized
    // the sheet to reach them, when there is no house and no concrete below
    // the 1'-0" edge. Every wall is the garage's, none is concrete, and the
    // garage floor is a thickened edge: the drawing stops a little under grade.
    const ownerCache = {};
    const allWalls = (env.walls() || []).filter(wall => wall && wall.start && wall.end);
    // Asked cheapest first, and only of an env that can answer: some callers
    // hand in a bare env with no garage outlines or floors at all.
    const isGarageWall = wall => (typeof env.garageOutlines === 'function'
      ? garageOfWall(wall, env, ownerCache) !== null
      : String(wall.body || '').trim() === 'garage');
    const slabOnly = typeof env.floors === 'function'
      && (env.floors() || []).some(floor => floor.garage && floor.thickenedEdge)
      && allWalls.length > 0
      && allWalls.every(wall => (wall.view || 'plan') !== 'foundation' && isGarageWall(wall));
    // GROUND DOWN TO SLAB (house text GROUND, jb 11 Dec 2026): the grade is
    // the top of the basement slab, and the house stands up out of it.
    const grade = foundationAssembly.groundAtSlab === true && !slabOnly
      ? wallBottom + slabIn / 12 : gradeFromBearing(wallTop);
    return {
      floors: stack,
      bearing: bearer.wallTop,
      split: !!splitStack,
      foundation: {
        wallTop, wallBottom,
        grade,
        slabOnly,
        // The deepest thing drawn: the house footing, or under a lone
        // thickened edge a foot of ground below grade.
        drawnBottom: slabOnly ? grade - 1 : wallBottom - footingIn / 12,
        slabTop: wallBottom + slabIn / 12,
        slabIn,
        footingBottom: wallBottom - footingIn / 12,
        footingIn,
        footingWidthIn: env.footingWidthIn(1),
      },
    };
  }

  // ── BODY MEMBERSHIP: ONE SOURCE OF TRUTH (board #293) ──────────────────
  //
  // A drawing is bodies, not one building, and every painter below has to ask
  // "which body?" before "which level?". Until now this file answered that
  // question three different ways:
  //
  //   * two VERBATIM copies of the wall rule -- one closure inside
  //     sectionWallCrossings, an identical one inside drawElevationView.
  //   * roofBaseElev read the STORED flag `roof.garage === true`.
  //
  // Two definitions disagree the first time they drift, and a duplicated one
  // drifts by being edited in one place. Both are fixed here: geometry is the
  // single definition, and it lives once.
  //
  // ROOFS ARE DERIVABLE, and that was worth measuring rather than assuming.
  // A roof's points are the source outline OFFSET by the overhang, so
  // edgeOnOutline can never match them -- but each roof point carries the
  // srcId of the outline point it was offset from (`_linkVertex` at the
  // generator). Measured on a real bone build with an attached garage,
  // 8 Sep 2026:
  //
  //   house outline   op-2 op-3 op-11 op-12 op-4 op-5
  //   garage outline  op-11 op-15 op-16 op-12
  //   house roof      op-2 op-3 op-11 op-12 op-4 op-5   <- the house exactly
  //   garage roof     op-11 op-15 op-16 op-12           <- the garage exactly
  //
  // SET EQUALITY, NOT OVERLAP, and the measurement is what proves it: an
  // attached garage WELDS onto the house at shared master points, so the
  // house roof and the garage outline genuinely share op-11 and op-12. An
  // overlap test calls the house roof a garage roof and drops the main roof
  // a storey. Equality does not.
  const srcIdsOf = points => {
    const ids = new Set();
    (points || []).forEach(pt => { if (pt && pt.srcId) ids.add(pt.srcId); });
    return ids;
  };
  const sameIds = (a, b) => a.size === b.size && a.size > 0
    && [...a].every(id => b.has(id));

  // The garage outline a WALL lies on, or null. One home for the rule that
  // used to be copied twice. `cache` is a per-call object so the outline
  // lookup still happens once per level, exactly as the closures did.
  // ── AND A FOUNDATION WALL SAYS SO ITSELF ───────────────────────────────
  //
  // Geometry alone cannot answer for a garage's grade beam, and every painter
  // that asks about the FOUNDATION view was getting `null`.
  //
  // env.garageOutlines(levelId) filters outlines to that level exactly, and
  // MODEL.html's raiseGarageConcrete builds the beam with `withOutline: false`
  // -- so a garage has ONE outline, on MAIN FL, and none on FOUNDATION. The
  // beam walls lie exactly ON that outline, but they are asked about against
  // level 1's list, which is empty. Measured on a 2 STOREY + GARAGE + ROOM
  // OVER saved from the app on 25 Sep: all four grade-beam walls resolved to
  // `house`, and with them the frost-wall garage slab block (which filters on
  // `c.garage`) never fired at all and the grade-beam slab always took its
  // fallback arm.
  //
  // THE RECORD ALREADY KNEW. raiseGarageConcrete tags those walls
  // `body: 'garage'` and drawing-format.js:507 persists it, so the answer was
  // in the file the whole time and this function was re-deriving it from
  // geometry that had been filtered away. The marker is authoritative and
  // cannot produce a false positive, so it is asked only after the geometric
  // answer comes back empty -- nothing that resolved before resolves
  // differently now.
  //
  // WHY IT WENT UNSEEN: proto/repro-garage-house.draft was saved by an older
  // builder that wrote a garage outline on EVERY level, level 1 included. The
  // geometric path finds it there, so the harnesses reading that fixture were
  // green on a shape the app has not produced for some time -- a check
  // passing because the fixture has something the program no longer makes.
  function garageOfWall(wall, env, cache) {
    const list = cache[wall.levelId]
      || (cache[wall.levelId] = env.garageOutlines(wall.levelId));
    const hit = list.find(garage => env.edgeOnOutline(wall.start, wall.end, garage));
    if (hit) return hit;
    if (String(wall.body || '').trim() !== 'garage') return null;
    // The wall says it is a garage's. Find WHICH by looking for the outline it
    // lies on, on any storey -- a foundation beam is raised from the garage's
    // own loop, so it sits on that boundary wherever the outline is filed.
    const levels = (env.floorLevels() || []).map(level => level.id);
    for (const levelId of levels) {
      const others = cache[levelId] || (cache[levelId] = env.garageOutlines(levelId));
      const found = others.find(garage => env.edgeOnOutline(wall.start, wall.end, garage));
      if (found) return found;
    }
    return null;
  }

  // ── ONE GARAGE, FILED ONCE PER STOREY ─────────────────────────────────
  //
  // `garageOutlines(levelId)` answers the records ON THAT LEVEL, so a garage
  // that reaches two storeys comes back as two objects -- different `id`,
  // shared `masterId` -- and garageOfWall caches per level, which means a
  // FOUNDATION wall and the plan wall standing on it get two different objects
  // for the one garage.
  //
  // WHICH MAKES `===` A TRAP, and it cost a reading: the section's buck pass
  // paired a door with the concrete under it by object identity and found
  // nothing on repro-garage-house, whose outline is filed on levels 1 and 3
  // (outline-21 / outline-22, both master outline-13), while
  // repro-2storey-garage-beam -- filed once -- worked. A defect that shows on
  // one fixture and not the other, from a test that looks exact.
  const sameGarageBody = (a, b) => !!a && !!b && (a === b
    || (a.masterId && a.masterId === b.masterId)
    || a.masterId === b.id || b.masterId === a.id);

  // The garage outline a ROOF was generated from.
  //
  // Three answers, and the third is the honest one rather than a hedge:
  //   an outline  -- this roof is that garage's
  //   null        -- decidable, and it is not a garage roof
  //   undefined   -- UNDECIDABLE: the roof carries no source links at all
  //                  (hand-built geometry, or a drawing older than linking),
  //                  so geometry has no opinion and the stored flag is all
  //                  there is.
  function garageOfShape(shape, env, levelId) {
    const ids = srcIdsOf(shape.points);
    if (!ids.size) return undefined;
    const found = env.garageOutlines(levelId)
      .find(garage => sameIds(srcIdsOf(garage.points), ids));
    return found || null;
  }

  function garageOfRoof(roof, env) {
    return garageOfShape(roof, env,
      roof.sourceLevelId != null ? roof.sourceLevelId : roof.levelId);
  }

  // FLOORS HAVE THE SAME SHAPE, and the sweep found it where the work order
  // had not looked. A garage slab is generated from the garage outline and
  // carries its srcIds exactly -- measured on the garage fixture:
  //
  //   outline-22 (garage, level 1)  op-11 op-15 op-16 op-12
  //   floor-62   (slab,   level 1)  op-11 op-15 op-16 op-12
  //
  // so `floor.garage` is a second stored flag of exactly the class board
  // #293 was about.
  //
  // THE PAINTERS STILL READ THE FLAG, deliberately. Switching roofBaseElev
  // to geometry was one call site and paid for itself; floor.garage is read
  // across the slab, grade-beam, frost-wall and thickened-edge paths, and
  // moving all of them buys no behaviour -- the drift check below already
  // makes flag and geometry provably identical wherever geometry can
  // decide. Written down rather than done, so the next person chooses with
  // the measurement in hand instead of rediscovering it.
  function garageOfFloor(floor, env) {
    return garageOfShape(floor, env, floor.levelId);
  }

  // IS this a garage roof. Geometry decides whenever it can; the stored flag
  // answers only where geometry cannot see. That is the "one definition"
  // this board asked for, with the fallback named instead of hidden.
  function isGarageRoof(roof, env) {
    const derived = env && typeof env.garageOutlines === 'function'
      ? garageOfRoof(roof, env) : undefined;
    if (derived === undefined) return roof.garage === true;
    return derived !== null;
  }

  // THE DRIFT DETECTOR, and the reason this board did not simply delete the
  // flag. Where geometry CAN decide, the stored flag must agree with it; a
  // disagreement means an outline was edited after generation, or a roof was
  // regenerated against a stale flag. Returns the roofs that disagree, so a
  // spec can assert the list is empty and SAY which roof drifted when it is
  // not. Silence on drift is what board #293 was.
  function bodyDrift(env) {
    const rows = [];
    const scan = (items, resolve, kind) => items.forEach(item => {
      const derived = resolve(item, env);
      if (derived === undefined) return;          // geometry has no opinion
      if ((derived !== null) === (item.garage === true)) return;
      rows.push({ id: item.id, kind, stored: item.garage === true, geometry: derived !== null });
    });
    scan(env.roofs(), garageOfRoof, 'roof');
    scan(env.floors(), garageOfFloor, 'floor');
    return rows;
  }

  // ── WHERE A FLOOR ACTUALLY IS (board #292) ─────────────────────────────
  //
  // A floor-assembly band claims "there is a framed floor here". The old
  // rule took min..max of the crossing positions within one body, which is
  // only the same claim when the body is solid all the way across. For a U
  // or courtyard footprint the cut crosses the same body's walls with a real
  // GAP between the wings, and one band bridged the open courtyard -- a
  // framed floor drawn over open air, the same lie audit C5 fixed for
  // garages, now inside a single body.
  //
  // THE FLOOR POLYGON IS THE ANSWER, not a pairing of wall crossings. The
  // work order proposed pairing consecutive crossings enter/exit along u,
  // and on today's fixtures that works -- every wall in both is exterior.
  // It stops working the moment an interior wall exists: a cut through a
  // partitioned house yields three crossings, the pairing opens a gap under
  // the partition, and the band stops in the middle of a floor that is
  // really there. closets.js already builds interior walls.
  //
  // A floor polygon has no such problem in either direction: a courtyard has
  // no floor over it, and a partition does not touch the polygon at all. It
  // is also the semantic truth rather than a proxy for it -- the question
  // was always "is there a floor here", and floors() answers it.
  //
  // Even-odd along the cut, which is why a U yields two runs and a
  // rectangle one.

  const pointInPolygon = (pt, pts) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
      const a = pts[i], b = pts[j];
      if ((a.z > pt.z) !== (b.z > pt.z)
        && pt.x < (b.x - a.x) * (pt.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };

  // The [s0,s1] parameter ranges along a->b that lie inside one polygon.
  const insideRanges = (a, b, pts) => {
    const hits = [];
    for (let i = 0; i < pts.length; i += 1) {
      const c = pts[i], d = pts[(i + 1) % pts.length];
      const denom = (b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x);
      if (Math.abs(denom) < 1e-9) continue;
      const s = ((c.x - a.x) * (d.z - c.z) - (c.z - a.z) * (d.x - c.x)) / denom;
      const t = ((c.x - a.x) * (b.z - a.z) - (c.z - a.z) * (b.x - a.x)) / denom;
      if (s < 0 || s > 1 || t < 0 || t > 1) continue;
      hits.push(s);
    }
    hits.sort((x, y) => x - y);
    // A cut through a VERTEX crosses two edges at the same parameter and
    // would toggle twice, turning a solid floor into two runs meeting at a
    // point. Collapse those before walking.
    const uniq = hits.filter((s, i) => i === 0 || s - hits[i - 1] > SAME_POINT_FT);
    const ranges = [];
    let inside = pointInPolygon(a, pts);
    let start = inside ? 0 : null;
    uniq.forEach(s => {
      if (inside) { ranges.push([start, s]); inside = false; } else { start = s; inside = true; }
    });
    if (inside) ranges.push([start, 1]);
    return ranges;
  };

  // `runs` with the `holes` taken out, both merged u-runs.
  const subtractRuns = (runs, holes) => runs.flatMap(run => {
    let parts = [{ ...run }];
    holes.forEach(hole => {
      parts = parts.flatMap(part => {
        if (hole.max <= part.min || hole.min >= part.max) return [part];
        const out = [];
        if (hole.min > part.min) out.push({ min: part.min, max: hole.min });
        if (hole.max < part.max) out.push({ min: hole.max, max: part.max });
        return out;
      });
    });
    return parts;
  });

  // Merged u-runs where the cut lies over any of the given floor polygons.
  function floorRuns(cut, axis, floors) {
    const a = cut.startPt, b = cut.endPt;
    const uAt = s => (a.x + (b.x - a.x) * s) * axis.x + (a.z + (b.z - a.z) * s) * axis.z;
    const spans = [];
    floors.forEach(floor => {
      insideRanges(a, b, floor.points).forEach(([s0, s1]) => {
        const u0 = uAt(s0), u1 = uAt(s1);
        spans.push({ min: Math.min(u0, u1), max: Math.max(u0, u1) });
      });
    });
    spans.sort((x, y) => x.min - y.min);
    const merged = [];
    spans.forEach(span => {
      const last = merged[merged.length - 1];
      // Touching runs are one floor: two polygons meeting on a shared edge
      // are not a courtyard. Only a real opening survives this.
      if (last && span.min <= last.max + SAME_POINT_FT) last.max = Math.max(last.max, span.max);
      else merged.push({ ...span });
    });
    return merged;
  }

  // The cut carried on past both its ends far enough to clear `pts`, the
  // same line, so u along it reads the same.
  function longCut(cut, pts) {
    const a = cut.startPt, b = cut.endPt;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
    const reach = (pts || []).reduce((m, q) => Math.max(m, Math.hypot(q.x - a.x, q.z - a.z),
      Math.hypot(q.x - b.x, q.z - b.z)), 0) + 1;
    return { ...cut,
      startPt: { ...a, x: a.x - ux * reach, z: a.z - uz * reach },
      endPt: { ...b, x: b.x + ux * reach, z: b.z + uz * reach } };
  }

  // A deck's runs on a section: where the line, carried on past its ends,
  // lies over the deck, keeping each run the drawn line itself touches. The
  // cut's end stops the house, not the deck it reaches out onto.
  function deckRuns(cut, axis, deck) {
    const drawn = floorRuns(cut, axis, [deck]);
    if (!drawn.length) return [];
    return floorRuns(longCut(cut, deck.points), axis, [deck])
      .filter(run => drawn.some(d => d.max >= run.min - SAME_POINT_FT && d.min <= run.max + SAME_POINT_FT));
  }

  // Where the cut segment crosses a wall centreline: the position along the
  // viewer's horizontal axis, the wall, and how far along the wall it lands
  // (for reading fenestrations at the crossing).
  function sectionWallCrossings(env, cut, axis) {
    const a = cut.startPt, b = cut.endPt;
    const crossings = [];
    // A wall belongs to the garage it lies on, not just to a level: garage
    // walls are stored on the SAME level as the house walls with only a body
    // marker, so anything spanning "the level" has to ask which building
    // (audit C5). The elevation path already groups this way.
    const garagesByLevel = {};
    const garageFor = wall => garageOfWall(wall, env, garagesByLevel);
    // Where a garage's own roof bears, once per garage: null when it has none.
    const roofBaseByGarage = new Map();
    const garageRoofBase = garage => {
      if (!roofBaseByGarage.has(garage)) {
        const roof = env.roofs().find(r => {
          const g = garageOfRoof(r, env);
          if (g !== undefined) return !!g && sameGarageBody(g, garage);
          // UNDECIDABLE BY SOURCE LINKS -- the premade build raises its roofs
          // without them -- so the stored flag says it is a garage roof and
          // where it stands says whose.
          const pts = r.points || [];
          if (r.garage !== true || pts.length < 3) return false;
          const mid = { x: pts.reduce((a, q) => a + q.x, 0) / pts.length,
            z: pts.reduce((a, q) => a + q.z, 0) / pts.length };
          return pointInPolygon(mid, garage.points || []);
        });
        roofBaseByGarage.set(garage, roof ? roofBaseElev(roof, stack, env) : null);
      }
      return roofBaseByGarage.get(garage);
    };
    env.walls().forEach(wall => {
      // BONEYARD shelf walls live on negative pseudo levels and are not in
      // the building at all.
      if (wall.levelId < 0) return;
      const c = wall.start, d = wall.end;
      const denom = (b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x);
      if (Math.abs(denom) < 1e-9) return;   // parallel — an elevation face, not a cut
      const s = ((c.x - a.x) * (d.z - c.z) - (c.z - a.z) * (d.x - c.x)) / denom;
      const t = ((c.x - a.x) * (b.z - a.z) - (c.z - a.z) * (b.x - a.x)) / denom;
      if (s < 0 || s > 1 || t < 0 || t > 1) return;
      const px = a.x + (b.x - a.x) * s, pz = a.z + (b.z - a.z) * s;
      const type = (window.DraftWallTypes && window.DraftWallTypes.isCustomWall(wall) ? window.DraftWallTypes.wallTypeOf(wall) : WALL_TYPES.find(w => w.id === wall.wallType));
      const wallLen = Math.hypot(d.x - c.x, d.z - c.z);
      // A skewed wall reads wider on the section — its thickness over the
      // sine of the crossing angle, capped so near-parallel walls stay sane.
      const cutLen = Math.hypot(b.x - a.x, b.z - a.z);
      const sin = Math.abs(denom) / (cutLen * wallLen || 1);
      const totalFt = (type ? type.totalIn : 5.5) / 12;
      const width = totalFt / Math.max(sin, 0.35);
      // The stored line is the wall's REFERENCE LINE, not its centre: an
      // exterior wall keeps the outline on its exterior face (refLine
      // 'left'/'right', render-2d.js's rule), so the band centre sits half
      // the thickness inside it, along the wall's own +normal (-dz, dx).
      const nx = -(d.z - c.z) / (wallLen || 1), nz = (d.x - c.x) / (wallLen || 1);
      const axisDotN = axis.x * nx + axis.z * nz;
      const ref = wall.refLine || 'center';
      const acrossMid = (ref === 'left' ? totalFt / 2
        : ref === 'right' ? -totalFt / 2 : 0) + (window.DraftWallTypes && window.DraftWallTypes.wallLineShiftFt ? window.DraftWallTypes.wallLineShiftFt(wall) : 0);
      const uShift = acrossMid / ((axisDotN < 0 ? -1 : 1)
        * Math.max(Math.abs(axisDotN), 0.35));
      crossings.push({
        wall, u: px * axis.x + pz * axis.z + uShift,
        width,
        // WHICH WAY THE WALL'S SLICES RUN ALONG THE CUT: +1 when its first
        // (outside) slice is at the low end of the band.
        sliceSign: axisDotN < 0 ? -1 : 1,
        alongWall: t * wallLen,
        garage: garageFor(wall),
      });
    });
    return crossings;
  }

  // The elevation a roof bears on: a garage roof carries its own plate
  // height over the main-floor line, so a garage beside a two-storey house
  // keeps a one-storey roof; every other roof sits on top of the full wall
  // stack.
  function roofBaseElev(roof, stack, env) {
    // A ROOF HUNG AT A HEIGHT OF ITS OWN over the floor it is raised from
    // (house-text.js CANOPY, jb 11 Dec 2026: the little roof over a door):
    // `bearAtFt` over that floor's top -- the basement's slab for level 1.
    if (typeof roof.bearAtFt === 'number' && Number.isFinite(roof.bearAtFt) && roof.sourceLevelId != null) {
      const own = stack.floors.find(level => Number(level.id) === Number(roof.sourceLevelId));
      if (own) return own.floorTop + roof.bearAtFt;
      if (Number(roof.sourceLevelId) === 1 && stack.foundation && Number.isFinite(stack.foundation.slabTop)) {
        return stack.foundation.slabTop + roof.bearAtFt;
      }
    }
    const plate = Number(roof.plateHeightFt);
    if (isGarageRoof(roof, env) && Number.isFinite(plate) && stack.floors.length) {
      // A thickened edge garage's plate is measured off its slab.
      let lift = 0;
      try { lift = garageLiftFt(env, stack, garageUnderRoof(roof, env)); } catch (e) { lift = 0; }
      return stack.floors[0].floorTop + plate + lift;
    }
    // ON A SPLIT, A ROOF RAISED FROM A LEVEL BEARS ON THAT LEVEL'S CEILING. The
    // MOD BILEVEL's room over the garage sits 6'-3" over MAIN FL and carries
    // its own roof; at the house's bearing it would stand inside the room.
    // A ROOF DRAWN BY HAND ON A STOREY BEARS ON ITS `sourceLevelId`, the
    // storey under the one it was drawn on (Movie, 21 Oct: the lower roof
    // over the main floor, drawn on the 2nd floor beside the taller wall).
    if (roof.drawnOn != null && roof.sourceLevelId != null) {
      const own = stack.floors.find(level => Number(level.id) === Number(roof.sourceLevelId));
      if (own) return own.wallTop;
    }
    if (stack.split && roof.sourceLevelId != null) {
      const own = stack.floors.find(level => Number(level.id) === Number(roof.sourceLevelId));
      if (own) return own.wallTop;
    }
    return stack.bearing;
  }

  // ── WHERE A GABLE WALL STANDS OUT PAST THE WALL BELOW ─────────────────
  //
  // jb, 1 Dec 2026: "under the 'gable walls' for the 2nd floor roof that
  // covers entry can we put a light line under where soffit would be and add
  // the soffit for 3D". A gable wall dragged out on the ROOF plan (its set
  // back less than the overhang that would put it on the wall below) stands
  // on nothing: between its foot and the wall under it is an underside a
  // builder closes with a soffit, level at the plate the roof bears on.
  //
  // The stretches of gable edge `i` where that is so, measured along the
  // gable's WALL line (the edge moved in by its own overhang) from the
  // edge's first point: { lo, hi, off }, `off` the distance in from the
  // gable's wall line to the wall below's own line. A stretch where some
  // wall stands under the gable itself (within its thickness) has none.
  // Shared by the elevation's light line and the 3D soffit, so the two
  // never disagree about where one is.
  const GABLE_WALL_THICK_FT = 5.5 / 12;
  // A soffit this deep or less: further back than that the wall below is
  // some other wall across a porch or a garage, not the gable's own.
  const GABLE_SOFFIT_REACH_FT = 4;
  // `kindOf(roof, k)` reads an edge's kind where the caller knows better
  // than the file (the elevation's orphan JOINT, which draws as a gable).
  function gableSoffitSpans(env, stack, roof, i, kindOf = null) {
    const pts = roof && Array.isArray(roof.points) ? roof.points : [];
    const n = pts.length;
    const kind = k => (kindOf ? kindOf(roof, (k + n) % n) : (roof.edges || [])[(k + n) % n]) || 'eave';
    if (n < 3 || !stack || kind(i) !== 'gable' || geo().roofGableOpen(roof, i)) return [];
    const a = pts[i], b = pts[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (!(len > 0.5)) return [];
    const d = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
    let nIn = { x: -d.z, z: d.x };
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    if (!pointInPolygon({ x: mid.x + nIn.x * 0.05, z: mid.z + nIn.z * 0.05 }, pts)) nIn = { x: -nIn.x, z: -nIn.z };
    const ov = Array.isArray(roof.edgeOverhang) ? Number(roof.edgeOverhang[i]) : NaN;
    const over = Number.isFinite(ov) ? ov : (Number(roof.overhang) || 0);
    const wa = { x: a.x + nIn.x * over, z: a.z + nIn.z * over };
    const base = roofBaseElev(roof, stack, env);
    const under = [];
    (env.walls ? env.walls() : []).forEach(wall => {
      if (!wall || !wall.start || !wall.end || (wall.view || 'plan') !== 'plan') return;
      const wx = wall.end.x - wall.start.x, wz = wall.end.z - wall.start.z;
      const wLen = Math.hypot(wx, wz);
      if (!(wLen > 0.1) || Math.abs(wx * d.z - wz * d.x) / wLen > 0.05) return;
      const off = (wall.start.x - wa.x) * nIn.x + (wall.start.z - wa.z) * nIn.z;
      if (off < -0.5 || off > GABLE_SOFFIT_REACH_FT) return;
      // Any wall right under the gable carries it (a garage's own front,
      // whatever its plate); one further back must be on the storey the
      // roof bears on to close a soffit to.
      const level = stack.floors.find(l => Number(l.id) === Number(wall.levelId));
      const carries = off <= GABLE_WALL_THICK_FT + 1 / 12;
      if (!carries && (!level || Math.abs(level.wallTop - base) > 0.6)) return;
      const s0 = (wall.start.x - wa.x) * d.x + (wall.start.z - wa.z) * d.z;
      const s1 = (wall.end.x - wa.x) * d.x + (wall.end.z - wa.z) * d.z;
      const lo = Math.max(0, Math.min(s0, s1)), hi = Math.min(len, Math.max(s0, s1));
      if (hi - lo < 0.1) return;
      under.push({ lo, hi, off });
    });
    // Nearest first: a wall under the gable itself takes its stretch away,
    // else the nearest wall behind it is where that stretch's soffit ends.
    under.sort((p, q) => p.off - q.off);
    // Inside the eaves round its corners: out there the eave's own soffit
    // closes the underside already.
    const edgeOver = k => {
      const kk = (k + n) % n;
      if (kind(kk) !== 'eave') return 0;
      const v = Array.isArray(roof.edgeOverhang) ? Number(roof.edgeOverhang[kk]) : NaN;
      return Math.max(0, Number.isFinite(v) ? v : (Number(roof.overhang) || 0));
    };
    let open = [{ lo: edgeOver(i - 1), hi: len - edgeOver(i + 1) }].filter(o => o.hi - o.lo > 0.1);
    const spans = [];
    under.forEach(w => {
      const next = [];
      open.forEach(o => {
        const lo = Math.max(o.lo, w.lo), hi = Math.min(o.hi, w.hi);
        if (hi - lo < 0.1) { next.push(o); return; }
        if (w.off > GABLE_WALL_THICK_FT + 1 / 12) spans.push({ lo, hi, off: w.off });
        if (lo - o.lo > 0.01) next.push({ lo: o.lo, hi: lo });
        if (o.hi - hi > 0.01) next.push({ lo: hi, hi: o.hi });
      });
      open = next;
    });
    return spans.sort((p, q) => p.lo - q.lo)
      .map(s => ({ ...s, base, wa, dir: d, inward: nIn }));
  }

  // ── AND THE ELEVATION THE ROOF SURFACE STARTS FROM, WHICH IS NOT THAT ──
  //
  // `roofBaseElev` is where the roof BEARS -- the bottom of the fascia, the
  // soffit line. The sloping surface starts one fascia board higher, at the
  // eave, and `roofFaceRise`/`sectionRoofHeightAt` are measured from there.
  // So the elevation of a roof at a plan point is
  //
  //     roofEaveElev(roof, stack, env) + rise
  //
  // and this file spelled that `roofBaseElev(...) + ROOF_FASCIA_IN / 12` in
  // seven places, under four different local names (`base`, `top`, `eaveTop`,
  // and an inline sum).
  //
  // IT HAD ALSO ESCAPED THE FILE. MODEL hands auto-windows.js each roof's
  // `base` for the window-over-roof clearance, and handed it `roofBaseElev`
  // -- so the clearance was measured to a roof 5 1/2" lower than the one the
  // painter draws. Movie's own drawing shows exactly that: the dealer lifted
  // a second-floor sill 4" over the roof it was told about, and the garage
  // ridge still came up an inch and a half INSIDE the window. Two callers on
  // two pages were each assembling that sum themselves, which is two chances
  // to leave a term out and no way to see that one of them had.
  // ── A RAISED HEEL'S LIFT, PER EDGE, IN FEET (Movie, 28 Oct) ────────────
  // `edgeHeelIn` holds inches per edge on eaves; a gable or a sloped edge
  // lifts nothing. `heelLiftsFt` is every lift the roof's eaves stand at,
  // 0 always among them.
  function heelLiftAt(roof, i) {
    const n = (roof?.points || []).length;
    const heel = Array.isArray(roof?.edgeHeelIn) && roof.edgeHeelIn.length === n ? roof.edgeHeelIn : null;
    if (!heel || !n) return 0;
    const k = ((i % n) + n) % n;
    const kind = roof.edges?.[k];
    const h = Number(heel[k]);
    return kind === 'gable' || kind === 'sloped' || kind === 'joint' || !(h > 0) ? 0 : h / 12;
  }
  function heelLiftsFt(roof) {
    const n = (roof?.points || []).length;
    const out = [0];
    for (let i = 0; i < n; i += 1) {
      const lift = heelLiftAt(roof, i);
      if (lift > 0 && !out.some(v => Math.abs(v - lift) < SAME_POINT_FT)) out.push(lift);
    }
    return out;
  }
  // THE SURFACE STARTS ONE STANDARD BOARD UP, WHATEVER BOARD IS HUNG (jb,
  // 15 Nov 2026: "when the size increases add to the bottom (not to the
  // top)"). A deeper fascia no longer lifts the roof: the eave stays where
  // the 5 1/2" board puts it and the board hangs further down past the
  // plate -- every painter draws the board as eave minus roofFasciaFt.
  // RAISE HEEL FOR THE WHOLE ROOF (jb, 28 Nov 2026): `roof.heelIn`, inches,
  // plus or minus, lifts or drops the whole roof -- every plane, so the
  // ridge keeps its place in plan. 0 is the roof as it stands. It never
  // takes the heel at the wall line under the standard 5 1/2" (jb: "at 0
  // overhang / 5.5" roof heel - 0 might be the bottom"), so a drop is at
  // most the rise over the overhang (drawing-format roofHeelDropLimitIn;
  // the normaliser clamps it). The bearing (`roofBaseElev`) stays on the
  // plate: only the surface and the board hung from it move.
  function roofHeelShiftFt(roof) {
    const v = Number(roof?.heelIn);
    return Number.isFinite(v) ? v / 12 : 0;
  }
  function roofEaveElev(roof, stack, env) {
    return roofBaseElev(roof, stack, env) + ROOF_FASCIA_IN / 12 + roofHeelShiftFt(roof);
  }

  // ── A PILE OUT IN THE OPEN CARRIES A POST ──────────────────────────────
  //
  // Movie, 4 Oct, on EXT FINISH after pulling a roof out in BONEYARD: "a pile
  // was added under the roof i extended but no POST/ Column going from the
  // pile to the roof", then "when piles are generated also add a column to
  // the bottom of whatever is being supported", and "make the top of pile /
  // bottom of column level with the top of concrete".
  //
  // DERIVED, NOT STORED. A pile record is already a column on a pile footing
  // -- the post is that same column's shaft above the concrete, and what it
  // holds is a question the drawing answers every time it is asked: the
  // lowest floor or roof over its point. Stored, a second record would have
  // to follow every push, and every drawing made before today would stand
  // its piles bare.
  //
  // ONLY A PILE IN THE OPEN. One inside or on a foundation outline -- the
  // house's or the garage's -- stands under concrete, and what it carries is
  // the beam or the slab, not a post; the overhang ladder puts its piles
  // strictly outside the wall it pushes off. Tour-placed piles (`auto`) are
  // the garage's grade beam piles and are left alone.
  //
  // 6x6, 5 1/2" square, from the top of the concrete (the house's bearing
  // line less its sill plate) up to the underside of what it carries: a
  // floor's underside, or the roof's bearing line.
  const POST_SIZE_IN = 5.5;
  // WHAT A POST AT `p` WOULD HOLD UP: the lowest deck, floor or roof over it
  // ({ top, levelId?, roof? }), or null with nothing over it or with the
  // house's concrete under it. pilePosts stands its posts by it; heldOver
  // tells the drafter how high a deck post is, for AUTO (build-house.js
  // autoFooting).
  function postHoldsAt(env, stack) {
    const near = (p, pts, tol) => pts.some((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz;
      const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
      return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz)) <= tol;
    });
    const over = (p, pts) => pointInPolygon(p, pts) || near(p, pts, 0.05);
    const floors = (env.floors() || []).filter(f => f.points && f.points.length >= 3);
    const concrete = floors.filter(f => (f.view || 'plan') === 'foundation');
    const decks = floors
      .filter(f => (f.view || 'plan') !== 'foundation' && !f.garage)
      .map(f => ({ pts: f.points, floor: f, level: stack.floors.find(l => Number(l.id) === Number(f.levelId)) }))
      .filter(d => d.level);
    // A DECK'S POST STOPS UNDER THE DECK (jb, 20 Nov 2026): its own 2x10 +
    // 3/4" a step below the storey's floor, not the storey's floor package.
    const deckSet = new Set(env.walls ? geo().deckFloors(decks.map(d => d.floor), env.walls()) : []);
    const undersideOf = d => (deckSet.has(d.floor)
      ? d.level.floorTop - geo().deckSpec(d.floor).dropFt - geo().deckSpec(d.floor).thickFt
      : d.level.floorBottom);
    const roofs = (env.roofs() || []).filter(r => r.points && r.points.length >= 3);
    return p => {
      if (concrete.some(f => over(p, f.points))) return null;
      const carried = [
        ...decks.filter(d => over(p, d.pts)).map(d => ({ top: undersideOf(d), levelId: d.level.id })),
        ...roofs.filter(r => over(p, r.points)).map(r => ({ top: roofBaseElev(r, stack, env), roof: r })),
      ];
      return carried.length ? carried.reduce((low, c) => (c.top < low.top ? c : low)) : null;
    };
  }
  // How high a post at `p` stands, grade to what it holds; null if nothing.
  function heldOver(env, stack, p) {
    if (!stack || !env || !p) return null;
    const held = postHoldsAt(env, stack)(p);
    const grade = stack.foundation.grade;
    return held && Number.isFinite(grade) ? held.top - grade : null;
  }
  function pilePosts(env, stack) {
    if (!stack || !env || !env.columns) return [];
    const foot = stack.foundation.wallTop - houseSillPlateFt();
    const holds = postHoldsAt(env, stack);
    return env.columns()
      .filter(c => (c.view || 'plan') === 'foundation' && c.point && c.auto !== true
        && (String(c.footing || '').startsWith('pile') || c.footing === 'efoot'))
      .map(column => {
        const p = column.point;
        const held = holds(p);
        if (!held) return null;
        // THE POST'S OWN SHAPE AND WIDTH, AND A SQUARE CAP UNDER IT (jb, 25-26
        // Nov 2026: "square pile cap on the top of the round pile from under
        // grade to where the wood starts"). With a cap the wood starts at the
        // cap's top, set from GRADE, not from the house's concrete; a post
        // base lifts it a little more. build-house.js postSpec owns the numbers.
        const bh = window.DraftBuildHouse;
        const spec = bh && bh.postSpec ? bh.postSpec(column) : null;
        const grade = stack.foundation.grade;
        const cap = spec && spec.cap && Number.isFinite(grade)
          ? { ...spec.cap, top: grade + spec.cap.aboveIn / 12,
            bottom: grade + spec.cap.aboveIn / 12 - spec.cap.tallIn / 12 }
          : null;
        const base = spec && spec.base ? spec.base : null;
        // AN ELEPHANT FOOT: the precast block set into grade, the post on it.
        const D = bh && bh.POST_DEFAULTS ? bh.POST_DEFAULTS : { efootTallIn: 10, efootBuriedIn: 2 };
        const efoot = column.footing === 'efoot' && Number.isFinite(grade)
          ? { sizeIn: (bh && bh.footingFor ? bh.footingFor('efoot').sizeIn : 12),
            bottom: grade - D.efootBuriedIn / 12, top: grade + (D.efootTallIn - D.efootBuriedIn) / 12 }
          : null;
        const seat = efoot ? efoot.top : cap ? cap.top : foot;
        const postFoot = seat + (base ? base.liftIn / 12 : 0);
        if (held.top <= postFoot + SAME_POINT_FT) return null;
        return { column, point: p, foot: postFoot, seat, top: held.top,
          sizeIn: spec ? spec.sizeIn : POST_SIZE_IN, shape: spec ? spec.shape : 'square',
          cap, base, efoot, carries: held.roof ? 'roof' : 'floor', levelId: held.levelId ?? null };
      })
      .filter(Boolean)
      .concat(openPadPosts(env, stack));
  }

  // ── WHERE AN UPPER STOREY OVERHANGS THE ONE BELOW (jb, 8 Dec 2026) ──
  //
  // Each upper-storey wall, cut into the stretches where the floor just
  // inside it has nothing under it: no lower storey's own floor (decks and
  // porches are not that) and no concrete. { a, b, e, reachFt, levelId }:
  // the stretch's ends on the wall's line, the storey's floor underside, and
  // the wall's thickness (how far its face may stand off that line, for the
  // painter's sort). Elevations draw the line; a cantilever's soffit.
  const OVERHANG_STEP_FT = 0.25;
  const OVERHANG_IN_FT = 0.5;
  function overhangSoffitRuns(env, stack) {
    if (!stack || !env || !env.walls) return [];
    const storeys = stack.floors.slice().sort((a, b) => a.floorTop - b.floorTop);
    if (storeys.length < 2) return [];
    const levelOf = id => stack.floors.find(l => Number(l.id) === Number(id)) || null;
    const all = (env.floors() || []).filter(f => f.points && f.points.length >= 3);
    const raised = all.filter(f => (f.view || 'plan') !== 'foundation');
    let decks;
    try { decks = new Set(geo().deckFloors(raised, env.walls())); } catch (e) { decks = new Set(); }
    const concrete = all.filter(f => (f.view || 'plan') === 'foundation').map(f => f.points);
    const runs = [];
    (env.walls() || []).forEach(wall => {
      if (!wall || !wall.start || !wall.end || (wall.view || 'plan') !== 'plan' || wall.garage) return;
      const level = levelOf(wall.levelId);
      if (!level || level.floorBottom < storeys[0].floorTop + 1) return;
      const own = raised.filter(f => Number(f.levelId) === Number(level.id) && !decks.has(f) && !f.garage)
        .map(f => f.points);
      if (!own.length) return;
      const under = concrete.concat(raised.filter(f => !decks.has(f)).filter(f => {
        const l = levelOf(f.levelId);
        return l && l.floorTop < level.floorTop - 1;
      }).map(f => f.points));
      const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
      const len = Math.hypot(dx, dz);
      if (!(len > 0.5)) return;
      const d = { x: dx / len, z: dz / len };
      const mid = { x: (wall.start.x + wall.end.x) / 2, z: (wall.start.z + wall.end.z) / 2 };
      let n = { x: -d.z, z: d.x };
      const inside = q => own.some(pts => pointInPolygon(q, pts));
      if (!inside({ x: mid.x + n.x * OVERHANG_IN_FT, z: mid.z + n.z * OVERHANG_IN_FT })) {
        n = { x: -n.x, z: -n.z };
        if (!inside({ x: mid.x + n.x * OVERHANG_IN_FT, z: mid.z + n.z * OVERHANG_IN_FT })) return;
      }
      const steps = Math.max(1, Math.ceil(len / OVERHANG_STEP_FT));
      const openAt = t => {
        const q = { x: wall.start.x + d.x * t + n.x * OVERHANG_IN_FT, z: wall.start.z + d.z * t + n.z * OVERHANG_IN_FT };
        return !under.some(pts => pointInPolygon(q, pts));
      };
      const open = [];
      for (let i = 0; i < steps; i += 1) open.push(openAt((i + 0.5) * len / steps));
      // Where open turns to closed between two samples, found to 1/64".
      const edge = i => {
        let a = (i - 0.5) * len / steps, b = (i + 0.5) * len / steps;
        const aOpen = openAt(a);
        for (let k = 0; k < 12; k += 1) {
          const m = (a + b) / 2;
          if (openAt(m) === aOpen) a = m; else b = m;
        }
        return (a + b) / 2;
      };
      let thickFt = 0;
      try { const WT = window.DraftWallTypes; thickFt = WT && WT.wallThicknessFt ? WT.wallThicknessFt(wall) : 0; } catch (e) { thickFt = 0; }
      if (!(thickFt > 0)) thickFt = 6.5 / 12;
      let from = null;
      open.concat([false]).forEach((isOpen, i) => {
        if (isOpen && from == null) from = i;
        if (!isOpen && from != null) {
          const t0 = from === 0 ? 0 : edge(from), t1 = i === steps ? len : edge(i);
          if (t1 - t0 >= 0.5) {
            runs.push({ a: { x: wall.start.x + d.x * t0, z: wall.start.z + d.z * t0 },
              b: { x: wall.start.x + d.x * t1, z: wall.start.z + d.z * t1 },
              e: level.floorBottom, reachFt: thickFt, levelId: level.id });
          }
          from = null;
        }
      });
    });
    return runs;
  }

  // ── A PAD POST OUT IN THE OPEN ───────────────────────────────────────
  //
  // jb, 8 Dec 2026, a 6x6 on a PAD 30" placed on the MAIN FL PLAN at the
  // front entry, under the 2nd floor room that overhangs it: "i'm trying to
  // place this exterior post, but its not showing on the elevations".
  // Only piles and elephant feet stood up on an elevation; a pad column was
  // taken for a basement telepost or a post inside the storey (framingPieces,
  // sections and 3D only), so one outside the house was drawn nowhere at all,
  // or floated a storey's height off the ground in 3D.
  //
  // A PAD COLUMN NOT OVER THE HOUSE'S OR THE GARAGE'S CONCRETE is a post in
  // the open: on the FOUNDATION plan, or on the lowest storey's walls plan.
  // It holds up the lowest floor or roof over it (above its own storey's
  // floor) -- else stands to its storey's plate. It stands on a floor of its
  // own storey drawn under it (a porch or a deck), else on a round concrete
  // pier capAboveIn over grade, down to its pad at frost depth (build-house
  // POST_DEFAULTS pierIn / padBelowGradeIn, one table for jb to tweak).
  function openPadPosts(env, stack) {
    if (!stack || !env || !env.columns) return [];
    const bh = window.DraftBuildHouse;
    const grade = stack.foundation.grade;
    if (!bh || !bh.postSpec || !Number.isFinite(grade)) return [];
    const D = bh.POST_DEFAULTS || {};
    const storeys = stack.floors.slice().sort((a, b) => a.floorTop - b.floorTop);
    const lowest = storeys[0];
    if (!lowest) return [];
    const near = (p, pts, tol) => pts.some((a, i) => {
      const b = pts[(i + 1) % pts.length];
      return geo().pointToSegment(p, { start: a, end: b }).d <= tol;
    });
    const over = (p, pts) => pointInPolygon(p, pts) || near(p, pts, 0.05);
    const floors = (env.floors() || []).filter(f => f.points && f.points.length >= 3);
    const concrete = floors.filter(f => (f.view || 'plan') === 'foundation');
    const upper = floors
      .filter(f => (f.view || 'plan') !== 'foundation' && !f.garage)
      .map(f => ({ floor: f, level: stack.floors.find(l => Number(l.id) === Number(f.levelId)) }))
      .filter(d => d.level);
    const deckSet = new Set(env.walls ? geo().deckFloors(upper.map(d => d.floor), env.walls()) : []);
    const topOf = d => (deckSet.has(d.floor) ? d.level.floorTop - geo().deckSpec(d.floor).dropFt : d.level.floorTop);
    const undersideOf = d => (deckSet.has(d.floor) ? topOf(d) - geo().deckSpec(d.floor).thickFt : d.level.floorBottom);
    const roofs = (env.roofs() || []).filter(r => r.points && r.points.length >= 3);
    return env.columns()
      .filter(c => c && c.point && c.auto !== true && !c.inWall)
      .map(column => {
        const footing = bh.footingFor ? bh.footingFor(column.footing) : null;
        if (!footing || footing.pile || footing.efoot || footing.post) return null;
        const view = column.view || 'plan';
        const fdnFiled = view === 'foundation' || Number(column.levelId) === 1;
        const storey = fdnFiled ? null : stack.floors.find(l => Number(l.id) === Number(column.levelId));
        if (!fdnFiled && (view !== 'plan' || !storey || storey.id !== lowest.id)) return null;
        const p = column.point;
        if (concrete.some(slab => over(p, slab.points))) return null;
        const floorTop = storey ? storey.floorTop : -Infinity;
        // What it stands on: a porch or deck of its own storey under it.
        const own = storey ? upper.filter(d => d.level.id === storey.id && over(p, d.floor.points)) : [];
        const standsOn = own.length ? Math.max(...own.map(topOf)) : null;
        const carried = [
          ...upper.filter(d => d.level.floorTop > floorTop + 0.5 && over(p, d.floor.points))
            .map(d => ({ top: undersideOf(d), levelId: d.level.id })),
          ...roofs.filter(roof => over(p, roof.points)).map(roof => ({ top: roofBaseElev(roof, stack, env), roof })),
        ].filter(c => c.top > (standsOn ?? grade) + 1);
        const held = carried.length ? carried.reduce((least, c) => (c.top < least.top ? c : least))
          : storey ? { top: storey.wallTop, levelId: storey.id } : null;
        if (!held) return null;
        const spec = bh.postSpec(column);
        const base = spec && spec.base ? spec.base : null;
        let seat, pier = null, pad = null;
        if (standsOn != null) {
          seat = standsOn;
        } else {
          seat = grade + (D.capAboveIn ?? 8) / 12;
          const padTop = grade - (D.padBelowGradeIn ?? 48) / 12;
          const padIn = bh.padSizeIn ? bh.padSizeIn(column) : footing.sizeIn;
          pad = { sizeIn: padIn, top: padTop, bottom: padTop - (PAD_DEPTH_IN[column.footing] || 8) / 12 };
          pier = { sizeIn: D.pierIn ?? 12, top: seat, bottom: padTop };
        }
        const foot = seat + (base ? base.liftIn / 12 : 0);
        if (held.top <= foot + 0.2) return null;
        return { column, point: p, foot, seat, top: held.top, sizeIn: spec.sizeIn, shape: spec.shape,
          cap: null, base, efoot: null, pier, pad, kind: pier ? 'pier' : 'post', open: true,
          carries: held.roof ? 'roof' : 'floor', levelId: held.levelId ?? (storey ? storey.id : null) };
      })
      .filter(Boolean);
  }

  // ── THE BEAMS AND POSTS, STOOD IN ELEVATION (jb, 26 Nov 2026) ──────────
  //
  // "we should show the columns on the sections". One answer for every
  // painter that stands framing up off the plan -- the sections here and the
  // 3D viewer (viewer/house-mesh.js) -- so the two cannot disagree.
  //
  // A BEAM carries a floor. FOUNDATION's (or one filed on level 1) carries
  // the lowest storey; one on a storey's FLOOR view ('floor', where AUTO BEAM
  // files the beam it frames) or its walls plan ('plan') carries the storey
  // above it -- the plans' rule (placeAutoBeam, layout-plan structureUnder).
  // jb, 12 Dec 2026 ("looks like the 2nd floor beam is in the main floor on
  // section"): 'floor' sat in the level's OWN floor, a storey low. FLUSH sits in the joist depth under the sheathing; DROPPED
  // hangs its full depth under the joists. No beam size is stored, so it is
  // a joist deep and 3-ply (4 1/2") wide.
  //
  // A POST is filed with the beam it holds up (stairFrameFiling, the mid-span
  // pass), so it carries what its beam carries: it runs from the floor it
  // stands on up to the underside of a beam of the same filing over its
  // point, else to the underside of that floor. A FOUNDATION post stands on
  // the slab with its pad footing poured under it; a FLOOR LAYOUT post
  // stands on the storey below; a walls-plan post stands on its own storey.
  // A pile in the open is pilePosts' (cap, base and all). A tour-placed pile
  // under a garage's grade beam and a post built into a wall are left to the
  // concrete and the wall they stand in.
  const BEAM_WIDE_IN = 4.5;
  const FRAMING_SHEATHING_FT = 0.75 / 12;
  const BEAM_ON_POST_FT = 0.4;
  const DROPPED_BEAM_DEEP_FT = 1;
  // A pad's depth by its footing (build-house COLUMN_FOOTINGS notes: 36x36x8,
  // 42x42x10); a typed custom pad keeps 8".
  const PAD_DEPTH_IN = Object.freeze({ pad36: 8, pad42: 10 });
  function framingPieces(env, stack) {
    const empty = { beams: [], posts: [] };
    if (!stack || !env) return empty;
    const G = geo();
    const bh = window.DraftBuildHouse;
    const storeys = stack.floors.slice().sort((a, b) => a.floorTop - b.floorTop);
    const byId = id => stack.floors.find(level => Number(level.id) === Number(id)) || null;
    const above = id => {
      const here = byId(id);
      return here ? storeys.find(l => l.floorTop > here.floorTop + SAME_POINT_FT) || null : null;
    };
    const below = level => (level
      ? storeys.filter(l => l.floorTop < level.floorTop - 0.5).pop() || null : null);
    const isFdn = item => (item.view || 'plan') === 'foundation' || Number(item.levelId) === 1;
    const filing = item => (isFdn(item) ? 'fdn' : `${item.view || 'plan'}:${Number(item.levelId)}`);
    const carriedBy = item => {
      if (isFdn(item)) return storeys[0] || null;
      return above(item.levelId);
    };
    const beams = (typeof env.beams === 'function' ? env.beams() || [] : [])
      .filter(beam => beam && beam.start && beam.end)
      .map(beam => {
        const storey = carriedBy(beam);
        if (!storey) return null;
        // A DROPPED beam is 1'-0" deep, hung under the joists (jb, 14 Dec
        // 2026: "make the beam 1ft deep for dropped"); a FLUSH one fills the
        // joist depth it sits in.
        const deep = beam.mode === 'dropped' ? DROPPED_BEAM_DEEP_FT
          : Math.max(0.5, storey.floorTop - storey.floorBottom - FRAMING_SHEATHING_FT);
        const top = beam.mode === 'dropped' ? storey.floorBottom : storey.floorTop - FRAMING_SHEATHING_FT;
        return { beam, a: beam.start, b: beam.end, top, bottom: top - deep,
          mode: beam.mode === 'dropped' ? 'dropped' : 'flush', widthIn: BEAM_WIDE_IN,
          filing: filing(beam), levelId: storey.id };
      })
      .filter(Boolean);
    const beamUnder = (p, key) => beams.filter(b => b.filing === key
      && G.pointToSegment(p, { start: b.a, end: b.b }).d <= BEAM_ON_POST_FT)
      .reduce((low, b) => (low == null || b.bottom < low ? b.bottom : low), null);
    const fdn = stack.foundation;
    let piles = [];
    try { piles = pilePosts(env, stack); } catch (e) { piles = []; }
    const posts = piles.map(pp => ({ ...pp, kind: pp.kind || 'pile', pad: pp.pad || null }));
    const taken = new Set(piles.map(pp => pp.column));
    const concrete = (env.floors() || []).filter(f => f.points && f.points.length >= 3
      && (f.view || 'plan') === 'foundation' && !f.garage);
    (env.columns ? env.columns() : []).forEach(column => {
      if (!column || !column.point || taken.has(column) || column.inWall) return;
      const footing = bh && bh.footingFor ? bh.footingFor(column.footing) : null;
      if (String(column.footing || '').startsWith('pile') || (footing && footing.post)) return;
      const p = column.point;
      const spec = bh && bh.postSpec ? bh.postSpec(column) : null;
      const sizeIn = spec ? spec.sizeIn : 3;
      const shape = spec ? spec.shape : 'round';
      const base = spec && spec.base ? spec.base : null;
      const key = filing(column);
      const held = carriedBy(column);
      let seat, top, pad = null, levelId = null;
      if (isFdn(column)) {
        // On the slab, inside the house's concrete; its pad under the slab.
        if (!concrete.some(f => G.pointInLoop(p, f.points))) return;
        seat = fdn.slabTop;
        top = beamUnder(p, key) ?? (held ? held.floorBottom : fdn.wallTop);
        const padIn = bh && bh.padSizeIn ? bh.padSizeIn(column) : (footing ? footing.sizeIn : 36);
        const depthIn = PAD_DEPTH_IN[column.footing] || 8;
        pad = { sizeIn: padIn, top: fdn.wallBottom, bottom: fdn.wallBottom - depthIn / 12 };
      } else if ((column.view || 'plan') === 'floor') {
        if (!held) return;
        const under = below(held);
        seat = under ? under.floorTop : fdn.slabTop;
        top = beamUnder(p, key) ?? held.floorBottom;
        levelId = under ? under.id : null;
      } else {
        const storey = byId(column.levelId);
        if (!storey) return;
        seat = storey.floorTop;
        top = beamUnder(p, key) ?? (held ? held.floorBottom : storey.wallTop);
        levelId = storey.id;
      }
      const foot = seat + (base ? base.liftIn / 12 : 0);
      if (!(top - foot > 0.2)) return;
      posts.push({ column, point: p, foot, seat, top, sizeIn, shape, cap: null, base,
        kind: isFdn(column) ? 'telepost' : 'post', pad, levelId });
    });
    return { beams, posts };
  }

  // Roof surface height over a plan point, from the roof's REAL face
  // polygons (geometry-2d builds them off the straight skeleton): locate the
  // containing face, evaluate its plane. The old rule — min over every eave
  // edge's infinite line — carved phantom valleys through L/T/U footprints
  // wherever a far wing's eave line passed; a face only ever answers for
  // its own region. Callers doing many queries build the faces once and
  // pass them in.
  function sectionRoofHeightAt(pt, roof, faces = geo().roofFaces(roof, geo().roofSkeleton(roof))) {
    if (!roof.points || roof.points.length < 3) return null;
    for (const face of faces) {
      const poly = face.points;
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const pi = poly[i], pj = poly[j];
        if ((pi.z > pt.z) !== (pj.z > pt.z)
          && pt.x < (pj.x - pi.x) * (pt.z - pi.z) / (pj.z - pi.z) + pi.x) inside = !inside;
      }
      if (inside) return geo().roofFaceRise(face, pt, roof.pitch || 4);
    }
    // A POINT ON THE OUTLINE IS ON THE ROOF. The crossing test is half-open,
    // so a point lying exactly on a face's boundary answers "outside" -- and a
    // wall's end corner is exactly that point wherever a roof dies flush into
    // a wall. The surface has a height there; only the parity rule does not.
    // Two faces sharing that edge carry the same height along it, so the first
    // one found is the answer either of them would give.
    //
    // AND IT IS REACHED ON EVERY MISS, which is most calls: a wall station
    // with open sky over it asks this question too, and so does every station
    // asked about a roof it does not stand under. Walking each face's edges
    // through pointToSegment for all of those cost SIX TIMES the whole
    // elevation paint over the sixteen fixtures -- 1.5 s to 9.8 s, and eight
    // seconds again on each of this file's mutants, which put the harness job
    // past its limit. Two boxes of plain arithmetic bring it back, and both
    // are exact: they drop only work that could not have answered.
    //
    // THE FOOTPRINT'S BOX FIRST, which is where nearly every miss ends. Every
    // face vertex is a footprint point, a point on a footprint edge, or an
    // interior skeleton node -- `roofFaces` builds them from exactly those --
    // so a point outside the footprint's box is on no face's edge. It is
    // taken HERE rather than at the top of the function because a point the
    // loop above answered never needed it, and that is the other half of the
    // calls.
    let rxLo = Infinity, rxHi = -Infinity, rzLo = Infinity, rzHi = -Infinity;
    for (let i = 0; i < roof.points.length; i++) {
      const p = roof.points[i];
      if (p.x < rxLo) rxLo = p.x;
      if (p.x > rxHi) rxHi = p.x;
      if (p.z < rzLo) rzLo = p.z;
      if (p.z > rzHi) rzHi = p.z;
    }
    if (pt.x < rxLo - SAME_POINT_FT || pt.x > rxHi + SAME_POINT_FT
      || pt.z < rzLo - SAME_POINT_FT || pt.z > rzHi + SAME_POINT_FT) return null;
    // THEN EACH EDGE'S OWN BOX. A point within 1e-6 of a segment is inside
    // that segment's box grown by 1e-6, so every edge whose distance could
    // have been small still reaches the test below. A face-wide box would not
    // do here: a hip or a rake is a diagonal, and most of its box is nowhere
    // near any of its edges.
    for (const face of faces) {
      const poly = face.points;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        if (pt.x < Math.min(a.x, b.x) - SAME_POINT_FT || pt.x > Math.max(a.x, b.x) + SAME_POINT_FT
          || pt.z < Math.min(a.z, b.z) - SAME_POINT_FT || pt.z > Math.max(a.z, b.z) + SAME_POINT_FT) continue;
        if (geo().pointToSegment(pt, { start: a, end: b }).d > SAME_POINT_FT) continue;
        return geo().roofFaceRise(face, pt, roof.pitch || 4);
      }
    }
    return null;
  }

  // A caller-owned fit (LAYOUT sheets) maps model feet to pixels at an exact
  // architectural scale: pxPerFt fixes the scale and extents fix the framing,
  // so the drawing lands on the sheet where the viewport says, not where the
  // screen-fit margins would centre it.
  // ── WHAT THIS PAINTER DRAWS IN, AND WHO CHOOSES IT ───────────────────
  //
  // Movie, 24 Sep, looking at an elevation on a night page: "would it be
  // possible to make the background of the elevations black when in NIGHT
  // mode?" -- then, answering himself, "or should we reverse the lines to
  // white? like on the PROJECT Sections?" The second, and the reason is
  // measurable rather than a preference: the wall faces here are FILLED, so a
  // black sky with black lines would keep the house and lose everything drawn
  // beside it -- the roof outline (the roof is not filled), the grade line
  // where it runs out past the building, the dashed footings below it.
  //
  // BUT THIS PAINTER IS SHARED, and that is the whole shape of the answer.
  // The Construction Layout draws these same elevations as viewports on a
  // sheet that gets PRINTED, and a printed sheet is white with near-black ink
  // whatever the lights in the room are doing. So the painter does not know
  // about skins: it takes its inks from whoever calls it, and the values
  // below -- which are exactly the literals this file carried until now --
  // are what it uses when nobody says otherwise. The sheet says nothing and
  // gets paper; the model space hands it the skin.
  //
  // THREE OF THESE ARE `r,g,b` TRIPLES rather than colours, because the
  // weights are what the drawing is made of: a truss chord is the same ink as
  // a wall at a different strength, and a table of fourteen finished colours
  // would let those drift apart. `line` is the only one spelled out, so that
  // full strength can be a shade off the pure ink if a skin needs it to be.
  const PAPER_INKS = Object.freeze({
    ground:    '#fafafa',      // the page the drawing sits on
    line:      '#1d1f20',      // the drawing's line at full strength
    ink:       '29,31,32',     // and the rgb its quieter weights are mixed from
    face:      '#fff',         // a blank surface seen flat: wall finish, rim, glass
    faceShade: '#e8e8ea',      // concrete seen in ELEVATION, one step under a face
    recess:    '#fafafa',      // an opening's face, a hair back from the wall's.
                               // NOT `ground`: the sheet passes white paper, and
                               // folding the two would sink every window into
                               // its wall on exactly the drawing that gets built
                               // from.
    concrete:  '150,150,155',  // poured concrete seen in SECTION
    assembly:  '89,128,166',   // the floor assembly band between storeys
  });

  // paperColor IS the ground, under the name the two callers already use. It
  // stays rather than being folded into `colors` because it is one fact with
  // one name, and two spellings of one fact is the drift this table exists to
  // stop.
  const inksFor = (opts) => {
    const out = { ...PAPER_INKS, ...(opts && opts.colors) };
    if (opts && opts.paperColor) out.ground = opts.paperColor;
    // THE HATCH GATE, when the caller sets its own (finish-patterns.js
    // MIN_SPACING_PX): LAYOUT's sheets, whose 1/8" scale is a drawing.
    if (opts && Number(opts.finishMinPx) > 0) out.minSpacingPx = Number(opts.finishMinPx);
    return out;
  };
  const weight = (triple, a) => `rgba(${triple},${a})`;
  // A DECK'S LIGHT GREY (jb, 20 Nov 2026), over an opaque face: the ink at
  // a seventh, so it reads grey on the day skin and the night one alike.
  const DECK_SHADE = C => weight(C.ink, 0.14);

  // ── DECK STAIRS (jb, 30 Nov 2026) ───────────────────────────────────────
  //
  // "a 'special' set of stairs for the exterior that i can put on the edge
  // of the deck" -- one straight flight off a deck's edge down to a concrete
  // pad 1" above grade (deck-stairs.js). Each laid out from its deck's top
  // (the storey's floor less the deck's drop) to its pad; the solids are the
  // ones the 3D builds, so every view draws the same stair.
  const deckStairBuilds = (env, stack) => {
    const DS = typeof window !== 'undefined' ? window.DraftDeckStairs : null;
    const list = DS && env && typeof env.deckStairs === 'function' ? (env.deckStairs() || []) : [];
    if (!list.length || !stack || !Array.isArray(stack.floors)) return [];
    const floors = typeof env.floors === 'function' ? (env.floors() || []) : [];
    const grade = Number.isFinite(stack.foundation?.grade) ? stack.foundation.grade : 0;
    return list.map(stair => {
      if (!stair || !stair.start || !stair.dir) return null;
      const level = stack.floors.find(l => Number(l.id) === Number(stair.levelId));
      if (!level) return null;
      const deck = floors.find(f => f && stair.deckId != null && String(f.id) === String(stair.deckId)) || null;
      const lay = DS.layout(stair, { deckTopFt: level.floorTop - geo().deckSpec(deck).dropFt, houseGradeFt: grade });
      return { stair, lay, solids: DS.solids(stair, lay), footprint: DS.planParts(stair, lay).footprint };
    }).filter(Boolean);
  };
  // ── DECK SKIRTS (jb, 2 Dec 2026) ───────────────────────────────────────
  //
  // "a cover peice for the underside of the deck (maybe 1/2" in at the
  // underside of the deck to create a small shadow ...) and then a flat
  // peice sam color as the deck that goes to 2" above grade" -- a 1 1/2"
  // board round the deck's open edges (deck-skirt.js), on a deck whose
  // OBJ / PROP says DECK SKIRT ON. Each laid out from the deck's own top and
  // framing; the solids are the ones the 3D builds, so every view draws the
  // same skirt.
  const deckSkirtBuilds = (env, stack) => {
    const SK = typeof window !== 'undefined' ? window.DraftDeckSkirt : null;
    if (!SK || !env || !stack || !Array.isArray(stack.floors)) return [];
    const floors = typeof env.floors === 'function' ? (env.floors() || []) : [];
    if (!floors.some(SK.isOn)) return [];
    const walls = typeof env.walls === 'function' ? (env.walls() || []) : [];
    const stairs = typeof env.deckStairs === 'function' ? (env.deckStairs() || []) : [];
    const grade = Number.isFinite(stack.foundation?.grade) ? stack.foundation.grade : 0;
    return geo().deckFloors(floors, walls).filter(SK.isOn).map(deck => {
      const level = stack.floors.find(l => Number(l.id) === Number(deck.levelId));
      if (!level) return null;
      const spec = geo().deckSpec(deck);
      const lay = SK.layout(deck, { deckTopFt: level.floorTop - spec.dropFt, deckThickFt: spec.thickFt, houseGradeFt: grade });
      const own = walls.filter(w => w && Number(w.levelId) === Number(deck.levelId) && (w.view || 'plan') === 'plan');
      const runList = SK.runs(deck, { walls: own, stairs: stairs.filter(s => s && Number(s.levelId) === Number(deck.levelId)) });
      const solids = SK.solids(deck, runList, lay);
      return solids.length ? { deck, lay, runs: runList, solids } : null;
    }).filter(Boolean);
  };
  // ── WINDOW WELLS (jb, 2 Dec 2026) ──────────────────────────────────────
  //
  // "make it outside deck material make a 1.5" ... box that is open at the
  // house/window side ... 3ftx3ft", 2" over the ground, its 6" of granular
  // rock fill topped 4" under the window's foot, a 4" drain pipe down to
  // the footing tile (window-wells.js). Each laid out from the window it
  // serves (its wall's floor + its sill, stackWallSpanFt) and the footing
  // under its wall; the solids are the ones the 3D builds, so every view
  // draws the same well.
  const windowWellBuilds = (env, stack) => {
    const WW = typeof window !== 'undefined' ? window.DraftWindowWells : null;
    const list = WW && env && typeof env.windowWells === 'function' ? (env.windowWells() || []) : [];
    if (!list.length || !stack || !stack.foundation) return [];
    const fdn = stack.foundation;
    const walls = (env.walls() || []).filter(w => w && w.start && w.end && (w.view || 'plan') === 'foundation');
    const byId = new Map(walls.map(w => [String(w.id), w]));
    const fens = typeof env.fenestrations === 'function' ? env.fenestrations() || [] : [];
    const FO = window.DraftFootingOutline;
    const cache = {};
    return list.map(well => {
      const wall = well && byId.get(String(well.wallId));
      if (!wall) return null;
      const f = WW.servedWindow(well, fens);
      const span = f ? stackWallSpanFt(env, stack, wall, cache) : null;
      const sill = f ? windowSillFt(f) : 3;
      const windowFootFt = f && span ? span.floor + sill : null;
      // The footing's outside edge past the wall's outside face: centred on
      // the concrete (footing-outline.js), so half of what it is wider.
      const bearing = bearsOnFooting(wall);
      let concIn = WW.wallFrame(wall) ? WW.wallFrame(wall).t * 12 : 8;
      try { const band = FO && FO.concreteBandIn ? FO.concreteBandIn(wall) : null; if (band) concIn = band.to - band.from; } catch (e) { /* the whole wall */ }
      const fw0 = Number(fdn.footingWidthIn) > 0 ? Number(fdn.footingWidthIn) : 20;
      const fwIn = String(wall.wallType || '').startsWith('icf') ? Math.max(fw0, 24) : fw0;
      const outFt = FO && FO.projectionFt ? FO.projectionFt(fwIn, concIn).out : Math.max(0, (fwIn - concIn) / 2) / 12;
      const lay = WW.layout(well, {
        gradeFt: Number.isFinite(fdn.grade) ? fdn.grade : 0,
        windowFootFt,
        footingBottomFt: bearing && Number.isFinite(fdn.footingBottom) ? fdn.footingBottom : null,
        footingOutFt: outFt,
      });
      const plan = WW.planParts(well, wall, lay);
      if (!plan) return null;
      return { well, wall, window: f, lay, solids: WW.solids(well, wall, lay), plan, footprint: plan.footprint };
    }).filter(Boolean);
  };
  // Their look on an elevation or a section: the deck's light grey on the
  // wood, the concrete a touch lighter.
  const DECK_STAIR_SHADE = (C, part) => (part === 'pad' ? weight(C.ink, 0.07)
    : part === 'stringer' ? weight(C.ink, 0.2) : DECK_SHADE(C));

  // THE SKIN, TRANSLATED INTO THE EIGHT THINGS THIS PAINTER DRAWS.
  //
  // It lives here rather than in the model space because the MAPPING is the
  // painter's own knowledge -- which palette role is a wall face and which is
  // a concrete mass -- and because two callers need it: the sheet's cut view
  // and the rail's thumbnails, which are the same picture at two sizes and
  // must not be able to disagree.
  //
  // EVERY VALUE IS A ROLE. Nothing is invented, and that is the test this
  // mapping had to pass: if a thing this painter draws has no role, the
  // honest answer is to add one to palette.js where its contrast is measured
  // against every skin, not to pick a grey here that looks right on the one
  // skin I happen to have open.
  //
  // WHAT THE ROLES WERE CHOSEN FOR:
  //   face      draw-wall. Its own note in palette.js reads "the wall body --
  //             poche, not a signal. It is barely distinct from the page on
  //             BOTH skins on purpose (1.30 night, 1.12 day)", which is
  //             exactly what a wall face in elevation is -- and on day it
  //             resolves to #ffffff over a #f2f2f3 page, the same hair of
  //             difference #fff had over #fafafa here.
  //   line      draw-wall-edge, "the line that actually carries the wall".
  //             On DAY it is #1d1f20 -- this painter's own ink, unchanged --
  //             so the day skin's elevation comes out as it always was.
  //   faceShade surface-chip, which lands on #e4e4e6 on day against the
  //             #e8e8ea concrete has been drawn in here since it was written.
  //             On night it sits between the page and the wall face, so the
  //             materials still read in order: sky, then concrete, then
  //             finish.
  //   assembly  draw-floor-edge, and this one needs no argument: it is
  //             #5980a6 on all four skins, which is the literal this painter
  //             already used for the floor band.
  //   concrete  ink-quiet, the closest thing to the mid grey a section poche
  //             wants, at the weights the painter already applies.
  //
  // THE LINE AND THE INK MUST AGREE, and they do by construction rather than
  // by being kept in step: the triple is read back off the same role.
  const tripleOf = (css) => {
    const s = String(css).trim();
    const fn = s.match(/^rgba?\(([^)]+)\)$/i);
    if (fn) return fn[1].split(',').slice(0, 3).map(v => Math.round(parseFloat(v))).join(',');
    let hex = s.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    if (hex.length < 6) return '29,31,32';
    return [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',');
  };

  // ONE ENTRY, KEYED ON THE SKIN OBJECT ITSELF. MODEL calls this on every
  // paint, and the work is three regex parses and an object build -- small,
  // but it is NEW work on a path that already has a frame budget with no
  // headroom (model-html-cut-views holds six section paints inside 16ms, and
  // this landed one run of four exactly on the line).
  //
  // IDENTITY IS A SAFE KEY HERE BECAUSE DraftPalette.resolve FREEZES what it
  // returns, so the same object can never come back meaning something else;
  // a skin change hands over a different object and the cache misses, which
  // is exactly when it should.
  let lastSkin = null;
  let lastInks = null;

  function inksFromSkin(skin) {
    if (!skin) return { ...PAPER_INKS };
    if (skin === lastSkin) return lastInks;
    lastSkin = skin;
    // FROZEN, which is what makes the cache above safe rather than merely
    // fast: the same object is handed to every caller, so one of them
    // tweaking a key in place would recolour everybody else's next paint.
    lastInks = Object.freeze({
      ground:    skin['surface-page'],
      line:      skin['draw-wall-edge'],
      ink:       tripleOf(skin['draw-wall-edge']),
      face:      skin['draw-wall'],
      faceShade: skin['surface-chip'],
      recess:    skin['surface-page'],
      concrete:  tripleOf(skin['ink-quiet']),
      assembly:  tripleOf(skin['draw-floor-edge']),
    });
    return lastInks;
  }

  const externalFit = opts =>
    (opts && Number.isFinite(opts.pxPerFt) && opts.pxPerFt > 0 ? opts : null);

  // The model-space extents a cut view will occupy: the cut's own span along
  // the viewing axis, and the vertical band from below the footings to above
  // the tallest roof. LAYOUT sizes a sheet viewport from these and hands them
  // back through fit.extents so the rectangle and the drawing agree exactly.
  // Screen-x in world terms: the viewer looks along -dir with +Y up, so right
  // on the paper is (dir.z, -dir.x) -- the cut line's own direction.
  //
  // ONE HOME, because this had four: twice here and twice in the elevation
  // harness. A host that wants to report what the section contains has to ask
  // the painter's own passes with the painter's own axis, or it reports the
  // other direction's answer and disagrees with the picture it sits under.
  function cutAxis(cut) {
    const dir = cut.dirVec;
    return { x: dir.z, z: -dir.x };
  }

  // ── THE WALL FACES AN ELEVATION SHOWS, AND HOW FAR OFF EACH ONE IS ────
  //
  // LIFTED OUT OF drawElevationView on 27 Sep, unchanged, because a second
  // caller arrived: the Real Estate Layout lets a drafter CLICK a wall on an
  // elevation to clad it, and a click has to land on the same face the paint
  // landed on. Computing that on the page would be a second answer to "which
  // wall is at this spot", and the first one to drift would be the one nobody
  // was measuring -- which is the reason `cutAxis` above says "ONE HOME,
  // because this had four".
  //
  // FAR FIRST, which is the painter's contract and now the picker's too. An
  // elevation is occlusion by paint ORDER: each opaque surface covers what
  // stands behind it, so the LAST face drawn at a spot is the one a drafter
  // sees and the one a click means. A picker walks this list backwards.
  //
  // FOUNDATION WALLS COME BACK SEPARATELY. They are not faces to be clad --
  // they are concrete, and what a drafter sees of them is whatever stands
  // above grade -- but the painter needs them in the same pass, so they are
  // returned rather than re-derived.
  // ── A DORMER'S GABLE, SEEN FROM IN FRONT (Movie, 18 Oct) ──────────────
  //
  // "i noticed the RAKE needs to show a line and 'gable wall in the triangle'
  // where the user can change the materials in the EXT FINISH area". A
  // cross gable's front is a wall of its own: a triangle standing on the
  // main roof at the wall line, from the height the main roof has there up
  // to its own ridge. Only an elevation looking AT it shows it -- from the
  // side its two slopes are the drawing. Each comes with the house wall it
  // stands over, whose finish it wears until the drafter gives it its own.
  function dormerGables(env, cut, stack, axis) {
    const dir = cut.dirVec;
    const u = p => p.x * axis.x + p.z * axis.z;
    const walls = (env.walls() || []).filter(w => (w.view || 'plan') === 'plan' && w.start && w.end);
    const out = [];
    env.roofs().forEach(roof => {
      const list = Array.isArray(roof.crossGables) ? roof.crossGables : [];
      if (!list.length) return;
      const eaveTop = roofEaveElev(roof, stack, env);
      list.forEach((gable, index) => {
        const g = geo().crossGableShapes({ ...roof, crossGables: [gable] })[0];
        if (!g) return;
        // FACING THE VIEWER: its front looks out along -ridgeDir, and the
        // viewer stands on +dir (the painter puts the larger depth on top).
        if (-(g.ridgeDir.x * dir.x + g.ridgeDir.z * dir.z) < 0.5) return;
        const half = Math.hypot(g.B.x - g.A.x, g.B.z - g.A.z) / 2;
        const base = eaveTop + g.lift;
        let below = null, bestTop = -Infinity;
        walls.forEach(w => {
          const { d } = geo().pointToSegment(g.M, { start: w.start, end: w.end });
          const top = Number(w.topHeight) || 0;
          if (d < 1 && top > bestTop) { below = w; bestTop = top; }
        });
        const lo = Math.min(u(g.A), u(g.B)), hi = Math.max(u(g.A), u(g.B));
        out.push({ roof, index, gable, lo, hi, mid: u(g.M), base, apex: base + half * g.pitch / 12,
          pitch: g.pitch, depth: g.M.x * dir.x + g.M.z * dir.z, below,
          finish: gable.finish || below?.finish || DEFAULT_FINISH_ID });
      });
    });
    return out;
  }

  function elevationFaces(env, cut, stack, axis) {
    const dir = cut.dirVec;
    const uA = cut.startPt.x * axis.x + cut.startPt.z * axis.z;
    const uB = cut.endPt.x * axis.x + cut.endPt.z * axis.z;
    const uMin = Math.min(uA, uB), uMax = Math.max(uA, uB);
    const proj = pt => ({ u: pt.x * axis.x + pt.z * axis.z, d: pt.x * dir.x + pt.z * dir.z });
    const levelById = {};
    stack.floors.forEach(level => { levelById[level.id] = level; });
    // A plan wall lying on a garage outline belongs to that garage: it
    // stands on the garage's beam plate or slab, off the house floor stack.
    const garagesByLevel = {};
    const garageFor = wall => garageOfWall(wall, env, garagesByLevel);
    // Where a garage's own roof bears, once per garage: null when it has none.
    const roofBaseByGarage = new Map();
    const garageRoofBase = garage => {
      if (!roofBaseByGarage.has(garage)) {
        const roof = env.roofs().find(r => {
          const g = garageOfRoof(r, env);
          if (g !== undefined) return !!g && sameGarageBody(g, garage);
          // UNDECIDABLE BY SOURCE LINKS -- the premade build raises its roofs
          // without them -- so the stored flag says it is a garage roof and
          // where it stands says whose.
          const pts = r.points || [];
          if (r.garage !== true || pts.length < 3) return false;
          const mid = { x: pts.reduce((a, q) => a + q.x, 0) / pts.length,
            z: pts.reduce((a, q) => a + q.z, 0) / pts.length };
          return pointInPolygon(mid, garage.points || []);
        });
        roofBaseByGarage.set(garage, roof ? roofBaseElev(roof, stack, env) : null);
      }
      return roofBaseByGarage.get(garage);
    };
    const faces = [];
    const fdnFaces = [];
    const tagsGarage = env.walls().some(w => w.body === 'garage');
    // The near end of a wall seen end on, as a face across its thickness --
    // or null where that end is not free (see the note at its use below).
    const END_TOUCH_FT = 0.05;
    const endCapOf = (wall, p1, p2) => {
      const near = p2.d >= p1.d ? wall.end : wall.start;
      const nearP = p2.d >= p1.d ? p2 : p1;
      const view = wall.view || 'plan';
      const touches = env.walls().some(o => {
        if (o === wall || o.levelId !== wall.levelId || (o.view || 'plan') !== view) return false;
        const dx = o.end.x - o.start.x, dz = o.end.z - o.start.z, len2 = dx * dx + dz * dz;
        if (!(len2 > 1e-9)) return false;
        const t = Math.max(0, Math.min(1, ((near.x - o.start.x) * dx + (near.z - o.start.z) * dz) / len2));
        return Math.hypot(o.start.x + dx * t - near.x, o.start.z + dz * t - near.z) < END_TOUCH_FT;
      });
      if (touches) return null;
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      if (!(len > SAME_POINT_FT)) return null;
      const type = (window.DraftWallTypes && window.DraftWallTypes.isCustomWall(wall) ? window.DraftWallTypes.wallTypeOf(wall) : WALL_TYPES.find(w => w.id === wall.wallType));
      const total = (type ? type.totalIn : 6.5) / 12;
      const { startOff, endOff } = geo().wallFaceOffsets(wall, total);
      const n = { x: -(wall.end.z - wall.start.z) / len, z: (wall.end.x - wall.start.x) / len };
      const at = off => ({ x: near.x + n.x * off, y: near.y || 0, z: near.z + n.z * off });
      const start = at(startOff), end = at(endOff);
      const a = proj(start), b = proj(end);
      if (Math.abs(b.u - a.u) < 0.05) return null;
      return { wall: { ...wall, start, end, refLine: 'center', offsetFt: 0, endCapOf: wall.id }, a, b, depth: nearP.d };
    };
    // The concrete slices of a foundation wall: those its FOUNDATION plan
    // shows (a slice flagged `fdn: false` is the lining). A type without
    // slices is concrete through.
    const concreteSpanOf = (wall, type) => {
      const total = type ? type.totalIn : 8;
      const WT = window.DraftWallTypes;
      if (!type || !Array.isArray(type.layers) || !WT?.sliceShows) {
        return { concreteIn: total, concreteFromIn: 0 };
      }
      const layers = wall.sliceFlip === true && type.user ? [...type.layers].reverse() : type.layers;
      let at = 0, lo = null, hi = null;
      layers.forEach(layer => {
        const to = at + layer.in;
        if (WT.sliceShows(layer, 'fdn')) { if (lo == null) lo = at; hi = to; }
        at = to;
      });
      return lo == null ? { concreteIn: total, concreteFromIn: 0 }
        : { concreteIn: hi - lo, concreteFromIn: lo };
    };
    env.walls().forEach(wall => {
      const p1 = proj(wall.start), p2 = proj(wall.end);
      if (Math.max(p1.u, p2.u) < uMin || Math.min(p1.u, p2.u) > uMax) return;
      if ((wall.view || 'plan') === 'foundation') {
        const type = (window.DraftWallTypes && window.DraftWallTypes.isCustomWall(wall) ? window.DraftWallTypes.wallTypeOf(wall) : WALL_TYPES.find(w => w.id === wall.wallType));
        // ── A FOUNDATION WALL SEEN END ON SHOWS ITS END TOO ──────────────
        //
        // jb, 16 Nov 2026, on E1 of the stepped-front house with the
        // foundation walls run out past the front at the jog: "the front
        // edge of the FOUNDATION wall isn't showing (like the upper walls
        // earlier)". The same sliver drop as the storeys below had, one
        // list over: a concrete wall running straight at the viewer gave a
        // face of no width, dropped by the `hi - lo` filter at the painter,
        // and with it the strip of its free end standing proud of the face
        // it leaves. Same answer as a storey wall's (endCapOf): where the
        // near end is free, that end is the face, across the concrete's
        // two faces, keeping the wall's record so a finish pick still lands
        // on the wall.
        let fdnWall = wall, f1 = p1, f2 = p2, fdnDepth = (p1.d + p2.d) / 2;
        if (Math.abs(p2.u - p1.u) < 0.5) {
          const cap = endCapOf(wall, p1, p2);
          if (!cap) return;
          fdnWall = cap.wall; f1 = cap.a; f2 = cap.b; fdnDepth = cap.depth;
        }
        fdnFaces.push({
          // ── THE WALL RECORD COMES WITH IT ─────────────────────────────
          //
          // Movie, 28 Sep: *"we also need the FOUNDATION to be clickable -
          // sometimes someone may want finish added to the side of foundation
          // too"*, and why: *"sometimes it will be needed on the side of a
          // house that has a walkout for instance"*.
          //
          // A FOUNDATION WALL IS A WALL, and it has always been one -- same
          // record, same `finish` and `finishBands` keys, differing only in
          // `view: 'foundation'`. What stopped a finish reaching it was this
          // list: it carried the GEOMETRY and dropped the record, so nothing
          // downstream could ask what the concrete wears or say what it
          // should. `faces` above has carried its `wall` from the start.
          wall: fdnWall,
          lo: Math.max(Math.min(f1.u, f2.u), uMin),
          hi: Math.min(Math.max(f1.u, f2.u), uMax),
          depth: fdnDepth,
          top: wall.topHeight, base: wall.baseHeight,
          wallIn: type ? type.totalIn : 8,
          // ── THE FOOTING IS CENTRED ON THE CONCRETE, NOT THE LINING ────
          //
          // jb, 19 Nov 2026, on E1 of a house on the stock 8" CONC + 2X6
          // BSMT wall: "it doesn't look like they are centered on the
          // foundation wall like they should be" -- "the plan footing is
          // good". The plan rings the footing round the 8" of concrete
          // (model/12 raiseLoop: equal projection past each CONCRETE face);
          // this list measured it off the whole 14" with the hidden lining,
          // so the footing stood 3" past the outside face instead of 6".
          // `concreteIn` is the slices FOUNDATION shows (render-2d.js
          // wallMetrics' shownFirst/shownLast); `concreteFromIn` is where
          // they start in from the wall's first face.
          ...concreteSpanOf(wall, type),
          firstAtLo: f1.u <= f2.u,
          endOn: fdnWall !== wall,
          bearing: bearsOnFooting(wall),   // on a strip footing, not hung
          // WHOSE CONCRETE IT IS, for the sill plate on top of it: the house
          // bears on SILL_PLATE_IN, a garage on GARAGE_BEAM_PLATE_IN, and
          // the note at houseSillPlateFt is emphatic that those are the same
          // number for different reasons and must not be swapped.
          garage: garageFor(wall),
        });
        return;
      }
      const storey = levelById[wall.levelId];
      if (!storey) return;
      let faceWall = wall, f1 = p1, f2 = p2, faceDepth = (p1.d + p2.d) / 2;
      if (Math.abs(p2.u - p1.u) < 0.5) {
        // ── A WALL SEEN END ON SHOWS ITS END ─────────────────────────────
        //
        // jb, 15 Nov 2026, a 2 ft wall drawn by hand off the front of a 2ND
        // FL, sticking out past the face beside it: "the int. wall corner
        // isn't showing on front elevation", and EXT. FINISH could not pick
        // it there. A wall is painted as the plane of its stored line, so one
        // running straight at the viewer was dropped as a sliver -- and with
        // it the strip of its free end, a wall thickness wide, standing in
        // front of the face it leaves. Where the near end is FREE (no other
        // wall of the storey meets or runs through it), that end is a face of
        // its own: the line across the wall's two faces at that end. It
        // keeps the wall's id, so a pick on it is a pick on the wall; it is
        // marked `endCapOf` so no window of the wall is hung on it.
        const cap = endCapOf(wall, p1, p2);
        if (!cap) return;
        faceWall = cap.wall; f1 = cap.a; f2 = cap.b; faceDepth = cap.depth;
      }
      // A WALL TALLER THAN ITS STOREY reaches its own top. A bilevel's entry
      // front runs unbroken from the landing to MAIN FL's ceiling -- the foyer
      // is open over the landing -- and stopped at the ENTRY level's own
      // ceiling, under MAIN's floor, it left a hole in the front with the
      // back wall's windows showing through it. Only ever UP: a wall stored
      // shorter than its storey keeps the storey's top, as every one has.
      const ownTop = storey.floorTop + (Number(wall.topHeight) || 0);
      // A WALL THE GARAGE ONLY SHARES IS THE HOUSE'S, on a split. Movie, 4
      // Oct, on E1 of a BILEVEL + GARAGE: a line up the entry's edge above
      // the garage roof. The house front x 2..16 runs along the garage's
      // outline, so garageFor answered garage: the wall stood on the
      // garage's sill and stopped at the garage's plate, the house's back
      // wall showed through above it, and its end drew a line beside the
      // entry. Where the drawing tags its garage walls (`body: 'garage'`,
      // as every build since the tie does) only those are the garage's; an
      // untagged drawing keeps the geometry's answer.
      const split = SPLIT_TYPES.includes(envBuildType(env));
      const garage = split && tagsGarage && wall.body !== 'garage' ? null : garageFor(wall);
      let level = ownTop > storey.wallTop + 0.05 && storey.id === ENTRY_LEVEL_ID
        ? { ...storey, wallTop: ownTop } : storey;
      // ── A SPLIT'S GARAGE STOPS UNDER ITS OWN ROOF ────────────────────
      //
      // Movie, 3 Oct, on E4 of a MODIFIED BILEVEL: "the garage wall height
      // also extends too high up. it should only go to the underside of the
      // 2nd floor". The garage was drawn to MAIN FL's ceiling -- the storey
      // it is filed on, a whole storey above where it stops -- and stood a
      // wall over its own lean-to.
      //
      // ON A SPLIT THE GARAGE IS NOT THAT STOREY: it stands on the sill under
      // ENTRY, and its walls stop where its own roof bears -- under a room,
      // the OVER GARAGE floor's underside, which is where MODEL raises both
      // the walls and that roof. Asked of the ROOF rather than the walls'
      // stored height, because a bilevel saved before 3 Oct stored its garage
      // walls at the level default and bore its roof at the plate; the roof
      // is right on both. Every other house keeps the storey's top.
      //
      // AND OFF A SPLIT, WHEN THE GARAGE HAS A ROOF OF ITS OWN. Movie, 6 Oct:
      // the house and garage walls "should be different heights" -- a garage
      // roofed apart from the house bears at its own plate, so its walls stop
      // there; one roofed together with the house has no roof of its own and
      // keeps the storey's top, which is the same height by construction.
      if (garage) {
        level = garageLevel(env, stack, level, garage);
        const plate = garageRoofBase(garage);
        if (plate != null) level = { ...level, wallTop: plate };
      }
      // ── A SIDE FACE WITH ITS OWN FINISH (jb, 1 Dec 2026) ─────────────
      //
      // A wall seen face on shows the face turned to the viewer (who sits on
      // +depth); where that side has its own finish (`sideFinishes`), the face
      // wears it. A wall seen end on hands out its two edges instead: the
      // lines where its side faces leave the end strip, `right` at the
      // start-offset corner and `left` at the end-offset one (endCapOf builds
      // the strip from right face to left), so EXT. FINISH can pick a side
      // face no elevation shows -- the inside of an entry's wing wall.
      let faceSide = null;
      let capEdges = null;
      if (faceWall.endCapOf != null) {
        capEdges = [{ u: f1.u, side: 'right' }, { u: f2.u, side: 'left' }];
      } else {
        const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
        if (len > 1e-9) {
          const n = { x: -(wall.end.z - wall.start.z) / len, z: (wall.end.x - wall.start.x) / len };
          const toward = proj({ x: wall.start.x + n.x, z: wall.start.z + n.z }).d - p1.d;
          faceSide = toward > 0 ? 'left' : 'right';
        }
        const WT = window.DraftWallTypes;
        if (faceSide && WT && WT.sideFinishOf && WT.sideFinishOf(wall, faceSide)) faceWall = WT.sideWall(wall, faceSide);
      }
      faces.push({
        wall: faceWall, u1: f1.u, u2: f2.u, depth: faceDepth, level, garage,
        ...(faceWall.endCapOf != null ? { endCap: true, capEdges } : {}),
        ...(faceSide ? { side: faceSide } : {}),
      });
    });
    faces.sort((a, b) => a.depth - b.depth);   // viewer sits on +dir: far first
    return { faces, fdnFaces, garageFor, proj, uMin, uMax };
  }

  // ── AN ELEVATION RUNS OUT TO THE EAVES, NOT TO THE MARK'S ENDS ─────────
  //
  // Movie, 6 Oct, on a 4 ft overhang: the roof ends came out white with the
  // outlines stopping short. The four standard marks run the walls' extent
  // plus 2 ft (cut-marks.js autoElevationCuts), which is exactly a default
  // eave -- so every roof ever drawn fitted, and a longer one ran past the
  // window: its fill went on to the real corner while every line, the
  // fascia band and the silhouette, stopped at the window's edge.
  //
  // SO THE WINDOW TAKES IN EVERY ROOF, seen along the elevation's own axis.
  // Only ever wider, and ONLY FOR THE FOUR STANDARD MARKS (`auto`) -- the
  // ones sized off the walls. A cut the drafter placed by hand is the view
  // he chose: one drawn across the garage alone stays the garage alone.
  //
  // THE LINE ITSELF IS LENGTHENED, not just the window: the silhouette is
  // sampled from startPt to endPt and every other reader measures off the
  // same two points, so one longer line keeps them all in step.
  const reachingEaves = (env, cut, axis) => {
    if (cut?.auto !== true) return cut;
    const uA = cut.startPt.x * axis.x + cut.startPt.z * axis.z;
    const uB = cut.endPt.x * axis.x + cut.endPt.z * axis.z;
    let uMin = Math.min(uA, uB), uMax = Math.max(uA, uB);
    // AND EVERY DECK (jb, 19 Nov 2026): a deck off the house's end stands
    // further out than the marks' 2 ft, and its band drew cut off at the
    // window's edge the way a long eave did.
    const decks = env.floors && env.walls ? geo().deckFloors(env.floors(), env.walls()) : [];
    // AND THE DECK STAIRS AND THEIR PADS, out past the deck (jb, 30 Nov 2026).
    let deckStairs = [];
    if (typeof env.deckStairs === 'function' && (env.deckStairs() || []).length) {
      try { deckStairs = deckStairBuilds(env, sectionLevelStack(env)).map(b => ({ points: b.footprint })); } catch (e) { deckStairs = []; }
    }
    // AND THE WINDOW WELLS, 3 ft out from the concrete (jb, 2 Dec 2026).
    let wells = [];
    if (typeof env.windowWells === 'function' && (env.windowWells() || []).length) {
      try { wells = windowWellBuilds(env, sectionLevelStack(env)).map(b => ({ points: b.footprint })); } catch (e) { wells = []; }
    }
    [...(env.roofs() || []), ...decks, ...deckStairs, ...wells].forEach(item => (item.points || []).forEach(pt => {
      const u = pt.x * axis.x + pt.z * axis.z;
      if (Number.isFinite(u)) { uMin = Math.min(uMin, u); uMax = Math.max(uMax, u); }
    }));
    const forward = uB >= uA;
    const toStart = (forward ? uMin : uMax) - uA;
    const toEnd = (forward ? uMax : uMin) - uB;
    if (Math.abs(toStart) < 1e-9 && Math.abs(toEnd) < 1e-9) return cut;
    return {
      ...cut,
      startPt: { ...cut.startPt, x: cut.startPt.x + axis.x * toStart, z: cut.startPt.z + axis.z * toStart },
      endPt: { ...cut.endPt, x: cut.endPt.x + axis.x * toEnd, z: cut.endPt.z + axis.z * toEnd },
    };
  };

  // ── SIGNS ON AN ELEVATION (signs.js) ─────────────────────────────────
  // The floor a sign's height is measured from: its level's, as ROUGH 3D
  // stands it (viewer/house-mesh.js buildSigns); the basement's slab.
  const signFloorTop = (stack, levelId) => {
    const level = (stack && stack.floors || []).find(l => Number(l.id) === Number(levelId));
    if (level && Number.isFinite(level.floorTop)) return level.floorTop;
    return Number(levelId) === 1 && stack && stack.foundation && Number.isFinite(stack.foundation.slabTop)
      ? stack.foundation.slabTop : null;
  };
  function elevationSignItems(env, stack, dir, proj, X, Y, ctx, INK) {
    const SG = window.DraftSigns;
    const list = SG && typeof env.signs === 'function' ? (env.signs() || []) : [];
    const items = [], says = [];
    if (list.length) {
      const walls = typeof env.allWalls === 'function' ? env.allWalls() : (env.walls() || []);
      list.forEach(sign => {
        const wall = walls.find(w => w && String(w.id) === String(sign.wallId));
        const F = wall && SG.frame(sign, wall);
        if (!F || F.out.x * dir.x + F.out.z * dir.z < 0.05) return;   // turned away
        const floorTop = signFloorTop(stack, sign.levelId);
        if (floorTop === null) return;
        const foot = floorTop + SG.valueOf(sign, 'baseIn') / 12;
        const depthFt = SG.valueOf(sign, 'depthIn') / 12;
        const capFt = SG.valueOf(sign, 'heightIn') / 12;
        const half = SG.widthFt(sign) / 2;
        const got = SG.shapes(sign);
        const ua = proj(F.at(-half, depthFt)).u, ub = proj(F.at(half, depthFt)).u;
        says.push({ id: sign.id, lo: Number(Math.min(ua, ub).toFixed(3)), hi: Number(Math.max(ua, ub).toFixed(3)),
          foot: Number(foot.toFixed(4)), top: Number((foot + capFt).toFixed(4)), letters: got ? got.shapes.length : 0 });
        items.push({ depth: proj(F.at(0, depthFt)).d, go: () => {
          ctx.save();
          ctx.setLineDash([]);
          if (got) {
            ctx.beginPath();
            got.shapes.forEach(sh => [sh.outer, ...sh.holes].forEach(ring => {
              ring.forEach((p, i) => {
                const x = X(proj(F.at(p.u, depthFt)).u), y = Y(foot + p.v);
                if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
              });
              ctx.closePath();
            }));
            ctx.fillStyle = SG.valueOf(sign, 'colour');
            ctx.fill('evenodd');
            ctx.lineWidth = 0.75; ctx.strokeStyle = INK; ctx.stroke();
          } else {
            ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.strokeStyle = INK;
            const x0 = X(Math.min(ua, ub)), x1 = X(Math.max(ua, ub));
            ctx.strokeRect(x0, Y(foot + capFt), x1 - x0, capFt * (Y(foot) - Y(foot + 1)));
          }
          ctx.restore();
        } });
      });
    }
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-signs-elev', JSON.stringify(says));
    return items;
  }
  // WHICH WALL FACE A PRESS ON AN ELEVATION LANDS ON (SIGN, model/36): the
  // nearest face covering that spot, walked from the near end of the very
  // list the painter drew from (elevationFaces), so a press means the wall
  // the drafter sees. `u` along the view, `e` the elevation, in feet.
  // Returns the wall, the spot along it from its start, its face turned to
  // the viewer (signs.js side) and that wall's floor; null off any wall, or
  // on a section.
  function elevationWallAt(env, cut, u, e) {
    const stack = sectionLevelStack(env);
    if (!stack || !cut || !cut.dirVec) return null;
    const axis = cutAxis(cut);
    if (sectionWallCrossings(env, cut, axis).length) return null;
    const reached = reachingEaves(env, cut, axis);
    const { faces, proj } = elevationFaces(env, reached, stack, axis);
    const walls = typeof env.allWalls === 'function' ? env.allWalls() : (env.walls() || []);
    for (let i = faces.length - 1; i >= 0; i -= 1) {
      const f = faces[i];
      if (f.endCap || !f.side || !f.level) continue;
      if (u < Math.min(f.u1, f.u2) - 1e-6 || u > Math.max(f.u1, f.u2) + 1e-6) continue;
      if (e < f.level.floorTop - 1e-6 || e > f.level.wallTop + 1e-6) continue;
      const wall = walls.find(w => w && String(w.id) === String(f.wall.id)) || f.wall;
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      if (!(len > 1e-6)) continue;
      const du = ((wall.end.x - wall.start.x) * axis.x + (wall.end.z - wall.start.z) * axis.z) / len;
      if (Math.abs(du) < 1e-6) continue;
      const along = (u - proj(wall.start).u) / du;
      const floorTop = signFloorTop(stack, wall.levelId);
      return { wall, alongFt: Math.max(0, Math.min(len, along)), side: f.side === 'left' ? 1 : -1,
        levelId: Number(wall.levelId), floorTop: floorTop === null ? f.level.floorTop : floorTop };
    }
    return null;
  }

  // THE HIGHEST PARAPET, for a view's top (jb, 2 Jan 2027), or null.
  function parapetTopElev(env, stack) {
    const G = geo();
    if (!G.roofParapets) return null;
    const tops = (env.roofs() || []).flatMap(roof => {
      const list = G.roofParapets(roof);
      return list.length ? list.map(p => roofEaveElev(roof, stack, env) + p.top) : [];
    });
    return tops.length ? Math.max(...tops) : null;
  }

  function cutViewExtents(env, cut) {
    const stack = sectionLevelStack(env);
    if (!stack) return null;
    const axis = cutAxis(cut);
    if (!sectionWallCrossings(env, cut, axis).length) cut = reachingEaves(env, cut, axis);
    const uA = cut.startPt.x * axis.x + cut.startPt.z * axis.z;
    const uB = cut.endPt.x * axis.x + cut.endPt.z * axis.z;
    let roofTop = null;
    env.roofs().forEach(roof => {
      if (!roof.points || roof.points.length < 3) return;
      const base = roofEaveElev(roof, stack, env);
      geo().roofFaces(roof, geo().roofSkeleton(roof)).forEach(face => {
        face.points.forEach(pt => {
          const elev = base + geo().roofFaceRise(face, pt, roof.pitch || 4);
          if (roofTop === null || elev > roofTop) roofTop = elev;
        });
      });
    });
    const parapetTop = parapetTopElev(env, stack);
    if (parapetTop != null && (roofTop === null || parapetTop > roofTop)) roofTop = parapetTop;
    // Two rectangles, not one. yTop/yBottom are what the SECTION painter
    // reserves: the object plus 2' of air above the ridge and below the
    // footing, which keeps a section's cut edges off its frame.
    //
    // yTopDrawn/yBottomDrawn are what an ELEVATION actually puts ink on:
    // the roof silhouette at the top (or the bearing line where no roof
    // covers the cut), and the footing bottom underneath — the buried
    // foundation IS drawn, dashed, below grade, so it stays in. The air
    // does not. A sheet sizing an elevation by the padded figure asks the
    // page for four feet it will never fill, which on a two-storey house
    // over a basement is the difference between 1/8" and 1/16".
    const bare = roofTop === null ? stack.bearing : Math.max(stack.bearing, roofTop);
    return {
      uMin: Math.min(uA, uB),
      uMax: Math.max(uA, uB),
      yTop: Math.max(stack.bearing + 4, roofTop === null ? -Infinity : roofTop + 2),
      yBottom: stack.foundation.drawnBottom - 2,
      yTopDrawn: bare,
      yBottomDrawn: stack.foundation.drawnBottom,
      // Where the dashed, buried part of an elevation begins: a sheet may
      // crop some of it to win a scale (LAYOUT, Movie 12 Oct).
      grade: stack.foundation.grade,
    };
  }

  // ── THE MARGINS A SCREEN FIT LEAVES ──────────────────────────────────────
  //
  // Movie, 22 Sep, on an elevation with both rails open: *"when the side menus
  // are open they cover the drawing in elevation, can we make the zoom for the
  // elevations so the house is a little smaller and there is more white around
  // the edges and sides so these menus when expanded don't cover it"*.
  //
  // THE CALLER SAYS HOW MUCH, because the caller is the only thing that knows
  // what is on top of the canvas. The rails are `position:fixed` overlays --
  // MODEL.html paints the full width underneath them -- and their widths are
  // CSS, bounded there and measured there. A number typed into this painter
  // would be a copy of that CSS, and the comment beside `max-width:277px`
  // already records what a near-miss costs: "An estimate that is nearly right
  // is a panel that nearly stays off the sheet."
  //
  // SO THE DEFAULTS ARE WHAT THIS FILE HAS ALWAYS USED, and a caller that
  // measures its own furniture passes more. An external fit (LAYOUT's sheet
  // viewports) still takes none: the paper decides there, not the screen.
  const SCREEN_MARGINS = Object.freeze({ left: 64, right: 24, top: 30, bottom: 16 });
  const screenMargins = (opts, w) => {
    const want = (opts && opts.margins) || null;
    const at = side => {
      // `want == null` RATHER THAN A FALSY TEST: Number(null) is 0, so a
      // caller handing over no measurement at all would otherwise read as one
      // asking for nothing -- the same answer by luck of the floor below, and
      // the wrong reason to be right.
      const asked = want == null ? NaN : Number(want[side]);
      // THE FURNITURE'S BOX PLUS THE DRAWING'S OWN INSET, not the greater of
      // the two -- and the difference is a whole row of numbers.
      //
      // Movie, 25 Sep: "of the left the elevation numbers, can you bring
      // those to the right so they aren't covered by the side menu when it is
      // open".
      //
      // WHAT SCREEN_MARGINS.left IS FOR. 64px is not white space: the level
      // marks are drawn OUTSIDE the drawing on that side, the rule at
      // marginL-18 and the reading right-aligned at marginL-22, which with a
      // label like -12'-11 3/4" at 34px puts its left edge 56px in. The left
      // margin IS the marks' gutter and always has been.
      //
      // SO A MAX SPENT THE GUTTER TWICE. A rail asking for 200px of cover got
      // max(64, 200) = 200, the drawing started at 200, and the marks were
      // drawn back out to 144 -- inside the rail, under the panel, exactly
      // what he is looking at. The two numbers answer different questions --
      // "how much canvas is the furniture sitting on" and "how far in from
      // its own edge does this drawing start" -- and questions that different
      // compose rather than compete.
      //
      // BOTH SIDES, because the right has the same shape without the marks:
      // max() drew the elevation flush against the right rail where it has a
      // 24px inset from every other edge it meets.
      //
      // THE HALF-CANVAS CAP BELOW IS WHAT KEEPS THIS HONEST on a narrow
      // screen -- it scales back the EXTRA over these defaults, so the sum
      // can ask for more without being able to take more.
      if (!(Number.isFinite(asked) && asked > 0)) return SCREEN_MARGINS[side];
      // EXCEPT AT THE BOTTOM, WHERE THE FURNITURE'S EDGE IS THE FRAME.
      //
      // Movie, 26 Sep, looking at the first cut of this with the foot bar
      // reserved and the drawing sitting SCREEN_MARGINS.bottom above it:
      // "could be even closer to the 'tint line (less gap) maybe move it to
      // 75% closer (25% gap size)", and then what he actually wanted: "make
      // it look like the footing is just about resting on one inch of dirt
      // and then the tint starts".
      //
      // THE SUM IS RIGHT ON THE SIDES FOR A REASON THE BOTTOM HAS NOT GOT.
      // `SCREEN_MARGINS.left` is not white space -- the level marks are drawn
      // OUTSIDE the drawing in it, right-aligned at `marginL - 22` -- so a
      // rail's box and the marks' gutter are two different claims on the same
      // strip and they compose. The right mirrors it for the datum tails, and
      // the top holds the sheet's header. NOTHING IS DRAWN BELOW THE DRAWING.
      // The bottom default is pure inset from a bare canvas edge, and against
      // furniture the drafter wants the sheet tucked under it rather than
      // floating an unrelated 16px off it.
      //
      // AND THE CLEARANCE ITSELF IS NOT A PIXEL COUNT. It is an inch of
      // ground under the footing, spent in `yFit` where the extent is decided,
      // so it stays an inch at any window size or scale instead of being three
      // and a half inches on a laptop and half of one on a sheet.
      return side === 'bottom' ? asked : SCREEN_MARGINS[side] + asked;
    };
    // AND NEVER MORE THAN HALF THE CANVAS TO THE FURNITURE. MODEL.html's two
    // rails ask for about 540px between them on this page's own CSS, which is
    // white space on a wide screen and most of a narrow one -- honoured
    // literally at 800px it would leave the drawing 260px to stand in, and at
    // 600px a sliver. What the asker wants is not to be covered; what the
    // drafter wants is to see the house, and past halfway the second wins.
    //
    // WHAT IS SCALED BACK IS THE EXTRA, proportionally and on both sides at
    // once, so the drawing still sits toward whichever side has the room. The
    // painter's own defaults are the floor and are never eaten into: they are
    // the inset every elevation has always had, furniture or none.
    const asked = { left: at('left'), right: at('right') };
    const room = Math.max(0, Number(w) || 0) / 2;
    const base = SCREEN_MARGINS.left + SCREEN_MARGINS.right;
    const over = asked.left + asked.right - base;
    // `Math.min(1, ...)` IS THE CAP AND ALSO THE "ONLY WHEN IT BITES" TEST:
    // an ask that already fits leaves `over` no larger than `room - base`, so
    // the ratio is at least 1 and nothing is scaled. Without it this would
    // WIDEN a margin that fits, out to exactly half the canvas every time.
    const k = over > 0 ? Math.min(1, Math.max(0, room - base) / over) : 1;
    return {
      left: SCREEN_MARGINS.left + (asked.left - SCREEN_MARGINS.left) * k,
      right: SCREEN_MARGINS.right + (asked.right - SCREEN_MARGINS.right) * k,
      top: at('top'), bottom: at('bottom'),
    };
  };

  // ── AND THE AIR ROUND THE DRAWING INSIDE THEM ─────────────────────────────
  //
  // Movie, 23 Oct: "on the EXT finish and ELEVATION make sure it zooms out to
  // show the entire building in addition to the ELEVATION marks on the side
  // (elevation dimensions and about 10% extra cushion".
  //
  // `opts.cushion` is a FRACTION OF THE DRAWING added at each side and above
  // it, ON AN ELEVATION (a section keeps the frame it has, with its own two
  // feet of air; the ask was about the elevations): 0.1 fits the building into the room the margins leave as if it were
  // a fifth wider and a tenth taller than it is, so it stands a tenth of
  // itself off each side and under a tenth of sky. NOT BELOW: the footing
  // rests on its inch of dirt against the foot bar, which is the 26 Sep
  // ruling at yFit, and the pile shafts run on under it. A fraction rather
  // than pixels because the ask is about the house -- a tenth of it is a
  // tenth of it on a laptop and on a wall screen -- and the margins already
  // hold the pixel claims: the marks' gutter, the header, the furniture. An
  // external fit and a pinned pass take none: the paper decides there.
  const screenCushion = opts => {
    const asked = opts ? Number(opts.cushion) : NaN;
    return Number.isFinite(asked) && asked > 0 ? Math.min(asked, 0.45) : 0;
  };

  // ── THE DRAFTER'S OWN LINES AND NOTES ON AN ELEVATION ─────────────────────
  //
  // Movie, 5 Oct: "i'd like to be able to also draw lines and add annotations
  // to the elevations" -- a note in plain text, or with a leader arrow ("Both"),
  // and on the LAYOUT sheets too ("Yes").
  //
  // STORED IN THE ELEVATION'S OWN FEET: `u` along the cut, `e` the elevation,
  // the two numbers every other line on this sheet is placed by -- so a mark
  // stays where it was put at any zoom and on any sheet scale. Painted LAST,
  // over the building, by whichever page draws the view: the sheet and the
  // model ask the same env for the same list (`elevationMarks(cut.name)`).
  //
  // AND THE FRAME GOES BACK OUT (`opts.onFrame`), the one place a page can
  // learn where a foot of this drawing landed, so a press can be read in feet.
  function paintElevationMarks(env, ctx, cut, X, Y, pxPerFt, C, opts, frame) {
    if (opts && typeof opts.onFrame === 'function') opts.onFrame(frame);
    const marks = (env && typeof env.elevationMarks === 'function'
      ? env.elevationMarks(cut.name) : null) || [];
    const selected = opts && opts.selectedMark;
    // ONE PREVIEW OR SEVERAL: a dimension string in hand is a row of them.
    const live = opts && opts.markPreview ? [].concat(opts.markPreview).filter(Boolean) : [];
    // SHAPES FIRST, so a white one masks the building and the lines, dims
    // and notes drawn over it still show (jb, 14 Nov: "draw overtop to fix
    // small problems").
    const all = marks.concat(live).map((m, i) => ({ m, i }))
      .sort((p, q) => ((p.m.kind === 'shape' ? 0 : 1) - (q.m.kind === 'shape' ? 0 : 1)) || p.i - q.i)
      .map(p => p.m);
    if (!all.length) return;
    const ink = C.line;
    // THE SNAP READS THE BUILDING'S INK, NOT THESE (elev-snap.js): the
    // drafter's own marks are caught from their records, and the one in hand
    // must never catch itself.
    const wasOff = ctx.snapRecordOff;
    ctx.snapRecordOff = true;
    // THE NOTE'S OWN SIZE, which follows the drawing's scale rather than the
    // paper: a note on a section drawn at 3 px to the foot would be unreadable
    // at 9. Renamed off `textPx` when that name became the paper-scale helper
    // above -- the two are different questions and were one word apart.
    const notePx = viewNotePx(pxPerFt);
    ctx.save();
    all.forEach(m => {
      // ONE HELD, OR SEVERAL (MODEL model/43): a list of ids is several.
      const several = Array.isArray(selected);
      const hot = selected && m.id && (several ? selected.includes(m.id) : m.id === selected);
      ctx.strokeStyle = hot ? ((opts && opts.selectColor) || '#2f6fd6') : ink;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineWidth = hot ? 2 : 1.25;
      const isLive = live.includes(m);
      ctx.setLineDash(isLive ? [5, 4] : []);
      // A CONSTRUCTION LINE (jb, 21 Dec 2026: "i'd like them in the sections
      // and elevations too ... but not seen when printed in PDF or on
      // paper"): red and orange dashes taking turns, as on the plan
      // (line-styles.js strokeConstruction). The sheets and a print never
      // hand one in (drawing-format.js withoutConstructionLines); held, it
      // is the pick blue as any line is.
      const LSC = typeof window !== 'undefined' ? window.DraftLineStyles : null;
      if (m.kind === 'line' && m.a && m.b && m.constructionLine === true && !hot && LSC && LSC.strokeConstruction) {
        LSC.strokeConstruction(ctx, c => {
          c.beginPath();
          c.moveTo(X(m.a.u), Y(m.a.e));
          c.lineTo(X(m.b.u), Y(m.b.e));
        });
        const R = typeof window !== 'undefined' ? window.DraftRender2D : null;
        if (m.arrows && R && R.drawLineArrows2D) {
          ctx.fillStyle = LSC.CONSTRUCTION_INK.red;
          R.drawLineArrows2D(ctx, p => ({ x: X(p.x), y: Y(p.z) }),
            { arrows: m.arrows, weight: m.weight, start: { x: m.a.u, z: m.a.e }, end: { x: m.b.u, z: m.b.e } },
            { inkScale: TEXT_SCALE });
        }
        return;
      }
      if (m.kind === 'line' && m.a && m.b) {
        // ITS OWN WEIGHT, STYLE, ARROWS AND COLOUR (jb, 19 Nov: the LINE
        // OBJ / PROP on the elevations), off line-styles.js as the plan's
        // lines are, scaled with the sheet's ink. A line with none set keeps
        // the 1.25 px it always drew in the view's ink; held, it is the pick
        // blue at least 2 px.
        const LS = typeof window !== 'undefined' ? window.DraftLineStyles : null;
        const styled = LS && (m.weight != null || m.style != null || m.color != null);
        const s = styled ? LS.strokeFor(m, { inkScale: TEXT_SCALE }) : null;
        if (!hot && s && s.color) ctx.strokeStyle = s.color;
        ctx.fillStyle = ctx.strokeStyle;
        ctx.lineWidth = Math.max(hot ? 2 : 0, s ? s.lineWidth : 1.25);
        if (s && !isLive) ctx.setLineDash(s.dash);
        // A HELD CONSTRUCTION LINE STAYS THIN (jb, 22 Dec 2026: "when i select
        // construction line the blue thick line is too big and awkward"): it
        // is drawn at the construction stroke's own width, in the pick blue
        // and its dashes, not at its WEIGHT grown with the zoom.
        const heldConstruction = hot && m.constructionLine === true && LSC && LSC.CONSTRUCTION_INK;
        if (heldConstruction) {
          ctx.lineWidth = Math.max(1.5, Number(LSC.CONSTRUCTION_INK.lineWidth) || 1.5);
          ctx.setLineDash([LSC.CONSTRUCTION_INK.dashPx || 6, (LSC.CONSTRUCTION_INK.dashPx || 6) / 2]);
        }
        ctx.beginPath();
        ctx.moveTo(X(m.a.u), Y(m.a.e));
        ctx.lineTo(X(m.b.u), Y(m.b.e));
        ctx.stroke();
        // ITS ENDS, HELD: a node at each, the grip that moves that end alone
        // (model/13 elevLineEndAt).
        if (hot && !several && !isLive) {
          ctx.save();
          ctx.setLineDash([]);
          ctx.lineWidth = 1.5;
          ctx.fillStyle = '#ffffff';
          [m.a, m.b].forEach(p => {
            ctx.beginPath();
            ctx.rect(X(p.u) - 4, Y(p.e) - 4, 8, 8);
            ctx.fill();
            ctx.stroke();
          });
          ctx.restore();
        }
        const R = typeof window !== 'undefined' ? window.DraftRender2D : null;
        if (m.arrows && R && R.drawLineArrows2D) {
          R.drawLineArrows2D(ctx, p => ({ x: X(p.x), y: Y(p.z) }),
            { arrows: m.arrows, weight: m.weight, start: { x: m.a.u, z: m.a.e }, end: { x: m.b.u, z: m.b.e } },
            { inkScale: TEXT_SCALE });
        }
        return;
      }
      if (m.kind === 'shape' && Array.isArray(m.points) && m.points.length >= 2) {
        paintElevShape(ctx, m, X, Y, ctx.strokeStyle, isLive, C.ground, Boolean(opts && opts.markScreen) || hot);
        return;
      }
      if (m.kind === 'dim' && m.a && m.b && m.la && m.lb) {
        paintElevDim(env, ctx, m, X, Y, notePx, C, opts);
        return;
      }
      if (m.kind !== 'note' || !m.at) return;
      // A BOXED NOTE (jb, 14 Dec 2026, the STAIR ANNOTATION on a section):
      // the plan note's own painter, handed this view's feet, so its lines,
      // size, BORDER, OPAQUE WHITE inside, CAPS and pointer are the plan's.
      if (typeof m.body === 'string' && m.body) {
        paintElevBoxNote(ctx, m, X, Y, pxPerFt, hot ? ctx.strokeStyle : ink, C, isLive);
        // Its block and pointer go back for a page's press (opts.notePlates).
        if (!isLive && m.id && opts && Array.isArray(opts.notePlates)) {
          const b = elevNoteBox(ctx, m, X, Y, pxPerFt, TEXT_SCALE);
          if (b) opts.notePlates.push({ id: m.id, quad: b.quad, from: b.leaderFrom,
            tip: m.tip ? { x: X(m.tip.u), y: Y(m.tip.e) } : null,
            // Its box as measured, and how, for the size handles (MODEL model/13).
            box: b, pxPerFt, inkScale: TEXT_SCALE });
        }
        return;
      }
      const tx = X(m.at.u), ty = Y(m.at.e);
      const text = String(m.text || '');
      ctx.font = `600 ${textPx(notePx)}px 'Barlow Condensed', system-ui, sans-serif`;
      const width = ctx.measureText(text).width;
      if (m.tip) {
        const px = X(m.tip.u), py = Y(m.tip.e);
        // The leader lands on the near end of the text, at its middle.
        const toRight = px >= tx + width / 2;
        const lx = toRight ? tx + width + 3 : tx - 3;
        ctx.beginPath(); ctx.moveTo(lx, ty); ctx.lineTo(px, py); ctx.stroke();
        // A STRAIGHT END is the line alone (Movie, 6 Oct); the arrowhead is
        // for a note that asked for one, or was drawn before the choice.
        if (m.end !== 'line') {
          const ang = Math.atan2(py - ty, px - lx), head = Math.max(6, notePx * 0.6);
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - head * Math.cos(ang - 0.35), py - head * Math.sin(ang - 0.35));
          ctx.lineTo(px - head * Math.cos(ang + 0.35), py - head * Math.sin(ang + 0.35));
          ctx.closePath(); ctx.fill();
        }
      }
      if (text) {
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(text, tx, ty);
      }
    });
    ctx.restore();
    ctx.snapRecordOff = wasOff;
  }

  // A boxed note on a view, as the plan draws one (render-2d
  // drawNoteScreen2D): text point `at`, the pointer's tip `tip`. The inside
  // is the paper -- white on a sheet, the night ground on a NIGHT screen.
  const elevBoxNote = m => ({ ...m, end: m.tip ? (m.end || 'arrow') : 'none' });
  function paintElevBoxNote(ctx, m, X, Y, pxPerFt, color, C, preview) {
    const R = typeof window !== 'undefined' ? window.DraftRender2D : null;
    if (!R || typeof R.drawNoteScreen2D !== 'function') return;
    const text = { x: X(m.at.u), y: Y(m.at.e) };
    const anchor = m.tip ? { x: X(m.tip.u), y: Y(m.tip.e) } : text;
    ctx.save();
    ctx.setLineDash([]);
    R.drawNoteScreen2D(ctx, anchor, text, elevBoxNote(m), { pxPerFt, preview: preview === true },
      { color, fillColor: (C && C.ground) || '#ffffff', inkScale: TEXT_SCALE, textScale: WORDS_K });
    ctx.restore();
  }
  // Its box on screen (for a page's hit test): render-2d noteBoxScreen2D.
  function elevNoteBox(ctx, m, X, Y, pxPerFt, inkScale) {
    const R = typeof window !== 'undefined' ? window.DraftRender2D : null;
    if (!R || !m || !m.at || typeof m.body !== 'string') return null;
    const text = { x: X(m.at.u), y: Y(m.at.e) };
    const anchor = m.tip ? { x: X(m.tip.u), y: Y(m.tip.e) } : text;
    return R.noteBoxScreen2D(ctx, anchor, text, elevBoxNote(m), pxPerFt, inkScale);
  }

  // A SHAPE OVER THE VIEW: the plan's own shape painter, handed the view's
  // feet as if they were a plan's (u across, e up the sheet), so the hatch
  // list, the WHITE mask and the four linetypes are the plan's exactly.
  // A shape with no linetype draws SOLID here: on an elevation it is a fix
  // to the drawing, not an area guide.
  // WHITE IS THE PAPER: a mask, so on a NIGHT screen it is the night ground
  // and not a white box; on a sheet the ground is the paper's white anyway.
  // AND A MASK HAS NO EDGE ON PAPER: it is there to hide a wrong line, and
  // an outline round it would draw four new ones. On MODEL (`screen`) its
  // edge shows faint and dashed, so it can be found and picked.
  function paintElevShape(ctx, m, X, Y, color, preview, paper, screen) {
    const R = typeof window !== 'undefined' ? window.DraftRender2D : null;
    const mask = m.hatch === 'white';
    const shape = { points: m.points.map(p => ({ x: p.u, z: p.e })),
      // NONE is no fill here, not the plan's faint wash: a line over the
      // building should not tint what it rings.
      hatch: !m.hatch || mask ? 'transparent' : m.hatch, style: m.style || 'solid',
      ...(m.hatchColor ? { hatchColor: m.hatchColor } : {}),
      ...(m.hatchScale ? { hatchScale: m.hatchScale } : {}),
      ...(m.lineWeight ? { lineWeight: m.lineWeight } : {}),
      ...(m.lineColor ? { lineColor: m.lineColor } : {}) };
    const toS = p => ({ x: X(p.x), y: Y(p.z) });
    if (mask && !preview && shape.points.length >= 3) {
      ctx.save();
      ctx.fillStyle = paper || '#ffffff';
      ctx.beginPath();
      shape.points.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.z)) : ctx.moveTo(X(p.x), Y(p.z))));
      ctx.closePath();
      ctx.fill();
      if (screen) {
        ctx.globalAlpha = 0.45;
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    if (R && typeof R.drawShape2D === 'function' && !preview) {
      R.drawShape2D(ctx, toS, shape, {}, { shapeColor: color, isPrinting: true,
        outlineAreaSqFt: () => 0, areaLabel: null });
      return;
    }
    ctx.beginPath();
    shape.points.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.z)) : ctx.moveTo(X(p.x), Y(p.z))));
    if (shape.points.length >= 3) ctx.closePath();
    ctx.stroke();
  }

  // A DIMENSION OVER THE VIEW, the plan's look: extension lines standing a
  // small gap off what they measure and running a touch past the line, an
  // arrowhead at each end, the figure on a knocked-out plate along the line.
  // `m.textAt` {along, off}: where the figure was dragged to (jb, 12 Dec
  // 2026: "able to move the NUMBER for the dimension"), in the view's feet
  // from the middle of its line -- along it (la to lb) and square to it -- so
  // it stays put at any scale and prints where it was left on LAYOUT. Off the
  // line, a thin leader runs from the line's middle to the figure.
  // `opts.dimPlates`, when the page hands one, gets each figure's box.
  // A VIEW DIMENSION'S FIGURE SIZE, in canvas px, from the view's note size
  // (paintElevationMarks' `notePx`). One rule for the drafter's own dims and
  // the automatic HEADROOM figure over a stair (jb, 14 Dec 2026: "the text on
  // the auto generated headroom measure is different scale than the regular
  // dimenesion, can we match them at the smaller size").
  //
  // FROM THE PAPER'S PX A FOOT, NOT THE SCREEN'S (jb, 22 Dec 2026: "lock scale
  // of the dimension text / dimension and anything else in the sections /
  // elevations so when i zoom in and out it won't effect the sizes"). The
  // size used to follow the view's px a foot AND be multiplied by TEXT_SCALE,
  // which follows the zoom as well -- so a word grew as the square of the
  // zoom, half as big again against the building at twice the zoom. With
  // TEXT_SCALE set (TEXT LOCKED: zoom over 72 a paper inch), pxPerFt over it
  // is the paper's px a foot, the same at every zoom, so the size is the
  // sheet's and only textPx scales it. On the sheet at print zoom the two are
  // the same number, so nothing printed moves. Unlocked (TEXT_SCALE 1) it is
  // as it was.
  const viewNotePx = pxPerFt => {
    const paper = TEXT_SCALE > 0 ? pxPerFt / TEXT_SCALE : pxPerFt;
    return Math.max(9, Math.min(16, paper * 0.55));
  };
  const viewDimTextPx = notePx => textPx(Math.max(9, notePx * 0.85));

  function paintElevDim(env, ctx, m, X, Y, notePx, C, opts) {
    const fa = { x: X(m.a.u), y: Y(m.a.e) }, fb = { x: X(m.b.u), y: Y(m.b.e) };
    const da = { x: X(m.la.u), y: Y(m.la.e) }, db = { x: X(m.lb.u), y: Y(m.lb.e) };
    const len = Math.hypot(db.x - da.x, db.y - da.y);
    if (len < 1) return;
    // IN PAPER UNITS like the figure (jb, 14 Dec 2026: dims fixed at their
    // print position and size at any zoom).
    const gap = 3 * TEXT_SCALE, past = 3 * TEXT_SCALE;
    // DIM STYLE ARCHICAD (jb, 19-20 Dec 2026; render-2d's archicadDim2D):
    // thin grey lines, black 45-degree slashes, plain figure above the line.
    const R2 = typeof window !== 'undefined' ? window.DraftRender2D : null;
    const arch = Boolean(env && env.dimStyle === 'archicad' && R2 && R2.archicadDim2D);
    const AD = arch ? R2.archicadDim2D() : null;
    // Its own TICKS size and pointing lines' LENGTH, as a plan dimension's.
    const part = key => (R2 && R2.dimensionPart2D ? R2.dimensionPart2D(m, key) : 1);
    const tickK = part('tickSize'), lineK = part('lineLen');
    const ext = (foot, d) => {
      const f = lineK === 1 ? foot : { x: d.x + (foot.x - d.x) * lineK, y: d.y + (foot.y - d.y) * lineK };
      const l = Math.hypot(d.x - f.x, d.y - f.y);
      if (l <= gap) return;
      const ux = (d.x - f.x) / l, uy = (d.y - f.y) / l;
      ctx.beginPath();
      ctx.moveTo(f.x + ux * gap, f.y + uy * gap);
      ctx.lineTo(d.x + ux * past, d.y + uy * past);
      ctx.stroke();
    };
    ctx.lineWidth = Math.min(ctx.lineWidth, 1);
    const lineW = ctx.lineWidth, baseAlpha = ctx.globalAlpha;
    if (arch) { ctx.lineWidth = AD.lineWidth * TEXT_SCALE; ctx.globalAlpha = baseAlpha * AD.lineAlpha; }
    ext(fa, da); ext(fb, db);
    ctx.beginPath(); ctx.moveTo(da.x, da.y); ctx.lineTo(db.x, db.y); ctx.stroke();
    ctx.globalAlpha = baseAlpha;
    const ang = Math.atan2(db.y - da.y, db.x - da.x);
    const arrow = (p, a) => {
      const size = 5 * TEXT_SCALE * tickK;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + size * Math.cos(a + 2.65), p.y + size * Math.sin(a + 2.65));
      ctx.lineTo(p.x + size * Math.cos(a - 2.65), p.y + size * Math.sin(a - 2.65));
      ctx.closePath(); ctx.fill();
    };
    ctx.setLineDash([]);
    if (arch) {
      ctx.lineWidth = AD.tickWidth * TEXT_SCALE * tickK;
      R2.drawDimTick2D(ctx, da, ang, AD.tickHalf * TEXT_SCALE * tickK);
      R2.drawDimTick2D(ctx, db, ang, AD.tickHalf * TEXT_SCALE * tickK);
      ctx.lineWidth = lineW;
    } else {
      arrow(da, ang + Math.PI);
      arrow(db, ang);
    }
    const feet = Math.hypot(m.lb.u - m.la.u, m.lb.e - m.la.e);
    const F = typeof window !== 'undefined' ? window.DraftFormatters : null;
    const figure = env && env.units === 'metric' && F && F.formatMetres
      ? F.formatMetres(feet) : (env && env.ftIn ? env.ftIn(feet) : feet.toFixed(2));
    // WORDS ON IT (jb, 13 Dec 2026): `text`, `<>` the measured figure.
    const wordsLabel = typeof m.text === 'string' && m.text.trim() ? m.text.split('<>').join(figure) : figure;
    const label = arch ? R2.archicadFigure2D(wordsLabel) : wordsLabel;
    const midX = (da.x + db.x) / 2, midY = (da.y + db.y) / 2;
    let tx = midX, ty = midY;
    const at = m.textAt;
    if (at && (Number(at.along) || Number(at.off))) {
      const fl = Math.hypot(m.lb.u - m.la.u, m.lb.e - m.la.e) || 1;
      const du = (m.lb.u - m.la.u) / fl, de = (m.lb.e - m.la.e) / fl;
      const mu = (m.la.u + m.lb.u) / 2, me = (m.la.e + m.lb.e) / 2;
      const along = Number(at.along) || 0, off = Number(at.off) || 0;
      tx = X(mu + du * along - de * off);
      ty = Y(me + de * along + du * off);
      if (Math.hypot(tx - midX, ty - midY) > 4) {
        ctx.save();
        ctx.lineWidth = Math.min(ctx.lineWidth, 0.75);
        ctx.beginPath(); ctx.moveTo(midX, midY); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.save();
    ctx.translate(tx, ty);
    // Read from the bottom or the right of the sheet, never upside down.
    let turn = ang;
    if (turn > Math.PI / 2) turn -= Math.PI;
    if (turn <= -Math.PI / 2) turn += Math.PI;
    // A STRAIGHT-UP DIM READS FROM THE RIGHT, bottom to top, whichever end
    // it was drawn from (jb, 14 Dec 2026: one drawn top-down read the other
    // way from the HEADROOM figure above it).
    if (Math.abs(Math.cos(turn)) < 1e-6) turn = -Math.PI / 2;
    // FLIP from OBJ / PROP turns it end for end (jb, 14 Dec 2026: "flip
    // the direction of the text (so i can match the upper dimension)").
    if (m.textFlip) turn += Math.PI;
    ctx.rotate(turn);
    // ITS TEXT SIZE (jb, 14 Dec 2026: "allow to change scale of text"):
    // `textSize` from OBJ / PROP, 100% when unset.
    const sizeK = Number(m.textSize) >= 0.25 && Number(m.textSize) <= 4 ? Number(m.textSize) : 1;
    const th = viewDimTextPx(notePx) * sizeK;
    ctx.font = arch ? `${AD.weight} ${th}px ${AD.font}` : `600 ${th}px 'Barlow Condensed', system-ui, sans-serif`;
    const tw = ctx.measureText(label).width;
    // ARCHICAD: a figure left where it belongs sits just above its line, as
    // it reads, with no plate; one put by hand keeps its plate.
    const above = arch && !(at && (Number(at.along) || Number(at.off)));
    const lift = above ? th * AD.lift / 11 : 0;
    if (opts && Array.isArray(opts.dimPlates) && m.id) {
      const c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn));
      const w = (tw + 4) * c + (th + 2) * s, h = (tw + 4) * s + (th + 2) * c;
      const px = tx + Math.sin(turn) * lift, py = ty - Math.cos(turn) * lift;
      opts.dimPlates.push({ id: String(m.id), figure, x: px - w / 2, y: py - h / 2, w, h });
    }
    if (!above) {
      ctx.fillStyle = C.ground;
      ctx.fillRect(-tw / 2 - 2, -th / 2 - 1, tw + 4, th + 2);
    }
    ctx.fillStyle = ctx.strokeStyle;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -lift);
    ctx.restore();
  }

  // ── A HOLOGRAM'S PASS (`opts.hologram`, with `opts.frame`) ──────────────
  //
  // Another .draft shown under this one (Movie, 8 Oct: the existing house on
  // a lot getting an addition), drawn in the SAME frame as the drawing it
  // sits under: `opts.frame` is that drawing's own frame as `onFrame` handed
  // it out, and the pass maps its feet through it so a wall of the existing
  // house lands where it stands. The pass draws the BUILDING only -- no
  // ground, no caption, no datum lines, no grade, no marks -- because the
  // drawing under it already drew those, and a second set tinted blue would
  // read as a second grade.
  const pinnedFrame = opts => (opts && opts.frame && Number.isFinite(opts.frame.pxPerFt)
    ? opts.frame : null);
  const hologramPass = opts => Boolean(opts && opts.hologram);
  // AND THE OTHER HALF: a drawing that HAS a hologram hands `opts.underlay`,
  // called once with its frame -- after the ground, before a single line of
  // its own -- so the existing house goes down UNDER it and every face of
  // the new work hides what stands behind it, as it would on site.
  // `opts.underlayOnly` stops there: NEW switched off, the frame kept.
  //
  // ── AND IT STAYS INSIDE THE VIEWPORT THE DRAWING DOES (jb, 25 Nov 2026:
  // "when i zoom in and out of the elevations weird stuff happens ... on the
  // edges left and right") ─────────────────────────────────────────────────
  //
  // A zoomed elevation clips its own building to the room inside the
  // margins (pinClip, below), but the underlay was called BEFORE that clip,
  // so the holograms behind ran on out under the level readings on the left
  // and over the rails on the right while the drawing's own walls stopped
  // at the edge: one zoom showed a hologram's wing and doors past the edge
  // with the drawing's own cut off, the next none of it. `clip` is that
  // same room, so both stop at the same line at every zoom.
  const runUnderlay = (opts, frame, ctx, clip) => {
    if (!opts || typeof opts.underlay !== 'function' || hologramPass(opts)) return false;
    if (ctx && clip) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(clip.x, clip.y, Math.max(0, clip.w), Math.max(0, clip.h));
      ctx.clip();
    }
    try { keepingText(() => opts.underlay(frame)); } finally { if (ctx && clip) ctx.restore(); }
    return Boolean(opts.underlayOnly);
  };
  // ── PHOTOS BEHIND (OR IN FRONT OF) AN ELEVATION (jb, 7 Dec 2026) ────────
  //
  // "can i drop 'image photos' for the 'background' into a elevation
  // layout" -- under E1-E4 or a section in MODEL, and on the LAYOUT sheets
  // that show that view. `opts.elevationPhotos` is the list the page hands
  // in, each `{ cut, u, e, widthFt, heightFt, opacity, over, image }`: the
  // picture's MIDDLE in the view's own feet (`u` along, `e` up, the numbers
  // the drafter's lines are kept in), so it stays put at any zoom and on any
  // sheet scale. BEHIND (the default) goes down with the hologram underlay,
  // after the ground and before a line of the house; `over` goes on after
  // the last face, under the drafter's own lines and notes. A hologram's own
  // pass draws none. `opts.selectedPhoto` is the one in hand: a dashed box.
  function paintElevationPhotos(ctx, cut, frame, opts, over, clip) {
    if (!opts || hologramPass(opts) || !Array.isArray(opts.elevationPhotos) || !frame) return;
    const list = opts.elevationPhotos.filter(p => p && p.cut === cut.name && Boolean(p.over) === Boolean(over)
      && p.image && Number(p.widthFt) > 0 && Number(p.heightFt) > 0);
    if (!list.length) return;
    const { x0, y0, pxPerFt, uMin, yTop } = frame;
    const wasOff = ctx.snapRecordOff;
    ctx.snapRecordOff = true;
    ctx.save();
    if (clip) {
      ctx.beginPath();
      ctx.rect(clip.x, clip.y, Math.max(0, clip.w), Math.max(0, clip.h));
      ctx.clip();
    }
    list.forEach(p => {
      const x = x0 + (Number(p.u) - p.widthFt / 2 - uMin) * pxPerFt;
      const y = y0 + (yTop - (Number(p.e) + p.heightFt / 2)) * pxPerFt;
      const w = p.widthFt * pxPerFt, h = p.heightFt * pxPerFt;
      if (!(w >= 1 && h >= 1) || !Number.isFinite(x) || !Number.isFinite(y)) return;
      const a = Number(p.opacity);
      ctx.globalAlpha = Number.isFinite(a) ? Math.max(0.05, Math.min(1, a)) : 1;
      if (typeof ctx.drawImage === 'function') ctx.drawImage(p.image, x, y, w, h);
      if (opts.selectedPhoto && p.id === opts.selectedPhoto) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = opts.selectColor || '#2f6fd6';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(x, y, w, h);
        ctx.setLineDash([]);
      }
    });
    ctx.restore();
    ctx.snapRecordOff = wasOff;
  }
  // AND A HOLOGRAM STANDING IN FRONT goes on OVER the building, after its
  // last face and before the grade line and the marks (Movie, 21 Oct: the
  // PHASE 1 roof "doesn't show in the E1 top layer position" -- PHASE 1 is the
  // nearer building from E1, and under the PHASE 2 gable it was hidden).
  const runOverlay = (opts, frame) => {
    if (!opts || typeof opts.overlay !== 'function' || hologramPass(opts)) return;
    keepingText(() => opts.overlay(frame));
  };

  // ── A DRAWING MADE OF HOLOGRAMS ALONE (jb, 24 Nov 2026) ──────────────────
  //
  // jb built a file from PHASE 1, 2 and 3 SUITES and nothing else: the plan
  // and the roof showed them, every elevation said "the cut line crosses no
  // walls" and the LAYOUT sheets came up blank. The holograms only ever drew
  // UNDER or OVER this drawing, in the frame its own faces set; with no faces
  // there was no frame, so neither pass was ever called.
  //
  // So the frame comes from the holograms (`opts.hologramExtents`, hologram.js
  // cutExtents) when the drawing has nothing in the view, and is fitted the
  // way an elevation fits its own building: an inch of ground under the
  // footing, sky over the ridge, the cushion at the sides -- or the sheet's
  // own fit, or the hand's pin. Behind, then in front, then grade over both,
  // then the drafter's own lines and notes, as on any elevation. Returns
  // false (and draws nothing) when there is no hologram to frame.
  function drawHologramsAlone(env, ctx, w, h, cut, stack, opts) {
    if (!opts || hologramPass(opts) || typeof opts.hologramExtents !== 'function') return false;
    const held = opts.hologramExtents();
    if (!held) return false;
    const fit = externalFit(opts);
    const box = fit?.extents || held;
    const uMin = Number.isFinite(box.uMin) ? box.uMin : held.uMin;
    const uMax = Number.isFinite(box.uMax) ? box.uMax : held.uMax;
    const C = inksFor(opts);
    const pin = pinnedFrame(opts);
    const onSheet = Boolean(fit || (pin && pin.external));
    const mg = screenMargins(opts, w);
    const marginL = onSheet ? 0 : mg.left, marginR = onSheet ? 0 : mg.right;
    const marginT = onSheet ? 0 : mg.top, marginB = onSheet ? 0 : mg.bottom;
    const yTop = fit?.extents ? fit.extents.yTop : held.yTopDrawn + SKY_ABOVE_ROOF_FT;
    const yFit = fit?.extents ? fit.extents.yBottom : held.yBottomDrawn - GROUND_UNDER_FOOTING_FT;
    const grow = 1 + 2 * screenCushion(opts);
    const sky = fit || pin ? 0 : screenCushion(opts) * Math.max(yTop - yFit, 8);
    // NEARLY NO FLOOR, not the house's 2 px to the foot: a row of suites
    // runs 600 ft end to end (jb's PHASE 1-3), and at 2 px a foot the long
    // elevations ran off both sides of the screen -- and off a rail seat
    // 116 px across at any floor at all.
    const pxPerFt = pin ? pin.pxPerFt : fit ? fit.pxPerFt : Math.max(0.05, Math.min(
      (w - marginL - marginR) / (Math.max(uMax - uMin, 4) * grow),
      (h - marginT - marginB) / (Math.max(yTop - yFit, 8) + sky)));
    const x0 = pin ? pin.x0 + (uMin - pin.uMin) * pxPerFt
      : marginL + ((w - marginL - marginR) - (uMax - uMin) * pxPerFt) / 2;
    const y0 = pin ? pin.y0 + (pin.yTop - yTop) * pxPerFt
      : marginT + ((h - marginT - marginB) - (yTop + sky - yFit) * pxPerFt) / 2 + sky * pxPerFt;
    const X = u => Math.round(x0 + (u - uMin) * pxPerFt - 0.5) + 0.5;
    const Y = e => Math.round(y0 + (yTop - e) * pxPerFt - 0.5) + 0.5;
    const frame = { x0, y0, pxPerFt, uMin, yTop, external: Boolean(fit) };
    const pinClip = Boolean(pin) && !fit;
    if (pinClip) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(marginL, marginT, Math.max(0, w - marginL - marginR), Math.max(0, h - marginT - marginB));
      ctx.snapFrameClip = true; ctx.clip();   // the viewport, named (elev-snap.js)
    }
    paintElevationPhotos(ctx, cut, frame, opts, false);
    if (!runUnderlay(opts, frame)) {
      runOverlay(opts, frame);
      paintElevationPhotos(ctx, cut, frame, opts, true);
      const grade = stack?.foundation && Number.isFinite(stack.foundation.grade) ? stack.foundation.grade
        : Number.isFinite(held.grade) ? held.grade : null;
      if (grade != null) {
        ctx.strokeStyle = C.line; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(marginL - 18, Y(grade));
        ctx.lineTo(w - marginR, Y(grade));
        ctx.stroke();
      }
    }
    paintElevationMarks(env, ctx, cut, X, Y, pxPerFt, C, opts,
      { x0, y0, pxPerFt, uMin, yTop, uMax, yFit, w, h, marginL, marginR, marginT, marginB,
        cushion: fit || pin ? 0 : screenCushion(opts) });
    if (pinClip) ctx.restore();
    return true;
  }

  // ── RIGID INSULATION AT THE FOUNDATION (jb, 22 Dec 2026) ───────────────
  //
  // "i need to add 2 layers of 1.5\" rigid insulation under the basement slab
  // and would like to show it on the section ... in cases when the foundation
  // is 4-5ft deep in the ground (or less) the ext footing will need 2 layers
  // of 2\" rigid (typical sometimes more) around the perimeter of the house
  // 4ft out from the footing sloped slightly so if water drains down to it, it
  // will drain away from the footing ... sometimes the ext of the foundation
  // wall will need a layer or two of rigid (thickness specified by engineer)
  // ... the under slab rigid is gapped at the exterior by 4ft from the
  // foundation wall (on inside) so that heat from the house will warm the
  // footing".
  //
  // THREE KINDS, AT MOST ONE OF EACH, FOR THE WHOLE HOUSE: they are the
  // foundation's, so every section through it draws them and the FOUNDATION
  // plan shows the under-slab gap. Stored on the drawing as
  // `rigidInsulation: [{ id, kind, layers, layerIn, ... }]`:
  //   underslab  under the basement slab, wall face to wall face; gapFt > 0
  //              leaves that much bare inside the walls all the way round;
  //              stripFt > 0 is the other way about (jb, 28 Dec 2026: "4ft
  //              from the int perimeter wall and just the crushed stone in
  //              the middle"), and the section then draws the stone
  //   footing    the wing laid out from the footing's outside edge, reachFt
  //              long, its top falling slopeInPerFt every foot away
  //   wall       up the outside face of the concrete, footing to top of pour
  // A record this does not understand is dropped; numbers are held to sane
  // ranges so a typo cannot draw a foot-thick board.
  const RIGID_KINDS = Object.freeze(['underslab', 'footing', 'wall']);
  const RIGID_LABELS = Object.freeze({ underslab: 'UNDER SLAB', footing: 'FOOTING', wall: 'FOUNDATION WALL' });
  const RIGID_DEFAULTS = Object.freeze({
    underslab: Object.freeze({ layers: 2, layerIn: 1.5, gapFt: 0 }),
    footing: Object.freeze({ layers: 2, layerIn: 2, reachFt: 4, slopeInPerFt: 0.5 }),
    wall: Object.freeze({ layers: 1, layerIn: 2 }),
  });
  const RIGID_GAP_FT = 4;
  // The spec's bed under a basement slab: MIN 4" CRUSHED STONE.
  const RIGID_STONE_IN = 4;
  const rigidNum = (v, lo, hi, d) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  const rigidInsulationRecords = raw => {
    const seen = new Set();
    return (Array.isArray(raw) ? raw : []).map(r => {
      const kind = r && RIGID_KINDS.includes(r.kind) ? r.kind : null;
      if (!kind || seen.has(kind)) return null;
      seen.add(kind);
      const d = RIGID_DEFAULTS[kind];
      const out = { id: String(r.id || `rigid-${kind}`), kind,
        layers: Math.round(rigidNum(r.layers, 1, 6, d.layers)),
        layerIn: rigidNum(r.layerIn, 0.25, 6, d.layerIn) };
      if (kind === 'underslab') {
        out.gapFt = rigidNum(r.gapFt, 0, 20, d.gapFt);
        const strip = rigidNum(r.stripFt, 0, 20, 0);
        // ONE OR THE OTHER: a strip at the walls has no gap at the walls.
        if (strip > 0) { out.stripFt = strip; out.gapFt = 0; }
      }
      if (kind === 'footing') {
        out.reachFt = rigidNum(r.reachFt, 0.5, 12, d.reachFt);
        out.slopeInPerFt = rigidNum(r.slopeInPerFt, 0, 3, d.slopeInPerFt);
      }
      return out;
    }).filter(Boolean);
  };
  const rigidTotalIn = r => r.layers * r.layerIn;
  // ONE PIECE OF BOARD, a quad in the view's feet (u along the cut, e up),
  // outlined, filled light and crossed both ways -- the way rigid insulation
  // is drawn in a section. `hot` draws it in the pick colour.
  const paintRigidPiece = (ctx, q, X, Y, ink, ground, hot, selectColor) => {
    const pts = q.map(p => ({ x: X(p.u), y: Y(p.e) }));
    ctx.save();
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = ground;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    // The cross is as tall as the board is thick, so one board reads as one
    // row of X's however long it runs.
    const thick = Math.max(2.5, Math.min(x1 - x0, y1 - y0));
    ctx.strokeStyle = hot ? selectColor : ink;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let x = x0 - (y1 - y0); x <= x1 + thick; x += thick) {
      ctx.moveTo(x, y1); ctx.lineTo(x + (y1 - y0), y0);
      ctx.moveTo(x, y0); ctx.lineTo(x + (y1 - y0), y1);
    }
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = hot ? selectColor : ink;
    ctx.lineWidth = hot ? 2 : 1;
    ctx.stroke();
    ctx.restore();
  };

  // CRUSHED STONE under the slab: small open stones, packed in rows, set by
  // the drawing's feet so they stay put while the page zooms and pans.
  const paintSlabStone = (ctx, q, X, Y, pxPerFt, ink, ground) => {
    const us = q.map(p => p.u), es = q.map(p => p.e);
    const u0 = Math.min(...us), u1 = Math.max(...us), e0 = Math.min(...es), e1 = Math.max(...es);
    const x = X(u0), y = Y(e1), wid = (u1 - u0) * pxPerFt, hgt = (e1 - e0) * pxPerFt;
    ctx.save();
    ctx.setLineDash([]);
    ctx.fillStyle = ground;
    ctx.fillRect(x, y, wid, hgt);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, wid, hgt); ctx.clip();
    ctx.strokeStyle = ink; ctx.lineWidth = 0.6; ctx.globalAlpha = 0.7;
    const step = 2 / 12;
    if (step * pxPerFt >= 2) {
      ctx.beginPath();
      for (let row = 0; row * step < e1 - e0; row += 1) {
        for (let i = Math.floor(u0 / step) - 1; i * step <= u1 + step; i += 1) {
          const j = (((i * 7 + row * 3) % 5) + 5) % 5;
          const r = (0.055 + j * 0.006) * pxPerFt;
          const cx = X((i + (row % 2 ? 0.5 : 0) + (j - 2) * 0.05) * step), cy = Y(e1 - (row + 0.5) * step);
          ctx.moveTo(cx + r, cy);
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = ink; ctx.lineWidth = 0.8;
    ctx.strokeRect(x, y, wid, hgt);
    ctx.restore();
  };

  function drawCutView(env, ctx, w, h, cut, opts) {
    // 1 unless the caller is drawing to a sheet at some zoom other than print.
    TEXT_SCALE = Number((opts || {}).inkScale) > 0 ? Number(opts.inkScale) : 1;
    const own = (opts || {}).textSize || {};
    SIZES_K = own.sizes === 0 ? 0 : Number(own.sizes) > 0 ? Number(own.sizes) : 1;
    WORDS_K = Number(own.other) > 0 ? Number(own.other) : 1;
    const fit = externalFit(opts);
    const C = inksFor(opts);
    const ink = a => weight(C.ink, a);
    if (!hologramPass(opts)) {
      ctx.fillStyle = C.ground;
      ctx.fillRect(0, 0, w, h);
    }
    const stack = sectionLevelStack(env);
    const axis = cutAxis(cut);
    // Windows that run on into the wall above or below (jb, 2 Dec 2026).
    const stackedPieces = stack ? stackedWindowPieces(env, stack) : new Map();
    const header = (label) => {
      if (fit || hologramPass(opts)) return;   // the sheet captions its viewports itself
      ctx.fillStyle = ink(0.55);
      // THE SCREEN'S TITLE (MODEL hands titleAt) stays screen-size when the
      // view's words are at their printed size (TEXT LOCKED, jb 13 Dec 2026).
      ctx.font = `600 ${opts && opts.titleAt ? 10 : textPx(10)}px 'Barlow Condensed', system-ui, sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      // WHERE THE CALLER SAYS THE OPEN CORNER IS (MODEL.html hands its top
      // bar and left rail over as opts.titleAt), else 10,8 from the corner.
      const at = (opts && opts.titleAt) || null;
      const tx = at && Number.isFinite(at.x) ? at.x : 10;
      const ty = at && Number.isFinite(at.y) ? at.y : 8;
      ctx.fillText(label, tx, ty);
    };
    if (!stack) { header(cut.name); return; }
    const crossings = sectionWallCrossings(env, cut, axis);
    if (!crossings.length) {
      // Standing outside the model looking at it: an elevation, not a section.
      if (drawElevationView(env, ctx, w, h, cut, stack, axis, header, opts)) return;
      // A hologram with nothing facing this way simply draws nothing.
      if (hologramPass(opts)) return;
      // A DRAWING MADE OF HOLOGRAMS ALONE still has a view to draw.
      if (drawHologramsAlone(env, ctx, w, h, cut, stack, opts)) return;
      header(cut.name);
      ctx.fillStyle = ink(0.55);
      ctx.font = `600 ${opts && opts.titleAt ? 13 : textPx(13)}px 'Barlow Condensed', system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('The cut line crosses no walls — draw it through the plan.', w / 2, h / 2);
      return;
    }

    const uA = cut.startPt.x * axis.x + cut.startPt.z * axis.z;
    const uB = cut.endPt.x * axis.x + cut.endPt.z * axis.z;
    const uMin = Math.min(uA, uB), uMax = Math.max(uA, uB);

    // Roof profile along the cut, EXACT: each roof's face polygons clipped
    // by the cut segment (breakpoints only — straight between them at any
    // cut angle), the roofs merged as an upper envelope. No sampling, so a
    // diagonal cut is as clean as an axis-aligned one.
    const roofSamples = [];
    const roofChords = [];
    const roofs = env.roofs();
    // How far in from a profile end its wall stands, along the cut: the
    // overhang of the roof edge that end lies on, over the cut's slant to it.
    const endOverhang = (roof, u) => {
      const t = Math.abs(uB - uA) < SAME_POINT_FT ? 0 : (u - uA) / (uB - uA);
      const q = { x: cut.startPt.x + (cut.endPt.x - cut.startPt.x) * t,
        z: cut.startPt.z + (cut.endPt.z - cut.startPt.z) * t };
      const pts = roof.points, n = pts.length;
      const fallback = Number(roof.overhang) || 0;
      let best = null;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        const ex = b.x - a.x, ez = b.z - a.z, len = Math.hypot(ex, ez);
        if (len < SAME_POINT_FT) continue;
        const along = ((q.x - a.x) * ex + (q.z - a.z) * ez) / len;
        if (along < -SAME_POINT_FT || along > len + SAME_POINT_FT) continue;
        const off = Math.abs((q.x - a.x) * ez - (q.z - a.z) * ex) / len;
        if (off > 0.05 || (best && off >= best.off)) continue;
        const v = Array.isArray(roof.edgeOverhang) ? Number(roof.edgeOverhang[i]) : NaN;
        const over = Number.isFinite(v) ? v : fallback;
        const slant = Math.abs((axis.x * ez - axis.z * ex) / len);
        best = { off, over: over / Math.max(0.2, slant) };
      }
      return best ? best.over : fallback;
    };
    if (roofs.length) {
      const profiles = [];
      roofs
        .filter(roof => roof.points && roof.points.length >= 3)
        .forEach(roof => {
          const base = roofBaseElev(roof, stack, env);
          const profile = geo().roofProfile(
            roof, geo().roofFaces(roof, geo().roofSkeleton(roof)),
            cut.startPt, cut.endPt, axis)
            .map(pt => ({ u: pt.u, rise: base + ROOF_FASCIA_IN / 12 + roofHeelShiftFt(roof) + pt.rise }));
          if (profile.length < 2) return;
          profiles.push(profile);
          roofChords.push({
            roof,
            u0: profile[0].u, u1: profile[profile.length - 1].u, elev: base, shift: roofHeelShiftFt(roof),
            profile, overhang: Number(roof.overhang) || 0, fascia: roofFasciaFt(roof),
            // Each end's own overhang, along the cut: the overhang of the
            // roof edge the end lands on (a roof drawn with a 6" eave on one
            // side and none on the gables keeps its walls where they stand).
            overLo: endOverhang(roof, profile[0].u),
            overHi: endOverhang(roof, profile[profile.length - 1].u),
          });
        });
      geo().profileEnvelope(profiles).forEach(pt => {
        roofSamples.push({ u: pt.u, elev: pt.rise, resume: !!pt.resume, noDrop: !!pt.noDrop });
      });
    }

    const yTop = fit?.extents ? fit.extents.yTop
      : Math.max(stack.bearing + 2, parapetTopElev(env, stack) ?? -Infinity,
        ...roofSamples.filter(s => s.elev != null).map(s => s.elev))
        + SKY_ABOVE_ROOF_FT;
    const yBottom = fit?.extents ? fit.extents.yBottom : stack.foundation.drawnBottom - 2;
    // A PINNED pass keeps no margins of its own: it draws in the frame it
    // was handed, and clipping to margins that frame never had cut the
    // existing house's walls off a sheet viewport.
    const pin = pinnedFrame(opts);
    const mg = screenMargins(opts, w);
    const marginL = fit || pin ? 0 : mg.left, marginR = fit || pin ? 0 : mg.right,
      marginT = fit || pin ? 0 : mg.top, marginB = fit || pin ? 0 : mg.bottom;
    // NO CUSHION ON A SECTION (screenCushion): Movie asked it of the
    // elevations, and a section's frame already carries its own two feet
    // of air over the ridge and under the footing.
    const pxPerFt = pin ? pin.pxPerFt : fit ? fit.pxPerFt : Math.max(2, Math.min(
      (w - marginL - marginR) / Math.max(uMax - uMin, 4),
      (h - marginT - marginB) / Math.max(yTop - yBottom, 8)));
    // PINNED: the same foot lands on the same pixel as in the pinned frame,
    // whatever this drawing's own extents would have chosen.
    const x0 = pin ? pin.x0 + (uMin - pin.uMin) * pxPerFt
      : marginL + ((w - marginL - marginR) - (uMax - uMin) * pxPerFt) / 2;
    const y0 = pin ? pin.y0 + (pin.yTop - yTop) * pxPerFt
      : marginT + ((h - marginT - marginB) - (yTop - yBottom) * pxPerFt) / 2;
    const X = u => x0 + (u - uMin) * pxPerFt;
    const Y = e => y0 + (yTop - e) * pxPerFt;
    // A SECTION HAS NO OVERLAY: every hologram goes under it, as it always has.
    paintElevationPhotos(ctx, cut, { x0, y0, pxPerFt, uMin, yTop }, opts, false);
    if (runUnderlay(opts, { x0, y0, pxPerFt, uMin, yTop, section: true, external: Boolean(fit) })) return;

    const INK = C.line;
    header(`${cut.name} — GENERATED SECTION · ${env.ftIn(uMax - uMin)} CUT`);

    // Elevation marks down the left margin, on the level-card datum.
    const datum = env.elevationDatum();
    // The lines go down as each level is met; the readings wait for
    // printReadings, which spreads any that would touch (spreadReadings).
    const readings = [];
    const mark = (elevFt, label) => {
      if (hologramPass(opts)) return;
      ctx.strokeStyle = ink(0.25); ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(marginL - 18, Y(elevFt)); ctx.lineTo(w - marginR, Y(elevFt));
      ctx.stroke();
      readings.push({ text: label ?? env.elevLabel(elevFt + datum), y: Y(elevFt) });
    };
    if (stack.foundation.slabOnly) {
      // A GARAGE ON ITS OWN SLAB READS OFF THE SLAB (jb, 5 Dec 2026): the
      // slab top is 0'-0", the plate its wall height over it, and grade
      // below. No house storeys: there is no house.
      const slab = slabOnlyTopFt(stack);
      const said = e => env.elevLabel(e - slab + datum);
      mark(slab, said(slab));
      mark(slab + stack.floors[0].wallTop - stack.floors[0].floorTop, said(slab + stack.floors[0].wallTop - stack.floors[0].floorTop));
      mark(stack.foundation.grade, 'GRADE');
    } else {
      stack.floors.forEach(level => { mark(level.floorTop); mark(level.wallTop); });
      mark(stack.foundation.grade, 'GRADE');
      mark(stack.foundation.slabTop);
      mark(stack.foundation.footingBottom);
    }
    printReadings(ctx, readings, marginL, ink);
    if (ctx.canvas && ctx.canvas.setAttribute) {
      ctx.canvas.setAttribute('data-section-readings', JSON.stringify(readings.map(r => r.text)));
      ctx.canvas.setAttribute('data-section-frame', JSON.stringify({ x0, y0, pxPerFt, uMin, yTop }));
    }

    // Level extents: the floor-assembly band spans the outermost walls of
    // the HOUSE it crosses — never the garage's (audit C5). A garage is a
    // slab on grade, so a band drawn across it claimed a framed floor and an
    // open storey underneath; with a detached garage the same band ran
    // across the open ground between the two buildings.
    // RUNS, not one span. floorRuns answers from the level's own floor
    // polygon; the crossings answer only when the level has no floor to ask
    // -- an older or hand-built drawing -- and that fallback is the OLD
    // min..max, named here rather than left as a silent default so a
    // courtyard drawn without floors is a known limit and not a surprise.
    // THE DECKS COME OUT OF THE STOREY'S BAND (jb, 20 Nov 2026): a DECK is
    // its own floor -- 2x10 + 3/4" a step below the house floor -- and its
    // band is drawn on its own below, ending in a line at the wall.
    const sectionDecks = geo().deckFloors(env.floors(), env.walls());
    const sectionDeckSays = [];
    // Each window piece cut in a wall beside the wall's own opening (drawSectionWall).
    const stackedSays = [];
    const tallJointSays = [];
    const topPlateSays = [];
    const levelRuns = levelId => {
      const polys = env.floors().filter(floor => floor.levelId === levelId
        && !floor.garage && (floor.view || 'plan') !== 'foundation'
        && (floor.points || []).length >= 3 && !sectionDecks.includes(floor));
      if (polys.length) {
        const runs = floorRuns(cut, axis, polys);
        // THE STAIRWELL IS A HOLE IN THE FLOOR, and a section through the
        // stair shows it: the band stops at the opening's edges.
        const holes = typeof env.floorOpenings === 'function'
          ? polys.flatMap(floor => env.floorOpenings(floor.id) || [])
            .filter(hole => (hole.points || []).length >= 3)
          : [];
        if (runs.length) return holes.length ? subtractRuns(runs, floorRuns(cut, axis, holes)) : runs;
      }
      const us = crossings
        .filter(c => c.wall.levelId === levelId && !c.garage)
        .map(c => c.u);
      return us.length ? [{ min: Math.min(...us), max: Math.max(...us) }] : [];
    };

    // Foundation first: each crossed wall at its own heights — a basement
    // wall runs grade to footing, a hung garage grade beam is just its band.
    // Footings belong to walls that bear at the bottom of the excavation.
    const fdn = stack.foundation;
    const fdnCrossings = crossings.filter(c => (c.wall.view || 'plan') === 'foundation');
    // ── A PLAN POINT FROM A STATION ON THE CUT ──────────────────────────
    //
    // The garage floor falls toward its door, so anything that asks where the
    // floor is has to ask about a PLACE, not a station -- and a cut running
    // into the garage crosses that fall. `u` is affine along the cut line, so
    // inverting it is the same interpolation the projection is.
    const ptAtU = (u) => {
      const span = uB - uA;
      const t = Math.abs(span) < SAME_POINT_FT ? 0 : (u - uA) / span;
      return { x: cut.startPt.x + (cut.endPt.x - cut.startPt.x) * t,
        z: cut.startPt.z + (cut.endPt.z - cut.startPt.z) * t };
    };
    // ── A GABLE-END WALL THE CUT SLICES CLIMBS TO THE ROOF (jb, 2 Dec 2026)
    //
    // TIMBER S4, a cut running with the ridge: "at the back you should see a
    // gable wall extend up from 2nd floor wall". Every wall the cut slices
    // stopped at its plate, so the gable triangle -- wall, as the elevation
    // has long drawn it -- left sky between the plate and the roof.
    //
    // NOW A WALL UNDER A GABLE EDGE goes on up to the underside of the top
    // chord where the cut slices it: a wall running along the edge, within
    // the edge's own overhang and a foot of it, on the last storey there (no
    // wall of a storey above standing on it), under a gable that is not
    // switched off. The roof's height is the roof line this section draws.
    const roofLineAt = u => {
      const lit = roofSamples;
      for (let i = 0; i + 1 < lit.length; i += 1) {
        const a = lit[i], b = lit[i + 1];
        if (a.elev == null || b.elev == null) continue;
        const lo = Math.min(a.u, b.u), hi = Math.max(a.u, b.u);
        if (u < lo - 1e-6 || u > hi + 1e-6) continue;
        if (hi - lo < 1e-9) return Math.max(a.elev, b.elev);
        return a.elev + (b.elev - a.elev) * ((u - a.u) / (b.u - a.u));
      }
      return null;
    };
    const profileAt = (prof, u) => {
      if (!prof || !prof.length) return null;
      const lo = Math.min(prof[0].u, prof[prof.length - 1].u), hi = Math.max(prof[0].u, prof[prof.length - 1].u);
      const q = Math.max(lo, Math.min(hi, u));
      for (let i = 0; i + 1 < prof.length; i += 1) {
        const a = prof[i], b = prof[i + 1];
        if (q < Math.min(a.u, b.u) - 1e-6 || q > Math.max(a.u, b.u) + 1e-6) continue;
        return Math.abs(b.u - a.u) < 1e-9 ? Math.max(a.rise, b.rise) : a.rise + (b.rise - a.rise) * ((q - a.u) / (b.u - a.u));
      }
      return null;
    };
    // The elevation's joint test, to the delete's own 0.1 ft slack.
    const JOINT_SLACK_FT = 0.1;
    const roofEdgeKind = (roof, k) => {
      const kind = roof.edges?.[k];
      if (kind !== 'joint') return kind;
      const pts = roof.points, a = pts[k], b = pts[(k + 1) % pts.length];
      return roofs.some(other => other !== roof && (other.points || []).some((p, j, arr) => {
        const seg = { start: p, end: arr[(j + 1) % arr.length] };
        return geo().pointToSegment(a, seg).d < JOINT_SLACK_FT && geo().pointToSegment(b, seg).d < JOINT_SLACK_FT;
      })) ? 'joint' : 'gable';
    };
    const allWalls = typeof env.walls === 'function' ? env.walls() || [] : [];
    const sectionGableSays = [];
    const gableTopOf = (crossing, level) => {
      const wall = crossing.wall;
      if (!wall || !wall.start || !wall.end || (wall.view || 'plan') !== 'plan' || crossing.garage) return null;
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      if (!(len > SAME_POINT_FT)) return null;
      const wx = (wall.end.x - wall.start.x) / len, wz = (wall.end.z - wall.start.z) / len;
      const pt = ptAtU(crossing.u);
      // A storey above standing on this wall: no triangle, a floor.
      const above = allWalls.some(w => w !== wall && (w.view || 'plan') === 'plan' && w.start && w.end
        && (() => { const lv = stack.floors.find(l => Number(l.id) === Number(w.levelId)); return lv && lv.floorTop > level.floorTop + 0.5; })()
        && geo().pointToSegment(pt, w).d <= 1);
      if (above) return null;
      const gableRoof = roofs.find(roof => {
        const pts = roof.points || [];
        const n = pts.length;
        if (n < 3) return false;
        return pts.some((a, k) => {
          if (roofEdgeKind(roof, k) !== 'gable' || geo().roofGableOpen(roof, k)) return false;
          const b = pts[(k + 1) % n];
          const el = Math.hypot(b.x - a.x, b.z - a.z);
          if (!(el > SAME_POINT_FT)) return false;
          const ex = (b.x - a.x) / el, ez = (b.z - a.z) / el;
          if (Math.abs(ex * wz - ez * wx) > 0.05) return false;
          const v = Array.isArray(roof.edgeOverhang) ? Number(roof.edgeOverhang[k]) : NaN;
          const reach = (Number.isFinite(v) ? v : Number(roof.overhang) || 0) + 1;
          const off = Math.abs((pt.x - a.x) * ez - (pt.z - a.z) * ex);
          const along = (pt.x - a.x) * ex + (pt.z - a.z) * ez;
          return off <= reach && along >= -reach && along <= el + reach;
        });
      });
      if (!gableRoof) return null;
      // THE GABLE'S OWN ROOF, read at the wall (or at its end, when the
      // wall stands just past it): a lower porch roof run in under the
      // gable is not what the wall climbs to.
      const chord = roofChords.find(c => c.roof === gableRoof);
      const line = chord ? profileAt(chord.profile, crossing.u) : roofLineAt(crossing.u);
      if (line == null) return null;
      const top = line - ROOF_CHORD_IN / 12;
      return top > level.wallTop + SAME_POINT_FT ? top : null;
    };
    // ── WHERE THE CUT PASSES A GARAGE DOOR, THE CONCRETE IS BUCKED OUT ──
    //
    // Movie, 26 Sep: *"the slab will always 'pour over the 1ft door buck and
    // fil in the extra space"*, and on the datum: *"it should be measured from
    // top of concrete (1ft down from top of concrete)"* -- *"1 ft down
    // default"*. The elevation has drawn the part of that void the slab did
    // not fill since board #45's first half; this is the same void seen from
    // the side, where what shows is the whole foot of it.
    //
    // MATCHED BY PLACE, NOT BY ID, for the reason the elevation's `bucks` list
    // gives: a door is a fenestration on a MAIN FLOOR wall and the concrete
    // under it is a FOUNDATION wall, two records at one spot with no reference
    // between them. Here both are already in `crossings`, so the question is
    // just which plan crossing stands over this foundation one -- a foot of
    // slack on `u`, the same slack `bucksOf` carries on depth, because a
    // wall's concrete and the wall on it agree to within their own thickness.
    const doorAt = (c) => {
      if (!c.garage) return null;
      const over = crossings.find(p => (p.wall.view || 'plan') === 'plan'
        && sameGarageBody(p.garage, c.garage) && Math.abs(p.u - c.u) < 1
        && env.fenestrations().some(f => f.wallId === p.wall.id
          && (f.type || f.kind) === 'door'
          && Math.abs(p.alongWall - f.offset) < f.width / 2));
      return over || null;
    };
    // The buck's own extent in a section is the BEAM's width, not the door's:
    // the cut runs across the wall, so the foot-deep pocket formed in the top
    // of it is as wide here as the concrete it is formed out of.
    const buckFloor = g => garageConcreteTop(env, fdn, g) - GARAGE_DOOR_BUCK_IN / 12;
    const bucks = fdnCrossings.map(c => (doorAt(c) ? {
      lo: c.u - c.width / 2, hi: c.u + c.width / 2, garage: c.garage,
      floor: buckFloor(c.garage),
    } : null)).filter(Boolean);
    const buckAt = (u) => bucks.find(b => u > b.lo - SAME_POINT_FT && u < b.hi + SAME_POINT_FT) || null;
    // WHICH WAY ALONG THE CUT IS OUT OF THE HOUSE at a foundation crossing:
    // the side of its wall the house is not on (window-wells.js
    // insideSide, ray parity over the house's foundation walls), as the
    // cut runs. 0 when the cut runs along the wall or neither side is in.
    const houseFdnWalls = (env.walls() || []).filter(w => w && w.start && w.end && (w.view || 'plan') === 'foundation'
      && Number(w.levelId) === 1 && !w.endCapOf);
    const sectionOutsideSign = c => {
      const WW = window.DraftWindowWells;
      if (!WW) return 0;
      const fr = WW.wallFrame(c.wall);
      if (!fr) return 0;
      const across = fr.n.x * axis.x + fr.n.z * axis.z;
      if (Math.abs(across) < 0.2) return 0;
      const inside = WW.insideSide(c.wall, houseFdnWalls);
      return inside === 0 ? 0 : (-inside * Math.sign(across));
    };
    const sectionTileSays = [];
    const sectionStepPonies = [];
    const sectionLadders = [];
    // Each house foundation wall the cut crosses, standing on its footing:
    // where the RIGID INSULATION on its outside goes (paintRigidAtFoundation).
    const rigidSites = [];
    fdnCrossings.forEach(c => {
      // THE BUCK COMES OFF THE TOP, so the concrete drawn here is only what is
      // left under it. The slab poured over it fills the rest and is drawn by
      // the floor pass below, which dips into the same void.
      const buck = doorAt(c) ? buckFloor(c.garage) : null;
      // THE HOUSE'S POUR STOPS A PLATE UNDER ITS BEARING, as on the
      // elevations (fdnGeoms): a split stores its walls at pour + plate, and
      // the plate above the pour is wood, drawn below.
      const stored = fdn.wallBottom + c.wall.topHeight;
      const top = buck != null ? buck
        : (c.garage ? stored : Math.min(stored, fdn.wallTop - houseSillPlateFt()));
      // Where the floor over it bears: the top of the plate (see THE SILL
      // PLATE ON THE CONCRETE below).
      const plateTop = c.garage ? garageBearing(env, fdn, c.garage) : fdn.wallTop;
      const plateFt = buck == null ? plateTop - top : 0;
      const sill = plateFt > SAME_POINT_FT && plateFt < 0.5;
      // A PT LADDER IS CAST IN: the pour comes up between its two members to
      // the top of them (jb, 28 Dec 2026, on S2: "there is a little blank
      // spot that should fill in with concrete"). A sill plate sits on it.
      const pourTop = sill && foundationHoldDownFt(env, c.wall, c.garage) > plateFt ? plateTop : top;
      const base = fdn.wallBottom + c.wall.baseHeight;
      if (!c.garage && bearsOnFooting(c.wall)) rigidSites.push({ c, base, top });
      ctx.fillStyle = weight(C.concrete, 0.5);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
      const x = X(c.u - c.width / 2), wid = c.width * pxPerFt;
      // ── THE LINING STANDS ON THE SLAB ────────────────────────────────
      //
      // jb, 20 Nov 2026, on S1: "the floor slab should go all the way to
      // the interior of the foundation wall and the interior 2x6 wall should
      // only go to the top of the slab". A wall whose FOUNDATION plan shows
      // less than all of it (the stock 8" CONC + 2X6 BSMT) is the concrete
      // the whole height and the lining only above the house slab; below
      // the slab's top the concrete stands alone and the slab meets its
      // inside face (insideFace below).
      const span = sectionConcreteSpan(c);
      const slabTop = fdn.slabTop;
      const lined = !c.garage && Number.isFinite(slabTop)
        && span.hi - span.lo < c.width - SAME_POINT_FT && slabTop > base + SAME_POINT_FT && slabTop < top - SAME_POINT_FT;
      if (lined) {
        const cx = X(span.lo), cwid = (span.hi - span.lo) * pxPerFt;
        // THE LINING IS FRAMING AND RUNS UP TO THE JOISTS: only the pour
        // stops under the sill plate, so beside the plate the stud wall
        // goes on to where the floor bears (jb, 26 Nov 2026).
        const lineTop = sill ? plateTop : top;
        ctx.fillRect(x, Y(lineTop), cx - x, (lineTop - slabTop) * pxPerFt);
        ctx.fillRect(cx + cwid, Y(lineTop), x + wid - cx - cwid, (lineTop - slabTop) * pxPerFt);
        ctx.fillRect(cx, Y(pourTop), cwid, (pourTop - slabTop) * pxPerFt);
        // The lining's slices only; the pour's are laid below in one go.
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, Y(lineTop), cx - x, (lineTop - slabTop) * pxPerFt);
        ctx.rect(cx + cwid, Y(lineTop), x + wid - cx - cwid, (lineTop - slabTop) * pxPerFt);
        ctx.clip();
        sectionSlices(ctx, X, Y, pxPerFt, c, lineTop, slabTop, C);
        ctx.restore();
        ctx.fillStyle = weight(C.concrete, 0.5);
        ctx.fillRect(cx, Y(slabTop), cwid, (slabTop - base) * pxPerFt);
        ctx.save();
        // The pour's hatch is laid top to footing in one go, so no seam
        // shows in it at the slab (jb, 22 Nov 2026).
        ctx.beginPath(); ctx.rect(cx, Y(pourTop), cwid, (pourTop - base) * pxPerFt); ctx.clip();
        sectionSlices(ctx, X, Y, pxPerFt, c, pourTop, base, C);
        ctx.restore();
        // ── ONE POUR, NO LINE ACROSS IT AT THE SLAB ─────────────────────
        //
        // jb, 22 Nov 2026, on S1: "that slab line shouldn't go through the
        // foundation wall / should stop at interior of 8\" foundation conc
        // wall". The upper part was outlined as one box the whole wall wide,
        // so its foot ran across the concrete at the slab's top. The
        // concrete is one pour top to footing and is outlined as one; only
        // the lining is boxed off at the slab.
        const box = (u0, u1, t, b) => {
          if (!(u1 - u0 > SAME_POINT_FT)) return;
          ctx.beginPath();
          ctx.moveTo(X(u0), Y(t)); ctx.lineTo(X(u1), Y(t));
          ctx.lineTo(X(u1), Y(b)); ctx.lineTo(X(u0), Y(b));
          ctx.closePath(); ctx.stroke();
        };
        ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
        const wLo = c.u - c.width / 2, wHi = c.u + c.width / 2;
        box(wLo, span.lo, lineTop, slabTop);
        box(span.hi, wHi, lineTop, slabTop);
        box(span.lo, span.hi, pourTop, base);
      } else {
        ctx.fillRect(x, Y(pourTop), wid, (pourTop - base) * pxPerFt);
        sectionSlices(ctx, X, Y, pxPerFt, c, pourTop, base, C);
        ctx.strokeRect(x, Y(pourTop), wid, (pourTop - base) * pxPerFt);
      }
      // ── THE SILL PLATE ON THE CONCRETE (jb, 26 Nov 2026) ─────────────
      //
      // jb, on S2: "the sill plate doesn't show". The concrete stops a
      // plate under where the floor bears (fdn.wallTop for the house,
      // garageBearing for a garage) and nothing drew the 1 1/2" between,
      // so the section showed a white slot under the rim. The strip is the
      // plate, as wide as the pour it sits on -- the way PROJECT's wall
      // section draws it -- or, where PROJECT holds the framing down with a
      // PT LADDER, the ladder's two members on edge at the concrete faces,
      // set down into the pour. The cap keeps a real step (feet) from being
      // drawn as a plate (inches), the elevation's PLATE_CAP_FT.
      if (sill) {
        const pLo = X(span.lo), pWid = (span.hi - span.lo) * pxPerFt;
        const ladderFt = foundationHoldDownFt(env, c.wall, c.garage);
        // Wood, a shade under the floor band's ink so the two read as two
        // pieces where the rim lands on the plate.
        ctx.fillStyle = weight(C.assembly, 0.22);
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        if (ladderFt > plateFt) {
          const memberFt = 1.5 / 12;
          [span.lo, span.hi - memberFt].forEach(u => {
            ctx.fillStyle = C.ground;
            ctx.fillRect(X(u), Y(plateTop), memberFt * pxPerFt, ladderFt * pxPerFt);
            ctx.fillStyle = weight(C.assembly, 0.22);
            ctx.fillRect(X(u), Y(plateTop), memberFt * pxPerFt, ladderFt * pxPerFt);
            ctx.strokeRect(X(u), Y(plateTop), memberFt * pxPerFt, ladderFt * pxPerFt);
          });
          ctx.beginPath();
          ctx.moveTo(pLo, Y(plateTop)); ctx.lineTo(pLo + pWid, Y(plateTop));
          ctx.stroke();
          // The band between the members, over the old top of concrete.
          sectionLadders.push({ id: c.wall.id, px: [X(span.lo + memberFt), Y(plateTop),
            (span.hi - span.lo - 2 * memberFt) * pxPerFt, plateFt * pxPerFt] });
        } else {
          ctx.fillRect(pLo, Y(plateTop), pWid, plateFt * pxPerFt);
          ctx.strokeRect(pLo, Y(plateTop), pWid, plateFt * pxPerFt);
        }
      }
      // ── A STEPPED-DOWN PIECE CARRIES A PONY WALL (jb, 21 Dec 2026) ────
      //
      // "usually a 2x6 pony wall or whatever is being used for the main
      // floor wall type". Where a step piece's concrete stops under the
      // regular pour, a sill plate sits on it and the main floor's wall
      // runs down to that plate: cut here as that wall is (its own layers,
      // on its own faces where the cut also crosses it), else as wide as
      // the pour.
      if (c.wall.fdnStep === true && !c.garage && buck == null
        && plateTop - top > 0.5) {
        const first = stack.floors[0];
        const over = crossings.filter(o => first && Number(o.wall.levelId) === Number(first.id)
          && (o.wall.view || 'plan') === 'plan' && !o.garage && Math.abs(o.u - c.u) < c.width)
          .sort((p, q) => Math.abs(p.u - c.u) - Math.abs(q.u - c.u))[0];
        const lo = over ? over.u - over.width / 2 : span.lo;
        const hi = over ? over.u + over.width / 2 : span.hi;
        const plate = houseSillPlateFt();
        ctx.save();
        ctx.fillStyle = weight(C.assembly, 0.22);
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        ctx.fillRect(X(span.lo), Y(top + plate), (span.hi - span.lo) * pxPerFt, plate * pxPerFt);
        ctx.strokeRect(X(span.lo), Y(top + plate), (span.hi - span.lo) * pxPerFt, plate * pxPerFt);
        const pb = top + plate;
        ctx.fillStyle = ink(0.12);
        ctx.lineWidth = 1.25;
        ctx.fillRect(X(lo), Y(plateTop), (hi - lo) * pxPerFt, (plateTop - pb) * pxPerFt);
        if (over) sectionSlices(ctx, X, Y, pxPerFt, over, plateTop, pb, C);
        ctx.strokeRect(X(lo), Y(plateTop), (hi - lo) * pxPerFt, (plateTop - pb) * pxPerFt);
        ctx.restore();
        sectionStepPonies.push({ id: c.wall.id, lo: Number(lo.toFixed(3)), hi: Number(hi.toFixed(3)),
          bottom: Number(pb.toFixed(4)), top: Number(plateTop.toFixed(4)) });
      }
      ctx.fillStyle = weight(C.concrete, 0.5);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
      // ── AND THE TOP THE BUCK CAME OUT OF, DRAWN LIGHT ────────────────
      //
      // Movie, 26 Sep: *"maybe also show the top of the grade beam in the
      // background with not as dark lines (for reference)"*.
      //
      // IT IS A BEYOND LINE. The pocket is only as long as the door: past
      // either jamb the beam runs on at its full height, so what the cut
      // exposes at a buck is a view PAST the void to the concrete behind it.
      // Without it the beam simply reads as a shorter beam, and a drafter has
      // nothing on the sheet to measure the foot of buck against.
      //
      // LIGHT, AND FOR THE REASON A BEYOND LINE ALWAYS IS: this edge is not
      // ON the cut. The same ink weight as the pour's own outline would put a
      // second top of concrete on the drawing at equal authority.
      if (buck != null) {
        ctx.strokeStyle = ink(0.35); ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, Y(garageConcreteTop(env, fdn, c.garage)));
        ctx.lineTo(x + wid, Y(garageConcreteTop(env, fdn, c.garage)));
        ctx.stroke();
        ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
      }
      if (bearsOnFooting(c.wall)) {
        // ── CENTRED ON THE CONCRETE ─────────────────────────────────────
        //
        // jb, 20 Nov 2026, on S1: "on 8\" conc wall it will be centered on
        // the 8\" wall (foundation wall) and if insulated interior wall is
        // added, that won't effect the footing. on ICF wall the int won't
        // need exta insulation so the full wall can be used to center the
        // footing". The stock 8" CONC + 2X6 BSMT carried its footing under
        // the middle of all 14"; the slices FOUNDATION shows are the
        // concrete (an ICF shows all of its own, so it centres on the whole).
        const fw = fdn.footingWidthIn / 12;
        const span = sectionConcreteSpan(c);
        const mid = (span.lo + span.hi) / 2;
        const fx = X(mid - fw / 2), fwid = fw * pxPerFt;
        ctx.fillRect(fx, Y(base), fwid, (fdn.footingIn / 12) * pxPerFt);
        ctx.strokeRect(fx, Y(base), fwid, (fdn.footingIn / 12) * pxPerFt);
        // ── THE FOOTING DRAIN TILE (jb, 2 Dec 2026) ──────────────────────
        //
        // The SPECS' 4" perforated tile, "FULL PERIMETER OF FOOTING", lying
        // on the footing's level against its OUTSIDE edge -- the pipe a
        // window well drains down to. Not under a garage's frost wall.
        if (!c.garage) {
          const side = sectionOutsideSign(c);
          if (side) {
            const r = (window.DraftWindowWells ? window.DraftWindowWells.DEFAULTS.tileIn : 4) / 24;
            const cu = mid + side * (fw / 2 + r), cy = base - fdn.footingIn / 12 + r;
            ctx.save();
            ctx.beginPath();
            ctx.arc(X(cu), Y(cy), Math.max(1.5, r * pxPerFt), 0, Math.PI * 2);
            ctx.fillStyle = C.ground; ctx.fill();
            ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.stroke();
            ctx.restore();
            sectionTileSays.push({ u: Number(cu.toFixed(4)), y: Number(cy.toFixed(4)), r: Number(r.toFixed(4)) });
          }
        }
      }
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-step-ponies', JSON.stringify(sectionStepPonies));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-ladders', JSON.stringify(sectionLadders));
    // ── A WINDOW IN THE CONCRETE (jb, 2 Dec 2026) ─────────────────────────
    //
    // The section cut every foundation wall solid, window or no. Where the
    // cut passes through one -- its own, or one run down into this wall
    // from the wall above -- the wall is open between its sill and head and
    // the window unit stands in it, as in a wall above. A piece that runs on
    // past this wall's top draws no head here: the wall above has it.
    const sectionWindowPlates = [];
    let depthBands = new Map();
    try { depthBands = windowDepthBands(env, stack); } catch (e) { depthBands = new Map(); }
    const sectionPlatesBeyond = [];
    fdnCrossings.forEach(c => {
      if (c.garage) return;
      const span = stackWallSpanFt(env, stack, c.wall, {});
      if (!span) return;
      const here = stackedPieces.get(String(c.wall.id)) || [];
      const own = env.fenestrations().find(f => f.wallId === c.wall.id && f.type === 'window'
        && Math.abs(c.alongWall - f.offset) < f.width / 2);
      const piece = own ? (here.find(p => p.own && p.f === own) || {
        sill: windowSillFt(own), head: own.headHeight > 0 ? own.headHeight : 6 + 10 / 12,
        hasSill: true, hasHead: true })
        : here.find(p => !p.own && Math.abs(c.alongWall - p.offset) < p.width / 2);
      if (!piece) return;
      const bot = Math.max(span.floor + piece.sill, fdn.wallBottom + (Number(c.wall.baseHeight) || 0));
      const top = Math.min(span.floor + piece.head, span.top);
      if (top - bot < 0.05) return;
      // As deep as the wall over it (windowDepthBands), on the cut.
      const band = own ? depthBands.get(String(own.id)) : (piece.f ? depthBands.get(String(piece.f.id)) : null);
      let depth = null;
      if (band && band.wallHi - band.wallLo > 1e-6) {
        const scale = c.width / (band.wallHi - band.wallLo), lowU = c.u - c.width / 2;
        const toU = o => (c.sliceSign === -1 ? lowU + (band.wallHi - o) * scale : lowU + (o - band.wallLo) * scale);
        depth = { u0: Math.min(toU(band.lo), toU(band.hi)), u1: Math.max(toU(band.lo), toU(band.hi)) };
      }
      paintSectionWindow(ctx, X, Y, pxPerFt, c.u, c.width, bot, top, piece.hasSill, piece.hasHead, C, INK, ink,
        { wallTop: span.top, wallFoot: fdn.wallBottom + (Number(c.wall.baseHeight) || 0) }, depth);
      // ── A SILL PLATE UNDER THE WINDOW (jb, 12 Dec 2026) ─────────────────
      //
      // "where windows are installed can we show the top of the foundation
      // wall under the window as a 1.5\" sill plate? ... very top of conc
      // under the window"; then "can we show the sill plate all the way
      // across the 8\" (even though it should only be 5.5\" we don't need
      // to see it like that". The window stays where it is: the top 1 1/2"
      // of the concrete under it is drawn as a wood plate the concrete's
      // whole width.
      const wallFoot = fdn.wallBottom + (Number(c.wall.baseHeight) || 0);
      const winPlateFt = WINDOW_SILL_PLATE_THICK_IN / 12;
      if (piece.hasSill && bot - winPlateFt > wallFoot + SAME_POINT_FT) {
        const conc = sectionConcreteSpan(c);
        const pBot = bot - winPlateFt;
        ctx.save();
        ctx.setLineDash([]);
        ctx.fillStyle = C.ground;
        ctx.fillRect(X(conc.lo), Y(bot), (conc.hi - conc.lo) * pxPerFt, winPlateFt * pxPerFt);
        ctx.fillStyle = weight(C.assembly, 0.22);
        ctx.fillRect(X(conc.lo), Y(bot), (conc.hi - conc.lo) * pxPerFt, winPlateFt * pxPerFt);
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        ctx.strokeRect(X(conc.lo), Y(bot), (conc.hi - conc.lo) * pxPerFt, winPlateFt * pxPerFt);
        ctx.restore();
        sectionWindowPlates.push({ wall: String(c.wall.id), lo: Number(conc.lo.toFixed(4)), hi: Number(conc.hi.toFixed(4)),
          bottom: Number(pBot.toFixed(4)), top: Number(bot.toFixed(4)),
          concLo: Number(conc.lo.toFixed(4)), concHi: Number(conc.hi.toFixed(4)) });
      }
      // ── THE PLATE OVER THE RETURN IS SEEN BEYOND (jb, 12 Dec 2026) ────
      //
      // jb, on S3 at the side door: "the 'sill plate' is showing dark, but
      // should be in the background (white with outline like the line
      // below)". An opening that runs on up into the wall above stops here
      // at the concrete's top (the ledge), and the 1 1/2" between that and
      // where the floor bears -- the sill plate, and the lining beside it --
      // was left as the crossing painted it: cut fill. The cut is through
      // the opening, so that strip is the plate beside the opening, past
      // the cut: white, outlined like the frame piece at the foot.
      const plateTop = fdn.wallTop;
      const plateFt = plateTop - top;
      if (!piece.hasHead && top >= span.top - SAME_POINT_FT && plateFt > SAME_POINT_FT && plateFt < 0.5) {
        const lowU = c.u - c.width / 2, highU = c.u + c.width / 2;
        let u0 = lowU, u1 = highU;
        if (depth && depth.u1 - depth.u0 > 0.05) {
          // Only over the return: the unit's own plane runs on up open.
          u0 = depth.u0 - lowU > 0.01 ? lowU : depth.u1;
          u1 = depth.u0 - lowU > 0.01 ? depth.u0 : highU;
        }
        if (u1 - u0 > 0.01) {
          ctx.save();
          ctx.setLineDash([]);
          ctx.fillStyle = C.face; ctx.strokeStyle = INK; ctx.lineWidth = 1;
          ctx.fillRect(X(u0), Y(plateTop), (u1 - u0) * pxPerFt, plateFt * pxPerFt);
          ctx.strokeRect(X(u0), Y(plateTop), (u1 - u0) * pxPerFt, plateFt * pxPerFt);
          ctx.restore();
          sectionPlatesBeyond.push({ wall: String(c.wall.id), u0: Number(u0.toFixed(4)), u1: Number(u1.toFixed(4)),
            lo: Number(top.toFixed(4)), hi: Number(plateTop.toFixed(4)),
            px: [X(u0), Y(plateTop), (u1 - u0) * pxPerFt, plateFt * pxPerFt].map(n => Number(n.toFixed(1))) });
        }
      }
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-window-sill-plates', JSON.stringify(sectionWindowPlates));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-plates-beyond', JSON.stringify(sectionPlatesBeyond));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-drain-tile', JSON.stringify(sectionTileSays));
    // ── THE SLAB STOPS AT THE INSIDE FACE ────────────────────────────────
    //
    // Movie, 14 Oct, reading S2 of the two-storey detached garage: "the slab
    // should stop on the inside of the garage wall (it overlaps now)". Both
    // spans below were measured to the wall LINE -- the crossing's centre on
    // a frost wall, the outline (which is the outer face) on a grade beam --
    // so the slab was drawn straight through the concrete it is poured
    // against, half a wall at each end on one and a whole wall on the other.
    //
    // ONE INSET FOR BOTH, taken off the wall the cut actually crossed rather
    // than from a wall-type lookup: `c.width` is the thickness this section
    // is already drawing that wall at, so the slab cannot stop anywhere but
    // against the face on the sheet. The crossing has to be AT that end --
    // within half a wall of it -- or it is the other side of the garage and
    // the end is left alone, which is what keeps a cut that clips a single
    // grade-beam leg (audit C5) drawing its slab to the outline at the far
    // end.
    //
    // THE DOOR BUCKS ARE UNAFFECTED: `withBucks` inside paintGarageFloor
    // still reaches the span back OUT to any buck the cut passes, because
    // there the slab really does pour over the beam and fill the void.
    const insideFace = (cs, lo, hi) => {
      const endFace = (u, sign) => {
        const near = cs.filter(c => Math.abs(c.u - u) <= c.width).sort(
          (a, b) => Math.abs(a.u - u) - Math.abs(b.u - u))[0];
        // THE CONCRETE's inside face, not the lining's (jb, 20 Nov 2026).
        if (!near) return u;
        const span = sectionConcreteSpan(near);
        return sign > 0 ? span.hi : span.lo;
      };
      return { lo: Math.max(lo, endFace(lo, 1)), hi: Math.min(hi, endFace(hi, -1)) };
    };
    // The house slab spans the HOUSE's bearing walls. A frost-wall garage
    // bears too, but its slab is its own, higher and sloped, so its
    // crossings are kept out of the house span and drawn below.
    const bearingCrossings = fdnCrossings.filter(c => bearsOnFooting(c.wall) && !c.garage);
    // The house slab, by the same rule as the floors above: its own polygon
    // where there is one, the bearing crossings where there is not. The
    // garage slab is a separate polygon, already flagged, and stays out.
    const slabPolys = env.floors().filter(floor => floor.levelId === 1
      && !floor.garage && (floor.view || 'plan') === 'foundation'
      && (floor.points || []).length >= 3);
    const fdnRuns = slabPolys.length ? floorRuns(cut, axis, slabPolys) : [];
    const fdnSpans = fdnRuns.length ? fdnRuns
      : (bearingCrossings.length
        ? [{ min: Math.min(...bearingCrossings.map(c => c.u)), max: Math.max(...bearingCrossings.map(c => c.u)) }]
        : []);
    // ── AND THE HOUSE SLAB IS POURED TO THE INSIDE FACE TOO ──────────────
    //
    // jb, 14 Nov, on S1 through a basement: "make the conc floor slab in the
    // basement get poured to the INSIDE edge of the foundation wall". The
    // slab polygon is the foundation outline, which is the wall's OUTER
    // face, so the band ran the whole way through the concrete it is poured
    // against (and half a wall past the centre on the crossings fallback).
    // The garage slabs below already stop at the inside face (Movie, 14 Oct);
    // this is the same `insideFace`, asked of the house's own walls. A run
    // end with no house wall within a wall's width of it -- a cut that
    // clips the slab past the last wall -- is left where it was.
    const houseFdnCrossings = fdnCrossings.filter(c => !c.garage);
    fdnSpans.forEach(span0 => {
      const face = insideFace(houseFdnCrossings, span0.min, span0.max);
      const fdnSpan = { min: face.lo, max: face.hi };
      if (fdnSpan.max - fdnSpan.min <= 1) return;
      ctx.fillStyle = weight(C.concrete, 0.35);
      ctx.strokeStyle = INK; ctx.lineWidth = 1;
      const x = X(fdnSpan.min), wid = (fdnSpan.max - fdnSpan.min) * pxPerFt;
      ctx.fillRect(x, Y(fdn.slabTop), wid, (fdn.slabIn / 12) * pxPerFt);
      ctx.strokeRect(x, Y(fdn.slabTop), wid, (fdn.slabIn / 12) * pxPerFt);
    });
    // ── RIGID INSULATION (jb, 22 Dec 2026; RIGID_KINDS above) ────────────
    {
      const recs = typeof env.rigidInsulation === 'function' ? rigidInsulationRecords(env.rigidInsulation()) : [];
      // NOTHING TO DRAW, NOTHING WRITTEN: a section paints inside a frame
      // budget (model-html-cut-views.spec.js), and a canvas attribute set on
      // every repaint is DOM work the drawing never asked for.
      // A HARNESS'S STAND-IN CANVAS may have setAttribute alone, or nothing.
      const cv = ctx.canvas && typeof ctx.canvas.setAttribute === 'function' ? ctx.canvas : null;
      const said0 = cv && typeof cv.getAttribute === 'function' ? cv.getAttribute('data-section-rigid') : undefined;
      if (!recs.length) {
        if (cv && said0 != null && typeof cv.removeAttribute === 'function') cv.removeAttribute('data-section-rigid');
      }
      else {
      const held = opts && opts.heldRigid != null ? String(opts.heldRigid) : null;
      const plates = opts && Array.isArray(opts.rigidPlates) ? opts.rigidPlates : null;
      const said = [];
      const ground = C.ground;
      recs.forEach(r => {
        const t = r.layerIn / 12, hot = held === r.kind;
        const pieces = [], stones = [];
        if (r.kind === 'underslab') {
          const topE = fdn.slabTop - fdn.slabIn / 12;
          fdnSpans.forEach(span0 => {
            const face = insideFace(houseFdnCrossings, span0.min, span0.max);
            // TO THE FOOTING'S INSIDE EDGE, NOT OVER IT (jb, 22 Dec 2026:
            // "it should only go to the edge of the footing (not over)"):
            // the boards lie on the fill between the footings, and the slab
            // edge bears on the footing past them. The footing is centred on
            // the concrete, so its inside edge is half its width in from the
            // wall's middle -- where that is further in than the wall face.
            const footEdge = (u, sign) => {
              const near = houseFdnCrossings.filter(c => Math.abs(c.u - u) <= c.width + 0.5).sort(
                (x, y) => Math.abs(x.u - u) - Math.abs(y.u - u))[0];
              if (!near || !bearsOnFooting(near.wall)) return null;
              const sp = sectionConcreteSpan(near), mid = (sp.lo + sp.hi) / 2;
              return mid + sign * (fdn.footingWidthIn / 12) / 2;
            };
            const fLo = footEdge(face.lo, 1), fHi = footEdge(face.hi, -1);
            const edgeLo = fLo != null ? Math.max(face.lo, fLo) : face.lo;
            const edgeHi = fHi != null ? Math.min(face.hi, fHi) : face.hi;
            // THE 4'-0" GAP is still measured from the WALL's inside face, as
            // jb set it out; the boards never come nearer than the footing.
            const gap = r.gapFt > 0 ? r.gapFt : 0;
            const lo = Math.max(edgeLo, face.lo + gap), hi = Math.min(edgeHi, face.hi - gap);
            if (hi - lo <= 0.05) return;
            const box = (u0, u1, a, b) => [{ u: u0, e: a }, { u: u1, e: a }, { u: u1, e: b }, { u: u0, e: b }];
            // THE STRIP, measured as the gap is: 4 ft in from the inside face
            // of each wall the cut crosses, wherever along the house it is
            // taken. A cut near an end wall is over board the whole way in
            // fact, but drawn so it reads as a slab insulated right across --
            // the section says what is typical, the plan's dotted line where.
            let runs = [[lo, hi]];
            if (r.stripFt > 0) {
              const inLo = face.lo + r.stripFt, inHi = face.hi - r.stripFt;
              if (inHi - inLo > 0.05) runs = [[lo, inLo], [inHi, hi]].filter(([p, q]) => q - p > 0.05);
              // ONE BED OF STONE from the slab down to 4" under the boards,
              // which are drawn over it: no line where the strip stops (jb,
              // 28 Dec 2026: "the crushed stone hatch should be clean
              // without that line").
              stones.push(box(lo, hi, topE, topE - r.layers * t - RIGID_STONE_IN / 12));
            }
            runs.forEach(([u0, u1]) => {
              for (let i = 0; i < r.layers; i += 1) pieces.push(box(u0, u1, topE - i * t, topE - (i + 1) * t));
            });
          });
        } else {
          rigidSites.forEach(site => {
            const side = sectionOutsideSign(site.c);
            if (!side) return;
            const span = sectionConcreteSpan(site.c);
            if (r.kind === 'wall') {
              const face = side < 0 ? span.lo : span.hi;
              if (!(site.top - site.base > 0.05)) return;
              for (let i = 0; i < r.layers; i += 1) {
                const a = face + side * i * t, b = face + side * (i + 1) * t;
                pieces.push([{ u: a, e: site.top }, { u: b, e: site.top }, { u: b, e: site.base }, { u: a, e: site.base }]);
              }
            } else {
              // THE WING: from the footing's outside edge (the footing is
              // centred on the concrete), past the wall's own boards if any.
              const fw = fdn.footingWidthIn / 12, mid = (span.lo + span.hi) / 2;
              const x0 = mid + side * fw / 2, x1 = x0 + side * r.reachFt;
              const fall = r.slopeInPerFt * r.reachFt / 12;
              for (let i = 0; i < r.layers; i += 1) {
                const a0 = site.base - i * t, b0 = site.base - (i + 1) * t;
                pieces.push([{ u: x0, e: a0 }, { u: x1, e: a0 - fall }, { u: x1, e: b0 - fall }, { u: x0, e: b0 }]);
              }
            }
          });
        }
        stones.forEach(q => {
          paintSlabStone(ctx, q, X, Y, pxPerFt, INK, ground);
          said.push({ kind: 'stone', q: q.map(p => ({ u: Number(p.u.toFixed(4)), e: Number(p.e.toFixed(4)) })) });
        });
        pieces.forEach(q => {
          paintRigidPiece(ctx, q, X, Y, INK, ground, hot, (opts && opts.selectColor) || '#2f6fd6');
          const xs = q.map(p => X(p.u)), ys = q.map(p => Y(p.e));
          const box = { kind: r.kind, x: Math.min(...xs), y: Math.min(...ys),
            w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
          if (plates) plates.push(box);
          said.push({ kind: r.kind, q: q.map(p => ({ u: Number(p.u.toFixed(4)), e: Number(p.e.toFixed(4)) })) });
        });
      });
      if (cv) {
        const told = JSON.stringify(said);
        if (said0 !== told) cv.setAttribute('data-section-rigid', told);
      }
      }
    }
    // ── THE GARAGE FLOOR ALONG THE CUT ──────────────────────────────────
    //
    // A slab of one thickness whose TOP is measured down from the top of the
    // concrete -- so it FALLS toward the door, and on a cut that runs into the
    // garage it is a wedge rather than a band. Both floor passes below drew it
    // with a `fillRect` off a single level, and the level they used is the fall
    // at 32 ft in: right at one station, and out by up to 4" everywhere else.
    // The note at garageFloorAt has Movie's correction and the table.
    //
    // AND IT FILLS THE BUCK. *"the slab will always 'pour over the 1ft door
    // buck and fil in the extra space"* -- so across a door the underside drops
    // to the bottom of the void and the slab is locally as deep as it takes. At
    // the overhead door that comes out exact rather than close: 8" of fall plus
    // a 4" slab IS the foot of buck, which is the *"4" slab filling the 4" gap
    // between door and door buck"* he described from the other end.
    //
    // A POLYGON WALKED OUT AND BACK rather than two edges computed apart, so
    // the top and the underside cannot disagree about where the floor is.
    const floorTopPts = (garage, lo, hi) => {
      const F = u => garageFloorAt(env, fdn, garage, ptAtU(u));
      // SOLVED, NOT SAMPLED. The fall is linear in how far in you are and flat
      // outside both ends of that run -- level with the pour past
      // GARAGE_SLAB_FLAT_AT_FT, and held at the door's own drop outside the
      // door, where the buck is. So the top edge has at most two corners, both
      // at a known DEPTH, and depth is affine along the cut: interpolate for
      // the station and keep it if it lands in the span.
      //
      // A sampled edge cannot do this. It rounds a corner off to its step --
      // right at the door, which is the one place a drafter reads this floor.
      const D = u => garageDepthFt(env, garage, ptAtU(u));
      const d0 = D(lo), d1 = D(hi);
      const stations = [lo, hi];
      [0, GARAGE_SLAB_FLAT_AT_FT].forEach(d => {
        if (Math.abs(d1 - d0) < SAME_POINT_FT) return;
        const u = lo + (hi - lo) * ((d - d0) / (d1 - d0));
        if (u > lo + SAME_POINT_FT && u < hi - SAME_POINT_FT) stations.push(u);
      });
      stations.sort((a, b) => a - b);
      return stations.map(u => ({ u, e: F(u) }));
    };
    // The underside: one slab thickness under the fall, dropping to the bottom
    // of the void wherever the cut passes a door. Cut at every buck edge that
    // falls inside the span, and the two elevations at a shared edge are the
    // vertical face of the step.
    const floorUnderPts = (garage, lo, hi) => {
      const U = u => garageFloorAt(env, fdn, garage, ptAtU(u)) - GARAGE_SLAB_THICKNESS_IN / 12;
      const stops = [lo, hi];
      bucks.forEach(b => [b.lo, b.hi].forEach(u => {
        if (u > lo + SAME_POINT_FT && u < hi - SAME_POINT_FT) stops.push(u);
      }));
      stops.sort((a, b) => a - b);
      const out = [];
      for (let i = 0; i < stops.length - 1; i += 1) {
        const a = stops[i], b = stops[i + 1];
        const buck = buckAt((a + b) / 2);
        const ea = buck ? buck.floor : U(a);
        const eb = buck ? buck.floor : U(b);
        const last = out[out.length - 1];
        if (!last || Math.abs(last.u - a) > SAME_POINT_FT || Math.abs(last.e - ea) > SAME_POINT_FT) {
          out.push({ u: a, e: ea });
        }
        out.push({ u: b, e: eb });
      }
      return out;
    };
    // THE BUCK IS OUTBOARD OF THE GARAGE BODY, formed in the top of the beam
    // whose outer face IS the outline, so the span the floor is asked for does
    // not reach it. The slab does, so the span grows to the void it fills.
    const withBucks = (lo, hi) => bucks.reduce((sp, b) => ({
      lo: Math.max(uMin, Math.min(sp.lo, b.lo)),
      hi: Math.min(uMax, Math.max(sp.hi, b.hi)),
    }), { lo, hi });
    const paintGarageFloor = (garage, lo0, hi0) => {
      const { lo, hi } = withBucks(lo0, hi0);
      const tops = floorTopPts(garage, lo, hi);
      const unders = floorUnderPts(garage, lo, hi);
      ctx.fillStyle = weight(C.concrete, 0.35);
      ctx.strokeStyle = INK; ctx.lineWidth = 1;
      ctx.beginPath();
      tops.forEach((q, i) => (i ? ctx.lineTo(X(q.u), Y(q.e)) : ctx.moveTo(X(q.u), Y(q.e))));
      unders.slice().reverse().forEach(q => ctx.lineTo(X(q.u), Y(q.e)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return { lo, hi };
    };
    // A frost-wall garage's slab, between the garage's own bearing walls.
    const frostGarages = [...new Set(fdnCrossings
      .filter(c => c.garage && bearsOnFooting(c.wall) && env.garageFoundation(c.garage) === 'frostwall')
      .map(c => c.garage))];
    frostGarages.forEach(garage => {
      const cs = fdnCrossings.filter(c => c.garage === garage);
      const us = cs.map(c => c.u);
      if (us.length < 2 || Math.max(...us) - Math.min(...us) <= 1) return;
      const face = insideFace(cs, Math.min(...us), Math.max(...us));
      paintGarageFloor(garage, face.lo, face.hi);
    });

    // ── A THICKENED EDGE IS THE FLOOR AND THE FOUNDATION IN ONE POUR ────
    //
    // jb, 4 Dec 2026, on S1/S2 of a detached THICKENED EDGE garage: "looks
    // like the FLOOR is confused with the slab". The frost-wall and grade-
    // beam passes above each paint their slab, and nothing painted this
    // one: a thickened edge has no foundation walls, so it has no crossing
    // to find, and the walls stood on the slab top over nothing at all.
    //
    // The pour itself, off its own polygon: level top (no fall), 4" in the
    // field, 1'-0" deep at the perimeter for a foot in, then a 45° taper back
    // up to the field (SPEC-garage-foundations.md; PROJECT's detail draws the
    // same outline). An end the cut clipped is cut square at the field.
    const thickSays = [];
    env.floors()
      .filter(floor => (floor.view || 'plan') === 'foundation'
        && floor.garage && floor.thickenedEdge && (floor.points || []).length >= 3)
      .forEach(slab => {
        const top = fdn.grade + GARAGE_SLAB_ABOVE_GRADE_IN / 12;
        const edgeFt = GARAGE_EDGE_DEPTH_IN / 12;
        const fieldFt = GARAGE_SLAB_THICKNESS_IN / 12;
        const taper = edgeFt - fieldFt;
        floorRuns(cut, axis, [slab]).forEach(run => {
          const lo = Math.max(run.min, uMin), hi = Math.min(run.max, uMax);
          if (hi - lo < 0.5) return;
          const loEdge = run.min >= uMin - SAME_POINT_FT;
          const hiEdge = run.max <= uMax + SAME_POINT_FT;
          // Both edges and their tapers must fit; a sliver narrower than two
          // edges is all edge.
          const room = (hi - lo) / 2;
          const reach = Math.min(edgeFt + taper, room);
          const flat = Math.min(edgeFt, room);
          const under = [];
          if (loEdge) {
            under.push({ u: lo, e: top - edgeFt }, { u: lo + flat, e: top - edgeFt });
            under.push({ u: lo + reach, e: top - edgeFt + (reach - flat) });
          } else under.push({ u: lo, e: top - fieldFt });
          if (hiEdge) {
            under.push({ u: hi - reach, e: top - edgeFt + (reach - flat) });
            under.push({ u: hi - flat, e: top - edgeFt }, { u: hi, e: top - edgeFt });
          } else under.push({ u: hi, e: top - fieldFt });
          const pts = [{ u: lo, e: top }, { u: hi, e: top }, ...under.reverse()];
          ctx.fillStyle = weight(C.concrete, 0.5);
          ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
          ctx.beginPath();
          pts.forEach((q, i) => (i ? ctx.lineTo(X(q.u), Y(q.e)) : ctx.moveTo(X(q.u), Y(q.e))));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // On gravel: the fill line under the field, as under a grade beam's
          // slab, between the tapers.
          const gLo = loEdge ? lo + reach : lo, gHi = hiEdge ? hi - reach : hi;
          if (gHi - gLo > 0.5) {
            ctx.fillStyle = ink(0.45);
            for (let g = gLo + 0.25; g < gHi - 0.25; g += 0.75) {
              const j = (((g * 7.3) % 1) + 1) % 1;   // a cut can run at negative u
              ctx.beginPath();
              ctx.arc(X(g + j * 0.3), Y(top - fieldFt - 0.12 - j * 0.3), 1.1, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          thickSays.push({ lo: Number(lo.toFixed(4)), hi: Number(hi.toFixed(4)),
            top: Number(top.toFixed(4)), edge: Number((top - edgeFt).toFixed(4)),
            field: Number((top - fieldFt).toFixed(4)), loEdge, hiEdge });
        });
      });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-thickened-edge', JSON.stringify(thickSays));

    // Hung grade beams carry a slab poured over the plate on graded fill:
    // the 4" garage slab, its under-slab line dashed, gravel dotted below —
    // section detail only, elevations keep just the buried outline.
    const beamCrossings = fdnCrossings.filter(c => !bearsOnFooting(c.wall));
    if (beamCrossings.length) {
      // The slab spans its GARAGE, not the pair of legs the cut happened to
      // clip (audit C5): a cut through a single grade-beam leg used to draw
      // no slab at all, leaving the band above it standing over nothing.
      // Project the garage's own outline onto the cut axis and clip that to
      // the cut; fall back to the crossings when the body is unknown.
      const garage = beamCrossings.map(c => c.garage).find(Boolean);
      const outlineUs = garage
        ? garage.points.map(pt => pt.x * axis.x + pt.z * axis.z)
        : [];
      const lo0 = outlineUs.length
        ? Math.max(uMin, Math.min(...outlineUs))
        : Math.min(...beamCrossings.map(c => c.u));
      const hi0 = outlineUs.length
        ? Math.min(uMax, Math.max(...outlineUs))
        : Math.max(...beamCrossings.map(c => c.u));
      // AND IT STOPS AT THE BEAM'S INSIDE FACE (Movie, 14 Oct) -- see
      // insideFace above. On this path `lo0`/`hi0` are the outline, which is
      // the OUTER face, so the whole beam was inside the slab rather than
      // half of it.
      const { lo, hi } = insideFace(beamCrossings, lo0, hi0);
      if (hi - lo > 1) {
        // ONE DATUM. The stored wall is the fallback for a crossing whose
        // body is unknown, and it answers by the same rule -- the beam's top
        // of concrete less the fall at that point -- rather than a second
        // arrangement. It cannot slope, having no body to measure the fall
        // from, so it answers the level it always did.
        const under = (u) => (garage
          ? garageFloorAt(env, fdn, garage, ptAtU(u))
          : fdn.wallBottom + Math.max(...beamCrossings.map(c => c.wall.topHeight)))
          - GARAGE_SLAB_THICKNESS_IN / 12;
        const span = garage ? paintGarageFloor(garage, lo, hi) : (() => {
          const top = fdn.wallBottom + Math.max(...beamCrossings.map(c => c.wall.topHeight))
            - GARAGE_SLAB_THICKNESS_IN / 12;
          ctx.fillStyle = weight(C.concrete, 0.35);
          ctx.strokeStyle = INK; ctx.lineWidth = 1;
          ctx.fillRect(X(lo), Y(top), (hi - lo) * pxPerFt, (GARAGE_SLAB_THICKNESS_IN / 12) * pxPerFt);
          ctx.strokeRect(X(lo), Y(top), (hi - lo) * pxPerFt, (GARAGE_SLAB_THICKNESS_IN / 12) * pxPerFt);
          return { lo, hi };
        })();
        // THE GRAVEL HANGS OFF THE SLAB, NOT OFF THE PLATE. It was measured
        // down from the sill plate top, which worked only while the slab was
        // drawn a slab ABOVE that plate. With the floor below that plate the
        // "under-slab" line would have been struck INSIDE the slab. Same
        // detail, same offsets, hung off the one thing it describes the
        // underside of -- and now following it down, because the graded fill
        // under a sloping slab slopes with it.
        //
        // THE FILL LINE IGNORES THE BUCKS. What is under a buck is the beam it
        // was formed out of, not fill, so the line that describes the top of
        // the gravel runs past a door at the slab's own thickness.
        ctx.strokeStyle = ink(0.5); ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(X(span.lo), Y(under(span.lo) - 0.5));
        ctx.lineTo(X(span.hi), Y(under(span.hi) - 0.5));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = ink(0.45);
        for (let g = span.lo + 0.5; g < span.hi - 0.25; g += 0.75) {
          const j = (g * 7.3) % 1;   // deterministic jitter, no flicker on redraw
          ctx.beginPath();
          ctx.arc(X(g + j * 0.3), Y(under(g) - 0.1 - j * 0.32), 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Grade, heavy, running off the sheet on both sides of the building.
    if (crossings.length) {
      const uLo = Math.min(...crossings.map(c => c.u - c.width / 2));
      const uHi = Math.max(...crossings.map(c => c.u + c.width / 2));
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(marginL - 18, Y(fdn.grade)); ctx.lineTo(X(uLo), Y(fdn.grade));
      ctx.moveTo(X(uHi), Y(fdn.grade)); ctx.lineTo(w - marginR, Y(fdn.grade));
      ctx.stroke();
    }
    // THE WINDOW WELLS THE LINE CUTS (jb, 2 Dec 2026), over the grade line
    // they are dug through.
    const wellCovers = drawSectionWindowWells(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, INK) || [];

    // Floor levels: assembly band, then the crossed walls standing on it.
    stack.floors.forEach(level => {
      // ONE BAND PER RUN. A U-shaped storey wears two, with the courtyard
      // between them left as the open air it is.
      const runs = levelRuns(level.id);
      (runs.length ? runs : fdnSpans).forEach(span => {
        // ── A STRIP UNDER A WALL IS STILL FLOOR (jb, 26 Nov 2026) ────────
        //
        // jb, on S2 through the stair: "the section is missing the 2nd floor
        // floor between main and 2nd floor beside stairs/ext wall". A stair
        // widened to the wall side opens the upper floor up to the wall's
        // inside face, so what is left of the deck past the hole is the
        // strip the wall stands on -- 5 1/2" under a 2x6 -- and a half-foot
        // floor was thrown away as a sliver. Only true slivers go now.
        if (span.max - span.min <= 0.1) return;
        ctx.fillStyle = weight(C.assembly, 0.15);
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        const x = X(span.min), wid = (span.max - span.min) * pxPerFt;
        const depth = (level.floorTop - level.floorBottom) * pxPerFt;
        ctx.fillRect(x, Y(level.floorTop), wid, depth);
        ctx.strokeRect(x, Y(level.floorTop), wid, depth);
        ctx.fillStyle = ink(0.55);
        ctx.font = `600 ${textPx(9)}px 'Barlow Condensed', system-ui, sans-serif`;
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        // THE BAND SAYS WHAT THE JOIST IS, and until 14 Oct it said TJI
        // whatever it was. Movie, reading a detached garage's S1: "you
        // marked it TJI (only the 11 7/8") are Engineered TJI. the OWJ are
        // 19.25" or bigger". The word was typed into the string while the
        // level's own joistType sat in the assembly beside the depth this
        // line already reads -- so a garage deck, which level-assembly.js
        // has defaulted to `owj` since 28 Sep for the reason a garage has no
        // interior walls to land on, drew 19 1/4" under the one word that
        // cannot describe it.
        //
        // READ FROM JOIST_TYPES rather than switched on here, so the four
        // labels are said in one place and a fifth kind needs no edit in
        // this file. The fallback is the old string, which is what a stack
        // record from before this carried the field would want.
        const joist = (window.DraftLevelAssembly?.JOIST_TYPES || [])
          .find(type => type.id === level.joistType);
        // THE LONGEST THAT FITS IN ITS OWN BOX, as on a deck: the strip
        // beside a stairwell is a few inches wide and its words otherwise
        // run out over the wall and the stair.
        const word = joist?.label || 'TJI';
        const said = [
          `${formatInchesOnly(level.joistDepthIn)} ${word} + ${formatInchesOnly(level.sheathingIn)} SHTG`,
          `${formatInchesOnly(level.joistDepthIn)} ${word}`, word,
        ].find(text => ctx.measureText(text).width <= wid - 8);
        if (said) ctx.fillText(said, x + 4, Y((level.floorTop + level.floorBottom) / 2));
      });
      // ── EACH DECK ON THIS STOREY, ITS OWN BAND (jb, 20 Nov 2026) ─────────
      //
      // jb, on S1, where the deck had run on as part of the house's 14" TJI
      // floor: "put a line at the ext wall to seperate the floors". The deck
      // is its own floor, so it is its own box -- 2x10 + 3/4" sheathing,
      // its top the deck's drop under this storey's floor -- and the box's
      // end is the line at the wall.
      sectionDecks.filter(deck => Number(deck.levelId) === Number(level.id)).forEach(deck => {
        const spec = geo().deckSpec(deck);
        const top = level.floorTop - spec.dropFt;
        const holes = typeof env.floorOpenings === 'function'
          ? (env.floorOpenings(deck.id) || []).filter(hole => (hole.points || []).length >= 3) : [];
        // THE WHOLE DECK, NOT WHERE THE LINE HAPPENS TO STOP (jb, 2 Dec
        // 2026, TIMBER S1 and S3: "the deck at the back for section doesn't
        // show the deck all the way"). A cut drawn across the house often
        // ends a foot or two out over the deck, and the band stopped there
        // while the deck's railing, its stair and its piers -- drawn as seen,
        // not clipped at the line's end -- ran on out to the deck's edge. So
        // a deck the line reaches is read along the line carried on past
        // both ends, and every run of it that the drawn line touches is
        // drawn whole. A deck the line never reaches stays off.
        const runs = deckRuns(cut, axis, deck);
        const holeRuns = holes.length ? floorRuns(longCut(cut, deck.points), axis, holes) : [];
        (holes.length ? subtractRuns(runs, holeRuns) : runs).forEach(span => {
          if (span.max - span.min <= 0.1) return;
          const x = X(span.min), wid = (span.max - span.min) * pxPerFt;
          const tall = spec.thickFt * pxPerFt;
          ctx.fillStyle = C.ground;
          ctx.fillRect(x, Y(top), wid, tall);
          // THE PLAN'S DECK HATCH, NOT THE FLOOR'S WASH (jb, 12 Dec 2026:
          // "can you make the deck fill on the sections match the fill from
          // the plan"). The house floor band keeps its grey-blue wash; the
          // deck band is paper with the plan's own faint 45 degree hatch
          // (render-2d deckHatch2D, 1 ft apart), so a deck reads apart from
          // a floor. A page without render-2d keeps the old wash.
          const hatch = window.DraftRender2D && window.DraftRender2D.deckHatch2D;
          if (hatch) {
            ctx.beginPath();
            ctx.rect(x, Y(top), wid, tall);
            hatch(ctx, { minX: x, maxX: x + wid, minY: Y(top), maxY: Y(top) + tall }, pxPerFt, INK);
          } else {
            ctx.fillStyle = weight(C.assembly, 0.15);
            ctx.fillRect(x, Y(top), wid, tall);
          }
          ctx.strokeStyle = INK; ctx.lineWidth = 1;
          ctx.strokeRect(x, Y(top), wid, tall);
          ctx.fillStyle = ink(0.55);
          ctx.font = `600 ${textPx(9)}px 'Barlow Condensed', system-ui, sans-serif`;
          ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          // THE LONGEST THAT FITS IN ITS OWN BOX: a deck is often a few feet
          // across, and its words run over into the house's band otherwise.
          const said = [
            `DECK ${formatInchesOnly(spec.joistIn)} ${spec.joistLabel} + ${formatInchesOnly(spec.sheathingIn)} SHTG`,
            `DECK ${spec.joistLabel} + ${formatInchesOnly(spec.sheathingIn)}`,
            `DECK ${spec.joistLabel}`, 'DECK',
          ].find(text => ctx.measureText(text).width <= wid - 8);
          if (said) ctx.fillText(said, x + 4, Y(top - spec.thickFt / 2));
          sectionDeckSays.push({ id: deck.id || null, lo: Number(span.min.toFixed(3)), hi: Number(span.max.toFixed(3)),
            top: Number(top.toFixed(4)), bottom: Number((top - spec.thickFt).toFixed(4)) });
        });
      });
      // THE FLOORING (Movie, 23 Oct): where the cut passes a room whose tag
      // lays a finish, a line 3/8" above the sheathing and 1/8" thick --
      // "so hard to see on the section", which is the point. The two
      // numbers are drawing-format's; a page without it draws no finish.
      const FMT = window.DraftDrawingFormat;
      const finished = typeof env.roomTags === 'function' && FMT
        ? env.roomTags().filter(tag => Number(tag.levelId) === Number(level.id)
          && tag.flooring && tag.flooring.type && (tag.points || []).length >= 3)
        : [];
      if (finished.length) {
        const lift = FMT.ROOM_FLOORING_LIFT_IN / 12, thick = FMT.ROOM_FLOORING_THICK_IN / 12;
        ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineWidth = 0.5;
        floorRuns(cut, axis, finished).forEach(span => {
          if (span.max - span.min <= 0.1) return;
          const x = X(span.min), wid = (span.max - span.min) * pxPerFt;
          const top = Y(level.floorTop + lift + thick);
          ctx.fillRect(x, top, wid, Math.max(1, thick * pxPerFt));
        });
      }
      crossings.filter(c => c.wall.levelId === level.id && (c.wall.view || 'plan') === 'plan')
        .forEach(c => {
          // A thickened edge garage's walls stand on its slab (garageLevel).
          let own = garageLevel(env, stack, level, c.garage);
          const gableTop = gableTopOf(c, own);
          // A WALL TYPED TALLER THAN ITS STOREY is cut at its own top (jb,
          // 27 Dec 2026), where the elevation and the 3D already stand it
          // (ownTop): only ever up, and not one a storey above stands on.
          const typedTop = level.floorTop + (Number(c.wall.topHeight) || 0);
          const storeyOn = crossings.some(d => (d.wall.view || 'plan') === 'plan' && Number(d.wall.levelId) > Number(c.wall.levelId)
            && Math.min(c.u + c.width / 2, d.u + d.width / 2) - Math.max(c.u - c.width / 2, d.u - d.width / 2) > SAME_POINT_FT);
          const overFt = gableTop == null && !c.garage && !storeyOn && typedTop - own.wallTop > 1 / 192 ? typedTop - own.wallTop : 0;
          if (overFt) own = { ...own, wallTop: typedTop };
          if (gableTop != null) sectionGableSays.push({ id: c.wall.id, u: Number(c.u.toFixed(3)), top: Number(gableTop.toFixed(4)), plate: Number(own.wallTop.toFixed(4)),
            lo: Number((c.u - c.width / 2).toFixed(4)), hi: Number((c.u + c.width / 2).toFixed(4)) });
          // A TALL WALL STANDING ON THE WALL BELOW (jb, 12 Dec 2026, TIMBER
          // S3: "take out the dark line at 2nd floor where the 'tall wall'
          // goes through the floor"): where its foot, down through the floor
          // package, lands on the top of a cut wall of the storey below in
          // the same line, the two read as one wall -- no joint across it.
          const tallFoot = !c.garage && Number.isFinite(own.floorBottom) && tallWallAt(env, c.wall, c.alongWall)
            ? Math.min(own.floorTop, own.floorBottom) : null;
          const jointBelow = tallFoot == null ? null : crossings
            .filter(d => d !== c && d.wall.levelId !== c.wall.levelId && (d.wall.view || 'plan') === 'plan' && !d.garage)
            .map(d => {
              const below = stack.floors.find(l => l.id === d.wall.levelId);
              if (!below || Math.abs(below.wallTop - tallFoot) > SAME_POINT_FT) return null;
              const lo = Math.max(c.u - c.width / 2, d.u - d.width / 2), hi = Math.min(c.u + c.width / 2, d.u + d.width / 2);
              return hi - lo > SAME_POINT_FT ? { lo, hi, foot: tallFoot, id: d.wall.id } : null;
            })
            .filter(Boolean)
            .sort((a, b) => (b.hi - b.lo) - (a.hi - a.lo))[0] || null;
          if (jointBelow) tallJointSays.push({ id: c.wall.id, below: jointBelow.id, e: Number(tallFoot.toFixed(4)),
            lo: Number(jointBelow.lo.toFixed(4)), hi: Number(jointBelow.hi.toFixed(4)) });
          drawSectionWall(env, ctx, X, Y, pxPerFt, c, own, { ...(opts || {}), stackedPieces, gableTop, stackedSays, jointBelow }, C, fdn);
          // THE TOP PLATE ON AN ICF WALL (jb, 27 Dec 2026), one or two 2x's
          // flat on the blocks where the trusses land: no wall of a storey
          // above standing on it, and not one climbing to its gable.
          const plated = gableTop == null && !c.garage && /^icf/.test(c.wall.wallType || '') && env.topPlates && !storeyOn;
          if (plated) {
            const plateFt = window.DraftLevelAssembly.TOP_PLATE_IN / 12, storeyPlates = env.topPlates(c.wall.levelId);
            // Typed up by one plate over whole blocks, it is wearing the second.
            const count = Math.abs((overFt * 12) % 18 - 1.5) < 1 / 16 ? 2 : storeyPlates;
            topPlateSays.push({ id: c.wall.id, count, top: Number(own.wallTop.toFixed(4)) });
            // Closer than its own lines, it would only be a smudge.
            if (plateFt * pxPerFt >= 1.5) {
              const x = X(c.u - c.width / 2), wid = c.width * pxPerFt, tall = plateFt * pxPerFt;
              ctx.save();
              ctx.setLineDash([]);
              ctx.fillStyle = C.face; ctx.strokeStyle = INK; ctx.lineWidth = 1;
              for (let n = 0; n < count; n += 1) {
                ctx.fillRect(x, Y(own.wallTop - n * plateFt), wid, tall);
                ctx.strokeRect(x, Y(own.wallTop - n * plateFt), wid, tall);
              }
              ctx.restore();
            }
          }
        });
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-stacked-windows', JSON.stringify(stackedSays));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-tall-wall-joints', JSON.stringify(tallJointSays));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-top-plates', JSON.stringify(topPlateSays));

    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-decks', JSON.stringify(sectionDeckSays));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-gable-walls', JSON.stringify(sectionGableSays));

    // THE STAIRS THE CUT PASSES THROUGH, with their rails (Movie, 7 Oct: "i
    // will need them to also display on the SECTIONS when i make cuts" --
    // "it should show the full stairs with the rails").
    // WHAT THE CUT SLICES HIDES WHAT LIES BEYOND IT (jb, 22 Nov 2026): every
    // floor band and every wall the cut passes through, as boxes in section
    // feet, so a flight seen past the cut is not painted over them.
    // The box a crossed wall hides what is beyond it with.
    const crossingSolid = c => {
      const isFdn = (c.wall.view || 'plan') === 'foundation';
      const level = isFdn ? null : stack.floors.find(l => l.id === c.wall.levelId);
      if (!isFdn && !level) return null;
      return {
        lo: c.u - c.width / 2, hi: c.u + c.width / 2,
        // A garage wall goes on down past the floor line to the concrete
        // it bears on (drawSectionWall), and hides what is beyond it there
        // too -- or the walls seen beyond paint over its foot (jb, 4 Dec).
        // A TALL WALL goes on down through its floor package the same way
        // (jb, 11 Dec 2026, TIMBER S2 beside the stair: the back deck seen
        // beyond painted over the wall's foot and left a gap "where the
        // 'floor' would be located").
        bottom: isFdn ? fdn.wallBottom + (Number(c.wall.baseHeight) || 0)
          : (c.garage ? Math.min(level.floorTop, garageBearing(env, fdn, c.garage))
            : tallWallAt(env, c.wall, c.alongWall) && Number.isFinite(level.floorBottom)
              ? Math.min(level.floorTop, level.floorBottom) : level.floorTop),
        top: isFdn ? fdn.wallBottom + (Number(c.wall.topHeight) || 0) : garageLevel(env, stack, level, c.garage).wallTop,
      };
    };
    const cutSolids = [
      ...stack.floors.flatMap(level => levelRuns(level.id)
        .map(span => ({ lo: span.min, hi: span.max, bottom: level.floorBottom, top: level.floorTop }))),
      ...crossings.map(crossingSolid).filter(Boolean),
      // A thickened edge's pour, cut through.
      ...thickSays.map(t => ({ lo: t.lo, hi: t.hi, bottom: t.edge, top: t.top })),
    ];
    if (ctx.canvas && ctx.canvas.setAttribute) {
      ctx.canvas.setAttribute('data-section-tall-wall-feet', JSON.stringify(crossings
        .filter(c => (c.wall.view || 'plan') !== 'foundation' && !c.garage && tallWallAt(env, c.wall, c.alongWall))
        .map(c => {
          const level = stack.floors.find(l => l.id === c.wall.levelId);
          const box = crossingSolid(c);
          return { id: c.wall.id, u: Number(c.u.toFixed(3)), floorBottom: level ? Number(level.floorBottom.toFixed(4)) : null,
            hides: box ? Number(box.bottom.toFixed(4)) : null };
        })));
    }
    // THE WALLS SEEN BEYOND (jb, 2 Dec 2026), farthest of all: everything
    // else seen past the cut stands in front of them or in them.
    drawSectionWallsBeyond(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, cutSolids, crossings, fdn);
    // AND THE DECKS AND ROOFS WHOLLY PAST IT (jb, 2 Dec 2026).
    drawSectionDecksBeyond(env, ctx, cut, axis, stack, X, Y, C, cutSolids, sectionDecks,
      new Set(sectionDeckSays.map(d => d.id)));
    // AND A FOUNDATION STUB STICKING OUT PAST THE HOUSE (jb, 3 Dec 2026),
    // over the decks behind it: what of it is out of the ground whole, what
    // the ground and a window well hide dotted. The cut footings hide it too.
    const cutFootings = fdnCrossings.filter(c => bearsOnFooting(c.wall)).map(c => {
      const sp = sectionConcreteSpan(c), mid = (sp.lo + sp.hi) / 2, fw = fdn.footingWidthIn / 12;
      const base = fdn.wallBottom + (Number(c.wall.baseHeight) || 0);
      return { lo: mid - fw / 2, hi: mid + fw / 2, bottom: base - fdn.footingIn / 12, top: base };
    });
    drawSectionStubFoundations(env, ctx, cut, axis, stack, X, Y, C, [...cutSolids, ...cutFootings, ...wellCovers],
      crossings, sectionDecks);
    // Under the roof the line cuts is its attic, closed by the cut: a roof
    // seen beyond shows only above the cut roof's own line.
    // Each attic is clipped away as its own outline (the cut roof's profile
    // over its plate): cut into 3" boxes it made the open-box subtraction
    // hundreds of boxes and the section blew its frame budget.
    // AT A GABLE END THE ATTIC STOPS AT THE GABLE WALL (jb, 3 Dec 2026,
    // TIMBER S4: "whats this gap here" -- "bottom of fascia maybe?"). Out
    // past the wall there is only the rake overhang, the roof's own top
    // chord deep, and open air under it; the attic once ran out to the rake
    // board and down to the plate, and hid the foot of the front entry
    // roof's 18" fascia, seen beyond, for the last 6" before the wall.
    const ROOF_UNDER_FT = ROOF_CHORD_IN / 12;
    const attics = roofChords.map(chord => {
      const prof = chord.profile.map(p => ({ u: p.u, y: p.rise }));
      if (prof.length < 2) return null;
      const base = chord.elev - 0.05;
      const first = prof[0], last = prof[prof.length - 1];
      const near = (g, end) => (end < 0
        ? g.lo > first.u - SAME_POINT_FT && g.lo < first.u + 2.5
        : g.hi < last.u + SAME_POINT_FT && g.hi > last.u - 2.5);
      const lg = sectionGableSays.find(g => near(g, -1)), rg = sectionGableSays.find(g => near(g, 1));
      const tail = rg && rg.hi < last.u - SAME_POINT_FT
        ? [{ u: last.u, y: last.y - ROOF_UNDER_FT }, { u: rg.hi, y: last.y - ROOF_UNDER_FT }, { u: rg.hi, y: base }]
        : [{ u: last.u, y: base }];
      const head = lg && lg.lo > first.u + SAME_POINT_FT
        ? [{ u: lg.lo, y: base }, { u: lg.lo, y: first.y - ROOF_UNDER_FT }, { u: first.u, y: first.y - ROOF_UNDER_FT }]
        : [{ u: first.u, y: base }];
      return [...prof, ...tail, ...head];
    }).filter(Boolean);
    drawSectionRoofsBeyond(env, ctx, cut, axis, stack, X, Y, C, cutSolids, attics);
    // A DOOR SEEN BEYOND, under the stairs and everything nearer.
    drawSectionDoorsBeyond(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, cutSolids);
    // THE PONY WALLS SEEN BEYOND (jb, 2 Dec 2026), before the stairs so a
    // flight in front of one is drawn over it; the ones the line cuts hide
    // a flight beyond them.
    cutSolids.push(...drawSectionPonyWalls(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, INK, ink, cutSolids, 'beyond'));
    // A BEAM OR POST SEEN BEYOND A STAIR, before the stair (jb, 14 Dec 2026,
    // TIMBER S4: "the beam and column look like they are in front of the
    // stairs, it should be behind"): the flight's paper fill hides it.
    const framingSaid = { posts: [], beams: [] };
    drawSectionFraming(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, INK, ink, cutSolids, { pass: 'behindStairs', said: framingSaid });
    const stairPlates = drawSectionStairs(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, ptAtU, cutSolids);
    // A STAIR PICKED ON THE VIEW (jb, 13 Dec 2026): its boxes go back to the
    // page for a press to find, and the held one is tinted over.
    if (opts && Array.isArray(opts.stairPlates)) opts.stairPlates.push(...stairPlates);
    paintStairPicked(ctx, stairPlates, opts && opts.selectedStair != null ? String(opts.selectedStair) : null, opts && opts.selectColor);
    // AND THE DECK STAIRS, cut or seen beyond (jb, 30 Nov 2026).
    drawSectionDeckStairs(env, ctx, cut, axis, stack, X, Y, C, INK, cutSolids);
    // AND THE DECK SKIRTS, cut or seen beyond (jb, 2 Dec 2026).
    const skirtBoxes = drawSectionDeckSkirts(env, ctx, cut, axis, stack, X, Y, C, INK, cutSolids);
    // AND THE BATH FIXTURES BEYOND THE CUT (Movie, 9 Oct: "redraw all").
    drawSectionFixtures(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, cutSolids);
    // AND THE POSTS ON PILES, cut or seen beyond (jb, 25 Nov 2026: a
    // drive-under roof on posts, its pile caps shown "from under grade to
    // where the wood starts").
    drawSectionPosts(env, ctx, cut, axis, stack, X, Y, C, INK, ink, yBottom, skirtBoxes);
    // AND THE RAILINGS, cut or seen beyond (jb, 30 Nov 2026).
    drawSectionRailings(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, INK, ink, cutSolids);
    // AND THE PONY WALLS THE LINE CUTS, as a cut wall.
    drawSectionPonyWalls(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, INK, ink, [], 'cut');
    // AND EVERY OTHER POST AND THE BEAMS THEY CARRY (jb, 26 Nov 2026: "we
    // should show the columns on the sections").
    drawSectionFraming(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, INK, ink, cutSolids, { pass: 'front', said: framingSaid });
    // THE HEADROOM OVER EACH FLIGHT THE CUT SLICES (jb, 14 Dec 2026).
    paintStairHeadroom(env, ctx, sectionStairHeadroom(env, stack, cut, axis, cutSolids, stairPlates.headroom, framingSaid.pieces),
      X, Y, C, opts, pxPerFt);

    // Roof profile over everything: the sampled top chord plus fascia drops.
    const lit = roofSamples.filter(s => s.elev != null);
    if (lit.length > 1) {
      ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      ctx.beginPath();
      let pen = null;
      // Each drop is the board's outer face; its inner face and foot are
      // drawn after, a 3/4" board standing inward off the roof's edge.
      const boards = [];
      // The board under a break is the board of the roof whose edge it is:
      // the envelope's break points are a profile's own ends, so the chord
      // that owns the point names the fascia.
      const fasciaAt = s => roofChords.find(c => c.profile.some(p =>
        Math.abs(p.u - s.u) < SAME_POINT_FT && Math.abs(p.rise - s.elev) < SAME_POINT_FT))?.fascia
        ?? ROOF_FASCIA_IN / 12;
      roofSamples.forEach(s => {
        if (s.elev == null) {
          // A BREAK. Usually an eave: the fascia drops and the pen lifts. A
          // roof running in UNDER a higher eave (`noDrop`) has no fascia there
          // -- it just stops behind the other one.
          if (pen && !s.noDrop) {
            ctx.lineTo(X(pen.u), Y(pen.elev - fasciaAt(pen)));
            boards.push({ u: pen.u, top: pen.elev, drop: fasciaAt(pen), side: -1 });
          }
          pen = null;
          return;
        }
        if (!pen) {
          if (s.resume) ctx.moveTo(X(s.u), Y(s.elev));  // carries on under a higher eave
          else {
            ctx.moveTo(X(s.u), Y(s.elev - fasciaAt(s)));   // fascia drop at the edge
            ctx.lineTo(X(s.u), Y(s.elev));
            boards.push({ u: s.u, top: s.elev, drop: fasciaAt(s), side: 1 });
          }
        } else ctx.lineTo(X(s.u), Y(s.elev));
        pen = s;
      });
      if (pen) {
        ctx.lineTo(X(pen.u), Y(pen.elev - fasciaAt(pen)));
        boards.push({ u: pen.u, top: pen.elev, drop: fasciaAt(pen), side: -1 });
      }
      const boardFt = FASCIA_BOARD_THICK_IN / 12;
      boards.forEach(b => {
        const inner = b.u + b.side * boardFt;
        ctx.moveTo(X(b.u), Y(b.top - b.drop));
        ctx.lineTo(X(inner), Y(b.top - b.drop));
        ctx.lineTo(X(inner), Y(b.top));
      });
      ctx.stroke();
      if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-fascia-boards', JSON.stringify(boards.map(b => ({
        u: Number(b.u.toFixed(4)), inner: Number((b.u + b.side * boardFt).toFixed(4)),
        top: Number(b.top.toFixed(4)), foot: Number((b.top - b.drop).toFixed(4)) }))));
      // The truss in section, chords only -- the settled ruling (Movie,
      // 17 Sep 2026, on the PROJECT detail: "lock that in !!"), drawn with
      // the same joints here. The plate line doubles as soffit and ceiling;
      // a 3 1/2" bottom chord band sits over it between the heels; the top
      // chord's underside follows the slope 3 1/2" perpendicular below the
      // surface and opens across each heel's width, so the side chord piece
      // at the wall face connects straight into the top chord -- no line
      // across the joint. The truss's internal webs are the truss designer's
      // part and are deliberately never drawn.
      const chordFt = ROOF_CHORD_IN / 12;
      // THE TRAYS AND VAULTS the cut crosses (jb, 29 Nov 2026: "FLAT, TRAYS,
      // VAULTS"), as the ceiling's offset off the plate along the cut
      // (geometry-2d.js ceilingProfile). A raised tray or a vault lifts the
      // bottom chord with it -- a tray built into the trusses, a scissor
      // truss; a dropped band hangs under the chord, framed down, its
      // underside and its two sides drawn below the plate line.
      const ceilingList = typeof env.ceilings === 'function' ? env.ceilings() : [];
      const ceilingAlong = (u0, u1) => {
        if (!ceilingList.length || !(u1 - u0 > SAME_POINT_FT)) return [];
        return geo().ceilingProfile(ceilingList, ptAtU(u0), ptAtU(u1))
          .map(p => ({ u: u0 + (u1 - u0) * p.t, off: p.off }));
      };
      const pathAlong = (prof, lift) => prof.forEach((p, i) => {
        if (i === 0) ctx.moveTo(X(p.u), Y(lift(p)));
        else ctx.lineTo(X(p.u), Y(lift(p)));
      });
      ctx.strokeStyle = ink(0.6); ctx.lineWidth = 1;
      const gableStrips = [], chordTops = [], heelNodes = [], traySides = [];
      ctx.beginPath();
      roofChords.forEach(chord => {
        const prof = chord.profile;
        // An end is an EAVE when the surface lands on the fascia top there;
        // the bearing wall stands the overhang inside it, and the heel's two
        // faces rise from the plate and the bottom chord to the underside.
        const eaveTop = chord.elev + ROOF_FASCIA_IN / 12 + (chord.shift || 0);
        const eaveAt = pt => Math.abs(pt.rise - eaveTop) < 0.05;
        const first = prof[0], last = prof[prof.length - 1];
        const span = last.u - first.u;
        // A whole roof raised over a wall with no overhang (jb, 28 Nov 2026)
        // stands its heel on the wall face too: without it the band and the
        // raised fascia left the truss end open.
        const overLo = chord.overLo ?? chord.overhang, overHi = chord.overHi ?? chord.overhang;
        const heelAt = over => (over > 0.05 || (chord.shift || 0) > 0.01) && span > overLo + overHi + 2 * chordFt;
        const leftEave = heelAt(overLo) && eaveAt(first);
        const rightEave = heelAt(overHi) && eaveAt(last);
        // THE SOFFIT rides up with a raised heel (jb, 29 Nov 2026: "the
        // soffit should raise (only should be 5.5" down from top of eave
        // fascia"): across the overhang it hangs at the fascia's foot, as the
        // 3D soffit does, and meets the heel face at the wall. Never below
        // the plate: an unraised roof keeps its plate line as soffit.
        const soffitElev = Math.max(chord.elev, eaveTop - (chord.fascia ?? ROOF_FASCIA_IN / 12));
        const lifted = soffitElev - chord.elev > 0.01;
        const plateLo = leftEave && lifted && overLo > 0.05 ? first.u + overLo : chord.u0;
        const plateHi = rightEave && lifted && overHi > 0.05 ? last.u - overHi : chord.u1;
        if (plateLo > chord.u0) {
          ctx.moveTo(X(chord.u0), Y(soffitElev));
          ctx.lineTo(X(plateLo), Y(soffitElev));
        }
        if (plateHi < chord.u1) {
          ctx.moveTo(X(plateHi), Y(soffitElev));
          ctx.lineTo(X(chord.u1), Y(soffitElev));
        }
        const ceiling = ceilingAlong(plateLo, plateHi);
        if (ceiling.length) {
          pathAlong(ceiling, p => chord.elev + Math.max(0, p.off));
          // The dropped band: its underside and sides, where the ceiling is
          // under the plate.
          for (let i = 1; i < ceiling.length; i++) {
            const a = ceiling[i - 1], b = ceiling[i];
            if (a.off >= -1e-9 && b.off >= -1e-9) continue;
            ctx.moveTo(X(a.u), Y(chord.elev + Math.min(0, a.off)));
            ctx.lineTo(X(b.u), Y(chord.elev + Math.min(0, b.off)));
          }
        } else {
          ctx.moveTo(X(plateLo), Y(chord.elev));
          ctx.lineTo(X(plateHi), Y(chord.elev));
        }
        const underAt = u => {
          for (let i = 1; i < prof.length; i++) {
            if (u <= prof[i].u + SAME_POINT_FT) {
              const a = prof[i - 1], b = prof[i];
              const m = b.u - a.u > SAME_POINT_FT ? (b.rise - a.rise) / (b.u - a.u) : 0;
              return a.rise + (u - a.u) * m - chordFt * Math.hypot(1, m);
            }
          }
          return last.rise - chordFt;
        };
        // Crisp verticals: a 1px translucent line astride a pixel boundary
        // antialiases into two half-strength columns that read as concrete
        // gray, so each heel face snaps onto a pixel centre.
        const crisp = px => Math.round(px) + 0.5;
        const heelFace = (u, footY) => {
          const px = crisp(X(u));
          ctx.moveTo(px, Y(footY));
          ctx.lineTo(px, Y(underAt(u)));
        };
        // THE HEEL'S TOP IS A NODE (jb, 12 Dec 2026: "i drew a line in for
        // where the heel should be measured from the top of the wall to the
        // underside of roof sheating. can we place a 'node' at the location
        // where the lines intersect"). The wall's outside face carried up
        // plumb meets the roof's surface line -- the top of the top chord,
        // which is the underside of the sheathing -- and nothing is drawn
        // through that point (the heel face stops at the chord's underside),
        // so the snap had no corner to catch there. Handed out as a snap
        // node (`opts.snapNodes`, in the view's feet), not drawn.
        const slopeHyp = u => {
          for (let i = 1; i < prof.length; i++) {
            if (u <= prof[i].u + SAME_POINT_FT) {
              const a = prof[i - 1], b = prof[i];
              return Math.hypot(1, b.u - a.u > SAME_POINT_FT ? (b.rise - a.rise) / (b.u - a.u) : 0);
            }
          }
          return 1;
        };
        const surfaceAt = u => underAt(u) + chordFt * slopeHyp(u);
        const heelNode = u => {
          const e = surfaceAt(u);
          if (!Number.isFinite(e)) return;
          heelNodes.push({ u: Number(u.toFixed(4)), e: Number(e.toFixed(4)), plate: Number(chord.elev.toFixed(4)) });
        };
        const gaps = [];
        if (leftEave) {
          const wallU = first.u + overLo;
          heelNode(wallU);
          gaps.push([wallU, wallU + chordFt]);
          heelFace(wallU, chord.elev);
          heelFace(wallU + chordFt, chord.elev + chordFt);
        }
        if (rightEave) {
          const wallU = last.u - overHi;
          heelNode(wallU);
          gaps.push([wallU - chordFt, wallU]);
          heelFace(wallU, chord.elev);
          heelFace(wallU - chordFt, chord.elev + chordFt);
        }
        // AT A GABLE END the wall the cut slices climbs to the roof
        // (gableTopOf), so the bottom chord's upper line stops at the wall's
        // inside face rather than running on through it and out across the
        // rake (jb, 3 Dec 2026, TIMBER S4: "gable wall i made a mark for an
        // extra horizontal line we should cut"). And the strip between the
        // wall's outside face and the rake board -- the underside of the rake
        // overhang, seen beyond as it runs down to the eave -- takes a light
        // tone (jb: "the background of the gable wall lets make it a little
        // darker but not too darks since it s background"), down to the
        // soffit, where the far eave's fascia is seen beyond it.
        const gableAt = (end, reach) => sectionGableSays.find(g => (end < 0
          ? g.lo > first.u - SAME_POINT_FT && g.lo < first.u + reach + 1.5
          : g.hi < last.u + SAME_POINT_FT && g.hi > last.u - reach - 1.5));
        const leftGable = leftEave ? null : gableAt(-1, overLo);
        const rightGable = rightEave ? null : gableAt(1, overHi);
        const boardIn = FASCIA_BOARD_THICK_IN / 12;
        if (leftGable && leftGable.lo - (first.u + boardIn) > SAME_POINT_FT) {
          gableStrips.push({ u0: first.u + boardIn, u1: leftGable.lo, bottom: soffitElev, top: underAt(first.u) });
        }
        if (rightGable && (last.u - boardIn) - rightGable.hi > SAME_POINT_FT) {
          gableStrips.push({ u0: rightGable.hi, u1: last.u - boardIn, bottom: soffitElev, top: underAt(last.u) });
        }
        // The bottom chord's upper line stops against the heels.
        const bcLo = leftEave ? first.u + overLo + chordFt : leftGable ? Math.max(first.u, leftGable.hi) : first.u;
        const bcHi = rightEave ? last.u - overHi - chordFt : rightGable ? Math.min(last.u, rightGable.lo) : last.u;
        if (bcHi > bcLo) chordTops.push({ lo: Number(bcLo.toFixed(4)), hi: Number(bcHi.toFixed(4)) });
        if (bcHi > bcLo) {
          // Over a raised tray or a vault the chord's upper line rises with
          // its underside.
          // A RAISED TRAY'S SIDES READ AS FRAMING (jb, 14 Dec 2026: "on the
          // edges the 2x4 or 2x6 width gap on the sides should match the top
          // gap ... so it will look like framing (kindof for illustrative
          // purposes)"). The upper line's plumb step stands out from the
          // ceiling's own step by the chord width, away from the tray, so the
          // lid's band turns down each side the same width and runs into the
          // chord band at the plate -- one band wrapping the tray.
          const raw = ceilingAlong(bcLo, bcHi);
          const upper = framedSides(raw, chordFt, bcLo, bcHi);
          for (let i = 1; i < raw.length; i++) {
            const lift = Math.max(0, raw[i].off) - Math.max(0, raw[i - 1].off);
            if (Math.abs(raw[i].u - raw[i - 1].u) > 1e-6 || Math.abs(lift) < 1e-6) continue;
            traySides.push({ inner: Number(raw[i].u.toFixed(4)), outer: Number(upper[i].u.toFixed(4)), rise: Number(lift.toFixed(4)) });
          }
          if (upper.length) pathAlong(upper, p => chord.elev + chordFt + Math.max(0, p.off));
          else {
            ctx.moveTo(X(bcLo), Y(chord.elev + chordFt));
            ctx.lineTo(X(bcHi), Y(chord.elev + chordFt));
          }
        }
        // The top chord's underside, segment by segment, open over the heels.
        for (let i = 1; i < prof.length; i++) {
          const a = prof[i - 1], b = prof[i];
          if (b.u - a.u < SAME_POINT_FT) continue;
          const m = (b.rise - a.rise) / (b.u - a.u);
          const drop = chordFt * Math.hypot(1, m);
          let spans = [[a.u, b.u]];
          gaps.forEach(([g0, g1]) => {
            spans = spans.flatMap(([s0, s1]) => {
              const parts = [];
              if (s0 < g0) parts.push([s0, Math.min(s1, g0)]);
              if (s1 > g1) parts.push([Math.max(s0, g1), s1]);
              return parts;
            });
          });
          const eAt = u => a.rise + (u - a.u) * m - drop;
          spans.forEach(([s0, s1]) => {
            if (s1 - s0 < SAME_POINT_FT) return;
            ctx.moveTo(X(s0), Y(eAt(s0)));
            ctx.lineTo(X(s1), Y(eAt(s1)));
          });
        }
      });
      ctx.stroke();
      ctx.fillStyle = ink(0.06);
      gableStrips.forEach(g => {
        if (!(g.top - g.bottom > SAME_POINT_FT)) return;
        ctx.fillRect(X(g.u0), Y(g.top), X(g.u1) - X(g.u0), Y(g.bottom) - Y(g.top));
      });
      if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-gable-strips', JSON.stringify(gableStrips.map(g => ({
        u0: Number(g.u0.toFixed(4)), u1: Number(g.u1.toFixed(4)), bottom: Number(g.bottom.toFixed(4)), top: Number(g.top.toFixed(4)) }))));
      if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-chord-tops', JSON.stringify(chordTops));
      if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-heel-nodes', JSON.stringify(heelNodes));
      if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-tray-sides', JSON.stringify(traySides));
      if (opts && Array.isArray(opts.snapNodes)) heelNodes.forEach(n => opts.snapNodes.push({ u: n.u, e: n.e }));
    }
    // THE PARAPETS THE LINE CUTS (jb, 2 Jan 2027): the wall carried on up
    // past the roof, over the roof's edge, its plate under the cap flashing.
    const parapetCuts = [];
    roofs.forEach(roof => (geo().roofParapets ? geo().roofParapets(roof) : []).forEach(p => {
      const d = { x: cut.endPt.x - cut.startPt.x, z: cut.endPt.z - cut.startPt.z };
      const side = q => (q.x - cut.startPt.x) * d.z - (q.z - cut.startPt.z) * d.x;
      const hits = [];
      p.quad.forEach((q, k) => {
        const r = p.quad[(k + 1) % 4], sq = side(q), sr = side(r);
        if ((sq > 0) === (sr > 0)) return;
        const t = sq / (sq - sr);
        hits.push((q.x + (r.x - q.x) * t) * axis.x + (q.z + (r.z - q.z) * t) * axis.z);
      });
      if (hits.length < 2) return;
      const lo = Math.max(uMin, Math.min(...hits)), hi = Math.min(uMax, Math.max(...hits));
      if (hi - lo < 0.02) return;
      const eave = roofEaveElev(roof, stack, env);
      parapetCuts.push({ id: String(roof.id), edge: p.index, lo, hi, foot: roofBaseElev(roof, stack, env), top: eave + p.top });
    }));
    if (parapetCuts.length) {
      const cap = geo().PARAPET_CAP_IN / 12, lip = 0.75 / 12, plate = 1.5 / 12;
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeStyle = INK;
      parapetCuts.forEach(p => {
        const box = (lo, hi, lowY, highY) => {
          ctx.fillRect(X(lo), Y(highY), X(hi) - X(lo), Y(lowY) - Y(highY));
          ctx.strokeRect(X(lo), Y(highY), X(hi) - X(lo), Y(lowY) - Y(highY));
        };
        ctx.fillStyle = C.ground; ctx.lineWidth = 1.5;
        box(p.lo, p.hi, p.foot, p.top);
        ctx.lineWidth = 1;
        if (plate * pxPerFt >= 1.5) box(p.lo, p.hi, p.top - plate, p.top);
        // The flashing: over the top and down each face.
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(X(p.lo - lip), Y(p.top - cap)); ctx.lineTo(X(p.lo - lip), Y(p.top + lip));
        ctx.lineTo(X(p.hi + lip), Y(p.top + lip)); ctx.lineTo(X(p.hi + lip), Y(p.top - cap));
        ctx.stroke();
      });
      ctx.restore();
    }
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-parapets', JSON.stringify(parapetCuts.map(p => ({
      ...p, lo: Number(p.lo.toFixed(4)), hi: Number(p.hi.toFixed(4)), foot: Number(p.foot.toFixed(4)), top: Number(p.top.toFixed(4)) }))));
    if (hologramPass(opts)) return;
    paintElevationPhotos(ctx, cut, { x0, y0, pxPerFt, uMin, yTop }, opts, true);
    paintElevationMarks(env, ctx, cut, X, Y, pxPerFt, C, opts,
      { x0, y0, pxPerFt, uMin, yTop });
  }

  // ── FIXTURES IN A SECTION ─────────────────────────────────────────────
  //
  // What a section looking into a room sees of its fixtures: each one beyond
  // the cut, in Movie's own elevation (fixture-profiles.js), drawn the way it
  // faces the viewer --
  //   facing the cut       its FRONT (bowl-on, the vanity's doors, the apron)
  //   turned a quarter     its SIDE, the wall it backs onto on the side it is
  //   facing away          nothing: it is behind its own wall
  // -- and only where no wall stands between it and the cut, so a section
  // through the bedroom does not show the toilet through the partition.
  //
  // A fixture the cut runs through draws the same weight as one beyond it
  // (Movie, 9 Oct: "sounds good with your recommendation"); a cut fill can
  // come later. Pages without fixture-profiles.js and fixture-geometry.js
  // draw none.
  const FIXTURE_FRONT_COS = Math.SQRT1_2;

  // Facing the cut or turned a quarter. FACING AWAY HAS NO CASE OF ITS OWN:
  // a fixture that faces away has its host wall between it and the cut, and
  // the sight test below hides it -- a rule here would never be the one that
  // decided anything.
  function sectionFixtureView(out, dir) {
    const facing = out.x * dir.x + out.z * dir.z;
    return Math.abs(facing) >= FIXTURE_FRONT_COS ? 'front' : 'side';
  }

  // Does a wall cross the line of sight from `pt` back to the cut?
  // A wall counts from 1/8" in front of the point on (jb, 2 Dec 2026,
  // TIMBER S4: "the refrig is showing through this section" -- the fridge
  // stood an inch behind the centre of a partition, and the old slack, a
  // fiftieth of the whole sight line, was 2" at 8 ft and let it through).
  const SIGHT_SLACK_FT = 1 / 96;
  function sightBlocked(pt, depth, dir, walls) {
    const end = { x: pt.x + dir.x * depth, z: pt.z + dir.z * depth };
    return walls.some(wall => {
      const a = wall.start, b = wall.end;
      const d1x = end.x - pt.x, d1z = end.z - pt.z, d2x = b.x - a.x, d2z = b.z - a.z;
      const den = d1x * d2z - d1z * d2x;
      if (Math.abs(den) < 1e-9) return false;
      const t = ((a.x - pt.x) * d2z - (a.z - pt.z) * d2x) / den;
      const v = ((a.x - pt.x) * d1z - (a.z - pt.z) * d1x) / den;
      return t * depth > SIGHT_SLACK_FT && t < 1 && v >= 0 && v <= 1;
    });
  }

  // sightBlocked, except that a wall crossed inside one of its own doorways
  // does not block: the line of sight goes through the opening.
  function sightBlockedPastDoorways(pt, depth, dir, walls, doorsOn) {
    const end = { x: pt.x + dir.x * depth, z: pt.z + dir.z * depth };
    return walls.some(wall => {
      const a = wall.start, b = wall.end;
      const d1x = end.x - pt.x, d1z = end.z - pt.z, d2x = b.x - a.x, d2z = b.z - a.z;
      const den = d1x * d2z - d1z * d2x;
      if (Math.abs(den) < 1e-9) return false;
      const t = ((a.x - pt.x) * d2z - (a.z - pt.z) * d2x) / den;
      const v = ((a.x - pt.x) * d1z - (a.z - pt.z) * d1x) / den;
      if (!(t > 0.02 && t < 1 && v >= 0 && v <= 1)) return false;
      const along = v * Math.hypot(d2x, d2z);
      return !(doorsOn.get(wall.id) || []).some(o => Math.abs(along - o.offset) < o.width / 2);
    });
  }

  // ── WHAT A NEARER WALL HIDES OF A THING BEYOND (jb, 2 Dec 2026) ───────
  //
  // TIMBER S4: "the island is showing through the walls in the section".
  // One sight line from a fixture's middle said all of it showed or none
  // did, so an island half behind the stairwell partition was drawn whole.
  // NOW THE THING IS LOOKED AT EVERY 2" ACROSS ITS WIDTH, from its nearest
  // face back to the cut, and only the stretches no wall stands in front of
  // are drawn. `blocked(pt, depth)` is the sight test to use.
  const SEEN_STEP_FT = 2 / 12;
  function seenSpans(cut, axis, dir, uLo, uHi, depth, blocked) {
    const u0 = cut.startPt.x * axis.x + cut.startPt.z * axis.z;
    const at = u => ({ x: cut.startPt.x + axis.x * (u - u0) - dir.x * depth, z: cut.startPt.z + axis.z * (u - u0) - dir.z * depth });
    const hidden = u => blocked(at(u), depth);
    const n = Math.max(3, Math.ceil((uHi - uLo) / SEEN_STEP_FT));
    const step = (uHi - uLo) / n;
    const mids = Array.from({ length: n }, (_, i) => uLo + (i + 0.5) * step);
    const shut = mids.map(hidden);
    // WHERE A WALL'S END FALLS BETWEEN TWO LOOKS, the edge is found to a
    // hundredth of an inch, not left on the 2" grid (jb, 3 Dec 2026, TIMBER
    // S4: "the island top counter two tiny lines poking past into the 'stair
    // landing room'" -- the counter ran up to 2" past the partition's end).
    const edge = (a, b, aShut) => {
      for (let k = 0; k < 14; k += 1) {
        const m = (a + b) / 2;
        if (hidden(m) === aShut) a = m; else b = m;
      }
      return (a + b) / 2;
    };
    const spans = [];
    let open = null;
    for (let i = 0; i < n; i += 1) {
      if (shut[i]) continue;
      if (open == null) open = i === 0 ? uLo : edge(mids[i - 1], mids[i], true);
      if (i === n - 1 || shut[i + 1]) {
        spans.push({ lo: open, hi: i === n - 1 ? uHi : edge(mids[i], mids[i + 1], false) });
        open = null;
      }
    }
    return spans;
  }
  // The open boxes left between everything the cut slices, in section feet:
  // what lies beyond is drawn only inside them.
  function openPastCut(cutSolids) {
    let open = [{ lo: -1e6, hi: 1e6, bottom: -1e6, top: 1e6 }];
    cutSolids.forEach(box => {
      open = open.flatMap(r => {
        if (box.hi <= r.lo || box.lo >= r.hi || box.top <= r.bottom || box.bottom >= r.top) return [r];
        const out = [];
        if (box.lo > r.lo) out.push({ ...r, hi: box.lo });
        if (box.hi < r.hi) out.push({ ...r, lo: box.hi });
        const lo = Math.max(r.lo, box.lo), hi = Math.min(r.hi, box.hi);
        if (box.bottom > r.bottom) out.push({ lo, hi, bottom: r.bottom, top: box.bottom });
        if (box.top < r.top) out.push({ lo, hi, bottom: box.top, top: r.top });
        return out;
      });
    });
    return open;
  }
  // Clip to the seen stretches inside the open boxes (one path of
  // rectangles, none overlapping). False when nothing is left to draw.
  function clipSeen(ctx, X, Y, spans, open, bottom = -1e6, top = 1e6) {
    let any = false;
    ctx.beginPath();
    spans.forEach(s => open.forEach(r => {
      const lo = Math.max(s.lo, r.lo), hi = Math.min(s.hi, r.hi);
      const b = Math.max(r.bottom, bottom), t = Math.min(r.top, top);
      if (!(hi - lo > 1e-6) || !(t - b > 1e-6)) return;
      const xa = Math.max(-1e5, Math.min(X(lo), X(hi))), xb = Math.min(1e5, Math.max(X(lo), X(hi)));
      const ya = Math.max(-1e5, Math.min(Y(t), Y(b))), yb = Math.min(1e5, Math.max(Y(t), Y(b)));
      if (!(xb - xa > 0.01) || !(yb - ya > 0.01)) return;
      ctx.rect(xa, ya, xb - xa, yb - ya);
      any = true;
    }));
    if (any) ctx.clip();
    return any;
  }

  // ── RAILINGS, STOOD UP (jb, 30 Nov 2026) ──────────────────────────────
  //
  // "BUILD command - RAILING": a deck's guard, a stairwell's, a stair's
  // handrail. railings.js lays each run out -- posts, the two rails, the
  // balusters -- once it is told what the run stands on: the deck's top (a
  // step under its storey's floor, geometry-2d deckSpec) where it is over a
  // deck, the storey's floor elsewhere, and beside a stair the line through
  // its nosings (the flight laid out from the section's own rise, as
  // drawSectionStairs lays it). Absolute feet, the datum every face here is
  // drawn in. A page without railings.js draws none.
  const railHalfThickFt = w => {
    const WT = window.DraftWallTypes;
    let inches = 5.5;
    try { inches = Number(WT && WT.wallTypeOf && WT.wallTypeOf(w) && WT.wallTypeOf(w).totalIn) || 5.5; } catch (e) { inches = 5.5; }
    return inches / 24;
  };
  // EVERY FLIGHT'S NOSING LINE, once, filed under both floors it joins --
  // `own` on the floor the flight goes DOWN from, plain on the floor it lands
  // on. The railings and the pony walls (jb, 2 Dec 2026) read the same lines,
  // so a handrail and the pony wall beside it never disagree.
  function stairNosingLinesBy(env, stack) {
    const RL = window.DraftRailings, SG = window.DraftStairGeometry;
    const linesBy = new Map();
    if (!RL || !stack) return linesBy;
    const levelOf = id => stack.floors.find(l => Number(l.id) === Number(id)) || null;
    const belowOf = top => stack.floors
      .filter(l => l.floorTop < top.floorTop - 0.5)
      .reduce((hi, l) => (!hi || l.floorTop > hi.floorTop ? l : hi), null);
    const file = (id, lines) => { if (!linesBy.has(id)) linesBy.set(id, []); linesBy.get(id).push(...lines); };
    if (SG && typeof env.stairs === 'function') {
      (env.stairs() || []).filter(st => st && st.start && st.end && (st.view || 'plan') === 'plan' && st.widthFt > 0)
        .forEach(stair => {
          const top = levelOf(stair.levelId);
          if (!top) return;
          const below = belowOf(top);
          const bottomFt = below ? below.floorTop : stack.foundation.slabTop;
          if (!Number.isFinite(bottomFt)) return;
          // The drafter's own riser count, as the plan lays it.
          const layout = SG.stairCurrentLayout(stair, { floors: [], riseFtFor: () => ({ riseFt: top.floorTop - bottomFt }) });
          if (!(layout.riseFt > 0.5)) return;
          const lines = RL.nosingLines(SG.stairPlanParts(stair, layout), {
            topFt: top.floorTop, bottomFt, riserFt: layout.riserIn / 12, treadFt: layout.treadRunIn / 12,
            layout, landings: true });
          // ON THE FLOOR IT LEAVES a guard along the flight is the well's,
          // level over that floor; only a handrail follows the nosings there.
          // On the floor it comes up to, a guard along it follows them too.
          file(Number(top.id), lines.map(line => ({ ...line, own: true })));
          file(below ? Number(below.id) : 1, lines);
        });
    }
    // A DECK STAIR's: a guard drawn down its side follows its nosings.
    try {
      const DS = window.DraftDeckStairs;
      if (DS && DS.nosingLine) deckStairBuilds(env, stack).forEach(b => {
        const line = DS.nosingLine(b.stair, b.lay);
        if (line) file(Number(b.stair.levelId), [line]);
      });
    } catch (e) { /* no deck stair rails */ }
    return linesBy;
  }
  function railingProfiles(env, stack) {
    const RL = window.DraftRailings;
    if (!RL || !stack || typeof env.railings !== 'function') return [];
    const list = (env.railings() || []).filter(r => r && r.start && r.end);
    if (!list.length) return [];
    const floors = typeof env.floors === 'function' ? env.floors() || [] : [];
    const walls = typeof env.walls === 'function' ? env.walls() || [] : [];
    const deckSet = new Set(geo().deckFloors(floors, walls));
    const near = (p, pts, tol) => pts.some((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz;
      const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
      return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz)) <= tol;
    });
    const levelOf = id => stack.floors.find(l => Number(l.id) === Number(id)) || null;
    const linesBy = stairNosingLinesBy(env, stack);
    const rps = list.map(railing => {
      const level = levelOf(railing.levelId)
        || (Number(railing.levelId) === 1 && stack.foundation && Number.isFinite(stack.foundation.slabTop)
          ? { id: 1, floorTop: stack.foundation.slabTop } : null);
      if (!level) return null;
      const decks = floors.filter(f => deckSet.has(f) && Number(f.levelId) === Number(level.id) && f.points && f.points.length >= 3);
      const handrail = RL.spec(railing).kind === 'handrail';
      const lines = (linesBy.get(Number(level.id)) || []).filter(line => !line.landing && (handrail || !line.own));
      // Its posts as the plan stands them: none at an end against one of
      // its storey's walls, one only at a corner two guards share.
      const levelWalls = walls.filter(w => w && w.start && w.end && Number(w.levelId) === Number(railing.levelId)
        && (w.view || 'plan') === 'plan');
      // WHAT A SOLID WALL STANDS ON, all of it on the one thing: the deck or
      // floor its middle is on, before one it only runs beside (a lower
      // canopy along a balcony's edge had its wall stepping down to it).
      const solid = !!(RL.isSolid && RL.isSolid(railing));
      const solidOn = { deck: null, floor: null };
      if (solid) {
        const mid = { x: (railing.start.x + railing.end.x) / 2, z: (railing.start.z + railing.end.z) / 2 };
        const own = floors.filter(f => f && !deckSet.has(f) && f.view !== 'foundation' && f.structure !== 'slab'
          && Number(f.levelId) === Number(level.id) && f.points && f.points.length >= 3);
        solidOn.deck = decks.find(f => pointInPolygon(mid, f.points)) || null;
        if (!solidOn.deck) solidOn.floor = own.find(f => pointInPolygon(mid, f.points)) || null;
        if (!solidOn.deck && !solidOn.floor) solidOn.deck = decks.find(f => near(mid, f.points, 0.5)) || null;
        if (!solidOn.deck && !solidOn.floor) solidOn.floor = own.find(f => near(mid, f.points, 0.5)) || null;
      }
      const ask = {
        surfaceFt: p => {
          if (solid) return level.floorTop - (solidOn.deck ? geo().deckSpec(solidOn.deck).dropFt : 0);
          const deck = decks.find(f => pointInPolygon(p, f.points) || near(p, f.points, 0.5));
          return deck ? level.floorTop - geo().deckSpec(deck).dropFt : level.floorTop;
        },
        // What a SOLID WALL covers on an edge: the deck's or the floor's
        // depth. Inside, off every edge, it stands on the floor.
        coverFt: p => {
          const { deck, floor } = solidOn;
          if (deck) return near(p, deck.points, 0.5) ? geo().deckSpec(deck).thickFt : 0;
          return floor && near(p, floor.points, 0.5) && Number.isFinite(level.floorBottom) ? level.floorTop - level.floorBottom : 0;
        },
        nosingFt: (p, dir) => RL.nosingAt(lines, p, 0.75, dir),
        endOnWall: RL.endOnWallIn ? RL.endOnWallIn(railing, levelWalls, railHalfThickFt) : undefined,
        endShared: RL.endSharedIn ? RL.endSharedIn(railing, list) : undefined,
      };
      const profile = RL.profile(railing, ask);
      if (!profile) return null;
      // THE OTHER INFILL, laid out the same way (jb, 5 Dec 2026: a customer
      // may switch a guard between balusters and glass on the 3D page, whose
      // copy has no drawing to lay it out again). Only its balusters or
      // panels are read.
      let alt = null;
      if (profile.spec.kind === 'guard' && !profile.solid) {
        try { alt = RL.profile({ ...railing, infill: profile.spec.infill === 'glass' ? 'balusters' : 'glass' }, ask); } catch (e) { alt = null; }
      }
      return { railing, level, profile, alt, ring: profile.solid ? RL.solidRing(railing, list) : null };
    }).filter(Boolean);
    // A SHARED CORNER'S ONE POST stands as tall as the taller rail it holds:
    // where a level guard meets the top of a stair's, the guard's 3'-6"
    // top rail still dies into the post.
    rps.forEach(rp => {
      const r = rp.railing;
      const shared = RL.endSharedIn ? RL.endSharedIn(r, list) : null;
      if (!shared) return;
      [0, 1].forEach(end => {
        if (!shared(end)) return;
        const p = end ? r.end : r.start;
        const line = rp.profile.topRail;
        const top = line.length ? (end ? line[line.length - 1].ft : line[0].ft) : null;
        if (!Number.isFinite(top)) return;
        rps.forEach(o => {
          if (o === rp) return;
          o.profile.posts.forEach(post => {
            if (Math.hypot(post.x - p.x, post.z - p.z) <= RL.CORNER_FT && post.topFt < top) post.topFt = top;
          });
        });
      });
    });
    return rps;
  }

  // A RAILING SEEN FROM IN FRONT, in the elevation's or section's lighter or
  // heavier line: posts as boxes, the rails as bands following the run (level
  // over a deck, sloped beside a stair), the balusters between. Each piece
  // filled with the paper first so a post in front hides the rail behind it;
  // the open spaces between balusters stay open, so the house shows through.
  // `uOf` puts a plan point across the sheet.
  function paintRailing(ctx, X, Y, pxPerFt, rp, uOf, C, ink, { fill = null, finishes = false } = {}) {
    const { profile } = rp;
    const s = profile.spec;
    const paper = fill || C.face;
    // A SOLID WALL: one filled face, its finish's own marks on it.
    if (profile.solid) {
      const e = profile.solid.edge;
      const ring = [...e.map(p => [X(uOf(p)), Y(p.topFt)]), ...e.slice().reverse().map(p => [X(uOf(p)), Y(p.bottomFt)])];
      // Out to the faces of the wall round each corner it turns.
      const ends = rp.ring ? rp.ring.map(q => X(uOf(q))) : [];
      const xs = ring.map(q => q[0]), x0 = Math.min(...xs, ...ends), x1 = Math.max(...xs, ...ends);
      const lo = Math.min(...xs), hi = Math.max(...xs);
      ring.forEach(q => { if (q[0] === lo) q[0] = x0; else if (q[0] === hi) q[0] = x1; });
      if (lo === hi) ring.forEach((q, i) => { q[0] = i < e.length ? (i ? x1 : x0) : (i < ring.length - 1 ? x1 : x0); });
      ctx.save();
      ctx.setLineDash([]);
      ctx.beginPath();
      ring.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = paper; ctx.fill();
      const FP = finishes && window.DraftFinishPatterns, WT = window.DraftWallTypes;
      if (FP && WT && WT.finishById && x1 - x0 > 2) {
        ctx.save();
        ctx.clip();
        FP.drawFinish(ctx, { x0, x1, yTop: Math.min(...ring.map(q => q[1])), yBottom: Math.max(...ring.map(q => q[1])), pxPerFt },
          WT.finishById(profile.solid.finish), C);
        ctx.restore();
        ctx.beginPath();
        ring.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
      }
      ctx.strokeStyle = ink; ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      return;
    }
    const box = (u, half, lo, hi) => {
      const x0 = X(u - half), x1 = X(u + half), y0 = Y(hi), y1 = Y(lo);
      const w = Math.max(1, x1 - x0);
      ctx.fillStyle = paper; ctx.fillRect(Math.min(x0, x1), y0, Math.abs(w), y1 - y0);
      ctx.strokeRect(Math.min(x0, x1), y0, Math.abs(w), y1 - y0);
    };
    // A rail: the band under its top line, the rail's own depth.
    const band = (line, depthFt) => {
      if (line.length < 2) return;
      ctx.beginPath();
      line.forEach((p, i) => { const x = X(uOf(p)), y = Y(p.ft); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      line.slice().reverse().forEach(p => ctx.lineTo(X(uOf(p)), Y(p.ft - depthFt)));
      ctx.closePath();
      ctx.fillStyle = paper; ctx.fill(); ctx.stroke();
    };
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    profile.balusters.forEach(b => box(uOf(b), b.sizeIn / 24, b.bottomFt, b.topFt));
    // GLASS PANELS (jb, 5 Dec 2026): each sheet's outline, not filled -- the
    // house behind shows through -- and the drafter's two short glint
    // strokes across its upper corner.
    (profile.panels || []).forEach(panel => {
      const e = panel.edge || [];
      if (e.length < 2) return;
      ctx.beginPath();
      e.forEach((p, i) => { const x = X(uOf(p)), y = Y(p.bottomFt); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      e.slice().reverse().forEach(p => ctx.lineTo(X(uOf(p)), Y(p.topFt)));
      ctx.closePath();
      ctx.stroke();
      const a = e[0], z = e[e.length - 1];
      const wide = Math.abs(X(uOf(z)) - X(uOf(a)));
      const high = Math.abs(Y(a.bottomFt) - Y(a.topFt));
      if (wide < 10 || high < 10) return;
      const sgn = X(uOf(z)) >= X(uOf(a)) ? 1 : -1;
      const x0 = X(uOf(a)), y0 = Y(a.topFt);
      const k = Math.min(wide, high);
      // Two parallel strokes, rising away from the panel's first edge.
      [0.35, 0.55].forEach(d => {
        ctx.beginPath();
        ctx.moveTo(x0 + sgn * k * 0.12, y0 + k * d);
        ctx.lineTo(x0 + sgn * k * (d - 0.05), y0 + k * 0.17);
        ctx.stroke();
      });
    });
    const railDeep = (s.kind === 'handrail' ? s.handrailIn : s.railTIn) / 12;
    band(profile.bottomRail, s.railTIn / 12);
    band(profile.topRail, railDeep);
    profile.posts.forEach(p => box(uOf(p), p.sizeIn / 24, p.bottomFt, p.topFt));
    ctx.restore();
  }

  // ── RAILINGS IN A SECTION (jb, 30 Nov 2026) ──────────────────────────
  //
  // CUT -- a run the line crosses shows its two rails cut through, filled
  // boxes the rail's width by its depth at their heights there, and the
  // post or baluster the line passes through, bold.
  // BEYOND -- a run past the cut, looking the way the arrow points, drawn
  // as the elevation draws it, unless a wall of its storey stands between it
  // and the cut. Nearer the cut than the viewer, it is not seen.
  function drawSectionRailings(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, INK, ink, cutSolids = []) {
    let rps = [];
    try { rps = railingProfiles(env, stack); } catch (e) { rps = []; }
    if (!rps.length) return;
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    const walls = typeof env.walls === 'function' ? env.walls() || [] : [];
    const says = [];
    ctx.save();
    rps.map(rp => ({ rp, a: depthOf(rp.railing.start), b: depthOf(rp.railing.end) }))
      .sort((p, q) => Math.max(q.a, q.b) - Math.max(p.a, p.b))
      .forEach(({ rp, a, b }) => {
        const { railing, profile } = rp;
        const s = profile.spec;
        if (a * b < 0) {
          // CROSSED: where along the run the line falls.
          const t = profile.length * (a / (a - b));
          const at = list => {
            if (!list.length) return null;
            for (let i = 0; i + 1 < list.length; i += 1) {
              const p = list[i], q = list[i + 1];
              if (t >= p.t - 1e-9 && t <= q.t + 1e-9) return p.ft + ((q.ft - p.ft) * (t - p.t)) / ((q.t - p.t) || 1);
            }
            return list[list.length - 1].ft;
          };
          const R = window.DraftRailings;
          const u = projU(R.pointAt(railing, t));
          const cutBox = (half, lo, hi) => {
            const x0 = X(u - half), x1 = X(u + half);
            ctx.fillStyle = C.ink; ctx.strokeStyle = INK;
            ctx.fillRect(Math.min(x0, x1), Y(hi), Math.abs(x1 - x0), Y(lo) - Y(hi));
          };
          ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
          const topFt = at(profile.topRail);
          // A SOLID WALL cut through: a wall's body, outlined bold.
          if (profile.solid) {
            const foot = at(profile.solid.edge.map(p => ({ t: p.t, ft: p.bottomFt })));
            const half = profile.solid.thickIn / 24, x0 = X(u - half), x1 = X(u + half);
            ctx.fillStyle = C.face;
            ctx.fillRect(Math.min(x0, x1), Y(topFt), Math.abs(x1 - x0), Y(foot) - Y(topFt));
            ctx.strokeRect(Math.min(x0, x1), Y(topFt), Math.abs(x1 - x0), Y(foot) - Y(topFt));
            says.push({ id: railing.id, cut: true, u: Number(u.toFixed(3)), top: Number(topFt.toFixed(4)), foot: Number(foot.toFixed(4)) });
            return;
          }
          const deep = (s.kind === 'handrail' ? s.handrailIn : s.railTIn) / 12;
          const wide = (s.kind === 'handrail' ? s.handrailIn : s.railWIn) / 24;
          if (topFt != null) cutBox(wide, topFt - deep, topFt);
          const botFt = at(profile.bottomRail);
          if (botFt != null) cutBox(s.railWIn / 24, botFt - s.railTIn / 12, botFt);
          // A post or baluster the line passes through.
          [...profile.posts, ...profile.balusters].filter(p => Math.abs(p.t - t) <= p.sizeIn / 24)
            .forEach(p => cutBox(p.sizeIn / 24, p.bottomFt, p.topFt));
          // A GLASS PANEL the line passes through: the thin sheet, cut.
          (profile.panels || []).filter(panel => t >= panel.t0 && t <= panel.t1).forEach(panel => {
            const e = panel.edge;
            let lo = e[0], hi = e[e.length - 1];
            for (let i = 0; i + 1 < e.length; i += 1) if (t >= e[i].t && t <= e[i + 1].t) { lo = e[i]; hi = e[i + 1]; break; }
            const k = hi.t > lo.t ? (t - lo.t) / (hi.t - lo.t) : 0;
            cutBox(Math.max(panel.thickIn, 0.75) / 24, lo.bottomFt + (hi.bottomFt - lo.bottomFt) * k, lo.topFt + (hi.topFt - lo.topFt) * k);
          });
          says.push({ id: railing.id, cut: true, u: Number(u.toFixed(3)), top: topFt != null ? Number(topFt.toFixed(4)) : null });
          return;
        }
        if (a <= 0 && b <= 0) return;
        const mid = { x: (railing.start.x + railing.end.x) / 2, z: (railing.start.z + railing.end.z) / 2 };
        const own = walls.filter(w => Number(w.levelId) === Number(railing.levelId) && (w.view || 'plan') === 'plan');
        if (sightBlocked(mid, depthOf(mid), dir, own)) return;
        // BEHIND WHAT THE CUT SLICES (jb, 11 Dec 2026, TIMBER S2: the back
        // deck's guard runs out in line with the outside wall, and its end
        // post stood over the cut wall as a "short white wall"). A railing
        // seen beyond is hidden behind every wall and floor the cut slices;
        // only what stands out past them shows.
        ctx.save();
        if (clipSeen(ctx, X, Y, [{ lo: -1e6, hi: 1e6 }], openPastCut(cutSolids))) {
          paintRailing(ctx, X, Y, pxPerFt, rp, projU, C, C.line);
        }
        ctx.restore();
        says.push({ id: railing.id, cut: false });
      });
    ctx.restore();
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-railings', JSON.stringify(says));
  }

  // ── PONY WALLS, STOOD UP (jb, 2 Dec 2026) ────────────────────────────
  //
  // "call it PONY WALL": a half wall whose top the stair beside it sets --
  // 3'-0" over the nosings along a flight, 3'-6" over its floor anywhere
  // else, or the drafter's own top (pony-walls.js). Beside a flight going
  // down from its floor it stands on the floor below and climbs with the
  // stair. The env hands them apart from the other walls (`ponyWalls`), so
  // nothing that builds a storey's walls stands one up at full height.
  function ponyWallProfiles(env, stack) {
    const P = window.DraftPonyWalls, RL = window.DraftRailings;
    if (!P || !stack || typeof env.ponyWalls !== 'function') return [];
    const list = (env.ponyWalls() || []).filter(w => w && w.start && w.end && P.isPony(w));
    if (!list.length) return [];
    const linesBy = RL ? stairNosingLinesBy(env, stack) : new Map();
    const slab = stack.foundation && Number.isFinite(stack.foundation.slabTop) ? stack.foundation.slabTop : null;
    const levelOf = id => stack.floors.find(l => Number(l.id) === Number(id))
      || (Number(id) === 1 && slab != null ? { id: 1, floorTop: slab } : null);
    const belowOf = top => stack.floors
      .filter(l => l.floorTop < top.floorTop - 0.5)
      .reduce((hi, l) => (!hi || l.floorTop > hi.floorTop ? l : hi), null);
    return list.map(wall => {
      const level = levelOf(wall.levelId);
      if (!level) return null;
      const below = belowOf(level);
      const lines = linesBy.get(Number(level.id)) || [];
      const down = lines.filter(line => line.own), up = lines.filter(line => !line.own);
      const halfFt = railHalfThickFt(wall);
      const reach = P.REACH_FT + halfFt;
      const profile = P.profile(wall, {
        floorFt: level.floorTop,
        belowFt: below ? below.floorTop : (slab != null ? slab : level.floorTop),
        downNosingFt: RL ? (p, dir) => RL.nosingAt(down, p, reach, dir) : null,
        upNosingFt: RL ? (p, dir) => RL.nosingAt(up, p, reach, dir) : null,
      });
      return profile ? { wall, level, below, profile, halfFt } : null;
    }).filter(Boolean);
  }
  // A PONY WALL SEEN SIDE ON: its outline, the top along the run (sloped
  // beside a flight, a step up to the level part) and the base under it,
  // filled with the paper so it hides what stands behind it.
  function paintPonyWall(ctx, X, Y, pw, uOf, C, ink, { lineWidth = 1 } = {}) {
    const pts = pw.profile.points;
    if (pts.length < 2) return;
    ctx.save();
    ctx.beginPath();
    pts.forEach((p, i) => { const x = X(uOf(p)), y = Y(p.top); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    pts.slice().reverse().forEach(p => ctx.lineTo(X(uOf(p)), Y(p.base)));
    ctx.closePath();
    ctx.fillStyle = C.face;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = lineWidth;
    ctx.setLineDash([]);
    ctx.stroke();
    ctx.restore();
  }
  const ponySays = pw => ({ id: pw.wall.id,
    top: pw.profile.points.map(p => [Number(p.t.toFixed(3)), Number(p.top.toFixed(4))]),
    base: Number(pw.profile.minBase.toFixed(4)) });

  // ── PONY WALLS IN A SECTION ──────────────────────────────────────────
  //
  // BEYOND (phase 'beyond', before the stairs, so a flight in front of it is
  // painted over it): as the elevation draws it, hidden where what the cut
  // slices stands in front, and behind a wall of its storey. Returns the
  // boxes of the ones the line CUTS, so a stair beyond hides behind them too.
  // CUT (phase 'cut'): those boxes, drawn as a cut wall is -- the wall's
  // thickness by its height there, from its base to its top.
  function drawSectionPonyWalls(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, INK, ink, cutSolids, phase) {
    let pws = [];
    try { pws = ponyWallProfiles(env, stack); } catch (e) { pws = []; }
    if (!pws.length) return [];
    const P = window.DraftPonyWalls;
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    const walls = typeof env.walls === 'function' ? env.walls() || [] : [];
    const boxes = [];
    const says = [];
    // What the cut slices, taken out of the sheet (as drawSectionFraming).
    let open = [{ lo: -1e6, hi: 1e6, bottom: -1e6, top: 1e6 }];
    (cutSolids || []).forEach(box => {
      open = open.flatMap(r => {
        if (box.hi <= r.lo || box.lo >= r.hi || box.top <= r.bottom || box.bottom >= r.top) return [r];
        const out = [];
        if (box.lo > r.lo) out.push({ ...r, hi: box.lo });
        if (box.hi < r.hi) out.push({ ...r, lo: box.hi });
        const lo = Math.max(r.lo, box.lo), hi = Math.min(r.hi, box.hi);
        if (box.bottom > r.bottom) out.push({ lo, hi, bottom: r.bottom, top: box.bottom });
        if (box.top < r.top) out.push({ lo, hi, bottom: box.top, top: r.top });
        return out;
      });
    });
    ctx.save();
    pws.map(pw => ({ pw, a: depthOf(pw.wall.start), b: depthOf(pw.wall.end) }))
      .sort((p, q) => Math.max(q.a, q.b) - Math.max(p.a, p.b))
      .forEach(({ pw, a, b }) => {
        const { wall, profile } = pw;
        if (a * b < 0) {
          const t = profile.length * (a / (a - b));
          const top = P.along(profile.points, t, 'top'), base = P.along(profile.points, t, 'base');
          const len = profile.length || 1;
          const n = { x: -(wall.end.z - wall.start.z) / len, z: (wall.end.x - wall.start.x) / len };
          const faces = geo().wallFaceOffsets(wall, pw.halfFt * 2);
          const at = P.pointAt(wall, t);
          const u0 = projU({ x: at.x + n.x * faces.startOff, z: at.z + n.z * faces.startOff });
          const u1 = projU({ x: at.x + n.x * faces.endOff, z: at.z + n.z * faces.endOff });
          const box = { lo: Math.min(u0, u1), hi: Math.max(u0, u1), bottom: base, top };
          boxes.push(box);
          if (phase === 'cut') {
            const x0 = X(box.lo), x1 = X(box.hi);
            ctx.fillStyle = ink(0.12);
            ctx.strokeStyle = INK; ctx.lineWidth = 1.25; ctx.setLineDash([]);
            ctx.fillRect(Math.min(x0, x1), Y(top), Math.abs(x1 - x0), (top - base) * pxPerFt);
            ctx.strokeRect(Math.min(x0, x1), Y(top), Math.abs(x1 - x0), (top - base) * pxPerFt);
            says.push({ id: wall.id, cut: true, u: Number(((box.lo + box.hi) / 2).toFixed(3)),
              top: Number(top.toFixed(4)), base: Number(base.toFixed(4)) });
          }
          return;
        }
        if (phase !== 'beyond' || (a <= 0 && b <= 0)) return;
        const mid = { x: (wall.start.x + wall.end.x) / 2, z: (wall.start.z + wall.end.z) / 2 };
        const own = walls.filter(w => (Number(w.levelId) === Number(wall.levelId)
          || (pw.below && Number(w.levelId) === Number(pw.below.id))) && (w.view || 'plan') === 'plan');
        if (sightBlocked(mid, depthOf(mid), dir, own)) return;
        const us = profile.points.map(projU);
        const u0 = Math.min(...us), u1 = Math.max(...us);
        open.forEach(r => {
          if (r.hi <= u0 || r.lo >= u1 || r.top <= profile.minBase || r.bottom >= profile.maxTop) return;
          const xa = Math.max(-1e5, Math.min(X(r.lo), X(r.hi))), xb = Math.min(1e5, Math.max(X(r.lo), X(r.hi)));
          const ya = Math.max(-1e5, Y(r.top)), yb = Math.min(1e5, Y(r.bottom));
          if (!(xb - xa > 0.01) || !(yb - ya > 0.01)) return;
          ctx.save();
          ctx.beginPath(); ctx.rect(xa, ya, xb - xa, yb - ya); ctx.clip();
          paintPonyWall(ctx, X, Y, pw, projU, C, C.line);
          ctx.restore();
        });
        says.push({ ...ponySays(pw), cut: false });
      });
    ctx.restore();
    if (ctx.canvas && ctx.canvas.setAttribute) {
      const key = phase === 'cut' ? 'data-section-pony-cut' : 'data-section-pony-walls';
      ctx.canvas.setAttribute(key, JSON.stringify(says));
    }
    return boxes;
  }

  // THE POSTS A SECTION SEES: every pile post (pilePosts) the cut runs
  // through or looks at, with no ground-floor wall between it and the cut,
  // farthest first so a nearer post stands in front. Drawn as the
  // elevation draws them (paintPostStack).
  //
  // A DECK SKIRT NEARER THAN THE POST HIDES IT (jb, 3 Dec 2026, TIMBER S4:
  // "the elephant foot should be 'behind' the deck skirt in this section").
  // The skirts are painted first; each post is then painted everywhere
  // except where a skirt board whose middle is nearer than the post's
  // centre stands -- cut by the line, or seen between the line and the
  // post. Below the skirt (its 2" over grade) the foot still shows, as on
  // the elevations; a post in front of a skirt stands over it as before.
  function drawSectionPosts(env, ctx, cut, axis, stack, X, Y, C, INK, ink, yBottom, skirtBoxes = []) {
    const posts = pilePosts(env, stack);
    if (!posts.length) return;
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const ground = stack.floors[0];
    const walls = (typeof env.walls === 'function' ? env.walls() || [] : [])
      .filter(w => ground && Number(w.levelId) === Number(ground.id) && (w.view || 'plan') === 'plan');
    const drawn = [];
    ctx.save();
    posts.map(post => ({ post, depth: depthOf(post.point) }))
      .filter(({ post, depth }) => depth > -Math.max(post.sizeIn, post.cap ? post.cap.sizeIn : 0) / 24)
      .filter(({ post, depth }) => depth <= 0 || !sightBlocked(post.point, depth, dir, walls))
      .sort((a, b) => b.depth - a.depth)
      .forEach(({ post, depth }) => {
        const u = post.point.x * axis.x + post.point.z * axis.z;
        const reach = Math.max(post.sizeIn || 0, post.cap ? post.cap.sizeIn : 0, post.efoot ? (post.efoot.sizeIn || 12) * 1.5 : 0, 12) / 24;
        const hiders = (skirtBoxes || []).filter(b => b.depth < depth - 1e-3
          && b.hi > u - reach && b.lo < u + reach && b.top > b.bottom);
        if (hiders.length) {
          // Each hole reaches 1.5 px over the board, so the post's top
          // stroke under the deck does not show along the skirt's head.
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(-1e5, -1e5); ctx.lineTo(1e5, -1e5); ctx.lineTo(1e5, 1e5); ctx.lineTo(-1e5, 1e5); ctx.closePath();
          hiders.forEach(b => {
            const x0 = Math.max(-1e5, Math.min(X(b.lo), X(b.hi))), x1 = Math.min(1e5, Math.max(X(b.lo), X(b.hi)));
            const y0 = Math.max(-1e5, Math.min(Y(b.top), Y(b.bottom)) - 1.5), y1 = Math.min(1e5, Math.max(Y(b.top), Y(b.bottom)));
            ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y0); ctx.closePath();
          });
          ctx.clip('evenodd');
        }
        const painted = paintPostStack(ctx, X, Y, post, u, stack.foundation.grade, yBottom, C, INK, ink);
        if (hiders.length) ctx.restore();
        drawn.push({ u: Number(u.toFixed(3)), foot: Number(post.foot.toFixed(4)), top: Number(post.top.toFixed(4)),
          ...(hiders.length ? { behindSkirt: true } : {}),
          lowest: Number(painted.lowest.toFixed(4)), ...(post.efoot ? { efoot: true } : {}),
          ...(post.cap ? { capTop: Number(post.cap.top.toFixed(4)) } : {}) });
      });
    ctx.restore();
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-posts', JSON.stringify(drawn));
  }

  // ── THE BEAMS AND THE OTHER POSTS A SECTION SEES (jb, 26 Nov 2026) ─────
  //
  // "we should show the columns on the sections". framingPieces stands them
  // up; this draws them the way a section draws anything:
  //
  //   CUT -- a post the line passes through is drawn bold and filled; a beam
  //   the line crosses is its own cross-section, a box with an X (a member
  //   cut through), flush in the floor or dropped under it. A beam the line
  //   runs along is drawn bold its whole length.
  //
  //   BEYOND -- looking the way the arrow points: posts and DROPPED beams in
  //   the lighter line of everything seen, hidden behind every wall and floor
  //   band the cut slices (cutSolids, as the stairs are) and behind a wall
  //   standing between them and the cut. A FLUSH beam beyond lies inside the
  //   floor and is not seen.
  //
  // A FOUNDATION post's pad is dashed under the slab: it is in the ground.
  // Pile posts and pad posts in the open stay drawSectionPosts'.
  // WHERE EACH STAIR STANDS, as the section sees it: one entry per flight or
  // landing on plan, its stretch across the sheet, its nearest point to the
  // cut, and the heights the stair spans (its lower floor to a rail over its
  // top). A beam or post beyond the cut that is farther back than one of
  // these, in its stretch and heights, stands behind that stair.
  function sectionStairShadows(env, stack, depthOf, projU) {
    const SG = window.DraftStairGeometry;
    if (!SG || !stack || typeof env.stairs !== 'function') return [];
    const out = [];
    (env.stairs() || []).filter(st => st && st.start && st.end && (st.view || 'plan') === 'plan' && st.widthFt > 0)
      .forEach(stair => {
        const top = stack.floors.find(l => Number(l.id) === Number(stair.levelId));
        if (!top) return;
        const below = stack.floors.filter(l => l.floorTop < top.floorTop - 0.5)
          .reduce((hi, l) => (!hi || l.floorTop > hi.floorTop ? l : hi), null);
        const bottomFt = below ? below.floorTop : stack.foundation.slabTop;
        if (!Number.isFinite(bottomFt)) return;
        let rings = [];
        try {
          const layout = SG.stairCurrentLayout(stair, { floors: [], riseFtFor: () => ({ riseFt: top.floorTop - bottomFt }) });
          if (!(layout.riseFt > 0.5)) return;
          rings = SG.stairFootprintRings(SG.stairPlanParts(stair, layout), stair);
        } catch (e) { return; }
        rings.forEach(ring => {
          const us = ring.map(projU);
          out.push({ u0: Math.min(...us), u1: Math.max(...us), near: Math.min(...ring.map(depthOf)),
            eLo: bottomFt - 1, eHi: top.floorTop + 3 });
        });
      });
    return out;
  }

  // Drawn in two passes around the stairs (opts.pass): 'behindStairs' paints
  // only what is seen beyond the cut AND behind a stair, before the stair
  // goes down over it; 'front' paints the rest after. No pass: all of it.
  function drawSectionFraming(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, INK, ink, cutSolids = [], opts = {}) {
    const pass = opts.pass || null;
    // Both passes stand up the same pieces: once, kept on the shared report.
    const share = opts.said || {};
    if (!share.pieces) Object.defineProperty(share, 'pieces', { value: framingPieces(env, stack), enumerable: false });
    const { beams, posts: all } = share.pieces;
    // A pad post in the open is pilePosts' too, drawn with the piles.
    const posts = all.filter(post => post.kind !== 'pile' && !post.open);
    if (!beams.length && !posts.length) return;
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    if (!share.shadows) Object.defineProperty(share, 'shadows', { value: pass ? sectionStairShadows(env, stack, depthOf, projU) : [], enumerable: false });
    const shadows = share.shadows;
    // No stair: nothing stands behind one.
    if (pass === 'behindStairs' && !shadows.length) return;
    const behindStair = (u0, u1, depth, e0, e1) => shadows.some(s => s.u1 > u0 && s.u0 < u1
      && s.near < depth - SAME_POINT_FT && s.eHi > e0 && s.eLo < e1);
    // Painted in this pass? A piece behind a stair goes in the first.
    const ours = behind => !pass || (pass === 'behindStairs') === behind;
    const walls = typeof env.walls === 'function' ? env.walls() || [] : [];
    const wallsOn = levelId => walls.filter(w => (levelId == null
      ? ((w.view || 'plan') === 'foundation' || Number(w.levelId) === 1)
      : (Number(w.levelId) === Number(levelId) && (w.view || 'plan') === 'plan')));
    // Everything the cut slices, taken out of the sheet: what is beyond is
    // painted only in what is left, ONE BOX AT A TIME (see the stairs' clip).
    let open = [{ lo: -1e6, hi: 1e6, bottom: -1e6, top: 1e6 }];
    cutSolids.forEach(box => {
      open = open.flatMap(r => {
        if (box.hi <= r.lo || box.lo >= r.hi || box.top <= r.bottom || box.bottom >= r.top) return [r];
        const out = [];
        if (box.lo > r.lo) out.push({ ...r, hi: box.lo });
        if (box.hi < r.hi) out.push({ ...r, lo: box.hi });
        const lo = Math.max(r.lo, box.lo), hi = Math.min(r.hi, box.hi);
        if (box.bottom > r.bottom) out.push({ lo, hi, bottom: r.bottom, top: box.bottom });
        if (box.top < r.top) out.push({ lo, hi, bottom: box.top, top: r.top });
        return out;
      });
    });
    const beyond = (u0, u1, e0, e1, paint) => {
      open.forEach(r => {
        if (r.hi <= u0 || r.lo >= u1 || r.top <= e0 || r.bottom >= e1) return;
        const xa = Math.max(-1e5, X(r.lo)), xb = Math.min(1e5, X(r.hi));
        const ya = Math.max(-1e5, Y(r.top)), yb = Math.min(1e5, Y(r.bottom));
        if (!(xb - xa > 0.01) || !(yb - ya > 0.01)) return;
        ctx.save();
        ctx.beginPath(); ctx.rect(xa, ya, xb - xa, yb - ya); ctx.clip();
        paint();
        ctx.restore();
      });
    };
    const rect = (u0, u1, e0, e1) => {
      ctx.beginPath(); ctx.rect(X(u0), Y(e1), X(u1) - X(u0), Y(e0) - Y(e1));
    };
    const SEEN = ink(0.55);
    const said = opts.said || { posts: [], beams: [] };
    ctx.save();
    ctx.setLineDash([]);

    // THE BEAMS. Seen ones first, so a post standing in front of one is
    // drawn over it.
    const cutBeams = [];
    beams.forEach(b => {
      const half = b.widthIn / 24;
      const da = depthOf(b.a), db = depthOf(b.b);
      if (Math.max(da, db) < -half) return;              // behind the viewer
      const ua = projU(b.a), ub = projU(b.b);
      if (Math.abs(da) <= half && Math.abs(db) <= half) {
        if (pass === 'behindStairs') return;
        cutBeams.push({ b, u0: Math.min(ua, ub), u1: Math.max(ua, ub), x: false });
        return;
      }
      if (Math.min(da, db) <= half) {
        // Crosses the line: the slice is the beam's width over the angle it
        // crosses at, capped so a near-parallel beam does not smear.
        const t = Math.abs(da - db) > SAME_POINT_FT ? da / (da - db) : 0.5;
        if (t < -0.02 || t > 1.02) return;
        const u = ua + (ub - ua) * Math.max(0, Math.min(1, t));
        const len = Math.hypot(b.b.x - b.a.x, b.b.z - b.a.z) || 1;
        const cos = Math.abs(da - db) / len;
        const wide = Math.min(4, (2 * half) / Math.max(cos, 0.05));
        if (pass === 'behindStairs') return;
        cutBeams.push({ b, u0: u - wide / 2, u1: u + wide / 2, x: true });
        return;
      }
      if (b.mode !== 'dropped') return;                  // inside the floor
      // Seen beyond: in runs, each stretch with no wall of the storey it
      // hangs in between it and the cut.
      const storey = stack.floors.find(l => Number(l.id) === Number(b.levelId));
      const under = storey ? stack.floors.slice().sort((p, q) => p.floorTop - q.floorTop)
        .filter(l => l.floorTop < storey.floorTop - 0.5).pop() : null;
      const blockers = wallsOn(under ? under.id : null);
      const len = Math.hypot(b.b.x - b.a.x, b.b.z - b.a.z);
      const n = Math.max(1, Math.ceil(len / 0.25));
      // The beam's own width across the sheet: a beam running straight away
      // from the cut is seen END ON, its 4 1/2" face on top of the post
      // holding it (jb, 14 Dec 2026, TIMBER S2: "show the background dropped
      // beam that this lowered column supports"). Its centre line alone
      // projects to a point there and was never drawn.
      const wideU = len > SAME_POINT_FT
        ? half * Math.abs((-(b.b.z - b.a.z) * axis.x + (b.b.x - b.a.x) * axis.z) / len) : half;
      let run = null;
      const flush = () => {
        if (!run) return;
        const { behind } = run;
        const u0 = run.u0 - wideU, u1 = run.u1 + wideU;
        run = null;
        if (u1 - u0 < 0.05 || !ours(behind)) return;
        beyond(u0, u1, b.bottom, b.top, () => {
          rect(u0, u1, b.bottom, b.top);
          ctx.fillStyle = C.face; ctx.fill();
          ctx.strokeStyle = SEEN; ctx.lineWidth = 1; ctx.stroke();
        });
        said.beams.push({ u0: Number(u0.toFixed(3)), u1: Number(u1.toFixed(3)),
          top: Number(b.top.toFixed(4)), bottom: Number(b.bottom.toFixed(4)), cut: false, mode: b.mode,
          ...(behind ? { behindStair: true } : {}) });
      };
      for (let i = 0; i <= n; i += 1) {
        const s = i / n;
        const p = { x: b.a.x + (b.b.x - b.a.x) * s, z: b.a.z + (b.b.z - b.a.z) * s };
        const u = projU(p);
        if (sightBlocked(p, depthOf(p), dir, blockers)) { flush(); continue; }
        // A run breaks where a stair starts or stops standing in front of it.
        // The two runs meet halfway between the samples either side.
        const behind = behindStair(u - SAME_POINT_FT, u + SAME_POINT_FT, depthOf(p), b.bottom, b.top);
        let from = u;
        if (run && run.behind !== behind) {
          from = (run.last + u) / 2;
          run.u0 = Math.min(run.u0, from); run.u1 = Math.max(run.u1, from);
          flush();
        }
        run = run ? { ...run, u0: Math.min(run.u0, u), u1: Math.max(run.u1, u), last: u }
          : { u0: Math.min(from, u), u1: Math.max(from, u), behind, last: u };
      }
      flush();
    });

    // THE POSTS: farthest first, so a nearer one stands in front.
    posts.map(post => ({ post, depth: depthOf(post.point) }))
      .filter(({ post, depth }) => depth > -post.sizeIn / 24)
      .sort((a, b) => b.depth - a.depth)
      .forEach(({ post, depth }) => {
        const u = projU(post.point);
        const half = post.sizeIn / 24;
        const isCut = depth <= half;
        if (!isCut && sightBlocked(post.point, depth, dir, wallsOn(post.levelId))) return;
        const hid = !isCut && behindStair(u - half, u + half, depth, post.seat, post.top);
        if (!ours(hid)) return;
        // The pad, under the slab: dashed, it is in the ground.
        if (post.pad) {
          const ph = post.pad.sizeIn / 24;
          ctx.save();
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = isCut ? ink(0.6) : ink(0.45); ctx.lineWidth = 1;
          rect(u - ph, u + ph, post.pad.bottom, post.pad.top); ctx.stroke();
          ctx.restore();
        }
        const paint = () => {
          if (post.base && post.foot > post.seat) {
            const bh = post.base.widthIn / 24;
            rect(u - bh, u + bh, post.seat, post.foot);
            ctx.fillStyle = isCut ? INK : SEEN; ctx.fill();
          }
          rect(u - half, u + half, post.foot, post.top);
          ctx.fillStyle = isCut ? ink(0.35) : C.face; ctx.fill();
          ctx.strokeStyle = isCut ? INK : SEEN; ctx.lineWidth = isCut ? 1.25 : 1; ctx.stroke();
        };
        if (isCut) paint();
        else beyond(u - half, u + half, post.seat, post.top, paint);
        said.posts.push({ kind: post.kind, u: Number(u.toFixed(3)), foot: Number(post.foot.toFixed(4)),
          top: Number(post.top.toFixed(4)), cut: isCut, ...(hid ? { behindStair: true } : {}),
          ...(post.pad ? { padBottom: Number(post.pad.bottom.toFixed(4)) } : {}) });
      });

    // THE CUT BEAMS LAST: what the line slices is in front of everything.
    // (None in the 'behindStairs' pass.)
    cutBeams.forEach(({ b, u0, u1, x }) => {
      rect(u0, u1, b.bottom, b.top);
      ctx.fillStyle = C.face; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.25; ctx.stroke();
      if (x) {
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(X(u0), Y(b.top)); ctx.lineTo(X(u1), Y(b.bottom));
        ctx.moveTo(X(u0), Y(b.bottom)); ctx.lineTo(X(u1), Y(b.top));
        ctx.stroke();
      }
      said.beams.push({ u0: Number(u0.toFixed(3)), u1: Number(u1.toFixed(3)),
        top: Number(b.top.toFixed(4)), bottom: Number(b.bottom.toFixed(4)), cut: true, mode: b.mode });
    });
    ctx.restore();
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-framing', JSON.stringify(said));
  }

  function drawSectionFixtures(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, cutSolids = []) {
    const FP = window.DraftFixtureProfiles, FG = window.DraftFixtureGeometry;
    if (!FP || !FG || typeof env.fixtures !== 'function') return;
    // A BUILT-IN (jb, 29 Nov 2026: "yes show on sections") has no traced
    // face: fixture-geometry.js builds its own from its shelves, rod and
    // board, at its own width and depth, filled the colour of wood.
    // AN ISLAND (jb, 1 Dec 2026) builds its own too: its counter at its own
    // overhangs, the cabinet, and the 2x4 PONY WALL to the counter's
    // underside (fixture-geometry.js islandFace).
    const walls = typeof env.walls === 'function' ? env.walls() || [] : [];
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    // A CORNER (jb, 4 Dec 2026) is an L: from the end away from its corner
    // the other leg's face and this leg's end panel, from the corner end the
    // plain side of its leg -- looking toward the corner end is the first.
    const cornerFaceFor = (fx, view, geo) => {
      if (view === 'front' || !geo || geo.cornerAlong == null) return FP.cornerFace(fx, 'front');
      const c = geo.cornerAlong > geo.legAlong ? 1 : -1;
      // The section looks along -dir (what it sees lies behind its line).
      const toward = (geo.frame.ux * dir.x + geo.frame.uz * dir.z) * c < 0;
      return FP.cornerFace(fx, toward ? 'open' : 'closed');
    };
    const faceFor = (fx, view, geo) => (fx.kind === 'island' && FG.islandFace ? FG.islandFace(fx, view, geo)
      : fx.kind === 'cornerbase' && FP.cornerFace ? cornerFaceFor(fx, view, geo)
        : (FG.builtInFace && FG.builtInFace(fx, view)) || (FP.profileOf ? FP.profileOf(fx, view) : FP.profileFor(fx.kind, view)));
    const fixtures = (env.fixtures() || []).filter(fx => fx && (fx.kind === 'island' || faceFor(fx, 'front')));
    if (!fixtures.length) return;
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    // FARTHEST FIRST, each one's silhouette filled with the ground before its
    // lines go down: a toilet standing in front of the vanity hides the
    // vanity behind it.
    // A PIECE AN ISLAND HOLDS (a DW in it, jb 2 Dec 2026) stands under the
    // island's top with its door on the island's door side -- its back,
    // toward the counter it stands off. Seen from there it is drawn just in
    // front of the island, below the top; from the seating side or an end
    // the island hides it.
    const heldBy = new Map();
    if (FG.islandHolding) fixtures.forEach(fx => { const isl = FG.islandHolding(fixtures, fx); if (isl) heldBy.set(fx, isl); });
    const placed = fixtures.map(fx => {
      const geo = FG.fixtureGeometry(walls, fx);
      if (!geo || !geo.frame || !geo.center) return null;
      const isl = heldBy.get(fx);
      const islGeo = isl ? FG.fixtureGeometry(walls, isl) : null;
      return { fx, geo, depth: islGeo && islGeo.center ? depthOf(islGeo.center) - 0.01 : depthOf(geo.center), held: !!isl };
    }).filter(p => p && p.depth > 0).sort((p, q) => q.depth - p.depth);
    // NOTHING BEYOND IS PAINTED OVER WHAT THE CUT SLICES (jb, 2 Dec 2026,
    // TIMBER S4: the island was drawn over the cut stairwell partition).
    const open = openPastCut(cutSolids);
    const says = [];
    ctx.save();
    ctx.strokeStyle = C.line;
    ctx.fillStyle = C.ground;
    ctx.lineWidth = 1;
    // A WALL HIDES WITH ITS WHOLE THICKNESS, not just the line it was drawn
    // on (jb, 5 Dec 2026, TIMBER S2: "the shelf should be in the closet (and
    // we won't see it)"). A closet wall drawn on its inside face (refLine
    // 'right'/'left') has its studs between that line and the cut; the
    // pantry's end, snapped to that face, stood ON the drawn line, so the
    // sight line from it never crossed the wall and the shelf showed through.
    // Each wall stands in as its two faces AND ITS TWO ENDS: S4 looks down
    // the length of the closet's side wall, and a sight line between its
    // faces crosses neither -- 2" of the corner cabinet's end showed through
    // it (jb, 6 Dec 2026: "a few inches of the side of a cabinet poking
    // through"). The ends stop 1/32" short of the faces, so a fixture whose
    // back sits on a wall's face is not hidden by that wall's own end.
    const facesByLevel = new Map();
    const END_INSET_FT = 1 / 384;
    const wallFacesOn = levelId => {
      if (!facesByLevel.has(levelId)) {
        facesByLevel.set(levelId, walls.filter(w => w.levelId === levelId && (w.view || 'plan') === 'plan').flatMap(w => {
          const fr = FG.wallFrame ? FG.wallFrame(w) : null;
          if (!fr) return [w];
          const lo = fr.startOff + END_INSET_FT, hi = fr.endOff - END_INSET_FT;
          return [
            ...[fr.startOff, fr.endOff].map(off => ({ id: w.id, start: fr.at(0, off), end: fr.at(fr.len, off) })),
            ...[0, fr.len].map(a => ({ id: w.id, start: fr.at(a, lo), end: fr.at(a, hi) })),
          ];
        }));
      }
      return facesByLevel.get(levelId);
    };
    placed.forEach(({ fx, geo, depth, held }) => {
      const level = stack.floors.find(lv => lv.id === Number(fx.levelId));
      if (!level) return;
      const levelWalls = wallFacesOn(fx.levelId);
      const f = geo.frame;
      // ACROSS ITS WIDTH, from its nearest face: a partition in front of
      // half of it hides that half.
      // An island's counter reaches past its cabinet: its ring, overhangs and all.
      const corners = (fx.kind === 'island' && FG.islandCounterRing && FG.islandCounterRing(fx, geo))
        || [geo.alongStart, geo.alongEnd].flatMap(a => [geo.backOff, geo.frontOff].map(o => f.at(a, o)))
          .concat(...(geo.decks || []));
      const us = corners.map(projU), ds = corners.map(depthOf);
      const near = Math.max(0.05, Math.min(...ds));
      // A CORNER's leg end is an edge of its face, its side face drawn from
      // the half inch off the wall: 3/4" past it, so the clip keeps the edge.
      const pad = fx.kind === 'cornerbase' ? 1 / 16 : 0;
      const spans = seenSpans(cut, axis, dir, Math.min(...us) - pad, Math.max(...us) + pad, near, (pt, d) => sightBlocked(pt, d, dir, levelWalls));
      if (!spans.length) return;
      const dirC = (geo.frontOff >= geo.backOff ? 1 : -1) * (held ? -1 : 1);
      const out = { x: f.nx * dirC, z: f.nz * dirC };
      const view = sectionFixtureView(out, dir);
      if (held && (view !== 'front' || out.x * dir.x + out.z * dir.z <= 0)) return;
      const profile = faceFor(fx, view, geo);
      if (!profile) return;
      const a0 = geo.tub ? geo.tubAlongStart : geo.alongStart;
      const a1 = geo.tub ? geo.tubAlongEnd : geo.alongEnd;
      const stretch = fx.kind !== 'island' && FP.stretches(fx.kind);
      // Each BAY is one copy of the face: a CABINET run's front is its
      // 24" door bases side by side (fixture-profiles tileIn), every other
      // fixture is one bay the width it is.
      const bays = [];
      if (view === 'front') {
        // Across the face: centred on the fixture, along the wall's run as
        // the section sees it (a wall running right-to-left mirrors it).
        const sign = f.ux * axis.x + f.uz * axis.z >= 0 ? 1 : -1;
        const runIn = (a1 - a0) * 12;
        const tile = FP.tileIn ? FP.tileIn(fx.kind) : null;
        const n = tile ? Math.max(1, Math.round(runIn / tile)) : 1;
        const bayIn = runIn / n;
        const k = stretch ? bayIn / profile.w : 1;
        for (let i = 0; i < n; i += 1) {
          const cu = projU(f.at(a0 + ((i + 0.5) * bayIn) / 12, 0));
          // Every second bay mirrored, so a pair of doors' handles meet in
          // the middle (as objprop-views.js draws the front).
          const m = i % 2 === 1 ? -k : k;
          bays.push(a => cu + sign * (a * m) / 12);
        }
      } else {
        // Out from the wall: the back at the wall face, the front into the
        // room, whichever way the room lies across the page.
        const back = f.at((a0 + a1) / 2, geo.backOff);
        const sign = out.x * axis.x + out.z * axis.z >= 0 ? 1 : -1;
        const k = stretch ? (Math.abs(geo.frontOff - geo.backOff) * 12) / profile.w : 1;
        bays.push(a => projU(back) + sign * (a * k) / 12);
      }
      const floor = level.floorTop;
      ctx.save();
      if (!clipSeen(ctx, X, Y, spans, open)) { ctx.restore(); return; }
      says.push({ id: fx.id, spans: spans.map(sp => [Number(sp.lo.toFixed(3)), Number(sp.hi.toFixed(3))]) });
      if (held) {
        // UNDER THE ISLAND'S TOP: nothing of it above the counter's underside.
        ctx.save();
        ctx.beginPath();
        const yTop = Y(floor + (FG.ISLAND_BODY_TOP_IN || 34.5) / 12), yBot = Y(floor - 1);
        ctx.rect(-1e5, Math.min(yTop, yBot), 2e5, Math.abs(yBot - yTop));
        ctx.clip();
      }
      bays.forEach(uOf => {
        const trace = polys => {
          ctx.beginPath();
          polys.forEach(flat => {
            for (let i = 0; i < flat.length; i += 2) {
              const x = X(uOf(flat[i])), y = Y(floor + flat[i + 1] / 12);
              if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
          });
        };
        if (profile.wood) {
          ctx.save(); ctx.fillStyle = SECTION_WOOD_FILL; trace(profile.sil || []); ctx.fill(); ctx.restore();
        } else { trace(profile.sil || []); ctx.fill(); }
        trace(profile.polys); ctx.stroke();
      });
      if (held) ctx.restore();
      ctx.restore();
    });
    ctx.restore();
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-fixtures', JSON.stringify(says));
  }
  const SECTION_WOOD_FILL = '#d9b98a';

  // ── STAIRS IN A SECTION ───────────────────────────────────────────────
  //
  // Every flight the cut line passes over, drawn where it stands. A cut
  // running WITH the flight (within 45 degrees) shows its whole profile --
  // stringer, 2x12 treads, 3/4" ply risers, the 36" rail -- by the same
  // routine the STAIR SECTION page draws with (stair-section.js), so the two
  // cannot tell a carpenter different things. A cut running ACROSS it shows
  // the tread and the two stringers the cut slices, the steps beyond it in a
  // lighter line, and the rail standing over them.
  //
  // THE RISE IS THE SECTION'S OWN: from the stair's floor down to the next
  // floor drawn below it (or the basement slab), so the last riser lands on
  // the floor this section draws and not on one a hair away from it.
  //
  // A turned stair draws flight by flight in its real place; the landing
  // between them draws where the cut crosses it. Pages without
  // stair-section.js (an elevation-only page) simply draw no stairs.
  // ── A DECK STAIR ON A SECTION (jb, 30 Nov 2026) ─────────────────────────
  //
  // What the cut slices -- a tread, a stringer, the pad -- is drawn as its
  // cut face, darker; what lies wholly past the cut is drawn as seen, in the
  // light line, hidden behind every band and wall the cut slices; what is
  // in front of the cut is not drawn.
  function drawSectionDeckStairs(env, ctx, cut, axis, stack, X, Y, C, INK, cutSolids = []) {
    const DS = window.DraftDeckStairs;
    const builds = DS ? deckStairBuilds(env, stack) : [];
    const says = [];
    if (!builds.length) {
      if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-deck-stairs', '[]');
      return;
    }
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const u0 = projU(cut.startPt);
    let open = [{ lo: -1e6, hi: 1e6, bottom: -1e6, top: 1e6 }];
    cutSolids.forEach(box => {
      open = open.flatMap(r => {
        if (box.hi <= r.lo || box.lo >= r.hi || box.top <= r.bottom || box.bottom >= r.top) return [r];
        const out = [];
        if (box.lo > r.lo) out.push({ ...r, hi: box.lo });
        if (box.hi < r.hi) out.push({ ...r, lo: box.hi });
        const lo = Math.max(r.lo, box.lo), hi = Math.min(r.hi, box.hi);
        if (box.bottom > r.bottom) out.push({ lo, hi, bottom: r.bottom, top: box.bottom });
        if (box.top < r.top) out.push({ lo, hi, bottom: box.top, top: r.top });
        return out;
      });
    });
    const polyPath = poly => {
      ctx.beginPath();
      poly.forEach((p, i) => (i ? ctx.lineTo(X(p.u), Y(p.y)) : ctx.moveTo(X(p.u), Y(p.y))));
      ctx.closePath();
    };
    // What stands between a piece seen past the cut and the cut: every wall
    // of the house, each over its own height -- a storey's walls from the
    // underside of its floor (the band is closed by the rim) to their top,
    // a foundation wall over its own. A piece is looked at every 2" across
    // its width, band by band up its height.
    const fdn = stack.foundation;
    const blockers = (typeof env.walls === 'function' ? env.walls() || [] : []).map(wall => {
      if (!wall || !wall.start || !wall.end) return null;
      const view = wall.view || 'plan';
      if (view === 'foundation') {
        if (!fdn) return null;
        // A full-height one carries the sill plate up to the floor's underside.
        const own = fdn.wallBottom + (Number(wall.topHeight) || 0);
        return { wall, bottom: fdn.wallBottom + (Number(wall.baseHeight) || 0), top: own > fdn.wallTop - 0.5 ? Math.max(own, fdn.wallTop) : own };
      }
      if (view !== 'plan') return null;
      const level = stack.floors.find(l => Number(l.id) === Number(wall.levelId));
      if (!level) return null;
      const own = Number(wall.topHeight);
      const storeyFt = level.wallTop - level.floorTop;
      const top = Number.isFinite(own) && own > 0 && own < Math.min(storeyFt, 8) - 0.25
        ? level.floorTop + (Number(wall.baseHeight) || 0) + own : level.wallTop;
      return { wall, bottom: Math.min(level.floorBottom, level.floorTop), top };
    }).filter(b => b && b.top - b.bottom > SAME_POINT_FT);
    const deckStairSeenClip = (stair, piece) => {
      const cs = DS.corners(stair, piece.solid);
      const us = cs.map(projU), ys = cs.map(p => p.y);
      const lo = Math.min(...us), hi = Math.max(...us), yLo = Math.min(...ys), yHi = Math.max(...ys);
      const near = Math.max(0.05, Math.min(...cs.map(depthOf)) - 0.01);
      const cuts = [yLo, yHi, ...blockers.flatMap(b => [b.bottom, b.top]).filter(y => y > yLo && y < yHi)]
        .sort((a, b) => a - b);
      const rects = [];
      for (let k = 0; k + 1 < cuts.length; k += 1) {
        const bot = k === 0 ? -1e6 : cuts[k], top = k + 2 === cuts.length ? 1e6 : cuts[k + 1];
        if (!(cuts[k + 1] - cuts[k] > 1e-6)) continue;
        const mid = (cuts[k] + cuts[k + 1]) / 2;
        const walls = wallsBetween(blockers.filter(b => b.bottom <= mid && b.top >= mid).map(b => b.wall),
          axis, cut, dir, lo, hi, near + 0.01);
        const spans = walls.length ? seenSpans(cut, axis, dir, lo, hi, near, (pt, d) => sightBlocked(pt, d, dir, walls)) : [{ lo, hi }];
        spans.forEach(sp => open.forEach(r => {
          const a = Math.max(sp.lo, r.lo), b = Math.min(sp.hi, r.hi);
          const rb = Math.max(r.bottom, bot), rt = Math.min(r.top, top);
          if (!(b - a > 1e-6) || !(rt - rb > 1e-6)) return;
          const xa = Math.max(-1e5, Math.min(X(a), X(b))), xb = Math.min(1e5, Math.max(X(a), X(b)));
          const ya = Math.max(-1e5, Math.min(Y(rt), Y(rb))), yb = Math.min(1e5, Math.max(Y(rt), Y(rb)));
          if (xb - xa > 0.01 && yb - ya > 0.01) rects.push([xa, ya, xb, yb]);
        }));
      }
      return rects;
    };
    builds.forEach(({ stair, solids }) => {
      let shown = 0;
      const cutFaces = [], past = [];
      solids.forEach(sol => {
        const ds = DS.corners(stair, sol).map(depthOf);
        if (Math.max(...ds) < -1e-6) return;
        if (Math.min(...ds) > 1e-6) { past.push(sol); return; }
        const face = DS.sliceSolid(stair, sol, cut.startPt, axis);
        if (face) cutFaces.push({ part: sol.part, poly: face.map(p => ({ u: u0 + p.s, y: p.y })) });
      });
      // Seen past the cut, far first -- and only where no wall of the house
      // stands between it and the cut (jb, 2 Dec 2026, TIMBER S2: "the back
      // deck stairs are showing in the section").
      DS.seen(stair, past, p => ({ u: projU(p), d: -depthOf(p) })).forEach(piece => {
        const clip = deckStairSeenClip(stair, piece);
        if (!clip.length) return;
        shown += 1;
        {
          ctx.save();
          ctx.beginPath();
          clip.forEach(([xa, ya, xb, yb]) => ctx.rect(xa, ya, xb - xa, yb - ya));
          ctx.clip();
          ctx.setLineDash([]);
          ctx.lineWidth = 0.75;
          ctx.strokeStyle = weight(C.ink, 0.6);
          piece.polys.forEach(poly => {
            if (poly.length < 3) return;
            polyPath(poly);
            ctx.fillStyle = C.face;
            ctx.fill();
            ctx.fillStyle = DECK_STAIR_SHADE(C, piece.part);
            ctx.fill();
            ctx.stroke();
          });
          ctx.restore();
        }
      });
      // Sliced, over everything else of it.
      cutFaces.forEach(({ part, poly }) => {
        polyPath(poly);
        ctx.fillStyle = C.face;
        ctx.fill();
        ctx.fillStyle = part === 'pad' ? weight(C.ink, 0.3) : weight(C.ink, 0.45);
        ctx.fill();
        ctx.setLineDash([]);
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = INK;
        ctx.stroke();
      });
      if (cutFaces.length || shown) says.push({ id: stair.id, cut: cutFaces.map(f => f.part), seen: shown });
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-deck-stairs', JSON.stringify(says));
  }

  // ── A DECK SKIRT, CUT OR SEEN BEYOND (jb, 2 Dec 2026) ─────────────────
  //
  // A board the line passes through is sliced: the 1 1/2" of it, from the
  // deck's underside down to 2" over grade, the cut deck wood's dark grey,
  // standing 1/2" in under the deck's edge. One past the cut is seen: its
  // face in the deck's light grey, under whatever the cut slices.
  function drawSectionDeckSkirts(env, ctx, cut, axis, stack, X, Y, C, INK, cutSolids = []) {
    let builds = [];
    try { builds = deckSkirtBuilds(env, stack); } catch (e) { builds = []; }
    const says = [];
    // What a post behind them is hidden by (drawSectionPosts): each board
    // as it stands on the sheet, at the depth of its middle.
    const boxes = [];
    if (!builds.length) {
      if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-deck-skirts', '[]');
      return boxes;
    }
    const SK = window.DraftDeckSkirt;
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const u0 = projU(cut.startPt);
    const grade = Number.isFinite(stack.foundation?.grade) ? stack.foundation.grade : -Infinity;
    const cutBoxes = (cutSolids || []).slice();
    const openOf = boxes => {
      let open = [{ lo: -1e6, hi: 1e6, bottom: -1e6, top: 1e6 }];
      boxes.forEach(box => {
        open = open.flatMap(r => {
          if (box.hi <= r.lo || box.lo >= r.hi || box.top <= r.bottom || box.bottom >= r.top) return [r];
          const out = [];
          if (box.lo > r.lo) out.push({ ...r, hi: box.lo });
          if (box.hi < r.hi) out.push({ ...r, lo: box.hi });
          const lo = Math.max(r.lo, box.lo), hi = Math.min(r.hi, box.hi);
          if (box.bottom > r.bottom) out.push({ lo, hi, bottom: r.bottom, top: box.bottom });
          if (box.top < r.top) out.push({ lo, hi, bottom: box.top, top: r.top });
          return out;
        });
      });
      return open;
    };
    const open = openOf(cutBoxes);
    builds.forEach(({ deck, solids }) => {
      const cutSpans = [], past = [];
      solids.forEach(sol => {
        const ds = sol.ring.map(depthOf);
        if (Math.max(...ds) < -1e-6) return;
        const bottom = Math.max(sol.y0, grade);
        if (!(sol.y1 - bottom > 1e-4)) return;
        if (Math.min(...ds) > 1e-6) {
          past.push({ sol, bottom, depth: Math.min(...ds) });
          const us = sol.ring.map(projU);
          boxes.push({ lo: Math.min(...us), hi: Math.max(...us), bottom, top: sol.y1,
            depth: (Math.min(...ds) + Math.max(...ds)) / 2 });
          return;
        }
        const hit = SK.sliceRing(sol.ring, cut.startPt, axis);
        if (!hit) return;
        // Along the line carried past both its ends, as the deck's own band
        // is (deckRuns, jb 2 Dec 2026: the deck "all the way").
        cutSpans.push({ lo: u0 + hit[0], hi: u0 + hit[1], bottom, top: sol.y1 });
        boxes.push({ lo: u0 + hit[0], hi: u0 + hit[1], bottom, top: sol.y1, depth: 0 });
      });
      // Seen past the cut, far first.
      past.sort((p, q) => q.depth - p.depth).forEach(({ sol, bottom }) => {
        const us = sol.ring.map(projU);
        const lo = Math.min(...us), hi = Math.max(...us);
        if (hi - lo < 1e-4) return;
        open.forEach(r => {
          const xa = Math.max(-1e5, X(Math.max(r.lo, lo))), xb = Math.min(1e5, X(Math.min(r.hi, hi)));
          const ya = Math.max(-1e5, Y(Math.min(r.top, sol.y1))), yb = Math.min(1e5, Y(Math.max(r.bottom, bottom)));
          if (!(xb - xa > 0.01) || !(yb - ya > 0.01)) return;
          ctx.save();
          ctx.beginPath(); ctx.rect(xa, ya, xb - xa, yb - ya); ctx.clip();
          const x0 = X(lo), x1 = X(hi), yT = Y(sol.y1), yB = Y(bottom);
          ctx.setLineDash([]);
          ctx.fillStyle = C.face; ctx.fillRect(x0, yT, x1 - x0, yB - yT);
          ctx.fillStyle = DECK_SHADE(C); ctx.fillRect(x0, yT, x1 - x0, yB - yT);
          ctx.lineWidth = 0.75; ctx.strokeStyle = weight(C.ink, 0.6);
          ctx.strokeRect(x0, yT, x1 - x0, yB - yT);
          ctx.restore();
        });
      });
      // Sliced, over everything else of it.
      cutSpans.forEach(s => {
        const x0 = X(s.lo), x1 = X(s.hi), yT = Y(s.top), yB = Y(s.bottom);
        ctx.setLineDash([]);
        ctx.fillStyle = C.face; ctx.fillRect(x0, yT, x1 - x0, yB - yT);
        ctx.fillStyle = weight(C.ink, 0.45); ctx.fillRect(x0, yT, x1 - x0, yB - yT);
        ctx.lineWidth = 1.25; ctx.strokeStyle = INK;
        ctx.strokeRect(x0, yT, x1 - x0, yB - yT);
      });
      if (cutSpans.length || past.length) {
        says.push({ id: deck.id || null, cut: cutSpans.map(s => ({ lo: Number(s.lo.toFixed(4)), hi: Number(s.hi.toFixed(4)),
          top: Number(s.top.toFixed(4)), bottom: Number(s.bottom.toFixed(4)) })), seen: past.length });
      }
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-deck-skirts', JSON.stringify(says));
    return boxes;
  }

  // ── A WINDOW WELL CUT BY THE SECTION (jb, 2 Dec 2026) ─────────────────
  //
  // "sections if they cut through": each of its solids the line passes
  // through, sliced. The well's open inside is cleared down to the rock
  // fill (the grade line runs across the hole it is dug in), the fill is
  // grey and stippled, the drain pipe a strip from the fill down to the
  // footing tile, and the three 1 1/2" walls the deck's wood, cut.
  function drawSectionWindowWells(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, INK) {
    const WW = window.DraftWindowWells;
    let builds = [];
    try { builds = WW ? windowWellBuilds(env, stack) : []; } catch (e) { builds = []; }
    const says = [];
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    const u0 = projU(cut.startPt);
    const sA = 0, sB = projU(cut.endPt) - u0;
    const sLo = Math.min(sA, sB) - 1e-6, sHi = Math.max(sA, sB) + 1e-6;
    const slice = ring => {
      const hit = WW.sliceRing(ring, cut.startPt, axis);
      if (!hit) return null;
      const a = Math.max(hit[0], sLo), b = Math.min(hit[1], sHi);
      return b - a > 1e-6 ? [u0 + a, u0 + b] : null;
    };
    const covers = [];
    builds.forEach(b => {
      const lay = b.lay;
      const cutParts = [];
      const hole = slice(b.plan.inside);
      // WHAT THE WELL STANDS IN FRONT OF (jb, 3 Dec 2026): its walls, its
      // fill and the hole between, top to the foot of the fill.
      const body = [hole, ...b.solids.filter(sol => sol.part !== 'pipe').map(sol => slice(sol.ring))].filter(Boolean);
      if (body.length) {
        const low = Math.min(...b.solids.filter(sol => sol.part !== 'pipe').map(sol => sol.y0));
        covers.push({ lo: Math.min(...body.map(sp => sp[0])), hi: Math.max(...body.map(sp => sp[1])),
          bottom: Number.isFinite(low) ? low : lay.fillTopFt, top: lay.topFt });
      }
      if (hole && lay.topFt > lay.fillTopFt) {
        ctx.fillStyle = C.ground;
        ctx.fillRect(X(hole[0]), Y(lay.topFt + 0.05), (hole[1] - hole[0]) * pxPerFt, (lay.topFt + 0.05 - lay.fillTopFt) * pxPerFt);
      }
      const order = { fill: 0, pipe: 1, wall: 2 };
      b.solids.slice().sort((p, q) => order[p.part] - order[q.part]).forEach(sol => {
        const span = slice(sol.ring);
        if (!span) return;
        const x = X(span[0]), wid = (span[1] - span[0]) * pxPerFt, y = Y(sol.y1), hgt = (sol.y1 - sol.y0) * pxPerFt;
        ctx.save();
        ctx.setLineDash([]);
        if (sol.part === 'fill') {
          ctx.fillStyle = C.ground; ctx.fillRect(x, y, wid, hgt);
          ctx.fillStyle = weight(C.ink, 0.12); ctx.fillRect(x, y, wid, hgt);
          // THE ROCK: a scatter of small stones.
          ctx.beginPath(); ctx.rect(x, y, wid, hgt); ctx.clip();
          ctx.fillStyle = weight(C.ink, 0.6);
          const step = Math.max(3, 0.12 * pxPerFt);
          for (let gx = x + step / 2; gx < x + wid; gx += step) {
            for (let gy = y + step / 2; gy < y + hgt; gy += step) {
              const j = ((Math.round(gx * 7 + gy * 3) % 5) + 5) % 5;
              ctx.beginPath(); ctx.arc(gx + (j - 2) * 0.6, gy + ((j * 3) % 5 - 2) * 0.6, 0.7 + j * 0.15, 0, Math.PI * 2); ctx.fill();
            }
          }
          ctx.restore(); ctx.save();
          ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.strokeRect(x, y, wid, hgt);
        } else if (sol.part === 'pipe') {
          ctx.fillStyle = C.ground; ctx.fillRect(x, y, wid, hgt);
          ctx.lineWidth = 1; ctx.strokeStyle = INK;
          ctx.beginPath();
          ctx.moveTo(x, y); ctx.lineTo(x, y + hgt); ctx.moveTo(x + wid, y); ctx.lineTo(x + wid, y + hgt);
          ctx.moveTo(x, y); ctx.lineTo(x + wid, y);
          ctx.stroke();
        } else {
          ctx.fillStyle = C.face; ctx.fillRect(x, y, wid, hgt);
          ctx.fillStyle = DECK_SHADE(C); ctx.fillRect(x, y, wid, hgt);
          ctx.lineWidth = 1.25; ctx.strokeStyle = INK; ctx.strokeRect(x, y, wid, hgt);
        }
        ctx.restore();
        cutParts.push(sol.part);
      });
      if (cutParts.length) says.push({ id: b.well.id, cut: cutParts, topFt: Number(lay.topFt.toFixed(4)),
        fillTopFt: Number(lay.fillTopFt.toFixed(4)), bottomFt: Number(lay.bottomFt.toFixed(4)),
        tileFt: lay.tileFt == null ? null : Number(lay.tileFt.toFixed(4)) });
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-window-wells', JSON.stringify(says));
    return covers;
  }

  // ── A WALL SEEN BEYOND THE CUT (jb, 2 Dec 2026) ───────────────────────
  //
  // TIMBER S4: "the deck, and stub walls and roof in the distance don't
  // show". A section drew only the walls it slices. NOW EVERY WALL OF A
  // STOREY THE CUT DOES NOT SLICE, past the cut, is drawn as seen: its
  // outline from its floor to its top, in the light line of everything
  // beyond, filled with the ground so what stands behind it is covered.
  // Only the stretches no nearer wall of its storey stands in front of are
  // drawn (the fixtures' and doors' 2" sight test, through doorways), and
  // never over what the cut slices. A wall running away from the cut shows
  // its end. Farthest first. A wall shorter than its storey (a stub, a
  // knee wall) stands at its own height; garage walls on their bearing.
  function drawSectionWallsBeyond(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, cutSolids, crossings, fdn) {
    const says = [];
    const walls = typeof env.walls === 'function' ? env.walls() || [] : [];
    const crossed = new Set((crossings || []).map(c => c.wall));
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    const open = openPastCut(cutSolids);
    const doorsOn = new Map();
    (typeof env.fenestrations === 'function' ? env.fenestrations() || [] : []).forEach(o => {
      if (!o || o.type !== 'door') return;
      if (!doorsOn.has(o.wallId)) doorsOn.set(o.wallId, []);
      doorsOn.get(o.wallId).push(o);
    });
    const garages = {};
    const SEEN = weight(C.ink, 0.6);
    const items = [];
    walls.forEach(wall => {
      if (!wall || !wall.start || !wall.end || (wall.view || 'plan') !== 'plan' || crossed.has(wall)) return;
      let level = stack.floors.find(l => Number(l.id) === Number(wall.levelId));
      if (!level) return;
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      if (!(len > SAME_POINT_FT)) return;
      const ux = (wall.end.x - wall.start.x) / len, uz = (wall.end.z - wall.start.z) / len;
      const t = railHalfThickFt(wall) * 2;
      const offs = geo().wallFaceOffsets ? geo().wallFaceOffsets(wall, t) : { startOff: -t / 2, endOff: t / 2 };
      const corners = [wall.start, wall.end].flatMap(p => [offs.startOff, offs.endOff]
        .map(o => ({ x: p.x - uz * o, z: p.z + ux * o })));
      const ds = corners.map(depthOf);
      if (!(Math.min(...ds) > 0.01)) return;
      const us = corners.map(projU);
      const garage = garageOfWall(wall, env, garages);
      const bottom = garage && fdn ? garageBearing(env, fdn, garage) : level.floorTop;
      // A thickened edge garage's plate stands off its slab (garageLevel).
      if (garage) level = garageLevel(env, stack, level, garage);
      const own = Number(wall.topHeight);
      const storeyFt = level.wallTop - level.floorTop;
      // 8'-0" reads as the storey's own height (storey-heights-from-walls):
      // only a wall under that is short.
      const top = Number.isFinite(own) && own > 0 && own < Math.min(storeyFt, 8) - 0.25
        ? level.floorTop + (Number(wall.baseHeight) || 0) + own : level.wallTop;
      if (!(top - bottom > SAME_POINT_FT)) return;
      items.push({ wall, level, near: Math.min(...ds), lo: Math.min(...us), hi: Math.max(...us), bottom, top });
    });
    items.sort((a, b) => b.near - a.near);
    const short = new Set(walls.filter(w => {
      const lv = w && stack.floors.find(l => Number(l.id) === Number(w.levelId));
      const own = Number(w && w.topHeight);
      return lv && Number.isFinite(own) && own > 0 && own < Math.min(lv.wallTop - lv.floorTop, 8) - 0.25;
    }));
    ctx.save();
    ctx.setLineDash([]);
    items.forEach(it => {
      // A wall shorter than its storey hides only what is under its top:
      // the painting, far to near and filled, does that; it is no blocker.
      const blockers = walls.filter(w => w !== it.wall && Number(w.levelId) === Number(it.wall.levelId)
        && (w.view || 'plan') === 'plan' && w.start && w.end && !short.has(w));
      const between = wallsBetween(blockers, axis, cut, dir, it.lo, it.hi, it.near);
      const spans = between.length ? seenSpans(cut, axis, dir, it.lo, it.hi, Math.max(0.05, it.near - 0.01),
        (pt, d) => sightBlockedPastDoorways(pt, d, dir, between, doorsOn)) : [{ lo: it.lo, hi: it.hi }];
      if (!spans.length) return;
      ctx.save();
      if (!clipSeen(ctx, X, Y, spans, open, it.bottom, it.top + 0.05)) { ctx.restore(); return; }
      const xa = X(it.lo), xb = X(it.hi), yt = Y(it.top), yb = Y(it.bottom);
      const l = Math.min(xa, xb), w = Math.abs(xb - xa);
      ctx.fillStyle = C.ground;
      ctx.fillRect(l, yt, w, yb - yt);
      ctx.strokeStyle = SEEN; ctx.lineWidth = 1;
      // ONE FACE, ONE OUTLINE (jb, 3 Dec 2026, TIMBER S4: "the stub wall
      // has lines on it, all the same surface shouldn't show those lines").
      // The 2 ft stub and the 1 ft return beside it are two walls in one
      // plane, and the side wall running away behind them showed its end
      // through: an end is not drawn where another wall of the storey runs
      // on from it in the same plane or stands across it, as near or nearer.
      const lEdge = !beyondEdgeHidden(items, it, Math.min(it.lo, it.hi), -1);
      const rEdge = !beyondEdgeHidden(items, it, Math.max(it.lo, it.hi), 1);
      ctx.beginPath();
      if (lEdge) { ctx.moveTo(l, yb); ctx.lineTo(l, yt); } else ctx.moveTo(l, yt);
      ctx.lineTo(l + w, yt);
      if (rEdge) ctx.lineTo(l + w, yb);
      ctx.stroke();
      ctx.restore();
      says.push({ id: it.wall.id, lo: Number(it.lo.toFixed(3)), hi: Number(it.hi.toFixed(3)),
        near: Number(it.near.toFixed(3)), ...(lEdge && rEdge ? {} : { edges: [lEdge, rEdge] }),
        bottom: Number(it.bottom.toFixed(4)), top: Number(it.top.toFixed(4)),
        spans: spans.map(sp => [Number(sp.lo.toFixed(3)), Number(sp.hi.toFixed(3))]) });
    });
    ctx.restore();
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-walls-beyond', JSON.stringify(says));
  }

  // Is the end of a wall seen beyond, at station u, not an edge on the
  // sheet? `side` is the way out of the wall from that end (-1 its low end,
  // +1 its high end). Hidden where another wall of the same storey, as tall
  // and no farther off, either stands across u or runs on from it in the
  // same plane (within 1/2" of the same depth) -- one face, no seam.
  const BEYOND_PLANE_FT = 0.5 / 12;
  function beyondEdgeHidden(items, it, u, side) {
    const tol = 0.01;
    return items.some(o => {
      if (o === it || Number(o.wall.levelId) !== Number(it.wall.levelId)) return false;
      if (o.near > it.near + BEYOND_PLANE_FT) return false;
      if (o.bottom > it.bottom + tol || o.top < it.top - tol) return false;
      const lo = Math.min(o.lo, o.hi), hi = Math.max(o.lo, o.hi);
      if (lo < u - tol && hi > u + tol) return true;
      if (Math.abs(o.near - it.near) > BEYOND_PLANE_FT) return false;
      return side < 0 ? Math.abs(hi - u) <= tol && lo < u - tol : Math.abs(lo - u) <= tol && hi > u + tol;
    });
  }

  // ── A FOUNDATION STUB SEEN BEYOND THE CUT (jb, 3 Dec 2026) ─────────────
  //
  // TIMBER S4: "the 2ft stub wall that sticks out the front doesn't show
  // properly. its cut up and the deck in front etc.. maybe could show the
  // dotted lines for the stub wall foundation". Then: "the window well is in
  // front of the stub wall so it will 'cover over' the stub wall at that
  // location and under you will see the dotted lines below the window well",
  // in the same line weight.
  //
  // A section drew no foundation wall it did not slice, so under the stub's
  // framing there was nothing and the deck behind it showed through. NOW A
  // FOUNDATION WALL WITH A FREE END -- a stub out past the house -- seen
  // past the cut is drawn, run on along its face through the walls it lines
  // up with until a wall turns toward the cut (TIMBER: the 2 ft stub and the
  // 1 ft return to the house corner, one face):
  //   * out of the ground, grade to where the framing above stands on it
  //     (the floor, when a wall of the first storey stands on its line; the
  //     top of the concrete when none does), in the seen line, filled so a
  //     deck farther off does not show through, with the top of the concrete
  //     across it -- the elevation's line where the concrete meets the
  //     finish;
  //   * in the ground, its sides and its footing dotted, in the same line;
  //   * never over what the cut slices, a cut footing, a window well the cut
  //     passes, or a deck band nearer than it at that station.
  // A stub wholly behind a nearer one (TIMBER's back stub, behind the front
  // one) is not drawn twice.
  function drawSectionStubFoundations(env, ctx, cut, axis, stack, X, Y, C, blocks, crossings, decks) {
    const says = [];
    const say = () => { if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-stub-foundations', JSON.stringify(says)); };
    const fdn = stack.foundation;
    if (!fdn || !Number.isFinite(fdn.wallBottom)) { say(); return; }
    const all = typeof env.walls === 'function' ? env.walls() || [] : [];
    const fdnWalls = all.filter(w => w && w.start && w.end && (w.view || 'plan') === 'foundation'
      && Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z) > SAME_POINT_FT);
    if (!fdnWalls.length) { say(); return; }
    const crossed = new Set((crossings || []).map(c => c.wall));
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    const TOL = 0.02;
    const same = (p, q) => Math.hypot(p.x - q.x, p.z - q.z) < TOL;
    const onBody = (p, w) => {
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, len2 = dx * dx + dz * dz;
      const t = ((p.x - w.start.x) * dx + (p.z - w.start.z) * dz) / len2;
      if (t < -1e-6 || t > 1 + 1e-6) return false;
      return Math.hypot(w.start.x + dx * t - p.x, w.start.z + dz * t - p.z) < TOL;
    };
    const unit = w => {
      const len = Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z);
      return { x: (w.end.x - w.start.x) / len, z: (w.end.z - w.start.z) / len };
    };
    const inLine = (a, b) => { const p = unit(a), q = unit(b); return Math.abs(p.x * q.z - p.z * q.x) < 1e-3; };
    const others = (w, p) => fdnWalls.filter(o => o !== w && onBody(p, o));
    const corners = w => {
      const len = Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z);
      const ux = (w.end.x - w.start.x) / len, uz = (w.end.z - w.start.z) / len;
      const t = railHalfThickFt(w) * 2;
      const offs = geo().wallFaceOffsets ? geo().wallFaceOffsets(w, t) : { startOff: -t / 2, endOff: t / 2 };
      return [w.start, w.end].flatMap(p => [offs.startOff, offs.endOff].map(o => ({ x: p.x - uz * o, z: p.z + ux * o })));
    };
    // OUT PAST THE HOUSE: a stub whose free end is inside the foundation's
    // own slab is a wall in the basement (a tee), seen in the open, and is
    // not this. A drawing with no slab outline draws none.
    const slabs = (typeof env.floors === 'function' ? env.floors() || [] : [])
      .filter(f => f && Number(f.levelId) === Number(fdnWalls[0].levelId) && (f.view || 'plan') === 'foundation'
        && (f.points || []).length >= 3);
    const inside = (p, pts) => {
      let inn = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
        const a = pts[i], b = pts[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inn = !inn;
      }
      return inn;
    };
    const outPast = p => slabs.length > 0 && !slabs.some(f => inside(p, f.points));
    // Each stub, run on from its fixed end along its face.
    const chains = [];
    const used = new Set();
    fdnWalls.forEach(stub => {
      if (used.has(stub) || crossed.has(stub)) return;
      const free = [stub.start, stub.end].filter(p => !others(stub, p).length);
      if (free.length !== 1 || !outPast(free[0])) return;
      const chain = [stub];
      let w = stub, at = same(free[0], stub.start) ? stub.end : stub.start;
      for (let k = 0; k < 12; k += 1) {
        const meet = others(w, at);
        // A wall turning toward the cut here ends the face.
        const turnsNear = meet.some(o => !inLine(o, w) && [o.start, o.end].some(q => !same(q, at) && depthOf(q) < depthOf(at) - TOL));
        if (turnsNear) break;
        const next = meet.find(o => inLine(o, w) && !chain.includes(o) && (same(o.start, at) || same(o.end, at)));
        if (!next || crossed.has(next)) break;
        // Only while the face it shows the cut is still out of the house.
        const n = unit(next), nx = -n.z, nz = n.x;
        const facing = nx * dir.x + nz * dir.z;
        if (Math.abs(facing) < 0.2) break;
        const sgn = facing > 0 ? 1 : -1;   // toward the cut
        const half = railHalfThickFt(next) + 0.05;
        const mid = { x: (next.start.x + next.end.x) / 2 + sgn * nx * half, z: (next.start.z + next.end.z) / 2 + sgn * nz * half };
        if (!outPast(mid)) break;
        chain.push(next);
        w = next; at = same(next.start, at) ? next.end : next.start;
      }
      const pts = chain.flatMap(corners);
      const ds = pts.map(depthOf);
      if (!(Math.min(...ds) > 0.01)) return;
      chain.forEach(c => used.add(c));
      const us = pts.map(projU);
      chains.push({ chain, near: Math.min(...ds), mid: (Math.min(...ds) + Math.max(...ds)) / 2, lo: Math.min(...us), hi: Math.max(...us) });
    });
    if (!chains.length) { say(); return; }
    chains.sort((a, b) => a.near - b.near);
    const grade = Number.isFinite(fdn.grade) ? fdn.grade : null;
    const SEEN = weight(C.ink, 0.6);
    const FO = window.DraftFootingOutline;
    let footRects = [];
    try {
      footRects = FO && FO.footingRects ? FO.footingRects({ walls: fdnWalls, levelId: fdnWalls[0].levelId,
        footingWidthIn: () => Number(fdn.footingWidthIn) || 20 }) : [];
    } catch (e) { footRects = []; }
    const firstStorey = stack.floors.slice().sort((a, b) => a.floorTop - b.floorTop)
      .find(l => l.floorTop > fdn.wallTop - SAME_POINT_FT);
    const drawn = [];
    chains.forEach(ch => {
      // Wholly behind a nearer stub already drawn: not drawn again.
      if (drawn.some(d => d.lo <= ch.lo + TOL && d.hi >= ch.hi - TOL)) return;
      const base = fdn.wallBottom + Math.min(...ch.chain.map(w => Number(w.baseHeight) || 0));
      const concTop = Math.min(fdn.wallBottom + Math.max(...ch.chain.map(w => Number(w.topHeight) || 0)),
        fdn.wallTop - houseSillPlateFt());
      if (!(concTop - base > SAME_POINT_FT)) return;
      // The framing that stands on it: a wall of the first storey along its line.
      const standsOn = firstStorey && all.some(w => w && w.start && w.end && (w.view || 'plan') === 'plan'
        && Number(w.levelId) === Number(firstStorey.id)
        && ch.chain.some(f => inLine(f, w) && (onBody(w.start, f) || onBody(w.end, f) || onBody(f.start, w) || onBody(f.end, w))
          && !(same(w.start, f.end) && !onBody(w.end, f) && !onBody(f.start, w))
          && !(same(w.end, f.start) && !onBody(w.start, f) && !onBody(f.end, w))
          && !(same(w.start, f.start) && !onBody(w.end, f) && !onBody(f.end, w))
          && !(same(w.end, f.end) && !onBody(w.start, f) && !onBody(f.start, w))));
      const faceTop = standsOn ? firstStorey.floorTop : concTop;
      // Its footing, as the plan draws it.
      const fr = footRects.filter(r => ch.chain.includes(r.wall));
      const bearing = ch.chain.every(w => bearsOnFooting(w));
      const fus = fr.flatMap(r => r.ring.map(projU));
      const foot = bearing && fus.length ? { lo: Math.min(...fus), hi: Math.max(...fus),
        bottom: base - (Number(fdn.footingIn) || 0) / 12, top: base } : null;
      // A deck band nearer than the stub at a station stays in front of it.
      const deckBoxes = [];
      (decks || []).forEach(deck => {
        const level = stack.floors.find(l => Number(l.id) === Number(deck.levelId));
        const pts = deck.points || [];
        if (!level || pts.length < 3) return;
        const spec = geo().deckSpec(deck);
        const top = level.floorTop - spec.dropFt, bottom = top - spec.thickFt;
        const nearAt = u => {
          let best = Infinity;
          pts.forEach((p, i) => {
            const q = pts[(i + 1) % pts.length];
            const ua = projU(p), ub = projU(q);
            if ((ua - u) * (ub - u) > 0 || Math.abs(ub - ua) < 1e-9) return;
            const t = (u - ua) / (ub - ua);
            best = Math.min(best, depthOf({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }));
          });
          return best;
        };
        const n = Math.max(3, Math.ceil((ch.hi - ch.lo) / (2 / 12)));
        const step = (ch.hi - ch.lo) / n;
        for (let i = 0; i < n; i += 1) {
          const u = ch.lo + (i + 0.5) * step;
          if (nearAt(u) < ch.near - TOL) deckBoxes.push({ lo: ch.lo + i * step, hi: ch.lo + (i + 1) * step, bottom, top });
        }
      });
      const open = openPastCut([...(blocks || []), ...deckBoxes]);
      const lo = ch.lo, hi = ch.hi;
      const allLo = foot ? Math.min(lo, foot.lo) : lo, allHi = foot ? Math.max(hi, foot.hi) : hi;
      // And only where no other foundation wall stands between it and the
      // cut (the house's own front wall, seen from inside the basement),
      // looked at from its middle: a stub running away from the cut meets
      // the house at its near end.
      // The footing shows past an end of the wall only where that end does.
      const between = wallsBetween(fdnWalls.filter(w => !ch.chain.includes(w)), axis, cut, dir, lo, hi, ch.mid);
      const spans = (between.length ? seenSpans(cut, axis, dir, lo, hi, Math.max(0.05, ch.mid),
        (pt, d) => sightBlocked(pt, d, dir, between)) : [{ lo, hi }])
        .map(sp => ({ lo: sp.lo <= lo + TOL ? allLo : sp.lo, hi: sp.hi >= hi - TOL ? allHi : sp.hi }));
      if (!spans.length) return;
      const openSeen = open.flatMap(r => spans.map(sp => ({ ...r, lo: Math.max(r.lo, sp.lo), hi: Math.min(r.hi, sp.hi) })))
        .filter(r => r.hi - r.lo > 1e-6);
      ctx.save();
      if (!clipSeen(ctx, X, Y, spans, open)) { ctx.restore(); return; }
      ctx.strokeStyle = SEEN; ctx.lineWidth = 1;
      const xl = Math.min(X(lo), X(hi)), xr = Math.max(X(lo), X(hi));
      const ground = grade != null ? grade : base;
      const shown = Math.max(ground, base);
      // Out of the ground: whole.
      if (faceTop > shown + SAME_POINT_FT) {
        ctx.setLineDash([]);
        const yT = Y(faceTop), yG = Y(shown);
        // Down to the grade line, not over it. Filled box by open box, not
        // through the clip alone: the DXF recorder (the DETAIL SNAPSHOT
        // camera) cuts away what a fill covers whatever the clip, and the
        // cut wall beside the stub is in the fill's square.
        ctx.fillStyle = C.ground;
        openSeen.forEach(r => {
          const a = Math.max(Math.min(lo, hi), r.lo), b = Math.min(Math.max(lo, hi), r.hi);
          const t = Math.min(faceTop, r.top), bt = Math.max(shown, r.bottom);
          if (!(b - a > 1e-6) || !(t - bt > 1e-6)) return;
          const xa = Math.min(X(a), X(b)), xb = Math.max(X(a), X(b));
          const ya = Y(t), yb = Math.min(Y(bt), yG - 1);
          if (xb - xa > 0.01 && yb - ya > 0.01) ctx.fillRect(xa, ya, xb - xa, yb - ya);
        });
        ctx.beginPath();
        ctx.moveTo(xl, yG); ctx.lineTo(xl, yT);
        ctx.moveTo(xr, yG); ctx.lineTo(xr, yT);
        if (standsOn && faceTop > concTop + SAME_POINT_FT && concTop > shown + SAME_POINT_FT) {
          ctx.moveTo(xl, Y(concTop)); ctx.lineTo(xr, Y(concTop));
        }
        if (!standsOn) { ctx.moveTo(xl, yT); ctx.lineTo(xr, yT); }
        ctx.stroke();
      }
      // In the ground: dotted.
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      const hidTop = Math.min(shown, Math.max(faceTop, base));
      if (hidTop > base + SAME_POINT_FT) {
        ctx.moveTo(xl, Y(hidTop)); ctx.lineTo(xl, Y(base));
        ctx.moveTo(xr, Y(hidTop)); ctx.lineTo(xr, Y(base));
      }
      if (foot) {
        const fl = Math.min(X(foot.lo), X(foot.hi)), frx = Math.max(X(foot.lo), X(foot.hi));
        const yB = Y(foot.bottom), yTop = Y(foot.top);
        ctx.moveTo(fl, yTop); ctx.lineTo(fl, yB); ctx.lineTo(frx, yB); ctx.lineTo(frx, yTop);
        if (fl < xl - 0.5) { ctx.moveTo(fl, yTop); ctx.lineTo(xl, yTop); }
        if (frx > xr + 0.5) { ctx.moveTo(xr, yTop); ctx.lineTo(frx, yTop); }
      } else if (hidTop > base + SAME_POINT_FT) {
        ctx.moveTo(xl, Y(base)); ctx.lineTo(xr, Y(base));
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      drawn.push(ch);
      const r4 = v => Number(v.toFixed(4));
      says.push({ walls: ch.chain.map(w => w.id), lo: r4(lo), hi: r4(hi), near: r4(ch.near), base: r4(base),
        concTop: r4(concTop), faceTop: r4(faceTop), grade: grade == null ? null : r4(grade),
        footing: foot ? { lo: r4(foot.lo), hi: r4(foot.hi), bottom: r4(foot.bottom) } : null,
        deckInFront: deckBoxes.length > 0, spans: spans.map(sp => [r4(sp.lo), r4(sp.hi)]) });
    });
    say();
  }

  // ── A DECK SEEN BEYOND THE CUT (jb, 2 Dec 2026) ───────────────────────
  //
  // TIMBER S4: "the deck ... in the distance don't show". A deck the line
  // reaches is drawn as its band (above); one wholly past it was not drawn
  // at all, though its railing, its stair and its piers were. NOW ITS EDGE
  // IS DRAWN AS SEEN: the band of its joists and sheathing across its whole
  // width, in the light line, where no wall of its storey stands between it
  // and the cut, never over what the cut slices.
  function drawSectionDecksBeyond(env, ctx, cut, axis, stack, X, Y, C, cutSolids, decks, drawnIds) {
    const says = [];
    const walls = typeof env.walls === 'function' ? env.walls() || [] : [];
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    const open = openPastCut(cutSolids);
    const SEEN = weight(C.ink, 0.6);
    const items = (decks || []).filter(deck => !drawnIds.has(deck.id || null) && (deck.points || []).length >= 3).map(deck => {
      const level = stack.floors.find(l => Number(l.id) === Number(deck.levelId));
      if (!level) return null;
      const ds = deck.points.map(depthOf);
      if (!(Math.min(...ds) > 0.01)) return null;
      const us = deck.points.map(projU);
      const spec = geo().deckSpec(deck);
      const top = level.floorTop - spec.dropFt;
      return { deck, level, near: Math.min(...ds), lo: Math.min(...us), hi: Math.max(...us), top, bottom: top - spec.thickFt };
    }).filter(Boolean).sort((a, b) => b.near - a.near);
    ctx.save();
    ctx.setLineDash([]);
    items.forEach(it => {
      const blockers = walls.filter(w => Number(w.levelId) === Number(it.level.id) && (w.view || 'plan') === 'plan' && w.start && w.end);
      const between = wallsBetween(blockers, axis, cut, dir, it.lo, it.hi, it.near);
      const spans = between.length ? seenSpans(cut, axis, dir, it.lo, it.hi, Math.max(0.05, it.near - 0.01),
        (pt, d) => sightBlocked(pt, d, dir, between)) : [{ lo: it.lo, hi: it.hi }];
      if (!spans.length) return;
      ctx.save();
      if (!clipSeen(ctx, X, Y, spans, open, it.bottom - 0.05, it.top + 0.05)) { ctx.restore(); return; }
      const l = Math.min(X(it.lo), X(it.hi)), w = Math.abs(X(it.hi) - X(it.lo));
      ctx.fillStyle = C.ground;
      ctx.fillRect(l, Y(it.top), w, Y(it.bottom) - Y(it.top));
      ctx.strokeStyle = SEEN; ctx.lineWidth = 1;
      ctx.strokeRect(l, Y(it.top), w, Y(it.bottom) - Y(it.top));
      ctx.restore();
      says.push({ id: it.deck.id || null, lo: Number(it.lo.toFixed(3)), hi: Number(it.hi.toFixed(3)),
        top: Number(it.top.toFixed(4)), bottom: Number(it.bottom.toFixed(4)) });
    });
    ctx.restore();
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-decks-beyond', JSON.stringify(says));
  }

  // ── A ROOF SEEN BEYOND THE CUT (jb, 2 Dec 2026) ───────────────────────
  //
  // TIMBER S4: "doesn't show the front part of the roof that was added
  // (stub wall)". A section drew only the roofs its line crosses. NOW A
  // ROOF WHOLLY PAST THE CUT IS DRAWN AS SEEN: each of its faces, laid out
  // as an elevation would (its plan corners at their heights on the roof),
  // with the fascia board along each eave, in the light line and filled so
  // a face in front covers the one behind; farthest face first. Only where
  // no full-height wall of the storey it bears on stands between it and
  // the cut, and never over what the cut slices.
  // A roof's faces, kept while the roof is unchanged: its skeleton is the
  // dearest thing a section works out, and a roof seen beyond would work it
  // out again on every paint (the frame budget, model-html-cut-views).
  const seenRoofFacesCache = new WeakMap();
  function seenRoofFaces(roof) {
    const sig = JSON.stringify(roof);
    const hit = seenRoofFacesCache.get(roof);
    if (hit && hit.sig === sig) return hit.faces;
    const faces = geo().roofFaces(roof, geo().roofSkeleton(roof));
    seenRoofFacesCache.set(roof, { sig, faces });
    return faces;
  }
  // Of `walls`, only those that can stand between the cut and a thing
  // `depth` past it across u = lo..hi: a wall wholly to one side, or wholly
  // farther off, cannot hide any of it. Sight tests run every 2" across a
  // thing, so this keeps each to the few walls that matter.
  function wallsBetween(walls, axis, cut, dir, lo, hi, depth) {
    const sx = cut.startPt.x, sz = cut.startPt.z;
    return walls.filter(w => {
      const ua = w.start.x * axis.x + w.start.z * axis.z, ub = w.end.x * axis.x + w.end.z * axis.z;
      if (Math.max(ua, ub) < lo - 0.01 || Math.min(ua, ub) > hi + 0.01) return false;
      const da = -((w.start.x - sx) * dir.x + (w.start.z - sz) * dir.z);
      const db = -((w.end.x - sx) * dir.x + (w.end.z - sz) * dir.z);
      return Math.min(da, db) < depth && Math.max(da, db) > 0;
    });
  }

  function drawSectionRoofsBeyond(env, ctx, cut, axis, stack, X, Y, C, cutSolids, attics = []) {
    const says = [];
    const roofs = typeof env.roofs === 'function' ? env.roofs() || [] : [];
    const walls = typeof env.walls === 'function' ? env.walls() || [] : [];
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    const open = openPastCut(cutSolids);
    const SEEN = weight(C.ink, 0.6);
    const EDGE = 0.01;
    // A face the line crosses keeps only its part past the line.
    const pastCut = poly => {
      const out = [];
      poly.forEach((a, k) => {
        const b = poly[(k + 1) % poly.length];
        const da = depthOf(a) - EDGE, db = depthOf(b) - EDGE;
        if (da >= 0) out.push(a);
        if ((da >= 0) !== (db >= 0)) {
          const t = da / (da - db);
          out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
        }
      });
      return out.length >= 3 ? out : null;
    };
    const faces = [];
    roofs.forEach(roof => {
      const pts = roof.points || [];
      if (pts.length < 3) return;
      if (!(Math.max(...pts.map(depthOf)) > EDGE)) return;
      let list;
      try { list = seenRoofFaces(roof); } catch (e) { return; }
      if (!list || !list.length) return;
      const eave = roofEaveElev(roof, stack, env);
      const board = roofFasciaFt(roof);
      const at = pt => {
        const r = sectionRoofHeightAt(pt, roof, list);
        return eave + (Number.isFinite(r) ? r : 0);
      };
      // The storey it bears on: the one whose plate is nearest its eave.
      const level = stack.floors.slice().sort((a, b) => Math.abs(a.wallTop - eave) - Math.abs(b.wallTop - eave))[0];
      const blockers = level ? walls.filter(w => Number(w.levelId) === Number(level.id) && (w.view || 'plan') === 'plan' && w.start && w.end) : [];
      let any = false;
      list.forEach(face => {
        const poly = pastCut(face.points);
        if (!poly) return;
        // Heights from the whole face's plane (a clipped corner is inside it).
        const ring = poly.map(p => ({ u: projU(p), y: at(p) }));
        const c = poly.reduce((m, p) => ({ x: m.x + p.x / poly.length, z: m.z + p.z / poly.length }), { x: 0, z: 0 });
        const us = ring.map(p => p.u), ds = poly.map(depthOf);
        // Its eave board, where the eave lies past the line.
        let fascia = null;
        if (face.eave && face.eave.a && face.eave.b) {
          const eaveSeg = pastCut([face.eave.a, face.eave.b, face.eave.b]);
          const a = eaveSeg ? eaveSeg[0] : null, b = eaveSeg ? eaveSeg[eaveSeg.length - 1] : null;
          if (a && b && Math.abs(projU(b) - projU(a)) > SAME_POINT_FT) {
            fascia = { ua: projU(a), ub: projU(b), ya: at(a), yb: at(b) };
          }
        }
        faces.push({ roof, ring, fascia, board, blockers, depth: depthOf(c), near: Math.max(0.05, Math.min(...ds)),
          lo: Math.min(...us), hi: Math.max(...us), bottom: Math.min(...ring.map(p => p.y)) - board, top: Math.max(...ring.map(p => p.y)) });
        any = true;
      });
      if (any) says.push({ id: roof.id || null, eave: Number(eave.toFixed(4)) });
    });
    // AND THE PARAPETS PAST IT (jb, 2 Jan 2027), from the roof up to their
    // caps: a far one behind its roof's own slopes, a side one beside them.
    roofs.forEach(roof => {
      const list = geo().roofParapets ? geo().roofParapets(roof) : [];
      if (!list.length) return;
      const eave = roofEaveElev(roof, stack, env);
      list.forEach(p => {
        const poly = pastCut(p.quad);
        if (!poly) return;
        const us = poly.map(projU), ds = poly.map(depthOf), lo = Math.min(...us), hi = Math.max(...us);
        const bottom = eave + p.low, top = eave + p.top, cap = top - (geo().PARAPET_CAP_IN || 3) / 12;
        faces.push({ roof, ring: [{ u: lo, y: bottom }, { u: lo, y: top }, { u: hi, y: top }, { u: hi, y: bottom }], capAt: cap,
          fascia: null, board: 0, blockers: [], depth: Math.max(...ds), near: Math.max(0.05, Math.min(...ds)), lo, hi, bottom, top });
      });
    });
    faces.sort((a, b) => b.depth - a.depth);
    ctx.save();
    ctx.setLineDash([]);
    ctx.strokeStyle = SEEN; ctx.lineWidth = 1;
    faces.forEach(f => {
      const between = wallsBetween(f.blockers, axis, cut, dir, f.lo, f.hi, f.near);
      const spans = between.length
        ? seenSpans(cut, axis, dir, f.lo, f.hi, f.near, (pt, d) => sightBlocked(pt, d, dir, between))
        : [{ lo: f.lo, hi: f.hi }];
      if (!spans.length) return;
      ctx.save();
      if (!clipSeen(ctx, X, Y, spans, open, f.bottom - 0.05, f.top + 0.05)) { ctx.restore(); return; }
      attics.forEach(attic => {
        // Only an attic across this face's own reach clips it.
        const us = attic.map(p => p.u), ys = attic.map(p => p.y);
        if (Math.max(...us) <= f.lo || Math.min(...us) >= f.hi || Math.max(...ys) <= f.bottom || Math.min(...ys) >= f.top) return;
        ctx.beginPath();
        ctx.rect(-1e5, -1e5, 2e5, 2e5);
        attic.forEach((p, i) => (i ? ctx.lineTo(X(p.u), Y(p.y)) : ctx.moveTo(X(p.u), Y(p.y))));
        ctx.closePath();
        ctx.clip('evenodd');
      });
      ctx.beginPath();
      f.ring.forEach((p, i) => (i ? ctx.lineTo(X(p.u), Y(p.y)) : ctx.moveTo(X(p.u), Y(p.y))));
      ctx.closePath();
      ctx.fillStyle = C.ground; ctx.fill();
      ctx.stroke();
      if (f.capAt != null) {
        ctx.beginPath();
        ctx.moveTo(X(f.lo), Y(f.capAt)); ctx.lineTo(X(f.hi), Y(f.capAt));
        ctx.stroke();
      }
      if (f.fascia) {
        const { ua, ub, ya, yb } = f.fascia;
        ctx.beginPath();
        ctx.moveTo(X(ua), Y(ya)); ctx.lineTo(X(ub), Y(yb));
        ctx.lineTo(X(ub), Y(yb - f.board)); ctx.lineTo(X(ua), Y(ya - f.board)); ctx.closePath();
        ctx.fillStyle = C.ground; ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    });
    ctx.restore();
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-roofs-beyond', JSON.stringify(says));
  }

  // ── A DOOR SEEN BEYOND THE CUT (jb, 2 Dec 2026) ───────────────────────
  //
  // TIMBER S3, looking at the side wall from inside: "the EXTERIOR door is
  // showing on the section at the back wall section but it doesn't show the
  // door going out the side that i dropped down 14"". The back wall's door
  // is CUT, and drawSectionWall draws it as the gap in the wall. The side
  // door is in a wall the cut never touches -- the wall the section looks
  // at -- and nothing on a section drew a door that was only seen.
  //
  // NOW EACH DOOR IN AN OUTSIDE WALL FACING THE CUT IS DRAWN where it
  // stands (FROM FLOOR and all, on its 1/2" threshold as on the elevation):
  // its outline, its leaves and knob, in the lighter line of everything
  // beyond, only where no wall of its storey stands between it and the cut
  // (the fixtures' sight test), and only where nothing the cut slices
  // covers it (the framing's clip). Windows are not drawn.
  //
  // AND A DOOR IN A PARTITION TOO (jb, 2 Dec 2026, TIMBER S4: "the door
  // from staircase to the kitchen isn't showing on the section"). Once it
  // was outside walls only; now any door facing the cut is drawn, whatever
  // wall it hangs in, by the same sight test. The partition itself is not
  // drawn -- a section draws no wall it only sees -- so the door stands in
  // its frame lines as the outside doors do.
  function drawSectionDoorsBeyond(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, cutSolids = []) {
    if (typeof env.fenestrations !== 'function' || typeof env.walls !== 'function') return;
    const walls = env.walls() || [];
    const doors = (env.fenestrations() || []).filter(f => f && f.type === 'door' && !f.garage);
    const says = [];
    if (!doors.length) {
      if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-doors-beyond', '[]');
      return;
    }
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    const open = openPastCut(cutSolids);
    const garages = {};
    const doorsOn = new Map();
    (env.fenestrations() || []).forEach(o => {
      if (!o || o.type !== 'door') return;
      if (!doorsOn.has(o.wallId)) doorsOn.set(o.wallId, []);
      doorsOn.get(o.wallId).push(o);
    });
    const HEAD_FT = 6 + 10 / 12;
    const IN = pxPerFt / 12;
    const SEEN = weight(C.ink, 0.6);
    // FARTHEST FIRST: a door seen through a nearer partition's doorway is
    // covered where the nearer door stands in front of it.
    const midDepth = f => {
      const w = walls.find(x => x.id === f.wallId);
      if (!w || !w.start || !w.end) return 0;
      const l = Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z) || 1;
      return depthOf({ x: w.start.x + (w.end.x - w.start.x) * f.offset / l, z: w.start.z + (w.end.z - w.start.z) * f.offset / l });
    };
    ctx.save();
    ctx.setLineDash([]);
    doors.map(f => ({ f, d: midDepth(f) })).sort((a, b) => b.d - a.d).forEach(({ f }) => {
      const wall = walls.find(w => w.id === f.wallId);
      if (!wall || !wall.start || !wall.end || (wall.view || 'plan') !== 'plan') return;
      const level = stack.floors.find(l => Number(l.id) === Number(wall.levelId));
      if (!level) return;
      if (garageOfWall(wall, env, garages)) return;
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      if (!(len > SAME_POINT_FT)) return;
      const ux = (wall.end.x - wall.start.x) / len, uz = (wall.end.z - wall.start.z) / len;
      // Facing the cut: a wall seen end on shows the door's edge, not it.
      if (Math.abs(-uz * dir.x + ux * dir.z) < Math.SQRT1_2) return;
      const mid = { x: wall.start.x + ux * f.offset, z: wall.start.z + uz * f.offset };
      const depth = depthOf(mid);
      // Past the cut by more than the wall itself: a door the cut slices
      // is drawSectionWall's.
      if (!(depth > railHalfThickFt(wall) + 0.05)) return;
      const blockers = walls.filter(w => w !== wall && Number(w.levelId) === Number(wall.levelId)
        && (w.view || 'plan') === 'plan' && w.start && w.end);
      const near = { x: mid.x + dir.x * (railHalfThickFt(wall) + 0.05), z: mid.z + dir.z * (railHalfThickFt(wall) + 0.05) };
      const nearDepth = depthOf(near);
      // ACROSS ITS WIDTH, 2" at a time: a partition stopping in front of
      // half the door hides only that half. AND THROUGH A DOORWAY: TIMBER's
      // side door stands at the end of a landing closed off by a 2x4
      // partition with its own door in it, right in line -- the section
      // sees through that doorway to the door out.
      const du = ux * axis.x + uz * axis.z;
      const uc = projU(mid), half = Math.abs(du) * f.width / 2;
      const spans = seenSpans(cut, axis, dir, uc - half, uc + half, nearDepth,
        (pt, d) => sightBlockedPastDoorways(pt, d, dir, blockers, doorsOn));
      if (!spans.length) return;
      const rise = doorRiseFt(f);
      const head = f.headHeight > 0 ? f.headHeight : HEAD_FT;
      const floor = level.floorTop;
      const bottom = floor + rise + (isDoorOpening(f) ? 0 : DOOR_THRESHOLD_IN / 12);
      const top = Math.min(floor + head + rise, level.wallTop);
      if (!(top - bottom > SAME_POINT_FT)) return;
      // Nothing of it shows below its own floor package: under that is the
      // storey below, looking at the plate and the concrete.
      const shownTo = Number.isFinite(level.floorBottom) ? Math.max(bottom, level.floorBottom) : bottom;
      const hingeU = uc + (f.hingeFlip === true ? 1 : -1) * du * f.width / 2;
      const latchU = uc - (f.hingeFlip === true ? 1 : -1) * du * f.width / 2;
      const hingeLeft = X(hingeU) <= X(latchU);
      const xl = X(uc - half), xr = X(uc + half), yt = Y(top), yb = Y(bottom);
      const knobFt = Math.min(floor + rise + 3, (top + bottom) / 2) - bottom;
      const seg = (x0, y0, x1, y1) => { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); };
      const frameLines = (x0, x1, inset) => {
        if (x1 - x0 <= inset * 2 || yb - yt <= inset * 2) return;
        seg(x0 + inset, yt + inset, x1 - inset, yt + inset);
        seg(x1 - inset, yt + inset, x1 - inset, yb - inset);
        seg(x1 - inset, yb - inset, x0 + inset, yb - inset);
        seg(x0 + inset, yb - inset, x0 + inset, yt + inset);
      };
      const leafDraw = (x0, x1, hingeOnLeft, framed) => {
        const G2 = geo();
        if (!G2 || !G2.doorLeafPartsFt) return;
        const parts = G2.doorLeafPartsFt((x1 - x0) / pxPerFt, (yb - yt) / pxPerFt,
          { leaf: G2.doorLeafOf ? G2.doorLeafOf(f) : 'panel', framed, knobFt });
        const px = x => (hingeOnLeft ? x0 + x * pxPerFt : x1 - x * pxPerFt);
        const py = y => yb - y * pxPerFt;
        parts.panels.forEach(r => {
          const a = px(r.x0), b = px(r.x1), t = py(r.y1), u = py(r.y0);
          seg(a, t, b, t); seg(b, t, b, u); seg(b, u, a, u); seg(a, u, a, t);
        });
        const r = Math.max(1.5, 1.25 * IN), kx = px(parts.knob.x), ky = py(knobFt);
        ctx.moveTo(kx + r, ky);
        ctx.arc(kx, ky, r, 0, Math.PI * 2);
      };
      const style = elevationDoorStyle(f);
      const paint = () => {
        if (style === 'opening') {
          // AN OPENING (jb, 8 Dec 2026): its outline only, square or
          // arched -- no leaf to hide what is past it.
          ctx.strokeStyle = SEEN; ctx.lineWidth = 1;
          ctx.beginPath();
          openingOutlinePath(ctx, f, xl, xr, yt, yb, pxPerFt);
          ctx.stroke();
          return;
        }
        ctx.fillStyle = C.face;
        ctx.fillRect(xl, yt, xr - xl, yb - yt);
        ctx.strokeStyle = SEEN; ctx.lineWidth = 1;
        ctx.beginPath();
        frameLines(xl, xr, 0);
        const m = (xl + xr) / 2;
        if (style === 'french') {
          seg(m, yt, m, yb);
          leafDraw(xl, m, true, true); leafDraw(m, xr, false, true);
        } else if (style === 'slide' || style === 'bypass') {
          frameLines(xl, xr, 2 * IN);
          seg(m, yt + 2 * IN, m, yb - 2 * IN);
        } else if (style === 'garden' && geo().gardenSplitFt) {
          const split = geo().gardenSplitFt(f);
          const sx = X(hingeU + (latchU - hingeU) * (split.doorFt / f.width));
          seg(sx, yt, sx, yb);
          const [dL, dR] = hingeLeft ? [xl, sx] : [sx, xr];
          const [wL, wR] = hingeLeft ? [sx, xr] : [xl, sx];
          leafDraw(dL, dR, hingeLeft, true);
          frameLines(wL, wR, 2 * IN);
        } else if (style === 'sidelight' && geo().sidelightPanelsFt) {
          const atS = sFt => X(hingeU + (latchU - hingeU) * (sFt / f.width));
          geo().sidelightPanelsFt(f).panels.forEach(p => {
            const a = atS(p.s0), b = atS(p.s1);
            const [x0, x1] = a <= b ? [a, b] : [b, a];
            if (p.s0 > SAME_POINT_FT) seg(a, yt, a, yb);
            if (p.kind === 'door') leafDraw(x0, x1, hingeLeft, true); else frameLines(x0, x1, 2 * IN);
          });
        } else {
          leafDraw(xl, xr, hingeLeft, false);
        }
        ctx.stroke();
      };
      ctx.save();
      const drawn = clipSeen(ctx, X, Y, spans, open, shownTo, top);
      if (drawn) paint();
      ctx.restore();
      if (drawn) says.push({ id: f.id, lo: Number((uc - half).toFixed(3)), hi: Number((uc + half).toFixed(3)),
        bottom: Number(bottom.toFixed(4)), top: Number(top.toFixed(4)) });
    });
    ctx.restore();
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-doors-beyond', JSON.stringify(says));
  }

  // The held stair's pieces on a section, washed and outlined in the page's
  // select colour, and a data attribute for the specs.
  function paintStairPicked(ctx, plates, id, color) {
    const mine = plates.filter(p => p.id === id);
    if (ctx.canvas && ctx.canvas.setAttribute) {
      ctx.canvas.setAttribute('data-section-stair-plates', JSON.stringify(plates.map(p => ({
        id: p.id, x: Math.round(p.x), y: Math.round(p.y), w: Math.round(p.w), h: Math.round(p.h) }))));
      ctx.canvas.setAttribute('data-section-stair-picked', String(mine.length));
    }
    if (!mine.length) return;
    ctx.save();
    ctx.strokeStyle = color || '#2f7bff';
    ctx.fillStyle = color || '#2f7bff';
    ctx.lineWidth = 1.5;
    mine.forEach(p => {
      ctx.globalAlpha = 0.14; ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.globalAlpha = 0.9; ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
    });
    ctx.restore();
  }

  // ── THE HEADROOM OVER A STAIR (jb, 14 Dec 2026) ──────────────────────
  //
  // "if you notice a headroom under 6'10 place a YELLOW line (the headroom
  // should measure from the stair nosing dia line, to the corner of the
  // ceiling or beam that is closest" ... "and if its less than 6'4.75 put in
  // a red line (show the dims on those lines too)" ... "don't refuse any
  // stairs for headroom problems just point it out with showing the GREEN
  // (for over 6'10) yellow for 6'4.75 - 6'10 and red for under" ... "allow
  // the user to delete that dimension (on the construction plan don't show
  // the color just draw it black and white" ... "6'-10" HEADROOM".
  //
  // A WARNING, NEVER A LOCK: nothing here changes the stair. Every flight
  // the cut slices along its run is measured PLUMB from its nosing line up
  // to the lowest thing over it -- the cut floor or ceiling band at the
  // opening, a beam crossing over the flight on plan, a landing or another
  // flight cut above it -- at that thing's corner over the highest nosing,
  // which is where the clearance is least. One plumb dimension per flight,
  // its figure + HEADROOM. On MODEL's screen it is coloured: GREEN at the
  // STANDARDS headroom (6'-10") or more, YELLOW down to the code's 1950 mm
  // (NBC 9.8.2.2, a hair over 6'-4 3/4"), RED under that. On LAYOUT and
  // prints it is drawn in the drawing's own ink. A drafter can DELETE one;
  // the cut keeps its key in `headroomOff`.
  const HEADROOM_CODE_MIN_FT = 1950 / 304.8;
  const HEADROOM_SEEN_FT = 2;      // closer than this is beside the flight, not over it
  const HEADROOM_INKS = { green: '#1d9a3e', yellow: '#e0b000', red: '#d8262b' };
  // Which band a clearance (feet) falls in, against the office's target.
  const headroomBand = (hFt, targetFt) => (hFt >= targetFt - 1 / 192 ? 'green'
    : hFt >= HEADROOM_CODE_MIN_FT - 1e-6 ? 'yellow' : 'red');
  // A COLOUR THE DRAFTER PICKED for one headroom dimension (jb, 21 Dec
  // 2026: "can i also select the GREEN HEADROOM dim to change the color"):
  // the cut keeps `headroomInk[stairId:flight] = '#rrggbb'`. It stands in
  // for the band's colour on MODEL's screen; LAYOUT and prints still draw
  // the drawing's own ink (jb, 14 Dec: "black and white").
  const headroomInkOf = (cut, key) => {
    const map = cut && cut.headroomInk;
    const v = map && typeof map === 'object' ? map[String(key)] : null;
    return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null;
  };
  // ITS LINE AND TEXT, picked in OBJ / PROP (jb, 21 Dec 2026: "i need to be
  // able to change the thickness of the dimension line and text too. can we
  // have another choice to MATCH TEXT and MATCH DIMS to main dims"). The cut
  // keeps `headroomLook[stairId:flight] = { matchDims, lineWeight,
  // matchText, textSize }`:
  //   matchDims  -- the line and its ends drawn as the view's own dimensions
  //                 are, by the DIMS pick (THICK-ARROW / FINE-SLASH), read
  //                 at paint time so a later DIMS pick carries it along.
  //   lineWeight -- else one of line-styles' six weights (HAIR..XTRA-BOLD).
  //   matchText  -- the figure lettered as the view's dimensions are (face,
  //                 weight and size), whatever the DIMS and TEXT picks say.
  //   textSize   -- else its size, 50% to 300% of the dimension size.
  //   textAt     -- the words dragged off their spot: { up, side } feet.
  // None set is the look it always had: 2 px on MODEL, 1 px on the sheets.
  const HEADROOM_TEXT_SIZES = [0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const headroomLookOf = (cut, key) => {
    const map = cut && cut.headroomLook;
    const v = map && typeof map === 'object' ? map[String(key)] : null;
    if (!v || typeof v !== 'object') return null;
    const LS = typeof window !== 'undefined' ? window.DraftLineStyles : null;
    const out = {};
    if (v.matchDims === true) out.matchDims = true;
    else if (LS && LS.weightOf(v.lineWeight)) out.lineWeight = Number(v.lineWeight);
    if (v.matchText === true) out.matchText = true;
    else if (HEADROOM_TEXT_SIZES.includes(Number(v.textSize)) && Number(v.textSize) !== 1) out.textSize = Number(v.textSize);
    const at = v.textAt;
    if (at && typeof at === 'object' && [at.up, at.side].every(n => n == null || Number.isFinite(Number(n)))
      && (Number(at.up) || Number(at.side))) {
      out.textAt = { up: Math.max(-50, Math.min(50, Number(at.up) || 0)), side: Math.max(-50, Math.min(50, Number(at.side) || 0)) };
    }
    return Object.keys(out).length ? out : null;
  };
  function sectionStairHeadroom(env, stack, cut, axis, cutSolids, info, pieces) {
    const runs = info && Array.isArray(info.runs) ? info.runs : [];
    if (!runs.length) return [];
    const SG = window.DraftStairGeometry;
    const targetFt = (SG && Number(SG.STAIR_HEADROOM_IN) > 0 ? Number(SG.STAIR_HEADROOM_IN) : 82) / 12;
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    let beams = null;
    try { beams = (pieces || framingPieces(env, stack)).beams || []; } catch (e) { beams = []; }
    const off = new Set(Array.isArray(cut && cut.headroomOff) ? cut.headroomOff.map(String) : []);
    const out = [];
    runs.forEach(r => {
      if (off.has(r.key)) return;
      const lo = Math.min(r.uA, r.uB), hi = Math.max(r.uA, r.uB);
      if (!(hi - lo > SAME_POINT_FT)) return;
      const nose = U => r.eA + (U - r.uA) * (r.eB - r.eA) / (r.uB - r.uA);
      let best = null;
      // An obstacle over [a, b] (section u) whose underside is bottom(U).
      const consider = (a, b, bottom, what) => {
        const p = Math.max(lo, a), q = Math.min(hi, b);
        if (!(q - p > 1 / 24)) return;
        [p, q].forEach(U => {
          const n = nose(U), t = bottom(U), h = t - n;
          if (!(h > HEADROOM_SEEN_FT) || h > 30) return;
          if (!best || h < best.h - 1e-6) best = { u: U, nose: n, top: t, h, what };
        });
      };
      cutSolids.forEach(box => {
        if (!box || ![box.lo, box.hi, box.bottom, box.top].every(Number.isFinite)) return;
        consider(box.lo, box.hi, () => box.bottom, 'cut');
      });
      // A beam over the flight on plan: its centre line clipped to the
      // flight's footprint, widened by half the beam.
      beams.forEach(b => {
        const half = (b.widthIn || 3.5) / 24;
        const toRun = p => ({ s: (p.x - r.start.x) * r.dir.x + (p.z - r.start.z) * r.dir.z,
          v: -(p.x - r.start.x) * r.dir.z + (p.z - r.start.z) * r.dir.x });
        const A = toRun(b.a), B = toRun(b.b);
        let t0 = 0, t1 = 1;
        const clip = (p, q) => {   // keep p + t q >= 0
          if (Math.abs(q) < 1e-12) return p >= 0;
          const t = -p / q;
          if (q > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
          return t0 <= t1;
        };
        const ds = B.s - A.s, dv = B.v - A.v, reach = r.half + half;
        if (!(clip(A.s + half, ds) && clip(Math.max(r.lenFt, hi - lo) + half - A.s, -ds)
          && clip(A.v + reach, dv) && clip(reach - A.v, -dv))) return;
        const s0 = A.s + ds * t0, s1 = A.s + ds * t1;
        const us = [s0 - half, s0 + half, s1 - half, s1 + half].map(sv => r.uS + sv * r.c);
        consider(Math.min(...us), Math.max(...us), () => b.bottom, 'beam');
      });
      // A landing or another flight cut over this one.
      (info.landings || []).forEach(l => {
        if (!l || !l.cut) return;
        consider(l.lo, l.hi, () => l.e - 8 / 12, 'landing');
      });
      runs.forEach(o => {
        if (o === r) return;
        consider(Math.min(o.uA, o.uB), Math.max(o.uA, o.uB), U => o.under(U), 'stair');
      });
      if (!best) return;
      const band = headroomBand(best.h, targetFt);
      const ink = headroomInkOf(cut, r.key);
      const look = headroomLookOf(cut, r.key);
      out.push({ key: r.key, stair: r.stair, level: r.level, u: best.u, nose: best.nose, top: best.top,
        h: best.h, band, what: best.what, ...(ink ? { ink } : {}), ...(look ? { look } : {}) });
    });
    return out;
  }

  // The headroom dimensions above, drawn: a plumb line from the nosing line
  // to the corner, ticks at both ends, the figure + HEADROOM up its side.
  function paintStairHeadroom(env, ctx, marks, X, Y, C, opts, pxPerFt) {
    const said = marks.map(m => ({ key: m.key, stair: m.stair, u: Number(m.u.toFixed(3)),
      nose: Number(m.nose.toFixed(4)), top: Number(m.top.toFixed(4)), h: Number(m.h.toFixed(4)),
      band: m.band, what: m.what, ...(m.ink ? { ink: m.ink } : {}), ...(m.look ? { look: m.look } : {}) }));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-headroom', JSON.stringify(said));
    if (!marks.length) return;
    const screen = Boolean(opts && opts.markScreen);
    const held = opts && opts.heldHeadroom != null ? String(opts.heldHeadroom) : null;
    const plates = opts && Array.isArray(opts.headroomPlates) ? opts.headroomPlates : null;
    const metric = env && env.units === 'metric';
    const label = ft => (metric ? `${Math.round(ft * 304.8)} mm`
      : typeof env.ftIn === 'function' ? env.ftIn(ft)
        : `${Math.floor(ft)}'-${Math.round((ft - Math.floor(ft)) * 12)}"`);
    // THE SAME SIZE AS THE VIEW'S OTHER DIMENSIONS (jb, 14 Dec 2026), not
    // the 11 px it was: one rule, viewDimTextPx, on MODEL, LAYOUT and print.
    const dimPx = viewDimTextPx(viewNotePx(Number(pxPerFt) > 0 ? pxPerFt : 0));
    const LS = typeof window !== 'undefined' ? window.DraftLineStyles : null;
    const R2 = typeof window !== 'undefined' ? window.DraftRender2D : null;
    const arch = Boolean(env && env.dimStyle === 'archicad' && R2 && R2.archicadDim2D && R2.drawDimTick2D);
    const AD = arch ? R2.archicadDim2D() : null;
    ctx.save();
    marks.forEach(m => {
      const x = X(m.u), yA = Y(m.nose), yB = Y(m.top);
      const isHeld = held === m.key;
      // Held, it keeps its own colour under a select-blue glow, so a colour
      // being picked for it shows while it is in hand.
      const ink = screen ? (m.ink || HEADROOM_INKS[m.band]) : C.line;
      const tk = 4 * TEXT_SCALE;
      if (isHeld) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = opts.selectColor || '#2f7bff';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, yA); ctx.lineTo(x, yB);
        ctx.stroke();
        ctx.restore();
      }
      const look = m.look || {};
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.setLineDash([]);
      if (look.matchDims) {
        // AS THE VIEW'S OWN DIMENSIONS ARE (paintElevDim): FINE-SLASH thin
        // faded line + slash ticks, THICK-ARROW 1 px + filled arrowheads.
        const ang = yB < yA ? -Math.PI / 2 : Math.PI / 2;
        if (arch) {
          const alpha = ctx.globalAlpha;
          ctx.lineWidth = AD.lineWidth * TEXT_SCALE;
          ctx.globalAlpha = alpha * AD.lineAlpha;
          ctx.beginPath(); ctx.moveTo(x, yA); ctx.lineTo(x, yB); ctx.stroke();
          ctx.globalAlpha = alpha;
          ctx.lineWidth = AD.tickWidth * TEXT_SCALE;
          R2.drawDimTick2D(ctx, { x, y: yA }, ang, AD.tickHalf * TEXT_SCALE);
          R2.drawDimTick2D(ctx, { x, y: yB }, ang, AD.tickHalf * TEXT_SCALE);
        } else {
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x, yA); ctx.lineTo(x, yB); ctx.stroke();
          const size = 5 * TEXT_SCALE;
          [[yA, ang + Math.PI], [yB, ang]].forEach(([y, a]) => {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + size * Math.cos(a + 2.65), y + size * Math.sin(a + 2.65));
            ctx.lineTo(x + size * Math.cos(a - 2.65), y + size * Math.sin(a - 2.65));
            ctx.closePath(); ctx.fill();
          });
        }
      } else {
        const wt = look.lineWeight && LS ? LS.weightOf(look.lineWeight) : null;
        ctx.lineWidth = wt ? wt.px * TEXT_SCALE : (screen ? 2 : 1);
        ctx.beginPath();
        ctx.moveTo(x, yA); ctx.lineTo(x, yB);
        [yA, yB].forEach(y => { ctx.moveTo(x - tk, y + tk); ctx.lineTo(x + tk, y - tk); });
        ctx.stroke();
      }
      const text = `${label(m.h)} HEADROOM`;
      const px = look.matchText ? dimPx : dimPx * (Number(look.textSize) > 0 ? Number(look.textSize) : 1);
      ctx.font = look.matchText && arch ? `${AD.weight} ${px}px ${AD.font}`
        : `600 ${px}px 'Barlow Condensed', system-ui, sans-serif`;
      const w = ctx.measureText(text).width;
      // WHERE THE WORDS STAND (jb, 21 Dec 2026: "allow the user to select
      // the dimension text on that top autodim so the user can move it
      // around a bit"): `look.textAt` {up, side} in the view's feet from
      // their own spot beside the line's middle, so LAYOUT and prints put
      // them in the same place at any scale. Moved off, a thin leader runs
      // from the line's middle to them.
      const midY = (yA + yB) / 2, baseX = x - 3 * TEXT_SCALE;
      const at = look.textAt;
      const moved = Boolean(at && (Number(at.up) || Number(at.side)));
      const cy = moved ? Y((m.nose + m.top) / 2 + (Number(at.up) || 0)) : midY;
      const tx = moved ? baseX + (X(m.u + (Number(at.side) || 0)) - x) : baseX;
      if (moved && Math.hypot(tx - px / 2 - x, cy - midY) > 4) {
        ctx.save();
        ctx.lineWidth = Math.min(1, ctx.lineWidth);
        ctx.globalAlpha *= 0.8;
        ctx.beginPath(); ctx.moveTo(x, midY); ctx.lineTo(tx - px / 2, cy); ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(tx, cy);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = C.ground;
      ctx.fillRect(-w / 2 - 2, -px - 1, w + 4, px + 2);
      if (isHeld) {
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = opts.selectColor || '#2f7bff';
        ctx.fillRect(-w / 2 - 2, -px - 1, w + 4, px + 2);
        ctx.restore();
      }
      ctx.fillStyle = !m.ink && ink === HEADROOM_INKS.yellow ? '#a88400' : ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(text, 0, 0);
      ctx.restore();
      if (plates) {
        // The line (with the words where they always stood), then the words
        // alone: the last drawn is asked first, so a press on the words
        // carries them.
        plates.push({ key: m.key, x: Math.min(baseX - px, x - tk) - 2, y: Math.min(yA, yB, midY - w / 2) - 2,
          w: Math.max(px + 3 * TEXT_SCALE + tk, 2 * tk) + 4, h: Math.max(Math.abs(yA - yB), w) + 4 });
        plates.push({ key: m.key, text: true, x: tx - px - 2, y: cy - w / 2 - 2, w: px + 4, h: w + 4,
          pxPerFt: Math.abs(X(m.u + 1) - x) });
      }
    });
    ctx.restore();
  }

  function drawSectionStairs(env, ctx, cut, axis, stack, X, Y, pxPerFt, C, ptAtU, cutSolids = []) {
    const SS = window.DraftStairSection, SG = window.DraftStairGeometry;
    if (!SS || !SG || typeof env.stairs !== 'function') return [];
    const stairs = (env.stairs() || []).filter(st => st && st.start && st.end
      && (st.view || 'plan') === 'plan' && st.widthFt > 0);
    // THE BOXES A PRESS CAN PICK (jb, 13 Dec 2026: "can we select the stairs
    // in the elevation/sections and then press the OBJ PROP and change
    // stuff"): one per flight or landing drawn, canvas px, the stair's id on
    // each. Handed back to drawCutView, which gives them to the page.
    const plates = [];
    if (!stairs.length) return plates;
    const ink = a => weight(C.ink, a);
    const inks = {
      line: C.line, stringer: weight(C.assembly, 0.15), tread: C.face, riser: C.face, under: C.ground,
    };
    const projU = pt => pt.x * axis.x + pt.z * axis.z;
    // The viewer stands on the +dirVec side and looks the other way: a
    // point is BEYOND the cut when it lies on the -dirVec side of it.
    const dir = cut.dirVec || { x: -axis.z, z: axis.x };
    const depthOf = pt => -((pt.x - cut.startPt.x) * dir.x + (pt.z - cut.startPt.z) * dir.z);
    const RAIL_FT = 3;
    const railSays = [];
    const endOnSays = [];
    const headSays = [];
    const landSays = [];
    const sheathAll = [];
    const footSays = [];
    const flightRailSays = [];
    // The flights the cut slices along their run, and the landings it cuts:
    // what the headroom check measures from and to (jb, 14 Dec 2026).
    const headroomRuns = [];
    plates.headroom = { runs: headroomRuns, landings: landSays };
    stairs.forEach(stair => {
      const top = stack.floors.find(level => level.id === Number(stair.levelId));
      if (!top) return;
      const plateAt = (xa, xb, ya, yb) => {
        if (stair.id == null || ![xa, xb, ya, yb].every(Number.isFinite)) return;
        const x = Math.max(-1e5, Math.min(xa, xb)), y = Math.min(ya, yb);
        const w = Math.min(1e5, Math.max(xa, xb)) - x, h = Math.max(ya, yb) - y;
        if (w > 0.5 && h > 0.5) plates.push({ id: String(stair.id), x, y, w, h });
      };
      const below = stack.floors
        .filter(level => level.floorTop < top.floorTop - 0.5)
        .reduce((hi, level) => (!hi || level.floorTop > hi.floorTop ? level : hi), null);
      // ── A FLIGHT INTO A GARAGE LANDS ON THE SLAB ─────────────────────
      //
      // Movie, 13 Oct, on the section of a two-storey detached garage:
      // "stairs go to 0-0 but should go down to the slab".
      //
      // THE FLOOR BELOW IS NOT ALWAYS A FLOOR. `below.floorTop` is the top of
      // the DECK of the storey underneath, which is right everywhere there is
      // one -- and under a garage there is no deck, there is concrete, and it
      // sits lower: one sill plate plus the slab's recess under the pour. That
      // is the same 5 1/2" the flight's own rise is sized with (MODEL.html's
      // garageSlabDescent), so drawn to the deck line instead, the last riser
      // lands on nothing and the section disagrees with the stair's own riser
      // count -- which is how he saw it.
      //
      // ASKED OF THE GARAGE UNDER THIS FLIGHT, not of the level: a storey can
      // carry a garage and a room side by side, and only the flight standing
      // over the bay lands on its slab.
      const stairMid = {
        x: (stair.start.x + stair.end.x) / 2,
        z: (stair.start.z + stair.end.z) / 2,
      };
      const inLoop = (pts, p) => {
        let hit = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const a = pts[i], b = pts[j];
          if ((a.z > p.z) !== (b.z > p.z)
            && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) hit = !hit;
        }
        return hit;
      };
      const garageUnder = below && typeof env.garageOutlines === 'function'
        ? (env.garageOutlines(below.id) || [])
          .find(garage => Array.isArray(garage.points) && garage.points.length > 2
            && inLoop(garage.points, stairMid))
        : null;
      // ── AND ON THE SLAB WHERE THE FLIGHT STANDS, NOT THE SLAB'S ONE NUMBER ──
      //
      // Movie, 16 Oct, on S1 of the same garage: "the stairs should calculate
      // to land on the slab height under the last step but in notice there is
      // a gap in that last drawing i showed you with the slab. how come a gap?"
      //
      // Because `garageSlabTop` is the LEVEL answer -- 4" under the top of the
      // concrete -- and the slab this section draws is not level: it FALLS to
      // the overhead door, 8" under the pour at the door and 1/8" a foot less
      // going in (garageFloorAt, the floor the slab polygon is drawn from). So
      // the flight stopped 4" short of the slab at the door and 5/8" short
      // 27 ft in, which is the gap he circled. The foot is now asked of the
      // floor at the point under the last riser -- the same question the slab
      // polygon answers at that station, so the two cannot disagree. Laid out
      // twice: once from the level number to find where the foot falls, then
      // from the rise measured there.
      // The drafter's own riser count, as the plan lays it.
      const layoutFor = riseFt => SG.stairCurrentLayout(stair, { floors: [], riseFtFor: () => ({ riseFt }) });
      const footOf = rise => {
        const runs = SG.stairPlanParts(stair, layoutFor(rise)).runs;
        const last = runs[runs.length - 1];
        if (!last) return stairMid;
        return { x: last.start.x + last.dir.x * last.lenFt, z: last.start.z + last.dir.z * last.lenFt };
      };
      const bottomFt = garageUnder
        ? garageFloorAt(env, stack.foundation, garageUnder,
          footOf(top.floorTop - garageSlabTop(env, stack.foundation, garageUnder)))
        : (below ? below.floorTop : stack.foundation.slabTop);
      const layout = layoutFor(top.floorTop - bottomFt);
      if (!(layout.riseFt > 0.5)) return;
      const parts = SG.stairPlanParts(stair, layout);
      const { flights } = SS.stairFlights(layout, parts.split);
      const runStep = layout.treadRunIn / 12;
      // ── A LANDING THAT RUNS TO THE WALL CARRIES NO LEVEL RAIL (jb, 4 Dec
      // 2026, TIMBER S4: "delete short horiz rail"). The plan's answer
      // (stair-geometry stairPlanWallFit): a landing keeps a level rail only
      // where some bar still runs over it.
      const wallFit = typeof SG.stairPlanWallFit === 'function'
        ? SG.stairPlanWallFit(stair, parts, null, typeof env.walls === 'function' ? env.walls() || [] : [], below ? below.id : 1,
          typeof env.fenestrations === 'function' ? env.fenestrations() || [] : [])
        : null;
      const inRing = (ring, p) => {
        let hit = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const a = ring[i], b = ring[j];
          if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) hit = !hit;
        }
        return hit;
      };
      const landingRailKept = landing => !wallFit || wallFit.rails.some(bar => bar.some((p, i) => i > 0
        && inRing(landing.poly, { x: (p.x + bar[i - 1].x) / 2, z: (p.z + bar[i - 1].z) / 2 })));
      const railSides = stair.rail === 'both' ? [-1, 1]
        : stair.rail === 'none' || !stair.rail ? []
          : [stair.rail === 'right' ? 1 : -1];
      const yOf = e => Y(top.floorTop + e);
      // ── A DOOR ON THE LANDING BREAKS THE RAIL (jb, 2 Dec 2026, TIMBER S3:
      // "the handrail for going downstairs should have a gap in the rail at
      // the landing where the door opening is"). The level rail over a
      // landing ran straight across the side door at knob height. A door in
      // a wall along the landing, where that rail line passes through the
      // doorway, takes the door's width out of the rail.
      const landingRail = (lo, hi, poly, eL) => {
        const spans = landingRailSpans(lo, hi, poly, eL);
        // Said once: a landing seen beyond is painted once per pass of beyond().
        spans.forEach(([a, b]) => {
          const say = { level: Number(stair.levelId), lo: Number(a.toFixed(3)), hi: Number(b.toFixed(3)), e: Number(eL.toFixed(4)) };
          if (!railSays.some(o => o.level === say.level && o.lo === say.lo && o.hi === say.hi && o.e === say.e)) railSays.push(say);
        });
        return spans;
      };
      const landingRailSpans = (lo, hi, poly, eL) => {
        let spans = [[lo, hi]];
        const walls = typeof env.walls === 'function' ? (env.walls() || []) : [];
        const doors = typeof env.fenestrations === 'function' ? (env.fenestrations() || []) : [];
        doors.forEach(f => {
          if (!f || f.type !== 'door' || !(f.width > 0)) return;
          const wall = walls.find(w => w.id === f.wallId);
          if (!wall || !wall.start || !wall.end || Number(wall.levelId) !== Number(stair.levelId)) return;
          const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
          if (!(len > SAME_POINT_FT)) return;
          const ux = (wall.end.x - wall.start.x) / len, uz = (wall.end.z - wall.start.z) / len;
          const mid = { x: wall.start.x + ux * f.offset, z: wall.start.z + uz * f.offset };
          // A foot past the wall face: TIMBER's landing stops 10 1/2" short
          // of the outside wall's inside face, and its side door is still on it.
          const reach = railHalfThickFt(wall) + 1;
          const near = poly.some((a, i) => {
            const b = poly[(i + 1) % poly.length];
            const ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez;
            const t = l2 > 0 ? Math.max(0, Math.min(1, ((mid.x - a.x) * ex + (mid.z - a.z) * ez) / l2)) : 0;
            return Math.hypot(a.x + ex * t - mid.x, a.z + ez * t - mid.z) <= reach;
          });
          if (!near) return;
          // Only where the rail line runs through the doorway itself.
          const foot = doorRiseFt(f), head = foot + (f.headHeight > 0 ? f.headHeight : 6 + 8 / 12);
          if (!(foot < eL + RAIL_FT && head > eL + RAIL_FT)) return;
          const half = Math.abs(ux * axis.x + uz * axis.z) * f.width / 2;
          if (!(half > SAME_POINT_FT)) return;
          const c = projU(mid), dLo = c - half, dHi = c + half;
          spans = spans.flatMap(([a, b]) => (dHi <= a || dLo >= b ? [[a, b]]
            : [[a, Math.min(b, dLo)], [Math.max(a, dHi), b]].filter(([p, q]) => q - p > SAME_POINT_FT)));
        });
        return spans;
      };
      // ── BEYOND THE CUT, BEHIND WHAT IT SLICES (jb, 22 Nov 2026) ─────────
      //
      // On S2 a flight seen end-on past the landing painted its risers up
      // through the cut floor band, and its rail ran as a loose line over
      // it: "the stairs on the section seem to not position properly". What
      // the viewer sees past the cut stands in the stair's own storey -- the
      // floor it lands on up to the floor it leaves -- and is hidden behind
      // every band and wall the cut slices. The clip is that storey with the
      // sliced boxes taken out of it.
      const storeyLo = bottomFt, storeyHi = top.floorTop;
      // A RAIL STANDS ABOVE ITS FLOOR (jb, 4 Dec 2026, TIMBER S4: "show a
      // short vert rail for those stairs to the main fl door"): the top
      // flight's rail, 36" over its nosings, stands over the storey's top
      // and was clipped away with it. A rail's clip reaches 36" higher.
      const openTo = topFt => {
      let open = [{ lo: -1e6, hi: 1e6, bottom: storeyLo, top: topFt }];
      cutSolids.forEach(box => {
        open = open.flatMap(r => {
          if (box.hi <= r.lo || box.lo >= r.hi || box.top <= r.bottom || box.bottom >= r.top) return [r];
          const out = [];
          if (box.lo > r.lo) out.push({ ...r, hi: box.lo });
          if (box.hi < r.hi) out.push({ ...r, lo: box.hi });
          const lo = Math.max(r.lo, box.lo), hi = Math.min(r.hi, box.hi);
          if (box.bottom > r.bottom) out.push({ lo, hi, bottom: r.bottom, top: box.bottom });
          if (box.top < r.top) out.push({ lo, hi, bottom: box.top, top: r.top });
          return out;
        });
      });
      return open;
      };
      const open = openTo(storeyHi);
      let openRail = null;
      // ONE BOX AT A TIME: the boxes do not overlap, and a recorder that
      // keeps a clip as its bounding box (dxf-writer.js, under the DXF and
      // the DETAIL SNAPSHOT camera) cuts each pass exactly where the screen
      // does -- one clip of many boxes would be their whole span to it.
      const beyond = (paint, rail = false) => {
        if (rail && !openRail) openRail = openTo(storeyHi + RAIL_FT);
        (rail ? openRail : open).forEach(r => {
          const xa = Math.max(-1e5, X(r.lo)), xb = Math.min(1e5, X(r.hi));
          const ya = Y(r.top), yb = Y(r.bottom);
          if (!(xb - xa > 0.01) || !(yb - ya > 0.01)) return;
          ctx.save();
          ctx.beginPath();
          ctx.rect(xa, ya, xb - xa, yb - ya);
          ctx.clip();
          paint();
          ctx.restore();
        });
      };
      ctx.save();
      // ── THE LANDING SEEN PAST THE CUT (jb, 22 Nov 2026) ─────────────────
      //
      // S1 looked past the L: its long flight stopped in mid-air and the
      // short flight under the landing stood alone as a box, because a
      // landing was drawn only where the cut crossed it. A landing the cut
      // only sees is drawn too, in the lighter line of everything beyond,
      // so the flight runs on to the landing and the landing to the wall.
      // ── A LANDING'S SHEATHING (jb, 12 Dec 2026: "can we draw the
      // sheating (3/4")"): the 8" band is 2x8 joists (7 1/4") under 3/4"
      // sheathing, and the sheathing's underside is a line across it, in
      // the band's own ink and weight.
      // THE SHEATHING OUT TO THE OUTSIDE EDGE (jb, 13 Dec 2026: "when the
      // sheathing of a landing lines up the the top of the foundation can we
      // extend it to the outside edge"): a landing set so its 2x8s sit
      // flush with the sill plate has its 3/4" sheathing's underside on a
      // floor's underside -- the top of the sill plate. The sheathing then
      // runs on over the plate and the foundation wall cut beside the
      // landing's end, to the wall's outside face, as the floor's own
      // sheathing would. Returns [from, to] in section u, or null.
      const SHEATH_FT = SS.STAIR_LANDING_SHEATHING_IN / 12;
      const sheathingOut = (lo, hi, e) => {
        const under = top.floorTop + e - SHEATH_FT;
        const level = stack.floors.find(l => Number.isFinite(l.floorBottom) && Math.abs(l.floorBottom - under) < 1 / 96);
        if (!level) return null;
        // The foundation wall under the plate: its top a sill plate (or
        // nothing) under the floor's underside, touching the landing's end.
        const near = 0.5;
        const walls = cutSolids.filter(c => c && Number.isFinite(c.top)
          && (Math.abs(c.top - (under - 1.5 / 12)) < 1 / 96 || Math.abs(c.top - under) < 1 / 96)
          && c.bottom < under - 0.5 && c.hi > lo - near && c.lo < hi + near);
        if (!walls.length) return null;
        // Whichever end of the landing the wall is at: from the wall's inside
        // face (or the landing's end, if that is further in) to its outside.
        const off = w => Math.min(Math.abs(w.lo - hi), Math.abs(w.hi - lo), Math.abs(w.lo - lo), Math.abs(w.hi - hi));
        const c = walls.reduce((a, b) => (a && off(a) <= off(b) ? a : b), null);
        const past = (c.lo + c.hi) / 2 >= (lo + hi) / 2;
        const from = past ? Math.min(hi, c.lo) : c.lo;
        const to = past ? c.hi : Math.max(lo, c.hi);
        return to - from > SAME_POINT_FT ? [from, to] : null;
      };
      const drawSheathingOut = (lo, hi, e, cutThrough) => {
        const run = sheathingOut(lo, hi, e);
        if (!run) return;
        sheathAll.push({ level: Number(stair.levelId), cut: cutThrough, e: Number((top.floorTop + e).toFixed(4)),
          lo: Number(run[0].toFixed(3)), hi: Number(run[1].toFixed(3)) });
        const x = X(run[0]), wid = (run[1] - run[0]) * pxPerFt, y = yOf(e), h = SHEATH_FT * pxPerFt;
        ctx.save();
        ctx.fillStyle = C.ground; ctx.fillRect(x, y, wid, h);
        ctx.fillStyle = weight(C.assembly, 0.15); ctx.fillRect(x, y, wid, h);
        ctx.strokeStyle = C.line; ctx.lineWidth = 1.25;
        ctx.strokeRect(x, y, wid, h);
        ctx.restore();
      };
      const landingSheathing = (x, wid, e) => {
        ctx.beginPath();
        ctx.moveTo(x, yOf(e - SS.STAIR_LANDING_SHEATHING_IN / 12));
        ctx.lineTo(x + wid, yOf(e - SS.STAIR_LANDING_SHEATHING_IN / 12));
        ctx.stroke();
      };
      const flatsSeen = SS.stairUnfold ? SS.stairUnfold(layout, parts.split).flats : [];
      const markU = [projU(cut.startPt), projU(cut.endPt)];
      // EACH RUN WITH ITS FLIGHT: the top run the first, the bottom run the
      // last, and a U's middle flight (jb, 14 Nov 2026) the one between its
      // landings. Unfolded winders make one flight, drawn along the top run.
      const paired = flights.length > 1
        ? [[parts.runs[0], flights[0]],
          ...(parts.middle && flights.length > 2 ? [[parts.middle, flights[1]]] : []),
          [parts.runs[parts.runs.length - 1], flights[flights.length - 1]]]
        : [[parts.runs[0], flights[0]]];
      // ── A LANDING'S ENDS ARE THE FLIGHTS' (jb, 11 Dec 2026, TIMBER S2
      // markup: "blue is where to put the nosings and extra lines that were
      // missing, red delete those lines"). The plan's landing outline put
      // the band's ends a little off the flights drawn in profile: the
      // flight down onto it left its stringer's plumb cut standing alone
      // beside the band, and the flight down off it had no backing. Here,
      // as on the STAIR SECTION page (jb, 19-20 Nov), a landing starts under
      // the last riser of the flight above -- the riser stands on it, the
      // stringer meets its end -- and stops at the backing of the flight
      // below, 1 1/2" backing + 1/2" nosing in front of it.
      // The beams the cut slices (drawSectionFraming draws them, the X).
      const headers = [];
      try {
        (framingPieces(env, stack).beams || []).forEach(b => {
          const half = b.widthIn / 24, da = depthOf(b.a), db = depthOf(b.b);
          if (Math.min(da, db) > half || Math.max(da, db) < -half) return;
          const ua = projU(b.a), ub = projU(b.b);
          let u0 = Math.min(ua, ub), u1 = Math.max(ua, ub);
          if (Math.abs(da - db) > SAME_POINT_FT && (Math.abs(da) > half || Math.abs(db) > half)) {
            const t = Math.max(0, Math.min(1, da / (da - db)));
            const u = ua + (ub - ua) * t;
            const len = Math.hypot(b.b.x - b.a.x, b.b.z - b.a.z) || 1;
            const wide = Math.min(4, (2 * half) / Math.max(Math.abs(da - db) / len, 0.05));
            u0 = u - wide / 2; u1 = u + wide / 2;
          }
          headers.push({ u0, u1, top: b.top, bottom: b.bottom });
        });
      } catch (e) { /* no framing on this page */ }
      const riserThkFt = SS.STAIR_RISER_THICK_IN / 12;
      const openingFt = (SS.STAIR_OPENING_NOSING_MIN_IN || 2) / 12;
      const landingEnds = [];
      paired.forEach(([run, flight]) => {
        if (!flight || !run) return;
        const c = run.dir.x * axis.x + run.dir.z * axis.z;
        if (!(Math.abs(c) > Math.SQRT1_2)) return;
        const station = u => projU(run.start) + (u - flight.u0) * c;
        if (flight.ontoLanding) {
          landingEnds.push({ e: flight.e0 - flight.risers * SS.flightRiseFt(flight, layout),
            u: station(flight.u0 + flight.risers * runStep - layout.treadDepthIn / 12 - riserThkFt),
            railU: station(flight.u0 + flight.risers * runStep) });
          footSays.push({ level: Number(stair.levelId), e: Number((top.floorTop + flight.e0 - flight.risers * SS.flightRiseFt(flight, layout)).toFixed(4)),
            u: Number(landingEnds[landingEnds.length - 1].u.toFixed(3)) });
        }
        if (flight.offLanding) landingEnds.push({ e: flight.e0, u: station(flight.u0 - openingFt), railU: station(flight.u0) });
      });
      // THE BACKING RUNS BACK TO THE HEADER (jb, 11 Dec 2026, his blue line
      // along the floor out past the cut beam to the flight below): where
      // the opening was framed a few inches wider than the stair, the top
      // flight's backing fills out to the floor or beam the cut slices at
      // the opening's edge, rather than leaving a slot of air. In stair u,
      // how much further back than the 2" the backing reaches.
      const headerGap = (flight, c, station) => {
        const edge = station(flight.u0 - openingFt);
        const back = c > 0 ? -1 : 1;     // the station direction the backing grows
        const floorBand = (lo, hi, t, b) => t > top.floorTop - 0.15 && b < top.floorTop - 0.15;
        const ends = cutSolids.filter(box => floorBand(box.lo, box.hi, box.top, box.bottom))
          .map(box => (back < 0 ? box.hi : box.lo));
        headers.forEach(h => { if (h.top > top.floorTop - 0.3 && h.bottom < top.floorTop - 0.3) ends.push(back < 0 ? h.u1 : h.u0); });
        let best = null;
        ends.forEach(u => {
          const gap = (edge - u) * -back;   // how far behind the backing the solid's end stands
          if (gap > SAME_POINT_FT && gap <= 0.75 && (best == null || gap < best)) best = gap;
        });
        return best || 0;
      };
      // A band's [lo, hi] with each end a flight meets moved to that flight.
      const landingSpan = (lo, hi, e) => {
        let a = lo, b = hi;
        landingEnds.filter(end => Math.abs(end.e - e) < 0.05).forEach(end => {
          if (Math.abs(end.u - lo) <= Math.abs(end.u - hi)) { if (Math.abs(end.u - lo) < 1.5) a = end.u; } else if (Math.abs(end.u - hi) < 1.5) b = end.u;
        });
        return b - a > SAME_POINT_FT ? [a, b] : [lo, hi];
      };
      // ── THE RAIL RUNS ON THROUGH THE TURN (jb, 12 Dec 2026, TIMBER S3: "can
      // you make the top rail join, and make cut that extra peice at
      // bottom"). A landing's level rail stopped at the backing, 2" short
      // of the sloped rail starting over the top nosing; and the flight
      // onto a landing dropped plumb a riser at its last nosing to meet the
      // landing's rail. Now the slope runs on at the nosings' pitch till it
      // meets the landing's rail, 36" over the landing, and the level rail
      // runs from that point to the next flight's top nosing: one line.
      // ACROSS THE STAIR (jb, 12 Dec 2026, TIMBER S2: "left doesnt meet and
      // overlapped on right, maybe shift over the horiz line"): the level
      // rail ran on to the wall face, past the rail of the flight seen
      // end-on, which stands in from the stair's side. It stops on that rail.
      const endOnRailUs = [];
      paired.forEach(([run, flight]) => {
        if (!run || !flight) return;
        const c = run.dir.x * axis.x + run.dir.z * axis.z;
        if (Math.abs(c) > Math.SQRT1_2) return;
        const half = (Number(run.widthFt) || stair.widthFt) / 2;
        const rp = { x: -run.dir.z, z: run.dir.x };
        railSides.forEach(side => {
          const v = side * Math.max(0.05, half - SG.STAIR_RAIL_INSET_FT);
          endOnRailUs.push(projU({ x: run.start.x + rp.x * v, z: run.start.z + rp.z * v }));
        });
      });
      const railSpan = (lo, hi, e) => {
        let a = lo, b = hi;
        landingEnds.filter(end => Math.abs(end.e - e) < 0.05 && end.railU != null).forEach(end => {
          if (Math.abs(end.u - lo) < 1e-6) a = end.railU;
          else if (Math.abs(end.u - hi) < 1e-6) b = end.railU;
        });
        if (b < a) [a, b] = [b, a];
        endOnRailUs.forEach(u => {
          if (!(u > a + SAME_POINT_FT && u < b - SAME_POINT_FT)) return;
          if (b - u <= 0.75) b = u; else if (u - a <= 0.75) a = u;
        });
        return b - a > SAME_POINT_FT ? [a, b] : [lo, hi];
      };
      (parts.landings || []).forEach(landing => {
        const railed = railSides.length && landingRailKept(landing);
        const band = landing.flatIndex == null ? null : flatsSeen[landing.flatIndex];
        if (!band || !Array.isArray(landing.poly)) return;
        if (floorRuns(cut, axis, [{ points: landing.poly }]).length) return;
        if (!landing.poly.every(p => depthOf(p) > -SAME_POINT_FT)) return;
        const us = landing.poly.map(projU);
        const [lo, hi] = landingSpan(Math.max(Math.min(...markU), Math.min(...us)),
          Math.min(Math.max(...markU), Math.max(...us)), band.e);
        if (!(hi - lo > SAME_POINT_FT)) return;
        landSays.push({ level: Number(stair.levelId), cut: false, e: Number((top.floorTop + band.e).toFixed(4)), lo: Number(lo.toFixed(3)), hi: Number(hi.toFixed(3)) });
        plateAt(X(lo), X(hi), yOf(band.e + (railed ? RAIL_FT : 0)), yOf(band.e) + (8 / 12) * pxPerFt);
        beyond(() => {
          const x = X(lo), wid = (hi - lo) * pxPerFt;
          ctx.fillStyle = C.ground;   // the paper first: nothing beyond shows through
          ctx.fillRect(x, yOf(band.e), wid, (8 / 12) * pxPerFt);
          ctx.fillStyle = weight(C.assembly, 0.08);
          ctx.strokeStyle = ink(0.45); ctx.lineWidth = 1;
          ctx.fillRect(x, yOf(band.e), wid, (8 / 12) * pxPerFt);
          ctx.strokeRect(x, yOf(band.e), wid, (8 / 12) * pxPerFt);
          landingSheathing(x, wid, band.e);
          if (railed) {
            ctx.beginPath();
            landingRail(...railSpan(lo, hi, band.e), landing.poly, band.e).forEach(([a, b]) => {
              ctx.moveTo(X(a), yOf(band.e + RAIL_FT)); ctx.lineTo(X(b), yOf(band.e + RAIL_FT));
            });
            ctx.stroke();
          }
        });
        // Over the plate and the wall that is cut: drawn as cut, not seen.
        drawSheathingOut(lo, hi, band.e, false);
      });
      paired.forEach(([run, flight]) => {
        if (!flight || !run) return;
        const half = (Number(run.widthFt) || stair.widthFt) / 2;
        const d = run.dir;
        const rp = { x: -d.z, z: d.x };   // right hand, walking down
        const at = (s, v) => ({ x: run.start.x + d.x * s + rp.x * v, z: run.start.z + d.z * s + rp.z * v });
        const lenFt = Math.max(run.lenFt, flight.risers * runStep - layout.treadDepthIn / 12);
        const rect = [at(0, -half), at(lenFt, -half), at(lenFt, half), at(0, half)];
        const spans = floorRuns(cut, axis, [{ points: rect }]);
        // ── A FLIGHT THE CUT MISSES IS STILL IN THE ROOM ─────────────────
        //
        // Movie, 14 Oct, on S2 of the two-storey detached garage: "i cut a
        // section the other direction and the stairs don't show, they should
        // be on the left side". The stair stands against one side wall and
        // S2 runs down the other, so the cut passes it rather than through
        // it -- and every flight here began with "no crossing, nothing to
        // draw", which is the rule for what the cut SLICES and the wrong rule
        // for what the viewer SEES. A section shows the room: the far wall,
        // its windows, and the stair standing against it.
        //
        // BEYOND, NOT MERELY ELSEWHERE. Every corner has to be on the far
        // side of the cut line -- a flight behind the viewer's shoulder is
        // out of the picture, not in it -- and its stations have to fall
        // inside the drafter's own mark, so a stair in the next building
        // along does not wander onto this sheet.
        const mark = [projU(cut.startPt), projU(cut.endPt)];
        const markLo = Math.min(...mark), markHi = Math.max(...mark);
        const rectUs = rect.map(projU);
        const uLo = Math.min(...rectUs), uHi = Math.max(...rectUs);
        const seen = spans.length || !rect.every(p => depthOf(p) > -SAME_POINT_FT)
          || uHi <= markLo + SAME_POINT_FT || uLo >= markHi - SAME_POINT_FT
          ? null
          : { min: Math.max(markLo, uLo), max: Math.min(markHi, uHi) };
        if (!spans.length && !seen) return;
        const c = d.x * axis.x + d.z * axis.z;
        const uS = projU(run.start);
        // Stair u (this flight's) -> section station.
        const station = u => uS + (u - flight.u0) * c;
        if (Math.abs(c) > Math.SQRT1_2) {
          // WITH THE RUN: the whole flight in profile -- and a flight the cut
          // only PASSES draws the same profile in the lighter line everything
          // beyond the cut is drawn in, so a reader can tell what was sliced
          // from what was merely seen.
          // THE TOP STEP'S BACKING AND NOSING (jb, 11 Dec 2026): as the
          // STAIR SECTION page draws them -- the 1 1/2" backing on the
          // opening's edge, down the floor's depth (or a landing's 8"), and
          // the 1/2" nosing over it, in place of a riser standing up the
          // face of the floor.
          const floorDeepFt = Number.isFinite(top.floorBottom) && top.floorTop - top.floorBottom > 0.1
            ? top.floorTop - top.floorBottom : 1;
          const headOpts = flight === flights[0] ? { topBacking: { depthFt: floorDeepFt, reachFt: headerGap(flight, c, station) } }
            : flight.offLanding ? { topBacking: { depthFt: 8 / 12 } } : {};
          if (headOpts.topBacking) {
            const back = flight.u0 - openingFt - (headOpts.topBacking.reachFt || 0);
            headSays.push({ level: Number(stair.levelId), cut: !seen, e: Number((top.floorTop + flight.e0).toFixed(4)),
              depth: Number(headOpts.topBacking.depthFt.toFixed(4)),
              lo: Number(Math.min(station(back), station(flight.u0)).toFixed(3)), hi: Number(Math.max(station(back), station(flight.u0)).toFixed(3)) });
          }
          const profile = () => {
          SS.drawFlight(ctx, flight, layout, u => X(station(u)), yOf,
            seen ? { line: ink(0.45), stringer: weight(C.assembly, 0.08),
              tread: weight(C.face, 0.5), riser: weight(C.face, 0.5), under: C.ground } : inks, headOpts);
          if (railSides.length) {
            // 36" over the nosings, a step at the landing (SS.flightRailPoints).
            ctx.strokeStyle = seen ? ink(0.45) : C.line;
            ctx.lineWidth = seen ? 1 : 2;
            ctx.beginPath();
            // Onto a landing the slope runs on to meet the landing's rail
            // (railSpan above), no plumb step at the last nosing.
            const railPts = flight.ontoLanding
              ? [{ u: flight.u0, e: flight.e0 }, { u: flight.u0 + flight.risers * runStep, e: flight.e0 - flight.risers * SS.flightRiseFt(flight, layout) }]
              : SS.flightRailPoints(flight, layout);
            railPts.forEach((p, i) => {
              const x = X(station(p.u)), y = yOf(p.e + RAIL_FT);
              if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
            });
            ctx.stroke();
          }
          };
          if (seen) beyond(profile); else profile();
          // THE HEADROOM OVER THIS FLIGHT (jb, 14 Dec 2026): a flight the cut
          // slices along its run is measured, after everything is drawn, from
          // its nosing line up to the lowest thing over it (sectionStairHeadroom).
          if (!seen) {
            const rise = SS.flightRiseFt(flight, layout);
            const uEnd = flight.u0 + flight.risers * runStep;
            headroomRuns.push({
              key: `${stair.id}:${flights.indexOf(flight)}`,
              stair: String(stair.id), level: Number(stair.levelId),
              uA: station(flight.u0), eA: top.floorTop + flight.e0,
              uB: station(uEnd), eB: top.floorTop + flight.e0 - flight.risers * rise,
              under: U => top.floorTop + SS.notchRootE(flight, layout, flight.u0 + (U - uS) / c)
                - SS.STAIR_STRINGER_DROP_IN / 12,
              start: run.start, dir: d, half, lenFt, uS, c,
            });
          }
          plateAt(X(station(flight.u0)), X(station(flight.u0 + flight.risers * runStep)),
            yOf(flight.e0 + (railSides.length ? RAIL_FT : 0)), yOf(flight.e0 - flight.risers * SS.flightRiseFt(flight, layout)) + (10 / 12) * pxPerFt);
          if (railSides.length) {
            const railPts = flight.ontoLanding
              ? [{ u: flight.u0, e: flight.e0 }, { u: flight.u0 + flight.risers * runStep, e: flight.e0 - flight.risers * SS.flightRiseFt(flight, layout) }]
              : SS.flightRailPoints(flight, layout);
            flightRailSays.push({ level: Number(stair.levelId), pts: railPts.map(p => ({ u: Number(station(p.u).toFixed(3)), e: Number(p.e.toFixed(4)) })) });
          }
          return;
        }
        // ACROSS THE RUN AND BEYOND THE CUT: the flight end-on, every nosing
        // a light line across its width with the stringers down each side.
        // The sliced case below is the same picture with one tread cut
        // through it; this one has no cut tread because nothing was cut.
        if (seen) {
          plateAt(X(seen.min), X(seen.max), yOf(flight.e0 + RAIL_FT), yOf(flight.e0 - flight.risers * SS.flightRiseFt(flight, layout)));
          beyond(() => {
          const xa = X(seen.min), xb = X(seen.max);
          const eEnd = flight.e0 - flight.risers * SS.flightRiseFt(flight, layout);
          ctx.strokeStyle = ink(0.45); ctx.lineWidth = 0.75;
          ctx.beginPath();
          for (let j = 0; j <= flight.risers; j += 1) {
            const y = yOf(flight.e0 - j * SS.flightRiseFt(flight, layout));
            ctx.moveTo(xa, y); ctx.lineTo(xb, y);
          }
          ctx.moveTo(xa, yOf(flight.e0)); ctx.lineTo(xa, yOf(eEnd));
          ctx.moveTo(xb, yOf(flight.e0)); ctx.lineTo(xb, yOf(eEnd));
          ctx.stroke();
          });
          if (railSides.length) {
            // END-ON, the rail is a line down the page 36" over the nosings,
            // from the top of the flight to the bottom of it.
            const eEnd = flight.e0 - flight.risers * SS.flightRiseFt(flight, layout);
            // Drawn at a rail's own weight: a short flight's rail seen end-on
            // is the only sign of it on the section, and a light line beside
            // a door jamb was lost.
            beyond(() => {
            ctx.strokeStyle = C.line; ctx.lineWidth = 2;
            ctx.beginPath();
            railSides.forEach(side => {
              const x = X(projU(at(0, side * Math.max(0.05, half - SG.STAIR_RAIL_INSET_FT))));
              ctx.moveTo(x, yOf(flight.e0 + RAIL_FT));
              ctx.lineTo(x, yOf(eEnd + RAIL_FT));
            });
            ctx.stroke();
            }, true);
            railSides.forEach(side => endOnSays.push({ level: Number(stair.levelId),
              u: Number(projU(at(0, side * Math.max(0.05, half - SG.STAIR_RAIL_INSET_FT))).toFixed(3)),
              top: Number((flight.e0 + RAIL_FT).toFixed(4)), bottom: Number((eEnd + RAIL_FT).toFixed(4)) }));
          }
          return;
        }
        // ACROSS THE RUN: where along the flight the cut slices it.
        const span = spans.reduce((a, b) => (b.max - b.min > a.max - a.min ? b : a));
        const mid = ptAtU((span.min + span.max) / 2);
        const s = (mid.x - run.start.x) * d.x + (mid.z - run.start.z) * d.z;
        const k = Math.max(1, Math.min(flight.risers - 1, Math.ceil(s / runStep - 1e-6)));
        const eTread = flight.e0 - k * SS.flightRiseFt(flight, layout);
        const treadThk = SS.STAIR_TREAD_THICK_IN / 12;
        const strW = 1.5 / 12;
        const nosingE = u => flight.e0 - u * (SS.flightRiseFt(flight, layout) / runStep);
        const xa = X(span.min), xb = X(span.max);
        plateAt(xa, xb, yOf(flight.e0 + RAIL_FT), yOf(flight.e0 - flight.risers * SS.flightRiseFt(flight, layout)));
        // Beyond: every other tread on the far side, a light nosing line
        // across the width, with the stringers' outline down (or up) to it.
        const far = (depthOf(at(lenFt, 0)) > depthOf(at(0, 0))) ? 1 : -1;
        const farSteps = [];
        for (let j = 1; j < flight.risers; j += 1) if ((j - k) * far > 0) farSteps.push(j);
        beyond(() => {
        ctx.strokeStyle = ink(0.45); ctx.lineWidth = 0.75;
        ctx.beginPath();
        farSteps.forEach(j => {
          const y = yOf(flight.e0 - j * SS.flightRiseFt(flight, layout));
          ctx.moveTo(xa, y); ctx.lineTo(xb, y);
        });
        if (farSteps.length) {
          const eEnd = far > 0 ? flight.e0 - flight.risers * SS.flightRiseFt(flight, layout) : flight.e0;
          ctx.moveTo(xa, yOf(eTread)); ctx.lineTo(xa, yOf(eEnd));
          ctx.moveTo(xb, yOf(eTread)); ctx.lineTo(xb, yOf(eEnd));
        }
        ctx.stroke();
        });
        // The cut: the tread the line passes through, and a stringer each side.
        ctx.strokeStyle = C.line; ctx.lineWidth = 1.25;
        ctx.fillStyle = weight(C.assembly, 0.3);
        const yT = yOf(eTread), hT = treadThk * pxPerFt;
        ctx.fillRect(xa, yT, xb - xa, hT);
        ctx.strokeRect(xa, yT, xb - xa, hT);
        const strTop = eTread - treadThk;
        const strBottom = SS.notchRootE(flight, layout, flight.u0 + s) - SS.STAIR_STRINGER_DROP_IN / 12;
        const sx = strW * pxPerFt;
        [xa, xb - sx].forEach(x => {
          ctx.fillRect(x, yOf(strTop), sx, (strTop - strBottom) * pxPerFt);
          ctx.strokeRect(x, yOf(strTop), sx, (strTop - strBottom) * pxPerFt);
        });
        // The rail: seen end-on it runs straight up or down the page, 36"
        // over the nosings from the slice to the flight's far end.
        const end = SS.flightRailEnd(flight, layout);
        const eFar = far > 0 ? end.e : flight.e0;
        ctx.strokeStyle = C.line; ctx.lineWidth = 2;
        ctx.beginPath();
        railSides.forEach(side => {
          const x = X(projU(at(s, side * Math.max(0.05, half - SG.STAIR_RAIL_INSET_FT))));
          ctx.moveTo(x, yOf(nosingE(s) + RAIL_FT));
          ctx.lineTo(x, yOf(eFar + RAIL_FT));
        });
        ctx.stroke();
      });
      // The landing of a turned stair, where the cut crosses it: a level
      // band 8" deep at the foot of the first flight.
      // A U's two landings each at their own height (stairUnfold's flats).
      const flats = SS.stairUnfold ? SS.stairUnfold(layout, parts.split).flats : [];
      (parts.landings || []).forEach(landing => {
        const band = landing.flatIndex == null ? null : flats[landing.flatIndex];
        if (!band) return;
        const eL = band.e;
        floorRuns(cut, axis, [{ points: landing.poly }]).forEach(run => {
          const [min, max] = landingSpan(run.min, run.max, eL);
          const span = { min, max };
          landSays.push({ level: Number(stair.levelId), cut: true, e: Number((top.floorTop + eL).toFixed(4)), lo: Number(min.toFixed(3)), hi: Number(max.toFixed(3)) });
          plateAt(X(min), X(max), yOf(eL + (railSides.length ? RAIL_FT : 0)), yOf(eL) + (8 / 12) * pxPerFt);
          ctx.fillStyle = weight(C.assembly, 0.15);
          ctx.strokeStyle = C.line; ctx.lineWidth = 1.25;
          const x = X(span.min), wid = (span.max - span.min) * pxPerFt;
          const landFill = ctx.fillStyle;
          ctx.fillStyle = C.ground; ctx.fillRect(x, yOf(eL), wid, (8 / 12) * pxPerFt);
          ctx.fillStyle = landFill;
          ctx.fillRect(x, yOf(eL), wid, (8 / 12) * pxPerFt);
          ctx.strokeRect(x, yOf(eL), wid, (8 / 12) * pxPerFt);
          landingSheathing(x, wid, eL);
          drawSheathingOut(span.min, span.max, eL, true);
          if (railSides.length && landingRailKept(landing)) {
            ctx.strokeStyle = C.line; ctx.lineWidth = 2;
            ctx.beginPath();
            landingRail(...railSpan(span.min, span.max, eL), landing.poly, eL).forEach(([a, b]) => {
              ctx.moveTo(X(a), yOf(eL + RAIL_FT)); ctx.lineTo(X(b), yOf(eL + RAIL_FT));
            });
            ctx.stroke();
          }
        });
      });
      ctx.restore();
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-landing-rails', JSON.stringify(railSays));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-end-on-rails', JSON.stringify(endOnSays));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-stair-heads', JSON.stringify(headSays));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-landings', JSON.stringify(landSays));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-landing-sheathing', JSON.stringify(sheathAll));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-flight-feet', JSON.stringify(footSays));
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-section-flight-rails', JSON.stringify(flightRailSays));
    return plates;
  }

  // One crossed wall on the section: the stud rectangle for its level, with
  // any fenestration the cut happens to pass through read out of the wall —
  // doors clear to the head, windows hang from it to a default sill.
  // `inks` IS THE HOISTED TABLE and the reason it is a ninth argument rather
  // than a lookup. This runs ONCE PER WALL CROSSING, so deriving the table
  // here spread eight keys into a fresh object for every wall in the section
  // -- pure waste on the one path in this file that is already in a frame
  // budget (model-html-seats holds an edit under one long task with four live
  // elevations). drawCutView builds it once and hands it down.
  //
  // IT STILL DERIVES ITS OWN when called without one: this function is
  // exported, and a caller reaching for it directly gets paper rather than a
  // crash.
  // ── A MADE WALL TYPE'S SLICES IN SECTION (jb, 16 Nov 2026) ───────────────
  // A wall of a type made on the CREATE WALL TYPE card is cut through every
  // slice: each gets its shade (concrete, batt, a grey, white ...) and a line
  // between it and the next, across the band from `topFt` down to `bottomFt`.
  // Sections show the WHOLE wall, whatever the slices say about plans.
  const SECTION_SLICE_SHADES = Object.freeze({
    black: '#000000', grey: '#808080', lightgrey: '#c8c8c8', white: '#ffffff', insulation: '#cde4f8',
  });
  // WHERE A CROSSED FOUNDATION WALL'S CONCRETE LIES along the section, in
  // u: the run of slices its FOUNDATION plan shows (a slice flagged
  // `fdn: false` is lining), laid out the way sectionSlices lays them. A
  // wall without slices is concrete through.
  function sectionConcreteSpan(crossing) {
    const lo = crossing.u - crossing.width / 2, hi = crossing.u + crossing.width / 2;
    const WT = window.DraftWallTypes;
    const wall = crossing?.wall;
    if (!WT?.isUserWallTypeId || !WT.sliceShows || !wall || !WT.isUserWallTypeId(wall.wallType)) return { lo, hi };
    const type = WT.wallTypeOf(wall);
    if (!type?.layers?.length || !(type.totalIn > 0)) return { lo, hi };
    const layers = wall.sliceFlip === true && type.user ? [...type.layers].reverse() : type.layers;
    const scale = crossing.width / (type.totalIn / 12);
    const sign = crossing.sliceSign === -1 ? -1 : 1;
    let acc = 0, cLo = null, cHi = null;
    layers.forEach(layer => {
      const run = (layer.in / 12) * scale;
      const a = sign > 0 ? lo + acc : hi - acc - run;
      acc += run;
      if (!(run > 0) || !WT.sliceShows(layer, 'fdn')) return;
      cLo = cLo == null ? a : Math.min(cLo, a);
      cHi = cHi == null ? a + run : Math.max(cHi, a + run);
    });
    return cLo == null ? { lo, hi } : { lo: cLo, hi: cHi };
  }

  function sectionSlices(ctx, X, Y, pxPerFt, crossing, topFt, bottomFt, C) {
    const WT = window.DraftWallTypes;
    const wall = crossing?.wall;
    if (!WT?.isUserWallTypeId || !wall || !WT.isUserWallTypeId(wall.wallType)) return;
    const type = WT.wallTypeOf(wall);
    if (!type?.layers?.length || !(type.totalIn > 0) || !(topFt > bottomFt)) return;
    const layers = wall.sliceFlip === true && type.user ? [...type.layers].reverse() : type.layers;
    const scale = crossing.width / (type.totalIn / 12);
    const lo = crossing.u - crossing.width / 2, hi = crossing.u + crossing.width / 2;
    const sign = crossing.sliceSign === -1 ? -1 : 1;
    const yTop = Y(topFt), h = (topFt - bottomFt) * pxPerFt;
    let acc = 0;
    const faces = [];
    ctx.save();
    layers.forEach((layer, index) => {
      const run = (layer.in / 12) * scale;
      const a = sign > 0 ? lo + acc : hi - acc - run;
      const b = a + run;
      acc += run;
      if (index < layers.length - 1) faces.push(sign > 0 ? b : a);
      if (!(run > 0)) return;
      const x0 = X(a), w = (b - a) * pxPerFt;
      const shade = layer.fill === 'concrete' ? weight(C.concrete, 0.5) : SECTION_SLICE_SHADES[layer.fill];
      if (shade) { ctx.fillStyle = shade; ctx.fillRect(x0, yTop, w, h); }
      if (layer.fill === 'insulation' || layer.fill === 'concrete') {
        ctx.save();
        ctx.beginPath(); ctx.rect(x0, yTop, w, h); ctx.clip();
        ctx.strokeStyle = layer.fill === 'insulation' ? 'rgba(70,130,200,0.5)' : weight(C.ink, 0.35);
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        const step = layer.fill === 'insulation' ? 6 : 5;
        for (let k = -h; k < w + h; k += step) { ctx.moveTo(x0 + k, yTop + h); ctx.lineTo(x0 + k + h, yTop); }
        ctx.stroke();
        ctx.restore();
      }
    });
    ctx.strokeStyle = C.line; ctx.lineWidth = 0.75;
    ctx.beginPath();
    faces.forEach(f => { ctx.moveTo(X(f), yTop); ctx.lineTo(X(f), yTop + h); });
    ctx.stroke();
    ctx.restore();
  }

  // ── THE FINISH, CUT (jb, 27 Nov 2026) ─────────────────────────────────
  //
  // A section through an outside wall cuts its cladding too: a layer its own
  // thickness (wall-types.js finishById, the house's number) standing off the
  // wall's outside face, from the sill -- over the rim, as the elevations
  // clad it -- to the plate, each finish its own piece. Masonry is hatched;
  // the thin finishes are a line's width at any scale a section is drawn at.
  //
  // THE OUTSIDE IS THE REFERENCE LINE'S SIDE: an outside wall keeps its
  // outline on its exterior face (refLine 'left' / 'right'); a centre-line
  // wall is a partition and wears no cladding here. Where the cut goes
  // through an opening the layer stops at the head and the sill, as the
  // cladding does round a window.
  // WHERE A WALL STANDS TALL THROUGH ITS FLOOR PACKAGE (geometry-2d
  // tallWallSpans): its floor's opening runs out through it. Asked of the
  // env's floors and their openings, once per wall per env.
  const tallSpansCache = new WeakMap();
  function tallSpansOf(env, wall) {
    if (!wall || !env || typeof env.floors !== 'function' || typeof env.floorOpenings !== 'function') return [];
    const G = geo();
    if (!G || !G.tallWallSpansOn) return [];
    let byWall = tallSpansCache.get(env);
    if (!byWall) { byWall = new Map(); tallSpansCache.set(env, byWall); }
    if (byWall.has(wall)) return byWall.get(wall);
    let spans = [];
    try {
      const floors = env.floors().filter(f => f && Number(f.levelId) === Number(wall.levelId));
      const openings = floors.flatMap(f => env.floorOpenings(f.id) || []);
      spans = openings.length ? G.tallWallSpansOn(wall, null, floors, openings) : [];
    } catch (e) { spans = []; }
    byWall.set(wall, spans);
    return spans;
  }
  function tallWallAt(env, wall, along) {
    return Number.isFinite(along) && tallSpansOf(env, wall).some(s => along > s.a - 1e-6 && along < s.b + 1e-6);
  }

  function sectionFinishLayer(ctx, X, Y, pxPerFt, crossing, level, bottom, top, opening, fdn, C) {
    const WT = window.DraftWallTypes;
    const { wall } = crossing;
    if (!WT || !WT.finishAtFt || !wall || !wall.start || !wall.end) return;
    const ref = wall.refLine || 'center';
    if (ref !== 'left' && ref !== 'right') return;
    if ((wall.view || 'plan') !== 'plan') return;
    const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
    if (!(len > SAME_POINT_FT)) return;
    const nx = -(wall.end.z - wall.start.z) / len, nz = (wall.end.x - wall.start.x) / len;
    // The crossing's axis is not handed in; the slice sign carries its side.
    const axisDotNSign = crossing.sliceSign === -1 ? -1 : 1;
    const outN = ref === 'left' ? -1 : 1;           // the outside, in +n units
    const outU = outN * axisDotNSign;               // ... and along the cut
    const faceU = crossing.u + outU * crossing.width / 2;
    const stretch = crossing.width / ((WT.wallThicknessFt ? WT.wallThicknessFt(wall) : 5.5 / 12) || crossing.width);
    const firstStorey = fdn && Number.isFinite(fdn.wallTop) && level.floorBottom <= fdn.wallTop + 0.6;
    const sill = crossing.garage ? bottom - GARAGE_BEAM_PLATE_IN / 12
      : (Number.isFinite(level.floorBottom) ? level.floorBottom - (firstStorey ? houseSillPlateFt() : 0) : bottom);
    const lines = { sill, plate: top, head: top };
    const finishAt = e => {
      const bands = Array.isArray(wall.finishBands) ? wall.finishBands : [];
      for (let i = bands.length - 1; i >= 0; i -= 1) {
        const r = WT.bandRange(bands[i], lines);
        const sp = WT.bandSpan(bands[i], 0, len);
        if (r && sp && e >= r.lo && e < r.hi && crossing.alongWall >= sp.lo && crossing.alongWall < sp.hi) return bands[i].finishId;
      }
      return wall.finish || WT.DEFAULT_FINISH_ID;
    };
    let gap = null;
    if (opening) {
      const headFt = opening.headHeight > 0 ? opening.headHeight : 6 + 10 / 12;
      const sillFt = windowSillFt(opening);
      const rise = opening.type === 'door' ? doorRiseFt(opening) : 0;
      const rakeDrop = opening.type === 'window' && geo() && geo().windowHeadDropFt
        ? geo().windowHeadDropFt(opening, crossing.alongWall - opening.offset) : 0;
      gap = { lo: opening.type === 'window' ? bottom + sillFt : Math.min(sill, bottom + rise),
        hi: Math.min(bottom + rise + headFt - rakeDrop, top) };
    }
    const STEPS = 48;
    const runs = [];
    for (let i = 0; i < STEPS; i += 1) {
      const a = sill + (top - sill) * i / STEPS, b = sill + (top - sill) * (i + 1) / STEPS;
      const m = (a + b) / 2;
      const id = gap && m > gap.lo && m < gap.hi ? null : finishAt(m);
      const last = runs[runs.length - 1];
      if (last && last.id === id) last.b = b; else runs.push({ a, b, id });
    }
    ctx.save();
    runs.forEach(run => {
      if (!run.id) return;
      const finish = WT.finishById(run.id);
      const th = (Number(finish.thicknessIn) || 0) / 12 * stretch;
      if (!(th * pxPerFt >= 0.75)) return;
      const u0 = faceU, u1 = faceU + outU * th;
      const x0 = Math.min(X(u0), X(u1)), w = Math.abs(X(u1) - X(u0));
      const yTop = Y(run.b), h = (run.b - run.a) * pxPerFt;
      ctx.fillStyle = finish.masonry ? weight(C.ink, 0.14) : weight(C.ink, 0.06);
      ctx.fillRect(x0, yTop, w, h);
      if (finish.masonry && w >= 3) {
        ctx.save();
        ctx.beginPath(); ctx.rect(x0, yTop, w, h); ctx.clip();
        ctx.strokeStyle = weight(C.ink, 0.45); ctx.lineWidth = 0.6;
        ctx.beginPath();
        for (let k = -w; k < h + w; k += 4) { ctx.moveTo(x0, yTop + k); ctx.lineTo(x0 + w, yTop + k - w); }
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = C.line; ctx.lineWidth = 0.75;
      ctx.strokeRect(x0, yTop, w, h);
    });
    ctx.restore();
  }

  // THE WINDOW UNIT IN SECTION, cut out of a wall already drawn: the gap
  // between sill and head painted back to paper, the wall's cut edges over
  // and under it, and the unit -- 2x6 frame members at head and sill (only
  // where this piece HAS them) reaching 1/2" past each face, two panes 1/2"
  // apart between. Used for the concrete and for a piece run into a wall.
  function paintSectionWindow(ctx, X, Y, pxPerFt, u, width, bot, top, hasSill, hasHead, C, INK, ink, wall, depth) {
    const x = X(u - width / 2), wid = width * pxPerFt;
    ctx.save();
    ctx.setLineDash([]);
    ctx.fillStyle = C.ground;
    ctx.fillRect(x - 1, Y(top), wid + 2, (top - bot) * pxPerFt);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
    ctx.beginPath();
    if (top < wall.wallTop - SAME_POINT_FT) { ctx.moveTo(x, Y(top)); ctx.lineTo(x + wid, Y(top)); }
    if (bot > wall.wallFoot + SAME_POINT_FT) { ctx.moveTo(x, Y(bot)); ctx.lineTo(x + wid, Y(bot)); }
    ctx.stroke();
    ctx.fillStyle = C.face; ctx.lineWidth = 1;
    // A BASEMENT WINDOW AS DEEP AS THE WALL OVER IT (jb, 3 Dec 2026,
    // windowDepthBands): the unit stands in that wall's plane, flush with it,
    // and the rest of the concrete's depth is the framed-out return, open to
    // the basement up to the concrete's top, where the ledge is, the jamb of
    // the return seen beyond the cut. `depth` is that plane on the cut,
    // { u0, u1 }.
    if (depth && depth.u1 - depth.u0 > 0.05) {
      const ru0 = depth.u0 - (u - width / 2) > 0.01 ? u - width / 2 : depth.u1;
      const ru1 = depth.u0 - (u - width / 2) > 0.01 ? depth.u0 : u + width / 2;
      if (!hasHead && ru1 - ru0 > 0.01) {
        ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.moveTo(X(ru0), Y(top)); ctx.lineTo(X(ru1), Y(top)); ctx.stroke();
        // And the return's jamb seen past the glass, light: the inside face
        // of the unit up from the sill to the ledge.
        // A touch darker than it was (0.35), jb 12 Dec 2026: "can we darken
        // the 'background line' just a bit more". Still well under the cut.
        ctx.strokeStyle = ink(0.5); ctx.lineWidth = 1;
        const jx = depth.u0 - (u - width / 2) > 0.01 ? depth.u0 : depth.u1;
        ctx.beginPath(); ctx.moveTo(X(jx), Y(top)); ctx.lineTo(X(jx), Y(bot)); ctx.stroke();
        ctx.strokeStyle = INK;
      }
      u = (depth.u0 + depth.u1) / 2;
      width = depth.u1 - depth.u0;
    }
    const frameDeep = depth ? width : Math.max(6 / 12, width + 1 / 12);
    const fx = X(u - frameDeep / 2), fw = frameDeep * pxPerFt;
    const frameThick = (2 / 12) * pxPerFt;
    ctx.lineWidth = 1;
    if (hasHead) { ctx.fillRect(fx, Y(top), fw, frameThick); ctx.strokeRect(fx, Y(top), fw, frameThick); }
    if (hasSill) { ctx.fillRect(fx, Y(bot + 2 / 12), fw, frameThick); ctx.strokeRect(fx, Y(bot + 2 / 12), fw, frameThick); }
    const glassTop = top - (hasHead ? 2 / 12 : 0), glassBottom = bot + (hasSill ? 2 / 12 : 0);
    [0.375 / 12, -0.375 / 12].forEach(off => {
      const gx = X(u + off);
      ctx.beginPath(); ctx.moveTo(gx, Y(glassTop)); ctx.lineTo(gx, Y(glassBottom)); ctx.stroke();
    });
    ctx.restore();
  }

  function drawSectionWall(env, ctx, X, Y, pxPerFt, crossing, level, opts, inks, fdn) {
    const C = inks || inksFor(opts);
    const ink = a => weight(C.ink, a);
    const INK = C.line;
    const HEAD_FT = 6 + 10 / 12;          // default door / window head
    const SILL_FT = 3;                    // default window sill
    const { wall, u, width, alongWall } = crossing;
    const x = X(u - width / 2), wid = width * pxPerFt;
    // ── A GARAGE HAS NO FLOOR TO STAND ON ───────────────────────────────
    //
    // Movie, 25 Sep, on the section: "we need extra 1'-0 5/8" of wall added
    // to the bottom of the garage wall to meet the top of the sill plate
    // (main floor joists + sheathing height". That is DEFAULT_FLOOR_THICKNESS
    // exactly -- 11 7/8" TJI + 3/4" sheathing -- and it is the measure of
    // what this line was missing.
    //
    // sectionWallCrossings has put `garage` on every crossing since audit C5
    // and this painter never read it, so a garage wall stood on level.floorTop
    // like a house wall: the top of the MAIN FLOOR DECK. A house wall belongs
    // there. A garage has no joists and no deck under it -- its wall runs down
    // past where that floor would be and lands on the sill plate on its own
    // foundation, one whole floor package lower.
    //
    // THE ELEVATION ALREADY KNEW (drawElevationView's garageBase), which is
    // why the two views of the same garage disagreed by a foot -- and why the
    // PROJECT page, which draws sections, is where Movie saw it.
    //
    // The wall TOP does not move: the extra height is added at the BOTTOM, so
    // the garage plate still lines up with the storey it shares.
    const bottom = crossing.garage && fdn
      ? garageBearing(env, fdn, crossing.garage)
      : level.floorTop;
    // A gable-end wall climbs to its roof (gableTopOf, jb 2 Dec 2026).
    const top = opts && Number.isFinite(opts.gableTop) ? opts.gableTop : level.wallTop;
    // A TALL WALL (jb, 1 Dec 2026; geometry-2d tallWallSpans): where its
    // floor's opening runs out through the wall there is no floor under it,
    // and the wall goes on down through the floor package to the plate or
    // sill it bears on. `bottom` stays the floor the doors stand on.
    const tall = !crossing.garage && tallWallAt(env, wall, alongWall);
    const foot = tall && Number.isFinite(level.floorBottom) ? Math.min(bottom, level.floorBottom) : bottom;
    const ownOpening = env.fenestrations().find(f => f.wallId === wall.id
      && Math.abs(alongWall - f.offset) < f.width / 2);
    // A WINDOW RUN INTO THIS WALL from the one below or above (jb, 2 Dec
    // 2026), or this wall's own window running on past it.
    const stackedHere = (opts && opts.stackedPieces && opts.stackedPieces.get(String(wall.id))) || [];
    const piece = ownOpening ? stackedHere.find(p => p.own && p.f === ownOpening) || null
      : stackedHere.find(p => !p.own && Math.abs(alongWall - p.offset) < p.width / 2) || null;
    // (A sill of 0 is "at the floor" here, not "unset": kept a hair above.)
    const opening = ownOpening || (piece ? { ...piece.f, sillHeight: Math.max(piece.sill, 1e-4), headHeight: piece.head } : null);
    sectionFinishLayer(ctx, X, Y, pxPerFt, crossing, level, bottom, top, opening, fdn, C);
    // ONE WALL THROUGH THE FLOOR (jb, 12 Dec 2026): a tall wall's foot that
    // lands on the cut wall below (jointBelow, worked out by the caller) is
    // not a joint. The wall below was painted first; its top edge and this
    // wall's bottom edge are painted out across the width the two share,
    // and the wall's fill (and any slices) laid back over that strip.
    const healJoint = () => {
      const j = opts && opts.jointBelow;
      if (!j || !tall || Math.abs(j.foot - foot) > SAME_POINT_FT) return;
      const yj = Y(j.foot), x0 = X(j.lo), x1 = X(j.hi);
      if (!(x1 - x0 > 2)) return;
      const band = 2;
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, yj - band, x1 - x0, band * 2); ctx.clip();
      ctx.fillStyle = C.ground; ctx.fillRect(x0, yj - band, x1 - x0, band * 2);
      ctx.fillStyle = ink(0.12); ctx.fillRect(x0, yj - band, x1 - x0, band * 2);
      sectionSlices(ctx, X, Y, pxPerFt, crossing, j.foot + band * 2 / pxPerFt, j.foot - band * 2 / pxPerFt, C);
      ctx.restore();
      // The faces run on straight through where the joint was.
      ctx.save();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(x0, yj - band - 1); ctx.lineTo(x0, yj + band + 1);
      ctx.moveTo(x1, yj - band - 1); ctx.lineTo(x1, yj + band + 1);
      ctx.stroke();
      ctx.restore();
    };
    ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
    ctx.fillStyle = ink(0.12);
    if (!opening) {
      ctx.fillRect(x, Y(top), wid, (top - foot) * pxPerFt);
      sectionSlices(ctx, X, Y, pxPerFt, crossing, top, foot, C);
      ctx.strokeRect(x, Y(top), wid, (top - foot) * pxPerFt);
      healJoint();
      return;
    }
    const headFt = piece && !piece.own ? piece.head : opening.headHeight > 0 ? opening.headHeight : HEAD_FT;
    const sillFt = piece && !piece.own ? piece.sill : windowSillFt(opening, SILL_FT);
    // ── A GARAGE DOOR STANDS ON THE FLOOR, NOT ON THE PLATE ─────────────
    //
    // The elevation learned this in board #45's first half; the section stood
    // every door on `bottom`, which for a garage wall is the top of its sill
    // plate -- grade + 15 1/2" on a hung beam, 5 1/2" clear of the garage
    // floor this same painter drew below it. The door hung in the air.
    //
    // THE FLOOR IS WHERE IT IS, buck and all: `garageFloorAt` is the top of
    // the slab poured into the void, which is what the door closes onto and
    // the reason the void is formed at all.
    //
    // AND AN EXTERIOR DOOR STANDS ON A THRESHOLD -- Movie, 26 Sep: *"we should
    // put the exterior 'mandoor's thresholds at 1/2" ... and usually there is
    // one on exterior doors"*. An OVERHEAD door takes none; it seals to the
    // slab. Only a door on a GARAGE wall is answered here: a section crosses
    // interior walls too, and nothing in the model marks a door exterior, so
    // the house's doors keep the floor they had rather than get a sill this
    // painter guessed at.
    const stands = opening.type === 'door' && crossing.garage && fdn
      ? garageFloorAt(env, fdn, crossing.garage, doorPoint(wall, opening))
        + (opening.garage || isDoorOpening(opening) ? 0 : DOOR_THRESHOLD_IN / 12) + doorRiseFt(opening)
      : bottom + (opening.type === 'door' ? doorRiseFt(opening) : 0);
    const gapBottom = opening.type === 'door' ? stands : piece && !piece.hasSill ? bottom : bottom + sillFt;
    // FROM FLOOR moves the whole door, its head with it. A ROUNDED OPENING
    // (jb, 8 Dec 2026) is cut where the arch is at the cut, not at its crown.
    const archDrop = isDoorOpening(opening) && openingArch(opening) === 'round' && geo() && geo().openingArchDropFt
      ? geo().openingArchDropFt(opening.width, headFt, alongWall - opening.offset, 'round') : 0;
    // A SLOPED-TOP WINDOW (jb, 11 Dec 2026) likewise, where its head is at
    // the cut (geometry-2d windowHeadDropFt); a piece run on keeps its own.
    const rakeDrop = opening.type === 'window' && (!piece || piece.own) && geo() && geo().windowHeadDropFt
      ? geo().windowHeadDropFt(opening, alongWall - opening.offset) : 0;
    const gapTop = Math.min(bottom + headFt - archDrop - rakeDrop + (opening.type === 'door' ? doorRiseFt(opening) : 0), top);
    // Above the head (header + plates) and, for windows, below the sill.
    if (top - gapTop > SAME_POINT_FT) {
      ctx.fillRect(x, Y(top), wid, (top - gapTop) * pxPerFt);
      sectionSlices(ctx, X, Y, pxPerFt, crossing, top, gapTop, C);
      ctx.strokeRect(x, Y(top), wid, (top - gapTop) * pxPerFt);
    }
    if (gapBottom > foot + SAME_POINT_FT) {
      ctx.fillRect(x, Y(gapBottom), wid, (gapBottom - foot) * pxPerFt);
      sectionSlices(ctx, X, Y, pxPerFt, crossing, gapBottom, foot, C);
      ctx.strokeRect(x, Y(gapBottom), wid, (gapBottom - foot) * pxPerFt);
      healJoint();
    }
    ctx.fillStyle = C.face; ctx.lineWidth = 1;
    if (opening.type === 'window') {
      // The window unit in section: 2x6 frame members at head and sill
      // reaching 1/2" past each wall face, double glazing between them —
      // two 1/4" panes 1/2" apart — with 1/2" square stops between and on
      // each side of the glass.
      const frameDeep = Math.max(6 / 12, width + 1 / 12);
      const fx = X(u - frameDeep / 2), fw = frameDeep * pxPerFt;
      const frameThick = (2 / 12) * pxPerFt;
      const withHead = !piece || piece.hasHead, withSill = !piece || piece.hasSill;
      if (withHead) {
        ctx.fillRect(fx, Y(gapTop), fw, frameThick);
        ctx.strokeRect(fx, Y(gapTop), fw, frameThick);
      }
      if (withSill) {
        ctx.fillRect(fx, Y(gapBottom + 2 / 12), fw, frameThick);
        ctx.strokeRect(fx, Y(gapBottom + 2 / 12), fw, frameThick);
      }
      // THROUGH THE FLOOR UNDER IT (jb, 2 Dec 2026): a piece running on down
      // past this wall's floor opens the rim and plate under it, across the
      // wall's thickness, down to the top of the wall below.
      const bandLo = piece && !piece.hasSill && piece.bandSill < 0 ? bottom + piece.bandSill : null;
      if (bandLo != null) {
        ctx.save();
        ctx.fillStyle = C.ground;
        ctx.fillRect(x, Y(bottom), wid, (bottom - bandLo) * pxPerFt);
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, Y(bottom)); ctx.lineTo(x, Y(bandLo));
        ctx.moveTo(x + wid, Y(bottom)); ctx.lineTo(x + wid, Y(bandLo));
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = C.face; ctx.strokeStyle = INK; ctx.lineWidth = 1;
      }
      const glassTop = gapTop - (withHead ? 2 / 12 : 0);
      const glassBottom = bandLo != null ? bandLo : gapBottom + (withSill ? 2 / 12 : 0);
      [0.375 / 12, -0.375 / 12].forEach(off => {
        const gx = X(u + off);
        ctx.beginPath(); ctx.moveTo(gx, Y(glassTop)); ctx.lineTo(gx, Y(glassBottom)); ctx.stroke();
      });
      const stop = (0.5 / 12) * pxPerFt;
      ctx.fillStyle = ink(0.35);
      [u - 0.875 / 12, u, u + 0.875 / 12].forEach(su => {
        ctx.fillRect(X(su) - stop / 2, Y(glassBottom + 0.5 / 12), stop, stop);
        ctx.fillRect(X(su) - stop / 2, Y(glassTop), stop, stop);
      });
    } else {
      // A DOOR SET DOWN INTO THE FLOOR PACKAGE (FROM FLOOR, jb 1 Dec 2026):
      // the rim is cut out across the wall's thickness where it stands, and
      // the floor band ends at each face of the wall.
      if (!tall && gapBottom < bottom - SAME_POINT_FT && Number.isFinite(level.floorBottom)) {
        const lo = Math.max(gapBottom, level.floorBottom);
        if (bottom - lo > SAME_POINT_FT) {
          ctx.save();
          ctx.fillStyle = C.ground;
          ctx.fillRect(x, Y(bottom), wid, (bottom - lo) * pxPerFt);
          ctx.strokeStyle = INK; ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, Y(bottom)); ctx.lineTo(x, Y(lo));
          ctx.moveTo(x + wid, Y(bottom)); ctx.lineTo(x + wid, Y(lo));
          ctx.stroke();
          ctx.restore();
          ctx.fillStyle = C.face;
        }
      }
      // A flat 1-3/4" slab door standing in the opening -- none in an
      // OPENING (jb, 8 Dec 2026), which has no door.
      if (!isDoorOpening(opening)) {
        const slabW = Math.max(1.5, (1.75 / 12) * pxPerFt);
        ctx.fillRect(X(u) - slabW / 2, Y(gapTop), slabW, (gapTop - gapBottom) * pxPerFt);
        ctx.strokeRect(X(u) - slabW / 2, Y(gapTop), slabW, (gapTop - gapBottom) * pxPerFt);
      }
    }
    // ── AND A WINDOW RUN INTO THIS WALL BESIDE ITS OWN (jb, 2 Dec 2026,
    // TIMBER S3: "the window on the section missing top where it goes under
    // the band/upper wall") ────────────────────────────────────────────────
    // The main floor window over the basement one is this wall's own opening
    // at the cut, and the basement window's piece run up into the same wall
    // under it was left out: the wall stood solid down through the band and
    // the basement window had no top. Cut it too, down through the band.
    const extra = ownOpening && opening.type === 'window'
      ? stackedHere.find(p => !p.own && Math.abs(alongWall - p.offset) < p.width / 2) : null;
    if (extra) {
      const eTop = Math.min(bottom + extra.head, top);
      const eBot = extra.hasSill ? bottom + extra.sill
        : extra.bandSill < 0 ? bottom + extra.bandSill : Math.max(bottom, foot);
      const clear = eTop <= gapBottom + SAME_POINT_FT || eBot >= gapTop - SAME_POINT_FT;
      if (clear && eTop - eBot > SAME_POINT_FT) {
        if (opts && Array.isArray(opts.stackedSays)) opts.stackedSays.push({ wall: String(wall.id),
          top: Number(eTop.toFixed(4)), bottom: Number(eBot.toFixed(4)), head: !!extra.hasHead,
          ownSill: Number(gapBottom.toFixed(4)) });
        ctx.save();
        ctx.fillStyle = C.ground;
        ctx.fillRect(x, Y(eTop), wid, (eTop - eBot) * pxPerFt);
        ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(x, Y(eTop)); ctx.lineTo(x, Y(eBot));
        ctx.moveTo(x + wid, Y(eTop)); ctx.lineTo(x + wid, Y(eBot));
        // The wall left over it (or under it) closes on the opening.
        if (eTop < top - SAME_POINT_FT) { ctx.moveTo(x, Y(eTop)); ctx.lineTo(x + wid, Y(eTop)); }
        if (extra.hasSill && eBot > foot + SAME_POINT_FT) { ctx.moveTo(x, Y(eBot)); ctx.lineTo(x + wid, Y(eBot)); }
        ctx.stroke();
        ctx.lineWidth = 1; ctx.fillStyle = C.face;
        const frameDeep = Math.max(6 / 12, width + 1 / 12);
        const fx = X(u - frameDeep / 2), fw = frameDeep * pxPerFt;
        const frameThick = (2 / 12) * pxPerFt;
        if (extra.hasHead) { ctx.fillRect(fx, Y(eTop), fw, frameThick); ctx.strokeRect(fx, Y(eTop), fw, frameThick); }
        if (extra.hasSill) { ctx.fillRect(fx, Y(eBot + 2 / 12), fw, frameThick); ctx.strokeRect(fx, Y(eBot + 2 / 12), fw, frameThick); }
        const glassTop = eTop - (extra.hasHead ? 2 / 12 : 0), glassBottom = eBot + (extra.hasSill ? 2 / 12 : 0);
        if (glassTop > glassBottom) {
          [0.375 / 12, -0.375 / 12].forEach(off => {
            const gx = X(u + off);
            ctx.beginPath(); ctx.moveTo(gx, Y(glassTop)); ctx.lineTo(gx, Y(glassBottom)); ctx.stroke();
          });
        }
        ctx.restore();
      }
    }
  }

  // A cut that crosses nothing but faces the model is an elevation: wall
  // faces projected onto the cut line (far to near, so close walls occlude),
  // openings on each face, the roof silhouette, a grade line, and the
  // below-grade foundation dashed. Returns false when nothing projects
  // into the cut's span, so the caller can fall back to the guidance text.
  // ── ONE POST AS AN ELEVATION OR A SECTION SEES IT ───────────────────────
  //
  // Bottom up: the pile, dashed below grade off the sheet; the square cap
  // (jb, 25-26 Nov 2026) solid above grade and dashed below; the post base;
  // the post, its own width (a round post reads the same width on the side).
  // Without a cap the pile's head shows above grade to the house's concrete,
  // as it always has.
  function paintPostStack(ctx, X, Y, post, u, grade, yBottom, C, INK, ink) {
    const bh = window.DraftBuildHouse;
    const pileHalf = ((bh && bh.footingFor(post.column.footing).sizeIn) || 12) / 24;
    const half = post.sizeIn / 24;
    const box = (u0, u1, e0, e1, fill) => {
      ctx.beginPath();
      ctx.moveTo(X(u0), Y(e0)); ctx.lineTo(X(u1), Y(e0));
      ctx.lineTo(X(u1), Y(e1)); ctx.lineTo(X(u0), Y(e1));
      ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
    };
    const dashed = (u0, u1, e0, e1, sides) => {
      ctx.strokeStyle = ink(0.5); ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      // One stroke per edge: the harnesses read a shaft as a two-point path.
      [u0, u1].forEach(edge => {
        ctx.beginPath(); ctx.moveTo(X(edge), Y(e0)); ctx.lineTo(X(edge), Y(e1)); ctx.stroke();
      });
      if (sides === 'bottom') {
        ctx.beginPath(); ctx.moveTo(X(u0), Y(e1)); ctx.lineTo(X(u1), Y(e1)); ctx.stroke();
      }
      ctx.setLineDash([]);
    };
    ctx.setLineDash([]);
    const cap = post.cap;
    const ef = post.efoot;
    // How deep the drawing of what it stands on goes: a pile's shaft runs
    // off the sheet, an elephant foot stops 2" under grade.
    let lowest = yBottom;
    if (ef && Number.isFinite(ef.top) && Number.isFinite(ef.bottom)) {
      // AN ELEPHANT FOOT (jb, 3 Dec 2026: "looks right on the 3D but on
      // elevation/section they look like piles ... 2" below grade just
      // resting near grade level with that shape like in 3D"). The precast
      // block the viewer builds (viewer/house-mesh.js buildFraming): its foot
      // 1.5x its size wide, its top 0.8x (never narrower than the post plus
      // an inch each side), set 2" into grade. No shaft under it: the
      // buried 2" is dashed with its bottom, the rest solid.
      const w = (ef.sizeIn || 12) / 12;
      const loHalf = w * 0.75;
      const hiHalf = Math.max(w * 0.4, half + 0.08);
      const halfAt = e => loHalf + (hiHalf - loHalf) * (e - ef.bottom) / (ef.top - ef.bottom);
      const g = Math.max(ef.bottom, Math.min(ef.top, grade));
      if (g > ef.bottom) {
        ctx.strokeStyle = ink(0.5); ctx.lineWidth = 1;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(X(u - halfAt(g)), Y(g)); ctx.lineTo(X(u - loHalf), Y(ef.bottom));
        ctx.lineTo(X(u + loHalf), Y(ef.bottom)); ctx.lineTo(X(u + halfAt(g)), Y(g));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (ef.top > g) {
        ctx.beginPath();
        ctx.moveTo(X(u - halfAt(g)), Y(g)); ctx.lineTo(X(u + halfAt(g)), Y(g));
        ctx.lineTo(X(u + hiHalf), Y(ef.top)); ctx.lineTo(X(u - hiHalf), Y(ef.top));
        ctx.closePath();
        ctx.fillStyle = C.faceShade; ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
      }
      lowest = ef.bottom;
    } else if (cap) {
      const capHalf = cap.sizeIn / 24;
      // The pile from under the cap down off the sheet.
      dashed(u - pileHalf, u + pileHalf, cap.bottom, yBottom);
      // The cap: buried part dashed (with its bottom), exposed part solid.
      const groundTop = Math.min(grade, cap.top);
      if (groundTop > cap.bottom) dashed(u - capHalf, u + capHalf, groundTop, cap.bottom, 'bottom');
      if (cap.top > grade) box(u - capHalf, u + capHalf, Math.max(grade, cap.bottom), cap.top, C.faceShade);
    } else if (post.pier) {
      // A PAD POST IN THE OPEN (openPadPosts): its round pier solid above
      // grade, dashed below it down to the pad, and the pad dashed whole.
      const pierHalf = post.pier.sizeIn / 24;
      const padHalf = post.pad ? post.pad.sizeIn / 24 : pierHalf;
      if (post.pier.top > grade) box(u - pierHalf, u + pierHalf, grade, post.pier.top, C.faceShade);
      dashed(u - pierHalf, u + pierHalf, Math.min(grade, post.pier.top), post.pier.bottom);
      if (post.pad) {
        dashed(u - padHalf, u + padHalf, post.pad.top, post.pad.bottom, 'bottom');
        ctx.strokeStyle = ink(0.5); ctx.lineWidth = 1;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(X(u - padHalf), Y(post.pad.top)); ctx.lineTo(X(u + padHalf), Y(post.pad.top)); ctx.stroke();
        ctx.setLineDash([]);
        lowest = post.pad.bottom;
      } else lowest = post.pier.bottom;
    } else if (post.kind === 'post') {
      // On a porch or a deck of its own storey: nothing of its own under it.
      lowest = post.seat;
    } else {
      if (post.seat > grade) box(u - pileHalf, u + pileHalf, grade, post.seat, C.faceShade);
      dashed(u - pileHalf, u + pileHalf, Math.min(grade, post.seat), yBottom);
    }
    if (post.base && post.foot > post.seat) {
      const bHalf = post.base.widthIn / 24;
      box(u - bHalf, u + bHalf, post.seat, post.foot, INK);
    }
    box(u - half, u + half, post.foot, post.top, C.face);
    return { lowest };
  }

  function drawElevationView(env, ctx, w, h, cut, stack, axis, header, opts) {
    const fit = externalFit(opts);
    const C = inksFor(opts);
    const ink = a => weight(C.ink, a);
    const dir = cut.dirVec;
    cut = reachingEaves(env, cut, axis);
    const uA = cut.startPt.x * axis.x + cut.startPt.z * axis.z;
    const uB = cut.endPt.x * axis.x + cut.endPt.z * axis.z;
    const uMin = Math.min(uA, uB), uMax = Math.max(uA, uB);
    const proj = pt => ({ u: pt.x * axis.x + pt.z * axis.z, d: pt.x * dir.x + pt.z * dir.z });

    const { faces, fdnFaces, garageFor } = elevationFaces(env, cut, stack, axis);
    // Windows that run on into the wall above or below (jb, 2 Dec 2026).
    const stackedPieces = stackedWindowPieces(env, stack);
    if (!faces.length) return false;

    // WHETHER THE WINDOW SIZE TAGS DRAW AT ALL, asked once for the elevation
    // rather than per opening. A size tag is a fenestration dimension, so it
    // rides A-DIMS-FENS -- the same layer the plan's opening-centre string is
    // on. Unticking it in STANDARDS takes both.
    //
    // VISIBLE ONLY, NOT PRINTABLE, and deliberately: plan-composition's
    // layerShows also drops a layer whose Print box is clear, but it is
    // handed `isPrinting` and this painter has no such mode -- nothing in
    // cut-view.js knows whether it is drawing to paper. Reading `printable`
    // here would hide the tag on screen because of a PRINT setting, which is
    // a different and wrong answer. When elevations learn about printing this
    // is the line that has to learn with them.
    //
    // NO STANDARD MEANS IT DRAWS: an env whose page never wired the profile
    // is not a page that hid the tag.
    // A-DIMS-WIN, NOT A-DIMS-FENS, AND THE SPLIT IS THE POINT. The tag rode
    // the centre-string layer from 29 Sep -- Movie: "can we make the window
    // number get layer A-DIMS-FENS so the user can turn them off in ELEVATION
    // views if desired". One layer answered that and answered the next
    // question wrong, which he found on 30 Sep: "if i want to turn of the
    // outside line dimensions and leave the window sizes on i won't be able
    // too". The corner string and the 36X36 are different marks about the
    // same window and a drafter wants each without the other.
    // A DOOR'S SIZE ON AN ELEVATION IS ON BY DEFAULT NOW (Movie, 24 Oct: "ok
    // put them on by default"; it was off from 1 Oct), and the window's has a
    // STANDARDS switch of its own beside it. Two switches each, both needed:
    // STANDARDS' SIZE MARKS row, and the layer's own Visible tick. A page
    // that hands no fenestration standards draws them -- on is the default.
    const fenStandards = env.fenStandards ? env.fenStandards() : null;
    const fenStandard = env.layerStandard ? env.layerStandard('A-DIMS-WIN') : null;
    const showFenTags = (!fenStandard || fenStandard.visible !== false)
      && (!fenStandards || fenStandards.windowSizesOnElevations !== false);
    const doorStandard = env.layerStandard ? env.layerStandard('A-DIMS-DOOR') : null;
    const showDoorTags = (!fenStandards || fenStandards.doorSizesOnElevations !== false)
      && (!doorStandard || doorStandard.visible !== false);

    // Roof silhouette: at each spot along the cut, the tallest roof surface
    // anywhere along the viewing depth — the ridge/hip outline from outside.
    const roofs = env.roofs();
    // ── A JOINT WITH NOTHING BESIDE IT IS A GABLE (jb, 13 Nov 2026) ──────
    //
    // A busted roof's pieces meet along JOINT edges: no overhang, no board,
    // the surface carries on into the next piece. jb deleted the front slope
    // of a busted hip and lined the pieces up by hand, and E2 "is messed up
    // the same way": the two pieces' front edges were still JOINTS, drawn as
    // a bare line where the one-record gable drew rakes and a gable wall
    // ("it knew how to draw gable roofs nicely before"). A joint's meaning
    // is the piece on its other side; with no piece there it is an edge
    // against open air, and that is a gable. deleteRoofPiece writes the
    // same answer into the file now, and this reads it for files from
    // before, and for any piece moved away from its neighbour.
    //
    // SHARED means both ends of this edge lie on one edge of another roof
    // (to 0.1 ft, the delete's own slack): a short joint along a longer one
    // is shared; a joint whose neighbour is gone, or moved, is not.
    const jointShared = (roof, a, b) => roofs.some(other => {
      if (other === roof) return false;
      const pts = other.points || [];
      return pts.some((p, k) => {
        const q = pts[(k + 1) % pts.length];
        const seg = { start: p, end: q };
        return geo().pointToSegment(a, seg).d < 0.1 && geo().pointToSegment(b, seg).d < 0.1;
      });
    });
    const edgeKindOf = (roof, i) => {
      const pts = roof.points || [];
      const n = pts.length;
      if (!n) return undefined;
      const k = ((i % n) + n) % n;
      const kind = roof.edges?.[k];
      if (kind !== 'joint') return kind;
      return jointShared(roof, pts[k], pts[(k + 1) % n]) ? 'joint' : 'gable';
    };
    // A GABLE WALL SWITCHED OFF (jb, 30 Nov 2026): the rake still draws, but
    // no wall climbs to it and no infill fills under it.
    const gableWallOf = (roof, i) => edgeKindOf(roof, i) === 'gable'
      && !geo().roofGableOpen(roof, ((i % (roof.points || []).length) + (roof.points || []).length) % (roof.points || []).length);
    const silhouette = [];
    // The stations' own spacing, kept apart from the list: a step in the
    // roofline adds stations a hair apart (below).
    let silhouetteStep = Infinity;
    let facesByRoof = null;
    let dLo = Infinity, dHi = -Infinity;
    // The roof's height at any u along the cut, sampled the way the
    // silhouette's own stations are; null until the roofs are read.
    let tallestAtU = () => null;
    if (roofs.length) {
      roofs.forEach(roof => (roof.points || []).forEach(pt => {
        const d = pt.x * dir.x + pt.z * dir.z;
        dLo = Math.min(dLo, d); dHi = Math.max(dHi, d);
      }));
      // Silhouette stays sampled (it also feeds shading), but samples the
      // REAL faces — built once here, thousands of queries after.
      facesByRoof = new Map(roofs
        .filter(roof => roof.points && roof.points.length >= 3)
        .map(roof => [roof, geo().roofFaces(roof, geo().roofSkeleton(roof))]));
      // THE BEARING AND THE EAVE, ONCE PER ROOF RATHER THAN ONCE PER PROBE.
      // `roofBaseElev` asks whether a roof belongs to a garage, and that walks
      // the garage outlines -- while the loop below asks a quarter of a
      // million times. It was already paying that, so hoisting it was only
      // going to be tidy; measured on proto/cut-view-timing.js it HALVES an
      // elevation:
      //
      //     rail repaint, all five seats   211.9 ms  ->  102.0 ms
      //     E1 median                       56.6 ms  ->   28.4 ms
      //
      // which says the file's own note above -- "it is where an elevation's
      // ~28 ms goes" -- was measuring this call as much as the sampling.
      // EVERY EAVE RAISED, THE BOARD'S FOOT GOES UP WITH THEM (jb, 7 Dec
      // 2026, E2 of a dining shed over walls 2 ft taller: "the fascia looks
      // extended down"). The outline drops a board's depth at a roof's end,
      // but it dropped to the foot of the board hung at the plate -- 2 ft of
      // fascia hanging down past a raised eave. Where every eave of the roof
      // stands raised, the lowest of those lifts is where its board hangs.
      // A roof with any plain eave is drawn exactly as it was.
      const eaveLiftFloor = roof => {
        const n = (roof.points || []).length;
        let low = null;
        for (let i = 0; i < n; i += 1) {
          const kind = edgeKindOf(roof, i);
          if (kind === 'gable' || kind === 'sloped' || kind === 'joint' || kind === 'flush') continue;
          const lift = heelLiftAt(roof, i);
          low = low == null ? lift : Math.min(low, lift);
        }
        return low || 0;
      };
      const bearingByRoof = new Map();
      facesByRoof.forEach((roofFaces, roof) => bearingByRoof.set(roof, {
        base: roofBaseElev(roof, stack, env),
        eave: roofEaveElev(roof, stack, env),
        lifted: eaveLiftFloor(roof),
      }));
      // THE ROOF SILHOUETTE'S RESOLUTION, and the painter's whole cost. This
      // walks the cut, and at each spot walks the viewing depth, bisecting for
      // the tallest roof surface -- 240 x 40 x up to 24 iterations. Measured on
      // repro-garage-house, it is where an elevation's ~28 ms goes; a section
      // never reaches here and costs 0.3 ms.
      //
      // `coarseSilhouette` is for callers drawing SMALL. A rail seat is 82 px
      // wide, where 240 samples is eleven per pixel and 40 is one per two --
      // detail the seat cannot show. It takes the elevation to ~7 ms, so four
      // live thumbnails cost ~30 ms instead of ~112.
      //
      // OPT-IN, so the full-size view and LAYOUT's sheets are untouched: the
      // number that matters on a printed sheet is the one that was always here.
      const coarse = Boolean(opts && opts.coarseSilhouette);
      const steps = coarse ? 40 : 240, depthSteps = coarse ? 10 : 40;
      // ONE STATION, AS A FUNCTION, so the outline pass can ask the roof's
      // height at a grown run end exactly (tallestAtU, below).
      const stationAt = (bx, bz) => {
        const baseD = bx * dir.x + bz * dir.z;
        const elevAt = k => {
          const px = bx + dir.x * (k - baseD), pz = bz + dir.z * (k - baseD);
          let tallest = null;
          facesByRoof.forEach((faces, roof) => {
            const rise = sectionRoofHeightAt({ x: px, z: pz }, roof, faces);
            if (rise == null) return;
            const { eave, lifted } = bearingByRoof.get(roof);
            const elev = eave + rise;
            // The board hangs from the eave down by this roof's own depth
            // (jb, 15 Nov 2026: a deeper fascia grows DOWN), so its foot
            // can sit under the bearing plate.
            const board = roofFasciaFt(roof);
            if (tallest === null || elev > tallest.elev) tallest = { elev, base: eave + lifted - board, fascia: board };
          });
          return tallest;
        };
        let best = null, bestK = null;
        for (let j = 0; j <= depthSteps; j++) {
          const k = dLo + (dHi - dLo) * j / depthSteps;
          const sample = elevAt(k);
          if (sample && (best === null || sample.elev > best.elev)) { best = sample; bestK = k; }
        }
        // The true peak (a ridge or hip) usually falls between the coarse
        // samples; ternary-search the bracket around the best one so the
        // silhouette reads the real ridge height at every step.
        if (bestK != null) {
          const dk = (dHi - dLo) / depthSteps;
          let a = bestK - dk, b = bestK + dk;
          for (let it = 0; it < 24; it++) {
            const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3;
            if ((elevAt(m1)?.elev ?? -Infinity) < (elevAt(m2)?.elev ?? -Infinity)) a = m1;
            else b = m2;
          }
          const refined = elevAt((a + b) / 2);
          if (refined && refined.elev > best.elev) best = refined;
        }
        return {
          u: bx * axis.x + bz * axis.z,
          elev: best === null ? null : best.elev,
          base: best === null ? null : best.base,
          fascia: best === null ? null : best.fascia,
        };
      };
      const atS = s => stationAt(
        cut.startPt.x + (cut.endPt.x - cut.startPt.x) * s,
        cut.startPt.z + (cut.endPt.z - cut.startPt.z) * s);
      for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        const here = atS(s);
        // ── A STEP IN THE ROOFLINE IS PLUMB ───────────────────────────
        //
        // jb, 14 Nov 2026, E3 of his hand roof: where the big roof stops
        // and a lower front piece carries on, the top of the fascia band
        // stepped down on a SLANT -- the two stations either side of the
        // step joined by a line a station wide. Steeper than any roof
        // (twice a 12/12) between two stations is a step, so it is found by
        // halving and drawn plumb: the station before it, the one after.
        const prev = i ? silhouette[silhouette.length - 1] : null;
        if (!coarse && prev && prev.elev != null && here.elev != null
          && Math.abs(here.elev - prev.elev) > 2 * Math.abs(here.u - prev.u) + 0.05) {
          let a = (i - 1) / steps, b = s;
          let sa = prev, sb = here;
          for (let k = 0; k < 14; k++) {
            const m = (a + b) / 2;
            const sm = atS(m);
            if (sm.elev == null) break;
            if (Math.abs(sm.elev - prev.elev) <= Math.abs(sm.elev - here.elev)) { a = m; sa = sm; }
            else { b = m; sb = sm; }
          }
          if (sa !== prev) silhouette.push(sa);
          if (sb !== here) silhouette.push(sb);
        }
        silhouette.push(here);
      }
      if (silhouette.length > 1) silhouetteStep = Math.abs(silhouette[silhouette.length - 1].u - silhouette[0].u) / steps;
      tallestAtU = u => {
        const ua = cut.startPt.x * axis.x + cut.startPt.z * axis.z;
        const ub = cut.endPt.x * axis.x + cut.endPt.z * axis.z;
        const s = Math.abs(ub - ua) < SAME_POINT_FT ? 0 : (u - ua) / (ub - ua);
        return stationAt(
          cut.startPt.x + (cut.endPt.x - cut.startPt.x) * s,
          cut.startPt.z + (cut.endPt.z - cut.startPt.z) * s).elev;
      };
    }

    const fdn = stack.foundation;
    const lit = silhouette.filter(s => s.elev != null);
    const yTop = fit?.extents ? fit.extents.yTop
      : Math.max(stack.bearing + 2, parapetTopElev(env, stack) ?? -Infinity, ...lit.map(s => s.elev)) + SKY_ABOVE_ROOF_FT;
    const yBottom = fit?.extents ? fit.extents.yBottom : fdn.drawnBottom - 2;
    // ── THE PILES' ROOM IS BELOW THE FRAME, NOT INSIDE IT ────────────────
    //
    // Movie, 26 Sep, on a two-storey with a garage: "see how the footing
    // bottom line is just under the dashboard line where the tint starts --
    // could we make the house just a little smaller so that the bottom of the
    // footing doesnt cross over the 'tint' line of the lower bar ... so there
    // is a little space, BUT ALLOW THE PILES TO EXTEND PAST THAT TINT LINE."
    //
    // THE TWO FEET UNDER THE FOOTING ARE THE SHAFTS', and that is what the
    // last clause is naming. A pile is drawn from the underside of what it
    // carries down to `yBottom` and stops there -- it has no bottom of its
    // own on an elevation, because the drawing is not saying how deep it
    // goes. Measured on screen at 1366x700, twoStorey-garage E1: footing
    // bottom at y 655, shafts running on to y 682, which is 2 ft at that
    // scale exactly. So the extent's last two feet are not air to be kept
    // clear; they are ink that is allowed to run off under the furniture.
    //
    // SO THE FIT IS MEASURED TO THE FOOTING and the shafts overflow. Sizing
    // the padded figure into the margins instead reserves those two feet
    // TWICE -- once as extent and once as the bar the caller is now asking
    // this to keep off -- and the house shrinks about 10% to pay for room
    // Movie has just said the piles may use. Measured both ways at 1366x700:
    // fitting yBottom puts the footing 42px clear of the bar; fitting the
    // footing and an inch of ground under it puts it against the bar, which is
    // what he asked for -- "make it look like the footing is just about
    // resting on one inch of dirt and then the tint starts".
    //
    // SO THE INCH IS EXTENT, NOT MARGIN, and that is the whole of why it is
    // here. A pixel clearance in `screenMargins` would be three and a half
    // inches of ground on a laptop and half an inch on a large screen; an inch
    // of GROUND is an inch at every size, which is the thing he described.
    //
    // AN EXTERNAL FIT IS UNTOUCHED. LAYOUT hands its own extents and its own
    // pxPerFt: the paper decides there, and a viewport that asked for a
    // figure this then overran would be a drawing off the edge of a sheet.
    const yFit = fit?.extents ? fit.extents.yBottom
      : fdn.footingBottom - GROUND_UNDER_FOOTING_FT;
    // A PINNED pass keeps no margins of its own: it draws in the frame it
    // was handed, and clipping to margins that frame never had cut the
    // existing house's walls off a sheet viewport.
    const pin = pinnedFrame(opts);
    const mg = screenMargins(opts, w);
    // A PINNED ELEVATION KEEPS ITS MARGINS FOR THE MARKS. The frame comes
    // from the pin (x0, y0, pxPerFt below), so the margins fit nothing; but
    // the level readings are drawn in the left margin, and a zoomed
    // elevation (MODEL, Movie 23 Oct) is still an elevation with readings.
    // An external fit still takes none: the paper decides there -- and
    // nor does a pass pinned to one (a hologram on a LAYOUT sheet). MODEL's
    // gutters on a viewport 44 px tall left a clip of no height, and the
    // existing house went missing zoomed out (Movie, 29 Oct: "zoomed it you
    // can see it, zoomed out you cant").
    const ext = Boolean(pin && pin.external);
    const marginL = fit || ext ? 0 : mg.left, marginR = fit || ext ? 0 : mg.right,
      marginT = fit || ext ? 0 : mg.top, marginB = fit || ext ? 0 : mg.bottom;
    // THE CUSHION IS AIR AT THE SIDES AND SKY AT THE TOP, AND NOTHING BELOW:
    // the footing goes on resting on its inch of dirt against the foot bar
    // (the 26 Sep ruling at yFit), with the pile shafts running under it.
    const grow = 1 + 2 * screenCushion(opts);
    const sky = fit || pin ? 0 : screenCushion(opts) * Math.max(yTop - yFit, 8);
    const pxPerFt = pin ? pin.pxPerFt : fit ? fit.pxPerFt : Math.max(2, Math.min(
      (w - marginL - marginR) / (Math.max(uMax - uMin, 4) * grow),
      (h - marginT - marginB) / (Math.max(yTop - yFit, 8) + sky)));
    const x0 = pin ? pin.x0 + (uMin - pin.uMin) * pxPerFt
      : marginL + ((w - marginL - marginR) - (uMax - uMin) * pxPerFt) / 2;
    const y0 = pin ? pin.y0 + (pin.yTop - yTop) * pxPerFt
      : marginT + ((h - marginT - marginB) - (yTop + sky - yFit) * pxPerFt) / 2 + sky * pxPerFt;
    const X = u => Math.round(x0 + (u - uMin) * pxPerFt - 0.5) + 0.5;
    const Y = e => Math.round(y0 + (yTop - e) * pxPerFt - 0.5) + 0.5;
    // The room a zoomed elevation is clipped to (pinClip below), handed to
    // the underlay too so the holograms behind stop where the house does.
    const viewRoom = pin && !fit ? { x: marginL, y: marginT, w: w - marginL - marginR, h: h - marginT - marginB } : null;
    paintElevationPhotos(ctx, cut, { x0, y0, pxPerFt, uMin, yTop }, opts, false, viewRoom);
    if (runUnderlay(opts, { x0, y0, pxPerFt, uMin, yTop, external: Boolean(fit) }, ctx, viewRoom)) return true;

    const INK = C.line;
    // WHAT MAKES A FACE EDGE AN EAVE: both ends sitting on the fascia top.
    // ONE HOME, because two passes ask it -- the band below grows its runs to
    // the eave's true ends, and the face-edge pass decides which edges wear a
    // fascia. Written twice, the day one of them widened its tolerance the
    // other would go on banding a different set of edges and the stub would
    // come back wearing a new number.
    //
    // A RAISED HEEL (Movie, 28 Oct) stands its eave `lift` feet over the
    // roof's own, so an eave is an edge level at the eave top PLUS one of the
    // lifts its roof carries -- 0 for every eave not raised. `eaveLiftOf`
    // answers which; `isEaveEdge` only whether.
    const eaveLiftOf = (ea, eb, eaveTop, lifts = [0]) => lifts.find(lift =>
      Math.abs(ea - eaveTop - lift) < SAME_POINT_FT && Math.abs(eb - eaveTop - lift) < SAME_POINT_FT);
    const isEaveEdge = (ea, eb, eaveTop, lifts) => eaveLiftOf(ea, eb, eaveTop, lifts) != null;
    header(`${cut.name} — GENERATED ELEVATION`);

    const datum = env.elevationDatum();
    const mark = (elevFt, uEnd, label) => {
      if (hologramPass(opts)) return;
      ctx.strokeStyle = ink(0.25); ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(marginL - 18, Y(elevFt));
      // Never past the room on the right: zoomed in, the house's far end is
      // off the glass and the line ran on under the rails.
      ctx.lineTo(uEnd == null ? w - marginR : Math.min(X(uEnd), w - marginR), Y(elevFt));
      ctx.stroke();
      readings.push({ text: label ?? env.elevLabel(elevFt + datum), y: Y(elevFt) });
    };
    // The readings wait for printReadings, which spreads any that would
    // touch (spreadReadings); the lines above stay on their levels.
    const readings = [];
    // House level lines stop at the house face — a garage hangs off grade
    // and never carries the house datums across its front.
    const houseFaces = faces.filter(face => !face.garage);
    const houseHi = houseFaces.length
      ? Math.max(...houseFaces.map(face => Math.min(Math.max(face.u1, face.u2), uMax)))
      : uMax;
    if (fdn.slabOnly) {
      // Read off the garage's own slab (see the section's marks).
      const slab = slabOnlyTopFt(stack);
      const plate = slab + stack.floors[0].wallTop - stack.floors[0].floorTop;
      [slab, plate, fdn.grade].forEach(e => mark(e, null, env.elevLabel(e - slab + datum)));
    } else {
      stack.floors.forEach(level => { mark(level.floorTop, houseHi); mark(level.wallTop, houseHi); });
      mark(fdn.grade);
    }
    printReadings(ctx, readings, marginL, ink);
    // ── A ZOOMED ELEVATION STAYS INSIDE ITS MARGINS ──────────────────────
    //
    // Pinned by hand (MODEL's wheel and pan, Movie 23 Oct), the drawing can
    // run under the gutter where the readings above were just written, and
    // a wall's fill went over them. So from here on the drawing is clipped
    // to the room inside the margins -- a viewport -- and the readings stay
    // where they are. The fit never needs this (it was fitted inside them)
    // and an external fit has no margins to keep.
    // A pass pinned to an external fit clips to the viewport's own edges
    // (its margins are none), so a hologram stays inside its box on the sheet.
    const pinClip = Boolean(pin) && !fit;
    if (pinClip) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(marginL, marginT, Math.max(0, w - marginL - marginR), Math.max(0, h - marginT - marginB));
      // THIS CLIP IS THE VIEWPORT, AND THE SNAP IS TOLD SO (elev-snap.js
      // `snapFrameClip`). It takes a clip smaller than the glass for a
      // face's hatch and keeps nothing drawn inside one; this one comes
      // after the level lines above and, with the rails out, is well under
      // the glass, so unnamed it hid the whole house from a hand drawing
      // over a zoomed elevation. On a plain canvas the word is a property
      // nobody reads.
      ctx.snapFrameClip = true;
      ctx.clip();
    }

    // Foundation faces split at grade. The exposed concrete above grade reads
    // as light grey faces, far to near, with a light-medium crease down each
    // visible corner where two faces meet. Below grade only the outer outline
    // shows, dashed: down the extreme wall edge, out at the footing, across
    // the bottom and back up — one loop per building mass — plus dashed
    // creases at viewer-facing corners and the footing steps under them.
    const CREASE = ink(0.45);
    // HOW FAR THE FOOTING STANDS PAST EACH END OF A FACE (lo, hi), centred
    // on the concrete (see concreteSpanOf). A wall seen face on ends against
    // the walls it meets, whose concrete is on the outside face like its
    // own, so both ends take the concrete's projection. A wall seen END ON
    // spans its own thickness, lining included: the footing is centred on
    // the concrete slices inside that span, so the lining side gets less.
    const footingProj = face => {
      if (!face.bearing) return { projFt: 0, projLo: 0, projHi: 0 };
      const fw = fdn.footingWidthIn;
      const concrete = face.concreteIn ?? face.wallIn;
      const out = Math.max(0, fw - concrete) / 2;
      if (!face.endOn) {
        const p = out / 12;
        return { projFt: p, projLo: p, projHi: p };
      }
      const from = face.concreteFromIn ?? 0;
      const first = Math.max(0, out - from) / 12;
      const last = Math.max(0, out - (face.wallIn - from - concrete)) / 12;
      const projLo = face.firstAtLo ? first : last;
      const projHi = face.firstAtLo ? last : first;
      return { projFt: Math.max(projLo, projHi), projLo, projHi };
    };
    const fdnGeoms = fdnFaces
      .filter(face => face.hi - face.lo >= 0.5)
      .map(face => ({
        ...face,
        // ── THE HOUSE'S CONCRETE STOPS A PLATE UNDER ITS BEARING ─────────
        //
        // Movie, 4 Oct, on E1 of a MOD BILEVEL: "the grade beam and house
        // sill plates don't seem to line up ... there is no LINE at the
        // house". A split stores its house foundation walls at the pour PLUS
        // the plate, 5'-1 1/2", while the stack measures them up from a
        // 5'-0" pour -- so the house's grey ran to the bearing line and the
        // plate under the rim was concrete. Capped at the house's own top of
        // concrete, every house reads the same: the pour, then the plate.
        // A no-op wherever the stored height is the pour, which is every
        // house built the other way.
        topE: face.garage ? fdn.wallBottom + face.top
          : Math.min(fdn.wallBottom + face.top, fdn.wallTop - houseSillPlateFt()),
        baseE: fdn.wallBottom + face.base,
        ...footingProj(face),
      }));
    // A STEPPED WALL'S FOOTING RUNS ON THROUGH ITS STEPS (jb, 21 Dec 2026,
    // marking E2: the shoulders and the wall lines either side of a step
    // struck out, the footing run straight to the step and down). Where two
    // pieces of one stepped wall meet in line, neither footing ends there.
    fdnGeoms.forEach(g => {
      if (!(g.wall && g.wall.fdnStep === true)) return;
      const inLine = u => fdnGeoms.some(o => o !== g && o.wall && o.wall.fdnStep === true
        && Math.abs(o.depth - g.depth) < 0.05 && (Math.abs(o.lo - u) < 0.02 || Math.abs(o.hi - u) < 0.02));
      if (inLine(g.lo)) g.projLo = 0;
      if (inLine(g.hi)) g.projHi = 0;
    });
    const exposed = fdnGeoms.filter(g => g.topE > fdn.grade)
      .sort((a, b) => a.depth - b.depth);   // far first
    // ── A NEARER FACE HIDES THE PART IT COVERS, NOT ALL OR NOTHING ──────
    //
    // Movie, 22 Sep, on E4 of a 2 STOREY + GARAGE + ROOM OVER: *"the 2nd floor
    // is lined up but foundation off kilter still"*.
    //
    // THE WALLS WERE ALREADY RIGHT. Measured on that build, the tie is the
    // same on every level:
    //
    //     FOUNDATION  (16,19) -> (20,19)   body=garage
    //     MAIN FL     (16,19) -> (20,19)   body=garage
    //     2ND FL      (16,19) -> (20,19)
    //
    // What was off was the ELEVATION. Two exposed foundation tops overlapped
    // for exactly one foot -- the tie's foot:
    //
    //     e -1.048   u -46.00..-19.00    the GARAGE's concrete, z 19..46
    //     e -1.173   u -20.00.. 20.00    the HOUSE's concrete,  z -20..20
    //
    // 1.5" apart in height and stepping a foot apart in plan, so the drawing
    // showed a step a foot from where the concrete actually steps.
    //
    // THE TEST DEMANDED TOTAL COVER: `o.lo <= g.lo && o.hi >= g.hi`. The
    // garage's face covers one foot of the house's twenty-eight, so it hid
    // none of it and the house's line ran on underneath. Subtracting the
    // stretch instead is the same question asked per foot rather than per
    // face, and a face a nearer one swallows whole now yields no runs at all
    // -- which is the old all-or-nothing answer, kept as a special case of
    // the general one rather than as a rule of its own.
    // ── AND WHAT HIDES SOMETHING IS THE WALL, NOT JUST ITS CONCRETE ──
    //
    // Movie, 26 Sep, on the BACK elevation: *"the garage door buck is showing
    // on the HOUSE FOUNDATION at the back"*, and then the diagnosis himself --
    // *"its like the house is transparent or the door buck lines are going in
    // front of the house"*. Which is what it was.
    //
    // `o.topE >= g.topE` ASKED THE CONCRETE. On repro-tie-gable E3 the house's
    // foundation tops out at -1.3017 and the garage's at -1.1767, so the house
    // -- standing a clear 26 ft in FRONT of the garage's front wall -- topped
    // out an inch and a half LOWER and hid none of it. The garage's own top of
    // concrete then ran twenty feet across the back of the house:
    //
    //     e -1.1729   u -16.00..4.00    the GARAGE's front wall, behind
    //     e -1.2979   u -16.00..16.00   the HOUSE's own, in front
    //
    // -- two parallel lines an inch and a half apart, and the buck notched out
    // of the first for good measure. It shows because the OUTLINE pass runs
    // after every fill on the sheet, so a far face's line goes down on top of
    // the near face that covered its fill.
    //
    // THE INCH AND A HALF IS THE STORED HEIGHTS, which this file already knows
    // about: "the house's foundation walls were stored at the generic 8'-0"
    // while the garage's took the foundation assembly's 8'-1 1/2"", and
    // reconciling those is the open question about the junction. This does not
    // wait on it. A wall does not stop at its concrete -- the sill plate on top
    // is opaque too, and the pass below fills exactly that strip -- so the
    // height a face hides things up to is the top of its PLATE. The house's
    // reaches the bearing line, which is above the garage's concrete, and that
    // is true whatever the two are stored at.
    const PLATE_CAP_FT = 0.5;
    const plateTopOf = g => (g.garage
      ? garageBearing(env, fdn, g.garage) : fdn.wallTop);
    const plateOf = g => {
      const rise = plateTopOf(g) - g.topE;
      return rise > SAME_POINT_FT && rise < PLATE_CAP_FT ? rise : 0;
    };
    // HOW THIS CONCRETE HOLDS ITS FRAMING DOWN: PROJECT's FND ATTACHMENT
    // and LADDER DEPTH -- a split's own row, else the drawing's -- for the
    // house; the DETACHED GARAGE row for a detached garage; an attached
    // garage is drawn on a sill in PROJECT and so here. An ICF wall takes no
    // ladder (PROJECT: "the sill plate is the only option for the ICF
    // walls"). Answers the ladder's depth in feet, or 0 for a sill.
    const holdDownOf = g => foundationHoldDownFt(env, g.wall, g.garage);
    const behindFdn = (g, o) => o !== g
      && o.depth > g.depth + SAME_POINT_FT
      && o.topE + plateOf(o) >= g.topE - SAME_POINT_FT
      && Math.max(o.baseE, fdn.grade) <= Math.max(g.baseE, fdn.grade) + SAME_POINT_FT;
    const visibleRuns = g => exposed.reduce((runs, o) => (behindFdn(g, o)
      ? runs.flatMap(r => {
        if (o.hi <= r.lo + 0.05 || o.lo >= r.hi - 0.05) return [r];
        const kept = [];
        if (o.lo > r.lo + 0.05) kept.push({ lo: r.lo, hi: o.lo });
        if (o.hi < r.hi - 0.05) kept.push({ lo: o.hi, hi: r.hi });
        return kept;
      })
      : runs), [{ lo: g.lo, hi: g.hi }]).filter(r => r.hi - r.lo > 0.05);
    const shownFdn = exposed
      .map(g => ({ g, runs: visibleRuns(g) }))
      .filter(entry => entry.runs.length);
    // ── AND THE SILL PLATE ON TOP OF IT IS WALL, NOT CONCRETE ───────────
    //
    // Movie, 25 Sep, on E4 of a 2 STOREY + GARAGE + ROOM OVER: "looks like
    // the side connection is fixed but there is a new gap looks like at sill
    // location" ... "sill attachment 1.5"".
    //
    // THE SIDE CONNECTION IS THE FIX THAT OPENED THIS. 97a82c9 took the plate
    // off the foundation base so the concrete tops out where the concrete
    // really tops out -- one plate BELOW the bearing line -- and that is what
    // stepped the garage's top of concrete clear of the house's floor
    // package. But nothing in this painter draws the plate, and the wall
    // above it starts at the bearing:
    //
    //     the rim band's bottom        fdn.wallTop          -1.0521
    //     a garage wall face's floor   garageBearing(...)   -1.0521
    //     every exposed concrete top   ...less one plate    -1.1771
    //
    // -- so the 1 1/2" between them was paper. On the NIGHT skin it reads as
    // ground and nobody saw it; on DAY it is a white slot with the building's
    // own corner lines broken across it.
    //
    // IT BELONGS TO THE WALL. The plate is wood, the siding runs down over it
    // to the top of concrete, and `garageConcreteTop`'s own comment already
    // states the relation from the other end: "one sill plate below where its
    // walls bear". So this fills the strip in the WALL's ink, and the grey
    // stops where the concrete stops.
    //
    // FILLED HERE RATHER THAN AT THE BAND because this pass is the one that
    // knows what is VISIBLE: `visibleRuns` has already cut each face against
    // whatever stands nearer, and the plate is exactly as wide as the
    // concrete under it. Doing it at the rim band instead would have needed
    // that clip written a second time -- and would still have left the garage
    // faces, which carry no band at all, wearing the gap.
    //
    // WHAT BEARS ON THIS PIECE, not a plate thickness quoted here: a stepped
    // foundation, a walkout, a garage dropped for a bilevel all move the two
    // ends independently, and the strip is the distance between them. The cap
    // is what keeps a genuine STEP from being painted as a plate -- a step is
    // feet, a plate is inches -- and it also closes the wider slot an older
    // drawing shows, where the house's foundation walls were stored at the
    // generic 8'-0" wall default while the garage's took the foundation
    // assembly's 8'-1 1/2" (the note at the corner pass below has the rest of
    // that: "reconciling those is a question about the junction").
    // ── AND A DOOR IS A NOTCH OUT OF THE TOP OF IT ──────────────────────
    //
    // Movie, 25 Sep: "i guess the door buck will appear on the elevations as a
    // 8" opening in the top of the concrete". The note at GARAGE_DOOR_BUCK_IN
    // has the rule -- a foot of buck at every door, the slab poured over it,
    // and what shows is the part the slab did not fill.
    //
    // MATCHED BY GEOMETRY, not by wall id. A door is a fenestration on a MAIN
    // FLOOR wall and the concrete under it is a FOUNDATION wall: two records
    // at one place, with no reference between them. What they do share is
    // where they stand, so a buck belongs to the face at the same depth whose
    // span it falls in -- the same question `visibleRuns` above answers for
    // faces, asked of a door.
    const bucks = [];
    env.walls().forEach(wall => {
      if ((wall.view || 'plan') === 'foundation') return;
      const garage = garageFor(wall);
      if (!garage) return;
      const p1 = proj(wall.start), p2 = proj(wall.end);
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      if (!(len > SAME_POINT_FT)) return;
      const perFt = (p2.u - p1.u) / len;
      env.fenestrations().forEach(f => {
        if (f.wallId !== wall.id || (f.type || f.kind) !== 'door') return;
        const open = garageDoorOpeningFt(env, garage, doorPoint(wall, f));
        if (open <= SAME_POINT_FT) return;      // the slab has filled the whole buck
        const half = Math.abs(perFt) * f.width / 2;
        if (half < 0.05) return;       // this door is edge on to this view
        const uc = p1.u + perFt * f.offset;
        bucks.push({ id: f.id, lo: uc - half, hi: uc + half,
          depth: (p1.d + p2.d) / 2, open });
      });
    });
    // THE FACE'S OWN, and a foot of slack on depth for the same reason the
    // pile rule carries one: a wall's concrete and the wall on it are two
    // records that agree to within their own thickness, not to the inch.
    const bucksOf = g => bucks.filter(b => Math.abs(b.depth - g.depth) < 1);
    // A run, cut at every jamb that falls inside it, each piece carrying how
    // far the concrete is notched there. A run with no door comes back as
    // itself with a drop of zero, which is what every face had before.
    const notched = (r, bs) => {
      const cuts = [r.lo, r.hi];
      bs.forEach(b => [b.lo, b.hi].forEach(u => {
        if (u > r.lo + SAME_POINT_FT && u < r.hi - SAME_POINT_FT) cuts.push(u);
      }));
      cuts.sort((a, b) => a - b);
      const out = [];
      for (let i = 0; i < cuts.length - 1; i += 1) {
        const lo = cuts[i], hi = cuts[i + 1];
        if (hi - lo < SAME_POINT_FT) continue;
        const mid = (lo + hi) / 2;
        const over = bs.filter(b => mid > b.lo && mid < b.hi);
        out.push({ lo, hi, drop: over.length ? Math.max(...over.map(b => b.open)) : 0 });
      }
      return out;
    };
    shownFdn.forEach(({ g, runs }) => {
      const shownBase = Math.max(g.baseE, fdn.grade);
      const bs = bucksOf(g);
      // ── THE POUR AND THE BEAM ARE ONE CONCRETE FACE FROM OUTSIDE ─────
      //
      // Movie, 26 Sep: *"on the elevations don't show the line where the pour
      // and grade beam [meet] - just show them all as concrete. in the
      // sections you can show that line."*
      //
      // THE NOTCH SHIPPED FIRST AND THIS REPLACES IT. Board #45's first half
      // drew the buck here as an opening in the top of the concrete -- his own
      // description of it before either of us had seen one -- and seeing it he
      // called it: the slab is poured INTO the buck and fills it, so what an
      // elevation looks at is one continuous concrete face. A step in it is a
      // joint this drawing has no business claiming. The SECTION still shows
      // it, and should: that is the view where the two pours are cut.
      //
      // WHAT STILL VARIES IS THE DOOR, and he said so in the same breath:
      // *"it will be 8" alot of the times but not for doors further back"*.
      // The door's own bottom is the fall -- 8" at the overhead door, 4 5/8"
      // at 27 ft in -- and it keeps it. Only the concrete runs flat.
      //
      // THE FILL FOLLOWS THE OUTLINE RATHER THAN THE OTHER WAY ROUND. Only the
      // outline is readable here: a door's recess is painted over its rough
      // opening down to where the door stands, which is exactly the strip a
      // stepped fill would leave empty -- so whether this fill steps or not is
      // invisible on any elevation. It is flat because the line is flat, and
      // the harness carries a note where its mutant would be.
      ctx.fillStyle = C.faceShade;
      runs.forEach(r => ctx.fillRect(X(r.lo), Y(g.topE),
        (r.hi - r.lo) * pxPerFt, (g.topE - shownBase) * pxPerFt));
      // ── AND WHAT THE CONCRETE IS CLAD IN GOES ONTO THAT FILL ─────────
      //
      // Movie, 28 Sep: *"we also need the FOUNDATION to be clickable -
      // sometimes someone may want finish added to the side of foundation
      // too"*, and the case that makes it ordinary rather than exotic:
      // *"sometimes it will be needed on the side of a house that has a
      // walkout for instance"*.
      //
      // FROM GRADE TO THE TOP OF THE POUR, which is the whole of what is
      // there to clad -- `shownBase` is already `max(baseE, grade)` and
      // `topE` is the concrete's own top. That top is the BOTTOM OF THE SILL
      // PLATE, the same line the wall's cladding above now runs down to, so
      // the two finishes meet on one line with nothing between them. Movie
      // asked it as a question and it is worth writing down: *"goes to top of
      // concrete/ bot of sill plate right?"* -- one line, two names.
      //
      // BARE CONCRETE UNLESS ASKED, and that is deliberate. Every wall above
      // has a DEFAULT finish; a foundation does not, because concrete is what
      // a foundation looks like and defaulting one would repaint the exposed
      // concrete of every drawing in existence. `wall.finish` set is the
      // drafter having chosen.
      //
      // CLIPPED TO THE RUNS, NOT TO THE FACE. `runs` is what `visibleRuns`
      // left after cutting this face against everything nearer, so the
      // cladding stops exactly where the grey under it stops -- one answer to
      // "what of this concrete can be seen", not a second one drawn here.
      if (opts && opts.finishes && g.wall && g.wall.finish
        && g.topE - shownBase > 0.02) {
        const FP = window.DraftFinishPatterns;
        if (!FP) {
          if (!warnedNoPatterns) {
            warnedNoPatterns = true;
            console.warn('cut-view: finishes were asked for, but finish-patterns.js '
              + 'is not loaded -- every wall will draw plain.');
          }
        } else {
          const finish = finishById(g.wall.finish);
          runs.forEach(r => {
            const x0 = X(r.lo), x1 = X(r.hi);
            if (x1 - x0 < 2) return;
            ctx.save();
            ctx.beginPath();
            ctx.rect(x0, Y(g.topE), x1 - x0, (g.topE - shownBase) * pxPerFt);
            ctx.clip();
            FP.drawFinish(ctx, { x0, x1, yTop: Y(g.topE), yBottom: Y(shownBase), pxPerFt },
              finish, C);
            ctx.restore();
          });
        }
      }
      const plate = plateOf(g);
      if (!plate) return;
      // ── THE PLATE WEARS THE WALL'S FINISH, NOT ONE OF ITS OWN ────────
      //
      // Movie, 26 Sep: "make the sill plate match the 'finish' of main floor
      // (like how it does it on the house) ... we will be adding EXTERIOR
      // FINISH MATERIALS - the walls and sill should match the default
      // EXTERIOR FINISH".
      //
      // `C.face` IS THAT, TODAY, and it is the same constant paintFace and
      // the rim band use -- which is the whole reason the three read as one
      // surface. The plate is not a material a drafter picks; it is 1 1/2" of
      // wood with the siding run down over it, so whatever the wall above is
      // clad in, this is clad in.
      //
      // WHEN EXTERIOR FINISH MATERIALS LANDS this line has to follow the
      // WALL, not the palette: the moment a finish can differ per body or per
      // face, `C.face` stops meaning "this wall's cladding" and starts
      // meaning "the default one" -- and a garage in a different siding would
      // grow a 1 1/2" band of the house's at its foot. Said here rather than
      // left to be noticed, because it would look like a skin bug.
      // NOT ACROSS A DOOR. The plate is what the wall above bears on, and over
      // a buck there is no concrete for it to sit on and no wall over it --
      // there is a door.
      //
      // WHICH IS THE ONE THING IN THIS PAINTER STILL READING THE BUCKS. The
      // concrete's top stopped stepping at them (above), but that was never
      // this rule: the plate is about the WALL, and there is still no wall
      // over a door however the concrete under it is drawn.
      ctx.fillStyle = C.face;
      runs.forEach(r => notched(r, bs).filter(p => !p.drop)
        .forEach(p => ctx.fillRect(X(p.lo), Y(g.topE + plate),
          (p.hi - p.lo) * pxPerFt, plate * pxPerFt)));
    });
    // Strokes after every fill, so a near face can't erase a far corner.
    ctx.lineWidth = 1;
    const strokedV = new Set();
    // THE HOUSE'S PLATE TOPS, kept for the rim band to lay back down -- see
    // paintRimBand.
    const housePlateTops = [];
    shownFdn.forEach(({ g, runs }) => {
      const shownBase = Math.max(g.baseE, fdn.grade);
      const bs = bucksOf(g);
      // THE TOP OF CONCRETE GOES LIGHT UNDER A PLATE. Movie, 4 Oct: "make
      // the lower 'sil plate' line lighter" -- the top of the plate above it
      // is the line that reads; the concrete's own top is the quieter one.
      const plateLine = plateOf(g);
      if (plateLine) {
        ctx.strokeStyle = ink(0.45);
        ctx.beginPath();
        runs.forEach(r => { ctx.moveTo(X(r.lo), Y(g.topE)); ctx.lineTo(X(r.hi), Y(g.topE)); });
        ctx.stroke();
      }
      ctx.strokeStyle = INK;
      ctx.beginPath();
      runs.forEach(r => {
        // TOP AND BASE BOTH STRAIGHT THROUGH. The top followed the notches
        // until 26 Sep -- down at one jamb, along the sill, back up at the
        // other -- which is the step the note at the fill above records him
        // calling off. The base never stepped: a buck is cut out of the TOP of
        // the beam and the 20" under it is continuous concrete either way.
        if (!plateLine) { ctx.moveTo(X(r.lo), Y(g.topE)); ctx.lineTo(X(r.hi), Y(g.topE)); }
        ctx.moveTo(X(r.lo), Y(shownBase)); ctx.lineTo(X(r.hi), Y(shownBase));
      });
      ctx.stroke();
      // ── AND THE TOP OF THE SILL PLATE, A SECOND LINE OVER IT ──────────
      //
      // Movie, 4 Oct: "i'm considering adding a second line (1.5\" down) to
      // show the location of the sill plate" -- both lines, on the house and
      // the garage: the top of concrete above, the top of the plate 1 1/2"
      // over it. Only where a plate is drawn, and not across a door buck,
      // which carries none.
      if (plateLine) {
        ctx.beginPath();
        runs.forEach(r => notched(r, bs).filter(p => !p.drop).forEach(p => {
          ctx.moveTo(X(p.lo), Y(g.topE + plateLine)); ctx.lineTo(X(p.hi), Y(g.topE + plateLine));
          if (!g.garage) housePlateTops.push({ lo: p.lo, hi: p.hi, e: g.topE + plateLine });
        }));
        ctx.stroke();
        // ── A PT LADDER'S BOTTOM, A THIRD LINE, LIGHT ─────────────────
        //
        // Movie, 4 Oct: "what if the user changes to 'PT LADDER'? ... add
        // another line" -- the bottom of the ladder's 2x4 or 2x6 (PROJECT's
        // LADDER DEPTH), measured down from the top line, where it is set
        // into the pour. Only where PROJECT says this concrete is held down
        // by a ladder.
        const ladderFt = holdDownOf(g);
        const ladderBottom = g.topE + plateLine - ladderFt;
        if (ladderFt && ladderBottom > shownBase + SAME_POINT_FT && ladderBottom < g.topE - SAME_POINT_FT) {
          ctx.strokeStyle = ink(0.45);
          ctx.beginPath();
          runs.forEach(r => notched(r, bs).filter(p => !p.drop).forEach(p => {
            ctx.moveTo(X(p.lo), Y(ladderBottom)); ctx.lineTo(X(p.hi), Y(ladderBottom));
          }));
          ctx.stroke();
          ctx.strokeStyle = INK;
        }
      }
      // THE RUN'S OWN ENDS, not the face's. Where a face disappears behind a
      // nearer one, that end is where its concrete stops being visible, which
      // is the corner the drafter sees -- and it is exactly the foot this fix
      // is about. A face clear of everything has one run and this is what it
      // always was.
      runs.forEach(r => [r.lo, r.hi].forEach(u => {
        const over = shownFdn.filter(({ g: o }) => o !== g
          && u > o.lo + 0.05 && u < o.hi - 0.05);
        const interior = over.length > 0;
        // ── NO CORNER WHERE THE CONCRETE CARRIES ON IN ITS OWN PLANE ─────
        //
        // jb, 27 Nov 2026, E2 of TIMBERHOUSE: under the stucco column the
        // grey read as a box of its own, a line down its left side. The
        // column stands on its own stub of foundation, flush with the wall
        // beside it (0.004 ft apart), and each record drew its end at the
        // joint. The walls over them already skip that joint (paintFace's
        // `carriesOn`); the concrete does the same: a neighbour in the same
        // plane, abutting from the other side and standing at least as tall,
        // leaves no corner.
        const flushAt = (Math.abs(u - g.lo) < 0.05 || Math.abs(u - g.hi) < 0.05)
          && shownFdn.some(({ g: o }) => o !== g && Math.abs(o.depth - g.depth) < 0.05
            && o.topE >= g.topE - 0.02
            && (Math.abs(u - g.lo) < 0.05 ? Math.abs(o.hi - u) < 0.05 : Math.abs(o.lo - u) < 0.05));
        if (!interior && flushAt) return;
        // ── A CORNER SHOWS ONLY AS FAR DOWN AS ITS FACE DOES ───────────
        //
        // Movie, 24 Sep, marking a 2 STOREY + GARAGE + ROOM OVER on E3 BACK
        // and again on E2 LEFT: "here are some small errors (with red
        // highlight)", "another small spot (opposite where garage
        // connects)". One light vertical crossing the floor line, the full
        // depth of the exposed concrete, in the middle of a wall with
        // nothing behind it to crease.
        //
        // IT IS THE GARAGE'S, SEEN THROUGH THE HOUSE. Its left corner is at
        // x = -4, which on that elevation falls well inside the house's own
        // span -- the house's concrete stands in front of it for the whole
        // height. The run survives `behindFdn` on a technicality: the
        // garage's concrete tops out THREE EIGHTHS OF AN INCH above the
        // house's (8.125 against 8.09375, two different answers to "how tall
        // is the foundation"), so `o.topE >= g.topE` fails and the face
        // counts as unhidden. Three eighths of an inch of it really is
        // visible; the other eleven inches are not.
        //
        // SO THE LINE IS CLIPPED TO WHAT SHOWS rather than the run being
        // thrown away. Throwing it away would be the all-or-nothing answer
        // the note above this pass was written against.
        //
        // AND ON THIS FIXTURE THERE IS NOTHING LEFT TO CLIP, since 26 Sep.
        // `behindFdn` measures cover to the top of the near face's PLATE now,
        // not to the top of its concrete, so a face whose step is hidden
        // behind a sill plate yields no runs and never reaches this pass --
        // the reading this note called a technicality, answered where it
        // arose. What is left here is the real case: a far face that genuinely
        // stands proud of what is in front of it, clipped to the part that
        // shows rather than drawn whole or dropped.
        //
        // THE 3/8" ITSELF IS NOT THIS PASS'S TO FIX. It is the build handing
        // the garage's beam `assemblyFor(1).wallHeightFt` while the house's
        // own walls took the generic default wall top, and reconciling those
        // is a question about the junction, not about the drawing of it.
        const hiddenTo = over.reduce((top, { g: o }) =>
          (o.depth > g.depth + SAME_POINT_FT ? Math.max(top, o.topE) : top), shownBase);
        const foot = Math.max(shownBase, Math.min(g.topE, hiddenTo));
        // NOTHING LEFT MEANS NO CLAIM ON THIS u EITHER. The key is taken only
        // by a corner that actually draws, so a face buried here cannot stop
        // one that is not from drawing at the same spot.
        if (g.topE - foot < SAME_POINT_FT) return;
        const key = `${X(u)}|${interior}`;
        if (strokedV.has(key)) return;
        strokedV.add(key);
        ctx.strokeStyle = interior ? CREASE : INK;
        ctx.beginPath();
        // UP THROUGH THE PLATE AT AN OUTLINE CORNER, so the building's edge is
        // one line from the wall above to the footing below. The plate filled
        // a few lines up is part of THIS face -- same width, same two ends --
        // and a corner that stopped at the concrete left the outline broken
        // by exactly the 1 1/2" Movie could see.
        //
        // NOT AT A BURIED ONE. A crease is concrete seen against concrete and
        // its length is decided by what covers it, which `foot` above is the
        // whole argument about; carrying it up into the plate would state a
        // step in the plates that the plates do not have -- both stacks bear
        // the house's floor, so their TOPS meet even where their concrete
        // steps. The wall and the rim band draw their own corner above the
        // bearing line, and this is where the two meet.
        ctx.moveTo(X(u), Y(g.topE + (interior ? 0 : plateOf(g))));
        ctx.lineTo(X(u), Y(foot));
        ctx.stroke();
      }));
    });

    // ── A WINDOW IN PIECES (jb, 2 Dec 2026) ──────────────────────────────
    // Where a window runs on from one wall into the next (stackedWindowPieces)
    // each piece draws the glass's edge lines on its own stretch, the frame
    // closed only at the head and the sill it owns, so the pieces join into
    // one window. Lines, not strokeRect, so the harness sees them.
    const frameInOf = f => {
      try {
        const DFL = window.DraftDrawingFormat;
        const look = DFL && DFL.resolveOpeningLook
          ? DFL.resolveOpeningLook(env.openingLook ? env.openingLook() : undefined, f, { exterior: true }) : null;
        return look && look.frameIn > 0 ? look.frameIn : 2;
      } catch (e) { return 2; }
    };
    const stackedGlassLines = (x0, x1, yT, yB, capTop, capBot) => {
      ctx.beginPath();
      ctx.moveTo(x0, yT); ctx.lineTo(x0, yB);
      ctx.moveTo(x1, yT); ctx.lineTo(x1, yB);
      if (capTop) { ctx.moveTo(x0, yT); ctx.lineTo(x1, yT); }
      if (capBot) { ctx.moveTo(x0, yB); ctx.lineTo(x1, yB); }
      ctx.stroke();
    };
    // Where the size tag of a window goes: the middle of the drawing span
    // for a window kept in its wall; for one in pieces, the middle of all of
    // it that shows above grade -- or null when that middle is not in this
    // piece, which leaves the tag to the piece it is in.
    const stackedTagSpot = (piece, bottom, top) => {
      if (!piece || !piece.whole) return { e: (top + bottom) / 2, tall: top - bottom };
      const wTop = piece.whole.up, wBot = Math.max(piece.whole.lo, fdn.grade);
      if (!(wTop - wBot > 0.05)) return null;
      const e = (wTop + wBot) / 2;
      if (e < bottom - SAME_POINT_FT || e >= top + SAME_POINT_FT) return null;
      return { e, tall: wTop - wBot };
    };

    // ── THE WINDOWS IN THE FOUNDATION WALLS (jb, 2 Dec 2026) ─────────────
    //
    // A basement window drew on the plans and in 3D and on no elevation at
    // all. On the concrete that shows it is drawn like any window -- the
    // recess and its outline -- and below grade it goes on dashed, the way
    // the concrete itself does there. A window run up into the wall above
    // (or one dropped into this wall from above) shows its piece here, and
    // the wall above draws the rest; no head line where it goes on up.
    // Their size tags wait for the painter's sort to finish (fdnLateTags).
    const fdnLateTags = [];
    shownFdn.forEach(({ g, runs }) => {
      const wall = g.wall;
      if (!wall || g.garage || wall.endCapOf || !wall.start || !wall.end) return;
      const span = stackWallSpanFt(env, stack, wall, {});
      if (!span) return;
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      if (!(len > SAME_POINT_FT)) return;
      const p1 = proj(wall.start), p2 = proj(wall.end);
      const perFt = (p2.u - p1.u) / len;
      if (Math.abs(perFt) < 0.1) return;
      const here = stackedPieces.get(String(wall.id)) || [];
      const list = [
        // AND ITS DOORS (jb, 11 Dec 2026: the garage doors and the lobby
        // door of a house standing up on its ground floor): a door stands
        // on the floor, so its sill is 0.
        ...env.fenestrations().filter(f => f.wallId === wall.id && (f.type === 'window' || f.type === 'door')).map(f => {
          const own = here.find(p => p.own && p.f === f);
          if (own) return own;
          const door = f.type === 'door';
          const sill = door ? 0 : windowSillFt(f);
          const head = f.headHeight > 0 ? f.headHeight : door ? 6 + 8 / 12 : 6 + 10 / 12;
          return { f, offset: f.offset, width: f.width, sill, head, hasSill: true, hasHead: true, own: true };
        }),
        ...here.filter(p => !p.own),
      ];
      list.forEach(p => {
        const uc = p1.u + perFt * p.offset;
        const half = Math.abs(perFt) * p.width / 2;
        // A DOOR STANDS ON THE SLAB, not on the footing under it: its sill
        // and head are from the slab's top.
        const floorE = p.f.type === 'door' && Number.isFinite(fdn.slabTop) ? Math.max(span.floor, fdn.slabTop) : span.floor;
        const bot = Math.max(floorE + p.sill, g.baseE), top = Math.min(floorE + p.head, g.topE);
        if (top - bot < 0.02) return;
        runs.forEach(r => {
          const lo = Math.max(uc - half, r.lo), hi = Math.min(uc + half, r.hi);
          if (hi - lo < 0.05) return;
          const x0 = X(lo), x1 = X(hi);
          const showsLo = Math.max(bot, fdn.grade);
          const edgeL = uc - half >= r.lo - SAME_POINT_FT, edgeR = uc + half <= r.hi + SAME_POINT_FT;
          const outline = (yTop, yBot, withTop, withBot) => {
            ctx.beginPath();
            if (edgeL) { ctx.moveTo(x0, Y(yTop)); ctx.lineTo(x0, Y(yBot)); }
            if (edgeR) { ctx.moveTo(x1, Y(yTop)); ctx.lineTo(x1, Y(yBot)); }
            if (withTop) { ctx.moveTo(x0, Y(yTop)); ctx.lineTo(x1, Y(yTop)); }
            if (withBot) { ctx.moveTo(x0, Y(yBot)); ctx.lineTo(x1, Y(yBot)); }
            ctx.stroke();
          };
          ctx.save();
          if (top > showsLo + 0.02) {
            ctx.fillStyle = C.recess;
            ctx.fillRect(x0, Y(top), x1 - x0, (top - showsLo) * pxPerFt);
            ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.setLineDash([]);
            const capTop = p.hasHead && top >= floorE + p.head - SAME_POINT_FT;
            const capBot = p.hasSill && bot >= fdn.grade && bot <= floorE + p.sill + SAME_POINT_FT;
            outline(top, showsLo, capTop, capBot);
            // And the glass in it, inside the frame, as on any window; the
            // size tag where the middle of the window falls in this piece.
            const inset = (frameInOf(p.f) / 12) * pxPerFt;
            const yT = Y(top) + (capTop ? inset : 0), yB = Y(showsLo) - (capBot ? inset : 0);
            const isDoor = p.f.type === 'door';
            if (isDoor && edgeL && edgeR && yB - yT > 1) {
              // A DOOR: an overhead door's panels, a pair's meeting line.
              ctx.beginPath();
              if (p.f.garage || p.f.doorStyle === 'overhead') {
                for (let k = 1; k < 4; k += 1) { const y = Y(top) + (Y(showsLo) - Y(top)) * k / 4; ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
              } else if (/double|french|garden/.test(String(p.f.doorStyle || ''))) {
                ctx.moveTo((x0 + x1) / 2, Y(top)); ctx.lineTo((x0 + x1) / 2, Y(showsLo));
              }
              ctx.stroke();
            } else if (edgeL && edgeR && x1 - x0 > inset * 3 && yB - yT > 1) {
              stackedGlassLines(x0 + inset, x1 - inset, yT, yB, capTop, capBot);
            }
            const tagAt = p.whole ? stackedTagSpot(p, bot, top)
              : { e: (top + showsLo) / 2, tall: top - showsLo };
            if (tagAt && edgeL && edgeR && showFenTags && window.DraftFenLabels) {
              const label = window.DraftFenLabels.fenLabel({ type: p.f.type === 'door' ? 'door' : 'window', garage: !!p.f.garage, exterior: p.f.type === 'door', widthFt: p.f.width,
                heightFt: (p.whole ? p.whole.head - p.whole.sill : p.head - p.sill), units: env.units });
              // A BASEMENT WINDOW MOSTLY UNDER GRADE GETS ITS TAG OVER ITS HEAD
              // (jb, 15 Dec 2026, TIMBER E3 on his permit set: both W 30 X 30
              // tags cut in half). The tag went in the middle of the little
              // piece of glass left above grade, too short to hold it, and the
              // window well's rim and the grade drawn after it ran through
              // the words. Where that piece is under two tags tall the tag
              // sits just over the window's head instead, on its backing.
              const tagPx = textPx(9) * 1.3;
              const lowShow = !p.whole && (top - showsLo) * pxPerFt < 2 * tagPx;
              const tagY = lowShow ? Y(top) - tagPx / 2 - 2 : Y(tagAt.e);
              // AND AFTER EVERYTHING ELSE: the band, cladding and well rim
              // over the foundation paint later in the sort and used to
              // wipe the tag out. It waits for them (fdnLateTags, below).
              fdnLateTags.push(() => drawSizeTag(ctx, p.f, label, { x: (x0 + x1) / 2, y: tagY, roomPx: x1 - x0,
                tallPx: lowShow ? tagPx : tagAt.tall * pxPerFt, du: perFt, pxPerFt }, opts, C));
            }
          }
          if (bot < fdn.grade - 0.02) {
            const bTop = Math.min(top, fdn.grade);
            ctx.strokeStyle = ink(0.5); ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
            outline(bTop, bot, p.hasHead && top < fdn.grade && top >= span.floor + p.head - SAME_POINT_FT,
              p.hasSill && bot >= span.floor + p.sill - SAME_POINT_FT);
          }
          ctx.restore();
        });
      });
    });

    // Underground: outline-only loops, one per building mass, gaps preserved.
    const buried = fdnGeoms.filter(g => g.baseE < fdn.grade)
      .sort((a, b) => a.lo - b.lo);
    const bottomOf = g => g.bearing ? g.baseE - fdn.footingIn / 12 : g.baseE;
    const runs = [];
    buried.forEach(g => {
      const last = runs[runs.length - 1];
      if (last && g.lo <= last.hi + 0.5) {
        last.hi = Math.max(last.hi, g.hi);
        last.faces.push(g);
      } else runs.push({ lo: g.lo, hi: g.hi, faces: [g] });
    });
    ctx.strokeStyle = ink(0.5); ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    runs.forEach(run => {
      // Of two faces ending at the run's end, the deeper one (jb, 21 Dec
      // 2026: a stepped-down wall meeting a regular one end on at a corner
      // drew the regular footing's shoulder as a stray tick over the deeper).
      const edgeFace = u => run.faces.reduce((best, g) => {
        const dg = Math.min(Math.abs(g.lo - u), Math.abs(g.hi - u));
        const db = Math.min(Math.abs(best.lo - u), Math.abs(best.hi - u));
        if (Math.abs(dg - db) < SAME_POINT_FT) return bottomOf(g) < bottomOf(best) - SAME_POINT_FT ? g : best;
        return dg < db ? g : best;
      });
      const leftF = edgeFace(run.lo), rightF = edgeFace(run.hi);
      // Bottom silhouette: the deepest concrete under each stretch of the
      // run — a footing under bearing walls, the beam base where it hangs.
      // Asked over the FOOTING's extent, to match the stops below: a wall's
      // concrete stops at g.lo, the footing under it does not.
      const bottomAt = u => Math.min(...run.faces
        .filter(g => g.lo - g.projLo - SAME_POINT_FT <= u && u <= g.hi + g.projHi + SAME_POINT_FT)
        .map(bottomOf));
      // ── A FOOTING IS WIDER THAN THE WALL ON IT, AT BOTH ENDS ──────────
      //
      // Movie, 25 Sep, on E4 of a 2 STOREY + GARAGE + ROOM OVER: "the 6" X 8"
      // side of footing on left side of the house foundation is also missing".
      // Measured on the file he sent, the right step was drawn and the left
      // was not:
      //
      //     u  20.50   e -9.70..-9.05    the 6" step, 8" deep
      //     u -20.50   (nothing)
      //
      // THE PROJECTION BELONGED TO THE RUN, NOT TO THE FACE. These stops were
      // each face's WALL extent, and only the run's two outer ends had
      // `projFt` added -- once through `run.lo - leftF.projFt` and once
      // through the `stops[s + 1] === run.hi` special case. An attached
      // garage's grade beam OVERLAPS the house across GARAGE_TIE_FT, so the
      // two merge into one run whose left end is the BEAM's (u -46, and a
      // hung beam has no footing, correctly projFt 0). The house's own left
      // end at u -20 is then interior to that run, and nothing spent its 6".
      //
      // The crease pass below could not cover it either: it fires only where
      // a face ends strictly INSIDE a farther one, and the house's end sits
      // exactly on the beam face's own edge rather than within it.
      //
      // SO THE STOPS ARE THE FOOTING'S extent rather than the wall's, and
      // both ends of every face fall out of one rule. The two special cases
      // go with it -- the run's ends are just the outermost stops now.
      const footLo = g => g.lo - g.projLo;
      const footHi = g => g.hi + g.projHi;
      const startU = run.lo - leftF.projLo;
      const endU = run.hi + rightF.projHi;
      const stops = [...new Set([startU, endU,
        ...run.faces.flatMap(g => [footLo(g), footHi(g)])])]
        .filter(u => u >= startU - SAME_POINT_FT && u <= endU + SAME_POINT_FT)
        .sort((a, b) => a - b);
      // ── AND A FOOTING'S SIDE IS ONLY AS TALL AS THE FOOTING ───────────
      //
      // Movie, 26 Sep, marking it in green on E4 and again on E2: "the
      // footing line looks like the 8" side of footing extends all the way
      // up but should stop after 8"".
      //
      // THE RISER AT A STOP CLIMBED TO THE NEXT BOTTOM, whatever stood
      // between. Measured on repro-2storey-garage-beam, E2, at the house
      // footing's outer edge where the garage's hung beam takes over:
      //
      //     u -20.50   e -9.823..-9.173   0.65 ft    the left end, right
      //     u  20.50   e -9.823..-9.173   0.65 ft    the 8" side, drawn
      //     u  20.50   e -9.823..-3.823   6.00 ft    AND this, over it
      //
      // Six feet of line up the side of an eight-inch footing, standing in
      // ground that holds nothing: above the footing's top there is no
      // concrete at that u at all until the beam, three feet further in.
      //
      // WHY ONLY ONE END. The run's outer ends are walked by hand and the
      // left one already does this -- down the wall, out 6", down 8". The
      // INTERIOR stops are walked by the loop, which knew the bottom either
      // side and nothing about what owns it.
      //
      // THE SIDE BELONGS TO WHATEVER OWNS THE BOTTOM. A bearing wall's
      // bottom is its footing's underside and its side is the 8" to the
      // footing's top; a hung beam's bottom IS its own underside and its
      // side runs the beam. So the cap is read off the piece that owns the
      // deeper bottom, not off a constant -- which keeps it right when the
      // footing depth or the beam changes.
      const sideTopAt = u => {
        const here = run.faces.filter(g => footLo(g) - SAME_POINT_FT <= u && u <= footHi(g) + SAME_POINT_FT);
        if (!here.length) return null;
        const deepest = Math.min(...here.map(bottomOf));
        return Math.max(...here.filter(g => bottomOf(g) <= deepest + SAME_POINT_FT)
          .map(g => g.baseE));
      };
      ctx.beginPath();
      ctx.moveTo(X(run.lo), Y(Math.min(leftF.topE, fdn.grade)));
      ctx.lineTo(X(run.lo), Y(leftF.baseE));
      if (leftF.projLo > 0) ctx.lineTo(X(startU), Y(leftF.baseE));
      ctx.lineTo(X(startU), Y(bottomOf(leftF)));
      let prevBottom = bottomOf(leftF);
      for (let s = 0; s < stops.length - 1; s++) {
        const b = bottomAt((stops[s] + stops[s + 1]) / 2);
        if (b !== prevBottom) {
          // THE RISER IS THE DEEPER PIECE'S SIDE, whichever way the step
          // goes -- and it is asked on the side that OWNS the deeper bottom.
          // Going up, that is the stretch being left; going down, the one
          // being entered. E4 needed both: its run starts at the garage's
          // hung beam, so the house footing arrives as a DESCENT at u -20.50
          // and a rise-only cap left six feet of line standing there.
          const shallower = Math.max(b, prevBottom);
          const deeper = Math.min(b, prevBottom);
          const top = sideTopAt(stops[s] + (b < prevBottom ? 0.01 : -0.01));
          const cap = top == null ? shallower
            : Math.min(shallower, Math.max(top, deeper));
          // The 6" back to the wall face, and the rise above it, are NOT
          // this profile's to draw: they run BACKWARD in u, which a
          // left-to-right silhouette cannot express. The shoulder pass below
          // draws the horizontal and the crease pass the vertical, each
          // where the ink actually goes.
          if (b < prevBottom) {
            if (cap !== prevBottom) ctx.moveTo(X(stops[s]), Y(cap));
            ctx.lineTo(X(stops[s]), Y(b));
          } else {
            ctx.lineTo(X(stops[s]), Y(cap));
            if (cap !== b) ctx.moveTo(X(stops[s]), Y(b));
          }
        }
        ctx.lineTo(X(stops[s + 1]), Y(b));
        prevBottom = b;
      }
      if (prevBottom !== bottomOf(rightF)) {
        ctx.lineTo(X(run.hi + rightF.projHi), Y(bottomOf(rightF)));
      }
      if (rightF.projHi > 0) {
        ctx.lineTo(X(run.hi + rightF.projHi), Y(rightF.baseE));
        ctx.lineTo(X(run.hi), Y(rightF.baseE));
      }
      ctx.lineTo(X(run.hi), Y(Math.min(rightF.topE, fdn.grade)));
      ctx.stroke();
      // ── A PIECE THE SILHOUETTE SWALLOWS STILL HAS A BOTTOM ────────────
      //
      // Movie, 25 Sep, marking it in green on E1 of a 2 STOREY + GARAGE: "i
      // noticed the bottom of the dashed line for the grade beam is missing
      // where it crosses the house".
      //
      // `bottomAt` IS A SILHOUETTE: the DEEPEST concrete under each stretch,
      // which is the right answer for the loop above -- that outline is the
      // edge of the excavation and nothing shows below it. It is the wrong
      // answer for the beam. Measured on repro-tie-gable, E1:
      //
      //     the garage's grade beam   u  -4.00..20.00   base -3.8438
      //     the house's footing       u -16.50..16.50   base -9.9479
      //
      //     drawn:  -9.9479 from -16.50 to 16.50, then -3.8229 to 20.00
      //
      // -- so the beam's underside appears for the 3 1/2 ft it hangs clear of
      // the house and vanishes for the twenty it hangs over. A hung beam
      // OVERLAPS the house by GARAGE_TIE_FT by construction, so this is every
      // attached grade beam on the office default, on every elevation that
      // sees it. E2 loses 1 1/2 ft of it, E4 the same, E1 twenty.
      //
      // A SILHOUETTE IS NOT AN OCCLUSION. `bottomAt` is deeper here because
      // the house's FOOTING is deeper, and a footing eight inches tall at
      // e -9.82 hides nothing at e -3.84; the beam's underside is an edge of
      // concrete crossing empty ground and belongs on the sheet. So where
      // the silhouette is deeper than a face's own base, that base is drawn.
      //
      // EXCEPT BEHIND A BEARING WALL, which Movie ruled on twice on 26 Sep --
      // on E3 BACK, "the grade beam line extends over the house foundation
      // (which is in front of the grade beam) ... the grade beam dashed line
      // bottom shouldn't show", and again on E2 LEFT, "the bottom dashed line
      // of the grade beam is extending into where the house foundation should
      // be in front". Measured on repro-2storey-garage-beam:
      //
      //     E3  the garage's beam  u -20.00.. 4.00  depth -46  base -3.8438
      //         the house's wall   u -16.00..16.00  depth  20  base -9.1771
      //         drawn: -3.8229 from -20.00 to 4.00, twenty feet of it
      //                behind twenty feet of house
      //     E2  the beam u 19.00..46.00 depth -20, the house u -20..20
      //         depth 16 -- the foot of GARAGE_TIE_FT overlap, drawn
      //
      // THE SAME RULE THE PILES GOT, in the same words: a piece of concrete
      // standing between the viewer and the thing is what the drawing shows
      // there. `o.depth > g.depth + 1` keeps a face from being read as
      // standing in front of itself.
      //
      // AND ONLY WHERE ITS CONCRETE IS AT THIS ELEVATION -- which is the
      // whole of the rest of it, and is why this does NOT need the piles'
      // `bearing` test. That one exists because a pile runs to the bottom of
      // the sheet, so the question can only be asked about the wall; here the
      // thing being hidden is a single elevation and the concrete in front
      // either reaches it or does not. A garage's own near beam is then no
      // threat to its own far one: they hang at the SAME elevation, merge
      // into one entry in `byElev` before anything is stroked, and the near
      // one draws the very stretch the far one would have. Measured with the
      // test removed, across every fixture and elevation in proto/: not one
      // stroke moves. A hung face that reaches DEEPER than the beam and
      // stands in front of it should hide it, and this lets it.
      //
      // CLIPPED, NOT DROPPED. The piles ask a yes/no question about one
      // station and can afford the 0.05 slack that keeps a pile at a wall's
      // own end from reading as behind it. A bottom is a RANGE, so the wall's
      // exact edges cut it: a stretch that only touches the wall's end loses
      // nothing, and one that runs under it loses exactly that much. Which
      // also means the covering wall's ends do not have to be `stops` -- they
      // are not, `stops` being the FOOTING extents, so the house's own edge
      // at u -16.00 is a stop on E3 only by the accident of a garage face
      // ending there.
      //
      // ONLY WHERE THE SILHOUETTE IS NOT ALREADY IT. `bottomAt` is a minimum
      // over the faces covering u and g is one of them, so it is either g's
      // own bottom -- already drawn, skip -- or deeper, which is the stretch
      // this pass is for. Over the same `stops`, so a step lands on the same
      // u the outline steps at and the two cannot disagree.
      // AND MERGED BY ELEVATION BEFORE ANYTHING IS STROKED. Two faces of one
      // mass project to the same run at the same depth of concrete -- a
      // garage's front beam and its back beam both land here -- and they
      // rarely span the SAME stretch, so an exact-match dedupe let the
      // overlap through twice. Measured: E1 drew u -4.00..16.50 and then
      // u 16.00..16.50 again, half a foot of dashes at double weight.
      const clipOut = (parts, iv) => parts.flatMap(p => {
        if (iv.hi <= p.lo + SAME_POINT_FT || iv.lo >= p.hi - SAME_POINT_FT) return [p];
        const kept = [];
        if (iv.lo > p.lo) kept.push({ lo: p.lo, hi: iv.lo });
        if (iv.hi < p.hi) kept.push({ lo: iv.hi, hi: p.hi });
        return kept;
      });
      const byElev = new Map();
      run.faces.forEach(g => {
        const mine = bottomOf(g);
        const lo = footLo(g), hi = footHi(g);
        const key = mine.toFixed(4);
        const walls = run.faces.filter(o => o.depth > g.depth + 1
          && bottomOf(o) <= mine + SAME_POINT_FT && o.topE > mine + SAME_POINT_FT);
        const into = byElev.get(key) || byElev.set(key, { e: mine, segs: [] }).get(key);
        for (let s = 0; s < stops.length - 1; s++) {
          const a = Math.max(stops[s], lo), b = Math.min(stops[s + 1], hi);
          if (b - a < 0.05) continue;
          if (bottomAt((a + b) / 2) > mine - SAME_POINT_FT) continue;
          walls.reduce(clipOut, [{ lo: a, hi: b }])
            // ... and not inside a stepped wall's deeper concrete, which
            // stands there wall and footing both (jb, 21 Dec 2026).
            .flatMap(p => run.faces.filter(o => o !== g && o.wall && o.wall.fdnStep === true
              && o.bearing && o.baseE <= mine + SAME_POINT_FT && o.topE > mine + SAME_POINT_FT)
              .map(o => ({ lo: footLo(o), hi: footHi(o) })).reduce(clipOut, [p]))
            .forEach(p => { if (p.hi - p.lo >= 0.05) into.segs.push(p); });
        }
      });
      byElev.forEach(({ e, segs }) => {
        const merged = [];
        segs.sort((a, b) => a.lo - b.lo).forEach(seg => {
          const last = merged[merged.length - 1];
          if (last && seg.lo <= last.hi + SAME_POINT_FT) last.hi = Math.max(last.hi, seg.hi);
          else merged.push({ lo: seg.lo, hi: seg.hi });
        });
        if (!merged.length) return;
        ctx.beginPath();
        merged.forEach(seg => {
          ctx.moveTo(X(seg.lo), Y(e));
          ctx.lineTo(X(seg.hi), Y(e));
        });
        ctx.stroke();
      });
      // ── AND A FOOTING ENDS WITH A SHOULDER WHEREVER IT ENDS ───────────
      //
      // Movie, 25 Sep: "the left footing doesn't stick out 6" x 8" deep", and
      // again on 26 Sep, on a later build: "the dashed footings were
      // sometimes flat on one side".
      //
      // "SOMETIMES" AND "ONE SIDE" ARE THE WHOLE DIAGNOSIS. The shoulder is
      // drawn by the loop above, and only ever at the run's two OUTER ends --
      // `leftF.projFt > 0` on the way in, `rightF.projFt > 0` on the way out.
      // An attached grade beam HANGS (projFt 0, correctly: there is no
      // footing under it) and it OVERLAPS the house by GARAGE_TIE_FT, so the
      // two merge into one run whose outer end on that side is the BEAM's.
      // The house's own footing end is then interior to the run and nothing
      // spends its 6". Measured on repro-2storey-garage-beam, which the page
      // built from the drive-thru rather than being written by hand:
      //
      //     E1   e -9.1729  u -16.50..-16.00     drawn, the run's left end
      //          u 16.00..16.50                  NOTHING -- the beam's end
      //     E4   e -9.1729  u  20.00.. 20.50     drawn, the run's right end
      //          u -20.50..-20.00                NOTHING
      //
      // -- which is "one side", and it is whichever side the garage is on.
      //
      // THE HORIZONTAL IS ALL THAT IS MISSING. The vertical at the footing's
      // outer edge is already there: the silhouette steps up at that u from
      // the footing's bottom to whatever is shallower next door, and that
      // riser passes straight through the 8". What it does not do is turn the
      // 6" at the top, so the footing reads as running on under the beam
      // instead of stopping and stepping in.
      //
      // NOT WHERE CONCRETE CARRIES THROUGH. Another face whose own base
      // reaches at least this deep across the same stretch means the footing
      // does not end here at all -- an L-shaped house, a wall meeting a wall
      // -- and there is no shoulder to draw. The two coincident faces of one
      // wall line (a front and a back at the same u) do NOT trip it: their
      // walls stop at the same u, so neither spans the other's 6".
      const shoulders = new Set();
      const SHOULDER_SLACK_FT = 1 / 96;
      run.faces.forEach(g => {
        if (g.projFt <= 0) return;
        [[g.lo, footLo(g)], [g.hi, footHi(g)]].forEach(([at, out]) => {
          const lo = Math.min(at, out), hi = Math.max(at, out);
          if (hi - lo < SAME_POINT_FT) return;   // the lining side of a wall end on
          // An eighth of slack at the run's own ends: jb's T stub off the
          // corner sat 0.05" in from the outside face, and its footing's
          // end then drew a second shoulder over the outline's own.
          if (lo <= startU + SHOULDER_SLACK_FT || hi >= endU - SHOULDER_SLACK_FT) return;
          if (run.faces.some(o => o !== g && o.baseE <= g.baseE + SAME_POINT_FT
            && o.lo <= lo + SAME_POINT_FT && o.hi >= hi - SAME_POINT_FT)) return;
          // A stepped wall's deeper footing under the same stretch: the
          // shoulder would stand in it (jb, 21 Dec 2026).
          if (run.faces.some(o => o !== g && o.wall && o.wall.fdnStep === true && o.bearing
            && bottomOf(o) < bottomOf(g) - SAME_POINT_FT
            && footLo(o) <= lo + SAME_POINT_FT && footHi(o) >= hi - SAME_POINT_FT)) return;
          const key = `${g.baseE.toFixed(4)}|${lo.toFixed(4)}|${hi.toFixed(4)}`;
          if (shoulders.has(key)) return;
          shoulders.add(key);
          ctx.beginPath();
          ctx.moveTo(X(lo), Y(g.baseE));
          ctx.lineTo(X(hi), Y(g.baseE));
          ctx.stroke();
          // ── AND THE WALL ABOVE THE SHOULDER ─────────────────────────
          //
          // Movie, 26 Sep, marking it in green on E1: "the footing is
          // correct, but the line of the ext of foundation wall going up to
          // grade level is missing".
          //
          // IT WAS NEVER DRAWN; THE RISER WAS STANDING IN FOR IT. Before the
          // cap above, the silhouette climbed the full step at the FOOTING's
          // outer edge -- six feet at u 16.50 -- and read as the foundation's
          // edge going up. Capping it to the footing's own 8" was right and
          // left the wall's real face, a foot further in, bare. Measured on
          // repro-2storey-garage-beam E1:
          //
          //     u -16.00   -9.173..-2.323   the run's own left end, drawn
          //     u  16.00   NOTHING          interior to the merged run
          //
          // THE OUTLINE ONLY WALKS THE RUN'S TWO OUTER ENDS, which is the
          // same reason the shoulder above was missing: where a hung beam
          // laps the house, the house's own end is interior and no pass owned
          // it. This is the vertical that goes with that horizontal.
          //
          // TO GRADE, THROUGH WHATEVER IS IN FRONT. Underground there is no
          // occlusion -- the drawing shows an arrangement, not a view, which
          // is why a beam's underside is drawn over the house's footing -- so
          // the face runs from the footing's top to grade even where the
          // beam laps it.
          //
          // UNLESS THE CREASE PASS HAS IT. That pass draws exactly this
          // vertical where a FARTHER face contains the end; asked the same
          // way here, the two cannot both take the same u. On E2 the garage
          // is behind and the crease owns u 20; on E1 it is in front and
          // nothing did.
          const creased = run.faces.some(o => o !== g
            && o.depth < g.depth - SAME_POINT_FT && at > o.lo + 0.05 && at < o.hi - 0.05);
          if (creased) return;
          const top = Math.min(g.topE, fdn.grade);
          if (top - g.baseE < SAME_POINT_FT) return;
          ctx.beginPath();
          ctx.moveTo(X(at), Y(g.baseE));
          ctx.lineTo(X(at), Y(top));
          ctx.stroke();
        });
      });
      // Viewer-facing corner creases: where a nearer buried face ends inside
      // a farther one, the corner runs down the wall — and its footing turns
      // a little further over with its own short crease.
      run.faces.forEach(g => {
        [g.lo, g.hi].forEach(u => {
          const behind = run.faces.some(o => o !== g
            && o.depth < g.depth - SAME_POINT_FT
            && u > o.lo + 0.05 && u < o.hi - 0.05);
          if (!behind) return;
          // Not where the next piece of the same stepped wall carries on in
          // line: that is a step in one wall, drawn by its own pass below.
          if (g.wall && g.wall.fdnStep === true && run.faces.some(o => o !== g && o.wall && o.wall.fdnStep === true
            && Math.abs(o.depth - g.depth) < 0.05 && (Math.abs(o.lo - u) < 0.02 || Math.abs(o.hi - u) < 0.02))) return;
          ctx.beginPath();
          ctx.moveTo(X(u), Y(Math.min(g.topE, fdn.grade)));
          ctx.lineTo(X(u), Y(g.baseE));
          ctx.stroke();
          if (g.projFt > 0) {
            const out = u === g.lo ? u - g.projLo : u + g.projHi;
            // ── ONLY THE OUTSIDE EDGE OF THE FOOTING ──────────────────────
            //
            // jb, 15 Nov 2026, on E2 of a house whose front steps back a
            // foot: "the footing should only show the ext 'edge' of the
            // footing", circling the short riser on the wrong side of the
            // jog's corner line, "and i added a purple line where the top
            // of the footing could show too".
            //
            // AN INSIDE CORNER HAS TWO FACES ENDING ON IT. The face that
            // sticks out ends there and its footing turns the corner under
            // the return wall, out past the return wall's outside face --
            // the edge jb kept. The face stepped back ends there too, and
            // its 6" "beyond the end" runs in UNDER the part that sticks
            // out: an interior footing, inside the building's own outline.
            // Told apart by what stands on the out side: a nearer bearing
            // face covering the stretch the riser would bound means the
            // footing carries on under the building there, so no edge.
            const inward = run.faces.some(o => o !== g && o.bearing
              && g.depth + SAME_POINT_FT < o.depth
              && o.lo <= Math.min(u, out) + 0.05 && o.hi >= Math.max(u, out) - 0.05);
            if (inward) return;
            ctx.beginPath();
            // The footing's top, from the wall corner out to its edge.
            ctx.moveTo(X(u), Y(g.baseE));
            ctx.lineTo(X(out), Y(g.baseE));
            ctx.lineTo(X(out), Y(bottomOf(g)));
            ctx.stroke();
          }
        });
      });
    });

    // ── A STEPPED FOUNDATION WALL SHOWS ITS STEPS (jb, 21 Dec 2026) ──────
    //
    // "a typical step down is 2ft down (every 4ft min. usually every 4ft)".
    // The pieces of a stepped wall are foundation walls end to end, each at
    // its own top and bottom (footing-outline.js STEPPED FOUNDATION), so the
    // concrete above grade already fills to each piece's own top. What this
    // adds, for the nearest face only: the top of concrete where it is lower
    // than the regular pour and the riser at each step (dashed under grade);
    // the pony wall framed on a lowered top up to the bearing line, filled
    // as wall where it is out of the ground; and the footing, which steps
    // with each piece's bottom and which the silhouette above (the deepest
    // concrete under each stretch, the far wall's included) cannot show.
    {
      const regTop = fdn.wallTop - houseSillPlateFt();
      const stepFaces = fdnGeoms.filter(g => g.wall && g.wall.fdnStep === true && !g.endOn && !g.garage);
      const mid = g => (g.lo + g.hi) / 2;
      const hidden = g => fdnGeoms.some(o => o !== g && o.depth > g.depth + 1
        && o.lo < mid(g) && o.hi > mid(g) && o.topE >= g.topE - SAME_POINT_FT
        && !(o.wall && o.wall.fdnStep === true));
      const shown = stepFaces.filter(g => !hidden(g)).sort((a, b) => a.lo - b.lo);
      const ponyFinish = g => {
        const WT = window.DraftWallTypes;
        if (!(opts && opts.finishes) || !window.DraftFinishPatterns || !WT || !WT.finishAtFt) return null;
        const first = stack.floors[0];
        const m = mid(g);
        const over = faces.filter(f => f.level && f.level.id === first.id && !f.garage && f.wall
          && Math.min(f.u1, f.u2) < m && Math.max(f.u1, f.u2) > m).sort((a, b) => b.depth - a.depth)[0];
        if (!over) return null;
        const sill = faceSillFt(env, over, stack);
        try {
          const f = WT.finishAtFt(over.wall, sill + 0.25, { sill, plate: first.wallTop, head: first.wallTop });
          return f && f.id ? finishById(f.id) : null;
        } catch (e) { return null; }
      };
      const nextTo = (g, u) => shown.find(o => o !== g && Math.abs(o.depth - g.depth) < 0.5
        && (Math.abs(o.lo - u) < 0.02 || Math.abs(o.hi - u) < 0.02));
      // A plumb or level line, solid out of the ground and dashed under it.
      const seg = (u0, e0, u1, e1) => {
        const lo = Math.min(e0, e1), hi = Math.max(e0, e1);
        const vertical = Math.abs(u1 - u0) < SAME_POINT_FT;
        const parts = vertical
          ? [[Math.max(lo, fdn.grade), hi, false], [lo, Math.min(hi, fdn.grade), true]]
          : [[e0, e0, e0 < fdn.grade - SAME_POINT_FT]];
        parts.forEach(([a, b, under]) => {
          if (vertical && !(b - a > SAME_POINT_FT)) return;
          ctx.save();
          ctx.strokeStyle = under ? ink(0.5) : INK;
          ctx.lineWidth = under ? 1 : 1.25;
          ctx.setLineDash(under ? [5, 4] : []);
          ctx.beginPath();
          if (vertical) { ctx.moveTo(X(u0), Y(a)); ctx.lineTo(X(u0), Y(b)); } else { ctx.moveTo(X(u0), Y(e0)); ctx.lineTo(X(u1), Y(e0)); }
          ctx.stroke();
          ctx.restore();
        });
      };
      shown.forEach(g => {
        const lowered = g.topE < regTop - 1 / 96;
        if (lowered) {
          // The pony wall, out of the ground.
          const from = Math.max(g.topE, fdn.grade);
          if (fdn.wallTop > from + SAME_POINT_FT) {
            ctx.save();
            // Solid: the buried pass above leaves its dash set.
            ctx.setLineDash([]);
            ctx.fillStyle = C.face;
            ctx.fillRect(X(g.lo), Y(fdn.wallTop), (g.hi - g.lo) * pxPerFt, (fdn.wallTop - from) * pxPerFt);
            // In the finish of the main floor wall standing on it, coursed
            // with the house, so the siding runs on down to the concrete.
            const fin = ponyFinish(g);
            if (fin) {
              const x0 = X(g.lo), x1 = X(g.hi);
              ctx.beginPath();
              ctx.rect(x0, Y(fdn.wallTop), x1 - x0, (fdn.wallTop - from) * pxPerFt);
              ctx.clip();
              window.DraftFinishPatterns.drawFinish(ctx, { x0, x1, yTop: Y(fdn.wallTop), yBottom: Y(from), pxPerFt,
                courseFrom: Y(stack.floors[0].floorBottom - houseSillPlateFt()) }, fin, C);
            }
            ctx.restore();
          }
          seg(g.lo, g.topE, g.hi, g.topE);
        }
        // The riser at each end, to the neighbour's top (or the regular top
        // at a run's end).
        [g.lo, g.hi].forEach(u => {
          const o = nextTo(g, u);
          const other = o ? o.topE : null;
          if (other != null && other < g.topE - SAME_POINT_FT) return;   // drawn from the lower side
          const up = other != null ? other : (lowered ? fdn.wallTop : g.topE);
          if (up > g.topE + SAME_POINT_FT) seg(u, g.topE, u, up);
        });
        // The footing, stepping with the bottom.
        const bot = bottomOf(g);
        const nLo = nextTo(g, g.lo), nHi = nextTo(g, g.hi);
        // The footing's top runs the whole stepped wall once any of it steps
        // (jb, 21 Dec 2026, marking E2 in blue), and steps with it.
        const differs = Math.abs(g.baseE - fdn.wallBottom) > 1 / 96
          || shown.some(o => Math.abs(o.depth - g.depth) < 0.5 && Math.abs(o.baseE - g.baseE) > 1 / 96);
        if (!differs) return;
        seg(g.lo, bot, g.hi, bot);
        seg(g.lo, g.baseE, g.hi, g.baseE);
        [[g.lo, nLo], [g.hi, nHi]].forEach(([u, o]) => {
          if (o && o.baseE < g.baseE - SAME_POINT_FT) return;            // the deeper side draws it
          if (o && Math.abs(o.baseE - g.baseE) < 1 / 96) return;           // no step here
          const reach = o ? bottomOf(o) : bot;
          seg(u, Math.min(bot, reach), u, Math.max(g.baseE, o ? o.baseE : g.baseE));
        });
      });
    }
    // ── THE FOUNDATION BEHIND, WHERE IT ENDS (jb, 22 Dec 2026) ──────────
    //
    // "draw a background foundation wall dotted ... not as dark as the main
    // foundation dotted line - make it grey", "where that background wall
    // runs to the edge ... from grade to the footing straight down": TIMBER
    // E2, the right side wall stopping a foot short of the front line,
    // behind the left wall's concrete. Where a farther foundation wall ends
    // behind a nearer one's buried concrete, its end is a light grey dotted
    // plumb line from grade to the bottom of its footing.
    {
      const backEdges = new Set();
      const near = fdnGeoms.filter(g => !g.garage && !g.endOn && g.baseE < fdn.grade);
      fdnGeoms.forEach(o => {
        if (o.garage || o.endOn) return;
        [o.lo, o.hi].forEach(u => {
          // A joint in one wall line, or a corner it turns, is no end.
          if (fdnGeoms.some(q => q !== o && !q.garage && q.depth <= o.depth + 0.5 && q.depth >= o.depth - 0.5
            && u >= q.lo - 0.05 && u <= q.hi + 0.05 && (q.lo < u - 0.05 || q.hi > u + 0.05 || Math.abs(q.lo - u) < 0.05 || Math.abs(q.hi - u) < 0.05))) return;
          if (fdnGeoms.some(q => q !== o && !q.garage && q.endOn && u >= q.lo - 0.05 && u <= q.hi + 0.05)) return;
          const front = near.find(g => g !== o && g.depth > o.depth + 1 && u > g.lo + 0.05 && u < g.hi - 0.05);
          if (!front) return;
          const key = u.toFixed(3);
          if (backEdges.has(key)) return;
          const top = Math.min(o.topE, fdn.grade), bot = bottomOf(o);
          if (!(top - bot > SAME_POINT_FT)) return;
          backEdges.add(key);
          ctx.save();
          ctx.strokeStyle = ink(0.35)   // the light grey of a beyond line;
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 3]);
          ctx.beginPath();
          ctx.moveTo(X(u), Y(top));
          ctx.lineTo(X(u), Y(bot));
          ctx.stroke();
          ctx.restore();
        });
      });
      if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-elevation-fdn-back-edges', JSON.stringify([...backEdges].map(Number)));
    }

    // ── WHERE THE PILES ARE, DASHED ──────────────────────────────────────
    //
    // Movie, 25 Sep, of an E4 with ten of them under the garage beam: "we
    // should should the dashed lines where the piles are located on this view
    // too". Nothing drew columns on an elevation at all before this -- the
    // env did not even serve them.
    //
    // WHERE, NOT HOW DEEP, and build-house.js's own footing table says why:
    // "Depth comes from the soils report, so the PLAN marks diameter and
    // centre only -- the schedule mark (P1/P2/P3) carries the length and the
    // steel." A P2 is 15' long and a P3 is 20', so a shaft drawn to its tip
    // would hang seven feet of empty ground under a two-storey elevation and
    // push the building up the sheet to make room for it. It runs from the
    // concrete it carries down to the bottom of the drawing and breaks there,
    // which is how a pile is shown on an elevation -- and the schedule is
    // where the length already lives.
    //
    // THE HEAD COMES FROM THE CONCRETE ABOVE IT, not from the pile: a column
    // stores its point and its footing and has no idea what it holds up. The
    // deepest buried face over that station is the grade beam's underside,
    // which is exactly where a drilled pile starts.
    const pileColumns = (env.columns ? env.columns() : [])
      .filter(column => (column.view || 'plan') === 'foundation'
        && String(column.footing || '').startsWith('pile')
        && column.point);
    // A pile carrying a post is drawn with its post, after the roof.
    const posts = pilePosts(env, stack);
    const postOf = new Set(posts.map(post => post.column));
    pileColumns.forEach(column => {
      if (postOf.has(column)) return;
      const u = column.point.x * axis.x + column.point.z * axis.z;
      if (u < uMin - 0.5 || u > uMax + 0.5) return;
      const over = fdnGeoms.filter(g => g.lo - 0.5 <= u && u <= g.hi + 0.5);
      if (!over.length) return;
      // ── NOT THROUGH THE FOUNDATION WALL IN FRONT OF IT ────────────────
      //
      // Movie, 26 Sep, on E2 of a 2 STOREY + GARAGE + ROOM OVER: "on inside
      // the far side pile shouldn't show because its 'behind' the foundation
      // wall".
      //
      // EVERY PILE WAS DRAWN, and the only question asked was whether any
      // concrete stood over its station at all. Measured on that build's E2:
      //
      //     the pile     u 19.3   depth -19.7
      //     the house    u -20..20   depth +16   -9.177..-1.177
      //
      // Twenty feet of house foundation between the viewer and it, and its
      // shaft drawn straight down the sheet through all of it.
      //
      // THIS IS NOT THE SAME QUESTION AS THE BURIED OUTLINE'S. Everything
      // below grade is dashed because it is hidden work, and a piece of
      // concrete does not hide another piece of concrete -- the drawing is
      // showing an arrangement, and the beam's underside over the house's
      // footing belongs on it for that reason. A PILE is not part of that
      // arrangement: it is a separate column standing behind a wall, and
      // Movie's rule is that the wall is what the drawing shows there.
      //
      // NEARER, OVER ITS STATION, AND BEARING -- three conditions, and the
      // third is the one the measurement forced. `depth` alone hid far too
      // much: a grade beam runs the garage's whole perimeter, so its FAR
      // side is nearer than a pile standing under its near side, and the
      // garage's own concrete deleted the garage's own piles. Counted
      // across the fixtures, depth-only took 20 pile edges to 2 on one
      // elevation and 4 to 0 on another:
      //
      //     repro-garage-house E1   piles u 8.0 at depth -4.0 and +4.0
      //                             garage faces u 8..20 at depth -4.0, +4.0
      //
      // A HUNG BEAM BESIDE A PILE IS NOT IN FRONT OF IT. They stand on one
      // perimeter and belong to one arrangement -- the beam is what the pile
      // carries. What hides a pile is a wall that runs to FOOTING DEPTH
      // between it and the viewer, which is the house's foundation, and
      // `bearing` is already how this file says "on a strip footing, not
      // hung". On Movie's E2 that is the house's wall at depth +16 over a
      // pile at -19.7: twenty feet of concrete in front of it.
      //
      // AND STRICTLY INSIDE THE WALL, not merely touching its end. A pile at
      // the junction stands at the same u as the house's corner -- the
      // garage's beam starts where the house's wall stops -- and a test with
      // slack either side reads that corner as covering it. Measured on
      // repro-garage-house E1: house u -8..8, the two piles both at u 8.0,
      // and a 0.05 tolerance deleted both. Nothing is behind a wall at the
      // wall's own end; it is beside it. The same strict form the buried
      // crease pass uses, for the same reason.
      const pileDepth = column.point.x * dir.x + column.point.z * dir.z;
      const infront = fdnGeoms.some(g => g.bearing && g.depth > pileDepth + 1
        && u > g.lo + 0.05 && u < g.hi - 0.05);
      if (infront) return;
      // A PILE CARRIES HUNG CONCRETE, and that is what picks the head where
      // two faces cover one station. At the corner where a garage's beam
      // meets the house, the house's own wall stands on a strip footing at
      // full depth and the beam hangs 5'-6" above it; taking the DEEPEST of
      // the two started the shaft below the beam it is holding up, so the
      // pile was drawn entirely under its own cap. A wall on a footing needs
      // no pile, so a hung face answers first and the deepest only when
      // nothing over the station hangs.
      const hung = over.filter(g => !g.bearing);
      const head = Math.min(...(hung.length ? hung : over).map(g => g.baseE));
      if (head <= yBottom) return;   // nothing of it is in the drawing
      const bh = window.DraftBuildHouse;
      if (!bh && !warnedNoFootings) {
        warnedNoFootings = true;
        // 12" IS A REAL SIZE, which is what makes this one dangerous: the pile
        // is drawn, correctly, at a width nobody chose. A wrong number that
        // looks right is worse than a blank.
        console.warn('cut-view: build-house.js is not loaded, so every pile '
          + 'footing is drawn at the 12" fallback rather than its own size.');
      }
      const sizeIn = (bh && bh.footingFor(column.footing).sizeIn) || 12;
      const half = sizeIn / 24;
      [u - half, u + half].forEach(edge => {
        ctx.beginPath();
        ctx.moveTo(X(edge), Y(head));
        ctx.lineTo(X(edge), Y(yBottom));
        ctx.stroke();
      });
    });
    ctx.setLineDash([]);

    // A thickened-edge detached slab has no foundation walls: its band is
    // the monolithic pour itself — GARAGE_SLAB_ABOVE_GRADE_IN proud of grade,
    // the 1'-0" perimeter edge buried and dashed. At the spec's 10" that
    // leaves exactly the 2" of edge in the ground it names as the cost;
    // at the 4" this drew before, it left 8".
    env.floors()
      .filter(floor => (floor.view || 'plan') === 'foundation'
        && floor.garage && floor.thickenedEdge && floor.points.length >= 3)
      .forEach(slab => {
        const us = slab.points.map(pt => pt.x * axis.x + pt.z * axis.z);
        const lo = Math.max(Math.min(...us), uMin);
        const hi = Math.min(Math.max(...us), uMax);
        if (hi - lo < 0.5) return;
        const top = fdn.grade + GARAGE_SLAB_ABOVE_GRADE_IN / 12;
        const x = X(lo), wid = (hi - lo) * pxPerFt;
        ctx.fillStyle = C.faceShade;
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        ctx.fillRect(x, Y(top), wid, (top - fdn.grade) * pxPerFt);
        ctx.strokeRect(x, Y(top), wid, (top - fdn.grade) * pxPerFt);
        ctx.strokeStyle = ink(0.5); ctx.lineWidth = 1;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(x, Y(fdn.grade), wid,
          (GARAGE_EDGE_DEPTH_IN / 12 - (top - fdn.grade)) * pxPerFt);
        ctx.setLineDash([]);
      });

    // Wall faces, far to near, each with the openings it hosts. A garage
    // face stands on its own bearing — the beam plate or the slab — so its
    // face and its doors run down to that, not to the house floor.
    // Hoisted to garageBearing so the SECTION can stand its garage walls on
    // the same line this elevation does. It could not before: drawSectionWall
    // never asked which body a wall belonged to, and every garage wall in
    // section stood on level.floorTop -- the main floor DECK, one whole floor
    // package above the sill it actually bears on.
    const garageBase = garage => garageBearing(env, fdn, garage);
    const HEAD_FT = 6 + 10 / 12, SILL_FT = 3;
    // A gable-end wall climbs to the roof: where a roof bearing on this
    // wall's plate runs a GABLE edge just past the face, the top of the
    // wall follows the underside of the rakes — the triangle between the
    // plate and the ridge is wall, not sky.
    // Board #346: the last of four outboard copies of point-to-segment,
    // collapsed onto the shared export. No caller-local fallback — both callers
    // are asking "is this wall along that gable edge", and the export's refusal
    // of a sub-0.01ft segment is the right answer to that question.
    //
    // The `|| 1` this replaces made a zero-length gable edge behave as a POINT:
    // a wall within `reach` of it would climb, and two rake ends within 0.1ft
    // of it would read as lying along it. An edge under an eighth of an inch is
    // not a gable, and the export declines to measure one.
    //
    // This helper had no coverage of any kind when the sweep reached it —
    // always-Infinity and always-zero both left twenty specs and both harnesses
    // green, and the one check that named the behaviour, "E4: the near
    // gable-end wall still climbs its gable", passed whether the wall climbed
    // or not. That check now counts wall ink alone and fails for the right
    // reason; the collapse rides on it rather than on nothing.
    const distToSegment = (p, a, b) => geo().pointToSegment(p, { start: a, end: b }).d;
    // ── A WALL THAT CARRIES A STOREY HAS NO GABLE TO CLIMB ───────────────
    //
    // Movie, 29 Sep, on a BILEVEL + ATTACHED ROOM-OVER GARAGE: a line leaves
    // the top of the little lean-to and runs across the house face, climbing,
    // then stops in mid-wall. It was the house's own main-floor face: its top
    // left the plate at the garage's near corner, peaked at the garage RIDGE,
    // and came back down to the plate where the garage ended.
    //
    // The garage's gable edge is the line the garage shares with the house —
    // no overhang, dying straight into it — and the house wall on that line
    // bears the same plate, so every test below passed and the wall climbed
    // the garage's triangle. But the house is two storeys there: that wall
    // goes on up to its own second-floor plate, and the second storey stands
    // on it. There is no triangle of wall between the plate and those rakes;
    // there is a floor, and a wall above that.
    //
    // A gable triangle exists only where the storey is the LAST one on that
    // wall. `floorBottom` of the storey above IS this storey's plate (see
    // sectionLevelStack), so "something stands on this plate along this wall"
    // is the exact question, and the answer is a wall record rather than a
    // guess about build type — a two-storey house with a one-storey wing gets
    // its gable on the wing and not on the body, from the same test.
    //
    // STANDING ON IT, NOT MERELY NEAR IT. The wall above has to share a
    // stretch of this one, measured along it. A garage gable end meeting the
    // house square on touches a second-floor wall at its last station and
    // runs parallel to another a foot off, sharing only a corner with it;
    // neither stands on the gable wall, which climbs all the way to the house.
    const STOREY_ABOVE_EPS = 0.05;
    const CARRIED_REACH_FT = 1;
    const carriesStoreyAbove = (pt, plateTop, wall, wallDir) => faces.some(other => {
      if (other.level.floorBottom < plateTop - STOREY_ABOVE_EPS) return false;
      const along = q => (q.x - wall.start.x) * wallDir.x + (q.z - wall.start.z) * wallDir.z;
      const own = along(wall.end);
      const a = along(other.wall.start), b = along(other.wall.end);
      const shared = Math.min(Math.max(a, b), Math.max(0, own))
        - Math.max(Math.min(a, b), Math.min(0, own));
      if (shared <= STOREY_ABOVE_EPS) return false;
      // NOT PAST THE END OF THE WALL ABOVE (jb, 7 Dec 2026, E2 of a dining
      // bump-out whose shed runs off the 2nd floor: "the wall looks funny at
      // the connection"). A station within a foot of the upper wall's END,
      // out past it under the low roof, kept its plate while the next one
      // climbed to the roof, and the top ran a slant across the wall there.
      // The wall above carries only what it stands over.
      const pa = along(pt);
      if (pa < Math.min(a, b) - STOREY_ABOVE_EPS || pa > Math.max(a, b) + STOREY_ABOVE_EPS) return false;
      return distToSegment(pt, other.wall.start, other.wall.end) <= CARRIED_REACH_FT;
    });
    // Only a wall running ALONG the gable climbs; a perpendicular wall
    // passing the gable's corner keeps its plate.
    //
    // ── AGAINST THE RAKE'S LINE, NOT THE SEGMENT'S ENDS ──────────────────
    //
    // Movie, 23 Oct, E3 of a gable whose corner is clipped at 45 (proto/
    // repro-movie-clipped-gable.draft): "the wall seam is warped". The rake
    // over the 45 wall runs from the roof's clipped corner to its eave
    // corner, and the WALL under it starts 3 1/2 ft before the rake's own
    // start -- the roof's two rakes meet at a corner 2 ft out from the
    // walls', and the diagonal puts that corner further along the wall than
    // the overhang alone would. Measured to the segment, the wall's first
    // half foot was 3.48 ft from the rake's nearest point and kept its
    // plate; the next station was 2.7 ft off and climbed to the roof; the
    // top joined the two over one half-foot sample and drew the slant he
    // marked.
    //
    // A WALL RUNNING ALONG A RAKE IS UNDER IT FOR ITS WHOLE LENGTH where it
    // lies within reach of the rake's LINE and within reach of its extent
    // along that line -- the overhang's worth past either end, which is what
    // `reach` already is. A wall off the end by more than that is somewhere
    // else. The perpendicular test (`cross`) is unchanged: a wall across the
    // rake still keeps its plate.
    // ── UNDER A RAISED HEEL THE WALL GOES ON UP TO THE SOFFIT ─────────────
    //
    // Movie, 28 Oct: an eave raised h stands its soffit h over the plate.
    // Movie, 29 Oct, on his PHASE 2 E2, with the picture redrawn: "it should
    // look like the lower wall extends up until it hits the soffit / fascia"
    // -- one wall, its own finish, no band and no line at the plate (a band
    // painted over it once took the wall's corner line with it). A wall
    // running along such an eave,
    // inside it by no more than its overhang and a foot, climbs to the
    // soffit -- the lift where the eave is level, and where it comes down on
    // a plain neighbour's plane toward a corner, that lower height (the roof
    // read at the eave line straight out from the wall).
    const heelTopAt = (pt, plateTop, wallDirIn, wall) => {
      let top = plateTop;
      if (!facesByRoof || !wallDirIn) return top;
      // A WALL SEEN END ON is painted as a cap across its thickness, so the
      // cap's direction is square to the wall's. The wall runs along the
      // eave, not the cap (jb, 28 Nov 2026: the 2 ft stucco columns either
      // side of a front gable stopped short of a raised soffit).
      const wallDir = wall && wall.endCapOf != null ? { x: -wallDirIn.z, z: wallDirIn.x } : wallDirIn;
      facesByRoof.forEach((roofFaces, roof) => {
        const pts = roof.points || [];
        const raise = Math.max(0, roofHeelShiftFt(roof));
        if (!Array.isArray(roof.edgeHeelIn) && !(raise > 0)) return;
        const base = roofBaseElev(roof, stack, env);
        if (Math.abs(base - plateTop) > 0.6) return;
        pts.forEach((a, i) => {
          const kindHere = roof.edges?.[i];
          if (kindHere === 'gable' || kindHere === 'sloped' || kindHere === 'joint' || kindHere === 'flush') return;
          const lift = heelLiftAt(roof, i) + raise;
          if (!(lift > 0)) return;
          const b = pts[(i + 1) % pts.length];
          const gx = b.x - a.x, gz = b.z - a.z;
          const gLen = Math.hypot(gx, gz) || 1;
          if (Math.abs(wallDir.x * gz - wallDir.z * gx) / gLen > 0.2) return;
          const along = ((pt.x - a.x) * gx + (pt.z - a.z) * gz) / gLen;
          const off = Math.abs((pt.x - a.x) * gz - (pt.z - a.z) * gx) / gLen;
          const over = Array.isArray(roof.edgeOverhang) ? Number(roof.edgeOverhang[i]) : NaN;
          const reach = (Number.isFinite(over) ? over : Number(roof.overhang) || 0) + 1;
          if (along < 0 || along > gLen || off > reach) return;
          const eavePt = { x: a.x + gx / gLen * along, z: a.z + gz / gLen * along };
          const inward = { x: pt.x - eavePt.x, z: pt.z - eavePt.z };
          const il = Math.hypot(inward.x, inward.z) || 1;
          const rise = sectionRoofHeightAt(
            { x: eavePt.x + inward.x / il * 0.02, z: eavePt.z + inward.z / il * 0.02 }, roof, roofFaces);
          if (rise == null) return;
          top = Math.max(top, base + Math.min(lift, rise + raise));
        });
      });
      return top;
    };
    // ── THE TOP OF THE HEEL BAND (jb, 28 Nov 2026) ─────────────────────
    //
    // "allow the user to select the band between the top of ceiling and
    // bottom of soffit ... and for gable split it to 2 surface, a ractangle
    // at the bottom and then the triangle". An eave wall under a raised heel
    // climbs to its soffit (heelTopAt), so its whole climb is the band. A
    // gable wall's band is the rectangle the same height as the eave walls
    // round the corner: the plate plus the roof's RAISE HEEL. With no raise
    // there is no band, and this answers the plate.
    const heelBandTopOf = (plateTop, head) => {
      if (!facesByRoof || !(head > plateTop + 0.01)) return plateTop;
      let whole = 0, most = 0;
      facesByRoof.forEach((roofFaces, roof) => {
        const base = roofBaseElev(roof, stack, env);
        if (Math.abs(base - plateTop) > 0.6) return;
        const raise = Math.max(0, roofHeelShiftFt(roof));
        const n = (roof.points || []).length;
        let edge = 0;
        for (let i = 0; i < n; i += 1) edge = Math.max(edge, heelLiftAt(roof, i));
        whole = Math.max(whole, raise);
        most = Math.max(most, raise + edge);
      });
      if (!(most > 0.01)) return plateTop;
      if (head <= plateTop + most + 0.02) return head;
      return whole > 0.01 ? Math.min(head, plateTop + whole) : plateTop;
    };
    const GABLE_BROUGHT_OUT_FT = 6;   // geometry-2d's ROOF_GABLE_JOG_FT
    const gableTopAt = (pt, plateTop, wallDir, wall) => {
      let top = plateTop;
      if (!facesByRoof) return top;
      if (carriesStoreyAbove(pt, plateTop, wall, wallDir)) return top;
      top = heelTopAt(pt, plateTop, wallDir, wall);
      const jog = jogGableTopAt(pt, plateTop, wallDir);
      const jogFront = jog ? new Set([String(jog.skip)]) : null;
      if (jog) top = Math.max(top, jog.top);
      facesByRoof.forEach((roofFaces, roof) => {
        const base = roofBaseElev(roof, stack, env);
        if (Math.abs(base - plateTop) > 0.6) return;   // bears on another storey
        const reachOut = (Number(roof.overhang) || 0) + 1;
        const pts = roof.points || [];
        // A GABLE BROUGHT OUT PAST ITS WALL (jb, 15 Nov 2026): the small
        // gable over the part in front, its gable edge dragged two feet past
        // the wall with the roof's overhang still 0. Read off the overhang
        // alone, the wall under it never climbed, and its plate line drew
        // straight across the bottom of the gable ("making gable a triangle
        // shape bottom line on triangle"). A wall standing INSIDE the roof
        // reaches as far as a step is roofed straight (6 ft); outside it,
        // the overhang and a foot, as before.
        const inside = pointInPolygon(pt, pts);
        const nearGable = pts.some((a, i) => {
          if (!gableWallOf(roof, i)) return false;
          const b = pts[(i + 1) % pts.length];
          const reach = inside ? Math.max(reachOut, GABLE_BROUGHT_OUT_FT) : reachOut;
          const gx = b.x - a.x, gz = b.z - a.z;
          const gLen = Math.hypot(gx, gz) || 1;
          if (wallDir) {
            const cross = Math.abs(wallDir.x * gz - wallDir.z * gx) / gLen;
            if (cross > 0.2) return false;
            // Along the rake: how far past its ends the point lies, and how
            // far off its line.
            const along = ((pt.x - a.x) * gx + (pt.z - a.z) * gz) / gLen;
            const off = Math.abs((pt.x - a.x) * gz - (pt.z - a.z) * gx) / gLen;
            return along >= -reach && along <= gLen + reach && off <= reach;
          }
          return distToSegment(pt, a, b) <= reach;
        });
        if (!nearGable) return;
        // NOT OFF A JOINT IT ONLY TOUCHES (jb, 15 Nov 2026): the hipped
        // end's stepped-back wall ends where the small gable's valley comes
        // down, and read there it climbed to the small piece's surface -- a
        // sliver of wall up into its rake once the hip's tail was cut away.
        // A point on such a JOINT is the roof next door's business. Only a
        // valley no roof EDGE runs along (edgeKindOf reads it as a gable):
        // the hip meets it across its face. A joint between busted pieces is
        // shared edge to edge, and a gable wall's peak stands on it.
        if (pts.some((a, i) => roof.edges?.[i] === 'joint' && edgeKindOf(roof, i) !== 'joint'
          && distToSegment(pt, a, pts[(i + 1) % pts.length]) < 0.05)) return;
        const rise = sectionRoofHeightAt(pt, roof, roofFaces);
        if (rise == null) return;
        if (jogFront && jogFront.has(String(roof.id))) return;   // the small gable carries this wall
        // ON THE RAISED ROOF (jb, 29 Nov 2026: "the missing gable when i
        // raise heel"): RAISE HEEL lifts every plane, so the gable wall reads
        // the rake where it now is. Read off the plate alone, the triangle
        // stayed where the roof had been, a strip of nothing between it and
        // the raised rake.
        top = Math.max(top, base + roofHeelShiftFt(roof) + rise);   // wall stops under the fascia
      });
      return top;
    };
    // ── THE WALL UNDER THE SMALL OF TWO GABLES (jb, 15 Nov 2026) ──────────
    //
    // "front has the line that extends up from lower roof to upper roof which
    // should be just white". A stepped end split into two gables (geometry-2d
    // gableJogPieces) leaves the small piece over the eave ring's part that
    // sticks out -- in plan, in front of the wall that sticks out, which
    // stands under the big roof's gable overhang. Read as before, that wall
    // climbed to the big rake and its step corner drew a line up the big
    // gable's face. It is the small gable's wall: it stops under the small
    // rake, read along the small piece's ridge-wise line (a gable piece's
    // rise holds all the way along the normal to its gable edge). Only the
    // wall a gable overhang off the small gable counts; the stepped-back wall,
    // a step further in, stays the big roof's.
    const ROOF_JOG_PIECE_FT = 6;   // geometry-2d's ROOF_GABLE_JOG_FT
    const distToLine = (p, a, b) => {
      const dx = b.x - a.x, dz = b.z - a.z;
      return Math.abs((p.x - a.x) * dz - (p.z - a.z) * dx) / (Math.hypot(dx, dz) || 1);
    };
    const jogGableTopAt = (pt, plateTop, wallDir) => {
      if (!facesByRoof || !wallDir) return null;
      let best = null, skip = null;
      facesByRoof.forEach((roofFaces, roof) => {
        const pts = roof.points || [];
        if (!roof.jogOf && !(roof.edges || []).includes('joint')) return;
        const base = roofBaseElev(roof, stack, env);
        if (Math.abs(base - plateTop) > 0.6) return;
        pts.forEach((a, i) => {
          if (edgeKindOf(roof, i) !== 'gable') return;
          const b = pts[(i + 1) % pts.length];
          const gx = b.x - a.x, gz = b.z - a.z;
          const gLen = Math.hypot(gx, gz) || 1;
          if (Math.abs(wallDir.x * gz - wallDir.z * gx) / gLen > 0.2) return;
          const along = ((pt.x - a.x) * gx + (pt.z - a.z) * gz) / gLen;
          if (along < -SAME_POINT_FT || along > gLen + SAME_POINT_FT) return;
          // Inward normal and the piece's depth from its gable edge.
          let nx = -gz / gLen, nz = gx / gLen;
          const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
          const cz = pts.reduce((s, p) => s + p.z, 0) / pts.length;
          if ((cx - a.x) * nx + (cz - a.z) * nz < 0) { nx = -nx; nz = -nz; }
          // The step: the JOINT parallel to the gable nearest it, where the
          // big roof's gable runs. (Behind it the piece may run on back over
          // the jog-out to the big gable's wall -- geometry-2d's tuck.)
          const offOf = p => (p.x - a.x) * nx + (p.z - a.z) * nz;
          let step = null, stepEdge = null;
          pts.forEach((c, k) => {
            if (roof.edges?.[k] !== 'joint') return;
            const d = pts[(k + 1) % pts.length];
            if (Math.abs((d.x - c.x) * gz - (d.z - c.z) * gx) / gLen > 0.05 * Math.hypot(d.x - c.x, d.z - c.z)) return;
            const o = offOf(c);
            if (o > 0.05 && o <= ROOF_JOG_PIECE_FT + SAME_POINT_FT && (step == null || o < step)) { step = o; stepEdge = [c, d]; }
          });
          if (step == null) return;
          // The partner: the big roof named, or -- a file written before the
          // name was kept -- the roof whose gable runs along that JOINT.
          let partner = roof.jogOf != null ? String(roof.jogOf) : null;
          if (partner == null) {
            facesByRoof.forEach((_, other) => {
              if (other === roof || partner != null) return;
              const op = other.points || [];
              if (op.some((e, k) => edgeKindOf(other, k) === 'gable'
                && stepEdge.every(p => distToLine(p, e, op[(k + 1) % op.length]) < 0.05))) partner = String(other.id);
            });
            if (partner == null) return;
          }
          const over = Array.isArray(roof.edgeOverhang) && Number.isFinite(Number(roof.edgeOverhang[i]))
            ? Number(roof.edgeOverhang[i]) : (Number(roof.overhang) || 0);
          // THE BIG ROOF'S OWN GABLE WALL STAYS THE BIG ROOF'S (jb, 30 Nov
          // 2026, E1 of TIMBERHOUSE: the porch's gable END pulled out to a
          // 2'-0" overhang, and a line leaned up the main gable from the
          // porch's eave corner to the main rake). The small gable's wall
          // stands `over` in from its gable edge; the big gable's wall
          // stands at the JOINT plus the big roof's own overhang there. A
          // wall belongs to whichever of the two it is nearer. Halfway was
          // `over + step / 2`, which is only that when the two overhangs
          // match: with the big gable flush on the joint and the porch's
          // overhang grown, the big gable's own wall fell inside the window
          // and its corner stopped at the porch's eave.
          //
          // AND THE BIG GABLE MAY STAND OFF THE JOINT (jb, 30 Nov 2026, E1 of
          // TIMBER: the main gable's END given 6" of overhang, its edge now
          // half a foot out past the porch's JOINT, and a line leaned up the
          // main gable from the porch's eave corner to the main rake again).
          // Matched only ON the joint line, that gable was missed, the window
          // fell back to the porch's 2'-0" and reached the main front wall's
          // end at the joint. The big gable's wall is where its own edge
          // stands plus its overhang there, read off whichever of its gables
          // runs parallel nearest the joint.
          let bigWall = step + over;
          let bestGap = Infinity;
          const big = [...facesByRoof.keys()].find(other => String(other.id) === partner);
          const bp = big?.points || [];
          bp.forEach((e, k) => {
            if (edgeKindOf(big, k) !== 'gable') return;
            const f = bp[(k + 1) % bp.length];
            const eLen = Math.hypot(f.x - e.x, f.z - e.z);
            if (!(eLen > SAME_POINT_FT) || Math.abs((f.x - e.x) * gz - (f.z - e.z) * gx) / gLen > 0.05 * eLen) return;
            const gap = Math.abs(offOf(e) - step);
            if (gap > ROOF_JOG_PIECE_FT || gap >= bestGap) return;
            const v = Array.isArray(big.edgeOverhang) ? Number(big.edgeOverhang[k]) : NaN;
            bestGap = gap;
            bigWall = offOf(e) + (Number.isFinite(v) ? v : (Number(big.overhang) || 0));
          });
          const reach = Math.min(step / 2, (bigWall - over) / 2);
          const off = offOf(pt);
          if (off < step - SAME_POINT_FT || off > over + reach + SAME_POINT_FT || off < over - step / 2 - SAME_POINT_FT) return;
          const q = { x: a.x + gx / gLen * along + nx * step / 2, z: a.z + gz / gLen * along + nz * step / 2 };
          const rise = sectionRoofHeightAt(pt, roof, roofFaces) ?? sectionRoofHeightAt(q, roof, roofFaces);
          if (rise == null) return;
          const at = base + roofHeelShiftFt(roof) + rise;   // on the raised roof
          if (best == null || at > best) { best = at; skip = partner; }
        });
      });
      return best == null ? null : { top: best, skip };
    };
    // A wall standing BEHIND a nearer roof is not visible through it. Walls
    // hide each other by the painter's algorithm — far first, each filled
    // opaque before it is stroked — and `faceHidden` skips the ones a nearer
    // wall swallows whole. Roofs never joined that: the roof passes stroke
    // edges onto the paper and fill nothing, so no wall has ever been hidden
    // by one. A far wing's gable-end wall therefore climbed its triangle
    // straight through a nearer wing's roof, which is the see-through this
    // board was raised for.
    //
    // Along the sightline a roof sheet covers a BAND of the elevation it
    // projects onto: from the lowest surface the ray crosses, less the
    // fascia hanging off that edge, up to the highest. The band, not a bare
    // height comparison, is the test — a gable's OWN roof stands nearer than
    // its wall and higher than its plate, yet sits on that wall rather than
    // in front of it. `gableTopAt` returns `base + rise` and the band's floor
    // works out to the same `base + rise` for that roof, so a wall is never
    // clipped by the roof it carries; EPS covers the float noise between two
    // spellings of one number.
    //
    // Only surfaces STRICTLY NEARER than the wall may hide it, so the ray runs
    // from the wall toward the viewer, the way `hidden()` does — but EXACTLY,
    // by clipping the real face polygons against it the way the section
    // painter does, not by marching stations. `roofFaceRise` is linear across
    // a face, so a piece's two ends bracket every height along it and the
    // band is read straight off the breakpoints. A sampled march put the
    // band's floor wherever a station happened to land — up to half a foot
    // above the eave it was meant to find, leaving a sliver of wall top
    // standing above a roof that covers it.
    // Each roof is banded ON ITS OWN. Merged, a low detached-garage roof and
    // the house roof behind it would read as one mass filling everything
    // between them, and a wall top standing in the clear air between the two
    // would be hidden by neither of them.
    const ROOF_COVER_EPS = 0.02;
    // A wall only hides what stands behind it: an eave overhanging toward the
    // viewer clears its own wall by the overhang, and a rake clears its gable
    // wall the same way, so the margin only has to beat float noise.
    const WALL_COVER_EPS = 0.05;
    // A roof edge landing exactly on a wall's END is at the corner, not behind
    // it: the flush cut where a garage roof dies into the house, and the ridge
    // starting off that wall, both sit on that line and stay drawn.
    const WALL_EDGE_EPS = 0.05;
    // The standard board, where no one roof owns the measure: a run's
    // shortest drawable length and a dormer's rake board.
    const fasciaFt = ROOF_FASCIA_IN / 12;
    // `who`, when handed an object, is told which roof's band did the
    // clipping (`who.roof`), so a wall top can see where it passes from
    // under one nearer roof to under another (faceGeoms' stations).
    const roofClippedTop = (pt, depth, top, who = null) => {
      if (!facesByRoof || !facesByRoof.size) return top;
      const span = dHi - depth;
      if (span < 0.1) return top;
      const far = { x: pt.x + dir.x * span, z: pt.z + dir.z * span };
      let clipped = top;
      facesByRoof.forEach((roofFaces, roof) => {
        const base = roofEaveElev(roof, stack, env);
        let lo = Infinity, hi = -Infinity;
        geo().roofProfile(roof, roofFaces, pt, far, dir).forEach(p => {
          const elev = base + p.rise;
          if (elev > hi) hi = elev;
          if (elev < lo) lo = elev;
        });
        if (hi === -Infinity) return;   // the ray misses this roof entirely
        lo -= roofFasciaFt(roof);
        if (top > lo + ROOF_COVER_EPS && top <= hi + ROOF_COVER_EPS && lo < clipped) {
          clipped = lo;
          if (who) who.roof = roof;
        }
      });
      return clipped;
    };
    // ── AND THE SAME QUESTION AT THE OTHER END OF THE WALL ────────────────
    //
    // Movie, 26 Sep, on a 2 STOREY + GARAGE: "found another very small problem
    // where the garage connects to the house again at the gable ... a grey
    // line goes down (that shouldn't show) ... the grey line covers the black
    // line (black ext house wall line should show)".
    //
    // IT IS ONE LINE HALF PAINTED OVER. Read off the canvas in DAY mode at the
    // house's front-right corner, twoStorey-garage E4, one pixel column:
    //
    //     e 13.05 .. 11.00   x621 = 29     the corner, in ink
    //     e 10.83 ..  9.30   x621 = 199    the same stroke, a ghost of it
    //     e  9.21 ..  8.70   x621 = 255    and then nothing at all
    //
    // 29 is the ink and 255 the paper, so 199 is a 1px stroke with most of it
    // painted back out. THE FILLS ALREADY HIDE WHAT IS BEHIND THEM -- the tie
    // roof's sheet is keyed on its nearest corner and goes down after the
    // house's wall, which is right -- but a stroke sitting ON the fill's own
    // edge is covered by whatever fraction of that pixel the fill claims. Half
    // a line is the one answer that is never correct: the corner is either in
    // front of the sheet, in which case it is ink, or behind it, in which case
    // it is nothing.
    //
    // BEHIND IT. The tie's piece runs x 16..22 by z 17..20 (premade-plans's
    // garageTieRoofLoop) and the house's right wall IS x = 16, so every inch
    // of that sheet stands between the viewer and this corner. The line Movie
    // wants back above it is the same stroke, where no sheet covers it.
    //
    // SO THIS IS roofClippedTop's OTHER END: that one drops a wall's TOP to
    // the floor of a band that swallows it, and this one lifts a wall's END
    // VERTICAL off its floor to the CEILING of a band that covers the foot.
    // Same ray, same bands, same fascia allowance -- the two tests differ only
    // in which end of the wall is asked about.
    const roofClippedFoot = (pt, depth, floor, top) => {
      if (!facesByRoof || !facesByRoof.size) return floor;
      const span = dHi - depth;
      if (span < 0.1) return floor;
      const far = { x: pt.x + dir.x * span, z: pt.z + dir.z * span };
      let lifted = floor;
      facesByRoof.forEach((roofFaces, roof) => {
        const base = roofEaveElev(roof, stack, env);
        let lo = Infinity, hi = -Infinity;
        geo().roofProfile(roof, roofFaces, pt, far, dir).forEach(p => {
          const elev = base + p.rise;
          if (elev > hi) hi = elev;
          if (elev < lo) lo = elev;
        });
        if (hi === -Infinity) return;   // the ray misses this roof entirely
        lo -= roofFasciaFt(roof);
        if (floor >= lo - ROOF_COVER_EPS && floor < hi - ROOF_COVER_EPS) {
          lifted = Math.max(lifted, hi);
        }
      });
      // NEVER PAST THE TOP: a wall covered to its head draws no vertical at
      // all, and a foot above its own head would draw one upside down.
      return Math.min(lifted, top);
    };
    // HOW FAR ABOVE ITS STOREY'S FLOOR A WALL STARTS: only a wall hung under
    // a roof pushed out over the storey below (`hoodOf`) says, and it starts
    // on that storey's ceiling. Every other wall stands on its floor.
    const hungBy = wall => (wall.hoodOf ? Math.max(0, Number(wall.baseHeight) || 0) : 0);
    // ── A GARAGE'S SECOND STOREY STANDS ON ITS OWN FLOOR ─────────────────
    //
    // Movie, 14 Oct, over the four elevations of a 2 storey detached garage:
    // "i think the 2 storey garage windows are showing up on the lower floor
    // not up high where they should be". They were, on all four, and the
    // room's own walls with them: EVERY wall of a garage took the garage's
    // BEARING as its floor, whichever storey it stood on, so the room over
    // the bay drew its windows 2'-10" off the slab.
    //
    // THE BEARING IS A FACT ABOUT THE GROUND STOREY ONLY. It is here because
    // a garage slab sits BELOW the house's main floor (garageSillDropFt), so
    // the bay's walls cannot be stood on the storey the drawing files them
    // on. Nothing of that applies a storey up: the room over the bay is
    // framed on a deck, and the level stack already says where that deck is
    // -- 9'-9 1/8" on his garage, the line the elevation was drawing all
    // along with the windows a storey below it.
    //
    // WHICH STOREY IS THE GROUND ONE IS READ OFF THE DRAWING, not typed: the
    // lowest floor the garage has walls on. A single-storey garage is that
    // storey and draws exactly as before, which is most of the fixtures.
    //
    // BY BODY, NOT BY IDENTITY. A garage reaching two storeys is filed once
    // per storey and comes back as a different outline object for each --
    // the trap `sameGarageBody` exists for, and the one that would have made
    // every storey its own ground.
    const garageGround = [];
    faces.forEach(face => {
      if (!face.garage) return;
      const at = garageGround.find(g => sameGarageBody(g.garage, face.garage));
      if (!at) garageGround.push({ garage: face.garage, floorTop: face.level.floorTop });
      else if (face.level.floorTop < at.floorTop) at.floorTop = face.level.floorTop;
    });
    const bearsOnGarage = face => {
      const at = garageGround.find(g => sameGarageBody(g.garage, face.garage));
      return !at || face.level.floorTop <= at.floorTop + SAME_POINT_FT;
    };
    // ── THE PEAK IS A STATION ─────────────────────────────────────────
    //
    // jb, 14 Nov 2026, E2 and E4 of a gabled 2 storey: "right at the top
    // under the peak fascia the wall doesn't get high enough you can see a
    // little triangle on front and back". A wall's top is sampled every half
    // foot and joined station to station, and the ridge falls between two
    // stations as often as not -- 9.75 ft across a 19.5 ft house sits between
    // 9.5 and 10.0 -- so the top ran FLAT across the peak a sixth of a foot
    // under it, and the rake's underside showed a triangle of sky over it.
    //
    // Where the top bends between two stations (its middle stands off the
    // chord), the lines through the stations on either side are run on to
    // where they cross, and that point becomes a station, read off the roof
    // itself. Only a bend the roof confirms is kept: a crossing outside the
    // gap, or a sample there that misses the two lines, leaves the top as it
    // was -- so the plumb steps where a nearer roof swallows the top (two
    // stations a hair apart) are never touched.
    const PEAK_GAP_MIN = 0.1, PEAK_EPS = SAME_POINT_FT;
    const peakStations = (tops, topAtU) => {
      if (tops.length < 4) return tops;
      const out = [tops[0]];
      for (let i = 1; i < tops.length; i++) {
        const p0 = tops[i - 2], a = tops[i - 1], b = tops[i], p3 = tops[i + 1];
        if (p0 && p3 && b.u - a.u >= PEAK_GAP_MIN
          && a.u - p0.u >= PEAK_GAP_MIN && p3.u - b.u >= PEAK_GAP_MIN) {
          const mid = (a.u + b.u) / 2;
          if (Math.abs(topAtU(mid) - (a.top + b.top) / 2) > PEAK_EPS) {
            const k1 = (a.top - p0.top) / (a.u - p0.u), k2 = (p3.top - b.top) / (p3.u - b.u);
            if (Math.abs(k1 - k2) > SAME_POINT_FT) {
              const u = (b.top - a.top + k1 * a.u - k2 * b.u) / (k1 - k2);
              if (u > a.u + 1e-4 && u < b.u - 1e-4) {
                const line = a.top + k1 * (u - a.u);
                const top = topAtU(u);
                if (Math.abs(top - line) <= PEAK_EPS) out.push({ u, top });
              }
            }
          }
        }
        out.push(b);
      }
      return out;
    };
    // A TOP READ STATION BY STATION, stepped plumb where the band that clips
    // it changes -- see the notes inside. `probe(u)` answers { top,
    // clipped, by }. Shared by the wall faces and the gable infills.
    const steppedTops = (lo, hi, samples, sampleTop, { liftAll = false } = {}) => {
      const tops = [];
      let prev = null;
      for (let s = 0; s <= samples; s++) {
        const u = lo + (hi - lo) * s / samples;
        const here = sampleTop(u);
        // WHERE A ROOF IN FRONT STARTS OR STOPS SWALLOWING THE TOP, the top
        // STEPS there. Joined sample to sample it drew a slanted line a
        // whole sample long across the wall (Movie's corner-garage E4), so
        // the step is found by halving and drawn plumb.
        //
        // AND WHERE IT PASSES FROM UNDER ONE ROOF'S BAND TO UNDER ANOTHER'S
        // (jb, 26 Nov 2026, E1 of TIMBERHOUSE: a small front gable with an
        // 18" board whose peak sits on the big gable's rake). Both stations
        // were clipped, one to the small roof's board, one to the big one's,
        // so no step was looked for and the top ran a slanted chord across
        // the gap -- a short tick showing between the big rake's foot and
        // the small gable's board. Same halving, keyed on which roof clips.
        // AND WHERE A WALL ABOVE STOPS CARRYING IT (jb, 7 Dec 2026): out
        // past the 2nd floor's corner the wall climbs under a low roof, and
        // the climb starts plumb at the corner, not a sample further on.
        if (prev && (prev.clipped !== here.clipped || prev.by !== here.by || !!prev.carried !== !!here.carried)) {
          const side = probe => probe.clipped === prev.clipped && probe.by === prev.by && !!probe.carried === !!prev.carried;
          let a = prev.u, b = u;
          for (let k = 0; k < 14; k++) {
            const m = (a + b) / 2;
            if (side(sampleTop(m))) a = m; else b = m;
          }
          tops.push({ u: a, top: sampleTop(a).top });
          // From one roof's band to another's, the plumb between them is
          // the nearer band's edge, which that band draws itself: the
          // outline lifts its pen there (`jump`), the fill does not. A gable
          // infill lifts it at every step (`liftAll`): it is the triangle
          // under a rake, and where a nearer roof's board starts or stops
          // swallowing it the board draws the edge -- inked, the plumb stood
          // a hair (the cover slack) proud of the small gable's rake, a nub
          // on jb's TIMBERHOUSE E1 where the two gables meet.
          const jump = liftAll || (prev.clipped && here.clipped && prev.by !== here.by);
          tops.push(jump ? { u: b, top: sampleTop(b).top, jump: true } : { u: b, top: sampleTop(b).top });
        }
        tops.push({ u, top: here.top });
        prev = { u, clipped: here.clipped, by: here.by, carried: here.carried };
      }
      return tops;
    };
    // Finish seams found this pass ({ u, depth, lo, hi }): both walls at a
    // joint find the same seam, and it is drawn once. seamsOf holds each
    // face's to draw, in the painter's sort a hair in front of that face
    // (the nearer of the two at the joint), so the neighbour's own fill,
    // painted after the face that found the seam, does not cover it.
    const seamsDrawn = [];
    const seamsOf = new Map();
    const faceGeoms = faces.map(face => {
      const { wall, u1, u2, level } = face;
      const loU = Math.max(Math.min(u1, u2), uMin);
      const hiU = Math.min(Math.max(u1, u2), uMax);
      const floor = face.garage && bearsOnGarage(face)
        ? garageBase(face.garage) : level.floorTop + hungBy(wall);
      const worldAt = u => {
        const t = (u - u1) / (u2 - u1);
        return {
          x: wall.start.x + (wall.end.x - wall.start.x) * t,
          z: wall.start.z + (wall.end.z - wall.start.z) * t,
        };
      };
      const wallLen = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z) || 1;
      const wallDir = {
        x: (wall.end.x - wall.start.x) / wallLen,
        z: (wall.end.z - wall.start.z) / wallLen,
      };
      // HALF A FOOT A STATION, up to 256 of them. The cap was 64, which is
      // half-foot stations on a wall up to 32 ft and coarser past that; the
      // harness's "level or plumb" rule reads a wall's sloping top as at
      // most a foot a piece, and Movie's 65 ft gable end (proto/repro-movie-
      // clipped-gable.draft) came out in 1.02 ft pieces. Four times the
      // stations on the longest walls only; a short wall is unchanged.
      const samples = Math.min(256, Math.max(2, Math.ceil((hiU - loU) / 0.5)));
      // Dropped to the floor of a nearer roof's band when that band swallows
      // the wall's top. What is left below still meets the nearer WALLS, and
      // the painter's opaque fill goes on covering that the way it always has.
      // Never below the face's own floor: a band floor under this storey
      // would turn the face inside out rather than hide it.
      const sampleTop = u => {
        const at = worldAt(u);
        // A WALL SEEN END ON IS ONE WALL'S END, under one soffit, so its
        // whole top climbs as far as either end does -- as its corner ink
        // already did (cornerTopAt). jb, 14 Dec 2026, TIMBER E1: the 1 ft
        // stucco column left of the bay stood a hair past heelTopAt's reach,
        // so only its outer corner climbed and the rest stopped at the
        // plate, a leaning stub under the rake: "make it symetrical like the
        // other side".
        // Only the heel's lift is shared (read both ways, as cornerTopAt's
        // liftAt does); a rake's climb stays each station's own, or the
        // right column's top, which follows the rake down, would stand up
        // square above it.
        const capLift = p => Math.max(heelTopAt(p, level.wallTop, wallDir, wall),
          heelTopAt(p, level.wallTop, { x: -wallDir.z, z: wallDir.x }, null));
        const own = gableTopAt(at, level.wallTop, wallDir, wall);
        const raw = wall.endCapOf != null && !carriesStoreyAbove(at, level.wallTop, wall, wallDir)
          ? Math.max(own, capLift(worldAt(loU)), capLift(worldAt(hiU)))
          : own;
        const who = { roof: null };
        const top = Math.max(floor, roofClippedTop(at, face.depth, raw, who));
        const clipped = top < raw - SAME_POINT_FT;
        return { top, clipped, by: clipped ? who.roof : null, carried: carriesStoreyAbove(at, level.wallTop, wall, wallDir) };
      };
      const tops = steppedTops(loU, hiU, samples, sampleTop);
      return { face, loU, hiU, floor, worldAt, wallDir, tops: peakStations(tops, u => sampleTop(u).top) };
    });
    // A face standing entirely behind a nearer, taller face paints nothing
    // visible; skipping it keeps the shared corner verticals single-stroked.
    // A GABLE PIECE HIDES ONLY UP TO ITS OWN TOP (jb, 18 Dec 2026, TIMBER E1:
    // the front stucco column "not showing" above the porch roof). A porch
    // roof's little gable standing in front of a column is a face of the
    // upper storey, whose plate is 19'-5", but the piece itself stops under
    // its rake (8'-6" there): asked with its storey's plate, it hid the
    // column's whole upper piece. The same mistake carriesOn had on the side
    // views (neighbourTopAt).
    const piecesTopAt = (g, u) => {
      const t = g.tops;
      if (!t || !t.length) return -Infinity;
      const lo = Math.min(t[0].u, t[t.length - 1].u), hi = Math.max(t[0].u, t[t.length - 1].u);
      if (u < lo - 0.05 || u > hi + 0.05) return -Infinity;
      let best = -Infinity;
      for (let i = 0; i < t.length; i += 1) {
        const a = t[i], b = t[i + 1] || t[i];
        const p = Math.min(a.u, b.u), q = Math.max(a.u, b.u);
        if (u < p - 0.05 || u > q + 0.05) continue;
        const k = q - p > 1e-9 ? (Math.min(Math.max(u, p), q) - a.u) / (b.u - a.u) : 0;
        best = Math.max(best, a.top + (b.top - a.top) * (Number.isFinite(k) ? k : 0));
      }
      return best;
    };
    const faceHidden = geom => faceGeoms.some(other =>
      other !== geom && other.face.depth > geom.face.depth + SAME_POINT_FT
      && other.loU <= geom.loU + 0.05 && other.hiU >= geom.hiU - 0.05
      && other.floor <= geom.floor + SAME_POINT_FT
      && geom.tops.every(s => (other.face.gablePiece
        ? piecesTopAt(other, s.u)
        : gableTopAt(other.worldAt(s.u), other.face.level.wallTop, other.wallDir,
          other.face.wall)) >= s.top - SAME_POINT_FT));
    // ── THE REST OF A GABLE, WHERE NO WALL STANDS UNDER THE RAKE ──────────
    //
    // Movie, 23 Oct, E3 of the clipped gable, the triangle between the 45
    // wall's end and the eave corner marked in green: "the rest of the
    // 'exposed' gable area of roof i show should all be the exterior finish
    // ... but the roof is roof asphalt/fiberglass shingle showing through".
    //
    // His rake runs on past the 45 wall, over a porch, to the eave at the
    // corner. No wall stands under that stretch, so the painter drew nothing
    // there and the far hip's shingles came through from behind -- a sheet
    // that is in fact hidden, by the gable end a builder closes under every
    // rake: the triangle from the plate line up to the roof, framed and clad
    // in the wall's finish, standing on the porch ceiling. That triangle is
    // the rest of the gable wall, and it is drawn here as a face of its own.
    //
    // WHERE, EXACTLY. Each rake (a `gable` edge) that faces the viewer is
    // walked along its length at the walls' own station, and a station is
    // COVERED where some wall's painted top already reaches the roof there --
    // the walls' tops are the ones worked out above, roof clip and all, so
    // the test is the picture's and not a second reading of the geometry.
    // What is left uncovered, in runs, is the infill. A run no longer than
    // the overhang and a hair is the rake's own end past the wall's corner:
    // the eave's soffit triangle, not a gable, and it draws nothing -- which
    // is what keeps every ordinary gable end exactly as it was.
    //
    // IT WEARS THE WALL IT CONTINUES: the covered wall at the run's end (the
    // 45 wall here), else the nearest wall on the rake's storey. A wall of
    // its own with a fresh id, so no window of the donor's rides onto it and
    // no band of the donor's starts again at its foot; one base finish, as
    // a dormer's gable has.
    //
    // AND IT STANDS WHERE THE RAKE STANDS, for paint order: the rake is at
    // the roof's edge, nearer the viewer than anything under that roof, so
    // the infill covers the jog wall's top and the far sheet's hatch behind
    // it, and a nearer sheet still covers the infill.
    const topOfAt = (geom, u) => {
      const tops = geom.tops;
      if (u <= tops[0].u) return tops[0].top;
      for (let i = 1; i < tops.length; i++) {
        if (u > tops[i].u) continue;
        const lo = tops[i - 1], hi = tops[i];
        const t = (u - lo.u) / ((hi.u - lo.u) || 1);
        return lo.top + (hi.top - lo.top) * t;
      }
      return tops[tops.length - 1].top;
    };
    const GABLE_INFILL_EPS = 0.1;
    // The face of one gable wall piece standing from `bottom` (ft off MAIN
    // FL 0'-0") up under its rake: on the edge's wall line (the edge in by
    // its own overhang, the ring the ROOF plan band is drawn on), its finish
    // the nearest wall's, a hair in front of the wall behind it so a piece
    // flush with the wall below still paints over it.
    const gablePieceFace = (roof, roofFaces, i, out, base, storey, bottom, cap = false) => {
      const pts = roof.points || [];
      const n = pts.length;
      const overRaw = pts.map((_, k) => {
        const v = Array.isArray(roof.edgeOverhang) ? Number(roof.edgeOverhang[k]) : NaN;
        return Math.max(0, Number.isFinite(v) ? v : (Number(roof.overhang) || 0));
      });
      // An EAVE WALL/BEAM's line is its own set back (geometry-2d roofWallOvers).
      const overList = geo().roofWallOvers ? geo().roofWallOvers(roof, overRaw) : overRaw;
      const overOf = k => overList[((k % n) + n) % n];
      const ring = pts.some((_, k) => overOf(k) > 0)
        ? geo().offsetOutlineVariable(pts.map(p => ({ x: p.x, z: p.z })), pts.map((_, k) => -overOf(k)))
        : pts.map(p => ({ x: p.x, z: p.z }));
      let wa = ring[i], wb = ring[(i + 1) % n];
      // Beside an in-line piece set back to another depth: stand square on
      // its own line (geometry-2d roofEdgeWallLine), no slant to meet it.
      const own = geo().roofEdgeWallLine && geo().roofEdgeWallLine(pts.map(p => ({ x: p.x, z: p.z })), pts.map((_, k) => overOf(k)), i);
      const inLine = k => {
        const d = j => { const a = pts[((j % n) + n) % n], b = pts[(((j + 1) % n) + n) % n]; const l = Math.hypot(b.x - a.x, b.z - a.z); return l > 1e-9 ? { x: (b.x - a.x) / l, z: (b.z - a.z) / l } : null; };
        const me = d(i), o = d(k);
        return me && o && Math.abs(me.x * o.z - me.z * o.x) < 1e-6 && me.x * o.x + me.z * o.z > 0;
      };
      if (own && (inLine(i - 1) || inLine(i + 1))) { wa = own.a; wb = own.b; }
      if (!wa || !wb || ![wa.x, wa.z, wb.x, wb.z].every(Number.isFinite)) return null;
      // SEEN END ON (jb, 4 Dec 2026: "how come on the sides we don't see"):
      // the wall's near end, its thickness across, from its bottom up under
      // the roof -- a porch's EAVE WALL/BEAM hanging free shows on the side.
      if (cap) {
        const near = (wa.x * dir.x + wa.z * dir.z) >= (wb.x * dir.x + wb.z * dir.z) ? wa : wb;
        const t = geo().roofGableThickFt ? geo().roofGableThickFt(roof, i) : 5.5 / 12;
        // out is the wall's own outward; the wall runs in from its line.
        wa = { x: near.x, z: near.z };
        wb = { x: near.x - out.x * t, z: near.z - out.z * t };
        out = { x: dir.x, z: dir.z };
      }
      const ex = wb.x - wa.x, ez = wb.z - wa.z;
      const len = Math.hypot(ex, ez);
      if (len < 0.25) return null;
      const uOf = p => p.x * axis.x + p.z * axis.z;
      const ua = uOf(wa), ub = uOf(wb);
      if (Math.abs(ub - ua) < 0.1) return null;
      const u0 = Math.max(Math.min(ua, ub), uMin), u1 = Math.min(Math.max(ua, ub), uMax);
      if (u1 - u0 < 0.1) return null;
      const at = u => {
        const t = (u - ua) / (ub - ua);
        return { x: wa.x + ex * t - out.x * 0.01, z: wa.z + ez * t - out.z * 0.01 };
      };
      const mid = { x: (wa.x + wb.x) / 2, z: (wa.z + wb.z) / 2 };
      const depth = mid.x * dir.x + mid.z * dir.z + 0.02;
      const rakeAt = u => {
        const rise = sectionRoofHeightAt(at(u), roof, roofFaces);
        return rise == null ? base : base + roofHeelShiftFt(roof) + rise;
      };
      const steps = Math.max(2, Math.ceil((u1 - u0) / 0.5));
      const tops = steppedTops(u0, u1, steps, u => {
        const raw = rakeAt(u);
        const who = { roof: null };
        const top = Math.max(bottom, roofClippedTop(at(u), depth, raw, who));
        const clipped = top < raw - SAME_POINT_FT;
        return { top, clipped, by: clipped ? who.roof : null };
      }, { liftAll: true });
      if (!tops.some(t => t.top > bottom + 0.05)) return null;
      const donor = (faceGeoms.filter(g => !g.face.garage && !g.face.gableInfill)
        .sort((p, q) => Math.max(0, Math.max(p.loU, u0) - Math.min(p.hiU, u1)) - Math.max(0, Math.max(q.loU, u0) - Math.min(q.hiU, u1))
          || Math.abs(p.face.depth - depth) - Math.abs(q.face.depth - depth))[0] || {}).face;
      if (!donor) return null;
      const start = at(u0), end = at(u1);
      const wall = { ...donor.wall, id: `${donor.wall.id}:gable:${roof.id}:${i}`, gableOf: donor.wall.id,
        start: { x: start.x, y: 0, z: start.z }, end: { x: end.x, y: 0, z: end.z },
        hoodOf: null, gableInfill: true, gablePiece: true, finishSpecials: undefined };
      const face = { wall, u1: u0, u2: u1, depth, level: donor.level || storey.level, garage: null, gableInfill: true, gablePiece: true };
      return { face, loU: u0, hiU: u1, floor: bottom, worldAt: at, wallDir: { x: ex / len, z: ez / len }, tops };
    };
    const gableInfills = () => {
      const out = [];
      if (!facesByRoof) return out;
      const uOf = p => p.x * axis.x + p.z * axis.z;
      facesByRoof.forEach((roofFaces, roof) => {
        const base = roofBaseElev(roof, stack, env);
        const pts = roof.points || [];
        const edges = roof.edges || [];
        const overhang = Number(roof.overhang) || 0;
        // The storey this roof bears on, read off the walls that stop at
        // its plate; a roof over no wall of this drawing has no gable.
        const storey = faceGeoms.map(g => g.face)
          .find(f => !f.garage && Math.abs(f.level.wallTop - base) <= 0.6);
        if (!storey) return;
        pts.forEach((a, i) => {
          const eaveWall = !!(geo().roofEaveWallOn && geo().roofEaveWallOn(roof, i));
          if (!eaveWall && !gableWallOf(roof, i)) return;
          const b = pts[(i + 1) % pts.length];
          const ex = b.x - a.x, ez = b.z - a.z;
          const len = Math.hypot(ex, ez);
          if (len < 0.5) return;
          // Outward off the roof, and only a rake that faces the viewer.
          let nx = -ez / len, nz = ex / len;
          const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
          if (pointInPolygon({ x: mid.x + nx * 0.05, z: mid.z + nz * 0.05 }, pts)) { nx = -nx; nz = -nz; }
          const ownBottomNow = geo().roofGableBottomFt ? geo().roofGableBottomFt(roof, i) : null;
          if (Math.abs(nx * dir.x + nz * dir.z) < 0.3 && (eaveWall || ownBottomNow != null)) {
            const capFace = gablePieceFace(roof, roofFaces, i, { x: nx, z: nz }, base, storey, ownBottomNow != null ? ownBottomNow : base, true);
            if (capFace) out.push({ ...capFace, capOf: roof });
            return;
          }
          if (nx * dir.x + nz * dir.z < 0.3) return;
          // A GABLE WALL PIECE WITH ITS OWN BOTTOM (jb, 4 Dec 2026: "change
          // the 'bottom height' of the gable wall"): a face of its own, on
          // its wall line, from that height up under its rake, in front of
          // whatever wall stands behind it.
          const ownBottom = geo().roofGableBottomFt ? geo().roofGableBottomFt(roof, i) : null;
          // AN EAVE WALL/BEAM (jb, 4 Dec 2026): the same face, from its
          // bottom (else the plate) up under the eave.
          if (ownBottom != null || eaveWall) {
            const piece = gablePieceFace(roof, roofFaces, i, { x: nx, z: nz }, base, storey, ownBottom != null ? ownBottom : base);
            if (piece) out.push({ ...piece, pieceOf: roof });
            return;
          }
          const ua = uOf(a), ub = uOf(b);
          const lo = Math.max(Math.min(ua, ub), uMin), hi = Math.min(Math.max(ua, ub), uMax);
          if (hi - lo < 0.5) return;
          const at = u => {
            const t = (u - ua) / (ub - ua);
            // A hair inside the edge, so the surface answers rather than
            // the half-open parity rule at the boundary.
            return { x: a.x + ex * t - nx * 0.01, z: a.z + ez * t - nz * 0.01 };
          };
          const depth = mid.x * dir.x + mid.z * dir.z;
          // THE RAKE'S OWN HEIGHT for the covering test, and the clip by a
          // nearer sheet only on the runs that come out of it. roofClippedTop
          // clips every roof's faces against a ray, and asked at every
          // station of every rake it cost a section-budget test a quarter of
          // a millisecond on a 24-wall house; the runs are few (none at all
          // on an ordinary gable end) and the clip only ever lowers a top,
          // which the `base + 0.05` test below then throws away.
          const rakeAt = u => {
            const rise = sectionRoofHeightAt(at(u), roof, roofFaces);
            return rise == null ? base : base + roofHeelShiftFt(roof) + rise;   // on the raised roof
          };
          const topAt = u => Math.max(base, roofClippedTop(at(u), depth, rakeAt(u)));
          // COVERED UP TO THE BOARD'S FOOT. The rake board hangs `fascia`
          // under the roof's edge, and a gable wall stops under the board,
          // not at the roof's top -- so a wall reaching the foot closes the
          // gable. jb, 19 Nov 2026, E1 of his front gable (18" stucco board,
          // the gable 2 ft out past the wall, the 1FT WALL stubs run out to
          // the rake at both sides): "the underside of the roof gable also
          // isn't showing". Read against the roof's top, the gable wall
          // under the deep board never covered; with the stubs' ends at the
          // rake on both sides the run between them became an infill AT the
          // rake, flush with the board and in its finish, and the seam rule
          // took the board's underside line away the whole way up.
          const footDrop = roofFasciaFt(roof);
          // ONLY A WALL NEAR THE GABLE'S OWN WALL LINE COVERS IT -- in front
          // of it, or behind it by no more than half the roof's own depth,
          // so never the far end's gable (jb, 14 Dec 2026, TIMBER E1: "turned the gable on and this
          // happened"). The test read no depth, so the house's far gable
          // wall, standing taller 41 ft behind, "covered" the main front
          // gable: it was never drawn, and the back wall's shake gable
          // showed through above the bay roof.
          const ovI = Array.isArray(roof.edgeOverhang) ? Number(roof.edgeOverhang[i]) : NaN;
          const wallDepth = depth - (Number.isFinite(ovI) ? ovI : overhang);
          const depths = pts.map(p => p.x * dir.x + p.z * dir.z);
          const reach = Math.max(GABLE_SOFFIT_REACH_FT, (Math.max(...depths) - Math.min(...depths)) / 2);
          const nearEnough = g => !(Number.isFinite(g.face?.depth) && g.face.depth < wallDepth - reach);
          const coveredBy = u => {
            const h = rakeAt(u);
            return faceGeoms.find(g => u >= g.loU - SAME_POINT_FT && u <= g.hiU + SAME_POINT_FT
              && nearEnough(g) && topOfAt(g, u) >= h - footDrop - GABLE_INFILL_EPS) || null;
          };
          const samples = Math.min(256, Math.max(2, Math.ceil((hi - lo) / 0.5)));
          const station = s => lo + (hi - lo) * s / samples;
          const step = (hi - lo) / samples;
          let run = null;
          const runs = [];
          for (let s = 0; s <= samples; s++) {
            const u = station(s);
            const cover = coveredBy(u);
            if (!cover) {
              if (!run) run = { s0: s, s1: s, before: s ? coveredBy(station(s - 1)) : null };
              run.s1 = s;
            } else if (run) {
              run.after = cover;
              runs.push(run); run = null;
            }
          }
          if (run) runs.push(run);
          runs.forEach(r => {
            // Snapped onto the covering wall's own end, so the seam is one
            // line and not a station's worth apart.
            let u0 = station(r.s0), u1 = station(r.s1);
            if (r.before) u0 = r.before.loU <= u0 && r.before.hiU >= u0 - step - SAME_POINT_FT ? r.before.hiU : u0;
            if (r.after) u1 = r.after.hiU >= u1 && r.after.loU <= u1 + step + SAME_POINT_FT ? r.after.loU : u1;
            if (r.before && r.before.loU > u0) u0 = r.before.loU;   // the wall stands on the far side
            if (r.after && r.after.hiU < u1) u1 = r.after.hiU;
            if (u1 - u0 <= overhang + 0.75) return;
            const n = Math.max(2, Math.ceil((u1 - u0) / 0.5));
            const tops = steppedTops(u0, u1, n, u => {
              const raw = rakeAt(u);
              const who = { roof: null };
              const top = Math.max(base, roofClippedTop(at(u), depth, raw, who));
              const clipped = top < raw - SAME_POINT_FT;
              return { top, clipped, by: clipped ? who.roof : null };
            }, { liftAll: true });
            tops.splice(0, tops.length, ...peakStations(tops, topAt));
            if (!tops.some(t => t.top > base + 0.05)) return;
            // WHAT DRESSES IT (jb, 14 Dec 2026, TIMBER E1): a wall in the
            // gable's own plane that the run starts or ends against (the
            // gable runs on from it); else the wall standing under its wall
            // line; else, as before, whichever wall the run meets -- which
            // had the main front gable in a 1 ft stucco stub's finish.
            const uMid = (u0 + u1) / 2;
            const under = faceGeoms.filter(g => !g.face.garage && !g.face.gableInfill
              && g.loU <= uMid + SAME_POINT_FT && g.hiU >= uMid - SAME_POINT_FT
              && Number.isFinite(g.face.depth) && Math.abs(g.face.depth - wallDepth) <= 1.5
              && Math.abs((g.face.level?.wallTop ?? NaN) - base) <= 0.6)
              .sort((p, q) => Math.abs(p.face.depth - wallDepth) - Math.abs(q.face.depth - wallDepth))[0] || null;
            const samePlane = [r.before, r.after].find(g => g && Number.isFinite(g.face.depth)
              && Math.abs(g.face.depth - wallDepth) < 0.05) || null;
            const donorFace = samePlane || under || r.before || r.after;
            const donor = donorFace ? donorFace.face.wall
              : (faceGeoms.filter(g => !g.face.garage).sort((p, q) =>
                Math.min(Math.abs(p.loU - u0), Math.abs(p.hiU - u1))
                - Math.min(Math.abs(q.loU - u0), Math.abs(q.hiU - u1)))[0] || {}).face?.wall;
            if (!donor) return;
            // Lapped half an inch into the wall it runs on from, so the two
            // fills close with no seam stroke (see sideSeamTop's twin).
            if (samePlane) {
              const LAP = 1 / 24;
              if (samePlane === r.before) { u0 -= LAP; tops[0] = { ...tops[0], u: u0 }; } else { u1 += LAP; tops[tops.length - 1] = { ...tops[tops.length - 1], u: u1 }; }
            }
            const start = at(u0), end = at(u1);
            // THE DONOR'S BANDS COME WITH IT (jb, 26 Nov 2026): the gable is
            // that wall carried up, so vinyl laid as a band on the wall runs
            // up the triangle too (carriedBands) instead of stopping at the
            // plate under a plain gable. `gableOf` names the wall a click on
            // the triangle picks.
            const wall = { ...donor, id: `${donor.id}:gable:${roof.id}:${i}`, gableOf: donor.id,
              start: { x: start.x, y: 0, z: start.z }, end: { x: end.x, y: 0, z: end.z },
              hoodOf: null, gableInfill: true };
            const level = donorFace ? donorFace.face.level : storey.level;
            // ON ITS OWN WALL LINE, not out at the roof's edge: a gable set
            // back stands behind the rake board, whose foot then still reads.
            const face = { wall, u1: u0, u2: u1, depth: Math.min(depth, wallDepth), level, garage: null, gableInfill: true };
            out.push({ face, loU: u0, hiU: u1, floor: base, worldAt: at,
              wallDir: { x: ex / len, z: ez / len }, tops });
          });
        });
      });
      // AN END SEEN ON THE CORNER OF A PIECE FACING THE VIEWER IS THAT
      // PIECE'S CORNER (jb, 5 Dec 2026, TIMBER porch E1 / E4: "the corners
      // aren't blending in the ELEVs now"). The beam's end on the side, or a
      // gable's end on the front, stands in the face of the piece it meets
      // at the corner, so with that piece hanging as low (or lower) it is
      // one box: no little box of its own inside it. It stays where it
      // hangs below the piece or stands with nothing in front to meet.
      return out.filter(g => !g.capOf || !out.some(p => p.pieceOf === g.capOf
        && p.loU <= g.loU + 0.05 && p.hiU >= g.hiU - 0.05
        && Math.abs(p.face.depth - g.face.depth) < 0.1
        && p.floor <= g.floor + 0.05));
    };
    gableInfills().forEach(g => faceGeoms.push(g));
    // ── PARAPETS (jb, 2 Jan 2027) ────────────────────────────────────────
    // Each the side of it the viewer sees, as a wall face: its outside from
    // the plate up, in front of the roof's edge board; its inside, past the
    // roof, where the near side has no parapet to hide it; or its end.
    // The finish is the wall's under it, carried on up.
    const parapetFaces = () => {
      const G = geo();
      const out = [];
      if (!facesByRoof || !G.roofParapets) return out;
      const uOf = p => p.x * axis.x + p.z * axis.z, dOf = p => p.x * dir.x + p.z * dir.z;
      const walls = faceGeoms.filter(g => !g.face.garage && !g.face.gableInfill);
      facesByRoof.forEach((_, roof) => G.roofParapets(roof).forEach(p => {
        const eave = roofEaveElev(roof, stack, env), base = roofBaseElev(roof, stack, env);
        const facing = p.out.x * dir.x + p.out.z * dir.z;
        let wa, wb, floor;
        if (facing > 0.3) { wa = p.a; wb = p.b; floor = Math.min(base, eave + p.low - roofFasciaFt(roof)); }
        else if (facing < -0.3) { wa = p.ia; wb = p.ib; floor = eave + p.low; }
        else {
          const nearA = dOf(p.a) >= dOf(p.b);
          if (!p.free[nearA ? 0 : 1]) return;   // the parapet round the corner hides it
          wa = nearA ? p.a : p.b; wb = nearA ? p.ia : p.ib;
          floor = Math.min(base, eave + p.low - roofFasciaFt(roof));
        }
        const ua = uOf(wa), ub = uOf(wb);
        const u0 = Math.max(Math.min(ua, ub), uMin), u1 = Math.min(Math.max(ua, ub), uMax);
        if (u1 - u0 < 0.1) return;
        // Lapped a hair over the wall under it, so no line of paper shows
        // between the two.
        if (facing > -0.3) floor -= 0.12;
        const top = eave + p.top;
        const depth = (dOf(wa) + dOf(wb)) / 2 + (facing < -0.3 ? 0 : 0.06);
        const gap = g => Math.max(0, Math.max(g.loU, u0) - Math.min(g.hiU, u1));
        const donor = (walls.slice().sort((g, h) => gap(g) - gap(h)
          || Math.abs(g.face.depth - depth) - Math.abs(h.face.depth - depth)
          || Math.abs(g.face.level.wallTop - base) - Math.abs(h.face.level.wallTop - base))[0] || {}).face;
        if (!donor) return;
        const at = u => { const t = (u - ua) / (ub - ua); return { x: wa.x + (wb.x - wa.x) * t, z: wa.z + (wb.z - wa.z) * t }; };
        const s = at(u0), e = at(u1), len = Math.hypot(wb.x - wa.x, wb.z - wa.z) || 1;
        const wall = { ...donor.wall, id: `${donor.wall.id}:parapet:${roof.id}:${p.index}`, gableOf: donor.wall.id,
          start: { x: s.x, y: 0, z: s.z }, end: { x: e.x, y: 0, z: e.z }, hoodOf: null, gableInfill: true, gablePiece: true, finishSpecials: undefined };
        out.push({ face: { wall, u1: u0, u2: u1, depth, level: donor.level, garage: null, gableInfill: true, gablePiece: true },
          loU: u0, hiU: u1, floor, worldAt: at, wallDir: { x: (wb.x - wa.x) / len, z: (wb.z - wa.z) / len },
          tops: [{ u: u0, top }, { u: u1, top }], parapet: { roofId: String(roof.id), index: p.index, front: facing > -0.3 } });
      }));
      return out;
    };
    parapetFaces().forEach(g => faceGeoms.push(g));
    // THE HOUSE'S COURSING DATUM: the bottom of the sill plate on the storey
    // that bears on the concrete, where the first course of siding starts.
    const houseCourseFt = stack.floors[0].floorBottom - houseSillPlateFt();
    // THE FACES' OUTLINES, HANDED OUT like the fascia bands: EXT. FINISH
    // reads them so a click inside a gable triangle picks the wall under it
    // (jb, 26 Nov 2026: "i can't select the GABLE area"), and so a band's
    // top can be held to the face's real head. A gable infill answers for
    // the wall it was cloned from.
    if (opts && Array.isArray(opts.faceOutlines)) {
      faceGeoms.forEach(g => opts.faceOutlines.push({
        wallId: String(g.face.wall.gableOf ?? g.face.wall.id),
        lo: g.loU, hi: g.hiU, floor: g.floor, gable: !!g.face.gableInfill,
        // Where the wall's start and end land, for a shape stored along it.
        u1: g.face.u1, u2: g.face.u2,
        tops: g.tops.map(t => ({ u: t.u, top: t.top })),
        // The face's sill, floor and plate lines, so a shape drawn on one
        // elevation can be held to the same heights as one on the next.
        lines: [faceSillFt(env, g.face, stack), g.face.level.floorBottom, g.face.level.wallTop]
          .filter(Number.isFinite),
        // The top of the heel band (the plate when the heel is not raised),
        // so a click between it and the plate picks the band.
        heelTop: heelBandTopOf(g.face.level.wallTop, Math.max(...g.tops.map(t => t.top))),
      }));
    }
    // ── THE CLADDING ON ONE FACE ──────────────────────────────────────
    //
    // A BASE OVER THE WHOLE FACE, THEN THE BANDS OVER THAT, in the order they
    // were laid -- which is what makes "last band wins" true of the drawing
    // and not merely of the rule that reads the record. Each band repaints the
    // face fill under itself first, so a ledgestone wainscot on a brick wall
    // shows ledgestone rather than both at once.
    //
    // MEASURED FROM THE FOOT OF THE FACE. `lowFt: 0` is where the cladding
    // starts, which on a finished elevation is the top of the concrete -- so
    // "the bottom 3 ft" is 0 to 3 whatever the foundation under it is.
    // ── THE THREE LINES A FACE'S FINISHES ARE MEASURED FROM ───────────
    //
    // wall-types.js says a band is anchored to a line a drafter NAMES; this is
    // where those names get their numbers, per face, because only the painter
    // knows them.
    //
    //   SILL   where this storey's cladding starts. On the storey that bears
    //          on concrete that is the BOTTOM OF THE SILL PLATE -- Movie,
    //          27 Sep: *"the top area where they should start the finishing
    //          should be the bottom of the sill plate"* -- which is the top of
    //          the concrete, a plate below the floor structure. On a storey
    //          above, there is no sill plate and the cladding runs down over
    //          the rim, so it is that floor's own underside.
    //   PLATE  the top of the wall, which is the bottom of a gable triangle.
    //   HEAD   the top of the face, whatever is there: a ridge, a rake, or
    //          simply the plate again on a wall with no gable over it.
    //
    // AND THE SILL IS WHAT PUTS THE FINISH ON THE PLATE. The note at the
    // foundation's plate pass says this line has to follow the WALL when
    // exterior finishes land, or a garage in different siding grows a band of
    // the house's at its foot. It follows it here: the plate is inside the
    // face's own cladding now, because the cladding starts underneath it.
    // THE SILL MOVED OUT to module scope as faceSillFt, so the page that
    // draws a box round a face reads the same line the painter clads to. The
    // garage branch there recomputes `floor` from garageBearing rather than
    // taking geom's -- the same call geom's own `garageBase` makes, with the
    // same env and the same stack.foundation, so this is the number it always
    // was and not a second opinion about it.
    const faceLines = geom => {
      // Asked per station by the seam rule now, so kept on the geom.
      if (geom.lines) return geom.lines;
      const { face, floor, tops } = geom;
      const head = Math.max(...tops.map(t => t.top));
      return geom.lines = {
        sill: faceSillFt(env, face, stack),
        plate: face.level.wallTop,
        head,
        heelTop: heelBandTopOf(face.level.wallTop, head),
        foot: floor,
      };
    };

    // ── WHAT WRAPS ONTO THIS FACE ─────────────────────────────────────
    //
    // A band carrying `wrapFt` turns the corner and runs that far along
    // whatever wall it meets. The RECORD lives on the wall the band is on;
    // the DRAWING happens on the wall next door -- so this is asked from the
    // neighbour's side, which is why the feature was easy to miss. Painting
    // the face that owns the band, there is nothing to draw.
    //
    // A SHARED POINT IS A CORNER, and that is the drawing's own definition
    // rather than a tolerance invented here: MODEL pools the vertex where two
    // walls meet, so a corner is ONE OBJECT and its coordinates are equal to
    // the bit. The comparison still carries a lattice-sized epsilon, because a
    // wall may arrive from a FILE rather than from the pool -- an imported
    // drawing, a hand-edited record, a plan turned a quarter -- and two walls
    // a millionth of a foot apart are a corner to every eye and every builder.
    //
    // SAME LEVEL AND SAME LAYER SET. A second-storey wall standing over this
    // one shares no corner with it in the building, only in plan; and a
    // foundation wall is concrete, which nothing wraps onto.
    const WRAP_TOL_FT = SAME_POINT_FT;
    const sameCorner = (a, b) => !!a && !!b
      && Math.abs(Number(a.x) - Number(b.x)) < WRAP_TOL_FT
      && Math.abs(Number(a.z) - Number(b.z)) < WRAP_TOL_FT;

    const wrapsOnto = face => {
      const wall = face && face.wall;
      if (!wall || !wall.start || !wall.end) return [];
      // THE FORESHORTENING, once per face. A wall square to the cut draws its
      // whole length; one at an angle draws less, and the wrap has to shrink
      // with it or two feet of stone would cover more elevation than two feet
      // of the wall it is standing on.
      const runFt = Math.hypot(Number(wall.end.x) - Number(wall.start.x),
        Number(wall.end.z) - Number(wall.start.z));
      const duPerFt = runFt > WRAP_TOL_FT
        ? Math.abs(face.u2 - face.u1) / runFt : 0;
      if (!(duPerFt > 0)) return [];
      const out = [];
      (env.walls() || []).forEach(other => {
        if (other === wall) return;
        if (Number(other.levelId) !== Number(wall.levelId)) return;
        if ((other.view || 'plan') !== (wall.view || 'plan')) return;
        // AND THE SAME BUILDING. A garage is a separate body with its own
        // cladding -- Movie clads it from its own row in the rail -- and it
        // does not even meet the house flush: there is a foot of standoff
        // where a garage wall runs up to a house corner, which is a rule with
        // its own checks. Stone turning off the house and onto the garage
        // would be a return across a joint that is not a corner.
        //
        // FOUND BY A CHECK RATHER THAN BY READING. The angled-wall
        // measurement came back at exactly two feet when the geometry said
        // 1.70, because the widest return on the sheet belonged to a GARAGE
        // face -- square to the cut, so undistorted -- that the house's band
        // had no business reaching.
        if (String(other.body || '') !== String(wall.body || '')) return;
        const bands = Array.isArray(other.finishBands) ? other.finishBands : [];
        if (!bands.length) return;
        // WHICH END OF THIS FACE THE CORNER IS AT, and `inward` is the way the
        // wrap runs from it -- towards the face's other end, whichever way
        // round u happens to increase on this wall.
        const atStart = sameCorner(other.start, wall.start)
          || sameCorner(other.end, wall.start);
        const atEnd = sameCorner(other.start, wall.end)
          || sameCorner(other.end, wall.end);
        if (!atStart && !atEnd) return;
        const fromU = atStart ? face.u1 : face.u2;
        const inward = Math.sign((atStart ? face.u2 : face.u1) - fromU) || 1;
        // NO `wrapFt > 0` TEST HERE, and that is one authority rather than
        // two. A band with no wrap has a reach of zero, so the run it asks
        // for is a zero-width stripe and the painter's own minimum turns it
        // away -- which is the same answer this guard gave, arrived at by the
        // measurement instead of beside it. Mutation proved the cost:
        // deleting the guard changed nothing any check could see, because the
        // reach had already decided.
        bands.forEach(band => out.push({ band, fromU, inward,
          reachU: (Number(band.wrapFt) || 0) * duPerFt }));
      });
      return out;
    };

    // ── THE CLADDING ON ONE FACE ──────────────────────────────────────
    //
    // A BASE OVER THE WHOLE FACE, THEN THE BANDS OVER THAT, in the order they
    // were laid -- which is what makes "last band wins" true of the drawing
    // and not merely of the rule that reads the record. Each band repaints the
    // face fill under itself first, so a ledgestone wainscot on a brick wall
    // shows ledgestone rather than both at once.
    // ── PANEL JOINTS (jb, 6 Dec 2026) ───────────────────────────────
    // Where a PANEL finish's joints fall on one wall face: along it from
    // corner to corner (the wall's ends plus half its thickness, the same
    // span the 3D skin lays out), up it from the sill plate to the ceiling
    // line, as wall-types panelLayout answers for the piece's own
    // panelLayout. In pixels. One per face, so the floor strip between two
    // storeys (paintRimBand) lays the same joints as the wall under it.
    const panelForMemo = new Map();
    const panelForOf = geom => {
      if (panelForMemo.has(geom)) return panelForMemo.get(geom);
      const make = () => {
        const face = geom.face, wall = face.wall;
        const WTP = window.DraftWallTypes;
        if (!WTP || !WTP.panelLayout || !wall || !wall.start || !wall.end) return null;
        const lines = faceLines(geom);
        const wl = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
        if (!(wl > SAME_POINT_FT)) return null;
        const du = (face.u2 - face.u1) / wl;
        const half = (WTP.wallThicknessFt ? WTP.wallThicknessFt(wall) : 0) / 2;
        const memo = new Map();
        return maxFt => {
          if (!memo.has(maxFt)) {
            const out = WTP.panelLayout({ sa: -half, sb: wl + half, sill: lines.sill, plate: lines.plate, head: lines.head },
              wall.panelLayout, maxFt);
            memo.set(maxFt, { xs: out.xs.map(sv => X(face.u1 + du * sv)), ys: out.ys.map(Y) });
          }
          return memo.get(maxFt);
        };
      };
      const fn = make();
      panelForMemo.set(geom, fn);
      return fn;
    };
    const paintFaceFinish = geom => {
      const { face, loU, hiU, tops } = geom;
      const wall = face.wall;
      const xa = X(loU), xb = X(hiU);
      if (xb - xa < 2) return;
      const lines = faceLines(geom);
      if (lines.head - lines.sill < 0.05) return;
      const FP = window.DraftFinishPatterns;
      if (!FP) {
        if (!warnedNoPatterns) {
          warnedNoPatterns = true;
          console.warn('cut-view: finishes were asked for, but finish-patterns.js '
            + 'is not loaded -- every wall will draw plain.');
        }
        return;
      }
      // ── ONE COURSING FOR THE WHOLE HOUSE (jb, 26 Nov 2026) ───────────
      //
      // Lap siding ran its courses off each storey's own sill, so where the
      // main floor's last course and the second floor's first met at the floor
      // line there was a strip a course and a half tall with no line in it --
      // read on his E2 as a gap in the vinyl. A sider carries one coursing up
      // the house, so every house face counts its courses from the house's
      // sill (`courseFrom`); a band that starts part way up a wall (siding
      // over a stone wainscot) still starts on its own bottom, which is where
      // a sider starts over a water table. A garage keeps its own.
      const courseFrom = face.garage ? null : Y(houseCourseFt);
      const panelFor = panelForOf(geom);
      // ── ONE PIXEL OVER A JOINT WHERE THE SAME CLADDING RUNS ON (jb, 15 Dec
      // 2026, TIMBER E1 on his permit set: a white hairline up the main
      // gable's shingles beside the stucco front gable).
      //
      // The main gable over the stair is two faces in one plane: the wall's
      // own gable on the right and the gable carried on from it over the
      // bedroom on the left. X() puts both their ends on the same pixel's
      // centre, so each face's cladding took half that column, and the one
      // painted second laid its paper over half of the first one's course
      // lines before its own lines covered only the half they were clipped
      // to. Every course line came out lighter in that one column: a light
      // line up the shingles. Where a face of this plane carries the same
      // cladding on (its own gable, or the wall it is the gable of, or a
      // piece in the same finish), this face's cladding reaches one pixel
      // over the joint, so the column is wholly one face's and the courses
      // run through. A joint between two different finishes keeps its seam.
      const sameSkinBeside = (u, side) => faceGeoms.some(g => g !== geom
        && Math.abs(g.face.depth - face.depth) < 0.05
        && Math.abs((side < 0 ? g.hiU : g.loU) - u) < 0.05
        && g.face.wall && (g.face.wall.gableOf === wall.id || (wall.gableOf && wall.gableOf === g.face.wall.id)
          || (g.face.wall.finish || DEFAULT_FINISH_ID) === (wall.finish || DEFAULT_FINISH_ID)
            && gableFinishIdOf(g.face.wall) === gableFinishIdOf(wall)));
      const outward = xb >= xa ? 1 : -1;
      const xaF = xa - (sameSkinBeside(loU, -1) ? outward : 0);
      const xbF = xb + (sameSkinBeside(hiU, 1) ? outward : 0);
      const boxAt = (lo, hi, x0 = Math.min(xaF, xbF), x1 = Math.max(xaF, xbF)) => ({
        x0, x1, yTop: Y(hi), yBottom: Y(lo), pxPerFt,
        ...(courseFrom != null && lo <= lines.sill + 0.05 ? { courseFrom } : {}),
        ...(panelFor ? { panelFor } : {}),
      });
      ctx.save();
      // ── CLIPPED TO THE SILL, NOT TO THE FLOOR ────────────────────────
      //
      // Movie, 28 Sep, marking the strip under his front door in orange: *"the
      // stone should continue under the door"*, and before that *"the exterior
      // finish doesn't go down to the SILL"* with the number to go with it --
      // *"on typical house (this one) the band should be -1'-2 1/8\" below the
      // 0-0 main floor level"*.
      //
      // THE PAINTER WAS ALREADY RIGHT AND THE CLIP THREW IT AWAY. The base
      // below runs from `lines.sill`, which is exactly -1'-2 1/8" on his
      // house -- joists 11 7/8", sheathing 3/4", sill plate 1 1/2", to the
      // inch. What `ctx.clip()` took here was the CURRENT PATH, and the
      // current path is paintFace's own polygon, whose bottom is the storey
      // line at 0. Everything between the two was cut off. Read off the clips
      // recorded while painting his E1:
      //
      //     clip  0.0021 .. 8.1021    the MAIN FL face
      //     clip  9.1521 .. 17.2521   the 2ND FL face
      //     base drawn from -1.177083 and from 8.102083
      //
      // -- 1'-2 1/8" of cladding removed on the main floor and 1'-0 5/8" on
      // the storey above, which is the same face's floor package with no plate
      // under it. The comment below has claimed since the finishes landed that
      // the base "runs from the sill ... which is the whole of what puts the
      // cladding down over the plate and closes the band of bare white a
      // drafter could see under the stone". It did run from the sill. Two
      // mechanisms, one claim, and the second one won silently.
      //
      // I MEASURED THE BOX THREE TIMES AND NEVER THE CLIP, and told him twice
      // the paint was correct while he was looking straight at the gap.
      //
      // THE OUTLINE STAYS ON THE FLOOR LINE. Only this clip moves: a house
      // face's floor is a STOREY line, the one a drafter expects at a floor
      // level, and the wall's drawn edge belongs there. What the siding does
      // is run over the rim band and the plate to the top of the concrete,
      // which is what the sill is.
      // A parapet's cladding starts at its own foot: the wall under it has
      // its own (jb, 2 Jan 2027).
      if (geom.parapet) {
        ctx.beginPath();
        ctx.rect(Math.min(xaF, xbF) - 1, Y(tops[0].top) - 1, Math.abs(xbF - xaF) + 2, Y(geom.floor) - Y(tops[0].top) + 1);
        ctx.clip();
      }
      ctx.beginPath();
      ctx.moveTo(xaF, Y(lines.sill));
      if (xaF !== xa && tops.length) ctx.lineTo(xaF, Y(tops[0].top));
      tops.forEach(s => ctx.lineTo(X(s.u), Y(s.top)));
      if (xbF !== xb && tops.length) ctx.lineTo(xbF, Y(tops[tops.length - 1].top));
      ctx.lineTo(xbF, Y(lines.sill));
      ctx.closePath();
      ctx.clip();
      // THE BASE RUNS FROM THE SILL, not from the wall's foot -- which is the
      // whole of what puts the cladding down over the plate and closes the
      // band of bare white a drafter could see under the stone.
      FP.drawFinish(ctx, boxAt(lines.sill, lines.head),
        finishById(wall.finish || DEFAULT_FINISH_ID), C);
      // A band reaching the plate runs on up the gable (carriedBands).
      const bands = carriedBands(wall, lines);
      // ── ONE PAINTER FOR A RUN OF BAND MATERIAL ───────────────────────
      //
      // Between two screen x's, whatever decided them. A band's own run
      // decides them from its side insets; a WRAP decides them from a corner
      // and a reach. Both are the same stripe of material with the same water
      // table on top, so they are the same code -- and that is the point: the
      // wrap was the one thing on this face the painter had never drawn, and a
      // second copy of the stripe would have been a second place for the
      // ledge, the fill order and the cap height to drift.
      const paintBandRun = (band, x0, x1) => {
        const span = bandRange(band, lines);
        if (!span) return;
        const lo = span.lo;
        const hi = Math.min(lines.head, span.hi);
        if (hi - lo < 0.02) return;
        if (x1 - x0 < 1) return;
        // THE FACE FILL AGAIN, under this band only. Without it the base
        // finish's lines read through the band on top of it.
        ctx.fillStyle = C.face;
        ctx.fillRect(x0, Y(hi), x1 - x0, (hi - lo) * pxPerFt);
        // ITS OWN CLIP, INSIDE THE FACE'S. A pattern may overhang its box --
        // fieldstone runs a whole cell past every edge -- and the face's clip
        // reaches the wall head, so only this keeps the stone on the band.
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x0, Y(hi)); ctx.lineTo(x1, Y(hi));
        ctx.lineTo(x1, Y(lo)); ctx.lineTo(x0, Y(lo));
        ctx.closePath();
        ctx.clip();
        FP.drawFinish(ctx, boxAt(lo, hi, x0, x1), finishById(band.finishId), C);
        ctx.restore();
        // ── AND THE WATER TABLE WHERE IT STOPS SHORT ──────────────────
        //
        // Movie: *"we should put a ledge at the top of the stone that
        // overhangs the top of the stone"*, *"(if its not at top of wall)"*.
        // The question is the BAND's, not the material's, so the table's own
        // bandIsCapped answers it against the face's head.
        const finish = finishById(band.finishId);
        if (!bandIsCapped(band, lines) || !finish.cap) return;
        const capHigh = finish.cap.highIn / 12;
        const capY = Y(hi), capPx = capHigh * pxPerFt;
        if (capPx < 1.5) return;
        ctx.fillStyle = C.face;
        ctx.fillRect(x0, capY - capPx, x1 - x0, capPx);
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0, capY - capPx); ctx.lineTo(x1, capY - capPx);
        ctx.moveTo(x0, capY); ctx.lineTo(x1, capY);
        ctx.stroke();
        ctx.save();
        ctx.globalAlpha = 0.35; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0, capY + 1); ctx.lineTo(x1, capY + 1);
        ctx.stroke();
        ctx.restore();
      };

      bands.forEach(band => {
        // HOW FAR ALONG THE WALL, which is the side insets: a band need not
        // run corner to corner. `bandSpan` measures them from each END.
        const along = bandSpan(band, Math.min(loU, hiU), Math.max(loU, hiU));
        if (!along) return;
        const bx0 = X(along.lo), bx1 = X(along.hi);
        paintBandRun(band, Math.min(bx0, bx1), Math.max(bx0, bx1));
      });

      // ── AND THE NEIGHBOUR'S MATERIAL ROUND THE CORNER ─────────────────
      //
      // Movie asked for the wrap and the rail has offered it since the band
      // controls landed -- a checkbox that stores `wrapFt: 2` and a readout
      // beside it. THE PAINTER HAD NEVER READ THE FIELD. `wrapFt` appeared
      // nowhere in this file, so the toggle stored a number and the drawing
      // did not change; and EXTFINISH's own note claimed the opposite in
      // writing ("the painter reads all six"), which is the worst version of
      // a dead control -- the page asserting that it works.
      //
      // IT SHOWS ON THE NEIGHBOUR, WHICH IS WHY IT WAS EASY TO MISS. A band
      // that wraps belongs to wall A; what a drafter sees is A's stone
      // standing two feet along wall B, on B's OWN elevation. Painting A's
      // face -- where the record lives -- there is nothing to draw. So this
      // pass runs the other way round: it asks what wraps ONTO this face.
      //
      // MEASURED ALONG THE WALL, NOT ACROSS THE PAPER. u is a projection, so
      // a wall at an angle to the cut is foreshortened and two feet of stone
      // covers less than two feet of elevation. The reach is scaled by the
      // face's own compression, which is the same factor everything else on
      // it is already drawn at.
      //
      // OVER THIS FACE'S OWN BANDS, last, and that is the architecture rather
      // than a paint-order convenience: the stone turns the corner and stops,
      // so at the corner it is the stone a drafter sees, whatever B is clad
      // in underneath.
      //
      // AND IT TAKES THIS FACE'S LINES, not the neighbour's. The material is
      // being carried onto THIS wall and its courses have to line up with
      // this wall's -- a band anchored to a sill that is not this face's
      // would step at the corner, which is the one thing a return must not do.
      wrapsOnto(face).forEach(({ band, reachU, fromU, inward }) => {
        const toU = fromU + inward * reachU;
        const lo = Math.max(Math.min(fromU, toU), Math.min(loU, hiU));
        const hi = Math.min(Math.max(fromU, toU), Math.max(loU, hiU));
        if (hi - lo <= 0) return;
        const wx0 = X(lo), wx1 = X(hi);
        paintBandRun(band, Math.min(wx0, wx1), Math.max(wx0, wx1));
      });
      // ── AND A LEDGE UNDER EVERY WINDOW THE MASONRY REACHES ────────
      //
      // Movie, 27 Sep, with a photograph of his own drawing: *"for the types
      // that are over 1\" under windows we should put a ledge (topledge over
      // the brick) below the window if the brick goes into the window area"*.
      //
      // IT IS THE WATER TABLE AGAIN, under an opening instead of at a band's
      // top, and for the same reason: masonry carried up to a window leaves an
      // open horizontal joint facing the weather, and the sill oversails it so
      // the water drips clear. So it reuses the row's own `cap` rather than
      // inventing a second ledge with its own numbers.
      //
      // OVER AN INCH, which is his gate and which sorts the table exactly:
      // the stones at 2\" and brick at 4 5/8\" take one, the shake at 1\" and
      // the thin finishes at a half do not. A sill is a masonry detail and
      // these are the masonry rows.
      //
      // AND IT CAN BE TURNED OFF: *"lets add a choice button on the menu that
      // allows them to TURN OFF the ledge if they choose not to show it"*.
      // Stored as the REFUSAL -- `noSillLedge` on the band -- because showing
      // it is the default, and the record's rule is that only a departure from
      // the default is written down.
      paintSillLedges(geom, lines, bands);
      // ── WHERE A THICKER FINISH STANDS PROUD OF A THINNER ONE ─────────
      paintProudEdges(geom, lines, bands);
      // ── THE GABLE IS ITS OWN AREA (jb, 26 Nov 2026) ──────────────────
      //
      // "the 2nd floor wall and gable are the same BAND, can we make the
      // gable area a seperate BAND area?" A wall's `gableFinish` clads the
      // triangle over its plate -- cedar shake in the gable over siding,
      // say -- painted last, so it wins over the wall's own bands there.
      // Where it differs from what the wall wears at its plate, the plate
      // is a seam and gets its line.
      //
      // AND UNDER A RAISED HEEL IT SPLITS IN TWO (jb, 28 Nov 2026): the
      // HEEL BAND from the plate to the soffit (`heelFinish`, a rectangle
      // on a gable wall, the strip under the fascia on an eave wall), and
      // the triangle over it. Each is its own area with its own finish, and
      // a line only where two different finishes meet.
      const gableId = gableFinishIdOf(wall);
      const heelId = heelFinishIdOf(wall);
      const heelTop = Math.min(lines.head, heelTopOfLines(lines));
      const x0 = Math.min(xaF, xbF), x1 = Math.max(xaF, xbF);
      const below = wallSkinAtPlate(wall, lines);
      const paintArea = (lo, hi, id) => {
        const yLo = Y(lo), yHi = Y(hi);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x0, yHi); ctx.lineTo(x1, yHi); ctx.lineTo(x1, yLo); ctx.lineTo(x0, yLo);
        ctx.closePath();
        ctx.clip();
        ctx.fillStyle = C.face;
        ctx.fillRect(x0, yHi, x1 - x0, yLo - yHi);
        FP.drawFinish(ctx, boxAt(lo, hi), finishById(id), C);
        ctx.restore();
      };
      const seamAt = elev => {
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0, Y(elev)); ctx.lineTo(x1, Y(elev));
        ctx.stroke();
      };
      let underGable = below;
      if (heelTop > lines.plate + 0.01 && (heelId || gableId)) {
        const bandId = heelId || below;
        paintArea(lines.plate, heelTop, bandId);
        if (!sameSkin(bandId, below)) seamAt(lines.plate);
        underGable = bandId;
      }
      if (gableId && lines.head > heelTop + 0.05) {
        paintArea(heelTop, lines.head, gableId);
        if (!sameSkin(gableId, underGable)) seamAt(heelTop);
      } else if (heelId && lines.head > heelTop + 0.05 && heelTop > lines.plate + 0.01
        && !sameSkin(heelId, skinAtFt(wall, heelTop + 0.01, lines))) seamAt(heelTop);
      // ── SPECIAL SHAPES ON THE WALL (jb, 27 Nov 2026) ─────────────────
      //
      // "i'd like to make a little RECTANGLE ... basically it would be even
      // better if the user could DRAW A SHAPE and place the finishing they
      // would like on the surface", "SPECIAL", and asked whether it should
      // ride with the wall: "if i move the house wall the pattern stays on
      // the house wall and also moves ... i like option 2 better". So a
      // shape is the WALL's: each point is `s` along the wall from its start
      // and `h` above its floor, and it goes where the wall goes. Painted
      // last, over the base, the bands and the gable, inside this face's
      // clip; the openings are drawn after the cladding, so a window in it
      // still shows. A wall's own face only: not its end seen end on, and
      // not a gable infill cloned off it, which stands somewhere else.
      const specials = !wall.endCapOf && !wall.gableOf && Array.isArray(wall.finishSpecials)
        ? wall.finishSpecials : [];
      if (specials.length) {
        const wallLen = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
        const floorE = geom.floor;
        const du = wallLen > SAME_POINT_FT ? (face.u2 - face.u1) / wallLen : 0;
        specials.forEach(sp => {
          if (!Array.isArray(sp.pts) || sp.pts.length < 3 || !Number.isFinite(floorE)) return;
          const pts = sp.pts.map(q => ({ x: X(face.u1 + du * q.s), y: Y(floorE + q.h) }));
          if (!pts.every(q => Number.isFinite(q.x) && Number.isFinite(q.y))) return;
          const xs = pts.map(q => q.x), ys = pts.map(q => q.y);
          const box = { x0: Math.min(...xs), x1: Math.max(...xs), yTop: Math.min(...ys), yBottom: Math.max(...ys) };
          const outline = () => {
            ctx.beginPath();
            pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
            ctx.closePath();
          };
          ctx.save();
          outline();
          ctx.clip();
          ctx.fillStyle = C.face;
          ctx.fillRect(box.x0 - 1, box.yTop - 1, box.x1 - box.x0 + 2, box.yBottom - box.yTop + 2);
          FP.drawFinish(ctx, { ...box, pxPerFt, ...(courseFrom != null ? { courseFrom } : {}) },
            window.DraftWallTypes.fasciaFinishById(sp.finishId), C);
          ctx.restore();
          ctx.strokeStyle = INK; ctx.lineWidth = 1;
          outline();
          ctx.stroke();
        });
      }
      ctx.restore();
      paintCornerSteps(geom, lines);
    };

    // ── AND ROUND AN OUTSIDE CORNER, SEEN SIDE ON (jb, 27 Nov 2026) ────────
    //
    // The finish on the wall that turns away from us at a corner stands its
    // thickness out past this face's end: brick on the side wall is a strip
    // 4 5/8" wide beside the corner of the front elevation, siding beside it
    // a half inch that no scale shows. Drawn outside this face, after it, so
    // any nearer face painted later still covers it.
    //
    // ONLY AN OUTSIDE CORNER, the other wall running AWAY from the viewer:
    // its outside face is then flush with this face's end, and its cladding
    // is what sticks out. A wall coming towards the viewer is an inside
    // corner, where the step is on the face of that wall and hidden from here.
    const paintCornerSteps = (geom, lines) => {
      const { face, loU, hiU } = geom;
      const wall = face.wall;
      if (!wall || !wall.start || !wall.end || face.endCap) return;
      const dir = cut.dirVec;
      if (!dir) return;
      const dOf = p => Number(p.x) * dir.x + Number(p.z) * dir.z;
      const uOf = p => Number(p.x) * axis.x + Number(p.z) * axis.z;
      const top = Math.min(lines.plate, lines.head);
      if (!(top - lines.sill > 0.05)) return;
      (env.walls() || []).forEach(other => {
        if (other === wall || !other.start || !other.end) return;
        if (other.id === wall.id) return;
        if (Number(other.levelId) !== Number(wall.levelId)) return;
        if ((other.view || 'plan') !== (wall.view || 'plan')) return;
        if (String(other.body || '') !== String(wall.body || '')) return;
        [[wall.start, face.u1], [wall.end, face.u2]].forEach(([corner, cornerU]) => {
          let far = null;
          if (sameCorner(other.start, corner)) far = other.end;
          else if (sameCorner(other.end, corner)) far = other.start;
          if (!far) return;
          const dd = dOf(far) - dOf(corner), du = uOf(far) - uOf(corner);
          // Turning away (further from the viewer, who sits on +dir) and
          // more across the view than along it.
          if (!(dd < -0.1) || Math.abs(du) > Math.abs(dd)) return;
          const len = Math.hypot(Number(far.x) - Number(corner.x), Number(far.z) - Number(corner.z));
          if (!(len > SAME_POINT_FT)) return;
          // How much of its thickness shows across the paper.
          const nx = -(Number(far.z) - Number(corner.z)) / len, nz = (Number(far.x) - Number(corner.x)) / len;
          const across = Math.abs(nx * axis.x + nz * axis.z);
          const outward = Math.sign(cornerU - (cornerU === face.u1 ? face.u2 : face.u1)) || 1;
          const xEdge = X(Math.abs(cornerU - loU) < Math.abs(cornerU - hiU) ? loU : hiU);
          const xDir = Math.sign(X(cornerU + outward) - X(cornerU)) || 1;
          const thAt = e => {
            const f = finishAtFt(other, e, lines);
            return Number(finishById(f.id).thicknessIn) || 0;
          };
          const STEPS = 32;
          const runs = [];
          for (let i = 0; i < STEPS; i += 1) {
            const a = lines.sill + (top - lines.sill) * i / STEPS;
            const b = lines.sill + (top - lines.sill) * (i + 1) / STEPS;
            const th = thAt((a + b) / 2);
            const last = runs[runs.length - 1];
            if (last && Math.abs(last.th - th) < SAME_POINT_FT) last.b = b;
            else runs.push({ a, b, th });
          }
          runs.forEach(run => {
            const wPx = run.th / 12 * across * pxPerFt;
            // An inch or more: shakes, stone, brick. A half inch of siding
            // or stucco is the corner's own line at any scale on the sheet.
            if (!(run.th >= CORNER_MIN_IN) || wPx < 1) return;
            const x0 = xEdge, x1 = xEdge + xDir * wPx;
            const y0 = Y(run.b), y1 = Y(run.a);
            ctx.save();
            ctx.fillStyle = C.face;
            ctx.fillRect(Math.min(x0, x1), y0, Math.abs(x1 - x0), y1 - y0);
            ctx.strokeStyle = INK; ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y1); ctx.lineTo(x0, y1);
            ctx.stroke();
            ctx.restore();
          });
        });
      });
    };

    // ── THE STEP WHERE ONE FINISH STANDS PROUD OF ANOTHER (jb, 27 Nov 2026) ──
    //
    // jb: brick "a few inches thicker than siding" should show on the
    // elevations. Looking straight at a wall, thickness has no width of its
    // own: what shows is the EDGE where the thick finish stops and the thin
    // one carries on -- a firmer line there, and a shadow off it, light from
    // the upper left as the stone relief already has it (finish-patterns.js).
    // So the underside of a proud band throws a strip of shade down onto the
    // wall below, and its right-hand end throws one to the right; the top and
    // the left end catch the light and get the line alone.
    //
    // MEASURED, NOT ASSUMED. Each edge of every band is walked in short
    // pieces and the finish on each side asked for its thickness (the
    // house's own, wall-types.js finishById), so a band that is thinner than
    // the wall under it (siding laid over a brick wall) steps the other way,
    // and two finishes of one thickness meet with no step at all. The shade
    // is as deep as the difference at 45 degrees, held to a few pixels.
    const PROUD_MIN_IN = 0.25;
    const CORNER_MIN_IN = 1;
    const paintProudEdges = (geom, lines, bands) => {
      const { face, loU, hiU } = geom;
      const wall = face.wall;
      const uLo = Math.min(loU, hiU), uHi = Math.max(loU, hiU);
      if (!(uHi - uLo > 0) || !bands.length) return;
      const thickOf = id => Number(finishById(id || DEFAULT_FINISH_ID).thicknessIn) || 0;
      const thAt = (u, e) => {
        for (let i = bands.length - 1; i >= 0; i -= 1) {
          const band = bands[i];
          const r = bandRange(band, lines);
          const sp = bandSpan(band, uLo, uHi);
          if (r && sp && e >= r.lo && e < Math.min(lines.head, r.hi) && u >= sp.lo && u < sp.hi) return thickOf(band.finishId);
        }
        return thickOf(wall.finish);
      };
      const epsE = 0.5 / pxPerFt;
      const du = Math.abs(X(uLo + 1) - X(uLo)) || 1;   // px per u
      const epsU = 0.5 / du;
      const rightIsHigherU = X(uLo + 1) > X(uLo);
      const ink = (x0, y0, x1, y1, diffIn) => {
        ctx.save();
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.min(2.5, 1 + Math.abs(diffIn) / 4);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.restore();
      };
      const shade = (x, y, w, h) => {
        if (!(w > 0.5 && h > 0.5)) return;
        ctx.save();
        ctx.fillStyle = INK;
        ctx.globalAlpha = 0.16;
        ctx.fillRect(x, y, w, h);
        ctx.restore();
      };
      const depthPx = diffIn => Math.min(10, Math.abs(diffIn) / 12 * pxPerFt);
      const edgesE = new Set(), edgesU = new Set();
      bands.forEach(band => {
        const r = bandRange(band, lines);
        const sp = bandSpan(band, uLo, uHi);
        if (!r || !sp) return;
        const capped = bandIsCapped(band, lines) && !!finishById(band.finishId).cap;
        if (r.lo > lines.sill + 0.02 && r.lo < lines.head - 0.02) edgesE.add(r.lo);
        if (!capped && r.hi > lines.sill + 0.02 && r.hi < lines.head - 0.02) edgesE.add(r.hi);
        if (sp.lo > uLo + 0.02) edgesU.add(sp.lo);
        if (sp.hi < uHi - 0.02) edgesU.add(sp.hi);
      });
      const STEPS = 32;
      // Across the face at height e: the piece above against the piece below.
      edgesE.forEach(e => {
        let run = null;
        const flush = () => {
          if (!run) return;
          const xa0 = X(run.a), xa1 = X(run.b);
          const x0 = Math.min(xa0, xa1), x1 = Math.max(xa0, xa1);
          ink(x0, Y(e), x1, Y(e), run.diff);
          if (run.diff > 0) shade(x0, Y(e), x1 - x0, depthPx(run.diff));
          run = null;
        };
        for (let i = 0; i < STEPS; i += 1) {
          const a = uLo + (uHi - uLo) * i / STEPS, b = uLo + (uHi - uLo) * (i + 1) / STEPS;
          const m = (a + b) / 2;
          const diff = thAt(m, e + epsE) - thAt(m, e - epsE);   // above less below
          if (Math.abs(diff) < PROUD_MIN_IN) { flush(); continue; }
          if (run && Math.abs(run.diff - diff) < SAME_POINT_FT) run.b = b;
          else { flush(); run = { a, b, diff }; }
        }
        flush();
      });
      // Up the face at u: the piece on the left against the piece on the right.
      edgesU.forEach(u => {
        let run = null;
        const xEdge = X(u);
        const leftU = rightIsHigherU ? u - epsU : u + epsU;
        const rightU = rightIsHigherU ? u + epsU : u - epsU;
        const flush = () => {
          if (!run) return;
          const y0 = Y(run.b), y1 = Y(run.a);
          ink(xEdge, y0, xEdge, y1, run.diff);
          if (run.diff > 0) shade(xEdge, y0, depthPx(run.diff), y1 - y0);
          run = null;
        };
        for (let i = 0; i < STEPS; i += 1) {
          const a = lines.sill + (lines.head - lines.sill) * i / STEPS;
          const b = lines.sill + (lines.head - lines.sill) * (i + 1) / STEPS;
          const m = (a + b) / 2;
          const diff = thAt(leftU, m) - thAt(rightU, m);   // left less right
          if (Math.abs(diff) < PROUD_MIN_IN) { flush(); continue; }
          if (run && Math.abs(run.diff - diff) < SAME_POINT_FT) run.b = b;
          else { flush(); run = { a, b, diff }; }
        }
        flush();
      });
    };

    // THE HORN IS THE CAP'S OWN PROJECTION, each side, which is what a sill
    // does: it runs past the opening it serves so the water leaves the jamb
    // as well as the head.
    const paintSillLedges = (geom, lines, bands) => {
      const { face, loU, hiU } = geom;
      const wall = face.wall;
      const span = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      if (!(span > SAME_POINT_FT)) return;
      // WINDOWS ONLY. A door has a threshold, not a sill: the masonry runs
      // past its jambs to the ground and there is no horizontal joint under it
      // for a ledge to cover. Written before any check asked -- the first
      // draft of this filtered on the wall alone, so the garage's overhead
      // door grew a stone sill two feet off the slab.
      const openings = env.fenestrations()
        .filter(f => !wall.endCapOf && f.wallId === wall.id && f.type === 'window');
      if (!openings.length) return;
      bands.forEach(band => {
        if (band.noSillLedge) return;
        const finish = finishById(band.finishId);
        if (!(finish.thicknessIn > 1) || !finish.cap) return;
        const range = bandRange(band, lines);
        if (!range) return;
        const hi = Math.min(lines.head, range.hi);
        openings.forEach(open => {
          const sillE = face.level.floorTop
            + windowSillFt(open, SILL_FT);
          // THE BRICK HAS TO REACH IT. Below the band there is no masonry to
          // terminate, and above its top the wall is something else.
          if (!(sillE >= range.lo && sillE < hi)) return;
          const horn = finish.cap.projectIn / 12;
          const at = t => loU + (hiU - loU) * t;
          const a0 = at(Math.max(0, (open.offset - open.width / 2) / span));
          const a1 = at(Math.min(1, (open.offset + open.width / 2) / span));
          const px0 = Math.min(X(a0), X(a1)) - horn * pxPerFt;
          const px1 = Math.max(X(a0), X(a1)) + horn * pxPerFt;
          const high = (finish.cap.highIn / 12) * pxPerFt;
          if (px1 - px0 < 2 || high < 1.5) return;
          const y = Y(sillE);
          ctx.fillStyle = C.face;
          ctx.fillRect(px0, y - high, px1 - px0, high);
          ctx.strokeStyle = INK; ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px0, y - high); ctx.lineTo(px1, y - high);
          ctx.moveTo(px0, y); ctx.lineTo(px1, y);
          ctx.moveTo(px0, y - high); ctx.lineTo(px0, y);
          ctx.moveTo(px1, y - high); ctx.lineTo(px1, y);
          ctx.stroke();
          // The shadow under the nose, which is what reads the detail.
          ctx.save();
          ctx.globalAlpha = 0.35; ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px0, y + 1); ctx.lineTo(px1, y + 1);
          ctx.stroke();
          ctx.restore();
        });
      });
    };

    // A GABLE WALL PIECE IS ITS OWN BOX (jb, 4 Dec 2026): standing proud of
    // the wall behind it from its own bottom, it is inked all round -- both
    // sides from its foot to the rake and the foot itself -- whatever the
    // wall behind it wears.
    const outlineGablePiece = geom => {
      const { loU, hiU, floor, tops } = geom;
      if (!tops.length) return;
      if (geom.parapet) {
        // Its two sides, no line at its foot (the wall under it runs on up),
        // and the cap flashing across its top.
        const top = tops[0].top, lip = 0.75 / 12, cap = (geo().PARAPET_CAP_IN || 3) / 12;
        ctx.save();
        ctx.setLineDash([]);
        ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(X(loU), Y(floor)); ctx.lineTo(X(loU), Y(top));
        ctx.moveTo(X(hiU), Y(floor)); ctx.lineTo(X(hiU), Y(top));
        ctx.stroke();
        ctx.fillStyle = C.face;
        ctx.fillRect(X(loU - lip), Y(top), X(hiU + lip) - X(loU - lip), Y(top - cap) - Y(top));
        ctx.strokeRect(X(loU - lip), Y(top), X(hiU + lip) - X(loU - lip), Y(top - cap) - Y(top));
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(X(loU), Y(tops[0].top));
      ctx.lineTo(X(loU), Y(floor));
      ctx.lineTo(X(hiU), Y(floor));
      ctx.lineTo(X(hiU), Y(tops[tops.length - 1].top));
      ctx.stroke();
      ctx.restore();
    };
    const paintFace = geom => {
      const { face, loU, hiU, floor, tops, worldAt } = geom;
      const { wall, u1, u2, level } = face;
      const xa = X(loU), xb = X(hiU);
      // A GARAGE STANDS ON ITS PLATE, AND THE PLATE'S LINE IS ITS FOOT. That
      // line goes down before the faces, on a pixel's centre, so a fill from
      // Y(floor) took half its row and left it grey beside the house's black
      // -- Movie, 5 Oct: "the garage line is grey the house line is black ...
      // they should match in shade of line". Stop half a pixel short, as the
      // house's band on its sill does (paintRimBand).
      const yFoot = face.garage ? Y(floor) - 0.5 : Y(floor);
      ctx.fillStyle = C.face;
      ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(xa, yFoot);
      tops.forEach(s => ctx.lineTo(X(s.u), Y(s.top)));
      ctx.lineTo(xb, yFoot);
      ctx.closePath();
      ctx.fill();
      // ── AND A HALF PIXEL PAST ITS OWN EDGE ────────────────────────────
      //
      // Movie, 4 Oct, on E1 of a BILEVEL + GARAGE: two faint lines in the
      // wall -- one at the entry's edge from sill to head, one along the
      // ENTRY level's top. Neither was ink. Two faces in one plane meet ON a
      // pixel boundary that X() and Y() put at the pixel's centre, so each
      // fill covers half that column and the column ends up three-quarters
      // wall and one-quarter WHATEVER IS BEHIND -- there, the jamb of a back
      // wall window and a level datum. The fill's own colour stroked round
      // its outline closes the half pixel; the face is opaque, so anything
      // it laps was behind it anyway.
      //
      // ROUND THE SIDES AND THE TOP ONLY, NOT ALONG THE FOOT. The foot of a
      // wall standing on its foundation IS the top of the sill plate, and the
      // plate's line is drawn there before the faces go down -- so a stroke
      // along the foot rubbed it out on every face that reached it. Movie, 4
      // Oct: "sill plate looks to me only on house (not completely) and not
      // on garage". Both seams this stroke is for are a side and a top.
      // THE CORNER'S INK TOP: how far up each end is drawn as a line (the
      // full reasoning is at its first use, by topL / topR below).
      const cornerTopAt = (u, own) => {
        const cornerPt = worldAt && geom.wallDir ? worldAt(Math.min(hiU, Math.max(loU, u))) : null;
        // The eave wall round a gable corner runs square to this one, so its
        // climb is read along that wall too (jb, 29 Nov 2026: the gable end's
        // corner line stopped short of the raised heel on E3 - BACK).
        // A WALL SEEN END ON IS ONE WALL'S END, under one soffit, so both its
        // corners climb as far as either does (jb, 30 Nov 2026, E1 of
        // TIMBERHOUSE with the porch's heel raised: the 1 ft stucco column on
        // the left stopped its inside line at the plate, a gap under the 18"
        // board, while the right one ran up to it -- the left wall sat 1/20"
        // further from its eave, past heelTopAt's one-foot reach).
        const liftAt = p => Math.max(heelTopAt(p, level.wallTop, geom.wallDir, wall),
          heelTopAt(p, level.wallTop, { x: -geom.wallDir.z, z: geom.wallDir.x }, null));
        const capEnds = cornerPt && wall.endCapOf != null ? [loU, hiU].map(worldAt) : [];
        const lifted = cornerPt
          ? Math.max(liftAt(cornerPt), ...capEnds.map(liftAt))
          : level.wallTop;
        // AND UNDER A RAISED HEEL, UP TO THE FACE'S OWN HEAD WHERE THAT IS
        // ONLY A STEP HIGHER (jb, 1 Dec 2026, TIMBER E3, BACK). The gable end
        // under a raised heel starts its gable a few inches above the eave
        // board's foot (the gable's own heel band), and its corner stopped
        // at the eave's heel, leaving the last 4" of siding with no edge
        // under the rake. A crease from the porch roof on the far side was
        // being drawn down that gap and hid it; with the crease gone the
        // corner climbs to its own head, as the other corner already did.
        // A head more than half a foot higher is a gable climbing, not a
        // step, and keeps the cap.
        let top = lifted > level.wallTop + SAME_POINT_FT && own - lifted < 0.5
          ? own : Math.min(own, Math.max(level.wallTop, lifted));
        faceGeoms.forEach(g => {
          if (g === geom || Math.abs(g.face.depth - face.depth) < 0.05) return;
          const end = Math.abs(g.loU - u) < 0.05 ? g.tops[0]
            : Math.abs(g.hiU - u) < 0.05 ? g.tops[g.tops.length - 1] : null;
          if (!end) return;
          top = Math.max(top, Math.min(own, end.top));
        });
        return top;
      };
      //
      // A SIDE IS A SEAM ONLY WHERE A FACE OF THIS PLANE MEETS IT (jb, 1 Dec
      // 2026, E1 of TIMBER: a white hairline up the main gable's shingles
      // from the porch's eave corner to the main rake). The main front wall
      // climbs into the gable beside the porch with nothing of its own plane
      // next to it: its end is ink only to the plate, and the stroke above
      // that wiped a white pixel up through the shingles of the gable behind.
      // With no face of this plane at a side, the stroke there stops where
      // that end's ink stops (cornerTopAt).
      // A gable carried on from this very wall (or the wall it carries on
      // from) is the same cladding running on, not a seam: no stroke there
      // either, or it wipes a white hairline up through the shared finish
      // (jb, 14 Dec 2026, the main front gable over TIMBER's bay, drawn now
      // rather than hidden behind the back wall).
      const twin = g => (g.face.wall && (g.face.wall.gableOf === wall.id || (wall.gableOf && wall.gableOf === g.face.wall.id)));
      const sideSeamTop = (u, side, top) => {
        const beside = faceGeoms.filter(g => g !== geom
          && Math.abs(g.face.depth - face.depth) < 0.05
          && Math.abs((side < 0 ? g.hiU : g.loU) - u) < 0.05);
        return beside.length && !beside.some(twin)
          ? top : Math.min(top, Math.max(floor, cornerTopAt(u, top)));
      };
      const haloL = sideSeamTop(loU, -1, tops[0].top);
      const haloR = sideSeamTop(hiU, 1, tops[tops.length - 1].top);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(xa, yFoot);
      ctx.lineTo(xa, Y(haloL));
      ctx.moveTo(X(tops[0].u), Y(tops[0].top));
      tops.slice(1).forEach(s => ctx.lineTo(X(s.u), Y(s.top)));
      ctx.moveTo(xb, Y(haloR));
      ctx.lineTo(xb, yFoot);
      ctx.strokeStyle = C.face; ctx.lineWidth = 1;
      ctx.stroke();
      // AND ALONG THE FOOT WHERE A WALL IN THIS PLANE CARRIES ON BELOW IT.
      // Movie, 10 Oct, on E1 of a traced MOD BILEVEL: "these walls line up,
      // can we make the 'blend' so this line doesn't show" -- the stair
      // hood's front standing on the entry's front, one face, with a level
      // datum peeping through the half pixel where the two fills meet. Only
      // there: a foot with nothing of its own plane under it is a sill.
      const near = (a, b) => Math.abs(a - b) < 0.05;
      faceGeoms.forEach(g => {
        if (g === geom || !near(g.face.depth, face.depth) || !(g.floor < floor - SAME_POINT_FT)
          || g.face.level.wallTop < floor - 0.02) return;
        const a = Math.max(loU, g.loU), b = Math.min(hiU, g.hiU);
        if (b - a < SAME_POINT_FT) return;
        // Wider than the ink, so the lower wall's own top edge goes under too.
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(X(a), yFoot);
        ctx.lineTo(X(b), yFoot);
        ctx.stroke();
      });
      ctx.restore();
      // THE FACE'S OWN OUTLINE STAYS THE CURRENT PATH, for the finish clip
      // below, which reads it.
      ctx.beginPath();
      ctx.moveTo(xa, yFoot);
      tops.forEach(s => ctx.lineTo(X(s.u), Y(s.top)));
      ctx.lineTo(xb, yFoot);
      ctx.closePath();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
      // ── AND WHAT THE WALL IS CLAD IN GOES ONTO THAT FILL ──────────────
      //
      // CLIPPED TO THE FACE'S OWN POLYGON, which is still the current path --
      // so the hatch follows the roof underside into the gable without the
      // pattern knowing anything about roofs, and a face standing behind
      // another is covered by that one's fill in the ordinary way. Occlusion
      // here is paint ORDER, the same as everywhere else on an elevation.
      //
      // OFF UNLESS ASKED. Movie's finishes are the Real Estate Layout's
      // subject; the construction elevations are line work, and a hatch on
      // them would be a change to every sheet in the set that nobody ordered.
      // One opt, so turning them on for MODEL later is one word.
      if (opts && opts.finishes) paintFaceFinish(geom);
      // The wall finish runs into the soffit triangle: end verticals stop
      // at the plate, only the top profile follows the roof underside.
      //
      // AND THEY START ABOVE A SHEET THAT COVERS THEIR FOOT, which is the
      // 26 Sep reading; the note at `roofClippedFoot` has it and why the
      // fill's own edge cannot be left to do the job.
      //
      // A HAIR INSIDE THE END, not on it. An end vertical stands on the face's
      // own corner, and a ray cast from a corner lands on the neighbouring
      // sheet's boundary where inside-or-out is a coin toss -- the same reason
      // the roof-edge pass probes at `tp` rather than at `t`, written there in
      // full. Two hundredths of a foot is a quarter of an inch and cannot
      // reach past anything.
      const nudge = Math.min(0.02, (hiU - loU) / 4);
      const footAt = (u, top) => (worldAt
        ? roofClippedFoot(worldAt(u), face.depth, floor, top) : floor);
      // ── EXCEPT WHERE THE CORNER ITSELF CLIMBS ─────────────────────────
      //
      // Movie, 23 Oct, E3 of the clipped gable: "i marked in red where the
      // 45 corner crease in the wall should be" -- a vertical from the plate
      // up to the rake, at the corner where the gable wall turns 45. Both
      // walls there climb: the gable wall ends 6 ft up its rake and the 45
      // wall starts at the same height under the same roof, so their corner
      // is a crease the whole way up, and the plate cap drew none of it.
      //
      // THE CAP IS FOR THE SOFFIT TRIANGLE, and it stays for that: at an
      // ordinary gable corner the wall next door is an eave wall at the
      // plate, and the foot or so of rake above the corner is the eave's
      // soffit, not a seam. So the corner rises only as far as the wall
      // sharing it also rises -- the plate where the neighbour is an eave
      // wall, the roof where it is a gable wall too.
      // AND UNDER A RAISED HEEL the corner climbs with the wall to the soffit
      // (Movie, 29 Oct): there is no soffit triangle there, only the wall.
      //
      // AND UP A STEP IN THE GABLE WALL, TO THE ROOF (jb, 14 Nov 2026, a
      // front wall stepped back a foot for its last six: "the front gable
      // and the further back gable ... the front line should go up to the
      // bottom roof"). The gable end stepped is two gable walls a foot
      // apart, and the front one's edge is a corner the whole way up to
      // the rake's underside -- the parallel wall behind it climbs the same
      // rake, so the corner climbs with it, as the 45 above does.
      // cornerTopAt is defined above, before the face's own-colour stroke.
      const topL = cornerTopAt(loU, tops[0].top);
      const topR = cornerTopAt(hiU, tops[tops.length - 1].top);
      const footL = footAt(loU + nudge, topL);
      const footR = footAt(hiU - nudge, topR);
      // ── NO SEAM WHERE THE WALL CARRIES ON IN THE SAME PLANE ───────────
      //
      // Movie, 4 Oct, on E1 of a MODIFIED BILEVEL: "see that LINE in the
      // wall it looks like there the entry area is / main floor. we need to
      // remove that line". The house's front (its fill wall and MAIN's wall
      // over it) and the entry's tall front are separate records meeting at
      // one corner-less point on one face, and each drew its own end there.
      // An end is a corner only where the face stops: if faces in the same
      // plane abut it and, with the floor bands between them, cover the whole
      // height of this end, the cladding runs straight across.
      // HOW HIGH A NEIGHBOUR IN THIS PLANE COVERS THIS END: up to its plate,
      // or its own top there where it climbs past it. EXCEPT A GABLE PIECE
      // (jb, 18 Dec 2026, TIMBER E2: the stucco column's thick edge "missing
      // in that location", from the porch roof up to the cap). A porch
      // roof's little gable standing on the column's wall line, past its
      // end, is a piece of that wall's plane whose storey is the upper one:
      // its level's plate is the 2nd floor's (19'-5"), but the piece itself
      // stops under its own rake (8'-8 3/4" there). Read as reaching the
      // plate it covered the column's end all the way up, and the corner
      // line went missing. A piece covers only to its own top.
      const neighbourTopAt = (g, side, top) => {
        const theirs = side < 0 ? g.tops[g.tops.length - 1].top : g.tops[0].top;
        return g.face.gablePiece ? Math.min(theirs, top) : Math.max(g.face.level.wallTop, Math.min(theirs, top));
      };
      const carriesOn = (u, side, foot, top) => {
        const near = (a, b) => Math.abs(a - b) < 0.05;
        const cover = faceGeoms
          .filter(g => g !== geom && near(g.face.depth, face.depth)
            && (side < 0 ? near(g.hiU, u) : near(g.loU, u)))
          // AND ON UP INTO THE HEEL, WHERE THE NEIGHBOUR CLIMBS TOO (jb, 1 Dec
          // 2026, TIMBER E4: "there is a little line where 2 edges meet both
          // are stucco should blend (maybe eave height?"). Two walls in one
          // plane, both climbing 3 1/2" past the plate to a raised heel: the
          // neighbour covered this end only to its PLATE, so the shared edge
          // drew from the plate (+18'-5") to the heel as a tick. The
          // neighbour covers up to its own top at this end. Where the two
          // wear different finishes the joint is a SEAM, drawn thin by
          // finishSeamsAt below, not a corner.
          .map(g => ({ lo: g.floor, hi: neighbourTopAt(g, side, top) }))
          // A floor band reaching into the neighbour's side of u.
          .concat(rimBands.filter(b => near(b.depth, face.depth) && (side < 0
            ? b.lo < u - 0.05 && b.hi >= u - SAME_POINT_FT
            : b.hi > u + 0.05 && b.lo <= u + SAME_POINT_FT))
            .map(b => ({ lo: b.bottom, hi: b.top })))
          .sort((a, b) => a.lo - b.lo);
        // THE STRETCHES NOTHING CARRIES ON ACROSS, not all-or-nothing. Movie,
        // 4 Oct, on E1 of a BILEVEL + GARAGE: the entry's edge drew full height
        // because the house front beside it had no floor band for one foot
        // of it -- a foot that stands behind the garage anyway. The end is a
        // corner only where it is uncovered, so only there is it drawn.
        const open = [];
        let reach = foot;
        for (const c of cover) {
          if (c.hi <= reach) continue;
          if (c.lo > reach + 0.02) open.push([reach, Math.min(c.lo, top)]);
          reach = Math.max(reach, c.hi);
          if (reach >= top - 0.02) break;
        }
        if (reach < top - 0.02) open.push([reach, top]);
        return open.filter(([lo, hi]) => hi - lo > SAME_POINT_FT);
      };
      const endL = topL - footL > SAME_POINT_FT ? carriesOn(loU, -1, footL, topL) : [];
      const endR = topR - footR > SAME_POINT_FT ? carriesOn(hiU, 1, footR, topR) : [];
      // ── A THIN LINE WHERE TWO FINISHES MEET IN ONE PLANE ─────────────
      //
      // jb, 1 Dec 2026, TIMBER E2: "we should put a light /thin line to
      // seperate the stucco from the siding. maybe not as thick as that
      // small line up top where the top of the seam would be." Where a wall
      // carries straight on into its neighbour (carriesOn) there is no
      // corner, but if the two wear different finishes at a height the
      // joint is a seam. Asked every few inches up the stretch the
      // neighbour covers; the stretches where the skins differ are drawn in
      // the light pen, after the outline. The same joint up at the heel used
      // to draw heavy for its last 3 1/2" (the "small line up top"): it is
      // the same seam and now draws the same thin line.
      const finishSeamsAt = (u, side, foot, top) => {
        const near = (a, b) => Math.abs(a - b) < 0.05;
        const mine = faceLines(geom);
        faceGeoms.forEach(g => {
          if (g === geom || !near(g.face.depth, face.depth)
            || !(side < 0 ? near(g.hiU, u) : near(g.loU, u))) return;
          const next = faceLines(g);
          // DOWN TO THE SILL, NOT THE FLOOR (jb, 6 Dec 2026, TIMBER E2: the
          // stucco column's edge "missing at floors"). Both claddings run on
          // down past the floor line over the floor package to their sill
          // (paintFaceFinish), so the seam between them does too; stopped
          // at the floor it left the strip at each floor line open.
          const lo = Math.max(Math.min(foot, mine.sill), Math.min(g.floor, next.sill));
          const hi = Math.min(top, neighbourTopAt(g, side, top));
          if (hi - lo <= SAME_POINT_FT) return;
          const n = Math.max(2, Math.ceil((hi - lo) / 0.25));
          const runs = [];
          let run = null;
          for (let k = 0; k < n; k += 1) {
            const a = lo + (hi - lo) * k / n, b = lo + (hi - lo) * (k + 1) / n;
            const e = (a + b) / 2;
            if (sameSkin(skinAtFt(wall, e, mine), skinAtFt(g.face.wall, e, next))
              || seamsDrawn.some(d => near(d.u, u) && near(d.depth, face.depth)
                && e > d.lo && e < d.hi)) { run = null; continue; }
            if (!run) { run = [a, b]; runs.push(run); }
            run[1] = b;
          }
          const owner = g.face.depth > face.depth && !faceHidden(g) ? g : geom;
          if (!seamsOf.has(owner)) seamsOf.set(owner, []);
          runs.filter(([a, b]) => b - a > SAME_POINT_FT).forEach(([a, b]) => {
            seamsDrawn.push({ u, depth: face.depth, lo: a, hi: b });
            seamsOf.get(owner).push({ u, lo: a, hi: b });
          });
        });
      };
      if (topL - footL > SAME_POINT_FT) finishSeamsAt(loU, -1, footL, topL);
      if (topR - footR > SAME_POINT_FT) finishSeamsAt(hiU, 1, footR, topR);
      // NOR A TOP WHERE A WALL OF THIS PLANE STANDS ON IT: the hood's front
      // on the entry's (the foot note above). Equal depths paint in either
      // order, so the top that would show is left out, not covered over.
      const standsOn = (a, b) => faceGeoms.some(g => g !== geom
        && Math.abs(g.face.depth - face.depth) < 0.05
        && Math.abs(g.floor - a.top) < 0.02 && Math.abs(g.floor - b.top) < 0.02
        && g.loU <= Math.min(a.u, b.u) + SAME_POINT_FT && g.hiU >= Math.max(a.u, b.u) - SAME_POINT_FT)
        // THE SEAM RULE AT THE FLOOR: a floor band on this wall's head with
        // one skin over and under it is the same surface going on up, and
        // the plate line under the band is no line. Two skins, and the
        // band is the joint between them, drawn.
        || rimBands.some(band => band.oneSkin
          && Math.abs(band.depth - face.depth) < 0.05
          && Math.abs(band.bottom - a.top) < 0.02 && Math.abs(band.bottom - b.top) < 0.02
          && band.lo <= Math.min(a.u, b.u) + SAME_POINT_FT && band.hi >= Math.max(a.u, b.u) - SAME_POINT_FT);
      ctx.beginPath();
      endL.forEach(([lo, hi]) => { ctx.moveTo(xa, Y(lo)); ctx.lineTo(xa, Y(hi)); });
      ctx.moveTo(X(tops[0].u), Y(tops[0].top));
      tops.slice(1).forEach((s, i) => (s.jump || standsOn(tops[i], s)
        ? ctx.moveTo(X(s.u), Y(s.top)) : ctx.lineTo(X(s.u), Y(s.top))));
      endR.forEach(([lo, hi]) => { ctx.moveTo(xb, Y(hi)); ctx.lineTo(xb, Y(lo)); });
      // ── AND NO WALL FACE LINES ITS OWN BASE ──────────────────────────
      //
      // Movie, 26 Sep, on E1 and E4 of a 2 STOREY + GARAGE + ROOM OVER,
      // after the sill plate was painted: "there is still a gap where the
      // garage sill plate should be (i think its the sill plate location)".
      //
      // THE PLATE IS PAINTED. It is OUTLINED, which is a different thing.
      // Read off the tape at the garage on that build's E4:
      //
      //     fill   seq 8   u -46..-19   e -1.1729..-1.0479   the plate, C.face
      //     stroke seq 12  u -46..-19   e -1.1729            top of concrete, w1
      //     stroke seq 56  u -46..-19   e -1.0479            THIS LINE, w1.25
      //
      // -- two horizontals 1 1/2" apart with white between them, the lower
      // one lighter than the upper. Filled or not, a strip bracketed by two
      // lines reads as a slot, and at 1.25 against the concrete's 1 the
      // bracket is heavier than the thing it brackets.
      //
      // THE RIM BAND ALREADY HAS THIS RULE and says why: it is "part of the
      // house face -- white like the walls, no banding line". A garage wall
      // is the same case one storey down. What is under it is the sill plate
      // and then concrete; the siding runs over both to the top of the pour,
      // and the top-of-concrete line already terminates the wall. There is
      // one line there on a real building, and the concrete draws it.
      //
      // ── AND THE HOUSE DOES NOT KEEP ONE EITHER, WHICH IS NEW ─────────
      //
      // This branch used to read `if (!face.garage)`, under a paragraph
      // headed THE HOUSE KEEPS ITS LINE: a house face's floor was called a
      // STOREY line, "the line a drafter expects at a floor level". IT WAS
      // NEVER ON THE SHEET. The rim-band fill was painted after every face
      // and bleeds 1px above floorTop, so it covered this 2px line along its
      // whole length -- for as long as both have existed. Two rules, one
      // strip, and the one that ran second won without either saying so.
      //
      // IT SURFACED THE MOMENT THE BAND WENT INTO THE DEPTH-SORTED PASS (see
      // the rim-band note there, and the cladding it was covering). Measured
      // on repro-garage-house E2 the instant the order changed: two full
      // width horizontals inside the house body where there had been none,
      // at e 0.023 and e 9.148 -- MAIN FL and 2ND FL, drawn right across the
      // facade. garage-elevation-occlusion.spec.js counted them.
      //
      // MOVIE SAW BOTH DRAWINGS AND CHOSE, 28 Sep: *"we don't want to show
      // those horizontal lines on the house, only off to the side of the
      // house (for the user to visualize where the floors are located"*, and
      // *"on the side of the house is sufficient"*. The faint level datums
      // that run past the house each way are that, and they already exist.
      //
      // SO THE TWO CASES ARE ONE CASE and the condition goes with the line:
      // no wall face closes its outline along its own foot, house or garage.
      // What terminates a wall at the bottom is what it stands on -- the top
      // of the pour under a garage, the band's own white under a house.
      //
      // WHAT WENT WITH IT. The removed sub-path carried a note, "AND IT
      // STARTS WHERE IT STARTS": it named both its ends rather than
      // inheriting the pen from the right-hand vertical, because
      // `roofClippedFoot` had moved that vertical's end to `footR` and the
      // storey line came out of a fresh twoStorey-garage E1 as (16.00,
      // 10.577) -> (-16.00, 9.152), leaning a foot and a half across the
      // front of the house. Kept here because the lesson outlives the line:
      // a sub-path that inherits the pen is a sub-path another change can
      // bend without touching it.
      ctx.stroke();
      const wallLen = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
      if (wallLen < SAME_POINT_FT) return;
      const du = (u2 - u1) / wallLen;
      // An end seen end on hangs none of its wall's openings: they are in
      // the wall's long faces, which this view does not show.
      // A WINDOW RUNNING ON PAST THIS WALL'S TOP OR FOOT (jb, 2 Dec 2026) is
      // drawn here only as far as this wall goes, and the wall it runs into
      // draws the rest as a BORROWED piece, its jambs run on down across the
      // floor band between ("no floor band in the window area", jb), which
      // its fill covers. Neither piece draws the edge it does not
      // own: no head line where the glass goes on up, no sill where it goes
      // on down, so the two read as one opening.
      const piecesHere = stackedPieces.get(String(wall.id)) || [];
      const ownPiece = f => piecesHere.find(p => p.own && p.f === f) || null;
      const borrowedHere = piecesHere.filter(p => !p.own).map(p => ({ ...p.f, wallId: wall.id,
        offset: p.offset, width: p.width, sillHeight: p.sill, headHeight: p.head, stackPiece: p }));
      if (!wall.endCapOf) [...env.fenestrations().filter(f => f.wallId === wall.id), ...borrowedHere].forEach(f => {
        const piece = f.stackPiece || ownPiece(f);
        const uc = u1 + du * f.offset;
        const half = Math.abs(du) * f.width / 2;
        const ox = X(Math.max(uc - half, uMin)), ow = X(Math.min(uc + half, uMax)) - ox;
        if (ow <= 0) return;
        const head = f.stackPiece ? f.headHeight : f.headHeight > 0 ? f.headHeight : HEAD_FT;
        const sill = f.stackPiece ? f.sillHeight : windowSillFt(f, SILL_FT);
        const top = Math.min(floor + head + (f.type === 'door' ? doorRiseFt(f) : 0), level.wallTop);
        // ── A DOOR STANDS ON WHAT IS ACTUALLY UNDER IT ──────────────────
        //
        // Movie, 26 Sep, on the elevation once the bucks were drawn: "why is
        // there an extra line in door buck? looks like top of sill plate
        // location (marked red arrows) and we should put the exterior
        // 'mandoor's thresholds at 1/2" (to avoid the bottom line not showing
        // like marked in green) and usually there is one on exterior doors".
        //
        // TWO THINGS, AND BOTH ARE THIS ONE EXPRESSION. It read `floor` for
        // every door: the wall's own floor, which for a garage wall is the
        // top of its sill plate.
        //
        // THE EXTRA LINE IS THE WALL'S FILL, ENDING. Over a buck the concrete
        // is notched away and the door stopped at the plate, so between the
        // two -- nine and a half inches on a drive-thru twoStorey-garage --
        // the wall's own fill edge stood against bare ground with nothing
        // drawn on it. `C.face` and the page's ground are not the same white,
        // so the seam reads as a line at exactly the height Movie named.
        // A DOOR IN A BUCK GOES DOWN TO THE SLAB: the buck is formed so the
        // door can, and the slab poured over it is what the door closes onto.
        //
        // AND AN EXTERIOR DOOR STANDS ON A THRESHOLD, which is the other
        // half: with the bottom AT the floor its line lands exactly on the
        // wall's own base line and there is nothing to see. Half an inch is
        // the detail as well as the fix -- an exterior door has a sill under
        // it. An OVERHEAD door does not: it seals to the slab, which is why
        // `f.garage` takes none.
        const buck = f.type === 'door' && face.garage
          ? bucks.find(b => b.id === f.id) : null;
        const rise = f.type === 'door' ? doorRiseFt(f) : 0;
        const stands = buck
          ? garageConcreteTop(env, fdn, face.garage) - buck.open + rise : floor + rise;
        const reaches = f.type !== 'door' ? floor + sill
          : stands + (f.garage || isDoorOpening(f) ? 0 : DOOR_THRESHOLD_IN / 12);
        // ── AND IT REACHES BELOW ITS OWN WALL ONLY WHERE NOTHING IS IN
        //    FRONT OF IT ───────────────────────────────────────────────
        //
        // Movie, 26 Sep, circling the back of a 2 STOREY + GARAGE: *"the garage
        // door buck is showing on the HOUSE FOUNDATION at the back"*, and the
        // diagnosis with it -- *"its like the house is transparent or the door
        // buck lines are going in front of the house"*.
        //
        // A DOOR IN A BUCK HANGS BELOW ITS WALL. Since the expression above, a
        // garage door stands on the slab, which is 9 1/2" under the floor its
        // own face stands on. On the garage's own elevation that is the point:
        // you look into the buck. On the BACK it is nine and a half inches of
        // door hanging below the wall it belongs to.
        //
        // AND THAT STRIP IS THE FOUNDATION'S, ALREADY PAINTED. Occlusion on an
        // elevation is not a rule, it is the ORDER -- far first, each opaque
        // surface covering what it stands in front of -- and this painter lays
        // every foundation down before any wall face. So a far door dipping
        // below its wall lands on top of a near house's concrete, which was
        // painted twenty passes earlier and cannot cover it. Measured on
        // repro-movie-garage-2storey E3 at u -6:
        //
        //     seq  8  the HOUSE's concrete    e -2.3433..-1.3017
        //     seq  9  the HOUSE's sill plate  e -1.3017..-1.0517
        //     seq 24  the GARAGE's door       e -1.8433..5.9483   <- over both
        //
        // ONLY THE DIP IS ASKED, and that is what keeps this from being a
        // second occlusion rule: everything at or above the face's own floor
        // is covered by the nearer face painted after it, which is the order
        // working as intended. What hangs below it has nothing coming later.
        const dips = reaches < floor - SAME_POINT_FT;
        const infront = dips && exposed.some(o => o.depth > face.depth + 1
          && o.lo < uc + half - 0.05 && o.hi > uc - half + 0.05);
        const bottom = piece && !piece.hasSill ? floor + Math.min(0, piece.bandSill || 0) : infront ? floor : reaches;
        // ── AND AN EXTERIOR DOOR KEEPS ITS SIX INCHES BARE ─────────────
        //
        // See DOOR_SILL_BARE_IN. HUNG OFF `reaches`, which is the door's own
        // bottom -- the half-inch threshold on a house door -- so the strip
        // follows the door up a storey without being told where the floor is.
        // On the main floor that puts it across the top of the rim band,
        // which is exactly where the stone had just started reaching.
        //
        // HOUSE DOORS ONLY, which is his answer asked: *"House exterior doors
        // only"*. A garage's man door and its overhead door stand on a slab
        // with no rim band under them and no deck coming to them.
        //
        // OFF THE SAME SWITCH AS THE CLADDING. The strip is a hole IN the
        // cladding; on a construction elevation there is no cladding for it
        // to be a hole in, and those sheets are line work nobody asked to
        // change. Say the word and it goes on both.
        if (opts && opts.finishes && f.type === 'door' && !face.garage && !f.garage && !isDoorOpening(f)) {
          const trimHalf = half + Math.abs(du) * doorTrimFt(f);
          const bx0 = X(Math.max(uc - trimHalf, uMin));
          const bx1 = X(Math.min(uc + trimHalf, uMax));
          // ONLY OVER THE CLADDING (jb, 1 Dec 2026, a side door set 14"
          // down with FROM FLOOR: "what's that white mark under the door
          // threshold?"). The strip is a hole in the siding; below the
          // face's sill is the foundation, with no siding to leave bare, so
          // the strip stops there -- and a sliver under an inch is none.
          const bare = reaches - DOOR_SILL_BARE_IN / 12;
          const clad = faceSillFt(env, face, stack);
          const stop = Math.max(bare, clad);
          if (bx1 - bx0 > 0 && reaches - stop >= 1 / 12) {
            ctx.fillStyle = C.face;
            ctx.fillRect(bx0, Y(reaches), bx1 - bx0, (reaches - stop) * pxPerFt);
            if (bare >= clad) {
              ctx.strokeStyle = INK; ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(bx0, Y(bare));
              ctx.lineTo(bx1, Y(bare));
              ctx.stroke();
            }
          }
        }
        // ITS FRAME, MULLIONS AND COLOURS (jb, 28 Nov 2026; drawing-format
        // resolveOpeningLook): the frame at its own width always, and the
        // colours where the elevation wears its finishes.
        const DFL = window.DraftDrawingFormat;
        const look = DFL && DFL.resolveOpeningLook
          ? DFL.resolveOpeningLook(env.openingLook ? env.openingLook() : undefined, f, { exterior: true }) : null;
        // AN OPENING (jb, 8 Dec 2026) has no door and no frame: the dark of
        // the hole, square or arched, and its outline.
        if (isDoorOpening(f) && !piece) {
          ctx.fillStyle = C.recess;
          ctx.strokeStyle = INK; ctx.lineWidth = 1;
          ctx.beginPath();
          openingOutlinePath(ctx, f, ox, ox + ow, Y(top), Y(bottom), pxPerFt);
          ctx.fill();
          ctx.stroke();
          if (f.type === 'door' && window.DraftFenLabels && showDoorTags
            && !(uc - half < uMin - SAME_POINT_FT || uc + half > uMax + SAME_POINT_FT)) {
            const doorLabel = window.DraftFenLabels.fenLabelForOpening(f, { heightFt: head, units: env.units });
            if (doorLabel) {
              drawSizeTag(ctx, f, doorLabel, { x: ox + ow / 2, y: (Y(top) + Y(bottom)) / 2, roomPx: ow,
                tallPx: (top - bottom) * pxPerFt, du, pxPerFt }, opts, C);
            }
          }
          return;
        }
        // A WINDOW WITH A SLOPED TOP (jb, 11 Dec 2026): its head runs from
        // one shoulder to the other (geometry-2d windowHeadDropFt), the frame
        // and glass following it. A piece of a window run on into the next
        // wall keeps the square drawing below.
        const rake = f.type === 'window' && !piece && geo() && geo().windowRakeOf ? geo().windowRakeOf(f) : null;
        if (rake && rake.sloped) {
          paintSlopedWindow(ctx, f, { ox, ow, uc, du, uMin, uMax, half, floor, bottom, top, level, look,
            coloured: !!(opts && opts.finishes && look), pxPerFt, X, Y, C, opts, showFenTags, env, sill });
          return;
        }
        const coloured = !!(opts && opts.finishes && look);
        ctx.fillStyle = coloured && f.type === 'door' && look.slabColour ? look.slabColour : C.recess;
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        ctx.fillRect(ox, Y(top), ow, (top - bottom) * pxPerFt);
        if (coloured) {
          // The frame band: round a window; up the jambs and over the head
          // of a door.
          const fw = Math.min((look.frameIn / 12) * pxPerFt, ow * 0.3, (top - bottom) * pxPerFt * 0.3);
          const yT = Y(top), hgt = (top - bottom) * pxPerFt;
          ctx.fillStyle = look.frameColour;
          ctx.fillRect(ox, yT, fw, hgt);
          ctx.fillRect(ox + ow - fw, yT, fw, hgt);
          if (!piece || piece.hasHead) ctx.fillRect(ox, yT, ow, fw);
          if (f.type === 'window' && (!piece || piece.hasSill)) ctx.fillRect(ox, yT + hgt - fw, ow, fw);
          ctx.fillStyle = INK;
        }
        if (!piece) ctx.strokeRect(ox, Y(top), ow, (top - bottom) * pxPerFt);
        else {
          ctx.beginPath();
          ctx.moveTo(ox, Y(top)); ctx.lineTo(ox, Y(bottom));
          ctx.moveTo(ox + ow, Y(top)); ctx.lineTo(ox + ow, Y(bottom));
          if (piece.hasHead) { ctx.moveTo(ox, Y(top)); ctx.lineTo(ox + ow, Y(top)); }
          if (piece.hasSill) { ctx.moveTo(ox, Y(bottom)); ctx.lineTo(ox + ow, Y(bottom)); }
          ctx.stroke();
        }
        const clipped = uc - half < uMin - SAME_POINT_FT || uc + half > uMax + SAME_POINT_FT;
        if (clipped) return;
        // A WINDOW IN PIECES TAGS ONCE (jb, 2 Dec 2026, of the basement
        // window run up into the main floor wall: "the window hole for the
        // basement on elevation isn't quite right"): in the middle of the
        // whole of it that shows -- head down to its sill, or to grade --
        // drawn by whichever piece that middle falls in.
        const tagAt = stackedTagSpot(piece, bottom, top);
        // ── AND A WINDOW SAYS ITS SIZE, IN THE MIDDLE OF THE GLASS ──────
        //
        // Movie, 28 Sep: *"on the elevations i'd like the window marked in
        // middle center of the window"*, with the size itself settled on the
        // plan the same afternoon -- *"36 X 42 width by height in inches"*,
        // *"(don't need the letter for the window)"*, *"i want it to match the
        // actual size of the window"*.
        //
        // THE RECORD'S SIZE, NOT THE DRAWN ONE. `top` above is clamped to the
        // wall plate -- a window that would poke through its own top plate is
        // drawn short -- and `bottom` moves for what stands in front. Neither
        // is what a framer orders. The label is `f.width` by the resolved head
        // less the resolved sill, which is the opening as the record has it,
        // and the same pair of defaults the drawing itself used a few lines
        // up rather than a second copy of them.
        //
        // HORIZONTAL, unlike the plan tag. On a plan the wall runs any which
        // way and the tag turns with it; an elevation's glass is always
        // upright, so there is nothing to turn to.
        // THE FIFTH OF THE FOUR, and it was mine. The tag on the PLAN hid
        // behind a guard exactly like this one and cost a morning; the plan
        // was given its script and this half was never given a voice. A
        // window draws, its glass draws, and the size simply is not there.
        //
        // GATED ON A WINDOW BEING PRESENT, so a section with no glass in it
        // stays quiet -- there is nothing to label and nothing is missing.
        if (f.type === 'window' && !window.DraftFenLabels && !warnedNoFenLabels) {
          warnedNoFenLabels = true;
          console.warn('cut-view: fen-labels.js is not loaded, so no window on '
            + 'any elevation carries its size tag -- the glass draws, the size '
            + 'does not.');
        }
        let windowTagLater = null;
        if (f.type === 'window' && window.DraftFenLabels && showFenTags && tagAt) {
          const sizeLabel = window.DraftFenLabels.fenLabel({
            type: 'window', widthFt: f.width,
            heightFt: piece && piece.whole ? piece.whole.head - piece.whole.sill : head - sill, units: env.units });
          if (sizeLabel) {
            // OFF THE SHEET IF IT WILL NOT FIT. A tag wider than the glass it
            // names, or taller than it, is not a smaller tag -- it is ink
            // across the neighbouring wall. Better absent than wrong.
            //
            // BUT A STEP SMALLER FIRST. A metric tag is two digits longer
            // than the inches it replaces (Movie, 1 Oct: "make text smaller
            // if necessary"), so it tries 9, 8 and 7 px before giving up --
            // never below 7, where a tag stops being read and starts being
            // texture.
            //
            // AND NOW NOT OFF THE SHEET AT ALL (jb, 4 Dec 2026): one that does
            // not fit at 7 px draws at 7 px on a paper backing, and the drafter
            // moves or sizes it from there -- see drawSizeTag.
            // OVER THE GLASS, NOT UNDER IT (jb, 15 Dec 2026, permit set:
            // the mullions ran through W 72 X 42). The frame, glass and
            // mullion lines below draw after this point, so the tag waits
            // for them and goes down last, backing and all.
            windowTagLater = () => drawSizeTag(ctx, f, sizeLabel, { x: ox + ow / 2, y: Y(tagAt.e), roomPx: ow,
              tallPx: tagAt.tall * pxPerFt, du, pxPerFt }, opts, C);
          }
        }
        // THE DOOR'S: D36, D36/24 on two panels, X 96 when it is not 80"
        // tall, 16' X 8' on a garage door -- the plan's own label, out of
        // fen-labels -- centred on the opening by the window's fit rule.
        if (f.type === 'door' && window.DraftFenLabels && showDoorTags) {
          const doorLabel = window.DraftFenLabels.fenLabelForOpening(f, {
            // A door stands on the floor: its height is its head, not a
            // window's head-less-sill (a door's stored sill is 0, which the
            // line above reads as "use the default window sill").
            heightFt: head, units: env.units });
          if (doorLabel) {
            // Last too, over the leaf and sidelight lines, as the window's.
            windowTagLater = () => drawSizeTag(ctx, f, doorLabel, { x: ox + ow / 2, y: (Y(top) + Y(bottom)) / 2, roomPx: ow,
              tallPx: (top - bottom) * pxPerFt, du, pxPerFt }, opts, C);
          }
        }
        const doorStyle = f.type === 'door' && !f.garage ? elevationDoorStyle(f) : null;
        if (doorStyle) {
          // ── A DOOR BY ITS STYLE (Movie, 1 Oct) ──────────────────────────
          //
          // Each is drawn inside the same opening the single fills, with the
          // hinge on the side the plan hangs it: the jamb at the wall's start
          // unless FLIP HINGE moved it. Lines, never strokeRect -- the
          // elevation harness's recording context cannot see a strokeRect,
          // and a detail nothing can measure is the one that quietly stops
          // being drawn (the mullion's lesson, below).
          const IN = pxPerFt / 12;
          const hingeU = uc + (f.hingeFlip === true ? 1 : -1) * du * f.width / 2;
          const latchU = uc - (f.hingeFlip === true ? 1 : -1) * du * f.width / 2;
          const hingeLeft = X(hingeU) <= X(latchU);
          const yt = Y(top), yb = Y(bottom);
          const xl = ox, xr = ox + ow;
          const seg = (x0, y0, x1, y1) => { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); };
          const frameLines = (x0, x1, inset) => {
            if (x1 - x0 <= inset * 2 || yb - yt <= inset * 2) return;
            seg(x0 + inset, yt + inset, x1 - inset, yt + inset);
            seg(x1 - inset, yt + inset, x1 - inset, yb - inset);
            seg(x1 - inset, yb - inset, x0 + inset, yb - inset);
            seg(x0 + inset, yb - inset, x0 + inset, yt + inset);
          };
          const knob = x => {
            const r = Math.max(1.5, 1.25 * IN);
            const ky = Y(Math.min(floor + rise + 3, (top + bottom) / 2));
            ctx.moveTo(x + r, ky);
            ctx.arc(x, ky, r, 0, Math.PI * 2);
          };
          const mid = (xl + xr) / 2;
          // ONE LEAF, from x0 to x1 with its hinge on the left or right: its
          // panels (a 4" frame round one panel, or HALF GLASS's glass, lock
          // rail and two panels) and its knob, out of geometry-2d's
          // doorLeafPartsFt -- the same pieces the 3D viewer builds (jb, 29
          // Nov 2026: "in 2D in 3D should match").
          const leafDraw = (x0, x1, hingeOnLeft, framed) => {
            const G2 = geo();
            const parts = G2.doorLeafPartsFt((x1 - x0) / pxPerFt, (yb - yt) / pxPerFt, {
              leaf: G2.doorLeafOf(f), framed,
              knobFt: Math.min(floor + rise + 3, (top + bottom) / 2) - bottom });
            const px = x => (hingeOnLeft ? x0 + x * pxPerFt : x1 - x * pxPerFt);
            const py = y => yb - y * pxPerFt;
            parts.panels.forEach(r => {
              const a = px(r.x0), b = px(r.x1), t = py(r.y1), u = py(r.y0);
              seg(a, t, b, t); seg(b, t, b, u); seg(b, u, a, u); seg(a, u, a, t);
            });
            knob(px(parts.knob.x));
          };
          ctx.beginPath();
          if (doorStyle === 'single') {
            // A flat slab with a round knob on the latch side; a HALF GLASS
            // leaf its glass and panels too.
            leafDraw(xl, xr, hingeLeft, false);
          } else if (doorStyle === 'french') {
            // Two leaves meeting at a stile, a knob each side of it.
            seg(mid - 0.75 * IN, yt, mid - 0.75 * IN, yb);
            seg(mid + 0.75 * IN, yt, mid + 0.75 * IN, yb);
            leafDraw(xl, mid, true, true);
            leafDraw(mid, xr, false, true);
          } else if (doorStyle === 'pocket') {
            // No knob: a recessed pull at the latch edge.
            const px = hingeLeft ? xr - 3 * IN : xl + 1 * IN;
            const py = Y(Math.min(floor + rise + 3, (top + bottom) / 2));
            seg(px, py - 3 * IN, px + 2 * IN, py - 3 * IN);
            seg(px + 2 * IN, py - 3 * IN, px + 2 * IN, py + 3 * IN);
            seg(px + 2 * IN, py + 3 * IN, px, py + 3 * IN);
            seg(px, py + 3 * IN, px, py - 3 * IN);
          } else if (doorStyle === 'barn') {
            // The slab hangs over the opening on an exposed track that runs
            // past the hinge jamb, where the door parks open.
            const trackY = Y(Math.min(top + 0.5, level.wallTop));
            const reach = ow + 2 * IN;
            const t0 = hingeLeft ? Math.max(X(uMin), xl - reach) : xl - 2 * IN;
            const t1 = hingeLeft ? xr + 2 * IN : Math.min(X(uMax), xr + reach);
            seg(t0, trackY, t1, trackY);
            seg(xl - 2 * IN, trackY, xl - 2 * IN, yb);
            seg(xr + 2 * IN, trackY, xr + 2 * IN, yb);
            const bar = hingeLeft ? xr - 3 * IN : xl + 3 * IN;
            const by = Y(Math.min(floor + rise + 3, (top + bottom) / 2));
            seg(bar, by - 9 * IN, bar, by + 9 * IN);
          } else if (doorStyle === 'slide') {
            // A framed patio unit: two glass panels and the stile where
            // they meet, the handle on the one that slides.
            frameLines(xl, xr, 2 * IN);
            seg(mid - 0.5 * IN, yt + 2 * IN, mid - 0.5 * IN, yb - 2 * IN);
            seg(mid + 0.5 * IN, yt + 2 * IN, mid + 0.5 * IN, yb - 2 * IN);
            frameLines(xl + 2 * IN, mid, 2 * IN);
            frameLines(mid, xr - 2 * IN, 2 * IN);
            const hx = hingeLeft ? mid - 3 * IN : mid + 3 * IN;
            const hy = Y(Math.min(floor + rise + 3, (top + bottom) / 2));
            seg(hx, hy - 4 * IN, hx, hy + 4 * IN);
          } else if (doorStyle === 'bypass') {
            // Two slabs overlapping at the middle, a pull at each outer edge.
            seg(mid - 0.5 * IN, yt, mid - 0.5 * IN, yb);
            seg(mid + 0.5 * IN, yt, mid + 0.5 * IN, yb);
            const py = Y(Math.min(floor + rise + 3, (top + bottom) / 2));
            seg(xl + 3 * IN, py - 3 * IN, xl + 3 * IN, py + 3 * IN);
            seg(xr - 3 * IN, py - 3 * IN, xr - 3 * IN, py + 3 * IN);
          } else if (doorStyle === 'garden') {
            // One unit, the same height: the door at the hinge side with the
            // wider frame, the fixed window beside it with the thinner one
            // and more glass, a mullion between.
            const split = geo().gardenSplitFt(f);
            const splitU = hingeU + (latchU - hingeU) * (split.doorFt / f.width);
            const sx = X(splitU);
            seg(sx, yt, sx, yb);
            const [doorL, doorR] = hingeLeft ? [xl, sx] : [sx, xr];
            const [winL, winR] = hingeLeft ? [sx, xr] : [xl, sx];
            leafDraw(doorL, doorR, hingeLeft, true);
            frameLines(winL, winR, 2 * IN);
          } else if (doorStyle === 'sidelight') {
            // THE LEAF AND ITS LIGHTS, the same height, a mullion at each
            // join: the leaf with the wide frame and its knob at the latch
            // edge, each light the thin frame and glass.
            const atS = sFt => X(hingeU + (latchU - hingeU) * (sFt / f.width));
            geo().sidelightPanelsFt(f).panels.forEach(p => {
              const a = atS(p.s0), b = atS(p.s1);
              const [x0, x1] = a <= b ? [a, b] : [b, a];
              if (p.s0 > SAME_POINT_FT) seg(a, yt, a, yb);
              if (p.kind === 'door') {
                leafDraw(x0, x1, hingeLeft, true);
              } else {
                frameLines(x0, x1, 2 * IN);
              }
            });
          }
          ctx.stroke();
        } else if (f.type === 'window') {
          // The unit's frame face inside the rough opening: a 2"-wide border
          // around the glazing.
          const inset = ((look ? look.frameIn : 2) / 12) * pxPerFt;
          // A piece of a window that runs on past its wall leaves the frame
          // open on the side it runs on: the glass goes on into the next.
          const capTop = !piece || piece.hasHead, capBot = !piece || piece.hasSill;
          const gTop = Y(top) + (capTop ? inset : 0);
          const glassH = Y(bottom) - (capBot ? inset : 0) - gTop;
          if (ow > inset * 3 && glassH > 0 && (piece || (top - bottom) * pxPerFt > inset * 3)) {
            if (!piece) ctx.strokeRect(ox + inset, Y(top) + inset, ow - inset * 2, glassH);
            else stackedGlassLines(ox + inset, ox + ow - inset, gTop, gTop + glassH, capTop, capBot);
            // A DOUBLE CASEMENT IS ONE WINDOW WITH TWO PANES -- Movie, 22 Sep:
            // *"1 window, with 2 window panes"*. So what divides them is a
            // MULLION inside the one frame, drawn at the same 2" as the frame
            // it is part of. Two openings side by side would be a different
            // building: two rough openings, two headers, and a stud between
            // them, which is not what he asked for and not what gets ordered.
            //
            // ONLY WHEN THERE IS ROOM FOR IT. At a sheet scale where the unit
            // is a few pixels wide a bar down its middle is a smear, and the
            // same `inset * 3` test the frame already makes is the one that
            // answers it -- the mullion needs a pane either side of it, so it
            // needs the frame's width again.
            //
            // TWO LINES RATHER THAN A strokeRect, and the reason is that the
            // harness can see them. proto/elevation-harness.js's recording
            // context implements strokeRect as a NO-OP -- the frame border
            // above is already invisible to it -- so a mullion drawn that way
            // could not be measured offline, and a rule nothing can measure is
            // the one that quietly stops being true. It is also how a mullion
            // meets its frame: the bar runs between the two, it does not sit
            // in the opening with its own cap top and bottom.
            //
            // A TRIPLE WEARS TWO (jb, 27 Nov 2026), at the thirds, each its
            // own stroke so a harness counts bars rather than paths. Each
            // pane needs the frame's width again, so the room test scales
            // with the panes.
            const panes = f.casement === 'triple' ? 3 : f.casement === 'double' ? 2 : 1;
            // THE MULLION STAYS 2" whatever the frame is (jb's FRAME WIDTH
            // is the frame's); in its own colour where colours show.
            const bar = (2 / 12) * pxPerFt;
            if (panes > 1 && ow > inset * 2 + bar * 1.5 * panes) {
              for (let k = 1; k < panes; k += 1) {
                const mx = ox + ow * k / panes;
                if (coloured) {
                  ctx.fillStyle = look.mullionColour;
                  ctx.fillRect(mx - bar / 2, gTop, bar, glassH);
                }
                ctx.beginPath();
                ctx.moveTo(mx - bar / 2, gTop);
                ctx.lineTo(mx - bar / 2, gTop + glassH);
                ctx.moveTo(mx + bar / 2, gTop);
                ctx.lineTo(mx + bar / 2, gTop + glassH);
                ctx.stroke();
              }
            }
          }
        }
        if (windowTagLater) windowTagLater();
      });
    };

    // ── A ROOF IS A SURFACE, AND IT JOINS THE PAINTER'S SORT ─────────────
    //
    // Movie, on an elevation of his own drawing: *"the roofs look
    // 'transparent'"*, and again over a marked-up screenshot: *"there are
    // still arrached garage lines showing (looks like some things are
    // 'tranparent')"*.
    //
    // THEY WERE. Every wall face here is FILLED before it is stroked and the
    // faces run far-first, so a nearer wall hides a farther one by simply
    // being painted over it. Roofs never joined that sort: the passes below
    // STROKE roof edges and fill nothing, and occlusion BY a roof was
    // hand-built one symptom at a time -- `roofClippedTop` lowers a wall's
    // top into a roof's band, `behindRoof` drops a roof edge, the joist band
    // asks the same question a third way. Each of those hides ONE thing.
    // Nothing hid the rest, so on Movie's own E1 the house's right corner ran
    // straight down through the garage's hip and the house's own hip end read
    // as open sky.
    //
    // A ROOF FACE PROJECTS TO A POLYGON like any other surface: `u` off the
    // cut's axis, elevation off `roofFaceRise`, which is LINEAR across a face
    // -- so the plan corners are the whole outline and nothing is sampled.
    // Filled at its depth in the same sort, it hides what stands behind it
    // and is hidden by what stands in front, under no rule of its own.
    //
    // ITS DEPTH IS ITS NEAREST CORNER. A roof face slopes, so it has no one
    // depth the way a wall does, and the sort wants a single key. The nearest
    // corner is the safe end: the only part of a sheet that lands on a wall's
    // paper is the part above that wall's plate, and a roof rises as it goes
    // BACK, so a sheet whose near edge clears a wall clears it everywhere
    // they meet. Keyed on the FAR corner instead, a garage roof would sit
    // behind the house wall it laps.
    //
    // EDGE-ON FACES DROP OUT BY THEIR OWN AREA. A gable roof seen from its
    // end throws both slopes onto one line -- every corner of a slope shares
    // a `u` with the corner above it and an elevation with the corner beside
    // it -- so there is no polygon to fill. The triangle between the rakes is
    // the gable END WALL, which `gableTopAt` already climbs and the wall pass
    // already fills, and that is the right answer rather than a gap: the
    // sheet really is edge on there.
    //
    // THE FASCIA COMES WITH IT, AS A BOARD RATHER THAN A NUDGE. The sheet's
    // own polygon stops at the eave LINE and the board hangs one fascia
    // below it, so a wall behind showed through a stripe that deep along
    // every eave -- the see-through, narrowed but not gone. Dropping the
    // eave corners instead was tried first and is wrong for a hip: moving a
    // corner down also swings the hip edge that leaves it, and the fill's
    // sloping edge came away from the drawn one by about two feet at the
    // eave. So the board is its own quad along each EAVE edge, decided by
    // the same `isEaveEdge` the silhouette's runs are grown by -- one answer
    // to what an eave is, for the pass that outlines the band and the pass
    // that fills it.
    const roofFills = [];
    if (facesByRoof) {
      facesByRoof.forEach((roofFaces, roof) => {
        const eaveTop = roofEaveElev(roof, stack, env);
        // The board's foot: this roof's own depth under the eave, which
        // runs below the bearing plate on a board deeper than standard.
        const base = eaveTop - roofFasciaFt(roof);
        const pitch = roof.pitch || 4;
        const lifts = heelLiftsFt(roof);
        roofFaces.forEach(face => {
          const poly = face.points || [];
          if (poly.length < 3) return;
          const pts = poly.map(pt => ({
            x: X(pt.x * axis.x + pt.z * axis.z),
            y: Y(eaveTop + geo().roofFaceRise(face, pt, pitch)),
            d: pt.x * dir.x + pt.z * dir.z,
          }));
          // Twice the signed area, in PIXELS: the question is "does this face
          // cover any paper", and a roof seen almost edge on at a rail
          // thumbnail's scale covers none.
          let area2 = 0;
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i], b = pts[(i + 1) % pts.length];
            area2 += a.x * b.y - b.x * a.y;
          }
          // NaN IS NOT A SMALL AREA, and it must not reach the sort: one
          // NaN key scrambles the whole paint order, so a degenerate face
          // would not merely go unfilled, it would put the walls down in the
          // wrong order. `Math.abs(NaN) < 4` is false, so the area test lets
          // it straight through.
          if (!Number.isFinite(area2)) return;
          const parts = [];
          // ── A GABLE END SEEN SQUARE ON IS A LINE, AND STILL OPAQUE ────
          //
          // Movie, 27 Sep, on the Real Estate elevations: "it looks like the
          // finishes are coming through the gable of lower roof". They were.
          //
          // A ROOF PLANE WHOSE RIDGE RUNS AWAY FROM THE VIEWER PROJECTS TO A
          // LINE. Both slopes of that gable came through here with `area2`
          // of exactly ZERO, were dropped as covering no paper, and left the
          // rake with nothing filled behind it -- so the wall beyond showed
          // through. Invisible until the day a wall had a hatch on it,
          // because a white wall behind a white roof is a white rake.
          //
          // WHAT IS REALLY THERE IS THE ROOF'S OWN THICKNESS, seen edge on:
          // the sheathing and the fascia under it, a band following the slope
          // from eave to ridge. That band is the two lines a drafter sees as
          // the rake, and it is as opaque as any other surface on the sheet.
          // Swept down from the projected line by the fascia, it is exactly
          // the strip between them.
          //
          // THE ORDER WAS NEVER THE PROBLEM. Measured on repro-garage-house's
          // E2: the roof's own depth is -8 and the walls it laps are -8 too,
          // and the tie rule twenty lines down already puts the wall first and
          // the roof over it. There was simply nothing to put over it.
          //
          // AND THE SAME TEST STILL SPARES A THUMBNAIL, which is what the old
          // one was for: at a rail seat's 2 px/ft this band is nine tenths of
          // a pixel, so a roof seen almost edge on still costs nothing there.
          if (Math.abs(area2) < 4) {
            const ends = pts.slice().sort((p1, p2) => p1.x - p2.x || p1.y - p2.y);
            const lo = ends[0], hi = ends[ends.length - 1];
            if (hi.x - lo.x < 1) return;   // truly edge on: no paper either way
            const drop = roofFasciaFt(roof) * pxPerFt;
            // ── AND ONE DEPTH PER STRETCH OF IT, NOT ONE FOR THE WHOLE BAND
            // (jb, 15 Dec 2026, TIMBER E2 / E4 on his permit set: a white gap
            // across the stucco column where the entry canopy meets it). The
            // canopy is notched round the two 1 ft stucco columns: between
            // them it stops at their inside faces, and only past them does it
            // run out 6" proud of their outside faces. Seen from the side it
            // is edge on, and the band took the depth of its nearest corner
            // -- the part 6" proud -- for its whole length, so the stretch
            // tucked in between the columns was painted over the near column
            // too, a blank strip across the stucco with no line round it (the
            // band's lines are asked point by point and were rightly hidden
            // there). Cut at every corner along the line, each stretch goes
            // down at its own nearest depth, so a nearer wall covers the
            // stretch that is behind it and the rest still laps over.
            const bandAt = x => {
              const t = hi.x - lo.x > 1e-9 ? (x - lo.x) / (hi.x - lo.x) : 0;
              return lo.y + (hi.y - lo.y) * t;
            };
            const nearestAt = x => {
              let best = -Infinity;
              for (let i = 0; i < pts.length; i++) {
                const a = pts[i], b = pts[(i + 1) % pts.length];
                if ((x - a.x) * (x - b.x) > 0) continue;
                const t = Math.abs(b.x - a.x) > 1e-9 ? (x - a.x) / (b.x - a.x) : 0;
                const d = a.d + (b.d - a.d) * Math.min(1, Math.max(0, t));
                if (d > best) best = d;
              }
              return best;
            };
            const cuts = [...new Set(pts.map(pt => pt.x).filter(x => x >= lo.x && x <= hi.x))]
              .sort((p, q) => p - q);
            const stretches = [];
            for (let i = 0; i + 1 < cuts.length; i++) {
              const x0 = cuts[i], x1 = cuts[i + 1];
              if (x1 - x0 < 1e-6) continue;
              const d = nearestAt((x0 + x1) / 2);
              if (!Number.isFinite(d)) continue;
              const last = stretches[stretches.length - 1];
              if (last && Math.abs(last.d - d) < 1e-6 && Math.abs(last.x1 - x0) < 1e-6) last.x1 = x1;
              else stretches.push({ x0, x1, d });
            }
            if (stretches.length > 1) {
              // Where a stretch stands nearer than the one beside it, the
              // step between them is a corner of the sheet seen end on: one
              // upright line down the band's thickness, drawn with the nearer
              // stretch so whatever stands nearer still covers it.
              stretches.forEach(({ x0, x1, d }, i) => {
                const y0 = bandAt(x0), y1 = bandAt(x1);
                const prev = stretches[i - 1], next = stretches[i + 1];
                const ends = [];
                if (prev && prev.d < d - 0.01) ends.push([{ x: x0, y: y0 }, { x: x0, y: y0 + drop }]);
                if (next && next.d < d - 0.01) ends.push([{ x: x1, y: y1 }, { x: x1, y: y1 + drop }]);
                roofFills.push({ depth: d, ends, parts: [[{ x: x0, y: y0 }, { x: x1, y: y1 },
                  { x: x1, y: y1 + drop }, { x: x0, y: y0 + drop }]] });
              });
              return;
            }
            parts.push([{ x: lo.x, y: lo.y }, { x: hi.x, y: hi.y },
              { x: hi.x, y: hi.y + drop }, { x: lo.x, y: lo.y + drop }]);
            const depthEdge = Math.max(...pts.map(pt => pt.d));
            if (!Number.isFinite(depthEdge)) return;
            // NO HATCH ON THIS ONE. What is drawn here is the roof's own
            // THICKNESS seen edge on -- the sheathing and fascia, a band a
            // fascia deep -- and a band of shingles a fascia deep is a smudge
            // that says nothing. The surface this belongs to is being seen
            // from the side; its covering is not visible at all.
            roofFills.push({ depth: depthEdge, parts });
            return;
          }
          parts.push(pts);
          // THE EAVE IS WHAT THE COURSES RUN PARALLEL TO, so the hatch needs
          // one -- and this loop is already finding them for the eave board.
          // The FIRST visible one is taken: a face has one eave in the ordinary
          // case, and where a hip gives two they are parallel, so either
          // answers the same frame.
          //
          // WHICH WAS MEASURED RATHER THAN ASSUMED. A mutant taking the LAST
          // one instead survives every check, over both repros and all four
          // elevations -- not a gap in the reading but an inert mutation:
          // every face with area on either house has exactly one visible eave,
          // so first and last are the same edge. `if (!eave)` is kept because
          // a stable rule beats an arbitrary one the day a face has two.
          let eave = null;
          for (let i = 0; i < poly.length; i++) {
            const a = poly[i], b = poly[(i + 1) % poly.length];
            const ea = eaveTop + geo().roofFaceRise(face, a, pitch);
            const eb = eaveTop + geo().roofFaceRise(face, b, pitch);
            const lift = eaveLiftOf(ea, eb, eaveTop, lifts);
            if (lift == null) continue;
            const xa = X(a.x * axis.x + a.z * axis.z);
            const xb = X(b.x * axis.x + b.z * axis.z);
            if (Math.abs(xb - xa) < 1) continue;   // this eave runs away from us
            if (!eave) eave = [{ x: xa, y: Y(eaveTop + lift) }, { x: xb, y: Y(eaveTop + lift) }];
            parts.push([
              { x: xa, y: Y(eaveTop + lift) }, { x: xb, y: Y(eaveTop + lift) },
              { x: xb, y: Y(base + lift) }, { x: xa, y: Y(base + lift) },
            ]);
          }
          // AND NO FALLBACK WHERE NO EAVE IS FOUND. One was written -- the two
          // lowest corners on the paper standing in for an eave, for a hip
          // face whose own eave runs away from the viewer -- and it was taken
          // out again because nothing can reach it. The two tests are very
          // nearly complementary: an eave rejected for running away
          // (|xb - xa| < 1) belongs to a face seen almost edge on, and such a
          // face has already gone down the `area2 < 4` branch above. Measured
          // over both repros and all four elevations, including the L-house's
          // hip: every face with area found an eave, four of four and two of
          // two, and deleting the fallback changed no drawing.
          //
          // A BRANCH NOTHING REACHES IS A BRANCH NOTHING CHECKS, which is this
          // session's recurring slip. If such a face ever does come through,
          // it draws plain -- which is what it did before any of this existed.
          const depth = Math.max(...pts.map(pt => pt.d));
          if (!Number.isFinite(depth)) return;
          roofFills.push({ depth, parts, roof, eave });
        });
      });
    }
    const paintRoof = ({ parts, roof, eave, ends }) => {
      ctx.fillStyle = C.face;
      parts.forEach(part => {
        ctx.beginPath();
        ctx.moveTo(part[0].x, part[0].y);
        for (let i = 1; i < part.length; i++) ctx.lineTo(part[i].x, part[i].y);
        ctx.closePath();
        ctx.fill();
      });
      if (ends && ends.length) {
        ctx.save();
        ctx.setLineDash([]);
        ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
        ctx.beginPath();
        ends.forEach(([p, q]) => { ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); });
        ctx.stroke();
        ctx.restore();
      }
      // ── AND WHAT THE ROOF IS COVERED IN GOES ONTO THAT FILL ─────────
      //
      // ASKED FOR WITH THE WALL FINISHES, off the same `opts.finishes`: a
      // sheet showing what a house is clad in and not what it is roofed in is
      // half an elevation, and the two are one decision a drafter makes.
      //
      // CLIPPED TO THE FACE ITSELF, which is `parts[0]` -- the eave boards
      // after it are the roof's edge seen from below and carry no shingles.
      // And the frame deliberately overhangs a triangular face at the ridge
      // (see frameFor), so the clip is what stops it.
      if (!opts || !opts.finishes || !eave || !roof) return;
      const RP = window.DraftRoofPatterns;
      const RT = window.DraftRoofTypes;
      if (!RP || !RT) {
        if (!warnedNoRoofPatterns) {
          warnedNoRoofPatterns = true;
          console.warn('cut-view: finishes were asked for, but roof-patterns.js '
            + 'or roof-types.js is not loaded -- every roof will draw plain.');
        }
        return;
      }
      const frame = RP.frameFor(parts[0], eave[0], eave[1], pxPerFt);
      if (!frame) return;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(parts[0][0].x, parts[0][0].y);
      for (let i = 1; i < parts[0].length; i++) ctx.lineTo(parts[0][i].x, parts[0][i].y);
      ctx.closePath();
      ctx.clip();
      RP.drawRoofing(ctx, frame, RT.roofingById(roof.roofing), { hatch: INK, minSpacingPx: C.minSpacingPx });
      ctx.restore();
    };
    const spanOf = face => ({
      lo: Math.max(Math.min(face.u1, face.u2), uMin),
      hi: Math.min(Math.max(face.u1, face.u2), uMax),
      depth: face.depth,
      levelId: face.level.id,
      top: face.level.wallTop,
      bottom: face.garage ? -Infinity : face.level.floorTop + hungBy(face.wall),
      // A wall hung off the storey below's ceiling (`hoodOf`) has no floor
      // package of this storey under it, so it lays no rim band.
      hood: !!face.wall.hoodOf,
    });
    const houseSpans = houseFaces.map(spanOf).filter(span => span.hi - span.lo >= 0.5);
    // ── AND A GARAGE IN FRONT IS SOMETHING NEARER ──────────────────────
    //
    // Movie, 25 Sep, marking the band in red on E1 and E4 of his own build:
    // "the main floor looks like it over 'overlayed' overtop of the attached
    // garage walls/door etc".
    //
    // houseFaces drops every garage face -- it was built for houseHi, where
    // dropping them is the point ("a garage hangs off grade and never carries
    // the house datums across its front") -- and houseSpans then inherited
    // that blindness. So the rim band, and the edges through it, asked "is a
    // nearer face covering this?" of a list the garage had been removed from,
    // and the answer was always no.
    //
    // Measured on E1 of his file. The garage's front wall is the NEAREST face
    // in the drawing and the house's rim band is filled straight over it:
    //
    //     seq 56  u  -4.0..20.0  e -1.05..8.10   the garage's face
    //     seq 61  u -16.0..16.0  e -1.07..0.03   the house's rim band, after
    //
    // -- twelve feet of the garage's wall and the head of its door, papered
    // over with the house's floor package.
    //
    // THE OCCLUSION QUESTION IS NOT THE DATUM QUESTION. A datum line is the
    // house's to carry or not; a rim band is a surface, and a surface is
    // hidden by whatever stands in front of it, whichever body that is. So
    // the bands are still BUILT from the house's faces -- a garage's floor
    // package is its own and sits at its own height -- while what HIDES them
    // is asked of every face on the drawing.
    const allSpans = faces.map(spanOf).filter(span => span.hi - span.lo >= 0.5);
    // The stretches of [lo, hi] that no nearer face covers. Returned as a
    // list because a face can be interrupted in the middle -- a garage
    // standing off a house's centre leaves a band either side of it.
    // `top`, where given, is the height the stretch has to be hidden up to:
    // a nearer face that stops below it hides only its own lower part, and
    // paint order already does that -- clipping the whole stretch for it is
    // how the OVER GARAGE floor band of a MODIFIED BILEVEL went missing over
    // its garage's lean-to, and the entry wall behind showed its top through
    // the gap (Movie, 4 Oct: "i also noticed a 'height' line that should be
    // removed").
    const uncovered = (lo, hi, depth, top = null) => {
      let parts = [{ lo, hi }];
      allSpans.filter(other => other.depth > depth + SAME_POINT_FT
        && (top == null || other.top >= top - SAME_POINT_FT)).forEach(other => {
        const next = [];
        parts.forEach(part => {
          if (other.hi <= part.lo + SAME_POINT_FT || other.lo >= part.hi - SAME_POINT_FT) { next.push(part); return; }
          if (other.lo > part.lo + SAME_POINT_FT) next.push({ lo: part.lo, hi: other.lo });
          if (other.hi < part.hi - SAME_POINT_FT) next.push({ lo: other.hi, hi: part.hi });
        });
        parts = next;
      });
      return parts.filter(part => part.hi - part.lo >= 0.5);
    };

    // ── FLOOR ASSEMBLY BANDS, AND THEY GO DOWN WITH THEIR OWN FACE ──────
    //
    // Each floor's rim (joists + sheathing) is part of the house face --
    // white like the walls, no banding line, keeping the vertical edges of
    // every visible face corner through the band. The bands are also read
    // back by the roof pass below, alongside the walls: between one storey's
    // plate and the next storey's floor there is no wall face, and a roof
    // behind the house at exactly that height would otherwise show through
    // the joist band.
    //
    // ── AND THE FACE'S OWN CLADDING RUNS DOWN OVER THEM ─────────────────
    //
    // Movie, 28 Sep, marking the strip under his front door in orange: *"the
    // stone should continue under the door"*. It runs from the sill, over
    // the plate and the rim -- and this fill used to be laid down AFTER
    // every face, so it put C.face back over the bottom of its own wall's
    // stone. Read off his E1 with the clip already fixed:
    //
    //     seq 45  u -16.0..16.0  e -2.173..3.827   the roundstone
    //     seq 90  u -16.0.. -4.0 e -1.073..0.027   the band, over it
    //
    // -- 1'-0 5/8" of stone painted and then papered over, the whole of the
    // rim, leaving only the 1 1/2" plate strip showing under the door.
    //
    // SO THE BAND JOINS THE DEPTH-SORTED PASS BELOW, at its own depth and
    // just ahead of the walls that STAND ON IT -- see the note there for why
    // the storey below has to go down first. A surface is hidden by whatever
    // is in front of it, and its own wall's cladding is one of those things;
    // paint ORDER is how this painter says that everywhere else. It also
    // puts the band in order against the ROOFS for the first time -- painted
    // last, it went over a garage roof standing in front of it, because
    // `uncovered` asks about faces and a roof is not one, and it washed out
    // the top of a garage's own corner line for the same reason.
    //
    // WHAT IS PAINTED IS WORKED OUT HERE AND THE EDGE PASS READS IT BACK.
    // The run is the house's own extent; the PARTS are what survived the
    // clip against whatever stands in front, and the two are different the
    // moment a garage laps the house.
    // THE SEAM RULE, READ ACROSS THE FLOOR: the walls standing over and
    // under this band, in its plane. One skin on both sides and the band
    // is the same surface carried on: with the finishes asked for, the
    // cladding is painted across it.
    const skinsAtBand = (level, part, depth) => {
      if (depth == null) return null;
      const skins = side => faces
        .filter(f => Math.abs(f.depth - depth) < 0.05
          && (side > 0 ? f.level.id === level.id
            : Math.abs(f.level.wallTop - level.floorBottom) < 0.02))
        .filter(f => { const s = spanOf(f); return s.hi > part.lo + 0.05 && s.lo < part.hi - 0.05; })
        // WHAT SHOWS AT THE BAND'S EDGE, bands included (skinAtFt): the
        // top of the wall under it, the foot of the wall over it.
        .map(f => {
          const geom = faceGeoms.find(g => g.face === f);
          if (!geom) return skinOf(f.wall);
          const lines = faceLines(geom);
          return skinAtFt(f.wall, side > 0 ? level.floorTop + 0.01 : lines.plate - 0.01, lines);
        });
      const above = skins(1), below = skins(-1);
      // A TALL WALL'S PIECE (`tall`, below) is the wall above carried down:
      // its own skin, whatever is under the floor line.
      if (part && part.tall) return above.length ? above[0] : null;
      if (!above.length || !below.length) return null;
      return new Set([...above, ...below]).size === 1 ? above[0] : null;
    };
    // THE STRETCHES OF A STOREY'S FACES IN ONE PLANE THAT STAND TALL
    // through its floor package, in elevation u.
    const tallUsAt = (level, depth) => faces
      .filter(f => f.level.id === level.id && !f.garage && !f.endCap && Math.abs(f.depth - depth) < 0.05)
      .flatMap(f => {
        const wall = f.wall;
        const spans = tallSpansOf(env, wall);
        if (!spans.length) return [];
        const len = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
        if (!(len > SAME_POINT_FT)) return [];
        const at = d => proj({ x: wall.start.x + (wall.end.x - wall.start.x) * d / len,
          z: wall.start.z + (wall.end.z - wall.start.z) * d / len }).u;
        const flo = Math.min(f.u1, f.u2), fhi = Math.max(f.u1, f.u2);
        return spans.map(sp => {
          const u1 = at(sp.a), u2 = at(sp.b);
          return { lo: Math.max(Math.min(u1, u2), flo), hi: Math.min(Math.max(u1, u2), fhi) };
        }).filter(r => r.hi - r.lo > SAME_POINT_FT);
      });
    const rimBands = [];
    const bandLevels = [];
    stack.floors.forEach(level => {
      const spans = houseSpans.filter(span => span.levelId === level.id && !span.hood);
      if (!spans.length) return;
      // Contiguous runs of face coverage — a level with two separate wings
      // wears two rim bands, not one across the gap between them.
      const runs = [];
      spans.slice().sort((a, b) => a.lo - b.lo).forEach(span => {
        const last = runs[runs.length - 1];
        if (last && span.lo <= last.hi + 0.5) last.hi = Math.max(last.hi, span.hi);
        else runs.push({ lo: span.lo, hi: span.hi });
      });
      const paintedOf = new Map();
      const bandFills = [];
      // ONE STRIP PER WALL PLANE, NOT ONE PER RUN (jb, 27 Nov 2026, E3/E4:
      // "at floor the fill sometimes goes to other type? how come"). A run
      // is every face of the storey end to end, and a jog -- a wall set
      // back a foot -- is in the same run. The whole run used to take the
      // NEAREST face's depth, so the seam rule read only that plane's
      // finish and painted it across the jog too: his siding ran through
      // the floor strip of a STUCCO DARK jog. So the run is cut where the
      // nearest wall standing over it changes depth, and each piece is a
      // band in its own plane, reading its own walls.
      const planesOf = run => {
        const over = spans.filter(span => span.hi > run.lo && span.lo < run.hi);
        const cuts = [...new Set([run.lo, run.hi, ...over.flatMap(span => [span.lo, span.hi])
          .filter(u => u > run.lo + SAME_POINT_FT && u < run.hi - SAME_POINT_FT)])].sort((a, b) => a - b);
        const pieces = [];
        for (let i = 0; i + 1 < cuts.length; i++) {
          const mid = (cuts[i] + cuts[i + 1]) / 2;
          const at = over.filter(span => span.lo <= mid && span.hi >= mid);
          const depth = at.length ? Math.max(...at.map(span => span.depth)) : null;
          // AND WHERE THE FINISH CHANGES IN ONE PLANE: a 2' stucco column
          // beside the siding is the same wall plane, so the piece is cut
          // there too and each side reads its own walls over and under.
          const skin = depth == null ? undefined
            : skinsAtBand(level, { lo: cuts[i], hi: cuts[i + 1] }, depth);
          const last = pieces[pieces.length - 1];
          if (last && (depth == null
            || (Math.abs(last.depth - depth) < 0.05 && last.skin === skin))) last.hi = cuts[i + 1];
          else pieces.push({ lo: cuts[i], hi: cuts[i + 1], depth, skin });
        }
        // A gap with no face over it (under half a foot -- see `runs`)
        // that opens the run goes with the piece after it.
        if (pieces.length > 1 && pieces[0].depth == null) pieces[1].lo = pieces.shift().lo;
        if (pieces.length === 1 && pieces[0].depth == null)
          pieces[0].depth = Math.max(...over.map(span => span.depth));
        // A sliver under half a foot is no plane to paint on its own: it
        // goes with the piece before it (after it, at the run's start).
        for (let i = 0; i < pieces.length && pieces.length > 1;) {
          if (pieces[i].hi - pieces[i].lo >= 0.5) { i++; continue; }
          if (i > 0) pieces[i - 1].hi = pieces[i].hi; else pieces[1].lo = pieces[0].lo;
          pieces.splice(i, 1);
        }
        return pieces;
      };
      runs.forEach(whole => planesOf(whole).forEach(run => {
        if (run.hi - run.lo < 0.5) return;
        const depth = run.depth;
        // ONLY WHERE NOTHING NEARER STANDS. The band is the house's floor
        // package seen flat, and a garage in front of it is a wall, not a
        // window. What is pushed to rimBands is what was PAINTED, so the roof
        // pass downstream reads the same surface the sheet shows.
        const parts = uncovered(run.lo, run.hi, depth, level.floorTop);
        // AND NOT ACROSS A WALL THAT RUNS PAST THIS FLOOR. A bilevel's entry
        // front stands on the landing and climbs to MAIN FL's ceiling -- the
        // foyer is open, there is no floor package in it -- so MAIN's rim
        // drawn across it papered a strip of white over the front door.
        const shownAll = parts.flatMap(part => faces
          .filter(face => face.level.id !== level.id
            && face.level.floorTop < level.floorBottom - SAME_POINT_FT
            && face.level.wallTop > level.floorTop + SAME_POINT_FT
            && face.depth >= depth - SAME_POINT_FT)
          .map(spanOf)
          .reduce((kept, through) => kept.flatMap(piece => {
            if (through.hi <= piece.lo + SAME_POINT_FT || through.lo >= piece.hi - SAME_POINT_FT) return [piece];
            return [{ lo: piece.lo, hi: through.lo }, { lo: through.hi, hi: piece.hi }]
              .filter(bit => bit.hi - bit.lo >= 0.5);
          }), [part]));
        // A TALL WALL (jb, 1 Dec 2026; geometry-2d tallWallSpans): where
        // this storey's floor opening runs out through its wall there is no
        // floor package behind the face -- the wall above runs on down
        // through it. The piece stays (it still hides what is behind the
        // wall) but is marked `tall`, and wears the wall above's own skin
        // with no plate or floor line across it.
        const talls = tallUsAt(level, depth);
        const shown = talls.length ? shownAll.flatMap(piece => talls.reduce((kept, cut) => kept.flatMap(bit => {
          if (bit.tall || cut.hi <= bit.lo + SAME_POINT_FT || cut.lo >= bit.hi - SAME_POINT_FT) return [bit];
          return [{ ...bit, hi: Math.max(bit.lo, cut.lo) },
            { ...bit, lo: Math.max(bit.lo, cut.lo), hi: Math.min(bit.hi, cut.hi), tall: true },
            { ...bit, lo: Math.min(bit.hi, cut.hi) }].filter(b => b.hi - b.lo >= 1 / 48);
        }), [piece])) : shownAll;
        // The edge pass reads the band's ENDS: pieces of one run that meet
        // are one band there, so they are joined back before it sees them.
        // A joint between two planes is still found as a joint (below).
        const painted = paintedOf.get(whole) || [];
        shown.forEach(part => {
          const last = painted[painted.length - 1];
          if (last && Math.abs(last.hi - part.lo) < SAME_POINT_FT) painted[painted.length - 1] = { ...last, hi: part.hi };
          else painted.push({ ...part });
        });
        paintedOf.set(whole, painted);
        // ── AHEAD OF EVERY WALL STANDING ON IT, NOT ONLY THE NEAREST ─────
        //
        // jb, 27 Nov 2026, E2 of TIMBERHOUSE: the stucco column's hatch
        // stopped at 0'-0" and left a white box down to the sill, while the
        // siding beside it ran on down. The column's face sits 0.004 ft
        // behind the siding's -- one plane to the eye and to planesOf -- so
        // the band took the siding's depth, sorted AFTER the column, and
        // papered over the column's cladding. The band goes down ahead of
        // the farthest wall of its own plane over it.
        const sortOf = part => Math.min(depth, ...spans
          .filter(span => span.hi > part.lo + SAME_POINT_FT && span.lo < part.hi - SAME_POINT_FT
            && Math.abs(span.depth - depth) < 0.05)
          .map(span => span.depth));
        shown.forEach(part => {
          bandFills.push({ part, depth, sortDepth: sortOf(part) });
          rimBands.push({
            lo: part.lo, hi: part.hi,
            bottom: level.floorBottom, top: level.floorTop, depth,
            // THE SEAM RULE: the one finish over and under this band, or
            // null where they differ (skinsAtBand). Read when the wall
            // under it strokes its top: in one skin the plate line is no
            // line, the surface carries on up through the band.
            oneSkin: skinsAtBand(level, part, depth),
          });
        });
      }));
      bandLevels.push({ level, spans, runs, paintedOf, bandFills });
    });
    // THE BANDS AS COVER: pieces of one floor package in one plane that
    // meet are one strip to whatever stands behind them. jb, 2 Dec 2026, E4
    // of TIMBER with the stair opening run out through the wall: the band
    // is cut where the TALL stretch starts (its piece wears the wall above's
    // skin), and a partition's end standing just behind that cut was no
    // longer under any one piece -- "lines at floor level where that new
    // node is". Asked by every "is this hidden behind a band" test below.
    const rimCover = rimBands.slice().sort((a, b) => a.depth - b.depth || a.bottom - b.bottom || a.lo - b.lo).reduce((acc, b) => {
      const last = acc[acc.length - 1];
      if (last && Math.abs(last.depth - b.depth) < SAME_POINT_FT && Math.abs(last.top - b.top) < SAME_POINT_FT
        && Math.abs(last.bottom - b.bottom) < SAME_POINT_FT && b.lo <= last.hi + SAME_POINT_FT) {
        last.hi = Math.max(last.hi, b.hi);
      } else acc.push({ lo: b.lo, hi: b.hi, depth: b.depth, top: b.top, bottom: b.bottom });
      return acc;
    }, []);
    const paintRimBand = (level, part, depth) => {
      const oneSkin = skinsAtBand(level, part, depth);
      // A FLOOR ON THE FOUNDATION HAS NO WALL HEAD UNDER IT, only the sill
      // plate's top line -- which is wanted. Movie, 4 Oct, on a MOD BILEVEL's
      // E1: "the sill plate lines don't show both lines on the house". The
      // ENTRY's band ran a pixel past its floor bottom and the strip below
      // filled the rest of that row, which is exactly where the plate top
      // is drawn. So that band stops on the row above it and lays no strip.
      //
      // AND ON EVERY HOUSE, NOT A SPLIT ONLY. Movie, 12 Oct, on E4 of a 2
      // storey + garage: "the sill plate is drawn differently on the house vs
      // how its drawn on the garage. they should be drawn exactly the same".
      // Both plates top out at -1.0521 there and both lines were drawn; the
      // band ran a pixel past the house's and painted it out, while the
      // garage's face stops half a pixel short of its own. The band covered
      // because a face standing BEHIND the house -- a garage dropped on its
      // frost wall -- is painted after the foundation lines and takes that
      // row (garage-elevation-occlusion.spec.js, E2). So the band now stops
      // short like the garage and lays the house's plate top back down
      // itself: the foundation pass's own segments, clipped to this band.
      const onSill = Math.abs(level.floorBottom - fdn.wallTop) < SAME_POINT_FT;
      const yTopPx = Y(level.floorTop) - 1;
      const yBotPx = onSill ? Y(level.floorBottom) - 0.5 : Y(level.floorBottom) + 1;
      ctx.fillStyle = C.face;
      ctx.fillRect(X(part.lo) - 1, yTopPx, (part.hi - part.lo) * pxPerFt + 2, yBotPx - yTopPx);
      if (onSill) {
        const tops = housePlateTops.filter(p => Math.abs(p.e - level.floorBottom) < SAME_POINT_FT
          && Math.min(p.hi, part.hi) - Math.max(p.lo, part.lo) > SAME_POINT_FT);
        if (!tops.length) return;
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        ctx.beginPath();
        tops.forEach(p => {
          ctx.moveTo(X(Math.max(p.lo, part.lo)), Y(p.e));
          ctx.lineTo(X(Math.min(p.hi, part.hi)), Y(p.e));
        });
        ctx.stroke();
        return;
      }
      // AND THE REST OF THAT PIXEL ROW, BETWEEN THE CORNERS. Y() lands on a
      // pixel's centre, so one pixel past it is half a row -- and the wall
      // below's own top line, 1 1/4 wide on that centre, kept a sliver
      // showing under the band (Movie, 4 Oct, a faint line along a
      // BILEVEL's ENTRY top). Inset from the ends, because the corner lines
      // run through there and a full row would put a gap in them.
      ctx.fillRect(X(part.lo) + 1, Y(level.floorBottom) + 0.5, (part.hi - part.lo) * pxPerFt - 2, 1);
      // THE SEAM RULE ACROSS THE FLOOR: one skin over and under the band and
      // the cladding runs straight across it -- a stucco house is one coat
      // from grade to soffit, not two storeys with a plain strip between.
      // Where the skins differ the band stays bare, the floor package seen
      // between two finishes.
      const FP = oneSkin && opts && opts.finishes ? window.DraftFinishPatterns : null;
      if (FP) {
        // A POLYGON, NOT rect(): the harnesses' recording context keeps a
        // clip only from a path it saw drawn, and the cladding check wants
        // every finish painted inside one.
        const x0 = X(part.lo), x1 = X(part.hi);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x0, yTopPx); ctx.lineTo(x1, yTopPx); ctx.lineTo(x1, yBotPx); ctx.lineTo(x0, yBotPx);
        ctx.closePath();
        ctx.clip();
        const fin = finishById(oneSkin);
        const box = { x0, x1, yTop: yTopPx, yBottom: yBotPx, pxPerFt, courseFrom: Y(houseCourseFt) };
        // A PANEL STRIP LAYS THE JOINTS OF THE WALL UNDER IT (jb, 6 Dec
        // 2026, E2: "staggered across a thin line" at the bottom of the 2nd
        // floor). With no layout of its own the strip ran its own 4 ft grid
        // from the band's end, a row of dots out of step with the panels;
        // the wall under it carries the uprights on up and its ceiling
        // joint, which is the row joint at the floor.
        const panelFaces = fin && fin.pattern === 'panel' ? faceGeoms.filter(g => !faceHidden(g)
          && Math.abs(g.face.depth - depth) < 0.05
          && Math.abs(g.face.level.wallTop - level.floorBottom) < 0.02
          && (() => { const sp = spanOf(g.face); return sp.hi > part.lo + 0.05 && sp.lo < part.hi - 0.05; })()) : [];
        if (panelFaces.length) {
          panelFaces.forEach(g => {
            const sp = spanOf(g.face);
            const a = X(Math.max(sp.lo, part.lo)), b = X(Math.min(sp.hi, part.hi));
            const panelFor = panelForOf(g);
            FP.drawFinish(ctx, { ...box, x0: Math.min(a, b), x1: Math.max(a, b), ...(panelFor ? { panelFor } : {}) }, fin, C);
          });
        } else FP.drawFinish(ctx, box, fin, C);
        ctx.restore();
      }
    };

    // FAR FIRST, AND ON A TIE THE WALL GOES DOWN BEFORE THE ROOF. A sheet
    // whose nearest corner lands exactly on a wall's depth is a sheet bearing
    // on that wall's own plate, and it laps OVER the plate -- which is both
    // how the roof is built and the only way round that cannot rub out a
    // gable wall's climb. `sort` is stable, so listing the walls first is
    // what states it.
    //
    // ── AND THE RIM BANDS GO IN WITH THE STOREY THEY BELONG TO ─────────
    //
    // A band is a floor package: its own storey's joists and sheathing, seen
    // flat. So the walls go down BOTTOM STOREY FIRST and each storey's band
    // goes down just ahead of the walls standing on it. The two edges of that
    // strip are what the order is for, and they are different edges:
    //
    //   ITS OWN WALL'S FOOT is below the band, so the band goes FIRST and the
    //   wall's cladding then runs down over it to the top of the concrete --
    //   the whole of *"the stone should continue under the door"*.
    //
    //   THE WALL BELOW'S HEAD is above that wall's top plate and under this
    //   band, so the band goes AFTER it and rubs the line out. A storey line
    //   across the facade is not wanted: Movie, 28 Sep, shown both drawings,
    //   *"we don't want to show those horizontal lines on the house, only off
    //   to the side of the house (for the user to visualize where the floors
    //   are located"*. The faint level datums running past the house are what
    //   does that job, and they are drawn first and left alone.
    //
    // ONE PASS DOES BOTH BECAUSE THE BAND SITS BETWEEN THEM. Painted after
    // every face, as it was until 28 Sep, it rubbed out both edges AND the
    // cladding with them; painted before every face it rubs out neither.
    // Interleaved, each edge gets the answer it needs.
    //
    // A FACE ON NO LISTED STOREY keeps its place after them -- `sort` is
    // stable, so these groups only ever decide a TIE, and a tie is exactly
    // where the band-against-its-own-wall question lives.
    const wallItems = [];
    const onLevel = new Set();
    stack.floors.forEach(level => {
      bandLevels.filter(bl => bl.level.id === level.id).forEach(bl => {
        // MARKED, so the two ways of getting this wrong can each be written
        // as one edit -- see the mutations in garage-bearing-harness.js.
        bl.bandFills.forEach(f => wallItems.push({ depth: f.sortDepth ?? f.depth, band: true,
          go: () => paintRimBand(bl.level, f.part, f.depth) }));
      });
      faceGeoms.filter(geom => !faceHidden(geom) && geom.face.level.id === level.id)
        .forEach(geom => {
          onLevel.add(geom);
          wallItems.push({ depth: geom.face.depth, go: () => { paintFace(geom); if (geom.face.gablePiece) outlineGablePiece(geom); } });
        });
    });
    faceGeoms.filter(geom => !faceHidden(geom) && !onLevel.has(geom))
      .forEach(geom => wallItems.push({ depth: geom.face.depth, go: () => { paintFace(geom); if (geom.face.gablePiece) outlineGablePiece(geom); } }));
    // The thin finish seams (paintFace's finishSeamsAt), a hair in front of
    // the face that holds them: after both walls at the joint are painted.
    faceGeoms.filter(geom => !faceHidden(geom)).forEach(geom => wallItems.push({
      depth: geom.face.depth + 0.01, seam: true, go: () => {
        const seams = seamsOf.get(geom);
        if (!seams || !seams.length) return;
        ctx.save();
        ctx.setLineDash([]);
        ctx.strokeStyle = weight(C.ink, 0.4); ctx.lineWidth = 0.75;
        ctx.beginPath();
        seams.forEach(r => { ctx.moveTo(X(r.u), Y(r.lo)); ctx.lineTo(X(r.u), Y(r.hi)); });
        ctx.stroke();
        ctx.restore();
      } }));
    // ── A LIGHT LINE UNDER A GABLE WALL STANDING OUT PAST THE WALL BELOW ──
    //
    // jb, 1 Dec 2026: "under the 'gable walls' for the 2nd floor roof that
    // covers entry can we put a light line under where soffit would be". A
    // gable dragged out on the ROOF plan stands in front of the wall below,
    // and its foot is the front edge of the soffit closing the underside
    // between them (gableSoffitSpans, which the 3D soffit reads too). Seen
    // face on it is one line across at the plate, in a light pen; it sorts
    // a hair behind the gable's own line, so a wall end standing out there
    // with it (TIMBER's stucco columns) still covers it.
    if (facesByRoof) {
      const uOf = p => p.x * axis.x + p.z * axis.z;
      const runs = [];
      facesByRoof.forEach((_, roof) => (roof.points || []).forEach((_p, i) => {
        gableSoffitSpans(env, stack, roof, i, edgeKindOf).forEach(span => {
          if (span.inward.x * dir.x + span.inward.z * dir.z > -0.3) return;   // face on, toward the viewer
          const at = s => ({ x: span.wa.x + span.dir.x * s, z: span.wa.z + span.dir.z * s });
          const ua = uOf(at(span.lo)), ub = uOf(at(span.hi));
          const lo = Math.max(Math.min(ua, ub), uMin), hi = Math.min(Math.max(ua, ub), uMax);
          if (hi - lo < 0.1) return;
          runs.push({ lo, hi, e: span.base, depth: span.wa.x * dir.x + span.wa.z * dir.z - 0.01 });
        });
      }));
      // One line where two pieces of one gable (a busted roof) meet end to
      // end, as the one-record gable draws it.
      runs.sort((p, q) => p.e - q.e || p.depth - q.depth || p.lo - q.lo);
      const merged = [];
      runs.forEach(r => {
        const last = merged[merged.length - 1];
        if (last && Math.abs(last.e - r.e) < 0.01 && Math.abs(last.depth - r.depth) < 0.05 && r.lo <= last.hi + 0.01) {
          last.hi = Math.max(last.hi, r.hi);
        } else merged.push({ ...r });
      });
      merged.forEach(r => wallItems.push({ depth: r.depth, gableSoffit: true, go: () => {
        ctx.save();
        ctx.setLineDash([]);
        ctx.strokeStyle = ink(0.45); ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(X(r.lo), Y(r.e));
        ctx.lineTo(X(r.hi), Y(r.e));
        ctx.stroke();
        ctx.restore();
      } }));
    }
    // ── THE UNDERSIDE OF A STOREY THAT OVERHANGS THE ONE BELOW ───────────
    //
    // jb, 8 Dec 2026, the 2nd floor room cantilevered over the front entry:
    // "the 'underside' of that overhanging 2nd floor room over the entry
    // should have a line underneath to show there is a soffit / ceiling
    // there". An upper storey's wall face stopped at its floor's underside
    // with nothing drawn there, so the wall below the open porch read as the
    // same wall carried on down.
    //
    // overhangSoffitRuns: the stretches of each upper wall standing out past
    // everything under it (the lower storeys' floors and the concrete, decks
    // and porches left out -- they are what the soffit is over). One line at
    // that storey's floor underside, a hair in front of the wall's face.
    const soffitsSaid = [];
    overhangSoffitRuns(env, stack).forEach(run => {
      const uA = run.a.x * axis.x + run.a.z * axis.z, uB = run.b.x * axis.x + run.b.z * axis.z;
      const lo = Math.max(Math.min(uA, uB), uMin), hi = Math.min(Math.max(uA, uB), uMax);
      if (hi - lo < 0.1) return;
      soffitsSaid.push({ lo: Number(lo.toFixed(3)), hi: Number(hi.toFixed(3)), e: Number(run.e.toFixed(4)) });
      const depth = Math.max(run.a.x * dir.x + run.a.z * dir.z, run.b.x * dir.x + run.b.z * dir.z) + run.reachFt + 0.005;
      wallItems.push({ depth, overhangSoffit: true, go: () => {
        ctx.save();
        ctx.setLineDash([]);
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(X(lo), Y(run.e));
        ctx.lineTo(X(hi), Y(run.e));
        ctx.stroke();
        ctx.restore();
      } });
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-overhang-soffits', JSON.stringify(soffitsSaid));
    // ── A DECK IS A FLOOR OUT PAST THE WALLS, SEEN EDGE ON (jb, 19 Nov 2026) ──
    //
    // jb: "i'm drawing in decks but they aren't showing on the elevations".
    // A deck is a FLOOR drawn on a storey's FLOOR LAYOUT that stands out past
    // that storey's walls (geometry-2d deckFloors). From outside, what shows
    // of it is its edge: the rim joist / fascia, from the top of the floor
    // down by the floor's own thickness, across the deck's whole width as
    // this side sees it. No railing and no posts are drawn here -- the model
    // has no railing, and a post is a pile placed under the deck, which the
    // post pass below already stands up to the deck's underside.
    //
    // IN THE PAINTER'S SORT, at the deck's NEAREST edge: a deck in front of a
    // wall laps over the foot of that wall, and a deck round the back is
    // painted first and the house goes down over it. A deck flush with a
    // face sorts after it (stable sort, listed last) -- it is beside the
    // wall, in front of nothing, and only its own strip is painted.
    const deckBands = [];
    const deckPieces = [];
    geo().deckFloors(env.floors ? env.floors() : [], env.walls ? env.walls() : [])
      .forEach(floor => {
        const level = stack.floors.find(l => Number(l.id) === Number(floor.levelId));
        if (!level) return;
        const ps = floor.points.map(proj);
        const lo = Math.max(Math.min(...ps.map(p => p.u)), uMin);
        const hi = Math.min(Math.max(...ps.map(p => p.u)), uMax);
        if (!(hi - lo >= 0.25)) return;
        // THE DECK TYPE (jb, 20 Nov 2026): 2x10 + 3/4" sheathing, its top
        // the deck's drop below the storey's floor -- the step down out of
        // the door. geometry-2d deckSpec says all three.
        const spec = geo().deckSpec(floor);
        const top = level.floorTop - spec.dropFt;
        const band = { id: floor.id || null, lo, hi, top, bottom: top - spec.thickFt,
          depth: Math.max(...ps.map(p => p.d)) };
        deckBands.push(band);
        // ── SORTED BY ITS NEAREST EDGE AT EACH u, NOT THE WHOLE DECK'S ─────
        //
        // jb, 27 Nov 2026, E2 and E4 of TIMBERHOUSE: "the column should be in
        // front". His deck runs down the side of the house and reaches in
        // behind the 2' stucco column, a foot back from its face. Sorted as
        // one band at its nearest edge -- level with the column's face -- it
        // was painted after the column and its bar ran across it. So the
        // deck is cut where its outline turns, each piece at the nearest
        // edge over its own stretch; pieces at one depth stay one.
        const us = [...new Set(ps.map(p => p.u).filter(u => u > lo + SAME_POINT_FT && u < hi - SAME_POINT_FT))]
          .concat([lo, hi]).sort((a, b) => a - b);
        const nearestAt = u => {
          let d = null;
          ps.forEach((a, i) => {
            const b = ps[(i + 1) % ps.length];
            if ((a.u - u) * (b.u - u) > 0 || Math.abs(b.u - a.u) < SAME_POINT_FT) return;
            const t = (u - a.u) / (b.u - a.u);
            const at = a.d + (b.d - a.d) * t;
            if (d == null || at > d) d = at;
          });
          return d ?? band.depth;
        };
        const pieces = [];
        for (let i = 0; i + 1 < us.length; i++) {
          if (us[i + 1] - us[i] < SAME_POINT_FT) continue;
          const depth = nearestAt((us[i] + us[i + 1]) / 2);
          const last = pieces[pieces.length - 1];
          if (last && Math.abs(last.depth - depth) < 0.05) last.hi = us[i + 1];
          else pieces.push({ ...band, lo: us[i], hi: us[i + 1], depth });
        }
        deckPieces.push(...(pieces.length ? pieces : [band]));
      });
    const paintDeckBand = band => {
      if (band.solid) { band.solid(); return; }   // a SOLID WALL guard, below
      const x0 = X(band.lo), x1 = X(band.hi);
      const yT = Y(band.top), yB = Y(band.bottom);
      // OPAQUE, then the deck's light grey over it (jb: "make that floor
      // light grey shading"): it hides what stands behind it like any face.
      ctx.fillStyle = C.face;
      ctx.fillRect(x0, yT, x1 - x0, yB - yT);
      ctx.fillStyle = DECK_SHADE(C);
      ctx.fillRect(x0, yT, x1 - x0, yB - yT);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
      ctx.setLineDash([]);
      ctx.strokeRect(x0, yT, x1 - x0, yB - yT);
    };
    // ── THE RAILINGS (jb, 30 Nov 2026) ──────────────────────────────────
    // Each run in the painter's sort at its nearer end: a deck's guard in
    // front of the house laps over its wall, a stair rail inside the house
    // is painted before the wall in front of it and is hidden by it.
    const railingItems = [];
    const solidBands = [];
    const railingSays = [];
    let railings = [];
    try { railings = railingProfiles(env, stack); } catch (e) { railings = []; }
    railings.forEach(rp => {
      const a = proj(rp.railing.start), b = proj(rp.railing.end);
      if (Math.max(a.u, b.u) < uMin - 0.5 || Math.min(a.u, b.u) > uMax + 0.5) return;
      // A SOLID WALL's face stands out past the deck edge it covers, and the
      // one seen square on covers the ends of those that turn the corner.
      const proud = rp.profile.solid ? rp.profile.solid.thickIn / 24 + (Math.abs(a.u - b.u) > 0.5 ? 0.02 : 0.01) : 0;
      railingItems.push({ depth: Math.max(a.d, b.d) + proud, go: () => paintRailing(ctx, X, Y, pxPerFt, rp, p => proj(p).u, C, INK, { finishes: !!(opts && opts.finishes) }) });
      if (rp.profile.solid) {
        const e = rp.profile.solid.edge, us = (rp.ring || [rp.railing.start, rp.railing.end]).map(p => proj(p).u);
        solidBands.push({ lo: Math.min(...us), hi: Math.max(...us), depth: Math.max(a.d, b.d) + proud, solid: railingItems[railingItems.length - 1].go,
          bottom: Math.min(...e.map(p => p.bottomFt)), top: Math.max(...e.map(p => p.topFt)) });
      }
      railingSays.push({ id: rp.railing.id, lo: Number(Math.min(a.u, b.u).toFixed(3)), hi: Number(Math.max(a.u, b.u).toFixed(3)),
        top: Number(Math.max(...rp.profile.topRail.map(p => p.ft)).toFixed(4)),
        posts: rp.profile.posts.length, balusters: rp.profile.balusters.length, panels: (rp.profile.panels || []).length });
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-railings', JSON.stringify(railingSays));
    // ── THE PONY WALLS (jb, 2 Dec 2026), each sorted at its nearer end as
    // a railing is: inside the house the wall in front hides it.
    const ponyItems = [];
    const ponyElevSays = [];
    let ponies = [];
    try { ponies = ponyWallProfiles(env, stack); } catch (e) { ponies = []; }
    // INSIDE THE HOUSE IT IS NOT AN OUTSIDE VIEW'S (jb, 2 Dec 2026: "the
    // handrail is showing through the foundation wall" on TIMBER's E2): a
    // pony wall over a floor of the house -- not a deck -- stands behind the
    // outside walls, and under grade nothing is filled to hide it. Only one
    // out on a deck or in the yard is drawn.
    const ponyFloors = (() => {
      try {
        const floors = typeof env.floors === 'function' ? env.floors() || [] : [];
        const decks = new Set(geo().deckFloors(floors, typeof env.walls === 'function' ? env.walls() || [] : []));
        return floors.filter(f => !decks.has(f) && f.points && f.points.length >= 3);
      } catch (e) { return []; }
    })();
    const indoors = wall => {
      const mid = { x: (wall.start.x + wall.end.x) / 2, z: (wall.start.z + wall.end.z) / 2 };
      return ponyFloors.some(f => pointInPolygon(mid, f.points));
    };
    ponies.forEach(pw => {
      if (indoors(pw.wall)) return;
      const a = proj(pw.wall.start), b = proj(pw.wall.end);
      if (Math.max(a.u, b.u) < uMin - 0.5 || Math.min(a.u, b.u) > uMax + 0.5) return;
      ponyItems.push({ depth: Math.max(a.d, b.d), go: () => paintPonyWall(ctx, X, Y, pw, p => proj(p).u, C, INK) });
      ponyElevSays.push(ponySays(pw));
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-pony-walls', JSON.stringify(ponyElevSays));
    // ── THE DECK STAIRS, EACH PIECE WHERE IT STANDS (jb, 30 Nov 2026) ──
    //
    // Treads, stringers (the saw-tooth seen from the side, a strip seen end
    // on), closed risers and the pad, each sorted with the house at its own
    // nearest point: a stair in front of the wall laps over it, one round
    // the back is hidden by the house. The pad shows only above grade -- the
    // 1" it stands up.
    //
    // THE FOUNDATION IS ALREADY DOWN (every foundation is painted before any
    // face, see the door's dip above), so a stair standing behind the house
    // would land on the concrete in front of it (jb, 1 Dec 2026, TIMBER E1:
    // "the deck stairs are showing through the foundatation wall"). Each
    // piece is clipped off where a nearer foundation wall shows above grade:
    // the walls' strips split into side-by-side slabs, each as high as the
    // tallest wall over it, so the holes never overlap.
    const clipBehindFoundation = depth => {
      const near = exposed.filter(g => g.depth > depth + 0.05);
      if (!near.length) return;
      const us = [...new Set(near.flatMap(g => [g.lo, g.hi]))].sort((a, b) => a - b);
      // POLYGONS, NOT rect(): the harnesses' recording context keeps a clip
      // only from a path it saw drawn.
      const box = (l, t, wd, ht) => {
        ctx.moveTo(l, t); ctx.lineTo(l + wd, t); ctx.lineTo(l + wd, t + ht); ctx.lineTo(l, t + ht); ctx.closePath();
      };
      ctx.beginPath();
      box(-1e5, -1e5, 2e5, 2e5);
      for (let i = 0; i + 1 < us.length; i += 1) {
        const a = us[i], b = us[i + 1], m = (a + b) / 2;
        const over = near.filter(g => g.lo <= m && g.hi >= m);
        if (!over.length) continue;
        // The house's sill plate over its concrete is the foundation pass's too.
        const top = Math.max(...over.map(g => (g.garage ? g.topE : Math.max(g.topE, fdn.wallTop))));
        const x0 = X(a), x1 = X(b), y0 = Y(top), y1 = Y(fdn.grade);
        box(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      }
      ctx.clip('evenodd');
    };
    const deckStairItems = [];
    const deckStairSays = [];
    const deckStairPieces = [];
    deckStairBuilds(env, stack).forEach(({ stair, lay, solids }) => {
      const DS = window.DraftDeckStairs;
      const shown = solids.map(sol => (sol.part === 'pad' ? { ...sol, y0: Math.max(sol.y0, lay.gradeFt) } : sol))
        .filter(sol => sol.type !== 'box' || sol.y1 - sol.y0 > 1e-4);
      const pieces = DS.seen(stair, shown, proj);
      const behind = pieces.filter(piece => exposed.some(g => g.depth > piece.depth + 0.05)).length;
      let lo = Infinity, hi = -Infinity, top = -Infinity, bottom = Infinity;
      pieces.forEach(piece => {
        piece.polys.forEach(poly => poly.forEach(p => {
          lo = Math.min(lo, p.u); hi = Math.max(hi, p.u); top = Math.max(top, p.y); bottom = Math.min(bottom, p.y);
        }));
        const drawPiece = () => {
          ctx.setLineDash([]);
          ctx.lineWidth = piece.part === 'tread' ? 1 : 0.9;
          ctx.strokeStyle = INK;
          piece.polys.forEach(poly => {
            if (poly.length < 3) return;
            ctx.beginPath();
            poly.forEach((p, i) => (i ? ctx.lineTo(X(p.u), Y(p.y)) : ctx.moveTo(X(p.u), Y(p.y))));
            ctx.closePath();
            ctx.fillStyle = C.face;
            ctx.fill();
            ctx.fillStyle = DECK_STAIR_SHADE(C, piece.part);
            ctx.fill();
            ctx.stroke();
          });
        };
        deckStairItems.push({ depth: piece.depth, deck: true, go: () => {
          ctx.save();
          clipBehindFoundation(piece.depth);
          drawPiece();
          ctx.restore();
        } });
        const pts = piece.polys.flat();
        if (pts.length) deckStairPieces.push({ depth: piece.depth, draw: drawPiece,
          lo: Math.min(...pts.map(p => p.u)), hi: Math.max(...pts.map(p => p.u)),
          bottom: Math.min(...pts.map(p => p.y)), top: Math.max(...pts.map(p => p.y)) });
      });
      if (Number.isFinite(lo)) {
        deckStairSays.push({ id: stair.id, risers: lay.risers, lo: Number(lo.toFixed(3)), hi: Number(hi.toFixed(3)),
          top: Number(top.toFixed(4)), bottom: Number(bottom.toFixed(4)), behindFoundation: behind });
      }
    });
    // ── THE DECK SKIRTS (jb, 2 Dec 2026) ────────────────────────────────
    //
    // "a flat peice sam color as the deck that goes to 2" above grade": each
    // board the deck's wood grey, from the deck's underside down to 2" over
    // grade, sorted with the house at its nearest point and laid back down
    // over the deck and the posts with the deck stairs (below) -- the posts
    // and piers behind it are what it hides. Its top edge is drawn heavy:
    // the 1/2" it is set in under the deck's face is the shadow line jb
    // asked for, which on a drawing is a darker line under the deck's band.
    const skirtSays = [];
    let skirtBuilds = [];
    try { skirtBuilds = deckSkirtBuilds(env, stack); } catch (e) { skirtBuilds = []; }
    skirtBuilds.forEach(({ deck, lay, solids }) => {
      solids.forEach(sol => {
        const us = sol.ring.map(p => proj(p).u);
        const lo = Math.min(...us), hi = Math.max(...us);
        if (hi - lo < 1e-4 || hi < uMin - 0.5 || lo > uMax + 0.5) return;
        const depth = Math.max(...sol.ring.map(p => proj(p).d));
        const bottom = Math.max(sol.y0, fdn.grade);
        if (!(sol.y1 - bottom > 1e-4)) return;
        const drawPiece = () => {
          const x0 = X(lo), x1 = X(hi), yT = Y(sol.y1), yB = Y(bottom);
          ctx.setLineDash([]);
          ctx.fillStyle = C.face; ctx.fillRect(x0, yT, x1 - x0, yB - yT);
          ctx.fillStyle = DECK_SHADE(C); ctx.fillRect(x0, yT, x1 - x0, yB - yT);
          ctx.lineWidth = 0.9; ctx.strokeStyle = INK;
          ctx.strokeRect(x0, yT, x1 - x0, yB - yT);
          // THE SHADOW LINE under the deck's band.
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x0, yT + 1); ctx.lineTo(x1, yT + 1); ctx.stroke();
        };
        deckStairItems.push({ depth, deck: true, go: () => {
          ctx.save();
          clipBehindFoundation(depth);
          drawPiece();
          ctx.restore();
        } });
        deckStairPieces.push({ depth, draw: drawPiece, skirt: true, lo, hi, bottom, top: sol.y1 });
        skirtSays.push({ id: deck.id || null, lo: Number(lo.toFixed(3)), hi: Number(hi.toFixed(3)),
          top: Number(sol.y1.toFixed(4)), bottom: Number(bottom.toFixed(4)) });
      });
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-deck-skirts', JSON.stringify(skirtSays));
    // ── THE WINDOW WELLS (jb, 2 Dec 2026) ───────────────────────────────
    //
    // "elevations and 3D ... yes". What stands out of the ground -- the 2"
    // of its three wood walls over grade -- is drawn like the deck's wood,
    // sorted with the house at its nearest point and clipped off behind a
    // nearer foundation wall, as a deck stair is. Below grade the box is
    // dashed, the way the basement window it serves is. A well round the
    // back of the house (facing away) is not drawn at all.
    const wellItems = [];
    const wellSays = [];
    let wellBuilds = [];
    try { wellBuilds = windowWellBuilds(env, stack); } catch (e) { wellBuilds = []; }
    wellBuilds.forEach(b => {
      const WW = window.DraftWindowWells;
      const F = b.plan.frame;
      const facing = F.d.x * dir.x + F.d.z * dir.z;
      if (facing < -0.05) return;
      const lay = b.lay;
      const walls = b.solids.filter(sol => sol.part === 'wall');
      const over = walls.map(sol => ({ ...sol, y0: Math.max(sol.y0, lay.groundFt) })).filter(sol => sol.y1 - sol.y0 > 1e-4);
      const pieces = WW.seen(over, proj);
      pieces.forEach(piece => {
        // A vertical box seen square on is a rectangle: its run across the
        // sheet, from the ground to its top. NEVER THINNER THAN 4 PX (jb, 2
        // Dec 2026: "the window well needs to show on elevations too (top
        // sticking out of ground 2"") -- 2" at a whole-house scale is a
        // pixel or two, and the heavy grade line drawn over its foot hid it.
        const lo = Math.min(...piece.poly.map(p => p.u)), hi = Math.max(...piece.poly.map(p => p.u));
        wellItems.push({ depth: piece.depth, deck: true, lip: true, go: () => {
          const x0 = X(Math.min(lo, hi)), x1 = X(Math.max(lo, hi));
          const yFoot = Y(lay.groundFt), yTop = Math.min(Y(piece.solid.y1), yFoot - 4);
          ctx.save();
          clipBehindFoundation(piece.depth);
          ctx.beginPath();
          ctx.rect(Math.min(x0, x1), yTop, Math.abs(x1 - x0), yFoot - yTop);
          ctx.fillStyle = C.face; ctx.fill();
          ctx.fillStyle = DECK_SHADE(C); ctx.fill();
          ctx.setLineDash([]); ctx.lineWidth = 1.25; ctx.strokeStyle = INK; ctx.stroke();
          ctx.restore();
        } });
      });
      // Below grade: the box's outline, dashed, and the fill's top.
      const whole = { part: 'box', ring: b.plan.outline, y0: lay.bottomFt, y1: Math.min(lay.groundFt, lay.topFt) };
      const shape = WW.seen([whole], proj)[0];
      if (shape && whole.y1 - whole.y0 > 0.02) {
        const lo = Math.min(...shape.poly.map(p => p.u)), hi = Math.max(...shape.poly.map(p => p.u));
        wellItems.push({ depth: shape.depth, go: () => {
          ctx.save();
          ctx.strokeStyle = ink(0.5); ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(X(lo), Y(whole.y1)); ctx.lineTo(X(lo), Y(whole.y0));
          ctx.lineTo(X(hi), Y(whole.y0)); ctx.lineTo(X(hi), Y(whole.y1));
          if (lay.fillTopFt < whole.y1 && lay.fillTopFt > whole.y0) {
            ctx.moveTo(X(lo), Y(lay.fillTopFt)); ctx.lineTo(X(hi), Y(lay.fillTopFt));
          }
          ctx.stroke();
          ctx.restore();
        } });
        wellSays.push({ id: b.well.id, lo: Number(lo.toFixed(3)), hi: Number(hi.toFixed(3)),
          top: Number(lay.topFt.toFixed(4)), bottom: Number(lay.bottomFt.toFixed(4)), fillTop: Number(lay.fillTopFt.toFixed(4)) });
      }
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-window-wells-elev', JSON.stringify(wellSays));
    // ── SIGNS (jb, 17 Dec 2026: "the 3D lettering", and "we should allow
    // them to do this command in an elevation") ─────────────────────────
    // A sign whose face is turned to the viewer: each letter's own outline
    // (signs.js shapes), its holes open, filled in the sign's colour, set
    // in front of its wall by its depth. Before its font has loaded, a
    // dashed box the size it will be.
    const signItems = elevationSignItems(env, stack, dir, proj, X, Y, ctx, INK);
    [
      ...wallItems,
      ...roofFills.map(fill => ({ depth: fill.depth, go: () => paintRoof(fill) })),
      // A deck round the far side of the house is clipped off the nearer
      // foundation, like the deck stairs (jb, 5 Dec 2026, TIMBER E3: two
      // white squares in the foundation wall once the front deck sat lower).
      ...deckPieces.map(band => ({ depth: band.depth, deck: true, go: () => {
        ctx.save();
        clipBehindFoundation(band.depth);
        paintDeckBand(band);
        ctx.restore();
      } })),
      ...railingItems,
      ...ponyItems,
      ...deckStairItems,
      ...wellItems,
      ...signItems,
    ].sort((a, b) => a.depth - b.depth).forEach(item => item.go());
    fdnLateTags.forEach(draw => { ctx.save(); draw(); ctx.restore(); });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-deck-stairs-elev', JSON.stringify(deckStairSays));
    if (ctx.canvas && ctx.canvas.setAttribute) {
      ctx.canvas.setAttribute('data-decks', JSON.stringify(deckBands.map(b => ({
        id: b.id, lo: Number(b.lo.toFixed(3)), hi: Number(b.hi.toFixed(3)),
        top: Number(b.top.toFixed(4)), bottom: Number(b.bottom.toFixed(4)) }))));
    }

    // ── EACH DORMER'S GABLE WALL, ITS BASE LINE AND ITS RAKE BOARDS ─────
    //
    // Movie, 18 Oct, the two dormers on E2 marked in blue along their feet:
    // "the RAKE needs to show a line and 'gable wall in the triangle'". The
    // triangle is filled as a wall and clad (on the finish sheets) in its own
    // finish; the line across its foot is where it stands on the main roof;
    // a fascia board's depth under each rake is the rake board.
    if (facesByRoof) {
      dormerGables(env, cut, stack, axis).forEach(dg => {
        const slope = dg.pitch / 12;
        const inset = fasciaFt / slope;
        const tri = [[dg.lo, dg.base], [dg.mid, dg.apex], [dg.hi, dg.base]];
        const wallTri = [[dg.lo + inset, dg.base], [dg.mid, dg.apex - fasciaFt], [dg.hi - inset, dg.base]];
        const path = pts => { ctx.beginPath(); pts.forEach(([uu, ee], i) => (i ? ctx.lineTo(X(uu), Y(ee)) : ctx.moveTo(X(uu), Y(ee)))); ctx.closePath(); };
        ctx.save();
        ctx.fillStyle = C.face;
        path(tri); ctx.fill();
        if (opts && opts.finishes && window.DraftFinishPatterns && wallTri[1][1] > dg.base + 0.05) {
          ctx.save();
          path(wallTri); ctx.clip();
          window.DraftFinishPatterns.drawFinish(ctx, {
            // X runs either way along an elevation, so the box takes the
            // smaller end first, as the wall's own box does.
            x0: Math.min(X(dg.lo), X(dg.hi)), x1: Math.max(X(dg.lo), X(dg.hi)),
            yTop: Y(dg.apex), yBottom: Y(dg.base), pxPerFt,
          }, finishById(dg.finish), C);
          ctx.restore();
        }
        ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
        // The rakes and the foot, then the rake boards' lower edges.
        path(tri); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(X(wallTri[0][0]), Y(wallTri[0][1]));
        ctx.lineTo(X(wallTri[1][0]), Y(wallTri[1][1]));
        ctx.lineTo(X(wallTri[2][0]), Y(wallTri[2][1]));
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      });
    }

    // ── A WALL STANDING ON THE ROOF BELOW SHOWS WHERE IT CLEARS THAT ROOF ──
    //
    // Movie, 5 Oct, on E2 of a MOD BILEVEL whose upper roof was pushed out
    // over the main roof in BONEYARD: "we should see the wall below the 2nd
    // floor roof (bottom of this wall should allign with the main floor
    // ceiling)". The wall (`hoodOf`, see boneyard-edit.js roofHood) stands
    // on MAIN's ceiling, which is under the main roof, and pokes up through
    // it. Paint order alone cannot draw that: the main roof's eave is nearer
    // than the wall, so its sheet goes down after the wall and covers all of
    // it. So the part above the roof is painted again here, after every
    // sheet: from the highest roof along the ray toward the viewer (its own
    // roof aside, which is above it) up to the top the face already has.
    //
    // ONLY THE ONES IN LINE WITH THE STOREY'S OWN FACE (Movie, 8 Oct, on E2
    // of a MOD BILEVEL with the garage on the corner): the walls round the
    // upper landing stand set back from the room's front, and drawn above
    // the roof they made a box hanging under the room's eave that he marked
    // as wrong. The one carrying the room's front wall on down to the
    // ceiling stays.
    const collinearWalls = (a, b) => {
      const dx = a.end.x - a.start.x, dz = a.end.z - a.start.z;
      const len = Math.hypot(dx, dz) || 1;
      const off = p => Math.abs((p.x - a.start.x) * dz - (p.z - a.start.z) * dx) / len;
      return off(b.start) < 0.05 && off(b.end) < 0.05;
    };
    const inLineWithStorey = wall => (env.walls() || []).some(other =>
      other !== wall && !other.hoodOf && Number(other.levelId) === Number(wall.levelId)
      && (other.view || 'plan') === (wall.view || 'plan') && collinearWalls(wall, other));
    faceGeoms.filter(geom => geom.face.wall.hoodOf && !faceHidden(geom)
      && inLineWithStorey(geom.face.wall)).forEach(geom => {
      const { face, tops, worldAt } = geom;
      const ownRoofId = String(face.wall.hoodOf);
      const span = dHi - face.depth;
      const footAt = (u, floor) => {
        if (!facesByRoof || span < 0.1) return floor;
        const pt = worldAt(u);
        const far = { x: pt.x + dir.x * span, z: pt.z + dir.z * span };
        let foot = floor;
        facesByRoof.forEach((roofFaces, roof) => {
          if (String(roof.id) === ownRoofId) return;
          const base = roofEaveElev(roof, stack, env);
          geo().roofProfile(roof, roofFaces, pt, far, dir).forEach(p => {
            foot = Math.max(foot, base + p.rise);
          });
        });
        return foot;
      };
      const floor = face.level.floorTop + (Number(face.wall.baseHeight) || 0);
      // AND NOT WHERE A NEARER WALL STANDS IN FRONT OF IT. Movie, 10 Oct, on
      // E3 of a MOD BILEVEL: the strip's back wall, in line with the room's,
      // was painted over the room's own front -- its end a foot along drawn
      // as a corner, and the room's real corner wiped out above the main
      // roof. A face nearer the viewer that spans this point, from at or
      // below its foot to at or above its top, hides it there.
      const topOf = (other, u) => {
        const ts = other.tops;
        for (let k = 1; k < ts.length; k++) {
          const a = ts[k - 1], b = ts[k];
          if (u < Math.min(a.u, b.u) - SAME_POINT_FT || u > Math.max(a.u, b.u) + SAME_POINT_FT) continue;
          return Math.abs(b.u - a.u) < SAME_POINT_FT ? Math.max(a.top, b.top) : a.top + (b.top - a.top) * (u - a.u) / (b.u - a.u);
        }
        return -Infinity;
      };
      const nearerCovers = (u, foot, top) => faceGeoms.some(other => other !== geom
        && other.face.depth > face.depth + 0.05
        && u >= other.loU - SAME_POINT_FT && u <= other.hiU + SAME_POINT_FT
        && other.floor <= foot + SAME_POINT_FT && topOf(other, u) >= top - SAME_POINT_FT);
      const strip = tops.map(s => {
        const foot = Math.min(s.top, footAt(s.u, floor));
        return { u: s.u, top: s.top, foot: nearerCovers(s.u, foot, s.top) ? s.top : foot };
      });
      // One run per stretch where the wall clears the roof in front of it.
      const runs = [];
      let cur = null;
      strip.forEach(s => {
        if (s.top - s.foot > 0.02) { (cur = cur || []).push(s); } else if (cur) { runs.push(cur); cur = null; }
      });
      if (cur) runs.push(cur);
      runs.filter(run => run.length > 1).forEach(run => {
        ctx.beginPath();
        run.forEach((s, i) => (i ? ctx.lineTo(X(s.u), Y(s.top)) : ctx.moveTo(X(s.u), Y(s.top))));
        for (let i = run.length - 1; i >= 0; i--) ctx.lineTo(X(run[i].u), Y(run[i].foot));
        ctx.closePath();
        ctx.fillStyle = C.face;
        ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
        ctx.beginPath();
        // The line where it meets the roof, and its ends where they stand
        // clear; its top is the soffit's line, already drawn.
        run.forEach((s, i) => (i ? ctx.lineTo(X(s.u), Y(s.foot)) : ctx.moveTo(X(s.u), Y(s.foot))));
        [run[0], run[run.length - 1]].forEach(s => {
          if (Math.abs(s.u - geom.loU) < SAME_POINT_FT || Math.abs(s.u - geom.hiU) < SAME_POINT_FT) {
            ctx.moveTo(X(s.u), Y(s.foot)); ctx.lineTo(X(s.u), Y(s.top));
          }
        });
        ctx.stroke();
      });
    });

    // IS THIS POINT BEHIND A ROOF? Lifted out of `hidden` so the rim-band
    // edge pass below can ask it too -- `hidden` itself cannot move, because
    // its OTHER half reads `rimBands`, and the edges are drawn before it.
    //
    // A ray is cast from just in front of the point to the far side of the
    // drawing, and each roof's profile along it is reduced to a lo and a hi.
    // "Just in front" is what stops a surface hiding itself.
    const behindRoof = (pt, elev) => {
      if (!facesByRoof || !facesByRoof.size) return false;
      const depth = pt.x * dir.x + pt.z * dir.z;
      const span = dHi - depth;
      if (span < 0.1) return false;
      const near = { x: pt.x + dir.x * 0.05, z: pt.z + dir.z * 0.05 };
      const far = { x: pt.x + dir.x * span, z: pt.z + dir.z * span };
      let covered = false;
      facesByRoof.forEach((roofFaces, roof) => {
        if (covered) return;
        const base = roofEaveElev(roof, stack, env);
        let lo = Infinity, hi = -Infinity;
        geo().roofProfile(roof, roofFaces, near, far, dir).forEach(p => {
          const e = base + p.rise;
          if (e > hi) hi = e;
          if (e < lo) lo = e;
        });
        if (hi === -Infinity) return;   // the ray misses this roof entirely
        lo -= roofFasciaFt(roof);
        if (elev > lo + ROOF_COVER_EPS && elev < hi - ROOF_COVER_EPS) covered = true;
      });
      return covered;
    };

    // WHERE A POINT ON THE VIEW PLANE ACTUALLY IS. `u` is the distance along
    // the cut's axis and `depth` the distance along its direction, and the two
    // are perpendicular, so the world point is just the sum of the two
    // components. The rim-band pass knows a `u` and a face depth and needs a
    // point to cast a ray from.
    const atUDepth = (u, depth) => ({
      x: u * axis.x + depth * dir.x,
      z: u * axis.z + depth * dir.z,
    });

    // AND A ROOF IN FRONT HIDES IT TOO. This asked only whether a nearer WALL
    // FACE covered the edge, never whether a roof did -- so a garage roof
    // standing in front of the house at rim-band height left the band's
    // vertical edges drawn straight over it, and the roof read as transparent.
    // Movie, 21 Sep, on his own drawing: *"i could see the sidewalls through
    // the roof"*, *"they are in line with the exterior wall"*, *"it looks like
    // the roof can be seen through"*. Measured there: two verticals at the
    // garage's own exterior walls, one overhang in from each roof edge,
    // standing about 13" above the garage eave.
    //
    // THE FILE ALREADY SOLVED THE MIRROR CASE and says so a few lines down --
    // "a roof behind the house at exactly that height would otherwise show
    // through the joist band". That is roof BEHIND, band in front. This is
    // roof in FRONT, band behind, and nothing covered it.
    //
    // ASKED AT THE BAND'S MIDDLE, and the limit is worth stating: a roof that
    // covers only part of the band's height still takes the whole edge, and
    // one that clears the middle leaves the whole edge. The alternative --
    // clipping the edge to the uncovered part -- is a different and larger
    // change, and no drawing to hand needs it.
    // WHICH FACE'S DEPTH TO CAST A RUN END'S RAY FROM. A run is a contiguous
    // stretch of face coverage and may be several faces at different depths,
    // so an end takes the NEAREST face that reaches it -- the one a viewer
    // would actually be looking at. Falling back to the nearest face overall
    // keeps the ray in front of the house rather than behind it, which is the
    // safe direction: a ray cast too far back finds a roof that is not really
    // in front and would hide an edge that should show.
    const runDepth = (spans, u) => {
      let best = null;
      spans.forEach(span => {
        if (u < span.lo - 0.05 || u > span.hi + 0.05) return;
        if (best == null || span.depth < best) best = span.depth;
      });
      if (best != null) return best;
      return spans.reduce((d, s) => (d == null || s.depth < d ? s.depth : d), null) ?? 0;
    };

    const edgeVisible = (u, depth, elev = null) => {
      // Asked of EVERY face, not just the house's: a garage standing in front
      // hides an edge exactly as another wing would.
      if (allSpans.some(other => other.depth > depth + SAME_POINT_FT
        && other.lo < u - 0.05 && other.hi > u + 0.05)) return false;
      if (elev != null && behindRoof(atUDepth(u, depth), elev)) return false;
      return true;
    };
    // The band's vertical edges, drawn after every face and roof: a corner
    // line crossing the floor package is a corner whatever is clad over it.
    bandLevels.forEach(({ level, spans, runs, paintedOf }) => {
      const yTopPx = Y(level.floorTop) - 1, yBotPx = Y(level.floorBottom) + 1;
      // Vertical edges through the band: the run boundaries plus any face
      // corner inside a run that isn't hidden behind a nearer face — a jog
      // in the facade keeps its corner line crossing the floor.
      // u -> the depth the edge stands at: a run's end at its nearest face,
      // an interior joint at its own span's (an interior wall's end stands
      // behind the exterior wall, and is hidden by it).
      const edges = new Map();
      runs.filter(run => run.hi - run.lo >= 0.5).forEach(run => {
        // A RUN'S OWN ENDS ARE THE BAND'S ENDS, so they are drawn without
        // asking whether a nearer FACE covers them -- by construction nothing
        // does; that is what makes them ends. But a ROOF in front is a
        // different question, and it was not being asked here at all: on
        // Movie's drawing the second of the two see-through verticals was a
        // run end, which is why gating only the interior edges below removed
        // one of the pair and left its twin.
        //
        // ── AND THE BAND'S ENDS ARE THE PAINTED PARTS', NOT THE RUN'S ─────
        //
        // Movie, 25 Sep, on E1 of his 1 STOREY + GARAGE: "the missing line
        // near middle".
        //
        // THIS IS THE OTHER HALF OF THE CLIP. The fill learned to stop where
        // a garage stands in front of the band; the edges did not, and went
        // on being drawn at the run's own ends -- which by then were UNDER
        // the garage. Measured on that build: the house's faces run u -20..20
        // and the garage's -46..-19, so the band is painted from -19 and its
        // closing edge was drawn at -20, a foot inside the garage wall and
        // invisible behind it. The band simply ran into the garage with
        // nothing terminating it.
        //
        // A RUN WITH NOTHING IN FRONT OF IT IS UNCHANGED: uncovered() hands
        // back the whole span, so its parts' ends ARE the run's ends and the
        // same two lines are drawn as before. Only a clipped run moves, and
        // it moves to where the ink actually stops.
        const midE = (level.floorBottom + level.floorTop) / 2;
        // NO CORNER WHERE THE FACE RUNS ON IN ITS OWN PLANE -- paintFace's
        // `carriesOn`, asked of the band. Movie, 4 Oct: "see that LINE in the
        // wall". A joint between two records at one depth is not a corner,
        // and a band that stops against a wall standing in the same plane
        // (a bilevel's entry front, open past MAIN's floor) stops inside the
        // cladding, not at an edge of the building.
        const same = (a, b) => Math.abs(a - b) < 0.05;
        const flushJoint = (u, depth) => {
          const at = faces.filter(f => same(f.depth, depth));
          const lo = f => Math.min(f.u1, f.u2), hi = f => Math.max(f.u1, f.u2);
          return at.some(f => same(hi(f), u)) && at.some(f => same(lo(f), u));
        };
        const flushStop = (u, depth, part) => faces.some(f => same(f.depth, depth)
          && f.level.wallTop >= level.floorTop - 0.02
          && (f.garage ? -Infinity : f.level.floorTop) <= level.floorBottom + 0.02
          && (same(u, part.lo) ? same(Math.max(f.u1, f.u2), u) : same(Math.min(f.u1, f.u2), u)));
        // The NEAREST span at u: the band's visible face there, where
        // runDepth answers the farthest (a back wall projects onto the same u).
        const nearDepth = u => spans.reduce((d, sp) => (u >= sp.lo - 0.05 && u <= sp.hi + 0.05
          && (d == null || sp.depth > d) ? sp.depth : d), null) ?? runDepth(spans, u);
        (paintedOf.get(run) || []).forEach(part => {
          [part.lo, part.hi].forEach(u => {
            const d = nearDepth(u);
            if (flushStop(u, d, part)) return;
            edges.set(u, d);
          });
        });
        // A JOINT STANDS AT THE NEAREST WALL ENDING THERE, not the first one
        // listed. Movie, 12 Oct, on E4 of a 2 storey with a room over the
        // garage: "the 2nd floor is the corner walls don't show the crease
        // line at corner". Where the house meets the room over the garage
        // three 2ND FL walls end on one u -- an interior partition at -19.75,
        // the front at 10.25 and the room's front at -18.75 -- and the
        // partition, listed first, claimed the edge; every band and face in
        // front then hid it, and the crease broke for the floor's depth. The
        // same u arrives as two floats a hair apart, so it is matched within
        // `same`. An interior wall ending behind a face that runs on is still
        // hidden: that face does not END there, so it is never a candidate.
        const jointAt = new Map();
        spans.forEach(span => [span.lo, span.hi].forEach(u => {
          if (u > run.lo + 0.05 && u < run.hi - 0.05 && !flushJoint(u, span.depth)
            && ![...edges.keys()].some(k => !jointAt.has(k) && same(k, u))) {
            const key = [...jointAt.keys()].find(k => same(k, u));
            if (key == null) { jointAt.set(u, true); edges.set(u, span.depth); }
            else if (span.depth > edges.get(key)) {
              // AND AT THAT WALL'S OWN u, not the one listed first (jb, 27
              // Nov 2026, E1 of TIMBERHOUSE: "that little notch"). A
              // partition ending at 12.958 claimed the joint and the front
              // jog at 13.0 took it over by depth only, so the corner line
              // through the floor strip stood 5/8" off the wall's corner
              // above it -- a short jog in the line at 0'-0".
              edges.delete(key); jointAt.delete(key);
              jointAt.set(u, true); edges.set(u, span.depth);
            }
          }
        }));
      });
      // EACH EDGE DOWN TO WHERE A ROOF IN FRONT TAKES OVER, not all or
      // nothing on the band's middle: over a garage's lean-to the building's
      // corner shows above the sheet and is hidden under it.
      // A BAND DOES NOT HIDE ITS OWN CORNERS. It is recorded flat, at its
      // run's NEAREST face, all the way along -- so at a jog in the facade
      // its strip stood in front of the deeper face's corner and swallowed
      // the very line it was drawing. Movie, 6 Oct, on E4 of his MOD BILEVEL,
      // marking the gaps in the corner line under 0'-0" and at the sill:
      // "that is the wall lines that are missing". Another wing's band in
      // front still hides it, as a nearer wall does.
      // STILL HIDDEN where nearer walls of this floor stand on BOTH sides of
      // it -- two pieces meeting in one plane in front of a deeper wall's end
      // -- which is the case the flat strip was there to cover. Only at a
      // jog, where the nearer wall ENDS, is the corner the building's own.
      const ownBand = b => Math.abs(b.top - level.floorTop) < 0.05
        && Math.abs(b.bottom - level.floorBottom) < 0.05
        && runs.some(run => b.lo >= run.lo - 0.05 && b.hi <= run.hi + 0.05);
      const nearerBothSides = (u, d) => [u - 0.1, u + 0.1].every(x => spans.some(sp =>
        sp.depth > d + SAME_POINT_FT && sp.lo <= x && sp.hi >= x));
      ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
      ctx.beginPath();
      edges.forEach((d, u) => {
        const STEPS = 12;
        let from = null;
        for (let k = 0; k <= STEPS; k++) {
          const e = level.floorTop - (level.floorTop - level.floorBottom) * (k / STEPS);
          // Hidden by a nearer face that stands at this height, or a roof.
          // A nearer floor band is as solid as a nearer wall: a house's own
          // band stands between its walls, and a face test alone saw a gap.
          const seen = !allSpans.some(o => o.depth > d + SAME_POINT_FT
            && o.lo < u - 0.05 && o.hi > u + 0.05 && o.top >= e - SAME_POINT_FT && o.bottom <= e + SAME_POINT_FT)
            && !rimCover.some(b => b.depth > d + SAME_POINT_FT && (!ownBand(b) || nearerBothSides(u, d))
              && b.lo < u - 0.05 && b.hi > u + 0.05 && b.top >= e - SAME_POINT_FT && b.bottom <= e + SAME_POINT_FT)
            && !behindRoof(atUDepth(u, d), e);
          if (seen && from == null) from = e;
          if ((!seen || k === STEPS) && from != null) {
            const to = seen ? level.floorBottom : e;
            ctx.moveTo(X(u), from === level.floorTop ? yTopPx : Y(from));
            ctx.lineTo(X(u), to === level.floorBottom ? yBotPx : Y(to));
            from = null;
          }
        }
      });
      ctx.stroke();
    });

    // Roof silhouette over the faces. The fascia band along the eave is the
    // face-edge pass's, below -- see the note where this pass used to draw it.
    if (lit.length > 1) {
      // Fascia band per eave run — a run breaks where the roof drops out or
      // where a differently-based roof (the garage) takes over the front.
      // The fascia's lower edge carries the roof's shadow — the heaviest
      // roof line on the sheet.
      //
      // AND THE RUNS ARE GROWN TO THE EAVE'S TRUE ENDS FIRST. The silhouette
      // is sampled and stops short of a roof's outer corner; the face edges
      // below know exactly where the eave ends. See extendRunsToEaves for the
      // measurement and for why this is not a filter.
      //
      // THE GROWING HAPPENS BEFORE THE OUTLINE IS DRAWN, and that is the whole
      // of board #453. The ends are worked out up here so the SILHOUETTE can
      // use them too: its end risers used to stand at the last sample, one
      // sample short of the band they cap, leaving a spare vertical a couple
      // of inches inside the roof's edge with the band running on past it.
      // Movie, looking at a garage roof: *"there is usually always an extra
      // line where the fascia is on one side about 1.5\" inwards that should
      // NOT be showing"*. Measured across four elevations of
      // repro-2storey-garage: 1.8", 2.1", 3.0", 3.3", 3.6" — one sampling
      // step, every time, and on ONE end of a run because the other end
      // happened to land on a sample.
      const runs = [];
      let run = null;
      silhouette.forEach((s, i) => {
        if (s.elev == null || (run && run.base !== s.base)) run = null;
        if (s.elev == null) return;
        if (!run) { run = { base: s.base, fascia: s.fascia, u0: s.u, u1: s.u, i0: i, i1: i }; runs.push(run); }
        else { run.u1 = s.u; run.i1 = i; }
      });
      // AND THE WALK CAN RUN THE OTHER WAY. E3 and E4 look back along their
      // axis, so u DESCENDS as the silhouette is sampled and a run comes out
      // of that loop with its ends the wrong way round -- measured on
      // repro-bungalow-garage-roofs E4: `u0 22, u1 -47.708`. Every test
      // downstream reads them as an interval, so an inverted run overlapped
      // no eave and grew by nothing, and `u1 - u0 > 0.5` then threw it away
      // before it could be banded. The band still appeared because the
      // face-edge pass draws it exactly and had nothing of the silhouette's
      // to subtract -- which is why this hid for so long: the ARTIFACT was
      // the stranded riser, and the silhouette's own band was simply absent.
      runs.forEach(r => {
        if (r.u0 <= r.u1) return;
        const u = r.u0; r.u0 = r.u1; r.u1 = u;
        const i = r.i0; r.i0 = r.i1; r.i1 = i;
      });
      // EVERY EAVE EDGE'S TRUE EXTENT, read off the same faces the pass below
      // reads, through the same test -- isEaveEdge is defined once for both,
      // so the two cannot come to different answers about what an eave is.
      const eaveSpans = [];
      if (facesByRoof) {
        facesByRoof.forEach((roofFaces, roof) => {
          const top = roofEaveElev(roof, stack, env);
          roofFaces.forEach(face => {
            const poly = face.points;
            for (let i = 0; i < poly.length; i++) {
              const a = poly[i], b = poly[(i + 1) % poly.length];
              const ea = top + geo().roofFaceRise(face, a, roof.pitch || 4);
              const eb = top + geo().roofFaceRise(face, b, roof.pitch || 4);
              if (!isEaveEdge(ea, eb, top)) continue;
              const ua = a.x * axis.x + a.z * axis.z;
              const ub = b.x * axis.x + b.z * axis.z;
              eaveSpans.push({ u0: Math.min(ua, ub), u1: Math.max(ua, ub), top });
            }
          });
        });
      }
      // TWO SAMPLES OF REACH. One is the corner the probes stepped over; the
      // second is the slack the eps above already allows for a run and an edge
      // that end a sample apart. Anything further off is another surface's
      // eave, seen past the point where this run stopped.
      extendRunsToEaves(runs.map(r => ({ ...r, top: r.base + r.fascia })),
        eaveSpans, 0.05, 2 * silhouetteStep)
        .forEach((grown, index) => {
        runs[index].u0 = grown.u0;
        runs[index].u1 = grown.u1;
      });

      // WHERE A RUN'S END REALLY IS, by the sample that used to stand in for
      // it. Only ends that MOVED are listed: a gable end grows by nothing,
      // because a rake is not an eave and extendRunsToEaves never touches it,
      // so the outline there is left exactly as it was.
      //
      // KEYED BY SAMPLE, NOT BY WHICH END IT IS, so the descending walk above
      // needs no second case here -- a sample knows the u it was grown to
      // whether it opened the run or closed it. A one-sample run is left out:
      // both its risers sit on the same index, so there is no end to tell
      // apart, and it is under the half-foot the banding asks for anyway.
      const grownAt = new Map();
      runs.forEach(r => {
        if (r.i0 === r.i1) return;
        if (Math.abs(r.u0 - silhouette[r.i0].u) > SAME_POINT_FT) grownAt.set(r.i0, r.u0);
        if (Math.abs(r.u1 - silhouette[r.i1].u) > SAME_POINT_FT) grownAt.set(r.i1, r.u1);
      });

      ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      ctx.beginPath();
      let pen = null, penI = -1, prevLit = false;
      // Closing the outline against open air. At a grown end the riser stands
      // at the eave's true edge and is exactly the fascia board: at a roof's
      // outer corner the surface top IS the fascia top, so the run out to it
      // is the last of the slope and the drop from it is 5.5" of board.
      //
      // AND ONLY AGAINST OPEN AIR. Where another roof TAKES OVER the front --
      // a lean-to running on behind the house's own sheet -- this run's end is
      // not an edge of anything: the surface carries on, hidden. The start of
      // such a run has never drawn a riser (see the moveTo below), and the end
      // of one drew a fascia drop hanging in mid-slope with nothing under it.
      // ── A GROWN END RISES PLUMB TO THE ROOF'S HEIGHT THERE ────────────
      //
      // Movie, 23 Oct, E2 and E4 of the clipped gable: "something wrong at
      // the end of the roof". A run grown out to an eave's true end was
      // joined to its last STATION with one line: from the eave height at
      // the grown end up to the station's height, a station away. At a hip
      // end that is the hip, near enough; at a GABLE end seen from the eave
      // side the station is the ridge and the line leaned a station's width
      // -- 1.14 ft on his 380 ft house, a sliver against the exact plumb
      // edge the face pass draws. So the grown end is asked the roof's real
      // height (tallestAtU) and rises plumb to it before the run carries on.
      // On a hip that height is the eave's and nothing changes.
      // Asked a hair inside the run: the grown end is the roof's own edge,
      // where a point-in-polygon test is a coin toss.
      const riserTop = (u, base, fascia, inward) => {
        const top = tallestAtU(u + inward * 0.02);
        return top != null && top > base + fascia + 0.05 ? top : base + fascia;
      };
      const closePen = (openAir = true) => {
        if (!pen) return;
        if (!openAir) { pen = null; return; }
        const u1 = grownAt.has(penI) ? grownAt.get(penI) : pen.u;
        if (u1 !== pen.u) {
          const top = riserTop(u1, pen.base, pen.fascia, u1 > pen.u ? -1 : 1);
          ctx.lineTo(X(u1), Y(top));
          if (top > pen.base + pen.fascia + 0.05) ctx.lineTo(X(u1), Y(pen.base + pen.fascia));
        }
        ctx.lineTo(X(u1), Y(pen.base));
        pen = null;
      };
      // ── A STRAIGHT RAKE IS ONE LINE (jb, 26 Nov 2026) ─────────────────
      //
      // "the fascia boards look wobbly": the outline is 240 stations, and X()
      // and Y() land each on a pixel's centre, so a sloped rake came out as a
      // stair of one-pixel jogs beside the board's own two-point lines under
      // it. A station that lies on the line between the last one kept and the
      // next is not drawn; the pen goes straight through. Only the middle of
      // a run in one roof's base: the ends, steps and grown ends stay.
      // EVERY station passed over is held to the one chord that replaces it,
      // not only to its neighbours, so a gentle drift cannot add up into a
      // line that is neither level nor on the roof.
      const STRAIGHT_FT = 0.01;
      const skipStation = new Set();
      {
        let kept = null;
        let pending = [];
        const onChord = (a, b, p) => {
          const t = (p.u - a.u) / (b.u - a.u);
          return t > 0 && t < 1 && Math.abs(a.elev + (b.elev - a.elev) * t - p.elev) < STRAIGHT_FT;
        };
        silhouette.forEach((st, i) => {
          const next = silhouette[i + 1];
          if (st.elev == null || !kept || kept.elev == null || !next || next.elev == null
            || kept.base !== st.base || next.base !== st.base
            || grownAt.has(i) || Math.abs(next.u - kept.u) < SAME_POINT_FT) {
            pending.forEach(j => skipStation.add(j));
            kept = st; pending = [];
            return;
          }
          if ([...pending, i].every(j => onChord(kept, next, silhouette[j]))) pending.push(i);
          else {
            pending.forEach(j => skipStation.add(j));
            kept = st; pending = [];
          }
        });
      }
      // A ROOF BEHIND ITS OWN PARAPET (jb, 2 Jan 2027) has no outline there:
      // the parapet stands in front and its cap is the top of the building.
      const fronts = faceGeoms.filter(g => g.parapet && g.parapet.front);
      const behindParapet = s => fronts.some(g => s.u > g.loU - 0.02 && s.u < g.hiU + 0.02 && g.tops[0].top > s.elev);
      silhouette.forEach((s, i) => {
        if (s.elev == null || behindParapet(s)) {
          // The pen may have passed over the last stations as straight.
          if (pen && s.elev != null) ctx.lineTo(X(pen.u), Y(pen.elev));
          closePen(s.elev == null);
          prevLit = false;
          return;
        }
        if (pen && pen.base !== s.base) closePen(false);
        if (pen && prevLit && skipStation.has(i)) { pen = s; penI = i; return; }
        // A roof taking over from another — a garage roof running on under
        // the house's overhang — has no vertical edge, so it starts at its
        // surface.
        if (!pen && !prevLit) {
          const u0 = grownAt.has(i) ? grownAt.get(i) : s.u;
          ctx.moveTo(X(u0), Y(s.base));
          if (u0 !== s.u) {
            ctx.lineTo(X(u0), Y(s.base + s.fascia));
            const top = riserTop(u0, s.base, s.fascia, u0 < s.u ? 1 : -1);
            if (top > s.base + s.fascia + 0.05) ctx.lineTo(X(u0), Y(top));
            ctx.lineTo(X(s.u), Y(s.elev));
          }
          else ctx.lineTo(X(u0), Y(s.elev));
        }
        else if (!pen) ctx.moveTo(X(s.u), Y(s.elev));
        else ctx.lineTo(X(s.u), Y(s.elev));
        pen = s; penI = i; prevLit = true;
      });
      closePen();
      ctx.stroke();

      // AND THE BAND ITSELF IS NOT DRAWN HERE. It was, and it could not be
      // hidden: this pass knows a run's u and its base and nothing about
      // what stands in front of it, so the band went down over everything.
      // On Movie's own E3 the attached garage sits BEHIND the house, and its
      // eave was banded straight across twenty-two feet of two-storey wall --
      // a pair of lines crossing the house at second-floor height with
      // nothing there to cast them.
      //
      // `extendRunsToEaves` is why it reached that far, and is not the fault:
      // a run stops a sample or two short of a roof's outer corner and the
      // riser that caps it has to stand at the true end, which is the whole
      // of board #453. Growing a run to the eave's true end is right for the
      // OUTLINE. It is the band that had no business following it across a
      // wall.
      //
      // SO THE FACE-EDGE PASS OWNS THE BAND, ALL OF IT. That pass already
      // draws exactly this band from the real eave polygons -- same two
      // lines, same inks, same 5.5" -- and it tests every station against
      // `hidden`, which is the answer this pass cannot give. It used to
      // subtract whatever was banded here and draw the leftovers; with
      // nothing drawn here it simply draws the eave, hidden stretches left
      // out. One band, one pass, one hidden test.
    }

    // Visible roof edges — eaves, rakes, ridges, hips and valleys — from the
    // real face polygons, drawn wherever no nearer roof surface stands in
    // front. The silhouette only ever answers with the tallest surface at
    // each spot, so a near wing's eave and a viewer-facing gable's rakes
    // stayed invisible behind a taller wing; this pass walks every face edge
    // and hides only the truly hidden stretches.
    if (facesByRoof && facesByRoof.size) {
      // Hidden when a nearer roof covers the point on the paper: the band it
      // projects onto, from the lowest surface the ray crosses (less its
      // fascia) up to the highest — the test `roofClippedTop` runs for walls.
      // A taller roof behind does not hide what passes under it, so each roof
      // is banded on its own rather than compared by height.
      // A roof standing behind a nearer WALL is not visible through it. The
      // wall pass fills opaque and the roof pass strokes over it afterwards,
      // so an attached garage's roof — which dies into the house wall with no
      // eave on that side — drew its whole gable, fascia and all, straight
      // through two storeys of house when the elevation was taken from the
      // far side. Faces carry the tops the wall pass already worked out
      // (plate, gable climb, roof clip), so the cover test is the wall's own
      // painted profile read at the point's u.
      const topAtU = (geom, u) => {
        const tops = geom.tops;
        if (u <= tops[0].u) return tops[0].top;
        for (let i = 1; i < tops.length; i++) {
          if (u > tops[i].u) continue;
          const lo = tops[i - 1], hi = tops[i];
          const t = (u - lo.u) / ((hi.u - lo.u) || 1);
          return lo.top + (hi.top - lo.top) * t;
        }
        return tops[tops.length - 1].top;
      };
      const behindWall = (pt, u, elev) => {
        const depth = pt.x * dir.x + pt.z * dir.z;
        // A parapet hides its roof's edge right to its own ends.
        if (faceGeoms.some(geom => geom.parapet && geom.face.depth > depth + 0.02
          && u > geom.loU - 0.02 && u < geom.hiU + 0.02
          && elev > geom.floor - ROOF_COVER_EPS && elev < geom.tops[0].top)) return true;
        return faceGeoms.some(geom => geom.face.depth > depth + WALL_COVER_EPS
          && u > geom.loU + WALL_EDGE_EPS && u < geom.hiU - WALL_EDGE_EPS
          && elev > geom.floor - ROOF_COVER_EPS
          && elev < topAtU(geom, u) - ROOF_COVER_EPS)
        || rimCover.some(band => band.depth > depth + WALL_COVER_EPS
          && u > band.lo + WALL_EDGE_EPS && u < band.hi - WALL_EDGE_EPS
          && elev > band.bottom - ROOF_COVER_EPS && elev < band.top + ROOF_COVER_EPS);
      };
      // ── THE SEAM BETWEEN TWO COVERS IS COVERED ──────────────────────
      //
      // jb, 14 Nov 2026, E4 of his hand roof (three pieces, a small front
      // gable whose peak meets the big roof's slope): a tick of rake board
      // poking through the back gable just under the peak. Under a rake the
      // gable wall climbs to the board's foot and the board covers from its
      // foot up, and each cover keeps its own hair of slack -- so a line
      // lying ON that seam answered "shown" to both, and the run's end,
      // bisected to the boundary, settled there and drew the front piece's
      // rake from its peak out to the seam. Wall just under the point and
      // roof just over it is a point covered.
      const SEAM_PROBE_FT = 2 * ROOF_COVER_EPS;
      // ── AN EDGE UNDER ANOTHER ROOF IS INSIDE IT ─────────────────────
      //
      // jb, 15 Nov 2026, E2 of the stepped end hipped with a small gable over
      // the part in front (PR #1025), the small piece's fascia made deeper:
      // "the 'hip roof' is shown through the 'gable wall'". The hipped roof's
      // front eave runs straight across under the small gable -- in plan it
      // lies INSIDE the small piece, below its surface, in its attic. Nothing
      // stood in front of it on the ray to the viewer (the small gable's wall
      // is a foot further back, its rake boards above), so the band was drawn
      // across the gable wall's triangle.
      //
      // A point of one roof's edge that lies, in plan, inside another roof
      // and between that roof's fascia foot and its surface is buried in it.
      // The fascia foot is the floor of the test on purpose: a lower roof
      // whose edge runs under an upper roof's overhang is well below that
      // roof's eave and still shows.
      const BURY_EDGE_FT = 0.05;
      const buried = (own, pt, elev) => {
        if (!own) return false;
        let inside = false;
        facesByRoof.forEach((otherFaces, other) => {
          if (inside || other === own) return;
          const opts = other.points || [];
          if (opts.length < 3 || !pointInPolygon(pt, opts)) return;
          for (let i = 0; i < opts.length; i++) {
            if (distToSegment(pt, opts[i], opts[(i + 1) % opts.length]) < BURY_EDGE_FT) return;
          }
          const rise = sectionRoofHeightAt(pt, other, otherFaces);
          if (rise == null) return;
          const base = roofEaveElev(other, stack, env);
          if (elev > base - roofFasciaFt(other) - ROOF_COVER_EPS && elev < base + rise - ROOF_COVER_EPS) inside = true;
        });
        return inside;
      };
      const hidden = (pt, elev, u, own) => {
        if (u != null && behindWall(pt, u, elev)) return true;
        if (behindRoof(pt, elev)) return true;
        if (buried(own, pt, elev)) return true;
        return u != null && behindWall(pt, u, elev - SEAM_PROBE_FT) && behindRoof(pt, elev + SEAM_PROBE_FT);
      };
      // ── WHERE A SHEET CARRIES ON, THERE IS NO EDGE AND NO BOARD ───────
      //
      // Movie, 25 Sep, on the short gable over the garage tie: *"your updated
      // roof has an extra line in it, that should be all one connected
      // roof"*, marking the join in the elevation and again in the roof plan.
      //
      // HE IS RIGHT, AND HALF OF THIS WAS ALREADY DONE. The piece and the
      // stub meet IN THE SAME PLANE -- one is the other continued -- and the
      // fascia board that edge used to wear came off a day earlier for
      // exactly this reason. The LINE stayed. On E1 it happened to lie on the
      // stub's own hip and could not be seen; on E4 it projects to a vertical
      // and is the extra line he marked.
      //
      // SO THE TEST MOVES UP HERE AND IS ASKED PER STATION. An edge is not a
      // thing that is shared or not -- the stub's gable at the house line is
      // shared for the four feet the piece covers and free for the other
      // twenty-two, and only the shared four may go.
      //
      // BOTH ROOFS ARE READ AT ONE POINT, through this roof's own face PLANE
      // (which can be evaluated past its polygon) against the other's
      // surface. Same point, so the pitch cancels and the tolerance only has
      // to beat float noise; asked at two points it would have to cover the
      // slope, which at the format's steepest pitch is a third of a foot.
      const carriedOn = (roof, at, elev) => {
        let on = false;
        facesByRoof.forEach((otherFaces, other) => {
          if (on || other === roof) return;
          const rise = sectionRoofHeightAt(at, other, otherFaces);
          if (rise == null) return;
          if (Math.abs(roofEaveElev(other, stack, env) + rise - elev) < 0.02) on = true;
        });
        return on;
      };
      // OUTWARD FROM THIS ROOF'S OWN FOOTPRINT, so a probe lands on the sheet
      // next door and never back on this one. An edge INTERIOR to a roof -- a
      // hip, a ridge, a valley between its own faces -- has this roof on both
      // sides, and `carriedOn` skips this roof, so it answers no whichever way
      // the normal ends up pointing.
      const outwardOf = (a, b, rpts) => {
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < SAME_POINT_FT) return null;
        const n = { x: -dz / len, z: dx / len };
        const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        return pointInPolygon({ x: mid.x + n.x * 0.05, z: mid.z + n.z * 0.05 }, rpts)
          ? { x: -n.x, z: -n.z } : n;
      };
      const seen = new Set();
      facesByRoof.forEach((roofFaces, roof) => {
        const eaveTop = roofEaveElev(roof, stack, env);
        const pitch = roof.pitch || 4;
        const rpts = roof.points || [];
        const lifts = heelLiftsFt(roof);
        // ── A GABLE END HAS A FRONT AND A BACK, AND ONLY ONE OF THEM ──────
        //
        // Movie, 21 Sep, on the garage roof in E1 FRONT: *"you shouldn't see
        // the bottom of the top choard ... its a cottage roof nor a gable
        // roof"*, and on 22 Sep, with the ridge fixed and the two sloping
        // bands still there, marking them green: *"i can still see the
        // 'lower' line of the top chord (except in the middle where the
        // window is)"*.
        //
        // He is right, and the edges ARE rakes. roof-69's faces:
        //
        //     face 0   (-6,38) (4,38) (-6,48)
        //     face 1   (4,38) (12,38) (22,48) (-6,48)
        //     face 2   (12,38) (22,38) (22,48)
        //
        // `(-6,38)->(4,38)` and `(12,38)->(22,38)` lie flat in plan on the
        // gable line and rise in elevation from eave to ridge: the sloping
        // top edges of the gable end wall. A real rake is a board on edge and
        // shows a top and a bottom, so banding them is right -- FROM THE SIDE
        // THE GABLE FACES.
        //
        // E1 IS NOT THAT SIDE. Its cut sits at z = 48 with `dirVec {x:0,z:1}`,
        // and `behindRoof` a thousand lines up settles the sign: it steps
        // `pt + dir * 0.05` to reach the NEAR point, so +dir is toward the
        // viewer and larger z is nearer. The gable end at z = 38 faces -z,
        // away. What the drafter is looking at is the HIP in front of it --
        // `(4,38)->(-6,48)` -- which projects onto exactly the same line,
        // because both run between the same two points in elevation. A hip is
        // where two planes meet: one line, no board.
        //
        // THE BOARD SAID THIS WAS "NEVER OCCLUSION" AND HAD THE DIRECTION
        // BACKWARDS. It read larger z as farther, concluded the gable faced
        // the viewer, and closed the question. The sign is not a thing to
        // remember: `behindRoof` states it, in this file.
        const gableSegs = rpts.flatMap((a, i) => {
          if (edgeKindOf(roof, i) !== 'gable') return [];
          const b = rpts[(i + 1) % rpts.length];
          const dx = b.x - a.x, dz = b.z - a.z;
          const len = Math.hypot(dx, dz);
          if (len < SAME_POINT_FT) return [];
          // Outward is decided by the RING, not by its winding: a probe off
          // the mid-point either lands inside the footprint or it does not.
          let n = { x: -dz / len, z: dx / len };
          const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
          if (pointInPolygon({ x: mid.x + n.x * 0.1, z: mid.z + n.z * 0.1 }, rpts)) {
            n = { x: -n.x, z: -n.z };
          }
          // ── A BOARD HANGS WHERE THE ROOF STOPS ────────────────────────
          //
          // And sometimes it does not stop. A short gable covering the foot
          // of a garage tie is its own record, abutting the stub it hangs
          // off along one edge -- and that edge is marked `gable` because
          // this app's only way to say "no overhang here" is to say gable,
          // which is also the only way it says "put a rake board on it".
          // Two sheets meeting IN THE SAME PLANE then wore a board between
          // them: measured on a fresh 2 STOREY + GARAGE, E1,
          //
          //     the stub's hip    (8.00,13.227) -> (22.00,8.552)
          //     the piece's edge  (16.00,10.577) -> (22.00,8.552)   on it
          //     a fascia shadow   (22.00,8.102) -> (16.00,10.102)   5 1/2" under
          //
          // -- a pair of parallel lines running down the middle of a roof
          // with no gable under them, which is the artefact Movie marked in
          // green once already and had reverted for.
          //
          // SO THE TEST IS WHETHER ANOTHER SHEET CARRIES ON. The edge's own
          // face gives a PLANE, and a plane can be read past its polygon --
          // so this roof's surface and every other roof's are both asked at
          // ONE point, a hair outside the edge. Same point, so the pitch
          // cancels and the tolerance only has to beat float noise; ask them
          // at two points and the slack would have to cover the slope, which
          // at the format's steepest pitch is a third of a foot.
          const inward = { x: mid.x - n.x * 0.02, z: mid.z - n.z * 0.02 };
          const own = roofFaces.find(face => pointInPolygon(inward, face.points));
          if (own) {
            const past = { x: mid.x + n.x * 0.02, z: mid.z + n.z * 0.02 };
            if (carriedOn(roof, past, eaveTop + geo().roofFaceRise(own, past, pitch))) return [];
          }
          return [{ a, b, toward: n.x * dir.x + n.z * dir.z }];
        });
        // A rake LIES ALONG one gable edge; a ridge spanning gable-to-gable
        // (the dropped garage) touches two different ones and is no rake.
        //
        // AND THE EDGE MUST FACE THIS ELEVATION. 0.01 rather than 0 so a
        // gable running exactly along the line of sight -- its end seen edge
        // on, where there is no face to show a board on either -- falls out
        // rather than landing on the sign of a rounding error.
        const onGable = (p, q) => gableSegs.some(s => s.toward > 0.01
          && distToSegment(p, s.a, s.b) < 0.1 && distToSegment(q, s.a, s.b) < 0.1);
        roofFaces.forEach(face => {
          const poly = face.points;
          for (let i = 0; i < poly.length; i++) {
            // A SEAM IS NOT AN EDGE: where a roof's cut split one face into
            // pieces, the plane carries on across the join (geometry-2d's
            // cutRoofFaces marks them).
            if (face.seams && face.seams[i]) continue;
            const a = poly[i], b = poly[(i + 1) % poly.length];
            const key = [a, b].map(p => `${p.x.toFixed(2)},${p.z.toFixed(2)}`).sort().join('|');
            if (seen.has(key)) continue;   // shared ridge/hip/valley: once is enough
            seen.add(key);
            const ea = eaveTop + geo().roofFaceRise(face, a, pitch);
            const eb = eaveTop + geo().roofFaceRise(face, b, pitch);
            const ua = a.x * axis.x + a.z * axis.z;
            const ub = b.x * axis.x + b.z * axis.z;
            if (Math.abs(ub - ua) < 0.05 && Math.abs(eb - ea) < 0.05) continue; // end-on: a point
            const samples = Math.min(48, Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.5)));
            // The probe direction for this edge, worked out once: the same
            // station cannot need two of them.
            const outward = outwardOf(a, b, rpts);
            // WHETHER THIS EDGE SHOWS AT `t`, as one question, so the walk
            // below and the refinement after it cannot answer it differently.
            //
            // NO LINE WHERE THE SHEET DOES NOT STOP. Probed just past the
            // edge, on this face's own plane, so the two sheets are compared
            // where they would meet rather than where either ends.
            //
            // AND TAKEN A HAIR INSIDE THE EDGE, which is not fussiness. An
            // edge's ENDPOINTS are corners, and at a corner the probe lands
            // exactly on the neighbouring roof's own boundary, where
            // inside-or-out is a coin toss. Measured on the tie's piece, E4:
            // its 3 ft edge against the house gets three stations, the one at
            // the shared corner read as "carried on", and a foot and a half of
            // a line that should be there went with it. Touching at a corner
            // is not being continued.
            const showsAt = t => {
              const pt = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
              const u = ua + (ub - ua) * t;
              const elev = ea + (eb - ea) * t;
              if (u < uMin - SAME_POINT_FT || u > uMax + SAME_POINT_FT || hidden(pt, elev, u, roof)) return false;
              const tp = Math.min(Math.max(t, 0.02), 0.98);
              const past = {
                x: a.x + (b.x - a.x) * tp + (outward ? outward.x * 0.05 : 0),
                z: a.z + (b.z - a.z) * tp + (outward ? outward.z * 0.05 : 0),
              };
              return !(outward && carriedOn(roof, past,
                eaveTop + geo().roofFaceRise(face, past, pitch)));
            };
            // ── AND A RUN ENDS AT THE EDGE, NOT AT THE LAST STATION ───────
            //
            // Movie, 26 Sep, on the corner above the tie: "this little 'wall
            // not fully dark' spot still has light area".
            //
            // THE RUN WAS STOPPING A STATION SHORT. Where a garage roof dies
            // into the house, its gable-end edge is carried on by the tie's
            // sheet for the part the tie covers and shows for the rest -- and
            // the boundary between them is wherever the tie starts, which is
            // nothing to do with where the stations fall. Measured on E4 of a
            // twoStorey-garage: the edge runs x 8..22, ten stations 1.4 ft
            // apart, the tie takes over at x = 16, and the last station that
            // showed was x = 15. So the line stopped at e 10.902 with the
            // tie's own top at 10.577, leaving FOUR INCHES where the wall
            // corner underneath is half painted over by the roof's fill and
            // nothing draws it back.
            //
            // BISECTED, because the station spacing is a sampling choice and
            // the boundary is not. Twelve halvings of a 14 ft edge land inside
            // a twentieth of an inch, and they are spent only at a boundary --
            // an edge wholly shown or wholly hidden pays nothing.
            const edgeBetween = (tShown, tHidden) => {
              let lo = tShown, hi = tHidden;
              for (let i = 0; i < 12; i += 1) {
                const mid = (lo + hi) / 2;
                if (showsAt(mid)) lo = mid; else hi = mid;
              }
              return lo;
            };
            const stations = [];
            for (let s = 0; s <= samples; s += 1) {
              const t = s / samples;
              stations.push({ t, shown: showsAt(t) });
            }
            const atT = t => ({ u: ua + (ub - ua) * t, e: ea + (eb - ea) * t });
            const runs = [];
            let run = null;
            stations.forEach((st, i) => {
              if (!st.shown) { run = null; return; }
              const prev = stations[i - 1], next = stations[i + 1];
              if (!run) {
                const t0 = prev ? edgeBetween(st.t, prev.t) : st.t;
                const p = atT(t0);
                run = { u0: p.u, e0: p.e, u1: p.u, e1: p.e, t0, t1: t0 };
                runs.push(run);
              }
              const t1 = next && !next.shown ? edgeBetween(st.t, next.t) : st.t;
              const q = atT(t1);
              run.u1 = q.u; run.e1 = q.e; run.t1 = t1;
            });
            const eave = isEaveEdge(ea, eb, eaveTop, lifts);
            // A RAISED EAVE's board hangs off its own top, the lift higher.
            const boardTop = eave ? eaveTop + eaveLiftOf(ea, eb, eaveTop, lifts) : eaveTop;
            // AND A RAKE SLOPES, which is what makes it a rake and not the
            // ridge the rake runs up to. `onGable` asks only whether both
            // ends of an edge lie on a gable PLAN edge, and the flat top of
            // a gable end lies on it as squarely as the sloped sides do.
            //
            // THIS TEST WAS WRITTEN ONCE ALREADY, 21 Sep, and in the wrong
            // place: on the fascia-band branch alone, where it fixed the
            // band Movie was looking at -- *"you shouldn't see the bottom of
            // the top choard"* -- and left the other reader of `rake`, the
            // soffit return sixty lines down, still calling the ridge a
            // rake. Measured on proto/repro-movie-garage-2storey.draft, E1,
            // with the band gone: a solid w1 line still ran level at
            // `u 4..6, e 11.452`, one board under the ridge at 11.902 and
            // exactly the 2 ft of overhang long. A soffit return closes the
            // open corner under a rake's low end; a ridge has no such
            // corner, and nothing to close it with.
            //
            // So the test belongs to the WORD, not to one painter of it.
            // The run-level slope test on the band branch below stays: a run
            // is a visible piece of an edge, not the edge, and that one is
            // guarding run extent rather than answering "is this a rake".
            const rake = !eave && onGable(a, b) && Math.abs(eb - ea) > 0.05;
            // A run too short to be an edge paints nothing, and the corner it
            // stands on is not "shown" for the soffit return either — a rake
            // hidden behind the house all but its bottom point once hung its
            // soffit line off that one surviving station.
            //
            // MEASURED AS A LENGTH, AND AGAINST THE DRAWING'S OWN SHORTEST
            // EDGE. This used to read "more than 0.05 on either axis", which
            // was a way of saying "spanned more than one station" back when a
            // run's ends WERE stations. Now that they are refined to the real
            // boundary, a run that covers a single station has a real extent
            // and eleven of them appeared across proto/ at 0.05..0.08 ft --
            // an inch of ink at a corner, saying nothing.
            //
            // HALF A FASCIA. Counted over every fixture, the shortest edge
            // this painter draws is 0.4500 ft, which is ROOF_FASCIA_IN: the
            // depth of the board, drawn wherever an eave is cut off square.
            // So half of it is below anything real by a factor of two and
            // above every sliver by three, and it moves if the board does.
            const drawn = runs.filter(r =>
              Math.hypot(r.u1 - r.u0, r.e1 - r.e0) > fasciaFt / 2);
            drawn.forEach(r => {
              if (eave) {
                // An eave wears the fascia band: the light top line and the
                // heavy shadow along its bottom. THE WHOLE BAND IS DRAWN
                // HERE -- this run is already a VISIBLE stretch of the eave,
                // every station of it past `hidden`, which is why the band
                // moved off the silhouette pass and onto this one.
                const spans = [{ u0: Math.min(r.u0, r.u1), u1: Math.max(r.u0, r.u1) }];
                // THE BOARD WEARS ITS FINISH when the finishes are asked for
                // (EXT. FINISH): a siding fascia over a siding wall is the
                // same surface carried up, lines and all. PFM and stucco
                // paint plain, which is what the band has always been.
                const bandFP = opts && opts.finishes ? window.DraftFinishPatterns : null;
                if (bandFP && finishById) {
                  const bandFinish = (window.DraftWallTypes.fasciaFinishById || finishById)(fasciaSkinAt(roof, a, b, ea, eb));
                  spans.filter(sp => sp.u1 - sp.u0 > 0.2).forEach(sp => {
                    const x0 = X(sp.u0), x1 = X(sp.u1);
                    const yT = Y(boardTop), yB = Y(boardTop - roofFasciaFt(roof));
                    ctx.save();
                    ctx.beginPath();
                    ctx.moveTo(x0, yT); ctx.lineTo(x1, yT); ctx.lineTo(x1, yB); ctx.lineTo(x0, yB);
                    ctx.closePath();
                    ctx.clip();
                    bandFP.drawFinish(ctx, { x0, x1, yTop: yT, yBottom: yB, pxPerFt }, bandFinish, C);
                    ctx.restore();
                  });
                }
                spans.filter(sp => sp.u1 - sp.u0 > 0.2).forEach(sp => {
                  ctx.strokeStyle = ink(0.6); ctx.lineWidth = 1;
                  ctx.beginPath();
                  ctx.moveTo(X(sp.u0), Y(boardTop)); ctx.lineTo(X(sp.u1), Y(boardTop));
                  ctx.stroke();
                });
                // ── THE BOARD'S FOOT IS ASKED ON ITS OWN ───────────────
                //
                // Movie, 5 Oct, on E3 of a MOD BILEVEL: "the top peak of the
                // roof should extend up above the eave of the 2nd floor roof
                // (main fl roof peak it is in front)". The run above is where
                // the eave's TOP shows, and the heavy line 5.5" under it was
                // drawn the whole length of that run -- straight across the
                // main roof's ridge, which stands nearer and between the two.
                // So the foot gets its own visibility, at its own height.
                const footE = boardTop - roofFasciaFt(roof);
                const tLo = Math.min(r.t0, r.t1), tHi = Math.max(r.t0, r.t1);
                // Half-foot stations, then bisected to the real boundary the
                // way the run's own ends are: a ridge poking 1 1/2" past the
                // board is under a foot wide, and painting every station of
                // every eave at a finer spacing costs the mutation sweeps.
                const steps = Math.max(2, Math.ceil(Math.abs(r.u1 - r.u0) / 0.5));
                const footShows = t => !hidden(
                  { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, footE, ua + (ub - ua) * t, roof);
                const footEdge = (tIn, tOut) => {
                  let lo = tIn, hi = tOut;
                  for (let i = 0; i < 8; i += 1) {
                    const mid = (lo + hi) / 2;
                    if (footShows(mid)) lo = mid; else hi = mid;
                  }
                  return lo;
                };
                const ts = [];
                for (let k = 0; k <= steps; k += 1) ts.push(tLo + (tHi - tLo) * k / steps);
                const shows = ts.map(footShows);
                const feet = [];
                let foot = null;
                ts.forEach((t, k) => {
                  if (!shows[k]) { foot = null; return; }
                  if (!foot) {
                    const t0 = k > 0 ? footEdge(t, ts[k - 1]) : t;
                    foot = { u0: ua + (ub - ua) * t0, u1: 0 };
                    feet.push(foot);
                  }
                  const t1 = k < ts.length - 1 && !shows[k + 1] ? footEdge(t, ts[k + 1]) : t;
                  foot.u1 = ua + (ub - ua) * t1;
                });
                const shownFeet = feet.filter(f => Math.abs(f.u1 - f.u0) > 0.05)
                  .map(f => ({ u0: Math.min(f.u0, f.u1), u1: Math.max(f.u0, f.u1) }));
                // THE BAND, HANDED OUT: EXT. FINISH aims a click at it to
                // pick this roof (the fascia is a thing a drafter can see
                // and point at, where the roof plane behind is a line).
                if (opts && Array.isArray(opts.fasciaBands)) {
                  shownFeet.forEach(f => opts.fasciaBands.push({
                    roofId: roof.id, u0: f.u0, u1: f.u1, top: boardTop, foot: footE }));
                }
                // ── THE SEAM RULE AT THE FOOT ──────────────────────────
                //
                // jb, 13 Nov 2026: "if wall is siding and fascia is PFM there
                // should be a seam still" -- and no seam where the wall flush
                // under the board wears what the board wears. A wall is
                // flush when its face stands within one wall of the eave's
                // line and its head reaches the board's foot; with an
                // overhang the fascia stands off the wall and the heavy
                // line is the eave's shadow, whatever either wears.
                const edgeDepth = ((a.x + b.x) / 2) * dir.x + ((a.z + b.z) / 2) * dir.z;
                const fasciaSkin = fasciaSkinAt(roof, a, b, ea, eb);
                const seamlessAt = u => faceGeoms.some(g =>
                  u > g.loU - SAME_POINT_FT && u < g.hiU + SAME_POINT_FT
                  && Math.abs(g.face.depth - edgeDepth) < FLUSH_FT
                  && underBoard(topAtU(g, u), footE, roofFasciaFt(roof))
                  // What the wall wears at its head, bands included: vinyl
                  // laid as a band under a stucco board keeps the line.
                  && sameSkin(skinAtFt(g.face.wall, topAtU(g, u) - 0.01, faceLines(g)), fasciaSkin));
                const lined = [];
                shownFeet.forEach(f => {
                  const n = Math.max(1, Math.ceil((f.u1 - f.u0) / 0.25));
                  let open = null;
                  for (let k = 0; k < n; k += 1) {
                    const u0 = f.u0 + (f.u1 - f.u0) * k / n, u1 = f.u0 + (f.u1 - f.u0) * (k + 1) / n;
                    if (seamlessAt((u0 + u1) / 2)) { open = null; continue; }
                    if (!open) { open = { u0, u1 }; lined.push(open); }
                    open.u1 = u1;
                  }
                });
                // ── A SHORT PIECE OF FOOT IS DRAWN LIGHT ───────────────
                //
                // jb, 1 Dec 2026, TIMBER E2 / LAYOUT 2 ELEVATIONS, where the
                // main eave ends over the stucco strip: "for this short eave
                // line can we make it lighterweight, if a user needs it
                // darker they can draw over on the elevation with a LINE" --
                // "about 1 ft long horiz line near bottom of 18\" fascia".
                // The rest of that board's foot is hidden or seamless, and
                // the foot left showing was a foot-long heavy dash. A piece
                // shorter than SHORT_FOOT_FT goes on in the board's own top
                // pen (light, 1px); every longer run keeps the heavy shadow.
                const SHORT_FOOT_FT = 1.5;
                lined.filter(f => f.u1 - f.u0 > 0.05).forEach(f => {
                  const short = f.u1 - f.u0 < SHORT_FOOT_FT;
                  ctx.strokeStyle = short ? ink(0.6) : INK;
                  ctx.lineWidth = short ? 1 : 2.25;
                  ctx.beginPath();
                  ctx.moveTo(X(f.u0), Y(footE)); ctx.lineTo(X(f.u1), Y(footE));
                  ctx.stroke();
                });
                ctx.strokeStyle = INK; ctx.lineWidth = 2.25;
              } else if (rake && Math.abs(r.u1 - r.u0) > 0.2
                && Math.abs(r.e1 - r.e0) > 0.05) {
                // A rake wears its fascia too: the sloped board along the
                // gable edge, top line light, heavy shadow 5.5" under it.
                //
                // AND A RAKE SLOPES, WHICH IS WHY THE SECOND TEST IS THERE.
                // `onGable` asks whether both ends of an edge lie on a gable
                // plan edge, and a RIDGE that terminates at that edge passes
                // -- so the flat top of a gable end was wearing a fascia
                // board. Measured on proto/repro-movie-garage-2storey.draft,
                // E1: three runs on roof-69's gable edge, `u -6..4` rising,
                // `u 4..12` FLAT at 11.885, `u 12..22` falling, all three
                // banded. The middle one is the ridge, and a ridge is where
                // two planes meet: no board, one line.
                //
                // Movie, looking at exactly that: *"you shouldn't see the
                // bottom of the top choard in the front elevation"*.
                //
                // 0.05 ft is the same slack the run filter above uses to
                // decide a run has any extent at all, rather than a second
                // tolerance invented here.
                const drop = roofFasciaFt(roof);
                if (opts && Array.isArray(opts.fasciaBands)) {
                  opts.fasciaBands.push({ roofId: roof.id, u0: r.u0, u1: r.u1,
                    e0: r.e0, e1: r.e1, drop });
                }
                // THE RAKE BOARD WEARS ITS FINISH too, the eave's way: on EXT.
                // FINISH a siding board up a siding gable is the same
                // surface, and with the seam gone below it a plain band
                // would still read as a different one.
                const rakeFP = opts && opts.finishes ? window.DraftFinishPatterns : null;
                if (rakeFP && finishById) {
                  const rakeFinish = (window.DraftWallTypes.fasciaFinishById || finishById)(fasciaSkinAt(roof, a, b, ea, eb));
                  const xa = X(r.u0), xb = X(r.u1);
                  ctx.save();
                  ctx.beginPath();
                  ctx.moveTo(xa, Y(r.e0)); ctx.lineTo(xb, Y(r.e1));
                  ctx.lineTo(xb, Y(r.e1 - drop)); ctx.lineTo(xa, Y(r.e0 - drop));
                  ctx.closePath();
                  ctx.clip();
                  rakeFP.drawFinish(ctx, { x0: Math.min(xa, xb), x1: Math.max(xa, xb),
                    yTop: Y(Math.max(r.e0, r.e1)), yBottom: Y(Math.min(r.e0, r.e1) - drop), pxPerFt },
                  rakeFinish, C);
                  ctx.restore();
                }
                ctx.strokeStyle = ink(0.6); ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(X(r.u0), Y(r.e0)); ctx.lineTo(X(r.u1), Y(r.e1));
                ctx.stroke();
                // ── AND ITS FOOT IS ASKED ON ITS OWN, as the eave's is ───────
                //
                // jb, 15 Nov 2026, the two gables on a stepped end: "the top
                // chord bottom line of the top roof goes through the bottom
                // roof fascia but shouldn't". The big gable's rake runs down
                // into the small gable's peak; its TOP stays clear of the
                // small roof the whole run, so the run is shown -- but the
                // board's foot, 5 1/2" under, passes behind the small gable's
                // rake board in front, and was drawn across it. Stations and
                // halving, the eave foot's own way.
                ctx.strokeStyle = INK; ctx.lineWidth = 2.25;
                {
                  const tLo = Math.min(r.t0, r.t1), tHi = Math.max(r.t0, r.t1);
                  const at = t => ({ p: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t },
                    u: ua + (ub - ua) * t, e: ea + (eb - ea) * t - drop });
                  const footShows = t => { const q = at(t); return !hidden(q.p, q.e, q.u, roof); };
                  const edgeT = (tIn, tOut) => {
                    let lo = tIn, hi = tOut;
                    for (let i = 0; i < 10; i += 1) {
                      const mid = (lo + hi) / 2;
                      if (footShows(mid)) lo = mid; else hi = mid;
                    }
                    return lo;
                  };
                  const steps = Math.max(2, Math.ceil(Math.abs(r.u1 - r.u0) / 0.25));
                  const ts = [];
                  for (let k = 0; k <= steps; k += 1) ts.push(tLo + (tHi - tLo) * k / steps);
                  const shows = ts.map(footShows);
                  const feet = [];
                  let foot = null;
                  ts.forEach((t, k) => {
                    if (!shows[k]) { foot = null; return; }
                    if (!foot) { foot = { t0: k > 0 ? edgeT(t, ts[k - 1]) : t, t1: t }; feet.push(foot); }
                    foot.t1 = k < ts.length - 1 && !shows[k + 1] ? edgeT(t, ts[k + 1]) : t;
                  });
                  // ── THE SEAM RULE UP THE RAKE ──────────────────────────
                  //
                  // jb, 16 Nov 2026, E1 of his front gable (roof-64, no
                  // overhang, an 18" stucco board over a stucco gable wall):
                  // "they didnt BLEND together, there is still a seam line
                  // showing where the edge of the fascia is". The eave's foot
                  // asked the seam rule; the rake's never did. Same test, read
                  // up the slope: a gable wall whose face stands within one
                  // wall of the rake's line and whose climbing top meets the
                  // board's foot, wearing what the board wears, is one
                  // surface with it -- no line. An overhang stands the board
                  // off the wall, and the line is its shadow again.
                  const rakeDepth = ((a.x + b.x) / 2) * dir.x + ((a.z + b.z) / 2) * dir.z;
                  const rakeSkin = fasciaSkinAt(roof, a, b, ea, eb);
                  const seamlessAt = q => faceGeoms.some(g =>
                    q.u > g.loU - SAME_POINT_FT && q.u < g.hiU + SAME_POINT_FT
                    && Math.abs(g.face.depth - rakeDepth) < FLUSH_FT
                    && underBoard(topAtU(g, q.u), q.e, drop)
                    && sameSkin(skinAtFt(g.face.wall, topAtU(g, q.u) - 0.01, faceLines(g)), rakeSkin));
                  const lined = [];
                  feet.forEach(f => {
                    const n = Math.max(1, Math.ceil(Math.abs(at(f.t1).u - at(f.t0).u) / 0.25));
                    let open = null;
                    for (let k = 0; k < n; k += 1) {
                      const t0 = f.t0 + (f.t1 - f.t0) * k / n, t1 = f.t0 + (f.t1 - f.t0) * (k + 1) / n;
                      if (seamlessAt(at((t0 + t1) / 2))) { open = null; continue; }
                      if (!open) { open = { t0, t1 }; lined.push(open); }
                      open.t1 = t1;
                    }
                  });
                  lined.forEach(f => {
                    const p0 = at(f.t0), p1 = at(f.t1);
                    if (Math.hypot(p1.u - p0.u, p1.e - p0.e) <= 0.05) return;
                    ctx.beginPath();
                    ctx.moveTo(X(p0.u), Y(p0.e)); ctx.lineTo(X(p1.u), Y(p1.e));
                    ctx.stroke();
                  });
                }
              } else {
                ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(X(r.u0), Y(r.e0)); ctx.lineTo(X(r.u1), Y(r.e1));
                ctx.stroke();
              }
            });
            const overhang = Number(roof.overhang) || 0;
            if (rake && drawn.length && overhang > 0.05) {
              // The metal soffit closes the corner: a line from the low
              // point of the rake fascia straight back to the house wall,
              // the flat soffit plane under the eave-overhang triangle.
              // The reach back to the wall runs ALONG the rake's plan
              // direction — the EAVE-side offset at the corner — so it is
              // measured by projecting the corner's BONEYARD master point
              // (the wall corner it was offset from) onto that direction.
              // Halved-gable builds (board #252) and intent-pulled edges
              // both land the line exactly on the wall face this way;
              // roof.overhang stays the fallback for unlinked roofs.
              const drop = roofFasciaFt(roof);
              const lo = ea <= eb ? { p: a, u: ua, e: ea } : { p: b, u: ub, e: eb };
              const hi = ea <= eb ? { p: b, u: ub, e: eb } : { p: a, u: ua, e: ea };
              const len = Math.hypot(hi.p.x - lo.p.x, hi.p.z - lo.p.z) || 1;
              const rux = (hi.p.x - lo.p.x) / len, ruz = (hi.p.z - lo.p.z) / len;
              const srcPt = rpts.find(rp => Math.hypot(rp.x - lo.p.x, rp.z - lo.p.z) < 0.05);
              const masterPt = srcPt?.srcId ? env.masterPointById(srcPt.srcId) : null;
              const along = masterPt
                ? (masterPt.x - lo.p.x) * rux + (masterPt.z - lo.p.z) * ruz : NaN;
              // ── TWO FEET BACK FROM THE EAVE, NOT TWO FEET UP THE RAKE ──────
              //
              // Movie, 23 Oct, E3 of the clipped gable, a small red mark at
              // the porch wall's end: "one of the eave is missing a small
              // soffit line". The return ran `overhang` feet ALONG the rake
              // from its foot, which on a rake square to its eave is the
              // overhang and lands on the wall; on his 45 rake two feet of
              // rake is 1.41 ft of eave, and the line stopped 0.58 ft short
              // of the wall with a gap in the plate line. The wall is one
              // overhang inside the EAVE, so the reach along the rake is the
              // overhang over the rake's share of the eave's normal -- the
              // same number as before on every square gable, and the whole
              // way to the wall on a diagonal one.
              const footAt = rpts.findIndex(rp => Math.hypot(rp.x - lo.p.x, rp.z - lo.p.z) < 0.05);
              const edgeKind = k => edgeKindOf(roof, k);
              const eaveAtFoot = footAt < 0 ? null
                : edgeKind(footAt) === 'eave' ? [rpts[footAt], rpts[(footAt + 1) % rpts.length]]
                  : edgeKind(footAt - 1) === 'eave' ? [rpts[(footAt + rpts.length - 1) % rpts.length], rpts[footAt]] : null;
              let fallback = overhang;
              if (eaveAtFoot) {
                const ex = eaveAtFoot[1].x - eaveAtFoot[0].x, ez = eaveAtFoot[1].z - eaveAtFoot[0].z;
                const el = Math.hypot(ex, ez) || 1;
                const across = Math.abs(rux * (-ez / el) + ruz * (ex / el));
                if (across > 0.2) fallback = overhang / across;
              }
              const reach = Number.isFinite(along) && along > 0.05 ? along : fallback;
              const wallU = (lo.p.x + rux * reach) * axis.x + (lo.p.z + ruz * reach) * axis.z;
              const shown = drawn.some(r => Math.min(r.u0, r.u1) - 0.1 <= lo.u
                && lo.u <= Math.max(r.u0, r.u1) + 0.1);
              // ── ONLY WHERE THE RAKE'S FOOT MEETS AN EAVE ──────────────
              //
              // Movie, 23 Oct, E3 of the clipped gable, a short level line
              // marked blue beside the corner crease: "lines shouldn't be
              // there (should be deleted)". The soffit return below is the
              // eave's soffit seen from the gable end, running from the
              // rake's low corner back to the wall -- and it assumed every
              // rake runs down to an eave. His x = 0 rake runs down to the
              // 45 rake instead: two rakes meeting at a clipped corner, no
              // eave, no soffit, and the line stood two feet into the air
              // at the corner's height. So the foot is asked which plan
              // edges meet at its corner, and a corner between two gable
              // edges draws none of this.
              //
              // AND A JOINT IS NO EAVE EITHER. jb, 14 Nov 2026, on his hand
              // roof: the big roof's rake over a small front gable ends where
              // its piece meets the front piece along a JOINT, and the return
              // ran level from there two feet across the gable wall. A joint
              // is where two sheets meet; there is no soffit to close.
              const noSoffit = k => edgeKind(k) === 'gable' || edgeKind(k) === 'joint';
              const atEave = footAt < 0 || !noSoffit(footAt) || !noSoffit(footAt - 1);
              if (shown && atEave && reach > 0.05 && Math.abs(wallU - lo.u) > 0.2
                && lo.u >= uMin - SAME_POINT_FT && lo.u <= uMax + SAME_POINT_FT) {
                const wallUc = Math.max(uMin, Math.min(uMax, wallU));
                const soffitE = lo.e - drop;
                ctx.strokeStyle = INK; ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(X(lo.u), Y(soffitE));
                ctx.lineTo(X(wallUc), Y(soffitE));
                ctx.stroke();
                // GABLE CORNER treatments (board #252). Everything below is
                // metal matching the fascia — one blended family, drawn in
                // the soffit/crease inks, never the heavy silhouette.
                const style = env.gableCornerStyle();
                const du = hi.u - lo.u;
                if (Math.abs(du) > 0.3) {
                  const undersideAt = u => lo.e + (u - lo.u) / du * (hi.e - lo.e) - drop;
                  if (style === 'return') {
                    // SOFFIT RETURN: the eave soffit wraps the corner — a
                    // short cornice-return band continuing the eave fascia
                    // across the gable face, capped with a vertical seam.
                    const dirIn = Math.sign(wallU - lo.u) || 1;
                    const retLen = Math.min(Math.abs(wallU - lo.u), 1.25);
                    const uEnd = lo.u + dirIn * retLen;
                    ctx.strokeStyle = ink(0.6); ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(X(lo.u), Y(lo.e)); ctx.lineTo(X(uEnd), Y(lo.e));
                    ctx.stroke();
                    ctx.strokeStyle = INK; ctx.lineWidth = 2.25;
                    ctx.beginPath();
                    ctx.moveTo(X(lo.u), Y(lo.e - drop)); ctx.lineTo(X(uEnd), Y(lo.e - drop));
                    ctx.stroke();
                    ctx.lineWidth = 1.25;
                    ctx.beginPath();
                    ctx.moveTo(X(uEnd), Y(lo.e));
                    ctx.lineTo(X(uEnd), Y(lo.e - drop));
                    ctx.stroke();
                  } else if (style === 'porkchop' || style === 'boxed') {
                    // PORK CHOP: the boxed corner return — the little
                    // pyramid between the rake underside, the soffit line,
                    // and this inner vertical face at the wall. (The
                    // vertical the owner removed from FLAT CLOSE returns
                    // here on purpose: this corner is metal, not wall
                    // finish, so the seam against the wall exists.)
                    ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
                    ctx.beginPath();
                    ctx.moveTo(X(wallUc), Y(lo.e - drop));
                    ctx.lineTo(X(wallUc), Y(undersideAt(wallU)));
                    ctx.stroke();
                    if (style === 'boxed') {
                      // FULL BOXED RAKE: the pork chop soffit runs end to
                      // end — the box's wall-side edge parallels the rake
                      // underside the whole way up, stopping under the
                      // apex where it meets its twin from the other slope
                      // in a single peak vertex.
                      const peakE = lo.e - drop + (hi.u - wallU) / du * (hi.e - lo.e);
                      ctx.lineWidth = 1;
                      ctx.beginPath();
                      ctx.moveTo(X(wallUc), Y(lo.e - drop));
                      ctx.lineTo(X(Math.max(uMin, Math.min(uMax, hi.u))), Y(peakE));
                      ctx.stroke();
                    }
                  }
                }
              }
            }
          }
        });
        // The fascia creases at every plan corner: where the roof edge
        // changes direction (an outside corner, or a valley landing on a
        // re-entrant one) a thin vertical seam crosses the 5.5" band.
        rpts.forEach((pt, i) => {
          const prev = rpts[(i + rpts.length - 1) % rpts.length];
          const next = rpts[(i + 1) % rpts.length];
          const kindPrev = edgeKindOf(roof, i - 1);
          const kindNext = edgeKindOf(roof, i);
          if (kindPrev === 'gable' && kindNext === 'gable') return;
          // AND NOT AT A CORNER BETWEEN TWO JOINTS, OR A JOINT AND A GABLE
          // (jb, 13 Nov 2026, E2 of his busted hip: ticks on the eave line
          // under the ridge). A busted roof's ridge ends are corners of its
          // PIECES -- joint meets joint at (9.8, 1) on his house -- and each
          // piece creased its fascia there, 5.5" of board hanging at eave
          // height under a ridge 4 ft up. A crease is a fold in the fascia
          // BOARD, and the board runs along EAVES: a corner with no eave on
          // either side has no board to fold.
          if (kindPrev !== 'eave' && kindNext !== 'eave' && (kindPrev === 'joint' || kindNext === 'joint')) return;
          const d1 = { x: pt.x - prev.x, z: pt.z - prev.z };
          const d2 = { x: next.x - pt.x, z: next.z - pt.z };
          const cross = d1.x * d2.z - d1.z * d2.x;
          const l1 = Math.hypot(d1.x, d1.z), l2 = Math.hypot(d2.x, d2.z);
          if (l1 < 0.05 || l2 < 0.05 || Math.abs(cross) < 0.02 * l1 * l2) return;
          const u = pt.x * axis.x + pt.z * axis.z;
          // A corner stands at the lower of the two eaves meeting there: a
          // raised eave beside a plain one comes down to it on the plain
          // one's plane before the corner.
          // Only the EAVES meeting there count (jb, 7 Dec 2026): a raised
          // eave turning onto a rake has no plain eave to come down to, and
          // its crease hung a tick at the old plate under it.
          const eaveLifts = [i - 1, i].filter(k => !['gable', 'sloped', 'joint', 'flush'].includes(edgeKindOf(roof, k))).map(k => heelLiftAt(roof, k));
          const cornerTop = eaveTop + (eaveLifts.length ? Math.min(...eaveLifts) : 0);
          if (u < uMin - SAME_POINT_FT || u > uMax + SAME_POINT_FT || hidden(pt, cornerTop, u, roof)) return;
          // ── AND NOT WHERE THE EAVE SIMPLY CARRIES ON ────────────────
          //
          // Movie, 25 Sep, on E4 of a 2 STOREY + GARAGE, twice: "the
          // exterior front house line is showing through in the roof and at
          // main floor level", then "the line still visible through the roof
          // on the 2 storey with garage".
          //
          // IT IS NOT A WALL LINE. Read off the tape at the house's front
          // wall line, u -20 on repro-tie-gable E4:
          //
          //     seq 57/58   the garage band   u -48.00..-20.00   e 8.10..8.55
          //     seq 64/65   the stub's band   u -20.00..-17.00   e 8.10..8.55
          //     seq 60      a riser           u -20.00           e 8.10..8.55
          //     seq 68      the same riser again
          //
          // -- one straight eave, banded in two pieces because it is carried
          // by two roof POLYGONS, and each polygon creased its own end. Drawn
          // twice, at 1.25 against the band's own 1, so it reads heavier than
          // the band it crosses and lands exactly on the house's front wall
          // line, which is what made it look like the wall showing through.
          //
          // THE FILE ALREADY KNOWS THIS SENTENCE. `carriedOn` was written for
          // the roof EDGE pass, for the same defect one component over --
          // Movie, on the short gable over the garage tie: "your updated roof
          // has an extra line in it, that should be all one connected roof".
          // A corner is a corner of the POLYGON; whether it is a corner of
          // the BUILDING is a question about the sheet next door, and this
          // asks the same helper rather than growing a second answer.
          //
          // PROBED ALONG THE BOARD, PAST THE CORNER -- not across it, and not
          // at the corner itself. `carriedOn(roof, pt, ...)` answers no here:
          // pt is on the neighbour's own boundary, where inside-or-out is a
          // coin toss, and the edge pass's note says exactly that ("Touching
          // at a corner is not being continued") and clamps its stations away
          // from the ends for it. The question a CREASE asks has a direction
          // the edge pass's has not: does a sheet next door carry this same
          // board straight on through? So each of the two edges is followed
          // PAST pt -- outside this polygon by construction, since the
          // polygon turns there -- and the neighbour is asked at that point.
          //
          // AND A HAIR INWARD WITH IT, which the measurement forced. The two
          // sheets share the eave LINE, so a probe that only steps along it
          // lands on the neighbour's boundary too and answers the same coin
          // toss. Measured on repro-tie-gable E4: the shared corner is
          // (22.00, 20.00), the garage roof runs z 20..48 and the stub
          // z 17..20, both out to x 22 -- and the along-only probe
          // (22.00, 19.90) sits exactly on the stub's own edge.
          //
          // The nudge is 1/4", against 1 3/4" along, because it climbs the
          // slope: `carriedOn` matches surfaces to 0.02 ft, and at the
          // format's steepest pitch 1/4" inward gains well under that while
          // a whole inch would not.
          const inwardOf = (a, b) => {
            const n = outwardOf(a, b, rpts);
            return n ? { x: -n.x * 0.02, z: -n.z * 0.02 } : { x: 0, z: 0 };
          };
          const stepPast = (dir, len, a, b) => {
            const inw = inwardOf(a, b);
            return { x: pt.x + dir.x / len * 0.15 + inw.x,
              z: pt.z + dir.z / len * 0.15 + inw.z };
          };
          const past = [
            stepPast(d1, l1, prev, pt),
            stepPast({ x: -d2.x, z: -d2.z }, l2, pt, next),
          ];
          if (past.some(p => carriedOn(roof, p, cornerTop))) return;
          // ── AND NOT A BOARD BEHIND THE HOUSE (jb, 1 Dec 2026, TIMBER E3,
          // BACK: "cut from probably the front eave where its shorter is
          // showing through on the back as a short line where the heel is"
          // -- "shouldn't show"). Visibility above is asked at the crease's
          // TOP. The porch roof's corner on the far side of the house has
          // its 18" board's top at 20.21, which is right where the main
          // rake's top edge crosses that u, so it read as showing, and the
          // whole 18" crease was drawn down through the main rake board and
          // the soffit under it. A crease whose middle stands behind a wall
          // of the house is a board on the far side: not drawn.
          if (behindRoof(pt, cornerTop - roofFasciaFt(roof) / 2)) return;
          ctx.strokeStyle = INK; ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(X(u), Y(cornerTop));
          ctx.lineTo(X(u), Y(cornerTop - roofFasciaFt(roof)));
          ctx.stroke();
        });
      });
    }

    // ── A DECK HIDES THE LINES BEHIND IT (jb, 22 Nov 2026) ──────────────
    //
    // jb, on E1 with a deck across the front, two corner lines circled where
    // they ran down through the deck's band: "these lines behind shouldn't
    // show on the deck floor". The band goes down in the painter's sort and
    // covers the FACES behind it, but the line passes above -- the rim
    // bands' corner lines, the face edges -- are drawn after every face and
    // know nothing of decks, so they were laid straight over it.
    //
    // SO EACH DECK IS LAID BACK DOWN HERE, after those passes, but only where
    // nothing nearer than the deck stands: a wall or floor band in front
    // keeps its own fill and its own edge lines, and so does nearer concrete. The band is cut into cells
    // at every nearer occluder's edge, a cell is kept when no occluder covers
    // its middle, and a kept cell gives up a pixel on any side an occluder
    // bounds, so that occluder's edge line is left whole. Far decks first,
    // so a nearer deck still laps a farther one.
    // A SOLID WALL GUARD (jb, 2 Jan 2027) stands on that edge, and is laid
    // back down the same way, over the deck behind it.
    const deckOccluders = [...allSpans, ...rimBands,
      // The sill plate over the concrete stands with it, as in the stair pass below.
      ...fdnGeoms.map(g => ({ lo: g.lo, hi: g.hi, depth: g.depth, bottom: g.baseE,
        top: g.garage ? g.topE : Math.max(g.topE, fdn.wallTop) }))];
    deckPieces.slice().concat(solidBands).sort((a, b) => a.depth - b.depth).forEach(band => {
      const near = deckOccluders.filter(o => o.depth > band.depth + SAME_POINT_FT
        && o.hi > band.lo + SAME_POINT_FT && o.lo < band.hi - SAME_POINT_FT
        && o.top > band.bottom + SAME_POINT_FT && o.bottom < band.top - SAME_POINT_FT);
      const us = [...new Set([band.lo, band.hi, ...near.flatMap(o => [o.lo, o.hi])
        .filter(u => u > band.lo && u < band.hi)])].sort((a, b) => a - b);
      const es = [...new Set([band.bottom, band.top, ...near.flatMap(o => [o.bottom, o.top])
        .filter(e => e > band.bottom && e < band.top)])].sort((a, b) => a - b);
      const covered = (u, e) => near.some(o => o.lo < u && o.hi > u && o.bottom < e && o.top > e);
      const cells = [];
      for (let i = 0; i < us.length - 1; i++) {
        for (let j = 0; j < es.length - 1; j++) {
          const um = (us[i] + us[i + 1]) / 2, em = (es[j] + es[j + 1]) / 2;
          if (covered(um, em)) continue;
          // Pull a side in a pixel where the neighbour across it is covered.
          const du = (us[i + 1] - us[i]) / 2 + 1e-3, de = (es[j + 1] - es[j]) / 2 + 1e-3;
          // At the band's own edge it reaches a pixel OUT instead, so the
          // deck's outline, stroked on that edge, is laid down whole.
          cells.push({
            x0: X(us[i]) + (covered(um - du, em) ? 1 : (i === 0 ? -1 : 0)),
            x1: X(us[i + 1]) - (covered(um + du, em) ? 1 : (i === us.length - 2 ? -1 : 0)),
            yT: Y(es[j + 1]) + (covered(um, em + de) ? 1 : (j === es.length - 2 ? -1 : 0)),
            yB: Y(es[j]) - (covered(um, em - de) ? 1 : (j === 0 ? -1 : 0)),
          });
        }
      }
      if (!cells.length) return;
      ctx.save();
      // POLYGONS, NOT rect(): the harnesses' recording context keeps a clip
      // only from a path it saw drawn (see paintRimBand's cladding clip).
      ctx.beginPath();
      cells.forEach(c => {
        ctx.moveTo(c.x0, c.yT); ctx.lineTo(c.x1, c.yT);
        ctx.lineTo(c.x1, c.yB); ctx.lineTo(c.x0, c.yB); ctx.closePath();
      });
      ctx.clip();
      paintDeckBand(band);
      ctx.restore();
    });

    // ── THE POSTS, AND THE PILES UNDER THEM ─────────────────────────────
    //
    // pilePosts says which piles carry a post and how high it goes. Painted
    // LAST, after the walls and the roof: a post out in the open stands in
    // front of the house it holds up, and painted with the piles it would be
    // under every wall face that follows. Behind the house it is hidden the
    // way a pile is -- by a foundation nearer than it over its station --
    // and here by ANY nearer concrete, since a post is no part of the
    // garage's beam arrangement the way the garage's own piles are.
    //
    // The post is solid, 5 1/2" wide, from the top of the concrete up to
    // what it carries; the pile is its own width, solid above grade and
    // dashed below it down off the sheet, as every pile is.
    const drawn = [];
    posts.forEach(post => {
      const u = post.point.x * axis.x + post.point.z * axis.z;
      if (u < uMin - 0.5 || u > uMax + 0.5) return;
      const depth = post.point.x * dir.x + post.point.z * dir.z;
      if (fdnGeoms.some(g => g.depth > depth + 1 && u > g.lo + 0.05 && u < g.hi - 0.05)) return;
      const painted = paintPostStack(ctx, X, Y, post, u, fdn.grade, yBottom, C, INK, ink);
      drawn.push({ u: Number(u.toFixed(3)), foot: Number(post.foot.toFixed(4)),
        lowest: Number(painted.lowest.toFixed(4)), ...(post.efoot ? { efoot: true } : {}),
        top: Number(post.top.toFixed(4)), carries: post.carries,
        ...(post.cap ? { capTop: Number(post.cap.top.toFixed(4)), capBottom: Number(post.cap.bottom.toFixed(4)),
          capIn: post.cap.sizeIn } : {}),
        sizeIn: post.sizeIn, shape: post.shape, ...(post.base ? { base: post.base.kind } : {}) });
    });
    if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-posts', JSON.stringify(drawn));

    // ── A DECK STAIR IN FRONT IS LAID BACK DOWN OVER THE DECK AND POSTS ──
    //
    // jb, 1 Dec 2026, TIMBER E3, a stair coming down off the side deck
    // toward the back: "the stairs don't show properly from the back view
    // where i should see the top nosing and stringers ... and the pile is in
    // front of it but the stairs and conc should be in front". The stair
    // goes down in the painter's sort, but two passes come after it: the
    // deck laid back down over the line passes (above) and the posts with
    // their piles, painted last. Neither knows the stair, so the deck's band
    // covered its top (the nosing, the backer, the stringers' heads) and a
    // post behind it stood over its treads and pad.
    //
    // So each stair piece is painted again here, far first, everywhere
    // except where something NEARER than it stands: a wall, a rim band, the
    // foundation (to the sill's top), a deck, a post or a railing. Where
    // nothing nearer stands, the stair is the nearest thing there and this
    // is the right paint; where something does, the sort's paint stays.
    // A grid of cells at every occluder's edge is cut out of the clip, so
    // the holes never overlap and one even-odd path does it.
    if (deckStairPieces.length) {
      const postOcc = posts.map(post => {
        const u = post.point.x * axis.x + post.point.z * axis.z;
        const half = Math.max(post.sizeIn || 0, post.cap?.sizeIn || 0, 12) / 24;
        return { lo: u - half, hi: u + half, depth: post.point.x * dir.x + post.point.z * dir.z,
          top: post.top, bottom: -Infinity };
      });
      const railOcc = railingSays.map((r, i) => ({ lo: r.lo, hi: r.hi, depth: railingItems[i]?.depth ?? -Infinity,
        top: r.top, bottom: r.top - 4 }));
      const occ = [...allSpans, ...rimBands, ...deckPieces, ...postOcc, ...railOcc,
        ...fdnGeoms.map(g => ({ lo: g.lo, hi: g.hi, depth: g.depth, bottom: g.baseE,
          top: g.garage ? g.topE : Math.max(g.topE, fdn.wallTop) }))];
      let overDeck = 0;
      deckStairPieces.slice().sort((a, b) => a.depth - b.depth).forEach(piece => {
        if (!piece.skirt && deckPieces.some(d => d.depth < piece.depth - 0.05 && d.hi > piece.lo && d.lo < piece.hi
          && d.top > piece.bottom && d.bottom < piece.top)) overDeck += 1;
        const near = occ.filter(o => o.depth > piece.depth + 0.05
          && o.hi > piece.lo - 0.5 && o.lo < piece.hi + 0.5 && o.top > piece.bottom - 0.5 && o.bottom < piece.top + 0.5);
        const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
        // The grid reaches a few pixels past the piece, so its outline's
        // stroke is cut with it.
        const pad = 3 / pxPerFt;
        const lo = piece.lo - pad, hi = piece.hi + pad, bottom = piece.bottom - pad, top = piece.top + pad;
        const us = [...new Set([lo, hi, ...near.flatMap(o => [clamp(o.lo, lo, hi), clamp(o.hi, lo, hi)])])].sort((a, b) => a - b);
        const es = [...new Set([bottom, top, ...near.flatMap(o => [clamp(o.bottom, bottom, top), clamp(o.top, bottom, top)])])].sort((a, b) => a - b);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-1e5, -1e5); ctx.lineTo(1e5, -1e5); ctx.lineTo(1e5, 1e5); ctx.lineTo(-1e5, 1e5); ctx.closePath();
        for (let i = 0; i + 1 < us.length; i += 1) {
          for (let j = 0; j + 1 < es.length; j += 1) {
            const um = (us[i] + us[i + 1]) / 2, em = (es[j] + es[j + 1]) / 2;
            if (!near.some(o => o.lo < um && o.hi > um && o.bottom < em && o.top > em)) continue;
            const x0 = X(us[i]), x1 = X(us[i + 1]), y0 = Y(es[j + 1]), y1 = Y(es[j]);
            const l = Math.min(x0, x1), r = Math.max(x0, x1), t = Math.min(y0, y1), b = Math.max(y0, y1);
            ctx.moveTo(l, t); ctx.lineTo(l, b); ctx.lineTo(r, b); ctx.lineTo(r, t); ctx.closePath();
          }
        }
        ctx.clip('evenodd');
        piece.draw();
        ctx.restore();
      });
      // How many stair pieces stand in front of a deck they overlap: the
      // ones that pass used to leave under the deck's band.
      if (ctx.canvas && ctx.canvas.setAttribute) ctx.canvas.setAttribute('data-deck-stairs-over-deck', String(overDeck));
    }

    // Grade, heavy, straight across the sheet — the exposed concrete stands
    // on it and everything below it reads dashed.
    //
    // ── A HOLOGRAM'S PASS GIVES ITS CLIP BACK ON THE WAY OUT ─────────────
    //
    // Movie, 25 Oct: "something is the matter with the elevations ... now i
    // can't see any elevations (in the LAYOUT area". A hologram's pass is
    // always PINNED and never fitted, so it took the margin clip above --
    // and left here without the restore at the bottom. A suite paints
    // straight onto the sheet, so every suite on the drawing left one more
    // save and one more clip on LAYOUT's canvas: screen margins (64px a
    // side) cut into a viewport an inch or two high, which on E1 left a
    // strip of window tags and on everything drawn after it -- E2, the next
    // viewport, the same canvas -- nothing at all. Twenty-two suites, no
    // elevations. The drawing's own lines were being drawn the whole time.
    if (hologramPass(opts)) {
      if (pinClip) ctx.restore();
      return true;
    }
    runOverlay(opts, { x0, y0, pxPerFt, uMin, yTop, external: Boolean(fit) });
    paintElevationPhotos(ctx, cut, { x0, y0, pxPerFt, uMin, yTop }, opts, true, viewRoom);
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(marginL - 18, Y(fdn.grade));
    ctx.lineTo(w - marginR, Y(fdn.grade));
    ctx.stroke();
    // THE WHOLE FIT GOES BACK, not just the mapping: the span and the
    // margins it was fitted into, so a page (or a spec) can say what scale
    // the cushion should have produced and check the one it got.
    paintElevationMarks(env, ctx, cut, X, Y, pxPerFt, C, opts,
      { x0, y0, pxPerFt, uMin, yTop, uMax, yFit, w, h, marginL, marginR, marginT, marginB,
        cushion: fit || pin ? 0 : screenCushion(opts) });
    if (pinClip) ctx.restore();
    return true;
  }

  // Heel height: the fascia board plus whatever the pitch gains over the
  // overhang. MODEL.dc.html computed this from its own arguments while the
  // fascia constant it needs lived here -- the number and the formula using it
  // in different files.
  const roofHeelIn = (pitch, overhangFt) => ROOF_FASCIA_IN + overhangFt * pitch;

  window.DraftCutView = Object.freeze({
    STANDARDS: Object.freeze({
      GARAGE_SLAB_THICKNESS_IN,
      GARAGE_SLAB_ABOVE_GRADE_IN,
      GARAGE_SLAB_SLOPE_IN_PER_FT,
      GARAGE_SLAB_AT_DOOR_IN,
      GARAGE_SLAB_FLAT_AT_FT,
      GARAGE_DOOR_BUCK_IN,
      DOOR_THRESHOLD_IN,
      GARAGE_BEAM_PLATE_IN,
    GARAGE_BEAM_CONCRETE_IN,
      GRADE_BELOW_FOUNDATION_TOP_FT,
      GARAGE_BEAM_ABOVE_GRADE_FT,
      DETACHED_BEAM_ABOVE_GRADE_IN,
      GARAGE_SILL_BELOW_HOUSE_FT,
      GARAGE_EDGE_DEPTH_IN,
      ROOF_FASCIA_IN,
    }),
    roofHeelIn,
    garageSlabBelowConcreteIn,
    garageDoorOpeningFt,
    garageDepthFt,
    cutAxis,
    sectionLevelStack,
    deckStairBuilds, deckSkirtBuilds,
    windowWellBuilds,
    elevationWallAt,
    extendRunsToEaves,
    sectionWallCrossings,
    cutViewExtents,
    elevationFaces,
    dormerGables,
    faceSillFt,
    roofBaseElev,
    roofEaveElev,
    gableSoffitSpans,
    roofHeelShiftFt,
    pilePosts,
    railingProfiles,
    ponyWallProfiles,
    stairNosingLinesBy,
    headroomBand,
    headroomInkOf,
    headroomLookOf,
    HEADROOM_TEXT_SIZES,
    HEADROOM_CODE_MIN_FT,
    heldOver,
    framingPieces,
    openPadPosts,
    overhangSoffitRuns,
    POST_SIZE_IN,
    // RIGID INSULATION (jb, 22 Dec 2026): the records, their defaults and words.
    rigidInsulationRecords,
    rigidTotalIn,
    RIGID_KINDS,
    RIGID_LABELS,
    RIGID_DEFAULTS,
    RIGID_GAP_FT,
    garageBearing,
    garageLiftFt,
    garageLevel,
    garageConcreteTop,
    garageSlabTop,
    garageFloorAt,
    doorPoint,
    stackWallSpanFt,
    stackedWindowPieces,
    windowDepthBands,
    windowSillFt,
    sameGarageBody,
    gradeFromBearing,
    frostWallTop,
    garageSillDropFt,
    garageFoundationKind,
    floorRuns,
    garageOfWall,
    garageOfRoof,
    garageOfFloor,
    isGarageRoof,
    bodyDrift,
    sectionRoofHeightAt,
    drawCutView,
    elevNoteBox,
    drawSectionWall,
    drawElevationView,
    // The ink table and the two ways to get one: paper by default, or the
    // skin a page is wearing.
    PAPER_INKS,
    inksFromSkin,
  });
})();
}
