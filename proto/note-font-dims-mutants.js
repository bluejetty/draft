#!/usr/bin/env node
// MUTATION GATE for the DIMS lettering on notes (tests/note-properties.spec.js).
//
// jb, 27 Dec 2026: "i'd like to change the text type to the thinner kind of
// text like the dims". Two seams: the face itself, and the save that keeps it.
//
// Run: node proto/note-font-dims-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/note-properties.spec.js';

const MUTANTS = [
  { file: 'render-2d.js', name: "DIMS is lettered in the HAND",
    find: "id: 'dims', name: 'DIMS', weight: 400, family: \"'Barlow', system-ui",
    with: "id: 'dims', name: 'DIMS', weight: 600, family: \"'Barlow Condensed', system-ui",
    test: "FONT: DIMS letters a note in the dimensions' own thin face, and a save keeps it" },
  { file: 'drawing-format.js', name: "a save drops a note's DIMS",
    find: "['hand', 'dims', 'plain', 'serif', 'mono'].includes(note?.font)",
    with: "['hand', 'plain', 'serif', 'mono'].includes(note?.font)",
    test: "FONT: DIMS letters a note in the dimensions' own thin face, and a save keeps it" },
];

const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4497' } });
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
