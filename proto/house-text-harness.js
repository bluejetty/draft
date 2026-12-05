#!/usr/bin/env node
// HOUSE TEXT (jb, 4 Dec 2026): a house as plain text on the NOTES pad, and
// the text read back. house-text.js is pure, so its rules are proved here --
// the reading, the mistakes it reports by line, the writing, and the round
// trip off real .draft files; the pad's two keys are tests/house-text.spec.js.
//
// Run: node proto/house-text-harness.js [--mutate|--coverage]
const MUTATE = require('./harness-args.js').mutationMode();
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'house-text.js');
const TEXT = fs.readFileSync(SRC, 'utf8');
const DEPS = ['calc-engine.js', 'formatters.js', 'turtle-path.js', 'level-assembly.js']
  .map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const load = (mutate = s => s) => {
  const window = {};
  const ctx = vm.createContext({ window });
  DEPS.forEach(([f, src]) => vm.runInContext(src, ctx, { filename: f }));
  vm.runInContext(mutate(TEXT), ctx, { filename: 'house-text.js' });
  return { H: window.DraftHouseText, LA: window.DraftLevelAssembly };
};
const draft = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));

const BUNGALOW = `ROUGH-DRAFTER HOUSE
NAME     SMITH BUNGALOW
TYPE     BUNGALOW
GARAGE   NONE
FRONT    S
OUTLINE  (outside face of wall, start at front right corner)
 1  W  40'-0"
 2  N  28'-0"
 3  E  40'-0"
 4  S  28'-0"

HEIGHTS
MAIN FL WALLS      8'-1 1/8"
FOUNDATION WALLS   8'-0"
FOOTING            20" X 8"

ROOF
PITCH 6/12
OVERHANG 2'-0"
GABLE ON 2 4

DOORS
EXT 36" X 80"   WALL 1  AT 20'-0"

WINDOWS
48" X 48"  WALL 1  AT 8'-0"   SILL 3'-6"
36" X 48"  WALL 3  AT 12'-0"  SILL 3'-6"  DOUBLE
`;
const errs = (H, text) => H.parse(text).errors.map(e => `${e.line}: ${e.why}`).join(' | ');
const r3 = n => Math.round(n * 1000) / 1000;

const CHECKS = [];
const check = (label, fn) => CHECKS.push({ label, fn });

