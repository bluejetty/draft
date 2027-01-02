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
const DEPS = ['calc-engine.js', 'formatters.js', 'turtle-path.js', 'level-assembly.js', 'wall-types.js']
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
check('BEAMS N-S and E-W read as the plan axis the beams run on', ({ H }) => [['N-S', 'E-W', 'RUN N TO S', 'WE'].map(w => H.parse(BUNGALOW.replace('GARAGE   NONE', `GARAGE   NONE\nBEAMS ${w}`)).house.beams).join(' '), 'z x z x']);
check('BEAMS it cannot read', ({ H }) => [errs(H, BUNGALOW.replace('GARAGE   NONE', 'GARAGE   NONE\nBEAMS  ACROSS')), '5: BEAMS is N-S or E-W -- the way the floor beams run on the plan']);
check('BEAMS written back, and left out when the text left it out', ({ H }) => [`${H.write(H.parse(BUNGALOW.replace('GARAGE   NONE', 'GARAGE   NONE\nBEAMS N-S')).house).split('\n').find(l => /^BEAMS/.test(l)).replace(/\s+\(.*$/, '')} | ${H.write(H.parse(BUNGALOW).house).includes('BEAMS')}`, 'BEAMS     N-S | false']);
// THE 2ND FLOOR'S OWN OUTLINE (jb, 7 Dec 2026): off a main floor wall,
// 2 ft out past it, its own walls 1, 2 ... back to the start.
const UPPERED = BUNGALOW.replace('TYPE     BUNGALOW', 'TYPE     2 STOREY').replace('\nHEIGHTS', `
2ND FL OUTLINE
START  WALL 1  AT 4'-0"  OUT 2'-0"
1  W  30'-0"
2  N  32'-0"
3  E  30'-0"
4  S  32'-0"

HEIGHTS`).replace('48" X 48"  WALL 1  AT 8\'-0"   SILL 3\'-6"', '48" X 48"  WALL 1  AT 8\'-0"   SILL 3\'-6"\n2ND FL 36" X 48"  WALL 2  AT 30\'-0"  SILL 3\'-0"');
check('a 2ND FL OUTLINE reads: its start off wall 1, 2 ft out, and its ring', ({ H }) => {
  const p = H.parse(UPPERED);
  return [p.ok ? p.upper.points.map(q => `${r3(q.x)},${r3(q.z)}`).join(' ') : errs(H, UPPERED), '-4,2 -34,2 -34,-30 -4,-30'];
});
check('on 2ND FL, WALL 2 is the 2nd floor\'s wall 2 -- 32 ft long, so AT 30 fits', ({ H }) => [H.parse(UPPERED).ok, true]);
check('and a main floor line keeps the main floor\'s wall 2 -- 28 ft', ({ H }) => [errs(H, UPPERED.replace('2ND FL 36" X 48"  WALL 2', '36" X 48"  WALL 2')), '34: that window runs off wall 2, which is 28\'-0" long (AT is to the middle of the window)']);
check('IN goes the other way, into the house', ({ H }) => [r3(H.parse(UPPERED.replace('OUT 2\'-0"', 'IN 2\'-0"').replace(/N  32'-0"/, 'N  28\'-0"').replace(/S  32'-0"/, 'S  28\'-0"').replace('WALL 2  AT 30', 'WALL 2  AT 20')).upper.start.z), -2]);
check('a 2ND FL OUTLINE that does not close', ({ H }) => [errs(H, UPPERED.replace('4  S  32\'-0"', '4  S  31\'-0"')), '17: the 2ND FL OUTLINE does not come back to its start -- it is open by 1\'-0"']);
check('a 2ND FL OUTLINE on a bungalow', ({ H }) => [errs(H, UPPERED.replace('TYPE     2 STOREY', 'TYPE     BUNGALOW')).split(' | ')[0], '12: a 2ND FL OUTLINE is for a 2 STOREY']);
check('a 2ND FL OUTLINE off a wall the house has not got', ({ H }) => [errs(H, UPPERED.replace('START  WALL 1', 'START  WALL 9')), '13: there is no wall 9 -- the outline has 4']);
check('written back the same', ({ H }) => {
  const a = H.parse(UPPERED).house;
  const b = H.parse(H.write(a));
  return [b.ok ? JSON.stringify(b.upper.points) : errs(H, H.write(a)), JSON.stringify(H.parse(UPPERED).upper.points)];
});
// A LOW ROOF OF ITS OWN (jb, 7 Dec 2026): the main floor past the 2nd
// floor, named by a wall under it -- a shed, its walls 2 ft taller, its own pitch.
const LOWED = UPPERED.replace('GABLE ON 2 4', 'GABLE ON 2 4\nLOW ROOF ON WALL 2  SHED  WALLS 10\'-1 1/8"  PITCH 3/12');
check('LOW ROOF reads its wall, SHED, its walls\' height and its pitch', ({ H }) => [JSON.stringify((H.parse(LOWED).house.roof.lowRoofs || []).map(o => [o.wall, o.kind, r3(o.wallFt), o.pitch])), '[[2,"shed",10.094,3]]']);
check('LOW ROOF with only its wall is a hip at the storey\'s height and the roof\'s pitch', ({ H }) => [JSON.stringify(H.parse(UPPERED.replace('GABLE ON 2 4', 'GABLE ON 2 4\nLOW ROOF ON WALL 4')).house.roof.lowRoofs.map(o => [o.wall, o.kind, o.wallFt, o.pitch])), '[[4,"hip",null,null]]']);
check('LOW ROOF on a house with no 2ND FL OUTLINE', ({ H }) => [errs(H, BUNGALOW.replace('GABLE ON 2 4', 'GABLE ON 2 4\nLOW ROOF ON WALL 2')), '21: a LOW ROOF is the main floor past the 2nd floor -- it needs a 2ND FL OUTLINE']);
check('LOW ROOF on a wall the house has not got', ({ H }) => [errs(H, LOWED.replace('LOW ROOF ON WALL 2', 'LOW ROOF ON WALL 7')), '28: there is no wall 7 -- the outline has 4']);
check('LOW ROOF it cannot read', ({ H }) => [errs(H, LOWED.replace('SHED  WALLS', 'FLAT  WALLS')).split(', then')[0], '28: a low roof is LOW ROOF ON WALL n']);
check('LOW ROOF written back the same', ({ H }) => {
  const a = H.parse(LOWED).house;
  const line = H.write(a).split('\n').find(l => /^LOW ROOF/.test(l));
  return [`${line} | ${JSON.stringify(H.parse(H.write(a)).house.roof.lowRoofs.map(o => [o.wall, o.kind, r3(o.wallFt), o.pitch]))}`,
    'LOW ROOF ON WALL 2  SHED  WALLS 10\'-1 1/8"  PITCH 3/12 | [[2,"shed",10.094,3]]'];
});
// THE MAIN FLOOR PAST THE 2ND FLOOR: square rings left when one is taken
// from another.
const sq = (x0, z0, x1, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
const rs = rings => (rings || []).map(r => {
  const k = r.reduce((b, p, i) => (p.x < r[b].x - 1e-9 || (Math.abs(p.x - r[b].x) < 1e-9 && p.z < r[b].z) ? i : b), 0);
  return r.slice(k).concat(r.slice(0, k)).map(p => `${r3(p.x)},${r3(p.z)}`).join(' ');
}).sort().join(' | ');
check('a box less the part under another is the part left over', ({ H }) => [rs(H.ringMinus(sq(0, 0, 40, 28), sq(0, 0, 30, 28))), '30,0 40,0 40,28 30,28']);
check('a box less one in its middle corner is an L', ({ H }) => [rs(H.ringMinus(sq(0, 0, 40, 28), sq(10, -5, 50, 20))), '0,0 10,0 10,20 40,20 40,28 0,28']);
check('two pieces when the cut runs right across', ({ H }) => [rs(H.ringMinus(sq(0, 0, 40, 28), sq(10, -5, 20, 40))), '0,0 10,0 10,28 0,28 | 20,0 40,0 40,28 20,28']);
check('nothing left when the second covers the first', ({ H }) => [rs(H.ringMinus(sq(0, 0, 40, 28), sq(-2, -2, 42, 30))), '']);
check('the pieces go round the way the first ring does', ({ H }) => [rs(H.ringMinus(sq(0, 0, 40, 28).reverse(), sq(0, 0, 30, 28))), '30,0 30,28 40,28 40,0']);
// A DOOR'S STYLE (jb, 7 Dec 2026: a 6 ft deck door "too wide for a single
// swing"): the door tool's styles, after the place.
const STYLED = BUNGALOW.replace('EXT 36" X 80"   WALL 1  AT 20\'-0"', 'EXT 72" X 80"   WALL 1  AT 20\'-0"  GARDEN\nINT 60" X 80"  WALL 3  AT 25\'-0"  DOUBLE');
check('GARDEN and DOUBLE read as the door tool\'s garden and french', ({ H }) => {
  const p = H.parse(STYLED);
  return [p.ok ? p.house.doors.map(d => `${d.style} ${d.atFt}`).join(' | ') : errs(H, STYLED), 'garden 20 | french 25'];
});
check('and are written back by the door tool\'s name', ({ H }) => [H.write(H.parse(STYLED).house).split('\n').filter(l => /^(EXT|INT) /.test(l)).map(l => l.replace(/\s+/g, ' ')).join(' | '), 'EXT 72" X 80" WALL 1 AT 20\'-0" GARDEN | INT 60" X 80" WALL 3 AT 25\'-0" FRENCH']);
check('a plain door has no style written', ({ H }) => [H.write(H.parse(BUNGALOW).house).split('\n').find(l => /^EXT /.test(l)).replace(/\s+/g, ' '), 'EXT 36" X 80" WALL 1 AT 20\'-0"']);
check('a GARAGE it cannot read', ({ H }) => [errs(H, BUNGALOW.replace('GARAGE   NONE', 'GARAGE CARPORT')), '4: GARAGE is NONE, ATTACHED, ATTACHED ROOM OVER or BASEMENT']);
check('a 2ND FL opening on a bungalow', ({ H }) => [errs(H, BUNGALOW.replace('48" X 48"  WALL 1', '2ND FL 48" X 48"  WALL 1')), '26: a BUNGALOW has no 2ND FL']);
check('no TYPE line at all', ({ H }) => [errs(H, BUNGALOW.replace('TYPE     BUNGALOW\n', '')), '0: no TYPE line -- TYPE BUNGALOW or TYPE 2 STOREY']);
check('a text that is not a house text', ({ H }) => [errs(H, 'shopping list\neggs'), '1: this page is not a house text -- the first line must say ROUGH-DRAFTER HOUSE']);
check('a line it does not know, in a section', ({ H }) => [errs(H, BUNGALOW.replace('SLAB', 'X').replace('HEIGHTS\n', 'HEIGHTS\nBASEMENT 9\n')), '13: not a height this text knows: MAIN FL WALLS, MAIN FL JOISTS, 2ND FL WALLS, 2ND FL JOISTS, FOUNDATION WALLS, SLAB, FOOTING']);

// ── THE GARAGE (jb, 6 Dec 2026: "need garage for sure") ─────────────────
// Off the E end of the bungalow (wall 4 runs S up the x = 0 end), 4 ft back
// from the front, 24 x 24, ending at the front right corner.
const GARAGED = BUNGALOW.replace('GARAGE   NONE', 'GARAGE   ATTACHED').replace('\nDOORS', `
GARAGE OUTLINE
ON WALL 4  AT 4'-0"
G1  E  24'-0"
G2  S  24'-0"
G3  W  24'-0"
WALL HEIGHT  9'-0"
PITCH  4/12
OVERHANG  1'-0"

DOORS`).replace('EXT 36" X 80"   WALL 1  AT 20\'-0"', 'EXT 36" X 80"   WALL 1  AT 20\'-0"\nOVERHEAD 192" X 84"  WALL G2  AT 12\'-0"');
const ring = r => r.map(p => `${r3(p.x)},${r3(p.z)}`).join(' ');
check('a garage reads clean: where it starts, its walls, its roof and height', ({ H }) => {
  const p = H.parse(GARAGED);
  if (!p.ok) return [errs(H, GARAGED), 'clean'];
  const g = p.house.garageOutline;
  return [`${p.house.garage} ${g.onWall} ${g.atFt} ${g.legs.map(l => `${l.dir}${l.ft}`).join(' ')} ${g.wallFt} ${g.pitch} ${g.overhangFt}`, 'attached 4 4 E24 S24 W24 9 4 1'];
});
check('the garage ring runs home along the house the short way', ({ H }) => [ring(H.parse(GARAGED).garage.ring), '0,-24 24,-24 24,0 0,0']);
check('and its turtle table walks the whole ring, the run home included', ({ H }) => [H.parse(GARAGED).garage.rows.map(r => `${r.dir} ${r.dist}`).join(' | '), 'E 24\' 0" | S 24\' 0" | W 24\' 0" | N 24\' 0"']);
check('an OVERHEAD door goes on a garage wall by its G number', ({ H }) => {
  const d = H.parse(GARAGED).house.doors[1];
  return [`${d.kind} ${d.widthFt} ${r3(d.heightFt)} ${d.gWall} ${d.atFt} ${d.wall}`, 'overhead 16 7 2 12 null'];
});
// A GARAGE ROUND A CORNER: off wall 4, out past the back (wall 3, z = -28)
// and back onto it 2 ft round the corner.
const WRAPPED = GARAGED.replace(/G1  E  24'-0"\nG2  S  24'-0"\nG3  W  24'-0"/, 'G1  E  24\'-0"\nG2  N  10\'-0"\nG3  W  26\'-0"\nG4  S  6\'-0"')
  .replace('WALL G2  AT 12\'-0"', 'WALL G1  AT 12\'-0"');
check('a garage round a house corner comes home on the next wall, the corner in its ring', ({ H }) => {
  const p = H.parse(WRAPPED);
  return [p.ok ? `${ring(p.garage.ring)} | ${p.garage.rows.map(r => `${r.dir} ${r.dist}`).join(', ')}` : errs(H, WRAPPED),
    '0,-24 24,-24 24,-34 -2,-34 -2,-28 0,-28 | E 24\' 0", N 10\' 0", W 26\' 0", S 6\' 0", E 2\' 0", S 4\' 0"'];
});
// TWO GARAGES (a side-by-side duplex): the second off the far side, its
// walls H1, H2 ...; each garage's own GABLE ON.
const TWO_GARAGES = GARAGED.replace('OVERHANG  1\'-0"\n', `OVERHANG  1'-0"
GABLE ON  G2

GARAGE 2 OUTLINE
ON WALL 2  AT 4'-0"
H1  W  20'-0"
H2  N  20'-0"
H3  E  20'-0"
PITCH  4/12
OVERHANG  1'-0"
GABLE ON  H1
`).replace('WALL G2  AT 12\'-0"', 'WALL G2  AT 12\'-0"\nOVERHEAD 108" X 84"  WALL H1  AT 10\'-0"');
check('a second garage reads clean: its ring, and each garage its own gables', ({ H }) => {
  const p = H.parse(TWO_GARAGES);
  if (!p.ok) return [errs(H, TWO_GARAGES), 'clean'];
  return [`${ring(p.garage2.ring)} | G ${p.house.garageOutline.gables} | H ${p.house.garage2Outline.gables}`,
    '-40,-4 -60,-4 -60,-24 -40,-24 | G 2 | H 1'];
});
check('an OVERHEAD door goes on the second garage by its H number', ({ H }) => {
  const d = H.parse(TWO_GARAGES).house.doors.find(o => o.gNo === 2);
  return [d ? `${d.kind} ${d.gWall} ${d.atFt}` : 'none', 'overhead 1 10'];
});
check('two overhead doors at the same AT on G and H walls do not overlap', ({ H }) => [errs(H, TWO_GARAGES.replace('WALL H1  AT 10\'-0"', 'WALL H2  AT 12\'-0"')), '']);
check('a GARAGE 2 OUTLINE with no first garage', ({ H }) => [errs(H, TWO_GARAGES.replace(/GARAGE OUTLINE\n[\s\S]*?GABLE ON  G2\n/, '').replace('OVERHEAD 192" X 84"  WALL G2  AT 12\'-0"\n', '')).split(' | ')[0], '4: GARAGE ATTACHED needs a GARAGE OUTLINE section saying where it stands']);
check('a garage GABLE ON a wall the garage does not have', ({ H }) => [errs(H, TWO_GARAGES.replace('GABLE ON  H1', 'GABLE ON  H7')), '39: there is no wall H7 -- the garage has 3']);
check('the first garage overlapping the second', ({ H }) => [errs(H, TWO_GARAGES.replace('ON WALL 2  AT 4\'-0"', 'ON WALL 4  AT 1\'-0"').replace('H1  W  20\'-0"\nH2  N  20\'-0"\nH3  E  20\'-0"', 'H1  E  30\'-0"\nH2  S  20\'-0"\nH3  W  30\'-0"')), '32: the second garage stands on the first one']);
check('GARAGE ATTACHED with no GARAGE OUTLINE', ({ H }) => [errs(H, BUNGALOW.replace('GARAGE   NONE', 'GARAGE ATTACHED')), '4: GARAGE ATTACHED needs a GARAGE OUTLINE section saying where it stands']);
check('a GARAGE OUTLINE under GARAGE NONE', ({ H }) => [errs(H, GARAGED.replace('GARAGE   ATTACHED', 'GARAGE   NONE')).split(' | ')[0], '22: there is a GARAGE OUTLINE but the top says GARAGE NONE -- say GARAGE ATTACHED']);
check('a garage that does not come back to the house', ({ H }) => [errs(H, GARAGED.replace('G3  W  24\'-0"', 'G3  W  20\'-0"')), '26: the garage does not end back on a house wall -- its last leg must stop on the house\'s outside face']);
check('a garage wall run into the house', ({ H }) => [errs(H, GARAGED.replace('G3  W  24\'-0"', 'G3  W  30\'-0"\nN 24\nE 6')), '27: garage wall G4 runs inside the house']);
check('a garage that starts past the end of its wall', ({ H }) => [errs(H, GARAGED.replace('ON WALL 4  AT 4\'-0"', 'ON WALL 4  AT 40\'-0"')), '23: the garage starts past the end of wall 4, which is 28\'-0" long']);
check('a garage that starts on a wall the house does not have', ({ H }) => [errs(H, GARAGED.replace('ON WALL 4', 'ON WALL 6')), '23: there is no wall 6 -- the outline has 4']);
check('an OVERHEAD door on a house wall', ({ H }) => [errs(H, GARAGED.replace('WALL G2  AT 12\'-0"', 'WALL 3  AT 30\'-0"')), '33: an OVERHEAD door goes on a garage wall, WALL G1, G2 ... or on a BASEMENT wall']);
check('a garage wall the garage does not have', ({ H }) => [errs(H, GARAGED.replace('WALL G2  AT 12\'-0"', 'WALL G7  AT 12\'-0"')), '33: there is no wall G7 -- the garage has 3']);
check('a door that runs off its garage wall', ({ H }) => [errs(H, GARAGED.replace('WALL G2  AT 12\'-0"', 'WALL G2  AT 20\'-0"')), '33: that door runs off wall G2, which is 24\'-0" long (AT is to the middle of the door)']);
check('a room over the garage on a bungalow', ({ H }) => [errs(H, GARAGED.replace('GARAGE   ATTACHED', 'GARAGE   ATTACHED ROOM OVER')), '4: a room over the garage is for a 2 STOREY -- a BUNGALOW takes GARAGE ATTACHED']);
check('an inside wall named G is refused: G names the garage\'s walls', ({ H }) => [errs(H, GARAGED.replace('\nDOORS', '\nINSIDE WALLS\nG1  WALL 1  AT 10\'-0"  N 8\'-0"\n\nDOORS')).split(' | ')[0], '32: G1, G2 ... are the garage\'s walls -- name an inside wall A or B']);
// AN INSIDE WALL OFF A GARAGE WALL (jb, 7 Dec: "there should be 2
// bedrooms over the garage"): WALL G2 AT d, as an outside wall of the house.
const G_INSIDE = GARAGED.replace('\nDOORS', '\nINSIDE WALLS\nA1  WALL G2  AT 10\'-0"  W 12\'-0"\n\nDOORS');
check('an inside wall can start on a garage wall, G2', ({ H }) => {
  const p = H.parse(G_INSIDE);
  if (!p.ok) return [errs(H, G_INSIDE), 'clean'];
  const w = p.house.inside[0];
  return [`${w.from.gWall} ${w.from.wall} ${w.atFt} ${w.legs[0].dir} ${w.legs[0].ft}`, '2 null 10 W 12'];
});
check('it is written back as WALL G2', ({ H }) => [H.write(H.parse(G_INSIDE).house).split('\n').find(l => /^A1 /.test(l)).replace(/\s+/g, ' '), 'A1 WALL G2 AT 10\'-0" W 12\'-0"']);
check('a garage wall the garage has not got, for an inside wall', ({ H }) => [errs(H, G_INSIDE.replace('WALL G2  AT 10', 'WALL G9  AT 10')), '32: there is no wall G9 -- the garage has 3']);
check('an inside wall past the end of its garage wall', ({ H }) => [errs(H, G_INSIDE.replace('WALL G2  AT 10', 'WALL G2  AT 30')), '32: A1 starts past the end of wall G2, which is 24\'-0" long']);
check('a 2ND FL wall on a garage wall wants a room over it', ({ H }) => [errs(H, G_INSIDE.replace('TYPE     BUNGALOW', 'TYPE     2 STOREY').replace('A1  WALL G2', '2ND FL A1  WALL G2')), '32: there is no 2ND FL over the garage -- say GARAGE ATTACHED ROOM OVER']);
check('the wall stands off G2\'s inside face, into the garage', ({ H }) => {
  const p = H.parse(G_INSIDE);
  const gl = p.garage.legs.map(l => ({ from: l.from, to: l.to }));
  const { placed } = H.insideLines(p.house, p.walk.legs, () => 0.5, gl);
  const w = placed.get('3:A1');
  return [w ? w.pts.map(q => `${r3(q.x)},${r3(q.z)}`).join(' ') : 'not placed', '23.5,-13.854 11.5,-13.854'];
});
// HOW DEEP THE ROOM OVER THE GARAGE IS, from the house wall.
const ROOMED = GARAGED.replace('TYPE     BUNGALOW', 'TYPE     2 STOREY').replace('GARAGE   ATTACHED', 'GARAGE   ATTACHED ROOM OVER').replace('OVERHANG  1\'-0"\n', 'OVERHANG  1\'-0"\nROOM OVER  14\'-0"\n');
check('ROOM OVER says how deep the room over the garage is', ({ H }) => {
  const p = H.parse(ROOMED);
  return [p.ok ? `${p.house.garage} ${p.house.garageOutline.roomFt}` : errs(H, ROOMED), 'attachedRoomOver 14'];
});
check('and is written back', ({ H }) => [(H.write(H.parse(ROOMED).house).split('\n').find(l => /^ROOM OVER/.test(l)) || '').replace(/\s+\(.*$/, '').replace(/\s+/g, ' '), 'ROOM OVER 14\'-0"']);
check('ROOM OVER with no room over the garage', ({ H }) => [errs(H, ROOMED.replace('GARAGE   ATTACHED ROOM OVER', 'GARAGE   ATTACHED')).split(' | ')[0].replace(/^\d+: /, ''), 'ROOM OVER is for GARAGE ATTACHED ROOM OVER -- say so at the top']);
check('the garage\'s PROJECT row: its pitch, overhang and wall height', ({ H }) => {
  const k = H.projectKeep(H.parse(GARAGED).house);
  return [`${k.garagePlan} ${JSON.stringify(k.sectionTable)}`, 'attached {"rows":{"attachedGarage":{"roofPitch":4,"roofOverhangFt":1,"mainWallHeightFt":9}}}'];
});
check('no garage, no garage row', ({ H }) => [`${H.projectKeep(H.parse(BUNGALOW).house).garagePlan} ${H.projectKeep(H.parse(BUNGALOW).house).sectionTable}`, 'none undefined']);
check('written out, the garage reads back the same', ({ H }) => {
  const a = H.parse(GARAGED).house;
  const t = H.write(a);
  const b = H.parse(t);
  if (!b.ok) return [errs(H, t), 'clean'];
  const g = x => JSON.stringify({ g: x.garage, o: { ...x.garageOutline, line: 0, onLine: 0, legs: x.garageOutline.legs.map(l => [l.dir, l.ft]) }, d: x.doors.map(({ line, ...o }) => o) });
  return [g(b.house), g(a)];
});
// A DRAWING WITH A GARAGE: the house ring, the garage ring against it, the
// garage's own walls and its overhead door.
const garageDrawing = () => {
  const P = pts => pts.map(([x, z]) => ({ x, y: 0, z }));
  const wall = (id, a, b, extra = {}) => ({ id, levelId: 3, view: 'plan', start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] }, wallType: 'stud_2x6', refLine: 'center', ...extra });
  return {
    buildType: 'bungalow', garagePlan: 'attached', planTurn: 0,
    outlines: [
      { id: 'h', levelId: 3, points: P([[0, 0], [-40, 0], [-40, -28], [0, -28]]) },
      { id: 'g', levelId: 3, garage: true, points: P([[0, 0], [0, -24], [24, -24], [24, 0]]) },
    ],
    walls: [
      wall('w1', [0, 0], [-40, 0]), wall('w2', [-40, 0], [-40, -28]), wall('w3', [-40, -28], [0, -28]), wall('w4', [0, -28], [0, 0]),
      wall('g1', [0, -24], [24, -24], { body: 'garage' }), wall('g2', [24, -24], [24, 0], { body: 'garage' }), wall('g3', [24, 0], [0, 0], { body: 'garage' }),
    ],
    fenestrations: [{ id: 'f1', wallId: 'g2', levelId: 3, type: 'door', offset: 12, width: 16, sillHeight: 0, headHeight: 7, garage: true, doorType: 'garage', doorStyle: 'overhead' }],
    roofs: [{ id: 'r2', levelId: 7, garage: true, pitch: 4, overhang: 1, points: P([[0, -25], [25, -25], [25, 1], [0, 1]]), edgeOverhang: [1, 1, 1, 0], edges: ['eave', 'eave', 'eave', 'eave'] }],
  };
};
check('HOUSE TO TEXT reads the garage off its ring: start on the house, its walls clockwise', ({ H }) => {
  const read = H.fromDrawing(garageDrawing());
  if (!read.ok) return [read.why, 'a house'];
  const t = H.write(read.house);
  const want = ['GARAGE    ATTACHED', 'ON WALL 4  AT 4\'-0"', 'G1  E         24\'-0"', 'G2  S         24\'-0"', 'G3  W         24\'-0"', 'PITCH          4/12', 'OVERHANG       1\'-0"', 'OVERHEAD  192" X 84"  WALL G2  AT 12\'-0"'];
  return [want.filter(w => !t.includes(w)).join(' | ') || 'all there', 'all there'];
});
check('the garage\'s walls are not written as inside walls, and the garage is not left out', ({ H }) => {
  const read = H.fromDrawing(garageDrawing());
  return [`${read.house.inside.length} ${read.house.notWritten.join(', ') || 'nothing'}`, '0 nothing'];
});
check('and the plan tags G1, G2, G3 on the garage\'s own walls, outside it', ({ H }) => [H.fromDrawing(garageDrawing()).tags.filter(t => /^G/.test(t.name)).map(t => `${t.name}@${r3(t.at.x)},${r3(t.at.z)}>${r3(t.out.x)},${r3(t.out.z)}`).join(' '),
  'G1@12,-24>0,-1 G2@24,-12>1,0 G3@12,0>0,1']);
