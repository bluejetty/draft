// Shared helpers for the Model Space specs.
//
// The page keeps no test hook on the component, so everything here works the
// way a user does: click in the canvas, then read the drawing back out of the
// same IndexedDB bucket the app saves to.
const { expect } = require('@playwright/test');

const HALF_HEIGHT_FT = 25;          // default ortho half-height in _init()
const STORAGE_BUCKET = 'model-drawing';

// THE SETUP EVERY SPEC SHARES, whichever page it opens: storage wiped once per
// test, the fat wallet, the lights and device answers, the parked features,
// the pinned starter house. Init scripts only, so it runs on the NEXT
// navigation -- openModel and openEditor below each make one.
async function prepareTestPage(page, {
  webgl = true, rails = true, boneWallet = true, boneReveal = false, autoStairs = false,
  autoWindows = false, entryCoach = false, search = '',
  // PARKED FEATURES, opt IN (Movie, 2 Sep). The tour escort and the entry
  // performance notice are switched off for every drafter, so they are off
  // here too -- but the code is still in the file, so the specs that cover it
  // turn it back on rather than being deleted. A parked feature with no
  // coverage is one flag from shipping with nothing watching it.
  tourEscort = false, perfNotice = false,
  // THE STARTER HOUSE IS PINNED, because otherwise the fixture is a different
  // house every run -- see the block by the init script below. `null` opts
  // back into the real random one.
  starterHouse = { kind: 'rectangle', widthFt: 48 },
  // THE GARAGE-ALIGN QUESTION IS ANSWERED NO unless a spec opts out (Movie,
  // 7 Oct): the BONE asks whether to line a garage that tops out above the
  // house ceiling up with it, and a fresh default house always does. NO is
  // what every spec written before the question saw -- the garage built at
  // its own height -- so the specs about something else are not each made
  // to answer it. tests/model-garage-align.spec.js opts out.
  garageAlign = 'no',
} = {}) {
  // ANSWERED INSIDE THE PAGE, the moment the card opens: the BONE's build
  // waits on the answer, and a spec that reads the drawing straight after
  // the press must find it built. A Playwright locator handler only fires on
  // the spec's NEXT action, which builds the house in the middle of it.
  if (garageAlign === 'no' || garageAlign === 'yes') {
    await page.addInitScript(answer => {
      const watch = () => {
        const card = document.getElementById('garage-align');
        if (!card) return false;
        const press = () => {
          if (!card.hidden) card.querySelector(`[data-garage-align-${answer}]`)?.click();
        };
        new MutationObserver(press).observe(card, { attributes: true, attributeFilter: ['hidden'] });
        press();
        return true;
      };
      if (!watch()) document.addEventListener('DOMContentLoaded', watch, { once: true });
    }, garageAlign);
  }
  // Init scripts run on every navigation, so the flag keeps a reload inside a
  // test from wiping the drawing the test just made. The FAT TEST WALLET
  // (board #261): every spec gets 999 bones so bone-count never becomes a
  // hidden constraint on unrelated tests — bone-wallet.spec.js opts out
  // (boneWallet: false) to test the real 3-bone / drip / cap behavior.
  await page.addInitScript(seedWallet => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
    // THE SUITE DRAFTS WITH THE T-SQUARE AND THE 1 FT LIGHT OFF. Since 9 Nov
    // 2026 a fresh browser lights both (the feel TOY MODE used to give, now
    // that TOY is out of the program), and every spec written before then
    // drew free-hand runs and odd drags on the assumption that nothing
    // squares or rounds until a chip is pressed. So the suite starts with
    // the two lights remembered OFF, exactly as a drafter who turned them off
    // would be; tests/lights-on-by-default.spec.js forgets this and pins the
    // fresh-browser default, and a spec that wants a light presses its chip.
    localStorage.setItem('draft-skin', JSON.stringify({ tsquare: false, footLight: false }));
    // THE TOUCH-DEVICE NOTE (touch-device.js, 26 Nov 2026) is answered PC MODE:
    // the suite's finger specs draft with a finger on purpose, as a tablet
    // with PC MODE on would. tests/touch-device-note.spec.js owns the card.
    localStorage.setItem('draft-device', JSON.stringify({ mode: 'pc', noted: true }));
    if (seedWallet) {
      localStorage.setItem('draft-bone-wallet',
        JSON.stringify({ balance: 999, lastDripAt: Date.now(), createdAt: Date.now() }));
    }
  }, boneWallet);
  // The bone reveal (board #283) jumps every successful BUILD HOUSE press to
  // the E1 elevation, STAIR SUGGESTIONS (board #260) place a phantom stair
  // under the tour and the bone, and AUTO WINDOWS (board #169) deals windows
  // onto the exterior walls. The suite presses the bone and climbs the tour
  // as SETUP, so all three run seeded off; the feature specs opt back in
  // ({ boneReveal: true } / { autoStairs: true } / { autoWindows: true }),
  // each exercising the real default-on path. (ROOM GROWING was a fourth,
  // and was removed 1 Oct with room-grow.js.)
  if (!boneReveal || !autoStairs || !autoWindows || tourEscort || perfNotice) {
    await page.addInitScript(seed => {
      const key = 'draft-active-package:settings';
      let pkg = null;
      try { pkg = JSON.parse(localStorage.getItem(key) || 'null'); } catch { pkg = null; }
      if (!pkg || pkg.format !== 'draft-profile-package' || pkg.kind !== 'settings') {
        pkg = { format: 'draft-profile-package', version: 1, kind: 'settings', name: 'test-seed', createdAt: new Date().toISOString(), content: { model: {} } };
      }
      if (!pkg.content || typeof pkg.content !== 'object') pkg.content = {};
      if (!pkg.content.model || typeof pkg.content.model !== 'object') pkg.content.model = {};
      // Only seed when unset, so a spec that flips the setting keeps its
      // choice across reloads.
      if (seed.boneReveal && !('boneReveal' in pkg.content.model)) pkg.content.model.boneReveal = false;
      if (seed.suggestStairs && !('suggestStairs' in pkg.content.model)) pkg.content.model.suggestStairs = false;
      if (seed.autoWindows && !('autoWindows' in pkg.content.model)) pkg.content.model.autoWindows = false;
      // These two are the other way round: default OFF in the app, so a spec
      // that wants them says so and everything else inherits the drafter's
      // experience unchanged.
      if (seed.tourEscort) pkg.content.model.tourEscort = true;
      if (seed.perfNotice) pkg.content.model.perfNoticeOn = true;
      localStorage.setItem(key, JSON.stringify(pkg));
    }, { boneReveal: !boneReveal, suggestStairs: !autoStairs, autoWindows: !autoWindows,
         tourEscort, perfNotice });
  }
  // THE ENTRY COACH scrims the app a second after a first-ever open, and every
  // spec runs on a fresh profile -- so without this every one of them would
  // find its tools behind a tint. Seeded as ALREADY SEEN by default and opted
  // back into by entry-coach.spec.js, which exercises the real path.
  if (!entryCoach) {
    await page.addInitScript(() => {
      try { localStorage.setItem('draft-entry-coach-seen', '1'); } catch (err) { /* private window */ }
    });
  }
  // THE BONE BUILDS A DIFFERENT HOUSE EVERY RUN, and 35 spec files press it as
  // setup. MODEL.dc.html's _firstHousePress calls DraftStarterShape.generate()
  // with no arguments, so it falls back to Math.random and picks a shape
  // (rectangle, L or T) and a width (40-56ft) fresh each time.
  //
  // THAT IS WHAT MOVES THE CAMERA. MODEL.html's fit() frames whatever the
  // fixture left standing, so a random footprint is a random zoom: measured
  // across six runs of the outline fixture the same file opened at 13.5, 14.0,
  // 14.6, 15.2, 15.9 and 16.7 pixels per foot, with the canvas and both chrome
  // bars byte-identical each time. Every one of the 51 houses generate() can
  // produce puts it somewhere between 12.5 and 22.6. A spec that aims a press
  // at a world point therefore lands somewhere different run to run, which is
  // how model-html-outline.spec.js came to be green locally and red on CI on a
  // different test each time. With the shape pinned, four runs of that fixture
  // gave 21.8762 px/ft and the same camera centre to four decimals.
  //
  // fit() ITSELF IS NOT AT FAULT and was measured before this was written: it
  // is a pure function of the points, the canvas and the bars, and all three
  // were stable. Pinning the house is the fix; nothing in MODEL.html changed.
  //
  // NO TEST HOOK IN THE PAGE, per this file's opening line. starter-shape.js
  // already takes `rng` as an argument -- its own comment says "so a test gets
  // the same house twice" -- and nothing in the app ever passes one, so this
  // wraps the module the way the webgl patch below wraps getContext: test-side,
  // in the browser, leaving the shipped file alone. The REAL generator still
  // runs and still builds the shape; only its coin is loaded.
  //
  // A PROPERTY SETTER RATHER THAN A TIMER, because the wrap has to happen
  // between starter-shape.js assigning the module and the drafter pressing the
  // bone, and "after DOMContentLoaded" is a guess about script order that would
  // be right until somebody moves the tag. The module is frozen, but the window
  // property holding it is not, so the assignment itself is what is caught.
  //
  // A CONSTANT rng, not a sequence: generate() calls it once when `kind` is
  // forced and twice when it is not, so a constant cannot be knocked out of
  // step by a change to the caller. WIDTH_RANGE is read off the module rather
  // than copied here, so a future range change moves this with it instead of
  // silently producing a different house.
  if (starterHouse) {
    await page.addInitScript(({ kind, widthFt }) => {
      let wrapped;
      Object.defineProperty(window, 'DraftStarterShape', {
        configurable: true,
        get: () => wrapped,
        set: real => {
          const { least, most } = real.WIDTH_RANGE;
          if (widthFt < least || widthFt > most) {
            throw new Error(`openModel: starterHouse widthFt ${widthFt} is outside `
              + `starter-shape.js's WIDTH_RANGE ${least}-${most}`);
          }
          const at = (widthFt - least) / (most - least);
          const rng = () => at;
          wrapped = Object.freeze({ ...real,
            generate: (r, k) => real.generate(r || rng, k || kind) });
        },
      });
    }, starterHouse);
  }
  if (!webgl) {
    await page.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        if (typeof type === 'string' && type.toLowerCase().includes('webgl')) return null;
        return real.call(this, type, ...rest);
      };
    });
  }
}

