#!/usr/bin/env node
// MUTATION GATE for THE OWNER'S LOGIN IN PLACE OF THE PAD CODES (jb, 27 Dec
// 2026: "i guess i don't need those passwords anymore now with the logins").
// Each row breaks one line, runs the one test that should notice, and
// restores the file from HEAD.
//
//   node proto/owner-login-mutants.js
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/owner-login.spec.js';

const MUTANTS = [
  { file: 'account.js',
    name: "everyone signed in is the owner",
    find: "if (r.data.admin) await askOwner(mine); else own(null);",
    with: "await askOwner(mine);",
    test: "anyone else signed in sees none of it" },
  { file: 'account.js',
    name: "the key stays behind after signing out",
    find: "    keep(null);\n    own(null);\n",
    with: "    keep(null);\n",
    test: "the owner sees ONLINE, BINDER and PROJECTS" },
  { file: 'bone-wallet.js',
    name: "the login shows nothing",
    find: "!!window.DraftAccount?.owner?.() || padHas",
    with: "padHas",
    test: "the owner sees ONLINE, BINDER and PROJECTS" },
  { file: 'suites/planner.js',
    name: "the suite planner does not look at the login",
    find: "if (mine && own && mine.email && own.email === mine.email) return true;",
    with: "",
    test: "the owner sees ONLINE, BINDER and PROJECTS" },
  { file: 'locked-copy.js',
    name: "the owner's key is not used",
    find: "    if (mine.length) return mine[0];\n",
    with: "",
    test: "a customer copy is sealed with the owner" },
  { file: 'locked-copy.js',
    name: "an old copy no longer opens with the pad",
    find: "[...ownerCodes(), ...padLines()]",
    with: "ownerCodes()",
    test: "a customer copy is sealed with the owner" },
  { file: 'viewer/viewer.js',
    name: "the lock button stays after signing out",
    find: "    window.addEventListener('draft-pad-changed', showLockSave);",
    with: "",
    test: "a customer copy is sealed with the owner" },
];

const run = name => {
  try {
    execSync(`npx playwright test ${SPEC} --workers=1 --reporter=line`
      + (name ? ` -g ${JSON.stringify(name)}` : ''),
      { cwd: ROOT, stdio: 'pipe',
        env: { ...process.env, DRAFT_TEST_PORT: '4507' } });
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
