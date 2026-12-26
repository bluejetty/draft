#!/usr/bin/env node
// MUTATION GATE for the interior row landing on the suites' walls
// (tests/auto-dims-suite-walls.spec.js).
//
// jb, 26 Dec 2026: "looks like the INTERIOR WALL line doesn't pick up the
// suites.. can we get it to find those walls too".
//
// Run: node proto/auto-dims-suite-walls-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/auto-dims-suite-walls.spec.js';

const MUTANTS = [
  { file: "auto-dims.js",
    name: "the suites' walls never reach the row",
    find: "[...walls, ...(suiteWalls || [])]",
    with: "[...walls]",
    test: "the row stops at each suite" },
  { file: "auto-dims.js",
    name: "a party wall prints as three pieces",
    find: "(gap <= PARTY_GAP_FT && span.suite !== party.suite)",
    with: "false",
    test: "the row stops at each suite" },
  { file: "auto-dims.js",
    name: "two walls of one suite an inch apart run together",
    find: " && span.suite !== party.suite)",
    with: ")",
    test: "walls of ONE suite" },
  { file: "hologram.js",
    name: "a blue hologram or a hidden suite is strung",
    find: "    const suites = shown(saved).filter(isSuite);\n    if (!suites.length) return [];",
    with: "    const suites = saved.holograms || [];\n    if (!suites.length) return [];",
    test: "the SUITES switch" },
  { file: "model/12-garage-storeys-stairs.js",
    name: "a suite on one floor is strung on every floor",
    find: "    .filter(wall => Number(wall.levelId) === Number(levelId) && (wall.view",
    with: "    .filter(wall => (wall.view",
    test: "the row stops at each suite" },
  { file: "model/12-garage-storeys-stairs.js",
    name: "a plan never strung gets strings from a suite",
    find: "[...on].filter(id => strung.has(id))",
    with: "[...on]",
    test: "a plan never strung" },
  { file: "model/12-garage-storeys-stairs.js",
    name: "only the floor it went to is laid again",
    find: "flatMap(e => [e.item, e.before])",
    with: "flatMap(e => [e.item])",
    test: "FLOOR up" },
  { file: "model/12-garage-storeys-stairs.js",
    name: "a second re-lay on one step brings back the strings from in between",
    find: "    const placed = (step.items || []).map(i => i.item), swept = (step.restored || []).flatMap(r => r.items);",
    with: "    const placed = [], swept = [];",
    test: "a suite off the shelf" },
  { file: "model/12-garage-storeys-stairs.js",
    name: "a re-lay makes a new list and the step before holds the old one",
    find: "    drawing.dimensions.length = 0;\n    kept.forEach(dim => drawing.dimensions.push(dim));",
    with: "    drawing.dimensions = kept;",
    test: "two moves of a wall" },
  { file: "model/08-structure-roof.js",
    name: "a suite put down leaves the row",
    find: "undoStack.push(foldSuiteRedim({ kind: 'add-item', list, item }));",
    with: "undoStack.push({ kind: 'add-item', list, item });",
    test: "takes the row with it" },
  { file: "model/08-structure-roof.js",
    name: "DELETE leaves its marks on the row",
    find: "entry.type === 'hologram' ? foldSuiteRedim(gone) : gone",
    with: "gone",
    test: "takes the row with it" },
  { file: "model/13-suites-trim-follow.js",
    name: "a suite in hand let go leaves the row",
    find: "undoStack.push(foldSuiteRedim({ kind: 'props', edits: [{ item: m.underlay, before: m.before },\n        ...(m.riders || []).map(r => ({ item: r.item, before: r.before }))] }));",
    with: "undoStack.push({ kind: 'props', edits: [{ item: m.underlay, before: m.before },\n        ...(m.riders || []).map(r => ({ item: r.item, before: r.before }))] });",
    test: "takes the row with it" },
  { file: "model/13-suites-trim-follow.js",
    name: "a suite off the shelf is strung where it was picked up",
    find: "        if (top?.item === m.underlay) foldSuiteRedim(top);",
    with: "",
    test: "a suite off the shelf" },
  { file: "model/13-suites-trim-follow.js",
    name: "Esc leaves the shelf suite's marks",
    find: "undoRedim(undoStack.pop());",
    with: "undoStack.pop();",
    test: "a suite off the shelf" },
  { file: "model/16-gestures-undo.js",
    name: "UNDO of a suite put down leaves its marks",
    find: "      undoRedim(step);   // the strings a suite re-laid (foldSuiteRedim)\n",
    with: "",
    test: "a suite off the shelf" },
  { file: "model/16-gestures-undo.js",
    name: "UNDO of a slide leaves the marks where it was",
    find: "    } else if (step.kind === 'props') {\n      undoRedim(step);\n",
    with: "    } else if (step.kind === 'props') {\n",
    test: "takes the row with it" },
  { file: "model/16-gestures-undo.js",
    name: "UNDO of a DELETE leaves the row without it",
    find: "    } else if (step.kind === 'remove-item') {\n      undoRedim(step);\n",
    with: "    } else if (step.kind === 'remove-item') {\n",
    test: "takes the row with it" },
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
