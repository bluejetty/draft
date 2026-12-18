// ROUGH 3D PROJECTS -- the Cloudflare Worker behind roughdrafter.com/viewer/NAME.
//
// jb, 28 Nov 2026: "a filename directory where i can put the file for a
// project and a user can type in https://roughdrafter.com/viewer/PROJECT_NAME
// and it will open their file directly in the viewer", and "drop files into
// the REPO directly from the website", kept "kindof 'secret' so only i can
// upload". The files live in a Cloudflare R2 bucket, not in the repo, so an
// upload is live the second it lands and never waits on a site rebuild.
//
// THIS FILE IS NOT RUN BY THE SITE. jb pastes it into the Cloudflare
// dashboard (Workers & Pages -> roughdrafter-projects -> Edit code); the
// steps are in README.md beside it. It is kept in the repo so it is never
// lost the way the mail worker's code was. Change it here first, then paste.
//
// A FOLDER FOR EACH HOUSE (jb, 28 Nov 2026: "can we arrange a FILE for each
// house project i mean a folder for each project", "i can store zips and
// also have a viewer area in there for them"). In the bucket:
//   projects/NAME/drawing        the house itself, what /viewer/NAME opens
//                                and what MODEL's SAVE ONLINE replaces
//   projects/NAME/files/FILE     anything else for that house: zips, PDFs,
//                                photos, for the customer to download
// A project uploaded before folders (projects/NAME, one loose file) still
// opens; its next save moves it into the folder.
//
// THE CUSTOMER'S COPY (jb, 3 Dec 2026: "later on i won't want the customer
// to get the DRAFT file"). Beside the drawing a folder can hold
//   projects/NAME/view           the 3D page's customer copy (locked-copy.js:
//                                the house built, the drawing sealed with
//                                the drafter's pad code)
// Once a house has one, the link hands out only that: the drawing itself
// needs the password. A house with no customer copy yet still opens its
// drawing for anyone, as before, until one is put up.
//
// WHAT IT ANSWERS
//   GET    /p/NAME        the customer copy to anyone; the drawing with the
//                        password (or to anyone while there is no copy)
//   PUT    /p/NAME        save the drawing (password) -- saving again replaces it
//   PUT    /p/NAME/view   put up the customer copy (password)
//   DELETE /p/NAME        remove the whole folder (password)
//   GET    /f/NAME        what is in the folder: the drawing and the files, to anyone
//   GET    /f/NAME/FILE   one file from the folder, as a download, to anyone
//   PUT    /f/NAME/FILE   add or replace a file in the folder (password)
//   DELETE /f/NAME/FILE   remove one file (password)
//   GET    /list          every project: name, size, when, file name, files,
//                        shared (when its customer copy went up) (password)
//   GET    /check         is this password right? (password)
//
// THE PROJECT BINDER (jb, 18 Dec 2026), every route password only:
//   GET    /b/NAME              every file in the binder and all its versions
//   GET    /b/NAME/FILE         the newest version (?v=N for an older one)
//   PUT    /b/NAME/FILE         save a NEW version -- never replaces one
//   DELETE /b/NAME/FILE         the file and all its versions (not if locked)
//   PUT    /b/NAME/FILE/lock    lock it: no new versions, no delete
//   DELETE /b/NAME/FILE/lock    unlock it
//   DELETE /b/NAME              the whole binder (the page makes a backup first)
// See the binder note further down, and binder/README.md.
// The password is the secret UPLOAD_PASSWORD, sent as "Authorization: Bearer ...".
//
// The bucket is bound as PROJECTS. Names are letters, digits and dashes,
// capitals not counted (jb, 28 Nov 2026), up to 64. Files up to 25 MB
// (jb: "i think that should be enough"), a .draft (JSON) or a SAVE AS ZIP.

