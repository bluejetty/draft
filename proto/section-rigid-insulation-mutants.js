#!/usr/bin/env node
// MUTATION GATE for the rigid insulation's outer strip and FOUNDATION lines (jb, 28 Dec
// 2026). Each row breaks one line, runs the one test that should notice, and
// restores the file from HEAD.
//
//   node proto/section-rigid-insulation-mutants.js
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/section-rigid-insulation.spec.js';
const MUTANTS = [
  { name: 'the dotted line prints on the BASEMENT plan',
    file: 'layout-plan.js',
    find: `rigidGap: view === 'foundation' && !shell && !foundationGhost &&`,
    with: `rigidGap: view === 'foundation' && !shell &&`,
    test: 'the FOUNDATION sheet prints both dotted lines' },
  { name: 'the dotted line is heavy again',
    file: 'footing-outline.js',
    find: `const RIGID_GAP_WIDTH = 0.3;`,
    with: `const RIGID_GAP_WIDTH = 1.2;`,
    test: 'the FOUNDATION sheet prints both dotted lines' },
  { name: 'the open OBJ / PROP box forgets the held foam',
    file: 'model/15-panels.js',
    find: `if (rigid && rigid.held() && rigid.here()) {`,
    with: `if (false) {`,
    test: 'the open OBJ' },
  { file: 'footing-outline.js',
    name: "the plan leaves the strip without its dotted line",
    find: "const g = s > 0 ? s : r ? Number(r.gapFt) : 0;",
    with: "const g = r ? Number(r.gapFt) : 0;",
    test: 'the FOUNDATION plan dots the strip' },
  { file: 'cut-view.js',
    name: "a strip in the file is not read",
    find: "if (strip > 0) { out.stripFt = strip; out.gapFt = 0; }",
    with: "if (strip > 99) { out.stripFt = strip; out.gapFt = 0; }",
    test: 'crushed stone between' },
  { file: 'cut-view.js',
    name: "the strip is measured from the footing, not the wall",
    find: "const inLo = face.lo + r.stripFt, inHi",
    with: "const inLo = lo + r.stripFt, inHi",
    test: 'crushed stone between' },
  { file: 'cut-view.js',
    name: "a slab too narrow for two strips is boarded twice",
    find: "if (inHi - inLo > 0.05) runs = ",
    with: "if (true) runs = ",
    test: 'a section taken near an end wall' },
  { file: 'cut-view.js',
    name: "no stone",
    find: "stones.push(box(lo, hi, topE,",
    with: "stones.concat(box(lo, hi, topE,",
    test: 'crushed stone between' },
  { file: 'cut-view.js',
    name: "the bed is not 4 inches",
    find: "const RIGID_STONE_IN = 4;",
    with: "const RIGID_STONE_IN = 6;",
    test: 'crushed stone between' },
  { file: 'model/40-rigid-insulation.js',
    name: "the strip chip sets the gap",
    find: "if (to === 'strip') patch.stripFt = RIGID_GAP_FT;",
    with: "if (to === 'strip') patch.gapFt = RIGID_GAP_FT;",
    test: 'crushed stone between' },
  { file: 'model/40-rigid-insulation.js',
    name: "choosing the gap leaves the strip on",
    find: "else if (r.stripFt > 0) patch.stripFt = 0;",
    with: "",
    test: 'crushed stone between' },
  { file: 'model/40-rigid-insulation.js',
    name: "RIGID is faded on FOUNDATION",
    find: "const rigidIsHere = () => rigidIsSection() || rigidIsFoundation();",
    with: "const rigidIsHere = () => rigidIsSection();",
    test: 'RIGID works on the FOUNDATION plan' },
  { file: 'model/13-suites-trim-follow.js',
    name: "OBJ / PROP stays shut on FOUNDATION",
    find: "window.ModelRigid.held() && window.ModelRigid.here() && window.ModelProps",
    with: "window.ModelRigid.held() && activeCut() && window.ModelProps",
    test: 'RIGID works on the FOUNDATION plan' },
  { file: 'model/16-gestures-undo.js',
    name: "DELETE does nothing on FOUNDATION",
    find: "window.ModelRigid.held() && window.ModelRigid.here())",
    with: "window.ModelRigid.held() && activeCut())",
    test: 'RIGID works on the FOUNDATION plan' },
  { file: 'model/40-rigid-insulation.js',
    name: "a press on the plan keeps it held",
    find: "e.target === canvas && rigidIsFoundation()",
    with: "e.target === null && rigidIsFoundation()",
    test: 'RIGID works on the FOUNDATION plan' },
  { file: 'footing-outline.js',
    name: "the outside line stops short of the footing",
    find: "footingWidthIn: () => widthIn + reachFt * 24 })",
    with: "footingWidthIn: () => reachFt * 24 })",
    test: 'how far out the footing line goes' },
  { file: 'footing-outline.js',
    name: "a garage gets a wing",
    find: ".filter(r => String(r.wall.body || '').trim() !== 'garage')",
    with: "",
    test: 'how far out the footing line goes' },
  { file: 'footing-outline.js',
    name: "the wing is drawn indoors too",
    find: "return len >= EPS && !indoors(",
    with: "return len >= EPS || !indoors(",
    test: 'RIGID works on the FOUNDATION plan' },
  { file: 'layout-plan.js',
    name: "the sheet leaves the outside line off",
    find: "        ...window.DraftFootingOutline.rigidWingLines(",
    with: "        ...((a, b) => [])(",
    test: 'the FOUNDATION sheet prints both dotted lines' },
];
const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line --trace off`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4567' } });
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
