#!/usr/bin/env node
// A WINDOW RUN UP INTO THE WALL ABOVE, ON THE ELEVATION (jb, 2 Dec 2026).
//
// "in this case i need to move the window up for the stairs and will go into
// the upper adjacent wall surface, can we allow the window to cut an opening
// for that adjacent wall". cut-view.js stackedWindowPieces gives each wall
// the window reaches its piece; the elevation draws each piece in its own
// wall, the floor band left running across between them, and no head line
// where the glass goes on up. Before this a foundation wall's window drew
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
      out.push({ a, b, ink: s.ink });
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
  return { env, stack, res, span, segs: segmentsOf(res) };
};

{
  const { stack, span, segs } = paint(6, 10 + 8 / 12);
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
    && Math.min(s.a.e, s.b.e) >= main - 0.05 && Math.max(s.a.e, s.b.e) <= headE + 0.05).map(s => Math.round(s.a.u * 100) / 100))];
  check('two jambs in the main floor wall, floor to head', jambU.length === 2, JSON.stringify(jambU));
  const onConcrete = jambU.length === 2 && jambU.every(u => vert(u).some(s =>
    Math.max(s.a.e, s.b.e) >= fdnTop - 0.05 && Math.min(s.a.e, s.b.e) < fdnTop - 0.3));
  check('the same jambs run on down the concrete under the floor band', onConcrete);
  check('the sill is below grade, so it is drawn dashed below grade', sillE < stack.foundation.grade
    && segs.some(s => near(s.a.e, sillE) && near(s.b.e, sillE) && Math.abs(s.a.u - s.b.u) > 2.5));
}
{
  // A window that stays in its wall: no piece above the main floor.
  const { stack, segs } = paint(3, 7 + 8 / 12);
  const main = stack.floors.find(l => l.id === 3).floorTop;
  check('a window kept in the concrete draws nothing in the main floor wall',
    !segs.some(s => Math.min(s.a.e, s.b.e) > main + 0.05 && Math.max(s.a.e, s.b.e) < main + 3
      && Math.min(s.a.u, s.b.u) > -9.6 && Math.max(s.a.u, s.b.u) < -6.4));
}

console.log(`\n${passed}/${passed + failed} checks passed`);
process.exit(failed ? 1 : 0);
