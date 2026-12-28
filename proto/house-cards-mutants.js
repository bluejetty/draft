// THE HOUSE'S CARDS OVER ITS DETAILS LIBRARY, broken on purpose: each row must
// make tests/details-strip.spec.js fail. Run: node proto/house-cards-mutants.js
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');
const SPEC = 'tests/details-strip.spec.js';
const MUTANTS = [
  { file: "model/22-details-strip.js",
    name: "the cards are not kept with the waiting house",
    find: "panelOpen: detailsStripOpen, cards,",
    with: "panelOpen: detailsStripOpen,",
    test: "cards stay on the pane" },
  { file: "model/22-details-strip.js",
    name: "a card goes back to the house and no further",
    find: "    if (seat?.press) seat.press();",
    with: "    void seat;",
    test: "cards stay on the pane" },
  { file: "model/22-details-strip.js",
    name: "a card from a sheet lands on the sheet",
    find: "(waiting.returnTo === 'layout' && !seatId)",
    with: "(waiting.returnTo === 'layout')",
    test: "come from a sheet" },
  { file: "model/22-details-strip.js",
    name: "the kept pictures are never drawn",
    find: "    g.drawImage(card.image, 0, 0);",
    with: "    void g;",
    test: "cards stay on the pane" },
  { file: "model/22-details-strip.js",
    name: "the DETAILS LIBRARY card is not lit",
    find: "active: true, press: () => openDetailsBoard()",
    with: "active: false, press: () => openDetailsBoard()",
    test: "cards stay on the pane" },
  { file: "model/22-details-strip.js",
    name: "the DETAILS LIBRARY card opens nothing",
    find: "active: true, press: () => openDetailsBoard()",
    with: "active: true, press: () => {}",
    test: "cards stay on the pane" },
  { file: "model/05-props-shelves-rail.js",
    name: "a library opened from a house seats nothing",
    find: "? houseCards().map(card => ({ kind: 'house', card })) : [];",
    with: "? [] : [];",
    test: "cards stay on the pane" },
  { file: "model/21-details-library.js",
    name: "the snapshots are on neither the pane nor the board",
    find: "    if (trays) top.append(snapshotTrayKey());",
    with: "    void trays;",
    test: "snapshots waiting are on the board" },
  { file: "model/21-details-library.js",
    name: "the details list sits under the house cards",
    find: "if (typeof houseCards === 'function' && houseCards().length) {",
    with: "if (false) {",
    test: "cards stay on the pane" },
];

const FILES = [...new Set(MUTANTS.map(m => m.file))];

const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line --trace off`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4396' } });
    return 'passed';
  } catch { return 'failed'; }
};

// EVERY FILE THIS GATE MUTATES, checked BEFORE the baseline rather than after:
// the restore is `git checkout -- <file>`, so uncommitted work in a mutated
// file is destroyed the first time a mutant touches it.
const dirty = execSync(`git status --porcelain ${FILES.join(' ')}`,
  { cwd: ROOT }).toString().trim();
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
  // UNIQUE OR NOT AT ALL: an anchor that matches twice mutates the first
  // match, which may not be the call site the mutant is named for.
  if (before.split(m.find).length !== 2) {
    console.log(`  SKIPPED   ${m.name}  (anchor ${before.includes(m.find) ? 'matches more than once' : 'not found'} — re-aim \`find\`)`);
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
  if (result === 'failed') killed += 1;
  console.log(`  ${result === 'failed' ? 'KILLED  ' : 'SURVIVED'}  ${m.name}${note}`);
}

// READ AGAINST WHAT WAS DEFINED, never on its own.
console.log(`\n${killed}/${ran} killed, ${MUTANTS.length} defined`
  + (ambiguous ? `, ${ambiguous} AMBIGUOUS` : ''));
process.exit(killed === ran && ran === MUTANTS.length && !ambiguous ? 0 : 1);