// ── READING ──────────────────────────────────────────────────────────────
check('jb\'s bungalow reads clean', ({ H }) => [H.parse(BUNGALOW).ok, true]);
check('the outline is four walls, each its own length', ({ H }) => [H.parse(BUNGALOW).house.outline.map(r => `${r.dir}${r.ft}`).join(' '), 'W40 N28 E40 S28']);
check('the walk starts at 0,0 and goes W along the front (+z stays 0)', ({ H }) => [H.parse(BUNGALOW).walk.points.map(p => `${r3(p.x)},${r3(p.z)}`).join(' '), '0,0 -40,0 -40,-28 0,-28']);
check('8\'-1 1/8" is eight feet and an eighth, not 8 ft less 1 1/8"', ({ H }) => [r3(H.parse(BUNGALOW).house.heights.mainWallFt), r3(8 + 1.125 / 12)]);
check('FOOTING 20" X 8" is width and depth', ({ H }) => {
  const h = H.parse(BUNGALOW).house.heights;
  return [`${h.footingWidthIn} ${h.footingDepthIn}`, '20 8'];
});
check('the roof: pitch, overhang and the gable walls', ({ H }) => {
  const r = H.parse(BUNGALOW).house.roof;
  return [`${r.pitch} ${r.overhangFt} ${r.gables.join(',')}`, '6 2 2,4'];
});
check('HIP ALL is no gables', ({ H }) => [JSON.stringify(H.parse(BUNGALOW.replace('GABLE ON 2 4', 'HIP ALL')).house.roof.gables), '[]']);
check('a door: EXT, 36" x 80", on wall 1, 20 ft along', ({ H }) => {
  const d = H.parse(BUNGALOW).house.doors[0];
  return [`${d.kind} ${d.widthFt} ${r3(d.heightFt)} ${d.wall} ${d.atFt}`, `ext 3 ${r3(80 / 12)} 1 20`];
});
check('a window: size, wall, distance, sill and DOUBLE', ({ H }) => {
  const w = H.parse(BUNGALOW).house.windows[1];
  return [`${w.widthFt} ${w.heightFt} ${w.wall} ${w.atFt} ${w.sillFt} ${w.casement}`, '3 4 3 12 3.5 double'];
});
check('a window with no SILL sits at 3\'-0"; a door with no EXT is EXT', ({ H }) => {
  const p = H.parse(BUNGALOW.replace('   SILL 3\'-6"', '').replace('EXT 36"', '36"')).house;
  return [`${p.windows[0].sillFt} ${p.doors[0].kind}`, '3 ext'];
});
check('INT doors and 2ND FL openings read', ({ H }) => {
  const t = BUNGALOW.replace('TYPE     BUNGALOW', 'TYPE 2 STOREY').replace('EXT 36" X 80"', 'INT 30" X 80"')
    .replace('48" X 48"  WALL 1', '2ND FL 48" X 48"  WALL 1');
  const p = H.parse(t).house;
  return [`${p.type} ${p.doors[0].kind} ${p.windows[0].level}`, 'twoStorey int 5'];
});
check('lower case, curly quotes and plain numbers all read', ({ H }) => {
  const t = BUNGALOW.toLowerCase().replace('rough-drafter house', 'ROUGH-DRAFTER HOUSE').replace(/40'-0"/g, '40’-0”').replace("28'-0\"", '28');
  return [H.parse(t).ok, true];
});
check('the outline takes compass points, bearings and turns, as the TURTLE does', ({ H }) => {
  const t = BUNGALOW.replace(/OUTLINE[\s\S]*?\n\n/, 'OUTLINE\nW 40\nR 28\nR 40\nR 28\n\n');
  const p = H.parse(t);
  return [p.ok ? p.walk.points.map(q => `${r3(q.x)},${r3(q.z)}`).join(' ') : errs(H, t), '0,0 -40,0 -40,-28 0,-28'];
});
check('the turtle table gets lengths its calculator reads as one length', ({ H }) => [H.turtleRows(H.parse(BUNGALOW.replace("N  28'-0\"", "N  28'-1 1/8\"").replace("S  28'-0\"", "S  28'-1 1/8\"")).house).map(r => r.dist).join(' | '), '40\' 0" | 28\' 1 1/8" | 40\' 0" | 28\' 1 1/8"']);
check('a size with no marks is inches: 48 X 48 is a four foot window', ({ H }) => [H.parse(BUNGALOW.replace('48" X 48"', '48 X 48')).house.windows[0].widthFt, 4]);
check('notes in brackets and after # are not read', ({ H }) => [H.parse(`${BUNGALOW}\n(a note)\n# another`).ok, true]);

