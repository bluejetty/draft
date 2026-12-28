// SHELL BARS -- the markup every page of the shop wears.
//
// THE OTHER HALF OF shell-bars.css. That file made Movie's guarantee true of
// the STYLING -- "it will guarantee to be same style if i change one all will
// change right" -- and this one makes it true of the MARKUP. Sharing one
// without the other leaves a page free to grow a different bar that happens
// to be painted the same.
//
// WHO WEARS THEM: MODEL, PROJECT, Construction Layout, SPECS, and REAL ESTATE
// PLANS and ESTIMATES when they exist. Two of those are not built yet and are
// designed for anyway, because the cost of a new page taking the shell has to
// stay at two tags and a mount call.
//
// MOUNTED IN PLACE, SYNCHRONOUSLY, and that is the whole trick. Each call
// writes its markup where the calling <script> stands, so the DOM is built at
// the same point in parse order the inline markup occupied. Nothing races,
// nothing flashes, and the 243 spec files that reach for these 61 data-*
// hooks find them exactly when they find them today. A module that mounted on
// DOMContentLoaded would have been a behaviour change wearing a refactor's
// clothes.
//
// WHAT THE PAGE SUPPLIES AND WHAT THIS OWNS. The bar owns the FURNITURE; the
// page owns what the furniture DOES. The seam showed up in three places at
// once and it is the same seam each time:
//
//   the BONE      one button, four verbs. MODEL builds the house from the
//                 outline, PROJECT builds the chosen type, Construction
//                 Layout and REAL ESTATE print a plan or make a PDF, and
//                 ESTIMATES may not want one at all ("everything should
//                 update automatically there"). So `bone: false` mounts the
//                 bar without it, and the press is the page's.
//   the SKIN      applySkin() on MODEL does five things and THREE of them are
//                 MODEL's -- paintBonePress, paintSignBoard, paint. The
//                 switch, the aria-pressed marking and the localStorage write
//                 are the bar's; what to repaint afterwards is the page's.
//   the INSTRUMENTS  mounted only by pages that draw. Movie: Construction
//                 Layout wants them, "we may need to draw sometimes";
//                 PROJECT and SPECS do not.
//
// THE PAGE ROW IS DATA, NOT MARKUP, and that is a change from what it
// replaced. It was six hand-written entries in MODEL.html, which meant the
// map of the job lived on one page and every other page would have needed its
// own copy with a different chip marked "you are here". PAGES below is that
// list once. Adding REAL ESTATE PLANS is a line of data and every bar in the
// shop gains it.

