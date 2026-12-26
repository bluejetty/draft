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
  // { status, data }; status 0 when the server could not be reached.
  const ask = async (method, path, body) => {
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    const mine = held();
    if (mine) headers.Authorization = `Bearer ${mine.session}`;
    try {
      const res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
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
    // `dead`: used or too old, so pressing it again is no use.
    return { ...said(r), dead: r.status === 410 };
  };
  // The address signed in here, asked of the server: { email, unsure }.
  const check = async () => {
    const mine = held();
    if (!mine) return { email: null, unsure: false };
    const r = await ask('GET', '/me');
    if (r.status === 401) { if (held()?.session === mine.session) keep(null); return { email: null, unsure: false }; }
    return { email: mine.email, unsure: r.status !== 200 };
  };
  // Out of this browser whatever the server says; EVERYWHERE has to reach it.
  const signOut = async () => { await ask('POST', '/out'); keep(null); return { ok: true, error: '' }; };
  const signOutEverywhere = async () => {
    const r = said(await ask('POST', '/out-everywhere'));
    if (r.ok) keep(null);
    return r;
  };

  window.DraftAccount = Object.freeze({
    API, KEY, email: () => held()?.email || null, askLink, enter, check, signOut, signOutEverywhere,
  });
})();
