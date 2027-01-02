// GATES FOR ROOF DRAINS, SLOPE ARROWS AND THE PLAN HATCH (jb, 2 Jan 2027) -- node proto/roof-drains-mutants.js.
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');
const SPEC = 'tests/roof-drains.spec.js';

const MUTANTS = [
  { file: "roof-vents.js", name: "the save drops which one it is",
    find: "      out.kind = raw.kind;\n",
    with: "",
    test: "go down" },
  { file: "roof-vents.js", name: "a roof that never asked gets arrows",
    find: "drainsOn(roof, list).length ? 'drains' : 'off'",
    with: "'roof'",
    test: "the slope arrows" },
  { file: "roof-vents.js", name: "the slope arrow points uphill",
    find: "if (off > 0) d = {",
    with: "if (off < 0) d = {",
    test: "the slope arrows" },
  { file: "roof-vents.js", name: "the arrows run off the roof",
    find: "|| edgeGap(roof.points, at(far)) < 1)",
    with: "|| false)",
    test: "the slope arrows" },
  { file: "roof-vents.js", name: "the scupper hangs on the edge line",
    find: "r16(on.z + inward.z * deepIn / 24)",
    with: "r16(on.z)",
    test: "go down" },
  { file: "roof-vents.js", name: "the hatch is never drawn",
    find: "if (roof.planHatch !== true || !RP || !RT) return 0;",
    with: "return 0;",
    test: "the ROOF PLAN sheet" },
  { file: "model/34-roof-vents.js", name: "the parapet's own thickness is not read",
    find: "roofGableThickFt(roof, i) * 12 : 5.5",
    with: "5.5 : 5.5",
    test: "go down" },
  { file: "model/34-roof-vents.js", name: "a dragged scupper leaves the wall",
    find: "    rvReseat(md.vent);\n",
    with: "",
    test: "go down" },
  { file: "model/34-roof-vents.js", name: "a drain lands out on the lawn",
    find: "if (!roof) return { no:",
    with: "if (false) return { no:",
    test: "go down" },
  { file: "model/16-gestures-undo.js", name: "the parapet takes the scupper's click",
    find: "if (window.ModelRoofVents?.at(at)) return true;",
    with: "",
    test: "go down" },
  { file: "drawing-format.js", name: "the save drops the hatch",
    find: "? { planHatch: true } : {}",
    with: "? {} : {}",
    test: "own rows" },
  { file: "drawing-format.js", name: "the save drops the arrows",
    find: "? { slopeArrows: roof.slopeArrows } : {}",
    with: "? {} : {}",
    test: "own rows" },
  { file: "layout-plan.js", name: "the sheet prints no arrows or words",
    find: "font: `600 ${8 * scale * textSizeOf(env, 'other')}px 'Barlow Condensed', system-ui, sans-serif` };\n      const slopes",
    with: "font: null };\n      const slopes",
    test: "the ROOF PLAN sheet" },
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
