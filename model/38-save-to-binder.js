// MODEL.html's page script, part 38: SAVE TO BINDER and OPEN FROM BINDER.
//
// jb, 18 Dec 2026: "SAVE TO BINDER from MODEL and the Suite Planner, so a
// drawing with holograms saves into the binder without leaving the drawing"
// -- after a full plan was saved over PHASE1 by accident. Earlier: "maybe in
// large projects with alot of holograms when the SAVE AS or SHELF SAVE
// buttons are pressed we should redirect them to the BINDER ... or even if
// it just has one or two holograms", and "good idea leave MODEL open".
//
// WHAT IT DOES. ROUGH-BINDER (binder/, workers/projects/worker.mjs /b/...)
// keeps every version of a job's files; a save never overwrites one. Here:
//
//   SAVE AS        gains SAVE TO BINDER, LIT (and Enter's choice) while the
//                  drawing holds holograms or already belongs to a binder.
//                  The first time, a card asks the job and the file name;
//                  the drawing then remembers them (drawing.binder) and the
//                  next SAVE TO BINDER is one press -- a new version.
//   SAVE SHELF     gains "to the binder", ticked once a job is known: the
//                  shelf's suite goes in as a new version instead of a file.
//   ONLINE         gains a BINDER tab: this card, with the binder's files to
//                  OPEN (the newest, or any older version).
//
// WHO SEES IT. The owner signed in, or for now while 3DBONES is on lines 1-5 of NOTES page 1, as ONLINE
// (jb: "only me for now so 3DBONES -- but once we get the signin system we can
// use that and i can allow my email"). The lock is the upload password.
//
// THE LINK, drawing.binder = { job, fileName, v }: written with the drawing,
// so a reopened drawing still knows where it goes. `v` is the version it was
// opened from or last saved as, sent as X-Based-On so a newer version saved
// since (from the planner, another computer) is not buried without asking.
//
// Loaded after part 17 and sharing its scope: save, serializeDrawing,
// withUnderlayFiles, unpackUnderlayFiles, openZipBundle, openLocked,
// adoptAndShow, guardUnsaved, recordOpened, holdsLease, sayLeaseRefused,
// setRail, sayOnStrip, drawing; and part 5's shelves, shelfSuiteFile,
// SHELF_FILE_COUNTED, suiteLabel.
(() => {
  const B = window.DraftBinder;
  if (!B) return;

  const binderCodeOn = () => {
    const W = window.DraftBoneWallet;
    return !!(W && W.ownerTools && W.ownerTools());
  };
  let binderSessionKey = '';
  const binderKey = () => binderSessionKey || B.savedKey();
  const linkOf = () => (drawing && drawing.binder && typeof drawing.binder === 'object' && drawing.binder.job
    ? drawing.binder : null);
  const holdsHolograms = () => !!drawing && B.usesOf(drawing).length > 0;
  // SAVE TO BINDER LIT: a drawing with holograms, or one a binder already has.
  const binderFirst = () => binderCodeOn() && !!drawing && (holdsHolograms() || !!linkOf());
  const sameFile = (a, b) => B.fileKeyOf(a) === B.fileKeyOf(b);

  // ── THE CARD ─────────────────────────────────────────────────────────
  const binderBox = document.createElement('div');
  binderBox.id = 'save-binder';
  binderBox.dataset.saveBinder = '';
  binderBox.hidden = true;
  binderBox.setAttribute('role', 'dialog');
  binderBox.innerHTML = `
  <div class="promote-card">
    <p class="binder-head">BINDER</p>
    <p class="online-small">Every save is a new version in ROUGH-BINDER; nothing is ever saved over.</p>
    <label class="online-small" for="binder-job">Job (the binder's name: letters, numbers, dashes)</label>
    <input id="binder-job" data-binder-job type="text" spellcheck="false" autocomplete="off" />
    <label class="online-small" for="binder-file">File name in the binder</label>
    <input id="binder-file" data-binder-file type="text" spellcheck="false" autocomplete="off" />
    <div data-binder-lock hidden>
      <p class="online-small">Type your upload password (the same one as ONLINE).</p>
      <input id="binder-password" data-binder-password type="password" autocomplete="current-password" aria-label="Upload password" />
      <label class="online-small online-remember"><input id="binder-remember" type="checkbox" data-binder-remember checked /> remember on this computer</label>
    </div>
    <p class="online-said" data-binder-said role="status"></p>
    <div class="promote-row">
      <button type="button" id="binder-save" data-binder-save>SAVE TO BINDER</button>
      <button type="button" id="binder-save-anyway" data-binder-anyway hidden>SAVE ANYWAY</button>
      <button type="button" id="binder-cancel" data-binder-cancel>Cancel</button>
    </div>
    <p class="online-small binder-in">IN THIS BINDER <button type="button" id="binder-refresh" data-binder-refresh>LIST</button>
      <a data-binder-page target="_blank" rel="noopener">OPEN BINDER</a></p>
    <table class="online-list" data-binder-list></table>
  </div>
  <div class="binder-done" data-binder-done hidden role="alertdialog" aria-labelledby="binder-done-said">
    <div class="promote-card">
      <p class="binder-head">SAVED</p>
      <p class="binder-done-said" id="binder-done-said" data-binder-done-said></p>
      <div class="promote-row"><button type="button" id="binder-ok" data-binder-ok>OK</button></div>
    </div>
  </div>`;
  document.body.append(binderBox);
  const bq = sel => binderBox.querySelector(sel);
  const binderJobBox = bq('[data-binder-job]');
  const binderFileBox = bq('[data-binder-file]');
  const binderPwBox = bq('[data-binder-password]');
  const binderSaid = (text, warn) => {
    const el = bq('[data-binder-said]');
    el.textContent = text || '';
    el.dataset.kind = warn ? 'error' : '';
  };
  const binderClose = () => {
    binderBox.hidden = true;
    binderSaid('');
    bq('[data-binder-anyway]').hidden = true;
    bq('[data-binder-done]').hidden = true;
  };
  // jb, 21 Dec 2026: "after its save we should make a popup that tells the
  // guy its saved and then ask him to press ok and then close down that
  // binder window". Only a save that went in (or was already there, "no new
  // version needed") shows it; a refusal keeps the card open to fix.
  const showSavedPopup = text => {
    bq('[data-binder-done-said]').textContent = text;
    bq('[data-binder-done]').hidden = false;
    bq('[data-binder-ok]').focus();
  };
  const paintPageLink = () => {
    const job = B.cleanJob(binderJobBox.value);
    const a = bq('[data-binder-page]');
    a.hidden = !job;
    if (job) a.href = B.binderPageUrl(job);
  };

  // THE PASSWORD: the remembered one, or typed here and checked by the store.
  const needKey = () => {
    if (binderKey()) return false;
    bq('[data-binder-lock]').hidden = false;
    binderPwBox.focus();
    return true;
  };
  const takeTypedKey = () => {
    const typed = binderPwBox.value;
    if (!typed) return false;
    binderSessionKey = typed;
    if (bq('[data-binder-remember]').checked) B.rememberKey(typed);
    binderPwBox.value = '';
    bq('[data-binder-lock]').hidden = true;
    return true;
  };
  // A refused password: forgotten, and asked again.
  const refusedKey = r => {
    binderSessionKey = '';
    if (r.status === 401) B.rememberKey('');
    bq('[data-binder-lock]').hidden = false;
    binderSaid(r.error, true);
  };

  // ── THE LIST: the binder's files, newest version, OPEN (or an older one) ──
  const binderWhen = iso => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  };
  const paintBinderList = async () => {
    const table = bq('[data-binder-list]');
    table.textContent = '';
    const job = B.cleanJob(binderJobBox.value);
    if (!job || !binderKey()) return;
    const r = await B.list(job, binderKey());
    if (!r.ok) { if (r.status === 401 || r.status === 429) refusedKey(r); else binderSaid(r.error, true); return; }
    const files = r.data.files || [];
    if (!files.length) {
      table.insertRow().insertCell().textContent = 'Nothing in this binder yet: SAVE TO BINDER puts this drawing in as v1.';
      return;
    }
    files.forEach(f => {
      const tr = table.insertRow();
      tr.dataset.binderRow = f.key;
      const name = tr.insertCell();
      name.textContent = f.fileName + (f.locked ? ' (locked)' : '');
      const when = tr.insertCell();
      when.className = 'when';
      when.textContent = `v${f.versions[0].v} \u00b7 ${binderWhen(f.versions[0].savedAt)}`;
      const acts = tr.insertCell();
      const pick = document.createElement('select');
      pick.dataset.binderVersion = f.key;
      pick.title = 'Which version to open';
      f.versions.forEach(v => {
        const o = document.createElement('option');
        o.value = String(v.v);
        o.textContent = `v${v.v}`;
        pick.appendChild(o);
      });
      const open = document.createElement('button');
      open.type = 'button';
      open.textContent = 'OPEN';
      open.dataset.binderOpen = f.key;
      open.title = `Open ${f.fileName} on this page (the version picked beside it)`;
      open.addEventListener('click', () => openFromBinder(job, f.key, Number(pick.value), f.fileName));
      acts.append(pick, ' ', open);
    });
  };

  // ── SAVE TO BINDER ───────────────────────────────────────────────────
  // The drawing saved here first (as SAVE ONLINE does), then the same .draft
  // SAVE AS writes, underlay pictures packed in, sent as the next version.
  const saveDrawing = async ({ job, fileName, overwrite = false }) => {
    if (!drawing) return { ok: false, error: 'No drawing on the page.' };
    if (!holdsLease()) { sayLeaseRefused({ again: 'SAVE TO BINDER' }); return { ok: false, lease: true, error: 'This drawing is open in another tab; nothing was saved.' }; }
    const link = linkOf();
    const basedOn = link && link.job === job && sameFile(link.fileName, fileName) ? Number(link.v) || null : null;
    const before = drawing.binder;
    drawing.binder = { job, fileName, ...(basedOn ? { v: basedOn } : {}) };
    if (!(await save())) { drawing.binder = before; return { ok: false, error: 'The drawing could not be saved in this browser, so nothing was sent.' }; }
    // THE COPY SENT CARRIES THE LINK WITHOUT ITS VERSION NUMBER: the number
    // changes on every save, so with it in, the same drawing saved twice
    // would never read as "the same again" and every press would make a
    // version. A copy opened from the binder learns its number from the
    // store (X-Version) instead.
    const text = await withUnderlayFiles(JSON.stringify({ ...serializeDrawing(), binder: { job, fileName } }));
    const r = await B.save({ job, fileName, text, key: binderKey(), from: 'model', basedOn, overwrite, uses: B.usesOf(drawing) });
    if (!r.ok) {
      drawing.binder = before;
      await save();
      return r;
    }
    drawing.binder = { job, fileName, v: r.data.v };
    await save();
    B.rememberJob(job);
    document.body.dataset.binderSaved = `${job}/${B.fileKeyOf(fileName)}/v${r.data.v}`;
    return r;
  };
  const savedWords = (job, fileName, r) => (r.data.unchanged
    ? `${fileName} is the same as v${r.data.v} in ${job.toUpperCase()}'s binder: no new version needed.`
    : `${fileName} saved to ${job.toUpperCase()}'s binder as v${r.data.v}.`);
  // What a refusal says, and what it offers.
  const refusalWords = (r, fileName) => {
    if (r.status === 409 && r.data && r.data.newer) return `${r.error} Open v${r.data.latest} from the list to work on it, or SAVE ANYWAY to make this the newest.`;
    if (r.status === 423) return `${fileName} is LOCKED in the binder (a finished file). Unlock it on the binder page to save a new version.`;
    return r.error;
  };

  const goSave = async (overwrite = false) => {
    if (binderPwBox.value) takeTypedKey();
    if (needKey()) { binderSaid('Type the password, then press SAVE TO BINDER again.'); return; }
    const job = B.cleanJob(binderJobBox.value);
    const fileName = B.cleanFileName(binderFileBox.value);
    if (!job) { binderSaid('Type the job: the binder\'s name, e.g. north-point.', true); binderJobBox.focus(); return; }
    if (!fileName) { binderSaid('Type the file name, e.g. PHASE1.draft.', true); binderFileBox.focus(); return; }
    bq('[data-binder-save]').disabled = true;
    bq('[data-binder-anyway]').hidden = true;
    binderSaid('Saving to the binder...');
    const r = await saveDrawing({ job, fileName, overwrite });
    bq('[data-binder-save]').disabled = false;
    if (r.lease) { binderClose(); return; }
    if (!r.ok) {
      if (r.status === 401 || r.status === 429) { refusedKey(r); return; }
      binderSaid(refusalWords(r, fileName), true);
      bq('[data-binder-anyway]').hidden = !(r.status === 409);
      return;
    }
    binderFileBox.value = fileName;
    binderSaid(savedWords(job, fileName, r));
    sayOnStrip(savedWords(job, fileName, r));
    paintPageLink();
    showSavedPopup(savedWords(job, fileName, r));
    await paintBinderList();
  };

  // ── OPEN FROM BINDER ─────────────────────────────────────────────────
  // The same road as OPEN ONLINE: the unsaved-edits guard first, its pictures
  // unpacked, and the drawing then remembers where it came from.
  const openFromBinder = (job, fileKey, v, fileName) => {
    binderClose();
    guardUnsaved('opening another', async () => {
      const r = await B.fetchVersion(job, fileKey, v, binderKey());
      if (!r.ok) { binderBox.hidden = false; binderSaid(`Could not open ${fileName}: ${r.error}`, true); return; }
      const file = new File([r.text], r.fileName, { type: 'application/json' });
      const opened = await openLocked(file);
      if (opened && (await adoptAndShow(await unpackUnderlayFiles(opened)))) {
        drawing.binder = { job, fileName: r.fileName, v: r.v };
        recordOpened('open-binder');
        B.rememberJob(job);
        setRail('right', true);
        document.body.dataset.openedBinder = `${job}/${fileKey}/v${r.v}`;
        sayOnStrip(`${r.fileName} v${r.v} opened from ${job.toUpperCase()}'s binder. SAVE AS > SAVE TO BINDER saves the next version.`);
        sayLockedChoices();
      }
    });
  };

  // ── OPENING THE CARD ─────────────────────────────────────────────────
  const openCard = ({ fileName } = {}) => {
    const link = linkOf();
    binderJobBox.value = (link && link.job) || B.lastJob() || '';
    binderFileBox.value = fileName || (link && link.fileName) || '';
    binderSaid('');
    bq('[data-binder-anyway]').hidden = true;
    bq('[data-binder-lock]').hidden = !!binderKey();
    binderBox.hidden = false;
    paintPageLink();
    (binderJobBox.value ? binderFileBox : binderJobBox).focus();
    paintBinderList();
  };

  // ── SAVE AS: SAVE TO BINDER beside Save ─────────────────────────────
  const saveAsCard = document.getElementById('save-as');
  const saveAsNameBox = document.getElementById('save-as-name');
  const asButton = document.createElement('button');
  asButton.type = 'button';
  asButton.id = 'save-as-binder';
  asButton.dataset.saveAsBinder = '';
  asButton.textContent = 'SAVE TO BINDER';
  asButton.hidden = true;
  const goRow = saveAsCard && saveAsCard.querySelector('[data-save-as-go]');
  if (goRow) goRow.before(asButton);
  // ON EVERY OPEN OF THE CARD: shown with the code, LIT while it is the
  // drawing's first choice; and a drawing a binder has offers its own name.
  document.getElementById('file-save-as')?.addEventListener('click', () => {
    asButton.hidden = !binderCodeOn();
    asButton.classList.toggle('binder-first', binderFirst());
    const link = linkOf();
    if (link && binderCodeOn() && saveAsNameBox) { saveAsNameBox.value = link.fileName; saveAsNameBox.select(); }
  });
  asButton.addEventListener('click', async () => {
    const typed = B.cleanFileName((saveAsNameBox && saveAsNameBox.value) || '');
    const link = linkOf();
    if (saveAsCard) saveAsCard.hidden = true;
    // ASKED ONCE, THEN ONE PRESS: the drawing's own binder and name.
    if (link && binderKey() && (!typed || sameFile(typed, link.fileName))) {
      const r = await saveDrawing({ job: link.job, fileName: link.fileName });
      if (r.ok) { sayOnStrip(savedWords(link.job, link.fileName, r)); return; }
      if (r.lease) return;
      openCard({ fileName: link.fileName });
      if (r.status === 401 || r.status === 429) refusedKey(r);
      else { binderSaid(refusalWords(r, link.fileName), true); bq('[data-binder-anyway]').hidden = r.status !== 409; }
      return;
    }
    openCard({ fileName: typed });
  });
  // ENTER TAKES THE LIT ONE: in the name binderBox, while the binder is first.
  if (saveAsCard) {
    saveAsCard.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.target !== saveAsNameBox || asButton.hidden || !binderFirst()) return;
      e.preventDefault();
      e.stopPropagation();
      asButton.click();
    }, true);
  }

  // ── ONLINE: a BINDER tab ─────────────────────────────────────────────
  const modes = document.querySelector('#save-online .online-modes');
  if (modes) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = 'online-mode-binder';
    tab.dataset.onlineBinder = '';
    tab.setAttribute('role', 'tab');
    tab.textContent = 'BINDER';
    tab.title = 'ROUGH-BINDER: save this drawing as a new version, or open a file (any version) from a job\'s binder';
    tab.addEventListener('click', () => {
      document.getElementById('save-online').hidden = true;
      openCard();
    });
    modes.append(tab);
  }

  // ── SAVE SHELF: "to the binder" ──────────────────────────────────────
  const shelfCard = document.getElementById('shelf-suite');
  const shelfRow = document.createElement('label');
  shelfRow.className = 'shelf-to-binder';
  shelfRow.innerHTML = '<input type="checkbox" id="shelf-to-binder" data-shelf-to-binder /> to the binder: <input type="text" id="shelf-binder-job" data-shelf-binder-job spellcheck="false" autocomplete="off" placeholder="job, e.g. north-point" />';
  shelfRow.hidden = true;
  const shelfTick = shelfRow.querySelector('[data-shelf-to-binder]');
  const shelfJob = shelfRow.querySelector('[data-shelf-binder-job]');
  const kindRow = shelfCard && shelfCard.querySelector('[data-shelf-suite-kind]');
  if (kindRow) kindRow.parentElement.before(shelfRow);
  // Painted each time the card shows (part 5 un-hides it).
  if (shelfCard && window.MutationObserver) {
    new MutationObserver(() => {
      if (shelfCard.hidden) return;
      shelfRow.hidden = !binderCodeOn();
      const job = (linkOf() && linkOf().job) || B.lastJob();
      shelfJob.value = job || '';
      shelfTick.checked = binderCodeOn() && !!job;
    }).observe(shelfCard, { attributes: true, attributeFilter: ['hidden'] });
  }
  const shelfToBinder = () => binderCodeOn() && !shelfRow.hidden && shelfTick.checked;
  // Part 5's saveShelfSuite hands over here when its box is ticked.
  const saveShelf = async (pending, kind) => {
    const job = B.cleanJob(shelfJob.value);
    if (!job) { sayOnStrip('Type the job (the binder\'s name) beside "to the binder", or untick it to save to this computer.'); shelfJob.focus(); return false; }
    if (!binderKey()) { openCard(); binderSaid('Type the upload password and press SAVE TO BINDER once; then save the shelf again.'); return false; }
    const shelfId = pending.shelfId;
    const shelf = shelves().find(sh => Number(sh.id) === shelfId);
    const fileName = `${shelf?.name || `SHELF ${shelfId}`}.draft`;
    const file = shelfSuiteFile(shelfId, kind);
    const count = SHELF_FILE_COUNTED.reduce((n, k) => n + (Array.isArray(file[k]) ? file[k].length : 0), 0);
    shelfCard.hidden = true;
    if (!count) {
      if (typeof pending.after === 'function') { pending.after(); return true; }
      sayOnStrip(`${shelf?.name || 'This shelf'} is empty -- draw the suite on it first.`);
      return true;
    }
    sayOnStrip(`Saving ${fileName} to ${job.toUpperCase()}'s binder...`);
    const r = await B.save({ job, fileName, text: JSON.stringify(file), key: binderKey(), from: 'model-shelf', uses: B.usesOf(file) });
    if (!r.ok) {
      if (r.status === 401 || r.status === 429) { openCard(); refusedKey(r); return false; }
      sayOnStrip(`${fileName} was not saved to the binder: ${refusalWords(r, fileName)}`);
      return false;
    }
    if (shelf) shelf.shelfKind = file.shelfKind;
    B.rememberJob(job);
    document.body.dataset.binderSaved = `${job}/${B.fileKeyOf(fileName)}/v${r.data.v}`;
    sayOnStrip(r.data.unchanged
      ? `${fileName} is the same as v${r.data.v} in ${job.toUpperCase()}'s binder: no new version needed.`
      : `${fileName} saved to ${job.toUpperCase()}'s binder as v${r.data.v} (${file.suiteKind ? suiteLabel(kind) : 'HOLOGRAM'}) -- REFRESH on its card takes the newest.`);
    if (typeof pending.after === 'function') pending.after();
    return true;
  };

  // ── WIRING ───────────────────────────────────────────────────────────
  bq('[data-binder-save]').addEventListener('click', () => goSave(false));
  bq('[data-binder-anyway]').addEventListener('click', () => goSave(true));
  bq('[data-binder-cancel]').addEventListener('click', binderClose);
  bq('[data-binder-ok]').addEventListener('click', binderClose);
  bq('[data-binder-done]').addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') binderClose();
  });
  bq('[data-binder-refresh]').addEventListener('click', () => { if (binderPwBox.value) takeTypedKey(); if (!needKey()) paintBinderList(); });
  [binderJobBox, binderFileBox, binderPwBox].forEach(el => el.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); goSave(false); } else if (e.key === 'Escape') binderClose();
  }));
  binderJobBox.addEventListener('change', () => { paintPageLink(); paintBinderList(); });
  shelfJob.addEventListener('keydown', e => e.stopPropagation());
  binderBox.addEventListener('mousedown', e => { binderBox._pressedBack = e.target === binderBox; });
  binderBox.addEventListener('click', e => { if (e.target === binderBox && binderBox._pressedBack) binderClose(); });

  window.DraftBinderModel = Object.freeze({ open: openCard, binderClose, saveDrawing, openFromBinder, shelfToBinder, saveShelf, binderFirst });
})();
