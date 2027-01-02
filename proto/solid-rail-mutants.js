// GATES FOR A SOLID WALL GUARD (jb, 2 Jan 2027) -- node proto/solid-rail-mutants.js.
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');
const SPEC = 'tests/solid-rail.spec.js';

const MUTANTS = [
  { file: "railings.js", name: "the save drops it",
    find: "if (raw.infill === 'glass' || raw.infill === 'solid') out.infill", with: "if (raw.infill === 'glass') out.infill",
    test: "a save keeps" },
  { file: "railings.js", name: "the save drops its finish",
    find: "if (solidFinishId(raw.solidFinish)) out", with: "if (false) out",
    test: "a save keeps" },
  { file: "railings.js", name: "a handrail is a wall",
    find: "r.infill === 'solid' && r.kind !== 'handrail'", with: "r.infill === 'solid'",
    test: "a save keeps" },
  { file: "railings.js", name: "square corners",
    find: "return dot > -0.8 ? -cross / (1 + dot) : 0;", with: "return 0;",
    test: "mitred" },
  { file: "railings.js", name: "the mitre turned the wrong way at a start",
    find: "return dot > -0.8 ? -cross / (1 + dot) : 0;", with: "return dot > -0.8 ? (end ? -1 : 1) * cross / (1 + dot) : 0;",
    test: "mitred" },
  { file: "railings.js", name: "mitred to a glass guard",
    find: "&& isSolid(w)\n", with: "\n",
    test: "mitred" },
  { file: "cut-view.js", name: "it stops at the deck's top",
    find: "if (deck) return near(p, deck.points, 0.5) ? geo().deckSpec(deck).thickFt : 0;", with: "if (deck) return 0;",
    test: "underside" },
  { file: "cut-view.js", name: "it steps down to a canopy beside it",
    find: "if (solid) return level.floorTop", with: "if (false) return level.floorTop",
    test: "underside" },
  { file: "cut-view.js", name: "the deck's edge shows through it",
    find: "deckPieces.slice().concat(solidBands)", with: "deckPieces.slice()",
    test: "underside" },
  { file: "cut-view.js", name: "no finish on the elevation",
    find: "const FP = finishes && window", with: "const FP = false && window",
    test: "underside" },
  { file: "cut-view.js", name: "the section misses it",
    find: "          if (profile.solid) {\n            const foot", with: "          if (false) {\n            const foot",
    test: "underside" },
  { file: "viewer/house-mesh.js", name: "plain in 3D",
    find: "if (textured) { out[from].finish = id;", with: "if (false) { out[from].finish = id;",
    test: "ROUGH 3D" },
  { file: "viewer/house-mesh.js", name: "a rail in place of the wall",
    find: "if (profile.solid && solidRing) {", with: "if (false) {",
    test: "ROUGH 3D" },
  { file: "model/25-railings.js", name: "the posts stay on the panel",
    find: "if (solid) { /* no posts, rails or balusters */ } else if", with: "if",
    test: "MODEL" },
  { file: "model/25-railings.js", name: "the finish is not stored",
    find: "if (select.value) setField(rails, 'solidFinish'", with: "if (false) setField(rails, 'solidFinish'",
    test: "MODEL" },
];

const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: process.env.DRAFT_TEST_PORT || '4502' } });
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