check('a garage that does not touch the house is said, not written', ({ H }) => {
  const d = garageDrawing();
  d.outlines[1].points = d.outlines[1].points.map(p => ({ ...p, x: p.x + 10 }));
  return [H.fromDrawing(d).house.notWritten[0], 'the garage (it does not stand against the house)'];
});

// ── FIXTURES (jb, 6 Dec 2026: "kitchen cabinets and fixtures too") ───────
const FIXED = BUNGALOW.replace('\nDOORS', `
INSIDE WALLS
A1  WALL 1  AT 16'-0"  N 12'-0"

DOORS`) + `
FIXTURES
SINK CABINET    36" X 24"  WALL 3  AT 6'-0"  BOWLS DOUBLE  SINK 30"
DW              24" X 24"  WALL 3  AT 8'-6"
FRIDGE          36" X 30"  WALL 3  AT 18'-0"  NO UPPERS
CORNER CABINET  36" X 24"  WALL 3  AT 2'-0"  CORNER AT START
ISLAND          72" X 24"  WALL 3  AT 8'-0"  OFF 3'-6"  OVERHANG FRONT 12" BACK 1"  NO PONY WALL
TOILET          36" X 28"  WALL A1  AT 4'-0"  FACING E
VANITY          36" X 24"  WALL A1  AT 8'-0"  FACING W  NO SINK
2ND FL TUB      60" X 30"  WALL 2  AT 3'-0"
`;
const FIXED2 = FIXED.replace('TYPE     BUNGALOW', 'TYPE     2 STOREY');
check('fixtures read: kind, size, wall, middle, and their own settings', ({ H }) => {
  const p = H.parse(FIXED2);
  if (!p.ok) return [errs(H, FIXED2), 'clean'];
  const f = p.house.fixtures;
  return [f.map(x => `${x.kind}:${x.widthFt * 12}x${x.depthFt * 12}@${x.wall || x.inside}/${x.atFt}`).join(' ')
    + ` | ${f[0].bowls} ${f[0].sinkSize} ${f[2].uppers} ${f[3].corner} ${f[4].offFt} ${JSON.stringify(f[4].overhang)} ${f[4].kneeWall} ${f[5].facing} ${f[6].sink} ${f[7].level}`,
  'sinkbase:36x24@3/6 dish:24x24@3/8.5 fridge:36x30@3/18 cornerbase:36x24@3/2 island:72x24@3/8 toilet:36x28@A1/4 vanity:36x24@A1/8 tub:60x30@2/3 | double 30 false -1 3.5 {"front":1,"back":0.08333333333333333} false E false 5'];
});
check('a fixture on an inside wall must say which side: FACING', ({ H }) => [errs(H, FIXED2.replace('  FACING E', '')), '38: say which side of A1 it stands on, like FACING E']);
check('FACING along the wall is no side at all', ({ H }) => [errs(H, FIXED2.replace('FACING E', 'FACING N')), '38: A1 runs N -- FACING must be across it, to one side']);
check('a fixture past the end of its wall', ({ H }) => [errs(H, FIXED2.replace('WALL 3  AT 18\'-0"', 'WALL 3  AT 44\'-0"')), '35: its middle is past the end of wall 3, which is 40\'-0" long (AT is to the middle of the piece)']);
check('a kind it does not know', ({ H }) => [errs(H, FIXED2.replace('DW              24"', 'HOT TUB 24"')).split(' -- ')[0], '34: not a fixture this text knows']);
check('a setting that is not for that piece', ({ H }) => [errs(H, FIXED2.replace('NO UPPERS', 'BOWLS DOUBLE')), '35: BOWLS DOUBLE is not for a FRIDGE']);
check('a sink size the catalogue does not have', ({ H }) => [errs(H, FIXED2.replace('SINK 30"', 'SINK 28"')), '33: a SINK is 18", 24", 30" or 33"']);
check('a 2ND FL fixture on a bungalow', ({ H }) => [errs(H, FIXED), '40: a BUNGALOW has no 2ND FL']);
check('other names read: DISHWASHER, RANGE, BATHTUB', ({ H }) => [H.parse(FIXED2.replace('DW   ', 'DISHWASHER').replace('2ND FL TUB', '2ND FL BATHTUB')).house.fixtures.map(f => f.kind).join(' '), 'sinkbase dish fridge cornerbase island toilet vanity tub']);
check('written out, the fixtures read back the same', ({ H }) => {
  const a = H.parse(FIXED2).house;
  const t = H.write(a);
  const b = H.parse(t);
  if (!b.ok) return [errs(H, t), 'clean'];
  const key = x => JSON.stringify(x.fixtures.map(({ line, ...o }) => Object.fromEntries(Object.entries(o).sort())).sort((p, q) => (p.kind > q.kind ? 1 : -1)));
  return [key(b.house), key(a)];
});
// A DRAWING'S FIXTURES: on an outline wall, and on an inside wall by side.
const fixtureDrawing = () => {
  const P = pts => pts.map(([x, z]) => ({ x, y: 0, z }));
  const wall = (id, a, b, extra = {}) => ({ id, levelId: 3, view: 'plan', start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] }, wallType: 'stud_2x6', refLine: 'center', ...extra });
  return {
    buildType: 'bungalow', garagePlan: 'none', planTurn: 0,
    outlines: [{ id: 'h', levelId: 3, points: P([[0, 0], [-40, 0], [-40, -28], [0, -28]]) }],
    walls: [
      wall('w1', [0, 0], [-40, 0]), wall('w2', [-40, 0], [-40, -28]), wall('w3', [-40, -28], [0, -28]), wall('w4', [0, -28], [0, 0]),
      wall('a1', [-16, -0.4583], [-16, -12], { wallType: 'stud_2x4' }),
    ],
    fixtures: [
      { id: 'f1', wallId: 'w3', levelId: 3, kind: 'sinkbase', offset: 10, width: 3, depth: 2, side: 1, bowls: 'double' },
      { id: 'f2', wallId: 'a1', levelId: 3, kind: 'toilet', offset: 4, width: 3, depth: 28 / 12, side: -1 },
      { id: 'f3', wallId: 'w3', levelId: 3, kind: 'island', offset: 12, width: 6, depth: 2, side: 1, standoff: 3.5, kneeWall: true },
      { id: 'f4', wallId: 'gone', levelId: 3, kind: 'stove', offset: 1, width: 2.5, depth: 2, side: 1 },
    ],
  };
};
check('HOUSE TO TEXT writes fixtures on their walls, an inside wall\'s by the side it faces', ({ H }) => {
  const t = H.write(H.fromDrawing(fixtureDrawing()).house);
  const want = ['SINK CABINET   36" X 24"  WALL 3  AT 10\'-0"  BOWLS DOUBLE', 'ISLAND         72" X 24"  WALL 3  AT 12\'-0"  OFF 3\'-6"', 'TOILET         36" X 28"  WALL A1  AT'];
  const toilet = (t.match(/TOILET.*$/m) || [''])[0];
  return [`${want.filter(w => !t.includes(w)).join(' | ') || 'all there'} ${/FACING W$/.test(toilet) ? 'W' : toilet}`, 'all there W'];
});
check('a fixture on a wall that is not there is said, not dropped', ({ H }) => [H.fromDrawing(fixtureDrawing()).house.notWritten.join(', '), '1 fixture on a wall not in the text']);