// ── MISTAKES, BY LINE ────────────────────────────────────────────────────
check('an outline that does not come home is open by how much', ({ H }) => [errs(H, BUNGALOW.replace(" 4  S  28'-0\"", " 4  S  27'-6\"")), '10: the OUTLINE does not come back to its start -- it is open by 0\'-6"']);
check('a direction it cannot read', ({ H }) => [errs(H, BUNGALOW.replace(' 2  N  28', ' 2  Q  28')), '8: an outline line is a direction and a length, like W 40\'-0" | 10: the OUTLINE does not come back to its start -- it is open by 28\'-0" | 20: there is no wall 4 -- the outline has 3']);
check('a length it cannot read', ({ H }) => [errs(H, BUNGALOW.replace("W  40'-0\"", 'W  forty')).split(' | ')[0], '7: cannot read the length "forty"']);
check('an outline that crosses itself', ({ H }) => {
  const t = BUNGALOW.replace(/OUTLINE[\s\S]*?\n\n/, 'OUTLINE\nSE 14.1421\nN 10\nSW 14.1421\nN 10\n\n')
    .replace(/DOORS[\s\S]*$/, '').replace('GABLE ON 2 4', 'HIP ALL');
  return [errs(H, t), '0: the OUTLINE crosses itself'];
});
check('a wall the outline does not have', ({ H }) => [errs(H, BUNGALOW.replace('WALL 3', 'WALL 9')), '27: there is no wall 9 -- the outline has 4']);
check('an opening that runs off the end of its wall', ({ H }) => [errs(H, BUNGALOW.replace('WALL 1  AT 8\'-0"', 'WALL 1  AT 39\'-0"')), '26: that window runs off wall 1, which is 40\'-0" long (AT is to the middle of the window)']);
check('two openings on top of each other', ({ H }) => [errs(H, BUNGALOW.replace('WALL 1  AT 8\'-0"', 'WALL 1  AT 19\'-0"')), '26: this one overlaps the one on line 23']);
check('a gable on a wall that is not there', ({ H }) => [errs(H, BUNGALOW.replace('GABLE ON 2 4', 'GABLE ON 2 7')), '20: there is no wall 7 -- the outline has 4']);
check('a pitch it cannot read, and one too steep', ({ H }) => [[errs(H, BUNGALOW.replace('PITCH 6/12', 'PITCH steep')), errs(H, BUNGALOW.replace('PITCH 6/12', 'PITCH 30/12'))].join(' / '), '18: PITCH is rise in 12, like PITCH 6/12 / 18: a pitch runs from 0 to 24']);
check('a type this version cannot build yet says so', ({ H }) => [errs(H, BUNGALOW.replace('TYPE     BUNGALOW', 'TYPE BILEVEL')), '3: BILEVEL is not in the house text yet -- BUNGALOW or 2 STOREY for now']);
check('a garage is not in the text yet', ({ H }) => [errs(H, BUNGALOW.replace('GARAGE   NONE', 'GARAGE ATTACHED')), '4: a garage is not in the house text yet -- GARAGE NONE for now']);
check('a 2ND FL opening on a bungalow', ({ H }) => [errs(H, BUNGALOW.replace('48" X 48"  WALL 1', '2ND FL 48" X 48"  WALL 1')), '26: a BUNGALOW has no 2ND FL']);
check('no TYPE line at all', ({ H }) => [errs(H, BUNGALOW.replace('TYPE     BUNGALOW\n', '')), '0: no TYPE line -- TYPE BUNGALOW or TYPE 2 STOREY']);
check('a text that is not a house text', ({ H }) => [errs(H, 'shopping list\neggs'), '1: this page is not a house text -- the first line must say ROUGH-DRAFTER HOUSE']);
check('a line it does not know, in a section', ({ H }) => [errs(H, BUNGALOW.replace('SLAB', 'X').replace('HEIGHTS\n', 'HEIGHTS\nBASEMENT 9\n')), '13: not a height this text knows: MAIN FL WALLS, MAIN FL JOISTS, 2ND FL WALLS, 2ND FL JOISTS, FOUNDATION WALLS, SLAB, FOOTING']);

// ── WHAT THE BUILD IS GIVEN ──────────────────────────────────────────────
check('the PROJECT numbers go where PROJECT writes them: the pour gets the sill on top', ({ H }) => {
  const k = H.projectKeep(H.parse(BUNGALOW).house);
  return [`${k.buildType} ${r3(k.levelAssemblies[3].wallHeightFt)} ${r3(k.levelAssemblies[1].wallHeightFt)} ${k.levelAssemblies[1].footingWidthIn} ${k.roofPitch} ${k.roofOverhang} ${k.projectInfo.name}`,
    `bungalow ${r3(8 + 1.125 / 12)} ${r3(8 + 1.5 / 12)} 20 6 2 SMITH BUNGALOW`];
});
check('no HEIGHTS, no assemblies: the PROJECT defaults stand', ({ H }) => [JSON.stringify(H.projectKeep(H.parse(BUNGALOW.replace(/HEIGHTS[\s\S]*?\n\n/, '')).house).levelAssemblies), undefined]);

