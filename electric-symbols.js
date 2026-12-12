// Electric symbols — every mark on jb's ELECTRIC sheets, drawn once.
//
// jb, 5-6 Dec 2026: three of his own plan sets (a duplex, a two-storey, a mod
// bi-level) are the reference; the legend on each lists TEL / CABLE / LAN
// JACK, 220V and 110V AC POWER OUTLET, SWITCH, VENT FAN, VENT FAN / LIGHT,
// LED UNDERCABINET LIGHT, RECESSED LIGHT, WALL MOUNTED LIGHT, CEILING
// MOUNTED LIGHT and SWITCH/LIGHT WIRE; the plans add SD and SD/CO DET.
// The rules for where each goes: the AUTO ELECTRIC PLAN rules page
// (https://claude.ai/artifact/2YjwpZboZpAdoufeLKjTvR).
//
// COLOUR (jb, 6 Dec 2026): "make it red in model and then if they print
// black and white a black line thin-med thickness" -- "they can still print
// in color and print them red". So the ink is the CALLER's: RED by default,
// `{ ink: '#000', weight: 'print' }` for a black and white sheet.
//
// SIZES ARE IN FEET ON THE PLAN, measured off jb's sheets at 3/32" = 1'-0"
// (600 dpi: 56 px to the foot) -- an outlet circle about 4", a ceiling light
// about 8" with its ticks out to 1'-2", a vent fan a foot square. A symbol is
// drawn at `u` screen px per foot, so it grows and shrinks with the plan the
// way a fixture does.
//
// THE FRAME: the origin is the placement point. A WALL device's origin is on
// the wall's face and its +y runs into the room, so the mark turns with its
// wall; a CEILING or FLOOR device draws upright about its centre.
//
// The outlet family (wallOutlet / floorOutlet / ceilingOutlet at `size` =
// the circle's diameter in px) is the September API MODEL.dc.html, SPECS
// and plan-composition still call; it is kept as it was.
(() => {
  'use strict';

  const RED = '#d0021b';
  const BLACK = '#000000';

  // ── THE SEPTEMBER OUTLET FAMILY (unchanged API) ───────────────────────────
  const STEM = 0.62;   // how far the two lines run past the circle
  const GAP = 0.34;    // spacing between them, centre to centre
  const BOX = 1.9;     // side of the square around the boxed outlets
  const LABEL = 0.62;  // label cap height

  const outletMark = (ctx, size) => {
    const r = size / 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    const half = (GAP * size) / 2;
    const start = Math.sqrt(Math.max(0, r * r - half * half));
    const end = r + STEM * size;
    ctx.beginPath();
    ctx.moveTo(-half, start); ctx.lineTo(-half, end);
    ctx.moveTo(half, start); ctx.lineTo(half, end);
    ctx.stroke();
  };

  const MIN_LABEL_PX = 7;
  const outletLabel = (ctx, size, text, side) => {
    const h = Math.max(MIN_LABEL_PX, LABEL * size);
    ctx.save();
    ctx.font = `${h}px ui-monospace, monospace`;
    ctx.textBaseline = 'middle';
    const off = (BOX * size) / 2 + h;
    if (side === 'below') {
      ctx.textAlign = 'center'; ctx.fillText(text, 0, off);
    } else if (side === 'above') {
      ctx.textAlign = 'center'; ctx.fillText(text, 0, -off);
    } else if (side === 'left') {
      ctx.textAlign = 'right'; ctx.fillText(text, -off, 0);
    } else {
      ctx.textAlign = 'left'; ctx.fillText(text, off, 0);
    }
    ctx.restore();
  };

  const wallOutlet = (ctx, size) => outletMark(ctx, size);
  const boxedOutlet = (ctx, size, text, side = 'below') => {
    const s = BOX * size;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.save();
    ctx.translate(0, -(STEM * size) / 2);
    outletMark(ctx, size);
    ctx.restore();
    outletLabel(ctx, size, text, side);
  };
  const floorOutlet = (ctx, size, side) => boxedOutlet(ctx, size, 'FLR', side);
  const ceilingOutlet = (ctx, size, side) => boxedOutlet(ctx, size, 'CEIL', side);

  const drawDevice = (ctx, draw, x, y, size, rotation = 0, ink = RED) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = Math.max(1, size * 0.09);
    ctx.lineCap = 'round';
    draw(ctx, size);
    ctx.restore();
  };

  // ── jb's LEGEND, in feet ──────────────────────────────────────────────────
  const circle = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); };
  const line = (ctx, x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };

  // 110V: a circle with two lines straight through it, square to the wall.
  // 220V: the same with three lines. The lines start AT the wall's face and
  // stop there (jb, 7 Dec 2026: "the outlets should just touch the edge of
  // the wall (not peirce the wall line)").
  // The 220V's circle 140% of the 110V's (jb, 7 Dec 2026: "the 110 with 2
  // lines is good size, the one 220v with 3 lines needs to be bigger about
  // 140%").
  const OUTLET_R = 0.18, OUTLET_220_R = 0.18 * 1.4, OUTLET_CY = 1.45;
  const outletLines = n => (ctx, u) => {
    const r = (n === 3 ? OUTLET_220_R : OUTLET_R) * u, cy = r * OUTLET_CY;
    circle(ctx, 0, cy, r);
    const gap = r * (n === 3 ? 0.55 : 0.7);
    for (let i = 0; i < n; i += 1) {
      const x = (i - (n - 1) / 2) * gap;
      line(ctx, x, 0, x, 2 * cy);
    }
  };

  // SWITCH: the dollar sign standing square to its wall, its head on the
  // wall's face and its foot out in the room, where the wire leaves it (jb,
  // 7 Dec 2026: "the switches should also touch the wall line like that,
  // with the $ perp to the wall", "the bottom of the $ that isn't touching
  // the wall").
  const SWITCH_H = 0.42;
  const dollarFrame = (ctx, u) => {
    const h = SWITCH_H * u;
    ctx.translate(0, h * 0.5);
    return h;
  };
  const switchMark = (ctx, u) => {
    ctx.save();
    const h = dollarFrame(ctx, u);
    ctx.font = `${h}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, 0);
    ctx.restore();
  };

  // THREE-WAY SWITCH (a light worked from two places, as at every stair on
  // jb's sheets): the dollar sign with a small 3 at its foot.
  const switch3Mark = (ctx, u) => {
    switchMark(ctx, u);
    ctx.save();
    const h = dollarFrame(ctx, u);
    ctx.font = `${h * 0.55}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('3', h * 0.28, h * 0.28);
    ctx.restore();
  };

  // CEILING MOUNTED LIGHT: a circle with four short ticks out on the
  // diagonals. RECESSED LIGHT: a circle with a cross inside it.
  // ONE SIZE OF LIGHT CIRCLE (jb, 7 Dec 2026: "make the main round light
  // fixtures slightly smaller and make these 3 slightly bigger so all the
  // circles have the same diameter"): ceiling, recessed, wall, the vanity's
  // bulbs and the fan / light's light all draw this radius.
  const LIGHT_R = 0.27;
  const ceilingLight = (ctx, u, rFt = LIGHT_R) => {
    const r = rFt * u;
    circle(ctx, 0, 0, r);
    const d = Math.SQRT1_2;
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sy]) =>
      line(ctx, sx * d * r, sy * d * r, sx * d * r * 1.6, sy * d * r * 1.6));
  };
  const recessedLight = (ctx, u) => {
    const r = LIGHT_R * u, d = Math.SQRT1_2 * r;
    circle(ctx, 0, 0, r);
    line(ctx, -d * 0.75, -d * 0.75, d * 0.75, d * 0.75);
    line(ctx, -d * 0.75, d * 0.75, d * 0.75, -d * 0.75);
  };
  // WALL MOUNTED LIGHT: a bar on the wall, a short stem, the light's circle.
  const wallLight = (ctx, u) => {
    const r = LIGHT_R * u, stem = 0.32 * u, bar = 0.2 * u;
    line(ctx, -bar, 0, bar, 0);
    line(ctx, 0, 0, 0, stem);
    circle(ctx, 0, stem + r, r);
  };
  // VENT FAN: a foot square with lines across. VENT FAN / LIGHT: the square
  // with a ceiling light in it.
  const FAN_FT = 0.95;
  const ventFan = (ctx, u) => {
    const s = FAN_FT * u;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    for (let i = 1; i <= 5; i += 1) {
      const y = -s / 2 + (s * i) / 6;
      line(ctx, -s * 0.36, y, s * 0.36, y);
    }
  };
  const fanLight = (ctx, u) => {
    const s = FAN_FT * u;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ceilingLight(ctx, u, LIGHT_R);
  };
  // LED UNDERCABINET LIGHT: a small light, under the upper cabinet's face.
  const undercab = (ctx, u) => {
    ctx.save(); ctx.translate(0, 0.55 * u); ceilingLight(ctx, u, 0.13); ctx.restore();
  };
  // THE VANITY LIGHT, one over each basin as jb draws it (MAZ ensuite, jb 7
  // Dec 2026): a line along the wall, three bulbs out over the basin, and a
  // short line from the wall line out to each bulb.
  const VANITY_BULB_X = 0.75, VANITY_BULB_Y = 0.9, VANITY_LINE_X = 1.05;
  const vanityBar = (ctx, u) => {
    line(ctx, -VANITY_LINE_X * u, 0, VANITY_LINE_X * u, 0);
    [-VANITY_BULB_X, 0, VANITY_BULB_X].forEach(x => {
      line(ctx, x * u, 0, x * u, (VANITY_BULB_Y - LIGHT_R) * u);
      ctx.save(); ctx.translate(x * u, VANITY_BULB_Y * u); ceilingLight(ctx, u, LIGHT_R); ctx.restore();
    });
  };
  // SD and SD/CO DET.: a plain circle, the words beside it, upright.
  const detector = words => (ctx, u, turn) => {
    const r = 0.3 * u;
    circle(ctx, 0, 0, r);
    ctx.save();
    ctx.rotate(-turn);
    const h = 0.42 * u;
    ctx.font = `${h}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(words, r + 0.15 * u, 0);
    ctx.restore();
  };
  // THE JACKS: a stem from the wall and a triangle at its end. TEL open with
  // a bar across, CABLE open, LAN filled; the two-storey legend's combined
  // TEL/CABLE/LAN jack filled with the bar.
  const jack = ({ fill, bar }) => (ctx, u) => {
    const stem = 0.18 * u, w = 0.2 * u, h = 0.3 * u;
    line(ctx, 0, 0, 0, stem);
    ctx.beginPath();
    ctx.moveTo(0, stem); ctx.lineTo(-w, stem + h); ctx.lineTo(w, stem + h); ctx.closePath();
    if (fill) ctx.fill();
    ctx.stroke();
    if (bar) line(ctx, -w * 1.2, stem + h, w * 1.2, stem + h);
  };
  // A CEILING FAN (the September kind): a hub and four blades.
  const ceilingFan = (ctx, u) => {
    const r = 0.12 * u, blade = 0.6 * u;
    circle(ctx, 0, 0, r);
    [0, 1, 2, 3].forEach(i => {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * (r + blade / 2), Math.sin(a) * (r + blade / 2), blade / 2, blade / 6, a, 0, Math.PI * 2);
      ctx.stroke();
    });
  };
  const boxed = text => (ctx, u) => boxedOutlet(ctx, 0.36 * u, text, 'below');

  // ── THE KINDS ─────────────────────────────────────────────────────────────
  // Every kind the drawing format stores, with its host, its legend words
  // and its mark. `legend` false: a kind kept for files that hold it but not
  // on jb's legend.
  const KINDS = Object.freeze({
    outlet: { host: 'wall', label: '110V AC POWER OUTLET', draw: outletLines(2) },
    'stove-outlet': { host: 'wall', label: '220V AC POWER OUTLET', draw: outletLines(3), legendLift: -0.37 },
    'dryer-outlet': { host: 'wall', label: '220V AC POWER OUTLET', draw: outletLines(3), legend: false },
    switch: { host: 'wall', label: 'SWITCH', draw: switchMark },
    switch3: { host: 'wall', label: 'THREE-WAY SWITCH', draw: switch3Mark, legend: false },
    'wall-light': { host: 'wall', label: 'WALL MOUNTED LIGHT', draw: wallLight, legendLift: -0.43 },
    undercab: { host: 'wall', label: 'LED UNDERCABINET LIGHT', draw: undercab, legendLift: -0.55 },
    // In the legend each mark sits centred on its row (`legendLift`, in its own
    // feet) and the big ones are drawn smaller (`legendScale`), so none meets
    // the next.
    vanity: { host: 'wall', label: 'VANITY LIGHT', draw: vanityBar, legendLift: -0.66 },
    tel: { host: 'wall', label: 'TEL. JACK', draw: jack({ bar: true }) },
    cable: { host: 'wall', label: 'CABLE JACK', draw: jack({}) },
    lan: { host: 'wall', label: 'LAN JACK', draw: jack({ fill: true }) },
    jack: { host: 'wall', label: 'TEL/CABLE/LAN JACK', draw: jack({ fill: true, bar: true }) },
    light: { host: 'ceiling', label: 'CEILING MOUNTED LIGHT', draw: (c, u) => ceilingLight(c, u) },
    pot: { host: 'ceiling', label: 'RECESSED LIGHT', draw: recessedLight },
    chandelier: { host: 'ceiling', label: 'CEILING MOUNTED LIGHT', draw: (c, u) => ceilingLight(c, u), legend: false },
    'vent-fan': { host: 'ceiling', label: 'VENT FAN', draw: ventFan },
    'fan-light': { host: 'ceiling', label: 'VENT FAN / LIGHT', draw: fanLight },
    fan: { host: 'ceiling', label: 'CEILING FAN', draw: ceilingFan, legend: false },
    smoke: { host: 'ceiling', label: 'SMOKE DETECTOR', draw: detector('SD') },
    'co-smoke': { host: 'ceiling', label: 'SMOKE / CO DETECTOR', draw: detector('SD/CO') },
    'floor-ac': { host: 'floor', label: 'FLOOR OUTLET', draw: boxed('FLR'), legend: false },
    'ceiling-ac': { host: 'ceiling', label: 'CEILING OUTLET', draw: boxed('CEIL'), legend: false },
  });

  // jb's legend, in his order (the duplex sheet, page 16), then the two the
  // two-storey legend and plans add.
  const LEGEND = Object.freeze(['tel', 'cable', 'lan', 'stove-outlet', 'outlet', 'switch',
    'vent-fan', 'undercab', 'pot', 'wall-light', 'vanity', 'light', 'fan-light', 'jack', 'smoke', 'co-smoke']);

  // HOW BIG A MARK IS, in feet from its origin: what a pick or a hover reads.
  const REACH_FT = Object.freeze({ wall: 0.6, ceiling: 0.6, floor: 0.6 });
  const reachFt = kind => REACH_FT[(KINDS[kind] || {}).host] || 0.5;

  // THE LINE WEIGHT: MODEL's at screen scale; a print's thin to medium
  // (jb, 6 Dec 2026), which the sheet passes in paper px.
  const weightPx = (u, weight) => (Number.isFinite(weight) ? weight : Math.max(1, Math.min(2.2, u * 0.035)));

  // Draws one device of `kind` at screen (x, y), `u` px to the foot,
  // `turn` the wall's turn (+y into the room); opts.ink, opts.weight.
  const drawKind = (ctx, kind, x, y, u, turn = 0, opts = {}) => {
    const spec = KINDS[kind];
    if (!spec || !(u > 0)) return false;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.strokeStyle = opts.ink || RED;
    ctx.fillStyle = opts.ink || RED;
    ctx.lineWidth = weightPx(u, opts.weight);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([]);
    spec.draw(ctx, u, turn);
    ctx.restore();
    return true;
  };

  // SWITCH/LIGHT WIRE: the dashed curve from a switch to the first light it
  // works, then light to light (jb's sheets chain them; they never fan out
  // from the switch). It bows to one side; `bow` +1 / -1 picks which.
  //
  // A WIRE PULLED INTO A SHAPE OF ITS OWN (jb, 12 Dec 2026: "i'd like to be
  // able to grab the 'wire' and pull it over change its shape a bit"):
  // `opts.ctrl` is the curve's pull point on the screen, from wireCtrl.
  const WIRE_BOW = 0.28;
  const drawWire = (ctx, a, b, u, opts = {}) => {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (!(len > 1)) return false;
    const k = WIRE_BOW * (opts.bow === -1 ? -1 : 1);
    const pulled = opts.ctrl && Number.isFinite(opts.ctrl.x) && Number.isFinite(opts.ctrl.y);
    const cx = pulled ? opts.ctrl.x : (a.x + b.x) / 2 - dy * k;
    const cy = pulled ? opts.ctrl.y : (a.y + b.y) / 2 + dx * k;
    ctx.save();
    ctx.strokeStyle = opts.ink || RED;
    ctx.lineWidth = weightPx(u, opts.weight) * 0.8;
    const dash = Math.max(3, 0.32 * u);
    ctx.setLineDash([dash, dash * 0.75]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(cx, cy, b.x, b.y);
    ctx.stroke();
    ctx.restore();
    return true;
  };

  // THE WIRE'S ORDER: from the switch to the nearest light, then on to the
  // nearest one not yet reached. Points in, pairs out.
  // WHERE A SWITCH'S WIRE LEAVES IT (jb, 7 Dec 2026: "the wire should
  // attach to the $switch on the outside line, (the one that doesn't touch
  // the wall"): the $'s end away from the wall. `at` is a placed wall mark,
  // { pt, n } in feet with n into the room; a mark with no wall, as it is.
  const wireStart = at => (at && at.n
    ? { x: at.pt.x + at.n.x * SWITCH_H, z: at.pt.z + at.n.z * SWITCH_H }
    : at && at.pt);
  const wireChain = (from, lights) => {
    const left = lights.slice();
    const pairs = [];
    let at = from;
    while (left.length) {
      let best = 0, bestD = Infinity;
      left.forEach((p, i) => { const d = Math.hypot(p.x - at.x, p.z - at.z); if (d < bestD) { bestD = d; best = i; } });
      const next = left.splice(best, 1)[0];
      pairs.push([at, next]);
      at = next;
    }
    return pairs;
  };

  // THE PULL POINT OF A WIRE, in plan feet, a to b ({x, z} each). A wire
  // never pulled bows the way drawWire bows it (`bow` +1 / -1); a pulled one
  // keeps `bend` = { t, s }: t along a->b and s across it, both as parts of
  // its length, so it keeps its shape when the switch or the light moves.
  const wireCtrl = (a, b, bend, bow) => {
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = bend && Number.isFinite(bend.t) ? bend.t : 0.5;
    const s = bend && Number.isFinite(bend.s) ? bend.s : WIRE_BOW * (bow === -1 ? -1 : 1);
    return { x: a.x + dx * t - dz * s, z: a.z + dz * t + dx * s };
  };
  // ...and back: the bend that puts the pull point at c.
  const wireBendOf = (a, b, c) => {
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
    if (!(l2 > 1e-9)) return null;
    const rx = c.x - a.x, rz = c.z - a.z;
    return { t: (rx * dx + rz * dz) / l2, s: (rz * dx - rx * dz) / l2 };
  };
  // A POINT ON THE CURVE at u in 0..1 (the quadratic the wire is drawn as).
  const wireAt = (a, c, b, u) => {
    const v = 1 - u;
    return { x: v * v * a.x + 2 * u * v * c.x + u * u * b.x, z: v * v * a.z + 2 * u * v * c.z + u * u * b.z };
  };
  // EVERY WIRE OF A FLOOR: `placed` maps a device id to { d, at } (the
  // device and its place, as model/31 and the LAYOUT sheet find them). Out:
  // { switchId, lightId, a, b, bow, bend } a wire -- b always a light, its
  // own `wireBends[switchId]` the bend of the wire that comes to it.
  const wires = placed => {
    const bySwitch = new Map();
    placed.forEach(({ d, at }) => {
      [d.switchId, ...(d.switchIds || [])].forEach(sid => {
        if (!sid || !placed.has(sid)) return;
        if (!bySwitch.has(sid)) bySwitch.set(sid, []);
        bySwitch.get(sid).push({ x: at.pt.x, z: at.pt.z, id: d.id, bends: d.wireBends });
      });
    });
    const out = [];
    bySwitch.forEach((lights, sid) => {
      wireChain(wireStart(placed.get(sid).at), lights).forEach(([a, b], i) => {
        const bend = b.bends && b.bends[sid];
        out.push({ switchId: sid, lightId: b.id, a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z },
          bow: i % 2 ? -1 : 1, ...(bend ? { bend: { t: bend.t, s: bend.s } } : {}) });
      });
    });
    return out;
  };

  // THE LEGEND ON THE SHEET (jb, 6 Dec 2026), his sheets' own: a mark and
  // its words a row, then the dashed SWITCH/LIGHT WIRE, under the heading
  // ELECTRICAL LEGEND. Laid out in paper inches at `zoom` px to the inch,
  // its top left at (x, y); `kinds` the marks to list (jb's LEGEND by
  // default). Returns its size in inches; `measure` only measures.
  // ONE LEGEND MARK, centred on (x, y): the same mark the plan draws, lifted
  // so a wall mark (which stands into the room, +y) sits on its row. Used by
  // the sheet's legend below and by the SPECIFICATIONS page's 16-B list, so
  // the two can never show different marks. `wire` is the dashed
  // SWITCH/LIGHT WIRE, drawn about a foot and a half long.
  const drawLegendMark = (ctx, kind, x, y, u, opts = {}) => {
    if (kind === 'wire') {
      const half = 0.72 * u;
      return drawWire(ctx, { x: x - half, y: y - 0.1 * u }, { x: x + half, y: y - 0.1 * u }, u, opts);
    }
    const k = KINDS[kind];
    if (!k) return false;
    const ku = u * (k.legendScale || 1);
    const lift = Number.isFinite(k.legendLift) ? k.legendLift * ku : k.host === 'wall' ? -0.2 * u : 0;
    return drawKind(ctx, kind, x, y + lift, ku, 0, opts);
  };

  const LEGEND_ROW_IN = 0.28, LEGEND_HEAD_IN = 0.3, LEGEND_W_IN = 1.75, LEGEND_PAD_IN = 0.08;
  const legendSizeIn = (kinds = LEGEND) => ({ wIn: LEGEND_W_IN,
    hIn: LEGEND_HEAD_IN + (kinds.length + 1) * LEGEND_ROW_IN + 2 * LEGEND_PAD_IN });
  const drawLegend = (ctx, x, y, zoom, opts = {}) => {
    const kinds = (opts.kinds || LEGEND).filter(k => KINDS[k]);
    const size = legendSizeIn(kinds);
    const ink = opts.ink || RED, text = opts.text || '#1d1f20';
    const inkScale = opts.inkScale || 1;
    const weight = Number.isFinite(opts.weight) ? opts.weight : Math.max(0.5, 0.9 * inkScale);
    const pad = LEGEND_PAD_IN * zoom, rowH = LEGEND_ROW_IN * zoom;
    const u = 0.22 * zoom;            // a foot of symbol to 0.22" of paper
    const markX = x + pad + 0.27 * zoom, wordX = x + pad + 0.62 * zoom;
    ctx.save();
    ctx.strokeStyle = text;
    ctx.lineWidth = Math.max(0.4, 0.8 * inkScale);
    ctx.setLineDash([]);
    ctx.strokeRect(x, y, size.wIn * zoom, size.hIn * zoom);
    ctx.fillStyle = text;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `700 ${8 * inkScale}px 'Barlow Condensed', Arial, sans-serif`;
    ctx.fillText('ELECTRICAL LEGEND', x + pad, y + pad + LEGEND_HEAD_IN * zoom / 2);
    ctx.font = `600 ${6.5 * inkScale}px 'Barlow Condensed', Arial, sans-serif`;
    let rowY = y + pad + LEGEND_HEAD_IN * zoom + rowH / 2;
    kinds.forEach(kind => {
      drawLegendMark(ctx, kind, markX, rowY, u, { ink, weight });
      ctx.fillStyle = text;
      ctx.fillText(KINDS[kind].label, wordX, rowY);
      rowY += rowH;
    });
    drawWire(ctx, { x: markX - 0.16 * zoom, y: rowY + 0.04 * zoom }, { x: markX + 0.16 * zoom, y: rowY + 0.04 * zoom },
      u, { ink, weight });
    ctx.fillStyle = text;
    ctx.fillText('SWITCH/LIGHT WIRE', wordX, rowY);
    ctx.restore();
    return size;
  };

  const API = Object.freeze({
    RED, BLACK, drawLegend, legendSizeIn, LEGEND_W_IN,
    outletMark, wallOutlet, floorOutlet, ceilingOutlet, boxedOutlet, drawDevice,
    KINDS, LEGEND, reachFt, drawKind, drawLegendMark, drawWire, wireChain, wireStart,
    wireCtrl, wireBendOf, wireAt, wires,
  });
  if (typeof window !== 'undefined') window.DraftElectricSymbols = API;
  if (typeof module !== 'undefined') module.exports = API;
})();