const MAX_BYTES = 25 * 1024 * 1024;
const NAME = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const SITES = [
  'https://roughdrafter.com', 'https://www.roughdrafter.com',
  'https://ruffdrafter.com', 'https://www.ruffdrafter.com',
  // jb's own address for the same site (18 Dec 2026, the SUITE PLANNER's
  // SAVE ONLINE from draft.bluejetty.ca/suites/).
  'https://draft.bluejetty.ca',
];

const cleanName = raw => {
  const name = String(raw || '').trim().toLowerCase();
  return NAME.test(name) ? name : null;
};

// Where things sit in the bucket (see the folder note at the top).
const legacyKeyOf = name => `projects/${name}`;
const drawingKeyOf = name => `projects/${name}/drawing`;
const viewKeyOf = name => `projects/${name}/view`;
// A customer copy is a .draft that starts {"format":"rough-3d" (locked-copy.js
// writes format first).
const isCustomerCopy = bytes => new TextDecoder().decode(bytes.subarray(0, 40)).replace(/\s+/g, '').startsWith('{"format":"rough-3d"');
const filesPrefixOf = name => `projects/${name}/files/`;
// A file name in a folder: letters, digits, spaces, dots, dashes, brackets
// and underscores, up to 120, no leading dot. Capitals are kept.
const cleanFileName = raw => {
  const n = String(raw || '').replace(/[^\w.\- ()]+/g, '').replace(/^[.\s]+/, '').trim().slice(0, 120);
  return n || null;
};
const contentTypeOf = fileName => {
  const ext = (/\.([a-z0-9]+)$/i.exec(fileName) || [])[1];
  return ({
    zip: 'application/zip', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg',
    jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', txt: 'text/plain; charset=utf-8',
    draft: 'application/json', json: 'application/json', dxf: 'application/dxf',
    glb: 'model/gltf-binary', obj: 'text/plain; charset=utf-8', stl: 'model/stl',
  })[String(ext || '').toLowerCase()] || 'application/octet-stream';
};
// The drawing: in the folder, or the loose file from before folders.
const getDrawing = async (env, name) =>
  (await env.PROJECTS.get(drawingKeyOf(name))) || (await env.PROJECTS.get(legacyKeyOf(name)));
const headDrawing = async (env, name) =>
  (await env.PROJECTS.head(drawingKeyOf(name))) || (await env.PROJECTS.head(legacyKeyOf(name)));
// Every key under a prefix, page by page.
const listAll = async (env, prefix) => {
  const out = [];
  let cursor;
  do {
    const page = await env.PROJECTS.list({ prefix, cursor, include: ['customMetadata'] });
    out.push(...page.objects);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return out;
};
const whenOf = o => (o.customMetadata && o.customMetadata.uploadedAt) || (o.uploaded ? new Date(o.uploaded).toISOString() : '');
const readBody = async request => {
  const said = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(said) && said > MAX_BYTES) return null;
  const bytes = new Uint8Array(await request.arrayBuffer());
  return bytes.length > MAX_BYTES ? null : bytes;
};

// Who may call the password routes from a browser: the two sites, any
// extra origin listed in the ALLOWED_ORIGINS variable (comma separated),
// and a page on this computer for testing. GET /p/NAME is open to all.
const allowedOrigin = (origin, env) => {
  if (!origin) return null;
  const extra = String((env && env.ALLOWED_ORIGINS) || '').split(',').map(s => s.trim()).filter(Boolean);
  if (SITES.includes(origin) || extra.includes(origin)) return origin;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
  return null;
};