// ── WRITING, AND THE ROUND TRIP ──────────────────────────────────────────
check('written out, the bungalow reads back the same', ({ H }) => {
  const a = H.parse(BUNGALOW).house;
  const b = H.parse(H.write(a)).house;
  const strip = x => JSON.stringify({ ...x, outline: x.outline.map(r => [r.dir, r.ft]), doors: x.doors.map(({ line, ...o }) => o), windows: x.windows.map(({ line, ...o }) => o), roof: { ...x.roof, gableLine: 0 } });
  return [strip(b), strip(a)];
});
check('a drawing\'s outline is written clockwise from the front right corner', ({ H }) => {
  const ring = H.clockwiseFromFrontRight([{ x: 0, z: 0 }, { x: 0, z: -28 }, { x: -40, z: -28 }, { x: -40, z: 0 }]);
  return [ring.map(p => `${p.x},${p.z}`).join(' '), '0,0 -40,0 -40,-28 0,-28'];
});
check('FRONT is the plan turn the autohouse builds to: E is a new drawing\'s 3, S is 0', ({ H }) => [['E', 'S', 'W', 'N'].map(H.turnOfFront).join(' '), '3 0 1 2']);
check('no FRONT line: the front is E, the E1 side, as a new drawing has it', ({ H }) => [H.parse(BUNGALOW.replace('FRONT    S', '')).house.front, 'E']);
check('a FRONT it cannot read', ({ H }) => [errs(H, BUNGALOW.replace('FRONT    S', 'FRONT    UP')), '5: FRONT is N, S, E or W -- the way the front of the house faces']);
check('the turtle walks the text\'s own directions', ({ H }) => [H.turtleRows(H.parse(BUNGALOW).house).map(r => r.dir).join(' '), 'W N E S']);
check('a corner on a straight run is not a wall of its own', ({ H }) => [H.cleanRing([{ x: 0, z: 0 }, { x: -20, z: 0 }, { x: -40, z: 0 }, { x: -40, z: -28 }, { x: 0, z: -28 }]).length, 4]);
const ROUND = ['repro-jb-timberhouse-6in-eave.draft', 'perf-bungalow.draft', 'repro-L-house.draft', 'repro-courtyard-house.draft'];
ROUND.forEach(name => check(`${name}: written, read back, written again, the same text`, ({ H }) => {
  const read = H.fromDrawing(draft(name));
  if (!read.ok) return [read.why, 'a house'];
  const once = H.write(read.house);
  const parsed = H.parse(once);
  if (!parsed.ok) return [parsed.errors.map(e => `${e.line}: ${e.why}`).join(' | '), 'no mistakes'];
  return [H.write({ ...parsed.house, notWritten: read.house.notWritten }), once];
}));
check('TIMBERHOUSE, its plan turned: FRONT E, its front door on wall 1', ({ H }) => {
  const t = H.write(H.fromDrawing(draft('repro-jb-timberhouse-6in-eave.draft')).house);
  // Its plan is turned three quarters, E1 on the right: the front faces E,
  // the 13 ft front with its door, gables front and back.
  const want = ['TYPE      2 STOREY', 'FRONT     E', '1   S         13\'-0"', '2   W         41\'-6"', 'GABLE ON       1 3 5', 'EXT  36" X 80"  WALL 1  AT 6\'-6"', '2ND FL  30" X 42"  WALL 2  AT 14\'-6"  SILL 3\'-6"'];
  return [want.filter(w => !t.includes(w)).join(' | ') || 'all there', 'all there'];
});
check('what the text leaves out is said, not dropped quietly', ({ H }) => [H.fromDrawing(draft('repro-jb-timberhouse-6in-eave.draft')).house.notWritten.join(', '), '24 inside walls, 2 stairs, 6 fixtures, 1 room tag, 4 beams, 10 columns']);
check('and the text itself says it, at its foot', ({ H }) => [H.write(H.fromDrawing(draft('repro-jb-timberhouse-6in-eave.draft')).house).trim().split('\n').pop(), '(NOT IN THIS TEXT YET: 24 inside walls, 2 stairs, 6 fixtures, 1 room tag, 4 beams, 10 columns)']);
// ── THE ROOF AS DRAWN (jb, 5 Dec 2026: "the overhang says 0, but the roofs
// are actually 6inch") ────────────────────────────────────────────────────
const timberWith = change => { const d = draft('repro-jb-timberhouse-6in-eave.draft'); change(d.drawing || d); return d; };
const roofLines = (H, d) => H.write(H.fromDrawing(d).house).split('\n').filter(l => /^(PITCH|OVERHANG|SIDE OVERHANG|RAISE HEEL|GABLE ON|HIP ALL)/.test(l)).join(' | ');
check('TIMBERHOUSE: the overhang is its roofs\' 6", not the PROJECT page\'s 0', ({ H }) => [roofLines(H, draft('repro-jb-timberhouse-6in-eave.draft')),
  'PITCH          8/12 | OVERHANG       0\'-6" | SIDE OVERHANG  0\'-6" | GABLE ON       1 3 5']);
check('one eave of its own is written after ON, by wall', ({ H }) => [roofLines(H, timberWith(dr => { dr.roofs[0].edgeOverhang = [0.5, 0.5, 1.5, 0.5]; })),
  'PITCH          8/12 | OVERHANG       0\'-6" | SIDE OVERHANG  0\'-6" | GABLE ON       1 3 5 | OVERHANG       1\'-6"  ON 4']);
