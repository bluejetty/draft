// SAVE TO DRAWING (jb, 6 Dec 2026: "ya lets try it i think that sounds
// nice"; "oh ya i've been looking forward to this").
//
// On the drafter's own house (not a customer's locked copy) the 3D EXT FINISH
// panel's picks become real finishes in the drawing, so the elevations, the
// LAYOUT sheets and the EXT. FINISH page follow them. This file is the
// drawing side only: it takes what ext-finish.js read off the house on
// screen -- which FINISH numbers changed, which parts moved off their
// number, each part's wall, area and size -- and writes it into a copy of
// the drawing. Nothing here touches the screen.
//
// HOW EACH 3D PICK LANDS IN THE DRAWING (the plan jb said go to):
//   CHANGE FINISH n (ALL)      the FINISH row changes (finish-list.js setRow),
//                              so every area on it follows.
//   a whole wall piece         its areas go onto the part's number.
//   a LEVEL part (a split, or  a BAND on that wall from the sill line, the
//   ABOVE/BESIDE/BELOW WINDOW) way EXT. FINISH lays a band.
//   an upright STRIP           a SPECIAL rectangle on that wall; where a
//                              level part is in front of it, the rectangle
//                              stops at that part.
//   a gable / its heel part    the wall's gable (or heel band) finish.
//   PANEL rows, shift, gap     the wall's panelLayout.
// What has nowhere to go in the drawing is left out and listed in `notes`.
(function () {
  'use strict';

  const WT = () => window.DraftWallTypes;
  const FL = () => window.DraftFinishList;
  const HEX = /^#[0-9a-f]{6}$/i;
  const NEAR = 0.02;
  const r96 = v => Math.round(v * 96) / 96;

  // The fields of a wall that hold its exterior finishes. MODEL takes these
  // back, wall by wall, and nothing else.
  const WALL_FIELDS = Object.freeze(['finish', 'finishColor', 'finishNo', 'finishBands', 'finishSpecials',
    'gableFinish', 'gableColor', 'gableFinishNo', 'heelFinish', 'heelColor', 'heelFinishNo',
    'sideFinishes', 'sideColors', 'sideFinishNos', 'panelLayout']);

  const clone = v => JSON.parse(JSON.stringify(v));
  const isFinish = id => !!(WT() && typeof id === 'string' && WT().finishById(id).id === id);
  // A colour the finish wears anyway is not stored: the row says "its own".
  const colourFor = (finish, colour) => {
    if (!HEX.test(String(colour || ''))) return null;
    const c = String(colour).toLowerCase();
    return FL() && FL().naturalColour(finish) === c ? null : c;
  };
  const setKey = (obj, key, value) => { if (value == null) delete obj[key]; else obj[key] = value; };
  const wallById = (d, id) => (Array.isArray(d.walls) ? d.walls : []).find(w => w && String(w.id) === String(id)) || null;

  function newSpecialId(wall) {
    const used = new Set((wall.finishSpecials || []).map(sp => sp && sp.id));
    let n = (wall.finishSpecials || []).length + 1;
    while (used.has(`sp${n}`)) n += 1;
    return `sp${n}`;
  }

  // ch (ext-finish.js drawingChanges):
  //   exterior   wall ids clad on the outside
  //   numbers    { [viewerNo]: [area keys] } the areas each number wore as built
  //   rows       [{ no, finish, colour }] numbers whose look changed
  //   parts      [{ no, finish, colour, z, pieces: [...] }] parts off their number
  //              piece: { kind: 'whole'|'band'|'special'|'gable', wallId, side?, areas,
  //                       lowFt?, highFt?, toTop?, rects?: [{ s0, s1, h0, h1 }], part? }
  //   panels     [{ wallId, panel }]
  //   notes      [text] already known not to save
  // Returns { drawing, walls: [ids changed], roofs: [ids changed], notes, rows }.
  function apply(drawing, ch) {
    const d = clone(drawing || {});
    const L = FL();
    const notes = (ch.notes || []).slice();
    if (!L || !WT()) return { drawing: d, walls: [], roofs: [], notes: ['The finish list is not loaded here.'], rows: 0 };
    const opts = { exterior: new Set((ch.exterior || []).map(String)) };
    L.sync(d, { ...opts, create: true });
    const byKey = () => new Map(L.areas(d, opts).map(a => [a.key, a]));
    // The drawing's number for a 3D number: the number its areas wear.
    const drawnNo = n => {
      const A = byKey();
      const found = (ch.numbers && ch.numbers[n] || []).map(k => A.get(k)).filter(Boolean).map(a => a.no).filter(Boolean);
      return found.length ? found[0] : null;
    };
    const noMap = new Map();
    Object.keys(ch.numbers || {}).forEach(n => { const m = drawnNo(n); if (m) noMap.set(Number(n), m); });

    // ── 1. CHANGE FINISH n ──────────────────────────────────────────────
    let rows = 0;
    (ch.rows || []).forEach(r => {
      if (!isFinish(r.finish)) { notes.push(`FINISH ${r.no}: ${r.finish} is not a drawing finish.`); return; }
      const A = byKey();
      const nos = new Set((ch.numbers && ch.numbers[r.no] || []).map(k => A.get(k)).filter(Boolean).map(a => a.no).filter(Boolean));
      nos.forEach(m => { if (L.setRow(d, m, { finish: r.finish, color: colourFor(r.finish, r.colour) }, opts)) rows += 1; });
    });

    // ── 2. PARTS OFF THEIR NUMBER ───────────────────────────────────────
    // One drawing row for each 3D number and look: the number's own row
    // where the part went onto a number the drawing has, else a new one.
    const madeRows = new Map();
    const rowFor = part => {
      const list = L.normalize(d.finishList);
      const mapped = noMap.get(part.no);
      if (mapped) {
        const row = list.find(q => q.no === mapped);
        if (row && row.finish === part.finish && (row.color || null) === colourFor(part.finish, part.colour)) return row;
      }
      const key = `${part.no}|${part.finish}|${part.colour}`;
      if (madeRows.has(key)) return madeRows.get(key);
      const row = L.newRow(d, part.finish, opts);
      if (!row) return null;
      const c = colourFor(part.finish, part.colour);
      if (c) row.color = c; else delete row.color;
      madeRows.set(key, row);
      return row;
    };
    const bandsToAdd = new Map();   // wallId -> [{ after, z, band }]
    const specialsToAdd = new Map(); // wallId -> [{ z, sp }]
    (ch.parts || []).slice().sort((a, b) => (a.z || 0) - (b.z || 0)).forEach(part => {
      if (!isFinish(part.finish)) { notes.push(`${part.name}: ${part.finish} is not a drawing finish.`); return; }
      const row = rowFor(part);
      if (!row) { notes.push(`${part.name}: no FINISH number free.`); return; }
      const color = row.color || null;
      part.pieces.forEach(pc => {
        const wall = wallById(d, pc.wallId);
        if (!wall) return;
        if (pc.kind === 'gable') {
          const [fk, ck, nk] = pc.part === 'low' ? ['heelFinish', 'heelColor', 'heelFinishNo'] : ['gableFinish', 'gableColor', 'gableFinishNo'];
          wall[fk] = row.finish; setKey(wall, ck, color); wall[nk] = row.no;
          return;
        }
        if (pc.kind === 'whole') {
          const A = byKey();
          pc.areas.forEach(k => {
            const a = A.get(k);
            if (a) { L.assign(a, row); return; }
            // An unclad wall the list did not count: clad it now.
            if (k === `w:${wall.id}`) { wall.finish = row.finish; setKey(wall, 'finishColor', color); wall.finishNo = row.no; }
          });
          return;
        }
        if (pc.areas.some(k => k.startsWith('f:'))) {
          notes.push(`${part.name}: a side with its own finish takes one finish only, so its split was left out.`);
          return;
        }
        if (pc.kind === 'band') {
          // After the band it was cut from, so it shows over it; under every
          // other band (a part of the wall's own finish never reached them).
          const after = Math.max(-1, ...pc.areas.filter(k => k.startsWith('b:')).map(k => Number(k.split(':').pop())));
          const band = { finishId: row.finish, anchor: 'sill', lowFt: r96(Math.max(0, pc.lowFt)) };
          if (pc.toTop) band.toTop = true; else band.highFt = r96(pc.highFt);
          if (color) band.color = color;
          band.finishNo = row.no;
          if (!bandsToAdd.has(wall)) bandsToAdd.set(wall, []);
          bandsToAdd.get(wall).push({ after, z: part.z || 0, band });
          return;
        }
        if (pc.kind === 'special') {
          (pc.rects || []).forEach(rc => {
            if (!(rc.s1 - rc.s0 > NEAR) || !(rc.h1 - rc.h0 > NEAR)) return;
            const pts = [[rc.s0, rc.h0], [rc.s1, rc.h0], [rc.s1, rc.h1], [rc.s0, rc.h1]].map(([s, h]) => ({ s: r96(s), h: r96(h) }));
            const sp = { finishId: row.finish, pts, finishNo: row.no };
            if (color) sp.color = color;
            if (!specialsToAdd.has(wall)) specialsToAdd.set(wall, []);
            specialsToAdd.get(wall).push({ z: part.z || 0, sp });
          });
        }
      });
    });
    // Bands in, highest place first so the earlier places stand; one place
    // takes its bands in the order they were painted.
    bandsToAdd.forEach((list, wall) => {
      const bands = Array.isArray(wall.finishBands) ? wall.finishBands.slice() : [];
      const byAfter = new Map();
      list.forEach(x => { if (!byAfter.has(x.after)) byAfter.set(x.after, []); byAfter.get(x.after).push(x); });
      [...byAfter.keys()].sort((a, b) => b - a).forEach(after => {
        const add = byAfter.get(after).sort((a, b) => a.z - b.z).map(x => x.band);
        bands.splice(after + 1, 0, ...add);
      });
      wall.finishBands = bands;
    });
    specialsToAdd.forEach((list, wall) => {
      const specials = Array.isArray(wall.finishSpecials) ? wall.finishSpecials.slice() : [];
      list.sort((a, b) => a.z - b.z).forEach(x => {
        wall.finishSpecials = specials;
        specials.push({ id: newSpecialId(wall), ...x.sp });
      });
      wall.finishSpecials = specials;
    });

    // ── 3. PANEL ROWS, SHIFT, GAP SHADE ─────────────────────────────────
    (ch.panels || []).forEach(p => {
      const wall = wallById(d, p.wallId);
      if (!wall) return;
      const next = WT().normalizePanelLayout ? WT().normalizePanelLayout({ ...(wall.panelLayout || {}), ...(p.panel || {}) }) : null;
      setKey(wall, 'panelLayout', next);
    });

    // ── 4. TRIM, ROOF, DOORS, DECKS, RAILINGS ───────────────────────────
    applyTrim(d, ch.trim, notes);

    L.sync(d, { ...opts, create: true });
    // What changed, wall by wall and roof by roof.
    const before = new Map((Array.isArray(drawing && drawing.walls) ? drawing.walls : []).map(w => [String(w && w.id), w]));
    const fieldsOf = w => JSON.stringify(WALL_FIELDS.map(k => (w && w[k] !== undefined ? w[k] : null)));
    const walls = (d.walls || []).filter(w => w && fieldsOf(w) !== fieldsOf(before.get(String(w.id)))).map(w => String(w.id));
    const roofsBefore = new Map((Array.isArray(drawing && drawing.roofs) ? drawing.roofs : []).map(r => [String(r && r.id), r]));
    const roofs = (d.roofs || []).filter(r => r && JSON.stringify(r.crossGables || null)
      !== JSON.stringify((roofsBefore.get(String(r.id)) || {}).crossGables || null)).map(r => String(r.id));
    // And the other records, field by field.
    const records = [];
    RECORD_LISTS.forEach(list => {
      const was = new Map((Array.isArray(drawing && drawing[list]) ? drawing[list] : []).map(r => [String(r && r.id), r]));
      (Array.isArray(d[list]) ? d[list] : []).forEach(r => {
        if (!r || r.id == null) return;
        const o = was.get(String(r.id)) || {};
        const fields = {};
        (RECORD_FIELDS[list] || []).forEach(k => {
          if (JSON.stringify(r[k] === undefined ? null : r[k]) !== JSON.stringify(o[k] === undefined ? null : o[k])) fields[k] = r[k] === undefined ? null : clone(r[k]);
        });
        if (Object.keys(fields).length) records.push({ list, id: String(r.id), fields });
      });
    });
    const openingLook = JSON.stringify(d.openingLook || null) !== JSON.stringify((drawing && drawing.openingLook) || null);
    return { drawing: d, walls, roofs, records, openingLook, notes, rows };
  }

  // The fields of the other records SAVE TO DRAWING writes, list by list.
  const RECORD_LISTS = Object.freeze(['roofs', 'floors', 'railings', 'fenestrations']);
  const RECORD_FIELDS = Object.freeze({
    roofs: ['fasciaFinish', 'fasciaColor', 'soffitFinish', 'soffitColor', 'roofColor', 'edgeTrim'],
    floors: ['deckTop', 'deckTopColor', 'deckSide', 'deckSideColor'],
    railings: ['infill', 'color'],
    fenestrations: ['look'],
  });

  function applyTrim(d, trim, notes) {
    if (!trim) return;
    const roofs = Array.isArray(d.roofs) ? d.roofs : [];
    const colour = c => (HEX.test(String(c || '')) ? String(c).toLowerCase() : null);
    // FASCIA and SOFFIT, EVERY BOARD ONE LOOK (ALL): every roof's own
    // words, and no board keeps its own any more. A bare colour is the
    // older form (before boards were picked one by one).
    const WTs = window.DraftWallTypes;
    const whole = (part, x) => {
      const look = typeof x === 'string' ? { colour: x } : x;
      if (!look || typeof look !== 'object') return;
      const fin = part === 'fascia' ? 'fasciaFinish' : 'soffitFinish', col = part === 'fascia' ? 'fasciaColor' : 'soffitColor';
      roofs.forEach(r => {
        if (!r) return;
        if (look.finish) { if (look.finish === 'pfm') delete r[fin]; else r[fin] = look.finish; }
        if (colour(look.colour)) r[col] = colour(look.colour);
        if (Array.isArray(r.edgeTrim)) {
          r.edgeTrim = r.edgeTrim.map(e => {
            if (!e) return null;
            const out = { ...e };
            [out, out.a, out.b].forEach(o => { if (o && typeof o === 'object') { if (look.finish) delete o[part]; if (look.colour) delete o[col]; } });
            ['a', 'b'].forEach(k => { if (out[k] && !Object.keys(out[k]).length) delete out[k]; });
            return Object.keys(out).length ? out : null;
          });
          if (!r.edgeTrim.some(Boolean)) delete r.edgeTrim;
        }
      });
    };
    whole('fascia', trim.fascia);
    whole('soffit', trim.soffit);
    // A PORCH CEILING (no board of its own): the roof's soffit.
    (trim.roofLooks || []).forEach(x => {
      const r = roofs.find(q => q && String(q.id) === String(x.roofId));
      if (!r || x.part !== 'soffit') return;
      if (x.finish) { if (x.finish === 'pfm') delete r.soffitFinish; else r.soffitFinish = x.finish; }
      if (colour(x.colour)) r.soffitColor = colour(x.colour);
    });
    // ONE BOARD (or a few): its roof edge's own (roof.edgeTrim), a rake on
    // its side of the peak.
    (trim.boards || []).forEach(x => {
      const r = roofs.find(q => q && String(q.id) === String(x.roofId));
      const n = r && Array.isArray(r.points) ? r.points.length : 0;
      if (!r || !(Number.isInteger(x.edge) && x.edge >= 0 && x.edge < n)) return;
      const list = Array.isArray(r.edgeTrim) && r.edgeTrim.length === n ? r.edgeTrim.map(e => (e ? clone(e) : null)) : r.points.map(() => null);
      const e = list[x.edge] || {};
      const o = x.side === 'a' || x.side === 'b' ? (e[x.side] = e[x.side] || {}) : e;
      const fin = x.part === 'soffit' ? 'soffit' : 'fascia', col = `${fin}Color`;
      if (x.finish) o[fin] = x.finish;
      if (colour(x.colour)) o[col] = colour(x.colour);
      // Both rakes of a gable one look: the edge's own.
      if (e.a && e.b && JSON.stringify(e.a) === JSON.stringify(e.b)) { Object.assign(e, e.a); delete e.a; delete e.b; }
      list[x.edge] = Object.keys(e).length ? e : null;
      const kept = WTs && WTs.normalizeEdgeTrim ? WTs.normalizeEdgeTrim(list, n) : list;
      if (kept && kept.some(Boolean)) r.edgeTrim = kept; else delete r.edgeTrim;
    });
    (trim.roofs || []).forEach(x => {
      const r = roofs.find(q => q && String(q.id) === String(x.roofId));
      if (r && colour(x.colour)) r.roofColor = colour(x.colour);
    });
    // WINDOW FRAMES: one piece in 3D, every frame -- MAIN WINDOWS and MAIN
    // DOORS both (a door's frame is in it too).
    const look = () => { d.openingLook = d.openingLook && typeof d.openingLook === 'object' ? d.openingLook : {}; return d.openingLook; };
    if (colour(trim.frames)) {
      const L = look();
      ['window', 'door'].forEach(k => { L[k] = { ...(L[k] || {}), frameColor: colour(trim.frames) }; });
    }
    if (colour(trim.allDoors)) { const L = look(); L.door = { ...(L.door || {}), slabColor: colour(trim.allDoors) }; }
    // A DOOR ON ITS OWN: its own record (SPECIAL), from MAIN DOORS.
    const fens = Array.isArray(d.fenestrations) ? d.fenestrations : [];
    (trim.doors || []).forEach(x => {
      const f = fens.find(q => q && String(q.id) === String(x.fenId));
      if (!f || !colour(x.colour)) return;
      const main = (d.openingLook && d.openingLook.door) || {};
      f.look = { ...(f.look && typeof f.look === 'object' ? f.look : main), slabColor: colour(x.colour) };
    });
    // DECKS: the walking surface and the sides (deck-finishes.js patches).
    const DF = window.DraftDeckFinishes;
    const floors = Array.isArray(d.floors) ? d.floors : [];
    (trim.decks || []).forEach(x => {
      const deck = floors.find(q => q && String(q.id) === String(x.deckId));
      if (!deck || !DF) return;
      const want = {};
      if (x.finish) want.id = x.finish;
      if (x.colour) want.colour = x.colour;
      const patch = x.part === 'top' ? DF.topPatch(deck, want) : DF.sidePatch(deck, want);
      Object.keys(patch).forEach(k => setKey(deck, k, patch[k]));
    });
    // RAILINGS: balusters or glass, and the paint.
    const rails = Array.isArray(d.railings) ? d.railings : [];
    (trim.railings || []).forEach(x => {
      const r = rails.find(q => q && String(q.id) === String(x.railingId));
      if (!r) return;
      if (x.infill === 'glass') r.infill = 'glass'; else if (x.infill === 'balusters') delete r.infill;
      if (colour(x.colour)) r.color = colour(x.colour);
    });
    void notes;
  }

  // What MODEL takes back: each changed wall's finish fields (null = none),
  // each changed roof's dormer gables, and the list.
  function patchOf(result) {
    const d = result.drawing;
    return {
      finishList: clone(d.finishList || null),
      walls: result.walls.map(id => {
        const w = wallById(d, id);
        const fields = {};
        WALL_FIELDS.forEach(k => { fields[k] = w && w[k] !== undefined ? clone(w[k]) : null; });
        return { id, fields };
      }),
      roofs: result.roofs.map(id => {
        const r = (d.roofs || []).find(q => String(q.id) === id);
        return { id, crossGables: clone((r && r.crossGables) || null) };
      }),
      records: clone(result.records || []),
      ...(result.openingLook ? { openingLook: clone(d.openingLook || null) } : {}),
    };
  }

  window.DraftSaveToDrawing = Object.freeze({ WALL_FIELDS, RECORD_FIELDS, apply, patchOf });
})();
