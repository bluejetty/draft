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
    out = []
    db.execute('BEGIN')
    try:
        for sql, values in q:
            cur = db.execute(sql, values)
            cols = [c[0] for c in cur.description or []]
            out.append({'rows': [dict(zip(cols, r)) for r in cur.fetchall()], 'changes': max(cur.rowcount, 0)})
        db.execute('COMMIT')
    except Exception as e:
        db.execute('ROLLBACK')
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
  // A list of [sql, values], all of it or none, as D1's batch() runs one.
  const askAll = list => new Promise((resolve, reject) => {
    waiting.push({ resolve, reject });
    child.stdin.write(`${JSON.stringify(list)}\n`);
  });
  const ask = async (sql, values) => (await askAll([[sql, values]]))[0];
  const statement = (sql, values = []) => ({
    sql, values,
    bind: (...v) => statement(sql, v),
    first: async () => (await ask(sql, values)).rows[0] || null,
    all: async () => ({ results: (await ask(sql, values)).rows }),
    run: async () => ({ success: true, meta: { changes: (await ask(sql, values)).changes } }),
  });
  const batch = async statements => (await askAll(statements.map(s => [s.sql, s.values])))
    .map(out => ({ success: true, results: out.rows, meta: { changes: out.changes } }));
  return { prepare: sql => statement(sql), batch, close: () => child.stdin.end() };
};
