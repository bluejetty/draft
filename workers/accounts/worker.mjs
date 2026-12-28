// ROUGH DRAFTER ACCOUNTS -- the Cloudflare Worker behind SIGN IN.
//
// jb, 18 Dec 2026: "in the future we will need to add 'user signin' to the
// program so their bones can stay linked to the email they sign in with", and
// 26 Dec: "yes email linked (no password)". The plan is
// RD-DOCUMENTS/BOARD-sign-in-and-the-bone-ledger.md; this is its step 1, who
// you are, step 2, your bones, and step 3, jb's page for handing them out.
//
// THIS FILE IS NOT RUN BY THE SITE. jb pastes it into the Cloudflare dashboard
// (Workers & Pages -> roughdrafter-accounts -> Edit code); the steps are in
// README.md beside it. Change it here first, then paste.
//
// WHAT IT ANSWERS
//   POST /link  {email}   mail a sign-in link. Nobody is signed in yet.
//   POST /enter {token}   the link's token, once, within 15 minutes ->
//                         {session, email, bones}. The first time makes the
//                         account, with 10 free bones.
//   GET  /me              {email, bones, notes} for a session, or 401
//   POST /spend {spends}  take bones: [{ref, n, why}] -> {bones}
//   POST /read  {id}      that note has been seen; it is not sent again
//   POST /out             end this session
//   POST /admin/list      everyone, and what they hold      } only for an
//   POST /admin/look      {email} one person, with history  } address in
//   POST /admin/give      {email, n, why, words, ref} paid  } ADMIN_EMAIL
//   POST /admin/out       {email} sign them out everywhere  }
//   POST /admin/remove    {email} delete the account        }
//   POST /admin/lock      the owner's key for customer copies }
//   POST /out-everywhere  end every session this account has
// A session goes in "Authorization: Bearer ...".
//
// TWO POTS (jb, 18 and 26 Dec 2026). FREE refills one an hour up to 10. PAID
// never refills and never runs out by itself; spent is gone. A spend takes the
// free ones first. `bones` is {free, paid, cap, since, rev}: since is how long
// ago the last free one landed, rev counts the changes so a page can tell an
// old answer from a new one.
//
// THE PAGE HAS ALREADY DONE THE THING when a spend arrives (account.js: it
// checks its own copy and never makes a drafter wait on the internet), so a
// spend is never refused here. If two computers spent the same last bone, it
// takes what is left. `ref` names one spend: sent twice, it counts once.
//
// A SESSION AND NOT A COOKIE. The board asked for an HttpOnly cookie on this
// Worker's address, but workers.dev is another site to roughdrafter.com, so it
// is a third-party cookie: Brave and Safari drop those, and jb drafts in Brave.
// The page keeps the session itself, and being a header it cannot be sent by
// another site's page behind the drafter's back.
//
// NOTHING HERE CAN SIGN ANYONE IN IF IT LEAKS: link tokens and sessions are
// stored only as SHA-256 hashes, and there are no passwords to store.
//
// BINDINGS: DB (a D1 database; the tables make themselves), RESEND_KEY
// (secret), ADMIN_EMAIL (who may hand out bones; kept there and not here, as
// this file is public), WELCOME_FIRST (optional, how many people get the
// welcome gift, 20 if not set, 0 to stop), MAIL_FROM (who the mail is from), ALLOWED_ORIGINS (optional, extra
// sites, comma separated).

const LINK_MS = 15 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const SESSION_MS = 60 * DAY_MS;            // since the last visit, not since signing in
const LINKS_PER_ADDRESS = 5;               // an hour, so nobody's inbox is flooded
const LINKS_PER_CALLER = 20;               // an hour, one connection, any addresses
const MAX_BODY = 16384;
const DEFAULT_FROM = 'RoughDrafter <sign-in@bluejetty.ca>';
const PAGE = '/ACCOUNT.html';
const SITES = [
  'https://roughdrafter.com', 'https://www.roughdrafter.com',
  'https://ruffdrafter.com', 'https://www.ruffdrafter.com',
  'https://draft.bluejetty.ca',
];

