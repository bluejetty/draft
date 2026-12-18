// ROUGH-BINDER (jb, 18 Dec 2026). The page behind binder/index.html.
//
// jb, after saving a full plan over PHASE1 by accident: "maybe we could
// create a completely seperate program that could keep a large set of files
// like this organized and protected", "online probably best", "but we should
// allow the user to save a backup on their comupter whenever they want too",
// and "when i'm finished the project i can delete the online one and keep
// the backup files, and the backups will still open normally right? or i
// could also reupload the 'backup' online right?" -- yes to both.
//
// THE WORKER KEEPS THE RULES (workers/projects/worker.mjs, /b/...): a save is
// always the next version, the same file again is no new version, a locked
// file takes none. This page lists, adds, downloads, backs up, puts back and
// deletes; it never decides what a version is.
//
// A BACKUP ZIP, laid out so it is useful unzipped as well as dropped back:
//   PHASE1.draft                       the newest version of each file
//   versions/PHASE1/v000003 2026-12-18 0837.draft   (EVERY VERSION only)
//   binder.json                        what is in it: each file, each version,
//                                      its number, date, note and holograms
// A newest-only backup carries the newest version under its own number, so
// putting it back gives the same file at the same version.
(function () {
  'use strict';

  const PROJECTS_API = window.DRAFT_PROJECTS_API || 'https://roughdrafter-projects.bluejetty.workers.dev';
  // The same remembered password as MODEL, ROUGH3D and the SUITE PLANNER.
  const KEY_STORE = 'draft-viewer-projects-key';
  // When each binder was last backed up to THIS computer.
  const BACKUP_STORE = 'draft-binder-backups';
  const BACKUP_FORMAT = 'rough-binder-backup';

  const $ = id => document.getElementById(id);
  const state = { key: '', binder: '', files: [], open: new Set(), fullBackupAt: '' };

  const storeGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const storeSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* private window */ } };
  const backups = () => { try { return JSON.parse(storeGet(BACKUP_STORE) || '{}') || {}; } catch (e) { return {}; } };

  const cleanName = raw => String(raw || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  const two = n => String(n).padStart(2, '0');
  const stamp = iso => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())}`;
  };
  const when = iso => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'unknown';
    return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  };
  const daysSince = iso => (Date.now() - new Date(iso).getTime()) / 86400000;
  const kb = n => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const FROM = { model: 'MODEL', suites: 'SUITE PLANNER', binder: 'this binder', restore: 'a backup', viewer: 'ROUGH3D' };
  const fromWord = f => FROM[f] || f || 'unknown';
  const say = (id, text, kind) => { const el = $(id); el.textContent = text || ''; el.classList.toggle('bad', kind === 'bad'); el.classList.toggle('good', kind === 'good'); };

  // ── TALKING TO THE WORKER ─────────────────────────────────────────────
  const api = async (method, path, { body, headers = {}, raw = false } = {}) => {
    let res;
    try {
      res = await fetch(PROJECTS_API + path, {
        method, body, cache: 'no-store',
        headers: { ...headers, ...(state.key ? { Authorization: `Bearer ${state.key}` } : {}) },
      });
    } catch (e) {
      throw new Error('Could not reach the binder. Check the internet connection and try again.');
    }
    if (raw && res.ok) return res;
    let data = {};
    try { data = await res.json(); } catch (e) { /* not JSON */ }
    if (res.status === 401 || res.status === 429) {
      if (res.status === 401) { state.key = ''; storeSet(KEY_STORE, null); showPassword(true); }
      const err = new Error(data.error || 'Wrong password.');
      err.password = true;
      throw err;
    }
    if (!res.ok && !(data && data.ok)) {
      const err = new Error(data.error || `The binder said no (${res.status}).`);
      Object.assign(err, { status: res.status, data });
      throw err;
    }
    return data;
  };

  // ── PASSWORD ──────────────────────────────────────────────────────────
  const showPassword = needed => {
    $('pw').closest('.grp').hidden = !needed;
  };
  const tryPassword = async () => {
    const typed = $('pw').value.trim();
    if (!typed) { say('pw-said', 'Type the upload password.', 'bad'); return; }
    state.key = typed;
    say('pw-said', 'Checking...');
    try {
      await api('GET', '/check');
    } catch (e) {
      say('pw-said', e.message, 'bad');
      return;
    }
    if ($('pw-remember').checked) storeSet(KEY_STORE, typed);
    $('pw').value = '';
    say('pw-said', '');
    showPassword(false);
    await listProjects();
  };

  // ── THE BINDERS ───────────────────────────────────────────────────────
  const listProjects = async () => {
    const ul = $('projects');
    ul.textContent = '';
    if (!state.key) return;
    let data;
    try { data = await api('GET', '/list'); } catch (e) { say('pw-said', e.message, 'bad'); return; }
    // Binders first, newest save first; then the other projects, which can
    // start a binder.
    const rows = (data.projects || []).slice().sort((a, b) => (b.binder > 0) - (a.binder > 0)
      || String(b.binderSaved || b.uploadedAt).localeCompare(String(a.binderSaved || a.uploadedAt)));
    rows.forEach(p => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.binder = p.name;
      b.classList.toggle('lit', p.name === state.binder);
      const nm = document.createElement('span');
      nm.textContent = p.name.toUpperCase();
      const ct = document.createElement('small');
      ct.textContent = p.binder ? `${p.binder} file${p.binder === 1 ? '' : 's'}` : 'no binder yet';
      b.append(nm, ct);
      b.addEventListener('click', () => openBinder(p.name));
      li.appendChild(b);
      ul.appendChild(li);
    });
  };

  const openBinder = async name => {
    const clean = cleanName(name);
    if (!clean) return;
    if (!state.key) { say('pw-said', 'Type the upload password first.', 'bad'); showPassword(true); return; }
    state.binder = clean;
    state.open.clear();
    state.fullBackupAt = '';
    $('said').textContent = '';
    try {
      const url = new URL(location.href);
      url.searchParams.set('b', clean);
      history.replaceState(null, '', url);
    } catch (e) { /* file:// */ }
    await refresh();
    [...$('projects').querySelectorAll('button')].forEach(b => b.classList.toggle('lit', b.dataset.binder === clean));
  };

  const refresh = async () => {
    if (!state.binder) return;
    $('binder-title').textContent = state.binder.toUpperCase();
    $('heading').textContent = state.binder.toUpperCase();
    $('binder-tools').hidden = false;
    $('drop').hidden = false;
    try {
      const data = await api('GET', `/b/${encodeURIComponent(state.binder)}`);
      state.files = data.files || [];
    } catch (e) {
      $('sub').textContent = e.message;
      return;
    }
    render();
  };

  // ── THE LIST ──────────────────────────────────────────────────────────
  const newestSave = () => state.files.reduce((m, f) => (f.versions[0] && f.versions[0].savedAt > m ? f.versions[0].savedAt : m), '');
  const render = () => {
    const count = state.files.length;
    const versions = state.files.reduce((n, f) => n + f.versions.length, 0);
    const last = backups()[state.binder];
    const sub = $('sub');
    sub.textContent = '';
    sub.classList.remove('warn');
    sub.append(`${count} file${count === 1 ? '' : 's'}, ${versions} version${versions === 1 ? '' : 's'}. Last backed up to this computer: `);
    const lb = document.createElement('b');
    lb.dataset.lastBackup = last || '';
    if (!last) lb.textContent = 'never';
    else lb.textContent = when(last);
    sub.appendChild(lb);
    // A REMINDER, not a nag: a week, or anything saved since the backup.
    if (count && (!last || daysSince(last) > 7 || newestSave() > last)) {
      sub.classList.add('warn');
      sub.append(!last ? ' -- make one with BACKUP TO COMPUTER.' : newestSave() > last ? ' -- there are newer saves since.' : '.');
    }
    $('empty').hidden = count > 0;
    const names = new Set(state.files.map(f => f.fileName.toLowerCase()));
    const wrap = $('files');
    wrap.textContent = '';
    state.files.forEach(f => wrap.appendChild(fileCard(f, names)));
  };

  const fileCard = (f, names) => {
    const top = f.versions[0];
    const card = document.createElement('div');
    card.className = 'file';
    card.dataset.file = f.key;
    const head = document.createElement('div');
    head.className = 'file-head';
    const name = document.createElement('div');
    name.className = 'file-name';
    name.textContent = f.fileName;
    if (f.locked) {
      const lm = document.createElement('span');
      lm.className = 'lockmark';
      lm.textContent = 'LOCKED';
      name.appendChild(lm);
    }
    const meta = document.createElement('div');
    meta.className = 'file-meta';
    meta.dataset.fileMeta = '';
    meta.textContent = `v${top.v} \u00b7 ${when(top.savedAt)} \u00b7 from ${fromWord(top.savedFrom)} \u00b7 ${kb(top.size)}`
      + (f.versions.length > 1 ? ` \u00b7 ${f.versions.length} versions` : '');
    head.append(name, meta);
    // THE FILES IT HOLDS AS HOLOGRAMS, and whether each is in this binder.
    if (top.uses && top.uses.length) {
      const uses = document.createElement('div');
      uses.className = 'file-uses';
      uses.append('Holds: ');
      top.uses.forEach((u, i) => {
        const s = document.createElement('span');
        const nm = /\.draft$/i.test(u) ? u : `${u}.draft`;
        s.textContent = u;
        if (!names.has(nm.toLowerCase())) { s.classList.add('missing'); s.title = 'Not in this binder'; }
        uses.append(...(i ? [', ', s] : [s]));
      });
      head.appendChild(uses);
    }
    const acts = document.createElement('div');
    acts.className = 'file-acts';
    const btn = (label, data, fn, cls) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.dataset[data] = f.key;
      if (cls) b.className = cls;
      b.addEventListener('click', fn);
      acts.appendChild(b);
      return b;
    };
    btn('DOWNLOAD', 'download', () => download(f, top.v), 'lit');
    const open = state.open.has(f.key);
    btn(open ? 'HIDE VERSIONS' : `VERSIONS (${f.versions.length})`, 'versions', () => {
      if (state.open.has(f.key)) state.open.delete(f.key); else state.open.add(f.key);
      render();
    });
    btn(f.locked ? 'UNLOCK' : 'LOCK', 'lock', () => setLock(f, !f.locked));
    head.appendChild(acts);
    card.appendChild(head);
    if (open) {
      const ul = document.createElement('ul');
      ul.className = 'versions';
      f.versions.forEach(v => {
        const li = document.createElement('li');
        li.dataset.version = String(v.v);
        const vn = document.createElement('span');
        vn.className = 'vn';
        vn.textContent = `v${v.v}`;
        const vw = document.createElement('span');
        vw.className = 'vw';
        vw.textContent = `${when(v.savedAt)} \u00b7 from ${fromWord(v.savedFrom)} \u00b7 ${kb(v.size)}`;
        if (v.note) { const n = document.createElement('i'); n.textContent = ` \u00b7 ${v.note}`; vw.appendChild(n); }
        const dl = document.createElement('button');
        dl.type = 'button';
        dl.textContent = 'DOWNLOAD';
        dl.addEventListener('click', () => download(f, v.v));
        li.append(vn, vw, dl);
        ul.appendChild(li);
      });
      card.appendChild(ul);
    }
    return card;
  };

  // ── ONE FILE, ONE VERSION, AS A .draft ON THIS COMPUTER ──────────────
  const fetchVersion = async (f, v) => {
    const res = await api('GET', `/b/${encodeURIComponent(state.binder)}/${encodeURIComponent(f.key)}?v=${v}`, { raw: true });
    return new Uint8Array(await res.arrayBuffer());
  };
  const giveFile = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  // The newest is saved under its own name; an older one says which it is,
  // so it can never be mistaken for the newest in a folder.
  const versionFileName = (f, v) => {
    const base = f.fileName.replace(/\.draft$/i, '');
    return v === f.versions[0].v ? `${base}.draft` : `${base} v${v}.draft`;
  };
  const download = async (f, v) => {
    try {
      const bytes = await fetchVersion(f, v);
      giveFile(new Blob([bytes], { type: 'application/json' }), versionFileName(f, v));
    } catch (e) { $('said').textContent = e.message; }
  };

  const setLock = async (f, lock) => {
    try {
      await api(lock ? 'PUT' : 'DELETE', `/b/${encodeURIComponent(state.binder)}/${encodeURIComponent(f.key)}/lock`);
    } catch (e) { $('said').textContent = e.message; return; }
    $('said').textContent = lock ? `${f.fileName} is locked: no new versions until it is unlocked.` : `${f.fileName} is unlocked.`;
    await refresh();
  };

  // ── ADDING FILES ──────────────────────────────────────────────────────
  // The files a drawing holds as holograms, by the name each came from.
  const usesOf = drawing => {
    const list = Array.isArray(drawing && drawing.holograms) ? drawing.holograms : [];
    const names = list.map(h => (h && (h.fileName || (h.name ? `${h.name}.draft` : ''))) || '').filter(Boolean);
    return [...new Set(names)];
  };
  const headerSafe = text => String(text).replace(/[^\x20-\x7e]+/g, ' ').trim();
  const addFiles = async list => {
    if (!state.binder) return;
    // A zip by what it holds (PK at the start), not by its name: a backup
    // renamed, or saved without its .zip, is still a backup.
    const files = [...list];
    const isZip = async f => {
      const head = new Uint8Array(await f.slice(0, 2).arrayBuffer());
      return head[0] === 0x50 && head[1] === 0x4b;
    };
    const zips = [], drafts = [];
    for (const f of files) (await isZip(f) ? zips : drafts).push(f);
    const out = [];
    for (const file of drafts) {
      const text = await file.text();
      let drawing;
      try { drawing = JSON.parse(text); } catch (e) { out.push(`${file.name}: not a .draft`); continue; }
      try {
        const r = await api('PUT', `/b/${encodeURIComponent(state.binder)}/${encodeURIComponent(file.name)}`, {
          body: text,
          headers: {
            'Content-Type': 'application/json',
            'X-File-Name': headerSafe(file.name),
            'X-Saved-From': 'binder',
            'X-Note': 'added from this computer',
            'X-Uses': headerSafe(usesOf(drawing).join('|')),
          },
        });
        out.push(r.unchanged ? `${file.name}: the same as v${r.v}, no new version` : `${file.name}: saved as v${r.v}`);
      } catch (e) { out.push(`${file.name}: ${e.message}`); }
    }
    for (const zip of zips) out.push(await restoreFrom(zip));
    await refresh();
    $('said').textContent = out.join(' \u00b7 ');
  };

  // ── BACKUP TO COMPUTER ────────────────────────────────────────────────
  const buildBackup = async which => {
    const Z = window.DraftZipBundle;
    const entries = [];
    const index = { format: BACKUP_FORMAT, binder: state.binder, which, backedUpAt: new Date().toISOString(), files: [] };
    for (const f of state.files) {
      const keep = which === 'all' ? f.versions : [f.versions[0]];
      const base = Z.safeName(f.fileName.replace(/\.draft$/i, ''), f.key);
      const row = { key: f.key, fileName: f.fileName, locked: !!f.locked, versions: [] };
      for (const v of keep) {
        const bytes = await fetchVersion(f, v.v);
        const path = v.v === f.versions[0].v ? `${base}.draft` : `versions/${base}/v${String(v.v).padStart(6, '0')} ${stamp(v.savedAt)}.draft`;
        entries.push({ name: path, data: bytes });
        // The newest also sits in the version folder, so a full backup's
        // history is complete in one place.
        if (which === 'all' && v.v === f.versions[0].v) {
          entries.push({ name: `versions/${base}/v${String(v.v).padStart(6, '0')} ${stamp(v.savedAt)}.draft`, data: bytes });
        }
        row.versions.push({ v: v.v, savedAt: v.savedAt, savedFrom: v.savedFrom, note: v.note, uses: v.uses, size: bytes.length, path });
      }
      index.files.push(row);
    }
    entries.push({ name: 'binder.json', data: JSON.stringify(index, null, 2) });
    const blob = await Z.writeZip(entries);
    // CHECKED BEFORE IT IS TRUSTED: read back, every file there at its size.
    const back = await Z.readZip(blob);
    const sizes = new Map(back.map(e => [e.name, e.bytes.length]));
    const ok = index.files.every(r => r.versions.every(v => sizes.get(v.path) === v.size)) && sizes.has('binder.json');
    if (!ok) throw new Error('The backup did not read back correctly. Nothing was saved -- try again.');
    return { blob, index };
  };
  const makeBackup = async which => {
    const { blob, index } = await buildBackup(which);
    const name = `${state.binder.toUpperCase()} BINDER ${which === 'all' ? 'ALL VERSIONS' : 'NEWEST'} ${stamp(index.backedUpAt)}.zip`;
    giveFile(blob, name);
    const all = backups();
    all[state.binder] = index.backedUpAt;
    storeSet(BACKUP_STORE, JSON.stringify(all));
    if (which === 'all') state.fullBackupAt = index.backedUpAt;
    render();
    return name;
  };

  // ── RESTORE FROM BACKUP ───────────────────────────────────────────────
  // Puts back every version the zip holds that the binder does not have,
  // under its own number and date. Never replaces a version that is there.
  const restoreFrom = async zip => {
    const Z = window.DraftZipBundle;
    let entries;
    try { entries = await Z.readZip(zip); } catch (e) { return `${zip.name}: not a zip this can read`; }
    const byName = new Map(entries.map(e => [e.name, e.bytes]));
    let index;
    try { index = JSON.parse(new TextDecoder().decode(byName.get('binder.json') || new Uint8Array())); } catch (e) { index = null; }
    if (!index || index.format !== BACKUP_FORMAT) return `${zip.name}: not a ROUGH-BINDER backup`;
    let put = 0, had = 0, missing = 0;
    for (const f of index.files || []) {
      for (const v of f.versions || []) {
        const bytes = byName.get(v.path);
        if (!bytes) { missing += 1; continue; }
        try {
          const r = await api('PUT', `/b/${encodeURIComponent(state.binder)}/${encodeURIComponent(f.key)}`, {
            body: bytes,
            headers: {
              'Content-Type': 'application/json',
              'X-File-Name': headerSafe(f.fileName),
              'X-Restore-Version': String(v.v),
              'X-Saved-At': v.savedAt || '',
              'X-Saved-From': v.savedFrom || 'restore',
              'X-Note': headerSafe(v.note || ''),
              'X-Uses': headerSafe((v.uses || []).join('|')),
            },
          });
          if (r.skipped) had += 1; else put += 1;
        } catch (e) {
          if (e.status === 423) had += 1; else missing += 1;
        }
      }
      if (f.locked) { try { await api('PUT', `/b/${encodeURIComponent(state.binder)}/${encodeURIComponent(f.key)}/lock`); } catch (e) { /* not there */ } }
    }
    return `Backup put back: ${put} version${put === 1 ? '' : 's'} restored`
      + (had ? `, ${had} already here` : '') + (missing ? `, ${missing} could not be read` : '') + '.';
  };

  // ── CARDS ─────────────────────────────────────────────────────────────
  // A press that STARTS on the dark backdrop closes a card; a drag that only
  // ends there does not (a selection overshooting a field).
  const cardBehaviour = (id, close) => {
    const back = $(id);
    let pressedBack = false;
    back.addEventListener('mousedown', e => { pressedBack = e.target === back; });
    back.addEventListener('click', e => { if (e.target === back && pressedBack) close(); });
    back.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  };
  const openBackupCard = () => {
    if (!state.files.length) { $('said').textContent = 'Nothing to back up yet.'; return; }
    say('backup-said', '');
    $('backup-card').hidden = false;
    $('backup-go').focus();
  };
  const closeBackupCard = () => { $('backup-card').hidden = true; };

  const openDeleteCard = () => {
    say('delete-said', state.files.length ? '' : 'The binder is empty.');
    $('delete-name').value = '';
    $('delete-name').disabled = !state.fullBackupAt && state.files.length > 0;
    $('delete-go').disabled = true;
    $('delete-card').hidden = false;
    $('delete-backup').focus();
  };
  const closeDeleteCard = () => { $('delete-card').hidden = true; };
  const deleteReady = () => {
    const typed = $('delete-name').value.trim().toLowerCase();
    const backedUp = !state.files.length || (state.fullBackupAt && state.fullBackupAt >= newestSave());
    $('delete-go').disabled = !(backedUp && typed === state.binder);
  };

  // ── WIRING ────────────────────────────────────────────────────────────
  const wire = () => {
    $('pw-go').addEventListener('click', tryPassword);
    $('pw').addEventListener('keydown', e => { if (e.key === 'Enter') tryPassword(); });
    $('new-go').addEventListener('click', () => openBinder($('new-name').value));
    $('new-name').addEventListener('keydown', e => { if (e.key === 'Enter') openBinder($('new-name').value); });
    $('refresh').addEventListener('click', refresh);
    const pick = () => $('file-input').click();
    $('add').addEventListener('click', pick);
    $('drop-pick').addEventListener('click', pick);
    $('file-input').addEventListener('change', async e => { const list = [...e.target.files]; e.target.value = ''; await addFiles(list); });
    $('restore').addEventListener('click', () => $('zip-input').click());
    $('zip-input').addEventListener('change', async e => { const list = [...e.target.files]; e.target.value = ''; await addFiles(list); });
    const drop = $('drop');
    ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, () => drop.classList.remove('over')));
    drop.addEventListener('drop', e => { e.preventDefault(); addFiles(e.dataTransfer.files); });
    // A file let go anywhere else on the page is not opened by the browser.
    window.addEventListener('dragover', e => e.preventDefault());
    window.addEventListener('drop', e => e.preventDefault());

    $('backup').addEventListener('click', openBackupCard);
    $('backup-cancel').addEventListener('click', closeBackupCard);
    $('backup-go').addEventListener('click', async () => {
      const which = (document.querySelector('input[name="backup-which"]:checked') || {}).value || 'latest';
      $('backup-go').disabled = true;
      say('backup-said', 'Making the backup...');
      try {
        const name = await makeBackup(which);
        say('backup-said', `Saved ${name} to this computer.`, 'good');
        setTimeout(closeBackupCard, 1200);
      } catch (e) { say('backup-said', e.message, 'bad'); }
      $('backup-go').disabled = false;
    });
    cardBehaviour('backup-card', closeBackupCard);

    $('delete-binder').addEventListener('click', openDeleteCard);
    $('delete-cancel').addEventListener('click', closeDeleteCard);
    $('delete-backup').addEventListener('click', async () => {
      $('delete-backup').disabled = true;
      say('delete-said', 'Making the full backup...');
      try {
        const name = await makeBackup('all');
        say('delete-said', `Backup checked and saved: ${name}. Now type the name.`, 'good');
        $('delete-name').disabled = false;
        $('delete-name').focus();
      } catch (e) { say('delete-said', e.message, 'bad'); }
      $('delete-backup').disabled = false;
      deleteReady();
    });
    $('delete-name').addEventListener('input', deleteReady);
    $('delete-go').addEventListener('click', async () => {
      try {
        await api('DELETE', `/b/${encodeURIComponent(state.binder)}`);
      } catch (e) { say('delete-said', e.message, 'bad'); return; }
      closeDeleteCard();
      await refresh();
      $('said').textContent = `${state.binder.toUpperCase()}'s binder is deleted online. Your backup zip has every version; drop it here to put it back.`;
      await listProjects();
    });
    cardBehaviour('delete-card', closeDeleteCard);

    document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => window.open(b.dataset.open, '_blank', 'noopener')));
  };

  const boot = async () => {
    wire();
    state.key = storeGet(KEY_STORE) || '';
    showPassword(!state.key);
    if (state.key) await listProjects();
    const asked = new URLSearchParams(location.search).get('b');
    if (asked && state.key) await openBinder(asked);
  };
  window.RoughBinder = { state, buildBackup, usesOf };
  boot();
})();
