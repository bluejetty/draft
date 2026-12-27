#!/usr/bin/env node
// MUTATION GATE for the bones on the account (tests/account-bones.spec.js).
//
// jb, 26 Dec 2026: 7 free + 150, and a DXF at 15 leaves 0 + 142: "yes that
// looks right".
//
// Run: node proto/account-bones-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/account-bones.spec.js';

const MUTANTS = [
  { file: "bone-wallet.js",
    name: "the paid ones go first",
    find: "const taken = Math.min(free, n);",
    with: "const taken = Math.min(free, Math.max(0, n - paid));",
    test: "signed in: 10 free, spent" },
  { file: "bone-wallet.js",
    name: "signed in, the browser's own bones are spent",
    find: "    if (mine) return ofAccount(mine, now).balance >= count && window.DraftAccount.spend(count);\n",
    with: "",
    test: "signed in: 10 free, spent" },
  { file: "bone-wallet.js",
    name: "more can be spent than there are",
    find: "ofAccount(mine, now).balance >= count && ",
    with: "",
    test: "signed in: 10 free, spent" },
  { file: "account.js",
    name: "a counted spend stays in the queue",
    find: "filter(s => !counted.includes(s.ref))",
    with: "filter(() => true)",
    test: "no internet" },
  { file: "account.js",
    name: "a spend the server missed is forgotten",
    find: "pending: [...kept.pending, { ref, n, why }] })",
    with: "free: kept.free - n, pending: [] })",
    test: "no internet" },
  { file: "account.js",
    name: "it does not try again when the internet is back",
    find: "window.addEventListener('online', () => { if (held()) sync(); });",
    with: "",
    test: "no internet" },
  { file: "account.js",
    name: "signing out leaves the account behind",
    find: "if (!record()?.pending.length) write(null);",
    with: "",
    test: "signed in: 10 free, spent" },
  { file: "account.js",
    name: "an old server empties the wallet",
    find: "if (!bones || !Number.isFinite(bones.free) || !Number.isFinite(bones.paid)) return;",
    with: "bones = bones || { free: 0, paid: 0, cap: 10, since: 0, rev: 0 };",
    test: "a server from before" },
  { file: "account.js",
    name: "it calls the server with nobody signed in",
    find: "  if (held()) sync();\n  document",
    with: "  ask('GET', '/me');\n  document",
    test: "nobody signed in" },
  { file: "workers/accounts/worker.mjs",
    name: "every browser starts with 10 again",
    find: "purseOf(env, account.id, now), now) });",
    with: "{ free: 10, freeAt: now, paid: 0, rev: 99 }, now) });",
    test: "another computer" },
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
