// Stored-drawing format: version and the pure readers that turn stored JSON into
// values the Model Space component can trust. Nothing here touches the DOM, the
// file store or component state, so both file loading and undo history use it.
if (!window.DraftDrawingFormat) {
(() => {
  // AN ID THE NEXT ONE CAN FOLLOW (audit 2.4). Every counter in the pages is
  // `highest id + 1`, and at 2**53 - 1 that sum is the same number again --
  // so a hand-edited file carrying an id that large would make the next
  // column, stair or tag collide with it. Such an id is refused on load like
  // any other unusable one; no drawing the app writes comes near it.
  const safeId = id => Number.isSafeInteger(id) && id < Number.MAX_SAFE_INTEGER;
  // Bump when the stored shape changes; loads of any other version are refused.
  const VERSION = 1;
  // How far a LAYOUT viewport window may be trimmed in or grown out off its
  // natural frame, each side, paper inches (see the viewport reader).
  const CROP_LIMIT_IN = 2000;

  // A REAL number, nothing coerced. `Number(value)` turned null, '', [], false
  // and whitespace all into 0, so a coordinate that was missing or damaged did
  // not fail — it quietly became the origin, and the entity loaded in the wrong
  // place with nothing to show for it. A coordinate we cannot read now rejects
  // its entity into `skipped`, which the load message reports.
  const num = value => (typeof value === 'number' && Number.isFinite(value) ? value : null);

  const oneOf = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);
  const positive = (value, fallback) => {
    const parsed = num(value);
    return parsed !== null && parsed > 0 ? parsed : fallback;
  };
  const number = (value, fallback) => num(value) ?? fallback;

  // What a garage's foundation can be, on the outline that draws it:
  // a grade beam hung off grade, a thickened-edge monolithic slab, or a
  // FROST WALL -- concrete on a strip footing at the house's footing depth
  // (Movie, 4 Sep: "same as other concrete walls"). Absent is "not asked":
  // an attached garage has no prompt, and the PROJECT page's GARAGE
  // FOUNDATION cell answers for it (SECTION_TABLE_CHOICES below).
  const GARAGE_FOUNDATIONS = Object.freeze(['gradebeam', 'thickened', 'frostwall']);

  // { ok } when the object is a drawing of this exact version, otherwise a
  // reason: 'version' only for drawings from a newer Draft, 'invalid' for the rest.
  const checkEnvelope = saved => {
    if (!saved || typeof saved !== 'object' || !Array.isArray(saved.levels)) {
      return { ok: false, reason: 'invalid' };
    }
    if (saved.version !== VERSION) {
      return { ok: false, reason: Number(saved.version) > VERSION ? 'version' : 'invalid' };
    }
    return { ok: true, reason: 'loaded' };
  };

  // A point may carry its BUILD HOUSE link: the BONEYARD master point it
  // derived from (srcId) and its offset from that point at generation time.
  const point = value => {
    if (!value) return null;
    const x = num(value.x);
    const z = num(value.z);
    if (x === null || z === null) return null;
    const parsed = { x, y: num(value.y) ?? 0, z };
    const srcId = typeof value.srcId === 'string' ? value.srcId.trim() : '';
    if (srcId) {
      parsed.srcId = srcId;
      parsed.offX = num(value.offX) ?? 0;
      parsed.offZ = num(value.offZ) ?? 0;
    }
    return parsed;
  };

  // A cut's picked headroom colours, kept only as `key -> #rrggbb`.
  const headroomInkSaid = map => {
    if (!map || typeof map !== 'object' || Array.isArray(map)) return {};
    const out = {};
    Object.keys(map).slice(0, 500).forEach(k => {
      const v = map[k];
      if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) && String(k).length < 64) out[String(k)] = v.toLowerCase();
    });
    return Object.keys(out).length ? { headroomInk: out } : {};
  };
  // Their picked LINE and TEXT (jb, 21 Dec 2026), `key -> { matchDims,
  // lineWeight 1-6, matchText, textSize, textAt {up, side} }`, only what
  // makes sense kept.
  const HEADROOM_TEXT_SIZES = [0.5, 0.625, 0.75, 0.875, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const headroomLookSaid = map => {
    if (!map || typeof map !== 'object' || Array.isArray(map)) return {};
    const out = {};
    Object.keys(map).slice(0, 500).forEach(k => {
      const v = map[k];
      if (!v || typeof v !== 'object' || String(k).length >= 64) return;
      const one = {};
      if (v.matchDims === true) one.matchDims = true;
      else if (Number.isInteger(Number(v.lineWeight)) && Number(v.lineWeight) >= 1 && Number(v.lineWeight) <= 6) one.lineWeight = Number(v.lineWeight);
      if (v.matchText === true) one.matchText = true;
      else if (HEADROOM_TEXT_SIZES.includes(Number(v.textSize))) one.textSize = Number(v.textSize);
      const at = v.textAt;
      if (at && typeof at === 'object' && (Number(at.up) || Number(at.side))
        && [at.up, at.side].every(n => n == null || Number.isFinite(Number(n)))) {
        one.textAt = { up: Number(at.up) || 0, side: Number(at.side) || 0 };
      }
      if (Object.keys(one).length) out[String(k)] = one;
    });
    return Object.keys(out).length ? { headroomLook: out } : {};
  };
  const levelId = (value, levelIds) => {
    const id = Number(value);
    return levelIds.has(id) ? id : null;
  };

  // ONE RECORD PER ID, the first one, as cuts() below does. Two levels
  // sharing an id would give every reader two answers to "which level is
  // this item on"; MODEL.dc.html merged them on its own, but LAYOUT and the
  // cut views read this list raw (audit 2.1).
  //
  // EVERY HOUSE HAS A CEILING PLAN (jb, 29 Nov 2026: "add another 'plan' for
  // the ceiling between 2nd floor and roof plan"). Id 6 -- the free slot
  // between 2ND FL (5) and ROOF (7), layer-views.js CEILING_LEVEL_ID -- is
  // put in right under ROOF wherever a drawing has a ROOF and no CEILING,
  // so a file saved before today opens in MODEL with one the same as a new
  // drawing. Never two, never without a ROOF over it.
  //
  // ON MODEL'S LOAD ONLY, NOT IN levels() BELOW. The old page
  // (MODEL.dc.html) keeps its active level as an INDEX into the list, so a
  // level slipped in under ROOF on every read moved it a storey up after a
  // reload (snap-settings.spec.js drew on MAIN FL and came back on 2ND FL).
  // Every other reader skips id 6 as a storey, so a file gains the CEILING
  // the first time MODEL saves it and nothing reads it differently before.
  const CEILING_LEVEL_ID = 6, ROOF_ID = 7;
  // The same on a RAW list (MODEL.html keeps the stored records as they
  // are, key for key): the list back unchanged when it has a CEILING or no
  // ROOF, otherwise a copy with one put in under ROOF.
  const withCeilingLevel = rawLevels => {
    if (!Array.isArray(rawLevels)) return rawLevels;
    const ids = rawLevels.map(level => Number(level && level.id));
    const roofAt = ids.indexOf(ROOF_ID);
    if (roofAt < 0 || ids.includes(CEILING_LEVEL_ID)) return rawLevels;
    const roofElev = num(rawLevels[roofAt].elev) ?? 0;
    const out = rawLevels.slice();
    out.splice(roofAt + 1, 0, { id: CEILING_LEVEL_ID, name: 'CEILING', elev: roofElev, visible: true });
    return out;
  };
  const levels = rawLevels => {
    const seen = new Set();
    const list = (Array.isArray(rawLevels) ? rawLevels : [])
      .filter(level => level && Number.isFinite(Number(level.id)))
      .filter(level => !seen.has(Number(level.id)) && seen.add(Number(level.id)))
      .map(level => ({
        id: Number(level.id),
        name: String(level.name || 'LEVEL').toUpperCase(),
        elev: num(level.elev) ?? 0,
        visible: true,
      }));
    return list;
  };

  // Cuts predating explicit ownership keep a null levelId: two levels can share
  // an elevation, so guessing an owner could delete the wrong section later.
  const cuts = (rawCuts, levelIds) => {
    const seen = new Set();
    return (Array.isArray(rawCuts) ? rawCuts : []).map(cut => {
      const id = Number(cut?.id);
      const startPt = point(cut?.startPt);
      const endPt = point(cut?.endPt);
      const dirX = num(cut?.dirVec?.x);
      const dirZ = num(cut?.dirVec?.z);
      const elev = num(cut?.elev);
      if (!safeId(id) || seen.has(id) || !startPt || !endPt
        || dirX === null || dirZ === null || elev === null) return null;
      const dirLength = Math.hypot(dirX, dirZ);
      if (dirLength < 0.001) return null;
      seen.add(id);
      return {
        id,
        name: String(cut.name || 'SECTION').toUpperCase(),
        startPt: { x: startPt.x, z: startPt.z },
        endPt: { x: endPt.x, z: endPt.z },
        dirVec: { x: dirX / dirLength, z: dirZ / dirLength },
        elev,
        levelId: levelId(cut?.levelId, levelIds),
        // THE HEADROOM DIMENSIONS THE DRAFTER DELETED on this section
        // (jb, 14 Dec 2026), as `stairId:flight` keys.
        ...(Array.isArray(cut?.headroomOff) && cut.headroomOff.length
          ? { headroomOff: [...new Set(cut.headroomOff.map(String))].slice(0, 500) } : {}),
        // THE COLOURS PICKED for its headroom dimensions (jb, 21 Dec 2026),
        // `stairId:flight` -> '#rrggbb'.
        ...headroomInkSaid(cut?.headroomInk),
        // AND THEIR LINE AND TEXT (jb, 21 Dec 2026: MATCH DIMS / MATCH TEXT).
        ...headroomLookSaid(cut?.headroomLook),
      };
    }).filter(Boolean);
  };

  // ── LEVEL LOCKS — the second tier of grouping (board #315) ─────────────
  //
  // The three tiers, and the reason there are three:
  //
  //   items          -> an ASSEMBLY  (one floor, rigid: `groups`)
  //   assemblies     -> a LEVEL LOCK (across floors: here)
  //
  // A lock joins assemblies that must hold the same plan position on
  // different storeys. Its first customer is the dealt washroom, whose 2x6
  // wet wall carries every supply in the room: stack that wall floor to
  // floor and the drain runs straight down. But nothing here knows what a
  // washroom is -- a lock is any set of groups on different levels, which
  // is what the order asked for.
  //
  // MEMBERS ARE GROUP IDS, NOT ITEM IDS. A lock never reaches past the
  // assembly to the walls inside it; moving a member is the assembly's own
  // rigid move, applied to each sibling. One tier per question.
  //
  // BREAKING A LOCK IS AN EXPLICIT ACT and leaves no lock behind, so there
  // is nothing to persist for a broken one -- the same principle as storey
  // detachment in the BONE model. A drag never breaks it and neither does
  // distance; if the drafter has not said so, the lock holds.
  // WHY A DROP REASON, AND NOT JUST A SHORTER LIST. A lock can leave this
  // function for two completely different reasons, and the loader used to
  // count both as file damage:
  //
  //   unreadable  — no id, or an id already used. The FILE is wrong, and the
  //                 drafter should hear about it.
  //   superseded  — the lock is fine; the drawing moved on. Its members were
  //                 deleted, or enough of them were that fewer than two are
  //                 left. That is a DELETION doing exactly what a deletion
  //                 does, and reporting it as "incomplete and could not be
  //                 loaded" accuses the drafter of a broken file over
  //                 geometry they removed on purpose.
  //
  // `drops` is a caller-supplied sink, so the rules stay in one place instead
  // of being re-derived at the call site where they would drift.
  const levelLocks = (rawLocks, groupIds, drops = null) => {
    const known = groupIds instanceof Set ? groupIds : new Set(groupIds || []);
    const seen = new Set();
    const note = (id, reason) => { if (drops) drops.push({ id, reason }); };
    return (Array.isArray(rawLocks) ? rawLocks : []).map(lock => {
      const id = String(lock?.id || '').trim();
      if (!id || seen.has(id)) { note(id || null, 'unreadable'); return null; }
      // Members must be groups that actually survived the load. A group the
      // loader dropped as damaged would otherwise leave a lock pointing at
      // nothing, and a lock with one live member silently stops locking.
      const members = Array.isArray(lock?.members)
        ? [...new Set(lock.members.map(m => String(m || '').trim()).filter(m => known.has(m)))]
        : [];
      // A LOCK OF ONE IS NOT A LOCK. Two members are the minimum that can
      // disagree, so a shorter one is dropped rather than kept as a lock
      // that can never do anything -- which would read, in the file and on
      // screen, exactly like a lock that works.
      if (members.length < 2) { note(id, 'superseded'); return null; }
      seen.add(id);
      return {
        id,
        name: String(lock?.name || 'LEVEL LOCK').trim().toUpperCase() || 'LEVEL LOCK',
        members,
      };
    }).filter(Boolean);
  };

  // WHAT A NORMALISER REFUSED, HANDED BACK RAW. Same shape as levelLocks'
  // `drops` above and for the same stated reason: the rule stays in one place
  // instead of being re-derived at the call site, where it would drift.
  //
  // Two things make the sink the only honest way to ask this question, and a
  // call-site reconstruction wrong in both:
  //
  //   POSITION. The map is 1:1 with the input and the filter happens after, so
  //   a refusal's INDEX is known here and unrecoverable from the filtered
  //   array alone.
  //   CROSS-ITEM STATE. `dimensions` refuses a duplicate id via `seen`. Re-run
  //   on a single item that duplicate PASSES, so a caller re-deriving the
  //   refusals one at a time would classify it as accepted, fail to record it,
  //   and lose it on the next save -- while looking exactly like a caller that
  //   works.
  //
  // Entries are `{ index, item }` with `item` the RAW entry exactly as it
  // arrived. MODEL.html re-emits it unchanged (RULING-a-rejected-item-is-still-
  // the-drafters), so anything normalised or re-keyed here would defeat the
  // point of keeping it.
  const collectRefusals = (raw, mapped, drops) => {
    if (!Array.isArray(drops)) return mapped;
    raw.forEach((item, index) => {
      if (mapped[index] === null) drops.push({ index, item });
    });
    return mapped;
  };

  // ── A DIMENSION CARRIES THE LAYER OF WHAT IT MEASURES ───────────────────
  //
  // auto-dims.js decides this at the push, where it still knows whether a
  // string is the overall, the jogs, or the opening centres. Nothing
  // downstream can re-derive it -- by then every kind is two points and a
  // distance -- so unlike a door (always A-DOOR) or a beam (always S-BEAM),
  // this one has to be STORED. That is why it is read here rather than
  // assigned like the eleven layers above it.
  //
  // THE LIST IS THIS FILE'S OWN, not env.knownLayerIds, and that is the whole
  // point. `lines` takes the known set from its caller, and exactly one page
  // passes one (MODEL.html:16700) -- so a drawing opened in LAYOUT or
  // REALESTATEPLAN has its line layers fall to 'draft' already. A dimension
  // going the same way would strip the tag on precisely the pages this
  // feature exists for: the REAL ESTATE PLAN that wants the footprint and
  // none of the wall runs would quietly get all of them back, and look like
  // it was working. Five fixed ids need no page to supply them.
  //
  // MUST MATCH profile-manager.js's DEFAULT_LAYER_STANDARDS. A dimension
  // tagged with an id the standards table does not carry would have no
  // visibility to read and would always draw -- unswitchable, which is the
  // bug this whole layer set was added to fix. The auto-dims harness holds
  // the two lists against each other so a rename in one fails a check.
  // AND A-DIMS-HAND (18 Oct): the strings a drafter draws by hand with the
  // DIMENSION tool, on their own layer so AUTO and HAND switch apart (Movie:
  // "add a layer for AUTO-dims and then a second for HAND-dims").
  const DIMENSION_UNITS = Object.freeze(['imperial', 'metric', 'both']);
  const DIMENSION_ROUNDS = Object.freeze(['half-down', 'half-up', 'inch-down', 'inch-up',
    'six-down', 'six-up', 'foot-down', 'foot-up']);
  // A DIMENSION'S DIVIDE: a whole number of pieces from 1 (no snap along it)
  // to 100; anything else is no key, which reads as two.
  const DIMENSION_DIVIDE_MAX = 100;
  const dimensionDivide = v => {
    const n = Number(v);
    return Number.isInteger(n) && n >= 1 && n <= DIMENSION_DIVIDE_MAX ? n : null;
  };
  const DIMENSION_LAYERS = Object.freeze([
    'A-DIMS-OVR', 'A-DIMS-EXT', 'A-DIMS-INT', 'A-DIMS-FENS', 'A-DIMS-COLS', 'A-DIMS-HAND',
  ]);

  // A DIMENSION'S OWN TICKS SIZE AND POINTING LINES' LENGTH (jb, 27 Dec
  // 2026), a plan's or a view's: a quarter to four times, kept when not 1.
  const dimensionParts = dimension => {
    const out = {};
    ['tickSize', 'lineLen'].forEach(key => {
      const n = Number(dimension?.[key]);
      if (Number.isFinite(n) && n >= 0.25 && n <= 4 && n !== 1) out[key] = n;
    });
    return out;
  };
  const dimensions = (rawDimensions, levelIds, env = {}) => {
    const seen = new Set();
    const raw = Array.isArray(rawDimensions) ? rawDimensions : [];
    return collectRefusals(raw, raw.map(dimension => {
      const id = Number(dimension?.id);
      const start = point(dimension?.start);
      const end = point(dimension?.end);
      const dimensionLevelId = levelId(dimension?.levelId, levelIds);
      const view = oneOf(dimension?.view, ['plan', 'floor', 'e-power', 'foundation'], null);
      if (!safeId(id) || seen.has(id) || !start || !end || dimensionLevelId == null || !view) return null;
      if (Math.hypot(end.x - start.x, end.z - start.z) < 0.001) return null;
      seen.add(id);
      // NO KEY AT ALL when there is no layer, which is not the same as null
      // and the difference is a failing test. Emitting `layer: null` gave
      // every untagged dimension a key the old page does not write, and
      // write-tier.spec.js compares MODEL.html's save against the save
      // MODEL.dc.html produced -- key for key, on the same drawing. 28 nulls
      // appeared in that diff. The contract it protects is that opening a
      // drawing in the new page and saving it changes NOTHING, and a key
      // nobody asked for is a change.
      //
      // So this follows the rule stated at the top of this file and used
      // three functions up in finishOf: readers normalise, writers never
      // invent. A dimension with a real layer carries it; one without gains
      // nothing. layerShows reads a missing layer exactly as it read null --
      // no standard, so it draws -- which is why the behaviour is identical
      // and only the saved bytes differ.
      const layer = oneOf(dimension?.layer, DIMENSION_LAYERS, null);
      // THE UNITS THIS ONE READS IN (jb, 10 Nov): 'imperial', 'metric' or
      // 'both' on one line. No key follows the drawing's switch. Written
      // only when present, the same rule as `layer`.
      const units = oneOf(dimension?.units, DIMENSION_UNITS, null);
      // ITS FIGURE ROUNDED (jb, 24 Dec 2026): to the 1/2, 1 or 6 inches or
      // the foot, down or up. Written only when present, the same rule as `units`.
      const round = oneOf(dimension?.round, DIMENSION_ROUNDS, null);
      // HOW MANY PIECES ITS SNAPS CUT IT INTO (jb, 10 Nov: "place a
      // 'midpoint snap' on the dimension line ... DEFAULT (2 PIECES) can
      // change to 3, 4, 5, or whatever number ... like a divide type of
      // measurement function"). No key is two pieces, one snap at the
      // middle; written only when present, the same rule as `layer`.
      const divide = dimensionDivide(dimension?.divide);
      // A ROW THE DRAFTER SLID IN OR OUT (Movie, 6 Oct) says where it was
      // first put and how far it has come, so AUTO DIMS run again keeps the
      // move. Written only when present -- the same rule as `layer`.
      const m = dimension?.moved;
      const moved = m && (m.axis === 'x' || m.axis === 'z')
        && Number.isFinite(Number(m.from)) && Number.isFinite(Number(m.by))
        ? { axis: m.axis, from: Number(m.from), by: Number(m.by) } : null;
      // THE CORNER A HAND DIMENSION'S END WAS PUT ON (Movie, 18 Oct: "the
      // dim didn't follow the node it should be linked too"): which wall,
      // which end, and where that corner stood. Written only when present.
      //
      // OR THE DOOR OR WINDOW whose middle dot it was put on (Movie, 20 Oct:
      // "if i move that can the dimension move with it"): the opening's id and
      // where its dot stood.
      //
      // OR ANY OTHER CORNER THE SNAP OFFERS (Movie, 9 Nov: "the dimension to
      // move when the node they are connected to moves"): `{ kind, id, end }`
      // names a line's, beam's, lot's, floor's, roof's or shape's corner, or
      // a column's point -- `end` is 'start' or 'end' for a run, 'point' for
      // a column, and the corner's index for a loop.
      const REF_KINDS = ['line', 'outline', 'floor', 'roof', 'shape', 'beam', 'column', 'hole', 'fixture'];
      const ref = r => {
        if (!r || !Number.isFinite(Number(r.x)) || !Number.isFinite(Number(r.z))) return null;
        // A JAMB of it (jb, 3 Dec 2026): `jamb` 0-3, the corner where one
        // side of the opening meets one face of its wall.
        if (String(r.openingId ?? '').trim()) {
          const jamb = Number(r.jamb);
          return { openingId: String(r.openingId).trim(),
            ...(Number.isInteger(jamb) && jamb >= 0 && jamb <= 3 ? { jamb } : {}), x: Number(r.x), z: Number(r.z) };
        }
        if (String(r.wallId || '').trim() && (r.end === 'start' || r.end === 'end')) {
          return { wallId: String(r.wallId).trim(), end: r.end, x: Number(r.x), z: Number(r.z) };
        }
        if (!REF_KINDS.includes(r.kind) || !String(r.id ?? '').trim()) return null;
        const end = r.end === 'start' || r.end === 'end' || r.end === 'point' ? r.end
          : (Number.isInteger(Number(r.end)) && Number(r.end) >= 0 ? Number(r.end) : null);
        if (end == null) return null;
        return { kind: r.kind, id: String(r.id).trim(), end, x: Number(r.x), z: Number(r.z) };
      };
      const startRef = ref(dimension?.startRef), endRef = ref(dimension?.endRef);
      // ITS TEXT PUT BY HAND (jb, 30 Nov 2026): `textAt: { along, off }` in
      // plan feet from the middle of the drawn line, and its own TEXT SIZE,
      // a quarter to four times. Written only when present.
      const ta = dimension?.textAt;
      const textAt = ta && Number.isFinite(Number(ta.along)) && Number.isFinite(Number(ta.off))
        ? { along: Number(ta.along), off: Number(ta.off) } : null;
      const ts = Number(dimension?.textSize);
      const textSize = Number.isFinite(ts) && ts >= 0.25 && ts <= 4 && ts !== 1 ? ts : null;
      // ITS WORDS (jb, 13 Dec 2026): `<>` the measured figure. Kept when set.
      const words = typeof dimension?.text === 'string' ? dimension.text.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
      return {
        id, start, end, levelId: dimensionLevelId, view,
        ...(layer ? { layer } : {}),
        ...(units ? { units } : {}),
        ...(round ? { round } : {}),
        ...(divide ? { divide } : {}),
        auto: dimension?.auto === true,
        ...(moved ? { moved } : {}),
        ...(startRef ? { startRef } : {}),
        ...(endRef ? { endRef } : {}),
        ...(textAt ? { textAt } : {}),
        ...(textSize ? { textSize } : {}),
        ...dimensionParts(dimension),
        ...(words ? { text: words } : {}),
        // A FLOOR LAYOUT'S OWN BEAM ROW (jb, 15 Dec 2026): the string it lays
        // for the beam holding it up, filed on its own sheet.
        ...(dimension?.framesUnder === true ? { framesUnder: true } : {}),
      };
    }), env.drops).filter(Boolean);
  };

  // ── A WINDOW HEADS OUT AT 7'-0" ──────────────────────────────────────────
  //
  // Movie, 21 Sep: *"on windows the top of the window should be default
  // located 7ft high from the current level floor level (if the window changes
  // size the bottom changes)"*, and on 22 Sep, asked whether windows already
  // drawn should move: *"move to 7ft"*.
  //
  // SO THE HEAD MOVES AND THE WINDOW KEEPS ITS SIZE, which puts the sill
  // wherever it lands. That is his rule the other way up: resizing moves the
  // bottom, so moving the top moves the bottom with it.
  //
  // AND ONLY A HEAD NOBODY CHOSE. He asked for both "move to 7ft" and "use
  // can change window height", and those are only both true if the migration
  // leaves a hand-set head alone -- otherwise it drags an 8'-0" head he typed
  // back to 7'-0" every time the file is opened. A window still sitting at
  // one of the OLD DEFAULTS moves; anything else is his.
  //
  // IDEMPOTENT, so it can live in the reader. Run twice, the second pass
  // finds every window at 7'-0" and matches nothing. That is why it needs no
  // flag on the record to say it has run -- and it needs no VERSION bump
  // either, because the stored SHAPE does not change: sillHeight and
  // headHeight are still both written. A bump would refuse every existing
  // file outright, since checkEnvelope reads an older version as 'invalid'
  // and there is no upgrade path in this module.
  //
  // IT LIVES HERE BECAUSE THIS IS THE GATE EVERY READER GOES THROUGH --
  // MODEL.dc.html, LAYOUT.html and proto/elevation-harness.js all call
  // fenestrations() -- so no page has to remember to apply it. The same
  // reasoning as ROOF_FASCIA_IN below: this is the copy that wins.
  //
  // AND THE NUMBER IS A SECOND COPY ON PURPOSE. geometry-2d.js owns it for
  // the PLACERS, and this module may not read it off `window` -- every table
  // these rules consult is passed in or owned here, because a load-order
  // dependency in the module every page loads first is the trap the module
  // review gate counted thirteen times. So the two are checked against each
  // other instead: proto/window-head-harness.js fails if they drift.
  const WINDOW_HEAD_FT = 7;
  const SUPERSEDED_WINDOW_HEADS_FT = Object.freeze([(6 * 12 + 8) / 12, 6.5]);
  const WINDOW_HEAD_SLACK_FT = 1 / 24;   // half an inch: a stored head is a float

  // Openings anchor to a host wall by id: type decides the CAD layer, offset
  // is the distance from the wall start to the opening centre along the wall.
  // Host-wall existence is the caller's check — walls restore after this runs.
  // ── WHICH CASEMENT A WINDOW IS, AND THE VOCABULARY THAT SAYS SO ──────────
  //
  // Movie, 22 Sep: *"the first one SINGLE CASEMENT, this one DOUBLE
  // CASEMENT"* -- one window with two panes, for the room over the garage.
  //
  // THE VOCABULARY LIVES HERE because this is what a stored record is allowed
  // to say, and this module is the one gate every page reads through. The
  // SIZES live in geometry-2d.js, which is where a placer asks what a window
  // is; this module neither has them nor wants them. That split is the same
  // one BUILD_TYPES keeps, and it is why the head at 7'-0" needed a harness
  // while this does not need a second one: nothing is written twice, the
  // sizes are simply a table geometry-2d keys BY this vocabulary.
  //
  // NOT ON A DOOR. A door has no casement, and a `casement: 'single'` on every
  // door in every file would be a key that means nothing about the thing it
  // is written on.
  // A TRIPLE IS THREE PANES IN ONE FRAME (jb, 27 Nov 2026: "i also will
  // need a TRIPLE option"), the double's natural next step.
  const CASEMENT_TYPES = Object.freeze(['single', 'double', 'triple']);

  // ── WHAT A WINDOW OR DOOR IS MADE OF (jb, 28 Nov 2026) ──────────────────
  //
  // "an option for windows and doors to change the FRAME material/color/
  // thickness and also the MULLION material/color", and "change all windows
  // as one, all doors as one, and then also un'connect' a 'special' door that
  // needs different colors or specs".
  //
  // So the drawing carries MAIN WINDOWS and MAIN DOORS (`openingLook`:
  // { window, door }), the walls' and roofs' MAIN idea, and an opening that
  // has been disconnected carries its own whole record (`look`) and answers
  // to nothing else. Garage overhead doors are DOORS. Every key is optional:
  // a file with none of this reads as white vinyl with a 2" frame, mullions
  // the same as the frame, and each door the colour it has always been.
  //
  //   frameMaterial  one of OPENING_MATERIALS
  //   frameColor     '#rrggbb', or absent for the material's own colour
  //   frameIn        how wide the frame reads from outside, 1" to 6"
  //   mullionMaterial  'same' (as the frame) or one of OPENING_MATERIALS
  //   mullionColor     '#rrggbb', or absent: the frame's colour when the
  //                    material is the same, else that material's own
  //   slabColor      a door's leaf, '#rrggbb'; absent keeps its standard
  const OPENING_MATERIALS = Object.freeze(['vinyl', 'aluminum', 'wood', 'fibreglass', 'steel']);
  const OPENING_MATERIAL_COLOURS = Object.freeze({
    vinyl: '#f4f3ee', aluminum: '#b9bdc1', wood: '#94653c', fibreglass: '#e9e4d6', steel: '#55595d',
  });
  const OPENING_COLOURS = Object.freeze([
    ['white', '#f4f3ee'], ['black', '#26282a'], ['bronze', '#5b4a3a'], ['almond', '#e6dcc4'], ['grey', '#8d9196'],
    // SLATE (jb, 29 Nov 2026: "make them SLATE trim and door"), the HALF
    // GLASS doors' own colour.
    ['slate', '#4a5058'],
  ]);
  const OPENING_FRAME_IN = Object.freeze({ standard: 2, min: 1, max: 6 });
  const OPENING_LOOK_DEFAULTS = Object.freeze({ frameMaterial: 'vinyl', frameIn: 2, mullionMaterial: 'same' });
  const LOOK_HEX = /^#[0-9a-f]{6}$/i;
  // One record, its unknown or broken keys left out (absent = default).
  const openingLookRecord = (raw, kind) => {
    if (!raw || typeof raw !== 'object') return null;
    const out = {};
    if (OPENING_MATERIALS.includes(raw.frameMaterial)) out.frameMaterial = raw.frameMaterial;
    if (LOOK_HEX.test(String(raw.frameColor ?? ''))) out.frameColor = String(raw.frameColor).toLowerCase();
    const inches = Number(raw.frameIn);
    if (Number.isFinite(inches) && inches > 0) {
      out.frameIn = Math.min(OPENING_FRAME_IN.max, Math.max(OPENING_FRAME_IN.min, inches));
    }
    if (kind !== 'door') {
      if (raw.mullionMaterial === 'same' || OPENING_MATERIALS.includes(raw.mullionMaterial)) out.mullionMaterial = raw.mullionMaterial;
      if (LOOK_HEX.test(String(raw.mullionColor ?? ''))) out.mullionColor = String(raw.mullionColor).toLowerCase();
    }
    if (kind === 'door' && LOOK_HEX.test(String(raw.slabColor ?? ''))) out.slabColor = String(raw.slabColor).toLowerCase();
    return out;
  };
  // The drawing's MAIN WINDOWS / MAIN DOORS, or undefined when it has none.
  const openingLook = raw => {
    if (!raw || typeof raw !== 'object') return undefined;
    const out = {};
    ['window', 'door'].forEach(kind => {
      const rec = openingLookRecord(raw[kind], kind);
      if (rec && Object.keys(rec).length) out[kind] = rec;
    });
    return Object.keys(out).length ? out : undefined;
  };
  // THE DOOR COLOURS NOBODY PICKED (jb, 29 Nov 2026): "ext doors slate and
  // slate materials. in doors white", garage overhead doors SLATE, windows
  // white with white frames. Given only when the caller says which side the
  // door is on (`opts.exterior`): an outside door (garage overhead too)
  // wears SLATE leaf and frame, an inside door a WHITE leaf on its white
  // vinyl frame. A colour or frame material picked in MAIN DOORS or on the
  // door itself wins.
  const DOOR_DEFAULT_COLOURS = Object.freeze({ exterior: '#4a5058', interior: '#f4f3ee' });
  // WHAT THIS OPENING WEARS: its own record when it is SPECIAL, else its
  // kind's MAIN, over the defaults -- with every colour worked out.
  const resolveOpeningLook = (main, opening, opts = {}) => {
    const kind = opening?.type === 'door' ? 'door' : 'window';
    const own = opening?.look && typeof opening.look === 'object' ? openingLookRecord(opening.look, kind) : null;
    const base = own || openingLookRecord(main?.[kind], kind) || {};
    const r = { ...OPENING_LOOK_DEFAULTS, ...base };
    const sided = kind === 'door' && typeof opts?.exterior === 'boolean';
    const sideColour = sided ? DOOR_DEFAULT_COLOURS[opts.exterior ? 'exterior' : 'interior'] : null;
    const frameColour = r.frameColor
      || (sided && opts.exterior && !base.frameMaterial ? sideColour : OPENING_MATERIAL_COLOURS[r.frameMaterial]);
    const sameMullion = !r.mullionMaterial || r.mullionMaterial === 'same';
    const mullionMaterial = sameMullion ? r.frameMaterial : r.mullionMaterial;
    const mullionColour = r.mullionColor || (sameMullion ? frameColour : OPENING_MATERIAL_COLOURS[mullionMaterial]);
    return {
      kind, special: !!own,
      frameMaterial: r.frameMaterial, frameColour, frameIn: r.frameIn,
      mullionMaterial, mullionColour,
      slabColour: kind === 'door' ? (r.slabColor || sideColour || null) : null,
    };
  };

  // ── WHAT KIND OF DOOR, AND WHICH WAY IT OPENS ───────────────────────────
  //
  // Movie, 1 Oct: TYPE, STYLE and SIZE -- "GARAGE DOOR (TYPE) OVERHEAD
  // (STYLE) 8ftX8ft (SIZE), EXT DOOR (TYPE) SLIDER (STYLE) 60 (SIZE) ...".
  // The TYPE identifies the door (exterior, interior, garage); the STYLE is
  // how it opens and how it is drawn. The SIZES are geometry-2d.js's, keyed
  // by these words, for the reason the casement sizes are.
  //
  // A GARAGE DOOR IS ALWAYS TYPE garage, STYLE overhead, read off the
  // `garage` flag every page already writes -- so the flag stays the one
  // thing that makes a door a garage door, and these two only name it.
  //
  // A DOOR DRAWN BEFORE THIS EXISTED is style `single` and type null: it has
  // always been drawn as a single swing, and nothing ever said whether it
  // was inside or out, so the reader does not guess. Neither key appears on
  // a window. No version bump: the stored shape only gains optional keys.
  const DOOR_TYPES = Object.freeze(['ext', 'int', 'garage']);
  // A door's LEAF design, when it is not the plain panel (geometry-2d
  // DOOR_LEAF_DESIGNS says what each looks like; proto/door-style-harness
  // keeps the two lists the same).
  const DOOR_LEAF_DESIGNS = Object.freeze(['panel', 'halfglass']);
  // A swinging door's 2D OPEN ANGLE: 0 is shut, 175 is as far as it goes.
  // A door's FROM FLOOR: how far its bottom sits off its floor, feet, up
  // positive, held to four feet either way. Garage doors keep their own rule.
  const DOOR_FROM_FLOOR_MAX_FT = 4;
  const doorFromFloorFt = opening => {
    if (!opening || opening.type !== 'door' || opening.garage === true) return 0;
    const n = Number(opening.fromFloor);
    if (!Number.isFinite(n) || Math.abs(n) < 1 / 96) return 0;
    return Math.min(DOOR_FROM_FLOOR_MAX_FT, Math.max(-DOOR_FROM_FLOOR_MAX_FT, n));
  };
  const DOOR_OPEN_ANGLE_DEFAULT = 90;
  const DOOR_OPEN_ANGLE_MAX = 175;
  const doorOpenAngleDeg = raw => {
    const n = Number(raw);
    if (raw == null || raw === '' || !Number.isFinite(n)) return DOOR_OPEN_ANGLE_DEFAULT;
    return Math.min(DOOR_OPEN_ANGLE_MAX, Math.max(0, n));
  };
  // OPENING (jb, 8 Dec 2026): a doorway with no door in it, its head SQUARE
  // or ROUNDED (`archHead`).
  const DOOR_STYLES = Object.freeze(['single', 'french', 'pocket', 'barn', 'slide', 'bypass', 'garden', 'sidelight', 'opening', 'overhead']);
  // A WINDOW'S SLOPED TOP (jb, 11 Dec 2026; geometry-2d windowRakeOf). Only
  // a SLOPED window carries the keys.
  const windowRakeRecord = (opening, headHeight, sillHeight, shiftFt = 0) => {
    const raw = opening?.rakeLow;
    if (raw == null || raw === '' || !Number.isFinite(Number(raw))) return {};
    const low = Math.min(Number(raw) + (Number(shiftFt) || 0), headHeight);
    if (!(low > sillHeight + 1e-6)) return {};
    return {
      rakeLow: Number(low.toFixed(4)),
      rakeLowEnd: opening?.rakeLowEnd === 'end' ? 'end' : 'start',
      ...(opening?.rakeLock === true ? { rakeLock: true } : {}),
    };
  };
  // A GARDEN DOOR IS ONE UNIT, a leaf beside a fixed window, and `width` is
  // the whole unit; this is the window's share. One missing, or one that
  // leaves the leaf no room, reads as half the unit -- a 60" GARDEN is a
  // 30" door and a 30" window.
  const gardenWindowWidthFt = (raw, width) => {
    const stored = positive(raw, null);
    return stored != null && stored < width - 1 / 12 ? stored : width / 2;
  };

  const elevTagRecord = raw => {
    if (!raw || typeof raw !== 'object') return null;
    const out = {};
    const along = Number(raw.along), up = Number(raw.up), size = Number(raw.size);
    if (Number.isFinite(along) && Math.abs(along) > 1e-6 && Math.abs(along) < 500) out.along = along;
    if (Number.isFinite(up) && Math.abs(up) > 1e-6 && Math.abs(up) < 500) out.up = up;
    if (Number.isFinite(size) && size > 0 && Math.abs(size - 1) > 1e-6) out.size = Math.min(4, Math.max(0.25, size));
    return Object.keys(out).length ? out : null;
  };
  const fenestrations = (rawFenestrations, levelIds) => (Array.isArray(rawFenestrations) ? rawFenestrations : [])
    .map(opening => {
      const wallId = String(opening?.wallId || '').trim();
      const openingLevelId = levelId(opening?.levelId, levelIds);
      const type = oneOf(opening?.type, ['door', 'window'], null);
      const width = positive(opening?.width, null);
      const offset = num(opening?.offset);
      if (!wallId || openingLevelId == null || !type || width == null || offset === null || offset < 0) return null;
      // A WINDOW THAT NEVER HAD A SILL KEEPS THE 3'-0" IT WAS ALWAYS DRAWN AT.
      // The elevations used to read any 0" sill as "unset"; they now take a
      // window's 0" at its word (cut-view.js windowSillFt), so only a record
      // with no number at all is given the old default here.
      const rawSill = opening?.sillHeight;
      const noSill = type === 'window' && (rawSill == null || rawSill === ''
        || !Number.isFinite(Number(rawSill)));
      const storedSill = noSill
        ? (positive(opening?.headHeight, 0) > 3 ? 3 : 0)
        : Math.max(0, number(rawSill, 0));
      const storedHead = positive(opening?.headHeight, null);
      if (storedHead == null || storedHead <= storedSill) return null;
      // THE SIZE IS WHAT SURVIVES, not the sill: a window moved to the new
      // head is the same window, higher. A door never moves -- it stands on
      // the floor, so its head IS its height.
      const superseded = type === 'window' && SUPERSEDED_WINDOW_HEADS_FT
        .some(old => Math.abs(storedHead - old) < WINDOW_HEAD_SLACK_FT);
      const headHeight = superseded ? WINDOW_HEAD_FT : storedHead;
      const sillHeight = superseded
        ? Math.max(0, storedSill + (WINDOW_HEAD_FT - storedHead)) : storedSill;
      const isDoor = type === 'door';
      const isGarage = opening?.garage === true;
      const doorStyle = !isDoor ? null
        : (isGarage ? 'overhead' : oneOf(opening?.doorStyle, DOOR_STYLES.filter(s => s !== 'overhead'), 'single'));
      return {
        id: String(opening?.id || '').trim(),
        wallId,
        levelId: openingLevelId,
        view: oneOf(opening?.view, ['plan', 'foundation'], 'plan'),
        type,
        layer: type === 'door' ? 'A-DOOR' : 'A-GLAZ',
        offset,
        width,
        sillHeight,
        headHeight,
        garage: opening?.garage === true,
        // A WINDOW DRAWN BEFORE THIS EXISTED IS A SINGLE, which is what it
        // has always been drawn as -- so the default is not a guess, it is
        // the shape every existing record already describes. No migration and
        // no version bump: the stored shape only GAINS an optional key, an
        // older reader ignores it and still has a valid window, and a newer
        // reader of an older file falls here.
        casement: type === 'window'
          ? oneOf(opening?.casement, CASEMENT_TYPES, 'single') : null,
        // A SLOPED TOP (jb, 11 Dec 2026): the LOW shoulder `rakeLow` (feet
        // off the floor; headHeight is the high one), which jamb is low along
        // the wall, and LOCK. Moved with the head when an old head was
        // superseded; dropped when it would not stand above the sill.
        ...(type === 'window' ? windowRakeRecord(opening, headHeight, sillHeight, headHeight - storedHead) : {}),
        doorType: !isDoor ? null : (isGarage ? 'garage' : oneOf(opening?.doorType, ['ext', 'int'], null)),
        doorStyle,
        gardenWindowWidth: doorStyle === 'garden' ? gardenWindowWidthFt(opening?.gardenWindowWidth, width) : null,
        // A SIDELIGHT's light width and which side(s) it stands (Movie, 24
        // Oct). Kept as stored; the painters read a light that cannot fit
        // as 14" -- geometry-2d's sidelightPanelsFt is the one rule.
        ...(doorStyle === 'sidelight' ? {
          sidelightWidth: positive(opening?.sidelightWidth, 14 / 12),
          sidelightSides: oneOf(opening?.sidelightSides, ['latch', 'hinge', 'both'], 'latch'),
        } : {}),
        // WHICH WAY IT OPENS. With neither set, the hinge is at the jamb
        // nearer the wall's start and the leaf swings to the left of the
        // wall's direction -- how every door has always been drawn. The
        // pocket, the barn track and a GARDEN's leaf follow the same hinge.
        // A HALF GLASS leaf (jb, 29 Nov 2026), on a plain or SIDELIGHT door
        // only. Absent: the panel leaf every door has always had.
        ...(isDoor && !isGarage && (doorStyle === 'single' || doorStyle === 'sidelight')
          && DOOR_LEAF_DESIGNS.includes(opening?.doorLeaf) && opening.doorLeaf !== 'panel'
          ? { doorLeaf: opening.doorLeaf } : {}),
        // AN OPENING'S HEAD (jb, 8 Dec 2026: "SQUARE arch, rounded arch"):
        // only a ROUNDED one carries the key; absent is SQUARE.
        ...(doorStyle === 'opening' && opening?.archHead === 'round' ? { archHead: 'round' } : {}),
        // A FRENCH pair whose leaves swing opposite ways (jb, 26 Dec 2026),
        // a double egress door. Absent: both swing the one way, as always.
        ...(doorStyle === 'french' && opening?.oppositeSwing === true ? { oppositeSwing: true } : {}),
        hingeFlip: isDoor ? opening?.hingeFlip === true : null,
        swingFlip: isDoor ? opening?.swingFlip === true : null,
        // 2D OPEN ANGLE (jb, 1 Dec 2026: "default 90 as they are" ... "down
        // to 0 closed" ... "lets go 175 fully open"). How far a swinging
        // leaf is drawn open on plan, in degrees. Only a door that changed it
        // carries the key; absent is the 90 every door has always had.
        // FROM FLOOR (jb, 1 Dec 2026: the side door "needs to be down 14"" for
        // a dropped landing -- "default at floor level but can move up and
        // down"). Feet, up positive: the whole door moves, its head with it.
        // Only a door that moved carries the key.
        ...(isDoor && !isGarage && doorFromFloorFt(opening) !== 0
          ? { fromFloor: doorFromFloorFt(opening) } : {}),
        ...(isDoor && !isGarage && doorOpenAngleDeg(opening?.openAngle) !== DOOR_OPEN_ANGLE_DEFAULT
          ? { openAngle: doorOpenAngleDeg(opening.openAngle) } : {}),
        // SHOW HEIGHT (Movie, 24 Oct): the door's mark says its height at the
        // standard 80" too. Only a door that asked carries the key.
        ...(isDoor && opening?.showHeight === true ? { showHeight: true } : {}),
        // Board #169: the bone's own windows carry their provenance so a
        // re-deal knows which are still its to replace. Old drawings have
        // no flag and validate unchanged as the drafter's.
        auto: opening?.auto === true,
        // ITS SIZE TAG ON THE ELEVATIONS, MOVED OR SIZED BY HAND (jb, 4 Dec
        // 2026): `along` feet along the wall and `up` feet from the opening's
        // middle, `size` a multiple of the 9 px tag. Only a tag that was
        // touched carries the key (cut-view.js drawSizeTag).
        ...(elevTagRecord(opening?.elevTag) ? { elevTag: elevTagRecord(opening.elevTag) } : {}),
        // ITS OWN FRAME, MULLION AND COLOURS, when it has been made SPECIAL
        // (see OPENING_MATERIALS). Absent: it wears MAIN WINDOWS / DOORS.
        ...(opening?.look && typeof opening.look === 'object'
          ? { look: openingLookRecord(opening.look, type) } : {}),
      };
    }).filter(Boolean);

  // Fixtures are semantic kitchen / bath / laundry plan symbols hosted on a
  // wall: kind picks the symbol and CAD layer, offset is the distance from the
  // wall start to the fixture centre along the wall, side is which face of the
  // wall the body projects from. Geometry is never stored — it redraws from
  // the current wall, so fixtures ride wall edits. The tub also records its
  // faucet-end wall (endWallId): it fills the alcove between that wall and the
  // next crossing wall, stretching up to 6" past standard before the leftover
  // becomes a deck strip. For the tub, offset is instead the slide gap between
  // the faucet-end wall face and the tub, and dir is which way along the back
  // wall the alcove runs from that face. Host-wall existence is the caller's
  // check.
  // island records a standoff: the clear distance from the host wall face to
  // the island's near edge, so it stands free of the wall but still rides it.
  // The last five are Movie's kitchen pieces (KITCHENITEMS1/2.DXF, 9 Oct).
  const SINK_BOWLS = ['single', 'double', 'right', 'left'];
  // fixture-kinds.js SINK_SIZES_IN, the same four (this file loads alone in
  // the harnesses, so it keeps its own copy).
  const SINK_SIZES_IN = [18, 24, 30, 33];
  const FIXTURE_KINDS = ['cabinet', 'vanity', 'vanitydrawers', 'sink', 'fridge', 'stove', 'dish', 'island', 'pantry', 'sinkbase', 'drawerbase', 'doorbase', 'cornerbase', 'tallcab', 'fridge30', 'washer', 'dryer', 'laundrysink', 'mopsink', 'fireplace', 'pantryshelf', 'closetshelf', 'sidepanel', 'rod', 'toilet', 'tub', 'shower', 'stall', 'closet', 'pedestal', 'pedestal30'];
  // `env.drops` like walls, lines, floors and dimensions: a refused record is
  // REPORTED rather than silently gone. MODEL.html re-emits what it refused
  // on save (withRefused), so without this sink a caller that normalises
  // fixtures would delete a drafter's fixture from the file instead of
  // merely declining to act on it.
  const WOOD_SHELF_KINDS = ['pantryshelf', 'closetshelf'];
  const builtInRecord = (kind, fixture) => {
    const out = {};
    const pos = v => { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) && n > 0 ? n : null; };
    if (WOOD_SHELF_KINDS.includes(kind) && Array.isArray(fixture?.shelves)) {
      const shelves = fixture.shelves.map(raw => {
        const h = pos(raw?.h);
        if (h == null) return null;
        const d = pos(raw?.d);
        return d == null ? { h } : { h, d };
      }).filter(Boolean).sort((p, q) => p.h - q.h);
      if (shelves.length) out.shelves = shelves;
    }
    if ((WOOD_SHELF_KINDS.includes(kind) || kind === 'sidepanel') && pos(fixture?.thick) != null) out.thick = pos(fixture.thick);
    if ((kind === 'closetshelf' || kind === 'rod') && pos(fixture?.rodH) != null) out.rodH = pos(fixture.rodH);
    if (kind === 'closetshelf' && pos(fixture?.rodOff) != null) out.rodOff = pos(fixture.rodOff);
    if (kind === 'closetshelf' && fixture?.rodOn === false) out.rodOn = false;
    if (WOOD_SHELF_KINDS.includes(kind) && fixture?.panelL === true) out.panelL = true;
    if (WOOD_SHELF_KINDS.includes(kind) && fixture?.panelR === true) out.panelR = true;
    // ITS WORDS ON THE PLAN (jb, 24 Dec 2026): on or off when said, and the
    // drafter's own words; no key is fixture-geometry.js builtInText's answer.
    if (WOOD_SHELF_KINDS.includes(kind) && typeof fixture?.textOn === 'boolean') out.textOn = fixture.textOn;
    if (WOOD_SHELF_KINDS.includes(kind) && typeof fixture?.text === 'string' && fixture.text.trim()) out.text = fixture.text.trim().slice(0, 40);
    if (kind === 'pantryshelf' && [1, 2, 3].includes(Number(fixture?.mids))) out.mids = Number(fixture.mids);
    if (kind === 'sidepanel' && pos(fixture?.height) != null) out.height = pos(fixture.height);
    return out;
  };
  const islandRecord = fixture => {
    const out = {};
    const o = fixture?.overhang;
    if (o && typeof o === 'object') {
      const sides = {};
      ['front', 'back', 'left', 'right'].forEach(side => {
        const n = Number(o[side]);
        if (o[side] !== null && o[side] !== '' && Number.isFinite(n) && n >= 0) sides[side] = n;
      });
      if (Object.keys(sides).length) out.overhang = sides;
    }
    if (fixture?.kneeWall === true) out.kneeWall = true;
    if (fixture?.sink === 'double') out.sink = 'double';
    // ITS SINK SLID ALONG (jb, 2 Dec 2026) and SIZED (jb, 8 Dec 2026): feet
    // from the cabinet's middle; the rim in inches, no key AUTO.
    const shift = Number(fixture?.sinkShift);
    if (fixture?.sinkShift != null && fixture.sinkShift !== '' && Number.isFinite(shift) && shift !== 0) out.sinkShift = shift;
    if (SINK_SIZES_IN.includes(Number(fixture?.sinkSize))) out.sinkSize = Number(fixture.sinkSize);
    // A PENINSULA (jb, 8 Dec 2026): the end of its line its corner is at.
    if (fixture?.peninsula === 1 || fixture?.peninsula === -1) out.peninsula = fixture.peninsula;
    return out;
  };
  const fixtures = (rawFixtures, levelIds, env = {}) => collectRefusals(
    Array.isArray(rawFixtures) ? rawFixtures : [],
    (Array.isArray(rawFixtures) ? rawFixtures : [])
    .map(fixture => {
      const wallId = String(fixture?.wallId || '').trim();
      const fixtureLevelId = levelId(fixture?.levelId, levelIds);
      const kind = oneOf(fixture?.kind, FIXTURE_KINDS, null);
      const width = positive(fixture?.width, null);
      const depth = positive(fixture?.depth, null);
      const offset = num(fixture?.offset);
      // A FIXTURE KEPT WHEN ITS WALL WAS DELETED (Movie, 21 Oct: "leave the
      // item and i can either leave it in position or move to attach to a
      // wall in new location"): no wall, and in its place the line its wall
      // stood on (`host`), so it stands and draws exactly where it was.
      const host = (() => {
        const h = fixture?.host;
        const a = point(h?.start), b = point(h?.end);
        if (!a || !b || Math.hypot(b.x - a.x, b.z - a.z) < 1e-6) return null;
        return { id: String(h?.id || '').trim() || 'free', start: { x: a.x, y: 0, z: a.z }, end: { x: b.x, y: 0, z: b.z },
          wallType: String(h?.wallType || '').trim() || 'stud_2x4',
          refLine: ['left', 'right', 'center'].includes(h?.refLine) ? h.refLine : 'center' };
      })();
      if ((!wallId && !host) || fixtureLevelId == null || !kind || width == null || depth == null || offset === null || offset < 0) return null;
      const endWallId = String(fixture?.endWallId || '').trim();
      // A TUB WITHOUT ITS END WALL is a plain tub of its width, on its wall or
      // kept free; one with both is the alcove's. A plain tub on a wall used
      // to be refused here, so MODEL dropped it on the next open while the
      // LAYOUT sheet, reading the file as saved, still drew it (jb, 29 Nov
      // 2026: "there is an extra tub that isn't in model area but shows on
      // construction plan").
      const standoff = num(fixture?.standoff);
      return {
        id: String(fixture?.id || '').trim(),
        wallId: wallId || null,
        ...(wallId ? {} : { host: { ...host, levelId: fixtureLevelId, view: 'plan' } }),
        levelId: fixtureLevelId,
        view: 'plan',
        kind,
        // Casework too: one layer for every fixture (Movie, 1 Oct: "maybe we only need A-FIXT and the CASE stuff can go in there").
        // A file saved with A-CASE reads onto A-FIXT here.
        layer: 'A-FIXT',
        offset,
        width,
        depth,
        side: fixture?.side === -1 ? -1 : 1,
        ...(standoff !== null && standoff > 0 ? { standoff } : {}),
        ...(endWallId ? { endWallId, dir: fixture?.dir === -1 ? -1 : 1 } : {}),
        // A PLAIN TUB FLIPPED END FOR END (jb, 1 Dec 2026): its tap at the
        // near end of its line. No key is the far end, as it always drew.
        ...(kind === 'tub' && !endWallId && fixture?.tapStart === true ? { tapStart: true } : {}),
        // THE CORNER PIECE'S CORNER: which end along its wall stands in it.
        ...(kind === 'cornerbase' ? { corner: fixture?.corner === -1 ? -1 : 1 } : {}),
        // A SINK BASE'S BOWLS (Movie, 24 Oct: "add double sink right bowl
        // option"): 'single', 'double', or 'right' -- a double with the
        // bigger bowl, 60/40, on the right. No key is how it always drew.
        ...((kind === 'sinkbase' || kind === 'sink') && SINK_BOWLS.includes(fixture?.bowls) ? { bowls: fixture.bowls } : {}),
        // A SINK CABINET'S SINK SIZE set by hand (jb, 4 Dec 2026): the rim's
        // width in inches. No key is AUTO, growing with the cabinet.
        ...(kind === 'sinkbase' && SINK_SIZES_IN.includes(Number(fixture?.sinkSize)) ? { sinkSize: Number(fixture.sinkSize) } : {}),
        // A VANITY'S SINK switched from its kind's own (jb, 1 Dec 2026): a
        // VANITY with none, a VANITY DRAWERS with one. No key is the kind's.
        ...((kind === 'vanity' || kind === 'vanitydrawers') && typeof fixture?.sink === 'boolean'
          && fixture.sink !== (kind === 'vanity') ? { sink: fixture.sink } : {}),
        // ITS UPPERS SWITCHED OFF (Movie, 24 Oct: "allow the lower cabinets
        // to turn on or off upper cabinet"). Only OFF is written; no key is ON.
        ...(fixture?.uppers === false ? { uppers: false } : {}),
        // AN ISLAND'S COUNTER (jb, 1 Dec 2026): its overhang past the cabinet
        // on each side, FRONT / BACK / LEFT / RIGHT in feet; the 2x4 PONY
        // WALL behind the cabinet; a double drop-in SINK. No key is how an
        // island always drew (fixture-geometry.js islandOverhang).
        ...(kind === 'island' ? islandRecord(fixture) : {}),
        // A FIREPLACE'S OPENING (the glass, along the wall) and THRESHOLD
        // (the hearth strip in front, 0 for none) -- jb, 27 Nov 2026. No key
        // is the catalogue's 3'-0" and 4".
        ...(kind === 'fireplace' && positive(fixture?.opening, null) != null ? { opening: positive(fixture.opening, null) } : {}),
        ...(kind === 'fireplace' && num(fixture?.hearth) !== null && num(fixture.hearth) >= 0 ? { hearth: num(fixture.hearth) } : {}),
        // ATTACHED BY ITS SIDE (jb, 27 Nov 2026: ATTACH TO BACK / LEFT /
        // RIGHT). Only a side is written; no key is its back.
        ...(fixture?.attach === 'left' || fixture?.attach === 'right' ? { attach: fixture.attach } : {}),
        // THE BUILT-INS' OWN SIZES (jb, 29 Nov 2026), all in feet, each kept
        // only when said -- no key is fixture-geometry.js builtInParts'
        // default. `shelves` is every shelf in a PANTRY or CLOSET SHELF, its
        // top `h` off the floor and, when it has one of its own, its depth
        // `d`; `thick` the board; `rodH` / `rodOff` / `rodOn` the rod (a
        // ROD's distance off the wall is its depth); `height` a SIDE PANEL's.
        ...builtInRecord(kind, fixture),
      };
    }), env.drops).filter(Boolean).map((f, i, list) => islandLineHeal(f, list));

  // A PIECE HELD BY A FREE ISLAND STANDS ON THE ISLAND'S OWN LINE (jb, 9 Dec
  // 2026: "sink still won't push up against the DW" -- "about 5" gap"). A
  // DW dragged inside a free peninsula used to slide its own copy of the
  // island's line rather than its offset, so its offset no longer said where
  // it stood on the island and the sink stopped short of it. Read back onto
  // the island's line, the offset moved by the distance between the two
  // lines' starts along it: it stands and draws exactly where it was.
  const islandLineHeal = (f, list) => {
    if (!f.host || f.kind === 'island' || !/^free:/.test(f.host.id)) return f;
    const island = list.find(o => o.kind === 'island' && o.host && o.host.id === f.host.id
      && String(o.levelId) === String(f.levelId));
    if (!island) return f;
    const a = island.host, b = f.host;
    const len = Math.hypot(a.end.x - a.start.x, a.end.z - a.start.z);
    if (!(len > 1e-9)) return f;
    const ux = (a.end.x - a.start.x) / len, uz = (a.end.z - a.start.z) / len;
    const bl = Math.hypot(b.end.x - b.start.x, b.end.z - b.start.z) || 1;
    // The same way along, on the same line: only then is it the island's.
    if ((b.end.x - b.start.x) / bl * ux + (b.end.z - b.start.z) / bl * uz < 0.999) return f;
    const dx = b.start.x - a.start.x, dz = b.start.z - a.start.z;
    if (Math.abs(dx * uz - dz * ux) > 1e-3) return f;
    const along = dx * ux + dz * uz;
    if (Math.abs(along) < 1e-9 && Math.abs(b.end.x - a.end.x) + Math.abs(b.end.z - a.end.z) < 1e-9) return f;
    return { ...f, offset: f.offset + along, host: { ...a, start: { ...a.start }, end: { ...a.end } } };
  };

  // Surface openings are free-form closed outlines cut from a host floor or
  // roof footprint (stairwells, skylights, chimneys). Host existence is the
  // caller's check — floors and roofs restore before openings resolve. An
  // opening BUILD HOUSE cut for a stair carries that stair's id, so a
  // rebuild knows the stair already has its hole.
  const surfaceOpenings = (rawOpenings, levelIds) => (Array.isArray(rawOpenings) ? rawOpenings : [])
    .map(opening => {
      const openingLevelId = levelId(opening?.levelId, levelIds);
      // 'ground': a hole cut by hand in the GROUND on SITE (ground.js).
      const hostType = oneOf(opening?.hostType, ['floor', 'roof', 'ground'], null);
      const hostId = String(opening?.hostId || '').trim();
      const points = (Array.isArray(opening?.points) ? opening.points : []).map(point).filter(Boolean);
      if (openingLevelId == null || !hostType || !hostId || points.length < 3) return null;
      const stairId = Number(opening?.stairId);
      return {
        id: String(opening?.id || '').trim(),
        hostType,
        hostId,
        points,
        levelId: openingLevelId,
        // A HOLE IS PART OF WHAT IT IS CUT INTO, so it rides its host's layer
        // (Movie, 1 Oct: "i don't think we need A-FL-OPNG its just when the
        // A-FL has a hole in it"; and the roof the same). A file saved with
        // the old A-FL-OPNG / A-ROOF-OPNG reads onto the new ones here.
        layer: hostType === 'roof' ? 'A-ROOF' : hostType === 'ground' ? 'GROUND' : 'A-FL',
        ...(hostType === 'floor' && Number.isInteger(stairId) && stairId > 0 ? { stairId } : {}),
        // ONE HOLE OVER TWO FLIGHTS, a bilevel's: every stair it serves.
        ...(hostType === 'floor' && Array.isArray(opening?.stairIds)
          && opening.stairIds.length > 1
          && opening.stairIds.every(id => Number.isInteger(Number(id)) && Number(id) > 0)
          ? { stairIds: opening.stairIds.map(Number) } : {}),
        // A STAIR'S WELL SHAPED BY HAND (jb, 1 Dec 2026): a change to the
        // stair no longer cuts it fresh over the drafter's edges.
        ...(hostType === 'floor' && opening?.handShaped === true ? { handShaped: true } : {}),
      };
    }).filter(Boolean);

  // Shapes are closed construction outlines owned by a level — drawn by hand
  // or captured from a wall network. They carry no roof or floor semantics;
  // the ROOF and FLOOR commands build their own geometry from a shape. A shape
  // may double as a flooring area: a finish type plus thickness laid over the
  // floor sheathing, saved on A-FL-FLOORING.
  const FLOORING_TYPES = ['hardwood', 'laminate', 'tile', 'carpet'];
  // A ROOM'S FLOORING (Movie, 23 Oct: "it sits 3/8\" above the finished 3/4\"
  // sheathing and is 1/8\" thick so hard to see on the section" -- "always
  // like this"). The two numbers a section needs, in one place; a room tag's
  // flooring stores its TYPE only, never a thickness of its own.
  // The finishes with the word a chip or a label shows for each.
  const FLOORING_FINISHES = Object.freeze(FLOORING_TYPES.map(id => Object.freeze({ id, label: id.toUpperCase() })));
  const ROOM_FLOORING_LIFT_IN = 3 / 8;
  const ROOM_FLOORING_THICK_IN = 1 / 8;
  // Shoelace, in the drawing's own feet: the area a closed loop of {x, z}
  // corners encloses. A crossed loop answers less than it looks; the pages
  // refuse one before it is stored.
  // To a hundredth of a foot, so a 3 ft square is 9 and not 9.000000000000004.
  const loopAreaSqFt = points => Math.round(Math.abs((points || []).reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length];
    return sum + (p.x * q.z - q.x * p.z) / 2;
  }, 0)) * 100) / 100;
  const flooring = raw => {
    const type = oneOf(raw?.type, FLOORING_TYPES, null);
    if (type == null) return null;
    return { type, thicknessIn: positive(raw?.thicknessIn, 3 / 8) };
  };
  // ── walls, lines and floors ────────────────────────────────────────────────
  // The three types MODEL.dc.html has always inflated inline (5241, 5255,
  // 5270). Their FIELD RULES live here so a second page can reuse them; the
  // vertex pooling and the stored-id assignment stay in MODEL, because a
  // pooled vertex is MODEL's own identity mechanism and a reader does not want
  // one. That is the seam: this module decides whether a wall is WELL FORMED,
  // MODEL decides what it is CONNECTED TO.
  //
  // Every table these rules consult is passed in rather than read off `window`.
  // Reading `window.DraftWallTypes` here would put a load-order dependency into
  // the module that every page loads first -- the trap Finding 3 of the module
  // review gate counted thirteen times.

  // A segment is not geometry unless it has two valid ends, a level, and
  // LENGTH. A zero-length segment has no direction, so it cannot be drawn,
  // dimensioned, offset or joined, and it sits invisible in the drawing
  // catching selections. MODEL rejects it on load; so does this.
  // `levelIds` is a SET throughout this module -- levelId() calls .has() on it.
  // Passing an array silently throws at the first item rather than returning
  // nothing, which is at least loud.
  // ── WHAT A WALL WEARS, AND WHETHER THE RECORD OF IT IS WELL FORMED ────
  //
  // Movie, 26 Sep: *"i'd like to make it easy to for instance choose the bottom
  // 3 ft of a certain wall for LEDGESTONE"*. So a wall carries a BASE finish
  // over its whole height and BANDS laid over that base between two heights.
  // What this module owns is whether the stored record is well formed;
  // wall-types.js owns what it MEANS at a height.
  //
  // THE VOCABULARY ARRIVES IN `env`, like the wall types do, for the reason
  // spelled out above: nothing here reads `window.DraftWallTypes`.
  //
  // CONDITIONAL KEYS, NEVER INVENTED -- the same rule `body` and `auto` follow
  // twenty lines down, and here it is load bearing. Every drawing in existence
  // predates these fields. A normaliser that wrote `finish: 'stucco'` onto all
  // of them would turn opening an old file into a migration: every wall
  // rewritten on the next save, and no way afterwards to tell a drafter's
  // stucco from a default one.
  const HEX = /^#[0-9a-f]{6}$/i;
  // ONE SPELLING OF A COLOUR. #rrggbb is what <input type="color"> hands back,
  // and folding the case is what stops #AABBCC and #aabbcc counting as two
  // materials in a legend. Anything else is dropped rather than repaired: a
  // colour is stored today and drawn by nothing -- Movie, 27 Sep, *"we don't
  // have 3d Window yet so COLOR won't show anywhere yet"* -- and a field with
  // no renderer to disagree with is the cheapest possible place to be strict.
  const finishColour = raw => (HEX.test(String(raw ?? '')) ? String(raw).toLowerCase() : null);
  // A WALL PIECE'S PANEL LAYOUT (jb, 6 Dec 2026): rows per storey (1-4,
  // default 2), joint shift dx/dy in feet (within 4 ft), gap shade 0.1-0.9
  // (default 0.6). Departures only; none at all is no key.
  const panelLayoutRecord = raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out = {};
    const rows = Number(raw.rows);
    if ([1, 3, 4].includes(rows)) out.rows = rows;
    ['dx', 'dy'].forEach(k => {
      const v = Number(raw[k]);
      if (Number.isFinite(v) && Math.abs(v) > 1e-4) out[k] = Math.max(-4, Math.min(4, Math.round(v * 9600) / 9600));
    });
    const g = Number(raw.gap);
    if (Number.isFinite(g) && Math.abs(g - 0.6) > 1e-3) out.gap = Math.max(0.1, Math.min(0.9, Math.round(g * 100) / 100));
    return Object.keys(out).length ? out : null;
  };
  // THE NUMBERED FINISH A PIECE WEARS (jb, 6 Dec 2026: FINISH 1, FINISH 2 ...,
  // finish-list.js). A whole number from 1 to 99, or nothing.
  const finishNumber = raw => {
    const n = Number(raw);
    return Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
  };
  // A BAND IS DROPPED, NOT REPAIRED. Each refusal below is a band that claims
  // no wall (a top at or below its bottom) or claims wall that is not there (a
  // bottom below the wall's own). A band is the one record here a drafter
  // produces by DRAGGING, so a malformed one is a gesture that went wrong
  // rather than a file somebody hand-edited -- and the safe answer to a
  // gesture that went wrong is nothing, not a guess at what was meant.
  //
  // DROPPED IS NOT THE SAME AS UNSPOKEN, and for three refusals it was. Movie,
  // 29 Sep: *"NO BAND"* -- a wall he had clad came back bare, and every layer
  // between the file and the screen agreed there was nothing to say. The band
  // is gone from the normalised wall, the WALL is not refused so it never
  // reaches `env.drops`, and the count on the page reads zero. A drafter is
  // left to conclude the drag never took.
  //
  // So each refusal notes itself, and `note` is the same caller-supplied sink
  // `levelLocks` takes and for the reason written there: the rule stays in one
  // place instead of being re-derived at a call site where it would drift.
  // Re-derivation is not merely awkward here, it is WRONG -- `legacy` maps a
  // retired id onto a live one, so a caller re-testing `ids.includes(band
  // .finishId)` by itself would report every pre-27-Sep siding band as a
  // refusal when the normaliser in fact carried all of them through.
  //
  // A REASON, NOT A COUNT. The three are different accidents with different
  // answers -- a finish this build does not have, a band with no bottom, and a
  // band whose top is at or under its own bottom -- and a page that says
  // "1 band dropped" sends the drafter looking at the wrong one.
  //
  // AND A SINK OF ITS OWN, NOT `env.drops`. That array is read back by
  // MODEL.html and RE-EMITTED as whole records by the Write Tier
  // (RULING-a-rejected-item-is-still-the-drafters). A band pushed into it
  // would be written back out as if it were a WALL, and counted in the page's
  // refusal total as one. `env.finishDrops` is separate so the two can never
  // be confused, and so a page that wants neither goes on passing neither.
  const finishBand = (raw, ids, legacy = {}, anchors = [], note = null) => {
    const refuse = reason => { if (note) note(reason); return null; };
    const asked = legacy[raw?.finishId] || raw?.finishId;
    const id = ids.includes(asked) ? asked : null;
    if (!id) return refuse('unknown-finish');
    // ANCHORED TO A NAMED LINE, and an unknown name falls back to the default
    // rather than dropping the band: the anchor says where a band is MEASURED
    // FROM, so a band with a name this build does not know is still a band --
    // it lands in the default place instead of vanishing.
    const anchor = anchors.includes(raw?.anchor) ? raw.anchor : null;
    const toTop = raw?.toTop === true;
    const lo = Number(raw?.lowFt);
    const hi = Number(raw?.highFt);
    if (!Number.isFinite(lo)) return refuse('no-bottom');
    // NEGATIVE IS MEANINGFUL NOW, and this used to refuse it. Every band was
    // measured from a wall's foot, where below the foot was below the wall;
    // measured from a NAMED LINE, a negative is how a band crosses it -- sill
    // less two feet is cladding carried down over the concrete, which is the
    // thing Movie asked for on 27 Sep. What is still refused is a band that
    // claims no wall: a top at or below its own bottom.
    if (!toTop && (!Number.isFinite(hi) || hi <= lo)) return refuse('no-height');
    const bandColor = finishColour(raw?.color);
    // THE SIDE INSETS AND THE CORNER WRAP, all conditional: a band that runs
    // the full width of its wall and turns no corner carries none of them, so
    // the common case stays the three keys it was.
    const inset = key => {
      const n = Number(raw?.[key]);
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    const startFt = inset('startFt');
    const endFt = inset('endFt');
    const wrapFt = inset('wrapFt');
    // AND THE REFUSED LEDGE. Masonry carried up into a window gets a sill
    // ledge drawn under the opening, and Movie asked on 27 Sep for a button
    // that turns it off. It is stored as the REFUSAL rather than as a
    // permission -- `noSillLedge`, present only when set -- because the ledge
    // is what the drawing does by default, and the rule this whole normaliser
    // keeps is that a record holds departures from the default and nothing
    // else. `=== true` for the same reason `toTop` is: a flag that is a
    // gesture's yes-or-no has exactly one true value, so a stray string
    // cannot silently turn a detail off.
    const noSillLedge = raw?.noSillLedge === true;
    const bandNo = finishNumber(raw?.finishNo);
    return { finishId: id,
      ...(bandNo ? { finishNo: bandNo } : {}),
      ...(anchor ? { anchor } : {}),
      lowFt: lo,
      ...(toTop ? { toTop: true } : { highFt: hi }),
      ...(startFt ? { startFt } : {}),
      ...(endFt ? { endFt } : {}),
      ...(wrapFt ? { wrapFt } : {}),
      ...(noSillLedge ? { noSillLedge: true } : {}),
      ...(bandColor ? { color: bandColor } : {}) };
  };
  // NOT SORTED. The list is kept in the order the bands were laid, because
  // that order IS the answer where two of them overlap -- see finishAtFt in
  // wall-types.js. Sorting here would quietly move the decision from what the
  // drafter did last to which band happened to be lower, and leave no gesture
  // at all that produces the other result.
  // AND A RETIRED ID IS MAPPED, NOT DROPPED. `legacy` is the same shape the
  // wall types use two hundred lines up and it is here for the same reason:
  // on 27 Sep the two siding rows swapped places, and without this every wall
  // clad before that came back STUCCO with nothing anywhere saying why.
  const finishOf = (wall, ids, legacy = {}, anchors = [], drops = null) => {
    const asked = legacy[wall?.finish] || wall?.finish;
    const base = ids.includes(asked) ? asked : null;
    const color = finishColour(wall?.finishColor);
    // THE WALL'S OWN ID AND THE BAND'S OWN INDEX travel with each refusal,
    // because neither is recoverable afterwards: the wall keeps no record of a
    // band it lost, and the surviving array has been filtered, so position 2 in
    // it is not position 2 in the file. Same argument `collectRefusals` makes
    // for carrying an index, one collection down.
    const bands = (Array.isArray(wall?.finishBands) ? wall.finishBands : [])
      .map((band, index) => finishBand(band, ids, legacy, anchors,
        Array.isArray(drops)
          // THE RAW BAND, UNTOUCHED, for the same reason `collectRefusals`
          // hands back the raw item: anything normalised on the way into the
          // sink would be a report about a record that does not exist.
          ? reason => drops.push({
            wallId: String(wall?.id || '').trim() || null, index, band, reason })
          : null))
      .filter(Boolean);
    // THE GABLE'S OWN FINISH (jb, 26 Nov 2026): the triangle over this
    // wall's plate as a separate area. Absent = the wall carries on up.
    const askedGable = legacy[wall?.gableFinish] || wall?.gableFinish;
    const gable = ids.includes(askedGable) ? askedGable : null;
    // THE HEEL BAND'S OWN FINISH (jb, 28 Nov 2026): under a raised heel, the
    // strip from the plate (ceiling line) up to the soffit -- on an eave wall
    // the band under the fascia, on a gable wall the rectangle under the
    // triangle. Absent = the same as the wall.
    const askedHeel = legacy[wall?.heelFinish] || wall?.heelFinish;
    const heel = ids.includes(askedHeel) ? askedHeel : null;
    // EACH AREA'S FINISH NUMBER AND COLOUR (jb, 6 Dec 2026, finish-list.js):
    // the number of the FINISH row it wears, and that row's colour for 3D.
    const baseNo = finishNumber(wall?.finishNo);
    const gableNo = gable ? finishNumber(wall?.gableFinishNo) : null;
    const gableColor = gable ? finishColour(wall?.gableColor) : null;
    const heelNo = heel ? finishNumber(wall?.heelFinishNo) : null;
    const heelColor = heel ? finishColour(wall?.heelColor) : null;
    // SPECIAL SHAPES (jb, 27 Nov 2026): a shape of finish drawn on the wall
    // in EXT. FINISH, riding with the wall -- each point `s` feet along it
    // from its start and `h` feet above its floor. Any finish on the wall
    // table, or PFM.
    // A SIDE FACE'S OWN FINISH (jb, 1 Dec 2026): `left` / `right` of the
    // stored line, a whole-face finish. Absent = the wall's own.
    const sides = {};
    ['left', 'right'].forEach(side => {
      const raw = wall?.sideFinishes && typeof wall.sideFinishes === 'object' ? wall.sideFinishes[side] : null;
      const asked = legacy[raw] || raw;
      if (ids.includes(asked)) sides[side] = asked;
    });
    const sideNos = {}, sideColors = {};
    Object.keys(sides).forEach(side => {
      const no = finishNumber(wall?.sideFinishNos?.[side]);
      if (no) sideNos[side] = no;
      const c = finishColour(wall?.sideColors?.[side]);
      if (c) sideColors[side] = c;
    });
    const specials = (Array.isArray(wall?.finishSpecials) ? wall.finishSpecials : []).map(sp => {
      const finishId = legacy[sp?.finishId] || sp?.finishId;
      if (!(ids.includes(finishId) || finishId === 'pfm')) return null;
      const pts = (Array.isArray(sp?.pts) ? sp.pts : [])
        .map(q => ({ s: Number(q?.s), h: Number(q?.h) }))
        .filter(q => Number.isFinite(q.s) && Number.isFinite(q.h));
      if (pts.length < 3) return null;
      const id = String(sp?.id ?? '').trim();
      const spNo = finishNumber(sp?.finishNo);
      const spColor = finishColour(sp?.color);
      return { ...(id ? { id } : {}), finishId, pts,
        ...(spNo ? { finishNo: spNo } : {}), ...(spColor ? { color: spColor } : {}) };
    }).filter(Boolean);
    // PANEL LAYOUT (jb, 6 Dec 2026): the wall piece's panel rows, joint
    // shift and gap shade (wall-types.js normalizePanelLayout).
    // Kept here rather than read off window.DraftWallTypes (see above); the
    // same rule as wall-types.js normalizePanelLayout.
    const panel = panelLayoutRecord(wall?.panelLayout);
    return {
      ...(base ? { finish: base } : {}),
      ...(baseNo ? { finishNo: baseNo } : {}),
      ...(color ? { finishColor: color } : {}),
      ...(bands.length ? { finishBands: bands } : {}),
      ...(gable ? { gableFinish: gable } : {}),
      ...(gableNo ? { gableFinishNo: gableNo } : {}),
      ...(gableColor ? { gableColor } : {}),
      ...(heel ? { heelFinish: heel } : {}),
      ...(heelNo ? { heelFinishNo: heelNo } : {}),
      ...(heelColor ? { heelColor } : {}),
      ...(Object.keys(sides).length ? { sideFinishes: sides } : {}),
      ...(Object.keys(sideNos).length ? { sideFinishNos: sideNos } : {}),
      ...(Object.keys(sideColors).length ? { sideColors } : {}),
      ...(panel ? { panelLayout: panel } : {}),
      ...(specials.length ? { finishSpecials: specials } : {}),
    };
  };

  const segmentCore = (raw, levelIds) => {
    const start = point(raw?.start);
    const end = point(raw?.end);
    const segLevelId = levelId(raw?.levelId, levelIds);
    if (!start || !end || segLevelId == null) return null;
    if (Math.hypot(end.x - start.x, end.z - start.z) < 1e-6) return null;
    return { start, end, levelId: segLevelId };
  };

  const LINE_VIEWS = ['plan', 'floor', 'e-power', 'foundation'];

  const lines = (rawLines, levelIds, env = {}) => {
    const knownLayers = env.knownLayerIds || new Set();
    const raw = Array.isArray(rawLines) ? rawLines : [];
    return collectRefusals(raw, raw.map(line => {
      const core = segmentCore(line, levelIds);
      if (!core) return null;
      const view = LINE_VIEWS.includes(line?.view) ? line.view : 'plan';
      const imported = String(line?.importedFrom ?? '').trim().slice(0, 255);
      return {
        id: String(line?.id || '').trim(),
        ...core,
        view,
        // A known layer name survives the round trip; the e-power view still
        // names its own lines; anything unknown falls to draft -- except on a
        // line brought in from a DXF, which keeps the layer the file gave it
        // (Movie, 9 Oct: TRACE's EDITABLE), so a save and a later DXF export
        // hand it back on the layer it came on.
        layer: knownLayers.has(line?.layer) ? line.layer
          : (imported && String(line?.layer ?? '').trim()) ? String(line.layer).trim().slice(0, 255)
            : (view === 'e-power' ? 'E-POWER' : 'draft'),
        ...(imported ? { importedFrom: imported } : {}),
        bulge: Number.isFinite(Number(line?.bulge)) ? Number(line.bulge) : 0,
        // ITS WEIGHT, COLOUR AND STYLE (Movie, 19 Oct: "for the LINE -- it
        // need some PROPERTIES that can change too"). line-styles.js owns the
        // table; this keeps what it allows and nothing else, so an unknown
        // weight reads as FINE, an unknown style as solid, and a colour that
        // is not a #rrggbb is the skin's own ink (no key written). A line
        // drawn before today carries none of the three and reads exactly as
        // it always drew.
        ...lineStyleFields(line),
        ...drawOrderField(line),
        // A JOIST CALLOUT picked up off a floor (jb, 25 Nov 2026): where it
        // came from, its words, the floor's own words for RESET, and which
        // side of the arrow they sit. Written only on one.
        ...joistField(line?.joist),
      };
    }), env.drops).filter(Boolean);
  };
  const joistField = raw => {
    if (!raw || typeof raw !== 'object') return {};
    const text = v => String(v ?? '').replace(/[\r\n]+/g, ' ').slice(0, 200);
    // A callout picked up before 14 Dec 2026 kept the floor's words with the
    // TJI series in them ("TJI 230 14""). jb: "should only say TJI 14"". The
    // floor's own words lose the series, and so do the callout's words when
    // they were still the floor's; words the drafter typed are left alone.
    const oldTji = /^TJI \d{2,3} (?=\d)/;
    const dropSeries = v => v.replace(oldTji, 'TJI ');
    const rawDefault = text(raw.defaultText);
    const rawText = text(raw.text);
    const defaultText = dropSeries(rawDefault);
    return { joist: {
      seed: String(raw.seed ?? '').slice(0, 80),
      text: rawText === rawDefault ? defaultText : rawText,
      defaultText,
      side: raw.side === 'below' ? 'below' : 'above',
      ...(raw.warn ? { warn: text(raw.warn) } : {}),
    } };
  };
  // BROUGHT TO THE FRONT OR SENT TO THE BACK of the whole drawing (jb, 27 Dec
  // 2026): a line or a shape, by ORDER. Absent, it paints in its kind's slot.
  const drawOrderField = item => (['top', 'bottom'].includes(item?.drawOrder) ? { drawOrder: item.drawOrder } : {});
  const lineStyleFields = line => {
    const LS = (typeof window !== 'undefined' && window.DraftLineStyles) || null;
    const out = {};
    if (LS) {
      if (line?.weight != null && LS.weightOf(line.weight)) out.weight = Number(line.weight);
      if (line?.style != null && LS.styleOf(line.style)) out.style = String(line.style);
      const color = LS.colorHex(line?.color);
      if (color) out.color = color;
      // ARROW ENDS (jb, 16 Nov): written only when there are some.
      if (LS.arrowsId && LS.arrowsId(line?.arrows) !== 'none') out.arrows = LS.arrowsId(line.arrows);
      // A CONSTRUCTION LINE (jb, 14 Dec 2026): drawn in MODEL, left off the
      // CONSTRUCTION LAYOUT sheets. Written only on one.
      if (line?.constructionLine === true) out.constructionLine = true;
      return out;
    }
    // WITHOUT THE TABLE (a harness that loads this file alone): the raw
    // shape, bounded, so the reader never invents a field.
    if (Number.isInteger(Number(line?.weight)) && Number(line.weight) >= 1 && Number(line.weight) <= 6) out.weight = Number(line.weight);
    if (['solid', 'dashed', 'dotdash', 'dotted'].includes(line?.style)) out.style = line.style;
    if (/^#[0-9a-f]{6}$/i.test(String(line?.color ?? ''))) out.color = String(line.color).toLowerCase();
    if (['start', 'end', 'both'].includes(line?.arrows)) out.arrows = line.arrows;
    if (line?.constructionLine === true) out.constructionLine = true;
    return out;
  };

  const WALL_OWN_KEYS = Object.freeze(['wallType', 'baseHeight', 'topHeight', 'offsetFt']);
  const customWidth = value => {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0.5 && n <= 48 ? n : null;
  };
  const userWallTypeId = id => typeof id === 'string' && /^wt_[a-z0-9_-]{1,40}$/i.test(id);
  const wallOwnOf = wall => {
    const list = Array.isArray(wall?.own) ? [...new Set(wall.own.filter(k => WALL_OWN_KEYS.includes(k)))] : [];
    return list.length ? list : null;
  };
  // A PONY WALL'S OWN RECORD (pony-walls.js owns what it may hold; a page
  // without it keeps the same few keys, bounded, so nothing is lost).
  const ponyOf = wall => {
    const raw = wall?.pony;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const P = typeof window !== 'undefined' ? window.DraftPonyWalls : null;
    if (P && typeof P.clean === 'function') return P.clean(raw);
    const out = {};
    if (['manual', 'guard', 'pony'].includes(raw.top)) out.top = raw.top;
    ['stairIn', 'guardIn', 'ponyIn', 'startIn', 'endIn'].forEach(key => {
      const n = Number(raw[key]);
      if (raw[key] !== null && raw[key] !== '' && Number.isFinite(n) && Math.abs(n) <= 240) out[key] = n;
    });
    return out;
  };
  const walls = (rawWalls, levelIds, env = {}) => {
    const types = env.wallTypes || [];
    const legacy = env.legacyWallTypes || {};
    // BOTH SPELLINGS, AND THE PAGES' ONE WINS. This list read
    // ['left', 'centre', 'right'] -- British -- while every page writes and
    // validates 'center' (MODEL.dc.html:2555, and seven `refLine: 'center'`
    // sites). oneOf('center', [...'centre'...], 'left') falls through to the
    // FALLBACK, so the shared normaliser silently moved every centre-
    // referenced wall to its LEFT FACE: half a wall thickness, no error, and
    // MODEL.html reads through here.
    //
    // Latent because nothing generated a centre-referenced wall until board
    // #315's washroom did, and found by the spec that compares this module
    // against the old page field for field.
    //
    // 'centre' stays accepted so an older file still loads, and both answer
    // as 'center' so the two spellings can never mean two places again.
    const refLines = env.refLines || ['left', 'center', 'centre', 'right'];
    const defaultType = env.defaultWallType || 'stud_2x6';
    const defaultTop = env.defaultWallTopFt;
    const raw = Array.isArray(rawWalls) ? rawWalls : [];
    return collectRefusals(raw, raw.map(wall => {
      const core = segmentCore(wall, levelIds);
      if (!core) return null;
      return {
        id: String(wall?.id || '').trim(),
        ...core,
        // TWO COLLAPSES ON ADJACENT LINES, AND ONLY ONE OF THEM IS RIGHT.
        //
        // view folds e-power and floor onto plan, and that is correct: it is
        // the same physical wall seen from different layer sets, so they
        // share a corner and should mitre into one another.
        view: wall?.view === 'foundation' ? 'foundation' : 'plan',
        // body is the opposite. It distinguishes different physical
        // STRUCTURES, so collapsing it merges two buildings. This line used to
        // read `wall?.body === 'garage' ? { body: 'garage' } : {}` -- lifted
        // verbatim from MODEL.dc.html's inline inflation -- which silently
        // dropped every body but one. A shed wall then arrived with no body at
        // all, pooled as house, and would splice onto a house corner: the
        // exact failure geometry-2d's vertex pool exists to prevent.
        //
        // NOT a known-set membership test with a fallback, which is how
        // lines() handles `layer` twenty lines up. That shape is right there
        // and wrong here: an unknown LAYER must land on a real layer or it
        // stops being visible, so a default is a rescue. An unknown BODY has
        // no safe default -- falling back to house is the bug itself. An
        // unrecognised body pooling on its own is the safe direction, because
        // the walls merely stay butt-jointed instead of joining a building
        // they are not part of.
        //
        // Every consumer in the repo tests `=== 'garage'` or `!== 'garage'`
        // and none enumerates a set, so carrying an unknown string past here
        // changes nothing for any of them.
        ...(String(wall?.body ?? '').trim()
          ? { body: String(wall.body).trim() } : {}),
        // CUSTOM WIDTH (jb, 15 Nov 2026): the type is 'custom' and the width
        // rides on the wall. A custom wall with no usable width is no custom
        // wall, and reads as the default type.
        ...(wall?.wallType === 'custom' && customWidth(wall?.widthIn) != null
          ? { wallType: 'custom', widthIn: customWidth(wall.widthIn) }
          // A TYPE THE DRAFTER MADE (jb, 16 Nov 2026): kept by its id when
          // the file carries it, or when the wall still knows its width --
          // a made type is drawn at that width on a page not handed the type.
          : userWallTypeId(wall?.wallType)
              && (types.some(type => type.id === wall.wallType) || customWidth(wall?.widthIn) != null)
            ? { wallType: wall.wallType, ...(customWidth(wall?.widthIn) != null ? { widthIn: customWidth(wall.widthIn) } : {}) }
          : { wallType: types.some(type => type.id === wall?.wallType) ? wall.wallType
            : (legacy[wall?.wallType] || defaultType) }),
        // ITS SLICES TURNED ROUND, outside to the other face (a made type).
        ...(wall?.sliceFlip === true ? { sliceFlip: true } : {}),
        // OFFSET FROM LINE (jb, 16 Nov 2026; wall-types.js wallLineShiftFt):
        // the body stands this far off its stored line. Absent = on it.
        ...(Number.isFinite(Number(wall?.offsetFt)) && Math.abs(Number(wall.offsetFt)) > 1e-9
          ? { offsetFt: Math.max(-20, Math.min(20, Number(wall.offsetFt))) } : {}),
        // THE SETTINGS THIS WALL KEEPS FOR ITSELF against its assembly's MAIN
        // WALLS (jb, 15 Nov 2026), as a roof piece keeps its `own`.
        ...(wallOwnOf(wall) ? { own: wallOwnOf(wall) } : {}),
        baseHeight: number(wall?.baseHeight, 0),
        topHeight: number(wall?.topHeight, defaultTop),
        refLine: (raw => (raw === 'centre' ? 'center' : raw))(oneOf(wall?.refLine, refLines, 'left')),
        // #275: grown interior walls stay auto until the drafter touches them
        // -- regeneration replaces only still-tagged walls.
        ...(wall?.auto === true ? { auto: true } : {}),
        // A PONY WALL (jb, 2 Dec 2026; pony-walls.js): its top set by the
        // stair beside it. Kept when it is an object, its numbers bounded.
        ...(ponyOf(wall) ? { pony: ponyOf(wall) } : {}),
        // A PIECE OF A STEPPED FOUNDATION WALL (jb, 21 Dec 2026;
        // footing-outline.js STEPPED FOUNDATION): bears on a footing of its
        // own whatever its BASE says.
        ...(wall?.fdnStep === true && wall?.view === 'foundation' ? { fdnStep: true } : {}),
        ...(wall?.fdnStep === true && wall?.fdnHung === true && wall?.view === 'foundation' ? { fdnHung: true } : {}),
        // THE ROOF A CAVITY WALL CLOSES IN UNDER (boneyard-edit.js roofHood):
        // the walls an upper roof stands on where it runs out over the main
        // roof, regenerated whenever that roof is pushed -- so they carry the
        // roof's id, and only they are swept.
        ...(String(wall?.hoodOf ?? '').trim() ? { hoodOf: String(wall.hoodOf).trim() } : {}),
        // A BASE FINISH, A COLOUR AND ANY BANDS -- all three conditional, so a
        // wall nobody has clad reads out exactly as it read in.
        ...finishOf(wall, env.finishIds || [], env.legacyFinishes || {},
          env.finishAnchors || [], env.finishDrops),
      };
    }), env.drops).filter(Boolean);
  };

  // A LOOP'S CORNER MAY BEND THE EDGE LEAVING IT (jb, 11 Nov 2026: arcs and
  // circles on the AREA / SHAPE command): the outline's `bulge`, kept when
  // it is a number and dropped otherwise, so a corner with none is the
  // straight corner every shape and floor had before.
  const loopPoint = raw => {
    const parsed = point(raw);
    if (!parsed) return null;
    const bulge = Number(raw?.bulge);
    return Number.isFinite(bulge) && bulge !== 0 ? { ...parsed, bulge } : parsed;
  };
  const floors = (rawFloors, levelIds, env = {}) => ((raw =>
    collectRefusals(raw, raw.map(floor => {
      const floorLevelId = levelId(floor?.levelId, levelIds);
      const points = (Array.isArray(floor?.points) ? floor.points : []).map(loopPoint).filter(Boolean);
      if (floorLevelId == null || points.length < 3) return null;
      return {
        id: String(floor?.id || '').trim(),
        points,
        levelId: floorLevelId,
        // THE FALLBACK IS 'floor', NOT 'plan'. A floor outline's home layer set
        // is FLOOR, or FOUNDATION where it is a slab; it was never a plan-set
        // item. MODEL.html got this wrong in tier 2a and no fixture could catch
        // it, because the old page always writes the field explicitly.
        view: floor?.view === 'foundation' ? 'foundation' : 'floor',
        structure: floor?.structure === 'slab' ? 'slab' : 'floor',
        garage: floor?.garage === true,
        slopeInPerFt: Number(floor?.slopeInPerFt) || 0,
        thickness: positive(floor?.thickness, env.defaultFloorThickness),
        thickenedEdge: floor?.thickenedEdge === true,
        // DECK (jb, 20 Nov 2026): the drafter's word, kept only when said --
        // unset leaves it to where the floor is drawn (geometry-2d deckFloors).
        ...(typeof floor?.deck === 'boolean' ? { deck: floor.deck } : {}),
        // A CANTILEVERED BALCONY (jb, 25 Dec 2026): no beam or posts under it.
        ...(floor?.cantilever === true ? { cantilever: true } : {}),
        ...(Number.isFinite(Number(floor?.deckDropIn)) && floor?.deckDropIn !== null
          && floor?.deckDropIn !== '' && Number(floor.deckDropIn) >= 0
          ? { deckDropIn: Number(floor.deckDropIn) } : {}),
        // DECK SKIRT (jb, 2 Dec 2026, deck-skirt.js): ON, and the ground under it.
        ...(floor?.deckSkirt === true ? { deckSkirt: true } : {}),
        ...(Number.isFinite(Number(floor?.deckSkirtGradeIn)) && floor?.deckSkirtGradeIn !== null
          && floor?.deckSkirtGradeIn !== '' ? { deckSkirtGradeIn: Number(floor.deckSkirtGradeIn) } : {}),
        // DECK FINISHES (jb, 5 Dec 2026, deck-finishes.js): what the walking
        // surface and the sides are and their colours, kept only when picked.
        ...['deckTop', 'deckTopColor', 'deckSide', 'deckSideColor'].reduce((o, k) => (typeof floor?.[k] === 'string'
          && /^(#[0-9a-f]{6}|composite|vinyl|painted)$/i.test(floor[k]) ? { ...o, [k]: floor[k].toLowerCase() } : o), {}),
        assembly: { ...(env.defaultFloorAssembly || {}), ...(floor?.assembly || {}) },
      };
    }), env.drops).filter(Boolean))(Array.isArray(rawFloors) ? rawFloors : []));

  // The eighteen hatches render-2d.js draws and the four linetypes line-styles.js
  // names, spelled here because this module loads before both and a reader
  // that reached across would throw on the Real Estate page, which has no
  // painter.
  const SHAPE_HATCH_IDS = Object.freeze(['black', 'grey', 'lightgrey', 'white', 'transparent', 'dots',
    'siding_h', 'siding_v_bb', 'shake', 'ledgestone', 'ashlar', 'roundstone', 'fieldstone', 'brick', 'conc', 'grass', 'steel_v',
    'diagonal']);
  // THE HATCH'S OWN COLOUR (jb, 20 Dec 2026), a #rrggbb or nothing.
  const shapeHatchColor = raw => {
    const hex = String(raw ?? '').trim();
    return /^#[0-9a-f]{6}$/i.test(hex) ? { hatchColor: hex.toLowerCase() } : {};
  };
  // THE HATCH'S SCALE (jb, 20 Dec 2026): CONC / GRASS cell size times this,
  // 0.1 to 20; 1 or absent is the plain size and writes nothing.
  const shapeHatchScale = raw => {
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 && n !== 1 ? { hatchScale: Math.max(0.1, Math.min(20, n)) } : {};
  };
  const SHAPE_STYLE_IDS = Object.freeze(['solid', 'dashed', 'dotdash', 'dotted']);
  // THE OUTLINE'S WEIGHT AND COLOUR (jb, 21 Dec 2026): `lineWeight` one of
  // line-styles.js's six (1 HAIR .. 6 XTRA-BOLD), `lineColor` a #rrggbb.
  // Absent is the outline every shape had: 1.5 px in the page's shape ink.
  const shapeLineProps = raw => {
    const w = Number(raw?.lineWeight);
    const hex = String(raw?.lineColor ?? '').trim();
    return {
      ...(Number.isInteger(w) && w >= 1 && w <= 6 ? { lineWeight: w } : {}),
      ...(/^#[0-9a-f]{6}$/i.test(hex) ? { lineColor: hex.toLowerCase() } : {}),
    };
  };
  // A TRAY OR A VAULT ON THE CEILING PLAN (jb, 29 Nov 2026: "FLAT, TRAYS,
  // VAULTS" -- "make a shape and allow the user to raise that area for roof
  // truss builtin tray (or lower the outside edges of the area to frame down
  // ceiling) and also will need ability to create vaulted ceilings"). A
  // SHAPE drawn on the CEILING plan carries one:
  //   { kind: 'tray', edges: 'raise', riseIn }        -- the area goes up,
  //                                                     a tray built into the trusses
  //   { kind: 'tray', edges: 'drop', bandIn, dropIn } -- a band round it comes
  //                                                     down, a framed-down ceiling
  //   { kind: 'vault', slope: 'half' | 'follow' }     -- rises from every edge,
  //                                                     half the roof's pitch (scissor
  //                                                     truss) or the roof's own
  //   { kind: 'drop', dropIn }                        -- a BULKHEAD: the area itself
  //                                                     is built down (jb, 30 Nov 2026:
  //                                                     "when he clicks on it fill in the
  //                                                     ceiling and allow him to draw the
  //                                                     tray holes" -- "TRAY up cavity /
  //                                                     BULKHEAD down")
  //   { kind: 'hole' }                                -- a HOLE cut in a bulkhead,
  //                                                     left at the plate
  // FLAT is every other part of the ceiling, at the plate, and has no record.
  // The defaults are jb's: raised 12", a 2'-0" band dropped 12", half pitch.
  const CEILING_KINDS = Object.freeze(['tray', 'vault', 'drop', 'hole']);
  const CEILING_DEFAULTS = Object.freeze({ riseIn: 12, bandIn: 24, dropIn: 12 });
  const ceilingInches = (value, fallback, lo, hi) => {
    const n = Number(value);
    return Number.isFinite(n) && value !== null && value !== '' ? Math.max(lo, Math.min(hi, n)) : fallback;
  };
  // ITS WORDS MOVED AND SIZED BY HAND (jb, 21 Dec 2026: "i'd like to be
  // able to select and move over the TRAY ceiling text" + "change the size
  // of the text ... in OBJ PROP"): tagX / tagZ are feet from the spot the
  // tag picks by itself, so the words ride along when the shape moves;
  // tagSize scales the lettering (1 = as before, carried by no key).
  const ceilingTagKeys = raw => {
    const out = {};
    const x = Number(raw.tagX), z = Number(raw.tagZ), size = Number(raw.tagSize);
    if (Number.isFinite(x) && Number.isFinite(z) && (x || z)) {
      out.tagX = Math.max(-500, Math.min(500, x));
      out.tagZ = Math.max(-500, Math.min(500, z));
    }
    if (Number.isFinite(size) && size > 0 && size !== 1) out.tagSize = Math.max(0.25, Math.min(4, size));
    return out;
  };
  const ceilingSpecOf = raw => {
    if (raw.kind === 'vault') return { kind: 'vault', slope: raw.slope === 'follow' ? 'follow' : 'half' };
    if (raw.kind === 'drop') {
      return { kind: 'drop', dropIn: ceilingInches(raw.dropIn, CEILING_DEFAULTS.dropIn, 1, 48) };
    }
    if (raw.kind === 'hole') return { kind: 'hole' };
    return raw.edges === 'drop'
      ? { kind: 'tray', edges: 'drop',
        bandIn: ceilingInches(raw.bandIn, CEILING_DEFAULTS.bandIn, 6, 96),
        dropIn: ceilingInches(raw.dropIn, CEILING_DEFAULTS.dropIn, 1, 48) }
      : { kind: 'tray', edges: 'raise', riseIn: ceilingInches(raw.riseIn, CEILING_DEFAULTS.riseIn, 1, 48) };
  };
  const ceilingOf = raw => {
    if (!raw || typeof raw !== 'object' || !CEILING_KINDS.includes(raw.kind)) return null;
    return { ...ceilingSpecOf(raw), ...ceilingTagKeys(raw) };
  };
  const shapes = (rawShapes, levelIds, env = {}) => collectRefusals(
    Array.isArray(rawShapes) ? rawShapes : [],
    (Array.isArray(rawShapes) ? rawShapes : [])
    .map(shape => {
      const shapeLevelId = levelId(shape?.levelId, levelIds);
      const points = (Array.isArray(shape?.points) ? shape.points : []).map(loopPoint).filter(Boolean);
      if (shapeLevelId == null || points.length < 3) return null;
      const shapeFlooring = flooring(shape?.flooring);
      return {
        id: String(shape?.id || '').trim(),
        points,
        levelId: shapeLevelId,
        // THE PLAN IT WAS DRAWN ON (jb, 28 Dec 2026). Absent on an area saved
        // before areas were filed, and on a level with one drawing.
        ...(['plan', 'floor', 'foundation'].includes(shape?.view) ? { view: shape.view } : {}),
        sourceLevelId: levelId(shape?.sourceLevelId, levelIds),
        flooring: shapeFlooring,
        // A SECONDARY SUITE'S OUTLINE (Movie, 1 Oct: "the user will need to
        // determine the area by outlining the location of the suite (make a
        // shape and use that shape for the area)"). Its area is the suite's
        // line on the Real Estate plan. Absent unless ticked.
        ...(shape?.suite === true ? { suite: true } : {}),
        // A TRAY OR A VAULT, on the CEILING plan only (ceilingOf above).
        ...(shapeLevelId === CEILING_LEVEL_ID && ceilingOf(shape?.ceiling) ? { ceiling: ceilingOf(shape.ceiling) } : {}),
        // ITS HATCH AND ITS OUTLINE'S LINETYPE (jb, 6 Nov), kept when they
        // name one the painter knows and dropped otherwise: a shape that
        // carries neither draws as every shape did before today.
        // ITS LABEL AND WHETHER ITS AREA IS WRITTEN (jb, 6 Nov: "it will
        // double as area measurement / room label / flooring which can be
        // turned on and off"). Absent means what it meant before: no name,
        // and the area written only on a flooring area.
        ...(String(shape?.label ?? '').trim() ? { label: String(shape.label).trim().slice(0, 60) } : {}),
        ...(typeof shape?.showArea === 'boolean' ? { showArea: shape.showArea } : {}),
        ...(SHAPE_HATCH_IDS.includes(String(shape?.hatch ?? '')) ? { hatch: String(shape.hatch) } : {}),
        ...shapeHatchColor(shape?.hatchColor),
        ...shapeHatchScale(shape?.hatchScale),
        ...(SHAPE_STYLE_IDS.includes(String(shape?.style ?? '')) ? { style: String(shape.style) } : {}),
        ...shapeLineProps(shape),
        ...drawOrderField(shape),
        // NO DRAFT (jb, 6 Nov: "DRAFT or NO DRAFT ... maybe can use the
        // existing layers"): a shape put on the line tool's never-printing
        // layer stays there; every other shape sits on the layer its
        // flooring decides, as before.
        layer: shape?.layer === 'no-draft' ? 'no-draft' : (shapeFlooring ? 'A-FL-FLOORING' : 'SHAPE'),
      };
    }), env.drops).filter(Boolean);

  // Roof footprints are closed outlines owned by a whole level; each footprint
  // segment classifies as EAVE or GABLE, and the overhang / pitch stay clamped
  // to the drafting limits so the stored heel is always derivable.
  // THE FASCIA, AND THE HEEL THAT FOLLOWS FROM IT.
  //
  // 5.5 was a bare literal here and a second `const ROOF_FASCIA_IN = 5.5` in
  // PROJECT.html and cut-view.js. It gets one home in the module that decides
  // what a roof record IS, because this is the copy that wins: roofs() used
  // to write it unconditionally, so a fascia typed anywhere else was replaced
  // on the next load whatever the page believed.
  //
  // AND NOW EACH ROOF MAY WEAR ITS OWN (jb, 13 Nov 2026, off the 1412 Empress
  // drawings: a 10" fascia on the front gable, the standard 5 1/2" elsewhere
  // -- "i will need to add a OBJ / PROP where i can change the fascia height
  // of the induvidual roof peices"). roofs() keeps a typed `fascia` in
  // inches inside the drafting limits; anything else is the standard board,
  // so an old file and a hand-made fixture read as they always did.
  //
  // roofHeelIn came from project-page.js:345, which now delegates here. It is
  // the same arithmetic, moved for the reason level-assembly.js exists: a
  // second copy is free to drift, and proto/section-table-harness.js:204 is
  // the check that would go on passing while the two disagreed. MODEL.html's
  // ROOF panel needs it and cannot afford the PROJECT page's 1855 lines --
  // tests/model-html-tier1.spec.js:244 is the guard that says so, by name.
  const ROOF_FASCIA_IN = 5.5;
  const ROOF_FASCIA_MIN_IN = 1;
  const ROOF_FASCIA_MAX_IN = 24;
  const roofFasciaIn = value => {
    const n = Number(value);
    return Number.isFinite(n) && n >= ROOF_FASCIA_MIN_IN && n <= ROOF_FASCIA_MAX_IN ? n : ROOF_FASCIA_IN;
  };
  const roofHeelIn = (fasciaIn, overhangFt, pitch) => fasciaIn + overhangFt * pitch;
  // RAISE HEEL FOR THE WHOLE ROOF (jb, 28 Nov 2026): `roof.heelIn`, inches,
  // lifts (+) or drops (-) the whole roof. Up to 48". Down only as far as
  // keeps the standard 5 1/2" heel at the wall line on every eave: the rise
  // over the smallest eave overhang (jb: "at 0 overhang / 5.5" roof heel -
  // 0 might be the bottom"; with an 8 ft eave "the user can adjust down
  // alot before the top chord would hit the ceiling").
  const ROOF_HEEL_RAISE_MAX_IN = 48;
  const roofHeelDropLimitIn = roof => {
    const pts = Array.isArray(roof?.points) ? roof.points : [];
    const pitch = Math.max(0, Number(roof?.pitch) || 0);
    let least = Infinity;
    pts.forEach((_, i) => {
      const kind = roof?.edges?.[i];
      if (kind === 'gable' || kind === 'sloped' || kind === 'joint' || kind === 'flush') return;
      const own = Array.isArray(roof?.edgeOverhang) ? Number(roof.edgeOverhang[i]) : NaN;
      const over = Number.isFinite(own) ? own : (Number.isFinite(Number(roof?.overhang)) ? Number(roof.overhang) : 0);
      least = Math.min(least, Math.max(0, over) * pitch);
    });
    return Number.isFinite(least) ? least : 0;
  };
  const clampRoofHeelIn = (roof, value) => {
    const v = Number(value);
    if (!Number.isFinite(v)) return 0;
    return Math.min(ROOF_HEEL_RAISE_MAX_IN, Math.max(-roofHeelDropLimitIn(roof), v));
  };

  // ── WHAT A ROOF WEARS, AND HOW ITS GABLE ENDS ──────────────────────────
  //
  // Movie, 27 Sep: *"we should make a special ROOF area with the roof corners
  // in there and the ROOFING TYPE"*, and on the corners: *"allow them to change
  // each iduvidually, don't worry about changing all"*.
  //
  // BOTH ARE CONDITIONAL KEYS, which is this normaliser's standing rule: a
  // record holds departures from the default and nothing else. A roof with no
  // `roofing` is asphalt because asphalt is the default, and a roof with no
  // `gableCorner` follows the office standard -- and that second one is the
  // whole of what "individually" means, so it has to stay distinguishable from
  // a roof set to the same style the office happens to say today.
  //
  // `env` CARRIES THE VOCABULARIES rather than this file importing them, the
  // way the wall normaliser takes its finish ids: drawing-format knows record
  // SHAPES and roof-types.js and profile-manager.js own the words. A caller
  // that passes neither gets a roof with neither key, which is the same trap
  // the finish page fell into -- so every call site names them.
  const ROOF_OVERHANG_MAX_FT = 10;
  // geometry-2d loads after this file on every page but MODEL; it is asked
  // for at open time, and a page without it reads the kinds as written.
  const gableJogKinds = (points, kinds) => {
    const G = (typeof window !== 'undefined' && window.DraftGeometry2D) || null;
    return G && typeof G.gableJogKinds === 'function' ? G.gableJogKinds(points, kinds) : kinds;
  };
  const roofs = (rawRoofs, levelIds, env = {}) => (Array.isArray(rawRoofs) ? rawRoofs : [])
    .map(roof => {
      const roofLevelId = levelId(roof?.levelId, levelIds);
      const points = (Array.isArray(roof?.points) ? roof.points : []).map(point).filter(Boolean);
      if (roofLevelId == null || points.length < 3) return null;
      return {
        id: String(roof?.id || '').trim(),
        points,
        levelId: roofLevelId,
        sourceLevelId: levelId(roof?.sourceLevelId, levelIds),
        sourceShapeId: String(roof?.sourceShapeId || '').trim() || null,
        // THE STOREY A ROOF WAS DRAWN ON BY HAND (Movie, 21 Oct: a lower roof
        // drawn on the 2nd floor that shows "on the 2nd FLoor PLAN and on the
        // ROOF plan"). It bears on `sourceLevelId`, the storey under it.
        // Absent on every roof the build cut.
        ...(levelId(roof?.drawnOn, levelIds) != null ? { drawnOn: levelId(roof.drawnOn, levelIds) } : {}),
        // A STEP BETWEEN TWO GABLES IS A GABLE (jb, 13 Nov 2026; geometry-2d
        // gableJogKinds): healed as the file opens, so a roof saved with a
        // one-foot eave between its gable pieces never raises a plane off it.
        edges: gableJogKinds(points, points.map((_, index) =>
          // SLOPED (18 Oct): the planes kept, cut off along the edge.
          // JOINT (jb, 13 Nov): the edge a busted roof's piece shares with
          // the piece next door -- a hip, valley or ridge -- or an edge laid
          // against a wall by hand: it holds the plane like a gable and the
          // elevations draw no fascia, rake or gable wall under it.
          (Array.isArray(roof?.edges)
            && (roof.edges[index] === 'gable' || roof.edges[index] === 'sloped' || roof.edges[index] === 'joint')
            ? roof.edges[index] : 'eave'))),
        // TEN FEET, not six (Movie, 18 Oct: North Point's main eave is 8').
        overhang: Math.min(ROOF_OVERHANG_MAX_FT, Math.max(0, number(roof?.overhang, 2))),
        // PER EDGE, WHEN THE WRITER KNEW. `overhang` is one number for the
        // whole roof and was the whole truth until a roof carried a flush
        // gable and a raked one at once; `raiseRoofOver` works the array out
        // to cut the footprint and now keeps it. Dropped unless it matches
        // the ring exactly -- a short or long array would be read positionally
        // against the wrong edges, and an absent one simply means "uniform",
        // which every file written before today means.
        //
        // AND A BAD ENTRY FALLS BACK TO THE ROOF'S OWN OVERHANG, not to
        // zero. Zero is not a neutral default here -- it is the word FLUSH,
        // and a flush edge draws no gable wall line at all, so a single
        // unreadable number would silently delete a line from the drawing.
        // Falling back to the one figure the roof has always carried leaves
        // that edge drawn exactly as it was before this field existed.
        ...(Array.isArray(roof?.edgeOverhang) && roof.edgeOverhang.length === points.length
          ? { edgeOverhang: roof.edgeOverhang.map(value =>
            Math.min(ROOF_OVERHANG_MAX_FT, Math.max(0, number(value, number(roof?.overhang, 2))))) }
          : {}),
        // A RAISED HEEL PER EDGE, inches (Movie, 28 Oct). Kept only when it
        // matches the ring and lifts something; 0 to 48", a bad entry is 0.
        ...((() => {
          const heel = Array.isArray(roof?.edgeHeelIn) && roof.edgeHeelIn.length === points.length
            ? roof.edgeHeelIn.map(value => Math.min(48, Math.max(0, number(value, 0)))) : null;
          return heel && heel.some(v => v > 0) ? { edgeHeelIn: heel } : {};
        })()),
        // GABLE WALL ON / OFF PER EDGE (jb, 30 Nov 2026: "yes on and off
        // for those"). true = that gable edge is OPEN: its rake board only,
        // no gable wall under it. Kept only when it matches the ring and
        // opens something.
        ...((() => {
          const open = Array.isArray(roof?.edgeOpen) && roof.edgeOpen.length === points.length
            ? roof.edgeOpen.map(value => value === true) : null;
          return open && open.some(Boolean) ? { edgeOpen: open } : {};
        })()),
        // A GABLE WALL PIECE'S BOTTOM AND THICKNESS (jb, 4 Dec 2026), per
        // edge: null or { bottom: ft from MAIN FL 0'-0" (-40..80), thick:
        // inches (1..48) }. Kept only when it matches the ring and sets one.
        ...((() => {
          if (!Array.isArray(roof?.edgeGableWall) || roof.edgeGableWall.length !== points.length) return {};
          const list = roof.edgeGableWall.map(e => {
            if (!e || typeof e !== 'object') return null;
            const b = Number(e.bottom), t = Number(e.thick);
            const out = {};
            if (e.bottom != null && Number.isFinite(b)) out.bottom = Math.min(80, Math.max(-40, b));
            if (Number.isFinite(t) && t > 0) out.thick = Math.min(48, Math.max(1, t));
            // EAVE WALL/BEAM (jb, 4 Dec 2026): on an eave edge, `on` stands a
            // wall under it, `back` feet in from the roof edge (0..20).
            if (e.on === true) out.on = true;
            const bk = Number(e.back);
            if (e.back != null && Number.isFinite(bk)) out.back = Math.min(20, Math.max(0, bk));
            // ON PLAN (jb, 14 Dec 2026): true / false drawn on the ROOF and
            // CEILING plans or not, apart from the wall being built. Absent =
            // the plan follows the wall.
            if (typeof e.plan === 'boolean') out.plan = e.plan;
            // PARAPET (jb, 2 Jan 2027): inches the edge's wall stands above
            // the roof (1..120); absent or 0 is no parapet.
            const pp = Number(e.parapet);
            if (Number.isFinite(pp) && pp > 0) out.parapet = Math.min(120, Math.max(1, pp));
            return Object.keys(out).length ? out : null;
          });
          return list.some(Boolean) ? { edgeGableWall: list } : {};
        })()),
        // FASCIA AND SOFFIT PER BOARD (jb, 7 Dec 2026, 3D EXT FINISH), per
        // edge: null or { fascia, fasciaColor, soffit, soffitColor } and, on
        // a gable edge, the same for each rake (`a` start to peak, `b` peak
        // to end). Words kept as words (as fasciaFinish), colours '#rrggbb'.
        // Kept only when it matches the ring and sets one.
        ...((() => {
          if (!Array.isArray(roof?.edgeTrim) || roof.edgeTrim.length !== points.length) return {};
          const look = e => {
            if (!e || typeof e !== 'object') return null;
            const out = {};
            ['fascia', 'soffit'].forEach(k => { if (typeof e[k] === 'string' && /^[a-z0-9_-]{1,40}$/i.test(e[k])) out[k] = e[k]; });
            ['fasciaColor', 'soffitColor'].forEach(k => { if (typeof e[k] === 'string' && /^#[0-9a-f]{6}$/i.test(e[k])) out[k] = e[k].toLowerCase(); });
            return out;
          };
          const list = roof.edgeTrim.map(e => {
            const out = look(e);
            if (!out) return null;
            ['a', 'b'].forEach(k => { const r = look(e[k]); if (r && Object.keys(r).length) out[k] = r; });
            return Object.keys(out).length ? out : null;
          });
          return list.some(Boolean) ? { edgeTrim: list } : {};
        })()),
        // RAISE HEEL FOR THE WHOLE ROOF (jb, 28 Nov 2026), inches, + or -.
        // Kept only when it moves the roof, clamped to what the roof allows.
        ...((() => {
          if (roof?.heelIn == null) return {};
          const v = clampRoofHeelIn({ ...roof, points }, roof.heelIn);
          return Math.abs(v) > 1e-9 ? { heelIn: v } : {};
        })()),
        // THE WALL LINE THE EAVES HANG FROM, one point per roof point, kept
        // once a drafter types an edge's overhang (Movie, 18 Oct). Every
        // overhang is worked out from this, never from the eave: bringing the
        // jog-out's front onto the main eave line leaves the jog's sides with
        // no length, and an edge of no length has no direction to be pushed
        // back out along. The wall line keeps it. Dropped unless it matches
        // the ring point for point.
        ...((() => {
          const footprint = (Array.isArray(roof?.footprint) ? roof.footprint : []).map(point).filter(Boolean);
          return footprint.length === points.length ? { footprint } : {};
        })()),
        pitch: Math.min(24, Math.max(0, number(roof?.pitch, 4))),
        // CROSS GABLES (Movie, 18 Oct): each the middle of its front wall on
        // the wall line, its width and its own pitch. geometry-2d's
        // crossGableShapes works the rest out from the roof.
        ...((() => {
          const list = (Array.isArray(roof?.crossGables) ? roof.crossGables : []).map(gable => {
            const at = point(gable?.at);
            const widthFt = positive(gable?.widthFt, null);
            const pitch = number(gable?.pitch, NaN);
            // AND ITS GABLE WALL'S OWN FINISH (Movie, 18 Oct), set in EXT
            // FINISH; absent, it wears the wall under it.
            const finish = typeof gable?.finish === 'string' && /^[a-z0-9_-]{1,40}$/i.test(gable.finish)
              ? { finish: gable.finish, ...(finishNumber(gable?.finishNo) ? { finishNo: finishNumber(gable.finishNo) } : {}) } : {};
            return at && widthFt && pitch > 0 && pitch <= 24
              ? { at: { x: at.x, z: at.z }, widthFt, pitch, ...finish } : null;
          }).filter(Boolean);
          return list.length ? { crossGables: list } : {};
        })()),
        fascia: roofFasciaIn(roof?.fascia),
        garage: roof?.garage === true,
        // A real number or nothing: `Number(null)` is 0, and a stored null
        // read as a plate height of ZERO bears a garage roof at the main
        // floor line instead of on its wall stack.
        plateHeightFt: num(roof?.plateHeightFt),
        // A ROOF HUNG AT ITS OWN HEIGHT over the floor it is raised from (a
        // house text CANOPY), and what the house text said of a PORCH ROOF or
        // CANOPY, so HOUSE TO TEXT can write the line back.
        ...(Number.isFinite(num(roof?.bearAtFt)) ? { bearAtFt: num(roof.bearAtFt) } : {}),
        ...(() => {
          const said = (o, keys) => {
            if (!o || typeof o !== 'object') return null;
            const out = {};
            keys.forEach(k => {
              const v = o[k];
              if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
              else if (typeof v === 'string' && /^[A-Za-z0-9 ._-]{1,20}$/.test(v)) out[k] = v;
            });
            return Object.keys(out).length ? out : null;
          };
          const porch = said(roof?.porch, ['deck', 'edge', 'kind', 'pitch', 'overhangFt', 'fromFt', 'toFt']);
          const canopy = said(roof?.canopy, ['level', 'wall', 'atFt', 'wideFt', 'deepFt', 'heightFt', 'pitch', 'kind', 'overhangFt']);
          return { ...(porch ? { porch } : {}), ...(canopy ? { canopy } : {}) };
        })(),
        // WHICH PROJECT ROW THE BUILD CUT IT FROM, so a changed overhang or
        // pitch on the PROJECT page reshapes it (level-assembly.js
        // roofsFollowingProject). Absent on a roof the drafter cut by hand.
        // 'none' IS A ROOF THE DRAFTER HAS SHAPED BY HAND -- an edge's
        // overhang typed in, an end made a gable -- and a PROJECT change must
        // not put it back. Without the word, a ROOF-level roof is read as the
        // house's and follows it.
        ...(['house', 'attachedGarage', 'detachedGarage', 'none'].includes(roof?.follows)
          ? { follows: roof.follows } : {}),
        ...(Array.isArray(env.roofingIds) && env.roofingIds.includes(roof?.roofing)
          ? { roofing: roof.roofing } : {}),
        ...(Array.isArray(env.cornerStyles) && env.cornerStyles.includes(roof?.gableCorner)
          ? { gableCorner: roof.gableCorner } : {}),
        // WHAT THE FASCIA WEARS (jb, 13 Nov 2026): a finish id off wall-types'
        // FASCIA_FINISHES; absent is PFM. A word, not a vocabulary from env,
        // the way a dormer's `finish` is kept -- so no writer that forgets to
        // name the list drops it on the way past.
        ...(typeof roof?.fasciaFinish === 'string' && /^[a-z0-9_-]{1,40}$/i.test(roof.fasciaFinish)
          ? { fasciaFinish: roof.fasciaFinish } : {}),
        // ITS COLOUR (jb, 29 Nov 2026), '#rrggbb'; absent is white.
        ...(typeof roof?.fasciaColor === 'string' && /^#[0-9a-f]{6}$/i.test(roof.fasciaColor)
          ? { fasciaColor: roof.fasciaColor.toLowerCase() } : {}),
        // ITS ROOFING HATCHED ON THE ROOF PLAN, and THE SLOPE ARROWS there
        // (jb, 2 Jan 2027, roof-vents.js); absent is no hatch, and arrows
        // only where a drain or scupper asks for them.
        ...(roof?.planHatch === true ? { planHatch: true } : {}),
        ...(['off', 'roof', 'drains'].includes(roof?.slopeArrows) ? { slopeArrows: roof.slopeArrows } : {}),
        // ITS PARAPET CAP FLASHING'S COLOUR (jb, 2 Jan 2027); absent is the
        // fascia's colour.
        ...(typeof roof?.capColor === 'string' && /^#[0-9a-f]{6}$/i.test(roof.capColor)
          ? { capColor: roof.capColor.toLowerCase() } : {}),
        // ITS SOFFIT'S OWN COLOUR and THE ROOF'S COLOUR (jb, 6 Dec 2026, SAVE
        // TO DRAWING from the 3D EXT FINISH panel), '#rrggbb'; absent is the
        // fascia's colour (PFM) and slate.
        ...(typeof roof?.soffitColor === 'string' && /^#[0-9a-f]{6}$/i.test(roof.soffitColor)
          ? { soffitColor: roof.soffitColor.toLowerCase() } : {}),
        ...(typeof roof?.roofColor === 'string' && /^#[0-9a-f]{6}$/i.test(roof.roofColor)
          ? { roofColor: roof.roofColor.toLowerCase() } : {}),
        // ITS SOFFIT'S MATERIAL (jb, 30 Nov 2026), a word off wall-types'
        // SOFFIT_FINISHES; absent is the vented PFM soffit.
        ...(typeof roof?.soffitFinish === 'string' && /^[a-z0-9_-]{1,40}$/i.test(roof.soffitFinish)
          ? { soffitFinish: roof.soffitFinish } : {}),
        // ITS SOFFIT'S HEIGHT (jb, 4 Dec 2026: "drop or lift the soffit ...
        // leave that 0,0 at bot of fascia"), inches from the bottom of the
        // fascia, + up, - down; absent is where it always stood.
        ...(roof?.soffitIn != null && Number.isFinite(Number(roof.soffitIn)) && Math.abs(Number(roof.soffitIn)) <= 48
          ? { soffitIn: Number(roof.soffitIn) } : {}),
        // THE SETTINGS A PIECE KEEPS FOR ITSELF (jb, 15 Nov 2026: MAIN ROOF
        // and the SPECIAL CASE, model/15). Absent, the piece follows its
        // assembly's MAIN ROOF; the values themselves are on the record.
        ...(Array.isArray(roof?.own) && roof.own.some(k => ['pitch', 'fascia', 'overhang', 'heel', 'fasciaFinish'].includes(k))
          ? { own: [...new Set(roof.own.filter(k => ['pitch', 'fascia', 'overhang', 'heel', 'fasciaFinish'].includes(k)))] } : {}),
        // TWO GABLES ON A STEPPED END (jb, 15 Nov 2026; model/15
        // splitJogGable): the small piece names its big one (`jogOf`), and
        // the big one keeps the flush roof it was cut from (`flushOf`) for
        // ONE FLUSH GABLE. Dropped here, a reopened file lost both: the
        // elevations stood the front wall up to the big rake again, and the
        // panel could not put the one gable back.
        ...(roof?.jogOf != null && String(roof.jogOf).trim()
          ? { jogOf: String(roof.jogOf).trim() } : {}),
        ...((() => {
          if (!roof?.flushOf || typeof roof.flushOf !== 'object' || roof.flushOf.flushOf) return {};
          const flat = roofs([{ ...roof.flushOf, id: roof.id }], levelIds, env)[0];
          if (!flat) return {};
          const { id: _id, ...rest } = flat;
          return { flushOf: rest };
        })()),
        // WHAT IS CUT OUT OF IT: convex loops, each tagged with the upper
        // roof whose walls it stops at (`hoodOf`) so BONEYARD's next push can
        // replace exactly its own. See geometry-2d's cutRoofFaces.
        ...((() => {
          const cuts = (Array.isArray(roof?.cuts) ? roof.cuts : []).map(cut => {
            const loop = (Array.isArray(cut?.points) ? cut.points : []).map(point).filter(Boolean);
            if (loop.length < 3) return null;
            const hoodOf = String(cut?.hoodOf ?? '').trim();
            // `jog`: a small gable's tail cut out of the hip it runs back
            // over (geometry-2d jogTailOf); MODEL reads it again on open.
            return { points: loop, ...(hoodOf ? { hoodOf } : {}), ...(cut?.jog === true ? { jog: true } : {}) };
          }).filter(Boolean);
          return cuts.length ? { cuts } : {};
        })()),
        layer: 'A-ROOF',
      };
    }).filter(Boolean);

  // Columns are manual point supports (teleposts on pad footings) owned by a
  // level; the footing choice rides along so the FOUNDATION plan can mark the
  // pad centre and the estimates can price it.
  // SUPER NODES (Movie, 20 Oct): "make a NODE command in the drafting menu,
  // and those will be super high power nodes very SNAP Magnetic". A marker
  // on a level, never printed: a suite's super nodes click onto the
  // house's. A string id (the page's own kind-N), a point, a level, a view.
  const superNodes = (rawNodes, levelIds) => {
    const seen = new Set();
    return (Array.isArray(rawNodes) ? rawNodes : []).map(node => {
      const id = String(node?.id || '').trim();
      const centre = point(node?.point);
      const nodeLevelId = levelId(node?.levelId, levelIds);
      const view = oneOf(node?.view, ['plan', 'floor', 'foundation'], 'plan');
      if (!id || seen.has(id) || !centre || nodeLevelId == null) return null;
      seen.add(id);
      return { id, point: centre, levelId: nodeLevelId, view };
    }).filter(Boolean);
  };
  // A PASTED BEAM OR COLUMN CARRIED THE STRING ID `beam-159` (jb, 27 Nov
  // 2026). PASTE gave beams and columns the page's `kind-N` id, which this
  // file never read: the copy drew while the page was open and was gone on
  // the next load, kept in the file and drawn nowhere -- so jb pasted the
  // main floor's beam and posts again, and again. TIMBERHOUSE carried six
  // posts and three beams that way, every one a twin of another. A `kind-N`
  // id is now read as a new whole number after the list's highest. Rescued
  // records are the paste's, so two things more follow from that:
  //   - one filed on 'foundation' on a storey (a paste made before #1118)
  //     goes to that storey's walls plan, where the paste lands today;
  //     only FOUNDATION (level 1) has a foundation view;
  //   - one landing exactly on a record already kept (same level, view and
  //     points) is the stacked twin and is left out, as the page's PASTE
  //     now skips it. It stays in the file, raw, as any refused record does.
  const PASTED_ID = /^[a-z]+-\d+$/i;
  const rescueStructure = (raw, readOne, sameSpot) => {
    let next = raw.reduce((top, item) => {
      const n = Number(item?.id);
      return safeId(n) && n > top ? n : top;
    }, 0) + 1;
    const mapped = raw.map(item => (PASTED_ID.test(String(item?.id ?? '')) ? undefined : readOne(item, null)));
    const kept = mapped.filter(Boolean);
    return mapped.map((done, index) => {
      if (done !== undefined) return done;
      const item = raw[index];
      const view = item?.view === 'foundation' && Number(item?.levelId) !== 1 ? 'plan' : item?.view;
      const read = readOne({ ...item, view }, next);
      next += 1;
      if (!read || kept.some(other => sameSpot(other, read))) return null;
      kept.push(read);
      return read;
    });
  };
  const SAME_SPOT_FT = 0.01;
  const samePoint = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < SAME_SPOT_FT;
  const sameFiling = (a, b) => Number(a.levelId) === Number(b.levelId) && a.view === b.view;

  // A typed inch value inside [min, max], or null. Not rounded: 5 1/2 stays.
  const inchesIn = (value, min, max) => {
    const n = Number(value);
    return value != null && value !== '' && Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const columns = (rawColumns, levelIds, env = {}) => {
    const seen = new Set();
    const raw = Array.isArray(rawColumns) ? rawColumns : [];
    return collectRefusals(raw, rescueStructure(raw, (column, rescuedId) => {
      const id = rescuedId != null ? rescuedId : Number(column?.id);
      const centre = point(column?.point);
      const columnLevelId = levelId(column?.levelId, levelIds);
      const view = oneOf(column?.view, ['plan', 'floor', 'foundation'], null);
      if (!safeId(id) || seen.has(id) || !centre || columnLevelId == null || !view) return null;
      seen.add(id);
      const footing = oneOf(column?.footing, ['pad36', 'pad42', 'pile8', 'pile10', 'pile12', 'efoot'], 'pad36');
      // A pad column can carry a custom square size (inches) typed on the
      // FOUNDATION plan; piles keep their fixed diameters.
      const padIn = Number(column?.padIn);
      // MOVE FLOOR pile stubs key to the pulled corner (a master point id)
      // and the level that pulled it, so a later pull of the same corner
      // re-lands exactly its own piles. Both halves or neither.
      const pullSrcId = String(column?.pullSrcId ?? '').trim();
      const pullLevelId = levelId(column?.pullLevelId, levelIds);
      return {
        id,
        point: centre,
        levelId: columnLevelId,
        view,
        footing,
        ...(!footing.startsWith('pile') && Number.isFinite(padIn) && padIn > 0
          ? { padIn } : {}),
        auto: column?.auto === true, // tour-placed; the stair re-derive may replace it
        // AUTO FOOTING (jb, 27 Nov 2026): a deck post's footing answered by
        // the deck's height (build-house.js autoFooting). Absent when unset.
        ...(column?.footingAuto === true ? { footingAuto: true } : {}),
        // THE SCHEDULE'S MARK, additive (Movie, 25 Sep): "place a P2 for
        // garage as DEFAULT pile type". The marks are spec-master.js:200's
        // CONCRETE PILE SCHEDULE -- P1 is the 10" pile, P2 and P3 the 12" --
        // and they carry the DEPTH and REINFORCING, which the drawing has
        // nowhere to put and no business owning. So the record names the row
        // and the schedule says what the row means; an engineer who changes
        // P2's size changes it in one place and every pile marked P2 follows.
        //
        // ON A PILE ONLY. A pad has no row in that schedule, so a mark on one
        // would point at nothing -- the same reason padIn is dropped for a
        // pile four lines up, in the other direction.
        //
        // ABSENT WHEN UNSET rather than null, so a drawing written before this
        // field round-trips byte for byte instead of growing a key.
        ...(footing.startsWith('pile')
          && ['P1', 'P2', 'P3'].includes(String(column?.pileMark || '').trim())
          ? { pileMark: String(column.pileMark).trim() } : {}),
        ...(pullSrcId && pullLevelId != null
          ? { pullSrcId, pullLevelId } : {}),
        // THE POST, ITS PILE CAP AND ITS BASE (jb, 25-26 Nov 2026), each
        // ABSENT WHEN UNSET so an older drawing round-trips byte for byte.
        // build-house.js postSpec owns the defaults and the cap's limits.
        ...(column?.postShape === 'round' ? { postShape: 'round' } : {}),
        ...(inchesIn(column?.postIn, 1, 48) != null ? { postIn: inchesIn(column.postIn, 1, 48) } : {}),
        ...(footing.startsWith('pile') && inchesIn(column?.capIn, 4, 96) != null
          ? {
            capIn: inchesIn(column.capIn, 4, 96),
            ...(inchesIn(column?.capTallIn, 12, 96) != null ? { capTallIn: inchesIn(column.capTallIn, 12, 96) } : {}),
            ...(inchesIn(column?.capAboveIn, 0, 48) != null ? { capAboveIn: inchesIn(column.capAboveIn, 0, 48) } : {}),
          } : {}),
        ...(['standoff', 'plate'].includes(column?.postBase) ? { postBase: column.postBase } : {}),
        layer: 'S-COL-FOOTING',
      };
    }, (a, b) => sameFiling(a, b) && samePoint(a.point, b.point)), env.drops).filter(Boolean);
  };

  // A beam is one span between two supports, FLUSH (top flush with the joists,
  // bearing on the sill plate at foundation walls) or DROPPED (joists resting
  // on it — a beam pocket where it bears on a foundation wall).
  const beams = (rawBeams, levelIds, env = {}) => {
    const seen = new Set();
    const raw = Array.isArray(rawBeams) ? rawBeams : [];
    return collectRefusals(raw, rescueStructure(raw, (beam, rescuedId) => {
      const id = rescuedId != null ? rescuedId : Number(beam?.id);
      const start = point(beam?.start);
      const end = point(beam?.end);
      const beamLevelId = levelId(beam?.levelId, levelIds);
      const view = oneOf(beam?.view, ['plan', 'floor', 'foundation'], null);
      if (!safeId(id) || seen.has(id) || !start || !end || beamLevelId == null || !view) return null;
      if (Math.hypot(end.x - start.x, end.z - start.z) < 0.001) return null;
      seen.add(id);
      const stairId = Number(beam?.stairId);
      return {
        id,
        start,
        end,
        levelId: beamLevelId,
        view,
        mode: oneOf(beam?.mode, ['flush', 'dropped'], 'flush'),
        auto: beam?.auto === true, // tour-placed; the stair re-derive may replace it
        // THE WELL THIS BEAM HEADS OFF. A stairwell header is filed against
        // its stair exactly as the well itself is (surfaceOpenings' `stairId`),
        // so the pass that places them can tell a well that already has its
        // header from one that has not -- and a stair taken away can take its
        // header with it. Absent on every other beam.
        ...(Number.isInteger(stairId) && stairId > 0 ? { stairId } : {}),
        // THE ENGINEER'S MARK (Movie, 19 Oct: "STEEL, LAMINATED BEAMS etc"):
        // what the beam is labelled instead of FLUSH / DROPPED BEAM. Kept
        // only when it says something.
        ...(typeof beam?.mark === 'string' && beam.mark.trim()
          ? { mark: beam.mark.trim().slice(0, 80) } : {}),
        // A BEAM POCKET TURNED OFF at an end (jb, 14 Dec 2026; beam-pockets.js):
        // every end in the concrete gets one unless he clicked it off. ON is
        // the default, so only OFF is kept.
        ...(beam?.pocketStart === false ? { pocketStart: false } : {}),
        ...(beam?.pocketEnd === false ? { pocketEnd: false } : {}),
        layer: 'S-BEAM',
      };
    }, (a, b) => sameFiling(a, b) && ((samePoint(a.start, b.start) && samePoint(a.end, b.end))
      || (samePoint(a.start, b.end) && samePoint(a.end, b.start)))), env.drops).filter(Boolean);
  };

  // A RAILING (jb, 30 Nov 2026): one straight run of a deck or stairwell
  // guard or a stair handrail. railings.js owns what one is (DraftRailings
  // .clean); a page without it keeps the list as it came, so nothing is lost.
  // Ids are strings (`railing-N`), one record per id.
  const railings = (rawRailings, levelIds, env = {}) => {
    const raw = Array.isArray(rawRailings) ? rawRailings : [];
    const R = typeof window !== 'undefined' ? window.DraftRailings : null;
    if (!R || typeof R.clean !== 'function') return raw.filter(r => r && typeof r === 'object');
    const seen = new Set();
    return collectRefusals(raw, raw.map(item => {
      const read = R.clean(item, { levelIds });
      if (!read || seen.has(read.id)) return null;
      seen.add(read.id);
      return read;
    }), env.drops).filter(Boolean);
  };

  // A stair placed from the top nosing: start is the upper-floor nosing at
  // the opening, end fixes the downhill direction of the first run, and the
  // rise / riser count re-derive from the level heights on load. Handrail
  // bars are stair metadata ('left' / 'right' going down, 'both', or 'none').
  // Shape: 'straight' (default), 'L' (one 90° landing, min 36"x36"), or 'U'
  // (switchback landing, runs 4.5" apart for a rail or wall). The turn
  // ('left' / 'right' walking down) orients L and U. Winders convert the one
  // landing into 2 or 3 pie treads — at most one winder landing per stair.
  const stairLockOf = raw => {
    const side = s => {
      const id = s?.wallId;
      return id == null || String(id).trim() === '' ? null : { wallId: id };
    };
    const left = side(raw?.left), right = side(raw?.right);
    return left || right ? { lock: { ...(left ? { left } : {}), ...(right ? { right } : {}) } } : {};
  };
  // A DECK STAIR (jb, 30 Nov 2026): one straight outside flight off a deck's
  // edge down to its concrete pad. deck-stairs.js owns what one is
  // (DraftDeckStairs.clean); a page without it keeps the list as it came.
  const deckStairs = (raw, levelIds) => {
    const DS = typeof window !== 'undefined' ? window.DraftDeckStairs : null;
    if (!DS) return (Array.isArray(raw) ? raw : []).filter(r => r && typeof r === 'object');
    return DS.cleanList(raw, { levelIds });
  };
  // A WINDOW WELL (jb, 2 Dec 2026): the wood box dug in outside a basement
  // window. window-wells.js owns what one is (DraftWindowWells.clean); a page
  // without it keeps the list as it came.
  const windowWells = (raw, levelIds) => {
    const WW = typeof window !== 'undefined' ? window.DraftWindowWells : null;
    if (!WW) return (Array.isArray(raw) ? raw : []).filter(r => r && typeof r === 'object');
    return WW.cleanList(raw, { levelIds });
  };

  // ROOF VENTS (jb, 12 Dec 2026): 1'-0" squares laid along a ridge on the
  // ROOF plan. roof-vents.js owns what one is (DraftRoofVents.clean).
  const roofVents = (raw, levelIds) => {
    const RV = typeof window !== 'undefined' ? window.DraftRoofVents : null;
    if (!RV) return (Array.isArray(raw) ? raw : []).filter(r => r && typeof r === 'object');
    return RV.cleanList(raw, { levelIds });
  };

  // SIGNS (jb, 17 Dec 2026): raised 3D lettering on a wall's face.
  // signs.js owns what one is (DraftSigns.clean).
  const signs = (raw, levelIds) => {
    const SG = typeof window !== 'undefined' ? window.DraftSigns : null;
    if (!SG) return (Array.isArray(raw) ? raw : []).filter(r => r && typeof r === 'object');
    return SG.cleanList(raw, { levelIds });
  };

  // ELEVATORS (jb, 17 Dec 2026): a shaft through the floors, drawn from its
  // properties. elevators.js owns what one is (DraftElevators.clean).
  const elevators = (raw, levelIds) => {
    const EL = typeof window !== 'undefined' ? window.DraftElevators : null;
    if (!EL) return (Array.isArray(raw) ? raw : []).filter(r => r && typeof r === 'object');
    return EL.cleanList(raw, { levelIds });
  };

  const stairs = (rawStairs, levelIds) => {
    const seen = new Set();
    return (Array.isArray(rawStairs) ? rawStairs : []).map(stair => {
      const id = Number(stair?.id);
      const start = point(stair?.start);
      const end = point(stair?.end);
      const stairLevelId = levelId(stair?.levelId, levelIds);
      const view = oneOf(stair?.view, ['plan'], null);
      const riseFt = positive(stair?.riseFt, null);
      if (!safeId(id) || seen.has(id) || !start || !end || stairLevelId == null || !view) return null;
      if (Math.hypot(end.x - start.x, end.z - start.z) < 0.001) return null;
      if (riseFt === null) return null;
      seen.add(id);
      const risers = Number(stair?.risers);
      const shape = oneOf(stair?.shape, ['straight', 'L', 'U'], 'straight');
      // Board #260, both additive: `auto` tags a placement the auto-stair
      // rule suggested (cleared the moment the drafter touches it), and
      // `splitTreads` overrides the even L/U split with the tread count of
      // the TOP leg before the landing — the entry L's short flight.
      // Absent means today's behavior exactly; old files are unaffected.
      const splitTreads = Number(stair?.splitTreads);
      // THE DRAFTER'S OWN RISER COUNT (Movie, 25 Oct: OBJ / PROP's - / +),
      // written only when set; absent, the fewest the rise allows, as before.
      const riserCount = Number(stair?.riserCount);
      return {
        id,
        start,
        end,
        levelId: stairLevelId,
        view,
        widthFt: positive(stair?.widthFt, 3),
        riseFt,
        risers: Number.isInteger(risers) && risers > 0 ? risers : 1,
        treadRunIn: positive(stair?.treadRunIn, 10.5),
        // PUBLIC (jb, 26 Dec 2026): laid out by STANDARDS' PUBLIC numbers.
        // Written only then; a stair without it is PRIVATE.
        ...(stair?.use === 'public' ? { use: 'public' } : {}),
        rail: oneOf(stair?.rail, ['left', 'right', 'both', 'none'], 'left'),
        shape,
        turn: oneOf(stair?.turn, ['left', 'right'], 'right'),
        // A U HAS TWO LANDINGS (jb, 14 Nov 2026): `winders` is the upper
        // (an L's only one), `lowerWinders` the lower, and `midRisers` the
        // risers between them (0 = level). Written only when set.
        winders: shape === 'straight' ? 0 : oneOf(Number(stair?.winders), [0, 2, 3], 0),
        ...(shape === 'U' && [2, 3].includes(Number(stair?.lowerWinders)) ? { lowerWinders: Number(stair.lowerWinders) } : {}),
        ...(shape === 'U' && Number.isInteger(Number(stair?.midRisers)) && Number(stair?.midRisers) > 0
          ? { midRisers: Number(stair.midRisers) } : {}),
        auto: stair?.auto === true,
        ...(Number.isInteger(splitTreads) && splitTreads >= 0 ? { splitTreads } : {}),
        ...(Number.isInteger(riserCount) && riserCount > 0 ? { riserCount } : {}),
        // A LANDING AT ITS OWN HEIGHT (jb, 13 Dec 2026): inches below the
        // top floor, { upper, lower }. Written only when one is set.
        ...(() => {
          const own = stair?.landDropIn;
          if (!own || typeof own !== 'object') return {};
          const out = {};
          ['upper', 'lower'].forEach(k => {
            const v = Number(own[k]);
            if (own[k] != null && Number.isFinite(v) && v > 0 && v < 600) out[k] = Math.round(v * 64) / 64;
          });
          return Object.keys(out).length ? { landDropIn: out } : {};
        })(),
        // THE UNDERSIDE (jb, 28 Nov 2026): closed with a 1/2" board on the
        // slope, wood ("DEFAULT WOOD for backing") or GYP painted white, or
        // 'open', the stringers showing. Written only when not wood.
        ...(['open', 'gyp'].includes(stair?.underside) ? { underside: stair.underside } : {}),
        // The riser boards on the front of the steps: on unless taken off.
        ...(stair?.riserBoards === false ? { riserBoards: false } : {}),
        // LOCKED TO A WALL'S INSIDE FACE (Movie, 18 Oct): which wall each side
        // of a straight flight lies on, so a thicker wall moves that side and
        // narrows the flight. Written only when present.
        ...stairLockOf(stair?.lock),
        // THE BASEMENT FLIGHT BESIDE AN EXTERIOR WALL (jb, 19 Nov 2026):
        // REDUCE BASEMENT on/off, the inches taken off, and the side of the
        // run's frame the wall is on. Written only when set.
        ...(typeof stair?.extWall === 'boolean' ? { extWall: stair.extWall } : {}),
        ...(Number.isFinite(Number(stair?.extWallCutIn)) && stair?.extWallCutIn != null
          && Number(stair.extWallCutIn) >= 0 && Number(stair.extWallCutIn) <= 24
          ? { extWallCutIn: Number(stair.extWallCutIn) } : {}),
        ...(['left', 'right'].includes(stair?.extWallSide) ? { extWallSide: stair.extWallSide } : {}),
        // UPPER FLIGHTS WIDER BESIDE AN EXTERIOR WALL (jb, 23 Nov 2026), per
        // leg top to bottom: `extLegs` the switches on the basement flight
        // ({ in, side: left / right walking down, or off }), `legWiden` what a
        // flight above carries ({ in, side } or null). Written only when set;
        // the old extWall fields are read once by MODEL and replaced.
        ...(Array.isArray(stair?.extLegs) ? { extLegs: stair.extLegs.slice(0, 3).map(e => ({
          in: Number(e?.in) >= 0 && Number(e?.in) <= 24 ? Number(e.in) : 9,
          side: oneOf(e?.side, ['left', 'right', 'off'], 'off') })) } : {}),
        ...(Array.isArray(stair?.legWiden) && stair.legWiden.some(e => Number(e?.in) > 0)
          ? { legWiden: stair.legWiden.slice(0, 3).map(e => (Number(e?.in) > 0 && Number(e.in) <= 24
            && ['left', 'right'].includes(e?.side) ? { in: Number(e.in), side: e.side } : null)) } : {}),
        // EACH FLIGHT SLID SIDEWAYS (jb, 29 Nov 2026): inches per leg, plus to
        // the right looking up that flight. Written only when one is set.
        ...(Array.isArray(stair?.flightShift) && stair.flightShift.some(v => Number(v) !== 0 && Number.isFinite(Number(v)))
          ? { flightShift: [0, 1, 2].map(i => {
            const v = Number(stair.flightShift[i]);
            return Number.isFinite(v) ? Math.max(-24, Math.min(24, v)) : 0;
          }) } : {}),
        // WHICH EDGE EACH FLIGHT HOLDS WHEN ITS WIDTH CHANGES (jb, 20 Dec
        // 2026): 'wall' / 'well' on an L or U, 'left' / 'right' / 'auto' on
        // a straight flight. Written only when one differs from the default.
        ...(Array.isArray(stair?.flightFix) && stair.flightFix.some(v => ['well', 'left', 'right'].includes(v))
          ? { flightFix: [0, 1, 2].map(i => oneOf(stair.flightFix[i], ['wall', 'well', 'left', 'right', 'auto'], null)) } : {}),
        // THE LANDING (jb, 24 Nov 2026): inches past the flights along the
        // first flight (`landExtraU`, an L's or a U's landing length) and
        // toward the turn (`landExtraV`, an L), 3" each when unset; `uGapIn`
        // the space between a U's flights. Written only when set.
        ...(['landExtraU', 'landExtraV'].reduce((o, k) => (stair?.[k] != null && Number(stair[k]) >= 0
          && Number(stair[k]) <= 48 ? { ...o, [k]: Number(stair[k]) } : o), {})),
        ...(stair?.uGapIn != null && Number(stair.uGapIn) >= 0 && Number(stair.uGapIn) <= 240
          ? { uGapIn: Number(stair.uGapIn) } : {}),
        // EACH FLIGHT ITS OWN WIDTH (jb, 1 Dec 2026): inches per leg after
        // the top (an L's second flight; a U's middle and return flights),
        // null where it is the stair's own; `upperLandExtraIn` the upper
        // landing's share of a U's spare between its flights (half unset).
        ...(Array.isArray(stair?.flightWidthIn) && stair.flightWidthIn.some(v => v != null && Number(v) >= 24 && Number(v) <= 120)
          ? { flightWidthIn: [0, 1, 2].map(i => {
            const v = stair.flightWidthIn[i];
            return i > 0 && v != null && Number(v) >= 24 && Number(v) <= 120 ? Number(v) : null;
          }) } : {}),
        ...(stair?.upperLandExtraIn != null && Number(stair.upperLandExtraIn) >= 0 && Number(stair.upperLandExtraIn) <= 240
          ? { upperLandExtraIn: Number(stair.upperLandExtraIn) } : {}),
        // CHANGE BOTH FLIGHTS (jb, 25 Nov 2026): an edit to this flight is
        // matched on the flights stacked over and under it. Written only when
        // set; absent (an older file) = this flight alone.
        ...(typeof stair?.matchStack === 'boolean' ? { matchStack: stair.matchStack } : {}),
        // STACK UNLINKED (jb, 29 Nov 2026): this flight moves alone. Written
        // only when set; absent = linked, moving with its stack as before.
        ...(stair?.stackFree === true ? { stackFree: true } : {}),
        // LOCK (jb, 29 Nov 2026): the part that stays put when the stair
        // changes -- 'upper' / 'lower' landing or 'bottom'; absent = the top,
        // as always. `holdUV` where that part stood from the top nosing (u
        // along the first flight, v toward the turn).
        ...(['upper', 'lower', 'bottom'].includes(stair?.holdEnd) ? { holdEnd: stair.holdEnd } : {}),
        ...(Number.isFinite(stair?.holdUV?.u) && Number.isFinite(stair?.holdUV?.v)
          ? { holdUV: { u: Number(stair.holdUV.u), v: Number(stair.holdUV.v) } } : {}),
        layer: 'A-STR',
      };
    }).filter(Boolean);
  };

  // A MODEL annotation: a leader anchored on the object of interest with the
  // note text at its other end. Style rides on each note — leader end, an
  // optional fill with its own opacity, OUTLINE / NO OUTLINE, and a CORNER
  // BULLNOSE radius — so later styles extend without a format bump. Notes in
  // the STAIR workspace ('stair' view) store pane-local coordinates: x is
  // feet of run and z is feet of drop (section) or feet across (plan).
  // BOLD / ITALIC / UNDERLINE ON PART OF A NOTE (jb, 14 Dec 2026): `fmt` is
  // [start, end, flags] over the body, flags made of b, i, u. Kept only
  // when it fits the body; written only when there is any, so a plain note
  // saves exactly as it did.
  const noteFmtField = (raw, length) => {
    if (!Array.isArray(raw)) return {};
    const fmt = raw.map(mark => {
      if (!Array.isArray(mark)) return null;
      const s = Number(mark[0]), e = Number(mark[1]);
      const flags = ['b', 'i', 'u'].filter(k => String(mark[2] || '').includes(k)).join('');
      if (!Number.isInteger(s) || !Number.isInteger(e) || s < 0 || e > length || e <= s || !flags) return null;
      return [s, e, flags];
    }).filter(Boolean).sort((a, b) => a[0] - b[0]).slice(0, 2000);
    return fmt.length ? { fmt } : {};
  };
  const notes = (rawNotes, levelIds) => {
    const seen = new Set();
    return (Array.isArray(rawNotes) ? rawNotes : []).map(note => {
      const id = Number(note?.id);
      const anchor = point(note?.anchor);
      const text = point(note?.text);
      const noteLevelId = levelId(note?.levelId, levelIds);
      const view = oneOf(note?.view, ['plan', 'floor', 'e-power', 'foundation', 'stair'], null);
      const body = String(note?.body ?? '').trim();
      const end = oneOf(note?.end, ['arrow', 'line', 'dot', 'none'], 'arrow');
      if (!safeId(id) || seen.has(id) || !anchor || !text || noteLevelId == null || !view || !body) return null;
      if (end !== 'none' && Math.hypot(text.x - anchor.x, text.z - anchor.z) < 0.001) return null;
      seen.add(id);
      // ITS LOOK (jb, 10 Nov, the NOTE properties panel): the leader's LINE
      // weight and style from line-styles.js, the lettering (font, caps,
      // justification, turn), and which point of the block the leader meets
      // (node). Each is written only when the note carries it, so a note
      // drawn before today saves exactly as it did.
      const rot = number(note?.rot, 0);
      const look = {
        ...(['hand', 'dims', 'plain', 'serif', 'mono'].includes(note?.font) ? { font: note.font } : {}),
        ...(['auto', 'tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'].includes(note?.node) ? { node: note.node } : {}),
        // POINTER JOINS (jb, 13 Dec 2026): where the leader meets the block,
        // apart from the NODE that places it. Absent = at the node, as before.
        ...(['auto', 'tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'].includes(note?.tie) ? { tie: note.tie } : {}),
        ...(['left', 'center', 'right'].includes(note?.align) ? { align: note.align } : {}),
        ...(Number.isFinite(rot) && rot !== 0 ? { rot } : {}),
        ...(typeof note?.caps === 'boolean' ? { caps: note.caps } : {}),
        ...lineStyleFields({ weight: note?.weight, style: note?.style }),
        ...noteFmtField(note?.fmt, body.length),
        ...stairInfoField(note?.stairInfo),
        ...noteSizeFields(note),
      };
      return {
        id,
        anchor,
        text,
        levelId: noteLevelId,
        view,
        pane: view === 'stair' ? oneOf(note?.pane, ['section', 'plan'], 'section') : null,
        body,
        end,
        fill: note?.fill === true,
        fillOpacity: Math.min(1, Math.max(0, number(note?.fillOpacity, 0.85))),
        outline: note?.outline === true,
        bullnose: Math.min(30, Math.max(0, number(note?.bullnose, 0))),
        // LETTERED AT ITS REAL SIZE: a note brought in from a DXF keeps the
        // file's text height in feet, its turn and how it is set on its point.
        ...(number(note?.heightFt, 0) > 0 ? {
          heightFt: number(note.heightFt, 0),
          rot: number(note?.rot, 0),
          align: oneOf(note?.align, ['left', 'center', 'right'], 'left'),
          ...(typeof note?.baseline === 'string'
            ? { baseline: oneOf(note?.baseline, ['alphabetic', 'bottom', 'middle', 'top'], 'alphabetic') } : {}),
        } : {}),
        ...look,
        layer: 'A-ANNO-NOTE',
      };
    }).filter(Boolean);
  };

  // Room tags are the auto-placed room names (WC 1, KITCHEN, BEDROOM B2...)
  // on ROOM-IDS-AREA, one per enclosed room found on a level's PLAN. Each
  // carries its computed inside area so the MAIN FL area readout can toggle
  // without re-running detection.
  // ── Electric devices (board: the electric plan) ────────────────────────
  // Two hosts and every device has exactly one.
  //
  // WALL-HOSTED devices copy the fixture pattern above VERBATIM: wallId,
  // offset along the wall from its start, side, and NO STORED GEOMETRY, so a
  // device redraws from the current wall and rides a wall edit instead of
  // being orphaned by it. An outlet and a vanity are the same problem a
  // fixture already solved; two patterns for it would drift.
  //
  // POINT-HOSTED devices (ceiling and floor) store a point on the level.
  // The spec preferred storing them relative to the room that holds them, and
  // that is not possible here: rooms are NOT entities in this format. There is
  // no `rooms` key, and room polygons are derived at runtime by
  // geometry-2d.js roomLoops() from the wall segments. The only room-ish thing
  // carrying an id is a roomTag, which is a LABEL at a point rather than the
  // room -- delete or move the tag and a device anchored to it is orphaned
  // while the room is unchanged.
  //
  // The spec's reason for preferring room-relative still holds (TOY MODE has
  // to ask a room how big it is), but it does not need a stored link:
  // electric-rules.js answers "which room holds this point" by containment at
  // read time. Derive the room from the point; do not store the room. Same
  // argument as the derived bank, and the same failure avoided -- a stored
  // link can be orphaned when its anchor goes, a derived one cannot exist to
  // be.
  // jb's legend joins them (6 Dec 2026, electric-symbols.js KINDS): the WALL
  // MOUNTED LIGHT, the LED UNDERCABINET LIGHT and the four jacks ride a wall;
  // the CEILING MOUNTED LIGHT, the VENT FAN and the VENT FAN / LIGHT hang on
  // the ceiling. `pot` is his RECESSED LIGHT, `vanity` the light bar over a
  // sink, `stove-outlet` / `dryer-outlet` his 220V.
  const DEVICE_WALL_KINDS = ['outlet', 'switch', 'switch3', 'vanity', 'stove-outlet', 'dryer-outlet',
    'wall-light', 'undercab', 'tel', 'cable', 'lan', 'jack'];
  const DEVICE_POINT_KINDS = ['pot', 'fan', 'chandelier', 'smoke', 'co-smoke', 'floor-ac', 'ceiling-ac',
    'light', 'vent-fan', 'fan-light'];
  // Life safety rides its own layer so a drafter switching the electric off to
  // work on something else cannot make the smokes vanish from a sheet.
  const DEVICE_SAFETY_KINDS = ['smoke', 'co-smoke'];
  // FLOOR AC and CEILING AC are two device kinds sharing one mark: the outlet
  // circle in a square, told apart ONLY by the label FLR / CEIL. Nothing in
  // the geometry distinguishes them, which is why they are separate kinds
  // rather than one kind with a surface flag.
  const DEVICE_HOSTS = { 'floor-ac': 'floor', 'ceiling-ac': 'ceiling' };

  const wireBends = raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    Object.entries(raw).slice(0, 8).forEach(([sid, bend]) => {
      const t = num(bend?.t), s = num(bend?.s);
      const key = String(sid || '').trim();
      if (key && t !== null && s !== null && Math.abs(t) <= 4 && Math.abs(s) <= 4) out[key] = { t, s };
    });
    return Object.keys(out).length ? { wireBends: out } : {};
  };
  const electricDevices = (rawDevices, levelIds) => (Array.isArray(rawDevices) ? rawDevices : [])
    .map(device => {
      const deviceLevelId = levelId(device?.levelId, levelIds);
      const kind = oneOf(device?.kind, [...DEVICE_WALL_KINDS, ...DEVICE_POINT_KINDS], null);
      if (deviceLevelId == null || !kind) return null;
      const layer = DEVICE_SAFETY_KINDS.includes(kind) ? 'E-SAFETY' : 'E-POWER';
      const base = {
        id: String(device?.id || '').trim(),
        levelId: deviceLevelId,
        view: 'plan',
        kind,
        layer,
        // The bone's own devices, so a re-deal replaces its work and never the
        // drafter's -- the same flag the auto windows carry (#169). Absent on
        // anything he has touched, and on every drawing saved before this.
        ...(device?.auto === true ? { auto: true } : {}),
        // A fixture stores what switches it; the painter draws the curve from
        // that. Banks are the lights grouped on this value, never a record.
        ...(device?.switchId != null && String(device.switchId).trim()
          ? { switchId: String(device.switchId).trim() } : {}),
        // AND THE OTHER SWITCHES THAT WORK IT (a three-way pair at a stair):
        // a light worked from two places names both. Written only when set.
        ...(Array.isArray(device?.switchIds) && device.switchIds.some(s => s != null && String(s).trim())
          ? { switchIds: [...new Set(device.switchIds.map(s => String(s ?? '').trim()).filter(Boolean))].slice(0, 4) } : {}),
        // A WIRE PULLED INTO SHAPE (jb, 12 Dec 2026): the bend { t, s } of the
        // wire that comes to this light from each switch, by the switch's id
        // (electric-symbols.js wireCtrl). Written only when set.
        ...wireBends(device?.wireBends),
      };
      if (DEVICE_WALL_KINDS.includes(kind)) {
        const wallId = String(device?.wallId || '').trim();
        const offset = num(device?.offset);
        // No representation for a wall device floating in a room: it cannot be
        // dropped off a wall because it cannot be stored off one.
        if (!wallId || offset === null || offset < 0) return null;
        return { ...base, host: 'wall', wallId, offset, side: device?.side === -1 ? -1 : 1 };
      }
      const at = point(device?.at);
      if (!at) return null;
      return { ...base, host: DEVICE_HOSTS[kind] || 'ceiling', at };
    }).filter(Boolean);

  // ── LINES AND NOTES DRAWN ON AN ELEVATION ─────────────────────────────────
  //
  // Movie, 5 Oct: "draw lines and add annotations to the elevations". Each
  // mark belongs to ONE view by name (`cut`: E1..E4, or a section's S1..) and
  // is placed in that view's own feet -- `u` along it, `e` the elevation --
  // which is what cut-view.js paints it by. A line is two points; a note is a
  // point and its text, and a leader arrow's tip when it has one.
  // A NOTE BOX SIZED BY HAND (jb, 21 Dec 2026): the width inside it in ems,
  // the words wrapping to it, and the room inside top to bottom (render-2d
  // noteBoxScreen2D). Written only when set, so a note that fits its words
  // saves as it always did.
  function noteSizeFields(m) {
    const w = Number(m?.wrapEm), h = Number(m?.boxHEm);
    return {
      ...(w > 0 ? { wrapEm: Math.min(400, Math.max(1, Math.round(w * 100) / 100)) } : {}),
      ...(h > 0 ? { boxHEm: Math.min(400, Math.round(h * 100) / 100) } : {}),
    };
  }
  const NOTE_NODE_IDS = ['auto', 'tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'];
  // A STAIR ANNOTATION's choices (MODEL model/35): which lines it carries.
  const stairInfoField = raw => (raw && typeof raw === 'object'
    ? { stairInfo: { deck: raw.deck === true, handrail: raw.handrail !== false, guard: raw.guard !== false } } : {});
  const noteBoxFields = m => {
    const body = String(m.body).replace(/\r/g, '').slice(0, 4000);
    const rot = Number(m.rot);
    const h = Number(m.heightFt);
    return {
      body,
      ...(h > 0 ? { heightFt: Math.min(50, h) } : {}),
      ...(['hand', 'dims', 'plain', 'serif', 'mono'].includes(m.font) ? { font: m.font } : {}),
      ...(NOTE_NODE_IDS.includes(m.node) ? { node: m.node } : {}),
      ...(NOTE_NODE_IDS.includes(m.tie) ? { tie: m.tie } : {}),
      ...(['left', 'center', 'right'].includes(m.align) ? { align: m.align } : {}),
      ...(Number.isFinite(rot) && rot !== 0 ? { rot } : {}),
      ...(typeof m.caps === 'boolean' ? { caps: m.caps } : {}),
      ...(m.outline === true ? { outline: true } : {}),
      ...(m.fill === true ? { fill: true } : {}),
      ...lineStyleFields({ weight: m.weight, style: m.style }),
      ...noteFmtField(m.fmt, body.length),
      ...stairInfoField(m.stairInfo),
      ...noteSizeFields(m),
    };
  };
  const elevationMarks = raw => {
    const pt = p => {
      const u = Number(p?.u), e = Number(p?.e);
      return Number.isFinite(u) && Number.isFinite(e) ? { u, e } : null;
    };
    const seen = new Set();
    // JOINED WITH OTHERS ON ITS VIEW (jb, 28 Dec 2026, MODEL model/43): the
    // lot's name, kept only on a mark that has one.
    const joined = m => (/^[\w-]{1,40}$/.test(String(m?.group ?? '')) ? { group: String(m.group) } : {});
    return (Array.isArray(raw) ? raw : []).map(m => {
      const id = String(m?.id ?? '').trim();
      const cut = String(m?.cut ?? '').trim();
      if (!id || seen.has(id) || !cut) return null;
      if (m?.kind === 'line') {
        const a = pt(m.a), b = pt(m.b);
        if (!a || !b) return null;
        seen.add(id);
        // ITS WEIGHT, STYLE, ARROWS AND COLOUR (jb, 19 Nov: "can we show the
        // LINE OBJ / PROP in the elevations too"): the plan line's own four
        // fields, kept by the plan line's own rule.
        return { id, cut, ...joined(m), kind: 'line', a, b, ...lineStyleFields(m) };
      }
      if (m?.kind === 'note') {
        const at = pt(m.at);
        const text = String(m.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
        if (!at || !text) return null;
        seen.add(id);
        const tip = pt(m.tip);
        // WHAT THE POINTER ENDS IN: 'line' is a plain straight end; anything
        // else -- and a note drawn before the choice existed -- is the arrow.
        const end = tip && m.end === 'line' ? { end: 'line' }
          : tip && m.end === 'dot' && typeof m.body === 'string' ? { end: 'dot' } : {};
        // THE PLAN NOTE'S BOX ON A VIEW (jb, 14 Dec 2026, for the STAIR
        // ANNOTATION on the sections): several lines (`body`), and the plan
        // note's look -- size, font, node, justify, turn, BORDER, INSIDE,
        // CAPS, the leader's line, Ctrl+B / I / U. A note without `body` is
        // one from before, and keeps its one plain line.
        const box = typeof m.body === 'string' && m.body.trim() ? noteBoxFields(m) : {};
        return { id, cut, ...joined(m), kind: 'note', at, text, ...(tip ? { tip } : {}), ...end, ...box };
      }
      // A SHAPE AND A DIMENSION drawn over the view (jb, 14 Nov 2026: "allow
      // the AREA / SHAPE and dimension commands to work on those pages too so
      // i can draw overtop to fix small problems quickly"). A shape is a
      // closed ring with the plan shape's hatch and linetype; a dimension is
      // the two points it measures (`a`, `b`) and the two ends of its line
      // (`la`, `lb`), so it prints where it was put at any scale.
      if (m?.kind === 'shape') {
        const points = (Array.isArray(m.points) ? m.points : []).map(pt).filter(Boolean);
        if (points.length < 3) return null;
        seen.add(id);
        return { id, cut, ...joined(m), kind: 'shape', points,
          ...(SHAPE_HATCH_IDS.includes(String(m.hatch ?? '')) ? { hatch: String(m.hatch) } : {}),
          ...shapeHatchColor(m.hatchColor),
          ...shapeHatchScale(m.hatchScale),
          ...(SHAPE_STYLE_IDS.includes(String(m.style ?? '')) ? { style: String(m.style) } : {}),
          ...shapeLineProps(m) };
      }
      if (m?.kind === 'dim') {
        const a = pt(m.a), b = pt(m.b), la = pt(m.la), lb = pt(m.lb);
        if (!a || !b || !la || !lb || Math.hypot(lb.u - la.u, lb.e - la.e) < 0.01) return null;
        seen.add(id);
        // THE FIGURE MOVED BY HAND (jb, 12 Dec 2026): feet along / square
        // to the line from its middle; kept only when set.
        const ta = m.textAt;
        const along = Number(ta?.along), off = Number(ta?.off);
        const textAt = Number.isFinite(along) && Number.isFinite(off) && (along || off)
          ? { textAt: { along, off } } : {};
        const words = typeof m.text === 'string' ? m.text.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
        // ITS TEXT SIZE (jb, 14 Dec 2026), as the plan's: 0.25..4, kept
        // only when not 100%.
        const ts = Number(m.textSize);
        const textSize = Number.isFinite(ts) && ts >= 0.25 && ts <= 4 && Math.abs(ts - 1) > 1e-6
          ? { textSize: ts } : {};
        return { id, cut, ...joined(m), kind: 'dim', a, b, la, lb, ...textAt, ...textSize, ...dimensionParts(m),
          ...(m.textFlip === true ? { textFlip: true } : {}), ...(words ? { text: words } : {}) };
      }
      return null;
    }).filter(Boolean);
  };

  // ── THE BUILDING AREA TAG (jb, 3 Dec 2026) ──────────────────────────
  // A room tag carrying `stamp` prints a stack of area rows (MAIN FL, 2ND
  // FL, TOTAL AREA ...) in one block instead of its name; area-stamp.js
  // says what each row measures. `arrange` lays the rows out (a column, a
  // row, a grid two wide, or an L: floors top down, TOTAL beside the lowest). Where the block sits on the tag's point is
  // the tag's own `anchor` (JUSTIFY), which plain room tags carry too.
  const AREA_STAMP_ARRANGES = ['column', 'row', 'grid', 'l'];
  const ROOM_TAG_ANCHORS = ['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'];
  const AREA_STAMP_SOURCES = ['floor', 'pick', 'typed', 'total'];
  const AREA_STAMP_MAX_ROWS = 12;
  const areaStamp = raw => {
    if (!raw || typeof raw !== 'object') return null;
    const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
    const rows = (Array.isArray(raw.rows) ? raw.rows : []).slice(0, AREA_STAMP_MAX_ROWS).map(row => {
      const src = AREA_STAMP_SOURCES.includes(row?.src) ? row.src : 'typed';
      const text = clean(row?.text, 40);
      const rowLevel = Number(row?.levelId);
      const ref = clean(row?.ref, 60);
      return {
        label: clean(row?.label, 40).toUpperCase(),
        src,
        ...(src === 'floor' && row?.levelId != null && Number.isFinite(rowLevel) ? { levelId: rowLevel } : {}),
        ...(src === 'pick' && /^(roomtag|shape):.+/.test(ref) ? { ref } : {}),
        ...(text ? { text } : {}),
      };
    });
    if (!rows.length) return null;
    return {
      arrange: AREA_STAMP_ARRANGES.includes(raw.arrange) ? raw.arrange : 'column',
      rows,
    };
  };

  const roomTags = (rawTags, levelIds) => {
    const seen = new Set();
    return (Array.isArray(rawTags) ? rawTags : []).map(tag => {
      const id = Number(tag?.id);
      const at = point(tag?.at);
      const tagLevelId = levelId(tag?.levelId, levelIds);
      const name = String(tag?.name ?? '').trim().toUpperCase();
      if (!safeId(id) || seen.has(id) || !at || tagLevelId == null || !name) return null;
      seen.add(id);
      const area = number(tag?.areaSqFt, 0);
      // Stamps (board #198): a tag the drafter placed from the room tray
      // (or promoted by touching a detected tag). `base` is the tray chip
      // it still numbers under — null once renamed; `companionOf` ties an
      // auto-dropped ENSUITE/WALK-IN/CLOSET to its bedroom until the
      // drafter claims it by moving or renaming it. All additive: old
      // drawings load with plain detector tags.
      const stamped = tag?.stamped === true;
      const base = String(tag?.base ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
      const companionOf = Number(tag?.companionOf);
      // #276: claimedNo pins an edited BEDROOM/WC number — the ladder
      // renumbers around it. Additive; absent = auto-numbered as always.
      const claimedNo = Number(tag?.claimedNo);
      const minDimensionFt = number(tag?.minDimensionFt, 0);
      // Lowercased to match the minimums table's keys (bedroom, kitchen,
      // living, wc, laundry, dz). A category with no row always passes --
      // evaluateRoom refuses to flag a guess -- so an unknown string here
      // is inert rather than dangerous.
      const roomCategory = String(tag?.roomCategory ?? '').trim().toLowerCase().slice(0, 32);
      // THE SECOND LINE, the room's size as the drafter wrote it (Movie, 1 Oct:
      // "name top line and each of the FT dims on 2nd line", "if they only put
      // in 12 only show 12"). Kept AS TYPED -- 12X10, 12-6X10, 12-4 1/4X10 --
      // never parsed or reformatted, because it is a label and not a length.
      // Absent when blank, so every tag saved before it reads the same.
      const size = String(tag?.size ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      // THE ROOM'S SHAPE (Movie, 23 Oct: "the FLOOR shape and ROOM TAG shape
      // can be the same thing"): a closed loop of corners, three or more, or
      // none for a tag that is only a name at a point -- which every tag
      // saved before this is. `flooring` is the shape standing as FLOORING
      // too (a finish type; off when absent: "the FLOOR aspect doesn't
      // always need to be turned on"). `areaShown: false` is the AREA line
      // under the name switched off ("turn off the room size"); shown is
      // the default and is not stored.
      //
      // THE AREA IS THE SHAPE'S, measured here on every load so what the
      // Real Estate roll-up reads is the loop as it stands, not a number
      // from before the corners last moved. A shape whose area is switched
      // off counts NOTHING: Movie's own habit is a small square per room
      // with the size off, and nine square feet per room in a floor-area
      // total would be a wrong total on every listing.
      // A CORNER MAY LINK to a wall's end by its offset from it (a face
      // corner, where two walls meet): `link: { wallId, end, dx, dz }`.
      const points = (Array.isArray(tag?.points) ? tag.points : [])
        .map(raw => {
          const p = point(raw);
          if (!p) return null;
          const l = raw?.link;
          const wallId = String(l?.wallId ?? '').trim();
          const end = l?.end === 'start' || l?.end === 'end' ? l.end : null;
          const dx = num(l?.dx), dz = num(l?.dz);
          const link = wallId && end && dx !== null && dz !== null ? { wallId, end, dx, dz } : null;
          return { x: p.x, z: p.z, ...(link ? { link } : {}) };
        }).filter(Boolean);
      const stamp = areaStamp(tag?.stamp);
      const shaped = points.length >= 3 && !stamp;
      const areaShown = tag?.areaShown !== false;
      const tagFlooring = oneOf(tag?.flooring?.type, FLOORING_TYPES, null);
      // ITS LOOK (jb, 11 Nov 2026, the ROOM TAG panel's note options): the
      // leader's end ('dot' when absent, as it always drew; 'none' is NO
      // POINTER) and LINE weight / style, the lettering height in feet,
      // font, turn, and a BORDER / MASK round the name. Each is written
      // only when the tag carries it, so a tag saved before today reads
      // exactly as it did.
      const tagRot = number(tag?.rot, 0);
      const look = {
        ...(['dot', 'arrow', 'line', 'none'].includes(tag?.end) ? { end: tag.end } : {}),
        ...lineStyleFields({ weight: tag?.weight, style: tag?.style }),
        ...(number(tag?.heightFt, 0) > 0 ? { heightFt: number(tag.heightFt, 0) } : {}),
        ...(['hand', 'dims', 'plain', 'serif', 'mono'].includes(tag?.font) ? { font: tag.font } : {}),
        // JUSTIFY (jb, 3 Dec 2026): which of nine points of the block sits
        // on the tag's point, so a sheet at another scale grows the block
        // away from it. Absent = the name centred on its point, as always.
        ...(ROOM_TAG_ANCHORS.includes(tag?.anchor) ? { anchor: tag.anchor } : {}),
        ...(Number.isFinite(tagRot) && tagRot !== 0 ? { rot: tagRot } : {}),
        ...(tag?.outline === true ? { outline: true } : {}),
        ...(tag?.fill === true ? { fill: true } : {}),
      };
      return {
        id,
        at,
        levelId: tagLevelId,
        view: 'plan',
        name,
        ...(stamp ? { stamp } : {}),
        ...(size && !stamp ? { size } : {}),
        ...(shaped && !stamp ? { points } : {}),
        ...(shaped && !areaShown ? { areaShown: false } : {}),
        // SHOW TAG off (jb, 27 Nov 2026): the name is not drawn on a sheet,
        // while the shape and its flooring stay. Shown is the default and is
        // not stored.
        ...(shaped && tag?.nameShown === false ? { nameShown: false } : {}),
        ...(shaped && tagFlooring ? { flooring: { type: tagFlooring } } : {}),
        // NO FLOORING picked on it (jb, 24 Dec 2026): a WC lays its own tile,
        // and this room keeps none.
        ...(shaped && !tagFlooring && tag?.bare === true ? { bare: true } : {}),
        // THE GARAGE IT WAS PLACED FOR (jb, 9 Dec 2026, model/08
        // settleGarageTags): the outline's id, so the tag goes with it.
        ...(String(tag?.garageOf ?? '').trim() ? { garageOf: String(tag.garageOf).trim() } : {}),
        ...look,
        areaSqFt: shaped ? (areaShown ? loopAreaSqFt(points) : 0) : (area > 0 ? area : 0),
        underMin: tag?.underMin === true,
        // ── THE TWO FACTS BEHIND THE UNDER MIN VERDICT ──────────────────
        // underMin is a FINDING, and a finding in a file goes stale the
        // moment the standard behind it moves. Its inputs are three: the
        // area, the room's short side, and the minimums table. Only the
        // area was ever stored, so the office could tighten its minimums,
        // every drawing reopen, and every flag -- shown AND hidden -- stay
        // whatever it was at the last grow. Nothing re-evaluates on load.
        //
        // These two are the missing FACTS. With them the verdict is
        // recomputed against the CURRENT table on every load and underMin
        // stops being authoritative.
        //
        // ABSENT IS NOT ZERO. Absence means "this verdict was valid as of
        // the last grow", and an old drawing keeps its stored underMin
        // untouched. Recomputing with minDimensionFt=0 would flag every
        // room in every legacy drawing under the dimension rule -- a false
        // accusation on a file the drafter never changed.
        ...(minDimensionFt > 0 ? { minDimensionFt } : {}),
        // The category is the second missing fact, and it cannot be
        // recovered from the name. A stamp drops its `base` the moment the
        // drafter touches or renames it (MODEL.dc.html:20420, :20521), and
        // from then on the tag-time code falls back to the DETECTOR's live
        // category -- which no file has ever stored. So a renamed BEDROOM
        // reads only as its new name, and grading it off that name would
        // grade it wrong on exactly the tags a drafter has handled most.
        ...(roomCategory ? { roomCategory } : {}),
        stamped,
        ...(stamped && base ? { base } : {}),
        ...(stamped && Number.isInteger(claimedNo) && claimedNo > 0 ? { claimedNo } : {}),
        ...(stamped && Number.isInteger(companionOf) && companionOf !== id
          ? { companionOf } : {}),
        // #323: a stamp the drive-thru program dealt, not one the drafter
        // placed. Gruff replaces his own on a re-run and never touches
        // theirs. Additive: old drawings load with the flag absent, i.e.
        // every existing stamp reads as the drafter's, which it is.
        ...(stamped && tag?.auto === true ? { auto: true } : {}),
        // A DELETED CLOSET STAYS DELETED. The refusal is stored on the ROOM
        // rather than on the closet, so it survives a reopen AND a rebuild --
        // remembering the closet would lose the instruction the moment the
        // geometry was regenerated. A user's deletion is an instruction, and
        // an auto-pass that re-adds it is the app arguing with the drafter.
        // Additive: absent means never declined, which is what every old
        // drawing means.
        ...(stamped && tag?.closetDeclined === true ? { closetDeclined: true } : {}),
        layer: 'ROOM-IDS-AREA',
      };
    }).filter(Boolean);
  };

  // BONEYARD shelves are storage slots outside the level stack. Every drawing
  // has at least one shelf; drawings saved before the BONEYARD existed load
  // with the single default shelf.
  const boneyardShelves = raw => {
    const seen = new Set();
    const shelves = (Array.isArray(raw) ? raw : []).map(shelf => {
      const id = Number(shelf?.id);
      if (!safeId(id) || id < 1 || seen.has(id)) return null;
      seen.add(id);
      // A DETAIL'S CARD RIDES ON ITS SHELF (DETAILS LIBRARY files), kept
      // through every writer that rebuilds the list from this reader.
      return { id, name: String(shelf?.name || `SHELF ${id}`).toUpperCase(),
        ...(shelf?.detail && typeof shelf.detail === 'object' ? { detail: detailCard(shelf.detail) } : {}) };
    }).filter(Boolean);
    return shelves.length ? shelves : [{ id: 1, name: 'SHELF 1' }];
  };

  // Master outlines live on a BONEYARD shelf. Each point carries a stable id
  // that level copies reference, so master edits can find their inherited
  // counterparts without merging vertices. An OPEN outline (attached garage)
  // never wraps its last point to its first; its end points may carry an
  // attach id referencing a house master point they are welded to.
  const boneyardOutlines = (raw, shelfIds) => {
    const seenPointIds = new Set();
    return (Array.isArray(raw) ? raw : []).map(outline => {
      const shelfId = Number(outline?.shelfId);
      if (!shelfIds.has(shelfId)) return null;
      const points = (Array.isArray(outline?.points) ? outline.points : []).map(raw => {
        const parsed = point(raw);
        const id = String(raw?.id || '').trim();
        if (!parsed || !id || seenPointIds.has(id)) return null;
        seenPointIds.add(id);
        const bulge = Number(raw?.bulge);
        const attach = String(raw?.attach || '').trim();
        return { ...parsed, id, bulge: Number.isFinite(bulge) ? bulge : 0, attach: attach || null };
      }).filter(Boolean);
      if (points.length < 3) return null;
      const open = outline?.open === true;
      // Fenestration marks live on the master: each keys to the edge starting
      // at edgeId, with the opening centre offsetFt along it. An OPEN outline's
      // last point owns no edge, so a mark keyed there is dropped.
      const pointIds = new Set(points.map(p => p.id));
      const lastPointId = points[points.length - 1].id;
      const marks = (Array.isArray(outline?.marks) ? outline.marks : []).map(mark => {
        const type = oneOf(mark?.type, ['door', 'window', 'gable-bump'], null);
        const edgeId = String(mark?.edgeId || '').trim();
        const offsetFt = num(mark?.offsetFt);
        const widthFt = positive(mark?.widthFt, null);
        if (!type || !edgeId || !pointIds.has(edgeId) || offsetFt === null || offsetFt < 0 || widthFt == null) return null;
        if (open && edgeId === lastPointId) return null;
        // A gable-bump mark (board #238) is a wall marker — where a
        // perpendicular wall would land if the gable-area wall moved
        // forward. No sill or head; nothing moves until the drafter does.
        if (type === 'gable-bump') {
          return { id: String(mark?.id || '').trim(), type, edgeId, offsetFt, widthFt };
        }
        const sillFt = Math.max(0, number(mark?.sillFt, 0));
        const headFt = positive(mark?.headFt, null);
        if (headFt == null || headFt <= sillFt) return null;
        return { id: String(mark?.id || '').trim(), type, edgeId, offsetFt, widthFt, sillFt, headFt };
      }).filter(Boolean);
      return {
        id: String(outline?.id || '').trim(),
        shelfId,
        sourceLevelId: Number.isInteger(Number(outline?.sourceLevelId)) ? Number(outline.sourceLevelId) : null,
        garage: outline?.garage === true,
        open,
        detached: outline?.detached === true,
        foundation: oneOf(outline?.foundation, GARAGE_FOUNDATIONS, null),
        cornerStubs: (Array.isArray(outline?.cornerStubs) ? outline.cornerStubs : []).map(stub => {
          const pointId = String(stub?.pointId || '').trim();
          const lengthIn = Number(stub?.lengthIn);
          return pointId && Number.isFinite(lengthIn) && lengthIn > 0 ? { pointId, lengthIn } : null;
        }).filter(Boolean),
        marks,
        points,
      };
    }).filter(Boolean);
  };

  // Level outlines are per-level copies of a master (srcId links each point to
  // its master point) or purely local outlines (masterId null). Points whose
  // srcId is listed in overriddenSrcIds were adjusted locally; offX/offZ hold
  // their offset from the master point, so master edits carry them along.
  const outlines = (raw, levelIds) => (Array.isArray(raw) ? raw : [])
    .map(outline => {
      const outlineLevelId = levelId(outline?.levelId, levelIds);
      const points = (Array.isArray(outline?.points) ? outline.points : []).map(raw => {
        const parsed = point(raw);
        if (!parsed) return null;
        const srcId = String(raw?.srcId || '').trim();
        const bulge = Number(raw?.bulge);
        return {
          ...parsed,
          srcId: srcId || null,
          // A bulge we cannot read is a straight edge, which is the safe
          // reading — 0 is the value, not a stand-in for a missing one.
          bulge: Number.isFinite(bulge) ? bulge : 0,
          // An offset is not like that: null means "none stored, derive it
          // from where the point sits", and 0 means "explicitly on top of
          // the master". `Number(null)` is 0, so an unreadable offset used
          // to pin an overridden point onto its master and move geometry.
          offX: num(raw?.offX),
          offZ: num(raw?.offZ),
        };
      }).filter(Boolean);
      if (outlineLevelId == null || points.length < 3) return null;
      return {
        id: String(outline?.id || '').trim(),
        masterId: String(outline?.masterId || '').trim() || null,
        levelId: outlineLevelId,
        garage: outline?.garage === true,
        // THE LOT LINE (Movie, 13 Oct). The AUTOSITE rectangle is an outline
        // so that the point dragging and vertex breaking outlines already
        // have are what adjusts an odd-shaped lot -- but it is not a
        // BUILDING, and the flag is what keeps it out of everything that
        // reads outlines as one: auto-dims strings the house off them and
        // areas counts floor area off them. A lot line is neither.
        site: outline?.site === true,
        open: outline?.open === true,
        detached: outline?.detached === true,
        foundation: oneOf(outline?.foundation, GARAGE_FOUNDATIONS, null),
        // ITS GARAGE TAG WAS PLACED (jb, 9 Dec 2026, model/08
        // settleGarageTags), so one the drafter deletes stays deleted.
        ...(outline?.garage === true && outline?.garageTag === true ? { garageTag: true } : {}),
        points,
        overriddenSrcIds: (Array.isArray(outline?.overriddenSrcIds) ? outline.overriddenSrcIds : [])
          .map(id => String(id || '').trim()).filter(Boolean),
        layer: 'OUTLINE',
      };
    }).filter(Boolean);

  // Underlays are reference images pinned under the plan: a vector PDF page
  // kept in its original form, a photo / scanned page converted once to a
  // compressed image, or a DXF kept as the file and drawn as its own lines
  // (Movie, 9 Oct: "the ability to view DXF"). The binary lives in the
  // shared file store under the underlay id; only placement and scale
  // metadata is stored here -- for a DXF, the unit its numbers are in and
  // the layers switched off.
  const DXF_UNITS = ['in', 'ft', 'mm', 'cm', 'm'];
  const underlays = (raw, levelIds) => (Array.isArray(raw) ? raw : [])
    .map(underlay => {
      const id = String(underlay?.id || '').trim();
      const underlayLevelId = levelId(underlay?.levelId, levelIds);
      const kind = oneOf(underlay?.kind, ['pdf', 'image', 'dxf'], null);
      const x = num(underlay?.x);
      const z = num(underlay?.z);
      const widthFt = positive(underlay?.widthFt, null);
      const heightFt = positive(underlay?.heightFt, null);
      if (!id || underlayLevelId == null || !kind || x === null || z === null || !widthFt || !heightFt) return null;
      const page = Number(underlay?.page);
      const opacity = num(underlay?.opacity);
      const scaleRatio = positive(underlay?.scaleRatio, null);
      return {
        id,
        levelId: underlayLevelId,
        kind,
        name: String(underlay?.name || '').trim(),
        page: Number.isInteger(page) && page >= 1 ? page : 1,
        x,
        z,
        widthFt,
        heightFt,
        opacity: opacity !== null && opacity >= 0.05 && opacity <= 1 ? opacity : 0.7,
        scaleRaw: String(underlay?.scaleRaw || '').trim() || null,
        scaleRatio,
        scaleUnit: scaleRatio ? oneOf(underlay?.scaleUnit, ['imperial', 'ratio'], null) : null,
        layer: 'UNDERLAY',
        ...(kind === 'dxf' ? {
          dxfUnits: oneOf(underlay?.dxfUnits, DXF_UNITS, 'in'),
          hiddenLayers: [...new Set((Array.isArray(underlay?.hiddenLayers) ? underlay.hiddenLayers : [])
            .map(name => String(name ?? '')).filter(Boolean))],
        } : {}),
        // QUARTER TURNS CLOCKWISE the picture has been through with the house
        // (HOUSE ROTATE). Absent is upright; only a turned picture carries it.
        ...(Number.isInteger(Number(underlay?.turn)) && (((Number(underlay.turn) % 4) + 4) % 4)
          ? { turn: ((Number(underlay.turn) % 4) + 4) % 4 } : {}),
      };
    }).filter(Boolean);

  // HOLOGRAMS: ANOTHER .draft, SHOWN AND NEVER EDITED (Movie, 8 Oct): "allow
  // users to bring DRAFT 'HOLOGRAM' into another file" -- "will use it to
  // bring existing house onto a property that has another house being added
  // or an addition to a house".
  //
  // A COPY, NOT A LINK. The browser cannot re-read a file on the drafter's
  // disk by itself, so `source` is the other drawing as it was when it came
  // in, and REFRESH is the drafter picking the newer file. A file that opens
  // on another machine still shows its hologram.
  //
  // PLACED, like a house on the neighborhood program: spun `angleDeg` about
  // the source's own centre (`pivotX`, `pivotZ`), then slid by `x`, `z`.
  // All four zero is the house exactly where its own file has it.
  //
  // AND MIRRORED, when `flip` (Movie, 17 Oct, placing his suites: a handed
  // suite is the same file turned over, not a second file). The mirror is
  // across the source's own axis through the pivot, BEFORE the turn, so a
  // turned mirrored suite is the mirrored suite turned -- the order a
  // drafter sees on the card, MIRROR then the arrows.
  //
  // ITS OWN HOLOGRAMS COME WITH IT (Movie, 18 Oct: "i put a HOLOGRAM of SUITE
  // S into the PHASE 1, and then i saved it and i loaded the PHASE 1 into
  // PHASE 2 and the SUITE HOLOGRAMS didn't show"). This dropped them -- "the
  // existing house is the existing house" -- but a shell's suites ARE the
  // existing building. Kept, normalised the same way, four deep at most.
  // THE HOLOGRAMS' LAYER SETS (Movie, 26 Oct): `off`, the main set's layers
  // off; `files`, a file's own set by its name (THIS TYPE ONLY); `advanced`,
  // the full layer list shown instead of the seven groups.
  const hologramLayers = raw => {
    const layerIds = list => [...new Set((Array.isArray(list) ? list : []).map(v => String(v ?? '').trim()).filter(Boolean))];
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const files = {};
    if (src.files && typeof src.files === 'object' && !Array.isArray(src.files)) {
      Object.keys(src.files).forEach(name => { if (Array.isArray(src.files[name])) files[name] = layerIds(src.files[name]); });
    }
    return { off: layerIds(src.off), files, advanced: src.advanced === true };
  };
  const holograms = (raw, depth = 0) => (Array.isArray(raw) ? raw : [])
    .map(holo => {
      const id = String(holo?.id || '').trim();
      const source = holo?.source;
      if (!id || !source || typeof source !== 'object' || !Array.isArray(source.levels)) return null;
      if (!checkEnvelope(source).ok) return null;
      const { holograms: nested, ...rest } = source;
      const inner = depth < 4 ? holograms(nested, depth + 1) : [];
      const flat = inner.length ? { ...rest, holograms: inner } : rest;
      const angle = num(holo?.angleDeg);
      // DEMO (Movie, 8 Oct): "just parts will be 'removed' from the new
      // 'hologram' the DEMO parts, and then the user can REDRAW the new stuff
      // in that location". The ids of the hologram's own items coming out,
      // by collection. Nothing is deleted from `source`; the list is what is
      // drawn dashed, and what the existing plan leaves out.
      const ids = list => [...new Set((Array.isArray(list) ? list : [])
        .map(id => String(id ?? '').trim()).filter(Boolean))];
      const demo = Object.fromEntries(HOLOGRAM_DEMO_KINDS
        .map(kind => [kind, ids(holo?.demo?.[kind])]).filter(([, list]) => list.length));
      // PART OF A WALL: a run along one wall, in feet from its start --
      // the opening cut for an addition, with the rest of the wall standing.
      const pieces = (Array.isArray(holo?.demo?.pieces) ? holo.demo.pieces : []).map(piece => {
        const wallId = String(piece?.wallId ?? '').trim();
        const a = num(piece?.from), b = num(piece?.to);
        if (!wallId || a === null || b === null) return null;
        const from = Math.max(0, Math.min(a, b)), to = Math.max(a, b);
        return to - from > 1e-6 ? { wallId, from, to } : null;
      }).filter(Boolean);
      if (pieces.length) demo.pieces = pieces;
      return {
        id,
        name: String(holo?.name || '').trim(),
        x: num(holo?.x) ?? 0,
        z: num(holo?.z) ?? 0,
        angleDeg: angle === null ? 0 : ((angle % 360) + 360) % 360,
        pivotX: num(holo?.pivotX) ?? 0,
        pivotZ: num(holo?.pivotZ) ?? 0,
        hidden: holo?.hidden === true,
        flip: holo?.flip === true,
        // LOCKED in the SUITE PLANNER (jb, 17 Dec 2026: "phase 1 is completed
        // so we should have the ability to LOCK that phase one suites in so
        // they can't be moved by the user"). Absent is free to move.
        ...(holo?.locked === true ? { locked: true } : {}),
        // WHERE IT CAME FROM (jb, 18 Dec 2026: "show what the filename is that
        // the hologram is grabbing the saved shelf / suite draft file from").
        // fileName is the .draft it was brought in or REFRESHED from,
        // fromShelf the shelf square it was dragged off. Its folder is not
        // kept: a browser is never told where a picked file sits, and jb:
        // "if it can't be automatically save (folder name) just leave that
        // part out". Absent is not recorded (brought in before this).
        ...(() => {
          const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
          const fileName = text(holo?.fileName, 255), fromShelf = text(holo?.fromShelf, 120);
          return { ...(fileName ? { fileName } : {}), ...(fromShelf ? { fromShelf } : {}) };
        })(),
        // ITS FILE'S COLOUR (Movie, 20 Oct: "1 color per file"), an index into
        // hologram.js's COLOURS, given when the file came in. Absent reads as
        // its place among the drawing's files.
        ...(Number.isInteger(holo?.colour) && holo.colour >= 0 ? { colour: holo.colour } : {}),
        // SUITE (Movie, 18 Oct): "shaded the normal colors but NOT editable
        // from the 'SHELL BUILDING' file except to MOVE, COPY or FLIP etc",
        // and its exterior walls' windows cut into the shell's where the two
        // walls' faces line up. Absent is the blue existing-house hologram.
        // SHELL (jb, 27 Dec 2026): a whole building in the normal colours, on
        // its own heights and its own foundation.
        ...(holo?.mode === 'suite' || holo?.mode === 'shell' ? { mode: holo.mode } : {}),
        // ITS OWN LAYER SET (THIS ONE ONLY, Movie 26 Oct): the layer ids it
        // draws without, kept even when empty -- its own set with every layer
        // on is still its own. Absent, it wears its file's set or the main
        // one (drawing.hologramLayers, hologram.js layerSetFor).
        ...(holo?.layersOwn === true ? { layersOwn: true, layersOff: [...new Set((Array.isArray(holo?.layersOff) ? holo.layersOff : [])
          .map(v => String(v ?? '').trim()).filter(Boolean))] } : {}),
        // THE HOLOGRAMS INSIDE IT SWITCHED OFF (Movie, 21 Oct: "allow the user
        // to turn on and off the other holograms within a file they bring it
        // as a hologram"), by their ids in its own file. Absent is all on.
        ...(() => {
          const off = (Array.isArray(holo?.hiddenInside) ? holo.hiddenInside : [])
            .map(v => String(v ?? '').trim()).filter(Boolean);
          return off.length ? { hiddenInside: [...new Set(off)] } : {};
        })(),
        // WHICH FLOOR OF THIS DRAWING each of its levels stands on (18 Oct:
        // "the same suite on different floors"): { its id: this drawing's
        // id, or null for not shown }. Absent is every level as itself.
        ...(() => {
          const raw = holo?.levelMap;
          if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
          const map = {};
          Object.keys(raw).forEach(key => {
            const from = Number(key), to = raw[key];
            if (!Number.isInteger(from)) return;
            if (to === null) map[from] = null;
            else if (Number.isInteger(Number(to))) map[from] = Number(to);
          });
          return Object.keys(map).length ? { levelMap: map } : {};
        })(),
        ...(Object.keys(demo).length ? { demo } : {}),
        source: flat,
        layer: 'HOLOGRAM',
      };
    }).filter(Boolean);

  // The hologram items a drafter can mark DEMO: walls, doors and windows,
  // and fixtures.
  const HOLOGRAM_DEMO_KINDS = Object.freeze(['walls', 'fenestrations', 'fixtures']);

  // Where a hologram's point lands on the drawing it is placed in. The
  // mirror is a sign on the source's own x about the pivot, applied first.
  const mirror = holo => (holo?.flip === true ? -1 : 1);
  const hologramPoint = (holo, pt) => {
    const rad = (Number(holo?.angleDeg) || 0) * Math.PI / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const px = Number(holo?.pivotX) || 0, pz = Number(holo?.pivotZ) || 0;
    const dx = (pt.x - px) * mirror(holo), dz = pt.z - pz;
    return {
      x: px + (Number(holo?.x) || 0) + dx * cos - dz * sin,
      z: pz + (Number(holo?.z) || 0) + dx * sin + dz * cos,
    };
  };

  // And back: the hologram's own point under a point on this drawing.
  const hologramLocal = (holo, pt) => {
    const rad = (Number(holo?.angleDeg) || 0) * Math.PI / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const pivot = { x: Number(holo?.pivotX) || 0, z: Number(holo?.pivotZ) || 0 };
    const dx = pt.x - pivot.x - (Number(holo?.x) || 0), dz = pt.z - pivot.z - (Number(holo?.z) || 0);
    return { x: pivot.x + mirror(holo) * (dx * cos + dz * sin), z: pivot.z - dx * sin + dz * cos };
  };

  // Project information typed on the PROJECT tab: plain descriptive strings
  // carried with the drawing so the titleblock and the site plan's LEGAL LAND
  // DESCRIPTION block can print them. Later per-project settings (model-space
  // size, T-square angle set, filename slot) extend this object.
  const projectInfo = raw => {
    const line = value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const block = value => String(value ?? '').replace(/\r\n?/g, '\n').trim().slice(0, 1000);
    // The stored keys predate the PROJECT page's labels and stay put so the
    // titleblock and site plan keep reading them: `client` is the OWNER box,
    // `address` is CIVIC ADDRESS, `legal` the freeform legal line. The
    // structured legal fields and CONTRACTOR are additive — old drawings
    // load with them empty.
    // Room counts (board #198): written at BONE time from the room-tag
    // program — the stamps are the drafter's latest word, so they win over
    // anything typed earlier. null = never counted (old drawings).
    const count = value => {
      const n = Number(value);
      return Number.isInteger(n) && n >= 0 ? n : null;
    };
    return {
      name: line(raw?.name),
      // PROJECT NO. and CHECKED BY (9 Nov) ride the drawing like the rest:
      // the number is the job's, and the checker changes job to job where
      // the drafter's own name lives in SETTINGS. Additive -- old drawings
      // load with them empty and the titleblock prints the empty cell.
      projectNumber: line(raw?.projectNumber).slice(0, 40),
      // THE JOB'S START DATE (jb, 18 Dec 2026), for the folder the job's files
      // go in: "i will need to date my filefolders myself with the date the
      // project started". YYYY-MM-DD, or blank. Additive.
      startDate: /^\d{4}-\d{2}-\d{2}$/.test(String(raw?.startDate || '')) ? String(raw.startDate) : '',
      checkedBy: line(raw?.checkedBy).slice(0, 60),
      client: line(raw?.client),
      contractor: line(raw?.contractor),
      address: line(raw?.address),
      legal: block(raw?.legal),
      legalBlock: line(raw?.legalBlock),
      legalLot: line(raw?.legalLot),
      legalPlan: line(raw?.legalPlan),
      legalParcel: line(raw?.legalParcel),
      legalOther: line(raw?.legalOther),
      bedrooms: count(raw?.bedrooms),
      bathrooms: count(raw?.bathrooms),
    };
  };

  // ZONE HEIGHTS (board #221): areas whose floors do not sit at MAIN FL 0 —
  // the garages, and the bilevel rows reserved for the split-level feature.
  // Only the signed offset from MAIN FL persists; the "local elevation" the
  // PROJECT page also shows is offset + the drawing's elevationDatum, so the
  // two readings can never disagree in storage. BUILD HOUSE's garage
  // generation consumes the garage rows in a follow-up.
  // The guided full-house tour (board #230): one persisted ladder step so a
  // reload resumes where the tour parked. Absent or unknown = no tour
  // running; later slices extend the ladder without changing old saves.
  const tour = raw => ({
    // rooms-main / rooms-second: the per-floor ROOM TRAY pauses (board
    // #198) — each floor stamps its rooms right after its stair/wall leg.
    step: oneOf(raw?.step,
      ['foundation', 'main', 'rooms-main', 'second', 'rooms-second', 'roof', 'finale'], null),
  });

  // BUILD TYPE (NEW-5): which house the drafter pressed on the build row.
  // Absent or unknown is "not chosen" -- every drawing older than the key,
  // and every hand-edited one that says something else, reads as not chosen
  // rather than as a guess. The writer stores only what this list allows.
  // The type does not move geometry: BUILD HOUSE still pours the outline as
  // drawn, whichever lamp is lit. What reads it today is the build row's
  // lamp, the tour's main-floor question, and the PROJECT page's section
  // table, through the two translations below.
  const BUILD_TYPES = Object.freeze(['bungalow', 'twoStorey', 'bilevel', 'modifiedBilevel']);
  // The split family -- Movie, 4 Sep: SPLIT is the family name for these
  // two, not a third type. Exported so MODEL and PROJECT read one list.
  const SPLIT_BUILD_TYPES = Object.freeze(['bilevel', 'modifiedBilevel']);
  const buildType = raw => oneOf(raw, BUILD_TYPES, null);

  // WHAT THE PROJECT ASSUMES ABOUT ITS ATTACHED GARAGE. Movie, 15 Sep, on the
  // press that sits on the section: it "will cause the floor thickness of
  // default 20\" to be added to the 2nd floor (19.25\" plus 3/4\" sheathing
  // which will line up with the other 2nd fl sheathing)".
  //
  // ONE VOCABULARY, NOT TWO BOOLEANS. A garage flag and an over-garage flag
  // can be set to "no garage, storey over it", which is not a building. The
  // three states below are the three the drafter can press and nothing else
  // is representable.
  //
  // build-menu.js stores no `garage` and no `overGarage` on purpose -- an
  // entry there is an instruction to DRAW, and a stored claim could contradict
  // the geometry it produced. This key is the other kind of statement, the one
  // buildType already is: what the office assumes about this project before
  // anything is drawn. It decides what the PROJECT section draws and what the
  // garage wall is derived to be; it moves nothing already in the model.
  //
  // NULL IS A REAL STATE, the same way it is for buildType: a drawing older
  // than the key never said, and a read must not invent 'none' for it.
  const GARAGE_PLANS = Object.freeze(['none', 'attached', 'attachedRoomOver']);
  const garagePlan = raw => oneOf(raw, GARAGE_PLANS, null);

  // A SUITE FILE SAYS WHICH KIND IT IS (Movie, 20 Oct: RESIDENTIAL SUITE and
  // COMMERCIAL SUITE). Drawn on the boneyard and placed as a hologram on a
  // floor of another drawing, which brings it in as a SUITE and names the
  // kind. Null for every other drawing.
  const SUITE_KINDS = Object.freeze(['residential', 'commercial']);
  const suiteKind = raw => oneOf(raw, SUITE_KINDS, null);
  // WHAT A SHELF IS SAVED AS (jb, 10 Nov 2026: "options for SHELF so far:
  // Residential Suite / Commercial Suite / Hologram that's it right" -- "we
  // might need more later, not sure"). The two suites "are designed to do a
  // certain thing" and keep `suiteKind`; 'hologram' is the generic one: "they
  // can create whatever they want and place it wherever they want", on any
  // level of the drawing it is brought into, the SITE plan included, with
  // none of a suite's floor rules. A fourth kind is one more word here.
  const SHELF_KINDS = Object.freeze([...SUITE_KINDS, 'hologram']);
  const shelfKind = raw => oneOf(raw, SHELF_KINDS, null);
  const isGenericHologramFile = saved => shelfKind(saved?.shelfKind) === 'hologram' && !suiteKind(saved?.suiteKind);

  // A STANDALONE FILE IS ONE SHEET AND NOTHING ELSE (Movie, 6 Nov: "DRAW
  // STANDALONE SITE PLAN ... that plan will be only for the SITE PLAN layer
  // - no other layers offered"). 'site' is the only kind so far; the word
  // names which level the file is about, so the LEVELS panel, the view rail
  // and LAYOUT can offer that level and no other. 'classic' is CLASSIC
  // DRAFTING (6 Nov: "just a blank drafting for just free drafting (no
  // autohouse)" -- "we shouldn't allow them to make an autohouse later,
  // because i think it will confuse things"): every level, every tool, and
  // the drive-thru's house tiles locked. Null for every other drawing, and
  // a word this list does not hold reads as null rather than hiding every
  // level behind a typo.
  //
  // 'details' is the DETAILS LIBRARY (jb, 19 Nov 2026: "a 'special file'
  // like the site plan it will only contain the DETAIL DRAWINGS, which are
  // all 2D small square or rectangle drawings ... it won't need all the
  // LEVELS / LAYERS"). Its shelves are its details, each with a card
  // (detailCard below); no level, no BUILD key and no autohouse is offered.
  const STANDALONE_KINDS = Object.freeze(['site', 'classic', 'details']);
  const standalone = raw => oneOf(raw, STANDALONE_KINDS, null);

  // ── A DETAIL'S CARD ──────────────────────────────────────────────────────
  //
  // On a DETAILS LIBRARY file every shelf is one detail, and the shelf
  // carries what the library sorts it by (jb, 19 Nov 2026: "i'd like a
  // database type organization system so that they can be arranged
  // easily"). His answers the same afternoon set the defaults: categories
  // "FOUNDATION, FRAMING, and SITE ... that's probably enough for starters",
  // and a 4' x 4' frame at 1" = 1'-0" ("i think that is good").
  //
  // THE FRAME IS IN REAL FEET, centred on the shelf's origin: what is inside
  // it is the detail and is what prints. THE SCALE is inches of paper per
  // foot (1 = 1" = 1'-0"), one of the sheet scales a detail is drawn at.
  // A CATEGORY the drafter made with + CATEGORY is kept as he typed it
  // (upper case), so the three are a starting list, not a fence.
  const DETAIL_CATEGORIES = Object.freeze(['FOUNDATION', 'FRAMING', 'SITE']);
  const DETAIL_SCALES = Object.freeze([3, 1.5, 1, 0.75, 0.5, 0.375, 0.25]);
  const DETAIL_FRAME_MIN_FT = 0.5;
  const DETAIL_FRAME_MAX_FT = 40;
  const DETAIL_DEFAULTS = Object.freeze({
    category: 'FOUNDATION', kind: 'typ', tags: Object.freeze([]), note: '',
    frameW: 4, frameH: 4, scale: 1,
  });
  const detailFrameFt = (raw, fallback) => {
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return Math.min(DETAIL_FRAME_MAX_FT, Math.max(DETAIL_FRAME_MIN_FT, Math.round(n * 48) / 48));
  };
  const detailCard = raw => {
    const card = raw && typeof raw === 'object' ? raw : {};
    const category = String(card.category || '').trim().toUpperCase().slice(0, 40)
      || DETAIL_DEFAULTS.category;
    const tags = (Array.isArray(card.tags) ? card.tags : String(card.tags || '').split(','))
      .map(tag => String(tag || '').trim().toLowerCase().slice(0, 40)).filter(Boolean)
      .filter((tag, i, all) => all.indexOf(tag) === i).slice(0, 20);
    return {
      category,
      kind: oneOf(card.kind, ['typ', 'special'], DETAIL_DEFAULTS.kind),
      tags,
      note: String(card.note || '').slice(0, 2000),
      frameW: detailFrameFt(card.frameW, DETAIL_DEFAULTS.frameW),
      frameH: detailFrameFt(card.frameH, DETAIL_DEFAULTS.frameH),
      scale: DETAIL_SCALES.includes(Number(card.scale)) ? Number(card.scale) : DETAIL_DEFAULTS.scale,
      // THE WORDS UNDER ITS TITLE (jb, 27 Dec 2026: "i need to allow the note
      // under the detail line to be edited and extra lines to be added
      // below"): `scaleLine` stands in for the SCALE line, `titleLines` go
      // under it. Absent, the title reads as it always has.
      ...(String(card.scaleLine || '').trim() ? { scaleLine: String(card.scaleLine).replace(/\s+/g, ' ').trim().slice(0, 200) } : {}),
      ...(String(card.titleLines || '').trim() ? { titleLines: String(card.titleLines).replace(/\r\n?/g, '\n').replace(/\s+$/, '').slice(0, 2000) } : {}),
      ...(card.favourite === true ? { favourite: true } : {}),
      // CROPPED TO THE FRAME (jb, 21 Nov 2026: "just hide the outside part
      // ... and can still adjust it later"): what lies outside the frame is
      // kept and only not shown -- on screen, on a sheet, in print, the PDF
      // and the DXF. Moving or growing the frame brings it back.
      ...(card.crop === true ? { crop: true } : {}),
      ...(typeof card.changed === 'string' && card.changed ? { changed: card.changed.slice(0, 40) } : {}),
    };
  };

  // WHAT IS WRITTEN UNDER A DETAIL'S TITLE, line by line, for MODEL and the
  // sheet both: the scale line (or the words typed for it), then the extra
  // lines, each broken at a space to fit `width` as `measure` reads it.
  const detailTitleRows = (card, scaleText, measure, width) => {
    const rows = [];
    const put = text => {
      let row = '';
      text.split(' ').forEach(word => {
        const next = row ? `${row} ${word}` : word;
        if (row && measure(next) > width) { rows.push(row); row = word; } else row = next;
      });
      rows.push(row);
    };
    put(card?.scaleLine || scaleText);
    if (card?.titleLines) card.titleLines.split('\n').forEach(line => put(line.trim()));
    return rows;
  };

  // THE FIRST AUTO-DIMENSION OFFSET — the gap between the plan and the closest
  // auto string. Ruled by Commander Devin, 6 Sep, on Skipper's proposal.
  //
  // IT LIVED NOWHERE. MODEL.dc.html kept it in session state and never wrote
  // it, so a drafter moved the first string, saved, and the viewer drew a
  // different gap than the page they saved from. That is the derive/store
  // divergence class: a value one page holds and another derives, which
  // passes every test either page runs alone.
  //
  // NULL MEANS DERIVE, and `positive()` is what keeps the null -- the same
  // `stored ?? derived()` contract as ROOF HEEL. A drawing that never chose an
  // offset must not gain a typed 1.5 on its next normalise, because then
  // moving the default later would silently not reach it. Readers normalise,
  // writers never invent, null means derive.
  //
  // THE DERIVED VALUE LIVES HERE rather than in either page, because the whole
  // defect was two pages disagreeing about it. One number, one home.
  //
  // TWO FEET SINCE 12 OCT, and it was 1'-6" from 6 Sep to then (Movie: "can
  // you also add 6" more between the house and first dimension"). HE ONLY
  // MOVED THE FIRST ROW: the rest of a stack steps out from this one by the
  // string spacing, so they all follow it out by the same 6" and keep their
  // spacing from each other. It also widens the cut-mark bubbles' gap, which
  // is half of this by MODEL.html's `cutMarkGapFt` -- they sit in the middle
  // of the gap and so belong wherever it ends up.
  //
  // THIS IS THE MOVE THE `null` ABOVE EXISTS FOR. Every drawing that never
  // picked an offset reads the new 2 on its next open; the ones that picked
  // 1'-6" deliberately keep it, which is the contract working rather than a
  // gap in it.
  const AUTO_DIM_FIRST_OFFSET_FT = 2;
  const autoDimFirstOffsetFt = raw => positive(raw, null);
  // Which section-table row the type reads on the PROJECT page. The page's
  // rows (project-page.js SECTION_TABLE_ROWS) are HOUSE plus the stored
  // types below; HOUSE is not in SECTION_TABLE_TYPES because it is the live
  // assembly and has no cells of its own. A bungalow or two-storey is that
  // live row; a bilevel or modified bilevel reads the row of its own name.
  // (SPLIT is the family name for those two, not a type -- Movie, 4 Sep.)
  const sectionRowForBuildType = type => (
    type === 'bungalow' || type === 'twoStorey' ? 'house'
      : SPLIT_BUILD_TYPES.includes(type) ? type : null);
  // Whether the type carries a floor above MAIN: the tour's climb-or-roof
  // question. null is "the type does not say" (the split family's upper
  // half is not a second storey in the bungalow sense), and the tour asks as
  // it always has.
  const upperFloorForBuildType = type => (
    type === 'bungalow' ? false : type === 'twoStorey' ? true : null);

  // Roof INTENT (board #238): the tour's roof pause edits intent, not
  // geometry — the bone consumes it when it builds the roof. Edges and
  // gables key by the MASTER outline's point ids (fromSrc → toSrc), which
  // survives garage splices and outline edits. `edges` lists only
  // overrides (a kind and/or a pulled overhang); `gables` are the mid-edge
  // features, centerFt measured from the FROM corner — the number a
  // drafter would dimension.
  const roofIntent = raw => {
    const srcRef = value => String(value ?? '').trim();
    const edges = (Array.isArray(raw?.edges) ? raw.edges : []).map(edge => {
      const fromSrc = srcRef(edge?.fromSrc), toSrc = srcRef(edge?.toSrc);
      if (!fromSrc || !toSrc) return null;
      const kind = oneOf(edge?.kind, ['eave', 'gable'], null);
      const overhangFt = positive(edge?.overhangFt, null);
      if (!kind && overhangFt == null) return null;
      return {
        fromSrc, toSrc,
        ...(kind ? { kind } : {}),
        ...(overhangFt != null ? { overhangFt } : {}),
      };
    }).filter(Boolean);
    const gables = (Array.isArray(raw?.gables) ? raw.gables : []).map(gable => {
      const fromSrc = srcRef(gable?.fromSrc), toSrc = srcRef(gable?.toSrc);
      const centerFt = positive(gable?.centerFt, null);
      const widthFt = positive(gable?.widthFt, null);
      if (!fromSrc || !toSrc || centerFt == null || widthFt == null) return null;
      return { fromSrc, toSrc, centerFt, widthFt };
    }).filter(Boolean);
    return { edges, gables };
  };

  const zoneHeights = raw => {
    const zones = raw && typeof raw.zones === 'object' && raw.zones ? raw.zones : {};
    // Real numbers only, here as everywhere else: `Number(null)` is 0, and a
    // zone offset that reads 0 instead of "not set" moves a drawn line.
    const offset = value => num(value) ?? 0;
    return {
      // GRADE LEVEL: the drawn grade line, stored relative to the TOP OF THE
      // FOUNDATION WALL. Defaults a deliberate 1'-0" below — the drawn grade
      // is the conservative LOW case and the site crew fills up to it, which
      // leaves fill to play with for drainage. Old saves carry no value and
      // land here.
      // GRADE HERE IS AN IMAGINARY LINE, and that is what makes deriving it
      // legitimate. Movie, 4 Sep: "the grade line is an 'imaginary' line.
      // There will later be a landscape grade plan added where the actual
      // grade can be drawn if it is required for submission."
      //
      // So this is a drafting reference the building establishes, not a site
      // condition measured on the ground. A surveyed grade would be data
      // about the lot, and deriving THAT from a garage beam would be
      // nonsense -- the beam would be dictating the shape of the earth. Real
      // grade belongs on the landscape plan when one exists, and this line
      // should not be mistaken for it.
      //
      // GRADE DERIVES FROM THE GARAGE. Movie, 4 Sep: "the house will need the
      // grade at that location exactly, we will need to adjust the house
      // based on the garage if it has an attached garage", and "if 8" grade
      // on garage grade beam, it's 2'-8" on a bungalow default".
      //
      // An attached garage's beam has to sit 8" above grade, and the garage
      // sits 2'-0" below the house -- so the garage decides where grade is,
      // and the house takes it. A stored -1'-0" would be the house choosing
      // on its own and quietly disagreeing with the beam beside it.
      //
      // null means derive, a number is the drafter's override, and the null
      // check comes before Number() so a re-normalise never turns "derive"
      // into an explicit 0. Same shape as both garages' offsets.
      gradeOffsetFt: raw?.gradeOffsetFt == null ? null
        : Number.isFinite(Number(raw.gradeOffsetFt)) ? Number(raw.gradeOffsetFt) : null,
      zones: {
        // The attached garage DERIVES like the detached one — null means
        // derive, a stored number is the drafter's override. Movie, 4 Sep:
        // "2 ft below the house sill (house sill drops 2 ft to meet garage
        // sill)".
        //
        // It cannot be a constant HERE, and that is the whole reason for the
        // null. The drop is measured from the HOUSE SILL, which sits one
        // floor package below MAIN FL -- and the floor package is the
        // drafter's joist depth plus sheathing, which this module cannot see.
        // A fixed -2'-0" off MAIN FL would be right only while nobody touched
        // the joists: change an 11 7/8" joist to a 2x10 and the garage would
        // quietly stop being 2 ft below the sill while still reading -2'-0".
        //
        // Number(null) is 0, so the null check comes first here as it does
        // for the detached garage: a re-normalise must never turn "derive"
        // into an explicit 0.
        attachedGarage: {
          offsetFt: zones.attachedGarage?.offsetFt == null ? null
            : Number.isFinite(Number(zones.attachedGarage.offsetFt))
              ? Number(zones.attachedGarage.offsetFt) : null,
        },
        // The detached garage DERIVES from grade until overridden — null
        // means derive (top of the garage grade beam sits ~8" above grade
        // at the house); a stored number is the drafter's override.
        detachedGarage: {
          // Number(null) is 0, so the null/absent check comes first — a
          // re-normalise must never turn "derive" into an explicit 0.
          offsetFt: zones.detachedGarage?.offsetFt == null ? null
            : Number.isFinite(Number(zones.detachedGarage.offsetFt))
              ? Number(zones.detachedGarage.offsetFt) : null,
        },
        bilevel: { offsetFt: offset(zones.bilevel?.offsetFt) },
        modifiedBilevel: { offsetFt: offset(zones.modifiedBilevel?.offsetFt) },
      },
    };
  };

  // The PROJECT page's section table: the typical-section numbers, one row
  // per BUILD TYPE. HOUSE is not stored here — HOUSE *is* the drawing's live
  // assembly, edited through the level cards and the wall-section detail.
  // The other types carry only what they differ in; null is "not set", which
  // reads as the type's default, and a type simply has no cell for an item
  // it cannot use (a garage has no upper floor, a house no wood fill wall).
  // 'split' was here until 5 Sep and is deliberately gone: it is the family
  // name for BILEVEL and MODIFIED BILEVEL, not a build anybody makes, so no
  // build type could ever select it and anything stored under it was unread
  // by construction. A drawing that carries an old split row loses it on the
  // next normalise, which costs nothing -- those numbers never reached the
  // page or the build.
  const SECTION_TABLE_TYPES = Object.freeze([
    'bilevel', 'modifiedBilevel', 'attachedGarage', 'detachedGarage',
  ]);
  const SECTION_TABLE_FIELDS = Object.freeze([
    // roofHeelIn is null-until-overridden like every field here, and for once
    // that is the whole feature rather than a storage detail: null means the
    // cell follows fascia + rise, a number means somebody ordered a raised
    // heel. `positive()` keeps the null, so a re-normalise cannot turn a
    // calculated heel into a typed 0.
    'roofPitch', 'roofOverhangFt', 'roofHeelIn',
    // THE SIDE EAVE, SEPARATELY (Movie, 13 Oct): "make the MAIN OVERHANG
    // (2'0) default, and then underneath it also have SIDE OVERHANG ... when
    // they change that the side eaves will reduce (or increase) on all sides
    // so its symetrical" -- "add that for all the ROOFs not just the bilevels
    // also bungalow and the garages too", which is why it is a cell on this
    // list rather than a field on one card.
    //
    // NULL-UNTIL-OVERRIDDEN like its neighbours, and here that is what keeps
    // every drawing written before today correct: absent means the side eave
    // follows the main one, which is the single number those roofs were cut
    // with. Nothing re-normalises into an asymmetric roof nobody asked for.
    'roofSideOverhangFt',
    'mainWallHeightFt', 'mainJoistDepthIn', 'mainSheathingIn',
    'upperWallHeightFt', 'upperJoistDepthIn',
    // HOW FAR THE SPLIT'S UPPER DECK SITS ABOVE THE ENTRY FLOOR, and the only
    // field here measured from something other than its own level. Movie,
    // 16 Sep: "the 2nd floor balcony is about 9 ft above the entry floor",
    // and the reason it cannot be stored as a wall height is the sentence
    // before it -- that floor stands over the ENTRY and the GARAGE, not over
    // MAIN FL, so nothing in the main stack gives its elevation.
    'upperDeckAboveEntryFt',
    // HOW FAR IN THE BALCONY REACHES, which is what makes the ceiling drop a
    // position rather than just a height: past this the main area is open to
    // its own lower ceiling. Typed, because it is a plan dimension the
    // section can only be told.
    'upperExtentFt',
    'fdnWallHeightFt', 'woodFillHeightFt',
    'slabThicknessIn', 'footingWidthIn', 'footingDepthIn',
    // THE STOREY OVER THE GARAGE HAS A WALL, and this is its height. Movie,
    // 17 Sep, asked how tall it should be on a one-storey bungalow: "we will
    // need to add a wall height and wall type boxes for that on garage side,
    // make default 8-1 1/8"", and "(one 2nd floor is added)(once)" -- so the
    // pair only shows when the room over exists.
    //
    // ITS OWN FIELD, not mainWallHeightFt. That one is the GARAGE's wall, the
    // storey below this one, and the two move independently: pressing ROOM
    // OVER on a 2 STOREY already rewrites the garage wall so the decks line
    // up, which would drag this with it if they shared a cell.
    'overWallHeightFt',
    // HOW TALL THE HOLD-DOWN IS, beside `foundationAttachment` below. Movie,
    // 4 Sep, gave the house one -- "ATTACHMENT HEIGHT 1.5\" default (and allow
    // them to change it)" -- and on 28 Sep asked for the same pair on the
    // detached garage's FOUNDATION block. A sill and a ladder are both 1 1/2"
    // stock by default and either can be something else, so the height is one
    // cell serving whichever is chosen. Null means the office 1 1/2".
    'foundationAttachmentIn',
    // AND HOW DEEP A PT LADDER'S MEMBERS ARE: a 2x4 (3 1/2", the default) or
    // a 2x6 (5 1/2"). Movie, 4 Oct. Null means the default.
    'foundationLadderIn',
  ]);
  // Not every per-type value is a measurement. A garage's foundation is a
  // CHOICE between two things it can be, and `positive()` would quietly turn
  // 'frostwall' into null -- a stored answer that reads as "never set".
  // Choices are validated by name against their own list.
  // THREE, not two. Movie, 4 Sep: "detached garage could be THICKENED, GRADE
  // BEAM, or FROST WALL", while an attached one is grade beam or frost wall --
  // thickened edge is a detached-only slab. The format accepts the union and
  // the page offers each row only the ones its type can be, the same way
  // SECTION_TABLE_ITEMS scopes a column to the types that use it.
  //
  // This is also why it could not ride on the model's existing key. A garage's
  // foundation is stored there as `floor.thickenedEdge`, a BOOLEAN -- two
  // states for a thing that has three. The moment a detached garage can be a
  // frost wall that boolean is one bit short, whatever this page does.
  //
  // AND AN ATTACHED GARAGE MAY NOT BE THICKENED EDGE. Movie, 4 Sep:
  // "ATTACHED GARAGE - THICKENED EDGE not adequate because it will move /
  // the house foundation is solid and will cause cracking." A thickened-edge
  // slab floats; the house it is fastened to does not. That is a structural
  // reason, not a UI preference, so it is enforced HERE rather than only in
  // the page's dropdown -- a hand-edited file, an older save, or a second
  // page must not be able to store it either. Written down because an
  // absence with no stated reason is the kind of thing someone later
  // "completes".
  const SECTION_TABLE_CHOICES = Object.freeze({
    garageFoundation: Object.freeze(['gradebeam', 'frostwall', 'thickened']),
    // How the framing is held down to the foundation. Movie, 4 Sep: a
    // 1 1/2" sill plate on embedded anchor bolts every 4 ft, or a PT SPF 2x6
    // ladder set into the top of the pour with the floor header and joists
    // screwed to it. Both bear at the same height, so the choice changes the
    // detail and nothing above it. Sill is the default -- Movie: "sill plate
    // stronger attachment I think / I prefer".
    foundationAttachment: Object.freeze(['sill', 'ladder']),
    // What the storey over the garage is framed in -- the exterior wall types,
    // the same set the house's own levels pick from. Null means SAME AS HOUSE,
    // which is how every other wall-type cell on the page spells "follow the
    // drawing" and the only answer that cannot go stale.
    overWallType: Object.freeze(['stud_2x4', 'stud_2x6', 'icf', 'icf_13']),
    // WHETHER THERE IS A STOREY ON THE GARAGE AT ALL. The attached garage
    // answers this from the model -- its build menu entry carries the room
    // over -- but a DETACHED garage has no build entry and no house to hang
    // off, so the press has nowhere else to live. Movie, 28 Sep: "on the
    // FROST WALL and GRADE BEAM we need to offer the +ADD ROOM ABOVE".
    //
    // A CHOICE RATHER THAN A BOOLEAN, so it reads back the way every other
    // stored answer here does: null is "never pressed", and a spelling that
    // is neither of these two is not a state anybody can reach by accident.
    overGarage: Object.freeze(['none', 'room']),
  });
  const SECTION_TABLE_CHOICES_BY_TYPE = Object.freeze({
    attachedGarage: Object.freeze({ garageFoundation: Object.freeze(['gradebeam', 'frostwall']) }),
  });
  const SECTION_TABLE_CHOICE_FIELDS = Object.freeze(Object.keys(SECTION_TABLE_CHOICES));
  // AN EAVE MAY BE NOTHING (jb, 15 Nov: "please make it possible for 0
  // overhang"): a typed 0 overhang is kept, not read back as "not typed".
  const ZERO_OK_FIELDS = new Set(['roofOverhangFt', 'roofSideOverhangFt']);
  const nonNegative = (value, fallback) => {
    const parsed = value == null || value === '' ? null : num(value);
    return parsed !== null && parsed >= 0 ? parsed : fallback;
  };
  const sectionTable = raw => {
    const stored = raw && typeof raw.rows === 'object' && raw.rows ? raw.rows : {};
    return {
      rows: Object.fromEntries(SECTION_TABLE_TYPES.map(type => {
        const row = stored[type] && typeof stored[type] === 'object' ? stored[type] : {};
        return [type, {
          ...Object.fromEntries(SECTION_TABLE_FIELDS
            .map(field => [field, ZERO_OK_FIELDS.has(field)
              ? nonNegative(row[field], null) : positive(row[field], null)])),
          ...Object.fromEntries(SECTION_TABLE_CHOICE_FIELDS
            .map(field => [field, oneOf(row[field],
              SECTION_TABLE_CHOICES_BY_TYPE[type]?.[field] || SECTION_TABLE_CHOICES[field],
              null)])),
        }];
      })),
    };
  };

  // LAYOUT (board #168): the sheet composition saved with the drawing. Paper
  // and orientation are the sheet's own; each viewport is a window onto model
  // space — kind picks the projection, pif the architectural scale (paper
  // inches per model foot), and xIn / yIn its centre on the sheet in paper
  // inches from the top-left corner. Sheet coordinates never mix with model
  // feet: pif is the only bridge. Old drawings carry no layout and load with
  // an empty sheet.
  //
  // `titleblock` AND `titleblockMark` ARE TWO ANSWERS since 14 Oct: the FRAME
  // (the block's shape, measured for one sheet) and the MARK (whose logo is
  // in it). They were one id naming one of four styles, and this list was
  // those four -- so a record saving the new frame id came back through here
  // as 'roughdrafter' and every reload squared a drafter's rounded block.
  //
  // NOT A WHITELIST ANY MORE, for a reason worth stating: the frames are a
  // list of twelve that grows, and an office's uploaded mark has an id this
  // file cannot know. Copying either here is how the two drift. What this
  // guards instead is SHAPE -- a bounded string and nothing else -- and
  // DraftTitleblock.pickFrom / compose decide meaning, falling back to a
  // frame that exists when the name means nothing.
  //
  // Three semantic kinds, each with its own reference into the model:
  //   plan      → levelId, a level in the drawing
  //   section   → cutId, a saved cut's integer id
  //   elevation → elevId, one of the four standard marks 'E1'..'E4'
  // A viewport whose kind is unknown or whose reference is gone is DROPPED,
  // never silently repointed at a plan: a section box turning into a plan of
  // the wrong level is worse than an empty seat. `sheet` seats the viewport
  // on a numbered page; `auto` marks a composition the bone dealt, which a
  // rebuild may replace — the flag clears on the drafter's first manual edit
  // so a hand-adjusted layout is never thrown away.
  // THE SAME RACK AS titleblock.js PAPERS, kept here as a list because this
  // reader runs without that file; the titleblock harness checks they agree.
  const LAYOUT_PAPER_KEYS = ['11x17', '8.5x11', '9x12', '12x18', '17x22', '18x24', '22x34', '24x36', 'A3', 'A1'];
  const tbName = value => (typeof value === 'string' && value && value.length <= 64 ? value : null);
  const LAYOUT_ELEV_IDS = ['E1', 'E2', 'E3', 'E4'];
  // A SHEET VIEWPORT'S TEXT SIZE (jb, 25 Dec 2026), CONSTRUCTION LAYOUT's and
  // the REAL ESTATE PLAN's: a multiplier for each kind of lettering, a quarter
  // to four times, only what is not 1. An elevation's window and door `sizes`
  // may be 0, which leaves them off. Null when there is nothing to keep.
  const cleanTextSize = raw => {
    const out = {};
    ['names', 'dims', 'other', 'sizes'].forEach(kind => {
      const v = raw?.[kind];
      if (typeof v !== 'number' || !Number.isFinite(v)) return;
      if (kind === 'sizes' && v === 0) out[kind] = 0;
      else if (v >= 0.25 && v <= 4 && Math.abs(v - 1) > 1e-6) out[kind] = v;
    });
    return Object.keys(out).length ? out : null;
  };
  // TWO MORE KINDS (jb, 9 Nov), each with its own reference:
  //   schedule  → table, 'door' or 'window' -- the opening schedule it lists
  //   detail    → detail, the wall section or one of its three windows
  // Neither points into the model: a schedule is rebuilt from the openings
  // and a detail from PROJECT's numbers on every paint, so there is nothing
  // to go stale -- only an unknown name is refused, like an unknown kind.
  const LAYOUT_SCHEDULE_TABLES = ['door', 'window'];
  const LAYOUT_DETAIL_IDS = ['wallsection', 'eave', 'floor', 'footing'];
  // WINDOWS FROM ANOTHER FILE (jb, 19 Nov 2026: "i'd like to draw the SITE
  // PLAN in a seperate file and then bring it into the construction plan with
  // the house", "need to bring in LAYOUT WINDOWS from other DRAFT files",
  // "select file, and then select layout", "level / layout"). A COPY of the
  // other drawing rides in the layout record, one per file brought in, and a
  // viewport naming it by `source` paints that drawing instead of this one.
  // A copy and not a link: a web page cannot read a file on the drafter's
  // disk again by itself, so RELOAD FROM FILE on the viewport's menu is how
  // the copy is brought up to date. The other file's packed tracing pictures
  // (`underlayFiles`) never come along.
  const LAYOUT_SOURCE_LIMIT = 24;
  const layoutSourceId = value => {
    const id = String(value ?? '').trim();
    return /^[A-Za-z0-9_-]{1,24}$/.test(id) ? id : null;
  };
  const layoutSourceDrawing = raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const { layout: own, underlayFiles: _pictures, ...rest } = raw;
    if (!checkEnvelope(rest).ok) return null;
    // ITS OWN SHEETS COME ALONG, so its windows can be offered; the files
    // ITS windows show do not, or every copy would carry copies.
    if (own && typeof own === 'object' && !Array.isArray(own)) {
      const { sources: _nested, ...sheets } = own;
      return { ...rest, layout: sheets };
    }
    return rest;
  };
  const layoutSources = raw => {
    const seen = new Set();
    return (Array.isArray(raw) ? raw : []).map(src => {
      const id = layoutSourceId(src?.id);
      const drawing = layoutSourceDrawing(src?.drawing);
      if (!id || seen.has(id) || !drawing) return null;
      seen.add(id);
      const name = String(src?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'OTHER FILE';
      const copiedAt = typeof src?.copiedAt === 'string' && !Number.isNaN(Date.parse(src.copiedAt))
        ? src.copiedAt.slice(0, 40) : null;
      // A DETAILS LIBRARY KEPT IN THIS BROWSER (jb's DETAILS plan, step 4):
      // brought in from the browser's store, not off the disk, so RELOAD
      // reads it again from there by its name.
      // A SUITE OF THIS PLAN (jb, 24 Dec 2026): which of its holograms this
      // is (hologram-shelves.js suitesOf). LAYOUT reads it fresh each time.
      const suite = typeof src?.suite === 'string' && src.suite.trim() ? src.suite.slice(0, 400) : null;
      return { id, name, ...(copiedAt ? { copiedAt } : {}), ...(suite ? { suite } : {}),
        ...(src?.library === true ? { library: true } : {}), drawing };
    }).filter(Boolean).slice(0, LAYOUT_SOURCE_LIMIT);
  };
  // What a window from that file may point at: its levels and shelves, and
  // its cuts -- the same two sets this reader is handed for the drawing's own.
  const layoutSourceRefs = drawing => {
    const levelIds = new Set(levels(drawing.levels).map(level => level.id));
    const walls = Array.isArray(drawing.walls) ? drawing.walls : [];
    boneyardShelves(drawing.boneyardShelves)
      .filter(shelf => walls.some(wall => wall?.levelId === -shelf.id))
      .forEach(shelf => levelIds.add(-shelf.id));
    const cutIds = new Set(cuts(drawing.cuts, new Set(levels(drawing.levels).map(level => level.id)))
      .map(cut => cut.id));
    // AND ITS DETAILS: a details library's shelves that carry a card.
    const detailShelfIds = new Set(standalone(drawing.standalone) === 'details'
      ? boneyardShelves(drawing.boneyardShelves).filter(shelf => shelf.detail).map(shelf => shelf.id) : []);
    return { levelIds, cutIds, detailShelfIds };
  };
  // THE LINE ROUND A LIBRARY DETAIL ON A SHEET (jb, 27 Dec 2026: "if we could
  // put it BLACK DOTTED, i probably would just leave it like that or maybe
  // [edit] it a bit"). Only what differs from the plain one -- fine, dashed,
  // black, on -- is written, so an untouched detail carries no key.
  const cleanFrameLine = raw => {
    if (!raw || typeof raw !== 'object') return null;
    const style = oneOf(raw.style, ['solid', 'dotdash', 'dotted'], null);
    const weight = [1, 3, 4, 5, 6].includes(Number(raw.weight)) ? Number(raw.weight) : null;
    const hex = String(raw.color ?? '').trim().toLowerCase();
    const color = /^#[0-9a-f]{6}$/.test(hex) && hex !== '#000000' ? hex : null;
    const out = { ...(raw.off === true ? { off: true } : {}), ...(style ? { style } : {}),
      ...(weight ? { weight } : {}), ...(color ? { color } : {}) };
    return Object.keys(out).length ? out : null;
  };
  const layout = (raw, hostLevelIds, hostCutIds = new Set()) => {
    const seen = new Set();
    const sources = layoutSources(raw?.sources);
    const refsBySource = new Map(sources.map(src => [src.id, layoutSourceRefs(src.drawing)]));
    const viewports = (Array.isArray(raw?.viewports) ? raw.viewports : []).map(viewport => {
      // A WINDOW FROM ANOTHER FILE is checked against that file, and one
      // whose file is not in the record is dropped like a gone level.
      const sourceId = viewport?.source == null ? null : layoutSourceId(viewport.source);
      if (viewport?.source != null && (!sourceId || !refsBySource.has(sourceId))) return null;
      const refs = sourceId ? refsBySource.get(sourceId) : null;
      const levelIds = refs ? refs.levelIds : hostLevelIds;
      const cutIds = refs ? refs.cutIds : hostCutIds;
      const id = Number(viewport?.id);
      const kind = oneOf(viewport?.kind, ['plan', 'section', 'elevation', 'schedule', 'detail', 'libdetail', 'view3d', 'areatag'], viewport?.kind == null ? 'plan' : null);
      const pif = positive(viewport?.pif, null);
      const xIn = num(viewport?.xIn);
      const yIn = num(viewport?.yIn);
      const sheet = Number.isInteger(Number(viewport?.sheet)) && Number(viewport.sheet) >= 1
        ? Number(viewport.sheet) : 1;
      if (!safeId(id) || id < 1 || seen.has(id) || kind == null) return null;
      if (pif == null || xIn === null || yIn === null) return null;
      // THE WINDOW, CROPPED OR GROWN (Movie, 1 Oct: "the user should be
      // allowed to adjust the window size and position of the layouts on the
      // page", and "the scale should stay the same unless they decide to
      // change the scale"). Insets in paper inches off each side of the frame
      // the view would have uncropped: positive trims in, negative grows out.
      // The drawing never moves or rescales with it. Absent when untouched,
      // so every viewport saved before it reads the same.
      //
      // NO 40" CAP (jb, 2 Dec 2026: "i moved this window smaller ... several
      // times, and when i go back later it is enlarged at the top again").
      // The cap here was 40", but a SITE plan's natural frame takes in every
      // lot and street string: TIMBERHOUSE's is 73" tall at 1" = 10', so
      // trimming it to an 11x17 sheet needs 45" off the top. Each reload cut
      // that back to 40" and the window grew 5" out over the top of the paper.
      // The bound is only a guard against nonsense now.
      const crop = (() => {
        const c = viewport?.crop;
        if (!c || typeof c !== 'object') return null;
        const sides = ['l', 't', 'r', 'b'].map(side => {
          const value = num(c[side]);
          return value === null ? 0 : Math.max(-CROP_LIMIT_IN, Math.min(CROP_LIMIT_IN, value));
        });
        return sides.some(value => value !== 0)
          ? { l: sides[0], t: sides[1], r: sides[2], b: sides[3] } : null;
      })();
      // WHAT OF A HOLOGRAM THIS VIEWPORT SHOWS (hologram PRs 4-5): EXISTING,
      // DEMO and NEW each on unless switched off, so only an OFF is written
      // -- an existing plan, a demo plan, a new plan are three sheets of one
      // drawing, and the same three elevations.
      const hologram = Object.fromEntries(['existing', 'demo', 'new']
        .filter(key => viewport?.hologram?.[key] === false).map(key => [key, false]));
      // ITS OWN LAYERS SWITCHED OFF (PR #979), kept here since a window
      // brought in from another file comes with the ones its file had off.
      const layersOff = [...new Set((Array.isArray(viewport?.layersOff) ? viewport.layersOff : [])
        .map(v => String(v ?? '').trim()).filter(v => v && v.length <= 64))];
      // AND WHICH HOLOGRAMS IT LEAVES OUT (jb, 25 Nov 2026: SHOW LAYERS
      // turns a hologram on or off for one viewport), by hologram id.
      const hologramsOff = [...new Set((Array.isArray(viewport?.hologramsOff) ? viewport.hologramsOff : [])
        .map(v => String(v ?? '').trim()).filter(v => v && v.length <= 64))];
      const base = { id, kind, pif, xIn, yIn, sheet, ...(crop ? { crop } : {}),
        ...(Object.keys(hologram).length ? { hologram } : {}),
        ...(layersOff.length ? { layersOff } : {}),
        ...(cleanTextSize(viewport?.textSize) ? { textSize: cleanTextSize(viewport.textSize) } : {}),
        ...(hologramsOff.length ? { hologramsOff } : {}),
        // THE PHOTOS UNDER ITS VIEW LEFT OUT (jb, 7 Dec 2026); absent = shown.
        ...(viewport?.photosOff === true ? { photosOff: true } : {}),
        // THE TITLE / SCALE LINE JUSTIFIED (jb, 5 Dec 2026): absent = centred.
        ...(viewport?.titleAlign === 'left' || viewport?.titleAlign === 'right' ? { titleAlign: viewport.titleAlign } : {}),
        // AND DRAGGED OFF ITS PLACE (jb, 26 Dec 2026), in paper inches; absent
        // = under the window, as always.
        ...(viewport?.titleAt && Number.isFinite(viewport.titleAt.dx) && Number.isFinite(viewport.titleAt.dy)
          ? { titleAt: { dx: viewport.titleAt.dx, dy: viewport.titleAt.dy } } : {}),
        ...(sourceId ? { source: sourceId } : {}) };
      if (kind === 'plan') {
        const viewportLevelId = levelId(viewport?.levelId, levelIds);
        if (viewportLevelId == null) return null;
        seen.add(id);
        // WHICH DRAWING OF THE LEVEL (board NEW-2 part 2). A level is not one
        // drawing: FOUNDATION has the concrete and the basement walls above
        // it, so the composer deals two sheets off level 1 and each names the
        // view it shows.
        //
        // IT WAS DROPPED HERE UNTIL 23 SEP, which is why the two sheets came
        // out identical -- the composer wrote the key, the saved file carried
        // it, and this reader threw it away. proto/layout-record-harness.js
        // found it: nothing else in the repo opened a sheet set it had not
        // just composed, so no spec ever saw a viewport after a reload.
        //
        // AN ABSENT VIEW STAYS ABSENT rather than defaulting to 'plan'.
        // layout-plan.js's standing promise is that a viewport carrying no
        // view means EVERY view on the level, so a sheet set composed before
        // views existed must keep drawing what it always drew.
        const view = oneOf(viewport?.view, LINE_VIEWS, null);
        return {
          ...base, levelId: viewportLevelId,
          ...(view ? { view } : {}),
          // LET GO OF THE PLAN LOCK (jb, 27 Nov 2026): absent is locked.
          ...(viewport?.unlocked === true ? { unlocked: true } : {}),
        };
      }
      if (kind === 'section') {
        const cutId = Number(viewport?.cutId);
        if (!Number.isInteger(cutId) || !cutIds.has(cutId)) return null;
        seen.add(id);
        return { ...base, cutId };
      }
      if (kind === 'schedule') {
        const table = oneOf(viewport?.table, LAYOUT_SCHEDULE_TABLES, null);
        if (table == null) return null;
        seen.add(id);
        return { ...base, table };
      }
      // A DETAIL FROM A DETAILS LIBRARY (jb's DETAILS plan, step 4): always
      // from another file, the library, and named by its shelf there.
      if (kind === 'libdetail') {
        const shelfId = Number(viewport?.shelfId);
        if (!refs || !Number.isInteger(shelfId) || !refs.detailShelfIds.has(shelfId)) return null;
        seen.add(id);
        const frameLine = cleanFrameLine(viewport?.frameLine);
        return { ...base, shelfId, ...(frameLine ? { frameLine } : {}) };
      }
      // A 3D VIEW (jb, 27 Nov 2026: "the user can put them in Construction
      // plans too"): the house as the 3D viewer draws it from the camera
      // kept here, in a window `frameW` x `frameH` paper inches. This
      // drawing's own house only, for now.
      if (kind === 'view3d') {
        if (sourceId) return null;
        const side = (v, d) => Math.max(1, Math.min(40, positive(v, d)));
        const c = viewport?.camera;
        const camera = c && c.target && [c.target.x, c.target.y, c.target.z, c.yaw, c.pitch, c.dist, c.fov]
          .every(v => typeof v === 'number' && Number.isFinite(v))
          ? { target: { x: c.target.x, y: c.target.y, z: c.target.z }, yaw: c.yaw, pitch: c.pitch, dist: c.dist, fov: c.fov }
          : null;
        seen.add(id);
        return { ...base, frameW: side(viewport?.frameW, 6), frameH: side(viewport?.frameH, 4.5),
          ...(camera ? { camera } : {}) };
      }
      // THE BUILDING AREAS ITEM (jb, 5 Dec 2026: "add a BUILDING AREA TAG
      // to the construction plan too so i can place the floor area info on
      // the page wherever i want"): the plan's BUILDING AREA TAG printed in
      // a window `frameW` x `frameH` paper inches of its own, `tagId` naming
      // which tag (none = the MAIN FL one). This drawing's own, like 3D.
      if (kind === 'areatag') {
        if (sourceId) return null;
        const side = (v, d) => Math.max(0.3, Math.min(40, positive(v, d)));
        const tagId = viewport?.tagId == null || viewport.tagId === '' ? null : String(viewport.tagId).slice(0, 40);
        seen.add(id);
        return { ...base, frameW: side(viewport?.frameW, 2), frameH: side(viewport?.frameH, 1.4),
          ...(tagId ? { tagId } : {}) };
      }
      if (kind === 'detail') {
        const detail = oneOf(viewport?.detail, LAYOUT_DETAIL_IDS, null);
        if (detail == null) return null;
        seen.add(id);
        return { ...base, detail };
      }
      const elevId = oneOf(viewport?.elevId, LAYOUT_ELEV_IDS, null);
      if (elevId == null) return null;
      seen.add(id);
      return { ...base, elevId };
    }).filter(Boolean);
    return {
      paperKey: oneOf(raw?.paperKey, LAYOUT_PAPER_KEYS, null),
      orientation: oneOf(raw?.orientation, ['landscape', 'portrait'], null),
      titleblock: tbName(raw?.titleblock) || 'roughdrafter',
      titleblockMark: tbName(raw?.titleblockMark),
      // THE UPLOADED LOGO THE MARK NAMES, carried in the file (jb, 21 Dec
      // 2026: "how do we make sure that doesn't happen in the future?"). An
      // office logo lives in the browser's COMPANY STANDARDS under an id made
      // at upload; a browser that lost it, another computer, or a re-upload
      // (a new id) left the file naming a logo nobody had, and the sheet lost
      // its titleblock. LAYOUT writes the picture here and puts it back into
      // COMPANY STANDARDS on open. Kept here because MODEL writes back what
      // this returns. Only a real image data URL, of a logo's size.
      ...(() => {
        const logo = raw?.titleblockLogo;
        if (!logo || typeof logo !== 'object') return {};
        const id = typeof logo.id === 'string' ? logo.id.trim().slice(0, 40) : '';
        const dataUrl = typeof logo.dataUrl === 'string' ? logo.dataUrl : '';
        if (!id || !/^data:image\/(png|jpeg|gif|webp|svg\+xml);/i.test(dataUrl) || dataUrl.length > 400 * 1024) return {};
        const label = typeof logo.label === 'string' ? logo.label.trim().slice(0, 40) : '';
        const seq = Number.isFinite(Number(logo.seq)) && Number(logo.seq) > 0 ? Math.floor(Number(logo.seq)) : 0;
        return { titleblockLogo: { id, label, dataUrl, ...(seq ? { seq } : {}) } };
      })(),
      // ON UNLESS THE DRAWING SAYS OFF (9 Nov, the review: "north arrow off
      // by default"). A record that never carried the field is one the
      // LAYOUT page never wrote, and it opens the way a new drawing does.
      northArrow: raw?.northArrow !== false,
      // THE TWO NORTHS (Movie, 1 Oct): construction north in quarter turns
      // clockwise of up the plan, true north in whole degrees right (+) or
      // left (-) of it. Kept here, on the record MODEL and the Construction
      // Layout both write, so a change on either page is the other's. Absent
      // until somebody sets one; north.js reads absent as straight up.
      ...(raw?.north && typeof raw.north === 'object' ? { north: {
        cn: ((Math.round(Number(raw.north.cn) || 0) % 4) + 4) % 4,
        tn: (() => {
          const d = ((Math.round(Number(raw.north.tn) || 0) + 180) % 360 + 360) % 360 - 180;
          return d === -180 ? 180 : d;
        })(),
      } } : {}),
      auto: raw?.auto === true,
      // DEALT OVER A SUITE STOOD ON ITS FLOOR (LAYOUT.html, shelfOnFloor):
      // the set dealt before that was laid over nothing, and is dealt again
      // once; this says it has been.
      ...(raw?.suiteStood === true ? { suiteStood: true } : {}),
      viewports,
      // Only the files a window still shows: one whose last window was
      // deleted goes with the next save rather than riding in every save.
      ...(() => {
        const used = new Set(viewports.map(viewport => viewport.source).filter(Boolean));
        const kept = sources.filter(src => used.has(src.id));
        return kept.length ? { sources: kept } : {};
      })(),
      // THE SHEETS THEMSELVES, by title (Movie, 1 Oct). Sheet N is
      // sheets[N-1]. Until now a sheet existed only because a viewport sat
      // on it, so the set could not hold a named sheet with nothing drawn on
      // it yet -- SITE PLAN, ROOF PLAN, the floor layouts, ELECTRIC PLAN.
      // Read here, not only in LAYOUT, because MODEL reads this key and
      // writes back exactly what this returns: a key this drops is a key the
      // next MODEL save erases. An old file has none, and LAYOUT then works
      // the titles out from the viewports as it always has.
      sheets: (Array.isArray(raw?.sheets) ? raw.sheets : []).slice(0, 99)
        .map(sheet => ({ title: typeof sheet?.title === 'string'
          ? sheet.title.trim().toUpperCase().slice(0, 40) : '',
          // THIS SHEET ONLY (Movie, 26 Oct): a titleblock frame of its own,
          // by frame id; absent, the sheet wears the set's.
          ...(typeof sheet?.titleblock === 'string' && /^[A-Z0-9_-]{1,24}$/i.test(sheet.titleblock)
            ? { titleblock: sheet.titleblock } : {}) })),
      nextViewportId: Math.max(
        Number.isInteger(Number(raw?.nextViewportId)) ? Number(raw.nextViewportId) : 1,
        ...viewports.map(viewport => viewport.id + 1),
      ),
    };
  };

  // PROJECT SPECIFICATIONS: what this job says that the office master does not.
  // Only the differences persist — a project that accepts the master stores
  // nothing, so improving a master section improves every drawing that never
  // touched it. A copy of the whole master in every file would freeze each
  // project at the master it was started from, which is the failure this shape
  // exists to avoid.
  //   off   — a master section this job does not use
  //   body  — a master section this job rewords (the master text stays put)
  //   added — a section this job has and the master does not; it carries its
  //           own division and title, and its id is the drafter's number.
  // ── ESTIMATES (Movie, 23 Oct) ──────────────────────────────────────────
  // What the ESTIMATES page keeps in the file: the waste percent per
  // category (10-15%, his PDF tool's default of 15 when absent), a unit
  // price per row key, and notes. Quantities are never stored -- they are
  // read off the drawing each time (estimates.js) -- so nothing here can
  // go stale against the walls.
  const estimates = raw => {
    const pctOf = value => {
      const v = Number(value);
      return Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v * 10) / 10 : null;
    };
    const waste = {};
    ['flooring', 'roofing', 'exterior'].forEach(cat => {
      const v = pctOf(raw?.waste?.[cat]);
      if (v !== null) waste[cat] = v;
    });
    const prices = {};
    Object.entries(raw?.prices && typeof raw.prices === 'object' ? raw.prices : {}).forEach(([key, value]) => {
      const k = String(key).trim().slice(0, 80);
      const v = Number(value);
      if (k && Number.isFinite(v) && v >= 0) prices[k] = Math.round(v * 100) / 100;
    });
    const notes = String(raw?.notes ?? '').replace(/\r\n?/g, '\n').slice(0, 20000);
    return { waste, prices, ...(notes ? { notes } : {}) };
  };

  const specs = raw => {
    const id = value => String(value ?? '').trim().slice(0, 40);
    const line = value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const block = value => String(value ?? '').replace(/\r\n?/g, '\n').slice(0, 20000);
    const division = value => {
      const no = Number(value);
      return Number.isInteger(no) && no >= 1 && no <= 99 ? no : null;
    };
    const seen = new Set();
    const sections = (Array.isArray(raw?.sections) ? raw.sections : []).map(section => {
      const sectionId = id(section?.id);
      // A second entry for one id would make the page's answer depend on which
      // copy it read first. The first wins and the rest are dropped.
      if (!sectionId || seen.has(sectionId)) return null;
      const added = section?.added === true;
      const div = division(section?.div);
      // An added section with no division has nowhere to print — it would load
      // into the file and never appear on a page.
      if (added && div === null) return null;
      const off = section?.off === true;
      const body = section?.body == null ? null : block(section.body);
      const entry = { id: sectionId };
      if (added) {
        entry.added = true;
        entry.div = div;
        entry.title = line(section?.title);
        entry.kind = oneOf(section?.kind, ['notes', 'terms', 'table', 'legend'], 'notes');
        entry.body = body ?? '';
      } else {
        if (off) entry.off = true;
        if (body !== null) entry.body = body;
        // Neither off nor reworded: the job agrees with the master, so there is
        // nothing to carry.
        if (!off && body === null) return null;
      }
      seen.add(sectionId);
      return entry;
    }).filter(Boolean);
    // THE PRINTED PAPER (jb, 15 Dec 2026): 'ledger' (11 x 17, the letter page
    // blown up) is carried; letter is the default and carries nothing.
    return raw?.paper === 'ledger' ? { sections, paper: 'ledger' } : { sections };
  };

  // Backgrounds are at most two other levels, never the active one.
  const backgroundLevelIds = (rawIds, levelIds, activeLevelId) =>
    (Array.isArray(rawIds) ? rawIds : [])
      .map(Number)
      .filter((id, index, ids) => levelIds.has(id) && id !== activeLevelId && ids.indexOf(id) === index)
      .slice(0, 2);

  // How a point is written to the file. A point pulled from another point
  // carries its source and offsets so the link survives a reload; a free point
  // writes three numbers. This is a FORMAT question and it belongs beside the
  // readers, not on the page that happens to serialize.
  const pointForStorage = point => {
    const stored = { x: point.x, y: point.y || 0, z: point.z };
    if (point.srcId) {
      stored.srcId = point.srcId;
      stored.offX = Number.isFinite(point.offX) ? point.offX : 0;
      stored.offZ = Number.isFinite(point.offZ) ? point.offZ : 0;
    }
    return stored;
  };

  // WHAT A DOWNLOADED DRAWING IS CALLED. Both pages used to hand every
  // download the same name -- `model-drawing.json` -- so a drafter who saved
  // four times had model-drawing.json, (1), (2), (3) in their downloads with
  // nothing but the browser's arrival order to tell them apart, and the
  // second save of a session overwrote the first on any OS that does not
  // number duplicates.
  //
  // LOCAL TIME, TO THE MINUTE: 20260913T2201.draft (Movie, 13 Sep). Not UTC,
  // because the name is read by the person who pressed the button and their
  // clock is the one on the wall; not seconds, because two saves inside one
  // minute are the same drafting minute and a seconds field invites a file
  // per keystroke.
  //
  // The extension is scrubbed to the same shape the old page scrubbed it to,
  // and every one of the four the picker offers is plain JSON inside.
  const drawingFileExtension = value => String(value || 'json')
    .toLowerCase()
    .replace(/^\./, '')
    .replace(/[^a-z0-9_-]/g, '') || 'json';

  // THE PROJECT'S NAME AFTER THE DATE (jb, 18 Dec 2026: "my rough drafter
  // file saving system ... doesn't have the name of the project (just the date
  // but no project name)" -- his ArchiCAD folders are dated AND named). The
  // date stays first, so a folder still sorts oldest to newest; the name is
  // the PROJECT tab's PROJECT NAME, with the characters a file name cannot
  // carry taken out. No name, the date alone, as before.
  const fileNamePart = value => String(value ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '').slice(0, 110).trim();
  // OWNER AND ADDRESS, whichever are filled (jb, 18 Dec 2026: "prompt the guy
  // to enter OWNER and ADDRESS and if he only enters one use only one, or if
  // both use both") -- a builder's jobs share an owner and differ by street,
  // a homeowner's are told apart by name. The PROJECT tab's OWNER (`client`)
  // and CIVIC ADDRESS (`address`); neither, its PROJECT NAME.
  const projectFileLabel = info => {
    if (!info || typeof info !== 'object') return fileNamePart(info);
    const parts = [info.client, info.address].map(v => fileNamePart(v).slice(0, 50).trim()).filter(Boolean);
    return parts.length ? parts.join('_') : fileNamePart(info.name);
  };
  // THE JOB'S FOLDER NAME, in jb's own folder style: the start date as
  // 18DEC2026, then OWNER_ADDRESS. A browser cannot make a folder, so MODEL
  // shows it to copy. No start date, today's.
  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const projectFolderName = (info, today = new Date()) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(info?.startDate || ''));
    const day = m ? `${Number(m[3])}${MONTHS[Number(m[2]) - 1] || ''}${m[1]}`
      : `${today.getDate()}${MONTHS[today.getMonth()]}${today.getFullYear()}`;
    const label = projectFileLabel(info);
    return label ? `${day}_${label}` : day;
  };
  const drawingFileName = (extension, at, project) => {
    const when = at instanceof Date ? at : new Date();
    const pad = n => String(n).padStart(2, '0');
    const stamp = `${when.getFullYear()}${pad(when.getMonth() + 1)}${pad(when.getDate())}`
      + `T${pad(when.getHours())}${pad(when.getMinutes())}`;
    const name = projectFileLabel(project);
    return `${stamp}${name ? `_${name}` : ''}.${drawingFileExtension(extension)}`;
  };

  // A CONSTRUCTION LINE (jb, 14 Dec 2026, and 21 Dec: "i'd like them in
  // the sections and elevations too ... but not seen when printed in PDF or
  // on paper") is MODEL's alone. The CONSTRUCTION LAYOUT and the REAL ESTATE
  // PLAN paint this copy: the plan lines and the E1-E4 / section lines marked
  // `constructionLine` are left out. Hand dims keep their own two points, so
  // one snapped to a construction line still prints. The drawing handed in
  // is never changed; with none to leave out it comes back as it was.
  function withoutConstructionLines(saved) {
    if (!saved || typeof saved !== 'object') return saved;
    const off = item => item?.constructionLine === true;
    const lines = Array.isArray(saved.lines) && saved.lines.some(off);
    const marks = Array.isArray(saved.elevationMarks) && saved.elevationMarks.some(off);
    if (!lines && !marks) return saved;
    return {
      ...saved,
      ...(lines ? { lines: saved.lines.filter(item => !off(item)) } : {}),
      ...(marks ? { elevationMarks: saved.elevationMarks.filter(item => !off(item)) } : {}),
    };
  }

  // ── A SUITE OPENED BY ITSELF (jb, 8 Dec 2026: "i'm trying to save just a
  // suite online so i can look at it in 3D by itself but it isn't showing
  // anything"). A suite drawn on a BONEYARD shelf keeps every wall, door,
  // fixture and room tag on the shelf -- a negative level id, which no floor
  // of the house carries -- so a file whose walls are ALL on shelves (SAVE
  // SHELF's suite file, or a drawing with nothing drawn but the shelf, sent
  // to 3D with SAVE ONLINE or OPEN IN 3D) built nothing at all, and the
  // REAL ESTATE PLAN had no floor plan to place. It stands
  // on the drawing's lowest floor instead (MAIN FL in the usual template),
  // the rule MODEL's suiteOnFloor already follows when a suite is brought
  // in. Only one shelf: the one the drafter stood on when it was saved, or
  // else the first that has walls; any other shelf stays parked. Null when
  // the drawing has walls on a floor of its own (nothing to do). The 3D
  // page (viewer/house-mesh.js build), REALESTATEPLAN.html and LAYOUT.html
  // read it; the file itself is never changed.
  // `opts.keep` (CONSTRUCTION LAYOUT): the shelf keeps its own drawing too,
  // and the floor gets a copy, so a viewport placed on the shelf still draws.
  //
  // NOR IN A COMPILED PLAN (jb, 27 Dec 2026, North Point: "that extra suite is
  // showing still but i can't see it on the plan"). Its buildings are all
  // holograms, so it has no floor walls of its own either, and the suite
  // parked on its shelf was stood against PHASE 1. A hologram showing with
  // walls on a floor is the building; the shelf stays parked.
  function shelfOnFloor(saved, opts = {}) {
    const walls = saved && Array.isArray(saved.walls) ? saved.walls.filter(w => w && w.start && w.end) : [];
    if (!walls.length || walls.some(w => !(Number(w.levelId) < 0))) return null;
    const holos = Array.isArray(saved.holograms) ? saved.holograms : [];
    if (holos.some(h => h && !h.hidden && (h.source?.walls || []).some(w => w && Number(w.levelId) >= 0))) return null;
    const onShelf = new Set(walls.map(w => Number(w.levelId)));
    const active = -Number(saved.activeBoneyardShelfId);
    const shelf = onShelf.has(active) ? active : [...onShelf].sort((a, b) => b - a)[0];
    const list = Array.isArray(saved.levels) ? saved.levels : [];
    // MODEL's floorsOf: whole storeys only, not the FOUNDATION (1), half
    // levels (2, 4), the CEILING plan (6), the ROOF (7) or the SITE (8).
    const NOT_FLOORS = new Set([1, 2, 4, 6, 7, 8]);
    const floors = levels(list)
      .filter(l => l && !NOT_FLOORS.has(Number(l.id)))
      .slice().sort((a, b) => (Number(a.elev) || 0) - (Number(b.elev) || 0));
    const target = floors.length ? Number(floors[0].id) : 3;
    const out = { ...saved, levels: floors.length ? list : [...list, { id: 3, name: 'MAIN FL', elev: 0, visible: true }] };
    const KEEP = new Set(['levels', 'holograms', 'boneyardOutlines', 'boneyardShelves']);
    Object.keys(saved).forEach(key => {
      const items = saved[key];
      if (KEEP.has(key) || !Array.isArray(items)) return;
      if (!items.some(item => item && typeof item === 'object' && Number(item.levelId) < 0)) return;
      const mine = item => item && typeof item === 'object' && Number(item.levelId) === shelf;
      out[key] = opts.keep
        ? [...items, ...items.filter(mine).map(item => ({ ...item, levelId: target }))]
        : items.filter(item => !(item && typeof item === 'object' && Number(item.levelId) < 0 && Number(item.levelId) !== shelf))
          .map(item => (mine(item) ? { ...item, levelId: target } : item));
    });
    return out;
  }

  window.DraftDrawingFormat = {
    VERSION,
    drawingFileExtension,
    drawingFileName,
    projectFileLabel,
    projectFolderName,
    checkEnvelope,
    cleanTextSize,
    cleanFrameLine,
    point,
    levelId,
    levels,
    withCeilingLevel,
    CEILING_LEVEL_ID,
    cuts,
    levelLocks,
    dimensions,
    columns,
    superNodes,
    beams,
    railings,
    stairs,
    deckStairs,
    windowWells,
    roofVents,
    signs,
    elevators,
    notes,
    roomTags,
    areaStamp,
    FLOORING_TYPES,
    FLOORING_FINISHES,
    ROOM_FLOORING_LIFT_IN,
    ROOM_FLOORING_THICK_IN,
    loopAreaSqFt,
    elevationMarks,
    electricDevices,
    fenestrations,
    fixtures,
    surfaceOpenings,
    shapes,
    ceilingOf,
    CEILING_DEFAULTS,
    roofs,
    ROOF_OVERHANG_MAX_FT,
    ROOF_FASCIA_IN,
    ROOF_FASCIA_MIN_IN,
    ROOF_FASCIA_MAX_IN,
    roofFasciaIn,
    WINDOW_HEAD_FT,
    SUPERSEDED_WINDOW_HEADS_FT,
    roofHeelIn,
    ROOF_HEEL_RAISE_MAX_IN,
    roofHeelDropLimitIn,
    clampRoofHeelIn,
    walls,
    lines,
    floors,
    boneyardShelves,
    boneyardOutlines,
    outlines,
    underlays,
    holograms,
    hologramLayers,
    hologramPoint,
    hologramLocal,
    HOLOGRAM_DEMO_KINDS,
    projectInfo,
    zoneHeights,
    sectionTable,
    SECTION_TABLE_TYPES,
    SECTION_TABLE_FIELDS,
    SECTION_TABLE_CHOICES,
    SECTION_TABLE_CHOICES_BY_TYPE,
    SECTION_TABLE_CHOICE_FIELDS,
    specs,
    estimates,
    layout,
    layoutSources,
    layoutSourceDrawing,
    tour,
    roofIntent,
    buildType,
    SUITE_KINDS,
    suiteKind,
    SHELF_KINDS,
    shelfKind,
    isGenericHologramFile,
    shelfOnFloor,
    withoutConstructionLines,
    STANDALONE_KINDS,
    standalone,
    DETAIL_CATEGORIES,
    DETAIL_SCALES,
    DETAIL_DEFAULTS,
    detailCard,
    detailTitleRows,
    BUILD_TYPES,
    CASEMENT_TYPES,
    OPENING_MATERIALS,
    OPENING_MATERIAL_COLOURS,
    OPENING_COLOURS,
    OPENING_FRAME_IN,
    openingLookRecord,
    openingLook,
    resolveOpeningLook,
    doorOpenAngleDeg,
    doorFromFloorFt,
    DOOR_FROM_FLOOR_MAX_FT,
    DOOR_OPEN_ANGLE_DEFAULT,
    DOOR_OPEN_ANGLE_MAX,
    DOOR_DEFAULT_COLOURS,
    DOOR_TYPES,
    DOOR_STYLES,
    DOOR_LEAF_DESIGNS,
    garagePlan,
    GARAGE_PLANS,
    autoDimFirstOffsetFt,
    AUTO_DIM_FIRST_OFFSET_FT,
    SPLIT_BUILD_TYPES,
    GARAGE_FOUNDATIONS,
    sectionRowForBuildType,
    upperFloorForBuildType,
    backgroundLevelIds,
    pointForStorage,
    oneOf,
    number,
    positive,
  };
})();
}