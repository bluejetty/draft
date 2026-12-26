#!/usr/bin/env node
// MUTATION GATE for the viewport title dragged by itself
// (tests/viewport-title-move.spec.js).
//
// jb, 26 Dec 2026: "can we allow the user to click on the title and move it
// independant from the viewport".
//
// Run: node proto/viewport-title-move-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/viewport-title-move.spec.js';

const MUTANTS = [
  { file: "LAYOUT.html",
    name: "the moved title is not saved",
    find: "      if (moved) this.setState({ viewports: this.state.viewports, auto: false }, () => this._persistLayout());\n      return;\n    }\n    if (this._croppingViewport) {",
    with: "      return;\n    }\n    if (this._croppingViewport) {",
    test: "the title is dragged and the window stays" },
  { file: "drawing-format.js",
    name: "the file drops the title's place",
    find: "          ? { titleAt: { dx: viewport.titleAt.dx, dy: viewport.titleAt.dy } } : {}),",
    with: "          ? {} : {}),",
    test: "the title is dragged and the window stays" },
  { file: "LAYOUT.html",
    name: "each new drag starts from under the window",
    find: "from: ptIn, at: titleAtOf(titled) };",
    with: "from: ptIn, at: { dx: 0, dy: 0 } };",
    test: "the title is dragged and the window stays" },
  { file: "LAYOUT.html",
    name: "on the desk it is lettered in its old place",
    find: "      titleXOf(align, px) + titleAt.dx * zoom, px.y + px.h + (VIEWPORT_TITLE_GAP_IN + titleAt.dy) * zoom,\n",
    with: "      titleXOf(align, px), px.y + px.h + VIEWPORT_TITLE_GAP_IN * zoom,\n",
    test: "it is lettered where it was put" },
  { file: "LAYOUT.html",
    name: "on paper it is lettered in its old place",
    find: "titleXOf(align, px) + titleAt.dx * zoom, px.y + px.h + (VIEWPORT_TITLE_GAP_IN + titleAt.dy) * zoom);\n",
    with: "titleXOf(align, px), px.y + px.h + VIEWPORT_TITLE_GAP_IN * zoom);\n",
    test: "it is lettered where it was put" },
  { file: "LAYOUT.html",
    name: "CENTER leaves it where it was dragged",
    find: "const { titleAlign: _old, titleAt: _at, ...rest } = v;",
    with: "const { titleAlign: _old, ...rest } = v;",
    test: "the title goes with the window" },
  { file: "LAYOUT.html",
    name: "a right-click on the title is the paper's menu",
    find: "this._titleHitAt(ptIn) || this._viewportAt(ptIn);",
    with: "this._viewportAt(ptIn);",
    test: "the title goes with the window" },
  { file: "LAYOUT.html",
    name: "a title on the drawing cannot be taken hold of again",
    find: "      if (over && !viewport.titleAt) return false;",
    with: "      if (over) return false;",
    test: "a title set down on the drawing" },
  { file: "LAYOUT.html",
    name: "a double-click on the title asks EDIT IN MODEL",
    find: "      if (this._titleHitAt(pt)) { e.preventDefault(); return; }\n",
    with: "",
    test: "a title set down on the drawing" },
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