const FREE_CAP = 10;                       // bone-wallet.js DRIP_CAP and DRIP_MS
const SPENDS_AT_ONCE = 50;
const GIVE_AT_ONCE = 10000;
// THE FIRST TWENTY (jb, 26 Dec 2026: "maybe i should give out 25 bones
// automatically to the first 20 people who sign up ... so they can see how it
// works"). The ref has a colon, which no page's own spend may have, so nobody
// can write one of these lines but this Worker.
const WELCOME_BONES = 25;
const WELCOME_FIRST = 20;
const WELCOME_REF = 'welcome:first';

const TABLES = [
  `CREATE TABLE IF NOT EXISTS accounts (
     id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS links (
     token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, caller TEXT NOT NULL,
     created_at INTEGER NOT NULL, used_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash TEXT PRIMARY KEY, account_id INTEGER NOT NULL,
     created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS purses (
     account_id INTEGER PRIMARY KEY, free INTEGER NOT NULL, free_at INTEGER NOT NULL,
     paid INTEGER NOT NULL, rev INTEGER NOT NULL, last_ref TEXT NOT NULL)`,
  // Every bone taken or given, and by which account. The hourly free one is
  // not written down: it would be most of the table and says nothing.
  `CREATE TABLE IF NOT EXISTS ledger (
     id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, at INTEGER NOT NULL,
     change INTEGER NOT NULL, pot TEXT NOT NULL, why TEXT NOT NULL, by_account INTEGER NOT NULL,
     ref TEXT NOT NULL, UNIQUE (account_id, ref, pot))`,
  // What a gift says when its drafter is next here, until they press OK.
  `CREATE TABLE IF NOT EXISTS notes (
     id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, at INTEGER NOT NULL,
     n INTEGER NOT NULL, words TEXT NOT NULL, ref TEXT NOT NULL, read_at INTEGER,
     UNIQUE (account_id, ref))`,
  // THE KEY CUSTOMER COPIES ARE SEALED WITH (locked-copy.js; jb, 27 Dec 2026).
  // Made here by chance the first time the owner asks, and handed to nobody
  // else. NEVER EMPTY THIS TABLE: a copy sealed with a lost key stays sealed.
  // A second row is a new key; the older ones still open older copies.
  `CREATE TABLE IF NOT EXISTS locks (
     id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL, at INTEGER NOT NULL)`,
  'CREATE INDEX IF NOT EXISTS links_email ON links (email, created_at)',
  'CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account_id)',
];
const ready = new WeakSet();
const tables = async env => {
  if (ready.has(env.DB)) return;
  await env.DB.batch(TABLES.map(sql => env.DB.prepare(sql)));
  ready.add(env.DB);
};

const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
const hash = async text => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const newToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const TOKEN = /^[0-9a-f]{64}$/;
const cleanEmail = raw => {
  const email = String(raw || '').trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>"(),:;\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) ? email : null;
};
const siteOf = (request, env) => {
  const origin = request.headers.get('Origin');
  const extra = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  return origin && (SITES.includes(origin) || extra.includes(origin)) ? origin : null;
};

