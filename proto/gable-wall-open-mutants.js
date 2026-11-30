#!/usr/bin/env node
// MUTATION GATE for GABLE WALL ON / OFF per gable edge
// (tests/gable-wall-open.spec.js, and the SHED ROOF's open sides in
// tests/shed-roof.spec.js).
//
// jb, 30 Nov 2026: "can we make the standalone roofs not have the autogables
// for SHED roof"; "yes on and off for those".
//
// Run: node proto/gable-wall-open-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/gable-wall-open.spec.js tests/shed-roof.spec.js';
const MUTANTS = [
  { file: 'geometry-2d.js', name: 'the switch never read',
    find: "  return Array.isArray(list) && list.length === n && list[i] === true;",
    with: "  return false;",
    test: 'loses its gable infill' },
  { file: 'geometry-2d.js', name: 'a list that no longer fits still opens walls',
    find: "  return Array.isArray(list) && list.length === n && list[i] === true;",
    with: "  return Array.isArray(list) && list[i] === true;",
    test: 'file keeps the switch' },
  { file: 'drawing-format.js', name: 'the file drops the switch',
    find: "          return open && open.some(Boolean) ? { edgeOpen: open } : {};",
    with: "          return {};",
    test: 'file keeps the switch' },
  { file: 'viewer/house-mesh.js', name: '3D builds the gable wall anyway',
    find: "      if (G.roofGableOpen && G.roofGableOpen(roof, i)) continue;",
    with: "",
    test: '3D: no gable wall slab' },
  { file: 'cut-view.js', name: 'the elevation infill ignores the switch',
    find: "        pts.forEach((a, i) => {\n          if (!gableWallOf(roof, i)) return;\n          const b = pts[(i + 1) % pts.length];\n          const ex = b.x - a.x, ez = b.z - a.z;",
    with: "        pts.forEach((a, i) => {\n          if (edgeKindOf(roof, i) !== 'gable') return;\n          const b = pts[(i + 1) % pts.length];\n          const ex = b.x - a.x, ez = b.z - a.z;",
    test: 'loses its gable infill' },
  { file: 'model/15-panels.js', name: 'OFF never stored',
    find: "    list[index] = !!open;",
    with: "    list[index] = false;",
    test: 'GABLE WALL OFF opens' },
  { file: 'model/15-panels.js', name: 'a gable re-made from an eave stays open',
    find: "            setRoofGableOpen(roof, index, false);   // a new gable starts with its wall",
    with: "",
    test: 'EAVE and back to GABLE' },
  { file: 'model/01-skin-view.js', name: 'an open gable not drawn dashed / not counted',
    find: "        if (ctx.canvas === canvas) canvas.dataset.gableWallsOpen = String(bands.filter(b => b.open).length);",
    with: "",
    test: 'GABLE WALL OFF opens' },
  { file: 'model/08-structure-roof.js', name: 'a SHED ROOF keeps its automatic side gables',
    find: "      ...(read.some(e => e.rake) ? { edgeOpen: read.map(e => !!e.rake) } : {}),",
    with: "",
    test: 'three steps' },
];
const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4506' } });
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
