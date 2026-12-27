#!/usr/bin/env node
// MUTATION GATE for a script that never arrived (tests/build-stamp-reload.spec.js).
//
// jb, 27 Dec 2026: "i refreshed Phase 1 and this popped up" -- "it happened
// other times too every now and then".
//
// Run: node proto/missing-script-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/build-stamp-reload.spec.js';
const MUTANTS = [
  { file: 'build-id.js', name: 'a missing script is not noticed',
    find: "    retryFresh(`${missing[missing.length - 1]} did not arrive`);\n",
    with: "",
    test: 'a script that never arrived' },
  { file: 'build-id.js', name: 'the listener waits for a bubble that never comes',
    find: "did not arrive`);\n  }, true);",
    with: "did not arrive`);\n  });",
    test: 'a script that never arrived' },
  { file: 'build-id.js', name: 'a site nobody stamped gets no retry',
    find: " || !desk;",
    with: ";",
    test: 'a site that was never stamped' },
  { file: 'error-report.js', name: 'the report does not name the file',
    find: "      if (missing.length) out.push(line('NOT LOADED', missing.join(', ')));\n",
    with: "",
    test: 'a script still missing' },
];

const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4519' } });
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
