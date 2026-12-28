#!/usr/bin/env node
// MUTATION GATE for the DIAGONAL HATCH (tests/diagonal-hatch.spec.js), jb,
// 27 Dec 2026. Run: node proto/diagonal-hatch-mutants.js
//      (refuses a dirty tree on the mutated files; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/diagonal-hatch.spec.js';
// The test names are spelled out on every row: the anchors harness reads
// this table on its own, with nothing declared above it.
const MUTANTS = [
  { file: "render-2d.js",
    name: "DIAGONAL draws nothing in a shape",
    find: "      if (hatch && hatch.lines) { lineScreen(ctx, toS, flatPoints, ink, shape.hatchScale); trace(); }\n",
    with: "",
    test: "DIAGONAL is picked" },
  { file: "render-2d.js",
    name: "the spacing is measured along the edge, not square across",
    find: "    const step = gap * Math.SQRT2;",
    with: "    const step = gap;",
    test: "the lines run at 45" },
  { file: "render-2d.js",
    name: "the lines run the full width of the shape, over a notch",
    find: "      for (let k = 0; k + 1 < cuts.length; k += 2) {",
    with: "      cuts.splice(1, cuts.length - 2);\n      for (let k = 0; k + 1 < cuts.length; k += 2) {",
    test: "the lines run at 45" },
  { file: "drawing-format.js",
    name: "the file drops the DIAGONAL hatch",
    find: "    'diagonal']);",
    with: "    ]);",
    test: "DIAGONAL is picked" },
  { file: "model/15-panels.js",
    name: "DIAGONAL still shows HATCH SCALE",
    find: "items.every(it => it.hatch === 'diagonal')",
    with: "false",
    test: "DIAGONAL is picked" },
  { file: "model/15-panels.js",
    name: "the spacing typed is not the spacing written",
    find: "        const scale = v / R.hatchSpacingIn(1);",
    with: "        const scale = 1;",
    test: "DIAGONAL is picked" },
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
