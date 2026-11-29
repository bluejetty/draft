#!/usr/bin/env node
// SHARE THE SPEC FILES BETWEEN THE CI SHARDS BY TIME, not by count.
//
// Playwright's own --shard=N/M cuts the suite into M runs of about the same
// NUMBER of tests, in file order. The tests are not the same length: on
// 28 Nov 2026 (run 3224, 12 shards) the shortest shard took 6 minutes and
// the longest 16, and a run is only done when its longest shard is. The
// account runs about one test run at a time (ci-queue-concurrency), so
// every minute the longest shard spends past the others is a minute every
// queued run waits.
//
// So each shard is handed whole FILES, dealt longest first onto whichever
// shard has the least time so far (the "longest processing time" rule).
// Every shard computes the same plan from the same inputs -- the sorted
// file list and tools/shard-times.json -- so each file lands in exactly one
// shard by construction, as the mutation engines' split does.
//
// THE TIMES COME FROM CI ITSELF. Each shard writes what its files took
// (tools/shard-times.js) and prints it at the end of its log; the numbers
// are pasted back into tools/shard-times.json now and then. A file with no
// recorded time -- a new spec -- is weighed by its test count at the median
// seconds per test, so it is dealt sensibly from its first run.
//
// Usage (CI):   node tools/shard-plan.js <shard> <total>
//   runs `npx playwright test` on this shard's files and exits with its code.
// Usage (look): node tools/shard-plan.js --print <total>
//   prints every shard's files and expected minutes, runs nothing.
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TESTS = 'tests';
const TIMES = path.join(__dirname, 'shard-times.json');
// What a test costs when nothing has been measured at all.
const FALLBACK_SECONDS_PER_TEST = 3;

// Every spec file Playwright would run, as a repo-relative POSIX path,
// sorted. playwright.config.js: testDir './tests', the default testMatch.
function listSpecs(root = ROOT) {
  const out = [];
  const walk = dir => {
    fs.readdirSync(path.join(root, dir), { withFileTypes: true }).forEach(entry => {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) { if (entry.name !== 'node_modules') walk(rel); return; }
      if (/\.(spec|test)\.(c|m)?[jt]sx?$/.test(entry.name)) out.push(rel);
    });
  };
  walk(TESTS);
  return out.sort();
}

// How many tests a file declares, read off its source. Close enough to
// weigh a file nobody has timed; never used once a time is recorded.
function countTests(source) {
  const hits = source.match(/(^|[^.\w])test(\.(only|fixme|fail|slow))?\s*\(\s*['"`]/g);
  return Math.max(1, hits ? hits.length : 0);
}

function readTimes(file = TIMES) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return raw && typeof raw.seconds === 'object' ? raw : { seconds: {}, tests: {} };
  } catch {
    return { seconds: {}, tests: {} };
  }
}

// Seconds each file is expected to take.
function weigh(files, times, testsIn) {
  const seconds = times.seconds || {};
  const counts = times.tests || {};
  const perTest = files
    .filter(f => seconds[f] > 0 && counts[f] > 0)
    .map(f => seconds[f] / counts[f])
    .sort((a, b) => a - b);
  const median = perTest.length ? perTest[Math.floor(perTest.length / 2)] : FALLBACK_SECONDS_PER_TEST;
  return files.map(file => ({
    file,
    seconds: seconds[file] > 0 ? seconds[file] : testsIn(file) * median,
    measured: seconds[file] > 0,
  }));
}

// Longest first, each onto the shard with the least so far; ties go to the
// lower shard and the earlier file name, so every machine deals the same.
function plan(weighted, total) {
  if (!Number.isInteger(total) || total < 1) throw new Error(`shard total must be a whole number, got ${total}`);
  const shards = Array.from({ length: total }, () => ({ seconds: 0, files: [] }));
  weighted.slice()
    .sort((a, b) => b.seconds - a.seconds || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0))
    .forEach(item => {
      let best = 0;
      for (let i = 1; i < total; i += 1) if (shards[i].seconds < shards[best].seconds) best = i;
      shards[best].seconds += item.seconds;
      shards[best].files.push(item.file);
    });
  shards.forEach(s => s.files.sort());
  return shards;
}

function planFor(total, { root = ROOT, timesFile = TIMES } = {}) {
  const files = listSpecs(root);
  const times = readTimes(timesFile);
  const testsIn = file => countTests(fs.readFileSync(path.join(root, file), 'utf8'));
  const weighted = weigh(files, times, testsIn);
  return { files, weighted, shards: plan(weighted, total) };
}

// A file path as a Playwright filter that matches that file and no other:
// the CLI reads each argument as a regular expression against the path.
const exactFilter = file => `(^|[\\\\/])${file.split('/').map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\\\/]')}$`;

module.exports = { listSpecs, countTests, readTimes, weigh, plan, planFor, exactFilter };

if (require.main === module) {
  const args = process.argv.slice(2);
  const minutes = s => (s / 60).toFixed(1);
  if (args[0] === '--print') {
    const total = Number(args[1]);
    const { weighted, shards } = planFor(total);
    const unmeasured = weighted.filter(w => !w.measured).length;
    shards.forEach((s, i) => console.log(`shard ${i + 1}/${total}  ${s.files.length} files  ~${minutes(s.seconds)} min`));
    console.log(`${weighted.length} files, ${unmeasured} without a recorded time`);
    process.exit(0);
  }
  const shard = Number(args[0]);
  const total = Number(args[1]);
  if (!Number.isInteger(shard) || shard < 1 || shard > total) {
    console.error(`usage: node tools/shard-plan.js <shard> <total>  (got ${args.join(' ')})`);
    process.exit(2);
  }
  const { weighted, shards } = planFor(total);
  const mine = shards[shard - 1];
  // A SHARD WITH NOTHING TO RUN IS AN ERROR, not a pass: more shards than
  // files, or a list that matched nothing, would otherwise go green silently.
  if (!mine.files.length) {
    console.error(`shard ${shard}/${total} was dealt no spec files -- nothing ran`);
    process.exit(1);
  }
  const unmeasured = weighted.filter(w => !w.measured).length;
  console.log(`shard ${shard}/${total}: ${mine.files.length} of ${weighted.length} spec files, expected ~${minutes(mine.seconds)} min`
    + ` (shards ${minutes(Math.min(...shards.map(s => s.seconds)))}-${minutes(Math.max(...shards.map(s => s.seconds)))} min;`
    + ` ${unmeasured} files weighed by test count)`);
  const result = spawnSync('npx', ['playwright', 'test', ...args.slice(2), ...mine.files.map(exactFilter)],
    { cwd: ROOT, stdio: 'inherit', shell: false });
  if (result.error) { console.error(result.error); process.exit(1); }
  process.exit(result.status == null ? 1 : result.status);
}
