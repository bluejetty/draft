// MODEL.html's page script, part 31: THE ELECTRIC PLAN's symbols.
//
// jb, 6 Dec 2026: "yes go for auto electric" -- step 1 of the four on the
// AUTO ELECTRIC PLAN (https://claude.ai/artifact/2YjwpZboZpAdoufeLKjTvR):
// every symbol on his legend, drawn RED in MODEL ("make it red in model").
//
// The devices are the drawing's `electricDevices` (drawing-format.js reads
// them: a wall device by wallId + offset + side, a ceiling device by its
// point), and electric-symbols.js draws each mark. This part puts them on
// the plan:
//
//   - on a level's ELECTRIC card (the e-power view), every device of that
//     level and the dashed switch wires;
//   - on its FLOOR PLAN (WALLS), the smoke and CO alarms only (jb, 6 Dec
//     2026: SDs belong "on the elec plan and the floorplans too BOTH").
//
// THE WIRE is derived, never stored: a light names the switch that works it
// (`switchId`), and the wire runs from that switch to its nearest light,
// then light to light -- the way jb's sheets chain them. Only its shape, once
// pulled, is kept: on the light it comes to (`wireBends`, part 33).
//
// Loaded after part 30 and sharing the page's scope: drawing, ctx, canvas,
// toS, activeLevelId, activeViewId, activeCut, boneyardActive, paint.

(() => {
  const ES = () => window.DraftElectricSymbols;
  const EF = () => window.DraftDrawingFormat;
  const SAFETY = new Set(['smoke', 'co-smoke']);

  // The drawing's devices, through the format's own reader, so one it would
  // refuse is never drawn.
  const elDevices = () => {
    const raw = drawing && Array.isArray(drawing.electricDevices) ? drawing.electricDevices : [];
    if (!raw.length || !EF() || typeof EF().electricDevices !== 'function') return [];
    const ids = new Set((drawing.levels || []).map(level => Number(level.id)));
    return EF().electricDevices(raw, ids);
  };

  // WHERE A DEVICE IS, in feet, and which way its wall's room side faces:
  // { pt: {x, z}, n: {x, z} } -- n null for a ceiling or floor device. A
  // device whose wall is gone draws nowhere rather than somewhere guessed.
  const elPlace = device => {
    if (device.host !== 'wall') return { pt: { x: device.at.x, z: device.at.z }, n: null };
    const wall = (drawing?.walls || []).find(w => w && w.id === device.wallId && w.start && w.end);
    const FG = window.DraftFixtureGeometry;
    const frame = wall && FG ? FG.wallFrame(wall) : null;
    if (!frame) return null;
    const face = device.side === -1 ? frame.startOff : frame.endOff;
    const p = frame.at(Math.min(device.offset, frame.len), face);
    const s = device.side === -1 ? -1 : 1;
    return { pt: { x: p.x, z: p.z }, n: { x: frame.nx * s, z: frame.nz * s } };
  };

  // Which devices this view draws: all of the level's on ELECTRIC, the
  // alarms alone on the FLOOR PLAN, none anywhere else.
  const elShown = () => {
    if (!drawing || (typeof boneyardActive !== 'undefined' && boneyardActive)) return [];
    if (typeof activeCut === 'function' && activeCut()) return [];
    const levelId = Number(activeLevelId());
    const viewId = activeViewId() || 'plan';
    if (viewId !== 'e-power' && viewId !== 'plan') return [];
    // AUTO ELECTRIC / HAND ELECTRIC each show or hide their own (part 32).
    const hidden = window.ModelAutoElectric?.hidden?.() || {};
    return elDevices().filter(device => Number(device.levelId) === levelId
      && (viewId === 'e-power' || SAFETY.has(device.kind))
      && !(device.auto ? hidden.auto : hidden.hand));
  };

  const paintElectric = () => {
    const symbols = ES();
    if (!symbols || typeof symbols.drawKind !== 'function' || !ctx) return;
    const shown = elShown();
    const marks = [];
    const wiresDrawn = [];
    if (shown.length) {
      const o = toS({ x: 0, y: 0, z: 0 }), e = toS({ x: 1, y: 0, z: 0 });
      const u = Math.hypot(e.x - o.x, e.y - o.y);
      const placed = new Map();
      shown.forEach(device => {
        const at = elPlace(device);
        if (at) placed.set(device.id, { device, at });
      });
      // THE WIRES FIRST, under the marks they join. A light worked from two
      // places (a three-way pair) wires to each switch of the pair drawn on
      // this floor. A wire pulled into a shape of its own (part 33) is drawn
      // through its pull point.
      if ((activeViewId() || 'plan') === 'e-power') {
        const byDevice = new Map();
        placed.forEach((v, id) => byDevice.set(id, { d: v.device, at: v.at }));
        symbols.wires(byDevice).forEach(w => {
          const ctrl = w.bend ? toS(symbols.wireCtrl(w.a, w.b, w.bend)) : null;
          symbols.drawWire(ctx, toS(w.a), toS(w.b), u, { bow: w.bow, ...(ctrl ? { ctrl } : {}) });
          wiresDrawn.push({ switchId: w.switchId, lightId: w.lightId, ...(w.bend ? { bend: w.bend } : {}) });
        });
      }
      placed.forEach(({ device, at }) => {
        const s = toS(at.pt);
        let turn = 0;
        if (at.n) {
          const t = toS({ x: at.pt.x + at.n.x, z: at.pt.z + at.n.z });
          // ctx.rotate(turn) carries +y to (-sin, cos): point it into the room.
          turn = Math.atan2(-(t.x - s.x), t.y - s.y);
        }
        if (symbols.drawKind(ctx, device.kind, s.x, s.y, u, turn)) {
          marks.push({ id: device.id, kind: device.kind, x: Math.round(s.x * 10) / 10,
            y: Math.round(s.y * 10) / 10, ft: { x: at.pt.x, z: at.pt.z },
            ...(device.switchId ? { switchId: device.switchId } : {}),
            ...(device.switchIds ? { switchIds: device.switchIds.slice() } : {}),
            ...(device.auto ? { auto: true } : {}) });
        }
      });
    }
    // The picked ones ringed, and the switch WIRE is working from (part 33).
    window.ModelElectricHand?.paintPicked();
    // What the plan drew, for a spec to read (as the other parts publish).
    if (canvas) {
      canvas.setAttribute('data-electric-devices', JSON.stringify(marks));
      canvas.setAttribute('data-electric-wires', JSON.stringify(wiresDrawn));
    }
  };

  // THE WIRES ON THIS CARD, in plan feet, with each one's pull point `c`
  // (part 33 finds the one under a press with these).
  const elWires = () => {
    if ((activeViewId() || 'plan') !== 'e-power' || !ES() || typeof ES().wires !== 'function') return [];
    const placed = new Map();
    elShown().forEach(device => { const at = elPlace(device); if (at) placed.set(device.id, { d: device, at }); });
    return ES().wires(placed).map(w => ({ ...w, c: ES().wireCtrl(w.a, w.b, w.bend, w.bow) }));
  };

  window.ModelElectric = Object.freeze({ paint: paintElectric, devices: elDevices, place: elPlace, shown: elShown, wires: elWires });
  if (typeof paint === 'function') paint();
})();