// ── DECKS ────────────────────────────────────────────────────────────────
// Wall 3 runs E along the back, z = -28, from x = -40: a deck off it.
const DECKED = BUNGALOW + `
DECKS
D1  ON WALL 3  AT 10'-0"  N 12'-0"  THEN E 16'-0"  THEN S 12'-0"
D1  DROP 3"
D1  STAIR ON D1.2  AT 8'-0"  CLOSED RISERS
D1  RAILING ON OPEN EDGES
D1  SKIRT
`;
check('a deck reads clean and hangs off its wall: its ring and its own edges', ({ H }) => {
  const p = H.parse(DECKED);
  if (!p.ok) return [errs(H, DECKED), 'clean'];
  return [`${ring(p.decks[0].ring)} / ${p.decks[0].legs.length}`, '-30,-28 -30,-40 -14,-40 -14,-28 / 3'];
});
check('a deck\'s lines are its own: DROP, SKIRT, the stair, OPEN EDGES', ({ H }) => {
  const d = H.parse(DECKED).house.decks[0];
  return [`${d.dropIn} ${d.skirt} ${d.stairs.map(s => `${s.edge}@${s.atFt}${s.closed ? 'C' : ''}`)} ${d.railings.map(r => (r.open ? 'OPEN' : r.edges))}`, '3 true 2@8C OPEN'];
});
check('a deck reads back the same off its own text', ({ H }) => {
  const t = H.write(H.parse(DECKED.replace('D1  RAILING ON OPEN EDGES', 'D1  RAILING ON D1.1  D1.3  METAL\nD1  RAILING ON D1.2  FROM 0\'-0"  TO 4\'-0"  GLASS  HEIGHT 36"\nD1  STAIR ON D1.3  AT 6\'-0"  WIDTH 48"  RAILS BOTH SIDES')).house);
  const lines = t.split('\n').filter(l => /^D1 /.test(l)).join(' | ');
  return [lines, 'D1  ON WALL 3  AT 10\'-0"  N 12\'-0"  THEN E 16\'-0"  THEN S 12\'-0" | D1  DROP 3" | D1  SKIRT | D1  STAIR ON D1.2  AT 8\'-0"  CLOSED RISERS | D1  STAIR ON D1.3  AT 6\'-0"  WIDTH 48"  RAILS BOTH SIDES | D1  RAILING ON D1.1  D1.3  METAL | D1  RAILING ON D1.2  FROM 0\'-0"  TO 4\'-0"  GLASS  HEIGHT 36"'];
});
check('a SOLID WALL guard reads and writes back', ({ H }) => {
  const t = H.write(H.parse(DECKED.replace('RAILING ON OPEN EDGES', 'RAILING ON OPEN EDGES  SOLID WALL  HEIGHT 40"')).house);
  return [(t.match(/^D1  RAILING.*$/m) || [''])[0], 'D1  RAILING ON OPEN EDGES  SOLID WALL  HEIGHT 40"'];
});
check('a deck run into the house', ({ H }) => [errs(H, DECKED.replace('N 12\'-0"  THEN E 16\'-0"  THEN S 12\'-0"', 'S 12\'-0"  THEN E 16\'-0"  THEN N 12\'-0"')), '30: deck edge D1.1 runs inside the house']);
check('a deck that does not come back to the house', ({ H }) => [errs(H, DECKED.replace('THEN S 12\'-0"', 'THEN S 10\'-0"')), '30: the deck D1 does not end back on a house wall -- its last leg must stop on the house\'s outside face']);
check('a stair off an edge the deck does not have, and one off the end of its edge', ({ H }) => [errs(H, DECKED.replace('STAIR ON D1.2  AT 8\'-0"', 'STAIR ON D1.4  AT 8\'-0"\nD1  STAIR ON D1.2  AT 15\'-0"')),
  '32: D1 has no edge 4 -- it has 3 | 33: that stair runs off D1.2, which is 16\'-0" long (AT is to the middle of the stair)']);
