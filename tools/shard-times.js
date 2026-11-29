#!/usr/bin/env node
// WHAT EACH SPEC FILE TOOK on this shard, read off Playwright's JSON report.
//
// Usage: node tools/shard-times.js <report.json> <out.json>
//
// Writes { seconds: { file: s }, tests: { file: n } } for the files this shard
// ran, and prints the same at the END of the job log as one line per file:
//
//   SHARD-TIME <seconds> <tests> <file>
//
// Those lines are what tools/shard-times.json is refreshed from (see
// tools/shard-plan.js): collect them from every shard of one green main run
// and merge them in. Nothing reads this file automatically, on purpose -- a
// red or cancelled shard's times are not a fair measure.
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function fileTimes(report) {
  const seconds = {};
  const tests = {};
  // A suite's `file` is relative to the config's rootDir (testDir: tests/).
  const base = report.config?.rootDir || path.join(ROOT, 'tests');
  const walk = (suite, file) => {
    const here = suite.file ? path.relative(ROOT, path.resolve(base, suite.file)).split(path.sep).join('/') : file;
    (suite.specs || []).forEach(spec => (spec.tests || []).forEach(test => {
      const ms = (test.results || []).reduce((sum, r) => sum + (Number(r.duration) || 0), 0);
      seconds[here] = (seconds[here] || 0) + ms / 1000;
      tests[here] = (tests[here] || 0) + 1;
    }));
    (suite.suites || []).forEach(child => walk(child, here));
  };
  (report.suites || []).forEach(suite => walk(suite, null));
  Object.keys(seconds).forEach(f => { seconds[f] = Math.round(seconds[f] * 10) / 10; });
  return { seconds, tests };
}

module.exports = { fileTimes };

if (require.main === module) {
  const [input, output] = process.argv.slice(2);
  let report;
  try {
    report = JSON.parse(fs.readFileSync(input, 'utf8'));
  } catch (error) {
    console.log(`no Playwright report at ${input} -- no times to record (${error.message})`);
    process.exit(0);
  }
  const times = fileTimes(report);
  if (output) fs.writeFileSync(output, `${JSON.stringify(times, null, 2)}\n`);
  Object.keys(times.seconds).sort().forEach(f => console.log(`SHARD-TIME ${times.seconds[f]} ${times.tests[f]} ${f}`));
}