// THE OLD PAGE (MODEL.dc.html). Linked from nowhere since MODEL.html took
// over; specs still on it are being moved to openEditor below.
async function openModel(page, opts = {}) {
  const { search = '', rails = true } = opts;
  await prepareTestPage(page, opts);
  // `search` opens the page with a query string, so a spec that needs one
  // asks for it here rather than navigating by hand and losing every init
  // script above.
  await page.goto(`/MODEL.dc.html${search}`);
  await expect(page.locator('[data-model-canvas]')).toBeVisible();
  await waitForModelReady(page, { rails });
  return page.locator('[data-model-canvas]');
}

// THE STORE, FROM A PAGE THAT IS NOT AN APP. Saving a drawing needs
// shared-file-store.js on this origin, and every app page boots (and may
// save) the moment it loads. robots.txt is same-origin and runs nothing, so
// the store is injected there, the drawing filed, and only then does the
// app open -- reading exactly what the spec seeded. The first navigation is
// also the one the wipe-once init script runs on, so the wipe lands before
// the save, never after it.
async function seedDrawing(page, drawing, bucket = STORAGE_BUCKET) {
  await page.goto('/robots.txt');
  await page.addScriptTag({ url: '/shared-file-store.js' });
  await page.evaluate(async ({ b, f }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), b);
  }, { b: bucket, f: drawing });
}

