#!/usr/bin/env node
// MUTATION GATE for SIGN, the raised 3D lettering on a wall (jb, 17 Dec
// 2026: "the 3D lettering... i should create those for ROUGH DRAFTER too").
// Each row breaks one line, runs the one test that should notice, and
// restores the file from HEAD.
//
//   node proto/signs-mutants.js
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/signs.spec.js';

const MUTANTS = [
  { file: 'signs.js',
    name: 'a letter\'s holes are filled in (the middle of an O solid)',
    find: "        shapes.get(parentOf[i]).holes.push(area(me.r) < 0 ? me.r : me.r.slice().reverse());\n",
    with: "",
    test: 'the record keeps only what differs' },
  { file: 'signs.js',
    name: 'the height typed is the font size, not the capitals\' height',
    find: "  const sizeFt = (sign, font) => valueOf(sign, 'heightIn') / 12 / capRatio(font);\n",
    with: "  const sizeFt = (sign, font) => valueOf(sign, 'heightIn') / 12;\n",
    test: 'ROUGH 3D stands the letters out' },
  { file: 'signs.js',
    name: 'the words read backwards from in front (mirrored)',
    find: "    const right = { x: out.z, z: -out.x };\n",
    with: "    const right = { x: -out.z, z: out.x };\n",
    test: 'ROUGH 3D stands the letters out' },
  { file: 'signs.js',
    name: 'OFF THE WALL is not kept: the letters\' backs sit on the face',
    find: "    const o = { x: face.x + out.x * off, z: face.z + out.z * off };\n",
    with: "    const o = { x: face.x, z: face.z };\n",
    test: 'ROUGH 3D stands the letters out' },
  { file: 'signs.js',
    name: 'a click on either side hangs it on the same face',
    find: "      best = { wall, dist, alongFt: Math.max(0, Math.min(fr.len, t)), side: across >= (fr.startOff + fr.endOff) / 2 ? 1 : -1 };\n",
    with: "      best = { wall, dist, alongFt: Math.max(0, Math.min(fr.len, t)), side: 1 };\n",
    test: 'SIGN: one click outside a wall' },
  { file: 'signs.js',
    name: 'a new sign\'s defaults are written into every record',
    find: "      if (Number.isFinite(v) && v !== DEFAULTS[key]) out[key] = clamp(v, LIMITS[key]);\n",
    with: "      if (Number.isFinite(v)) out[key] = clamp(v, LIMITS[key]);\n",
    test: 'the record keeps only what differs' },
  { file: 'viewer/house-mesh.js',
    name: 'BOTTOM ABOVE FLOOR is ignored: the letters stand on the floor',
    find: "      const foot = floorY + S.valueOf(sign, 'baseIn') / 12;\n",
    with: "      const foot = floorY;\n",
    test: 'ROUGH 3D stands the letters out' },
  { file: 'viewer/house-mesh.js',
    name: 'LETTER DEPTH is ignored: every letter 1" thick',
    find: "          slab(ring, holes, 0, depth, 'sign', colour, flat);\n",
    with: "          slab(ring, holes, 0, 1 / 12, 'sign', colour, flat);\n",
    test: 'ROUGH 3D stands the letters out' },
  { file: 'viewer/house-mesh.js',
    name: 'COLOUR is ignored in 3D',
    find: "      const colour = rgbOf(S.valueOf(sign, 'colour')) || [26, 26, 26];\n",
    with: "      const colour = [26, 26, 26];\n",
    test: 'ROUGH 3D stands the letters out' },
  { file: 'viewer/viewer.js',
    name: 'the viewer never builds again once the fonts are in',
    find: "        if (state.saved !== saved) return;\n        const again = window.DraftHouseMesh.build(saved);\n",
    with: "        return;\n        const again = window.DraftHouseMesh.build(saved);\n",
    test: 'ROUGH 3D stands the letters out' },
  { file: 'model/17-boot-save.js',
    // Re-aimed: the drawing is made from `...parsed`, so leaving the key out
    // here would still carry the file's raw list -- the defect that line
    // guards is a sign not CLEANED as it opens.
    name: 'a saved drawing\'s signs are not cleaned on opening (a broken one kept)',
    find: "        ? { signs: F.signs(parsed.signs, levelIds) } : {}),\n",
    with: "        ? { signs: parsed.signs } : {}),\n",
    test: 'a picked sign slides along its wall' },
  { file: 'model/36-signs.js',
    name: 'the words typed in OBJ / PROP are not kept',
    find: "      sgEdit(signs, s => { s.text = v; }, `SIGN reads \"${v}\".`);\n",
    with: "      sgEdit(signs, s => { }, `SIGN reads \"${v}\".`);\n",
    test: 'SIGN: one click outside a wall' },
  { file: 'model/36-signs.js',
    name: 'a dragged sign does not move along its wall',
    find: "    md.sign.alongFt = Math.round(Math.max(0, Math.min(fr ? fr.len : hit.alongFt, along)) * 192) / 192;\n",
    with: "",
    test: 'a picked sign slides along its wall' },
  { file: 'cut-view.js',
    name: 'a press on an elevation hangs it on the wall\'s other face',
    find: "      return { wall, alongFt: Math.max(0, Math.min(len, along)), side: f.side === 'left' ? 1 : -1,\n",
    with: "      return { wall, alongFt: Math.max(0, Math.min(len, along)), side: 1,\n",
    test: 'SIGN on an elevation' },
  { file: 'model/36-signs.js',
    name: 'a press on an elevation ignores how high it was',
    find: "    if (baseIn !== D.baseIn) sign.baseIn = Math.max(SGX().LIMITS.baseIn[0], Math.min(SGX().LIMITS.baseIn[1], baseIn));\n",
    with: "",
    test: 'SIGN on an elevation' },
  { file: 'cut-view.js',
    name: 'the elevation draws the signs turned away, not the ones facing it',
    find: "        if (!F || F.out.x * dir.x + F.out.z * dir.z < 0.05) return;   // turned away\n",
    with: "        if (!F || F.out.x * dir.x + F.out.z * dir.z > -0.05) return;   // turned away\n",
    test: 'SIGN on an elevation' },
  { file: 'model/13-suites-trim-follow.js',
    name: 'SIGN in hand on an elevation: a press places nothing',
    find: "    if (activeTool === 'sign') { window.ModelSigns?.placeOnElevation(raw, cut); return true; }\n",
    with: "",
    test: 'SIGN on an elevation' },
  { file: 'model/13-suites-trim-follow.js',
    name: 'a sign on an elevation cannot be picked',
    find: "    if (activeTool === RESTING_TOOL && !e.shiftKey && window.ModelSigns?.elevPress(e, raw, cut)) return true;\n",
    with: "",
    test: 'on an elevation a sign is picked' },
  { file: 'model/36-signs.js',
    name: 'dragged on an elevation, it does not go up or down',
    find: "    d.sign.baseIn = Math.max(L[0], Math.min(L[1], base));\n",
    with: "",
    test: 'on an elevation a sign is picked' },
  { file: 'model/36-signs.js',
    name: 'dragged on an elevation, it does not slide along its wall',
    find: "      d.sign.alongFt = Math.round(Math.max(0, Math.min(fr.len, along)) * 192) / 192;\n",
    with: "",
    test: 'on an elevation a sign is picked' },
  { file: 'model/36-signs.js',
    name: 'a drag on an elevation leaves nothing to UNDO',
    find: "    undoStack.push({ kind: 'props', edits: [{ item: d.sign, before: d.before }] });\n    markDirty();\n    sayOnStrip(`SIGN moved: its foot",
    with: "    markDirty();\n    sayOnStrip(`SIGN moved: its foot",
    test: 'on an elevation a sign is picked' },
  { file: 'model/16-gestures-undo.js',
    name: 'SIGN in hand: a click places nothing',
    find: "    if (activeTool === 'sign') { window.ModelSigns?.place(at); return; }",
    with: "",
    test: 'SIGN: one click outside a wall' },
];

const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --trace off --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4557' } });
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
