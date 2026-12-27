#!/usr/bin/env node
// MUTATION GATE for PLEASE WAIT in ROUGH 3D (tests/viewer-please-wait.spec.js).
//
// jb, 26 Dec 2026: "so they realize that it will be coming soon".
//
// Run: node proto/viewer-please-wait-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/viewer-please-wait.spec.js';

const MUTANTS = [
  { file: "viewer/viewer.js",
    name: "the house is built before the message is painted",
    find: "        await painted();\n        loadDrawing(e.data.drawing",
    with: "        loadDrawing(e.data.drawing",
    test: "from the drafter" },
  { file: "viewer/viewer.js",
    name: "it stays up over the house",
    find: "state.faces.length > 0;\n    waiting(false);",
    with: "state.faces.length > 0;",
    test: "from the drafter" },
  { file: "viewer/viewer.js",
    name: "it stays up after a failure",
    find: "    if (warn) waiting(false);",
    with: "",
    test: "an empty page asks" },
  { file: "viewer/index.html",
    name: "it waits for the scripts",
    find: "document.body.dataset.loading = '1';\n      </script>",
    with: "void 0;\n      </script>",
    test: "up before the page" },
  { file: "viewer/viewer.js",
    name: "a long wait says nothing more",
    find: "const LONG_WAIT_MS = 45000;",
    with: "const LONG_WAIT_MS = 4500000;",
    test: "a very long wait" },
];

const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4778' } });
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