const mail = async (env, to, { subject, text, html }) => {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM || DEFAULT_FROM, to, subject, text, html }),
  });
  if (!res.ok) console.log(`Resend said ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.ok;
};
const mailLink = (env, email, link) => {
  const words = 'Press the link to sign in to RoughDrafter. It works once, for 15 minutes.';
  const ignore = 'If you did not ask to sign in, ignore this email. Nothing happens unless the link is pressed.';
  return mail(env, [email], {
    subject: 'Sign in to RoughDrafter',
    text: `${words}\n\n${link}\n\n${ignore}\n`,
    html: `<div style="font-family:Arial,sans-serif;font-size:16px;color:#1d1f20">
<p>${words}</p>
<p><a href="${link}" style="display:inline-block;padding:12px 22px;background:#2f5d8c;color:#ffffff;text-decoration:none;font-weight:bold">SIGN IN</a></p>
<p style="font-size:13px;color:#555555">${ignore}</p></div>`,
  });
};

export default {
  async fetch(request, env) {
    const site = siteOf(request, env);
    const headers = { Vary: 'Origin', 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
    if (site) {
      headers['Access-Control-Allow-Origin'] = site;
      headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
      headers['Access-Control-Max-Age'] = '86400';
    }
    const say = (status, body) => new Response(JSON.stringify(body), { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    // OUR OWN PAGES ONLY. The mailed link points back at the site that asked,
    // so an address nobody listed must never get that far.
    if (!site) return say(403, { error: 'This page cannot sign in here.' });
    try {
      await tables(env);
      return await answer(request, env, site, say);
    } catch (error) {
      console.log(`accounts: ${error && error.stack || error}`);
      return say(500, { error: 'Something went wrong here. Try again in a minute.' });
    }
  },
};

// WHAT AN ACCOUNT HOLDS NOW, the hourly ones counted in: whole hours land,
// the part-hour carries, and at the cap the clock waits for a spend.
async function purseOf(env, id, now) {
  const read = () => env.DB.prepare('SELECT free, free_at, paid, rev FROM purses WHERE account_id = ?').bind(id).first();
  let row = await read();
  if (!row) {
    await env.DB.prepare("INSERT OR IGNORE INTO purses VALUES (?, ?, ?, 0, 0, '')").bind(id, FREE_CAP, now).run();
    row = await read();
  }
  let { free, free_at: freeAt } = row;
  if (free < FREE_CAP) {
    const landed = Math.min(FREE_CAP - free, Math.max(0, Math.floor((now - freeAt) / HOUR_MS)));
    free += landed;
    freeAt += landed * HOUR_MS;
  }
  if (free >= FREE_CAP) freeAt = now;
  return { free, freeAt, paid: row.paid, rev: row.rev };
}
const bonesOf = (purse, now) => ({ free: purse.free, paid: purse.paid, cap: FREE_CAP, since: Math.max(0, now - purse.freeAt), rev: purse.rev });

// ONE CHANGE TO A PURSE. `plan` says what it does to the purse just read:
// { free, paid }, each a plus or a minus.
async function changeBones(env, id, { ref, why, by, plan }, now) {
  for (let go = 0; go < 8; go += 1) {
    if (await env.DB.prepare('SELECT 1 AS there FROM ledger WHERE account_id = ? AND ref = ?').bind(id, ref).first()) return;
    const purse = await purseOf(env, id, now);
    const change = plan(purse);
    // ALL OR NOTHING, and only on the purse just read: if another change got
    // in between, rev has moved, nothing here lands, and it goes round again.
    // A change of nothing still writes one line, the mark that this ref is
    // done. The purse asks for that line once more as it changes: the same
    // spend arriving twice at once can land after the look above and before
    // the purse is read, and was taken twice.
    const line = (n, pot) => env.DB.prepare(`INSERT OR IGNORE INTO ledger (account_id, at, change, pot, why, by_account, ref)
      SELECT ?, ?, ?, ?, ?, ?, ? FROM purses WHERE account_id = ? AND rev = ? AND last_ref = ?`)
      .bind(id, now, n, pot, why, by, ref, id, purse.rev + 1, ref);
    const [took] = await env.DB.batch([
      env.DB.prepare('UPDATE purses SET free = ?, free_at = ?, paid = ?, rev = rev + 1, last_ref = ? WHERE account_id = ? AND rev = ? AND NOT EXISTS (SELECT 1 FROM ledger WHERE account_id = ? AND ref = ?)')
        .bind(purse.free + change.free, purse.freeAt, purse.paid + change.paid, ref, id, purse.rev, id, ref),
      ...(change.free || !change.paid ? [line(change.free, 'free')] : []),
      ...(change.paid ? [line(change.paid, 'paid')] : []),
    ]);
    if (took.meta.changes === 1) return;
  }
  throw new Error('a purse too busy to change');
}
const takeBones = (env, id, { ref, n, why }, now) => changeBones(env, id, { ref, why, by: id, plan: purse => {
  const free = Math.min(purse.free, n);
  return { free: 0 - free, paid: 0 - Math.min(purse.paid, n - free) };
} }, now);

// A GIFT AND ITS NOTE, under one ref: sent again after a lost answer, both are
// there once.
async function giveBones(env, id, { ref, n, why, words, by }, now) {
  await changeBones(env, id, { ref, why, by, plan: purse => ({ free: 0, paid: Math.max(n, 0 - purse.paid) }) }, now);
  if (n > 0) {
    await env.DB.prepare('INSERT OR IGNORE INTO notes (account_id, at, n, words, ref) VALUES (?, ?, ?, ?, ?)')
      .bind(id, now, n, words, ref).run();
  }
}
const welcomeFirst = env => {
  const set = String(env.WELCOME_FIRST ?? '').trim();
  return /^\d{1,6}$/.test(set) ? Number(set) : WELCOME_FIRST;
};
const welcomed = async env => (await env.DB.prepare('SELECT COUNT(*) AS n FROM ledger WHERE ref = ?').bind(WELCOME_REF).first()).n;
// AND A LINE TO THE OWNER (jb, 26 Dec 2026: "i'm interested in seeing when
// people sign in at the begining, later will get boring"): it stops when the
// gifts do.
async function welcome(env, id, email, site, now) {
  const first = welcomeFirst(env);
  if (await welcomed(env) >= first) return;
  await giveBones(env, id, { ref: WELCOME_REF, n: WELCOME_BONES, why: 'Welcome gift', by: id,
    words: `You're one of the first ${first} people to sign up to Rough Drafter. Thank you!` }, now);
  const given = await welcomed(env);
  if (admins(env).length) {
    await mail(env, admins(env), { subject: `New sign-up: ${given} of the first ${first}`,
      text: `${email} just signed up to RoughDrafter and got ${WELCOME_BONES} bones.\n\nThat is ${given} of the first ${first}. These emails stop after that.\n\n${site}/BONES.html\n` });
  }
}

