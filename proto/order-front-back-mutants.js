#!/usr/bin/env node
// MUTATION GATE for ORDER's front and back past its own kind
// (tests/order-front-back.spec.js).
//
// jb, 27 Dec 2026: a line across a foundation wall "is hiding behind, can i
// have somewhere to 'object to top'". Six seams: the front band never painted,
// UNDO that forgets it, NORMAL offered on a wall, a save that drops it, and a
// sheet that leaves the front shapes off or strokes every line in one slot.
//
// Run: node proto/order-front-back-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/order-front-back.spec.js';

const MUTANTS = [
  { file: 'model/03-plan-paint.js', name: 'MODEL never paints the front band',
    find: "        paintShapes('top'); paintLines('top');\n",
    with: "",
    test: 'TO FRONT brings a line out from behind the wall it crosses, NORMAL puts it back, UNDO steps through' },
  { file: 'model/16-gestures-undo.js', name: 'UNDO forgets the band',
    find: "      (step.bands || []).forEach(({ item, before }) => setDrawOrder(item, before));\n",
    with: "",
    test: 'TO FRONT brings a line out from behind the wall it crosses, NORMAL puts it back, UNDO steps through' },
  { file: 'model/09-draw-move-stretch.js', name: 'a wall offers NORMAL',
    find: "    if (normal) normal.hidden = !selection.some(entry => BAND_TYPES.includes(entry.type));\n",
    with: "",
    test: 'a wall still goes only among the walls: the strip says so, and NORMAL is not offered' },
  { file: 'drawing-format.js', name: 'a line loses its band on the way through a save',
    find: "        ...drawOrderField(line),\n",
    with: "",
    test: 'the front and the back are kept with the drawing, and an unknown one is dropped' },
  { file: 'plan-composition.js', name: 'a sheet never paints the front shapes',
    find: "    paintShapeBand('top');\n",
    with: "",
    test: 'a sheet paints the same order: back under the floors, front over the walls and under the dimensions' },
  { file: 'plan-composition.js', name: 'a sheet strokes every line in the usual slot',
    find: "    strokeLines(ctx, toS, inBand(lines, ''), env);\n",
    with: "    strokeLines(ctx, toS, lines, env);\n",
    test: 'a sheet paints the same order: back under the floors, front over the walls and under the dimensions' },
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
