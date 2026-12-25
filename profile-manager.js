// Portable personal settings and company standards packages for Draft.
// Packages are JSON data only; they never execute code when imported.
if (!window.DraftProfileManager) {
(() => {
  const FORMAT = 'draft-profile-package';
  const VERSION = 1;
  const STORAGE_PREFIX = 'draft-active-package:';

  const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
  const copy = value => JSON.parse(JSON.stringify(value));

  const merge = (base, patch) => {
    const result = { ...(isObject(base) ? base : {}) };
    Object.entries(isObject(patch) ? patch : {}).forEach(([key, value]) => {
      result[key] = isObject(value) && isObject(result[key])
        ? merge(result[key], value)
        : copy(value);
    });
    return result;
  };

  const defaultName = () => {
    const now = new Date();
    const pad = value => String(value).padStart(2, '0');
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  };

  const extension = kind => `.draft.${kind}`;

  const cleanName = (value, kind) => {
    const suffix = extension(kind);
    let name = String(value || '').trim().replace(new RegExp(`${suffix.replace('.', '\\.')}$`, 'i'), '');
    name = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/\s+/g, '-').replace(/-+/g, '-');
    return name.replace(/^-|-$/g, '') || defaultName();
  };

  const activeKey = kind => `${STORAGE_PREFIX}${kind}`;

  const getActive = kind => {
    try {
      const raw = localStorage.getItem(activeKey(kind));
      const value = raw ? JSON.parse(raw) : null;
      return value?.format === FORMAT && value?.kind === kind ? value : null;
    } catch {
      return null;
    }
  };

  const saveActive = pkg => {
    try {
      localStorage.setItem(activeKey(pkg.kind), JSON.stringify(pkg));
    } catch (error) {
      console.warn('Unable to remember Draft profile package:', error);
    }
  };

  const createPackage = (kind, name, content) => {
    const previous = getActive(kind);
    return {
      format: FORMAT,
      version: VERSION,
      kind,
      name: cleanName(name, kind),
      createdAt: new Date().toISOString(),
      content: merge(previous?.content, content),
    };
  };

  const filename = pkg => `${cleanName(pkg.name, pkg.kind)}${extension(pkg.kind)}`;

  const download = pkg => {
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename(pkg);
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    return filename(pkg);
  };

  const parseFile = async (file, expectedKind) => {
    if (!file) throw new Error('Choose a file to import.');
    let pkg;
    try {
      pkg = JSON.parse(await file.text());
    } catch {
      throw new Error('This is not a valid Draft settings or standards file.');
    }
    if (!pkg || pkg.format !== FORMAT || pkg.version !== VERSION || !isObject(pkg.content)) {
      throw new Error('This file is not a supported Draft package.');
    }
    if (pkg.kind !== expectedKind) {
      throw new Error(`Choose a .draft.${expectedKind} file for this import.`);
    }
    return {
      ...pkg,
      name: cleanName(pkg.name || file.name, expectedKind),
      content: copy(pkg.content),
    };
  };

  const DEFAULT_KEYBINDINGS = Object.freeze({
    select: 'S',
    line: 'L',
    // The old page's NODE / ARC gave N up to FLOOR (24 Dec 2026, below).
    node: 'Shift+N',
    wall: 'W',
    // F IS FLIP, N IS FLOOR (jb, 24 Dec 2026: "maybe we could use that and
    // FLOOR could be something else, because most cases for floor i think id
    // just go into the buttons and select it there").
    floor: 'N',
    flip: 'F',
    fenestration: 'E',
    shape: 'A',
    outline: 'U',
    roof: 'O',
    dimension: 'D',
    trim: 'Q',
    move: 'M',
    stretch: 'H',
    // The classic edits (9 Nov): the four letters that were still free.
    offset: 'I',
    mirror: 'J',
    rotate: 'Z',
    fillet: 'V',
    tsquare: 'T',
    compass: 'P',
    cut: 'C',
    group: 'Y',
    groupAlt: 'Ctrl+G',
    ungroup: 'Ctrl+Shift+G',
    extend: 'X',
    extendAlt: 'Ctrl+H',
    copy: 'K',
    freezeLength: 'R',
    finish: 'Enter',
    finishAlt: 'Space',
    cancel: 'Escape',
    delete: 'Delete',
    undo: 'Ctrl+Z',
    redo: 'Ctrl+Shift+Z',
    background: 'B',
  });

  // Old defaults these commands used to ship with. A stored binding still
  // sitting on its retired default follows the command to the current one,
  // but only when staying would collide — with a reserved key, or with
  // another command's resolved binding (an old SHAPE on P meets the compass;
  // a preset that parks SHAPE back on P with the compass on V keeps it).
  const RETIRED_KEYBINDINGS = Object.freeze({
    group: 'G',
    trim: 'T',
    shape: 'P',
    // FLOOR before NODE: a saved F for FLOOR meets FLIP and goes to N, and
    // then a saved N for NODE meets FLOOR.
    floor: 'F',
    node: 'N',
  });
  // G belongs to the grid-snap double-tap, so nothing may sit on it.
  const RESERVED_KEYS = Object.freeze(['G']);

  const resolveKeybindings = stored => {
    const source = stored && typeof stored === 'object' ? stored : {};
    // A stored empty string means the command was deliberately cleared;
    // only a command that was never stored falls back to its default.
    const resolved = Object.fromEntries(Object.entries(DEFAULT_KEYBINDINGS).map(([command, fallback]) =>
      command in source ? [command, normaliseKeyBinding(source[command])] : [command, fallback]));
    Object.entries(RETIRED_KEYBINDINGS).forEach(([command, retired]) => {
      if (!(command in source) || resolved[command] !== retired) return;
      const taken = RESERVED_KEYS.includes(retired)
        || Object.entries(resolved).some(([other, key]) => other !== command && key === retired);
      if (taken) resolved[command] = DEFAULT_KEYBINDINGS[command];
    });
    return resolved;
  };

  // Layout presets approximate the muscle memory of other drafting apps as
  // closely as single keys allow. AutoCAD and MicroStation live on typed
  // multi-letter aliases and Revit on two-letter shortcuts, so each preset is
  // a nearest single-key match; picking one just fills the editable bindings.
  const KEYBOARD_LAYOUTS = Object.freeze({
    draft: Object.freeze({
      label: 'DRAFT native',
      note: 'The home layout — every command on its own mnemonic letter.',
      bindings: DEFAULT_KEYBINDINGS,
    }),
    autocad: Object.freeze({
      label: 'AutoCAD style',
      note: 'Nearest single keys to the classic command aliases: A arc, Q trim (TR), E extend (EX), I insert doors/windows, T ortho like F8, Space repeats/commits, Ctrl+Y redo. Shape keeps P, compass on V.',
      bindings: Object.freeze({
        ...DEFAULT_KEYBINDINGS,
        node: 'A',
        shape: 'P',
        compass: 'V',
        fenestration: 'I',
        extend: 'E',
        redo: 'Ctrl+Y',
        // V and I are spoken for above, so the two edits that hold them at
        // home move to a shifted letter here.
        fillet: 'Shift+F',
        offset: 'Shift+O',
      }),
    }),
    revit: Object.freeze({
      label: 'Revit style',
      note: 'First letters of the two-key shortcuts: W wall (WA), Shift+W window/door (WN/DR), D dimension (DI), Q trim (TR), Ctrl+Y redo.',
      bindings: Object.freeze({
        ...DEFAULT_KEYBINDINGS,
        fenestration: 'Shift+W',
        redo: 'Ctrl+Y',
      }),
    }),
    microstation: Object.freeze({
      label: 'MicroStation style',
      note: 'Q element selection like the task list, P place shape, M trim, mnemonic letters elsewhere; Ctrl+Y stands in for Ctrl+R redo (the browser keeps Ctrl+R). Compass on V.',
      bindings: Object.freeze({
        ...DEFAULT_KEYBINDINGS,
        select: 'Q',
        shape: 'P',
        compass: 'V',
        trim: 'M',
        redo: 'Ctrl+Y',
        fillet: 'Shift+F',
      }),
    }),
    archicad: Object.freeze({
      label: 'ArchiCAD style',
      note: 'A arrow tool, W wall, Shift+D door/window pair, L line; undo/redo stay Ctrl+Z / Ctrl+Shift+Z as ArchiCAD ships them. Shape keeps P, compass on V.',
      bindings: Object.freeze({
        ...DEFAULT_KEYBINDINGS,
        select: 'A',
        shape: 'P',
        compass: 'V',
        fenestration: 'Shift+D',
        fillet: 'Shift+F',
      }),
    }),
  });

  // SNAP ZONE: the one catch-radius number, in screen pixels, so the feel
  // stays the same at any zoom. Nodes, midpoints, and polar rays catch at the
  // zone itself; the wide magnetic pull and the close-the-loop radius derive
  // from it as fixed ratios in MODEL.
  const DEFAULT_SNAP_ZONE = 4;
  const SNAP_ZONE_RANGE = Object.freeze({ min: 1, max: 60 });

  // SNAP STRENGTH (Movie, 26 Oct, the one snapping rule): MODEL's reaches
  // are inches on the plan -- a node 2", a face corner 1 1/2", a line 1" --
  // and this scales the whole set. Four steps, not a free number: "a bit
  // looser" and "a bit tighter" are what anyone asks of a snap. Stored as
  // the multiplier under its own name; the old `snapStrength` key held the
  // three-number zone and is read only as the zone's legacy.
  const SNAP_REACH_CHOICES = Object.freeze([0.5, 0.75, 1, 1.5]);
  const DEFAULT_SNAP_REACH = 1;
  const normaliseSnapReach = value => {
    const raw = value == null || value === '' ? NaN : Number(value);
    return SNAP_REACH_CHOICES.includes(raw) ? raw : DEFAULT_SNAP_REACH;
  };

  // Drafter identity: shown at the top of Settings and destined for the
  // titleblock on printed sheets. Free text, kept to a sane length.
  const normaliseDrafter = value => {
    const stored = value && typeof value === 'object' ? value : {};
    const text = raw => (typeof raw === 'string' ? raw.trim().slice(0, 80) : '');
    return { name: text(stored.name), phone: text(stored.phone), email: text(stored.email) };
  };

  // Accepts the plain number, or a legacy { node, midpoint, polar } object
  // from profiles saved before the three settings merged — the node value
  // carries over as the zone.
  const normaliseSnapZone = value => {
    const picked = value && typeof value === 'object' ? value.node : value;
    const raw = picked == null || picked === '' ? NaN : Number(picked);
    return Number.isFinite(raw)
      ? Math.min(SNAP_ZONE_RANGE.max, Math.max(SNAP_ZONE_RANGE.min, Math.round(raw)))
      : DEFAULT_SNAP_ZONE;
  };

  // Generic linework is deliberately separate from PLAN/FLOOR/ELECTRIC context.
  // NO-DRAFT is construction-only and is always excluded from printed output.
  const DEFAULT_LINE_LAYERS = Object.freeze({
    draft: Object.freeze({ name: 'DRAFT', visible: true, printable: true }),
    'no-draft': Object.freeze({ name: 'NO-DRAFT', visible: true, printable: false }),
  });

  const normaliseLineLayers = value => {
    const layers = value && typeof value === 'object' ? value : {};
    return {
      draft: {
        name: 'DRAFT',
        visible: typeof layers.draft?.visible === 'boolean'
          ? layers.draft.visible
          : DEFAULT_LINE_LAYERS.draft.visible,
        printable: true,
      },
      'no-draft': {
        name: 'NO-DRAFT',
        visible: typeof layers['no-draft']?.visible === 'boolean'
          ? layers['no-draft'].visible
          : DEFAULT_LINE_LAYERS['no-draft'].visible,
        printable: false,
      },
    };
  };

  const normaliseActiveLineLayer = value => value === 'no-draft' ? 'no-draft' : 'draft';

  // Company-standard CAD layer list. Ids are fixed — they are what commands
  // stamp onto entities — while the display name and print rule are office
  // standards, so exports can match a firm's AutoCAD/DXF layer conventions.
  const DEFAULT_LAYER_STANDARDS = Object.freeze([
    Object.freeze({
      group: 'Generic linework',
      layers: Object.freeze([
        Object.freeze({ id: 'draft', name: 'DRAFT', use: 'Default layer for the Line and Node / Arc tools.', printable: true, visibility: true }),
        Object.freeze({ id: 'no-draft', name: 'NO-DRAFT', use: 'Construction / reference linework; drawing spaces only.', printable: false, visibility: true }),
        Object.freeze({ id: 'SHAPE', name: 'SHAPE', use: 'Closed construction outlines (Shape tool — drawn or captured); source geometry for ROOF and FLOOR.', printable: false }),
        Object.freeze({ id: 'OUTLINE', name: 'OUTLINE', use: 'Building outline reference geometry (Outline tool); bright, never-printing guide with its master in the BONEYARD.', printable: false }),
      ]),
    }),
    Object.freeze({
      group: 'Architectural — PLAN',
      layers: Object.freeze([
        Object.freeze({ id: 'A-WALL-EXT', name: 'A-WALL-EXT', use: 'Exterior walls (Wall tool).', printable: true }),
        Object.freeze({ id: 'A-WALL-INT', name: 'A-WALL-INT', use: 'Interior walls (Wall tool).', printable: true }),
        Object.freeze({ id: 'A-FL', name: 'A-FL', use: 'Floor plan geometry, with the holes cut into it (stairwells, chases).', printable: true }),
        Object.freeze({ id: 'A-FL-DECK', name: 'A-FL-DECK', use: 'Floor deck.', printable: true }),
        Object.freeze({ id: 'A-FL-FLOORING', name: 'A-FL-FLOORING', use: 'Floor finishes.', printable: true }),
        Object.freeze({ id: 'A-DOOR', name: 'A-DOOR', use: 'Door openings (Fenestration tool).', printable: true }),
        Object.freeze({ id: 'A-GLAZ', name: 'A-GLAZ', use: 'Window openings (Fenestration tool).', printable: true }),
        Object.freeze({ id: 'A-STR', name: 'A-STR', use: 'Interior stairs with their handrails and guardrails (Stair tool).', printable: true }),
        Object.freeze({ id: 'A-STR-DECK', name: 'A-STR-DECK', use: 'Exterior / deck stairs with their handrails and guardrails.', printable: true }),
        Object.freeze({ id: 'A-FIXT', name: 'A-FIXT', use: 'Plumbing fixtures, appliances and casework — tub, toilet, sink, fridge, stove, washer/dryer, base cabinets, vanities and their countertops (Fixture tool).', printable: true }),
        Object.freeze({ id: 'ROOM-IDS-AREA', name: 'ROOM-IDS-AREA', use: 'Room tags and areas.', printable: true }),
      ]),
    }),
    // ── DIMENSIONS, BY WHAT THEY MEASURE ────────────────────────────────
    //
    // Movie, 29 Sep: "the user can turn on and off the dimensions by using
    // LAYERs" ... "with those i should be able to control them all on off
    // nicely".
    //
    // THESE REPLACE PLAN / FLOOR / FOUNDATION / E-POWER DIMENSION, which
    // scoped a dimension by WHICH DRAWING it sat on. That axis already
    // exists and is not this one: layer-views.js gives every view its own
    // layer set, so a FLOOR LAYOUT was already free to show or hide "the
    // floor's dimensions" as a block. What no axis gave was control INSIDE
    // a drawing -- keep the footprint, drop the wall runs -- which is the
    // one a REAL ESTATE PLAN needs and a CONSTRUCTION LAYOUT does not.
    //
    // Nothing was tagged with the old four (every dimension in a drawing
    // today carries layer: null), so retiring them loses no drafting. What
    // it can lose is a renamed or unprinted setting stored against those
    // ids in a saved profile -- on layers that drew nothing either way.
    //
    // THE GROUP IS ITS OWN because these span views: OVR, EXT and FENS are
    // emitted on the walls plan and the electrical sheet, INT on the floor
    // layout, COLS on the floor and the foundation. Filing them under any
    // one drawing's heading would say the opposite.
    Object.freeze({
      group: 'Dimensions',
      layers: Object.freeze([
        Object.freeze({ id: 'A-DIMS-OVR', name: 'A-DIMS-OVR', use: 'Overall size — the footprint corner to corner, eave to eave. The one string a listing plan keeps.', printable: true, visibility: true }),
        Object.freeze({ id: 'A-DIMS-EXT', name: 'A-DIMS-EXT', use: 'Exterior detail — the overhang string and the outline jogs.', printable: true, visibility: true }),
        Object.freeze({ id: 'A-DIMS-INT', name: 'A-DIMS-INT', use: 'Interior — wall faces and items inside the footprint (stair hole, partitions near an exterior wall).', printable: true, visibility: true }),
        Object.freeze({ id: 'A-DIMS-FENS', name: 'A-DIMS-FENS', use: 'The exterior string locating window and door centres from the building corners. NOT their sizes — those are A-DIMS-WIN and A-DIMS-DOOR, so a drafter can drop the corner string and keep the sizes.', printable: true, visibility: true }),
        Object.freeze({ id: 'A-DIMS-COLS', name: 'A-DIMS-COLS', use: 'Column and beam locations, measured in both directions on FLOOR and FOUNDATION.', printable: true, visibility: true }),
        // THE HAND STRINGS (18 Oct): drawn with the DIMENSION tool, kept apart
        // from the auto strings so either can be switched off alone.
        Object.freeze({ id: 'A-DIMS-HAND', name: 'A-DIMS-HAND', use: 'Dimensions drawn by hand with the DIMENSION tool — HORIZ, VERT or DIAG strings. AUTO DIMS never writes or sweeps them.', printable: true, visibility: true }),
        // ── THE SIZE TAGS, WHICH ARE NOT LOCATIONS ──────────────────────────
        //
        // Movie, 30 Sep: *"i think i put them on layer A-DIMS-FENS but if i
        // want to turn of the outside line dimensions and leave the window
        // sizes on i won't be able too"*.
        //
        // He was right, and it was his own ruling of 29 Sep that put them
        // together: *"can we make the window number get layer A-DIMS-FENS so
        // the user can turn them off in ELEVATION views if desired"*. One
        // layer answered that, and answered the next question wrong -- the
        // corner string and the 36X36 are different marks about the same
        // window, and a drafter wants each without the other.
        //
        // THREE, NOT ONE, because the same split is coming for the rest:
        // A-DIMS-DOOR DRAWS SINCE 1 OCT: D36 beside each door on the plan
        // (G 16W x 8H on a garage), and on an elevation only when STANDARDS
        // turns door sizes on. A-DIMS-EQUIP still carries NOTHING, and that is
        // said out loud rather than implied: the id is settled before the tags
        // arrive, not because it is already doing work.
        //
        // STILL UNDER Dimensions, and it is a fair question whether a size
        // tag is a dimension. It is filed here because a drafter looking for
        // "the numbers on my drawing" looks in one place, and because these
        // three and the five above are switched for the same reason on the
        // same sheet. What follows from the prefix and does NOT apply:
        // drawing-format.js's DIMENSION_LAYERS and auto-dims' DIM_LAYERS both
        // list the FIVE, and both are right to. Those name what a DIMENSION
        // RECORD may claim and what auto-dims emits; a size tag is neither --
        // it is painted from the opening itself and no record carries the id.
        // auto-dims' own count check pins that list at five on purpose.
        Object.freeze({ id: 'A-DIMS-WIN', name: 'A-DIMS-WIN', use: 'Window size tags — the W 36 X 42 beside each window on plan and centred on it in elevation.', printable: true, visibility: true }),
        Object.freeze({ id: 'A-DIMS-DOOR', name: 'A-DIMS-DOOR', use: 'Door size tags — D36 beside each door on the plan, G 16W x 8H on a garage door. On elevations only when Fenestration labels turns door sizes on.', printable: true, visibility: true }),
        Object.freeze({ id: 'A-DIMS-EQUIP', name: 'A-DIMS-EQUIP', use: 'Size tags on everything that is not a window or a door — cabinets, tubs, showers. Nothing draws one yet.', printable: true, visibility: true }),
      ]),
    }),
    Object.freeze({
      group: 'Structural — FLOOR / FOUNDATION',
      layers: Object.freeze([
        Object.freeze({ id: 'S-BEAM', name: 'S-BEAM', use: 'Beams.', printable: true }),
        Object.freeze({ id: 'S-SLAB', name: 'S-SLAB', use: 'Slabs.', printable: true }),
        Object.freeze({ id: 'S-FDN', name: 'S-FDN', use: 'Foundation / frost walls and grade beams (Wall tool in FOUNDATION).', printable: true }),
        Object.freeze({ id: 'S-COL-FOOTING', name: 'S-COL-FOOTING', use: 'Columns and their pad footings.', printable: true }),
        Object.freeze({ id: 'S-FOOTING', name: 'S-FOOTING', use: 'Strip footing linework generated by BUILD HOUSE, centered on the foundation wall.', printable: true }),
      ]),
    }),
    Object.freeze({
      group: 'Architectural — ROOF',
      layers: Object.freeze([
        Object.freeze({ id: 'A-ROOF', name: 'A-ROOF', use: 'Roof footprints, ridges, hips, and valleys (Roof tool on ROOF), with the holes cut into it.', printable: true })
      ]),
    }),
    // ── THE EXT. FINISH HATCHES ON THE ELEVATIONS (jb, 26 Nov 2026: "can
    // you show the ext finish that is applied in the model area too ?") ──
    //
    // Siding, shake, stucco, bands, the gable's own finish and the roofing,
    // all set on EXT. FINISH. MODEL's elevation views draw them and the
    // CONSTRUCTION LAYOUT's elevation viewports print them. The two ticks
    // split exactly that way: VISIBLE is the MODEL view, PRINTED the sheet.
    // EXT. FINISH itself always shows them -- it is the page that sets them.
    Object.freeze({
      group: 'Architectural — ELEVATIONS',
      layers: Object.freeze([
        Object.freeze({ id: 'A-ELEV-FIN', name: 'A-ELEV-FIN', use: 'Exterior finish hatches on elevations — siding, shake, stucco, bands, gables and roofing, as set on EXT. FINISH. Visible = MODEL elevation views; Printed = CONSTRUCTION LAYOUT sheets.', printable: true, visibility: true }),
      ]),
    }),
    Object.freeze({
      group: 'Electrical — ELECTRIC',
      layers: Object.freeze([
        Object.freeze({ id: 'E-POWER', name: 'E-POWER', use: 'Electric linework (Line tool in ELECTRIC).', printable: true }),
      ]),
    }),
    Object.freeze({
      group: 'Annotation',
      layers: Object.freeze([
        Object.freeze({ id: 'A-ANNO-NOTE', name: 'NOTES', use: 'Leader notes on any plan or the stair section (Annotation tool). Named NOTES in the house standard; an AIA-style standard renames it A-ANNO-NOTE.', printable: true }),
      ]),
    }),
  ]);

  // Structure rules: office standards controlling how generated structural
  // geometry behaves. Footings ride BUILD HOUSE and stay locked against hand
  // edits unless the office allows freeform footing editing. The standard
  // elevations E1-E4 place themselves around the plan unless turned off.
  // Cut bubbles wear their direction triangle in the office style: TUCKED
  // hides the triangle behind the bubble with just the point showing;
  // PROUD wears the small triangle on the bubble's rim. More styles later.
  const CUT_BUBBLE_STYLES = ['tucked', 'proud'];
  // GABLE CORNER (board #252): how the gable/eave corner is built and drawn.
  // 'flat' — the wall finish fills the soffit triangle, rake wears the 5.5"
  // fascia (the shipped baseline). 'return' — the eave soffit wraps the
  // corner as a small cornice return at each lower rake end. 'porkchop' —
  // the boxed corner return, a little pyramid at each lower rake end.
  // 'boxed' — the pork chop soffit runs the whole rake. Options porkchop
  // and boxed halve the gable-edge overhang for proportion.
  const GABLE_CORNER_STYLES = ['flat', 'return', 'porkchop', 'boxed'];
  // The office names the sides the standard elevations look at — most call
  // E1 the FRONT, but the words are theirs to change.
  const DEFAULT_ELEVATION_NAMES = Object.freeze({ E1: 'FRONT', E2: 'LEFT', E3: 'BACK', E4: 'RIGHT' });
  const normaliseElevationNames = value => {
    const stored = value && typeof value === 'object' ? value : {};
    return Object.fromEntries(Object.entries(DEFAULT_ELEVATION_NAMES).map(([id, fallback]) => [
      id,
      typeof stored[id] === 'string' && stored[id].trim() ? stored[id].trim().toUpperCase() : fallback,
    ]));
  };
  const normaliseStructureStandards = value => {
    const stored = value && typeof value === 'object' ? value : {};
    return {
      freeformFootings: stored.freeformFootings === true,
      autoElevations: stored.autoElevations !== false,
      cutBubbleStyle: CUT_BUBBLE_STYLES.includes(stored.cutBubbleStyle) ? stored.cutBubbleStyle : 'tucked',
      gableCorner: GABLE_CORNER_STYLES.includes(stored.gableCorner) ? stored.gableCorner : 'flat',
      elevationNames: normaliseElevationNames(stored.elevationNames),
    };
  };

  const flatLayerStandards = () => DEFAULT_LAYER_STANDARDS.flatMap(group => group.layers);

  // ── THE PEN TABLE (jb, 9 Nov) ───────────────────────────────────────────
  //
  // "Line weights / a pen table. There is no way I could see to say 'walls
  // heavy, dims light, hidden dashed' and have it print that way."
  //
  // A layer standard carries two more words: the PEN WEIGHT it prints with
  // and the LINETYPE. Both default to 'default', which means THE PAINTER'S
  // OWN -- a wall still strokes at the width render-2d.js gives it and an
  // overhead line still dashes itself -- so a company standard saved before
  // today prints exactly as it did. The weight ids are line-styles.js's six
  // (1 HAIR .. 6 XTRA-BOLD) and the linetypes its four (solid, dashed,
  // dotdash, dotted); the names are repeated here only so this file stays
  // loadable on its own (STANDARDS.html and the node harnesses load it
  // without line-styles.js). pen-table.js is what reads these back on a
  // sheet, and dxf-writer.js what writes them into the LAYER table.
  const PEN_WEIGHTS = Object.freeze([
    Object.freeze({ id: 'default', name: 'DEFAULT' }),
    Object.freeze({ id: '1', name: 'HAIR' }),
    Object.freeze({ id: '2', name: 'FINE' }),
    Object.freeze({ id: '3', name: 'MEDIUM' }),
    Object.freeze({ id: '4', name: 'HEAVY' }),
    Object.freeze({ id: '5', name: 'BOLD' }),
    Object.freeze({ id: '6', name: 'XTRA-BOLD' }),
  ]);
  const PEN_LINETYPES = Object.freeze([
    Object.freeze({ id: 'default', name: 'DEFAULT' }),
    Object.freeze({ id: 'solid', name: 'SOLID' }),
    Object.freeze({ id: 'dashed', name: 'DASHED' }),
    Object.freeze({ id: 'dotdash', name: 'DOT DASH' }),
    Object.freeze({ id: 'dotted', name: 'DOTTED' }),
  ]);
  const penWeightId = raw => (PEN_WEIGHTS.some(w => w.id === String(raw)) ? String(raw) : 'default');
  const penLinetypeId = raw => (PEN_LINETYPES.some(l => l.id === String(raw)) ? String(raw) : 'default');

  const normaliseLayerStandards = value => {
    const stored = value && typeof value === 'object' ? value : {};
    return Object.fromEntries(flatLayerStandards().map(layer => {
      const entry = stored[layer.id] && typeof stored[layer.id] === 'object' ? stored[layer.id] : {};
      const name = typeof entry.name === 'string' && entry.name.trim()
        ? entry.name.trim().toUpperCase()
        : layer.name;
      const printable = typeof entry.printable === 'boolean' ? entry.printable : layer.printable;
      const visible = typeof entry.visible === 'boolean' ? entry.visible : true;
      const weight = penWeightId(entry.weight);
      const linetype = penLinetypeId(entry.linetype);
      return [layer.id, { name, printable, visible, weight, linetype }];
    }));
  };

  const normaliseKeyBinding = value => {
    const aliases = {
      esc: 'Escape', escape: 'Escape', spacebar: 'Space', space: 'Space',
      return: 'Enter', enter: 'Enter', del: 'Delete', delete: 'Delete',
      backspace: 'Backspace', ctrl: 'Ctrl', control: 'Ctrl', '`': '~',
      alt: 'Alt', option: 'Alt', shift: 'Shift', meta: 'Meta', cmd: 'Meta', command: 'Meta',
    };
    const pieces = String(value || '').split('+').map(part => part.trim()).filter(Boolean);
    if (!pieces.length) return '';
    const modifiers = [];
    let key = '';
    pieces.forEach(piece => {
      const lower = piece.toLowerCase();
      const resolved = aliases[lower] || (piece.length === 1 ? piece.toUpperCase() : '');
      if (['Ctrl', 'Alt', 'Shift', 'Meta'].includes(resolved)) {
        if (!modifiers.includes(resolved)) modifiers.push(resolved);
      } else if (resolved) {
        key = resolved;
      }
    });
    return key ? [...modifiers, key].join('+') : '';
  };

  const eventBinding = event => {
    if (['Control', 'Alt', 'Meta', 'Shift'].includes(event.key)) return '';
    const raw = event.key === ' ' ? 'Space' : event.key;
    const key = normaliseKeyBinding(raw);
    if (!key) return '';
    return normaliseKeyBinding([
      event.ctrlKey ? 'Ctrl' : '',
      event.altKey ? 'Alt' : '',
      event.shiftKey ? 'Shift' : '',
      event.metaKey ? 'Meta' : '',
      key,
    ].filter(Boolean).join('+'));
  };

  const eventMatchesBinding = (event, binding) => {
    const normalised = normaliseKeyBinding(binding);
    if (!normalised) return false;
    const parts = normalised.split('+');
    const key = parts.pop();
    const has = modifier => parts.includes(modifier);
    // Symbols that live on shifted keys ('~' on grave, '#' on 3) match with or without Shift.
    const shiftAgnostic = key === '~' || key === '#';
    if (event.ctrlKey !== has('Ctrl') || event.altKey !== has('Alt')
      || (!shiftAgnostic && event.shiftKey !== has('Shift')) || event.metaKey !== has('Meta')) return false;
    return normaliseKeyBinding(event.key === ' ' ? 'Space' : event.key) === key;
  };

  const keyBindingLabel = value => normaliseKeyBinding(value).replace('Escape', 'Esc');

  window.DraftProfileManager = {
    // EXPORTED ON 27 SEP, when a second place needed the words. The four names
    // have been in this file since the corner styles were added and were read
    // only by normaliseStructureStandards, so STANDARDS.html could offer them
    // and nothing else could. Movie: *"we should make a special ROOF area with
    // the roof corners in there"*, and *"allow them to change each
    // iduvidually"* -- which is a second rail offering the same four, plus the
    // record normaliser refusing a fifth. Exported rather than copied: two
    // lists of office standards is two office standards.
    GABLE_CORNER_STYLES,
    defaultName,
    createPackage,
    download,
    parseFile,
    getActive,
    saveActive,
  };
  window.DraftKeyboard = {
    DEFAULT_KEYBINDINGS,
    RETIRED_KEYBINDINGS,
    KEYBOARD_LAYOUTS,
    resolveKeybindings,
    normaliseKeyBinding,
    eventBinding,
    eventMatchesBinding,
    keyBindingLabel,
  };
  window.DraftSnapZone = {
    DEFAULT_SNAP_ZONE,
    SNAP_ZONE_RANGE,
    normaliseSnapZone,
    SNAP_REACH_CHOICES,
    DEFAULT_SNAP_REACH,
    normaliseSnapReach,
  };
  window.DraftDrafter = {
    normaliseDrafter,
  };
  window.DraftLineLayers = {
    DEFAULT_LINE_LAYERS,
    normaliseLineLayers,
    normaliseActiveLineLayer,
  };
  window.DraftLayerStandards = {
    DEFAULT_LAYER_STANDARDS,
    PEN_WEIGHTS,
    PEN_LINETYPES,
    penWeightId,
    penLinetypeId,
    normaliseLayerStandards,
  };
  window.DraftStructureStandards = {
    normaliseStructureStandards,
  };
})();
}