check('the roof\'s own number is the one most of the walls carry', ({ H }) => [roofLines(H, timberWith(dr => { dr.roofs[0].edgeOverhang = [2, 0.5, 2, 0.5]; })).split(' | ')[1], 'OVERHANG       2\'-0"']);
check('two eaves alike in length, one raised: the heel is the odd one out', ({ H }) => [roofLines(H, timberWith(dr => { dr.roofs[0].edgeHeelIn = [6, 0, 0, 0]; dr.roofs[0].edgeOverhang = [0.5, 0.5, 0.5, 0.5]; })).split(' | ').pop(), 'RAISE HEEL     6"  ON 2']);
check('a raised heel on one wall is written after ON', ({ H }) => [roofLines(H, timberWith(dr => { dr.roofs[0].edgeHeelIn = [0, 0, 6, 0]; })).split(' | ').pop(), 'RAISE HEEL     6"  ON 4']);
check('a pitch off the roof, not the PROJECT page', ({ H }) => [roofLines(H, timberWith(dr => { dr.roofs.forEach(r => { r.pitch = 10; }); })).split(' | ')[0], 'PITCH          10/12']);
check('a roof piece of its own pitch is said, not dropped', ({ H }) => [H.fromDrawing(timberWith(dr => { dr.roofs[1].pitch = 12; })).house.notWritten[1], '1 roof piece with its own pitch']);
check('OVERHANG ... ON reads walls and the number', ({ H }) => [JSON.stringify(H.parse(BUNGALOW.replace('GABLE ON 2 4', 'GABLE ON 2 4\nOVERHANG 1\'-0" ON 1 3\nRAISE HEEL 4" ON 2')).house.roof.wallOverhangFt.map(o => [o.wall, o.value]).concat(H.parse(BUNGALOW.replace('GABLE ON 2 4', 'RAISE HEEL 4" ON 2')).house.roof.wallHeelIn.map(o => [o.wall, o.value]))), '[[1,1],[3,1],[2,4]]']);
check('OVERHANG ... ON a wall that is not there', ({ H }) => [errs(H, BUNGALOW.replace('GABLE ON 2 4', 'OVERHANG 1\'-0" ON 7')), '20: there is no wall 7 -- the outline has 4']);
check('a drawing with no house says so', ({ H }) => [H.fromDrawing({ outlines: [] }).why, 'There is no house outline on MAIN FL to write out.']);

