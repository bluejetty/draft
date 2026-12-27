#!/usr/bin/env node
// MUTATION GATE for handing out bones (tests/bones-page.spec.js).
//
// jb, 18 Dec 2026: "then i can issue myself a bunch of bones".
//
// Run: node proto/bones-page-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/bones-page.spec.js';

const MUTANTS = [
  { file: "workers/accounts/worker.mjs",
    name: "anyone signed in is the owner",
    find: "if (!isAdmin(env, who.email)) return say(403",
    with: "if (false) return say(403",
    test: "shut to everyone" },
  { file: "workers/accounts/worker.mjs",
    name: "a gift goes into the free pot",
    find: "({ free: 0, paid: Math.max(n, 0 - purse.paid) })",
    with: "({ free: Math.max(n, 0 - purse.paid), paid: 0 })",
    test: "the owner takes 500" },
  { file: "BONES.html",
    name: "a second press is a second gift",
    find: "if (!same) gift =",
    with: "gift =",
    test: "a gift the connection lost" },
  { file: "BONES.html",
    name: "a spend is two rows",
    find: "byRef.set(line.ref, [...(byRef.get(line.ref) || []), line])",
    with: "byRef.set(byRef.size, [line])",
    test: "the owner takes 500" },
  { file: "BONES.html",
    name: "the last person stays up when nobody is found",
    find: "person = null; all('[data-person]', false); say(r.error)",
    with: "say(r.error)",
    test: "an unknown email" },
  { file: "ACCOUNT.html",
    name: "the button shows for everyone",
    find: "$('[data-owner]').hidden = !now.admin;",
    with: "$('[data-owner]').hidden = false;",
    test: "shut to everyone" },
  { file: "account.js",
    name: "OK is not told to the server",
    find: "ask('POST', '/read', { id: next.id });",
    with: "",
    test: "one of the first 20" },
  { file: "account.js",
    name: "the card takes the keyboard",
    find: "    document.body.append(card);\n  };",
    with: "    document.body.append(card);\n    ok.focus();\n  };",
    test: "one of the first 20" },
  { file: "account.js",
    name: "the message is read as HTML",
    find: "      p.textContent = text;",
    with: "      p.innerHTML = text;",
    test: "a gift with a message" },
  { file: "workers/accounts/worker.mjs",
    name: "no note with a gift",
    find: "  if (n > 0) {\n    await env.DB.prepare('INSERT OR IGNORE INTO notes",
    with: "  if (n > 9999) {\n    await env.DB.prepare('INSERT OR IGNORE INTO notes",
    test: "a gift with a message" },
  { file: "BONES.html",
    name: "one press deletes",
    find: "if (!button.dataset.armed) {",
    with: "if (false) {",
    test: "DELETE takes two" },
  { file: "BONES.html",
    name: "still armed for the next person",
    find: "        unarm();\n        const tbody",
    with: "        const tbody",
    test: "DELETE takes two" },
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
