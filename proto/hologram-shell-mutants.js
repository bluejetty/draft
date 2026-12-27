#!/usr/bin/env node
// MUTATION GATE for SHELL, the third kind of hologram
// (tests/hologram-shell.spec.js).
//
// jb, 27 Dec 2026, the compiled plan of North Point: "maybe we should add a
// second type called SHELLS" -- the normal colours, on its own heights and
// its own foundation.
//
// Run: node proto/hologram-shell-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/hologram-shell.spec.js';
const MUTANTS = [
  { file: 'drawing-format.js', name: 'SHELL is forgotten by a save',
    find: "holo?.mode === 'suite' || holo?.mode === 'shell' ? { mode: holo.mode }",
    with: "holo?.mode === 'suite' ? { mode: holo.mode }",
    test: 'sticks through a save' },
  { file: 'hologram.js', name: 'a shell tinted on the plan',
    find: "list.filter(holo => !isSuite(holo) && !isShell(holo)).forEach(holo => {",
    with: "list.filter(holo => !isSuite(holo)).forEach(holo => {",
    test: 'normal colours, on the plan' },
  { file: 'hologram.js', name: 'a shell tinted in an elevation',
    find: "        if (isShell(holo)) {",
    with: "        if (false) {",
    test: 'normal colours, on the plan' },
  { file: 'hologram.js', name: 'a night roof turned blue',
    find: "'invert(1) hue-rotate(180deg)'",
    with: "'invert(1)'",
    test: 'normal colours, on the plan' },
  { file: 'viewer/house-mesh.js', name: 'the stock ground under a compiled plan',
    find: "wallless && Number.isFinite(holoFoot.shellGrade) ? holoFoot.shellGrade",
    with: "false ? holoFoot.shellGrade",
    test: 'in 3D' },
  { file: 'viewer/house-mesh.js', name: 'a suite file made a SHELL takes the host heights',
    find: "suite || (!shell && Boolean(",
    with: "suite || (Boolean(",
    test: 'in 3D' },
  { file: 'viewer/house-mesh.js', name: 'a shell tinted in 3D',
    find: "const tint = suite || shell ? null",
    with: "const tint = suite ? null",
    test: 'in 3D' },
  { file: 'model/13-suites-trim-follow.js', name: 'an old house beside new work comes in a SHELL',
    find: "\n      && !has(drawing?.walls, id => id >= 0);",
    with: ";",
    test: 'brought into a plan' },
  { file: 'suites/suite-plan.js', name: 'the planner does not see a SHELL',
    find: "(holo.mode === 'suite' || holo.mode === 'shell')",
    with: "holo.mode === 'suite'",
    test: 'SUITE PLANNER' },
];
const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4517' } });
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