check('a line about a deck not placed, and an edge of another deck', ({ H }) => [errs(H, DECKED.replace('D1  SKIRT', 'D2  SKIRT\nD1  RAILING ON D2.1')),
  '34: there is no deck D2 -- place it first, D2 ON WALL n AT d ... | 35: D2.1 is not an edge of D1']);
check('a deck on the 2ND FL of a bungalow', ({ H }) => [errs(H, DECKED.replace('D1  ON WALL', '2ND FL  D1  ON WALL')), '30: a BUNGALOW has no 2ND FL']);
check('FROM .. TO .. names one edge', ({ H }) => [errs(H, DECKED.replace('RAILING ON OPEN EDGES', 'RAILING ON D1.1 D1.2 FROM 0 TO 4\'-0"')), '33: FROM .. TO .. is along one edge -- name one']);
// A FRONT STEP (jb, 7 Dec 2026): a deck dropped near grade, grey like
// concrete, with a post standing on it.
const STEPPED = DECKED.replace('D1  DROP 3"', 'D1  DROP 24"\nD1  TOP VINYL GREY\nD1  SIDES PAINTED GREY\nD1  POST ON D1.1  AT 2\'-0"');
check('a deck\'s TOP, SIDES and POST, and a DROP down to 24"', ({ H }) => {
  const d = H.parse(STEPPED).house.decks[0];
  return [`${d.dropIn} ${d.top.id}/${d.top.colour} ${d.sides.id}/${d.sides.colour} ${d.posts.map(o => `${o.edge}@${o.atFt}`)}`, '24 vinyl/GREY painted/GREY 1@2'];
});
check('they read back the same', ({ H }) => [H.write(H.parse(STEPPED).house).split('\n').filter(l => /^D1 {2}(DROP|TOP|SIDES|POST)/.test(l)).join(' | '),
  'D1  DROP 24" | D1  TOP VINYL GREY | D1  SIDES PAINTED GREY | D1  POST ON D1.1  AT 2\'-0"']);
check('a DROP past 24", a TOP it has not got, a post off its edge', ({ H }) => [errs(H, STEPPED.replace('DROP 24"', 'DROP 30"').replace('TOP VINYL', 'TOP STONE').replace('AT 2\'-0"', 'AT 13\'-0"')),
  '31: a deck drops from 0" to 24" below the floor, like DROP 2" | 32: TOP is WOOD, COMPOSITE, VINYL, then a colour, like TOP VINYL GREY | 34: that post is off D1.1, which is 12\'-0" long']);
// A DRAWING'S DECK: a floor out past the walls, its stair and railings.
const deckDrawing = (rails) => {
  const d = fixtureDrawing();
  d.fixtures = [];
  // Wall 3 here runs E along z = -28; the deck stands N of it.
  d.floors = [{ id: 'dk', levelId: 3, view: 'floor', deck: true, deckDropIn: 2, points: [[-30, -28], [-30, -40], [-14, -40], [-14, -28]].map(([x, z]) => ({ x, y: 0, z })) }];
  d.deckStairs = [{ id: 's1', levelId: 3, deckId: 'dk', start: { x: -22, z: -40 }, dir: { x: 0, z: -1 }, widthIn: 42 }];
  const R = (id, a, b, extra = {}) => ({ id, levelId: 3, view: 'floor', start: { x: a[0], z: a[1] }, end: { x: b[0], z: b[1] }, kind: 'guard', style: 'wood', ...extra });
  d.railings = rails || [R('r1', [-30, -28], [-30, -40]), R('r2', [-30, -40], [-23.75, -40]), R('r3', [-20.25, -40], [-14, -40]), R('r4', [-14, -40], [-14, -28])];
  return d;
};
check('HOUSE TO TEXT writes a deck off its wall, its stair, and railings just round its open edges as OPEN EDGES', ({ H }) => {
  const t = H.write(H.fromDrawing(deckDrawing()).house);
  return [t.split('\n').filter(l => /^D1 /.test(l)).join(' | '), 'D1  ON WALL 3  AT 10\'-0"  N 12\'-0"  THEN E 16\'-0"  THEN S 12\'-0" | D1  STAIR ON D1.2  AT 8\'-0" | D1  RAILING ON OPEN EDGES'];
});
check('a railing on part of an edge is written by edge, FROM .. TO ..; one off the deck is said, not dropped', ({ H }) => {
  const R = (id, a, b, extra = {}) => ({ id, levelId: 3, view: 'floor', start: { x: a[0], z: a[1] }, end: { x: b[0], z: b[1] }, kind: 'guard', style: 'wood', ...extra });
  const read = H.fromDrawing(deckDrawing([R('r1', [-30, -28], [-30, -40], { style: 'metal' }), R('r4', [-14, -28], [-14, -40], { style: 'metal' }), R('r2', [-30, -40], [-26, -40]), R('far', [5, 5], [9, 5])])).house;
  const t = H.write(read);
  return [`${t.split('\n').filter(l => /RAILING/.test(l)).join(' | ')} / ${read.notWritten.filter(s => /railing/.test(s)).join(',')}`,
    'D1  RAILING ON D1.1  D1.3  METAL | D1  RAILING ON D1.2  FROM 0\'-0"  TO 4\'-0" / 1 railing not on a deck edge'];
});
check('railings that leave an open edge bare are not OPEN EDGES', ({ H }) => {
  const d = deckDrawing();
  d.railings = d.railings.filter(r => r.id !== 'r3');
  return [H.write(H.fromDrawing(d).house).split('\n').filter(l => /RAILING/.test(l)).join(' | '), 'D1  RAILING ON D1.1  D1.3 | D1  RAILING ON D1.2  FROM 0\'-0"  TO 6\'-3"'];
});

