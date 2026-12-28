// DOES section-typed-length.spec.js CATCH A SECTION THAT TAKES THE WRONG
// LENGTH? The gate for R on a section or elevation (jb, 27 Dec 2026): each
// row breaks one piece of model/13 elevRun / elevTypedRun or its two callers.
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const MUTANTS = [
  { file: 'model/13-suites-trim-follow.js', spec: 'tests/section-typed-length.spec.js',
    name: 'the LENGTH box never opens on a view',
    find: "    if (onView) typable = true;\n",
    with: "",
    test: 'R opens the LENGTH box' },
  { file: 'model/13-suites-trim-follow.js', spec: 'tests/section-typed-length.spec.js',
    name: 'the typed line always runs across, whatever way the hand points',
    find: "e: run.from.e + de / len * feet };",
    with: "e: run.from.e };",
    test: 'the way the hand points' },
  { file: 'model/13-suites-trim-follow.js', spec: 'tests/section-typed-length.spec.js',
    name: 'a SHAPE edge is not a run on a view',
    find: ": activeTool === 'shape' ? elevShapePts[elevShapePts.length - 1] : null;\n    return from ? { from, to: elevCursor }",
    with: ": null;\n    return from ? { from, to: elevCursor }",
    test: 'a SHAPE edge on a section' },
  { file: 'model/14-promotion-tools.js', spec: 'tests/section-typed-length.spec.js',
    name: 'ENTER takes the number as inches turned to feet',
    find: "if (!elevTypedRun(parsed.inches / 12))",
    with: "if (!elevTypedRun(parsed.inches))",
    test: 'R opens the LENGTH box' },
];

const run = (spec, grep) => {
  try {
    execSync(`npx playwright test ${spec}`
      + (grep ? ` -g ${JSON.stringify(grep)}` : '') + ' --reporter=line',
      { cwd: ROOT, stdio: 'pipe' });
    return 'passed';
  } catch { return 'failed'; }
};

// EVERY FILE THIS GATE MUTATES. The restore is `git checkout -- <file>`, so a
// file left out of this guard has any uncommitted work in it silently
// destroyed the first time a mutant touches it.
const dirty = execSync('git status --porcelain model/13-suites-trim-follow.js model/14-promotion-tools.js',
  { cwd: ROOT }).toString().trim();
if (dirty) {
  console.error('REFUSING TO RUN: uncommitted changes; this restores from HEAD.\n' + dirty);
  process.exit(1);
}

// THE BASELINE FIRST. A spec that is already red kills every mutant and
// prints a perfect sheet over broken code.
for (const spec of ['tests/section-typed-length.spec.js']) {
  if (run(spec, null) !== 'passed') {
    console.error(`BASELINE RED: ${spec} fails on an unmutated tree; nothing below would mean anything.`);
    process.exit(1);
  }
}
console.log('baseline green\n');

let killed = 0, ran = 0, ambiguous = 0;
for (const m of MUTANTS) {
  const path = `${ROOT}/${m.file}`;
  const before = fs.readFileSync(path, 'utf8');
  const hits = before.split(m.find).length - 1;
  if (hits === 0) { console.log(`  SKIPPED (anchor not found): ${m.name}`); ambiguous += 1; continue; }
  if (hits > 1) { console.log(`  AMBIGUOUS (${hits} matches): ${m.name}`); ambiguous += 1; continue; }
  ran += 1;
  fs.writeFileSync(path, before.replace(m.find, m.with));
  let result = run(m.spec, m.test);
  let note = '';
  if (result === 'passed' && run(m.spec, null) === 'failed') {
    result = 'failed'; note = '  (caught by another check -- re-aim `test`)';
  }
  execSync(`git checkout -- ${m.file}`, { cwd: ROOT });
  if (result === 'failed') killed += 1;
  console.log(`  ${result === 'failed' ? 'KILLED  ' : 'SURVIVED'}  ${m.name}${note}`);
}
// READ AGAINST WHAT WAS DEFINED, never on its own: a SKIPPED mutant counts as
// AMBIGUOUS and fails the sheet.
console.log(`\n${killed}/${ran} killed, ${MUTANTS.length} defined`
  + (ambiguous ? `, ${ambiguous} AMBIGUOUS` : ''));
process.exit(killed === ran && ran === MUTANTS.length && !ambiguous ? 0 : 1);
