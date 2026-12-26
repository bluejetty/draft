#!/usr/bin/env node
// MUTATION GATE for SUITES: FULL / WALLS / OFF and BG: ON / OFF by the shelves
// (tests/seen-switches.spec.js).
//
// jb, 26 Dec 2026: "turn off a bunch of uneccesary hologram parts that i can
// turn back on when i want them back", and "something there to turn off all the
// BG layers".
//
// Run: node proto/seen-switches-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/seen-switches.spec.js';

const MUTANTS = [
  { file: 'hologram.js', name: 'WALLS leaves everything in',
    find: "        const layersOff = env.suites === 'walls' ? new Set([...(worn || []), ...WALLS_ALONE]) : worn;\n",
    with: "        const layersOff = worn;\n",
    test: 'SUITES: FULL' },
  { file: 'hologram.js', name: 'OFF still draws them',
    find: "env.suites === 'off' ? drawn(saved).filter(holo => !isSuite(holo)) : drawn(saved)",
    with: "drawn(saved)",
    test: 'SUITES: FULL' },
  { file: 'model/05-props-shelves-rail.js', name: 'it is forgotten',
    find: "    keepLight('suitesSeen', to);\n",
    with: "",
    test: 'SUITES: FULL' },
  { file: 'model/02-holograms-tags.js', name: 'the elevation marks lose the suites',
    find: "  const hologramWallsPlaced = () => (H() ? holograms().filter(holo => !holo.hidden)",
    with: "  const hologramWallsPlaced = () => (H() ? holograms().filter(holo => !holoOut(holo))",
    test: 'SUITES: FULL' },
  { file: 'model/02-holograms-tags.js', name: 'one that is off is still picked',
    find: "holo => (holoOut(holo) ? [] : hologramWallsOn(holo, activeLevelId()));",
    with: "holo => hologramWallsOn(holo, activeLevelId());",
    test: 'not picked or snapped' },
  { file: 'model/02-holograms-tags.js', name: 'one in hand is not seen',
    find: "    return held && suitesSeen === 'off' ? 'full' : suitesSeen;\n",
    with: "    return suitesSeen;\n",
    test: 'not picked or snapped' },
  { file: 'model/01-skin-view.js', name: 'BG: OFF draws them all the same',
    find: "    return bgAllOff ? [] : bgLit();\n",
    with: "    return bgLit();\n",
    test: 'BG: OFF takes' },
  { file: 'model/05-props-shelves-rail.js', name: 'a BG pressed on a card while all are off is put out',
    find: "          if (bgAllOff) { bgAllOff = false; bgLayers.add(spec.seatId); }\n          else if",
    with: "          bgAllOff = false;\n          if",
    test: 'BG: OFF takes' },
  { file: 'model/05-props-shelves-rail.js', name: 'the buttons are up with nothing to switch',
    find: "    a.hidden = !suites;\n",
    with: "    a.hidden = false;\n",
    test: 'up only where' },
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
