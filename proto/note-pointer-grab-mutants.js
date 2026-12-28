#!/usr/bin/env node
// MUTATION GATE for GRABBING A NOTE'S POINTER END OR ITS WORDS
// (tests/model-html-note-edit.spec.js), jb, 27 Dec 2026.
// Run: node proto/note-pointer-grab-mutants.js
//      (refuses a dirty tree on the mutated files; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/model-html-note-edit.spec.js';
// The test names are spelled out on every row: the anchors harness reads
// this table on its own, with nothing declared above it.
const MUTANTS = [
  { file: "model/01-skin-view.js",
    name: "the end answers only right on it",
    find: "  const NOTE_TIP_GRAB_PX = 14;",
    with: "  const NOTE_TIP_GRAB_PX = 8;",
    test: "with SELECT" },
  { file: "model/09-draw-move-stretch.js",
    name: "MOVE carries the whole note from its end",
    find: "      if (pickedNotePartAt(at)) return;\n",
    with: "",
    test: "with MOVE" },
  { file: "model/13-suites-trim-follow.js",
    name: "SELECT does not ring the end under the hand",
    find: "        || (pickedNotePartAt(at) === 'tip' ? pickedPointerNote().anchor : null);",
    with: "        || null;",
    test: "with SELECT" },
  { file: "model/06-selection-pick.js",
    name: "no handle on the pointer's end",
    find: "if (type === 'note' && pickedPointerNote()) paintNoteTipHandle(",
    with: "if (false) paintNoteTipHandle(",
    test: "a picked note wears" },
  { file: "model/16-gestures-undo.js",
    name: "the end drags the words",
    find: "noteGrab.end === 'none' ? 'whole' : heldPart || 'text';",
    with: "noteGrab.end === 'none' ? 'whole' : 'text';",
    test: "with SELECT" },
];

const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line --trace off`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4561' } });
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
