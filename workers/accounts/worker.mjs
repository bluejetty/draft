// ROUGH DRAFTER ACCOUNTS -- the Cloudflare Worker behind SIGN IN.
//
// jb, 18 Dec 2026: "in the future we will need to add 'user signin' to the
// program so their bones can stay linked to the email they sign in with", and
// 26 Dec: "yes email linked (no password)". The plan is
// RD-DOCUMENTS/BOARD-sign-in-and-the-bone-ledger.md; this is its step 1, who
// you are. The bones themselves come in step 2.
//
// THIS FILE IS NOT RUN BY THE SITE. jb pastes it into the Cloudflare dashboard
// (Workers & Pages -> roughdrafter-accounts -> Edit code); the steps are in
// README.md beside it. Change it here first, then paste.
//
// WHAT IT ANSWERS
//   POST /link  {email}   mail a sign-in link. Nobody is signed in yet.
//   POST /enter {token}   the link's token, once, within 15 minutes ->
//                         {session, email}. The first time makes the account.
//   GET  /me              {email} for a session, or 401
//   POST /out             end this session
//   POST /out-everywhere  end every session this account has
// A session goes in "Authorization: Bearer ...".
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
// (secret), MAIL_FROM (who the mail is from), ALLOWED_ORIGINS (optional, extra
// sites, comma separated).

const LINK_MS = 15 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const SESSION_MS = 60 * DAY_MS;            // since the last visit, not since signing in
const LINKS_PER_ADDRESS = 5;               // an hour, so nobody's inbox is flooded
const LINKS_PER_CALLER = 20;               // an hour, one connection, any addresses
const MAX_BODY = 2048;
const DEFAULT_FROM = 'RoughDrafter <sign-in@bluejetty.ca>';
const PAGE = '/ACCOUNT.html';
const SITES = [
  'https://roughdrafter.com', 'https://www.roughdrafter.com',
  'https://ruffdrafter.com', 'https://www.ruffdrafter.com',
  'https://draft.bluejetty.ca',
];

const TABLES = [
  `CREATE TABLE IF NOT EXISTS accounts (
     id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS links (
     token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, caller TEXT NOT NULL,
     created_at INTEGER NOT NULL, used_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash TEXT PRIMARY KEY, account_id INTEGER NOT NULL,
     created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL)`,
  'CREATE INDEX IF NOT EXISTS links_email ON links (email, created_at)',
  'CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account_id)',
];
const ready = new WeakSet();
const tables = async env => {
  if (ready.has(env.DB)) return;
  for (const sql of TABLES) await env.DB.prepare(sql).run();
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

const mailLink = async (env, email, link) => {
  const words = 'Press the link to sign in to RoughDrafter. It works once, for 15 minutes.';
  const ignore = 'If you did not ask to sign in, ignore this email. Nothing happens unless the link is pressed.';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM || DEFAULT_FROM,
      to: [email],
      subject: 'Sign in to RoughDrafter',
      text: `${words}\n\n${link}\n\n${ignore}\n`,
      html: `<div style="font-family:Arial,sans-serif;font-size:16px;color:#1d1f20">
<p>${words}</p>
<p><a href="${link}" style="display:inline-block;padding:12px 22px;background:#2f5d8c;color:#ffffff;text-decoration:none;font-weight:bold">SIGN IN</a></p>
<p style="font-size:13px;color:#555555">${ignore}</p></div>`,
    }),
  });
  if (!res.ok) console.log(`Resend said ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.ok;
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
    await run('INSERT OR IGNORE INTO accounts (email, created_at) VALUES (?, ?)', email, now);
    const account = await one('SELECT id FROM accounts WHERE email = ?', email);
    const session = newToken();
    await run('INSERT INTO sessions (token_hash, account_id, created_at, last_seen) VALUES (?, ?, ?, ?)',
      await hash(session), account.id, now, now);
    return say(200, { session, email });
  }

  // EVERYTHING BELOW IS FOR SOMEONE SIGNED IN.
  if (!['GET /me', 'POST /out', 'POST /out-everywhere'].includes(route)) return say(404, { error: 'Nothing here.' });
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
  // The 60 days start again on each visit; written down once an hour at most.
  if (now - who.seen > HOUR_MS) await run('UPDATE sessions SET last_seen = ? WHERE token_hash = ?', now, key);
  return say(200, { email: who.email });
}
