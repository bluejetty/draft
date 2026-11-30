#!/usr/bin/env node
// MUTATION GATE for a shelf's or rod's ends (jb, 30 Nov 2026): "like click
// on the edge than move it paralell like moving a wall", "the length will
// increase of decrease of both the rod and the shelf", and "i think i need
// snapnodes to work on the closer corners and the wall corners once i try
// to move it to line up". Each row breaks one line, runs the one test that
// should notice, and restores from HEAD.
//
//   node proto/built-in-ends-mutants.js
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/built-ins.spec.js';

const MUTANTS = [
  { file: 'model/16-gestures-undo.js',
    name: 'an end edge takes no press: the piece slides whole',
    find: "    const endGrip = builtInEndAt(at);\n",
    with: "    const endGrip = null;\n",
    test: 'drag an end edge' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'a dragged end runs into the side wall',
    find: "      if (dir > 0 && f1 > ed.fixed + 0.01 && want > f0) want = Math.min(want, Math.max(f0, ed.fixed));\n",
    with: "",
    test: 'drag an end edge' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'the rod stays behind when the shelf\'s end moves',
    find: "    ed.mates.forEach(m => put(m.item, m.fixed));\n",
    with: "",
    test: 'drag an end edge' },
  { file: 'model/11-floor-openings-fixtures.js',
    name: 'a slid shelf\'s corners catch nothing',
    find: "    if (!FG.isBuiltIn(md.fixture) || !snapLive()) return null;\n",
    with: "    return null;\n",
    test: 'catches a side wall' },
];

const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4583' } });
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