// MODEL.html, STRAIGHT IN. The same setup openModel gives (every option it
// takes is honoured), then -- with `drawing` -- the file seeded before the
// editor ever loads, then `url`. No trip through the old page.
//
// It waits for the readout's words, which MODEL.html writes once the drawing
// is read (the readout itself can be hidden, so visibility is no signal); a
// spec that needs more (a level, a pane) waits for that itself.
// THE OFFICE'S STAIR STANDARDS, seeded before the page opens (the active
// STANDARDS package, profile-manager.js). For a spec whose fixture is a
// file drawn when every tread ran 10" (before 14 Dec 2026's 10 1/2"), so
// its measured numbers still hold: pinStairStandards(page, { treadRunIn: 10 }).
async function pinStairStandards(page, stairStandards) {
  await page.addInitScript(std => {
    try {
      localStorage.setItem('draft-active-package:standards', JSON.stringify({
        format: 'draft-profile-package', version: 1, kind: 'standards', name: 'spec',
        createdAt: '2026-12-14T00:00:00.000Z', content: { model: { stairStandards: std } },
      }));
    } catch (_) { /* no storage */ }
  }, stairStandards);
}

async function openEditor(page, { drawing = null, url = '/MODEL.html', bucket = STORAGE_BUCKET, ...opts } = {}) {
  await prepareTestPage(page, opts);
  if (drawing) await seedDrawing(page, drawing, bucket);
  await page.goto(url);
  // Only MODEL.html has the readout; any other page (LAYOUT, BONEYARD) is
  // left to the spec to wait for in its own way.
  if (/^\/MODEL\.html(\?|$)/.test(url)) {
    await expect(page.locator('#readout')).toContainText(/\S/, { timeout: 10000 });
  }
}

// Pulls out any still-hidden side rail by its edge tab (TOOLS / LEVELS).
async function openRails(page) {
  if (await page.locator('[data-left-rail-tab]').count() === 0) return;
  if (!(await page.locator('[data-model-left]').isVisible())) {
    await page.locator('[data-left-rail-tab]').click();
    await expect(page.locator('[data-model-left]')).toBeVisible();
  }
  if (!(await page.locator('[data-model-right]').isVisible())) {
    await page.locator('[data-right-rail-tab]').click();
    await expect(page.locator('[data-model-right]')).toBeVisible();
  }
}

// The app stamps data-model-ready on <body> once init and the initial
// drawing load finish — a condition wait instead of a fixed settle, so a
// slow machine waits longer and a fast one doesn't wait at all. Use after
// page.reload() too.
// The entry coach scrims the app one second after a FIRST-EVER open over an
// empty sheet. openModel seeds it away for every spec that does not ask for
// it; a spec that reaches MODEL by its own page.goto never passes through
// there, so it needs this before navigating. Deliberately NOT folded into
// waitForModelReady: a helper that dismissed the coach would make
// entry-coach.spec.js's "once, ever" assertions pass whatever the app did.
async function suppressEntryCoach(page) {
  await page.addInitScript(() => {
    try { localStorage.setItem('draft-entry-coach-seen', '1'); } catch (err) { /* private window */ }
  });
}

async function waitForModelReady(page, { rails = true } = {}) {
  await page.waitForFunction(() => document.body.dataset.modelReady === '1');
  // THE PERF-NOTICE CLICK USED TO LIVE HERE, AND REMOVING IT IS THE FIX.
  //
  // It waited up to 2000ms for [data-perf-notice-continue]. While the notice
  // was on by default that click landed in milliseconds; once the notice was
  // parked (Movie, 2 Sep) it never appeared, so every call sat out the full
  // two seconds and swallowed the timeout. That window is longer than
  // Component.ENTRY_COACH_DELAY_MS (1000ms), so on a fresh profile the entry
  // coach scrim went up mid-wait and then intercepted the rail-tab click
  // below -- five specs on CI, none of them ones this branch touched.
  //
  // main was not passing because it was right; it was passing because the
  // notice happened to close the window before the coach opened it. The fix
  // is to delete the race rather than re-tune it: a shorter timeout would
  // restore the luck and fail again on a slower runner.
  //
  // Nothing is lost. perf-notice.spec.js is the only spec that turns the
  // notice on, and it opens raw precisely BECAUSE this helper would dismiss
  // it -- so for every caller here the notice is off and there was nothing to
  // click.
  //
  // THAT IS A DEPENDENCY, SO IT IS WRITTEN DOWN: this helper is correct only
  // while perfNoticeOn defaults FALSE. If that default is ever flipped back,
  // the notice starts covering the build cluster again and this must dismiss
  // it once more -- and the failure will look like a mysterious intercepted
  // click rather than a settings change, which is the twenty minutes this
  // cost tonight. Gilligan's flag, 3 Sep.
  //
  // Both side rails start tucked behind their pull tabs (#242); nearly every
  // spec works the rails, so pull them out unless the test opts out.
  if (rails) await openRails(page);
}

// Top view keeps the camera at the origin, so feet map to pixels linearly.
async function worldToClient(page, x, z) {
  const box = await page.locator('[data-model-canvas]').boundingBox();
  const ppf = box.height / (2 * HALF_HEIGHT_FT);
  return { x: box.x + box.width / 2 + x * ppf, y: box.y + box.height / 2 + z * ppf };
}

