// THE REAL ACCOUNTS WORKER, for the browser specs: workers/accounts/worker.mjs
// over a real SQLite (d1-stand-in.js), answering at its own address inside the
// test's browser. Only the mail is a stand-in.
const path = require('path');
const { pathToFileURL } = require('url');
const standInD1 = require('./d1-stand-in.js');

const API = 'https://roughdrafter-accounts.bluejetty.workers.dev';

// at.mails, at.calls, at.up, at.clock, at.link(); at.serve(context) answers
// another browser from the same accounts; at.close() when the test is done.
module.exports = async function accountsServer(context, baseURL) {
  const worker = (await import(pathToFileURL(path.join(__dirname, '..', 'workers', 'accounts', 'worker.mjs')).href)).default;
  const DB = standInD1(), realFetch = global.fetch;
  const at = { DB, mails: [], calls: [], up: true, clock: Date.now() };
  global.fetch = async (url, opts) => { at.mails.push(JSON.parse(opts.body)); return new Response('{}'); };
  const env = at.env = { DB, RESEND_KEY: 'k', WELCOME_FIRST: '0', ALLOWED_ORIGINS: new URL(baseURL).origin, NOW: () => at.clock };
  at.serve = where => where.route(`${API}/**`, async route => {
    const req = route.request();
    if (!at.up) return route.abort();
    at.calls.push(`${req.method()} ${new URL(req.url()).pathname}`);
    const res = await worker.fetch(new Request(req.url(), { method: req.method(), headers: await req.allHeaders(),
      body: req.method() === 'POST' ? req.postData() || '' : undefined }), env);
    return route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  await at.serve(context);
  at.link = () => /http\S+#link=[0-9a-f]{64}/.exec(at.mails.at(-1).text)[0];
  at.close = () => { DB.close(); global.fetch = realFetch; };
  return at;
};
