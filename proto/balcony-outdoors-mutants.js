// GATES FOR A BALCONY IS OUTDOORS (jb, 2 Jan 2027) -- node proto/balcony-outdoors-mutants.js.
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');
const SPEC = 'tests/balcony-outdoors.spec.js';

const MUTANTS = [
  { file: "viewer/house-mesh.js", name: "a walled balcony is a room",
    find: "closed.filter(l => !openToTheSky(l, levelId))", with: "closed",
    test: "an open balcony" },
  { file: "viewer/house-mesh.js", name: "the ceiling runs out over the balcony",
    find: "pieces ? pieces.holes : [], sky)", with: "pieces ? pieces.holes : [])",
    test: "an open balcony" },
  { file: "viewer/house-mesh.js", name: "a roof over it changes nothing",
    find: "if (!Number.isFinite(eave) || eave > storey.floorTop + 1) rings.push", with: "if (false) rings.push",
    test: "the same walls" },
  { file: "viewer/house-mesh.js", name: "any bit of roof makes a room",
    find: "> areaOf(planRegion([loop.points], [])) / 2;", with: "> areaOf(planRegion([loop.points], [])) * 0.99;",
    test: "the same walls" },
  { file: "viewer/house-mesh.js", name: "full walls open to the sky are a balcony",
    find: "if (!low) return false;", with: "",
    test: "the same walls" },
  { file: "viewer/house-mesh.js", name: "no roof yet, no rooms",
    find: "if (!over.length) return false;", with: "",
    test: "knee-wall" },
  { file: "viewer/house-mesh.js", name: "no ceiling under a porch-side roof",
    find: "loopsOn(storey.id, 'plan').concat(roofRings)", with: "roofRings",
    test: "knee-wall" },
];

const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: process.env.DRAFT_TEST_PORT || '4501' } });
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