// ── THE OWNER'S PAGE (BONES.html) ─────────────────────────────────────────
// Only for an address in ADMIN_EMAIL, and an address is only ever signed in by
// a link mailed to it.
const admins = env => String(env.ADMIN_EMAIL || '').split(',').map(cleanEmail).filter(Boolean);
const isAdmin = (env, email) => admins(env).includes(email);

async function answerAdmin(env, who, route, sent, now, say) {
  if (route === 'POST /admin/list') {
    const { results } = await env.DB.prepare(`SELECT accounts.id AS id, accounts.email AS email, MAX(sessions.last_seen) AS seen
      FROM accounts LEFT JOIN sessions ON sessions.account_id = accounts.id
      GROUP BY accounts.id ORDER BY COALESCE(seen, 0) DESC, accounts.id DESC LIMIT 100`).all();
    const people = [];
    for (const row of results) people.push({ email: row.email, seen: row.seen, bones: bonesOf(await purseOf(env, row.id, now), now) });
    // EVERYONE, and not only the hundred listed. "This week" is a visit, or
    // signing up, since a drafter who signed out again leaves no visit behind.
    const week = now - 7 * DAY_MS;
    const count = await env.DB.prepare(`SELECT COUNT(*) AS everyone, COALESCE(SUM(created_at > ? OR EXISTS (
        SELECT 1 FROM sessions WHERE sessions.account_id = accounts.id AND sessions.last_seen > ?)), 0) AS week FROM accounts`).bind(week, week).first();
    return say(200, { people, count, welcome: { given: await welcomed(env), first: welcomeFirst(env) } });
  }
  if (route === 'POST /admin/lock') {
    // One statement, so two asks at once cannot make two.
    await env.DB.prepare('INSERT INTO locks (code, at) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM locks)').bind(newToken(), now).run();
    const { results } = await env.DB.prepare('SELECT code FROM locks ORDER BY id DESC').all();
    return say(200, { codes: results.map(row => row.code) });
  }
  const email = cleanEmail(sent.email);
  const account = email && await env.DB.prepare('SELECT id, created_at FROM accounts WHERE email = ?').bind(email).first();
  if (!account) return say(404, { error: 'Nobody has signed in with that email yet. They need to sign in once first.' });
  if (route === 'POST /admin/give') {
    const { n, ref } = sent;
    if (!Number.isInteger(n) || !n || Math.abs(n) > GIVE_AT_ONCE || !/^[\w-]{8,64}$/.test(String(ref || ''))) {
      return say(400, { error: `Type a whole number of bones, up to ${GIVE_AT_ONCE}.` });
    }
    const words = String(sent.words || '').trim().slice(0, 200);
    if (n < 0 && words) return say(400, { error: 'A message only goes with bones you give, not ones you take back.' });
    // INTO THE PAID POT. A minus takes back, never below nothing.
    await giveBones(env, account.id, { ref, n, why: String(sent.why || '').trim().slice(0, 80), words, by: who.id }, now);
  } else if (route === 'POST /admin/out') {
    await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?').bind(account.id).run();
  } else if (route === 'POST /admin/remove') {
    // WHAT PRIVACY.html PROMISES: everything held under that address, gone.
    if (account.id === who.id) return say(400, { error: 'That is your own account.' });
    await env.DB.batch([
      ...['sessions', 'purses', 'ledger', 'notes'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE account_id = ?`).bind(account.id)),
      env.DB.prepare('DELETE FROM links WHERE email = ?').bind(email),
      env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(account.id),
    ]);
    return say(200, { ok: true });
  } else if (route !== 'POST /admin/look') return say(404, { error: 'Nothing here.' });
  const { n: places } = await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions WHERE account_id = ? AND last_seen > ?')
    .bind(account.id, now - SESSION_MS).first();
  const { results: history } = await env.DB.prepare(`SELECT ledger.at AS at, ledger.change AS change, ledger.pot AS pot, ledger.why AS why,
      ledger.ref AS ref, ledger.by_account <> ledger.account_id OR ledger.change > 0 AS given
    FROM ledger WHERE ledger.account_id = ? ORDER BY ledger.id DESC LIMIT 200`).bind(account.id).all();
  return say(200, { email, since: account.created_at, places, bones: bonesOf(await purseOf(env, account.id, now), now), history });
}

async function answer(request, env, site, say) {
  const now = env.NOW ? env.NOW() : Date.now();
  const route = `${request.method} ${new URL(request.url).pathname}`;
  const one = (sql, ...values) => env.DB.prepare(sql).bind(...values).first();
  const run = (sql, ...values) => env.DB.prepare(sql).bind(...values).run();
  const body = async () => {
    const text = await request.text();
    if (text.length > MAX_BODY) return {};
    try { return JSON.parse(text) || {}; } catch { return {}; }
  };

  if (route === 'POST /link') {
    const email = cleanEmail((await body()).email);
    if (!email) return say(400, { error: 'That does not look like an email address.' });
    const caller = await hash(request.headers.get('CF-Connecting-IP') || 'unknown');
    const since = now - HOUR_MS;
    await run('DELETE FROM links WHERE created_at < ?', now - DAY_MS);
    await run('DELETE FROM sessions WHERE last_seen <= ?', now - SESSION_MS);
    const to = await one('SELECT COUNT(*) AS n FROM links WHERE email = ? AND created_at > ?', email, since);
    const by = await one('SELECT COUNT(*) AS n FROM links WHERE caller = ? AND created_at > ?', caller, since);
    if (to.n >= LINKS_PER_ADDRESS || by.n >= LINKS_PER_CALLER) {
      return say(429, { error: 'That is a lot of links in an hour. Use the newest one, or try again later.' });
    }
    const token = newToken();
    // COUNTED BEFORE IT IS MAILED, and left counted if the mail fails.
    await run('INSERT INTO links (token_hash, email, caller, created_at) VALUES (?, ?, ?, ?)',
      await hash(token), email, caller, now);
    // After the #, which a browser never sends to any server or log.
    if (!(await mailLink(env, email, `${site}${PAGE}#link=${token}`))) {
      return say(502, { error: 'The email could not be sent. Try again in a few minutes.' });
    }
    return say(200, { ok: true });
  }

  if (route === 'POST /enter') {
    const { token } = await body();
    const stale = () => say(410, { error: 'That link has been used or is more than 15 minutes old. Ask for a new one.' });
    if (!TOKEN.test(String(token || ''))) return stale();
    const key = await hash(token);
    // ONE STATEMENT DECIDES, so two presses at once cannot both get in.
    const took = await run('UPDATE links SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND created_at > ?',
      now, key, now - LINK_MS);
    if (took.meta.changes !== 1) return stale();
    const { email } = await one('SELECT email FROM links WHERE token_hash = ?', key);
    const made = await run('INSERT OR IGNORE INTO accounts (email, created_at) VALUES (?, ?)', email, now);
    const account = await one('SELECT id FROM accounts WHERE email = ?', email);
    // A gift that will not go through must not keep anyone from signing in.
    if (made.meta.changes === 1 && !isAdmin(env, email)) {
      try { await welcome(env, account.id, email, site, now); } catch (error) { console.log(`welcome: ${error && error.stack || error}`); }
    }
    const session = newToken();
    await run('INSERT INTO sessions (token_hash, account_id, created_at, last_seen) VALUES (?, ?, ?, ?)',
      await hash(session), account.id, now, now);
    return say(200, { session, email, bones: bonesOf(await purseOf(env, account.id, now), now) });
  }

  // EVERYTHING BELOW IS FOR SOMEONE SIGNED IN.
  const adminRoute = route.startsWith('POST /admin/');
  if (!adminRoute && !['GET /me', 'POST /spend', 'POST /read', 'POST /out', 'POST /out-everywhere'].includes(route)) return say(404, { error: 'Nothing here.' });
  const sent = (/^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('Authorization') || '') || [])[1];
  const key = sent && await hash(sent);
  const who = key && await one(`SELECT sessions.account_id AS id, sessions.last_seen AS seen, accounts.email AS email
    FROM sessions JOIN accounts ON accounts.id = sessions.account_id
    WHERE sessions.token_hash = ? AND sessions.last_seen > ?`, key, now - SESSION_MS);
  if (!who) return say(401, { error: 'Not signed in.' });
  if (route === 'POST /out') {
    await run('DELETE FROM sessions WHERE token_hash = ?', key);
    return say(200, { ok: true });
  }
  if (route === 'POST /out-everywhere') {
    await run('DELETE FROM sessions WHERE account_id = ?', who.id);
    return say(200, { ok: true });
  }
  if (adminRoute) {
    if (!isAdmin(env, who.email)) return say(403, { error: 'This page is only for the owner of RoughDrafter.' });
    return answerAdmin(env, who, route, await body(), now, say);
  }
  // The 60 days start again on each visit; written down once an hour at most.
  if (now - who.seen > HOUR_MS) await run('UPDATE sessions SET last_seen = ? WHERE token_hash = ?', now, key);
  if (route === 'POST /spend') {
    const { spends } = await body();
    for (const spend of Array.isArray(spends) ? spends.slice(0, SPENDS_AT_ONCE) : []) {
      const { ref, n, why } = spend || {};
      if (!/^[\w-]{8,64}$/.test(String(ref || '')) || !Number.isInteger(n) || n < 1 || n > 1000) continue;
      await takeBones(env, who.id, { ref, n, why: String(why || '').slice(0, 40) }, now);
    }
  }
  if (route === 'POST /read') {
    const { id } = await body();
    if (Number.isInteger(id)) await run('UPDATE notes SET read_at = ? WHERE id = ? AND account_id = ? AND read_at IS NULL', now, id, who.id);
  }
  const { results: unread } = await env.DB.prepare('SELECT id, n, words, ref FROM notes WHERE account_id = ? AND read_at IS NULL ORDER BY id LIMIT 10').bind(who.id).all();
  return say(200, { email: who.email, bones: bonesOf(await purseOf(env, who.id, now), now),
    notes: unread.map(({ ref, ...note }) => ({ ...note, welcome: ref === WELCOME_REF })),
    ...(isAdmin(env, who.email) ? { admin: true } : {}) });
}
