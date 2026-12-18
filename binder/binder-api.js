// THE BINDER, FROM ANOTHER PAGE (jb, 18 Dec 2026: "SAVE TO BINDER from MODEL
// and the Suite Planner, so a drawing with holograms saves into the binder
// without leaving the drawing").
//
// The few calls MODEL and the SUITE PLANNER make to ROUGH-BINDER's store
// (workers/projects/worker.mjs, /b/...), so both say the same thing to it.
// The binder page itself (binder/binder.js) talks to the store on its own.
//
// Every call needs the upload password, the one MODEL, ROUGH3D, the planner
// and the binder page all remember under one key. A save is always a NEW
// version (the worker's rule); the same file again is no new version.
(function () {
  'use strict';
  if (window.DraftBinder) return;
  const API = window.DRAFT_PROJECTS_API || 'https://roughdrafter-projects.bluejetty.workers.dev';
  const KEY_STORE = 'draft-viewer-projects-key';
  const LAST_JOB_STORE = 'draft-binder-last-job';

  const savedKey = () => { try { return localStorage.getItem(KEY_STORE) || ''; } catch (e) { return ''; } };
  const rememberKey = k => { try { if (k) localStorage.setItem(KEY_STORE, k); else localStorage.removeItem(KEY_STORE); } catch (e) { /* private window */ } };
  const lastJob = () => { try { return localStorage.getItem(LAST_JOB_STORE) || ''; } catch (e) { return ''; } };
  const rememberJob = j => { try { localStorage.setItem(LAST_JOB_STORE, j); } catch (e) { /* private window */ } };

  // A job (the binder's name): letters, digits and dashes, as the store takes it.
  const cleanJob = raw => String(raw || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '').slice(0, 64).replace(/-+$/, '');
  // A file name as typed, always ending .draft.
  const cleanFileName = raw => {
    const n = String(raw || '').replace(/[^\w.\- ()]+/g, '').replace(/^[.\s]+/, '').trim().slice(0, 120);
    if (!n) return '';
    return /\.draft$/i.test(n) ? n : `${n.replace(/\.(json|zip|model|plan)$/i, '')}.draft`;
  };
  // The store's key for a file (PHASE1.draft -> phase1), the worker's rule.
  const fileKeyOf = name => String(name || '').replace(/\.(draft|json)$/i, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64).replace(/-+$/, '');
  // The files a drawing holds as holograms, by the name each came from.
  const usesOf = drawing => {
    const list = Array.isArray(drawing && drawing.holograms) ? drawing.holograms : [];
    return [...new Set(list.map(h => (h && (h.fileName || (h.name ? `${h.name}.draft` : ''))) || '').filter(Boolean))];
  };
  const headerSafe = text => String(text || '').replace(/[^\x20-\x7e]+/g, ' ').trim();

  // { ok, status, data, error, waitS }. Never throws: an unreachable store
  // comes back as status 0.
  const call = async (method, path, { key, body, headers = {}, raw = false } = {}) => {
    let res;
    try {
      res = await fetch(API + path, { method, body, cache: 'no-store',
        headers: { ...headers, ...(key ? { Authorization: `Bearer ${key}` } : {}) } });
    } catch (e) {
      return { ok: false, status: 0, error: 'Could not reach the binder. Check the internet connection and try again.' };
    }
    if (raw && res.ok) return { ok: true, status: res.status, res };
    let data = {};
    try { data = await res.json(); } catch (e) { /* not JSON */ }
    const ok = res.ok && data.ok !== false;
    return { ok, status: res.status, data, waitS: data.waitSeconds || 0,
      error: ok ? '' : (data.error || `The binder said no (${res.status}).`) };
  };

  const list = (job, key) => call('GET', `/b/${encodeURIComponent(job)}`, { key });
  // A new version of fileName in job. basedOn: the version this drawing was
  // opened from or last saved as, so a newer one saved since is not buried
  // (409, data.newer) unless overwrite says to save anyway.
  const save = ({ job, fileName, text, key, from, basedOn, overwrite, note, uses }) =>
    call('PUT', `/b/${encodeURIComponent(job)}/${encodeURIComponent(fileKeyOf(fileName))}`, {
      key, body: text,
      headers: {
        'Content-Type': 'application/json',
        'X-File-Name': headerSafe(fileName),
        'X-Saved-From': from || 'model',
        ...(Number.isInteger(basedOn) && basedOn > 0 ? { 'X-Based-On': String(basedOn) } : {}),
        ...(overwrite ? { 'X-Overwrite-Newer': 'yes' } : {}),
        ...(note ? { 'X-Note': headerSafe(note) } : {}),
        ...(uses && uses.length ? { 'X-Uses': headerSafe(uses.join('|')) } : {}),
      },
    });
  // One version's file: { ok, text, fileName, v } (newest when v is absent).
  const fetchVersion = async (job, fileKey, v, key) => {
    const r = await call('GET', `/b/${encodeURIComponent(job)}/${encodeURIComponent(fileKey)}${v ? `?v=${v}` : ''}`, { key, raw: true });
    if (!r.ok) return r;
    return { ok: true, status: r.status, text: await r.res.text(),
      fileName: r.res.headers.get('X-File-Name') || `${fileKey}.draft`, v: Number(r.res.headers.get('X-Version')) || v || 0 };
  };
  const binderPageUrl = job => {
    const root = location.pathname.replace(/[^/]*$/, '').replace(/suites\/$/, '');
    return `${root}binder/?b=${encodeURIComponent(job)}`;
  };

  window.DraftBinder = Object.freeze({
    API, KEY_STORE, savedKey, rememberKey, lastJob, rememberJob,
    cleanJob, cleanFileName, fileKeyOf, usesOf, list, save, fetchVersion, binderPageUrl,
  });
})();
