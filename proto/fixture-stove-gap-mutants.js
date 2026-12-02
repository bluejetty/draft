#!/usr/bin/env node
// MUTATION GATE for the half inch beside a stove (jb, 2 Dec 2026): "having
// a hard time connecting the stove at the 1/2" gap line so its same as the
// other side of stove". A piece's side slid up to a stove's catches on the
// stove's half-inch line, from as far as a corner would catch it. Each row
// breaks one line, runs the one test that should notice, and restores from
// HEAD.
//
//   node proto/fixture-stove-gap-mutants.js
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/fixture-stove-gap.spec.js';

const MUTANTS = [
  { file: 'fixture-geometry.js',
    name: 'a stove\'s neighbour goes tight to it again',
    find: "  const SIDE_GAP_KINDS = new Set(['stove']);\n",
    with: "  const SIDE_GAP_KINDS = new Set([]);\n",
    test: 'half-inch line' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'the stove gap catches only within an inch, so a side let go tight stays tight',
    find: "  const sideReachFor = gap => (gap > 0 ? Math.max(SIDE_SNAP_FT, reachFt('node')) : SIDE_SNAP_FT);\n",
    with: "  const sideReachFor = gap => SIDE_SNAP_FT;\n",
    test: 'half-inch line' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'a block slid by a stove goes tight to it',
    find: "            [o1 + gap + half, o0 - gap - half].forEach(t => {\n",
    with: "            [o1 + half, o0 - half].forEach(t => {\n",
    test: 'joined with Y' },
];

const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4557' } });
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
