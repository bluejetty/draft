// tools/shard-plan.js: every spec file runs in exactly one CI shard, every
// shard computes the same plan, and the time split beats Playwright's count
// split on a suite whose files differ in length. Run: node proto/shard-plan-harness.js
'use strict';

const assert = require('assert');
const path = require('path');
const { listSpecs, countTests, weigh, plan, planFor, exactFilter } = require('../tools/shard-plan.js');

let failures = 0;
const check = (name, fn) => {
  try { fn(); console.log(`ok    ${name}`); } catch (error) { failures += 1; console.log(`FAIL  ${name}\n      ${error.message}`); }
};

const files = listSpecs();

check('the real suite lists spec files under tests/', () => {
  assert.ok(files.length > 100, `only ${files.length} spec files found`);
  assert.ok(files.every(f => f.startsWith('tests/') && /\.spec\.js$/.test(f)));
});

check('every file lands in exactly one shard, for 1 to 16 shards', () => {
  for (let total = 1; total <= 16; total += 1) {
    const { shards } = planFor(total);
    const dealt = shards.flatMap(s => s.files).sort();
    assert.deepStrictEqual(dealt, files, `${total} shards: dealt list differs from the suite`);
    assert.ok(shards.every(s => s.files.length > 0), `${total} shards: a shard got nothing`);
  }
});

check('the plan is the same however often it is computed', () => {
  assert.deepStrictEqual(planFor(12).shards, planFor(12).shards);
});

check('longest first onto the least-loaded shard balances uneven files', () => {
  // Ten files: two long ones and eight short ones, in an order where a
  // contiguous split puts both long ones together.
  const weighted = [60, 50, 10, 10, 10, 10, 10, 10, 10, 10].map((s, i) => ({ file: `tests/f${i}.spec.js`, seconds: s }));
  const shards = plan(weighted, 2);
  const loads = shards.map(s => s.seconds).sort((a, b) => a - b);
  assert.deepStrictEqual(loads, [90, 100]);
  assert.ok(shards.every(s => s.files.length > 0));
});

check('a measured file is weighed by its time, a new one by its test count', () => {
  const times = { seconds: { 'tests/a.spec.js': 40 }, tests: { 'tests/a.spec.js': 10 } };
  const w = weigh(['tests/a.spec.js', 'tests/b.spec.js'], times, f => (f.endsWith('b.spec.js') ? 5 : 10));
  assert.strictEqual(w[0].seconds, 40);
  assert.strictEqual(w[0].measured, true);
  assert.strictEqual(w[1].seconds, 20); // 5 tests at the median 4 s each
  assert.strictEqual(w[1].measured, false);
});

check('test counting reads test( calls, not test.describe or helpers', () => {
  const src = "test.describe('x', () => {\n  test('one', async () => {});\n  test.only(\"two\", () => {});\n});\nconst latest = 1; mytest('no');\n";
  assert.strictEqual(countTests(src), 2);
});

check('a file filter matches its own file and no other', () => {
  const re = new RegExp(exactFilter('tests/a.spec.js'));
  assert.ok(re.test(path.join('/home/runner/work/draft/draft', 'tests', 'a.spec.js')));
  assert.ok(!re.test('/x/tests/data.spec.js'));
  assert.ok(!re.test('/x/tests/a.spec.jsx'));
  assert.ok(!re.test('/x/tests/aXspec.js'));
  assert.ok(re.test('C:\\x\\tests\\a.spec.js'));
});

console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
