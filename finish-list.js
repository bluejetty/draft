// THE NUMBERED FINISH LIST (jb, 6 Dec 2026).
//
// jb: "the user won't select the actual finish type like brick, stucco or
// whatever to place onto the building ... there will be another 'level' ...
// a list ... in 2 columns with the FINISH NAME and then a 2nd column would
// be which FINISH (from the library) they choose to use for that numbered
// 'finish type'". FINISH 1, FINISH 2 ... FINISH 10, each set to one finish
// off the library (wall-types.js EXTERIOR_FINISHES) and its colour. Every
// area of cladding wears a NUMBER; change what FINISH 3 is set to and every
// area on FINISH 3 follows -- elevations, LAYOUT sheets and the 3D window.
//
// HOW IT IS KEPT. `drawing.finishList` holds the rows: `{ no, finish?,
// color? }` (a row with no finish is a spare). Each area keeps its library
// finish exactly where it always has (wall.finish, a band's finishId ...)
// so every painter reads it as before, and its number beside it:
//
//   wall base     finish / finishColor / finishNo
//   band          finishId / color / finishNo
//   special shape finishId / color / finishNo
//   gable         gableFinish / gableColor / gableFinishNo
//   heel band     heelFinish / heelColor / heelFinishNo
//   side face     sideFinishes[s] / sideColors[s] / sideFinishNos[s]
//   dormer gable  roof.crossGables[i].finish / finishNo
//
// WHAT THE AREA WEARS IS THE TRUTH. sync() keeps each area on a row that
// says the same thing; an area that no longer matches its row (another page
// changed its finish, or it never had a number) is put on the row that
// matches it, or the first spare, or a new row past the last. So a house
// drawn before this list is numbered the first time it is read -- one number
// for each finish and colour in use, the most used first -- and looks no
// different. A ROW is changed only through setRow, which rewrites every area
// on it, so the areas follow the row and not the other way round.
//
// No names (jb: "leave it just generic for now"): a row is FINISH <no>.
(function () {
  'use strict';

  const ROWS = 10;
  const HEX = /^#[0-9a-f]{6}$/i;
  const WT = () => window.DraftWallTypes;
  // THE FINISH'S OWN COLOUR in the 3D window, when a row names none -- the
  // same table viewer/house-mesh.js paints with (FINISH_COLOURS).
  const NATURAL = Object.freeze({
    stucco: '#f6f6f3', stucco_dark: '#807e7a', siding_v_bb: '#f6f6f3', siding_h: '#f6f6f3',
    shake: '#a88864', ledgestone: '#70767c', ashlar: '#80858a', roundstone: '#767a80',
    fieldstone: '#686e74', brick: '#a65842', pfm: '#f6f6f3', steel_v: '#3c4046',
  });
  const naturalColour = id => NATURAL[id] || NATURAL.stucco;

  const libraryIds = () => (WT() ? WT().EXTERIOR_FINISHES.map(f => f.id) : []);
  const isFinish = id => typeof id === 'string' && libraryIds().includes(id);
  const colourOf = raw => (HEX.test(String(raw ?? '')) ? String(raw).toLowerCase() : null);
  const numberOf = raw => {
    const n = Number(raw);
    return Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
  };
  const label = no => `FINISH ${no}`;
  const finishLabel = id => {
    const f = id && WT() ? WT().finishById(id) : null;
    return f && f.id === id ? f.label : '';
  };

  // ── THE ROWS ──────────────────────────────────────────────────────────
  // Always FINISH 1 to 10 at least, in order, one row per number.
  function normalize(raw) {
    const byNo = new Map();
    (Array.isArray(raw) ? raw : []).forEach(r => {
      const no = numberOf(r && r.no);
      if (!no || byNo.has(no)) return;
      const finish = isFinish(r.finish) ? r.finish : null;
      const color = finish ? colourOf(r.color) : null;
      byNo.set(no, { no, ...(finish ? { finish } : {}), ...(color ? { color } : {}) });
    });
    const top = Math.max(ROWS, ...byNo.keys());
    const out = [];
    for (let no = 1; no <= top; no += 1) out.push(byNo.get(no) || { no });
    return out;
  }

  // ── THE AREAS ─────────────────────────────────────────────────────────
  // Every area of cladding in the drawing, each as { kind, key, wall?, finish,
  // color, no, setNo(n), write(finish, color) }. `exterior` (a Set of wall
  // ids) names the plan walls this page sees from outside: such a wall with
  // no finish of its own wears the default one and is an area too.
  function areas(drawing, opts = {}) {
    const out = [];
    const ext = opts.exterior instanceof Set ? opts.exterior : null;
    const DEFAULT = WT() ? WT().DEFAULT_FINISH_ID : 'stucco';
    const setKey = (obj, key, value) => { if (value == null) delete obj[key]; else obj[key] = value; };
    const setIn = (obj, key, side, value) => {
      const map = { ...(obj[key] || {}) };
      if (value == null) delete map[side]; else map[side] = value;
      if (Object.keys(map).length) obj[key] = map; else delete obj[key];
    };
    (Array.isArray(drawing && drawing.walls) ? drawing.walls : []).forEach(wall => {
      if (!wall) return;
      const id = String(wall.id);
      const plan = (wall.view || 'plan') === 'plan';
      // THE WALL ITSELF. A foundation wall with no finish is bare concrete,
      // not a default finish, so it is an area only once it is clad.
      const seen = plan && ext && ext.has(id);
      if (wall.finish || wall.finishNo || seen) {
        out.push({ kind: 'wall', key: `w:${id}`, wall,
          finish: wall.finish || DEFAULT, color: colourOf(wall.finishColor), no: numberOf(wall.finishNo),
          setNo: n => setKey(wall, 'finishNo', n),
          // An unclad wall on the default finish stays unclad: the number is
          // enough, and a wall given no finish draws exactly as it did.
          write: (finish, color) => {
            if (!(finish === DEFAULT && !wall.finish)) wall.finish = finish;
            setKey(wall, 'finishColor', color);
          } });
      }
      (Array.isArray(wall.finishBands) ? wall.finishBands : []).forEach((band, i) => {
        if (!band || !isFinish(band.finishId)) return;
        out.push({ kind: 'band', key: `b:${id}:${i}`, wall,
          finish: band.finishId, color: colourOf(band.color), no: numberOf(band.finishNo),
          setNo: n => setKey(band, 'finishNo', n),
          write: (finish, color) => { band.finishId = finish; setKey(band, 'color', color); } });
      });
      (Array.isArray(wall.finishSpecials) ? wall.finishSpecials : []).forEach((sp, i) => {
        // PFM (a special's own extra, off the wall library) stays one of a kind.
        if (!sp || !isFinish(sp.finishId)) return;
        out.push({ kind: 'special', key: `s:${id}:${sp.id ?? i}`, wall,
          finish: sp.finishId, color: colourOf(sp.color), no: numberOf(sp.finishNo),
          setNo: n => setKey(sp, 'finishNo', n),
          write: (finish, color) => { sp.finishId = finish; setKey(sp, 'color', color); } });
      });
      if (isFinish(wall.gableFinish)) {
        out.push({ kind: 'gable', key: `g:${id}`, wall,
          finish: wall.gableFinish, color: colourOf(wall.gableColor), no: numberOf(wall.gableFinishNo),
          setNo: n => setKey(wall, 'gableFinishNo', n),
          write: (finish, color) => { wall.gableFinish = finish; setKey(wall, 'gableColor', color); } });
      }
      if (isFinish(wall.heelFinish)) {
        out.push({ kind: 'heel', key: `h:${id}`, wall,
          finish: wall.heelFinish, color: colourOf(wall.heelColor), no: numberOf(wall.heelFinishNo),
          setNo: n => setKey(wall, 'heelFinishNo', n),
          write: (finish, color) => { wall.heelFinish = finish; setKey(wall, 'heelColor', color); } });
      }
      ['left', 'right'].forEach(side => {
        const f = wall.sideFinishes && wall.sideFinishes[side];
        if (!isFinish(f)) return;
        out.push({ kind: 'side', key: `f:${id}:${side}`, wall,
          finish: f, color: colourOf(wall.sideColors && wall.sideColors[side]),
          no: numberOf(wall.sideFinishNos && wall.sideFinishNos[side]),
          setNo: n => setIn(wall, 'sideFinishNos', side, n),
          write: (finish, color) => { setIn(wall, 'sideFinishes', side, finish); setIn(wall, 'sideColors', side, color); } });
      });
    });
    (Array.isArray(drawing && drawing.roofs) ? drawing.roofs : []).forEach(roof => {
      (Array.isArray(roof && roof.crossGables) ? roof.crossGables : []).forEach((g, i) => {
        if (!g || !isFinish(g.finish)) return;
        out.push({ kind: 'dormer', key: `d:${roof.id}:${i}`,
          finish: g.finish, color: null, no: numberOf(g.finishNo),
          setNo: n => setKey(g, 'finishNo', n),
          // A dormer gable carries no colour of its own yet.
          write: finish => { g.finish = finish; } });
      });
    });
    return out;
  }

  const sameLook = (row, a) => !!row && row.finish === a.finish
    && (row.color || null) === (a.kind === 'dormer' ? (row.color || null) : (a.color || null));

  // ── KEEPING THE AREAS ON THEIR ROWS ───────────────────────────────────
  // Makes `drawing.finishList` when `create` is set and there is none; with
  // no list and no `create`, does nothing (a drawing never numbered stays
  // key for key what it was). Returns the list, or null.
  function sync(drawing, opts = {}) {
    if (!drawing) return null;
    if (!Array.isArray(drawing.finishList) && !opts.create) return null;
    const list = normalize(drawing.finishList);
    const rowOf = no => list.find(r => r.no === no) || null;
    const all = areas(drawing, opts);
    const loose = all.filter(a => !(a.no && sameLook(rowOf(a.no), a)));
    // The most used look first, so an old house's main finish is FINISH 1.
    const groups = new Map();
    loose.forEach(a => {
      const k = `${a.finish}|${a.kind === 'dormer' ? '' : a.color || ''}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(a);
    });
    [...groups.values()].sort((x, y) => y.length - x.length).forEach(group => {
      const a = group[0];
      let row = list.find(r => sameLook(r, a));
      if (!row) {
        row = list.find(r => !r.finish);
        if (!row) { row = { no: list.length + 1 }; list.push(row); }
        row.finish = a.finish;
        if (a.kind !== 'dormer' && a.color) row.color = a.color; else delete row.color;
      }
      group.forEach(g => { g.setNo(row.no); g.no = row.no; });
    });
    drawing.finishList = list;
    return list;
  }

  // ── CHANGING A ROW: every area on it follows ──────────────────────────
  // `change` is { finish?, color? } (color null = the finish's own colour).
  // Returns how many areas changed.
  function setRow(drawing, no, change, opts = {}) {
    const list = sync(drawing, { ...opts, create: true });
    const row = list.find(r => r.no === no);
    if (!row) return 0;
    if (change.finish !== undefined) {
      if (!isFinish(change.finish)) return 0;
      // A NEW FINISH STARTS IN ITS OWN COLOUR: brick does not inherit the
      // white the siding before it was painted.
      if (change.finish !== row.finish && change.color === undefined) delete row.color;
      row.finish = change.finish;
    }
    if (change.color !== undefined) {
      const c = colourOf(change.color);
      if (c) row.color = c; else delete row.color;
    }
    if (!row.finish) return 0;
    let n = 0;
    areas(drawing, opts).forEach(a => {
      if (a.no !== no) return;
      a.write(row.finish, row.color || null);
      n += 1;
    });
    return n;
  }

  // An area onto a row: it wears what the row says from now on.
  function assign(area, row) {
    if (!area || !row || !row.finish) return;
    area.setNo(row.no);
    area.write(row.finish, row.color || null);
  }

  // A NEW NUMBER for a library finish: the first spare, else a row past the
  // last (jb: "+ ADD"). Returns the row.
  function newRow(drawing, finish, opts = {}) {
    const list = sync(drawing, { ...opts, create: true });
    if (!isFinish(finish)) return null;
    let row = list.find(r => !r.finish && !usedNos(drawing, opts).has(r.no));
    if (!row) { row = { no: list.length + 1 }; list.push(row); }
    row.finish = finish;
    delete row.color;
    return row;
  }
  // + ADD: one more spare row.
  function addRow(drawing, opts = {}) {
    const list = sync(drawing, { ...opts, create: true });
    if (list.length >= 99) return null;
    const row = { no: list.length + 1 };
    list.push(row);
    return row;
  }

  function usedNos(drawing, opts = {}) {
    return new Set(areas(drawing, opts).map(a => a.no).filter(Boolean));
  }
  // How many areas wear each number.
  function counts(drawing, opts = {}) {
    const out = new Map();
    areas(drawing, opts).forEach(a => { if (a.no) out.set(a.no, (out.get(a.no) || 0) + 1); });
    return out;
  }

  // "FINISH 3 · Brick"
  const rowText = row => (row.finish ? `${label(row.no)} · ${finishLabel(row.finish)}` : label(row.no));

  window.DraftFinishList = Object.freeze({
    ROWS, NATURAL, naturalColour, normalize, areas, sync, setRow, assign, newRow, addRow,
    counts, label, rowText, finishLabel,
  });
})();
