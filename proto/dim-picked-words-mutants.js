#!/usr/bin/env node
// MUTATION GATE for A PICKED DIMENSION'S LOOK and SET TO's WORDS
// (tests/dim-set-to.spec.js), jb, 27 Dec 2026.
// Run: node proto/dim-picked-words-mutants.js
//      (refuses a dirty tree on the mutated files; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/dim-set-to.spec.js tests/dim-text-move.spec.js tests/elev-dim-text-size.spec.js tests/details-library.spec.js tests/dim-words.spec.js';
// The test names are spelled out on every row: the anchors harness reads
// this table on its own, with nothing declared above it.
const MUTANTS = [
  { file: "render-2d.js",
    name: "a picked dimension is drawn heavier",
    find: "    ctx.lineWidth = (arch ? ARCHICAD_DIM.lineWidth : 1) * k;\n    const baseAlpha",
    with: "    ctx.lineWidth = (options.selected ? 2 : arch ? ARCHICAD_DIM.lineWidth : 1) * k;\n    const baseAlpha",
    test: "a picked dimension is the same" },
  { file: "render-2d.js",
    name: "a picked dimension's slashes are heavier",
    find: "      ctx.lineWidth = ARCHICAD_DIM.tickWidth * k * tickK;",
    with: "      ctx.lineWidth = (options.selected ? 2.4 : ARCHICAD_DIM.tickWidth) * k * tickK;",
    test: "a picked dimension is the same" },
  { file: "model/15-panels.js",
    name: "SET TO refuses words after the length",
    find: "          const split = lengthThenWords(field.value);",
    with: "          const split = null;",
    test: "SET TO takes words" },
  { file: "model/15-panels.js",
    name: "the length typed before the words is ignored",
    find: "Math.abs(split.inches / 12 - ft) > 1 / 384",
    with: "false",
    test: "SET TO takes words" },
  { file: "model/15-panels.js",
    name: "the words land without the live figure",
    find: "setDimWords(dim, `<> ${split.words}`,",
    with: "setDimWords(dim, split.words,",
    test: "SET TO takes words" },
  { file: "model/15-panels.js",
    name: "ALL TOGETHER leaves the text alone",
    find: "keys: ['textSize', 'tickSize', 'lineLen'],",
    with: "keys: ['tickSize', 'lineLen'],",
    test: "TICKS and LINES step" },
  { file: "drawing-format.js",
    name: "the file drops the two sizes",
    find: "        ...dimensionParts(dimension),\n",
    with: "",
    test: "TICKS and LINES step" },
  { file: "cut-view.js",
    name: "a view dimension's lines ignore their length",
    find: "tickK = part('tickSize'), lineK = part('lineLen');",
    with: "tickK = part('tickSize'), lineK = 1;",
    test: "view dim: TICKS" },
  { file: "model/03-plan-paint.js",
    name: "a detail is lettered at 1/4 in whatever its card says",
    find: "dimOwnPif(levelId) || detailPif(levelId) || dimLayoutPif",
    with: "dimOwnPif(levelId) || dimLayoutPif",
    test: "a detail is lettered" },
  { file: "model/16-gestures-undo.js",
    name: "a click away throws the typed words out",
    find: "Only Esc leaves it.\n    box.addEventListener('blur', () => settle(true));",
    with: "Only Esc leaves it.\n    box.addEventListener('blur', () => settle(false));",
    test: "kept by a click away" },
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