// ── STAIRS ───────────────────────────────────────────────────────────────
const STAIRED = BUNGALOW.replace('TYPE     BUNGALOW', 'TYPE     2 STOREY') + `
STAIRS
MAIN FL  S1  U LEFT  WIDTH 3'-6"  TOP WALL 3 AT 14'-0" IN 10'-0"  DOWN S  WINDERS 2
2ND FL  S1  STRAIGHT  TOP WALL 3 AT 20'-0" IN 6'-0"  DOWN W  RISERS 15  RAIL BOTH
`;
check('stairs read clean: shape and turn, top off a wall, the way down, and their settings', ({ H }) => {
  const p = H.parse(STAIRED);
  if (!p.ok) return [errs(H, STAIRED), 'clean'];
  return [p.house.stairs.map(s => `${s.level} ${s.name} ${s.shape} ${s.turn} ${s.widthFt || '-'} ${s.wall}@${s.atFt}/${s.inFt} ${s.down} ${s.risers || '-'} ${s.rail || '-'} ${s.winders || '-'}`).join(' | '),
    '3 S1 U left 3.5 3@14/10 S - - 2 | 5 S1 straight right - 3@20/6 W 15 both -'];
});
check('stairs write back as they were read', ({ H }) => {
  const lines = H.write(H.parse(STAIRED).house).split('\n').filter(l => /^(MAIN|2ND) FL  S\d/.test(l));
  return [lines.join(' | '), 'MAIN FL  S1  U LEFT   WIDTH 3\'-6"  TOP WALL 3 AT 14\'-0" IN 10\'-0"  DOWN S  WINDERS 2 | 2ND FL  S1  STRAIGHT TOP WALL 3 AT 20\'-0" IN 6\'-0"  DOWN W  RISERS 15  RAIL BOTH'];
});
check('stair mistakes, each by its line', ({ H }) => [errs(H, STAIRED.replace('U LEFT', 'U').replace('IN 6\'-0"', 'IN -6\'-0"')),
  '30: say which way it turns walking down: L LEFT, U RIGHT ... | 31: cannot read IN "-6\'-0"" -- how far in from the wall\'s outside face']);
check('a stair top outside the house, and one past its wall', ({ H }) => [errs(H, STAIRED.replace('AT 14\'-0" IN 10\'-0"', 'AT 14\'-0" IN 50\'-0"').replace('AT 20\'-0" IN 6\'-0"', 'AT 50\'-0" IN 6\'-0"')),
  '30: its top is outside the house -- IN is measured from wall 3\'s outside face into the house | 31: its top is past the end of wall 3, which is 40\'-0" long']);
check('a 2ND FL stair on a bungalow', ({ H }) => [errs(H, STAIRED.replace('TYPE     2 STOREY', 'TYPE     BUNGALOW')), '31: a BUNGALOW has no 2ND FL']);
check('HOUSE TO TEXT reads a stair by its top off the nearest wall, inside, and the way it runs down', ({ H }) => {
  const d = fixtureDrawing();
  d.fixtures = [];
  // Wall 3 runs E along z = -28 from x = -40: 10 ft along, 6 ft in (+z).
  d.stairs = [{ id: 1, levelId: 3, view: 'plan', start: { x: -30, z: -22 }, end: { x: -30, z: -12 }, widthFt: 3, shape: 'L', turn: 'left', rail: 'left' }];
  return [H.write(H.fromDrawing(d).house).split('\n').filter(l => /^MAIN FL  S/.test(l)).join(''), 'MAIN FL  S1  L LEFT   TOP WALL 3 AT 10\'-0" IN 6\'-0"  DOWN S'];
});

// ── FLOOR BEAMS (jb, 7 Dec 2026: "the beam should go across the whole
// house ... then those 2 other short beams ... and a really short one across
// the hallway") ───────────────────────────────────────────────────────────
const BEAMED = STAIRED + `
FLOOR BEAMS
MAIN FL  BM1  WALL 3  AT 20'-0"  S 28'-0"  DROPPED  POST AT 12'-0"
BM2  WALL 1  AT 10'-0"  IN 6'-0"  E 4'-0"  POST AT 4'-0"  POST AT 0'-0"
`;
check('floor beams read clean: off a wall, IN, the way and length, DROPPED, posts along it', ({ H }) => {
  const p = H.parse(BEAMED);
  if (!p.ok) return [errs(H, BEAMED), 'clean'];
  return [p.house.floorBeams.map(b => `${b.level} ${b.name} ${b.wall}@${b.atFt}/${b.inFt} ${b.dir}${b.lenFt} ${b.mode} [${b.posts.join(',')}]`).join(' | '),
    '3 BM1 3@20/0 S28 dropped [12] | 3 BM2 1@10/6 E4 flush [0,4]'];
});
check('a beam starts off its wall\'s outside face, IN from it, and runs its way', ({ H }) => {
  const p = H.parse(BEAMED);
  return [p.house.floorBeams.map(b => { const e = H.beamEnds(p.walk.legs, b); return `${r3(e.start.x)},${r3(e.start.z)}>${r3(e.end.x)},${r3(e.end.z)}`; }).join(' | '), '-20,-28>-20,0 | -10,-6>-6,-6'];
});
check('floor beams write back as they were read', ({ H }) => {
  const lines = H.write(H.parse(BEAMED).house).split('\n').filter(l => /BM\d/.test(l));
  return [lines.join(' | '), 'MAIN FL  BM1  WALL 3  AT 20\'-0"  S 28\'-0"  DROPPED  POST AT 12\'-0" | MAIN FL  BM2  WALL 1  AT 10\'-0"  IN 6\'-0"  E 4\'-0"  POST AT 0\'-0"  POST AT 4\'-0"'];
});
check('floor beam mistakes, each by its line', ({ H }) => [errs(H, BEAMED.replace('AT 20\'-0"  S 28', 'AT 50\'-0"  S 28').replace('IN 6\'-0"  E 4\'-0"  POST AT 4\'-0"', 'IN 40\'-0"  E 4\'-0"  POST AT 4\'-0"')),
  '34: it starts past the end of wall 3, which is 40\'-0" long | 35: it runs outside the house -- IN is from wall 1\'s outside face into the house, then it runs E']);
check('a post past the beam\'s end, a 2ND FL beam, and a beam on a bungalow', ({ H }) => [
  [errs(H, BEAMED.replace('POST AT 12\'-0"', 'POST AT 30\'-0"').replace('BM2  WALL', '2ND FL  BM2  WALL')),
    errs(H, BEAMED.replace('TYPE     2 STOREY', 'TYPE     BUNGALOW').replace(/\n2ND FL {2}S1[^\n]*/, ''))].join(' / '),
  '34: a POST AT is along the beam from its start, 0\'-0" to 28\'-0" | 35: beams are on the MAIN FL plan for now (they hold up the 2nd floor) / 33: a MAIN FL beam holds up the 2nd floor -- a BUNGALOW has none | 34: a MAIN FL beam holds up the 2nd floor -- a BUNGALOW has none']);
check('HOUSE TO TEXT writes the beams over the main floor a drafter put there, with their posts -- not the build\'s rows or a stair\'s framing', ({ H }) => {
  const d = fixtureDrawing();
  d.buildType = 'twoStorey';
  d.fixtures = [];
  d.beams = [
    { id: 1, levelId: 3, view: 'floor', start: { x: -20, y: 0, z: -28 }, end: { x: -20, y: 0, z: 0 }, mode: 'dropped', auto: false },
    { id: 2, levelId: 3, view: 'floor', start: { x: -30, y: 0, z: -28 }, end: { x: -30, y: 0, z: 0 }, mode: 'flush', auto: true },
    { id: 3, levelId: 3, view: 'floor', start: { x: -10, y: 0, z: -6 }, end: { x: -10, y: 0, z: -12 }, mode: 'flush', auto: false, stairId: 1 },
    { id: 4, levelId: 3, view: 'floor', start: { x: -10, y: 0, z: -6 }, end: { x: -6, y: 0, z: -6 }, mode: 'flush', auto: false },
  ];
  d.columns = [
    { id: 1, levelId: 3, view: 'floor', point: { x: -20, y: 0, z: -16 }, footing: 'pad36' },
    { id: 2, levelId: 3, view: 'floor', point: { x: -6, y: 0, z: -6 }, footing: 'pad36' },
  ];
  const read = H.fromDrawing(d).house;
  return [`${H.write(read).split('\n').filter(l => /BM\d/.test(l)).join(' | ')} / ${read.notWritten.filter(w => /beam|column/.test(w)).join(', ')}`,
    'MAIN FL  BM1  WALL 3  AT 20\'-0"  S 28\'-0"  DROPPED  POST AT 12\'-0" | MAIN FL  BM2  WALL 1  AT 10\'-0"  IN 6\'-0"  E 4\'-0"  POST AT 4\'-0" / 2 beams'];
});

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
const ROUND = ['repro-jb-timberhouse-5dec.draft', 'repro-jb-timberhouse-6in-eave.draft', 'perf-bungalow.draft', 'repro-L-house.draft', 'repro-courtyard-house.draft'];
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
check('what the text leaves out is said, not dropped quietly', ({ H }) => [H.fromDrawing(draft('repro-jb-timberhouse-6in-eave.draft')).house.notWritten.join(', '), '4 inside walls that start off no other wall, 1 room tag, 4 beams, 10 columns']);
check('and the text itself says it, at its foot', ({ H }) => [H.write(H.fromDrawing(draft('repro-jb-timberhouse-6in-eave.draft')).house).trim().split('\n').pop(), '(NOT IN THIS TEXT YET: 4 inside walls that start off no other wall, 1 room tag, 4 beams, 10 columns)']);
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
// ── INSIDE WALLS (jb, 4-5 Dec 2026: numbered clockwise where they meet the
// outside walls, a length each; then the ones that touch no outside wall;
// AT to the NEAR FACE) ────────────────────────────────────────────────────
const INSIDE = BUNGALOW.replace('\nDOORS', `
INSIDE WALLS
A1  WALL 1  AT 16'-0"  N 12'-0"
A2  WALL 3  AT 10'-0"  S 10'-0"  THEN E 4'-0"  2X6
FREE WALLS
B1  OFF A1  AT 6'-0"  W 7'-0"
B2  OFF A2.2  AT 1'-0"  N 3'-0"

DOORS`).replace('WINDOWS\n', 'WINDOWS\n30" X 48"  WALL B1  AT 3\'-0"\n').replace('AT 20\'-0"\n', 'AT 20\'-0"\nINT 30" X 80"  WALL A2.2  AT 2\'-0"\n');
const ins = (H, text = INSIDE) => H.parse(text);
const xz = p => `${r3(p.x)},${r3(p.z)}`;
const at = (H, text = INSIDE, ext = 5.5 / 12) => {
  const p = ins(H, text);
  if (!p.ok) return p.errors.map(e => `${e.line}: ${e.why}`).join(' | ');
  const { placed } = H.insideLines(p.house, p.walk.legs, () => ext);
  return [...placed.values()].map(w => `${w.row.name}: ${w.pts.map(xz).join(' ')}`).join(' | ');
};
check('inside walls read clean, an opening on one by name', ({ H }) => [ins(H).ok ? 'ok' : ins(H).errors.map(e => `${e.line}: ${e.why}`).join(' | '), 'ok']);
check('an A wall: the outside wall, AT, its legs, 2X4 unless it says', ({ H }) => {
  const w = ins(H).house.inside;
  return [w.map(r => `${r.name} ${JSON.stringify(r.from)} ${r.atFt} ${r.legs.map(l => l.dir + l.ft).join('/')} ${r.wallType}`).join(' | '),
    'A1 {"wall":1} 16 N12 stud_2x4 | A2 {"wall":3} 10 S10/E4 stud_2x6 | B1 {"off":"A1","leg":1} 6 W7 stud_2x4 | B2 {"off":"A2","leg":2} 1 N3 stud_2x4'];
});
check('an opening on an inside wall: its name and its leg', ({ H }) => {
  const h = ins(H).house;
  return [`${h.windows[0].inside}.${h.windows[0].leg} ${h.doors[1].inside}.${h.doors[1].leg} ${h.doors[1].kind}`, 'B1.1 A2.2 int'];
});
// The bungalow walks W along the front from 0,0 (wall 1 is z = 0, its
// inside face at z = -5.5"); a 2x4 is 3 1/2".
check('A1 stands its NEAR FACE 16 ft along wall 1: middle line 16\'-1 3/4", from the inside face in', ({ H }) => [at(H).split(' | ')[0],
  `A1: ${r3(-(16 + 1.75 / 12))},${r3(-5.5 / 12)} ${r3(-(16 + 1.75 / 12))},${r3(-5.5 / 12 - 12)}`]);
