// MODEL.html's page script, part 17 of 22: boot, the write tier, slivers, notes as text, NEW, an order from PROJECT, the hide-save, the converter's hand-off.
//
// Stage 2 of the split (Movie, 24 Oct: "how can we reduce the MODEL.html
// size in a nice organized way"): the one script the page carried, cut
// at its own section headings and moved here verbatim, in order. The
// parts load one after another as classic scripts and share one scope,
// as they did inside the page; the indent is the page's, kept so every
// line reads as it did there.

  // ── boot ──────────────────────────────────────────────────────────────────
  // ── from a saved file to the drawing on this page ─────────────────────────
  // Parse, check the envelope, normalise the four collections this page owns
  // rules for, and rebuild reference equality at the shared corners. BOOT AND
  // THE CHANGE BROADCAST BOTH COME THROUGH HERE, so a page that adopts another
  // page's write builds exactly the drawing a reload would have built — one
  // definition of what reading a file means, not two that drift.
  //
  // Returns false when the file could not be adopted, having already told the
  // drafter why. The drawing on screen is left alone in that case: a page that
  // blanked itself because somebody else wrote something unreadable would turn
  // one damaged file into two lost drawings.
  const adoptFile = async file => {
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch (err) {
      readoutText.textContent = 'unreadable';
      say('The saved drawing could not be parsed',
        `<p><code>${escapeHtml(err && err.message || err)}</code></p>`);
      return false;
    }

    // The same envelope check MODEL.dc.html runs, from the same module, so this
    // page agrees with the old one about what a valid drawing is rather than
    // inventing a second opinion.
    const check = window.DraftDrawingFormat?.checkEnvelope(parsed)
      || { ok: true, reason: 'unchecked' };
    if (!check.ok) {
      readoutText.textContent = `envelope ${check.reason}`;
      say('That drawing is not one this page can read',
        `<p>checkEnvelope said <code>${escapeHtml(check.reason)}</code>.
            <code>version</code> means it was written by a newer MODEL than this page knows.</p>`);
      return false;
    }

    // VALIDATE THE THREE TYPES NOTHING VALIDATED. Every other item type on a
    // saved drawing goes through drawing-format.js on load; walls, lines and
    // floors were inflated inline in MODEL.dc.html, so this page read them raw
    // -- no view whitelist, no wallType check, no zero-length rejection. The
    // rules now live in the shared module (drawing-format.js) and this is the
    // first caller of them.
    //
    // REJECTED ITEMS ARE NOT DRAWN AND NOT DELETED (RULING-a-rejected-item-is-
    // still-the-drafters, 11 Sep). They used to be dropped, exactly as the old
    // page drops them, and a SAVE then wrote the file back without them: a
    // drafter who opened a drawing and pressed SAVE had asked to draw nothing
    // and lost geometry anyway. Same failure as the 12" foundation, a different
    // field.
    //
    // So each normaliser is handed a `drops` sink and what it refuses is kept
    // RAW, by index, for the serializer to put back untouched. The readout says
    // how many are being carried, so a malformed drawing reads as a fact rather
    // than as a page that quietly lost -- or quietly kept -- geometry.
    const F = window.DraftDrawingFormat;
    // SHELVES ARE OWNERS TOO, and this page did not know it.
    //
    // drawing-format.js is sign-agnostic -- `levelId()` accepts whatever is in
    // the set it is handed -- so what may own a wall is decided HERE. This
    // page built the set from levels alone, while MODEL.dc.html:5486 builds
    // `new Set([...levelIds, ...boneyardShelves.map(s => -s.id)])`.
    //
    // The consequence is the silent loss this format punishes hardest: a wall
    // parked on a shelf at levelId -1 is dropped on load, with no error,
    // because dropping what it cannot own is the reader's whole job. The
    // boneyard order's estimate rests on "parking a wall on a shelf needs no
    // format change at all" -- true, and it needs THIS, which is not a format
    // change either but is a precondition rather than an assumption.
    //
    // A shelf's owner id is -shelfId. boneyardShelves always yields at least
    // SHELF 1 (drawing-format.js:827), so a drawing saved before shelves
    // existed still gets its default shelf and nothing changes for it.
    // EACH SUITE OF A COMPILED PLAN ON A SHELF OF ITS OWN (jb, 24 Dec 2026;
    // hologram-shelves.js): put on here, before the shelves are counted as
    // owners, and taken off again by serializeDrawing. A shelf being stood on
    // is stood on again when a version of the same plan is stepped to.
    const HS = window.DraftHologramShelves;
    const stoodOn = boneyardActive ? HS?.linkOf(holoShelves, activeShelfId())?.path : null;
    const shelved = HS ? HS.expand(parsed) : { parsed, links: null };
    parsed = shelved.parsed;
    holoShelves = shelved.links;
    const stand = stoodOn && holoShelves?.list.find(link => link.path === stoodOn);
    if (stand) parsed.activeBoneyardShelfId = stand.shelfId;
    const shelfIds = window.DraftDrawingFormat
      .boneyardShelves(parsed.boneyardShelves).map(shelf => -shelf.id);
    // THE CEILING PLAN under ROOF, on a file saved before it existed (jb,
    // 29 Nov 2026; drawing-format.js withCeilingLevel).
    if (F.withCeilingLevel) parsed = { ...parsed, levels: F.withCeilingLevel(parsed.levels) };
    const levelIds = new Set((parsed.levels || [])
      .map(level => Number(level.id)).concat(shelfIds));
    const WT = window.DraftWallTypes;
    // THE WALL TYPES THIS FILE MADE (and its holograms' files made), handed
    // to the registry before a wall is read, so a wall of one keeps it.
    WT.adoptDrawing(parsed);
    const madeWallTypes = WT.normalizeUserWallTypes(parsed.wallTypes);
    refusedItems = { walls: [], lines: [], floors: [], dimensions: [],
      beams: [], columns: [], shapes: [], fixtures: [], railings: [] };
    drawing = {
      ...parsed,
      // The drafter's lines and notes on the elevations, by view name. ONLY
      // WHEN THE FILE HAS THEM: a drawing opened and saved untouched must come
      // back key for key, so the list is made on the first mark, not here.
      ...(parsed.elevationMarks !== undefined && F.elevationMarks
        ? { elevationMarks: F.elevationMarks(parsed.elevationMarks) } : {}),
      // Another .draft shown under this one (HOLOGRAM). Same only-when-present
      // rule, so a file that never had one comes back without the key.
      ...(parsed.holograms !== undefined ? { holograms: F.holograms(parsed.holograms) } : {}),
      // A SUITE FILE'S KIND, normalised; dropped when it is not one.
      ...(parsed.suiteKind !== undefined && F.suiteKind(parsed.suiteKind)
        ? { suiteKind: F.suiteKind(parsed.suiteKind) } : { suiteKind: undefined }),
      // WHAT THE SHELF WAS SAVED AS (drawing-format.js SHELF_KINDS), the
      // same way: a suite's kind again, or 'hologram' for the generic one.
      ...(parsed.shelfKind !== undefined && F.shelfKind?.(parsed.shelfKind)
        ? { shelfKind: F.shelfKind(parsed.shelfKind) } : { shelfKind: undefined }),
      // A STANDALONE FILE'S KIND (a site plan and nothing else), the same
      // way: normalised, and absent when it is not one.
      ...(parsed.standalone !== undefined && F.standalone?.(parsed.standalone)
        ? { standalone: F.standalone(parsed.standalone) } : { standalone: undefined }),
      ...(parsed.wallTypes !== undefined
        ? { wallTypes: madeWallTypes.map(WT.userWallTypeRecord) } : {}),
      // EACH FINISH'S THICKNESS AND TEXTURE as this house has them (jb, 27
      // Nov 2026), only when the file has them.
      ...(parsed.finishSettings !== undefined && WT.normalizeFinishSettings
        ? { finishSettings: WT.normalizeFinishSettings(parsed.finishSettings) } : {}),
      walls: F.walls(parsed.walls, levelIds, {
        wallTypes: [...WT.WALL_TYPES, ...(WT.STOCK_WALL_TYPES || []), ...madeWallTypes],
        legacyWallTypes: WT.LEGACY_WALL_TYPES,
        // THE FINISH VOCABULARY, for the same reason the layer set is passed
        // to F.lines below and with the same trap. This page does not PAINT
        // exterior finishes -- they are the Real Estate Layout's business --
        // so leaving this off would read perfectly here and still be a bug:
        // the normaliser drops a finish it cannot recognise, the Write Tier
        // re-emits what it loaded, and a drafter who opened their drawing in
        // the Model Space and saved would find the stone stripped off every
        // wall of it with nothing anywhere saying so.
        finishIds: WT.EXTERIOR_FINISHES.map(finish => finish.id),
        legacyFinishes: WT.LEGACY_FINISH_IDS,
        finishAnchors: WT.FINISH_ANCHORS,
        defaultWallTopFt: 8,
        drops: refusedItems.walls,
      }),
      // THE KNOWN LAYERS, or the normaliser flattens them. format.lines folds
      // any layer outside this set to 'draft' (or E-POWER); passing {} here
      // read fine — a flattened layer still paints — but the Write Tier
      // re-emits what it loaded, so a save through this page would have
      // quietly moved every A-DOOR and A-GLAZ line to draft. The set is
      // derived from the same table MODEL.dc.html derives its own from.
      lines: F.lines(parsed.lines, levelIds, {
        knownLayerIds: new Set(window.DraftLayerStandards.DEFAULT_LAYER_STANDARDS
          .flatMap(group => group.layers).map(layer => layer.id)),
        drops: refusedItems.lines,
      }),
      floors: F.floors(parsed.floors, levelIds, {
        // 0.75 WAS THIS PAGE'S OWN NUMBER and nothing else in the app agreed
        // with it: MODEL.dc.html's floor is 12 5/8" (1.052 ft), the joist plus
        // its sheathing. The fallback is only reached by a floor with no
        // stored thickness -- which the old page never writes -- so the two
        // pages would have drawn one hand-edited drawing at two different
        // thicknesses, in section, where it shows. level-assembly.js derives
        // it from the assembly now and both pages read it there.
        defaultFloorThickness: window.DraftLevelAssembly.DEFAULT_FLOOR_THICKNESS_IN / 12,
        drops: refusedItems.floors,
      }),
      // Dimensions already had a rule; this page just never called it. Running
      // it is what lets the view filter above trust that every dimension in
      // the array carries a real view.
      dimensions: F.dimensions(parsed.dimensions, levelIds, { drops: refusedItems.dimensions }),
      // Normalised here rather than at the paint site so the null survives to
      // exactly one place that resolves it. `drawing` is built by spreading
      // `parsed`, so without this line the raw key would still be present and
      // the paint site would read it -- indistinguishable for a valid number,
      // wrong for a quoted one, since the format does not coerce.
      autoDimFirstOffsetFt: F.autoDimFirstOffsetFt(parsed.autoDimFirstOffsetFt),
      // TIER 3J. These four were carried through on `...parsed` while nothing
      // on this page acted on them -- the rule above, followed correctly. The
      // small tools cross that line, so they are asked the format's own
      // questions now: an id that is not an integer, a beam with no length, a
      // level the drawing does not have, a shape with no points, and -- the
      // one a deleted wall leaves behind -- a fixture hanging on no wall.
      beams: F.beams(parsed.beams, levelIds, { drops: refusedItems.beams }),
      columns: F.columns(parsed.columns, levelIds, { drops: refusedItems.columns }),
      // NO SUPER NODES (Movie, 26 Oct: SUPERNODE removed). An old file's are
      // read past, and undefined is what JSON leaves out, so the next save
      // drops them.
      superNodes: undefined,
      shapes: F.shapes(parsed.shapes, levelIds, { drops: refusedItems.shapes }),
      fixtures: F.fixtures(parsed.fixtures, levelIds, { drops: refusedItems.fixtures }),
      // RAILINGS (jb, 30 Nov 2026), only when the file has them, so a drawing
      // opened and saved untouched comes back key for key (model/25).
      ...(parsed.railings !== undefined && F.railings
        ? { railings: F.railings(parsed.railings, levelIds, { drops: refusedItems.railings }) } : {}),
      // DECK STAIRS (jb, 30 Nov 2026), only when the file has them, so a
      // drawing opened and saved untouched comes back key for key (model/26).
      ...(parsed.deckStairs !== undefined && F.deckStairs
        ? { deckStairs: F.deckStairs(parsed.deckStairs, levelIds) } : {}),
      // WINDOW WELLS (jb, 2 Dec 2026), the same way (model/28).
      ...(parsed.windowWells !== undefined && F.windowWells
        ? { windowWells: F.windowWells(parsed.windowWells, levelIds) } : {}),
      // ROOF VENTS (jb, 12 Dec 2026), the same way (model/34).
      ...(parsed.roofVents !== undefined && F.roofVents
        ? { roofVents: F.roofVents(parsed.roofVents, levelIds) } : {}),
      // SIGNS (jb, 17 Dec 2026), the same way (model/36).
      ...(parsed.signs !== undefined && F.signs
        ? { signs: F.signs(parsed.signs, levelIds) } : {}),
      // ELEVATORS (jb, 17 Dec 2026), the same way (model/37).
      ...(parsed.elevators !== undefined && F.elevators
        ? { elevators: F.elevators(parsed.elevators, levelIds) } : {}),
    };
    if (WT.adoptFinishSettings) WT.adoptFinishSettings(drawing);
    adoptNotes();
    turtleOnDrawingChanged();
    trimSlivers({ walls: true });
    dropLotRoofs();
    // A BASEMENT FLIGHT NARROWED THE OLD WAY (before 23 Nov 2026) is read
    // as upper flights widened instead, the plan unchanged.
    migrateStairExtWall();
    // AND EVERY FLIGHT ABOVE WIDENED FOR THE SHAPE IT HAS NOW (jb, 29 Nov 2026).
    stairRewidenAllOnOpen();
    // THE HALF INCH OFF A CROSSING WALL, on every drawing opened (Movie, 23
    // Oct: "update all the stuff"): a piece or run that ran into a wall
    // stands its half inch off it (settleFixtureGaps).
    settleFixtureGaps();
    // EVERY TOILET'S BOX TO 36" where there is room (jb, 5 Dec 2026: "you
    // can grow them to 36"").
    growToiletBoxes();
    // HAND DIMENSIONS TAKE HOLD OF THE CORNERS THEY STAND OFF (Movie, 9 Nov),
    // on every drawing opened -- the ones drawn before a dimension could
    // hold a line's or a lot's corner follow and delete with it from now on.
    if (typeof relinkDimLinks === 'function') relinkDimLinks();
    // Recorded against the RAW file: the normaliser is the only thing that knows
    // a substitution happened, and it does not say so — the two types differ and
    // nothing else marks it.
    substitutedWallTypes = new Map();
    (Array.isArray(parsed.walls) ? parsed.walls : []).forEach(raw => {
      if (!raw || typeof raw.wallType !== 'string') return;
      const kept = drawing.walls.find(wall => wall.id === raw.id);
      if (kept && kept.wallType !== raw.wallType) {
        substitutedWallTypes.set(kept.id, { original: raw.wallType, painted: kept.wallType });
      }
    });

    // ONE SOURCE, NOT TWO. This used to be a length difference between the raw
    // arrays and the normalised ones. It agreed with the sink by construction,
    // which is the problem: two ways to count the same thing drift, and the one
    // that drifts is the one nothing reads back.
    dropped = REFUSED_KEYS.reduce((total, key) => total + refusedItems[key].length, 0);

    // REBUILD REFERENCE EQUALITY AT SHARED CORNERS. Everything above restores
    // VALUES: JSON has no way to say "these two walls end at the same point",
    // only "these two walls end at points that happen to be equal". So a
    // drawing read back off disk holds a separate object at every corner --
    // and geometryJoins() keys on OBJECT IDENTITY, so without this pass it
    // finds nothing and every corner stays a butt joint. Silently: no error,
    // no warning, just capped ends on a house that should be mitred.
    //
    // MODEL.dc.html does the same thing on its own load path and describes it
    // the same way: "restores reference equality at shared corners instead of
    // merely restoring values."
    //
    // The key is the pool's, not this page's: (levelId, viewId, body). The
    // view is folded to two values because a wall on the e-power or floor set
    // is the same physical wall as the one on plan and shares its corner. The
    // BODY IS PASSED THROUGH UNTOUCHED -- collapsing it is what would let a
    // garage, or a shed, splice onto a house corner, and the normaliser is
    // already the place that decides what a body may be.
    const G = window.DraftGeometry2D;
    vertexPool = [];
    // mergeVertex copies coordinates and pool identity, NOTHING ELSE — and a
    // stored point may carry more: srcId/offX/offZ, the link that lets a wall
    // corner ride its BONEYARD master point (drawing-format.js stores them on
    // purpose). A viewer could shrug that off; a page that SAVES cannot,
    // because the pooled object is what gets re-emitted, and a save that
    // drops srcId silently unhooks every BUILD HOUSE wall from its bone.
    // First point into a pooled corner wins, matching the identity the old
    // page saved: one shared object per corner has one link.
    const pooled = (pt, wall, view, body) => {
      const v = G.mergeVertex(vertexPool, pt, wall.levelId, view, body);
      if (pt.srcId && !v.srcId) {
        v.srcId = pt.srcId;
        v.offX = pt.offX;
        v.offZ = pt.offZ;
      }
      return v;
    };
    drawing.walls.forEach(wall => {
      const view = wall.view === 'foundation' ? 'foundation' : 'plan';
      const body = wall.body || 'house';
      wall.start = pooled(wall.start, wall, view, body);
      wall.end = pooled(wall.end, wall, view, body);
    });
    // A ROOM SHAPE'S CORNERS GO INTO THE SAME POOL (Movie, 23 Oct): a corner
    // saved at a wall's node comes back as that node, linked, and a wall
    // later drawn to a free corner takes it up. The pool merges exact
    // places only, so a corner a hair off a node stays its own.
    (drawing.roomTags || []).forEach(tag => {
      if (!Array.isArray(tag.points) || tag.points.length < 3) return;
      tag.points = tag.points.map(p => {
        const v = G.mergeVertex(vertexPool, p, tag.levelId, 'plan', 'house');
        if (p.link && !v.link) v.link = { ...p.link };
        // Joined to the very end it is linked to, it stands off nothing.
        if (v.link && linkWall(v)?.[v.link.end] === v) ownCornerLink(v);
        return v;
      });
    });

    // THE HISTORY GOES WITH THE DRAWING IT POINTS INTO. Undo entries hold
    // references to wall and corner OBJECTS, and every one of them has just
    // been replaced. Kept, an undo would splice a wall from the previous
    // drawing back into this one, or move a corner nothing is joined to.
    undoStack.length = 0;
    // AND THE VERSIONS GO WITH IT (Movie, 20 Oct: "do it per session"): a
    // new drawing starts a new history. A jump adopts too, muted, and keeps.
    historyReset();
    setSelection([]);
    drawStart = null;

    // EVERY TOOL SURFACE READS THE OPENED DRAWING (syncToolSurfaces).
    syncToolSurfaces();
    // A SUITE OPENS ON THE BONEYARD, where it is drawn (Movie, 20 Oct).
    if (drawing.suiteKind || drawing.shelfKind) boneyardActive = true;
    // A DETAILS LIBRARY OPENS IN ITS DETAIL (jb, 19 Nov 2026), never on a
    // level: its shelves are its details (model/21-details-library.js).
    if (drawing.standalone === 'details') boneyardActive = true;
    // AND ON ITS DETAILS BOARD (jb's plan, step 3): a library opened is a
    // library to find a detail in. Any other file puts the board away.
    if (typeof settleDetailsBoardOnOpen === 'function') settleDetailsBoardOnOpen();
    // A GARAGE OPENED WITHOUT ITS GARAGE TAG gets one (jb, 9 Dec 2026,
    // model/08 settleGarageTags): written on the next save, not marked
    // unsaved, since opening a file is not an edit.
    if (typeof settleGarageTags === 'function') settleGarageTags();
    // AND A LEVEL WHOSE LAYOUT SCALE CHANGED FOLLOWS THE SHEET (jb, 13 Dec
    // 2026; model/03 settleDimScalesOnOpen), the same unsaved-free way.
    if (typeof settleDimScalesOnOpen === 'function') settleDimScalesOnOpen();
    if (holoShelves) HS.settle(serializeWhole({ trim: false }), holoShelves);
    // AND A SITE-PLAN-ONLY FILE OPENS ON SITE PLAN (jb, 11 Nov), whatever
    // `?level=` the house file he came from left in the URL. Here, before
    // the fit and the first paint that every door runs next, so the frame
    // is the site's and not MAIN FL's empty sheet (settleSiteOnlyUrl,
    // model/04).
    settleSiteOnlyUrl();
    return true;
  };


  let projectOrder = null;
  // Set by boot from ?trace=handoff, acted on once the drawing is up.
  let wantsHandoffAtBoot = false;
  const boot = async () => {
    resize();
    // ── ANOTHER PAGE CAN ASK FOR A BLANK ONE, AND THE ASK IS SPENT FIRST ──
    //
    // Movie, 28 Sep, on the EXT. FINISH page: *"when i press NEW can you take
    // me back to MODEL page from the EXT FINISH page and open a new blank
    // plan"*. That page clads a drawing it does not own and has none of its
    // own to blank, so NEW there is this page's NEW reached by a link.
    //
    // SPENT BEFORE THE FIRST `await`, not beside the branch that reads it.
    // Beside the branch it is spent after the store read, and everything in
    // that window -- a refresh, a slow IndexedDB, the read failing and
    // returning early -- leaves the flag in the bar to blank the drafter's
    // work a second time. tests/ext-finish-new.spec.js caught it as a URL
    // still carrying `new=1` after the page had landed.
    const wantsBlank = new URLSearchParams(location.search).get('new') === '1';
    // NEW FROM THE PROJECT PAGE COMES BACK TO IT (Movie, 7 Oct): "allow the
    // NEW button to function in the PROJECT area (clear the MODEL area - and
    // bring up the selection screen, and then they can proceed to change the
    // PROJECT info prior to hitting the BONE". So it is this page's own NEW --
    // the same save-a-copy question over the house on screen, the same blank
    // -- and then back to PROJECT instead of the drive-thru.
    // AND FROM LAYOUT THE SAME WAY (Movie, 11 Oct: NEW there asks SAVE
    // CURRENT or DISCARD, then opens a blank file "but stay in layout area").
    // LAYOUT asks its own question, so `asked=1` means it is not asked again.
    const thenPage = new URLSearchParams(location.search).get('then');
    // AND FROM SPECS (jb, 13 Dec 2026: "make the SAVE AS (and other buttons
    // up there) work on the SPECIFICATIONS page too"), asked there likewise.
    // AND FROM THE WIREFRAME (jb, 18 Dec 2026), the same way.
    const newForProject = wantsBlank
      && (thenPage === 'project' || thenPage === 'layout' || thenPage === 'specs' || thenPage === 'boneyard');
    const alreadyAsked = newForProject
      && new URLSearchParams(location.search).get('asked') === '1';
    // KEEP THE NUMBERS, when PROJECT's NEW was answered KEEP (option C).
    const keepProjectNumbers = newForProject
      && new URLSearchParams(location.search).get('keep') === '1';
    const backToProject = () => {
      window.location.href = thenPage === 'layout' ? './LAYOUT.html'
        : thenPage === 'specs' ? './SPECS.html'
          : thenPage === 'boneyard' ? './BONEYARD.html' : './PROJECT.html';
    };
    if (wantsBlank) {
      const spent = new URL(location.href);
      spent.searchParams.delete('new');
      spent.searchParams.delete('then');
      spent.searchParams.delete('keep');
      spent.searchParams.delete('asked');
      history.replaceState(null, '', spent.pathname + spent.search + spent.hash);
    }
    // ── BACK FROM THE BONEYARD'S GROW, AND THAT ASK IS SPENT FIRST TOO ──
    // Same reasoning as `new=1` above: a refresh must not play it twice.
    // Taken out of `params` as well as the bar, since syncUrl writes the bar
    // FROM `params` and would otherwise put it straight back.
    // ── AND AN ORDER FROM THE PROJECT PAGE, spent the same way ──
    if (params.get('order')) {
      projectOrder = { entryId: params.get('order'), round: params.get('round') };
      params.delete('order');
      params.delete('round');
      syncUrl();
    }
    // ── A DXF HANDED OVER BY THE CONVERTER (DXF/), spent the same way ──
    if (params.get('trace') === 'handoff') {
      wantsHandoffAtBoot = true;
      params.delete('trace');
      syncUrl();
    }
    const wantsReveal = params.get('reveal') === '1';
    if (wantsReveal) {
      params.delete('reveal');
      // BACK FROM A BONE, LEVELS / LAYERS IS UP (Movie, 10 Oct: "so they can
      // see it draw onto the PREVIEWS when they press the BONE") -- even for
      // a drafter who shut it before pressing, and even with BONE REVEAL off.
      params.set('right', '1');
      syncUrl();
    }
    let file = null;
    try {
      // loadSharedFileAt, not loadSharedFile: the file AND the revision it was
      // read at, in one transaction, so the rev handed to a later save really
      // describes the drawing on screen and not some neighbouring moment.
      const at = await window.SharedFileStore.loadSharedFileAt(BUCKET);
      file = at.file;
      storeRev = at.rev;
    } catch (err) {
      readoutText.textContent = 'store unavailable';
      say('The drawing store could not be opened',
        `<p>IndexedDB refused to open: <code>${escapeHtml(err && err.message || err)}</code></p>
         <p>Private-browsing windows and blocked site data both do this.</p>`);
      return;
    }
    // ── NOTHING STORED IS A BLANK SHEET, NOT A MESSAGE ───────────────────
    //
    // Movie, 20 Sep, on being shown this screen: "on this page take this part
    // off - just show a NEW / BLANK page instead". It read "Draw something in
    // MODEL.dc.html on this same origin and save it, then reload this page",
    // which was honest while this page could only READ what the old one made.
    // It writes now, and the same message sends a first-time drafter to a
    // page he is not meant to use -- and on the same day the front door
    // started pointing here, so he would meet it before anything else.
    //
    // THE SAME BLANK THE NEW BUTTON GIVES, through the same function, because
    // "what an empty drawing is" is one answer. adoptAndShow marks it UNSAVED
    // on arrival, which is true: the store has never seen it.
    // ── AND THE BLANK THE ASK ABOVE IS FOR ──────────────────────────────
    //
    // THE SAME BRANCH AS "NOTHING STORED", deliberately: the comment below
    // already says why the blank comes through one function, and a second
    // path to it here would be a second answer to the same question.
    //
    // AFTER THE STORE READ, so `storeRev` is real -- a drafter who presses
    // SAVE on this blank is writing over what is there, and that write needs
    // the revision it is replacing, not nothing.
    //
    // NO GUARD, AND THAT IS NOT AN OVERSIGHT. `newDrawing` asks guardUnsaved
    // first, which is right when a drawing is on the screen with edits in it.
    // Nothing is on the screen yet here -- boot has not adopted anything --
    // so there is nothing to lose and nothing to ask about.
    if (wantsBlank && !newForProject) {
      if (await adoptAndShow(blankDrawingFile())) {
        recordFresh('new');
        await claimAndKeepLease();
      }
      return;
    }
    if (!file) {
      if (newForProject) {
        if (await adoptAndShow(blankDrawingFile()) && await askForLease()) await save();
        backToProject();
        return;
      }
      // A FIRST VISIT IS STILL A DRAWING TO EDIT. Without the lease SAVE
      // stays dead on a brand-new page with nothing stored, so the very first
      // house a drafter draws could not be kept.
      if (await adoptAndShow(blankDrawingFile())) {
        recordFresh('first-open');
        await claimAndKeepLease();
      }
      return;
    }

    if (!(await adoptFile(file))) return;
    // The drawing is on the page: first epoch, as MODEL.dc.html bumps at the
    // end of its load (:6366).
    bumpModelEpoch();
    fit();
    paint();
    // THE ROOM TAG'S AREA LINE is lettered in Barlow Condensed 500, a weight
    // nothing else on the page asks for, so the browser only fetches it when
    // the first tag paints and that first paint falls back to another font
    // (seen with the GARAGE tag, jb 9 Dec 2026). Load it and paint again.
    if (document.fonts?.load && !document.fonts.check("500 10px 'Barlow Condensed'")) {
      document.fonts.load("500 10px 'Barlow Condensed'").then(() => paint()).catch(() => {});
    }
    // And a note or tag lettered in DIMS, where no dimension has fetched it.
    if (document.fonts?.load && !document.fonts.check("400 10px 'Barlow'")) {
      document.fonts.load("400 10px 'Barlow'").then(() => paint()).catch(() => {});
    }
    // The shell comes up with the drawing, for the same reason the switchers
    // do: a tab that opens an empty panel is furniture.
    syncShell();
    syncBuildBar();
    // The switchers can only be built once the drawing is on the page: their
    // options ARE its levels. Before this the bar stays hidden, like #save.
    buildChrome();
    // CLEAN ON ARRIVAL, and stamped rather than assumed: without this the
    // attribute is absent, and absent is not '0' to anything reading it.
    document.body.dataset.saveDirty = '0';
    // THE HOUSE IS ON SCREEN, so NEW asks about it exactly as the button here
    // does. CANCEL keeps it and goes back too: the drafter asked from PROJECT.
    // THE LEASE FIRST: the blank is saved over the house, and a page that
    // does not hold the lease is refused at the store.
    if (newForProject) {
      await askForLease();
      newDrawing({ then: backToProject, onCancel: backToProject, ask: !alreadyAsked,
        keep: keepProjectNumbers ? projectNumbersOf(drawing) : null });
      return;
    }
    // Deliberately NOT awaited: the drawing is correct without its tracing
    // images and should be on screen before they arrive. Each one repaints
    // itself as it lands.
    loadUnderlayImages();
    // THE SECOND HALF OF THE SHOW: the bones grew in the BONEYARD, and now
    // the house climbs out of the ground on E1.
    if (wantsReveal) startBoneReveal();
    // CLAIMED ONCE THERE IS SOMETHING TO EDIT. A page that failed to load a
    // drawing has nothing to protect and should not hold the lease shut against
    // a page that does.
    await claimAndKeepLease();
  };

  // ── the Write Tier ──────────────────────────────────────────────────────────────────
  // This page has no serializer of its own, ON PURPOSE. `drawing` was built by
  // spreading the parsed save, so every persisted key — all 65 literal ones
  // plus conditional layout/specs passthrough — is still sitting on it,
  // untouched, in the shape MODEL.dc.html wrote. The four collections this
  // page normalises on load are re-emitted through the SAME shared rules the
  // old page saves through, and pooled wall corners go back to stored points
  // through the same pointForStorage that wrote them. Nothing here decides
  // what a drawing looks like; drawing-format.js already did.
  //
  // What a save through this page is, precisely: load → normalise → store.
  // The deep-compare proof in tests/write-tier.spec.js holds the result
  // against a straight legacy save of the same drawing, key for key.
  // ── unsaved edits ─────────────────────────────────────────────────────────
  // MODEL.dc.html AUTOSAVES: _markUnsaved (MODEL.dc.html:6199) writes on every
  // edit, so its UNSAVED is only ever briefly true. THIS PAGE SAVES ON A
  // PRESS, deliberately — the Write Tier note below says why, and the stale
  // check in save() is the other half of it: two pages writing the same file
  // on every drag would spend the day refusing each other. A manual save is
  // only honest if the drafter can see there is something unsaved, so the
  // button carries three true words: SAVE before anything is touched, UNSAVED
  // the instant a corner moves, SAVED once it is written.
  //
  // THE BODY ATTRIBUTE IS LIFTED FROM MODEL.dc.html:6206 and is there for the
  // same stated reason: it flips SYNCHRONOUSLY with the edit, where the
  // button's text lands a frame later. A test that watched the text would be
  // racing the edit it is checking.
  let dirty = false;
  const markDirty = () => {
    if (!drawing) return;
    // EVERY EDIT, ahead of the dirty guard. That guard returns early once the
    // page is already unsaved, which is right for the button and wrong for
    // the epoch: MODEL.dc.html's _markUnsaved has no such short-circuit, so
    // its rail epoch moves on every edit. Bumping below the guard would
    // freeze the six thumbnails on the FIRST change after a save and leave
    // them stale for every change after it -- a wall drawn, no seat updated.
    bumpModelEpoch();
    // AUTO deck-post footings follow the deck (model/08 queueAutoFootings).
    if (typeof queueAutoFootings === 'function') queueAutoFootings();
    // AND EVERY GARAGE CARRIES ITS GARAGE TAG (model/08 queueGarageTags).
    if (typeof queueGarageTags === 'function') queueGarageTags();
    // AND THE HISTORY TAB HEARS EVERY EDIT (Movie, 20 Oct), ahead of the
    // guard for the epoch's reason: the first edit after a save is not the
    // only one worth a version.
    historyNoteEdit();
    if (dirty) return;
    dirty = true;
    document.body.dataset.saveDirty = '1';
    saveButton.textContent = 'UNSAVED';
    saveButton.classList.add('dirty');
  };
  const markSaved = () => {
    dirty = false;
    document.body.dataset.saveDirty = '0';
    saveButton.textContent = 'SAVED';
    saveButton.classList.remove('dirty');
  };

  // PUT THE REFUSED ITEMS BACK WHERE THEY CAME FROM. Original index, so a load
  // followed by an untouched SAVE reproduces the file's own order rather than a
  // resemblance of it — the round trip is asserted deep-equal, and an item that
  // comes back in a different slot fails that as surely as one that vanishes.
  //
  // The index clamps. After the drafter adds or deletes, the recorded slot can
  // be past the end of a shorter array, and there is no honest answer to
  // "where does it go now" — it lands as near its old position as the array
  // allows. Stated because it is a choice, not an invariant.
  //
  // Applied to all four collections unconditionally, empty list or not. A
  // `if (refused.length)` around the call site would be dead code on every
  // clean drawing, which is to say untested on every clean drawing.
  const withRefused = (key, items) => {
    const refused = refusedItems[key] || [];
    if (!refused.length) return items;
    const out = items.slice();
    [...refused].sort((a, b) => a.index - b.index)
      .forEach(({ index, item }) => out.splice(Math.min(index, out.length), 0, item));
    return out;
  };

  // ── SLIVERS ARE TRIMMED OFF (Movie, 18 Oct) ───────────────────────────
  //
  // "if there is a peice of roof or wall or floor with less that 1/64"
  // thickness can you autoamatically TRIM it off ... i think this might solve
  // some of our roof problems" -- and, told his worst sliver measured about
  // 1/60", "ok lets go 1/16" on your advice". The roof painter already reads
  // past anything under a sixteenth (geometry-2d cleanRoofRing); this takes
  // it out of the drawing itself, so every reader -- sections, elevations,
  // plans, the file -- sees the same clean ring:
  //   a roof, floor, shape or outline loses a point that sits within 1/16"
  //   of the next, or that the ring doubles back through (a spike);
  //   a wall shorter than 1/16" goes, with the doors and windows on it.
  // On open, and on every save. Walls only on open: a wall being dragged
  // through zero length is not a sliver yet.
  // A ROOF BUILT FROM THE LOT goes on open: boneOf once took the SITE lot for
  // a storey, and a file saved then carries lot-sized roofs on SITE.
  function dropLotRoofs() {
    const lots = new Set((drawing.outlines || [])
      .filter(o => o.site === true).map(o => String(o.id)));
    const before = (drawing.roofs || []).length;
    drawing.roofs = (drawing.roofs || [])
      .filter(r => !lots.has(String(r.sourceShapeId || '')));
    return before - drawing.roofs.length;
  }
  const SLIVER_FT = 1 / 192;
  function trimSlivers({ walls: doWalls = false } = {}) {
    const G = window.DraftGeometry2D;
    if (!drawing || !G?.cleanRoofRing) return 0;
    let trimmed = 0;
    // A CORNER EXACTLY ON ITS NEIGHBOUR IS MEANT, A HAIR OFF IT IS NOT. A
    // jog whose front overhang lands it on the main eave puts its two eave
    // corners on one spot to the last decimal -- worked out from the
    // overhangs, over walls still six feet apart, and meant to come back out
    // when the overhang does -- so a roof carrying one is left whole (the
    // painter already reads past it). A slid edge leaves a near miss, his
    // 1/60" strip, and that is the sliver.
    (drawing.roofs || []).forEach(roof => {
      const pts = roof.points || [];
      // A STEP BETWEEN TWO GABLES IS A GABLE (jb, 13 Nov 2026; geometry-2d
      // gableJogKinds): healed here, on open and on save, because this page
      // carries the roof records raw and a file saved with a one-foot eave
      // between its gable pieces would raise a plane off it everywhere else.
      if (G.gableJogKinds && Array.isArray(roof.edges) && roof.edges.length === pts.length) {
        const kinds = G.gableJogKinds(pts, roof.edges);
        if (kinds.some((k, i) => k !== roof.edges[i])) { roof.edges = kinds; trimmed += 1; }
      }
      const landed = pts.some((p, i) => {
        const q = pts[(i + 1) % pts.length];
        return Math.hypot(q.x - p.x, q.z - p.z) < 1e-6;
      });
      if (landed) return;
      const clean = G.cleanRoofRing(roof);
      if (!clean) return;
      roof.points = clean.points;
      roof.edges = clean.edges;
      roof.edgeOverhang = clean.edgeOverhang;
      delete roof.footprint;
      trimmed += 1;
    });
    // THE SMALL GABLE'S TAIL OUT OF THE HIP (jb, 15 Nov 2026; geometry-2d
    // refreshJogCuts): a file cut before the rule gets it, and a valley
    // dragged since takes the cut with it.
    // ONE SMALL PIECE TO A BIG ONE (jb, 26 Nov 2026): a file saved after a
    // pasted copy kept its `jogOf` has two, and the big roof took both tails
    // out of itself and showed no planes. The first stays its partner; a
    // later one is a roof of its own.
    const paired = new Set();
    (drawing.roofs || []).forEach(roof => {
      if (roof?.jogOf == null) return;
      const key = String(roof.jogOf);
      if (paired.has(key)) { delete roof.jogOf; trimmed += 1; } else paired.add(key);
    });
    if (G.refreshJogCuts) trimmed += G.refreshJogCuts(drawing.roofs || []);
    ['floors', 'shapes', 'outlines'].forEach(key => (drawing[key] || []).forEach(item => {
      if (!Array.isArray(item?.points) || item.points.length < 4) return;
      // A LOOP WITH ARCS KEEPS EVERY CORNER (jb, 11 Nov): a circle's four
      // quadrant points carry their bends, and a tidy that saw them as
      // corners to fold would straighten it.
      if (G.loopHasArcs?.(item.points)) return;
      const clean = G.cleanRoofRing({ points: item.points });
      if (!clean) return;
      item.points = clean.points;
      trimmed += 1;
    }));
    if (doWalls && Array.isArray(drawing.walls)) {
      const gone = drawing.walls.filter(w => w.start && w.end
        && Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z) < SLIVER_FT);
      if (gone.length) {
        const ids = new Set(gone.map(w => String(w.id)));
        drawing.walls = drawing.walls.filter(w => !gone.includes(w));
        if (Array.isArray(drawing.fenestrations)) {
          drawing.fenestrations = drawing.fenestrations.filter(o => !ids.has(String(o.wallId)));
        }
        trimmed += gone.length;
      }
    }
    return trimmed;
  }
  // THE FILE, without the shelves its suites were put on when it was opened,
  // and with what was changed on them in every copy (hologram-shelves.js).
  const serializeDrawing = opts => {
    const whole = serializeWhole(opts);
    return holoShelves ? window.DraftHologramShelves.collapse(whole, holoShelves) : whole;
  };
  // The plan on screen takes the shelves' changes at a SAVE. Not an UNDO step
  // of its own: UNDO takes back the change on the shelf, and the next SAVE
  // follows it. Returns what each shelf did (hologram-shelves.js update).
  const applyHoloShelves = () => {
    if (!holoShelves || !drawing) return [];
    const got = window.DraftHologramShelves.apply(serializeWhole(), holoShelves);
    (drawing.holograms || []).forEach((holo, i) => {
      if (got.holograms[i] && got.holograms[i].source !== holo.source) holo.source = got.holograms[i].source;
    });
    if (got.any) paint();
    return got.done;
  };
  const serializeWhole = ({ trim = true } = {}) => {
    // THE HISTORY TAB ASKS WITHOUT THE TRIM: a version is the drawing as it
    // stands, and a snapshot that tidied the sheet would be an edit.
    if (trim) trimSlivers();
    const point = p => window.DraftDrawingFormat.pointForStorage(p);
    // `board` IS DROPPED ON THE WAY OUT. Files written while TOY MODE existed
    // (before 9 Nov 2026) carry it; the page no longer reads it, and a key the
    // page does not act on is not one it writes. Destructured out of the
    // spread rather than overwritten with `undefined`, so the key is genuinely
    // absent from the OBJECT and not merely absent from its JSON.
    // THE CEILING PLAN IS NOT WRITTEN WHILE IT HOLDS NOTHING (jb, 29 Nov
    // 2026). Load puts it under ROOF (withCeilingLevel); a file opened and
    // saved untouched must come back key for key, so the level goes into the
    // file only once something is drawn on it, or a section is cut from it.
    const levels = ceilingHoldsSomething() || !Array.isArray(drawing.levels) ? drawing.levels
      : drawing.levels.filter(level => Number(level?.id) !== CEILING_LEVEL_ID);
    const { board: _board, ...rest } = drawing;
    return {
      ...rest,
      ...(Array.isArray(drawing.levels) ? { levels } : {}),
      walls: withRefused('walls', drawing.walls.map(wall => {
        // Restored ONLY while the wall still carries the type this page
        // substituted; a deliberate later change is the drafter's edit and is
        // what gets written.
        const swap = substitutedWallTypes.get(wall.id);
        const wallType = (swap && wall.wallType === swap.painted) ? swap.original : wall.wallType;
        return { ...wall, wallType, start: point(wall.start), end: point(wall.end) };
      })),
      // Spread from `drawing` these three would already be here; they are named
      // so the refused items go back into them. A refused LINE is as much the
      // drafter's as a refused wall.
      lines: withRefused('lines', drawing.lines),
      floors: withRefused('floors', drawing.floors),
      dimensions: withRefused('dimensions', drawing.dimensions),
      beams: withRefused('beams', drawing.beams || []),
      columns: withRefused('columns', drawing.columns || []),
      shapes: withRefused('shapes', drawing.shapes || []),
      fixtures: withRefused('fixtures', drawing.fixtures || []),
      ...(drawing.railings !== undefined ? { railings: withRefused('railings', drawing.railings || []) } : {}),
      // A SHAPED TAG'S CORNERS ARE POOLED OBJECTS, written as plain points;
      // its area is the shape's as it stands, the figure the roll-ups read.
      // A WC's own tile that is only being looked at is not written (model/11).
      roomTags: (drawing.roomTags || []).filter(tag => !tileOnlyLookedAt(tag)).map(tag => (roomShapeOf(tag)
        ? { ...tag, points: tag.points.map(p => ({ ...point(p), ...(p.link ? { link: { ...p.link } } : {}) })), areaSqFt: roomTagArea(tag) }
        : tag)),
    };
  };

  // ONE WRITE, TWO CALLERS. The press and the hide-save below both come through
  // here, and that is the point: two write paths to one file is how the two
  // halves drift apart, and the half that drifts is always the one nobody
  // watches. Everything that decides WHETHER to write stays with the caller;
  // everything that decides HOW lives here.
  //
  // markSaved() is inside the await rather than after it at the call site, so a
  // page cannot say SAVED before the store has taken the bytes.
  // The BYTES come back, so a download is a copy of what the store took and
  // not a second serialization of the same drawing. Serializing twice would
  // let the file on disk and the file in the store differ -- by an id
  // allocated between the two calls, say -- while both claimed to be the
  // save the drafter pressed once.
  //
  // `overTop` DROPS THE REVISION GUARD FOR ONE WRITE, and only a press may set
  // it (jb, 10 Nov: "if they accidentally save a window they didn't mean to,
  // if the other window is still open can they go in there and save that one
  // overtop (the correct one)"). The stale refusal stays the answer to a plain
  // SAVE; the press on that refusal is the drafter saying this window's copy
  // is the one they meant, which is what the guard was asking. The lease guard
  // stays on: a window that does not hold the lease still takes it first.
  const writeDrawing = async ({ overTop = false } = {}) => {
    applyHoloShelves();
    const contents = JSON.stringify(serializeDrawing());
    const file = new File([contents], 'model-drawing.json', { type: 'application/json' });
    storeRev = await window.SharedFileStore.saveSharedFile(file, BUCKET, {
      // BOTH GUARDS, NOT ONE. The lease prevents the collision; `ifRev`
      // catches the case where prevention failed. Dropping `ifRev` because
      // this page holds a lease would reintroduce audit C3.
      ifRev: (!overTop && Number.isInteger(storeRev)) ? storeRev : null,
      lease: { scope: LEASE_SCOPE, holderId: holderId(), generation: leaseGeneration },
    });
    markSaved();
    // THE BUILD RECORDING hears every save, so the next load can tell this
    // drawing from one another page changed (build-recorder.js).
    try { if (!REPLAY) window.DraftBuildRecorder?.noteSaved(contents); } catch { /* recording is an extra */ }
    return contents;
  };

  // ── THE BUILD RECORDING (jb, 5 Dec 2026), always on ──────────────────
  // build-recorder.js keeps every press made on this page, for MAKE VIDEO.
  // A different house on screen is a different recording: NEW, OPEN and the
  // presses that start a house in a fresh file begin one here, on the
  // drawing as SAVE would write it. A zip that carried a recording (OPEN of
  // a SAVE AS ZIP) carries it on instead.
  let zipRecordingInHand = null;
  const recordFresh = why => {
    const R = window.DraftBuildRecorder;
    zipRecordingInHand = null;
    if (!R || !drawing || REPLAY) return;
    try {
      R.begin(JSON.stringify(serializeDrawing({ trim: false })), why).catch(() => {});
    } catch (error) {
      console.warn('MODEL: the build recording could not start:', error);
    }
  };
  const recordOpened = why => {
    const R = window.DraftBuildRecorder;
    const carried = zipRecordingInHand;
    zipRecordingInHand = null;
    if (!R || !drawing || REPLAY) return;
    if (!carried) { recordFresh(why); return; }
    const text = JSON.stringify(serializeDrawing({ trim: false }));
    R.adopt(carried, text).then(ok => { if (!ok) recordFresh(why); }).catch(() => recordFresh(why));
  };

  // ── THE UNDERLAY PICTURES RIDE IN THE .draft (Movie, 25 Oct) ─────────
  //
  // "can it save the jpg within the file so when the user reopens the jpg is
  // already loaded", and, asked, "Always pack them in". A picture under the
  // plan is kept in this browser's own store, by the underlay's id; the
  // drawing only names it. So the file on disk carries each one too, as a
  // data URL under `underlayFiles` -- the DOWNLOAD only: the shared store
  // already holds the pictures, and the save a drafter makes every few
  // minutes stays the size it was. OPEN puts them back in the store and
  // reads the drawing without them (unpackUnderlayFiles).
  const asDataUrl = blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const withUnderlayFiles = async contents => {
    const list = (drawing?.underlays || []).filter(u => u && u.id != null);
    if (!list.length || !window.SharedFileStore?.loadNamedFile) return contents;
    const packed = {};
    for (const u of list) {
      try {
        const file = await window.SharedFileStore.loadNamedFile(u.id, 'underlays');
        if (file) packed[u.id] = { name: file.name || String(u.id), dataUrl: await asDataUrl(file) };
      } catch (error) {
        console.warn(`MODEL: underlay ${u.id} could not be packed:`, error);
      }
    }
    if (!Object.keys(packed).length) return contents;
    return JSON.stringify({ ...JSON.parse(contents), underlayFiles: packed });
  };
  const unpackUnderlayFiles = async file => {
    let parsed;
    try { parsed = JSON.parse(await file.text()); } catch { return file; }
    const packed = parsed && typeof parsed === 'object' ? parsed.underlayFiles : null;
    if (!packed || typeof packed !== 'object') return file;
    for (const [id, entry] of Object.entries(packed)) {
      if (!entry || typeof entry.dataUrl !== 'string' || !entry.dataUrl.startsWith('data:')) continue;
      try {
        const blob = await (await fetch(entry.dataUrl)).blob();
        await window.SharedFileStore.saveNamedFile(new File([blob], id, { type: blob.type }), 'underlays');
      } catch (error) {
        console.warn(`MODEL: underlay ${id} could not be unpacked:`, error);
      }
    }
    delete parsed.underlayFiles;
    return new File([JSON.stringify(parsed)], file.name, { type: 'application/json' });
  };

  // ── SAVE AS ZIP (jb, 19 Nov 2026) ────────────────────────────────────
  //
  // "save a zip file that has the main file in the main directory and
  // subfolders for all the hologram files etc.. logos title blocks anything
  // added to it". The .draft at the top is complete on its own (holograms
  // and underlays already ride inside it); the folders are the same things
  // as files a drafter can open, mail or edit elsewhere, plus the uploaded
  // logo, which lives in this browser's STANDARDS and nowhere in the
  // drawing. OPEN takes the zip back (openZipBundle). zip-bundle.js.
  const zipBundle = async (packed, zipName) => {
    const Z = window.DraftZipBundle;
    const baseName = String(zipName || '').replace(/\.(zip|draft|json|model|plan)$/i, '') || 'DRAWING';
    let parsed = drawing;
    try { parsed = JSON.parse(packed); } catch { parsed = drawing; }
    const { entries } = await Z.bundleEntries({
      baseName,
      drawingText: packed,
      drawing: parsed,
      underlayFile: u => window.SharedFileStore?.loadNamedFile
        ? window.SharedFileStore.loadNamedFile(u.id, 'underlays') : null,
      standards: window.DraftProfileManager?.getActive('standards') || null,
      notes: (() => { try { return notepadAsText(); } catch { return ''; } })(),
      recording: await (async () => {
        try { return (await window.DraftBuildRecorder?.exportText()) || null; } catch { return null; }
      })(),
    });
    return Z.writeZip(entries);
  };
  // OPEN OF A ZIP: the .draft at its top, with the logo it names put back
  // in this browser's standards if they lack it.
  const openZipBundle = async file => {
    const Z = window.DraftZipBundle;
    let bundle;
    zipRecordingInHand = null;
    try {
      bundle = await Z.readBundle(file);
    } catch (error) {
      say('That zip did not open', `<p>${escapeHtml(error && error.message || error)}</p>`);
      return null;
    }
    try {
      const parsed = JSON.parse(await bundle.drawingFile.text());
      const back = Z.restoreLogos(parsed, bundle.standards, window.DraftProfileManager);
      if (back.full) {
        say('The logo did not come in',
          '<p>This browser already holds 8 company logos. Delete one in STANDARDS and open the zip again to bring its logo in.</p>');
      }
    } catch (error) {
      console.warn('MODEL: the zip\'s logo could not be restored:', error);
    }
    zipRecordingInHand = bundle.recording || null;
    return bundle.drawingFile;
  };

  // Returns whether the write landed, because SAVE FIRST in the unsaved guard
  // has to know: a guard that offered to save, failed, and threw the drawing
  // away anyway would be worse than no guard at all.
  let lastLocalSave = null;
  // ANOTHER TAB HAS THE DRAWING, SAID OUT LOUD (jb, 1 Dec 2026: "having a
  // problem saving stuff"). A second tab of MODEL.html held the edit lease,
  // so SAVE AS and SAVE ONLINE in this one went quiet -- no file, nothing
  // sent, and a SAVED TO YOUR DOWNLOADS chip still up from yesterday's save.
  // A press that cannot save now says why, and carries the one press that
  // fixes it. TAKE OVER AND SAVE saves to this browser; a file or an online
  // copy is pressed again, because those presses have their own price and
  // dialog.
  const sayLeaseRefused = ({ again = '' } = {}) => {
    leaseParked = false;
    paintLease();
    // A DOWNLOADS CHIP FROM AN EARLIER SAVE would read as this press's file.
    if (again && savedWhereNote) savedWhereNote.hidden = true;
    say('This drawing is open in another tab',
      `<p>Only one tab or window can save this drawing at a time, and another
          one has it right now. Nothing was saved from this tab, and your work
          here is still on screen.</p>
       <p>Press TAKE OVER AND SAVE to save from this tab. The other tab stops
          saving until you go back to it, so close it when you can.${again
            ? ` Then press ${escapeHtml(again)} again.` : ''}</p>
       <div class="promote-row">
         <button type="button" data-notice-take-over>TAKE OVER AND SAVE</button>
         <button type="button" data-notice-close>NOT NOW</button>
       </div>`);
  };
  // TAKE OVER, THEN THE PLAIN SAVE. Shared by the notice above and the
  // SAVE ONLINE card (model/23-save-online.js), which takes over and then
  // sends.
  const takeOverLease = async () => {
    const got = await askForLease({ takeover: true }).catch(() => false);
    if (got) startLeaseHeartbeat();
    return got;
  };
  const save = async ({ download = null, handle = null, overTop = false, zip = false, tell = '' } = {}) => {
    if (!drawing) return false;
    // A READ-ONLY PAGE DOES NOT ASK. The store would refuse it anyway — that gate
    // is the authority and is tested on its own — but a page that fires a write
    // it knows will be refused spends the drafter's attention to learn something
    // it already knew. A press that asked (`tell` names it) is told why.
    if (!holdsLease()) {
      if (tell) sayLeaseRefused({ again: tell });
      else paintLease();
      return false;
    }
    saveButton.disabled = true;
    saveButton.textContent = 'SAVING…';
    try {
      // THE STORE FIRST, THE DISK SECOND, and the download only if the store
      // took it. A refused write that still handed the drafter a file would
      // give them a copy of a drawing the shared store does not have, named
      // as though it were saved.
      const contents = await writeDrawing({ overTop });
      if (download && zip) {
        // SAVE AS ZIP: the same .draft SAVE AS writes, at the top of a zip
        // with its holograms, underlays, logos and notes in folders.
        const packed = await withUnderlayFiles(contents);
        const bundle = await zipBundle(packed, download);
        await downloadDrawing(bundle, download, handle, 'application/zip');
        lastLocalSave = { name: (handle && handle.name) || download, contents: bundle, zip: true };
      } else if (download) {
        const packed = await withUnderlayFiles(contents);
        await downloadDrawing(packed, download, handle);
        // THE COPY JUST WRITTEN TO THIS COMPUTER, for SAVE BACKUP FILE TO
        // EMAIL (backup-email.js) -- offered only after a local save.
        lastLocalSave = { name: (handle && handle.name) || download, contents: packed };
      }
      // LAYOUT AND THE OTHER PAGES DO NOT ASK AGAIN for a copy of what is
      // already on the disk when OPEN is pressed there (onDisk).
      if (download) window.SharedFileStore.noteDiskCopy?.(contents);
      // The note described a difference this save has just resolved.
      if (elsewhereNote) elsewhereNote.hidden = true;
      saveButton.disabled = false;
      return true;
    } catch (error) {
      // The edit is still unsaved, so the button must still say so. Dropping
      // back to a neutral SAVE here would tell a drafter whose write just
      // failed that there is nothing to lose.
      saveButton.textContent = dirty ? 'UNSAVED' : 'SAVE';
      saveButton.disabled = false;
      // A STALE WRITE IS REFUSED, NOT MERGED. MODEL.dc.html re-reads and
      // retries because it holds live edits worth fighting for; this page
      // holds only what it loaded, so the honest resolution is to reload and
      // read what is really there now.
      // TAKEN OVER BETWEEN THE PRESS AND THE WRITE. The edit is untouched and
      // still on screen; the banner names who holds it and offers it back.
      if (error?.lease) {
        leaseGeneration = null;
        leaseHolder = error.holderId;
        if (tell) sayLeaseRefused({ again: tell });
        else paintLease();
        return false;
      }
      if (error?.stale) {
        // THE WAY THROUGH IS A PRESS, NOT A MERGE (jb, 10 Nov). The other
        // window saved first; this window still has its own copy on screen
        // and SAVE OVER TOP writes it in place of what the other window
        // saved. A second press that merely closes the notice keeps the
        // page as it is, edits and all, so the drafter can go and look at the
        // other window before deciding.
        say('The drawing changed underneath this page',
          `<p>Another window saved since this one loaded. Nothing was written.</p>
           <p>Save this window's drawing over top of it, or keep looking and
              decide later. Reloading would pick up the other window's copy.</p>
           <div class="promote-row">
             <button type="button" data-save-over-top>SAVE THIS ONE OVER TOP</button>
             <button type="button" data-notice-close>KEEP LOOKING</button>
           </div>`);
        return false;
      }
      say('The save failed', `<p><code>${escapeHtml(error && error.message || error)}</code></p>`);
      return false;
    }
  };
  saveButton.addEventListener('click', () => save());
  // The presses the stale notice carries. Delegated, because the notice's body
  // is rewritten by every say() and a listener on a button it replaces is lost.
  if (noticeBody) {
    noticeBody.addEventListener('click', event => {
      const press = event.target.closest('button');
      if (!press) return;
      if (press.hasAttribute('data-save-over-top')) {
        hideNotice();
        save({ overTop: true }).catch(error => console.warn('draft: save over top failed', error));
      } else if (press.hasAttribute('data-notice-take-over')) {
        hideNotice();
        takeOverLease()
          .then(got => (got ? save({ tell: 'SAVE' }) : sayLeaseRefused()))
          .catch(error => console.warn('draft: take over and save failed', error));
      } else if (press.hasAttribute('data-notice-close')) {
        hideNotice();
      }
    });
  }

  // ── the file row (§1) ─────────────────────────────────────────────────────
  // NEW · OPEN · SAVE · SAVE AS · the extension. SAVE is above, because it is
  // the store's business and predates the row; everything that is only about
  // a FILE lives here.
  const fileExtPick = document.getElementById('file-ext');
  const fileInput = document.getElementById('file-input');
  const fileGuard = document.getElementById('file-guard');
  const fileGuardText = fileGuard && fileGuard.querySelector('[data-file-guard-text]');
  const fileGuardLease = fileGuard && fileGuard.querySelector('[data-guard-lease]');
  const saveAsBox = document.getElementById('save-as');
  const saveAsName = document.getElementById('save-as-name');
  // OWNER AND ADDRESS on the SAVE AS card (jb, 18 Dec 2026: "prompt the guy
  // to enter OWNER and ADDRESS and if he only enters one use only one, or if
  // both use both"): the PROJECT tab's OWNER and CIVIC ADDRESS, in the file
  // name after the date. Typing re-names the file below while that is still
  // the name it was given; a name typed over by hand is left alone. Written
  // to the drawing when the file is saved, so the titleblock has them too.
  const saveAsOwner = saveAsBox ? saveAsBox.querySelector('[data-save-as-owner]') : null;
  const saveAsAddress = saveAsBox ? saveAsBox.querySelector('[data-save-as-address]') : null;
  const saveAsProjectRow = saveAsBox ? saveAsBox.querySelector('[data-save-as-project-row]') : null;
  if (saveAsProjectRow && saveAsOwner && saveAsAddress) saveAsProjectRow.hidden = false;
  const saveAsStart = saveAsBox ? saveAsBox.querySelector('[data-save-as-start]') : null;
  const saveAsFolder = saveAsBox ? saveAsBox.querySelector('[data-save-as-folder-name]') : null;
  const saveAsTyped = () => ({ ...(drawing?.projectInfo || {}),
    client: (saveAsOwner?.value || '').replace(/\s+/g, ' ').trim(),
    address: (saveAsAddress?.value || '').replace(/\s+/g, ' ').trim(),
    ...(saveAsStart && /^\d{4}-\d{2}-\d{2}$/.test(saveAsStart.value) ? { startDate: saveAsStart.value } : {}) });
  // THE FOLDER the job's files go in (jb, 18 Dec 2026: the start date "should
  // only be used for the FOLDER for the projects"), shown to copy -- a page
  // cannot make one.
  const paintSaveAsFolder = () => {
    if (saveAsFolder) saveAsFolder.textContent = window.DraftDrawingFormat.projectFolderName(saveAsTyped());
  };
  let saveAsGiven = '';
  [saveAsOwner, saveAsAddress].filter(Boolean).forEach(box => box.addEventListener('input', () => {
    paintSaveAsFolder();
    if (saveAsName.value !== saveAsGiven) return;
    saveAsGiven = generatedFileName(saveAsTyped());
    saveAsName.value = saveAsGiven;
  }));
  if (saveAsStart) saveAsStart.addEventListener('input', paintSaveAsFolder);
  const saveAsFolderCopy = saveAsBox ? saveAsBox.querySelector('[data-save-as-folder-copy]') : null;
  if (saveAsFolderCopy) saveAsFolderCopy.addEventListener('click', async () => {
    const name = saveAsFolder ? saveAsFolder.textContent : '';
    try { await navigator.clipboard.writeText(name); sayOnStrip(`Copied ${name} \u2014 make a folder with that name and save into it.`); }
    catch { sayOnStrip(`Folder name: ${name}`); }
  });
  // THE PROJECT NAME FROM THEM (jb, 18 Dec 2026: "derive the PROJECT NAME
  // from that automatically and the guy won't need to make the project
  // name"): OWNER - ADDRESS, owner first. Only while the name is blank or is
  // still the one made this way -- a name typed on the PROJECT tab is his.
  const autoProjectName = info => [info?.client, info?.address]
    .map(v => String(v || '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' - ');
  const takeSaveAsProject = () => {
    if (!saveAsOwner || !saveAsAddress || !drawing) return;
    const typed = saveAsTyped(), had = drawing.projectInfo || {};
    const oldName = String(had.name || '').trim();
    if (!oldName || oldName === autoProjectName(had)) typed.name = autoProjectName(typed);
    if (typed.client === String(had.client || '') && typed.address === String(had.address || '')
      && String(typed.name || '') === String(had.name || '')
      && String(typed.startDate || '') === String(had.startDate || '')) return;
    drawing.projectInfo = typed;
    markDirty();
  };

  const chosenExtension = () => (fileExtPick ? fileExtPick.value : 'draft');
  const generatedFileName = (project = drawing?.projectInfo) =>
    window.DraftDrawingFormat.drawingFileName(chosenExtension(), undefined, project);
  // THE LAST FILE A SAVE DIALOG WROTE, so the NOTES pad's SAVE AS TXT can
  // open its dialog in the same folder (`startIn` takes a handle and opens
  // beside it).
  var lastSaveHandle = null;

  // ── NOTES, SAVED AS TEXT (Movie, 18 Oct) ────────────────────────────────
  //
  // "can we put in the notepad a 'SAVE AS TXT FILE' and allow them to save it
  // as a TXT file in location where they save their DRAFT files as a
  // backup". The dialog opens where the last .draft went; a browser with no
  // save dialog downloads it, and the chip says so, as a .draft download does.
  const saveNotesAsText = async () => {
    // EVERY PAGE OF NOTES, CALC AND TURTLE with something on it, headed.
    const text = notepadAsText() || '';
    const name = `${generatedFileName().replace(/\.[^.]+$/, '')} NOTES.txt`;
    if (window.showSaveFilePicker) {
      let handle = null;
      try {
        handle = await window.showSaveFilePicker({
          suggestedName: name,
          ...(lastSaveHandle ? { startIn: lastSaveHandle } : {}),
          types: [{ description: 'Text', accept: { 'text/plain': ['.txt'] } }],
        });
      } catch (error) {
        if (error && error.name === 'AbortError') return;
        handle = null;
      }
      if (handle) {
        const writable = await handle.createWritable();
        await writable.write(text);
        await writable.close();
        if (savedWhereNote) savedWhereNote.hidden = true;
        return;
      }
    }
    const file = new File([text], name, { type: 'text/plain' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    sayWhereItWent(file.name);
  };
  document.querySelector('[data-notes-save-txt]').addEventListener('click', saveNotesAsText);

  // TWO WAYS TO PUT A FILE ON A DISK, and both have to keep working.
  //
  // With a HANDLE the drafter already chose the folder in their own save
  // dialog, so the file goes exactly where they put it and they can find it
  // again. Without one this is a DOWNLOAD: the drafter names the file and the
  // BROWSER picks the folder -- which is the half Movie could not live with,
  // having saved a drawing and had "no clue where it is".
  //
  // The fallback is not a lesser path to be removed later. `showSaveFilePicker`
  // is Chromium only -- Chrome, Edge, Brave, Opera -- and Firefox and Safari
  // do not implement it, so a download is the only thing those browsers can
  // do. Both paths ship; both stay tested.
  // A DOWNLOAD IS NOT SILENT ANY MORE. Where the browser chose the folder the
  // drafter never saw it happen, so the chip says so and names the file. It
  // stays until the next save rather than timing out: somebody who looks back
  // five minutes later is exactly who needs it.
  const sayWhereItWent = name => {
    if (!savedWhereNote) return;
    savedWhereNote.innerHTML = `SAVED TO YOUR DOWNLOADS FOLDER<br><b></b>`;
    // The filename goes in as TEXT, never as markup -- it is a drafter's
    // typing and it reaches this line unsanitised.
    savedWhereNote.querySelector('b').textContent = name;
    savedWhereNote.hidden = false;
  };

  const downloadDrawing = async (contents, name, handle = null, type = 'application/json') => {
    if (handle) {
      // The drafter picked the folder themselves, so there is nothing to
      // tell them; a stale chip from an earlier download would be a lie.
      if (savedWhereNote) savedWhereNote.hidden = true;
      const writable = await handle.createWritable();
      await writable.write(contents);
      await writable.close();
      return;
    }
    const file = new File([contents], name, { type });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    sayWhereItWent(file.name);
  };

  // THE PICKER IS OPENED FROM THE CLICK AND NOTHING MAY COME BEFORE IT.
  // A save dialog is gated on a user gesture, and the gesture is spent by the
  // first `await` that yields -- so this is called before the drawing is
  // serialised, not after. Putting it where `downloadDrawing` sits would be
  // the obvious place and the dialog would silently never open.
  //
  // Returns a handle, or null to mean "use the download path", and throws
  // nothing: CANCEL IS A NORMAL PRESS, not a failure. The API reports a
  // back-out as an AbortError exception, and a Save that treated that as an
  // error would put a scary notice on screen for somebody who simply changed
  // their mind -- so it comes back as the string 'cancelled' and the caller
  // leaves the card alone.
  const pickSaveTarget = async (suggestedName, { zip = false } = {}) => {
    if (!window.showSaveFilePicker) return null;
    try {
      return lastSaveHandle = await window.showSaveFilePicker({
        suggestedName,
        types: [zip ? {
          description: 'Rough Drafter drawing bundle (zip)',
          accept: { 'application/zip': ['.zip'] },
        } : {
          description: 'Rough Drafter drawing',
          accept: { 'application/json': ['.draft', '.json'] },
        }],
      });
    } catch (error) {
      if (error && error.name === 'AbortError') return 'cancelled';
      // Anything else -- a blocked picker, a sandboxed frame -- is not worth
      // stopping a save for. Fall through to the download the page has always
      // done, which works everywhere.
      return null;
    }
  };

  // THE GUARD IS ONE FUNCTION WITH THREE WAYS OUT, and the caller's work
  // happens in the callback rather than after the call: `await`ing a modal
  // and carrying on would run the discard path on Cancel the first time
  // somebody forgot to check the answer.
  let guardProceed = null;
  const closeGuard = () => {
    guardProceed = null;
    guardSaveWith = null;
    guardCancel = null;
    if (fileGuard) fileGuard.hidden = true;
    paint();
  };

  // SAVE / DON'T SAVE / CANCEL, asked about a question the CALLER supplies.
  // Two things now need those three answers and they disagree about when to
  // ask, so what they share is the dialog and not the condition.
  //
  // THE CALLER'S WORK STAYS IN A CALLBACK, which is the whole discipline of
  // this thing: every answer including CANCEL returns from here immediately,
  // so work written after the call would run on all three. It has to be
  // handed over to run on two of them.
  // `saveWith`, where given, is what SAVE FIRST does instead of the plain
  // store write -- NEW's guard saves a COPY TO THE COMPUTER as well, because
  // NEW is about to clear the stored drawing too.
  let guardSaveWith = null;
  let guardCancel = null;
  const askToSave = (question, proceed, saveWith = null, onCancel = null) => {
    guardProceed = proceed;
    guardSaveWith = saveWith;
    guardCancel = onCancel;
    if (fileGuardText) fileGuardText.textContent = question;
    if (fileGuard) fileGuard.hidden = false;
    paint();
  };

  // THE UNSAVED-EDITS GUARD IS ONE CALLER, and the only one that asks
  // conditionally -- a clean drawing has nothing to lose, so it goes straight
  // through without a dialog in the way.
  const guardUnsaved = (what, proceed) => {
    if (!dirty) { proceed(); return; }
    askToSave(`This drawing has unsaved edits. Save before ${what}?`, proceed);
  };

  // GOING TO ANOTHER PAGE SAVES ON THE WAY, WITHOUT ASKING (jb, 3 Dec 2026:
  // "maybe that could be reworded or just do it automatically", then picked
  // "Save automatically"). Every other page -- CONSTRUCTION LAYOUT, EXT.
  // FINISH and the rest -- reads the drawing from this browser's store, so a
  // departure that did not save would open the LAST SAVED house over there.
  // This is the plain SAVE: the browser store only, free, no file and no
  // bone. A real file is still only SAVE AS.
  //
  // THE QUESTION COMES BACK ONLY WHEN THE SAVE DID NOT LAND -- another tab
  // holds the drawing, or another window saved first. Then the drafter is
  // asked exactly as before, lease note and TAKE OVER included, and nothing
  // is lost by the attempt: save() leaves the edits on screen and UNSAVED.
  // Opening ANOTHER DRAWING still asks (guardUnsaved): that replaces this
  // one, and Discard is a real answer there.
  const leaveSaving = async (what, proceed) => {
    if (!dirty) { proceed(); return; }
    if (await save()) { proceed(); return; }
    askToSave(`This drawing has unsaved edits. Save before ${what}?`, proceed);
  };

  if (fileGuard) {
    fileGuard.querySelector('[data-guard-save]').addEventListener('click', async () => {
      const proceed = guardProceed;
      // SAVE FIRST MEANS SAVED. A refused lease or a stale revision leaves the
      // drawing exactly where it is and the guard up, so the drafter still
      // has the edits and the message explaining why.
      if (!(await (guardSaveWith ? guardSaveWith() : save()))) return;
      closeGuard();
      if (proceed) proceed();
    });
    fileGuard.querySelector('[data-guard-discard]').addEventListener('click', () => {
      const proceed = guardProceed;
      closeGuard();
      if (proceed) proceed();
    });
    fileGuard.querySelector('[data-guard-cancel]').addEventListener('click', () => {
      const cancelled = guardCancel;
      closeGuard();
      if (cancelled) cancelled();
    });
    // THE SAME PRESS THE CORNER BANNER CARRIES, and it does the same one
    // thing: take the lease. It deliberately does NOT then save -- SAVE
    // FIRST is the commit point and stays the commit point, so the drafter
    // takes the drawing back, watches the note go, and presses the button
    // they were pressing. A takeover that silently wrote would make this the
    // second way to commit, which RULING-autosave-two-writers.md §3.4 is
    // explicit about not having.
    fileGuard.querySelector('[data-guard-take-over]').addEventListener('click', () => {
      askForLease({ takeover: true })
        .catch(error => console.warn('draft: takeover failed', error));
    });
  }

  // A BLANK DRAWING IS THE OLD PAGE'S FIVE LEVELS, not an empty object: a
  // drawing with no levels has nowhere to draw, and the ids are the ones both
  // pages hard-code (MODEL.dc.html DEFAULT_LEVELS, and ROOF_LEVEL_ID /
  // SITE_LEVEL_ID here). It goes in through adoptFile like every other load,
  // so a new drawing is built by the one reader rather than assembled on the
  // page and hoped over.
  // The CEILING (6) is not in the blank: adoptFile puts it under ROOF on
  // every load, NEW included, and the save leaves it out while it is empty.
  const CEILING_LEVEL_ID = 6;
  const BLANK_LEVELS = [
    { id: 8, name: 'SITE', elev: 0, visible: true },
    { id: 7, name: 'ROOF', elev: 18, visible: true },
    { id: 5, name: '2ND FL', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true },
    { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ];

  const adoptAndShow = async file => {
    if (!(await adoptFile(file))) return false;
    hideNotice();
    bumpModelEpoch();
    fit();
    paint();
    syncShell();
    syncBuildBar();
    buildChrome();
    loadUnderlayImages();
    // UNSAVED ON ARRIVAL, not saved: what is on screen is not what the store
    // holds until somebody presses SAVE, and a page that said SAVED over a
    // drawing the store has never seen is the lie this button exists to
    // avoid.
    markDirty();
    return true;
  };

  // AN EMPTY SHEET, and ONE of them: NEW presses this and so does a first
  // visit to an origin with nothing stored. Written twice, the day one gained
  // a level the other would open a different blank -- and a drafter would
  // meet two different empty drawings depending on how he arrived.
  // THE PROJECT PAGE'S NUMBERS, for a NEW that keeps them: heights, the
  // section table, pitch and overhang, wall type, foundation attachment.
  // NOT the project's name and owner, and not the house type or garage plan
  // -- those are the next house's to pick. A detached garage's foundation
  // choice goes too, because PROJECT reads it as the house's type.
  const PROJECT_NUMBER_KEYS = ['zoneHeights', 'sectionTable', 'levelAssemblies',
    'roofPitch', 'roofOverhang', 'roofSideOverhang', 'roofHeelIn', 'activeWallType',
    'foundationAttachment', 'foundationAttachmentIn', 'foundationLadderIn', 'icfBlock'];
  const projectNumbersOf = d => {
    const kept = {};
    PROJECT_NUMBER_KEYS.forEach(key => {
      if (d && d[key] !== undefined && d[key] !== null) kept[key] = JSON.parse(JSON.stringify(d[key]));
    });
    const detached = kept.sectionTable?.rows?.detachedGarage;
    if (detached) delete detached.garageFoundation;
    return kept;
  };
  const blankDrawingFile = (keep = {}) => new File([JSON.stringify({
    // A NEW FILE STARTS FINE-SLASH AND BARLOW (jb, 20 Dec 2026: "make
    // FINE-SLASH the default too" ... "and the TEXT make BARLOW the default
    // too"). Only new files: a file saved before, with no pick in it, still
    // opens THICK-ARROW and ROUGH as it always looked. The drafter can switch
    // either back on the bottom bar.
    dimStyle: 'archicad',
    textStyle: 'barlow',
    ...keep,
    version: window.DraftDrawingFormat.VERSION,
    levels: BLANK_LEVELS.map(level => ({ ...level })),
    activeLevelIdx: 3,
    nextLevelId: 9,
    nextDrawingItemId: 1,
    // E1 ON THE RIGHT, looking left at the house. Movie, 1 Oct: *"i'd like
    // the drawings to start out with E1 on the right side looking leftwards
    // towards the house, which will place E2 on the bottom looking up"*.
    // Three quarter turns is that seat (cut-marks.js: S, W, N, E), and HOUSE
    // ROTATE carries on round from it.
    planTurn: 3,
  })], 'new-drawing.json', { type: 'application/json' });

  // ── LEAVING THE PAGE IS LEAVING THE DRAWING ──────────────────────────────
  //
  // Movie, 27 Sep: *"something weird is happening the PREVIOUSLY created plan
  // is popping back up when i move from MODEL area into the EXT FINISH area
  // it switches to the PREVIOUS house at that point"*.
  //
  // IT IS NOT THE OLD PLAN COMING BACK. IT IS THE NEW ONE NEVER LEAVING.
  // This page holds the drawing in memory and writes it to the shared store on
  // SAVE; every other page in the app READS that store. So a drafter who
  // builds a house, does not save, and presses EXT. FINISH is shown the last
  // house that WAS saved. And because a fresh MODEL loads from the same store,
  // coming back does not bring the new one home either -- which makes this a
  // good deal worse than the display fault it looks like from the outside.
  // The work is gone, and nothing said so.
  //
  // THE GUARD ALREADY EXISTED AND HAD EXACTLY TWO CALLERS. NEW and OPEN both
  // ask before they throw a dirty drawing away. Leaving the page throws the
  // same drawing away and asked nothing -- so this is one more caller, not one
  // more mechanism, and the drafter gets the same three answers in the same
  // dialog they already know.
  //
  // THE ROW'S OWN MARKUP DOES THE FILTERING, which is why there is no list of
  // destinations here. shell-bars renders the page you are ON as a <span> and
  // one that is not built yet as a disabled <button>; only a page you can
  // actually reach is an <a href>. So the selector IS the test, and a row that
  // grows a new destination tomorrow is guarded the day it appears rather than
  // the day somebody remembers to add it here.
  //
  // CAPTURE, so this runs before any handler the bar installs on its own
  // chips -- a guard that fires after the thing it guards has already begun is
  // not a guard.
  //
  // AND A MODIFIED PRESS IS NOT A DEPARTURE. Ctrl-, Cmd-, Shift- and
  // middle-click open the destination somewhere else and leave this page
  // exactly where it is, with the drawing still in it. Guarding those would
  // ask the drafter to save something they are not leaving.
  document.addEventListener('click', event => {
    if (event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey
      || event.shiftKey || event.altKey) return;
    const link = event.target && event.target.closest
      && event.target.closest('a[data-page][href]');
    if (!link) return;
    // NO `dirty` TEST HERE. guardUnsaved's first line already is one -- a
    // clean drawing has nothing to lose, so it calls straight through without
    // a dialog -- and a copy of that rule in this handler is a second
    // authority on one question. Mutation proved the cost: deleting a `&&
    // !dirty` from here survived the check that a clean drawing walks straight
    // through, because the guard let it through anyway. So the handler asks
    // about the LINK, the guard asks about the DRAWING, and neither has an
    // opinion about the other's half.
    event.preventDefault();
    const where = (link.textContent || 'another page').trim();
    const href = link.href;
    // A DETAILS LIBRARY WITH A HOUSE WAITING (jb, 27 Dec 2026: CONSTRUCTION
    // LAYOUT showed the library's own blank sheet, "how come?"): the sheets he
    // is after are the house's, so the library is kept, the house comes back
    // and the page opens on it (model/22 backToHouse).
    if (drawing?.standalone === 'details' && houseWaiting) { backToHouse(href); return; }
    leaveSaving(`leaving for ${where}`, () => { window.location.href = href; });
  }, true);

  // ── NEW CLEARS THE DRAWING, NOT JUST THE SCREEN ─────────────────────────
  //
  // Movie, 5 Oct: "if i press NEW - it brings up a blank page, but if i
  // press 'F5' when it refreshes the plan it brings back the last plan i
  // drew ... Once the USER presses NEW - the old drawing should DISAPPEAR and
  // not come back if they didn't save it". Asked which way, (a): NEW stores
  // the blank, so a refresh, EXT. FINISH and every other page read the new
  // empty drawing -- after asking, whenever there is anything to lose, to
  // save a COPY TO THE COMPUTER first. The browser's store is the only other
  // place a plain SAVE ever went, and NEW is about to empty it.
  const drawingHasWork = () => !!drawing && ['walls', 'lines', 'floors', 'roofs', 'outlines',
    'shapes', 'fenestrations', 'dimensions', 'stairs', 'columns', 'beams', 'notes', 'roomTags']
    .some(key => Array.isArray(drawing[key]) && drawing[key].length);
  const newDrawing = ({ then = null, onCancel = null, keep = null, ask = true } = {}) => {
    const clear = async () => {
      if (!(await adoptAndShow(blankDrawingFile(keep || {})))) return;
      await save();
      // 'new-board': the house picker rises next, so the replay raises it too.
      recordFresh(then ? 'new' : 'new-board');
      if (then) { then(); return; }
      // AND THE HOUSE PICKER COMES UP ON THE BLANK (Movie, 5 Oct): "once the
      // sheet is blank, please bring up the screen for creating a new house".
      // The same call the front door makes -- the house button glows, then
      // the drive-thru rises -- and a hand on the page inside the glow still
      // cancels it, so it never lands over someone already drawing.
      pullUpToWindow();
    };
    if (!ask || (!dirty && !drawingHasWork())) { clear(); return; }
    askToSave('NEW clears this drawing from this browser. Save a copy to your computer first?',
      clear, async () => {
        const name = generatedFileName();
        const ok = await save({ download: name, tell: 'SAVE' });
        return ok;
      }, onCancel);
  };

  const openDrawing = () => guardUnsaved('opening another', () => {
    if (fileInput) fileInput.click();
  });

  // ── A BUILDING NEEDS A FILE OF ITS OWN ───────────────────────────────
  //
  // Movie, 24 Sep: "if they press the button ask them if they would like to
  // SAVE the current drawing and then proceed with a NEW CLEAN file for the
  // new AUTOBUILD". One building per file means a second cannot land beside
  // the first, so the bone stops refusing and starts offering.
  //
  // IT ASKS WHETHER OR NOT THERE ARE EDITS, which is why it goes through
  // askToSave rather than guardUnsaved. guardUnsaved's silence on a clean
  // drawing is right for FILE > NEW, where the drafter asked for a new file
  // and knows what he asked for. Here he pressed a BONE, and the drawing on
  // screen is about to be replaced whether or not it has unsaved edits --
  // going quietly would be the surprise.
  //
  // WHAT SURVIVES THE SWAP IS THE CHOICE, NOT THE FILE. chosenEntryId and
  // chosenSizeId are page state that only orderServed() clears, so the entry
  // picked at the window is still picked once the blank is adopted, and
  // fireOrder -- which reads page state, never the drawing -- has something
  // to build. drawing.buildType does NOT survive, hence the re-stamp.
  //
  // AND A FAILED SAVE BUILDS NOTHING. The guard's SAVE button returns early
  // rather than closing when save() comes back false, so a refused lease or
  // a stale revision leaves the drawing, the dialog and the message exactly
  // where they are -- and this callback, which would have blanked it, never
  // runs. adoptAndShow is checked for the same reason one layer down.
  const buildInAFreshFile = () => askToSave(
    'This build needs a clean file. Save the current drawing first?',
    async () => {
      if (!(await adoptAndShow(blankDrawingFile()))) return;
      stampBuildType();
      recordFresh('new');
      fireOrder();
    });

  // ── AN ORDER FROM THE PROJECT PAGE ──────────────────────────────────────
  //
  // Movie, 6 Oct: "i'd like a user to be able to go into the PROJECT area on
  // a NEW plan, and pick the type within that area (rather than on the
  // popup) and once they select everything they want, they press the
  // BONE/HOUSE it will build as they chose" ... "it should ask them - DRAW
  // OUTLINE or NO OUTLINE?".
  //
  // PROJECT ASKS THE QUESTION AND THIS PAGE DOES THE WORK, through the same
  // two presses the drive-thru offers -- "CLICK HERE to draw OUTLINE" and
  // "PRESS TO DRAW HOUSE WITHOUT drawing OUTLINE" -- so the two doors cannot
  // build differently. The ask arrives as ?order=<entry>&round=outline|menu.
  //
  // A FILE THAT ALREADY HOLDS A BUILDING asks to start fresh first (his
  // answer: "ASK TO FRESH START"), save or discard as NEW does -- and the
  // fresh file KEEPS THE PROJECT'S NUMBERS, because those are what he just
  // set up on the PROJECT page and what "build as they chose" means.
  //
  // A DETACHED GARAGE WITH NO OUTLINE IS 24' x 24' (his answer).
  const PROJECT_KEYS = ['projectInfo', 'zoneHeights', 'sectionTable', 'levelAssemblies',
    'roofPitch', 'roofOverhang', 'roofSideOverhang', 'roofHeelIn', 'activeWallType', 'foundationAttachment',
    'foundationAttachmentIn', 'foundationLadderIn', 'icfBlock', 'buildType', 'garagePlan'];
  const blankKeepingProject = from => {
    const blank = {
      version: window.DraftDrawingFormat.VERSION,
      levels: BLANK_LEVELS.map(level => ({ ...level })),
      activeLevelIdx: 3, nextLevelId: 9, nextDrawingItemId: 1, planTurn: 3,
    };
    PROJECT_KEYS.forEach(key => { if (from && from[key] != null) blank[key] = from[key]; });
    return new File([JSON.stringify(blank)], 'new-drawing.json', { type: 'application/json' });
  };
  const PROJECT_GARAGE_FT = 24;
  const runProjectOrder = ({ entryId, round: wanted } = {}) => {
    if (!drawing || !entryId) return;
    const entry = BM.entryById(entryId);
    if (!entry) return;
    // A HOUSE IN HAND IS BUILT ON, NOT ASKED ABOUT (jb, 13 Nov 2026): the
    // walk was drawn here, the type and the numbers were set on PROJECT, and
    // the bone there sent the order back. The tile press is the build
    // (armOutline's orphan rule), or the garage's ask when the type hangs one
    // on the house. A detached garage order is not a house for that walk and
    // takes the road below.
    if (houseInHand() && entry.type) {
      pressEntry(entryId);
      return;
    }
    pressEntry(entryId);
    if (entry.needsSize) {
      chosenSizeId = 'custom';
      sizeWidth.value = String(PROJECT_GARAGE_FT);
      sizeDepth.value = String(PROJECT_GARAGE_FT);
      syncBuildBar();
    }
    const go = () => {
      if (wanted === 'outline') {
        round = 'outline';
        setSign(false);
        const picked = chosen();
        outlineHandlers.forEach(fn => fn(picked));
      } else if (wanted === 'turtle') {
        // TURTLE OUTLINE (jb, 14 Nov 2026): the pad, not the tool.
        setSign(false);
        setTool(RESTING_TOOL);
        openTurtleForHouse();
      } else {
        orderAtWindow();
      }
    };
    if (!window.DraftBuildingBodies.hasBuilding(drawing)) { go(); return; }
    askToSave('This plan already has a building. Save it, then start a new plan with your PROJECT settings?',
      async () => {
        if (!(await adoptAndShow(blankKeepingProject(drawing)))) return;
        stampBuildType();
        recordFresh('new');
        go();
      });
  };

  // A LOCKED COPY (locked-copy.js; jb, 3 Dec 2026: "if i open it in my
  // browser with the NOTEPAD CODE ... it will just open it as if unlocked.
  // or if they don't have that code in their notepad they won't even see it
  // it will just take them to the 3D page"). With the code on the NOTES pad
  // the drawing inside opens like any .draft (a SAVE writes it unlocked);
  // without it this tab goes to the 3D page with the file, saying nothing.
  // Resolves the file to adopt, or null when the 3D page took it.
  // A CUSTOMER'S CHOICES (jb, 3 Dec 2026: "they can SAVE what they changes
  // and send me the file"): a copy that came back with finishes picked on
  // the 3D page opens as the drawing as it was, and this list says what they
  // picked, part by part. The drawing is not changed: the drafter makes the
  // changes. Said once the drawing is open (sayLockedChoices).
  let lockedChoices = null;
  const sayLockedChoices = () => {
    const c = lockedChoices;
    lockedChoices = null;
    if (!c) return;
    const rows = c.changes.map(x => `<li><b>${escapeHtml(x.piece)}</b>: ${escapeHtml(x.was)} &rarr; ${escapeHtml(x.now)}</li>`).join('');
    const who = c.from ? ` from ${escapeHtml(c.from)}` : '';
    const when = c.at ? ` (${escapeHtml(c.at.slice(0, 10))})` : '';
    say(`CUSTOMER'S CHOICES`, `<p>${escapeHtml(c.name)}${who}${when}: picked on the 3D page. The drawing is as you drew it.</p>`
      + `<ul data-customer-choices>${rows}</ul>`);
    document.body.dataset.customerChoices = String(c.changes.length);
  };

  const openLocked = async file => {
    const L = window.DraftLockedCopy;
    if (!file || !L || typeof file.text !== 'function') return file;
    const text = await file.text();
    const got = await L.read(text);
    if (!got) return file;
    if (got.drawing) {
      lockedChoices = got.customer && got.customer.changes.length ? { name: file.name, ...got.customer } : null;
      return new File([JSON.stringify(got.drawing)], file.name, { type: 'application/json' });
    }
    if (!L.handOff(text, file.name)) say('This file opens in ROUGH 3D', '<p>Open it from the 3D page: <a href="./viewer/index.html">ROUGH 3D</a>.</p>');
    return null;
  };

  if (fileInput) {
    fileInput.addEventListener('change', async event => {
      const file = event.target.files && event.target.files[0];
      // CLEARED EITHER WAY, so opening the same file twice in a row fires a
      // second change event instead of silently doing nothing.
      event.target.value = '';
      // A SAVED FILE OPENS ONTO LEVELS / LAYERS (Movie, 10 Oct), so the
      // previews of what was just opened are the first thing in view.
      const zipped = file && (await window.DraftZipBundle?.looksLikeZip(file)) ? await openZipBundle(file) : file;
      const opened = await openLocked(zipped);
      if (opened && (await adoptAndShow(await unpackUnderlayFiles(opened)))) {
        setRail('right', true);
        recordOpened('open');
        sayLockedChoices();
      }
    });
  }

  // ── THE DRIVE-THRU'S OPEN ROW (jb, 24 Nov 2026) ──────────────────────────
  //
  // OPEN EXISTING PLAN is the top bar's OPEN, pressed from the board: the
  // same unsaved-edits guard and the same file picker. The board goes down
  // once a file is in (watched on the input, so a cancelled picker leaves
  // it up).
  //
  // OPEN DETAIL LIBRARY lists the libraries this browser keeps (SAVE DETAIL
  // stores each one in `details-libraries`, model/21) and opens the one
  // pressed; FROM COMPUTER is the picker, for a DETAILS.draft on disk. With
  // none kept it goes straight to the picker.
  const openRow = document.querySelector('[data-drivethru-open-row]');
  const openList = document.querySelector('[data-drivethru-open-list]');
  let openFromBoard = false;
  const dropBoardAfterOpen = () => {
    if (typeof setSign === 'function') setSign(false);
  };
  const pickFromBoard = () => {
    openFromBoard = true;
    openDrawing();
  };
  if (fileInput) {
    fileInput.addEventListener('change', () => {
      if (!openFromBoard) return;
      openFromBoard = false;
      if (fileInput.files && fileInput.files[0]) dropBoardAfterOpen();
    }, true); // capture: runs before the adopt listener above clears the input
  }
  const showOpenRow = () => {
    if (openList) { openList.hidden = true; openList.replaceChildren(); }
    if (openRow) openRow.hidden = false;
  };
  const listButton = (text, title, press) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.title = title;
    button.addEventListener('click', press);
    return button;
  };
  const openStoredLibrary = file => guardUnsaved('opening another', async () => {
    if (await adoptAndShow(file)) {
      showOpenRow();
      dropBoardAfterOpen();
      setRail('right', true);
    }
  });
  const showDetailsList = async () => {
    let files = [];
    try {
      files = (await window.SharedFileStore.loadSharedFiles('details-libraries')) || [];
    } catch (error) {
      console.warn('draft: details libraries could not be read', error);
    }
    if (!files.length || !openList || !openRow) { pickFromBoard(); return; }
    const say = document.createElement('div');
    say.className = 'dt-open-say';
    say.textContent = 'DETAIL LIBRARIES IN THIS BROWSER';
    openList.replaceChildren(say,
      ...files.slice().sort((a, b) => a.name.localeCompare(b.name)).map(file =>
        listButton(file.name.replace(/\.draft$/i, ''), `Open ${file.name}`,
          () => openStoredLibrary(file))),
      listButton('FROM COMPUTER', 'Open a DETAILS.draft from your computer', () => { showOpenRow(); pickFromBoard(); }),
      listButton('BACK', 'Back to the open row', showOpenRow));
    openRow.hidden = true;
    openList.hidden = false;
  };
  document.querySelector('[data-drivethru-open-plan]')?.addEventListener('click', pickFromBoard);
  document.querySelector('[data-drivethru-open-details]')?.addEventListener('click', showDetailsList);

  document.getElementById('file-new').addEventListener('click', () => newDrawing());
  document.getElementById('file-open').addEventListener('click', openDrawing);

  // SAVE AS SAVES. It is the same write as SAVE with a download hung off the
  // end of it, in that order, so the copy on disk is a copy of what the store
  // took -- byte for byte, from one serialization.
  // A SAVE AS TO THIS COMPUTER COSTS A BONE (jb, 11 Nov 2026: "make a save 1
  // bone and make the email save an additional bone"), and jb ruled an empty
  // wallet is REFUSED, not waived: the card says so and the file stays put,
  // while the plain SAVE to this browser is still free, so no work is ever
  // lost to a bone. The toll is taken only after the file is on the disk, so
  // a cancelled picker or a refused write costs nothing. The NEW card's
  // "save a copy to your computer first" is a rescue, not a SAVE AS, and
  // stays free.
  const saveAsToll = () => Number(window.DraftBoneWallet?.COSTS?.saveToComputer) || 0;
  const saveAsTollLine = saveAsBox ? saveAsBox.querySelector('[data-save-as-toll]') : null;
  const paintSaveAsToll = () => {
    const W = window.DraftBoneWallet;
    if (!saveAsTollLine) return;
    if (!W || !saveAsToll()) { saveAsTollLine.textContent = ''; return; }
    const held = W.read().balance;
    const broke = held < saveAsToll();
    saveAsTollLine.textContent = broke
      ? `SAVE AS costs ${W.bonesWord(saveAsToll())} and you have ${held}. A free bone drips in every hour. SAVE (to this browser) is still free.`
      : `Costs ${W.bonesWord(saveAsToll())} (you have ${held}).`;
    saveAsTollLine.dataset.kind = broke ? 'error' : '';
  };
  const saveAsAffordable = () => {
    const W = window.DraftBoneWallet;
    return !W || !saveAsToll() || W.read().balance >= saveAsToll();
  };
  // ── SAVE AS ON A SHELF ASKS WHICH (jb, 18 Dec 2026) ────────────────────
  //
  // "i accidentaly saved over my 1BDEN plan with a full plan" -- "i pressed
  // the SAVE AS upper right" instead of SAVE SHELF, then "make a prompt so
  // the user doesn't get confused as to what he's saving". SAVE AS writes the
  // whole drawing, every level and shelf; SAVE SHELF writes the shelf alone
  // as its SUITE .draft. Looking at a shelf, SAVE AS now asks which, the
  // shelf first (Enter takes it). Not switched silently: on a shelf of
  // PHASE2, a SAVE AS meant for the whole project would then overwrite it
  // with one suite -- the same accident turned round.
  //
  // Asked only where the two differ: a drawing with work on its own floors
  // as well. A suite file opened by itself lives on its shelf, and its
  // whole drawing IS the shelf.
  const saveWhich = (() => {
    const box = document.createElement('div');
    box.id = 'save-which';
    box.dataset.saveWhich = '';
    box.hidden = true;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'What to save');
    box.innerHTML = `
  <div class="promote-card">
    <p><b>SAVE AS</b><br><span data-save-which-said></span></p>
    <div class="promote-row save-which-row">
      <button type="button" id="save-which-shelf" data-save-which-shelf></button>
      <button type="button" id="save-which-whole" data-save-which-whole>SAVE THE WHOLE DRAWING</button>
      <button type="button" id="save-which-cancel" data-save-which-cancel>CANCEL</button>
    </div>
  </div>`;
    document.body.appendChild(box);
    return box;
  })();
  const shelfNow = () => (typeof activeShelfId === 'function' && typeof shelves === 'function'
    ? shelves().find(sh => Number(sh.id) === Number(activeShelfId())) : null);
  const drawingHasFloors = () => (drawing?.walls || []).some(w => Number(w?.levelId) > 0);
  const closeSaveWhich = () => { saveWhich.hidden = true; };
  const askSaveWhich = () => {
    const shelf = shelfNow();
    const name = shelf?.name || 'THIS SHELF';
    saveWhich.querySelector('[data-save-which-said]').textContent =
      `You are looking at the ${name} shelf. Save just that shelf as its own SUITE file, or the whole drawing -- every level and every shelf?`;
    const b = saveWhich.querySelector('[data-save-which-shelf]');
    b.textContent = `SAVE THIS SHELF \u2014 ${name}`;
    saveWhich.hidden = false;
    b.focus();
  };
  saveWhich.querySelector('[data-save-which-shelf]').addEventListener('click', () => {
    closeSaveWhich();
    if (typeof askShelfSuite === 'function') askShelfSuite();
  });
  saveWhich.querySelector('[data-save-which-whole]').addEventListener('click', () => { closeSaveWhich(); openSaveAsCard(); });
  saveWhich.querySelector('[data-save-which-cancel]').addEventListener('click', closeSaveWhich);
  saveWhich.addEventListener('mousedown', e => { saveWhich.dataset.downOn = e.target === saveWhich ? '1' : ''; });
  saveWhich.addEventListener('click', e => { if (e.target === saveWhich && saveWhich.dataset.downOn === '1') closeSaveWhich(); });
  saveWhich.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSaveWhich(); } });
  const openSaveAs = () => {
    if (!drawing) return;
    if (boneyardActive && drawingHasFloors() && shelfNow()) { askSaveWhich(); return; }
    openSaveAsCard();
  };
  const openSaveAsCard = () => {
    if (!drawing || !saveAsBox || !saveAsName) return;
    if (saveAsOwner) saveAsOwner.value = drawing.projectInfo?.client || '';
    if (saveAsAddress) saveAsAddress.value = drawing.projectInfo?.address || '';
    if (saveAsStart) {
      const d = new Date(), two = n => String(n).padStart(2, '0');
      saveAsStart.value = drawing.projectInfo?.startDate || `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
    }
    paintSaveAsFolder();
    saveAsName.value = saveAsGiven = generatedFileName();
    paintSaveAsToll();
    // TOLD ON THE CARD, before the press (jb, 1 Dec 2026).
    if (!holdsLease() && saveAsTollLine) {
      saveAsTollLine.textContent = 'This drawing is open in another tab, so this one cannot save it. Close the other tab first, or press Save here to take it over.';
      saveAsTollLine.dataset.kind = 'error';
    }
    saveAsBox.hidden = false;
    paint();
    // NO OWNER OR ADDRESS YET: the cursor waits in OWNER (jb, 18 Dec 2026),
    // so the first save of a job asks for them by being where the typing
    // goes -- type, Tab, type, Enter, saved. Not required: Enter on the empty
    // boxes saves with the date alone, as before.
    saveAsName.focus();
    // SELECTED, NOT EMPTY. The generated name is the answer most of the time
    // and typing over a selection is one keystroke; an empty box would make
    // the drafter invent a name they did not want to think about.
    saveAsName.select();
    // The file name keeps its selection for a click back into it.
    if (saveAsOwner && saveAsAddress && !saveAsOwner.value.trim() && !saveAsAddress.value.trim()) saveAsOwner.focus();
  };
  const closeSaveAs = () => {
    if (saveAsBox) saveAsBox.hidden = true;
    paint();
  };

  document.getElementById('file-save-as').addEventListener('click', openSaveAs);

  // SAVE AS ZIP COSTS 5 BONES (jb, 19 Nov 2026), refused at fewer, taken
  // once the zip is on the disk, as SAVE AS does.
  const zipToll = () => Number(window.DraftBoneWallet?.COSTS?.saveZip) || 0;
  const zipTollLine = saveAsBox ? saveAsBox.querySelector('[data-save-zip-toll]') : null;
  const paintZipToll = () => {
    const W = window.DraftBoneWallet;
    if (!zipTollLine) return;
    if (!W || !zipToll()) { zipTollLine.textContent = ''; return; }
    const held = W.read().balance;
    const broke = held < zipToll();
    zipTollLine.textContent = broke
      ? `SAVE AS ZIP costs ${W.bonesWord(zipToll())} and you have ${held}. A free bone drips in every hour.`
      : `SAVE AS ZIP: the drawing plus folders of its holograms, underlays, logos and notes. Costs ${W.bonesWord(zipToll())} (you have ${held}).`;
    zipTollLine.dataset.kind = broke ? 'error' : '';
  };
  const zipAffordable = () => {
    const W = window.DraftBoneWallet;
    return !W || !zipToll() || W.read().balance >= zipToll();
  };
  document.getElementById('file-save-as').addEventListener('click', paintZipToll);
  if (saveAsBox && saveAsBox.querySelector('[data-save-as-zip]')) {
    saveAsBox.querySelector('[data-save-as-zip]').addEventListener('click', async () => {
      takeSaveAsProject();
      const typed = saveAsName.value.trim() || generatedFileName();
      const zipName = `${typed.replace(/\.(zip|draft|json|model|plan)$/i, '')}.zip`;
      if (!zipAffordable()) { paintZipToll(); return; }
      if (!holdsLease()) { closeSaveAs(); sayLeaseRefused({ again: 'SAVE AS ZIP' }); return; }
      const handle = await pickSaveTarget(zipName, { zip: true });
      if (handle === 'cancelled') return;
      closeSaveAs();
      lastLocalSave = null;
      if ((await save({ download: zipName, handle, zip: true, tell: 'SAVE AS ZIP' })) && lastLocalSave) {
        if (window.DraftBoneWallet && zipToll()) {
          window.DraftBoneWallet.spend(zipToll());
          window.dispatchEvent(new CustomEvent('draft-bones-changed'));
        }
      }
    });
  }
  if (saveAsBox) {
    saveAsBox.querySelector('[data-save-as-go]').addEventListener('click', async () => {
      takeSaveAsProject();
      const typed = saveAsName.value.trim() || generatedFileName();
      // NO BONE, NO PICKER: the card stays up with the price line in red.
      if (!saveAsAffordable()) { paintSaveAsToll(); return; }
      // NO LEASE, NO PICKER: a file chosen for a save that cannot happen.
      if (!holdsLease()) { closeSaveAs(); sayLeaseRefused({ again: 'SAVE AS' }); return; }
      // The picker first, because the gesture is spent by the first await.
      const handle = await pickSaveTarget(typed);
      // A cancelled dialog leaves the card up: the drafter's typed name is
      // still there and they can press Save again or Cancel themselves.
      // Closing it for them would read as "something went wrong".
      if (handle === 'cancelled') return;
      closeSaveAs();
      lastLocalSave = null;
      if ((await save({ download: typed, handle, tell: 'SAVE AS' })) && lastLocalSave) {
        // PAID ONCE THE FILE IS ON THE DISK.
        if (window.DraftBoneWallet && saveAsToll()) {
          window.DraftBoneWallet.spend(saveAsToll());
          window.dispatchEvent(new CustomEvent('draft-bones-changed'));
        }
        if (window.DraftBackupEmail) {
          window.DraftBackupEmail.offer({ name: lastLocalSave.name,
            blob: new Blob([lastLocalSave.contents], { type: 'application/json' }) });
        }
      }
    });
    saveAsBox.querySelector('[data-save-as-cancel]').addEventListener('click', closeSaveAs);
    [saveAsOwner, saveAsAddress].filter(Boolean).forEach(box => box.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); saveAsBox.querySelector('[data-save-as-go]').click(); }
      else if (event.key === 'Escape') { event.preventDefault(); closeSaveAs(); }
    }));
    saveAsName.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        saveAsBox.querySelector('[data-save-as-go]').click();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeSaveAs();
      }
    });
  }

  // THE LAST THING BETWEEN AN EDIT AND LOSING IT. MODEL.dc.html never needed
  // this: _markUnsaved (MODEL.dc.html:6199) writes on every edit, so there is
  // never a closed tab with work in it. This page saves on a press, which is
  // the right call for a second writer on one file — and it is what puts a
  // drafter one stray Ctrl+W away from a moved corner that never landed.
  //
  // The browser owns the dialog and its wording; a page can only say whether
  // there is something to lose.
  //
  // TWO SPELLINGS, AND ONLY ONE OF THEM IS TESTED HERE. Mutating preventDefault
  // away makes the spec below fail; mutating returnValue away does not — this
  // Chromium reads preventDefault and nothing else. returnValue is the older
  // spelling, kept for the engines that still read only it, and THE SUITE
  // CANNOT PROVE IT DOES ANYTHING, because it runs one engine. Said out loud
  // rather than left as a line that reads as verified: a reader who deletes it
  // will see every test pass.
  //
  // This is the honest minimum, not the answer. The answer is autosave, and
  // autosave here means deciding what happens when this page and MODEL.dc.html
  // both hold the same file — the ifRev refusal in save() above is one half of
  // a story that has not been written yet. Not a rung to take on the way past.
  window.addEventListener('beforeunload', event => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = '';
  });

  // ── the edit lease ──────────────────────────────────────────────────────────
  // RULING-autosave-two-writers.md §2 and §3.1-3.2, rung 3. The broadcast below
  // stops a CLEAN page going stale; this is what happens when two pages are both
  // being edited. It is the only thing in the design that protects work before
  // it is written, and it does not make concurrent editing safe — it makes it
  // refused, visibly, with the loser's work intact.
  const LEASE_SCOPE = 'model';
  // ONE ID PER PAGE INSTANCE, and it is rung 2's `writerId` rather than a second
  // one. A page that ignored its own broadcast under one identity and held the
  // lease under another would have two answers to "is this me".
  const holderId = () => window.SharedFileStore.leaseHolderId();
  let leaseGeneration = null;   // the generation we hold, or null when we do not
  let leaseHolder = null;       // whoever holds it instead, so the banner can say
  let leaseTimer = null;
  // THE LEASE FOLLOWS THE TAB BEING LOOKED AT (jb, 10 Nov). A hidden tab hands
  // its lease back and is "parked": it does not hold it, but nobody else has
  // been named as holding it either, and the banner stays down. Chrome slows a
  // hidden tab's timers to one a minute, so before this a backgrounded tab let
  // its lease expire, any other open tab picked it up, and coming back meant
  // BEING EDITED IN ANOTHER TAB and a dead SAVE -- then TAKE OVER, then the
  // same banner on the other tab. Several tabs open meant it never stopped.
  let leaseParked = false;
  const holdsLease = () => leaseGeneration !== null;

  const paintLease = () => {
    const held = holdsLease();
    // A SYNCHRONOUS BEACON, like data-save-dirty: it flips with the state, where
    // the banner's text lands a frame later.
    document.body.dataset.leaseHeld = held ? '1' : '0';
    // PARKED IS NOT REFUSED. A hidden tab handed its lease back on purpose and
    // is taking it back now; the banner would be a lie for the second or two
    // the hand-off takes, so it stays down until the reclaim has settled.
    const banner = !held && !leaseParked;
    if (leaseBanner) {
      leaseBanner.hidden = !banner;
      // NAMED, as §2 asks — and the holder id is the only name there is. It is
      // not shown, because "w-mf2k3-8ad19c" tells a drafter nothing; it is
      // carried where a second page, and a test, can read WHICH page has it
      // rather than merely that one does.
      if (leaseHolder) leaseBanner.dataset.leaseHolder = leaseHolder;
      else delete leaseBanner.dataset.leaseHolder;
    }
    // THE GUARD'S COPY OF THE SAME NOTE, painted from the same `held` in the
    // same pass. The dialog is a modal in the middle of the screen and the
    // banner is a chip in the corner behind it; a drafter reading the first
    // does not read the second, which is what "nothing is happening" was.
    // One source for both, so there is no state where the corner says the
    // drawing is held and the dialog does not.
    if (fileGuardLease) fileGuardLease.hidden = !banner;
    if (leaseMessage && banner) {
      // WORDED AS BEING EDITED ELSEWHERE, NOT AS EXPIRED (§3.4). An
      // expired-but-unclaimed lease is an absent drafter, not a free lease, and a
      // drafter told "expired" will reasonably assume they may simply carry on.
      leaseMessage.textContent = 'Being edited in another tab';
    }
    // DISABLED, NOT HIDDEN. The ruling leaves this unruled and asks that someone
    // who watches drafters pick it; THIS IS A PICK, NOT A SPECIFICATION. A
    // missing button reads as a broken page, where a dead one says the drafter
    // is looking at the right place and cannot use it yet.
    if (saveButton) saveButton.disabled = !held || !drawing;
  };

  const askForLease = async ({ takeover = false } = {}) => {
    const S = window.SharedFileStore;
    if (!S || !S.claimLease) return false;
    let got;
    try {
      got = await S.claimLease(BUCKET, LEASE_SCOPE, holderId(),
        { ttlMs: S.LEASE_TTL_MS, takeover });
    } catch (error) {
      console.warn('draft: could not reach the edit lease', error);
      return holdsLease();
    }
    if (!got.ok) {
      // WE DO NOT HOLD IT, AND NOTHING OF OURS IS DISCARDED. A dirty page keeps
      // every edit it has; it is simply refused at the store if it tries to
      // write, and the banner tells the drafter why and offers the way out.
      leaseGeneration = null;
      leaseHolder = got.holderId;
      paintLease();
      return false;
    }
    // A GENERATION THAT MOVED WHILE WE WERE AWAY MEANS SOMEBODY HELD THIS IN
    // BETWEEN — we froze, they took it, it came back to us. They may have
    // written, so this page says the same thing rung 2 says when another page
    // writes rather than inventing a fourth kind of notice.
    //
    // A generation that did NOT move is the resume path (§3.4): our own lease
    // expired, nobody took it, nothing happened, and the drafter is told nothing
    // at all. Bump the generation on every re-claim and every woken tab
    // announces a takeover that never occurred.
    const wasTakenOver = leaseGeneration !== null && got.generation !== leaseGeneration;
    leaseGeneration = got.generation;
    leaseHolder = null;
    paintLease();
    if (wasTakenOver && !takeover && elsewhereNote) elsewhereNote.hidden = false;
    return true;
  };

  // Claim the lease and keep it beating: every way boot ends with a drawing
  // on the screen to edit ends here.
  const claimAndKeepLease = async () => {
    await askForLease();
    startLeaseHeartbeat();
  };

  const startLeaseHeartbeat = () => {
    if (leaseTimer) return;
    const S = window.SharedFileStore;
    // It renews while we hold it and acquires when whoever does goes away —
    // expiry with a heartbeat is what stops a closed tab bricking the drawing,
    // and the ruling calls that non-negotiable.
    leaseTimer = setInterval(() => {
      // A HIDDEN TAB DOES NOT BEAT. It handed the lease back when it was
      // hidden, and a beat here would take it straight back from the tab the
      // drafter is actually looking at.
      if (document.visibilityState === 'hidden') return;
      askForLease().catch(error => console.warn('draft: lease heartbeat failed', error));
    }, (S && S.LEASE_HEARTBEAT_MS) || 4000);
  };

  if (takeOverButton) {
    takeOverButton.addEventListener('click', () => {
      // The only thing that may seize a live lease, and only because a person
      // read a banner and pressed it.
      askForLease({ takeover: true })
        .catch(error => console.warn('draft: takeover failed', error));
    });
  }

  // ── the hide-save ───────────────────────────────────────────────────────────
  // RULING-autosave-two-writers.md §3.4, rung 4. AN EXTRA, NOT A MECHANISM.
  // The press is still the only commit point and stays the only commit point.
  // This closes the tab-closed hole MOST OF THE TIME, which is the whole claim
  // and the most that can honestly be claimed: the probe (TTL-MEASUREMENT-MEMO)
  // measured a pagehide IndexedDB write failing to land on a tab reload with no
  // memory pressure at all. It landed on close. So nothing here — no rung, no
  // test, no comment — may assume this ran.
  //
  // TWO LISTENERS, AND NEITHER IS A SUPERSET OF THE OTHER. visibilitychange is
  // what fires when an iPad drafter switches apps or backgrounds the tab;
  // pagehide is what fires on close and on navigation. A page that listened to
  // one of them would miss whichever half of the drafter's day it did not pick.
  //
  // It writes only when it can write CLEANLY, and the three conditions are the
  // press's own: something to save, a lease to save under, a drawing to
  // serialise. A hide-save that fired without the lease would spend a refusal
  // to learn what holdsLease() already knew, exactly as save() says.
  //
  // NO TIMER, AND THAT IS NOT AN OVERSIGHT. Saving on an interval or a debounce
  // is rung 5, and rung 5 is illegal until this page is the sole model writer.
  // A mutation in the rung-4 PR fires this on a timer specifically so the suite
  // can tell the two rungs apart.
  // THE WRITE THE RELEASE WAITS ON. Rung 4 dropped this promise on the floor,
  // which is what left the write and the lease release racing; the release
  // below chains off it.
  let inFlightWrite = null;
  const saveOnHide = () => {
    if (!dirty || !drawing || !holdsLease()) return;
    const write = writeDrawing();
    inFlightWrite = write;
    // NOTHING ON FAILURE, ON PURPOSE. Stale, refused, store unreachable — the
    // page keeps the edit and keeps saying UNSAVED, because markSaved() runs
    // only inside a resolved write. The failure mode of a best-effort save is
    // "the drafter still has their work and can still see it is unsaved", never
    // "the drafter was told it was fine" on the way out the door.
    //
    // SWALLOWED HERE RATHER THAN IN THE STORED PROMISE. `inFlightWrite` keeps
    // the raw write, so the release can tell a failure from a success and
    // still run either way; a pre-caught promise would hide the difference and
    // make a release chained on success alone look correct.
    write.catch(() => {});
  };
  // REGISTERED BEFORE THE LEASE RELEASE BELOW, WHICH BUYS THE CALL ORDER AND
  // NOTHING MORE. Listeners run in registration order, so this handler is
  // CALLED first — but it starts an asynchronous write and returns, so the
  // release listener runs while that write is still in flight. What guarantees
  // the lease is still live when the write reads it is the release awaiting
  // `inFlightWrite`, below; registration order alone never settled a race
  // between two async operations.
  //
  // WHY THIS WAS NOT A BUG BEFORE THE CHAINING, for the record and not as the
  // guarantee: both paths reach IndexedDB through the store's `withDb`, which
  // awaits one cached connection promise, so the write's continuation is queued
  // as a microtask ahead of the release's and its `readwrite` transaction is
  // created first — and IndexedDB serialises overlapping transactions on a
  // store in creation order. True, load-bearing, and two levels below anything
  // this file says. One added `await` before the write's transaction opens, or
  // the re-open branch inside `withDb`, inverts it silently and nothing
  // reports. That is the sentence this comment used to make, and the reason it
  // was replaced rather than softened.
  window.addEventListener('pagehide', saveOnHide);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    saveOnHide();
  });

  // BEST EFFORT, AND NOTHING DEPENDS ON IT (§3.4). The probe found a pagehide
  // IndexedDB write fail to land on a tab reload with no memory pressure at all;
  // the TTL is the real backstop and this only shortens the wait for whoever is
  // next.
  //
  // AFTER THE HIDE-SAVE, AND AFTER IT EITHER WAY. The release is chained on the
  // write's promise SETTLING, not resolving: a write that was refused as stale
  // must still give the lease up, or a failed best-effort save would cost the
  // next drafter the full TTL — a regression traded for nothing. With no write
  // in flight this is exactly what it was.
  //
  // pagehide RELEASES, AND SO DOES visibilitychange-hidden NOW (jb, 10 Nov).
  // The old objection -- a backgrounded iPad tab coming back to a read-only
  // page -- is answered by the reclaim below: a tab that comes back asks for
  // the lease at once, and a lease nobody took in between is granted at the
  // same generation, in silence (§3.4's resume path). Only a tab that is
  // being edited in a window the drafter can SEE at the same time refuses it,
  // and that is the one case the banner was written for.
  const releaseLeaseAfterWrite = () => {
    const S = window.SharedFileStore;
    if (!holdsLease() || !S || !S.releaseLease) return;
    const release = () => S.releaseLease(BUCKET, LEASE_SCOPE, holderId()).catch(() => {});
    if (inFlightWrite) inFlightWrite.then(release, release);
    else release();
  };
  window.addEventListener('pagehide', releaseLeaseAfterWrite);

  // PARK: hand the lease back and forget it. The hide-save above has already
  // captured this generation in its write, so clearing it here cannot cost
  // that write its lease; the release is chained on the same promise it was.
  let reclaimRun = 0;
  const parkLease = () => {
    reclaimRun += 1;
    releaseLeaseAfterWrite();
    leaseParked = true;
    leaseGeneration = null;
    leaseHolder = null;
    paintLease();
  };
  // RECLAIM: ask, and ask again for a few seconds. The tab the drafter just
  // left releases on ITS hidden event, after its own hide-save settles, so the
  // first ask here can land a beat before that release does. The banner stays
  // down for the hand-off and goes up only if the lease is still refused when
  // the asking stops -- somebody really is editing in a visible window.
  const reclaimLease = async () => {
    const run = ++reclaimRun;
    // THE BANNER COMES UP EVEN IF AN ASK NEVER ANSWERS (jb, 1 Dec 2026). The
    // loop below lowers `leaseParked` only once every ask has come back; a
    // claim stuck behind a busy store would leave this tab parked for good,
    // SAVE dead and no banner to say why -- the state jb's screenshot showed.
    setTimeout(() => {
      if (run !== reclaimRun || !leaseParked || document.visibilityState === 'hidden') return;
      leaseParked = false;
      paintLease();
    }, 6000);
    for (const ms of [0, 400, 1200, 2600]) {
      if (ms) await new Promise(resolve => setTimeout(resolve, ms));
      if (run !== reclaimRun || document.visibilityState === 'hidden') return;
      if (await askForLease().catch(() => false)) break;
    }
    if (run !== reclaimRun) return;
    leaseParked = false;
    paintLease();
  };
  document.addEventListener('visibilitychange', () => {
    // Only once the page holds, or has held, a lease: a page still booting
    // has nothing to park and claims on its own when the drawing lands.
    if (!leaseTimer) return;
    if (document.visibilityState === 'hidden') parkLease();
    else reclaimLease().catch(error => console.warn('draft: lease reclaim failed', error));
  });

  // ── the change broadcast ────────────────────────────────────────────────────
  // RULING-autosave-two-writers.md §4, rung 2. This page reads its revision
  // once at load and advances it only by its own save, so before this listener
  // existed a single sheet edit in LAYOUT — a write to a key this page does not
  // touch — refused every save from here until the drafter reloaded, and
  // reloading is what costs them the corner they had not saved.
  //
  // A page that hears the write and re-reads is never stale, so it never has
  // anything to overwrite.
  //
  // Reads overlap: two writes land in quick succession and the second read can
  // resolve first, leaving the older file on screen with the newer revision
  // beside it. A sequence number is the cheapest thing that makes the last
  // change asked for the one that wins.
  let adoptSeq = 0;
  const adoptStore = async () => {
    const mine = ++adoptSeq;
    const at = await window.SharedFileStore.loadSharedFileAt(BUCKET);
    if (mine !== adoptSeq) return;
    // A cleared bucket is not a drawing to adopt. Keeping what is on screen is
    // the safe direction: nothing here can put it back.
    if (!at.file) return;
    if (!(await adoptFile(at.file))) return;
    if (mine !== adoptSeq) return;
    // THE REVISION COMES FROM THE READ, NOT FROM THE MESSAGE. loadSharedFileAt
    // takes the file and the revision in ONE transaction, so they describe one
    // state of the bucket. The message's rev describes the write that woke us,
    // and by the time this read ran a third page may have written again —
    // adopting that number would hand the next save an `ifRev` that does not
    // match the drawing it is about to write.
    storeRev = at.rev;
    // NOT fit(). A reload would re-frame the view; a live adopt must not move
    // the drafter's camera out from under them for someone else's edit.
    paint();
    buildChrome();
    loadUnderlayImages();
  };

  if (window.SharedFileStore?.onBucketChanged) {
    window.SharedFileStore.onBucketChanged(BUCKET, change => {
      // OUR OWN SAVE. The store tells every listener, this page's included, so
      // that "the bucket changed" means one thing regardless of who wrote it.
      // Ignoring our own is this page's decision and this is where it is made:
      // without it, every SAVE would be followed by a re-read that replaces the
      // drawing the undo stack points into, and the drafter's history would go
      // with it.
      if (change.writerId === window.SharedFileStore.writerId) return;
      // Nothing on screen yet — boot failed or the store was empty. There is no
      // drawing to keep current and no camera to preserve; a reload is the
      // honest way back and the notice already says so.
      if (!drawing) return;
      // A DIRTY PAGE RE-READS NOTHING. Not the drawing, not the revision: the
      // next save must still be refused, because this page's copy really is
      // built on an older one and rung 1's refusal is what stands between the
      // drafter and somebody else's work being eaten.
      if (dirty) {
        if (elsewhereNote) elsewhereNote.hidden = false;
        return;
      }
      adoptStore().catch(error => {
        console.warn('draft: could not adopt a change from another page', error);
      });
    });
  }

  // ── THE CONVERTER'S HANDOFF ─────────────────────────────────────────────
  //
  // Movie, 11 Oct, of the DWG -> DXF page: "once the file is converted you
  // ask the user if they would like to open the file in ROUGHDRAFTER". The
  // converter (DXF/) is a separate, GPL program; the two share no code and
  // meet only here, at one IndexedDB slot on this origin that it fills and
  // this page empties. A slot older than ten minutes is a leftover from a
  // tab that never got here, and is dropped rather than opened by surprise.
  const HANDOFF = Object.freeze({ db: 'rd-dxf-handoff', store: 'files', key: 'pending', freshMs: 10 * 60 * 1000 });
  const takeHandoff = () => new Promise(resolve => {
    let open;
    try { open = indexedDB.open(HANDOFF.db, 1); } catch { resolve(null); return; }
    open.onupgradeneeded = () => open.result.createObjectStore(HANDOFF.store);
    open.onerror = () => resolve(null);
    open.onsuccess = () => {
      const tx = open.result.transaction(HANDOFF.store, 'readwrite');
      const store = tx.objectStore(HANDOFF.store);
      const get = store.get(HANDOFF.key);
      get.onsuccess = () => {
        const record = get.result || null;
        store.delete(HANDOFF.key);
        tx.oncomplete = () => { open.result.close(); resolve(record); };
      };
      tx.onerror = () => { open.result.close(); resolve(null); };
    };
  });
  const openHandoff = async () => {
    const record = await takeHandoff();
    if (!record || !record.dxf || !(Date.now() - (record.at || 0) < HANDOFF.freshMs)) {
      showTraceCard('The converted DXF did not arrive \u2014 open the downloaded DXF here instead.');
      return;
    }
    const file = new File([record.dxf], record.name || 'converted.dxf', { type: 'application/dxf' });
    inspectTraceFile(file);
  };

  // THE RECORDER LISTENS FROM HERE ON; it records only while this tab holds
  // the drawing's edit lease, so a second tab never interleaves its presses.
  if (!REPLAY) try {
    window.DraftBuildRecorder?.attach({
      canvas,
      toWorld,
      getView: () => view,
      canRecord: () => { try { return !!drawing && holdsLease(); } catch { return false; } },
      // THE LIGHTS, kept on each session and each video mark so the replay
      // starts with them as the drafter had them (build-recorder.js `li`).
      lights: () => ({ tsquare: !!tsquareOn, protractor: !!protractorOn, foot: !!footOn,
        snap: !!snapOn, track: !!trackOn, step: protractorStep === 30 ? 30 : 45,
        ...(footStepIn === 12 ? {} : { footIn: footStepIn }) }),
    });
  } catch (error) {
    console.warn('MODEL: the build recorder did not attach:', error);
  }
  // ── THE REPLAY'S HANDLES (build-video.js, MAKE VIDEO) ─────────────────
  // In the replay frame only: where a point in feet is on screen, the view a
  // press was made in, a checkpoint drawing, the house picker, and how many
  // of each thing the drawing holds (what a step added, for the caption).
  if (REPLAY) {
    window.DraftReplayHost = Object.freeze({
      ready: () => !!drawing,
      canvas,
      toScreen: (x, z) => toS({ x, z }),
      setView: v => {
        if (!v || !Number.isFinite(v.cx) || !Number.isFinite(v.s)) return;
        const fitW = v.w > 0 ? canvas.clientWidth / v.w : 1;
        const fitH = v.h > 0 ? canvas.clientHeight / v.h : 1;
        view.cx = v.cx;
        view.cz = v.cz;
        view.scale = v.s * Math.min(fitW, fitH);
        paint();
      },
      adoptText: text => adoptAndShow(new File([String(text)], 'replay.draft', { type: 'application/json' })),
      // THE WALLS' ENDS, rounded to the inch: how a test tells the replay drew
      // the same house.
      wallEnds: () => (drawing?.walls || []).map(w => [w.start.x, w.start.z, w.end.x, w.end.z]
        .map(n => Math.round(Number(n) * 12) / 12)),
      board: () => { try { pullUpToWindow(); } catch { /* no board on this page state */ } },
      // A PART PICKS UP WITH THE TOOL THE DRAFTER HAD IN HAND.
      armTool: id => { try { if (id && id !== activeTool) setTool(id); } catch { /* resting tool */ } },
      // AND WITH THE LIGHTS HE HAD ON (jb, 11 Dec 2026: "the lines i drew were
      // straight and they changes to angled lines"). A press on the T-square
      // or the 1' is a toggle, so the replay must start where he started: on
      // this browser's lights as they are today, his first T press turned
      // the T-square OFF. Kept in this frame's store too, so a page the
      // replay leaves and comes back to reads them as his did.
      setLights: li => {
        if (!li || typeof li !== 'object') return;
        try {
          lightInstrument(li.protractor ? 'protractor' : (li.tsquare ? 'tsquare' : null));
          footOn = li.foot !== false;
          footStepIn = FOOT_STEPS_IN.includes(li.footIn) ? li.footIn : 12;
          snapOn = li.snap !== false;
          trackOn = li.track !== false;
          protractorStep = li.step === 30 ? 30 : 45;
          const keep = JSON.parse(localStorage.getItem(SKIN_KEY) || '{}');
          localStorage.setItem(SKIN_KEY, JSON.stringify({ ...keep, tsquare: li.tsquare !== false,
            footLight: footOn, footStepIn, snapLight: snapOn, trackLight: trackOn, protractorStep }));
        } catch { /* the page's own lights stand */ }
        try { stripRefresh(); paint(); } catch { /* painted on the next press */ }
      },
      lights: () => ({ tsquare: !!tsquareOn, protractor: !!protractorOn, foot: !!footOn,
        snap: !!snapOn, track: !!trackOn, step: protractorStep === 30 ? 30 : 45,
        ...(footStepIn === 12 ? {} : { footIn: footStepIn }) }),
      // WHERE THE DRAFTER STANDS, for a part's title: "PART 2 · MAIN FL".
      levelName: () => {
        const cut = activeCut();
        if (cut) return String(cut.name || cut.id || '').toUpperCase();
        const level = (drawing?.levels || []).find(l => Number(l.id) === Number(activeLevelId()));
        return String(level?.name || '').toUpperCase();
      },
      // THE PAGE CAME BACK (a trip to the BONEYARD, PROJECT, a reload): it
      // lands with the sign down, on the level and view its address named.
      settle: q => {
        try { if (!signShut()) setSign(false); } catch { /* no sign */ }
        const asked = new URLSearchParams(String(q || ''));
        const ids = levelIds();
        const wanted = Number(asked.get('level'));
        const level = asked.get('level') !== null && ids.includes(wanted) ? wanted
          : (ids.includes(MAIN_FLOOR_LEVEL_ID) ? MAIN_FLOOR_LEVEL_ID : ids[0]);
        try { if (level != null && level !== activeLevelId()) goToLevel(level); } catch { /* stays */ }
        const viewId = asked.get('view');
        try {
          if (viewId && viewId !== params.get('view')) goToView(viewId);
          else if (!viewId && params.get('view')) { params.delete('view'); syncUrl(); markActiveLayer(); }
        } catch { /* stays */ }
        paint();
      },
      counts: () => {
        const out = {};
        if (!drawing) return out;
        Object.keys(drawing).forEach(key => {
          if (Array.isArray(drawing[key])) out[key] = drawing[key].length;
        });
        const fens = drawing.fenestrations || [];
        out.doors = fens.filter(f => f && f.type === 'door').length;
        out.windows = fens.length - out.doors;
        return out;
      },
    });
  } else {
    // THE DRAWING IN HAND, for MAKE VIDEO's mark: NEW PART ONLY starts here.
    window.DraftVideoSource = Object.freeze({
      drawingText: () => (drawing ? JSON.stringify(serializeDrawing({ trim: false })) : null),
      tool: () => activeTool,
    });
  }
  // EVERY PART IN FIRST (model/01 wholePage): what follows the opening calls
  // into parts that load after this one.
  boot().then(() => wholePage).then(() => {
    // CARRY ON WITH THIS BROWSER'S RECORDING (or start one), measured against
    // the drawing in the store: one MODEL did not save last is taken in as a
    // checkpoint. A start above (NEW, a first blank) has already won.
    if (window.DraftBuildRecorder && drawing && !REPLAY) {
      window.SharedFileStore.loadSharedFileAt(BUCKET)
        .then(at => (at && at.file ? at.file.text() : null))
        .catch(() => null)
        .then(text => window.DraftBuildRecorder.resume(text != null ? text
          : JSON.stringify(serializeDrawing({ trim: false }))))
        .catch(error => console.warn('MODEL: the build recording did not resume:', error));
    }
    // THE TYPE THE FILE CARRIES IS STILL THE ORDER (jb, 13 Nov 2026): a trip
    // to PROJECT, or a reload, no longer forgets the tile that was pressed --
    // and the house drawn before it is still the house in hand. Before the
    // PROJECT order below, which builds on exactly that.
    restorePickFromFile();
    if (adoptHouseInHand() && window.ModelBuild.chosen()?.entry) {
      sayOnStrip(`Press the bone to build your ${window.ModelBuild.chosen().entry.label} on the outline you drew.`);
    }
    const order = projectOrder;
    projectOrder = null;
    if (order) runProjectOrder(order);
    if (wantsHandoffAtBoot) openHandoff();
    // A DETAIL DOUBLE-CLICKED ON A LAYOUT SHEET (model/22).
    if (detailAskedByLayout) editDetailFromLayout();
    // ── THE BOARD ONLY MEETS A BLANK SHEET (Movie, 12 Oct) ────────────────
    //
    // "when the user already have plans in memory in the computer (not a
    // blank screen) when they open the website, lets NOT present them with
    // the AUTOBUILD HOUSE menu, lets just let them work on their existing
    // plan and they can press HOUSE/BONE if thy wish for that menu".
    //
    // THIS NARROWS 15 SEP RATHER THAN UNDOING IT. The board still rises by
    // itself for a drafter who arrives at an empty sheet -- they have nothing
    // to work on, and the board is the thing they came for. What changes is
    // the one who HAS a drawing: the front door used to raise it over their
    // plan, and the bone on the bar is how they ask for it now. The old rule
    // was written when the front door meant "start something"; it also means
    // "come back to what I was doing", and only one of those wants a menu.
    //
    // FROM THE BONEYARD IS NOT THE FRONT DOOR, and still rises either way: an
    // empty shelf is what sent that drafter here to pick a house (Movie, 3
    // Oct), so the board IS the errand whatever is on the sheet.
    //
    // AFTER BOOT, BECAUSE THAT IS WHEN THERE IS A DRAWING TO ASK ABOUT -- see
    // `arrivedFrom`. drawingHasWork() is the same answer NEW uses before it
    // offers to save, so "is there anything here" has one definition.
    if (arrivedFrom === 'boneyard' || (arrivedFrom === 'entry' && !drawingHasWork())) {
      pullUpToWindow();
    }
    // ARRIVING ON SITE IS ARRIVING AT THE QUESTION, however the drafter got
    // there. goToLevel covers the press; this covers the other door -- a
    // reload, a bookmark, or LAYOUT handing the page over with ?level=8 --
    // and has to run after boot, because before it there is no drawing to
    // ask whether a lot is already drawn on.
    paintLotPick();
  });

  // ── WHAT A FAULT REPORT SEES OF THIS PAGE ──────────────────────────────
  // error-report.js (Movie, 6 Nov: "whenever it bugged out it would give me
  // message about sending the report") prints these under APP STATE, and
  // asks `file` ONLY when the drafter ticks INCLUDE MY DRAWING -- the
  // drawing is theirs, so it never goes along by default. Untrimmed, like the
  // HISTORY tab: a report wants the drawing as it stood when it broke.
  if (window.DraftErrorReport) {
    const counts = () => Object.fromEntries(['walls', 'lines', 'floors', 'roofs', 'fenestrations', 'dimensions',
      'outlines', 'shapes', 'stairs', 'notes', 'roomTags', 'columns', 'beams', 'underlays']
      .map(key => [key, Array.isArray(drawing?.[key]) ? drawing[key].length : 0]));
    window.DraftErrorReport.attach({
      state: () => ({
        tool: activeTool,
        level: drawing ? levelName() : '(no drawing yet)',
        levels: (drawing?.levels || []).map(l => `${l.id}:${l.name}`).join(', '),
        counts: counts(),
        'undo steps': undoStack.length,
        'last undo': undoStack.slice(-10).map(step => step.kind),
        'last save': lastLocalSave ? lastLocalSave.name : '(none this session)',
      }),
      file: () => ({
        name: lastLocalSave ? lastLocalSave.name : 'rough-drafter-drawing.draft',
        text: JSON.stringify(serializeDrawing({ trim: false })),
      }),
    });
  }
