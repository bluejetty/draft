// MAKE VIDEO (jb, 5 Dec 2026): "with that file once the user is done, can
// use that file to create a video (without any gaps waiting coffee breaks
// etc. just do all the command and movement how the user did it ... and make
// a video showing that on the screen ... and then ... make a narration that
// explains whats going on and overlap that for sound". "show all the button
// presses and explain what happens". His rulings: customers make their own
// videos (for YouTube), 1 bone a video, a free voice made in their own
// browser, the video saved to their own computer.
//
// HOW. The build recording (build-recorder.js) is the presses, not pictures.
// MAKE VIDEO opens MODEL again inside a frame on this page, on a store of its
// own (?replay=1, model/01), loads the drawing the recording began on, and
// presses everything again in order with the waits cut down. Over the frame:
// a cursor that glides to each press, a ring on each click, the key or
// button just pressed, and a caption saying what it was and what it added.
// The browser films this tab (it asks once, "share this tab") and the voice
// is mixed into the same file, which downloads when the replay ends.
//
// THE DRAWING ON SCREEN IS NEVER TOUCHED. The frame saves to its own store,
// its bones are free (bone-wallet.js), its downloads, file pickers and new
// windows go nowhere, and everything it leaves in this browser's
// localStorage (the NOTES pad, the lights) is put back when it is done.
//
// THE VOICE. The browser's own speech plays out of the computer's speakers
// and never reaches a tab recording, so the voice comes with the program:
// Kokoro (Apache-2.0, vendor/kokoro-js-1.2.1), an open voice that runs in
// the browser. Its model (about 90 MB) downloads once, from Hugging Face,
// the first time someone makes a video; every line is made before filming
// starts, so the film never waits on it.
(function () {
  'use strict';

  const params = new URLSearchParams(location.search);
  const REPLAY = params.get('replay') === '1';

  // ── IN THE REPLAY FRAME: nothing leaves the frame ─────────────────────────
  if (REPLAY) {
    const quiet = fn => function (...args) { try { return fn.apply(this, args); } catch { return undefined; } };
    // A replayed press has no real pointer behind it, and capturing a pointer
    // that does not exist throws. Captured or not, the events are sent to
    // the element the drafter pressed.
    ['setPointerCapture', 'releasePointerCapture'].forEach(name => {
      const real = Element.prototype[name];
      if (typeof real === 'function') Element.prototype[name] = quiet(real);
    });
    // SAVE AS, ZIP and the rest write nothing to the computer.
    const anchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.hasAttribute('download')) return undefined;
      return anchorClick.call(this);
    };
    const inputClick = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () {
      if (this.type === 'file') return undefined;
      return inputClick.call(this);
    };
    ['showSaveFilePicker', 'showOpenFilePicker', 'showDirectoryPicker'].forEach(name => {
      try { delete window[name]; } catch { window[name] = undefined; }
    });
    window.open = () => null;
    window.print = () => undefined;
    document.documentElement.dataset.buildReplay = '1';
    return;
  }

  // ── the steps a recording plays as ────────────────────────────────────────
  const BONES = 1;
  const STAGE_W = 1280;
  const STAGE_H = 720;
  // AS FAST AS A DRAFTER GOING FLAT OUT (jb, 5 Dec 2026: "show the fastest
  // possible with the commands ... to show them the potential of the
  // program"). The voice is never cut short: a move waits for its sentence.
  const MOVE_MAX_MS = 25;       // a sampled move, at most this long a gap
  // Cards the replay frame never puts up (model/04, REPLAY): a key for one
  // is not played.
  const NEVER_SHOWN = new Set(['garage-lesson']);
  const PRESS_MIN_MS = 60;      // a press, at least this
  const PRESS_MAX_MS = 300;     // and at most this: the coffee breaks go
  const RELEASE_MAX_MS = 50;    // a release, a click, a key up
  const CAPTION_MS = 900;       // a caption with no voice stays this long
  // PARTS OF UP TO FIVE MINUTES (jb: "lets go 5 minutes nice round number"),
  // cut at the nearest natural break before the limit.
  const PART_MS = 5 * 60 * 1000;
  const BREAK_WINDOW_MS = 90 * 1000;
  const TITLE_MS = 2200;
  const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

  // What each collection of the drawing is called, one and many.
  const THINGS = [
    ['walls', 'wall', 'walls'], ['windows', 'window', 'windows'], ['doors', 'door', 'doors'],
    ['roofs', 'roof', 'roofs'], ['floors', 'floor', 'floors'], ['stairs', 'stair', 'stairs'],
    ['dimensions', 'dimension', 'dimensions'], ['roomTags', 'room tag', 'room tags'],
    ['fixtures', 'fixture', 'fixtures'], ['columns', 'column', 'columns'], ['beams', 'beam', 'beams'],
    ['railings', 'railing', 'railings'], ['notes', 'note', 'notes'], ['lines', 'line', 'lines'],
    ['shapes', 'shape', 'shapes'], ['holograms', 'hologram', 'holograms'], ['decks', 'deck', 'decks'],
  ];

  // A length as it is said: 32'-6" -> "32 feet 6 inches".
  const spoken = text => String(text || '')
    .replace(/(\d+)\s*'\s*-?\s*(\d+(?:\s+\d+\/\d+)?)\s*"/g, '$1 feet $2 inches')
    .replace(/(\d+)\s*'/g, '$1 feet')
    .replace(/(\d+(?:\s+\d+\/\d+)?)\s*"/g, '$1 inches')
    .replace(/…/g, '');
  // WORDS IN CAPITALS are said as words, not spelled out.
  const sayable = text => {
    const t = spoken(text).replace(/[_▾▸►•·]/g, ' ').replace(/\s+/g, ' ').trim();
    return t === t.toUpperCase() ? t.toLowerCase() : t;
  };

  const keyName = (k, m = 0) => {
    const names = { ' ': 'SPACE', Enter: 'ENTER', Escape: 'ESC', Backspace: 'BACKSPACE', Delete: 'DELETE',
      Tab: 'TAB', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
    const base = names[k] || (k && k.length === 1 ? k.toUpperCase() : String(k || '').toUpperCase());
    return `${m & 2 ? 'CTRL+' : ''}${m & 4 ? 'ALT+' : ''}${m & 8 ? 'CMD+' : ''}${m & 1 && base.length > 1 ? 'SHIFT+' : ''}${base}`;
  };

  // THE CHANGE A STEP MADE, as words: "1 wall added", "2 doors removed".
  const changeWords = (before, after) => {
    const out = [];
    THINGS.forEach(([key, one, many]) => {
      const a = Number(before && before[key]) || 0;
      const b = Number(after && after[key]) || 0;
      if (a === b) return;
      const n = Math.abs(b - a);
      out.push(`${n} ${n === 1 ? one : many} ${b > a ? 'added' : 'removed'}`);
    });
    return out;
  };

  // THE VIDEO IS OF THE HOUSE, not of videos being asked for: each MAKE
  // VIDEO press goes, with the SAVE AS that led to it, and every press made
  // on the video card or its stage.
  const isVideo = ev => ev.el && ((ev.el.h && /data-make-video/.test(ev.el.h)) || ev.el.l === 'MAKE VIDEO');
  const onVideoCard = ev => ev.el && /data-bv-|build-video/.test(`${ev.el.p || ''} ${ev.el.h || ''}`);
  // A CLICK A KEY MADE. T presses the T-square chip with `.click()`, and a
  // recording made before the recorder learned to leave those out kept both:
  // the key and, right after it, a click on the chip with no pointer down
  // behind it. Played, that was two toggles -- the T-square back where it
  // was, and every line after it angled (jb, 11 Dec 2026). The key is the
  // press; the click it made is not played. ENTER and SPACE on a focused
  // button are the other way round -- the click is the press, and a key
  // played into the page does not press a button -- so theirs stay.
  const ACTIVATING_KEYS = new Set(['Enter', ' ', 'Spacebar']);
  const madeByKey = events => {
    const made = new Set();
    let last = null;
    events.forEach((ev, i) => {
      if (ev.e === 'pm' || ev.e === 'v') return;
      if ((ev.e === 'c' || ev.e === 'dc') && ev.el && last && last.e === 'kd' && !ACTIVATING_KEYS.has(last.k)) made.add(i);
      last = ev;
    });
    return made;
  };
  const playable = events => {
    const drop = madeByKey(events);
    events.forEach((ev, i) => {
      if (onVideoCard(ev)) drop.add(i);
      if (!isVideo(ev)) return;
      drop.add(i);
      for (let j = i - 1; j >= Math.max(0, i - 40); j -= 1) {
        const before = events[j];
        if (before.el && /file-save-as/.test(before.el.p || '')) {
          for (let k = j; k < i; k += 1) if (events[k].e !== 's' && events[k].e !== 'cp' && events[k].e !== 'mk') drop.add(k);
          break;
        }
      }
    });
    const kept = events.filter((_, i) => !drop.has(i));
    let end = kept.length;
    while (end > 0 && (kept[end - 1].e === 'pm' || kept[end - 1].e === 'v')) end -= 1;
    return kept.slice(0, end);
  };

  // ── THE LIGHTS THE REPLAY STARTS WITH ─────────────────────────────────────
  //
  // jb, 11 Dec 2026, of a garage traced square: "the lines i drew were
  // straight and they changes to angled lines". The T-SQUARE, the 1' FOOT,
  // SNAP and TRACK are this browser's settings, and the replay frame reads
  // them from this browser as they are TODAY. A press on the T-square is a
  // toggle, so played from the wrong start it turned the T-square OFF where
  // he had turned it on, and every line after it came out angled.
  //
  // A recording made since keeps them (build-recorder.js `li`, on each
  // session and each video mark). An older one does not, and its start is
  // worked out from its own presses: the lights as this browser holds them
  // now are where those presses LEFT them, so the start is whatever, pressed
  // through the same presses, ends here. A toggle pressed an odd number of
  // times started the other way.
  const LIGHT_CHIPS = Object.freeze({
    '#strip-tsquare': 'tsquare', '#strip-protractor': 'protractor', '#strip-protractor-step': 'step',
    '#foot-pop-1': 'foot-1', '#foot-pop-6': 'foot-6', '#foot-pop-12': 'foot-12',
    '#strip-angle-word': 'angle', '#strip-scale': 'foot', '#strip-snap': 'snap', '#strip-track': 'track',
  });
  const chipOf = ev => {
    const p = ev && ev.el && ev.el.p;
    if (typeof p !== 'string') return null;
    const id = p.split(' > ')[0];
    return LIGHT_CHIPS[id] || null;
  };
  // ONE PRESS ON THE LIGHTS, as the page does it (model/13, model/14): the
  // T-square, the protractor and the angle are one instrument at a time, and
  // only the T-square's own press is kept in the store.
  const pressLight = (state, ev) => {
    const s = { ...state };
    const which = ev.e === 'c' ? chipOf(ev)
      : (ev.e === 'kd' && !ev.el && !(Number(ev.m) || 0) && (ev.k === 't' || ev.k === 'T')) ? 'tsquare'
        : (ev.e === 'in' && ev.el && typeof ev.el.p === 'string' && ev.el.p.startsWith('#frozen-angle')
          && String(ev.v || '').trim()) ? 'angle-typed' : null;
    if (ev.e === 's') { s.tsquare = s.keptTsquare; s.protractor = false; return s; }
    if (!which) return s;
    if (which === 'tsquare') { s.tsquare = !s.tsquare; s.protractor = false; s.keptTsquare = s.tsquare; }
    else if (which === 'protractor') { s.protractor = !s.protractor; s.tsquare = false; }
    else if (which === 'step') { s.step = s.step === 30 ? 45 : 30; s.protractor = true; s.tsquare = false; }
    else if (which === 'angle' || which === 'angle-typed') { s.tsquare = false; s.protractor = false; }
    else if (which.startsWith('foot-')) { s.foot = true; s.footIn = Number(which.slice(5)); }
    else s[which] = !s[which];
    return s;
  };
  const LIGHT_DEFAULTS = Object.freeze({ tsquare: true, protractor: false, foot: true, snap: true, track: true, step: 45 });
  const cleanLights = li => ({
    tsquare: li.tsquare !== false, protractor: li.protractor === true, foot: li.foot !== false,
    snap: li.snap !== false, track: li.track !== false, step: li.step === 30 ? 30 : 45,
    // The 1' light's step, kept only when it is not the foot.
    ...(li.footIn === 1 || li.footIn === 6 ? { footIn: li.footIn } : {}),
  });
  const pressThrough = (events, start, upTo) => {
    const made = madeByKey(events);
    let s = { ...start, keptTsquare: start.tsquare };
    for (let i = 0; i < upTo && i < events.length; i += 1) if (!made.has(i)) s = pressLight(s, events[i]);
    return s;
  };
  // THE LIGHTS AT `at` IN THE RECORDING: kept there if it is a session or a
  // mark that kept them, else worked back from `now` (this browser's lights).
  const lightsAt = (events, at, now) => {
    const here = events[at];
    if (here && here.li) return cleanLights(here.li);
    // The nearest kept lights before it, pressed forward.
    for (let k = Math.min(at, events.length) - 1; k >= 0; k -= 1) {
      if (events[k] && events[k].li) {
        return cleanLights(pressThrough(events.slice(k + 1), cleanLights(events[k].li), at - k - 1));
      }
    }
    // None kept: the start that, pressed through the WHOLE recording, ends
    // where this browser stands now. Each light on its own; the T-square is
    // matched on what the page keeps, its own last press.
    const end = cleanLights(now || LIGHT_DEFAULTS);
    const start = { ...end };
    ['foot', 'snap', 'track', 'step'].forEach(key => {
      const made = madeByKey(events);
      const flips = events.filter((ev, i) => ev.e === 'c' && !made.has(i) && chipOf(ev) === key).length;
      if (flips % 2) start[key] = key === 'step' ? (end.step === 30 ? 45 : 30) : !end[key];
    });
    const fits = [true, false].filter(t => pressThrough(events, { ...start, tsquare: t, protractor: false },
      events.length).keptTsquare === end.tsquare);
    start.tsquare = fits.length === 1 ? fits[0] : end.tsquare;
    start.protractor = false;
    return cleanLights(pressThrough(events, start, at));
  };
  // This browser's lights as the page keeps them.
  const lightsHere = () => {
    let kept = {};
    try { kept = JSON.parse(localStorage.getItem('draft-skin') || 'null') || {}; } catch { kept = {}; }
    return cleanLights({ tsquare: kept.tsquare, foot: kept.footLight, snap: kept.snapLight, track: kept.trackLight,
      step: kept.protractorStep });
  };

  // WHAT ONE MAKE VIDEO PLAYS. WHOLE BUILD: everything, from the drawing the
  // recording began on. NEW PART ONLY: what was done since the last video
  // (the last 'mk'), from the drawing as it stood then, numbered on.
  const pressCount = events => events.filter(e => e.e === 'pd' || e.e === 'kd' || e.e === 'ch').length;
  const planOf = (rec, mode, now = lightsHere()) => {
    const all = rec.events;
    let lastMark = -1;
    all.forEach((ev, i) => { if (ev.e === 'mk') lastMark = i; });
    const tail = lastMark >= 0 ? tidy(playable(all.slice(lastMark + 1))) : [];
    const hasNew = lastMark >= 0 && pressCount(tail) > 0;
    if (mode === 'new' && hasNew) {
      const mk = all[lastMark];
      const session = all.slice(0, lastMark + 1).reverse().find(e => e.e === 's');
      return { mode: 'new', hasNew, start: mk.d, firstPart: (Number(mk.n) || 0) + 1,
        q: mk.q != null ? mk.q : (session ? session.q : ''), why: '', tool: mk.tool || null, events: tail,
        li: lightsAt(all, lastMark, now) };
    }
    const first = all.find(e => e.e === 's');
    return { mode: 'whole', hasNew, start: rec.head.start, firstPart: 1, q: first ? first.q : '', why: rec.head.why,
      events: tidy(playable(all.filter(e => e.e !== 'mk'))),
      li: lightsAt(all, first ? all.indexOf(first) : 0, now) };
  };

  // LESS LOOKING AROUND (jb, 5 Dec 2026: "too much zooming ... just get the
  // main commands and placements of items etc and changing properties but
  // minimize the zooming around looking at stuff"). The wheel, drags that
  // only moved the view, and idle cursor wandering are left out; the view
  // jumps straight to where it stood at the next real press. A plan press is
  // replayed in feet, so it lands on the same spot of the house whatever the
  // view did in between.
  const PRESSES = new Set(['pd', 'c', 'dc', 'cm', 'kd', 'in', 'ch', 'cp', 'f', 's']);
  const IDLE_MOVE_MS = 1200;
  const PAN_PX = 8;              // a press and release this far apart on screen moved the view by hand
  const tidy = events => {
    const onPlan = ev => ev.x != null && ev.z != null && !ev.el;
    const drop = new Set();
    events.forEach((ev, i) => { if (ev.e === 'wh') drop.add(i); });
    // BUILD FROM TEXT IS NEVER PLAYED (jb, 9 Dec 2026: his garage video
    // built the CLAY DUPLEX). One that built a house started a fresh
    // recording right after itself, so a press of it still in a recording is
    // one that built nothing (cancelled, or the text had mistakes). The
    // replay cannot know the pad's words as they were then; it reads the
    // pad as it is now, and built whatever house was written there.
    events.forEach((ev, i) => {
      if (ev.el && ev.el.h === '[data-house-text-build]') drop.add(i);
      // NOR THE DRIVE-THRU'S TEXT TO BUILD WINDOW (jb, 10 Dec 2026), the
      // same build off a paste box: none of its presses are played.
      if (ev.el && /data-(drivethru-)?text-build/.test(String(ev.el.h || ''))) drop.add(i);
    });
    // A DRAG THAT ONLY PANNED: a plan press whose release came with the view
    // moved, and the cursor carried across the screen to do it (the middle
    // button always pans).
    //
    // THE CURSOR HAS TO HAVE GONE SOMEWHERE (jb, 10 Dec 2026: "the outline
    // completes but then there is no garage created"). On a turned plan the
    // press that closes a traced garage builds it and the page fits the view
    // to it, there and then, under a button still held down; the hand's
    // own small shake while it is down records that new view between the
    // press and the release. Read as a pan, the press that closed the
    // outline was left out and the garage was never built. A pan moves the
    // cursor; a click that only shook does not, so where the pointer stood on
    // the screen at the press and at the release decides it.
    const viewBefore = [];
    let seen = null;
    events.forEach((ev, i) => { viewBefore[i] = seen; if (ev.e === 'v') seen = ev; });
    const onScreen = (ev, v) => (v && Number.isFinite(Number(v.s)) ? {
      x: (Number(ev.x) - Number(v.cx)) * Number(v.s) + (Number(v.w) || 0) / 2,
      y: (Number(ev.z) - Number(v.cz)) * Number(v.s) + (Number(v.h) || 0) / 2,
    } : null);
    const carried = (down, i, up, j) => {
      const a = onScreen(down, viewBefore[i]);
      const b = onScreen(up, viewBefore[j]);
      if (!a || !b || up.x == null || up.z == null) return true;
      return Math.hypot(b.x - a.x, b.y - a.y) >= PAN_PX;
    };
    for (let i = 0; i < events.length; i += 1) {
      const ev = events[i];
      if (ev.e !== 'pd' || !onPlan(ev)) continue;
      let j = i + 1;
      while (j < events.length && events[j].e !== 'pu' && (events[j].e === 'pm' || events[j].e === 'v')) j += 1;
      if (j >= events.length || events[j].e !== 'pu') continue;
      const moved = events.slice(i + 1, j + 2).some(x => x.e === 'v') && carried(ev, i, events[j], j);
      if (!moved && Number(ev.n) !== 1) continue;
      for (let k = i; k <= j; k += 1) drop.add(k);
      if (events[j + 1] && events[j + 1].e === 'c' && onPlan(events[j + 1])) drop.add(j + 1);
    }
    // A CLICK THAT LANDED ON NO BUTTON: pressed on the plan and let go over
    // a card that came up under the cursor (Gruff's garage lesson rises on
    // the press that closes the house). The browser gives that click to the
    // box holding both; played back on that box it shut the lesson and
    // raised the drive-thru over the garage corners (jb, 9 Dec 2026).
    let lastDown = null;
    events.forEach((ev, i) => {
      if (ev.e === 'pd') lastDown = ev;
      else if (ev.e === 'c' && ev.el && lastDown && !lastDown.el && lastDown.x != null) drop.add(i);
    });
    // IDLE MOVES: the cursor is kept for the last moment before a press only.
    let untilPress = Infinity;
    for (let i = events.length - 1; i >= 0; i -= 1) {
      const ev = events[i];
      if (drop.has(i)) continue;
      if (PRESSES.has(ev.e) || ev.e === 'pu') { untilPress = 0; continue; }
      if (ev.e === 'pm' && !Number(ev.b) && untilPress > IDLE_MOVE_MS) drop.add(i);
      untilPress += Number(ev.t) || 0;
    }
    // ONE VIEW BETWEEN PRESSES: the last one.
    let laterView = false;
    for (let i = events.length - 1; i >= 0; i -= 1) {
      if (drop.has(i)) continue;
      const ev = events[i];
      if (PRESSES.has(ev.e)) { laterView = false; continue; }
      if (ev.e !== 'v') continue;
      if (laterView) drop.add(i);
      laterView = true;
    }
    return events.filter((_, i) => !drop.has(i));
  };

  // THE SPEECH FOR A STEP. Only what explains: a button by its words, a
  // value typed in a box, and what the step added. Plan clicks and moves go
  // by with the cursor and the ring.
  // IN FULL SENTENCES (jb, 5 Dec 2026: "allow the words to state full
  // sentences, and pause the movements when the voice is refering to a
  // movement so its all lined up").
  const words = text => sayable(text).replace(/[.:]+$/, '').toLowerCase();
  const pressLine = ev => {
    if (!ev) return null;
    if ((ev.e === 'c' || ev.e === 'dc') && ev.el && ev.el.l) {
      const name = words(ev.el.l);
      if (!name) return null;
      if (/data-tool/.test(ev.el.h || '')) return `Now the ${name} tool.`;
      return `${ev.e === 'dc' ? 'Double click' : 'Press'} ${name}.`;
    }
    if (ev.e === 'ch' && ev.el && ev.el.l) {
      const name = words(ev.el.l);
      if (ev.v === true) return `Turn ${name} on.`;
      if (ev.v === false) return `Turn ${name} off.`;
      return `Set ${name} to ${sayable(String(ev.v))}.`;
    }
    return null;
  };
  const typedLine = v => `Type ${sayable(v)}.`;
  // THE CAPTION OF A PRESS: its words, and its hover note after them. A key
  // with no words of its own (the DRAFTING BRUSH) was kept by its hover note,
  // cut at 40 letters, so the note alone is shown, once (jb, 10 Dec 2026: it
  // read "DRAFTING BRUSH — press a thing to pick … — DRAFTING BRUSH — press
  // a thing to pick its properties up ...").
  const captionOf = (label, title) => {
    const l = String(label || '');
    const t = String(title || '').trim();
    if (!t || t === l) return l;
    const cut = l.replace(/…$/, '').trim();
    if (cut && t.startsWith(cut)) return t;
    return `${l} — ${t}`;
  };
  const partLine = n => `Part ${n}.`;
  const INTRO_LINE = 'Here is how this house was drawn, in Rough Drafter.';
  const END_LINE = 'Made with Rough Drafter.';

  // EVERY LINE THE VOICE MAY SAY, known before filming: the presses' words,
  // what was typed, and the "added" phrases. Made once each.
  const linesOf = events => {
    const lines = new Set([INTRO_LINE, END_LINE]);
    let typing = null;
    events.forEach(ev => {
      const line = pressLine(ev);
      if (line) lines.add(line);
      if (ev.e === 'in' && ev.el) typing = ev;
      else if (typing && ev.e !== 'kd' && ev.e !== 'ku') {
        const v = String(typing.v || '').trim();
        if (v && v.length <= 40) lines.add(typedLine(v));
        typing = null;
      }
    });
    // THE COMMON CHANGES are made ahead; a rarer one is made when it comes.
    THINGS.slice(0, 9).forEach(([, one]) => lines.add(changeLine([`1 ${one} added`])));
    ['wall', 'window', 'door'].forEach(one => lines.add(changeLine([`1 ${one} removed`])));
    return [...lines];
  };
  // "1 wall added", "2 doors added" -> "That adds a wall and 2 doors."
  const aOrAn = word => (/^[aeiou]/i.test(word) ? 'an' : 'a');
  const listed = items => (items.length < 2 ? items.join('')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
  const changeLine = list => {
    const said = { added: [], removed: [] };
    list.forEach(w => {
      const m = /^(\d+)\s+(.+)\s+(added|removed)$/.exec(w);
      if (!m) return;
      said[m[3]].push(m[1] === '1' ? `${aOrAn(m[2])} ${m[2]}` : `${m[1]} ${m[2]}`);
    });
    const out = [];
    if (said.added.length) out.push(`That adds ${listed(said.added)}.`);
    if (said.removed.length) out.push(`That removes ${listed(said.removed)}.`);
    return out.join(' ');
  };

  // ── the voice ─────────────────────────────────────────────────────────────
  // engine: { prepare(onProgress), say(text) -> { audio: Float32Array, sampling_rate } }
  // IN A WORKER (build-video-voice-worker.js), not on the page: on the page
  // each line froze everything until it was made (jb's "still on 1 of 35").
  const WORKER_URL = new URL('./build-video-voice-worker.js', document.baseURI).href;
  const LINE_LIMIT_MS = 180000;     // a line that takes longer than this has stuck
  // ON THE GRAPHICS CARD a line takes seconds, so one that runs past this has
  // stuck there (jb, 9 Dec 2026, Brave on Linux: "one line took over 3
  // minutes"). It is not the end: the voice starts again on the processor,
  // which made his lines in about 25 s each on 5 Dec, and this browser
  // remembers to go straight to the processor next time.
  let cardLimitMs = 90000;
  const DEVICE_KEY = 'draft-build-video-voice-device';
  const cardFailedHere = () => { try { return localStorage.getItem(DEVICE_KEY) === 'wasm'; } catch { return false; } };
  const rememberCardFailed = () => { try { localStorage.setItem(DEVICE_KEY, 'wasm'); } catch { /* this visit only */ } };
  let kokoro = null;                // { worker, device }
  let lastProgress = null;
  let sayId = 0;
  const waiting = new Map();
  const dropWorker = () => {
    try { kokoro.worker.terminate(); } catch { /* gone */ }
    kokoro = null;
  };
  const kokoroEngine = {
    async prepare(onProgress, device) {
      if (kokoro) return;
      if (onProgress) lastProgress = onProgress;
      const worker = new Worker(WORKER_URL, { type: 'module' });
      const files = new Map();
      await new Promise((resolve, reject) => {
        worker.onerror = e => reject(new Error(e.message || 'the voice could not start'));
        worker.onmessage = ({ data }) => {
          if (data.type === 'progress') {
            files.set(data.file, data);
            let loaded = 0;
            let total = 0;
            files.forEach(f => { loaded += f.loaded; total += f.total; });
            if (lastProgress) lastProgress(loaded, total);
          } else if (data.type === 'loaded') {
            kokoro = { worker, device: data.device };
            resolve();
          } else if (data.type === 'error') {
            reject(new Error(data.message));
          }
        };
        worker.postMessage({ type: 'load', device: device || (cardFailedHere() ? 'wasm' : 'auto'), dtype: 'q8' });
      });
      worker.onmessage = ({ data }) => {
        const pending = waiting.get(data.id);
        if (!pending) return;
        waiting.delete(data.id);
        clearTimeout(pending.timer);
        if (data.type === 'said') pending.resolve({ audio: data.audio, sampling_rate: data.rate });
        else pending.reject(new Error(data.message || 'the voice failed'));
      };
      worker.onerror = e => {
        waiting.forEach(p => p.reject(new Error(e.message || 'the voice stopped')));
        waiting.clear();
      };
    },
    // 'the graphics card' or 'the processor', for the card's words.
    where() {
      if (!kokoro) return '';
      return kokoro.device === 'webgpu' ? 'the graphics card' : 'the processor';
    },
    sayOnce(text) {
      const id = ++sayId;
      const onCard = kokoro.device === 'webgpu';
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.delete(id);
          // A STUCK VOICE IS THROWN AWAY, so the next try starts clean.
          dropWorker();
          const error = new Error(onCard ? 'the graphics card got stuck on one line'
            : 'one line took over 3 minutes to make');
          error.stuckOnCard = onCard;
          reject(error);
        }, onCard ? cardLimitMs : LINE_LIMIT_MS);
        waiting.set(id, { resolve, reject, timer });
        kokoro.worker.postMessage({ type: 'say', id, text });
      });
    },
    async say(text) {
      try {
        return await this.sayOnce(text);
      } catch (error) {
        if (!error || !error.stuckOnCard) throw error;
        // ONCE MORE ON THE PROCESSOR, and this browser keeps to it.
        rememberCardFailed();
        if (this.onSwitch) this.onSwitch();
        await this.prepare(null, 'wasm');
        return this.sayOnce(text);
      }
    },
  };
  let voiceEngine = kokoroEngine;

  // ── the film ──────────────────────────────────────────────────────────────
  // capture(stageElement) -> MediaStream (video). The tab, cropped to the
  // stage where the browser can crop.
  const tabCapture = async stage => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      throw new Error('This browser cannot film a tab. Chrome or Edge on a computer can.');
    }
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'browser', frameRate: 30 },
      audio: false,
      preferCurrentTab: true,
      selfBrowserSurface: 'include',
      surfaceSwitching: 'exclude',
    });
    const [track] = stream.getVideoTracks();
    try {
      if (window.CropTarget && track && track.cropTo) {
        await track.cropTo(await CropTarget.fromElement(stage));
      }
    } catch { /* the whole tab, then */ }
    return stream;
  };
  let capture = tabCapture;

  const pickType = () => {
    const kinds = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
    return kinds.find(k => window.MediaRecorder && MediaRecorder.isTypeSupported(k)) || '';
  };

  // ── the card ──────────────────────────────────────────────────────────────
  const css = `
#build-video-card{position:fixed;inset:0;z-index:4000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55)}
#build-video-card[hidden]{display:none}
#build-video-card .bv-box{background:#1d2026;color:#eee;border:1px solid #556;border-radius:6px;padding:18px 20px;width:min(460px,92vw);font:13px/1.45 system-ui,sans-serif}
#build-video-card h3{margin:0 0 8px;font-size:15px;letter-spacing:.04em}
#build-video-card .bv-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
#build-video-card button{cursor:pointer}
#build-video-card [data-bv-say]{min-height:1.4em;color:#ffd36b}
#build-video-card label{margin-right:12px}
#build-video-card .bv-note{margin:6px 0 0;color:#aab;font-size:12px}
#build-video-stage-wrap{position:fixed;inset:0;z-index:4100;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center}
#build-video-stage{position:relative;width:${STAGE_W}px;height:${STAGE_H}px;transform-origin:center center;overflow:hidden;background:#111}
#build-video-stage iframe{position:absolute;inset:0;width:${STAGE_W}px;height:${STAGE_H}px;border:0;pointer-events:none}
.bv-layer{position:absolute;inset:0;pointer-events:none;font:600 18px system-ui,sans-serif}
.bv-cursor{position:absolute;width:18px;height:18px;margin:-3px 0 0 -3px;transition:left .22s ease,top .22s ease}
.bv-cursor::before{content:"";position:absolute;inset:0;background:#fff;clip-path:polygon(0 0,0 100%,30% 72%,52% 100%,66% 92%,45% 64%,85% 64%);filter:drop-shadow(0 0 2px #000)}
.bv-ring{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border:3px solid #ffb300;border-radius:50%;animation:bvRing .55s ease-out forwards}
@keyframes bvRing{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}
.bv-box-hi{position:absolute;border:3px solid #ffb300;border-radius:4px;box-shadow:0 0 12px #ffb300;transition:opacity .4s}
.bv-key{position:absolute;left:22px;bottom:84px;padding:8px 14px;background:rgba(20,20,24,.88);color:#fff;border:2px solid #ffb300;border-radius:6px;font-size:22px}
.bv-caption{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);max-width:88%;padding:10px 18px;background:rgba(10,10,14,.86);color:#fff;border-radius:6px;font-size:22px;text-align:center}
.bv-title{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;background:rgba(10,12,16,.92);color:#fff;font-size:38px;letter-spacing:.05em}
.bv-title small{font-size:18px;margin-top:10px;color:#ffd36b}
#build-video-controls{margin-top:10px;color:#ccc;font:13px system-ui,sans-serif;display:flex;gap:12px;align-items:center}
`;
  const CARD = `
<div id="build-video-card" data-build-video-card hidden>
  <div class="bv-box">
    <h3>MAKE VIDEO</h3>
    <p>Plays back how this house was drawn, every press in order with the waits cut out, and saves it as a video file on this computer, ready for YouTube.</p>
    <p data-bv-source></p>
    <div class="bv-row">
      <button type="button" data-bv-pick>USE A RECORDING FILE…</button>
      <input type="file" data-bv-file accept=".rdrec,.zip" hidden />
    </div>
    <!-- NEW PART ONLY (jb, 5 Dec 2026): "if they make a video and then keep
         changing a house they can extend the video with another section". -->
    <div class="bv-row" data-bv-what-row hidden>
      <span>FILM:</span>
      <label><input type="radio" name="bv-what" value="new" checked /> NEW PART ONLY</label>
      <label><input type="radio" name="bv-what" value="whole" /> WHOLE BUILD</label>
    </div>
    <div class="bv-row" data-bv-voice-row>
      <span>VOICE:</span>
      <label><input type="radio" name="bv-voice" value="voice" checked /> BUILT-IN VOICE</label>
      <label><input type="radio" name="bv-voice" value="none" /> WORDS ONLY</label>
    </div>
    <!-- THE WAIT, SAID BEFORE IT IS CHOSEN (jb, 5 Dec 2026: "tell them if
         they choose audio it will take long time / vs just captions"). -->
    <p class="bv-note" data-bv-voice-note></p>
    <p data-bv-toll style="margin-top:12px"></p>
    <p data-bv-say></p>
    <div class="bv-row">
      <button type="button" data-bv-go>START</button>
      <button type="button" data-bv-cancel>CANCEL</button>
    </div>
  </div>
</div>`;

  let card = null;
  let chosen = null;              // { text, name, from }
  let busy = false;

  const $ = sel => card && card.querySelector(sel);
  const say = text => { const p = $('[data-bv-say]'); if (p) p.textContent = text || ''; };

  const wallet = () => window.DraftBoneWallet;
  const paintToll = () => {
    const W = wallet();
    const toll = $('[data-bv-toll]');
    if (!toll || !W) return;
    const have = W.read().balance;
    toll.textContent = have >= BONES
      ? `Costs ${W.bonesWord(BONES)} (you have ${have}).`
      : `MAKE VIDEO costs ${W.bonesWord(BONES)} and you have ${have}.`;
  };

  // WHAT THE CARD WOULD FILM, as it stands now.
  const chosenMode = () => ((card && card.querySelector('input[name="bv-what"]:checked')) || {}).value || 'new';
  const chosenVoice = () => ((card && card.querySelector('input[name="bv-voice"]:checked')) || {}).value !== 'none';
  const currentPlan = () => {
    if (!chosen) return null;
    try { return planOf(window.DraftBuildRecorder.parseRecording(chosen.text), chosenMode()); } catch { return null; }
  };
  const describeSource = () => {
    const p = $('[data-bv-source]');
    if (!p) return;
    const plan = currentPlan();
    const row = $('[data-bv-what-row]');
    if (row) { row.hidden = !(plan && plan.hasNew); row.style.display = row.hidden ? 'none' : ''; }
    if (!chosen || !plan) { p.textContent = 'No recording yet. Draw something first, or use a recording file.'; return; }
    const parts = partsOf(plan.events, chosenVoice()).length;
    const what = plan.mode === 'new' ? `since your last video, as part ${plan.firstPart}` : 'the whole build';
    p.textContent = `${chosen.from}: ${pressCount(plan.events)} presses, ${what}.`
      + (parts > 1 ? ` Made as ${parts} videos of up to 5 minutes each, to splice together.` : '');
    paintVoiceNote();
  };

  // HOW LONG THE VOICE TAKES: every line is made before filming, one at a
  // time, in this browser, so a long build is a long wait. Counted from the
  // recording in hand. jb's own computer (Brave on Linux, 5 Dec 2026) made
  // 25 lines at about 25 seconds a line; until this computer has made one,
  // that is the guess. Afterwards its own speed is used (SPEED_KEY).
  const SECONDS_A_LINE = 25;
  const paintVoiceNote = () => {
    const note = $('[data-bv-voice-note]');
    if (!note) return;
    let lines = 0;
    let events = [];
    let parts = 1;
    try {
      const plan = currentPlan();
      events = plan ? plan.events : [];
      parts = partsOf(events, true).length;
      lines = linesOf(events).length + parts;
    } catch { lines = 0; }
    const making = lines * (measuredSecondsALine || SECONDS_A_LINE);
    note.textContent = `About how long: the video itself runs about ${clock(videoSeconds(events, true, parts))} with the voice, `
      + `${clock(videoSeconds(events, false, partsOf(events, false).length))} with words only. `
      + `BUILT-IN VOICE also takes about ${clock(making)} to make its ${lines} spoken lines before filming starts`
      + `${kokoro ? '' : ', plus a 90 MB download the first time'}. `
      + 'WORDS ONLY starts right away, with captions on screen and no sound.';
  };
  // THE FILM'S LENGTH, guessed from the recording: every gap as the replay
  // will cut it, the two title cards, and a beat for each caption (a spoken
  // line runs about 1.5 s; a caption alone holds CAPTION_MS).
  // A STEP'S SHARE OF THE FILM: its gap, its line, and (about one step in
  // four adds something, said too) a share of a change line.
  const stepMs = (ev, voice) => {
    let ms = gapFor(ev);
    if (pressLine(ev) || ev.e === 'cp' || ev.e === 'f') ms += voice ? 1800 : CAPTION_MS;
    if (ev.e === 'pu' || ev.e === 'kd' || ev.e === 'ch') ms += (voice ? 1800 : CAPTION_MS) / 4;
    return ms;
  };
  const videoSeconds = (events, voice, parts = 1) => {
    let ms = TITLE_MS * (parts + 1) + 800;
    events.forEach(ev => { ms += stepMs(ev, voice); });
    return Math.round(ms / 1000);
  };

  // WHERE THE PARTS BEGIN: an index list, the first part at 0. A part runs
  // up to PART_MS and is cut at the best break in its last BREAK_WINDOW_MS:
  // a page coming back, a level or a tool picked (best), any button, then a
  // key; never inside a drag or a run of typing.
  const breakScore = (events, i) => {
    const ev = events[i];
    if (ev.e === 's' || ev.e === 'cp') return 3;
    if (ev.e === 'pd' && ev.el) {
      return /lv-card|data-level|data-tool|tool-/.test(`${ev.el.p || ''} ${ev.el.h || ''}`) ? 3 : 2;
    }
    if (ev.e === 'kd' && !ev.el) return 1;
    return 0;
  };
  const partsOf = (events, voice) => {
    const starts = [0];
    const at = [];          // the film's time at each step
    let ms = 0;
    let dragging = false;
    let typing = false;
    const ok = [];
    events.forEach((ev, i) => {
      at[i] = ms;
      ok[i] = !dragging && !typing;
      if (ev.e === 'pd' && !ev.el) dragging = true;
      if (ev.e === 'pu') dragging = false;
      if (ev.e === 'in') typing = true;
      else if (typing && ev.e !== 'kd' && ev.e !== 'ku') typing = false;
      ms += stepMs(ev, voice);
    });
    const limit = PART_MS - TITLE_MS * 2 - 1000;
    let from = 0;
    for (let i = 0; i < events.length; i += 1) {
      if (at[i] - at[from] <= limit) continue;
      let best = -1;
      let bestScore = 0;
      for (let j = i - 1; j > from && at[j] - at[from] >= limit - BREAK_WINDOW_MS; j -= 1) {
        const score = ok[j] ? breakScore(events, j) : 0;
        if (score > bestScore) { best = j; bestScore = score; }
      }
      if (best < 0) {
        for (let j = i - 1; j > from; j -= 1) if (ok[j] && breakScore(events, j)) { best = j; break; }
      }
      if (best < 0) best = i;
      // The view that goes with a press goes with it.
      while (best - 1 > from && events[best - 1].e === 'v') best -= 1;
      starts.push(best);
      from = best;
      i = best;
    }
    return starts;
  };
  const clock = seconds => {
    const s = Math.max(1, Math.round(seconds));
    if (s < 60) return `${s} seconds`;
    const m = Math.floor(s / 60);
    const r = s % 60;
    return r ? `${m} min ${r} s` : `${m} min`;
  };
  // THIS COMPUTER'S OWN SPEED, kept from the last voice made, so the next
  // card's guess is its own and not the 3 seconds of a fast one.
  const SPEED_KEY = 'draft-build-video-seconds-a-line';
  let measuredSecondsALine = (() => {
    try { return Number(localStorage.getItem(SPEED_KEY)) || 0; } catch { return 0; }
  })();
  const rememberSecondsALine = each => {
    measuredSecondsALine = each;
    try { localStorage.setItem(SPEED_KEY, String(Math.round(each * 10) / 10)); } catch { /* kept for this visit */ }
  };

  const useThisBrowser = async () => {
    const R = window.DraftBuildRecorder;
    let text = null;
    try { text = R ? await R.exportText() : null; } catch { text = null; }
    chosen = text ? { text, name: currentName(), from: 'This drawing\'s recording' } : null;
    describeSource();
  };

  const currentName = () => {
    const box = document.getElementById('save-as-name');
    const raw = (box && box.value) || 'HOUSE';
    return raw.replace(/\.(draft|json|model|plan|zip)$/i, '') || 'HOUSE';
  };

  const readPicked = async file => {
    if (!file) return;
    try {
      let text;
      if (window.DraftZipBundle && await window.DraftZipBundle.looksLikeZip(file)) {
        const bundle = await window.DraftZipBundle.readBundle(file);
        text = bundle.recording;
        if (!text) { say('That zip has no recording in it.'); return; }
      } else {
        text = await file.text();
      }
      window.DraftBuildRecorder.parseRecording(text);
      chosen = { text, name: file.name.replace(/\.(rdrec|zip)$/i, '').replace(/\s*BUILD$/i, ''), from: file.name, file: true };
      say('');
      describeSource();
    } catch (error) {
      say(`That file is not a build recording (${error && error.message || error}).`);
    }
  };

  const openCard = async () => {
    if (busy) return;
    mount();
    card.hidden = false;
    say('');
    paintToll();
    await useThisBrowser();
  };
  let cancelled = false;
  // CANCEL WHILE THE VOICE IS BEING MADE stops it there; the card stays up.
  const closeCard = () => {
    if (busy) { cancelled = true; return; }
    if (card) card.hidden = true;
  };

  const mount = () => {
    if (card) return;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
    const holder = document.createElement('div');
    holder.innerHTML = CARD.trim();
    card = holder.firstElementChild;
    document.body.appendChild(card);
    $('[data-bv-cancel]').addEventListener('click', closeCard);
    card.addEventListener('change', event => {
      if (event.target && /^bv-(what|voice)$/.test(event.target.name || '')) describeSource();
    });
    $('[data-bv-pick]').addEventListener('click', () => $('[data-bv-file]').click());
    $('[data-bv-file]').addEventListener('change', event => {
      const file = event.target.files && event.target.files[0];
      event.target.value = '';
      readPicked(file);
    });
    // EVERY ENDING IS SAID ON THE CARD (jb, 5 Dec 2026: "i think it finished
    // it closed this window where will the file be?"): the stage comes down,
    // the card comes back up, and it says what happened.
    $('[data-bv-go]').addEventListener('click', () => start().catch(error => {
      const wasRunning = !!abortRun;
      if (abortRun) abortRun();
      busy = false;
      card.hidden = false;
      paintToll();
      say(`The video stopped before it was finished (${error && error.message || error}). No video was saved.`
        + (wasRunning ? ' The bone for it was spent.' : ' Nothing was spent.'));
    }));
  };

  // THE BUTTON, in the SAVE AS card under SAVE AS ZIP: where a drafter goes
  // to take the house away with them.
  const placeButton = () => {
    const zip = document.querySelector('[data-save-as-zip]');
    if (!zip || document.querySelector('[data-make-video]')) return;
    const row = document.createElement('div');
    row.className = 'promote-row';
    row.style.marginTop = '10px';
    row.innerHTML = '<button type="button" data-make-video title="A video of this house being drawn, every press in order, with a voice saying what each one does (1 bone)">MAKE VIDEO</button>';
    zip.closest('.promote-row').after(row);
    row.querySelector('[data-make-video]').addEventListener('click', () => {
      const saveAs = document.getElementById('save-as');
      if (saveAs) saveAs.hidden = true;
      openCard();
    });
  };

  // ── the replay ────────────────────────────────────────────────────────────
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const gapFor = ev => {
    const t = Number(ev.t) || 0;
    if (ev.e === 'pm' || ev.e === 'v') return Math.min(t, MOVE_MAX_MS);
    if (ev.e === 'pu' || ev.e === 'c' || ev.e === 'ku' || ev.e === 'in') return Math.min(t, RELEASE_MAX_MS);
    return Math.max(PRESS_MIN_MS, Math.min(t, PRESS_MAX_MS));
  };

  const findElement = (doc, d) => {
    if (!d) return null;
    const matches = el => !d.l || !el || (el.textContent || el.getAttribute('title') || el.getAttribute('aria-label') || '')
      .replace(/\s+/g, ' ').trim().startsWith(d.l.replace(/…$/, '').slice(0, 12));
    let el = null;
    try { el = doc.querySelector(d.p); } catch { el = null; }
    if (el && matches(el.closest('button, a, label, select, input, textarea') || el)) return el;
    if (d.h) {
      try {
        const all = [...doc.querySelectorAll(d.h)];
        const hit = all.find(c => matches(c)) || (all.length === 1 ? all[0] : null);
        if (hit) return hit;
      } catch { /* a hint the page no longer reads */ }
    }
    if (d.l) {
      const all = [...doc.querySelectorAll('button, [role="button"], label, a')];
      const hit = all.find(c => (c.textContent || '').replace(/\s+/g, ' ').trim() === d.l);
      if (hit) return hit;
    }
    return el;
  };

  const pointIn = (el, f) => {
    const r = el.getBoundingClientRect();
    const fx = f ? f[0] : 0.5;
    const fy = f ? f[1] : 0.5;
    return { x: r.left + r.width * fx, y: r.top + r.height * fy, rect: r };
  };

  const fire = (win, target, ev, x, y) => {
    const m = Number(ev.m) || 0;
    const common = {
      bubbles: true, cancelable: true, composed: true, view: win,
      clientX: x, clientY: y, screenX: x, screenY: y,
      shiftKey: !!(m & 1), ctrlKey: !!(m & 2), altKey: !!(m & 4), metaKey: !!(m & 8),
      button: Number(ev.n) || 0, buttons: Number(ev.b) || 0,
    };
    const P = win.PointerEvent || win.MouseEvent;
    const pointer = { ...common, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    switch (ev.e) {
      case 'pd': target.dispatchEvent(new P('pointerdown', pointer)); break;
      case 'pu': target.dispatchEvent(new P('pointerup', pointer)); break;
      case 'pm': target.dispatchEvent(new P('pointermove', pointer)); break;
      case 'c': target.dispatchEvent(new win.MouseEvent('click', common)); break;
      case 'dc': target.dispatchEvent(new win.MouseEvent('dblclick', common)); break;
      case 'cm': target.dispatchEvent(new win.MouseEvent('contextmenu', { ...common, button: 2 })); break;
      case 'wh': target.dispatchEvent(new win.WheelEvent('wheel', { ...common, deltaY: Number(ev.dy) || 0, deltaX: Number(ev.dx) || 0, deltaMode: 0 })); break;
      default: break;
    }
  };

  // ── one MAKE VIDEO ────────────────────────────────────────────────────────
  const start = async () => {
    if (busy) return;
    const W = wallet();
    if (!chosen) { say('There is no recording to play.'); return; }
    if (W && W.read().balance < BONES) { paintToll(); say('Not enough bones.'); return; }
    let rec;
    try { rec = window.DraftBuildRecorder.parseRecording(chosen.text); } catch (error) {
      say(`That recording does not read: ${error.message}`);
      return;
    }
    const plan = planOf(rec, chosenMode());
    const fromThisBrowser = !chosen.file;
    rec = { ...rec, events: plan.events };
    busy = true;
    const withVoice = chosenVoice();
    const starts = partsOf(rec.events, withVoice);
    const partCount = starts.length;
    const lastPart = plan.firstPart + partCount - 1;
    // ONE FILE, NO PART NUMBER, when the whole build fits in one video.
    const numbered = !(plan.mode === 'whole' && partCount === 1);

    // THE VOICE FIRST, BEFORE ANY BONE: a voice that cannot load costs nothing.
    const lines = withVoice ? [...linesOf(rec.events).filter(l => l !== INTRO_LINE || plan.firstPart === 1),
      ...Array.from({ length: partCount }, (_, k) => plan.firstPart + k).filter(n => n > 1).map(partLine)] : [];
    const clips = new Map();
    let audio = null;
    if (withVoice) {
      say('Getting the voice ready… (the first time, this downloads about 90 MB)');
      cancelled = false;
      try {
        await voiceEngine.prepare((loaded, total) => say(total
          ? `Downloading the voice… ${Math.round(loaded / 1048576)} of ${Math.round(total / 1048576)} MB`
          : 'Getting the voice ready…'));
        // THE TIME LEFT, from the lines already made on this computer. Not
        // from the first: it carries the voice starting up, and counting it
        // made jb's card say 14 minutes after one line (5 Dec 2026).
        // A SWITCH TO THE PROCESSOR part way starts the timing over: its
        // speed is not the graphics card's.
        let began = 0;
        let from = 0;
        let switched = false;
        voiceEngine.onSwitch = () => { switched = true; };
        for (let i = 0; i < lines.length; i += 1) {
          const done = i - from - 1;
          const each = done > 0 ? (performance.now() - began) / 1000 / done : 0;
          if (each) rememberSecondsALine(each);
          if (cancelled) throw new Error('cancelled');
          const left = each ? `, about ${clock(each * (lines.length - i))} left`
            : i === from + 1 ? ', working out the time left' : ', starting the voice up';
          const where = voiceEngine.where ? voiceEngine.where() : '';
          say(`Making the voice${where ? ` on ${where}` : ''}… ${i + 1} of ${lines.length}${left}`
            + (switched ? '. The graphics card got stuck, so the processor is doing it (slower)' : '')
            + '. Keep this tab in front. CANCEL stops it; nothing is spent until filming starts.');
          const wasSwitched = switched;
          clips.set(lines[i], await voiceEngine.say(lines[i]));
          if (switched && !wasSwitched) { from = i; began = performance.now(); continue; }
          if (i === from) began = performance.now();
        }
      } catch (error) {
        busy = false;
        if (cancelled) { say('Stopped. Nothing was spent.'); return; }
        say(`The voice did not work on this computer (${error && error.message || error}). Nothing was spent. `
          + 'WORDS ONLY makes the video with captions and no sound.');
        return;
      }
    }

    // THE STAGE, then the film. The browser asks to share this tab.
    const wrap = document.createElement('div');
    wrap.id = 'build-video-stage-wrap';
    wrap.innerHTML = `<div id="build-video-stage"><iframe title="replay"></iframe><div class="bv-layer"></div></div>
      <div id="build-video-controls"><span data-bv-progress>Starting…</span><button type="button" data-bv-stop>STOP AND SAVE</button></div>`;
    document.body.appendChild(wrap);
    const stage = wrap.querySelector('#build-video-stage');
    const layer = wrap.querySelector('.bv-layer');
    const frame = wrap.querySelector('iframe');
    const progress = wrap.querySelector('[data-bv-progress]');
    const fitStage = () => {
      const s = Math.min((window.innerWidth - 20) / STAGE_W, (window.innerHeight - 60) / STAGE_H, 1);
      stage.style.transform = `scale(${s})`;
      stage.style.margin = `${(STAGE_H * (s - 1)) / 2}px ${(STAGE_W * (s - 1)) / 2}px`;
    };
    fitStage();
    window.addEventListener('resize', fitStage);
    let stopped = false;
    wrap.querySelector('[data-bv-stop]').addEventListener('click', () => { stopped = true; });

    // WHAT THIS BROWSER HELD, taken before anything can fail: taken after the
    // film started, a refused share prompt put back nothing and so wiped every
    // setting (NOTES pad, lights, the voice's speed) on cleanup.
    const saved = {};
    try { Object.keys(localStorage).forEach(k => { saved[k] = localStorage.getItem(k); }); } catch { /* none */ }
    const cleanup = () => {
      window.removeEventListener('resize', fitStage);
      wrap.remove();
      // WHAT THE FRAME LEFT IN THIS BROWSER goes back as it was, bones aside.
      try {
        const keep = W ? W.STORAGE_KEY : null;
        Object.keys(localStorage).forEach(k => { if (k !== keep && !(k in saved)) localStorage.removeItem(k); });
        Object.entries(saved).forEach(([k, v]) => { if (k !== keep) localStorage.setItem(k, v); });
      } catch { /* storage unavailable */ }
      busy = false;
      abortRun = null;
    };
    let recorderRef = null;
    let film = null;
    const abortThis = () => {
      try { if (recorderRef && recorderRef.state !== 'inactive') recorderRef.stop(); } catch { /* stopped */ }
      try { if (film) film.getTracks().forEach(t => t.stop()); } catch { /* stopped */ }
      cleanup();
    };

    try {
      film = await capture(stage);
    } catch (error) {
      cleanup();
      say(`Filming was not allowed (${error && error.message || error}). Nothing was spent.`);
      return;
    }
    if (W && !W.spend(BONES)) {
      film.getTracks().forEach(t => t.stop());
      cleanup();
      paintToll();
      say('Not enough bones.');
      return;
    }
    // FROM HERE THE BONE IS SPENT: a failure from now on takes the stage down.
    abortRun = abortThis;
    card.hidden = true;

    // SOUND: the voice clips play into the film and out of the speakers.
    let ctx = null;
    let dest = null;
    if (withVoice) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      dest = ctx.createMediaStreamDestination();
      audio = async text => {
        const clip = clips.get(text);
        if (!clip || !clip.audio || !clip.audio.length) return;
        const buffer = ctx.createBuffer(1, clip.audio.length, clip.sampling_rate);
        buffer.copyToChannel(clip.audio instanceof Float32Array ? clip.audio : Float32Array.from(clip.audio), 0);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(dest);
        src.connect(ctx.destination);
        await new Promise(resolve => { src.onended = resolve; src.start(); });
      };
    }
    const tracks = [...film.getVideoTracks(), ...(dest ? dest.stream.getAudioTracks() : [])];
    const stream = new MediaStream(tracks);
    const type = pickType();
    const ext = /mp4/.test(type) ? 'mp4' : 'webm';
    // ONE RECORDER A PART, each its own file in Downloads.
    let recorder = null;
    let chunks = [];
    let done = null;
    const files = [];
    const startPart = () => {
      recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      recorderRef = recorder;
      chunks = [];
      const mine = chunks;
      recorder.ondataavailable = e => { if (e.data && e.data.size) mine.push(e.data); };
      done = new Promise(resolve => { recorder.onstop = resolve; });
      recorder.start(1000);
    };
    const finishPart = async n => {
      recorder.stop();
      await done;
      const blob = new Blob(chunks, { type: (type || 'video/webm').split(';')[0] });
      const name = numbered ? `${chosen.name} BUILD VIDEO PART ${n}.${ext}` : `${chosen.name} BUILD VIDEO.${ext}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      files.push({ name, size: blob.size, type: blob.type, part: n });
    };
    film.getVideoTracks()[0].addEventListener('ended', () => { stopped = true; });

    // THE FRAME, on the drawing the recording began on.
    try {
      await window.SharedFileStore.saveSharedFile(
        new File([plan.start || '{}'], 'replay.draft', { type: 'application/json' }), 'model-drawing-replay');
    } catch { /* the frame opens blank */ }
    const firstSession = { q: plan.q };
    const frameUrl = search => {
      const q = new URLSearchParams(search || '');
      ['replay', 'new', 'then', 'order', 'trace', 'reveal', 'asked', 'keep', 'from'].forEach(k => q.delete(k));
      q.set('replay', '1');
      return `./MODEL.html?${q.toString()}`;
    };
    let win = null;
    let host = null;
    let doc = null;
    let away = false;
    const openFrame = async search => {
      away = false;
      const loaded = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
      frame.src = frameUrl(search);
      await loaded;
      win = frame.contentWindow;
      for (let i = 0; i < 200 && !(win.DraftReplayHost && win.DraftReplayHost.ready()); i += 1) await sleep(50);
      host = win.DraftReplayHost || null;
      doc = win.document;
      away = false;
      return host;
    };
    // THE LIGHTS HE STARTED WITH, in the store the frame reads them from
    // (put back with the rest when the video is done) and then in the page.
    try {
      const keep = JSON.parse(localStorage.getItem('draft-skin') || '{}');
      localStorage.setItem('draft-skin', JSON.stringify({ ...keep, tsquare: plan.li.tsquare,
        footLight: plan.li.foot, footStepIn: plan.li.footIn || 12, snapLight: plan.li.snap, trackLight: plan.li.track, protractorStep: plan.li.step }));
    } catch { /* the frame sets them itself below */ }
    await openFrame(firstSession && firstSession.q);
    if (!host) { film.getTracks().forEach(t => t.stop()); cleanup(); say('The replay did not open.'); return; }
    if (host.setLights) host.setLights(plan.li);
    let left = false;
    // ANY LOAD AFTER THIS ONE is the page leaving: the frame is brought back
    // to MODEL on the drawing it saved, as the drafter came back himself.
    frame.addEventListener('load', () => { away = true; });
    if (plan.mode === 'whole' && plan.why === 'new-board') host.board();
    if (plan.tool && host.armTool) host.armTool(plan.tool);

    // THE LAYER: cursor, rings, the key, the caption.
    const cursor = document.createElement('div');
    cursor.className = 'bv-cursor';
    cursor.style.left = `${STAGE_W / 2}px`;
    cursor.style.top = `${STAGE_H / 2}px`;
    layer.appendChild(cursor);
    const caption = document.createElement('div');
    caption.className = 'bv-caption';
    caption.hidden = true;
    layer.appendChild(caption);
    const keyBadge = document.createElement('div');
    keyBadge.className = 'bv-key';
    keyBadge.hidden = true;
    layer.appendChild(keyBadge);
    let keyTimer = null;
    const showKey = text => {
      keyBadge.textContent = text;
      keyBadge.hidden = false;
      clearTimeout(keyTimer);
      keyTimer = setTimeout(() => { keyBadge.hidden = true; }, 1200);
    };
    let captionTimer = null;
    const showCaption = (text, ms = 2400) => {
      caption.textContent = text;
      caption.hidden = !text;
      clearTimeout(captionTimer);
      captionTimer = setTimeout(() => { caption.hidden = true; }, ms);
    };
    const ring = (x, y) => {
      const r = document.createElement('div');
      r.className = 'bv-ring';
      r.style.left = `${x}px`;
      r.style.top = `${y}px`;
      layer.appendChild(r);
      setTimeout(() => r.remove(), 600);
    };
    const highlight = rect => {
      const b = document.createElement('div');
      b.className = 'bv-box-hi';
      Object.assign(b.style, { left: `${rect.left - 3}px`, top: `${rect.top - 3}px`, width: `${rect.width + 6}px`, height: `${rect.height + 6}px` });
      layer.appendChild(b);
      setTimeout(() => { b.style.opacity = '0'; }, 500);
      setTimeout(() => b.remove(), 950);
    };
    const titleCard = async (big, small, line) => {
      const t = document.createElement('div');
      t.className = 'bv-title';
      t.innerHTML = `<div></div><small></small>`;
      t.firstChild.textContent = big;
      t.lastChild.textContent = small || '';
      layer.appendChild(t);
      const wait = sleep(TITLE_MS);
      if (audio && line) await audio(line);
      await wait;
      t.remove();
    };
    // A LINE SAID, or a caption held long enough to read.
    const speak = async line => {
      if (!line) return;
      if (audio && clips.has(line)) await audio(line);
      else await sleep(CAPTION_MS);
    };

    // A PART'S OPENING: the whole build's title, or "PART 2 · MAIN FL".
    const openPart = async k => {
      const n = plan.firstPart + k;
      if (!numbered) {
        await titleCard('HOW THIS HOUSE WAS DRAWN', `ROUGH DRAFTER · ${chosen.name}`, INTRO_LINE);
        return;
      }
      let where = '';
      try { where = host.levelName(); } catch { where = ''; }
      await titleCard(`PART ${n}${where ? ` · ${where}` : ''}`, `ROUGH DRAFTER · ${chosen.name}`,
        n === 1 ? INTRO_LINE : partLine(n));
    };
    const partStarts = new Set(starts.slice(1));
    let part = 0;
    startPart();
    await openPart(0);

    let typing = null;
    let lastLine = '';
    let lastView = null;
    // WHAT DID NOT LAND: a button no longer found, a plan press over
    // something other than the plan. Kept on last() for the tests.
    const misses = [];
    let skipKeyUp = null;
    const total = rec.events.length;
    for (let i = 0; i < total && !stopped && !left; i += 1) {
      const ev = rec.events[i];
      if (partStarts.has(i)) {
        await sleep(600);
        await finishPart(plan.firstPart + part);
        part += 1;
        startPart();
        await openPart(part);
      }
      if (i % 25 === 0) {
        progress.textContent = `${numbered ? `Part ${plan.firstPart + part} of ${lastPart} · ` : ''}Step ${i + 1} of ${total}`;
      }
      // A run of typing ends: say what was typed.
      if (typing && ev.e !== 'in' && ev.e !== 'kd' && ev.e !== 'ku') {
        const v = String(typing.v || '').trim();
        if (v && v.length <= 40) {
          showCaption(`Typed ${v}`);
          const line = typedLine(v);
          if (line !== lastLine) { lastLine = line; await speak(line); }
        }
        typing = null;
      }
      await sleep(gapFor(ev));
      if (away) {
        let page = '';
        try { page = frame.contentWindow.location.pathname; } catch { page = ''; }
        const name = (page.split('/').pop() || 'another page').replace(/\.html$/i, '').toUpperCase();
        showCaption(`Goes to ${name}`);
        await sleep(CAPTION_MS);
        const back = [...rec.events.slice(i)].find(e => e.e === 's');
        if (!(await openFrame(back ? back.q : (firstSession && firstSession.q)))) { left = true; break; }
      }
      const before = (ev.e === 'pu' || ev.e === 'c' || ev.e === 'kd' || ev.e === 'ch' || ev.e === 'in') ? host.counts() : null;
      try {
        if (ev.e === 's') {
          if (i > 0) host.settle(ev.q);
          // A PAGE LOAD READ THE LIGHTS FROM THE STORE; one that kept them
          // says what they were.
          if (ev.li && host.setLights) host.setLights(ev.li);
          continue;
        }
        if (ev.e === 'cp') {
          await host.adoptText(ev.d);
          showCaption('Changes made on another page');
          await sleep(CAPTION_MS);
          continue;
        }
        if (ev.e === 'v') { lastView = ev; host.setView(ev); continue; }
        if (ev.e === 'f') {
          showCaption(`Opens ${(ev.n || []).join(', ') || 'a file'}`);
          await sleep(CAPTION_MS);
          continue;
        }
        if (ev.e === 'kd' || ev.e === 'ku') {
          // THE CARD THE KEY WAS FOR is waited for, up to three seconds: with
          // the waits cut, a card that comes up a moment after a press (Gruff's
          // garage lesson) is not up yet, and its Enter would go to the plan.
          if (ev.e === 'kd' && ev.mo) {
            if (NEVER_SHOWN.has(ev.mo)) { skipKeyUp = ev.k; continue; }
            const up = () => {
              const card = doc.getElementById(ev.mo);
              return !!card && !card.hidden && !card.hasAttribute('data-shut') && card.getClientRects().length > 0;
            };
            for (let w = 0; w < 60 && !up(); w += 1) await sleep(50);
            // A CARD THE REPLAY NEVER SHOWS (Gruff's garage lesson): its key
            // is not played, or Enter would go to the plan as "repeat".
            if (!up()) { skipKeyUp = ev.k; continue; }
          }
          if (ev.e === 'ku' && skipKeyUp === ev.k) { skipKeyUp = null; continue; }
          const target = (ev.el && findElement(doc, ev.el)) || doc.activeElement || doc.body;
          const m = Number(ev.m) || 0;
          target.dispatchEvent(new win.KeyboardEvent(ev.e === 'kd' ? 'keydown' : 'keyup', {
            key: ev.k, code: ev.c, bubbles: true, cancelable: true, composed: true, repeat: !!ev.r,
            shiftKey: !!(m & 1), ctrlKey: !!(m & 2), altKey: !!(m & 4), metaKey: !!(m & 8),
          }));
          if (ev.e === 'kd' && !ev.el && !MODIFIERS.has(ev.k) && !ev.r) showKey(keyName(ev.k, m));
        } else if (ev.e === 'in' || ev.e === 'ch') {
          const el = findElement(doc, ev.el);
          if (el) {
            if (ev.e === 'ch' && (el.type === 'checkbox' || el.type === 'radio')) el.checked = !!ev.v;
            else if (el.isContentEditable) el.textContent = ev.v;
            else el.value = ev.v;
            el.dispatchEvent(new win.Event(ev.e === 'in' ? 'input' : 'change', { bubbles: true }));
            const r = el.getBoundingClientRect();
            cursor.style.left = `${r.left + r.width / 2}px`;
            cursor.style.top = `${r.top + r.height / 2}px`;
          }
          if (ev.e === 'in') typing = ev;
          if (ev.e === 'ch') {
            const line = pressLine(ev);
            if (line) { showCaption(`${ev.el.l}: ${ev.v === true ? 'ON' : ev.v === false ? 'OFF' : ev.v}`); await speak(line); }
          }
        } else if (ev.x != null && ev.z != null && !ev.el) {
          // ON THE PLAN: the same spot of the house, in this frame's view.
          // The view is put back first: a level change or a fit the page
          // made on its own after the last view (slower on some computers)
          // would carry the press somewhere else.
          if (ev.e === 'pd' && lastView) host.setView(lastView);
          const p = host.toScreen(ev.x, ev.z);
          const r = host.canvas.getBoundingClientRect();
          const x = r.left + p.x;
          const y = r.top + p.y;
          let target = doc.elementFromPoint(x, y) || host.canvas;
          // SOMETHING STILL GOING AWAY over the plan (the sign sliding down,
          // a card fading) is waited out, up to two seconds: the drafter's
          // own press came after it had gone.
          if (target !== host.canvas && ev.e === 'pd') {
            for (let w = 0; w < 40 && target !== host.canvas; w += 1) {
              await sleep(50);
              target = doc.elementFromPoint(x, y) || host.canvas;
            }
          }
          if (target !== host.canvas && ev.e === 'pd' && misses.length < 40) {
            const holder = target.closest && target.closest('[id]');
            misses.push({ i, e: ev.e, over: target.id || target.className || target.tagName, in: holder ? holder.id : '' });
          }
          cursor.style.left = `${x}px`;
          cursor.style.top = `${y}px`;
          fire(win, target, ev, x, y);
          if (ev.e === 'pd') ring(x, y);
        } else if (ev.el) {
          const el = findElement(doc, ev.el);
          if (!el) { if (misses.length < 40) misses.push({ i, e: ev.e, missing: ev.el.l || ev.el.p }); continue; }
          // A LINK TO ANOTHER PAGE is not followed: the replay stays on MODEL.
          const link = el.closest('a[href]');
          if (link && !/^(#|javascript:)/i.test(link.getAttribute('href') || '')) {
            if (ev.e === 'c') { showCaption(`Goes to ${ev.el.l || 'another page'}`); await sleep(CAPTION_MS); }
            continue;
          }
          const { x, y, rect } = pointIn(el, ev.el.f);
          cursor.style.left = `${x}px`;
          cursor.style.top = `${y}px`;
          fire(win, el, ev, x, y);
          if (ev.e === 'pd') ring(x, y);
          if (ev.e === 'c' || ev.e === 'dc') {
            highlight(rect);
            const line = pressLine(ev);
            if (line && ev.el.l) {
              showCaption(captionOf(ev.el.l, (el.closest('[title]') || el).getAttribute('title')));
              if (line !== lastLine) { lastLine = line; await speak(line); }
            }
          }
        }
      } catch (error) {
        console.warn('MAKE VIDEO: a step did not replay', ev, error);
      }
      // WHAT IT ADDED, on screen and said.
      if (before) {
        await sleep(0);
        const words = changeWords(before, host.counts());
        if (words.length) {
          showCaption(words.join(', '));
          const line = changeLine(words);
          // A CHANGE NOT MADE AHEAD is made now, with the film paused, so
          // the video has no silent wait in it.
          if (audio && !clips.has(line)) {
            try { if (recorder.state === 'recording') recorder.pause(); } catch { /* not paused */ }
            try { clips.set(line, await voiceEngine.say(line)); } catch { /* shown, not said */ }
            try { if (recorder.state === 'paused') recorder.resume(); } catch { /* resumed */ }
          }
          await speak(line);
          lastLine = line;
        }
      }
    }

    await sleep(800);
    await titleCard('MADE WITH ROUGH DRAFTER', 'roughdrafter.com', END_LINE);
    await finishPart(plan.firstPart + part);
    film.getTracks().forEach(t => t.stop());
    if (ctx) ctx.close().catch(() => {});
    let final = null;
    let walls = null;
    try { final = host.counts(); walls = host.wallEnds(); } catch { final = null; }
    cleanup();
    const early = stopped || left;
    // THE MARK: the next NEW PART ONLY starts from here. Only on this
    // browser's own recording, and only when the video ran to its end.
    if (!early && fromThisBrowser && window.DraftBuildRecorder.mark) {
      let text = null;
      try { text = window.DraftVideoSource ? window.DraftVideoSource.drawingText() : null; } catch { text = null; }
      let tool = null;
      try { tool = window.DraftVideoSource ? window.DraftVideoSource.tool() : null; } catch { tool = null; }
      if (text) await window.DraftBuildRecorder.mark(text, plan.firstPart + part, tool);
    }
    const last = files[files.length - 1];
    lastVideo = { name: last.name, size: files.reduce((n, f) => n + f.size, 0), type: last.type, parts: files,
      stoppedEarly: early, final, walls, misses, spoken: [...clips.keys()].length };
    card.hidden = false;
    paintToll();
    if (fromThisBrowser) await useThisBrowser();
    const names = files.map(f => `"${f.name}"`).join(', ');
    say(files.length === 1
      ? `${early ? 'Stopped early. The video so far' : 'Done. The video'} is saved as ${names} `
        + 'in your Downloads folder (the browser\'s download list shows it too).'
      : `${early ? 'Stopped early. The videos so far are' : `Done. ${files.length} videos are`} saved in your Downloads folder: `
        + `${names}. Splice them together in any video editor.`);
  };
  let lastVideo = null;
  let abortRun = null;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', placeButton, { once: true });
  else placeButton();

  window.DraftBuildVideo = Object.freeze({
    open: openCard,
    // for the tests: a stand-in film and voice, and what the last run made
    setCapture: fn => { capture = fn || tabCapture; },
    setVoice: engine => { voiceEngine = engine || kokoroEngine; },
    // Tests only: how long a line may sit on the graphics card.
    setCardLimit: ms => { cardLimitMs = ms || 90000; },
    last: () => lastVideo,
    changeWords, changeLine, pressLine, captionOf, sayable, linesOf, keyName, tidy, partsOf, playable,
    lightsAt, planOf, madeByKey,
  });
})();
