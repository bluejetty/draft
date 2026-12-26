// THE FILE ROW FOR A PAGE THAT KEEPS ITS WORK IN THE STORED DRAWING.
//
// jb, 13 Dec 2026, on SPECIFICATIONS: "can you make the SAVE AS (and other
// buttons up there) work on the SPECIFICATIONS page too don't seem to do
// anything". The shell bar (shell-bars.js) mounts NEW / OPEN / SAVE / SAVE AS
// / the extension / PRINTSCREEN on every page, and a page that does not wire
// them gets them greyed. LAYOUT wired its own copy on 26 Oct (LAYOUT.html,
// "THE FILE ROW, ALL OF IT"); this is the same behaviour as a shared piece,
// so the next page that writes into the drawing gets it with one call:
//
//   SAVE     finishes the page's own write in flight, and says so.
//   SAVE AS  the stored drawing, its underlay pictures packed in as MODEL's
//            SAVE AS writes them, downloaded under a name the drafter picks.
//            Costs what MODEL's SAVE AS costs (DraftBoneWallet.COSTS
//            .saveToComputer), refused at 0 -- the same rule, not a new one.
//   OPEN     a drawing file in place of this one (save a copy or discard
//            first), its pictures unpacked, and the page re-read.
//   NEW      MODEL's `?new=1&then=<page>&asked=1`: MODEL owns what a blank
//            drawing is, and brings the drafter straight back here.
//
// The page passes what only it knows: its name for MODEL's `then`, how to
// finish its own writes (`settle`), and where to say things (`status`).
(() => {
  if (window.DraftFileRow) return;
  const BUCKET = 'model-drawing';

  const CSS = `
  .frow-scrim { position:fixed; inset:0; z-index:60; display:flex;
    align-items:flex-start; justify-content:center; padding-top:78px;
    background:rgba(0,0,0,0.35); }
  .frow-scrim[hidden] { display:none; }
  .frow-card { width:min(400px, calc(100vw - 32px)); border:1px solid var(--edge-panel);
    background-color: var(--surface-panel); background-image: var(--surface-panel-tex, none);
    box-shadow:0 16px 44px rgba(0,0,0,0.35); padding:18px; color: var(--ink-primary); }
  .frow-title { font-family:'Barlow Condensed', system-ui, sans-serif;
    font-size:17px; font-weight:600; letter-spacing:0.06em; text-transform:uppercase; }
  .frow-hint { margin-top:5px; font-size:12px; line-height:1.45; color: var(--ink-secondary); }
  .frow-row { display:flex; gap:6px; margin-top:12px; }
  .frow-row button, .frow-cancel { flex:1; height:32px; border:1px solid var(--edge-panel);
    background-color: var(--surface-chip); color: var(--ink-primary); cursor:pointer;
    font-family:'Barlow Condensed', system-ui, sans-serif; font-size:12px; font-weight:600; letter-spacing:0.06em; }
  .frow-row button.frow-go { border-color: var(--accent); background-color: var(--accent); color: var(--accent-ink); }
  .frow-cancel { display:block; width:100%; margin-top:6px; color: var(--ink-secondary); }
  .frow-name { display:block; width:100%; box-sizing:border-box; margin-top:10px; height:30px; padding:0 8px;
    border:1px solid var(--edge-panel); background-color: var(--surface-chip); color: var(--ink-primary);
    font-family:'Barlow Condensed', system-ui, sans-serif; font-size:13px; }`;

  const HTML = `
  <div class="frow-scrim" id="frow-ask-scrim" data-frow-ask hidden>
    <div class="frow-card" role="dialog" aria-modal="true" aria-labelledby="frow-ask-title">
      <div class="frow-title" id="frow-ask-title" data-frow-ask-title>New drawing</div>
      <div class="frow-hint" data-frow-ask-text></div>
      <div class="frow-row">
        <button type="button" class="frow-go" data-frow-ask-save>SAVE CURRENT</button>
        <button type="button" data-frow-ask-discard>DISCARD</button>
      </div>
      <button type="button" class="frow-cancel" data-frow-ask-cancel>Cancel</button>
    </div>
  </div>
  <div class="frow-scrim" id="frow-saveas-scrim" data-frow-saveas hidden>
    <div class="frow-card" role="dialog" aria-modal="true" aria-labelledby="frow-saveas-title">
      <div class="frow-title" id="frow-saveas-title">Save a copy as</div>
      <div class="frow-hint" data-frow-saveas-what></div>
      <div class="frow-hint" data-frow-saveas-toll></div>
      <input class="frow-name" data-frow-saveas-name type="text" spellcheck="false" autocomplete="off" aria-label="File name" />
      <div class="frow-row">
        <button type="button" class="frow-go" data-frow-saveas-go>SAVE</button>
        <button type="button" data-frow-saveas-cancel>CANCEL</button>
      </div>
    </div>
  </div>`;

  const wake = (button, title) => {
    if (!button) return;
    button.disabled = false;
    button.classList.remove('dormant');
    button.removeAttribute('aria-disabled');
    if (title) button.title = title;
  };
  const blobUrl = blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const download = (text, name) => {
    const url = URL.createObjectURL(new File([text], name, { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  // opts.page      MODEL's `then` for NEW (e.g. 'specs').
  // opts.what      words for the SAVE AS card ("The drawing with its ...").
  // opts.settle    async; every change this page holds written to the store.
  // opts.status    text => void; where the page says things.
  // opts.printscreen  optional () => void; wires PRINTSCREEN when given.
  const wire = (opts = {}) => {
    const store = window.SharedFileStore;
    const say = text => { try { opts.status?.(text); } catch { /* quiet */ } };
    const settle = async () => { try { await opts.settle?.(); } catch { /* said by the page */ } };
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const holder = document.createElement('div');
    holder.innerHTML = HTML;
    while (holder.firstElementChild) document.body.appendChild(holder.firstElementChild);

    const fileNew = document.getElementById('file-new');
    const fileOpen = document.getElementById('file-open');
    const fileSave = document.getElementById('save');
    const fileSaveAs = document.getElementById('file-save-as');
    const fileExt = document.getElementById('file-ext');
    const fileInput = document.getElementById('file-input');
    const printscreen = document.getElementById('printscreen');
    const askScrim = document.querySelector('[data-frow-ask]');
    const saveAsScrim = document.querySelector('[data-frow-saveas]');
    const saveAsName = document.querySelector('[data-frow-saveas-name]');
    saveAsScrim.querySelector('[data-frow-saveas-what]').textContent = opts.what || 'The drawing, as MODEL’s SAVE AS writes it.';

    const extension = () => (fileExt && fileExt.value) || 'draft';
    const fileName = () => window.DraftDrawingFormat?.drawingFileName
      ? window.DraftDrawingFormat.drawingFileName(extension()) : `drawing.${extension()}`;

    // THE STORED DRAWING'S TEXT, its underlay pictures packed in as MODEL's
    // withUnderlayFiles does (`underlayFiles`, a data URL by underlay id).
    let storedAsRead = null;   // the store's own text behind the last copy made
    const storedText = async () => {
      await settle();
      let text = null;
      try {
        const file = await store.loadSharedFile(BUCKET);
        text = file ? await file.text() : null;
      } catch { text = null; }
      if (!text) return null;
      storedAsRead = text;
      let parsed = null;
      try { parsed = JSON.parse(text); } catch { return text; }
      const list = (parsed?.underlays || []).filter(u => u && u.id != null);
      if (!list.length || !store.loadNamedFile) return text;
      const packed = {};
      for (const u of list) {
        try {
          const pic = await store.loadNamedFile(u.id, 'underlays');
          if (pic) packed[u.id] = { name: pic.name || String(u.id), dataUrl: await blobUrl(pic) };
        } catch (error) { console.warn(`FILE ROW: underlay ${u.id} could not be packed:`, error); }
      }
      return Object.keys(packed).length ? JSON.stringify({ ...parsed, underlayFiles: packed }) : text;
    };
    const saveCurrent = async () => {
      const text = await storedText();
      if (text) { download(text, fileName()); store.noteDiskCopy(storedAsRead); }
      return !!text;
    };

    // ── NEW / OPEN: SAVE CURRENT OR DISCARD FIRST, ONE CARD FOR BOTH ──
    let afterAsk = () => {};
    const ask = (title, text, then) => {
      askScrim.querySelector('[data-frow-ask-title]').textContent = title;
      askScrim.querySelector('[data-frow-ask-text]').textContent = text;
      afterAsk = then;
      askScrim.hidden = false;
    };
    const closeAsk = () => { askScrim.hidden = true; };
    askScrim.querySelector('[data-frow-ask-cancel]').addEventListener('click', closeAsk);
    askScrim.addEventListener('click', event => { if (event.target === askScrim) closeAsk(); });
    askScrim.querySelector('[data-frow-ask-discard]').addEventListener('click', () => { closeAsk(); afterAsk(); });
    askScrim.querySelector('[data-frow-ask-save]').addEventListener('click', async () => {
      await saveCurrent();
      closeAsk();
      // A beat for the download to start before the page goes.
      setTimeout(() => afterAsk(), 300);
    });

    if (fileNew && store) {
      const goNew = () => {
        window.location.href = `./MODEL.html?new=1&then=${encodeURIComponent(opts.page || '')}&asked=1`;
      };
      wake(fileNew, 'NEW — save or discard this drawing, then start a blank one and come back here');
      fileNew.addEventListener('click', async () => {
        await settle();
        ask('New drawing', 'NEW clears this drawing from this browser. Save a copy to your computer first?', goNew);
      });
    }

    if (fileOpen && fileInput && store) {
      wake(fileOpen, 'OPEN — open a drawing file in place of this one');
      fileOpen.addEventListener('click', async () => {
        await settle();
        // JUST SAVED TO THE COMPUTER, NOTHING TO ASK (shared-file-store onDisk).
        if (await store.onDisk(BUCKET)) { fileInput.click(); return; }
        ask('Open a drawing', 'SAVE keeps this drawing in this browser only, and OPEN replaces it. Save a copy to your computer first?',
          () => fileInput.click());
      });
      fileInput.addEventListener('change', async event => {
        const file = event.target.files && event.target.files[0];
        event.target.value = '';
        if (!file) return;
        let parsed;
        try { parsed = JSON.parse(await file.text()); } catch { parsed = null; }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          say(/\.zip$/i.test(file.name)
            ? 'A .zip opens in the MODEL space (OPEN there).'
            : 'That file is not a drawing.');
          return;
        }
        // ITS PICTURES BACK INTO THIS BROWSER'S STORE, as MODEL's OPEN does.
        const packed = parsed.underlayFiles;
        if (packed && typeof packed === 'object') {
          for (const [id, entry] of Object.entries(packed)) {
            if (!entry || typeof entry.dataUrl !== 'string' || !entry.dataUrl.startsWith('data:')) continue;
            try {
              const blob = await (await fetch(entry.dataUrl)).blob();
              await store.saveNamedFile(new File([blob], id, { type: blob.type }), 'underlays');
            } catch (error) { console.warn(`FILE ROW: underlay ${id} could not be unpacked:`, error); }
          }
        }
        delete parsed.underlayFiles;
        await settle();
        await store.saveSharedFile(
          new File([JSON.stringify(parsed)], 'model-drawing.json', { type: 'application/json' }), BUCKET);
        store.noteDiskCopy(JSON.stringify(parsed));
        window.location.reload();
      });
    }

    // ── SAVE: nothing held back, and said so ──
    if (fileSave && store) {
      wake(fileSave, 'SAVE — written into the drawing in this browser; SAVE AS puts a copy on your computer');
      fileSave.textContent = 'SAVE';
      fileSave.addEventListener('click', async () => {
        await settle();
        say('Saved with the drawing.');
      });
    }

    // ── SAVE AS: a name, then the file ──
    if (fileExt) wake(fileExt);
    if (fileSaveAs && store) {
      wake(fileSaveAs, 'SAVE AS — download the drawing under a name you pick');
      const close = () => { saveAsScrim.hidden = true; };
      // A SAVE AS COSTS A BONE, refused at 0 (jb, 11 Nov 2026) -- the same
      // rule as MODEL's card (model/17-boot-save.js) and LAYOUT's, taken once
      // the file is on the disk. The SAVE CURRENT rescue on the NEW / OPEN
      // card stays free, as it is on LAYOUT.
      const tollLine = saveAsScrim.querySelector('[data-frow-saveas-toll]');
      const toll = () => Number(window.DraftBoneWallet?.COSTS?.saveToComputer) || 0;
      const affordable = () => !window.DraftBoneWallet || !toll()
        || window.DraftBoneWallet.read().balance >= toll();
      const paintToll = () => {
        const W = window.DraftBoneWallet;
        if (!W || !toll()) { tollLine.textContent = ''; return; }
        const held = W.read().balance;
        tollLine.textContent = held < toll()
          ? `SAVE AS costs ${W.bonesWord(toll())} and you have ${held}. A free bone drips in every hour. SAVE (to this browser) is still free.`
          : `Costs ${W.bonesWord(toll())} (you have ${held}).`;
        tollLine.style.color = held < toll() ? 'var(--ink-warn)' : '';
      };
      fileSaveAs.addEventListener('click', async () => {
        await settle();
        saveAsName.value = fileName();
        paintToll();
        saveAsScrim.hidden = false;
        saveAsName.focus();
        saveAsName.select();
      });
      const go = async () => {
        let name = saveAsName.value.trim() || fileName();
        if (!/\.(draft|json|model|plan)$/i.test(name)) name += `.${extension()}`;
        if (!affordable()) { paintToll(); return; }
        close();
        const text = await storedText();
        if (!text) { say('No drawing to save.'); return; }
        download(text, name);
        store.noteDiskCopy(storedAsRead);
        if (window.DraftBoneWallet && toll()) {
          window.DraftBoneWallet.spend(toll());
          window.dispatchEvent(new CustomEvent('draft-bones-changed'));
        }
        say(`Saved a copy as ${name}.`);
        // SAVE BACKUP FILE TO EMAIL -- offered only after a local save.
        window.DraftBackupEmail?.offer({ name, blob: new Blob([text], { type: 'application/json' }) });
      };
      saveAsScrim.querySelector('[data-frow-saveas-go]').addEventListener('click', go);
      saveAsScrim.querySelector('[data-frow-saveas-cancel]').addEventListener('click', close);
      saveAsScrim.addEventListener('click', event => { if (event.target === saveAsScrim) close(); });
      saveAsName.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); go(); }
        else if (event.key === 'Escape') { event.preventDefault(); close(); }
      });
    }

    if (printscreen && typeof opts.printscreen === 'function') {
      wake(printscreen, opts.printscreenTitle || 'PRINTSCREEN — print this page');
      printscreen.addEventListener('click', () => opts.printscreen());
    }
  };

  window.DraftFileRow = Object.freeze({ wire });
})();
