// FILES -- everything in a house's online folder, for the customer to
// download, and for jb to fill.
//
// jb, 28 Nov 2026: "can we arrange a FILE for each house project i mean a
// folder for each project", "so the user can enter a html that shows them
// the files available to them", "and i can store zips and also have a
// viewer area in there for them", and, asked whether the viewer and this
// could be one program, "ok sounds good". So the customer's link opens the
// house in 3D as before, and a FILES button lists that house's folder:
// the drawing on screen and whatever jb put beside it (zips, PDFs, photos),
// each a DOWNLOAD. Downloads cost no bones.
//
// ONLY jb PUTS ANYTHING THERE (jb: "don't allow the user to save anything
// in there , only i will they can save onto their computer"). The customer
// side has no upload at all; jb's side is in the PROJECTS panel (shown only
// with 3DBONES on the pad), where each project's FILES press opens its
// folder with ADD FILES and DELETE, and the Worker checks the password on
// every one of those (workers/projects/worker.mjs: GET /f/NAME and
// /f/NAME/FILE open to all, PUT and DELETE behind the password).
(function () {
  'use strict';
  if (window.DraftViewerFiles) return;

  const $ = id => document.getElementById(id);
  const V = () => window.DraftViewer;
  const P = () => window.DraftViewerProjects;
  const api = () => (P() && P().PROJECTS_API) || 'https://roughdrafter-projects.bluejetty.workers.dev';
  const MAX_BYTES = 25 * 1024 * 1024;

  const sizeWords = n => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);
  const whenWords = iso => {
    const d = new Date(iso);
    if (!iso || Number.isNaN(d.getTime())) return '';
    return d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  };
  const fileUrl = (name, fileName) => `${api()}/f/${encodeURIComponent(name)}/${encodeURIComponent(fileName)}`;
  const cleanFileName = raw => String(raw || '').replace(/[^\w.\- ()]+/g, '').replace(/^[.\s]+/, '').trim().slice(0, 120);

  // A file handed to the browser to keep, from a Blob.
  function keep(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function button(label, title, on, cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.title = title;
    if (cls) b.className = cls;
    b.addEventListener('click', on);
    return b;
  }

  // What is in a folder: { name, drawing, files } or null (said why).
  async function folder(name, say) {
    let res;
    try {
      res = await fetch(`${api()}/f/${encodeURIComponent(name)}`, { cache: 'no-cache' });
    } catch (e) {
      say('Could not reach the project store for the files.', true);
      return null;
    }
    if (res.status === 404) return { name, drawing: null, files: [] };
    if (!res.ok) { say(`The project store said no (${res.status}) to the files.`, true); return null; }
    return res.json();
  }

  // ── THE CUSTOMER'S SIDE: the FILES button and its list ──────────────────
  let shown = null; // the project whose FILES button is up
  const sayFiles = (text, warn) => {
    const el = $('files-said');
    el.textContent = text || '';
    el.classList.toggle('warn', !!warn);
  };

  async function downloadDrawing(name, fileName, b) {
    const was = b.textContent;
    b.textContent = 'GETTING...';
    try {
      const res = await fetch(`${api()}/p/${encodeURIComponent(name)}`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(String(res.status));
      keep(await res.blob(), res.headers.get('X-File-Name') || fileName);
      sayFiles('');
    } catch (e) {
      sayFiles('That file did not come down. Try again in a moment.', true);
    }
    b.textContent = was;
  }

  function fileRow(table, { title, info, act }) {
    const tr = table.insertRow();
    const td = tr.insertCell();
    const b = document.createElement('b');
    b.textContent = title;
    const small = document.createElement('small');
    small.textContent = info;
    td.append(b, small);
    const acts = tr.insertCell();
    acts.className = 'acts';
    acts.append(act);
    return tr;
  }

  function paintCustomerList(f) {
    const table = $('files-list');
    table.textContent = '';
    $('files-title').textContent = `${f.name.toUpperCase()} · FILES`;
    if (f.drawing) {
      const tr = fileRow(table, {
        title: f.drawing.fileName || `${f.name}.draft`,
        info: `The house on screen · saved ${whenWords(f.drawing.uploadedAt)} · ${sizeWords(f.drawing.size)}`,
        act: button('DOWNLOAD', 'Keep a copy of the drawing on this computer',
          e => downloadDrawing(f.name, f.drawing.fileName || `${f.name}.draft`, e.target)),
      });
      tr.dataset.file = 'drawing';
    }
    f.files.forEach(file => {
      const a = document.createElement('a');
      a.href = fileUrl(f.name, file.fileName);
      a.download = file.fileName;
      a.textContent = 'DOWNLOAD';
      a.className = 'btn';
      a.title = `Keep ${file.fileName} on this computer`;
      const tr = fileRow(table, { title: file.fileName, info: `${whenWords(file.uploadedAt)} · ${sizeWords(file.size)}`, act: a });
      tr.dataset.file = file.fileName;
    });
    if (!f.drawing && !f.files.length) {
      const td = table.insertRow().insertCell();
      td.colSpan = 2;
      td.textContent = 'Nothing here yet.';
    }
    document.body.dataset.files = String(f.files.length);
  }

  async function openFiles(want) {
    const panel = $('files');
    const on = want == null ? panel.hidden : !!want;
    if (on) V().closeOthers('files');
    panel.hidden = !on;
    $('files-open').classList.toggle('lit', on);
    if (!on || !shown) return;
    sayFiles('Getting the list...');
    const f = await folder(shown, sayFiles);
    if (!f) return;
    sayFiles('');
    paintCustomerList(f);
  }

  // The FILES button is up while a house opened by its link (or from the
  // PROJECTS list) is on screen; a file opened from this computer takes it
  // down, because that house has no folder.
  function projectChanged() {
    const name = V() && V().state && V().state.project;
    const clean = name && P() && P().cleanName(name);
    const ok = !!clean && document.body.dataset.project === clean && document.body.dataset.embed !== '1';
    shown = ok ? clean : null;
    $('files-open').hidden = !ok;
    if (!ok && !$('files').hidden) V().closePanel('files');
  }

  // ── jb's SIDE: a project's folder in the PROJECTS panel ─────────────────
  let managing = null;
  const sayAdmin = (text, warn) => {
    const el = $('projects-said');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('warn', !!warn);
  };

  async function paintFolder() {
    const box = $('projects-folder');
    if (!managing) { box.hidden = true; return null; }
    box.hidden = false;
    $('projects-folder-title').textContent = `${managing.toUpperCase()} FOLDER`;
    const f = await folder(managing, sayAdmin);
    if (!f) return null;
    const table = $('projects-folder-list');
    table.textContent = '';
    if (f.drawing) {
      fileRow(table, {
        title: f.drawing.fileName || `${managing}.draft`,
        info: `The house · ${whenWords(f.drawing.uploadedAt)} · ${sizeWords(f.drawing.size)}`,
        act: document.createTextNode(''),
      });
    }
    f.files.forEach(file => {
      const del = button('DELETE', `Take ${file.fileName} out of the folder for good`, e => {
        const b = e.target;
        if (!b.classList.contains('sure')) {
          b.classList.add('sure'); b.textContent = 'SURE?';
          setTimeout(() => { b.classList.remove('sure'); b.textContent = 'DELETE'; }, 4000);
          return;
        }
        removeFile(file.fileName);
      });
      const tr = fileRow(table, { title: file.fileName, info: `${whenWords(file.uploadedAt)} · ${sizeWords(file.size)}`, act: del });
      tr.dataset.file = file.fileName;
    });
    if (!f.files.length) {
      const td = table.insertRow().insertCell();
      td.colSpan = 2;
      td.textContent = 'No other files yet. ADD FILES puts zips, PDFs or photos here for the customer.';
    }
    document.body.dataset.folderFiles = f.files.map(x => x.fileName).join(',');
    return f;
  }

  function manage(name) {
    managing = managing === name ? null : name;
    sayAdmin('');
    paintFolder();
    if (managing) $('projects-folder').scrollIntoView({ block: 'nearest' });
  }

  async function addFiles(list) {
    const name = managing;
    if (!name || !list || !list.length) return 0;
    let done = 0;
    for (const file of list) {
      const fileName = cleanFileName(file.name);
      if (!fileName) { sayAdmin(`${file.name}: that name has nothing left to keep.`, true); continue; }
      if (file.size > MAX_BYTES) { sayAdmin(`${file.name} is over 25 MB and was not added.`, true); continue; }
      sayAdmin(`Adding ${fileName} to ${name}...`);
      let res;
      try {
        res = await fetch(fileUrl(name, fileName), { method: 'PUT', headers: P().authed(), body: file });
      } catch (e) { sayAdmin('Could not reach the project store. Nothing more was added.', true); break; }
      if (res.status === 401) { P().refused(); return done; }
      if (!res.ok) {
        let why = `(${res.status})`;
        try { why = (await res.json()).error || why; } catch (e) { /* not JSON */ }
        sayAdmin(`${fileName} not added: ${why}`, true);
        continue;
      }
      done += 1;
    }
    if (done) sayAdmin(`${done} file${done === 1 ? '' : 's'} added to ${name}. The customer sees them under FILES.`);
    await paintFolder();
    if (shown === name && !$('files').hidden) openFiles(true);
    return done;
  }

  async function removeFile(fileName) {
    const name = managing;
    let res;
    try {
      res = await fetch(fileUrl(name, fileName), { method: 'DELETE', headers: P().authed() });
    } catch (e) { sayAdmin('Could not reach the project store.', true); return false; }
    if (res.status === 401) { P().refused(); return false; }
    if (!res.ok) { sayAdmin(`The project store said no (${res.status}).`, true); return false; }
    sayAdmin(`${fileName} is out of ${name}.`);
    await paintFolder();
    return true;
  }

  function boot() {
    if (!$('files') || !V()) return;
    $('files-open').addEventListener('click', () => openFiles());
    $('files-close').addEventListener('click', () => openFiles(false));
    if ($('projects-folder')) {
      $('projects-add-files').addEventListener('click', () => $('projects-folder-file').click());
      $('projects-folder-file').addEventListener('change', e => {
        const list = [...e.target.files];
        e.target.value = '';
        addFiles(list);
      });
      $('projects-folder-close').addEventListener('click', () => manage(managing));
    }
    new MutationObserver(projectChanged).observe(document.body, { attributes: true, attributeFilter: ['data-project'] });
    // A house from this computer has no folder.
    if ($('file')) {
      $('file').addEventListener('change', () => {
        if (V().state) V().state.project = null;
        delete document.body.dataset.project;
        projectChanged();
      });
    }
    projectChanged();
  }

  window.DraftViewerFiles = Object.freeze({ openFiles, manage, addFiles, removeFile, folder });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