// WHERE THE 2D PLAN PUTS A WORLD POINT, asked of the page instead of guessed.
//
// Every spec that presses on MODEL.html's #plan used to rebuild the mapping
// itself: read `scale N px/ft` out of the readout, then add x*scale to the
// middle of the canvas box. The scale half is fine. The middle half is a
// GUESS -- that the view is centred on world 0,0 -- and it is only true for a
// fixture symmetric about the origin. fit() centres on the MIDPOINT OF THE
// DRAWN BOUNDS, so a plan running z from -8.37 to 8 sits at z=-0.185 and every
// press aimed by the guess lands 0.185*scale pixels off: ~7px at the usual
// zoom. Those presses hit anyway for as long as the hit tolerance covered the
// error and the canvas under them was bare -- and stopped the day the
// instrument strip grew 10px and took the band they were landing in.
//
// The page now publishes the camera on the canvas as `data-view` ("cx cz
// scale"), written by paint(). This reads it. There is no arithmetic here
// that MODEL.html does not already own -- which is the point: a second copy
// is how the two drift, and the drift is exactly what cost #401 a shard.
async function planFrame(page) {
  const box = await page.locator('#plan').boundingBox();
  const view = await page.locator('#plan').getAttribute('data-view');
  // No attribute means paint() has not run, not "assume the origin". Say so:
  // the silent fallback is the bug class this helper exists to end.
  if (!view) throw new Error('#plan carries no data-view — has the page painted?');
  const [cx, cz, scale] = view.trim().split(/\s+/).map(Number);
  if (![cx, cz, scale].every(Number.isFinite) || !(scale > 0)) {
    throw new Error(`#plan data-view is not three numbers: ${JSON.stringify(view)}`);
  }
  const at = (x, z) => [box.x + box.width / 2 + (x - cx) * scale,
    box.y + box.height / 2 + (z - cz) * scale];
  return { at, cx, cz, scale, box };
}

// WHERE THE MODEL.dc.html PLAN PUTS A WORLD POINT, asked of the page.
// Companion to planFrame above, which does this for MODEL.html's #plan.
//
// worldToClient is the older, FIXED-camera version of this same question: it
// reads box.height / (2 * HALF_HEIGHT_FT) and places world 0,0 at the middle
// of the canvas. Both halves are true at the page's opening defaults and both
// stop being true the moment a spec pans or zooms -- so a spec that MOVES the
// view cannot use it to ask where anything is, and a spec that wants to know
// whether the view moved has nothing to read at all. This reads the camera the
// page publishes instead.
async function modelFrame(page) {
  const canvas = page.locator('[data-model-canvas]');
  const box = await canvas.boundingBox();
  const view = await canvas.getAttribute('data-view');
  // No attribute is not "assume the origin". It means the PLAN is not what is
  // on screen -- an elevation, a section or 3D -- or that no frame has painted
  // yet. Say which, loudly; the silent fallback is the bug class both this and
  // planFrame exist to end.
  if (!view) {
    throw new Error('[data-model-canvas] carries no data-view '
      + '\u2014 is the PLAN view open, and has the page painted?');
  }
  const [cx, cz, scale] = view.trim().split(/\s+/).map(Number);
  if (![cx, cz, scale].every(Number.isFinite) || !(scale > 0)) {
    throw new Error(`[data-model-canvas] data-view is not three numbers: ${JSON.stringify(view)}`);
  }
  const at = (x, z) => ({ x: box.x + box.width / 2 + (x - cx) * scale,
    y: box.y + box.height / 2 + (z - cz) * scale });
  return { at, cx, cz, scale, box };
}

async function moveTo(page, x, z) {
  const p = await worldToClient(page, x, z);
  await page.mouse.move(p.x, p.y);
}

async function clickWorld(page, x, z) {
  await moveTo(page, x, z);
  const p = await worldToClient(page, x, z);
  // Synthetic pointer events keep the fractional client coordinates the
  // hardware mouse rounds away, so a click on (5, 5) lands on exactly (5, 5).
  await page.evaluate(({ cx, cy }) => {
    // A real canvas press moves focus off the toolbar; without this the
    // focused button would swallow the keyboard shortcuts that follow.
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    const canvas = document.querySelector('[data-model-canvas]');
    // POINTER names, matching the canvas listeners (audit C2). These were
    // already PointerEvent objects carrying MOUSE event names — that mismatch
    // is the one thing which had to change in step with the app, and it is the
    // only thing that did. Coordinates, ordering, the blur above and the 400ms
    // settle below are untouched: this helper's contract is what ~550 specs
    // are written against.
    //
    // pointerId 1 is what Chromium gives a real mouse, so these agree with the
    // genuine pointermove `moveTo` just sent through page.mouse — the canvas
    // sees one pointer, claims it on down, releases it on up.
    const opts = {
      bubbles: true, cancelable: true, view: window,
      clientX: cx, clientY: cy, button: 0, pointerId: 1, isPrimary: true,
    };
    canvas.dispatchEvent(new PointerEvent('pointermove', { ...opts, buttons: 0 }));
    canvas.dispatchEvent(new PointerEvent('pointerdown', { ...opts, buttons: 1 }));
    window.dispatchEvent(new PointerEvent('pointerup', { ...opts, buttons: 0 }));
  }, { cx: p.x, cy: p.y });
  // Two clicks inside 350ms read as a double click (finish chain).
  await page.waitForTimeout(400);
}

// Tool labels stay stable across contexts (e.g. "WALL [W]"); tools are
// matched by word so shortcut suffixes don't matter.
async function selectTool(page, name) {
  if (/^outline$/i.test(name)) {
    // The OUTLINE key left the keypad (#211): the red bone button or the U
    // shortcut arms the trace now. Tests arm it the keyboard way.
    await page.evaluate(() => {
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    });
    await page.keyboard.press('u');
    return;
  }
  // THE TAB THE KEY IS ON, first. The left rail is DRAFTING and BUILD since
  // 29 Sep, so a name that resolves to a build key is inside a pane that may
  // not be up -- and a button inside a hidden pane is not clickable. The id
  // is the name lower-cased for every tool in the roster; anything this table
  // does not know leaves the rail where it is, which is what a caller naming
  // something other than a tool key wants.
  const pane = TOOL_PANE[String(name).toLowerCase()];
  if (pane && !(await page.locator('#left-rail').isHidden())) {
    await showLeftPane(page, pane);
  }
  await page.getByRole('button', { name: new RegExp(`\\b${name}\\b`, 'i') }).first().click();
}