// ── MUTATIONS ────────────────────────────────────────────────────────────
const MUTATIONS = [
  ['north is +z on the walk', s => s.replace('z: Math.round((from.z - Math.sin(rad) * row.ft) * 1e6) / 1e6,', 'z: Math.round((from.z + Math.sin(rad) * row.ft) * 1e6) / 1e6,')],
  ['a turn is from east every time', s => s.replace('      heading = deg;\n      const rad', '      const rad')],
  ['an open outline passes', s => s.replace('if (walk.gapFt > 1 / 12) {', 'if (walk.gapFt > 100) {')],
  ['a crossing outline passes', s => s.replace("} else if (crosses(walk.points)) {", '} else if (false) {')],
  ['lengths read with the calculator\'s minus', s => s.replace("const r = F().parseArchitecturalLength(String(text ?? '').trim());\n    return r.ok ? r.inches / 12 : null;", "const v = Number(String(text).replace(/'.*$/, ''));\n    return Number.isFinite(v) ? v : null;")],
  ['sizes read as feet', s => s.replace('const w = inchesOf(m[1]), h = inchesOf(m[2]);', 'const w = feetOf(m[1]) * 12, h = feetOf(m[2]) * 12;')],
  ['FOOTING swaps width and depth', s => s.replace('house.heights.footingWidthIn = size.w;\n          house.heights.footingDepthIn = size.h;', 'house.heights.footingWidthIn = size.h;\n          house.heights.footingDepthIn = size.w;')],
  ['SIDE OVERHANG is read as OVERHANG', s => s.replace("    { words: ['SIDE OVERHANG'], key: 'sideOverhangFt', unit: 'ft' },\n", '')],
  ['a wall number past the end is taken', s => s.replace("if (o.wall < 1 || o.wall > walls) { errors.push", "if (o.wall < 1) { errors.push")],
  ['an opening off the end of its wall is taken', s => s.replace('if (o.atFt - o.widthFt / 2 < -1e-6 || o.atFt + o.widthFt / 2 > len + 1e-6) {', 'if (false) {')],
  ['overlaps pass', s => s.replace('if (Math.abs(a.atFt - b.atFt) < (a.widthFt + b.widthFt) / 2 - 1e-6) {', 'if (false) {')],
  ['a window with no sill sits on the floor', s => s.replace('let sillFt = 3;', 'let sillFt = 0;')],
  ['a door is INT unless told', s => s.replace("kind = k ? k[1].toLowerCase() : 'ext';", "kind = k ? k[1].toLowerCase() : 'int';")],
  ['the pour forgets the sill', s => s.replace('h.fdnWallFt != null ? h.fdnWallFt + 1.5 / 12 : null', 'h.fdnWallFt != null ? h.fdnWallFt : null')],
  ['the writer goes anticlockwise', s => s.replace('if (areaOf(ring) < 0) ring = ring.reverse();', 'if (areaOf(ring) > 0) ring = ring.reverse();')],
  ['the writer starts at the back', s => s.replace('if (p.z > b.z + 1e-6 || (Math.abs(p.z - b.z) <= 1e-6 && p.x > b.x)) best = i;', 'if (p.z < b.z - 1e-6 || (Math.abs(p.z - b.z) <= 1e-6 && p.x > b.x)) best = i;')],
  ['the writer keeps corners on straight runs', s => s.replace('if (Math.abs(cross) < 1e-6 && dot > 0) { ring.splice(i, 1); changed = true; break; }', '')],
  ['a gable is written for every roof edge', s => s.replace("const kind = k === 'gable' ? 'gable' :", "const kind = k !== 'joint' ? 'gable' :")],
  ['the overhang is read off the PROJECT page', s => s.replace('if (!edges.size) {', 'if (true) {')],
  ['the roof\'s number is the least common', s => s.replace('if (best == null || ft > tally.get(best) + 1e-9 ||', 'if (best == null || ft < tally.get(best) - 1e-9 ||')],
  ['a tie takes the raised heel as the roof\'s', s => s.replace("usual(eaves, 'heelIn', false)", "usual(eaves, 'heelIn', true)")],
  ['a wall\'s own eave is not written', s => s.replace("byValue(r.wallOverhangFt, ftIn, 'OVERHANG');", '')],
  ['OVERHANG ... ON takes any wall', s => s.replace("if (o.wall < 1 || o.wall > walls) errors.push({ line: o.line, text: '', why: `there is no wall ${o.wall} -- the outline has ${walls}` });\n    });", "});")],
  ['a roof piece of its own pitch is dropped', s => s.replace('if (ownPitch) house.roof.ownPitchPieces = ownPitch;', '')],
  ['an opening is measured from the wall\'s end', s => s.replace('if (!best || off < best.off) best = { wall: i + 1, atFt: Math.min(len, Math.max(0, t)), off };', 'if (!best || off < best.off) best = { wall: i + 1, atFt: len - Math.min(len, Math.max(0, t)), off };')],
  ['a window\'s height is written as its head', s => s.replace('heightFt: head - sill, sillFt: sill,', 'heightFt: head, sillFt: sill,')],
  ['what is left out is not said', s => s.replace('out.push(\'\', `(NOT IN THIS TEXT YET: ${house.notWritten.join(\', \')})`);', '')],
  ['the front is always S', s => s.replace('front: frontOfTurn(turn),', "front: 'S',")],
  ['the front right corner is found without the turn', s => s.replace('outline.points.map(p => spin(p, 4 - turn))', 'outline.points')],
  ['the turtle gets the calculator\'s minus', s => s.replace("return m ? `${m[1]}' ${m[2]}` : s;", 'return s;')],
];

const runChecks = env => CHECKS.map(({ label, fn }) => {
  let got, want;
  try { [got, want] = fn(env); } catch (err) { return { label, ok: false, got: `threw ${err.message}`, want: '' }; }
  return { label, ok: String(got) === String(want), got, want };
});

if (!MUTATE) {
  const results = runChecks(load());
  results.forEach(r => console.log(`${r.ok ? '  ok  ' : '  FAIL'}  ${r.label}${r.ok ? '' : `\n          got ${r.got}\n         want ${r.want}`}`));
  const failed = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exitCode = failed ? 1 : 0;
} else {
  let survived = 0, broken = 0;
  MUTATIONS.forEach(([label, mutate]) => {
    if (mutate(TEXT) === TEXT) { broken += 1; console.log(`!!! NEVER APPLIED  ${label}`); return; }
    let env;
    try { env = load(mutate); } catch (err) { console.log(`caught (load)  ${label}`); return; }
    const caught = runChecks(env).filter(r => !r.ok);
    if (!caught.length) survived += 1;
    console.log(`${caught.length ? 'caught' : '*** SURVIVED'}  ${label}${caught.length ? `  <- ${caught[0].label}` : ''}`);
  });
  console.log(`\n${MUTATIONS.length - survived - broken}/${MUTATIONS.length} mutations caught`);
  process.exitCode = survived || broken ? 1 : 0;
}