check('a leg after THEN turns at the corner, middle line to middle line', ({ H }) => [at(H).split(' | ')[1].split(' ').pop(),
  `${r3(-40 + 10 + 2.75 / 12 + 4)},${r3(-28 + 5.5 / 12 + 10)}`]);
check('a B wall stands off the face of the wall it starts off, on the side it heads to', ({ H }) => [at(H).split(' | ')[2].split(' ')[1],
  `${r3(-(16 + 1.75 / 12) - 1.75 / 12)},${r3(-5.5 / 12 - 6 - 1.75 / 12)}`]);
check('OFF A2.2 starts along A2\'s second leg', ({ H }) => [at(H).split(' | ')[3].split(' ')[1],
  `${r3(-40 + 10 + 2.75 / 12 + 1 + 1.75 / 12)},${r3(-28 + 5.5 / 12 + 10 - 2.75 / 12)}`]);
check('a B wall off one named below it waits for it', ({ H }) => [at(H, INSIDE.replace('B1  OFF A1  AT 6\'-0"', 'B1  OFF B2  AT 1\'-0"')).split(' | ').map(t => t.split(':')[0]).join(' '), 'A1 A2 B2 B1']);
check('inside wall mistakes, each by its line', ({ H }) => [errs(H, INSIDE
  .replace('B1  OFF A1  AT 6\'-0"', 'B1  OFF A9  AT 6\'-0"')
  .replace('B2  OFF A2.2  AT 1\'-0"', 'B2  OFF A2.3  AT 1\'-0"')
  .replace('A2  WALL 3  AT 10\'-0"', 'A2  WALL 3  AT 45\'-0"')
  .replace('N 12\'-0"', 'N 12\'-0" THEN Q 4')),
  '23: each leg is a direction and a length, like W 12\'-0" -- cannot read "Q 4" | 24: A2 starts past the end of wall 3, which is 40\'-0" long | 26: there is no A9 on that floor to start B1 off | 27: A2 has no leg 3 -- it has 2']);
check('a name used twice', ({ H }) => [errs(H, INSIDE.replace('B2  OFF', 'B1  OFF')), '27: B1 is named twice -- on line 26 too']);
check('a ring of walls each off the next', ({ H }) => [errs(H, INSIDE.replace('B1  OFF A1  AT 6\'-0"', 'B1  OFF B2  AT 1\'-0"').replace('B2  OFF A2.2', 'B2  OFF B1')).split(' | ')[0], '26: B1 goes round in a ring of walls each off the next -- one of them must start on an outside wall']);
check('a door on an inside wall past its end', ({ H }) => [errs(H, INSIDE.replace('WALL A2.2  AT 2\'-0"', 'WALL A2.2  AT 3\'-9"')), '31: that door runs off A2.2, which is 4\'-0" long (AT is to the middle of the door)']);
check('a BUNGALOW has no 2ND FL inside walls', ({ H }) => [errs(H, INSIDE.replace('A1  WALL 1', '2ND FL A1  WALL 1')).split(' | ')[0], '23: a BUNGALOW has no 2ND FL']);
check('TIMBERHOUSE\'s inside walls: clockwise from the front, a corner run with THEN, a free wall off one', ({ H }) => {
  const t = H.write(H.fromDrawing(draft('repro-jb-timberhouse-6in-eave.draft')).house);
  const want = ['A1   WALL 1  AT 10\'-3"  W 6\'-7 1/2"', 'A2   WALL 2  AT 7\'-1"  N 10\'-3 3/4"  2X6',
    'A4   WALL 4  AT 5\'-6 3/4"  S 7\'-8 3/4"  THEN E 4\'-8 1/2"  THEN N 1\'-7 3/4"', 'A6   WALL 4  AT 23\'-2 1/4"  S 3\'-10 1/4"  THEN E 13\'-0"',
    'B1   OFF A4  AT 6\'-1"  E 7\'-7 1/2"'];
  return [want.filter(w => !t.includes(w)).join(' | ') || 'all there', 'all there'];
});
check('jb\'s TIMBERHOUSE of 5 Dec: a closet box off a wall\'s end and a wall carried on past the one it crosses are both written', ({ H }) => {
  const t = H.write(H.fromDrawing(draft('repro-jb-timberhouse-5dec.draft')).house);
  const want = ['B2   OFF A6  AT 5\'-2 1/2"  W 7\'-5 3/4"  THEN S 1\'-6"  THEN E 3\'-6 1/8"  THEN N 1\'-7 3/4"',
    '2ND FL  B2   OFF A1.2  AT -0\'-1 3/4"  S 1\'-4 1/4"  THEN W 7\'-11 1/2"', '2ND FL  A7   WALL 4  AT 14\'-1"  N 5\'-6 1/2"',
    'OVERHANG       2\'-0"  ON 1', 'OVERHANG       0\'-0"  ON 6'];
  return [want.filter(w => !t.includes(w)).join(' | ') || 'all there', 'all there'];
});
check('written inside walls stand where they were drawn', ({ H }) => {
  // Read TIMBERHOUSE's walls, write them, read the text back and stand
  // them: each run's ends where the drawn middle lines are, to a 1/16".
  const d = draft('repro-jb-timberhouse-6in-eave.draft');
  const read = H.fromDrawing(d);
  const p = H.parse(H.write(read.house));
  const turn = H.turnOf(d.drawing || d);
  const legs = H.legsOfRing(H.clockwiseFromFrontRight(H.cleanRing(H.houseOutlineOf(d.drawing || d).points.map(q => H.spin(q, 4 - turn)))).map(q => H.spin(q, turn)));
  const { placed } = H.insideLines(p.house, legs, () => 5.5 / 12);
  const W = (d.drawing || d).walls.filter(w => Number(w.levelId) === 3);
  const runs = H.insideRunsOf(W.filter(w => H.legOfWall(legs, w) == null), legs, 3, () => 5.5 / 12).named;
  const far = [];
  runs.forEach(r => {
    const got = placed.get(`3:${r.name}`);
    if (!got) { far.push(`${r.name} not stood`); return; }
    r.pts.forEach((q, i) => { if (Math.hypot(q.x - got.pts[i].x, q.z - got.pts[i].z) > 1 / 96) far.push(`${r.name} point ${i}`); });
  });
  return [far.join(', ') || 'all in place', 'all in place'];
});
check('a drawing with no house says so', ({ H }) => [H.fromDrawing({ outlines: [] }).why, 'There is no house outline on MAIN FL to write out.']);

// ── MUTATIONS ────────────────────────────────────────────────────────────
// THE AI INSTRUCTIONS FILE THE SITE HANDS OUT (TEXT TO BUILD, jb 10 Dec
// 2026): both of its worked examples must read clean, or the file teaches
// an AI a text the BUILD key refuses. When the format grows, grow the file.
const AI_FILE = fs.readFileSync(path.join(ROOT, 'house-text-ai', 'ROUGH-DRAFTER-HOUSE-TEXT-INSTRUCTIONS.txt'), 'utf8');
const aiExample = (from, to) => {
  const start = AI_FILE.indexOf('ROUGH-DRAFTER HOUSE\nNAME', AI_FILE.indexOf(from));
  return AI_FILE.slice(start, AI_FILE.indexOf(to, start));
};
const AI_A = aiExample('17. EXAMPLE A', '\n=====');
const AI_B = aiExample('18. EXAMPLE B', '\n=====');
check('the AI file\'s bungalow example (plans + elevations) reads clean', ({ H }) => {
  const p = H.parse(AI_A);
  return [p.ok ? `ok ${p.house.type} ${p.house.outline.length}` : errs(H, AI_A), 'ok bungalow 4'];
});
check('the AI file\'s 2 storey example (plans only) reads clean', ({ H }) => {
  const p = H.parse(AI_B);
  return [p.ok ? `ok ${p.house.type} ${p.house.roof == null || p.house.roof.pitch == null}` : errs(H, AI_B), 'ok twoStorey true'];
});

// ── THE BASEMENT AS A GROUND FLOOR (jb, 11 Dec 2026: the parking under a
// house up on piers). BASEMENT lines go on the FOUNDATION level, its
// outside walls the main floor's outline; GROUND DOWN TO SLAB stands the
// house up out of the ground; BASEMENT GARAGE bays are boxes on a wall.
const UNDER = BUNGALOW.replace('GARAGE   NONE', 'GARAGE   BASEMENT')
  .replace('\nROOF\n', `\nGROUND\nALL WALLS  DOWN TO SLAB\n\nBASEMENT GARAGE\nBG1  ON WALL 1  AT 0'-0"  WIDE 20'-0"  DEEP 24'-0"\n\nINSIDE WALLS\nBASEMENT A1  WALL 1  AT 20'-0"  N 24'-0"\n\nROOF\n`)
  .replace('EXT 36" X 80"   WALL 1  AT 20\'-0"', 'EXT 36" X 80"   WALL 1  AT 20\'-0"\nBASEMENT OVERHEAD 192" X 96"  WALL 1  AT 10\'-0"\nBASEMENT INT 32" X 80"  WALL A1  AT 12\'-0"');
