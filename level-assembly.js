// LEVEL ASSEMBLY — what one level is made of: its wall height and the floor
// built on top of it.
//
// Pulled out because THREE copies of this had grown: MODEL.dc.html's, an
// identical pair in LAYOUT.html, and a third in proto/elevation-harness.js
// whose comment already admitted it "mirrors LAYOUT.html's
// normaliseLevelAssembly exactly". Three copies of a defaults table is three
// chances for a drafter's 2x12 to mean 11.5" on one board and 11.875" on
// another.
//
// WHAT FORCED IT NOW. stair-geometry.js works out a stair's rise from the
// level below -- wall height plus this level's floor assembly -- and MODEL.html
// has to answer that question to paint a stair at all. It could not: the
// normaliser lived on the component. Feeding the stair its STORED riseFt
// instead was the tempting shortcut and it is wrong, because MODEL.dc.html
// re-derives the rise on every paint and never writes it back (see
// _stairCurrentLayout: "the rise captured at placement" is a FALLBACK, not the
// truth). Edit a wall height, save, and the stored rise is stale -- so the two
// boards would have drawn the same drawing with different riser counts.
//
// Pure, and it reads nothing. Every caller reads it here -- LAYOUT.html
// adopted it in c420e80 and holds no table of its own.
if (!window.DraftLevelAssembly) {
(() => {
  // 8'-1 1/8": eight foot studs on a plate, plus the double top plate.
  const DEFAULT_WALL_TOP_FT = (8 * 12 + 1 + 1 / 8) / 12;
  // The wall tool's old flat default, read as "on PROJECT" (jb, 28 Nov 2026).
  const LEGACY_WALL_TOP_FT = 8;
  const DEFAULT_FLOOR_ASSEMBLY = Object.freeze({
    joistDepthIn: 11 + 7 / 8,
    joistSpacingIn: 16,
    sheathingIn: 3 / 4,
  });
  // HOW THICK THAT FLOOR IS, 12 5/8" -- the TJI plus its sheathing, which is
  // the assembly above added up. It lived as a MODEL.dc.html local while the
  // assembly it describes lived here, and the two pages then disagreed:
  // MODEL.html told drawing-format a floor with no stored thickness was 0.75
  // ft, this page said 1.052. Nothing had caught it because the old page
  // always writes the field, so the fallback was only ever reached by a
  // hand-edited file -- and then the two pages would have drawn the same
  // drawing at different thicknesses, in section, where it shows.
  const DEFAULT_FLOOR_THICKNESS_IN = DEFAULT_FLOOR_ASSEMBLY.joistDepthIn
    + DEFAULT_FLOOR_ASSEMBLY.sheathingIn;
  // Framed floor joist choices offered by the FLOOR JOISTS box. OWJ depth is
  // entered by hand since open-web joists come in many depths.
  const JOIST_TYPES = Object.freeze([
    // Dressed sizes, 1 1/2" wide: jb, 16 Nov 2026, "the 2x12 should be
    // 1.5x11 1/4" (it read 11 1/2" until then) -- "once you put on 3/4"
    // sheathing makes it 12" even".
    Object.freeze({ id: 'conv_2x8', label: '2x8', depthIn: 7 + 1 / 4 }),
    Object.freeze({ id: 'conv_2x10', label: '2x10', depthIn: 9 + 1 / 4 }),
    Object.freeze({ id: 'conv_2x12', label: '2x12', depthIn: 11 + 1 / 4 }),
    Object.freeze({ id: 'tji', label: 'TJI', depthIn: 11 + 7 / 8 }),
    Object.freeze({ id: 'owj', label: 'OWJ', depthIn: null }),
  ]);
  const DEFAULT_JOIST_TYPE = 'tji';

  // ── HOW THE FLOOR MEETS THE WALL (Movie, 13 Oct) ────────────────────────
  //
  // "BALLOON / LEDGER framing and PLATFORM framing", offered on the level's
  // card beside FLOOR JOISTS.
  //
  // PLATFORM is what this app has always drawn, and stays the default: the
  // deck lands ON the wall below and the storey above stands on the deck --
  // the floor SEPARATES the walls.
  //
  // BALLOON / LEDGER hangs the floor INSIDE the walls instead, on a ledger
  // fastened to the inside face, and the wall runs on past it. Movie, reading
  // the North Point suite details (D3W / D5W, "0-0 ELEV AT SEAM TOP OF
  // FOUNDATION"): "the floor isn't ON the foundation it is hanging on the
  // SIDE of the interior of the foundation and the sill plate is only covered
  // by the 3/4" sheathing of the flooring (the top of the joists align with
  // the top of the sill plate)" -- the joists running "inward from the ledger
  // to the other inside of foundation wall to land on the other ledger".
  //
  // WHY IT EARNS A FIELD: the deck comes out a whole joist depth lower, so
  // the threshold sits near grade instead of a foot above it. That is the
  // wheelchair-accessible floor the ON-GRADE tile is for, and it is the same
  // framing a BILEVEL's ENTRY landing wants -- Movie: "this method of framing
  // could also be used for the entry way of bilevels which is a close to
  // grade floor also".
  //
  // PER LEVEL, NOT PER BUILD TYPE, for exactly that reason: a bilevel's ENTRY
  // is balloon-framed while the MAIN FL over it is not, so no single answer
  // for a whole house is true. It belongs beside joistType, which is the
  // other thing about a floor a level answers for itself.
  const FRAMING_TYPES = Object.freeze([
    Object.freeze({ id: 'platform', label: 'PLATFORM' }),
    Object.freeze({ id: 'balloon', label: 'BALLOON / LEDGER' }),
  ]);
  const DEFAULT_FRAMING = 'platform';
  const isBalloonFramed = assembly => assembly?.framing === 'balloon';

  // Footings run 8" deep (typ), setting the bottom of excavation below the wall.
  const DEFAULT_FOOTING_DEPTH_IN = 8;
  // Basement slabs pour 3" (typ house; a garage runs 4").
  const DEFAULT_FDN_SLAB_THICKNESS_IN = 3;

  // NOT EVERY LEVEL FRAMES THE SAME, and until 6 Sep this module could not say
  // so. Commander Devin's ruling that day: the half-level assembly stays a
  // DERIVE, and this file becomes ROLE-AWARE, so there is ONE deriver instead
  // of two vocabularies. No new persisted key -- a role is read off the level,
  // never stored beside it.
  //
  // WHAT THE MISSING VOCABULARY COST. PROJECT.html grew its own copy of this
  // table because it had per-level facts to express and no way to express them
  // here: an 8'-0" foundation pour against the house's 8'-1 1/8", ENTRY's
  // 2x10s, OVER GARAGE's clear span. That copy was a FOURTH -- the three this
  // module was extracted to end were MODEL's, LAYOUT's and the elevation
  // harness's -- and it was never counted, because it did not look like drift.
  // It was not drift. It was the design, kept in the only place that could
  // hold it.
  //
  // So a half-level added on the Model Space drew a 12 5/8" floor while the
  // PROJECT page read 10" for the same level: two pages self-consistent and
  // disagreeing, which is the derive/store divergence class exactly.
  const FOUNDATION_POUR_FT = 8;
  // THE SILL PLATE ON TOP OF THE POUR, and the reason the foundation's wall
  // height is not the pour. Movie, 7 Sep: "default is 8\" conc wall with 1.5\"
  // pt sill plate 8'1.5\" total (default)" and "8'1.5\" foundation it needs a
  // sill plate". The floor bears on the SILL, not on the concrete, so the
  // height a level asks for is pour + sill.
  //
  // IT LIVES HERE NOW, AND IT USED TO LIVE IN project-page.js. That page still
  // exports it and nine call sites still read it from there -- unchanged, and
  // now re-exported from this module rather than declared a second time. A
  // sill thickness typed in two files is the fourth-copy problem, and this
  // repo spent 6 Sep removing one of those.
  //
  // THE PATTERN WAS ALREADY IN THE FILE, FOR THE SPLIT AND NOT FOR THE HOUSE.
  // project-page.js: "The SPLIT's 5'-0\" concrete wall with the 1 1/2\" sill on
  // top is the office default -- 5'-1 1/2\" to the bearing surface, and the
  // entry floor sits on that sill". Same composition, already correct there.
  // The house foundation is the one that never got it.
  const SILL_PLATE_IN = 1.5;
  // A 2x laid flat on an ICF wall under the roof, one or two of them.
  const TOP_PLATE_IN = 1.5;
  const topPlatesOf = assembly => (Number(assembly?.topPlates) === 2 ? 2 : 1);
  // 8'-1 1/2" to the bearing line. Composed, not typed: quoting 97.5 here
  // would survive the pour changing, and the pour is the number a drafter
  // actually edits.
  const FOUNDATION_WALL_TOP_FT = (FOUNDATION_POUR_FT * 12 + SILL_PLATE_IN) / 12;
  // AND IT IS THE BEARING LINE, WHICH IS NOT THE CONCRETE'S OWN HEIGHT. A
  // level asks "how far up does the floor sit", and that is pour + plate;
  // the PROJECT page's FDN WALL box asks "how tall is the pour", and that is
  // this less the attachment. Movie, 16 Sep, reading the label off the
  // section: "it says foundation 8'1.5\" the foundation should be 8' and then
  // the sill plat is 1.5\"".
  //
  // THE STORED NUMBER DID NOT MOVE, on purpose -- MODEL.dc.html stands its
  // foundation walls at this height with no plate of its own, so lowering it
  // to the pour would drop every modelled main floor 1 1/2" and shorten the
  // stair that reaches it. The split lives in the two pages' PRESENTATION:
  // PROJECT shows the pour and the attachment as separate numbers that add
  // back up to this one.
  // ONE HEIGHT FOR EVERY FOUNDATION WALL TYPE, ON PURPOSE. An ICF wall and a
  // PT SPF wood foundation do not stack to the same number as an 8" pour with
  // a sill, and Movie holds those: 7 Sep, "PT SPF wall and ICF wall heights
  // will be different but don't worry about it until you figure out the 8\"
  // conc wall", then "leave them 8'1.5\" for now i will change them in the
  // futre" and "user can change them".
  //
  // SO THIS IS A HELD DECISION, NOT A GAP. All three types default to the
  // concrete answer, and a drafter who needs another types it -- a stored
  // wallHeightFt already beats this default through normaliseLevelAssembly's
  // `positive(raw.wallHeightFt, base.wallHeightFt)`, the same stored-beats-
  // derived contract every other field here has. Written down so the next
  // reader does not invent the other two numbers to "finish" the table.
  // THE ENTRY LEVEL FRAMES IN 2x10, NOT I-JOIST. Movie, 5 Sep: "the entry
  // floor i put 2x10 typical with 3/4" ply sheathing", and 6 Sep: "the entry
  // joists are 9.25" with 3/4" ply sheathing". 9 1/4 + 3/4 = a 10" package.
  const ENTRY_JOIST_IN = 9 + 1 / 4;
  // OVER GARAGE SPANS CLEAR, so it does not get the house's joist. A house
  // floor lands on interior walls every dozen feet; a garage has none, so the
  // 11 7/8" that works over a bedroom will not cross a double bay.
  //
  // 19 1/4" JOIST, AND THE 20 IS THE PACKAGE. Movie, 6 Sep: "make the joists
  // 19.25" with 3/4" sheathing". PROJECT.html carried 20 as the JOIST for a
  // day -- written before the correction, so it contradicted nothing when
  // written -- and drew every over-garage deck 3/4" high.
  const OVER_GARAGE_JOIST_IN = 19 + 1 / 4;

  // A level's ROLE is what it does in the building, not where it sits in a
  // list. Ids are the pages' vocabulary; this is the module's.
  const LEVEL_ROLES = Object.freeze(['floor', 'foundation', 'entry', 'overGarage']);
  // The ids are fixed by the numbering both pages already share -- floors odd,
  // half-levels even, 1 FOUNDATION / 2 ENTRY / 4 OVER GARAGE -- and mapping
  // them HERE is the point of the ruling: one place says which level frames
  // differently, instead of each page keeping its own answer.
  const ROLE_BY_LEVEL_ID = Object.freeze({ 1: 'foundation', 2: 'entry', 4: 'overGarage' });
  const levelRole = levelId => ROLE_BY_LEVEL_ID[levelId] || 'floor';

  // ── WHAT A LEVEL IS CALLED ON SCREEN ────────────────────────────────────
  //
  // Movie, 19 Sep: "lets name them 0.5 MAIN FL / 1 MAIN FL / 1.5 2ND FL /
  // 2 2ND FL --- this will actually make most sense". The number is WHERE the
  // level sits and the name is WHICH FLOOR IT BELONGS TO, so a bilevel's
  // entry reads as a partial main floor and the room over a garage as a lower
  // second floor -- which is what he called it when he ruled the room over a
  // 2 STOREY garage onto 2ND FL: "the 'over garage' layer is for bilevels
  // when that would be a 'lower' 2nd floor".
  //
  // ONLY THE STOREYS ARE NUMBERED. Movie, same conversation, on FOUNDATION,
  // ROOF, SITE and BONEYARD: those carry no number, because a number here
  // means a floor to stand on and they are not floors. A level a drafter adds
  // himself gets none either -- _addLevel hands out ids from 9 up, which are
  // outside this scheme entirely.
  //
  // DERIVED, NEVER STORED, and that is not a style preference. A level is a
  // RECORD with a `name`, so changing the stored strings would leave every
  // file made before today reading MAIN FL while a new one read 1 MAIN FL --
  // the same level under two names depending on when it was saved. It would
  // also break the lookups that find a level BY name. Derived, a file saved
  // either side of this change is byte-identical, `levels.find(l => l.name
  // === 'MAIN FL')` goes on working, and a locator matching 'MAIN FL' still
  // matches because '1 MAIN FL' contains it.
  //
  // THE ID IS THE IDENTITY. These four ids are constants the pages share and
  // never allocate, so id 2 is the bilevel entry and id 4 the over-garage
  // wherever they turn up. The stored name is honoured where it says
  // something this table does not know -- a drawing whose id 3 is called
  // GROUND reads '1 GROUND', not '1 MAIN FL' -- so the rename never silently
  // eats a word somebody chose.
  const STOREY_NUMBER = Object.freeze({ 2: '0.5', 3: '1', 4: '1.5', 5: '2' });
  const STOREY_FLOOR = Object.freeze({ 2: 'MAIN FL', 3: 'MAIN FL', 4: '2ND FL', 5: '2ND FL' });
  // What these levels are called in a file today, which is the only thing
  // this table is allowed to replace.
  const STOREY_STORED = Object.freeze({ 2: 'ENTRY', 3: 'MAIN FL', 4: 'OVER GARAGE', 5: '2ND FL' });

  // ── A HALF LEVEL AND ITS WHOLE ONE ARE ONE STOREY TO FRAME ──────────────
  //
  // Movie, 13 Oct, on a MOD BILEVEL whose main floor beam had been filed
  // against the ENTRY landing: "lets consider the 0.5 and 1 storey as ONE
  // 'level' for this situation".
  //
  // THE TABLE ABOVE ALREADY SAYS IT. STOREY_FLOOR reads 2 and 3 as MAIN FL
  // and 4 and 5 as 2ND FL -- a half level is a PART of the floor above it,
  // which is why they are numbered 0.5 and 1 rather than given names of
  // their own. What was missing is anything that ASKED: the framing walked
  // the floor list one entry at a time, so a landing six feet across came
  // between the foundation and the floor it actually holds up, and the beam
  // under a 61 ft house was sized by the landing and drawn on its sheet.
  //
  // ONE STOREY IS THE SET OF LEVELS SHARING A FLOOR NAME, and a level the
  // table does not know is a storey of its own -- a drafter's own level
  // (ids from 9 up) has no half to pair with and must not be folded into
  // somebody else's. `storeyKeyOf` returns that name or the id itself, so
  // the comparison is one `===` wherever this is asked.
  const storeyKeyOf = levelId => STOREY_FLOOR[levelId] || `level ${Number(levelId)}`;
  const sameStorey = (a, b) => storeyKeyOf(a) === storeyKeyOf(b);
  // THE LEVEL THAT SPEAKS FOR THE STOREY is its WHOLE one, not its half: the
  // storey is called MAIN FL because of level 3, and a message naming
  // "0.5 MAIN FL" as the floor being framed would name the landing again.
  // Highest id wins, which is the whole number in every pair the table has
  // (3 over 2, 5 over 4) and the only member when there is no pair.
  const storeyHeadOf = (levelIds, levelId) => (levelIds || [])
    .map(Number)
    .filter(id => sameStorey(id, levelId))
    .sort((a, b) => b - a)[0];

  const levelLabel = (levelId, storedName) => {
    const number = STOREY_NUMBER[levelId];
    const stored = String(storedName == null ? '' : storedName).trim();
    if (!number) return stored || `level ${levelId}`;
    const floor = (!stored || stored === STOREY_STORED[levelId])
      ? STOREY_FLOOR[levelId] : stored;
    return `${number} ${floor}`;
  };

  // Only what the role CHANGES. Everything unlisted stays the house default,
  // so a role can never quietly re-answer a field it has no opinion about.
  // ONLY WHAT COMMANDER DEVIN RULED, which is the half-levels and nothing
  // else. FOUNDATION IS DELIBERATELY ABSENT.
  //
  // PROJECT.html pours its foundation wall at 8'-0" and MODEL.dc.html has
  // always drawn it at the house's 8'-1 1/8". That is a THIRD divergence, it
  // predates this work, and consolidating it here would have changed the
  // height of an existing drawing's foundation wall with no press behind it --
  // which board #313 forbids and which CI caught: section-view.spec.js:160
  // went red on a garage section whose concrete band moved.
  //
  // So the foundation pour stays PROJECT's own answer until somebody rules
  // it, and this table carries only the two joists that were ruled. A
  // consolidation that quietly resolves an unruled disagreement is not a
  // consolidation, it is a decision nobody made.
  const ROLE_DEFAULTS = Object.freeze({
    // A FOUNDATION IS NOT A FRAMED WALL, and until 7 Sep this table said it
    // was. With no entry here the foundation fell through to
    // DEFAULT_WALL_TOP_FT -- eight-foot STUDS plus a DOUBLE TOP PLATE, a
    // stick-framing formula applied to concrete, landing on 8'-1 1/8" and
    // looking close enough to the right answer to survive.
    foundation: Object.freeze({ wallHeightFt: FOUNDATION_WALL_TOP_FT }),
    entry: Object.freeze({ joistDepthIn: ENTRY_JOIST_IN }),
    // AND IT IS AN OPEN WEB JOIST, not a deep TJI. Movie, 28 Sep: "the floor
    // joists will need to be 19.25\" thick OWJ". The depth was already
    // right and the TYPE was still the house's default, so the one level on
    // the drawing that cannot take a TJI was the one labelled TJI. The
    // reason is the paragraph above OVER_GARAGE_JOIST_IN: a garage has no
    // interior walls to land on, and clear-spanning a double bay is what an
    // open web joist is for.
    //
    // ITS DEPTH IS STILL STORED, which is why this is a default and not a
    // rule. JOIST_TYPES carries a null depth for OWJ -- "entered by hand
    // since open-web joists come in many depths" -- so the 19 1/4" beside it
    // is the office answer a drafter may type past.
    overGarage: Object.freeze({
      joistDepthIn: OVER_GARAGE_JOIST_IN, joistType: 'owj' }),
  });

  // Per-level wall + floor assembly: the WALL HEIGHT and FLOOR JOISTS boxes
  // edit these, and the sidebar's border heights derive from them.
  //
  // THE ROLE IS OPTIONAL AND DEFAULTS TO 'floor', so every existing caller
  // keeps the answer it had. A caller that knows the level passes its role and
  // gets the right one.
  const defaultLevelAssembly = (role = 'floor') => ({
    wallHeightFt: DEFAULT_WALL_TOP_FT,
    joistType: DEFAULT_JOIST_TYPE,
    // PLATFORM unless a drafter says otherwise -- see FRAMING_TYPES. Every
    // drawing made before this field existed keeps the floor it was drawn
    // with, because that is what it was drawn with.
    framing: DEFAULT_FRAMING,
    joistDepthIn: DEFAULT_FLOOR_ASSEMBLY.joistDepthIn,
    joistSpacingIn: DEFAULT_FLOOR_ASSEMBLY.joistSpacingIn,
    sheathingIn: DEFAULT_FLOOR_ASSEMBLY.sheathingIn,
    slabThicknessIn: DEFAULT_FDN_SLAB_THICKNESS_IN,
    footingDepthIn: DEFAULT_FOOTING_DEPTH_IN,
    footingWidthIn: null, // null → derived from the foundation wall type
    // The level's exterior wall assembly id. null → the drawing's shared
    // answer: activeWallType's exterior default for a framed floor, 8"
    // concrete for the FOUNDATION. Floors share one type almost always, so
    // this is the rare-split override, not the usual home of the choice.
    // Validated as an id against wall-types.js by the pages that draw — this
    // module holds no wall table and must stay loadable without one.
    // Stud SPACING stays out on purpose: a per-floor spacing is estimating
    // data for later, not part of the assembly's drawn thickness.
    wallType: null,
    // WHAT KIND OF FOUNDATION THIS IS, where wallType says what it is made
    // of. Movie, 17 Sep: "on house foundation side i realized we sill also
    // need a house GRADE BEAM", and, asked whether that belonged beside the
    // wall-type dropdown or inside it: "it will be part of the foundation
    // dropdown because the grade beam will replace the foundation wall".
    //
    // TWO KEYS BECAUSE THEY ARE TWO FACTS, offered as one question. A wall
    // type is a THICKNESS and a layer stack -- wall-types.js owns that table
    // and every page validates a stored id against it -- and a grade beam is
    // none of those things: no strip footing, piles instead, and a crawl
    // space rather than a basement behind it. Filing it as a wall type would
    // hand every reader of wallType a value that is not one. 'wall' is the
    // default and means "ask wallType", so nothing already saved changes.
    foundationKind: 'wall',
    ...(ROLE_DEFAULTS[role] || {}),
  });

  const normaliseLevelAssembly = (raw, role = 'floor') => {
    const base = defaultLevelAssembly(role);
    if (!raw || typeof raw !== 'object') return base;
    const positive = (value, fallback) =>
      Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : fallback;
    return {
      wallHeightFt: positive(raw.wallHeightFt, base.wallHeightFt),
      joistType: JOIST_TYPES.some(type => type.id === raw.joistType) ? raw.joistType : base.joistType,
      framing: FRAMING_TYPES.some(type => type.id === raw.framing) ? raw.framing : base.framing,
      joistDepthIn: positive(raw.joistDepthIn, base.joistDepthIn),
      joistSpacingIn: positive(raw.joistSpacingIn, base.joistSpacingIn),
      sheathingIn: positive(raw.sheathingIn, base.sheathingIn),
      slabThicknessIn: positive(raw.slabThicknessIn, base.slabThicknessIn),
      footingDepthIn: positive(raw.footingDepthIn, base.footingDepthIn),
      footingWidthIn: Number.isFinite(Number(raw.footingWidthIn)) && Number(raw.footingWidthIn) > 0
        ? Number(raw.footingWidthIn) : null,
      wallType: typeof raw.wallType === 'string' && raw.wallType ? raw.wallType : null,
      // Anything but the one other kind normalises back to 'wall', so a
      // hand-edited file or an older save cannot strand a drawing on a
      // foundation no page knows how to draw.
      foundationKind: raw.foundationKind === 'gradebeam' ? 'gradebeam' : 'wall',
      // THE GROUND AT THE BASEMENT SLAB (jb, 11 Dec 2026): a house up on
      // piers over its parking, or any basement standing wholly out of the
      // ground. Off, grade is the usual 1'-2" under the top of concrete.
      ...(raw.groundAtSlab === true ? { groundAtSlab: true } : {}),
      // THE TOP PLATE OF AN ICF WALL UNDER THE ROOF, DOUBLED (jb, 27 Dec
      // 2026): inside wallHeightFt, as the single one is. Absent is single.
      ...(Number(raw.topPlates) === 2 ? { topPlates: 2 } : {}),
      // The engineer's own callout for this floor's joists, or null for the
      // one build-house works out (Movie, 19 Oct).
      joistCallout: typeof raw.joistCallout === 'string' && raw.joistCallout.trim()
        ? raw.joistCallout.trim().slice(0, 80) : null,
    };
  };

  // The floor thickness a level adds on top of the walls below it. Named
  // rather than inlined because a stair's rise is wall height PLUS this, and
  // reading `(joistDepthIn + sheathingIn) / 12` at the call site invites
  // someone to forget the sheathing.
  //
  // A BALLOON / LEDGER FLOOR ADDS ONLY ITS SHEATHING, because the joists are
  // not on top of the wall to be added -- they hang inside it, off a ledger,
  // with their tops level with the top of the plate. What covers the plate is
  // the sheathing and nothing else, which is Movie's own description of the
  // North Point detail. So the deck lands a whole joist depth lower than a
  // platform floor on the same wall -- about a foot on a TJI -- and that drop
  // is the entire point of the option.
  //
  // EVERY READER GETS IT FOR FREE, which is why this stayed one function: a
  // stair's rise, an elevation's floor line, a section's deck and a roof's
  // plate all ask here, and none of them has to know which framing it is.
  const levelFloorFt = assembly => (isBalloonFramed(assembly)
    ? assembly.sheathingIn
    : assembly.joistDepthIn + assembly.sheathingIn) / 12;

  // Bind the normaliser to a drawing's stored table. Every board that draws a
  // level asks this question -- MODEL.dc.html, LAYOUT.html and the harnesses
  // each held their own one-liner for it, which is how the role-less callers in
  // #325 happened: the TABLE had one home, the LOOKUP had four.
  const levelAssemblyFor = (levelAssemblies, levelId) =>
    normaliseLevelAssembly(levelAssemblies?.[levelId], levelRole(levelId));

  // ── THE WALLS THAT WERE ON THE DEFAULT FOLLOW IT ────────────────────────
  //
  // Movie, 19 Sep: "if the floor or ceiling is the same height as the
  // DEFAULT, if they change the PROJECT DEFAULT, also change those heights to
  // match", and, accepting what that leaves behind in the same breath: "(the
  // user may need to manually change the 'previously adjusted' height".
  //
  // WHAT WAS BROKEN. A wall's top is COPIED IN when it is drawn, from its
  // storey's wallHeightFt, and never looked at again -- on both pages. So
  // changing the storey's height moved nothing already on the sheet, and a
  // drafter who raised MAIN FL to 9' had to redraw every wall on it.
  //
  // NO NEW KEY, AND NOTHING TO MIGRATE, because Movie's rule IS the
  // comparison: a wall whose top equals the height in force is ON that
  // height, and one that differs is the drafter's. That reading costs
  // nothing and cannot go stale; a stored "I am on the default" flag would
  // be a second fact about the same wall, free to disagree with the first.
  //
  // IT TAKES BOTH TABLES, BEFORE AND AFTER, and that is the whole reason this
  // is a function rather than a rule written at the box that edits a height.
  // Only the moment of the write knows the OLD number -- which is what says
  // which walls were following it. One tick later, the wall at 8'-1 1/2" on a
  // storey now set to 9' is indistinguishable from one a drafter typed.
  //
  // THE TOP, NOT THE BASE. wallHeightFt governs where a wall STOPS; where it
  // starts is the level's own elevation, which is a different number changed
  // by a different control. A base that followed this would move walls for a
  // reason nobody asked for.
  //
  // Returns null when nothing moved, so a caller can leave the walls key
  // alone entirely rather than writing an identical array back.
  // ── A SIDING BAND THAT REACHED THE TOP STAYS AT THE TOP ────────────────
  //
  // jb, 30 Nov 2026 (TIMBER): siding typed as a band 10'-3" up from the sill
  // while MAIN FL was 8'-1 1/8"; MAIN FL went to 9'-1 1/8" and the band
  // stopped 2 3/8" under the floor above, a strip of the base stucco showing.
  // jb: "can we make so when a guy changes it it will automatically correct
  // that problem?" -- and chose: when a height changes, a band that ended
  // within 6" under the OLD top, or anywhere above it, is saved TO TOP, so it
  // follows the wall from then on. A band that stops lower -- a stone
  // wainscot, a belly band -- is the drafter's and stays. Nothing typed in
  // EXT. FINISH is touched; only a height change does this.
  //
  // THE SAME 6" THE ELEVATIONS CARRY A BAND BY (cut-view CARRY_EPS_FT), so
  // the file now says what the drawings already drew.
  //
  // MEASURED FROM THE SILL, as a band is: the sill sits under the floor
  // package (and under the sill plate on the lowest storey), so the old top
  // is that drop plus the wall's old height. A band anchored to the plate or
  // the head moves with the top already and is left alone.
  //
  // A WALL WHOSE GABLE HAS ITS OWN FINISH keeps its gable: TO TOP would run
  // the siding up the triangle, so there the band's top moves by the change
  // instead.
  const BAND_TOP_CARRY_FT = 0.5;
  const NOT_A_STOREY = new Set(['0', '1', '6', '7', '8']);
  const lowestStoreyId = walls => {
    const ids = (walls || [])
      .filter(wall => wall && (wall.view || 'plan') === 'plan' && !NOT_A_STOREY.has(String(wall.levelId)))
      .map(wall => Number(wall.levelId)).filter(Number.isFinite);
    return ids.length ? Math.min(...ids) : null;
  };
  const sillDropFt = (levelAssemblies, levelId, lowestId) =>
    levelFloorFt(levelAssemblyFor(levelAssemblies, levelId))
      + (Number(levelId) === Number(lowestId) ? SILL_PLATE_IN / 12 : 0);
  // The wall with its bands carried to the new top, or the same wall.
  const bandsFollowingTop = (wall, wasTopFt, nowTopFt, dropFt) => {
    const bands = Array.isArray(wall?.finishBands) ? wall.finishBands : [];
    const was = Number(wasTopFt), now = Number(nowTopFt), drop = Number(dropFt) || 0;
    if (!bands.length || !Number.isFinite(was) || !Number.isFinite(now) || Math.abs(was - now) < 1e-9) return wall;
    const plate = drop + was;
    const ownGable = typeof wall.gableFinish === 'string' && !!wall.gableFinish;
    let changed = false;
    const next = bands.map(band => {
      if (!band || band.toTop || (band.anchor && band.anchor !== 'sill')) return band;
      const lo = Number(band.lowFt) || 0, hi = Number(band.highFt);
      if (!Number.isFinite(hi) || !(lo < plate - BAND_TOP_CARRY_FT)) return band;
      if (hi < plate - BAND_TOP_CARRY_FT) return band;
      changed = true;
      return ownGable ? { ...band, highFt: hi + (now - was) } : { ...band, toTop: true };
    });
    return changed ? { ...wall, finishBands: next } : wall;
  };

  // ── A FOUNDATION WALL STANDS AT THE POUR, NOT AT THE BEARING LINE ──────
  //
  // jb, 12 Dec 2026, on S2: "on the project page the 8'0\" foundation is
  // correct but on the section the wall is 8'1.5\" (seems like it has 2 sill
  // plates should only have 1 sill plate". The FOUNDATION row's wallHeightFt
  // is the bearing line, pour + plate (FOUNDATION_WALL_TOP_FT above), but a
  // foundation WALL's topHeight is the concrete only -- the builder writes it
  // at the pour and the section lays the plate on top of it. Copying the
  // bearing line onto the walls (the BONE's reload, a FDN HEIGHT change)
  // poured the plate in concrete and then added the plate again.
  //
  // So this is the one conversion: a storey's height as a wall top on that
  // storey. Every storey but the foundation reads it straight.
  const storeyWallTopFt = (levelId, wallHeightFt) => {
    const h = Number(wallHeightFt);
    if (!Number.isFinite(h)) return h;
    return levelRole(Number(levelId)) === 'foundation' ? h - SILL_PLATE_IN / 12 : h;
  };

  const wallsFollowingHeights = (walls, before, after) => {
    if (!Array.isArray(walls) || !walls.length) return null;
    const topFor = (table, levelId) =>
      normaliseLevelAssembly(table?.[levelId], levelRole(levelId)).wallHeightFt;
    // WHICH STOREYS MOVED -- and the key set is the AFTER table's, which is
    // the storeys actually being written. A first-time write is still
    // covered, because such a storey IS in `after`; it simply has no record
    // in `before` and reads the office default there, which is the height it
    // really had.
    //
    // THE UNION OF BOTH WOULD BE A DEFECT, and it was one for as long as it
    // took a mutation to survive and be read properly. A storey present in
    // `before` and absent from `after` is not a storey somebody lowered: it
    // is one the writer's table does not know about -- a level added
    // elsewhere while this tab sat open. Under the union its walls would be
    // dragged to the office default because `after` answered the default for
    // a storey nobody asked about. That is the same snapshot hazard the
    // caller's re-read exists to avoid, arriving by a side door.
    const moved = new Map();
    const ids = new Set(Object.keys(after || {}));
    ids.forEach(id => {
      const was = topFor(before, id);
      const now = topFor(after, id);
      if (Number.isFinite(was) && Number.isFinite(now) && Math.abs(was - now) > 1e-9) {
        moved.set(String(id), { was, now });
      }
    });
    if (!moved.size) return null;
    let changed = false;
    const lowest = lowestStoreyId(walls);
    const next = walls.map(wall => {
      // A GARAGE WALL IS NOT THE HOUSE'S. Movie, 6 Oct: "i increased the
      // HOUSE wall (not GARAGE WALL) the garage wall also moved to house
      // height though. they should be different heights". It stands on the
      // same storey, so the height test alone swept it along; it follows
      // the garage's own WALL HEIGHT instead (garageWallsFollowing).
      if (wall?.body === 'garage') return wall;
      const step = moved.get(String(wall?.levelId));
      if (!step) return wall;
      // AN 8'-0" WALL IS ON THE DEFAULT TOO (jb, 30 Nov 2026: "i change the
      // main floor from 8-1 1/8\" to 9- 1 1/8\" but it didn;t change the int
      // walls"). The wall tool put hand-drawn walls in at a flat 8'-0" until
      // 28 Nov, and jb ruled those "should be 8' 1.125" -- storeyWallHeightFt
      // already reads them as PROJECT. Any other height (a pony wall, a half
      // wall, a typed 10' foyer) is the drafter's and stays.
      const top = Number(wall.topHeight);
      // ON THE FOUNDATION the wall's number is the pour, the row's the
      // bearing (storeyWallTopFt). A wall a reload left AT the old bearing
      // line -- the doubled plate jb found on 12 Dec 2026 -- is on the
      // default too, and comes down to the new pour with the rest.
      const fdn = levelRole(Number(wall?.levelId)) === 'foundation';
      const was = storeyWallTopFt(wall?.levelId, step.was);
      const now = storeyWallTopFt(wall?.levelId, step.now);
      const onDefault = Math.abs(top - was) < 1e-9
        || (fdn && Math.abs(top - step.was) < 1e-9)
        || Math.abs(top - LEGACY_WALL_TOP_FT) < 1 / 192;
      // A STEPPED FOUNDATION PIECE KEEPS ITS DROP (jb, 21 Dec 2026): a top
      // stepped down 2'-0" stays 2'-0" under the new pour.
      if (!onDefault && fdn && wall.fdnStep === true && Number.isFinite(top) && top < was) {
        changed = true;
        return { ...wall, topHeight: now - (was - top) };
      }
      if (!onDefault) return wall;
      changed = true;
      return { ...bandsFollowingTop(wall, top, now, sillDropFt(before, wall.levelId, lowest)), topHeight: now };
    });
    return changed ? next : null;
  };

  // The top of the tallest wall on a level, per view. Falls back to the office
  // default when a level has no walls yet -- a level being empty is not the
  // same as its walls being at height zero, and returning 0 would sink a stair.
  const levelWallTopFt = (walls, levelId, view = 'plan') => {
    const tops = (walls || [])
      .filter(wall => wall.levelId === levelId && (wall.view || 'plan') === view)
      .map(wall => wall.topHeight);
    return tops.length ? Math.max(...tops) : DEFAULT_WALL_TOP_FT;
  };

  // ── A STOREY IS AS TALL AS THE WALLS DRAWN ON IT ───────────────────────
  //
  // jb, 28 Nov 2026: sections are drawn "from the actual house", not from
  // PROJECT, and storey heights follow the walls. Every section, elevation,
  // 3D view and stair took a storey's height from PROJECT's wallHeightFt, so
  // MAIN FL walls typed up to 9'-1 1/8" in OBJ PROP still had 2ND FL drawn
  // at 8'-1 1/8" -- while the 3D viewer stood the walls at 9'.
  //
  // THE HEIGHT MOST OF THE WALL LENGTH STANDS AT, so one tall foyer wall or a
  // short half wall does not move the floor above. Only full storey walls
  // count: plan walls standing on the floor (no raised base), at least
  // STOREY_MIN_WALL_FT tall (rails and knee walls are not a storey), not a
  // garage's (its own plate) and not one hung under a roof (`hoodOf`).
  //
  // 8'-0" COUNTS AS PROJECT (jb, 28 Nov 2026: "they should be 8' 1.125").
  // The wall tool put hand-drawn walls in at a flat 8'-0" while PROJECT said
  // 8'-1 1/8", so a great many saved houses carry 8'-0" walls that were never
  // a choice. Read as typed, every one of them would drop 1 1/8" a storey.
  //
  // No qualifying wall, or a tie with PROJECT in it, answers PROJECT -- a
  // storey with nothing drawn on it is not a storey at height zero.
  const STOREY_MIN_WALL_FT = 5;
  // `alsoProject`: more heights the caller knows mean "on PROJECT" -- a
  // split's MAIN and OVER GARAGE pass the plain 8'-1 1/8", which is what a
  // wall with no stored height reads as, and what no split row ever is.
  const storeyWallHeightFt = (walls, levelId, projectFt, alsoProject = []) => {
    const project = Number(projectFt);
    const near = (a, b) => Math.abs(a - b) < 1 / 192;   // 1/16"
    const tally = new Map();
    (walls || []).forEach(wall => {
      if (!wall || Number(wall.levelId) !== Number(levelId)) return;
      if ((wall.view || 'plan') !== 'plan' || wall.body === 'garage' || wall.hoodOf != null) return;
      if ((Number(wall.baseHeight) || 0) > 0.01) return;
      let top = Number(wall.topHeight);
      if (!Number.isFinite(top) || top < STOREY_MIN_WALL_FT) return;
      const len = Math.hypot((wall.end?.x ?? 0) - (wall.start?.x ?? 0), (wall.end?.z ?? 0) - (wall.start?.z ?? 0));
      if (!(len > 0)) return;
      if (near(top, LEGACY_WALL_TOP_FT) || near(top, project)
        || (alsoProject || []).some(h => near(top, Number(h)))) top = project;
      const key = Math.round(top * 192);
      const was = tally.get(key) || { top, len: 0 };
      was.len += len;
      tally.set(key, was);
    });
    let best = null;
    tally.forEach(entry => {
      if (!best || entry.len > best.len + 1e-6
        || (Math.abs(entry.len - best.len) <= 1e-6 && entry.top === project)) best = entry;
    });
    return best ? best.top : project;
  };

  // ── THE SPLIT'S HEIGHTS: ONE TABLE FOR EVERY PAGE ──────────────────────
  //
  // Movie, 2 Oct, on the premade BILEVEL: "use the 'PROJECT' information for
  // bilevel to determine floor heights and thicknesses". Those numbers are the
  // PROJECT page's section table -- its BILEVEL and MOD BILEVEL rows, which
  // start from project-page.js SPLIT_BASE -- and until now only PROJECT's own
  // wall section read them. Every elevation and section on every other page
  // stood its floors one on top of the next, so an ENTRY level would have
  // come out a whole storey under MAIN FL instead of half of one.
  //
  // THE DEFAULTS ARE HELD HERE AND PROJECT KEEPS ITS COPY, checked equal by
  // proto/section-table-harness.js: project-page.js freezes its table at
  // load, and its harnesses load it without this module in front of it.
  const SPLIT_TYPES = Object.freeze(['bilevel', 'modifiedBilevel']);
  const SPLIT_PLATE_STACK_IN = 1.5 * 3;
  const SPLIT_DEFAULTS = Object.freeze({
    // A 5'-0" pour with the basement made up in wood above it.
    fdnWallHeightFt: 5,
    // An 8' precut sawn in two, on three plates: 4'-2 3/4".
    woodFillHeightFt: (46.25 + SPLIT_PLATE_STACK_IN) / 12,
    // 9'-1 1/8": the 104 5/8" precut on three plates.
    mainWallHeightFt: (104.625 + SPLIT_PLATE_STACK_IN) / 12,
    upperWallHeightFt: (104.625 + SPLIT_PLATE_STACK_IN) / 12,
    // The lower 2nd floor's deck, measured from the ENTRY deck: 6'-3" over
    // MAIN (the Sharma plans' 10 risers of 7 1/2") on a 4'-5 3/8" drop.
    upperDeckAboveEntryFt: 10 + 8.375 / 12,
    upperJoistDepthIn: 11.875,
    upperExtentFt: 5.5,
  });
  const isSplitType = buildType => SPLIT_TYPES.includes(buildType);
  // The row's own number where one was typed, the default where not -- the
  // same "stored beats default" rule as every other field in this file.
  const splitValues = (buildType, row) => {
    const out = { ...SPLIT_DEFAULTS };
    Object.keys(SPLIT_DEFAULTS).forEach(key => {
      const value = Number(row?.[key]);
      if (row?.[key] != null && Number.isFinite(value) && value > 0) out[key] = value;
    });
    ['mainJoistDepthIn', 'mainSheathingIn', 'slabThicknessIn', 'footingDepthIn'].forEach(key => {
      const value = Number(row?.[key]);
      if (row?.[key] != null && Number.isFinite(value) && value > 0) out[key] = value;
    });
    out.upper = buildType === 'modifiedBilevel';
    return out;
  };

  // ── WHERE AN ATTACHED GARAGE'S WALLS TOP OUT ────────────────────────────
  //
  // Movie, 6 Oct: the attached garage's default wall is 9'-1 1/8" + 1'-0 5/8"
  // = 10'-1 3/4" -- it stands on the house SILL, one MAIN floor package
  // below the floor the house walls stand on -- "and then only change it if
  // the user changes the text input". project-page.js keeps the same figure
  // as ATTACHED_GARAGE_WALL_FT for the PROJECT card; section-table-harness
  // holds the two together.
  //
  // THE TOP IS MEASURED FROM MAIN FL, the datum the house's own wall and a
  // garage roof's plateHeightFt (cut-view.js roofBaseElev) are both read
  // from. So a garage wall's stored topHeight, its roof's plate and the
  // house wall can be compared directly: equal tops are one roof.
  const DEFAULT_ATTACHED_GARAGE_WALL_FT = (104.625 + 4.5 + 11.875 + 0.75) / 12;
  const MAIN_LEVEL_ID = 3;
  const attachedGarageWallFt = drawing => {
    const typed = drawing?.sectionTable?.rows?.attachedGarage?.mainWallHeightFt;
    return Number.isFinite(Number(typed)) && typed != null && Number(typed) > 0
      ? Number(typed) : DEFAULT_ATTACHED_GARAGE_WALL_FT;
  };
  const houseWallTopFt = drawing =>
    levelAssemblyFor(drawing?.levelAssemblies, MAIN_LEVEL_ID).wallHeightFt;
  // `dropFt` is how far the garage sill sits under the house sill --
  // cut-view.js garageSillDropFt, 0 on a grade beam.
  const garageTopAboveMainFt = (drawing, dropFt = 0) => attachedGarageWallFt(drawing)
    - levelFloorFt(levelAssemblyFor(drawing?.levelAssemblies, MAIN_LEVEL_ID)) - (Number(dropFt) || 0);

  // THE GARAGE'S WALLS FOLLOW ITS OWN NUMBER, the way the house's follow
  // theirs: a garage wall standing at the old top moves to the new one, and
  // one the drafter set by hand stays. `isDetached` keeps a detached
  // garage's walls out of it -- they answer to a different row.
  const garageWallsFollowing = (walls, wasFt, nowFt, isDetached = () => false) => {
    if (!Array.isArray(walls) || !walls.length) return null;
    if (!Number.isFinite(wasFt) || !Number.isFinite(nowFt) || Math.abs(wasFt - nowFt) < 1e-9) return null;
    let moved = false;
    const next = walls.map(wall => {
      if (wall?.body !== 'garage' || isDetached(wall)) return wall;
      if (!(Math.abs(Number(wall.topHeight) - wasFt) < 1e-6)) return wall;
      moved = true;
      return { ...wall, topHeight: nowFt };
    });
    return moved ? next : null;
  };

  // ── A DETACHED GARAGE STANDS AT ITS OWN PROJECT WALL HT ────────────────
  //
  // jb, 10 Dec 2026: "when i change the height in project the actual garage
  // height doesn't change". The DETACHED GARAGE card's WALL HT (and ROOM WALL
  // HT over it) were read by nothing in MODEL: the build stood the garage at
  // the house's MAIN FL height, and garageWallsFollowing skips a detached
  // garage so the attached garage's number cannot move it. These are its own
  // numbers, with the same defaults the PROJECT card shows (project-page.js
  // SECTION_TABLE_DEFAULTS.detachedGarage: the 104 5/8" precut, 9'-1 1/8";
  // the room over on the 92 5/8" precut, 8'-1 1/8").
  const DEFAULT_DETACHED_GARAGE_WALL_FT = (104.625 + 4.5) / 12;
  const positiveCell = value => (value != null && Number.isFinite(Number(value)) && Number(value) > 0
    ? Number(value) : null);
  const detachedGarageWallFt = drawing =>
    positiveCell(drawing?.sectionTable?.rows?.detachedGarage?.mainWallHeightFt)
      ?? DEFAULT_DETACHED_GARAGE_WALL_FT;
  const detachedRoomWallFt = drawing =>
    positiveCell(drawing?.sectionTable?.rows?.detachedGarage?.overWallHeightFt)
      ?? DEFAULT_WALL_TOP_FT;

  // AND A GARAGE ALREADY BUILT FOLLOWS THEM. Called by PROJECT.html on every
  // save with the stored file (`before`) and the one about to be written
  // (`after`). A detached garage wall moves when it stands on a default: the
  // old PROJECT number, the house's 8'-1 1/8" or the old 8'-0" it was built
  // at before this, or the garage default -- so garages built before the fix
  // catch up the next time PROJECT is saved. Any other height is the
  // drafter's and stays. The roof over it rises by what its walls rose.
  // `isDetached(wall)` is garage-roofs.js detachedWallTest. Null when nothing
  // moved.
  const detachedGarageFollowing = (before, after, isDetached = () => false) => {
    const walls = Array.isArray(after?.walls) ? after.walls : [];
    if (!walls.length) return null;
    const ground = (after?.outlines || [])
      .filter(o => o && o.garage === true && o.detached === true && (o.points || []).length >= 3)
      .map(o => Number(o.levelId));
    if (!ground.length) return null;
    const groundId = Math.min(...ground);
    const near = (a, b) => Math.abs(Number(a) - Number(b)) < 1 / 192;
    const targets = {
      ground: { was: detachedGarageWallFt(before), now: detachedGarageWallFt(after) },
      room: { was: detachedRoomWallFt(before), now: detachedRoomWallFt(after) },
    };
    const onDefault = (top, which) => [targets[which].was, DEFAULT_WALL_TOP_FT, LEGACY_WALL_TOP_FT,
      which === 'ground' ? DEFAULT_DETACHED_GARAGE_WALL_FT : null]
      .some(h => h != null && near(top, h));
    const rise = { ground: null, room: null };
    let changed = false;
    const next = walls.map(wall => {
      if (wall?.body !== 'garage' || (wall.view || 'plan') !== 'plan') return wall;
      if ((Number(wall.baseHeight) || 0) > 0.01 || !isDetached(wall)) return wall;
      const which = Number(wall.levelId) === groundId ? 'ground' : 'room';
      const top = Number(wall.topHeight);
      const now = targets[which].now;
      if (!Number.isFinite(top) || near(top, now) || !onDefault(top, which)) return wall;
      if (rise[which] == null) rise[which] = now - top;
      changed = true;
      return { ...bandsFollowingTop(wall, top, now, 0), topHeight: now };
    });
    if (!changed) return null;
    const lift = (rise.ground || 0) + (rise.room || 0);
    let roofs = null;
    if (Math.abs(lift) > 1e-9 && Array.isArray(after?.roofs) && after.autoRoof !== false) {
      let moved = false;
      const out = after.roofs.map(roof => {
        if (roofFollows(roof) !== 'detachedGarage' || !Number.isFinite(Number(roof.plateHeightFt))) return roof;
        moved = true;
        return { ...roof, plateHeightFt: Number(roof.plateHeightFt) + lift };
      });
      if (moved) roofs = out;
    }
    return { walls: next, roofs };
  };

  // ── THE ROOF NUMBERS THE PROJECT PAGE OWNS ──────────────────────────────
  //
  // Movie, 6 Oct: set OVERHANG to 5'-0" on the PROJECT page, pressed the
  // BONE, and got a 2 ft eave. MODEL cut every roof with its own ROOF-tool
  // number (2 ft, 4/12) and never read the PROJECT one. This is the one
  // answer to "what overhang and pitch does this roof get", asked by the
  // build and by the PROJECT save alike.
  //
  // THE SAME FALLBACKS THE PROJECT CARDS SHOW. The house reads the split
  // row on a BILEVEL / MOD BILEVEL (splitOr) and the drawing's own number
  // otherwise; a garage reads its own row and falls back to the drawing's
  // number, not the split row's -- cellValue's fallback is the live field.
  const ROOF_ROWS = Object.freeze(['house', 'attachedGarage', 'detachedGarage']);
  const ROOF_LEVEL_ID = 7;   // MODEL.html's ROOF_LEVEL_ID
  const cellNumber = value => (value != null && Number.isFinite(Number(value)) ? Number(value) : null);
  const positiveNumber = value => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null);
  const projectRoofFor = (drawing, row = 'house', type = drawing?.buildType) => {
    const rows = drawing?.sectionTable?.rows || {};
    const own = row === 'house' ? (isSplitType(type) ? rows[type] : null) : rows[row];
    // An eave of 0 is a real roof (jb, 15 Nov), so the overhangs read 0 as a number.
    const overhangFt = cellNumber(own?.roofOverhangFt) ?? cellNumber(drawing?.roofOverhang) ?? 2;
    const pitch = cellNumber(own?.roofPitch) ?? positiveNumber(drawing?.roofPitch) ?? 4;
    // THE SIDE EAVE FALLS BACK TO THE MAIN ONE, which is what makes this
    // change invisible to every drawing that predates it: a roof cut with one
    // number is symmetrical, and asking it for its side eave gives that same
    // number back. Only a drafter who types into SIDE OVERHANG gets two.
    const sideOverhangFt = cellNumber(own?.roofSideOverhangFt)
      ?? cellNumber(drawing?.roofSideOverhang) ?? overhangFt;
    return {
      overhangFt: Math.min(6, Math.max(0, overhangFt)),
      sideOverhangFt: Math.min(6, Math.max(0, sideOverhangFt)),
      pitch: Math.min(24, Math.max(0, pitch)),
    };
  };

  // WHICH OF THOSE ROWS A ROOF FOLLOWS. The build stamps `follows`; a roof
  // built before that is read off what it is -- only the build's roofs sit
  // on the ROOF level, a garage roof cut flush against the house is the
  // attached one, and one with an eave all round stands alone. A roof the
  // drafter cut with the ROOF tool sits on its own storey and follows
  // nothing, so a PROJECT change never moves it.
  const roofFollows = roof => {
    if (roof?.follows === 'none') return null;
    if (ROOF_ROWS.includes(roof?.follows)) return roof.follows;
    if (Number(roof?.levelId) !== ROOF_LEVEL_ID) return null;
    if (roof?.garage !== true) return 'house';
    const flush = Array.isArray(roof.edgeOverhang)
      ? roof.edgeOverhang.some(value => Number(value) === 0)
      : (roof.edges || []).includes('gable');
    return flush ? 'attachedGarage' : 'detachedGarage';
  };

  // ── AND A BUILT ROOF FOLLOWS A CHANGED NUMBER ───────────────────────────
  //
  // Movie, 6 Oct: "RESHAPE each time ... allow it to autoregenerate for when
  // i already have a house drawn". The wallsFollowingHeights rule, for roofs:
  // it takes BOTH drawings because only the moment of the write knows which
  // row moved, and a roof follows only the row that did.
  //
  // EACH EDGE MOVES BY ITS OWN DIFFERENCE. An eave or a rake goes from the
  // overhang it has to the new one; a gable cut flush against a wall (zero)
  // stays on the wall. Offsetting the cut roof by the difference lands where
  // cutting the wall loop at the new overhang would, so nothing has to
  // remember the loop the roof was cut from. `offsetVariable` is
  // geometry-2d's offsetOutlineVariable, handed in so this module keeps no
  // geometry of its own.
  //
  // Null when nothing moved, so the caller leaves the roofs key alone.
  const reshapeRoof = (roof, to, offsetVariable) => {
    const points = Array.isArray(roof?.points) ? roof.points : [];
    const count = points.length;
    if (count < 3) return roof;
    const fallback = Number.isFinite(Number(roof.overhang)) ? Number(roof.overhang) : 2;
    const was = Array.isArray(roof.edgeOverhang) && roof.edgeOverhang.length === count
      ? roof.edgeOverhang.map(value => (Number.isFinite(Number(value)) ? Number(value) : fallback))
      : points.map(() => fallback);
    // WHICH EDGES ARE THE SIDES, read off the geometry rather than off the
    // eave/gable classification. Movie's "side" is the left and right of the
    // house -- the E2 and E4 faces, the ones a side-yard setback is measured
    // to -- and that is a question about which way an edge RUNS, not about
    // whether it is raked. The two agree on a house whose ridge runs front to
    // back and are opposite on one whose ridge runs across, so reading the
    // classification would silently swap the two numbers on half the houses.
    //
    // AN EDGE THAT RUNS MORE IN z THAN IN x FACES LEFT OR RIGHT. Front is E1
    // at the largest z, so the front and back edges run across x and the side
    // edges run along z. A diagonal edge goes with whichever it is more of,
    // which is the only answer available and is right at both extremes.
    const sideEdge = index => {
      const a = points[index];
      const b = points[(index + 1) % count];
      if (!a || !b) return false;
      return Math.abs(Number(b.z) - Number(a.z)) > Math.abs(Number(b.x) - Number(a.x));
    };
    const wantFor = index => (sideEdge(index)
      ? (Number.isFinite(Number(to.sideOverhangFt)) ? Number(to.sideOverhangFt) : to.overhangFt)
      : to.overhangFt);
    // A FLUSH GABLE STAYS FLUSH. That rule predates the side eave and is not
    // weakened by it: an edge pulled to zero was pulled there on purpose, and
    // a side-eave change must not quietly put a roof back over it.
    const now = was.map((value, index) =>
      (value > 0 || (roof.edges || [])[index] !== 'gable' ? wantFor(index) : value));
    const delta = now.map((value, index) => value - was[index]);
    let moved = points;
    if (delta.some(d => Math.abs(d) > 1e-9)) {
      const out = offsetVariable(points.map(pt => ({ x: pt.x, z: pt.z })), delta);
      if (!Array.isArray(out) || out.length !== count
        || out.some(pt => !Number.isFinite(pt?.x) || !Number.isFinite(pt?.z))) return roof;
      moved = out.map((pt, index) => ({ ...points[index], x: pt.x, z: pt.z }));
    }
    // AND THE EARLY-OUT HAS TO SEE A SIDE-ONLY CHANGE. It used to compare the
    // pitch and the one overhang; a roof whose main eave and pitch were
    // untouched and whose SIDE eave had just been retyped looked unchanged
    // and was handed back with the old edge array still on it.
    const sameEdges = Array.isArray(roof.edgeOverhang)
      && roof.edgeOverhang.length === count
      && now.every((value, index) => Number(roof.edgeOverhang[index]) === value);
    if (moved === points && roof.pitch === to.pitch
      && roof.overhang === to.overhangFt && sameEdges) return roof;
    return { ...roof, points: moved, overhang: to.overhangFt, edgeOverhang: now, pitch: to.pitch };
  };
  const roofsFollowingProject = (roofs, before, after, offsetVariable) => {
    if (!Array.isArray(roofs) || !roofs.length || typeof offsetVariable !== 'function') return null;
    // HAND ROOF (jb, 13 Nov 2026): with the file's `autoRoof` switch off, the
    // PROJECT page's overhang and pitch move nothing -- every roof is the
    // drafter's as drawn, whatever its `follows` still says.
    if (before?.autoRoof === false || after?.autoRoof === false) return null;
    const wanted = {};
    ROOF_ROWS.forEach(row => {
      const was = projectRoofFor(before, row);
      const now = projectRoofFor(after, row);
      if (was.overhangFt !== now.overhangFt || was.pitch !== now.pitch) wanted[row] = now;
    });
    if (!Object.keys(wanted).length) return null;
    let reshapedAny = false;
    const following = roofs.map(roof => {
      const to = wanted[roofFollows(roof)];
      if (!to) return roof;
      const reshaped = reshapeRoof(roof, to, offsetVariable);
      if (reshaped !== roof) reshapedAny = true;
      return reshaped;
    });
    return reshapedAny ? following : null;
  };

  // THE WALL A STOREY'S SHELL IS DRAWN IN (jb, 26 Nov 2026). A floor left
  // unset on PROJECT used to read the WALL tool's last pick (activeWallType),
  // so a file drawn all in 2x6 read 2x4 the moment the tool was set to 2x4.
  // Now it reads the outside walls drawn on that storey: plan walls lying
  // along a house outline of the level (both ends and the middle on it, so a
  // partition run wall to wall is not counted), garage walls left out, the
  // longest run of an exterior type winning. Null when none stand there (no
  // outline, nothing drawn yet), and the caller falls back to the tool pick.
  const SHELL_ON_OUTLINE_FT = 0.6;
  const drawnShellWallType = (drawing, levelId, exteriorIds) => {
    const G = window.DraftGeometry2D;
    if (!G || !drawing || !Array.isArray(exteriorIds)) return null;
    const rings = (Array.isArray(drawing.outlines) ? drawing.outlines : [])
      .filter(outline => outline && !outline.garage && Number(outline.levelId) === Number(levelId)
        && Array.isArray(outline.points) && outline.points.length >= 3)
      .map(outline => G.loopSegments(outline.points.map(pt => ({ x: Number(pt.x), z: Number(pt.z) }))));
    if (!rings.length) return null;
    const near = pt => rings.some(ring => ring.some(seg => G.pointToSegment(pt, seg).d < SHELL_ON_OUTLINE_FT));
    const run = new Map();
    (Array.isArray(drawing.walls) ? drawing.walls : []).forEach(wall => {
      if (!wall || !wall.start || !wall.end || Number(wall.levelId) !== Number(levelId)) return;
      if ((wall.view || 'plan') !== 'plan' || wall.body === 'garage') return;
      if (!exteriorIds.includes(wall.wallType)) return;
      const a = { x: Number(wall.start.x), z: Number(wall.start.z) };
      const b = { x: Number(wall.end.x), z: Number(wall.end.z) };
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      if (!near(a) || !near(b) || !near(mid)) return;
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      if (Number.isFinite(length)) run.set(wall.wallType, (run.get(wall.wallType) || 0) + length);
    });
    const best = [...run.entries()].sort((x, y) => y[1] - x[1])[0];
    return best && best[1] > 0 ? best[0] : null;
  };

  window.DraftLevelAssembly = Object.freeze({
    drawnShellWallType,
    DEFAULT_ATTACHED_GARAGE_WALL_FT,
    attachedGarageWallFt,
    DEFAULT_DETACHED_GARAGE_WALL_FT,
    detachedGarageWallFt,
    detachedRoomWallFt,
    detachedGarageFollowing,
    houseWallTopFt,
    garageTopAboveMainFt,
    garageWallsFollowing,
    ROOF_ROWS,
    projectRoofFor,
    roofFollows,
    reshapeRoof,
    roofsFollowingProject,
    DEFAULT_FLOOR_THICKNESS_IN,
    defaultLevelAssembly,
    normaliseLevelAssembly,
    levelRole,
    levelLabel,
    storeyKeyOf,
    sameStorey,
    storeyHeadOf,
    STOREY_NUMBER,
    STOREY_FLOOR,
    LEVEL_ROLES,
    ROLE_BY_LEVEL_ID,
    FOUNDATION_POUR_FT,
    STOREY_MIN_WALL_FT,
    SILL_PLATE_IN, TOP_PLATE_IN, topPlatesOf,
    FOUNDATION_WALL_TOP_FT,
    ENTRY_JOIST_IN,
    OVER_GARAGE_JOIST_IN,
    levelFloorFt,
    levelAssemblyFor,
    wallsFollowingHeights,
    storeyWallTopFt,
    bandsFollowingTop,
    sillDropFt,
    lowestStoreyId,
    BAND_TOP_CARRY_FT,
    levelWallTopFt,
    storeyWallHeightFt,
    LEGACY_WALL_TOP_FT,
    DEFAULT_WALL_TOP_FT,
    DEFAULT_FLOOR_ASSEMBLY,
    JOIST_TYPES,
    FRAMING_TYPES,
    DEFAULT_FRAMING,
    isBalloonFramed,
    DEFAULT_JOIST_TYPE,
    DEFAULT_FOOTING_DEPTH_IN,
    DEFAULT_FDN_SLAB_THICKNESS_IN,
    SPLIT_TYPES,
    SPLIT_DEFAULTS,
    isSplitType,
    splitValues,
  });
})();
}
