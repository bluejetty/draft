// THE ACCOUNTS WORKER (workers/accounts/worker.mjs), run here against a real
// SQLite (tests/d1-stand-in.js) and a stand-in for the mail service. jb pastes
// that file into Cloudflare by hand and nothing here can reach it afterwards,
// so its rules are checked before they go live: a link signs in once, for 15
// minutes, only from our own pages; nothing readable is kept; a session ends
// after 60 days away, on SIGN OUT, and everywhere at once.
//
// Run: node proto/accounts-worker-harness.js
require('./harness-args.js').noFlags();
const path = require('path');
const { pathToFileURL } = require('url');
const standInD1 = require('../tests/d1-stand-in.js');

let ran = 0, failed = 0;
const check = (label, got, want) => {
  ran += 1;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { failed += 1; console.log(`  FAIL ${label}\n       got  ${JSON.stringify(got)}\n       want ${JSON.stringify(want)}`); }
  else console.log(`  ok   ${label}`);
};

const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
(async () => {
  const worker = (await import(pathToFileURL(path.join(__dirname, '..', 'workers', 'accounts', 'worker.mjs')).href)).default;
  const DB = standInD1();
  let clock = Date.UTC(2026, 11, 26), mailUp = true;
  const mails = [];
  global.fetch = async (url, opts) => {
    mails.push({ url, auth: opts.headers.Authorization, ...JSON.parse(opts.body) });
    return new Response('{}', { status: mailUp ? 200 : 500 });
  };
  const env = { DB, RESEND_KEY: 'mail-key', ALLOWED_ORIGINS: 'https://try.example', NOW: () => clock };
  const SITE = 'https://draft.bluejetty.ca';
  const call = async (method, p, { body, session, origin = SITE, ip = '1.1.1.1' } = {}) => {
    const h = { 'CF-Connecting-IP': ip };
    if (origin) h.Origin = origin;
    if (session) h.Authorization = `Bearer ${session}`;
    const res = await worker.fetch(new Request(`https://accounts.example${p}`, { method, headers: h,
      body: method === 'POST' ? JSON.stringify(body || {}) : undefined }), env);
    const text = await res.text();
    return { status: res.status, data: text ? JSON.parse(text) : null, headers: res.headers };
  };
  const rows = async sql => (await DB.prepare(sql).all()).results;
  const tokenIn = mail => (/#link=([0-9a-f]{64})/.exec(mail.text) || [])[1];
  const signIn = async (email, opts) => {
    await call('POST', '/link', { body: { email }, ...opts });
    return (await call('POST', '/enter', { body: { token: tokenIn(mails.at(-1)) }, ...opts })).data.session;
  };

  // ── ASKING FOR A LINK ──
  let r = await call('POST', '/link', { body: { email: '  Kris@Example.CA ' } });
  check('a link is mailed', [r.status, r.data], [200, { ok: true }]);
  check('to that address, from us, with our key', [mails[0].to, mails[0].from, mails[0].auth],
    [['kris@example.ca'], 'RoughDrafter <sign-in@bluejetty.ca>', 'Bearer mail-key']);
  const token = tokenIn(mails[0]);
  check('it opens the site that asked, the token after the #',
    mails[0].text.includes(`${SITE}/ACCOUNT.html#link=${token}`) && mails[0].html.includes(`href="${SITE}/ACCOUNT.html#link=${token}"`), true);
  check('asking makes no account', (await rows('SELECT * FROM accounts')).length, 0);
  check('the token itself is nowhere in the database', JSON.stringify(await rows('SELECT * FROM links')).includes(token), false);
  check('nor the caller\'s address', JSON.stringify(await rows('SELECT * FROM links')).includes('1.1.1.1'), false);
  for (const email of ['', 'kris', 'kris@home', 'a@b.ca, c@d.ca', 'a b@c.ca', '<a@b.ca>', `${'a'.repeat(250)}@b.ca`]) {
    r = await call('POST', '/link', { body: { email } });
    check(`not an address: ${JSON.stringify(email.slice(0, 20))}`, r.status, 400);
  }
  check('and none of those were mailed', mails.length, 1);

  // ── WHO MAY ASK ──
  r = await call('POST', '/link', { body: { email: 'x@example.ca' }, origin: 'https://evil.example' });
  check('another site is refused, and gets no CORS', [r.status, r.headers.get('Access-Control-Allow-Origin')], [403, null]);
  r = await call('POST', '/link', { body: { email: 'x@example.ca' }, origin: null });
  check('no site at all is refused', r.status, 403);
  check('nothing was mailed for either', mails.length, 1);
  r = await call('OPTIONS', '/link');
  check('our page may send the session', [r.status, r.headers.get('Access-Control-Allow-Origin'), /Authorization/.test(r.headers.get('Access-Control-Allow-Headers'))], [204, SITE, true]);

  // ── THE LINK ──
  r = await call('POST', '/enter', { body: { token: 'f'.repeat(64) } });
  check('a made-up link does not sign in', r.status, 410);
  r = await call('POST', '/enter', {});
  check('no link at all does not', r.status, 410);
  const both = await Promise.all([0, 1].map(() => call('POST', '/enter', { body: { token } })));
  check('pressed twice at once, one gets in', both.map(x => x.status).sort(), [200, 410]);
  const session = both.find(x => x.status === 200).data.session;
  check('signed in as the address it was mailed to', both.find(x => x.status === 200).data.email, 'kris@example.ca');
  r = await call('POST', '/enter', { body: { token } });
  check('and never again', r.status, 410);
  check('the first sign-in makes the account', (await rows('SELECT email FROM accounts')), [{ email: 'kris@example.ca' }]);
  check('the session is not readable in the database', JSON.stringify(await rows('SELECT * FROM sessions')).includes(session), false);
  await call('POST', '/link', { body: { email: 'kris@example.ca' } });
  clock += 15 * MIN;
  r = await call('POST', '/enter', { body: { token: tokenIn(mails.at(-1)) } });
  check('a link 15 minutes old is dead', r.status, 410);
  await call('POST', '/link', { body: { email: 'kris@example.ca' } });
  clock += 14 * MIN;
  r = await call('POST', '/enter', { body: { token: tokenIn(mails.at(-1)) } });
  check('one 14 minutes old works, on the same account', [r.status, (await rows('SELECT * FROM accounts')).length], [200, 1]);
  const second = r.data.session;

  // ── THE SESSION ──
  r = await call('GET', '/me', { session });
  check('the session says who', [r.status, r.data.email], [200, 'kris@example.ca']);
  check('no session is not signed in', (await call('GET', '/me')).status, 401);
  check('a made-up one is not', (await call('GET', '/me', { session: 'a'.repeat(64) })).status, 401);
  check('a mailed token is not a session', (await call('GET', '/me', { session: tokenIn(mails.at(-1)) })).status, 401);
  const other = await signIn('sam@example.ca');
  clock += 59 * DAY;
  check('59 days away: still in', (await call('GET', '/me', { session })).status, 200);
  clock += 59 * DAY;
  check('the 60 days start again on each visit', (await call('GET', '/me', { session })).status, 200);
  check('but 118 days without one is out', (await call('GET', '/me', { session: second })).status, 401);
  clock += 60 * DAY;
  check('and 60 days since the last is out', (await call('GET', '/me', { session })).status, 401);
  await call('POST', '/link', { body: { email: 'sam@example.ca' } });
  check('old sessions and links are swept up', [(await rows('SELECT * FROM sessions')).length, (await rows('SELECT * FROM links')).length], [0, 1]);
  check('...and Sam\'s old one is out with them', (await call('GET', '/me', { session: other })).status, 401);

  // ── SIGN OUT ──
  const a = await signIn('kris@example.ca'), b = await signIn('kris@example.ca'), sam = await signIn('sam@example.ca');
  r = await call('POST', '/out', { session: a });
  check('SIGN OUT ends this one only', [r.status, (await call('GET', '/me', { session: a })).status, (await call('GET', '/me', { session: b })).status], [200, 401, 200]);
  const c = await signIn('kris@example.ca');
  r = await call('POST', '/out-everywhere', { session: b });
  check('SIGN OUT EVERYWHERE ends them all', [r.status, (await call('GET', '/me', { session: b })).status, (await call('GET', '/me', { session: c })).status], [200, 401, 401]);
  check('but nobody else\'s', (await call('GET', '/me', { session: sam })).status, 200);
  check('signed out, it cannot sign others out', (await call('POST', '/out-everywhere', { session: b })).status, 401);

  // ── THE TWO POTS (jb, 26 Dec 2026: 7 free + 150, a DXF at 15 leaves 0 + 142) ──
  {
    clock += 2 * HOUR;
    const wallet = await signIn('bones@example.ca', { ip: '9.9.9.1' });
    const id = (await DB.prepare("SELECT id FROM accounts WHERE email = 'bones@example.ca'").first()).id;
    const now = async () => { const b = (await call('GET', '/me', { session: wallet })).data.bones; return [b.free, b.paid]; };
    let refs = 0;
    const one = (n, ref = `ref-${String(refs += 1).padStart(8, '0')}`) => ({ ref, n, why: 'LAYOUT' });
    const spend = (...spends) => call('POST', '/spend', { session: wallet, body: { spends } });
    const give = paid => DB.prepare('UPDATE purses SET paid = ?, rev = rev + 1 WHERE account_id = ?').bind(paid, id).run();
    check('a new account has 10 free and none paid', await now(), [10, 0]);
    r = await spend(one(3));
    check('a spend comes off the free ones', [r.data.bones.free, r.data.bones.paid], [7, 0]);
    await give(150);
    r = await spend(one(15, 'the-dxf-save'));
    check('free first, then paid', [r.data.bones.free, r.data.bones.paid], [0, 142]);
    check('and both are written down', await rows("SELECT change, pot, why FROM ledger WHERE ref = 'the-dxf-save' ORDER BY id"),
      [{ change: -7, pot: 'free', why: 'LAYOUT' }, { change: -8, pot: 'paid', why: 'LAYOUT' }]);
    r = await spend(one(15, 'the-dxf-save'));
    check('the same spend sent twice counts once', [r.data.bones.free, r.data.bones.paid], [0, 142]);
    clock += 90 * MIN;
    check('one free an hour', await now(), [1, 142]);
    clock += 30 * MIN;
    check('and the half hour before it was not lost', await now(), [2, 142]);
    clock += 30 * HOUR;
    check('up to 10, and the paid never refill', await now(), [10, 142]);
    await spend(one(1));
    clock += 59 * MIN;
    check('a full pot does not save hours up', await now(), [9, 142]);
    clock += MIN;
    check('the next lands on the hour', await now(), [10, 142]);
    await Promise.all(Array.from({ length: 6 }, () => spend(one(2))));
    check('six spends at once all count', await now(), [0, 140]);
    const twice = one(5);
    const three = await Promise.all([spend(twice), spend(twice), spend(twice)]);
    check('one spend sent three times at once counts once, and all are answered', [three.map(x => x.status), await now()], [[200, 200, 200], [0, 135]]);
    const sum = (await rows(`SELECT SUM(change) AS n FROM ledger WHERE account_id = ${id} AND pot = 'paid'`))[0].n;
    check('the paid lines add up to what was spent', sum, 135 - 150);
    await spend(one(500));
    check('never below nothing', await now(), [0, 0]);
    await give(20);
    r = await spend({ ref: 'x', n: 1 }, one(0), one(-5), one(1.5), one('3'), one(5000), null, 'junk');
    check('nonsense is passed over, and never adds bones', [r.status, ...(await now())], [200, 0, 20]);
    check('no list at all is harmless', [(await call('POST', '/spend', { session: wallet, body: {} })).status, ...(await now())], [200, 0, 20]);
    check('nobody signed in cannot spend', (await call('POST', '/spend', { body: { spends: [one(1)] } })).status, 401);
    const other = await signIn('sam@example.ca', { ip: '9.9.9.2' });
    check('and another account is untouched', (await call('GET', '/me', { session: other })).data.bones.free, 10);
    // Signed up in step 1, before there were bones.
    await DB.prepare('DELETE FROM purses WHERE account_id = ?').bind(id).run();
    check('an account from before the bones gets its 10', await now(), [10, 0]);
    const page = require('fs').readFileSync(path.join(__dirname, '..', 'bone-wallet.js'), 'utf8');
    check('the same cap and hour as the browser\'s wallet', [/DRIP_CAP = 10;/.test(page), /DRIP_MS = 60 \* 60 \* 1000;/.test(page)], [true, true]);
  }

  // ── NOT TOO MANY ──
  clock += 2 * HOUR;
  const five = [];
  for (let i = 0; i < 6; i += 1) five.push((await call('POST', '/link', { body: { email: 'flood@example.ca' }, ip: `2.2.2.${i}` })).status);
  check('five an hour to one address, then no', five, [200, 200, 200, 200, 200, 429]);
  const many = [];
  for (let i = 0; i < 21; i += 1) many.push((await call('POST', '/link', { body: { email: `p${i}@example.ca` }, ip: '3.3.3.3' })).status);
  check('twenty an hour from one place, then no', [many.filter(s => s === 200).length, many.at(-1)], [20, 429]);
  clock += HOUR;
  check('an hour on, it may again', (await call('POST', '/link', { body: { email: 'flood@example.ca' } })).status, 200);

  // ── WHEN IT GOES WRONG ──
  mailUp = false;
  r = await call('POST', '/link', { body: { email: 'kris@example.ca' } });
  check('the mail service down is said, not passed off as sent', r.status, 502);
  mailUp = true;
  check('an unknown address on the Worker', (await call('GET', '/accounts')).status, 404);
  env.MAIL_FROM = 'RoughDrafter <sign-in@roughdrafter.com>';
  await call('POST', '/link', { body: { email: 'kris@example.ca' }, origin: 'https://try.example' });
  check('MAIL_FROM and ALLOWED_ORIGINS are read', [mails.at(-1).from, mails.at(-1).text.includes('https://try.example/ACCOUNT.html#link=')], [env.MAIL_FROM, true]);

  DB.close();
  console.log(failed ? `\n  ${failed} of ${ran} checks FAILED\n` : `\n  ${ran} checks passed\n`);
  process.exit(failed ? 1 : 0);
})();