check('a ground floor under the house reads clean', ({ H }) => [errs(H, UNDER), '']);
check('BASEMENT lines are on the FOUNDATION level', ({ H }) => {
  const h = H.parse(UNDER).house;
  return [[h.inside[0].level, h.doors.map(d => `${d.level}${d.kind}`).join(' ')].join(' | '), '1 | 3ext 1overhead 1int'];
});
check('GARAGE BASEMENT is no main floor garage', ({ H }) => [H.parse(UNDER).house.garage, 'none']);
check('a BASEMENT GARAGE bay: wall, AT, WIDE, DEEP', ({ H }) => {
  const g = H.parse(UNDER).house.basementGarages[0];
  return [`${g.name} ${g.wall} ${g.atFt} ${g.wideFt} ${g.deepFt}`, 'BG1 1 0 20 24'];
});
check('GROUND DOWN TO SLAB is kept on the FOUNDATION assembly', ({ H }) => [H.projectKeep(H.parse(UNDER).house).levelAssemblies[1].groundAtSlab, true]);
check('no GROUND line keeps no ground flag', ({ H }) => [String(H.projectKeep(H.parse(BUNGALOW).house).levelAssemblies?.[1]?.groundAtSlab), 'undefined']);
check('a GROUND it cannot read', ({ H }) => [errs(H, UNDER.replace('ALL WALLS  DOWN TO SLAB', 'WALL 1 SLOPE')).split(': ')[1].slice(0, 41), 'GROUND is ALL WALLS DOWN TO SLAB (the hou']);
check('a bay running off its wall', ({ H }) => [errs(H, UNDER.replace("AT 0'-0\"  WIDE 20'-0\"", "AT 30'-0\"  WIDE 20'-0\"")).replace(/^\d+: /, ''), 'it runs off wall 1, which is 40\'-0" long (AT is to the near side, then WIDE along the wall)']);
check('GARAGE BASEMENT with no bays', ({ H }) => [errs(H, UNDER.replace(/BASEMENT GARAGE\nBG1[^\n]*\n/, '')), '4: GARAGE BASEMENT needs its bays in a BASEMENT GARAGE section, like BG1 ON WALL 1 AT 0\'-0" WIDE 20\'-0" DEEP 24\'-0"']);
check('an OVERHEAD door on a MAIN FL house wall is still refused', ({ H }) => [errs(H, UNDER.replace('BASEMENT OVERHEAD', 'OVERHEAD')).split(' | ')[0].replace(/^\d+: /, ''), 'an OVERHEAD door goes on a garage wall, WALL G1, G2 ... or on a BASEMENT wall']);
check('a BASEMENT inside wall cannot start on a garage wall', ({ H }) => [errs(H, UNDER.replace('BASEMENT A1  WALL 1', 'BASEMENT A1  WALL G1')).replace(/^\d+: /, ''), 'the BASEMENT has no garage walls G1, G2 ... -- start it on a house wall']);
check('the BASEMENT inside wall stands off the foundation wall\'s inside face', ({ H }) => {
  const h = H.parse(UNDER);
  const legs = h.walk.legs;
  const { placed } = H.insideLines(h.house, legs, (n, level) => (level === 1 ? 14 / 12 : 5.5 / 12));
  const p = placed.get('1:A1').pts[0];
  return [`${r3(p.x)},${r3(p.z)}`, `${r3(-20 - 1.75 / 12)},${r3(-14 / 12)}`];
});
check('HOUSE TO TEXT writes GROUND back', ({ H }) => {
  const h = H.parse(UNDER).house;
  return [H.write({ ...h, ground: { atSlab: true } }).includes('GROUND\nALL WALLS  DOWN TO SLAB'), true];
});

// ── PORCH ROOFS AND CANOPIES (jb, 11 Dec 2026: "the lower roofs ... should
// go out and rest on the columns", and "the little low slope roof missing
// over that bottom middle door"). A PORCH ROOF covers a deck from the house
// wall out to the deck edge named; a CANOPY hangs off a wall over a door.
const PORCHED = DECKED.replace('\nGABLE ON 2 4', '\nGABLE ON 2 4\nPORCH ROOF ON D1.2  HIP  PITCH 2/12  OVERHANG 1\'-0"\nCANOPY ON WALL 1  AT 20\'-0"  WIDE 6\'-0"  DEEP 4\'-0"  PITCH 1/12');
check('a porch roof and a canopy read clean', ({ H }) => [errs(H, PORCHED), '']);
check('a porch roof: its deck edge, kind, pitch and overhang', ({ H }) => {
  const o = H.parse(PORCHED).house.roof.porchRoofs[0];
  return [`${o.deck}.${o.edge} ${o.kind} ${o.pitch} ${o.overhangFt}`, 'D1.2 hip 2 1'];
});
check('a porch roof covers the deck from its far edge back to the house wall', ({ H }) => [ring(H.parse(PORCHED).porches[0].ring), '-14,-28 -30,-28 -30,-40 -14,-40']);
check('a porch roof stops at a house corner a sliver short of the deck end', ({ H }) => {
  // The house wall behind jogs back 4 ft a foot short of the deck's end.
  const house = [{ x: 0, z: 0 }, { x: -20, z: 0 }, { x: -20, z: -10 }, { x: -9, z: -10 }, { x: -9, z: -14 }, { x: 0, z: -14 }];
  const legs = [{ from: { x: -10, z: -20 }, to: { x: 0, z: -20 } }];
  const deck = [{ x: -10, z: -10 }, { x: -10, z: -20 }, { x: 0, z: -20 }, { x: 0, z: -14 }];
  return [ring(H.porchRing(legs, 1, null, null, deck, house)), '0,-14 -9,-14 -9,-20 0,-20'];
});
check('a canopy: wall, AT to its middle, WIDE, DEEP; HEIGHT clears the door under it', ({ H }) => {
  const p = H.parse(PORCHED);
  const o = p.canopies[0].spec;
  return [`${o.level} ${o.wall} ${o.atFt} ${o.wideFt} ${o.deepFt} ${o.heightFt} ${o.pitch} / ${ring(p.canopies[0].ring)}`, '3 1 20 6 4 8 1 / -17,0 -23,0 -23,4 -17,4'];
});
check('a canopy over an 8 ft door clears its head by 6"', ({ H }) => [H.parse(PORCHED.replace('EXT 36" X 80"', 'EXT 36" X 96"')).canopies[0].spec.heightFt, 8.5]);
check('a BASEMENT canopy is on the FOUNDATION level', ({ H }) => [H.parse(PORCHED.replace('CANOPY ON', 'BASEMENT CANOPY ON')).house.roof.canopies[0].level, 1]);
check('a porch roof over a deck that is not there', ({ H }) => [errs(H, PORCHED.replace('ON D1.2  HIP', 'ON D2.2  HIP')).replace(/^\d+: /, ''), 'there is no deck D2 -- place it in DECKS']);
check('a porch roof named on the deck edge against the house', ({ H }) => [errs(H, PORCHED.replace('ON D1.2  HIP', 'ON D1.4  HIP')).replace(/^\d+: /, ''), 'D1 has no edge 4 -- it has 3']);
check('a canopy in a recess fits between its walls; one wider runs into the house', ({ H }) => {
  // A front recess 10 ft wide and 3 ft deep; its back wall runs W from x = -15.
  const house = [{ x: 0, z: 0 }, { x: -15, z: 0 }, { x: -15, z: -3 }, { x: -25, z: -3 }, { x: -25, z: 0 }, { x: -40, z: 0 }, { x: -40, z: -30 }, { x: 0, z: -30 }];
  const back = { from: { x: -15, z: -3 }, to: { x: -25, z: -3 } };
  return [`${ring(H.canopyRing(back, 5, 10, 6, house))} / ${H.canopyRing(back, 5, 12, 6, house)}`, '-15,-3 -25,-3 -25,3 -15,3 / null'];
});
check('a canopy lower than the door under it', ({ H }) => [errs(H, PORCHED.replace('DEEP 4\'-0"  PITCH', 'DEEP 4\'-0"  HEIGHT 6\'-6"  PITCH')).replace(/^\d+: /, ''), 'a 6\'-8" door stands under it -- HEIGHT 6\'-6" is lower than its head']);
check('a canopy it cannot read', ({ H }) => [errs(H, PORCHED.replace('WIDE 6\'-0"', 'BROAD 6\'-0"')).replace(/^\d+: /, '').slice(0, 40), 'a canopy is CANOPY ON WALL n AT d WIDE w']);
check('HOUSE TO TEXT writes porch roofs and canopies back', ({ H }) => {
  const h = H.parse(PORCHED).house;
  const t = H.write(h).split('\n').filter(l => /PORCH ROOF|CANOPY/.test(l)).join(' | ');
  return [t, 'PORCH ROOF ON D1.2  HIP  PITCH 2/12  OVERHANG 1\'-0" | CANOPY ON WALL 1  AT 20\'-0"  WIDE 6\'-0"  DEEP 4\'-0"  PITCH 1/12'];
});

// ── THE ROOF CHECK (jb, 11 Dec 2026: "describe the roof in multiple ways
// ... or have 2nd check"): heights off the elevations, which the build
// measures the raised house against.
const CHECKED = BUNGALOW + `
ROOF CHECK
RIDGE    15'-6"
PLATE    8'-1 1/8"
MAIN FL  9'-4" OVER BASEMENT
`;
check('a roof check reads clean: what, the height, and over what', ({ H }) => {
  const p = H.parse(CHECKED);
  if (!p.ok) return [errs(H, CHECKED), 'clean'];
  return [p.house.roofCheck.map(c => `${c.what} ${r3(c.ft)}${c.overBasement ? ' B' : ''}`).join(' | '), `ridge 15.5 | plate ${r3(8 + 1.125 / 12)} | mainFloor ${r3(9 + 4 / 12)} B`];
});
check('MAIN FL is 0\'-0" unless it is over the basement', ({ H }) => [errs(H, CHECKED.replace(' OVER BASEMENT', '')).replace(/^\d+: /, '').slice(0, 18), 'MAIN FL is 0\'-0" -']);
check('a 2ND FL to check on a BUNGALOW', ({ H }) => [errs(H, CHECKED + '2ND FL  17\'-0"\n').replace(/^\d+: /, ''), 'a BUNGALOW has no 2nd floor to check']);
check('a height checked twice', ({ H }) => [errs(H, CHECKED + 'RIDGE  16\'-0"\n').replace(/^\d+: /, ''), 'RIDGE is checked twice']);
check('a roof check it cannot read', ({ H }) => [errs(H, CHECKED.replace('RIDGE    15\'-6"', 'PEAK 15\'-6"')).replace(/^\d+: /, '').slice(0, 39), 'a roof check is RIDGE, PLATE, 2ND FL or']);
check('HOUSE TO TEXT writes the roof check back', ({ H }) => {
  const t = H.write(H.parse(CHECKED).house).split('ROOF CHECK')[1].split('\n').slice(1, 4).join(' | ');
  return [t, 'RIDGE     15\'-6" | PLATE     8\'-1 1/8" | MAIN FL   9\'-4"  OVER BASEMENT'];
});

