// MODEL.html's page script, part 23: SAVE ONLINE and OPEN ONLINE.
//
// jb, 28 Nov 2026: "can i put a code into my main MODEL program so that i can
// save my file directly to a HTML file that can be either accessed by the
// viewer / or also i can open and edit it with the model html part ... that
// way i could allow the user to view the most recent update in live time".
//
// WHAT IT DOES. One ONLINE button beside SAVE AS opens a card with two
// presses at its top. SAVE ONLINE saves the drawing as SAVE does, then sends the
// same .draft SAVE AS writes (underlay pictures packed in) to the projects
// store under a name: the house's folder (workers/projects/worker.mjs).
// Saving again replaces it, and roughdrafter.com/viewer/NAME shows that
// latest save the next time the customer opens or refreshes the link.
// OPEN ONLINE lists the folders and opens one here, on any computer, to keep
// editing. Nothing is charged in bones: this is jb's own tool.
//
// WHO SEES IT. The owner signed in (account.js), or for now while 3DBONES sits on one of lines 1 to 5 of NOTES
// page 1 (bone-wallet.js padHas), the code that shows the viewer's PROJECTS
// button. The code is in the page source for anyone to read, so it only
// shows the button: the lock is the password, checked by the Worker, asked
// once and remembered on this computer if wanted. The viewer and this page
// share one site, so a password remembered in either is remembered in both.
// Customers can never put anything in a folder (jb: "don't allow the user to
// save anything in there, only i will").
//
// Loaded after part 17 and sharing its scope: save, serializeDrawing,
// withUnderlayFiles, unpackUnderlayFiles, openZipBundle, openLocked, sayLockedChoices, adoptAndShow,
// guardUnsaved, setRail, drawing.

  (() => {
  // The Worker's address: the same one viewer/projects.js uses
  // (workers/projects/README.md, step 4). Change both together.
  const PROJECTS_API = 'https://roughdrafter-projects.bluejetty.workers.dev';
  const KEY_STORE = 'draft-viewer-projects-key';
  const LAST_NAME_STORE = 'draft-online-name';
  const MAX_BYTES = 25 * 1024 * 1024;

  // Letters, digits and dashes; capitals do not count (the Worker's rule).
  const NAME = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
  const cleanName = raw => {
    const n = String(raw || '').trim().toLowerCase();
    return NAME.test(n) ? n : null;
  };
  const nameFrom = text => String(text || '')
    .replace(/\.(draft|json|model|plan|zip)$/i, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64).replace(/-+$/, '');
  // The customer's link, on whichever of the two sites this page is.
  const siteRoot = () => {
    const p = location.pathname.replace(/[^/]*$/, '');
    return /^https?:/.test(location.protocol) ? `${location.origin}${p}` : 'https://roughdrafter.com/';
  };
  const linkFor = name => `${siteRoot()}viewer/${name}`;

  const onlineFileRow = document.getElementById('file-row');
  if (!onlineFileRow) return;

  // ── ONE BUTTON, after SAVE AS and its extension ──────────────────────
  // ONLINE, one press for both jobs: the top bar has no room for two more
  // (at 1400 px PRINTSCREEN was pushed off the right edge). The card it
  // opens has SAVE ONLINE and OPEN ONLINE side by side at its top.
  const onlineButton = document.createElement('button');
  onlineButton.type = 'button';
  onlineButton.id = 'file-online';
  onlineButton.dataset.fileOnline = '';
  onlineButton.textContent = 'ONLINE';
  onlineButton.title = 'SAVE ONLINE: put this drawing online, its customer link shows this save. OPEN ONLINE: open one you saved online.';
  onlineButton.hidden = true;
  const extPick = document.getElementById('file-ext');
  (extPick || document.getElementById('file-save-as') || onlineFileRow.lastElementChild).after(onlineButton);

  // ── THE CARD, in the shell every file question wears ─────────────────
  const box = document.createElement('div');
  box.id = 'save-online';
  box.dataset.saveOnline = '';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.innerHTML = `
  <div class="promote-card">
    <div class="online-modes" role="tablist">
      <button type="button" id="online-mode-save" role="tab" data-online-mode="save">SAVE ONLINE</button>
      <button type="button" id="online-mode-open" role="tab" data-online-mode="open">OPEN ONLINE</button>
    </div>
    <div data-online-lock hidden>
      <p class="online-small">Type your projects password. It is checked by your Cloudflare store.</p>
      <input id="online-password" data-online-password type="password" autocomplete="current-password" aria-label="Projects password" />
      <label class="online-small online-remember"><input id="online-remember" type="checkbox" data-online-remember checked /> remember on this computer</label>
      <div class="promote-row">
        <button type="button" id="online-unlock" data-online-unlock>UNLOCK</button>
        <button type="button" id="online-cancel-lock" data-online-cancel>Cancel</button>
      </div>
    </div>
    <div data-online-save hidden>
      <p class="online-small">Project name (letters, numbers, dashes). Saving again under the same name replaces it, and the customer's link shows the new one.</p>
      <input id="online-name" data-online-name type="text" spellcheck="false" autocomplete="off" aria-label="Project name" />
      <p class="online-small" data-online-link-preview></p>
      <div data-online-save-pick hidden>
        <p class="online-small">Already online. Press a name to save over it.</p>
        <table class="online-list online-pick" data-online-save-list></table>
      </div>
      <div class="promote-row">
        <button type="button" id="online-save-go" data-online-save-go>SAVE ONLINE</button>
        <button type="button" id="online-cancel-save" data-online-cancel>Cancel</button>
      </div>
    </div>
    <div data-online-open hidden>
      <p class="online-small">Your online projects. OPEN puts one on this page to keep working on.</p>
      <table class="online-list" data-online-list></table>
      <div class="promote-row">
        <button type="button" id="online-cancel-open" data-online-cancel>Cancel</button>
      </div>
    </div>
    <p class="online-said" data-online-said role="status"></p>
    <div class="promote-row" data-online-take-over-row hidden>
      <button type="button" id="online-take-over" data-online-take-over>TAKE OVER AND SAVE ONLINE</button>
    </div>
    <p class="online-small" data-online-done hidden></p>
    <p class="online-small online-forget"><button type="button" id="online-forget" data-online-forget hidden>forget password on this computer</button></p>
  </div>`;
  document.body.append(box);
  const $ = sel => box.querySelector(sel);
  const nameBox = $('[data-online-name]');
  const pwBox = $('[data-online-password]');

  // ── WHO SEES THE BUTTONS ────────────────────────────────────────────
  const codeOn = () => {
    const W = window.DraftBoneWallet;
    return !!(W && W.ownerTools && W.ownerTools());
  };
  const showButtons = () => {
    const on = codeOn();
    onlineButton.hidden = !on;
    if (!on && !box.hidden) close();
  };
  window.addEventListener('draft-pad-changed', showButtons);
  window.addEventListener('storage', e => { if (e.key === 'draft.notepad' || e.key === null) showButtons(); });

  // ── THE PASSWORD ─────────────────────────────────────────────────────
  let sessionKey = null;
  const savedKey = () => { try { return localStorage.getItem(KEY_STORE); } catch { return null; } };
  const key = () => sessionKey || savedKey();
  const authed = extra => ({ ...(extra || {}), Authorization: `Bearer ${key()}` });

  const said = (text, warn) => {
    const el = $('[data-online-said]');
    el.textContent = text || '';
    el.dataset.kind = warn ? 'error' : '';
  };
  const UNREACHABLE = 'Could not reach your online projects store. It works once the Cloudflare setup is done (workers/projects/README.md); until then nothing is sent.';

  let onlineMode = 'save';
  const show = part => {
    ['lock', 'save', 'open'].forEach(p => { $(`[data-online-${p}]`).hidden = p !== part; });
    $('[data-online-forget]').hidden = part === 'lock' || !savedKey();
  };

  const refused = () => {
    sessionKey = null;
    try { localStorage.removeItem(KEY_STORE); } catch { /* private window */ }
    show('lock');
    said('The store did not take the saved password. Type it again.', true);
    pwBox.focus();
  };

  const unlock = async () => {
    const pw = pwBox.value;
    if (!pw) { said('Type your password first.', true); return false; }
    said('Checking...');
    let res;
    try {
      res = await fetch(`${PROJECTS_API}/check`, { headers: { Authorization: `Bearer ${pw}` } });
    } catch { said(UNREACHABLE, true); return false; }
    if (res.status === 401) { said('That is not the password.', true); return false; }
    if (!res.ok) { said(`The store said no (${res.status}).`, true); return false; }
    sessionKey = pw;
    if ($('[data-online-remember]').checked) { try { localStorage.setItem(KEY_STORE, pw); } catch { /* private window */ } }
    pwBox.value = '';
    said('');
    await enter(onlineMode);
    return true;
  };

  // ── THE LIST (OPEN ONLINE, and the replace check on SAVE ONLINE) ─────
  let known = null;
  const fetchList = async () => {
    let res;
    try {
      res = await fetch(`${PROJECTS_API}/list`, { headers: authed(), cache: 'no-store' });
    } catch { said(UNREACHABLE, true); return null; }
    if (res.status === 401) { refused(); return null; }
    if (!res.ok) { said(`The store said no (${res.status}) to the list.`, true); return null; }
    known = (await res.json()).projects || [];
    return known;
  };
  const whenWords = iso => {
    const d = new Date(iso);
    if (!iso || Number.isNaN(d.getTime())) return '';
    return d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  };
  const paintList = list => {
    const table = $('[data-online-list]');
    table.textContent = '';
    if (!list.length) {
      const td = table.insertRow().insertCell();
      td.textContent = 'Nothing saved online yet. Use SAVE ONLINE first.';
      return;
    }
    list.forEach(p => {
      const tr = table.insertRow();
      tr.dataset.project = p.name;
      tr.insertCell().textContent = p.name;
      const when = tr.insertCell();
      when.className = 'when';
      when.textContent = whenWords(p.uploadedAt);
      const acts = tr.insertCell();
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'OPEN';
      b.title = `Open ${p.name} on this page`;
      b.addEventListener('click', () => openOnline(p.name));
      acts.append(b);
    });
  };

  // SAVE ONLINE SHOWS WHAT IS ALREADY ONLINE (jb, 21 Dec 2026): "when i
  // save online is it possible to list what i have already saved online so
  // i can save over the old one if i need to". Pressing a name puts it in
  // the name box; SAVE ONLINE then asks REPLACE NAME? as for any house
  // already online that this page did not last save or open.
  const markPicked = () => {
    const n = cleanName(nameBox.value);
    $('[data-online-save-list]').querySelectorAll('tr[data-pick-project]').forEach(tr => {
      tr.classList.toggle('picked', tr.dataset.pickProject === n);
    });
  };
  const paintSaveList = list => {
    const wrap = $('[data-online-save-pick]');
    const table = $('[data-online-save-list]');
    table.textContent = '';
    wrap.hidden = !list || !list.length;
    if (wrap.hidden) return;
    // Newest first: the house worked on last is the likeliest to save over.
    const t = p => { const v = Date.parse(p.uploadedAt); return Number.isNaN(v) ? 0 : v; };
    [...list].sort((a, b) => t(b) - t(a) || a.name.localeCompare(b.name)).forEach(p => {
      const tr = table.insertRow();
      tr.dataset.pickProject = p.name;
      tr.insertCell().textContent = p.name;
      const when = tr.insertCell();
      when.className = 'when';
      when.textContent = whenWords(p.uploadedAt);
      const acts = tr.insertCell();
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'SAVE OVER';
      b.title = `Put ${p.name} in the name box, to replace it with this drawing`;
      acts.append(b);
      tr.addEventListener('click', () => {
        nameBox.value = p.name;
        paintPreview();
        said(p.name === lastName() ? '' : `Press SAVE ONLINE to replace ${p.name} with this drawing.`);
        goButton.focus();
      });
    });
    markPicked();
  };

  // ── OPENING AND CLOSING THE CARD ─────────────────────────────────────
  const lastName = () => { try { return localStorage.getItem(LAST_NAME_STORE) || ''; } catch { return ''; } };
  const rememberName = name => { try { localStorage.setItem(LAST_NAME_STORE, name); } catch { /* private window */ } };
  const generated = () => {
    try { return nameFrom(window.DraftDrawingFormat.drawingFileName('draft', undefined, drawing?.projectInfo)); } catch { return ''; }
  };
  const paintPreview = () => {
    const n = cleanName(nameBox.value);
    const line = $('[data-online-link-preview]');
    $('[data-online-save-go]').disabled = !n;
    resetReplace();
    if (!nameBox.value.trim()) line.textContent = '';
    else if (!n) line.textContent = 'Letters, numbers and dashes only, no spaces (smith-house).';
    else line.textContent = `Customer link: ${linkFor(n)}`;
    line.dataset.kind = nameBox.value.trim() && !n ? 'error' : '';
    markPicked();
  };

  const enter = async want => {
    onlineMode = want;
    box.querySelectorAll('[data-online-mode]').forEach(b => {
      b.setAttribute('aria-selected', String(b.dataset.onlineMode === want));
    });
    // No drawing on the page, nothing to save: OPEN is the only way in.
    box.querySelector('[data-online-mode="save"]').disabled = !drawing;
    $('[data-online-done]').hidden = true;
    takeOverRow.hidden = true;
    if (!key()) { show('lock'); pwBox.focus(); return; }
    if (want === 'save') {
      show('save');
      if (!nameBox.value.trim()) nameBox.value = lastName() || generated();
      paintPreview();
      // TOLD BEFORE THE PRESS, not after it.
      if (!holdsLease()) { said(LEASE_REFUSED.replace(', so nothing was saved or sent', ''), true); takeOverRow.hidden = false; }
      nameBox.focus();
      nameBox.select();
      // The list, for the replace check and to pick a house to save over.
      $('[data-online-save-pick]').hidden = !known || !known.length;
      if (known) paintSaveList(known);
      fetchList().then(list => { if (list && onlineMode === 'save' && !box.hidden) paintSaveList(list); });
    } else {
      show('open');
      said('Getting your projects...');
      const list = await fetchList();
      if (list) { said(''); paintList(list); }
    }
  };
  const open = async (want = drawing ? 'save' : 'open') => {
    if (want === 'save' && !drawing) want = 'open';
    said('');
    box.hidden = false;
    await enter(want);
  };
  const close = () => { box.hidden = true; said(''); resetReplace(); takeOverRow.hidden = true; };

  // ── SAVE ONLINE ──────────────────────────────────────────────────────
  // SAVING OVER ANOTHER HOUSE ASKS TWICE: a name already online that this
  // page did not last save or open turns the button to REPLACE IT? for four
  // seconds, the same two-press the viewer's DELETE uses (no browser dialog).
  const LEASE_REFUSED = 'This drawing is open in another tab or window, and only one can save it at a time, so nothing was saved or sent. Press TAKE OVER AND SAVE ONLINE to save and send from this tab, then close the other tab.';
  const takeOverRow = $('[data-online-take-over-row]');
  $('[data-online-take-over]').addEventListener('click', async () => {
    takeOverRow.hidden = true;
    said('Taking over...');
    if (!(await takeOverLease())) { said(LEASE_REFUSED, true); takeOverRow.hidden = false; return; }
    saveOnline();
  });
  let replaceArmed = false;
  let replaceTimer = null;
  const goButton = $('[data-online-save-go]');
  function resetReplace() {
    replaceArmed = false;
    clearTimeout(replaceTimer);
    goButton.textContent = 'SAVE ONLINE';
  }

  const saveOnline = async () => {
    const name = cleanName(nameBox.value);
    if (!name || !drawing) return null;
    const exists = (known || []).some(p => p.name === name);
    if (exists && name !== lastName() && !replaceArmed) {
      replaceArmed = true;
      goButton.textContent = `REPLACE ${name.toUpperCase()}?`;
      said(`${name} is already online. Press again to replace it with this drawing.`, true);
      replaceTimer = setTimeout(() => { resetReplace(); said(''); }, 4000);
      return null;
    }
    resetReplace();
    goButton.disabled = true;
    // The pad code, checked while the drawing goes up (it takes a moment):
    // with it, the customer copy follows (shareIn3D).
    const padCode = window.DraftLockedCopy ? window.DraftLockedCopy.padCode().catch(() => null) : Promise.resolve(null);
    // SAVED HERE FIRST, as SAVE AS does: what goes online is what the store
    // took. A refused save (another window holds the drawing) sends nothing.
    // ANOTHER TAB HAS THE DRAWING (jb, 1 Dec 2026). Said here, in the card,
    // with the press that fixes it: the page's notice sits under this card,
    // and "nothing was sent" alone left jb with no idea why or what next.
    if (!holdsLease()) {
      goButton.disabled = false;
      paintLease();
      said(LEASE_REFUSED, true);
      takeOverRow.hidden = false;
      return null;
    }
    takeOverRow.hidden = true;
    said('Saving...');
    if (!(await save())) {
      goButton.disabled = false;
      if (!holdsLease()) { said(LEASE_REFUSED, true); takeOverRow.hidden = false; return null; }
      // ANY OTHER REFUSAL put its reason on the page's notice (another
      // window saved first, the store failed). That notice is under this
      // card, so the card steps aside for it.
      close();
      return null;
    }
    const packed = await withUnderlayFiles(JSON.stringify(serializeDrawing()));
    const body = new Blob([packed], { type: 'application/json' });
    if (body.size > MAX_BYTES) {
      goButton.disabled = false;
      said(`This drawing is ${(body.size / 1048576).toFixed(1)} MB with its underlay pictures; online saves can be up to 25 MB.`, true);
      return null;
    }
    said(`Sending ${name}...`);
    let res;
    try {
      res = await fetch(`${PROJECTS_API}/p/${encodeURIComponent(name)}`, {
        method: 'PUT',
        headers: authed({ 'X-File-Name': `${name.toUpperCase()}.draft`, 'X-Saved-From': 'model' }),
        body,
      });
    } catch {
      goButton.disabled = false;
      said(`${UNREACHABLE} The drawing is saved in this browser.`, true);
      return null;
    }
    goButton.disabled = false;
    if (res.status === 401) { refused(); return null; }
    if (!res.ok) {
      let why = `(${res.status})`;
      try { why = (await res.json()).error || why; } catch { /* not JSON */ }
      said(`Not sent: ${why}`, true);
      return null;
    }
    rememberName(name);
    nameBox.value = name;
    known = (known || []).filter(p => p.name !== name).concat([{ name, uploadedAt: new Date().toISOString() }]);
    paintSaveList(known);
    const link = linkFor(name);
    said(`Saved online at ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}. The customer's link shows this save.`);
    const done = $('[data-online-done]');
    done.textContent = '';
    const b = document.createElement('b');
    b.textContent = link;
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'COPY LINK';
    copy.addEventListener('click', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(link); ok = true; } catch { ok = false; }
      copy.textContent = ok ? 'COPIED' : 'SELECT IT';
      setTimeout(() => { copy.textContent = 'COPY LINK'; }, 1500);
    });
    done.append(b, ' ', copy);
    done.hidden = false;
    document.body.dataset.savedOnline = name;
    if (await padCode) shareIn3D(name);
    return link;
  };

  // THE CUSTOMER'S COPY FOLLOWS EVERY SAVE ONLINE (jb, 4 Dec 2026). With the
  // drafter's code on the NOTES pad, a 3D tab opens with the drawing just
  // saved (the OPEN IN 3D hand-over), builds the customer copy and puts it
  // up beside the drawing (viewer/projects.js shareCopy): the link then
  // gives customers the 3D house only. This page builds no 3D itself.
  const shareIn3D = name => {
    const tab = window.open(`./viewer/index.html?from=drafter&share=${encodeURIComponent(name)}`, '_blank');
    if (!tab) {
      said(`Saved online. The customer copy did not go up: the browser blocked the 3D tab. Allow pop-ups for this site and save online again.`, true);
      return false;
    }
    const send = event => {
      if (event.source !== tab || event.origin !== location.origin
        || !event.data || event.data.type !== 'draft-viewer-ready') return;
      window.removeEventListener('message', send);
      try {
        tab.postMessage({ type: 'draft-viewer-drawing', name: `${name.toUpperCase()}.draft`,
          drawing: serializeDrawing({ trim: false }) }, location.origin);
      } catch { said('Saved online. The customer copy did not go up: the drawing could not be handed to the 3D tab.', true); }
    };
    window.addEventListener('message', send);
    setTimeout(() => window.removeEventListener('message', send), 60000);
    said(`Saved online at ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}. The customer copy is going up from the 3D tab.`);
    document.body.dataset.sharing = name;
    return true;
  };

  // ── OPEN ONLINE ──────────────────────────────────────────────────────
  // The same road as OPEN: the unsaved-edits guard first, then a zip or a
  // .draft, its underlay pictures put back, onto LEVELS / LAYERS.
  const openOnline = name => {
    close();
    guardUnsaved('opening another', async () => {
      let res;
      try {
        // With the password the drawing itself comes down; without it a
        // house that has a customer copy online gives that (the worker).
        res = await fetch(`${PROJECTS_API}/p/${encodeURIComponent(name)}`, { cache: 'no-cache', headers: key() ? authed() : {} });
      } catch { box.hidden = false; show('open'); said(UNREACHABLE, true); return; }
      if (!res.ok) { box.hidden = false; show('open'); said(`Could not open ${name} (${res.status}).`, true); return; }
      const blob = await res.blob();
      const file = new File([blob], res.headers.get('X-File-Name') || `${name}.draft`, { type: blob.type });
      const zipped = (await window.DraftZipBundle?.looksLikeZip(file)) ? await openZipBundle(file) : file;
      const opened = await openLocked(zipped);
      if (opened && (await adoptAndShow(await unpackUnderlayFiles(opened)))) {
        recordOpened('open-online');
        rememberName(name);
        nameBox.value = name;
        setRail('right', true);
        document.body.dataset.openedOnline = name;
        sayLockedChoices();
      }
    });
  };

  // ── WIRING ───────────────────────────────────────────────────────────
  onlineButton.addEventListener('click', () => open());
  box.querySelectorAll('[data-online-mode]').forEach(b => b.addEventListener('click', () => {
    said('');
    resetReplace();
    enter(b.dataset.onlineMode);
  }));
  box.querySelectorAll('[data-online-cancel]').forEach(b => b.addEventListener('click', close));
  $('[data-online-unlock]').addEventListener('click', unlock);
  pwBox.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); unlock(); } else if (e.key === 'Escape') close();
  });
  nameBox.addEventListener('input', paintPreview);
  nameBox.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); saveOnline(); } else if (e.key === 'Escape') close();
  });
  goButton.addEventListener('click', saveOnline);
  $('[data-online-forget]').addEventListener('click', () => {
    sessionKey = null;
    try { localStorage.removeItem(KEY_STORE); } catch { /* private window */ }
    show('lock');
    said('The password is forgotten on this computer.');
  });
  showButtons();

  window.DraftSaveOnline = Object.freeze({ PROJECTS_API, cleanName, linkFor, open, close, saveOnline, openOnline, showButtons });
  })();
