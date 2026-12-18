// THE PROJECTS WORKER (workers/projects/worker.mjs), run here against a
// bucket kept in memory. jb pastes that file into Cloudflare by hand and the
// cloud test container cannot reach workers.dev, so this is the only place
// its rules are checked before they go live: anyone may read a project,
// only the password may write, list or delete, names are cleaned the same
// way the viewer cleans them, and only a .draft or a SAVE AS ZIP up to 25 MB
// is taken. Each house is a folder (jb, 28 Nov 2026): the drawing plus
// files for the customer to download, which only the password can add.
//
// Run: node proto/projects-worker-harness.js
require('./harness-args.js').noFlags();
const path = require('path');
const { pathToFileURL } = require('url');

let ran = 0, failed = 0;
const check = (label, got, want) => {
  ran += 1;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { failed += 1; console.log(`  FAIL ${label}\n       got  ${JSON.stringify(got)}\n       want ${JSON.stringify(want)}`); }
  else console.log(`  ok   ${label}`);
};

// An R2 bucket as far as the worker uses one.
function fakeBucket() {
  const items = new Map();
  return {
    items,
    async get(key) {
      const it = items.get(key);
      if (!it) return null;
      return { body: it.bytes, httpMetadata: it.httpMetadata, customMetadata: it.customMetadata, size: it.bytes.length };
    },
    async put(key, bytes, opts) {
      items.set(key, { bytes: new Uint8Array(bytes), httpMetadata: opts.httpMetadata, customMetadata: opts.customMetadata });
    },
    async head(key) {
      const it = items.get(key);
      if (!it) return null;
      return { httpMetadata: it.httpMetadata, customMetadata: it.customMetadata, size: it.bytes.length, uploaded: new Date() };
    },
    // R2 takes one key or a list of up to 1000.
    async delete(keys) { [].concat(keys).forEach(k => items.delete(k)); },
    async list({ prefix }) {
      const objects = [...items.entries()].filter(([k]) => k.startsWith(prefix))
        .map(([key, it]) => ({ key, size: it.bytes.length, customMetadata: it.customMetadata, uploaded: new Date() }));
      return { objects, truncated: false };
    },
  };
}

