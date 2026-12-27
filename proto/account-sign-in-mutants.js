#!/usr/bin/env node
// MUTATION GATE for SIGN IN by emailed link (tests/account-sign-in.spec.js).
//
// jb, 26 Dec 2026: "yes email linked (no password)".
//
// Run: node proto/account-sign-in-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/account-sign-in.spec.js';

const MUTANTS = [
  { file: "ACCOUNT.html",
    name: "opening the page uses the link up",
    find: "        show('link');\n        return true;",
    with: "        show('link');\n        setTimeout(() => document.querySelector('[data-enter]').click(), 0);\n        return true;",
    test: "type an email, press the link" },
  { file: "ACCOUNT.html",
    name: "the token stays in the address bar",
    find: "        history.replaceState(null, '', location.pathname + location.search);\n",
    with: "",
    test: "type an email, press the link" },
  { file: "ACCOUNT.html",
    name: "a dead link leaves the drafter on it",
    find: "        if (r.dead) show('ask');\n",
    with: "",
    test: "a link used once is dead" },
  { file: "workers/accounts/worker.mjs",
    name: "a link works twice",
    find: " AND used_at IS NULL",
    with: "",
    test: "a link used once is dead" },
  { file: "account.js",
    name: "an unreachable server signs you out",
    find: "    return { email: mine.email, unsure: r.status !== 200, ...(r.data.admin ? { admin: true } : {}) };",
    with: "    if (r.status !== 200) keep(null);\n    return { email: r.status === 200 ? mine.email : null, unsure: r.status !== 200 };",
    test: "the server unreachable" },
  { file: "account.js",
    name: "a session the server ended is kept",
    find: "    if (r.status === 401) forget();\n",
    with: "",
    test: "SIGN OUT EVERYWHERE signs" },
  { file: "workers/accounts/worker.mjs",
    name: "EVERYWHERE ends only this one",
    find: "await run('DELETE FROM sessions WHERE account_id = ?', who.id);",
    with: "await run('DELETE FROM sessions WHERE token_hash = ?', key);",
    test: "SIGN OUT EVERYWHERE signs" },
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
