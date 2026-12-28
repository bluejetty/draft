#!/usr/bin/env node
// MUTATION GATE for leaving a details library for the house's sheets
// (tests/details-strip.spec.js).
//
// jb, 27 Dec 2026: "when i went to the construction layout the model pages
// aren't here how come?" -- "how do i go back to the model area?". Three
// seams: the page opened on the library, the page never opened, and the
// BACK TO HOUSE button that scrolls away.
//
// Run: node proto/details-to-sheets-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/details-strip.spec.js';

const MUTANTS = [
  { file: "model/17-boot-save.js", name: "CONSTRUCTION LAYOUT opens the library's own sheet",
    find: "    if (drawing?.standalone === 'details' && houseWaiting) { backToHouse(href); return; }\n",
    with: "",
    test: "CONSTRUCTION LAYOUT from inside the library opens the house's sheets, the detail just drawn on offer" },
  { file: "model/22-details-strip.js", name: "the house comes back but the page is not opened",
    find: "    if (goTo || waiting.returnTo === 'layout') {\n",
    with: "    if (waiting.returnTo === 'layout') {\n",
    test: "CONSTRUCTION LAYOUT from inside the library opens the house's sheets, the detail just drawn on offer" },
  { file: "model.css", name: "the button scrolls away",
    find: "position:sticky; top:0; z-index:3; background: var(--surface-page); }",
    with: "}",
    test: "BACK TO HOUSE stays on screen with the pane scrolled to the detail's card" },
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
