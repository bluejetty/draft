// THE BUILD RECORDING (jb, 5 Dec 2026): "basically 'record' all the stuff
// the user does when making the house in a seperate file ... once the user is
// done, can use that file to create a video (without any gaps waiting coffee
// breaks etc.) ... show all the button presses and explain what happens".
// His rulings the same day: ALWAYS ON, no RECORD button; the recording is a
// SEPARATE FILE that rides in SAVE AS ZIP; the video is made later FROM this
// file ("then when they want a recording it is produced from the information
// in that file"), so nothing is filmed while drafting.
//
// WHAT IS KEPT. Not pictures: the presses. Every click, key, wheel turn and
// typed value on MODEL, with the gap before it, plus the drawing as it stood
// when the recording began. A click on the plan is kept in FEET (where on the
// house it landed) with the view it was made in, so the replay lands on the
// same corner whatever size the replay's screen is. A click on a button is
// kept as the way to find that button again (its id path) and its words
// (WALL, SAVE AS ZIP), which is what the video's caption and narration read.
//
// WHY NOT THE UNDO LIST. undoStack's entries hold live objects and closures
// (about 200 different shapes across model/*.js); they cannot be written to a
// file and played back. The presses can, and they are also what the video is
// meant to show.
//
// MOUSE MOVES ARE SAMPLED, NOT KEPT: a few a second over the plan, more while
// a button is held (a drag), and always the last one before a press, because
// a typed length goes the way the cursor points. A day of drafting stays a
// few megabytes at most.
//
// WHERE IT LIVES. This browser's IndexedDB, in its own database, in pieces of
// CHUNK events so a flush rewrites only the newest piece. It carries on across
// reloads and days. NEW starts a fresh one, so does OPEN of a plain .draft; a
// zip that carries a recording carries it on. Only the tab that holds the
// drawing's edit lease records, so two tabs never interleave.
//
// A DRAWING CHANGED ELSEWHERE (LAYOUT, PROJECT, EXT. FINISH, another tab)
// cannot be replayed from MODEL's presses, so when MODEL opens on a stored
// drawing that is not the one it last saved, the recording takes a
// CHECKPOINT: the whole drawing as it now stands, which the replay loads.
(function () {
  'use strict';

  const FORMAT = 'rough-drafter-build-recording';
  const VERSION = 1;
  const DB_NAME = 'draft-build-recording';
  const STORE = 'kv';
  const CHUNK = 1000;
  const FLUSH_MS = 4000;
  // THE TAIL, written at once as the page goes. An IndexedDB write started on
  // pagehide does not always land, and a press that leaves the page (DRAW
  // GARAGE saves and goes to the BONEYARD to grow the bones) is the one press
  // the replay cannot do without. localStorage is written before the page
  // goes; the next load folds it back in.
  const TAIL_KEY = 'draft-build-recording-tail';
  const MOVE_MS = 150;        // a hover sample over the plan, at most this often
  const DRAG_MS = 60;         // while a button is held
  const MOVE_PX = 3;          // and only once the cursor has gone this far
  const LABEL_MAX = 40;

  // ── small pure helpers (exported for the tests) ──────────────────────────
  // A STRING FINGERPRINT, to tell "the drawing MODEL last saved" from "a
  // drawing somebody else changed". Not security; two 32-bit FNV runs.
  const fingerprint = text => {
    const s = String(text == null ? '' : text);
    let a = 0x811c9dc5, b = 0x01000193 ^ s.length;
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charCodeAt(i);
      a = Math.imul(a ^ c, 0x01000193) >>> 0;
      b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
    }
    return `${s.length.toString(36)}-${a.toString(36)}-${b.toString(36)}`;
  };

  const round = (n, places = 3) => {
    const k = 10 ** places;
    return Math.round(Number(n) * k) / k;
  };

  const mods = e => (e.shiftKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.altKey ? 4 : 0) | (e.metaKey ? 8 : 0);

  const clip = text => {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    return t.length > LABEL_MAX ? `${t.slice(0, LABEL_MAX - 1)}…` : t;
  };

  // THE WORDS ON WHAT WAS PRESSED: the button's own text, else its title or
  // aria-label, else its placeholder. What the caption will say.
  const PRESSABLE = 'button, a, label, select, input, textarea, summary, [role="button"], [role="tab"], [data-tool], [title]';
  const labelOf = el => {
    if (!el || el.nodeType !== 1) return '';
    const host = el.closest(PRESSABLE) || el;
    // A TOOL KEY says its name, not its letter and its name run together.
    const named = host.querySelector && host.querySelector('[data-tool-name]');
    if (named && clip(named.textContent)) return clip(named.textContent);
    const own = host.tagName === 'INPUT' || host.tagName === 'TEXTAREA' || host.tagName === 'SELECT' ? '' : host.textContent;
    return clip(own) || clip(host.getAttribute('aria-label')) || clip(host.getAttribute('title'))
      || clip(host.getAttribute('placeholder')) || clip(host.getAttribute('name')) || '';
  };

  // THE WAY BACK TO AN ELEMENT: from the nearest ancestor with an id, a chain
  // of tag:nth-of-type. Plus the element's first data-* attribute, a second
  // way in if the panel has been rebuilt with its children in another order.
  const cssId = id => (window.CSS && CSS.escape ? CSS.escape(id) : String(id).replace(/[^\w-]/g, '\\$&'));
  const pathOf = el => {
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && node !== document.documentElement) {
      if (node.id) { parts.unshift(`#${cssId(node.id)}`); return parts.join(' > '); }
      const tag = node.tagName.toLowerCase();
      let nth = 1;
      for (let sib = node.previousElementSibling; sib; sib = sib.previousElementSibling) {
        if (sib.tagName === node.tagName) nth += 1;
      }
      parts.unshift(`${tag}:nth-of-type(${nth})`);
      node = node.parentElement;
    }
    return parts.length ? `html > ${parts.join(' > ')}` : 'html';
  };
  const dataHint = el => {
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      for (const attr of node.attributes) {
        if (attr.name.startsWith('data-') && attr.name !== 'data-view' && attr.value.length <= 60) {
          return attr.value ? `[${attr.name}="${attr.value.replace(/"/g, '\\"')}"]` : `[${attr.name}]`;
        }
      }
      if (node.id) return null;
    }
    return null;
  };
  // WHERE IN THE ELEMENT, as a share of its box, for grips and sliders.
  const within = (el, e) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || e.clientX == null) return null;
    return [round((e.clientX - r.left) / r.width, 3), round((e.clientY - r.top) / r.height, 3)];
  };
  const describe = (el, e) => {
    const out = { p: pathOf(el) };
    const hint = dataHint(el);
    if (hint) out.h = hint;
    const label = labelOf(el);
    if (label) out.l = label;
    const at = e && within(el, e);
    if (at) out.f = at;
    return out;
  };

  // ── the store: its own IndexedDB, one key per piece ─────────────────────
  let dbPromise = null;
  const openDb = () => {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('no IndexedDB')); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch(error => { dbPromise = null; throw error; });
    return dbPromise;
  };
  const tx = async (mode, run) => {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const store = t.objectStore(STORE);
      let result;
      Promise.resolve(run(store, value => { result = value; })).catch(reject);
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  };
  const getKey = key => tx('readonly', (store, done) => {
    const req = store.get(key);
    req.onsuccess = () => done(req.result);
  });

  // ── the recording in hand ────────────────────────────────────────────────
  // head: { format, version, id, startedAt, build, start: drawing text,
  //         lastSaved: fingerprint, chunks: n, count }
  // events: every event, oldest first. Each is { t: ms since the last one,
  //         e: kind, ... }. Kinds:
  //   s   a MODEL session began (page load)            at, w, h, b(uild), li (the lights)
  //   cp  checkpoint: the drawing as it now stands     d (drawing text), why
  //   v   the plan's view changed                      cx, cz, s(cale), w, h
  //   pd / pu / pm   pointer down / up / move           on the plan: x, z (feet), b(uttons), m(ods), n (button)
  //                                                     elsewhere: el (describe), b, m, n
  //   c / dc / cm    click / double click / right click the same
  //   wh  wheel                                        dy, x, z or el
  //   kd / ku  key down / up                           k(ey), c(ode), m, el if in a box,
  //                                                     mo: the card up when a key went down
  //   in  a box's value                                el, v
  //   ch  a choice changed (select, tick)              el, v
  //   f   a file was picked                            el, n (names only)
  //   mk  a video was made here (MAKE VIDEO)           d(rawing text), n (last part number), q, tool, li
  //
  // THE LIGHTS (`li`): the T-SQUARE, the PROTRACTOR and its step, the 1'
  // FOOT, SNAP and TRACK, as they stood. They are this browser's settings,
  // not the drawing's, so the replay cannot know them any other way -- and a
  // press on the T-square is a TOGGLE: played from the wrong start it turns
  // the T-square OFF where the drafter turned it on, and every line after it
  // comes out angled (jb, 11 Dec 2026: "the lines i drew were straight and
  // they changes to angled lines").
  let head = null;
  let events = [];
  let flushedChunks = new Map();   // chunk index -> event count already written
  let headDirty = false;
  let lastAt = 0;
  let flushTimer = null;
  let ready = false;
  let host = null;                 // what attach() was handed
  let lastView = null;
  let lastMove = null;             // { at, x, y } of the last kept move
  let pendingMove = null;          // the newest unkept move, kept before the next press
  let listening = false;
  // WHICH START WON. NEW and OPEN can land while a page load's resume is still
  // reading the store; the later start wins and the earlier one stands down.
  let generation = 0;

  const newId = () => `rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const buildId = () => (window.DraftBuildId && window.DraftBuildId.id)
    || (document.querySelector('meta[name="draft-build"]') || {}).content || 'dev';

  const recording = () => !!(ready && head && host && (!host.canRecord || host.canRecord()));

  const push = (event, { force = false } = {}) => {
    if (!head || (!force && !recording())) return;
    const now = Date.now();
    event.t = lastAt ? Math.max(0, now - lastAt) : 0;
    lastAt = now;
    events.push(event);
    head.count = events.length;
    scheduleFlush();
  };

  // ── flushing ─────────────────────────────────────────────────────────────
  const scheduleFlush = () => {
    if (flushTimer) return;
    flushTimer = setTimeout(() => { flushTimer = null; flush().catch(() => {}); }, FLUSH_MS);
  };
  let flushing = null;
  const flush = async () => {
    if (!head) return;
    if (flushing) { await flushing; }
    const run = (async () => {
      const total = Math.ceil(events.length / CHUNK);
      const writes = [];
      for (let i = 0; i < total; i += 1) {
        const slice = events.slice(i * CHUNK, (i + 1) * CHUNK);
        if (flushedChunks.get(i) === slice.length) continue;
        writes.push([i, slice]);
      }
      if (!writes.length && !headDirty && head.chunks === total) return;
      head.chunks = total;
      const headCopy = { ...head };
      await tx('readwrite', store => {
        store.put(headCopy, 'head');
        for (const [i, slice] of writes) store.put(slice, `chunk:${i}`);
      });
      writes.forEach(([i, slice]) => flushedChunks.set(i, slice.length));
      headDirty = false;
    })();
    flushing = run;
    try { await run; } finally { if (flushing === run) flushing = null; }
  };

  const clearStore = () => tx('readwrite', store => { store.clear(); });

  // How many events from the start are surely in the store.
  const flushedCount = () => {
    let n = 0;
    for (let i = 0; ; i += 1) {
      const done = flushedChunks.get(i) || 0;
      n += done;
      if (done < CHUNK) return n;
    }
  };
  const writeTail = () => {
    if (!head) return;
    try {
      const from = flushedCount();
      localStorage.setItem(TAIL_KEY, JSON.stringify({
        id: head.id, from, lastSaved: head.lastSaved, events: events.slice(from),
      }));
    } catch { /* a full store: the flush below is all there is */ }
  };
  const dropTail = () => { try { localStorage.removeItem(TAIL_KEY); } catch { /* nothing kept */ } };
  // The tail of THIS recording, laid over what the store held.
  const withTail = stored => {
    let tail = null;
    try { tail = JSON.parse(localStorage.getItem(TAIL_KEY) || 'null'); } catch { tail = null; }
    dropTail();
    if (!tail || !stored || tail.id !== stored.head.id || !Array.isArray(tail.events)) return stored;
    const from = Math.max(0, Math.min(Number(tail.from) || 0, stored.events.length));
    if (from + tail.events.length <= stored.events.length) return stored;
    return {
      head: { ...stored.head, lastSaved: tail.lastSaved != null ? tail.lastSaved : stored.head.lastSaved },
      events: stored.events.slice(0, from).concat(tail.events),
      grew: true,
    };
  };

  const loadStored = async () => {
    const stored = await getKey('head');
    if (!stored || stored.format !== FORMAT) return null;
    const all = [];
    for (let i = 0; i < (stored.chunks || 0); i += 1) {
      const slice = await getKey(`chunk:${i}`);
      if (Array.isArray(slice)) all.push(...slice);
    }
    return { head: stored, events: all };
  };

  const take = (h, list) => {
    head = h;
    events = list;
    head.count = events.length;
    flushedChunks = new Map();
    lastView = null;
    lastMove = null;
    pendingMove = null;
    lastAt = Date.now();
  };

  // THE LIGHTS AS THEY STAND: asked of the page when it is attached, else
  // read where the page keeps them (a page load reads them from there too).
  const SKIN_KEY = 'draft-skin';
  const lightsNow = () => {
    try { if (host && typeof host.lights === 'function') return host.lights(); } catch { /* read the store */ }
    let kept = {};
    try { kept = JSON.parse(localStorage.getItem(SKIN_KEY) || 'null') || {}; } catch { kept = {}; }
    return { tsquare: kept.tsquare !== false, protractor: false, foot: kept.footLight !== false,
      snap: kept.snapLight !== false, track: kept.trackLight !== false, step: kept.protractorStep === 30 ? 30 : 45,
      ...(kept.footStepIn === 1 || kept.footStepIn === 6 ? { footIn: kept.footStepIn } : {}) };
  };

  const sessionEvent = () => ({
    e: 's', at: new Date().toISOString(), b: buildId(), q: location.search,
    w: Math.round(window.innerWidth), h: Math.round(window.innerHeight), li: lightsNow(),
  });

  // A FRESH RECORDING on this drawing text. Everything before it is thrown
  // away: NEW and OPEN mean a different house.
  const begin = async (drawingText, why = 'new') => {
    generation += 1;
    take({
      format: FORMAT, version: VERSION, id: newId(), startedAt: new Date().toISOString(),
      build: buildId(), why, start: String(drawingText || ''), lastSaved: fingerprint(drawingText), chunks: 0, count: 0,
    }, []);
    dropTail();
    headDirty = true;
    ready = true;
    push(sessionEvent(), { force: true });
    noteView(true);
    try { await clearStore(); } catch { /* the flush below says the same thing again */ }
    flushedChunks = new Map();
    await flush().catch(() => {});
    return head.id;
  };

  // THE RECORDING A ZIP CARRIED, picked up where it stopped. Its own start
  // drawing stays the start; the drawing in the zip is what MODEL last saved.
  const adopt = async (recordingText, drawingText) => {
    let parsed;
    try { parsed = parseRecording(recordingText); } catch { return false; }
    generation += 1;
    take({ ...parsed.head, chunks: 0, lastSaved: fingerprint(drawingText) }, parsed.events);
    dropTail();
    headDirty = true;
    ready = true;
    push(sessionEvent(), { force: true });
    noteView(true);
    try { await clearStore(); } catch { /* flush retries */ }
    flushedChunks = new Map();
    await flush().catch(() => {});
    return true;
  };

  // A PAGE LOAD: carry on with what this browser holds, or start one on the
  // stored drawing if there is none. A stored drawing MODEL did not save
  // last is taken in as a checkpoint.
  const resume = async storedText => {
    if (ready) return 'already';
    const mine = ++generation;
    let stored = null;
    try { stored = await loadStored(); } catch { stored = null; }
    if (mine !== generation || ready) return 'already';
    stored = withTail(stored);
    if (!stored) { await begin(storedText || '', 'first-open'); return 'began'; }
    take(stored.head, stored.events);
    // A TAIL folded in is not in the store yet: every chunk is written again.
    if (!stored.grew) {
      for (let i = 0; i < (stored.head.chunks || 0); i += 1) {
        flushedChunks.set(i, events.slice(i * CHUNK, (i + 1) * CHUNK).length);
      }
    } else headDirty = true;
    ready = true;
    push(sessionEvent(), { force: true });
    if (storedText != null && fingerprint(storedText) !== head.lastSaved) {
      push({ e: 'cp', why: 'changed-outside-model', d: String(storedText) }, { force: true });
      head.lastSaved = fingerprint(storedText);
      headDirty = true;
    }
    noteView(true);
    await flush().catch(() => {});
    return 'resumed';
  };

  // A VIDEO WAS MADE HERE (MAKE VIDEO's parts): the drawing as it stood and
  // the last part number, so NEW PART ONLY starts from this point next time.
  // The tool in hand and the page's address go with it: the next part picks
  // up with the same tool armed, on the same level and view.
  const mark = async (drawingText, part, tool = null) => {
    if (!head) return false;
    push({ e: 'mk', d: String(drawingText || ''), n: Number(part) || 0, q: location.search, ...(tool ? { tool } : {}),
      li: lightsNow() }, { force: true });
    await flush().catch(() => {});
    return true;
  };

  // EVERY SAVE MODEL MAKES, so the next load can tell it from somebody else's.
  const noteSaved = text => {
    if (!head) return;
    head.lastSaved = fingerprint(text);
    headDirty = true;
    scheduleFlush();
  };

  // ── the file ─────────────────────────────────────────────────────────────
  const toText = () => {
    if (!head) return null;
    const { chunks: _c, lastSaved: _l, ...meta } = head;
    return JSON.stringify({ ...meta, count: events.length, events });
  };
  const parseRecording = text => {
    const parsed = JSON.parse(String(text));
    if (!parsed || parsed.format !== FORMAT) throw new Error('not a build recording');
    if (Number(parsed.version) > VERSION) throw new Error('written by a newer program');
    const list = Array.isArray(parsed.events) ? parsed.events : [];
    const { events: _e, ...rest } = parsed;
    return { head: { ...rest, count: list.length }, events: list };
  };
  const exportText = async () => {
    await flush().catch(() => {});
    return toText();
  };

  // ── listening ────────────────────────────────────────────────────────────
  const planCanvas = () => host && host.canvas;
  const onPlan = target => {
    const c = planCanvas();
    return !!(c && target === c);
  };
  const planPoint = e => {
    const c = planCanvas();
    const r = c.getBoundingClientRect();
    const w = host.toWorld(e.clientX - r.left, e.clientY - r.top);
    return { x: round(w.x), z: round(w.z) };
  };
  const noteView = (force = false) => {
    if (!host || !host.getView) return;
    const v = host.getView();
    if (!v) return;
    const c = planCanvas();
    const now = { cx: round(v.cx), cz: round(v.cz), s: round(v.scale, 4),
      w: c ? Math.round(c.clientWidth) : 0, h: c ? Math.round(c.clientHeight) : 0 };
    if (!force && lastView && lastView.cx === now.cx && lastView.cz === now.cz
      && lastView.s === now.s && lastView.w === now.w && lastView.h === now.h) return;
    lastView = now;
    push({ e: 'v', ...now }, { force });
  };

  // A press on the plan is where on the house, in feet; anywhere else, the
  // way back to what was pressed.
  const where = (e, target) => {
    if (onPlan(target)) return planPoint(e);
    return { el: describe(target, e) };
  };

  const keepPendingMove = () => {
    if (!pendingMove) return;
    const move = pendingMove;
    pendingMove = null;
    push(move.event);
    lastMove = { at: move.at, x: move.x, y: move.y };
  };

  const onPointer = kind => e => {
    if (!recording()) return;
    // A CLICK THE PAGE MADE ITSELF is not a press: T on the keyboard presses
    // the T-square chip with `.click()`, and kept, the replay played the T
    // AND that click -- two toggles, the T-square back where it was, and the
    // lines after it angled (jb, 11 Dec 2026). The key is the press.
    if (e.isTrusted === false) return;
    const target = e.target;
    if (!target || target.nodeType !== 1) return;
    if (kind === 'pm') {
      const plan = onPlan(target);
      const dragging = e.buttons !== 0;
      if (!plan && !dragging) return;
      const now = performance.now();
      const event = { e: 'pm', ...where(e, target), b: e.buttons };
      const moved = !lastMove || Math.hypot(e.clientX - lastMove.x, e.clientY - lastMove.y) >= MOVE_PX;
      const due = !lastMove || now - lastMove.at >= (dragging ? DRAG_MS : MOVE_MS);
      if (moved && due) {
        pendingMove = null;
        noteView();
        push(event);
        lastMove = { at: now, x: e.clientX, y: e.clientY };
      } else if (moved) {
        pendingMove = { event, at: now, x: e.clientX, y: e.clientY };
      }
      return;
    }
    keepPendingMove();
    if (onPlan(target)) noteView();
    const event = { e: kind, ...where(e, target), n: e.button, b: e.buttons };
    const m = mods(e);
    if (m) event.m = m;
    if (e.pointerType && e.pointerType !== 'mouse') event.pt = e.pointerType[0];
    push(event);
    // A PRESS CAN MOVE THE VIEW (a fit, a level change): caught on the way out.
    if (kind === 'pu' || kind === 'c') setTimeout(() => noteView(), 0);
  };

  const onWheel = e => {
    if (!recording()) return;
    const target = e.target;
    if (!target || target.nodeType !== 1) return;
    keepPendingMove();
    if (onPlan(target)) noteView();
    const event = { e: 'wh', ...where(e, target), dy: round(e.deltaY, 1) };
    if (e.deltaX) event.dx = round(e.deltaX, 1);
    const m = mods(e);
    if (m) event.m = m;
    push(event);
    setTimeout(() => noteView(), 0);
  };

  const typingBox = el => el && el.nodeType === 1
    && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  const secret = el => el && el.tagName === 'INPUT' && /password/i.test(el.type || '');

  const onKey = kind => e => {
    if (!recording()) return;
    if (e.isComposing) return;
    const target = e.target;
    if (secret(target)) return;
    if (kind === 'kd') keepPendingMove();
    const event = { e: kind, k: e.key, c: e.code };
    const m = mods(e);
    if (m) event.m = m;
    if (e.repeat) event.r = 1;
    if (typingBox(target)) event.el = describe(target);
    // THE CARD THE KEY WAS MEANT FOR (jb, 9 Dec 2026): an Enter that put
    // Gruff's garage lesson away came, in the replay, before the card was up,
    // went to the plan as "repeat the last command" and raised the drive-thru
    // over the garage corners. The replay waits for this card first.
    if (kind === 'kd') {
      const card = openCard();
      if (card) event.mo = card;
    }
    push(event);
    if (kind === 'ku') setTimeout(() => noteView(), 0);
  };

  const CARDS = '[role="dialog"], #build-choice, #file-guard, #save-as';
  const openCard = () => {
    for (const el of document.querySelectorAll(CARDS)) {
      if (!el.id || el.hidden || el.hasAttribute('data-shut') || !el.getClientRects().length) continue;
      if (getComputedStyle(el).visibility === 'hidden') continue;
      return el.id;
    }
    return null;
  };

  const onInput = e => {
    if (!recording()) return;
    const target = e.target;
    if (!typingBox(target) || secret(target)) return;
    if (target.type === 'file') return;
    const v = target.isContentEditable ? target.textContent : target.value;
    push({ e: 'in', el: describe(target), v: String(v == null ? '' : v) });
  };

  const onChange = e => {
    if (!recording()) return;
    const target = e.target;
    if (!target || target.nodeType !== 1 || secret(target)) return;
    if (target.tagName === 'INPUT' && target.type === 'file') {
      const names = Array.from(target.files || []).map(f => f.name);
      push({ e: 'f', el: describe(target), n: names });
      return;
    }
    const v = (target.type === 'checkbox' || target.type === 'radio') ? !!target.checked : target.value;
    push({ e: 'ch', el: describe(target), v });
  };

  const listen = () => {
    if (listening) return;
    listening = true;
    const opts = { capture: true, passive: true };
    window.addEventListener('pointerdown', onPointer('pd'), opts);
    window.addEventListener('pointerup', onPointer('pu'), opts);
    window.addEventListener('pointermove', onPointer('pm'), opts);
    window.addEventListener('click', onPointer('c'), opts);
    window.addEventListener('dblclick', onPointer('dc'), opts);
    window.addEventListener('contextmenu', onPointer('cm'), opts);
    window.addEventListener('wheel', onWheel, opts);
    window.addEventListener('keydown', onKey('kd'), opts);
    window.addEventListener('keyup', onKey('ku'), opts);
    window.addEventListener('input', onInput, opts);
    window.addEventListener('change', onChange, opts);
    // ON THE WAY OUT, whatever is still in hand goes to the store. Best
    // effort, as the drawing's own hide-save is: an IndexedDB write on
    // pagehide does not always land, and the next flush covers the rest.
    const out = () => { keepPendingMove(); writeTail(); flush().catch(() => {}); };
    window.addEventListener('pagehide', out);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') out(); });
  };

  // host: { canvas, toWorld(sx, sy) -> {x, z}, getView() -> {cx, cz, scale},
  //         canRecord() -> bool }
  const attach = options => {
    host = options || null;
    listen();
  };

  const stats = () => ({
    recording: recording(),
    id: head ? head.id : null,
    events: events.length,
    startedAt: head ? head.startedAt : null,
    presses: events.filter(ev => ev.e === 'pd' || ev.e === 'kd').length,
  });

  // LISTENING FROM THE FIRST LINE, before the page's own scripts (jb, 9 Dec
  // 2026: "the garage didn't get built"). A card that takes its keys on the
  // window and stops them there (the GARAGE LESSON's Enter, put on in model/04)
  // hid the key from a recorder that started listening later, at attach. The
  // replay then left the card up and every garage corner landed on it.
  // Nothing is kept until attach and a recording are both in hand.
  listen();

  window.DraftBuildRecorder = Object.freeze({
    FORMAT, VERSION,
    attach, begin, adopt, resume, noteSaved, mark, flush, exportText, parseRecording, stats,
    // for the tests
    fingerprint, describe, labelOf, pathOf,
  });
})();
