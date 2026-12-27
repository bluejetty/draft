#!/usr/bin/env node
// MUTATION GATE for the ICF top plate, one or two (tests/icf-top-plate.spec.js).
//
// jb, 27 Dec 2026: "i should make it so its all drawn how it is with the 3"
// rather than 1.5"".
//
// Run: node proto/icf-top-plate-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/icf-top-plate.spec.js';
const MUTANTS = [
  { file: "level-assembly.js", name: "DOUBLE is dropped by the normaliser",
    find: "...(Number(raw.topPlates) === 2 ? { topPlates: 2 } : {}),",
    with: "",
    test: "DOUBLE puts the wall up" },
  { file: "PROJECT.html", name: "the second plate is counted as block",
    find: "assembly(levelId).sheathingIn - secondPlateIn(levelId);",
    with: "assembly(levelId).sheathingIn;",
    test: "DOUBLE puts the wall up" },
  { file: "PROJECT.html", name: "the choice never moves the wall",
    find: "            return setIcfIn(level.id, heightIn);",
    with: "            return true;",
    test: "DOUBLE puts the wall up" },
  { file: "PROJECT.html", name: "it is asked on every ICF storey",
    find: "            || (drawnFloorLevels().at(-1)?.id !== level.id && !secondPlateIn(level.id)),",
    with: ",",
    test: "it is asked on the storey" },
  { file: "cut-view.js", name: "a storey under another gets a plate",
    find: "Number(d.wall.levelId) > Number(c.wall.levelId)",
    with: "false",
    test: "a section draws one plate" },
  { file: "cut-view.js", name: "studs get the plate too",
    find: "!c.garage && /^icf/.test(c.wall.wallType || '') && env.topPlates && !storeyOn",
    with: "!c.garage && env.topPlates && !storeyOn",
    test: "a section draws one plate" },
  { file: "cut-view.js", name: "only ever one drawn on a section",
    find: "for (let n = 0; n < count; n += 1) {",
    with: "for (let n = 0; n < 1; n += 1) {",
    test: "a section draws one plate" },
  { file: "cut-view.js", name: "a wall typed taller is cut at the storey",
    find: "          if (overFt) own = { ...own, wallTop: typedTop };\n",
    with: "",
    test: "a wall typed taller" },
  { file: "cut-view.js", name: "the typed wall never wears the second plate",
    find: "< 1 / 16 ? 2 : storeyPlates;",
    with: "< 1 / 16 ? 1 : storeyPlates;",
    test: "a wall typed taller" },
  { file: "project-page.js", name: "only ever one on the PROJECT section",
    find: "n <= LAP.topPlatesOf(level); n += 1",
    with: "n <= 1; n += 1",
    test: "the PROJECT section" },
  { file: "wall-section.js", name: "the sheet section is not told",
    find: " topPlates: asm.topPlates,",
    with: "",
    test: "the PROJECT section" },
];
const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4518' } });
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
