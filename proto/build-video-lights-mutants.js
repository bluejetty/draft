// DOES THE SPEC CATCH A REPLAY THAT TURNS THE T-SQUARE THE WRONG WAY?
//
// jb, 11 Dec 2026: "the garage video kindof works but the lines i drew were
// straight and they changes to angled lines".
//
// Two faults, and either alone angles the lines. The T key presses the
// T-square chip with `.click()`, and the recorder kept that click as well as
// the key: played, two toggles. And the replay frame read the lights from
// this browser as they are today rather than as he had them when he began.
// Every mutant here puts one of those back, or breaks the working-out that
// gives an older recording -- his garage -- its starting lights.
//
// THE TABLE IS PLAIN DATA: proto/mutant-anchors-harness.js reads it without
// running this file.
//
// THE BASELINE RUNS FIRST AND ABORTS THE GATE.
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');

const SPEC = 'tests/build-video.spec.js';

const MUTANTS = [
  { file: 'build-recorder.js',
    name: 'the click the T key makes is kept as well as the key: played, two toggles',
    find: '    if (e.isTrusted === false) return;\n',
    with: '',
    test: 'the replay starts with the T-square as he had it' },

  { file: 'build-video.js',
    name: 'an older recording\'s key-made click is played: his garage turns the T-square on and straight back off',
    find: '    const drop = madeByKey(events);\n',
    with: '    const drop = new Set();\n',
    test: 'kept no lights' },

  { file: 'build-video.js',
    name: 'the replay frame is not given his lights: it starts on this browser\'s, and his T press turns the T-square OFF',
    find: '    if (host.setLights) host.setLights(plan.li);\n',
    with: '',
    extra: [{ find: "      localStorage.setItem('draft-skin', JSON.stringify({ ...keep, tsquare: plan.li.tsquare,",
      with: "      localStorage.setItem('draft-skin', JSON.stringify({ ...keep, tsquare: keep.tsquare," }],
    test: 'before the lights were kept' },

  { file: 'model/17-boot-save.js',
    name: 'the recording reads the lights from the store and not the page: the T-square on the chip and in the file disagree',
    find: "      lights: () => ({ tsquare: !!tsquareOn, protractor: !!protractorOn, foot: !!footOn,\n        snap: !!snapOn, track: !!trackOn, step: protractorStep === 30 ? 30 : 45,\n        ...(footStepIn === 12 ? {} : { footIn: footStepIn }) }),\n    });",
    with: "    });",
    test: 'the replay starts with the T-square as he had it' },

  { file: 'build-video.js',
    name: 'an older recording starts on this browser\'s lights, unworked: his garage begins with the T-square on',
    find: "    const fits = [true, false].filter(t => pressThrough(events, { ...start, tsquare: t, protractor: false },\n      events.length).keptTsquare === end.tsquare);\n    start.tsquare = fits.length === 1 ? fits[0] : end.tsquare;",
    with: '    start.tsquare = end.tsquare;',
    test: 'kept no lights' },

  { file: 'build-video.js',
    name: 'the 1\' FOOT is not worked back: pressed once, it starts as it is now',
    find: '      if (flips % 2) start[key] = key === \'step\' ? (end.step === 30 ? 45 : 30) : !end[key];',
    with: '      if (flips % 2 && key === \'step\') start[key] = end.step === 30 ? 45 : 30;',
    test: 'kept no lights' },

  { file: 'build-video.js',
    name: 'the PROTRACTOR is not counted as putting the T-square out',
    find: "    else if (which === 'protractor') { s.protractor = !s.protractor; s.tsquare = false; }",
    with: "    else if (which === 'protractor') { s.protractor = !s.protractor; }",
    test: 'kept no lights' },

  { file: 'build-video.js',
    name: 'a T typed into a box is taken for the T-square',
    find: ": (ev.e === 'kd' && !ev.el && !(Number(ev.m) || 0) && (ev.k === 't' || ev.k === 'T')) ? 'tsquare'",
    with: ": (ev.e === 'kd' && (ev.k === 't' || ev.k === 'T')) ? 'tsquare'",
    test: 'kept no lights' },

  { file: 'build-video.js',
    name: 'an ENTER\'s click is left out as if a key made it: a button pressed from the keyboard is never pressed',
    find: "  const ACTIVATING_KEYS = new Set(['Enter', ' ', 'Spacebar']);",
    with: '  const ACTIVATING_KEYS = new Set([]);',
    test: 'kept no lights' },

  { file: 'build-video.js',
    name: 'a mark\'s kept lights are ignored: NEW PART ONLY starts on the lights worked out instead of the ones it saw',
    find: '    if (here && here.li) return cleanLights(here.li);\n',
    with: '',
    test: 'kept no lights' },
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

// EVERY FILE THIS GATE MUTATES, checked BEFORE the baseline: the restore is
// `git checkout -- <file>`, so uncommitted work in a mutated file is
// destroyed the first time a mutant touches it.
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
  const edits = [{ find: m.find, with: m.with }, ...(m.extra || [])];
  if (!edits.every(edit => before.split(edit.find).length === 2)) {
    console.log(`  SKIPPED   ${m.name}  (an anchor is not found once — re-aim \`find\`)`);
    ambiguous += 1;
    continue;
  }
  ran += 1;
  fs.writeFileSync(path, edits.reduce((text, edit) => text.replace(edit.find, edit.with), before));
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