async function activeToolLabels(page) {
  return page.evaluate(() => Array.from(document.querySelectorAll('button'))
    .filter(b => getComputedStyle(b).backgroundColor === 'rgb(29, 31, 32)')
    .map(b => b.textContent.trim()));
}

async function waitForSaved(page) {
  // _markUnsaved stamps data-save-dirty=1 on <body> synchronously with the
  // edit and clears it only when the IndexedDB write lands, so "not dirty"
  // means the drawing on disk is current. Commits that run in a setState
  // callback mark dirty a frame after the input event — two rAFs let those
  // land before the first read, replacing the old fixed 300ms guard.
  await page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.waitForFunction(() => document.body.dataset.saveDirty === '0', undefined, { timeout: 5000 });
  // EITHER PAGE'S STATUS. MODEL.dc.html has a separate [data-model-status]
  // element; MODEL.html carries the status ON its SAVE button
  // ([data-save-status]) since the chrome shell put the file row together. A
  // helper that only knew the first read as "the save never landed" on the
  // second, which is a false report about the page rather than a missing
  // element -- and it costs a five-second timeout to find that out.
  //
  // Not `.or()` on one locator: each page has exactly one of these, so asking
  // which is present first keeps the failure message pointing at the element
  // that should have said SAVED rather than at a union that matched nothing.
  const dc = page.locator('[data-model-status]');
  const status = (await dc.count()) ? dc : page.locator('[data-save-status]');
  await expect(status).toContainText('SAVED', { timeout: 5000 });
}

async function savedDrawing(page) {
  return page.evaluate(async bucket => {
    const file = await window.SharedFileStore.loadSharedFile(bucket);
    return file ? JSON.parse(await file.text()) : null;
  }, STORAGE_BUCKET);
}

function allLines(drawing) {
  return drawing?.lines || [];
}

function allWalls(drawing) {
  return drawing?.walls || [];
}

function near(a, b, tol = 0.4) {
  return Math.abs(a - b) <= tol;
}

function touchesPoint(seg, x, z) {
  return (near(seg.start.x, x) && near(seg.start.z, z))
    || (near(seg.end.x, x) && near(seg.end.z, z));
}

// Reads the overlay canvas back; the only way to assert 2D-fallback drawing.
async function overlayPixels(page, clientX, clientY, radius = 12) {
  return page.evaluate(({ clientX, clientY, radius }) => {
    const canvas = document.querySelector('[data-model-overlay]');
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = Math.round((clientX - rect.left) * scaleX);
    const y = Math.round((clientY - rect.top) * scaleY);
    const size = Math.round(radius * 2 * scaleX);
    const data = canvas.getContext('2d').getImageData(
      Math.max(0, x - size / 2), Math.max(0, y - size / 2), size, size,
    ).data;
    return Array.from(data);
  }, { clientX, clientY, radius });
}

function countColor(pixels, [r, g, b], tol = 26) {
  let count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] === 0) continue;
    if (Math.abs(pixels[i] - r) <= tol && Math.abs(pixels[i + 1] - g) <= tol
      && Math.abs(pixels[i + 2] - b) <= tol) count += 1;
  }
  return count;
}

// The guided tour (board #230) pulls every closed HOUSE outline down to
// FOUNDATION and offers the FOUNDATION DONE popup. Specs that trace a house
// as SETUP climb straight back to MAIN the way a drafter does — one press on
// the popup. Only for house outlines closed on a LEVEL: garage loops and
// boneyard-drawn masters never start the tour.
async function climbTourToMain(page) {
  const popup = page.locator('[data-tour-popup]');
  // Tolerant: a second outline on the shelf, a garage loop, or a boneyard
  // master never fires the tour — no popup within the reveal window means
  // nothing to climb. house-tour.spec.js asserts the firing cases loudly.
  try { await popup.waitFor({ state: 'visible', timeout: 4000 }); }
  catch (e) { return; }
  await popup.click();
  await popup.waitFor({ state: 'hidden' });
  await waitForSaved(page);
}

// THE BUILD ROW IS A MENU (Movie, 6 Sep). Three families sit between the
// turtle and the bone -- BUNGALOW, BILEVEL, DETACHED GARAGE -- and the type
// buttons live one press inside their family, so a spec cannot click a type
// straight off the row any more.
//
// EVERY SPEC GOES THROUGH HERE for the same reason the page derives its lamps
// instead of flagging them: when the menu changes shape again, one function
// moves rather than thirty-five call sites. It also closes an open submenu
// first, so a spec that picks two types in a row does not have to know where
// the menu was left standing.
const BUILD_FAMILY = Object.freeze({
  bungalow: 'bungalow',
  twoStorey: 'bungalow',
  bilevel: 'bilevel',
  modifiedBilevel: 'bilevel',
});

async function pickBuild(page, type, { tap = false } = {}) {
  const family = BUILD_FAMILY[type];
  if (!family) throw new Error(`pickBuild: no build family for "${type}"`);
  const back = page.locator('[data-build-menu-back]');
  if (await back.count()) await back.click();
  await page.locator(`[data-build-menu="${family}"]`).click();
  const entry = page.locator(`[data-select-build="${type}"]`);
  if (tap) await entry.tap();
  else await entry.click();
}

