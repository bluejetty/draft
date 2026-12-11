#!/usr/bin/env node
// A WINDOW RUN UP INTO THE WALL ABOVE, ON THE ELEVATION (jb, 2 Dec 2026).
//
// "in this case i need to move the window up for the stairs and will go into
// the upper adjacent wall surface, can we allow the window to cut an opening
// for that adjacent wall". cut-view.js stackedWindowPieces gives each wall
// the window reaches its piece; the elevation draws each piece in its own
// wall, the floor band between them cut through as one opening (jb: "no
// floor band in the window area for adjacent 'floor band' for elevations"),
// and no head line where the glass goes on up. Before this a foundation wall's window drew
// on no elevation at all.
const { loadDraftModules, buildEnv, standardElevationCuts, paintElevation } = require('./harness-env');
require('./harness-args.js').noFlags();

const win = loadDraftModules();
const STOCK = 'wt_stock_conc8_bsmt';
const loop = [['n', [0, 0], [20, 0]], ['e', [20, 0], [20, 16]], ['s', [20, 16], [0, 16]], ['w', [0, 16], [0, 0]]];
const F = (id, a, b) => ({ id: 'f' + id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 1, view: 'foundation', wallType: STOCK, widthIn: 14, refLine: 'left', baseHeight: 0, topHeight: 8 });
const M = (id, a, b) => ({ id: 'm' + id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 9 });
const saved = (sill, head) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 4, nextDrawingItemId: 40,
  walls: [...loop.map(([i, a, b]) => F(i, a, b)), ...loop.map(([i, a, b]) => M(i, a, b))],
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [], cuts: [],
  fenestrations: [{ id: 'bw', wallId: 'fn', levelId: 1, view: 'foundation', type: 'window',
    offset: 8, width: 3, sillHeight: sill, headHeight: head }],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});

let failed = 0, passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passed += 1; console.log(`  ok    ${name}`); } else { failed += 1; console.log(`  FAIL  ${name}${detail ? `  -- ${detail}` : ''}`); }
};

// Every straight ink segment, in feet.
const segmentsOf = res => {
  const out = [];
  res.strokes.forEach(s => {
    for (let i = 1; i < s.pts.length; i += 1) {
      const a = s.pts[i - 1], b = s.pts[i];
      if (b.move) continue;
      out.push({ a, b, ink: s.ink, seq: s.seq });
    }
  });
  return out;
};
const near = (a, b, tol = 0.03) => Math.abs(a - b) < tol;

const paint = (sill, head) => {
  const env = buildEnv(win, saved(sill, head));
  const CV = win.DraftCutView;
  const stack = CV.sectionLevelStack(env);
  // The view that faces the window's wall (z = 0, normal toward -z).
  const cut = standardElevationCuts(env).find(c => c.dirVec.z < -0.5);
  const res = paintElevation(win, env, cut);
  const span = CV.stackWallSpanFt(env, stack, env.walls().find(w => w.id === 'fn'), {});
  return { env, stack, res, span, segs: segmentsOf(res), fills: res.modelFills, texts: res.texts };
};

