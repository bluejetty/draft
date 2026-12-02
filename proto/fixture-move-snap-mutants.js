#!/usr/bin/env node
// MUTATION GATE for moving a cabinet along its wall (Movie, 24 Oct): "i
// can't MOVE the cabinets sideways. and can you make the edges (not the 1/2"
// extra but the main edge of the cabinet) to snap to the SIDE of the other
// CABINET when its within 1 inch". MOVE slides a picked fixture as its
// SELECT drag does; its side catches a neighbour's inside an inch, by the
// pieces' own widths. Each row breaks one line, runs the one test that
// should notice, and restores from HEAD.
//
//   node proto/fixture-move-snap-mutants.js
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/fixture-move-snap.spec.js';

const MUTANTS = [
  { file: 'model/09-draw-move-stretch.js',
    name: 'MOVE carries a picked fixture as a selection again, and nothing moves',
    find: "      const held = piece && fixtureMoveBegin(piece, at);\n",
    with: "      const held = null;\n",
    test: 'MOVE slides' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'no side catches at all',
    find: "    if (!snapLive()) return target;\n",
    with: "    return target;\n",
    test: 'within an inch' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'the catch reaches four inches',
    find: "  const SIDE_SNAP_FT = 1 / 12;\n",
    with: "  const SIDE_SNAP_FT = 4 / 12;\n",
    test: 'within an inch' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'the side goes to the half inch off it, not to it',
    find: "      [[o1 + gap + half, o1 + gap], [o0 - gap - half, o0 - gap]].forEach(([t, edge]) => {\n",
    with: "      [[o1 + half + 1 / 24, o1], [o0 - half - 1 / 24, o0]].forEach(([t, edge]) => {\n",
    test: 'within an inch' },
  // THE HALF INCH BESIDE A STOVE (jb, 2 Dec 2026).
  { file: 'fixture-geometry.js',
    name: 'a stove\'s neighbour goes tight to it again',
    find: "  const SIDE_GAP_KINDS = new Set(['stove']);\n",
    with: "  const SIDE_GAP_KINDS = new Set([]);\n",
    test: 'half-inch line' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'the stove gap catches only within an inch, so the stove corner wins',
    find: "  const sideReachFor = gap => (gap > 0 ? Math.max(SIDE_SNAP_FT, reachFt('node')) : SIDE_SNAP_FT);\n",
    with: "  const sideReachFor = gap => SIDE_SNAP_FT;\n",
    test: 'half-inch line' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'a block slid by a stove goes tight to it',
    find: "            [o1 + gap + half, o0 - gap - half].forEach(t => {\n",
    with: "            [o1 + half, o0 - half].forEach(t => {\n",
    test: 'half-inch line' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'the SELECT drag takes no catch',
    find: "      const at = FG.slideClamp(caught, half, bounds, blocks);\n",
    with: "      const at = FG.slideClamp(md.was.offset + dAlong, half, bounds, blocks);\n",
    test: 'SELECT drag' },
  // THE ORANGE RING ON THE JOINT (Movie, 26 Oct, the one snap rule).
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'a fixture that caught shows no ring',
    find: "      md.lit = fixtureLit(md, caught);\n",
    with: "      md.lit = null;\n",
    test: 'orange ring on the joint' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'the ring stays lit after the catch lets go',
    find: "    if (md.joint == null || Math.abs(Number(md.fixture.offset) - caughtAt) > 1e-6) return null;\n",
    with: "    if (md.joint == null) return md.lit || null;\n",
    test: 'orange ring on the joint' },
  { file: 'model/10-tracking-garage.js',
    name: 'a MOVE drag of a fixture paints no ring',
    find: "        return dr?.kind === 'fixture' || dr?.kind === 'deckstair' || dr?.kind === 'windowwell' ? dr.md : dr?.kind === 'fixtures' ? dr : null;\n",
    with: "        return null;\n",
    test: 'orange ring on the joint' },
  // ...AND AN ASSEMBLY OF PIECES (Movie, 25 Oct: "ONE at a time unless the
  // user connects 2 with Y ASSEMBLY (2 or mor)").
  { file: 'model/09-draw-move-stretch.js',
    name: 'a Y assembly of pieces moves one piece at a time',
    find: "      const set = fixtureSetSlide(at);\n",
    with: "      const set = null;\n",
    test: 'two pieces joined' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'a kitchen preset\'s pieces all move together',
    find: "      && !(owner.members || []).some(m => m.type !== 'fixture')) {\n",
    with: "      ) {\n",
    test: 'kitchen preset' },
];

const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4556' } });
    return 'passed';
  } catch { return 'failed'; }
};

const FILES = [...new Set(MUTANTS.map(m => m.file))];
const dirty = execSync(`git status --porcelain ${FILES.join(' ')}`, { cwd: ROOT }).toString().trim();
if (dirty) {
  console.error('REFUSING TO RUN: uncommitted changes; this restores from HEAD.\n' + dirty);
  process.exit(1);
}
{
  const clean = run(null);
  if (clean !== 'passed') {
    console.log('REFUSING TO RUN: the spec is already failing before any mutant '
      + 'is applied.\nEvery mutant would read as KILLED and the sheet would be a '
      + 'lie. Fix the spec first.');
    process.exit(1);
  }
  console.log('baseline: the unmutated spec passes\n');
}
let killed = 0, ran = 0, ambiguous = 0;
for (const m of MUTANTS) {
  const path = `${ROOT}/${m.file}`;
  const before = fs.readFileSync(path, 'utf8');
  if (!before.includes(m.find)) {
    console.log(`  SKIPPED   ${m.name}  (anchor not found — re-aim \`find\`)`);
    ambiguous += 1;
    continue;
  }
  ran += 1;
  fs.writeFileSync(path, before.replace(m.find, m.with));
  let result = run(m.test);
  let note = '';
  if (result === 'passed' && run(null) === 'failed') {
    result = 'failed'; note = '  (caught by another check — re-aim `test`)';
  }
  execSync(`git checkout -- ${m.file}`, { cwd: ROOT });
  const caught = result === 'failed';
  if (caught) killed += 1;
  console.log(`  ${caught ? 'KILLED  ' : 'SURVIVED'}  ${m.name}${note}`);
}
console.log(`\n${killed}/${ran} killed, ${MUTANTS.length} defined`
  + (ambiguous ? `, ${ambiguous} AMBIGUOUS (anchor missing)` : ''));
process.exit(killed === MUTANTS.length ? 0 : 1);
