// LOCKED COPIES (jb, 3 Dec 2026: "later on i won't want the customer to get
// the DRAFT file ... if they save from that location they get the LOCKED
// version"; "nobody will understand that they have the real file, they will
// just think its a 3D file").
//
// A locked copy is still a .draft with the house's own name, but what is in
// it is not a drawing anyone can edit:
//   view   the house as ROUGH 3D shows it -- the built faces, levels, ground
//          and bounds (viewer/house-mesh.js build()), plus the same house
//          built for PRINT MODEL at each of its scales. gzip, base64.
//   pack   the whole drawing, gzip, then AES-GCM with a key made from the
//          drafter's pad code (PBKDF2). Only that code opens it again.
//   customer  (only once a customer saved or emailed their picks) the
//          finishes they picked on the 3D page: { edits: [{ fid, finish,
//          colour }] by built face, changes: [{ piece, was, now }] in words,
//          at, from, drafterEmail }. Plain, not sealed: it is theirs.
//   sheets    (when the drawing had a REAL ESTATE PLAN) its pages as the
//          drafter arranged them, drawn when the copy was made: [{ w, h
//          (paper inches), src (PNG/JPEG data URL), thumb, parts }]. Plain:
//          they are what the customer is meant to see (jb, 4 Dec 2026).
//          `parts` (6 Dec 2026): the page item by item, so the customer can
//          change its 3D views, logo, title block and STYLE
//          (viewer/realestate-sheet.js); their picks ride in customer.sheet.
// So the 3D page shows the house straight from `view`, and ROUGH-DRAFTER
// can only turn it back into a drawing with the code on its NOTES pad.
//
// THE OWNER'S KEY COMES FIRST (jb, 27 Dec 2026): signed in, new copies are
// sealed with the key the accounts server keeps for the owner (account.js
// lockCodes), typed nowhere and saved in no drawing. Older copies still open
// with the code on the pad.
//
// THE PAD CODE IS NEVER IN THIS FILE. Like 25BONES and 3DBONES it is a whole
// line among the first five of page 1 of the NOTES pad, any case -- but here
// the code itself is the key, so the site only keeps a CHECK of it (a slow
// one-way hash, PAD_CHECKS below) to know which pad line is the code. A new
// code: its check goes in PAD_CHECKS (first = the one new copies lock with
// when more than one is on the pad); keep the old check so older copies are
// still recognised, and keep the old code on the pad to open them.
(function () {
  'use strict';

  const FORMAT = 'rough-3d';
  const VERSION = 1;
  const PAD_KEY = 'draft.notepad';
  const CODE_LINES = 5;
  const CHECK_SALT = 'rough-drafter pad code v1';
  const ROUNDS = 250000;
  const PAD_CHECKS = [
    'f82921a2d7bc6d692c67a461bb350fe76954373237f9ebe885f81df15e0469c9', // jb, 3 Dec 2026
  ];

  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const subtle = () => {
    const s = window.crypto && window.crypto.subtle;
    if (!s) throw new Error('This browser cannot open locked files (needs a secure https page).');
    return s;
  };

  const norm = code => String(code || '').trim().toUpperCase();
  const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');

  function toB64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromB64(text) {
    const s = atob(String(text || ''));
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  async function pipe(bytes, Stream) {
    const out = new Response(new Blob([bytes]).stream().pipeThrough(new Stream('gzip')));
    return new Uint8Array(await out.arrayBuffer());
  }
  const gzip = bytes => pipe(bytes, CompressionStream);
  const gunzip = bytes => pipe(bytes, DecompressionStream);

  async function stretch(code, salt, bits) {
    const base = await subtle().importKey('raw', enc.encode(norm(code)), 'PBKDF2', false, ['deriveBits', 'deriveKey']);
    const params = { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS };
    if (bits) return subtle().deriveBits(params, base, 256);
    return subtle().deriveKey(params, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  const checks = new Map();   // pad line -> its check, worked out once
  async function checkOf(code) {
    const k = norm(code);
    if (!checks.has(k)) checks.set(k, hex(await stretch(k, enc.encode(CHECK_SALT), true)));
    return checks.get(k);
  }

  // Specs lock with a stand-in code: its check is added for that page only.
  const extra = [];
  function trust(check) { if (/^[0-9a-f]{64}$/.test(check) && !extra.includes(check)) extra.push(check); }
  const known = () => PAD_CHECKS.concat(extra);

  function padLines() {
    try {
      return String(localStorage.getItem(PAD_KEY) || '').split('\n').slice(0, CODE_LINES)
        .map(norm).filter(line => line.length >= 4);
    } catch (e) { return []; }
  }

  const ownerCodes = () => {
    const A = typeof window !== 'undefined' ? window.DraftAccount : null;
    return A && A.lockCodes ? A.lockCodes().map(norm) : [];
  };

  // The owner's key, or the pad line that is a drafter's code, or null. With more than one,
  // the newest code (first in PAD_CHECKS) wins.
  async function padCode() {
    const mine = ownerCodes();
    if (mine.length) return mine[0];
    const lines = padLines();
    if (!lines.length) return null;
    const list = known();
    let best = null, rank = Infinity;
    for (const line of lines) {
      const at = list.indexOf(await checkOf(line));
      if (at >= 0 && at < rank) { best = line; rank = at; }
    }
    return best;
  }

  const isLocked = obj => !!(obj && typeof obj === 'object' && obj.format === FORMAT && obj.view && obj.pack);

  // saved: the drawing; built: DraftHouseMesh.build(saved); print: { scaleId:
  // build(saved, {print}) }; code: the pad code (padCode()); drafter: { name,
  // email } from SETTINGS, for EMAIL TO DRAFTER on the 3D page.
  async function lock({ saved, built, print, code, drafter, sheets }) {
    if (!code) throw new Error('No code on the pad.');
    // A customer's copy says nothing of the drawing's walls: the faces go
    // without the wall and area each came from (house-mesh wallRef,
    // gableRef, area: SAVE TO DRAWING's, the drafter's own house only).
    const bare = built && Array.isArray(built.faces) ? { ...built, faces: built.faces.map(f => {
      if (!f || !(f.wallRef || f.gableRef || f.area)) return f;
      const { wallRef, gableRef, area, ...rest } = f;
      return rest;
    }) } : built;
    const view = {
      built: bare,
      print: print || null,
      planTurn: saved && saved.planTurn,
      projectInfo: (() => {
        const p = (saved && saved.projectInfo) || {};
        return { projectName: p.projectName, name: p.name, address: p.address };
      })(),
      drafter: { name: String((drafter && drafter.name) || ''), email: String((drafter && drafter.email) || '') },
    };
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await stretch(code, salt, false);
    const sealed = await subtle().encrypt({ name: 'AES-GCM', iv }, key, await gzip(enc.encode(JSON.stringify(saved))));
    const out = {
      format: FORMAT,
      version: VERSION,
      view: toB64(await gzip(enc.encode(JSON.stringify(view)))),
      pack: { salt: toB64(salt), iv: toB64(iv), data: toB64(new Uint8Array(sealed)) },
    };
    const pages = sheetsOf({ sheets });
    if (pages.length) out.sheets = pages;
    return JSON.stringify(out);
  }

  // The REAL ESTATE PLAN pages a copy carries, cleaned: at most four, each
  // a picture of a page and nothing else.
  const MAX_SHEETS = 4;
  const goodPic = v => typeof v === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v);
  function sheetsOf(obj) {
    const list = obj && Array.isArray(obj.sheets) ? obj.sheets : [];
    return list.filter(pg => pg && goodPic(pg.src)
      && Number(pg.w) > 0 && Number(pg.w) <= 48 && Number(pg.h) > 0 && Number(pg.h) <= 48)
      .slice(0, MAX_SHEETS).map(pg => {
        const out = { w: Number(pg.w), h: Number(pg.h), src: pg.src, thumb: goodPic(pg.thumb) ? pg.thumb : pg.src };
        // THE PAGE IN PARTS (jb, 6 Dec 2026), for the customer's own 3D
        // view, logo, title block and STYLE: checked by the 3D page's
        // viewer/realestate-sheet.js before anything in it is drawn.
        const S = typeof window !== 'undefined' ? window.DraftViewerSheet : null;
        const parts = pg.parts && S ? S.cleanParts(pg.parts) : null;
        if (parts) out.parts = parts;
        return out;
      });
  }

  // What the 3D page shows: { built, print, planTurn, projectInfo }.
  async function openView(obj) {
    if (!isLocked(obj)) throw new Error('Not a 3D file.');
    return JSON.parse(dec.decode(await gunzip(fromB64(obj.view))));
  }

  // The drawing back, with the first code that fits, or null.
  async function unlock(obj, codes) {
    if (!isLocked(obj)) return null;
    const salt = fromB64(obj.pack.salt), iv = fromB64(obj.pack.iv), data = fromB64(obj.pack.data);
    for (const code of (codes || []).map(norm).filter(Boolean)) {
      try {
        const key = await stretch(code, salt, false);
        const plain = await subtle().decrypt({ name: 'AES-GCM', iv }, key, data);
        return JSON.parse(dec.decode(await gunzip(new Uint8Array(plain))));
      } catch (e) { /* not this code */ }
    }
    return null;
  }

  // With the owner's keys, then whatever is on the pad's first five lines.
  const unlockWithPad = obj => unlock(obj, [...ownerCodes(), ...padLines()]);

  // A file opened in ROUGH-DRAFTER or LAYOUT: the drawing if it is one, or
  // a locked copy the pad's code opens. { drawing } or { locked } (no code
  // fits), or null when it is not a locked copy at all.
  async function read(text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch (e) { return null; }
    if (!isLocked(parsed)) return null;
    let drawing = null;
    try { drawing = await unlockWithPad(parsed); } catch (e) { drawing = null; }
    return drawing ? { drawing, customer: customerOf(parsed) } : { locked: parsed };
  }

  // A customer's saved picks (see the top), cleaned: words only, so a
  // page can list them without trusting what is in the file.
  function customerOf(obj) {
    const c = obj && obj.customer;
    if (!c || typeof c !== 'object') return null;
    const text = (v, n = 120) => (typeof v === 'string' ? v.slice(0, n) : '');
    const changes = (Array.isArray(c.changes) ? c.changes : []).slice(0, 500)
      .filter(x => x && typeof x === 'object')
      .map(x => ({ piece: text(x.piece), was: text(x.was), now: text(x.now) }));
    return { changes, at: text(c.at, 40), from: text(c.from), drafterEmail: text(c.drafterEmail) };
  }

  // NO CODE ON THE PAD: no prompt, no word about a lock (jb, 3 Dec 2026:
  // "if they don't have that code in their notepad they won't even see it
  // it will just take them to the 3D page"). The file rides over in this
  // tab's session store and the 3D page opens it (?from=file).
  const HAND_OFF = 'draft.viewer.handoff';
  function handOff(text, name, viewerUrl) {
    try { sessionStorage.setItem(HAND_OFF, JSON.stringify({ name: String(name || 'house.draft'), text: String(text) })); }
    catch (e) { return false; }
    location.href = viewerUrl || './viewer/index.html?from=file';
    return true;
  }
  function takeHandOff() {
    try {
      const got = JSON.parse(sessionStorage.getItem(HAND_OFF) || 'null');
      sessionStorage.removeItem(HAND_OFF);
      return got && typeof got.text === 'string' ? got : null;
    } catch (e) { return null; }
  }

  window.DraftLockedCopy = Object.freeze({
    FORMAT, VERSION, isLocked, lock, openView, customerOf, sheetsOf, unlock, unlockWithPad, read, handOff, takeHandOff, padCode, padLines, checkOf, trust,
  });
})();
