// GATES FOR SEVERAL LINES ON A SECTION, AND THE LINE KEY'S PANEL (jb, 28 Dec
// 2026) -- node proto/view-picks-mutants.js.
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');
const SPEC = 'tests/view-picks.spec.js';

const MUTANTS = [
  { file: "model/43-view-picks.js", name: "Shift+click on a picked one leaves it in",
    find: "elevSetPicks(picks.includes(hit) ? picks.filter(m => !unit.includes(m))",
    with: "elevSetPicks(false ? picks.filter(m => !unit.includes(m))",
    test: "Shift+click picks several" },
  { file: "model/43-view-picks.js", name: "a joined lot is dragged one piece at a time",
    find: "    if (pack.length < 2) return false;",
    with: "    if (pack.length < 99) return false;",
    test: "Shift+click picks several" },
  { file: "model/43-view-picks.js", name: "the box takes what it touches both ways",
    find: "    const crossing = box.x1 < box.x0;",
    with: "    const crossing = true;",
    test: "a drag from empty view" },
  { file: "model/16-gestures-undo.js", name: "the empty drag pans over the box",
    find: "      if (elevBoxStart(e)) {",
    with: "      if (false) {",
    test: "a drag from empty view" },
  { file: "model/14-promotion-tools.js", name: "Y armed joins the hidden plan instead",
    find: "    if (activeCut()) elevJoin();\n    else if (n) {",
    with: "    if (n) {",
    test: "Y first" },
  { file: "model/43-view-picks.js", name: "the copy lands in the old assembly",
    find: "        m.group = names.get(raw.group);",
    with: "        m.group = raw.group;",
    test: "Ctrl+C and Ctrl+V" },
  { file: "model/43-view-picks.js", name: "the copy lies exactly on what it came from",
    find: "      du = step; de = -step;",
    with: "      du = 0; de = 0;",
    test: "Ctrl+C and Ctrl+V" },
  { file: "model/03-plan-paint.js", name: "no PASTE button on a view",
    find: "!(activeCut() ? (typeof elevClip === 'object' ? elevClip.marks : []) : held).length",
    with: "!!activeCut() || !held.length",
    test: "Ctrl+C and Ctrl+V" },
  { file: "model/43-view-picks.js", name: "DELETE takes one of the lot",
    find: "    if (picks.length < 2) return false;\n    const list",
    with: "    if (picks.length < 99) return false;\n    const list",
    test: "several lines share" },
  { file: "drawing-format.js", name: "the file forgets what was joined",
    find: "return { id, cut, ...joined(m), kind: 'line',",
    with: "return { id, cut, kind: 'line',",
    test: "still joined in the saved file" },
  { file: "model/15-panels.js", name: "LINE up shows nothing to set",
    find: "    if (tool === 'line') { showLineToolProps(); return; }\n",
    with: "",
    test: "LINE up shows the next line" },
  { file: "model/15-panels.js", name: "A up shows nothing to set",
    find: "    if (tool === 'shape' && nextShapeHasLook()) { showShapeToolProps(); return; }\n",
    with: "",
    test: "A up shows the next shape" },
  { file: "model/15-panels.js", name: "a TRAY offers the shape look it never wears",
    find: "typeof floorChoice === 'undefined' || !['tray', 'vault', 'hole', 'flooring'].includes(floorChoice)",
    with: "true",
    test: "TRAY is no plain shape" },
  { file: "model/15-panels.js", name: "the next line's chips write an UNDO step",
    find: "        setLineDefaults(patch);\n      },\n      note:",
    with: "        writeLineStyle([next], patch);\n      },\n      note:",
    test: "LINE up shows the next line" },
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