const MUTATIONS = [
  ['OVER BASEMENT is never read', s => s.replace('const overBasement = !!m[3];', 'const overBasement = false;')],
  ['a porch roof stops at a house corner a sliver short', s => s.replace('if (t < a0 + SLIVER_FT && t > a0 + 0.05 && t < a1 - SLIVER_FT) a0 = t;', '')],
  ['a canopy is centred AT, like a door', s => s.replace('const a = { x: mid.x - u.x * wideFt / 2, z: mid.z - u.z * wideFt / 2 };\n    const b = { x: mid.x + u.x * wideFt / 2, z: mid.z + u.z * wideFt / 2 };', 'const a = mid;\n    const b = { x: mid.x + u.x * wideFt, z: mid.z + u.z * wideFt };')],
  ['a canopy clears the door under it by 6"', s => s.replace('Math.max(8, head + 0.5)', 'Math.max(8, head)')],
  ['an inside wall\'s AT is to its middle', s => s.replace('const tc = row.atFt + (tw / 2) / s;\n          const t = extThickFt', 'const tc = row.atFt;\n          const t = extThickFt')],
  ['an inside wall starts on the outside face', s => s.replace('start = { x: f.from.x + f.u.x * tc + f.n.x * t, z: f.from.z + f.u.z * tc + f.n.z * t };', 'start = { x: f.from.x + f.u.x * tc, z: f.from.z + f.u.z * tc };')],
  ['a B wall starts on the middle line of its wall', s => s.replace('start = { x: a.x + u.x * tc + n.x * side * tp / 2, z: a.z + u.z * tc + n.z * side * tp / 2 };', 'start = { x: a.x + u.x * tc, z: a.z + u.z * tc };')],
  ['OFF A2.2 is read as A2', s => s.replace("leg: offRun[2] ? Number(offRun[2]) : 1", 'leg: 1')],
  ['every inside wall is a 2X4', s => s.replace("wallType = /^TYPE/i.test(tm[1])", "wallType = INSIDE_TYPE || /^TYPE/i.test(tm[1])")],
  ['THEN legs are dropped', s => s.replace('const pieces = rest.slice((onOut || offRun)[0].length).split(/\\s+THEN\\s+/i);', 'const pieces = rest.slice((onOut || offRun)[0].length).split(/\\s+THEN\\s+/i).slice(0, 1);')],
  ['the writer reads AT to the middle', s => s.replace('x.at = dot2({ x: x.hit.face.x - f.from.x, z: x.hit.face.z - f.from.z }, f.u) - (tw / 2) / x.hit.s;', 'x.at = dot2({ x: x.hit.face.x - f.from.x, z: x.hit.face.z - f.from.z }, f.u);')],
  ['a run\'s first wall is taken before the run reaches it', s => s.replace('if (j == null || j === i || used.has(j)) break;', 'if (j == null || j === i || used.has(j)) break; used.add(i);')],
  ['no wall starts off the end of another', s => s.replace('if (along < -pr.t - 0.1 || along > len + pr.t + 0.1) return;', 'if (along < -0.1 || along > len + 0.1) return;')],
  ['a wall a hair off square is written off square', s => s.replace('Math.abs(deg - near) < SNAP_DEG ?', 'false ?')],
  ['runs are not joined at corners', s => s.replace('if (nodes[ni].segs.length === 2 && at.length === 1) return at[0];', '')],
  ['a ring of walls passes', s => s.replace("if (cur && seen.has(cur) && cur === w) errors.push", "if (false) errors.push")],
  ['an outside wall is taken by its ends one at a time', s => s.replace('if (a == null || b == null) return;', 'if (a == null && b == null) return;')],
  ['north is +z on the walk', s => s.replace('z: Math.round((from.z - Math.sin(rad) * row.ft) * 1e6) / 1e6,', 'z: Math.round((from.z + Math.sin(rad) * row.ft) * 1e6) / 1e6,')],
  ['a turn is from east every time', s => s.replace('      heading = deg;\n      const rad', '      const rad')],
  ['an open outline passes', s => s.replace('if (walk.gapFt > 1 / 12) {', 'if (walk.gapFt > 100) {')],
  ['a crossing outline passes', s => s.replace("} else if (crosses(walk.points)) {", '} else if (false) {')],
  ['lengths read with the calculator\'s minus', s => s.replace("const r = F().parseArchitecturalLength(String(text ?? '').trim());\n    return r.ok ? r.inches / 12 : null;", "const v = Number(String(text).replace(/'.*$/, ''));\n    return Number.isFinite(v) ? v : null;")],
  ['sizes read as feet', s => s.replace('const w = inchesOf(m[1]), h = inchesOf(m[2]);', 'const w = feetOf(m[1]) * 12, h = feetOf(m[2]) * 12;')],
  ['FOOTING swaps width and depth', s => s.replace('house.heights.footingWidthIn = size.w;\n          house.heights.footingDepthIn = size.h;', 'house.heights.footingWidthIn = size.h;\n          house.heights.footingDepthIn = size.w;')],
  ['SIDE OVERHANG is read as OVERHANG', s => s.replace("    { words: ['SIDE OVERHANG'], key: 'sideOverhangFt', unit: 'ft' },\n", '')],
  ['a wall number past the end is taken', s => s.replace("if (o.wall < 1 || o.wall > wallsAt(o.level)) { errors.push", "if (o.wall < 1) { errors.push")],
  ['an opening off the end of its wall is taken', s => s.replace('if (o.atFt - o.widthFt / 2 < -1e-6 || o.atFt + o.widthFt / 2 > len + 1e-6) {\n        errors.push({ line: o.line, text: \'\', why: `that ${what} runs off wall', 'if (false) {\n        errors.push({ line: o.line, text: \'\', why: `that ${what} runs off wall')],
  ['a 2ND FL line reads the main floor\'s walls', s => s.replace('const rowsAt = level => (level === UPPER_FL && uo ? uo.legs : house.outline);', 'const rowsAt = level => house.outline;')],
  ['the 2nd floor starts in, not out', s => s.replace('f.from.z + f.u.z * uo.atFt - f.n.z * uo.outFt', 'f.from.z + f.u.z * uo.atFt + f.n.z * uo.outFt')],
  ['a ring less another keeps the cells under it', s => s.replace('return ringInside(a, c) && !ringInside(b, c);', 'return ringInside(a, c);')],
  ['a door\'s style is dropped', s => s.replace("...(style && style !== 'single' ? { style } : {})", '')],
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
  ['the garage runs home the long way round the house', s => s.replace('.sort((a, b) => Math.abs(areaOf(a)) - Math.abs(areaOf(b)))[0];', '.sort((a, b) => Math.abs(areaOf(b)) - Math.abs(areaOf(a)))[0];')],
  ['an OVERHEAD door is written EXT', s => s.replace("k === 'overhead' ? 'OVERHEAD' : 'EXT'", "'EXT'")],
  ['the garage\'s walls are read as inside walls', s => s.replace('&& !onLegs(w) && !hugs(w) && !garageWall(w));', '&& !onLegs(w) && !hugs(w));')],
  ['the garage\'s PROJECT row is not kept', s => s.replace("...(Object.keys(gRow).length ? { sectionTable: { rows: { attachedGarage: gRow } } } : {}),", '')],
  ['a garage wall into the house goes unsaid', s => s.replace('if (into >= 0) return', 'if (false) return')],
  ['an inside wall\'s fixture is written facing the wrong side', s => s.replace('rec.facing = dirWord(-run.dz * side, run.dx * side);', 'rec.facing = dirWord(run.dz * side, -run.dx * side);')],
  ['a fixture\'s setting for another piece goes unsaid', s => s.replace('if (o[2] && !o[2].includes(kind))', 'if (false)')],
  ['a fixture on an inside wall needs no side', s => s.replace("if (!f.facing) { errors.push(", "if (false) { errors.push(")],
  ['the longer kind name is not read first', s => s.replace('.sort((a, b) => b[0].length - a[0].length);', ';')],
  ['an island\'s OFF is not written', s => s.replace("if (f.offFt != null) o.push(`OFF ${ftIn(f.offFt)}`);", '')],
  ['a deck stair\'s edge is not checked', s => s.replace("if (len == null) { errors.push({ line: s.line, text: '', why: `${d.name} has no edge", "if (false) { errors.push({ line: s.line, text: '', why: `${d.name} has no edge")],
  ['a stair may run off the end of its edge', s => s.replace('if (s.atFt - half < -1e-6 || s.atFt + half > len + 1e-6) {', 'if (false) {')],
  ['a deck\'s lines go to any deck', s => s.replace('return m ? { deck: m[1], edge: Number(m[2]), ok: m[1] === name } : null;', 'return m ? { deck: m[1], edge: Number(m[2]), ok: true } : null;')],
  ['every railing set is OPEN EDGES', s => s.replace('return reach >= len - 1 / 12;', 'return true;')],
  ['a stair gap is not left open', s => s.replace('.concat(stairSpans.get(i + 1) || []).sort((x, y) => x[0] - y[0]);', '.sort((x, y) => x[0] - y[0]);')],
  ['a railing at a corner is read by its ends', s => s.replace('const m = onEdge({ x: (r.start.x + r.end.x) / 2, z: (r.start.z + r.end.z) / 2 });', 'const m = onEdge(r.start);')],
  ['a deck\'s DROP is written though it is the default', s => s.replace('Math.abs(drop - DECK_DROP_IN) > 1 / 64) d.dropIn = drop;', 'true) d.dropIn = drop;')],
  ['FROM .. TO .. on many edges', s => s.replace("if (edges.length > 1) { say('FROM .. TO .. is along one edge -- name one'); return null; }", '')],
  ['a stair\'s IN goes out of the house', s => s.replace('return { x: f.from.x + f.u.x * st.atFt + f.n.x * st.inFt, z: f.from.z + f.u.z * st.atFt + f.n.z * st.inFt };', 'return { x: f.from.x + f.u.x * st.atFt - f.n.x * st.inFt, z: f.from.z + f.u.z * st.atFt - f.n.z * st.inFt };')],
  ['a stair is read off the farthest wall', s => s.replace('if (!best || inFt < best.inFt) best = { wall: i + 1, atFt: at, inFt };', 'if (!best || inFt > best.inFt) best = { wall: i + 1, atFt: at, inFt };')],
  ['L and U need no turn', s => s.replace("if (!shapeWord && /^[LU]$/.test(up.split(' ')[0]))", 'if (false)')],
  ['a stair\'s rail is never written', s => s.replace("if (st.rail && st.rail !== 'left') o.push(`RAIL ${st.rail.toUpperCase()}`);", '')],
  ['the garage is read starting where it comes home', s => s.replace('const starts = shared.map((sh, i) => !sh && shared[(i + n - 1) % n])', 'const starts = shared.map((sh, i) => sh && !shared[(i + n - 1) % n])')],
  ['a LOW ROOF is always a hip', s => s.replace("low.kind = w[1].toLowerCase();", "low.kind = 'hip';")],
  ['a LOW ROOF\'s walls\' height is dropped', s => s.replace('low.wallFt = v; rest', 'rest')],
  ['a LOW ROOF needs no 2ND FL OUTLINE', s => s.replace("if (!house.upper) errors.push({ line: o.line, text: '', why: 'a LOW ROOF", "if (false) errors.push({ line: o.line, text: '', why: 'a LOW ROOF")],
  ['a deck post is never kept', s => s.replace("else if (s.kind === 'post') d.posts.push({ ...s.post, line: s.line });", '')],
  ['a deck\'s TOP is never written', s => s.replace("if (d.top) out.push(`${nm}TOP ", "if (false) out.push(`${nm}TOP ")],
  ['a deck still drops only 12"', s => s.replace('if (!(v >= 0 && v <= 24)) { say(\'a deck drops', 'if (!(v >= 0 && v <= 12)) { say(\'a deck drops')],
  ['a LOW ROOF is never written', s => s.replace("(r.lowRoofs || []).forEach(o => out.push(`LOW ROOF", "[].forEach(o => out.push(`LOW ROOF")],
  ['a beam\'s IN goes out of the house', s => s.replace('const start = stairTopAt(legs, b);', 'const start = stairTopAt(legs, { ...b, inFt: -b.inFt });')],
  ['a beam\'s way is never checked against the house', s => s.replace("if (!ringInside(bw.points, mid)) errors.push({ line: b.line, text: '', why: `it runs outside", "if (false) errors.push({ line: b.line, text: '', why: `it runs outside")],
  ['a DROPPED beam reads FLUSH', s => s.replace("[/^(FLUSH|DROPPED)\\b/i, (o, x) => { o.mode = x[1].toLowerCase(); }],", "[/^(FLUSH|DROPPED)\\b/i, () => {}],")],
  ['a beam\'s posts are never written', s => s.replace("(b.posts || []).forEach(d => o.push(`POST AT ${ftIn(d)}`));", '')],
  ['the build\'s own beam rows are written as the text\'s', s => s.replace("beam.view !== 'floor' || beam.auto === true || beam.stairId", "beam.view !== 'floor' || beam.stairId")],
  ['a beam\'s IN is never written', s => s.replace('if (b.inFt > 1 / 96) o.push(`IN ${ftIn(b.inFt)}`);', '')],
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
