// The PROJECT page's typical wall-section detail (boards #158/#187) — a live
// annotated cut through the first ~4 ft of the exterior wall, drawn from the
// SAME per-drawing assembly values the sidebar level cards edit. Pure: plain
// values in, canvas ink + anchor points out. The anchors are where the page
// parks each editable number beside the piece of the detail it controls —
// this diagram IS the form. Zone-row metadata (board #221) lives here too so
// the page and future consumers agree on ids and labels.
if (!window.DraftProjectPage) {
(() => {
  // Zones are areas whose floors do not sit at MAIN FL 0. The garage rows
  // feed BUILD HOUSE's garage generation in a follow-up; the bilevel rows
  // are reserved until the split-level feature lands (#73) — stored and
  // editable now so the numbers are already there when it does.
  // WHAT EACH ROW'S NUMBER MEASURES, because it is not the same thing for all
  // of them and the panel described every one as a floor. Both garages hold a
  // BEARING LINE: the attached one its sill top (the section reads it as
  // sillOffsetFt), the detached one its grade beam top, 8" above grade. A
  // garage FLOOR is 5 1/2" under the attached one -- a sill plate and the
  // slab's drop below the concrete -- so calling the stored number a floor was
  // wrong by more than a word.
  //
  // The two reserved rows get no datum rather than a guessed one. Their split
  // feature has not landed, nothing reads them, and inventing "floor" here is
  // how the garage rows got their label in the first place.
  const ZONE_ROWS = Object.freeze([
    Object.freeze({ id: 'attachedGarage', label: 'ATTACHED GARAGE', reserved: false, datum: 'sill' }),
    Object.freeze({ id: 'detachedGarage', label: 'DETACHED GARAGE', reserved: false, datum: 'beam top' }),
    Object.freeze({ id: 'bilevel', label: 'BILEVEL', reserved: true, datum: null }),
    Object.freeze({ id: 'modifiedBilevel', label: 'MODIFIED BILEVEL', reserved: true, datum: null }),
  ]);

  // ── The section table ────────────────────────────────────────────────
  // A row per BUILD TYPE, a column per measured item. HOUSE is the drawing's
  // own live assembly; the rest carry only what they differ in and show only
  // the items their type uses — a garage has no floor joists or wood fill,
  // a bungalow no second floor.
  //
  // Wall heights are DERIVED FROM THE STUD, never typed: a wall is a stud
  // plus two top plates and one bottom plate, so the height that wastes no
  // lumber is a precut length plus 4½". Type the stud, read the wall.
  //
  // TWO ON TOP, AND THE REASON MATTERS. Movie, 5 Sep: "top plate needs 2 so
  // they can overlap for strength" -- the second plate laps the joints in the
  // first, tying the walls together at the corners and over the studs. It is
  // structure, not a stack of arbitrary thickness, so 3 is not a number to
  // round off. Anybody reading 1.5 * 3 and wondering why not two now has the
  // answer without having to ask a framer.
  const PLATE_STACK_IN = 1.5 * 3;
  const STUD_LENGTHS_IN = Object.freeze([92.625, 104.625, 116.625]);
  // Which precut a build type starts on. Movie, 4 Sep: "8'1-1/8" is default
  // wall height for bungalow, for bilevel we are going with 9'-1 1/8" ceiling
  // height / walls (both are about 50% common in both)".
  //
  // Nothing to add for it: 9'-1 1/8" is simply the NEXT PRECUT, 104 5/8" plus
  // the same three plates, and MAIN FL STUD already takes it and reads the
  // wall back. What is missing is only which one a type STARTS on, and that
  // needs a build type on the drawing -- NEW-5.
  //
  // And 50/50 is not a rule in either direction, so both stay typeable: a
  // bungalow with 9' walls and a bilevel with 8' walls are both ordinary.
  // A basement fill wall doesn't get to choose its height, so it takes the
  // offcut instead: an 8' precut sawn in two, rounded off the sixteenth.
  const HALF_STUD_IN = 46.25;
  const wallHeightFtFromStud = studIn => (studIn + PLATE_STACK_IN) / 12;
  const studInFromWallHeightFt = wallHeightFt => wallHeightFt * 12 - PLATE_STACK_IN;

  const SECTION_TABLE_ROWS = Object.freeze([
    Object.freeze({ id: 'house', label: 'HOUSE', live: true }),
    Object.freeze({ id: 'bilevel', label: 'BILEVEL', live: false }),
    Object.freeze({ id: 'modifiedBilevel', label: 'MOD BILEVEL', live: false }),
    Object.freeze({ id: 'attachedGarage', label: 'ATTACHED GARAGE', live: false }),
    Object.freeze({ id: 'detachedGarage', label: 'DETACHED GARAGE', live: false }),
  ]);

  const ALL_TYPES = SECTION_TABLE_ROWS.map(row => row.id);
  const HOUSE_LIKE = ['house', 'bilevel', 'modifiedBilevel'];
  // Movie, 4 Sep: a SPLIT is not a third build type, it is the family name
  // for the two -- a BILEVEL or a MODIFIED BILEVEL. Both pour the same 5'-0"
  // wall and make the rest of the basement height up in wood above it, so
  // WOOD FILL HT belongs to both and BILEVEL's cell was hatched by mistake.
  // What a MOD BILEVEL adds to a BILEVEL is the storey over the garage, not
  // the fill wall.
  //
  // AND THE FAMILY NAME IS NO LONGER A ROW, 5 Sep, Movie's option A. SPLIT
  // was a complete section-table row: visible, in HOUSE_LIKE, with a WOOD
  // FILL cell, its own default, and storable in drawing-format.js -- so a
  // drafter could type numbers into it that persisted and that nothing could
  // ever read. A drawing is ONE building, the build type picks the live row,
  // and no build type is SPLIT, precisely because of the sentence above it.
  // The family name stays as SPLIT_BASE, which is what it always was: the
  // defaults the two real rows start from.
  const SPLIT_TYPES = Object.freeze(['bilevel', 'modifiedBilevel']);
  // THE SILL MOVED TO level-assembly.js AND IS RE-EXPORTED, not re-declared.
  // Nine call sites on PROJECT.html read `projectPage.SILL_PLATE_IN` and none
  // of them change: what changes is that there is now one place the 1 1/2" is
  // written. The foundation's wall height is pour + sill, so the module needs
  // the number to answer at all, and a second copy here would be free to
  // drift from the height derived out of it.
  //
  // READ AT CALL TIME, NOT AT LOAD -- AND THE FIRST ATTEMPT GOT THIS WRONG.
  // `const SILL_PLATE_IN = window.DraftLevelAssembly.SILL_PLATE_IN;` at module
  // scope made this the NINTH file in the repo to capture a global at load
  // (load-order-harness.js counts 8 files, 13 captures) and, being a property
  // read rather than a plain alias, it THREW at load in any window where the
  // module had not arrived. Three harnesses build exactly such a window and
  // all three died on it -- which is the harnesses doing their job, not a
  // reason to hand them a bigger window.
  //
  // A function has no such problem: all three internal uses are inside
  // function bodies that run long after both files have loaded, and the export
  // is a getter, so nothing here reaches for the module until someone asks.
  // This file goes back to depending on load ORDER not at all.
  const sillPlateIn = () => window.DraftLevelAssembly.SILL_PLATE_IN;
  const item = (id, label, unit, field, types, extra) =>
    Object.freeze({ id, label, unit, field, types: Object.freeze(types), ...extra });

  // unit: 'pitch' plain number | 'ftin' feet-and-inches | 'in' inches |
  // 'stud' inches typed, wall height read back underneath | 'derived' read-only.
  const SECTION_TABLE_ITEMS = Object.freeze([
    item('pitch', 'PITCH :12', 'pitch', 'roofPitch', ALL_TYPES),
    item('overhang', 'OVERHANG', 'ftin', 'roofOverhangFt', ALL_TYPES),
    // A CALCULATED NUMBER YOU CAN STILL TYPE OVER. Movie, 5 Sep: "we should
    // actually be able to change that -- is it possible to put in the
    // calculated number but allow them to change it". The default is the
    // fascia plus the rise across the overhang and it is right nearly always,
    // which is exactly why it must not be welded in: a raised heel is ordered
    // by the truss plant, not derived, and a derived-only cell makes that
    // drawing impossible to draw. Null here means DERIVE; a number is the
    // override.
    item('heel', 'ROOF HEEL', 'in', 'roofHeelIn', ALL_TYPES),
    item('upperStud', '2ND FL STUD', 'stud', 'upperWallHeightFt', ['house', 'modifiedBilevel']),
    item('upperJoists', '2ND FL JOISTS', 'in', 'upperJoistDepthIn', ['house', 'modifiedBilevel']),
    // THE SPLIT'S UPPER DECK, measured off the ENTRY floor. Only the modified
    // bilevel has the cell, because only it has a floor that stands somewhere
    // other than on the level below it.
    item('upperDeck', '2ND FL OVER ENTRY', 'ftin', 'upperDeckAboveEntryFt', ['modifiedBilevel']),
    item('upperExtent', 'BALCONY DEPTH', 'ftin', 'upperExtentFt', ['modifiedBilevel']),
    item('mainStud', 'MAIN FL STUD', 'stud', 'mainWallHeightFt', ALL_TYPES),
    // NO ENTRY FLOOR ROWS HERE, deliberately. They were added to this table
    // on 5 Sep and taken out the same evening once Movie settled that ENTRY
    // is a LEVEL rather than an area of the main one. Every other floor's
    // package lives in its LEVEL ASSEMBLY -- the numbers the level cards edit
    // -- so a pair of rows here would have been a second place to set one
    // fact, and the two would disagree the first time anybody used the card.
    item('mainJoists', 'MAIN FL JOISTS', 'in', 'mainJoistDepthIn', HOUSE_LIKE),
    item('mainSheathing', 'MAIN FL SHEATHING', 'in', 'mainSheathingIn', HOUSE_LIKE),
    item('fdnWall', 'FDN WALL HT', 'ftin', 'fdnWallHeightFt', ALL_TYPES),
    item('sill', 'SILL PLATE', 'derived', null, ALL_TYPES),
    item('woodFill', 'WOOD FILL HT', 'ftin', 'woodFillHeightFt', SPLIT_TYPES),
    item('slab', 'SLAB', 'in', 'slabThicknessIn', ALL_TYPES),
    item('basementClg', 'BSMT CLG HT', 'derived', null, HOUSE_LIKE),
    item('footingWidth', 'FTG WIDTH', 'in', 'footingWidthIn', ALL_TYPES),
    item('footingDepth', 'FTG DEPTH', 'in', 'footingDepthIn', ALL_TYPES),
  ]);

  // What a type is worth before anyone types anything. The SPLIT's 5'-0"
  // concrete wall with the 1½" sill on top is the office default — 5'-1½"
  // to the bearing surface, and the entry floor sits on that sill, so extra
  // basement height is made up with a 2x6 wood wall above the concrete
  // rather than a taller pour. A field absent here falls back to the
  // HOUSE's live value.
  //
  // AND THE SPLIT FRAMES A FOOT TALLER THAN THE BUNGALOW. Movie, 4 Sep:
  // "8'1-1/8" is default wall height for bungalow[;] for bilevel we are going
  // with 9-1 1/8" ceiling height / walls", and 5 Sep: "for default make the
  // main floor 9-1 1/8", 2nd fl over garage 9-1 1/8"". Without these the
  // split rows fell back to the HOUSE's live wall -- the bungalow's 8'-1 1/8"
  // -- and read as though somebody had chosen it. The absent default that
  // reads as a decision, the same shape as the garage's basement wall below.
  //
  // Written as THE PRECUT ONE STEP UP, not as 9.09375. It is a stock stud
  // (104 5/8" plus three plates), and naming it that way means the wall stays
  // a real order if the plate stack ever changes, instead of quietly becoming
  // a height nobody can buy.
  const SPLIT_WALL_FT = wallHeightFtFromStud(STUD_LENGTHS_IN[1]);
  const SPLIT_BASE = Object.freeze({
    fdnWallHeightFt: 5,
    woodFillHeightFt: (HALF_STUD_IN + PLATE_STACK_IN) / 12,
    mainWallHeightFt: SPLIT_WALL_FT,
    // The storey over the garage that makes a MOD BILEVEL a MOD BILEVEL. The
    // BILEVEL row has no cell for it, so this sits unused there rather than
    // wrongly -- one shared default, as the harness requires.
    upperWallHeightFt: SPLIT_WALL_FT,
    // AND IT IS NOT A SECOND STOREY. Movie, 16 Sep: "these have lower 2nd
    // floor than typical 2 storey", "it should be lower and roof lower", "the
    // 2nd floor balcony is about 9 ft above the entry floor (i will varify
    // later)". Stacking it on MAIN FL -- which is what this row did until now
    // -- put its deck 13'-7" over the entry and took the roof up with it.
    //
    // PROVISIONAL BY HIS OWN WORDS, which is the argument for it being a typed
    // cell rather than a constant: he corrects it in the card, not in a file.
    // MOVED TO 10'-8 3/8", Movie, 2 Oct, choosing the Sharma plans' height
    // (459 Sharma Cres, S1): "2ND FLOOR STAIR FLIGHT 10 RISERS 75" TOTAL RISE"
    // over MAIN FL -- 6'-3" -- and MAIN sits 4'-5 3/8" over the ENTRY deck on
    // these defaults. The cell still measures from the ENTRY deck.
    upperDeckAboveEntryFt: 10 + 8.375 / 12,
    // The balcony is joisted like a house floor, not like the deck over the
    // garage: "the balcony floor can be 11 7/8\"tji but over the garage default
    // 19.25\" (plus 3/4\"". One level, two depths -- so the garage's package
    // stays level-assembly.js's overGarage role and never this cell.
    upperJoistDepthIn: 11.875,
    // HOW FAR THE BALCONY REACHES IN from the front wall -- the landing's
    // half of the entry, past which the main area is open and its ceiling
    // drops. Movie, 16 Sep: "only the garage and the half of the entry area
    // which is the balcony over the landing". A starting number: it is a
    // plan dimension, so a section can only be told it.
    upperExtentFt: 5.5,
  });
  // A GARAGE DOES NOT HAVE A BASEMENT WALL, and until now the table said it
  // did. Neither garage row carried a default, so both fell back to the
  // HOUSE's live value and the ATTACHED GARAGE read 8'-1 1/8" of foundation
  // -- a basement wall under a garage, shown grey as though it had been
  // inherited on purpose. Not blank, not an error: a plausible number from
  // the wrong parent, which is the kind that survives because nobody squints
  // at an inherited cell. The same shape as the bilevel's hatched wood fill.
  //
  // Movie, 4 Sep: "the garage section should have a grade beam with 32" conc
  // and 1.5" sill plate grade beam (33.5")", and "32" conc for garage grade
  // beam is DEFAULT - changeable". So it goes here, where a default is a
  // starting number the drafter types over, rather than into the drawing as
  // a constant no one can reach.
  //
  // 32" only. The 1 1/2" sill is NOT added in: SILL_PLATE_IN is what the
  // table's own TO SILL note adds to every row, so writing 33.5 here would
  // count the sill twice and read 2'-11" to bearing instead of 2'-9 1/2".
  const GARAGE_GRADE_BEAM_IN = 32;
  // A FROST WALL GOES DOWN TO FROST, AND THAT IS THIS BUILDING'S NUMBER.
  // Movie, 28 Sep: "the frost wall should be 5ft deep default with a 20" wide
  // by 8" DP footing". It read the HOUSE's number until now -- a detached
  // garage has no house to measure from, which is the whole reason it has its
  // own builder, and a default typed on another building is exactly the kind
  // of borrowing band 3 exists to stop.
  //
  // A DEFAULT, like the beam above it: the cell is typeable and the drafter
  // types over it the day the soils report says otherwise.
  const GARAGE_FROST_WALL_IN = 60;
  // AND THE WALL STANDS ON A FOOTING, the house's own convention: the pour is
  // the WALL and the footing is extra under it, the way buildWallSection
  // hangs its strip footing off fdnBot rather than inside it. So a 5'-0"
  // frost wall reaches 5'-8" of concrete to the bottom of the pad.
  const GARAGE_FROST_FOOTING_WIDTH_IN = 20;
  const GARAGE_FROST_FOOTING_DEPTH_IN = 8;
  // AND THE HOUSE CAN HAVE ONE NOW. Movie, 17 Sep: "the grade beam is 8"",
  // and the height "make min. 32"". Same member as the garage's, so the same
  // minimum -- but stated separately rather than shared, because the garage's
  // 32 is a DEFAULT the drafter types over ("32" conc for garage grade beam
  // is DEFAULT - changeable") and this one is a FLOOR the page refuses to go
  // under. One number, two different meanings, and collapsing them would make
  // whichever comment survived a lie about the other.
  const HOUSE_GRADE_BEAM_MIN_IN = 32;
  // 8" of concrete, the beam's own width -- not the foundation wall's, which
  // is whatever wall type the drafter picked. Choosing a grade beam replaces
  // that wall, so it replaces its thickness too.
  const GRADE_BEAM_THICKNESS_IN = 8;
  // A THICKENED EDGE IS 1'-0" DEEP, and this is a second copy of cut-view.js's
  // GARAGE_EDGE_DEPTH_IN. Declared here rather than beside the slab slope with
  // the other duplicate because SECTION_TABLE_DEFAULTS reads it, and a const
  // declared after its reader is a ReferenceError at load, not a lint nit.
  //
  // NOT SOLVED BY LOADING cut-view.js, which the slab-slope note proposes as the
  // tidy-up. Measured 5 Sep: cut-view reads window.DraftWallTypes,
  // window.DraftGeometry and window.DraftFormatters at module scope, and
  // PROJECT.html loads only the last of the three. "Load cut-view" is really
  // three more scripts on a page that never paints a cut view, to import two
  // numbers.
  //
  // SO THE COPY STAYS AND THE DRIFT IS WHAT GETS KILLED. The 32" near-collision
  // was not caused by there being two copies of a number; it was caused by
  // nobody noticing when they stopped agreeing. section-table-harness.js reads
  // cut-view.js and fails if a shared number here disagrees with it, which is
  // the property the tidy-up was wanted for. Revisit the script tags when
  // PROJECT.html needs cut-view for something it actually paints.
  const GARAGE_EDGE_DEPTH_IN = 12;
  // Which foundations each garage may be, in the order the drafter should see
  // them. Detached: all three. Attached: NOT thickened edge -- Movie, 4 Sep,
  // "it will move / the house foundation is solid and will cause cracking".
  // A floating slab fastened to something that does not float cracks at the
  // joint. drawing-format.js refuses to store it for an attached garage, so
  // this list is the drafter's view of a rule, not the rule itself.
  const GARAGE_FOUNDATIONS = Object.freeze({
    attachedGarage: Object.freeze(['gradebeam', 'frostwall']),
    detachedGarage: Object.freeze(['thickened', 'gradebeam', 'frostwall']),
  });
  const GARAGE_FOUNDATION_LABEL = Object.freeze({
    gradebeam: 'GRADE BEAM', frostwall: 'FROST WALL', thickened: 'THICKENED EDGE',
  });
  // WHAT THE HEAD OF AN OPENING COSTS, top of wall downward: two top plates,
  // the lintel, and the rough-opening plate under it. On the deep case that is
  // 3" + 11 7/8" + 1 1/2" = 1'-4 3/8", and Movie rounds it up an eighth and
  // uses it for EVERY opening rather than branching on span. 5 Sep: "we should
  // make the deep 1'-4 1/2" lintel default... will cause less problems", and
  // "let's go with least chance of people getting into a bind".
  //
  // A shallow opening really does take a 2-ply 2x10 in the field -- 9 1/4" plus
  // the same 4 1/2" is 1'-1 3/4" -- and reserving the deep stack anyway costs
  // 2 3/4" of cripples. That is not waste: it lands EVERY head in the building
  // at one elevation, which is what a drafter wants anyway, instead of a house
  // where the patio door head sits below the windows beside it.
  //
  // MIND THE 4 1/2". It is two TOP plates (3") plus the rough-opening plate
  // (1 1/2"), and it is NOT PLATE_STACK_IN, which is also 4 1/2" and is two top
  // plates plus a BOTTOM plate. Different members, same sum, sixty lines apart.
  // Anyone who reuses one for the other gets the right answer today and a wrong
  // one the moment either changes. See RD-DOCUMENTS/SPEC-lintels.md.
  const OPENING_HEAD_DROP_IN = 16.5;
  // THE DOOR THE DROP IS SIZED FOR, named at last. The comment below already
  // reasons from "a 7'-0" overhead door needs OPENING_HEAD_DROP_IN above its
  // head, so the wall has to reach 8'-4 1/2"" -- the number was doing work in
  // the prose and nowhere in the code. design-notices.js owns no constants it
  // does not define and takes this as an input, so it has to come from the
  // file that owns the drop derived from it.
  const GARAGE_DOOR_HEIGHT_IN = 7 * 12;

  // A GARAGE WALL IS TALLER THAN THE HOUSE'S, and until now it WAS the house's.
  // Nothing set mainWallHeightFt for the attached garage, so it fell through to
  // HOUSE and the schedule read 8'-1 1/8". Movie, 5 Sep: "good thing the garage
  // is usually taller walls than the house."
  //
  // It is not a missing default, it is a WRONG one, and the arithmetic says so
  // rather than taste: a 7'-0" overhead door needs OPENING_HEAD_DROP_IN above
  // its head, so the wall has to reach 8'-4 1/2". The house precut is 8'-1 1/8".
  // The default garage could not be built as drawn.
  //
  // The next rung up the precut ladder is the answer -- 9'-1 1/8" leaves
  // 8 5/8" of cripples over a 7'-0" door -- and three unrelated things now
  // point at the same wall: this, the storey over the garage needing its deck
  // at 10'-5 5/8", and "lots of bungalows have extra space there".
  //
  // FOURTH GARAGE ROW TO INHERIT A HOUSE NUMBER, after the 3" slab, the
  // basement wall under a garage, and the 11 7/8" joists that should be 20".
  // They keep arriving because the fallback is silent: no default means HOUSE,
  // and HOUSE is always plausible.
  const GARAGE_WALL_FT = wallHeightFtFromStud(STUD_LENGTHS_IN[1]);
  // ── AN ATTACHED GARAGE IS ONE MAIN FLOOR PACKAGE TALLER ────────────────
  //
  // Movie, 6 Oct: "for GARAGE height can we make it 9-1 1/8" + 1-0 5/8" so
  // that the default height will match ... the house wall if it is at
  // 9-1 1/8"". The attached garage stands on the HOUSE SILL (cut-view.js
  // garageBearing, sill to sill), while the house wall starts one floor
  // package higher, on its MAIN floor -- 11 7/8" TJI + 3/4" sheathing. So
  // the garage wall that tops out level with a 9'-1 1/8" house is that much
  // taller: 10'-1 3/4". His ruling: "leave it at 10'-1 3/4" as default and
  // then only change it if the user changes the text input". A DETACHED
  // garage has no house to meet and keeps GARAGE_WALL_FT. level-assembly.js
  // carries the same figure for MODEL (DEFAULT_ATTACHED_GARAGE_WALL_FT).
  const ATTACHED_GARAGE_WALL_FT = GARAGE_WALL_FT + (11.875 + 0.75) / 12;

  const SECTION_TABLE_DEFAULTS = Object.freeze({
    bilevel: SPLIT_BASE,
    modifiedBilevel: SPLIT_BASE,
    // A GARAGE SLAB IS 4", not the house's 3". The row had no default at all,
    // so it inherited HOUSE and the schedule read 3" -- the same shape as the
    // basement wall a garage was inheriting before this default existed.
    // cut-view.js has said GARAGE_SLAB_THICKNESS_IN = 4 all along.
    attachedGarage: Object.freeze({
      fdnWallHeightFt: GARAGE_GRADE_BEAM_IN / 12,
      slabThicknessIn: 4,
      mainWallHeightFt: ATTACHED_GARAGE_WALL_FT,
    }),
    // AND THE DETACHED ROW HAD THE SAME HOLE. The comment above describes the
    // attached garage's defect and #293 fixed that row alone; its neighbour was
    // left inheriting HOUSE, so DETACHED GARAGE has been reading a 3" slab, the
    // house's 9'-1 1/8" precut wall and the house's basement wall ever since.
    // Fixing the row you are looking at is not fixing the bug.
    //
    // THE DEFAULT IS A THICKENED EDGE, not a grade beam. Movie, 5 Sep: "the
    // detached garage will have default thickened edge slab". GARAGE_FOUNDATIONS
    // already said so -- 'thickened' is first in the detached list and the
    // comment there calls it "the order the drafter should see them" -- so the
    // fact was in the file and only the order carried it. The other two stay
    // options: "the detached garage should also have a grade beam or frost wall
    // foundation as options".
    //
    // FDN WALL HT IS THE EDGE DEPTH on this row, and that is the label doing its
    // job rather than a label stretched over something else: ON A MONOLITHIC
    // SLAB THE THICKENED EDGE IS THE FOUNDATION. Movie, 5 Sep. There is no
    // separate wall to be the height of because the edge is the thing carrying
    // the building. 1'-0" is the same 12" cut-view.js draws the taper against
    // (GARAGE_EDGE_DEPTH_IN) -- see that constant for why this file keeps its
    // own copy and how the two are held together.
    detachedGarage: Object.freeze({
      fdnWallHeightFt: GARAGE_EDGE_DEPTH_IN / 12,
      slabThicknessIn: 4,
      mainWallHeightFt: GARAGE_WALL_FT,
    }),
  });

  // The heel is the fascia plus the rise the roof gains across the overhang
  // — the same rule the detail draws it with.
  // DELEGATED, NOT COPIED. The sum moved to drawing-format.js, which owns the
  // fascia it starts from -- MODEL.html's ROOF panel needs the same answer and
  // cannot carry this file to get it. Every call site here is unchanged, and
  // the export below still hands callers a roofHeelIn; only the owner moved.
  const roofHeelIn = (fasciaIn, overhangFt, pitch) =>
    window.DraftDrawingFormat.roofHeelIn(fasciaIn, overhangFt, pitch);

  // 1'-2" above grade -- the same height out of the ground as an attached
  // beam and as the house. The derive rule the ZONE HEIGHTS panel applies
  // until overridden.
  //
  // THE NAME IS OLDER THAN THE NUMBER. This was GARAGE_BEAM_ABOVE_GRADE_IN
  // until 5 Sep and the rename was right at the time, because attached and
  // detached genuinely differed: cut-view.js said "an attached beam tops out
  // 1'-0" above it, a detached grade beam 8"". A reader after the ATTACHED
  // rule found a plausibly-named constant here holding the detached one, four
  // inches wrong, and grep agreed with them. Not a duplicate -- a
  // near-collision, which is worse, because a duplicate that drifts looks
  // wrong and this looked right.
  //
  // AND THEN THE DIFFERENCE STOPPED EXISTING. abc7609, the next day --
  // "Every garage foundation tops out 1'-2" above grade, like the house" --
  // made all three 14, and cut-view.js carries the move ("1'-2" TOO, and no
  // longer 8""). This comment went on arguing for the distinction anyway,
  // fourteen lines above a paragraph in this same block that states the
  // 1'-2" rule outright, until 6 Sep. Nothing tests a comment, so a rationale
  // outlives the fact it was written about and reads as current.
  //
  // THE THREE NAMES STAY APART though the numbers agree, so any one can move
  // without dragging the others: this, cut-view.js's
  // GARAGE_BEAM_ABOVE_GRADE_FT, and its GRADE_BELOW_FOUNDATION_TOP_FT.
  const DETACHED_BEAM_ABOVE_GRADE_IN = 14;
  // THE THICKENED EDGE CANNOT TAKE THE 1'-2", and it is the concrete's own
  // depth that stops it. Every other foundation here tops out 1'-2" above
  // grade. A thickened edge is GARAGE_EDGE_DEPTH_IN -- 1'-0" -- of concrete
  // TOTAL, so a top 1'-2" up would stand the whole edge above ground with 2"
  // of air under it.
  //
  // AND YET THE FLOOR DOES NOT MOVE, which is the point of 10" rather than a
  // smaller number. A grade beam tops out at grade + 1'-2" and its slab sits
  // GARAGE_SLAB_BELOW_CONCRETE_IN under that, so its floor is grade + 10". A
  // thickened edge IS its own top of concrete -- there is nothing above the
  // slab -- so 10" here puts the two floors at the SAME height. Switching a
  // detached garage between grade beam and thickened edge moves the
  // foundation and leaves the door, the apron and the driveway where they
  // were. Movie, 5 Sep: "a little higher sure better for drainage" -- and the
  // drainage is the reason he gave, the matching floor is what it buys.
  //
  // The cost is 2" of edge in the ground instead of 4". Acceptable on a
  // floating slab bearing on gravel; a garage that needs frost protection
  // takes the frost wall option, which is what that option is for.
  const DETACHED_SLAB_ABOVE_GRADE_IN = 10;
  // How far the garage sill sits below the house's. Movie, 4 Sep: "2 ft below
  // the house sill (house sill drops 2 ft to meet garage sill)". Measured
  // sill to sill, not floor to floor, so it holds when the floor package
  // changes.
  const GARAGE_SILL_BELOW_HOUSE_FT = 2;
  // THE HEEL'S BAND. Movie, 5 Sep: "the min heel is 3.5" in reality but lets
  // make ours 5.5" min", then "the max how about 30" max", then "actually the
  // max should be more". So the floor is an OFFICE rule, not a physical one --
  // the trusses will do 3 1/2" and the office will not draw it -- which is the
  // reason to name it rather than bury a 5.5 in a comparison: the day somebody
  // wants the real minimum they need to find it, and see that it was a choice.
  //
  // AND IT IS BUILDABLE AT ANY PITCH, WHICH IS NOT OBVIOUS. A 3 1/2" chord is
  // 3 1/2" measured SQUARE ACROSS ITSELF, so the vertical it makes grows with
  // the pitch: 3.69" at 4:12, 4.95" at 12:12, 6.90" at 24:12. Read that way
  // the physical floor would overtake this one around 14 1/2:12, and above
  // that a 5 1/2" heel would drive the chord through the top plate. It does
  // not, because the chord does not arrive uncut -- Movie, 5 Sep: "cut the
  // bottom off flat so the fascia will be 5.5"". The tail is cut to make that
  // face, so 5 1/2" is reachable on any roof and this floor is rightly a
  // constant rather than a function of pitch. The fascia matching it is the
  // same cut and not a coincidence; it is still not the rule, and a deeper
  // fascia does not move this number.
  //
  // THE CEILING IS A TYPO CATCH, NOT A DESIGN LIMIT. Movie, 5 Sep: "actually
  // the max should be more ... in case of large overhangs ... lets make it
  // 20ft max haha". The laugh is the point. THE HEEL IS NOT A FREE NUMBER --
  // it is what the roof has climbed by the time it reaches the wall, so a big
  // overhang on a steep pitch DERIVES a heel far past anything anyone would
  // type. The drawing allows 6' of overhang at 24:12, which calculates to
  // 12'-5 1/2" all on its own. A 4'-0" ceiling would have refused numbers the
  // app itself had just worked out -- the bound arguing with the arithmetic
  // behind it, which is the worst kind. 20' clears every derivable heel with
  // room to spare and still stops a fat-fingered 3000.
  //
  // THE TYPICAL HEEL IS THE CALCULATED ONE. Movie, 5 Sep, correcting exactly
  // this comment: "the typical is the calculated one where the fascia bottom
  // is equal to the top of the top plate". So the usual drawing does not type
  // a heel at all -- it takes fascia + rise, 13 1/2" at the office default,
  // and the box reads TYPICAL. Movie, 5 Sep: "there is a calculation to find
  // the heel ... to find the TYPICAL HEEL" -- the arithmetic is not a mode
  // the cell is in, it is how the typical heel is arrived at. Raising it at
  // all is the exception.
  //
  // THREE NUMBERS ON A SCALE OF HOW UNUSUAL, AND ONLY THE LAST ONE REFUSES
  // ANYTHING. 13 1/2" is what the arithmetic gives and what nearly every
  // drawing uses. 30" is already EXTREME -- Movie, 5 Sep: "30" not typical it
  // is extreme but less extreme than 20ft" -- the outer edge of what somebody
  // would really build, reached by choice and not often. 20' is past absurd,
  // and that is its whole job: a ceiling only earns its place by never
  // arguing with a real drawing, so it is set where no real drawing reaches.
  //
  // The confusion runs one way, which is why all three are written down: a
  // number describing what people actually do gets mistaken for a limit, the
  // ceiling is trimmed back to it, and the unusual drawing becomes impossible
  // to draw. Neither 13 1/2" nor 30" bounds anything here, and neither should.
  const ROOF_HEEL_MIN_IN = 5.5;
  const ROOF_HEEL_MAX_IN = 20 * 12;
  const roofHeelInBand = inches => Number.isFinite(inches)
    && inches >= ROOF_HEEL_MIN_IN && inches <= ROOF_HEEL_MAX_IN;

  // Movie, 4 Sep: "the grade line will always be min. 8" below the level of
  // top of concrete (where it meets sill plate)". Not a default -- a floor.
  // Grade higher than this puts soil against the sill plate and the framing
  // above it, which is a wood-to-earth detail nobody draws on purpose. The
  // office default sits at 1'-0", comfortably under it; this is the line the
  // drafter cannot type past.
  const GRADE_MIN_BELOW_CONCRETE_IN = 8;
  // WHERE IT IS ACTUALLY DRAWN, which is not the same as the minimum. Movie,
  // 4 Sep: "let's move our grade line down further than 8". If the house is
  // higher out of the ground it is easier to regrade afterwards if there is
  // space. If it's too low it can cause additional problems, so better
  // higher. Let's move it to 1'-2" grade to top of concrete so they have 6"
  // to slope around the perimeter."
  //
  // So the two numbers do different jobs and both are needed: 8" is the line
  // a drafter cannot type past, 1'-2" is where the drawing puts it, and the
  // 6" between them is the room the site crew has to fall away from the
  // building. Collapsing them to one number would either forbid a legal 8"
  // or draw a building with no slope to give.
  const GRADE_BELOW_CONCRETE_IN = 14;
  // The truss top chord, drawn as a member rather than as a line. Movie,
  // 4 Sep: draw the roof "with 2 x 3.5" separated lines to show the roof
  // chords". Measured off his own drawing to be sure: its two roof lines sit
  // 3.3pt apart vertically at slope -0.333, which is 3.13pt perpendicular =
  // 3.42" at that sheet's scale. A 2x4 chord.
  const ROOF_CHORD_IN = 3.5;
  // A 12" PILE, CENTRED ON THE WALL IT CARRIES. Movie, 18 Sep: "the piles
  // should show 12" dia. and the center of the pile should be center of the
  // wall so about 2" should exten on each side of the 8" conc wall".
  //
  // Two numbers, and the second is the interesting one: 12" and an 8" beam
  // give 2" of shaft standing proud on each face, so the shaft is drawn from
  // the wall's own face rather than from its centre -- which is what makes it
  // land right when the beam is not 8" and when the drawing is measured from
  // an outside face, as the whole of this section is.
  //
  // It replaces a PILE_HALF_WIDTH_IN of 5. That name dated from the break
  // line that used to pass through a shaft so only its near half drew (Movie,
  // 16 Sep: "only half a pile will show due to the cut line"); nothing is cut
  // through a pile any more, and a half-width that is no longer half of
  // anything is a name that has to be read twice.
  const PILE_DIAMETER_IN = 12;
  // How far the shaft stands outside the face it is measured from. Derived,
  // so a wider beam or a different pile keeps the shaft centred instead of
  // drifting off it.
  const pileProudFt = wallIn => (PILE_DIAMETER_IN - wallIn) / 24;
  // A PILE IS NOT POURED AGAINST A FOOTING. Movie, 18 Sep: "that pile beside
  // the foundation wouldn't be there it needs min 4'6 from footing." So a
  // corner that falls inside this of a spread footing gets no pile at all --
  // the beam spans past it and bears on the next one along.
  const PILE_CLEAR_OF_FOOTING_FT = 4.5;
  // How much shaft the section shows before cutting it off. Movie, 18 Sep:
  // "extend the piles about 2 ft down before cutting them off". A real pile
  // goes as deep as the soils report says, which is not a number this page
  // has, so this is how much of it the drawing draws -- a convention, which
  // is why it carries no dimension.
  const HOUSE_PILE_SHOWN_FT = 2;
  // WHERE THE SPACING RULE WENT. A const here said 8 ft on centre and the
  // section stepped piles out along the beam from it. Movie, 17 Sep, settled
  // both halves of that: the rule is richer than one number -- a pile at every
  // corner, then under 8 ft between where it can, 10 ft at the outside, and
  // never closer than 4 ft -- and it is the FOUNDATION PLAN's to apply, not
  // this section's ("on the corners only", "will show 2"). A section that
  // invents intermediate piles is drawing a layout it cannot see.
  //
  // So the number is gone rather than left unused: the spacing belongs with
  // the plan that places them, and a spare 8 here would be a second opinion
  // for that code to drift against.
  // The garage's own framing, a 2x6 wall on the sill. Its end wall shows now
  // that the section runs the garage's whole depth.
  const GARAGE_STUD_FT = 5.5 / 12;
  // The garage slab, from Movie, 4 Sep: "draw the 4" sloping slab in there,
  // 5" down from the top and then slope down to the cut line at 1/8" per ft",
  // then exactly: "4" down from top of CONCRETE, 5.5" down from top of GRADE
  // BEAM". Both readings are the same line -- the sill plate is 1 1/2" thick
  // -- and he gave both because "top of grade beam" is the phrase that has
  // been catching us all day.
  //
  // Measured from the CONCRETE here, because that is the face the slab is
  // actually poured against; the sill plate is above it and has nothing to do
  // with where a slab sits.
  const GARAGE_SLAB_BELOW_CONCRETE_IN = 4;
  // DUPLICATED, and saying so. IT NOW HAS THE HOME THIS COMMENT ASKED FOR:
  // cut-view.js STANDARDS carries GARAGE_SLAB_SLOPE_IN_PER_FT beside the same
  // slab's thickness, and MODEL.dc.html and MODEL.html both read it from
  // there. PROJECT.html still does not load cut-view, so this is the one
  // remaining copy rather than one of three -- and the load order is now the
  // only thing holding it, which is a smaller and more specific debt than
  // "the constant has nowhere to live".
  const GARAGE_SLAB_SLOPE_IN_PER_FT = 1 / 8;
  // HOW DEEP A GARAGE IS, and until 5 Sep nothing in the repo said. Movie:
  // "24ft deep garage typical". GARAGE_OVERHEAD_DOOR_FT is the door's WIDTH,
  // which is what made the absence easy to miss -- there was a garage
  // dimension in scope and it was the wrong one.
  //
  // THE SLOPE HAD NOTHING TO MULTIPLY. GARAGE_SLAB_SLOPE_IN_PER_FT has been
  // right above this line the whole time and no drawing could turn it into a
  // fall, because a rate needs a run. So a sloped slab was drawn at whatever
  // station its author happened to be thinking of, and nothing said which.
  const GARAGE_DEPTH_FT = 24;
  // How much of that depth the section CARD draws. The card is a schematic,
  // not a scaled plan: Movie's 16 Sep markup draws the garage a few feet
  // wide with its far end wall, one pile and the eave all showing -- the
  // parts, not the acreage. The real 24 ft still owns the slab fall above.
  const GARAGE_DRAWN_DEPTH_FT = 6;
  // 24 ft at 1/8"/ft = 3". The fall is COMPOSED, never written as 3", so it
  // follows if either number moves.
  const garageSlabFallIn = (depthFt = GARAGE_DEPTH_FT) => depthFt * GARAGE_SLAB_SLOPE_IN_PER_FT;
  // The edge depth this file also carries is declared up with the grade beam,
  // because SECTION_TABLE_DEFAULTS reads it -- see GARAGE_EDGE_DEPTH_IN there
  // for why the copy stays and what holds it to cut-view.js.

  // FOR BAND 2 ONLY, not built. Movie, 4 Sep: "put the EXT WALL HEIGHT on
  // each floor under 2ND FL WALL HEIGHT, MAIN FL WALL HEIGHT, and above
  // FOUNDATION WALL -- not on this version but on the BILEVEL versions."
  //
  // So the bilevel and modified bilevel sections carry an extra row per
  // level that the bungalow and 2 storey do not. Which fits what a bilevel
  // is: its floors are half a storey apart, so the height of the EXTERIOR
  // wall at a level is not the same as the floor-to-ceiling height the level
  // card already carries, and the two would be one number on any other type.
  //
  // Recorded here rather than added now because the row is per BUILD TYPE
  // and no drawing stores one yet -- NEW-5. Adding it to every section would
  // put a row on the bungalow that Movie explicitly said should not have it.

  // HOW THE FRAMING IS HELD DOWN TO THE FOUNDATION. Movie, 4 Sep. Two ways,
  // and they bear at the SAME height on purpose, so switching between them
  // moves nothing above the foundation:
  //
  //   'sill'   -- a 1 1/2" sill plate on top of the concrete, held by
  //               embedded anchor bolts every 4 ft. The bolts are the detail;
  //               the plate is just what they hold.
  //   'ladder' -- a PT SPF 2x6 "ladder": two 2x6 ON EDGE at the wall faces
  //               with 2x6 separators every 2 ft, 8" outside to outside, set
  //               into the top of the form and the concrete poured around it.
  //               Standing 1 1/2" proud, so 4" of its 5 1/2" is embedded.
  //
  // The 1 1/2" proud is a choice, not a constraint -- it could stand higher.
  // Movie keeps it at the sill plate's thickness so the two are
  // interchangeable and nothing downstream has to know which was used.
  // Movie, 4 Sep, on where this is heading: "in the future I will probably
  // split this into a simplified version for each -- bungalow with or without
  // garage, and bilevel and modified bilevel separate -- but this will be
  // excellent to start with, and maybe keep using and not change that much,
  // we will see." So one section that draws every case is the deliberate
  // starting point, not an accident of not having split it yet. If it does
  // split, the split is by BUILD TYPE, which is NEW-5 again.
  const FOUNDATION_ATTACHMENTS = Object.freeze(['sill', 'ladder']);
  // Short enough for a dropdown and for a label on the drawing. The full
  // material -- a PT SPF 2x6 ladder -- is in the comment above and in the
  // commit that added it; a picker does not need to carry the spec.
  const ATTACHMENT_LABEL = Object.freeze({
    sill: 'SILL PLATE', ladder: 'PT LADDER',
  });
  const LADDER_MEMBER_IN = 1.5;   // a 2x on edge, its thickness
  // AND ITS WIDTH, STANDING VERTICAL: a 2x4 or a 2x6. Movie, 4 Oct: "we
  // should actually give the user the option to make the PT LADDER 5.5\" or
  // 3.5\"" and "make 3.5\" the DEFAULT". Stored as the drawing's
  // `foundationLadderIn` and on a split's or detached garage's own row.
  const LADDER_DEPTHS_IN = Object.freeze([3.5, 5.5]);
  const DEFAULT_LADDER_DEPTH_IN = 3.5;
  const ladderDepthIn = value => (LADDER_DEPTHS_IN.includes(Number(value))
    ? Number(value) : DEFAULT_LADDER_DEPTH_IN);
  const LADDER_WIDTH_IN = 8;      // outside to outside, the wall's own 8"
  const CUT_DEPTH_FT = 4; // "the first 4 ft of the exterior wall cut inward"
  // The garage panel used to be the JUNCTION only -- a 4'-6" slice measured
  // off Movie's 4 Sep PDF. On 16 Sep he redrew the card with the garage
  // WHOLE ("the garage side also added too"), so the slice constant retired
  // and buildGarageSection runs the full GARAGE_DEPTH_FT instead.
  // spec-master.js already says it: "4" POLYSTYRENE VOID FORM UNDER, BETWEEN
  // PILES". The beam is cast on it and it crushes, so frost heave lifts the
  // soil and not the garage.
  const VOID_FORM_IN = 4;
  // Hatch pitch, in SCREEN pixels: fine enough to read as fill at the pile's
  // 5" width, coarse enough not to flood the 4" void form band.
  const HATCH_PITCH_PX = 5;

  // Section geometry in world feet: x = 0 at the exterior wall face,
  // positive inward; y = elevation with the MAIN FL floor surface at 0.
  // Returns line/rect parts plus one anchor per annotated value.
  // Draws whichever hold-down was chosen, in the 1 1/2" band above the
  // concrete. Shared by the house and the garage so the two can never drift
  // into drawing the same detail differently.
  const attachment = (rect, line, kind, x, concTop, wallFt, proudIn = sillPlateIn(), ladderIn = null) => {
    const proudFt = proudIn / 12;
    if (kind !== 'ladder') { rect(x, concTop, wallFt, proudFt, 1.5); return; }
    // Two members on edge at the wall faces, most of them below the pour.
    const memberFt = LADDER_MEMBER_IN / 12, deepFt = ladderDepthIn(ladderIn) / 12;
    const topFt = concTop + proudFt;
    [x, x + wallFt - memberFt].forEach(mx =>
      rect(mx, topFt - deepFt, memberFt, deepFt, 1.5));
    // The separator behind the cut, and the wood the pour stops against.
    line(x + memberFt, concTop, x + wallFt - memberFt, concTop, 0.75);
    line(x, topFt, x + wallFt, topFt, 1.5);
  };

  // ─── THE TRUSS AT THE EAVE ────────────────────────────────────────────────
  // ONE DRAWING IN THREE SECTIONS RATHER THAN THREE THAT AGREE. The heel joint
  // below is a SETTLED RULING (Movie, 17 Sep 2026: "BEAUTIFUL you finally got
  // it !! lock that in !!"), and it was settled in buildWallSection alone --
  // the detached garage drew two lines for a top chord and no side or bottom
  // chord at all, which Movie caught on 28 Sep: "the roof truss doesn't show
  // properly... check how the BUNGALOW roof truss is drawn showing all the
  // 3.5" top/side/bottom roof chords".
  //
  // So the members moved HERE and every section calls it. A second copy of a
  // settled joint is a joint that is settled until somebody edits one of them.
  //
  // WHAT IT DRAWS, top to bottom:
  //   fascia board and soffit, when the eave is in this view
  //   the TOP chord, two faces, the offset PERPENDICULAR to the slope -- a
  //     chord is 3 1/2" thick measured across itself, not vertically, so the
  //     vertical drop between the lines grows with the pitch. At 4:12 that is
  //     3.55" of vertical for 3 1/2" of chord; a flat 3 1/2" would draw a
  //     chord that gets thinner as the roof gets steeper.
  //   the SIDE chord at the wall exterior, outside face on the wall face and
  //     inside face 3 1/2" in, connecting the bottom chord to the top chord.
  //     The top chord's underside stays OPEN across those 3 1/2" so the side
  //     chord runs straight into it -- no line across the joint.
  //   the BOTTOM chord, whose UNDERSIDE is the ceiling plane, because that is
  //     the face the finish attaches to -- so the member sits above the
  //     ceiling, not straddling it.
  // Chords only: the truss's internal webs are the truss designer's part and
  // are deliberately never drawn.
  //
  // `ceiling: false` is for a section that draws its own bottom chord because
  // the ceiling STEPS -- on a split the balcony's is a storey higher than the
  // main area's. The rest of the truss is unchanged there; only the ceiling
  // breaks, because the roof does not.
  const roofTruss = ({ roofBase, cut, roof, eaves = true, ceiling = true }) => {
    const parts = [];
    const anchors = {};
    const line = (x1, y1, x2, y2, weight = 1.5) => parts.push({ kind: 'line', x1, y1, x2, y2, weight });
    const rect = (x, y, w, h, weight = 1.5) => parts.push({ kind: 'rect', x, y, w, h, weight });
    const fasciaFt = roof.fasciaIn / 12;
    // A RAISED HEEL LIFTS THE ROOF; IT DOES NOT FATTEN THE FASCIA. By default
    // the fascia's bottom is level with the top of the top plate (Movie,
    // 5 Sep) and the heel comes out at fascia + rise. Type a bigger heel and
    // the whole roof -- chords, fascia, soffit -- rises by the difference,
    // which is what a raised-heel truss actually does: the soffit line goes
    // up and the extra room over the plate is what the insulation goes in.
    // A RIGID LIFT. Movie, 5 Sep: "when heel is raised or lowered the fascia
    // will raise or lower and peak at the same up down rate" -- one
    // translation applied to the whole roof, so nothing about its shape
    // changes. The ceiling does not come with it: it is set by the wall
    // height, so the attic gains exactly the lift.
    // The fascia stays a 2x6, because it is a board.
    const heelLiftFt = roof.heelIn == null ? 0
      : (roof.heelIn - roofHeelIn(roof.fasciaIn, roof.overhangFt, roof.pitch)) / 12;
    const eaveY = roofBase + heelLiftFt;
    // WHAT THE LIFT COSTS, DRAWN. Movie, 5 Sep: "the fascia will lift up and
    // down they will need extra or less sheathing on the wall". The exterior
    // face stops at the top plate, so a raised heel opened a gap between the
    // plate and the soffit with nothing in it -- the section showed the roof
    // higher and said nothing about the wall that now has to reach it. Same
    // weight as the face below it, because it is the same face.
    if (heelLiftFt > 0) line(0, roofBase, 0, eaveY, 2);
    const riseAt = x => heelLiftFt + fasciaFt + (roof.overhangFt + x) * (roof.pitch / 12);
    // NOTHING TO SEE OUTSIDE. Movie, 16 Sep: "we probably won't see any eaves
    // on this one" -- the split is cut at the wall the garage shares, so the
    // overhang is not in this view. The roof keeps its slope and height; the
    // section simply starts at the wall face.
    const roofStartX = eaves ? -roof.overhangFt : 0;
    if (eaves) {
      rect(-roof.overhangFt - 0.1, eaveY, 0.1, fasciaFt, 1.5);  // fascia board
      line(-roof.overhangFt, eaveY, 0, eaveY, 1);               // soffit
      anchors.overhang = { x: -roof.overhangFt / 2, y: eaveY - 0.55 };
      anchors.fascia = { x: -roof.overhangFt - 0.55, y: eaveY + fasciaFt / 2 };
    }
    const chordFt = ROOF_CHORD_IN / 12;
    const chordDropFt = chordFt * Math.hypot(1, roof.pitch / 12);
    const heelWebX = ROOF_CHORD_IN / 12;
    line(roofStartX, roofBase + riseAt(roofStartX), cut, roofBase + riseAt(cut), 2);
    line(roofStartX, roofBase + riseAt(roofStartX) - chordDropFt,
      0, roofBase + riseAt(0) - chordDropFt, 1);
    line(heelWebX, roofBase + riseAt(heelWebX) - chordDropFt,
      cut, roofBase + riseAt(cut) - chordDropFt, 1);
    line(0, roofBase, 0, roofBase + riseAt(0) - chordDropFt, 1);
    line(heelWebX, roofBase + ROOF_CHORD_IN / 12,
      heelWebX, roofBase + riseAt(heelWebX) - chordDropFt, 1);
    anchors.pitch = { x: cut * 0.45, y: roofBase + riseAt(cut * 0.45) + 0.55 };
    // Movie, 4 Sep: the heel reads UNDER the overhang and OVER the 2nd floor
    // wall. Since a label now keeps only its height, the heel sitting at its
    // own mid-height put it above the fascia and overhang -- above the things
    // it is measured from. Dropped below the plate, it falls into the order
    // the eye works down: pitch, fascia, overhang, heel, then the wall.
    // Labels keep only their height, so their order down the page IS the
    // reading order -- and it has to match the schedule beside it. Movie
    // wants PITCH / HEEL / FASCIA / OVERHANG, so the heel sits between the
    // pitch above it and the fascia below.
    anchors.heel = { x: 0.45, y: eaveY + fasciaFt / 2 + 0.8 };
    if (ceiling) {
      line(0, roofBase, cut, roofBase, 1);
      line(heelWebX, roofBase + chordFt, cut, roofBase + chordFt, 1);
    }
    return { parts, anchors, riseAt, chordFt, chordDropFt, heelWebX, eaveY, fasciaFt, heelLiftFt };
  };

  const buildWallSection = values => {
    // bottom-up: [{id, name, wallHeightFt, joistDepthIn, sheathingIn}]
    //
    // THE FAR EDGE ONLY CARRIES THE LEVELS THAT REACH IT. Movie, 7 Oct, on
    // the modified bilevel: "the left side ceiling was too high (at 2nd floor
    // height) should be brought down to main fl height". The 2ND FL stops
    // short (`extentFt`): it stands over the entry and the garage, and past
    // the balcony the main area is open to its own ceiling. Stacked on the
    // far wall anyway, it took that wall a storey too high and the eave with
    // it. Left off here, the wall stops at MAIN FL's ceiling and the roof
    // lands there by itself, since the plate line is the tallest level drawn.
    // Only levels ABOVE the datum are dropped, so datumIndex still counts the
    // same floors.
    const datumAt = values.datumIndex ?? 0;
    const floors = values.farEdge === true
      ? values.floors.filter((level, i) => i <= datumAt || level.extentFt == null)
      : values.floors;
    const fdn = values.foundation; // {wallHeightFt, thicknessIn, slabIn, footingWidthIn, footingDepthIn}
    const roof = values.roof;      // {pitch, overhangFt, fasciaIn}
    const wallIn = values.wallThicknessIn;
    const wallFt = wallIn / 12;
    // HOW FAR IN THE CUT REACHES, per section rather than per page. Movie,
    // 16 Sep: "move the cut line over on the house to 10ft rather than 4" --
    // asked of the bilevel, whose stair needs floor to show, not of the
    // bungalow, where 4 ft is the wall detail he specified. So the number is
    // the drawing's, defaulting to the bungalow's.
    const cut = values.cutDepthFt ?? CUT_DEPTH_FT;
    const fdnFt = fdn.thicknessIn / 12;
    const parts = [];
    const anchors = {};
    const line = (x1, y1, x2, y2, weight = 1.5) => parts.push({ kind: 'line', x1, y1, x2, y2, weight });
    const rect = (x, y, w, h, weight = 1.5) => parts.push({ kind: 'rect', x, y, w, h, weight });

    // Climb the floor stack. Each level's band is ITS OWN floor assembly
    // (the same numbers the level card's FL JST box edits), the wall above
    // it that level's wall height.
    // WHICH FLOOR IS THE DATUM. Movie has been firm that 0.0 / 100.0 is the
    // top of MAIN FL sheathing on every drawing, and until now that could be
    // assumed to be floors[0] because nothing framed below the main floor.
    // A bilevel does: its ENTRY floor is a storey in the stack, below main.
    // So the stack still climbs bottom-up, but the datum is named rather than
    // assumed -- floors[datumIndex] is what sits at 0, and everything below
    // it comes out negative, which is where a bilevel's entry floor belongs.
    const datumIndex = values.datumIndex ?? 0;
    // Each level below climbs its own wall and the NEXT level's floor
    // package -- the same step the loop below takes -- so the datum floor
    // lands on 0. Summing a level's OWN package put a bilevel's MAIN FL a
    // package-difference off 0 and floated the ENTRY deck 2 1/2" above the
    // house sill it bears on (Movie, 4 Oct: "looks like house sill plate is
    // lower").
    // A FLOOR HUNG ON LEDGERS SITS ITS SHEATHING ONLY ABOVE THE PLATE (Movie,
    // 18 Oct, on the ON-GRADE section: "the Floor Joists for the ON-GRADE
    // version should be attached on the SIDE of the foundation wall (inside
    // edge) NOT on TOP" -- "the top of joists should be level with the top of
    // the sill plate so that the 3/4\" sheathing can cover the sill plate and
    // the top of joists flush"). So the foundation's plate lands one
    // sheathing below 0, not a whole floor package.
    const hungFloor = level => level?.framing === 'balloon';
    // AND EVERY FLOOR ABOVE IT CAN HANG THE SAME WAY (Movie, 19 Oct: "ICF
    // walls running every storey" -- "we will add this to the floors that
    // have ICF on main or 2nd floor as an option. i guess it could be an
    // option for wood or regular 8\" cocrete too as a connection"). A floor
    // on BALLOON / LEDGER over a storey of wall hangs off that wall's inside
    // face, its joist tops flush with the wall's top, so the wall runs
    // straight on through it with no plate and no rim and the climb to the
    // next deck is the sheathing alone -- what levelFloorFt says too. Only
    // from the datum up: a bilevel's ENTRY below it is a landing on its own
    // footing, not a floor hung on a storey of wall.
    const hungAt = (level, index) => hungFloor(level) && index >= datumIndex;
    const climbFt = (level, index) => (hungAt(level, index) ? level.sheathingIn
      : level.joistDepthIn + level.sheathingIn) / 12;
    // A WOOD WALL CARRIES ITS HUNG FLOOR ON A LEDGER BOARD, a 2x bolted to
    // its inside face (Movie, 19 Oct: "with a small ledger drawn on wood
    // walls -- sounds good give it a try"). Concrete and ICF take the
    // hangers on the wall itself, so the joists start right at its face.
    const LEDGER_FT = 1.5 / 12;
    const woodWall = type => /^stud_|^pt_wood/.test(type || '');
    // UNLESS THE WALL CHANGES THERE. Movie, 19 Oct: "the SHEATING and SILL
    // plate only need to be added when there is a TRANSITION from
    // FOUNDATION / ICF to WOOD wall on floor above". So ICF over ICF (or
    // studs over studs) is one wall through the floor, but a wood storey on
    // a concrete or ICF one stands on a sill plate, the joists hung inside
    // flush with its top and the sheathing over both -- the ON-GRADE
    // foundation's joint, one storey up. The plate is inside the storey
    // below's height, as it is in the foundation's bearing line, so the
    // floor heights are the same either way.
    const SILL_FT = sillPlateIn() / 12;
    // AND THE SAME AT THE FOUNDATION. An ICF or concrete main floor wall on
    // the foundation is that same concrete carried on up ("ICF walls ...
    // from the footing to the underside of the roof"), so the ON-GRADE joint
    // loses its sill there: the pour runs to the underside of the sheathing,
    // the wall's faces run on through, and the sheathing starts at the inside
    // face. Under a wood wall it is the plate-and-sheathing joint it was.
    const concreteWall = type => /^icf|^concrete/.test(type || '');
    const datumThrough = hungFloor(floors[datumIndex])
      && concreteWall(floors[datumIndex].wallType);
    const transitionAt = index => {
      const level = floors[index], carrier = floors[index - 1];
      return !!(level && carrier && hungAt(level, index) && index > datumIndex
        && !woodWall(carrier.wallType) && woodWall(level.wallType));
    };
    const below = floors.slice(0, datumIndex).reduce((sum, level, i) =>
      sum + level.wallHeightFt + climbFt(floors[i + 1], i + 1), 0);
    let y = -below;
    const mainDepthFt = (hungFloor(floors[datumIndex]) ? floors[datumIndex].sheathingIn
      : floors[datumIndex].joistDepthIn + floors[datumIndex].sheathingIn) / 12;
    // WHERE EACH DECK ENDED UP, so a level can stand on one that is not the
    // level below it. A split's upper floor bears over the ENTRY and the
    // garage -- Movie, 16 Sep: "the main floor area doesn't have a 2nd floor
    // over it typically only the garage and the half of the entry area which
    // is the balcony" -- so climbing the stack one level at a time puts it a
    // full main-floor storey too high and lifts the roof with it.
    const deckY = new Map();
    // WHERE THE STAIR COMES THROUGH. Movie, 16 Sep, marking the floors in
    // red: "the red means to delete that floor area part" -- a stair rises
    // through an opening, and a deck drawn solid across the cut says the
    // flights pass through structure.
    //
    // The opening and the flights are one number, not two: the well is the
    // stair's own footprint, so moving the stair moves the hole and they
    // cannot drift apart -- which is exactly what a second, typed-in well
    // position would allow.
    const stairRunFt = Math.min(2.6, (cut - fdnFt - 0.8) / 2);
    const stairWellX0 = fdnFt + 1.9;
    const well = values.stairs ? { x0: stairWellX0, x1: stairWellX0 + stairRunFt } : null;
    // A DECK STOPS AT THE WELL. The first version kept the far side too --
    // a floor, a hole, then floor again to the break -- and Movie struck
    // those far pieces out: past the stair the cut is into open stairwell,
    // so a band drawn there is floor that is not in this view.
    const deckRuns = span => (well && well.x0 < span
      ? [[0, Math.min(well.x0, span)]]
      : [[0, span]]).filter(([a, b]) => b - a > 0.01);
    // WHICH FACE OF THE CUT A DECK IS SEEN ON. Movie, 28 Sep, marking the
    // split's floors blue and red across both halves of the drawing: "the
    // main floor should only show on the right and entry and 2nd floor above
    // garage only on the left".
    //
    // That is the split itself rather than a preference. The cut runs down
    // the stairwell: standing at it you are looking at the entry landing and
    // the balcony over the garage, and the main floor is BEYOND the stair --
    // so it belongs to the far edge that is drawn back from past the break,
    // and the two half-storeys belong to the near slice. Drawn on both, the
    // section said every level runs the full depth of the house, which is the
    // one thing a split's section exists to deny.
    //
    // A level with no `deckAt` is on both, which is every level of every
    // other type: nothing here changes a bungalow or a garage.
    const farEdge = values.farEdge === true;
    const deckShown = level => level.deckAt == null
      || (level.deckAt === 'far') === farEdge;
    // AND THE ROOF SITS ON THE TALLEST, not on the last one drawn. With the
    // stack no longer strictly climbing, `y` after the loop is whatever the
    // final level happened to be, which on a split is the balcony rather than
    // the top of the building.
    let plateTop = null;
    // Found before the climb rather than after it: the loop asks whether the
    // level it is drawing is the one that steps, so that level can leave its
    // inner end to the drop.
    const stepLevel = floors.find(level =>
      level.extentFt != null && level.extentFt < cut);
    floors.forEach((level, index) => {
      const depthFt = (level.joistDepthIn + level.sheathingIn) / 12;
      // `over` names the deck this level's own wall stands off, and
      // `deckAboveFt` is deck to deck -- the dimension a drafter reads off a
      // section, rather than a wall height that would have to be re-derived
      // every time the joist depth changed.
      if (level.over != null && deckY.has(level.over)) {
        y = deckY.get(level.over) + level.deckAboveFt;
      }
      // HOW FAR THE LEVEL REACHES IN. Every level but one runs the width of
      // the cut; a split's balcony stops where the open main area starts,
      // which is the fact the section has to show -- Movie, 16 Sep, marking
      // the drawing: "the ceiling drops from 2nd to main area".
      const span = level.extentFt ?? cut;
      // The LANDING deck a flight arrives on is the one level whose own
      // opening would swallow it: a floor at the bottom of the well has
      // nothing above it to come through. Every framed deck here is passed
      // through, so all of them are cut the same way.
      // A floor with its own wall type draws at its own width; the shared
      // wallThicknessIn is the answer for every level that never split.
      const levelWallFt = (level.wallIn ?? wallIn) / 12;
      // THE FLOOR ON THE FOUNDATION, HUNG ON ITS INSIDE FACE: the sheathing
      // runs out over the sill plate to the exterior face, and the joists
      // under it start at the concrete's inside face, their tops flush with
      // the top of the plate.
      const hung = hungAt(level, index);
      const sheathFt = level.sheathingIn / 12, joistFt = level.joistDepthIn / 12;
      // AN UPPER FLOOR HUNG ON THE STOREY BELOW. The wall's two faces carry
      // on up through the sheathing; the deck starts at the inside face of
      // the wall it hangs on, behind a ledger where that wall is wood.
      const hungUp = hung && index > datumIndex;
      const carrier = floors[index - 1];
      const carrierFt = hungUp ? (carrier.wallIn ?? wallIn) / 12 : 0;
      const ledgerFt = hungUp && woodWall(carrier.wallType) ? LEDGER_FT : 0;
      const onPlate = transitionAt(index);
      if (hungUp && deckShown(level)) {
        if (onPlate) rect(0, y - sheathFt - SILL_FT, carrierFt, SILL_FT, 1); // sill on the concrete
        deckRuns(span).forEach(([x0, x1]) => {
          const sx = onPlate ? x0 : Math.max(x0, carrierFt);
          if (x1 - sx <= 0.01) return;
          rect(sx, y - sheathFt, x1 - sx, sheathFt, 1);          // sheathing off the inside face
          line(sx, y, x1, y, 1.5);                               // sheathing top
          if (ledgerFt) rect(carrierFt, y - sheathFt - joistFt, ledgerFt, joistFt, 1); // the ledger
          const jx = Math.max(x0, carrierFt) + ledgerFt;
          if (x1 - jx > 0.01) rect(jx, y - sheathFt - joistFt, x1 - jx, joistFt, 1); // joists hung on it
          if (x1 < span) line(x1, y, x1, y - sheathFt - joistFt, 1.5);
        });
        anchors[`floor-${level.id}`] = { x: span * 0.62, y: y - sheathFt - joistFt / 2 };
        anchors[`sheathing-${level.id}`] = { x: span * 0.4, y: y - sheathFt / 2 };
      } else if (hung && deckShown(level)) {
        // The wall's own inside face when it runs through, as it is thicker
        // than the pour under it more often than not (11 1/4" ICF on 8").
        const faceFt = datumThrough ? Math.max(fdnFt, levelWallFt) : 0;
        deckRuns(span).forEach(([x0, x1]) => {
          const sx = Math.max(x0, faceFt);
          if (x1 - sx > 0.01) rect(sx, y - sheathFt, x1 - sx, sheathFt, 1); // sheathing over the plate
          line(sx, y, x1, y, 1.5);                               // sheathing top
          const jx = Math.max(x0, fdnFt, faceFt);
          if (x1 - jx > 0.01) rect(jx, y - sheathFt - joistFt, x1 - jx, joistFt, 1); // joists off the wall
          if (x1 < span) line(x1, y, x1, y - sheathFt - joistFt, 1.5);
        });
        anchors[`floor-${level.id}`] = { x: span * 0.62, y: y - sheathFt - joistFt / 2 };
        anchors[`sheathing-${level.id}`] = { x: span * 0.4, y: y - sheathFt / 2 };
      } else if (deckShown(level)) {
        deckRuns(span).forEach(([x0, x1]) => {
          rect(x0, y - depthFt, x1 - x0, depthFt, 1);            // floor band
          line(x0, y, x1, y, 1.5);                               // sheathing top
          // The trimmed end at the well -- the header the joists hang off,
          // and the edge that says the opening is deliberate rather than a
          // floor that ran out of drawing.
          if (x1 < span) line(x1, y, x1, y - depthFt, 1.5);
        });
      } else if (!hungUp) {
        // THE WALL DOES NOT STOP WHERE THE FLOOR IS NOT SHOWN. The band's own
        // edges were carrying the exterior and interior faces across the
        // depth of the floor package, so hiding the band opened a hole in a
        // wall that is cut through whatever is or is not framing behind it.
        line(0, y - depthFt, 0, y, 2);                           // exterior face
        line(levelWallFt, y - depthFt, levelWallFt, y, 1.5);     // interior face
      }
      if (!hung) {
        anchors[`floor-${level.id}`] = { x: span * 0.62, y: y - depthFt / 2 };
        anchors[`sheathing-${level.id}`] = { x: span * 0.4, y: y - (level.sheathingIn / 12) / 2 };
      }
      // Through a hung floor the wall is one wall: its faces start at the
      // top of the storey below rather than at the deck.
      const faceFromY = (hungUp && !onPlate) || (hung && index === datumIndex && datumThrough)
        ? y - sheathFt : y;
      // and stop under the plate where a wood storey stands on this one.
      const faceToY = y + level.wallHeightFt - (transitionAt(index + 1) ? SILL_FT : 0);
      line(0, faceFromY, 0, faceToY, 2);                  // exterior face
      line(levelWallFt, faceFromY, levelWallFt, faceToY, 1.5); // interior face
      // THE TOP PLATE THE TRUSSES SIT ON, one or two, across an ICF wall
      // under the roof (jb, 27 Dec 2026). Inside the wall's height.
      if (index === floors.length - 1 && /^icf/.test(level.wallType || '')) {
        const LAP = window.DraftLevelAssembly;
        const plateFt = LAP.TOP_PLATE_IN / 12;
        for (let n = 1; n <= LAP.topPlatesOf(level); n += 1) {
          rect(0, y + level.wallHeightFt - n * plateFt, levelWallFt, plateFt, 1);
        }
      }
      // A MADE WALL TYPE (CREATE WALL TYPE, jb 16 Nov 2026): a line between
      // each of its slices, outside (x = 0) to inside.
      if (Array.isArray(level.slices)) {
        let at = 0;
        level.slices.slice(0, -1).forEach(slice => {
          at += slice.in / 12;
          if (at > 0 && at < levelWallFt) line(at, faceFromY, at, faceToY, 0.75);
        });
      }
      // The inner end of a level that stops short: the framing the balcony
      // ends against, and the wall the ceiling drops down.
      //
      // ONLY WHERE THERE IS SOMETHING TO END AGAINST. Movie, 28 Sep, striking
      // this line out in red below the ceiling drop: the balcony's edge looks
      // out over the open main area, so a wall drawn from its deck up to the
      // lower ceiling is framing that is not there. What IS there is the drop
      // itself, from one ceiling to the other, and the stepped block below
      // draws that -- so the level that steps hands its inner end over to it
      // rather than drawing a full-height wall the drop then doubles.
      if (span < cut && level !== stepLevel) {
        line(span, y, span, y + level.wallHeightFt, 1.5);
      }
      anchors[`wallHeight-${level.id}`] = { x: levelWallFt + 0.9, y: y + level.wallHeightFt / 2 };
      if (index === 0) anchors.wallType = { x: -0.35, y: y + level.wallHeightFt * 0.24 };
      deckY.set(level.id, y);
      const topY = y + level.wallHeightFt;
      plateTop = plateTop == null ? topY : Math.max(plateTop, topY);
      y = topY + ((floors[index + 1]) ? climbFt(floors[index + 1], index + 1) : 0);
    });
    const plateY = plateTop;

    // THE ROOF, AND THE TRUSS AT ITS EAVE. Both are roofTruss's, which is
    // where the heel joint's settled ruling now lives so the detached
    // garage's section draws the same members rather than its own two lines.
    // THE CEILING STEPS HERE AND ONLY HERE, so the bottom chord is asked for
    // separately below: on a split the balcony's ceiling is a storey higher
    // than the main area's and the wall between them is the drop.
    const lowerPlate = stepLevel == null ? null
      : Math.max(...floors.filter(level => level !== stepLevel)
        .map(level => deckY.get(level.id) + level.wallHeightFt));
    const stepped = Boolean(stepLevel && lowerPlate != null && lowerPlate < plateY);
    // A level can stop short without the ceiling dropping -- nothing on the
    // page does today, but if one did there would be no drop to hand its
    // inner end to, so it draws its own after all.
    if (stepLevel && !stepped) {
      const stepY = deckY.get(stepLevel.id);
      line(stepLevel.extentFt, stepY,
        stepLevel.extentFt, stepY + stepLevel.wallHeightFt, 1.5);
    }
    const truss = roofTruss({
      roofBase: plateY, cut, roof, eaves: values.eaves !== false, ceiling: !stepped,
    });
    parts.push(...truss.parts);
    Object.assign(anchors, truss.anchors);
    const { riseAt, chordFt, chordDropFt, heelWebX, eaveY, fasciaFt } = truss;

    // The ceiling, and the truss over it. Movie, 4 Sep: first "you can add a
    // roof area, just some separation line that says attic space maybe", then
    // "the roof cavity with 3.5" top and bottom chords". Without the ceiling
    // line the roof read as sitting straight on the wall with no room
    // between; without the bottom chord the ceiling read as a line rather
    // than as the member the drywall hangs off.
    //
    // The chord's UNDERSIDE is the ceiling plane -- that is the face the
    // finish attaches to -- so the member sits above it, not straddling it.
    //
    // AND IT STEPS where a level stops short. On a split the balcony's
    // ceiling is a storey higher than the main area's, and the wall between
    // them is the drop -- Movie marked it "ceiling drop" on the section and
    // asked for it dimensioned. Both ceilings carry their bottom chord; the
    // attic runs over the pair, which is why only the ceiling breaks and the
    // roof stays one plane.
    if (stepped) {
      const ext = stepLevel.extentFt;
      // ONE CHORD THAT TURNS, NOT THREE THAT MEET. Movie, 28 Sep, over a
      // drawing where the drop was a single line between two chords: "they
      // should be 3.5\" chords at the drop the 3.5\" chord should turn and go
      // down th main floor ceiling and then continue horizontal at 3.5\"
      // chord (as it is already)".
      //
      // So the member is drawn as one band of ROOF_CHORD_IN following the
      // ceiling: along the balcony, down the drop, along the main area. Its
      // room face is the ceiling itself -- flat, down the drop, flat again --
      // and its back is that face offset 3 1/2" AWAY FROM THE ROOM the whole
      // way, which is what turns the corner rather than stopping at it.
      //
      // The back turns at ext + chordFt, not at ext: offsetting the vertical
      // face toward the attic and the two horizontal faces upward puts both
      // corners of the back on that line. Ending the upper chord at ext and starting the
      // lower one there -- which is what was drawn before -- left a 3 1/2"
      // square of nothing at each corner and read as three separate members
      // that happened to touch.
      const turnX = ext + chordFt;
      // The room face: the ceiling plane, the drop, and the ceiling plane
      // again. All one weight, because it is all one surface -- the drop was
      // heavier when it doubled as the balcony's inner wall, and that wall
      // went on 28 Sep.
      line(0, plateY, ext, plateY, 1);
      line(ext, lowerPlate, ext, plateY, 1);                    // the drop
      line(ext, lowerPlate, cut, lowerPlate, 1);
      // And its back, the same three runs offset by the chord AWAY FROM THE
      // ROOM. The drop's room is the balcony's, on the ext side, so its back
      // is a chord further along -- Movie, 4 Oct: "in the ceiling drop the
      // 'bottom chord' lines cross over but shouldn't". Offset toward the
      // balcony, the back ran through the room face at both corners.
      line(heelWebX, plateY + chordFt, turnX, plateY + chordFt, 1);
      line(turnX, lowerPlate + chordFt, turnX, plateY + chordFt, 1);
      line(turnX, lowerPlate + chordFt, cut, lowerPlate + chordFt, 1);
      anchors.ceilingDrop = { x: ext + 0.6, y: (lowerPlate + plateY) / 2 };
    }
    // BETWEEN THE PITCH AND THE HEEL, by construction. Movie, 4 Sep: "put
    // attic space under pitch over heel". Placed as the midpoint of the two
    // rather than at a height of its own, so it stays between them at any
    // pitch -- a fixed number would be right at 4:12 and drift out of order
    // the moment the roof got steeper, which is exactly how the label order
    // went wrong the first time.
    anchors.attic = {
      x: cut * 0.55,
      y: (anchors.pitch.y + anchors.heel.y) / 2,
    };
    // ONE CAVITY, ONE LABEL, even where the ceiling steps. Movie, 16 Sep:
    // "the ATTIC SPACE TEXT is doubled remove the doubled text THAT IS ATTIC
    // SPACE" -- the stepped ceiling makes two ROOMS below and one attic
    // above, because the roof does not break where the ceiling does. Naming
    // each side separately said there were two attics.
    //
    // It sits over the LOWER ceiling, which is the taller half of the cavity
    // and the half a reader is least sure about.
    if (stepped) {
      const lowerMidX = (stepLevel.extentFt + cut) / 2;
      anchors.attic = {
        x: lowerMidX,
        y: (lowerPlate + chordFt + plateY + riseAt(lowerMidX) - chordDropFt) / 2,
      };
    }
    // Foundation: wall top carries the main floor, footing centered under
    // it, slab pouring against the wall at the footing.
    // The house gets the band it has always been missing: the concrete stopped
    // at the bearing line and the plate was drawn nowhere, exactly as the
    // garage's was until Movie asked where it had gone.
    // THE SPLIT'S WOOD FILL WALL, and it is why this is one builder and not
    // two. A bilevel is not a different section: it is this section with a
    // SHORTER POUR and a stud wall making up the rest (Movie, 5 Sep: "a
    // couple extra pieces added on and moved a bit, shorter foundation").
    // 5'-0" of concrete plus 4'-2 3/4" of wall gets to the same bearing line
    // the bungalow reaches with 8'-1 1/8" of pour.
    //
    // Null, not zero, for a type that has no fill wall -- the same
    // null-means-derive discipline the rest of the page keeps. A 0 here would
    // draw a zero-height rect and a plate on top of nothing.
    const fillFt = fdn.woodFillHeightFt ?? null;
    const fdnTop = -mainDepthFt;
    // TYPED, DEFAULTING TO THE MODULE'S SILL. Movie, 16 Sep: "ATTACHMENT
    // HEIGHT 1.5\" default and allow them to change it". The pour is
    // fdn.wallHeightFt and this band sits on top of it, which is the split
    // the same message asked for: "the foundation should be 8' and then the
    // sill plat is 1.5\"".
    const attachFt = (fdn.attachmentIn ?? sillPlateIn()) / 12;
    // The bearing line does not move: the floor still lands one attachment
    // below MAIN FL. What changes is how far down the CONCRETE starts, since
    // the fill wall now occupies the top of that distance.
    const concTopFt = fdnTop - attachFt - (fillFt || 0);
    const fdnBot = concTopFt - fdn.wallHeightFt;
    // A GRADE BEAM REPLACES THE WALL, it does not stand beside it. Movie,
    // 17 Sep, on where the choice belonged: "it will be part of the
    // foundation dropdown because the grade beam will replace the foundation
    // wall". So this is the same band of concrete between the same two
    // elevations, at the beam's own 8" -- everything above it, the
    // attachment, the floor package, the whole house, is untouched. What
    // changes is what is UNDER it: no strip footing, piles instead, and the
    // void form between them.
    const gradeBeam = fdn.foundationKind === 'gradebeam';
    const beamFt = GRADE_BEAM_THICKNESS_IN / 12;
    const bandFt = gradeBeam ? beamFt : fdnFt;
    if (datumThrough && !fillFt) {
      // Open at the top: the pour and the wall over it are one wall.
      line(0, fdnBot, 0, fdnTop, 2);
      line(bandFt, fdnBot, bandFt, fdnTop, 2);
      line(0, fdnBot, bandFt, fdnBot, 2);
    } else {
      rect(0, fdnBot, bandFt, concTopFt - fdnBot, 2);
      attachment(rect, line, fdn.attachment, 0, concTopFt, bandFt, attachFt * 12, fdn.ladderIn);
    }
    // The fill wall stands on the attachment, its own faces at the wall's
    // thickness rather than the concrete's -- it is framing, not pour.
    if (fillFt) {
      const fillBot = concTopFt + attachFt;
      line(0, fillBot, 0, fillBot + fillFt, 2);
      line(wallFt, fillBot, wallFt, fillBot + fillFt, 1.5);
      anchors.woodFill = { x: wallFt + 0.9, y: fillBot + fillFt / 2 };
    }
    anchors.attachment = { x: fdnFt / 2, y: concTopFt + attachFt / 2 };
    // THE SAME BAND, TWICE: what it is and how thick it is. The type and the
    // height are one detail on the drawing and two rows in the schedule, so
    // the second points at the first's part rather than being a row with
    // nothing to name -- which the no-anchor rule hides outright.
    anchors.attachmentHeight = anchors.attachment;
    anchors.fdnHeight = { x: fdnFt + 0.9, y: fdnTop - fdn.wallHeightFt / 2 };
    // BELOW the sill, not above it. Labels keep only their height now, so
    // three of them -- the floor joists, the attachment, and this -- were
    // landing within a few inches of each other and reading as one string.
    // The foundation's thickness is as true half a foot down the wall as it
    // is at the top, and down there it has the space to itself.
    anchors.fdnThickness = { x: bandFt / 2, y: concTopFt - 0.55 };
    const footW = fdn.footingWidthIn / 12, footD = fdn.footingDepthIn / 12;
    // ONLY THE FROST WALL MERGES. Against a frost wall the two footings are
    // one continuous pour at one depth, so the house's stops drawing its own
    // near side where they meet: three sides. Against a GRADE BEAM there is
    // no footing next door at all -- the beam hangs off piles above -- so
    // this footing is a bare exterior end and keeps its full projection.
    // Movie, 17 Sep: "the footing in the middle is missing the 6\" piece on
    // the left side".
    const footRight = fdnFt / 2 + footW / 2;
    if (gradeBeam) {
      // NO FOOTING, FOR THE REASON THE GARAGE HAS NONE: a grade beam is hung
      // off drilled piles and cast on a crushable void form, so a spread
      // footing under it would be drawing the one thing choosing a beam means
      // you are not building.
      //
      // THE PILES ARE THE CORNERS. Movie, 17 Sep, asked for them in the
      // section -- "just do them for the section", "on the corners only" --
      // and the corner this cut passes through is the exterior one at x = 0.
      // The far corner of the house is out past the break line, so this slice
      // honestly shows one; the run between them is the plan's to lay out.
      // CENTRED ON THE BEAM, which here the cut shows in its thickness: the
      // 12" shaft stands 2" proud of each face of the 8" beam, so it starts
      // that far outside the exterior face rather than on it.
      const proudFt = pileProudFt(GRADE_BEAM_THICKNESS_IN);
      const pileX0 = -proudFt;
      const pileX1 = bandFt + proudFt;
      // TWO FEET FURTHER DOWN. Movie, 18 Sep: "on the house grade beam
      // version extend the piles about 2 ft down before cutting them off".
      //
      // The bottom is a DRAWING CONVENTION, not a dimension -- a real pile is
      // drilled to whatever the soils report gives, which is off this page --
      // and the old one borrowed the footing depth, which on a beam is a
      // number for a footing that is not there. Two feet of shaft reads as a
      // pile going somewhere; eight inches read as a stub.
      const pileBot = fdnBot - HOUSE_PILE_SHOWN_FT;
      line(pileX0, fdnBot, pileX0, pileBot, 1.5);
      line(pileX1, fdnBot, pileX1, pileBot, 1.5);
      line(pileX0, pileBot, pileX1, pileBot, 1.5);
      parts.push({ kind: 'hatch',
        x: pileX0, y: pileBot, w: pileX1 - pileX0, h: fdnBot - pileBot });
      anchors.housePile = { x: (pileX0 + pileX1) / 2, y: (fdnBot + pileBot) / 2 };
      // The void form, from the pile's inside face to the break: 4" of board
      // the beam is cast on, which crushes so heaving soil lifts nothing.
      const voidY = fdnBot - VOID_FORM_IN / 12;
      rect(pileX1, voidY, cut - pileX1, VOID_FORM_IN / 12, 1);
      parts.push({ kind: 'hatch',
        x: pileX1, y: voidY, w: cut - pileX1, h: VOID_FORM_IN / 12 });
      anchors.houseVoidForm = { x: cut * 0.55, y: fdnBot - VOID_FORM_IN / 24 };
    } else if (values.footingFlushLeft === 'merge') {
      line(0, fdnBot, footRight, fdnBot, 1.5);
      line(0, fdnBot - footD, footRight, fdnBot - footD, 1.5);
      line(footRight, fdnBot - footD, footRight, fdnBot, 1.5);
    } else {
      rect(fdnFt / 2 - footW / 2, fdnBot - footD, footW, footD, 1.5);
    }
    // NO FOOTING DRAWN, SO NO FOOTING ROWS. The page hides a schedule row
    // whose part has no anchor, which is exactly the right behaviour here:
    // offering FOOTING WIDTH and FOOTING DEPTH on a foundation that has
    // neither would be two numbers for a part the drafter just said they are
    // not pouring. (The pile still reaches the house's footing DEPTH for its
    // conventional bottom -- a drawing convention, not a dimension, which is
    // why it carries no label of its own either.)
    if (!gradeBeam) {
      anchors.footingWidth = { x: fdnFt / 2, y: fdnBot - footD - 0.5 };
      anchors.footingDepth = { x: fdnFt / 2 + footW / 2 + 0.85, y: fdnBot - footD / 2 };
    }
    const slabFt = fdn.slabIn / 12;
    // The slab pours against whatever is standing there -- the wall's face on
    // a poured foundation, the beam's on a grade beam.
    rect(bandFt, fdnBot, cut - bandFt, slabFt, 1);
    anchors.slab = { x: cut * 0.62, y: fdnBot + slabFt + 0.5 };
    // A MADE FOUNDATION TYPE'S POUR SLICES (a line between each), and its
    // LINING -- the BASEMENT slices -- standing on the slab inside the pour,
    // up to the underside of the floor (CREATE WALL TYPE, jb 16 Nov 2026).
    if (!gradeBeam && Array.isArray(fdn.slices)) {
      let at = 0;
      fdn.slices.slice(0, -1).forEach(slice => {
        at += slice.in / 12;
        if (at > 0 && at < fdnFt) line(at, fdnBot, at, concTopFt, 0.75);
      });
    }
    if (!gradeBeam && Array.isArray(fdn.lining) && fdn.lining.length) {
      const liningBot = fdnBot + slabFt;
      let at = fdnFt;
      fdn.lining.forEach((slice, k) => {
        at += slice.in / 12;
        line(at, liningBot, at, fdnTop, k === fdn.lining.length - 1 ? 1.5 : 0.75);
      });
      line(fdnFt, fdnTop, at, fdnTop, 0.75);
    }

    // THE FLIGHTS, DIAGRAMMATIC. Movie, 16 Sep: "show a stair dropping down
    // (doesn't need to be to scale just so they understand what is there and
    // how the stairs drop from the balcony to the main floor and then to the
    // entry and then from entry to basement", then "the rise should be about
    // right, but run can be very short to fit better".
    //
    // So the RISER COUNT is real -- it is what tells a reader how far apart
    // two levels are -- and the going is squeezed to whatever fits the cut.
    // That makes this a stair diagram, not a stair: no stringer, no nosing,
    // no headroom check. A page that lays out an actual stair needs a code
    // rise/run pair, and it will not live inside a wall-section builder.
    if (values.stairs) {
      // Every deck this section drew, plus the basement floor, top down: the
      // flights fall out of the levels themselves, so a split with a balcony
      // draws three and one without draws two, neither case written down.
      const landings = [...deckY.values(), fdnBot + slabFt].sort((a, b) => b - a);
      const runFt = stairRunFt;
      // Off the wall and into the cut, where Movie moved it: hard against the
      // foundation the flights ran through the fill wall's own dimensions and
      // read as part of the wall rather than as the stair. The floors above
      // open over this same band.
      const bandX = stairWellX0;
      landings.slice(0, -1).forEach((top, index) => {
        const rise = top - landings[index + 1];
        if (!(rise > 0.5)) return;
        const steps = Math.max(2, Math.round(rise / (7.5 / 12))); // ~7 1/2" risers
        // SWITCHBACK, alternating by flight -- which is both what a split's
        // stair does and the only way three flights fit a 10 ft cut.
        const rightward = index % 2 === 0;
        const x0 = rightward ? bandX : bandX + runFt;
        const step = (rightward ? runFt : -runFt) / steps;
        for (let i = 0; i < steps; i += 1) {
          const tread = top - (rise / steps) * i;
          const x1 = x0 + step * i;
          line(x1, tread, x1 + step, tread, 1);
          line(x1 + step, tread, x1 + step, tread - rise / steps, 1);
        }
      });
      anchors.stair = { x: bandX + runFt / 2, y: landings[0] - 1.2 };
    }

    // GRADE RUNS THE WHOLE WIDTH, DOTTED. Movie, 4 Sep: "for the grade line
    // just show a dotted line where the grade height is across the full width
    // of the section". It was a short solid line with soil ticks on the
    // exterior side only, which stopped at the wall face -- so with a garage
    // drawn on the other side of that face, grade appeared to stop existing
    // where the building started.
    //
    // A `grade` part carries only its elevation; the painter draws it across
    // whatever the drawing turns out to be wide, so it spans the garage and
    // the house without either builder knowing about the other.
    const gradeY = fdnTop + fdn.gradeOffsetFt;
    parts.push({ kind: 'grade', y: gradeY });
    anchors.grade = { x: -roof.overhangFt - 0.6, y: gradeY - 0.55 };

    // The cut's break edge: everything stops at 4 ft with a jog.
    const topY = plateY + riseAt(cut);
    parts.push({ kind: 'break', x: cut, y1: fdnBot - footD - 0.3, y2: topY + 0.3 });

    return {
      parts,
      anchors,
      extents: {
        minX: -roof.overhangFt - 1.3,
        maxX: cut + 1.6,
        // THE DEEPEST THING DRAWN, which on a grade beam is the pile and not
        // the footing. Measuring from the footing alone clipped two feet of
        // shaft off the bottom of the canvas.
        minY: Math.min(fdnBot - footD, gradeBeam ? fdnBot - HOUSE_PILE_SHOWN_FT : Infinity) - 1.1,
        maxY: topY + 1.1,
      },
    };
  };

  // THE OTHER EAVE, MIRRORED. Movie, 16 Sep: "we should also add the extra
  // eave part of the house because on some cuts we won't see an eave
  // otherwise", then "yes there are cut lines the house would actually be
  // wider". So the section stays a SLICE of a wider house -- break, daylight,
  // break -- and the far edge comes back as its own short run of wall with
  // the eave on, mirrored so its outside faces away. It is the same builder's
  // work flipped, not a second hand-drawn eave, so the two edges can never
  // drift into disagreeing about the roof.
  const FAR_EAVE_CUT_FT = 2;    // how much wall the far edge carries
  // ONE BREAK LINE, AND THE TWO HALVES MEET ON IT. Movie, 17 Sep: "for the
  // cut lines can you only put 1 line and just let the cut house both sides
  // meet at that same line ... there will be 2 total 1 for garage one for
  // house."
  //
  // The slice and the far edge each ended in a break of their own with 1.1 ft
  // of daylight between them, which is the textbook way to say "and the house
  // carries on out here" -- and on a drawing this narrow it read as two cuts
  // rather than one. Closing the gap to zero lands the far edge's break on
  // the slice's, and dropping the mirrored copy below leaves exactly one line
  // where the two halves join. The house is still a SLICE of a wider house;
  // the single break is what now says so.
  const FAR_EAVE_GAP_FT = 0;
  const mirrorSection = (section, atX, keep) => ({
    parts: section.parts
      // The main slice already carries grade across the whole drawing.
      .filter(part => part.kind !== 'grade')
      // AND IT ALREADY CARRIES THE BREAK. Mirrored, this one lands on top of
      // the slice's with its jog flipped, so the pair drew a lens where a
      // single line belongs.
      .filter(part => part.kind !== 'break')
      .map(part => {
        if (part.kind === 'rect' || part.kind === 'hatch') {
          return { ...part, x: atX - part.x - part.w };
        }
        return { ...part, x1: atX - part.x1, x2: atX - part.x2 };
      }),
    // Only the named labels come along -- everything else keeps pointing at
    // the main slice, where the schedule reads.
    anchors: Object.fromEntries(Object.entries(section.anchors)
      .filter(([key]) => keep.includes(key))
      .map(([key, at]) => [key, { ...at, x: atX - at.x }])),
    extents: {
      minX: atX - section.extents.maxX,
      maxX: atX - section.extents.minX,
      minY: section.extents.minY,
      maxY: section.extents.maxY,
    },
  });
  //
  // HOW MUCH WALL THE FAR EDGE CARRIES IS THE CALLER'S, since 28 Sep. Band 1
  // draws its far eave beside the main slice in one canvas, where 2 ft is all
  // there is room for; the split's band gives it a CANVAS OF ITS OWN and Movie
  // asked that one for 3 ft ("3 ft at the edge of the house"). One number
  // written in here served the first case and silently overruled the second,
  // so the constant is the default rather than the answer.
  const buildFarEaveSection = values => {
    const cut = values.cutDepthFt ?? CUT_DEPTH_FT;
    const farCut = values.farEaveCutFt ?? FAR_EAVE_CUT_FT;
    // The eave's own labels ride to the far edge: when the garage stands at
    // the near face there is no eave there at all, and this is the one place
    // on the drawing an OVERHANG or FASCIA label has something to point at.
    return mirrorSection(buildWallSection({
      ...values,
      cutDepthFt: farCut,
      stairs: false,
      eaves: true,
      footingFlushLeft: null,
      // This is the far edge, so the levels that are only seen from there
      // draw their decks here and the near slice's do not.
      farEdge: true,
    }), cut + FAR_EAVE_GAP_FT + farCut, ['overhang', 'fascia']);
  };

  // ── The attached garage, quasi-attached ─────────────────────────────────
  //
  // Movie, 4 Sep: "'quasi attached' only because it will move up and down as
  // the user enters new heights for it". So the garage is joined to the house
  // HORIZONTALLY and free VERTICALLY: x = 0 is the shared wall face for both
  // drawings, and y stays the house's datum -- MAIN FL floor surface at 0 --
  // with the garage riding at whatever ZONE HEIGHTS says its offset is.
  // Type a new offset and the whole garage slides against a house that has not
  // moved, which is the relationship the zone panel's number could not show as
  // a number.
  //
  // Only CUT_DEPTH_FT of it, measured from the house wall outward, which is
  // the same 4 ft the house section is cut at -- one constant, so the two
  // drawings can never disagree about how much of a building a section shows.
  //
  // X RUNS NEGATIVE HERE, into the garage. The house's own x runs positive
  // inward from the same face, so the two share an origin and read outward in
  // opposite directions without either needing to be mirrored at paint time.
  // A mirrored painter would flip the break line's jog and the footing's
  // taper the wrong way round, which looks like a drafting error rather than
  // a transform.
  // ─── THE DETACHED GARAGE ──────────────────────────────────────────────────
  // A BUILDING OF ITS OWN, which is why this is not a flag on
  // buildGarageSection. That one is structurally attached: the house wall IS
  // its wall at the cut, its x runs negative from the shared face, it draws no
  // grade because the garage stands over that ground, and every height hangs
  // off g.sillOffsetFt on the HOUSE's datum. A detached garage has no house to
  // measure from and needs all four the other way -- its own wall, its own
  // grade line, its own roof, and a datum of its own.
  //
  // THE DATUM IS THE TOP OF SLAB, y = 0. A standalone slab-on-grade is set out
  // from its floor; there is no main floor to be 0.0 and no sill to hang off.
  // Grade sits DETACHED_SLAB_ABOVE_GRADE_IN below it.
  //
  // X RUNS POSITIVE INWARD from the exterior face, matching the house section
  // rather than buildGarageSection's negative run -- there is no second
  // drawing beside this one for it to read outward from.
  // ─── THE THREE FOUNDATIONS, SIDE BY SIDE ──────────────────────────────────
  // The section above draws the BUILDING and the foundation comes out about
  // 25px tall at the bottom of it -- which is honest at that scale and useless
  // for the one thing this band exists to show. A 45 degree taper and a 4"
  // field against a 1'-0" edge are simply not visible in a drawing that also
  // has to hold a 9'-1 1/8" wall and a roof.
  //
  // So the three get their own strip, at their own scale, side by side. Movie
  // asked for "the 3 way split"; the section screenshot is the argument for it.
  //
  // ONE SHARED SCALE, WHICH IS THE ENTIRE POINT. paintSections computes a
  // single view across every section handed to it, so three details at x
  // offsets are drawn to one scale without asking. Giving each its own would
  // make them compact and readable and destroy the comparison, which is the
  // only reason to put them in a row.
  //
  // THE DATUM IS THE GARAGE FLOOR on all three, y = 0, and that is what makes
  // the row legible: the three slabs line up across the strip and the concrete
  // under them is the only thing that changes.
  //
  // AND THAT IS TRUE AT ONE STATION ONLY -- THE BACK. This comment used to say
  // "the floor does not move between foundations" flat out, and Movie caught it
  // by eye on the first render: "the slab looks like it should be further down,
  // is this at the back of the garage". It is.
  //
  // A grade beam and a frost wall take a slab sloping to the door; a thickened
  // edge is LEVEL. So the three share a floor height where the sloped ones meet
  // their concrete -- the back -- and diverge from there. At the door they are
  // garageSlabFallIn() lower, which on a 24 ft garage is 3". The strip is cut
  // at the back and says so on the page; drawing the fall inside a detail would
  // be dishonest precision, since over DETAIL_RUN_FT of run it comes to 0.4".
  //
  // Grade is DETACHED_SLAB_ABOVE_GRADE_IN below the datum in all three, and
  // that part IS unconditional.
  // Tuned against the drawing, not guessed: at pitch 7 / wall 1.4 the row fits
  // by HEIGHT and left ~200px of the canvas unused, so every detail came out
  // small enough that the taper -- the thing the row exists to show -- was
  // back to being a squiggle. Tightening the y span is what grows the scale.
  const DETAIL_PITCH_FT = 6;          // centre-to-centre spacing in the row
  const DETAIL_WALL_FT = 0.75;        // how much wall each detail carries
  const DETAIL_RUN_FT = 2.6;          // how far into the building each runs
  const DETAIL_FROST_BREAK_FT = -2.3; // where a frost wall runs off, not ends
  const DETAIL_CAPTION_FT = -2.75;    // one baseline under the deepest detail
  const buildDetachedFoundationDetail = ({ kind, slabIn, index = 0 }) => {
    const parts = [];
    const anchors = {};
    const x0 = index * DETAIL_PITCH_FT;
    const line = (x1, y1, x2, y2, weight = 1.5) =>
      parts.push({ kind: 'line', x1: x0 + x1, y1, x2: x0 + x2, y2, weight });

    const slabFt = slabIn / 12;
    const gradeY = -DETACHED_SLAB_ABOVE_GRADE_IN / 12;
    const run = DETAIL_RUN_FT;

    // Common to all three: the floor line, the slab underside, and grade
    // outside. Drawn first so they read as the shared datums they are.
    line(0, 0, run, 0, 2);
    line(-1.1, gradeY, 0, gradeY, 2);
    anchors[`grade${index}`] = { x: x0 - 0.75, y: gradeY - 0.28 };
    anchors[`floor${index}`] = { x: x0 + run * 0.6, y: 0.3 };

    if (kind === 'thickened') {
      // ONE POUR. The slab IS the foundation, so there is no joint anywhere in
      // this outline -- 4" in the field, deepening to 1'-0" at the perimeter,
      // the two joined at 45 degrees. The taper's run equals its drop because
      // that is what 45 degrees means; it is computed, not written as 8".
      const edgeFt = GARAGE_EDGE_DEPTH_IN / 12;
      const taper = edgeFt - slabFt;
      line(0, 0, 0, -edgeFt, 2);
      line(0, -edgeFt, edgeFt, -edgeFt, 2);
      line(edgeFt, -edgeFt, edgeFt + taper, -slabFt, 1.5);
      line(edgeFt + taper, -slabFt, run, -slabFt, 1.5);
      anchors[`edge${index}`] = { x: x0 + edgeFt * 0.5, y: -edgeFt * 0.55 };
    } else {
      // GRADE BEAM AND FROST WALL both stand their concrete PROUD of the slab:
      // the top of concrete is 1'-2" above grade and the slab sits
      // GARAGE_SLAB_BELOW_CONCRETE_IN under that, which is why the floor lands
      // at grade + 10" and matches the thickened edge. The slab is poured
      // INSIDE them, so the concrete shows above the floor.
      const concTop = gradeY + GRADE_BELOW_CONCRETE_IN / 12;
      const widthFt = (kind === 'frostwall' ? 8 : 12) / 12;
      const bottom = kind === 'frostwall'
        ? DETAIL_FROST_BREAK_FT                   // broken, not ended -- see below
        : concTop - GARAGE_GRADE_BEAM_IN / 12;
      line(0, concTop, widthFt, concTop, 2);
      line(0, concTop, 0, bottom, 2);
      line(widthFt, concTop, widthFt, bottom, 2);
      if (kind === 'gradebeam') line(0, bottom, widthFt, bottom, 2);
      // THE SLAB BEARS ON FILL, not on the concrete: the beam is a PERIMETER
      // member with gravel inside it. Drawn as the slab running to the face of
      // the concrete and stopping there.
      line(widthFt, -slabFt, run, -slabFt, 1.5);
      line(widthFt, 0, widthFt, -slabFt, 1);
      anchors[`conc${index}`] = { x: x0 + widthFt * 0.5, y: (concTop + Math.max(bottom, -2.4)) / 2 };
      // A FROST WALL HAS NO BOTTOM IN THIS DRAWING, which is the convention
      // this file already uses for the pile: "a pile is drilled to depth per
      // the soils report, so a drawn end would be a number nobody has." A
      // frost wall is the same -- it runs to the HOUSE's footing depth, which
      // varies per drawing and is several times the beam beside it. Drawing it
      // to length would fill the strip with empty concrete and shrink the
      // taper this row exists to show.
      //
      // The first attempt used a 'break' part. That kind draws a full-height
      // break line down a section, not a small symbol at the end of a member,
      // so at 4" long it rendered as an arrowhead. Two lines running off the
      // bottom say "continues" without inventing a glyph.
    }
    // WHERE THE NAME GOES, and it is not "near the floor". The first version
    // hung each caption off the floor anchor and they landed squarely on the
    // slab and grade lines -- legible in the DOM, unreadable on the drawing.
    // A caption belongs under everything its detail draws, so the anchor is
    // computed from the parts rather than from a datum that happens to be
    // handy.
    // ON ONE BASELINE, not each under its own detail. Hanging every caption
    // off its own lowest point put THICKENED EDGE most of a foot above the
    // other two, because a 1'-0" edge is shallower than a 32" beam -- three
    // captions at three heights read as three drawings that happen to be near
    // each other rather than as a row to compare. DETAIL_CAPTION_FT is below
    // the deepest of the three, so the row shares a line the way a sheet does.
    anchors[`caption${index}`] = { x: x0 + DETAIL_RUN_FT * 0.25, y: DETAIL_CAPTION_FT };
    return { parts, anchors };
  };

  // The row, built in the order GARAGE_FOUNDATIONS lists them -- which is the
  // order the drafter should see them, with the default first.
  const buildDetachedFoundationRow = (slabIn = 4) =>
    GARAGE_FOUNDATIONS.detachedGarage.map((kind, index) => {
      const detail = buildDetachedFoundationDetail({ kind, slabIn, index });
      const xs = detail.parts.flatMap(part =>
        part.kind === 'break' ? [part.x] : [part.x1, part.x2]);
      const ys = detail.parts.flatMap(part =>
        part.kind === 'break' ? [part.y1, part.y2] : [part.y1, part.y2]);
      return {
        ...detail,
        kind,
        extents: {
          minX: Math.min(...xs) - 0.5, maxX: Math.max(...xs) + 0.5,
          minY: Math.min(...ys) - 0.85, maxY: Math.max(...ys) + DETAIL_WALL_FT,
        },
      };
    });

  // WHAT A DETACHED FOUNDATION IS, WHEN NOBODY HAS TYPED A DEPTH. One cell --
  // fdnWallHeightFt -- carries the depth of all three, because all three are
  // the one thing under this building and only one of them is ever built. So
  // the default has to follow the choice rather than sit in
  // SECTION_TABLE_DEFAULTS, where it can only be one number:
  //   thickened  the edge IS the foundation, 1'-0" of concrete
  //   gradebeam  the same 32" beam the attached garage takes
  //   frostwall  the drafter's own, because frost depth is a site fact --
  //              the page hands it the house's pour, which is what "8" wall
  //              to the house footing depth" has always meant here.
  // HOW FAR THE CONCRETE STANDS OVER GRADE, which is NOT how far the floor
  // does on two of the three. Movie, 28 Sep: "measure grade from TOP OF
  // CONCRETE". A grade beam and a frost wall top out GRADE_BELOW_CONCRETE_IN
  // -- 1'-2" -- above grade with the slab GARAGE_SLAB_BELOW_CONCRETE_IN under
  // that, so their floor is at grade + 10" and their CONCRETE is at grade +
  // 1'-2". A thickened edge has nothing above its slab, so on that one the
  // two are the same number and it is DETACHED_SLAB_ABOVE_GRADE_IN.
  //
  // The schedule's TOP CONC. OVER GRADE row reads this rather than the slab
  // constant, which is what it read while it was called FLOOR OVER GRADE --
  // a row that was right about the thickened edge and four inches shy of the
  // other two.
  const detachedConcreteAboveGradeIn = kind =>
    (kind === 'thickened' ? DETACHED_SLAB_ABOVE_GRADE_IN : GRADE_BELOW_CONCRETE_IN);

  // EACH FOUNDATION'S OWN DEFAULT, AND ALL THREE ARE THIS BUILDING'S. The
  // frost wall took the house's footing depth as an argument until 28 Sep,
  // which made the one number a drafter sees before typing anything depend on
  // a building that need not exist -- and the caller was handing it the house
  // POUR, not its footing depth, so the row could read a storey of basement
  // wall as a frost depth. It takes no arguments now.
  const detachedFoundationDepthFt = kind => {
    if (kind === 'gradebeam') return GARAGE_GRADE_BEAM_IN / 12;
    if (kind === 'frostwall') return GARAGE_FROST_WALL_IN / 12;
    return GARAGE_EDGE_DEPTH_IN / 12;
  };

  const buildDetachedGarageSection = values => {
    const g = values.garage;
    const roof = values.roof;
    // HOW MUCH OF THE BUILDING THIS SLICE CARRIES. CUT_DEPTH_FT for the slice
    // itself; the far edge beyond the break asks for its own, shorter run --
    // see buildDetachedFarEaveSection.
    const cut = values.cutDepthFt ?? CUT_DEPTH_FT;
    const parts = [];
    const anchors = {};
    const line = (x1, y1, x2, y2, weight = 1.5) => parts.push({ kind: 'line', x1, y1, x2, y2, weight });
    const rect = (x, y, w, h, weight = 1.5) => parts.push({ kind: 'rect', x, y, w, h, weight });

    const wallFt = values.wallThicknessIn / 12;
    const slabFt = g.slabIn / 12;
    const gradeY = -DETACHED_SLAB_ABOVE_GRADE_IN / 12;
    // THREE FOUNDATIONS, ONE BUILDING. Until 28 Sep this builder drew a
    // thickened edge and only a thickened edge, and the other two lived in a
    // comparison strip under the card -- three pictures of foundations beside
    // a drawing that was always the first one. Movie, 28 Sep, asked for the
    // three to be the choice instead, so the choice is what the section now
    // draws and the strip is gone.
    const foundation = g.foundation || 'thickened';
    const fdnFt = g.fdnWallHeightFt
      ?? detachedFoundationDepthFt(foundation);

    // WHERE THE WOOD STARTS, and it is not the floor on two of the three. A
    // grade beam and a frost wall stand GRADE_BELOW_CONCRETE_IN above grade
    // with the slab GARAGE_SLAB_BELOW_CONCRETE_IN under that top, so their
    // concrete shows above the floor and the wall bears on concrete. A
    // thickened edge has nothing above its slab, so the wall bears on the
    // floor itself.
    let wallBaseY = 0;
    let lowestY;

    if (foundation === 'thickened') {
      // ONE POUR, and it is the foundation -- there is no wall under this
      // building. A 4" field slab that deepens to fdnFt at the perimeter, the
      // two joined by a 45 degree taper. At 45 the taper's run equals its
      // drop, so it is (edge - field) long in plan and needs no angle of its
      // own.
      const edgeFt = fdnFt;
      const fieldBot = -slabFt;
      const edgeBot = -edgeFt;
      const taperRun = Math.max(0, edgeFt - slabFt);
      // CLAMPED TO THE CUT, all three of them. The slice is 4 ft deep and a
      // 1'-0" edge with its taper is 1'-8" of that, so nothing here ever ran
      // long -- until the far edge asked for the same detail in 2 ft. Past
      // the cut the taper would draw backwards and the field underside would
      // run the wrong way, which reads as a drafting error rather than as a
      // slice that is simply shorter than the detail it carries.
      const taperSlope = taperRun > 0 ? (fieldBot - edgeBot) / taperRun : 0;
      const taperEnd = Math.min(edgeFt + taperRun, cut);
      line(0, 0, cut, 0, 2);                                // slab top, LEVEL
      line(0, 0, 0, edgeBot, 2);                            // outer face of the edge
      line(0, edgeBot, Math.min(edgeFt, cut), edgeBot, 2);  // underside of the edge
      // AT ITS OWN SLOPE, WHATEVER IT IS CUT SHORT AT. Clamping the END POINT
      // to the slice and leaving the drop alone would draw every taper at 45
      // degrees by construction -- including one whose run had gone wrong,
      // which is the one thing this line exists to show.
      line(edgeFt, edgeBot, taperEnd, edgeBot + (taperEnd - edgeFt) * taperSlope, 1.5);
      if (taperEnd < cut) line(taperEnd, fieldBot, cut, fieldBot, 1.5); // field underside
      anchors.fdnDepth = { x: edgeFt * 0.45, y: edgeBot / 2 };
      anchors.slabThickness = { x: cut * 0.78, y: fieldBot / 2 };
      lowestY = edgeBot;
    } else {
      // GRADE BEAM AND FROST WALL both stand their concrete PROUD of the slab,
      // and the slab is poured INSIDE them on fill rather than bearing on
      // them -- the same detail the comparison strip drew, now at the
      // building's own scale.
      const concTop = gradeY + GRADE_BELOW_CONCRETE_IN / 12;
      const widthFt = (foundation === 'frostwall' ? 8 : 12) / 12;
      const bottom = concTop - fdnFt;
      line(widthFt, 0, cut, 0, 2);                          // slab top, inside the concrete
      line(0, concTop, widthFt, concTop, 2);                // top of concrete
      line(0, concTop, 0, bottom, 2);
      line(widthFt, concTop, widthFt, bottom, 2);
      // A BOTTOM ON BOTH, unlike the strip. That row drew a frost wall running
      // off the page because it had no depth to draw -- "it runs to the HOUSE's
      // footing depth, which varies per drawing". Here the depth is a cell the
      // drafter types, so the wall ends where they said it ends.
      line(0, bottom, widthFt, bottom, 2);
      line(widthFt, -slabFt, cut, -slabFt, 1.5);            // slab underside, on fill
      line(widthFt, 0, widthFt, -slabFt, 1);                // slab against the concrete
      anchors.fdnDepth = { x: widthFt * 0.5, y: (concTop + bottom) / 2 };
      anchors.slabThickness = { x: cut * 0.78, y: -slabFt / 2 };
      wallBaseY = concTop;
      lowestY = bottom;
      // AND THE FROST WALL STANDS ON A PAD. Movie, 28 Sep: "a 20" wide by 8"
      // DP footing". Centred on the wall, so it projects 6" each side of the
      // 8" concrete -- the house's own strip footing at the garage's size, and
      // drawn the way buildWallSection draws that one, as a member under the
      // pour rather than as the bottom of it.
      //
      // ONLY THE FROST WALL. A grade beam is a beam: it spans between piles
      // and bears on them, so a strip footing under it would be a second
      // bearing system drawn under the first.
      if (foundation === 'frostwall') {
        const footW = GARAGE_FROST_FOOTING_WIDTH_IN / 12;
        const footD = GARAGE_FROST_FOOTING_DEPTH_IN / 12;
        rect(widthFt / 2 - footW / 2, bottom - footD, footW, footD, 1.5);
        lowestY = bottom - footD;
      }
    }
    // AND THE DIMENSION HANGS BETWEEN GRADE AND THE CONCRETE IT MEASURES.
    // wallBaseY is the top of the concrete on a beam and a frost wall, and 0
    // -- the slab top, which IS the top of the pour -- on a thickened edge,
    // so one expression covers all three and cannot disagree with
    // detachedConcreteAboveGradeIn above.
    anchors.slabAboveGrade = { x: -0.9, y: (gradeY + wallBaseY) / 2 };

    // GRADE, on the outside only. It stops at the building face for the same
    // reason buildGarageSection draws none at all: soil ticks carried under a
    // slab would draw earth inside a building.
    line(-1.6, gradeY, 0, gradeY, 2);
    anchors.grade = { x: -1.15, y: gradeY - 0.3 };

    // THE WALL. Its own, unlike the attached garage's.
    //
    // THE BOTTOM SILL PLATE, AND NOT THE TOP PLATE. Movie marked the line
    // under the top plate off the drawing on 28 Sep, then said where it
    // belonged -- "move that top orange line down and show the 3.5"x1.5"
    // stud at the bottom where it meets the slab" -- and then named it: "i
    // mean botton SILL plate".
    //
    // SO IT IS THE HOUSE'S OWN SILL, drawn by the same `attachment` helper
    // the house and the attached garage use, "shared by the house and the
    // garage so the two can never drift into drawing the same detail
    // differently". A member, not a line: 1 1/2" of wood the width of the
    // wall, bearing on the slab with the studs standing on it.
    //
    // AS WIDE AS THE WALL, not a written 3 1/2". A plate is a 2x of the
    // wall's own width laid flat, so it is 3 1/2" on the 2x4 wall Movie
    // named and 5 1/2" on the 2x6 the page defaults to; writing the number
    // would draw a 2x4 plate under a 2x6 wall the moment the type changed.
    // The plate stack at the TOP is still what the door head is dropped
    // from -- a fact about the wall rather than a line this view needs.
    //
    // AND IT IS THE ONE THE SCHEDULE ASKS FOR. Movie, 28 Sep, put ATTACHMENT
    // and HEIGHT at the head of this band's FOUNDATION block, so the member
    // drawn here is whichever hold-down that row names at whatever height it
    // was given -- the same two questions the house's block asks, answered on
    // the DETACHED GARAGE row rather than borrowed from the house.
    const attachFt = (g.attachmentIn ?? sillPlateIn()) / 12;
    // The room above's own bottom plate keeps the office 1 1/2" -- it stands
    // on a deck, not on concrete, so the foundation's hold-down height is not
    // its business.
    const sillFt = sillPlateIn() / 12;
    const plateY = wallBaseY + g.wallHeightFt;
    rect(0, wallBaseY, wallFt, g.wallHeightFt, 1.5);
    attachment(rect, line, g.attachment || 'sill', 0, wallBaseY, wallFt,
      attachFt * 12, g.ladderIn);
    anchors.sill = { x: wallFt + 0.55, y: wallBaseY + attachFt / 2 };
    anchors.wallHeight = { x: wallFt + 0.55, y: wallBaseY + g.wallHeightFt / 2 };

    // THE OVERHEAD DOOR HEAD, dropped OPENING_HEAD_DROP_IN off the top of the
    // wall -- two top plates, the lintel and the rough-opening plate. Which
    // member sits there is SPEC-lintels.md's business and depends on the span.
    //
    // THE NUMBER STAYS, THE DASHED LINE GOES. Movie marked it off with the
    // plate line: it reached out past the wall face into the space the grey
    // labels stand in, and the head is already dimensioned in the schedule
    // beside the drawing. The elevation is unchanged -- the label still hangs
    // at it -- so nothing about where the door head IS has moved.
    const headY = plateY - OPENING_HEAD_DROP_IN / 12;
    anchors.doorHead = { x: wallFt + 1.5, y: headY };

    // ── THE ROOM ABOVE ──────────────────────────────────────────────────
    // Movie, 28 Sep: "on the FROST WALL and GRADE BEAM we need to offer the
    // +ADD ROOM ABOVE". Same three lines the attached garage's storey draws
    // -- joist underside (which is the ceiling), top of joists, top of
    // sheathing -- then the room's own wall, and the roof stands on THAT
    // rather than on the garage plate.
    //
    // WHY NOT ON A THICKENED EDGE: a floating slab carries a garage. It is
    // not asked to carry a storey of house, which is the same reason
    // GARAGE_FOUNDATIONS refuses an attached garage a thickened edge.
    let roofBase = plateY;
    if (g.roomOver) {
      const joistFt = g.overJoistIn / 12;
      const deckFt = joistFt + g.overSheathingIn / 12;
      line(0, plateY, cut, plateY, 2);                        // joist underside = ceiling
      line(0, plateY + joistFt, cut, plateY + joistFt, 1);
      line(0, plateY + deckFt, cut, plateY + deckFt, 2);
      // THE OUTSIDE FACE RUNS THROUGH THE FLOOR BAND. Movie, 28 Sep: "for the
      // 2 story the exterior line is missing at where the OWJ is sitting".
      // The garage wall's face stopped at its plate and the room's started at
      // the deck, so the building had a 20" hole in the one line on a section
      // that can never break. Band 1 never had it because its floor band is a
      // RECT and that face is the rect's own left edge; here the band is three
      // horizontals, so the face has to be drawn.
      line(0, plateY, 0, plateY + deckFt, 1.5);              // exterior face
      anchors.overFloor = { x: cut * 0.42, y: plateY + joistFt / 2 };
      const deck = plateY + deckFt;
      const overWallFt = g.overWallHeightFt ?? 0;
      const overStudFt = (g.overWallIn ?? values.wallThicknessIn) / 12;
      if (overWallFt > 0) {
        // The room's wall gets its plate too. On a deck it is a bottom plate
        // rather than a sill -- nothing is anchored to concrete up here --
        // but it is the same 1 1/2" member and it draws the same.
        rect(0, deck, overStudFt, overWallFt, 1.5);
        rect(0, deck, overStudFt, sillFt, 1.5);
        anchors.overWallHeight = { x: overStudFt + 0.55, y: deck + overWallFt / 2 };
      }
      roofBase = deck + overWallFt;
    }

    // THE ROOF, AND IT IS THE HOUSE'S TRUSS. This builder drew a top chord's
    // two faces and nothing else -- no side chord at the heel, no bottom
    // chord, and a top face that started at the fascia's TOP rather than
    // running the eave through. Movie, 28 Sep: "the roof truss doesn't show
    // properly. can you check how the BUNGALOW roof truss is drawn showing
    // all the 3.5" top/side/bottom roof chords". It is the same truss on the
    // same kind of eave, so it is now the same code -- see roofTruss.
    //
    // roofBase, NOT the garage plate: with a storey over the garage the truss
    // sits on the ROOM's plate, and keying it to the garage's is exactly how
    // band 1's ROOM OVER roofs went wrong.
    const truss = roofTruss({ roofBase, cut, roof });
    parts.push(...truss.parts);
    Object.assign(anchors, truss.anchors);

    const topY = roofBase + truss.riseAt(cut);
    parts.push({ kind: 'break', x: cut, y1: lowestY - 0.3, y2: topY + 0.3 });

    return {
      parts,
      anchors,
      extents: {
        minX: -roof.overhangFt - 1.4,
        maxX: cut + 0.4,
        minY: lowestY - 1.0,
        maxY: topY + 0.9,
      },
    };
  };

  // THE GARAGE'S OTHER EAVE, AND IT IS THE HOUSE'S OWN TRICK. Movie, 28 Sep:
  // "move the ROOF over to the LEFT and update it to similar to BUNGALOW
  // roof". The house has been drawn as a SLICE of a wider house since 16 Sep
  // -- near eave, one break line, then the far edge back from beyond it with
  // its own eave on -- and the detached garage was the one building on the
  // page whose roof simply stopped at the break, climbing off the top right
  // corner with nothing to come back to. Its roof now reads the way the
  // bungalow's does, and the building sits under the middle of it rather than
  // at its high end.
  //
  // IT IS THE SAME BUILDER FLIPPED, not a second hand-drawn eave, so the two
  // edges can never drift into disagreeing about the roof, the foundation or
  // the storey above -- the same reason buildFarEaveSection is a mirror.
  const buildDetachedFarEaveSection = values => {
    const cut = values.cutDepthFt ?? CUT_DEPTH_FT;
    // NO LABELS COME BACK WITH IT. Movie marked every grey tag off this
    // drawing on the same day, so there is nothing left for `keep` to carry
    // and the schedule beside the section is where the numbers read.
    return mirrorSection(buildDetachedGarageSection({
      ...values,
      cutDepthFt: FAR_EAVE_CUT_FT,
    }), cut + FAR_EAVE_GAP_FT + FAR_EAVE_CUT_FT, []);
  };

  const buildGarageSection = values => {
    const g = values.garage;
    const parts = [];
    const anchors = {};
    const line = (x1, y1, x2, y2, weight = 1.5) => parts.push({ kind: 'line', x1, y1, x2, y2, weight });
    const rect = (x, y, w, h, weight = 1.5) => parts.push({ kind: 'rect', x, y, w, h, weight });
    // Section-cut fill. Normalised here rather than in the painter so a
    // region written right-to-left (the void form runs back from the pile)
    // hatches the same as one written left-to-right.
    const hatch = (x, y, w, h) => parts.push({
      kind: 'hatch',
      x: Math.min(x, x + w),
      y: Math.min(y, y + h),
      w: Math.abs(w),
      h: Math.abs(h),
    });

    // THE WHOLE GARAGE, NOT A SLIVER. Movie, 16 Sep, marking the drawing:
    // "you notice the house side has been added and the garage side also
    // added too?" -- his example draws the garage complete, far wall to
    // house, roof to pile, while the HOUSE keeps its cut lines ("yes there
    // are cut lines the house would actually be wider"). So this section
    // ends at a real end wall with its own eave, drawn a schematic
    // GARAGE_DRAWN_DEPTH_FT out rather than the true 24.
    const cut = -GARAGE_DRAWN_DEPTH_FT;        // the far end wall's face
    const fdnFt = g.thicknessIn / 12;
    const slabFt = g.slabIn / 12;

    // THE SILL TOP, NOT THE FLOOR, on the HOUSE's datum. Everything hangs off
    // it. This was called floorOffsetFt and commented "the floor surface" for
    // as long as it has existed, and it has never been the floor: three lines
    // down, `fdnTop = sillY`, then the concrete starts a sill plate below that
    // and the slab another 4" below the concrete. The garage floor is
    // 5 1/2" under this number.
    //
    // The name mattered more than a name usually does, because the value is a
    // BEARING LINE and the section is full of them -- houseSillFt,
    // GARAGE_SILL_BELOW_HOUSE_FT, anchors.garageSill all mean the same kind of
    // thing, and derivedAttachedOffsetFt computes this one FROM houseSillFt.
    // Every neighbour said sill; only this said floor, so a reader checking
    // whether the two buildings line up had one word telling them the wrong
    // datum.
    //
    // Renaming it does not fix the control feeding it, which is still labelled
    // "Garage floor off main fl" -- that is store-vs-display, parked. But a
    // field named sillOffsetFt fed by a box labelled floor is visibly odd,
    // where floorOffsetFt fed by "floor" looked settled. The lie was the
    // agreement.
    const sillY = g.sillOffsetFt;
    anchors.garageOffset = { x: cut / 2, y: sillY + 0.62 };

    // THE FAR FACE OF THE WALL OVER THE HOUSE'S. On a bungalow with a storey
    // over the garage that wall is the room's own (see the flip, below), and
    // its outside face -- the one looking at the house -- is where this end
    // of the roof springs from. Declared up here because both the wall and
    // the roof measure off it.
    const houseFaceFt = (g.houseWallIn ?? 0) / 12;
    // ── WHICH ROOF THIS BUILD GETS ──────────────────────────────────────────
    // Movie, 17 Sep, describing the new bungalow-with-a-room-over type: "on
    // top of the 2nd storey will be the roof so in the section we will
    // basically see boths sides of the roof with both eaves."
    //
    // That is only true where the room stands CLEAR of the house. On a
    // 2 STOREY the house is the same height beside it and the garage roof
    // dies into the house's, which is the roof this section has always drawn;
    // on a bungalow the room is the tallest thing on the drawing and carries
    // a gable of its own, cut across, so both slopes and both eaves show.
    //
    // Asked before building it and answered on 18 Sep: the gable.
    const gableOver = g.roomOver && g.houseStopsBelow && houseFaceFt > 0;


    // TWO FOUNDATIONS, ONE TOP. Movie, 4 Sep: "that should actually be an
    // option to switch from grade beam to frost wall on these drawings...
    // add onto the bottom of the grade beam to depth of footing and add
    // footing if they select frost wall", and "let's make the footings line
    // up".
    //
    // So a frost wall is not a different foundation drawn in a different
    // place: it is THIS beam continued down until its footing sits at the
    // same elevation as the house's. The top does not move -- the slab still
    // bears where it bore -- and nothing above the beam changes.
    //
    // The depth is DERIVED, never typed. "Footings line up" is the whole
    // rule, so the wall spans from the beam top to the top of the house's
    // footing, whatever those happen to be. A typed frost-wall height would
    // be a number that agrees with the house until one of them moved.
    // THE SILL PLATE. Movie, 4 Sep: "look on my drawing see the sill plate,
    // where is your sill plate?" -- there wasn't one. His spec was "32" conc
    // and 1.5" sill plate grade beam (33.5")", and I had stored the 32 and
    // let the section table's TO SILL note add the plate, so the number was
    // right everywhere it was written and the plate was drawn nowhere. A
    // dimension that exists only in a footnote is not a part.
    //
    // It bears on top of the concrete and the wall bears on IT, so the top of
    // the stack does not move: 32" of concrete now tops out 1 1/2" lower and
    // the plate makes the difference up.
    //
    // FOR BAND 2, not built yet, and the distinction matters more than the
    // fact. Movie, 4 Sep: "they line up between house and garage on the
    // bilevel", then "on the house if the foundation is deep they also line
    // up on a house but not too often".
    //
    // NEITHER IS A RULE. Movie, 4 Sep: "on bilevel could change but not
    // often, 95% inline", "on bungalow 95% not inline (opposite)".
    //
    // So it is one editable number with two different starting points:
    // a MODIFIED BILEVEL defaults to the offset that puts this sill level
    // with the house's, a BUNGALOW defaults to whatever the drafter's own
    // grade gives. Both stay typeable.
    //
    // The first version of this note called the bilevel case a RULE and
    // derived it. That would have been right 95% of the time and impossible
    // to draw the other 5% -- the shape of defect this project keeps finding,
    // where a number that is usually correct is welded in so the unusual
    // drawing cannot be made at all. A 95% answer is a DEFAULT, and a default
    // is something you can type over.
    // THE CUT RUNS ALONG THE BEAM, NOT ACROSS IT. Movie, 4 Sep: "you drew the
    // grade beam sideways it should extend out and meet the section cut line
    // approx 4-6 out, the 4" void form will also go that way".
    //
    // The first version drew the beam as an 8"-wide stub hanging at the house
    // wall -- the beam seen END ON, which is what you get cutting across it.
    // This section is cut ALONG the garage's side wall, so the beam runs out
    // from the house and is cut lengthwise: it reads as a band the full width
    // of the drawing, ending at the break. The void form does the same,
    // because it is cast under the beam for its whole run.
    const frostWall = g.foundation === 'frostwall';
    const sillFt = (g.attachmentIn ?? sillPlateIn()) / 12;
    const fdnTop = sillY;
    const concTop = fdnTop - sillFt;
    const fdnBot = frostWall ? g.houseFootingTopFt : concTop - g.fdnWallHeightFt;
    rect(cut, fdnBot, -cut, concTop - fdnBot, 2);
    rect(cut, concTop, -cut, sillFt, 1.5);
    anchors.garageFdnHeight = { x: cut * 0.5, y: (concTop + fdnBot) / 2 };
    anchors.garageSill = { x: cut * 0.5, y: concTop + sillFt / 2 };

    // THE SLAB, sloping to the doors. Its top starts 4" below the top of the
    // beam's concrete at the house end and falls 1/8" per foot toward the
    // cut -- the doors are out past the break, so within this section it only
    // ever goes down. Three sides: it runs into the beam at the house end
    // rather than stopping against it, the same way the footing does.
    const slabTopHouse = concTop - GARAGE_SLAB_BELOW_CONCRETE_IN / 12;
    const slabTopCut = slabTopHouse
      - GARAGE_DEPTH_FT * GARAGE_SLAB_SLOPE_IN_PER_FT / 12;
    // NOT DRAWN, ON EITHER BAND. The cut runs ALONG the beam, so the beam is
    // the cut face and the slab is a few inches BEHIND it: its two sloping
    // lines landed inside the beam band, reading as strays at the sill on a
    // drawing where every other line there is concrete. Movie found them
    // twice, once per band -- 16 Sep, on the split: "you have 2 or 3 extra
    // lines in there what are those" / "take out those extra lines they were
    // probably slab before", then again on the bungalow, struck out in red.
    //
    // WHAT THIS COSTS, SAID PLAINLY: the 1/8"-per-foot fall to the doors is
    // now drawn nowhere. It is still composed (garageSlabFallIn) and still
    // reported by the strip, which is where a fall of 3" over 24 ft belongs
    // -- at this scale it was a third of a line's width anyway. GARAGE SLAB
    // THICKNESS stays a typed cell and keeps its anchor below, because the
    // number is still the drawing's; only the linework goes.
    anchors.garageSlab = { x: cut * 0.55, y: slabTopCut - slabFt - 0.45 };
    // THE FLOOR ITSELF, which had no anchor because nothing named it. The
    // typed offset is the SILL, 5 1/2" above this line, and the schedule
    // called that "garage floor off main fl" -- so the one number a drafter
    // actually pictures, how far you step down into the garage, was the one
    // the drawing could not point at. It points here, at the slab where it
    // meets the house wall, which is the end that shares the datum.
    anchors.garageFloor = { x: cut * 0.28, y: slabTopHouse + 0.42 };

    if (frostWall) {
      // A footing, the house's own size, its bottom level with the house's.
      // NO RIGHT-HAND EDGE. Movie struck a line off the footing in red, and
      // this was it: a closed rectangle drew its own end at the shared wall
      // face -- x = 0 -- and the HOUSE's footing spans -0.500 to 1.167 at the
      // same depth, so that edge landed as a vertical straight through the
      // middle of it. The two are one continuous pour; a line where they meet
      // says they are two that happen to touch.
      //
      // Three sides, not four. The garage's footing simply runs off into the
      // house's, which is what it does.
      // A FOOTING PROJECTS, at its real exterior end. The far face at `cut`
      // is a true outside, so the footing steps past it the way the house's
      // own does -- half the difference between footing and wall widths.
      const footD = g.footingDepthIn / 12;
      const proj = (g.footingWidthIn == null ? 0
        : (g.footingWidthIn / 12 - fdnFt) / 2);
      line(cut - proj, fdnBot - footD, 0, fdnBot - footD, 1.5);   // underside
      line(cut - proj, fdnBot, cut, fdnBot, 1.5);                 // projecting top
      line(cut, fdnBot, 0, fdnBot, 1.5);                          // top under the wall
      line(cut - proj, fdnBot - footD, cut - proj, fdnBot, 1.5);  // the far end
      // THE HOUSE END CLOSES. Movie, 17 Sep, a vertical stroke at the house
      // face: the garage's footing ENDS where the house foundation stands,
      // and an open band read as a footing that ran off the page.
      line(0, fdnBot - footD, 0, fdnBot, 1.5);
      anchors.garageFooting = { x: cut * 0.5, y: fdnBot - footD / 2 };
    }
    // NO FOOTING. Movie, 4 Sep: "why does your garage have a footing?" -- it
    // does not. A grade beam bears on drilled piles at about 8 ft on centre,
    // over a 4" void form between them; there is no spread footing under it.
    // The first draft copied the house's foundation pattern, which put a
    // strip footing under a beam that is deliberately hung off piles.
    // What holds it up is the pile below, drawn further down.

    // THE GARAGE HAS NO WALL HERE. This is the junction: the house's exterior
    // wall IS the wall at this cut, and the house section next door draws it.
    // The first version drew the garage its own studs a few inches away, which
    // read as two buildings standing beside each other rather than one joined
    // to the other -- and put a second line where there is one wall.
    //
    // The height still matters and still gets an anchor: it is the garage's
    // clear height AT the house, slab to roof, measured against the shared
    // face rather than against a wall of its own.
    const plateY = sillY + g.wallHeightFt;
    anchors.garageWallHeight = { x: -0.75, y: sillY + g.wallHeightFt / 2 };

    // NO GRADE on this side at all -- the garage is standing there, so soil
    // ticks would draw earth inside a building. The house's own section
    // still carries grade, because a typical exterior wall does have some.
    const chordFt = ROOF_CHORD_IN / 12;
    // WHERE THE PRESS LIVES. Movie, 15 Sep: "put it under the ATTIC SPACE...
    // put it inline with the garage ceiling line". The ceiling plane, not an
    // offset from it, so the button follows the wall when the wall moves --
    // which it does, since pressing it is what moves the wall.
    anchors.garageCeiling = { x: cut * 0.42, y: plateY };

    let roofBase;
    if (g.roomOver) {
      // A STOREY OVER THE GARAGE. What was the truss cavity is a floor: the
      // ceiling plane is now the underside of the joists, and the deck on top
      // of them is the house's own second floor carrying on across.
      //
      // The package is the overGarage role's, out of level-assembly.js --
      // 19 1/4" of joist and 3/4" of sheathing, the deeper member the longer
      // span over a garage needs. The two numbers arrive as values rather
      // than being written here, because the level cards edit that same
      // assembly and a second copy would be a number that agrees until
      // somebody changes one of them.
      const joistFt = g.overJoistIn / 12;
      const deckFt = joistFt + g.overSheathingIn / 12;
      line(0, plateY, cut, plateY, 2);                    // joist underside = ceiling
      line(0, plateY + joistFt, cut, plateY + joistFt, 1); // top of the joists
      line(0, plateY + deckFt, cut, plateY + deckFt, 2);   // top of the sheathing
      anchors.overGarageFloor = { x: cut * 0.42, y: plateY + joistFt / 2 };
      const deck = plateY + deckFt;

      // ── AND THE STOREY STANDS ON IT ─────────────────────────────────────
      // Movie, 17 Sep: "right now the walls are missing. in the other 2
      // storey version the walls are also missing."
      //
      // He is right, and it was one line: roofBase went straight to the top
      // of this deck, so the roof sprang off the floor with no storey between
      // them. A floor and a roof with nothing holding them apart is not a
      // room, and the drawing said so on every ROOM OVER build there has ever
      // been -- the 2 STOREY included, which is why the defect is in both.
      //
      // THE HEIGHT IS HANDED IN, NOT DECIDED HERE. On a 2 STOREY it is
      // whatever lands this plate on the house's own -- Movie: "in the 2
      // storey version the ceilings should line up" -- and on a bungalow
      // there is no house plate to meet ("in this verions (1 storey) it won't
      // apply because we don't have a 2nd storey"), so it is the drafter's
      // typed row. Both are the page's arithmetic; the section draws the
      // answer.
      const overWallFt = g.overWallHeightFt ?? 0;
      const overStudFt = (g.overWallIn ?? GARAGE_STUD_FT * 12) / 12;
      if (overWallFt > 0) {
        // The garage's own perimeter, carried up: outside face on the same
        // plane as the storey below, inside face a wall thickness in.
        line(cut, deck, cut, deck + overWallFt, 2);
        line(cut + overStudFt, deck, cut + overStudFt, deck + overWallFt, 1.5);
        // KEYED TO THE ROW, because the schedule links a row to the drawing
        // by the control's own key -- an anchor under any other name is a row
        // the no-anchor rule hides.
        anchors.garageOverWallHeight = {
          x: cut + overStudFt + 0.55, y: deck + overWallFt / 2,
        };

        // ── THE WALL OVER THE HOUSE'S EXTERIOR WALL ───────────────────────
        // Movie, same message: "the full perimeter garage wall will need to
        // be filled in over the house ext wall (and flipped so the exterior
        // is on the interior and interior on the exteriore)".
        //
        // ONLY WHERE THE HOUSE HAS STOPPED. On a 2 STOREY the house's own
        // upper wall already stands in this band and buildWallSection draws
        // it; a second set of faces there would be two walls where there is
        // one, which is the exact defect the junction comment below warns
        // about. On a bungalow the house is finished a storey down, so this
        // band is empty and the room over the garage needs its own.
        //
        // AND IT IS FLIPPED, which is not decoration. The face that used to
        // look out at the weather now looks at the house's attic, and the
        // face that looked into the house looks into a heated room -- so the
        // sheathing side is drawn toward the house and the finished side
        // toward the garage. Same wall, turned around, because which side is
        // outside changed.
        if (gableOver) {
          line(0, deck, 0, deck + overWallFt, 1.5);            // now the INSIDE face
          line(houseFaceFt, deck, houseFaceFt, deck + overWallFt, 2); // sheathing, facing the house
          anchors.garageOverFlip = { x: houseFaceFt / 2, y: deck + overWallFt * 0.5 };
        }
      }
      // The plate, and what the roof now stands on.
      roofBase = deck + overWallFt;
    } else {
      roofBase = plateY;
    }

    // ── THE CEILING, AND THE BOTTOM CHORD OVER IT ──────────────────────────
    // Movie, 18 Sep: "the 2 storey + garage + room over is missing 2 lines on
    // the roof (ceiling bottom roof chord)".
    //
    // He is right, and it is the same shape of mistake the missing walls were:
    // the pair was written inside the NO-ROOM-OVER arm above and keyed to
    // plateY, so putting a storey on the garage raised the roof and left its
    // ceiling down on the garage. THE PAIR BELONGS TO THE ROOF, not to the
    // garage -- every roof on this section has a room under it, whether that
    // room is the garage itself or the storey over it -- so it is drawn once,
    // here, off whatever roofBase the branches above settled on. The ceiling
    // is the bottom chord's underside; the light line 3 1/2" over it is the
    // chord's top, and the top chord is the roof slope further up.
    //
    // WHERE THE FAR END LANDS is the only thing the form changes. A garage
    // roof running at the house stops on the shared face; a gable over the
    // room is a closed box and stops on its own far wall. The near end holds
    // off a chord's thickness where a heel side chord is drawn to meet it,
    // and runs to the wall on the gable, whose heel the two slopes make
    // between them.
    const ceilingFarX = gableOver ? houseFaceFt : 0;
    line(cut, roofBase, ceilingFarX, roofBase, 2);
    line(cut + chordFt, roofBase + chordFt,
      gableOver ? ceilingFarX - chordFt : ceilingFarX, roofBase + chordFt, 1);

    // THE ROOF, sloped to a real eave. While the card drew only the junction
    // the chords ran level into the break; with the end wall drawn, the far
    // face is a true outside and gets the garage's own eave -- fascia,
    // soffit, overhang, heel -- from the same numbers its schedule rows
    // edit, the top chord rising toward the house at the garage's pitch and
    // butting the house wall.
    const pitch = g.roofPitch ?? 4;
    const overhangFt = g.roofOverhangFt ?? 2;
    const fasciaFt = (g.fasciaIn ?? 5.5) / 12;
    const heelLiftFt = g.heelIn == null ? 0
      : Math.max(0, (g.heelIn
        - roofHeelIn(g.fasciaIn ?? 5.5, overhangFt, pitch)) / 12);
    const eaveY = roofBase + heelLiftFt;
    const riseAt = x =>
      heelLiftFt + fasciaFt + (overhangFt + (x - cut)) * (pitch / 12);
    // THE CUT TURNS AT THE BREAK. Movie, 17 Sep, marking the section: near
    // the house the cut runs ALONG the garage's roof slope, so the chords
    // read LEVEL into the house wall -- two flat lines -- and only past the
    // break line does the drawing show the roof's true pitched eave. The
    // break is a drawing device, not a part: it says the two stretches are
    // seen from different places along one roof.
    //
    // A GABLE OVER THE ROOM HAS NO SUCH TURN. It is the tallest thing on the
    // drawing and the cut runs straight across it, so both slopes are true
    // pitch for their whole length and there is no second viewpoint to
    // announce. The break below still marks where the GARAGE is cut; it just
    // stops at the room's plate rather than running on through a roof this
    // section is showing whole.
    const breakX = cut * 0.38;
    // Perpendicular chord thickness, same rule as the house's roof: a chord
    // is 3 1/2" across itself, so its vertical drop grows with the pitch.
    const chordDropFt = chordFt * Math.hypot(1, pitch / 12);
    // WHAT EVERY ROOF HANDS ONWARD, whichever form it took: how far right the
    // roof reaches (the drawing's own edge) and how high its top sits. Both
    // are read below by the extents and by the break, so they are declared
    // once here rather than in whichever branch happens to run.
    let roofEndX = 0;
    let topY;
    let breakTopY;
    if (gableOver) {
      // ── A GABLE OVER THE ROOM, AND THE CUT THROUGH IT ────────────────────
      // Movie, 17 Sep: "in the section we will basically see boths sides of
      // the roof with both eaves"; 18 Sep, over a version he drew himself, a
      // plain symmetrical gable with the full overhang past BOTH walls. The
      // house side used to stop dead at its wall, which was my too-broad
      // reading of "shouldn't go over to the main house roof it will be to
      // high up" -- what would have been too high is this roof carrying ON to
      // the house's, and it does not.
      //
      // AND NO PEAK IS DRAWN. Movie, 18 Sep: "don't show the peak, make the
      // cut more obvious". The ridge is BEHIND the cut, and a section that
      // draws it reads as an elevation of a whole gable rather than a slice
      // through one. So each slope climbs from its own wall and is severed at
      // the break, arriving there at different heights -- which says plainly
      // that what is left and what is right of that line are seen from
      // different places, the same thing the garage's break below says.
      //
      // EACH SLOPE MEASURES FROM ITS OWN WALL, so the two cannot disagree
      // about pitch, and every number they read -- pitch, overhang, fascia,
      // the raised heel -- is the one GARAGE ROOF row read twice.
      const sides = [
        { eaveX: cut - overhangFt, wallX: cut, out: -1 },
        { eaveX: houseFaceFt + overhangFt, wallX: houseFaceFt, out: 1 },
      ].map(side => ({
        ...side,
        rise: x => heelLiftFt + fasciaFt
          + (overhangFt + side.out * (side.wallX - x)) * (pitch / 12),
      }));
      sides.forEach(({ eaveX, wallX, out, rise }) => {
        const heelY = roofBase + rise(wallX);
        // INBOARD IS THE WAY THE ROOF GOES, which is the opposite of the way
        // the eave hangs, so one sign serves both walls.
        const innerX = wallX - out * chordFt;
        // The fascia board, standing on the eave line, cut to depth.
        rect(eaveX, eaveY, 0.1 * out, fasciaFt, 1.5);
        // The soffit, wall face out to the fascia.
        line(eaveX, eaveY, wallX, eaveY, 1);
        line(eaveX, eaveY + fasciaFt, breakX, roofBase + rise(breakX), 2);
        // THE HEEL SIDE CHORD, the same member the eave detail elsewhere on
        // this section uses: a 3 1/2" piece at the wall exterior joining the
        // bottom chord to the top.
        //
        // NOTHING IS DRAWN ACROSS IT. Movie, 18 Sep: "on the 3.5\" side
        // chords don't put a seperation line between the top and bottom
        // chords" -- which is the SETTLED RULING the garage's own eave has
        // followed since 17 Sep, now kept here too. The top chord's underside
        // is open across those 3 1/2" and the bottom chord stops short of
        // them, so the side chord connects straight into both and no line
        // sits over either joint.
        line(eaveX, eaveY + fasciaFt - chordDropFt,
          wallX, heelY - chordDropFt, 1);
        line(innerX, roofBase + rise(innerX) - chordDropFt,
          breakX, roofBase + rise(breakX) - chordDropFt, 1);
        // Its two faces: outside on the wall, inside a chord in, each run
        // from what it lands on up to the top chord's underside.
        line(wallX, eaveY, wallX, heelY - chordDropFt, 1);
        line(innerX, roofBase + chordFt,
          innerX, roofBase + rise(innerX) - chordDropFt, 1);
      });
      // The tags sit on the near slope, the one whose eave and pitch the
      // garage's own rows are describing.
      const [near] = sides;
      const tagX = (cut + breakX) / 2;
      anchors.garagePitch = { x: tagX, y: roofBase + near.rise(tagX) + 0.5 };
      anchors.garageOverhang = { x: cut - overhangFt / 2, y: eaveY - 0.45 };
      anchors.garageFascia = { x: cut - overhangFt - 0.1,
        y: eaveY + fasciaFt / 2 };
      anchors.garageHeel = { x: cut, y: (eaveY + roofBase + near.rise(cut)) / 2 };
      anchors.garageCavity = { x: tagX,
        y: roofBase + (chordFt + near.rise(tagX) - chordDropFt) / 2 };
      // The drawing's right-hand edge is this roof's own eave now, not the
      // wall it springs from.
      roofEndX = houseFaceFt + overhangFt;
      // THE CUT RUNS THE WHOLE HEIGHT. Movie, 18 Sep: "the cut line should
      // extend to over the top of the roof". It used to stop at the room's
      // plate, on my reasoning that a roof drawn whole is not a roof that has
      // been cut -- the same mistake as drawing the peak. The cut is not a
      // statement about the roof; it is where this section was taken, and it
      // was taken through the building, roof included. So it clears the
      // higher of the two severed slopes by the same 4 1/4" the garage roof's
      // own break clears its high side by.
      topY = Math.max(...sides.map(side => roofBase + side.rise(breakX)));
      breakTopY = topY + 0.35;
    } else {
    rect(cut - overhangFt - 0.1, eaveY, 0.1, fasciaFt, 1.5);         // fascia
    line(cut - overhangFt, eaveY, cut, eaveY, 1);                    // soffit
    line(cut - overhangFt, eaveY + fasciaFt,
      breakX, roofBase + riseAt(breakX), 2);                         // top chord
    // THE HEEL SIDE CHORD, same member as the house eave's -- the SETTLED
    // RULING there (Movie, 17 Sep 2026) governs this joint too: a 3 1/2"
    // chord piece at the wall exterior connecting bottom and top chords,
    // drawn at chord weight, the top chord's underside OPEN across those
    // 3 1/2" so the side chord connects straight into the top chord -- no
    // line across the joint, and no internal webs (the truss designer's
    // part).
    line(cut - overhangFt, eaveY + fasciaFt - chordDropFt,
      cut, roofBase + riseAt(cut) - chordDropFt, 1);
    line(cut + chordFt, roofBase + riseAt(cut + chordFt) - chordDropFt,
      breakX, roofBase + riseAt(breakX) - chordDropFt, 1);
    line(cut, eaveY, cut, roofBase + riseAt(cut) - chordDropFt, 1);
    line(cut + chordFt, roofBase + chordFt,
      cut + chordFt, roofBase + riseAt(cut + chordFt) - chordDropFt, 1);
    // The level stretch: the same chord pair carried flat into the house.
    const flatY = roofBase + riseAt(breakX);
    // WHERE THE GARAGE ROOF ACTUALLY ENDS. Movie, 17 Sep: "the upper garage
    // roof that is cut off where it hits the ext wall (but no wall there) it
    // could continue until it is cut off by the top roof line of the house."
    //
    // Both chord lines used to stop dead at x = 0 because that is the shared
    // wall FACE -- but a face is not a wall above the house's top plate, and
    // on a bungalow the garage roof arrives better than a foot over it. What
    // is actually there is the house's own roof, climbing inward at its
    // pitch, and that is what cuts this one off.
    //
    // A HEIGHT DECIDES, NOT A BUILD TYPE. Below the house plate there IS wall
    // and the line still stops at the face, which is a 2 STOREY with nothing
    // further asked of it. Above the plate it runs on to where the house's
    // roof plane stands at that same height, clamped to the house's own cut
    // so it can never outrun the drawing. The top chord and its underside
    // meet that plane at different x, and the gap between the two is what
    // draws the raked end the junction really has.
    //
    // THE HEEL IS THE ROOF AT THE WALL. roofHeelIn is fascia plus the rise
    // across the overhang, which is exactly the house roof's height over its
    // plate at x = 0 -- so the plane is plate + heel, sloping at pitch:12,
    // and nothing here re-derives an eave that buildWallSection already owns.
    const house = g.houseRoof;
    const intoHouseAt = y => {
      if (!house || y <= house.plateFt) return 0;
      const slope = house.pitch / 12;
      if (!(slope > 0)) return 0;
      const x = (y - (house.plateFt + house.heelIn / 12)) / slope;
      return Math.max(0, Math.min(x, house.cutFt));
    };
    roofEndX = Math.max(intoHouseAt(flatY), intoHouseAt(flatY - chordFt));
    line(breakX, flatY, intoHouseAt(flatY), flatY, 2);
    line(breakX, flatY - chordFt, intoHouseAt(flatY - chordFt), flatY - chordFt, 1);
    topY = flatY;
    breakTopY = flatY + 0.35;
    if (!g.roomOver) {
      anchors.garageCavity = { x: cut * 0.42,
        y: plateY + (chordFt + riseAt(cut * 0.42) - chordFt) / 2 };
    }
    anchors.garagePitch = { x: cut * 0.55,
      y: roofBase + riseAt(cut * 0.55) + 0.5 };
    anchors.garageOverhang = { x: cut - overhangFt / 2, y: eaveY - 0.45 };
    anchors.garageFascia = { x: cut - overhangFt - 0.1,
      y: eaveY + fasciaFt / 2 };
    anchors.garageHeel = { x: cut, y: (eaveY + roofBase + riseAt(cut)) / 2 };
    }
    // ONE BREAK, through everything the cut goes through at this station:
    // roof, wall cavity, beam or frost wall, footing. Movie, 17 Sep: "on the
    // ATTACHED GARAGE there are 2 cut lines, please delete one of those" --
    // the same ruling the house's far eave got, now applied here.
    //
    // It was a DOUBLE break, 0.35 ft apart, which is the textbook way to say
    // "a slice has been taken out here". Nothing is drawn in that 4 1/4"
    // gap -- the pitched stretch ends on the line and the level stretch
    // starts on it -- so the second line was saying a slice was removed that
    // never existed, and at this scale it simply read as two cuts. One line,
    // and the two stretches meet on it.
    const breakBot = g.houseFootingTopFt - g.footingDepthIn / 12 - 0.3;
    parts.push({ kind: 'break', x: breakX, y1: breakBot, y2: breakTopY });

    // THE END WALL. The far face at `cut` is the garage's own outside --
    // the run is drawn whole now, so this is a real wall standing on the
    // sill, not a break.
    line(cut, sillY, cut, eaveY, 2);
    line(cut + GARAGE_STUD_FT, sillY, cut + GARAGE_STUD_FT, plateY, 1.5);

    // TOP AT THE BEAM'S UNDERSIDE, because the beam is cast on the pile --
    // "where is the top of the pile" / at the beam. The previous version
    // started it 4" up inside the beam and drew it dotted, as something
    // behind the cut rather than something the cut goes through.
    //
    // BOTTOM ON THE HOUSE FOOTING LINE, by Movie's instruction and his own
    // caveat: "draw the bottom of the pile in line with the bottom of the
    // footing (although its actually alot further)". A real pile is drilled
    // to a depth the soils report gives, which is off this page -- so this
    // end is a drawing convention, not a dimension, and carries no label.
    //
    // A FROST WALL HAS NO PILE. It bears on its own footing -- that is what
    // choosing it means -- so the shaft only draws under a grade beam.
    //
    // AND IT IS POURED, SO IT IS HATCHED. Movie, 16 Sep, filling the shaft in
    // green over the drawing: as two thin lines it read as a stray rather
    // than as a member, because everything else down there -- beam, footing,
    // wall -- is a closed band and this was not. Hatch is what section-cut
    // concrete gets, and it is the one thing here that says the cut goes
    // THROUGH the pile rather than past it.
    // AT LEAST TWO FEET OF SHAFT. Movie, 18 Sep: "extend the piles about 2 ft
    // down before cutting them off". The old bottom was the house's footing
    // line alone -- Movie, 16 Sep, "draw the bottom of the pile in line with
    // the bottom of the footing (although its actually alot further)" -- which
    // is deep and right under a basement, and eight inches of stub under a
    // house that is itself on a grade beam, because then there is no footing
    // for it to reach. The deeper of the two, so the old case is untouched.
    const pileBot = Math.min(g.houseFootingTopFt - g.footingDepthIn / 12,
      fdnBot - HOUSE_PILE_SHOWN_FT);
    if (!frostWall) {
      // THE CORNERS, AND ONLY THE CORNERS. Movie, 17 Sep, on what the section
      // should draw: "on the corners only", "(will show 2)".
      //
      // The real beam carries piles at every corner and then evenly between
      // them -- under 8 ft where it can, 10 ft at the outside, never closer
      // than 4 ft -- but THAT LAYOUT IS A PLAN'S JOB, not a section's. This
      // section is one cut across the garage; the intermediate piles it used
      // to step out at a fixed 8 ft were a guess at where a plan would put
      // them, drawn as fact.
      //
      // AND THEN ONE OF THE TWO CORNERS LOST ITS PILE. Movie, 18 Sep, looking
      // at the drawing: "why is there an extra pile beside the footing?",
      // then "that pile beside the foundation wouldn't be there it needs min
      // 4'6 from footing." The garage's house-end corner sits hard against
      // the house's own foundation, so a shaft there would be drilled through
      // the ground the footing bears on. The beam spans past that corner and
      // lands on the next pile along, which is out past this cut.
      //
      // ASKED OF THE DISTANCE, NOT OF THE CORNER, so a garage that ever
      // stands clear of the house keeps its pile. Against a frost wall next
      // door there is no shaft at all, which the branch above already says.
      //
      // Whole piles, not the old half-at-the-break: that convention retired
      // with the break itself, so each draws both faces, its conventional
      // bottom, and its hatch. And 12" of shaft, centred on the wall it
      // carries -- 2" proud of each face of an 8" beam.
      const proudFt = pileProudFt(g.thicknessIn);
      const pileW = PILE_DIAMETER_IN / 12;
      // The far corner always has one: it stands in open ground.
      const spans = [[cut - proudFt, cut - proudFt + pileW]];
      // The house-end corner is measured rather than assumed. Both in the
      // shared coordinate, where 0 is the wall face and positive runs into
      // the house: the footing's garage-side edge, and the face of the shaft
      // that would sit nearest it. On the ordinary build the two OVERLAP --
      // a 20" footing under an 8" wall reaches 6" onto the garage side and
      // the shaft stands 2" proud the other way -- so the clear distance
      // comes out negative, nowhere near the 4'-6" a pile needs, and no shaft
      // draws. A garage that ever stood clear of the house would keep its
      // pile without this line being touched.
      const footEdgeFt = fdnFt / 2 - (g.footingWidthIn ?? 0) / 24;
      if (footEdgeFt - proudFt >= PILE_CLEAR_OF_FOOTING_FT) {
        spans.push([proudFt - pileW, proudFt]);
      }
      spans.forEach(([x0, x1]) => {
        line(x0, fdnBot, x0, pileBot, 1.5);
        line(x1, fdnBot, x1, pileBot, 1.5);
        line(x0, pileBot, x1, pileBot, 1.5);
        hatch(x0, pileBot, pileW, fdnBot - pileBot);
      });
      anchors.garagePile = { x: cut - proudFt + pileW / 2, y: (fdnBot + pileBot) / 2 };
      // 4" void form under the beam, BETWEEN the piles: the beam is cast on
      // it and the form crushes, so heaving soil lifts nothing. It stops at
      // every pile, because the beam bears ON the pile there -- a form
      // carried through would draw the beam sitting on crushable board at
      // the points it is meant to be held up.
      let from = cut - proudFt;
      const voidY = fdnBot - VOID_FORM_IN / 12;
      spans.concat([[0, 0]]).forEach(([x0, x1]) => {
        if (x0 > from) {
          rect(from, voidY, x0 - from, VOID_FORM_IN / 12, 1);
          hatch(from, voidY, x0 - from, VOID_FORM_IN / 12);
        }
        from = Math.max(from, x1);
      });
      anchors.garageVoidForm = { x: cut * 0.6, y: fdnBot - VOID_FORM_IN / 24 };
    }

    return {
      parts,
      anchors,
      extents: {
        minX: cut - overhangFt - 1.3,
        // The shared wall face, or as far past it as the roof ran before the
        // house's own roof cut it off. The house's extents carry on from
        // here either way, and the two together are one drawing.
        maxX: Math.max(0, roofEndX),
        minY: pileBot - 1.1,
        maxY: topY + 1.1,
      },
    };
  };

  // ONE VERTICAL MAPPING ACROSS SEVERAL CANVASES.
  //
  // The house and its garage are drawn on separate canvases so each can carry
  // its own schedule, but they are one section: an elevation has to land on
  // the same pixel row in both, or the garage's offset -- the whole point of
  // it being free vertically -- reads as a drawing error instead of a height.
  // So the scale and the y origin are computed once across every section and
  // handed to each paint call.
  //
  // The scale is the SMALLEST that fits them all: each canvas must hold its
  // own width, and the tallest section must fit the shared height. Taking the
  // largest, or each canvas's own fit, is what makes two drawings that agree
  // about feet disagree about pixels.
  // Movie's mockup, 4 Sep: the house and its garage are ONE section. A single
  // wall stack, with the garage's floor, beam and roof dying into it -- not
  // two drawings placed side by side. The first build put them on separate
  // canvases, which made the junction impossible to draw honestly: the garage
  // grew a wall of its own a few inches from the house's, because there was
  // nowhere for one wall to belong to both.
  //
  // They already share an origin -- x = 0 is the house's exterior wall face
  // for both builders, y = 0 is MAIN FL -- so the union of their extents is a
  // real drawing, not a montage. This returns ONE mapping: shared scale,
  // shared minX, shared minY.
  const sectionView = entries => {
    const ex = entries.map(e => e.section.extents);
    const minX = Math.min(...ex.map(e => e.minX));
    const maxX = Math.max(...ex.map(e => e.maxX));
    const minY = Math.min(...ex.map(e => e.minY));
    const maxY = Math.max(...ex.map(e => e.maxY));
    const canvas = entries[0].canvas;
    return {
      minX, minY,
      span: maxX - minX,
      scale: Math.min(canvas.width / (maxX - minX), canvas.height / (maxY - minY)),
    };
  };

  // Fit the section into the canvas, paint it, and hand back each anchor in
  // CANVAS pixels so the page can park the matching input beside its part.
  //
  // `view` is OPTIONAL and omitting it is the old behaviour exactly -- fit
  // this section to this canvas alone. A single drawing has nothing to line
  // up with, and a caller that passes nothing should not silently get a
  // different picture than it got before.
  // `align` decides where the leftover width goes: 0 packs the drawing
  // left, 1 right, 0.5 centres it. The garage is pushed RIGHT and the house
  // LEFT so the two meet at the shared wall face -- they are one building
  // shown in two canvases, and a gap down the middle would say they are two.
  const paintSection = (canvas, section, view, align = 0.5, clear = true) => {
    const ctx = canvas.getContext('2d');
    const { extents } = section;
    const w = canvas.width, h = canvas.height;
    const scale = view ? view.scale
      : Math.min(w / (extents.maxX - extents.minX), h / (extents.maxY - extents.minY));
    const baseY = view ? view.minY : extents.minY;
    // Under a shared view every section is placed from the SAME origin, so
    // the garage lands where it belongs against the house rather than being
    // fitted to its own box. `align` only spends the leftover width of the
    // whole drawing, once.
    const baseX = view ? view.minX : extents.minX;
    const span = view ? view.span : (extents.maxX - extents.minX);
    const slack = view ? (w - span * scale) * align : 0;
    const X = x => (x - baseX) * scale + slack;
    const Y = y => h - (y - baseY) * scale;
    if (clear) ctx.clearRect(0, 0, w, h);
    // THE SECTION IS DRAWN IN THE PAGE'S OWN INK. This was the literal
    // #1d1f20 -- correct on a white page and invisible on a night one, which
    // is the whole defect a palette exists to stop. `color` is inherited, and
    // PROJECT's body sets it to var(--ink-primary), so the skin reaches the
    // canvas with no argument to thread through eleven call sites. The
    // literal stays as the fallback for a canvas painted before the tokens
    // land, the same shape render-2d.js uses for its env colours.
    ctx.strokeStyle = getComputedStyle(canvas).color || '#1d1f20';
    ctx.lineJoin = 'miter';
    section.parts.forEach(part => {
      ctx.lineWidth = part.weight || 1.5;
      if (part.kind === 'line') {
        ctx.beginPath(); ctx.moveTo(X(part.x1), Y(part.y1)); ctx.lineTo(X(part.x2), Y(part.y2)); ctx.stroke();
      } else if (part.kind === 'rect') {
        ctx.strokeRect(X(part.x), Y(part.y + part.h), part.w * scale, part.h * scale);
      } else if (part.kind === 'hatch') {
        // Diagonals at a FIXED SCREEN PITCH, clipped to the region. Pitch in
        // feet would space out as the drawing zooms and close up as it
        // shrinks, so a pile would go from hatched to solid black on a small
        // canvas -- which is how hatch usually ruins a section. 45 degrees
        // and one weight, because this says "cut concrete" and nothing else.
        const x0 = X(part.x);
        const y0 = Y(part.y + part.h);
        const bw = part.w * scale;
        const bh = part.h * scale;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, y0, bw, bh);
        ctx.clip();
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        for (let d = -bh; d < bw + bh; d += HATCH_PITCH_PX) {
          ctx.moveTo(x0 + d, y0 + bh);
          ctx.lineTo(x0 + d + bh, y0);
        }
        ctx.stroke();
        ctx.restore();
      } else if (part.kind === 'dashed') {
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(X(part.x1), Y(part.y1));
        ctx.lineTo(X(part.x2), Y(part.y2));
        ctx.stroke();
        ctx.restore();
      } else if (part.kind === 'grade') {
        // THE DRAWING PLUS A TAIL, not the whole canvas. It has to cross both
        // sections -- grade does not stop where a building starts -- but it
        // was running the full canvas width, which set the page's width from
        // a dashed line rather than from anything drawn. Movie: "could delete
        // some grade line width there". The tail is what makes it read as
        // continuing past the section rather than stopping at it.
        const tail = 14;
        const from = view ? slack - tail : 0;
        const to = view ? slack + span * scale + tail : w;
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.max(0, from), Y(part.y));
        ctx.lineTo(Math.min(w, to), Y(part.y));
        ctx.stroke();
        ctx.restore();
      } else if (part.kind === 'break') {
        // The section's cut edge — a drafting break line with a mid jog.
        const midY = (part.y1 + part.y2) / 2;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(X(part.x), Y(part.y1));
        ctx.lineTo(X(part.x), Y(midY - 0.3));
        ctx.lineTo(X(part.x + 0.3), Y(midY - 0.1));
        ctx.lineTo(X(part.x - 0.3), Y(midY + 0.1));
        ctx.lineTo(X(part.x), Y(midY + 0.3));
        ctx.lineTo(X(part.x), Y(part.y2));
        ctx.stroke();
      }
    });
    const anchors = Object.fromEntries(Object.entries(section.anchors)
      .map(([key, at]) => [key, { x: X(at.x), y: Y(at.y) }]));
    return { anchors, scale };
  };

  // Several sections, ONE canvas, one coordinate system: the view is computed
  // across all of them, the canvas is cleared once, and each is painted into
  // the same mapping. Painting them one at a time with paintSection would have
  // the second clear the first -- which is the kind of thing that looks like a
  // painter bug and is really an argument default.
  const paintSections = (canvas, sections, align = 0.5) => {
    const view = sectionView(sections.map(section => ({ section, canvas })));
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    const anchors = {};
    sections.forEach(section => {
      Object.assign(anchors, paintSection(canvas, section, view, align, false).anchors);
    });
    // The view goes back with the anchors so the page can put labels against
    // the DRAWING's edges rather than the canvas's -- the two are not the same
    // once the canvas is wider than the section needs.
    return { anchors, scale: view.scale, view };
  };

  window.DraftProjectPage = Object.freeze({
    ZONE_ROWS,
    CUT_DEPTH_FT,
    ROOF_CHORD_IN,
    SPLIT_TYPES,
    SPLIT_WALL_FT,
    ROOF_HEEL_MIN_IN,
    ROOF_HEEL_MAX_IN,
    roofHeelInBand,
    DETACHED_BEAM_ABOVE_GRADE_IN,
    DETACHED_SLAB_ABOVE_GRADE_IN,
    // Exported so section-table-harness.js can hold this file's copies of
    // cut-view.js's numbers against the originals. The 32" is the pair that
    // already drifted once, under two different names.
    GARAGE_DEPTH_FT,
    garageSlabFallIn,
    GARAGE_EDGE_DEPTH_IN,
    GARAGE_FROST_WALL_IN,
    GARAGE_FROST_FOOTING_WIDTH_IN,
    GARAGE_FROST_FOOTING_DEPTH_IN,
    GARAGE_GRADE_BEAM_IN,
    HOUSE_GRADE_BEAM_MIN_IN,
    PILE_DIAMETER_IN,
    GRADE_BEAM_THICKNESS_IN,
    GARAGE_SILL_BELOW_HOUSE_FT,
    GARAGE_SLAB_BELOW_CONCRETE_IN,
    GARAGE_WALL_FT,
    ATTACHED_GARAGE_WALL_FT,
    OPENING_HEAD_DROP_IN,
    GARAGE_DOOR_HEIGHT_IN,
    GRADE_MIN_BELOW_CONCRETE_IN,
    GRADE_BELOW_CONCRETE_IN,
    FOUNDATION_ATTACHMENTS,
    ATTACHMENT_LABEL,
    LADDER_DEPTHS_IN,
    DEFAULT_LADDER_DEPTH_IN,
    ladderDepthIn,
    LADDER_WIDTH_IN,
    SECTION_TABLE_ROWS,
    SECTION_TABLE_ITEMS,
    SECTION_TABLE_DEFAULTS,
    GARAGE_FOUNDATIONS,
    GARAGE_FOUNDATION_LABEL,
    VOID_FORM_IN,
    STUD_LENGTHS_IN,
    HALF_STUD_IN,
    PLATE_STACK_IN,
    get SILL_PLATE_IN() { return sillPlateIn(); },
    wallHeightFtFromStud,
    studInFromWallHeightFt,
    roofHeelIn,
    buildWallSection,
    buildFarEaveSection,
    buildGarageSection,
    buildDetachedGarageSection,
    buildDetachedFarEaveSection,
    detachedConcreteAboveGradeIn,
    detachedFoundationDepthFt,
    buildDetachedFoundationDetail,
    buildDetachedFoundationRow,
    paintSections,
  });
})();
}