(async () => {
  const worker = (await import(pathToFileURL(path.join(__dirname, '..', 'workers', 'projects', 'worker.mjs')).href)).default;
  // The Worker's clock (env.NOW): an hour on between calls, so the wait a
  // wrong password starts (checked on its own below) never lands on the
  // next check here.
  let clock = Date.UTC(2026, 11, 18);
  const env = { PROJECTS: fakeBucket(), UPLOAD_PASSWORD: 'hunter2-long', NOW: () => clock };
  const BASE = 'https://roughdrafter-projects.example.workers.dev';
  const call = async (method, p, { pw, body, headers = {}, origin = 'https://roughdrafter.com' } = {}) => {
    const h = { Origin: origin, ...headers };
    if (pw) h.Authorization = `Bearer ${pw}`;
    clock += 60 * 60 * 1000;
    const res = await worker.fetch(new Request(BASE + p, { method, headers: h, body }), env);
    const type = res.headers.get('Content-Type') || '';
    const data = type.includes('json') && !(method === 'GET' && (p.startsWith('/p/') || /^\/b\/[^/]+\/[^/?]+/.test(p)) && res.status === 200) ? await res.json() : new Uint8Array(await res.arrayBuffer());
    return { status: res.status, data, res };
  };
  const DRAFT = JSON.stringify({ version: 1, walls: [] });

  let r = await call('PUT', '/p/smith-house', { body: DRAFT });
  check('no password: an upload is refused', r.status, 401);
  r = await call('PUT', '/p/smith-house', { pw: 'guess', body: DRAFT });
  check('a wrong password: refused', r.status, 401);
  check('and nothing was saved', [...env.PROJECTS.items.keys()].filter(k => k.startsWith('projects/')).length, 0);

  r = await call('PUT', '/p/Smith-House', { pw: 'hunter2-long', body: DRAFT, headers: { 'X-File-Name': 'SMITH HOUSE.draft' } });
  check('the password saves it', r.status, 200);
  check('under the name in small letters', r.data.name, 'smith-house');
  check('keeping the file name', r.data.fileName, 'SMITH HOUSE.draft');

  r = await call('GET', '/p/SMITH-HOUSE', { origin: 'https://somewhere-else.example' });
  check('anyone can open it, capitals or not', r.status, 200);
  check('the file comes back byte for byte', Buffer.from(r.data).toString(), DRAFT);
  check('to any site', r.res.headers.get('Access-Control-Allow-Origin'), '*');
  check('a .draft goes out as JSON', r.res.headers.get('Content-Type'), 'application/json');

  r = await call('GET', '/p/jones');
  check('a name nobody uploaded: 404', r.status, 404);
  r = await call('GET', '/p/bad_name!');
  check('a name with other characters: 400', r.status, 400);
  r = await call('PUT', '/p/-dash-first', { pw: 'hunter2-long', body: DRAFT });
  check('a name may not start with a dash', r.status, 400);

  const zip = new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0, 0]);
  r = await call('PUT', '/p/timberhouse', { pw: 'hunter2-long', body: zip });
  check('a SAVE AS ZIP is taken', r.status, 200);
  r = await call('GET', '/p/timberhouse');
  check('and goes out as a zip', r.res.headers.get('Content-Type'), 'application/zip');
  r = await call('PUT', '/p/picture', { pw: 'hunter2-long', body: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]) });
  check('a picture is not a project', r.status, 415);
  r = await call('PUT', '/p/huge', { pw: 'hunter2-long', body: new Uint8Array(25 * 1024 * 1024 + 1).fill(0x20) });
  check('over 25 MB is refused', r.status, 413);

  r = await call('PUT', '/p/smith-house', { pw: 'hunter2-long', body: JSON.stringify({ version: 2 }) });
  r = await call('GET', '/p/smith-house');
  check('the same name again replaces it', Buffer.from(r.data).toString(), JSON.stringify({ version: 2 }));

  r = await call('GET', '/list');
  check('the list wants the password', r.status, 401);
  r = await call('GET', '/list', { pw: 'hunter2-long' });
  check('with it, every project is listed', r.data.projects.map(p => p.name).sort(), ['smith-house', 'timberhouse']);
  r = await call('GET', '/check', { pw: 'hunter2-long' });
  check('/check says yes to the password', r.status, 200);
  r = await call('GET', '/check', { pw: 'nope' });
  check('/check says no to anything else', r.status, 401);

  r = await call('DELETE', '/p/timberhouse');
  check('no password: delete refused', r.status, 401);
  r = await call('DELETE', '/p/timberhouse', { pw: 'hunter2-long' });
  check('the password deletes it', r.status, 200);
  r = await call('GET', '/p/timberhouse');
  check('and it is gone', r.status, 404);

  // ── A FOLDER FOR EACH HOUSE ──────────────────────────────────────────
  check('a drawing sits in its folder', [...env.PROJECTS.items.keys()].sort(), ['projects/smith-house/drawing']);
  // A project uploaded before folders, one loose file.
  await env.PROJECTS.put('projects/oldhouse', new TextEncoder().encode(DRAFT),
    { httpMetadata: { contentType: 'application/json' }, customMetadata: { fileName: 'OLD.draft' } });
  r = await call('GET', '/p/oldhouse');
  check('a project from before folders still opens', Buffer.from(r.data).toString(), DRAFT);
  r = await call('PUT', '/p/oldhouse', { pw: 'hunter2-long', body: JSON.stringify({ version: 3 }) });
  check('its next save moves it into a folder',
    [...env.PROJECTS.items.keys()].filter(k => k.includes('oldhouse')), ['projects/oldhouse/drawing']);

  r = await call('PUT', '/f/smith-house/PLANS SET.zip', { body: zip });
  check('a customer cannot put a file in the folder', r.status, 401);
  r = await call('PUT', '/f/smith-house/PLANS SET.zip', { pw: 'hunter2-long', body: zip });
  check('the password puts a zip in the folder', [r.status, r.data.fileName], [200, 'PLANS SET.zip']);
  r = await call('PUT', '/f/smith-house/notes.pdf', { pw: 'hunter2-long', body: '%PDF-1.4' });
  r = await call('GET', '/f/SMITH-HOUSE', { origin: 'https://somewhere-else.example' });
  check('anyone with the link sees the folder', [r.status, r.data.drawing.fileName, r.data.files.map(f => f.fileName)],
    [200, 'smith-house.draft', ['notes.pdf', 'PLANS SET.zip']]);
  r = await call('GET', '/f/smith-house/PLANS%20SET.zip');
  check('and downloads a file from it', [r.status, r.res.headers.get('Content-Disposition')],
    [200, 'attachment; filename="PLANS SET.zip"']);
  r = await call('DELETE', '/f/smith-house/notes.pdf');
  check('a customer cannot remove a file', r.status, 401);
  r = await call('GET', '/f/nobody');
  check('an empty folder name: 404', r.status, 404);
  // THE CUSTOMER'S COPY (jb, 3 Dec 2026): once it is up, only the password
  // gets the drawing.
  const COPY = JSON.stringify({ format: 'rough-3d', version: 1, view: 'abc', pack: { salt: 'a', iv: 'b', data: 'c' } });
  await call('PUT', '/p/smith-house', { pw: 'hunter2-long', body: DRAFT });
  r = await call('PUT', '/p/smith-house/view', { body: COPY });
  check('a customer cannot put up a customer copy', r.status, 401);
  r = await call('PUT', '/p/smith-house/view', { pw: 'hunter2-long', body: DRAFT });
  check('a plain drawing is not a customer copy', r.status, 415);
  r = await call('PUT', '/p/nobody-here/view', { pw: 'hunter2-long', body: COPY });
  check('no customer copy for a house that is not there', r.status, 404);
  r = await call('GET', '/p/smith-house', {});
  check('before a copy is up, the link still opens the drawing', Buffer.from(r.data).toString(), DRAFT);
  r = await call('PUT', '/p/smith-house/view', { pw: 'hunter2-long', body: COPY, headers: { 'X-File-Name': 'SMITH HOUSE.draft' } });
  check('the password puts it up', [r.status, r.data.fileName], [200, 'SMITH HOUSE.draft']);
  r = await call('GET', '/p/smith-house', { origin: 'https://somewhere-else.example' });
  check('anyone with the link now gets the customer copy', Buffer.from(r.data).toString(), COPY);
  check('under the house\'s own name', r.res.headers.get('X-File-Name'), 'SMITH HOUSE.draft');
  r = await call('GET', '/p/smith-house', { pw: 'wrong' });
  check('a wrong password gets the customer copy too', Buffer.from(r.data).toString(), COPY);
  r = await call('GET', '/p/smith-house', { pw: 'hunter2-long' });
  check('the password gets the drawing', Buffer.from(r.data).toString(), DRAFT);
  r = await call('GET', '/f/smith-house');
  check('the folder lists the customer copy as the house', r.data.drawing.size, COPY.length);
  r = await call('PUT', '/p/smith-house', { pw: 'hunter2-long', body: DRAFT, headers: { 'X-File-Name': 'smith-house.draft' } });
  r = await call('GET', '/p/smith-house', {});
  check('saving the drawing again keeps the customer copy for customers', Buffer.from(r.data).toString(), COPY);
  r = await call('GET', '/p/smith-house/other', {});
  check('nothing else under a house', r.status, 404);

  r = await call('GET', '/list', { pw: 'hunter2-long' });
  check('the list says when the customer copy went up', r.data.projects.find(p => p.name === 'smith-house').shared.length > 0, true);
  check('the list counts each folder\'s files',
    r.data.projects.filter(p => p.name === 'smith-house').map(p => [p.fileName, p.files]), [['smith-house.draft', 2]]);
  r = await call('DELETE', '/p/smith-house', { pw: 'hunter2-long' });
  check('deleting a project empties its whole folder',
    [...env.PROJECTS.items.keys()].filter(k => k.includes('smith-house')), []);

  r = await call('OPTIONS', '/list', { origin: 'https://ruffdrafter.com' });
  check('ruffdrafter.com may ask', r.res.headers.get('Access-Control-Allow-Origin'), 'https://ruffdrafter.com');
  r = await call('OPTIONS', '/list', { origin: 'https://evil.example' });
  check('another site may not', r.res.headers.get('Access-Control-Allow-Origin'), null);

  const bare = { PROJECTS: fakeBucket() };
  r = await worker.fetch(new Request(`${BASE}/check`, { headers: { Authorization: 'Bearer ' } }), bare);
  check('no password set in Cloudflare: nobody gets in, not even with a blank one', r.status, 401);

  // ── THE WAIT AFTER A WRONG PASSWORD (jb, 18 Dec 2026: "25 seconds if a
  // wrong password entered", "add 5 seconds for each additional wrong
  // password"). Its own bucket and clock, moved by hand.
  {
    let t = Date.UTC(2026, 11, 18);
    const g = { PROJECTS: fakeBucket(), UPLOAD_PASSWORD: 'hunter2-long', NOW: () => t };
    const go = async (pw, p = '/check') => {
      const res = await worker.fetch(new Request(BASE + p, { headers: { Origin: 'https://roughdrafter.com', Authorization: `Bearer ${pw}` } }), g);
      return { status: res.status, body: res.headers.get('Content-Type')?.includes('json') ? await res.json() : null };
    };
    let w = await go('1234');
    check('a wrong password: refused, and it says to wait 25 seconds', [w.status, w.body.waitSeconds], [401, 25]);
    t += 10 * 1000;
    w = await go('hunter2-long');
    check('10 seconds on: even the right password waits, 15 seconds left', [w.status, w.body.waitSeconds], [429, 15]);
    w = await go('5678');
    check('and a guess in the wait is not even tried (and adds nothing)', [w.status, w.body.waitSeconds], [429, 15]);
    t += 15 * 1000;
    w = await go('5678');
    check('the second wrong one: 30 seconds', [w.status, w.body.waitSeconds], [401, 30]);
    t += 30 * 1000;
    w = await go('9999');
    check('the third: 35 seconds', [w.status, w.body.waitSeconds], [401, 35]);
    t += 35 * 1000;
    w = await go('hunter2-long');
    check('the wait over, the right password gets in', w.status, 200);
    w = await go('0000');
    check('and the count started again: 25 seconds', [w.status, w.body.waitSeconds], [401, 25]);
    t += 25 * 1000;
    // Reading a project with a wrong password: the customer's copy, and a
    // wait, so reading cannot be used to test passwords either.
    await g.PROJECTS.put('projects/house/drawing', new TextEncoder().encode('{"levels":[]}'), { httpMetadata: { contentType: 'application/json' }, customMetadata: {} });
    let res = await worker.fetch(new Request(`${BASE}/p/house`, { headers: { Authorization: 'Bearer 1111' } }), g);
    check('a read with a wrong password still opens the house for a customer', res.status, 200);
    w = await go('hunter2-long');
    check('but starts the wait (30 seconds, the second in the day)', [w.status, w.body.waitSeconds], [429, 30]);
    t += 25 * 60 * 60 * 1000;
    w = await go('2222');
    check('a day with no wrong one forgets the count: 25 again', [w.status, w.body.waitSeconds], [401, 25]);
    check('the wait is kept outside projects/, so no list ever shows it',
      [...g.PROJECTS.items.keys()].filter(k => !k.startsWith('projects/')), ['guard/password-wait']);
  }


  // ── THE PROJECT BINDER (jb, 18 Dec 2026) ─────────────────────────────
  {
    const PW = 'hunter2-long';
    const save = (file, body, headers = {}) => call('PUT', `/b/north-point/${encodeURIComponent(file)}`, { pw: PW, body, headers });
    const V1 = JSON.stringify({ version: 1, walls: [1] });
    const V2 = JSON.stringify({ version: 1, walls: [1, 2] });
    let b = await call('GET', '/b/north-point');
    check('binder: no password, no look', b.status, 401);
    b = await call('GET', '/b/north-point', { pw: PW });
    check('binder: an empty binder is just empty', [b.status, b.data.files], [200, []]);
    b = await save('PHASE1.draft', V1, { 'X-File-Name': 'PHASE1.draft', 'X-Saved-From': 'model', 'X-Uses': '1BDph1.draft|2BDph1.draft|1BDph1.draft', 'X-Note': 'first' });
    check('binder: the first save is v1', [b.status, b.data.key, b.data.v], [200, 'phase1', 1]);
    b = await save('PHASE1.draft', V1, { 'X-File-Name': 'PHASE1.draft' });
    check('binder: saving the same again makes no new version', [b.status, b.data.v, b.data.unchanged], [200, 1, true]);
    b = await save('phase1', V2, { 'X-File-Name': 'PHASE1.draft', 'X-Saved-From': 'suites' });
    check('binder: a changed save is v2 -- v1 is still there', [b.status, b.data.v], [200, 2]);
    b = await save('PHASE1.draft', JSON.stringify({ walls: [9] }), { 'X-Based-On': '1' });
    check('binder: a save opened from v1 is told v2 is newer, and nothing is saved', [b.status, b.data.newer, b.data.latest], [409, true, 2]);
    b = await save('PHASE1.draft', JSON.stringify({ walls: [9] }), { 'X-Based-On': '1', 'X-Overwrite-Newer': 'yes' });
    check('binder: ...unless the drafter says save it anyway: v3', [b.status, b.data.v], [200, 3]);
    b = await save('notes.txt', 'just text');
    check('binder: only .draft files', b.status, 415);
    b = await call('GET', '/b/north-point', { pw: PW });
    const phase = b.data.files.find(f => f.key === 'phase1');
    check('binder: the index lists every version, newest first', phase.versions.map(v => v.v), [3, 2, 1]);
    check('binder: with the name as typed', phase.fileName, 'PHASE1.draft');
    check('binder: where each came from and its note', [phase.versions[2].savedFrom, phase.versions[2].note, phase.versions[1].savedFrom], ['model', 'first', 'suites']);
    check('binder: and the files it holds, once each', phase.versions[2].uses, ['1BDph1.draft', '2BDph1.draft']);
    b = await call('GET', '/b/north-point/phase1?v=2', { pw: PW });
    check('binder: an older version comes back byte for byte', [b.status, Buffer.from(b.data).toString(), b.res.headers.get('X-Version')], [200, V2, '2']);
    b = await call('GET', '/b/north-point/PHASE1.draft', { pw: PW });
    check('binder: no version asked is the newest', b.res.headers.get('X-Version'), '3');
    b = await call('GET', '/b/north-point/phase1', { pw: PW, origin: 'https://somewhere-else.example' });
    check('binder: another site gets no CORS pass', b.res.headers.get('Access-Control-Allow-Origin'), null);
    b = await call('GET', '/b/north-point/phase1?v=9', { pw: PW });
    check('binder: a version that is not there: 404', b.status, 404);

    b = await call('PUT', '/b/north-point/phase1/lock', { pw: PW });
    check('binder: LOCK', [b.status, b.data.locked], [200, true]);
    b = await save('PHASE1.draft', JSON.stringify({ walls: [7] }));
    check('binder: a locked file takes no new version', [b.status, b.data.locked], [423, true]);
    b = await call('DELETE', '/b/north-point/phase1', { pw: PW });
    check('binder: and cannot be deleted', b.status, 423);
    b = await call('GET', '/b/north-point', { pw: PW });
    check('binder: the index says it is locked', b.data.files[0].locked, true);
    b = await call('DELETE', '/b/north-point/phase1/lock', { pw: PW });
    check('binder: UNLOCK', [b.status, b.data.locked], [200, false]);

    b = await call('PUT', '/b/north-point/2bdph1', { pw: PW, body: V1, headers: { 'X-Restore-Version': '4', 'X-Saved-At': '2026-10-28T15:00:00Z', 'X-File-Name': '2BDph1.draft' } });
    check('binder: a backup put back keeps its own number', [b.status, b.data.v], [200, 4]);
    b = await call('PUT', '/b/north-point/2bdph1', { pw: PW, body: V2, headers: { 'X-Restore-Version': '4' } });
    check('binder: and never lands on a version already there', [b.status, b.data.skipped], [200, true]);
    b = await call('GET', '/b/north-point', { pw: PW });
    const two = b.data.files.find(f => f.key === '2bdph1');
    check('binder: its own date too', two.versions[0].savedAt, '2026-10-28T15:00:00.000Z');
    b = await save('2BDph1.draft', V2);
    check('binder: the next save after a restore follows on: v5', b.data.v, 5);

    b = await call('GET', '/list', { pw: PW });
    const row = b.data.projects.find(p => p.name === 'north-point');
    check('binder: the project list counts the binder\'s files', row && row.binder, 2);

    b = await call('DELETE', '/b/north-point/2bdph1', { pw: PW });
    check('binder: delete one file, all its versions', [b.status, b.data.removed], [200, 2]);
    await call('PUT', '/p/north-point', { pw: PW, body: DRAFT });
    b = await call('DELETE', '/b/north-point', { pw: PW });
    check('binder: delete the binder', b.status, 200);
    check('binder: ...and only the binder: the house drawing stays',
      [...env.PROJECTS.items.keys()].filter(k => k.startsWith('projects/north-point/')), ['projects/north-point/drawing']);
  }

  console.log(failed ? `\n  ${failed} of ${ran} checks FAILED\n` : `\n  ${ran} checks passed\n`);
  process.exit(failed ? 1 : 0);
})();
