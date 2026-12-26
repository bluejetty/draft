// CLOUDFLARE'S D1, AS FAR AS workers/accounts/worker.mjs USES IT, over a real
// SQLite in memory -- so the Worker's own SQL is what runs, in the harness and
// in the browser specs. Through python3, which the test server needs anyway:
// CI's Node (20) has no SQLite of its own.
const { spawn } = require('child_process');
const readline = require('readline');

const PY = `
import sys, json, sqlite3
db = sqlite3.connect(':memory:', isolation_level=None)
for line in sys.stdin:
    q = json.loads(line)
    try:
        cur = db.execute(q['sql'], q['values'])
        cols = [c[0] for c in cur.description or []]
        out = {'rows': [dict(zip(cols, r)) for r in cur.fetchall()], 'changes': max(cur.rowcount, 0)}
    except Exception as e:
        out = {'error': str(e)}
    print(json.dumps(out), flush=True)
`;

module.exports = function standInD1() {
  const child = spawn('python3', ['-I', '-c', PY], { stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = [];
  readline.createInterface({ input: child.stdout }).on('line', line => {
    const { resolve, reject } = waiting.shift();
    const out = JSON.parse(line);
    if (out.error) reject(new Error(`D1_ERROR: ${out.error}`)); else resolve(out);
  });
  const ask = (sql, values) => new Promise((resolve, reject) => {
    waiting.push({ resolve, reject });
    child.stdin.write(`${JSON.stringify({ sql, values })}\n`);
  });
  const statement = (sql, values = []) => ({
    bind: (...v) => statement(sql, v),
    first: async () => (await ask(sql, values)).rows[0] || null,
    all: async () => ({ results: (await ask(sql, values)).rows }),
    run: async () => ({ success: true, meta: { changes: (await ask(sql, values)).changes } }),
  });
  return { prepare: sql => statement(sql), close: () => child.stdin.end() };
};