{
  const { stack, span, segs, fills, texts } = paint(6, 10 + 8 / 12);
  const fdnTop = span.top, main = stack.floors.find(l => l.id === 3).floorTop;
  const headE = span.floor + 10 + 8 / 12, sillE = span.floor + 6;
  const horiz = e => segs.filter(s => near(s.a.e, e) && near(s.b.e, e) && Math.abs(s.a.u - s.b.u) > 2.5);
  const vert = u => segs.filter(s => near(s.a.u, u, 0.05) && near(s.b.u, u, 0.05));
  check('the head is drawn, once, in the main floor wall above the floor', headE > main + 0.3 && horiz(headE).length >= 1,
    `head ${headE.toFixed(3)} main ${main}`);
  check('no head line at the top of the concrete across the window (it runs on up)',
    !segs.some(s => near(s.a.e, fdnTop) && near(s.b.e, fdnTop) && Math.min(s.a.u, s.b.u) > -9.4 && Math.max(s.a.u, s.b.u) < -6.6));
  // The jambs: in the main wall from its floor to the head, and on the
  // concrete from the sill (or grade) up to the concrete's top.
  const jambU = [...new Set(segs.filter(s => near(s.a.u, s.b.u, 0.001) && Math.abs(s.a.e - s.b.e) > 0.3
    && (near(s.a.u, -9.5, 0.02) || near(s.a.u, -6.5, 0.02))
    && Math.min(s.a.e, s.b.e) >= fdnTop - 0.05 && Math.max(s.a.e, s.b.e) <= headE + 0.05).map(s => Math.round(s.a.u * 100) / 100))];
  check('two jambs in the main floor wall, down to the concrete and up to the head', jambU.length === 2, JSON.stringify(jambU));
  const onConcrete = jambU.length === 2 && jambU.every(u => vert(u).some(s =>
    Math.max(s.a.e, s.b.e) >= fdnTop - 0.05 && Math.min(s.a.e, s.b.e) < fdnTop - 0.3));
  check('the same jambs run on down the concrete under the floor band', onConcrete);
  // Across the band: each jamb unbroken from the concrete's top to the main
  // floor, and no band line drawn across the window between them.
  const covers = (u, e0, e1) => {
    const runs = vert(u).map(s => [Math.min(s.a.e, s.b.e), Math.max(s.a.e, s.b.e)]).sort((a, b) => a[0] - b[0]);
    let reach = e0;
    runs.forEach(([a, b]) => { if (a <= reach + 0.02) reach = Math.max(reach, b); });
    return reach >= e1 - 0.02;
  };
  check('the jambs run straight across the floor band', jambU.length === 2 && jambU.every(u => covers(u, fdnTop - 0.05, main + 0.05)));
  // A line counts as seen at the window's middle (u -8) unless a fill laid
  // down after it covers that spot.
  const inside = (pt, poly) => {
    let k = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
      const a = poly[i], b = poly[j];
      if ((a.e > pt.e) !== (b.e > pt.e) && pt.u < (b.u - a.u) * (pt.e - a.e) / (b.e - a.e) + a.u) k = !k;
    }
    return k;
  };
  const seen = s => !fills.some(f => f.seq > s.seq && f.pts.length >= 3 && inside({ u: -8, e: s.a.e }, f.pts));
  const bandLines = segs.filter(s => near(s.a.e, s.b.e, 0.001) && s.a.e > fdnTop + 0.02 && s.a.e < main - 0.02
    && Math.min(s.a.u, s.b.u) < -8 && Math.max(s.a.u, s.b.u) > -8 && seen(s));
  check('no floor band line seen across the window', !bandLines.length, JSON.stringify(bandLines.map(s => [s.a.u, s.b.u, s.a.e])));
  // A WINDOW, NOT A HOLE (jb, 2 Dec 2026: "the window hole for the
  // basement on elevation isn't quite right"): the glass lines inside the
  // frame run unbroken from the head down to grade, across the band, and
  // the size tag is printed once, in the middle of what shows.
  const glassU = [...new Set(segs.filter(s => near(s.a.u, s.b.u, 0.001) && Math.abs(s.a.e - s.b.e) > 0.2
    && Math.min(s.a.u, s.b.u) > -9.45 && Math.max(s.a.u, s.b.u) < -6.55).map(s => Math.round(s.a.u * 100) / 100))];
  check('the glass lines run inside the frame from the head down to grade', glassU.length === 2
    && glassU.every(u => covers(u, stack.foundation.grade + 0.05, headE - 0.25)), JSON.stringify(glassU));
  const tags = texts.filter(t => /36/.test(t.text) && t.u > -9.5 && t.u < -6.5);
  const midE = (headE + Math.max(sillE, stack.foundation.grade)) / 2;
  check('one size tag, 36 X 56, in the middle of the window that shows', tags.length === 1
    && /36\D+56/.test(tags[0].text) && near(tags[0].e, midE, 0.1), JSON.stringify(tags.map(t => [t.text, t.e, midE])));
  check('the sill is below grade, so it is drawn dashed below grade', sillE < stack.foundation.grade
    && segs.some(s => near(s.a.e, sillE) && near(s.b.e, sillE) && Math.abs(s.a.u - s.b.u) > 2.5));
}
{
  // A HEAD PARTWAY UP THE FLOOR BAND (jb, 2 Dec 2026: "i moved the basement
  // window down a bit, i think its only halfway through the floor band"):
  // the head is drawn in the band, the jambs run up to it, and the window is
  // tagged once with its whole height.
  const { stack, span, segs, texts } = paint(6, 8.6);
  const main = stack.floors.find(l => l.id === 3).floorTop;
  const headE = span.floor + 8.6;
  check('band head: the head lies in the band', headE > span.top + 0.2 && headE < main - 0.2, `${headE} ${span.top} ${main}`);
  check('band head: the head line is drawn across the window', segs.some(s => near(s.a.e, headE) && near(s.b.e, headE)
    && Math.abs(s.a.u - s.b.u) > 2.5));
  check('band head: the jambs run up from the concrete to the head', [-9.5, -6.5].every(u => segs.some(s =>
    near(s.a.u, u, 0.02) && near(s.b.u, u, 0.02) && Math.max(s.a.e, s.b.e) >= headE - 0.03 && Math.min(s.a.e, s.b.e) <= span.top + 0.03)));
  const tags = texts.filter(t => /36/.test(t.text) && t.u > -9.5 && t.u < -6.5);
  check('band head: one tag, 36 X 31', tags.length === 1 && /36\D+31/.test(tags[0].text), JSON.stringify(tags.map(t => t.text)));
}
{
  // A window that stays in its wall: no piece above the main floor.
  const { stack, segs } = paint(3, 7 + 8 / 12);
  const main = stack.floors.find(l => l.id === 3).floorTop;
  check('a window kept in the concrete draws nothing in the main floor wall',
    !segs.some(s => Math.min(s.a.e, s.b.e) > main + 0.05 && Math.max(s.a.e, s.b.e) < main + 3
      && Math.min(s.a.u, s.b.u) > -9.6 && Math.max(s.a.u, s.b.u) < -6.4));
}