if (!window.DraftShellBars) {
(() => {

  // THE MAP OF THE JOB, in Movie's order (15 Sep), and it already names all
  // six pages he has asked for. Two are DOWN rather than absent, which is the
  // row's oldest rule: "the row is the map of the job, and a map with two
  // towns missing teaches the drafter a shape that is wrong." Each says what
  // it will be when it is built.
  //
  // `row` is which end of the bottom bar it sits at. The real-estate pages stay
  // LEFT with MODEL (Movie, 15 Sep) because they are drawings OF the model
  // rather than a sheet off it -- the marketing plan, not a set the site
  // builds from. Which held when there was one of them and holds for both: on
  // 27 Sep it split into EXT. FINISH, where the house is clad, and REAL ESTATE
  // PLAN, where the plans are laid out for a listing.
  const PAGES = Object.freeze([
    Object.freeze({ id: 'project', row: 'page', label: 'PROJECT',
      href: './PROJECT.html', extra: ' data-project-corner-bl',
      title: 'The project: every drawing in this job',
      here: 'The project \u2014 you are here' }),
    // BUILT, 27 Sep, so the chip is a door rather than a grey seat. It was
    // DOWN from the day this table was written -- the row's oldest rule is
    // that it is the map of the job and a map with two towns missing teaches
    // a shape that is wrong -- and this is the other half of that promise
    // being kept: the page arrived and the row cost one line.
    //
    // AND IT BECAME TWO TOWNS THE SAME DAY. The page that arrived carried the
    // elevations, the finishes on them, and a tab holding a blank real-estate
    // sheet. Movie, looking at it: *"i should change the name of this from
    // REAL ESTATE PLAN - make another area on the bottom left menes between
    // 'MODEL' right here and 'REAL ESTATE PLAN' insert tab -> 'EXT. FINISH'
    // and make this area that name"*, then *"the REAL ESTATE PLAN area will be
    // similar to the CONSTRUCTION layout but we will present the drawings in a
    // different way"*.
    //
    // WHICH IS TWO JOBS AND NOT ONE. Cladding a house is a thing you DO to the
    // model; a real-estate plan is a SHEET the model prints onto, and its
    // neighbour in that trade is Construction Layout rather than the elevation
    // workspace. So the chip split in two and the order is his: EXT. FINISH
    // between MODEL and REAL ESTATE PLAN.
    // THE BONEYARD, between MODEL and EXT. FINISH (Movie, 1 Oct): the house's
    // bones as a 3D wireframe -- one loop per floor and one for the roof. Its
    // NAME FOLLOWS THE SKIN: BONEYARD on RUFF, WIREFRAME on ROUGH. The chip
    // is written with the skin already applied (palette runs in the head), and
    // wireSkin renames it when the skin is switched.
    Object.freeze({ id: 'boneyard', row: 'page', label: 'BONEYARD', labelRough: 'WIREFRAME',
      href: './BONEYARD.html',
      title: 'BONEYARD \u2014 the bones of the house, one loop per floor, in 3D',
      here: 'The boneyard \u2014 you are here' }),
    Object.freeze({ id: 'ext-finish', row: 'page', label: 'EXT. FINISH',
      href: './EXTFINISH.html',
      title: 'EXT. FINISH \u2014 the elevations, and the finishes on them',
      here: 'The exterior finishes \u2014 you are here' }),
    // MODEL LAST IN ITS ROW (Movie, 17 Oct): "on the bottom left area where
    // it says PROJECT MODEL WIREFRAME EXT FINISH can you put MODEL at the
    // right of that EXT FINISH like this PROJECT WIREFRAME EXT FINISH
    // MODEL". The notes above that place the boneyard and the finishes
    // "between MODEL and ..." describe the row as it was when each arrived;
    // the order now is his, with the door he uses most at the row's end,
    // nearest the middle of the bar.
    Object.freeze({ id: 'model', row: 'page', label: 'MODEL',
      href: './MODEL.html',
      title: 'The model: where the house is drawn',
      here: 'The model \u2014 you are here' }),
    // AND IT MOVED TO THE RIGHT ROW (Movie, 1 Oct): "the REAL ESTATE LAYOUT
    // tab is on the right side at bottom (to the left of CONSTRUCTION
    // LAYOUT)" -- beside the other sheet that prints, as the split above
    // argued it belonged.
    Object.freeze({ id: 'real-estate', row: 'sheet', label: 'REAL ESTATE PLAN',
      href: './REALESTATEPLAN.html',
      title: 'REAL ESTATE PLAN \u2014 the plans laid out the way a listing shows them',
      here: 'The real estate plan \u2014 you are here' }),
    Object.freeze({ id: 'construction', row: 'sheet', label: 'CONSTRUCTION LAYOUT',
      href: './LAYOUT.html',
      title: 'The construction layout: the sheet that goes to site',
      here: 'The construction layout \u2014 you are here' }),
    Object.freeze({ id: 'specs', row: 'sheet', label: 'SPECIFICATIONS',
      href: './SPECS.html',
      title: 'The specifications for this house',
      here: 'The specifications \u2014 you are here' }),
    // BUILT (Movie, 23 Oct: "i guess we should start the ESTIMATION area" --
    // "will be easier to estimate directly from the file rather than from the
    // PDF"): the quantities off this drawing, under the spec's numbers.
    Object.freeze({ id: 'estimates', row: 'sheet', label: 'ESTIMATES',
      href: './ESTIMATES.html',
      title: 'ESTIMATES \u2014 the quantities off this model, in the specification\u2019s order, with your prices',
      here: 'The estimates \u2014 you are here' }),
  ]);

  // ── THE PAGE'S OWN BUTTONS IN THE BOTTOM BAR ──────────────────────────
  // NORTH shows its arrow pointing the way construction north is set; the
  // page repaints it (DraftNorth.iconSvg) once it has read the drawing.
  // HOUSE ROTATE is the chip that lived in MODEL's top strip, moved down here
  // at half again its size. Its id and data hook are kept, so every caller
  // and test that pressed it presses it here.
  const BAR_TOOLS = Object.freeze({
    north: '  <button type="button" id="bar-north" class="bar-tool" data-north-button\n'
      + '    title="NORTH \u2014 construction north and true north" aria-label="North arrows">'
      + '<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"'
      + ' aria-hidden="true"><path d="M8 13 V5"></path><path d="M8 2 L10.4 6.2 L5.6 6.2 Z" fill="currentColor"></path>'
      + '<text x="12.6" y="14.6" font-size="5" fill="currentColor" stroke="none">N</text></svg></button>\n',
    rotate: '    <!-- ── TURN THE HOUSE A QUARTER ──────────────────────────────────────\n         Movie, 27 Sep: "can we add a HOUSE ROTATE function (maybe in\n         instruments panel top on the right side. make a little monopoly style\n         house with a rotation around around the outside of it. Make it rotate\n         the actual model space so the E1 E2 etc all rotate. make the rotations\n         90degrees don\'t allow in between", and on why: "this will allow them\n         to rotate a house 90 degress depending on length of house so it fits\n         on the layout pages nicer".\n\n         ONE BUTTON, NOT TWO. Four presses is back where you started, so a\n         second button turning the other way saves at most one press and costs\n         a permanent second control on a strip that is already full. If he\n         wants the other way round it is one line.\n\n         DRAWN IN PATHS like every other chip here: a gable and a box, which\n         is the monopoly house, and three quarters of a ring with a head on it\n         going clockwise -- the way the press turns. An arrow that went the\n         other way would be a control lying about itself. -->\n    <button type="button" id="strip-rotate" class="bar-tool bar-tool-big" data-mode-rotate\n      title="TURN THE HOUSE — a quarter turn clockwise; the elevations turn with it and E1 stays the front">\n      <svg width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">\n        <path d="M4.6 9.2 L8 6.3 L11.4 9.2"></path>\n        <path d="M5.8 9.2 V12.3 H10.2 V9.2"></path>\n        <path d="M2.7 7.6 A6.3 6.3 0 0 1 13.3 7.6" stroke-width="1"></path>\n        <path d="M11.9 6.2 L13.5 7.8 L11.9 9" stroke-width="1"></path>\n      </svg>\n    </button>\n',
  });

  // A chip is a LINK to a page you can go to, a SPAN for the one you are on,
  // and a DISABLED BUTTON for one that does not exist yet. Three elements
  // rather than three classes, because that is what each thing IS -- and it
  // is the shape the row already had.
  const skinLabel = entry => (entry.labelRough
    && document.documentElement.getAttribute('data-theme') === 'rough'
    ? entry.labelRough : entry.label);
  const chip = (entry, current) => {
    const attrs = `data-page="${entry.id}"${entry.extra || ''}`
      + (entry.labelRough ? ` data-label-ruff="${entry.label}" data-label-rough="${entry.labelRough}"` : '');
    entry = { ...entry, label: skinLabel(entry) };
    if (entry.id === current) {
      return `  <span ${attrs} aria-current="page"\n`
        + `    title="${entry.here || entry.title}">${entry.label}</span>`;
    }
    if (!entry.href) {
      return `  <button type="button" ${attrs} disabled\n`
        + `    title="${entry.title}">${entry.label}</button>`;
    }
    return `  <a ${attrs} href="${entry.href}"\n`
      + `    title="${entry.title}">${entry.label}</a>`;
  };
  const rowOf = (which, current) => PAGES.filter(p => p.row === which)
    .map(p => chip(p, current)).join('\n');

  // A CHIP NAMED FOR THE SKIN FOLLOWS IT. Every page switches skins through
  // DraftPalette.apply, which sets <html data-theme>; MODEL does it with its
  // own switch rather than wireSkin, so the rename listens to the attribute
  // and not to any one page's code.
  let skinLabelsWatched = false;
  const watchSkinLabels = () => {
    if (skinLabelsWatched || typeof MutationObserver === 'undefined') return;
    skinLabelsWatched = true;
    const rename = () => {
      const rough = document.documentElement.getAttribute('data-theme') === 'rough';
      document.querySelectorAll('[data-label-rough]').forEach(el => {
        const want = rough ? el.dataset.labelRough : el.dataset.labelRuff;
        if (el.textContent !== want) el.textContent = want;
      });
    };
    new MutationObserver(rename).observe(document.documentElement,
      { attributes: true, attributeFilter: ['data-theme'] });
  };

  // THE COUNT USED TO STAND HERE, to the left of STATUS READOUT (Movie, 19
  // Sep: "lets put it on lower left (2nd row from bottom to the left of
  // 'STATUS READOUT'"). It went down one row on 25 Sep -- see FOOTLANE -- so
  // this row is the readout tab alone again, which is what it was before the
  // count had anywhere to live.
  const READOUT = `<div id="lower-left" data-lower-left>
  <button id="readout-tab" type="button" data-readout-tab
    aria-expanded="false" aria-controls="readout"
    title="The page's own counts: what is drawn on this level, and what the drawing holds">STATUS READOUT</button>
</div>
<div id="readout" hidden>
  <!-- THE COUNTS GO IN THEIR OWN SPAN so the close button survives them: the
       readout is rewritten by innerHTML on every paint, and a child of the
       panel itself would be wiped by the first repaint after it opened. -->
  <span id="readout-text">loading…</span>
  <button id="readout-close" type="button" data-readout-close
    aria-label="Close the status readout" title="Close">×</button>
</div>`;
  const TOPHEAD = `<div id="strip" data-instrument-strip>
  <!-- THE SETTINGS CORNER, first on the bar: the two profile pages. SETTINGS
       and STANDARDS are PAGES on this side of the shop (SETTINGS.html,
       STANDARDS.html), where MODEL.dc.html opens them as dialogs -- the page
       row already teaches that a place you go is a link, and a modal that
       only links onward would be a door in front of a door. -->
  <div id="settings-corner" data-settings-corner>
    <!-- THE ROUGH DRAFTER LOGO, left of the settings stack (Movie, 12 Oct: "we
         need a ROUGH DRAFTER logo which links back to the ENTRY area page, put
         it to the left of the SETTINGS / STANDARDS button up top"). -->
    <a id="home-logo" data-home-logo href="./"
      title="ROUGH DRAFTER — back to the entry page" aria-label="Rough Drafter — entry page"><img
      src="assets/rough-drafter-logo.png" alt="" width="26" height="26" /></a>
    <div id="settings-stack">
      <a data-page="settings" href="./SETTINGS.html"
        title="Keyboard and layer settings">SETTINGS</a>
      <a data-page="standards" href="./STANDARDS.html"
        title="Company standard layers, names and print rules">STANDARDS</a>
    </div>
  </div>
  <!-- UNITS, THE SECOND STACK (Movie, 15 Sep): "put IMPERIAL (and then under a
       second button) METRIC - and shade in the one being used".

       THIS REPLACES A DC RULING RATHER THAN IGNORING IT. MODEL.dc.html
       (:435-442) made units ONE button naming the unit in force because its
       two stacked buttons, at a 44px touch target, OVERLAPPED -- METRIC ate
       every tap aimed at IMPERIAL. The failure was the hit boxes, not the
       stacking: these two are the settings stack's own 9px rows, the shape
       already standing beside them without that fault. What kept the ruling
       honest was a measurement, so what replaces it carries one --
       model-html-shell's "a tap aimed at a stacked button lands on that
       button" sends a tap at each button's own CENTRE COORDINATE and asserts
       the boxes never overlap, which is the exact check the old corner would
       have failed. It measures all three of the bar's stacks, the settings
       rows this argument leans on included.

       THIS CITATION WAS WRONG WHEN THE STACK SHIPPED. It named
       model-html-topbar, which is about house families and holds no hit test
       of any kind, so the ruling was overturned on the strength of a
       measurement nobody had taken. The check named here exists and is
       mutation-gated by proto/units-stack-mutants.js -- a claim of coverage
       is the one kind of comment that can be checked by reading it. -->
  <div id="units-corner" data-units-corner data-switch-home>
    <div class="stack">
      <button type="button" data-units="imperial" aria-pressed="true"
        title="Read this drawing in feet and inches">IMPERIAL</button>
      <button type="button" data-units="metric" aria-pressed="false"
        title="Read this drawing in metres">METRIC</button>
    </div>
  </div>
<!-- THE MODE CORNER (§7b): HOW THE DRAWING IS LOOKED AT. Carried whole out
     of the foot strip -- same buttons, same data-* attributes, same listeners.
     THE BOARD LAMP (TOY / DRAFTING) STOOD HERE UNTIL 9 NOV 2026, when Movie
     took TOY MODE out of the program altogether: "it causes more problems".
     The square-and-whole-foot feel TOY gave is the T-SQUARE and the 1 FT
     light on the strip now, lit by default and one press to turn off. -->
<div id="mode-corner" data-mode-corner data-switch-home>
  <!-- HOW THE SHEET IS LOOKED AT, BACK BESIDE THE UNITS. Movie, 17 Sep: "put
       NIGHT DAY up beside IMPERIAL METRIC (and change the style to match the
       IMPERIAL METRIC (UP DOWN not SIDE SIDE), and put the RUFF / ROUGH to the
       left of NIGHT DAY before the last one which will be TOY DRAFTING", then
       "make them the same style as up top style".
    
       SO THE BAR NOW READS AS STACKED PAIRS: units, finish, mode.
       They were sent downstairs on 15 Sep on the argument that a switch is not
       an instrument -- which is still true, and is now answered by the shape
       instead of the distance: pairs built to one pattern read as one
       family of "which way am I looking at this", and the strip's instruments
       are chips, not stacks. Nothing about what they DO moved; same data-*
       attributes, same listeners, same aria-pressed shading.
    
       THE ORDER IS HIS, LEFT TO RIGHT: IMPERIAL/METRIC (already there), then
       RUFF/ROUGH, then NIGHT/DAY, and TOY/DRAFTING last. -->
  <span class="set stack" data-theme-switch>
    <button type="button" data-theme="ruff" aria-pressed="false">RUFF</button>
    <button type="button" data-theme="rough" aria-pressed="false">ROUGH</button>
  </span>
  <span class="set stack" data-mode-switch>
    <button type="button" data-skin-mode="night" aria-pressed="false">NIGHT</button>
    <button type="button" data-skin-mode="day" aria-pressed="false">DAY</button>
  </span>
</div>
<!-- RUFF/ROUGH AND NIGHT/DAY CAME BACK (Movie, 17 Sep) and now stand in the
     mode corner above, stacked like the units and the board. They went down
     on 15 Sep because a switch is not an instrument; that is still true, and
     the strip still carries instruments only -- what changed is that the
     argument is now made by the SHAPE. Four stacked pairs in one corner, all
     built to the unit rows, read as one family; a chip on the strip reads as
     a tool. Distance was the cruder way to say the same thing, and it cost
     the two switches their kinship with the units pair, which is the control
     they are most like. -->
  <div class="grow"></div>`;
  const INSTRUMENTS = `  <div id="strip-center" data-strip-center>
   <span class="strip-half strip-half-left">
    <span class="chip dormant" data-mode-compass title="COMPASS — not built on this page yet">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
        <path d="M8 2 L3.5 13.5 M8 2 L12.5 13.5"></path>
        <circle cx="8" cy="2.5" r="1.2" stroke-width="0.9"></circle>
        <path d="M4.5 11 A7 7 0 0 0 11.5 11" stroke-width="0.9"></path>
      </svg>
    </span>
    <span class="chip dormant" data-mode-triangle title="TRIANGLE set square — not built on this page yet">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
        <path d="M2.5 13.5 L13.5 13.5 L2.5 2.5 Z"></path>
        <path d="M5 11.5 L8.5 11.5 L5 8 Z" stroke-width="0.9"></path>
      </svg>
    </span>
    <!-- THE ICON IS UNTOUCHED. Movie, 5 Sep, looking at this exact drawing:
         "the icon looks nice keep that for sure". A curved ferrule over four
         bristles, the same two paths it has had since it was dimmed in. Only
         the colour moves between empty and loaded, and the load's name sits
         beside it -- so the brush always says what it is about to do before
         the drafter does it, which is the whole defence against the usual
         armed-tool surprise. -->
    <button type="button" id="strip-brush" class="chip" data-mode-brush
      title="DRAFTING BRUSH — press a thing to pick its properties up, then press another of the same kind to give them to it">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
        <path d="M2.5 8.5 Q8 5 13.5 8.5 L13.5 10.5 Q8 7 2.5 10.5 Z"></path>
        <path d="M4 10.7 V12.6 M6.5 9.6 V11.8 M9.5 9.6 V11.8 M12 10.7 V12.6" stroke-width="0.9"></path>
      </svg>
      <span id="strip-brush-load" class="num" data-brush-load></span>
    </button>

    <button type="button" id="strip-ruler" class="chip" data-mode-ruler
      title="RULER — measure between two points without drawing anything">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
        <rect x="1.5" y="6" width="13" height="5"></rect>
        <path d="M4.5 6 V8.2 M7.5 6 V8.2 M10.5 6 V8.2 M13 6 V8.2" stroke-width="0.9"></path>
      </svg>
    </button>

    <span id="strip-len" class="num" data-model-len></span>
    <span id="strip-ang" class="num" data-model-ang></span>

    <span id="strip-length-box">
      <span>LENGTH</span>
      <input id="frozen-length" data-frozen-length type="text" disabled
        placeholder="—" aria-label="Frozen length" autocomplete="off" />
    </span>
   </span>

    <!-- THE CENTRE LINE (Movie, 16 Sep): "a dividing line between the length
         and angle box and center that line perfectly (centered on the bone
         below)". It is the sheet's spine -- the two halves of the bar are
         equal grid columns, so the rule stands on the window's centre line
         and the bone stands on the same one. Decoration, not a control, so
         it carries no label and no press. -->
    <span id="strip-divide" aria-hidden="true"></span>

   <span class="strip-half strip-half-right">

    <!-- THE ANGLE BOX IS THE LENGTH BOX'S TWIN, and deliberately so: a
         drafter who can type 12'-6" should be able to type 30° for the same
         reason, and one instrument reading a number the drafter cannot set is
         half a tool. It lives beside the protractor because the protractor is
         where the number is read. -->
    <span id="strip-angle-box">
      <input id="frozen-angle" data-frozen-angle type="text" disabled
        placeholder="—" aria-label="Frozen angle" autocomplete="off" />
      <button type="button" id="strip-angle-word" data-angle-word
        title="ANGLE — lit, the run holds the typed angle (0 east, 90 north) until a new angle, the T-square or the protractor; clear the box to swing free">ANGLE</button>
    </span>

    <button type="button" id="strip-protractor" class="chip" data-mode-protractor
      title="PROTRACTOR — reads the angle of the run in hand; lit, it holds the run to the typed ANGLE">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
        <path d="M2 12.5 A6 6 0 0 1 14 12.5 Z"></path>
        <path d="M8 12.5 L11.6 8.3" stroke-width="0.9"></path>
        <path d="M4.2 9.9 L5.1 10.8 M8 6.5 V7.9 M11.8 9.9 L10.9 10.8" stroke-width="0.9"></path>
      </svg>
      <span id="strip-protractor-angle" data-protractor-angle>—</span>
    </button>
    <!-- THE PROTRACTOR'S STEP (Movie, 17 Oct: "it should be clickable and can
         change it to 30 degree increments, or back to 45"). Pressed, it flips
         45 / 30 and lights the protractor. -->
    <button type="button" id="strip-protractor-step" class="chip" data-protractor-step
      title="PROTRACTOR STEP — 45° or 30°; press to change it">45°</button>

    <button type="button" id="strip-tsquare" class="chip" data-mode-tsquare
      title="T-SQUARE (T) — holds what is drawn or moved square to the sheet. Or hold SHIFT for square while it is held; with the T-square down, SHIFT frees it.">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
        <path d="M1 3 H15"></path>
        <path d="M8 3 V15"></path>
        <path d="M8 6.5 H10.5 M8 9.5 H10.5 M8 12.5 H10.5" stroke-width="0.9"></path>
      </svg>
    </button>

    <!-- A SQUARE TILE WITH 1' IN IT. Movie, 20 Sep: "you know that toy 'to
         the foot' thing, we should make a features that can turn that on and
         off. maybe just a square tile that has a 1' in it for the dashboard
         light".

         THE SWITCH WAS ALREADY HERE and he did not know it, which is the
         whole report. footOn, its store and the guard that keeps it off TOY
         have all worked since the FOOT LIGHT order landed -- what nobody
         could read was the GLYPH, a scale triangle that says "mountain" to
         anyone who has not been told. A control whose picture does not name
         it is a control that is not there.

         DRAWN IN PATHS, not <text>, because every other chip in this strip is
         paths and an 8px glyph rendered as type goes soft at the sizes the
         strip actually runs at. The square is the tile, the upright with its
         flag is the 1, and the tick is the foot mark. -->
    <button type="button" id="strip-scale" class="chip" data-mode-scale
      title="FOOT — every point and every drag lands on the whole foot">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
        <rect x="1.5" y="1.5" width="13" height="13" rx="1"></rect>
        <!-- One of three, by the step picked in #foot-pop: 1', 6" or 1". -->
        <g data-foot-glyph="12">
          <path d="M6.6 4.8 V11.2" stroke-width="1.2"></path>
          <path d="M5.1 6.1 L6.6 4.8" stroke-width="1.2"></path>
          <path d="M9.7 4.8 L10.6 7.1" stroke-width="1.1"></path>
        </g>
        <g data-foot-glyph="6" style="display:none">
          <path d="M7.4 4.8 C5.4 5.4 4.5 7.2 4.5 9.2 A1.9 1.9 0 1 0 6.4 7.4 C5.4 7.4 4.7 8 4.5 9" stroke-width="1.2"></path>
          <path d="M10 4.8 V7.1 M12 4.8 V7.1" stroke-width="1.1"></path>
        </g>
        <g data-foot-glyph="1" style="display:none">
          <path d="M6.2 4.8 V11.2 M4.7 6.1 L6.2 4.8" stroke-width="1.2"></path>
          <path d="M9.2 4.8 V7.1 M11.2 4.8 V7.1" stroke-width="1.1"></path>
        </g>
      </svg>
    </button>
    <!-- SNAP AND TRACK, on by default (Movie, 17 Oct): "make those 2 features
         that we can turn on and off in the Instrument pannel" -- "make one a
         glowing node like a star with a ring around it, and make the other one
         a cross with the beam ... at 3/4 height of the cross". SNAP lands a
         point on a node near it; TRACK lands it on the cross lines square to
         a node, "so i can easily connect back to a node perpendicular". -->
    <button type="button" id="strip-snap" class="chip" data-mode-snap
      title="SNAP — a point near a wall or line end lands exactly on it">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true">
        <circle cx="8" cy="8" r="6.3"></circle>
        <path d="M8 3.6 L9.1 6.6 L12.2 6.7 L9.7 8.6 L10.6 11.6 L8 9.8 L5.4 11.6 L6.3 8.6 L3.8 6.7 L6.9 6.6 Z" fill="currentColor" stroke-width="0.6"></path>
      </svg>
    </button>
    <button type="button" id="strip-track" class="chip" data-mode-track
      title="TRACK — the cross lines square to a node; a point near one lands on it">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
        <path d="M8 1.5 V14.5"></path>
        <path d="M3.5 4.75 H12.5"></path>
      </svg>
    </button>
    <!-- UNDERLAY (jb, 13 Nov: "lets combine the PHOTO TRACE and HOLOGRAM
         buttons and make them a right click to see the 3 options" ... "if
         they just click it it will offer them to open all items, if they
         select one certain type only show them that type to open" ... "use
         the monopoly house" for the picture). ONE chip where PHOTO and
         HOLOGRAM stood: a press opens the UNDERLAY card with every kind on
         it -- the level's photos, a DXF / DWG to trace, the holograms -- and
         OPEN ANY FILE, which reads the kind off the file. A right-click is
         the short way: a three-line menu, PHOTO / TRACE / HOLOGRAM, and the
         card shows that kind alone. Lit while photos are on or a hologram is
         loaded. The old chips' ids and data-mode names live on as the menu's
         lines (MODEL.html #underlay-menu), so every spec that pressed them
         still finds them. 25 Nov (jb): hover or press now drops a pop-up of
         two icon buttons, UNDERLAY (photo, PDF, DXF / DWG) and HOLOGRAM,
         instead of the card with every kind (MODEL.html #underlay-pop). -->
    <button type="button" id="strip-underlay" class="chip" data-mode-underlay aria-pressed="false"
      title="UNDERLAY — photos, PDFs, DXF / DWG and holograms under this level. Hover or press for UNDERLAY or HOLOGRAM; right-click for one kind">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" stroke="none" aria-hidden="true">
        <path d="M1.5 8.6 L8 2.4 L14.5 8.6 V14.5 H1.5 Z"></path>
        <rect x="10.6" y="3.2" width="1.9" height="3.4"></rect>
      </svg>
    </button>
    <!-- THE TURTLE LAMP (Movie, 10 Nov: "a little turtle illuminated thing
         that turn green when he connects and is black otherwise ... put the
         turtle light up on the main panel"). It stands where the ERASING
         SHIELD's dormant chip did -- the one instrument that was never
         built. Green when the TURTLE table on the NOTES pad comes home;
         pressed, it opens the pad on TURTLE. -->
    <button type="button" id="strip-turtle" class="chip turtle" data-turtle-lamp-chip
      title="TURTLE — green when the turtle path on the NOTES pad comes home to its start; press to open the pad">
      <svg width="17" height="13" viewBox="0 0 18 14" fill="currentColor" stroke="none" aria-hidden="true">
        <ellipse cx="8" cy="7.5" rx="6" ry="4.2"></ellipse>
        <circle cx="15" cy="6.2" r="2"></circle>
        <rect x="3" y="10.5" width="2.2" height="3" rx="0.8"></rect><rect x="10.5" y="10.5" width="2.2" height="3" rx="0.8"></rect>
        <path d="M2.2 6.8 L0.2 5.8 L1.4 7.9 Z"></path>
      </svg>
    </button>
   </span>
  </div>`;
  const TOPTAIL = `
  <div class="grow"></div>
<!-- THE FILE ROW (§1): WHAT THE FILE IS. NEW · OPEN · SAVE · SAVE AS · the
     extension, after MODEL.dc.html:573-590. SAVE carries the status word
     itself -- see the stylesheet note. The picker chooses what the GENERATED
     NAME ends in and nothing else: every one of the four is plain JSON, which
     is why OPEN takes all four without asking which it was given. -->
<div id="file-row" data-file-row>
  <button id="file-new" type="button" data-file-new title="Start an empty drawing">NEW</button>
  <button id="file-open" type="button" data-file-open title="Open a drawing file">OPEN</button>
  <input id="file-input" type="file" data-file-input hidden
    accept=".json,.draft,.model,.plan,.zip,application/json,application/zip" />
  <!-- SAVE MOVED OUT OF THE TOP-LEFT BAR, not out of the shell: the right tab
       once landed on top of this button and every spec that pressed SAVE
       timed out, so where it sits is measured, not chosen. The pairwise
       chrome check is what keeps it that way. -->
  <button id="save" type="button" data-model-save data-save-status disabled>SAVE</button>
  <button id="file-save-as" type="button" data-file-save-as disabled
    title="Save, and download a copy under a name you pick">SAVE AS</button>
  <select id="file-ext" data-file-ext aria-label="File extension for the saved copy">
    <option value="draft" selected>.draft</option>
    <option value="json">.json</option>
    <option value="model">.model</option>
    <option value="plan">.plan</option>
  </select>
</div>
<!-- PRINTSCREEN, and it is NOT a print of the drawing. There is no print path
     on this page on purpose: a sheet's scale and title block live on the
     layout, and a second renderer here would be a second thing the city could
     be handed. What this makes is a PRESENTATION -- three screen grabs for a
     client to look at -- and every page says NOT TO SCALE above the logo so it
     can never be walked into a builder's office as a drawing.

     IN THE TOP-RIGHT CORNER, RIGHT OF THE FILE ROW (Movie, 16 Sep: "move the
     PRINTSCREEN BUTTON fully to the RIGHT in upper corner to RIGHT of the save
     stuff"). It started left of the instruments, which put a button that makes
     PAPER in among the ones that measure -- and paper is what the file row is
     about. So it ends the file row rather than beginning the instruments. -->
  <button type="button" id="printscreen" data-printscreen
    title="Three pages to show a client — this view, the whole plan, and the views rail. Not to scale.">PRINTSCREEN</button>
</div>`;
  const BOTHEAD = `<div id="house-strip" data-house-strip>
<!-- THE PAGE ROW (§7b), now a TENANT OF THE BOTTOM BAR rather than a bar of
     its own (Movie, 15 Sep: "move the PROJECT, MODEL, LAYOUT, SPECS etc down
     to the darker bar"). The pages in the order Movie listed them -- seven
     now, since EXT. FINISH and REAL ESTATE PLAN split on 27 Sep. SIX EXIST.
     ESTIMATES does not, and it is DOWN rather than absent for the same reason
     a dormant chip is on the strip: the row is the map of the job, and a map
     with a town missing teaches the drafter a shape that is wrong. It says
     what it will be when it is built.

     INSIDE the strip, not floating above it, because two fixed bars stacked
     a few pixels apart is the arrangement that put the build bar on SAVE. A
     flex child cannot leave its parent. -->`;
  // THE PRESS IS BORN WEARING THE SKIN'S OWN ARTWORK. It used to be written
  // with the red bone and paintBone swapped the blue house in at boot, so a
  // ROUGH page showed a bone for the length of its own load (10 Nov 2026:
  // "it flashes the RUFFDRAFTER site really quick"). Every page applies the
  // skin in its head before this module runs, so <html data-theme> is in
  // hand when the bar is written; paintBone is still what moves it later.
  const BONE_ART = Object.freeze({
    ruff: Object.freeze({ src: './assets/bone-red.png', lit: null,
      label: 'BONE', balanceTop: '74%' }),
    rough: Object.freeze({ src: './assets/house-blue-off.png',
      lit: './assets/house-blue-on.png', label: 'HOUSE', balanceTop: '50%' }),
  });
  const BONE = () => {
    const theme = document.documentElement.getAttribute('data-theme');
    const art = BONE_ART[theme] || BONE_ART.ruff;
    return `    <button id="bone" type="button" data-bone-press aria-controls="drivethru"
      aria-expanded="false"
      title="Gruff's drive-thru: pick a house type, then build it"><img
        data-bone-art
        src="${art.src}"
        alt="" /><span id="bone-balance" data-bone-balance
        aria-hidden="true"></span><span class="said">${art.label}</span></button>
`;
  };
  // THE TRIO, WITH OR WITHOUT THE BONE IN THE MIDDLE OF IT. Movie, 14 Oct:
  // "those arrow can be placed on the PROJECT and REAL ESTATE PLANS,
  // CONSTRUCTION PLANS but instead of going up and down levels, go up and
  // down on the stack of pages in the layouts, or in the project area, cycle
  // through each HOUSE TYPE selection", and "for specs can scroll through the
  // content sections".
  //
  // SO THE ARROWS ARE NOT THE BONE'S, which is what `bone: false` used to
  // make them: that option dropped the whole middle of the bar, so SPECS and
  // REAL ESTATE PLAN -- the two pages that ask for no drive-thru -- had
  // nowhere for an arrow to stand. A bone-less page now gets the trio with
  // the middle left out, which is still two arrows centred on the sheet's
  // axis because they are one size and the box is centred, not the bone.
  //
  // THE ARROWS SAY NOTHING ABOUT LEVELS HERE. They ship hidden and titleless
  // and the page that mounts them says what a step means -- stepper() below
  // writes both titles -- because the four pages mean four different things
  // by it and a shared default would be wrong on three of them.
  const trio = withBone => `    <div id="dt-trio" data-drivethru-trio>
    <button id="trio-up" type="button" data-trio-up hidden>&#9650;</button>
${withBone ? BONE() : ''}    <button id="trio-down" type="button" data-trio-down hidden>&#9660;</button>
    </div>
`;
  // THE MIDDLE OF A BONE-LESS BAR is the trio alone -- not the verbs beside
  // it. UNDO, DELETE, COPY and PASTE are MODEL's, hidden everywhere else, and
  // mounting four more ids on a page that never unhides them is four chances
  // for an id to collide with one the page already owns.
  const BOTQUIET = `  <div class="grow"></div>
  <div id="dt-bar" data-drivethru-bar>
${trio(false)}  </div>`;
  // AND A PAGE OF ITS OWN VERBS gets the box MODEL's stand in, empty, for the
  // page to fill (BONEYARD's BREAK and UNDO, Movie 27 Oct: "a similar
  // location as we have it for model space"). Only the box: the ids inside
  // are the page's.
  //
  // WITH THE BONE BETWEEN THE ARROWS when the page asks for it (jb, 4 Dec
  // 2026, on WIREFRAME: "can we add the bone and the 2 arrows to go up and
  // down level on each side. might have to move LOCKED LEVEL button to right
  // side of it"). So the box has a twin on the RIGHT of the trio,
  // #dt-verbs-right, seated by seatFootRight() in the gap between the trio
  // and the sheet row, for the verb that would not fit on the left.
  const BOTQUIET_VERBS = withBone => `  <div class="grow"></div>
  <div id="dt-bar" data-drivethru-bar>
${trio(withBone)}    <div id="dt-verbs" data-foot-verbs></div>
    <div id="dt-verbs-right" data-foot-verbs-right></div>
  </div>`;
  // A FUNCTION, NOT A STRING: the bone inside reads the skin when the bar
  // is mounted, which is after the page's head applied it.
  const BOTMIDDLE = () => `  <div class="grow"></div>
  <!-- THE MIDDLE PAIR (Movie, 15 Sep): "2 buttons, the DRIVE-THRU MENU, and
       the BONE". Exactly two, because the sign rises over this spot and
       covers whatever is here -- anything else standing between them would
       go under the board with them and be unreachable mid-order. The build
       families went up onto the board itself; they ARE the menu. -->
  <div id="dt-bar" data-drivethru-bar>
    <!-- ONE PRESS IN THE MIDDLE (Movie, 16 Sep): "in bottom center lets
         remove the two house buttons and keep the BONE button just go to the
         drivethru". The drive-thru press and the OUTLINE press were two ways
         to the same board, and the bone is the third -- so the bone is the
         one that stays, and a drafter who wants to draw the outline himself
         reaches for the OUTLINE command rather than a second button under the
         board. It stands on the sheet's centre line, the same axis the
         instrument rule above it stands on. -->
    <!-- UP, BONE, DOWN -- one trio on one line (Movie, 14 Oct): "can you put
         the UP arrow to the left of the bone and DOWN arrow to the right, and
         also bring them so they are centered at same location up/down with
         the BONE/HOUSE button so they all line up (UP / BONE / DOWN)", and
         "(make it look symetrical makes it more appealling".
         THE TRIO IS WHAT STANDS ON THE AXIS NOW, not the bone alone -- which
         keeps the bone on that axis all the same, because the two arrows are
         the same size and sit one either side of it. The old arrangement had
         both arrows to the bone's RIGHT, between it and UNDO. -->
${trio(true)}
    <!-- ONE DELETE FOR EVERYTHING SELECTED (§7a), where there were two verbs
         for one of the types. It rides with the pair rather than with the
         places, because it is a verb. -->
    <!-- UNDO, ON SCREEN (audit C4). Ctrl+Z was the only way back, and an
         iPad has no Ctrl key. A verb, so it rides with DELETE. NAMED FOR
         MODEL, not plain "undo": LAYOUT carries this bar too and has its
         own [data-undo] in its status strip, which a second one here would
         shadow. Pages other than MODEL never unhide it. -->
    <!-- UP AND DOWN A STOREY (Movie, 12 Oct): "id like UP and DOWN arrows and
         when they are pressed the LEVEL goes either to the next one up or the
         next one down", marked at this end of the foot strip.
         NAMED FOR MODEL and hidden here, exactly like UNDO beside them and for
         the same reason: LAYOUT and PROJECT carry this bar too and have no
         levels to step through, so the pair stays out of their way until the
         page that owns levels unhides it.
         UNDER THE SIGN WITH EVERYTHING ELSE HERE -- the drive-thru rises over
         this strip and covers the lot. That is right for these two: a drafter
         part-way through ordering a house is not changing storey.
         NOT VERBS, so they sit ahead of UNDO and DELETE rather than among
         them: these two move where you are standing and change nothing. -->
    <!-- THE VERBS STAND IN A BOX OF THEIR OWN (Movie, 14 Oct): "when the
         UNDO / COPY or other buttons show up in this location can we put them
         centered between the BONE and the RIGHT HAND Layout stuff", "vs how
         it is now: too close to the bone and also it should be centered
         UP/DOWN same as the bone please", on two of them at once: "when there
         are 2 center them both out with consideration for the larger area
         they cover", and then, having looked at both sides: "actually can
         these UNDO etc buttons go on the LEFT side of the bone, there is more
         space because the button text on that side isn't as long".
         ONE BOX, CENTRED AS A GROUP in the gap LEFT of the trio, so a second
         verb appearing widens it either way instead of pushing the first one
         along. Placed by seatFootVerbs() below, because the two edges it sits
         between -- the page row and the trio -- are measured, not known to
         the stylesheet. -->
    <div id="dt-verbs" data-foot-verbs>
    <button id="model-undo" type="button" data-model-undo hidden
      title="Undo the last change (Ctrl+Z)">UNDO</button>
    <button id="delete" type="button" data-delete hidden
      title="Delete what is selected">DELETE</button>
  <!-- COPY AND PASTE ACROSS WORKSPACES. Movie, 14 Sep: "copy and paste stuff
       in there that won't show on the plan (to save for later / reference)".
       What is held survives a change of level or shelf -- that outliving is
       the one genuinely new thing in the boneyard order, since DC's own copy
       is a single gesture inside one workspace.

       BESIDE DELETE, and they were NOT when this branch rebased. Resolving the
       MODEL.html conflict by hand put them after the drive-thru sign's frame
       but still INSIDE #drivethru -- so they inherited a shut modal's
       \`visibility:hidden\` and sat at y=1303, off the bottom of the sheet.
       Their \`hidden\` PROPERTY was false the whole time, which is why nothing
       reading the property noticed; model-boneyard caught it because it asks
       for real visibility, and it is the only reason this did not ship.

       HIDDEN WHEN THEY HAVE NOTHING TO DO, like DELETE beside them: a verb
       that looks live and does nothing is worse than a gap. -->
  <button id="copy" type="button" data-copy hidden
    title="Copy what is selected — paste it on any level or shelf">COPY</button>
  <button id="paste" type="button" data-paste hidden
    title="Paste the copy here, on whatever level or shelf is showing">PASTE</button>
  <!-- PASTE THIS LEVEL (jb, 25 Nov 2026): a copied column carries its whole
       stack, footing to top floor; PASTE (then reading ALL LEVELS) puts it
       all down, this one only the piece on the plan showing. Up only while a
       stack is held. -->
  <button id="paste-level" type="button" data-paste-level hidden
    title="Paste only the column on the plan showing, not the whole stack">PASTE THIS LEVEL</button>
  <!-- ROTATE (Movie, 18 Oct): "i also need a ROTATE command (for items that
       are selected like the stiarcase which i'd like to rotate 90)", down
       here "with the DEL COPY ROTATE commands in that lower area" -- and "i
       like how those little commands cover the other ones when they are
       active", so pressing it puts its own small row OVER the verbs until
       DONE. -->
  <!-- BREAK (Movie, 18 Oct): "can you place the BREAK command down near
       where UNDO COPY DELETE commands show up ... when the roof or other
       ASSEMBLIES are selected". A roof is cut in two across a line; an
       assembly is broken into its pieces. -->
  <button id="model-break" type="button" data-break hidden
    title="Cut the roof in two, or break the assembly into its pieces">BREAK</button>
  <button id="model-move" type="button" data-move hidden
    title="MOVE -- drag a roof edge, a node, or the whole roof">MOVE</button>
  <!-- WALL OFF (Movie, 18 Oct): "on the WC and the KITCHENS. when a user
       clicks on a wall and is offered the BREAK or MOVE it, can you also offer
       to TURN OFF that wall ... easier to use the HOUSE wall rather than the
       'WC wall". -->
  <button id="model-wall-off" type="button" data-wall-off hidden
    title="WALL OFF -- the house wall behind it serves instead: its fixtures move onto the house wall">WALL OFF</button>
  <button id="model-rotate" type="button" data-rotate hidden
    title="Turn what is selected about its centre">ROTATE</button>
  <span id="rotate-bar" data-rotate-bar hidden>
    <button type="button" data-rotate-by="-90" title="A quarter turn anticlockwise">&#x27F2; 90</button>
    <button type="button" data-rotate-by="90" title="A quarter turn clockwise">&#x27F3; 90</button>
    <button type="button" data-rotate-by="180" title="Half a turn">180</button>
    <input id="rotate-angle" type="text" data-rotate-angle inputmode="decimal" placeholder="DEG" aria-label="Turn by degrees, clockwise">
    <button type="button" data-rotate-done title="Put ROTATE down">DONE</button>
  </span>
  <!-- FLIP (Movie, 20 Oct): "i need another option down there for FLIP
       beside rotate and move". What is selected is mirrored about its own
       middle, left for right or top for bottom; its row stands over the
       verbs while it is up, as ROTATE's does. -->
  <button id="model-flip" type="button" data-flip hidden
    title="Mirror what is selected about its middle">FLIP</button>
  <span id="flip-bar" data-flip-bar hidden>
    <button type="button" data-flip-axis="x" title="Left for right">&#x21C6; L/R</button>
    <button type="button" data-flip-axis="z" title="Top for bottom">&#x21C5; U/D</button>
    <button type="button" data-flip-line title="Across a line you draw: press two points, as at 45 to go round a corner">&#x2921; LINE / 45&deg;</button>
    <button type="button" data-flip-done title="Put FLIP down">DONE</button>
  </span>
  <!-- ORDER (Movie, 6 Nov): "we should have a feature to bring a item, or
       group 'to the top' so it is seen over other items or lines". One verb,
       its row over the others while it is up, as FLIP's is: TO FRONT paints
       what is selected last of its kind, TO BACK first, and a click where
       things stack takes the one painted last. A LINE OR A SHAPE goes over
       the walls or under everything (jb, 27 Dec 2026), and NORMAL puts it back in its
       kind's own place. -->
  <button id="model-order" type="button" data-order hidden
    title="Bring what is selected to the front, or send it to the back">ORDER</button>
  <span id="order-bar" data-order-bar hidden>
    <button type="button" data-order-front title="A line or a shape: over the walls and fixtures. Anything else: over the others of its kind">TO FRONT</button>
    <button type="button" data-order-back title="A line or a shape: under everything. Anything else: under the others of its kind">TO BACK</button>
    <button type="button" data-order-normal title="A line or a shape back in its usual place, under the walls">NORMAL</button>
    <button type="button" data-order-done title="Put ORDER down">DONE</button>
  </span>
  <!-- RESCALE (Movie, 23 Oct): "click on the bg photo and resize it with a
       resize button in bottom left menu area" -- "RESCALE might be a better
       term" -- "with proportions locked and also without". A photo picked on
       the sheet gets handles: a corner keeps its proportions, a side
       stretches that way only. Its row stands over the verbs, as ROTATE's. -->
  <button id="model-rescale" type="button" data-rescale hidden
    title="Drag the picture's handles: a corner keeps its proportions, a side stretches one way">RESCALE</button>
  <span id="rescale-bar" data-rescale-bar hidden>
    <span data-rescale-hint>CORNER keeps proportions &middot; SIDE stretches one way</span>
    <button type="button" data-rescale-done title="Put RESCALE down">DONE</button>
  </span>
  <!-- THE CLASSIC EDITS' ROWS (jb, 9 Nov: "OFFSET, MIRROR, ROTATE, FILLET,
       ARRAY"). Each stands over the verbs while its tool is armed from the
       DRAFTING column, as ROTATE's row does, and holds the one or two
       numbers the gesture needs: a distance, a radius, an angle, a count.
       model/18-draft-commands.js reads them. -->
  <span id="offset-bar" data-offset-bar hidden>
    <span data-bar-hint>OFFSET</span>
    <input id="offset-dist" type="text" data-offset-dist inputmode="decimal" placeholder="DIST" aria-label="Offset distance">
    <span data-bar-hint data-offset-say>press the line, then the side</span>
  </span>
  <span id="mirror-bar" data-mirror-bar hidden>
    <span data-bar-hint>MIRROR</span>
    <button type="button" data-mirror-keep aria-pressed="true" title="Keep the original and make a mirrored copy; off, the original is mirrored in place">KEEP ORIGINAL</button>
    <span data-bar-hint data-mirror-say>press two points on the mirror line</span>
  </span>
  <span id="turn-bar" data-turn-bar hidden>
    <span data-bar-hint>ROTATE</span>
    <input id="turn-angle" type="text" data-turn-angle inputmode="decimal" placeholder="DEG" aria-label="Turn by degrees, clockwise">
    <span data-bar-hint data-turn-say>press the centre of rotation</span>
  </span>
  <span id="fillet-bar" data-fillet-bar hidden>
    <span data-bar-hint>FILLET</span>
    <input id="fillet-radius" type="text" data-fillet-radius inputmode="decimal" placeholder="RADIUS" aria-label="Fillet radius, blank for a square corner">
    <span data-bar-hint data-fillet-say>press the first line, then the second</span>
  </span>
  <!-- THE LINE RUN'S BEND (jb, 11 Nov): STRAIGHT / ARC / 3-POINT ARC /
       CIRCLE while LINE is up, and CLOSE for the run in hand. The same
       choices the right click offers; 19-line-arcs.js reads them. -->
  <span id="line-bar" data-line-bar hidden>
    <button type="button" data-line-mode="straight" aria-pressed="true" title="Plain lines, as before">STRAIGHT</button>
    <button type="button" data-line-mode="arc" aria-pressed="false" title="The next press ends an arc that leaves the last piece smoothly">ARC</button>
    <button type="button" data-line-mode="arc3" aria-pressed="false" title="Press the arc's end, then the point it passes through">3-POINT ARC</button>
    <button type="button" data-line-mode="circle" aria-pressed="false" title="Press the centre, then the radius -- or type it">CIRCLE</button>
    <button type="button" data-line-close disabled title="Back to where the run began, and the run is done">CLOSE</button>
  </span>
  <span id="array-bar" data-array-bar hidden>
    <span data-bar-hint>ACROSS</span>
    <input id="array-cols" type="text" data-array-cols inputmode="numeric" placeholder="N" aria-label="Copies across" title="How many across, the original counted">
    <span data-bar-hint>&times;</span>
    <input id="array-dx" type="text" data-array-dx inputmode="decimal" placeholder="FT" aria-label="Spacing across" title="Centre to centre across; a minus runs it left">
    <span data-bar-hint>DOWN</span>
    <input id="array-rows" type="text" data-array-rows inputmode="numeric" placeholder="N" aria-label="Copies down" title="How many down, the original counted">
    <span data-bar-hint>&times;</span>
    <input id="array-dz" type="text" data-array-dz inputmode="decimal" placeholder="FT" aria-label="Spacing down" title="Centre to centre down; a minus runs it up">
    <button type="button" data-array-make title="Make the copies">MAKE</button>
  </span>
    </div>
  </div>
  <div class="grow"></div>`;
  // THE LOWEST ROW (Movie, 25 Sep): "move the '# VISITS' and the DATE/TIME
  // down below PROJECT / MODEL / REAL ESTATE / BONE / CONSTRUCTION / SPECTS /
  // etc. on the lowest row (where it will be covered with http:/addressess
  // (won't matter if these 2 items are covered from time to time".
  //
  // THE ROW HE IS ASKING FOR ALREADY EXISTED AS EMPTY SPACE. --browser-lane
  // is the 24px hem at the foot of this bar, held clear so a browser's link
  // preview lands on the bar's own panel colour instead of on a nav chip --
  // and with nothing in it the bar reads as one row of chips with a band of
  // dead paint under it. His two quiet readings are exactly what a lane like
  // that is for: a count and a clock are the only things on the page a
  // drafter can afford to have covered for as long as his pointer sits on a
  // link, which is the licence the parenthesis gives.
  //
  // ABSOLUTE, BECAUSE THE LANE IS PADDING. #house-strip is a flex row and the
  // lane is its padding-bottom, so a flex child cannot reach it; `bottom:0`
  // on an absolutely positioned child resolves against the PADDING box, which
  // puts this exactly on the lane. #dt-bar's comment in shell-bars.css
  // records the same fact from the other side -- it is the reason that one
  // says `bottom:var(--browser-lane)` rather than `bottom:0`.
  //
  // TWO NAMED SLOTS AND NO PAGE NAMES. The count's home moved here out of
  // #lower-left, so every page carrying this bar gets it in the lane without
  // the module learning which page it is on; the note beside it is for
  // whatever a page has to say quietly at the foot, and MODEL fills it with
  // the clock. A page that wants the count somewhere else still gets its way,
  // because traffic-counter.js takes the FIRST [data-visit-counter-home] in
  // the document and a page's own markup is parsed before it calls this --
  // which is how Construction Layout keeps the count on its own strip.
  const FOOTLANE = `  <div id="foot-lane" data-foot-lane>
    <span data-visit-counter-home></span>
    <span data-foot-note></span>
  </div>`;
  const BOTTAIL = FOOTLANE + `
</div>`;

  // ── THE CLOCK IS THE BAR'S, NOT THE DRAWING PAGE'S ────────────────
  //
  // Movie, 20 Sep, asking for it: *"can you put in there the current time and
  // date of where the person is (timezonewise)"*. It was written into
  // MODEL.html, which was the only page that had a corner for it then. On
  // 27 Sep, on the new Real Estate page: *"i just noticed the date time doesn't
  // show on the bottom right on this page"*.
  //
  // WHICH IS THE SOCKET-WITHOUT-THE-LAMP FAILURE AGAIN, and this file already
  // carries the note recording the first one: `[data-visit-counter-home]` went
  // into the lane with the CSS to hide it while empty, and MODEL -- the page
  // the whole change was for -- never loaded the module that fills it. A slot
  // every page gets and one page fills is a slot that is empty on every page
  // somebody adds later, and nothing goes red for it, because an empty slot is
  // `display:none` by design.
  //
  // SO IT MOUNTS ITSELF FROM HERE. FOOTLANE's own comment argues for exactly
  // this and stopped one tenant short: *"TWO NAMED SLOTS AND NO PAGE NAMES"*,
  // and then named MODEL as the page that fills the note. The clock is the
  // same on every page carrying this bar, so it belongs beside the skin switch
  // in the list of things that are the BAR'S and not the page's.
  //
  // A PAGE CAN STILL HAVE THE SLOT FOR SOMETHING ELSE: this fills
  // [data-foot-note] only if nothing is in it, so a page that writes its own
  // quiet reading at the foot keeps it.
  //
  // TO THE MINUTE, NOT THE SECOND -- drawing-format.js ruled on this for the
  // save name, and a seconds field in the corner of a page somebody draws on
  // all day is motion where the drawing should be the only thing moving.
  const mountClock = () => {
    const slot = document.querySelector('[data-foot-note]');
    if (!slot || slot.firstChild) return;
    const el = document.createElement('div');
    el.id = 'clock';
    el.setAttribute('data-local-clock', '');
    slot.appendChild(el);

    let day, clock;
    try {
      day = new Intl.DateTimeFormat(undefined,
        { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
      clock = new Intl.DateTimeFormat(undefined,
        { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    } catch (error) {
      // FAIL SILENT, the visit counter's bargain at the other end of the lane.
      // A browser that cannot format a date leaves the slot empty, `:empty`
      // takes it out of the row, and the page is otherwise whole.
      return;
    }

    const write = () => {
      const now = new Date();
      el.textContent = day.format(now) + ' \u00b7 ' + clock.format(now);
    };
    // THE TICK IS AIMED AT THE MINUTE, not set to 60 seconds from now. A timer
    // counting sixty from whenever it last ran drifts later every hour and
    // eventually turns over half a minute after the minute does; this re-reads
    // the clock every tick, so it also writes the right time on the first tick
    // after a laptop wakes from lunch rather than counting on from its doze.
    // 250ms INSIDE the new minute rather than on its edge: a timer firing a
    // hair early would rewrite the minute that is ending and show it twice.
    const tick = () => {
      write();
      setTimeout(tick, 60000 - (Date.now() % 60000) + 250);
    };
    tick();
    // A BACKGROUND TAB'S TIMERS ARE THROTTLED, so the first thing a returning
    // drafter would read is however stale the throttle left it.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) write();
    });
  };
  const FILEGUARD = `<div id="file-guard" data-file-guard hidden>
  <div class="promote-card">
    <p data-file-guard-text>This drawing has unsaved edits.</p>
    <div class="promote-row">
      <button type="button" data-guard-save>Save first</button>
      <button type="button" data-guard-discard>Discard</button>
      <button type="button" data-guard-cancel>Cancel</button>
    </div>
    <!-- WHY SAVE FIRST WILL NOT SAVE, SAID WHERE SAVE FIRST IS. Movie, 13
         Oct: "i'm tryint to choose SAVE FIRST but nothing is happening" --
         with the corner banner reading BEING EDITED IN ANOTHER TAB at the
         same time. That banner was the whole answer, four hundred pixels
         away from the dialog he was looking at, so the press read as broken.
         "can we add a note to the popup located middle screen under the
         buttons that says the same message right underneath the buttons in
         the middle so the user sees what that is obvious".
         The SAME sentence, not a second wording of it, and it carries the
         same one press that resolves it. Hidden until the lease really is
         held elsewhere -- it is painted from holdsLease() beside the corner
         banner, so the two cannot disagree. -->
    <p data-guard-lease hidden>
      <span data-guard-lease-text>Being edited in another tab</span>
      <button type="button" data-guard-take-over>TAKE OVER</button>
    </p>
  </div>
</div>`;
  const SAVEAS = `<div id="save-as" data-save-as hidden>
  <div class="promote-card">
    <p>Save a copy as</p>
    <!-- THE PRICE, painted on open from the bone wallet (jb, 11 Nov 2026:
         a SAVE AS costs 1 bone; refused at 0). The plain SAVE is free. -->
    <p class="save-as-toll" data-save-as-toll></p>
    <!-- OWNER AND ADDRESS, put in the file name after the date, whichever are
         filled (jb, 18 Dec 2026). MODEL shows them and writes them to the
         PROJECT tab's OWNER and CIVIC ADDRESS; a page that does not wire
         them leaves them hidden. -->
    <div data-save-as-project-row hidden>
      <label class="save-as-project">OWNER
        <input id="save-as-owner" data-save-as-owner type="text" spellcheck="false" autocomplete="off"
          aria-label="Owner" placeholder="Owner or builder" /></label>
      <label class="save-as-project">ADDRESS
        <input id="save-as-address" data-save-as-address type="text" spellcheck="false" autocomplete="off"
          aria-label="Address" placeholder="Street address" /></label>
      <!-- THE JOB'S START DATE, for its FOLDER (jb, 18 Dec 2026): a page
           cannot make a folder, so the name is shown here to copy. -->
      <label class="save-as-project">STARTED
        <input id="save-as-start" data-save-as-start type="date" aria-label="Job start date" /></label>
      <p class="save-as-folder">FOLDER <code data-save-as-folder-name></code>
        <button type="button" id="save-as-folder-copy" data-save-as-folder-copy
          title="Copy this name, then make a folder with it and save the file into it">COPY</button></p>
    </div>
    <input id="save-as-name" data-save-as-name type="text" spellcheck="false"
      autocomplete="off" aria-label="File name" />
    <div class="promote-row">
      <button type="button" data-save-as-go>Save</button>
      <button type="button" data-save-as-cancel>Cancel</button>
    </div>
    <!-- SAVE AS ZIP (jb, 19 Nov 2026): one zip with the .draft at the top
         and folders for its holograms, underlays, logos and notes; 5 bones,
         refused at fewer. zip-bundle.js writes it. -->
    <p class="save-as-toll" data-save-zip-toll style="margin-top:14px"></p>
    <div class="promote-row">
      <button type="button" data-save-as-zip
        title="One zip: the drawing, plus folders of its holograms, underlay files, logos and notes">SAVE AS ZIP</button>
    </div>
  </div>
</div>`;

  // WHERE THE MARKUP LANDS. document.currentScript inside these functions is
  // the INLINE script that called them -- the module's own tag finished
  // executing long before -- so `beforebegin` puts the bar exactly where the
  // page asked for it, mid-parse.
  const put = markup => {
    const at = document.currentScript;
    if (!at) throw new Error('DraftShellBars: mount from an inline <script>, '
      + 'not from a deferred or async one -- the bar has to land where it is '
      + 'called, mid-parse, or the page it lands in is not the page the specs '
      + 'measured.');
    at.insertAdjacentHTML('beforebegin', markup);
  };

  // ── THE VERBS SIT IN THE GAP, NOT BESIDE THE BONE ─────────────────────
  //
  // Movie, 14 Oct: "when the UNDO / COPY or other buttons show up in this
  // location can we put them centered between the BONE and the RIGHT HAND
  // Layout stuff", "too close to the bone and also it should be centered
  // UP/DOWN same as the bone please", "when there are 2 center them both out
  // with consideration for the larger area they cover", and then, having
  // looked at the two sides: "actually can these UNDO etc buttons go on the
  // LEFT side of the bone, there is more space because the button text on
  // that side isn't as long".
  //
  // SO THE GAP IS THE LEFT ONE: between the page row (PROJECT · MODEL ·
  // BONEYARD · EXT. FINISH) and the trio. He is right about the room -- the
  // sheet row carries CONSTRUCTION LAYOUT and SPECIFICATIONS and runs much
  // further in from its end than the page row does from its own.
  //
  // MEASURED, BECAUSE NEITHER EDGE IS A NUMBER THE STYLESHEET HAS. The right
  // one is the trio, which is three buttons wide on MODEL and one on every
  // other page; the left one is the page row, whose width is its chips'
  // words. The old rule reserved a fixed padding off the bone and let the
  // verbs fall where they fell, to its right, which is the "too close" he
  // reported first.
  //
  // THE GROUP IS CENTRED, NOT EACH VERB. Two verbs widen the box either way
  // about the same middle rather than the second pushing the first along --
  // "with consideration for the larger area they cover".
  //
  // AND IT WILL NOT CLIMB OVER EITHER NEIGHBOUR. On a narrow window the gap
  // closes, and a group centred in a gap narrower than itself would sit on
  // the page row or on the trio. Clamped to a hair's margin off each edge,
  // and if the gap is narrower still the middle is the least-bad place left.
  const FOOT_VERB_MARGIN = 10;
  const seatFootVerbs = () => {
    const box = document.getElementById('dt-verbs');
    const trio = document.getElementById('dt-trio');
    const pages = document.getElementById('page-row');
    const bar = document.getElementById('dt-bar');
    if (!box || !trio || !pages || !bar) return;
    // NOTHING TO SEAT when every verb is hidden, which is every page but
    // MODEL and most of MODEL's own time. An empty box is still 0 wide, so
    // this is about not reading four rectangles sixty times a second.
    // WRITTEN ONLY WHEN IT CHANGES, which is not tidiness: `el.hidden = true`
    // calls setAttribute every time, and setAttribute records a mutation even
    // when the value it writes is the one already there. The observer below
    // watches this very attribute, so an unconditional write is an infinite
    // microtask loop -- MODEL froze mid-parse, before DOMContentLoaded, with
    // no error anywhere to say why.
    const live = [...box.children].some(el => !el.hidden);
    if (box.hidden !== !live) box.hidden = !live;
    if (!live) return;
    const barBox = bar.getBoundingClientRect();
    const trioBox = trio.getBoundingClientRect();
    const pageBox = pages.getBoundingClientRect();
    // CROWDED, THE VERBS DRAW IN. Six of them (DELETE COPY BREAK MOVE ROTATE
    // FLIP) at the full padding are near 390px wide against the 301px gap
    // at 1280, and the centring below then laid the row over the BONE,
    // which took the press meant for it. Measured at the full size first;
    // when that does not fit between the pages and the trio, the tight
    // styling (shell-bars.css) goes on in two stages -- less air, then a
    // smaller face, then (6 Nov, when ORDER made seven) a smaller face
    // still -- and the row is measured again after each. The attribute is
    // this function's alone, and the observer that calls it watches
    // `hidden`, not this, so there is nothing to loop.
    // NO TRIO ON THE BAR (a bone-less page whose arrows are hidden): the
    // middle of the sheet is the edge, where #dt-bar stands.
    const trioLeft = trioBox.width ? trioBox.left : barBox.left;
    const room = trioLeft - pageBox.right - 2 * FOOT_VERB_MARGIN;
    delete box.dataset.tight;
    let width = box.getBoundingClientRect().width;
    for (const stage of ['1', '2', '3']) {
      if (width <= room) break;
      box.dataset.tight = stage;
      width = box.getBoundingClientRect().width;
    }
    if (!width || !pageBox.width) return;
    const half = width / 2;
    const left = pageBox.right + FOOT_VERB_MARGIN + half;
    const right = trioLeft - FOOT_VERB_MARGIN - half;
    const middle = (pageBox.right + trioLeft) / 2;
    // AND WHEN EVEN THAT DOES NOT FIT, THE TRIO WINS: the row sits clear of
    // the BONE and runs over the pages' end instead. Centring it split the
    // overflow between the two, and half of it on the bone was the whole
    // of the press.
    const x = left > right ? right : Math.min(Math.max(middle, left), right);
    box.style.left = `${x - barBox.left}px`;
  };
  // THE RIGHT-HAND BOX (BONEYARD's LEVEL LOCK, jb 4 Dec 2026): the same
  // rule mirrored, centred in the gap between the trio's right edge and the
  // sheet row's left. Too narrow, it draws in like the left box; narrower
  // still, the trio wins again and the box sits hard against it, over the
  // start of the sheet row rather than on the bone.
  const seatFootRight = () => {
    const box = document.getElementById('dt-verbs-right');
    const trio = document.getElementById('dt-trio');
    const sheets = document.getElementById('sheet-row');
    const bar = document.getElementById('dt-bar');
    if (!box || !trio || !sheets || !bar) return;
    const live = [...box.children].some(el => !el.hidden);
    if (box.hidden !== !live) box.hidden = !live;
    if (!live) return;
    const barBox = bar.getBoundingClientRect();
    const trioBox = trio.getBoundingClientRect();
    const sheetBox = sheets.getBoundingClientRect();
    const trioRight = trioBox.width ? trioBox.right : barBox.left;
    const room = sheetBox.left - trioRight - 2 * FOOT_VERB_MARGIN;
    delete box.dataset.tight;
    let width = box.getBoundingClientRect().width;
    // A FOURTH STAGE HERE: a button carrying data-short shows that word
    // instead (LEVEL LOCK reads LOCK), because at an iPad's 1024 the gap
    // right of the trio is narrower than the smallest LEVEL LOCK.
    for (const stage of ['1', '2', '3', '4']) {
      if (width <= room) break;
      box.dataset.tight = stage;
      width = box.getBoundingClientRect().width;
    }
    if (!width || !sheetBox.width) return;
    const half = width / 2;
    const left = trioRight + FOOT_VERB_MARGIN + half;
    const right = sheetBox.left - FOOT_VERB_MARGIN - half;
    const middle = (trioRight + sheetBox.left) / 2;
    const x = left > right ? left : Math.min(Math.max(middle, left), right);
    box.style.left = `${x - barBox.left}px`;
  };
  // THE BOX CHANGES WIDTH WITHOUT THE WINDOW MOVING: MODEL unhides DELETE the
  // moment something is selected and hides it again on Escape, and each of
  // those changes where the middle of the group is. Watching `hidden` on the
  // four buttons is watching exactly that, and costs nothing while nothing
  // moves -- a resize listener alone would leave the group off-centre for as
  // long as the drafter left the selection up.
  const watchFootVerbs = () => {
    const box = document.getElementById('dt-verbs');
    if (!box || box.dataset.seated) return;
    box.dataset.seated = '1';
    const seatBoth = () => { seatFootVerbs(); seatFootRight(); };
    seatBoth();
    if (typeof MutationObserver === 'function') {
      const watchHidden = new MutationObserver(() => seatBoth());
      [box, document.getElementById('dt-verbs-right')].forEach(el => {
        if (el) watchHidden.observe(el, { attributes: true, attributeFilter: ['hidden'], subtree: true });
      });
    }
    // AND BOTH EDGES MOVE WITHOUT THE WINDOW MOVING: the trio loses an arrow
    // at the ends of a list on the pages that step one, and the page row's
    // chips are written by the skin labels, so each edge is watched rather
    // than read once at mount.
    if (typeof ResizeObserver === 'function') {
      const watch = new ResizeObserver(() => seatBoth());
      [document.getElementById('page-row'), document.getElementById('dt-trio'),
        document.getElementById('sheet-row')]
        .forEach(el => { if (el) watch.observe(el); });
    }
    window.addEventListener('resize', seatBoth);
  };

  // ── THE TOP BAR SEATS ITSELF BY MEASURING, AND TAKES A SECOND ROW ─────
  //
  // jb, 6 Dec 2026, with the turtle lamp sitting on NEW so it read "EW":
  // "can we shift the top bar so stuff doesn't overlap like that, maybe a
  // 2nd row if we need it".
  //
  // THE OLD SEAT WAS A WIDTH, AND A WIDTH IS NOT A MEASUREMENT OF THIS BAR.
  // The instruments were centred on the sheet from 1440px up because on 16
  // Sep 1440 was where they cleared both corners. Then ONLINE joined the file
  // row, and a 1366 laptop at 90% browser zoom is a 1518px sheet -- over the
  // line, centred, and the cluster's right end on NEW. So the bar now asks
  // the question the width was standing in for, every time anything in it
  // changes size:
  //
  //   1. CENTRED, when the cluster centred on the sheet clears both corners.
  //   2. ONE ROW, in flow between the corners, when that fits.
  //   3. TWO ROWS when it does not: the corners keep the top row and the
  //      instruments take a row of their own under it, centred. On a phone
  //      the corners wrap too, so nothing is ever pushed off the sheet.
  //
  // --strip-h FOLLOWS THE BAR, so the sidebars, notes and OBJ / PROP tab all
  // step down under a two-row bar with nothing else told.
  const STRIP_ROW_H = 44;
  const STRIP_CLEAR = 10;   // the least gap left between cluster and corner
  const seatStrip = () => {
    const bar = document.getElementById('strip');
    if (!bar) return;
    const center = document.getElementById('strip-center');
    const root = document.documentElement;
    // MEASURED FROM THE PLAIN ONE-ROW BAR every time, so the answer depends on
    // what is in the bar and never on which way it was seated last.
    const hadH = root.style.getPropertyValue('--strip-h');
    bar.classList.remove('centred', 'two-row');
    // ONE ROW IS READ WITH THE LIVE READOUTS OUT (.strip-quiet): they fill
    // and empty on every stroke, and a bar that took a second row mid-run
    // would jump the sidebars under the drafter's pen. A run in hand reads
    // the same as an idle bar here, so the seat it gets never changes while
    // drawing.
    bar.classList.add('strip-quiet');
    let mode = bar.scrollWidth > bar.clientWidth + 1 ? 'two-row' : 'one-row';
    bar.classList.remove('strip-quiet');
    if (mode === 'one-row' && center) {
      const kids = [...bar.children].filter(el => el.offsetParent !== null
        && !el.classList.contains('grow'));
      const at = kids.indexOf(center);
      const leftEdge = Math.max(0, ...kids.slice(0, at)
        .map(el => el.getBoundingClientRect().right));
      const rightEdge = Math.min(bar.clientWidth, ...kids.slice(at + 1)
        .map(el => el.getBoundingClientRect().left));
      // MEASURED WITH A LENGTH IN THE BOX. The readouts beside LENGTH and
      // ANGLE are empty until a run is in hand, and a centred cluster grows
      // both ways when they fill -- which is how it reached NEW in the first
      // place. .strip-measure gives them their filled width for the reading.
      bar.classList.add('centred', 'strip-measure');
      const c = center.getBoundingClientRect();
      // THE CLUSTER'S INK, not its box: the box is deaf (pointer-events) and
      // wider than the chips, so it is the outermost live tenants that must
      // clear the corners.
      const ink = [...center.querySelectorAll('.strip-half > *')]
        .filter(el => el.offsetParent !== null)
        .map(el => el.getBoundingClientRect()).filter(r => r.width > 0);
      const inkL = ink.length ? Math.min(...ink.map(r => r.left)) : c.left;
      const inkR = ink.length ? Math.max(...ink.map(r => r.right)) : c.right;
      bar.classList.remove('centred', 'strip-measure');
      if (inkL >= leftEdge + STRIP_CLEAR && inkR <= rightEdge - STRIP_CLEAR) mode = 'centred';
    }
    if (mode !== 'one-row') bar.classList.add(mode);
    if (mode === 'two-row') {
      root.style.setProperty('--strip-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
    } else if (root.style.getPropertyValue('--strip-h')) {
      root.style.removeProperty('--strip-h');
    }
    bar.dataset.seat = mode;
    if (hadH !== root.style.getPropertyValue('--strip-h')) {
      // THE SHEET UNDER THE BAR CHANGED HEIGHT, which to everything seated
      // against the bar -- the north arrow's hand, OBJ / PROP, the notes tab,
      // the fit -- is a resize, and they all re-read the bar on one. The
      // bar's own listener comes back here and finds nothing to change.
      window.dispatchEvent(new Event('resize'));
    }
    return mode;
  };
  let stripQueued = false;
  const queueSeatStrip = () => {
    if (stripQueued) return;
    stripQueued = true;
    requestAnimationFrame(() => { stripQueued = false; seatStrip(); });
  };
  const watchStrip = () => {
    const bar = document.getElementById('strip');
    if (!bar || bar.dataset.watched) return;
    bar.dataset.watched = '1';
    seatStrip();
    window.addEventListener('resize', queueSeatStrip);
    document.addEventListener('DOMContentLoaded', queueSeatStrip);
    window.addEventListener('load', queueSeatStrip);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueSeatStrip);
    // THE CORNERS ARE WATCHED, not the bar: the bar is as wide as the sheet
    // whatever is in it, and what moves the answer is a corner growing --
    // ONLINE coming on, a skin's labels, the fonts arriving. THE INSTRUMENTS
    // ARE NOT: their readouts fill and empty on every stroke, and a bar that
    // re-seated mid-run would jump the sidebars under the drafter's pen. The
    // centred reading already allows for a length in the box.
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(queueSeatStrip);
      const watchAll = () => {
        [...bar.children].filter(el => el.id !== 'strip-center')
          .forEach(el => ro.observe(el));
      };
      watchAll();
      document.addEventListener('DOMContentLoaded', watchAll);
    }
    // A BUTTON SHOWN OR HIDDEN, and ONLINE added to the file row after the
    // bar mounted. Attributes and the file row's own children only: the
    // readouts' text is childList too, and is exactly what must not re-seat.
    if (typeof MutationObserver === 'function') {
      const mo = new MutationObserver(queueSeatStrip);
      mo.observe(bar, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
      const fileRow = document.getElementById('file-row');
      if (fileRow) mo.observe(fileRow, { childList: true });
    }
  };

  // ── THE VERBS A PAGE DOES NOT HANDLE, SAID OUT LOUD ───────────────────
  //
  // THE SEAM AT THE TOP OF THIS FILE HAD ONE SIDE MISSING. "The bar owns the
  // FURNITURE; the page owns what the furniture DOES" is true, and the file
  // row, PRINTSCREEN, the units pair and the instrument chips
  // are all furniture -- so six pages mount them and ONE page does anything
  // with most of them. On the other five they looked exactly as live as they
  // do on MODEL: full ink, a hover border, a pointer cursor, and nothing at
  // the end of the press.
  //
  // Movie, 28 Sep, on what the fix is: *"a page that doesn't handle a button
  // shows it disabled, with a note saying why, instead of looking live and
  // doing nothing."*
  //
  // WHICH TWO PAGES HAD ALREADY WORKED OUT FOR THEMSELVES, and that is the
  // reason this belongs here rather than on a page. PROJECT greyed four file
  // buttons and Construction Layout greyed six plus the units and the board,
  // each with its own copy of the loop, its own wording, and its own idea of
  // which controls counted -- and between them they still left METRIC dead on
  // PROJECT, the board dead on four pages, and five instrument chips dead on
  // EXT. FINISH and REAL ESTATE PLAN. Two copies of a rule is how the third
  // page gets none. The good sentences those two wrote are kept below, as the
  // per-page entries; what is gone is the two loops.
  //
  // IT IS A DECLARATION, NOT A DETECTION. There is no way to ask a button
  // whether anybody is listening to it, and a bar that guessed would be wrong
  // in the dangerous direction -- greying a control that works. So a page is
  // taken at its word: IMPLEMENTS names the verbs it wires, everything else on
  // its bar stands down, and a page that names nothing gets a bar of honest
  // grey. THAT IS THE RIGHT DEFAULT FOR A PAGE NOBODY HAS WRITTEN YET, which
  // is the same argument the page row makes for keeping ESTIMATES greyed: a
  // new page arrives saying "not here yet" about everything and turns verbs on
  // as it earns them, rather than arriving with a row of lies.
  //
  // NOT UNIT CONVERSION. Greying METRIC is not a decision about metres; it is
  // the page admitting it has none. The day a page reads in metres it adds
  // 'units' to its line here and the button comes back.
  const VERBS = Object.freeze({
    'file-new': Object.freeze({ sel: '#file-new' }),
    'file-open': Object.freeze({ sel: '#file-open' }),
    save: Object.freeze({ sel: '#save' }),
    'file-save-as': Object.freeze({ sel: '#file-save-as' }),
    'file-ext': Object.freeze({ sel: '#file-ext' }),
    printscreen: Object.freeze({ sel: '#printscreen' }),
    units: Object.freeze({ sel: '#units-corner button[data-units]' }),
    // THE INSTRUMENTS STAND DOWN BY CLASS AS WELL AS BY PROPERTY, and the
    // reasons are Construction Layout's, which found both of them the hard
    // way. A CHIP IS NOT ALWAYS A BUTTON -- brush, ruler, T-square, scale and
    // TURN THE HOUSE are, and compass, triangle and the erasing shield are
    // SPANS, where setting .disabled is silently ignored. So `.dormant` is
    // what every chip gets and the property goes where it means something.
    // AND THREE OF THEM SHIP DORMANT ALREADY, with "not built on this page
    // yet" in the markup above: their titles say something truer than this
    // could, so they keep them.
    instruments: Object.freeze({
      sel: '#strip-center .chip',
      down: (el, why) => {
        const already = el.classList.contains('dormant');
        el.classList.add('dormant');
        if ('disabled' in el) el.disabled = true;
        if (!already) el.title = why;
      },
    }),
  });

  // WHAT EACH PAGE WIRES, and every entry here is a line somebody can check
  // against the page: MODEL's file row at its own newDrawing/openDrawing/
  // openSaveAs, PROJECT's SAVE at its save('Project saved.'), EXT. FINISH's
  // NEW at the `?new=1` hand-off it makes to MODEL. A page missing from this
  // table gets everything greyed, which is the right answer for one that has
  // not said otherwise.
  const IMPLEMENTS = Object.freeze({
    model: Object.freeze(['file-new', 'file-open', 'save', 'file-save-as',
      'file-ext', 'printscreen', 'units', 'instruments']),
    project: Object.freeze(['file-new', 'save']),
    'ext-finish': Object.freeze(['file-new']),
    // THE WIREFRAME wires its file row through file-row.js (jb, 18 Dec 2026:
    // "can we allow the user to SAVE AS in the wireframe too").
    boneyard: Object.freeze(['file-new', 'file-open', 'save', 'file-save-as', 'file-ext']),
    construction: Object.freeze(['file-new', 'file-open', 'save', 'file-save-as', 'file-ext']),
    // SPECS wires its file row through file-row.js (jb, 13 Dec 2026), and
    // PRINTSCREEN prints the spec sheets. Units stay grey: the spec is text.
    specs: Object.freeze(['file-new', 'file-open', 'save', 'file-save-as', 'file-ext', 'printscreen']),
    'real-estate': Object.freeze([]),
  });

  // THE NOTE THE BUTTON CARRIES. `default` says where the verb DOES live, so
  // the answer is one hover away rather than in this file; a page with a
  // better reason than "not here" overrides it by id, and the three overrides
  // below are the sentences PROJECT and Construction Layout had already
  // written for their own copies.
  const WHY = Object.freeze({
    'file-new': Object.freeze({
      default: 'NEW — start an empty drawing in the MODEL space' }),
    'file-open': Object.freeze({
      default: 'OPEN — open a drawing in the MODEL space' }),
    save: Object.freeze({
      default: 'SAVE — nothing on this page is held back unsaved',
      // Not "not yet": this page writes the layout record on every change,
      // through _persistLayout's queue, so there is no moment when a drafter
      // here has unsaved work to press a button about.
      construction: 'SAVE — this page writes every change as you make it; '
        + 'the word at the foot says where that stands',
      // The same shape: the finishes are merged back into the drawing as they
      // are set, which is why the word at the foot reads "Saved with the
      // drawing" rather than offering a button.
      'ext-finish': 'SAVE — the finishes are written into the drawing as '
        + 'you set them; the word at the foot says where that stands' }),
    'file-save-as': Object.freeze({
      default: 'SAVE AS — a copy under a name you pick is saved in the '
        + 'MODEL space' }),
    'file-ext': Object.freeze({
      default: 'The saved copy is named, and its extension picked, in the '
        + 'MODEL space' }),
    printscreen: Object.freeze({
      default: 'PRINTSCREEN — the pages to show a client are made in the '
        + 'MODEL space',
      // IT ANSWERED ITS OWN QUESTIONS AND STAYED GREY. This read "printing
      // a sheet is not wired yet", which was true of the bar and then went
      // stale: LAYOUT's print package landed (Movie, 9 Oct) and the
      // questions this note was waiting on -- which sheets, at what size,
      // titleblock from where -- are the ones its dialog asks. The button
      // stays dormant, but it now says where printing lives rather than
      // that it does not exist, which is what sent Movie hunting for a
      // print button on 13 Oct.
      //
      // STILL DORMANT, DELIBERATELY: PRINTSCREEN is a picture of the screen
      // for a client, not to scale; the package is drawn sheets at 300 dpi.
      // One word pointed at both verbs would lose that distinction.
      construction: 'PRINTSCREEN — a screen picture for a client is made in '
        + 'the MODEL space; to print these sheets, use PRINT in the panel' }),
    units: Object.freeze({
      default: 'IMPERIAL and METRIC are set where the house is drawn, in the '
        + 'MODEL space',
      // Not "not yet" either: a construction sheet is scaled in ARCHITECTURAL
      // scales, imperial all the way down, so METRIC here would need a second
      // scale ladder rather than a conversion.
      construction: 'The construction sheet reads in architectural scales, '
        + 'which are imperial — see the VIEWPORT SCALE list' }),
    instruments: Object.freeze({
      default: 'Drawing instruments live in the MODEL space' }),
  });

  // BOTH HALVES OF THE BAR, AND EITHER ORDER. MODEL mounts the bottom bar
  // first and the top bar 90 lines later; the other five do it the other way
  // round. So the page's name is remembered as it arrives and the greying runs
  // on whichever call completes the pair -- a stand-down keyed off one of them
  // alone would have skipped the whole top bar on MODEL or on everyone else.
  //
  // MID-PARSE, BEFORE THE PAGE WIRES ANYTHING, which is safe in the one
  // direction that matters: this only ever DISABLES, and only verbs the page
  // has not claimed, so a page turning its own button on afterwards -- as
  // PROJECT does with SAVE, which ships disabled in the markup -- still wins.
  let mountedTop = false;
  let mountedPage;
  const standDown = () => {
    if (!mountedTop || !mountedPage) return;
    const wired = IMPLEMENTS[mountedPage] || [];
    Object.entries(VERBS).forEach(([verb, def]) => {
      if (wired.includes(verb)) return;
      const why = WHY[verb][mountedPage] || WHY[verb].default;
      document.querySelectorAll(def.sel).forEach(el => {
        if (def.down) { def.down(el, why); return; }
        el.disabled = true;
        el.title = why;
      });
    });
  };

  window.DraftShellBars = Object.freeze({
    PAGES,
    // A PAGE MAY SEAT ONE OF THE BAR'S TOOLS SOMEWHERE OF ITS OWN. LAYOUT
    // moved NORTH up into its sheet rail (Movie, 17 Oct: "on construction
    // layout move the North arrow up here"); the markup stays this file's so
    // the button is the same button wherever it sits, and the page that
    // seats it elsewhere passes no `tools` to bottomBar.
    toolMarkup: name => BAR_TOOLS[name] || '',

    // opts.instruments  mount #strip-center (LENGTH, ANGLE, the chips).
    //                   Drawing pages only; defaults OFF, so a page that does
    //                   not draw gets the right bar by saying nothing.
    topBar: (opts = {}) => {
      put(TOPHEAD + '\n'
        + (opts.instruments ? INSTRUMENTS + '\n' : '')
        + TOPTAIL);
      mountedTop = true;
      standDown();
      watchStrip();
    },

    // opts.page   which chip reads "you are here". A page that passes nothing
    //             gets a row of links and no current mark, which is wrong but
    //             visibly wrong rather than quietly.
    // opts.bone   false mounts the bottom bar WITHOUT the bone and its
    //             drive-thru press. ESTIMATES may want this. The TRIO still
    //             mounts -- the two arrows are the page's, not the bone's --
    //             and stays hidden until the page calls stepper().
    // opts.verbs  true mounts the page's own empty verb boxes, #dt-verbs left
    //             of the trio and #dt-verbs-right right of it, in place of
    //             MODEL's verbs (BONEYARD). With it, `bone` still says whether
    //             the bone stands between the arrows.
    // opts.tools  the page's own buttons at the head of the right-hand row,
    //             left of REAL ESTATE PLAN: 'north' (the two norths) and
    //             'rotate' (HOUSE ROTATE). Movie, 1 Oct: "to the left of that
    //             new REAL ESTATE tab i'd like a slightly larger 150% sized
    //             PAGE ROTATE button ... and then to the left of that ROTATION
    //             button another button for NORTH ARROW rotation". The page
    //             wires them; the bar only seats them.
    bottomBar: (opts = {}) => {
      watchSkinLabels();
      const tools = (opts.tools || []).map(tool => BAR_TOOLS[tool] || '').join('');
      put(BOTHEAD + '\n'
        + '<div id="page-row" data-page-row>\n' + rowOf('page', opts.page) + '\n</div>\n'
        + (opts.verbs ? BOTQUIET_VERBS(opts.bone !== false) + '\n'
          : opts.bone === false ? BOTQUIET + '\n' : BOTMIDDLE() + '\n')
        + '  <div id="sheet-row" data-sheet-row>\n' + tools + rowOf('sheet', opts.page) + '\n  </div>\n'
        + BOTTAIL);
      // AFTER the markup, because the slot it fills arrives with it. `put`
      // inserts mid-parse, so the lane is in the document by the next line.
      mountClock();
      watchFootVerbs();
      // THE PAGE'S NAME ARRIVES HERE AND NOWHERE ELSE, which is why the
      // greying is keyed off the pair rather than off the top bar alone -- see
      // standDown above. It is `opts.page` unchanged: the chip that reads "you
      // are here" and the verbs this page can keep a promise about are the same
      // question asked twice.
      mountedPage = opts.page;
      standDown();
    },

    readout: () => put(READOUT),

    // ---- THE TRIO'S TWO ARROWS, ONE LIST AT A TIME ------------------------
    //
    // Movie, 14 Oct: "those arrow can be placed on the PROJECT and REAL
    // ESTATE PLANS, CONSTRUCTION PLANS but instead of going up and down
    // levels, go up and down on the stack of pages in the layouts, or in the
    // project area, cycle through each HOUSE TYPE selection, 1st DETACHED
    // GARAGE THICKENED EDGE / 2nd DETACHED GARAGE GRADE BEAM (1 storey) ...",
    // and "for specs can scroll through the content sections".
    //
    // FOUR PAGES, FOUR LISTS, ONE PAIR OF ARROWS. What every one of them
    // wants is the same three sentences -- how many stops, which one am I on,
    // put me on that one -- so that is the whole of what a page hands over.
    // The bar owns the rest: the titles, the greying at the ends, and hiding
    // the pair outright when there is no list to step.
    //
    // THIS IS NOT MODEL'S WIRING. MODEL steps LEVELS, which are not an index
    // into a list -- a level can be absent, and `levelStepTarget` answers
    // whether there is one in that direction -- so it keeps its own two
    // listeners and this helper stays about lists. Two callers would have had
    // to agree about what "index 3" means to a storey, and they do not.
    //
    // GREYED AT THE ENDS RATHER THAN HIDDEN, which is MODEL's rule and is
    // here for its reason: a pair that vanished at the end of the stack would
    // move the bone sideways under the drafter's hand on the last sheet.
    //
    // AND NEITHER ARROW IS DEAD WHEN NOTHING IS CHOSEN YET. PROJECT opens
    // with no family lit, so `at()` answers -1; DOWN then lands on the first
    // stop and UP on the last, which is what both words already mean about a
    // list. An arrow that looked live and did nothing is the other option.
    //
    // opts.count()  how many stops the list has
    // opts.at()     which one we are standing on, 0-based, or -1 for none
    // opts.go(i)    stand on stop i
    // opts.up/down  the title each arrow carries, in the page's own words
    // returns { sync } -- call it whenever the list or the position changes.
    stepper: (opts = {}) => {
      const up = document.getElementById('trio-up');
      const down = document.getElementById('trio-down');
      if (!up || !down) return { sync: () => {} };
      if (opts.up) up.title = opts.up;
      if (opts.down) down.title = opts.down;
      const step = delta => {
        const count = opts.count();
        if (!count) return;
        const here = opts.at();
        const next = here < 0 ? (delta > 0 ? 0 : count - 1) : here + delta;
        if (next < 0 || next >= count || next === here) return;
        opts.go(next);
      };
      up.addEventListener('click', () => step(-1));
      down.addEventListener('click', () => step(1));
      const sync = () => {
        const count = opts.count();
        const here = opts.at();
        [up, down].forEach(button => { button.hidden = !count; });
        up.disabled = !count || here === 0;
        down.disabled = !count || here === count - 1;
      };
      sync();
      return { sync };
    },

    // counterSlot() CAME OFF HERE on 25 Sep. It existed to give a page with
    // no counts the count's home without the STATUS READOUT tab beside it --
    // an #lower-left holding one span -- and the span moved into the bar's own
    // foot lane, so the function was an empty row mounted by two pages for a
    // tenant that is no longer in it. Both callers dropped the line with it;
    // bottomBar() now brings the home along, which is one fewer thing a new
    // page has to know to remember.

    // ---- the behaviour that is the BAR'S and not the page's ----------------
    //
    // ONLY TWO THINGS MOVED, and the ones that did not are worth naming so
    // nobody assumes this is the whole wiring.
    //
    // THE SKIN SWITCH moved because it is the same on every page and PROJECT,
    // SPECS and Construction Layout would each have needed a copy. What it
    // does here is exactly the shared half of MODEL's applySkin(): apply the
    // palette, mark the pressed button, remember the choice. What it does NOT
    // do is repaint -- paintBonePress, paintSignBoard and paint are the
    // drawing page's, and a bar that called them would be a bar that knows
    // what a drawing is.
    //
    // UNITS DID NOT MOVE, deliberately. The buttons are the bar's but the
    // EFFECT is entirely the drawing's -- drawing.units, markDirty, paint --
    // and the shared part is three lines that mark aria-pressed. Moving it
    // would have bought a callback and saved nothing, which is a refactor
    // paying rent to look tidy.
    //
    // THE BONE DID NOT MOVE for a stronger reason: one button, four verbs.
    // MODEL builds the house, PROJECT builds the chosen type, Construction
    // Layout and REAL ESTATE print, and ESTIMATES may want no bone at all.
    // The bar hands over the button; the page says what pressing it means.

    // THE HOME IS AN ATTRIBUTE, NOT A LIST OF IDS, carried over from
    // MODEL.html with the note it earned there: the switches were split
    // across the strip and the bottom bar and then moved back, two moves and
    // not one line of wiring in between, because `#mode-corner, #house-strip`
    // would have gone stale on the first of them. It fails SILENTLY when it
    // does -- the switch simply never wired -- which is why it is not a list.
    switchSet: attr =>
      [...document.querySelectorAll(`[data-switch-home] button[${attr}]`)],

    markSwitch: (buttons, prop, value) => buttons.forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset[prop] === value))),

    // Returns the skin, and calls onSkin AFTERWARDS so the page repaints into
    // a palette that is already applied rather than one that is half on.
    //
    // opts.key     the localStorage key. MERGED, never replaced: the board
    //              seed shares it, and a skin write that rebuilt the object
    //              dropped it once already.
    // opts.onSkin  what the page does about it. Optional -- a page with
    //              nothing to repaint passes nothing.
    wireSkin: (opts = {}) => {
      const key = opts.key || 'draft-skin';
      const S = window.DraftShellBars;
      const themeButtons = S.switchSet('data-theme');
      const modeButtons = S.switchSet('data-skin-mode');
      let { theme, mode } = opts;
      const apply = () => {
        const skin = window.DraftPalette.apply(document, theme, mode);
        S.markSwitch(themeButtons, 'theme', theme);
        S.markSwitch(modeButtons, 'skinMode', mode);
        // THE BAR REPAINTS ITS OWN FURNITURE FIRST. The bone's picture is the
        // bar's, so no page has to remember to ask -- which is exactly what
        // PROJECT did not remember, and why it wore a red bone on ROUGH.
        S.paintBone(theme);
        try {
          const keep = JSON.parse(localStorage.getItem(key) || '{}');
          localStorage.setItem(key, JSON.stringify({ ...keep, theme, mode }));
        } catch { /* a private window refusing storage is not a reason to refuse the skin */ }
        if (opts.onSkin) opts.onSkin(skin, theme, mode);
        return skin;
      };
      themeButtons.forEach(b => b.addEventListener('click',
        () => { theme = b.dataset.theme; apply(); }));
      modeButtons.forEach(b => b.addEventListener('click',
        () => { mode = b.dataset.skinMode; apply(); }));
      return { apply, setTheme: t => { theme = t; }, setMode: m => { mode = m; } };
    },

    // THE BONE'S ARTWORK IS THE BAR'S; ITS PRESS IS THE PAGE'S. This split
    // was not obvious until PROJECT wore the bar and the bone came up RED on
    // a ROUGH skin -- the artwork swap lived in MODEL's paintBonePress, so
    // the page that owned the table got the house and the page that did not
    // got a red bone on a blue board. Movie's rule is the opposite: "yes
    // exactly the style is different but the bone and house are the same
    // button."
    //
    // So the TABLE lives here, once, and every page that mounts the bone gets
    // the right picture without owning a copy. What a press DOES is still the
    // page's, and still four different things.
    // The table itself is declared beside the bone's markup (BONE_ART, above),
    // because the markup is written from it; this is the same object.
    BONE_ART,

    // Paints every [data-bone-art] image for the theme in force. MODEL has
    // TWO -- the foot bone and the drive-thru sign's copy -- and they are two
    // BUTTONS with their own lit state, which is why the glow is read off the
    // image's own button rather than from a page-wide flag.
    paintBone: theme => {
      const art = window.DraftShellBars.BONE_ART[theme];
      if (!art) {
        console.warn(`shell-bars: no bone artwork for theme "${theme}"; `
          + 'leaving it as it is.');
        return;
      }
      document.querySelectorAll('[data-bone-art]').forEach(img => {
        const press = img.closest('button');
        const wanted = (art.lit && press && press.hasAttribute('data-lit'))
          ? art.lit : art.src;
        // ONLY ON A CHANGE. Assigning the src it already has is a no-op in
        // every browser this is tested in, but this runs on every NIGHT/DAY
        // press and on both edges of the glow, and a needless assignment is a
        // needless decode.
        const next = new URL(wanted, location.href).href;
        if (img.src !== next) img.src = next;
        // THE SPOKEN NAME MOVES WITH THE PICTURE, and only where there is one
        // to move: one image carries the press's only label, the other is
        // decorative beside a visually hidden span, so an empty alt stays
        // empty and a spoken one is rewritten.
        if (img.alt) img.alt = `${art.label} — build it`;
      });
      document.querySelectorAll('#bone .said').forEach(el => {
        el.textContent = art.label;
      });
      // The number follows the picture it is drawn on -- low in the red on
      // the bone, in the middle of the outline on the house.
      const balance = document.getElementById('bone-balance');
      if (balance) balance.style.top = art.balanceTop;
    },

    // THE NUMBER ON THE PRESS, for a page that mounts the bone without
    // MODEL's wallet code (jb, 11 Nov 2026: "the number isn't showing in the
    // HOUSE blue button in the construction page layout"). MODEL paints its
    // own in model/04-levels-notes-bars.js -- it also mirrors the count onto
    // the drive-thru sign -- and this is the same rule for the plain press:
    // the balance, or "0 · 42m" to the next free bone when the wallet is
    // empty, the digit ladder, the grey of an empty wallet, and the title in
    // words. Repainted on a change only, once a minute for the drip, and on
    // `draft-bones-changed` whenever a spend lands from off the press.
    //
    // opts.costs  one sentence naming what the press's own verbs cost, for
    //             the title ("Each BUILD or SAVE AS costs 1.").
    wireBoneWallet: (opts = {}) => {
      const press = document.getElementById('bone');
      const balanceEl = document.getElementById('bone-balance');
      const W = window.DraftBoneWallet;
      if (!press || !balanceEl || !W) return null;
      const waitLabel = ms => {
        if (ms == null) return '';
        const minutes = Math.ceil(ms / 60000);
        return minutes <= 1 ? '<1m' : `${minutes}m`;
      };
      let shown = { balance: null, nextDripMs: null };
      const paint = () => {
        const { balance, nextDripMs } = shown;
        const broke = balance < 1;
        balanceEl.textContent = broke
          ? `0 \u00b7 ${waitLabel(nextDripMs)}` : String(balance);
        const chars = broke ? 8 : String(balance).length;
        balanceEl.style.fontSize =
          `${chars <= 1 ? 15 : chars <= 3 ? 11 : chars <= 5 ? 8 : 7}px`;
        // A PRESS THAT IS FREE RIGHT NOW is not greyed for an empty wallet, and
        // its words can change under it: both may be functions (PROJECT, whose
        // bone builds for a bone and reloads for nothing).
        press.toggleAttribute('data-broke', broke && !opts.free?.());
        const words = typeof opts.costs === 'function' ? opts.costs() : opts.costs;
        const costs = words ? ` ${words}` : '';
        press.title = broke
          ? `Out of bones \u2014 the next free bone lands in ${waitLabel(nextDripMs)}. `
            + `One drips in every hour, up to ${W.cap()}.${costs}`
          : nextDripMs != null
            ? `${W.bonesWord(balance)} \u00b7 next free bone in ${waitLabel(nextDripMs)}.${costs}`
            : `${balance} bones \u2014 the free wallet is full.${costs}`;
      };
      const refresh = () => {
        const now = W.read();
        if (now.balance === shown.balance && now.nextDripMs === shown.nextDripMs) return;
        shown = { balance: now.balance, nextDripMs: now.nextDripMs };
        paint();
      };
      refresh();
      window.setInterval(refresh, 60000);
      window.addEventListener('draft-bones-changed', refresh);
      return { refresh, paint };
    },

    // PROJECT INFO, THE DROP-DOWN TAB (jb, 26 Nov 2026): "a tab that comes
    // down off the top bar like the OBJ PROP tab except on the left side",
    // in the same place on PROJECT and CONSTRUCTION LAYOUT. One markup for
    // both pages, so the boxes are the same boxes wherever it is opened; the
    // data-* names are the ones PROJECT has always wired by. (It replaces
    // the side rail() PROJECT used to pull out, which had no other caller.)
    //
    // THE STATE LIVES IN THE URL, the rail's rule kept: ?info=1 means open.
    //
    // opts.top       markup above the fields (PROJECT: the drop zone).
    // opts.bottom    markup under them (PROJECT: the room counts).
    // opts.drafter   true adds DRAFT BY / PHONE / EMAIL, which are SETTINGS', not the
    //                project's -- marked so on the panel.
    // opts.onToggle  told on every open and shut, and on load for ?info=1.
    //
    // Returns { show(open), focus(key), tab, panel }: focus opens the tab on
    // one box, key being a projectInfo key ('name', 'address', 'client', ...)
    // or 'drafterName' / 'drafterPhone' / 'drafterEmail'.
    projectInfoTab: (opts = {}) => {
      const box = (key, label, extra = '') => `<label class="pi-label">${label}`
        + `<input class="pi-field" data-pi="${key}" ${extra} aria-label="${label}" /></label>`;
      const legal = (key, word) => `<input class="pi-field" data-pi="${key}" data-legal-${word.toLowerCase()} placeholder="${word}" aria-label="Legal ${word.toLowerCase()}" />`;
      const drafter = opts.drafter
        ? `<div class="pi-settings"><div class="pi-head">FROM SETTINGS &middot; EVERY PROJECT</div>`
          + box('drafterName', 'Draft by', 'data-pi-drafter="name" maxlength="80"')
          + box('drafterPhone', 'Drafter phone', 'data-pi-drafter="phone" maxlength="80"')
          // EMAIL TO DRAFTER on the 3D page sends a customer's picks here
          // (jb, 3 Dec 2026); a locked copy carries it from SAVE .DRAFT.
          + box('drafterEmail', 'Drafter email', 'data-pi-drafter="email" type="email" maxlength="80"')
          + `</div>`
        : '';
      put(`<button id="projinfo-tab" type="button" data-projinfo-tab aria-expanded="false" aria-controls="projinfo"\n`
        + `  title="The project: who it is for, where it is, and the site’s own papers">PROJECT INFO ▾</button>\n`
        + `<section id="projinfo" data-projinfo aria-label="PROJECT INFO" hidden>`
        + (opts.top || '')
        + `<div class="pi-grid">`
        + box('name', 'Project name', 'data-project-name')
        + box('projectNumber', 'Project no.', 'data-project-number placeholder="2026-014"')
        + box('client', 'Owner', 'data-project-owner')
        + box('contractor', 'Contractor', 'data-project-contractor')
        + box('address', 'Civic address', 'data-project-civic')
        + box('checkedBy', 'Checked by', 'data-project-checked')
        + `<div class="pi-label">Legal land description<div class="pi-legal">`
        + legal('legalBlock', 'BLOCK') + legal('legalLot', 'LOT') + legal('legalPlan', 'PLAN') + legal('legalParcel', 'PARCEL')
        + `</div>`
        + `<input class="pi-field" data-pi="legalOther" data-legal-other placeholder="OTHER ID" aria-label="Legal other id" />`
        + `<textarea class="pi-field" data-pi="legal" data-project-legal rows="2" placeholder="Freeform description, if the lot needs one" aria-label="Legal land description freeform"></textarea>`
        + `</div></div>`
        + drafter
        + (opts.bottom || '')
        + `</section>`);
      const tab = document.getElementById('projinfo-tab');
      const panel = document.getElementById('projinfo');
      const params = () => new URLSearchParams(location.search);
      const show = open => {
        panel.hidden = !open;
        tab.setAttribute('aria-expanded', String(open));
        const p = params();
        if (open) p.set('info', '1'); else p.delete('info');
        const q = p.toString();
        history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
        if (opts.onToggle) opts.onToggle(open);
      };
      tab.addEventListener('click', () => show(panel.hidden));
      // A PRESS OUTSIDE NEVER SHUTS IT: on LAYOUT the press that opened it on
      // a titleblock word is outside, and so is the sheet it is being typed
      // against. The tab is what shuts it, as with OBJ / PROP.
      const focus = key => {
        if (panel.hidden) show(true);
        const input = panel.querySelector(`[data-pi="${key}"]`);
        if (!input) return;
        input.focus();
        if (input.select) input.select();
        input.scrollIntoView?.({ block: 'nearest' });
      };
      if (params().get('info') === '1') show(true);
      return { show, focus, tab, panel };
    },

    // THE TAB IS THE ONLY THING THAT MOVES THE PANEL. Nothing else opens or
    // shuts it -- not a level change, not a save -- so the state on screen is
    // the drafter's own last decision and never a surprise mid-gesture.
    wireReadout: () => {
      const panel = document.getElementById('readout');
      const tab = document.getElementById('readout-tab');
      const show = open => {
        panel.hidden = !open;
        tab.setAttribute('aria-expanded', String(open));
      };
      tab.addEventListener('click', () => show(true));
      document.getElementById('readout-close')
        .addEventListener('click', () => show(false));
      return show;
    },

    // THE TWO FILE QUESTIONS, mounted separately because they are NOT
    // adjacent in the page they came from -- a comment block explaining SAVE
    // AS sits between them, and joining them would have moved that comment
    // away from what it explains.
    fileGuard: () => put(FILEGUARD),
    saveAs: () => put(SAVEAS),
  });
})();
}
