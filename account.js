// WHO IS SIGNED IN (jb, 26 Dec 2026: "yes email linked (no password)").
//
// The browser's half of workers/accounts/worker.mjs. The session the emailed
// link brings back is kept here, per site and per browser, and sent as a
// header; the Worker says why it is not a cookie. SIGNING IN IS A BONUS, NEVER
// A GATE: every page works the same with nobody signed in, so nothing here
// throws and an unreachable server is `unsure`, not signed out.
(() => {
  const API = 'https://roughdrafter-accounts.bluejetty.workers.dev';
  const KEY = 'draft-account';

  const held = () => {
    try {
      const kept = JSON.parse(localStorage.getItem(KEY) || 'null');
      return kept && kept.session && kept.email ? kept : null;
    } catch { return null; }
  };
  const keep = kept => {
    try {
      if (kept) localStorage.setItem(KEY, JSON.stringify(kept)); else localStorage.removeItem(KEY);
      return true;
    } catch { return false; }
  };
  // ── THE ACCOUNT'S BONES, as this browser last heard of them ────────────
  // { email, free, freeAt, paid, cap, rev, pending: [{ ref, n, why }] }.
  // bone-wallet.js counts from this, so a press never waits on the internet:
  // a spend goes into `pending`, comes off the count at once, and is sent
  // until the server has it. A purse we have not heard of yet is null, and
  // the browser's own bones carry on until it is known.
  const BONES_KEY = 'draft-account-bones';
  const record = () => {
    try {
      const kept = JSON.parse(localStorage.getItem(BONES_KEY) || 'null');
      return kept && kept.email && Array.isArray(kept.pending) ? kept : null;
    } catch { return null; }
  };
  const write = kept => {
    try {
      if (kept) localStorage.setItem(BONES_KEY, JSON.stringify(kept)); else localStorage.removeItem(BONES_KEY);
      return true;
    } catch { return false; }
  };
  // ── THE OWNER (jb, 27 Dec 2026: "i guess i don't need those passwords
  // anymore now with the logins"): { email, codes }, kept while the server
  // says this address is the owner's. It shows ONLINE, BINDER and PROJECTS in
  // place of a code on the NOTES pad, and `codes` are the keys customer copies
  // are sealed with (locked-copy.js), newest first. Kept here so both work
  // with no internet. Showing a button is all it does by itself: the server
  // and the upload password are what let anyone in.
  const OWNER_KEY = 'draft-account-owner';
  const owned = () => {
    try {
      const kept = JSON.parse(localStorage.getItem(OWNER_KEY) || 'null'), mine = held();
      return kept && mine && kept.email === mine.email && Array.isArray(kept.codes) ? kept : null;
    } catch { return null; }
  };
  const own = kept => {
    const next = kept ? JSON.stringify(kept) : null;
    try {
      if (localStorage.getItem(OWNER_KEY) === next) return;
      if (next) localStorage.setItem(OWNER_KEY, next); else localStorage.removeItem(OWNER_KEY);
    } catch { return; }
    // What shows and hides by the pad's codes listens to this one.
    window.dispatchEvent(new Event('draft-pad-changed'));
  };
  const askOwner = async mine => {
    if (!owned()) own({ email: mine.email, codes: [] });
    if (owned()?.codes.length) return;
    const r = await ask('POST', '/admin/lock');
    if (held()?.session !== mine.session || r.status !== 200 || !Array.isArray(r.data.codes)) return;
    own({ email: mine.email, codes: r.data.codes.filter(code => /^[0-9a-f]{64}$/.test(code)) });
  };
  const changed = () => window.dispatchEvent(new Event('draft-bones-changed'));
  const purse = () => {
    const mine = held(), kept = mine && record();
    return kept && kept.email === mine.email ? kept : null;
  };
  // The server's answer in, and the spends it has counted out of the queue.
  // Two tabs' answers can land out of order: the lower rev is the older one.
  const take = (bones, email, counted = []) => {
    if (!bones || !Number.isFinite(bones.free) || !Number.isFinite(bones.paid)) return;
    const was = record()?.email === email ? record() : { pending: [] };
    const pending = was.pending.filter(s => !counted.includes(s.ref));
    const now = was.rev > bones.rev ? {} : { free: bones.free, freeAt: Date.now() - bones.since, paid: bones.paid, cap: bones.cap, rev: bones.rev };
    write({ ...was, ...now, email, pending });
    changed();
  };
  // Signed out here. Spends the server never heard about wait for the next
  // sign-in; otherwise nothing of the account is left behind.
  const forget = () => {
    keep(null);
    own(null);
    tell([]);
    if (!record()?.pending.length) write(null);
    changed();
  };

  // { status, data }; status 0 when the server could not be reached.
  const ask = async (method, path, body) => {
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    const mine = held();
    if (mine) headers.Authorization = `Bearer ${mine.session}`;
    try {
      const res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined, keepalive: path === '/spend' || path === '/read' });
      return { status: res.status, data: await res.json().catch(() => ({})) };
    } catch { return { status: 0, data: { error: 'The sign-in server could not be reached. Check your internet and try again.' } }; }
  };
  const said = r => ({ ok: r.status === 200, error: r.status === 200 ? '' : (r.data.error || 'That did not work. Try again in a minute.') });

  const askLink = async email => said(await ask('POST', '/link', { email }));
  const enter = async token => {
    const r = await ask('POST', '/enter', { token });
    if (r.status === 200 && !keep({ session: r.data.session, email: r.data.email })) {
      return { ok: false, error: 'This browser is not letting the page remember you. A private window can do that.' };
    }
    if (r.status === 200) take(r.data.bones, r.data.email);
    // `dead`: used or too old, so pressing it again is no use.
    return { ...said(r), dead: r.status === 410 };
  };
  // ── A GIFT SAYS SO (jb, 26 Dec 2026: "i'll give a few guys a bone ,, and i
  // get [to] send them a message nice"). One card, the oldest first, until OK.
  // It never takes the keyboard: a drafter may be halfway along a wall.
  const read = new Set();
  const tell = (notes = []) => {
    const next = notes.find(note => !read.has(note.id));
    const up = document.querySelector('[data-gift]');
    if (up && next && up.dataset.gift === String(next.id)) return;
    up?.remove();
    if (!next || !document.body) return;
    const card = document.createElement('section');
    card.dataset.gift = next.id;
    card.setAttribute('role', 'status');
    card.style.cssText = 'position:fixed;z-index:2147483000;left:50%;top:50%;transform:translate(-50%,-50%);width:min(380px,calc(100vw - 32px));box-sizing:border-box;'
      + 'padding:22px;border:1px solid var(--edge-panel);background:linear-gradient(var(--surface-panel),var(--surface-panel)),var(--surface-page);color:var(--ink-primary);font:16px/1.5 Barlow,system-ui,sans-serif;text-align:center;overflow-wrap:anywhere';
    const line = (text, css) => {
      const p = document.createElement('p');
      p.textContent = text;
      p.style.cssText = `margin:0 0 12px;${css}`;
      card.append(p);
    };
    const bones = `${next.n}${next.welcome ? ' free' : ''} bone${next.n === 1 ? '' : 's'}`;
    if (next.words) line(next.words, '');
    line(next.welcome ? `Here are ${bones}!` : `You've been given ${bones}.`, 'font-size:20px;font-weight:600');
    line('Saving a PDF or DXF uses bones. Your count is at the bottom left of the drawing page.', 'font-size:14px;color:var(--ink-secondary)');
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.textContent = 'OK';
    ok.style.cssText = 'min-width:120px;min-height:44px;border:1px solid var(--accent);background:var(--accent);color:var(--accent-ink);font:600 17px Barlow Condensed,system-ui,sans-serif;letter-spacing:.06em;cursor:pointer';
    ok.addEventListener('click', () => {
      read.add(next.id);
      ask('POST', '/read', { id: next.id });
      tell(notes);
    });
    card.append(ok);
    document.body.append(card);
  };
  // ASK AND TELL, one at a time: the spends still waiting go up, and what the
  // account holds comes back.
  let busy = null, askedAt = 0;
  const sync = () => {
    if (!busy) busy = talk().finally(() => { busy = null; });
    return busy;
  };
  const talk = async () => {
    const mine = held();
    if (!mine) return { status: 401, data: {} };
    askedAt = Date.now();
    const spends = (purse()?.pending || []).slice(0, 50);
    const r = spends.length ? await ask('POST', '/spend', { spends }) : await ask('GET', '/me');
    if (held()?.session !== mine.session) return r;
    if (r.status === 401) forget();
    if (r.status !== 200) return r;
    take(r.data.bones, mine.email, spends.map(s => s.ref));
    if (r.data.admin) await askOwner(mine); else own(null);
    tell(r.data.notes);
    return purse()?.pending.length ? talk() : r;
  };
  // bone-wallet.js has already seen that there are enough.
  const spend = n => {
    const kept = purse();
    if (!kept) return false;
    const ref = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    const why = location.pathname.replace(/\/(index\.html)?$/, '').split('/').pop().replace(/\.html$/, '');
    if (!write({ ...kept, pending: [...kept.pending, { ref, n, why }] })) return false;
    changed();
    sync();
    return true;
  };

  // The address signed in here, asked of the server: { email, unsure }.
  const check = async () => {
    const mine = held();
    if (!mine) return { email: null, unsure: false };
    const r = await sync();
    if (r.status === 401) return { email: null, unsure: false };
    return { email: mine.email, unsure: r.status !== 200, ...(r.data.admin ? { admin: true } : {}) };
  };
  // THE OWNER'S PAGE (BONES.html): 'list', 'look', 'give', 'out' or 'remove'. The
  // Worker decides who may; here is only the asking.
  const admin = async (what, body = {}) => { const r = await ask('POST', `/admin/${what}`, body); return { ...said(r), data: r.data }; };
  // Out of this browser whatever the server says; EVERYWHERE has to reach it.
  const signOut = async () => { if (purse()?.pending.length) await sync(); await ask('POST', '/out'); forget(); return { ok: true, error: '' }; };
  const signOutEverywhere = async () => {
    if (purse()?.pending.length) await sync();
    const r = said(await ask('POST', '/out-everywhere'));
    if (r.ok) forget();
    return r;
  };

  window.DraftAccount = Object.freeze({
    API, KEY, email: () => held()?.email || null, askLink, enter, check, signOut, signOutEverywhere,
    BONES_KEY, purse, spend, sync, admin,
    OWNER_KEY, owner: () => !!owned(), lockCodes: () => owned()?.codes || [],
  });

  // A BUILD VIDEO'S REPLAY frame is a picture of the page, not a visit.
  if (new URLSearchParams(location.search).get('replay') === '1') return;

  // ── KEEPING UP: on opening, on coming back to the tab or the internet, and
  // every minute while a spend is still waiting. Nobody signed in, no calls.
  if (held()) sync();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && held() && Date.now() - askedAt > 60000) sync();
  });
  window.addEventListener('online', () => { if (held()) sync(); });
  window.setInterval(() => { if (purse()?.pending.length) sync(); }, 60000);
  // Signed in, out or spent in another tab.
  window.addEventListener('storage', event => {
    if (event.key === KEY || event.key === BONES_KEY) changed();
    if (event.key === KEY || event.key === OWNER_KEY) window.dispatchEvent(new Event('draft-pad-changed'));
  });

  // ── SIGN IN, IN THE FOOT LANE (jb's "7 free + 150"), beside REPORT A
  // PROBLEM. A tab of its own, so a drawing is never left to go and sign in.
  const mount = () => {
    const lane = document.querySelector('[data-foot-lane]');
    if (!lane || lane.querySelector('[data-account]')) return;
    const link = document.createElement('a');
    link.dataset.account = '';
    link.href = './ACCOUNT.html';
    link.target = '_blank';
    link.rel = 'noopener';
    const paint = () => {
      const mine = held(), bones = purse() && window.DraftBoneWallet?.read();
      const text = !mine ? 'SIGN IN' : !bones ? 'SIGNED IN'
        : bones.paid ? `${bones.free} FREE + ${bones.paid} BONES` : `${bones.free} FREE BONE${bones.free === 1 ? '' : 'S'}`;
      if (link.textContent !== text) link.textContent = text;
      link.title = !mine ? 'Sign in with your email, and your bones follow you to any computer. No password.'
        : `Signed in as ${mine.email}. Free bones are used first and refill one an hour, up to ${bones ? bones.cap : 10}.`;
    };
    paint();
    lane.insertBefore(link, lane.querySelector('[data-foot-note]'));
    window.addEventListener('draft-bones-changed', paint);
    window.setInterval(paint, 60000);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
