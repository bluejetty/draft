// GATES FOR + ADD FLOORS (jb, 2 Jan 2027) -- node proto/add-floors-mutants.js.
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');
const SPEC = 'tests/add-floors.spec.js';

const MUTANTS = [
  { file: "floor-copy.js", name: "a copied window stays on the wall below",
    find: "    if (typeof value === 'string') return text.has(value) ? text.get(value) : value;",
    with: "    if (typeof value === 'string') return value;",
    test: "two floors copied up" },
  { file: "floor-copy.js", name: "the roof stays on the 2nd floor",
    find: "roof.sourceLevelId = topId;",
    with: "roof.sourceLevelId = fromId;",
    test: "two floors copied up" },
  { file: "floor-copy.js", name: "a well stays with the stair below",
    find: "      return map && map.has(value) ? map.get(value) : value;",
    with: "      return value;",
    test: "rooms, fixtures, stairs" },
  { file: "floor-copy.js", name: "an empty 2ND FL is stepped over",
    find: "const empties = copy ? all",
    with: "const empties = false ? all",
    test: "a bungalow goes up" },
  { file: "floor-copy.js", name: "the garage goes up with the house",
    find: "if (w && w.body && w.body !== 'house') skip.add",
    with: "if (false) skip.add",
    test: "a bungalow goes up" },
  { file: "floor-copy.js", name: "a front door on every floor",
    find: "item.type === 'door' && outside.has(String(item.wallId))",
    with: "false",
    test: "a bungalow goes up" },
  { file: "floor-copy.js", name: "inside doors are left behind too",
    find: "item.type === 'door' && outside.has(String(item.wallId))",
    with: "item.type === 'door'",
    test: "keeps its inside doors" },
  { file: "model/44-add-floors.js", name: "the garage's strings on the floors above",
    find: "      if (made.ground) {\n",
    with: "      if (false) {\n",
    test: "a bungalow goes up" },
  { file: "model/44-add-floors.js", name: "UNDO has nothing to step back to",
    find: "    } finally { versions.muted = false; }\n    markDirty();",
    with: "    } finally { versions.muted = false; }",
    test: "UNDO takes them all back" },
  { file: "model/44-add-floors.js", name: "LEAVE EMPTY stacks them at one height",
    find: "ask.elev + i * stepFt",
    with: "ask.elev",
    test: "LEAVE EMPTY" },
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