// MODEL.html's HOUSE TYPES MOVED ONTO GRUFF'S DRIVE-THRU SIGN (Movie, 15
// Sep): the foot keeps one press, the BONE (Movie, 16 Sep), and the family
// and entry chips are tiles on the board the sign raises. So a spec that
// wants a chip has to order at the window first.
//
// IDEMPOTENT, and it WAITS for the board rather than sleeping: the sign
// slides, and a click sent mid-rise lands on nothing. Every spec goes
// through here for the reason pickBuild exists — when the menu moves again,
// one function moves.
async function openDriveThru(page) {
  const sign = page.locator('#drivethru');
  if (await sign.getAttribute('data-shut') === null) return;
  await page.locator('#bone').click();
  await expect(sign).not.toHaveAttribute('data-shut', '');
  await expect(page.locator('#build-families button').first()).toBeVisible();
}

// THE OUTLINE PRESS PUTS A CORNER DOWN BEFORE THE DRAFTER DOES.
//
// Movie, 15 Oct: "when they select to DRAW THE OUTLINE (at the drive thru)
// ... select the first point for them on the bullseye (registration point),
// and allow them to proceed from that point". So every trace armed from that
// press begins at the datum, and a spec that walks its house somewhere else
// has to take that corner back first — which is something the page genuinely
// offers (UNDO pops the corner in hand before it touches a saved edit), not a
// back door this file invented to keep old checks green.
//
// It is ONE LINE with a long reason, which is why it lives here: several
// specs trace a rectangle about the origin for the convenience of their own
// arithmetic, and the reason belongs in one place rather than five. What the
// seed itself does is checked in model-outline-starts-on-the-bullseye.spec.js;
// here it is only in the way.
async function dropSeededCorner(page) {
  await page.keyboard.press('Control+z');
  await expect(page.locator('#strip-message')).toContainText('first corner taken back');
}

// ── MODEL.html: the level and the view, now that the two SELECTs are gone ──
//
// §7 deleted the chrome bar, and with it `#level-pick` and `#view-pick`. The
// LEVELS panel in the right rail is the one control left: a `[data-level-row]`
// per level and a `[data-layer]` per layer view inside it, which is what the
// panel and the seats already shared. Every spec that drove the selects comes
// through here instead, so the next time the control moves one function moves
// with it rather than sixty call sites.
//
// THE RAIL IS OPENED FIRST. Shut is shut (Movie, 16 Sep) -- a collapsed rail
// shows nothing at all, so every row a spec wants to press is behind the
// LEVELS / LAYERS tab.
async function openModelRail(page) {
  const rail = page.locator('#right-rail');
  if (await rail.getAttribute('data-collapsed') === null) return;
  await page.locator('#right-tab').click();
  await expect(rail).not.toHaveAttribute('data-collapsed', '');
}

// THE LOT CARD, OPENED THE WAY A DRAFTER OPENS IT (jb, 9 Nov 2026): the SITE
// PLAN key at the end of the BUILD keys. It used to rise on its own on
// arriving at SITE; now nothing raises it but this key (or a double-click on
// a lot already drawn). Pressed through the DOM rather than the pointer, so
// a spec need not first open the left rail on the BUILD tab.
async function openLotCard(page) {
  await page.locator('[data-site-plan-key]').evaluate(key => key.click());
  await expect(page.locator('#lot-pick')).toBeVisible();
}

// THE TEXT LIST WENT (jb, 6 Dec 2026), so every press here is a picture card
// on the rail: a level's first seat (its default view first, the seating
// chart's own order), a half floor's +1.5 / +0.5 tag on the floor card that
// draws it, a stair's own card for the STAIR view.
const seatOf = (page, sel) => page.locator(`#view-rail .seat${sel}`).first();
const foldTag = (page, levelId, viewId = null) => page.locator(
  `#view-rail .seat${viewId ? `[data-seat$=":${viewId}"]` : ''} .seat-fold[data-fold-level="${levelId}"]`).first();

async function pickModelLevel(page, id) {
  await openModelRail(page);
  const seat = seatOf(page, `[data-seat^="${id}:"]`);
  if (await seat.count()) { await seat.click(); return; }
  await foldTag(page, id).click();
}

async function pickModelLayer(page, levelId, viewId) {
  await openModelRail(page);
  if (viewId === 'stair') {
    await seatOf(page, `[data-seat-key^="stair:${levelId}:"]`).click();
    return;
  }
  const seat = seatOf(page, `[data-seat="${levelId}:${viewId}"]`);
  if (await seat.count()) { await seat.click(); return; }
  await foldTag(page, levelId, viewId).click();
}

// WHAT THE PAGE IS LOOKING AT, read off the readout rather than the URL: the
// URL omits both parameters at their defaults, so a URL read would report
// "none" on the level the drafter is actually standing on. The readout prints
// the resolved answer, which is the question every one of these specs asked
// the select.
async function modelLevelId(page) {
  return page.evaluate(() => {
    const m = /(\d+)\/\d+\s+view\s/.exec(document.getElementById('readout').textContent);
    return m ? m[1] : null;
  });
}

async function modelViewId(page) {
  return page.evaluate(() => {
    const m = /\sview\s+(\S+)/.exec(document.getElementById('readout').textContent);
    return m ? m[1] : null;
  });
}

// A SECTION OR AN ELEVATION: its seat on the rail, matched on the label's
// leading id so `E1 · FRONT` answers to `E1`. Sections are seated by
// position, so the label (the cut's name) is what is matched, not the seat
// id; an empty + CUT seat offers nothing.
const cutRow = (page, id) => page.locator('#view-rail .seat:not([data-seat-cut])')
  .filter({ has: page.locator('.seat-label', { hasText: new RegExp(`^${id}(\\s|$)`) }) }).first();

async function pickModelCut(page, id) {
  await openModelRail(page);
  await cutRow(page, id).click();
}

