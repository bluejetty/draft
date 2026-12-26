#!/usr/bin/env node
// MUTATION GATE for OPEN right after saving to the computer
// (tests/open-after-save.spec.js).
//
// jb, 26 Dec 2026: "directly after a guy saves, and then he presses OPEN, can
// we bypass the 'save just in case' window".
//
// Run: node proto/open-after-save-mutants.js   (refuses a dirty tree; restores from HEAD)
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/open-after-save.spec.js';

const MUTANTS = [
  { file: "shared-file-store.js",
    name: "any copy ever made counts, changed since or not",
    find: "return Boolean(file) && textMark(await file.text()) === mark;",
    with: "return Boolean(file);",
    test: "LAYOUT: OPEN after SAVE AS" },
  { file: "shared-file-store.js",
    name: "only the length is compared",
    find: "  return `${text.length}:${(a >>> 0).toString(36)}:${(b >>> 0).toString(36)}`;",
    with: "  return `${text.length}`;",
    test: "LAYOUT: OPEN after SAVE AS" },
  { file: "LAYOUT.html",
    name: "LAYOUT asks though it was just saved",
    find: "      if (await window.SharedFileStore.onDisk(MODEL_STORAGE_BUCKET)) { fileInput.click(); return; }\n",
    with: "",
    test: "LAYOUT: OPEN after SAVE AS" },
  { file: "LAYOUT.html",
    name: "SAVE CURRENT on the LAYOUT card is forgotten",
    find: "download(text, fileName()); window.SharedFileStore.noteDiskCopy(storedAsRead);",
    with: "download(text, fileName());",
    test: "LAYOUT: a plain SAVE" },
  { file: "LAYOUT.html",
    name: "a file just opened on LAYOUT is asked about",
    find: "      window.SharedFileStore.noteDiskCopy(JSON.stringify(parsed));\n",
    with: "",
    test: "LAYOUT: a file just opened" },
  { file: "file-row.js",
    name: "SPECS asks though it was just saved",
    find: "        if (await store.onDisk(BUCKET)) { fileInput.click(); return; }\n",
    with: "",
    test: "SPECS: OPEN after SAVE AS" },
  { file: "file-row.js",
    name: "SAVE CURRENT on the SPECS card is forgotten",
    find: "download(text, fileName()); store.noteDiskCopy(storedAsRead);",
    with: "download(text, fileName());",
    test: "SPECS: a plain SAVE" },
  { file: "file-row.js",
    name: "a file just opened on SPECS is asked about",
    find: "        store.noteDiskCopy(JSON.stringify(parsed));\n",
    with: "",
    test: "SPECS: a file just opened" },
  { file: "model/17-boot-save.js",
    name: "a SAVE AS on MODEL is not remembered",
    find: "      if (download) window.SharedFileStore.noteDiskCopy?.(contents);\n",
    with: "",
    test: "SAVE AS on MODEL" },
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