{
  // A GARAGE DOOR IN THE FOUNDATION WALL, the ground down at the slab (jb,
  // 11 Dec 2026: the parking under a house standing up on its ground floor).
  const raw = saved(0, 7);
  raw.fenestrations = [{ id: 'gd', wallId: 'fn', levelId: 1, view: 'foundation', type: 'door', garage: true,
    doorType: 'garage', doorStyle: 'overhead', offset: 10, width: 8, sillHeight: 0, headHeight: 7 }];
  raw.levelAssemblies = { 1: { groundAtSlab: true } };
  const env = buildEnv(win, raw);
  const CV = win.DraftCutView;
  const stack = CV.sectionLevelStack(env);
  const cut = standardElevationCuts(env).find(c => c.dirVec.z < -0.5);
  const res = paintElevation(win, env, cut);
  const segs = segmentsOf(res);
  const span = CV.stackWallSpanFt(env, stack, env.walls().find(w => w.id === 'fn'), {});
  const g = stack.foundation.grade, floor = stack.foundation.slabTop, headE = floor + 7;
  check('GROUND DOWN TO SLAB: grade is the top of the slab', near(g, stack.foundation.slabTop), `${g} ${stack.foundation.slabTop}`);
  const jambs = segs.filter(s => near(s.a.u, s.b.u, 0.01) && Math.abs(s.a.e - s.b.e) > 6
    && Math.min(s.a.e, s.b.e) < floor + 0.05 && Math.max(s.a.e, s.b.e) > headE - 0.05 && Math.abs(s.a.u) > 1 && Math.abs(s.a.u) < 19).map(s => s.a.u);
  check('the garage door\'s two jambs run from the slab to its head, 7\'-0" up', new Set(jambs.map(u => u.toFixed(2))).size === 2, JSON.stringify(jambs));
  const across = e => segs.filter(s => near(s.a.e, e, 0.02) && near(s.b.e, e, 0.02) && near(Math.abs(s.a.u - s.b.u), 8, 0.05));
  check('its head is drawn', across(headE).length >= 1);
  check('and its three panel lines', [1, 2, 3].every(k => across(floor + 7 * (4 - k) / 4).length >= 1));
  const tags = (res.texts || []).filter(t => /8\D+7/.test(t.text));
  check('one size tag, 8 X 7', tags.length === 1, JSON.stringify((res.texts || []).map(t => t.text)));
}

console.log(`\n${passed}/${passed + failed} checks passed`);
process.exit(failed ? 1 : 0);