// + CUT is the first empty section seat on the rail (the LEVELS pane's
// + CUT button went with the text list, jb 6 Dec 2026), and the sections the
// drawing holds are the section seats with a cut in them.
const addCutSeat = page => page.locator('#view-rail .seat[data-seat-cut]').first();
const sectionSeats = page => page.locator('#view-rail .seat[data-seat^="S"]:not([data-seat-cut])');

// THE LEVELS THE RAIL OFFERS, in its order: each level with a card of its
// own, and each half floor through the +1.5 / +0.5 tag on the card that
// draws it. `{ id, name }`, the name as the drafter reads it.
async function modelLevelList(page) {
  await openModelRail(page);
  return page.evaluate(() => {
    const ids = [];
    document.querySelectorAll('#view-rail .seat[data-seat]').forEach(seat => {
      const sid = seat.dataset.seat;
      if (/^-?\d+:/.test(sid)) {
        const id = Number(sid.split(':')[0]);
        if (!ids.includes(id)) ids.push(id);
      }
      const half = seat.querySelector('.seat-fold[data-fold-level]');
      if (half && !half.hidden) {
        const id = Number(half.dataset.foldLevel);
        if (!ids.includes(id)) ids.push(id);
      }
    });
    return ids.map(id => {
      const level = (drawing.levels || []).find(l => Number(l.id) === id) || {};
      return { id, name: levelLabel(id, level.name) };
    });
  });
}

async function modelCutOffered(page, id) {
  await openModelRail(page);
  return await cutRow(page, id).count() > 0;
}

// The layer views a level offers a card for, in the rail's order. A level
// with no views of its own (ROOF, SITE: one `:all` seat) offers none, and
// STAIR is offered once per stair the level holds.
async function modelLayerIds(page, levelId) {
  await openModelRail(page);
  return page.evaluate(id => {
    const out = [];
    document.querySelectorAll('#view-rail .seat').forEach(seat => {
      const key = seat.dataset.seatKey || '';
      const sid = seat.dataset.seat || '';
      if (sid.startsWith(`${id}:`) && !sid.endsWith(':all')) out.push(sid.split(':')[1]);
      else if (key.startsWith(`stair:${id}:`) && !out.includes('stair')) out.push('stair');
    });
    return out;
  }, levelId);
}

// ── MODEL.html: arming the WALL tool, now that #draw-wall is gone ─────────
//
// §7b took the top row for the mode corner and the file row, and `#draw-wall`
// went with the chrome bar it lived in. WALL was never that button's alone --
// the tool column and the old button shared ONE register -- so arming it is
// the same act through the key that remains, in the left rail.
//
// THE RAIL IS OPENED FIRST, because shut it is `hidden` and a click on a key
// inside it waits for ever. Specs that used to press a button in the head
// call this instead, so the next move of the control moves one function.
async function openToolRail(page) {
  const rail = page.locator('#left-rail');
  if (!(await rail.isHidden())) return;
  await page.locator('#left-tab').click();
  await expect(rail).toBeVisible();
}

// A TILE THE CATALOGUE HAS NO DESIGN FOR, asked of the page rather than typed.
//
// THREE SPECS HARD-CODED ONE AND ALL THREE ROTTED. They named 1 STOREY, then
// moved to 2 STOREY when 1 STOREY got a premade design -- with a comment
// explaining the move -- and then broke again the day 2 STOREY got one. The
// name is the wrong thing to fix in place: every design that lands claims one
// more of them, so a test that needs "an undesigned tile" has to ASK.
//
// It reads the board's own entry list and the catalogue's own key set, so it
// answers correctly on the day the last design lands too -- by returning null,
// which its callers skip on rather than pressing something that builds.
const undesignedTile = page => page.evaluate(() => {
  const BM = window.DraftBuildMenu;
  const designed = new Set(window.DraftPremadePlans.entryIds());
  for (const family of BM.BUILD_MENU) {
    for (const entry of family.entries || []) {
      // `needsSize` entries are the detached garage's, which answer a
      // different prompt entirely -- they ask HOW BIG before the bone means
      // anything, so they are not "a tile with no design".
      // A SUITE is not a house either: it is started on the boneyard, not
      // built (Movie, 20 Oct). Nor is a STANDALONE SITE PLAN or CLASSIC
      // DRAFTING (6 Nov): their press drops the board and goes to a level,
      // and the bone is not part of it.
      if (!entry.needsSize && !entry.suite && !entry.standalone && !entry.free && !designed.has(entry.id)) {
        return { family: family.id, entry: entry.id, label: entry.label };
      }
    }
  }
  return null;
});

const wallKey = page => page.locator('[data-tool-key="wall"]');

async function wallArmed(page) {
  await openToolRail(page);
  return await wallKey(page).getAttribute('aria-pressed') === 'true';
}

// IDEMPOTENT, unlike the press. Pressing the armed key returns to SELECT --
// the register's rule -- so a helper that always clicked would disarm the
// tool for any caller that was already holding it.
// ── WHICH TAB A KEY IS ON, since the left rail became three (29 Sep) ──────
//
// The seventeen keys used to be one column, so "open the rail" was the whole
// of getting at any of them. DRAW / EDIT is on DRAFTING and BUILD is on its
// own tab now, so a spec that opens the rail and clicks WALL is clicking
// something inside a hidden pane.
//
// A TABLE HERE, mirroring BLOCK_PANE in MODEL.html rather than importing it:
// the page's table is the page's business and this one is the tests' record
// of what they expect it to say. They are meant to agree, and
// model-html-left-tabs.spec.js is what fails when they stop.
const TOOL_PANE = Object.freeze({
  select: 'drafting', extend: 'drafting', copy: 'drafting', trim: 'drafting',
  node: 'drafting', line: 'drafting', shape: 'drafting',
  dimension: 'drafting', annotation: 'drafting', roomtag: 'drafting',
  wall: 'build', fenestration: 'build', floor: 'build', roof: 'build',
  column: 'build', beam: 'build', stair: 'build', fixture: 'build', railing: 'build', deckstair: 'build', windowwell: 'build',
});