const cors = (request, env, open) => {
  const origin = request.headers.get('Origin');
  const allow = open ? '*' : allowedOrigin(origin, env);
  const h = {
    'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-File-Name, X-Saved-From, '
      + 'X-Note, X-Uses, X-Based-On, X-Overwrite-Newer, X-Restore-Version, X-Saved-At',
    'Access-Control-Expose-Headers': 'X-File-Name, X-Uploaded, X-Version, X-Saved, X-Saved-From',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (allow) h['Access-Control-Allow-Origin'] = allow;
  return h;
};

const json = (body, status, headers) => new Response(JSON.stringify(body), {
  status, headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

// The password check, in the same time whatever is typed: both sides are
// hashed first, then every byte compared.
// ── A WAIT AFTER A WRONG PASSWORD (jb, 18 Dec 2026) ─────────────────────
//
// "is there a way to slow down the program when a password is entered so a
// computer can['t] test a bunch of passwords really fast, like have a 25
// second delay after a password is entered before next attempt allowed" --
// "25 seconds if a wrong password entered" -- "maybe add 5 seconds for each
// additional wrong password".
//
// After a wrong password, NO password is tried for 25 seconds -- the right
// one included, from anywhere -- then 30 after the next wrong one, 35 after
// the next... A right password clears the count, and so does a day with no
// wrong one. It is one wait for everyone, not per computer, so many
// computers guessing at once gain nothing; the price is that someone
// guessing makes jb wait too. Kept in the bucket beside the projects
// (outside projects/, so /list never shows it), on the object's metadata.
//
// A wait slows guessing, it does not stop it: a 4-digit password still
// falls in days at 25+ seconds a try. A longer password is what puts it out
// of reach; the two together are the lock.
const GUARD_KEY = 'guard/password-wait';
const FIRST_WAIT_S = 25;
const MORE_WAIT_S = 5;
const FORGET_MS = 24 * 60 * 60 * 1000;
const nowOf = env => (env && typeof env.NOW === 'function' ? env.NOW() : Date.now());
const guardOf = async env => {
  try {
    const o = await env.PROJECTS.head(GUARD_KEY);
    const m = (o && o.customMetadata) || {};
    return { streak: Number(m.streak) || 0, until: Number(m.until) || 0, last: Number(m.last) || 0 };
  } catch (e) { return { streak: 0, until: 0, last: 0 }; }
};
// { ok } -- or { ok: false, waitS } while a wait is on (the password is not
// even looked at), or { ok: false, wrong: true, waitS } for a wrong one.
async function checkPassword(request, env) {
  const got = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!got) return { ok: false };
  const now = nowOf(env);
  const g = await guardOf(env);
  if (now < g.until) return { ok: false, waitS: Math.ceil((g.until - now) / 1000) };
  if (await passwordOk(request, env)) {
    if (g.streak) await env.PROJECTS.delete(GUARD_KEY);
    return { ok: true };
  }
  const streak = (now - g.last > FORGET_MS ? 0 : g.streak) + 1;
  const waitS = FIRST_WAIT_S + MORE_WAIT_S * (streak - 1);
  await env.PROJECTS.put(GUARD_KEY, new Uint8Array(0), {
    customMetadata: { streak: String(streak), until: String(now + waitS * 1000), last: String(now) },
  });
  return { ok: false, wrong: true, waitS };
}
const refused = (pw, headers) => (pw.waitS && !pw.wrong
  ? json({ error: `Too many wrong passwords. Wait ${pw.waitS} seconds and try again.`, waitSeconds: pw.waitS }, 429, headers)
  : json({ error: pw.wrong ? `Wrong password. Wait ${pw.waitS} seconds before the next try.` : 'Wrong password.',
    ...(pw.waitS ? { waitSeconds: pw.waitS } : {}) }, 401, headers));

async function passwordOk(request, env) {
  const want = String((env && env.UPLOAD_PASSWORD) || '');
  if (!want) return false;
  const got = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([got, want].map(s => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// A .draft is JSON (starts with '{' after any spaces); a SAVE AS ZIP starts PK.
const kindOf = bytes => {
  if (bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b) return 'zip';
  for (let i = 0; i < Math.min(bytes.length, 64); i++) {
    const c = bytes[i];
    if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d || c === 0xef || c === 0xbb || c === 0xbf) continue;
    return c === 0x7b ? 'draft' : null;
  }
  return null;
};

// ── THE PROJECT BINDER ──────────────────────────────────────────────────
//
// jb, 18 Dec 2026, after saving a full plan over PHASE1 by accident: "maybe
// we could create a completely seperate program that could keep a large set
// of files like this organized and protected", kept online, "but we should
// allow the user to save a backup on their comupter whenever they want too".
//
// A binder sits in the house's own folder, beside its drawing:
//   projects/NAME/binder/FILE/v000001     each saved version, never replaced
//   projects/NAME/binder/FILE/v000002     ...
//   projects/NAME/binder/FILE/locked      there while the file is locked
// FILE is the file's name made safe (PHASE1.draft -> phase1); the name as
// typed, when it was saved, from where, a note and the files it holds as
// holograms ride on each version's metadata, so the bucket's own listing IS
// the binder's index -- there is no second list to fall out of step.
//
// SAVING NEVER OVERWRITES: a save is the next version. Saving exactly what
// the newest version already holds makes no new one (jb: "i have been
// oversaving stuff way too much"). A page that says which version it
// started from (X-Based-On) is told when someone saved a newer one since,
// rather than quietly burying it. A backup put back (X-Restore-Version)
// keeps its own numbers and dates, and never lands on a version already
// there.
const BINDER_KEEP_V = 6;    // v000001: sorts by name in the bucket's listing
const binderPrefixOf = name => `projects/${name}/binder/`;
const cleanFileKey = raw => {
  const key = String(raw || '').replace(/\.(draft|json)$/i, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64).replace(/-+$/, '');
  return key || null;
};
const versionKeyOf = (name, key, v) => `${binderPrefixOf(name)}${key}/v${String(v).padStart(BINDER_KEEP_V, '0')}`;
const lockKeyOf = (name, key) => `${binderPrefixOf(name)}${key}/locked`;
const cleanNote = raw => String(raw || '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
// The files a drawing holds as holograms, as the page read them: names only,
// '|' between, kept short enough for the metadata (R2 allows 2 KB in all).
const cleanUses = raw => String(raw || '').split('|').map(n => cleanNote(n).slice(0, 80)).filter(Boolean)
  .filter((n, i, all) => all.indexOf(n) === i).join('|').slice(0, 1000);
const hexOf = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
  .map(b => b.toString(16).padStart(2, '0')).join('');
const versionOf = o => {
  const m = /\/v(\d+)$/.exec(o.key);
  return m ? Number(m[1]) : 0;
};
const versionRow = o => {
  const m = o.customMetadata || {};
  return {
    v: versionOf(o), size: o.size, savedAt: m.savedAt || whenOf(o), savedFrom: m.savedFrom || '',
    note: m.note || '', uses: m.uses ? m.uses.split('|') : [], fileName: m.fileName || '',
  };
};
// Every file in a binder, newest version first in each.
async function binderIndex(env, name) {
  const files = new Map();
  const fileOf = key => {
    if (!files.has(key)) files.set(key, { key, fileName: '', locked: false, versions: [] });
    return files.get(key);
  };
  for (const o of await listAll(env, binderPrefixOf(name))) {
    const rest = o.key.slice(binderPrefixOf(name).length);
    const [key, tail] = rest.split('/');
    if (!key || !tail) continue;
    if (tail === 'locked') fileOf(key).locked = true;
    else if (/^v\d+$/.test(tail)) fileOf(key).versions.push(versionRow(o));
  }
  const out = [...files.values()].filter(f => f.versions.length).map(f => {
    f.versions.sort((a, b) => b.v - a.v);
    f.fileName = f.versions[0].fileName || `${f.key}.draft`;
    f.versions.forEach(r => { if (!r.fileName) r.fileName = f.fileName; });
    return f;
  });
  out.sort((a, b) => a.fileName.localeCompare(b.fileName));
  return out;
}

async function binderRoute(request, env, url, path, headers) {
  const [rawName, rawKey, ...rest] = path.slice(3).split('/');
  const name = cleanName(decodeURIComponent(rawName || ''));
  if (!name) return json({ error: 'Names are letters, numbers and dashes.' }, 400, headers);
  { const pw = await checkPassword(request, env); if (!pw.ok) return refused(pw, headers); }

  // THE WHOLE BINDER.
  if (!rawKey) {
    if (request.method === 'GET') return json({ name, files: await binderIndex(env, name) }, 200, headers);
    if (request.method === 'DELETE') {
      const keys = (await listAll(env, binderPrefixOf(name))).map(o => o.key);
      for (let i = 0; i < keys.length; i += 1000) await env.PROJECTS.delete(keys.slice(i, i + 1000));
      return json({ ok: true, name, removed: keys.length }, 200, headers);
    }
    return json({ error: 'Not allowed.' }, 405, headers);
  }

  const key = cleanFileKey(decodeURIComponent(rawKey));
  if (!key) return json({ error: 'That is not a file name.' }, 400, headers);
  const versionsOf = async () => (await listAll(env, `${binderPrefixOf(name)}${key}/`))
    .filter(o => /\/v\d+$/.test(o.key)).sort((a, b) => versionOf(b) - versionOf(a));
  const isLocked = async () => !!(await env.PROJECTS.head(lockKeyOf(name, key)));

  if (rest.length) {
    if (rest.join('/') !== 'lock') return json({ error: 'Nothing here.' }, 404, headers);
    if (!(await versionsOf()).length) return json({ error: `No file called ${key} in ${name}'s binder.` }, 404, headers);
    if (request.method === 'PUT') {
      await env.PROJECTS.put(lockKeyOf(name, key), new Uint8Array(0), { customMetadata: { lockedAt: new Date(nowOf(env)).toISOString() } });
      return json({ ok: true, key, locked: true }, 200, headers);
    }
    if (request.method === 'DELETE') {
      await env.PROJECTS.delete(lockKeyOf(name, key));
      return json({ ok: true, key, locked: false }, 200, headers);
    }
    return json({ error: 'Not allowed.' }, 405, headers);
  }

  if (request.method === 'GET') {
    const all = await versionsOf();
    const wantV = url.searchParams.has('v') ? Number(url.searchParams.get('v')) : null;
    const pick = wantV === null ? all[0] : all.find(o => versionOf(o) === wantV);
    if (!pick) return json({ error: wantV === null ? `No file called ${key} in ${name}'s binder.` : `${key} has no version ${wantV}.` }, 404, headers);
    const obj = await env.PROJECTS.get(pick.key);
    const row = versionRow({ ...pick, customMetadata: obj.customMetadata || pick.customMetadata });
    return new Response(obj.body, {
      status: 200,
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        'X-File-Name': row.fileName || `${key}.draft`,
        'X-Version': String(row.v),
        'X-Saved': row.savedAt,
        'X-Saved-From': row.savedFrom,
        'Cache-Control': 'no-store',
      },
    });
  }

  if (request.method === 'PUT') {
    if (await isLocked()) return json({ error: `${key} is locked. Unlock it in the binder to save a new version.`, locked: true }, 423, headers);
    const bytes = await readBody(request);
    if (!bytes) return json({ error: 'Files can be up to 25 MB.' }, 413, headers);
    if (kindOf(bytes) !== 'draft') return json({ error: 'A binder holds .draft files.' }, 415, headers);
    const all = await versionsOf();
    const latest = all[0] || null;
    const sha = await hexOf(bytes);
    const fileName = cleanFileName(request.headers.get('X-File-Name')) || (latest && latest.customMetadata && latest.customMetadata.fileName) || `${key}.draft`;
    const restoreV = Number(request.headers.get('X-Restore-Version'));
    let v;
    let savedAt = new Date(nowOf(env)).toISOString();
    if (Number.isInteger(restoreV) && restoreV > 0) {
      // A BACKUP PUT BACK: its own number and date, and never over one there.
      if (all.some(o => versionOf(o) === restoreV)) return json({ ok: true, key, v: restoreV, skipped: true }, 200, headers);
      v = restoreV;
      const at = Date.parse(request.headers.get('X-Saved-At') || '');
      if (Number.isFinite(at)) savedAt = new Date(at).toISOString();
    } else {
      const basedOn = Number(request.headers.get('X-Based-On'));
      if (latest && Number.isInteger(basedOn) && basedOn > 0 && versionOf(latest) > basedOn
        && request.headers.get('X-Overwrite-Newer') !== 'yes') {
        return json({ error: `${fileName} has a newer version (v${versionOf(latest)}) than the one this was opened from (v${basedOn}).`,
          newer: true, latest: versionOf(latest) }, 409, headers);
      }
      // THE SAME AGAIN IS NOT A NEW VERSION.
      if (latest && latest.customMetadata && latest.customMetadata.sha === sha) {
        return json({ ok: true, key, v: versionOf(latest), fileName, unchanged: true }, 200, headers);
      }
      v = (latest ? versionOf(latest) : 0) + 1;
    }
    const savedFrom = String(request.headers.get('X-Saved-From') || 'binder').replace(/[^\w-]/g, '').slice(0, 20);
    const meta = { fileName, savedAt, savedFrom, sha };
    const note = cleanNote(request.headers.get('X-Note'));
    const uses = cleanUses(request.headers.get('X-Uses'));
    if (note) meta.note = note;
    if (uses) meta.uses = uses;
    await env.PROJECTS.put(versionKeyOf(name, key, v), bytes, { httpMetadata: { contentType: 'application/json' }, customMetadata: meta });
    return json({ ok: true, key, v, fileName, savedAt, size: bytes.length }, 200, headers);
  }

  if (request.method === 'DELETE') {
    if (await isLocked()) return json({ error: `${key} is locked. Unlock it first.`, locked: true }, 423, headers);
    const keys = (await listAll(env, `${binderPrefixOf(name)}${key}/`)).map(o => o.key);
    if (!keys.length) return json({ error: `No file called ${key} in ${name}'s binder.` }, 404, headers);
    for (let i = 0; i < keys.length; i += 1000) await env.PROJECTS.delete(keys.slice(i, i + 1000));
    return json({ ok: true, key, removed: keys.length }, 200, headers);
  }
  return json({ error: 'Not allowed.' }, 405, headers);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '');
    const isGetFile = request.method === 'GET' && (path.startsWith('/p/') || path.startsWith('/f/'));
    const headers = cors(request, env, isGetFile);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(request, env, false) });
    if (!env || !env.PROJECTS) return json({ error: 'The PROJECTS bucket is not connected to this worker.' }, 500, headers);

    if (path.startsWith('/p/')) {
      const [rawName, ...rest] = path.slice(3).split('/');
      const name = cleanName(decodeURIComponent(rawName || ''));
      if (!name) return json({ error: 'Names are letters, numbers and dashes.' }, 400, headers);

      // THE CUSTOMER'S COPY, put up from the 3D page (password).
      if (rest.length) {
        if (rest.join('/') !== 'view') return json({ error: 'Nothing here. Try /p/NAME.' }, 404, headers);
        if (request.method !== 'PUT') return json({ error: 'Not allowed.' }, 405, headers);
        const pw = await checkPassword(request, env);
        if (!pw.ok) return refused(pw, headers);
        const bytes = await readBody(request);
        if (!bytes) return json({ error: 'Files can be up to 25 MB.' }, 413, headers);
        if (!isCustomerCopy(bytes)) return json({ error: 'That is not a 3D customer copy.' }, 415, headers);
        if (!(await headDrawing(env, name))) return json({ error: `No project called ${name}.` }, 404, headers);
        const fileName = cleanFileName(request.headers.get('X-File-Name')) || `${name}.draft`;
        const uploadedAt = new Date().toISOString();
        await env.PROJECTS.put(viewKeyOf(name), bytes, {
          httpMetadata: { contentType: 'application/json' },
          customMetadata: { fileName, uploadedAt },
        });
        return json({ ok: true, name, size: bytes.length, fileName, uploadedAt }, 200, headers);
      }

      if (request.method === 'GET') {
        // The password gets the drawing; anyone else the customer copy,
        // or the drawing while the house has none.
        const view = (await checkPassword(request, env)).ok ? null : await env.PROJECTS.get(viewKeyOf(name));
        const obj = view || await getDrawing(env, name);
        if (!obj) return json({ error: `No project called ${name}.` }, 404, headers);
        const meta = obj.customMetadata || {};
        return new Response(obj.body, {
          status: 200,
          headers: {
            ...headers,
            'Content-Type': (obj.httpMetadata && obj.httpMetadata.contentType) || 'application/octet-stream',
            'X-File-Name': meta.fileName || `${name}.draft`,
            'X-Uploaded': meta.uploadedAt || '',
            // A replaced drawing shows on the next open or refresh: the
            // browser asks again every time (MODEL's SAVE ONLINE is "live").
            'Cache-Control': 'no-cache',
          },
        });
      }

      { const pw = await checkPassword(request, env); if (!pw.ok) return refused(pw, headers); }

      if (request.method === 'PUT') {
        const bytes = await readBody(request);
        if (!bytes) return json({ error: 'Files can be up to 25 MB.' }, 413, headers);
        const kind = kindOf(bytes);
        if (!kind) return json({ error: 'That is not a .draft or a SAVE AS ZIP.' }, 415, headers);
        const fileName = cleanFileName(request.headers.get('X-File-Name')) || `${name}.${kind}`;
        const uploadedAt = new Date().toISOString();
        const savedFrom = String(request.headers.get('X-Saved-From') || 'upload').replace(/[^\w-]/g, '').slice(0, 20);
        await env.PROJECTS.put(drawingKeyOf(name), bytes, {
          httpMetadata: { contentType: kind === 'zip' ? 'application/zip' : 'application/json' },
          customMetadata: { fileName, uploadedAt, savedFrom },
        });
        // The loose file from before folders is now the folder's drawing.
        await env.PROJECTS.delete(legacyKeyOf(name));
        return json({ ok: true, name, size: bytes.length, fileName, uploadedAt }, 200, headers);
      }

      if (request.method === 'DELETE') {
        const keys = (await listAll(env, `projects/${name}/`)).map(o => o.key);
        keys.push(legacyKeyOf(name));
        for (let i = 0; i < keys.length; i += 1000) await env.PROJECTS.delete(keys.slice(i, i + 1000));
        return json({ ok: true, name }, 200, headers);
      }
      return json({ error: 'Not allowed.' }, 405, headers);
    }

    if (path.startsWith('/f/')) {
      const [rawName, ...rest] = path.slice(3).split('/');
      const name = cleanName(decodeURIComponent(rawName || ''));
      if (!name) return json({ error: 'Names are letters, numbers and dashes.' }, 400, headers);

      // THE FOLDER: the drawing and every file, open to anyone with the link.
      if (!rest.length) {
        if (request.method !== 'GET') return json({ error: 'Not allowed.' }, 405, headers);
        // What a customer downloads as the house: the customer copy if
        // there is one.
        const drawing = (await env.PROJECTS.head(viewKeyOf(name))) || await headDrawing(env, name);
        const files = (await listAll(env, filesPrefixOf(name))).map(o => ({
          fileName: o.key.slice(filesPrefixOf(name).length),
          size: o.size,
          uploadedAt: whenOf(o),
        })).sort((a, b) => a.fileName.localeCompare(b.fileName));
        if (!drawing && !files.length) return json({ error: `No project called ${name}.` }, 404, headers);
        return json({
          name,
          drawing: drawing ? {
            fileName: (drawing.customMetadata && drawing.customMetadata.fileName) || `${name}.draft`,
            size: drawing.size,
            uploadedAt: whenOf(drawing),
          } : null,
          files,
        }, 200, headers);
      }

      const fileName = cleanFileName(decodeURIComponent(rest.join('/')));
      if (!fileName) return json({ error: 'That is not a file name.' }, 400, headers);
      const fileKey = filesPrefixOf(name) + fileName;

      if (request.method === 'GET') {
        const obj = await env.PROJECTS.get(fileKey);
        if (!obj) return json({ error: `No file called ${fileName} in ${name}.` }, 404, headers);
        return new Response(obj.body, {
          status: 200,
          headers: {
            ...headers,
            'Content-Type': (obj.httpMetadata && obj.httpMetadata.contentType) || contentTypeOf(fileName),
            'Content-Disposition': `attachment; filename="${fileName.replace(/"/g, '')}"`,
            'X-File-Name': fileName,
            'X-Uploaded': whenOf(obj),
            'Cache-Control': 'no-cache',
          },
        });
      }

      { const pw = await checkPassword(request, env); if (!pw.ok) return refused(pw, headers); }

      if (request.method === 'PUT') {
        const bytes = await readBody(request);
        if (!bytes) return json({ error: 'Files can be up to 25 MB.' }, 413, headers);
        if (!bytes.length) return json({ error: 'That file is empty.' }, 400, headers);
        const uploadedAt = new Date().toISOString();
        await env.PROJECTS.put(fileKey, bytes, {
          httpMetadata: { contentType: contentTypeOf(fileName) },
          customMetadata: { uploadedAt },
        });
        return json({ ok: true, name, fileName, size: bytes.length, uploadedAt }, 200, headers);
      }

      if (request.method === 'DELETE') {
        await env.PROJECTS.delete(fileKey);
        return json({ ok: true, name, fileName }, 200, headers);
      }
      return json({ error: 'Not allowed.' }, 405, headers);
    }

    if (path.startsWith('/b/')) return binderRoute(request, env, url, path, headers);

    if (path === '/check' && request.method === 'GET') {
      { const pw = await checkPassword(request, env); if (!pw.ok) return refused(pw, headers); }
      return json({ ok: true }, 200, headers);
    }

    // EVERY PROJECT, one row per folder: the drawing's size, date and file
    // name (what the viewer's PROJECTS list and MODEL's OPEN ONLINE show),
    // and how many other files the folder holds.
    if (path === '/list' && request.method === 'GET') {
      { const pw = await checkPassword(request, env); if (!pw.ok) return refused(pw, headers); }
      const byName = new Map();
      const row = name => {
        if (!byName.has(name)) byName.set(name, { name, size: 0, uploadedAt: '', fileName: '', files: 0, shared: '', binder: 0, binderSaved: '', hasDrawing: false, binderKeys: new Set() });
        return byName.get(name);
      };
      for (const o of await listAll(env, 'projects/')) {
        const rest = o.key.slice('projects/'.length);
        const slash = rest.indexOf('/');
        const name = slash < 0 ? rest : rest.slice(0, slash);
        const tail = slash < 0 ? '' : rest.slice(slash + 1);
        const r = row(name);
        if (tail === '' || tail === 'drawing') {
          // The folder's drawing wins over a loose file of the same name.
          if (r.hasDrawing && tail === '') continue;
          r.hasDrawing = tail === 'drawing' || r.hasDrawing;
          r.size = o.size;
          r.uploadedAt = whenOf(o);
          r.fileName = (o.customMetadata && o.customMetadata.fileName) || '';
        } else if (tail === 'view') {
          r.shared = whenOf(o);   // when the customer copy went up
        } else if (tail.startsWith('files/')) {
          r.files += 1;
        } else if (/^binder\/[^/]+\/v\d+$/.test(tail)) {
          // THE BINDER: how many files, and when one was last saved.
          r.binderKeys.add(tail.split('/')[1]);
          const at = (o.customMetadata && o.customMetadata.savedAt) || whenOf(o);
          if (at > r.binderSaved) r.binderSaved = at;
        }
      }
      const out = [...byName.values()].map(({ hasDrawing, binderKeys, ...r }) => ({ ...r, binder: binderKeys.size }));
      out.sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)));
      return json({ projects: out }, 200, headers);
    }

    return json({ error: 'Nothing here. Try /p/NAME or /f/NAME.' }, 404, headers);
  },
};
