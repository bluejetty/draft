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
  const env = { DB, RESEND_KEY: 'mail-key', WELCOME_FIRST: '0', ALLOWED_ORIGINS: 'https://try.example', NOW: () => clock };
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
    // THE SAME SPEND IN BETWEEN: it lands after the first has looked for its ref
    // and before the first has read the purse. By chance the three above meet
    // like that about one run in fifteen; here it is every run.
    const again = one(5);
    env.DB = { ...DB, prepare: sql => {
      const asked = DB.prepare(sql);
      if (!sql.startsWith('SELECT 1 AS there')) return asked;
      return { bind: (...v) => ({ first: async () => {
        const there = await asked.bind(...v).first();
        env.DB = DB;
        await spend(again);
        return there;
      } }) };
    } };
    await spend(again);
    check('the same spend landing in between counts once', [env.DB === DB, await now()], [true, [0, 130]]);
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

  // ── THE OWNER'S PAGE: only for ADMIN_EMAIL ──
  {
    clock += 2 * HOUR;
    const owner = await signIn('owner@example.ca', { ip: '8.8.8.1' }), pat = await signIn('pat@example.ca', { ip: '8.8.8.2' });
    const ask = (what, body, session = owner) => call('POST', `/admin/${what}`, { session, body });
    const gift = (n, ref, extra = {}) => ({ email: 'pat@example.ca', n, ref, why: 'thanks', ...extra });
    const paid = async () => (await call('GET', '/me', { session: pat })).data.bones.paid;
    check('no owner set: nobody is', [(await ask('list')).status, (await call('GET', '/me', { session: owner })).data.admin], [403, undefined]);
    env.ADMIN_EMAIL = ' Owner@Example.ca , second@example.ca';
    check('the owner is told so', (await call('GET', '/me', { session: owner })).data.admin, true);
    check('and nobody else is', (await call('GET', '/me', { session: pat })).data.admin, undefined);
    const keys = await Promise.all([ask('lock'), ask('lock')]);
    check('the key for customer copies is made once', [keys[0].status, keys[0].data.codes.length, /^[0-9a-f]{64}$/.test(keys[0].data.codes[0]), keys[1].data], [200, 1, true, keys[0].data]);
    check('and only the owner gets it', [(await ask('lock', {}, pat)).status, (await call('POST', '/admin/lock')).status], [403, 401]);
    await rows("INSERT INTO locks (code, at) SELECT 'b', 1 WHERE 1 RETURNING id");
    check('a newer key goes first, the old one kept', (await ask('lock')).data.codes, ['b', keys[0].data.codes[0]]);
    await rows("DELETE FROM locks WHERE code = 'b' RETURNING id");
    for (const [what, body] of [['list', {}], ['look', { email: 'owner@example.ca' }], ['give', gift(5, 'pats-own-gift')], ['out', { email: 'owner@example.ca' }]]) {
      check(`${what}: refused to anyone else, and to nobody`, [(await ask(what, body, pat)).status, (await ask(what, body, null)).status], [403, 401]);
    }
    check('nothing came of it', [await paid(), (await call('GET', '/me', { session: owner })).status], [0, 200]);
    r = await ask('give', gift(500, 'gift-number-one', { email: ' Pat@example.ca' }));
    check('a gift goes into the paid pot', [r.status, r.data.bones.free, r.data.bones.paid], [200, 10, 500]);
    r = await ask('give', gift(500, 'gift-number-one'));
    check('the same gift sent twice counts once', r.data.bones.paid, 500);
    check('and is in the history, as given', r.data.history.map(h => [h.change, h.pot, h.why, h.given]), [[500, 'paid', 'thanks', 1]]);
    await call('POST', '/spend', { session: pat, body: { spends: [{ ref: 'pats-dxf-save', n: 15, why: 'LAYOUT' }] } });
    r = await ask('look', { email: 'pat@example.ca' });
    check('a spend is there too, as used', r.data.history.slice(0, 2).map(h => [h.change, h.pot, h.why, h.given]), [[-5, 'paid', 'LAYOUT', 0], [-10, 'free', 'LAYOUT', 0]]);
    r = await ask('give', gift(20, 'to-the-owner-too', { email: 'owner@example.ca' }));
    check('the owner may be given some too, and it reads as given', [r.data.bones.paid, r.data.history[0].given], [20, 1]);
    r = await ask('give', gift(-1000, 'taken-back-now'));
    check('taking back stops at nothing, and leaves the free ones', [r.data.bones.free, r.data.bones.paid, r.data.history[0].change], [0, 0, -495]);
    for (const n of [0, 1.5, '5', 10001, -10001, null]) check(`not a number of bones: ${JSON.stringify(n)}`, (await ask('give', gift(n, 'bad-number-ref'))).status, 400);
    check('a gift with no ref is refused', (await ask('give', gift(5))).status, 400);
    check('an email that never signed in gets nothing, and no account', [(await ask('give', gift(5, 'to-a-stranger', { email: 'who@example.ca' }))).status,
      (await rows("SELECT * FROM accounts WHERE email = 'who@example.ca'")).length], [404, 0]);
    r = await ask('list');
    check('everyone is on the list, last visit first', [r.data.people.slice(0, 2).map(p => p.email).sort(), r.data.people.length], [['owner@example.ca', 'pat@example.ca'], (await rows('SELECT * FROM accounts')).length]);
    r = await ask('out', { email: 'pat@example.ca' });
    check('signed out everywhere, and only them', [r.data.places, (await call('GET', '/me', { session: pat })).status, (await call('GET', '/me', { session: owner })).status], [0, 401, 200]);
    check('nothing else there', (await ask('erase', { email: 'pat@example.ca' })).status, 404);
  }

  // ── THE FIRST TWENTY, AND WHAT A GIFT SAYS ──
  {
    clock += 2 * HOUR;
    const ask = async (what, body) => call('POST', `/admin/${what}`, { session: boss, body });
    const boss = await signIn('second@example.ca', { ip: '9.9.9.1' });
    const me = async session => (await call('GET', '/me', { session })).data;
    check('0 stops the gifts', (await me(await signIn('early@example.ca', { ip: '9.9.9.1' }))).bones.paid, 0);
    delete env.WELCOME_FIRST;
    check('20 if nobody says', (await ask('list')).data.welcome, { given: 0, first: 20 });
    env.WELCOME_FIRST = '2';
    const before = mails.length, ann = await signIn('ann@example.ca', { ip: '9.9.9.2' });
    let mine = await me(ann);
    check('the first gets 25, on top of the 10', [mine.bones.free, mine.bones.paid], [10, 25]);
    check('and is told why', mine.notes.map(n => [n.n, n.words, n.welcome]), [[25, "You're one of the first 2 people to sign up to Rough Drafter. Thank you!", true]]);
    check('the owners hear of it', [mails.length - before, mails.at(-1).to, mails.at(-1).subject, mails.at(-1).text.startsWith('ann@example.ca ')],
      [2, ['owner@example.ca', 'second@example.ca'], 'New sign-up: 1 of the first 2', true]);
    const again = mails.length;
    check('signing in again is no second gift', [(await me(await signIn('ann@example.ca', { ip: '9.9.9.2' }))).bones.paid, mails.length - again], [25, 1]);
    env.ADMIN_EMAIL += ', third@example.ca';
    check('an owner is not one of them', (await me(await signIn('third@example.ca', { ip: '9.9.9.3' }))).bones.paid, 0);
    await call('POST', '/spend', { session: ann, body: { spends: [{ ref: 'welcome:first', n: 1, why: 'x' }] } });
    check('nor can a page write that line', (await ask('list')).data.welcome, { given: 1, first: 2 });
    await call('POST', '/link', { body: { email: 'bob@example.ca' }, ip: '9.9.9.4' });
    const bobs = tokenIn(mails.at(-1));
    mailUp = false;
    r = await call('POST', '/enter', { body: { token: bobs } });
    mailUp = true;
    check('the mail being down keeps nobody out, or short', [r.status, r.data.bones.paid], [200, 25]);
    const bob = r.data.session, last = mails.length;
    const cat = await signIn('cat@example.ca', { ip: '9.9.9.5' });
    check('the third gets none, and no email goes', [(await me(cat)).bones.paid, (await me(cat)).notes, mails.length - last], [0, [], 1]);

    const id = mine.notes[0].id;
    await call('POST', '/read', { session: bob, body: { id } });
    check('nobody else can put your note away', (await me(ann)).notes.length, 1);
    check('OK puts it away', (await call('POST', '/read', { session: ann, body: { id } })).data.notes, []);
    const gift = (n, ref, words) => ask('give', { email: 'cat@example.ca', n, ref, why: 'secret', words });
    await gift(5, 'cat-gift-one', '  Welcome aboard!  '); await gift(5, 'cat-gift-one', 'Welcome aboard!'); await gift(1, 'cat-gift-two');
    mine = await me(cat);
    check('a gift says what was typed, once, and nothing of what it was for', [mine.notes.map(n => [n.n, n.words, n.welcome]), JSON.stringify(mine).includes('secret')],
      [[[5, 'Welcome aboard!', false], [1, '', false]], false]);
    await gift(-2, 'cat-minus-one');
    check('taking back says nothing', [(await me(cat)).bones.paid, (await me(cat)).notes.length], [4, 2]);
    check('and takes no message', [(await gift(-2, 'cat-minus-two', 'sorry')).status, (await me(cat)).bones.paid], [400, 4]);

    r = await ask('list');
    check('everyone is counted', r.data.count.everyone, (await rows('SELECT * FROM accounts')).length);
    await call('POST', '/out', { session: cat });
    clock += 6 * DAY;
    const week = (await ask('list')).data.count.week;
    clock += 2 * DAY;
    await me(bob);
    check('and who was here this week, signed out since or not', [week >= 5, (await ask('list')).data.count.week], [true, 1]);

    check('you cannot delete yourself', (await ask('remove', { email: 'second@example.ca' })).status, 400);
    check('nor can anyone but the owner', (await call('POST', '/admin/remove', { session: bob, body: { email: 'ann@example.ca' } })).status, 403);
    const annId = (await rows("SELECT id FROM accounts WHERE email = 'ann@example.ca'"))[0].id;
    await call('POST', '/link', { body: { email: 'ann@example.ca' }, ip: '9.9.9.6' });
    check('deleted', (await ask('remove', { email: 'Ann@example.ca' })).status, 200);
    const left = [];
    for (const table of ['sessions', 'purses', 'ledger', 'notes']) left.push((await rows(`SELECT * FROM ${table} WHERE account_id = ${annId}`)).length);
    for (const table of ['accounts', 'links']) left.push((await rows(`SELECT * FROM ${table} WHERE email = 'ann@example.ca'`)).length);
    check('nothing of theirs is left', [left, (await call('GET', '/me', { session: ann })).status], [[0, 0, 0, 0, 0, 0], 401]);
    check('and nobody else lost anything', (await me(bob)).bones.paid, 25);
    env.WELCOME_FIRST = '0';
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