const LEFT_TAB = Object.freeze({
  // PROPERTIES has no tab of its own since 25 Oct: it stands under either
  // tool pane, so asking for it opens the rail on whichever is up.
  drafting: '#left-tab', build: '#build-tab', programs: '#programs-tab',
});

// BRINGS A TAB UP WITHOUT TOGGLING IT OFF. Pressing the tab that is already
// showing SHUTS the rail -- that is the page's gesture and it is right -- so
// a helper that clicked unconditionally would close the rail exactly when it
// was already where the caller wanted it.
async function showLeftPane(page, pane) {
  if (pane === 'properties') {
    if (await page.locator('#left-rail').isHidden()) await page.locator('#left-tab').click();
    await expect(page.locator('#left-rail')).toBeVisible();
    return;
  }
  const tab = page.locator(LEFT_TAB[pane] || LEFT_TAB.drafting);
  const open = !(await page.locator('#left-rail').isHidden());
  const up = await tab.getAttribute('aria-selected') === 'true';
  if (open && up) return;
  await tab.click();
  await expect(page.locator('#left-rail')).toBeVisible();
}

async function armFromRail(page, id) {
  await showLeftPane(page, TOOL_PANE[id] || 'drafting');
  const key = page.locator(`[data-tool-key="${id}"]`);
  await key.click();
  await expect(key).toHaveAttribute('aria-pressed', 'true');
}

async function armWall(page) {
  if (await wallArmed(page)) return;
  // THROUGH THE PANE, because WALL is a BUILD key and the rail may be sitting
  // on DRAFTING. Every caller of this helper got that for free rather than
  // each one learning where the key went.
  await showLeftPane(page, 'build');
  await wallKey(page).click();
  await expect(wallKey(page)).toHaveAttribute('aria-pressed', 'true');
}

async function disarmWall(page) {
  if (!(await wallArmed(page))) return;
  await wallKey(page).click();
  await expect(wallKey(page)).toHaveAttribute('aria-pressed', 'false');
}

// THE JOIST CALLOUTS A DECK IS DRAWN WITH (Movie, 16 Oct): what the LAYOUT
// floor sheet paints for a level, read off a saved drawing through the same
// modules the page runs (layout-plan joistCalloutsFor over build-house
// joistBays), loaded in a sandbox so a spec can ask in node. Each answer is
// { axis, label, spanFt, bays: [{ at, from, to, spanFt }] }, one per floor
// body on the level; the beams are the storey under's, as on the sheet.
let draftModules = null;
function deckCallouts(saved, levelId) {
  if (!draftModules) draftModules = require('../proto/harness-env.js').loadDraftModules();
  const LP = draftModules.DraftLayoutPlan;
  const VIEWS = draftModules.DraftLayerViews;
  const floors = VIEWS.floorLevels(Array.isArray(saved?.levels) ? saved.levels : []);
  const at = floors.findIndex(level => Number(level.id) === Number(levelId));
  const under = at < 0 ? null : at === 0 ? { levelId: 1, view: 'foundation' }
    : { levelId: Number(floors[at - 1].id), view: 'floor' };
  return LP.joistCalloutsFor(saved, Number(levelId), under);
}

// THE UNDERLAY CHIP'S MENU (13 Nov): PHOTO, TRACE and HOLOGRAM are lines
// of a right-click menu on the one UNDERLAY chip, not chips of their own.
// `kind` is the line's data-mode name: 'trace' (PHOTO), 'dxf' (TRACE) or
// 'hologram'.
async function underlayPick(page, kind) {
  await page.locator('[data-mode-underlay]').click({ button: 'right' });
  await page.locator(`#underlay-menu [data-mode-${kind}]`).click();
}

// THE ROOF PLAN AT ITS OLD OPENING ZOOM: 6 px/ft round the world origin.
// Until 28 Nov 2026 the ROOF level's fit found nothing to frame and fell to
// that default; it now frames the roofs (audit fix). The roof-editing specs
// were written against the old picture -- clicks a tenth of a foot off an
// edge, ends that sat clear of the open DRAFTING rail -- and they test the
// roof tools, not the zoom, so they put the view back where it was.
async function roofPlanAtOldZoom(page) {
  await page.evaluate(() => { view.cx = 0; view.cz = 0; view.scale = 6; paint(); });
  await expect(page.locator('#plan')).toHaveAttribute('data-view', /^0\.0+ 0\.0+ 6\.0+$/);
}

module.exports = {
  modelLevelList,
  addCutSeat,
  sectionSeats,
  roofPlanAtOldZoom,
  underlayPick,
  deckCallouts,
  undesignedTile,
  HALF_HEIGHT_FT,
  STORAGE_BUCKET,
  openModel,
  openEditor,
  pinStairStandards,
  prepareTestPage,
  seedDrawing,
  openRails,
  openModelRail,
  pickModelLevel,
  openLotCard,
  pickModelLayer,
  modelLevelId,
  modelViewId,
  modelLayerIds,
  pickModelCut,
  modelCutOffered,
  openToolRail,
  showLeftPane,
  armFromRail,
  TOOL_PANE,
  armWall,
  disarmWall,
  wallArmed,
  waitForModelReady,
  suppressEntryCoach,
  worldToClient,
  planFrame,
  modelFrame,
  moveTo,
  clickWorld,
  selectTool,
  pickBuild,
  openDriveThru,
  dropSeededCorner,
  BUILD_FAMILY,
  activeToolLabels,
  waitForSaved,
  climbTourToMain,
  savedDrawing,
  allLines,
  allWalls,
  near,
  touchesPoint,
  overlayPixels,
  countColor,
};
