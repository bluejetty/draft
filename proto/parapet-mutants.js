// GATES FOR PARAPETS (jb, 2 Jan 2027) -- node proto/parapet-mutants.js.
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');
const SPEC = 'tests/parapet.spec.js';

const MUTANTS = [
  { file: "geometry-2d.js", name: "each parapet off its own edge, not level",
    find: "  const level = out.length ? Math.max(...out.map(p => p.high)) : 0;\n  return out.map(p => ({ ...p, top: level + p.heightFt }));",
    with: "  return out.map(p => ({ ...p, top: p.low + p.heightFt }));",
    test: "stand level" },
  { file: "geometry-2d.js", name: "square corners, no mitre",
    find: "const thick = pts.map((_, i) => (high[i] ? roofGableThickFt(roof, i) : 0));",
    with: "const thick = pts.map((_, i) => roofGableThickFt(roof, i));",
    test: "stand level" },
  { file: "geometry-2d.js", name: "the roof plan keeps the gable wall",
    find: "    if (pp) return { index,",
    with: "    if (false) return { index,",
    test: "MODEL" },
  { file: "drawing-format.js", name: "the save drops the height",
    find: "if (Number.isFinite(pp) && pp > 0) out.parapet",
    with: "if (false) out.parapet",
    test: "MODEL" },
  { file: "drawing-format.js", name: "the save drops the cap's colour",
    find: "? { capColor: roof.capColor.toLowerCase() } : {}",
    with: "? {} : {}",
    test: "MODEL" },
  { file: "cut-view.js", name: "the roof line runs through the parapet",
    find: "if (s.elev == null || behindParapet(s)) {",
    with: "if (s.elev == null) {",
    test: "the elevations" },
  { file: "cut-view.js", name: "the view has no room for it",
    find: "if (parapetTop != null && (roofTop === null || parapetTop > roofTop)) roofTop = parapetTop;",
    with: "",
    test: "the elevations" },
  { file: "cut-view.js", name: "the section does not cut it",
    find: "      if (hits.length < 2) return;\n      const lo = Math.max(uMin, Math.min(...hits))",
    with: "      return;\n      const lo = Math.max(uMin, Math.min(...hits))",
    test: "a section cuts" },
  { file: "viewer/house-mesh.js", name: "no parapet in 3D",
    find: "(G.roofParapets ? G.roofParapets(roof) : []).map(p => [p.index, p])",
    with: "[].map(p => [p.index, p])",
    test: "ROUGH 3D" },
  { file: "viewer/house-mesh.js", name: "the steel stops at the roof",
    find: "if (textured) { f.finish = w.id; f.tex = wear.tex; }\n      });\n      useLook(p.index",
    with: "\n      });\n      useLook(p.index",
    test: "ROUGH 3D" },
  { file: "model/15-panels.js", name: "the overhang stays",
    find: "if (overs.some((v, i) => hit[i] && v > 1e-9)) {",
    with: "if (false) {",
    test: "MODEL" },
  { file: "model/15-panels.js", name: "ALL EDGES does one",
    find: "(which == null || i === which)",
    with: "(i === (which ?? 0))",
    test: "MODEL" },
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
